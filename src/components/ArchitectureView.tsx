import { ArrowUpRight } from 'lucide-react';
import { ProjectConfig, ProjectFile } from '../project/types';

interface ArchitectureViewProps {
  files: ProjectFile[];
  config: ProjectConfig;
  onJumpToFile: (pathSuffix: string) => void;
}

const ARCHITECTURE_PILLARS = [
  {
    index: '01',
    title: 'Multi-ID Isolated Containers via contextId',
    fileSuffix: 'ProfileManager.kt',
    secondarySuffix: 'GeckoManager.kt',
    mechanism:
      'Every GitHub account profile receives a unique contextId passed to GeckoSessionSettings.Builder().contextId(profile.contextId). Active GeckoSessions are cached in memory per profile so switching accounts is instantaneous without losing open Codespaces or logging out.',
    outcome:
      'Complete cookie, IndexedDB, ServiceWorker, and GitHub session isolation. Deleting a profile invokes runtime.storageController.clearDataForSessionContext(contextId) to wipe credentials cleanly.',
  },
  {
    index: '02',
    title: 'Desktop UA & OAuth / 2FA / Passkey Delegate Pipeline',
    fileSuffix: 'GeckoManager.kt',
    secondarySuffix: 'AndroidManifest.xml',
    mechanism:
      'Sets USER_AGENT_MODE_DESKTOP, VIEWPORT_MODE_DESKTOP, and a Linux Firefox Desktop UA string. NavigationDelegate.onNewSession spawns OAuth and Passkey popups inside the exact same contextId and pushes them onto an active popup stack, returning cleanly on ContentDelegate.onCloseRequest.',
    outcome:
      'Full desktop VS Code workbench and GitHub Copilot with zero mobile feature gating, working file uploads via PromptDelegate.onFilePrompt, and DownloadManager support via onExternalResponse.',
  },
  {
    index: '03',
    title: 'Native Coding Toolbar & Built-in WebExtension Injection',
    fileSuffix: 'CodingToolbarView.kt',
    secondarySuffix: 'JsInjector.kt',
    mechanism:
      'ViewBinding + WindowInsetsCompat.Type.ime() pins CodingToolbarView directly above the Android soft keyboard with zero Compose SurfaceView flicker. JsInjector installs a bundled GeckoView WebExtension (assets/extensions/codespace_bridge/) and communicates over a persistent WebExtension.Port.',
    outcome:
      'Real DOM KeyboardEvents land reliably in Monaco (.inputarea) and xterm (.xterm-helper-textarea), alongside bidirectional Android ClipboardManager sync and live Code, Terminal, and Full Screen CSS modes.',
  },
  {
    index: '04',
    title: 'WebSocket Keep-Alive Foreground Service',
    fileSuffix: 'KeepAliveService.kt',
    secondarySuffix: 'MainActivity.kt',
    mechanism:
      'An Android 14/15 compliant FOREGROUND_SERVICE_TYPE_DATA_SYNC service acquires a capped PARTIAL_WAKE_LOCK and WIFI_MODE_FULL_LOW_LATENCY WifiLock with a low-priority persistent notification and one-tap Stop action.',
    outcome:
      'Prevents Android Doze and background throttling from severing GitHub Codespaces WebSocket terminals while switching to docs or authenticator apps.',
  },
  {
    index: '05',
    title: 'GitHub Releases Auto-Update & Temurin JDK 17 CI',
    fileSuffix: 'UpdateManager.kt',
    secondarySuffix: '.github/workflows/build-apk.yml',
    mechanism:
      'UpdateManager queries GitHub Releases /releases/latest on launch and manually from the drawer, runs strict SemVer comparison against BuildConfig.VERSION_NAME, streams the release APK with byte-level progress, and installs via FileProvider + REQUEST_INSTALL_PACKAGES.',
    outcome:
      'Push a v* Git tag to automatically build Debug & Release APKs on GitHub Actions using Temurin JDK 17 and publish an in-app installable release.',
  },
  {
    index: '06',
    title: 'Phone Google ID Picker, Autofill & WebAuthn Passkeys',
    fileSuffix: 'CredentialAuthManager.kt',
    secondarySuffix: 'GeckoManager.kt',
    mechanism:
      'CredentialAuthManager invokes Android Credential Manager (androidx.credentials + googleid) to display signed-in phone Google accounts and auto-populate GitHub login forms via JsInjector. GeckoManager bridges GeckoSession.autofillSession to Android AutofillManager, wires GeckoRuntime.ActivityDelegate for FIDO2 Passkeys, and swaps to a clean Desktop Chrome UA on accounts.google.com inside the same contextId.',
    outcome:
      'One-tap Google ID account container creation, native Google Password Manager autofill for passwords and 2FA codes, working GitHub Passkeys, and zero 403 disallowed_useragent errors on Continue with Google.',
  },
  {
    index: '07',
    title: 'Immersive Sticky Fullscreen, Desktop VS Code Scale & Repo Picker',
    fileSuffix: 'themes.xml',
    secondarySuffix: 'drawer_profiles.xml',
    mechanism:
      'MainActivity enforces WindowCompat.setDecorFitsSystemWindows(false), LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES, and BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE across onCreate and onWindowFocusChanged. GeckoSessionSettings pairs USER_AGENT_MODE_DESKTOP with VIEWPORT_MODE_DESKTOP, backed by a 65%–100% pinch-free UI scale slider, direct VS Code layout keys (Ctrl+Shift+E, Ctrl+\\, Ctrl+B, Ctrl+`, Ctrl+Shift+P), and a Repo & Codespace Picker inside the drawer.',
    outcome:
      'Zero time/battery/notch clutter on pure #000000/#1E1E1E VS Code chrome, authentic desktop Activity Bar, Folder Explorer, and Multi-Partition Split Panes on mobile, and instant repo launching in github.dev or Codespaces without losing the active contextId session.',
  },
];

