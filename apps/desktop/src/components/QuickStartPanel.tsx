import { useState } from 'react';
import type { LocalLlmEndpoint, OpenCodeProbeResult } from '@cage/agent-core';
import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  RefreshCw,
  Server,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { DesktopMessages } from '../i18n';
import {
  CLOUD_PROVIDER_PRESETS,
  detectBestLocalRuntime,
  getCloudPresetById,
  type CloudPresetId,
} from '../lib/quickstart-presets';
import { openExternalUrl } from '../lib/tauri-bridge';

interface QuickStartPanelProps {
  endpoints: LocalLlmEndpoint[];
  openCodeProbe: OpenCodeProbeResult | null;
  busy: boolean;
  canClose: boolean;
  onClose: () => void;
  onStartDemoSandbox: () => void;
  onStartLocalAi: () => void;
  onStartCloudApi: (presetId: CloudPresetId, apiKey: string, model: string) => void;
  onRescanLocal: () => void;
  t: DesktopMessages['quickStart'];
}

const FREE_CLOUD_IDS: CloudPresetId[] = ['openrouter-free', 'gemini', 'groq'];

export function QuickStartPanel({
  endpoints,
  openCodeProbe,
  busy,
  canClose,
  onClose,
  onStartDemoSandbox,
  onStartLocalAi,
  onStartCloudApi,
  onRescanLocal,
  t,
}: QuickStartPanelProps) {
  const [cloudId, setCloudId] = useState<CloudPresetId>('openrouter-free');
  const selectedPreset = getCloudPresetById(cloudId);
  const [cloudModel, setCloudModel] = useState(selectedPreset.defaultModel);
  const [cloudKey, setCloudKey] = useState('');

  const detectedLocal = detectBestLocalRuntime(endpoints, openCodeProbe);

  const handleSelectCloud = (id: CloudPresetId) => {
    setCloudId(id);
    setCloudModel(getCloudPresetById(id).defaultModel);
  };

  const handleCloudSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudKey.trim() || busy) return;
    onStartCloudApi(cloudId, cloudKey, cloudModel);
  };

  return (
    <div className="glass-card rounded-2xl border border-cyan-300/25 p-4 text-left shadow-[0_12px_40px_rgba(8,145,178,0.16)]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-2.5 py-0.5 text-[10px] font-semibold text-cyan-100">
            <Zap className="h-3 w-3 text-cyan-300" />
            {t.badge}
          </span>
          <h2 className="mt-1.5 text-sm font-semibold text-white">{t.title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300/85">{t.subtitle}</p>
        </div>
        {canClose && (
          <button
            type="button"
            onClick={onClose}
            title={t.hideBtn}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-3.5 grid gap-3 lg:grid-cols-3">
        {/* Card 1: 1-Click Instant Sandbox Demo */}
        <div className="flex flex-col justify-between rounded-xl border border-cyan-300/20 bg-cyan-400/8 p-3.5">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-100">
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              {t.demoTitle}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300/85">{t.demoDesc}</p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onStartDemoSandbox}
            className="mt-3 w-full rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-3 py-2 text-xs font-bold text-slate-950 shadow-[0_4px_16px_rgba(56,189,248,0.28)] transition hover:brightness-110 disabled:opacity-50"
          >
            {t.demoBtn}
          </button>
        </div>

        {/* Card 2: Auto-Detected Zero-Cost Local AI */}
        <div className="flex flex-col justify-between rounded-xl border border-emerald-300/25 bg-emerald-400/8 p-3.5">
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-100">
                <Server className="h-3.5 w-3.5 text-emerald-300" />
                {t.localTitle}
              </span>
              <button
                type="button"
                onClick={onRescanLocal}
                className="rounded-md p-1 text-emerald-200/80 transition hover:bg-white/10 hover:text-white"
                title="Rescan"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            </div>

            {detectedLocal.kind === 'ollama_or_local' && detectedLocal.endpoint ? (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-emerald-400/20 px-2 py-1 text-[11px] font-medium text-emerald-100">
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
                <span className="truncate">
                  {t.localDetectedOllama(
                    detectedLocal.endpoint.name,
                    detectedLocal.model ?? 'local',
                  )}
                </span>
              </p>
            ) : detectedLocal.kind === 'opencode' ? (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-emerald-400/20 px-2 py-1 text-[11px] font-medium text-emerald-100">
                <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-300" />
                <span className="truncate">
                  {t.localDetectedOpenCode(openCodeProbe?.version ?? '1.x')}
                </span>
              </p>
            ) : (
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300/85">
                {t.localNotDetected}
              </p>
            )}
          </div>

          {detectedLocal.kind !== 'none' ? (
            <button
              type="button"
              disabled={busy}
              onClick={onStartLocalAi}
              className="mt-3 w-full rounded-xl border border-emerald-300/45 bg-emerald-400/25 px-3 py-2 text-xs font-bold text-emerald-50 transition hover:bg-emerald-400/35 disabled:opacity-50"
            >
              {t.localConnectBtn}
            </button>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => openExternalUrl('https://ollama.com')}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/15"
              >
                {t.getOllama}
                <ExternalLink className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => openExternalUrl('https://opencode.ai')}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/15"
              >
                {t.getOpenCode}
                <ExternalLink className="h-2.5 w-2.5" />
              </button>
            </div>
          )}
        </div>

        {/* Card 3: 2-Click Free Cloud API */}
        <form
          onSubmit={handleCloudSubmit}
          className="flex flex-col justify-between rounded-xl border border-sky-300/25 bg-sky-400/8 p-3.5"
        >
          <div>
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-100">
                <Cloud className="h-3.5 w-3.5 text-sky-300" />
                {t.cloudTitle}
              </span>
              <button
                type="button"
                onClick={() => openExternalUrl(selectedPreset.keyUrl)}
                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-cyan-200 underline-offset-2 hover:underline"
              >
                {t.getKeyLink}
                <ExternalLink className="h-2.5 w-2.5" />
              </button>
            </div>
            <p className="mt-1 text-[10.5px] leading-snug text-slate-300/80">{t.cloudDesc}</p>

            {/* Provider selector pills */}
            <div className="mt-2 flex flex-wrap gap-1">
              {CLOUD_PROVIDER_PRESETS.filter((p) => FREE_CLOUD_IDS.includes(p.id)).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectCloud(p.id)}
                  className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                    cloudId === p.id
                      ? 'bg-sky-400/30 text-sky-100 ring-1 ring-sky-300/50'
                      : 'bg-white/8 text-slate-300 hover:bg-white/15'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <input
              type="password"
              value={cloudKey}
              onChange={(e) => setCloudKey(e.target.value)}
              placeholder={selectedPreset.keyPlaceholder}
              className="glass-input mt-2 w-full rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-white"
            />
          </div>

          <button
            type="submit"
            disabled={!cloudKey.trim() || busy}
            className="mt-2.5 w-full rounded-xl border border-sky-300/40 bg-sky-400/25 px-3 py-1.5 text-xs font-bold text-sky-50 transition hover:bg-sky-400/35 disabled:opacity-40"
          >
            {t.cloudApplyBtn}
          </button>
        </form>
      </div>
    </div>
  );
}
