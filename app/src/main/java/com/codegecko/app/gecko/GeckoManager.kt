package com.codegecko.app.gecko

import android.app.Activity
import android.app.DownloadManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.text.InputType
import android.view.autofill.AutofillManager
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import androidx.activity.result.IntentSenderRequest
import com.codegecko.app.BuildConfig
import com.codegecko.app.GitHubProfile
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.Autofill
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.WebResponse

class GeckoManager(
    private val activity: Activity,
    private val geckoView: GeckoView,
    private val jsInjector: JsInjector,
    initialUiScalePercent: Int = 80,
    private val callbacks: Callbacks
) {
    interface Callbacks {
        fun onLocationChanged(url: String)
        fun onProgressChanged(progress: Int)
        fun onFullScreenChanged(fullScreen: Boolean)
        fun onPopupStackChanged(hasPopup: Boolean)
        fun onFileUploadRequested(mimeTypes: Array<String>, onResult: (List<Uri>) -> Unit)
        fun onLaunchIntentSender(
            request: IntentSenderRequest,
            onResult: (resultCode: Int, data: Intent?) -> Unit
        )
    }

    companion object {
        // Standard Desktop Firefox UA so GitHub Codespaces & github.dev render full desktop VS Code
        private const val DESKTOP_USER_AGENT =
            "Mozilla/5.0 (X11; Linux x86_64; rv:136.0) Gecko/20100101 Firefox/136.0"

        // Clean Desktop Chrome UA for accounts.google.com OAuth popups to avoid 403 disallowed_useragent
        private const val GOOGLE_OAUTH_DESKTOP_UA =
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36"

        @Volatile
        private var sharedRuntime: GeckoRuntime? = null

        fun obtainRuntime(context: Context): GeckoRuntime {
            return sharedRuntime ?: synchronized(this) {
                sharedRuntime ?: GeckoRuntime.create(
                    context.applicationContext,
                    GeckoRuntimeSettings.Builder()
                        .javaScriptEnabled(true)
                        .webFontsEnabled(true)
                        .loginAutofillEnabled(true)
                        .consoleOutput(true)
                        .remoteDebuggingEnabled(BuildConfig.DEBUG)
                        .automaticFontSizeAdjustment(false)
                        .build()
                ).also { sharedRuntime = it }
            }
        }
    }

    val runtime: GeckoRuntime = obtainRuntime(activity).also { rt ->
        // Wire GeckoRuntime.ActivityDelegate so WebAuthn / Passkeys (FIDO2 via Google Play Services)
        // launch Android's native biometric / passkey IntentSender cleanly.
        rt.activityDelegate = GeckoRuntime.ActivityDelegate { pendingIntent: PendingIntent ->
            val result = GeckoResult<Intent>()
            activity.runOnUiThread {
                val request = IntentSenderRequest.Builder(pendingIntent.intentSender).build()
                callbacks.onLaunchIntentSender(request) { resultCode, data ->
                    if (resultCode == Activity.RESULT_OK) {
                        result.complete(data ?: Intent())
                    } else {
                        result.completeExceptionally(IllegalStateException("Passkey request canceled"))
                    }
                }
            }
            result
        }
    }

    private val autofillManager: AutofillManager? =
        activity.getSystemService(AutofillManager::class.java)

    private val profileSessions = LinkedHashMap<String, GeckoSession>()
    private val popupStack = ArrayDeque<GeckoSession>()
    private var activeProfileId: String? = null
    private var canGoBack: Boolean = false
    private var currentUiScalePercent: Int = initialUiScalePercent.coerceIn(65, 100)

    init {
        runtime.settings.fontSizeFactor = currentUiScalePercent / 100f
    }

    val activeSession: GeckoSession?
        get() = popupStack.lastOrNull() ?: activeProfileId?.let { profileSessions[it] }

    fun activateProfile(profile: GitHubProfile) {
        if (activeProfileId == profile.id && popupStack.isEmpty()) {
            return
        }

        // Dismiss any orphaned auth popup when switching primary containers
        clearPopups()
        activeProfileId = profile.id

        val session = profileSessions.getOrPut(profile.id) {
            createIsolatedSession(profile.contextId).also { created ->
                created.open(runtime)
                created.loadUri(profile.startUrl)
            }
        }

        attachSessionToView(session)
        jsInjector.setUiScale(session, currentUiScalePercent)
    }

    /**
     * Navigates directly to a GitHub Repository, github.dev workspace, or Codespaces URL
     * inside the currently active isolated contextId container without losing cookies or login.
     */
    fun loadUrlInActiveSession(url: String) {
        clearPopups()
        val session = activeProfileId?.let { profileSessions[it] } ?: return
        attachSessionToView(session)
        session.loadUri(url)
    }

    /**
     * Applies a pinch-free Desktop VS Code UI scale (65% - 100%) across GeckoRuntime and the
     * injected bridge so Activity Bar, Folder Explorer, Split Editor panes, and Terminal fit cleanly.
     */
    fun setUiScale(scalePercent: Int) {
        val clamped = scalePercent.coerceIn(65, 100)
        currentUiScalePercent = clamped
        runtime.settings.fontSizeFactor = clamped / 100f
        profileSessions.values.forEach { session ->
            jsInjector.setUiScale(session, clamped)
        }
        activeSession?.let { session ->
            jsInjector.setUiScale(session, clamped)
        }
    }

    fun destroyProfileContainer(profile: GitHubProfile) {
        profileSessions.remove(profile.id)?.let { session ->
            if (geckoView.session === session) {
                geckoView.releaseSession()
            }
            session.close()
        }
        runtime.storageController.clearDataForSessionContext(profile.contextId)
    }

    fun closeTopPopup(): Boolean {
        val top = popupStack.removeLastOrNull() ?: return false
        top.close()
        callbacks.onPopupStackChanged(popupStack.isNotEmpty())
        activeSession?.let { attachSessionToView(it) }
        return true
    }

    fun goBackIfPossible(): Boolean {
        val session = activeSession ?: return false
        if (canGoBack) {
            session.goBack()
            return true
        }
        return false
    }

    fun reloadActiveSession() {
        activeSession?.reload()
    }

    fun releaseAll() {
        clearPopups()
        geckoView.releaseSession()
        profileSessions.values.forEach { it.close() }
        profileSessions.clear()
    }

    private fun clearPopups() {
        while (popupStack.isNotEmpty()) {
            popupStack.removeLast().close()
        }
        callbacks.onPopupStackChanged(false)
    }

    private fun attachSessionToView(session: GeckoSession) {
        if (geckoView.session !== session) {
            geckoView.releaseSession()
            geckoView.setSession(session)
        }
        jsInjector.bindSession(session)
    }

    private fun createIsolatedSession(
        contextId: String,
        useGoogleOAuthUa: Boolean = false
    ): GeckoSession {
        // Explicitly enable Desktop User-Agent and Desktop Viewport so real desktop VS Code Web
        // & GitHub Codespaces load Activity Bar, Folder Explorer, Split Editor panes, and Terminal.
        val settings = GeckoSessionSettings.Builder()
            .usePrivateMode(false)
            .contextId(contextId)
            .userAgentMode(GeckoSessionSettings.USER_AGENT_MODE_DESKTOP)
            .viewportMode(GeckoSessionSettings.VIEWPORT_MODE_DESKTOP)
            .userAgentOverride(if (useGoogleOAuthUa) GOOGLE_OAUTH_DESKTOP_UA else DESKTOP_USER_AGENT)
            .suspendMediaWhenInactive(false)
            .allowJavascript(true)
            .build()

        return GeckoSession(settings).apply {
            navigationDelegate = createNavigationDelegate(contextId)
            contentDelegate = createContentDelegate()
            promptDelegate = createPromptDelegate()
            autofillDelegate = createAutofillDelegate()
            progressDelegate = object : GeckoSession.ProgressDelegate {
                override fun onProgressChange(session: GeckoSession, progress: Int) {
                    if (session === activeSession) {
                        callbacks.onProgressChanged(progress)
                    }
                }

                override fun onPageStop(session: GeckoSession, success: Boolean) {
                    if (success) {
                        jsInjector.setUiScale(session, currentUiScalePercent)
                    }
                }
            }
        }
    }

    /**
     * Bridges GeckoSession.autofillSession events directly into Android's AutofillManager so
     * Google Password Manager surfaces saved GitHub emails, passwords, and 2FA codes natively.
     */
    private fun createAutofillDelegate(): Autofill.Delegate {
        return object : Autofill.Delegate {
            override fun onNodeFocus(
                session: GeckoSession,
                focused: Autofill.Node,
                data: Autofill.NodeData
            ) {
                val manager = autofillManager ?: return
                manager.notifyViewEntered(geckoView, data.id, focused.screenRect)
            }

            override fun onNodeBlur(
                session: GeckoSession,
                prev: Autofill.Node,
                data: Autofill.NodeData
            ) {
                autofillManager?.notifyViewExited(geckoView, data.id)
            }

            override fun onSessionCommit(
                session: GeckoSession,
                node: Autofill.Node,
                data: Autofill.NodeData
            ) {
                autofillManager?.commit()
            }

            override fun onSessionCancel(session: GeckoSession) {
                autofillManager?.cancel()
            }
        }
    }

    private fun isGoogleOAuthUri(uri: String): Boolean {
        return uri.startsWith("https://accounts.google.com", ignoreCase = true) ||
            uri.contains("accounts.google.com/o/oauth2", ignoreCase = true) ||
            uri.contains("accounts.google.com/v3/signin", ignoreCase = true)
    }

    private fun createNavigationDelegate(contextId: String): GeckoSession.NavigationDelegate {
        return object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(
                session: GeckoSession,
                url: String?,
                perms: MutableList<GeckoSession.PermissionDelegate.ContentPermission>,
                hasUserGesture: Boolean
            ) {
                if (session === activeSession && !url.isNullOrBlank()) {
                    session.settings.viewportMode = viewportModeForUrl(url)
                    callbacks.onLocationChanged(url)
                }
            }

            override fun onCanGoBack(session: GeckoSession, canGoBackFlag: Boolean) {
                if (session === activeSession) {
                    canGoBack = canGoBackFlag
                }
            }

            override fun onLoadRequest(
                session: GeckoSession,
                request: GeckoSession.NavigationDelegate.LoadRequest
            ): GeckoResult<AllowOrDeny> {
                session.settings.viewportMode = viewportModeForUrl(request.uri)
                // Dynamically ensure Google OAuth endpoints receive a clean standard Desktop UA
                // so accounts.google.com never returns 403 disallowed_useragent.
                val targetUa = if (isGoogleOAuthUri(request.uri)) {
                    GOOGLE_OAUTH_DESKTOP_UA
                } else {
                    DESKTOP_USER_AGENT
                }
                if (session.settings.userAgentOverride != targetUa) {
                    session.settings.userAgentOverride = targetUa
                }
                return GeckoResult.fromValue(AllowOrDeny.ALLOW)
            }

            override fun onNewSession(
                session: GeckoSession,
                uri: String
            ): GeckoResult<GeckoSession> {
                // Keep accounts.google.com OAuth, 2FA, Passkey, and VS Code popups inside the exact same contextId
                val popupSession = createIsolatedSession(
                    contextId = contextId,
                    useGoogleOAuthUa = isGoogleOAuthUri(uri)
                )
                activity.runOnUiThread {
                    popupStack.addLast(popupSession)
                    callbacks.onPopupStackChanged(true)
                    attachSessionToView(popupSession)
                }
                return GeckoResult.fromValue(popupSession)
            }
        }
    }

    private fun viewportModeForUrl(url: String): Int {
        val uri = Uri.parse(url)
        val host = uri.host.orEmpty().lowercase()
        val path = uri.path.orEmpty().lowercase()
        val authPaths = listOf("/login", "/sessions", "/signup")
        val isLoginPage = host == "accounts.google.com" ||
            (host == "github.com" && authPaths.any { path == it || path.startsWith("$it/") })
        val isWorkspace = (host == "github.com" && path.startsWith("/codespaces")) ||
            host == "github.dev" ||
            host.endsWith(".github.dev") ||
            host.endsWith(".app.github.dev")
        return if (isLoginPage) {
            GeckoSessionSettings.VIEWPORT_MODE_MOBILE
        } else if (isWorkspace) {
            GeckoSessionSettings.VIEWPORT_MODE_DESKTOP
        } else {
            GeckoSessionSettings.VIEWPORT_MODE_DESKTOP
        }
    }

    private fun createContentDelegate(): GeckoSession.ContentDelegate {
        return object : GeckoSession.ContentDelegate {
            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) {
                if (session === activeSession) {
                    callbacks.onFullScreenChanged(fullScreen)
                }
            }

            override fun onCloseRequest(session: GeckoSession) {
                activity.runOnUiThread {
                    if (popupStack.remove(session)) {
                        session.close()
                        callbacks.onPopupStackChanged(popupStack.isNotEmpty())
                        activeSession?.let { attachSessionToView(it) }
                    }
                }
            }

            override fun onExternalResponse(session: GeckoSession, response: WebResponse) {
                val uri = Uri.parse(response.uri)
                val filename = uri.lastPathSegment?.takeIf { it.isNotBlank() } ?: "codespace-download"
                try {
                    val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                    val req = DownloadManager.Request(uri)
                        .setTitle(filename)
                        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename)
                    dm.enqueue(req)
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Downloading $filename", Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Download error: ${e.localizedMessage}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }
    }

    private fun createPromptDelegate(): GeckoSession.PromptDelegate {
        return object : GeckoSession.PromptDelegate {
            override fun onAlertPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.AlertPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                activity.runOnUiThread {
                    MaterialAlertDialogBuilder(activity)
                        .setTitle(prompt.title ?: "Codespaces")
                        .setMessage(prompt.message ?: "")
                        .setPositiveButton("OK") { _, _ -> result.complete(prompt.dismiss()) }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                }
                return result
            }

            override fun onButtonPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.ButtonPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                activity.runOnUiThread {
                    MaterialAlertDialogBuilder(activity)
                        .setTitle(prompt.title ?: "Confirm")
                        .setMessage(prompt.message ?: "")
                        .setPositiveButton("OK") { _, _ ->
                            result.complete(prompt.confirm(GeckoSession.PromptDelegate.ButtonPrompt.Type.POSITIVE))
                        }
                        .setNegativeButton("Cancel") { _, _ ->
                            result.complete(prompt.confirm(GeckoSession.PromptDelegate.ButtonPrompt.Type.NEGATIVE))
                        }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                }
                return result
            }

            override fun onTextPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.TextPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                activity.runOnUiThread {
                    val input = EditText(activity).apply { setText(prompt.defaultValue ?: "") }
                    MaterialAlertDialogBuilder(activity)
                        .setTitle(prompt.title ?: "Input")
                        .setMessage(prompt.message ?: "")
                        .setView(input)
                        .setPositiveButton("Submit") { _, _ ->
                            result.complete(prompt.confirm(input.text.toString()))
                        }
                        .setNegativeButton("Cancel") { _, _ -> result.complete(prompt.dismiss()) }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                }
                return result
            }

            override fun onChoicePrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.ChoicePrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                val items = prompt.choices
                val labels = items.map { it.label ?: "" }.toTypedArray()
                activity.runOnUiThread {
                    MaterialAlertDialogBuilder(activity)
                        .setTitle(prompt.title ?: "Select")
                        .setItems(labels) { _, which ->
                            result.complete(prompt.confirm(items[which]))
                        }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                }
                return result
            }

            override fun onAuthPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.AuthPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                activity.runOnUiThread {
                    val layout = LinearLayout(activity).apply {
                        orientation = LinearLayout.VERTICAL
                        setPadding(48, 24, 48, 8)
                    }
                    val userField = EditText(activity).apply {
                        hint = "Username"
                        setText(prompt.authOptions.username ?: "")
                    }
                    val passField = EditText(activity).apply {
                        hint = "Password / Token"
                        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
                    }
                    layout.addView(userField)
                    layout.addView(passField)

                    MaterialAlertDialogBuilder(activity)
                        .setTitle(prompt.title ?: "Authentication Required")
                        .setView(layout)
                        .setPositiveButton("Sign In") { _, _ ->
                            result.complete(prompt.confirm(userField.text.toString(), passField.text.toString()))
                        }
                        .setNegativeButton("Cancel") { _, _ -> result.complete(prompt.dismiss()) }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                }
                return result
            }

            override fun onFilePrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.FilePrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                val mimes = prompt.mimeTypes ?: emptyArray()
                callbacks.onFileUploadRequested(mimes) { uris ->
                    if (uris.isEmpty()) {
                        result.complete(prompt.dismiss())
                    } else if (prompt.type == GeckoSession.PromptDelegate.FilePrompt.Type.MULTIPLE) {
                        result.complete(prompt.confirm(activity, uris.toTypedArray()))
                    } else {
                        result.complete(prompt.confirm(activity, uris.first()))
                    }
                }
                return result
            }
        }
    }
}
