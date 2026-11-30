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
  editorUndoStack: string[];
  editorRedoStack: string[];
  terminalLines: string[];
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
          '    .build()',
          '',
          '// Ready for mobile Codespaces input',
        ].join('\n'),
        editorUndoStack: [],
        editorRedoStack: [],
        terminalLines: [
          'dev@codespaces:~/codegecko$ ./gradlew assembleDebug',
          'BUILD SUCCESSFUL in 4s · 38 actionable tasks',
        ],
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
        editorUndoStack: [],
        editorRedoStack: [],
        terminalLines: [
          'corp@codespaces:~/payments-api$ npm test',
          'PASS src/ledger.spec.ts (42 tests)',
        ],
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
        editorUndoStack: [],
        editorRedoStack: [],
        terminalLines: [
          'oss@codespaces:~/wasm-crc$ cargo test',
          'test result: ok. 18 passed; 0 failed',
        ],
        cookieHash: 'gh_sess_7a1c55e2',
      },
    ],
    activeProfileId: 'profile_1',
    viewMode: 'code',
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
    editorUndoStack: [],
    editorRedoStack: [],
    terminalLines: [`${slug}@codespaces:~$ gh auth status`, `Logged in to github.com as ${slug}`],
    cookieHash: `gh_sess_${uid.slice(-6)}`,
  };
  return {
    ...state,
    profiles: [...state.profiles, created],
    activeProfileId: created.id,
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

  if (effectiveCtrl && effectiveShift && input.key.toUpperCase() === 'P') {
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
      nextState = appendTerminalLine(nextState, '^C');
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
      ? {
          ...readyState,
          profiles: readyState.profiles.map((p) =>
            p.id === active.id
              ? {
                  ...p,
                  terminalLines: [
                    ...p.terminalLines,
                    `$ ${readyState.androidClipboard}`,
                    'Clipboard Bridge pasted into xterm-helper-textarea',
                  ],
                }
              : p
          ),
        }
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
            editorUndoStack: [...p.editorUndoStack, p.editorContent].slice(-100),
            editorRedoStack: [],
          }
        : p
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
