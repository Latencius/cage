export type PermissionLevel = 'auto_allow' | 'require_approval' | 'deny';

export type ToolCategory =
  | 'fs_read'
  | 'fs_write'
  | 'fs_delete'
  | 'shell_exec'
  | 'web_fetch'
  | 'vm_control'
  | 'mcp_read'
  | 'mcp_tool'
  | 'mcp_irreversible';

export type ExecutionMode = 'local' | 'isolated_vm';

export type AgentRuntime = 'builtin' | 'openclaw' | 'opencode';

export interface OpenCodeModelOption {
  id: string;
  name: string;
  isFree: boolean;
}

export interface OpenCodeProbeResult {
  installed: boolean;
  binaryPath: string | null;
  version: string | null;
  detail: string;
}

export interface OpenCodeConfig {
  binaryPath: string;
  model: string;
  mode: 'build' | 'plan';
  cwd: string;
  requireApproval: boolean;
}

export interface OpenCodeStatus {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  binaryPath: string | null;
  agentVersion: string | null;
  sessionId: string | null;
  currentModel: string | null;
  currentMode: string | null;
  cwd: string | null;
  models: OpenCodeModelOption[];
  error: string | null;
}

export interface OpenCodeStreamEvent {
  kind: 'thought_chunk' | 'message_chunk' | 'tool_call' | 'tool_result' | 'usage' | 'status' | 'error';
  toolCallId?: string | null;
  title?: string | null;
  detail?: string | null;
  ok?: boolean | null;
  category?: string | null;
  risk?: RiskLevel | null;
}

export interface OpenCodePermissionEvent {
  requestId: string;
  toolName: string;
  category: ToolCategory;
  risk: RiskLevel;
  summary: string;
  args: Record<string, unknown>;
  argsHash: string;
}

export type RiskLevel = 'low' | 'medium' | 'high';

export type McpTransport = 'stdio' | 'http';

export interface McpServerConfig {
  id: string;
  name: string;
  transport: McpTransport;
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  enabled: boolean;
}

export interface McpToolAnnotations {
  title?: string | null;
  readOnlyHint?: boolean | null;
  destructiveHint?: boolean | null;
  idempotentHint?: boolean | null;
  openWorldHint?: boolean | null;
}

export type McpReversibility = 'read_only' | 'reversible' | 'irreversible';

export interface McpToolInfo {
  serverId: string;
  serverName: string;
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: McpToolAnnotations | null;
  reversibility?: McpReversibility;
  category?: ToolCategory;
}

export interface McpServerStatus {
  id: string;
  name: string;
  transport: McpTransport;
  connected: boolean;
  serverInfo: string | null;
  tools: McpToolInfo[];
  error: string | null;
}

export interface OpenClawConfig {
  wsUrl: string;
  token: string;
  sessionKey: string;
  requireSendApproval: boolean;
}

export interface OpenClawProbeResult {
  wsUrl: string;
  httpUrl: string;
  reachable: boolean;
  latencyMs: number | null;
  detail: string;
}

export interface OpenClawConnectionState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  protocol: number | null;
  serverNote: string | null;
  error?: string;
}

export interface SecurityPolicy {
  allowedDirs: string[];
  permissions: Record<ToolCategory, PermissionLevel>;
  executionMode: ExecutionMode;
}

export interface LocalLlmEndpoint {
  id: string;
  name: string;
  baseUrl: string;
  online: boolean;
  models: string[];
  latencyMs: number | null;
}

export interface LlmConfig {
  providerName: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  demoMode?: boolean;
}

export interface ApprovalChallenge {
  approvalId: string;
  toolName: string;
  category: ToolCategory;
  summary: string;
  argsHash: string;
  expiresAt: string;
}

export interface ApprovalGrant {
  approvalId: string;
  approvalToken: string;
  expiresAt: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  toolName: string;
  category: ToolCategory;
  decision: string;
  summary: string;
  ok: boolean;
}

export interface ToolExecResult {
  ok: boolean;
  output: string;
  truncated: boolean;
  screenshotBase64?: string;
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  name?: string;
  tool_calls?: ParsedToolCall[];
}

export interface ParsedToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export interface TimelineEvent {
  id: string;
  timestamp: string;
  kind:
    | 'user'
    | 'thought'
    | 'tool_call'
    | 'approval_pending'
    | 'approval_granted'
    | 'approval_denied'
    | 'tool_result'
    | 'assistant'
    | 'error'
    | 'mode_switch';
  title: string;
  detail?: string;
  toolName?: string;
  category?: ToolCategory;
  risk?: RiskLevel;
  args?: Record<string, unknown>;
  ok?: boolean;
  screenshotBase64?: string;
}

export interface PendingApprovalView {
  challenge: ApprovalChallenge;
  toolName: string;
  category: ToolCategory;
  risk: RiskLevel;
  args: Record<string, unknown>;
  summary: string;
}

export interface VmSessionState {
  status: 'idle' | 'starting' | 'running' | 'error';
  sandboxId: string | null;
  streamUrl: string | null;
  interactiveStreamUrl: string | null;
  takeover: boolean;
  error?: string;
}

export type HttpProxyFn = (req: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
}) => Promise<{ status: number; ok: boolean; body: string }>;

export interface HostBridge {
  getPolicy(): Promise<SecurityPolicy>;
  requestApproval(
    toolName: string,
    category: ToolCategory,
    summary: string,
    args: Record<string, unknown>,
  ): Promise<ApprovalChallenge>;
  approveRequest(approvalId: string): Promise<ApprovalGrant>;
  denyRequest(approvalId: string): Promise<void>;
  executeLocalTool(
    toolName: string,
    args: Record<string, unknown>,
    approvalToken?: string,
  ): Promise<ToolExecResult>;
  listMcpTools?: () => Promise<McpToolInfo[]>;
  callMcpTool?: (
    serverId: string,
    toolName: string,
    args: Record<string, unknown>,
    approvalToken?: string,
  ) => Promise<ToolExecResult>;
  proxyHttp?: HttpProxyFn;
}
