import type { McpReversibility, PermissionLevel, ToolCategory } from '@cage/agent-core';

export type Locale = 'en' | 'ja' | 'zh';

export const LOCALE_OPTIONS: Array<{ code: Locale; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'ja', label: 'JA' },
  { code: 'zh', label: '中文' },
];

const STORAGE_KEY = 'cage.desktop.locale.v1';

export function getInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ja' || saved === 'zh') return saved;
  } catch {
    // ignore
  }
  return 'en';
}

export function persistLocale(locale: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // ignore
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
  }
}

export interface DesktopMessages {
  header: {
    demoActive: string;
    unselected: string;
    tabMission: string;
    tabSetup: string;
    tabSafety: string;
    modeLocal: string;
    modeVm: string;
    rustGuard: string;
  };
  mission: {
    localSafeMode: string;
    allowedFolder: (first: string, extra: number) => string;
    noAllowedFolder: string;
    vmBanner: string;
    quickStartBtn: string;
    clear: string;
    emptyTitle: string;
    emptyDesc: string;
    localPresets: string[];
    vmPresets: string[];
    runningText: string;
    placeholderLocal: string;
    placeholderVm: string;
    stop: string;
    run: string;
  };
  quickStart: {
    badge: string;
    title: string;
    subtitle: string;
    hideBtn: string;
    demoTitle: string;
    demoDesc: string;
    demoBtn: string;
    localTitle: string;
    localDetectedOllama: (name: string, model: string) => string;
    localDetectedOpenCode: (version: string) => string;
    localNotDetected: string;
    localConnectBtn: string;
    getOllama: string;
    getOpenCode: string;
    cloudTitle: string;
    cloudDesc: string;
    getKeyLink: string;
    cloudApplyBtn: string;
  };
  approval: {
    title: string;
    riskSuffix: string;
    tokenHint: string;
    deny: string;
    approveOnce: string;
  };
  vm: {
    header: string;
    takeoverActive: string;
    watchMode: string;
    stop: string;
    startingTitle: string;
    startingDesc: string;
    idleTitle: string;
    idleDesc: string;
    startBtn: string;
    setupKeyBtn: string;
  };
  setup: {
    badge: string;
    title: string;
    subtitle: string;
    scanning: string;
    rescan: string;
    toMission: string;
    localSectionTitle: string;
    useDemo: string;
    connected: string;
    connect: string;
    offline: string;
    customTitle: string;
    customDesc: string;
    customPresetsLabel: string;
    customModelsLabel: string;
    customGetKey: string;
    apiKeyLabel: string;
    applyCustom: string;
    e2bTitle: string;
    e2bDesc: string;
    e2bHowTitle: string;
    e2bBullets: string[];
    openclawTitle: string;
    openclawDesc: string;
    openclawProbe: string;
    openclawConnect: string;
    openclawDisconnect: string;
    openclawRequireApproval: string;
    openclawUseRuntime: string;
    openclawActiveRuntime: string;
    opencodeTitle: string;
    opencodeDesc: string;
    opencodeProbe: string;
    opencodeConnect: string;
    opencodeDisconnect: string;
    opencodeRequireApproval: string;
    opencodeUseRuntime: string;
    opencodeActiveRuntime: string;
    opencodeFreeModelsLabel: string;
    mcpTitle: string;
    mcpDesc: string;
    mcpAddServer: string;
    mcpPresetsLabel: string;
    mcpNoServers: string;
    mcpConnect: string;
    mcpDisconnect: string;
    mcpToolsCount: (n: number) => string;
    mcpTierBadges: Record<McpReversibility, string>;
  };
  safety: {
    foldersTitle: string;
    foldersDesc: string;
    addFolder: string;
    createSandboxBtn: string;
    noFoldersWarning: string;
    removeFolderTitle: string;
    matrixTitle: string;
    matrixDesc: string;
    presetsLabel: string;
    presets: {
      balanced: string;
      reversible_auto: string;
      strict: string;
    };
    reversibility: Record<McpReversibility, string>;
    levels: Record<PermissionLevel, string>;
    tools: Record<ToolCategory, { label: string; desc: string }>;
    auditTitle: (count: number) => string;
    clearAudit: string;
    noAudit: string;
  };
  starPrompt: {
    badge: string;
    title: string;
    desc: string;
    cta: string;
    later: string;
    never: string;
  };
}

