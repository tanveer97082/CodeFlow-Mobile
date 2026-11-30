export type ViewMode = 'code' | 'terminal' | 'fullscreen';
export type ModifierState = 'off' | 'armed' | 'locked';

export interface PhoneGoogleAccount {
  id: string;
  displayName: string;
  email: string;
  hasPasskey: boolean;
}

export interface SimulatedProfile {
  id: string;
  name: string;
  contextId: string;
  linkedGoogleEmail?: string;
  githubUser: string;
  codespaceUrl: string;
  activeFile: string;
  editorContent: string;
  files: Record<string, string>;
  editorUndoStack: string[];
  editorRedoStack: string[];
  terminalLines: string[];
  terminalInput: string;
  cookieHash: string;
}

export interface DispatchedKeyEvent {
  id: string;
  timestamp: string;
  key: string;
  code: string;
  keyCode: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  actionSummary: string;
}

export interface SimulatorState {
  profiles: SimulatedProfile[];
  activeProfileId: string;
  viewMode: ViewMode;
  immersiveFullscreen: boolean;
  topChromeVisible: boolean;
  uiScalePercent: number;
  explorerOpen: boolean;
  splitPaneOpen: boolean;
  activeWorkspacePage: 'vscode' | 'repositories' | 'codespaces';
  guestMode: boolean;
  recentRepos: string[];
  ctrlState: ModifierState;
  altState: ModifierState;
  shiftState: ModifierState;
  selectionAll: boolean;
  commandPaletteOpen: boolean;
  copilotInlineOpen: boolean;
  copilotChatOpen: boolean;
  terminalOpen: boolean;
  keepAliveActive: boolean;
  androidClipboard: string;
  eventLog: DispatchedKeyEvent[];
  authOverlay: 'none' | 'github-login' | 'google-oauth-popup';
  loginEmailInput: string;
  autofillBannerVisible: boolean;
  passkeyVerified: boolean;
}

export const PHONE_GOOGLE_ACCOUNTS: PhoneGoogleAccount[] = [
  {
    id: 'gid_1',
    displayName: 'Alex Chen (Personal)',
    email: 'alex.chen@gmail.com',
    hasPasskey: true,
  },
  {
    id: 'gid_2',
    displayName: 'Alex Chen (Enterprise)',
    email: 'a.chen@acme-corp.io',
    hasPasskey: true,
  },
  {
    id: 'gid_3',
    displayName: 'OSS Maintainer',
    email: 'maintainer.oss@gmail.com',
    hasPasskey: false,
  },
];

