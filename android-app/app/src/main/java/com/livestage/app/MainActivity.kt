package com.livestage.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.text.TextUtils
import android.util.Base64
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Live Stage — Standalone Worship Songbook, Band Hub & Multi-Instrument Studio.
 * Recycles the exact battle-tested Live Studio engine (web + native YIN tuner + in-app chord browser + Cloud OTA)
 * with zero GP-200 hardware clutter.
 */
class MainActivity : Activity() {

    companion object {
        val vaultMetaLock = Any()
    }

    private lateinit var webView: WebView
    private var gp200WebView: WebView? = null
    private lateinit var rootContainer: FrameLayout
    private var browserPanel: LinearLayout? = null
    private var browserWebView: WebView? = null
    private var browserTitleView: TextView? = null
    private var browserSubView: TextView? = null
    private var browserProgress: ProgressBar? = null
    private var mvHubPanel: LinearLayout? = null
    private var mvHubContent: FrameLayout? = null
    private var mvHubTitleView: TextView? = null
    private var mvHubSubView: TextView? = null
    private var mvHubProgress: ProgressBar? = null
    private val mvHubWebViews = HashMap<String, WebView>()
    private var mvHubActiveKey: String = ""
    private var mvHubBottomBarDp: Int = 62
    private val mainHandler = Handler(Looper.getMainLooper())
    private var lastAutoImportedUrl: String = ""
    private var autoImportEnabled: Boolean = true
    private var showWebUrlEnabled: Boolean = false
    private var pendingExtractRunnable: Runnable? = null
    private lateinit var usbMidi: Gp200UsbMidi
    private lateinit var mvaveMidi: MvaveUsbMidi
    private lateinit var mvaveBle: MvaveBleDriver
    private lateinit var nativeGoogle: NativeGoogleSignIn
    private val ioPool = Executors.newCachedThreadPool()
    private val usbApiExec = Executors.newSingleThreadExecutor()

    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private val FILE_CHOOSER_REQ = 202
    private val MIC_PERM_REQ = 203
    private val BLE_PERM_REQ = 204
    private var pendingBleScanAfterPerm = false
    @Volatile private var pendingApkInstall = false
    @Volatile private var tunerRunning: Boolean = false
    @Volatile private var tunerRecord: AudioRecord? = null
    private val tunerSessionId = AtomicLong(0L)

