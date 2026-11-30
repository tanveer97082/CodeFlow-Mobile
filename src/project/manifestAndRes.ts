import { ProjectConfig, ProjectFile } from './types';

export function buildManifestAndResources(config: ProjectConfig): ProjectFile[] {
  return [
    {
      path: 'app/src/main/AndroidManifest.xml',
      name: 'AndroidManifest.xml',
      language: 'xml',
      category: 'manifest',
      summary: 'App manifest with all required permissions, FileProvider for APK install, KeepAlive dataSync foreground service, and IME-resizing MainActivity.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />
    <uses-permission android:name="android.permission.CHANGE_WIFI_STATE" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />

    <!-- Required on Android 11+ for Credential Manager, FIDO2 Passkeys, and Google Play Auth visibility -->
    <queries>
        <package android:name="com.google.android.gms" />
        <intent>
            <action android:name="androidx.credentials.registry.provider.action.GET_CREDENTIAL" />
        </intent>
        <intent>
            <action android:name="android.service.autofill.AutofillService" />
        </intent>
    </queries>

    <application
        android:allowBackup="false"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:networkSecurityConfig="@xml/network_security_config"
        android:supportsRtl="true"
        android:theme="@style/Theme.CodeGecko"
        android:usesCleartextTraffic="false"
        tools:targetApi="35">

        <activity
            android:name=".MainActivity"
            android:configChanges="keyboard|keyboardHidden|mcc|mnc|orientation|screenSize|screenLayout|smallestScreenSize|uiMode|density"
            android:exported="true"
            android:launchMode="singleTask"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".KeepAliveService"
            android:enabled="true"
            android:exported="false"
            android:foregroundServiceType="dataSync" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>

    </application>
</manifest>
`,
    },
    {
      path: 'app/src/main/res/xml/file_paths.xml',
      name: 'file_paths.xml',
      language: 'xml',
      category: 'resources',
      summary: 'FileProvider paths exposing downloaded release APKs for secure package installation.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<paths>
    <external-files-path
        name="updates"
        path="Download/" />
    <cache-path
        name="update_cache"
        path="updates/" />
</paths>
`,
    },
    {
      path: 'app/src/main/res/xml/network_security_config.xml',
      name: 'network_security_config.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Strict HTTPS-only network policy while permitting localhost forwarded ports inside Codespaces.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
    <domain-config cleartextTrafficPermitted="true">
        <domain includeSubdomains="false">localhost</domain>
        <domain includeSubdomains="false">127.0.0.1</domain>
    </domain-config>
</network-security-config>
`,
    },
    {
      path: 'app/src/main/res/values/colors.xml',
      name: 'colors.xml',
      language: 'xml',
      category: 'resources',
      summary: 'VS Code pure-dark palette (#000000 and #1E1E1E) with crisp dividers and a restrained steel-blue focus accent.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="oled_black">#000000</color>
    <color name="vscode_surface">#1E1E1E</color>
    <color name="surface_panel">#141414</color>
    <color name="surface_elevated">#1E1E1E</color>
    <color name="surface_hover">#252526</color>
    <color name="hairline_border">#2B2B2B</color>
    <color name="text_primary">#FFFFFF</color>
    <color name="text_secondary">#9D9D9D</color>
    <color name="accent_primary">#007ACC</color>
    <color name="accent_active">#22C55E</color>
    <color name="accent_danger">#EF4444</color>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      name: 'themes.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Immersive edge-to-edge VS Code Dark theme with LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES, hidden system bars, and #000000/#1E1E1E styling.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools">
    <style name="Theme.CodeGecko" parent="Theme.Material3.Dark.NoActionBar">
        <item name="colorPrimary">@color/accent_primary</item>
        <item name="colorOnPrimary">@color/oled_black</item>
        <item name="colorSurface">@color/vscode_surface</item>
        <item name="colorOnSurface">@color/text_primary</item>
        <item name="colorSurfaceContainerHigh">@color/vscode_surface</item>
        <item name="colorOutline">@color/hairline_border</item>
        <item name="android:colorBackground">@color/oled_black</item>
        <item name="android:windowBackground">@color/oled_black</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:windowLightStatusBar">false</item>
        <item name="android:windowLightNavigationBar" tools:targetApi="27">false</item>
        <item name="android:enforceStatusBarContrast" tools:targetApi="29">false</item>
        <item name="android:enforceNavigationBarContrast" tools:targetApi="29">false</item>
        <item name="android:windowLayoutInDisplayCutoutMode" tools:targetApi="28">shortEdges</item>
        <item name="materialAlertDialogTheme">@style/ThemeOverlay.CodeGecko.Dialog</item>
    </style>

    <style name="ThemeOverlay.CodeGecko.Dialog" parent="ThemeOverlay.Material3.MaterialAlertDialog">
        <item name="android:background">@color/vscode_surface</item>
        <item name="colorSurface">@color/vscode_surface</item>
        <item name="colorOnSurface">@color/text_primary</item>
        <item name="colorPrimary">@color/accent_primary</item>
    </style>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      name: 'strings.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Application string resources for UI labels, Repo & Codespace Picker, UI scale controls, foreground service notifications, and dialogs.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">CodeGecko</string>
    <string name="keep_alive_channel_name">Codespaces WebSocket Keep-Alive</string>
    <string name="keep_alive_notification_title">Codespace Session Active</string>
    <string name="keep_alive_notification_body">Holding WakeLock and Wi-Fi lock to prevent terminal disconnects.</string>
    <string name="action_stop_keep_alive">Stop</string>
    <string name="drawer_title">Workspace &amp; Containers</string>
    <string name="section_repo_picker">Repository &amp; Codespace Picker</string>
    <string name="tab_my_repositories">My Repositories</string>
    <string name="tab_my_codespaces">My Codespaces</string>
    <string name="quick_open_hint">username/repo</string>
    <string name="action_open_github_dev">github.dev</string>
    <string name="action_open_codespace">Codespace</string>
    <string name="section_ui_scale">Desktop VS Code Scale</string>
    <string name="section_containers">Multi-ID Containers</string>
    <string name="add_profile">Add Account Container</string>
    <string name="pick_google_id">Sign in / Pick Google ID</string>
    <string name="check_updates">Check GitHub Releases</string>
    <string name="keep_alive_toggle">Keep WebSockets Alive</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher.xml',
      name: 'ic_launcher.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Monochrome launcher icon with steel-blue code brackets.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="48dp"
    android:height="48dp"
    android:viewportWidth="48"
    android:viewportHeight="48">
    <path
        android:fillColor="#000000"
        android:pathData="M0,0h48v48h-48z" />
    <path
        android:fillColor="#007ACC"
        android:pathData="M19,12L7,24l12,12l3,-3L13,24l9,-9zM29,12l-3,3l9,9l-9,9l3,3l12,-12z" />
</vector>
`,
    },
    {
      path: 'app/src/main/res/drawable/bg_key_cap.xml',
      name: 'bg_key_cap.xml',
      language: 'xml',
      category: 'resources',
      summary: 'VS Code dark (#1E1E1E) keycap drawable with crisp #2B2B2B hairline border.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<ripple xmlns:android="http://schemas.android.com/apk/res/android"
    android:color="#33FFFFFF">
    <item>
        <shape android:shape="rectangle">
            <solid android:color="@color/vscode_surface" />
            <stroke
                android:width="1dp"
                android:color="@color/hairline_border" />
            <corners android:radius="4dp" />
        </shape>
    </item>
</ripple>
`,
    },
    {
      path: 'app/src/main/res/drawable/bg_key_cap_active.xml',
      name: 'bg_key_cap_active.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Steel-blue keycap state for sticky Ctrl/Alt modifiers and active triggers.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="@color/accent_primary" />
    <corners android:radius="4dp" />
</shape>
`,
    },
    {
      path: 'app/src/main/res/layout/activity_main.xml',
      name: 'activity_main.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Edge-to-edge black layout with full-bleed GeckoView, four-row coding keyboard, IME-pinned control strip, keyboard restore pill, and profile drawer.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<androidx.drawerlayout.widget.DrawerLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:id="@+id/drawerLayout"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@color/oled_black">

    <LinearLayout
        android:id="@+id/rootContent"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="@color/oled_black"
        android:orientation="vertical">

        <!-- Ultra-Compact VS Code Dark Chrome Bar (toggleable for zero-chrome mode) -->
        <LinearLayout
            android:id="@+id/topBar"
            android:layout_width="match_parent"
            android:layout_height="36dp"
            android:background="@color/oled_black"
            android:gravity="center_vertical"
            android:orientation="horizontal"
            android:paddingHorizontal="6dp">

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnProfileMenu"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="wrap_content"
                android:layout_height="28dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="8dp"
                android:text="ID 1"
                android:textColor="@color/text_primary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border"
                app:strokeWidth="1dp" />

            <TextView
                android:id="@+id/tvCurrentUrl"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginHorizontal="8dp"
                android:layout_weight="1"
                android:ellipsize="middle"
                android:fontFamily="monospace"
                android:singleLine="true"
                android:text="github.com/codespaces"
                android:textColor="@color/text_secondary"
                android:textSize="11sp" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnClosePopup"
                style="@style/Widget.Material3.Button.TextButton"
                android:layout_width="wrap_content"
                android:layout_height="28dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="6dp"
                android:text="Close Auth"
                android:textColor="@color/accent_primary"
                android:textSize="11sp"
                android:visibility="gone" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnViewMode"
                style="@style/Widget.Material3.Button.TextButton"
                android:layout_width="wrap_content"
                android:layout_height="28dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="6dp"
                android:text="80%"
                android:textColor="@color/text_primary"
                android:textSize="11sp" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnReload"
                style="@style/Widget.Material3.Button.TextButton"
                android:layout_width="wrap_content"
                android:layout_height="28dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="6dp"
                android:text="↻"
                android:textColor="@color/text_secondary"
                android:textSize="14sp" />
        </LinearLayout>

        <View
            android:id="@+id/topBarDivider"
            android:layout_width="match_parent"
            android:layout_height="1dp"
            android:background="@color/hairline_border" />

        <ProgressBar
            android:id="@+id/progressLoad"
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="match_parent"
            android:layout_height="2dp"
            android:max="100"
            android:progressDrawable="@android:drawable/progress_horizontal"
            android:progressTint="@color/accent_primary"
            android:visibility="gone" />

        <!-- Edge-to-Edge Real Desktop VS Code / GitHub Codespaces GeckoView Canvas -->
        <FrameLayout
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1"
            android:background="@color/oled_black">

            <org.mozilla.geckoview.GeckoView
                android:id="@+id/geckoView"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:autofillHints="emailAddress,username,password"
                android:importantForAutofill="yes" />

            <!-- Minimal Floating Drawer & Chrome Restore Trigger when Top Bar is Hidden -->
            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnExitFullscreen"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="wrap_content"
                android:layout_height="28dp"
                android:layout_gravity="top|end"
                android:layout_margin="6dp"
                android:alpha="0.88"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="8dp"
                android:text="Bar"
                android:textColor="@color/text_primary"
                android:textSize="11sp"
                android:visibility="gone"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnShowKeyboard"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="40dp"
                android:layout_height="30dp"
                android:layout_gravity="bottom|end"
                android:layout_margin="8dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="4dp"
                android:contentDescription="Show coding keyboard"
                android:text="⌃"
                android:textColor="@color/accent_primary"
                android:textSize="16sp"
                android:visibility="gone"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="15dp"
                app:strokeColor="@color/hairline_border" />
        </FrameLayout>

        <!-- Native VS Code Coding Toolbar pinned directly above Android IME -->
        <${config.packageName}.CodingToolbarView
            android:id="@+id/codingToolbar"
            android:layout_width="match_parent"
            android:layout_height="wrap_content" />

    </LinearLayout>

    <!-- Slide-out Repo Picker, UI Scale & Multi-ID Container Drawer -->
    <include
        android:id="@+id/drawerProfiles"
        layout="@layout/drawer_profiles"
        android:layout_width="280dp"
        android:layout_height="match_parent"
        android:layout_gravity="start" />

</androidx.drawerlayout.widget.DrawerLayout>
`,
    },
    {
      path: 'app/src/main/res/layout/view_coding_toolbar.xml',
      name: 'view_coding_toolbar.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Four-row QWERTY coding keyboard with an action strip, dropdown workspace controls, IME toggle, and pinned keyboard-collapse control.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@color/oled_black"
    android:orientation="vertical"
    android:paddingBottom="3dp">

    <View
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:background="@color/hairline_border" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:gravity="center_vertical"
        android:orientation="horizontal">

        <HorizontalScrollView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:clipToPadding="false"
            android:paddingHorizontal="4dp"
            android:paddingTop="4dp"
            android:scrollbars="none">

            <LinearLayout
                android:id="@+id/rowControls"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:gravity="center_vertical"
                android:orientation="horizontal" />
        </HorizontalScrollView>

        <TextView
            android:id="@+id/btnKeyboardMode"
            android:layout_width="wrap_content"
            android:layout_height="36dp"
            android:contentDescription="Toggle system or coding keyboard"
            android:gravity="center"
            android:paddingHorizontal="7dp"
            android:text="⌨ Sys"
            android:textColor="@color/accent_primary"
            android:textSize="10sp"
            android:fontFamily="monospace" />

        <TextView
            android:id="@+id/btnHideKeyboard"
            android:layout_width="36dp"
            android:layout_height="36dp"
            android:contentDescription="Hide keyboard"
            android:gravity="center"
            android:text="⌄"
            android:textColor="@color/text_primary"
            android:textSize="20sp"
            android:fontFamily="monospace" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/keyboardRows"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical">

        <HorizontalScrollView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:clipToPadding="false"
            android:paddingHorizontal="4dp"
            android:paddingTop="3dp"
            android:scrollbars="none">

            <LinearLayout
                android:id="@+id/rowDigits"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:gravity="center_vertical"
                android:orientation="horizontal" />
        </HorizontalScrollView>

        <HorizontalScrollView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:clipToPadding="false"
            android:paddingHorizontal="4dp"
            android:paddingTop="3dp"
            android:scrollbars="none">

            <LinearLayout
                android:id="@+id/rowTop"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:gravity="center_vertical"
                android:orientation="horizontal" />
        </HorizontalScrollView>

        <HorizontalScrollView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:clipToPadding="false"
            android:paddingHorizontal="4dp"
            android:paddingTop="3dp"
            android:scrollbars="none">

            <LinearLayout
                android:id="@+id/rowMiddle"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:gravity="center_vertical"
                android:orientation="horizontal" />
        </HorizontalScrollView>

        <HorizontalScrollView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:clipToPadding="false"
            android:paddingHorizontal="4dp"
            android:paddingTop="3dp"
            android:scrollbars="none">

            <LinearLayout
                android:id="@+id/rowBottom"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:gravity="center_vertical"
                android:orientation="horizontal" />
        </HorizontalScrollView>
    </LinearLayout>

</LinearLayout>
`,
    },
    {
      path: 'app/src/main/res/layout/drawer_profiles.xml',
      name: 'drawer_profiles.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Compact VS Code dark drawer with collapsible repository, scale, and contextId sections plus Google ID, KeepAlive, and update controls.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="280dp"
    android:layout_height="match_parent"
    android:background="@color/oled_black"
    android:fillViewport="true"
    android:scrollbars="none">

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:background="@color/oled_black"
        android:orientation="vertical"
        android:padding="8dp">

        <!-- Drawer Header -->
        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:text="@string/drawer_title"
            android:textColor="@color/text_primary"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/tvActiveContainerBadge"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="2dp"
            android:fontFamily="monospace"
            android:text="contextId: gh_container_id1"
            android:textColor="@color/accent_primary"
            android:textSize="11sp" />

        <View
            android:layout_width="match_parent"
            android:layout_height="1dp"
            android:layout_marginVertical="6dp"
            android:background="@color/hairline_border" />

        <!-- 1. GitHub Repository & Codespace Picker -->
        <TextView
            android:id="@+id/headerRepoPicker"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:clickable="true"
            android:focusable="true"
            android:fontFamily="monospace"
            android:text="@string/section_repo_picker"
            android:textColor="@color/text_secondary"
            android:textSize="11sp"
            android:textStyle="bold"
            android:paddingVertical="6dp" />

        <LinearLayout
            android:id="@+id/repoPickerContent"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:visibility="gone"
            android:orientation="vertical">

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="horizontal">

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnMyRepositories"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="0dp"
                android:layout_height="36dp"
                android:layout_marginEnd="6dp"
                android:layout_weight="1"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:paddingHorizontal="6dp"
                android:text="@string/tab_my_repositories"
                android:textColor="@color/text_primary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border"
                app:strokeWidth="1dp" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnMyCodespaces"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="0dp"
                android:layout_height="36dp"
                android:layout_weight="1"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:paddingHorizontal="6dp"
                android:text="@string/tab_my_codespaces"
                android:textColor="@color/text_primary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border"
                app:strokeWidth="1dp" />
        </LinearLayout>

        <!-- Quick Open Repo Bar (username/repo -> github.dev or Codespace) -->
        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:background="@color/vscode_surface"
            android:orientation="vertical"
            android:padding="8dp">

            <EditText
                android:id="@+id/etQuickRepo"
                android:layout_width="match_parent"
                android:layout_height="36dp"
                android:background="@color/oled_black"
                android:fontFamily="monospace"
                android:hint="@string/quick_open_hint"
                android:imeOptions="actionGo"
                android:inputType="textNoSuggestions|textUri"
                android:paddingHorizontal="8dp"
                android:singleLine="true"
                android:textColor="@color/text_primary"
                android:textColorHint="@color/text_secondary"
                android:textSize="12sp" />

            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="6dp"
                android:orientation="horizontal">

                <com.google.android.material.button.MaterialButton
                    android:id="@+id/btnOpenGithubDev"
                    android:layout_width="0dp"
                    android:layout_height="34dp"
                    android:layout_marginEnd="6dp"
                    android:layout_weight="1"
                    android:insetTop="0dp"
                    android:insetBottom="0dp"
                    android:paddingHorizontal="6dp"
                    android:text="@string/action_open_github_dev"
                    android:textColor="@color/oled_black"
                    android:textSize="11sp"
                    app:backgroundTint="@color/text_primary"
                    app:cornerRadius="4dp" />

                <com.google.android.material.button.MaterialButton
                    android:id="@+id/btnOpenCodespace"
                    android:layout_width="0dp"
                    android:layout_height="34dp"
                    android:layout_weight="1"
                    android:insetTop="0dp"
                    android:insetBottom="0dp"
                    android:paddingHorizontal="6dp"
                    android:text="@string/action_open_codespace"
                    android:textColor="@color/oled_black"
                    android:textSize="11sp"
                    app:backgroundTint="@color/accent_primary"
                    app:cornerRadius="4dp" />
            </LinearLayout>

            <LinearLayout
                android:id="@+id/containerRecentRepos"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="6dp"
                android:orientation="vertical" />
        </LinearLayout>
        </LinearLayout>

        <View
            android:layout_width="match_parent"
            android:layout_height="1dp"
            android:layout_marginVertical="10dp"
            android:background="@color/hairline_border" />

        <!-- 2. Pinch-Free Desktop VS Code UI Scale / Zoom Control (65% - 100%) -->
        <LinearLayout
            android:id="@+id/headerUiScale"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:clickable="true"
            android:focusable="true"
            android:gravity="center_vertical"
            android:orientation="horizontal"
            android:paddingVertical="6dp">

            <TextView
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_weight="1"
                android:fontFamily="monospace"
                android:text="@string/section_ui_scale"
                android:textColor="@color/text_secondary"
                android:textSize="11sp"
                android:textStyle="bold" />

            <TextView
                android:id="@+id/tvUiScaleValue"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:fontFamily="monospace"
                android:text="80%"
                android:textColor="@color/accent_primary"
                android:textSize="12sp"
                android:textStyle="bold" />
        </LinearLayout>

        <LinearLayout
            android:id="@+id/scaleControlContent"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:visibility="gone"
            android:orientation="vertical">

        <com.google.android.material.slider.Slider
            android:id="@+id/sliderUiScale"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:stepSize="5"
            android:value="80"
            android:valueFrom="65"
            android:valueTo="100"
            app:thumbColor="@color/accent_primary"
            app:tickColorActive="@color/oled_black"
            app:tickColorInactive="@color/hairline_border"
            app:trackColorActive="@color/accent_primary"
            app:trackColorInactive="@color/vscode_surface" />

        <LinearLayout
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="horizontal">

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnScale65"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="0dp"
                android:layout_height="30dp"
                android:layout_marginEnd="4dp"
                android:layout_weight="1"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="2dp"
                android:text="65%"
                android:textColor="@color/text_secondary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnScale75"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="0dp"
                android:layout_height="30dp"
                android:layout_marginEnd="4dp"
                android:layout_weight="1"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="2dp"
                android:text="75%"
                android:textColor="@color/text_secondary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnScale85"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="0dp"
                android:layout_height="30dp"
                android:layout_marginEnd="4dp"
                android:layout_weight="1"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="2dp"
                android:text="85%"
                android:textColor="@color/text_secondary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnScale100"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="0dp"
                android:layout_height="30dp"
                android:layout_weight="1"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="2dp"
                android:text="100%"
                android:textColor="@color/text_secondary"
                android:textSize="11sp"
                app:backgroundTint="@color/vscode_surface"
                app:cornerRadius="4dp"
                app:strokeColor="@color/hairline_border" />
        </LinearLayout>
        </LinearLayout>

        <View
            android:layout_width="match_parent"
            android:layout_height="1dp"
            android:layout_marginVertical="10dp"
            android:background="@color/hairline_border" />

        <!-- 3. Multi-ID GitHub Containers (Isolated contextId) -->
        <TextView
            android:id="@+id/headerContainers"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:clickable="true"
            android:focusable="true"
            android:fontFamily="monospace"
            android:text="@string/section_containers"
            android:textColor="@color/text_secondary"
            android:textSize="11sp"
            android:textStyle="bold"
            android:paddingVertical="6dp" />

        <LinearLayout
            android:id="@+id/containerProfilesSection"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="vertical">

        <LinearLayout
            android:id="@+id/containerProfileList"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:orientation="vertical" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnPickGoogleId"
            android:layout_width="match_parent"
            android:layout_height="38dp"
            android:layout_marginTop="8dp"
            android:insetTop="0dp"
            android:insetBottom="0dp"
            android:text="@string/pick_google_id"
            android:textColor="@color/oled_black"
            android:textSize="12sp"
            app:backgroundTint="@color/accent_primary"
            app:cornerRadius="4dp" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnAddProfile"
            style="@style/Widget.Material3.Button.OutlinedButton"
            android:layout_width="match_parent"
            android:layout_height="36dp"
            android:layout_marginTop="6dp"
            android:insetTop="0dp"
            android:insetBottom="0dp"
            android:text="@string/add_profile"
            android:textColor="@color/text_primary"
            android:textSize="12sp"
            app:backgroundTint="@color/vscode_surface"
            app:cornerRadius="4dp"
            app:strokeColor="@color/hairline_border" />
        </LinearLayout>

        <View
            android:layout_width="match_parent"
            android:layout_height="1dp"
            android:layout_marginVertical="10dp"
            android:background="@color/hairline_border" />

        <!-- 4. Session Keep-Alive & GitHub Auto-Update -->
        <com.google.android.material.materialswitch.MaterialSwitch
            android:id="@+id/switchKeepAlive"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="@string/keep_alive_toggle"
            android:textColor="@color/text_primary"
            android:textSize="12sp" />

        <com.google.android.material.button.MaterialButton
            android:id="@+id/btnCheckUpdates"
            style="@style/Widget.Material3.Button.OutlinedButton"
            android:layout_width="match_parent"
            android:layout_height="36dp"
            android:layout_marginTop="6dp"
            android:insetTop="0dp"
            android:insetBottom="0dp"
            android:text="@string/check_updates"
            android:textColor="@color/text_primary"
            android:textSize="12sp"
            app:backgroundTint="@color/vscode_surface"
            app:cornerRadius="4dp"
            app:strokeColor="@color/hairline_border" />

        <TextView
            android:id="@+id/tvAppVersion"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:fontFamily="monospace"
            android:textColor="@color/text_secondary"
            android:textSize="10sp" />

    </LinearLayout>
</ScrollView>
`,
    },
    {
      path: 'app/src/main/res/layout/dialog_update.xml',
      name: 'dialog_update.xml',
      language: 'xml',
      category: 'resources',
      summary: 'VS Code dark (#1E1E1E) in-app GitHub Releases auto-update dialog with release notes and live APK download progress bar.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@color/vscode_surface"
    android:orientation="vertical"
    android:padding="16dp">

    <TextView
        android:id="@+id/tvUpdateTitle"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:textColor="@color/text_primary"
        android:textSize="16sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/tvUpdateMeta"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:fontFamily="monospace"
        android:textColor="@color/accent_primary"
        android:textSize="11sp" />

    <ScrollView
        android:layout_width="match_parent"
        android:layout_height="150dp"
        android:layout_marginTop="10dp"
        android:background="@color/oled_black"
        android:padding="10dp">

        <TextView
            android:id="@+id/tvReleaseNotes"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:fontFamily="monospace"
            android:lineSpacingMultiplier="1.3"
            android:textColor="@color/text_secondary"
            android:textSize="11sp" />
    </ScrollView>

    <ProgressBar
        android:id="@+id/progressDownload"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="4dp"
        android:layout_marginTop="12dp"
        android:max="100"
        android:progressTint="@color/accent_primary"
        android:visibility="gone" />

    <TextView
        android:id="@+id/tvDownloadStatus"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="6dp"
        android:fontFamily="monospace"
        android:textColor="@color/text_secondary"
        android:textSize="11sp"
        android:visibility="gone" />

</LinearLayout>
`,
    },
  ];
}