export function createInitialSimulatorState(): SimulatorState {
  return {
    profiles: [
      {
        id: 'profile_1',
        name: 'ID 1 · Personal',
        contextId: 'gh_container_id1',
        githubUser: '@dev-personal',
        codespaceUrl: 'probable-space-7x9q.github.dev',
        activeFile: 'GeckoManager.kt',
        editorContent: [
          'val settings = GeckoSessionSettings.Builder()',
          '    .contextId(profile.contextId)',
          '    .userAgentMode(USER_AGENT_MODE_DESKTOP)',
          '    .viewportMode(VIEWPORT_MODE_DESKTOP)',
          '    .build()',
        ].join('\n'),
        files: {
          'GeckoManager.kt': [
            'val settings = GeckoSessionSettings.Builder()',
            '    .contextId(profile.contextId)',
            '    .userAgentMode(USER_AGENT_MODE_DESKTOP)',
            '    .viewportMode(VIEWPORT_MODE_DESKTOP)',
            '    .build()',
          ].join('\n'),
          'README.md': '# CodeGecko\n\nAndroid GeckoView workspace with a native coding keyboard.',
          'package.json': '{\n  "name": "codegecko-workspace",\n  "private": true,\n  "scripts": { "test": "./gradlew test" }\n}',
          'app/src/main/AndroidManifest.xml': '<manifest xmlns:android="http://schemas.android.com/apk/res/android">\n    <application android:label="CodeGecko" />\n</manifest>',
        },
        editorUndoStack: [],
        editorRedoStack: [],
        terminalLines: [
          'dev@codespaces:~/codegecko$ ./gradlew assembleDebug',
          'BUILD SUCCESSFUL in 4s · 38 actionable tasks',
        ],
        terminalInput: '',
        cookieHash: 'gh_sess_9f2a4c8e',
      },
      {
        id: 'profile_2',
        name: 'ID 2 · Work',
        contextId: 'gh_container_id2',
        githubUser: '@corp-architect',
        codespaceUrl: 'enterprise-api-4m2v.github.dev',
        activeFile: 'PaymentsController.ts',
        editorContent: [
          'export async function settleLedger(batchId: string) {',
          '  const snapshot = await ledgerStore.lock(batchId);',
          '  return snapshot.commit();',
          '}',
        ].join('\n'),
        files: {
          'PaymentsController.ts': [
            'export async function settleLedger(batchId: string) {',
            '  const snapshot = await ledgerStore.lock(batchId);',
            '  return snapshot.commit();',
            '}',
          ].join('\n'),
          'README.md': '# Payments API\n\nLedger settlement service.',
          'package.json': '{\n  "name": "payments-api",\n  "private": true,\n  "scripts": { "test": "vitest run" }\n}',
          'src/ledger.spec.ts': "describe('ledger settlement', () => {\n  it('commits a locked snapshot', async () => {});\n});",
        },
        editorUndoStack: [],
        editorRedoStack: [],
        terminalLines: [
          'corp@codespaces:~/payments-api$ npm test',
          'PASS src/ledger.spec.ts (42 tests)',
        ],
        terminalInput: '',
        cookieHash: 'gh_sess_3d81b0f7',
      },
      {
        id: 'profile_3',
        name: 'ID 3 · Open Source',
        contextId: 'gh_container_id3',
        githubUser: '@oss-maintainer',
        codespaceUrl: 'rust-wasm-bench-9k1p.github.dev',
        activeFile: 'lib.rs',
        editorContent: [
          'pub fn compute_crc32(bytes: &[u8]) -> u32 {',
          '    bytes.iter().fold(0xFFFF_FFFF, step_crc) ^ 0xFFFF_FFFF',
          '}',
        ].join('\n'),
        files: {
          'lib.rs': [
            'pub fn compute_crc32(bytes: &[u8]) -> u32 {',
            '    bytes.iter().fold(0xFFFF_FFFF, step_crc) ^ 0xFFFF_FFFF',
            '}',
          ].join('\n'),
          'README.md': '# wasm-crc\n\nA small CRC32 implementation compiled to WebAssembly.',
          'Cargo.toml': '[package]\nname = "wasm-crc"\nversion = "0.1.0"\nedition = "2021"',
          'src/tests.rs': '#[test]\nfn computes_standard_vector() {\n    assert_eq!(compute_crc32(b"123456789"), 0xcbf43926);\n}',
        },
        editorUndoStack: [],
        editorRedoStack: [],
        terminalLines: [
          'oss@codespaces:~/wasm-crc$ cargo test',
          'test result: ok. 18 passed; 0 failed',
        ],
        terminalInput: '',
        cookieHash: 'gh_sess_7a1c55e2',
      },
    ],
    activeProfileId: 'profile_1',
    viewMode: 'code',
    immersiveFullscreen: true,
    topChromeVisible: true,
    uiScalePercent: 80,
    explorerOpen: true,
    splitPaneOpen: true,
    activeWorkspacePage: 'vscode',
    guestMode: false,
    recentRepos: ['octocat/codegecko-android', 'microsoft/vscode'],
    ctrlState: 'off',
    altState: 'off',
    shiftState: 'off',
    selectionAll: false,
    commandPaletteOpen: false,
    copilotInlineOpen: false,
    copilotChatOpen: false,
    terminalOpen: true,
    keepAliveActive: false,
    androidClipboard: 'git push origin main --tags',
    eventLog: [],
    authOverlay: 'none',
    loginEmailInput: '',
    autofillBannerVisible: false,
    passkeyVerified: false,
  };
}

