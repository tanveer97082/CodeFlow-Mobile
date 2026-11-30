import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Download,
  Fingerprint,
  Keyboard,
  KeyRound,
  Menu,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Sparkles,
  Terminal,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  addSimulatedProfile,
  createInitialSimulatorState,
  cycleModifier,
  cycleViewMode,
  deleteSimulatedProfile,
  dispatchToolbarKey,
  getActiveProfile,
  pasteClipboardIntoActive,
  PHONE_GOOGLE_ACCOUNTS,
  PhoneGoogleAccount,
  renameSimulatedProfile,
  selectPhoneGoogleAccount,
  SimulatorState,
} from '../utils/simulatorLogic';
import { ProjectConfig } from '../project/types';

interface MobileSimulatorProps {
  config: ProjectConfig;
}

const SYMBOLS: { label: string; code: string; keyCode: number }[] = [
  { label: '{', code: 'BracketLeft', keyCode: 219 },
  { label: '}', code: 'BracketRight', keyCode: 221 },
  { label: '[', code: 'BracketLeft', keyCode: 219 },
  { label: ']', code: 'BracketRight', keyCode: 221 },
  { label: '(', code: 'Digit9', keyCode: 57 },
  { label: ')', code: 'Digit0', keyCode: 48 },
  { label: ';', code: 'Semicolon', keyCode: 186 },
  { label: '/', code: 'Slash', keyCode: 191 },
];

