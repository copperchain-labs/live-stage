package com.livestage.app

import android.app.Activity
import android.content.Intent
import android.os.Handler
import android.os.Looper
import com.google.android.gms.auth.api.signin.GoogleSignIn
import com.google.android.gms.auth.api.signin.GoogleSignInClient
import com.google.android.gms.auth.api.signin.GoogleSignInOptions
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.common.api.ApiException

/**
 * Rock-solid native Android Google Account Picker floating directly over Live Stage
 * using Google Play Services GoogleSignInClient + Activity.onActivityResult.
 * Avoids Android 14 Credential Manager / HiddenActivity freezes and crashes on plain Activity.
 */
@Suppress("DEPRECATION")
class NativeGoogleSignIn(
    private val activity: Activity,
    private val onToken: (idToken: String) -> Unit,
    private val onError: (msg: String) -> Unit
) {
    companion object {
        const val REQUEST_CODE = 205
        const val WEB_CLIENT_ID = "715680114318-lrds75m04nknqvcr0gg0cfqipsc4lcdt.apps.googleusercontent.com"
    }

    private val handler = Handler(Looper.getMainLooper())
    @Volatile private var inFlight = false
    private var timeoutRunnable: Runnable? = null

    private fun buildClient(): GoogleSignInClient {
        val gso = GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
            .requestIdToken(WEB_CLIENT_ID)
            .requestEmail()
            .build()
        return GoogleSignIn.getClient(activity, gso)
    }

    private fun clearTimeout() {
        timeoutRunnable?.let { handler.removeCallbacks(it) }
        timeoutRunnable = null
    }

    fun signIn() {
        if (inFlight) return
        try {
            val avail = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(activity)
            if (avail != ConnectionResult.SUCCESS) {
                onError("Google Play Services no está disponible o necesita actualización (código $avail).")
                return
            }
            inFlight = true
            clearTimeout()
            val t = Runnable {
                if (inFlight) {
                    inFlight = false
                    onError("Tiempo de espera agotado al abrir Google. Intentá de nuevo.")
                }
            }
            timeoutRunnable = t
            handler.postDelayed(t, 45000L)

            val client = buildClient()
            val launchPicker = {
                try {
                    activity.startActivityForResult(client.signInIntent, REQUEST_CODE)
                } catch (e: Throwable) {
                    inFlight = false
                    clearTimeout()
                    onError("No se pudo abrir el selector de Google: ${e.message ?: "error interno"}")
                }
            }

            // Clear cached account so the dark "Elegir una cuenta" picker ALWAYS appears cleanly
            try {
                client.signOut().addOnCompleteListener(activity) { launchPicker() }
            } catch (_: Throwable) {
                launchPicker()
            }
        } catch (t: Throwable) {
            inFlight = false
            clearTimeout()
            onError("Error iniciando Google Sign-In: ${t.message ?: t.javaClass.simpleName}")
        }
    }

    fun handleActivityResult(resultCode: Int, data: Intent?) {
        inFlight = false
        clearTimeout()
        if (data == null) {
            onError(if (resultCode == Activity.RESULT_CANCELED) "Inicio de sesión cancelado" else "Google no devolvió datos de sesión")
            return
        }
        try {
            val task = GoogleSignIn.getSignedInAccountFromIntent(data)
            val account = task.getResult(ApiException::class.java)
            val idTok = account?.idToken ?: ""
            if (idTok.isNotBlank()) {
                onToken(idTok)
            } else {
                onError("Google no devolvió idToken (verificá el Web Client ID y el SHA-1 en Firebase).")
            }
        } catch (e: ApiException) {
            val msg = when (e.statusCode) {
                12501 -> "Inicio de sesión cancelado"
                10 -> "Error 10 (SHA-1): Verificá la huella SHA-1 del certificado en Firebase Console → Configuración → App Android com.livestage.app."
                12500 -> "Error 12500: Falta configurar el correo de soporte en Firebase Console → Configuración del proyecto."
                7 -> "Sin conexión a internet para verificar tu cuenta de Google."
                12502 -> "Ya hay un inicio de sesión en curso. Probá de nuevo en un segundo."
                else -> "Error de Google Sign-In (código ${e.statusCode}): ${e.message ?: ""}".trim()
            }
            onError(msg)
        } catch (t: Throwable) {
            onError("Error procesando cuenta de Google: ${t.message ?: t.javaClass.simpleName}")
        }
    }

    fun release() {
        inFlight = false
        clearTimeout()
    }
}
