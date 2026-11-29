import type {
  AuditEntry,
  McpReversibility,
  PermissionLevel,
  SecurityPolicy,
  ToolCategory,
} from '@cage/agent-core';
import {
  AlertTriangle,
  FolderLock,
  FolderPlus,
  History,
  ShieldCheck,
  ShieldOff,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { DesktopMessages } from '../i18n';

interface SafetyPanelProps {
  policy: SecurityPolicy;
  auditLog: AuditEntry[];
  onAddFolder: () => void;
  onInitStarterSandbox: () => void;
  onRemoveFolder: (dir: string) => void;
  onChangePermission: (category: ToolCategory, level: PermissionLevel) => void;
  onApplyPreset: (permissions: Record<ToolCategory, PermissionLevel>) => void;
  onClearAudit: () => void;
  t: DesktopMessages['safety'];
}

const CATEGORIES: Array<{ category: ToolCategory; tier: McpReversibility }> = [
  { category: 'fs_read', tier: 'read_only' },
  { category: 'web_fetch', tier: 'read_only' },
  { category: 'mcp_read', tier: 'read_only' },
  { category: 'fs_write', tier: 'reversible' },
  { category: 'mcp_tool', tier: 'reversible' },
  { category: 'fs_delete', tier: 'irreversible' },
  { category: 'shell_exec', tier: 'irreversible' },
  { category: 'vm_control', tier: 'irreversible' },
  { category: 'mcp_irreversible', tier: 'irreversible' },
];

type PresetId = 'balanced' | 'reversible_auto' | 'strict';

const SAFETY_PRESETS: Record<PresetId, Record<ToolCategory, PermissionLevel>> = {
  balanced: {
    fs_read: 'auto_allow',
    web_fetch: 'auto_allow',
    mcp_read: 'auto_allow',
    fs_write: 'require_approval',
    mcp_tool: 'require_approval',
    fs_delete: 'require_approval',
    shell_exec: 'require_approval',
    vm_control: 'require_approval',
    mcp_irreversible: 'require_approval',
  },
  reversible_auto: {
    fs_read: 'auto_allow',
    web_fetch: 'auto_allow',
    mcp_read: 'auto_allow',
    fs_write: 'auto_allow',
    mcp_tool: 'auto_allow',
    fs_delete: 'require_approval',
    shell_exec: 'require_approval',
    vm_control: 'require_approval',
    mcp_irreversible: 'require_approval',
  },
  strict: {
    fs_read: 'auto_allow',
    web_fetch: 'require_approval',
    mcp_read: 'require_approval',
    fs_write: 'require_approval',
    mcp_tool: 'require_approval',
    fs_delete: 'require_approval',
    shell_exec: 'require_approval',
    vm_control: 'require_approval',
    mcp_irreversible: 'require_approval',
  },
};

const TIER_BADGE_CLASSES: Record<McpReversibility, string> = {
  read_only: 'border-emerald-300/30 bg-emerald-400/15 text-emerald-200',
  reversible: 'border-cyan-300/30 bg-cyan-400/15 text-cyan-200',
  irreversible: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
};

function permissionsMatch(
  current: Record<ToolCategory, PermissionLevel>,
  target: Record<ToolCategory, PermissionLevel>,
): boolean {
  return CATEGORIES.every(({ category }) => current[category] === target[category]);
}

const LEVEL_STYLES: Array<{ value: PermissionLevel; activeClass: string }> = [
  {
    value: 'auto_allow',
    activeClass: 'bg-emerald-400/25 text-emerald-100 ring-1 ring-emerald-300/45',
  },
  {
    value: 'require_approval',
    activeClass: 'bg-amber-400/25 text-amber-100 ring-1 ring-amber-300/45',
  },
  {
    value: 'deny',
    activeClass: 'bg-rose-500/25 text-rose-100 ring-1 ring-rose-400/45',
  },
];

export function SafetyPanel({
  policy,
  auditLog,
  onAddFolder,
  onInitStarterSandbox,
  onRemoveFolder,
  onChangePermission,
  onApplyPreset,
  onClearAudit,
  t,
}: SafetyPanelProps) {
  return (
    <div className="mx-auto flex h-full max-w-5xl flex-col gap-5 overflow-y-auto px-4 py-5">
      {/* Allowed Folders */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <FolderLock className="h-4 w-4 text-emerald-300" />
              {t.foldersTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-300/80">{t.foldersDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={onInitStarterSandbox}
              className="flex items-center gap-1.5 rounded-xl border border-cyan-300/35 bg-cyan-400/15 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/25"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              {t.createSandboxBtn}
            </button>
            <button
              onClick={onAddFolder}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400/85 to-cyan-400/85 px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_6px_22px_rgba(52,211,153,0.28)] transition hover:brightness-110"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              {t.addFolder}
            </button>
          </div>
        </div>

        <div className="mt-4 space-y-2">
          {policy.allowedDirs.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3.5 text-xs text-amber-100">
              <div className="flex items-center gap-3">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
                <span>{t.noFoldersWarning}</span>
              </div>
              <button
                onClick={onInitStarterSandbox}
                className="shrink-0 rounded-lg border border-amber-200/40 bg-amber-300/20 px-3 py-1.5 text-[11px] font-semibold text-amber-50 transition hover:bg-amber-300/30"
              >
                {t.createSandboxBtn}
              </button>
            </div>
          ) : (
            policy.allowedDirs.map((dir) => (
              <div
                key={dir}
                className="glass-card flex items-center justify-between rounded-xl px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span className="truncate font-mono text-xs text-slate-100">{dir}</span>
                </div>
                <button
                  onClick={() => onRemoveFolder(dir)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-200"
                  title={t.removeFolderTitle}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Permission Matrix */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldOff className="h-4 w-4 text-cyan-300" />
              {t.matrixTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-300/80">{t.matrixDesc}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="inline-flex items-center gap-1 text-slate-400">
              <SlidersHorizontal className="h-3 w-3" />
              {t.presetsLabel}
            </span>
            {(['balanced', 'reversible_auto', 'strict'] as PresetId[]).map((presetId) => {
              const active = permissionsMatch(policy.permissions, SAFETY_PRESETS[presetId]);
              return (
                <button
                  key={presetId}
                  onClick={() => onApplyPreset(SAFETY_PRESETS[presetId])}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    active
                      ? 'bg-cyan-400/25 text-cyan-100 ring-1 ring-cyan-300/50'
                      : 'border border-white/10 bg-white/6 text-slate-300 hover:bg-white/14 hover:text-white'
                  }`}
                >
                  {t.presets[presetId]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 divide-y divide-white/10">
          {CATEGORIES.map(({ category, tier }) => {
            const current = policy.permissions[category] ?? 'deny';
            const info = t.tools[category];
            return (
              <div
                key={category}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="max-w-lg">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-white">{info.label}</span>
                    <span
                      className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${TIER_BADGE_CLASSES[tier]}`}
                    >
                      {t.reversibility[tier]}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{info.desc}</div>
                </div>
                <div className="glass-pill flex items-center gap-1 rounded-xl p-1">
                  {LEVEL_STYLES.map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => onChangePermission(category, opt.value)}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                        current === opt.value
                          ? opt.activeClass
                          : 'text-slate-300 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      {t.levels[opt.value]}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Audit Log */}
      <section className="glass-panel rounded-2xl p-5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
            <History className="h-4 w-4 text-sky-300" />
            {t.auditTitle(auditLog.length)}
          </h2>
          {auditLog.length > 0 && (
            <button
              onClick={onClearAudit}
              className="rounded-lg bg-white/8 px-2.5 py-1 text-[11px] text-slate-300 transition hover:bg-white/15"
            >
              {t.clearAudit}
            </button>
          )}
        </div>

        <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
          {auditLog.length === 0 ? (
            <p className="py-4 text-center text-xs text-slate-400">{t.noAudit}</p>
          ) : (
            [...auditLog].reverse().map((entry) => (
              <div
                key={entry.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-slate-950/35 px-3 py-2 text-[11px]"
              >
                <div className="flex items-center gap-2 overflow-hidden">
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      entry.ok ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <span className="font-mono font-semibold text-cyan-200">{entry.toolName}</span>
                  <span className="truncate text-slate-300">{entry.summary}</span>
                </div>
                <span className="shrink-0 rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                  {entry.decision}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
