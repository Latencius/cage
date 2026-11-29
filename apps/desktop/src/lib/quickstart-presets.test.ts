import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCloudLlmConfig,
  CLOUD_PROVIDER_PRESETS,
  detectBestLocalRuntime,
} from './quickstart-presets.ts';

test('CLOUD_PROVIDER_PRESETS exposes HTTPS endpoints compatible with Rust proxyHttp', () => {
  assert.ok(CLOUD_PROVIDER_PRESETS.length >= 5);
  for (const p of CLOUD_PROVIDER_PRESETS) {
    assert.ok(p.baseUrl.startsWith('https://'), `${p.id} must use https://`);
    assert.ok(!p.baseUrl.endsWith('/'), `${p.id} baseUrl should not have trailing slash`);
    assert.ok(p.suggestedModels.includes(p.defaultModel));
  }
});

test('buildCloudLlmConfig trims API key and applies default or custom model', () => {
  const defCfg = buildCloudLlmConfig('openrouter-free', '  sk-or-test  ');
  assert.equal(defCfg.providerName, 'OpenRouter (Free)');
  assert.equal(defCfg.baseUrl, 'https://openrouter.ai/api/v1');
  assert.equal(defCfg.apiKey, 'sk-or-test');
  assert.equal(defCfg.model, 'openrouter/free');
  assert.equal(defCfg.demoMode, false);

  const geminiCfg = buildCloudLlmConfig('gemini', 'AIzaTest', 'gemini-2.5-flash-lite');
  assert.equal(geminiCfg.baseUrl, 'https://generativelanguage.googleapis.com/v1beta/openai');
  assert.equal(geminiCfg.model, 'gemini-2.5-flash-lite');
});

test('detectBestLocalRuntime prioritizes online Ollama/LM Studio, then OpenCode CLI, then none', () => {
  const withOllama = detectBestLocalRuntime(
    [
      {
        id: 'ollama',
        name: 'Ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        online: true,
        models: ['qwen2.5-coder:7b'],
        latencyMs: 8,
      },
    ],
    { installed: true, binaryPath: '/usr/local/bin/opencode', version: '1.0.0', detail: 'ok' },
  );
  assert.equal(withOllama.kind, 'ollama_or_local');
  assert.equal(withOllama.model, 'qwen2.5-coder:7b');

  const withOpenCode = detectBestLocalRuntime(
    [
      {
        id: 'ollama',
        name: 'Ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        online: false,
        models: [],
        latencyMs: null,
      },
    ],
    { installed: true, binaryPath: '/usr/local/bin/opencode', version: '1.0.0', detail: 'ok' },
  );
  assert.equal(withOpenCode.kind, 'opencode');
  assert.equal(withOpenCode.model, 'opencode/big-pickle');

  const withNone = detectBestLocalRuntime([], {
    installed: false,
    binaryPath: null,
    version: null,
    detail: 'not found',
  });
  assert.equal(withNone.kind, 'none');
});