export function ArchitectureView({
  files,
  config,
  onJumpToFile,
}: ArchitectureViewProps) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <div className="max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight text-white [text-wrap:balance]">
          Production Android Architecture for GitHub Codespaces
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#A3A3A3]">
          Designed around Mozilla GeckoView ({config.geckoViewVersion}), Kotlin 2.1.10 Coroutines &amp; Flow, Material 3 ViewBinding (selected over Jetpack Compose <code className="font-mono text-white">AndroidView</code> to eliminate SurfaceView IME resize jitter), compileSdk 35, minSdk 26, and Temurin JDK 17.
        </p>
      </div>

      {/* Specification Summary Strip */}
      <div className="mt-8 grid grid-cols-2 gap-4 border-y border-[#242424] py-5 sm:grid-cols-4">
        <div>
          <div className="text-xs text-[#8A8A8A]">Browser Engine</div>
          <div className="mt-1 font-mono text-sm font-semibold text-white">Mozilla GeckoView</div>
        </div>
        <div>
          <div className="text-xs text-[#8A8A8A]">SDK / JVM Target</div>
          <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
            SDK 26–35 · Java 17
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8A8A8A]">UI Integration</div>
          <div className="mt-1 font-mono text-sm font-semibold text-white">
            ViewBinding + M3
          </div>
        </div>
        <div>
          <div className="text-xs text-[#8A8A8A]">Deliverable Count</div>
          <div className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
            {files.length} complete files
          </div>
        </div>
      </div>

      {/* Architectural Pillars */}
      <div className="mt-8 space-y-6">
        {ARCHITECTURE_PILLARS.map((pillar) => (
          <article
            key={pillar.index}
            className="rounded-lg border border-[#242424] bg-[#070707] p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <h2 className="font-display text-lg font-semibold text-white">
                {pillar.index}. {pillar.title}
              </h2>
              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onJumpToFile(pillar.fileSuffix)}
                  className="inline-flex items-center gap-1 font-mono text-xs font-medium text-[#FF4D00] hover:underline whitespace-nowrap cursor-pointer"
                >
                  <span>{pillar.fileSuffix}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span aria-hidden="true" className="text-[#404040]">/</span>
                <button
                  type="button"
                  onClick={() => onJumpToFile(pillar.secondarySuffix)}
                  className="inline-flex items-center gap-1 font-mono text-xs text-[#A3A3A3] hover:text-white whitespace-nowrap cursor-pointer"
                >
                  <span>{pillar.secondarySuffix}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-6 md:grid-cols-2 border-t border-[#1A1A1A] pt-4 text-sm leading-6">
              <div>
                <div className="text-xs font-medium text-[#8A8A8A]">
                  Implementation Mechanism
                </div>
                <p className="mt-1.5 text-[#D4D4D4]">{pillar.mechanism}</p>
              </div>
              <div>
                <div className="text-xs font-medium text-[#8A8A8A]">
                  Runtime Outcome
                </div>
                <p className="mt-1.5 text-[#D4D4D4]">{pillar.outcome}</p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
