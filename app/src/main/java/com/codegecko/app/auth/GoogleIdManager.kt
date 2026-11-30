package com.codegecko.app.auth

import android.app.Activity
import android.accounts.AccountManager
import android.content.Context
import android.content.Intent
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.codegecko.app.BuildConfig
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import java.security.MessageDigest
import java.util.UUID

class GoogleIdManager(context: Context) {

    data class GoogleAccountSelection(
        val email: String,
        val displayName: String?,
        val idToken: String,
        val profilePictureUri: String?
    )

    private val credentialManager = CredentialManager.create(context)

    fun createPhoneAccountPickerIntent(): Intent =
        AccountManager.newChooseAccountIntent(
            null,
            null,
            arrayOf("com.google"),
            null,
            null,
            null,
            null
        )

    fun emailFromAccountPickerResult(data: Intent?): String? =
        data?.getStringExtra(AccountManager.KEY_ACCOUNT_NAME)
            ?.trim()
            ?.takeIf { it.isNotEmpty() && android.util.Patterns.EMAIL_ADDRESS.matcher(it).matches() }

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
        if (serverClientId.isBlank()) {
            return Result.failure(IllegalStateException("Google sign-in is not configured for this build."))
        }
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
                Result.failure(IllegalStateException("Unexpected credential type: ${credential.type}"))
            }
        } catch (e: GetCredentialCancellationException) {
            Result.failure(IllegalStateException("Google ID picker dismissed"))
        } catch (e: NoCredentialException) {
            Result.failure(IllegalStateException("No signed-in Google accounts found on this device"))
        } catch (e: GoogleIdTokenParsingException) {
            Result.failure(IllegalStateException("Failed to parse Google ID token: ${e.localizedMessage}"))
        } catch (e: GetCredentialException) {
            Result.failure(IllegalStateException("Credential Manager error: ${e.localizedMessage}"))
        }
    }

    private fun generateHashedNonce(): String {
        val raw = UUID.randomUUID().toString()
        val digest = MessageDigest.getInstance("SHA-256").digest(raw.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }
    }
}