export function MobileSimulator({ config }: MobileSimulatorProps) {
  const [sim, setSim] = useState<SimulatorState>(() => createInitialSimulatorState());
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [profileFormError, setProfileFormError] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [updateModal, setUpdateModal] = useState<'closed' | 'available' | 'downloading' | 'ready'>('closed');
  const [downloadPercent, setDownloadPercent] = useState(0);
  const [googlePickerOpen, setGooglePickerOpen] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');

  const activeProfile = getActiveProfile(sim);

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

  const viewModeLabel =
    sim.viewMode === 'code' ? 'Code' : sim.viewMode === 'terminal' ? 'Term' : 'Full';

  const activeAddressUrl =
    sim.authOverlay === 'github-login'
      ? 'github.com/login'
      : sim.authOverlay === 'google-oauth-popup'
        ? 'accounts.google.com/o/oauth2/v2/auth'
        : activeProfile.codespaceUrl;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#242424] pb-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            Interactive Android Device Prototype
          </h1>
          <p className="mt-1 text-sm text-[#A3A3A3]">
            Test Phone Google ID Picker, Android Autofill &amp; WebAuthn Passkeys, isolated GeckoView <code className="font-mono text-white">contextId</code> containers, native CodingToolbar shortcuts, and auto-update.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGooglePickerOpen(true)}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-[#FF4D00] px-3 text-xs font-semibold text-black whitespace-nowrap hover:bg-white transition-colors cursor-pointer"
          >
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pick Google ID</span>
          </button>
          <button
            type="button"
            onClick={() => setSim((prev) => ({ ...prev, softKeyboardOpen: !prev.softKeyboardOpen }))}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#262626] bg-[#0B0B0B] px-3 text-xs font-medium text-white whitespace-nowrap hover:border-white transition-colors cursor-pointer"
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{sim.softKeyboardOpen ? 'Hide Keyboard' : 'Show Keyboard'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDownloadPercent(0);
              setUpdateModal('available');
            }}
            className="inline-flex h-9 items-center gap-2 rounded-md border border-[#262626] bg-[#0B0B0B] px-3 text-xs font-medium text-white whitespace-nowrap hover:border-[#FF4D00] transition-colors cursor-pointer"
          >
            <Download className="h-3.5 w-3.5 text-[#FF4D00]" aria-hidden="true" />
            <span>Test Auto-Update</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
        {/* Left: High-Contrast OLED Android Handset */}
        <div className="lg:col-span-5 flex justify-center">
          <div className="relative w-full max-w-[392px] overflow-hidden rounded-[28px] border-2 border-[#2A2A2A] bg-black shadow-2xl">
            {/* Android System Status Bar */}
            {sim.viewMode !== 'fullscreen' && (
              <div className="flex h-7 items-center justify-between bg-black px-5 font-mono text-[11px] text-[#A3A3A3]">
                <span className="tabular-nums">09:41</span>
                <div className="flex items-center gap-2.5">
                  {sim.keepAliveActive && (
                    <span className="text-[#22C55E] font-medium">WakeLock ON</span>
                  )}
                  <span>5G</span>
                  <span className="tabular-nums">94%</span>
                </div>
              </div>
            )}

            {/* MainActivity Compact Top Bar */}
            {sim.viewMode !== 'fullscreen' && (
              <div className="flex h-11 items-center gap-2 border-b border-[#242424] bg-black px-2.5">
                <button
                  type="button"
                  aria-label="Open Multi-ID Account Switcher"
                  onClick={() => setDrawerOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A2A2A] bg-[#0F0F0F] px-2.5 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:border-[#FF4D00] transition-colors cursor-pointer"
                >
                  <Menu className="h-3.5 w-3.5 text-[#FF4D00]" aria-hidden="true" />
                  <span className="max-w-[96px] truncate">{activeProfile.name}</span>
                </button>

                <div className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#8A8A8A]">
                  {activeAddressUrl}
                </div>

                <button
                  type="button"
                  aria-label="Cycle View Mode"
                  onClick={() => setSim((prev) => ({ ...prev, viewMode: cycleViewMode(prev.viewMode) }))}
                  className="h-8 rounded px-2 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-[#171717] cursor-pointer"
                >
                  {viewModeLabel}
                </button>

                <button
                  type="button"
                  aria-label="Reload Codespace session"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, {
                        key: 'F5',
                        code: 'F5',
                        keyCode: 116,
                      })
                    )
                  }
                  className="inline-flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] hover:bg-[#171717] hover:text-white cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* GeckoView Codespaces Viewport */}
            <div className="relative flex h-[390px] flex-col bg-[#050505]">
              {sim.viewMode === 'fullscreen' && (
                <button
                  type="button"
                  onClick={() => setSim((prev) => ({ ...prev, viewMode: 'code' }))}
                  className="absolute right-2.5 top-2.5 z-20 rounded border border-[#2E2E2E] bg-black/90 px-2.5 py-1 text-[11px] font-medium text-white hover:border-[#FF4D00] cursor-pointer"
                >
                  Exit Full
                </button>
              )}

              {/* Command Palette Overlay (Ctrl+Shift+P) */}
              {sim.commandPaletteOpen && (
                <div className="absolute inset-x-3 top-3 z-20 rounded-lg border border-[#FF4D00] bg-[#0B0B0B] p-2.5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-[#242424] pb-1.5">
                    <span className="font-mono text-xs text-white">&gt; Command Palette</span>
                    <button
                      type="button"
                      aria-label="Close Command Palette"
                      onClick={() => setSim((prev) => ({ ...prev, commandPaletteOpen: false }))}
                      className="text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-[#D4D4D4]">
                    <li className="rounded bg-[#1A1A1A] px-2 py-1 text-white">GitHub Copilot: Open Inline Chat</li>
                    <li className="px-2 py-1">Codespaces: Rebuild Container</li>
                    <li className="px-2 py-1">Terminal: Focus Integrated Terminal</li>
                  </ul>
                </div>
              )}

              {/* GitHub Login + Android Autofill + WebAuthn Passkey Overlay */}
              {sim.authOverlay === 'github-login' && (
                <div className="absolute inset-0 z-25 flex flex-col justify-between overflow-y-auto bg-[#060606] p-4">
                  <div>
                    <div className="flex items-center justify-between border-b border-[#222] pb-2.5">
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          Sign in to GitHub
                        </div>
                        <div className="font-mono text-[10px] text-[#8A8A8A]">
                          Container: {activeProfile.contextId}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Return to Codespace"
                        onClick={() => setSim((prev) => ({ ...prev, authOverlay: 'none' }))}
                        className="text-[#8A8A8A] hover:text-white cursor-pointer"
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
                          className="mt-1 h-8 w-full rounded border border-[#2E2E2E] bg-black px-2.5 font-mono text-xs text-white focus:border-[#FF4D00] focus:outline-none"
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
                          className="mt-1 h-8 w-full rounded border border-[#2E2E2E] bg-black px-2.5 font-mono text-xs text-white placeholder-[#555] focus:border-[#FF4D00] focus:outline-none"
                        />
                      </div>

                      {/* Android Autofill / Google Password Manager Suggestion Bar */}
                      {sim.autofillBannerVisible ? (
                        <div className="flex items-center justify-between gap-2 rounded border border-[#FF4D00]/70 bg-[#120A07] px-2.5 py-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                              <KeyRound className="h-3.5 w-3.5 text-[#FF4D00] shrink-0" aria-hidden="true" />
                              <span className="truncate">Google Password Manager</span>
                            </div>
                            <div className="truncate font-mono text-[10px] text-[#A3A3A3]">
                              Saved login + 2FA TOTP for {sim.loginEmailInput}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={handleAutofillCredentials}
                            className="h-7 shrink-0 rounded bg-[#FF4D00] px-2.5 text-[11px] font-semibold text-black hover:bg-white cursor-pointer"
                          >
                            Autofill
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[#22C55E]">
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
                        className="h-8 w-full rounded bg-white text-xs font-semibold text-black hover:bg-[#FF4D00] transition-colors cursor-pointer"
                      >
                        Sign in to Codespace
                      </button>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={handleCompletePasskeyAuth}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#2E2E2E] bg-[#111] px-2 text-[11px] font-medium text-white hover:border-[#22C55E] cursor-pointer"
                        >
                          <Fingerprint className="h-3.5 w-3.5 text-[#22C55E]" aria-hidden="true" />
                          <span>Passkey</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenGoogleOAuthPopup}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded border border-[#2E2E2E] bg-[#111] px-2 text-[11px] font-medium text-white hover:border-[#FF4D00] cursor-pointer"
                        >
                          <UserCheck className="h-3.5 w-3.5 text-[#FF4D00]" aria-hidden="true" />
                          <span>Continue w/ Google</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 border-t border-[#1E1E1E] pt-2 font-mono text-[10px] text-[#737373]">
                    WebAuthn enabled · Android AutofillManager bridged
                  </div>
                </div>
              )}

              {/* accounts.google.com OAuth Popup Overlay (onNewSession) */}
              {sim.authOverlay === 'google-oauth-popup' && (
                <div className="absolute inset-0 z-25 flex flex-col justify-between bg-[#080808] p-4">
                  <div>
                    <div className="flex items-center justify-between border-b border-[#242424] pb-2.5">
                      <div>
                        <div className="font-display text-sm font-bold text-white">
                          Google OAuth Popup
                        </div>
                        <div className="font-mono text-[10px] text-[#22C55E]">
                          200 OK · Clean Desktop Chrome UA (no 403)
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Back to GitHub Login"
                        onClick={() => setSim((prev) => ({ ...prev, authOverlay: 'github-login' }))}
                        className="text-[#8A8A8A] hover:text-white cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 space-y-2.5 rounded border border-[#242424] bg-black p-3">
                      <div className="text-xs font-medium text-white">
                        Sign in to GitHub with Google
                      </div>
                      <div className="font-mono text-[11px] text-[#D4D4D4]">
                        {sim.loginEmailInput || activeProfile.linkedGoogleEmail || 'alex.chen@gmail.com'}
                      </div>
                      <div className="border-t border-[#1E1E1E] pt-2 font-mono text-[10px] leading-4 text-[#8A8A8A]">
                        <div>onNewSession contextId: <span className="text-[#FF4D00]">{activeProfile.contextId}</span></div>
                        <div>UA: Mozilla/5.0 (X11; Linux x86_64) Chrome/136.0.0.0</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSim((prev) => ({ ...prev, authOverlay: 'github-login' }))}
                      className="h-8 rounded border border-[#262626] px-3 text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="button"
                      onClick={handleCompleteOAuthReturn}
                      className="h-8 rounded bg-[#FF4D00] px-3 text-xs font-semibold text-black hover:bg-white cursor-pointer"
                    >
                      Continue to Codespace
                    </button>
                  </div>
                </div>
              )}

              {/* Copilot Inline Chat Overlay (Ctrl+I) */}
              {sim.copilotInlineOpen && (
                <div className="absolute inset-x-3 top-14 z-20 rounded-lg border border-white bg-black p-2.5">
                  <div className="flex items-center justify-between text-xs font-medium text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[#FF4D00]" aria-hidden="true" />
                      <span>Copilot Inline · {activeProfile.githubUser}</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close Copilot Inline"
                      onClick={() => setSim((prev) => ({ ...prev, copilotInlineOpen: false }))}
                      className="text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-[#A3A3A3]">
                    Ask Copilot to refactor {activeProfile.activeFile} using Desktop UA session...
                  </p>
                </div>
              )}

              {/* VS Code Editor Pane (hidden in full Terminal Mode) */}
              {sim.viewMode !== 'terminal' && (
                <div className="flex flex-1 min-h-0 flex-col">
                  {/* VS Code File Tab Bar */}
                  <div className="flex h-8 items-center justify-between border-b border-[#1E1E1E] bg-[#0B0B0B] px-3 font-mono text-[11px]">
                    <span className="text-white font-medium">{activeProfile.activeFile}</span>
                    <span className="text-[#737373]">
                      {activeProfile.githubUser} · Desktop UA
                    </span>
                  </div>

                  {/* Monaco Editor Surface */}
                  <div className="flex flex-1 min-h-0">
                    <div className="flex-1 overflow-auto p-3 font-mono text-[11.5px] leading-5 text-[#E5E5E5]">
                      {activeProfile.editorContent.split('\n').map((line, i) => (
                        <div key={i} className="flex gap-3">
                          <span className="w-5 select-none text-right text-[#525252] tabular-nums shrink-0">
                            {i + 1}
                          </span>
                          <span className="whitespace-pre">{line || ' '}</span>
                        </div>
                      ))}
                    </div>

                    {/* Copilot Chat Sidebar (Ctrl+Alt+I) */}
                    {sim.copilotChatOpen && (
                      <div className="w-36 border-l border-[#242424] bg-[#090909] p-2.5 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-white">Copilot Chat</span>
                            <button
                              type="button"
                              aria-label="Close Copilot Chat Sidebar"
                              onClick={() => setSim((prev) => ({ ...prev, copilotChatOpen: false }))}
                              className="text-[#8A8A8A] hover:text-white cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                          <p className="mt-2 text-[10.5px] leading-4 text-[#A3A3A3]">
                            Context attached: {activeProfile.activeFile}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] text-[#FF4D00]">Ctrl+Alt+I</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Integrated Terminal Pane */}
              {(sim.terminalOpen || sim.viewMode === 'terminal') && (
                <div
                  className={`border-t border-[#242424] bg-black p-2.5 font-mono text-[11px] ${
                    sim.viewMode === 'terminal' ? 'flex-1 overflow-auto' : 'h-28 overflow-auto'
                  }`}
                >
                  <div className="mb-1 flex items-center justify-between text-[10px] text-[#8A8A8A]">
                    <span className="inline-flex items-center gap-1 text-white">
                      <Terminal className="h-3 w-3 text-[#FF4D00]" aria-hidden="true" />
                      <span>bash · {activeProfile.contextId}</span>
                    </span>
                    <span>{sim.viewMode === 'terminal' ? 'Terminal Mode (100vh)' : 'Panel'}</span>
                  </div>
                  {activeProfile.terminalLines.map((line, i) => (
                    <div key={i} className="leading-4 text-[#D4D4D4] break-all">
                      {line}
                    </div>
                  ))}
                </div>
              )}

              {/* VS Code Compact Status Bar (hidden in Full Screen) */}
              {sim.viewMode !== 'fullscreen' && (
                <div className="flex h-5 items-center justify-between border-t border-[#1E1E1E] bg-[#0B0B0B] px-3 font-mono text-[10px] text-[#8A8A8A]">
                  <span>main · Copilot Ready</span>
                  <span>{activeProfile.cookieHash}</span>
                </div>
              )}
            </div>

            {/* Native CodingToolbarView pinned directly above Soft Keyboard */}
            <div className="border-t border-[#262626] bg-black px-1.5 py-1.5">
              {/* Row 1: One-tap Shortcuts */}
              <div className="flex items-center gap-1 overflow-x-auto pb-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, {
                        key: 'P',
                        code: 'KeyP',
                        keyCode: 80,
                        ctrlKey: true,
                        shiftKey: true,
                      })
                    )
                  }
                  className="h-8 rounded border border-[#262626] bg-[#141414] px-2.5 font-mono text-[11px] font-medium text-[#FF4D00] whitespace-nowrap shrink-0 hover:border-[#FF4D00] cursor-pointer"
                >
                  Cmd Palette
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, {
                        key: '`',
                        code: 'Backquote',
                        keyCode: 192,
                        ctrlKey: true,
                      })
                    )
                  }
                  className="h-8 rounded border border-[#262626] bg-[#141414] px-2.5 font-mono text-[11px] text-white whitespace-nowrap shrink-0 hover:border-white cursor-pointer"
                >
                  Terminal
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, {
                        key: 'i',
                        code: 'KeyI',
                        keyCode: 73,
                        ctrlKey: true,
                      })
                    )
                  }
                  className="h-8 rounded border border-[#262626] bg-[#141414] px-2.5 font-mono text-[11px] font-medium text-[#FF4D00] whitespace-nowrap shrink-0 hover:border-[#FF4D00] cursor-pointer"
                >
                  Copilot
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, {
                        key: 'i',
                        code: 'KeyI',
                        keyCode: 73,
                        ctrlKey: true,
                        altKey: true,
                      })
                    )
                  }
                  className="h-8 rounded border border-[#262626] bg-[#141414] px-2.5 font-mono text-[11px] text-white whitespace-nowrap shrink-0 hover:border-white cursor-pointer"
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => setSim((prev) => pasteClipboardIntoActive(prev))}
                  className="h-8 rounded border border-[#262626] bg-[#141414] px-2.5 font-mono text-[11px] text-white whitespace-nowrap shrink-0 hover:border-white cursor-pointer"
                >
                  Paste
                </button>
              </div>

              {/* Row 2: Modifiers, Esc, Tab, Arrows, Coding Symbols */}
              <div className="flex items-center gap-1 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setSim((prev) => ({ ...prev, ctrlState: cycleModifier(prev.ctrlState) }))}
                  className={`h-8 min-w-[40px] rounded px-2 font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    sim.ctrlState !== 'off'
                      ? 'bg-[#FF4D00] text-black'
                      : 'border border-[#262626] bg-[#141414] text-white'
                  }`}
                >
                  {sim.ctrlState === 'locked' ? 'Ctrl*' : 'Ctrl'}
                </button>
                <button
                  type="button"
                  onClick={() => setSim((prev) => ({ ...prev, altState: cycleModifier(prev.altState) }))}
                  className={`h-8 min-w-[40px] rounded px-2 font-mono text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    sim.altState !== 'off'
                      ? 'bg-[#FF4D00] text-black'
                      : 'border border-[#262626] bg-[#141414] text-white'
                  }`}
                >
                  {sim.altState === 'locked' ? 'Alt*' : 'Alt'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, { key: 'Escape', code: 'Escape', keyCode: 27 })
                    )
                  }
                  className="h-8 min-w-[36px] rounded border border-[#262626] bg-[#141414] px-2 font-mono text-[11px] text-white shrink-0 hover:border-white cursor-pointer"
                >
                  Esc
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSim((prev) =>
                      dispatchToolbarKey(prev, { key: 'Tab', code: 'Tab', keyCode: 9 })
                    )
                  }
                  className="h-8 min-w-[36px] rounded border border-[#262626] bg-[#141414] px-2 font-mono text-[11px] text-white shrink-0 hover:border-white cursor-pointer"
                >
                  Tab
                </button>

                {[
                  { label: '←', key: 'ArrowLeft', keyCode: 37 },
                  { label: '↑', key: 'ArrowUp', keyCode: 38 },
                  { label: '↓', key: 'ArrowDown', keyCode: 40 },
                  { label: '→', key: 'ArrowRight', keyCode: 39 },
                ].map((arrow) => (
                  <button
                    key={arrow.key}
                    type="button"
                    aria-label={arrow.key}
                    onClick={() =>
                      setSim((prev) =>
                        dispatchToolbarKey(prev, {
                          key: arrow.key,
                          code: arrow.key,
                          keyCode: arrow.keyCode,
                        })
                      )
                    }
                    className="h-8 w-8 rounded border border-[#262626] bg-[#141414] font-mono text-xs text-white shrink-0 hover:border-white cursor-pointer"
                  >
                    {arrow.label}
                  </button>
                ))}

                {SYMBOLS.map((sym) => (
                  <button
                    key={sym.label}
                    type="button"
                    aria-label={`Insert ${sym.label}`}
                    onClick={() =>
                      setSim((prev) =>
                        dispatchToolbarKey(prev, {
                          key: sym.label,
                          code: sym.code,
                          keyCode: sym.keyCode,
                        })
                      )
                    }
                    className="h-8 w-8 rounded border border-[#262626] bg-[#141414] font-mono text-xs text-white shrink-0 hover:border-white cursor-pointer"
                  >
                    {sym.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Simulated Android Soft Keyboard (IME) */}
            {sim.softKeyboardOpen && (
              <div className="border-t border-[#1C1C1C] bg-[#0B0B0B] px-2 py-2.5 select-none">
                <div className="grid grid-cols-10 gap-1 mb-1">
                  {'qwertyuiop'.split('').map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setSim((prev) =>
                          dispatchToolbarKey(prev, {
                            key: k,
                            code: `Key${k.toUpperCase()}`,
                            keyCode: k.toUpperCase().charCodeAt(0),
                          })
                        )
                      }
                      className="h-8 rounded bg-[#1A1A1A] font-mono text-xs text-white hover:bg-[#2A2A2A] cursor-pointer"
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-9 gap-1 px-3 mb-1">
                  {'asdfghjkl'.split('').map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setSim((prev) =>
                          dispatchToolbarKey(prev, {
                            key: k,
                            code: `Key${k.toUpperCase()}`,
                            keyCode: k.toUpperCase().charCodeAt(0),
                          })
                        )
                      }
                      className="h-8 rounded bg-[#1A1A1A] font-mono text-xs text-white hover:bg-[#2A2A2A] cursor-pointer"
                    >
                      {k}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-center gap-1.5 px-6">
                  <button
                    type="button"
                    onClick={() =>
                      setSim((prev) =>
                        dispatchToolbarKey(prev, { key: ' ', code: 'Space', keyCode: 32 })
                      )
                    }
                    className="h-8 flex-1 rounded bg-[#1A1A1A] text-[11px] text-[#A3A3A3] hover:bg-[#2A2A2A] cursor-pointer"
                  >
                    space
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSim((prev) =>
                        dispatchToolbarKey(prev, { key: 'Enter', code: 'Enter', keyCode: 13 })
                      )
                    }
                    className="h-8 rounded bg-white px-4 text-[11px] font-semibold text-black hover:bg-[#FF4D00] cursor-pointer"
                  >
                    return
                  </button>
                </div>
              </div>
            )}

            {/* Slide-Out Multi-ID Account Switcher Drawer */}
            {drawerOpen && (
              <div className="absolute inset-0 z-30 flex bg-black/75">
                <div className="flex h-full w-[82%] flex-col border-r border-[#262626] bg-[#0A0A0A] p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-base font-bold text-white">
                        GitHub Containers
                      </h2>
                      <p className="text-[11px] text-[#8A8A8A]">
                        Isolated GeckoView contextId storage
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close Account Drawer"
                      onClick={() => setDrawerOpen(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded text-[#A3A3A3] hover:bg-[#1A1A1A] hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 flex-1 space-y-2 overflow-y-auto">
                    {sim.profiles.map((profile) => {
                      const isActive = profile.id === activeProfile.id;
                      const isRenaming = renamingId === profile.id;
                      return (
                        <div
                          key={profile.id}
                          className={`rounded-md border p-2.5 ${
                            isActive
                              ? 'border-[#FF4D00] bg-[#141414]'
                              : 'border-[#242424] bg-black'
                          }`}
                        >
                          {isRenaming ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                aria-label={`Rename ${profile.name}`}
                                value={renameDraft}
                                onChange={(e) => setRenameDraft(e.target.value)}
                                className="h-7 flex-1 rounded border border-[#333] bg-black px-2 text-xs text-white focus:border-[#FF4D00] focus:outline-none"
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
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setSim((prev) => ({
                                    ...prev,
                                    activeProfileId: profile.id,
                                    commandPaletteOpen: false,
                                    copilotInlineOpen: false,
                                  }));
                                  setDrawerOpen(false);
                                }}
                                className="min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <div
                                  className={`truncate text-xs font-semibold ${
                                    isActive ? 'text-[#FF4D00]' : 'text-white'
                                  }`}
                                >
                                  {profile.name}
                                </div>
                                <div className="truncate font-mono text-[10px] text-[#8A8A8A]">
                                  {profile.linkedGoogleEmail
                                    ? `${profile.linkedGoogleEmail} · ${profile.contextId}`
                                    : `${profile.contextId} · ${profile.githubUser}`}
                                </div>
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Rename ${profile.name}`}
                                  onClick={() => {
                                    setRenamingId(profile.id);
                                    setRenameDraft(profile.name);
                                  }}
                                  className="inline-flex h-7 w-7 items-center justify-center rounded text-[#8A8A8A] hover:bg-[#1E1E1E] hover:text-white cursor-pointer"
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
                                  className="inline-flex h-7 w-7 items-center justify-center rounded text-[#EF4444] hover:bg-[#1E1E1E] disabled:opacity-30 cursor-pointer"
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

                  {/* Sign in / Pick Phone Google ID (Credential Manager) */}
                  <div className="mt-3 border-t border-[#242424] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false);
                        setGooglePickerOpen(true);
                      }}
                      className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded bg-[#FF4D00] px-3 text-xs font-semibold text-black hover:bg-white transition-colors cursor-pointer"
                    >
                      <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sign in / Pick Google ID</span>
                    </button>
                  </div>

                  {/* Add New Isolated Profile Form */}
                  <form onSubmit={handleAddProfile} className="mt-3 border-t border-[#242424] pt-3">
                    <label htmlFor="new-profile-input" className="block text-[11px] font-medium text-white">
                      Add Account Container
                    </label>
                    <div className="mt-1.5 flex gap-1.5">
                      <input
                        id="new-profile-input"
                        type="text"
                        value={newProfileName}
                        onChange={(e) => {
                          setNewProfileName(e.target.value);
                          setProfileFormError('');
                        }}
                        placeholder="e.g. ID 4 · Staging"
                        className="h-8 flex-1 rounded border border-[#262626] bg-black px-2.5 text-xs text-white placeholder-[#666] focus:border-[#FF4D00] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="inline-flex h-8 items-center gap-1 rounded bg-white px-3 text-xs font-semibold text-black hover:bg-[#FF4D00] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </div>
                    {profileFormError && (
                      <p className="mt-1 text-[11px] text-[#EF4444]">{profileFormError}</p>
                    )}
                  </form>

                  {/* Keep-Alive & Auto-Update Controls inside Drawer */}
                  <div className="mt-3 space-y-2 border-t border-[#242424] pt-3">
                    <button
                      type="button"
                      onClick={() =>
                        setSim((prev) => ({ ...prev, keepAliveActive: !prev.keepAliveActive }))
                      }
                      className="flex w-full items-center justify-between rounded border border-[#262626] bg-black px-3 py-2 text-xs text-white hover:border-white cursor-pointer"
                    >
                      <span>Keep WebSockets Alive</span>
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          sim.keepAliveActive ? 'text-[#22C55E]' : 'text-[#737373]'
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
                      className="w-full rounded border border-[#262626] bg-black px-3 py-2 text-xs font-medium text-white hover:border-[#FF4D00] cursor-pointer"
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
                <div className="w-full rounded-t-2xl border-t border-[#2E2E2E] bg-[#0B0B0B] p-4 shadow-2xl">
                  <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#333]" />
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
                      className="text-[#8A8A8A] hover:text-white cursor-pointer"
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
                        className="flex w-full items-center gap-3 rounded-lg border border-[#242424] bg-black p-2.5 text-left hover:border-[#FF4D00] transition-colors cursor-pointer"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1C1C1C] font-display text-xs font-bold text-[#FF4D00]">
                          {account.displayName.charAt(0)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-semibold text-white">
                            {account.displayName}
                          </div>
                          <div className="truncate font-mono text-[10.5px] text-[#8A8A8A]">
                            {account.email}
                          </div>
                        </div>
                        {account.hasPasskey && (
                          <span className="shrink-0 font-mono text-[10px] text-[#22C55E]">
                            Passkey
                          </span>
                        )}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setGooglePickerOpen(false)}
                    className="mt-3 h-8 w-full rounded border border-[#262626] text-xs font-medium text-[#A3A3A3] hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* In-App GitHub Releases Auto-Update Modal */}
            {updateModal !== 'closed' && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85 p-4">
                <div className="w-full rounded-xl border border-[#2E2E2E] bg-[#0B0B0B] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-bold text-white">
                        Update Available: v1.2.0
                      </h3>
                      <p className="mt-0.5 font-mono text-[11px] text-[#FF4D00]">
                        Current v{config.versionName} → Latest v1.2.0
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Close Update Dialog"
                      onClick={() => setUpdateModal('closed')}
                      className="text-[#8A8A8A] hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-3 rounded border border-[#1E1E1E] bg-black p-2.5 font-mono text-[11px] leading-4 text-[#A3A3A3]">
                    <div>GET /repos/{config.githubOwner}/{config.githubRepo}/releases/latest</div>
                    <div className="mt-2 text-[#D4D4D4]">
                      • Upgraded Mozilla GeckoView engine
                      <br />• Improved Passkey / 2FA onNewSession popup handoff
                      <br />• Added double-tap lock for Ctrl &amp; Alt keys
                    </div>
                  </div>

                  {(updateModal === 'downloading' || updateModal === 'ready') && (
                    <div className="mt-3">
                      <div className="h-1.5 w-full overflow-hidden rounded bg-[#1E1E1E]">
                        <div
                          className="h-full bg-[#FF4D00] transition-all duration-150"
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
                      className="h-8 rounded border border-[#262626] px-3 text-xs text-[#A3A3A3] hover:text-white cursor-pointer"
                    >
                      Later
                    </button>
                    {updateModal === 'available' && (
                      <button
                        type="button"
                        onClick={handleStartUpdateDownload}
                        className="h-8 rounded bg-white px-3 text-xs font-semibold text-black hover:bg-[#FF4D00] cursor-pointer"
                      >
                        Download &amp; Install
                      </button>
                    )}
                    {updateModal === 'ready' && (
                      <button
                        type="button"
                        onClick={() => setUpdateModal('closed')}
                        className="h-8 rounded bg-[#22C55E] px-3 text-xs font-semibold text-black cursor-pointer"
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
          <div className="rounded-lg border border-[#242424] bg-[#070707] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-semibold text-white">
                Active Isolated GeckoView Session
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="text-xs font-medium text-[#FF4D00] hover:underline cursor-pointer"
              >
                Switch / Manage Containers ({sim.profiles.length})
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 border-t border-[#1C1C1C] pt-4 text-xs">
              <div>
                <div className="text-[#8A8A8A]">Profile Container</div>
                <div className="mt-1 font-mono text-white">{activeProfile.name}</div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">GeckoSessionSettings.contextId</div>
                <div className="mt-1 font-mono text-[#FF4D00]">{activeProfile.contextId}</div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Linked Google ID (Credential Manager)</div>
                <div className="mt-1 font-mono text-white">
                  {activeProfile.linkedGoogleEmail ?? 'Unlinked · Tap Pick Google ID'}
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Autofill &amp; WebAuthn Passkeys</div>
                <div className="mt-1 font-mono text-[#22C55E]">
                  Autofill.Session + FIDO2 Passkeys ON
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Isolated Cookie Partition</div>
                <div className="mt-1 font-mono text-white">{activeProfile.cookieHash}</div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Foreground Service / WakeLock</div>
                <div className="mt-1 flex items-center gap-2 font-mono">
                  <Shield
                    className={`h-3.5 w-3.5 ${
                      sim.keepAliveActive ? 'text-[#22C55E]' : 'text-[#525252]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className={sim.keepAliveActive ? 'text-[#22C55E]' : 'text-[#A3A3A3]'}>
                    {sim.keepAliveActive ? 'Active (PARTIAL_WAKE_LOCK + WifiLock)' : 'Inactive'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Native Android Clipboard Bridge */}
          <div className="rounded-lg border border-[#242424] bg-[#070707] p-5">
            <h2 className="font-display text-base font-semibold text-white">
              Android Clipboard Bridge
            </h2>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Edit text on the simulated Android <code className="font-mono text-white">ClipboardManager</code> and inject it directly into VS Code or xterm via the built-in WebExtension Port.
            </p>
            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                aria-label="Android clipboard text"
                value={sim.androidClipboard}
                onChange={(e) =>
                  setSim((prev) => ({ ...prev, androidClipboard: e.target.value }))
                }
                className="h-9 flex-1 rounded-md border border-[#262626] bg-black px-3 font-mono text-xs text-white focus:border-[#FF4D00] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSim((prev) => pasteClipboardIntoActive(prev))}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-white px-4 text-xs font-semibold text-black whitespace-nowrap hover:bg-[#FF4D00] transition-colors cursor-pointer"
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Push to Codespace</span>
              </button>
            </div>
          </div>

          {/* Live WebExtension Port & KeyboardEvent Log */}
          <div className="rounded-lg border border-[#242424] bg-[#070707] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">
                Dispatched KeyboardEvent Stream
              </h2>
              <span className="font-mono text-xs text-[#8A8A8A] tabular-nums">
                {sim.eventLog.length} events
              </span>
            </div>

            {sim.eventLog.length === 0 ? (
              <p className="mt-4 border-t border-[#1C1C1C] pt-4 text-xs text-[#8A8A8A]">
                Tap any key on the Native Coding Toolbar (Cmd Palette, Terminal, Copilot, arrows, or symbols) to inspect the synthesized DOM KeyboardEvent payload sent over the GeckoView Port.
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
                          <td className="py-2 pr-3 text-[#FF4D00]">{mods || 'none'}</td>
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
