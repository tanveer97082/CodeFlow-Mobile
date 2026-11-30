package com.codegecko.app.updater

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.Settings
import androidx.core.content.FileProvider
import com.codegecko.app.BuildConfig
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
            "https://api.github.com/repos/${BuildConfig.GITHUB_OWNER}/${BuildConfig.GITHUB_REPO}/releases/latest"

        val request = Request.Builder()
            .url(endpoint)
            .header("Accept", "application/vnd.github+json")
            .header("User-Agent", "CodeGecko-Android/${BuildConfig.VERSION_NAME}")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    error("GitHub API HTTP ${response.code}")
                }
                val body = response.body?.string() ?: error("Empty release payload")
                val json = JSONObject(body)
                val tagName = json.getString("tag_name")
                val notes = json.optString("body", "")
                val assets = json.optJSONArray("assets")

                var apkUrl = ""
                var apkName = "CodeGecko-$tagName.apk"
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
                    error("Latest GitHub release does not contain an APK asset.")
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
            .header("User-Agent", "CodeGecko-Android/${BuildConfig.VERSION_NAME}")
            .build()

        runCatching {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    error("APK download failed: HTTP ${response.code}")
                }
                val body = response.body ?: error("Missing APK response body")
                val totalBytes = body.contentLength().takeIf { it > 0L } ?: release.assetSizeBytes
                val downloadDir = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                    ?: File(context.cacheDir, "updates").apply { mkdirs() }
                if (!downloadDir.exists() && !downloadDir.mkdirs()) {
                    error("Could not create APK download directory.")
                }
                val targetFile = File(downloadDir, File(release.apkFileName).name)
                val temporaryFile = File(downloadDir, "${targetFile.name}.part")

                try {
                    body.byteStream().use { input ->
                        FileOutputStream(temporaryFile).use { output ->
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
                            if (totalBytes > 0L && downloaded != totalBytes) {
                                error("APK download was incomplete ($downloaded of $totalBytes bytes).")
                            }
                        }
                    }
                    if (targetFile.exists() && !targetFile.delete()) {
                        error("Could not replace the previous downloaded APK.")
                    }
                    if (!temporaryFile.renameTo(targetFile)) {
                        error("Could not finalize the downloaded APK.")
                    }
                    _state.value = UpdateState.Downloading(100)
                    _state.value = UpdateState.ReadyToInstall(targetFile)
                } finally {
                    if (temporaryFile.exists()) temporaryFile.delete()
                }
            }
        }.onFailure { err ->
            _state.value = UpdateState.Error(err.localizedMessage ?: "Download failed", silent = false)
        }
    }

    fun canInstallPackages(hostContext: Context): Boolean =
        hostContext.packageManager.canRequestPackageInstalls()

    fun requestInstallPermission(hostContext: Context) {
        val permIntent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${hostContext.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        hostContext.startActivity(permIntent)
    }

    fun installApk(hostContext: Context, apkFile: File) {
        if (!canInstallPackages(hostContext)) {
            requestInstallPermission(hostContext)
            return
        }

        val apkUri = FileProvider.getUriForFile(
            hostContext,
            "${hostContext.packageName}.fileprovider",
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
        if (remoteParts.isEmpty() || currentParts.isEmpty()) return false
        val maxLen = maxOf(remoteParts.size, currentParts.size)
        for (i in 0 until maxLen) {
            val r = remoteParts.getOrElse(i) { 0 }
            val c = currentParts.getOrElse(i) { 0 }
            if (r != c) return r > c
        }
        return false
    }

    private fun parseSemVer(raw: String): List<Int> {
        val version = raw.trim()
            .removePrefix("v")
            .removePrefix("V")
            .removeSuffix("-debug")
            .substringBefore("-")
        if (version.isEmpty()) return emptyList()
        val components = version.split(".")
        if (components.any { it.isEmpty() || it.any { character -> !character.isDigit() } }) {
            return emptyList()
        }
        return components.map { it.toIntOrNull() ?: return emptyList() }
    }
}
