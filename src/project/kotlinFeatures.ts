import { ProjectConfig, ProjectFile } from './types';

export function buildKotlinFeatureFiles(config: ProjectConfig): ProjectFile[] {
  const pkgPath = config.packageName.replace(/\./g, '/');

  return [
    {
      path: `app/src/main/java/${pkgPath}/CredentialAuthManager.kt`,
      name: 'CredentialAuthManager.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Android Credential Manager & Google ID Picker wrapper listing signed-in phone Google accounts to auto-populate GitHub login and label isolated containers.',
      content: `package ${config.packageName}

import android.app.Activity
import android.content.Context
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import java.security.MessageDigest
import java.util.UUID

class CredentialAuthManager(context: Context) {

    data class GoogleAccountSelection(
        val email: String,
        val displayName: String?,
        val idToken: String,
        val profilePictureUri: String?
    )

    private val credentialManager = CredentialManager.create(context)

    /**
     * Launches Android's native Credential Manager Google ID bottom sheet displaying
     * the phone's signed-in Google accounts. Uses GetSignInWithGoogleOption for explicit
     * button taps and falls back to GetGoogleIdOption for passive discovery.
     */
    suspend fun pickGoogleAccount(
        activity: Activity,
        explicitSignInButton: Boolean = true
    ): Result<GoogleAccountSelection> {
        val serverClientId = BuildConfig.GOOGLE_WEB_CLIENT_ID
        val hashedNonce = generateHashedNonce()

        val credentialOption = if (explicitSignInButton) {
            GetSignInWithGoogleOption.Builder(serverClientId = serverClientId)
                .setNonce(hashedNonce)
                .build()
        } else {
            GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setAutoSelectEnabled(false)
                .setServerClientId(serverClientId)
                .setNonce(hashedNonce)
                .build()
        }

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(credentialOption)
            .build()

        return try {
            val response = credentialManager.getCredential(
                context = activity,
                request = request
            )
            val credential = response.credential
            if (credential is CustomCredential &&
                credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
                val googleId = GoogleIdTokenCredential.createFrom(credential.data)
                Result.success(
                    GoogleAccountSelection(
                        email = googleId.id,
                        displayName = googleId.displayName,
                        idToken = googleId.idToken,
                        profilePictureUri = googleId.profilePictureUri?.toString()
                    )
                )
            } else {
                Result.failure(IllegalStateException("Unexpected credential type: \${credential.type}"))
            }
        } catch (e: GetCredentialCancellationException) {
            Result.failure(IllegalStateException("Google ID picker dismissed"))
        } catch (e: NoCredentialException) {
            Result.failure(IllegalStateException("No signed-in Google accounts found on this device"))
        } catch (e: GoogleIdTokenParsingException) {
            Result.failure(IllegalStateException("Failed to parse Google ID token: \${e.localizedMessage}"))
        } catch (e: GetCredentialException) {
            Result.failure(IllegalStateException("Credential Manager error: \${e.localizedMessage}"))
        }
    }

    private fun generateHashedNonce(): String {
        val raw = UUID.randomUUID().toString()
        val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/CodingToolbarView.kt`,
      name: 'CodingToolbarView.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'VS Code dark native coding bar pinned above Android IME with direct Explorer (Ctrl+Shift+E), Split Pane (Ctrl+\\), Sidebar (Ctrl+B), Terminal (Ctrl+`), Command Palette (Ctrl+Shift+P), Copilot, sticky modifiers, arrows, and symbols.',
      content: `package ${config.packageName}

import android.content.Context
import android.graphics.Typeface
import android.util.AttributeSet
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.LayoutInflater
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import ${config.packageName}.databinding.ViewCodingToolbarBinding

class CodingToolbarView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : FrameLayout(context, attrs, defStyleAttr) {

    interface ToolbarListener {
        fun onKeyDispatched(payload: JsInjector.KeyPayload)
        fun onClipboardPaste()
        fun onClipboardCopy()
        fun onToggleTopChrome()
    }

    private enum class ModifierState { OFF, ARMED, LOCKED }

    private val binding = ViewCodingToolbarBinding.inflate(LayoutInflater.from(context), this, true)
    private var listener: ToolbarListener? = null

    private var ctrlState = ModifierState.OFF
    private var altState = ModifierState.OFF
    private var ctrlButton: TextView? = null
    private var altButton: TextView? = null

    init {
        buildShortcutRow()
        buildCodingKeyRow()
    }

    fun setListener(toolbarListener: ToolbarListener) {
        listener = toolbarListener
    }

    private fun buildShortcutRow() {
        val row = binding.rowShortcuts
        row.removeAllViews()

        // Direct Desktop VS Code Layout Triggers
        addKeyCap(row, label = "Explorer") {
            // VS Code Folder / File Explorer: Ctrl+Shift+E
            emitShortcut(key = "E", code = "KeyE", keyCode = 69, ctrl = true, shift = true)
        }
        addKeyCap(row, label = "Split") {
            // VS Code Split Editor / Multi-Partition: Ctrl+\\
            emitShortcut(key = "\\\\", code = "Backslash", keyCode = 220, ctrl = true)
        }
        addKeyCap(row, label = "Sidebar") {
            // VS Code Toggle Primary Sidebar: Ctrl+B
            emitShortcut(key = "b", code = "KeyB", keyCode = 66, ctrl = true)
        }
        addKeyCap(row, label = "Terminal") {
            // VS Code Toggle Integrated Terminal: Ctrl+\`
            emitShortcut(key = "\`", code = "Backquote", keyCode = 192, ctrl = true)
        }
        addKeyCap(row, label = "Palette", accentText = true) {
            // VS Code Command Palette: Ctrl+Shift+P
            emitShortcut(key = "P", code = "KeyP", keyCode = 80, ctrl = true, shift = true)
        }
        addKeyCap(
            row,
            label = "Copilot",
            accentText = true,
            onLongClick = {
                // Long-press opens Copilot Chat sidebar (Ctrl+Alt+I)
                emitShortcut(key = "i", code = "KeyI", keyCode = 73, ctrl = true, alt = true)
            }
        ) {
            // Single tap opens Copilot Inline Chat (Ctrl+I)
            emitShortcut(key = "i", code = "KeyI", keyCode = 73, ctrl = true)
        }
        addKeyCap(row, label = "Paste") {
            listener?.onClipboardPaste()
        }
        addKeyCap(row, label = "Copy") {
            listener?.onClipboardCopy()
        }
        addKeyCap(row, label = "Bar") {
            listener?.onToggleTopChrome()
        }
    }

    private fun buildCodingKeyRow() {
        val row = binding.rowKeys
        row.removeAllViews()

        ctrlButton = addKeyCap(
            row,
            label = "Ctrl",
            onLongClick = {
                ctrlState = if (ctrlState == ModifierState.LOCKED) ModifierState.OFF else ModifierState.LOCKED
                refreshModifierVisuals()
            }
        ) {
            ctrlState = when (ctrlState) {
                ModifierState.OFF -> ModifierState.ARMED
                ModifierState.ARMED -> ModifierState.LOCKED
                ModifierState.LOCKED -> ModifierState.OFF
            }
            refreshModifierVisuals()
        }

        altButton = addKeyCap(
            row,
            label = "Alt",
            onLongClick = {
                altState = if (altState == ModifierState.LOCKED) ModifierState.OFF else ModifierState.LOCKED
                refreshModifierVisuals()
            }
        ) {
            altState = when (altState) {
                ModifierState.OFF -> ModifierState.ARMED
                ModifierState.ARMED -> ModifierState.LOCKED
                ModifierState.LOCKED -> ModifierState.OFF
            }
            refreshModifierVisuals()
        }

        addKeyCap(row, "Esc") { dispatchWithModifiers("Escape", "Escape", 27) }
        addKeyCap(row, "Tab") { dispatchWithModifiers("Tab", "Tab", 9) }

        addKeyCap(row, "←") { dispatchWithModifiers("ArrowLeft", "ArrowLeft", 37) }
        addKeyCap(row, "↑") { dispatchWithModifiers("ArrowUp", "ArrowUp", 38) }
        addKeyCap(row, "↓") { dispatchWithModifiers("ArrowDown", "ArrowDown", 40) }
        addKeyCap(row, "→") { dispatchWithModifiers("ArrowRight", "ArrowRight", 39) }

        val symbols = listOf(
            Triple("{", "BracketLeft", 219),
            Triple("}", "BracketRight", 221),
            Triple("[", "BracketLeft", 219),
            Triple("]", "BracketRight", 221),
            Triple("(", "Digit9", 57),
            Triple(")", "Digit0", 48),
            Triple(";", "Semicolon", 186),
            Triple("/", "Slash", 191),
            Triple("\\\\", "Backslash", 220)
        )
        symbols.forEach { (sym, code, keyCode) ->
            addKeyCap(row, sym) {
                dispatchWithModifiers(sym, code, keyCode)
            }
        }
    }

    private fun dispatchWithModifiers(key: String, code: String, keyCode: Int) {
        val payload = JsInjector.KeyPayload(
            key = key,
            code = code,
            keyCode = keyCode,
            ctrlKey = ctrlState != ModifierState.OFF,
            altKey = altState != ModifierState.OFF,
            shiftKey = false
        )
        listener?.onKeyDispatched(payload)

        if (ctrlState == ModifierState.ARMED) ctrlState = ModifierState.OFF
        if (altState == ModifierState.ARMED) altState = ModifierState.OFF
        refreshModifierVisuals()
    }

    private fun emitShortcut(
        key: String,
        code: String,
        keyCode: Int,
        ctrl: Boolean = false,
        alt: Boolean = false,
        shift: Boolean = false
    ) {
        listener?.onKeyDispatched(
            JsInjector.KeyPayload(
                key = key,
                code = code,
                keyCode = keyCode,
                ctrlKey = ctrl,
                altKey = alt,
                shiftKey = shift
            )
        )
    }

    private fun refreshModifierVisuals() {
        applyModifierStyle(ctrlButton, "Ctrl", ctrlState)
        applyModifierStyle(altButton, "Alt", altState)
    }

    private fun applyModifierStyle(view: TextView?, baseLabel: String, state: ModifierState) {
        if (view == null) return
        when (state) {
            ModifierState.OFF -> {
                view.text = baseLabel
                view.setBackgroundResource(R.drawable.bg_key_cap)
                view.setTextColor(ContextCompat.getColor(context, R.color.text_primary))
            }
            ModifierState.ARMED -> {
                view.text = baseLabel
                view.setBackgroundResource(R.drawable.bg_key_cap_active)
                view.setTextColor(ContextCompat.getColor(context, R.color.oled_black))
            }
            ModifierState.LOCKED -> {
                view.text = "\$baseLabel*"
                view.setBackgroundResource(R.drawable.bg_key_cap_active)
                view.setTextColor(ContextCompat.getColor(context, R.color.oled_black))
            }
        }
    }

    private fun addKeyCap(
        parent: LinearLayout,
        label: String,
        accentText: Boolean = false,
        onLongClick: (() -> Unit)? = null,
        onClick: () -> Unit
    ): TextView {
        val dp = resources.displayMetrics.density
        val tv = TextView(context).apply {
            text = label
            textSize = 11.5f
            typeface = Typeface.MONOSPACE
            setTextColor(
                ContextCompat.getColor(
                    context,
                    if (accentText) R.color.accent_alert else R.color.text_primary
                )
            )
            setBackgroundResource(R.drawable.bg_key_cap)
            minWidth = (36 * dp).toInt()
            minHeight = (32 * dp).toInt()
            gravity = Gravity.CENTER
            setPadding((9 * dp).toInt(), (4 * dp).toInt(), (9 * dp).toInt(), (4 * dp).toInt())
            isClickable = true
            isFocusable = false
            setOnClickListener {
                performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP)
                onClick()
            }
            if (onLongClick != null) {
                setOnLongClickListener {
                    performHapticFeedback(HapticFeedbackConstants.LONG_PRESS)
                    onLongClick()
                    true
                }
            }
        }

        val lp = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        ).apply {
            marginEnd = (4 * dp).toInt()
        }
        parent.addView(tv, lp)
        return tv
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/JsInjector.kt`,
      name: 'JsInjector.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Installs built-in GeckoView WebExtension, bridges native KeyboardEvents, persistent UI Scale (65%-100%), login email autofill, and Android ClipboardManager sync.',
      content: `package ${config.packageName}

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
    private var currentUiScalePercent: Int = 80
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
                    Log.i(TAG, "Built-in Codespaces bridge extension ready: \${extension?.id}")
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
                Log.d(TAG, "Codespaces content bridge ready on \${json.optString("href")}")
            }
        }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/UpdateManager.kt`,
      name: 'UpdateManager.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Queries GitHub Releases API, compares SemVer against BuildConfig.VERSION_NAME, downloads APK with live progress, and triggers FileProvider installation.',
      content: `package ${config.packageName}

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

class UpdateManager(private val context: Context) {

    data class ReleaseInfo(
        val tagName: String,
        val releaseNotes: String,
        val apkDownloadUrl: String,
        val apkFileName: String,
        val assetSizeBytes: Long
    )

    sealed class UpdateState {
        data object Idle : UpdateState()
        data object Checking : UpdateState()
        data class Available(val release: ReleaseInfo) : UpdateState()
        data class Downloading(val percent: Int) : UpdateState()
        data class ReadyToInstall(val apkFile: File) : UpdateState()
        data class UpToDate(val silent: Boolean) : UpdateState()
        data class Error(val message: String, val silent: Boolean) : UpdateState()
    }

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    private val _state = MutableStateFlow<UpdateState>(UpdateState.Idle)
    val state: StateFlow<UpdateState> = _state.asStateFlow()

    fun resetState() {
        _state.value = UpdateState.Idle
    }

    suspend fun checkForUpdates(silent: Boolean = false) = withContext(Dispatchers.IO) {
        _state.value = UpdateState.Checking
        val endpoint =
            "https://api.github.com/repos/\${BuildConfig.GITHUB_OWNER}/\${BuildConfig.GITHUB_REPO}/releases/latest"

        val request = Request.Builder()
            .url(endpoint)
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "CodeGecko-Android/\${BuildConfig.VERSION_NAME}")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    error("GitHub API HTTP \${response.code}")
                }
                val body = response.body?.string() ?: error("Empty release payload")
                val json = JSONObject(body)
                val tagName = json.getString("tag_name")
                val notes = json.optString("body", "")
                val assets = json.optJSONArray("assets")

                var apkUrl = ""
                var apkName = "CodeGecko-\$tagName.apk"
                var apkSize = 0L

                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val asset = assets.getJSONObject(i)
                        val name = asset.optString("name", "")
                        if (name.endsWith(".apk", ignoreCase = true) && !name.contains("debug", ignoreCase = true)) {
                            apkUrl = asset.getString("browser_download_url")
                            apkName = name
                            apkSize = asset.optLong("size", 0L)
                            break
                        }
                    }
                    // Fallback to any APK if only debug build exists
                    if (apkUrl.isEmpty()) {
                        for (i in 0 until assets.length()) {
                            val asset = assets.getJSONObject(i)
                            val name = asset.optString("name", "")
                            if (name.endsWith(".apk", ignoreCase = true)) {
                                apkUrl = asset.getString("browser_download_url")
                                apkName = name
                                apkSize = asset.optLong("size", 0L)
                                break
                            }
                        }
                    }
                }

                if (apkUrl.isEmpty()) {
                    _state.value = UpdateState.UpToDate(silent)
                    return@use
                }

                if (isNewerVersion(remoteTag = tagName, currentVersion = BuildConfig.VERSION_NAME)) {
                    _state.value = UpdateState.Available(
                        ReleaseInfo(
                            tagName = tagName,
                            releaseNotes = notes,
                            apkDownloadUrl = apkUrl,
                            apkFileName = apkName,
                            assetSizeBytes = apkSize
                        )
                    )
                } else {
                    _state.value = UpdateState.UpToDate(silent)
                }
            }
        }.onFailure { err ->
            _state.value = UpdateState.Error(err.localizedMessage ?: "Network error", silent)
        }
    }

    suspend fun downloadReleaseApk(release: ReleaseInfo) = withContext(Dispatchers.IO) {
        _state.value = UpdateState.Downloading(0)

        val request = Request.Builder()
            .url(release.apkDownloadUrl)
            .header("User-Agent", "CodeGecko-Android/\${BuildConfig.VERSION_NAME}")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    error("APK download failed: HTTP \${response.code}")
                }
                val body = response.body ?: error("Missing APK response body")
                val totalBytes = body.contentLength().takeIf { it > 0L } ?: release.assetSizeBytes
                val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                    ?: File(context.cacheDir, "updates").apply { mkdirs() }
                val targetFile = File(downloadDir, release.apkFileName)

                body.byteStream().use { input ->
                    FileOutputStream(targetFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        var downloaded = 0L
                        var lastPercent = -1
                        while (true) {
                            val read = input.read(buffer)
                            if (read == -1) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            if (totalBytes > 0L) {
                                val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                if (pct != lastPercent) {
                                    lastPercent = pct
                                    _state.value = UpdateState.Downloading(pct)
                                }
                            }
                        }
                        output.flush()
                    }
                }
                _state.value = UpdateState.ReadyToInstall(targetFile)
            }
        }.onFailure { err ->
            _state.value = UpdateState.Error(err.localizedMessage ?: "Download failed", silent = false)
        }
    }

    fun installApk(hostContext: Context, apkFile: File) {
        if (!hostContext.packageManager.canRequestPackageInstalls()) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:\${hostContext.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            hostContext.startActivity(permIntent)
            return
        }

        val apkUri = FileProvider.getUriForFile(
            hostContext,
            "\${hostContext.packageName}.fileprovider",
            apkFile
        )

        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        hostContext.startActivity(installIntent)
    }

    internal fun isNewerVersion(remoteTag: String, currentVersion: String): Boolean {
        val remoteParts = parseSemVer(remoteTag)
        val currentParts = parseSemVer(currentVersion)
        val maxLen = maxOf(remoteParts.size, currentParts.size)
        for (i in 0 until maxLen) {
            val r = remoteParts.getOrElse(i) { 0 }
            val c = currentParts.getOrElse(i) { 0 }
            if (r != c) return r > c
        }
        return false
    }

    private fun parseSemVer(raw: String): List<Int> {
        return raw.trim()
            .removePrefix("v")
            .removePrefix("V")
            .substringBefore("-")
            .split(".")
            .map { it.filter(Char::isDigit).toIntOrNull() ?: 0 }
    }
}
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/KeepAliveService.kt`,
      name: 'KeepAliveService.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Android 14/15 dataSync Foreground Service acquiring PARTIAL_WAKE_LOCK and WifiLock to prevent Codespaces WebSocket dropouts while multitasking.',
      content: `package ${config.packageName}

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class KeepAliveService : Service() {

    companion object {
        private const val CHANNEL_ID = "codegecko_keep_alive"
        private const val NOTIFICATION_ID = 4091
        private const val ACTION_STOP = "${config.packageName}.ACTION_STOP_KEEP_ALIVE"

        private val _isRunning = MutableStateFlow(false)
        val isRunning: StateFlow<Boolean> = _isRunning.asStateFlow()

        fun start(context: Context) {
            val intent = Intent(context, KeepAliveService::class.java)
            ContextCompat.startForegroundService(context, intent)
        }

        fun stop(context: Context) {
            val intent = Intent(context, KeepAliveService::class.java).apply {
                action = ACTION_STOP
            }
            context.startService(intent)
        }
    }

    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        ensureNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            releaseLocks()
            _isRunning.value = false
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceCompat.startForeground(
                this,
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        acquireLocks()
        _isRunning.value = true
        return START_STICKY
    }

    private fun acquireLocks() {
        if (wakeLock == null) {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CodeGecko::CodespacesWakeLock").apply {
                setReferenceCounted(false)
                acquire(4 * 60 * 60 * 1000L) // 4-hour safety cap
            }
        }

        if (wifiLock == null) {
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                @Suppress("DEPRECATION")
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = wm.createWifiLock(mode, "CodeGecko::CodespacesWifiLock").apply {
                setReferenceCounted(false)
                acquire()
            }
        }
    }

    private fun releaseLocks() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        runCatching {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        }
        wakeLock = null
        wifiLock = null
    }

    private fun buildNotification(): Notification {
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        val stopIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, KeepAliveService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle(getString(R.string.keep_alive_notification_title))
            .setContentText(getString(R.string.keep_alive_notification_body))
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .addAction(0, getString(R.string.action_stop_keep_alive), stopIntent)
            .build()
    }

    private fun ensureNotificationChannel() {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            getString(R.string.keep_alive_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            setShowBadge(false)
        }
        nm.createNotificationChannel(channel)
    }

    override fun onDestroy() {
        releaseLocks()
        _isRunning.value = false
        super.onDestroy()
    }
}
`,
    },
  ];
}
