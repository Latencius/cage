import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { open } from '@tauri-apps/plugin-dialog';
import { openUrl } from '@tauri-apps/plugin-opener';
import type {
  ApprovalChallenge,
  ApprovalGrant,
  AuditEntry,
  HostBridge,
  LocalLlmEndpoint,
  McpServerConfig,
  McpServerStatus,
  McpToolInfo,
  OpenClawProbeResult,
  OpenCodeConfig,
  OpenCodePermissionEvent,
  OpenCodeProbeResult,
  OpenCodeStatus,
  OpenCodeStreamEvent,
  SecurityPolicy,
  ToolCategory,
  ToolExecResult,
} from '@cage/agent-core';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

const DEFAULT_POLICY: SecurityPolicy = {
  allowedDirs: [],
  executionMode: 'local',
  permissions: {
    fs_read: 'auto_allow',
    fs_write: 'require_approval',
    fs_delete: 'require_approval',
    shell_exec: 'require_approval',
    web_fetch: 'auto_allow',
    vm_control: 'require_approval',
    mcp_read: 'auto_allow',
    mcp_tool: 'require_approval',
    mcp_irreversible: 'require_approval',
  },
};

// In-memory browser fallback so UI can also be previewed via `vite` outside Tauri
let browserPolicy: SecurityPolicy = {
  ...DEFAULT_POLICY,
  allowedDirs: ['/Users/demo/CageWorkspace'],
};
let browserAudit: AuditEntry[] = [];
let browserMcpConfigs: McpServerConfig[] = [];
let browserMcpConnected = new Map<string, McpServerStatus>();

export async function getSecurityPolicy(): Promise<SecurityPolicy> {
  if (isTauriRuntime()) {
    const p = await invoke<SecurityPolicy>('get_security_policy');
    return {
      ...p,
      permissions: {
        ...DEFAULT_POLICY.permissions,
        ...p.permissions,
      },
    };
  }
  return structuredClone(browserPolicy);
}

export async function updateSecurityPolicy(policy: SecurityPolicy): Promise<SecurityPolicy> {
  if (isTauriRuntime()) {
    return invoke<SecurityPolicy>('update_security_policy', { policy });
  }
  browserPolicy = structuredClone(policy);
  return structuredClone(browserPolicy);
}

export async function getAuditLog(): Promise<AuditEntry[]> {
  if (isTauriRuntime()) {
    return invoke<AuditEntry[]>('get_audit_log');
  }
  return [...browserAudit];
}

export async function clearAuditLog(): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('clear_audit_log');
    return;
  }
  browserAudit = [];
}

export async function scanLocalLlms(): Promise<LocalLlmEndpoint[]> {
  if (isTauriRuntime()) {
    return invoke<LocalLlmEndpoint[]>('scan_local_llms');
  }
  const probeBrowser = async (
    id: string,
    name: string,
    baseUrl: string,
    modelsUrl: string,
    isOllama: boolean,
  ): Promise<LocalLlmEndpoint> => {
    const start = performance.now();
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1200);
      const res = await fetch(modelsUrl, { signal: ctrl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error('offline');
      const json = (await res.json()) as {
        models?: Array<{ name?: string }>;
        data?: Array<{ id?: string }>;
      };
      const models = isOllama
        ? (json.models ?? []).map((m) => m.name).filter((x): x is string => Boolean(x))
        : (json.data ?? []).map((m) => m.id).filter((x): x is string => Boolean(x));
      return {
        id,
        name,
        baseUrl,
        online: true,
        models,
        latencyMs: Math.round(performance.now() - start),
      };
    } catch {
      return { id, name, baseUrl, online: false, models: [], latencyMs: null };
    }
  };
  return Promise.all([
    probeBrowser('ollama', 'Ollama', 'http://127.0.0.1:11434/v1', 'http://127.0.0.1:11434/api/tags', true),
    probeBrowser('lmstudio', 'LM Studio', 'http://127.0.0.1:1234/v1', 'http://127.0.0.1:1234/v1/models', false),
  ]);
}