export function getActiveProfile(state: SimulatorState): SimulatedProfile {
  return (
    state.profiles.find((p) => p.id === state.activeProfileId) ??
    state.profiles[0]
  );
}

export function normalizeRepoSlug(rawInput: string): string | null {
  const cleaned = rawInput
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^github\.com\//i, '')
    .replace(/^github\.dev\//i, '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.git$/i, '');
  const segments = cleaned.split('/').filter(Boolean);
  if (segments.length < 2) return null;
  return `${segments[0]}/${segments[1]}`;
}

export function openProfileFile(state: SimulatorState, fileName: string): SimulatorState {
  const active = getActiveProfile(state);
  const content = active.files[fileName] ?? defaultWorkspaceFileContent(fileName);
  return {
    ...state,
    profiles: state.profiles.map((profile) =>
      profile.id === active.id
        ? {
            ...profile,
            activeFile: fileName,
            editorContent: content,
            files: { ...profile.files, [fileName]: content },
          }
        : profile
    ),
  };
}

function defaultWorkspaceFileContent(fileName: string): string {
  const baseName = fileName.split('/').pop() ?? fileName;
  if (fileName.endsWith('.md')) return `# ${baseName}\n\nWorkspace preview file.`;
  if (fileName.endsWith('.json')) return '{\n  "name": "workspace-preview",\n  "private": true\n}';
  if (fileName.endsWith('.kt')) return `package com.example\n\nclass ${baseName.replace(/\.kt$/, '')} {\n}`;
  if (fileName.endsWith('.ts')) return `export function ${baseName.replace(/\.ts$/, '')}() {\n  return true;\n}`;
  if (fileName.endsWith('.xml')) return '<resources>\n    <!-- Workspace preview -->\n</resources>';
  return `${fileName}\n`;
}

export function setUiScale(state: SimulatorState, scalePercent: number): SimulatorState {
  const clamped = Math.max(65, Math.min(100, Math.round(scalePercent)));
  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_scale`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: 'SET_UI_SCALE',
    code: `${clamped}%`,
    keyCode: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    actionSummary: `Desktop VS Code scale set to ${clamped}% (Activity Bar + Split Panes fit)`,
  };
  return {
    ...state,
    uiScalePercent: clamped,
    eventLog: [eventEntry, ...state.eventLog].slice(0, 12),
  };
}

export function openWorkspaceTab(
  state: SimulatorState,
  tab: 'repositories' | 'codespaces'
): SimulatorState {
  const active = getActiveProfile(state);
  const url =
    tab === 'repositories'
      ? 'github.com/?tab=repositories'
      : 'github.com/codespaces';
  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_nav`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: 'LOAD_URI',
    code: active.contextId,
    keyCode: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    actionSummary: `Loaded https://${url} inside ${active.contextId} (session preserved)`,
  };
  return {
    ...state,
    activeWorkspacePage: tab,
    authOverlay: 'none',
    profiles: state.profiles.map((p) =>
      p.id === active.id ? { ...p, codespaceUrl: url } : p
    ),
    eventLog: [eventEntry, ...state.eventLog].slice(0, 12),
  };
}

