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
        android:icon="@mipmap/ic_launcher"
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
      summary: 'Pure OLED black-and-white palette with sharp vermilion high-alertness accent.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="oled_black">#000000</color>
    <color name="surface_panel">#0B0B0B</color>
    <color name="surface_elevated">#141414</color>
    <color name="hairline_border">#262626</color>
    <color name="text_primary">#FFFFFF</color>
    <color name="text_secondary">#A3A3A3</color>
    <color name="accent_alert">#FF4D00</color>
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
      summary: 'Minimalist high-contrast Material 3 pure black dark theme with black status and navigation bars.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.CodeGecko" parent="Theme.Material3.Dark.NoActionBar">
        <item name="colorPrimary">@color/accent_alert</item>
        <item name="colorOnPrimary">@color/oled_black</item>
        <item name="colorSurface">@color/oled_black</item>
        <item name="colorOnSurface">@color/text_primary</item>
        <item name="android:colorBackground">@color/oled_black</item>
        <item name="android:windowBackground">@color/oled_black</item>
        <item name="android:statusBarColor">@color/oled_black</item>
        <item name="android:navigationBarColor">@color/oled_black</item>
        <item name="android:windowLightStatusBar">false</item>
    </style>
</resources>
`,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      name: 'strings.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Application string resources for UI labels, foreground service notifications, and dialogs.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">CodeGecko</string>
    <string name="keep_alive_channel_name">Codespaces WebSocket Keep-Alive</string>
    <string name="keep_alive_notification_title">Codespace Session Active</string>
    <string name="keep_alive_notification_body">Holding WakeLock and Wi-Fi lock to prevent terminal disconnects.</string>
    <string name="action_stop_keep_alive">Stop</string>
    <string name="drawer_title">GitHub Containers</string>
    <string name="add_profile">Add Account Container</string>
    <string name="pick_google_id">Sign in / Pick Google ID</string>
    <string name="check_updates">Check GitHub Releases</string>
    <string name="keep_alive_toggle">Keep WebSockets Alive</string>
</resources>
`,
    },
    {
      path: 'app/src/main/res/drawable/bg_key_cap.xml',
      name: 'bg_key_cap.xml',
      language: 'xml',
      category: 'resources',
      summary: 'High-contrast sharp keycap drawable for the native coding toolbar.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<ripple xmlns:android="http://schemas.android.com/apk/res/android"
    android:color="#40FFFFFF">
    <item>
        <shape android:shape="rectangle">
            <solid android:color="@color/surface_elevated" />
            <stroke
                android:width="1dp"
                android:color="@color/hairline_border" />
            <corners android:radius="6dp" />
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
      summary: 'High-alertness vermilion keycap state for sticky Ctrl/Alt modifiers and active shortcuts.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android"
    android:shape="rectangle">
    <solid android:color="@color/accent_alert" />
    <corners android:radius="6dp" />
</shape>
`,
    },
    {
      path: 'app/src/main/res/layout/activity_main.xml',
      name: 'activity_main.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Main layout combining DrawerLayout, full-bleed GeckoView, compact top bar, popup close bar, and IME-pinned CodingToolbarView.',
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
        android:orientation="vertical"
        android:background="@color/oled_black">

        <!-- Compact Minimalist Header Bar (hidden in Full Screen mode) -->
        <LinearLayout
            android:id="@+id/topBar"
            android:layout_width="match_parent"
            android:layout_height="44dp"
            android:background="@color/oled_black"
            android:gravity="center_vertical"
            android:orientation="horizontal"
            android:paddingHorizontal="10dp">

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnProfileMenu"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="wrap_content"
                android:layout_height="34dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="10dp"
                android:text="ID 1"
                android:textColor="@color/text_primary"
                android:textSize="12sp"
                app:cornerRadius="6dp"
                app:strokeColor="@color/hairline_border"
                app:strokeWidth="1dp" />

            <TextView
                android:id="@+id/tvCurrentUrl"
                android:layout_width="0dp"
                android:layout_height="wrap_content"
                android:layout_marginHorizontal="10dp"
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
                android:layout_height="34dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="8dp"
                android:text="Close Auth"
                android:textColor="@color/accent_alert"
                android:textSize="11sp"
                android:visibility="gone" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnViewMode"
                style="@style/Widget.Material3.Button.TextButton"
                android:layout_width="wrap_content"
                android:layout_height="34dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="8dp"
                android:text="Code"
                android:textColor="@color/text_primary"
                android:textSize="12sp" />

            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnReload"
                style="@style/Widget.Material3.Button.TextButton"
                android:layout_width="wrap_content"
                android:layout_height="34dp"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="8dp"
                android:text="Reload"
                android:textColor="@color/text_secondary"
                android:textSize="12sp" />
        </LinearLayout>

        <ProgressBar
            android:id="@+id/progressLoad"
            style="?android:attr/progressBarStyleHorizontal"
            android:layout_width="match_parent"
            android:layout_height="2dp"
            android:max="100"
            android:progressDrawable="@android:drawable/progress_horizontal"
            android:progressTint="@color/accent_alert"
            android:visibility="gone" />

        <!-- Primary GeckoView Canvas -->
        <FrameLayout
            android:layout_width="match_parent"
            android:layout_height="0dp"
            android:layout_weight="1">

            <org.mozilla.geckoview.GeckoView
                android:id="@+id/geckoView"
                android:layout_width="match_parent"
                android:layout_height="match_parent"
                android:autofillHints="emailAddress,username,password"
                android:importantForAutofill="yes" />

            <!-- Minimal Exit Fullscreen Trigger -->
            <com.google.android.material.button.MaterialButton
                android:id="@+id/btnExitFullscreen"
                style="@style/Widget.Material3.Button.OutlinedButton"
                android:layout_width="wrap_content"
                android:layout_height="32dp"
                android:layout_gravity="top|end"
                android:layout_margin="8dp"
                android:alpha="0.85"
                android:insetTop="0dp"
                android:insetBottom="0dp"
                android:minWidth="0dp"
                android:paddingHorizontal="10dp"
                android:text="Exit Full"
                android:textColor="@color/text_primary"
                android:textSize="11sp"
                android:visibility="gone"
                app:backgroundTint="@color/oled_black"
                app:cornerRadius="6dp"
                app:strokeColor="@color/hairline_border" />
        </FrameLayout>

        <!-- Native Coding Toolbar pinned directly above Android IME -->
        <${config.packageName}.CodingToolbarView
            android:id="@+id/codingToolbar"
            android:layout_width="match_parent"
            android:layout_height="wrap_content" />

    </LinearLayout>

    <!-- Slide-out Multi-ID Container & Settings Drawer -->
    <include
        android:id="@+id/drawerProfiles"
        layout="@layout/drawer_profiles"
        android:layout_width="304dp"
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
      summary: 'Two-row horizontally scrollable native coding bar housing shortcuts, modifiers, arrows, and symbols.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@color/oled_black"
    android:orientation="vertical"
    android:paddingVertical="4dp">

    <View
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:background="@color/hairline_border" />

    <!-- Row 1: One-tap VS Code / Copilot Shortcuts + Clipboard Sync -->
    <HorizontalScrollView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:clipToPadding="false"
        android:paddingHorizontal="6dp"
        android:paddingTop="4dp"
        android:scrollbars="none">

        <LinearLayout
            android:id="@+id/rowShortcuts"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:gravity="center_vertical"
            android:orientation="horizontal" />
    </HorizontalScrollView>

    <!-- Row 2: Sticky Modifiers, Navigation Arrows, Coding Symbols -->
    <HorizontalScrollView
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:clipToPadding="false"
        android:paddingHorizontal="6dp"
        android:paddingTop="4dp"
        android:paddingBottom="2dp"
        android:scrollbars="none">

        <LinearLayout
            android:id="@+id/rowKeys"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:gravity="center_vertical"
            android:orientation="horizontal" />
    </HorizontalScrollView>

</LinearLayout>
`,
    },
    {
      path: 'app/src/main/res/layout/drawer_profiles.xml',
      name: 'drawer_profiles.xml',
      language: 'xml',
      category: 'resources',
      summary: 'Slide-out Multi-ID container switcher drawer with KeepAlive WakeLock toggle and GitHub Releases update checker.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="304dp"
    android:layout_height="match_parent"
    android:background="@color/surface_panel"
    android:orientation="vertical"
    android:padding="16dp">

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="@string/drawer_title"
        android:textColor="@color/text_primary"
        android:textSize="18sp"
        android:textStyle="bold" />

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:text="Each profile runs in an isolated GeckoView contextId container."
        android:textColor="@color/text_secondary"
        android:textSize="12sp" />

    <View
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:layout_marginVertical="14dp"
        android:background="@color/hairline_border" />

    <ScrollView
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1">

        <LinearLayout
            android:id="@+id/containerProfileList"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:orientation="vertical" />
    </ScrollView>

    <com.google.android.material.button.MaterialButton
        android:id="@+id/btnPickGoogleId"
        android:layout_width="match_parent"
        android:layout_height="44dp"
        android:layout_marginTop="12dp"
        android:text="@string/pick_google_id"
        android:textColor="@color/oled_black"
        app:backgroundTint="@color/accent_alert"
        app:cornerRadius="8dp" />

    <com.google.android.material.button.MaterialButton
        android:id="@+id/btnAddProfile"
        style="@style/Widget.Material3.Button.OutlinedButton"
        android:layout_width="match_parent"
        android:layout_height="42dp"
        android:layout_marginTop="8dp"
        android:text="@string/add_profile"
        android:textColor="@color/text_primary"
        app:cornerRadius="8dp"
        app:strokeColor="@color/hairline_border" />

    <View
        android:layout_width="match_parent"
        android:layout_height="1dp"
        android:layout_marginVertical="14dp"
        android:background="@color/hairline_border" />

    <com.google.android.material.materialswitch.MaterialSwitch
        android:id="@+id/switchKeepAlive"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="@string/keep_alive_toggle"
        android:textColor="@color/text_primary"
        android:textSize="13sp" />

    <com.google.android.material.button.MaterialButton
        android:id="@+id/btnCheckUpdates"
        style="@style/Widget.Material3.Button.OutlinedButton"
        android:layout_width="match_parent"
        android:layout_height="44dp"
        android:layout_marginTop="10dp"
        android:text="@string/check_updates"
        android:textColor="@color/text_primary"
        app:cornerRadius="8dp"
        app:strokeColor="@color/hairline_border" />

    <TextView
        android:id="@+id/tvAppVersion"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="10dp"
        android:fontFamily="monospace"
        android:textColor="@color/text_secondary"
        android:textSize="11sp" />

</LinearLayout>
`,
    },
    {
      path: 'app/src/main/res/layout/dialog_update.xml',
      name: 'dialog_update.xml',
      language: 'xml',
      category: 'resources',
      summary: 'In-app GitHub Releases auto-update dialog with release notes and live APK download progress bar.',
      content: `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:background="@color/surface_panel"
    android:orientation="vertical"
    android:padding="20dp">

    <TextView
        android:id="@+id/tvUpdateTitle"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:textColor="@color/text_primary"
        android:textSize="18sp"
        android:textStyle="bold" />

    <TextView
        android:id="@+id/tvUpdateMeta"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:fontFamily="monospace"
        android:textColor="@color/accent_alert"
        android:textSize="12sp" />

    <ScrollView
        android:layout_width="match_parent"
        android:layout_height="160dp"
        android:layout_marginTop="12dp"
        android:background="@color/oled_black"
        android:padding="12dp">

        <TextView
            android:id="@+id/tvReleaseNotes"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:fontFamily="monospace"
            android:lineSpacingMultiplier="1.3"
            android:textColor="@color/text_secondary"
            android:textSize="12sp" />
    </ScrollView>

    <ProgressBar
        android:id="@+id/progressDownload"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="6dp"
        android:layout_marginTop="14dp"
        android:max="100"
        android:progressTint="@color/accent_alert"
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
