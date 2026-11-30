package com.codegecko.app.gecko

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.util.Log
import org.json.JSONObject
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.WebExtension
import java.util.WeakHashMap

class JsInjector(private val context: Context) {

    enum class ViewMode(val wireValue: String, val label: String) {
        CODE("code", "Code"),
        TERMINAL("terminal", "Term"),
        FULLSCREEN("fullscreen", "Full")
    }

    data class KeyPayload(
        val key: String,
        val code: String,
        val keyCode: Int,
        val ctrlKey: Boolean = false,
        val altKey: Boolean = false,
        val shiftKey: Boolean = false,
        val metaKey: Boolean = false
    )

    companion object {
        private const val TAG = "JsInjector"
        private const val EXTENSION_ID = "codespace-bridge@codegecko.app"
        private const val EXTENSION_LOCATION = "resource://android/assets/extensions/codespace_bridge/"
        private const val NATIVE_APP_NAME = "codegecko_bridge"
    }

    private var installedExtension: WebExtension? = null
    @Volatile
    private var currentUiScalePercent: Int = 80
    @Volatile
    private var inputContextListener: ((String) -> Unit)? = null
    @Volatile
    private var copilotBridgeResultListener: ((String, Boolean, String) -> Unit)? = null
    @Volatile
    private var latestInputContext: String? = null
    private val boundSessions = WeakHashMap<GeckoSession, Boolean>()
    private val activePorts = WeakHashMap<GeckoSession, WebExtension.Port>()
    private val pendingMessages = WeakHashMap<GeckoSession, MutableList<JSONObject>>()

    fun installBuiltInExtension(runtime: GeckoRuntime) {
        runtime.webExtensionController
            .ensureBuiltIn(EXTENSION_LOCATION, EXTENSION_ID)
            .accept(
                { extension ->
                    installedExtension = extension
                    boundSessions.keys.toList().forEach { session ->
                        bindSession(session)
                    }
                    Log.i(TAG, "Built-in Codespaces bridge extension ready: ${extension?.id}")
                },
                { error ->
                    Log.e(TAG, "Failed to install built-in WebExtension", error)
                }
            )
    }

    fun bindSession(session: GeckoSession) {
        boundSessions[session] = true
        val extension = installedExtension ?: return

        session.webExtensionController.setMessageDelegate(
            extension,
            object : WebExtension.MessageDelegate {
                override fun onMessage(
                    nativeApp: String,
                    message: Any,
                    sender: WebExtension.MessageSender
                ): GeckoResult<Any>? {
                    handleIncomingPayload(message)
                    return null
                }

                override fun onConnect(port: WebExtension.Port) {
                    activePorts[session] = port
                    port.setDelegate(object : WebExtension.PortDelegate {
                        override fun onPortMessage(message: Any, p: WebExtension.Port) {
                            handleIncomingPayload(message)
                        }

                        override fun onDisconnect(p: WebExtension.Port) {
                            if (activePorts[session] === p) {
                                activePorts.remove(session)
                            }
                        }
                    })

                    // Always sync active desktop UI scale on port connect
                    port.postMessage(
                        JSONObject().apply {
                            put("type", "SET_UI_SCALE")
                            put("scalePercent", currentUiScalePercent)
                        }
                    )

                    // Flush queued commands dispatched before port handshake completed
                    pendingMessages.remove(session)?.forEach { queued ->
                        port.postMessage(queued)
                    }
                }
            },
            NATIVE_APP_NAME
        )
    }

    fun setInputContextListener(listener: (String) -> Unit) {
        inputContextListener = listener
        latestInputContext?.let(listener)
    }

    fun setCopilotBridgeResultListener(listener: (String, Boolean, String) -> Unit) {
        copilotBridgeResultListener = listener
    }

    fun sendCopilotPrompt(session: GeckoSession, prompt: String) {
        postToSession(
            session,
            JSONObject().apply {
                put("type", "COPILOT_PROMPT")
                put("text", prompt)
            }
        )
    }

