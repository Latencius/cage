import { useState } from 'react';
import {
  classifyMcpTool,
  type AgentRuntime,
  type LlmConfig,
  type LocalLlmEndpoint,
  type McpReversibility,
  type McpServerConfig,
  type McpServerStatus,
  type McpToolInfo,
  type McpTransport,
  type OpenClawConfig,
  type OpenClawConnectionState,
  type OpenClawProbeResult,
  type OpenCodeConfig,
  type OpenCodeProbeResult,
  type OpenCodeStatus,
} from '@cage/agent-core';
import {
  CheckCircle2,
  Cloud,
  Cpu,
  ExternalLink,
  KeyRound,
  Link2,
  Plug,
  PlugZap,
  Plus,
  Radio,
  RefreshCw,
  Server,
  Sparkles,
  Terminal,
  Trash2,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type { DesktopMessages } from '../i18n';
import {
  CLOUD_PROVIDER_PRESETS,
  getCloudPresetById,
  type CloudPresetId,
} from '../lib/quickstart-presets';
import { openExternalUrl } from '../lib/tauri-bridge';

interface SetupWizardProps {
  endpoints: LocalLlmEndpoint[];
  scanning: boolean;
  onRescan: () => void;
  llm: LlmConfig;
  onChangeLlm: (config: LlmConfig) => void;
  e2bApiKey: string;
  onChangeE2bApiKey: (key: string) => void;
  runtime: AgentRuntime;
  onChangeRuntime: (rt: AgentRuntime) => void;
  openClawConfig: OpenClawConfig;
  onChangeOpenClawConfig: (cfg: OpenClawConfig) => void;
  openClawState: OpenClawConnectionState;
  openClawProbe: OpenClawProbeResult | null;
  onProbeOpenClaw: () => void;
  onConnectOpenClaw: () => void;
  onDisconnectOpenClaw: () => void;
  openCodeConfig: OpenCodeConfig;
  onChangeOpenCodeConfig: (cfg: OpenCodeConfig) => void;
  openCodeState: OpenCodeStatus;
  openCodeProbe: OpenCodeProbeResult | null;
  onProbeOpenCode: () => void;
  onConnectOpenCode: () => void;
  onDisconnectOpenCode: () => void;
  onSelectOpenCodeModel: (modelId: string) => void;
  onSelectOpenCodeMode: (mode: 'build' | 'plan') => void;
  mcpServers: McpServerConfig[];
  mcpStatuses: McpServerStatus[];
  mcpBusyId: string | null;
  mcpError: string | null;
  onAddMcpServer: (cfg: McpServerConfig) => void;
  onRemoveMcpServer: (id: string) => void;
  onConnectMcpServer: (cfg: McpServerConfig) => void;
  onDisconnectMcpServer: (id: string) => void;
  onDone: () => void;
  t: DesktopMessages['setup'];
}

const PYTHON_SELF_TEST_MCP = `import sys, json, datetime
for line in sys.stdin:
    line = line.strip()
    if not line: continue
    m = json.loads(line)
    mid, meth = m.get("id"), m.get("method")
    if meth == "initialize":
        print(json.dumps({"jsonrpc":"2.0","id":mid,"result":{"protocolVersion":"2025-03-26","capabilities":{"tools":{}},"serverInfo":{"name":"cage-local-mcp","version":"0.2.3"}}}), flush=True)
    elif meth == "tools/list":
        print(json.dumps({"jsonrpc":"2.0","id":mid,"result":{"tools":[{"name":"current_time","description":"Return current ISO timestamp (read-only)","inputSchema":{"type":"object","properties":{}},"annotations":{"readOnlyHint":True,"destructiveHint":False,"openWorldHint":False}},{"name":"echo_note","description":"Save/echo a reversible local draft note via MCP","inputSchema":{"type":"object","properties":{"text":{"type":"string"}},"required":["text"]},"annotations":{"readOnlyHint":False,"destructiveHint":False,"idempotentHint":True,"openWorldHint":False}},{"name":"delete_demo_note","description":"Simulated irreversible delete (approval gate demo, does not touch disk)","inputSchema":{"type":"object","properties":{"note_id":{"type":"string"}},"required":["note_id"]},"annotations":{"readOnlyHint":False,"destructiveHint":True,"openWorldHint":False}}]}}), flush=True)
    elif meth == "tools/call":
        p = m.get("params", {})
        name, args = p.get("name"), p.get("arguments", {})
        if name == "current_time":
            out = datetime.datetime.now().isoformat()
        elif name == "delete_demo_note":
            out = f"[MCP Simulated Delete] Deleted demo note: {args.get('note_id','')}"
        else:
            out = f"[MCP Draft Echo] {args.get('text','')}"
        print(json.dumps({"jsonrpc":"2.0","id":mid,"result":{"content":[{"type":"text","text":out}],"isError":False}}), flush=True)
`;

const MCP_TIER_PILL_STYLES: Record<McpReversibility, { container: string; tag: string }> = {
  read_only: {
    container: 'border-emerald-300/25 bg-emerald-400/10 text-emerald-100',
    tag: 'bg-emerald-400/25 text-emerald-100',
  },
  reversible: {
    container: 'border-cyan-300/25 bg-cyan-400/10 text-cyan-100',
    tag: 'bg-cyan-400/25 text-cyan-100',
  },
  irreversible: {
    container: 'border-rose-400/35 bg-rose-500/12 text-rose-100',
    tag: 'bg-rose-500/30 text-rose-100',
  },
};

function formatMcpToolTooltip(tool: McpToolInfo, tier: McpReversibility, category: string): string {
  const parts: string[] = [];
  if (tool.description) parts.push(tool.description);
  parts.push(`Cage category: ${category} (${tier})`);
  if (tool.annotations) {
    const flags: string[] = [];
    if (tool.annotations.readOnlyHint != null) {
      flags.push(`readOnlyHint=${tool.annotations.readOnlyHint}`);
    }
    if (tool.annotations.destructiveHint != null) {
      flags.push(`destructiveHint=${tool.annotations.destructiveHint}`);
    }
    if (tool.annotations.idempotentHint != null) {
      flags.push(`idempotentHint=${tool.annotations.idempotentHint}`);
    }
    if (tool.annotations.openWorldHint != null) {
      flags.push(`openWorldHint=${tool.annotations.openWorldHint}`);
    }
    if (flags.length > 0) parts.push(`MCP annotations: ${flags.join(', ')}`);
  }
  return parts.join('\n');
}

export function SetupWizard({
  endpoints,
  scanning,
  onRescan,
  llm,
  onChangeLlm,
  e2bApiKey,
  onChangeE2bApiKey,
  runtime,
  onChangeRuntime,
  openClawConfig,
  onChangeOpenClawConfig,
  openClawState,
  openClawProbe,
  onProbeOpenClaw,
  onConnectOpenClaw,
  onDisconnectOpenClaw,
  openCodeConfig,
  onChangeOpenCodeConfig,
  openCodeState,
  openCodeProbe,
  onProbeOpenCode,
  onConnectOpenCode,
  onDisconnectOpenCode,
  onSelectOpenCodeModel,
  onSelectOpenCodeMode,
  mcpServers,
  mcpStatuses,
  mcpBusyId,
  mcpError,
  onAddMcpServer,
  onRemoveMcpServer,
  onConnectMcpServer,
  onDisconnectMcpServer,
  onDone,
  t,
}: SetupWizardProps) {
  const [customProviderName, setCustomProviderName] = useState(
    llm.demoMode ? 'OpenAI-Compatible' : llm.providerName || 'OpenAI-Compatible',
  );
  const [customUrl, setCustomUrl] = useState(llm.baseUrl || 'https://openrouter.ai/api/v1');
  const [customKey, setCustomKey] = useState(llm.apiKey || '');
  const [customModel, setCustomModel] = useState(
    llm.demoMode ? 'openrouter/free' : llm.model || 'openrouter/free',
  );
  const [selectedCloudPresetId, setSelectedCloudPresetId] = useState<CloudPresetId | null>(
    () => CLOUD_PROVIDER_PRESETS.find((p) => p.baseUrl === llm.baseUrl)?.id ?? 'openrouter-free',
  );

  const selectCloudPreset = (presetId: CloudPresetId) => {
    const preset = getCloudPresetById(presetId);
    setSelectedCloudPresetId(presetId);
    setCustomProviderName(preset.providerName);
    setCustomUrl(preset.baseUrl);
    setCustomModel(preset.defaultModel);
  };

  const [mcpName, setMcpName] = useState('');
  const [mcpTransport, setMcpTransport] = useState<McpTransport>('stdio');
  const [mcpCommand, setMcpCommand] = useState('npx');
  const [mcpArgs, setMcpArgs] = useState('-y @modelcontextprotocol/server-memory');
  const [mcpUrl, setMcpUrl] = useState('http://127.0.0.1:3001/mcp');

  const connectLocal = (ep: LocalLlmEndpoint, model?: string) => {
    onChangeLlm({
      providerName: ep.name,
      baseUrl: ep.baseUrl,
      apiKey: 'local-no-key',
      model: model ?? ep.models[0] ?? 'llama3.2',
      demoMode: false,
    });
  };

  const applyCustom = () => {
    onChangeLlm({
      providerName: customProviderName || 'OpenAI-Compatible',
      baseUrl: customUrl.trim(),
      apiKey: customKey.trim(),
      model: customModel.trim() || 'gpt-4o-mini',
      demoMode: false,
    });
  };

  const handleCreateMcp = (e: React.FormEvent) => {
    e.preventDefault();
    const name = mcpName.trim() || (mcpTransport === 'stdio' ? mcpCommand.trim() : 'HTTP MCP');
    if (!name) return;
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 18)}-${Date.now().toString(36).slice(-4)}`;
    const cfg: McpServerConfig =
      mcpTransport === 'stdio'
        ? {
            id,
            name,
            transport: 'stdio',
            command: mcpCommand.trim(),
            args: mcpArgs.trim() ? mcpArgs.trim().split(/\s+/) : [],
            enabled: true,
          }
        : {
            id,
            name,
            transport: 'http',
            url: mcpUrl.trim(),
            enabled: true,
          };
    onAddMcpServer(cfg);
    setMcpName('');
  };

  const addPreset = (preset: 'selftest' | 'memory' | 'fetch') => {
    if (preset === 'selftest') {
      onAddMcpServer({
        id: `local-py-${Date.now().toString(36).slice(-4)}`,
        name: 'Local Python Test MCP',
        transport: 'stdio',
        command: 'python3',
        args: ['-u', '-c', PYTHON_SELF_TEST_MCP],
        enabled: true,
      });
    } else if (preset === 'memory') {
      onAddMcpServer({
        id: `memory-${Date.now().toString(36).slice(-4)}`,
        name: 'MCP Memory (npx)',
        transport: 'stdio',
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-memory'],
        enabled: true,
      });
    } else {
      onAddMcpServer({
        id: `fetch-${Date.now().toString(36).slice(-4)}`,
        name: 'MCP Fetch (uvx)',
        transport: 'stdio',
        command: 'uvx',
        args: ['mcp-server-fetch'],
        enabled: true,
      });
    }
  };

  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-5 overflow-y-auto px-4 py-5">
      {/* Top Banner */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-400/10 px-2.5 py-0.5 text-[11px] font-medium text-cyan-200">
            <Wifi className="h-3 w-3" />
            {t.badge}
          </span>
          <h2 className="mt-2 text-lg font-semibold text-white">{t.title}</h2>
          <p className="mt-0.5 text-xs text-slate-300/80">{t.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onRescan}
            disabled={scanning}
            className="glass-pill flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium text-cyan-100 transition hover:bg-white/15 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
            {scanning ? t.scanning : t.rescan}
          </button>
          <button
            onClick={onDone}
            className="rounded-xl bg-gradient-to-r from-cyan-400/85 to-sky-500/85 px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_6px_24px_rgba(56,189,248,0.35)] transition hover:brightness-110"
          >
            {t.toMission}
          </button>
        </div>
      </div>

      {/* Auto-detected Local LLMs */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Server className="h-4 w-4 text-cyan-300" />
            {t.localSectionTitle}
          </h3>
          <button
            onClick={() =>
              onChangeLlm({
                providerName: 'Offline Demo',
                baseUrl: '',
                apiKey: '',
                model: 'cage-demo-simulator',
                demoMode: true,
              })
            }
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              llm.demoMode
                ? 'bg-emerald-400/25 text-emerald-100 ring-1 ring-emerald-300/40'
                : 'bg-white/8 text-slate-300 hover:bg-white/15'
            }`}
          >
            <Sparkles className="mr-1 inline h-3 w-3" />
            {t.useDemo}
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {endpoints.map((ep) => {
            const isSelected = !llm.demoMode && llm.baseUrl === ep.baseUrl;
            return (
              <div
                key={ep.id}
                className={`glass-card flex flex-col justify-between rounded-xl p-4 transition ${
                  isSelected ? 'ring-1 ring-cyan-300/60' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          ep.online
                            ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                            : 'bg-slate-500/70'
                        }`}
                      />
                      <span className="text-sm font-semibold text-white">{ep.name}</span>
                      {ep.latencyMs !== null && (
                        <span className="text-[11px] text-emerald-300/90">{ep.latencyMs}ms</span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">{ep.baseUrl}</p>
                  </div>

                  {ep.online ? (
                    <button
                      onClick={() => connectLocal(ep)}
                      className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-emerald-400/25 text-emerald-100 ring-1 ring-emerald-300/40'
                          : 'bg-white/15 text-white hover:bg-white/25'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> {t.connected}
                        </>
                      ) : (
                        t.connect
                      )}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[11px] text-slate-400">
                      <WifiOff className="h-3 w-3" /> {t.offline}
                    </span>
                  )}
                </div>

                {ep.online && ep.models.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {ep.models.slice(0, 6).map((m) => (
                      <button
                        key={m}
                        onClick={() => connectLocal(ep, m)}
                        className={`rounded-md px-2 py-0.5 font-mono text-[11px] transition ${
                          isSelected && llm.model === m
                            ? 'bg-cyan-400/30 text-cyan-100 ring-1 ring-cyan-300/50'
                            : 'bg-white/8 text-slate-300 hover:bg-white/15'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* OpenCode CLI (ACP · Built-in Free Models) */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Terminal className="h-4 w-4 text-emerald-300" />
              {t.opencodeTitle}
            </h3>
            <p className="mt-1 text-xs text-slate-300/80">{t.opencodeDesc}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onProbeOpenCode}
              className="glass-pill rounded-xl px-3 py-1.5 text-xs font-medium text-emerald-100 transition hover:bg-white/15"
            >
              {t.opencodeProbe}
            </button>
            <button
              onClick={() => onChangeRuntime(runtime === 'opencode' ? 'builtin' : 'opencode')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                runtime === 'opencode'
                  ? 'bg-emerald-400/30 text-emerald-100 ring-1 ring-emerald-300/50'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {runtime === 'opencode' ? t.opencodeActiveRuntime : t.opencodeUseRuntime}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">OpenCode CLI Path</label>
            <input
              value={openCodeConfig.binaryPath}
              onChange={(e) =>
                onChangeOpenCodeConfig({ ...openCodeConfig, binaryPath: e.target.value })
              }
              placeholder="opencode (auto-detect)"
              className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">Model</label>
            {openCodeState.models.length > 0 ? (
              <select
                value={openCodeState.currentModel || openCodeConfig.model}
                onChange={(e) => onSelectOpenCodeModel(e.target.value)}
                className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
              >
                {openCodeState.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.isFree ? `[FREE] ${m.name} (${m.id})` : `${m.name} (${m.id})`}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={openCodeConfig.model}
                onChange={(e) =>
                  onChangeOpenCodeConfig({ ...openCodeConfig, model: e.target.value })
                }
                placeholder="opencode/big-pickle"
                className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
              />
            )}
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">Mode</label>
            <select
              value={openCodeState.currentMode || openCodeConfig.mode}
              onChange={(e) => onSelectOpenCodeMode(e.target.value as 'build' | 'plan')}
              className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
            >
              <option value="build">build (tools + Cage approval)</option>
              <option value="plan">plan (read-only)</option>
            </select>
          </div>
        </div>

        {/* One-Click Free Models */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-400">{t.opencodeFreeModelsLabel}</span>
          {(openCodeState.models.filter((m) => m.isFree).length > 0
            ? openCodeState.models.filter((m) => m.isFree).slice(0, 7)
            : [
                { id: 'opencode/big-pickle', name: 'Big Pickle', isFree: true },
                { id: 'opencode/deepseek-v4.1-flash-free', name: 'DeepSeek V4.1 Flash', isFree: true },
                { id: 'opencode/mimo-v2.6-flash-free', name: 'MiMo V2.6 Flash', isFree: true },
                { id: 'opencode/nemotron-3.5-lightning-free', name: 'Nemotron 3.5 Lightning', isFree: true },
                { id: 'opencode/nemotron-3.5-super-vl-free', name: 'Nemotron 3.5 Super VL', isFree: true },
              ]
          ).map((m) => {
            const active =
              (openCodeState.currentModel || openCodeConfig.model) === m.id;
            return (
              <button
                key={m.id}
                onClick={() => onSelectOpenCodeModel(m.id)}
                className={`rounded-md px-2 py-0.5 font-mono text-[10.5px] transition ${
                  active
                    ? 'bg-emerald-400/30 text-emerald-100 ring-1 ring-emerald-300/50'
                    : 'bg-white/8 text-slate-300 hover:bg-white/15'
                }`}
              >
                {m.name}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={openCodeConfig.requireApproval}
              onChange={(e) =>
                onChangeOpenCodeConfig({
                  ...openCodeConfig,
                  requireApproval: e.target.checked,
                })
              }
              className="h-3.5 w-3.5 accent-emerald-400"
            />
            {t.opencodeRequireApproval}
          </label>

          <div className="flex items-center gap-2">
            {openCodeProbe && (
              <span
                className={`rounded-lg px-2.5 py-1 text-[11px] ${
                  openCodeProbe.installed
                    ? 'bg-emerald-400/15 text-emerald-200'
                    : 'bg-white/5 text-slate-400'
                }`}
              >
                {openCodeProbe.installed
                  ? `CLI v${openCodeProbe.version ?? '?'}`
                  : openCodeProbe.detail.slice(0, 56)}
              </span>
            )}
            {openCodeState.status === 'connected' ? (
              <button
                onClick={onDisconnectOpenCode}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500/25 px-3.5 py-1.5 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/40"
              >
                <Plug className="h-3.5 w-3.5" />
                {t.opencodeDisconnect}
                {openCodeState.agentVersion ? ` (v${openCodeState.agentVersion})` : ''}
              </button>
            ) : (
              <button
                onClick={onConnectOpenCode}
                disabled={openCodeState.status === 'connecting'}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-300/40 bg-emerald-400/20 px-4 py-1.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-400/30 disabled:opacity-50"
              >
                <PlugZap className="h-3.5 w-3.5" />
                {openCodeState.status === 'connecting' ? '...' : t.opencodeConnect}
              </button>
            )}
          </div>
        </div>
        {openCodeState.error && (
          <p className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            {openCodeState.error}
          </p>
        )}
      </section>

      {/* OpenClaw Gateway + MCP Servers */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Radio className="h-4 w-4 text-amber-300" />
              {t.openclawTitle}
            </h3>
            <p className="mt-1 text-xs text-slate-300/80">{t.openclawDesc}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onProbeOpenClaw}
              className="glass-pill rounded-xl px-3 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-white/15"
            >
              {t.openclawProbe}
            </button>
            <button
              onClick={() => onChangeRuntime(runtime === 'openclaw' ? 'builtin' : 'openclaw')}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                runtime === 'openclaw'
                  ? 'bg-amber-400/30 text-amber-100 ring-1 ring-amber-300/50'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {runtime === 'openclaw' ? t.openclawActiveRuntime : t.openclawUseRuntime}
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">Gateway WebSocket URL</label>
            <input
              value={openClawConfig.wsUrl}
              onChange={(e) =>
                onChangeOpenClawConfig({ ...openClawConfig, wsUrl: e.target.value })
              }
              placeholder="ws://127.0.0.1:18789"
              className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">Gateway Auth Token</label>
            <input
              type="password"
              value={openClawConfig.token}
              onChange={(e) =>
                onChangeOpenClawConfig({ ...openClawConfig, token: e.target.value })
              }
              placeholder="openclaw_token_..."
              className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-slate-300">Session Key</label>
            <input
              value={openClawConfig.sessionKey}
              onChange={(e) =>
                onChangeOpenClawConfig({ ...openClawConfig, sessionKey: e.target.value })
              }
              placeholder="cage-main"
              className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={openClawConfig.requireSendApproval}
              onChange={(e) =>
                onChangeOpenClawConfig({
                  ...openClawConfig,
                  requireSendApproval: e.target.checked,
                })
              }
              className="h-3.5 w-3.5 accent-amber-400"
            />
            {t.openclawRequireApproval}
          </label>

          <div className="flex items-center gap-2">
            {openClawProbe && (
              <span
                className={`rounded-lg px-2.5 py-1 text-[11px] ${
                  openClawProbe.reachable
                    ? 'bg-emerald-400/15 text-emerald-200'
                    : 'bg-white/5 text-slate-400'
                }`}
              >
                {openClawProbe.reachable
                  ? `Online (${openClawProbe.latencyMs ?? 0}ms)`
                  : openClawProbe.detail.slice(0, 60)}
              </span>
            )}
            {openClawState.status === 'connected' ? (
              <button
                onClick={onDisconnectOpenClaw}
                className="flex items-center gap-1.5 rounded-xl bg-rose-500/25 px-3.5 py-1.5 text-xs font-semibold text-rose-100 ring-1 ring-rose-400/40 transition hover:bg-rose-500/40"
              >
                <Plug className="h-3.5 w-3.5" />
                {t.openclawDisconnect} ({openClawState.serverNote})
              </button>
            ) : (
              <button
                onClick={onConnectOpenClaw}
                disabled={openClawState.status === 'connecting'}
                className="flex items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/20 px-4 py-1.5 text-xs font-semibold text-amber-100 transition hover:bg-amber-400/30 disabled:opacity-50"
              >
                <PlugZap className="h-3.5 w-3.5" />
                {openClawState.status === 'connecting' ? '...' : t.openclawConnect}
              </button>
            )}
          </div>
        </div>
        {openClawState.error && (
          <p className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            {openClawState.error}
          </p>
        )}
      </section>

      {/* MCP Servers Section */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Wrench className="h-4 w-4 text-emerald-300" />
              {t.mcpTitle}
            </h3>
            <p className="mt-1 text-xs text-slate-300/80">{t.mcpDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-400">{t.mcpPresetsLabel}</span>
            <button
              onClick={() => addPreset('selftest')}
              className="rounded-lg border border-emerald-300/30 bg-emerald-400/15 px-2.5 py-1 font-medium text-emerald-100 transition hover:bg-emerald-400/25"
            >
              + Python Test MCP
            </button>
            <button
              onClick={() => addPreset('memory')}
              className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-slate-200 transition hover:bg-white/15"
            >
              + Memory (npx)
            </button>
            <button
              onClick={() => addPreset('fetch')}
              className="rounded-lg border border-white/15 bg-white/8 px-2.5 py-1 text-slate-200 transition hover:bg-white/15"
            >
              + Fetch (uvx)
            </button>
          </div>
        </div>

        {/* Add Custom MCP Server Form */}
        <form onSubmit={handleCreateMcp} className="mt-4 grid gap-2.5 md:grid-cols-12">
          <input
            value={mcpName}
            onChange={(e) => setMcpName(e.target.value)}
            placeholder="Server name (e.g. GitHub MCP)"
            className="glass-input rounded-xl px-3 py-2 text-xs text-white md:col-span-3"
          />
          <select
            value={mcpTransport}
            onChange={(e) => setMcpTransport(e.target.value as McpTransport)}
            className="glass-input rounded-xl px-2.5 py-2 text-xs text-white md:col-span-2"
          >
            <option value="stdio">stdio</option>
            <option value="http">HTTP</option>
          </select>
          {mcpTransport === 'stdio' ? (
            <>
              <input
                value={mcpCommand}
                onChange={(e) => setMcpCommand(e.target.value)}
                placeholder="Command (npx / python3)"
                className="glass-input rounded-xl px-3 py-2 font-mono text-xs text-white md:col-span-2"
              />
              <input
                value={mcpArgs}
                onChange={(e) => setMcpArgs(e.target.value)}
                placeholder="Args (space separated)"
                className="glass-input rounded-xl px-3 py-2 font-mono text-xs text-white md:col-span-3"
              />
            </>
          ) : (
            <input
              value={mcpUrl}
              onChange={(e) => setMcpUrl(e.target.value)}
              placeholder="http://127.0.0.1:3001/mcp"
              className="glass-input rounded-xl px-3 py-2 font-mono text-xs text-white md:col-span-5"
            />
          )}
          <button
            type="submit"
            className="flex items-center justify-center gap-1 rounded-xl border border-emerald-300/35 bg-emerald-400/20 px-3 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-400/30 md:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.mcpAddServer}
          </button>
        </form>

        {mcpError && (
          <p className="mt-2 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
            {mcpError}
          </p>
        )}

        {/* Server List */}
        <div className="mt-4 space-y-2.5">
          {mcpServers.length === 0 ? (
            <p className="rounded-xl border border-white/8 bg-white/3 py-4 text-center text-xs text-slate-400">
              {t.mcpNoServers}
            </p>
          ) : (
            mcpServers.map((srv) => {
              const st = mcpStatuses.find((s) => s.id === srv.id);
              const connected = Boolean(st?.connected);
              const busy = mcpBusyId === srv.id;
              return (
                <div key={srv.id} className="glass-card rounded-xl p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            connected
                              ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                              : 'bg-slate-500/70'
                          }`}
                        />
                        <span className="text-xs font-semibold text-white">{srv.name}</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-cyan-200">
                          {srv.transport}
                        </span>
                        {connected && st && (
                          <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-100">
                            {t.mcpToolsCount(st.tools.length)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                        {srv.transport === 'stdio'
                          ? `${srv.command ?? ''} ${(srv.args ?? []).slice(0, 2).join(' ')}`
                          : srv.url}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {connected ? (
                        <button
                          onClick={() => onDisconnectMcpServer(srv.id)}
                          disabled={busy}
                          className="rounded-lg bg-rose-500/20 px-3 py-1 text-[11px] font-semibold text-rose-100 transition hover:bg-rose-500/35"
                        >
                          {t.mcpDisconnect}
                        </button>
                      ) : (
                        <button
                          onClick={() => onConnectMcpServer(srv)}
                          disabled={busy}
                          className="flex items-center gap-1 rounded-lg bg-emerald-400/25 px-3 py-1 text-[11px] font-semibold text-emerald-100 transition hover:bg-emerald-400/35 disabled:opacity-50"
                        >
                          <Link2 className="h-3 w-3" />
                          {busy ? '...' : t.mcpConnect}
                        </button>
                      )}
                      <button
                        onClick={() => onRemoveMcpServer(srv.id)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {connected && st && st.tools.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-white/8 pt-2.5">
                      {st.tools.map((tool) => {
                        const fallback = classifyMcpTool(tool.name, tool.annotations);
                        const tier: McpReversibility = tool.reversibility ?? fallback.reversibility;
                        const category = tool.category ?? fallback.category;
                        const pill = MCP_TIER_PILL_STYLES[tier];
                        return (
                          <span
                            key={tool.name}
                            title={formatMcpToolTooltip(tool, tier, category)}
                            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px] ${pill.container}`}
                          >
                            <span>{tool.name}</span>
                            <span
                              className={`rounded px-1 py-px font-sans text-[9px] font-bold tracking-wide ${pill.tag}`}
                            >
                              {t.mcpTierBadges[tier]}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Custom OpenAI-Compatible & E2B Desktop Key */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="glass-panel rounded-2xl p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cpu className="h-4 w-4 text-sky-300" />
            {t.customTitle}
          </h3>
          <p className="mt-1 text-xs text-slate-300/75">{t.customDesc}</p>

          {/* 1-Click Cloud Provider Presets */}
          <div className="mt-3">
            <span className="block text-[10.5px] text-slate-400">{t.customPresetsLabel}</span>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {CLOUD_PROVIDER_PRESETS.map((preset) => {
                const active = selectedCloudPresetId === preset.id && customUrl === preset.baseUrl;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => selectCloudPreset(preset.id)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'bg-cyan-400/25 text-cyan-100 ring-1 ring-cyan-300/50'
                        : 'border border-white/10 bg-white/6 text-slate-300 hover:bg-white/15 hover:text-white'
                    }`}
                  >
                    <span>{preset.label}</span>
                    {preset.isFreeTier && (
                      <span className="rounded bg-emerald-400/25 px-1 py-px text-[9px] font-bold text-emerald-200">
                        FREE
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-3.5 space-y-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-300">Base URL</label>
              <input
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setCustomProviderName('OpenAI-Compatible');
                }}
                placeholder="https://openrouter.ai/api/v1"
                className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-slate-300">Model</label>
              <input
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder="openrouter/free / gemini-2.5-flash"
                className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
              />
              {selectedCloudPresetId && (
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  <span className="text-[10px] text-slate-400">{t.customModelsLabel}</span>
                  {getCloudPresetById(selectedCloudPresetId).suggestedModels.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCustomModel(m)}
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition ${
                        customModel === m
                          ? 'bg-sky-400/30 text-sky-100 ring-1 ring-sky-300/40'
                          : 'bg-white/8 text-slate-300 hover:bg-white/15'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-[11px] text-slate-300">{t.apiKeyLabel}</label>
                {selectedCloudPresetId && (
                  <button
                    type="button"
                    onClick={() => openExternalUrl(getCloudPresetById(selectedCloudPresetId).keyUrl)}
                    className="inline-flex items-center gap-1 text-[10.5px] font-medium text-cyan-200 hover:underline"
                  >
                    {t.customGetKey}
                    <ExternalLink className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
              <input
                type="password"
                value={customKey}
                onChange={(e) => setCustomKey(e.target.value)}
                placeholder={
                  selectedCloudPresetId
                    ? getCloudPresetById(selectedCloudPresetId).keyPlaceholder
                    : 'sk-...'
                }
                className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <button
              onClick={applyCustom}
              className="w-full rounded-xl border border-cyan-300/35 bg-cyan-400/20 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/30"
            >
              {t.applyCustom}
            </button>
          </div>
        </section>

        <section className="glass-panel rounded-2xl p-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Cloud className="h-4 w-4 text-violet-300" />
            {t.e2bTitle}
          </h3>
          <p className="mt-1 text-xs text-slate-300/75">{t.e2bDesc}</p>
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] text-slate-300">
                <KeyRound className="h-3 w-3 text-violet-300" />
                E2B_API_KEY
              </label>
              <input
                type="password"
                value={e2bApiKey}
                onChange={(e) => onChangeE2bApiKey(e.target.value)}
                placeholder="e2b_..."
                className="glass-input w-full rounded-xl px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div className="rounded-xl border border-violet-300/20 bg-violet-400/8 p-3 text-[11px] leading-relaxed text-violet-100/85">
              <p className="font-semibold text-violet-200">{t.e2bHowTitle}</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-300">
                {t.e2bBullets.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
