(function () {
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
      '.chat-input-container textarea, .chat-input textarea, .interactive-session .monaco-editor textarea, .inline-chat-input textarea, .inlineChatInput textarea, [class*="inline-chat"] textarea, textarea[placeholder*="copilot" i], textarea[aria-label*="chat" i], textarea[aria-label*="prompt" i], textarea[placeholder*="ask" i], [data-testid*="chat"] textarea, [data-testid*="copilot"] textarea, .chat-input-container [contenteditable="true"], [data-testid*="chat"] [contenteditable="true"]'
    );
    if (target && typeof target.focus === "function") target.focus({ preventScroll: true });
    reportInputContext(target || document.activeElement);
  }

  function submitCopilotPrompt(text) {
    if (typeof text !== "string" || text.trim().length === 0) {
      if (port) port.postMessage({ type: "COPILOT_PROMPT_RESULT", success: false, message: "Prompt is empty." });
      return;
    }
    focusChatInput();
    setTimeout(() => {
      const target = document.activeElement;
      const isChatTarget = target && (
        target.matches?.('textarea, input, [contenteditable="true"]') &&
        (target.closest?.('.chat-input-container, .chat-input, .interactive-session, [data-testid*="chat"], [data-testid*="copilot"]') ||
          /chat|copilot|prompt|ask/i.test(`${target.getAttribute?.("aria-label") || ""} ${target.getAttribute?.("placeholder") || ""}`))
      );
      if (!isChatTarget) {
        if (port) port.postMessage({
          type: "COPILOT_PROMPT_RESULT",
          success: false,
          message: "Could not locate the active Copilot input. Open Copilot Chat in the workspace and try again."
        });
        return;
      }
      insertClipboardText(text);
      setTimeout(() => {
        dispatchSyntheticKey({ key: "Enter", code: "Enter", keyCode: 13 });
        if (port) port.postMessage({
          type: "COPILOT_PROMPT_RESULT",
          success: true,
          message: "Prompt submitted to the active workspace Copilot input."
        });
      }, 100);
    }, 100);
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

  function autofillEmailInput(email, attempt = 0) {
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

      function focusLoginInput(attempt = 0) {
        const target = document.querySelector(
          "#login_field, #identifierId, input[name='login'], input[type='email'], input[autocomplete='username'], input[autocomplete='email']"
        );
        if (!target || target.offsetParent === null) {
          if (attempt < 20) setTimeout(() => focusLoginInput(attempt + 1), 300);
          return;
        }
        target.focus();
        reportInputContext(target);
      }
    }
    if (!target) {
      if (attempt < 20) setTimeout(() => autofillEmailInput(email, attempt + 1), 300);
      return;
    }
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

  function performCopilotReviewAction(action) {
    const expected = action === "keep" ? "keep" : action === "undo" ? "undo" : "";
    if (!expected) return;
    const target = Array.from(document.querySelectorAll("button,[role='button']"))
      .find((element) => {
        const label = `${element.innerText || ""} ${element.getAttribute("aria-label") || ""}`
          .trim()
          .toLowerCase();
        const rect = element.getBoundingClientRect();
        return (label === expected || label.startsWith(expected + " ")) &&
          rect.width > 0 && rect.height > 0;
      });
    const success = Boolean(target);
    if (target) target.click();
    if (port) port.postMessage({
      type: "COPILOT_REVIEW_RESULT",
      success,
      message: success
        ? `${expected === "keep" ? "Keep" : "Undo"} action applied in the workspace review.`
        : `No visible ${expected} action was found in the workspace review.`
    });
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
      case "COPILOT_PROMPT":
        submitCopilotPrompt(msg.text || "");
        break;
      case "COPILOT_REVIEW_ACTION":
        performCopilotReviewAction(msg.action || "");
        break;
      case "CLIPBOARD_CAPTURE": {
        document.execCommand("copy");
        break;
      }
      case "AUTOFILL_EMAIL":
        autofillEmailInput(msg.email || "");
        break;
      case "FOCUS_LOGIN_INPUT":
        focusLoginInput();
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
