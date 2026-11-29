import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IsolatedVmController,
  OpenClawClient,
  runAgentTurn,
  type AgentRuntime,
  type AuditEntry,
  type ChatMessage,
  type ExecutionMode,
  type LlmConfig,
  type LocalLlmEndpoint,
  type McpServerConfig,
  type McpServerStatus,
  type OpenClawConfig,
  type OpenClawConnectionState,
  type OpenClawProbeResult,
  type OpenCodeConfig,
  type OpenCodeProbeResult,
  type OpenCodeStatus,
  type PendingApprovalView,
  type PermissionLevel,
  type SecurityPolicy,
  type TimelineEvent,
  type ToolCategory,
  type VmSessionState,
} from '@cage/agent-core';
import { GlassHeader, type ActiveTab } from './components/GlassHeader';
import { MissionControl } from './components/MissionControl';
import { SafetyPanel } from './components/SafetyPanel';
import { SetupWizard } from './components/SetupWizard';
import { StarPopupCard } from './components/StarPopupCard';
import {
  DESKTOP_MESSAGES,
  getInitialLocale,
  persistLocale,
  type Locale,
} from './i18n';
import {
  dismissStarPromptForever,
  loadStarPromptState,
  recordActiveUsage,
  recordCompletedTask,
  saveStarPromptState,
  shouldShowStarPrompt,
  snoozeStarPrompt,
  STAR_USAGE_TICK_MS,
  type StarPromptState,
} from './lib/star-prompt';
import {
  buildCloudLlmConfig,
  detectBestLocalRuntime,
  type CloudPresetId,
} from './lib/quickstart-presets';
import {
  clearAuditLog,
  getAuditLog,
  getMcpServers,
  getSecurityPolicy,
  initStarterWorkspace,
  listenOpenCodeEvents,
  listenOpenCodePermissions,
  mcpConnectServer,
  mcpDisconnectServer,
  mcpListStatuses,
  opencodeCancel,
  opencodeConnect,
  opencodeDisconnect,
  opencodePrompt,
  opencodeResolvePermission,
  opencodeSetMode,
  opencodeSetModel,
  pickAllowedFolder,
  probeOpenClawGateway,
  probeOpenCodeCli,
  saveMcpServers,
  scanLocalLlms,
  tauriHostBridge,
  updateSecurityPolicy,
} from './lib/tauri-bridge';

const STORAGE_LLM_KEY = 'cage.llm.config.v1';
const STORAGE_E2B_KEY = 'cage.e2b.apikey.v1';
const STORAGE_OPENCLAW_KEY = 'cage.openclaw.config.v1';
const STORAGE_OPENCODE_KEY = 'cage.opencode.config.v1';

const DEFAULT_LLM: LlmConfig = {
  providerName: 'Offline Demo',
  baseUrl: '',
  apiKey: '',
  model: 'cage-demo-simulator',
  demoMode: true,
};

const DEFAULT_OPENCLAW: OpenClawConfig = {
  wsUrl: 'ws://127.0.0.1:18789',
  token: '',
  sessionKey: 'cage-main',
  requireSendApproval: true,
};

const DEFAULT_OPENCODE: OpenCodeConfig = {
  binaryPath: '',
  model: 'opencode/big-pickle',
  mode: 'build',
  cwd: '',
  requireApproval: true,
};

