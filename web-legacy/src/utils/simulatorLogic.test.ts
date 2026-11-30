import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSimulatedProfile,
  createInitialSimulatorState,
  cycleModifier,
  cycleViewMode,
  deleteSimulatedProfile,
  dispatchToolbarKey,
  getActiveProfile,
  isNewerSemVer,
  normalizeRepoSlug,
  openProfileFile,
  openQuickRepo,
  openWorkspaceTab,
  pasteClipboardIntoActive,
  PHONE_GOOGLE_ACCOUNTS,
  renameSimulatedProfile,
  selectPhoneGoogleAccount,
  setUiScale,
  SimulatorState,
} from './simulatorLogic';

test('Multi-ID container isolation keeps profiles independent on add, switch, rename, and delete', () => {
  let state = createInitialSimulatorState();
  assert.equal(state.profiles.length, 3);

  state = addSimulatedProfile(state, 'ID 4 · Staging');
  assert.equal(state.profiles.length, 4);
  assert.equal(getActiveProfile(state).name, 'ID 4 · Staging');

  const addedId = state.activeProfileId;
  state = renameSimulatedProfile(state, addedId, 'ID 4 · Prod');
  assert.equal(getActiveProfile(state).name, 'ID 4 · Prod');

  state = deleteSimulatedProfile(state, addedId);
  assert.equal(state.profiles.length, 3);
  assert.equal(state.activeProfileId, 'profile_1');
});

test('Phone Google ID Picker creates isolated container and autofills GitHub login email', () => {
  let state = createInitialSimulatorState();
  const chosen = PHONE_GOOGLE_ACCOUNTS[0];

  state = selectPhoneGoogleAccount(state, chosen);
  assert.equal(state.profiles.length, 4);
  const active = getActiveProfile(state);
  assert.equal(active.linkedGoogleEmail, chosen.email);
  assert.equal(state.authOverlay, 'github-login');
  assert.equal(state.loginEmailInput, chosen.email);
  assert.equal(state.autofillBannerVisible, true);

  // Selecting the same Google ID again reuses its existing isolated container
  const reused = selectPhoneGoogleAccount(state, chosen);
  assert.equal(reused.profiles.length, 4);
  assert.equal(getActiveProfile(reused).id, active.id);
});

test('Repo & Codespace Picker normalizes slugs, preserves contextId, and clamps UI scale', () => {
  assert.equal(normalizeRepoSlug('https://github.com/facebook/react.git'), 'facebook/react');
  assert.equal(normalizeRepoSlug('vercel/next.js'), 'vercel/next.js');
  assert.equal(normalizeRepoSlug('invalid-slug'), null);

  let state = createInitialSimulatorState();
  const originalContext = getActiveProfile(state).contextId;

  state = openWorkspaceTab(state, 'repositories');
  assert.equal(state.activeWorkspacePage, 'repositories');
  assert.equal(getActiveProfile(state).codespaceUrl, 'github.com/?tab=repositories');
  assert.equal(getActiveProfile(state).contextId, originalContext);

  state = openQuickRepo(state, 'vercel/next.js', 'github-dev');
  assert.equal(state.activeWorkspacePage, 'vscode');
  assert.equal(getActiveProfile(state).codespaceUrl, 'github.dev/vercel/next.js');
  assert.equal(state.recentRepos[0], 'vercel/next.js');
  assert.equal(getActiveProfile(state).contextId, originalContext);

  state = setUiScale(state, 50);
  assert.equal(state.uiScalePercent, 65);
  state = setUiScale(state, 140);
  assert.equal(state.uiScalePercent, 100);
});

test('Native Coding Toolbar sticky modifiers and VS Code layout shortcuts dispatch accurately', () => {
  let state = createInitialSimulatorState();
  assert.equal(cycleModifier('off'), 'armed');
  assert.equal(cycleModifier('armed'), 'locked');
  assert.equal(cycleModifier('locked'), 'off');

  // Explorer shortcut (Ctrl+Shift+E)
  const initialExplorer = state.explorerOpen;
  state = dispatchToolbarKey(state, {
    key: 'E',
    code: 'KeyE',
    keyCode: 69,
    ctrlKey: true,
    shiftKey: true,
  });
  assert.equal(state.explorerOpen, !initialExplorer);

  // Split Editor shortcut (Ctrl+\)
  const initialSplit = state.splitPaneOpen;
  state = dispatchToolbarKey(state, {
    key: '\\',
    code: 'Backslash',
    keyCode: 220,
    ctrlKey: true,
  });
  assert.equal(state.splitPaneOpen, !initialSplit);

  // Toggle Sidebar shortcut (Ctrl+B)
  const beforeSidebar = state.explorerOpen;
  state = dispatchToolbarKey(state, {
    key: 'b',
    code: 'KeyB',
    keyCode: 66,
    ctrlKey: true,
  });
  assert.equal(state.explorerOpen, !beforeSidebar);

  // Command Palette shortcut (Ctrl+Shift+P)
  state = dispatchToolbarKey(state, {
    key: 'P',
    code: 'KeyP',
    keyCode: 80,
    ctrlKey: true,
    shiftKey: true,
  });
  assert.equal(state.commandPaletteOpen, true);
  assert.equal(state.eventLog[0].ctrlKey, true);
  assert.equal(state.eventLog[0].shiftKey, true);

  // Copilot Inline shortcut (Ctrl+I)
  state = dispatchToolbarKey(state, {
    key: 'i',
    code: 'KeyI',
    keyCode: 73,
    ctrlKey: true,
  });
  assert.equal(state.copilotInlineOpen, true);
  assert.equal(state.commandPaletteOpen, false);

  // Symbol insertion into active editor
  const beforeLen = getActiveProfile(state).editorContent.length;
  state = dispatchToolbarKey(state, {
    key: '{',
    code: 'BracketLeft',
    keyCode: 219,
  });
  assert.equal(getActiveProfile(state).editorContent.length, beforeLen + 1);
  assert.ok(getActiveProfile(state).editorContent.endsWith('{'));
});