    fun performCopilotReviewAction(session: GeckoSession, action: String) {
        require(action == "keep" || action == "undo") { "Unsupported Copilot review action: $action" }
        postToSession(
            session,
            JSONObject().apply {
                put("type", "COPILOT_REVIEW_ACTION")
                put("action", action)
            }
        )
    }

    fun sendKeyEvent(session: GeckoSession, payload: KeyPayload) {
        val message = JSONObject().apply {
            put("type", "KEY_EVENT")
            put("key", payload.key)
            put("code", payload.code)
            put("keyCode", payload.keyCode)
            put("ctrlKey", payload.ctrlKey)
            put("altKey", payload.altKey)
            put("shiftKey", payload.shiftKey)
            put("metaKey", payload.metaKey)
        }
        postToSession(session, message)
    }

    fun setUiScale(session: GeckoSession, scalePercent: Int) {
        val clamped = scalePercent.coerceIn(65, 100)
        currentUiScalePercent = clamped
        val message = JSONObject().apply {
            put("type", "SET_UI_SCALE")
            put("scalePercent", clamped)
        }
        postToSession(session, message)
    }

    fun setViewMode(session: GeckoSession, mode: ViewMode) {
        val message = JSONObject().apply {
            put("type", "SET_VIEW_MODE")
            put("mode", mode.wireValue)
        }
        postToSession(session, message)
    }

    fun setWorkspaceContextId(session: GeckoSession, contextId: String) {
        val message = JSONObject().apply {
            put("type", "SET_CONTEXT_ID")
            put("contextId", contextId)
        }
        postToSession(session, message)
    }

    fun pasteFromAndroidClipboard(session: GeckoSession) {
        val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = clipboard.primaryClip
        val text = if (clip != null && clip.itemCount > 0) {
            clip.getItemAt(0).coerceToText(context)?.toString().orEmpty()
        } else {
            ""
        }
        if (text.isNotEmpty()) {
            val message = JSONObject().apply {
                put("type", "CLIPBOARD_PASTE")
                put("text", text)
            }
            postToSession(session, message)
        }
    }

    fun captureToAndroidClipboard(session: GeckoSession) {
        val message = JSONObject().apply {
            put("type", "CLIPBOARD_CAPTURE")
        }
        postToSession(session, message)
    }

    fun autofillLoginEmail(session: GeckoSession, email: String) {
        if (email.isBlank()) return
        val message = JSONObject().apply {
            put("type", "AUTOFILL_EMAIL")
            put("email", email.trim())
        }
        postToSession(session, message)
    }

    fun focusLoginInput(session: GeckoSession) {
        postToSession(session, JSONObject().apply { put("type", "FOCUS_LOGIN_INPUT") })
    }

    private fun postToSession(session: GeckoSession, message: JSONObject) {
        val port = activePorts[session]
        if (port != null) {
            port.postMessage(message)
        } else {
            val queue = pendingMessages.getOrPut(session) { mutableListOf() }
            if (queue.size < 25) {
                queue.add(message)
            }
        }
    }

    private fun handleIncomingPayload(message: Any) {
        val json = message as? JSONObject ?: return
        when (json.optString("type")) {
            "CLIPBOARD_WRITE" -> {
                val text = json.optString("text", "")
                if (text.isNotEmpty()) {
                    val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    clipboard.setPrimaryClip(ClipData.newPlainText("CodeGecko", text))
                }
            }
            "BRIDGE_READY" -> {
                Log.d(TAG, "Codespaces content bridge ready on ${json.optString("href")}")
            }
            "INPUT_CONTEXT" -> {
                val context = json.optString("context")
                if (context == "chat" || context == "system" || context == "code") {
                    latestInputContext = context
                    inputContextListener?.invoke(context)
                }
            }
            "COPILOT_PROMPT_RESULT" -> {
                copilotBridgeResultListener?.invoke(
                    "prompt",
                    json.optBoolean("success"),
                    json.optString("message")
                )
            }
            "COPILOT_REVIEW_RESULT" -> {
                copilotBridgeResultListener?.invoke(
                    "review",
                    json.optBoolean("success"),
                    json.optString("message")
                )
            }
        }
    }
}
