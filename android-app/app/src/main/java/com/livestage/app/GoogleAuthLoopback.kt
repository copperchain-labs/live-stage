package com.livestage.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.Executors

/**
 * Real Google Sign-In bridge for Android APK WebViews without heavy Play Services dependencies.
 * Serves a minimal Firebase Auth page on http://localhost:<port>/auth (localhost is pre-authorized
 * in Firebase project live-stage-e29de), opens the system browser (Chrome), receives the OAuth
 * idToken / accessToken via POST /done, and returns focus via livestage://auth deep link.
 */
class GoogleAuthLoopback(
    private val context: Context,
    private val onToken: (idToken: String, accessToken: String) -> Unit,
    private val onError: (msg: String) -> Unit
) {
    private val pool = Executors.newSingleThreadExecutor()
    @Volatile private var server: ServerSocket? = null
    @Volatile private var active = false

    fun start() {
        stop()
        active = true
        pool.execute {
            var ss: ServerSocket? = null
            try {
                val loop = InetAddress.getByName("127.0.0.1")
                ss = try {
                    ServerSocket(18495, 8, loop)
                } catch (_: Exception) {
                    ServerSocket(0, 8, loop)
                }
                ss.soTimeout = 180_000
                server = ss
                val port = ss.localPort
                val url = "http://localhost:$port/auth"

                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)

                val deadline = System.currentTimeMillis() + 180_000L
                while (active && System.currentTimeMillis() < deadline) {
                    val sock = try {
                        ss.accept()
                    } catch (_: SocketTimeoutException) {
                        break
                    } catch (_: Exception) {
                        break
                    }
                    val finished = handleClient(sock)
                    if (finished) break
                }
            } catch (e: Exception) {
                if (active) onError(e.message ?: "No se pudo iniciar Google Sign-In")
            } finally {
                try { ss?.close() } catch (_: Exception) {}
                if (server === ss) server = null
                active = false
            }
        }
    }

    private fun handleClient(sock: Socket): Boolean {
        try {
            sock.soTimeout = 8000
            val inp = sock.getInputStream()
            val reader = BufferedReader(InputStreamReader(inp, Charsets.UTF_8))
            val reqLine = reader.readLine() ?: return false
            val parts = reqLine.split(" ")
            val method = parts.getOrNull(0) ?: "GET"
            val path = (parts.getOrNull(1) ?: "/").substringBefore("?")

            var contentLen = 0
            while (true) {
                val line = reader.readLine() ?: break
                if (line.isEmpty()) break
                if (line.lowercase().startsWith("content-length:")) {
                    contentLen = line.substringAfter(":").trim().toIntOrNull() ?: 0
                }
            }

            val out = sock.getOutputStream()
            if (method == "POST" && path == "/done") {
                val buf = CharArray(minOf(contentLen, 65536))
                var readTotal = 0
                while (readTotal < buf.size) {
                    val r = reader.read(buf, readTotal, buf.size - readTotal)
                    if (r <= 0) break
                    readTotal += r
                }
                val bodyStr = String(buf, 0, readTotal)
                val obj = try { JSONObject(bodyStr) } catch (_: Exception) { JSONObject() }
                val idToken = obj.optString("idToken", "")
                val accessToken = obj.optString("accessToken", "")
                val errMsg = obj.optString("error", "")

                val respBody = """{"ok":true}""".toByteArray(Charsets.UTF_8)
                val hdr = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${respBody.size}\r\nConnection: close\r\n\r\n"
                out.write(hdr.toByteArray(Charsets.UTF_8))
                out.write(respBody)
                out.flush()

                if (errMsg.isNotBlank()) {
                    onError(errMsg)
                    return true
                }
                if (idToken.isNotBlank() || accessToken.isNotBlank()) {
                    onToken(idToken, accessToken)
                    return true
                }
                return false
            }

            if (path == "/auth" || path == "/") {
                val html = AUTH_HTML.toByteArray(Charsets.UTF_8)
                val hdr = "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: ${html.size}\r\nConnection: close\r\n\r\n"
                out.write(hdr.toByteArray(Charsets.UTF_8))
                out.write(html)
                out.flush()
                return false
            }

            val notFound = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            out.write(notFound.toByteArray(Charsets.UTF_8))
            out.flush()
            return false
        } catch (_: Exception) {
            return false
        } finally {
            try { sock.close() } catch (_: Exception) {}
        }
    }

    fun stop() {
        active = false
        val s = server
        server = null
        try { s?.close() } catch (_: Exception) {}
    }

    fun release() {
        stop()
        try { pool.shutdownNow() } catch (_: Exception) {}
    }

    companion object {
        private val AUTH_HTML = """
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Live Stage · Iniciar sesión con Google</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;background:#0b0d12;color:#f5f7fa;font-family:system-ui,-apple-system,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;padding:24px}
  .card{width:min(390px,100%);background:#161922;border:1px solid rgba(255,255,255,.1);border-radius:22px;padding:26px 20px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,.5)}
  h1{margin:0 0 6px;font-size:22px;font-weight:800}
  p{margin:0 0 18px;color:#9aa3b2;font-size:14px;line-height:1.45}
  .btn{width:100%;height:50px;border-radius:14px;border:none;background:#fff;color:#111827;font-size:15px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:10px;cursor:pointer}
  .btn:active{transform:scale(.98)}
  .btn:disabled{opacity:.6}
  .st{margin-top:14px;font-size:13px;color:#60a5fa;min-height:20px;word-break:break-word}
  .err{color:#f87171}
  .ok{color:#34d399}
  .back{margin-top:14px;display:inline-block;padding:10px 18px;border-radius:12px;background:#1a8cff;color:#fff;text-decoration:none;font-weight:700;font-size:14px}
</style>
<script src="https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js"></script>
<script src="https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js"></script>
</head>
<body>
<div class="card">
  <h1>Live Stage</h1>
  <p>Elegí tu cuenta de Google para sincronizar tus canciones, eventos y grupos en la nube.</p>
  <button id="goBtn" class="btn" type="button">
    <svg width="20" height="20" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z"/><path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10.1 0 12s.5 3.8 1.3 5.4l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>
    <span>Continuar con Google</span>
  </button>
  <div id="st" class="st"></div>
  <a id="backLink" class="back" href="livestage://auth?ok=1" style="display:none">Volver a Live Stage</a>
</div>
<script>
  const cfg = {
    apiKey: "AIzaSyClxUvVyktkhBuCeDxZ2fWxZW80Yv9jSZ8",
    authDomain: "live-stage-e29de.firebaseapp.com",
    projectId: "live-stage-e29de",
    storageBucket: "live-stage-e29de.firebasestorage.app",
    messagingSenderId: "715680114318",
    appId: "1:715680114318:web:99ea9e943a7322f2c34bdf"
  };
  const st = document.getElementById("st");
  const btn = document.getElementById("goBtn");
  const backLink = document.getElementById("backLink");
  firebase.initializeApp(cfg);
  const auth = firebase.auth();

  async function finishWithCred(cred) {
    const idToken = cred && cred.idToken ? cred.idToken : "";
    const accessToken = cred && cred.accessToken ? cred.accessToken : "";
    if (!idToken && !accessToken) throw new Error("Google no devolvió token de sesión.");
    st.className = "st ok";
    st.textContent = "✓ Cuenta verificada. Volviendo a Live Stage...";
    await fetch("/done", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, accessToken })
    });
    backLink.style.display = "inline-block";
    window.location.href = "livestage://auth?ok=1";
  }

  auth.getRedirectResult().then((res) => {
    if (res && res.credential) finishWithCred(res.credential);
  }).catch((e) => {
    st.className = "st err";
    st.textContent = e.message || "Error autenticando con Google";
  });

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    st.className = "st";
    st.textContent = "Abriendo selector de cuentas de Google...";
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      const res = await auth.signInWithPopup(provider);
      await finishWithCred(res.credential);
    } catch (e) {
      const code = String(e && e.code || "");
      if (code.includes("popup")) {
        st.textContent = "Redirigiendo a Google...";
        auth.signInWithRedirect(provider);
      } else {
        btn.disabled = false;
        st.className = "st err";
        st.textContent = code.includes("operation-not-allowed")
          ? "Activá el proveedor 'Google' en Firebase Console → Authentication → Sign-in method."
          : (e.message || "No se pudo completar el inicio con Google");
      }
    }
  });
</script>
</body>
</html>
        """.trimIndent()
    }
}