const DEFAULT_OPENCODE_STATUS: OpenCodeStatus = {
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

export default function App() {
  const [locale, setLocale] = useState<Locale>(getInitialLocale);
  const [activeTab, setActiveTab] = useState<ActiveTab>('mission');
  const [runtime, setRuntime] = useState<AgentRuntime>('builtin');
  const [policy, setPolicy] = useState<SecurityPolicy>(DEFAULT_POLICY);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [endpoints, setEndpoints] = useState<LocalLlmEndpoint[]>([]);
  const [scanning, setScanning] = useState(false);

  const t = DESKTOP_MESSAGES[locale];

  useEffect(() => {
    persistLocale(locale);
  }, [locale]);

  const [llm, setLlm] = useState<LlmConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LLM_KEY);
      return saved ? (JSON.parse(saved) as LlmConfig) : DEFAULT_LLM;
    } catch {
      return DEFAULT_LLM;
    }
  });

  const [e2bApiKey, setE2bApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_E2B_KEY) ?? '';
    } catch {
      return '';
    }
  });

  const [openClawConfig, setOpenClawConfig] = useState<OpenClawConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_OPENCLAW_KEY);
      return saved ? { ...DEFAULT_OPENCLAW, ...(JSON.parse(saved) as OpenClawConfig) } : DEFAULT_OPENCLAW;
    } catch {
      return DEFAULT_OPENCLAW;
    }
  });
  const openClawClientRef = useRef(new OpenClawClient());
  const [openClawState, setOpenClawState] = useState<OpenClawConnectionState>(() =>
    openClawClientRef.current.getState(),
  );
  const [openClawProbe, setOpenClawProbe] = useState<OpenClawProbeResult | null>(null);

  const [openCodeConfig, setOpenCodeConfig] = useState<OpenCodeConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_OPENCODE_KEY);
      return saved
        ? { ...DEFAULT_OPENCODE, ...(JSON.parse(saved) as Partial<OpenCodeConfig>) }
        : DEFAULT_OPENCODE;
    } catch {
      return DEFAULT_OPENCODE;
    }
  });
  const [openCodeState, setOpenCodeState] = useState<OpenCodeStatus>(DEFAULT_OPENCODE_STATUS);
  const [openCodeProbe, setOpenCodeProbe] = useState<OpenCodeProbeResult | null>(null);
  const openCodeStreamMsgIdRef = useRef<string | null>(null);
  const openCodeStreamThoughtIdRef = useRef<string | null>(null);
  const openCodePendingPermIdRef = useRef<string | null>(null);

  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [mcpStatuses, setMcpStatuses] = useState<McpServerStatus[]>([]);
  const [mcpBusyId, setMcpBusyId] = useState<string | null>(null);
  const [mcpError, setMcpError] = useState<string | null>(null);

  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [running, setRunning] = useState(false);
  const [quickStartBusy, setQuickStartBusy] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<PendingApprovalView | null>(null);
  const [starPopupOpen, setStarPopupOpen] = useState(false);
  const starStateRef = useRef<StarPromptState>(loadStarPromptState());
  const starLastTickRef = useRef<number>(Date.now());
  const runningRef = useRef(false);
  const pendingApprovalRef = useRef<PendingApprovalView | null>(null);
  const starPopupOpenRef = useRef(false);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    pendingApprovalRef.current = pendingApproval;
  }, [pendingApproval]);

  useEffect(() => {
    starPopupOpenRef.current = starPopupOpen;
  }, [starPopupOpen]);

  const flushActiveUsage = useCallback(() => {
    const now = Date.now();
    const elapsed = now - starLastTickRef.current;
    starLastTickRef.current = now;
    const isVisible =
      typeof document === 'undefined' ? true : document.visibilityState === 'visible';
    const next = recordActiveUsage(starStateRef.current, elapsed, isVisible);
    starStateRef.current = next;
    saveStarPromptState(next);
    return next;
  }, []);

  useEffect(() => {
    starLastTickRef.current = Date.now();
    const timer = window.setInterval(() => {
      const next = flushActiveUsage();
      if (
        shouldShowStarPrompt(next, {
          running: runningRef.current,
          hasPendingApproval: Boolean(pendingApprovalRef.current),
          alreadyOpen: starPopupOpenRef.current,
        })
      ) {
        setStarPopupOpen(true);
      }
    }, STAR_USAGE_TICK_MS);

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushActiveUsage();
      } else {
        starLastTickRef.current = Date.now();
      }
    };
    const handleBeforeUnload = () => {
      flushActiveUsage();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushActiveUsage();
    };
  }, [flushActiveUsage]);

  const dismissStarForever = () => {
    setStarPopupOpen(false);
    const next = dismissStarPromptForever(flushActiveUsage());
    starStateRef.current = next;
    saveStarPromptState(next);
  };

  const snoozeStarLater = () => {
    setStarPopupOpen(false);
    const next = snoozeStarPrompt(flushActiveUsage());
    starStateRef.current = next;
    saveStarPromptState(next);
  };

  const maybePromptStarAfterTask = () => {
    const next = recordCompletedTask(flushActiveUsage());
    starStateRef.current = next;
    saveStarPromptState(next);
    if (
      shouldShowStarPrompt(next, {
        running: false,
        hasPendingApproval: false,
        alreadyOpen: starPopupOpenRef.current,
      })
    ) {
      setStarPopupOpen(true);
    }
  };

  const approvalResolverRef = useRef<((approved: boolean) => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const vmControllerRef = useRef(new IsolatedVmController());
  const [vmState, setVmState] = useState<VmSessionState>(() => vmControllerRef.current.getState());

  const mcpToolCount = mcpStatuses.reduce(
    (sum, s) => sum + (s.connected ? s.tools.length : 0),
    0,
  );

  const refreshAudit = useCallback(async () => {
    const log = await getAuditLog();
    setAuditLog(log);
  }, []);

  const refreshMcp = useCallback(async () => {
    const [cfgs, statuses] = await Promise.all([getMcpServers(), mcpListStatuses()]);
    setMcpServers(cfgs);
    setMcpStatuses(statuses);
  }, []);

  const rescanLocalLlms = useCallback(async () => {
    setScanning(true);
    try {
      const found = await scanLocalLlms();
      setEndpoints(found);
      const online = found.find((ep) => ep.online);
      if (online && llm.demoMode) {
        const next: LlmConfig = {
          providerName: online.name,
          baseUrl: online.baseUrl,
          apiKey: 'local-no-key',
          model: online.models[0] ?? 'llama3.2',
          demoMode: false,
        };
        setLlm(next);
      }
    } finally {
      setScanning(false);
    }
  }, [llm.demoMode]);

  useEffect(() => {
    getSecurityPolicy().then(setPolicy);
    refreshAudit();
    refreshMcp();
    rescanLocalLlms();
    probeOpenCodeCli(openCodeConfig.binaryPath).then(setOpenCodeProbe);
  }, [refreshAudit, refreshMcp, rescanLocalLlms]);

  useEffect(() => {
    let unlistenEvents: (() => void) | null = null;
    let unlistenPerms: (() => void) | null = null;

    listenOpenCodeEvents((evt) => {
      if (evt.kind === 'message_chunk' && evt.detail) {
        const chunk = evt.detail;
        openCodeStreamThoughtIdRef.current = null;
        if (!openCodeStreamMsgIdRef.current) {
          const id = `oc_msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          openCodeStreamMsgIdRef.current = id;
          setEvents((prev) => [
            ...prev,
            {
              id,
              timestamp: new Date().toISOString(),
              kind: 'assistant',
              title: 'OpenCode',
              detail: chunk,
            },
          ]);
        } else {
          const targetId = openCodeStreamMsgIdRef.current;
          setEvents((prev) =>
            prev.map((item) =>
              item.id === targetId
                ? { ...item, detail: `${item.detail ?? ''}${chunk}` }
                : item,
            ),
          );
        }
        return;
      }

      if (evt.kind === 'thought_chunk' && evt.detail) {
        const chunk = evt.detail;
        if (!openCodeStreamThoughtIdRef.current) {
          const id = `oc_th_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
          openCodeStreamThoughtIdRef.current = id;
          setEvents((prev) => [
            ...prev,
            {
              id,
              timestamp: new Date().toISOString(),
              kind: 'thought',
              title: 'OpenCode Thought',
              detail: chunk,
            },
          ]);
        } else {
          const targetId = openCodeStreamThoughtIdRef.current;
          setEvents((prev) =>
            prev.map((item) =>
              item.id === targetId
                ? { ...item, detail: `${item.detail ?? ''}${chunk}` }
                : item,
            ),
          );
        }
        return;
      }

      openCodeStreamMsgIdRef.current = null;
      openCodeStreamThoughtIdRef.current = null;

      if (evt.kind === 'tool_call') {
        setEvents((prev) => [
          ...prev,
          {
            id: `oc_tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            kind: 'tool_call',
            title: evt.title || 'OpenCode tool',
            detail: evt.detail ?? undefined,
          },
        ]);
      } else if (evt.kind === 'tool_result') {
        setEvents((prev) => [
          ...prev,
          {
            id: `oc_tr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            kind: 'tool_result',
            title: evt.title || 'OpenCode tool completed',
            detail: evt.detail ?? undefined,
            ok: evt.ok ?? true,
          },
        ]);
      } else if (evt.kind === 'error') {
        setEvents((prev) => [
          ...prev,
          {
            id: `oc_err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString(),
            kind: 'error',
            title: evt.title || 'OpenCode error',
            detail: evt.detail ?? undefined,
          },
        ]);
      }
    }).then((fn) => {
      unlistenEvents = fn;
    });

    listenOpenCodePermissions((perm) => {
      openCodeStreamMsgIdRef.current = null;
      openCodeStreamThoughtIdRef.current = null;
      openCodePendingPermIdRef.current = perm.requestId;
      setEvents((prev) => [
        ...prev,
        {
          id: `oc_ap_${Date.now()}`,
          timestamp: new Date().toISOString(),
          kind: 'approval_pending',
          title: `Awaiting approval: ${perm.summary}`,
          toolName: perm.toolName,
          category: perm.category,
          risk: perm.risk,
          args: perm.args,
        },
      ]);
      setPendingApproval({
        challenge: {
          approvalId: perm.requestId,
          toolName: perm.toolName,
          category: perm.category,
          summary: perm.summary,
          argsHash: perm.argsHash,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        },
        toolName: perm.toolName,
        category: perm.category,
        risk: perm.risk,
        args: perm.args,
        summary: perm.summary,
      });
    }).then((fn) => {
      unlistenPerms = fn;
    });

    return () => {
      unlistenEvents?.();
      unlistenPerms?.();
    };
  }, []);

  const handleChangeLlm = (next: LlmConfig) => {
    setLlm(next);
    try {
      localStorage.setItem(STORAGE_LLM_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleChangeE2bKey = (key: string) => {
    setE2bApiKey(key);
    try {
      localStorage.setItem(STORAGE_E2B_KEY, key);
    } catch {
      // ignore
    }
  };

  const handleChangeOpenClawConfig = (cfg: OpenClawConfig) => {
    setOpenClawConfig(cfg);
    try {
      localStorage.setItem(STORAGE_OPENCLAW_KEY, JSON.stringify(cfg));
    } catch {
      // ignore
    }
  };

  const handleProbeOpenClaw = async () => {
    const res = await probeOpenClawGateway(openClawConfig.wsUrl);
    setOpenClawProbe(res);
  };

  const handleConnectOpenClaw = async () => {
    setOpenClawState({ status: 'connecting', protocol: null, serverNote: null });
    const next = await openClawClientRef.current.connect(openClawConfig);
    setOpenClawState(next);
  };

  const handleDisconnectOpenClaw = () => {
    openClawClientRef.current.disconnect();
    setOpenClawState(openClawClientRef.current.getState());
  };

  const handleChangeOpenCodeConfig = (cfg: OpenCodeConfig) => {
    setOpenCodeConfig(cfg);
    try {
      localStorage.setItem(STORAGE_OPENCODE_KEY, JSON.stringify(cfg));
    } catch {
      // ignore
    }
  };

  const handleProbeOpenCode = async () => {
    const res = await probeOpenCodeCli(openCodeConfig.binaryPath);
    setOpenCodeProbe(res);
  };

  const handleConnectOpenCode = async () => {
    setOpenCodeState((prev) => ({ ...prev, status: 'connecting', error: null }));
    try {
      const next = await opencodeConnect(openCodeConfig);
      setOpenCodeState(next);
      if (next.currentModel && next.currentModel !== openCodeConfig.model) {
        handleChangeOpenCodeConfig({ ...openCodeConfig, model: next.currentModel });
      }
      return next;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const errState: OpenCodeStatus = {
        ...DEFAULT_OPENCODE_STATUS,
        status: 'error',
        error: msg,
      };
      setOpenCodeState(errState);
      throw err;
    }
  };

  const handleDisconnectOpenCode = async () => {
    const next = await opencodeDisconnect();
    setOpenCodeState(next);
  };

  const handleSelectOpenCodeModel = async (modelId: string) => {
    handleChangeOpenCodeConfig({ ...openCodeConfig, model: modelId });
    if (openCodeState.status === 'connected') {
      try {
        const next = await opencodeSetModel(modelId);
        setOpenCodeState(next);
      } catch (err) {
        setOpenCodeState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    }
  };

  const handleSelectOpenCodeMode = async (mode: 'build' | 'plan') => {
    handleChangeOpenCodeConfig({ ...openCodeConfig, mode });
    if (openCodeState.status === 'connected') {
      try {
        const next = await opencodeSetMode(mode);
        setOpenCodeState(next);
      } catch (err) {
        setOpenCodeState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    }
  };

  const handleAddMcpServer = async (cfg: McpServerConfig) => {
    setMcpError(null);
    const next = [...mcpServers, cfg];
    const saved = await saveMcpServers(next);
    setMcpServers(saved);
    setMcpStatuses(await mcpListStatuses());
  };

  const handleRemoveMcpServer = async (id: string) => {
    setMcpError(null);
    await mcpDisconnectServer(id);
    const next = mcpServers.filter((s) => s.id !== id);
    const saved = await saveMcpServers(next);
    setMcpServers(saved);
    setMcpStatuses(await mcpListStatuses());
  };

  const handleConnectMcpServer = async (cfg: McpServerConfig) => {
    setMcpBusyId(cfg.id);
    setMcpError(null);
    try {
      await mcpConnectServer(cfg);
      setMcpStatuses(await mcpListStatuses());
    } catch (err) {
      setMcpError(err instanceof Error ? err.message : String(err));
    } finally {
      setMcpBusyId(null);
    }
  };

  const handleDisconnectMcpServer = async (id: string) => {
    setMcpBusyId(id);
    setMcpError(null);
    try {
      await mcpDisconnectServer(id);
      setMcpStatuses(await mcpListStatuses());
    } finally {
      setMcpBusyId(null);
    }
  };

  const persistPolicy = async (next: SecurityPolicy) => {
    const saved = await updateSecurityPolicy(next);
    setPolicy(saved);
  };

  const handleChangeMode = async (mode: ExecutionMode) => {
    await persistPolicy({ ...policy, executionMode: mode });
  };

  const handleAddFolder = async () => {
    const dir = await pickAllowedFolder();
    if (!dir) return;
    if (policy.allowedDirs.includes(dir)) return;
    await persistPolicy({ ...policy, allowedDirs: [...policy.allowedDirs, dir] });
  };

  const handleInitStarterSandbox = async (): Promise<string> => {
    const res = await initStarterWorkspace();
    setPolicy(res.policy);
    await refreshAudit();
    return res.path;
  };

  const handleRemoveFolder = async (dir: string) => {
    await persistPolicy({
      ...policy,
      allowedDirs: policy.allowedDirs.filter((d) => d !== dir),
    });
  };

  const handleChangePermission = async (category: ToolCategory, level: PermissionLevel) => {
    await persistPolicy({
      ...policy,
      permissions: { ...policy.permissions, [category]: level },
    });
  };

  const handleApplySafetyPreset = async (permissions: Record<ToolCategory, PermissionLevel>) => {
    await persistPolicy({
      ...policy,
      permissions: { ...permissions },
    });
  };

  const requestUserApproval = (pending: PendingApprovalView) =>
    new Promise<boolean>((resolve) => {
      approvalResolverRef.current = resolve;
      setPendingApproval(pending);
    });

  const handleSendPrompt = async (
    prompt: string,
    overrides?: { runtime?: AgentRuntime; llm?: LlmConfig },
  ) => {
    const activeRuntime = overrides?.runtime ?? runtime;
    const activeLlm = overrides?.llm ?? llm;
    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);

    try {
      if (activeRuntime === 'opencode') {
        openCodeStreamMsgIdRef.current = null;
        openCodeStreamThoughtIdRef.current = null;
        setEvents((prev) => [
          ...prev,
          {
            id: `oc_u_${Date.now()}`,
            timestamp: new Date().toISOString(),
            kind: 'user',
            title: 'User Prompt',
            detail: prompt,
          },
        ]);
        if (openCodeState.status !== 'connected') {
          await handleConnectOpenCode();
        }
        const reply = await opencodePrompt(prompt);
        // Browser preview fallback returns full text instead of Tauri stream chunks
        if (!openCodeStreamMsgIdRef.current && reply && reply !== 'end_turn' && reply !== 'cancelled') {
          setEvents((prev) => [
            ...prev,
            {
              id: `oc_a_${Date.now()}`,
              timestamp: new Date().toISOString(),
              kind: 'assistant',
              title: 'OpenCode',
              detail: reply,
            },
          ]);
        }
      } else if (activeRuntime === 'openclaw') {
        await openClawClientRef.current.runPrompt({
          prompt,
          config: openClawConfig,
          onEvent: (evt) => setEvents((prev) => [...prev, evt]),
          onApprovalRequired: requestUserApproval,
        });
        setOpenClawState(openClawClientRef.current.getState());
      } else {
        const nextHistory = await runAgentTurn({
          prompt,
          history,
          llm: activeLlm,
          mode: policy.executionMode,
          bridge: tauriHostBridge,
          vm: vmControllerRef.current,
          signal: controller.signal,
          onEvent: (evt) => setEvents((prev) => [...prev, evt]),
          onApprovalRequired: requestUserApproval,
        });
        setHistory(nextHistory);
      }
      maybePromptStarAfterTask();
    } catch (err) {
      setEvents((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          timestamp: new Date().toISOString(),
          kind: 'error',
          title: err instanceof Error ? err.message : String(err),
        },
      ]);
      if (activeRuntime === 'openclaw') {
        setOpenClawState(openClawClientRef.current.getState());
      }
    } finally {
      setPendingApproval(null);
      approvalResolverRef.current = null;
      abortRef.current = null;
      setRunning(false);
      refreshAudit();
    }
  };

  const handleStartDemoSandbox = async () => {
    setQuickStartBusy(true);
    try {
      await handleInitStarterSandbox();
      setRuntime('builtin');
      handleChangeLlm(DEFAULT_LLM);
      const demoPrompt = t.mission.localPresets[1] ?? 'Create a report file cage-summary.md';
      await handleSendPrompt(demoPrompt, { runtime: 'builtin', llm: DEFAULT_LLM });
    } finally {
      setQuickStartBusy(false);
    }
  };

  const handleStartLocalAi = async () => {
    setQuickStartBusy(true);
    try {
      const sandboxPath =
        policy.allowedDirs.length > 0 ? policy.allowedDirs[0] : await handleInitStarterSandbox();
      const detected = detectBestLocalRuntime(endpoints, openCodeProbe);
      if (detected.kind === 'ollama_or_local' && detected.endpoint) {
        setRuntime('builtin');
        handleChangeLlm({
          providerName: detected.endpoint.name,
          baseUrl: detected.endpoint.baseUrl,
          apiKey: 'local-no-key',
          model: detected.model ?? 'llama3.2',
          demoMode: false,
        });
      } else if (detected.kind === 'opencode') {
        const nextCfg: OpenCodeConfig = {
          ...openCodeConfig,
          cwd: openCodeConfig.cwd || sandboxPath,
          model: openCodeConfig.model || 'opencode/big-pickle',
        };
        handleChangeOpenCodeConfig(nextCfg);
        setRuntime('opencode');
        const nextStatus = await opencodeConnect(nextCfg);
        setOpenCodeState(nextStatus);
      }
    } catch (err) {
      setEvents((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          timestamp: new Date().toISOString(),
          kind: 'error',
          title: err instanceof Error ? err.message : String(err),
        },
      ]);
    } finally {
      setQuickStartBusy(false);
    }
  };

  const handleStartCloudApi = async (
    presetId: CloudPresetId,
    apiKey: string,
    model: string,
  ) => {
    setQuickStartBusy(true);
    try {
      if (policy.allowedDirs.length === 0) {
        await handleInitStarterSandbox();
      }
      const nextLlm = buildCloudLlmConfig(presetId, apiKey, model);
      handleChangeLlm(nextLlm);
      setRuntime('builtin');
    } finally {
      setQuickStartBusy(false);
    }
  };

  const resolveApproval = (approved: boolean) => {
    const ocPermId = openCodePendingPermIdRef.current;
    if (ocPermId) {
      openCodePendingPermIdRef.current = null;
      const summary = pendingApproval?.summary ?? 'OpenCode action';
      setPendingApproval(null);
      setEvents((prev) => [
        ...prev,
        {
          id: `oc_res_${Date.now()}`,
          timestamp: new Date().toISOString(),
          kind: approved ? 'approval_granted' : 'approval_denied',
          title: approved ? `Approved once: ${summary}` : `Denied by operator: ${summary}`,
        },
      ]);
      opencodeResolvePermission(ocPermId, approved)
        .then(() => refreshAudit())
        .catch(() => {});
      return;
    }

    const resolver = approvalResolverRef.current;
    approvalResolverRef.current = null;
    setPendingApproval(null);
    resolver?.(approved);
  };

  const handleStopRun = () => {
    if (runtime === 'opencode') {
      opencodeCancel().catch(() => {});
    }
    abortRef.current?.abort();
    resolveApproval(false);
  };

  const handleStartVm = async () => {
    setVmState({ ...vmControllerRef.current.getState(), status: 'starting', error: undefined });
    const next = await vmControllerRef.current.start(e2bApiKey);
    setVmState(next);
  };

  const handleStopVm = async () => {
    const next = await vmControllerRef.current.stop();
    setVmState(next);
  };

  const handleToggleTakeover = () => {
    const next = vmControllerRef.current.setTakeover(!vmState.takeover);
    setVmState(next);
  };

  return (
    <div
      className={`cage-ambient flex h-screen w-screen flex-col ${
        policy.executionMode === 'isolated_vm' ? 'mode-vm' : ''
      }`}
    >
      <GlassHeader
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mode={policy.executionMode}
        onChangeMode={handleChangeMode}
        runtime={runtime}
        openCodeModel={openCodeState.currentModel || openCodeConfig.model}
        mcpToolCount={mcpToolCount}
        llm={llm}
        allowedFolderCount={policy.allowedDirs.length}
        vmRunning={vmState.status === 'running'}
        locale={locale}
        onChangeLocale={setLocale}
        onOpenStarPopup={() => setStarPopupOpen(true)}
        t={t.header}
      />

      <main className="min-h-0 flex-1 overflow-hidden">
        {activeTab === 'mission' && (
          <MissionControl
            mode={policy.executionMode}
            runtime={runtime}
            onChangeRuntime={setRuntime}
            mcpToolCount={mcpToolCount}
            openClawConnected={openClawState.status === 'connected'}
            openCodeConnected={openCodeState.status === 'connected'}
            endpoints={endpoints}
            openCodeProbe={openCodeProbe}
            quickStartBusy={quickStartBusy}
            events={events}
            running={running}
            pendingApproval={pendingApproval}
            allowedDirs={policy.allowedDirs}
            vmState={vmState}
            hasE2bKey={Boolean(e2bApiKey.trim())}
            onSendPrompt={(p) => handleSendPrompt(p)}
            onStopRun={handleStopRun}
            onClearTimeline={() => {
              setEvents([]);
              setHistory([]);
            }}
            onApprove={() => resolveApproval(true)}
            onDeny={() => resolveApproval(false)}
            onStartVm={handleStartVm}
            onStopVm={handleStopVm}
            onToggleTakeover={handleToggleTakeover}
            onOpenSetup={() => setActiveTab('setup')}
            onOpenSafety={() => setActiveTab('safety')}
            onStartDemoSandbox={handleStartDemoSandbox}
            onStartLocalAi={handleStartLocalAi}
            onStartCloudApi={handleStartCloudApi}
            onRescanLocal={() => {
              rescanLocalLlms();
              handleProbeOpenCode();
            }}
            t={t}
          />
        )}

        {activeTab === 'setup' && (
          <SetupWizard
            endpoints={endpoints}
            scanning={scanning}
            onRescan={rescanLocalLlms}
            llm={llm}
            onChangeLlm={handleChangeLlm}
            e2bApiKey={e2bApiKey}
            onChangeE2bApiKey={handleChangeE2bKey}
            runtime={runtime}
            onChangeRuntime={setRuntime}
            openClawConfig={openClawConfig}
            onChangeOpenClawConfig={handleChangeOpenClawConfig}
            openClawState={openClawState}
            openClawProbe={openClawProbe}
            onProbeOpenClaw={handleProbeOpenClaw}
            onConnectOpenClaw={handleConnectOpenClaw}
            onDisconnectOpenClaw={handleDisconnectOpenClaw}
            openCodeConfig={openCodeConfig}
            onChangeOpenCodeConfig={handleChangeOpenCodeConfig}
            openCodeState={openCodeState}
            openCodeProbe={openCodeProbe}
            onProbeOpenCode={handleProbeOpenCode}
            onConnectOpenCode={handleConnectOpenCode}
            onDisconnectOpenCode={handleDisconnectOpenCode}
            onSelectOpenCodeModel={handleSelectOpenCodeModel}
            onSelectOpenCodeMode={handleSelectOpenCodeMode}
            mcpServers={mcpServers}
            mcpStatuses={mcpStatuses}
            mcpBusyId={mcpBusyId}
            mcpError={mcpError}
            onAddMcpServer={handleAddMcpServer}
            onRemoveMcpServer={handleRemoveMcpServer}
            onConnectMcpServer={handleConnectMcpServer}
            onDisconnectMcpServer={handleDisconnectMcpServer}
            onDone={() => setActiveTab('mission')}
            t={t.setup}
          />
        )}

        {activeTab === 'safety' && (
          <SafetyPanel
            policy={policy}
            auditLog={auditLog}
            onAddFolder={handleAddFolder}
            onInitStarterSandbox={() => {
              handleInitStarterSandbox().catch(() => {});
            }}
            onRemoveFolder={handleRemoveFolder}
            onChangePermission={handleChangePermission}
            onApplyPreset={handleApplySafetyPreset}
            onClearAudit={async () => {
              await clearAuditLog();
              setAuditLog([]);
            }}
            t={t.safety}
          />
        )}
      </main>

      <StarPopupCard
        open={starPopupOpen}
        onStarred={dismissStarForever}
        onLater={snoozeStarLater}
        onNever={dismissStarForever}
        t={t.starPrompt}
      />
    </div>
  );
}