export async function probeOpenClawGateway(wsUrl: string): Promise<OpenClawProbeResult> {
  if (isTauriRuntime()) {
    return invoke<OpenClawProbeResult>('probe_openclaw_gateway', { wsUrl });
  }
  const httpUrl = wsUrl.replace(/^ws:/, 'http:').replace(/^wss:/, 'https:');
  const start = performance.now();
  try {
    const res = await fetch(httpUrl);
    return {
      wsUrl,
      httpUrl,
      reachable: res.ok,
      latencyMs: Math.round(performance.now() - start),
      detail: `Gateway HTTP responded (${res.status})`,
    };
  } catch (err) {
    return {
      wsUrl,
      httpUrl,
      reachable: false,
      latencyMs: null,
      detail: err instanceof Error ? err.message : 'Unreachable',
    };
  }
}

const DEFAULT_OPENCODE_PREVIEW_MODELS = [
  { id: 'opencode/big-pickle', name: 'Big Pickle', isFree: true },
  { id: 'opencode/deepseek-v4.1-flash-free', name: 'DeepSeek V4.1 Flash Free', isFree: true },
  { id: 'opencode/mimo-v2.6-flash-free', name: 'MiMo-V2.6-Flash Free', isFree: true },
  { id: 'opencode/nemotron-3.5-lightning-free', name: 'Nemotron 3.5 Lightning Free', isFree: true },
  { id: 'opencode/nemotron-3.5-super-vl-free', name: 'Nemotron 3.5 Super VL Free', isFree: true },
];

let browserOpenCodeStatus: OpenCodeStatus = {
  status: 'disconnected',
  binaryPath: null,
  agentVersion: null,
  sessionId: null,
  currentModel: null,
  currentMode: null,
  cwd: null,
  models: [],
  error: null,
};

export async function probeOpenCodeCli(binaryPath?: string): Promise<OpenCodeProbeResult> {
  if (isTauriRuntime()) {
    return invoke<OpenCodeProbeResult>('probe_opencode_cli', {
      binaryPath: binaryPath?.trim() || null,
    });
  }
  return {
    installed: true,
    binaryPath: '/usr/local/bin/opencode (Browser Preview)',
    version: '1.19.3-preview',
    detail: 'Browser preview mock (run Cage desktop app for real opencode acp)',
  };
}

export async function opencodeConnect(config: OpenCodeConfig): Promise<OpenCodeStatus> {
  if (isTauriRuntime()) {
    return invoke<OpenCodeStatus>('opencode_connect', { config });
  }
  browserOpenCodeStatus = {
    status: 'connected',
    binaryPath: config.binaryPath || 'opencode',
    agentVersion: '1.19.3-preview',
    sessionId: `ses_preview_${Date.now()}`,
    currentModel: config.model || 'opencode/big-pickle',
    currentMode: config.mode || 'build',
    cwd: config.cwd || '/Users/demo/CageWorkspace',
    models: DEFAULT_OPENCODE_PREVIEW_MODELS,
    error: null,
  };
  return structuredClone(browserOpenCodeStatus);
}

export async function opencodeDisconnect(): Promise<OpenCodeStatus> {
  if (isTauriRuntime()) {
    return invoke<OpenCodeStatus>('opencode_disconnect');
  }
  browserOpenCodeStatus = {
    status: 'disconnected',
    binaryPath: null,
    agentVersion: null,
    sessionId: null,
    currentModel: null,
    currentMode: null,
    cwd: null,
    models: [],
    error: null,
  };
  return structuredClone(browserOpenCodeStatus);
}

export async function opencodeStatus(): Promise<OpenCodeStatus> {
  if (isTauriRuntime()) {
    return invoke<OpenCodeStatus>('opencode_status');
  }
  return structuredClone(browserOpenCodeStatus);
}

export async function opencodeSetModel(modelId: string): Promise<OpenCodeStatus> {
  if (isTauriRuntime()) {
    return invoke<OpenCodeStatus>('opencode_set_model', { modelId });
  }
  browserOpenCodeStatus = { ...browserOpenCodeStatus, currentModel: modelId };
  return structuredClone(browserOpenCodeStatus);
}

export async function opencodeSetMode(mode: 'build' | 'plan'): Promise<OpenCodeStatus> {
  if (isTauriRuntime()) {
    return invoke<OpenCodeStatus>('opencode_set_mode', { mode });
  }
  browserOpenCodeStatus = { ...browserOpenCodeStatus, currentMode: mode };
  return structuredClone(browserOpenCodeStatus);
}

