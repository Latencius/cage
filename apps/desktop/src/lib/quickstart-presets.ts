import type { LlmConfig, LocalLlmEndpoint, OpenCodeProbeResult } from '@cage/agent-core';

export type CloudPresetId = 'openrouter-free' | 'gemini' | 'groq' | 'openai' | 'deepseek';

export interface CloudProviderPreset {
  id: CloudPresetId;
  label: string;
  providerName: string;
  baseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  keyUrl: string;
  keyPlaceholder: string;
  isFreeTier: boolean;
}

export const CLOUD_PROVIDER_PRESETS: CloudProviderPreset[] = [
  {
    id: 'openrouter-free',
    label: 'OpenRouter (:free)',
    providerName: 'OpenRouter (Free)',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openrouter/free',
    suggestedModels: [
      'openrouter/free',
      'nvidia/nemotron-3-super-120b-a12b:free',
      'qwen/qwen3-coder:free',
      'meta-llama/llama-3.3-70b-instruct:free',
    ],
    keyUrl: 'https://openrouter.ai/settings/keys',
    keyPlaceholder: 'sk-or-v1-...',
    isFreeTier: true,
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    providerName: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    suggestedModels: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIzaSy...',
    isFreeTier: true,
  },
  {
    id: 'groq',
    label: 'Groq',
    providerName: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    suggestedModels: ['llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'qwen/qwen3-32b'],
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_...',
    isFreeTier: true,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    providerName: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4.1'],
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-...',
    isFreeTier: false,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    providerName: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    suggestedModels: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyPlaceholder: 'sk-...',
    isFreeTier: false,
  },
];

export function getCloudPresetById(id: CloudPresetId): CloudProviderPreset {
  return CLOUD_PROVIDER_PRESETS.find((p) => p.id === id) ?? CLOUD_PROVIDER_PRESETS[0];
}

export function buildCloudLlmConfig(
  presetId: CloudPresetId,
  apiKey: string,
  modelOverride?: string,
): LlmConfig {
  const preset = getCloudPresetById(presetId);
  return {
    providerName: preset.providerName,
    baseUrl: preset.baseUrl,
    apiKey: apiKey.trim(),
    model: modelOverride?.trim() || preset.defaultModel,
    demoMode: false,
  };
}

export interface DetectedLocalRuntime {
  kind: 'ollama_or_local' | 'opencode' | 'none';
  endpoint?: LocalLlmEndpoint;
  model?: string;
}

export function detectBestLocalRuntime(
  endpoints: LocalLlmEndpoint[],
  openCodeProbe: OpenCodeProbeResult | null,
): DetectedLocalRuntime {
  const onlineEp = endpoints.find((ep) => ep.online);
  if (onlineEp) {
    return {
      kind: 'ollama_or_local',
      endpoint: onlineEp,
      model: onlineEp.models[0] ?? 'llama3.2',
    };
  }
  if (openCodeProbe?.installed) {
    return {
      kind: 'opencode',
      model: 'opencode/big-pickle',
    };
  }
  return { kind: 'none' };
}
