/* Live Stage — Main Application Controller (v1.1.0 Multi-Instrument & Custom UI) */
(() => {
  const $ = (id) => document.getElementById(id);
  const SE = window.SongbookEngine;
  const CL = window.LiveStageCloud;
  const HAS_ANDROID = typeof window.LiveStageAndroid === "object" && window.LiveStageAndroid !== null;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const LS_PREFS_KEY = "ls_prefs_v1";
  const LS_MY_NOTES_KEY = "ls_my_notes_v1";

  const THEMES = [
    { id: "stage-amber", label: "Ámbar Stage", dot: "#f59e0b", light: false },
    { id: "glyph-red", label: "Glyph Rojo", dot: "#d71921", light: false },
    { id: "worship-violet", label: "Violeta Worship", dot: "#8b5cf6", light: false },
    { id: "emerald-console", label: "Esmeralda", dot: "#10b981", light: false },
    { id: "ocean-cyan", label: "Océano Cyan", dot: "#38bdf8", light: false },
    { id: "daylight-paper", label: "Día Claro", dot: "#d97706", light: true },
  ];

  const CHORD_COLORS = [
    { id: "", label: "Auto", color: "" },
    { id: "#f59e0b", label: "Ámbar", color: "#f59e0b" },
    { id: "#ef4444", label: "Rojo", color: "#ef4444" },
    { id: "#38bdf8", label: "Cyan", color: "#38bdf8" },
    { id: "#22c55e", label: "Verde", color: "#22c55e" },
    { id: "#a78bfa", label: "Violeta", color: "#a78bfa" },
    { id: "#f472b6", label: "Rosa", color: "#f472b6" },
  ];

  const INST_SHORT = {
    guitar: "Guitarra",
    piano: "Piano",
    bass: "Bajo",
    ukulele: "Ukelele",
    charango: "Charango",
  };

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PREFS_KEY) || "{}");
      return {
        theme: THEMES.some((t) => t.id === saved.theme) ? saved.theme : "stage-amber",
        defaultInstrument: INST_SHORT[saved.defaultInstrument] ? saved.defaultInstrument : "guitar",
        chordStyle: ["pill", "solid", "underline", "plain"].includes(saved.chordStyle) ? saved.chordStyle : "pill",
        chordColor: typeof saved.chordColor === "string" ? saved.chordColor : "",
        fontSize: Math.max(11, Math.min(24, Number(saved.fontSize) || 15)),
      };
    } catch (_) {
      return { theme: "stage-amber", defaultInstrument: "guitar", chordStyle: "pill", chordColor: "", fontSize: 15 };
    }
  }

  function loadMyNotes() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_MY_NOTES_KEY) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  const prefs = loadPrefs();
  function savePrefs() {
    try { localStorage.setItem(LS_PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  const S = {
    activePage: "songs",
    catalogSongs: [],
    personalSongs: [],
    hiddenIds: new Set(),
    mergedSongs: [],
    filter: "__ALL__",
    sort: "title",
    activeSong: null,
    transpose: 0,
    capo: 0,
    fontSize: prefs.fontSize,
    viewerInst: prefs.defaultInstrument,
    scrolling: false,
    scrollTimer: 0,
    metroTimer: 0,
    groups: [],
    groupInvites: [],
    activeGroupId: null,
    friends: [],
    incomingReqs: [],
    outgoingReqs: [],
    directShares: [],
    submissions: [],
    dictInst: prefs.defaultInstrument,
    dictRoot: "C",
    dictQual: "",
    scaleInst: prefs.defaultInstrument,
    scaleRoot: "C",
    scaleId: "pent_maj",
    scaleBox: 0,
    scaleIntervals: false,
    cofIdx: 0,
    cofMinor: false,
    tunerRunning: false,
    tunerStrobe: false,
    tunerCtx: null,
    tunerStream: null,
    tunerRaf: 0,
    strobePhase: 0,
    myNotes: loadMyNotes(),
    riffs: [],
    recMedia: null,
    recChunks: [],
  };

  let toastTimer = 0;
  function toast(msg, err = false) {
    const el = $("lsToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("err", !!err);
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 3000);
  }

  /* ==================== MODALS & CONFIRM SHEET (ZERO NATIVE PROMPT/CONFIRM) ==================== */
  let activeModalResolve = null;
  function openModal(html, onBind) {
    const box = $("lsModalBox");
    box.innerHTML = html;
    $("lsModal").classList.remove("hidden");
    upgradeAllThemedSelects(box);
    if (onBind) onBind(box);
  }
  function closeModal() {
    $("lsModal").classList.add("hidden");
    if (activeModalResolve) {
      const fn = activeModalResolve;
      activeModalResolve = null;
      fn(false);
    }
  }
  $("lsModal").addEventListener("click", (e) => { if (e.target === $("lsModal")) closeModal(); });

  function confirmModal(title, message, confirmText = "Confirmar", danger = false) {
    return new Promise((resolve) => {
      activeModalResolve = resolve;
      openModal(`
        <div class="row-between"><strong>${esc(title)}</strong><button class="btn btn-sm" id="cmCancelX">✕</button></div>
        <div class="hint" style="font-size:13px;color:var(--fg);">${esc(message)}</div>
        <div class="row" style="justify-content:flex-end;">
          <button class="btn btn-sm" id="cmNo">Cancelar</button>
          <button class="btn btn-sm ${danger ? "btn-danger" : "btn-primary"}" id="cmYes">${esc(confirmText)}</button>
        </div>
      `, (box) => {
        const done = (val) => {
          activeModalResolve = null;
          $("lsModal").classList.add("hidden");
          resolve(val);
        };
        box.querySelector("#cmCancelX").addEventListener("click", () => done(false));
        box.querySelector("#cmNo").addEventListener("click", () => done(false));
        box.querySelector("#cmYes").addEventListener("click", () => done(true));
      });
    });
  }

  /* ==================== CUSTOM THEMED SELECT BOTTOM SHEET ==================== */
  let activeSelectEl = null;
  let activeCustomPicker = null;

  function openSelectSheetForSelect(sel) {
    activeSelectEl = sel;
    activeCustomPicker = null;
    const opts = Array.from(sel.options).map((o) => ({ value: o.value, label: o.textContent }));
    openSelectSheetGeneric(sel.dataset.themedSelect || "Seleccionar", opts, sel.value, (val) => {
      sel.value = val;
      syncThemedSelect(sel);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  function openSelectSheetGeneric(title, options, currentVal, onPick) {
    activeCustomPicker = { options, currentVal, onPick };
    $("lsSelTitle").textContent = title;
    const searchEl = $("lsSelSearch");
    searchEl.value = "";
    searchEl.classList.toggle("hidden", options.length <= 7);
    const renderList = () => {
      const q = (searchEl.value || "").trim().toLowerCase();
      const filtered = options.filter((o) => !q || o.label.toLowerCase().includes(q));
      const listEl = $("lsSelList");
      listEl.innerHTML = filtered.length ? filtered.map((o) => {
        const isAct = String(o.value) === String(currentVal);
        return `<button type="button" class="ls-sel-opt ${isAct ? "active" : ""}" data-optval="${esc(o.value)}">
          <span>${esc(o.label)}</span>
          <span>${isAct ? "✓" : ""}</span>
        </button>`;
      }).join("") : `<div class="hint" style="text-align:center;padding:12px;">Sin coincidencias</div>`;
      listEl.querySelectorAll("[data-optval]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const val = btn.dataset.optval;
          closeSelectSheet();
          if (onPick) onPick(val);
        });
      });
    };
    searchEl.oninput = renderList;
    renderList();
    $("lsSelectSheet").classList.remove("hidden");
  }

  function closeSelectSheet() {
    $("lsSelectSheet").classList.add("hidden");
    activeSelectEl = null;
    activeCustomPicker = null;
  }
  $("lsSelClose").addEventListener("click", closeSelectSheet);
  $("lsSelectSheet").addEventListener("click", (e) => { if (e.target === $("lsSelectSheet")) closeSelectSheet(); });

  function syncThemedSelect(sel) {
    if (!sel) return;
    const trig = sel._lsTrigger;
    if (!trig) return;
    const opt = sel.options[sel.selectedIndex] || sel.options[0];
    trig.querySelector(".lbl").textContent = opt ? opt.textContent : "Seleccionar...";
  }

  function upgradeSelect(sel) {
    if (!sel || sel._lsUpgraded) {
      if (sel) syncThemedSelect(sel);
      return;
    }
    sel._lsUpgraded = true;
    const wrap = document.createElement("div");
    wrap.className = "ls-select-wrap";
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    const trig = document.createElement("button");
    trig.type = "button";
    trig.className = "ls-select-trigger";
    trig.innerHTML = `<span class="lbl" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"></span><span class="chev">▾</span>`;
    trig.addEventListener("click", () => openSelectSheetForSelect(sel));
    wrap.appendChild(trig);
    sel._lsTrigger = trig;
    syncThemedSelect(sel);
  }

  function upgradeAllThemedSelects(root = document) {
    root.querySelectorAll("select[data-themed-select]").forEach(upgradeSelect);
  }

  /* ==================== PERSONALIZATION (THEMES, CHORD STYLE, INSTRUMENT) ==================== */
  function applyPrefs() {
    document.body.dataset.theme = prefs.theme;
    document.body.dataset.cstyle = prefs.chordStyle;
    if (prefs.chordColor) {
      document.documentElement.style.setProperty("--chord-color", prefs.chordColor);
    } else {
      document.documentElement.style.removeProperty("--chord-color");
    }
    const themeObj = THEMES.find((t) => t.id === prefs.theme) || THEMES[0];
    document.body.classList.toggle("light-theme", !!themeObj.light);
    if (HAS_ANDROID && typeof window.LiveStageAndroid.setSystemBarTheme === "function") {
      try { window.LiveStageAndroid.setSystemBarTheme(!!themeObj.light); } catch (_) {}
    }
    if ($("prefDefInstSel")) {
      $("prefDefInstSel").value = prefs.defaultInstrument;
      syncThemedSelect($("prefDefInstSel"));
    }
    if ($("prefChordStyleSel")) {
      $("prefChordStyleSel").value = prefs.chordStyle;
      syncThemedSelect($("prefChordStyleSel"));
    }
    renderAppearanceControls();
  }

  function renderAppearanceControls(container = document) {
    const swWrap = container.querySelector("#themeSwatches") || $("themeSwatches");
    if (swWrap) {
      swWrap.innerHTML = THEMES.map((t) => `
        <button type="button" class="theme-pill ${prefs.theme === t.id ? "active" : ""}" data-th="${t.id}">
          <span class="theme-dot" style="background:${t.dot};${t.light ? "border:1.5px solid #94a3b8;" : ""}"></span>
          <span>${esc(t.label)}</span>
        </button>
      `).join("");
      swWrap.querySelectorAll("[data-th]").forEach((b) => b.addEventListener("click", () => {
        prefs.theme = b.dataset.th;
        savePrefs();
        applyPrefs();
      }));
    }
    const ccWrap = container.querySelector("#chordColorRow") || $("chordColorRow");
    if (ccWrap) {
      ccWrap.innerHTML = CHORD_COLORS.map((c) => {
        const active = prefs.chordColor === c.id;
        return `<button type="button" title="${esc(c.label)}" data-cc="${esc(c.id)}" style="width:24px;height:24px;border-radius:50%;cursor:pointer;border:${active ? "2.5px solid var(--fg)" : "1.5px solid var(--border)"};background:${c.color || "conic-gradient(#f59e0b,#ef4444,#8b5cf6,#38bdf8,#10b981,#f59e0b)"};"></button>`;
      }).join("");
      ccWrap.querySelectorAll("[data-cc]").forEach((b) => b.addEventListener("click", () => {
        prefs.chordColor = b.dataset.cc;
        savePrefs();
        applyPrefs();
      }));
    }
  }

  $("prefDefInstSel").addEventListener("change", () => {
    prefs.defaultInstrument = $("prefDefInstSel").value;
    S.viewerInst = prefs.defaultInstrument;
    S.dictInst = prefs.defaultInstrument;
    S.scaleInst = prefs.defaultInstrument;
    savePrefs();
    if (studioInit) {
      renderDict();
      renderScale();
    }
    if (S.activeSong && !$("songViewer").classList.contains("hidden")) renderSongViewer();
    toast(`Instrumento principal: ${INST_SHORT[prefs.defaultInstrument]}`);
  });

  $("prefChordStyleSel").addEventListener("change", () => {
    prefs.chordStyle = $("prefChordStyleSel").value;
    savePrefs();
    applyPrefs();
  });

  $("btnQuickAppear").addEventListener("click", () => {
    openModal(`
      <div class="row-between"><strong>Personalizar Live Stage</strong><button class="btn btn-sm" id="qaCl">✕</button></div>
      <div>
        <div class="hint" style="margin-bottom:6px;">Tema visual</div>
        <div class="swatch-row" id="qaThemeSwatches"></div>
      </div>
      <div>
        <div class="hint" style="margin-bottom:6px;">Mi instrumento (diagramas de acordes y escalas)</div>
        <div class="inst-bar" id="qaInstBar"></div>
      </div>
      <div class="grid-2">
        <div>
          <div class="hint" style="margin-bottom:4px;">Estilo de acordes</div>
          <select id="qaChordStyle" data-themed-select="Estilo de acordes">
            <option value="pill">Píldora luminosa</option>
            <option value="solid">Sólido alto contraste</option>
            <option value="underline">Subrayado limpio</option>
            <option value="plain">Minimalista</option>
          </select>
        </div>
        <div>
          <div class="hint" style="margin-bottom:4px;">Color de acordes</div>
          <div class="row" id="qaChordColors" style="gap:6px;padding-top:6px;"></div>
        </div>
      </div>
    `, (box) => {
      box.querySelector("#qaCl").addEventListener("click", closeModal);
      const drawQa = () => {
        const sw = box.querySelector("#qaThemeSwatches");
        sw.innerHTML = THEMES.map((t) => `
          <button type="button" class="theme-pill ${prefs.theme === t.id ? "active" : ""}" data-qth="${t.id}">
            <span class="theme-dot" style="background:${t.dot};${t.light ? "border:1.5px solid #94a3b8;" : ""}"></span>
            <span>${esc(t.label)}</span>
          </button>
        `).join("");
        sw.querySelectorAll("[data-qth]").forEach((b) => b.addEventListener("click", () => {
          prefs.theme = b.dataset.qth; savePrefs(); applyPrefs(); drawQa();
        }));

        const ib = box.querySelector("#qaInstBar");
        ib.innerHTML = SE.MUSIC_INSTRUMENTS.map((ins) => `
          <button type="button" class="inst-btn ${prefs.defaultInstrument === ins.id ? "active" : ""}" data-qins="${ins.id}">${esc(INST_SHORT[ins.id] || ins.name)}</button>
        `).join("");
        ib.querySelectorAll("[data-qins]").forEach((b) => b.addEventListener("click", () => {
          prefs.defaultInstrument = b.dataset.qins;
          S.viewerInst = prefs.defaultInstrument;
          S.dictInst = prefs.defaultInstrument;
          S.scaleInst = prefs.defaultInstrument;
          savePrefs(); applyPrefs(); drawQa();
          if (studioInit) { renderDict(); renderScale(); }
          if (S.activeSong && !$("songViewer").classList.contains("hidden")) renderSongViewer();
        }));

        const cc = box.querySelector("#qaChordColors");
        cc.innerHTML = CHORD_COLORS.map((c) => {
          const active = prefs.chordColor === c.id;
          return `<button type="button" title="${esc(c.label)}" data-qcc="${esc(c.id)}" style="width:24px;height:24px;border-radius:50%;cursor:pointer;border:${active ? "2.5px solid var(--fg)" : "1.5px solid var(--border)"};background:${c.color || "conic-gradient(#f59e0b,#ef4444,#8b5cf6,#38bdf8,#10b981,#f59e0b)"};"></button>`;
        }).join("");
        cc.querySelectorAll("[data-qcc]").forEach((b) => b.addEventListener("click", () => {
          prefs.chordColor = b.dataset.qcc; savePrefs(); applyPrefs(); drawQa();
        }));
      };
      const cs = box.querySelector("#qaChordStyle");
      cs.value = prefs.chordStyle;
      syncThemedSelect(cs);
      cs.addEventListener("change", () => { prefs.chordStyle = cs.value; savePrefs(); applyPrefs(); });
      drawQa();
    });
  });

  /* ==================== NAVIGATION ==================== */
  function switchPage(pg) {
    S.activePage = pg;
    document.querySelectorAll(".ls-page").forEach((p) => p.classList.toggle("active", p.id === `pg-${pg}`));
    document.querySelectorAll("#lsDock button").forEach((b) => b.classList.toggle("active", b.dataset.pg === pg));
    if (pg === "groups") refreshGroups();
    if (pg === "social") refreshSocial();
    if (pg === "studio") initStudioIfNeeded();
    if (pg === "profile") renderProfile();
  }
  document.querySelectorAll("#lsDock button").forEach((b) => b.addEventListener("click", () => switchPage(b.dataset.pg)));

  /* ==================== REPERTOIRE MERGE (PERSONAL + PROTECTED MASTER CATALOG) ==================== */
  function rebuildMergedSongs() {
    const byId = new Map();
    const hidden = S.hiddenIds || new Set();
    for (const cs of S.catalogSongs) {
      if (hidden.has(cs.id)) continue;
      byId.set(cs.id, { ...cs, source: "catalog" });
    }
    for (const ps of S.personalSongs) {
      byId.set(ps.id, { ...ps, source: "personal" });
    }
    S.mergedSongs = [...byId.values()];
    renderSongsList();
  }

  async function loadMasterCatalog(fromCloud = false) {
    let list = [];
    try {
      const repo = localStorage.getItem(CL.LS.OTA_REPO) || CL.DEFAULT_OTA_REPO;
      const url = fromCloud
        ? `https://raw.githubusercontent.com/${repo}/main/web/worship-catalog.json?t=${Date.now()}`
        : "worship-catalog.json";
      const resp = await fetch(url, { cache: "no-store" });
      if (resp.ok) {
        const pack = await resp.json();
        if (Array.isArray(pack.songs)) list = pack.songs;
        try { localStorage.setItem("ls_cached_catalog_v1", JSON.stringify(list)); } catch (_) {}
      }
    } catch (_) {}
    if (!list.length) {
      try { list = JSON.parse(localStorage.getItem("ls_cached_catalog_v1") || "[]"); } catch (_) {}
    }
    S.catalogSongs = list;
  }

  async function syncAllSongData(forceCloudCatalog = false) {
    if (!S.catalogSongs.length || forceCloudCatalog) await loadMasterCatalog(forceCloudCatalog);
    const st = await CL.fetchCloudPersonalState();
    S.personalSongs = st.personalSongs || [];
    S.hiddenIds = st.hiddenIds || new Set();
    if (st.cloudCatalogExtra?.length) {
      const byId = new Map(S.catalogSongs.map((s) => [s.id, s]));
      st.cloudCatalogExtra.forEach((s) => byId.set(s.id, s));
      S.catalogSongs = [...byId.values()];
    }
    rebuildMergedSongs();
  }

  function renderSongsList() {
    const chipsEl = $("songFilterChips");
    const listEl = $("songList");
    const cats = Array.from(new Set(S.mergedSongs.map((s) => (s.setlist || "").trim()).filter(Boolean))).sort();
    const chipDefs = [
      { id: "__ALL__", label: `Todas (${S.mergedSongs.length})` },
      { id: "__MINE__", label: `Mías (${S.personalSongs.length})` },
      { id: "__FAV__", label: "★ Favoritas" },
      ...cats.map((c) => ({ id: `cat:${c}`, label: c })),
    ];
    chipsEl.innerHTML = chipDefs.map((c) =>
      `<button class="chip ${S.filter === c.id ? "active" : ""}" data-f="${esc(c.id)}">${esc(c.label)}</button>`
    ).join("");
    chipsEl.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => { S.filter = b.dataset.f; renderSongsList(); }));

    const q = ($("songSearch").value || "").trim().toLowerCase();
    let arr = S.mergedSongs.filter((s) => {
      if (S.filter === "__MINE__" && s.source !== "personal") return false;
      if (S.filter === "__FAV__" && !s.fav) return false;
      if (S.filter.startsWith("cat:") && (s.setlist || "").trim() !== S.filter.slice(4)) return false;
      if (!q) return true;
      return `${s.title || ""} ${s.artist || ""} ${s.key || ""} ${s.setlist || ""}`.toLowerCase().includes(q);
    });
    arr.sort((a, b) => {
      if (S.sort === "artist") return (a.artist || "").localeCompare(b.artist || "") || (a.title || "").localeCompare(b.title || "");
      if (S.sort === "key") return (a.key || "Z").localeCompare(b.key || "Z") || (a.title || "").localeCompare(b.title || "");
      return (a.title || "").localeCompare(b.title || "");
    });

    $("songCountLabel").textContent = `${arr.length} de ${S.mergedSongs.length} canciones · Repertorio listo`;
    listEl.innerHTML = "";
    const show = arr.slice(0, 140);
    if (!show.length) {
      listEl.innerHTML = `<div class="card hint" style="text-align:center;padding:24px;grid-column:1/-1;">No hay canciones con ese filtro. Tocá <strong>＋ Nueva</strong> o <strong>🌐 Importar</strong> para sumar una.</div>`;
      return;
    }
    const frag = document.createDocumentFragment();
    show.forEach((s) => {
      const row = document.createElement("div");
      row.className = "song-row";
      const srcBadge = s.source === "personal"
        ? `<span class="ls-badge violet">Personal</span>`
        : `<span class="ls-badge ok">Catálogo</span>`;
      row.innerHTML = `
        <div style="min-width:0;">
          <div class="song-row-title">${s.fav ? "★ " : ""}${esc(s.title)}</div>
          <div class="song-row-sub">
            <span>${esc(s.artist || "Sin artista")}</span>
            <span>·</span><span>${Number(s.bpm) || 80} BPM</span>
            ${srcBadge}
          </div>
        </div>
        <span class="key-pill">${esc(s.key || "—")}</span>
      `;
      row.addEventListener("click", () => openSongViewer(s));
      frag.appendChild(row);
    });
    listEl.appendChild(frag);
    if (arr.length > 140) {
      const more = document.createElement("div");
      more.className = "hint";
      more.style.cssText = "text-align:center;grid-column:1/-1;padding:6px 0;";
      more.textContent = `Mostrando 140 de ${arr.length} · Usá el buscador para filtrar más rápido.`;
      listEl.appendChild(more);
    }
  }

  let searchTid = 0;
  $("songSearch").addEventListener("input", () => { clearTimeout(searchTid); searchTid = setTimeout(renderSongsList, 60); });
  $("btnSortSongs").addEventListener("click", () => {
    const order = ["title", "artist", "key"];
    const labels = { title: "↕ A–Z", artist: "↕ Artista", key: "↕ Tono" };
    S.sort = order[(order.indexOf(S.sort) + 1) % order.length];
    $("btnSortSongs").textContent = labels[S.sort];
    renderSongsList();
  });
  $("btnSyncCatalog").addEventListener("click", async () => {
    toast("Buscando novedades del catálogo principal...");
    await syncAllSongData(true);
    toast(`✓ Catálogo al día (${S.mergedSongs.length} canciones)`);
  });

  /* ==================== HELPER: PLAYABLE SVG NOTES ==================== */
  function bindInteractiveMidiNotes(container, instId) {
    const timbre = instId === "piano" ? "piano" : (instId === "bass" ? "bass" : (instId === "ukulele" || instId === "charango" ? "ukulele" : "guitar"));
    container.querySelectorAll(".ls-pkey[data-midi]").forEach((el) => {
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const midi = Number(el.dataset.midi);
        if (Number.isFinite(midi)) SE.playNoteMidi(midi, timbre, 0, 1.1);
      });
    });
  }

  /* ==================== SONG VIEWER (MULTI-INSTRUMENT CHORD STRIP) ==================== */
  function stopViewerTimers() {
    S.scrolling = false;
    clearInterval(S.scrollTimer);
    clearInterval(S.metroTimer);
    S.scrollTimer = 0; S.metroTimer = 0;
    $("svScrollBtn").textContent = "▶ Scroll";
    $("svMetroBtn").textContent = "⏱ BPM";
  }

  function openSongViewer(song) {
    stopViewerTimers();
    S.activeSong = { ...song };
    S.transpose = 0;
    S.capo = Number(song.capo) || 0;
    S.viewerInst = prefs.defaultInstrument;
    $("songViewer").classList.remove("hidden");
    $("svScrollArea").scrollTop = 0;
    renderSongViewer();
  }

  function renderSongViewer() {
    const s = S.activeSong;
    if (!s) return;
    $("svTitle").textContent = s.title || "Sin título";
    const effKey = s.key ? SE.transposeChord(s.key, S.transpose) : "—";
    $("svKeyPill").textContent = effKey;
    $("svCapoBtn").textContent = `Capo ${S.capo}`;
    $("svInstBtn").textContent = INST_SHORT[S.viewerInst] || "Guitarra";
    $("svFavBtn").textContent = s.fav ? "★" : "☆";
    $("svMeta").textContent = `${s.artist || "—"} · ${Number(s.bpm) || 80} BPM · ${s.source === "personal" ? "Tu copia privada" : (s.source === "group" ? "Repertorio de grupo" : "Catálogo principal")}`;
    $("svNotesLine").textContent = s.notes || s.note || "";

    const r = SE.renderSongHtml(s.body || "", { transpose: S.transpose - S.capo, capo: 0 });
    const sheet = $("svSheet");
    sheet.style.fontSize = `${S.fontSize}px`;
    sheet.innerHTML = r.html;
    sheet.querySelectorAll(".sb-chord").forEach((el) => {
      el.addEventListener("click", () => {
        const ch = el.dataset.chord || el.textContent.trim();
        showChordQuickModal(ch, S.viewerInst);
      });
    });

    const strip = $("svChordsStrip");
    const isPiano = S.viewerInst === "piano";
    strip.innerHTML = (r.chords || []).slice(0, 14).map((ch) => {
      const svg = SE.renderInstrumentChordSvg(ch, S.viewerInst, 0, {
        compact: true,
        width: isPiano ? 142 : 76,
        height: isPiano ? 60 : 88,
      });
      return `<div class="sb-chord-mini" style="min-width:${isPiano ? "156px" : "88px"};" data-ch="${esc(ch)}">
        <div style="font-size:11.5px;font-weight:800;color:var(--accent);margin-bottom:3px;">${esc(ch)}</div>
        ${svg}
      </div>`;
    }).join("");
    strip.querySelectorAll(".sb-chord-mini").forEach((el) => el.addEventListener("click", () => showChordQuickModal(el.dataset.ch, S.viewerInst)));
  }

  function showChordQuickModal(ch, startInst = prefs.defaultInstrument) {
    let curInst = INST_SHORT[startInst] ? startInst : "guitar";
    SE.playInstrumentChord(ch, curInst, 0);
    const theory = SE.getChordTheory(ch);

    const drawModal = (box) => {
      const vs = SE.getInstrumentChordVoicings(ch, curInst) || [];
      const isPiano = curInst === "piano";
      box.innerHTML = `
        <div class="row-between">
          <div>
            <strong style="font-size:16px;">Acorde ${esc(ch)}</strong>
            ${theory ? `<div class="hint">${esc(theory.name)} · Notas: ${esc(theory.notes.join(" · "))}</div>` : ""}
          </div>
          <div class="row">
            <button class="btn btn-primary btn-sm" id="mPlayCh">▶ Oír</button>
            <button class="btn btn-sm" id="mCloseCh">✕</button>
          </div>
        </div>
        <div class="inst-bar" id="mInstBar">
          ${SE.MUSIC_INSTRUMENTS.map((ins) => `<button type="button" class="inst-btn ${curInst === ins.id ? "active" : ""}" data-mins="${ins.id}">${esc(INST_SHORT[ins.id] || ins.name)}</button>`).join("")}
        </div>
        <div style="display:grid;grid-template-columns:${isPiano ? "1fr" : "repeat(auto-fit,minmax(130px,1fr))"};gap:9px;">
          ${vs.slice(0, isPiano ? 3 : 4).map((v, i) => `
            <div class="card" style="align-items:center;cursor:pointer;background:var(--s2);" data-vi="${i}">
              ${SE.renderInstrumentChordSvg(ch, curInst, i, { width: isPiano ? 360 : 112, height: isPiano ? 116 : 132 })}
              <span class="hint">${esc(v.label || `Posición ${i + 1}`)} · Tocá para oír</span>
            </div>
          `).join("") || '<div class="hint">Sin diagrama disponible</div>'}
        </div>
      `;
      box.querySelector("#mCloseCh").addEventListener("click", closeModal);
      box.querySelector("#mPlayCh").addEventListener("click", () => SE.playInstrumentChord(ch, curInst, 0));
      box.querySelectorAll("[data-mins]").forEach((b) => b.addEventListener("click", () => {
        curInst = b.dataset.mins;
        SE.playInstrumentChord(ch, curInst, 0);
        drawModal(box);
      }));
      box.querySelectorAll("[data-vi]").forEach((el) => el.addEventListener("click", () => {
        SE.playInstrumentChord(ch, curInst, Number(el.dataset.vi));
      }));
      bindInteractiveMidiNotes(box, curInst);
    };

    openModal("", drawModal);
  }

  $("svClose").addEventListener("click", () => { stopViewerTimers(); $("songViewer").classList.add("hidden"); });
  $("svTrDown").addEventListener("click", () => { S.transpose--; renderSongViewer(); });
  $("svTrUp").addEventListener("click", () => { S.transpose++; renderSongViewer(); });
  $("svCapoBtn").addEventListener("click", () => { S.capo = (S.capo + 1) % 8; renderSongViewer(); });
  $("svInstBtn").addEventListener("click", () => {
    const opts = SE.MUSIC_INSTRUMENTS.map((ins) => ({ value: ins.id, label: ins.name }));
    openSelectSheetGeneric("Instrumento para los diagramas", opts, S.viewerInst, (val) => {
      S.viewerInst = val;
      renderSongViewer();
    });
  });
  $("svFontDown").addEventListener("click", () => {
    S.fontSize = Math.max(11, S.fontSize - 1);
    prefs.fontSize = S.fontSize; savePrefs();
    renderSongViewer();
  });
  $("svFontUp").addEventListener("click", () => {
    S.fontSize = Math.min(24, S.fontSize + 1);
    prefs.fontSize = S.fontSize; savePrefs();
    renderSongViewer();
  });

  $("svScrollBtn").addEventListener("click", () => {
    if (S.scrolling) {
      S.scrolling = false; clearInterval(S.scrollTimer); $("svScrollBtn").textContent = "▶ Scroll";
    } else {
      S.scrolling = true; $("svScrollBtn").textContent = "⏸ Scroll";
      S.scrollTimer = setInterval(() => { $("svScrollArea").scrollTop += 1; }, 45);
    }
  });
  $("svMetroBtn").addEventListener("click", () => {
    if (S.metroTimer) { clearInterval(S.metroTimer); S.metroTimer = 0; $("svMetroBtn").textContent = "⏱ BPM"; return; }
    const bpm = Math.max(40, Math.min(220, Number(S.activeSong?.bpm) || 80));
    let beat = 0;
    $("svMetroBtn").textContent = `⏹ ${bpm}`;
    SE.playMetronomeClick(true);
    S.metroTimer = setInterval(() => { beat = (beat + 1) % 4; SE.playMetronomeClick(beat === 0); }, Math.round(60000 / bpm));
  });

  $("svFavBtn").addEventListener("click", async () => {
    if (!S.activeSong) return;
    S.activeSong.fav = !S.activeSong.fav;
    await CL.savePersonalSong(S.activeSong);
    await syncAllSongData();
    renderSongViewer();
  });

  $("svEditBtn").addEventListener("click", () => openSongEditorModal(S.activeSong));

  $("svDeleteBtn").addEventListener("click", async () => {
    const s = S.activeSong;
    if (!s) return;
    const isCat = S.catalogSongs.some((c) => c.id === s.id);
    const ok = await confirmModal(
      isCat ? "Ocultar canción de tu cuenta" : "Eliminar de tu repertorio",
      isCat
        ? `¿Ocultar "${s.title}" solo de TU cuenta? El catálogo principal de la comunidad queda intacto y podés restaurarla cuando quieras.`
        : `¿Eliminar "${s.title}" de tu repertorio personal?`,
      isCat ? "Ocultar" : "Eliminar",
      true
    );
    if (!ok) return;
    await CL.deleteSongForMe(s.id, isCat);
    stopViewerTimers();
    $("songViewer").classList.add("hidden");
    await syncAllSongData();
    toast(isCat ? "Ocultada solo de tu cuenta (catálogo intacto)" : "Canción eliminada de tu repertorio");
  });

  /* ==================== SHARE WITH FRIEND / GROUP / MASTER CATALOG ==================== */
  $("svShareFriendBtn").addEventListener("click", async () => {
    await refreshSocial();
    if (!S.friends.length) {
      toast("Primero agregá un amigo en la pestaña Social → Buscar usuarios", true);
      return;
    }
    openModal(`
      <div class="row-between"><strong>Compartir "${esc(S.activeSong.title)}" con un amigo</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <div class="hint">Esta canción le llega directo a su bandeja sin tocar el catálogo principal.</div>
      <select id="shFriendSel" data-themed-select="Elegir amigo">${S.friends.map((f) => `<option value="${esc(f.uid)}">${esc(f.displayName)} (@${esc(f.username)})</option>`).join("")}</select>
      <input type="text" id="shNote" placeholder="Nota opcional (ej: la hacemos en Sol el domingo)">
      <button class="btn btn-primary" id="shSendBtn">Enviar a mi amigo</button>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#shSendBtn").addEventListener("click", async () => {
        const uid = box.querySelector("#shFriendSel").value;
        const fr = S.friends.find((x) => x.uid === uid);
        if (!fr) return;
        await CL.shareSongWithFriend(fr, S.activeSong, box.querySelector("#shNote").value);
        closeModal();
        toast(`✓ Enviada a @${fr.username}`);
      });
    });
  });

  $("svSendGroupBtn").addEventListener("click", async () => {
    await refreshGroups();
    if (!S.groups.length) {
      toast("Primero creá o unite a un grupo en la pestaña Grupos", true);
      return;
    }
    openModal(`
      <div class="row-between"><strong>Enviar "${esc(S.activeSong.title)}" a un grupo</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <select id="sgGroupSel" data-themed-select="Elegir grupo">${S.groups.map((g) => `<option value="${esc(g.id)}">${esc(g.name)} (${g.inviteCode})</option>`).join("")}</select>
      <input type="text" id="sgNote" placeholder="Nota para la banda (ej: intro piano solo, puente x2)">
      <button class="btn btn-primary" id="sgSendBtn">Publicar en el grupo</button>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#sgSendBtn").addEventListener("click", async () => {
        const gid = box.querySelector("#sgGroupSel").value;
        await CL.addSongToGroup(gid, S.activeSong, box.querySelector("#sgNote").value);
        closeModal();
        toast("✓ Canción agregada al repertorio del grupo");
      });
    });
  });

  $("svProposeCatBtn").addEventListener("click", () => {
    const q = SE.analyzeSongQuality(S.activeSong.body || "");
    openModal(`
      <div class="row-between"><strong>Proponer al Catálogo Principal</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <div class="hint">Tu versión de <strong>${esc(S.activeSong.title)}</strong> se envía a revisión para que todos los usuarios de Live Stage la reciban en la próxima sincronización.</div>
      <div class="row"><span class="ls-badge ${q.score >= 80 ? "ok" : ""}">Calidad cifrado: ${q.score}/100 · ${q.badge}</span><span class="hint">${q.chordCount} acordes detectados</span></div>
      <input type="text" id="pcNote" placeholder="Comentario para el administrador (ej: versión original en vivo)">
      <button class="btn btn-primary" id="pcSendBtn">★ Enviar propuesta al catálogo</button>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#pcSendBtn").addEventListener("click", async () => {
        await CL.proposeSongToMasterCatalog(S.activeSong, box.querySelector("#pcNote").value);
        closeModal();
        toast("✓ Propuesta enviada al Catálogo Principal");
      });
    });
  });

  /* ==================== NEW / EDIT SONG + CERTIFIED URL IMPORTER ==================== */
  function openSongEditorModal(existing = null) {
    const isNew = !existing;
    const s = existing || { id: "my_" + Date.now(), title: "", artist: "", key: "G", bpm: 76, setlist: "Alabanza & Adoración", notes: "", body: "[Intro]\n|G       |D/F#    |Em7     |C2      |\n\n[Verso 1]\nG          D/F#\nLetra aquí...\n" };
    openModal(`
      <div class="row-between"><strong>${isNew ? "Nueva canción (tu repertorio)" : "Editar canción (tu copia privada)"}</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <div class="hint">Los cambios se guardan solo en tu cuenta sin modificar el catálogo principal.</div>
      <div class="grid-2">
        <input type="text" id="edTitle" placeholder="Título" value="${esc(s.title)}">
        <input type="text" id="edArtist" placeholder="Artista / Ministerio" value="${esc(s.artist)}">
      </div>
      <div class="grid-2">
        <input type="text" id="edKey" placeholder="Tonalidad (ej: G, D, Em)" value="${esc(s.key)}">
        <input type="number" id="edBpm" placeholder="BPM" value="${Number(s.bpm) || 80}">
      </div>
      <input type="text" id="edSetlist" placeholder="Categoría (ej: Worship Moderno)" value="${esc(s.setlist || "")}">
      <input type="text" id="edNotes" placeholder="Notas (ej: Capo 2, intro piano)" value="${esc(s.notes || "")}">
      <div class="row-between">
        <span class="eyebrow">ACORDES Y LETRA</span>
        <button class="btn btn-sm" id="edAlignBtn">✨ Limpiar y alinear</button>
      </div>
      <textarea id="edBody" rows="10">${esc(s.body || "")}</textarea>
      <div class="hint" id="edQualLine"></div>
      <button class="btn btn-primary" id="edSaveBtn">Guardar en mi repertorio</button>
    `, (box) => {
      const updateQual = () => {
        const q = SE.analyzeSongQuality(box.querySelector("#edBody").value);
        box.querySelector("#edQualLine").textContent = `Calidad de cifrado: ${q.score}/100 (${q.badge}) · ${q.chordCount} acordes`;
      };
      updateQual();
      box.querySelector("#edBody").addEventListener("input", updateQual);
      box.querySelector("#edAlignBtn").addEventListener("click", () => {
        box.querySelector("#edBody").value = SE.cleanAndAlignChords(box.querySelector("#edBody").value);
        updateQual();
        toast("Alineación y tabulaciones limpiadas");
      });
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#edSaveBtn").addEventListener("click", async () => {
        const title = box.querySelector("#edTitle").value.trim();
        if (!title) return toast("Poné el título de la canción", true);
        const bodyTxt = SE.cleanAndAlignChords(box.querySelector("#edBody").value);
        const detKey = box.querySelector("#edKey").value.trim() || SE.detectKeyFromText(bodyTxt) || "G";
        const saved = await CL.savePersonalSong({
          ...s, title,
          artist: box.querySelector("#edArtist").value.trim(),
          key: detKey,
          bpm: Number(box.querySelector("#edBpm").value) || 80,
          setlist: box.querySelector("#edSetlist").value.trim() || "Alabanza & Adoración",
          notes: box.querySelector("#edNotes").value.trim(),
          body: bodyTxt,
        });
        closeModal();
        await syncAllSongData();
        if (!$("songViewer").classList.contains("hidden")) openSongViewer(saved);
        toast("✓ Guardada en tu cuenta");
      });
    });
  }

  $("btnNewSong").addEventListener("click", () => openSongEditorModal(null));

  $("btnImportSong").addEventListener("click", () => {
    openModal(`
      <div class="row-between"><strong>Buscar e Importar (Fuentes Certificadas)</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <div class="hint">Solo fuentes confiables y bien puntuadas: <strong>CifraClub, LaCuerda, Ultimate Guitar y WorshipTogether</strong>.</div>
      <div class="row">
        <input type="text" id="impQuery" placeholder="Nombre de la canción para buscar en sitios certificados...">
        <button class="btn btn-sm" id="impWebBtn">Buscar</button>
      </div>
      <div class="eyebrow" style="margin-top:4px;">O PEGÁ LA URL CERTIFICADA DIRECTA</div>
      <div class="row">
        <input type="url" id="impUrl" placeholder="https://www.cifraclub.com/... o acordes.lacuerda.net/...">
        <button class="btn btn-primary btn-sm" id="impFetchBtn">Importar</button>
      </div>
      <div class="hint" id="impStatus"></div>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#impWebBtn").addEventListener("click", () => {
        const q = box.querySelector("#impQuery").value.trim();
        if (!q) return toast("Escribí el nombre de la canción", true);
        const url = `https://www.google.com/search?q=${encodeURIComponent(q + " acordes site:cifraclub.com OR site:lacuerda.net OR site:worshiptogether.com")}`;
        window.open(url, "_blank");
      });
      box.querySelector("#impFetchBtn").addEventListener("click", async () => {
        const u = box.querySelector("#impUrl").value.trim();
        const stEl = box.querySelector("#impStatus");
        if (!u) return toast("Pegá una URL primero", true);
        stEl.textContent = "Verificando dominio certificado y analizando alineación...";
        try {
          const resp = await fetch("/api/import-url", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: u, onlyCertified: true }),
          });
          const d = await resp.json();
          if (!resp.ok || d.error) throw new Error(d.error || `HTTP ${resp.status}`);
          closeModal();
          openSongEditorModal({
            id: "my_" + Date.now(),
            title: d.title || "Canción importada",
            artist: d.artist || "",
            key: d.key || SE.detectKeyFromText(d.body) || "G",
            bpm: 80, setlist: "Importadas",
            notes: `Fuente certificada: ${d.domain} · Calidad ${d.qualityScore}/100${d.rating ? ` · ★ ${d.rating}` : ""}`,
            body: d.body,
          });
        } catch (e) {
          stEl.textContent = e.message;
        }
      });
    });
  });

  /* ==================== GROUPS (WORSHIP BANDS + INVITES + TAGGED LIVE NOTES) ==================== */
  async function refreshGroups() {
    const { groups, invites } = await CL.listMyGroupsAndInvites();
    S.groups = groups;
    S.groupInvites = invites;

    const badge = $("dockGroupsBadge");
    badge.textContent = String(invites.length);
    badge.classList.toggle("hidden", !invites.length);

    const invCard = $("groupInvitesCard");
    invCard.classList.toggle("hidden", !invites.length);
    $("groupInvitesList").innerHTML = invites.map((inv) => `
      <div class="user-row">
        <div>
          <strong>${esc(inv.groupName)}</strong>
          <div class="hint">Te invitó @${esc(inv.fromUsername)} · Código ${esc(inv.inviteCode)}</div>
        </div>
        <div class="row">
          <button class="btn btn-ok btn-sm" data-giacc="${esc(inv.id)}">Aceptar</button>
          <button class="btn btn-sm" data-girej="${esc(inv.id)}">✕</button>
        </div>
      </div>
    `).join("");
    $("groupInvitesList").querySelectorAll("[data-giacc]").forEach((b) => b.addEventListener("click", async () => {
      await CL.respondGroupInvite(b.dataset.giacc, true);
      await refreshGroups();
      toast("✓ Te uniste al grupo");
    }));
    $("groupInvitesList").querySelectorAll("[data-girej]").forEach((b) => b.addEventListener("click", async () => {
      await CL.respondGroupInvite(b.dataset.girej, false);
      await refreshGroups();
    }));

    const listEl = $("groupsList");
    listEl.classList.toggle("hidden", !!S.activeGroupId);
    $("groupDetailCard").classList.toggle("hidden", !S.activeGroupId);

    if (!groups.length) {
      listEl.innerHTML = `<div class="card hint" style="text-align:center;padding:24px;">Todavía no estás en ningún grupo de alabanza. Creá uno o unite con el código de tu banda.</div>`;
    } else {
      listEl.innerHTML = groups.map((g) => `
        <div class="card" style="cursor:pointer;" data-open-grp="${esc(g.id)}">
          <div class="row-between">
            <div>
              <div style="font-size:15px;font-weight:900;">${esc(g.name)}</div>
              <div class="hint">${esc(g.description || "Grupo de alabanza")}</div>
            </div>
            <span class="ls-badge cyan">${esc(g.inviteCode)}</span>
          </div>
          <div class="hint">${(g.members || []).length} integrantes · ${(g.songs || []).length} canciones · ${(g.notes || []).length} notas</div>
        </div>
      `).join("");
      listEl.querySelectorAll("[data-open-grp]").forEach((el) => el.addEventListener("click", () => {
        S.activeGroupId = el.dataset.openGrp;
        renderGroupDetail();
      }));
    }
    if (S.activeGroupId) renderGroupDetail();
  }

  function renderGroupDetail() {
    const g = S.groups.find((x) => x.id === S.activeGroupId);
    if (!g) { S.activeGroupId = null; refreshGroups(); return; }
    $("groupsList").classList.add("hidden");
    $("groupDetailCard").classList.remove("hidden");
    $("gdName").textContent = g.name;
    $("gdMeta").textContent = `Código de invitación: ${g.inviteCode} · ${(g.members || []).length} músicos`;

    $("gdSongsList").innerHTML = (g.songs || []).length ? g.songs.map((gs) => `
      <div class="song-row" data-gsid="${esc(gs.id)}">
        <div>
          <div class="song-row-title">${esc(gs.title)}</div>
          <div class="song-row-sub"><span>${esc(gs.artist || "")}</span> · <span>Por @${esc(gs.addedBy || "")}</span>${gs.note ? ` · <span style="color:var(--accent);">${esc(gs.note)}</span>` : ""}</div>
        </div>
        <span class="key-pill">${esc(gs.key || "G")}</span>
      </div>
    `).join("") : `<div class="hint">Todavía no hay canciones en este grupo. Tocá <strong>＋ Sumar canción</strong>.</div>`;
    $("gdSongsList").querySelectorAll("[data-gsid]").forEach((el) => el.addEventListener("click", () => {
      const gs = g.songs.find((x) => x.id === el.dataset.gsid);
      if (gs) openSongViewer({ ...gs, notes: gs.note || "", source: "group" });
    }));

    $("gdNotesList").innerHTML = (g.notes || []).length ? g.notes.map((n) => {
      const raw = String(n.text || "");
      const m = raw.match(/^\[([^\]]{2,20})\]\s*(.*)$/);
      const tag = m ? m[1] : "";
      const body = m ? m[2] : raw;
      return `
        <div class="note-card">
          <div class="row-between">
            <div class="row" style="gap:6px;">
              ${tag ? `<span class="ls-badge">${esc(tag)}</span>` : ""}
              <strong style="font-size:12.5px;">${esc(n.authorName || n.author)} <span class="hint">@${esc(n.author)}</span></strong>
            </div>
            <span class="hint" style="font-size:10.5px;">${new Date(n.createdAt || Date.now()).toLocaleDateString("es-AR")}</span>
          </div>
          <div>${esc(body)}</div>
        </div>
      `;
    }).join("") : `<div class="hint">Todavía no hay notas en este grupo.</div>`;

    const mems = Object.entries(g.memberInfo || {});
    $("gdMembersList").innerHTML = mems.map(([, m]) => `
      <div class="user-row">
        <div class="row">
          <div class="avatar">${esc((m.displayName || "M")[0].toUpperCase())}</div>
          <div>
            <strong>${esc(m.displayName || m.username)}</strong>
            <div class="hint">@${esc(m.username)} · ${esc(m.instrument || "Músico")}</div>
          </div>
        </div>
      </div>
    `).join("");
  }

  $("gdBtnClose").addEventListener("click", () => { S.activeGroupId = null; refreshGroups(); });
  document.querySelectorAll("#gdSubTabs .subtab").forEach((b) => b.addEventListener("click", () => {
    const sub = b.dataset.gdsub;
    document.querySelectorAll("#gdSubTabs .subtab").forEach((x) => x.classList.toggle("active", x === b));
    ["songs", "notes", "members"].forEach((k) => $(`gdPane-${k}`).classList.toggle("hidden", k !== sub));
  }));

  $("gdBtnSendNote").addEventListener("click", async () => {
    const txt = $("gdNoteInput").value.trim();
    const tag = $("gdNoteTagSel").value || "Aviso";
    if (!txt || !S.activeGroupId) return;
    await CL.postGroupNote(S.activeGroupId, `[${tag}] ${txt}`);
    $("gdNoteInput").value = "";
    await refreshGroups();
    toast("Nota enviada al grupo");
  });

  $("gdBtnAddSong").addEventListener("click", () => {
    if (!S.activeGroupId) return;
    openModal(`
      <div class="row-between"><strong>Sumar canción al grupo</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <input type="text" id="gPickNote" placeholder="Nota opcional para la banda (ej: entramos en Sol, puente x2)">
      <input type="search" id="gPickQ" placeholder="Buscar en tu repertorio...">
      <div id="gPickList" style="max-height:46dvh;overflow-y:auto;display:flex;flex-direction:column;gap:6px;"></div>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      const renderPick = () => {
        const q = (box.querySelector("#gPickQ").value || "").trim().toLowerCase();
        const items = S.mergedSongs.filter((s) => !q || `${s.title} ${s.artist}`.toLowerCase().includes(q)).slice(0, 45);
        const list = box.querySelector("#gPickList");
        list.innerHTML = items.map((s) => `<div class="user-row" style="cursor:pointer;" data-sid="${esc(s.id)}"><div><strong>${esc(s.title)}</strong><div class="hint">${esc(s.artist)}</div></div><span class="key-pill">${esc(s.key || "G")}</span></div>`).join("");
        list.querySelectorAll("[data-sid]").forEach((el) => el.addEventListener("click", async () => {
          const song = S.mergedSongs.find((x) => x.id === el.dataset.sid);
          if (!song) return;
          const note = box.querySelector("#gPickNote").value.trim();
          await CL.addSongToGroup(S.activeGroupId, song, note);
          closeModal();
          await refreshGroups();
          toast("✓ Sumada al grupo");
        }));
      };
      box.querySelector("#gPickQ").addEventListener("input", renderPick);
      renderPick();
    });
  });

  $("gdBtnInvite").addEventListener("click", async () => {
    const g = S.groups.find((x) => x.id === S.activeGroupId);
    if (!g) return;
    const users = await CL.searchUsers("");
    openModal(`
      <div class="row-between"><strong>Invitar músico a "${esc(g.name)}"</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <div class="hint">También pueden entrar con el código <strong>${esc(g.inviteCode)}</strong>.</div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        ${users.map((u) => `
          <div class="user-row">
            <div><strong>${esc(u.displayName)}</strong><div class="hint">@${esc(u.username)} · ${esc(u.instrument || "")}</div></div>
            <button class="btn btn-primary btn-sm" data-invu="${esc(u.uid)}">Invitar</button>
          </div>
        `).join("") || '<div class="hint">No hay usuarios para invitar todavía.</div>'}
      </div>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelectorAll("[data-invu]").forEach((b) => b.addEventListener("click", async () => {
        const u = users.find((x) => x.uid === b.dataset.invu);
        if (!u) return;
        await CL.inviteUserToGroup(g, u);
        closeModal();
        await refreshGroups();
        toast(`✓ Invitación enviada a @${u.username}`);
      }));
    });
  });

  $("btnCreateGroup").addEventListener("click", () => {
    openModal(`
      <div class="row-between"><strong>Crear Grupo de Alabanza</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <input type="text" id="cgName" placeholder="Nombre (ej: Alabanza Domingo, Jóvenes)">
      <input type="text" id="cgDesc" placeholder="Descripción breve (opcional)">
      <button class="btn btn-primary" id="cgGo">Crear grupo</button>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#cgGo").addEventListener("click", async () => {
        try {
          const g = await CL.createGroup(box.querySelector("#cgName").value, box.querySelector("#cgDesc").value);
          closeModal();
          S.activeGroupId = g.id;
          await refreshGroups();
          toast(`✓ Grupo creado · Código ${g.inviteCode}`);
        } catch (e) { toast(e.message, true); }
      });
    });
  });

  $("btnJoinGroupCode").addEventListener("click", () => {
    openModal(`
      <div class="row-between"><strong>Unirme a un Grupo por Código</strong><button class="btn btn-sm" id="mCl">✕</button></div>
      <input type="text" id="jgCode" placeholder="Pegá el código (ej: STAGE-2026)">
      <button class="btn btn-primary" id="jgGo">Unirme ahora</button>
    `, (box) => {
      box.querySelector("#mCl").addEventListener("click", closeModal);
      box.querySelector("#jgGo").addEventListener("click", async () => {
        try {
          const g = await CL.joinGroupByCode(box.querySelector("#jgCode").value);
          closeModal();
          S.activeGroupId = g.id;
          await refreshGroups();
          toast(`✓ Te uniste a ${g.name}`);
        } catch (e) { toast(e.message, true); }
      });
    });
  });

  /* ==================== SOCIAL: USER DIRECTORY, FRIENDS, INBOX, MASTER CATALOG MOD ==================== */
  document.querySelectorAll("#socialSubTabs .subtab").forEach((b) => b.addEventListener("click", () => {
    const sub = b.dataset.ssub;
    document.querySelectorAll("#socialSubTabs .subtab").forEach((x) => x.classList.toggle("active", x === b));
    ["directory", "friends", "inbox", "mod"].forEach((k) => $(`soc-${k}`).classList.toggle("hidden", k !== sub));
  }));

  async function runUserSearch() {
    const q = $("userSearchInput").value;
    const users = await CL.searchUsers(q);
    const friendUids = new Set(S.friends.map((f) => f.uid));
    const outUids = new Set(S.outgoingReqs.map((r) => r.toUid));
    $("userSearchResults").innerHTML = users.length ? users.map((u) => {
      const isFr = friendUids.has(u.uid);
      const isSent = outUids.has(u.uid);
      return `
        <div class="user-row">
          <div class="row">
            <div class="avatar">${esc((u.displayName || "M")[0].toUpperCase())}</div>
            <div>
              <strong>${esc(u.displayName)}</strong>
              <div class="hint">@${esc(u.username)} · ${esc(u.instrument || "Músico")}</div>
            </div>
          </div>
          ${isFr
            ? `<span class="ls-badge ok">✓ Amigo</span>`
            : (isSent
                ? `<span class="ls-badge">Enviada</span>`
                : `<button class="btn btn-primary btn-sm" data-addfr="${esc(u.uid)}">＋ Solicitud</button>`)}
        </div>
      `;
    }).join("") : `<div class="hint">No se encontraron músicos con "${esc(q)}".</div>`;
    $("userSearchResults").querySelectorAll("[data-addfr]").forEach((b) => b.addEventListener("click", async () => {
      const u = users.find((x) => x.uid === b.dataset.addfr);
      if (!u) return;
      await CL.sendFriendRequest(u);
      await refreshSocial();
      toast(`✓ Solicitud enviada a @${u.username}`);
    }));
  }

  $("btnSearchUsers").addEventListener("click", runUserSearch);
  $("userSearchInput").addEventListener("keydown", (e) => { if (e.key === "Enter") runUserSearch(); });

  async function refreshSocial() {
    const [{ incoming, outgoing, friends }, shares, subs] = await Promise.all([
      CL.listFriendRequestsAndFriends(),
      CL.listDirectShares(),
      CL.listCatalogSubmissions(),
    ]);
    S.incomingReqs = incoming; S.outgoingReqs = outgoing; S.friends = friends;
    S.directShares = shares; S.submissions = subs;

    const totalNotif = incoming.length + shares.length;
    const dBadge = $("dockSocialBadge");
    dBadge.textContent = String(totalNotif);
    dBadge.classList.toggle("hidden", !totalNotif);
    $("socReqCount").textContent = incoming.length ? `(${incoming.length})` : "";
    $("socInboxCount").textContent = shares.length ? `(${shares.length})` : "";
    $("socModCount").textContent = subs.length ? `(${subs.length})` : "";

    await runUserSearch();

    $("incomingFriendReqs").innerHTML = incoming.length ? incoming.map((r) => `
      <div class="user-row">
        <div><strong>${esc(r.fromName)}</strong><div class="hint">@${esc(r.fromUsername)} quiere agregarte</div></div>
        <div class="row">
          <button class="btn btn-ok btn-sm" data-fracc="${esc(r.id)}">Aceptar</button>
          <button class="btn btn-sm" data-frrej="${esc(r.id)}">✕</button>
        </div>
      </div>
    `).join("") : `<div class="hint">No tenés solicitudes pendientes.</div>`;
    $("incomingFriendReqs").querySelectorAll("[data-fracc]").forEach((b) => b.addEventListener("click", async () => {
      await CL.respondFriendRequest(b.dataset.fracc, true);
      await refreshSocial();
      toast("✓ Amigo agregado");
    }));
    $("incomingFriendReqs").querySelectorAll("[data-frrej]").forEach((b) => b.addEventListener("click", async () => {
      await CL.respondFriendRequest(b.dataset.frrej, false);
      await refreshSocial();
    }));

    $("myFriendsList").innerHTML = friends.length ? friends.map((f) => `
      <div class="user-row">
        <div class="row">
          <div class="avatar">${esc((f.displayName || "A")[0].toUpperCase())}</div>
          <div><strong>${esc(f.displayName)}</strong><div class="hint">@${esc(f.username)}</div></div>
        </div>
        <span class="ls-badge ok">Amigo</span>
      </div>
    `).join("") : `<div class="hint">Buscá compañeros arriba para agendarlos como amigos.</div>`;

    $("directSharesList").innerHTML = shares.length ? shares.map((sh) => `
      <div class="card" style="background:var(--s2);">
        <div class="row-between">
          <div>
            <strong>${esc(sh.song?.title || "Canción")}</strong>
            <div class="hint">De @${esc(sh.fromUsername)} · Key ${esc(sh.song?.key || "G")}</div>
          </div>
          <div class="row">
            <button class="btn btn-primary btn-sm" data-dsave="${esc(sh.id)}">Guardar</button>
            <button class="btn btn-sm" data-dview="${esc(sh.id)}">Ver</button>
            <button class="btn btn-sm" data-ddel="${esc(sh.id)}">✕</button>
          </div>
        </div>
        ${sh.note ? `<div class="hint" style="color:var(--accent);">"${esc(sh.note)}"</div>` : ""}
      </div>
    `).join("") : `<div class="hint">Todavía no recibiste canciones de amigos.</div>`;
    $("directSharesList").querySelectorAll("[data-dview]").forEach((b) => b.addEventListener("click", () => {
      const sh = shares.find((x) => x.id === b.dataset.dview);
      if (sh?.song) openSongViewer({ ...sh.song, notes: sh.note || "", source: "personal" });
    }));
    $("directSharesList").querySelectorAll("[data-dsave]").forEach((b) => b.addEventListener("click", async () => {
      const sh = shares.find((x) => x.id === b.dataset.dsave);
      if (!sh?.song) return;
      await CL.savePersonalSong({ ...sh.song, id: "my_" + Date.now(), notes: sh.note || sh.song.notes || "" });
      await CL.dismissDirectShare(sh.id);
      await syncAllSongData();
      await refreshSocial();
      toast("✓ Guardada en tu repertorio personal");
    }));
    $("directSharesList").querySelectorAll("[data-ddel]").forEach((b) => b.addEventListener("click", async () => {
      await CL.dismissDirectShare(b.dataset.ddel);
      await refreshSocial();
    }));

    const isAdmin = CL.getUser()?.role === "admin";
    $("catalogSubsList").innerHTML = subs.length ? subs.map((sb) => `
      <div class="card" style="background:var(--s2);">
        <div class="row-between">
          <div>
            <strong>${esc(sb.song?.title)}</strong>
            <div class="hint">Propuesta por @${esc(sb.fromUsername)} · ${esc(sb.song?.artist || "")} · Key ${esc(sb.song?.key || "G")}</div>
          </div>
          <div class="row">
            <button class="btn btn-sm" data-subview="${esc(sb.id)}">Ver</button>
            ${isAdmin ? `<button class="btn btn-ok btn-sm" data-subok="${esc(sb.id)}">Aprobar</button><button class="btn btn-danger btn-sm" data-subno="${esc(sb.id)}">✕</button>` : `<span class="ls-badge">En revisión</span>`}
          </div>
        </div>
        ${sb.note ? `<div class="hint">"${esc(sb.note)}"</div>` : ""}
      </div>
    `).join("") : `<div class="hint">No hay propuestas pendientes para el catálogo principal.</div>`;
    $("catalogSubsList").querySelectorAll("[data-subview]").forEach((b) => b.addEventListener("click", () => {
      const sb = subs.find((x) => x.id === b.dataset.subview);
      if (sb?.song) openSongViewer(sb.song);
    }));
    $("catalogSubsList").querySelectorAll("[data-subok]").forEach((b) => b.addEventListener("click", async () => {
      await CL.reviewCatalogSubmission(b.dataset.subok, true);
      await syncAllSongData();
      await refreshSocial();
      toast("✓ Canción aprobada y publicada al catálogo principal");
    }));
    $("catalogSubsList").querySelectorAll("[data-subno]").forEach((b) => b.addEventListener("click", async () => {
      await CL.reviewCatalogSubmission(b.dataset.subno, false);
      await refreshSocial();
      toast("Propuesta descartada");
    }));
  }

  /* ==================== STUDIO: MULTI-INSTRUMENT CHORDS, SCALES, COF, NOTES & RIFFS ==================== */
  let studioInit = false;

  function renderDict() {
    const instBar = $("dictInstBar");
    instBar.innerHTML = SE.MUSIC_INSTRUMENTS.map((ins) =>
      `<button type="button" class="inst-btn ${S.dictInst === ins.id ? "active" : ""}" data-dins="${ins.id}">${esc(INST_SHORT[ins.id] || ins.name)}</button>`
    ).join("");
    instBar.querySelectorAll("[data-dins]").forEach((b) => b.addEventListener("click", () => {
      S.dictInst = b.dataset.dins;
      renderDict();
    }));

    const rWrap = $("dictRootPills");
    rWrap.innerHTML = SE.DICT_ROOTS.map((r) =>
      `<button type="button" class="pill-btn ${S.dictRoot === r ? "active" : ""}" data-dr="${esc(r)}">${esc(r)}</button>`
    ).join("");
    rWrap.querySelectorAll("[data-dr]").forEach((b) => b.addEventListener("click", () => {
      S.dictRoot = b.dataset.dr;
      renderDict();
    }));

    const qWrap = $("dictQualPills");
    qWrap.innerHTML = SE.DICT_QUALITIES.map((q) =>
      `<button type="button" class="pill-btn ${S.dictQual === q.id ? "active" : ""}" data-dq="${esc(q.id)}">${esc(q.label)}</button>`
    ).join("");
    qWrap.querySelectorAll("[data-dq]").forEach((b) => b.addEventListener("click", () => {
      S.dictQual = b.dataset.dq;
      renderDict();
    }));

    const symbol = S.dictRoot + S.dictQual;
    const theory = SE.getChordTheory(symbol);
    $("dictTitleLabel").textContent = theory ? `${symbol} · ${theory.name}` : symbol;
    $("dictTheoryLine").textContent = theory
      ? `Notas: ${(theory.notes || []).join(" · ")} · Fórmula: ${theory.formula || ""}`
      : `Acorde ${symbol}`;
    $("dictInstBadge").textContent = INST_SHORT[S.dictInst] || "Guitarra";

    const vs = SE.getInstrumentChordVoicings(symbol, S.dictInst) || [];
    const isPiano = S.dictInst === "piano";
    const wrap = $("dictVoicingsWrap");
    wrap.style.gridTemplateColumns = isPiano ? "1fr" : "repeat(auto-fit,minmax(148px,1fr))";
    wrap.innerHTML = vs.slice(0, isPiano ? 3 : 6).map((v, i) => `
      <div class="card" style="align-items:center;cursor:pointer;background:var(--s2);" data-dv="${i}">
        <div class="row-between" style="width:100%;">
          <strong>${esc(symbol)}</strong>
          <span class="hint">${esc(v.label || `Posición ${i + 1}`)}</span>
        </div>
        ${SE.renderInstrumentChordSvg(symbol, S.dictInst, i, { width: isPiano ? 360 : 120, height: isPiano ? 116 : 140 })}
        <span class="hint">Tocá para escuchar</span>
      </div>
    `).join("") || `<div class="hint">Sin diagramas para ${esc(symbol)}</div>`;

    wrap.querySelectorAll("[data-dv]").forEach((el) => el.addEventListener("click", () => {
      SE.playInstrumentChord(symbol, S.dictInst, Number(el.dataset.dv));
    }));
    bindInteractiveMidiNotes(wrap, S.dictInst);
  }

  function renderScale() {
    const instBar = $("scaleInstBar");
    instBar.innerHTML = SE.MUSIC_INSTRUMENTS.map((ins) =>
      `<button type="button" class="inst-btn ${S.scaleInst === ins.id ? "active" : ""}" data-sins="${ins.id}">${esc(INST_SHORT[ins.id] || ins.name)}</button>`
    ).join("");
    instBar.querySelectorAll("[data-sins]").forEach((b) => b.addEventListener("click", () => {
      S.scaleInst = b.dataset.sins;
      renderScale();
    }));

    const rWrap = $("scaleRootPills");
    rWrap.innerHTML = SE.SHARPS.map((r) =>
      `<button type="button" class="pill-btn ${S.scaleRoot === r ? "active" : ""}" data-sr="${esc(r)}">${esc(r)}</button>`
    ).join("");
    rWrap.querySelectorAll("[data-sr]").forEach((b) => b.addEventListener("click", () => {
      S.scaleRoot = b.dataset.sr;
      renderScale();
    }));

    const isPiano = S.scaleInst === "piano";
    $("scaleBoxWrap").classList.toggle("hidden", isPiano);
    if (!isPiano) {
      const boxes = [
        { id: 0, label: "Todo (0–12)" },
        { id: 1, label: "Caja 1" },
        { id: 2, label: "Caja 2" },
        { id: 3, label: "Caja 3" },
        { id: 4, label: "Caja 4" },
        { id: 5, label: "Caja 5" },
      ];
      $("scaleBoxPills").innerHTML = boxes.map((bx) =>
        `<button type="button" class="pill-btn ${S.scaleBox === bx.id ? "active" : ""}" data-sbx="${bx.id}">${bx.label}</button>`
      ).join("");
      $("scaleBoxPills").querySelectorAll("[data-sbx]").forEach((b) => b.addEventListener("click", () => {
        S.scaleBox = Number(b.dataset.sbx) || 0;
        renderScale();
      }));
    }

    const def = SE.getScaleDef(S.scaleId);
    const rootPc = SE.SHARPS.indexOf(S.scaleRoot);
    const notes = def.ints.map((iv) => SE.SHARPS[((rootPc >= 0 ? rootPc : 0) + iv) % 12]);
    $("scaleTitleLine").textContent = `${S.scaleRoot} · ${def.name} (${INST_SHORT[S.scaleInst] || "Guitarra"})`;
    $("scaleFormulaBadge").textContent = def.labels.join(" · ");
    $("scaleNotesLine").textContent = `Notas: ${notes.join(" · ")}`;
    $("scaleTipLine").textContent = def.tip || "";
    $("btnScaleModeLabels").textContent = S.scaleIntervals ? "Mostrando: Grados" : "Mostrando: Notas";

    const fWrap = $("scaleFretWrap");
    fWrap.innerHTML = SE.renderInstrumentScaleSvg(S.scaleRoot, def.id, S.scaleInst, {
      boxIdx: S.scaleBox,
      showIntervals: S.scaleIntervals,
    });
    bindInteractiveMidiNotes(fWrap, S.scaleInst);
  }

  function renderCof() {
    $("cofWheelWrap").innerHTML = SE.renderCircleOfFifthsSvg(S.cofIdx, S.cofMinor);
    $("cofWheelWrap").querySelectorAll(".cof-seg").forEach((seg) => seg.addEventListener("click", () => {
      S.cofIdx = Number(seg.dataset.cofIdx) || 0;
      S.cofMinor = seg.dataset.cofMin === "1";
      renderCof();
    }));

    const info = SE.getKeyDegrees(S.cofIdx, S.cofMinor);
    $("cofKeyInfo").textContent = `${info.keyTitle} · Relativa ${info.relativeTitle} · Armadura: ${info.item.sig} (${info.item.acc})`;

    const degHtml = (info.degrees || []).map((d) =>
      `<button type="button" class="btn btn-sm" data-cofc="${esc(d.chord)}"><strong>${esc(d.roman)}</strong> · ${esc(d.chord)}</button>`
    ).join("");
    const progHtml = (info.progressions || []).length ? `
      <div style="width:100%;margin-top:8px;display:flex;flex-direction:column;gap:6px;">
        <div class="eyebrow" style="text-align:center;">PROGRESIONES DE ALABANZA EN ${esc(info.keyTitle)}</div>
        ${info.progressions.map((p, idx) => `
          <div class="user-row">
            <div>
              <strong style="font-size:12.5px;">${esc(p.name)}</strong> <span class="hint">(${esc(p.numerals)})</span>
              <div class="hint" style="color:var(--accent);font-family:var(--mono);font-weight:800;">${esc(p.chords.join(" → "))}</div>
            </div>
            <button type="button" class="btn btn-primary btn-sm" data-cofp="${idx}">▶ Oír</button>
          </div>
        `).join("")}
      </div>
    ` : "";

    $("cofDegreesWrap").innerHTML = degHtml + progHtml;
    $("cofDegreesWrap").querySelectorAll("[data-cofc]").forEach((b) => b.addEventListener("click", () => showChordQuickModal(b.dataset.cofc, S.dictInst)));
    $("cofDegreesWrap").querySelectorAll("[data-cofp]").forEach((b) => b.addEventListener("click", () => {
      const p = info.progressions[Number(b.dataset.cofp)];
      if (p) SE.playChordProgression(p.chords);
    }));
  }

  function renderMyNotes() {
    const listEl = $("myNotesList");
    if (!S.myNotes.length) {
      listEl.innerHTML = `<div class="hint">Guardá ideas rápidas de arreglos, tonalidades, cortes o notas para el domingo.</div>`;
      return;
    }
    listEl.innerHTML = S.myNotes.map((n) => `
      <div class="note-card">
        <div class="row-between">
          <div class="row" style="gap:6px;">
            <span class="ls-badge">${esc(n.tag || "Nota")}</span>
            <strong style="font-size:13px;">${esc(n.title || "Sin título")}</strong>
          </div>
          <div class="row" style="gap:6px;">
            <span class="hint" style="font-size:10.5px;">${new Date(n.createdAt || Date.now()).toLocaleDateString("es-AR")}</span>
            <button type="button" class="btn btn-sm" data-delnote="${esc(n.id)}" style="padding:3px 7px;min-height:26px;">✕</button>
          </div>
        </div>
        ${n.text ? `<div style="font-size:13px;">${esc(n.text)}</div>` : ""}
      </div>
    `).join("");
    listEl.querySelectorAll("[data-delnote]").forEach((b) => b.addEventListener("click", async () => {
      const ok = await confirmModal("Borrar nota", "¿Querés eliminar esta nota de ensayo?", "Borrar", true);
      if (!ok) return;
      S.myNotes = S.myNotes.filter((x) => String(x.id) !== String(b.dataset.delnote));
      try { localStorage.setItem(LS_MY_NOTES_KEY, JSON.stringify(S.myNotes)); } catch (_) {}
      renderMyNotes();
    }));
  }

  function renderRiffs() {
    $("riffsList").innerHTML = S.riffs.length ? S.riffs.map((r) => `
      <div class="card" style="background:var(--s2);">
        <div class="row-between">
          <strong>${esc(r.name)}</strong>
          <button type="button" class="btn btn-sm" data-delriff="${r.id}">✕</button>
        </div>
        <audio controls src="${r.url}" style="width:100%;height:34px;"></audio>
      </div>
    `).join("") : `<div class="hint">Grabá ideas rápidas de riffs, intros o melodías de voz.</div>`;
    $("riffsList").querySelectorAll("[data-delriff]").forEach((b) => b.addEventListener("click", () => {
      const id = Number(b.dataset.delriff);
      const hit = S.riffs.find((x) => x.id === id);
      if (hit?.url) { try { URL.revokeObjectURL(hit.url); } catch (_) {} }
      S.riffs = S.riffs.filter((x) => x.id !== id);
      renderRiffs();
    }));
  }

  function initStudioIfNeeded() {
    if (studioInit) return;
    studioInit = true;

    document.querySelectorAll("#studioSubTabs .subtab").forEach((b) => b.addEventListener("click", () => {
      const sub = b.dataset.tsub;
      document.querySelectorAll("#studioSubTabs .subtab").forEach((x) => x.classList.toggle("active", x === b));
      ["chords", "scales", "cof", "notes"].forEach((k) => $(`st-${k}`).classList.toggle("hidden", k !== sub));
    }));

    $("btnPlayDictChord").addEventListener("click", () => SE.playInstrumentChord(S.dictRoot + S.dictQual, S.dictInst, 0));
    renderDict();

    const stSel = $("scaleTypeSel");
    stSel.innerHTML = SE.SCALE_DEFS.map((sc) => `<option value="${sc.id}">${esc(sc.name)}</option>`).join("");
    stSel.value = S.scaleId;
    upgradeSelect(stSel);
    stSel.addEventListener("change", () => { S.scaleId = stSel.value; renderScale(); });
    $("btnScaleModeLabels").addEventListener("click", () => { S.scaleIntervals = !S.scaleIntervals; renderScale(); });
    $("btnPlayScale").addEventListener("click", () => SE.playInstrumentScale(S.scaleRoot, S.scaleId, S.scaleInst));
    renderScale();

    renderCof();

    $("btnAddMyNote").addEventListener("click", () => {
      const title = $("myNoteTitle").value.trim();
      const text = $("myNoteText").value.trim();
      const tag = $("myNoteTagSel").value || "Ensayo";
      if (!title && !text) return toast("Escribí un título o detalle para guardar la nota", true);
      S.myNotes.unshift({ id: Date.now(), tag, title: title || tag, text, createdAt: Date.now() });
      try { localStorage.setItem(LS_MY_NOTES_KEY, JSON.stringify(S.myNotes)); } catch (_) {}
      $("myNoteTitle").value = "";
      $("myNoteText").value = "";
      renderMyNotes();
      toast("✓ Nota guardada");
    });
    renderMyNotes();

    $("btnRecRiff").addEventListener("click", async () => {
      if (S.recMedia && S.recMedia.state === "recording") {
        S.recMedia.stop();
        $("btnRecRiff").textContent = "● Grabar";
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        S.recChunks = [];
        S.recMedia = new MediaRecorder(stream);
        S.recMedia.ondataavailable = (e) => { if (e.data.size) S.recChunks.push(e.data); };
        S.recMedia.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(S.recChunks, { type: "audio/webm" });
          const url = URL.createObjectURL(blob);
          const name = ($("riffNameInput").value || "").trim() || `Idea ${new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" })}`;
          S.riffs.unshift({ id: Date.now(), name, url });
          $("riffNameInput").value = "";
          renderRiffs();
          toast("✓ Riff grabado");
        };
        S.recMedia.start();
        $("btnRecRiff").textContent = "⏹ Detener";
      } catch (e) { toast("No se pudo abrir el micrófono: " + e.message, true); }
    });
    renderRiffs();
  }

  /* ==================== PRECISION CHROMATIC + STROBE TUNER (12 INSTRUMENTS / 57 TUNINGS) ==================== */
  function initTunerUi() {
    const iSel = $("tunerInstSel"), mSel = $("tunerModeSel");
    iSel.innerHTML = SE.TUNER_INSTRUMENTS.map((ins) => `<option value="${ins.id}">${esc(ins.name)}</option>`).join("");
    upgradeSelect(iSel);
    upgradeSelect(mSel);

    const renderTunerStrings = () => {
      const m = SE.getTunerMode(mSel.value);
      const midis = Array.isArray(m?.notes) ? m.notes : [];
      $("tunerStringsRow").innerHTML = midis.length ? midis.map((midi) => {
        const hz = SE.midiToFreq(midi);
        const nl = SE.midiToNoteLabel(midi);
        const lbl = (nl && typeof nl === "object") ? (nl.full || nl.name) : String(nl || midi);
        return `<button type="button" class="btn btn-sm" data-hz="${hz.toFixed(2)}">${esc(lbl)}</button>`;
      }).join("") : `<span class="hint">Modo cromático libre (detecta cualquier nota de 26 Hz a 1900 Hz)</span>`;
      $("tunerStringsRow").querySelectorAll("[data-hz]").forEach((b) => {
        b.addEventListener("click", () => SE.playReferenceTone(Number(b.dataset.hz)));
      });
    };

    const fillModes = () => {
      const modes = SE.TUNER_MODES.filter((m) => m.instrumentId === iSel.value);
      mSel.innerHTML = modes.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
      syncThemedSelect(mSel);
      renderTunerStrings();
    };

    iSel.addEventListener("change", fillModes);
    mSel.addEventListener("change", renderTunerStrings);
    fillModes();
    $("tunerLeds").innerHTML = Array.from({ length: 15 }, (_, i) => `<div class="tuner-led" data-li="${i}"></div>`).join("");
  }
  initTunerUi();

  function updateTunerDisplay(freq) {
    if (!freq || freq < 25 || freq > 1900) {
      $("tunerNote").textContent = "—";
      $("tunerNote").style.color = "var(--fg)";
      $("tunerFreq").textContent = S.tunerRunning ? "Escuchando..." : "0.0 cents · — Hz";
      $("tunerLeds").querySelectorAll(".tuner-led").forEach((l) => { l.className = "tuner-led"; });
      return;
    }
    const info = SE.freqToPitchInfo(freq);
    $("tunerNote").textContent = info.note + info.octave;
    $("tunerNote").style.color = Math.abs(info.cents) <= 5 ? "var(--green)" : "var(--fg)";
    $("tunerFreq").textContent = `${info.cents >= 0 ? "+" : ""}${info.cents.toFixed(1)} cents · ${freq.toFixed(1)} Hz`;
    const activeIdx = Math.max(0, Math.min(14, Math.round(7 + (info.cents / 50) * 7)));
    $("tunerLeds").querySelectorAll(".tuner-led").forEach((l, i) => {
      l.className = "tuner-led";
      if (i === activeIdx) l.classList.add(Math.abs(info.cents) <= 5 ? "on-ok" : (info.cents < 0 ? "on-low" : "on-hi"));
    });
    if (S.tunerStrobe) {
      S.strobePhase = (S.strobePhase + info.cents * 0.45) % 36;
      $("tunerStrobeBar").style.backgroundPosition = `${S.strobePhase.toFixed(1)}px 0`;
    }
  }
  window.__onNativeTunerPitch = (freq) => { if (S.tunerRunning) updateTunerDisplay(Number(freq)); };

  async function stopTuner() {
    S.tunerRunning = false;
    cancelAnimationFrame(S.tunerRaf);
    if (HAS_ANDROID && typeof window.LiveStageAndroid.stopNativeTuner === "function") {
      try { window.LiveStageAndroid.stopNativeTuner(); } catch (_) {}
    }
    if (S.tunerStream) { S.tunerStream.getTracks().forEach((t) => t.stop()); S.tunerStream = null; }
    if (S.tunerCtx) { try { S.tunerCtx.close(); } catch (_) {} S.tunerCtx = null; }
    $("tunerToggleBtn").textContent = "🎙 Activar micrófono";
    updateTunerDisplay(0);
  }

  $("tunerToggleBtn").addEventListener("click", async () => {
    if (S.tunerRunning) return stopTuner();
    S.tunerRunning = true;
    $("tunerToggleBtn").textContent = "⏹ Detener afinador";
    if (HAS_ANDROID && typeof window.LiveStageAndroid.startNativeTuner === "function") {
      window.LiveStageAndroid.startNativeTuner();
      return;
    }
    try {
      S.tunerStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      S.tunerCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = S.tunerCtx.createMediaStreamSource(S.tunerStream);
      const analyser = S.tunerCtx.createAnalyser();
      analyser.fftSize = 4096;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const loop = () => {
        if (!S.tunerRunning) return;
        analyser.getFloatTimeDomainData(buf);
        const res = SE.detectPitchYin(buf, S.tunerCtx.sampleRate);
        const f = res && typeof res === "object" ? (res.clarity > 0.78 ? res.freq : 0) : Number(res || 0);
        updateTunerDisplay(f);
        S.tunerRaf = requestAnimationFrame(loop);
      };
      loop();
    } catch (_) { stopTuner(); toast("Permiso de micrófono requerido", true); }
  });

  $("tunerStrobeToggle").addEventListener("click", () => {
    S.tunerStrobe = !S.tunerStrobe;
    $("tunerStrobeBar").classList.toggle("hidden", !S.tunerStrobe);
    $("tunerStrobeToggle").classList.toggle("btn-primary", S.tunerStrobe);
  });
  $("btnOpenTuner").addEventListener("click", () => $("tunerOverlay").classList.remove("hidden"));
  $("tunerClose").addEventListener("click", () => { stopTuner(); $("tunerOverlay").classList.add("hidden"); });

  /* ==================== PROFILE, GOOGLE SIGN-IN, FIREBASE & CLOUD OTA ==================== */
  function renderProfile() {
    const u = CL.getUser();
    const isFb = CL.isFirebaseActive();
    $("lsCloudBadge").textContent = isFb ? "Google Cloud" : "Local";
    $("lsCloudBadge").className = `ls-badge ${isFb ? "ok" : ""}`;
    $("lsSubUser").textContent = `@${u.username}`;
    $("profAvatar").textContent = (u.displayName || "G")[0].toUpperCase();
    $("profNameTitle").textContent = u.displayName || "Músico";
    $("profHandleSub").textContent = `@${u.username} · ${isFb ? (u.email || "Conectado con Google") : "Modo Local / Offline"}`;
    $("profRoleBadge").textContent = u.role === "admin" ? "Admin Catálogo" : "Integrante";
    $("profDisplayName").value = u.displayName || "";
    $("profUsername").value = u.username || "";
    $("profInstrument").value = u.instrument || "Guitarra Eléctrica";
    syncThemedSelect($("profInstrument"));
    $("btnGoogleSignOut").classList.toggle("hidden", !isFb);
  }

  $("btnSaveProfile").addEventListener("click", async () => {
    try {
      await CL.updateMyProfile({
        displayName: $("profDisplayName").value,
        username: $("profUsername").value,
        instrument: $("profInstrument").value,
      });
      renderProfile();
      toast("✓ Perfil guardado");
    } catch (e) { toast(e.message, true); }
  });

  $("btnGoogleSignIn").addEventListener("click", async () => {
    try { await CL.signInWithGoogle(); } catch (e) { toast(e.message, true); }
  });
  $("btnGoogleSignOut").addEventListener("click", async () => {
    await CL.signOutGoogle();
    toast("Sesión de Google cerrada");
  });

  $("btnSaveFbCfg").addEventListener("click", async () => {
    try {
      const obj = JSON.parse($("fbConfigInput").value.trim());
      const ok = await CL.saveFirebaseConfig(obj);
      toast(ok ? "✓ Firebase conectado · Ahora tocá Iniciar sesión con Google" : "Error conectando Firebase", !ok);
    } catch (e) { toast("JSON inválido: " + e.message, true); }
  });
  $("btnClearFbCfg").addEventListener("click", () => {
    CL.clearFirebaseConfig();
    $("fbConfigInput").value = "";
    toast("Volviste a Modo Local");
  });

  $("btnRestoreHidden").addEventListener("click", async () => {
    await CL.restoreHiddenCatalogSongs();
    await syncAllSongData();
    toast("✓ Canciones ocultas del catálogo restauradas");
  });

  $("btnExportBackup").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ user: CL.getUser(), prefs, myNotes: S.myNotes, songs: S.personalSongs, hiddenIds: [...S.hiddenIds], exportedAt: new Date().toISOString() }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `live-stage-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  });

  async function checkCloudOta(manual = false) {
    const repo = localStorage.getItem(CL.LS.OTA_REPO) || CL.DEFAULT_OTA_REPO;
    const rawBase = `https://raw.githubusercontent.com/${repo}/main`;
    try {
      const resp = await fetch(`${rawBase}/ota-manifest.json?t=${Date.now()}`, { cache: "no-store" });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const rv = await resp.json();
      if (rv.catalogHash && localStorage.getItem("ls_cat_hash") !== rv.catalogHash) {
        await syncAllSongData(true);
        localStorage.setItem("ls_cat_hash", rv.catalogHash);
      }
      if (HAS_ANDROID && typeof window.LiveStageAndroid.getAppVersionInfo === "function") {
        const lv = JSON.parse(window.LiveStageAndroid.getAppVersionInfo() || "{}");
        const curUi = lv.uiHash || window.__BUNDLED_UI_HASH__ || "";
        if (rv.uiHash && curUi && rv.uiHash !== curUi && typeof window.LiveStageAndroid.otaUpdateUiFromCloud === "function") {
          $("lsOtaHint").textContent = `Actualizando Live Stage a ${rv.uiHash}...`;
          window.LiveStageAndroid.otaUpdateUiFromCloud(rawBase, rv.uiHash);
          return;
        }
        if (Number(rv.apkVersionCode || 0) > Number(lv.versionCode || 0) && rv.apkUrl && manual) {
          const url = /^https?:\/\//i.test(rv.apkUrl) ? rv.apkUrl : `${rawBase}/${rv.apkUrl}`;
          window.LiveStageAndroid.otaInstallApkFromUrl(url, rv.apkHash || String(rv.apkVersionCode));
          return;
        }
      }
      $("lsOtaHint").textContent = `Al día con GitHub (${repo} · v${rv.apkVersionName || "1.1.0"} · ${rv.catalogCount || S.catalogSongs.length} temas)`;
      if (manual) toast("✓ Live Stage está al día");
    } catch (e) {
      if (manual) toast(`Sin novedades en GitHub (${e.message})`, true);
    }
  }
  $("btnCheckCloudOta").addEventListener("click", () => checkCloudOta(true));

  /* ==================== ANDROID BACK BUTTON & LIFECYCLE STABILITY ==================== */
  window.__handleBackPress = () => {
    if (!$("lsSelectSheet").classList.contains("hidden")) { closeSelectSheet(); return "handled"; }
    if (!$("lsModal").classList.contains("hidden")) { closeModal(); return "handled"; }
    if (!$("tunerOverlay").classList.contains("hidden")) { stopTuner(); $("tunerOverlay").classList.add("hidden"); return "handled"; }
    if (!$("songViewer").classList.contains("hidden")) { stopViewerTimers(); $("songViewer").classList.add("hidden"); return "handled"; }
    if (S.activePage === "groups" && S.activeGroupId) { S.activeGroupId = null; refreshGroups(); return "handled"; }
    if (S.activePage !== "songs") { switchPage("songs"); return "handled"; }
    return "exit";
  };

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopViewerTimers();
      if (S.tunerRunning) stopTuner();
    }
  });

  CL.onEvent((ev) => {
    renderProfile();
    if (ev === "sync_ready") { syncAllSongData(); refreshGroups(); refreshSocial(); }
  });

  /* ==================== BOOT ==================== */
  upgradeAllThemedSelects(document);
  applyPrefs();
  (async () => {
    await CL.initFirebaseIfConfigured();
    renderProfile();
    await syncAllSongData(false);
    await refreshGroups();
    await refreshSocial();
    setTimeout(() => checkCloudOta(false), 3000);
  })();
})();