export async function opencodePrompt(prompt: string): Promise<string> {
  if (isTauriRuntime()) {
    return invoke<string>('opencode_prompt', { prompt });
  }
  return `[Browser Preview] OpenCode (${browserOpenCodeStatus.currentModel ?? 'opencode/big-pickle'}) simulated response for: ${prompt}`;
}

export async function opencodeCancel(): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('opencode_cancel');
  }
}

export async function opencodeResolvePermission(
  requestId: string,
  approved: boolean,
): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('opencode_resolve_permission', { requestId, approved });
  }
}

export async function listenOpenCodeEvents(
  onEvent: (evt: OpenCodeStreamEvent) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<OpenCodeStreamEvent>('opencode://event', (event) => onEvent(event.payload));
}

export async function listenOpenCodePermissions(
  onPerm: (perm: OpenCodePermissionEvent) => void,
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<OpenCodePermissionEvent>('opencode://permission', (event) => onPerm(event.payload));
}

export async function getMcpServers(): Promise<McpServerConfig[]> {
  if (isTauriRuntime()) {
    return invoke<McpServerConfig[]>('get_mcp_servers');
  }
  return structuredClone(browserMcpConfigs);
}

export async function saveMcpServers(servers: McpServerConfig[]): Promise<McpServerConfig[]> {
  if (isTauriRuntime()) {
    return invoke<McpServerConfig[]>('save_mcp_servers', { servers });
  }
  browserMcpConfigs = structuredClone(servers);
  return structuredClone(browserMcpConfigs);
}

export async function mcpConnectServer(config: McpServerConfig): Promise<McpServerStatus> {
  if (isTauriRuntime()) {
    return invoke<McpServerStatus>('mcp_connect_server', { config });
  }
  const status: McpServerStatus = {
    id: config.id,
    name: config.name,
    transport: config.transport,
    connected: true,
    serverInfo: 'Browser Preview MCP Mock v1.0',
    tools: [
      {
        serverId: config.id,
        serverName: config.name,
        name: 'read_status',
        description: 'Read server status (MCP readOnlyHint=true)',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
        reversibility: 'read_only',
        category: 'mcp_read',
      },
      {
        serverId: config.id,
        serverName: config.name,
        name: 'save_draft',
        description: 'Create or update a reversible local draft',
        inputSchema: { type: 'object', properties: { text: { type: 'string' } } },
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        reversibility: 'reversible',
        category: 'mcp_tool',
      },
      {
        serverId: config.id,
        serverName: config.name,
        name: 'delete_record',
        description: 'Permanently delete a record (MCP destructiveHint=true)',
        inputSchema: { type: 'object', properties: { id: { type: 'string' } } },
        annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
        reversibility: 'irreversible',
        category: 'mcp_irreversible',
      },
    ],
    error: null,
  };
  browserMcpConnected.set(config.id, status);
  return status;
}

export async function mcpDisconnectServer(serverId: string): Promise<void> {
  if (isTauriRuntime()) {
    await invoke('mcp_disconnect_server', { serverId });
    return;
  }
  browserMcpConnected.delete(serverId);
}

export async function mcpListStatuses(): Promise<McpServerStatus[]> {
  if (isTauriRuntime()) {
    return invoke<McpServerStatus[]>('mcp_list_statuses');
  }
  return browserMcpConfigs.map(
    (cfg) =>
      browserMcpConnected.get(cfg.id) ?? {
        id: cfg.id,
        name: cfg.name,
        transport: cfg.transport,
        connected: false,
        serverInfo: null,
        tools: [],
        error: null,
      },
  );
}

export async function mcpListTools(): Promise<McpToolInfo[]> {
  if (isTauriRuntime()) {
    return invoke<McpToolInfo[]>('mcp_list_tools');
  }
  return Array.from(browserMcpConnected.values()).flatMap((s) => s.tools);
}

export interface StarterWorkspaceResult {
  path: string;
  policy: SecurityPolicy;
  createdFiles: string[];
}

