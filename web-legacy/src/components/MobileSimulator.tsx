import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Columns2,
  ChevronDown,
  Download,
  FileCode2,
  Fingerprint,
  FolderOpen,
  GitBranch,
  Keyboard,
  KeyRound,
  Maximize2,
  Menu,
  Minus,
  Minimize2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { CopilotAgentPanel } from './CopilotAgentPanel';
import { WorkspaceSplitter } from './WorkspaceSplitter';
import {
  addSimulatedProfile,
  createInitialSimulatorState,
  cycleViewMode,
  deleteSimulatedProfile,
  dispatchToolbarKey,
  getActiveProfile,
  normalizeRepoSlug,
  openProfileFile,
  openQuickRepo,
  openWorkspaceTab,
  pasteClipboardIntoActive,
  PHONE_GOOGLE_ACCOUNTS,
  PhoneGoogleAccount,
  renameSimulatedProfile,
  selectPhoneGoogleAccount,
  setUiScale as setSimulatorUiScale,
  SimulatorState,
} from '../utils/simulatorLogic';
import { ProjectConfig } from '../project/types';

interface MobileSimulatorProps {
  config: ProjectConfig;
}

interface WorkspaceLayout {
  explorerWidth: number;
  agentWidth: number;
  terminalHeight: number;
  editorSplitPercent: number;
  editorRowSplitPercent: number;
  partition: 'single' | 'right' | 'down' | 'grid';
  explorerOpen: boolean;
  maximized: 'editor' | 'explorer' | 'terminal' | 'agent' | null;
  maximizedPane: number | null;
  openTabs: string[];
  paneFiles: string[];
}

const DEFAULT_WORKSPACE_LAYOUT: WorkspaceLayout = {
  explorerWidth: 22,
  agentWidth: 48,
  terminalHeight: 28,
  editorSplitPercent: 50,
  editorRowSplitPercent: 50,
  partition: 'single',
  explorerOpen: true,
  maximized: null,
  maximizedPane: null,
  openTabs: [],
  paneFiles: [],
};

const WORKSPACE_LAYOUT_STORAGE_KEY = 'codegecko-workspace-layouts-v1';

function loadWorkspaceLayouts(): Record<string, WorkspaceLayout> {
  if (typeof window === 'undefined') return {};
  try {
    const stored = window.localStorage.getItem(WORKSPACE_LAYOUT_STORAGE_KEY);
    if (!stored) return {};
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([contextId, value]) => {
        if (!value || typeof value !== 'object') return [];
        const layout = value as Partial<WorkspaceLayout>;
        return [[contextId, {
          ...DEFAULT_WORKSPACE_LAYOUT,
          ...layout,
          explorerWidth: Math.max(12, Math.min(50, Number(layout.explorerWidth) || DEFAULT_WORKSPACE_LAYOUT.explorerWidth)),
          agentWidth: Math.max(28, Math.min(65, Number(layout.agentWidth) || DEFAULT_WORKSPACE_LAYOUT.agentWidth)),
          terminalHeight: Math.max(16, Math.min(65, Number(layout.terminalHeight) || DEFAULT_WORKSPACE_LAYOUT.terminalHeight)),
        }]];
      })
    );
  } catch (error) {
    console.warn('Unable to restore workspace layouts from local storage.', error);
    return {};
  }
}

const GUEST_FILES = [
  'README.md',
  'package.json',
  'app/src/main/AndroidManifest.xml',
  'GeckoManager.kt',
  'src/ledger.spec.ts',
  'Cargo.toml',
];