export function openQuickRepo(
  state: SimulatorState,
  rawSlug: string,
  mode: 'github-dev' | 'codespace'
): SimulatorState {
  const slug = normalizeRepoSlug(rawSlug);
  if (!slug) return state;
  const active = getActiveProfile(state);
  const targetUrl =
    mode === 'codespace'
      ? `github.com/codespaces/new?repo=${slug}`
      : `github.dev/${slug}`;
  const repoName = slug.split('/')[1];
  const updatedRecent = [
    slug,
    ...state.recentRepos.filter((r) => r.toLowerCase() !== slug.toLowerCase()),
  ].slice(0, 5);

  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_repo`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: mode === 'codespace' ? 'OPEN_CODESPACE' : 'OPEN_GITHUB_DEV',
    code: active.contextId,
    keyCode: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    actionSummary: `Opened ${slug} → https://${targetUrl} in ${active.contextId}`,
  };

  return {
    ...state,
    activeWorkspacePage: 'vscode',
    authOverlay: 'none',
    recentRepos: updatedRecent,
    profiles: state.profiles.map((p) =>
      p.id === active.id
        ? {
            ...p,
            codespaceUrl: targetUrl,
            activeFile: `${repoName}/MainActivity.kt`,
            editorContent: defaultWorkspaceFileContent(`${repoName}/MainActivity.kt`),
            files: {
              ...p.files,
              [`${repoName}/MainActivity.kt`]: defaultWorkspaceFileContent(`${repoName}/MainActivity.kt`),
            },
            terminalLines: [
              ...p.terminalLines.slice(-2),
              `$ gh repo view ${slug} --web`,
              `Mounted ${slug} in desktop VS Code (${active.contextId})`,
            ],
          }
        : p
    ),
    eventLog: [eventEntry, ...state.eventLog].slice(0, 12),
  };
}

export function addSimulatedProfile(
  state: SimulatorState,
  rawName: string,
  linkedGoogleEmail?: string
): SimulatorState {
  const cleanName = rawName.trim();
  if (!cleanName) return state;
  const nextIndex = state.profiles.length + 1;
  const uid = `id${nextIndex}_${Date.now().toString(36).slice(-4)}`;
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 14) || `acct-${nextIndex}`;
  const created: SimulatedProfile = {
    id: `profile_${uid}`,
    name: cleanName,
    contextId: `gh_container_${uid}`,
    linkedGoogleEmail: linkedGoogleEmail?.trim() || undefined,
    githubUser: `@${slug}`,
    codespaceUrl: `${slug}-workspace.github.dev`,
    activeFile: 'README.md',
    editorContent: `# ${cleanName}\n\nIsolated GeckoView contextId: gh_container_${uid}\n${
      linkedGoogleEmail ? `Linked Google ID: ${linkedGoogleEmail}\n` : ''
    }`,
    files: {
      'README.md': `# ${cleanName}\n\nIsolated GeckoView contextId: gh_container_${uid}\n${
        linkedGoogleEmail ? `Linked Google ID: ${linkedGoogleEmail}\n` : ''
      }`,
      'package.json': `{\n  "name": "${slug}",\n  "private": true\n}`,
    },
    editorUndoStack: [],
    editorRedoStack: [],
    terminalLines: [`${slug}@codespaces:~$ gh auth status`, `Logged in to github.com as ${slug}`],
    terminalInput: '',
    cookieHash: `gh_sess_${uid.slice(-6)}`,
  };
  return {
    ...state,
    profiles: [...state.profiles, created],
    activeProfileId: created.id,
    activeWorkspacePage: 'vscode',
    commandPaletteOpen: false,
    copilotInlineOpen: false,
  };
}