export async function initStarterWorkspace(): Promise<StarterWorkspaceResult> {
  if (isTauriRuntime()) {
    const res = await invoke<StarterWorkspaceResult>('init_starter_workspace');
    return {
      ...res,
      policy: {
        ...res.policy,
        permissions: {
          ...DEFAULT_POLICY.permissions,
          ...res.policy.permissions,
        },
      },
    };
  }
  const sandboxPath = '/Users/demo/CageSandbox';
  if (!browserPolicy.allowedDirs.includes(sandboxPath)) {
    browserPolicy = {
      ...browserPolicy,
      allowedDirs: [...browserPolicy.allowedDirs, sandboxPath],
    };
  }
  browserAudit.push({
    id: `aud_${Date.now()}`,
    timestamp: new Date().toISOString(),
    toolName: 'init_starter_workspace',
    category: 'fs_write',
    decision: 'user_quick_start',
    summary: `[Preview] Initialized starter sandbox ${sandboxPath}`,
    ok: true,
  });
  return {
    path: sandboxPath,
    policy: structuredClone(browserPolicy),
    createdFiles: ['welcome.md', 'project-notes.md', 'temp-draft.txt'],
  };
}

export async function openExternalUrl(url: string): Promise<void> {
  if (isTauriRuntime()) {
    await openUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function pickAllowedFolder(): Promise<string | null> {
  if (isTauriRuntime()) {
    const selected = await open({
      directory: true,
      multiple: false,
      title: 'Select an allowed workspace folder for Cage',
    });
    return typeof selected === 'string' ? selected : null;
  }
  const entered = window.prompt(
    'Enter allowed folder path (Browser Preview):',
    '/Users/demo/Workspace',
  );
  return entered?.trim() || null;
}

export const tauriHostBridge: HostBridge = {
  getPolicy: getSecurityPolicy,

  async requestApproval(
    toolName: string,
    category: ToolCategory,
    summary: string,
    args: Record<string, unknown>,
  ): Promise<ApprovalChallenge> {
    if (isTauriRuntime()) {
      return invoke<ApprovalChallenge>('request_tool_approval', {
        toolName,
        category,
        summary,
        args,
      });
    }
    return {
      approvalId: `web_apr_${Date.now()}`,
      toolName,
      category,
      summary,
      argsHash: 'browser-preview-hash',
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
    };
  },

  async approveRequest(approvalId: string): Promise<ApprovalGrant> {
    if (isTauriRuntime()) {
      return invoke<ApprovalGrant>('approve_tool_request', { approvalId });
    }
    return {
      approvalId,
      approvalToken: `web_grant_${Date.now()}`,
      expiresAt: new Date(Date.now() + 120_000).toISOString(),
    };
  },

  async denyRequest(approvalId: string): Promise<void> {
    if (isTauriRuntime()) {
      await invoke('deny_tool_request', { approvalId });
    }
  },

  async executeLocalTool(
    toolName: string,
    args: Record<string, unknown>,
    approvalToken?: string,
  ): Promise<ToolExecResult> {
    if (isTauriRuntime()) {
      return invoke<ToolExecResult>('execute_local_tool', {
        toolName,
        args,
        approvalToken: approvalToken ?? null,
      });
    }
    browserAudit.push({
      id: `aud_${Date.now()}`,
      timestamp: new Date().toISOString(),
      toolName,
      category: toolName === 'run_shell' ? 'shell_exec' : 'fs_write',
      decision: approvalToken ? 'approved_and_executed' : 'auto_allowed',
      summary: `[Preview] Executed ${toolName} with ${JSON.stringify(args)}`,
      ok: true,
    });
    return {
      ok: true,
      output: `[Browser Preview] Simulated ${toolName}(${JSON.stringify(args)}) inside ${browserPolicy.allowedDirs[0] ?? '.'}`,
      truncated: false,
    };
  },

  listMcpTools: mcpListTools,

  async callMcpTool(
    serverId: string,
    toolName: string,
    args: Record<string, unknown>,
    approvalToken?: string,
  ): Promise<ToolExecResult> {
    if (isTauriRuntime()) {
      return invoke<ToolExecResult>('mcp_call_tool', {
        serverId,
        toolName,
        args,
        approvalToken: approvalToken ?? null,
      });
    }
    return {
      ok: true,
      output: `[Browser Preview] Simulated MCP ${serverId}.${toolName}(${JSON.stringify(args)})`,
      truncated: false,
    };
  },

  async proxyHttp(req) {
    if (isTauriRuntime()) {
      return invoke<{ status: number; ok: boolean; body: string }>('proxy_http', { req });
    }
    const res = await fetch(req.url, {
      method: req.method,
      headers: req.headers,
      body: req.body,
    });
    return { status: res.status, ok: res.ok, body: await res.text() };
  },
};