export function MobileSimulator({ config }: MobileSimulatorProps) {
  const [sim, setSim] = useState<SimulatorState>(() => createInitialSimulatorState());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickRepoInput, setQuickRepoInput] = useState('');
  const [quickRepoError, setQuickRepoError] = useState('');
  const [newProfileName, setNewProfileName] = useState('');
  const [profileFormError, setProfileFormError] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [updateModal, setUpdateModal] = useState<'closed' | 'available' | 'downloading' | 'ready'>('closed');
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [keyboardMode, setKeyboardMode] = useState<'code' | 'system'>('code');
  const [keyboardCollapsed, setKeyboardCollapsed] = useState(false);
  const [symbolLayer, setSymbolLayer] = useState(0);
  const [workspaceLayouts, setWorkspaceLayouts] = useState<Record<string, WorkspaceLayout>>(loadWorkspaceLayouts);
  const [drawerSections, setDrawerSections] = useState({ repos: false, scale: false, containers: true });
  const [repoInput, setRepoInput] = useState('');
  const [activePane, setActivePane] = useState(0);
  const modifierTapTimes = useRef<Record<string, number>>({});

  const activeProfile = getActiveProfile(sim);
  const workspaceLayout = workspaceLayouts[activeProfile.contextId] ?? DEFAULT_WORKSPACE_LAYOUT;
  const updateWorkspaceLayout = (patch: Partial<WorkspaceLayout>) => {
    setWorkspaceLayouts((current) => ({
      ...current,
      [activeProfile.contextId]: { ...workspaceLayout, ...patch },
    }));
  };
  const openFile = (fileName: string, paneIndex = activePane) => {
    setSim((prev) => openProfileFile(prev, fileName));
    setActivePane(paneIndex);
    const currentTabs = workspaceLayout.openTabs.length
      ? workspaceLayout.openTabs
      : [activeProfile.activeFile, 'README.md', 'package.json'];
    updateWorkspaceLayout({
      openTabs: currentTabs.includes(fileName) ? currentTabs : [...currentTabs, fileName],
      paneFiles: Array.from({ length: Math.max(2, workspaceLayout.paneFiles.length) }, (_, index) =>
        index === paneIndex ? fileName : workspaceLayout.paneFiles[index] ?? (index === 0 ? activeProfile.activeFile : 'README.md')
      ),
    });
  };
  const closeFile = (fileName: string) => {
    const currentTabs = workspaceLayout.openTabs.length
      ? workspaceLayout.openTabs
      : [activeProfile.activeFile, 'README.md', 'package.json'];
    const remaining = currentTabs.filter((tab) => tab !== fileName);
    const fallback = remaining[0] ?? 'README.md';
    const paneFiles = workspaceLayout.paneFiles.map((file) => file === fileName ? fallback : file);
    updateWorkspaceLayout({ openTabs: remaining.length ? remaining : [fallback], paneFiles });
    if (activeProfile.activeFile === fileName) {
      setSim((prev) => openProfileFile(prev, fallback));
    }
  };
  const openTabs = workspaceLayout.openTabs.length
    ? workspaceLayout.openTabs
    : [activeProfile.activeFile, 'README.md', 'package.json'];
  const paneFiles = workspaceLayout.paneFiles.length
    ? workspaceLayout.paneFiles
    : [activeProfile.activeFile, 'README.md'];

  useEffect(() => {
    try {
      window.localStorage.setItem(WORKSPACE_LAYOUT_STORAGE_KEY, JSON.stringify(workspaceLayouts));
    } catch (error) {
      console.warn('Unable to persist workspace layouts to local storage.', error);
    }
  }, [workspaceLayouts]);

  const toggleModifier = (name: string, state: SimulatorState['ctrlState']) => {
    const now = Date.now();
    const previousTap = modifierTapTimes.current[name] ?? 0;
    modifierTapTimes.current[name] = now;
    const nextState =
      state === 'locked'
        ? 'off'
        : state === 'armed' && now - previousTap <= 350
          ? 'locked'
          : 'armed';
    if (name === 'ctrl') {
      setSim((prev) => ({ ...prev, ctrlState: nextState }));
    } else if (name === 'alt') {
      setSim((prev) => ({ ...prev, altState: nextState }));
    } else {
      setSim((prev) => ({ ...prev, shiftState: nextState }));
    }
  };

  const dispatchKey = (
    key: string,
    code: string,
    keyCode: number,
    modifiers: { ctrlKey?: boolean; altKey?: boolean; shiftKey?: boolean } = {}
  ) => {
    if (sim.guestMode) return;
    if (
      sim.copilotChatOpen &&
      (key === 'Escape' || (modifiers.ctrlKey && modifiers.altKey && key.toLowerCase() === 'i'))
    ) {
      updateWorkspaceLayout({ maximized: null });
    }
    setSim((prev) => dispatchToolbarKey(prev, { key, code, keyCode, ...modifiers }));
  };

  const toggleCopilotPanel = () => {
    setSim((prev) => ({ ...prev, copilotChatOpen: !prev.copilotChatOpen, copilotInlineOpen: false }));
    setKeyboardMode('system');
    setKeyboardCollapsed(false);
  };

  const dispatchCharacter = (key: string, code: string, keyCode: number, shifted = false) => {
    if (sim.guestMode) return;
    if (sim.ctrlState !== 'off' && key.toLowerCase() === 'i') {
      setKeyboardMode('system');
    }
    setSim((prev) => {
      const withShift = shifted || prev.shiftState !== 'off';
      const eventKey = withShift && /^[a-z]$/.test(key) ? key.toUpperCase() : key;
      return dispatchToolbarKey(prev, {
        key: eventKey,
        code,
        keyCode,
        shiftKey: withShift,
      });
    });
  };

  const handleToolbarAction = (action: string) => {
    const shortcuts: Record<string, { key: string; code: string; keyCode: number; ctrlKey?: boolean; shiftKey?: boolean }> = {
      'layout-split-right': { key: '\\', code: 'Backslash', keyCode: 220, ctrlKey: true },
      'layout-sidebar': { key: 'b', code: 'KeyB', keyCode: 66, ctrlKey: true },
      'layout-focus-1': { key: '1', code: 'Digit1', keyCode: 49, ctrlKey: true },
      'layout-focus-2': { key: '2', code: 'Digit2', keyCode: 50, ctrlKey: true },
      'layout-focus-3': { key: '3', code: 'Digit3', keyCode: 51, ctrlKey: true },
      'layout-close': { key: 'w', code: 'KeyW', keyCode: 87, ctrlKey: true },
      'terminal-toggle': { key: '`', code: 'Backquote', keyCode: 192, ctrlKey: true },
      'terminal-new': { key: '`', code: 'Backquote', keyCode: 192, ctrlKey: true, shiftKey: true },
      'terminal-split': { key: '5', code: 'Digit5', keyCode: 53, ctrlKey: true, shiftKey: true },
      'terminal-next': { key: 'PageDown', code: 'PageDown', keyCode: 34, ctrlKey: true },
      'terminal-previous': { key: 'PageUp', code: 'PageUp', keyCode: 33, ctrlKey: true },
    };

    if (action === 'layout-single') {
      updateWorkspaceLayout({ partition: 'single', maximized: null, maximizedPane: null });
      return;
    }
    if (action === 'layout-split-right') updateWorkspaceLayout({ partition: 'right', maximized: null, maximizedPane: null });
    if (action === 'layout-split-down') updateWorkspaceLayout({ partition: 'down', maximized: null, maximizedPane: null });
    if (action === 'layout-grid') updateWorkspaceLayout({ partition: 'grid', maximized: null, maximizedPane: null });
    if (action === 'layout-sidebar') {
      updateWorkspaceLayout({ explorerOpen: !workspaceLayout.explorerOpen });
    }
    if (action === 'layout-close') updateWorkspaceLayout({ partition: 'single', maximized: null, maximizedPane: null });
    if (action === 'terminal-toggle') {
      setSim((prev) => ({ ...prev, terminalOpen: !prev.terminalOpen }));
    }
    if (action === 'terminal-maximize') {
      updateWorkspaceLayout({
        maximized: workspaceLayout.maximized === 'terminal' ? null : 'terminal',
      });
    }

    if (action === 'layout-split-down') {
      setSim((prev) =>
        dispatchToolbarKey(
          dispatchToolbarKey(prev, { key: 'k', code: 'KeyK', keyCode: 75, ctrlKey: true }),
          { key: '\\', code: 'Backslash', keyCode: 220, ctrlKey: true }
        )
      );
      return;
    }

    if (action === 'layout-single' || action === 'layout-grid' || action === 'terminal-maximize') {
      const shortcut = shortcuts[action];
      if (shortcut) setSim((prev) => dispatchToolbarKey(prev, shortcut));
      return;
    }

    if (action === 'terminal-profile') {
      setSim((prev) =>
        dispatchToolbarKey(prev, { key: 'P', code: 'KeyP', keyCode: 80, ctrlKey: true, shiftKey: true })
      );
      return;
    }

    const shortcut = shortcuts[action];
    if (shortcut) {
      setSim((prev) => dispatchToolbarKey(prev, shortcut));
    }
  };

  useEffect(() => {
    if (updateModal !== 'downloading') return;
    if (downloadPercent >= 100) {
      setUpdateModal('ready');
      return;
    }
    const timer = window.setTimeout(() => {
      setDownloadPercent((prev) => Math.min(100, prev + 20));
    }, 180);
    return () => window.clearTimeout(timer);
  }, [updateModal, downloadPercent]);

  const handleAddProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) {
      setProfileFormError('Enter a profile label (e.g. ID 4 · Staging).');
      return;
    }
    setProfileFormError('');
    setSim((prev) => addSimulatedProfile(prev, newProfileName));
    setNewProfileName('');
    setDrawerOpen(false);
  };

  const handleQuickOpenRepo = (mode: 'github-dev' | 'codespace') => {
    const normalized = normalizeRepoSlug(quickRepoInput);
    if (!normalized) {
      setQuickRepoError('Use owner/repo (e.g. vercel/next.js)');
      return;
    }
    setQuickRepoError('');
    setQuickRepoInput('');
    setSim((prev) => openQuickRepo(prev, normalized, mode));
    setDrawerOpen(false);
  };

  const handleSaveRename = (profileId: string) => {
    if (!renameDraft.trim()) return;
    setSim((prev) => renameSimulatedProfile(prev, profileId, renameDraft));
    setRenamingId(null);
    setRenameDraft('');
  };

  const handleStartUpdateDownload = () => {
    setDownloadPercent(0);
    setUpdateModal('downloading');
  };

  const appendAuthEvent = (key: string, code: string, actionSummary: string) => {
    setSim((prev) => ({
      ...prev,
      eventLog: [
        {
          id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: new Date().toISOString().slice(11, 19),
          key,
          code,
          keyCode: 0,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          actionSummary,
        },
        ...prev.eventLog,
      ].slice(0, 12),
    }));
  };

  const handleSelectGoogleAccount = (account: PhoneGoogleAccount) => {
    setGooglePickerOpen(false);
    setDrawerOpen(false);
    setPasswordInput('');
    setSim((prev) => selectPhoneGoogleAccount(prev, account));
  };

  const handleAutofillCredentials = () => {
    setPasswordInput('ghp_••••••••••••4821');
    setSim((prev) => ({
      ...prev,
      autofillBannerVisible: false,
      eventLog: [
        {
          id: `evt_${Date.now()}_af`,
          timestamp: new Date().toISOString().slice(11, 19),
          key: 'AUTOFILL_COMMIT',
          code: 'Autofill.Session',
          keyCode: 0,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          actionSummary: `Google Password Manager filled password + 2FA for ${prev.loginEmailInput}`,
        },
        ...prev.eventLog,
      ].slice(0, 12),
    }));
  };

  const handleCompletePasskeyAuth = () => {
    const email = sim.loginEmailInput || activeProfile.linkedGoogleEmail || activeProfile.githubUser;
    setSim((prev) => ({
      ...prev,
      authOverlay: 'none',
      passkeyVerified: true,
      eventLog: [
        {
          id: `evt_${Date.now()}_pk`,
          timestamp: new Date().toISOString().slice(11, 19),
          key: 'WEBAUTHN_PASSKEY',
          code: 'ActivityDelegate',
          keyCode: 0,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          actionSummary: `FIDO2 Passkey verified via Google Account (${email})`,
        },
        ...prev.eventLog,
      ].slice(0, 12),
    }));
  };

  const handleOpenGoogleOAuthPopup = () => {
    setSim((prev) => ({
      ...prev,
      authOverlay: 'google-oauth-popup',
      eventLog: [
        {
          id: `evt_${Date.now()}_oauth`,
          timestamp: new Date().toISOString().slice(11, 19),
          key: 'ON_NEW_SESSION',
          code: 'DesktopChromeUA',
          keyCode: 0,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          actionSummary: `accounts.google.com popup opened · 200 OK · contextId=${getActiveProfile(prev).contextId}`,
        },
        ...prev.eventLog,
      ].slice(0, 12),
    }));
  };

  const handleCompleteOAuthReturn = () => {
    setSim((prev) => ({
      ...prev,
      authOverlay: 'none',
      eventLog: [
        {
          id: `evt_${Date.now()}_oauth_done`,
          timestamp: new Date().toISOString().slice(11, 19),
          key: 'OAUTH_CALLBACK',
          code: 'GitHubSession',
          keyCode: 0,
          ctrlKey: false,
          altKey: false,
          shiftKey: false,
          actionSummary: `Google OAuth completed in isolated container ${getActiveProfile(prev).contextId}`,
        },
        ...prev.eventLog,
      ].slice(0, 12),
    }));
  };

  const activeAddressUrl =
    sim.authOverlay === 'github-login'
      ? 'github.com/login'
      : sim.authOverlay === 'google-oauth-popup'
        ? 'accounts.google.com/o/oauth2/v2/auth'
        : activeProfile.codespaceUrl;

  const codeFontSizePx = Math.max(8.5, Math.round((sim.uiScalePercent / 100) * 12 * 10) / 10);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#2B2B2B] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Interactive Android Device Prototype
          </h1>
          <p className="mt-1 text-sm text-[#A3A3A3]">
            Immersive sticky fullscreen (<code className="font-mono text-white">shortEdges</code>), real desktop VS Code Web (<code className="font-mono text-white">VIEWPORT_MODE_DESKTOP</code>), 65%–100% UI scale, Split Panes, Repo Picker, Multi-ID <code className="font-mono text-white">contextId</code>, and Google ID Picker.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#2B2B2B] bg-[#1E1E1E] px-3 text-xs font-medium text-white whitespace-nowrap hover:border-[#007ACC] transition-colors cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
            <span>Repo &amp; Scale Drawer</span>
          </button>
          <button
            type="button"
            onClick={() => setGooglePickerOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[#007ACC] px-3 text-xs font-semibold text-black whitespace-nowrap hover:bg-white transition-colors cursor-pointer"
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pick Google ID</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setKeyboardCollapsed((collapsed) => !collapsed);
              setKeyboardMode('code');
            }}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#262626] bg-[#0B0B0B] px-3 text-xs font-medium text-white whitespace-nowrap hover:border-white transition-colors cursor-pointer"
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{keyboardCollapsed ? 'Show Keyboard' : 'Hide Keyboard'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDownloadPercent(0);
              setUpdateModal('available');
            }}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#262626] bg-[#0B0B0B] px-3 text-xs font-medium text-white whitespace-nowrap hover:border-[#007ACC] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
            <span>Test Auto-Update</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: Edge-to-Edge Immersive Pure-Dark Android Handset */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="relative w-full max-w-[396px] overflow-hidden rounded-[26px] border-2 border-[#2B2B2B] bg-black shadow-2xl">
            {/* System Status Bar: COMPLETELY HIDDEN in Immersive Sticky Fullscreen */}
            {!sim.immersiveFullscreen && (
              <div className="flex h-6 items-center justify-between bg-black px-5 font-mono text-[10.5px] text-[#A3A3A3]">
                <span className="tabular-nums">09:41</span>
                <div className="flex items-center gap-2">
                  {sim.keepAliveActive && <span className="text-[#007ACC]">WakeLock</span>}
                  <span>5G</span>
                  <span className="tabular-nums">94%</span>
                </div>
              </div>
            )}

            {/* Ultra-Compact VS Code Dark Chrome Bar */}
            {sim.topChromeVisible && (
              <div className="flex h-9 items-center gap-1.5 border-b border-[#2B2B2B] bg-black px-2">
                <button
                  type="button"
                  aria-label="Open Workspace, Repo Picker and Multi-ID Drawer"
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A2A2A] bg-[#0F0F0F] px-2.5 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:border-[#007ACC] transition-colors cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
                  <span className="max-w-[96px] truncate">{activeProfile.name}</span>
                </button>

                <div className="min-w-0 flex-1 truncate font-mono text-[10.5px] text-[#9D9D9D]">
                  {activeAddressUrl}
                </div>

                <button
                  type="button"
                  aria-label="Cycle Desktop VS Code UI Scale"
                  onClick={() => {
                    const presets = [65, 75, 80, 90, 100];
                    const next = presets.find((p) => p > sim.uiScalePercent) ?? presets[0];
                    setSim((prev) => setSimulatorUiScale(prev, next));
                  }}
                  className="h-7 rounded px-1.5 font-mono text-[11px] font-semibold text-[#007ACC] whitespace-nowrap shrink-0 hover:bg-[#1E1E1E] cursor-pointer tabular-nums"
                >
                  {sim.uiScalePercent}%
                </button>

                <button
                  type="button"
                  aria-label="Reload active container"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, { key: 'F5', code: 'F5', keyCode: 116 })
                    )
                  }
                  className="inline-flex h-7 w-7 items-center justify-center rounded text-[#9D9D9D] hover:bg-[#1E1E1E] hover:text-white cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* GeckoView Codespaces Viewport */}
            <div className="relative flex h-[390px] flex-col bg-[#050505]" style={{ zoom: `${sim.uiScalePercent}%` }}>
              {sim.viewMode === 'fullscreen' && (
                <button
                  type="button"
                  onClick={() => setSim((prev) => ({ ...prev, viewMode: 'code' }))}
                  className="absolute right-2.5 top-2.5 z-20 rounded border border-[#2E2E2E] bg-black/90 px-2.5 py-1 text-[11px] font-medium text-white hover:border-[#007ACC] cursor-pointer"
                >
                  Bar
                </button>
              )}

              {/* Command Palette Overlay (Ctrl+Shift+P) */}
              {sim.commandPaletteOpen && (
                <div className="absolute inset-x-3 top-3 z-20 rounded-lg border border-[#007ACC] bg-[#0B0B0B] p-2.5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#242424] pb-1.5">
                    <span className="font-mono text-xs text-white">&gt; Command Palette</span>
                    <button
                      type="button"
                      aria-label="Close Command Palette"
                      onClick={() => setSim((prev) => ({ ...prev, commandPaletteOpen: false }))}
                      className="text-[#9D9D9D] hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-[#D4D4D4]">
                    <li className="rounded bg-[#252526] px-2 py-1 text-white">View: Split Editor Right (Ctrl+\)</li>
                    <li className="px-2 py-1">View: Focus Files Explorer (Ctrl+Shift+E)</li>
                    <li className="px-2 py-1">GitHub Copilot: Open Inline Chat (Ctrl+I)</li>
                  </ul>
                </div>
              )}

              {/* GitHub Login + Android Autofill + WebAuthn Passkey Overlay */}
              {sim.authOverlay === 'github-login' && (
                <div className="absolute inset-0 z-25 flex flex-col justify-between overflow-y-auto bg-[#060606] p-4">
                  <div>
                    <div className="flex items-center justify-between border-b border-[#2B2B2B] pb-2.5">
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          Sign in to GitHub
                        </div>
                        <div className="font-mono text-[10px] text-[#9D9D9D]">
                          Container: {activeProfile.contextId}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Return to Codespace"
                        onClick={() => setSim((prev) => ({ ...prev, authOverlay: 'none' }))}
                        className="text-[#9D9D9D] hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      <div>
                        <label
                          htmlFor="sim-github-email"
                          className="block text-[11px] font-medium text-[#A3A3A3]"
                        >
                          Username or email address
                        </label>
                        <input
                          id="sim-github-email"
                          type="email"
                          value={sim.loginEmailInput}
                          onChange={(e) =>
                            setSim((prev) => ({ ...prev, loginEmailInput: e.target.value }))
                          }
                          className="mt-1 h-8 w-full rounded border border-[#2E2E2E] bg-black px-2.5 font-mono text-xs text-white focus:border-[#007ACC] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="sim-github-password"
                          className="block text-[11px] font-medium text-[#A3A3A3]"
                        >
                          Password
                        </label>
                        <input
                          id="sim-github-password"
                          type="password"
                          value={passwordInput}
                          onChange={(e) => setPasswordInput(e.target.value)}
                          placeholder="Tap Autofill or Passkey below"
                          className="mt-1 h-8 w-full rounded border border-[#2E2E2E] bg-black px-2.5 font-mono text-xs text-white placeholder-[#555] focus:border-[#007ACC] focus:outline-none"
                        />
                      </div>

                      {sim.autofillBannerVisible ? (
                        <div className="flex items-center justify-between gap-2 rounded border border-[#007ACC]/70 bg-[#141414] px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                              <KeyRound className="h-3.5 w-3.5 text-[#007ACC] shrink-0" aria-hidden="true" />
                              <span className="truncate">Google Password Manager</span>
                            </div>
                            <div className="truncate font-mono text-[10px] text-[#A3A3A3]">
                              Saved login + 2FA TOTP for {sim.loginEmailInput}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleAutofillCredentials}
                            className="h-7 shrink-0 rounded bg-[#007ACC] px-2.5 text-[11px] font-semibold text-black hover:bg-white cursor-pointer"
                          >
                            Autofill
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#007ACC]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Autofill.Session populated credentials + 2FA</span>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          appendAuthEvent(
                            'GITHUB_LOGIN',
                            'SessionCookie',
                            `Signed into GitHub inside ${activeProfile.contextId}`
                          );
                          setSim((prev) => ({ ...prev, authOverlay: 'none' }));
                        }}
                        className="h-8 w-full rounded bg-white text-xs font-semibold text-black hover:bg-[#007ACC] transition-colors cursor-pointer"
                      >
                        Sign in to Codespace
                      </button>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCompletePasskeyAuth}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#2B2B2B] bg-[#1E1E1E] px-2 text-[11px] font-medium text-white hover:border-[#007ACC] cursor-pointer"
                        >
                          <Fingerprint className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
                          <span>Passkey</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenGoogleOAuthPopup}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#2E2E2E] bg-[#111] px-2 text-[11px] font-medium text-white hover:border-[#007ACC] cursor-pointer"
                        >
                          <UserCheck className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
                          <span>Continue w/ Google</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[#2B2B2B] pt-2 font-mono text-[10px] text-[#737373]">
                    WebAuthn enabled · Android AutofillManager bridged
                  </div>
                </div>
              )}

              {/* accounts.google.com OAuth Popup Overlay */}
              {sim.authOverlay === 'google-oauth-popup' && (
                <div className="absolute inset-0 z-25 flex flex-col justify-between bg-[#080808] p-4">
                  <div>
                    <div className="flex items-center justify-between border-b border-[#2B2B2B] pb-2.5">
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          Google OAuth Popup
                        </div>
                        <div className="font-mono text-[10px] text-[#007ACC]">
                          200 OK · Clean Desktop Chrome UA (no 403)
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Back to GitHub Login"
                        onClick={() => setSim((prev) => ({ ...prev, authOverlay: 'github-login' }))}
                        className="text-[#9D9D9D] hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 space-y-2.5 rounded border border-[#2B2B2B] bg-black p-3">
                      <div className="text-xs font-medium text-white">
                        Sign in to GitHub with Google
                      </div>
                      <div className="font-mono text-[11px] text-[#D4D4D4]">
                        {sim.loginEmailInput || activeProfile.linkedGoogleEmail || 'alex.chen@gmail.com'}
                      </div>
                      <div className="border-t border-[#1E1E1E] pt-2 font-mono text-[10px] leading-4 text-[#8A8A8A]">
                        <div>onNewSession contextId: <span className="text-[#007ACC]">{activeProfile.contextId}</span></div>
                        <div>UA: Mozilla/5.0 (X11; Linux x86_64) Chrome/136.0.0.0</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSim((prev) => ({ ...prev, authOverlay: 'github-login' }))}
                      className="h-8 rounded border border-[#2B2B2B] px-3 text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleCompleteOAuthReturn}
                      className="h-8 rounded bg-[#007ACC] px-3 text-xs font-semibold text-black hover:bg-white cursor-pointer"
                    >
                      Continue to Codespace
                    </button>
                  </div>
                </div>
              )}

              {/* Copilot Inline Chat Overlay (Ctrl+I) */}
              {sim.copilotInlineOpen && (
                <div className="absolute inset-x-3 top-12 z-20 rounded border border-white bg-black p-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#007ACC]" aria-hidden="true" />
                      <span>Copilot Inline · {activeProfile.githubUser}</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close Copilot Inline"
                      onClick={() => {
                        setSim((prev) => ({ ...prev, copilotInlineOpen: false }));
                        setKeyboardMode('code');
                      }}
                      className="text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[#A3A3A3]">
                    Ask Copilot to refactor {activeProfile.activeFile} inside Desktop GeckoView...
                  </p>
                </div>
              )}

              {/* VS Code Editor Pane (hidden in full Terminal Mode) */}
              {sim.viewMode !== 'terminal' && workspaceLayout.maximized !== 'terminal' && (
                <div className="flex flex-1 min-h-0 flex-col">
                  {/* VS Code File Tab Bar */}
                  {workspaceLayout.maximized !== 'agent' && workspaceLayout.maximized !== 'explorer' && (
                    <div className="flex h-8 items-center overflow-x-auto border-b border-[#1E1E1E] bg-[#0B0B0B] font-mono text-[10px]">
                      {openTabs.map((file) => (
                        <div
                          key={file}
                          className={`flex h-full shrink-0 items-center border-r border-[#1E1E1E] ${
                            file === activeProfile.activeFile ? 'border-t border-t-[#007ACC] bg-[#141414] text-white' : 'text-[#8E8E93]'
                          }`}
                        >
                          <button type="button" onClick={() => openFile(file)} className="h-full px-2">
                            {file.split('/').pop()}
                          </button>
                          <button type="button" aria-label={`Close ${file}`} onClick={() => closeFile(file)} className="mr-1 rounded p-0.5 hover:bg-[#2A2A2A]">
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                      <div className="ml-auto flex shrink-0 items-center gap-1 px-2 text-[#737373]">
                        <span>{activeProfile.githubUser} · {sim.guestMode ? 'Guest · Read only' : 'Desktop UA'}</span>
                        <button
                          type="button"
                          aria-label={workspaceLayout.maximized === 'editor' ? 'Restore editor pane' : 'Maximize editor pane'}
                          onClick={() => updateWorkspaceLayout({ maximized: workspaceLayout.maximized === 'editor' ? null : 'editor' })}
                          className="rounded p-1 text-[#8E8E93] hover:bg-[#1E1E1E] hover:text-white"
                        >
                          {workspaceLayout.maximized === 'editor' ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-1 min-h-0 overflow-hidden">
                    {workspaceLayout.explorerOpen &&
                      !sim.copilotChatOpen &&
                      workspaceLayout.maximized !== 'editor' &&
                      workspaceLayout.maximized !== 'agent' && (
                        <>
                          <aside
                            className="flex min-h-0 shrink-0 flex-col overflow-hidden border-r border-[#2A2A2A] bg-[#080808]"
                            style={{ width: workspaceLayout.maximized === 'explorer' ? '100%' : `${workspaceLayout.explorerWidth}%` }}
                          >
                            <div className="flex h-7 shrink-0 items-center justify-between border-b border-[#2A2A2A] px-2 text-[9px] font-semibold text-[#D4D4D4]">
                              <span>EXPLORER</span>
                              <button
                                type="button"
                                aria-label={workspaceLayout.maximized === 'explorer' ? 'Restore Explorer' : 'Maximize Explorer'}
                                onClick={() =>
                                  updateWorkspaceLayout({
                                    maximized: workspaceLayout.maximized === 'explorer' ? null : 'explorer',
                                  })
                                }
                                className="text-[#8E8E93] hover:text-white"
                              >
                                {workspaceLayout.maximized === 'explorer' ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                              </button>
                            </div>
                            <div className="min-h-0 flex-1 space-y-0.5 overflow-auto p-1 font-mono text-[8px] text-[#A3A3A3]">
                              <div className="truncate px-1 text-[#D4D4D4]">⌄ {sim.guestMode ? 'GUEST WORKSPACE' : activeProfile.name}</div>
                              {Array.from(new Set([...Object.keys(activeProfile.files), ...GUEST_FILES])).map((file) => (
                                <button
                                  key={file}
                                  type="button"
                                  onClick={() => openFile(file)}
                                  className={`block w-full truncate rounded px-2 py-1 text-left hover:bg-[#1E1E1E] ${
                                    file === activeProfile.activeFile ? 'bg-[#1E1E1E] text-[#007ACC]' : 'text-[#A3A3A3]'
                                  }`}
                                >
                                  <FileCode2 className="mr-1 inline h-3 w-3" aria-hidden="true" />
                                  {file}
                                </button>
                              ))}
                            </div>
                          </aside>
                          {workspaceLayout.maximized !== 'explorer' && (
                            <WorkspaceSplitter
                              axis="x"
                              value={workspaceLayout.explorerWidth}
                              min={12}
                              max={50}
                              onChange={(explorerWidth) => updateWorkspaceLayout({ explorerWidth })}
                              onReset={() => updateWorkspaceLayout({ explorerWidth: 50 })}
                            />
                          )}
                        </>
                      )}

                    {workspaceLayout.maximized !== 'agent' && workspaceLayout.maximized !== 'explorer' && (
                      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                        {workspaceLayout.maximizedPane === null && (
                          <div className="flex h-6 shrink-0 items-center gap-1 border-b border-[#1E1E1E] bg-[#090909] px-2 font-mono text-[9px]">
                            {openTabs.map((file) => (
                              <button
                                key={file}
                                type="button"
                                onClick={() => openFile(file)}
                                className={`rounded px-1.5 py-0.5 ${file === activeProfile.activeFile ? 'bg-[#1E1E1E] text-white' : 'text-[#8E8E93]'}`}
                              >
                                {file.split('/').pop()}
                              </button>
                            ))}
                          </div>
                        )}
                        {(() => {
                          const paneCount = workspaceLayout.partition === 'grid' ? 4 : workspaceLayout.partition === 'single' ? 1 : 2;
                          const paneIndices = workspaceLayout.maximizedPane === null
                            ? Array.from({ length: paneCount }, (_, index) => index)
                            : [workspaceLayout.maximizedPane];
                          const editorFiles = paneIndices.map((index) =>
                            workspaceLayout.paneFiles[index] ?? (index === 0 ? activeProfile.activeFile : openTabs.find((file) => file !== activeProfile.activeFile) ?? 'README.md')
                          );
                          return (
                            <div
                              className={`grid min-h-0 flex-1 ${
                                workspaceLayout.partition === 'grid' && workspaceLayout.maximizedPane === null
                                  ? ''
                                  : workspaceLayout.partition === 'right' && workspaceLayout.maximizedPane === null
                                    ? ''
                                    : workspaceLayout.partition === 'down' && workspaceLayout.maximizedPane === null
                                      ? ''
                                      : 'grid-cols-1'
                              }`}
                              style={
                                workspaceLayout.maximizedPane !== null || workspaceLayout.partition === 'single'
                                  ? undefined
                                  : workspaceLayout.partition === 'grid'
                                    ? {
                                        gridTemplateColumns: `${workspaceLayout.editorSplitPercent}% 16px minmax(0, 1fr)`,
                                        gridTemplateRows: `${workspaceLayout.editorRowSplitPercent}% 16px minmax(0, 1fr)`,
                                      }
                                    : workspaceLayout.partition === 'right'
                                    ? { gridTemplateColumns: `${workspaceLayout.editorSplitPercent}% 16px minmax(0, 1fr)` }
                                    : { gridTemplateRows: `${workspaceLayout.editorRowSplitPercent}% 16px minmax(0, 1fr)` }
                              }
                            >
                              {paneIndices.map((paneIndex, renderIndex) => {
                                const fileName = editorFiles[renderIndex];
                                const content = activeProfile.files[fileName] ?? activeProfile.editorContent;
                                const resizePane = (grow: boolean) => {
                                  const delta = (paneIndex === 0 || paneIndex === 2 ? 1 : -1) * (grow ? 5 : -5);
                                  if (workspaceLayout.partition === 'down') {
                                    updateWorkspaceLayout({ editorRowSplitPercent: Math.max(20, Math.min(80, workspaceLayout.editorRowSplitPercent + delta)) });
                                  } else if (workspaceLayout.partition === 'grid') {
                                    updateWorkspaceLayout({
                                      editorSplitPercent: Math.max(20, Math.min(80, workspaceLayout.editorSplitPercent + delta)),
                                      editorRowSplitPercent: Math.max(20, Math.min(80, workspaceLayout.editorRowSplitPercent + delta)),
                                    });
                                  } else {
                                    updateWorkspaceLayout({ editorSplitPercent: Math.max(20, Math.min(80, workspaceLayout.editorSplitPercent + delta)) });
                                  }
                                };
                                return (
                                  <div
                                    key={`${paneIndex}-${fileName}`}
                                    onClick={() => setActivePane(paneIndex)}
                                    className={`flex min-h-0 min-w-0 flex-col overflow-hidden border-r border-b border-[#1E1E1E] ${
                                      workspaceLayout.partition === 'right' && workspaceLayout.maximizedPane === null ? 'col-[1]' : ''
                                    }`}
                                    style={
                                      workspaceLayout.partition === 'right' && workspaceLayout.maximizedPane === null
                                        ? { gridColumn: paneIndex === 0 ? '1' : '3' }
                                        : workspaceLayout.partition === 'down' && workspaceLayout.maximizedPane === null
                                          ? { gridRow: paneIndex === 0 ? '1' : '3' }
                                          : workspaceLayout.partition === 'grid' && workspaceLayout.maximizedPane === null
                                            ? { gridColumn: paneIndex % 2 === 0 ? '1' : '3', gridRow: paneIndex < 2 ? '1' : '3' }
                                          : undefined
                                    }
                                  >
                                    <div className="flex h-7 shrink-0 items-center justify-between border-b border-[#1E1E1E] bg-[#090909] px-1.5 font-mono text-[8px] text-[#8E8E93]">
                                      <span className="min-w-0 truncate">{fileName}</span>
                                      <div className="flex shrink-0 items-center">
                                        <button type="button" aria-label="Make pane smaller" onClick={() => resizePane(false)} className="rounded p-0.5 hover:bg-[#1E1E1E] hover:text-white"><Minus className="h-3 w-3" /></button>
                                        <button type="button" aria-label="Make pane bigger" onClick={() => resizePane(true)} className="rounded p-0.5 hover:bg-[#1E1E1E] hover:text-white"><Plus className="h-3 w-3" /></button>
                                        <button type="button" aria-label={workspaceLayout.maximizedPane === paneIndex ? 'Restore pane' : 'Maximize pane'} onClick={() => updateWorkspaceLayout({ maximizedPane: workspaceLayout.maximizedPane === paneIndex ? null : paneIndex })} className="rounded p-0.5 hover:bg-[#1E1E1E] hover:text-white">{workspaceLayout.maximizedPane === paneIndex ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}</button>
                                        <button type="button" aria-label={`Close ${fileName}`} onClick={() => closeFile(fileName)} className="rounded p-0.5 hover:bg-[#1E1E1E] hover:text-white"><X className="h-3 w-3" /></button>
                                      </div>
                                    </div>
                                    <div className="min-h-0 flex-1 overflow-auto p-2 font-mono text-[9px] leading-4 text-[#E5E5E5]">
                                      {content.split('\n').map((line, lineIndex) => (
                                        <div key={lineIndex} className="flex gap-2">
                                          <span className="w-4 shrink-0 select-none text-right tabular-nums text-[#525252]">{lineIndex + 1}</span>
                                          <span className="whitespace-pre">{line || ' '}</span>
                                        </div>
                                      ))}
                                      {sim.guestMode && <div className="mt-2 text-[8px] text-[#8E8E93]">Read-only guest preview</div>}
                                    </div>
                                  </div>
                                );
                              })}
                              {workspaceLayout.maximizedPane === null && workspaceLayout.partition === 'right' && (
                                <WorkspaceSplitter axis="x" value={workspaceLayout.editorSplitPercent} min={20} max={80} style={{ gridColumn: '2', gridRow: '1' }} onChange={(editorSplitPercent) => updateWorkspaceLayout({ editorSplitPercent })} onReset={() => updateWorkspaceLayout({ editorSplitPercent: 50 })} />
                              )}
                              {workspaceLayout.maximizedPane === null && workspaceLayout.partition === 'down' && (
                                <WorkspaceSplitter axis="y" value={workspaceLayout.editorRowSplitPercent} min={20} max={80} style={{ gridColumn: '1', gridRow: '2' }} onChange={(editorRowSplitPercent) => updateWorkspaceLayout({ editorRowSplitPercent })} onReset={() => updateWorkspaceLayout({ editorRowSplitPercent: 50 })} />
                              )}
                              {workspaceLayout.maximizedPane === null && workspaceLayout.partition === 'grid' && (
                                <>
                                  <WorkspaceSplitter axis="x" value={workspaceLayout.editorSplitPercent} min={20} max={80} style={{ gridColumn: '2', gridRow: '1 / span 3' }} onChange={(editorSplitPercent) => updateWorkspaceLayout({ editorSplitPercent })} onReset={() => updateWorkspaceLayout({ editorSplitPercent: 50 })} />
                                  <WorkspaceSplitter axis="y" value={workspaceLayout.editorRowSplitPercent} min={20} max={80} style={{ gridColumn: '1 / span 3', gridRow: '2' }} onChange={(editorRowSplitPercent) => updateWorkspaceLayout({ editorRowSplitPercent })} onReset={() => updateWorkspaceLayout({ editorRowSplitPercent: 50 })} />
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {sim.copilotChatOpen &&
                      workspaceLayout.maximized !== 'explorer' &&
                      workspaceLayout.maximized !== 'editor' && (
                      <>
                        {workspaceLayout.maximized !== 'agent' && workspaceLayout.maximized !== 'editor' && (
                          <WorkspaceSplitter
                            axis="x"
                            value={workspaceLayout.agentWidth}
                            min={28}
                            max={65}
                            onChange={(agentWidth) => updateWorkspaceLayout({ agentWidth })}
                            onReset={() => updateWorkspaceLayout({ agentWidth: 50 })}
                          />
                        )}
                        <div
                          className={`min-h-0 min-w-0 ${
                            workspaceLayout.maximized === 'agent' ? 'flex-1' : 'shrink-0'
                          }`}
                          style={workspaceLayout.maximized === 'agent' ? undefined : { flexBasis: `${workspaceLayout.agentWidth}%` }}
                        >
                          <CopilotAgentPanel
                            activeFile={activeProfile.activeFile}
                            onClose={() => {
                              setSim((prev) => ({ ...prev, copilotChatOpen: false }));
                              setKeyboardMode('code');
                              if (workspaceLayout.maximized === 'agent') {
                                updateWorkspaceLayout({ maximized: null });
                              }
                            }}
                            onPromptFocus={() => {
                              setKeyboardMode('system');
                              setKeyboardCollapsed(false);
                            }}
                            onKeep={() => {
                              setSim((prev) => {
                                const profile = getActiveProfile(prev);
                                const suggestion = `${profile.editorContent}\n// Copilot suggestion accepted`;
                                return {
                                  ...prev,
                                  profiles: prev.profiles.map((entry) =>
                                    entry.id === profile.id
                                      ? {
                                          ...entry,
                                          editorContent: suggestion,
                                        files: { ...entry.files, [entry.activeFile]: suggestion },
                                          editorUndoStack: [...entry.editorUndoStack, entry.editorContent].slice(-100),
                                          editorRedoStack: [],
                                        }
                                      : entry
                                  ),
                                };
                              });
                            }}
                            onUndo={() => {
                              dispatchKey('z', 'KeyZ', 90, { ctrlKey: true });
                            }}
                            fullscreen={workspaceLayout.maximized === 'agent'}
                            onFullscreen={() =>
                              updateWorkspaceLayout({
                                maximized: workspaceLayout.maximized === 'agent' ? null : 'agent',
                              })
                            }
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Integrated Terminal Pane */}
              {(sim.viewMode === 'terminal' ||
                workspaceLayout.maximized === 'terminal' ||
                (sim.terminalOpen && workspaceLayout.maximized === null)) && (
                <>
                {sim.viewMode !== 'terminal' && workspaceLayout.maximized !== 'terminal' && (
                  <WorkspaceSplitter
                    axis="y"
                    value={workspaceLayout.terminalHeight}
                    min={16}
                    max={65}
                    onChange={(terminalHeight) => updateWorkspaceLayout({ terminalHeight })}
                    onReset={() => updateWorkspaceLayout({ terminalHeight: 50 })}
                  />
                )}
                <div
                  className={`shrink-0 border-t border-[#242424] bg-black p-2.5 font-mono text-[11px] ${
                    sim.viewMode === 'terminal' || workspaceLayout.maximized === 'terminal' ? 'flex-1 overflow-auto' : 'overflow-auto'
                  }`}
                  style={sim.viewMode === 'terminal' || workspaceLayout.maximized === 'terminal' ? undefined : { height: `${workspaceLayout.terminalHeight}%` }}
                >
                  <div className="mb-1 flex items-center justify-between text-[10px] text-[#8A8A8A]">
                    <span className="inline-flex items-center gap-1 text-white">
                      <Terminal className="h-3 w-3 text-[#007ACC]" aria-hidden="true" />
                      <span>bash · {activeProfile.contextId}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      <span>{sim.viewMode === 'terminal' ? 'Terminal Mode (100vh)' : 'Panel'}</span>
                      <button
                        type="button"
                        aria-label={workspaceLayout.maximized === 'terminal' ? 'Restore terminal panel' : 'Maximize terminal panel'}
                        onClick={() =>
                          updateWorkspaceLayout({
                            maximized: workspaceLayout.maximized === 'terminal' ? null : 'terminal',
                          })
                        }
                        className="text-[#8E8E93] hover:text-white"
                      >
                        {workspaceLayout.maximized === 'terminal' ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
                      </button>
                    </div>
                  </div>
                  {activeProfile.terminalLines.map((line, i) => (
                    <div key={i} className="leading-4 text-[#D4D4D4] break-all">
                      {line}
                    </div>
                  ))}
                  {sim.viewMode === 'terminal' && (
                    <div className="leading-4 text-white break-all">
                      $ {activeProfile.terminalInput}<span className="animate-pulse">▏</span>
                    </div>
                  )}
                </div>
                </>
              )}

              {/* VS Code Compact Status Bar (hidden in Full Screen) */}
              {sim.viewMode !== 'fullscreen' && workspaceLayout.maximized === null && (
                <div className="flex h-5 items-center justify-between border-t border-[#1E1E1E] bg-[#0B0B0B] px-3 font-mono text-[10px] text-[#8A8A8A]">
                  <button
                    type="button"
                    onClick={toggleCopilotPanel}
                    className="font-mono text-[10px] text-[#007ACC] hover:text-white"
                  >
                    main · Copilot Ready
                  </button>
                  <span>{activeProfile.cookieHash}</span>
                </div>
              )}
            </div>

            {!keyboardCollapsed && (
              <div className="border-t border-[#262626] bg-black px-1.5 py-1.5">
                <div className="flex items-center gap-1 overflow-x-auto pb-1.5">
                <select
                  aria-label="Layouts and partitions"
                  defaultValue=""
                  onChange={(event) => {
                    if (event.currentTarget.value) handleToolbarAction(event.currentTarget.value);
                    event.currentTarget.value = '';
                  }}
                  className="h-8 min-w-[92px] rounded border border-[#262626] bg-[#141414] px-1.5 font-mono text-[10px] text-[#007ACC] shrink-0"
                >
                  <option value="" disabled>Layouts ▾</option>
                  <option value="layout-single">Single Editor</option>
                  <option value="layout-split-right">Split Right · Ctrl+\</option>
                  <option value="layout-split-down">Split Down · Ctrl+K Ctrl+\</option>
                  <option value="layout-grid">Grid / 2x2</option>
                  <option value="layout-sidebar">Toggle Explorer · Ctrl+B</option>
                  <option value="layout-focus-1">Focus Partition 1 · Ctrl+1</option>
                  <option value="layout-focus-2">Focus Partition 2 · Ctrl+2</option>
                  <option value="layout-focus-3">Focus Partition 3 · Ctrl+3</option>
                  <option value="layout-close">Close Partition · Ctrl+W</option>
                </select>
                <select
                  aria-label="Terminal actions"
                  defaultValue=""
                  onChange={(event) => {
                    if (event.currentTarget.value) handleToolbarAction(event.currentTarget.value);
                    event.currentTarget.value = '';
                  }}
                  className="h-8 min-w-[88px] rounded border border-[#262626] bg-[#141414] px-1.5 font-mono text-[10px] text-white shrink-0"
                >
                  <option value="" disabled>Terminal ▾</option>
                  <option value="terminal-toggle">Toggle · Ctrl+`</option>
                  <option value="terminal-new">New · Ctrl+Shift+`</option>
                  <option value="terminal-split">Split · Ctrl+Shift+5</option>
                  <option value="terminal-maximize">Maximize / Restore</option>
                  <option value="terminal-next">Next Instance</option>
                  <option value="terminal-previous">Previous Instance</option>
                  <option value="terminal-profile">Select Shell Profile</option>
                </select>
                <button
                  type="button"
                  aria-pressed={sim.copilotChatOpen}
                  onClick={toggleCopilotPanel}
                  className={`inline-flex h-8 shrink-0 items-center gap-1 rounded border px-2 font-mono text-[10px] ${
                    sim.copilotChatOpen
                      ? 'border-[#007ACC] bg-[#141414] text-[#007ACC]'
                      : 'border-[#262626] bg-[#141414] text-white'
                  }`}
                >
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Copilot
                </button>
                {[
                  ['Cut', 'x', 'KeyX', 88],
                  ['Copy', 'c', 'KeyC', 67],
                  ['Undo', 'z', 'KeyZ', 90],
                  ['Redo', 'y', 'KeyY', 89],
                ].map(([label, key, code, keyCode]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => dispatchKey(String(key), String(code), Number(keyCode), { ctrlKey: true })}
                    className="h-8 rounded border border-[#262626] bg-[#141414] px-2 font-mono text-[10px] text-white shrink-0 hover:border-white cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={sim.guestMode}
                  onClick={() => setSim((prev) => pasteClipboardIntoActive(prev))}
                  className="h-8 rounded border border-[#262626] bg-[#141414] px-2 font-mono text-[10px] text-white shrink-0 hover:border-white disabled:opacity-40 cursor-pointer"
                >
                  Paste
                </button>
                {(['ctrl', 'alt'] as const).map((modifier) => (
                  <button
                    key={modifier}
                    type="button"
                    onClick={() => toggleModifier(modifier, sim[`${modifier}State`])}
                    className={`h-8 shrink-0 rounded border px-2 font-mono text-[10px] ${
                      sim[`${modifier}State`] !== 'off'
                        ? 'border-[#007ACC] bg-[#007ACC] text-black'
                        : 'border-[#262626] bg-[#141414] text-white'
                    }`}
                  >
                    {sim[`${modifier}State`] === 'locked'
                      ? `${modifier === 'ctrl' ? 'Ctrl' : 'Alt'}*`
                      : modifier === 'ctrl' ? 'Ctrl' : 'Alt'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setKeyboardMode((mode) => mode === 'code' ? 'system' : 'code')}
                  className="h-8 rounded border border-[#007ACC] bg-[#141414] px-2 font-mono text-[10px] text-[#007ACC] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  ⌨ {keyboardMode === 'code' ? 'Sys' : 'Code'}
                </button>
                <button
                  type="button"
                  aria-label="Hide keyboard"
                  onClick={() => setKeyboardCollapsed(true)}
                  className="sticky right-0 h-8 w-8 shrink-0 rounded border border-[#262626] bg-[#141414] font-mono text-lg text-white cursor-pointer"
                >
                  ⌄
                </button>
                </div>
              </div>
            )}

            {!keyboardCollapsed && keyboardMode === 'code' && (
              <div className="grid gap-1 border-t border-[#1C1C1C] bg-[#0B0B0B] px-1.5 py-1.5 select-none">
                <div className="flex min-w-0 gap-1">
                  {'1234567890'.split('').map((digit, index) => {
                    const symbols = symbolLayer === 1 ? '!@#$%^&*()' : '-_=+|~[]{}';
                    const label = symbolLayer === 0 ? digit : symbols[index];
                    return (
                      <button
                        key={digit}
                        type="button"
                        onClick={() =>
                          dispatchCharacter(
                            label,
                            `Digit${digit}`,
                            digit.charCodeAt(0),
                            symbolLayer !== 0
                          )
                        }
                        className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] px-0 font-mono text-[11px] text-white hover:bg-[#2A2A2A] cursor-pointer"
                      >
                        {label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-label="Backspace"
                    onClick={() => dispatchKey('Backspace', 'Backspace', 8)}
                    className="h-8 min-w-[30px] shrink-0 rounded bg-[#262626] px-1 font-mono text-xs text-white cursor-pointer"
                  >
                    ⌫
                  </button>
                </div>
                <div className="flex min-w-0 gap-1">
                  {'qwertyuiop'.split('').map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => dispatchCharacter(key, `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0))}
                      className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] px-0 font-mono text-[11px] text-white hover:bg-[#2A2A2A] cursor-pointer"
                    >
                      {sim.shiftState !== 'off' ? key.toUpperCase() : key}
                    </button>
                  ))}
                </div>
                <div className="flex min-w-0 gap-1">
                  {'asdfghjkl'.split('').map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => dispatchCharacter(key, `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0))}
                      className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] px-0 font-mono text-[11px] text-white cursor-pointer"
                    >
                      {sim.shiftState !== 'off' ? key.toUpperCase() : key}
                    </button>
                  ))}
                  <button type="button" onClick={() => dispatchKey('Enter', 'Enter', 13)} className="h-8 min-w-[30px] shrink-0 rounded bg-[#262626] px-1 font-mono text-[10px] text-white cursor-pointer">↵</button>
                </div>
                <div className="flex min-w-0 gap-1">
                  <button
                    type="button"
                    onClick={() => toggleModifier('shift', sim.shiftState)}
                    aria-label="Shift"
                    className={`h-8 min-w-[34px] shrink-0 rounded px-1 font-mono text-[10px] ${sim.shiftState !== 'off' ? 'bg-[#007ACC] text-black' : 'bg-[#262626] text-white'} cursor-pointer`}
                  >
                    {sim.shiftState === 'locked' ? '⇧*' : '⇧'}
                  </button>
                  {'zxcvbnm'.split('').map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => dispatchCharacter(key, `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0))}
                      className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] px-0 font-mono text-[11px] text-white cursor-pointer"
                    >
                      {sim.shiftState !== 'off' ? key.toUpperCase() : key}
                    </button>
                  ))}
                  {['{', '}', ';'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => dispatchCharacter(key, key === '{' ? 'BracketLeft' : key === '}' ? 'BracketRight' : 'Semicolon', key === '{' ? 219 : key === '}' ? 221 : 186, key !== ';')}
                      className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] px-0 font-mono text-[11px] text-white cursor-pointer"
                    >
                      {key}
                    </button>
                  ))}
                </div>
                <div className="flex min-w-0 gap-1">
                  <button type="button" onClick={() => setSymbolLayer((layer) => (layer + 1) % 3)} className="h-8 min-w-0 flex-1 rounded bg-[#262626] px-1 font-mono text-[9px] text-[#007ACC] cursor-pointer">
                    {symbolLayer === 0 ? '123/Sym' : symbolLayer === 1 ? 'Symbols' : '123'}
                  </button>
                  <button type="button" onClick={() => dispatchCharacter('(', 'Digit9', 57, true)} className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] font-mono text-[11px] text-white cursor-pointer">(</button>
                  <button type="button" onClick={() => dispatchCharacter(')', 'Digit0', 48, true)} className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] font-mono text-[11px] text-white cursor-pointer">)</button>
                  <button type="button" onClick={() => dispatchKey(' ', 'Space', 32)} className="h-8 min-w-0 flex-[3] rounded bg-[#1A1A1A] px-1 font-mono text-[10px] text-white cursor-pointer">Space</button>
                  <button type="button" onClick={() => dispatchCharacter('/', 'Slash', 191)} className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] font-mono text-[11px] text-white cursor-pointer">/</button>
                  <button type="button" onClick={() => dispatchCharacter('.', 'Period', 190)} className="h-8 min-w-0 flex-1 rounded bg-[#1A1A1A] font-mono text-[11px] text-white cursor-pointer">.</button>
                  <button type="button" aria-label="Hide keyboard" onClick={() => setKeyboardCollapsed(true)} className="h-8 min-w-0 flex-1 rounded bg-[#262626] font-mono text-[11px] text-white cursor-pointer">⌄</button>
                </div>
              </div>
            )}

            {!keyboardCollapsed && keyboardMode === 'system' && (
              <div className="border-t border-[#1C1C1C] bg-[#0B0B0B] px-2 py-2.5 select-none">
                <div className="mb-1 text-center font-mono text-[9px] text-[#8A8A8A]">Android system IME · swipe / voice input</div>
                {['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row, rowIndex) => (
                  <div key={row} className="mb-1 flex justify-center gap-1">
                    {row.split('').map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => dispatchCharacter(key, `Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0))}
                        className="h-8 min-w-[25px] flex-1 rounded bg-[#1A1A1A] font-mono text-[11px] text-white cursor-pointer"
                      >
                        {key}
                      </button>
                    ))}
                    {rowIndex === 2 && (
                      <>
                        <button type="button" onClick={() => dispatchKey(' ', 'Space', 32)} className="h-8 min-w-[70px] rounded bg-[#1A1A1A] px-2 font-mono text-[10px] text-white cursor-pointer">Space</button>
                        <button type="button" onClick={() => dispatchKey('Enter', 'Enter', 13)} className="h-8 rounded bg-white px-2 font-mono text-[10px] text-black cursor-pointer">Return</button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            {keyboardCollapsed && (
              <button
                type="button"
                aria-label="Show coding keyboard"
                onClick={() => {
                  setKeyboardMode('code');
                  setKeyboardCollapsed(false);
                }}
                className="absolute bottom-2 right-2 z-20 rounded-full border border-[#007ACC] bg-[#141414] px-3 py-1 font-mono text-[11px] text-[#007ACC] shadow-lg cursor-pointer"
              >
                ⌃ Show Keyboard
              </button>
            )}

            {/* Slide-Out Multi-ID Account Switcher Drawer */}
            {drawerOpen && (
              <div className="absolute inset-0 z-30 flex bg-black/75">
                <div className="flex h-full w-[75%] max-w-[280px] flex-col border-r border-[#262626] bg-[#0A0A0A] p-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-sm font-bold text-white">
                        Workspace
                      </h2>
                      <p className="text-[9px] text-[#8A8A8A]">
                        {activeProfile.contextId}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close Workspace Drawer"
                      onClick={() => setDrawerOpen(false)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded text-[#A3A3A3] hover:bg-[#1A1A1A] hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2 flex-1 space-y-1 overflow-y-auto">
                    <button
                      type="button"
                      aria-pressed={sim.guestMode}
                      onClick={() => {
                        setSim((prev) => ({
                          ...prev,
                          guestMode: !prev.guestMode,
                          authOverlay: 'none',
                          activeWorkspacePage: 'vscode',
                        }));
                        setDrawerOpen(false);
                      }}
                      className={`flex h-8 w-full items-center justify-between rounded border px-2 text-left font-mono text-[10px] ${
                        sim.guestMode ? 'border-[#007ACC] bg-[#141414] text-[#007ACC]' : 'border-[#2A2A2A] bg-[#141414] text-white'
                      }`}
                    >
                      <span>{sim.guestMode ? 'Exit Guest Mode' : 'Guest Mode · Browse files'}</span>
                      <span>{sim.guestMode ? 'ON' : 'OFF'}</span>
                    </button>
                    <section className="border-b border-[#242424] pb-1">
                      <button
                        type="button"
                        aria-expanded={drawerSections.repos}
                        onClick={() => setDrawerSections((current) => ({ ...current, repos: !current.repos }))}
                        className="flex h-7 w-full items-center justify-between px-1 text-left font-mono text-[10px] font-semibold text-[#D4D4D4]"
                      >
                        <span>Repos &amp; Codespaces</span>
                        <span>{drawerSections.repos ? '⌄' : '›'}</span>
                      </button>
                      {drawerSections.repos && (
                        <div className="space-y-1 px-1 pb-1">
                          <input
                            value={repoInput}
                            onChange={(event) => setRepoInput(event.currentTarget.value)}
                            aria-label="Repository or Codespace"
                            placeholder="owner/repository"
                            className="h-7 w-full rounded border border-[#2A2A2A] bg-black px-2 font-mono text-[10px] text-white placeholder:text-[#737373]"
                          />
                          <div className="flex gap-1">
                            {['github.dev', 'Codespace'].map((target) => (
                              <button
                                key={target}
                                type="button"
                                onClick={() => {
                                  const repo = repoInput.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
                                  if (!repo) return;
                                  setSim((prev) => ({
                                    ...prev,
                                    profiles: prev.profiles.map((profile) =>
                                      profile.id === prev.activeProfileId
                                        ? { ...profile, codespaceUrl: target === 'github.dev' ? `${repo}.github.dev` : `${repo}.app.github.dev` }
                                        : profile
                                    ),
                                  }));
                                  setDrawerOpen(false);
                                }}
                                className="h-6 flex-1 rounded border border-[#2A2A2A] bg-[#141414] text-[9px] text-[#D4D4D4]"
                              >
                                {target}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>

                    <section className="border-b border-[#242424] pb-1">
                      <button
                        type="button"
                        aria-expanded={drawerSections.scale}
                        onClick={() => setDrawerSections((current) => ({ ...current, scale: !current.scale }))}
                        className="flex h-7 w-full items-center justify-between px-1 text-left font-mono text-[10px] font-semibold text-[#D4D4D4]"
                      >
                        <span>Desktop Scale · {sim.uiScalePercent}%</span>
                        <span>{drawerSections.scale ? '⌄' : '›'}</span>
                      </button>
                      {drawerSections.scale && (
                        <div className="flex gap-1 px-1 pb-1">
                          {[65, 75, 85, 100].map((scale) => (
                            <button
                              key={scale}
                              type="button"
                              aria-pressed={sim.uiScalePercent === scale}
                              onClick={() => setSim((prev) => setSimulatorUiScale(prev, scale))}
                              className={`h-6 flex-1 rounded border text-[9px] ${
                                sim.uiScalePercent === scale ? 'border-[#007ACC] text-[#007ACC]' : 'border-[#2A2A2A] text-[#A3A3A3]'
                              }`}
                            >
                              {scale}%
                            </button>
                          ))}
                        </div>
                      )}
                    </section>

                    <section>
                      <button
                        type="button"
                        aria-expanded={drawerSections.containers}
                        onClick={() => setDrawerSections((current) => ({ ...current, containers: !current.containers }))}
                        className="flex h-7 w-full items-center justify-between px-1 text-left font-mono text-[10px] font-semibold text-[#D4D4D4]"
                      >
                        <span>Multi-ID Containers ({sim.profiles.length})</span>
                        <span>{drawerSections.containers ? '⌄' : '›'}</span>
                      </button>
                    </section>

                    {drawerSections.containers && sim.profiles.map((profile) => {
                      const isActive = profile.id === activeProfile.id;
                      const isRenaming = renamingId === profile.id;
                      return (
                        <div
                          key={profile.id}
                          className={`rounded border p-1.5 ${
                            isActive ? 'border-[#007ACC] bg-[#141414]' : 'border-[#242424] bg-black'
                          }`}
                        >
                          {isRenaming ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                aria-label={`Rename ${profile.name}`}
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                className="h-7 flex-1 rounded border border-[#333] bg-black px-2 text-xs text-white focus:border-[#007ACC] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveRename(profile.id)}
                                className="h-7 rounded bg-white px-2 text-[11px] font-semibold text-black cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center justify-between gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSim((prev) => ({
                                    ...prev,
                                    activeProfileId: profile.id,
                                    commandPaletteOpen: false,
                                    copilotInlineOpen: false,
                                    guestMode: false,
                                  }));
                                  setDrawerOpen(false);
                                }}
                                className="truncate text-left text-white hover:text-[#007ACC] cursor-pointer"
                              >
                                <div className={`truncate text-[10px] font-semibold ${isActive ? 'text-[#007ACC]' : 'text-white'}`}>
                                  {profile.name}
                                </div>
                                <div className="truncate font-mono text-[8px] text-[#8A8A8A]">
                                  {profile.linkedGoogleEmail
                                    ? `${profile.linkedGoogleEmail} · ${profile.contextId}`
                                    : `${profile.contextId} · ${profile.githubUser}`}
                                </div>
                              </button>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  aria-label={`Rename ${profile.name}`}
                                  onClick={() => {
                                    setRenamingId(profile.id);
                                    setRenameDraft(profile.name);
                                  }}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8A8A8A] hover:bg-[#1E1E1E] hover:text-white"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${profile.name}`}
                                  disabled={sim.profiles.length <= 1}
                                  onClick={() => setSim((prev) => deleteSimulatedProfile(prev, profile.id))}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8E8E93] hover:bg-[#1E1E1E] disabled:opacity-30"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                  </div>

                  {/* 2. Desktop VS Code UI Scale / Zoom Slider (65% - 100%) */}
                  <div className="mt-3 border-t border-[#2B2B2B] pt-2.5">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-semibold text-[#9D9D9D] uppercase">
                        Desktop VS Code Scale
                      </span>
                      <span className="font-bold text-[#007ACC] tabular-nums">
                        {sim.uiScalePercent}%
                      </span>
                    </div>
                    <input
                      type="range"
                      aria-label="Desktop VS Code UI Scale"
                      min={65}
                      max={100}
                      step={5}
                      value={sim.uiScalePercent}
                      onChange={(e) => setSim((prev) => setSimulatorUiScale(prev, Number(e.target.value)))}
                      className="mt-1.5 w-full accent-[#007ACC] cursor-pointer"
                    />
                    <div className="mt-1 grid grid-cols-4 gap-1">
                      {[65, 75, 85, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setSim((prev) => setSimulatorUiScale(prev, preset))}
                          className={`h-6 rounded border font-mono text-[10px] cursor-pointer tabular-nums ${
                            sim.uiScalePercent === preset
                              ? 'border-[#007ACC] bg-[#1E1E1E] text-[#007ACC]'
                              : 'border-[#2B2B2B] bg-[#141414] text-[#9D9D9D] hover:text-white'
                          }`}
                        >
                          {preset}%
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Multi-ID GitHub Containers */}
                  <div className="mt-3 border-t border-[#2B2B2B] pt-2.5">
                    <div className="font-mono text-[10px] font-semibold text-[#9D9D9D] uppercase">
                      Multi-ID Containers
                    </div>
                    <div className="mt-1.5 space-y-1.5">
                      {sim.profiles.map((profile) => {
                        const isActive = profile.id === activeProfile.id;
                        const isRenaming = renamingId === profile.id;
                        return (
                          <div
                            key={profile.id}
                            className={`rounded border p-2 ${
                              isActive
                                ? 'border-[#007ACC] bg-[#1E1E1E]'
                                : 'border-[#2B2B2B] bg-[#141414]'
                            }`}
                          >
                            {isRenaming ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  aria-label={`Rename ${profile.name}`}
                                  value={renameDraft}
                                  onChange={(e) => setRenameDraft(e.target.value)}
                                  className="h-6 flex-1 rounded border border-[#333] bg-black px-1.5 text-[11px] text-white focus:border-[#007ACC] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveRename(profile.id)}
                                  className="h-6 rounded bg-white px-2 text-[10px] font-semibold text-black cursor-pointer"
                                >
                                  Save
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-start justify-between gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSim((prev) => ({
                                      ...prev,
                                      activeProfileId: profile.id,
                                      activeWorkspacePage: 'vscode',
                                      commandPaletteOpen: false,
                                      copilotInlineOpen: false,
                                    }));
                                    setDrawerOpen(false);
                                  }}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <div
                                    className={`truncate text-[11.5px] font-semibold ${
                                      isActive ? 'text-[#007ACC]' : 'text-white'
                                    }`}
                                  >
                                    {profile.name}
                                  </div>
                                  <div className="truncate font-mono text-[9.5px] text-[#9D9D9D]">
                                    {profile.linkedGoogleEmail
                                      ? `${profile.linkedGoogleEmail} · ${profile.contextId}`
                                      : `${profile.contextId} · ${profile.githubUser}`}
                                  </div>
                                </button>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    aria-label={`Rename ${profile.name}`}
                                    onClick={() => {
                                      setRenamingId(profile.id);
                                      setRenameDraft(profile.name);
                                    }}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#9D9D9D] hover:bg-[#252526] hover:text-white cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${profile.name}`}
                                    disabled={sim.profiles.length <= 1}
                                    onClick={() =>
                                      setSim((prev) => deleteSimulatedProfile(prev, profile.id))
                                    }
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-[#8E8E93] hover:bg-[#252526] disabled:opacity-30 cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        setGooglePickerOpen(true);
                      }}
                      className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded bg-[#007ACC] px-3 text-xs font-semibold text-black hover:bg-white transition-colors cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign in / Pick Google ID</span>
                    </button>

                    <form onSubmit={handleAddProfile} className="mt-2 flex gap-1.5">
                      <input
                        id="new-profile-input"
                        type="text"
                        value={newProfileName}
                        onChange={(e) => {
                          setNewProfileName(e.target.value);
                          setProfileFormError('');
                        }}
                        placeholder="e.g. ID 4 · Staging"
                        className="h-8 flex-1 rounded border border-[#262626] bg-black px-2.5 text-xs text-white placeholder-[#666] focus:border-[#007ACC] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex h-8 items-center gap-1 rounded bg-white px-3 text-xs font-semibold text-black hover:bg-[#007ACC] cursor-pointer"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </form>
                    {profileFormError && (
                      <p className="mt-1 text-[10px] text-[#8E8E93]">{profileFormError}</p>
                    )}
                  </div>

                  {/* 4. Keep-Alive & Auto-Update */}
                  <div className="mt-3 space-y-1.5 border-t border-[#2B2B2B] pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setSim((prev) => ({ ...prev, keepAliveActive: !prev.keepAliveActive }))
                      }
                      className="flex w-full items-center justify-between rounded border border-[#2B2B2B] bg-[#1E1E1E] px-2.5 py-1.5 text-[11px] text-white hover:border-white cursor-pointer"
                    >
                      <span>Keep WebSockets Alive</span>
                      <span
                        className={`font-mono text-[10.5px] font-semibold ${
                          sim.keepAliveActive ? 'text-[#007ACC]' : 'text-[#8E8E93]'
                        }`}
                      >
                        {sim.keepAliveActive ? 'ON' : 'OFF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        setDownloadPercent(0);
                        setUpdateModal('available');
                      }}
                      className="w-full rounded border border-[#262626] bg-black px-3 py-2 text-xs font-medium text-white hover:border-[#007ACC] cursor-pointer"
                    >
                      Check GitHub Releases
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss Drawer Backdrop"
                  className="flex-1"
                  onClick={() => setDrawerOpen(false)}
                />
              </div>
            )}

            {/* Android Credential Manager: Phone Google ID Picker Bottom Sheet */}
            {googlePickerOpen && (
              <div className="absolute inset-0 z-40 flex items-end bg-black/80">
                <div className="w-full rounded-t-2xl border-t border-[#2B2B2B] bg-[#1E1E1E] p-4 shadow-2xl">
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#3A3A3A]" />
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        Choose a Google Account
                      </h3>
                      <p className="mt-0.5 text-[11px] text-[#A3A3A3]">
                        Android Credential Manager · Links email to isolated container
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close Google ID Picker"
                      onClick={() => setGooglePickerOpen(false)}
                      className="text-[#9D9D9D] hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {PHONE_GOOGLE_ACCOUNTS.map((account) => (
                      <button
                        key={account.id}
                        type="button"
                        onClick={() => handleSelectGoogleAccount(account)}
                        className="flex w-full items-center gap-3 rounded-lg border border-[#242424] bg-black p-2.5 text-left hover:border-[#007ACC] transition-colors cursor-pointer"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1C1C1C] font-display text-xs font-bold text-[#007ACC]">
                          {account.displayName.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-white">
                            {account.displayName}
                          </div>
                          <div className="truncate font-mono text-[10.5px] text-[#9D9D9D]">
                            {account.email}
                          </div>
                        </div>
                        {account.hasPasskey && (
                          <span className="shrink-0 font-mono text-[10px] text-[#007ACC]">
                            Passkey
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setGooglePickerOpen(false)}
                    className="mt-3 h-8 w-full rounded border border-[#2B2B2B] text-xs font-medium text-[#A3A3A3] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* In-App GitHub Releases Auto-Update Modal */}
            {updateModal !== 'closed' && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85 p-4">
                <div className="w-full rounded-lg border border-[#2B2B2B] bg-[#1E1E1E] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        Update Available: v1.2.0
                      </h3>
                      <p className="mt-0.5 font-mono text-[11px] text-[#007ACC]">
                        Current v{config.versionName} → Latest v1.2.0
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close Update Dialog"
                      onClick={() => setUpdateModal('closed')}
                      className="text-[#9D9D9D] hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 rounded border border-[#2B2B2B] bg-black p-2.5 font-mono text-[11px] leading-4 text-[#A3A3A3]">
                    <div>GET /repos/{config.githubOwner}/{config.githubRepo}/releases/latest</div>
                    <div className="mt-2 text-[#D4D4D4]">
                      • True Immersive Sticky Fullscreen (shortEdges)
                      <br />• Desktop VS Code UI Scale (65%–100%) + Split Panes
                      <br />• Drawer Repo &amp; Codespace Picker + Quick Open
                    </div>
                  </div>

                  {(updateModal === 'downloading' || updateModal === 'ready') && (
                    <div className="mt-3">
                      <div className="h-1.5 w-full overflow-hidden rounded bg-black">
                        <div
                          className="h-full bg-[#007ACC] transition-all duration-150"
                          style={{ width: `${downloadPercent}%` }}
                        />
                      </div>
                      <p className="mt-1.5 font-mono text-[11px] text-[#A3A3A3] tabular-nums">
                        {updateModal === 'ready'
                          ? 'APK verified · Ready for FileProvider install intent'
                          : `Downloading CodeGecko-v1.2.0.apk · ${downloadPercent}%`}
                      </p>
                    </div>
                  )}

                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setUpdateModal('closed')}
                      className="h-8 rounded border border-[#2B2B2B] px-3 text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Later
                    </button>
                    {updateModal === 'available' && (
                      <button
                        type="button"
                        onClick={handleStartUpdateDownload}
                        className="h-8 rounded bg-white px-3 text-xs font-semibold text-black hover:bg-[#007ACC] cursor-pointer"
                      >
                        Download &amp; Install
                      </button>
                    )}
                    {updateModal === 'ready' && (
                      <button
                        type="button"
                        onClick={() => setUpdateModal('closed')}
                        className="h-8 rounded bg-[#007ACC] px-3 text-xs font-semibold text-black cursor-pointer"
                      >
                        Launch Installer
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Native Runtime Inspector & Clipboard Bridge */}
        <div className="lg:col-span-7 space-y-6">
          {/* Active Container Summary */}
          <div className="rounded-lg border border-[#2B2B2B] bg-[#070707] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-white">
                Active Isolated GeckoView Session
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="text-xs font-medium text-[#007ACC] hover:underline cursor-pointer"
              >
                Open Repo Picker / Scale / Containers ({sim.profiles.length})
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#1C1C1C] pt-4 text-xs">
              <div>
                <div className="text-[#8A8A8A]">Profile Container</div>
                <div className="mt-1 font-mono text-white">{activeProfile.name}</div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">GeckoSessionSettings.contextId</div>
                <div className="mt-1 font-mono text-[#007ACC]">{activeProfile.contextId}</div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Desktop Viewport &amp; UI Scale</div>
                <div className="mt-1 font-mono text-white tabular-nums">
                  VIEWPORT_MODE_DESKTOP · {sim.uiScalePercent}% · {sim.immersiveFullscreen ? 'Immersive shortEdges' : 'System Bars'}
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Linked Google ID (Credential Manager)</div>
                <div className="mt-1 font-mono text-white">
                  {activeProfile.linkedGoogleEmail ?? 'Unlinked · Tap Pick Google ID'}
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Autofill &amp; WebAuthn Passkeys</div>
                <div className="mt-1 font-mono text-[#007ACC]">
                  Autofill.Session + FIDO2 Passkeys ON
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Foreground Service / WakeLock</div>
                <div className="mt-1 flex items-center gap-2 font-mono">
                  <Shield
                    className={`h-3.5 w-3.5 ${
                      sim.keepAliveActive ? 'text-[#007ACC]' : 'text-[#8E8E93]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={sim.keepAliveActive ? 'text-[#007ACC]' : 'text-[#8E8E93]'}>
                    {sim.keepAliveActive ? 'Active (PARTIAL_WAKE_LOCK + WifiLock)' : 'Inactive'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Native Android Clipboard Bridge */}
          <div className="rounded-lg border border-[#2B2B2B] bg-[#070707] p-5">
            <h2 className="font-display text-base font-semibold text-white">
              Android Clipboard Bridge
            </h2>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Edit text on the simulated Android <code className="font-mono text-white">ClipboardManager</code> and inject it directly into desktop VS Code or xterm via the built-in WebExtension Port.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Android clipboard text"
                value={sim.androidClipboard}
                onChange={(e) =>
                  setSim((prev) => ({ ...prev, androidClipboard: e.target.value }))
                }
                className="h-9 flex-1 rounded-md border border-[#262626] bg-black px-3 font-mono text-xs text-white focus:border-[#007ACC] focus:outline-none"
              />
              <button
                type="button"
                disabled={sim.guestMode}
                onClick={() => setSim((prev) => pasteClipboardIntoActive(prev))}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-white px-4 text-xs font-semibold text-black whitespace-nowrap hover:bg-[#007ACC] transition-colors disabled:opacity-40 cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Push to Codespace</span>
              </button>
            </div>
          </div>

          {/* Live WebExtension Port & KeyboardEvent Log */}
          <div className="rounded-lg border border-[#2B2B2B] bg-[#070707] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Dispatched KeyboardEvent &amp; Bridge Stream
              </h2>
              <span className="font-mono text-xs text-[#8A8A8A] tabular-nums">
                {sim.eventLog.length} events
              </span>
            </div>

            {sim.eventLog.length === 0 ? (
              <p className="mt-4 border-t border-[#1C1C1C] pt-4 text-xs text-[#8A8A8A]">
                Tap Explorer (Ctrl+Shift+E), Split (Ctrl+\), Sidebar (Ctrl+B), Terminal (Ctrl+`), Palette (Ctrl+Shift+P), or open the Repo &amp; Scale Drawer to inspect live GeckoView Port payloads.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto border-t border-[#1C1C1C] pt-3">
                <table className="w-full text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[#1E1E1E] text-[11px] text-[#737373]">
                      <th className="pb-2 pr-3 font-normal">Time</th>
                      <th className="pb-2 pr-3 font-normal">Key / Code</th>
                      <th className="pb-2 pr-3 font-normal">Modifiers</th>
                      <th className="pb-2 font-normal">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#141414]">
                    {sim.eventLog.map((evt) => {
                      const mods = [
                        evt.ctrlKey ? 'Ctrl' : '',
                        evt.altKey ? 'Alt' : '',
                        evt.shiftKey ? 'Shift' : '',
                      ]
                        .filter(Boolean)
                        .join('+');
                      return (
                        <tr key={evt.id}>
                          <td className="py-2 pr-3 text-[#737373] tabular-nums">
                            {evt.timestamp}
                          </td>
                          <td className="py-2 pr-3 text-white">
                            {evt.key} <span className="text-[#666]">({evt.code})</span>
                          </td>
                          <td className="py-2 pr-3 text-[#007ACC]">{mods || 'none'}</td>
                          <td className="py-2 text-[#D4D4D4]">{evt.actionSummary}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
