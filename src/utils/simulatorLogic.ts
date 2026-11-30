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
  commandPaletteOpen: boolean;
  copilotInlineOpen: boolean;
  copilotChatOpen: boolean;
  terminalOpen: boolean;
  softKeyboardOpen: boolean;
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
    commandPaletteOpen: false,
    copilotInlineOpen: false,
    copilotChatOpen: false,
    terminalOpen: true,
    softKeyboardOpen: true,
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
  const effectiveShift = Boolean(input.shiftKey);

  let nextState: SimulatorState = {
    ...state,
    ctrlState: state.ctrlState === 'armed' ? 'off' : state.ctrlState,
    altState: state.altState === 'armed' ? 'off' : state.altState,
  };

  let actionSummary = `Key ${input.key}`;
  const active = getActiveProfile(nextState);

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
  } else if (input.key === 'Escape') {
    nextState = {
      ...nextState,
      commandPaletteOpen: false,
      copilotInlineOpen: false,
      copilotChatOpen: false,
    };
    actionSummary = 'Dispatched Escape · Cleared overlays';
  } else if (input.key === 'Tab') {
    nextState = updateActiveEditor(nextState, `${active.editorContent}  `);
    actionSummary = 'Inserted Tab indentation (2 spaces)';
  } else if (input.key.startsWith('Arrow')) {
    actionSummary = `Moved cursor ${input.key.replace('Arrow', '')}`;
  } else if (input.key.length === 1 && !effectiveCtrl && !effectiveAlt) {
    nextState = updateActiveEditor(nextState, `${active.editorContent}${input.key}`);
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
  if (!state.androidClipboard) return state;
  const active = getActiveProfile(state);
  const updated =
    state.viewMode === 'terminal'
      ? {
          ...state,
          profiles: state.profiles.map((p) =>
            p.id === active.id
              ? {
                  ...p,
                  terminalLines: [
                    ...p.terminalLines,
                    `$ ${state.androidClipboard}`,
                    'Clipboard Bridge pasted into xterm-helper-textarea',
                  ],
                }
              : p
          ),
        }
      : updateActiveEditor(state, `${active.editorContent}\n${state.androidClipboard}`);

  const eventEntry: DispatchedKeyEvent = {
    id: `evt_${Date.now()}_paste`,
    timestamp: new Date().toISOString().slice(11, 19),
    key: 'CLIPBOARD_PASTE',
    code: 'BridgePaste',
    keyCode: 0,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    actionSummary: `Pasted "${state.androidClipboard.slice(0, 28)}" via Clipboard Bridge`,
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
    profiles: state.profiles.map((p) =>
      p.id === state.activeProfileId ? { ...p, editorContent: newContent } : p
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