export function selectPhoneGoogleAccount(
  state: SimulatorState,
  account: PhoneGoogleAccount
): SimulatorState {
  const existing = state.profiles.find(
    (p) => p.linkedGoogleEmail?.toLowerCase() === account.email.toLowerCase()
  );

  let nextState = existing
    ? {
        ...state,
        activeProfileId: existing.id,
      }
    : addSimulatedProfile(state, account.displayName, account.email);

  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_gid`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: 'AUTOFILL_EMAIL',
    code: 'CredentialManager',
    keyCode: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    actionSummary: `Google ID selected (${account.email}) → container ${getActiveProfile(nextState).contextId}`,
  };

  nextState = {
    ...nextState,
    authOverlay: 'github-login',
    loginEmailInput: account.email,
    autofillBannerVisible: true,
    passkeyVerified: false,
    eventLog: [eventEntry, ...nextState.eventLog].slice(0, 12),
  };

  return nextState;
}

export function renameSimulatedProfile(
  state: SimulatorState,
  profileId: string,
  newName: string
): SimulatorState {
  const clean = newName.trim();
  if (!clean) return state;
  return {
    ...state,
    profiles: state.profiles.map((p) =>
      p.id === profileId ? { ...p, name: clean } : p
    ),
  };
}

export function deleteSimulatedProfile(
  state: SimulatorState,
  profileId: string
): SimulatorState {
  if (state.profiles.length <= 1) return state;
  const remaining = state.profiles.filter((p) => p.id !== profileId);
  if (remaining.length === state.profiles.length) return state;
  const nextActive =
    state.activeProfileId === profileId ? remaining[0].id : state.activeProfileId;
  return {
    ...state,
    profiles: remaining,
    activeProfileId: nextActive,
  };
}

export function cycleModifier(current: ModifierState): ModifierState {
  if (current === 'off') return 'armed';
  if (current === 'armed') return 'locked';
  return 'off';
}

export function cycleViewMode(current: ViewMode): ViewMode {
  if (current === 'code') return 'terminal';
  if (current === 'terminal') return 'fullscreen';
  return 'code';
}

export function dispatchToolbarKey(
  state: SimulatorState,
  input: {
    key: string;
    code: string;
    keyCode: number;
    ctrlKey?: boolean;
    altKey?: boolean;
    shiftKey?: boolean;
  }
): SimulatorState {
  const effectiveCtrl = Boolean(input.ctrlKey) || state.ctrlState !== 'off';
  const effectiveAlt = Boolean(input.altKey) || state.altState !== 'off';
  const effectiveShift = Boolean(input.shiftKey) || state.shiftState !== 'off';

  let nextState: SimulatorState = {
    ...state,
    ctrlState: state.ctrlState === 'armed' ? 'off' : state.ctrlState,
    altState: state.altState === 'armed' ? 'off' : state.altState,
    shiftState: state.shiftState === 'armed' ? 'off' : state.shiftState,
  };

  let actionSummary = `Key ${input.key}`;
  const active = getActiveProfile(nextState);
  const keyLower = input.key.toLowerCase();

  if (effectiveCtrl && effectiveShift && input.key.toUpperCase() === 'E') {
    nextState = {
      ...nextState,
      activeWorkspacePage: 'vscode',
      explorerOpen: !nextState.explorerOpen,
    };
    actionSummary = nextState.explorerOpen
      ? 'Focused VS Code Folder Explorer (Ctrl+Shift+E)'
      : 'Collapsed Folder Explorer (Ctrl+Shift+E)';
  } else if (effectiveCtrl && input.key === '\\') {
    nextState = {
      ...nextState,
      activeWorkspacePage: 'vscode',
      splitPaneOpen: !nextState.splitPaneOpen,
    };
    actionSummary = nextState.splitPaneOpen
      ? 'Split Editor into 2 Partitions (Ctrl+\\)'
      : 'Merged Split Editor Partition (Ctrl+\\)';
  } else if (effectiveCtrl && !effectiveShift && input.key.toLowerCase() === 'b') {
    nextState = {
      ...nextState,
      activeWorkspacePage: 'vscode',
      explorerOpen: !nextState.explorerOpen,
    };
    actionSummary = nextState.explorerOpen
      ? 'Toggled Primary Sidebar Open (Ctrl+B)'
      : 'Toggled Primary Sidebar Hidden (Ctrl+B)';
  } else if (effectiveCtrl && effectiveShift && input.key.toUpperCase() === 'P') {
    nextState = {
      ...nextState,
      commandPaletteOpen: !nextState.commandPaletteOpen,
      copilotInlineOpen: false,
    };
    actionSummary = nextState.commandPaletteOpen
      ? 'Opened VS Code Command Palette'
      : 'Closed Command Palette';
  } else if (effectiveCtrl && input.key === '`') {
    nextState = {
      ...nextState,
      terminalOpen: !nextState.terminalOpen,
    };
    actionSummary = nextState.terminalOpen
      ? 'Toggled Integrated Terminal (Open)'
      : 'Toggled Integrated Terminal (Hidden)';
  } else if (effectiveCtrl && effectiveAlt && input.key.toLowerCase() === 'i') {
    nextState = {
      ...nextState,
      copilotChatOpen: !nextState.copilotChatOpen,
      commandPaletteOpen: false,
    };
    actionSummary = nextState.copilotChatOpen
      ? 'Opened GitHub Copilot Chat Sidebar'
      : 'Closed GitHub Copilot Chat';
  } else if (effectiveCtrl && input.key.toLowerCase() === 'i') {
    nextState = {
      ...nextState,
      copilotInlineOpen: !nextState.copilotInlineOpen,
      commandPaletteOpen: false,
    };
    actionSummary = nextState.copilotInlineOpen
      ? 'Opened Copilot Inline Chat (Ctrl+I)'
      : 'Dismissed Copilot Inline Chat';
  } else if (effectiveCtrl && keyLower === 'a') {
    nextState = {
      ...nextState,
      selectionAll: nextState.viewMode !== 'terminal',
    };
    actionSummary = nextState.viewMode === 'terminal'
      ? 'Dispatched Ctrl+A to integrated terminal'
      : 'Selected all editor text';
  } else if (effectiveCtrl && keyLower === 'c') {
    if (nextState.viewMode === 'terminal') {
      nextState = {
        ...nextState,
        profiles: nextState.profiles.map((profile) =>
          profile.id === active.id
            ? { ...profile, terminalLines: [...profile.terminalLines, '^C'], terminalInput: '' }
            : profile
        ),
      };
      actionSummary = 'Sent SIGINT to integrated terminal';
    } else if (nextState.selectionAll) {
      nextState = { ...nextState, androidClipboard: active.editorContent };
      actionSummary = `Copied ${active.activeFile} selection to Android clipboard`;
    } else {
      actionSummary = 'Dispatched Ctrl+C to editor';
    }
  } else if (effectiveCtrl && keyLower === 'x') {
    if (nextState.viewMode === 'terminal') {
      actionSummary = 'Dispatched Ctrl+X to integrated terminal';
    } else if (nextState.selectionAll) {
      nextState = {
        ...updateActiveEditor(nextState, ''),
        androidClipboard: active.editorContent,
      };
      actionSummary = `Cut ${active.activeFile} selection to Android clipboard`;
    } else {
      actionSummary = 'Dispatched Ctrl+X to editor';
    }
  } else if (effectiveCtrl && keyLower === 'v') {
    return pasteClipboardIntoActive(nextState);
  } else if (effectiveCtrl && keyLower === 'z' && nextState.viewMode !== 'terminal') {
    nextState = undoActiveEditor(nextState);
    actionSummary = 'Undo in active editor';
  } else if (effectiveCtrl && keyLower === 'y' && nextState.viewMode !== 'terminal') {
    nextState = redoActiveEditor(nextState);
    actionSummary = 'Redo in active editor';
  } else if (effectiveCtrl && keyLower === 's') {
    actionSummary = 'Dispatched Ctrl+S · Save';
  } else if (effectiveCtrl && keyLower === 'f') {
    actionSummary = 'Dispatched Ctrl+F · Find';
  } else if (effectiveCtrl && input.key === '/') {
    if (nextState.viewMode === 'terminal') {
      actionSummary = 'Dispatched Ctrl+/ to integrated terminal';
    } else {
      const uncomment = active.editorContent.split('\n').every((line) => line.startsWith('// '));
      const updated = active.editorContent
        .split('\n')
        .map((line) => uncomment ? line.slice(3) : `// ${line}`)
        .join('\n');
      nextState = updateActiveEditor(nextState, updated);
      actionSummary = 'Toggled line comment in active editor';
    }
  } else if (input.key === 'Escape') {
    nextState = {
      ...nextState,
      commandPaletteOpen: false,
      copilotInlineOpen: false,
      copilotChatOpen: false,
    };
    actionSummary = 'Dispatched Escape · Cleared overlays';
  } else if (nextState.viewMode === 'terminal' && input.key === 'Backspace') {
    nextState = updateTerminalInput(nextState, active.terminalInput.slice(0, -1));
    actionSummary = 'Deleted previous terminal character';
  } else if (nextState.viewMode === 'terminal' && input.key === 'Enter') {
    nextState = submitTerminalInput(nextState);
    actionSummary = 'Submitted terminal command';
  } else if (
    nextState.viewMode === 'terminal' &&
    input.key.length === 1 &&
    !effectiveCtrl &&
    !effectiveAlt
  ) {
    nextState = updateTerminalInput(nextState, `${active.terminalInput}${input.key}`);
    actionSummary = `Typed "${input.key}" in integrated terminal`;
  } else if (input.key === 'Backspace' && nextState.viewMode !== 'terminal') {
    const updated = nextState.selectionAll ? '' : active.editorContent.slice(0, -1);
    nextState = updateActiveEditor(nextState, updated);
    actionSummary = 'Deleted previous editor character';
  } else if (input.key === 'Enter' && nextState.viewMode !== 'terminal') {
    const base = nextState.selectionAll ? '' : active.editorContent;
    nextState = updateActiveEditor(nextState, `${base}\n`);
    actionSummary = 'Inserted line break';
  } else if (input.key === 'Tab') {
    const base = nextState.selectionAll ? '' : active.editorContent;
    nextState = updateActiveEditor(nextState, `${base}  `);
    actionSummary = 'Inserted Tab indentation (2 spaces)';
  } else if (input.key.startsWith('Arrow')) {
    actionSummary = `Moved cursor ${input.key.replace('Arrow', '')}`;
  } else if (input.key.length === 1 && !effectiveCtrl && !effectiveAlt) {
    const base = nextState.selectionAll ? '' : active.editorContent;
    nextState = updateActiveEditor(nextState, `${base}${input.key}`);
    actionSummary = `Inserted symbol "${input.key}" into ${active.activeFile}`;
  } else {
    const combo = [
      effectiveCtrl ? 'Ctrl' : '',
      effectiveAlt ? 'Alt' : '',
      effectiveShift ? 'Shift' : '',
      input.key,
    ]
      .filter(Boolean)
      .join('+');
    actionSummary = `Dispatched ${combo}`;
  }

  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: input.key,
    code: input.code,
    keyCode: input.keyCode,
    ctrlKey: effectiveCtrl,
    altKey: effectiveAlt,
    shiftKey: effectiveShift,
    actionSummary,
  };

  return {
    ...nextState,
    eventLog: [eventEntry, ...nextState.eventLog].slice(0, 12),
  };
}

