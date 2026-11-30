package com.codegecko.app

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.LayoutInflater
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.GravityCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.isVisible
import androidx.lifecycle.lifecycleScope
import com.google.android.material.button.MaterialButton
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.codegecko.app.auth.GoogleIdManager
import com.codegecko.app.databinding.ActivityMainBinding
import com.codegecko.app.guest.GuestFileViewer
import com.codegecko.app.gecko.GeckoManager
import com.codegecko.app.gecko.JsInjector
import com.codegecko.app.service.KeepAliveService
import com.codegecko.app.ui.CodingKeyboardView
import com.codegecko.app.ui.CopilotPanelView
import com.codegecko.app.ui.WorkspaceDrawerView
import com.codegecko.app.updater.UpdateManager
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var profileManager: ProfileManager
    private lateinit var credentialAuthManager: GoogleIdManager
    private lateinit var geckoManager: GeckoManager
    private lateinit var jsInjector: JsInjector
    private lateinit var updateManager: UpdateManager

    private var topChromeVisible: Boolean = true
    private var currentUiScalePercent: Int = 80
    private var systemKeyboardMode: Boolean = false
    private var keyboardHidden: Boolean = false
    private var currentPageUrl: String = ""
    private var pendingFileCallback: ((List<Uri>) -> Unit)? = null
    private var pendingIntentResultCallback: ((Int, Intent?) -> Unit)? = null
    private var pendingApkInstall: File? = null
    private var awaitingInstallPermission = false
    private var updateDialog: AlertDialog? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        pendingFileCallback?.invoke(uris ?: emptyList())
        pendingFileCallback = null
    }

    private val googleAccountPickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val email = credentialAuthManager.emailFromAccountPickerResult(result.data)
        if (result.resultCode == Activity.RESULT_OK && email != null) {
            onGoogleAccountPicked(email)
        } else if (result.resultCode == Activity.RESULT_OK) {
            Toast.makeText(this, "No Google email was returned by the account picker.", Toast.LENGTH_LONG).show()
        }
    }

    // Handles GeckoRuntime.ActivityDelegate intents for FIDO2 / WebAuthn Passkeys
    private val intentSenderLauncher = registerForActivityResult(
        ActivityResultContracts.StartIntentSenderForResult()
    ) { activityResult ->
        pendingIntentResultCallback?.invoke(activityResult.resultCode, activityResult.data)
        pendingIntentResultCallback = null
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            KeepAliveService.start(this)
        } else {
            binding.drawerProfiles.switchKeepAlive.isChecked = false
            Toast.makeText(this, "Notification permission required for Keep-Alive", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableImmersiveFullscreen()

        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        profileManager = ProfileManager(applicationContext)
        credentialAuthManager = GoogleIdManager(applicationContext)
        jsInjector = JsInjector(applicationContext)
        updateManager = UpdateManager(applicationContext)
        currentUiScalePercent = profileManager.getSavedUiScalePercent()

        geckoManager = GeckoManager(
            activity = this,
            geckoView = binding.geckoView,
            jsInjector = jsInjector,
            initialUiScalePercent = currentUiScalePercent,
            callbacks = object : GeckoManager.Callbacks {
                override fun onLocationChanged(url: String) {
                    runOnUiThread {
                        currentPageUrl = url
                        val linkedEmail = profileManager.state.value.activeProfile.linkedGoogleEmail
                        val isAuthPage = isAuthenticationUrl(url)
                        binding.btnPickPhoneGmail.isVisible = isAuthPage
                        if (isAuthPage) {
                            setKeyboardMode(useSystemKeyboard = true)
                            Handler(Looper.getMainLooper()).postDelayed({
                                geckoManager.activeSession?.let { session ->
                                    jsInjector.focusLoginInput(session)
                                    if (!linkedEmail.isNullOrBlank()) {
                                        jsInjector.autofillLoginEmail(session, linkedEmail)
                                    }
                                }
                            }, 600)
                        } else if (!binding.copilotPanel.isVisible) {
                            setKeyboardMode(useSystemKeyboard = false)
                        }
                    }
                }

                override fun onProgressChanged(progress: Int) {
                    runOnUiThread {
                        binding.progressLoad.isVisible = progress in 1..99
                        binding.progressLoad.progress = progress
                    }
                }

                override fun onFullScreenChanged(fullScreen: Boolean) {
                    runOnUiThread {
                        setTopChromeVisible(!fullScreen)
                        enableImmersiveFullscreen()
                    }
                }

                override fun onPopupStackChanged(hasPopup: Boolean) = Unit

                override fun onFileUploadRequested(mimeTypes: Array<String>, onResult: (List<Uri>) -> Unit) {
                    pendingFileCallback = onResult
                    filePickerLauncher.launch(if (mimeTypes.isEmpty()) arrayOf("*/*") else mimeTypes)
                }

                override fun onLaunchIntentSender(
                    request: IntentSenderRequest,
                    onResult: (resultCode: Int, data: Intent?) -> Unit
                ) {
                    pendingIntentResultCallback = onResult
                    intentSenderLauncher.launch(request)
                }
            }
        )

        jsInjector.installBuiltInExtension(geckoManager.runtime)

        setupWindowInsetsForIme()
        setupTopBarAndToolbar()
        setupDrawerControls()
        setupBackNavigation()
        observeFlows()

        // Silently check GitHub Releases on launch
        lifecycleScope.launch {
            updateManager.checkForUpdates(silent = true)
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            enableImmersiveFullscreen()
        }
    }

    override fun onResume() {
        super.onResume()
        val apkFile = pendingApkInstall ?: return
        if (updateManager.canInstallPackages(this)) {
            pendingApkInstall = null
            awaitingInstallPermission = false
            updateManager.installApk(this, apkFile)
        } else if (awaitingInstallPermission) {
            awaitingInstallPermission = false
            Toast.makeText(
                this,
                "Allow CodeGecko to install unknown apps to continue the update.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    /**
     * Enforces true edge-to-edge Immersive Sticky Fullscreen Mode:
     * hides status bar (time, battery, network) and navigation bar, and extends into display cutouts
     * on pure black with BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE.
     */
    private fun enableImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val lp = window.attributes
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = lp
        }
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    /**
     * Pads only for the Android soft keyboard (IME) so the coding toolbar rides above
     * the keyboard while top/bottom system bar areas stay zero-padding edge-to-edge black.
     */
    private fun setupWindowInsetsForIme() {
        ViewCompat.setOnApplyWindowInsetsListener(binding.rootContent) { view, insets ->
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            if (!systemKeyboardMode && insets.isVisible(WindowInsetsCompat.Type.ime())) {
                if (currentFocus is EditText) {
                    setKeyboardMode(useSystemKeyboard = true)
                } else {
                    val inputMethodManager =
                        getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
                    inputMethodManager.hideSoftInputFromWindow(binding.geckoView.windowToken, 0)
                }
            }
            view.setPadding(0, 0, 0, if (systemKeyboardMode) ime.bottom else 0)
            insets
        }
    }

    private fun setupTopBarAndToolbar() {
        val openDrawer = {
            binding.drawerLayout.openDrawer(GravityCompat.START)
        }
        binding.btnDrawerMenu.setOnClickListener { openDrawer() }
        binding.btnProfileMenu.setOnClickListener { openDrawer() }
        binding.btnPickPhoneGmail.setOnClickListener {
            launchGoogleIdPicker()
        }

        binding.btnViewMode.text = "${currentUiScalePercent}%"
        binding.btnViewMode.setOnClickListener {
            val presets = listOf(65, 75, 80, 90, 100)
            val next = presets.firstOrNull { it > currentUiScalePercent } ?: presets.first()
            applyUiScale(next)
        }

        binding.btnExitFullscreen.setOnClickListener {
            setTopChromeVisible(true)
        }

        binding.btnReload.setOnClickListener {
            geckoManager.reloadActiveSession()
        }

        binding.btnShowKeyboard.setOnClickListener {
            if (keyboardHidden) {
                setKeyboardMode(systemKeyboardMode)
            } else {
                setKeyboardMode(useSystemKeyboard = false)
            }
        }

        binding.btnHideActiveKeyboard.setOnClickListener {
            hideKeyboard()
        }

        binding.codingToolbar.setListener(object : CodingKeyboardView.ToolbarListener {
            override fun onKeyDispatched(payload: JsInjector.KeyPayload) {
                geckoManager.activeSession?.let { session ->
                    jsInjector.sendKeyEvent(session, payload)
                }
            }

            override fun onClipboardPaste() {
                geckoManager.activeSession?.let { session ->
                    jsInjector.pasteFromAndroidClipboard(session)
                }
            }

            override fun onToolbarAction(action: String) {
                handleToolbarAction(action)
            }

            override fun onKeyboardModeChanged(useSystemKeyboard: Boolean) {
                setKeyboardMode(useSystemKeyboard)
            }

            override fun onHideKeyboard() {
                hideKeyboard()
            }
        })

        binding.copilotPanel.setListener(object : CopilotPanelView.Listener {
            override fun onClose() {
                binding.copilotPanel.isVisible = false
                geckoManager.activeSession?.let { session ->
                    jsInjector.sendKeyEvent(
                        session,
                        JsInjector.KeyPayload("i", "KeyI", 73, ctrlKey = true, altKey = true)
                    )
                }
                setKeyboardMode(useSystemKeyboard = false)
            }

            override fun onPromptFocus() {
                setKeyboardMode(useSystemKeyboard = true)
            }

            override fun onPromptSubmitted(prompt: String) {
                val session = geckoManager.activeSession
                if (session == null) {
                    Toast.makeText(this@MainActivity, "No active workspace session.", Toast.LENGTH_SHORT).show()
                    return
                }
                binding.copilotPanel.recordActivity("Prompt queued", prompt)
                binding.copilotPanel.isVisible = false
                Handler(Looper.getMainLooper()).postDelayed({
                    jsInjector.sendCopilotPrompt(session, prompt)
                }, 450)
                setKeyboardMode(useSystemKeyboard = false)
            }

            override fun onKeepChanges() {
                binding.copilotPanel.isVisible = false
                geckoManager.activeSession?.let { jsInjector.performCopilotReviewAction(it, "keep") }
                setKeyboardMode(useSystemKeyboard = false)
            }

            override fun onUndoChanges() {
                binding.copilotPanel.isVisible = false
                geckoManager.activeSession?.let { jsInjector.performCopilotReviewAction(it, "undo") }
                setKeyboardMode(useSystemKeyboard = false)
            }
        })

        jsInjector.setCopilotBridgeResultListener { action, success, message ->
            runOnUiThread {
                binding.copilotPanel.recordActivity(
                    when {
                        action == "prompt" && success -> "Prompt submitted"
                        action == "prompt" -> "Prompt not submitted"
                        success -> "Review action applied"
                        else -> "Review action unavailable"
                    },
                    message
                )
                Toast.makeText(this, message, if (success) Toast.LENGTH_SHORT else Toast.LENGTH_LONG).show()
            }
        }

        jsInjector.setInputContextListener { inputContext ->
            runOnUiThread {
                when (inputContext) {
                    "chat", "system" -> setKeyboardMode(useSystemKeyboard = true)
                    "code" -> setKeyboardMode(useSystemKeyboard = false)
                }
            }
        }
        binding.codingToolbar.setKeyboardMode(useSystemKeyboard = false)
    }

    private fun setKeyboardMode(useSystemKeyboard: Boolean) {
        systemKeyboardMode = useSystemKeyboard
        keyboardHidden = false
        val wasVisible = binding.codingToolbar.isVisible
        binding.codingToolbar.setKeyboardMode(useSystemKeyboard)
        binding.codingToolbar.isVisible = !useSystemKeyboard
        binding.btnShowKeyboard.isVisible = useSystemKeyboard
        binding.btnShowKeyboard.text = "⌨ Code"
        binding.btnHideActiveKeyboard.isVisible = useSystemKeyboard
        if (!useSystemKeyboard && !wasVisible) {
            binding.codingToolbar.alpha = 0f
            binding.codingToolbar.animate().alpha(1f).setDuration(160).start()
        }
        val inputMethodManager = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        if (useSystemKeyboard) {
            val target = if (binding.copilotPanel.isVisible && binding.copilotPanel.hasFocus()) {
                currentFocus ?: binding.copilotPanel
            } else {
                binding.geckoView
            }
            target.post {
                inputMethodManager.showSoftInput(target, InputMethodManager.SHOW_IMPLICIT)
            }
        } else {
            inputMethodManager.hideSoftInputFromWindow(
                (currentFocus ?: binding.geckoView).windowToken,
                InputMethodManager.HIDE_NOT_ALWAYS
            )
        }
    }

    private fun hideKeyboard() {
        keyboardHidden = true
        val inputMethodManager = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        inputMethodManager.hideSoftInputFromWindow(
            (currentFocus ?: binding.geckoView).windowToken,
            InputMethodManager.HIDE_NOT_ALWAYS
        )
        binding.codingToolbar.animate().alpha(0f).setDuration(160).withEndAction {
            binding.codingToolbar.isVisible = false
            binding.codingToolbar.alpha = 1f
            binding.btnShowKeyboard.alpha = 0f
            binding.btnShowKeyboard.isVisible = true
            binding.btnShowKeyboard.text = "⌃"
            binding.btnHideActiveKeyboard.isVisible = false
            binding.btnShowKeyboard.animate().alpha(1f).setDuration(160).start()
        }.start()
    }

    private fun isAuthenticationUrl(url: String): Boolean {
        val uri = Uri.parse(url)
        val host = uri.host.orEmpty().lowercase()
        val path = uri.path.orEmpty().lowercase()
        return host == "accounts.google.com" ||
            (host == "google.com" && (path == "/accounts" || path.startsWith("/accounts/"))) ||
            (host == "github.com" &&
                listOf("/login", "/sessions", "/signup").any { path == it || path.startsWith("$it/") })
    }

    private fun handleToolbarAction(action: String) {
        when (action) {
            "copilot-toggle" -> {
                val opening = !binding.copilotPanel.isVisible
                binding.copilotPanel.isVisible = opening
                if (opening) {
                    binding.copilotPanel.setActiveFile(currentPageUrl)
                    setKeyboardMode(useSystemKeyboard = true)
                    binding.copilotPanel.focusPrompt()
                }
                geckoManager.activeSession?.let { session ->
                    jsInjector.sendKeyEvent(
                        session,
                        JsInjector.KeyPayload("i", "KeyI", 73, ctrlKey = true, altKey = true)
                    )
                }
                if (!opening) setKeyboardMode(useSystemKeyboard = false)
            }
            "layout-single" -> runCommandPalette("View: Single Editor Layout")
            "layout-split-right" -> dispatchShortcut("\\", "Backslash", 220, ctrl = true)
            "layout-split-down" -> {
                dispatchShortcut("k", "KeyK", 75, ctrl = true)
                binding.geckoView.postDelayed({
                    dispatchShortcut("\\", "Backslash", 220, ctrl = true)
                }, 100)
            }
            "layout-grid" -> runCommandPalette("View: Grid Editor Layout")
            "layout-sidebar" -> dispatchShortcut("b", "KeyB", 66, ctrl = true)
            "layout-focus-1" -> dispatchShortcut("1", "Digit1", 49, ctrl = true)
            "layout-focus-2" -> dispatchShortcut("2", "Digit2", 50, ctrl = true)
            "layout-focus-3" -> dispatchShortcut("3", "Digit3", 51, ctrl = true)
            "layout-close" -> dispatchShortcut("w", "KeyW", 87, ctrl = true)
            "terminal-toggle" -> dispatchShortcut("`", "Backquote", 192, ctrl = true)
            "terminal-new" -> dispatchShortcut("~", "Backquote", 192, ctrl = true, shift = true)
            "terminal-split" -> dispatchShortcut("%", "Digit5", 53, ctrl = true, shift = true)
            "terminal-maximize" -> runCommandPalette("Terminal: Toggle Maximized Panel")
            "terminal-next" -> dispatchShortcut("PageDown", "PageDown", 34, ctrl = true)
            "terminal-previous" -> dispatchShortcut("PageUp", "PageUp", 33, ctrl = true)
            "terminal-profile" -> runCommandPalette("Terminal: Select Default Profile")
        }
    }

    private fun dispatchShortcut(
        key: String,
        code: String,
        keyCode: Int,
        ctrl: Boolean = false,
        shift: Boolean = false
    ) {
        geckoManager.activeSession?.let { session ->
            jsInjector.sendKeyEvent(
                session,
                JsInjector.KeyPayload(key, code, keyCode, ctrlKey = ctrl, shiftKey = shift)
            )
        }
    }

    private fun runCommandPalette(command: String) {
        val session = geckoManager.activeSession ?: return
        dispatchShortcut("P", "KeyP", 80, ctrl = true, shift = true)
        Handler(Looper.getMainLooper()).postDelayed({
            command.forEach { character ->
                val isUpper = character.isUpperCase()
                val key = character.lowercaseChar()
                val code = when {
                    key.isLetter() -> "Key${key.uppercase()}"
                    character == ':' -> "Semicolon"
                    else -> "Space"
                }
                val keyCode = when {
                    key.isLetter() -> key.uppercaseChar().code
                    character == ':' -> 186
                    else -> 32
                }
                jsInjector.sendKeyEvent(
                    session,
                    JsInjector.KeyPayload(
                        character.toString(),
                        code,
                        keyCode,
                        shiftKey = isUpper || character == ':'
                    )
                )
            }
            jsInjector.sendKeyEvent(session, JsInjector.KeyPayload("Enter", "Enter", 13))
        }, 350)
    }

    private fun setupDrawerControls() {
        val drawer = binding.drawerProfiles
        drawer.tvAppVersion.text =
            "v${BuildConfig.VERSION_NAME} · ${BuildConfig.GITHUB_OWNER}/${BuildConfig.GITHUB_REPO}"

        WorkspaceDrawerView(drawer).bindSections {
            binding.drawerLayout.closeDrawer(GravityCompat.START)
            startActivity(Intent(this, GuestFileViewer::class.java))
        }

        drawer.btnMyRepositories.setOnClickListener {
            openUrlInActiveContainer("https://github.com/?tab=repositories")
        }
        drawer.btnMyCodespaces.setOnClickListener {
            openUrlInActiveContainer("https://github.com/codespaces")
        }
        drawer.btnOpenGithubDev.setOnClickListener {
            launchQuickOpenRepo(asCodespace = false)
        }
        drawer.btnOpenCodespace.setOnClickListener {
            launchQuickOpenRepo(asCodespace = true)
        }
        drawer.etQuickRepo.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                launchQuickOpenRepo(asCodespace = false)
                true
            } else {
                false
            }
        }
        renderRecentRepos()

        fun applyScale(scale: Int) {
            binding.drawerProfiles.tvUiScaleValue.text = "${scale}%"
            binding.drawerProfiles.sliderUiScale.value = scale.toFloat()
            geckoManager.activeSession?.let { session ->
                jsInjector.setUiScale(session, scale)
            }
        }
        binding.drawerProfiles.sliderUiScale.addOnChangeListener { _, value, fromUser ->
            if (fromUser) applyScale(value.toInt())
        }
        listOf(
            binding.drawerProfiles.btnScale65 to 65,
            binding.drawerProfiles.btnScale75 to 75,
            binding.drawerProfiles.btnScale85 to 85,
            binding.drawerProfiles.btnScale100 to 100
        ).forEach { (button, scale) ->
            button.setOnClickListener { applyScale(scale) }
        }

        binding.drawerProfiles.btnPickGoogleId.setOnClickListener {
            binding.drawerLayout.closeDrawer(GravityCompat.START)
            launchGoogleIdPicker()
        }

        drawer.btnAddProfile.setOnClickListener {
            showAddProfileDialog()
        }

        // 4. Keep-Alive WakeLock & GitHub Releases Auto-Update
        drawer.switchKeepAlive.setOnCheckedChangeListener { buttonView, isChecked ->
            if (!buttonView.isPressed) return@setOnCheckedChangeListener
            if (isChecked) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED
                ) {
                    notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else {
                    KeepAliveService.start(this)
                }
            } else {
                KeepAliveService.stop(this)
            }
        }

        drawer.btnCheckUpdates.setOnClickListener {
            binding.drawerLayout.closeDrawer(GravityCompat.START)
            lifecycleScope.launch {
                updateManager.checkForUpdates(silent = false)
            }
        }
    }

    private fun launchQuickOpenRepo(asCodespace: Boolean) {
        val raw = binding.drawerProfiles.etQuickRepo.text.toString().trim()
        val normalizedSlug = normalizeRepoSlug(raw)
        if (normalizedSlug == null) {
            Toast.makeText(this, "Enter repository as username/repo", Toast.LENGTH_SHORT).show()
            return
        }
        profileManager.recordRecentRepo(normalizedSlug)
        renderRecentRepos()
        val targetUrl = if (asCodespace) {
            "https://github.com/codespaces/new?repo=$normalizedSlug"
        } else {
            "https://github.dev/$normalizedSlug"
        }
        binding.drawerProfiles.etQuickRepo.text?.clear()
        openUrlInActiveContainer(targetUrl)
    }

    private fun normalizeRepoSlug(rawInput: String): String? {
        val cleaned = rawInput
            .trim()
            .removePrefix("https://")
            .removePrefix("http://")
            .removePrefix("github.com/")
            .removePrefix("github.dev/")
            .trim('/')
            .removeSuffix(".git")
        val segments = cleaned.split("/").filter { it.isNotBlank() }
        if (segments.size < 2) return null
        return "${segments[0]}/${segments[1]}"
    }

    private fun openUrlInActiveContainer(url: String) {
        geckoManager.loadUrlInActiveSession(url)
        binding.drawerLayout.closeDrawer(GravityCompat.START)
    }

    private fun renderRecentRepos() {
        val container = binding.drawerProfiles.containerRecentRepos
        container.removeAllViews()
        val recent = profileManager.getRecentRepos()
        if (recent.isEmpty()) return

        recent.forEach { slug ->
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = android.view.Gravity.CENTER_VERTICAL
                setPadding(6, 6, 4, 6)
                setBackgroundColor(ContextCompat.getColor(context, R.color.oled_black))
            }

            val label = TextView(this).apply {
                text = slug
                typeface = android.graphics.Typeface.MONOSPACE
                textSize = 11f
                setTextColor(ContextCompat.getColor(context, R.color.text_primary))
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                setOnClickListener {
                    openUrlInActiveContainer("https://github.dev/$slug")
                }
            }

            val btnDev = MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                text = "dev"
                textSize = 10f
                setTextColor(ContextCompat.getColor(context, R.color.text_primary))
                minWidth = 0
                minimumWidth = 0
                setPadding(10, 0, 10, 0)
                setOnClickListener { openUrlInActiveContainer("https://github.dev/$slug") }
            }

            val btnCs = MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                text = "CS"
                textSize = 10f
                setTextColor(ContextCompat.getColor(context, R.color.accent_danger))
                minWidth = 0
                minimumWidth = 0
                setPadding(10, 0, 10, 0)
                setOnClickListener { openUrlInActiveContainer("https://github.com/codespaces/new?repo=$slug") }
            }

            row.addView(label)
            row.addView(btnDev)
            row.addView(btnCs)

            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = 4
            }
            container.addView(row, lp)
        }
    }

    private fun applyUiScale(scalePercent: Int) {
        val clamped = scalePercent.coerceIn(65, 100)
        currentUiScalePercent = clamped
        profileManager.saveUiScalePercent(clamped)
        binding.btnViewMode.text = "${clamped}%"
        binding.drawerProfiles.tvUiScaleValue.text = "${clamped}%"
        if (binding.drawerProfiles.sliderUiScale.value.toInt() != clamped) {
            binding.drawerProfiles.sliderUiScale.value = clamped.toFloat()
        }
        geckoManager.setUiScale(clamped)
    }

    private fun setTopChromeVisible(visible: Boolean) {
        topChromeVisible = visible
        binding.topBar.isVisible = visible
        binding.topBarDivider.isVisible = visible
        binding.btnExitFullscreen.isVisible = !visible
        enableImmersiveFullscreen()
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    binding.drawerLayout.isDrawerOpen(GravityCompat.START) -> {
                        binding.drawerLayout.closeDrawer(GravityCompat.START)
                    }
                    geckoManager.closeTopPopup() -> Unit
                    geckoManager.goBackIfPossible() -> Unit
                    !topChromeVisible -> setTopChromeVisible(true)
                    else -> {
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            }
        })
    }

    private fun observeFlows() {
        lifecycleScope.launch {
            profileManager.state.collectLatest { state ->
                val active = state.activeProfile
                binding.btnProfileMenu.text = active.name
                binding.drawerProfiles.tvActiveContainerBadge.text =
                    "contextId: ${active.contextId}"
                geckoManager.activateProfile(active)
                geckoManager.activeSession?.let { session ->
                    jsInjector.setWorkspaceContextId(session, active.contextId)
                }
                renderProfileList(state.profiles, active.id)
            }
        }

        lifecycleScope.launch {
            KeepAliveService.isRunning.collectLatest { running ->
                binding.drawerProfiles.switchKeepAlive.isChecked = running
            }
        }

        lifecycleScope.launch {
            updateManager.state.collectLatest { state ->
                handleUpdateState(state)
            }
        }
    }

    private fun renderProfileList(profiles: List<GitHubProfile>, activeId: String) {
        val container = binding.drawerProfiles.containerProfileList
        container.removeAllViews()

        profiles.forEach { profile ->
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setPadding(10, 6, 4, 6)
                setBackgroundColor(
                    ContextCompat.getColor(
                        context,
                        if (profile.id == activeId) R.color.vscode_surface else R.color.surface_panel
                    )
                )
            }

            val info = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            }

            val title = TextView(this).apply {
                text = if (profile.id == activeId) "${profile.name} (Active)" else profile.name
                setTextColor(
                    ContextCompat.getColor(
                        context,
                        if (profile.id == activeId) R.color.accent_primary else R.color.text_primary
                    )
                )
                textSize = 12f
            }

            val subtitle = TextView(this).apply {
                text = if (!profile.linkedGoogleEmail.isNullOrBlank()) {
                    "${profile.linkedGoogleEmail} · ${profile.contextId}"
                } else {
                    "contextId: ${profile.contextId}"
                }
                setTextColor(ContextCompat.getColor(context, R.color.text_secondary))
                textSize = 9f
            }

            info.addView(title)
            info.addView(subtitle)

            val btnRename = MaterialButton(
                this,
                null,
                com.google.android.material.R.attr.borderlessButtonStyle
            ).apply {
                setIconResource(R.drawable.ic_edit)
                iconTint = android.content.res.ColorStateList.valueOf(
                    ContextCompat.getColor(context, R.color.text_secondary)
                )
                iconSize = (16 * resources.displayMetrics.density).toInt()
                iconPadding = 0
                contentDescription = "Rename ${profile.name}"
                minWidth = 0
                minimumWidth = 0
                setPadding(8, 0, 8, 0)
                layoutParams = LinearLayout.LayoutParams(dp(36), dp(36)).apply {
                    marginStart = dp(4)
                }
                setOnClickListener { showRenameProfileDialog(profile) }
            }

            val btnDelete = MaterialButton(
                this,
                null,
                com.google.android.material.R.attr.borderlessButtonStyle
            ).apply {
                setIconResource(R.drawable.ic_delete)
                iconTint = android.content.res.ColorStateList.valueOf(
                    ContextCompat.getColor(context, R.color.accent_danger)
                )
                iconSize = (16 * resources.displayMetrics.density).toInt()
                iconPadding = 0
                contentDescription = "Delete ${profile.name}"
                minWidth = 0
                minimumWidth = 0
                setPadding(8, 0, 8, 0)
                layoutParams = LinearLayout.LayoutParams(dp(36), dp(36)).apply {
                    marginStart = dp(4)
                }
                isEnabled = profiles.size > 1
                alpha = if (profiles.size > 1) 1f else 0.35f
                setOnClickListener { confirmDeleteProfile(profile) }
            }

            row.addView(info)
            row.addView(btnRename)
            row.addView(btnDelete)
            row.setOnClickListener {
                profileManager.switchProfile(profile.id)
                binding.drawerLayout.closeDrawer(GravityCompat.START)
            }

            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = 4
            }
            container.addView(row, lp)
        }
    }

    private fun launchGoogleIdPicker() {
        try {
            googleAccountPickerLauncher.launch(credentialAuthManager.createPhoneAccountPickerIntent())
        } catch (_: ActivityNotFoundException) {
            lifecycleScope.launch {
                credentialAuthManager.pickGoogleAccount(this@MainActivity)
                    .onSuccess { onGoogleAccountPicked(it.email) }
                    .onFailure { error ->
                        Toast.makeText(
                            this@MainActivity,
                            error.localizedMessage ?: "Google account selection failed.",
                            Toast.LENGTH_LONG
                        ).show()
                    }
            }
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun onGoogleAccountPicked(email: String) {
        val activeProfile = profileManager.state.value.activeProfile
        profileManager.linkGoogleEmail(activeProfile.id, email)
        if (isAuthenticationUrl(currentPageUrl)) {
            geckoManager.activeSession?.let { session ->
                jsInjector.autofillLoginEmail(session, email)
            }
        }
        Toast.makeText(this, "Linked $email to ${activeProfile.name}", Toast.LENGTH_SHORT).show()
    }

    private fun showAddProfileDialog() {
        val input = EditText(this).apply {
            hint = "e.g. ID 3 · Enterprise"
            setTextColor(ContextCompat.getColor(context, R.color.text_primary))
            setHintTextColor(ContextCompat.getColor(context, R.color.text_secondary))
        }
        MaterialAlertDialogBuilder(this)
            .setTitle("New Isolated GitHub Container")
            .setView(input)
            .setPositiveButton("Create") { _, _ ->
                val name = input.text.toString().trim()
                if (name.isNotEmpty()) {
                    profileManager.addProfile(name)
                    binding.drawerLayout.closeDrawer(GravityCompat.START)
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun showRenameProfileDialog(profile: GitHubProfile) {
        val input = EditText(this).apply {
            setText(profile.name)
            setTextColor(ContextCompat.getColor(context, R.color.text_primary))
        }
        MaterialAlertDialogBuilder(this)
            .setTitle("Rename Container")
            .setView(input)
            .setPositiveButton("Save") { _, _ ->
                val updated = input.text.toString().trim()
                if (updated.isNotEmpty()) {
                    profileManager.renameProfile(profile.id, updated)
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun confirmDeleteProfile(profile: GitHubProfile) {
        MaterialAlertDialogBuilder(this)
            .setTitle("Delete ${profile.name}?")
            .setMessage("This permanently wipes isolated cookies, localStorage, and GitHub sessions for ${profile.contextId}.")
            .setPositiveButton("Delete") { _, _ ->
                val removed = profileManager.deleteProfile(profile.id)
                if (removed != null) {
                    geckoManager.destroyProfileContainer(removed)
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun handleUpdateState(state: UpdateManager.UpdateState) {
        when (state) {
            is UpdateManager.UpdateState.Available -> showUpdateDialog(state.release)
            is UpdateManager.UpdateState.Downloading -> {
                updateDialog?.findViewById<ProgressBar>(R.id.progressDownload)?.apply {
                    isVisible = true
                    progress = state.percent
                }
                updateDialog?.findViewById<TextView>(R.id.tvDownloadStatus)?.apply {
                    isVisible = true
                    text = "Downloading APK · ${state.percent}%"
                }
            }
            is UpdateManager.UpdateState.ReadyToInstall -> {
                updateDialog?.dismiss()
                pendingApkInstall = state.apkFile
                if (updateManager.canInstallPackages(this)) {
                    pendingApkInstall = null
                    updateManager.installApk(this, state.apkFile)
                } else {
                    awaitingInstallPermission = true
                    updateManager.requestInstallPermission(this)
                }
            }
            is UpdateManager.UpdateState.UpToDate -> {
                if (!state.silent) {
                    Toast.makeText(this, "CodeGecko v${BuildConfig.VERSION_NAME} is up to date", Toast.LENGTH_SHORT).show()
                }
            }
            is UpdateManager.UpdateState.Error -> {
                updateDialog?.dismiss()
                if (!state.silent) {
                    Toast.makeText(this, "Update check failed: ${state.message}", Toast.LENGTH_LONG).show()
                }
            }
            UpdateManager.UpdateState.Idle, UpdateManager.UpdateState.Checking -> Unit
        }
    }

    private fun showUpdateDialog(release: UpdateManager.ReleaseInfo) {
        updateDialog?.dismiss()
        val view = LayoutInflater.from(this).inflate(R.layout.dialog_update, null)
        view.findViewById<TextView>(R.id.tvUpdateTitle).text = "Update Available: ${release.tagName}"
        view.findViewById<TextView>(R.id.tvUpdateMeta).text =
            "Current v${BuildConfig.VERSION_NAME} → Latest ${release.tagName}"
        view.findViewById<TextView>(R.id.tvReleaseNotes).text =
            release.releaseNotes.ifBlank { "No release notes provided." }

        val dialog = MaterialAlertDialogBuilder(this)
            .setView(view)
            .setPositiveButton("Update Now", null)
            .setNegativeButton("Later") { d, _ ->
                updateManager.resetState()
                d.dismiss()
            }
            .create()

        dialog.setOnShowListener {
            dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener { btn ->
                btn.isEnabled = false
                lifecycleScope.launch {
                    updateManager.downloadReleaseApk(release)
                }
            }
        }
        updateDialog = dialog
        dialog.show()
    }

    override fun onDestroy() {
        updateDialog?.dismiss()
        geckoManager.releaseAll()
        super.onDestroy()
    }
}
