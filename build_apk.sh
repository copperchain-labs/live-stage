#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STUDIO_ROOT="${STUDIO_ROOT:-${DIR}/../gp200-linux-editor}"
STUDIO_WEB="${STUDIO_WEB:-${STUDIO_ROOT}/web}"
STUDIO_CAT="${STUDIO_ROOT}/android-app/app/src/main/assets/www/catalog.js"
export JAVA_HOME="${JAVA_HOME:-$HOME/Android/jdk17}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export PATH="$JAVA_HOME/bin:$HOME/Android/gradle-8.10.2/bin:$ANDROID_HOME/platform-tools:$PATH"

echo "[1/3] Syncing shared engines + Live Studio v2.0.0 GP-200 rig + OnStage UI for Live Stage..."
cp -f "${DIR}/web/songbook.js" "${DIR}/web/songbook-engine.js"
cp -f "${DIR}/web/worship-pack.json" "${DIR}/web/worship-catalog.json"
if [ -f "${STUDIO_CAT}" ]; then
  cp -f "${STUDIO_CAT}" "${DIR}/web/gp200-catalog.js"
fi
if [ -f "${STUDIO_WEB}/pedal-art.js" ]; then
  cp -f "${STUDIO_WEB}/pedal-art.js" "${DIR}/web/pedal-art.js"
fi
if [ -f "${STUDIO_WEB}/nam-converter.js" ]; then
  cp -f "${STUDIO_WEB}/nam-converter.js" "${DIR}/web/nam-converter.js"
fi

ASSETS="${DIR}/android-app/app/src/main/assets/www"
mkdir -p "$ASSETS"
cp -f "${DIR}/web/songbook.js" "${DIR}/web/songbook-engine.js" "${DIR}/web/cloud-sync.js" "${DIR}/web/pedal-art.js" "${DIR}/web/i18n.js" "${DIR}/web/icon.svg" "${DIR}/web/worship-pack.json" "${DIR}/web/worship-catalog.json" "$ASSETS/"
if [ -f "${DIR}/web/nam-converter.js" ]; then
  cp -f "${DIR}/web/nam-converter.js" "$ASSETS/nam-converter.js"
fi
if [ -f "${DIR}/web/gp200-catalog.js" ]; then
  cp -f "${DIR}/web/gp200-catalog.js" "$ASSETS/gp200-catalog.js"
fi

python3 - <<'PY' "${DIR}" "${ASSETS}" "${STUDIO_WEB}"
import hashlib, os, sys
root, assets, studio_web = sys.argv[1], sys.argv[2], sys.argv[3]

# 1. Build embedded Valeton GP-200 Editor page (lazy-loaded only when user enables GP-200 Rig)
studio_mobile = os.path.join(studio_web, "mobile.html")
if os.path.isfile(studio_mobile):
    gp_html = open(studio_mobile, "r", encoding="utf-8").read()
    gp_html = gp_html.replace('src="/icon.svg"', 'src="icon.svg"').replace('href="/icon.svg"', 'href="icon.svg"')
    gp_html = gp_html.replace('src="/pedal-art.js"', 'src="pedal-art.js"')
    gp_html = gp_html.replace('src="/nam-converter.js"', 'src="nam-converter.js"')
    gp_html = gp_html.replace('src="/songbook.js"', 'src="songbook.js"')
    gp_html = gp_html.replace('src="/cloud-sync.js"', 'src="cloud-sync.js"')
    gp_html = gp_html.replace(
        '<script src="catalog.js" onerror="void 0"></script>',
        '<script>window.__GP200_EMBEDDED_RIG__ = true;</script>\n  <script src="gp200-catalog.js" onerror="void 0"></script>'
    )
    open(os.path.join(root, "web/gp200-editor.html"), "w", encoding="utf-8").write(gp_html)
    open(os.path.join(assets, "gp200-editor.html"), "w", encoding="utf-8").write(gp_html)
elif os.path.isfile(os.path.join(root, "web/gp200-editor.html")):
    gp_html = open(os.path.join(root, "web/gp200-editor.html"), "r", encoding="utf-8").read()
    open(os.path.join(assets, "gp200-editor.html"), "w", encoding="utf-8").write(gp_html)
else:
    gp_html = ""

# 2. Assemble Live Stage shell (self-contained HTML for fast Cloud OTA)
tpl = open(os.path.join(root, "web/live-stage.html"), "r", encoding="utf-8").read()
css = open(os.path.join(root, "web/live-stage.css"), "r", encoding="utf-8").read()
js  = open(os.path.join(root, "web/live-stage-app.js"), "r", encoding="utf-8").read()