    private fun openExternalBrowser(urlStr: String) {
        try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(urlStr)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (_: Exception) {}
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        usbMidi = Gp200UsbMidi(this)
        mvaveMidi = MvaveUsbMidi(this) { st, d1, d2 ->
            evalJs("window.__onMidiMessage && window.__onMidiMessage($st, $d1, $d2);")
        }
        mvaveBle = MvaveBleDriver(
            context = this,
            onState = { st, detail, mode, devName ->
                evalJs("window.__onBleState && window.__onBleState(${JSONObject.quote(st)}, ${JSONObject.quote(detail)}, ${JSONObject.quote(mode)}, ${JSONObject.quote(devName)});")
            },
            onDataHex = { hex ->
                evalJs("window.__onBleData && window.__onBleData(${JSONObject.quote(hex)});")
            },
            onMidiMsg = { st, d1, d2 ->
                evalJs("window.__onMidiMessage && window.__onMidiMessage($st, $d1, $d2);")
            },
            onDeviceFound = { devJson ->
                evalJs("window.__onBleDeviceFound && window.__onBleDeviceFound(${JSONObject.quote(devJson)});")
            }
        )
        nativeGoogle = NativeGoogleSignIn(
            activity = this,
            onToken = { idTok ->
                evalJs("window.__onNativeGoogleAuth && window.__onNativeGoogleAuth(${JSONObject.quote(idTok)}, '');")
            },
            onError = { err ->
                evalJs("window.__onNativeGoogleAuthError && window.__onNativeGoogleAuthError(${JSONObject.quote(err)});")
            }
        )

        webView = WebView(this)
        webView.setBackgroundColor(0xFF000000.toInt())
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    openExternalBrowser(url)
                    return true
                }
                return false
            }

            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    openExternalBrowser(url)
                    return true
                }
                return false
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                runOnUiThread { request?.grant(request.resources) }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                return try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    @Suppress("DEPRECATION")
                    startActivityForResult(Intent.createChooser(intent, "Elegir archivo"), FILE_CHOOSER_REQ)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }

        val ws: WebSettings = webView.settings
        ws.javaScriptEnabled = true
        ws.domStorageEnabled = true
        ws.textZoom = 100
        ws.allowFileAccess = true
        @Suppress("DEPRECATION")
        ws.allowUniversalAccessFromFileURLs = true
        @Suppress("DEPRECATION")
        ws.allowFileAccessFromFileURLs = true
        ws.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        ws.mediaPlaybackRequiresUserGesture = false
        ws.cacheMode = WebSettings.LOAD_DEFAULT

        // Expose under GP200Android so the shared Live Studio engine works seamlessly without changes
        webView.addJavascriptInterface(LiveStageBridge(), "GP200Android")
        rootContainer = FrameLayout(this)
        rootContainer.setBackgroundColor(0xFF000000.toInt())
        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        setContentView(rootContainer)
        loadAppEntry()
    }

    private fun dp(v: Int): Int = TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics
    ).toInt()

    private fun isSearchResultsUrl(url: String): Boolean {
        val u = url.lowercase()
        if (u.isBlank() || u == "about:blank") return true
        if (u.contains("google.") && (u.contains("/search") || u.contains("/sorry") || u.endsWith("google.com/") || u.endsWith("google.com.ar/"))) return true
        if (u.contains("duckduckgo.com/") || u.contains("bing.com/search")) return true
        if (u.contains("cifraclub.com/?q=") || u.contains("cifraclub.com.br/?q=") || u.contains("ultimate-guitar.com/search")) return true
        return false
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun ensureSongBrowserPanel() {
        if (browserPanel != null) return

        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0B0D12"))
            visibility = View.GONE
            isClickable = true
            isFocusable = true
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#131722"))
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        topBar.setOnApplyWindowInsetsListener { v, insets ->
            val topInset = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                insets.getInsets(android.view.WindowInsets.Type.statusBars()).top
            } else {
                @Suppress("DEPRECATION") insets.systemWindowInsetTop
            }
            v.setPadding(dp(8), topInset + dp(8), dp(8), dp(8))
            insets
        }

        fun makeTopBtn(label: String, bgHex: String, fgHex: String): Button {
            return Button(this).apply {
                text = label
                isAllCaps = false
                setTextColor(Color.parseColor(fgHex))
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                setPadding(dp(11), dp(4), dp(11), dp(4))
                minWidth = dp(38)
                minimumWidth = dp(38)
                minHeight = dp(36)
                minimumHeight = dp(36)
                background = GradientDrawable().apply {
                    setColor(Color.parseColor(bgHex))
                    cornerRadius = dp(18).toFloat()
                }
            }
        }

        val closeBtn = makeTopBtn("✕", "#1E2433", "#F3F4F6").apply {
            setOnClickListener { closeSongWebBrowser() }
        }
        val backBtn = makeTopBtn("◀", "#1E2433", "#F3F4F6").apply {
            setOnClickListener {
                val bv = browserWebView
                if (bv != null && bv.canGoBack()) bv.goBack()
                else closeSongWebBrowser()
            }
        }

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), 0, dp(8), 0)
        }
        val titleTv = TextView(this).apply {
            text = "Buscador de canciones"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        val subTv = TextView(this).apply {
            text = "Entrá a una página con acordes para importarlos"
            setTextColor(Color.parseColor("#9CA3AF"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        titleCol.addView(titleTv)
        titleCol.addView(subTv)

        val reloadBtn = makeTopBtn("↻", "#1E2433", "#F3F4F6").apply {
            setOnClickListener {
                lastAutoImportedUrl = ""
                browserSubView?.text = "Recargando página..."
                browserWebView?.reload()
            }
        }
        val importBtn = makeTopBtn("⬇ Importar", "#16A34A", "#FFFFFF").apply {
            setOnClickListener { extractChordsFromBrowser(manual = true) }
        }

        topBar.addView(closeBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            rightMargin = dp(5)
        })
        topBar.addView(backBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        topBar.addView(titleCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        topBar.addView(reloadBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply {
            rightMargin = dp(5)
        })
        topBar.addView(importBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        val prog = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progress = 0
            visibility = View.GONE
        }

        val bv = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B0D12"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            settings.setSupportZoom(true)
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    prog.progress = newProgress
                    prog.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
                }
                override fun onReceivedTitle(view: WebView?, title: String?) {
                    if (!title.isNullOrBlank()) titleTv.text = title
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val u = request?.url?.toString() ?: return false
                    if (u.startsWith("http://") || u.startsWith("https://")) return false
                    return true
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    val curUrl = url ?: return
                    if (isSearchResultsUrl(curUrl)) {
                        subTv.text = if (showWebUrlEnabled) curUrl else "Elegí una página de acordes (LaCuerda, CifraClub, UG...)"
                        return
                    }
                    subTv.text = if (showWebUrlEnabled) curUrl else "Buscando acordes en esta página..."
                    if (autoImportEnabled && curUrl != lastAutoImportedUrl) {
                        scheduleAutoExtract(curUrl, 950L, allowRetry = true)
                    }
                }
            }
        }

        panel.addView(topBar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        panel.addView(prog, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(3)))
        panel.addView(bv, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        rootContainer.addView(
            panel,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        browserPanel = panel
        browserWebView = bv
        browserTitleView = titleTv
        browserSubView = subTv
        browserProgress = prog
    }

    private fun scheduleAutoExtract(expectedUrl: String, delayMs: Long, allowRetry: Boolean) {
        pendingExtractRunnable?.let { mainHandler.removeCallbacks(it) }
        val r = Runnable {
            val panel = browserPanel
            val bv = browserWebView
            if (panel == null || bv == null || panel.visibility != View.VISIBLE) return@Runnable
            if (bv.url != expectedUrl || expectedUrl == lastAutoImportedUrl) return@Runnable
            extractChordsFromBrowser(manual = false) { found ->
                if (!found && allowRetry && browserPanel?.visibility == View.VISIBLE && browserWebView?.url == expectedUrl) {
                    scheduleAutoExtract(expectedUrl, 1600L, allowRetry = false)
                }
            }
        }
        pendingExtractRunnable = r
        mainHandler.postDelayed(r, delayMs)
    }

    private fun openSongWebBrowser(query: String, autoImport: Boolean) {
        runOnUiThread {
            ensureSongBrowserPanel()
            autoImportEnabled = autoImport
            lastAutoImportedUrl = ""
            pendingExtractRunnable?.let { mainHandler.removeCallbacks(it) }
            val trimmed = query.trim()
            val url = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                trimmed
            } else {
                val q = if (trimmed.isNotEmpty()) "$trimmed acordes letra" else "acordes alabanza cifraclub"
                "https://www.google.com/search?q=${URLEncoder.encode(q, "UTF-8")}"
            }
            browserTitleView?.text = if (trimmed.isNotEmpty()) "Buscar: $trimmed" else "Buscar canciones"
            browserSubView?.text = "Cargando resultados de Google..."
            browserPanel?.visibility = View.VISIBLE
            browserWebView?.onResume()
            browserWebView?.clearHistory()
            browserWebView?.loadUrl(url)
        }
    }

    private fun hideSongWebBrowserPreserveSession() {
        runOnUiThread {
            pendingExtractRunnable?.let { mainHandler.removeCallbacks(it) }
            browserPanel?.visibility = View.GONE
            browserWebView?.onPause()
        }
    }

    private fun reopenSongWebBrowserInternal() {
        runOnUiThread {
            val bv = browserWebView ?: return@runOnUiThread
            browserPanel?.visibility = View.VISIBLE
            bv.onResume()
            if (bv.canGoBack()) bv.goBack()
        }
    }

    private fun closeSongWebBrowser() {
        runOnUiThread {
            pendingExtractRunnable?.let { mainHandler.removeCallbacks(it) }
            browserPanel?.visibility = View.GONE
            browserWebView?.let { bv ->
                bv.stopLoading()
                bv.loadUrl("about:blank")
                bv.onPause()
            }
        }
    }

    private fun extractChordsFromBrowser(manual: Boolean, onDone: ((Boolean) -> Unit)? = null) {
        val bv = browserWebView ?: run { onDone?.invoke(false); return }
        val curUrl = bv.url ?: ""
        val js = """
            (() => {
              try {
                const chordTok = /^[A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|no|º|ø|\+|-)?[0-9]{0,2}(?:(?:\([^)\s]{1,8}\)|(?:sus|add|maj|min|dim|aug|no|b|#)[0-9]{0,2}|[b#+-][0-9]{1,2}))*(?:\/[A-G][#b]?)?$/;
                const latinTok = /^(?:Do|Re|Mi|Fa|Sol|La|Si)[#b]?(?:m|maj|min|dim|aug|sus|add|sus4|sus2|add9)?[0-9]{0,2}(?:\/(?:Do|Re|Mi|Fa|Sol|La|Si)[#b]?)?$/i;
                const cleanCloneText = (el) => {
                  const clone = el.cloneNode(true);
                  clone.querySelectorAll('script,style,nav,header,footer,aside,form,button,select,input,textarea,iframe,[class*="comment"],[class*="related"],[class*="share"],[class*="social"],[class*="toolbar"],[class*="menu"],[class*="banner"],[class*="ad-"],[id*="comment"],[id*="related"]').forEach(n => n.remove());
                  clone.querySelectorAll('b,u,strong,span[data-chord],span[class*="chord"],span[class*="cifra"],a[class*="chord"]').forEach(ch => {
                    const t = (ch.textContent || '').trim();
                    if (chordTok.test(t) || latinTok.test(t)) {
                      ch.textContent = ' ' + t + ' ';
                    }
                  });
                  return (clone.innerText || clone.textContent || '').replace(/\u00a0/g, ' ').trim();
                };
                const scoreText = (txt, linkDensity) => {
                  const lines = String(txt || '').split(/\r?\n/);
                  let chordLines = 0, lyricLines = 0, navJunk = 0;
                  for (const ln of lines) {
                    const t = ln.trim();
                    if (!t) continue;
                    if (/^(iniciar sesi[oó]n|registrarse|buscar|men[uú]|inicio|artistas|comentarios|canciones relacionadas|descargar|imprimir|compartir)/i.test(t)) {
                      navJunk++;
                      continue;
                    }
                    const unglued = t.replace(/([A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|º|ø|\+|-)?[0-9]{0,2}(?:\([^)\s]{1,8}\))?(?:\/[A-G][#b]?)?)(?=[A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|º|ø|\+|-|[0-9]|\/|\(|$))/g, '$1 ');
                    const toks = unglued.split(/[\s|()\[\]]+/).filter(Boolean);
                    if (!toks.length) continue;
                    let ch = 0, nn = 0;
                    for (const tk of toks) {
                      if (/^([xX][0-9]+|[0-9]+[xX]|[-–—\/\\.,:;*•·]+)$/.test(tk)) continue;
                      nn++;
                      if (chordTok.test(tk) || latinTok.test(tk)) ch++;
                    }
                    if (nn > 0 && ch / nn >= 0.6 && !(nn === 1 && (toks[0] === 'A' || toks[0] === 'E'))) chordLines++;
                    else if (t.length > 6) lyricLines++;
                  }
                  return {
                    chordLines,
                    lyricLines,
                    score: chordLines * 18 + Math.min(lyricLines, 60) * 2 - navJunk * 25 - Math.round(linkDensity * 80)
                  };
                };
                const cands = [];
                const pushEl = (el, bonus) => {
                  if (!el) return;
                  const txt = cleanCloneText(el);
                  if (txt.length < 40 || txt.length > 35000) return;
                  const linksLen = Array.from(el.querySelectorAll('a')).reduce((acc, a) => acc + (a.textContent || '').trim().length, 0);
                  const linkDensity = Math.min(1, linksLen / Math.max(1, txt.length));
                  const sc = scoreText(txt, linkDensity);
                  if (sc.chordLines === 0 && bonus === 0) return;
                  cands.push({ txt, chordLines: sc.chordLines, lyricLines: sc.lyricLines, score: sc.score + bonus });
                };
                document.querySelectorAll('.cifra_cnt pre, #t_body pre, [data-name="tab"] pre, code pre, .js-tab-content pre, pre').forEach(el => pushEl(el, 50));
                document.querySelectorAll('.cifra_cnt, #t_body, .js-tab-content, [class*="chord-sheet"], [class*="cifra-content"], article').forEach(el => pushEl(el, 0));
                cands.sort((a, b) => b.score - a.score);
                const best = cands[0];
                if (!best) return JSON.stringify({ ok: false });
                const getText = (sel) => {
                  const el = document.querySelector(sel);
                  return el ? (el.innerText || el.textContent || '').trim() : '';
                };
                let title = getText('h1.t1') || getText('#t_H1') || getText('h1') || document.title || '';
                let artist = getText('h2.t3 a') || getText('h2.t3') || getText('.t3 a') || getText('header a[href*="/artist/"]') || getText('h2 a') || '';
                let key = getText('#cifra_tom a') || getText('.cifra_tom a') || '';
                title = title
                  .replace(/\s*[-|–—]\s*(Cifra\s*Club|Ultimate\s*Guitar|LaCuerda(\.net)?|AcordesWeb|E-Chords|Cifras\.com\.br|Letras\.com).*$/i, '')
                  .replace(/\s*(Chords|Acordes|Cifra|Tab|Letra)\s*(by\s+.*)?$/i, '')
                  .trim();
                if (!artist && title.includes(' - ')) {
                  const parts = title.split(' - ');
                  if (parts.length >= 2) { artist = parts[0].trim(); title = parts.slice(1).join(' - ').trim(); }
                }
                const stopRe = /^(comentarios|canciones relacionadas|tambi[eé]n te puede interesar|m[aá]s canciones de|otras versiones|enviada por|©\s*\d{4})/i;
                const cleanLines = [];
                for (const l of best.txt.split(/\r?\n/)) {
                  const tr = l.trim();
                  if (stopRe.test(tr)) break;
                  if (/^(imprimir|auto-?scroll|cifra club|ver acordes|afinaci[oó]n|transponer|tom:|capotraste|iniciar sesi[oó]n|compartir|descargar)/i.test(tr)) continue;
                  cleanLines.push(l);
                }
                const body = cleanLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
                return JSON.stringify({
                  ok: true, title: title || 'Canción importada', artist,
                  key: key.replace(/^tom:\s*/i, '').trim(), body, chordLines: best.chordLines, url: location.href
                });
              } catch (err) {
                return JSON.stringify({ ok: false, error: String(err) });
              }
            })()
        """.trimIndent()

        bv.evaluateJavascript(js) { raw ->
            try {
                val unwrapped = JSONObject("{\"v\":$raw}").optString("v", "")
                if (unwrapped.isBlank()) { onDone?.invoke(false); return@evaluateJavascript }
                val obj = JSONObject(unwrapped)
                val ok = obj.optBoolean("ok", false)
                val chordLines = obj.optInt("chordLines", 0)
                val body = obj.optString("body", "")
                val validAuto = ok && chordLines >= 3 && body.length >= 80
                val validManual = ok && body.length >= 30
                if ((!manual && validAuto) || (manual && validManual)) {
                    lastAutoImportedUrl = curUrl
                    browserSubView?.text = "✓ Acordes importados: ${obj.optString("title")}"
                    val payload = JSONObject.quote(obj.toString())
                    evalJs("window.__onWebSongImported && window.__onWebSongImported(JSON.parse($payload));")
                    hideSongWebBrowserPreserveSession()
                    onDone?.invoke(true)
                } else {
                    browserSubView?.text = if (manual) "No se encontraron acordes acá. Entrá a la página de la canción." else "Navegá hasta los acordes o tocá ⬇ Importar"
                    onDone?.invoke(false)
                }
            } catch (_: Exception) {
                onDone?.invoke(false)
            }
        }
    }

    private fun currentVersionCode(): Long {
        return try {
            val pi = packageManager.getPackageInfo(packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
        } catch (_: Exception) { 1L }
    }

    private fun currentVersionName(): String {
        return try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "1.2.0"
        } catch (_: Exception) { "1.2.0" }
    }

    private fun resolveAppUrl(fileName: String): String {
        val prefs = getSharedPreferences("ls_ota", Context.MODE_PRIVATE)
        val vc = currentVersionCode()
        val otaForVc = prefs.getLong("ota_for_vc", -1L)
        val otaFile = File(filesDir, "www/$fileName")
        return if (otaFile.exists() && otaForVc == vc) {
            "file://${otaFile.absolutePath}"
        } else {
            "file:///android_asset/www/$fileName"
        }
    }

    private fun loadAppEntry() {
        webView.loadUrl(resolveAppUrl("mobile.html"))
        gp200WebView?.loadUrl(resolveAppUrl("gp200-editor.html"))
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun ensureGp200WebView(): WebView {
        gp200WebView?.let { return it }
        val gv = WebView(this)
        gv.setBackgroundColor(0xFF000000.toInt())
        gv.visibility = View.GONE
        gv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return false
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    openExternalBrowser(url)
                    return true
                }
                return false
            }
            @Deprecated("Deprecated in Java")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                if (url != null && (url.startsWith("http://") || url.startsWith("https://"))) {
                    openExternalBrowser(url)
                    return true
                }
                return false
            }
        }
        gv.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                runOnUiThread { request?.grant(request.resources) }
            }
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                return try {
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    @Suppress("DEPRECATION")
                    startActivityForResult(Intent.createChooser(intent, "Elegir archivo"), FILE_CHOOSER_REQ)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }
        val ws: WebSettings = gv.settings
        ws.javaScriptEnabled = true
        ws.domStorageEnabled = true
        ws.textZoom = 100
        ws.allowFileAccess = true
        @Suppress("DEPRECATION")
        ws.allowUniversalAccessFromFileURLs = true
        @Suppress("DEPRECATION")
        ws.allowFileAccessFromFileURLs = true
        ws.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        ws.mediaPlaybackRequiresUserGesture = false
        ws.cacheMode = WebSettings.LOAD_DEFAULT
        gv.addJavascriptInterface(LiveStageBridge(), "GP200Android")
        rootContainer.addView(
            gv,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        gv.loadUrl(resolveAppUrl("gp200-editor.html"))
        gp200WebView = gv
        return gv
    }

    private fun openGp200EditorInternal() {
        runOnUiThread {
            val gv = ensureGp200WebView()
            gv.visibility = View.VISIBLE
            gv.bringToFront()
            gv.onResume()
            gv.requestFocus()
        }
    }

    private fun closeGp200EditorInternal() {
        runOnUiThread {
            gp200WebView?.visibility = View.GONE
            webView.requestFocus()
        }
    }

    /* ---------- NATIVE EMBEDDED TONE3000 & M-VAVE COMMUNITY WEBVIEW PANEL ---------- */
    private fun ensureMvHubPanel() {
        if (mvHubPanel != null) return

        val panel = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0B0E16"))
            visibility = View.GONE
            isClickable = true
            isFocusable = true
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0F1420"))
            setPadding(dp(8), dp(8), dp(8), dp(8))
        }
        panel.setOnApplyWindowInsetsListener { v, insets ->
            val (topInset, botInset) = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val sb = insets.getInsets(android.view.WindowInsets.Type.statusBars())
                val nb = insets.getInsets(android.view.WindowInsets.Type.navigationBars())
                sb.top to nb.bottom
            } else {
                @Suppress("DEPRECATION") (insets.systemWindowInsetTop to insets.systemWindowInsetBottom)
            }
            topBar.setPadding(dp(8), topInset + dp(8), dp(8), dp(8))
            val lp = v.layoutParams as? FrameLayout.LayoutParams
            if (lp != null) {
                lp.bottomMargin = dp(mvHubBottomBarDp) + botInset
                v.layoutParams = lp
            }
            insets
        }

        fun makeHubBtn(label: String): Button = Button(this).apply {
            text = label
            isAllCaps = false
            setTextColor(Color.parseColor("#E2E8F0"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setPadding(dp(10), dp(2), dp(10), dp(2))
            minWidth = dp(36)
            minimumWidth = dp(36)
            minHeight = dp(34)
            minimumHeight = dp(34)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#182032"))
                cornerRadius = dp(17).toFloat()
            }
        }

        val backBtn = makeHubBtn("◀").apply {
            setOnClickListener {
                val cur = mvHubWebViews[mvHubActiveKey]
                if (cur != null && cur.canGoBack()) cur.goBack()
                else closeMvaveWebTabInternal(notifyJs = true)
            }
        }
        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(10), 0, dp(8), 0)
        }
        val titleTv = TextView(this).apply {
            text = "TONE3000"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTypeface(typeface, android.graphics.Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        val subTv = TextView(this).apply {
            text = "Cargando..."
            setTextColor(Color.parseColor("#94A3B8"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        titleCol.addView(titleTv)
        titleCol.addView(subTv)

        val reloadBtn = makeHubBtn("↻").apply {
            setOnClickListener { mvHubWebViews[mvHubActiveKey]?.reload() }
        }
        val closeBtn = makeHubBtn("✕").apply {
            setOnClickListener { closeMvaveWebTabInternal(notifyJs = true) }
        }

        topBar.addView(backBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        topBar.addView(titleCol, LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f))
        topBar.addView(reloadBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT).apply { rightMargin = dp(6) })
        topBar.addView(closeBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT))

        val prog = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progress = 0
            visibility = View.GONE
            progressDrawable.setColorFilter(Color.parseColor("#3898FF"), android.graphics.PorterDuff.Mode.SRC_IN)
        }
        val contentFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0E16"))
        }

        panel.addView(topBar, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        panel.addView(prog, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2)))
        panel.addView(contentFrame, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))

        val lp = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT).apply {
            bottomMargin = dp(mvHubBottomBarDp)
        }
        rootContainer.addView(panel, lp)
        mvHubPanel = panel
        mvHubContent = contentFrame
        mvHubTitleView = titleTv
        mvHubSubView = subTv
        mvHubProgress = prog
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun getOrCreateMvHubWebView(tabKey: String, initialUrl: String): WebView {
        mvHubWebViews[tabKey]?.let { return it }
        val wv = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#0B0E16"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            settings.setSupportZoom(true)
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            settings.mediaPlaybackRequiresUserGesture = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            // Clean Chrome UA so TONE3000 / Google OAuth works natively inside WebView
            val baseUa = settings.userAgentString ?: ""
            settings.userAgentString = baseUa.replace("; wv)", ")").replace("Version/4.0 ", "")
            CookieManager.getInstance().setAcceptCookie(true)
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    if (mvHubActiveKey != tabKey) return
                    mvHubProgress?.progress = newProgress
                    mvHubProgress?.visibility = if (newProgress in 1..99) View.VISIBLE else View.GONE
                }
                override fun onReceivedTitle(view: WebView?, title: String?) {
                    if (mvHubActiveKey == tabKey && !title.isNullOrBlank()) {
                        mvHubTitleView?.text = title
                    }
                }
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileChooserCallback?.onReceiveValue(null)
                    fileChooserCallback = filePathCallback
                    return try {
                        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                        }
                        @Suppress("DEPRECATION")
                        startActivityForResult(Intent.createChooser(intent, "Elegir archivo"), FILE_CHOOSER_REQ)
                        true
                    } catch (_: Exception) {
                        fileChooserCallback = null
                        false
                    }
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val u = request?.url?.toString() ?: return false
                    if (u.startsWith("http://") || u.startsWith("https://")) return false
                    return true
                }
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (mvHubActiveKey == tabKey && !url.isNullOrBlank()) {
                        mvHubSubView?.text = url.removePrefix("https://").removePrefix("http://")
                    }
                }
            }
            setDownloadListener { dlUrl, userAgent, contentDisposition, mimetype, _ ->
                downloadMvaveHubFile(dlUrl, userAgent, contentDisposition, mimetype)
            }
        }
        mvHubContent?.addView(
            wv,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        mvHubWebViews[tabKey] = wv
        wv.loadUrl(initialUrl)
        return wv
    }

    private fun downloadMvaveHubFile(dlUrl: String, userAgent: String?, contentDisposition: String?, mime: String?) {
        ioPool.execute {
            try {
                val guess = android.webkit.URLUtil.guessFileName(dlUrl, contentDisposition, mime)
                    .replace(Regex("[^A-Za-z0-9._\\- ]"), "_")
                    .trim()
                    .ifEmpty { "tone_${System.currentTimeMillis()}.nam" }
                val dir = File(filesDir, "mvave_imports")
                if (!dir.exists()) dir.mkdirs()
                val outFile = File(dir, guess)
                val cookie = CookieManager.getInstance().getCookie(dlUrl) ?: ""
                val conn = (URL(dlUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 12000
                    readTimeout = 25000
                    instanceFollowRedirects = true
                    if (!userAgent.isNullOrBlank()) setRequestProperty("User-Agent", userAgent)
                    if (cookie.isNotBlank()) setRequestProperty("Cookie", cookie)
                }
                conn.inputStream.use { inp ->
                    FileOutputStream(outFile).use { out -> inp.copyTo(out) }
                }
                val lower = guess.lowercase(Locale.ROOT)
                val cat = if (lower.endsWith(".wav") || lower.contains("ir")) "cab" else "amp"
                val size = outFile.length()
                evalJs("window.__onMvaveFileDownloaded && window.__onMvaveFileDownloaded(${JSONObject.quote(guess)}, $size, ${JSONObject.quote(cat)});")
            } catch (e: Exception) {
                evalJs("window.__onMvaveFileDownloadError && window.__onMvaveFileDownloadError(${JSONObject.quote(e.message ?: "Error descargando archivo")});")
            }
        }
    }

    private fun openMvaveWebTabInternal(tabKey: String, url: String, title: String, bottomBarDp: Int) {
        runOnUiThread {
            mvHubBottomBarDp = if (bottomBarDp in 40..120) bottomBarDp else 62
            ensureMvHubPanel()
            mvHubActiveKey = tabKey
            mvHubTitleView?.text = title
            mvHubSubView?.text = url.removePrefix("https://").removePrefix("http://")
            val activeWv = getOrCreateMvHubWebView(tabKey, url)
            for ((k, wv) in mvHubWebViews) {
                if (k == tabKey) {
                    wv.visibility = View.VISIBLE
                    wv.onResume()
                } else {
                    wv.visibility = View.GONE
                    wv.onPause()
                }
            }
            mvHubPanel?.visibility = View.VISIBLE
            mvHubPanel?.bringToFront()
            mvHubPanel?.requestApplyInsets()
            activeWv.requestFocus()
        }
    }

    private fun closeMvaveWebTabInternal(notifyJs: Boolean) {
        runOnUiThread {
            mvHubPanel?.visibility = View.GONE
            mvHubWebViews[mvHubActiveKey]?.onPause()
            mvHubActiveKey = ""
            webView.requestFocus()
            if (notifyJs) {
                evalJs("window.__onMvHubClosed && window.__onMvHubClosed();")
            }
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == NativeGoogleSignIn.REQUEST_CODE) {
            nativeGoogle.handleActivityResult(resultCode, data)
            return
        }
        if (requestCode == FILE_CHOOSER_REQ) {
            val cb = fileChooserCallback
            fileChooserCallback = null
            if (cb != null) {
                val res = if (resultCode == RESULT_OK && data?.data != null) arrayOf(data.data!!) else null
                cb.onReceiveValue(res)
            }
            return
        }
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        val mhp = mvHubPanel
        if (mhp != null && mhp.visibility == View.VISIBLE) {
            val cur = mvHubWebViews[mvHubActiveKey]
            if (cur != null && cur.canGoBack()) cur.goBack()
            else closeMvaveWebTabInternal(notifyJs = true)
            return
        }
        val panel = browserPanel
        val bv = browserWebView
        if (panel != null && panel.visibility == View.VISIBLE) {
            if (bv != null && bv.canGoBack()) bv.goBack() else closeSongWebBrowser()
            return
        }
        val gv = gp200WebView
        if (gv != null && gv.visibility == View.VISIBLE) {
            gv.evaluateJavascript("window.__onAndroidBack ? window.__onAndroidBack() : false") { res ->
                if (res != "true") {
                    closeGp200EditorInternal()
                }
            }
            return
        }
        webView.evaluateJavascript("window.__onAndroidBack ? window.__onAndroidBack() : false") { res ->
            if (res != "true") {
                runOnUiThread {
                    if (webView.canGoBack()) webView.goBack()
                    else @Suppress("DEPRECATION") super.onBackPressed()
                }
            }
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode == MIC_PERM_REQ) {
            if (grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                startNativeTunerInternal()
            } else {
                evalJs("window.__onNativeTunerStatus && window.__onNativeTunerStatus('error', 'Permiso de micrófono denegado');")
            }
            return
        }
        if (requestCode == BLE_PERM_REQ) {
            val allOk = grantResults.isNotEmpty() && grantResults.all { it == PackageManager.PERMISSION_GRANTED }
            evalJs("window.__onBlePermResult && window.__onBlePermResult($allOk);")
            if (allOk && pendingBleScanAfterPerm) {
                pendingBleScanAfterPerm = false
                mvaveBle.startScan(12000L)
            } else {
                pendingBleScanAfterPerm = false
            }
            return
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
    }

    private fun launchCachedApkInstall() {
        val outFile = File(cacheDir, "update.apk")
        if (!outFile.exists() || outFile.length() < 100_000L) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingApkInstall = true
            evalJs("window.__onOtaStatus && window.__onOtaStatus('perm', 'Activá \"Permitir desde esta fuente\" y volvé a Live Stage para instalar');")
            startActivity(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        pendingApkInstall = false
        evalJs("window.__onOtaStatus && window.__onOtaStatus('apk_ready', 'Abriendo instalador de Android...');")
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(ApkFileProvider.UPDATE_URI, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(installIntent)
    }

    override fun onResume() {
        super.onResume()
        if (pendingApkInstall && (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls())) {
            pendingApkInstall = false
            mainHandler.postDelayed({ launchCachedApkInstall() }, 250L)
        }
        evalJs("window.__onAppResume && window.__onAppResume();")
    }

    override fun onPause() {
        val wasRunning = tunerRunning
        stopNativeTunerInternal()
        if (wasRunning) evalJs("window.__onNativeTunerStatus && window.__onNativeTunerStatus('paused', '');")
        super.onPause()
    }

    override fun onDestroy() {
        stopNativeTunerInternal()
        try { usbMidi.disconnect() } catch (_: Exception) {}
        try { mvaveMidi.disconnect() } catch (_: Exception) {}
        try { mvaveBle.release() } catch (_: Exception) {}
        try { nativeGoogle.release() } catch (_: Exception) {}
        try {
            mvHubWebViews.values.forEach { it.destroy() }
            mvHubWebViews.clear()
        } catch (_: Exception) {}
        ioPool.shutdownNow()
        super.onDestroy()
    }

    private fun stopNativeTunerInternal() {
        tunerSessionId.incrementAndGet()
        tunerRunning = false
        val rec = tunerRecord
        tunerRecord = null
        if (rec != null) {
            try { rec.stop() } catch (_: Exception) {}
            try { rec.release() } catch (_: Exception) {}
        }
    }

    @SuppressLint("MissingPermission")
    private fun startNativeTunerInternal() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            runOnUiThread { requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC_PERM_REQ) }
            return
        }
        stopNativeTunerInternal()
        val sid = tunerSessionId.incrementAndGet()
        tunerRunning = true

        ioPool.execute {
            val sr = 44100
            val winSize = 4096
            val hopSize = 2048
            val minBuf = AudioRecord.getMinBufferSize(sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val bufBytes = maxOf(minBuf * 3, winSize * 4)
            // Prioritize VOICE_RECOGNITION / MIC over UNPROCESSED (UNPROCESSED has -25dB gain on many Android devices)
            val sources = intArrayOf(
                MediaRecorder.AudioSource.VOICE_RECOGNITION,
                MediaRecorder.AudioSource.MIC,
                MediaRecorder.AudioSource.CAMCORDER,
                MediaRecorder.AudioSource.UNPROCESSED
            )
            var rec: AudioRecord? = null
            for (src in sources) {
                try {
                    val cand = AudioRecord(src, sr, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufBytes)
                    if (cand.state == AudioRecord.STATE_INITIALIZED) { rec = cand; break }
                    else cand.release()
                } catch (_: Exception) {}
            }
            if (rec == null || tunerSessionId.get() != sid) {
                if (rec != null) try { rec.release() } catch (_: Exception) {}
                if (tunerSessionId.get() == sid) {
                    tunerRunning = false
                    evalJs("window.__onNativeTunerStatus && window.__onNativeTunerStatus('error', 'No se pudo iniciar el micrófono');")
                }
                return@execute
            }

            tunerRecord = rec
            try {
                rec.startRecording()
                evalJs("window.__onNativeTunerStatus && window.__onNativeTunerStatus('started', '');")
                val ring = FloatArray(winSize)
                val decSize = winSize / 2 // 2048 samples @ 22050 Hz (92.9ms window, 8x faster YIN -> zero buffer overruns!)
                val dec = FloatArray(decSize)
                val pcm = ShortArray(hopSize)
                val effSr = sr / 2.0 // 22050.0 Hz
                val half = decSize / 2 // 1024
                val minTau = 12   // ~1837 Hz
                val maxTau = 830  // ~26.5 Hz (covers 5/6-string Bass B0 & Drop A!)
                val diff = FloatArray(maxTau + 2)
                val cmndf = FloatArray(maxTau + 2)
                var filled = 0
                var silentHops = 0

                while (tunerRunning && tunerSessionId.get() == sid) {
                    val read = rec.read(pcm, 0, hopSize)
                    if (read <= 0) continue
                    System.arraycopy(ring, read, ring, 0, winSize - read)
                    for (i in 0 until read) ring[winSize - read + i] = pcm[i] / 32768f
                    if (filled < winSize) {
                        filled += read
                        if (filled < winSize) continue
                    }
                    // DC removal + gentle high-pass + 2x anti-aliased decimation (2-tap box filter)
                    var mean = 0f
                    for (i in 0 until winSize) mean += ring[i]
                    mean /= winSize
                    var energy = 0.0
                    var prevIn = 0f
                    var prevHp = 0f
                    for (k in 0 until decSize) {
                        val s0 = ring[k * 2] - mean
                        val s1 = ring[k * 2 + 1] - mean
                        val avg = 0.5f * (s0 + s1)
                        // 1-pole HPF (~22 Hz at 22050 Hz, alpha=0.9937) to strip handling rumble
                        val hp = 0.9937f * (prevHp + avg - prevIn)
                        prevIn = avg
                        prevHp = hp
                        dec[k] = hp
                        energy += (hp * hp).toDouble()
                    }
                    val rms = sqrt(energy / decSize).toFloat()
                    if (rms < 0.0022f) {
                        if (silentHops++ % 3 == 0) {
                            evalJs(String.format(Locale.US, "window.__onNativeTunerPitch && window.__onNativeTunerPitch(0, 0, %.5f);", rms))
                        }
                        continue
                    }
                    silentHops = 0
                    for (tau in 1..maxTau) {
                        var sum = 0f
                        var i = 0
                        while (i < half) {
                            val d = dec[i] - dec[i + tau]
                            sum += d * d
                            i++
                        }
                        diff[tau] = sum
                    }
                    cmndf[0] = 1f
                    var running = 0f
                    for (tau in 1..maxTau) {
                        running += diff[tau]
                        cmndf[tau] = if (running > 0f) (diff[tau] * tau) / running else 1f
                    }
                    var tauEst = -1
                    var t = minTau
                    while (t <= maxTau) {
                        if (cmndf[t] < 0.16f) {
                            while (t + 1 <= maxTau && cmndf[t + 1] < cmndf[t]) t++
                            tauEst = t
                            break
                        }
                        t++
                    }
                    if (tauEst < 0) {
                        var minV = 1f
                        for (k in minTau..maxTau) {
                            if (cmndf[k] < minV) { minV = cmndf[k]; tauEst = k }
                        }
                        if (minV > 0.28f) {
                            evalJs(String.format(Locale.US, "window.__onNativeTunerPitch && window.__onNativeTunerPitch(0, %.3f, %.5f);", 1f - minV, rms))
                            continue
                        }
                    }
                    // Fundamental octave guard: on phone mics low strings (E2/A2) have strong 2nd harmonics;
                    // if 2*tauEst has a strictly deeper CMNDF dip, prefer the true fundamental!
                    val dbl = tauEst * 2
                    if (dbl <= maxTau - 2) {
                        val win = maxOf(2, (dbl * 0.03f).toInt())
                        val lo = maxOf(minTau, dbl - win)
                        val hi = minOf(maxTau, dbl + win)
                        var best2 = dbl
                        var min2 = cmndf[dbl]
                        for (k in lo..hi) {
                            if (cmndf[k] < min2) { min2 = cmndf[k]; best2 = k }
                        }
                        if (min2 < cmndf[tauEst] - 0.025f && min2 < 0.16f) {
                            tauEst = best2
                        }
                    }
                    var betterTau = tauEst.toDouble()
                    if (tauEst > 1 && tauEst < maxTau) {
                        val s0 = cmndf[tauEst - 1].toDouble()
                        val s1 = cmndf[tauEst].toDouble()
                        val s2 = cmndf[tauEst + 1].toDouble()
                        val denom = 2.0 * (2.0 * s1 - s2 - s0)
                        if (abs(denom) > 1e-9) {
                            val shift = (s2 - s0) / denom
                            if (abs(shift) < 1.0) betterTau = tauEst + shift
                        }
                    }
                    val freq = effSr / betterTau
                    val clarity = (1f - cmndf[tauEst]).coerceIn(0f, 1f)
                    evalJs(String.format(Locale.US, "window.__onNativeTunerPitch && window.__onNativeTunerPitch(%.3f, %.3f, %.5f);", freq, clarity, rms))
                }
            } catch (e: Exception) {
                if (tunerRunning && tunerSessionId.get() == sid) {
                    val msg = e.message ?: "Error de micrófono"
                    evalJs("window.__onNativeTunerStatus && window.__onNativeTunerStatus('error', ${JSONObject.quote(msg)});")
                }
            } finally {
                try { rec.stop() } catch (_: Exception) {}
                try { rec.release() } catch (_: Exception) {}
                if (tunerRecord === rec) tunerRecord = null
                if (tunerSessionId.get() == sid) tunerRunning = false
            }
        }
    }

    private fun evalJs(script: String) {
        runOnUiThread {
            val gv = gp200WebView
            if (gv != null) {
                val isGpEvent = script.contains("__onNativeResponse") || script.contains("__onUsbConnectResult") || script.contains("__onPcDiscovered")
                val isTunerInGp = gv.visibility == View.VISIBLE && script.contains("__onNativeTuner")
                if (isGpEvent || isTunerInGp) {
                    gv.evaluateJavascript(script, null)
                    if (isTunerInGp) return@runOnUiThread
                }
            }
            webView.evaluateJavascript(script, null)
        }
    }

    private fun downloadBytes(urlStr: String): ByteArray {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            instanceFollowRedirects = true
            connectTimeout = 8000
            readTimeout = 25000
        }
        try {
            if (conn.responseCode !in 200..299) throw IllegalStateException("HTTP ${conn.responseCode}")
            return conn.inputStream.use { it.readBytes() }
        } finally {
            conn.disconnect()
        }
    }

    inner class LiveStageBridge {

        @JavascriptInterface
        fun haptic() { vibrate(14) }

        @JavascriptInterface
        fun vibrate(ms: Int) {
            try {
                val dur = ms.coerceIn(5, 80).toLong()
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
                    vm.defaultVibrator.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE))
                } else {
                    @Suppress("DEPRECATION")
                    val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        v.vibrate(VibrationEffect.createOneShot(dur, VibrationEffect.DEFAULT_AMPLITUDE))
                    } else {
                        @Suppress("DEPRECATION") v.vibrate(dur)
                    }
                }
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun openExternalUrl(urlStr: String) {
            openExternalBrowser(urlStr)
        }

        @JavascriptInterface
        fun startGoogleSignIn() {
            runOnUiThread { nativeGoogle.signIn() }
        }

        @JavascriptInterface
        fun openSongWebBrowser(query: String, autoImport: Boolean) {
            this@MainActivity.openSongWebBrowser(query, autoImport)
        }

        @JavascriptInterface
        fun reopenSongWebBrowser() {
            this@MainActivity.reopenSongWebBrowserInternal()
        }

        @JavascriptInterface
        fun setSongWebShowUrl(show: Boolean) {
            showWebUrlEnabled = show
        }

        @JavascriptInterface
        fun startNativeTuner() {
            this@MainActivity.startNativeTunerInternal()
        }

        @JavascriptInterface
        fun stopNativeTuner() {
            this@MainActivity.stopNativeTunerInternal()
        }

        @JavascriptInterface
        fun getAppVersionInfo(): String {
            val prefs = getSharedPreferences("ls_ota", Context.MODE_PRIVATE)
            val vc = currentVersionCode()
            val effHash = if (prefs.getLong("ota_for_vc", -1L) == vc) (prefs.getString("ui_hash", "") ?: "") else ""
            return JSONObject().apply {
                put("versionCode", vc)
                put("versionName", currentVersionName())
                put("uiHash", effHash)
            }.toString()
        }

        @JavascriptInterface
        fun otaUpdateUiFromCloud(rawBaseUrl: String, newUiHash: String) {
            ioPool.execute {
                try {
                    val base = rawBaseUrl.trim().trimEnd('/')
                    evalJs("window.__onOtaStatus && window.__onOtaStatus('progress', 'Descargando interfaz de Live Stage...');")
                    val htmlBytes = downloadBytes("$base/web/mobile.html")
                    val songbookBytes = downloadBytes("$base/web/songbook.js")
                    val cloudBytes = try { downloadBytes("$base/web/cloud-sync.js") } catch (_: Exception) { ByteArray(0) }
                    val iconBytes = downloadBytes("$base/web/icon.svg")
                    val wpBytes = try { downloadBytes("$base/web/worship-pack.json") } catch (_: Exception) { ByteArray(0) }
                    val gpEditorBytes = try { downloadBytes("$base/web/gp200-editor.html") } catch (_: Exception) { ByteArray(0) }
                    val pedalArtBytes = try { downloadBytes("$base/web/pedal-art.js") } catch (_: Exception) { ByteArray(0) }
                    val namConvBytes = try { downloadBytes("$base/web/nam-converter.js") } catch (_: Exception) { ByteArray(0) }
                    val i18nBytes = try { downloadBytes("$base/web/i18n.js") } catch (_: Exception) { ByteArray(0) }
                    val gpCatBytes = try { downloadBytes("$base/web/gp200-catalog.js") } catch (_: Exception) { ByteArray(0) }

                    val htmlFixed = String(htmlBytes, Charsets.UTF_8)
                        .replace("src=\"/icon.svg\"", "src=\"icon.svg\"")
                        .replace("href=\"/icon.svg\"", "href=\"icon.svg\"")
                        .replace("src=\"/pedal-art.js\"", "src=\"pedal-art.js\"")
                        .replace("src=\"/nam-converter.js\"", "src=\"nam-converter.js\"")
                        .replace("src=\"/songbook.js\"", "src=\"songbook.js\"")
                        .replace("src=\"/cloud-sync.js\"", "src=\"cloud-sync.js\"")
                        .toByteArray(Charsets.UTF_8)

                    val catJs = "window.__LIVE_STAGE_STANDALONE__ = true;\nwindow.__BUNDLED_UI_HASH__ = ${JSONObject.quote(newUiHash)};\nwindow.__EMBEDDED_CATALOG__ = {};\n".toByteArray(Charsets.UTF_8)

                    val dir = File(filesDir, "www")
                    if (!dir.exists()) dir.mkdirs()
                    fun writeAtomic(name: String, bytes: ByteArray) {
                        val tmp = File(dir, "$name.tmp")
                        val dst = File(dir, name)
                        tmp.writeBytes(bytes)
                        if (dst.exists()) dst.delete()
                        tmp.renameTo(dst)
                    }
                    fun ensureFromAssetIfMissing(name: String) {
                        val dst = File(dir, name)
                        if (!dst.exists()) {
                            try { writeAtomic(name, assets.open("www/$name").use { it.readBytes() }) } catch (_: Exception) {}
                        }
                    }
                    writeAtomic("icon.svg", iconBytes)
                    writeAtomic("songbook.js", songbookBytes)
                    writeAtomic("songbook-engine.js", songbookBytes)
                    if (cloudBytes.isNotEmpty()) writeAtomic("cloud-sync.js", cloudBytes)
                    if (wpBytes.isNotEmpty()) {
                        writeAtomic("worship-pack.json", wpBytes)
                        writeAtomic("worship-catalog.json", wpBytes)
                    }
                    if (gpEditorBytes.isNotEmpty()) writeAtomic("gp200-editor.html", gpEditorBytes) else ensureFromAssetIfMissing("gp200-editor.html")
                    if (pedalArtBytes.isNotEmpty()) writeAtomic("pedal-art.js", pedalArtBytes) else ensureFromAssetIfMissing("pedal-art.js")
                    if (namConvBytes.isNotEmpty()) writeAtomic("nam-converter.js", namConvBytes) else ensureFromAssetIfMissing("nam-converter.js")
                    if (i18nBytes.isNotEmpty()) writeAtomic("i18n.js", i18nBytes) else ensureFromAssetIfMissing("i18n.js")
                    if (gpCatBytes.isNotEmpty()) writeAtomic("gp200-catalog.js", gpCatBytes) else ensureFromAssetIfMissing("gp200-catalog.js")
                    writeAtomic("catalog.js", catJs)
                    writeAtomic("mobile.html", htmlFixed)

                    getSharedPreferences("ls_ota", Context.MODE_PRIVATE).edit()
                        .putString("ui_hash", newUiHash)
                        .putLong("ota_for_vc", currentVersionCode())
                        .apply()

                    evalJs("window.__onOtaStatus && window.__onOtaStatus('ui_done', '¡Live Stage actualizado! Recargando...');")
                    Thread.sleep(350)
                    runOnUiThread { loadAppEntry() }
                } catch (e: Exception) {
                    val msg = e.message ?: "Error actualizando Live Stage"
                    evalJs("window.__onOtaStatus && window.__onOtaStatus('error', ${JSONObject.quote(msg)});")
                }
            }
        }

        @JavascriptInterface
        fun otaInstallApkFromUrl(apkUrl: String, newApkHash: String) {
            ioPool.execute {
                var conn: HttpURLConnection? = null
                try {
                    evalJs("window.__onOtaStatus && window.__onOtaStatus('progress', 'Descargando APK de Live Stage...');")
                    conn = (URL(apkUrl.trim()).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        instanceFollowRedirects = true
                        useCaches = false
                        setRequestProperty("Cache-Control", "no-cache, no-store, must-revalidate")
                        setRequestProperty("Pragma", "no-cache")
                        connectTimeout = 8000
                        readTimeout = 45000
                    }
                    if (conn.responseCode !in 200..299) throw IllegalStateException("HTTP ${conn.responseCode}")
                    val totalLen = conn.contentLengthLong
                    val tmpFile = File(cacheDir, "update.apk.tmp")
                    val outFile = File(cacheDir, "update.apk")
                    if (tmpFile.exists()) tmpFile.delete()
                    if (outFile.exists()) outFile.delete()
                    var downloaded = 0L
                    var lastPct = -1
                    conn.inputStream.use { inp ->
                        FileOutputStream(tmpFile).use { out ->
                            val buf = ByteArray(16384)
                            while (true) {
                                val r = inp.read(buf)
                                if (r <= 0) break
                                out.write(buf, 0, r)
                                downloaded += r
                                if (totalLen > 0) {
                                    val pct = ((downloaded * 100L) / totalLen).toInt().coerceIn(0, 100)
                                    if (pct >= lastPct + 15 || pct == 100) {
                                        lastPct = pct
                                        evalJs("window.__onOtaStatus && window.__onOtaStatus('progress', 'Descargando APK... $pct%');")
                                    }
                                }
                            }
                        }
                    }
                    if (outFile.exists()) outFile.delete()
                    tmpFile.renameTo(outFile)
                    runOnUiThread { launchCachedApkInstall() }
                } catch (e: Exception) {
                    val msg = e.message ?: "Error descargando APK"
                    evalJs("window.__onOtaStatus && window.__onOtaStatus('error', ${JSONObject.quote(msg)});")
                } finally {
                    conn?.disconnect()
                }
            }
        }

        @JavascriptInterface
        fun shareTextFile(filename: String, mime: String, content: String): Boolean {
            return try {
                val safe = filename.replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim().ifEmpty { "export.txt" }
                val dir = File(cacheDir, "exports")
                if (!dir.exists()) dir.mkdirs()
                File(dir, safe).writeText(content, Charsets.UTF_8)
                val uri = ApkFileProvider.exportUri(safe)
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = if (mime.isNotBlank()) mime else "text/plain"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, safe)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread { startActivity(Intent.createChooser(sendIntent, "Guardar / Compartir $safe")) }
                true
            } catch (_: Exception) {
                false
            }
        }

        /* ---------- OPTIONAL VALETON GP-200 HARDWARE RIG BRIDGE (NATIVE FULLSCREEN WEBVIEW + USB-C OTG + WI-FI PC) ---------- */
        @JavascriptInterface
        fun openGp200Editor() {
            this@MainActivity.openGp200EditorInternal()
        }

        @JavascriptInterface
        fun closeGp200Editor() {
            this@MainActivity.closeGp200EditorInternal()
        }

        @JavascriptInterface
        fun selectGp200PresetSlot(slot: Int) {
            runOnUiThread {
                gp200WebView?.evaluateJavascript("window.__selectGpSlot && window.__selectGpSlot($slot);", null)
            }
        }

        /* ---------- OPTIONAL M-VAVE / M-EFCS USB-MIDI BRIDGE ---------- */
        @JavascriptInterface
        fun mvaveList(): String = mvaveMidi.listDevices().toString()

        @JavascriptInterface
        fun mvaveConnectAsync(devId: Int) {
            ioPool.execute {
                val (ok, msg) = mvaveMidi.connect(devId)
                evalJs("window.__onMvaveConnectResult && window.__onMvaveConnectResult($ok, ${JSONObject.quote(msg)});")
            }
        }

        @JavascriptInterface
        fun mvaveDisconnect() {
            mvaveMidi.disconnect()
        }

        @JavascriptInterface
        fun mvaveSendPc(channel: Int, program: Int): Boolean = mvaveMidi.sendProgramChange(channel, program)

        @JavascriptInterface
        fun mvaveSendCc(channel: Int, cc: Int, value: Int): Boolean = mvaveMidi.sendControlChange(channel, cc, value)

        @JavascriptInterface
        fun mvaveSendSysex(hexStr: String): Boolean = mvaveMidi.sendSysexHex(hexStr)

        /* ---------- NATIVE M-VAVE BLUETOOTH LE BRIDGE (AE40/AE41/AE42 + BLE-MIDI) ---------- */
        @JavascriptInterface
        fun bleHasPermissions(): Boolean = mvaveBle.hasPermissions()

        @JavascriptInterface
        fun bleIsEnabled(): Boolean = mvaveBle.isBluetoothEnabled()

        @JavascriptInterface
        fun bleRequestPermissions(autoScan: Boolean) {
            val missing = mvaveBle.missingPermissions()
            if (missing.isEmpty()) {
                evalJs("window.__onBlePermResult && window.__onBlePermResult(true);")
                if (autoScan) mvaveBle.startScan(12000L)
                return
            }
            pendingBleScanAfterPerm = autoScan
            runOnUiThread {
                requestPermissions(missing.toTypedArray(), BLE_PERM_REQ)
            }
        }

        @JavascriptInterface
        fun bleBondedList(): String = mvaveBle.bondedDevicesJson()

        @JavascriptInterface
        fun bleStartScan(): String {
            if (!mvaveBle.hasPermissions()) {
                bleRequestPermissions(true)
                return "REQUESTING_PERM"
            }
            return mvaveBle.startScan(12000L)
        }

        @JavascriptInterface
        fun bleStopScan() {
            mvaveBle.stopScan()
        }

        @JavascriptInterface
        fun bleConnect(address: String, name: String) {
            mvaveBle.connect(address, name)
        }

        @JavascriptInterface
        fun bleDisconnect() {
            mvaveBle.disconnect()
        }

        @JavascriptInterface
        fun bleWriteHex(hexStr: String): Boolean = mvaveBle.writeHex(hexStr)

        @JavascriptInterface
        fun bleSendMidi(status: Int, d1: Int, d2: Int): Boolean = mvaveBle.sendBleMidi(status, d1, d2)

        /* ---------- NATIVE EMBEDDED TONE3000 & COMMUNITY TABS ---------- */
        @JavascriptInterface
        fun openMvaveWebTab(tabKey: String, url: String, title: String, bottomBarDp: Int) {
            this@MainActivity.openMvaveWebTabInternal(tabKey, url, title, bottomBarDp)
        }

        @JavascriptInterface
        fun closeMvaveWebTab() {
            this@MainActivity.closeMvaveWebTabInternal(notifyJs = false)
        }

        @JavascriptInterface
        fun listMvaveImports(): String {
            val out = JSONArray()
            try {
                val dir = File(filesDir, "mvave_imports")
                dir.listFiles()?.sortedByDescending { it.lastModified() }?.forEach { f ->
                    val lower = f.name.lowercase(Locale.ROOT)
                    val cat = if (lower.endsWith(".wav") || lower.contains("ir")) "cab" else "amp"
                    out.put(JSONObject().apply {
                        put("name", f.name)
                        put("size", f.length())
                        put("cat", cat)
                    })
                }
            } catch (_: Exception) {}
            return out.toString()
        }

        @JavascriptInterface
        fun discoverPc() {
            ioPool.execute {
                val found = JSONArray()
                val seen = HashSet<String>()
                var sock: DatagramSocket? = null
                try {
                    sock = DatagramSocket()
                    sock.broadcast = true
                    sock.soTimeout = 1500
                    val msg = "GP200_DISCOVER".toByteArray(Charsets.UTF_8)
                    val targets = LinkedHashSet<InetAddress>()
                    try { targets.add(InetAddress.getByName("255.255.255.255")) } catch (_: Exception) {}
                    // Enumerate all active interfaces (includes Android Hotspot ap0/swlan0/wlan1 + Wi-Fi wlan0)
                    try {
                        val ifaces = java.net.NetworkInterface.getNetworkInterfaces()
                        while (ifaces != null && ifaces.hasMoreElements()) {
                            val nif = ifaces.nextElement()
                            if (!nif.isUp || nif.isLoopback) continue
                            for (ia in nif.interfaceAddresses) {
                                val bcast = ia.broadcast
                                if (bcast != null) targets.add(bcast)
                            }
                        }
                    } catch (_: Exception) {}
                    for (t in targets) {
                        try {
                            sock.send(DatagramPacket(msg, msg.size, t, 18421))
                        } catch (_: Exception) {}
                    }
                    val buf = ByteArray(1024)
                    val endAt = System.currentTimeMillis() + 1600
                    while (System.currentTimeMillis() < endAt) {
                        try {
                            val resp = DatagramPacket(buf, buf.size)
                            sock.receive(resp)
                            val str = String(resp.data, 0, resp.length, Charsets.UTF_8)
                            val obj = JSONObject(str)
                            val ip = resp.address.hostAddress ?: continue
                            if (obj.optString("app") == "gp200-mod-studio" && seen.add(ip)) {
                                obj.put("ip", ip)
                                found.put(obj)
                            }
                        } catch (_: Exception) {
                            break
                        }
                    }
                } catch (_: Exception) {
                } finally {
                    try { sock?.close() } catch (_: Exception) {}
                }
                val quoted = JSONObject.quote(found.toString())
                evalJs("window.__onPcDiscovered && window.__onPcDiscovered($quoted);")
            }
        }

        @JavascriptInterface
        fun setOrientation(mode: String) {
            runOnUiThread {
                try {
                    requestedOrientation = when (mode.lowercase(Locale.ROOT)) {
                        "landscape" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                        "portrait" -> ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
                        else -> ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                    }
                } catch (_: Exception) {}
            }
        }

        @JavascriptInterface
        fun setWifiKeepAlive(active: Boolean, baseUrl: String, pin: String): Boolean = false

        private fun assetFolder(kind: String): String = when (kind.lowercase(Locale.ROOT)) {
            "wav", "ir" -> "ir-library"
            "snaptone", "clo", "snt" -> "snaptone-library"
            "gpscene", "scenes" -> "scenes"
            "prst", "presets" -> "offline-presets"
            else -> "nam-library"
        }

        @JavascriptInterface
        fun saveImportedAsset(kind: String, filename: String, base64Content: String): String {
            return try {
                val folder = assetFolder(kind)
                val safeName = filename.replace(Regex("[^a-zA-Z0-9._\\- ]"), "_").trim().ifEmpty { "archivo.bin" }
                val dir = File(filesDir, "library/$folder").apply { mkdirs() }
                val out = File(dir, safeName)
                val raw = Base64.decode(base64Content, Base64.DEFAULT)
                FileOutputStream(out).use { it.write(raw) }
                JSONObject().put("ok", true).put("folder", folder).put("filename", safeName).put("size", raw.size).toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", e.message ?: "Error guardando archivo").toString()
            }
        }

        @JavascriptInterface
        fun listImportedAssets(kind: String): String {
            return try {
                val folder = assetFolder(kind)
                val dir = File(filesDir, "library/$folder")
                val arr = JSONArray()
                dir.listFiles()?.sortedByDescending { it.lastModified() }?.forEach { f ->
                    if (f.isFile) {
                        arr.put(JSONObject().put("filename", f.name).put("size", f.length()).put("folder", folder))
                    }
                }
                arr.toString()
            } catch (_: Exception) {
                "[]"
            }
        }

        @JavascriptInterface
        fun readImportedAssetBase64(kind: String, filename: String): String {
            return try {
                val folder = assetFolder(kind)
                val safeName = File(filename).name
                val f = File(File(filesDir, "library/$folder"), safeName)
                if (!f.isFile) return ""
                Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)
            } catch (_: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun shareFileBase64(filename: String, mime: String, base64Content: String): Boolean =
            shareBinaryFile(filename, mime, base64Content)

        @JavascriptInterface
        fun shareBinaryFile(filename: String, mime: String, base64Content: String): Boolean {
            return try {
                val safe = filename.replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim().ifEmpty { "preset.prst" }
                val bytes = Base64.decode(base64Content, Base64.DEFAULT)
                if (bytes.isEmpty() || bytes.size > 16 * 1024 * 1024) return false
                val dir = File(cacheDir, "exports")
                if (!dir.exists()) dir.mkdirs()
                val outFile = File(dir, safe)
                outFile.writeBytes(bytes)
                val uri = ApkFileProvider.exportUri(safe)
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = if (mime.isNotBlank()) mime else "application/octet-stream"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    putExtra(Intent.EXTRA_SUBJECT, safe)
                    clipData = android.content.ClipData.newRawUri(safe, uri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                runOnUiThread {
                    startActivity(Intent.createChooser(sendIntent, "Compartir $safe"))
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        /* ---------- PERSISTENT OFFLINE GP-200 VAULT ---------- */
        private fun vaultDir(sub: String = ""): File {
            val base = File(filesDir, "gp200_vault")
            val dir = if (sub.isNotBlank()) File(base, sub) else base
            if (!dir.exists()) dir.mkdirs()
            return dir
        }

        private fun vaultLoadMeta(): JSONObject = synchronized(vaultMetaLock) {
            val f = File(vaultDir(), "vault-meta.json")
            try { if (f.isFile) JSONObject(f.readText(Charsets.UTF_8)) else JSONObject() } catch (_: Exception) { JSONObject() }
        }

        private fun vaultSaveMeta(meta: JSONObject) = synchronized(vaultMetaLock) {
            val f = File(vaultDir(), "vault-meta.json")
            val tmp = File(vaultDir(), "vault-meta.${Thread.currentThread().id}.tmp")
            tmp.writeText(meta.toString(2), Charsets.UTF_8)
            if (f.exists()) f.delete()
            tmp.renameTo(f)
        }

        private fun vaultSlotLabel(s: Int): String = "%02d-%c".format((s / 4) + 1, 'A' + (s % 4))

        @JavascriptInterface
        fun vaultSaveItem(category: String, key: String, name: String, base64Data: String): Boolean {
            return try {
                val cat = category.trim().lowercase()
                val raw = Base64.decode(base64Data, Base64.DEFAULT)
                if (raw.isEmpty() || raw.size > 16 * 1024 * 1024) return false
                val meta = vaultLoadMeta()
                when (cat) {
                    "presets" -> {
                        val s = key.toIntOrNull()?.coerceIn(0, 255) ?: return false
                        File(vaultDir("presets"), "%03d.prst".format(s)).writeBytes(raw)
                        val names = meta.optJSONObject("names") ?: JSONObject().also { meta.put("names", it) }
                        names.put(s.toString(), name.trim().ifEmpty { "Preset %03d".format(s + 1) })
                    }
                    "scenes" -> {
                        val s = key.toIntOrNull()?.coerceIn(0, 255) ?: return false
                        File(vaultDir("scenes"), "%03d.gpscene".format(s)).writeBytes(raw)
                    }
                    "nams" -> {
                        val s = key.toIntOrNull()?.coerceIn(0, 31) ?: return false
                        File(vaultDir("nams"), "%02d.bin".format(s)).writeBytes(raw)
                        val nams = meta.optJSONObject("nams") ?: JSONObject().also { meta.put("nams", it) }
                        nams.put(s.toString(), name.trim().ifEmpty { "NAM %02d".format(s + 1) })
                    }
                    "irs" -> {
                        val safe = key.replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim().ifEmpty { "User_IR.wav" }
                        File(vaultDir("irs"), safe).writeBytes(raw)
                    }
                    "namlib" -> {
                        val safe = key.replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim().ifEmpty { "Capture.nam" }
                        File(vaultDir("namlib"), safe).writeBytes(raw)
                    }
                    else -> return false
                }
                meta.put("syncedAt", System.currentTimeMillis())
                vaultSaveMeta(meta)
                true
            } catch (_: Exception) { false }
        }

        @JavascriptInterface
        fun vaultSummary(): String {
            return try {
                val meta = vaultLoadMeta()
                val names = meta.optJSONObject("names") ?: JSONObject()
                val namNames = meta.optJSONObject("nams") ?: JSONObject()
                val pDir = vaultDir("presets"); val sDir = vaultDir("scenes")
                val nDir = vaultDir("nams"); val nlDir = vaultDir("namlib"); val iDir = vaultDir("irs")
                val pArr = JSONArray(); var scCnt = 0
                (pDir.listFiles()?.sortedBy { it.name } ?: emptyList()).forEach { f ->
                    if (f.isFile && f.name.endsWith(".prst") && f.name.length >= 8) {
                        val s = f.name.substring(0, 3).toIntOrNull()
                        if (s != null && s in 0..255) {
                            val hasSc = File(sDir, "%03d.gpscene".format(s)).isFile
                            if (hasSc) scCnt++
                            pArr.put(JSONObject().apply {
                                put("slot", s); put("position", vaultSlotLabel(s))
                                put("name", names.optString(s.toString(), "").ifEmpty { "Preset %03d".format(s + 1) })
                                put("hasScene", hasSc)
                            })
                        }
                    }
                }
                val nArr = JSONArray()
                (nDir.listFiles()?.sortedBy { it.name } ?: emptyList()).forEach { f ->
                    if (f.isFile && f.name.endsWith(".bin") && f.name.length >= 6) {
                        val s = f.name.substring(0, 2).toIntOrNull()
                        if (s != null && s in 0..31) {
                            nArr.put(JSONObject().put("slot", s).put("name", namNames.optString(s.toString(), "").ifEmpty { "NAM %02d".format(s + 1) }))
                        }
                    }
                }
                val nlArr = JSONArray()
                (nlDir.listFiles()?.sortedBy { it.name } ?: emptyList()).forEach { f ->
                    if (f.isFile) nlArr.put(JSONObject().put("filename", f.name).put("name", f.nameWithoutExtension).put("size", f.length()))
                }
                val iArr = JSONArray()
                (iDir.listFiles()?.sortedBy { it.name } ?: emptyList()).forEach { f ->
                    if (f.isFile) iArr.put(JSONObject().put("filename", f.name).put("name", f.nameWithoutExtension).put("size", f.length()))
                }
                JSONObject().apply {
                    put("ok", true); put("syncedAt", meta.optLong("syncedAt", 0L))
                    put("presetCount", pArr.length()); put("scenesCount", scCnt)
                    put("namCount", nArr.length() + nlArr.length()); put("irCount", iArr.length())
                    put("presets", pArr); put("nams", nArr); put("namLib", nlArr); put("irs", iArr); put("names", names)
                }.toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", e.message ?: "Error leyendo bóveda").toString()
            }
        }

        @JavascriptInterface
        fun vaultReadBase64(category: String, key: String): String {
            return try {
                val f = when (category.trim().lowercase()) {
                    "presets" -> File(vaultDir("presets"), "%03d.prst".format(key.toInt()))
                    "scenes" -> File(vaultDir("scenes"), "%03d.gpscene".format(key.toInt()))
                    "nams" -> File(vaultDir("nams"), "%02d.bin".format(key.toInt()))
                    "irs" -> {
                        val safe = File(key).name.replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim()
                        if (safe.isEmpty() || safe == "." || safe == "..") return ""
                        File(vaultDir("irs"), safe)
                    }
                    "namlib" -> {
                        val safe = File(key).name.replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim()
                        if (safe.isEmpty() || safe == "." || safe == "..") return ""
                        File(vaultDir("namlib"), safe)
                    }
                    else -> return ""
                }
                if (!f.isFile) "" else Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)
            } catch (_: Exception) { "" }
        }

        @JavascriptInterface
        fun vaultShareBundle(specJson: String): String {
            return try {
                val body = JSONObject(specJson)
                val kind = body.optString("kind", "presets").trim().lowercase()
                val meta = vaultLoadMeta()
                val names = meta.optJSONObject("names") ?: JSONObject()
                val namNames = meta.optJSONObject("nams") ?: JSONObject()
                val pDir = vaultDir("presets"); val sDir = vaultDir("scenes")
                val nDir = vaultDir("nams"); val nlDir = vaultDir("namlib"); val iDir = vaultDir("irs")

                if (kind == "irs") {
                    val files = body.optJSONArray("files") ?: JSONArray()
                    val picked = mutableListOf<Pair<String, ByteArray>>()
                    for (i in 0 until files.length()) {
                        val safe = files.optString(i, "").replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim()
                        val f = File(iDir, safe); if (f.isFile) picked.add(f.name to f.readBytes())
                    }
                    if (picked.isEmpty()) throw IllegalStateException("No se encontraron IRs guardados en el teléfono.")
                    if (picked.size == 1) {
                        val (fn, raw) = picked[0]
                        return JSONObject().put("ok", true).put("filename", fn).put("mime", "audio/wav").put("count", 1)
                            .put("base64", Base64.encodeToString(raw, Base64.NO_WRAP)).toString()
                    }
                    val bos = java.io.ByteArrayOutputStream()
                    java.util.zip.ZipOutputStream(bos).use { zos ->
                        for ((fn, raw) in picked) { zos.putNextEntry(java.util.zip.ZipEntry(fn)); zos.write(raw); zos.closeEntry() }
                    }
                    return JSONObject().put("ok", true).put("filename", "GP200_IRs_${picked.size}.zip").put("mime", "application/zip")
                        .put("count", picked.size).put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)).toString()
                }
                if (kind == "captures" || kind == "nams" || kind == "nam") {
                    val picked = mutableListOf<Pair<String, ByteArray>>()
                    val sArr = body.optJSONArray("slots")
                    if (sArr != null) {
                        for (i in 0 until sArr.length()) {
                            val s = sArr.optInt(i, -1)
                            if (s in 0..31) {
                                val f = File(nDir, "%02d.bin".format(s))
                                if (f.isFile) {
                                    val nm = namNames.optString(s.toString(), "NAM_${s + 1}").replace(Regex("[^A-Za-z0-9._\\-]"), "_")
                                    picked.add("NAM%02d_%s.bin".format(s + 1, nm) to f.readBytes())
                                }
                            }
                        }
                    }
                    val fArr = body.optJSONArray("files")
                    if (fArr != null) {
                        for (i in 0 until fArr.length()) {
                            val safe = fArr.optString(i, "").replace(Regex("[^A-Za-z0-9._\\- ]"), "_").trim()
                            val f = File(nlDir, safe); if (f.isFile) picked.add(f.name to f.readBytes())
                        }
                    }
                    if (picked.isEmpty()) throw IllegalStateException("No hay capturas guardadas en tu Bóveda para los slots elegidos.")
                    if (picked.size == 1) {
                        val (fn, raw) = picked[0]
                        return JSONObject().put("ok", true).put("filename", fn).put("mime", "application/octet-stream").put("count", 1)
                            .put("base64", Base64.encodeToString(raw, Base64.NO_WRAP)).toString()
                    }
                    val bos = java.io.ByteArrayOutputStream()
                    java.util.zip.ZipOutputStream(bos).use { zos ->
                        for ((fn, raw) in picked) { zos.putNextEntry(java.util.zip.ZipEntry(fn)); zos.write(raw); zos.closeEntry() }
                    }
                    return JSONObject().put("ok", true).put("filename", "GP200_Capturas_${picked.size}.zip").put("mime", "application/zip")
                        .put("count", picked.size).put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)).toString()
                }
                if (kind == "scene" || kind == "scenes") {
                    val scSlots = mutableListOf<Int>(); val scSeen = LinkedHashSet<Int>()
                    body.optJSONArray("banks")?.let { bArr ->
                        for (i in 0 until bArr.length()) {
                            val b = bArr.optInt(i, -1)
                            if (b in 0..63) for (k in 0 until 4) { val s = b * 4 + k; if (scSeen.add(s)) scSlots.add(s) }
                        }
                    }
                    body.optJSONArray("slots")?.let { sArr ->
                        for (i in 0 until sArr.length()) { val s = sArr.optInt(i, -1); if (s in 0..255 && scSeen.add(s)) scSlots.add(s) }
                    }
                    val pickedSc = mutableListOf<Pair<String, ByteArray>>()
                    for (s in scSlots) {
                        val sf = File(sDir, "%03d.gpscene".format(s))
                        if (sf.isFile) {
                            val nm = names.optString(s.toString(), "Preset").replace(Regex("[^A-Za-z0-9._\\-]"), "_")
                            pickedSc.add("${vaultSlotLabel(s)}_${nm}.gpscene" to sf.readBytes())
                        }
                    }
                    if (pickedSc.isEmpty()) throw IllegalStateException("No hay escenas guardadas en la Bóveda.")
                    if (pickedSc.size == 1) {
                        val (fn, raw) = pickedSc[0]
                        return JSONObject().put("ok", true).put("filename", fn).put("mime", "application/json").put("count", 1)
                            .put("base64", Base64.encodeToString(raw, Base64.NO_WRAP)).toString()
                    }
                    val bos = java.io.ByteArrayOutputStream()
                    java.util.zip.ZipOutputStream(bos).use { zos ->
                        for ((fn, raw) in pickedSc) { zos.putNextEntry(java.util.zip.ZipEntry(fn)); zos.write(raw); zos.closeEntry() }
                    }
                    return JSONObject().put("ok", true).put("filename", "GP200_Escenas_${pickedSc.size}.zip").put("mime", "application/zip")
                        .put("count", pickedSc.size).put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)).toString()
                }
                val targetSlots = mutableListOf<Int>(); val seen = LinkedHashSet<Int>()
                val bArr = body.optJSONArray("banks")
                if (bArr != null) {
                    for (i in 0 until bArr.length()) {
                        val b = bArr.optInt(i, -1)
                        if (b in 0..63) for (k in 0 until 4) { val s = b * 4 + k; if (seen.add(s)) targetSlots.add(s) }
                    }
                }
                val sArr = body.optJSONArray("slots")
                if (sArr != null) {
                    for (i in 0 until sArr.length()) { val s = sArr.optInt(i, -1); if (s in 0..255 && seen.add(s)) targetSlots.add(s) }
                }
                val incSc = body.optBoolean("includeScenes", true)
                val existing = targetSlots.filter { File(pDir, "%03d.prst".format(it)).isFile }
                if (existing.isEmpty()) throw IllegalStateException("No tenés esos presets guardados en el teléfono.")
                if (existing.size == 1 && !incSc) {
                    val s = existing[0]; val nm = names.optString(s.toString(), "Preset").replace(Regex("[^A-Za-z0-9._\\-]"), "_")
                    val raw = File(pDir, "%03d.prst".format(s)).readBytes()
                    return JSONObject().put("ok", true).put("filename", "${vaultSlotLabel(s)}_${nm}.prst")
                        .put("mime", "application/octet-stream").put("count", 1)
                        .put("base64", Base64.encodeToString(raw, Base64.NO_WRAP)).toString()
                }
                val bos = java.io.ByteArrayOutputStream(); var scCnt = 0
                java.util.zip.ZipOutputStream(bos).use { zos ->
                    for (s in existing) {
                        val nm = names.optString(s.toString(), "Preset").replace(Regex("[^A-Za-z0-9._\\-]"), "_")
                        val pos = vaultSlotLabel(s)
                        zos.putNextEntry(java.util.zip.ZipEntry("${pos}_${nm}.prst")); zos.write(File(pDir, "%03d.prst".format(s)).readBytes()); zos.closeEntry()
                        if (incSc) {
                            val sf = File(sDir, "%03d.gpscene".format(s))
                            if (sf.isFile) { zos.putNextEntry(java.util.zip.ZipEntry("${pos}_${nm}.gpscene")); zos.write(sf.readBytes()); zos.closeEntry(); scCnt++ }
                        }
                    }
                    zos.putNextEntry(java.util.zip.ZipEntry("manifest.json"))
                    zos.write(JSONObject().put("format", "live-studio-share-bundle-v1").put("source", "android-vault").put("count", existing.size).put("scenesCount", scCnt).toString(2).toByteArray(Charsets.UTF_8))
                    zos.closeEntry()
                }
                val zipName = if (existing.size == 1) "${vaultSlotLabel(existing[0])}.gp200pack.zip"
                    else if (bArr != null && bArr.length() == 1 && (sArr == null || sArr.length() == 0)) "GP200_Banco_%02d.zip".format(bArr.optInt(0) + 1)
                    else "GP200_${existing.size}_Presets.zip"
                JSONObject().put("ok", true).put("filename", zipName).put("mime", "application/zip")
                    .put("count", existing.size).put("base64", Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)).toString()
            } catch (e: Exception) {
                JSONObject().put("ok", false).put("error", e.message ?: "Error empaquetando Bóveda").toString()
            }
        }

        @JavascriptInterface
        fun httpGetBase64(reqId: Int, urlStr: String) = httpGetBase64WithPin(reqId, urlStr, "")

        @JavascriptInterface
        fun httpGetBase64WithPin(reqId: Int, urlStr: String, pin: String) {
            ioPool.execute {
                var conn: HttpURLConnection? = null
                try {
                    val u = URL(urlStr.trim())
                    if (u.protocol != "https" && u.protocol != "http") throw SecurityException("Protocolo no permitido.")
                    conn = (u.openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"; instanceFollowRedirects = true
                        connectTimeout = 8000; readTimeout = 25000
                        setRequestProperty("User-Agent", "LiveStage-Android/2.11")
                        if (pin.isNotBlank()) setRequestProperty("X-GP200-Pin", pin.trim())
                    }
                    val code = conn.responseCode
                    if (code !in 200..299) throw IllegalStateException("Error descargando archivo (HTTP $code)")
                    val bos = java.io.ByteArrayOutputStream(); val buf = ByteArray(16384); var total = 0
                    conn.inputStream.use { inp ->
                        while (true) {
                            val r = inp.read(buf); if (r <= 0) break; total += r
                            if (total > 10 * 1024 * 1024) throw IllegalStateException("Archivo demasiado grande (>10 MB).")
                            bos.write(buf, 0, r)
                        }
                    }
                    val b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP)
                    val res = JSONObject().put("ok", true).put("size", total).put("base64", b64).toString()
                    evalJs("window.__onNativeResponse && window.__onNativeResponse($reqId, 200, ${JSONObject.quote(res)});")
                } catch (e: Exception) {
                    val err = JSONObject().put("error", e.message ?: "Error descargando archivo").toString()
                    evalJs("window.__onNativeResponse && window.__onNativeResponse($reqId, 502, ${JSONObject.quote(err)});")
                } finally { conn?.disconnect() }
            }
        }

        @JavascriptInterface
        fun usbHasDevice(): Boolean = usbMidi.hasGp200Connected()

        @JavascriptInterface
        fun usbDiag(): String = usbMidi.diagnostics()

        @JavascriptInterface
        fun usbList(): String = usbMidi.listDevices().toString()

        @JavascriptInterface
        fun usbConnectAsync(devId: Int) {
            ioPool.execute {
                val (ok, msg) = usbMidi.connect(devId)
                evalJs("window.__onUsbConnectResult && window.__onUsbConnectResult($ok, ${JSONObject.quote(msg)});")
            }
        }

        @JavascriptInterface
        fun usbDisconnect() {
            ioPool.execute { usbMidi.disconnect() }
        }

        @JavascriptInterface
        fun usbRequest(reqId: Int, path: String, bodyJson: String) {
            val preSeq = if (path == "/api/preset/select") usbMidi.markPresetSelectQueued() else -1
            val exec = if (path == "/api/midi/cc" || path == "/api/poll" || path == "/api/usb/meta" || path.startsWith("/api/backups/restore")) ioPool else usbApiExec
            exec.execute {
                try {
                    val body = if (bodyJson.isNotBlank()) JSONObject(bodyJson) else JSONObject()
                    val res = usbMidi.handleApi(path, body, preSeq)
                    evalJs("window.__onNativeResponse && window.__onNativeResponse($reqId, 200, ${JSONObject.quote(res.toString())});")
                } catch (e: Exception) {
                    val err = JSONObject().put("error", e.message ?: "Error USB-MIDI GP-200").toString()
                    evalJs("window.__onNativeResponse && window.__onNativeResponse($reqId, 500, ${JSONObject.quote(err)});")
                }
            }
        }

        @JavascriptInterface
        fun httpRequest(reqId: Int, urlStr: String, method: String, pin: String, bodyJson: String) {
            ioPool.execute {
                var conn: HttpURLConnection? = null
                try {
                    val isSlowOp = urlStr.contains("/upload") || urlStr.contains("/backup") ||
                        urlStr.contains("/organize") || urlStr.contains("/undo") ||
                        urlStr.contains("/drum/bank") || urlStr.contains("/rename") ||
                        urlStr.contains("/vault/sync") || urlStr.contains("/share/bundle") ||
                        urlStr.contains("/save") || urlStr.contains("/firmware")
                    conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                        requestMethod = method
                        connectTimeout = 6000
                        readTimeout = if (isSlowOp) 45000 else 18000
                        setRequestProperty("Content-Type", "application/json")
                        if (pin.isNotBlank()) setRequestProperty("X-GP200-Pin", pin)
                        if (method == "POST") {
                            doOutput = true
                            val payload = if (bodyJson.isNotBlank()) bodyJson else "{}"
                            outputStream.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                        }
                    }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val text = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
                    evalJs("window.__onNativeResponse && window.__onNativeResponse($reqId, $code, ${JSONObject.quote(text)});")
                } catch (e: Exception) {
                    val err = JSONObject().put("error", e.message ?: "PC inalcanzable").toString()
                    evalJs("window.__onNativeResponse && window.__onNativeResponse($reqId, 503, ${JSONObject.quote(err)});")
                } finally {
                    conn?.disconnect()
                }
            }
        }
    }
}