export function pasteClipboardIntoActive(state: SimulatorState): SimulatorState {
  const readyState: SimulatorState = {
    ...state,
    ctrlState: state.ctrlState === 'armed' ? 'off' : state.ctrlState,
    altState: state.altState === 'armed' ? 'off' : state.altState,
    shiftState: state.shiftState === 'armed' ? 'off' : state.shiftState,
  };
  if (!readyState.androidClipboard) return readyState;
  const active = getActiveProfile(readyState);
  const updated =
    readyState.viewMode === 'terminal'
      ? updateTerminalInput(readyState, `${active.terminalInput}${readyState.androidClipboard}`)
      : updateActiveEditor(
          readyState,
          readyState.selectionAll
            ? readyState.androidClipboard
            : active.editorContent
              ? `${active.editorContent}\n${readyState.androidClipboard}`
              : readyState.androidClipboard
        );

  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_paste`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: 'CLIPBOARD_PASTE',
    code: 'BridgePaste',
    keyCode: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    actionSummary: `Pasted "${readyState.androidClipboard.slice(0, 28)}" via Clipboard Bridge`,
  };

  return {
    ...updated,
    eventLog: [eventEntry, ...updated.eventLog].slice(0, 12),
  };
}

function updateActiveEditor(
  state: SimulatorState,
  newContent: string
): SimulatorState {
  return {
    ...state,
    selectionAll: false,
    profiles: state.profiles.map((p) =>
      p.id === state.activeProfileId
        ? {
            ...p,
            editorContent: newContent,
            files: { ...p.files, [p.activeFile]: newContent },
            editorUndoStack: [...p.editorUndoStack, p.editorContent].slice(-100),
            editorRedoStack: [],
          }
        : p
    ),
  };
}

function updateTerminalInput(state: SimulatorState, terminalInput: string): SimulatorState {
  const active = getActiveProfile(state);
  return {
    ...state,
    profiles: state.profiles.map((profile) =>
      profile.id === active.id ? { ...profile, terminalInput } : profile
    ),
  };
}

function submitTerminalInput(state: SimulatorState): SimulatorState {
  const active = getActiveProfile(state);
  const command = active.terminalInput.trim();
  return {
    ...state,
    profiles: state.profiles.map((profile) =>
      profile.id === active.id
        ? {
            ...profile,
            terminalInput: '',
            terminalLines: [...profile.terminalLines, `$ ${command}`],
          }
        : profile
    ),
  };
}

function undoActiveEditor(state: SimulatorState): SimulatorState {
  const profile = getActiveProfile(state);
  if (profile.editorUndoStack.length === 0) return state;
  const content = profile.editorUndoStack[profile.editorUndoStack.length - 1];
  return {
    ...state,
    selectionAll: false,
    profiles: state.profiles.map((item) =>
      item.id === profile.id
        ? {
            ...item,
            editorContent: content,
            files: { ...item.files, [item.activeFile]: content },
            editorUndoStack: item.editorUndoStack.slice(0, -1),
            editorRedoStack: [...item.editorRedoStack, item.editorContent].slice(-100),
          }
        : item
    ),
  };
}

function redoActiveEditor(state: SimulatorState): SimulatorState {
  const profile = getActiveProfile(state);
  if (profile.editorRedoStack.length === 0) return state;
  const content = profile.editorRedoStack[profile.editorRedoStack.length - 1];
  return {
    ...state,
    selectionAll: false,
    profiles: state.profiles.map((item) =>
      item.id === profile.id
        ? {
            ...item,
            editorContent: content,
            files: { ...item.files, [item.activeFile]: content },
            editorUndoStack: [...item.editorUndoStack, item.editorContent].slice(-100),
            editorRedoStack: item.editorRedoStack.slice(0, -1),
          }
        : item
    ),
  };
}

function appendTerminalLine(state: SimulatorState, line: string): SimulatorState {
  const active = getActiveProfile(state);
  return {
    ...state,
    profiles: state.profiles.map((profile) =>
      profile.id === active.id
        ? { ...profile, terminalLines: [...profile.terminalLines, line] }
        : profile
    ),
  };
}

export function isNewerSemVer(remoteTag: string, currentVersion: string): boolean {
  const parse = (raw: string) =>
    raw
      .trim()
      .replace(/^[vV]/, '')
      .split('-')[0]
      .split('.')
      .map((part) => {
        const digits = part.replace(/\D/g, '');
        return digits ? parseInt(digits, 10) : 0;
      });

  const remote = parse(remoteTag);
  const current = parse(currentVersion);
  const maxLen = Math.max(remote.length, current.length);
  for (let i = 0; i < maxLen; i++) {
    const r = remote[i] ?? 0;
    const c = current[i] ?? 0;
    if (r !== c) return r > c;
  }
  return false;
}
