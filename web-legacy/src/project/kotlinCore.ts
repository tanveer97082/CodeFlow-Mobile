import { ProjectConfig, ProjectFile } from './types';

export function buildKotlinCoreFiles(config: ProjectConfig): ProjectFile[] {
  const pkgPath = config.packageName.replace(/\./g, '/');

  return [
    {
      path: `app/src/main/java/${pkgPath}/MainActivity.kt`,
      name: 'MainActivity.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Single-activity host coordinating GeckoView sessions, the custom coding keyboard/system IME focus switch, keyboard collapse pill, clipboard shortcuts, profiles, and updates.',
      content: `package ${config.packageName}

import android.Manifest
import android.content.Intent
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.LayoutInflater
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
import ${config.packageName}.databinding.ActivityMainBinding
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private lateinit var profileManager: ProfileManager
    private lateinit var credentialAuthManager: CredentialAuthManager
    private lateinit var geckoManager: GeckoManager
    private lateinit var jsInjector: JsInjector
    private lateinit var updateManager: UpdateManager

    private var topChromeVisible: Boolean = true
    private var currentUiScalePercent: Int = 80
    private var pendingFileCallback: ((List<Uri>) -> Unit)? = null
    private var pendingIntentResultCallback: ((Int, Intent?) -> Unit)? = null
    private var updateDialog: AlertDialog? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        pendingFileCallback?.invoke(uris ?: emptyList())
        pendingFileCallback = null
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
        credentialAuthManager = CredentialAuthManager(applicationContext)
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
                        binding.tvCurrentUrl.text = url.removePrefix("https://")
                        val linkedEmail = profileManager.state.value.activeProfile.linkedGoogleEmail
                        if (!linkedEmail.isNullOrBlank() &&
                            (url.contains("github.com/login") || url.contains("accounts.google.com"))
                        ) {
                            geckoManager.activeSession?.let { session ->
                                jsInjector.autofillLoginEmail(session, linkedEmail)
                            }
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

                override fun onPopupStackChanged(hasPopup: Boolean) {
                    runOnUiThread {
                        binding.btnClosePopup.isVisible = hasPopup
                    }
                }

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
     * Pads only for the Android soft keyboard (IME) so CodingToolbarView rides cleanly above
     * the keyboard while top/bottom system bar areas stay zero-padding edge-to-edge black.
     */
    private fun setupWindowInsetsForIme() {
        ViewCompat.setOnApplyWindowInsetsListener(binding.rootContent) { view, insets ->
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(0, 0, 0, ime.bottom)
            insets
        }
    }

    private fun setupTopBarAndToolbar() {
        binding.btnProfileMenu.setOnClickListener {
            binding.drawerLayout.openDrawer(GravityCompat.START)
        }

        binding.btnClosePopup.setOnClickListener {
            geckoManager.closeTopPopup()
        }

        binding.btnViewMode.text = "\${currentUiScalePercent}%"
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
            setKeyboardMode(useSystemKeyboard = false)
        }

        binding.codingToolbar.setListener(object : CodingToolbarView.ToolbarListener {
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
        val wasVisible = binding.codingToolbar.isVisible
        binding.btnShowKeyboard.isVisible = false
        binding.codingToolbar.isVisible = true
        binding.codingToolbar.setKeyboardMode(useSystemKeyboard)
        if (!wasVisible) {
            binding.codingToolbar.alpha = 0f
            binding.codingToolbar.animate().alpha(1f).setDuration(160).start()
        }
        val inputMethodManager = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        if (useSystemKeyboard) {
            binding.geckoView.post {
                inputMethodManager.showSoftInput(binding.geckoView, InputMethodManager.SHOW_IMPLICIT)
            }
        } else {
            inputMethodManager.hideSoftInputFromWindow(binding.geckoView.windowToken, 0)
        }
    }

    private fun hideKeyboard() {
        val inputMethodManager = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        inputMethodManager.hideSoftInputFromWindow(binding.geckoView.windowToken, 0)
        binding.codingToolbar.animate().alpha(0f).setDuration(160).withEndAction {
            binding.codingToolbar.isVisible = false
            binding.codingToolbar.alpha = 1f
            binding.btnShowKeyboard.alpha = 0f
            binding.btnShowKeyboard.isVisible = true
            binding.btnShowKeyboard.animate().alpha(1f).setDuration(160).start()
        }.start()
    }

    private fun handleToolbarAction(action: String) {
        when (action) {
            "copilot-toggle" -> dispatchShortcut("i", "KeyI", 73, ctrl = true, alt = true)
            "layout-single" -> runCommandPalette("View: Single Editor Layout")
            "layout-split-right" -> dispatchShortcut("\\\\", "Backslash", 220, ctrl = true)
            "layout-split-down" -> {
                dispatchShortcut("k", "KeyK", 75, ctrl = true)
                binding.geckoView.postDelayed({
                    dispatchShortcut("\\\\", "Backslash", 220, ctrl = true)
                }, 100)
            }
            "layout-grid" -> runCommandPalette("View: Grid Editor Layout")
            "layout-sidebar" -> dispatchShortcut("b", "KeyB", 66, ctrl = true)
            "layout-focus-1" -> dispatchShortcut("1", "Digit1", 49, ctrl = true)
            "layout-focus-2" -> dispatchShortcut("2", "Digit2", 50, ctrl = true)
            "layout-focus-3" -> dispatchShortcut("3", "Digit3", 51, ctrl = true)
            "layout-close" -> dispatchShortcut("w", "KeyW", 87, ctrl = true)
            "terminal-toggle" -> dispatchShortcut("\`", "Backquote", 192, ctrl = true)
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
                    key.isLetter() -> "Key\${key.uppercase()}"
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
            "v\${BuildConfig.VERSION_NAME} · \${BuildConfig.GITHUB_OWNER}/\${BuildConfig.GITHUB_REPO}"

        binding.drawerProfiles.headerRepoPicker.setOnClickListener {
            binding.drawerProfiles.repoPickerContent.isVisible =
                !binding.drawerProfiles.repoPickerContent.isVisible
        }
        binding.drawerProfiles.headerUiScale.setOnClickListener {
            binding.drawerProfiles.scaleControlContent.isVisible =
                !binding.drawerProfiles.scaleControlContent.isVisible
        }
        binding.drawerProfiles.headerContainers.setOnClickListener {
            binding.drawerProfiles.containerProfilesSection.isVisible =
                !binding.drawerProfiles.containerProfilesSection.isVisible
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
            binding.drawerProfiles.tvUiScaleValue.text = "\${scale}%"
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
            "https://github.com/codespaces/new?repo=\$normalizedSlug"
        } else {
            "https://github.dev/\$normalizedSlug"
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
        return "\${segments[0]}/\${segments[1]}"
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
                    openUrlInActiveContainer("https://github.dev/\$slug")
                }
            }

            val btnDev = MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                text = "dev"
                textSize = 10f
                setTextColor(ContextCompat.getColor(context, R.color.text_primary))
                minWidth = 0
                minimumWidth = 0
                setPadding(10, 0, 10, 0)
                setOnClickListener { openUrlInActiveContainer("https://github.dev/\$slug") }
            }

            val btnCs = MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                text = "CS"
                textSize = 10f
                setTextColor(ContextCompat.getColor(context, R.color.accent_danger))
                minWidth = 0
                minimumWidth = 0
                setPadding(10, 0, 10, 0)
                setOnClickListener { openUrlInActiveContainer("https://github.com/codespaces/new?repo=\$slug") }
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
        binding.btnViewMode.text = "\${clamped}%"
        binding.drawerProfiles.tvUiScaleValue.text = "\${clamped}%"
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
                    "contextId: \${active.contextId}"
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
                text = if (profile.id == activeId) "\${profile.name} (Active)" else profile.name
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
                    "\${profile.linkedGoogleEmail} · \${profile.contextId}"
                } else {
                    "contextId: \${profile.contextId}"
                }
                setTextColor(ContextCompat.getColor(context, R.color.text_secondary))
                textSize = 9f
            }

            info.addView(title)
            info.addView(subtitle)

            val btnRename = MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                text = "Rename"
                textSize = 10f
                setTextColor(ContextCompat.getColor(context, R.color.text_secondary))
                minWidth = 0
                minimumWidth = 0
                setPadding(6, 0, 6, 0)
                setOnClickListener { showRenameProfileDialog(profile) }
            }

            val btnDelete = MaterialButton(this, null, com.google.android.material.R.attr.borderlessButtonStyle).apply {
                text = "Del"
                textSize = 10f
                setTextColor(ContextCompat.getColor(context, R.color.accent_danger))
                minWidth = 0
                minimumWidth = 0
                setPadding(6, 0, 6, 0)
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
        lifecycleScope.launch {
            credentialAuthManager.pickGoogleAccount(this@MainActivity, explicitSignInButton = true)
                .onSuccess { account ->
                    val label = account.displayName?.takeIf { it.isNotBlank() }
                        ?: account.email.substringBefore("@")
                    val existing = profileManager.state.value.profiles.firstOrNull {
                        it.linkedGoogleEmail.equals(account.email, ignoreCase = true)
                    }
                    if (existing != null) {
                        profileManager.switchProfile(existing.id)
                    } else {
                        profileManager.addProfile(
                            name = label,
                            linkedGoogleEmail = account.email,
                            startUrl = "https://github.com/login"
                        )
                    }
                    geckoManager.activeSession?.let { session ->
                        jsInjector.autofillLoginEmail(session, account.email)
                    }
                    Toast.makeText(
                        this@MainActivity,
                        "Google ID selected: \${account.email}",
                        Toast.LENGTH_SHORT
                    ).show()
                }
                .onFailure { error ->
                    Toast.makeText(
                        this@MainActivity,
                        error.localizedMessage ?: "Google ID picker canceled",
                        Toast.LENGTH_SHORT
                    ).show()
                }
        }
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
            .setTitle("Delete \${profile.name}?")
            .setMessage("This permanently wipes isolated cookies, localStorage, and GitHub sessions for \${profile.contextId}.")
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
                    text = "Downloading APK · \${state.percent}%"
                }
            }
            is UpdateManager.UpdateState.ReadyToInstall -> {
                updateDialog?.dismiss()
                updateManager.installApk(this, state.apkFile)
            }
            is UpdateManager.UpdateState.UpToDate -> {
                if (!state.silent) {
                    Toast.makeText(this, "CodeGecko v\${BuildConfig.VERSION_NAME} is up to date", Toast.LENGTH_SHORT).show()
                }
            }
            is UpdateManager.UpdateState.Error -> {
                updateDialog?.dismiss()
                if (!state.silent) {
                    Toast.makeText(this, "Update check failed: \${state.message}", Toast.LENGTH_LONG).show()
                }
            }
            UpdateManager.UpdateState.Idle, UpdateManager.UpdateState.Checking -> Unit
        }
    }

    private fun showUpdateDialog(release: UpdateManager.ReleaseInfo) {
        updateDialog?.dismiss()
        val view = LayoutInflater.from(this).inflate(R.layout.dialog_update, null)
        view.findViewById<TextView>(R.id.tvUpdateTitle).text = "Update Available: \${release.tagName}"
        view.findViewById<TextView>(R.id.tvUpdateMeta).text =
            "Current v\${BuildConfig.VERSION_NAME} → Latest \${release.tagName}"
        view.findViewById<TextView>(R.id.tvReleaseNotes).text =
            release.releaseNotes.ifBlank { "No release notes provided." }

        val dialog = MaterialAlertDialogBuilder(this)
            .setView(view)
            .setPositiveButton("Download & Install", null)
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
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/GeckoManager.kt`,
      name: 'GeckoManager.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Manages singleton GeckoRuntime with Desktop UA + Desktop Viewport, 65%-100% UI Scale, contextId-isolated GeckoSessions, same-container repo navigation, Android AutofillManager bridge, WebAuthn Passkeys, and clean Google OAuth UA.',
      content: `package ${config.packageName}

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
            override fun onAutofill(
                session: GeckoSession,
                notification: Int,
                virtualId: Int
            ) {
                val manager = autofillManager ?: return
                val afSession = session.autofillSession
                activity.runOnUiThread {
                    when (notification) {
                        Autofill.Notify.SESSION_STARTED -> {
                            manager.notifyViewEntered(geckoView, virtualId, afSession.defaultDimensions)
                        }
                        Autofill.Notify.NODE_FOCUSED -> {
                            manager.notifyViewEntered(geckoView, virtualId, afSession.defaultDimensions)
                        }
                        Autofill.Notify.NODE_BLURRED -> {
                            manager.notifyViewExited(geckoView, virtualId)
                        }
                        Autofill.Notify.SESSION_COMMITTED -> {
                            manager.commit()
                        }
                        Autofill.Notify.SESSION_CANCELED -> {
                            manager.cancel()
                        }
                    }
                }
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
                        Toast.makeText(activity, "Downloading \$filename", Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    activity.runOnUiThread {
                        Toast.makeText(activity, "Download error: \${e.localizedMessage}", Toast.LENGTH_LONG).show()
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
`,
    },
    {
      path: `app/src/main/java/${pkgPath}/ProfileManager.kt`,
      name: 'ProfileManager.kt',
      language: 'kotlin',
      category: 'kotlin',
      summary: 'Persistent Multi-ID profile store, Desktop VS Code UI scale preference (65%-100%), and recent Quick Open repositories.',
      content: `package ${config.packageName}

import android.content.Context
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

data class GitHubProfile(
    val id: String,
    val name: String,
    val contextId: String,
    val linkedGoogleEmail: String? = null,
    val startUrl: String = "https://github.com/codespaces",
    val createdAt: Long = System.currentTimeMillis()
)

data class ProfileState(
    val profiles: List<GitHubProfile>,
    val activeProfileId: String
) {
    val activeProfile: GitHubProfile
        get() = profiles.firstOrNull { it.id == activeProfileId } ?: profiles.first()
}

class ProfileManager(context: Context) {

    companion object {
        private const val PREFS_NAME = "codegecko_profiles_v1"
        private const val KEY_PROFILES_JSON = "profiles_json"
        private const val KEY_ACTIVE_ID = "active_profile_id"
        private const val KEY_UI_SCALE_PERCENT = "ui_scale_percent"
        private const val KEY_RECENT_REPOS_JSON = "recent_repos_json"
        private const val DEFAULT_UI_SCALE_PERCENT = 80
    }

    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val _state = MutableStateFlow(loadInitialState())
    val state: StateFlow<ProfileState> = _state.asStateFlow()

    fun getSavedUiScalePercent(): Int {
        return prefs.getInt(KEY_UI_SCALE_PERCENT, DEFAULT_UI_SCALE_PERCENT).coerceIn(65, 100)
    }

    fun saveUiScalePercent(scalePercent: Int) {
        prefs.edit().putInt(KEY_UI_SCALE_PERCENT, scalePercent.coerceIn(65, 100)).apply()
    }

    fun getRecentRepos(): List<String> {
        val raw = prefs.getString(KEY_RECENT_REPOS_JSON, null) ?: return emptyList()
        val list = mutableListOf<String>()
        runCatching {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val slug = arr.optString(i, "").trim()
                if (slug.isNotEmpty()) list.add(slug)
            }
        }
        return list
    }

    fun recordRecentRepo(repoSlug: String) {
        val clean = repoSlug.trim()
        if (clean.isEmpty()) return
        val updated = (listOf(clean) + getRecentRepos().filterNot { it.equals(clean, ignoreCase = true) })
            .take(5)
        val arr = JSONArray()
        updated.forEach { arr.put(it) }
        prefs.edit().putString(KEY_RECENT_REPOS_JSON, arr.toString()).apply()
    }

    fun addProfile(
        name: String,
        linkedGoogleEmail: String? = null,
        startUrl: String = "https://github.com/codespaces"
    ): GitHubProfile {
        val cleanName = name.trim().ifEmpty { "ID \${_state.value.profiles.size + 1}" }
        val uid = UUID.randomUUID().toString().take(8)
        val created = GitHubProfile(
            id = "profile_\$uid",
            name = cleanName,
            contextId = "gh_container_\$uid",
            linkedGoogleEmail = linkedGoogleEmail?.trim()?.takeIf { it.isNotEmpty() },
            startUrl = startUrl
        )
        val updatedList = _state.value.profiles + created
        updateAndPersist(ProfileState(updatedList, created.id))
        return created
    }

    fun switchProfile(profileId: String) {
        val current = _state.value
        if (current.profiles.any { it.id == profileId }) {
            updateAndPersist(current.copy(activeProfileId = profileId))
        }
    }

    fun renameProfile(profileId: String, newName: String) {
        val trimmed = newName.trim()
        if (trimmed.isEmpty()) return
        val current = _state.value
        val updatedList = current.profiles.map { profile ->
            if (profile.id == profileId) profile.copy(name = trimmed) else profile
        }
        updateAndPersist(current.copy(profiles = updatedList))
    }

    fun deleteProfile(profileId: String): GitHubProfile? {
        val current = _state.value
        if (current.profiles.size <= 1) return null
        val target = current.profiles.firstOrNull { it.id == profileId } ?: return null
        val remaining = current.profiles.filterNot { it.id == profileId }
        val nextActive = if (current.activeProfileId == profileId) remaining.first().id else current.activeProfileId
        updateAndPersist(ProfileState(remaining, nextActive))
        return target
    }

    private fun updateAndPersist(nextState: ProfileState) {
        _state.value = nextState
        val array = JSONArray()
        nextState.profiles.forEach { profile ->
            array.put(
                JSONObject().apply {
                    put("id", profile.id)
                    put("name", profile.name)
                    put("contextId", profile.contextId)
                    put("linkedGoogleEmail", profile.linkedGoogleEmail ?: "")
                    put("startUrl", profile.startUrl)
                    put("createdAt", profile.createdAt)
                }
            )
        }
        prefs.edit()
            .putString(KEY_PROFILES_JSON, array.toString())
            .putString(KEY_ACTIVE_ID, nextState.activeProfileId)
            .apply()
    }

    private fun loadInitialState(): ProfileState {
        val raw = prefs.getString(KEY_PROFILES_JSON, null)
        val parsed = mutableListOf<GitHubProfile>()
        if (!raw.isNullOrBlank()) {
            runCatching {
                val arr = JSONArray(raw)
                for (i in 0 until arr.length()) {
                    val obj = arr.getJSONObject(i)
                    parsed.add(
                        GitHubProfile(
                            id = obj.getString("id"),
                            name = obj.getString("name"),
                            contextId = obj.getString("contextId"),
                            linkedGoogleEmail = obj.optString("linkedGoogleEmail", "").ifBlank { null },
                            startUrl = obj.optString("startUrl", "https://github.com/codespaces"),
                            createdAt = obj.optLong("createdAt", System.currentTimeMillis())
                        )
                    )
                }
            }
        }

        if (parsed.isEmpty()) {
            parsed.addAll(
                listOf(
                    GitHubProfile(id = "profile_1", name = "ID 1 · Personal", contextId = "gh_container_id1"),
                    GitHubProfile(id = "profile_2", name = "ID 2 · Work", contextId = "gh_container_id2")
                )
            )
        }

        val savedActive = prefs.getString(KEY_ACTIVE_ID, null)
        val activeId = parsed.firstOrNull { it.id == savedActive }?.id ?: parsed.first().id
        return ProfileState(parsed, activeId)
    }
}
`,
    },
  ];
}
