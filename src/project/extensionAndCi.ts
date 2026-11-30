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
      summary: 'Content script connected via GeckoView Port dispatching genuine KeyboardEvents into Monaco/xterm, Clipboard Bridge, and View Mode toggling.',
      content: `(function () {
  if (window.__codeGeckoBridgeInitialized) return;
  window.__codeGeckoBridgeInitialized = true;

  const NATIVE_APP = "codegecko_bridge";
  let port = null;

  function connectPort() {
    try {
      port = browser.runtime.connectNative(NATIVE_APP);
      port.onMessage.addListener(handleNativeMessage);
      port.onDisconnect.addListener(() => {
        port = null;
        setTimeout(connectPort, 1500);
      });
      port.postMessage({ type: "BRIDGE_READY", href: window.location.href });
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
    const inserted = document.execCommand("insertText", false, text);
    if (!inserted) {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      target.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData: dt,
          bubbles: true,
          cancelable: true
        })
      );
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
        break;
      case "CLIPBOARD_PASTE":
        insertClipboardText(msg.text || "");
        break;
      case "CLIPBOARD_CAPTURE": {
        const selected = window.getSelection ? window.getSelection().toString() : "";
        if (selected && port) {
          port.postMessage({ type: "CLIPBOARD_WRITE", text: selected });
        }
        break;
      }
      case "AUTOFILL_EMAIL":
        autofillEmailInput(msg.email || "");
        break;
      case "SET_UI_SCALE":
        applyUiScale(msg.scalePercent || 80);
        break;
      case "SET_VIEW_MODE":
        applyViewMode(msg.mode || "code");
        break;
      default:
        break;
    }
  }

  // Sync user copy events inside VS Code back to Android's native ClipboardManager
  document.addEventListener("copy", () => {
    setTimeout(() => {
      const text = window.getSelection ? window.getSelection().toString() : "";
      if (text && port) {
        port.postMessage({ type: "CLIPBOARD_WRITE", text });
      }
    }, 40);
  });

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
`,
    },
    {
      path: '.github/workflows/build-apk.yml',
      name: 'build-apk.yml',
      language: 'yaml',
      category: 'ci',
      summary: 'GitHub Actions CI workflow using Temurin JDK 17 to build Debug & Release APKs on push and attach APKs to GitHub Releases on tags.',
      content: `name: Build Android APK

on:
  push:
    branches: ["main"]
    tags: ["v*"]
  pull_request:
    branches: ["main"]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build:
    name: Assemble CodeGecko APK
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

      - name: Build Debug & Release APKs
        run: ./gradlew assembleDebug assembleRelease --stacktrace

      - name: Rename Release APK with version tag
        run: |
          VERSION_NAME=\${GITHUB_REF_NAME:-main}
          cp app/build/outputs/apk/release/app-release.apk "CodeGecko-\${VERSION_NAME}.apk"
          cp app/build/outputs/apk/debug/app-debug.apk "CodeGecko-\${VERSION_NAME}-debug.apk"

      - name: Upload Build Artifacts
        uses: actions/upload-artifact@v4
        with:
          name: codegecko-apks
          path: |
            CodeGecko-*.apk
          retention-days: 30

      - name: Publish GitHub Release on version tag
        if: startsWith(github.ref, 'refs/tags/v')
        uses: softprops/action-gh-release@v2
        with:
          generate_release_notes: true
          files: |
            CodeGecko-*.apk
`,
    },
  ];
}
