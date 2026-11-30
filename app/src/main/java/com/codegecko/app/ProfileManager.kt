package com.codegecko.app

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
        val cleanName = name.trim().ifEmpty { "ID ${_state.value.profiles.size + 1}" }
        val uid = UUID.randomUUID().toString().take(8)
        val created = GitHubProfile(
            id = "profile_$uid",
            name = cleanName,
            contextId = "gh_container_$uid",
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

    fun linkGoogleEmail(profileId: String, email: String) {
        val cleanEmail = email.trim()
        if (cleanEmail.isEmpty()) return
        val current = _state.value
        if (current.profiles.none { it.id == profileId }) return
        val updatedProfiles = current.profiles.map { profile ->
            if (profile.id == profileId) profile.copy(linkedGoogleEmail = cleanEmail) else profile
        }
        updateAndPersist(current.copy(profiles = updatedProfiles))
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