bundled = tpl.replace('<link rel="stylesheet" href="live-stage.css">', f"<style>\n{css}\n</style>")
bundled = bundled.replace('<script src="live-stage-app.js"></script>', f"<script>\n{js}\n</script>")

open(os.path.join(root, "web/mobile.html"), "w", encoding="utf-8").write(bundled)
open(os.path.join(assets, "mobile.html"), "w", encoding="utf-8").write(bundled)

# Compute exact uiHash over the final files downloaded by MainActivity.kt OTA
h = hashlib.sha256()
for fn in ("mobile.html", "gp200-editor.html", "songbook.js", "cloud-sync.js", "pedal-art.js", "nam-converter.js", "icon.svg"):
    fp = os.path.join(root, "web", fn)
    if os.path.isfile(fp):
        h.update(open(fp, "rb").read())
ui_hash = h.hexdigest()[:12]

with open(os.path.join(assets, "catalog.js"), "w", encoding="utf-8") as f:
    f.write("window.__LIVE_STAGE_STANDALONE__ = true;\n")
    f.write(f'window.__BUNDLED_UI_HASH__ = "{ui_hash}";\n')
    f.write("window.__EMBEDDED_CATALOG__ = {};\n")

# Keep web/index.html as standalone web copy + legacy v1.0/v1.1 rescue fallback
web_idx = bundled.replace('<script src="catalog.js" onerror="void 0"></script>',
    f'<script>window.__LIVE_STAGE_STANDALONE__=true;window.__BUNDLED_UI_HASH__="{ui_hash}";</script>')
web_idx = web_idx.replace('<script src="songbook.js" onerror="void 0"></script>',
    '<script src="songbook.js" onerror="void 0"></script>\n  <script>if(!window.SongbookEngine)document.write(\'<scr\'+\'ipt src="songbook-engine.js"></scr\'+\'ipt>\');</script>')
open(os.path.join(root, "web/index.html"), "w", encoding="utf-8").write(web_idx)

print(f"Live Stage Unified v2.1 assembled (uiHash={ui_hash}, mobile.html={len(bundled)}B, gp200-editor.html={len(gp_html)}B)")
PY

echo "[2/3] Building signed Release Live-Stage.apk..."
cd "${DIR}/android-app"
gradle assembleRelease --no-daemon

APK_SRC="${DIR}/android-app/app/build/outputs/apk/release/app-release.apk"
APK_OUT="${DIR}/Live-Stage.apk"
cp -f "$APK_SRC" "$APK_OUT"

echo "[3/3] Generating ota-manifest.json..."
python3 - <<'PY' "${DIR}"
import hashlib, json, os, re, sys
root = sys.argv[1]
h = hashlib.sha256()
for fn in ("mobile.html", "gp200-editor.html", "songbook.js", "cloud-sync.js", "pedal-art.js", "nam-converter.js", "icon.svg"):
    fp = os.path.join(root, "web", fn)
    if os.path.isfile(fp):
        h.update(open(fp, "rb").read())
ui_hash = h.hexdigest()[:12]
wp_raw = open(os.path.join(root, "web/worship-pack.json"), "rb").read()
wp_hash = hashlib.sha256(wp_raw).hexdigest()[:12]
wp_cnt = int(json.loads(wp_raw.decode("utf-8")).get("count", 0))
apk_hash = hashlib.sha256(open(os.path.join(root, "Live-Stage.apk"), "rb").read()).hexdigest()[:12]
gr = open(os.path.join(root, "android-app/app/build.gradle.kts"), "r", encoding="utf-8").read()
vc = int(re.search(r"versionCode\s*=\s*(\d+)", gr).group(1))
vn = re.search(r'versionName\s*=\s*"([^"]+)"', gr).group(1)
manifest = {
    "uiHash": ui_hash,
    "apkVersionCode": vc,
    "apkVersionName": vn,
    "apkHash": apk_hash,
    "apkUrl": "Live-Stage.apk",
    "worshipPackHash": wp_hash,
    "worshipPackCount": wp_cnt,
}
open(os.path.join(root, "ota-manifest.json"), "w", encoding="utf-8").write(json.dumps(manifest, indent=2) + "\n")
print(f"ota-manifest.json generado (Live Stage v{vn} vc={vc} uiHash={ui_hash} worshipPack={wp_cnt})")
PY

ls -lh "$APK_OUT"
echo "APK listo en: $APK_OUT"