export const DESKTOP_MESSAGES: Record<Locale, DesktopMessages> = {
  en: {
    header: {
      demoActive: 'Demo Sandbox Active',
      unselected: 'No model',
      tabMission: 'Mission',
      tabSetup: 'Connections',
      tabSafety: 'Safety',
      modeLocal: 'Local',
      modeVm: 'Isolated VM',
      rustGuard: 'Rust Guard',
    },
    mission: {
      localSafeMode: 'Local Safe Mode',
      allowedFolder: (first, extra) =>
        `Allowed: ${first}${extra > 0 ? ` (+${extra})` : ''}`,
      noAllowedFolder: 'No allowed folder (click to add)',
      vmBanner: 'Isolated Cloud VM Mode — Host files unreachable',
      quickStartBtn: 'Quick Start',
      clear: 'Clear',
      emptyTitle: 'Run autonomous AI safely inside a transparent glass cage.',
      emptyDesc:
        'Every thought and tool call is streamed in real time, and risky operations pause at the Rust-enforced Approval Gate.',
      localPresets: [
        'List files in the allowed folder',
        'Create a report file cage-summary.md',
        'Run a shell check in the workspace',
        'Delete temp-draft.txt (approval test)',
      ],
      vmPresets: [
        'Capture a screenshot of the isolated VM',
        'Inspect environment inside the isolated VM',
      ],
      runningText: 'Agent running inside security boundary...',
      placeholderLocal: 'Ask Cage to work inside your allowed folder...',
      placeholderVm: 'Ask Cage to browse or execute inside the isolated VM...',
      stop: 'Stop',
      run: 'Run',
    },
    quickStart: {
      badge: 'Quick Start · Ready in 1–2 Clicks',
      title: 'Choose a starter pack to begin immediately',
      subtitle:
        'Automatically creates an isolated ~/CageSandbox folder with sample files so you can test Cage right away without touching personal folders.',
      hideBtn: 'Hide',
      demoTitle: '1. 30-Sec Sandbox Tryout ($0 · No Key)',
      demoDesc:
        'Create ~/CageSandbox and launch a guided Approval Gate walkthrough in one click.',
      demoBtn: '⚡ 1-Click Start & Run Demo',
      localTitle: '2. Zero-Cost Local AI (Auto-Detected)',
      localDetectedOllama: (name, model) => `Detected: ${name} (${model})`,
      localDetectedOpenCode: (ver) => `Detected: OpenCode CLI v${ver} (Free Models)`,
      localNotDetected:
        'Install Ollama or OpenCode CLI for $0 real local AI, then click Rescan.',
      localConnectBtn: '1-Click Connect & Setup Sandbox',
      getOllama: 'Ollama ↗',
      getOpenCode: 'OpenCode ↗',
      cloudTitle: '3. Free-Tier Cloud API (2 Clicks)',
      cloudDesc: 'URL & model pre-filled. Pick a provider, paste your key, and go.',
      getKeyLink: 'Get Free Key ↗',
      cloudApplyBtn: 'Save & Start',
    },
    approval: {
      title: 'HUMAN APPROVAL REQUIRED',
      riskSuffix: 'risk',
      tokenHint:
        'Approving mints a single-use Rust execution token bound strictly to these arguments.',
      deny: 'Deny',
      approveOnce: 'Approve Once',
    },
    vm: {
      header: 'Isolated Cloud VM (E2B Desktop)',
      takeoverActive: 'Takeover Active',
      watchMode: 'Watch Mode',
      stop: 'Stop',
      startingTitle: 'Booting isolated Ubuntu desktop...',
      startingDesc:
        'Spinning up a disposable E2B sandbox completely separated from your local machine.',
      idleTitle: 'Disposable cloud desktop that never touches your PC',
      idleDesc:
        'Route risky browsing, Computer Use, or untrusted commands to a cloud VM and watch live video inside Cage.',
      startBtn: 'Launch Isolated VM',
      setupKeyBtn: 'Set E2B_API_KEY in Connections',
    },
    setup: {
      badge: 'Zero-Config Auto Discovery',
      title: 'Local LLM & Isolated VM Setup',
      subtitle:
        'Auto-detect running Ollama / LM Studio instances for one-click, zero-fee offline execution.',
      scanning: 'Scanning...',
      rescan: 'Rescan',
      toMission: 'Open Mission →',
      localSectionTitle: 'Auto-Detected Local LLMs (No API Key · Free)',
      useDemo: 'Use Offline Demo Mode',
      connected: 'Connected',
      connect: 'Connect',
      offline: 'Offline',
      customTitle: 'Custom OpenAI-Compatible Endpoint',
      customDesc: 'Connect to OpenAI, OpenRouter, Gemini OpenAI-compat, Groq, or remote Ollama.',
      customPresetsLabel: '1-Click Provider Presets:',
      customModelsLabel: 'Suggested Models:',
      customGetKey: 'Get API Key ↗',
      apiKeyLabel: 'API Key (optional for local)',
      applyCustom: 'Use This Endpoint',
      e2bTitle: 'Isolated VM (E2B Desktop) API',
      e2bDesc:
        'Run risky browsing or Computer Use in a disposable cloud Linux VM isolated from your host PC.',
      e2bHowTitle: 'How Isolated Mode works:',
      e2bBullets: [
        'Toggle "Isolated VM" in the header to route tool calls to E2B Desktop',
        'Watch live noVNC desktop video embedded right inside Cage',
        'Click "Takeover" anytime to manually control the VM mouse & keyboard',
      ],
      openclawTitle: 'OpenClaw Gateway (WebSocket v4)',
      openclawDesc:
        'Connect to a local or remote OpenClaw Gateway (default ws://127.0.0.1:18789) and control it through Cage’s approval UI.',
      openclawProbe: 'Probe :18789',
      openclawConnect: 'Connect Gateway',
      openclawDisconnect: 'Disconnect',
      openclawRequireApproval: 'Require Cage approval before dispatching prompts',
      openclawUseRuntime: 'Switch Mission to OpenClaw',
      openclawActiveRuntime: 'Active in Mission Control',
      opencodeTitle: 'OpenCode CLI (ACP · Built-in Free Models)',
      opencodeDesc:
        'Connect directly to your local `opencode acp` CLI to run free models (Big Pickle, DeepSeek V4.1 Flash Free, Nemotron 3.5, etc.) inside Cage’s Rust Approval Gate.',
      opencodeProbe: 'Detect CLI',
      opencodeConnect: 'Connect ACP',
      opencodeDisconnect: 'Disconnect',
      opencodeRequireApproval: 'Route OpenCode bash & file edits through Cage Approval Gate',
      opencodeUseRuntime: 'Switch Mission to OpenCode',
      opencodeActiveRuntime: 'Active in Mission Control',
      opencodeFreeModelsLabel: 'Free Models (One-Click):',
      mcpTitle: 'MCP Servers (Model Context Protocol)',
      mcpDesc:
        'Attach stdio or Streamable HTTP MCP servers. Every external MCP tool call passes through Cage’s Rust Approval Gate.',
      mcpAddServer: 'Add MCP Server',
      mcpPresetsLabel: 'Quick Presets:',
      mcpNoServers: 'No MCP servers configured yet. Add a preset or custom stdio/HTTP server.',
      mcpConnect: 'Connect',
      mcpDisconnect: 'Disconnect',
      mcpToolsCount: (n) => `${n} tools`,
      mcpTierBadges: {
        read_only: 'READ',
        reversible: 'REV',
        irreversible: 'IRREV',
      },
    },
    safety: {
      foldersTitle: 'Allowed Workspace Folders (Rust Physical Sandbox)',
      foldersDesc:
        'Local file operations are strictly limited to folders listed here. Path traversal (..) and symlink escapes are blocked in Rust.',
      addFolder: 'Add Folder',
      createSandboxBtn: '⚡ 1-Click ~/CageSandbox',
      noFoldersWarning:
        'No allowed folders configured (deny-by-default safe state). Add a workspace folder to enable local file tools.',
      removeFolderTitle: 'Remove from allowed list',
      matrixTitle: 'Tool Permission Firewall',
      matrixDesc:
        'Categories set to "Require Approval" are physically locked in Rust until you approve each call. MCP tools are auto-sorted by MCP ToolAnnotations + name guards.',
      presetsLabel: 'Presets:',
      presets: {
        balanced: 'Default Safe',
        reversible_auto: 'Reversible Auto',
        strict: 'Strict Zero-Trust',
      },
      reversibility: {
        read_only: 'Read-Only',
        reversible: 'Reversible',
        irreversible: 'Irreversible',
      },
      levels: {
        auto_allow: 'Auto Allow',
        require_approval: 'Require Approval',
        deny: 'Deny',
      },
      tools: {
        fs_read: {
          label: 'File Read & Directory Listing',
          desc: 'Read files and list contents inside allowed folders',
        },
        fs_write: {
          label: 'File Write, Edit & Move',
          desc: 'Create, overwrite, or move files within allowed folders',
        },
        fs_delete: {
          label: 'File & Folder Deletion',
          desc: 'Permanent deletion inside allowed folders (approval recommended)',
        },
        shell_exec: {
          label: 'Shell Command Execution',
          desc: 'Run commands inside allowed folders (catastrophic commands always hard-blocked)',
        },
        web_fetch: {
          label: 'Web Fetch (HTTP GET)',
          desc: 'Retrieve public web pages or documents',
        },
        vm_control: {
          label: 'Isolated VM Control (Computer Use)',
          desc: 'Clicks, typing, app launches, and Bash inside the E2B cloud VM',
        },
        mcp_read: {
          label: 'MCP Read-Only Tools (readOnlyHint)',
          desc: 'MCP tools marked readOnlyHint=true with safe non-destructive names',
        },
        mcp_tool: {
          label: 'MCP Reversible / Draft Tools',
          desc: 'Local drafts, reversible updates, or unannotated MCP server tools',
        },
        mcp_irreversible: {
          label: 'MCP Irreversible / Destructive / Send Tools',
          desc: 'MCP tools with destructiveHint=true, open-world writes, or delete/pay/sign/send names (approval strongly recommended)',
        },
      },
      auditTitle: (count) => `Rust Security Audit Log (${count} entries)`,
      clearAudit: 'Clear Log',
      noAudit: 'No tool executions recorded yet.',
    },
    starPrompt: {
      badge: 'Open Source · MIT',
      title: 'Enjoying Cage so far?',
      desc: 'Star Cage on GitHub to follow releases and help other local-AI users find it.',
      cta: 'Star on GitHub',
      later: 'Later',
      never: "Don't ask again",
    },
  },
  ja: {
    header: {
      demoActive: 'デモサンドボックス稼働中',
      unselected: '未選択',
      tabMission: 'ミッション',
      tabSetup: '接続設定',
      tabSafety: '安全装置',
      modeLocal: 'Local',
      modeVm: '隔離VM',
      rustGuard: 'Rust保護',
    },
    mission: {
      localSafeMode: 'Local Safe Mode',
      allowedFolder: (first, extra) =>
        `許可フォルダ: ${first}${extra > 0 ? ` (+${extra})` : ''}`,
      noAllowedFolder: '許可フォルダ未設定（クリックして指定）',
      vmBanner: 'Isolated Cloud VM Mode — ローカルファイル遮断中',
      quickStartBtn: 'クイックスタート',
      clear: 'クリア',
      emptyTitle: '透明なガラスの檻の中で、安全にAIを動かす。',
      emptyDesc:
        'すべての思考とツール呼び出しがリアルタイムに可視化され、危険な操作は Rust の承認ゲートで確実に一時停止します。',
      localPresets: [
        '許可フォルダの中身を一覧表示して',
        '作業レポートを cage-summary.md に作成して',
        'シェルでカレントディレクトリを確認して',
        'temp-draft.txt を削除して（承認テスト）',
      ],
      vmPresets: [
        '隔離VMの画面をスクリーンショットして',
        '隔離VMで環境情報を確認して',
      ],
      runningText: 'エージェントが安全境界内で処理を実行中...',
      placeholderLocal: 'エージェントに指示を出す（例: 許可フォルダのファイルを整理して）',
      placeholderVm: '隔離VMに指示を出す（例: ブラウザで最新ニュースを調べてスクリーンショット）',
      stop: '停止',
      run: '実行',
    },
    quickStart: {
      badge: 'クイックスタート・最短1クリック',
      title: 'DL後すぐに使えるスタータープリセット',
      subtitle:
        'サンプル入りの隔離フォルダ（~/CageSandbox）を安全に自動作成するため、個人の書類フォルダに触れずに今すぐ試せます。',
      hideBtn: '閉じる',
      demoTitle: '① 30秒体験パック（APIキー不要・0円）',
      demoDesc:
        '1クリックで ~/CageSandbox を作成し、承認ゲートとレポート生成の流れをその場で体験します。',
      demoBtn: '⚡ 1クリックで体験を開始',
      localTitle: '② ローカル無料AIパック（自動検知）',
      localDetectedOllama: (name, model) => `検知済み: ${name} (${model})`,
      localDetectedOpenCode: (ver) => `検知済み: OpenCode CLI v${ver}（無料モデル内蔵）`,
      localNotDetected:
        'Ollama または OpenCode CLI を入れると課金ゼロで本格的なAIが動きます。',
      localConnectBtn: '1クリックで接続＆Sandbox準備',
      getOllama: 'Ollama 公式 ↗',
      getOpenCode: 'OpenCode 公式 ↗',
      cloudTitle: '③ 無料枠クラウドAPIパック（2クリック）',
      cloudDesc: 'URL・モデル名は入力済み。プロバイダを選んでAPIキーを貼るだけで開始できます。',
      getKeyLink: '無料キー取得 ↗',
      cloudApplyBtn: '設定してすぐ開始',
    },
    approval: {
      title: 'HUMAN APPROVAL REQUIRED',
      riskSuffix: 'risk',
      tokenHint: '承認すると Rust 安全境界がこの引数専用のワンタイム実行トークンを発行します。',
      deny: '拒否する',
      approveOnce: '今回のみ許可',
    },
    vm: {
      header: '隔離クラウドVM (E2B Desktop)',
      takeoverActive: '手動操作中',
      watchMode: '監視モード',
      stop: '終了',
      startingTitle: '隔離Ubuntuデスクトップを起動中...',
      startingDesc:
        'あなたのPCから完全に分離されたE2BサンドボックスとnoVNC映像を確立しています',
      idleTitle: 'ローカルPCを一切汚さない隔離デスクトップ',
      idleDesc:
        'ブラウザ巡回や未知のコマンド検証などリスクのある操作は、ワンクリックでクラウド上の使い捨てVMに逃がして映像を見守れます。',
      startBtn: '隔離VMを起動する',
      setupKeyBtn: '接続設定で E2B_API_KEY を入力する',
    },
    setup: {
      badge: 'ゼロ設定オートディスカバリー',
      title: 'ローカルLLM・隔離VMの接続ウィザード',
      subtitle:
        '起動中の Ollama / LM Studio を自動検知してワンクリック接続。課金ゼロ＆完全オフラインで動かせます。',
      scanning: 'スキャン中...',
      rescan: '再スキャン',
      toMission: 'ミッション画面へ →',
      localSectionTitle: 'ローカルLLM自動検知（APIキー不要・無料）',
      useDemo: 'オフライン・デモモードを使用',
      connected: '接続中',
      connect: '接続する',
      offline: '未起動',
      customTitle: 'カスタム OpenAI互換エンドポイント',
      customDesc: 'OpenRouter無料枠 / Gemini / Groq / OpenAI / DeepSeek / リモートOllama等に接続できます。',
      customPresetsLabel: 'ワンクリック・プロバイダ入力:',
      customModelsLabel: 'おすすめモデル:',
      customGetKey: 'APIキー発行ページ ↗',
      apiKeyLabel: 'API Key（ローカルなら空欄可）',
      applyCustom: 'このエンドポイントを使用',
      e2bTitle: '隔離VM（E2B Desktop）API設定',
      e2bDesc:
        '危険なブラウザ巡回やComputer Useを自分のPCから完全隔離したクラウドLinux VMで実行します。',
      e2bHowTitle: '隔離モードの仕組み:',
      e2bBullets: [
        'ヘッダーの「隔離VM」トグルをONにするとE2B Desktopへ接続',
        'アプリ右ペインに仮想PCのライブ画面（noVNC）を埋め込み',
        '必要時は「手動操作（Takeover）」ボタンで人間が横取り操作可能',
      ],
      openclawTitle: 'OpenClaw Gateway 接続（WebSocket v4）',
      openclawDesc:
        'ローカル/リモートの OpenClaw Gateway（既定 ws://127.0.0.1:18789）へ接続し、Cage のガラスUI＆承認ゲート経由で安全に制御します。',
      openclawProbe: ':18789 を検知',
      openclawConnect: 'Gateway に接続',
      openclawDisconnect: '切断',
      openclawRequireApproval: 'OpenClaw へタスク送信する前に Cage 承認ゲートを挟む',
      openclawUseRuntime: 'ミッションを OpenClaw に切替',
      openclawActiveRuntime: 'ミッション画面で使用中',
      opencodeTitle: 'OpenCode CLI 連携（ACP・無料モデル対応）',
      opencodeDesc:
        'ローカルの `opencode acp` に直接接続し、OpenCode 内蔵の無料モデル（Big Pickle / DeepSeek V4.1 Flash Free / Nemotron 3.5 等）を Cage の Rust 承認ゲート経由で安全に動かせます。',
      opencodeProbe: 'CLI を検知',
      opencodeConnect: 'ACP 接続',
      opencodeDisconnect: '切断',
      opencodeRequireApproval: 'OpenCode の Bash・ファイル編集を Cage 承認ゲート経由にする',
      opencodeUseRuntime: 'ミッションを OpenCode に切替',
      opencodeActiveRuntime: 'ミッション画面で使用中',
      opencodeFreeModelsLabel: '無料モデル（ワンクリック切替）:',
      mcpTitle: 'MCP サーバー連携（Model Context Protocol）',
      mcpDesc:
        'stdio / Streamable HTTP の MCP サーバーを接続できます。すべての外部 MCP ツール呼び出しも Rust の承認ゲートで保護されます。',
      mcpAddServer: 'MCPサーバーを追加',
      mcpPresetsLabel: 'プリセット追加:',
      mcpNoServers: 'MCPサーバーが未登録です。プリセットまたはカスタム stdio / HTTP を追加してください。',
      mcpConnect: '接続',
      mcpDisconnect: '切断',
      mcpToolsCount: (n) => `${n} ツール`,
      mcpTierBadges: {
        read_only: 'READ',
        reversible: '可逆',
        irreversible: '不可逆',
      },
    },
    safety: {
      foldersTitle: 'アクセス許可フォルダ（Rust物理サンドボックス）',
      foldersDesc:
        'ここに追加したフォルダ配下のみローカル操作を許可します。.. トラバーサルやシンボリックリンク脱出も Rust 層で遮断します。',
      addFolder: 'フォルダを追加',
      createSandboxBtn: '⚡ ~/CageSandbox を1クリック作成',
      noFoldersWarning:
        '許可フォルダが未設定です（デフォルト安全状態）。ローカルファイル操作を使うには「フォルダを追加」から作業ディレクトリを1つ指定してください。',
      removeFolderTitle: '許可リストから削除',
      matrixTitle: 'ツール別・承認ファイアウォール設定',
      matrixDesc:
        '「毎回承認」に設定された操作は、あなたが承認ボタンを押すまで Rust バックエンドが物理的に実行をロックします。MCPツールは ToolAnnotations とツール名ガードで自動仕分けされます。',
      presetsLabel: 'プリセット:',
      presets: {
        balanced: '標準セーフ',
        reversible_auto: '可逆は自動・不可逆は承認',
        strict: '厳格ゼロトラスト',
      },
      reversibility: {
        read_only: '読み取り専用',
        reversible: '可逆 / 下書き',
        irreversible: '不可逆',
      },
      levels: {
        auto_allow: '自動許可',
        require_approval: '毎回承認',
        deny: '禁止',
      },
      tools: {
        fs_read: {
          label: 'ファイル読み取り / 一覧',
          desc: '許可フォルダ内のファイル内容確認やディレクトリ一覧取得',
        },
        fs_write: {
          label: 'ファイル作成 / 編集 / 移動',
          desc: '許可フォルダ内への新規保存・上書き・リネーム',
        },
        fs_delete: {
          label: 'ファイル / フォルダ削除',
          desc: '復元困難な削除操作（常に承認必須を推奨）',
        },
        shell_exec: {
          label: 'シェルコマンド実行',
          desc: '許可フォルダをカレントにしてターミナルコマンドを実行（破壊コマンドはRustで常時禁止）',
        },
        web_fetch: {
          label: 'Webページ取得 (HTTP GET)',
          desc: '指定URLのテキスト・ドキュメントを取得',
        },
        vm_control: {
          label: '隔離VM操作 (Computer Use)',
          desc: 'E2BクラウドVM上での画面クリック・文字入力・アプリ起動・Bash実行',
        },
        mcp_read: {
          label: 'MCP 読み取り専用ツール (readOnlyHint)',
          desc: 'readOnlyHint=true かつ非破壊な外部MCPツール（参照・一覧・検索など）',
        },
        mcp_tool: {
          label: 'MCP 可逆・下書きツール',
          desc: 'やり直し可能な下書き作成や、アノテーション未指定の一般MCPツール',
        },
        mcp_irreversible: {
          label: 'MCP 不可逆・破壊・外部送信ツール',
          desc: 'destructiveHint=true、外部世界への書き込み、または delete/pay/sign/send を含むMCPツール（毎回承認を強く推奨）',
        },
      },
      auditTitle: (count) => `Rust セキュリティ監査ログ（最新 ${count} 件）`,
      clearAudit: 'ログをクリア',
      noAudit: 'まだツール実行の監査履歴はありません。',
    },
    starPrompt: {
      badge: 'オープンソース · MIT',
      title: 'Cage を気に入っていただけましたか？',
      desc: 'GitHub でスターをつけて応援してもらえると、アップデートや機能追加の励みになります！',
      cta: 'GitHub でスターをつける',
      later: 'あとで',
      never: '今後表示しない',
    },
  },
  zh: {
    header: {
      demoActive: '离线演示沙盒运行中',
      unselected: '未选择',
      tabMission: '任务控制台',
      tabSetup: '连接配置',
      tabSafety: '安全装置',
      modeLocal: '本地模式',
      modeVm: '隔离 VM',
      rustGuard: 'Rust 保护',
    },
    mission: {
      localSafeMode: 'Local Safe Mode',
      allowedFolder: (first, extra) =>
        `授权目录: ${first}${extra > 0 ? ` (+${extra})` : ''}`,
      noAllowedFolder: '未设置授权目录（点击添加）',
      vmBanner: 'Isolated Cloud VM Mode — 本机文件完全隔离',
      quickStartBtn: '快速上手',
      clear: '清空',
      emptyTitle: '在透明的玻璃沙盒中，安全运行自主 AI。',
      emptyDesc:
        '所有思考过程与工具调用均实时透明展示，高风险操作将在 Rust 审批网关强制暂停等待确认。',
      localPresets: [
        '列出授权目录中的文件',
        '创建报告文件 cage-summary.md',
        '在工作区执行 Shell 检查',
        '删除 temp-draft.txt（审批测试）',
      ],
      vmPresets: ['截取隔离虚拟机桌面画面', '查看隔离虚拟机系统环境'],
      runningText: '智能体正在安全边界内执行...',
      placeholderLocal: '向 Cage 下达任务（例如：整理授权目录中的文件）...',
      placeholderVm: '向隔离 VM 下达任务（例如：在浏览器中检索信息并截图）...',
      stop: '停止',
      run: '执行',
    },
    quickStart: {
      badge: '快速上手 · 最快一键即用',
      title: '选择入门预设，下载后立即可用',
      subtitle:
        '自动创建含示例文件的隔离沙盒目录（~/CageSandbox），无需触碰个人目录即可安全体验。',
      hideBtn: '收起',
      demoTitle: '① 30 秒极速体验（免 API Key · 免费）',
      demoDesc: '一键创建 ~/CageSandbox 并立即运行审批网关与报告生成演示。',
      demoBtn: '⚡ 一键初始化并运行演示',
      localTitle: '② 本地免费 AI 套件（自动检测）',
      localDetectedOllama: (name, model) => `已检测: ${name} (${model})`,
      localDetectedOpenCode: (ver) => `已检测: OpenCode CLI v${ver}（内置免费模型）`,
      localNotDetected: '安装 Ollama 或 OpenCode CLI 即可零成本运行真实本地模型。',
      localConnectBtn: '一键连接并准备沙盒',
      getOllama: 'Ollama 官网 ↗',
      getOpenCode: 'OpenCode 官网 ↗',
      cloudTitle: '③ 免费额度云端 API（两步直连）',
      cloudDesc: '已预填接口地址与模型，选择服务商并粘贴 API Key 即可开始。',
      getKeyLink: '获取免费 Key ↗',
      cloudApplyBtn: '保存并立即开始',
    },
    approval: {
      title: 'HUMAN APPROVAL REQUIRED',
      riskSuffix: 'risk',
      tokenHint: '点击允许后，Rust 安全边界将签发仅绑定当前参数的一次性执行令牌。',
      deny: '拒绝',
      approveOnce: '仅本次允许',
    },
    vm: {
      header: '云端隔离虚拟机 (E2B Desktop)',
      takeoverActive: '人工接管中',
      watchMode: '监控模式',
      stop: '关闭',
      startingTitle: '正在启动隔离 Ubuntu 桌面...',
      startingDesc: '正在创建与本机完全隔离的 E2B 沙盒并建立 noVNC 实时画面流',
      idleTitle: '绝不污染本机环境的一次性隔离桌面',
      idleDesc:
        '高风险网页巡检、Computer Use 或未知命令可一键放进云端虚拟机执行，并实时监控画面。',
      startBtn: '启动隔离 VM',
      setupKeyBtn: '前往连接配置填写 E2B_API_KEY',
    },
    setup: {
      badge: '零配置自动发现',
      title: '本地大模型与隔离 VM 连接向导',
      subtitle: '自动扫描本地运行的 Ollama / LM Studio，一键直连、零费用离线运行。',
      scanning: '扫描中...',
      rescan: '重新扫描',
      toMission: '进入任务控制台 →',
      localSectionTitle: '自动发现的本地 LLM（免 API Key · 免费）',
      useDemo: '使用离线演示模式',
      connected: '已连接',
      connect: '连接',
      offline: '未启动',
      customTitle: '自定义 OpenAI 兼容接口',
      customDesc: '支持连接 OpenRouter 免费模型、Gemini、Groq、OpenAI、DeepSeek 或远程 Ollama。',
      customPresetsLabel: '一键填入服务商预设:',
      customModelsLabel: '推荐模型:',
      customGetKey: '获取 API Key ↗',
      apiKeyLabel: 'API Key（本地可留空）',
      applyCustom: '使用此接口',
      e2bTitle: '隔离 VM (E2B Desktop) API 配置',
      e2bDesc: '将高风险浏览器操作与 Computer Use 放入云端一次性 Linux 虚拟机中执行。',
      e2bHowTitle: '隔离模式工作原理：',
      e2bBullets: [
        '在顶部切换至「隔离 VM」即可将工具调用路由至 E2B Desktop',
        '右侧窗口直接嵌入虚拟桌面 noVNC 实时画面',
        '随时点击「人工接管」即可直接接管虚拟机鼠标与键盘',
      ],
      openclawTitle: 'OpenClaw Gateway 连接 (WebSocket v4)',
      openclawDesc:
        '连接本地或远程 OpenClaw Gateway（默认 ws://127.0.0.1:18789），通过 Cage 玻璃审批界面安全管控执行。',
      openclawProbe: '探测 :18789',
      openclawConnect: '连接 Gateway',
      openclawDisconnect: '断开',
      openclawRequireApproval: '发送任务给 OpenClaw 前经过 Cage 审批网关',
      openclawUseRuntime: '切换控制台至 OpenClaw',
      openclawActiveRuntime: '当前任务控制台已启用',
      opencodeTitle: 'OpenCode CLI 集成 (ACP · 内置免费模型)',
      opencodeDesc:
        '直接连接本地 `opencode acp`，在 Cage 的 Rust 审批网关保护下使用 Big Pickle、DeepSeek V4.1 Flash Free、Nemotron 3.5 等免费模型。',
      opencodeProbe: '检测 CLI',
      opencodeConnect: '连接 ACP',
      opencodeDisconnect: '断开',
      opencodeRequireApproval: '将 OpenCode 的 Bash 与文件编辑路由至 Cage 审批网关',
      opencodeUseRuntime: '切换控制台至 OpenCode',
      opencodeActiveRuntime: '当前任务控制台已启用',
      opencodeFreeModelsLabel: '免费模型（一键切换）:',
      mcpTitle: 'MCP 服务器集成 (Model Context Protocol)',
      mcpDesc:
        '支持 stdio 与 Streamable HTTP MCP 服务器。所有外部 MCP 工具调用均受 Rust 审批网关保护。',
      mcpAddServer: '添加 MCP 服务器',
      mcpPresetsLabel: '快速预设：',
      mcpNoServers: '尚未配置 MCP 服务器。请点击预设或添加自定义 stdio / HTTP 服务器。',
      mcpConnect: '连接',
      mcpDisconnect: '断开',
      mcpToolsCount: (n) => `${n} 个工具`,
      mcpTierBadges: {
        read_only: '只读',
        reversible: '可逆',
        irreversible: '不可逆',
      },
    },
    safety: {
      foldersTitle: '授权工作目录（Rust 物理沙盒）',
      foldersDesc:
        '仅允许访问下方列表中的目录。Rust 底层将物理阻断 .. 路径穿越与符号链接逃逸。',
      addFolder: '添加目录',
      createSandboxBtn: '⚡ 一键创建 ~/CageSandbox',
      noFoldersWarning:
        '尚未配置授权目录（默认安全拒绝状态）。请点击「添加目录」选择一个工作区。',
      removeFolderTitle: '从授权列表移除',
      matrixTitle: '工具权限审批防火墙',
      matrixDesc:
        '设为「每次审批」的操作在您点击允许前将被 Rust 后端物理锁定。MCP 工具将根据 ToolAnnotations 与名称防护自动分级。',
      presetsLabel: '预设策略:',
      presets: {
        balanced: '默认安全',
        reversible_auto: '可逆自动·不可逆审批',
        strict: '严格零信任',
      },
      reversibility: {
        read_only: '只读',
        reversible: '可逆 / 草稿',
        irreversible: '不可逆',
      },
      levels: {
        auto_allow: '自动允许',
        require_approval: '每次审批',
        deny: '禁止',
      },
      tools: {
        fs_read: {
          label: '文件读取与目录浏览',
          desc: '读取授权目录内的文件内容与列表',
        },
        fs_write: {
          label: '文件写入、编辑与移动',
          desc: '在授权目录内新建、修改或移动文件',
        },
        fs_delete: {
          label: '文件与目录删除',
          desc: '永久删除操作（建议始终开启审批）',
        },
        shell_exec: {
          label: 'Shell 命令执行',
          desc: '在授权目录中运行终端命令（破坏性命令在 Rust 层永久拦截）',
        },
        web_fetch: {
          label: '网页抓取 (HTTP GET)',
          desc: '获取公开网页文本或文档内容',
        },
        vm_control: {
          label: '隔离 VM 控制 (Computer Use)',
          desc: '在 E2B 云端虚拟桌面中点击、输入、启动应用或运行 Bash',
        },
        mcp_read: {
          label: 'MCP 只读工具 (readOnlyHint)',
          desc: '声明 readOnlyHint=true 且名称安全的外部 MCP 查询工具',
        },
        mcp_tool: {
          label: 'MCP 可逆与草稿工具',
          desc: '可撤销的草稿写入或未声明注解的通用 MCP 工具',
        },
        mcp_irreversible: {
          label: 'MCP 不可逆 / 破坏 / 外发工具',
          desc: 'destructiveHint=true、外部世界写入，或名称含 delete/pay/sign/send 的 MCP 工具（强烈建议审批）',
        },
      },
      auditTitle: (count) => `Rust 安全审计日志（共 ${count} 条）`,
      clearAudit: '清空日志',
      noAudit: '暂无工具执行记录。',
    },
    starPrompt: {
      badge: '开源项目 · MIT',
      title: '喜欢 Cage 吗？',
      desc: '欢迎在 GitHub 上点亮 Star 支持项目，关注后续版本发布！',
      cta: '去 GitHub 点 Star',
      later: '稍后再说',
      never: '不再提示',
    },
  },
};