test('Shift modifier is one-shot when armed and persists when locked', () => {
  let state: SimulatorState = { ...createInitialSimulatorState(), shiftState: 'armed' };
  state = dispatchToolbarKey(state, {
    key: 'A',
    code: 'KeyA',
    keyCode: 65,
  });
  assert.equal(state.eventLog[0].shiftKey, true);
  assert.equal(state.shiftState, 'off');

  state = { ...state, shiftState: 'locked' };
  state = dispatchToolbarKey(state, {
    key: 'B',
    code: 'KeyB',
    keyCode: 66,
  });
  assert.equal(state.eventLog[0].shiftKey, true);
  assert.equal(state.shiftState, 'locked');
});

test('Editor shortcuts synchronize clipboard and support cut, undo, redo, and paste', () => {
  let state = createInitialSimulatorState();
  const original = getActiveProfile(state).editorContent;
  const shortcut = (key: string) => {
    state = dispatchToolbarKey(state, {
      key,
      code: `Key${key.toUpperCase()}`,
      keyCode: key.toUpperCase().charCodeAt(0),
      ctrlKey: true,
    });
  };

  shortcut('a');
  shortcut('c');
  assert.equal(state.androidClipboard, original);

  shortcut('x');
  assert.equal(getActiveProfile(state).editorContent, '');
  shortcut('z');
  assert.equal(getActiveProfile(state).editorContent, original);
  shortcut('y');
  assert.equal(getActiveProfile(state).editorContent, '');
  shortcut('v');
  assert.equal(getActiveProfile(state).editorContent, original);
});

test('Ctrl+C sends SIGINT to the integrated terminal context', () => {
  let state: SimulatorState = {
    ...createInitialSimulatorState(),
    viewMode: 'terminal',
  };
  state = dispatchToolbarKey(state, {
    key: 'c',
    code: 'KeyC',
    keyCode: 67,
    ctrlKey: true,
  });
  assert.equal(getActiveProfile(state).terminalLines.slice(-1)[0], '^C');
  assert.match(state.eventLog[0].actionSummary, /SIGINT/);
});

test('Clipboard Bridge pastes Android clipboard into active buffer and View Modes cycle cleanly', () => {
  let state = createInitialSimulatorState();
  state = pasteClipboardIntoActive(state);
  assert.ok(getActiveProfile(state).editorContent.includes(state.androidClipboard));

  assert.equal(cycleViewMode('code'), 'terminal');
  assert.equal(cycleViewMode('terminal'), 'fullscreen');
  assert.equal(cycleViewMode('fullscreen'), 'code');
});

test('Workspace preview opens distinct file content and keeps edits with the selected file', () => {
  let state = createInitialSimulatorState();
  state = openProfileFile(state, 'README.md');
  assert.match(getActiveProfile(state).editorContent, /^# CodeGecko/);
  assert.equal(getActiveProfile(state).activeFile, 'README.md');

  state = openProfileFile(state, 'package.json');
  assert.match(getActiveProfile(state).editorContent, /"name": "codegecko-workspace"/);
  assert.doesNotMatch(getActiveProfile(state).editorContent, /GeckoSessionSettings/);

  state = dispatchToolbarKey(state, { key: '!', code: 'Digit1', keyCode: 49 });
  assert.ok(getActiveProfile(state).files['package.json'].endsWith('!'));
  state = openProfileFile(state, 'README.md');
  assert.match(getActiveProfile(state).editorContent, /^# CodeGecko/);

  state = openProfileFile(state, 'src/WorkspaceView.kt');
  assert.match(getActiveProfile(state).editorContent, /class WorkspaceView \{/);
});

test('Coding keyboard edits terminal input with Backspace, Paste, and Enter', () => {
  let state: SimulatorState = {
    ...createInitialSimulatorState(),
    viewMode: 'terminal',
    androidClipboard: 'npm test',
  };
  state = dispatchToolbarKey(state, { key: 'x', code: 'KeyX', keyCode: 88 });
  assert.equal(getActiveProfile(state).terminalInput, 'x');
  state = dispatchToolbarKey(state, { key: 'Backspace', code: 'Backspace', keyCode: 8 });
  assert.equal(getActiveProfile(state).terminalInput, '');
  state = dispatchToolbarKey(state, { key: 'v', code: 'KeyV', keyCode: 86, ctrlKey: true });
  assert.equal(getActiveProfile(state).terminalInput, 'npm test');
  state = dispatchToolbarKey(state, { key: 'Enter', code: 'Enter', keyCode: 13 });
  assert.equal(getActiveProfile(state).terminalInput, '');
  assert.equal(getActiveProfile(state).terminalLines.at(-1), '$ npm test');
});

test('SemVer comparison matches Kotlin UpdateManager behavior', () => {
  assert.equal(isNewerSemVer('v1.2.0', '1.0.0'), true);
  assert.equal(isNewerSemVer('v1.0.1', '1.0.0-debug'), true);
  assert.equal(isNewerSemVer('v1.0.0', '1.0.0'), false);
  assert.equal(isNewerSemVer('v0.9.9', '1.0.0'), false);
});
