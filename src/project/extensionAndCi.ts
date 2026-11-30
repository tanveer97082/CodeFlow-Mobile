import { ProjectConfig, ProjectFile } from './types';

export function buildExtensionAndCiFiles(_config: ProjectConfig): ProjectFile[] {
  return [
    {
      path: 'app/src/main/assets/extensions/codespace_bridge/manifest.json',
      name: 'manifest.json (WebExtension)',
      language: 'json',
      category: 'extension',
      summary: 'Built-in GeckoView WebExtension manifest enabling nativeMessagingFromContent and CSS/JS injection into Codespaces.',
      content: `{
  "manifest_version": 2,
  "name": "CodeGecko Codespaces Bridge",
  "version": "1.0.0",
  "description": "Dispatches native toolbar KeyboardEvents, syncs Android clipboard, and optimizes VS Code layout for mobile screens.",
  "browser_specific_settings": {
    "gecko": {
      "id": "codespace-bridge@codegecko.app"
    }
  },
  "permissions": [
    "geckoViewAddons",
    "nativeMessaging",
    "nativeMessagingFromContent",
    "clipboardRead",
    "clipboardWrite",
    "*://*.github.dev/*",
    "*://*.github.com/*",
    "*://*.vscode.dev/*",
    "*://*.app.github.dev/*",
    "*://accounts.google.com/*"
  ],
  "content_scripts": [
    {
      "matches": [
        "*://*.github.dev/*",
        "*://*.github.com/*",
        "*://*.vscode.dev/*",
        "*://*.app.github.dev/*",
        "*://accounts.google.com/*"
      ],
      "css": ["styles.css"],
      "js": ["content.js"],
      "run_at": "document_idle",
      "all_frames": true
    }
  ]
}
`,
    },
    {
      path: 'app/src/main/assets/extensions/codespace_bridge/content.js',
      name: 'content.js',
      language: 'javascript',
      category: 'extension',
      summary: 'Content script dispatching Monaco/xterm KeyboardEvents, bridging clipboard text, and reporting editor/chat focus for native keyboard switching.',
      content: `(function () {
  if (window.__codeGeckoBridgeInitialized) return;
  window.__codeGeckoBridgeInitialized = true;

  const NATIVE_APP = "codegecko_bridge";
  let port = null;
  let lastInputContext = null;
  let workspaceContextId = "default";
  function workspaceLayoutKey() {
    return "codegecko-workspace-layout-v1:" + workspaceContextId + ":" + location.hostname;
  }
  const watchedSashes = new WeakSet();
  const enhancedPaneTitles = new WeakSet();
  let layoutRestorePending = true;

  function reportInputContext(target) {
    if (!target || !target.matches) return;
    const chatInput = target.matches(
      '.chat-input-container textarea, .chat-input textarea, .interactive-session .monaco-editor textarea, .inline-chat-input textarea, .inlineChatInput textarea, [class*="inline-chat"] textarea, textarea[placeholder*="copilot" i], textarea[aria-label*="chat" i], textarea[aria-label*="prompt" i], textarea[placeholder*="ask" i], [data-testid*="chat"] textarea, [data-testid*="copilot"] textarea'
    ) || Boolean(target.closest(
      '.chat-input-container, .chat-input, .interactive-session, .inline-chat-input, .inlineChatInput, [class*="inline-chat"], [data-testid*="chat"], [data-testid*="copilot"]'
    ));
    const codeInput = target.matches(
      '.monaco-editor textarea.inputarea, .xterm-helper-textarea, textarea.inputarea'
    ) || Boolean(target.closest('.monaco-editor, .xterm, .terminal'));
    const context = chatInput ? "chat" : codeInput ? "code" : "system";
    if (context === lastInputContext) return;
    lastInputContext = context;
    if (port) port.postMessage({ type: "INPUT_CONTEXT", context });
  }

  function focusChatInput() {
    const target = document.querySelector(
      '.chat-input-container textarea, .chat-input textarea, .interactive-session .monaco-editor textarea, .inline-chat-input textarea, .inlineChatInput textarea, [class*="inline-chat"] textarea, textarea[placeholder*="copilot" i], textarea[aria-label*="chat" i], textarea[aria-label*="prompt" i], textarea[placeholder*="ask" i], [data-testid*="chat"] textarea, [data-testid*="copilot"] textarea'
    );
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    reportInputContext(target || document.activeElement);
  }

  function connectPort() {
    try {
      port = browser.runtime.connectNative(NATIVE_APP);
      port.onMessage.addListener(handleNativeMessage);
      port.onDisconnect.addListener(() => {
        port = null;
        setTimeout(connectPort, 1500);
      });
      port.postMessage({ type: "BRIDGE_READY", href: window.location.href });
      reportInputContext(document.activeElement);
    } catch (err) {
      console.error("[CodeGecko] Native port connection error:", err);
    }
  }

  function resolveEditorTarget() {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === "TEXTAREA" ||
        active.tagName === "INPUT" ||
        active.isContentEditable ||
        active.classList.contains("inputarea") ||
        active.classList.contains("xterm-helper-textarea"))
    ) {
      return active;
    }
    return (
      document.querySelector(".xterm-helper-textarea:focus") ||
      document.querySelector(".monaco-editor.focused textarea.inputarea") ||
      document.querySelector("textarea.inputarea") ||
      document.querySelector(".xterm-helper-textarea") ||
      active ||
      document.body
    );
  }

  function dispatchSyntheticKey(payload) {
    const target = resolveEditorTarget();
    if (!target) return;
    if (typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }

    const eventInit = {
      key: payload.key,
      code: payload.code || payload.key,
      keyCode: payload.keyCode || 0,
      which: payload.keyCode || 0,
      ctrlKey: Boolean(payload.ctrlKey),
      altKey: Boolean(payload.altKey),
      shiftKey: Boolean(payload.shiftKey),
      metaKey: Boolean(payload.metaKey),
      bubbles: true,
      cancelable: true,
      composed: true
    };

    const downEvent = new KeyboardEvent("keydown", eventInit);
    const notCanceled = target.dispatchEvent(downEvent);

    // Insert printable characters cleanly when no modifier shortcut intercepted them
    const isPrintable =
      payload.key &&
      payload.key.length === 1 &&
      !eventInit.ctrlKey &&
      !eventInit.altKey &&
      !eventInit.metaKey;

    if (isPrintable && notCanceled) {
      const inserted = document.execCommand("insertText", false, payload.key);
      if (!inserted && (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) {
        const start = target.selectionStart || 0;
        const end = target.selectionEnd || 0;
        const current = target.value || "";
        target.value = current.slice(0, start) + payload.key + current.slice(end);
        target.selectionStart = target.selectionEnd = start + payload.key.length;
        target.dispatchEvent(
          new InputEvent("input", {
            data: payload.key,
            inputType: "insertText",
            bubbles: true,
            cancelable: true
          })
        );
      }
    }

    target.dispatchEvent(new KeyboardEvent("keyup", eventInit));
  }

  function insertClipboardText(text) {
    if (typeof text !== "string" || text.length === 0) return;
    const target = resolveEditorTarget();
    if (!target) return;
    if (typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    const pasteEvent = new ClipboardEvent("paste", {
      clipboardData,
      bubbles: true,
      cancelable: true,
      composed: true
    });
    const notCanceled = target.dispatchEvent(pasteEvent);
    if (notCanceled && !document.execCommand("insertText", false, text) &&
      (target.tagName === "TEXTAREA" || target.tagName === "INPUT")) {
      const start = target.selectionStart || 0;
      const end = target.selectionEnd || 0;
      const current = target.value || "";
      target.value = current.slice(0, start) + text + current.slice(end);
      target.selectionStart = target.selectionEnd = start + text.length;
      target.dispatchEvent(new InputEvent("input", {
        data: text,
        inputType: "insertFromPaste",
        bubbles: true,
        cancelable: true
      }));
    }
  }

  function applyViewMode(mode) {
    const root = document.documentElement;
    root.classList.remove("cg-mode-code", "cg-mode-terminal", "cg-mode-fullscreen");
    if (mode === "code") {
      root.classList.add("cg-mode-code");
    } else if (mode === "terminal") {
      root.classList.add("cg-mode-terminal");
    } else if (mode === "fullscreen") {
      root.classList.add("cg-mode-fullscreen");
    }
    window.dispatchEvent(new Event("resize"));
  }

  function applyUiScale(scalePercent) {
    const clamped = Math.max(65, Math.min(100, Number(scalePercent) || 80));
    const factor = (clamped / 100).toFixed(2);
    document.documentElement.style.setProperty("--cg-ui-scale", factor);
    document.documentElement.style.zoom = factor;
    // Trigger VS Code workbench re-layout so Activity Bar, Explorer & Split Panes fit accurately
    window.dispatchEvent(new Event("resize"));
  }

  function getSashAxis(sash) {
    return sash.classList.contains("vertical") ? "x" : "y";
  }

  function getSashRatio(sash) {
    const previous = sash.previousElementSibling;
    const next = sash.nextElementSibling;
    if (!previous || !next) return null;
    const previousRect = previous.getBoundingClientRect();
    const nextRect = next.getBoundingClientRect();
    const axis = getSashAxis(sash);
    const before = axis === "x" ? previousRect.width : previousRect.height;
    const after = axis === "x" ? nextRect.width : nextRect.height;
    const total = before + after;
    return total > 0 ? before / total : null;
  }

  function saveWorkspaceLayout() {
    const ratios = Array.from(document.querySelectorAll(".monaco-workbench .monaco-sash"))
      .map((sash, index) => {
        const ratio = getSashRatio(sash);
        return ratio === null ? null : {
          index,
          axis: getSashAxis(sash),
          ratio: Math.max(0.15, Math.min(0.85, ratio))
        };
      })
      .filter(Boolean);
    const root = document.documentElement;
    const maximizedPane = ["sidebar", "panel", "editor"].find((name) =>
      root.classList.contains("cg-max-" + name)
    ) || null;
    try {
      localStorage.setItem(workspaceLayoutKey(), JSON.stringify({ ratios, maximizedPane }));
    } catch (error) {
      console.warn("[CodeGecko] Unable to persist workspace sash ratios:", error);
    }
  }

  function restoreWorkspaceLayout() {
    let savedLayout = null;
    try {
      savedLayout = JSON.parse(localStorage.getItem(workspaceLayoutKey()) || "null");
    } catch (error) {
      console.warn("[CodeGecko] Unable to read workspace sash ratios:", error);
      layoutRestorePending = false;
      return;
    }
    const ratios = Array.isArray(savedLayout) ? savedLayout : savedLayout?.ratios;
    if (!Array.isArray(ratios)) {
      document.documentElement.classList.remove("cg-max-sidebar", "cg-max-panel", "cg-max-editor");
      layoutRestorePending = false;
      return;
    }
    const sashes = document.querySelectorAll(".monaco-workbench .monaco-sash");
    if (sashes.length === 0) return;
    const maximizedPane = savedLayout && ["sidebar", "panel", "editor"].includes(savedLayout.maximizedPane)
      ? savedLayout.maximizedPane
      : null;
    document.documentElement.classList.remove("cg-max-sidebar", "cg-max-panel", "cg-max-editor");
    if (maximizedPane) document.documentElement.classList.add("cg-max-" + maximizedPane);
    sashes.forEach((sash, index) => {
      const saved = ratios.find((entry) => entry && entry.index === index && entry.axis === getSashAxis(sash));
      const previous = sash.previousElementSibling;
      const next = sash.nextElementSibling;
      if (!saved || typeof saved.ratio !== "number" || !previous || !next) return;
      const ratio = Math.max(0.15, Math.min(0.85, saved.ratio));
      const axis = getSashAxis(sash);
      previous.style.flexBasis = (ratio * 100) + "%";
      next.style.flexBasis = ((1 - ratio) * 100) + "%";
      previous.style.flexGrow = "0";
      next.style.flexGrow = "0";
      if (axis === "x") {
        previous.style.minWidth = "0";
        next.style.minWidth = "0";
      } else {
        previous.style.minHeight = "0";
        next.style.minHeight = "0";
      }
    });
    layoutRestorePending = false;
    window.dispatchEvent(new Event("resize"));
  }

  function installWorkspaceEnhancements() {
    document.querySelectorAll(".monaco-workbench .monaco-sash").forEach((sash) => {
      if (watchedSashes.has(sash)) return;
      watchedSashes.add(sash);
      sash.addEventListener("pointerup", saveWorkspaceLayout, { passive: true });
      sash.addEventListener("dblclick", () => {
        const previous = sash.previousElementSibling;
        const next = sash.nextElementSibling;
        if (previous && next) {
          previous.style.flexBasis = "50%";
          next.style.flexBasis = "50%";
          previous.style.flexGrow = "0";
          next.style.flexGrow = "0";
          window.dispatchEvent(new Event("resize"));
          saveWorkspaceLayout();
        }
      });
    });

    const titleSelectors = [
      ".monaco-workbench .part.sidebar .title",
      ".monaco-workbench .part.panel .title",
      ".monaco-workbench .part.editor .editor-group-container > .title"
    ];
    document.querySelectorAll(titleSelectors.join(",")).forEach((title) => {
      if (enhancedPaneTitles.has(title)) return;
      enhancedPaneTitles.add(title);
      const pane = title.closest(".part");
      if (!pane) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cg-pane-maximize";
      button.setAttribute("aria-label", "Maximize or restore pane");
      button.textContent = "⤢";
      button.addEventListener("click", (event) => {
        event.stopPropagation();
        const paneClass = ["sidebar", "panel", "editor"].find((name) => pane.classList.contains(name));
        if (!paneClass) return;
        const root = document.documentElement;
        const wasMaximized = root.classList.contains("cg-max-" + paneClass);
        root.classList.remove("cg-max-sidebar", "cg-max-panel", "cg-max-editor");
        if (!wasMaximized) root.classList.add("cg-max-" + paneClass);
        button.textContent = wasMaximized ? "⤢" : "⤡";
        window.dispatchEvent(new Event("resize"));
        saveWorkspaceLayout();
      });
      title.appendChild(button);
    });
    if (layoutRestorePending) restoreWorkspaceLayout();
  }

  function autofillEmailInput(email) {
    if (typeof email !== "string" || email.trim().length === 0) return;
    const selectors = [
      "#login_field",
      "#identifierId",
      'input[name="login"]',
      'input[type="email"]',
      'input[autocomplete="username"]',
      'input[autocomplete="email"]'
    ];
    let target = null;
    for (const sel of selectors) {
      const candidate = document.querySelector(sel);
      if (candidate && candidate.offsetParent !== null) {
        target = candidate;
        break;
      }
    }
    if (!target) return;
    target.focus();
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value"
    )?.set;
    if (nativeSetter) {
      nativeSetter.call(target, email);
    } else {
      target.value = email;
    }
    target.dispatchEvent(new Event("input", { bubbles: true }));
    target.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function handleNativeMessage(msg) {
    if (!msg || typeof msg !== "object") return;
    switch (msg.type) {
      case "KEY_EVENT":
        dispatchSyntheticKey(msg);
        if (msg.ctrlKey && String(msg.key).toLowerCase() === "i") {
          setTimeout(focusChatInput, 350);
        } else {
          setTimeout(() => reportInputContext(document.activeElement), 80);
        }
        break;
      case "CLIPBOARD_PASTE":
        insertClipboardText(msg.text || "");
        break;
      case "CLIPBOARD_CAPTURE": {
        document.execCommand("copy");
        break;
      }
      case "AUTOFILL_EMAIL":
        autofillEmailInput(msg.email || "");
        break;
      case "SET_UI_SCALE":
        applyUiScale(msg.scalePercent || 80);
        break;
      case "SET_CONTEXT_ID":
        if (typeof msg.contextId === "string" && msg.contextId.length > 0) {
          workspaceContextId = msg.contextId;
          layoutRestorePending = true;
          restoreWorkspaceLayout();
        }
        break;
      case "SET_VIEW_MODE":
        applyViewMode(msg.mode || "code");
        break;
      default:
        break;
    }
  }

  function syncClipboardEvent(event) {
    const eventText = event.clipboardData && event.clipboardData.getData("text/plain");
    const selectionText = window.getSelection ? window.getSelection().toString() : "";
    setTimeout(() => {
      const text = eventText || selectionText;
      if (text && port) {
        port.postMessage({ type: "CLIPBOARD_WRITE", text });
      }
    }, 40);
  }

  document.addEventListener("copy", syncClipboardEvent);
  document.addEventListener("cut", syncClipboardEvent);

  document.addEventListener("focusin", (event) => {
    reportInputContext(event.target);
  }, true);

  document.addEventListener("focusout", () => {
    setTimeout(() => reportInputContext(document.activeElement), 50);
  }, true);

  const workbenchObserver = new MutationObserver(() => {
    installWorkspaceEnhancements();
  });
  workbenchObserver.observe(document.documentElement, { childList: true, subtree: true });
  installWorkspaceEnhancements();
  setTimeout(restoreWorkspaceLayout, 1000);

  applyViewMode("code");
  connectPort();
})();
`,
    },
    {
      path: 'app/src/main/assets/extensions/codespace_bridge/styles.css',
      name: 'styles.css',
      language: 'css',
      category: 'extension',
      summary: 'Injected CSS preserving full desktop VS Code Activity Bar, Folder Explorer, and Split Editor partitions while trimming wasted padding.',
      content: `/* CodeGecko Desktop VS Code Mobile Optimization Layer
 * Preserves authentic desktop Activity Bar, Folder Explorer, Split Editor panes, and Terminal.
 */
.monaco-workbench .part.titlebar {
  height: 26px !important;
  min-height: 26px !important;
}

.monaco-workbench .part.editor > .content .editor-group-container > .title .tabs-container > .tab {
  padding-left: 8px !important;
  padding-right: 6px !important;
  font-size: 12px !important;
}

.monaco-workbench .part.statusbar {
  height: 20px !important;
  font-size: 11px !important;
}

/* Keep Split Editor partitions clean on compact screens by trimming only the redundant minimap */
.monaco-editor .minimap {
  display: none !important;
}

/* Terminal Mode: temporarily expand integrated terminal cleanly */
html.cg-mode-terminal .monaco-workbench .part.panel {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 900 !important;
  background: #000000 !important;
}

html.cg-mode-terminal .xterm-viewport {
  background-color: #000000 !important;
}

/* Preserve VS Code's native sash behavior while expanding touch targets. */
.monaco-workbench .monaco-sash.vertical {
  width: 16px !important;
  margin-left: -6px !important;
  z-index: 20 !important;
  touch-action: none !important;
}

.monaco-workbench .monaco-sash.horizontal {
  height: 16px !important;
  margin-top: -6px !important;
  z-index: 20 !important;
  touch-action: none !important;
}

.monaco-workbench .monaco-sash::after {
  position: absolute !important;
  content: "" !important;
  display: block !important;
  background: #2A2A2A !important;
  transition: background-color 120ms ease !important;
  pointer-events: none !important;
}

.monaco-workbench .monaco-sash.vertical::after {
  top: 0 !important;
  bottom: 0 !important;
  left: 50% !important;
  width: 1px !important;
  transform: translateX(-50%) !important;
}

.monaco-workbench .monaco-sash.horizontal::after {
  left: 0 !important;
  right: 0 !important;
  top: 50% !important;
  height: 1px !important;
  transform: translateY(-50%) !important;
}

.monaco-workbench .monaco-sash:hover::after,
.monaco-workbench .monaco-sash.active::after {
  background: #007ACC !important;
}

.cg-pane-maximize {
  width: 24px !important;
  height: 24px !important;
  margin-left: auto !important;
  border: 0 !important;
  border-radius: 3px !important;
  background: transparent !important;
  color: #8E8E93 !important;
  font: 16px/24px monospace !important;
  text-align: center !important;
  cursor: pointer !important;
}

.cg-pane-maximize:hover {
  background: #1E1E1E !important;
  color: #FFFFFF !important;
}

html.cg-max-sidebar .monaco-workbench .part.sidebar,
html.cg-max-panel .monaco-workbench .part.panel,
html.cg-max-editor .monaco-workbench .part.editor {
  position: fixed !important;
  inset: 0 !important;
  z-index: 950 !important;
  width: 100vw !important;
  height: 100vh !important;
  background: #000000 !important;
}

.monaco-workbench .chat-input-container textarea,
.monaco-workbench .chat-input textarea {
  font-size: 14px !important;
  min-height: 48px !important;
}

.monaco-workbench .chat-viewpane,
.monaco-workbench .chat-widget {
  background: #0A0A0A !important;
  border-color: #2A2A2A !important;
}

.monaco-workbench .chat-progress,
.monaco-workbench .chat-tool-call,
.monaco-workbench .chat-thinking {
  border-color: #2A2A2A !important;
  background: #141414 !important;
}
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      name: 'build-apk.yml',
      language: 'yaml',
      category: 'ci',
      summary: 'GitHub Actions workflow building the debug APK on main pushes or manual dispatch and uploading the APK artifact.',
      content: `name: Build Android APK

on:
  push:
    branches:
      - main
  workflow_dispatch:

jobs:
  build:
    name: Build CodeGecko debug APK
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Temurin JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: "17"
          cache: gradle

      - name: Setup Gradle
        uses: gradle/actions/setup-gradle@v4

      - name: Grant execute permission for gradlew
        run: chmod +x gradlew

      - name: Assemble debug APK
        run: ./gradlew assembleDebug

      - name: Upload debug APK
        uses: actions/upload-artifact@v4
        with:
          name: codegecko-debug-apk
          path: app/build/outputs/apk/debug/*.apk
          if-no-files-found: error
          retention-days: 30
`,
    },
  ];
}
