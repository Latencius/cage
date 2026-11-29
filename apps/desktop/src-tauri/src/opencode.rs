use crate::security::{
    canonical_json, hash_args, resolve_safe_path, validate_shell_command, AuditEntry,
    PermissionLevel, SecurityPolicy, ToolCategory,
};
use crate::state::AppState;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::process::{Child, ChildStdin, Command};
use tokio::sync::{oneshot, Mutex};
use tokio::time::timeout;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeModelOption {
    pub id: String,
    pub name: String,
    pub is_free: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeProbeResult {
    pub installed: bool,
    pub binary_path: Option<String>,
    pub version: Option<String>,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeConfig {
    pub binary_path: String,
    pub model: String,
    pub mode: String,
    pub cwd: String,
    pub require_approval: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeStatus {
    pub status: String,
    pub binary_path: Option<String>,
    pub agent_version: Option<String>,
    pub session_id: Option<String>,
    pub current_model: Option<String>,
    pub current_mode: Option<String>,
    pub cwd: Option<String>,
    pub models: Vec<OpenCodeModelOption>,
    pub error: Option<String>,
}

impl Default for OpenCodeStatus {
    fn default() -> Self {
        Self {
            status: "disconnected".to_string(),
            binary_path: None,
            agent_version: None,
            session_id: None,
            current_model: None,
            current_mode: None,
            cwd: None,
            models: Vec::new(),
            error: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodeStreamEvent {
    pub kind: String,
    pub tool_call_id: Option<String>,
    pub title: Option<String>,
    pub detail: Option<String>,
    pub ok: Option<bool>,
    pub category: Option<String>,
    pub risk: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenCodePermissionEvent {
    pub request_id: String,
    pub tool_name: String,
    pub category: ToolCategory,
    pub risk: String,
    pub summary: String,
    pub args: Value,
    pub args_hash: String,
}

struct PendingPermission {
    jsonrpc_id: Value,
    allow_option_id: String,
    reject_option_id: String,
    tool_name: String,
    category: ToolCategory,
    summary: String,
}

struct ActiveOpenCodeSession {
    child: Child,
    stdin: Arc<Mutex<ChildStdin>>,
    next_id: Arc<Mutex<u64>>,
    pending_rpc: Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>,
    pending_permissions: Arc<Mutex<HashMap<String, PendingPermission>>>,
    session_id: String,
    reader_task: tokio::task::JoinHandle<()>,
}

#[derive(Default)]
pub struct OpenCodeManager {
    session: Mutex<Option<ActiveOpenCodeSession>>,
    status: Mutex<OpenCodeStatus>,
}

fn candidate_binary_paths(explicit: Option<&str>) -> Vec<PathBuf> {
    let mut out = Vec::new();
    if let Some(raw) = explicit {
        let trimmed = raw.trim();
        if !trimmed.is_empty() && trimmed != "opencode" {
            out.push(PathBuf::from(trimmed));
        }
    }

    if let Ok(path_env) = std::env::var("PATH") {
        let sep = if cfg!(target_os = "windows") { ';' } else { ':' };
        let exe_name = if cfg!(target_os = "windows") {
            "opencode.exe"
        } else {
            "opencode"
        };
        for dir in path_env.split(sep) {
            if !dir.trim().is_empty() {
                out.push(PathBuf::from(dir).join(exe_name));
            }
        }
    }

    if let Some(home) = dirs::home_dir() {
        out.push(home.join(".local/node/bin/opencode"));
        out.push(home.join(".opencode/bin/opencode"));
        out.push(home.join(".local/bin/opencode"));
        out.push(home.join(".bun/bin/opencode"));
        out.push(home.join(".nvm/current/bin/opencode"));
        out.push(home.join(".local/share/pnpm/opencode"));
        out.push(home.join(".npm-global/bin/opencode"));
        out.push(home.join(".cargo/bin/opencode"));

        // OpenCode Desktop bundled CLI on macOS & Linux XDG
        let mut cli_dirs = vec![
            home.join("Library/Application Support/ai.opencode.desktop/cli"),
            home.join(".local/share/ai.opencode.desktop/cli"),
        ];
        if let Some(data_local) = dirs::data_local_dir() {
            cli_dirs.push(data_local.join("ai.opencode.desktop/cli"));
        }
        for cli_dir in cli_dirs {
            if let Ok(entries) = std::fs::read_dir(&cli_dir) {
                let mut subdirs: Vec<PathBuf> = entries
                    .flatten()
                    .map(|e| e.path().join("opencode-cli"))
                    .collect();
                subdirs.sort();
                subdirs.reverse();
                out.extend(subdirs);
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        out.push(PathBuf::from("/opt/homebrew/bin/opencode"));
        out.push(PathBuf::from("/home/linuxbrew/.linuxbrew/bin/opencode"));
        out.push(PathBuf::from("/usr/local/bin/opencode"));
        out.push(PathBuf::from("/usr/bin/opencode"));
        out.push(PathBuf::from("/snap/bin/opencode"));
    }

    out
}

pub fn resolve_opencode_binary(explicit: Option<&str>) -> Option<PathBuf> {
    for candidate in candidate_binary_paths(explicit) {
        if candidate.is_file() {
            return Some(candidate);
        }
    }
    None
}

fn augmented_path_env(binary_path: &Path) -> String {
    let sep = if cfg!(target_os = "windows") { ";" } else { ":" };
    let mut parts: Vec<String> = Vec::new();
    if let Some(parent) = binary_path.parent() {
        parts.push(parent.to_string_lossy().to_string());
    }
    if let Some(home) = dirs::home_dir() {
        for rel in [
            ".local/node/bin",
            ".opencode/bin",
            ".local/bin",
            ".bun/bin",
            ".local/share/pnpm",
            ".npm-global/bin",
            ".cargo/bin",
        ] {
            let p = home.join(rel);
            if p.is_dir() {
                parts.push(p.to_string_lossy().to_string());
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        for sys in [
            "/opt/homebrew/bin",
            "/home/linuxbrew/.linuxbrew/bin",
            "/snap/bin",
            "/usr/local/bin",
            "/usr/bin",
            "/bin",
        ] {
            parts.push(sys.to_string());
        }
    }
    if let Ok(existing) = std::env::var("PATH") {
        if !existing.is_empty() {
            parts.push(existing);
        }
    }
    parts.join(sep)
}

pub fn build_opencode_permission_env(policy: &SecurityPolicy, require_approval: bool) -> String {
    let map_level = |level: PermissionLevel, force_ask: bool| -> &'static str {
        match level {
            PermissionLevel::Deny => "deny",
            PermissionLevel::RequireApproval => "ask",
            PermissionLevel::AutoAllow => {
                if force_ask {
                    "ask"
                } else {
                    "allow"
                }
            }
        }
    };

    let edit = map_level(policy.level_for(ToolCategory::FsWrite), require_approval);
    let bash = map_level(policy.level_for(ToolCategory::ShellExec), require_approval);
    let webfetch = map_level(policy.level_for(ToolCategory::WebFetch), false);

    json!({
        "edit": edit,
        "bash": bash,
        "webfetch": webfetch,
        "external_directory": "deny"
    })
    .to_string()
}

pub fn parse_acp_models(session_result: &Value) -> (Option<String>, Option<String>, Vec<OpenCodeModelOption>) {
    let mut current_model: Option<String> = None;
    let mut current_mode: Option<String> = None;
    let mut models: Vec<OpenCodeModelOption> = Vec::new();

    if let Some(options) = session_result.get("configOptions").and_then(|v| v.as_array()) {
        for opt in options {
            let id = opt.get("id").and_then(|v| v.as_str()).unwrap_or("");
            if id == "model" {
                current_model = opt
                    .get("currentValue")
                    .and_then(|v| v.as_str())
                    .map(String::from);
                if let Some(list) = opt.get("options").and_then(|v| v.as_array()) {
                    for item in list {
                        if let Some(val) = item.get("value").and_then(|v| v.as_str()) {
                            let raw_name = item
                                .get("name")
                                .and_then(|v| v.as_str())
                                .unwrap_or(val)
                                .to_string();
                            let short_name = raw_name
                                .rsplit('/')
                                .next()
                                .unwrap_or(&raw_name)
                                .trim()
                                .to_string();
                            let is_free = val.ends_with("-free")
                                || val == "opencode/big-pickle"
                                || short_name.to_lowercase().contains("free")
                                || short_name.to_lowercase().contains("big pickle");
                            models.push(OpenCodeModelOption {
                                id: val.to_string(),
                                name: short_name,
                                is_free,
                            });
                        }
                    }
                }
            } else if id == "mode" {
                current_mode = opt
                    .get("currentValue")
                    .and_then(|v| v.as_str())
                    .map(String::from);
            }
        }
    }

    // Fallback for older ACP schemas exposing `models.availableModels`
    if models.is_empty() {
        if let Some(m_obj) = session_result.get("models") {
            if current_model.is_none() {
                current_model = m_obj
                    .get("currentModelId")
                    .and_then(|v| v.as_str())
                    .map(String::from);
            }
            if let Some(arr) = m_obj.get("availableModels").and_then(|v| v.as_array()) {
                for item in arr {
                    if let Some(id) = item
                        .get("modelId")
                        .or_else(|| item.get("id"))
                        .and_then(|v| v.as_str())
                    {
                        let name = item
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or(id)
                            .to_string();
                        let is_free = id.ends_with("-free") || id == "opencode/big-pickle";
                        models.push(OpenCodeModelOption {
                            id: id.to_string(),
                            name,
                            is_free,
                        });
                    }
                }
            }
        }
    }

    // Sort free models first (big-pickle at the very top), then alphabetically
    models.sort_by(|a, b| {
        let a_bp = a.id == "opencode/big-pickle";
        let b_bp = b.id == "opencode/big-pickle";
        b_bp.cmp(&a_bp)
            .then_with(|| b.is_free.cmp(&a.is_free))
            .then_with(|| a.id.cmp(&b.id))
    });

    (current_model, current_mode, models)
}

pub fn classify_acp_tool(kind: &str, title: &str) -> (ToolCategory, &'static str) {
    let k = kind.to_lowercase();
    let t = title.to_lowercase();
    if k == "execute" || t.contains("bash") || t.contains("shell") {
        (ToolCategory::ShellExec, "high")
    } else if k == "delete" || t.contains("delete") || t.contains("remove") {
        (ToolCategory::FsDelete, "high")
    } else if k == "edit" || k == "write" || t.contains("edit") || t.contains("write") {
        (ToolCategory::FsWrite, "medium")
    } else if k == "fetch" || k == "search" || t.contains("fetch") {
        (ToolCategory::WebFetch, "low")
    } else if k == "read" {
        (ToolCategory::FsRead, "low")
    } else {
        (ToolCategory::McpTool, "medium")
    }
}

async fn write_json_line(stdin: &Arc<Mutex<ChildStdin>>, payload: &Value) -> Result<(), String> {
    let mut line = serde_json::to_string(payload)
        .map_err(|e| format!("Failed to serialize ACP frame: {}", e))?;
    line.push('\n');
    let mut guard = stdin.lock().await;
    guard
        .write_all(line.as_bytes())
        .await
        .map_err(|e| format!("Failed to write to OpenCode ACP stdin: {}", e))?;
    guard
        .flush()
        .await
        .map_err(|e| format!("Failed to flush OpenCode ACP stdin: {}", e))
}

async fn send_acp_rpc(
    stdin: &Arc<Mutex<ChildStdin>>,
    next_id: &Arc<Mutex<u64>>,
    pending_rpc: &Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>,
    method: &str,
    params: Value,
    wait_secs: u64,
) -> Result<Value, String> {
    let id = {
        let mut n = next_id.lock().await;
        *n += 1;
        *n
    };
    let (tx, rx) = oneshot::channel();
    {
        pending_rpc.lock().await.insert(id, tx);
    }

    let req = json!({
        "jsonrpc": "2.0",
        "id": id,
        "method": method,
        "params": params,
    });
    if let Err(err) = write_json_line(stdin, &req).await {
        pending_rpc.lock().await.remove(&id);
        return Err(err);
    }

    match timeout(Duration::from_secs(wait_secs), rx).await {
        Ok(Ok(res)) => res,
        Ok(Err(_)) => Err(format!("OpenCode ACP channel closed during '{}'", method)),
        Err(_) => {
            pending_rpc.lock().await.remove(&id);
            Err(format!(
                "OpenCode ACP request '{}' timed out after {}s",
                method, wait_secs
            ))
        }
    }
}

pub async fn probe_opencode_cli(binary_path: Option<String>) -> OpenCodeProbeResult {
    let found = resolve_opencode_binary(binary_path.as_deref());
    let Some(bin) = found else {
        return OpenCodeProbeResult {
            installed: false,
            binary_path: None,
            version: None,
            detail: "OpenCode CLI not found in PATH or standard install folders".to_string(),
        };
    };

    let path_str = bin.to_string_lossy().to_string();
    let mut cmd = Command::new(&bin);
    cmd.arg("--version")
        .env("PATH", augmented_path_env(&bin))
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    match timeout(Duration::from_secs(5), cmd.output()).await {
        Ok(Ok(out)) if out.status.success() => {
            let ver = String::from_utf8_lossy(&out.stdout).trim().to_string();
            OpenCodeProbeResult {
                installed: true,
                binary_path: Some(path_str),
                version: if ver.is_empty() { None } else { Some(ver.clone()) },
                detail: format!("OpenCode CLI ready ({})", ver),
            }
        }
        Ok(Ok(out)) => {
            let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
            OpenCodeProbeResult {
                installed: false,
                binary_path: Some(path_str),
                version: None,
                detail: format!("OpenCode exited with status {}: {}", out.status, err),
            }
        }
        Ok(Err(e)) => OpenCodeProbeResult {
            installed: false,
            binary_path: Some(path_str),
            version: None,
            detail: format!("Failed to invoke OpenCode: {}", e),
        },
        Err(_) => OpenCodeProbeResult {
            installed: false,
            binary_path: Some(path_str),
            version: None,
            detail: "Timed out checking OpenCode version".to_string(),
        },
    }
}

impl OpenCodeManager {
    pub async fn get_status(&self) -> OpenCodeStatus {
        self.status.lock().await.clone()
    }

    pub async fn disconnect(&self) -> OpenCodeStatus {
        if let Some(mut active) = self.session.lock().await.take() {
            active.reader_task.abort();
            let _ = active.child.kill().await;
            let mut perms = active.pending_permissions.lock().await;
            perms.clear();
        }
        let next = OpenCodeStatus::default();
        *self.status.lock().await = next.clone();
        next
    }

    pub async fn connect(
        &self,
        app: AppHandle,
        state: &AppState,
        config: OpenCodeConfig,
    ) -> Result<OpenCodeStatus, String> {
        // Tear down any existing session first
        self.disconnect().await;

        let bin = resolve_opencode_binary(Some(&config.binary_path))
            .ok_or_else(|| "OpenCode CLI not found. Install OpenCode or set the binary path.".to_string())?;
        let bin_str = bin.to_string_lossy().to_string();

        let policy = state
            .policy
            .lock()
            .map_err(|_| "Policy lock poisoned".to_string())?
            .clone();

        // Enforce Cage workspace sandbox for cwd
        let resolved_cwd = if !config.cwd.trim().is_empty() {
            if !policy.allowed_dirs.is_empty() {
                resolve_safe_path(config.cwd.trim(), &policy.allowed_dirs)?
            } else {
                let p = PathBuf::from(config.cwd.trim());
                if p.is_dir() {
                    p
                } else {
                    return Err(format!("Working directory does not exist: {}", config.cwd));
                }
            }
        } else if let Some(first_allowed) = policy.allowed_dirs.first() {
            PathBuf::from(first_allowed)
        } else {
            std::env::current_dir()
                .or_else(|_| dirs::home_dir().ok_or_else(|| std::io::Error::new(std::io::ErrorKind::NotFound, "no home")))
                .map_err(|e| format!("Failed to resolve working directory: {}", e))?
        };
        let cwd_str = resolved_cwd.to_string_lossy().to_string();

        let perm_env = build_opencode_permission_env(&policy, config.require_approval);

        let mut cmd = Command::new(&bin);
        cmd.args(["acp", "--cwd", &cwd_str])
            .current_dir(&resolved_cwd)
            .env("PATH", augmented_path_env(&bin))
            .env("OPENCODE_PERMISSION", &perm_env)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null());

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn '{}' acp: {}", bin_str, e))?;

        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "Failed to attach stdin to OpenCode ACP".to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Failed to attach stdout to OpenCode ACP".to_string())?;

        let stdin_arc = Arc::new(Mutex::new(stdin));
        let next_id = Arc::new(Mutex::new(0u64));
        let pending_rpc: Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>> =
            Arc::new(Mutex::new(HashMap::new()));
        let pending_permissions: Arc<Mutex<HashMap<String, PendingPermission>>> =
            Arc::new(Mutex::new(HashMap::new()));

        let reader_stdin = Arc::clone(&stdin_arc);
        let reader_pending_rpc = Arc::clone(&pending_rpc);
        let reader_pending_perms = Arc::clone(&pending_permissions);
        let reader_app = app.clone();

        let reader_task = tokio::spawn(async move {
            let mut lines = BufReader::new(stdout).lines();
            while let Ok(Some(line)) = lines.next_line().await {
                let trimmed = line.trim();
                if trimmed.is_empty() {
                    continue;
                }
                let parsed: Value = match serde_json::from_str(trimmed) {
                    Ok(v) => v,
                    Err(_) => continue,
                };

                // 1) Server -> Client RPC request (session/request_permission)
                if parsed.get("method").is_some() && parsed.get("id").is_some() {
                    let method = parsed
                        .get("method")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");
                    let rpc_id = parsed.get("id").cloned().unwrap_or(Value::Null);
                    let params = parsed.get("params").cloned().unwrap_or(Value::Null);

                    if method == "session/request_permission" {
                        let tool_call = params.get("toolCall").cloned().unwrap_or(Value::Null);
                        let title = tool_call
                            .get("title")
                            .and_then(|v| v.as_str())
                            .unwrap_or("opencode tool")
                            .to_string();
                        let kind = tool_call
                            .get("kind")
                            .and_then(|v| v.as_str())
                            .unwrap_or("other");
                        let raw_input = tool_call
                            .get("rawInput")
                            .cloned()
                            .unwrap_or_else(|| json!({}));

                        let (category, risk) = classify_acp_tool(kind, &title);

                        let options = params
                            .get("options")
                            .and_then(|v| v.as_array())
                            .cloned()
                            .unwrap_or_default();
                        let allow_option_id = options
                            .iter()
                            .find(|o| o.get("kind").and_then(|v| v.as_str()) == Some("allow_once"))
                            .or_else(|| options.first())
                            .and_then(|o| o.get("optionId").and_then(|v| v.as_str()))
                            .unwrap_or("once")
                            .to_string();
                        let reject_option_id = options
                            .iter()
                            .find(|o| o.get("kind").and_then(|v| v.as_str()) == Some("reject_once"))
                            .or_else(|| options.last())
                            .and_then(|o| o.get("optionId").and_then(|v| v.as_str()))
                            .unwrap_or("reject")
                            .to_string();

                        // Hard Rust guardrail: immediately reject catastrophic shell commands
                        let shell_cmd = raw_input
                            .get("command")
                            .and_then(|v| v.as_str())
                            .or(if category == ToolCategory::ShellExec {
                                Some(title.as_str())
                            } else {
                                None
                            });

                        if let Some(cmd_str) = shell_cmd {
                            if let Err(block_reason) = validate_shell_command(cmd_str) {
                                let reply = json!({
                                    "jsonrpc": "2.0",
                                    "id": rpc_id,
                                    "result": {
                                        "outcome": {
                                            "outcome": "selected",
                                            "optionId": reject_option_id,
                                        }
                                    }
                                });
                                let _ = write_json_line(&reader_stdin, &reply).await;
                                let _ = reader_app.emit(
                                    "opencode://event",
                                    OpenCodeStreamEvent {
                                        kind: "error".to_string(),
                                        tool_call_id: None,
                                        title: Some("Blocked catastrophic command in Rust".to_string()),
                                        detail: Some(block_reason),
                                        ok: Some(false),
                                        category: Some("shell_exec".to_string()),
                                        risk: Some("high".to_string()),
                                    },
                                );
                                continue;
                            }
                        }

                        let request_id = format!("oc_perm_{}", Uuid::new_v4());
                        let summary = format!("OpenCode [{}]: {}", kind, title);
                        let args_hash = hash_args(&title, &canonical_json(&raw_input));

                        reader_pending_perms.lock().await.insert(
                            request_id.clone(),
                            PendingPermission {
                                jsonrpc_id: rpc_id,
                                allow_option_id,
                                reject_option_id,
                                tool_name: format!("opencode:{}", kind),
                                category,
                                summary: summary.clone(),
                            },
                        );

                        let _ = reader_app.emit(
                            "opencode://permission",
                            OpenCodePermissionEvent {
                                request_id,
                                tool_name: format!("opencode:{}", kind),
                                category,
                                risk: risk.to_string(),
                                summary,
                                args: raw_input,
                                args_hash,
                            },
                        );
                    } else {
                        // Unknown server request: return method not found gracefully
                        let reply = json!({
                            "jsonrpc": "2.0",
                            "id": rpc_id,
                            "error": { "code": -32601, "message": format!("Unsupported client method: {}", method) }
                        });
                        let _ = write_json_line(&reader_stdin, &reply).await;
                    }
                    continue;
                }

                // 2) Client RPC Response
                if let Some(resp_id) = parsed.get("id").and_then(|v| v.as_u64()) {
                    if let Some(tx) = reader_pending_rpc.lock().await.remove(&resp_id) {
                        if let Some(err) = parsed.get("error") {
                            let _ = tx.send(Err(format!("OpenCode ACP error: {}", err)));
                        } else {
                            let _ = tx.send(Ok(parsed.get("result").cloned().unwrap_or(Value::Null)));
                        }
                    }
                    continue;
                }

                // 3) Streaming notification (`session/update`)
                if parsed.get("method").and_then(|v| v.as_str()) == Some("session/update") {
                    let update = parsed
                        .get("params")
                        .and_then(|p| p.get("update"))
                        .cloned()
                        .unwrap_or(Value::Null);
                    let kind = update
                        .get("sessionUpdate")
                        .and_then(|v| v.as_str())
                        .unwrap_or("");

                    match kind {
                        "agent_message_chunk" => {
                            if let Some(text) = update
                                .get("content")
                                .and_then(|c| c.get("text"))
                                .and_then(|v| v.as_str())
                            {
                                if !text.is_empty() {
                                    let _ = reader_app.emit(
                                        "opencode://event",
                                        OpenCodeStreamEvent {
                                            kind: "message_chunk".to_string(),
                                            tool_call_id: None,
                                            title: None,
                                            detail: Some(text.to_string()),
                                            ok: None,
                                            category: None,
                                            risk: None,
                                        },
                                    );
                                }
                            }
                        }
                        "agent_thought_chunk" => {
                            if let Some(text) = update
                                .get("content")
                                .and_then(|c| c.get("text"))
                                .and_then(|v| v.as_str())
                            {
                                if !text.is_empty() {
                                    let _ = reader_app.emit(
                                        "opencode://event",
                                        OpenCodeStreamEvent {
                                            kind: "thought_chunk".to_string(),
                                            tool_call_id: None,
                                            title: None,
                                            detail: Some(text.to_string()),
                                            ok: None,
                                            category: None,
                                            risk: None,
                                        },
                                    );
                                }
                            }
                        }
                        "tool_call" => {
                            let tc_id = update
                                .get("toolCallId")
                                .and_then(|v| v.as_str())
                                .map(String::from);
                            let title = update
                                .get("title")
                                .and_then(|v| v.as_str())
                                .unwrap_or("tool")
                                .to_string();
                            let tc_kind = update
                                .get("kind")
                                .and_then(|v| v.as_str())
                                .unwrap_or("other");
                            let (_, risk) = classify_acp_tool(tc_kind, &title);
                            let raw_in = update
                                .get("rawInput")
                                .filter(|v| !v.is_null() && v.as_object().map(|m| !m.is_empty()).unwrap_or(true))
                                .map(|v| v.to_string());
                            let _ = reader_app.emit(
                                "opencode://event",
                                OpenCodeStreamEvent {
                                    kind: "tool_call".to_string(),
                                    tool_call_id: tc_id,
                                    title: Some(format!("OpenCode [{}]: {}", tc_kind, title)),
                                    detail: raw_in,
                                    ok: None,
                                    category: Some(tc_kind.to_string()),
                                    risk: Some(risk.to_string()),
                                },
                            );
                        }
                        "tool_call_update" => {
                            let status_str = update
                                .get("status")
                                .and_then(|v| v.as_str())
                                .unwrap_or("");
                            let tc_id = update
                                .get("toolCallId")
                                .and_then(|v| v.as_str())
                                .map(String::from);
                            let title = update
                                .get("title")
                                .and_then(|v| v.as_str())
                                .unwrap_or("tool")
                                .to_string();
                            if status_str == "completed" || status_str == "failed" {
                                let content_text = update
                                    .get("content")
                                    .and_then(|v| v.as_array())
                                    .map(|arr| {
                                        arr.iter()
                                            .filter_map(|item| {
                                                item.get("content")
                                                    .and_then(|c| c.get("text"))
                                                    .and_then(|t| t.as_str())
                                                    .or_else(|| item.get("text").and_then(|t| t.as_str()))
                                            })
                                            .collect::<Vec<_>>()
                                            .join("\n")
                                    })
                                    .unwrap_or_default();
                                let snippet: String = content_text.chars().take(1200).collect();
                                let _ = reader_app.emit(
                                    "opencode://event",
                                    OpenCodeStreamEvent {
                                        kind: "tool_result".to_string(),
                                        tool_call_id: tc_id,
                                        title: Some(format!(
                                            "{}: {}",
                                            if status_str == "completed" {
                                                "Completed"
                                            } else {
                                                "Failed"
                                            },
                                            title
                                        )),
                                        detail: if snippet.is_empty() { None } else { Some(snippet) },
                                        ok: Some(status_str == "completed"),
                                        category: None,
                                        risk: None,
                                    },
                                );
                            }
                        }
                        _ => {}
                    }
                }
            }
        });

        // Perform ACP initialize + session/new handshake
        let init_res = send_acp_rpc(
            &stdin_arc,
            &next_id,
            &pending_rpc,
            "initialize",
            json!({
                "protocolVersion": 1,
                "clientCapabilities": {
                    "fs": { "readTextFile": false, "writeTextFile": false },
                    "terminal": false
                },
                "clientInfo": { "name": "cage", "version": "0.2.2" }
            }),
            20,
        )
        .await;

        let init_val = match init_res {
            Ok(v) => v,
            Err(e) => {
                reader_task.abort();
                let _ = child.kill().await;
                let err_status = OpenCodeStatus {
                    status: "error".to_string(),
                    binary_path: Some(bin_str),
                    error: Some(e.clone()),
                    ..OpenCodeStatus::default()
                };
                *self.status.lock().await = err_status;
                return Err(e);
            }
        };

        let agent_version = init_val
            .get("agentInfo")
            .and_then(|i| i.get("version"))
            .and_then(|v| v.as_str())
            .map(String::from);

        let sess_res = send_acp_rpc(
            &stdin_arc,
            &next_id,
            &pending_rpc,
            "session/new",
            json!({
                "cwd": cwd_str,
                "mcpServers": []
            }),
            25,
        )
        .await;

        let sess_val = match sess_res {
            Ok(v) => v,
            Err(e) => {
                reader_task.abort();
                let _ = child.kill().await;
                let err_status = OpenCodeStatus {
                    status: "error".to_string(),
                    binary_path: Some(bin_str),
                    agent_version,
                    error: Some(e.clone()),
                    ..OpenCodeStatus::default()
                };
                *self.status.lock().await = err_status;
                return Err(e);
            }
        };

        let session_id = sess_val
            .get("sessionId")
            .and_then(|v| v.as_str())
            .ok_or_else(|| "OpenCode ACP did not return a sessionId".to_string())?
            .to_string();

        let (mut current_model, mut current_mode, models) = parse_acp_models(&sess_val);

        // Apply requested model if specified and different from default
        let desired_model = config.model.trim();
        if !desired_model.is_empty() && current_model.as_deref() != Some(desired_model) {
            if send_acp_rpc(
                &stdin_arc,
                &next_id,
                &pending_rpc,
                "session/set_model",
                json!({ "sessionId": session_id, "modelId": desired_model }),
                15,
            )
            .await
            .is_ok()
            {
                current_model = Some(desired_model.to_string());
            }
        }

        // Apply requested mode (build | plan) if specified
        let desired_mode = config.mode.trim();
        if !desired_mode.is_empty() && current_mode.as_deref() != Some(desired_mode) {
            if send_acp_rpc(
                &stdin_arc,
                &next_id,
                &pending_rpc,
                "session/set_mode",
                json!({ "sessionId": session_id, "modeId": desired_mode }),
                15,
            )
            .await
            .is_ok()
            {
                current_mode = Some(desired_mode.to_string());
            }
        }

        *self.session.lock().await = Some(ActiveOpenCodeSession {
            child,
            stdin: stdin_arc,
            next_id,
            pending_rpc,
            pending_permissions,
            session_id: session_id.clone(),
            reader_task,
        });

        let connected_status = OpenCodeStatus {
            status: "connected".to_string(),
            binary_path: Some(bin_str),
            agent_version,
            session_id: Some(session_id),
            current_model,
            current_mode,
            cwd: Some(cwd_str),
            models,
            error: None,
        };
        *self.status.lock().await = connected_status.clone();
        Ok(connected_status)
    }

    pub async fn set_model(&self, model_id: String) -> Result<OpenCodeStatus, String> {
        let (stdin, next_id, pending_rpc, session_id) = {
            let guard = self.session.lock().await;
            let active = guard
                .as_ref()
                .ok_or_else(|| "OpenCode ACP is not connected".to_string())?;
            (
                Arc::clone(&active.stdin),
                Arc::clone(&active.next_id),
                Arc::clone(&active.pending_rpc),
                active.session_id.clone(),
            )
        };

        send_acp_rpc(
            &stdin,
            &next_id,
            &pending_rpc,
            "session/set_model",
            json!({ "sessionId": session_id, "modelId": model_id }),
            15,
        )
        .await?;

        let mut st = self.status.lock().await;
        st.current_model = Some(model_id);
        Ok(st.clone())
    }

    pub async fn set_mode(&self, mode: String) -> Result<OpenCodeStatus, String> {
        let (stdin, next_id, pending_rpc, session_id) = {
            let guard = self.session.lock().await;
            let active = guard
                .as_ref()
                .ok_or_else(|| "OpenCode ACP is not connected".to_string())?;
            (
                Arc::clone(&active.stdin),
                Arc::clone(&active.next_id),
                Arc::clone(&active.pending_rpc),
                active.session_id.clone(),
            )
        };

        send_acp_rpc(
            &stdin,
            &next_id,
            &pending_rpc,
            "session/set_mode",
            json!({ "sessionId": session_id, "modeId": mode }),
            15,
        )
        .await?;

        let mut st = self.status.lock().await;
        st.current_mode = Some(mode);
        Ok(st.clone())
    }

    pub async fn send_prompt(&self, prompt: String) -> Result<String, String> {
        let (stdin, next_id, pending_rpc, session_id) = {
            let guard = self.session.lock().await;
            let active = guard
                .as_ref()
                .ok_or_else(|| "OpenCode ACP is not connected. Open Connections and connect OpenCode first.".to_string())?;
            (
                Arc::clone(&active.stdin),
                Arc::clone(&active.next_id),
                Arc::clone(&active.pending_rpc),
                active.session_id.clone(),
            )
        };

        let result = send_acp_rpc(
            &stdin,
            &next_id,
            &pending_rpc,
            "session/prompt",
            json!({
                "sessionId": session_id,
                "prompt": [{ "type": "text", "text": prompt }]
            }),
            300,
        )
        .await?;

        let stop_reason = result
            .get("stopReason")
            .and_then(|v| v.as_str())
            .unwrap_or("end_turn")
            .to_string();
        Ok(stop_reason)
    }

    pub async fn cancel(&self) -> Result<(), String> {
        let (stdin, session_id) = {
            let guard = self.session.lock().await;
            let Some(active) = guard.as_ref() else {
                return Ok(());
            };
            (Arc::clone(&active.stdin), active.session_id.clone())
        };

        let notif = json!({
            "jsonrpc": "2.0",
            "method": "session/cancel",
            "params": { "sessionId": session_id }
        });
        write_json_line(&stdin, &notif).await
    }

    pub async fn resolve_permission(
        &self,
        state: &AppState,
        request_id: String,
        approved: bool,
    ) -> Result<(), String> {
        let (stdin, pending_perms) = {
            let guard = self.session.lock().await;
            let active = guard
                .as_ref()
                .ok_or_else(|| "OpenCode ACP is not connected".to_string())?;
            (
                Arc::clone(&active.stdin),
                Arc::clone(&active.pending_permissions),
            )
        };

        let perm = pending_perms
            .lock()
            .await
            .remove(&request_id)
            .ok_or_else(|| format!("Unknown or already resolved permission request: {}", request_id))?;

        let chosen = if approved {
            perm.allow_option_id
        } else {
            perm.reject_option_id
        };

        let reply = json!({
            "jsonrpc": "2.0",
            "id": perm.jsonrpc_id,
            "result": {
                "outcome": {
                    "outcome": "selected",
                    "optionId": chosen,
                }
            }
        });
        write_json_line(&stdin, &reply).await?;

        state.push_audit(AuditEntry {
            id: Uuid::new_v4().to_string(),
            timestamp: Utc::now(),
            tool_name: perm.tool_name,
            category: perm.category,
            decision: if approved {
                "approved_and_executed".to_string()
            } else {
                "denied_by_operator".to_string()
            },
            summary: perm.summary,
            ok: approved,
        });

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_cage_policy_to_opencode_permission_json() {
        let policy = SecurityPolicy::default();
        let raw = build_opencode_permission_env(&policy, true);
        let v: Value = serde_json::from_str(&raw).unwrap();
        assert_eq!(v["edit"], "ask");
        assert_eq!(v["bash"], "ask");
        assert_eq!(v["webfetch"], "allow");
        assert_eq!(v["external_directory"], "deny");
    }

    #[test]
    fn parses_and_sorts_free_models_first() {
        let sess = json!({
            "configOptions": [
                {
                    "id": "model",
                    "currentValue": "opencode/big-pickle",
                    "options": [
                        { "value": "opencode/claude-sonnet-5-5", "name": "Personal / OpenCode/Claude Sonnet 5.5" },
                        { "value": "opencode/deepseek-v4.1-flash-free", "name": "Personal / OpenCode/DeepSeek V4.1 Flash Free" },
                        { "value": "opencode/big-pickle", "name": "Personal / OpenCode/Big Pickle" }
                    ]
                },
                {
                    "id": "mode",
                    "currentValue": "build",
                    "options": []
                }
            ]
        });
        let (cur_model, cur_mode, models) = parse_acp_models(&sess);
        assert_eq!(cur_model.as_deref(), Some("opencode/big-pickle"));
        assert_eq!(cur_mode.as_deref(), Some("build"));
        assert_eq!(models.len(), 3);
        assert_eq!(models[0].id, "opencode/big-pickle");
        assert!(models[0].is_free);
        assert_eq!(models[1].id, "opencode/deepseek-v4.1-flash-free");
        assert!(models[1].is_free);
        assert!(!models[2].is_free);
    }

    #[test]
    fn classifies_acp_tool_categories() {
        assert_eq!(classify_acp_tool("execute", "echo hi"), (ToolCategory::ShellExec, "high"));
        assert_eq!(classify_acp_tool("edit", "README.md"), (ToolCategory::FsWrite, "medium"));
        assert_eq!(classify_acp_tool("read", "package.json"), (ToolCategory::FsRead, "low"));
    }
}
