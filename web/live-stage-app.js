/* Live Stage — OnStage-Inspired Application Controller (v2.0) */
(() => {
  const $ = (id) => document.getElementById(id);
  const SE = window.SongbookEngine;
  const CL = window.LiveStageCloud;
  const ANDROID = (typeof window.GP200Android === "object" && window.GP200Android !== null)
    ? window.GP200Android
    : ((typeof window.LiveStageAndroid === "object" && window.LiveStageAndroid !== null) ? window.LiveStageAndroid : null);
  const HAS_ANDROID = ANDROID !== null;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const LS = {
    SONGS: "ls_os_songs_v2",
    EVENTS: "ls_os_events_v2",
    PREFS: "ls_os_prefs_v2",
    ATTACH: "ls_os_attach_v2",
    ANNOT: "ls_os_annot_v2",
    WP_VER: "ls_os_wp_ver_v2",
  };

  const ACCENTS = [
    { id: "onstage-blue", label: "Azul Escenario", dot: "#1a8cff" },
    { id: "fuego-altar", label: "Fuego de Altar", dot: "#f59e0b" },
    { id: "obsidiana-carmesi", label: "Obsidiana Carmesí", dot: "#e11d48" },
    { id: "cobalto-nocturno", label: "Cobalto Nocturno", dot: "#3b82f6" },
    { id: "escenario-polar", label: "Escenario Polar", dot: "#38bdf8" },
    { id: "brasas-vivo", label: "Brasas del Vivo", dot: "#f97316" },
    { id: "consola-esmeralda", label: "Consola Esmeralda", dot: "#10b981" },
    { id: "horizonte-neon", label: "Horizonte Neón", dot: "#06b6d4" },
    { id: "acustica-indigo", label: "Acústica Índigo", dot: "#6366f1" },
    { id: "atmosfera-violeta", label: "Atmósfera Violeta", dot: "#a855f7" },
    { id: "bruma-nordica", label: "Bruma Nórdica", dot: "#67b7d1" },
    { id: "pergamino-vintage", label: "Pergamino Vintage", dot: "#d97706" },
    { id: "rosa-neon", label: "Rosa Neón", dot: "#ec4899" },
    { id: "menta-electrica", label: "Menta Eléctrica", dot: "#2dd4bf" },
    { id: "oro-estudio", label: "Oro Estudio", dot: "#eab308" },
    { id: "lavanda-estelar", label: "Lavanda Estelar", dot: "#c084fc" },
    { id: "lima-stage", label: "Lima Stage", dot: "#84cc16" },
    { id: "coral-sunset", label: "Coral Sunset", dot: "#fb7185" },
    { id: "turquesa-abismo", label: "Turquesa Abismo", dot: "#14b8a6" },
    { id: "titanio-puro", label: "Titanio Puro", dot: "#94a3b8" },
  ];

  const INST_SHORT = { guitar: "Guitarra", piano: "Piano", bass: "Bajo", ukulele: "Ukelele", charango: "Charango" };
  const KEYS_NAT = ["C", "D", "E", "F", "G", "A", "B"];
  const LATIN_NOTES = { C: "Do", D: "Re", E: "Mi", F: "Fa", G: "Sol", A: "La", B: "Si" };

  function loadJson(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v ?? fallback; } catch (_) { return fallback; }
  }
  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  const prefs = Object.assign({
    darkMode: true,
    glassMode: true,
    accent: "onstage-blue",
    defInst: "guitar",
    notifs: true,
    viewMode: "both",
    notation: "american",
    fontSize: 15,
    chordSize: 14,
    showDetails: true,
    compact: false,
    showDiags: false,
    activeTeamId: "",
    gp200Enabled: false,
    mvaveEnabled: false,
    padsEnabled: false,
    mvaveModel: "tankg",
    mvaveChan: 0,
    mvaveFootswitch: true,
    authSkipped: false,
    tocCompact: false,
    chordStyle: "pill",
    chordColor: "#e14b5a",
    chatWall: "doodle",
    uiCompact: false,
    wsType: "chords",
    wsSite: "",
    wsExclude: "",
    wsEngine: "google",
    wsShowUrl: false,
    wsRecent: [],
  }, loadJson(LS.PREFS, {}));

  const S = {
    page: "home",
    songs: [],
    events: [],
    attachMap: loadJson(LS.ATTACH, {}),
    annotMap: loadJson(LS.ANNOT, {}),
    songFilter: "__ALL__",
    songSort: "title",
    songLimit: 120,
    multiSelect: false,
    selectedIds: new Set(),
    msgMultiSelect: false,
    selectedMsgIds: new Set(),
    chatSubTab: "general",
    dmLastMap: {},
    activeChatMode: "group", // "group" | "dm"
    activeDmFriend: null,
    dmMessages: [],
    replyDraft: null,
    chatPollTimer: 0,
    draftPhotoData: undefined,
    draftAvatarId: undefined,
    activeSong: null,
    transpose: 0,
    capo: 0,
    keyDraftNote: "G",
    keyDraftAcc: "",
    keyDraftCapo: 0,
    keyEditMode: false,
    editMode: false,
    editIsNew: false,
    editDraft: null,
    editSections: [],
    editStructure: [],
    editUndoStack: [],
    cpDraft: null,
    setQueue: [],
    setName: "",
    scrolling: false,
    scrollTimer: 0,
    metroTimer: 0,
    annotOpen: false,
    groups: [],
    groupInvites: [],
    friends: [],
    incomingReqs: [],
    outgoingReqs: [],
    directShares: [],
    submissions: [],
    activeGroupId: null,
    activeEventId: null,
    roleIdx: 0,
    // Studio
    stInst: prefs.defInst || "guitar",
    stDictRoot: "C",
    stDictQual: "",
    stDictBass: -1,
    stDictBassOpen: false,
    stDictShowMoreQuals: false,
    stDictVoicingMode: "all",
    stDictVoicing: 0,
    stDictVoicingsCache: [],
    stDictShowNotes: false,
    stDictLeftHanded: false,
    stScaleRoot: "C",
    stScaleId: "pent_maj",
    stScaleBox: 0,
    stScaleIntervals: false,
    cofIdx: 0,
    cofMinor: false,
    cofRotDeg: 0,
    tunerRunning: false,
    tunerStrobe: false,
    tunerCtx: null,
    tunerStream: null,
    tunerRaf: 0,
    strobePhase: 0,
  };

  function haptic() {
    try {
      if (HAS_ANDROID && typeof ANDROID.haptic === "function") ANDROID.haptic();
      else if (HAS_ANDROID && typeof ANDROID.vibrate === "function") ANDROID.vibrate(14);
      else if (navigator.vibrate) navigator.vibrate(12);
    } catch (_) {}
  }

  let toastTid = 0;
  function toast(msg, err = false) {
    const el = $("osToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle("err", !!err);
    el.classList.remove("hidden");
    clearTimeout(toastTid);
    toastTid = setTimeout(() => el.classList.add("hidden"), 3000);
  }

  function initials(name) {
    const parts = String(name || "GC").trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || "GC").slice(0, 2).toUpperCase();
  }

  /* ==================== CUTE ONSTAGE MASCOT SVGS ==================== */
  function mascotSvg(kind) {
    if (kind === "notifs") {
      return `<svg width="96" height="74" viewBox="0 0 96 74" fill="none">
        <rect x="14" y="16" width="52" height="40" rx="18" fill="#A9D3F5"/>
        <circle cx="28" cy="56" r="5" fill="#A9D3F5"/><circle cx="52" cy="56" r="5" fill="#A9D3F5"/>
        <path d="M27 33c2 3 6 3 8 0M45 33c2 3 6 3 8 0" stroke="#182235" stroke-width="3" stroke-linecap="round"/>
        <path d="M37 42c2 2.5 5 2.5 7 0" stroke="#182235" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M74 26c-6 0-10 5-10 11v7l-3 4h26l-3-4v-7c0-6-4-11-10-11z" fill="#D2E8FA"/>
        <circle cx="74" cy="51" r="3" fill="#D2E8FA"/>
      </svg>`;
    }
    if (kind === "chat") {
      return `<svg width="96" height="82" viewBox="0 0 96 82" fill="none">
        <rect x="44" y="8" width="38" height="24" rx="8" fill="#F29E8E"/>
        <path d="M52 32l-4 7 10-7z" fill="#F29E8E"/>
        <line x1="52" y1="17" x2="72" y2="17" stroke="#182235" stroke-width="2.8" stroke-linecap="round"/>
        <line x1="52" y1="24" x2="65" y2="24" stroke="#182235" stroke-width="2.8" stroke-linecap="round"/>
        <rect x="16" y="34" width="46" height="36" rx="15" fill="#A9D3F5"/>
        <circle cx="28" cy="70" r="4.5" fill="#A9D3F5"/><circle cx="50" cy="70" r="4.5" fill="#A9D3F5"/>
        <ellipse cx="30" cy="48" rx="3.2" ry="4.5" fill="#182235"/><ellipse cx="48" cy="48" rx="3.2" ry="4.5" fill="#182235"/>
        <circle cx="39" cy="58" r="3" stroke="#182235" stroke-width="2.5"/>
      </svg>`;
    }
    if (kind === "files") {
      return `<svg width="96" height="76" viewBox="0 0 96 76" fill="none">
        <rect x="52" y="14" width="28" height="38" rx="5" fill="#F29E8E" transform="rotate(6 52 14)"/>
        <rect x="54" y="16" width="28" height="38" rx="5" fill="#D2E8FA"/>
        <line x1="60" y1="26" x2="76" y2="26" stroke="#182235" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="60" y1="33" x2="76" y2="33" stroke="#182235" stroke-width="2.6" stroke-linecap="round"/>
        <line x1="60" y1="40" x2="70" y2="40" stroke="#182235" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="14" y="20" width="46" height="36" rx="15" fill="#A9D3F5"/>
        <circle cx="26" cy="56" r="4.5" fill="#A9D3F5"/><circle cx="48" cy="56" r="4.5" fill="#A9D3F5"/>
        <ellipse cx="28" cy="36" rx="3.2" ry="4.4" fill="#182235"/><ellipse cx="45" cy="36" rx="3.2" ry="4.4" fill="#182235"/>
        <path d="M33 45c2 2.5 5 2.5 7 0" stroke="#182235" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    }
    return `<svg width="102" height="74" viewBox="0 0 102 74" fill="none">
      <rect x="10" y="22" width="44" height="36" rx="14" fill="#A9D3F5"/>
      <circle cx="22" cy="58" r="4.5" fill="#A9D3F5"/><circle cx="42" cy="58" r="4.5" fill="#A9D3F5"/>
      <ellipse cx="24" cy="38" rx="3" ry="4.2" fill="#182235"/><ellipse cx="40" cy="38" rx="3" ry="4.2" fill="#182235"/>
      <line x1="29" y1="47" x2="35" y2="47" stroke="#182235" stroke-width="2.6" stroke-linecap="round"/>
      <rect x="60" y="14" width="9" height="9" rx="2" fill="#D2E8FA"/><rect x="72" y="14" width="9" height="9" rx="2" fill="#D2E8FA"/><rect x="84" y="14" width="9" height="9" rx="2" fill="#D2E8FA"/>
      <rect x="60" y="26" width="9" height="9" rx="2" fill="#D2E8FA"/><rect x="72" y="26" width="9" height="9" rx="2" fill="#D2E8FA"/><rect x="84" y="26" width="9" height="9" rx="2" fill="#D2E8FA"/>
      <rect x="60" y="38" width="9" height="9" rx="2" fill="#D2E8FA"/><rect x="72" y="38" width="9" height="9" rx="2" fill="#D2E8FA"/><rect x="84" y="38" width="9" height="9" rx="2" fill="#D2E8FA"/>
    </svg>`;
  }

  /* ==================== FLUID SCREEN TRANSITION HELPERS & MODALS ==================== */
  const _closingTimers = new WeakMap();
  function openElAnim(el) {
    if (!el) return;
    const t = _closingTimers.get(el);
    if (t) { clearTimeout(t); _closingTimers.delete(el); }
    el.classList.remove("is-closing", "hidden");
  }
  function closeElAnim(el, onDone) {
    if (!el || el.classList.contains("hidden")) { if (onDone) onDone(); return; }
    const prev = _closingTimers.get(el);
    if (prev) clearTimeout(prev);
    el.classList.add("is-closing");
    const t = setTimeout(() => {
      _closingTimers.delete(el);
      el.classList.remove("is-closing");
      el.classList.add("hidden");
      if (onDone) onDone();
    }, 175);
    _closingTimers.set(el, t);
  }
  function animatePane(el) {
    if (!el) return;
    el.classList.remove("os-pane-anim");
    void el.offsetWidth;
    el.classList.add("os-pane-anim");
  }

  function openModal(html, onBind) {
    const box = $("shModalBox");
    box.innerHTML = html;
    openElAnim($("shModal"));
    if (onBind) onBind(box, closeModal);
  }
  function closeModal() { closeElAnim($("shModal")); }
  $("shModal").addEventListener("click", (e) => { if (e.target === $("shModal")) closeModal(); });

  function confirmSheet(title, msg, okLabel = "Confirmar", danger = false) {
    return new Promise((resolve) => {
      openModal(`
        <div class="os-sheet-head">
          <button type="button" class="os-circle-btn" id="cfX">✕</button>
          <strong>${esc(title)}</strong>
          <span></span>
        </div>
        <div class="os-muted" style="font-size:14px;color:var(--fg-soft);text-align:center;">${esc(msg)}</div>
        <div class="os-row" style="margin-top:4px;">
          <button type="button" class="os-btn" id="cfNo" style="flex:1;">Cancelar</button>
          <button type="button" class="os-btn ${danger ? "os-btn-danger" : "os-btn-primary"}" id="cfYes" style="flex:1;">${esc(okLabel)}</button>
        </div>
      `, (box) => {
        const fin = (v) => { closeModal(); resolve(v); };
        box.querySelector("#cfX").onclick = () => fin(false);
        box.querySelector("#cfNo").onclick = () => fin(false);
        box.querySelector("#cfYes").onclick = () => fin(true);
      });
    });
  }

  function showPopMenu(anchorEl, items) {
    const menu = $("popMenu");
    menu.innerHTML = items.map((it, i) => `<button type="button" data-pi="${i}">${it.ico || ""}<span>${esc(it.label)}</span></button>`).join("");
    menu.classList.remove("hidden");
    const r = anchorEl.getBoundingClientRect();
    const mw = 225;
    let left = Math.min(window.innerWidth - mw - 12, Math.max(12, r.right - mw));
    let top = r.bottom + 8;
    if (top + items.length * 48 > window.innerHeight - 20) {
      top = Math.max(12, r.top - items.length * 48 - 10);
    }
    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    menu.querySelectorAll("[data-pi]").forEach((b) => b.addEventListener("click", (ev) => {
      ev.stopPropagation();
      hidePopMenu();
      items[Number(b.dataset.pi)]?.onClick?.();
    }));
  }
  function hidePopMenu() { $("popMenu").classList.add("hidden"); }
  document.addEventListener("click", (e) => {
    if (!$("popMenu").classList.contains("hidden") && !e.target.closest("#popMenu") && !e.target.closest("#btnSongsAddMenu") && !e.target.closest("#attBtnNew") && !e.target.closest("#tcBtnAttach") && !e.target.closest("#btnChatsAddMenu")) {
      hidePopMenu();
    }
  });

  /* ==================== CRISP SVG ICON LIBRARY & BUILT-IN MUSICIAN AVATARS ==================== */
  const SVG_PATHS = {
    globe: `<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>`,
    music: `<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>`,
    sliders: `<line x1="4" y1="6" x2="20" y2="6"/><circle cx="9" cy="6" r="2.2"/><line x1="4" y1="12" x2="20" y2="12"/><circle cx="15" cy="12" r="2.2"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="10" cy="18" r="2.2"/>`,
    search: `<circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>`,
    clock: `<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>`,
    calendar: `<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>`,
    users: `<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>`,
    send: `<line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>`,
    star: `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>`,
    heart: `<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>`,
    flame: `<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>`,
    thumbUp: `<path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>`,
    poll: `<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>`,
    pin: `<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>`,
    key: `<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/>`,
    reply: `<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>`,
    download: `<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>`,
    edit: `<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>`,
    sparkles: `<path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/>`,
    check: `<polyline points="20 6 9 17 4 12"/>`,
    checkDbl: `<path d="M18 6L7 17l-5-5"/><path d="M22 10l-7.5 7.5L13 16"/>`,
    mic: `<path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/>`,
    stop: `<rect x="6" y="6" width="12" height="12" rx="2"/>`,
    chat: `<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>`,
    plus: `<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>`,
    trash: `<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>`,
    camera: `<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>`,
    smile: `<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/>`,
    list: `<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>`,
    link: `<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>`,
    fileText: `<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/>`,
    cloud: `<path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>`,
  };
  function ico(name, extraStyle = "") {
    return `<svg class="os-ico os-ico-sm" ${extraStyle ? `style="${extraStyle}"` : ""} viewBox="0 0 24 24">${SVG_PATHS[name] || ""}</svg>`;
  }

  const APP_AVATARS = [
    { id: "guitar", label: "Guitarra", bg: "linear-gradient(135deg,#2563eb,#1d4ed8)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19 3l2 2-6.5 6.5"/><path d="M11.5 9.5a5 5 0 1 0 3 3l-3-3z"/><circle cx="8.5" cy="15.5" r="1.5"/><path d="M16 4l4 4"/></svg>` },
    { id: "piano", label: "Teclas", bg: "linear-gradient(135deg,#7c3aed,#4f46e5)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><line x1="9" y1="5" x2="9" y2="19"/><line x1="15" y1="5" x2="15" y2="19"/><path d="M7 5v8M13 5v8M17 5v8" stroke-width="3"/></svg>` },
    { id: "vocal", label: "Voz", bg: "linear-gradient(135deg,#ec4899,#be185d)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>` },
    { id: "drums", label: "Batería", bg: "linear-gradient(135deg,#f59e0b,#b45309)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="10" rx="8" ry="3.5"/><path d="M4 10v6c0 1.9 3.6 3.5 8 3.5s8-1.6 8-3.5v-6"/><line x1="6" y1="4" x2="11" y2="9"/><line x1="18" y1="4" x2="13" y2="9"/></svg>` },
    { id: "bass", label: "Bajo", bg: "linear-gradient(135deg,#10b981,#047857)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 15c1.5-4 4-6 8-6"/><circle cx="9.5" cy="14.5" r="2"/><circle cx="15.5" cy="9.5" r="1.5"/></svg>` },
    { id: "rig", label: "Pedalboard", bg: "linear-gradient(135deg,#ef4444,#991b1b)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8" cy="10" r="1.5"/><circle cx="12" cy="10" r="1.5"/><circle cx="16" cy="10" r="1.5"/><line x1="7" y1="15" x2="17" y2="15"/></svg>` },
    { id: "worship", label: "Director", bg: "linear-gradient(135deg,#06b6d4,#0369a1)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>` },
    { id: "wave", label: "Sonido", bg: "linear-gradient(135deg,#8b5cf6,#6d28d9)", svg: `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><line x1="4" y1="10" x2="4" y2="14"/><line x1="8" y1="6" x2="8" y2="18"/><line x1="12" y1="3" x2="12" y2="21"/><line x1="16" y1="7" x2="16" y2="17"/><line x1="20" y1="10" x2="20" y2="14"/></svg>` },
  ];

  const CHORD_COLORS = [
    { id: "#e14b5a", label: "Carmesí" },
    { id: "#f59e0b", label: "Ámbar" },
    { id: "#3b82f6", label: "Cobalto" },
    { id: "#10b981", label: "Esmeralda" },
    { id: "#a855f7", label: "Violeta" },
    { id: "#f8fafc", label: "Marfil" },
  ];
  const CHAT_WALLS = [
    { id: "doodle", label: "Notas musicales" },
    { id: "plain", label: "Minimal liso" },
    { id: "midnight", label: "Noche azul" },
    { id: "warm", label: "Estudio cálido" },
  ];
  const CHORD_STYLE_LABELS = { pill: "Píldora", solid: "Sólido", minimal: "Limpio" };

  function avatarHtml(userObj, cls = "os-avatar os-avatar-sm", fallbackName = "M") {
    const photo = userObj?.photoData || userObj?.photoURL || "";
    const avId = userObj?.avatarId || "";
    const ini = esc(initials(userObj?.displayName || userObj?.username || fallbackName));
    if (photo && (photo.startsWith("data:image/") || photo.startsWith("http"))) {
      return `<span class="${cls}"><img src="${esc(photo)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()"></span>`;
    }
    const preset = APP_AVATARS.find((a) => a.id === avId);
    if (preset) {
      return `<span class="${cls}" style="background:${preset.bg};">${preset.svg}</span>`;
    }
    return `<span class="${cls}">${ini}</span>`;
  }

  function applyAvatarEl(el, userObj, fallbackName = "M") {
    if (!el) return;
    const photo = userObj?.photoData || userObj?.photoURL || "";
    const avId = userObj?.avatarId || "";
    const ini = initials(userObj?.displayName || userObj?.username || fallbackName);
    el.style.background = "";
    if (photo && (photo.startsWith("data:image/") || photo.startsWith("http"))) {
      el.innerHTML = `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer" onerror="this.parentElement.textContent='${esc(ini)}'">`;
      return;
    }
    const preset = APP_AVATARS.find((a) => a.id === avId);
    if (preset) {
      el.style.background = preset.bg;
      el.innerHTML = preset.svg;
      return;
    }
    el.textContent = ini;
  }

  /* ==================== THEME & PREFERENCES ==================== */
  function applyPrefs() {
    document.body.classList.toggle("light-mode", !prefs.darkMode);
    prefs.glassMode = true;
    document.body.classList.add("glass-mode");
    document.body.dataset.accent = prefs.accent || "onstage-blue";
    document.body.classList.remove("ch-style-pill", "ch-style-solid", "ch-style-minimal");
    document.body.classList.add("ch-style-" + (prefs.chordStyle || "pill"));
    document.body.classList.toggle("ui-compact", !!prefs.uiCompact);
    const rawChordCol = prefs.chordColor || "#e14b5a";
    const effChordCol = (!prefs.darkMode && rawChordCol.toLowerCase() === "#f8fafc") ? "#1e293b" : rawChordCol;
    document.documentElement.style.setProperty("--chord-pill-color", effChordCol);
    const cSz = Math.max(10, Math.min(26, Number(prefs.chordSize) || 14));
    document.documentElement.style.setProperty("--chord-font-size", `${cSz}px`);
    $("swDarkMode")?.classList.toggle("on", !!prefs.darkMode);
    $("swNotifs")?.classList.toggle("on", !!prefs.notifs);
    $("swUiCompact")?.classList.toggle("on", !!prefs.uiCompact);
    $("swGp200Rig")?.classList.toggle("on", !!prefs.gp200Enabled);
    $("cnBtnOpenGp200")?.classList.toggle("hidden", !prefs.gp200Enabled);
    $("homeGp200Card")?.classList.toggle("hidden", !prefs.gp200Enabled);
    $("swMvaveRig")?.classList.toggle("on", !!prefs.mvaveEnabled);
    $("cnBtnOpenMvave")?.classList.toggle("hidden", !prefs.mvaveEnabled);
    $("homeMvaveCard")?.classList.toggle("hidden", !prefs.mvaveEnabled);
    $("swPadsRig")?.classList.toggle("on", !!prefs.padsEnabled);
    $("cnBtnOpenPads")?.classList.toggle("hidden", !prefs.padsEnabled);
    $("homePadsCard")?.classList.toggle("hidden", !prefs.padsEnabled);
    $("swMvaveFootswitch")?.classList.toggle("on", !!prefs.mvaveFootswitch);
    const accObj = ACCENTS.find((a) => a.id === prefs.accent) || ACCENTS[0];
    if ($("setAccentName")) $("setAccentName").textContent = accObj.label;
    if ($("setDefInstLbl")) $("setDefInstLbl").textContent = INST_SHORT[prefs.defInst] || "Guitarra";
    if ($("setChordStyleLbl")) $("setChordStyleLbl").textContent = CHORD_STYLE_LABELS[prefs.chordStyle] || "Píldora";
    if ($("setChordColorDot")) $("setChordColorDot").style.background = prefs.chordColor || "#e14b5a";
    if ($("setChatWallLbl")) $("setChatWallLbl").textContent = (CHAT_WALLS.find((w) => w.id === prefs.chatWall) || CHAT_WALLS[0]).label;
    if ($("stInstChip")) $("stInstChip").textContent = INST_SHORT[S.stInst] || "Guitarra";
    const wallEl = $("tcMessagesWrap");
    if (wallEl) {
      wallEl.classList.remove("wall-doodle", "wall-plain", "wall-midnight", "wall-warm");
      wallEl.classList.add("wall-" + (prefs.chatWall || "doodle"));
    }
    saveJson(LS.PREFS, prefs);
  }

  /* ==================== NAVIGATION (5 ONSTAGE TABS WITH DIRECTIONAL TRANSITION) ==================== */
  const PAGE_ORDER = ["home", "songs", "events", "chats", "settings"];
  function switchPage(pg) {
    const prevPg = S.page;
    if (prevPg === "songs" && pg !== "songs" && S.multiSelect) {
      S.multiSelect = false;
      S.selectedIds.clear();
      $("songsBatchBar")?.classList.add("hidden");
    }
    $("osBnav")?.classList.toggle("hidden", pg === "songs" && !!S.multiSelect);
    const prevIdx = PAGE_ORDER.indexOf(prevPg);
    const nextIdx = PAGE_ORDER.indexOf(pg);
    const animCls = prevPg === pg ? "anim-in-fade" : (nextIdx > prevIdx ? "anim-in-right" : "anim-in-left");
    S.page = pg;
    document.querySelectorAll(".os-page").forEach((el) => {
      const isTarget = el.id === `pg-${pg}`;
      el.classList.remove("anim-in-right", "anim-in-left", "anim-in-fade");
      el.classList.toggle("active", isTarget);
      if (isTarget) {
        void el.offsetWidth;
        el.classList.add(animCls);
      }
    });
    document.querySelectorAll("#osBnav button").forEach((b) => b.classList.toggle("active", b.dataset.pg === pg));
    $("osMainScroll").scrollTop = 0;
    if (pg === "home") renderHome();
    if (pg === "songs") renderSongsList();
    if (pg === "events") renderEvents();
    if (pg === "chats") refreshSocialAndChats();
    if (pg === "settings") renderSettings();
  }
  document.querySelectorAll("#osBnav button").forEach((b) => b.addEventListener("click", () => { haptic(); switchPage(b.dataset.pg); }));

  /* ==================== SONGS & EVENTS PERSISTENCE (INDEXEDDB + SAFE LOCALSTORAGE MIGRATION) ==================== */
  const IDB_NAME = "livestage_storage_v1";
  const IDB_STORE = "kv";
  let _idbPromise = null;
  let _idbAvailable = true;
  let _persistSongsTid = 0;
  let _persistEventsTid = 0;

  function openStageDb() {
    if (!_idbAvailable || typeof indexedDB === "undefined") return Promise.resolve(null);
    if (_idbPromise) return _idbPromise;
    _idbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => { try { db.close(); } catch (_) {} _idbPromise = null; };
          resolve(db);
        };
        req.onerror = () => { _idbAvailable = false; _idbPromise = null; resolve(null); };
        req.onblocked = () => { resolve(null); };
      } catch (_) {
        _idbAvailable = false;
        _idbPromise = null;
        resolve(null);
      }
    });
    return _idbPromise;
  }

  async function idbGet(key) {
    const db = await openStageDb();
    if (!db) return undefined;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readonly");
        const req = tx.objectStore(IDB_STORE).get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      } catch (_) { resolve(undefined); }
    });
  }

  async function idbSet(key, val) {
    const db = await openStageDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(IDB_STORE, "readwrite");
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (_) { resolve(false); }
    });
  }

  async function flushSongsNow() {
    clearTimeout(_persistSongsTid);
    _persistSongsTid = 0;
    const ok = await idbSet("songs", S.songs);
    if (!ok) {
      // Fallback to localStorage only if IndexedDB is unavailable
      try {
        localStorage.setItem(LS.SONGS, JSON.stringify(S.songs));
      } catch (_) {
        toast("Sin espacio suficiente para guardar el cancionero", true);
      }
    }
  }

  async function flushEventsNow() {
    clearTimeout(_persistEventsTid);
    _persistEventsTid = 0;
    const ok = await idbSet("events", S.events);
    if (!ok) saveJson(LS.EVENTS, S.events);
  }

  function persistSongs() {
    clearTimeout(_persistSongsTid);
    _persistSongsTid = setTimeout(() => { flushSongsNow(); }, 100);
  }

  function persistEvents() {
    clearTimeout(_persistEventsTid);
    _persistEventsTid = setTimeout(() => { flushEventsNow(); }, 100);
  }

  // Ensure pending debounced writes commit immediately if user backgrounds or closes the app
  window.addEventListener("pagehide", () => {
    if (_persistSongsTid) flushSongsNow();
    if (_persistEventsTid) flushEventsNow();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (_persistSongsTid) flushSongsNow();
      if (_persistEventsTid) flushEventsNow();
    }
  });

  function songHasRealLyrics(s) {
    const body = String(s?.body || "").trim();
    if (body.length < 35) return false;
    let lyricLines = 0;
    for (const raw of body.split(/\r?\n/)) {
      const l = raw.trim();
      if (!l || /^\[.*\]$/.test(l)) continue;
      if (l.startsWith("|") || (l.match(/\|/g) || []).length >= 2) continue;
      const toks = l.split(/[\s|()\[\]\/]+/).filter(Boolean);
      if (!toks.length) continue;
      let ch = 0;
      for (const t of toks) {
        if (/^[A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|º|ø|\+|-)?[0-9]{0,2}(?:sus|add|maj|min|dim|aug|no|b|#)?[0-9]{0,2}$/.test(t) || /^(x[0-9]+|[0-9]+x|[-–—.,:*•·]+)$/i.test(t)) ch++;
      }
      if (ch / toks.length < 0.65 && l.length > 6) lyricLines++;
    }
    return lyricLines >= 3;
  }

  function pruneLegacyStubs() {
    const before = S.songs.length;
    S.songs = S.songs.filter((s) => {
      if (!s || !s.title) return false;
      const id = String(s.id || "");
      // Remove legacy chord-only wp_* stubs without lyrics; NEVER delete user's own songs (my_*, sc_*)
      if (id.startsWith("wp_") && !id.startsWith("wp_full_") && !songHasRealLyrics(s)) return false;
      return true;
    });
    if (S.songs.length !== before) persistSongs();
    return before - S.songs.length;
  }

  const LS_CAT_SYNCED = "os_cat_synced_v1";
  let catalogRemoteHash = "";

  function updateSyncCloudBtn() {
    const btn = $("btnSongsSyncSheet");
    if (!btn) return;
    const syncedOnce = localStorage.getItem(LS_CAT_SYNCED) === "1";
    const localVer = localStorage.getItem(LS.WP_VER) || "";
    const hasRepoUpdate = !!catalogRemoteHash && catalogRemoteHash !== localVer;
    const shouldShow = !syncedOnce || hasRepoUpdate;
    btn.classList.toggle("hidden", !shouldShow);
    btn.classList.toggle("needs-sync", shouldShow);
    const dot = $("songsSyncDot");
    if (dot) dot.classList.toggle("hidden", !shouldShow);
    btn.title = hasRepoUpdate ? "Nuevas canciones disponibles en el repositorio" : "Sincronizar biblioteca principal";
  }

  async function loadInitialSongs() {
    // Request persistent browser/WebView storage quota when supported
    try { navigator.storage?.persist?.().catch?.(() => {}); } catch (_) {}

    // 1. Load songs from IndexedDB (with automatic zero-loss migration from legacy localStorage)
    let saved = await idbGet("songs");
    if (!Array.isArray(saved)) {
      const legacy = loadJson(LS.SONGS, null);
      if (Array.isArray(legacy)) {
        saved = legacy;
        const migrated = await idbSet("songs", legacy);
        if (migrated) {
          // Only free localStorage AFTER IndexedDB transaction confirmed commit
          try { localStorage.removeItem(LS.SONGS); } catch (_) {}
        }
      }
    }
    // Start EMPTY by default on fresh installs until the user activates main-library sync via the cloud button
    S.songs = Array.isArray(saved) ? saved : [];
    pruneLegacyStubs();
    if (S.songs.length >= 100 && localStorage.getItem(LS_CAT_SYNCED) !== "1") {
      // Existing users who already had the catalog synced keep their synced state cleanly
      localStorage.setItem(LS_CAT_SYNCED, "1");
    }
    updateSyncCloudBtn();

    // 2. Load events from IndexedDB (with automatic zero-loss migration from legacy localStorage)
    let savedEv = await idbGet("events");
    if (!Array.isArray(savedEv)) {
      const legacyEv = loadJson(LS.EVENTS, null);
      if (Array.isArray(legacyEv)) {
        savedEv = legacyEv;
        const migratedEv = await idbSet("events", legacyEv);
        if (migratedEv) {
          try { localStorage.removeItem(LS.EVENTS); } catch (_) {}
        }
      }
    }
    S.events = Array.isArray(savedEv) ? savedEv : [];
  }

  function mergeSongs(incoming) {
    const norm = (t) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const seen = new Set(S.songs.map((s) => norm(s.title)));
    let added = 0;
    for (const s of incoming || []) {
      const k = norm(s.title);
      if (!k || seen.has(k)) continue;
      S.songs.push(s);
      seen.add(k);
      added++;
    }
    if (added > 0) persistSongs();
    return added;
  }

  /* ==================== PAGE 1: INICIO (BENTO DASHBOARD) ==================== */
  function getActiveTeam() {
    if (!S.groups.length) return { id: "", name: "Red de Adoración", members: ["me"], songs: [], notes: [], inviteCode: "STAGE-2026" };
    return S.groups.find((g) => g.id === prefs.activeTeamId) || S.groups[0];
  }

  function renderHome() {
    const team = getActiveTeam();
    const isFb = CL?.isFirebaseActive?.();
    $("homeTeamName").textContent = team.name;
    const mc = (team.members || []).length || 1;
    $("homeTeamMembers").textContent = `${mc} ${mc === 1 ? "Miembro" : "Miembros"}`;
    $("homeCloudStatus").textContent = isFb ? "● Conectado en la nube" : "● Modo local";
    $("homeFavCount").textContent = String(S.songs.filter((s) => s.fav).length);

    const notifs = S.incomingReqs.length + S.groupInvites.length + S.directShares.length;
    $("homeNotifDot").classList.toggle("hidden", notifs === 0);
    $("chatsNotifDot").textContent = String(notifs);
    $("chatsNotifDot").classList.toggle("hidden", notifs === 0);

    const upEl = $("homeUpcomingWrap");
    if (!S.events.length) {
      upEl.innerHTML = `<div class="os-empty">${mascotSvg("events")}<strong>Nada planificado todavía</strong><p>No hay invitaciones o eventos planificados en este momento aún</p></div>`;
    } else {
      const u = CL?.getUser?.();
      const ini = initials(u?.displayName || "GC");
      upEl.innerHTML = S.events.slice(0, 4).map((ev) => `
        <div class="os-card" style="cursor:pointer;margin-bottom:9px;" data-hev="${esc(ev.id)}">
          <div class="os-between">
            <div>
              <strong style="font-size:16px;">${esc(ev.name)}</strong>
              <div class="os-muted os-row" style="margin-top:3px;gap:5px;">${ico("calendar")}<span>${esc(ev.date || "Sin fecha")} • ${esc(ev.time || "19:00")} · ${(ev.songIds || []).length} canciones</span></div>
            </div>
            <span class="os-avatar os-avatar-sm">${esc(ini)}</span>
          </div>
        </div>
      `).join("");
      upEl.querySelectorAll("[data-hev]").forEach((el) => el.addEventListener("click", () => openEventDetail(el.dataset.hev)));
    }
  }

  $("cardHomeTeam").addEventListener("click", () => {
    const team = getActiveTeam();
    if (team.id) openTeamChat(team.id);
    else switchPage("chats");
  });
  $("cardHomeChords").addEventListener("click", () => openStudio("chords"));
  $("cardHomeFavs").addEventListener("click", () => {
    S.songFilter = "__FAV__";
    switchPage("songs");
  });
  $("qBtnChords").addEventListener("click", () => openStudio("chords"));
  $("qBtnScales").addEventListener("click", () => openStudio("scales"));
  $("qBtnCof").addEventListener("click", () => openStudio("cof"));
  $("qBtnTuner").addEventListener("click", () => openStudio("tuner"));
  $("btnOpenNotifs").addEventListener("click", openNotifications);

  /* ==================== PAGE 2: CANCIONES (EXACT ONSTAGE LIST) ==================== */
  function renderSongsList() {
    const q = ($("osSongSearch").value || "").trim().toLowerCase();
    let arr = S.songs.filter((s) => {
      if (S.songFilter === "__FAV__" && !s.fav) return false;
      if (S.songFilter.startsWith("cat:") && (s.setlist || "").trim() !== S.songFilter.slice(4)) return false;
      if (!q) return true;
      return `${s.title || ""} ${s.artist || ""} ${s.key || ""} ${s.body || ""}`.toLowerCase().includes(q);
    });

    arr.sort((a, b) => {
      if (S.songSort === "artist") return (a.artist || "").localeCompare(b.artist || "") || (a.title || "").localeCompare(b.title || "");
      if (S.songSort === "key") return (a.key || "Z").localeCompare(b.key || "Z") || (a.title || "").localeCompare(b.title || "");
      return (a.title || "").localeCompare(b.title || "");
    });

    $("songsNumCount").textContent = String(arr.length);
    const hasFilter = S.songFilter !== "__ALL__";
    $("songsActiveFilterRow").classList.toggle("hidden", !hasFilter);
    if (hasFilter) {
      $("songsActiveFilterLbl").textContent = S.songFilter === "__FAV__" ? "★ Favoritas" : S.songFilter.slice(4);
    }
    $("btnSongsTocMode")?.classList.toggle("active", !!prefs.tocCompact);
    $("btnSongsMultiSelect")?.classList.toggle("active", !!S.multiSelect);
    $("btnSongsQuickFav")?.classList.toggle("active", S.songFilter === "__FAV__");
    $("songsBatchBar")?.classList.toggle("hidden", !S.multiSelect);
    $("osBnav")?.classList.toggle("hidden", S.page === "songs" && !!S.multiSelect);
    if ($("songsBatchCount")) $("songsBatchCount").textContent = S.selectedIds.size ? `${S.selectedIds.size} sel.` : "Cerrar";

    const listEl = $("osSongsList");
    listEl.classList.toggle("toc-compact", !!prefs.tocCompact);
    listEl.innerHTML = "";
    if (!arr.length) {
      const qVal = ($("osSongSearch").value || "").trim();
      if (!qVal && S.songs.length === 0) {
        listEl.innerHTML = `<div class="os-empty">
          ${mascotSvg("files")}
          <strong>Tu cancionero está vacío</strong>
          <p>Activá la sincronización con la biblioteca principal para descargar 250 canciones con letra y acordes, o empezá sumando tus propios temas.</p>
          <button type="button" class="os-btn os-btn-primary" id="btnEmptySyncMain" style="margin-top:8px;width:100%;max-width:290px;">${ico("cloud")} Sincronizar biblioteca principal</button>
          <button type="button" class="os-btn" id="btnEmptyAddOwn" style="width:100%;max-width:290px;">${ico("plus")} Añadir o buscar canción</button>
        </div>`;
        listEl.querySelector("#btnEmptySyncMain")?.addEventListener("click", () => openElAnim($("shSync")));
        listEl.querySelector("#btnEmptyAddOwn")?.addEventListener("click", () => openWebImporter(""));
      } else {
        listEl.innerHTML = `<div class="os-empty">${mascotSvg("files")}<strong>No encontramos canciones</strong><p>Probá otra búsqueda o buscala directo en Internet para importarla.</p>${qVal ? `<button type="button" class="os-btn os-btn-primary" id="btnEmptyWebSearch" style="margin-top:8px;">${ico("globe")} Buscar "${esc(qVal)}" en Internet</button>` : ""}</div>`;
        listEl.querySelector("#btnEmptyWebSearch")?.addEventListener("click", () => openWebImporter(qVal));
      }
      return;
    }

    const frag = document.createDocumentFragment();
    const limit = S.songLimit || 120;
    arr.slice(0, limit).forEach((s) => {
      const card = document.createElement("div");
      const isSel = S.multiSelect && S.selectedIds.has(s.id);
      card.className = "os-song-card" + (isSel ? " selected" : "");
      const kTxt = formatChordDisplay(s.key || "—");
      const titleDisp = prefs.tocCompact && s.artist ? `${s.artist} - ${s.title || "Sin título"}` : (s.title || "Sin título");
      card.innerHTML = `
        ${S.multiSelect ? `<span class="os-check-dot">${isSel ? "✓" : ""}</span>` : ""}
        <div style="min-width:0;flex:1;">
          <div class="os-song-title">${esc(titleDisp)}</div>
          <div class="os-song-sub">
            <span>${esc(s.artist || "Sin artista")}</span>
            <span class="os-key-chip">${esc(kTxt)}</span>
          </div>
        </div>
        ${prefs.tocCompact ? `<span class="os-key-chip" style="flex-shrink:0;">${esc(kTxt)}</span>` : ""}
        ${S.multiSelect ? "" : `<button type="button" class="os-heart-btn ${s.fav ? "fav" : ""}" aria-label="Favorito">
          <svg class="os-ico" viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
        </button>`}
      `;
      card.querySelector(".os-heart-btn")?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        haptic();
        s.fav = !s.fav;
        persistSongs();
        renderSongsList();
      });
      let _lpTimer = null;
      let _lpFired = false;
      let _lpStartX = 0;
      let _lpStartY = 0;
      const clearLp = () => { if (_lpTimer) { clearTimeout(_lpTimer); _lpTimer = null; } };
      const startLp = (x, y, target) => {
        if (S.multiSelect || target?.closest?.(".os-heart-btn")) return;
        _lpFired = false;
        _lpStartX = x;
        _lpStartY = y;
        clearLp();
        _lpTimer = setTimeout(() => {
          _lpTimer = null;
          _lpFired = true;
          haptic();
          S.multiSelect = true;
          S.selectedIds.clear();
          S.selectedIds.add(s.id);
          renderSongsList();
        }, 420);
      };
      card.addEventListener("touchstart", (ev) => {
        const t = ev.touches && ev.touches[0];
        if (t) startLp(t.clientX, t.clientY, ev.target);
      }, { passive: true });
      card.addEventListener("touchmove", (ev) => {
        if (!_lpTimer) return;
        const t = ev.touches && ev.touches[0];
        if (t && (Math.abs(t.clientX - _lpStartX) > 12 || Math.abs(t.clientY - _lpStartY) > 12)) clearLp();
      }, { passive: true });
      card.addEventListener("touchend", clearLp);
      card.addEventListener("touchcancel", clearLp);
      card.addEventListener("mousedown", (ev) => {
        if (ev.button === 0) startLp(ev.clientX, ev.clientY, ev.target);
      });
      card.addEventListener("mousemove", (ev) => {
        if (!_lpTimer) return;
        if (Math.abs(ev.clientX - _lpStartX) > 12 || Math.abs(ev.clientY - _lpStartY) > 12) clearLp();
      });
      card.addEventListener("mouseup", clearLp);
      card.addEventListener("mouseleave", clearLp);
      card.addEventListener("contextmenu", (ev) => {
        if (!S.multiSelect) ev.preventDefault();
      });
      card.addEventListener("click", (ev) => {
        if (_lpFired) { _lpFired = false; ev.preventDefault(); return; }
        if (S.multiSelect) {
          haptic();
          const nowSel = !S.selectedIds.has(s.id);
          if (nowSel) S.selectedIds.add(s.id);
          else S.selectedIds.delete(s.id);
          card.classList.toggle("selected", nowSel);
          const dot = card.querySelector(".os-check-dot");
          if (dot) dot.textContent = nowSel ? "✓" : "";
          if ($("songsBatchCount")) $("songsBatchCount").textContent = S.selectedIds.size ? `${S.selectedIds.size} sel.` : "Cerrar";
          return;
        }
        openSongViewer(s);
      });
      frag.appendChild(card);
    });
    listEl.appendChild(frag);

    if (arr.length > limit) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "os-btn";
      more.style.cssText = "width:100%;grid-column:1/-1;";
      more.textContent = `Mostrar más canciones (quedan ${arr.length - limit})`;
      more.addEventListener("click", () => { S.songLimit = limit + 150; renderSongsList(); });
      listEl.appendChild(more);
    }
  }

  let sSearchTid = 0;
  $("osSongSearch").addEventListener("input", () => {
    clearTimeout(sSearchTid);
    sSearchTid = setTimeout(() => { S.songLimit = 120; renderSongsList(); }, 70);
  });
  $("btnClearSongFilter").addEventListener("click", () => { S.songFilter = "__ALL__"; renderSongsList(); });

  function openSongFilterSheet() {
    const cats = Array.from(new Set(S.songs.map((s) => (s.setlist || "").trim()).filter(Boolean))).sort();
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="sfCl">✕</button><strong>Filtrar y ordenar</strong><span></span></div>
      <div class="os-sec-lbl">Ordenar por</div>
      <div class="os-seg" id="sfSortSeg">
        <button type="button" class="${S.songSort === "title" ? "active" : ""}" data-srt="title">A–Z</button>
        <button type="button" class="${S.songSort === "artist" ? "active" : ""}" data-srt="artist">Artista</button>
        <button type="button" class="${S.songSort === "key" ? "active" : ""}" data-srt="key">Tonalidad</button>
      </div>
      <div class="os-sec-lbl">Categoría</div>
      <div class="os-group">
        <button type="button" class="os-row-item" data-flt="__ALL__"><span>Todas (${S.songs.length})</span><span>${S.songFilter === "__ALL__" ? "✓" : ""}</span></button>
        <button type="button" class="os-row-item" data-flt="__FAV__"><span>♥ Favoritas (${S.songs.filter((s) => s.fav).length})</span><span>${S.songFilter === "__FAV__" ? "✓" : ""}</span></button>
        ${cats.map((c) => `<button type="button" class="os-row-item" data-flt="cat:${esc(c)}"><span>${esc(c)}</span><span>${S.songFilter === "cat:" + c ? "✓" : ""}</span></button>`).join("")}
      </div>
    `, (box) => {
      box.querySelector("#sfCl").onclick = closeModal;
      box.querySelectorAll("[data-srt]").forEach((b) => b.onclick = () => { S.songSort = b.dataset.srt; closeModal(); renderSongsList(); });
      box.querySelectorAll("[data-flt]").forEach((b) => b.onclick = () => { S.songFilter = b.dataset.flt; S.songLimit = 120; closeModal(); renderSongsList(); });
    });
  }
  $("btnSongsFilterTitle").addEventListener("click", openSongFilterSheet);
  $("btnSongsFilterIcon").addEventListener("click", openSongFilterSheet);

  $("btnSongsAddMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    showPopMenu(e.currentTarget, [
      { ico: ico("plus"), label: "Añadir canción", onClick: () => openSongEditor(null) },
      { ico: ico("globe"), label: "Buscar en Internet", onClick: () => openWebImporter(($("osSongSearch").value || "").trim()) },
      { ico: ico("download"), label: "Importar archivos en lote (.cho/.pro/.txt/.json)", onClick: () => $("osFileInput").click() },
    ]);
  });

  $("btnSongsSyncSheet").addEventListener("click", () => openElAnim($("shSync")));
  $("syBtnClose").addEventListener("click", () => closeElAnim($("shSync")));
  $("shSync").addEventListener("click", (e) => { if (e.target === $("shSync")) closeElAnim($("shSync")); });
  $("syBtnGo").addEventListener("click", async () => {
    closeElAnim($("shSync"));
    toast("Sincronizando biblioteca...");
    await syncCloudLibrary(true);
  });

  $("btnSongsTocMode").addEventListener("click", () => {
    haptic();
    prefs.tocCompact = !prefs.tocCompact;
    applyPrefs();
    renderSongsList();
  });
  $("btnSongsMultiSelect").addEventListener("click", () => {
    haptic();
    S.multiSelect = !S.multiSelect;
    if (!S.multiSelect) S.selectedIds.clear();
    renderSongsList();
  });
  $("btnSongsQuickFav").addEventListener("click", () => {
    haptic();
    S.songFilter = S.songFilter === "__FAV__" ? "__ALL__" : "__FAV__";
    S.songLimit = 120;
    renderSongsList();
  });
  $("batchCancel").addEventListener("click", () => {
    S.multiSelect = false; S.selectedIds.clear(); renderSongsList();
  });
  $("batchShare").addEventListener("click", () => {
    const ids = [...S.selectedIds];
    if (!ids.length) return toast("Seleccioná al menos una canción");
    const sel = S.songs.filter((s) => ids.includes(s.id));
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="bshCl">✕</button><strong>Compartir ${sel.length} ${sel.length === 1 ? "canción" : "canciones"}</strong><span></span></div>
      <div class="os-group">
        ${S.groups.map((g) => `<button type="button" class="os-row-item" data-bshg="${esc(g.id)}"><span class="os-row-left">${ico("users")}<span>Grupo: ${esc(g.name)}</span></span><span>›</span></button>`).join("")}
        ${S.friends.map((f) => `<button type="button" class="os-row-item" data-bshf="${esc(f.uid)}"><span class="os-row-left">${ico("chat")}<span>${esc(f.displayName || f.username)}</span></span><span>›</span></button>`).join("")}
        <button type="button" class="os-row-item" id="bshExport"><span class="os-row-left" style="color:var(--accent);font-weight:700;">${ico("download")}<span>Exportar archivo (.json)</span></span><span>›</span></button>
      </div>
    `, (box) => {
      box.querySelector("#bshCl").onclick = closeModal;
      box.querySelectorAll("[data-bshg]").forEach((b) => b.onclick = async () => {
        const gId = b.dataset.bshg;
        closeModal();
        for (const s of sel) {
          await CL.postGroupNote(gId, { type: "song", text: `Canción: ${s.title}`, song: serializeSharedSong(s) }).catch(() => {});
        }
        await refreshSocialAndChats().catch(() => {});
        S.multiSelect = false; S.selectedIds.clear(); renderSongsList();
        toast(`✓ ${sel.length} enviadas al grupo`);
      });
      box.querySelectorAll("[data-bshf]").forEach((b) => b.onclick = async () => {
        const f = S.friends.find((x) => x.uid === b.dataset.bshf);
        if (!f) return;
        closeModal();
        for (const s of sel) {
          await CL.sendDirectMessage(f, { type: "song", text: `Canción: ${s.title}`, song: serializeSharedSong(s) }).catch(() => {});
        }
        S.multiSelect = false; S.selectedIds.clear(); renderSongsList();
        toast(`✓ ${sel.length} enviadas a ${f.displayName || f.username}`);
      });
      box.querySelector("#bshExport").onclick = () => {
        const raw = JSON.stringify({ app: "live-stage", songs: sel, exportedAt: new Date().toISOString() }, null, 2);
        const fn = `live-stage-seleccion-${sel.length}.json`;
        if (HAS_ANDROID && typeof ANDROID.shareTextFile === "function") ANDROID.shareTextFile(fn, "application/json", raw);
        else downloadText(fn, raw);
        closeModal();
        S.multiSelect = false; S.selectedIds.clear(); renderSongsList();
        toast(`↗ Exportadas ${sel.length} canciones`);
      };
    });
  });
  $("batchTag").addEventListener("click", () => {
    const ids = [...S.selectedIds];
    if (!ids.length) return toast("Seleccioná al menos una canción");
    const existingTags = [...new Set(["WORSHIP", "ADORACIÓN", "JÚBILO", "HIMNOS", ...S.songs.map((s) => (s.setlist || "").trim()).filter(Boolean)])].slice(0, 12);
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="btgCl">✕</button><strong>Etiqueta para ${ids.length} ${ids.length === 1 ? "canción" : "canciones"}</strong><span></span></div>
      <input type="text" class="os-input" id="btgInput" placeholder="Nueva etiqueta (ej: Domingo, Adoración)...">
      <div class="os-row" style="flex-wrap:wrap;gap:6px;">
        ${existingTags.map((t) => `<button type="button" class="os-btn os-btn-sm" data-btgpick="${esc(t)}">${esc(t)}</button>`).join("")}
      </div>
      <button type="button" class="os-btn os-btn-primary" id="btgSave" style="width:100%;height:44px;border-radius:14px;">✓ Aplicar etiqueta</button>
    `, (box) => {
      const applyTag = (tagVal) => {
        const tag = String(tagVal || "").trim();
        if (!tag) return toast("Escribí o elegí una etiqueta", true);
        S.songs.forEach((s) => { if (ids.includes(s.id)) s.setlist = tag; });
        persistSongs();
        closeModal();
        S.multiSelect = false; S.selectedIds.clear();
        renderSongsList(); renderHome();
        toast(`✓ Etiqueta "${tag}" aplicada a ${ids.length} canciones`);
      };
      box.querySelector("#btgCl").onclick = closeModal;
      box.querySelectorAll("[data-btgpick]").forEach((b) => b.onclick = () => applyTag(b.dataset.btgpick));
      box.querySelector("#btgSave").onclick = () => applyTag(box.querySelector("#btgInput").value);
    });
  });
  $("batchDelete").addEventListener("click", async () => {
    const ids = [...S.selectedIds];
    if (!ids.length) return toast("Seleccioná al menos una canción");
    const ok = await confirmSheet("Eliminar canciones", `¿Eliminar ${ids.length} ${ids.length === 1 ? "canción seleccionada" : "canciones seleccionadas"} de tu biblioteca?`, "Eliminar", true);
    if (!ok) return;
    S.songs = S.songs.filter((s) => !ids.includes(s.id));
    persistSongs();
    S.multiSelect = false; S.selectedIds.clear();
    renderSongsList(); renderHome();
    toast(`Eliminadas ${ids.length} canciones`);
  });
  $("batchAddEvent").addEventListener("click", () => {
    const ids = [...S.selectedIds];
    if (!ids.length) return toast("Seleccioná al menos una canción");
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="baCl">✕</button><strong>Añadir ${ids.length} a un Evento</strong><span></span></div>
      <div class="os-group">
        ${S.events.map((ev) => `<button type="button" class="os-row-item" data-baev="${esc(ev.id)}"><span class="os-row-left">${ico("calendar")}<span>${esc(ev.name)}</span></span><span class="os-muted">${(ev.songIds || []).length} temas ›</span></button>`).join("")}
        <button type="button" class="os-row-item" id="baNewEv"><span class="os-row-left" style="color:var(--accent);font-weight:800;">${ico("plus")}<span>Crear nuevo evento con estas ${ids.length} canciones</span></span></button>
      </div>
    `, (box) => {
      box.querySelector("#baCl").onclick = closeModal;
      box.querySelectorAll("[data-baev]").forEach((b) => b.onclick = () => {
        const ev = S.events.find((x) => x.id === b.dataset.baev);
        if (!ev) return;
        ev.songIds = Array.from(new Set([...(ev.songIds || []), ...ids]));
        persistEvents();
        closeModal();
        S.multiSelect = false; S.selectedIds.clear();
        renderSongsList(); renderEvents();
        toast(`✓ Añadidas a "${ev.name}"`);
      });
      box.querySelector("#baNewEv").onclick = () => {
        const name = prompt("Nombre del nuevo evento / setlist:", "Servicio Domingo");
        if (!name || !name.trim()) return;
        const ev = { id: "ev_" + Date.now(), name: name.trim(), date: new Date().toISOString().slice(0, 10), time: "19:00", songIds: ids };
        S.events.unshift(ev);
        persistEvents();
        closeModal();
        S.multiSelect = false; S.selectedIds.clear();
        renderSongsList(); renderEvents(); renderHome();
        toast(`✓ Evento "${ev.name}" creado con ${ids.length} temas`);
      };
    });
  });

  /* ==================== SMART INTERNET SONG SEARCH (SMARTCHORD INSPIRED) ==================== */
  const WS_SITES = [
    { id: "", label: "Todos los sitios (-)" },
    { id: "lacuerda.net", label: "lacuerda.net (Español)" },
    { id: "cifraclub.com", label: "www.cifraclub.com" },
    { id: "acordesweb.com", label: "www.acordesweb.com" },
    { id: "ultimate-guitar.com", label: "www.ultimate-guitar.com" },
    { id: "cifras.com.br", label: "www.cifras.com.br" },
    { id: "e-chords.com", label: "www.e-chords.com" },
    { id: "chordie.com", label: "www.chordie.com" },
    { id: "azchords.com", label: "www.azchords.com" },
    { id: "tabs4acoustic.com", label: "www.tabs4acoustic.com" },
    { id: "guitartabs.cc", label: "www.guitartabs.cc" },
    { id: "guitaretab.com", label: "www.guitaretab.com" },
    { id: "guitartabsexplorer.com", label: "www.guitartabsexplorer.com" },
    { id: "chords-and-tabs.net", label: "www.chords-and-tabs.net" },
    { id: "bigbasstabs.com", label: "www.bigbasstabs.com" },
    { id: "mandotabs.com", label: "www.mandotabs.com" },
    { id: "amdm.ru", label: "www.amdm.ru" },
  ];
  const WS_TYPES = [
    { id: "chords", label: "Chords (Acordes)", kw: "acordes letra" },
    { id: "chordpro", label: "ChordPro", kw: "chordpro chords" },
    { id: "tab", label: "TAB (Tablatura)", kw: "tab guitar" },
  ];
  const WS_ENGINES = [
    { id: "google", label: "Google", url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
    { id: "duckduckgo", label: "DuckDuckGo", url: (q) => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
    { id: "bing", label: "Bing", url: (q) => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
  ];

  function buildWebSearchUrl(rawQuery, siteOverride = null) {
    const q = String(rawQuery || "").trim();
    if (/^https?:\/\//i.test(q)) return q;
    const typeObj = WS_TYPES.find((t) => t.id === prefs.wsType) || WS_TYPES[0];
    const site = siteOverride !== null ? siteOverride : (prefs.wsSite || "");
    const excl = prefs.wsExclude || "";
    const parts = [q || "alabanza adoración", typeObj.kw];
    if (site) parts.push(`site:${site}`);
    if (excl && excl !== site) parts.push(`-site:${excl}`);
    const eng = WS_ENGINES.find((e) => e.id === prefs.wsEngine) || WS_ENGINES[0];
    return eng.url(parts.join(" "));
  }

  function renderWebSearchUi() {
    const typeLbl = (WS_TYPES.find((t) => t.id === prefs.wsType) || WS_TYPES[0]).label.split(" ")[0];
    const engLbl = (WS_ENGINES.find((e) => e.id === prefs.wsEngine) || WS_ENGINES[0]).label;
    const chips = $("wsActiveChips");
    chips.innerHTML = `
      <button type="button" class="os-tool-chip active" data-wsc="type">Tipo: ${esc(typeLbl)}</button>
      <button type="button" class="os-tool-chip ${prefs.wsSite ? "active" : ""}" data-wsc="site">Sitio: ${esc(prefs.wsSite || "Todos")}</button>
      ${prefs.wsExclude ? `<button type="button" class="os-tool-chip" data-wsc="excl">Excluir: ${esc(prefs.wsExclude)}</button>` : ""}
      <button type="button" class="os-tool-chip" data-wsc="eng">Motor: ${esc(engLbl)}</button>
    `;
    chips.querySelectorAll("[data-wsc]").forEach((b) => b.onclick = () => openWebSearchSettingsModal(b.dataset.wsc));

    const quickArtists = $("wsQuickArtists");
    if (quickArtists) {
      const artists = [
        "En Espíritu y En Verdad",
        "Miel San Marcos",
        "Hillsong en Español",
        "Un Corazón",
        "Marco Barrientos",
        "Christine D'Clario",
        "Rojo",
        "Marcos Witt",
        "Elevation Español",
        "Barak",
        "Generación 12",
        "Danilo Montero",
        "Jesús Adrián Romero",
        "Montesanto",
        "Averly Morillo",
        "Maverick City",
      ];
      quickArtists.innerHTML = artists
        .map((a) => `<button type="button" class="os-tool-chip" data-wsa="${esc(a)}">${ico("music")} <span>${esc(a)}</span></button>`)
        .join("");
      quickArtists.querySelectorAll("[data-wsa]").forEach((b) => b.onclick = () => {
        haptic();
        $("wsQueryInput").value = b.dataset.wsa;
        launchSmartWebSearch(b.dataset.wsa);
      });
    }

    const quick = $("wsQuickSites");
    const popular = [
      { id: "lacuerda.net", name: "LaCuerda" },
      { id: "cifraclub.com", name: "CifraClub" },
      { id: "worshiptogether.com", name: "WorshipTogether" },
      { id: "praisecharts.com", name: "PraiseCharts" },
      { id: "acordesweb.com", name: "AcordesWeb" },
      { id: "ultimate-guitar.com", name: "Ultimate Guitar" },
      { id: "cifras.com.br", name: "Cifras.com.br" },
    ];
    quick.innerHTML = popular.map((p) => `<button type="button" class="os-tool-chip" data-wsq="${esc(p.id)}">${ico("search")} <span>${esc(p.name)}</span></button>`).join("");
    quick.querySelectorAll("[data-wsq]").forEach((b) => b.onclick = () => launchSmartWebSearch($("wsQueryInput").value, b.dataset.wsq));

    const rec = Array.isArray(prefs.wsRecent) ? prefs.wsRecent.slice(0, 6) : [];
    $("wsRecentLbl").classList.toggle("hidden", !rec.length);
    $("wsRecentList").classList.toggle("hidden", !rec.length);
    if (rec.length) {
      $("wsRecentList").innerHTML = rec.map((r) => `<button type="button" class="os-row-item" data-wsr="${esc(r)}"><span class="os-row-left">${ico("clock")}<span>${esc(r)}</span></span><span class="os-row-right">Buscar ›</span></button>`).join("");
      $("wsRecentList").querySelectorAll("[data-wsr]").forEach((b) => b.onclick = () => {
        $("wsQueryInput").value = b.dataset.wsr;
        launchSmartWebSearch(b.dataset.wsr);
      });
    }
  }

  function openWebSearchSettingsModal(focusSection = "") {
    const pickRadio = (title, sub, items, currentVal, onPick) => {
      openModal(`
        <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="wrCl">✕</button><strong>${esc(title)}</strong><span></span></div>
        <div class="os-muted" style="font-size:12.5px;">${esc(sub)}</div>
        <div class="os-group" style="max-height:54dvh;overflow-y:auto;">
          ${items.map((it) => `<button type="button" class="os-row-item" data-wrv="${esc(it.id)}"><span>${esc(it.label)}</span><span style="color:var(--accent);font-weight:900;">${it.id === currentVal ? "●" : "○"}</span></button>`).join("")}
        </div>
      `, (box) => {
        box.querySelector("#wrCl").onclick = () => openWebSearchSettingsModal();
        box.querySelectorAll("[data-wrv]").forEach((b) => b.onclick = () => { onPick(b.dataset.wrv); applyPrefs(); renderWebSearchUi(); openWebSearchSettingsModal(); });
      });
    };

    if (focusSection === "type") return pickRadio("Tipo de contenido", "Limitá tu búsqueda a un tipo de canción en particular", WS_TYPES, prefs.wsType, (v) => { prefs.wsType = v; });
    if (focusSection === "site") return pickRadio("Página de acorde", "Limitá tu búsqueda a un sitio concreto de acordes", WS_SITES, prefs.wsSite, (v) => { prefs.wsSite = v; });
    if (focusSection === "excl") return pickRadio("Exclusión de página", "Excluí un sitio web de los resultados de búsqueda", WS_SITES, prefs.wsExclude, (v) => { prefs.wsExclude = v; });
    if (focusSection === "eng") return pickRadio("Buscador", "Elegí el motor de búsqueda para encontrar acordes", WS_ENGINES, prefs.wsEngine, (v) => { prefs.wsEngine = v; });

    const typeLbl = (WS_TYPES.find((t) => t.id === prefs.wsType) || WS_TYPES[0]).label;
    const engLbl = (WS_ENGINES.find((e) => e.id === prefs.wsEngine) || WS_ENGINES[0]).label;
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="wssCl">✕</button><strong>Ajustes de búsqueda</strong><span></span></div>
      <div class="os-group">
        <button type="button" class="os-row-item" id="wssType">
          <div><div>Tipo de contenido</div><div class="os-muted" style="font-size:12px;">Acordes, ChordPro o TAB</div></div>
          <span style="color:var(--accent);font-weight:800;">${esc(typeLbl.split(" ")[0])} ›</span>
        </button>
        <button type="button" class="os-row-item" id="wssSite">
          <div><div>Página de acorde</div><div class="os-muted" style="font-size:12px;">Limitar a un sitio específico</div></div>
          <span style="color:var(--accent);font-weight:800;">${esc(prefs.wsSite || "-")} ›</span>
        </button>
        <button type="button" class="os-row-item" id="wssExcl">
          <div><div>Exclusión de página</div><div class="os-muted" style="font-size:12px;">Ocultar un sitio de los resultados</div></div>
          <span style="color:var(--accent);font-weight:800;">${esc(prefs.wsExclude || "-")} ›</span>
        </button>
        <button type="button" class="os-row-item" id="wssEng">
          <div><div>Buscador</div><div class="os-muted" style="font-size:12px;">Google, DuckDuckGo o Bing</div></div>
          <span style="color:var(--accent);font-weight:800;">${esc(engLbl)} ›</span>
        </button>
        <div class="os-row-item" style="cursor:default;">
          <div><div>Mostrar dirección de internet</div><div class="os-muted" style="font-size:12px;">Ver URL activa en el navegador</div></div>
          <button type="button" class="os-switch ${prefs.wsShowUrl ? "on" : ""}" id="wssUrlSw"></button>
        </div>
      </div>
      <button type="button" class="os-btn os-btn-primary" id="wssDone" style="width:100%;">Cerrar</button>
    `, (box) => {
      box.querySelector("#wssCl").onclick = closeModal;
      box.querySelector("#wssDone").onclick = closeModal;
      box.querySelector("#wssType").onclick = () => openWebSearchSettingsModal("type");
      box.querySelector("#wssSite").onclick = () => openWebSearchSettingsModal("site");
      box.querySelector("#wssExcl").onclick = () => openWebSearchSettingsModal("excl");
      box.querySelector("#wssEng").onclick = () => openWebSearchSettingsModal("eng");
      box.querySelector("#wssUrlSw").onclick = (e) => {
        prefs.wsShowUrl = !prefs.wsShowUrl;
        e.currentTarget.classList.toggle("on", prefs.wsShowUrl);
        applyPrefs();
      };
    });
  }

  function launchSmartWebSearch(rawQuery, siteOverride = null) {
    const q = String(rawQuery || "").trim();
    if (q) {
      const rec = Array.isArray(prefs.wsRecent) ? prefs.wsRecent.filter((x) => x.toLowerCase() !== q.toLowerCase()) : [];
      rec.unshift(q);
      prefs.wsRecent = rec.slice(0, 8);
      applyPrefs();
      renderWebSearchUi();
    }
    const url = buildWebSearchUrl(q, siteOverride);
    if (HAS_ANDROID && typeof ANDROID.openSongWebBrowser === "function") {
      if (typeof ANDROID.setSongWebShowUrl === "function") ANDROID.setSongWebShowUrl(!!prefs.wsShowUrl);
      ANDROID.openSongWebBrowser(url, true);
    } else {
      window.open(url, "_blank");
    }
  }

  function openWebImporter(prefill = "") {
    if (prefill) $("wsQueryInput").value = prefill;
    renderWebSearchUi();
    $("ovWebSearch").classList.remove("hidden");
    setTimeout(() => $("wsQueryInput").focus(), 120);
  }

  $("wsBtnBack").addEventListener("click", () => closeElAnim($("ovWebSearch")));
  $("wsBtnSettingsTop").addEventListener("click", () => openWebSearchSettingsModal());
  $("wsBtnSettingsBot").addEventListener("click", () => openWebSearchSettingsModal());
  $("wsBtnClear").addEventListener("click", () => { $("wsQueryInput").value = ""; $("wsQueryInput").focus(); });
  $("wsBtnRun").addEventListener("click", () => launchSmartWebSearch($("wsQueryInput").value));
  $("wsQueryInput").addEventListener("keydown", (e) => { if (e.key === "Enter") launchSmartWebSearch($("wsQueryInput").value); });

  window.__onWebSongImported = (obj) => {
    if (!obj || !obj.body) return;
    let rawDecoded = decodeHtmlEntities(obj.body);

    // Extract Capo / BPM / Key metadata from common web chord headers before cleaning
    let detCapo = Number(obj.capo) || 0;
    const mCapo = rawDecoded.match(/(?:capo(?:traste)?|cejilla)\s*(?:en\s*(?:el\s*)?(?:traste|casa)?)?\s*:?\s*(\d{1,2})/i);
    if (!detCapo && mCapo) detCapo = Math.min(11, Math.max(0, parseInt(mCapo[1], 10) || 0));
    let detBpm = Number(obj.bpm) || 0;
    const mBpm = rawDecoded.match(/(?:bpm|tempo)\s*:?\s*(\d{2,3})/i);
    if (!detBpm && mBpm) {
      const b = parseInt(mBpm[1], 10);
      if (b >= 40 && b <= 220) detBpm = b;
    }
    const mKeyHdr = rawDecoded.match(/^\s*(?:tom|tono|key|tonalidad)\s*:\s*([A-G][#b]?m?)\b/im);

    // Strip site boilerplate headers/footers & stray transcriber emails
    rawDecoded = rawDecoded
      .split(/\r?\n/)
      .filter((ln) => !/^\s*(?:tom|tono|key|tonalidad|afina[cç][aã]o|tuning|capo(?:traste)?|cejilla|bpm|tempo)\s*:/i.test(ln))
      .filter((ln) => !/(?:cifraclub\.com|lacuerda\.net|ultimate-guitar\.com|acordesweb\.com|enviada\s+por|transcripci[oó]n\s+por|@[a-z0-9.-]+\.[a-z]{2,})/i.test(ln))
      .join("\n");

    const cleanBody = SE ? SE.cleanAndAlignChords(rawDecoded) : rawDecoded.trim();
    const detKey = String(obj.key || (mKeyHdr ? mKeyHdr[1] : "") || "").trim() || (SE ? SE.detectKeyFromText(cleanBody) : "G");
    const quality = (SE && typeof SE.analyzeSongQuality === "function") ? SE.analyzeSongQuality(cleanBody) : null;

    let titleVal = decodeHtmlEntities(String(obj.title || "Canción importada").trim())
      .replace(/\s*[-|–—]\s*(?:Acordes|Cifra|Chords|Letra|Tablatura|Tab|Cifra\s*Club|LaCuerda(?:\.net)?|Ultimate\s*Guitar|Letras\.com|AcordesWeb|WorshipTogether|PraiseCharts).*$/i, "")
      .trim();
    let artistVal = decodeHtmlEntities(String(obj.artist || "").trim())
      .replace(/^(?:de|by|artista)\s*:\s*/i, "")
      .trim();
    if (!artistVal && titleVal.includes(" - ")) {
      const pts = titleVal.split(" - ");
      if (pts.length >= 2) { artistVal = pts[0].trim(); titleVal = pts.slice(1).join(" - ").trim(); }
    }
    const normTitle = titleVal.toLowerCase().replace(/[^a-z0-9]+/g, "");
    const dupExists = !!normTitle && S.songs.some((s) => String(s.title || "").toLowerCase().replace(/[^a-z0-9]+/g, "") === normTitle);

    $("ovWebSearch")?.classList.add("hidden");
    const importedDraft = {
      id: "my_" + Date.now(),
      title: titleVal,
      artist: artistVal,
      key: detKey,
      bpm: detBpm || 80,
      meter: "4/4",
      capo: detCapo,
      setlist: "Importadas",
      notes: "",
      fav: false,
      body: cleanBody,
      updatedAt: Date.now(),
    };
    openSongEditor(importedDraft);
    const qScore = quality && Number.isFinite(quality.score) ? ` · Calidad ${Math.round(quality.score)}%` : "";
    const capoTag = detCapo ? ` · Capo ${detCapo}` : "";
    const dupTag = dupExists ? " · Ya tenés este título" : "";
    toast(`✓ Canción lista (${detKey}${capoTag}${qScore}${dupTag}) — revisá y guardá`);
  };

  /* ==================== EXACT ONSTAGE SONG VIEWER ==================== */
  function formatChordDisplay(sym) {
    if (!sym || prefs.notation !== "latin") return sym;
    return String(sym).replace(/\b([A-G])([#b]?)/g, (_, n, acc) => (LATIN_NOTES[n] || n) + acc);
  }

  function classifySection(rawTitle) {
    const clean = String(rawTitle || "").replace(/^\[|\]$/g, "").replace(/:$/, "").trim();
    const mMult = clean.match(/\b(x\s*\d+)\b/i);
    const mult = mMult ? mMult[1].replace(/\s+/g, "").toLowerCase() : "";
    const label = clean.replace(/\b(x\s*\d+)\b/i, "").trim() || "Sección";
    const low = label.toLowerCase();
    if (/^intro/.test(low)) return { label, badge: "IN", color: "var(--sec-in)", mult };
    if (/inst|inter|solo|riff/.test(low)) return { label, badge: "I", color: "var(--sec-in)", mult };
    if (/pre/.test(low)) return { label, badge: "PC", color: "var(--sec-pc)", mult };
    if (/coro|estrib|chorus|refr/.test(low)) return { label, badge: "C", color: "var(--sec-c)", mult };
    if (/puente|bridge/.test(low)) return { label, badge: "P", color: "var(--sec-p)", mult };
    if (/final|outro|coda|tag/.test(low)) return { label, badge: "F", color: "var(--sec-f)", mult };
    return { label, badge: "V", color: "var(--sec-v)", mult };
  }

  function splitBodyIntoSections(body) {
    const lines = String(body || "").split(/\r?\n/);
    const secs = [];
    let cur = null;
    const secRe = /^\s*(?:\[([^\]]{1,40})\]|((?:intro|estrofa|verso|verse|coro|chorus|estribillo|pre[\s-]?coro|pre[\s-]?chorus|puente|bridge|instrumental|interludio|solo|final|outro|coda|tag|refr[aã]o)(?:\s*\d*)?(?:\s*x\s*\d+)?)\s*:?)\s*$/i;
    for (const ln of lines) {
      const m = ln.match(secRe);
      if (m) {
        if (cur && cur.lines.join("\n").trim()) secs.push(cur);
        const raw = (m[1] || m[2] || "").trim();
        cur = { ...classifySection(raw), lines: [] };
      } else {
        if (!cur) cur = { label: "Canción", badge: "V", color: "var(--sec-v)", mult: "", lines: [] };
        cur.lines.push(ln);
      }
    }
    if (cur && cur.lines.join("\n").trim()) secs.push(cur);
    return secs.length ? secs : [{ label: "Letra y Acordes", badge: "V", color: "var(--sec-v)", mult: "", lines: lines }];
  }

  function stopViewerTimers() {
    S.scrolling = false;
    clearInterval(S.scrollTimer); S.scrollTimer = 0;
    clearInterval(S.metroTimer); S.metroTimer = 0;
    $("svBtnAutoScroll")?.classList.remove("active");
    $("anBtnMetro")?.classList.remove("active");
    $("svDockScroll")?.classList.remove("active");
    $("svDockMetro")?.classList.remove("active");
  }

  function openSongViewer(song, opts = {}) {
    stopViewerTimers();
    S.editMode = false;
    S.editDraft = null;
    S.editSections = [];
    S.editStructure = [];
    S.editUndoStack = [];
    S.activeSong = song;
    S.transpose = 0;
    S.capo = Number(song.capo) || 0;
    S.setQueue = Array.isArray(opts.queue) ? opts.queue : [];
    S.setName = opts.setName || "";
    S.annotOpen = false;
    $("svAnnotDock").classList.add("hidden");
    $("svBtnAnnot").classList.remove("active");
    $("ovSongViewer").classList.remove("hidden");
    $("svScrollBody").scrollTop = 0;
    renderSongViewer();
  }

  function gpSlotLabel(idx) {
    if (idx === null || idx === undefined || idx < 0) return "";
    const bank = Math.floor(idx / 4) + 1;
    const lettr = ["A", "B", "C", "D"][idx % 4];
    return `${String(bank).padStart(2, "0")}-${lettr}`;
  }

  function decodeHtmlEntities(str) {
    return String(str || "")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\t/g, "    ");
  }

  function renderSongViewer() {
    const s = S.editMode ? S.editDraft : S.activeSong;
    if (!s || !SE) return;
    const isEd = !!S.editMode;
    $("ovSongViewer").classList.toggle("edit-mode", isEd);
    $("svViewTopLeft")?.classList.toggle("hidden", isEd);
    $("svViewPillbar")?.classList.toggle("hidden", isEd);
    $("svStageDock")?.classList.toggle("hidden", isEd);
    $("svEditTopLeft")?.classList.toggle("hidden", !isEd);
    $("svEditTopRight")?.classList.toggle("hidden", !isEd);
    $("svEditDock")?.classList.toggle("hidden", !isEd);
    if (isEd) {
      $("svAnnotDock")?.classList.add("hidden");
      if ($("svEditUndoBtn")) $("svEditUndoBtn").disabled = !S.editUndoStack.length;
    }

    const cleanBody = decodeHtmlEntities(s.body || "");
    const baseKey = s.key || SE.detectKeyFromText(cleanBody) || "G";
    const shiftVal = isEd ? 0 : S.transpose;
    const capoVal = isEd ? (Number(s.capo) || 0) : S.capo;
    const effKey = SE.transposeChord(baseKey, shiftVal);
    const playKey = SE.transposeChord(baseKey, shiftVal - capoVal);

    const keyTxt = formatChordDisplay(capoVal > 0 ? `${effKey}·C${capoVal}` : effKey);
    $("svBtnKey").textContent = keyTxt;
    $("svDockKeyLbl").textContent = keyTxt;
    if ($("svEdDockKeyLbl")) $("svEdDockKeyLbl").textContent = `Tono: ${formatChordDisplay(effKey)}`;
    $("svDockBpmLbl").textContent = String(Number(s.bpm) || 80);
    $("svDockChords").classList.toggle("active", !!prefs.showDiags);
    $("anBtnDiags")?.classList.toggle("active", !!prefs.showDiags);
    $("svDockScroll").classList.toggle("active", !!S.scrolling);
    $("svBtnAutoScroll")?.classList.toggle("active", !!S.scrolling);
    $("svDockMetro").classList.toggle("active", !!S.metroTimer);
    $("anBtnMetro")?.classList.toggle("active", !!S.metroTimer);
    $("svDockGp200").classList.toggle("hidden", isEd || !prefs.gp200Enabled);
    $("svHeaderMeta").classList.toggle("hidden", !isEd && !prefs.showDetails);
    $("svTitle").textContent = decodeHtmlEntities(s.title || (isEd ? "Nueva canción (tocá para nombrar)" : "Sin título"));
    $("svSubtitle").textContent = `${decodeHtmlEntities(s.artist || "Sin artista")} • ${Number(s.bpm) || 80} BPM${capoVal > 0 ? ` • Capo ${capoVal} (${formatChordDisplay(playKey)})` : ""}`;

    // Favorite heart in viewer header
    const favBtn = $("svBtnFav");
    if (favBtn) {
      favBtn.classList.toggle("fav", !!s.fav);
      favBtn.classList.toggle("hidden", isEd);
    }

    // Optional Hardware & Audio Modules in Song Viewer (GP-200, M-VAVE, Worship Pad)
    const gpRow = $("svGpRow");
    if (gpRow) {
      const anyMod = !isEd && (!!prefs.gp200Enabled || !!prefs.mvaveEnabled || !!prefs.padsEnabled);
      gpRow.classList.toggle("hidden", !anyMod);
      $("svGpChip")?.classList.toggle("hidden", !prefs.gp200Enabled);
      $("svGpOpenEd")?.classList.toggle("hidden", !prefs.gp200Enabled);
      $("svMvaveChip")?.classList.toggle("hidden", !prefs.mvaveEnabled);
      $("svPadChip")?.classList.toggle("hidden", !prefs.padsEnabled);

      if (!isEd && prefs.gp200Enabled) {
        const slTxt = gpSlotLabel(s.gpSlot);
        $("svGpChip").innerHTML = `${ico("sliders")} <span>${slTxt ? `GP-200: ${slTxt}` : "Vincular preset GP-200"}</span>`;
        if (slTxt) {
          try {
            if (HAS_ANDROID && typeof ANDROID.selectGp200PresetSlot === "function") {
              ANDROID.selectGp200PresetSlot(s.gpSlot);
            } else {
              const fw = $("gp200EditorFrame")?.contentWindow;
              if (fw && typeof fw.__selectGpSlot === "function") fw.__selectGpSlot(s.gpSlot);
            }
          } catch {}
        }
      }
      if (!isEd && prefs.mvaveEnabled) {
        const mvSl = Number.isFinite(Number(s.mvSlot)) && Number(s.mvSlot) >= 0 ? Number(s.mvSlot) : -1;
        const mvTxt = mvSl >= 0 ? mvaveSlotLabel(mvSl) : "";
        $("svMvaveChip").innerHTML = `${ico("sliders")} <span>${mvTxt ? `M-VAVE: ${mvTxt}` : "Preset M-VAVE"}</span>`;
        if (mvSl >= 0 && (MVAVE.bleConnected || MVAVE.connected)) {
          mvSelectPreset(mvSl, true);
        }
      }
      if (!isEd && prefs.padsEnabled) {
        const padKey = effKey.replace(/m.*$/i, "").replace(/[^A-G#b]/g, "") || "G";
        const isThisPad = PAD.activeKey === padKey && PAD.playing;
        $("svPadChip").classList.toggle("playing", isThisPad);
        $("svPadChip").dataset.padkey = padKey;
        $("svPadChipLbl").textContent = isThisPad ? `Pad ${formatChordDisplay(padKey)} (ON)` : `Pad: ${formatChordDisplay(padKey)}`;
      }
    }

    // Setlist prev/next
    const hasSet = !isEd && S.setQueue.length > 1;
    $("svSetlistBar").classList.toggle("hidden", !hasSet);
    if (hasSet) {
      const idx = S.setQueue.indexOf(s.id);
      $("svSetlistPos").textContent = `${S.setName ? S.setName + " · " : ""}${idx + 1} / ${S.setQueue.length}`;
      $("svPrevInSet").disabled = idx <= 0;
      $("svNextInSet").disabled = idx >= S.setQueue.length - 1;
    }

    // Redesigned Attractive Arrangement / Stage Notes Card
    const noteTxt = decodeHtmlEntities(s.notes || "").trim();
    const noteEl = $("svStageNote");
    noteEl.classList.toggle("hidden", isEd || !noteTxt);
    if (!isEd && noteTxt) {
      const pts = noteTxt.split(/\r?\n|;\s*/).map((x) => x.trim()).filter(Boolean);
      noteEl.innerHTML = `
        <div class="os-notes-head">
          <span class="os-notes-badge">${ico("sparkles")} Notas del arreglo</span>
          <button type="button" class="os-btn os-btn-sm" id="svEditNoteInline" style="padding:3px 9px;min-height:26px;font-size:11.5px;">${ico("edit")} Editar</button>
        </div>
        <div class="os-notes-list">
          ${pts.map((p) => `<div class="os-notes-item"><span class="os-notes-dot"></span><span>${esc(p)}</span></div>`).join("")}
        </div>
      `;
      noteEl.querySelector("#svEditNoteInline").onclick = () => openSongStageNoteModal();
    }

    let sections;
    if (isEd) {
      const byId = new Map(S.editSections.map((x) => [x.id, x]));
      sections = S.editStructure.map((st, stIdx) => {
        const sec = byId.get(st.secId);
        if (!sec) return null;
        const meta = classifySection(sec.label);
        return {
          ...meta,
          label: sec.label,
          mult: st.mult > 1 ? `x${st.mult}` : "",
          lines: String(sec.text || "").split(/\r?\n/),
          secId: sec.id,
          stIdx,
        };
      }).filter(Boolean);
    } else {
      sections = splitBodyIntoSections(cleanBody);
    }
    const annots = S.annotMap[s.id] || {};

    // Horizontal Roadmap Pills (IN | V x2 | C x2 | I | C x3 | F)
    const rm = $("svRoadmap");
    rm.innerHTML = sections.map((sec, idx) => `
      <button type="button" class="os-rm-pill ${sec.mult ? "has-mult" : ""}" style="--sec-clr:${sec.color};" data-rmidx="${idx}">
        <span class="os-rm-badge">${esc(sec.badge)}</span>
        ${sec.mult ? `<span>${esc(sec.mult)}</span>` : ""}
      </button>
    `).join("");
    rm.querySelectorAll("[data-rmidx]").forEach((b) => b.addEventListener("click", () => {
      const target = $("svSectionsWrap").querySelector(`[data-secidx="${b.dataset.rmidx}"]`);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    }));

    // Helper: render pipe bar-chart lines (|G |D/F# |Em7 |C2 |) as crisp OnStage measure tiles!
    const renderSectionContent = (secLines) => {
      const parts = [];
      let textBuf = [];
      const effViewMode = isEd ? "both" : (prefs.viewMode || "both");
      const effSemitones = isEd ? 0 : S.transpose;
      const effCapo = isEd ? 0 : S.capo;
      const flushText = () => {
        if (!textBuf.length) return;
        const r = SE.renderSongHtml(textBuf.join("\n"), {
          semitones: effSemitones,
          capo: effCapo,
          baseKey,
          viewMode: effViewMode,
        });
        (r.chords || []).forEach((c) => allChords.add(c));
        parts.push(`<div class="os-sheet-block" style="font-size:${prefs.fontSize}px;">${r.html}</div>`);
        textBuf = [];
      };

      const shift = effSemitones - effCapo;
      const useFlats = SE.shouldUseFlats(baseKey, shift, "auto");

      for (const ln of secLines) {
        const tr = ln.trim();
        if (effViewMode !== "lyrics" && tr.startsWith("|") && tr.endsWith("|") && (tr.match(/\|/g) || []).length >= 3) {
          flushText();
          const bars = tr.slice(1, -1).split("|").map((b) => b.trim()).filter(Boolean);
          const cellsHtml = bars.map((bar) => {
            const toks = bar.split(/\s+/).filter(Boolean).map((tok) => {
              if (SE.isChordToken(tok)) {
                const trCh = SE.transposeChord(tok, shift, useFlats);
                allChords.add(trCh);
                return `<button type="button" class="sb-ch" data-chord="${esc(trCh)}">${esc(formatChordDisplay(trCh))}</button>`;
              }
              return `<span class="os-muted">${esc(tok)}</span>`;
            }).join(" ");
            return `<div class="os-bar-cell">${toks}</div>`;
          }).join("");
          parts.push(`<div class="os-bar-row" style="font-size:${prefs.fontSize}px;">${cellsHtml}</div>`);
        } else {
          textBuf.push(ln);
        }
      }
      flushText();
      return parts.join("");
    };

    // Render Section Cards
    const allChords = new Set();
    const wrap = $("svSectionsWrap");
    wrap.innerHTML = "";
    sections.forEach((sec, idx) => {
      const hasContent = sec.lines.join("\n").trim().length > 0;
      const contentHtml = hasContent
        ? renderSectionContent(sec.lines)
        : (isEd ? `<div class="os-edit-empty-sec" data-edtxt="${esc(sec.secId)}">Tocá acá para escribir letra y acordes</div>` : "");
      const isChorusSec = /^(coro|chorus|estribillo|refr[aã]o|pre-?coro)/i.test(sec.label || "");
      const card = document.createElement("div");
      card.className = `os-sec-card${isChorusSec ? " is-chorus-sec" : ""}${prefs.compact ? " compact" : ""}${!isEd && annots[idx]?.hi ? " highlighted" : ""}`;
      card.dataset.secidx = String(idx);
      card.innerHTML = `
        <div class="os-sec-head">
          <span class="os-sec-pill" style="--sec-clr:${sec.color};">${esc(sec.label)}</span>
          ${sec.mult ? `<span class="os-sec-mult" style="--sec-clr:${sec.color};">${esc(sec.mult)}</span>` : ""}
          ${isEd ? `
            <span class="os-sec-edit-tools">
              <button type="button" class="os-sec-edit-btn" data-edaddch="${esc(sec.secId)}">+ Acorde</button>
              <button type="button" class="os-sec-edit-btn" data-edtxt="${esc(sec.secId)}">✎ Texto</button>
              <button type="button" class="os-sec-edit-btn" data-edmenu="${sec.stIdx}" style="padding:4px 8px;">⋮</button>
            </span>` : ""}
        </div>
        ${!isEd && annots[idx]?.note ? `<div class="os-sec-note">${esc(annots[idx].note)}</div>` : ""}
        ${contentHtml}
      `;
      if (prefs.notation === "latin") {
        card.querySelectorAll(".sb-ch[data-chord]").forEach((el) => {
          const orig = el.dataset.chord;
          el.textContent = formatChordDisplay(orig);
        });
      }
      card.querySelectorAll(".sb-ch[data-chord]").forEach((el, chIdx) => el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        haptic();
        if (isEd) {
          openChordPickerModal(sec.secId, chIdx, el.dataset.chord);
        } else {
          showChordPopup(el.dataset.chord);
        }
      }));
      if (isEd) {
        card.querySelectorAll("[data-edtxt]").forEach((b) => b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          haptic();
          openEditSectionTextModal(b.dataset.edtxt);
        }));
        card.querySelectorAll("[data-edaddch]").forEach((b) => b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          haptic();
          openChordPickerModal(b.dataset.edaddch, -1, baseKey || "C");
        }));
        card.querySelectorAll("[data-edmenu]").forEach((b) => b.addEventListener("click", (ev) => {
          ev.stopPropagation();
          haptic();
          const stIdx = Number(b.dataset.edmenu);
          const st = S.editStructure[stIdx];
          const secObj = S.editSections.find((x) => x.id === st?.secId);
          if (!secObj) return;
          showPopMenu(b, [
            { ico: ico("edit"), label: "Renombrar sección", onClick: () => {
              const nl = prompt("Nombre de sección (ej: Intro, Estrofa 1, Coro 1, Puente):", secObj.label);
              if (nl && nl.trim()) {
                pushEditUndo();
                secObj.label = nl.trim();
                renderSongViewer();
              }
            }},
            { ico: ico("plus"), label: "Repetir en orden", onClick: () => {
              pushEditUndo();
              S.editStructure.splice(stIdx + 1, 0, { secId: secObj.id, mult: 1 });
              renderSongViewer();
              toast(`"${secObj.label}" agregada`);
            }},
            { ico: ico("trash"), label: "Quitar sección", onClick: () => {
              pushEditUndo();
              S.editStructure.splice(stIdx, 1);
              if (!S.editStructure.some((x) => x.secId === secObj.id)) {
                S.editSections = S.editSections.filter((x) => x.id !== secObj.id);
              }
              renderSongViewer();
            }},
          ]);
        }));
      }
      wrap.appendChild(card);
    });

    // Multi-instrument chord diagrams strip
    const strip = $("svChordsStrip");
    const showD = !isEd && !!prefs.showDiags && allChords.size > 0 && prefs.viewMode !== "lyrics";
    strip.classList.toggle("hidden", !showD);
    if (showD) {
      const inst = prefs.defInst || "guitar";
      const isP = inst === "piano";
      strip.innerHTML = [...allChords].slice(0, 14).map((ch) => `
        <div class="os-chord-mini" style="min-width:${isP ? "150px" : "86px"};" data-ch="${esc(ch)}">
          <div style="font-weight:800;font-size:12px;color:var(--accent);margin-bottom:2px;">${esc(formatChordDisplay(ch))}</div>
          ${SE.renderInstrumentChordSvg(ch, inst, 0, { compact: true, width: isP ? 140 : 76, height: isP ? 58 : 88 })}
        </div>
      `).join("");
      strip.querySelectorAll("[data-ch]").forEach((el) => el.addEventListener("click", () => showChordPopup(el.dataset.ch)));
    }
  }

  $("svBtnBack").addEventListener("click", () => {
    stopViewerTimers();
    S.annotOpen = false;
    $("svAnnotDock").classList.add("hidden");
    $("svBtnAnnot").classList.remove("active");
    closeElAnim($("ovSongViewer"));
  });
  $("svBtnFav").addEventListener("click", () => {
    if (!S.activeSong) return;
    haptic();
    S.activeSong.fav = !S.activeSong.fav;
    persistSongs();
    renderSongViewer();
    renderSongsList();
    renderHome();
  });
  $("svGpOpenEd").addEventListener("click", () => openGp200Editor());
  $("svGpChip").addEventListener("click", () => {
    if (!S.activeSong) return;
    let opts = `<button type="button" class="os-row-item" data-gps="-1"><span>Sin preset vinculado</span><span>${(S.activeSong.gpSlot ?? -1) < 0 ? "✓" : ""}</span></button>`;
    for (let i = 0; i < 256; i++) {
      opts += `<button type="button" class="os-row-item" data-gps="${i}"><span style="font-family:var(--mono);font-weight:700;">${gpSlotLabel(i)}</span><span>${S.activeSong.gpSlot === i ? "✓" : ""}</span></button>`;
    }
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="gpCl">✕</button><strong>Preset GP-200</strong><span></span></div>
      <div class="os-group" style="max-height:54dvh;overflow-y:auto;">${opts}</div>
    `, (box) => {
      box.querySelector("#gpCl").onclick = closeModal;
      box.querySelectorAll("[data-gps]").forEach((b) => b.onclick = () => {
        S.activeSong.gpSlot = Number(b.dataset.gps);
        persistSongs();
        closeModal();
        renderSongViewer();
        toast(S.activeSong.gpSlot >= 0 ? `✓ Vinculada a GP-200 ${gpSlotLabel(S.activeSong.gpSlot)}` : "Vínculo GP-200 quitado");
      });
    });
  });
  function toggleViewerScroll() {
    if (S.scrolling) {
      S.scrolling = false; clearInterval(S.scrollTimer);
      $("svBtnAutoScroll").classList.remove("active");
      $("svDockScroll").classList.remove("active");
    } else {
      const body = $("svScrollBody");
      if (body && body.scrollTop + body.clientHeight >= body.scrollHeight - 4) body.scrollTop = 0;
      S.scrolling = true;
      $("svBtnAutoScroll").classList.add("active");
      $("svDockScroll").classList.add("active");
      S.scrollTimer = setInterval(() => {
        const b = $("svScrollBody");
        if (!b) return;
        if (b.scrollTop + b.clientHeight >= b.scrollHeight - 2) {
          S.scrolling = false; clearInterval(S.scrollTimer);
          $("svBtnAutoScroll").classList.remove("active");
          $("svDockScroll").classList.remove("active");
          return;
        }
        b.scrollTop += 1;
      }, 45);
    }
  }
  function toggleViewerMetro() {
    if (S.metroTimer) {
      clearInterval(S.metroTimer); S.metroTimer = 0;
      $("anBtnMetro").classList.remove("active");
      $("svDockMetro").classList.remove("active");
      return;
    }
    const bpm = Math.max(40, Math.min(220, Number(S.activeSong?.bpm) || 80));
    let beat = 0;
    $("anBtnMetro").classList.add("active");
    $("svDockMetro").classList.add("active");
    SE.playMetronomeClick(true);
    S.metroTimer = setInterval(() => { beat = (beat + 1) % 4; SE.playMetronomeClick(beat === 0); }, Math.round(60000 / bpm));
    toast(`Metrónomo ${bpm} BPM`);
  }
  $("svBtnAutoScroll").addEventListener("click", toggleViewerScroll);
  $("svDockScroll").addEventListener("click", () => { haptic(); toggleViewerScroll(); });
  $("svDockKey").addEventListener("click", () => { haptic(); openKeySheet(); });
  $("svDockChords").addEventListener("click", () => {
    haptic();
    prefs.showDiags = !prefs.showDiags;
    applyPrefs();
    $("anBtnDiags").classList.toggle("active", prefs.showDiags);
    renderSongViewer();
  });
  $("svDockMetro").addEventListener("click", () => { haptic(); toggleViewerMetro(); });
  $("svDockGp200").addEventListener("click", () => { haptic(); openGp200Editor(); });
  $("svPrevInSet").addEventListener("click", () => {
    const idx = S.setQueue.indexOf(S.activeSong?.id);
    if (idx > 0) {
      const prev = S.songs.find((x) => x.id === S.setQueue[idx - 1]);
      if (prev) openSongViewer(prev, { queue: S.setQueue, setName: S.setName });
    }
  });
  $("svNextInSet").addEventListener("click", () => {
    const idx = S.setQueue.indexOf(S.activeSong?.id);
    if (idx >= 0 && idx < S.setQueue.length - 1) {
      const nxt = S.songs.find((x) => x.id === S.setQueue[idx + 1]);
      if (nxt) openSongViewer(nxt, { queue: S.setQueue, setName: S.setName });
    }
  });

  // Floating Annotation Dock
  $("svBtnAnnot").addEventListener("click", () => {
    S.annotOpen = !S.annotOpen;
    $("svAnnotDock").classList.toggle("hidden", !S.annotOpen);
    $("svBtnAnnot").classList.toggle("active", S.annotOpen);
  });
  $("anBtnClose").addEventListener("click", () => {
    S.annotOpen = false;
    $("svAnnotDock").classList.add("hidden");
    $("svBtnAnnot").classList.remove("active");
  });
  $("anBtnDiags").addEventListener("click", () => {
    prefs.showDiags = !prefs.showDiags;
    applyPrefs();
    $("anBtnDiags").classList.toggle("active", prefs.showDiags);
    renderSongViewer();
  });
  $("anBtnHighlight").addEventListener("click", () => {
    if (!S.activeSong) return;
    const secs = splitBodyIntoSections(S.activeSong.body || "");
    const map = S.annotMap[S.activeSong.id] || {};
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="ahCl">✕</button><strong>Resaltar sección</strong><span></span></div>
      <div class="os-group">
        ${secs.map((sec, i) => `<button type="button" class="os-row-item" data-hi="${i}"><span>${esc(sec.label)}</span><span style="color:var(--accent);">${map[i]?.hi ? "★ Resaltada" : ""}</span></button>`).join("")}
      </div>
    `, (box) => {
      box.querySelector("#ahCl").onclick = closeModal;
      box.querySelectorAll("[data-hi]").forEach((b) => b.onclick = () => {
        const i = Number(b.dataset.hi);
        S.annotMap[S.activeSong.id] = S.annotMap[S.activeSong.id] || {};
        S.annotMap[S.activeSong.id][i] = { ...(S.annotMap[S.activeSong.id][i] || {}), hi: !S.annotMap[S.activeSong.id][i]?.hi };
        saveJson(LS.ANNOT, S.annotMap);
        closeModal();
        renderSongViewer();
      });
    });
  });
  $("anBtnNote").addEventListener("click", () => openSongStageNoteModal());
  $("anBtnMetro").addEventListener("click", toggleViewerMetro);

  /* ==================== BOTTOM SHEET: CAMBIAR TONALIDAD (EXACT ONSTAGE) ==================== */
  function openKeySheet(forEditMode = false) {
    const targetSong = forEditMode ? S.editDraft : S.activeSong;
    if (!targetSong || !SE) return;
    S.keyEditMode = !!forEditMode;
    const baseKey = targetSong.key || SE.detectKeyFromText(targetSong.body || "") || "G";
    const curKey = forEditMode ? baseKey : SE.transposeChord(baseKey, S.transpose);
    const m = curKey.match(/^([A-G])([#b]?)/);
    S.keyDraftNote = m ? m[1] : "G";
    S.keyDraftAcc = m ? (m[2] || "") : "";
    S.keyDraftCapo = forEditMode ? (Number(targetSong.capo) || 0) : S.capo;
    $("skOrigLbl").textContent = forEditMode
      ? `Tonalidad actual: ${formatChordDisplay(baseKey)} (transpone la canción)`
      : `Original ${formatChordDisplay(baseKey)}`;
    renderKeySheetUi(baseKey);
    openElAnim($("shKey"));
  }

  function renderKeySheetUi(baseKey) {
    const ENHARMONIC_FIX = { "E#": ["F", ""], "B#": ["C", ""], "Cb": ["B", ""], "Fb": ["E", ""] };
    const fix = ENHARMONIC_FIX[S.keyDraftNote + S.keyDraftAcc];
    if (fix) { S.keyDraftNote = fix[0]; S.keyDraftAcc = fix[1]; }
    $("skKeyGrid").innerHTML = KEYS_NAT.map((n) => `
      <button type="button" class="${S.keyDraftNote === n ? "active" : ""}" data-kn="${n}">${esc(formatChordDisplay(n))}</button>
    `).join("");
    $("skKeyGrid").querySelectorAll("[data-kn]").forEach((b) => b.onclick = () => { haptic(); S.keyDraftNote = b.dataset.kn; renderKeySheetUi(baseKey); });
    $("skAccSplit").querySelectorAll("[data-acc]").forEach((b) => {
      b.classList.toggle("active", S.keyDraftAcc === b.dataset.acc);
      b.onclick = () => { haptic(); S.keyDraftAcc = S.keyDraftAcc === b.dataset.acc ? "" : b.dataset.acc; renderKeySheetUi(baseKey); };
    });
    const targetRoot = S.keyDraftNote + S.keyDraftAcc;
    const playShape = SE.transposeChord(targetRoot, -S.keyDraftCapo);
    $("skCapoVal").innerHTML = `${S.keyDraftCapo} <span class="os-muted">(${esc(formatChordDisplay(playShape))})</span>`;
  }

  $("svBtnKey").addEventListener("click", () => openKeySheet(false));
  $("skBtnClose").addEventListener("click", () => closeElAnim($("shKey")));
  $("shKey").addEventListener("click", (e) => { if (e.target === $("shKey")) closeElAnim($("shKey")); });
  $("skCapoDown").addEventListener("click", () => { haptic(); S.keyDraftCapo = Math.max(0, S.keyDraftCapo - 1); renderKeySheetUi((S.keyEditMode ? S.editDraft?.key : S.activeSong?.key) || "G"); });
  $("skCapoUp").addEventListener("click", () => { haptic(); S.keyDraftCapo = Math.min(11, S.keyDraftCapo + 1); renderKeySheetUi((S.keyEditMode ? S.editDraft?.key : S.activeSong?.key) || "G"); });
  $("skBtnSave").addEventListener("click", () => {
    const targetSong = S.keyEditMode ? S.editDraft : S.activeSong;
    if (!targetSong || !SE) return;
    const baseKey = targetSong.key || SE.detectKeyFromText(targetSong.body || "") || "G";
    const pOrig = SE.parseChord(baseKey);
    const newRoot = S.keyDraftNote + S.keyDraftAcc;
    const pNew = SE.parseChord(newRoot);
    if (S.keyEditMode) {
      let diff = 0;
      if (pOrig && pNew) {
        diff = (pNew.rootPc - pOrig.rootPc + 12) % 12;
        if (diff > 6) diff -= 12;
      }
      const isMinorOrig = /^([A-G][#b]?)(m(?!aj))/i.test(baseKey);
      const newKeyStr = newRoot + (isMinorOrig ? "m" : "");
      const useFlats = S.keyDraftAcc === "b" || ["F", "Bb", "Eb", "Ab", "Db", "Gb", "Dm", "Gm", "Cm", "Fm", "Bbm"].includes(newKeyStr);
      pushEditUndo();
      if (diff !== 0) {
        S.editSections.forEach((sec) => {
          sec.text = SE.transposeSongBody(sec.text, diff, useFlats);
        });
      }
      S.editDraft.key = newKeyStr;
      S.editDraft.capo = S.keyDraftCapo;
      S.capo = S.keyDraftCapo;
      S.transpose = 0;
      S.keyEditMode = false;
      closeElAnim($("shKey"));
      renderSongViewer();
      toast(`✓ Tonalidad cambiada a ${formatChordDisplay(newKeyStr)}`);
      return;
    }
    if (pOrig && pNew) {
      let diff = (pNew.rootPc - pOrig.rootPc + 12) % 12;
      if (diff > 6) diff -= 12;
      S.transpose = diff;
    }
    S.capo = S.keyDraftCapo;
    closeElAnim($("shKey"));
    renderSongViewer();
  });

  /* ==================== BOTTOM SHEET: PREFERENCIAS DE CANCIÓN ==================== */
  function syncPrefsSheetUi() {
    $("spViewModeSeg").querySelectorAll("[data-vm]").forEach((b) => b.classList.toggle("active", b.dataset.vm === prefs.viewMode));
    $("spChordStyleSeg").querySelectorAll("[data-cs]").forEach((b) => b.classList.toggle("active", b.dataset.cs === (prefs.chordStyle || "pill")));
    const swWrap = $("spChordColors");
    swWrap.innerHTML = CHORD_COLORS.map((c) => `<button type="button" class="os-swatch-btn ${(prefs.chordColor || "#e14b5a") === c.id ? "active" : ""}" data-ccol="${c.id}" title="${esc(c.label)}" style="background:${c.id};"></button>`).join("");
    swWrap.querySelectorAll("[data-ccol]").forEach((b) => b.onclick = () => {
      prefs.chordColor = b.dataset.ccol;
      haptic();
      applyPrefs();
      syncPrefsSheetUi();
    });
    $("spNotationLbl").textContent = prefs.notation === "latin" ? "Latino (Do Re Mi)" : "Americano (C D E)";
    $("spFontVal").textContent = String(prefs.fontSize);
    if ($("spChordFontVal")) $("spChordFontVal").textContent = String(Number(prefs.chordSize) || 14);
    $("spInstLbl").textContent = INST_SHORT[prefs.defInst] || "Guitarra";
    $("spSwDetails").classList.toggle("on", !!prefs.showDetails);
    $("spSwCompact").classList.toggle("on", !!prefs.compact);
    $("spSwDiags").classList.toggle("on", !!prefs.showDiags);
  }
  $("svBtnPrefs").addEventListener("click", () => { syncPrefsSheetUi(); openElAnim($("shPrefs")); });
  $("spBtnClose").addEventListener("click", () => closeElAnim($("shPrefs")));
  $("shPrefs").addEventListener("click", (e) => { if (e.target === $("shPrefs")) closeElAnim($("shPrefs")); });
  $("spViewModeSeg").querySelectorAll("[data-vm]").forEach((b) => b.onclick = () => {
    prefs.viewMode = b.dataset.vm; applyPrefs(); syncPrefsSheetUi(); renderSongViewer();
  });
  $("spChordStyleSeg").querySelectorAll("[data-cs]").forEach((b) => b.onclick = () => {
    prefs.chordStyle = b.dataset.cs; haptic(); applyPrefs(); syncPrefsSheetUi();
  });
  $("spBtnNotation").addEventListener("click", () => {
    prefs.notation = prefs.notation === "latin" ? "american" : "latin";
    applyPrefs(); syncPrefsSheetUi(); renderSongViewer(); renderSongsList();
  });
  $("spFontDown").addEventListener("click", () => { prefs.fontSize = Math.max(11, prefs.fontSize - 1); applyPrefs(); syncPrefsSheetUi(); renderSongViewer(); });
  $("spFontUp").addEventListener("click", () => { prefs.fontSize = Math.min(24, prefs.fontSize + 1); applyPrefs(); syncPrefsSheetUi(); renderSongViewer(); });
  $("spChordFontDown")?.addEventListener("click", () => { prefs.chordSize = Math.max(10, (Number(prefs.chordSize) || 14) - 1); haptic(); applyPrefs(); syncPrefsSheetUi(); });
  $("spChordFontUp")?.addEventListener("click", () => { prefs.chordSize = Math.min(26, (Number(prefs.chordSize) || 14) + 1); haptic(); applyPrefs(); syncPrefsSheetUi(); });
  $("spBtnInst").addEventListener("click", () => { $("shPrefs").classList.add("hidden"); openInstrumentPicker(); });
  $("spSwDetails").addEventListener("click", () => { prefs.showDetails = !prefs.showDetails; applyPrefs(); syncPrefsSheetUi(); renderSongViewer(); });
  $("spSwCompact").addEventListener("click", () => { prefs.compact = !prefs.compact; applyPrefs(); syncPrefsSheetUi(); renderSongViewer(); });
  $("spSwDiags").addEventListener("click", () => { prefs.showDiags = !prefs.showDiags; applyPrefs(); syncPrefsSheetUi(); renderSongViewer(); });
  $("spBtnEditSong").addEventListener("click", () => { $("shPrefs").classList.add("hidden"); openSongEditor(S.activeSong); });
  $("spBtnNotes").addEventListener("click", () => { $("shPrefs").classList.add("hidden"); openSongStageNoteModal(); });
  $("spBtnShareChat").addEventListener("click", () => { $("shPrefs").classList.add("hidden"); openShareSongModal(S.activeSong); });
  $("spBtnExport").addEventListener("click", () => {
    if (!S.activeSong || !SE) return;
    const cho = SE.exportChordPro(S.activeSong);
    const fn = `${(S.activeSong.title || "cancion").replace(/[^a-z0-9]+/gi, "_")}.cho`;
    if (HAS_ANDROID && typeof ANDROID.shareTextFile === "function") ANDROID.shareTextFile(fn, "text/plain", cho);
    else downloadText(fn, cho);
    $("shPrefs").classList.add("hidden");
  });
  $("spBtnDelete").addEventListener("click", async () => {
    if (!S.activeSong) return;
    $("shPrefs").classList.add("hidden");
    const ok = await confirmSheet("Eliminar canción", `¿Querés quitar "${S.activeSong.title}" de tu biblioteca?`, "Eliminar", true);
    if (!ok) return;
    S.songs = S.songs.filter((x) => x.id !== S.activeSong.id);
    persistSongs();
    stopViewerTimers();
    $("ovSongViewer").classList.add("hidden");
    renderSongsList();
    toast("Canción eliminada");
  });

  function openSongStageNoteModal() {
    if (!S.activeSong) return;
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="snCl">✕</button><strong>Notas de escenario</strong><span></span></div>
      <textarea class="os-textarea" id="snText" rows="5" placeholder="Ej: Intro solo piano, puente x3, subimos un tono al final...">${esc(S.activeSong.notes || "")}</textarea>
      <button type="button" class="os-btn os-btn-primary" id="snSave" style="width:100%;">Guardar nota</button>
    `, (box) => {
      box.querySelector("#snCl").onclick = closeModal;
      box.querySelector("#snSave").onclick = () => {
        S.activeSong.notes = box.querySelector("#snText").value.trim();
        persistSongs();
        closeModal();
        renderSongViewer();
        toast("✓ Nota guardada");
      };
    });
  }

  /* ==================== ATTACHMENTS SCREEN (EXACT ONSTAGE) ==================== */
  function renderAttachments() {
    const s = S.activeSong;
    if (!s) return;
    $("attHeaderTitle").textContent = `Adjuntos – ${s.title}`;
    const list = S.attachMap[s.id] || [];
    const wrap = $("attListWrap");
    if (!list.length) {
      wrap.innerHTML = `<div class="os-empty" style="margin-top:40px;">${mascotSvg("files")}<strong>Aún no hay archivos</strong><p>Sube enlaces (YouTube, Spotify, Drive) o notas de arreglo para comenzar</p></div>`;
      return;
    }
    wrap.innerHTML = list.map((it, idx) => `
      <div class="os-card">
        <div class="os-between">
          <div>
            <strong class="os-row" style="gap:6px;">${it.kind === "link" ? ico("link") : ico("fileText")}<span>${esc(it.title)}</span></strong>
            <div class="os-muted" style="word-break:break-all;margin-top:3px;">${esc(it.value)}</div>
          </div>
          <div class="os-row">
            ${it.kind === "link" ? `<button type="button" class="os-btn os-btn-primary os-btn-sm" data-aopen="${idx}">Abrir</button>` : ""}
            <button type="button" class="os-btn os-btn-sm" data-adel="${idx}">✕</button>
          </div>
        </div>
      </div>
    `).join("");
    wrap.querySelectorAll("[data-aopen]").forEach((b) => b.onclick = () => {
      const u = list[Number(b.dataset.aopen)]?.value;
      if (!u) return;
      if (HAS_ANDROID && typeof ANDROID.openExternalUrl === "function") ANDROID.openExternalUrl(u);
      else window.open(u, "_blank");
    });
    wrap.querySelectorAll("[data-adel]").forEach((b) => b.onclick = () => {
      list.splice(Number(b.dataset.adel), 1);
      S.attachMap[s.id] = list;
      saveJson(LS.ATTACH, S.attachMap);
      renderAttachments();
    });
  }
  $("svBtnAttach").addEventListener("click", () => { renderAttachments(); $("ovAttachments").classList.remove("hidden"); });
  $("attBtnBack").addEventListener("click", () => closeElAnim($("ovAttachments")));
  $("attBtnNew").addEventListener("click", (e) => {
    e.stopPropagation();
    showPopMenu(e.currentTarget, [
      { ico: ico("link"), label: "Añadir Enlace", onClick: () => openAddAttachmentModal("link") },
      { ico: ico("fileText"), label: "Añadir Nota / Arreglo", onClick: () => openAddAttachmentModal("note") },
    ]);
  });

  function openAddAttachmentModal(kind) {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="aaCl">✕</button><strong>${kind === "link" ? "Añadir Enlace" : "Añadir Nota"}</strong><span></span></div>
      <input type="text" class="os-input" id="aaTitle" placeholder="${kind === "link" ? "Ej: Referencia YouTube / Multitrack" : "Ej: Corte de batería"}">
      <input type="${kind === "link" ? "url" : "text"}" class="os-input" id="aaVal" placeholder="${kind === "link" ? "https://youtube.com/..." : "Detalles del arreglo..."}">
      <button type="button" class="os-btn os-btn-primary" id="aaSave" style="width:100%;">Guardar</button>
    `, (box) => {
      box.querySelector("#aaCl").onclick = closeModal;
      box.querySelector("#aaSave").onclick = () => {
        const title = box.querySelector("#aaTitle").value.trim();
        const value = box.querySelector("#aaVal").value.trim();
        if (!value) return toast("Completá el contenido", true);
        S.attachMap[S.activeSong.id] = S.attachMap[S.activeSong.id] || [];
        S.attachMap[S.activeSong.id].unshift({ kind, title: title || (kind === "link" ? "Enlace" : "Nota"), value });
        saveJson(LS.ATTACH, S.attachMap);
        closeModal();
        renderAttachments();
        toast("✓ Guardado");
      };
    });
  }

  /* ==================== ONSTAGE 3-TAB SONG EDITOR (DETALLES | CONTENIDO | ESTRUCTURA + VISTA PREVIA) ==================== */
  const SE_DRAFT = { song: null, tab: "details", sections: [], structure: [] };
  const SE_SEC_PRESETS = [
    { label: "Intro", code: "IN", color: "var(--sec-in)" },
    { label: "Estrofa 1", code: "V1", color: "var(--sec-v)" },
    { label: "Pre-coro 1", code: "PC1", color: "var(--sec-pc)" },
    { label: "Coro 1", code: "C1", color: "var(--sec-c)" },
    { label: "Estrofa 2", code: "V2", color: "var(--sec-v)" },
    { label: "Pre-coro 2", code: "PC2", color: "var(--sec-pc)" },
    { label: "Coro 2", code: "C2", color: "var(--sec-c)" },
    { label: "Puente", code: "P", color: "var(--sec-p)" },
    { label: "Instrumental", code: "I", color: "var(--sec-in)" },
    { label: "Final", code: "F", color: "var(--sec-f)" },
  ];

  function sectionStyle(rawLabel) {
    const c = classifySection(rawLabel);
    const numM = String(c.label || "").match(/\b(\d+)\b/);
    const num = numM ? numM[1] : "";
    const code = (c.badge === "IN" || c.badge === "F" || !num) ? c.badge : (c.badge + num);
    return { label: c.label, code, badge: code, color: c.color, mult: c.mult };
  }

  function seHighlightInlineChords(txt) {
    return esc(txt || "").replace(/(\[[^\]]+\])/g, '<span class="se-ch-hl">$1</span>');
  }

  function seBuildBodyFromDraft() {
    const out = [];
    const byId = new Map(SE_DRAFT.sections.map((x) => [x.id, x]));
    const list = SE_DRAFT.structure.length ? SE_DRAFT.structure : SE_DRAFT.sections.map((x) => ({ secId: x.id, mult: 1 }));
    list.forEach((item) => {
      const sec = byId.get(item.secId);
      if (!sec) return;
      const multTxt = item.mult > 1 ? ` x${item.mult}` : "";
      out.push(`[${sec.label}${multTxt}]\n${(sec.text || "").trim()}`);
    });
    return out.join("\n\n").trim();
  }

  function autoResizeTextarea(ta) {
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.max(90, ta.scrollHeight + 4) + "px";
  }

  function renderSongEditorContent() {
    const wrap = $("seSectionsWrap");
    if (!wrap) return;
    wrap.innerHTML = SE_DRAFT.sections.map((sec, idx) => {
      const meta = sectionStyle(sec.label);
      return `
        <div class="se-sec-card" data-seidx="${idx}">
          <div class="os-between">
            <span class="os-sec-pill" style="--sec-clr:${meta.color};">${esc(sec.label)}</span>
            <div class="os-row" style="gap:4px;">
              <button type="button" class="os-btn os-btn-sm" data-sech="${idx}" style="padding:4px 8px;min-height:28px;font-size:11px;">+[Acorde]</button>
              <button type="button" class="os-circle-btn" data-semenu="${idx}" style="width:30px;height:30px;background:transparent;">⋮</button>
            </div>
          </div>
          <textarea class="se-sec-textarea" data-setxt="${idx}" placeholder="Escribí letra y acordes (ej: El cielo hoy[Am] / Está carga[F]do)">${esc(sec.text)}</textarea>
        </div>`;
    }).join("");

    wrap.querySelectorAll("[data-setxt]").forEach((ta) => {
      autoResizeTextarea(ta);
      ta.addEventListener("input", () => {
        const i = Number(ta.dataset.setxt);
        if (SE_DRAFT.sections[i]) {
          SE_DRAFT.sections[i].text = ta.value;
        }
        autoResizeTextarea(ta);
      });
    });
    wrap.querySelectorAll("[data-sech]").forEach((btn) => btn.onclick = () => {
      const i = Number(btn.dataset.sech);
      const ta = wrap.querySelector(`[data-setxt="${i}"]`);
      if (!ta) return;
      const ch = prompt("Acorde a insertar (ej: Am, F, G/B):", $("seKey").value || "G");
      if (!ch) return;
      const pos = ta.selectionStart ?? ta.value.length;
      const ins = `[${ch.trim()}]`;
      ta.value = ta.value.slice(0, pos) + ins + ta.value.slice(pos);
      SE_DRAFT.sections[i].text = ta.value;
      autoResizeTextarea(ta);
      ta.focus();
    });
    wrap.querySelectorAll("[data-semenu]").forEach((btn) => btn.onclick = (e) => {
      e.stopPropagation();
      const i = Number(btn.dataset.semenu);
      const sec = SE_DRAFT.sections[i];
      if (!sec) return;
      showPopMenu(btn, [
        { ico: ico("edit"), label: "Renombrar sección", onClick: () => {
          const nl = prompt("Nombre de sección (ej: Estrofa 1, Coro 1, Puente):", sec.label);
          if (nl && nl.trim()) { sec.label = nl.trim(); renderSongEditorContent(); renderSongEditorStructure(); }
        }},
        { ico: ico("plus"), label: "Duplicar en estructura", onClick: () => {
          SE_DRAFT.structure.push({ secId: sec.id, mult: 1 });
          toast(`"${sec.label}" agregada a la estructura`);
        }},
        { ico: ico("trash"), label: "Eliminar sección", onClick: () => {
          SE_DRAFT.sections.splice(i, 1);
          SE_DRAFT.structure = SE_DRAFT.structure.filter((x) => x.secId !== sec.id);
          renderSongEditorContent(); renderSongEditorStructure();
        }},
      ]);
    });
  }

  function renderSongEditorStructure() {
    const list = $("seStructureList");
    if (!list) return;
    const byId = new Map(SE_DRAFT.sections.map((x) => [x.id, x]));
    list.innerHTML = SE_DRAFT.structure.map((st, idx) => {
      const sec = byId.get(st.secId);
      if (!sec) return "";
      const meta = sectionStyle(sec.label);
      return `
        <div class="se-struct-row">
          <div class="os-row" style="gap:10px;min-width:0;flex:1;">
            <div class="os-row" style="gap:2px;flex-direction:column;">
              <button type="button" data-stmv="-1" data-sti="${idx}" style="border:none;background:transparent;color:var(--muted);font-size:11px;cursor:pointer;padding:0 4px;">▲</button>
              <button type="button" data-stmv="1" data-sti="${idx}" style="border:none;background:transparent;color:var(--muted);font-size:11px;cursor:pointer;padding:0 4px;">▼</button>
            </div>
            <span class="se-ring-badge" style="--ring-c:${meta.color};">${esc(meta.code)}</span>
            <strong style="font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sec.label)}</strong>
          </div>
          <div class="os-row" style="gap:6px;flex-shrink:0;">
            <div class="se-mult-pill">
              <button type="button" data-stmul="-1" data-sti="${idx}">−</button>
              <strong style="font-family:var(--mono);font-size:12.5px;min-width:22px;text-align:center;">×${st.mult}</strong>
              <button type="button" data-stmul="1" data-sti="${idx}">+</button>
            </div>
            <button type="button" data-stdel="${idx}" style="border:none;background:transparent;color:var(--muted);font-size:14px;cursor:pointer;padding:4px;">✕</button>
          </div>
        </div>`;
    }).join("") || `<div class="os-row-item os-muted">Sin secciones en la estructura</div>`;

    list.querySelectorAll("[data-stmv]").forEach((b) => b.onclick = () => {
      const i = Number(b.dataset.sti), d = Number(b.dataset.stmv), j = i + d;
      if (j < 0 || j >= SE_DRAFT.structure.length) return;
      const tmp = SE_DRAFT.structure[i]; SE_DRAFT.structure[i] = SE_DRAFT.structure[j]; SE_DRAFT.structure[j] = tmp;
      haptic(); renderSongEditorStructure();
    });
    list.querySelectorAll("[data-stmul]").forEach((b) => b.onclick = () => {
      const i = Number(b.dataset.sti), d = Number(b.dataset.stmul);
      const st = SE_DRAFT.structure[i]; if (!st) return;
      st.mult = Math.max(1, Math.min(8, (st.mult || 1) + d));
      haptic(); renderSongEditorStructure();
    });
    list.querySelectorAll("[data-stdel]").forEach((b) => b.onclick = () => {
      SE_DRAFT.structure.splice(Number(b.dataset.stdel), 1);
      haptic(); renderSongEditorStructure();
    });
  }

  function setSongEditorTab(tab) {
    SE_DRAFT.tab = tab;
    $("seTabs").querySelectorAll("[data-setab]").forEach((b) => b.classList.toggle("active", b.dataset.setab === tab));
    ["details", "content", "structure"].forEach((k) => {
      const p = $(`sePane-${k}`);
      p.classList.toggle("hidden", k !== tab);
      if (k === tab) animatePane(p);
    });
    $("seBtnPreview").classList.toggle("hidden", tab === "details");
    if (tab === "content") renderSongEditorContent();
    if (tab === "structure") renderSongEditorStructure();
  }

  function pushEditUndo() {
    if (!S.editMode || !S.editDraft) return;
    S.editUndoStack.push({
      key: S.editDraft.key,
      capo: S.editDraft.capo,
      title: S.editDraft.title,
      artist: S.editDraft.artist,
      bpm: S.editDraft.bpm,
      meter: S.editDraft.meter,
      setlist: S.editDraft.setlist,
      sections: S.editSections.map((x) => ({ ...x })),
      structure: S.editStructure.map((x) => ({ ...x })),
    });
    if (S.editUndoStack.length > 35) S.editUndoStack.shift();
  }

  function buildBodyFromEditDraft() {
    const out = [];
    const byId = new Map(S.editSections.map((x) => [x.id, x]));
    const list = S.editStructure.length ? S.editStructure : S.editSections.map((x) => ({ secId: x.id, mult: 1 }));
    list.forEach((item) => {
      const sec = byId.get(item.secId);
      if (!sec) return;
      const multTxt = item.mult > 1 ? ` x${item.mult}` : "";
      out.push(`[${sec.label}${multTxt}]\n${(sec.text || "").trim()}`);
    });
    return out.join("\n\n").trim();
  }

  function enterInPlaceEditMode(existing = null) {
    stopViewerTimers();
    const isNew = !existing || !S.songs.some((x) => x.id === existing.id);
    const s = existing ? { ...existing } : {
      id: "my_" + Date.now(), title: "", artist: "", key: "C", bpm: 80, meter: "4/4", capo: 0,
      setlist: "WORSHIP", notes: "", fav: false,
      body: "[Intro]\nC   F\n\n[Estrofa 1]\n[C]El cielo hoy[Am]\nEstá carga[F]do\n\n[Coro 1]\n[C]Haz llover\nPor todo el mundo te cantamos\n",
    };
    const parsed = splitBodyIntoSections(decodeHtmlEntities(s.body || ""));
    S.editDraft = s;
    S.editIsNew = isNew;
    S.editSections = parsed.map((sec, idx) => ({
      id: "sec_" + idx + "_" + Date.now(),
      label: sec.label || `Estrofa ${idx + 1}`,
      text: (sec.lines || []).join("\n"),
    }));
    S.editStructure = S.editSections.map((sec, idx) => ({
      secId: sec.id,
      mult: parsed[idx]?.mult ? Number(String(parsed[idx].mult).replace(/[^0-9]/g, "")) || 1 : 1,
    }));
    S.editUndoStack = [];
    S.editMode = true;
    S.transpose = 0;
    S.capo = Number(s.capo) || 0;
    S.activeSong = S.editDraft;
    S.annotOpen = false;
    $("svAnnotDock")?.classList.add("hidden");
    $("svBtnAnnot")?.classList.remove("active");
    if ($("ovSongViewer").classList.contains("hidden")) {
      $("ovSongViewer").classList.remove("hidden");
      $("svScrollBody").scrollTop = 0;
    }
    renderSongViewer();
    if (!existing) {
      setTimeout(() => openEditDetailsModal(true), 120);
    }
  }

  function openSongEditor(existing = null) {
    enterInPlaceEditMode(existing);
  }

  async function cancelInPlaceEditMode() {
    if (!S.editMode) return;
    if (S.editUndoStack.length > 0) {
      const ok = await confirmSheet("Salir de edición", "¿Querés descartar los cambios sin guardar?", "Descartar", true);
      if (!ok) return;
    }
    const wasNew = S.editIsNew;
    const orig = S.songs.find((x) => x.id === S.editDraft?.id) || null;
    S.editMode = false;
    S.editDraft = null;
    S.editSections = [];
    S.editStructure = [];
    S.editUndoStack = [];
    if (wasNew || !orig) {
      closeElAnim($("ovSongViewer"));
    } else {
      S.activeSong = orig;
      S.transpose = 0;
      S.capo = Number(orig.capo) || 0;
      renderSongViewer();
    }
  }

  function saveInPlaceEditMode() {
    if (!S.editMode || !S.editDraft) return;
    const title = String(S.editDraft.title || "").trim();
    if (!title) {
      openEditDetailsModal(true);
      return toast("Poné el título de la canción", true);
    }
    const rawBody = buildBodyFromEditDraft();
    const body = SE ? SE.cleanAndAlignChords(rawBody) : rawBody;
    const updated = {
      ...S.editDraft,
      title,
      artist: String(S.editDraft.artist || "").trim(),
      key: String(S.editDraft.key || "").trim() || (SE ? SE.detectKeyFromText(body) : "G"),
      bpm: Number(S.editDraft.bpm) || 80,
      meter: S.editDraft.meter || "4/4",
      capo: Number(S.editDraft.capo) || 0,
      setlist: String(S.editDraft.setlist || "").trim() || "WORSHIP",
      body,
      updatedAt: Date.now(),
    };
    const idx = S.songs.findIndex((x) => x.id === updated.id);
    if (idx >= 0) S.songs[idx] = updated; else S.songs.unshift(updated);
    persistSongs();
    S.editMode = false;
    S.editDraft = null;
    S.editSections = [];
    S.editStructure = [];
    S.editUndoStack = [];
    S.activeSong = updated;
    S.transpose = 0;
    S.capo = Number(updated.capo) || 0;
    renderSongViewer();
    renderSongsList();
    renderHome();
    toast("✓ Canción guardada");
  }

  function openEditSectionTextModal(secId) {
    const sec = S.editSections.find((x) => x.id === secId);
    if (!sec) return;
    openModal(`
      <div class="os-sheet-head">
        <button type="button" class="os-circle-btn" id="edSecCl">✕</button>
        <strong>${esc(sec.label)}</strong>
        <button type="button" class="os-btn os-btn-sm" id="edSecInsCh" style="padding:4px 10px;min-height:30px;font-size:11.5px;">+[Acorde]</button>
      </div>
      <textarea class="se-sec-textarea" id="edSecTa" rows="7" placeholder="Escribí letra y acordes (ej: [C]El cielo [Am]hoy / Está carga[F]do)">${esc(sec.text || "")}</textarea>
      <button type="button" class="os-btn os-btn-primary" id="edSecOk" style="width:100%;height:46px;border-radius:14px;">✓ Aplicar texto</button>
    `, (box) => {
      const ta = box.querySelector("#edSecTa");
      autoResizeTextarea(ta);
      ta.addEventListener("input", () => autoResizeTextarea(ta));
      box.querySelector("#edSecCl").onclick = closeModal;
      box.querySelector("#edSecInsCh").onclick = () => {
        const ch = prompt("Acorde a insertar (ej: Am, F, G/B):", S.editDraft?.key || "G");
        if (!ch) return;
        const pos = ta.selectionStart ?? ta.value.length;
        const ins = `[${ch.trim()}]`;
        ta.value = ta.value.slice(0, pos) + ins + ta.value.slice(pos);
        autoResizeTextarea(ta);
        ta.focus();
      };
      box.querySelector("#edSecOk").onclick = () => {
        pushEditUndo();
        sec.text = ta.value;
        closeModal();
        renderSongViewer();
      };
      setTimeout(() => ta.focus(), 80);
    });
  }

  function openEditDetailsModal(fromSave = false) {
    if (!S.editDraft) return;
    const d = S.editDraft;
    const keyOpts = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B", "Am", "Bm", "Cm", "Dm", "Em", "F#m", "Gm"];
    const curK = String(d.key || "G").trim();
    if (!keyOpts.includes(curK)) keyOpts.unshift(curK);
    openModal(`
      <div class="os-sheet-head">
        <button type="button" class="os-circle-btn" id="edDetCl">✕</button>
        <strong>Detalles de la canción</strong>
        <span></span>
      </div>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div>
          <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">Título <span style="color:#ef4444;">*</span></label>
          <input type="text" class="os-input" id="edDetTitle" value="${esc(d.title || "")}" placeholder="Ej: Haz Llover">
        </div>
        <div>
          <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">Artista</label>
          <input type="text" class="os-input" id="edDetArtist" value="${esc(d.artist || "")}" placeholder="Ej: En Espíritu y en Verdad">
        </div>
        <div class="os-row" style="gap:8px;">
          <div style="flex:1;">
            <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">Tonalidad</label>
            <select class="os-select" id="edDetKey">${keyOpts.map((k) => `<option value="${esc(k)}"${k === curK ? " selected" : ""}>${esc(formatChordDisplay(k))}</option>`).join("")}</select>
          </div>
          <div style="flex:1;">
            <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">BPM</label>
            <input type="number" class="os-input" id="edDetBpm" value="${Number(d.bpm) || 80}" min="30" max="260">
          </div>
          <div style="flex:1;">
            <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">Compás</label>
            <select class="os-select" id="edDetMeter">
              ${["4/4", "3/4", "6/8", "2/4"].map((m) => `<option value="${m}"${(d.meter || "4/4") === m ? " selected" : ""}>${m}</option>`).join("")}
            </select>
          </div>
        </div>
        <div>
          <label style="font-size:12.5px;font-weight:700;display:block;margin-bottom:4px;">Categoría / Setlist</label>
          <input type="text" class="os-input" id="edDetCat" value="${esc(d.setlist || "WORSHIP")}" placeholder="WORSHIP / ADORACIÓN / JÚBILO">
        </div>
        <button type="button" class="os-btn os-btn-primary" id="edDetOk" style="width:100%;height:46px;border-radius:14px;margin-top:4px;">✓ ${fromSave ? "Aplicar y guardar" : "Aplicar detalles"}</button>
      </div>
    `, (box) => {
      box.querySelector("#edDetCl").onclick = closeModal;
      box.querySelector("#edDetOk").onclick = () => {
        const nt = box.querySelector("#edDetTitle").value.trim();
        if (!nt) return toast("Poné el título de la canción", true);
        pushEditUndo();
        d.title = nt;
        d.artist = box.querySelector("#edDetArtist").value.trim();
        d.key = box.querySelector("#edDetKey").value;
        d.bpm = Number(box.querySelector("#edDetBpm").value) || 80;
        d.meter = box.querySelector("#edDetMeter").value || "4/4";
        d.setlist = box.querySelector("#edDetCat").value.trim() || "WORSHIP";
        closeModal();
        renderSongViewer();
        if (fromSave) saveInPlaceEditMode();
      };
      setTimeout(() => box.querySelector("#edDetTitle")?.focus(), 80);
    });
  }

  function openEditAddSectionModal() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="asCl">✕</button><strong>Nueva sección</strong><span></span></div>
      <div class="os-group">
        ${SE_SEC_PRESETS.map((p) => `
          <button type="button" class="os-row-item" data-asp="${esc(p.label)}">
            <span class="os-row-left"><span class="se-ring-badge" style="--ring-c:${p.color};width:32px;height:32px;font-size:10.5px;">${p.code}</span><span>${esc(p.label)}</span></span>
            <span>›</span>
          </button>`).join("")}
        <button type="button" class="os-row-item" id="asCustom">
          <span class="os-row-left"><span class="se-ring-badge" style="--ring-c:var(--sec-v);width:32px;height:32px;font-size:12px;">＋</span><span>Otra sección personalizada...</span></span>
          <span>›</span>
        </button>
      </div>
    `, (box) => {
      const addLabel = (lbl) => {
        pushEditUndo();
        const id = "sec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5);
        S.editSections.push({ id, label: lbl, text: "" });
        S.editStructure.push({ secId: id, mult: 1 });
        closeModal();
        renderSongViewer();
        const sb = $("svScrollBody");
        if (sb) setTimeout(() => { sb.scrollTop = sb.scrollHeight; }, 40);
      };
      box.querySelector("#asCl").onclick = closeModal;
      box.querySelectorAll("[data-asp]").forEach((b) => b.onclick = () => addLabel(b.dataset.asp));
      box.querySelector("#asCustom").onclick = () => {
        const lbl = prompt("Nombre de la nueva sección (ej: Verso 3, Tag, Solo):", "Verso 1");
        if (lbl && lbl.trim()) addLabel(lbl.trim());
      };
    });
  }

  function openEditStructureModal() {
    const drawStruct = (box) => {
      const byId = new Map(S.editSections.map((x) => [x.id, x]));
      box.querySelector("#edStList").innerHTML = S.editStructure.map((st, idx) => {
        const sec = byId.get(st.secId);
        if (!sec) return "";
        const meta = sectionStyle(sec.label);
        return `
          <div class="se-struct-row">
            <div class="os-row" style="gap:10px;min-width:0;flex:1;">
              <div class="os-row" style="gap:2px;flex-direction:column;">
                <button type="button" data-stmv="-1" data-sti="${idx}" style="border:none;background:transparent;color:var(--muted);font-size:11px;cursor:pointer;padding:0 4px;">▲</button>
                <button type="button" data-stmv="1" data-sti="${idx}" style="border:none;background:transparent;color:var(--muted);font-size:11px;cursor:pointer;padding:0 4px;">▼</button>
              </div>
              <span class="se-ring-badge" style="--ring-c:${meta.color};">${esc(meta.code)}</span>
              <strong style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(sec.label)}</strong>
            </div>
            <div class="os-row" style="gap:6px;flex-shrink:0;">
              <div class="se-mult-pill">
                <button type="button" data-stmul="-1" data-sti="${idx}">−</button>
                <strong style="font-family:var(--mono);font-size:12.5px;min-width:22px;text-align:center;">×${st.mult}</strong>
                <button type="button" data-stmul="1" data-sti="${idx}">+</button>
              </div>
              <button type="button" data-stdel="${idx}" style="border:none;background:transparent;color:var(--muted);font-size:14px;cursor:pointer;padding:4px;">✕</button>
            </div>
          </div>`;
      }).join("") || `<div class="os-row-item os-muted">Sin secciones</div>`;

      box.querySelectorAll("[data-stmv]").forEach((b) => b.onclick = () => {
        const i = Number(b.dataset.sti), j = i + Number(b.dataset.stmv);
        if (j < 0 || j >= S.editStructure.length) return;
        pushEditUndo();
        const tmp = S.editStructure[i]; S.editStructure[i] = S.editStructure[j]; S.editStructure[j] = tmp;
        haptic(); drawStruct(box); renderSongViewer();
      });
      box.querySelectorAll("[data-stmul]").forEach((b) => b.onclick = () => {
        const st = S.editStructure[Number(b.dataset.sti)]; if (!st) return;
        pushEditUndo();
        st.mult = Math.max(1, Math.min(8, (st.mult || 1) + Number(b.dataset.stmul)));
        haptic(); drawStruct(box); renderSongViewer();
      });
      box.querySelectorAll("[data-stdel]").forEach((b) => b.onclick = () => {
        pushEditUndo();
        S.editStructure.splice(Number(b.dataset.stdel), 1);
        haptic(); drawStruct(box); renderSongViewer();
      });
    };

    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="edStCl">✕</button><strong>Orden de secciones</strong><span></span></div>
      <div class="os-group" id="edStList" style="max-height:54dvh;overflow-y:auto;"></div>
      <button type="button" class="os-btn" id="edStAdd" style="width:100%;height:42px;border-style:dashed;">＋ Repetir una sección</button>
    `, (box) => {
      box.querySelector("#edStCl").onclick = closeModal;
      drawStruct(box);
      box.querySelector("#edStAdd").onclick = () => {
        if (!S.editSections.length) { closeModal(); return openEditAddSectionModal(); }
        openModal(`
          <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="astCl">✕</button><strong>Repetir sección</strong><span></span></div>
          <div class="os-group">
            ${S.editSections.map((sec) => {
              const meta = sectionStyle(sec.label);
              return `<button type="button" class="os-row-item" data-asts="${esc(sec.id)}"><span class="os-row-left"><span class="se-ring-badge" style="--ring-c:${meta.color};width:32px;height:32px;font-size:10.5px;">${meta.code}</span><span>${esc(sec.label)}</span></span><span>＋</span></button>`;
            }).join("")}
          </div>
        `, (b2) => {
          b2.querySelector("#astCl").onclick = closeModal;
          b2.querySelectorAll("[data-asts]").forEach((btn) => btn.onclick = () => {
            pushEditUndo();
            S.editStructure.push({ secId: btn.dataset.asts, mult: 1 });
            closeModal();
            renderSongViewer();
          });
        });
      };
    });
  }

  function openEditRawBodyModal() {
    if (!S.editMode) return;
    const raw = buildBodyFromEditDraft();
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="edRawCl">✕</button><strong>Editar letra y acordes</strong><span></span></div>
      <textarea class="se-sec-textarea" id="edRawTa" rows="12" placeholder="[Intro]&#10;C   F&#10;&#10;[Estrofa 1]&#10;...">${esc(raw)}</textarea>
      <button type="button" class="os-btn os-btn-primary" id="edRawOk" style="width:100%;height:46px;border-radius:14px;">✓ Aplicar cambios</button>
    `, (box) => {
      const ta = box.querySelector("#edRawTa");
      box.querySelector("#edRawCl").onclick = closeModal;
      box.querySelector("#edRawOk").onclick = () => {
        pushEditUndo();
        const parsed = splitBodyIntoSections(decodeHtmlEntities(ta.value || ""));
        S.editSections = parsed.map((sec, idx) => ({
          id: "sec_" + idx + "_" + Date.now(),
          label: sec.label || `Estrofa ${idx + 1}`,
          text: (sec.lines || []).join("\n"),
        }));
        S.editStructure = S.editSections.map((sec, idx) => ({
          secId: sec.id,
          mult: parsed[idx]?.mult ? Number(String(parsed[idx].mult).replace(/[^0-9]/g, "")) || 1 : 1,
        }));
        closeModal();
        renderSongViewer();
      };
    });
  }

  /* ==================== INTERACTIVE CHORD PICKER SHEET (IN-PLACE EDITING) ==================== */
  const CP_ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const CP_QUALS = [
    { id: "", label: "Mayor" },
    { id: "m", label: "m" },
    { id: "7", label: "7" },
    { id: "maj7", label: "maj7" },
    { id: "m7", label: "m7" },
    { id: "sus4", label: "sus4" },
    { id: "sus2", label: "sus2" },
    { id: "add9", label: "add9" },
    { id: "9", label: "9" },
    { id: "6", label: "6" },
    { id: "dim", label: "dim" },
    { id: "aug", label: "aug" },
    { id: "5", label: "5" },
    { id: "m7b5", label: "m7b5" },
    { id: "add4", label: "add4" },
  ];

  function openChordPickerModal(secId, chIdx, currentChord) {
    if (!SE) return;
    const isInsert = chIdx < 0;
    const p = SE.parseChord(currentChord);
    const rootNote = p ? (CP_ROOTS.find((r) => SE.parseChord(r)?.rootPc === p.rootPc) || p.root) : "C";
    S.cpDraft = {
      secId,
      chIdx,
      isInsert,
      origChord: currentChord,
      root: p ? p.root : rootNote,
      qual: p ? p.suffix : "",
      bass: p ? p.bass : "",
      manual: "",
    };
    $("cpTitle").textContent = isInsert ? "Insertar acorde" : "Cambiar acorde";
    $("cpOrigBadge").textContent = isInsert ? "Nuevo" : formatChordDisplay(currentChord);
    $("cpBtnDelete").classList.toggle("hidden", isInsert);
    $("cpManualInput").value = "";
    renderChordPickerUi();
    openElAnim($("shChordPicker"));
  }

  function normalizeManualChord(raw) {
    let s = String(raw || "").trim();
    if (!s) return "";
    const map = [
      [/^Sol/i, "G"], [/^Do/i, "C"], [/^Re/i, "D"], [/^Mi/i, "E"], [/^Fa/i, "F"], [/^La/i, "A"], [/^Si/i, "B"],
    ];
    for (const [re, rep] of map) s = s.replace(re, rep);
    s = s.replace(/\/(Sol|Do|Re|Mi|Fa|La|Si)/gi, (_, n) => {
      const k = n.toLowerCase();
      return "/" + ({ do: "C", re: "D", mi: "E", fa: "F", sol: "G", la: "A", si: "B" }[k] || n);
    });
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  function currentPickedChord() {
    const d = S.cpDraft;
    if (!d) return "C";
    if (d.manual && d.manual.trim()) return normalizeManualChord(d.manual);
    return `${d.root}${d.qual}${d.bass ? "/" + d.bass : ""}`;
  }

  function renderChordPickerUi() {
    const d = S.cpDraft;
    if (!d || !SE) return;
    const curCh = currentPickedChord();
    $("cpPreviewBadge").textContent = formatChordDisplay(curCh);

    const curRootPc = SE.parseChord(d.root)?.rootPc ?? -1;
    $("cpRootGrid").innerHTML = CP_ROOTS.map((r) => {
      const rpc = SE.parseChord(r)?.rootPc ?? -2;
      const isAct = !d.manual && rpc === curRootPc;
      return `<button type="button" class="${isAct ? "active" : ""}" data-cproot="${r}">${esc(formatChordDisplay(r))}</button>`;
    }).join("");
    $("cpRootGrid").querySelectorAll("[data-cproot]").forEach((b) => b.onclick = () => {
      haptic();
      d.root = b.dataset.cproot;
      d.manual = "";
      $("cpManualInput").value = "";
      renderChordPickerUi();
      SE.playInstrumentChord(currentPickedChord(), prefs.defInst || "guitar", 0);
    });

    $("cpQualGrid").innerHTML = CP_QUALS.map((q) => {
      const isAct = !d.manual && d.qual === q.id;
      return `<button type="button" class="${isAct ? "active" : ""}" data-cpqual="${q.id}">${esc(q.label)}</button>`;
    }).join("");
    $("cpQualGrid").querySelectorAll("[data-cpqual]").forEach((b) => b.onclick = () => {
      haptic();
      d.qual = b.dataset.cpqual;
      d.manual = "";
      $("cpManualInput").value = "";
      renderChordPickerUi();
      SE.playInstrumentChord(currentPickedChord(), prefs.defInst || "guitar", 0);
    });

    const curBassPc = d.bass ? (SE.parseChord(d.bass)?.rootPc ?? -1) : -1;
    $("cpBassGrid").innerHTML = [
      `<button type="button" class="${!d.manual && !d.bass ? "active" : ""}" data-cpbass="">Natural</button>`,
      ...CP_ROOTS.map((r) => {
        const bpc = SE.parseChord(r)?.rootPc ?? -2;
        return `<button type="button" class="${!d.manual && curBassPc === bpc ? "active" : ""}" data-cpbass="${r}">/${esc(formatChordDisplay(r))}</button>`;
      }),
    ].join("");
    $("cpBassGrid").querySelectorAll("[data-cpbass]").forEach((b) => b.onclick = () => {
      haptic();
      d.bass = b.dataset.cpbass;
      d.manual = "";
      $("cpManualInput").value = "";
      renderChordPickerUi();
      SE.playInstrumentChord(currentPickedChord(), prefs.defInst || "guitar", 0);
    });
  }

  $("cpManualInput")?.addEventListener("input", () => {
    if (!S.cpDraft) return;
    S.cpDraft.manual = $("cpManualInput").value.trim();
    $("cpPreviewBadge").textContent = formatChordDisplay(currentPickedChord());
  });
  $("cpBtnClose")?.addEventListener("click", () => closeElAnim($("shChordPicker")));
  $("shChordPicker")?.addEventListener("click", (e) => { if (e.target === $("shChordPicker")) closeElAnim($("shChordPicker")); });
  $("cpBtnPlay")?.addEventListener("click", () => {
    if (!SE) return;
    haptic();
    SE.playInstrumentChord(currentPickedChord(), prefs.defInst || "guitar", 0);
  });
  $("cpBtnDelete")?.addEventListener("click", () => {
    const d = S.cpDraft;
    if (!d || d.isInsert) return;
    const sec = S.editSections.find((x) => x.id === d.secId);
    if (!sec) return;
    pushEditUndo();
    sec.text = SE.replaceChordOccurrence(sec.text, d.chIdx, "");
    closeElAnim($("shChordPicker"));
    renderSongViewer();
    toast("Acorde quitado");
  });
  $("cpBtnApply")?.addEventListener("click", () => {
    const d = S.cpDraft;
    if (!d) return;
    const sec = S.editSections.find((x) => x.id === d.secId);
    if (!sec) return;
    const newCh = currentPickedChord();
    if (!newCh || !SE.isChordToken(newCh)) {
      return toast("Ingresá un acorde válido (ej: G, Am7, D/F#)", true);
    }
    pushEditUndo();
    if (d.isInsert) {
      const cur = (sec.text || "").replace(/\s+$/, "");
      sec.text = cur ? `${cur} [${newCh}]` : `[${newCh}] `;
    } else {
      sec.text = SE.replaceChordOccurrence(sec.text, d.chIdx, newCh);
    }
    closeElAnim($("shChordPicker"));
    renderSongViewer();
    toast(d.isInsert ? `✓ Acorde ${formatChordDisplay(newCh)} agregado` : `✓ Acorde cambiado a ${formatChordDisplay(newCh)}`);
  });

  // Wire In-Place Edit Floating Bars & Bottom Dock
  $("svEditCancelBtn")?.addEventListener("click", () => { haptic(); cancelInPlaceEditMode(); });
  $("svEditSaveBtn")?.addEventListener("click", () => { haptic(); saveInPlaceEditMode(); });
  $("svEditUndoBtn")?.addEventListener("click", () => {
    if (!S.editUndoStack.length) return;
    haptic();
    const prev = S.editUndoStack.pop();
    if (prev && S.editDraft) {
      S.editDraft.key = prev.key;
      S.editDraft.capo = prev.capo;
      S.editDraft.title = prev.title;
      S.editDraft.artist = prev.artist;
      S.editDraft.bpm = prev.bpm;
      S.editDraft.meter = prev.meter;
      S.editDraft.setlist = prev.setlist;
      S.capo = Number(prev.capo) || 0;
      S.editSections = prev.sections;
      S.editStructure = prev.structure;
      renderSongViewer();
    }
  });
  $("svEdDockKey")?.addEventListener("click", () => { haptic(); openKeySheet(true); });
  $("svEdDockAddSec")?.addEventListener("click", () => { haptic(); openEditAddSectionModal(); });
  $("svEdDockStruct")?.addEventListener("click", () => { haptic(); openEditStructureModal(); });
  $("svEdDockDetails")?.addEventListener("click", () => { haptic(); openEditDetailsModal(false); });
  $("svEdDockRaw")?.addEventListener("click", () => { haptic(); openEditRawBodyModal(); });
  $("svHeaderMeta")?.addEventListener("click", (e) => {
    if (!S.editMode || e.target.closest("button")) return;
    haptic();
    openEditDetailsModal(false);
  });

  $("seTabs")?.querySelectorAll("[data-setab]").forEach((b) => b.onclick = () => { haptic(); setSongEditorTab(b.dataset.setab); });
  $("seBtnBack")?.addEventListener("click", () => closeElAnim($("ovSongEditor")));
  $("seBtnAddSec")?.addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="asCl">✕</button><strong>Nueva sección</strong><span></span></div>
      <div class="os-group">
        ${SE_SEC_PRESETS.map((p) => `
          <button type="button" class="os-row-item" data-asp="${esc(p.label)}">
            <span class="os-row-left"><span class="se-ring-badge" style="--ring-c:${p.color};width:32px;height:32px;font-size:10.5px;">${p.code}</span><span>${esc(p.label)}</span></span>
            <span>›</span>
          </button>`).join("")}
      </div>
    `, (box) => {
      box.querySelector("#asCl").onclick = closeModal;
      box.querySelectorAll("[data-asp]").forEach((b) => b.onclick = () => {
        const id = "sec_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5);
        SE_DRAFT.sections.push({ id, label: b.dataset.asp, text: "" });
        SE_DRAFT.structure.push({ secId: id, mult: 1 });
        closeModal();
        renderSongEditorContent();
        renderSongEditorStructure();
      });
    });
  });
  $("seBtnAddStruct")?.addEventListener("click", () => {
    if (!SE_DRAFT.sections.length) return $("seBtnAddSec").click();
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="astCl">✕</button><strong>Repetir sección en estructura</strong><span></span></div>
      <div class="os-group">
        ${SE_DRAFT.sections.map((sec) => {
          const meta = sectionStyle(sec.label);
          return `<button type="button" class="os-row-item" data-asts="${esc(sec.id)}"><span class="os-row-left"><span class="se-ring-badge" style="--ring-c:${meta.color};width:32px;height:32px;font-size:10.5px;">${meta.code}</span><span>${esc(sec.label)}</span></span><span>＋</span></button>`;
        }).join("")}
      </div>
    `, (box) => {
      box.querySelector("#astCl").onclick = closeModal;
      box.querySelectorAll("[data-asts]").forEach((b) => b.onclick = () => {
        SE_DRAFT.structure.push({ secId: b.dataset.asts, mult: 1 });
        closeModal();
        renderSongEditorStructure();
      });
    });
  });
  $("seBtnPreview")?.addEventListener("click", () => {
    haptic();
    const rawBody = seBuildBodyFromDraft();
    const secs = splitBodyIntoSections(rawBody);
    $("spvRoadmap").innerHTML = secs.map((sec) => {
      const m = sectionStyle(sec.label);
      return `<span class="se-ring-badge" style="--ring-c:${m.color};width:38px;height:38px;">${esc(m.code)}</span>`;
    }).join("");
    const baseKey = ($("seKey").value || "").trim() || "C";
    $("spvSectionsWrap").innerHTML = secs.map((sec) => {
      const m = sectionStyle(sec.label);
      const rendered = SE ? SE.renderSongHtml((sec.lines || []).join("\n"), { semitones: 0, capo: 0, baseKey, viewMode: "both" }) : null;
      const html = rendered ? rendered.html : esc((sec.lines || []).join("\n"));
      return `
        <div class="os-sec-card">
          <div class="os-sec-head">
            <span class="os-sec-pill" style="--sec-clr:${m.color};">${esc(sec.label)}</span>
            ${sec.mult ? `<span class="os-sec-mult" style="--sec-clr:${m.color};">${esc(sec.mult)}</span>` : ""}
          </div>
          <div class="os-sheet-block" style="font-size:${prefs.fontSize}px;">${html}</div>
        </div>`;
    }).join("");
    if (prefs.notation === "latin") {
      $("spvSectionsWrap").querySelectorAll(".sb-ch[data-chord]").forEach((el) => {
        el.textContent = formatChordDisplay(el.dataset.chord);
      });
    }
    openElAnim($("ovSongPreview"));
  });
  $("spvBtnClose")?.addEventListener("click", () => closeElAnim($("ovSongPreview")));
  $("seBtnSave")?.addEventListener("click", () => {
    const title = ($("seTitle").value || "").trim();
    if (!title) { setSongEditorTab("details"); return toast("Poné el título de la canción", true); }
    const rawBody = seBuildBodyFromDraft();
    const body = SE ? SE.cleanAndAlignChords(rawBody) : rawBody;
    const s = SE_DRAFT.song || { id: "my_" + Date.now() };
    const updated = {
      ...s, title,
      artist: ($("seArtist").value || "").trim(),
      key: ($("seKey").value || "").trim() || (SE ? SE.detectKeyFromText(body) : "G"),
      bpm: Number($("seBpm").value) || 80,
      meter: $("seMeter").value || "4/4",
      setlist: ($("seCat").value || "").trim() || "WORSHIP",
      body, updatedAt: Date.now(),
    };
    const idx = S.songs.findIndex((x) => x.id === updated.id);
    if (idx >= 0) S.songs[idx] = updated; else S.songs.unshift(updated);
    persistSongs();
    closeElAnim($("ovSongEditor"));
    renderSongsList();
    if (!$("ovSongViewer").classList.contains("hidden")) openSongViewer(updated);
    toast("✓ Canción guardada");
  });

  /* ==================== INTERACTIVE 5-INSTRUMENT CHORD POPUP ==================== */
  function bindMidiNotes(container, instId) {
    const timbre = instId === "piano" ? "piano" : (instId === "bass" ? "bass" : (instId === "ukulele" || instId === "charango" ? "ukulele" : "guitar"));
    container.querySelectorAll(".ls-pkey[data-midi]").forEach((el) => el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const m = Number(el.dataset.midi);
      if (Number.isFinite(m)) SE.playNoteMidi(m, timbre, 0, 1.1);
    }));
  }

  function showChordPopup(ch) {
    if (!SE) return;
    let curInst = prefs.defInst || "guitar";
    SE.playInstrumentChord(ch, curInst, 0);
    const th = SE.getChordTheory(ch);

    const draw = (box) => {
      const vs = SE.getInstrumentChordVoicings(ch, curInst) || [];
      const isP = curInst === "piano";
      box.innerHTML = `
        <div class="os-sheet-head">
          <button type="button" class="os-circle-btn" id="cpCl">✕</button>
          <strong>${esc(formatChordDisplay(ch))} · ${esc(th?.name || "")}</strong>
          <button type="button" class="os-circle-btn" id="cpPlay" style="background:var(--accent);color:var(--accent-ink);">▶</button>
        </div>
        ${th ? `<div class="os-muted" style="text-align:center;">Notas: ${(th.notes || []).join(" · ")} · Fórmula: ${th.formula || ""}</div>` : ""}
        <div class="os-inst-bar">
          ${SE.MUSIC_INSTRUMENTS.map((ins) => `<button type="button" class="os-inst-btn ${curInst === ins.id ? "active" : ""}" data-cpi="${ins.id}">${esc(INST_SHORT[ins.id])}</button>`).join("")}
        </div>
        <div style="display:grid;grid-template-columns:${isP ? "1fr" : "repeat(auto-fit,minmax(125px,1fr))"};gap:9px;">
          ${vs.slice(0, isP ? 3 : 4).map((v, i) => `
            <div class="os-card" style="align-items:center;cursor:pointer;" data-cpv="${i}">
              ${SE.renderInstrumentChordSvg(ch, curInst, i, { width: isP ? 340 : 112, height: isP ? 112 : 132 })}
              <span class="os-muted" style="font-size:11.5px;">${esc(v.label || `Posición ${i + 1}`)}</span>
            </div>
          `).join("")}
        </div>
      `;
      box.querySelector("#cpCl").onclick = closeModal;
      box.querySelector("#cpPlay").onclick = () => SE.playInstrumentChord(ch, curInst, 0);
      box.querySelectorAll("[data-cpi]").forEach((b) => b.onclick = () => {
        curInst = b.dataset.cpi;
        SE.playInstrumentChord(ch, curInst, 0);
        draw(box);
      });
      box.querySelectorAll("[data-cpv]").forEach((el) => el.onclick = () => SE.playInstrumentChord(ch, curInst, Number(el.dataset.cpv)));
      bindMidiNotes(box, curInst);
    };
    openModal("", draw);
  }

  /* ==================== PAGE 3: EVENTOS (GROUP SYNCED & PERSONAL SETLISTS) ==================== */
  function getMyGroupRole(g) {
    if (!g) return "guest";
    if (CL && typeof CL.getGroupRole === "function") return CL.getGroupRole(g);
    const myUid = CL?.getUser?.()?.uid || "local_me";
    if (g.ownerUid && g.ownerUid === myUid) return "admin";
    return g.roles?.[myUid] || "member";
  }
  function roleLabelEs(r) {
    if (r === "admin") return "Administrador";
    if (r === "editor") return "Editor";
    if (r === "scheduler") return "Programador";
    if (r === "guest") return "Invitado";
    return "Miembro";
  }
  function roleBadgeHtml(r) {
    const col = r === "admin" ? "var(--accent)" : (r === "editor" ? "#38bdf8" : (r === "scheduler" ? "#a78bfa" : (r === "guest" ? "var(--muted)" : "var(--ok)")));
    return `<span style="font-size:10.5px;font-weight:800;letter-spacing:0.04em;padding:2px 8px;border-radius:999px;border:1px solid ${col};color:${col};text-transform:uppercase;flex-shrink:0;">${roleLabelEs(r)}</span>`;
  }
  function getAllVisibleEvents() {
    const grpEvs = [];
    (S.groups || []).forEach((g) => {
      (g.events || []).forEach((ev) => {
        grpEvs.push({ ...ev, _isGroupEvent: true, groupId: g.id, groupName: g.name });
      });
    });
    const personalEvs = (S.events || []).map((ev) => ({ ...ev, _isGroupEvent: false }));
    return [...grpEvs, ...personalEvs].sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
  }
  function findVisibleEvent(evId) {
    for (const g of (S.groups || [])) {
      const hit = (g.events || []).find((x) => x.id === evId);
      if (hit) return { ev: hit, group: g, isGroup: true };
    }
    const local = (S.events || []).find((x) => x.id === evId);
    return local ? { ev: local, group: null, isGroup: false } : null;
  }
  function resolveEventSongs(found) {
    const ev = found.ev;
    if (found.isGroup && Array.isArray(ev.songs) && ev.songs.length) {
      return ev.songs.map((s) => findLocalSongMatch(s) || s);
    }
    return (ev.songIds || []).map((id) => S.songs.find((s) => s.id === id)).filter(Boolean);
  }

  function renderEvents() {
    const q = ($("osEventSearch").value || "").trim().toLowerCase();
    const allEvs = getAllVisibleEvents();
    const list = allEvs.filter((ev) => !q || `${ev.name} ${ev.date} ${ev.groupName || ""}`.toLowerCase().includes(q));
    const hero = $("osEventHero");
    if (!allEvs.length) {
      hero.innerHTML = `
        <h2>No hay próximo evento</h2>
        <p>Creá un evento o setlist para armar el orden de canciones del domingo o ensayo.</p>
        <button type="button" class="os-btn-white" id="btnHeroCreateEv">＋ Crear evento</button>
      `;
      hero.querySelector("#btnHeroCreateEv").onclick = openCreateEventModal;
    } else {
      const next = allEvs[0];
      const sc = next._isGroupEvent ? ((next.songs || []).length || (next.songIds || []).length) : (next.songIds || []).length;
      hero.innerHTML = `
        <span style="font-size:12px;font-weight:700;opacity:0.85;">${next._isGroupEvent ? `EVENTO GRUPAL · ${esc(next.groupName).toUpperCase()}` : "PRÓXIMO EVENTO / SETLIST"}</span>
        <h2>${esc(next.name)}</h2>
        <p class="os-row" style="gap:6px;">${ico("calendar")}<span>${esc(next.date || "Sin fecha")} • ${esc(next.time || "19:00")} · ${sc} canciones</span></p>
        <div class="os-row" style="margin-top:8px;">
          <button type="button" class="os-btn-white" id="btnHeroOpenEv" style="margin-top:0;">Abrir repertorio</button>
          <button type="button" class="os-btn-white" id="btnHeroCreateEv" style="margin-top:0;background:rgba(255,255,255,0.18);color:#fff;">＋ Nuevo</button>
        </div>
      `;
      hero.querySelector("#btnHeroOpenEv").onclick = () => openEventDetail(next.id);
      hero.querySelector("#btnHeroCreateEv").onclick = openCreateEventModal;
    }

    const u = CL?.getUser?.();
    const ini = initials(u?.displayName || "LS");
    const el = $("osEventsList");
    el.innerHTML = list.length ? list.map((ev) => {
      const sc = ev._isGroupEvent ? ((ev.songs || []).length || (ev.songIds || []).length) : (ev.songIds || []).length;
      return `
      <div class="os-card" style="cursor:pointer;" data-evid="${esc(ev.id)}">
        <div class="os-between" style="gap:10px;">
          <div style="min-width:0;flex:1;">
            <div class="os-row" style="gap:6px;flex-wrap:wrap;">
              <strong style="font-size:16px;">${esc(ev.name)}</strong>
              ${ev._isGroupEvent ? `<span style="font-size:10px;font-weight:800;padding:2px 7px;border-radius:999px;background:color-mix(in srgb,var(--accent) 18%,transparent);color:var(--accent);">${esc(ev.groupName)}</span>` : ""}
            </div>
            <div class="os-muted os-row" style="margin-top:4px;gap:5px;">${ico("calendar")}<span>${esc(ev.date || "Sin fecha")} • ${esc(ev.time || "19:00")} · ${sc} canciones</span></div>
          </div>
          <span class="os-avatar os-avatar-sm">${esc(ev._isGroupEvent ? initials(ev.groupName) : ini)}</span>
        </div>
      </div>`;
    }).join("") : `<div class="os-muted" style="text-align:center;padding:18px;">Todavía no hay setlists guardados.</div>`;
    el.querySelectorAll("[data-evid]").forEach((c) => c.onclick = () => openEventDetail(c.dataset.evid));
  }

  $("osEventSearch").addEventListener("input", renderEvents);
  $("btnCreateEventTop").addEventListener("click", openCreateEventModal);

  function openCreateEventModal() {
    const today = new Date().toISOString().slice(0, 10);
    const adminGroups = (S.groups || []).filter((g) => getMyGroupRole(g) === "admin");
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="ceCl">✕</button><strong>Crear evento / setlist</strong><span></span></div>
      <input type="text" class="os-input" id="ceName" placeholder="Nombre (ej: Culto Domingo, Ensayo Sábado)">
      <div class="os-row">
        <input type="date" class="os-input" id="ceDate" value="${today}" style="flex:1;">
        <input type="time" class="os-input" id="ceTime" value="19:00" style="flex:0.8;">
      </div>
      ${adminGroups.length ? `
        <div>
          <label class="os-muted" style="font-size:12px;display:block;margin-bottom:4px;">Guardar en</label>
          <select class="os-select" id="ceScope">
            ${adminGroups.map((g) => `<option value="grp:${esc(g.id)}">Evento grupal · ${esc(g.name)} (solo Admins editan)</option>`).join("")}
            <option value="personal">Evento personal (solo en mi teléfono)</option>
          </select>
        </div>` : `<div class="os-muted" style="font-size:12px;">Se guardará como evento personal. Solo los Admins pueden crear eventos grupales.</div>`}
      <button type="button" class="os-btn os-btn-primary" id="ceSave" style="width:100%;height:46px;">Crear evento</button>
    `, (box) => {
      box.querySelector("#ceCl").onclick = closeModal;
      box.querySelector("#ceSave").onclick = async () => {
        const name = box.querySelector("#ceName").value.trim();
        if (!name) return toast("Poné un nombre para el evento", true);
        const date = box.querySelector("#ceDate").value || today;
        const time = box.querySelector("#ceTime").value || "19:00";
        const scope = box.querySelector("#ceScope")?.value || "personal";
        if (scope.startsWith("grp:")) {
          const gid = scope.slice(4);
          try {
            const saved = await CL.saveGroupEvent(gid, { id: "gev_" + Date.now(), name, date, time, songIds: [], songs: [] });
            closeModal();
            await refreshSocialAndChats();
            renderEvents();
            openEventDetail(saved.id);
            toast("✓ Evento grupal creado y sincronizado");
          } catch (e) { toast(e.message || "Error creando evento grupal", true); }
          return;
        }
        const ev = { id: "ev_" + Date.now(), name, date, time, songIds: [] };
        S.events.unshift(ev);
        persistEvents();
        closeModal();
        renderEvents();
        renderHome();
        openEventDetail(ev.id);
      };
    });
  }

  function openEventDetail(evId) {
    S.activeEventId = evId;
    renderEventDetail();
    $("ovEventDetail").classList.remove("hidden");
  }

  function renderEventDetail() {
    const found = findVisibleEvent(S.activeEventId);
    if (!found) { $("ovEventDetail").classList.add("hidden"); return; }
    const { ev, group, isGroup } = found;
    const myRole = isGroup ? getMyGroupRole(group) : "admin";
    const canEdit = !isGroup || myRole === "admin";
    const songs = resolveEventSongs(found);

    $("edTitle").textContent = ev.name;
    $("edMeta").textContent = `${isGroup ? `${group.name} · ` : ""}${ev.date || ""} • ${ev.time || ""} · ${songs.length} canciones`;
    $("edActionsRow")?.classList.toggle("hidden", !canEdit);
    if ($("edRoleHint")) {
      $("edRoleHint").classList.toggle("hidden", canEdit);
      $("edRoleHint").textContent = `Evento grupal de ${group?.name || "tu equipo"} (${roleLabelEs(myRole)}) · Solo los Admins pueden editar o eliminar este setlist.`;
    }

    const wrap = $("edSongsList");
    if (!songs.length) {
      wrap.innerHTML = `<div class="os-empty">${mascotSvg("events")}<strong>Setlist vacío</strong><p>${canEdit ? 'Tocá "+ Canciones" para armar el repertorio de este servicio.' : "El administrador todavía no sumó canciones a este evento."}</p></div>`;
      return;
    }
    wrap.innerHTML = songs.map((s, idx) => `
      <div class="os-song-card" data-esong="${idx}">
        <div class="os-row" style="gap:12px;min-width:0;flex:1;">
          <strong style="color:var(--accent);font-family:var(--mono);width:22px;">${idx + 1}</strong>
          <div style="min-width:0;">
            <div class="os-song-title">${esc(s.title)}</div>
            <div class="os-song-sub"><span>${esc(s.artist || "")}</span><span class="os-key-chip">${esc(formatChordDisplay(s.key || "—"))}</span></div>
          </div>
        </div>
        ${canEdit ? `<button type="button" class="os-btn os-btn-sm" data-erem="${idx}">✕</button>` : ""}
      </div>
    `).join("");
    wrap.querySelectorAll("[data-esong]").forEach((el) => el.onclick = () => {
      const s = songs[Number(el.dataset.esong)];
      if (s) openSongViewer(s, { queue: songs.map((x) => x.id), setName: ev.name });
    });
    wrap.querySelectorAll("[data-erem]").forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      if (!canEdit) return;
      const idx = Number(b.dataset.erem);
      if (isGroup) {
        const nextSongs = (ev.songs || []).filter((_, i) => i !== idx);
        try {
          await CL.saveGroupEvent(group.id, { ...ev, songs: nextSongs, songIds: nextSongs.map((x) => x.id) });
          await refreshSocialAndChats();
          renderEventDetail();
          renderEvents();
        } catch (err) { toast(err.message, true); }
      } else {
        const remId = songs[idx]?.id;
        ev.songIds = (ev.songIds || []).filter((id) => id !== remId);
        persistEvents();
        renderEventDetail();
        renderEvents();
      }
    });
  }

  $("edBtnBack").addEventListener("click", () => closeElAnim($("ovEventDetail")));
  $("edBtnPlaySet").addEventListener("click", () => {
    const found = findVisibleEvent(S.activeEventId);
    const valid = found ? resolveEventSongs(found) : [];
    if (!valid.length) return toast("Sumá al menos una canción primero", true);
    openSongViewer(valid[0], { queue: valid.map((x) => x.id), setName: found.ev.name });
  });
  $("edBtnEditMeta")?.addEventListener("click", () => {
    const found = findVisibleEvent(S.activeEventId);
    if (!found) return;
    const { ev, group, isGroup } = found;
    if (isGroup && getMyGroupRole(group) !== "admin") return toast("Solo los Admins pueden editar eventos grupales", true);
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="eemCl">✕</button><strong>Editar evento</strong><span></span></div>
      <input type="text" class="os-input" id="eemName" value="${esc(ev.name || "")}" placeholder="Nombre del evento">
      <div class="os-row">
        <input type="date" class="os-input" id="eemDate" value="${esc(ev.date || "")}" style="flex:1;">
        <input type="time" class="os-input" id="eemTime" value="${esc(ev.time || "19:00")}" style="flex:0.8;">
      </div>
      <button type="button" class="os-btn os-btn-primary" id="eemSave" style="width:100%;height:46px;">Guardar cambios</button>
    `, (box) => {
      box.querySelector("#eemCl").onclick = closeModal;
      box.querySelector("#eemSave").onclick = async () => {
        const name = box.querySelector("#eemName").value.trim();
        if (!name) return toast("Poné un nombre para el evento", true);
        const date = box.querySelector("#eemDate").value || ev.date;
        const time = box.querySelector("#eemTime").value || ev.time;
        if (isGroup) {
          try {
            await CL.saveGroupEvent(group.id, { ...ev, name, date, time });
            closeModal();
            await refreshSocialAndChats();
            renderEventDetail();
            renderEvents();
            toast("✓ Evento grupal actualizado");
          } catch (e) { toast(e.message, true); }
        } else {
          ev.name = name; ev.date = date; ev.time = time;
          persistEvents();
          closeModal();
          renderEventDetail();
          renderEvents();
          toast("✓ Evento actualizado");
        }
      };
    });
  });
  $("edBtnAddSongs").addEventListener("click", () => {
    const found = findVisibleEvent(S.activeEventId);
    if (!found) return;
    const { ev, group, isGroup } = found;
    if (isGroup && getMyGroupRole(group) !== "admin") return toast("Solo los Admins pueden editar eventos grupales", true);
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="asCl">✕</button><strong>Añadir a ${esc(ev.name)}</strong><span></span></div>
      <input type="search" class="os-input" id="asQ" placeholder="Buscar canción...">
      <div id="asList" style="display:flex;flex-direction:column;gap:7px;max-height:52dvh;overflow-y:auto;"></div>
    `, (box) => {
      box.querySelector("#asCl").onclick = closeModal;
      const draw = () => {
        const q = (box.querySelector("#asQ").value || "").trim().toLowerCase();
        const items = S.songs.filter((s) => !q || `${s.title} ${s.artist}`.toLowerCase().includes(q)).slice(0, 60);
        const curIds = new Set(isGroup ? (ev.songs || []).map((x) => x.id) : (ev.songIds || []));
        const list = box.querySelector("#asList");
        list.innerHTML = items.map((s) => {
          const added = curIds.has(s.id);
          return `<div class="os-song-card" data-pick="${esc(s.id)}" style="padding:10px 12px;">
            <div><strong style="font-size:14px;">${esc(s.title)}</strong><div class="os-muted" style="font-size:12px;">${esc(s.artist || "")} · ${esc(s.key || "—")}</div></div>
            <span style="color:${added ? "var(--ok)" : "var(--accent)"};font-weight:800;">${added ? "✓" : "＋"}</span>
          </div>`;
        }).join("") || `<div class="os-muted" style="text-align:center;padding:12px;">No tenés canciones todavía. Sincronizá la biblioteca o creá una canción primero.</div>`;
        list.querySelectorAll("[data-pick]").forEach((el) => el.onclick = async () => {
          const id = el.dataset.pick;
          const sObj = S.songs.find((x) => x.id === id);
          if (!sObj) return;
          if (isGroup) {
            let nextSongs = Array.isArray(ev.songs) ? [...ev.songs] : [];
            if (nextSongs.some((x) => x.id === id)) nextSongs = nextSongs.filter((x) => x.id !== id);
            else nextSongs.push(serializeSharedSong(sObj));
            ev.songs = nextSongs;
            ev.songIds = nextSongs.map((x) => x.id);
            draw();
            try {
              await CL.saveGroupEvent(group.id, ev);
              await refreshSocialAndChats();
              renderEventDetail();
              renderEvents();
            } catch (err) { toast(err.message, true); }
          } else {
            ev.songIds = ev.songIds || [];
            if (ev.songIds.includes(id)) ev.songIds = ev.songIds.filter((x) => x !== id);
            else ev.songIds.push(id);
            persistEvents();
            draw();
            renderEventDetail();
            renderEvents();
          }
        });
      };
      box.querySelector("#asQ").oninput = draw;
      draw();
    });
  });
  $("edBtnShareChat").addEventListener("click", async () => {
    const found = findVisibleEvent(S.activeEventId);
    if (!found) return;
    const targetGroup = found.isGroup ? found.group : getActiveTeam();
    if (!targetGroup?.id) return toast("Creá o unite a un equipo en Chats primero", true);
    if (getMyGroupRole(targetGroup) === "guest") return toast("Como invitado solo podés leer en este grupo", true);
    const evSongs = resolveEventSongs(found).map(serializeSharedSong);
    try {
      await CL.postGroupNote(targetGroup.id, { type: "event", text: found.ev.name, event: { name: found.ev.name, date: found.ev.date, time: found.ev.time, songs: evSongs } });
      await refreshSocialAndChats();
      toast(`Setlist compartido en ${targetGroup.name}`);
    } catch (e) { toast(e.message || "Error compartiendo setlist", true); }
  });
  $("edBtnDelete").addEventListener("click", async () => {
    const found = findVisibleEvent(S.activeEventId);
    if (!found) return;
    const { ev, group, isGroup } = found;
    if (isGroup && getMyGroupRole(group) !== "admin") return toast("Solo los Admins pueden eliminar eventos grupales", true);
    const ok = await confirmSheet("Eliminar evento", `¿Querés borrar "${ev.name}"? (Tus canciones siguen intactas)`, "Eliminar", true);
    if (!ok) return;
    if (isGroup) {
      try {
        await CL.deleteGroupEvent(group.id, ev.id);
        await refreshSocialAndChats();
      } catch (e) { return toast(e.message, true); }
    } else {
      S.events = S.events.filter((x) => x.id !== ev.id);
      persistEvents();
    }
    $("ovEventDetail").classList.add("hidden");
    renderEvents();
    renderHome();
    toast("Evento eliminado");
  });

  /* ==================== PAGE 4: CHATS (GENERAL, GRUPOS, AMIGOS) ==================== */
  document.querySelectorAll("#osChatSeg button").forEach((b) => b.onclick = () => {
    const sub = b.dataset.csub;
    S.chatSubTab = sub;
    haptic();
    document.querySelectorAll("#osChatSeg button").forEach((x) => x.classList.toggle("active", x === b));
    ["general", "groups", "friends"].forEach((k) => {
      const p = $(`chatPane-${k}`);
      if (!p) return;
      p.classList.toggle("hidden", k !== sub);
      if (k === sub) animatePane(p);
    });
  });

  async function refreshSocialAndChats() {
    if (!CL) return;
    const [grpRes, frRes, shares, subs] = await Promise.all([
      CL.listMyGroupsAndInvites().catch(() => ({ groups: [], invites: [] })),
      CL.listFriendRequestsAndFriends().catch(() => ({ incoming: [], outgoing: [], friends: [] })),
      CL.listDirectShares().catch(() => []),
      CL.listCatalogSubmissions().catch(() => []),
    ]);
    S.groups = grpRes.groups || [];
    S.groupInvites = grpRes.invites || [];
    S.incomingReqs = frRes.incoming || [];
    S.outgoingReqs = frRes.outgoing || [];
    S.friends = frRes.friends || [];
    S.directShares = shares || [];
    S.submissions = subs || [];

    // Fetch latest DM preview per friend so General sorts all chats by recency
    const dmPreviews = await Promise.all(
      S.friends.map((f) => CL.listDirectMessages(f.uid).then((list) => [f.uid, list[list.length - 1] || null]).catch(() => [f.uid, null]))
    );
    const dmMap = {};
    dmPreviews.forEach(([uid, last]) => { if (last) dmMap[uid] = last; });
    S.dmLastMap = dmMap;

    renderHome();
    renderEvents();
    renderSettings();
    renderChatsUi();
    if (!$("ovTeamChat").classList.contains("hidden")) {
      if (S.activeChatMode === "group" && S.activeGroupId) renderTeamChat(true);
    }
    if (S.activeEventId && !$("ovEventDetail").classList.contains("hidden")) renderEventDetail();
  }

  function normSongKey(t) {
    return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  }
  function findLocalSongMatch(shared) {
    if (!shared) return null;
    const tk = normSongKey(shared.title);
    if (!tk && !shared.id) return null;
    return S.songs.find((x) => (tk && normSongKey(x.title) === tk) || (shared.id && x.id === shared.id && (!tk || normSongKey(x.title) === tk))) || null;
  }

  function importSharedSong(shared, extraNote = "", groupObj = null) {
    if (!shared) return null;
    let src = { ...shared };
    // Fallback: if chat message song lacked body, pull full body from group's songs collection
    if (!String(src.body || "").trim() && groupObj && Array.isArray(groupObj.songs)) {
      const k = normSongKey(src.title);
      const full = groupObj.songs.find((gs) => (k && normSongKey(gs.title) === k) || (src.id && gs.id === src.id));
      if (full && full.body) src = { ...full, ...src, body: full.body };
    }
    const cleanTitle = decodeHtmlEntities(String(src.title || "Canción importada").trim()) || "Canción importada";
    const existing = findLocalSongMatch({ ...src, title: cleanTitle });
    if (existing) return existing;
    const cleanBody = decodeHtmlEntities(String(src.body || ""));
    const imported = {
      id: "my_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      title: cleanTitle,
      artist: decodeHtmlEntities(String(src.artist || "").trim()),
      key: String(src.key || "").trim() || (SE ? SE.detectKeyFromText(cleanBody) : "G"),
      bpm: Number(src.bpm) || 80,
      capo: Number(src.capo) || 0,
      meter: String(src.meter || "4/4"),
      setlist: String(src.setlist || "Compartidas"),
      notes: String(extraNote || src.notes || ""),
      fav: false,
      body: cleanBody,
      updatedAt: Date.now(),
    };
    S.songs.unshift(imported);
    persistSongs();
    if (CL && typeof CL.savePersonalSong === "function" && CL.isFirebaseActive?.()) {
      CL.savePersonalSong(imported).catch(() => {});
    }
    renderSongsList();
    renderHome();
    return imported;
  }

  function serializeSharedSong(s) {
    return {
      id: String(s?.id || ("sh_" + Date.now())),
      title: String(s?.title || "Sin título").trim(),
      artist: String(s?.artist || "").trim(),
      key: String(s?.key || "G").trim(),
      bpm: Number(s?.bpm) || 80,
      capo: Number(s?.capo) || 0,
      meter: String(s?.meter || "4/4"),
      setlist: String(s?.setlist || ""),
      notes: String(s?.notes || ""),
      body: String(s?.body || ""),
    };
  }

  function openFriendSongPicker(friend) {
    if (!friend) return;
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="fsCl">✕</button><strong>Enviar a ${esc(friend.displayName || friend.username)}</strong><span></span></div>
      <input type="search" class="os-input" id="fsQ" placeholder="Buscar canción...">
      <div id="fsList" style="display:flex;flex-direction:column;gap:7px;max-height:48dvh;overflow-y:auto;"></div>
    `, (box) => {
      box.querySelector("#fsCl").onclick = closeModal;
      const draw = () => {
        const q = (box.querySelector("#fsQ").value || "").trim().toLowerCase();
        const arr = S.songs.filter((s) => !q || `${s.title} ${s.artist}`.toLowerCase().includes(q)).slice(0, 40);
        const list = box.querySelector("#fsList");
        list.innerHTML = arr.map((s) => `<div class="os-song-card" style="padding:10px 12px;" data-fsid="${esc(s.id)}"><div><strong style="font-size:14px;">${esc(s.title)}</strong><div class="os-muted" style="font-size:12px;">${esc(s.artist || "")} · ${esc(s.key || "G")}</div></div><span style="color:var(--accent);font-weight:800;">Enviar</span></div>`).join("");
        list.querySelectorAll("[data-fsid]").forEach((el) => el.onclick = async () => {
          const s = S.songs.find((x) => x.id === el.dataset.fsid);
          if (!s) return;
          await CL.shareSongWithFriend(friend, serializeSharedSong(s), "");
          closeModal();
          toast(`✓ "${s.title}" enviada a ${friend.displayName || friend.username}`);
        });
      };
      box.querySelector("#fsQ").oninput = draw;
      draw();
    });
  }

  const _markedReadIds = new Set();
  function msgCheckHtml(msg, isGroup) {
    if (!msg) return "";
    const myUid = CL?.getUser?.()?.uid || "local_me";
    const isOpt = String(msg.id || "").startsWith("opt_");
    const readBy = Array.isArray(msg.readBy) ? msg.readBy : [];
    const isRead = readBy.some((u) => u && u !== myUid && u !== msg.authorUid) || (!isGroup && Number(msg.readAt) > 0);
    if (isGroup) {
      return isRead
        ? ico("checkDbl", "width:14px;height:14px;color:#38bdf8;flex-shrink:0;")
        : ico("checkDbl", "width:14px;height:14px;color:var(--muted);opacity:0.75;flex-shrink:0;");
    }
    if (isOpt || msg.delivered === false) {
      return ico("check", "width:14px;height:14px;color:var(--muted);opacity:0.75;flex-shrink:0;");
    }
    if (isRead) {
      return ico("checkDbl", "width:14px;height:14px;color:#38bdf8;flex-shrink:0;");
    }
    return ico("checkDbl", "width:14px;height:14px;color:var(--muted);opacity:0.75;flex-shrink:0;");
  }

  function renderChatsUi() {
    const q = ($("osChatSearch").value || "").trim().toLowerCase();
    const myUList = CL.getUser()?.username || "";
    const myUidList = CL.getUser()?.uid || "local_me";

    const fmtChatTime = (ts) => {
      if (!ts) return { txt: "", recent: false };
      const d = new Date(ts), now = new Date();
      const sameDay = d.toDateString() === now.toDateString();
      if (sameDay) return { txt: d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }), recent: true };
      const diff = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
      if (diff === 1) return { txt: "Ayer", recent: false };
      return { txt: d.toLocaleDateString("es-AR", { day: "numeric", month: "short" }), recent: false };
    };

    const previewMsgText = (n) => {
      if (!n) return "";
      if (n.type === "song" || String(n.text || "").startsWith("__SONG__:")) return `🎵 ${n.song?.title || "Canción compartida"}`;
      if (n.type === "poll" || String(n.text || "").startsWith("__POLL__:")) return `📊 ${n.poll?.q || "Encuesta"}`;
      if (n.type === "event") return `📅 ${n.event?.name || "Setlist"}`;
      return n.text || "";
    };

    const renderGroupRow = (g, gi) => {
      const lastNote = (g.notes || [])[0];
      const isLastMe = lastNote && ((lastNote.authorUid && lastNote.authorUid === myUidList) || lastNote.author === myUList);
      const authorPre = lastNote && !isLastMe && lastNote.authorName ? `${lastNote.authorName.split(" ")[0]}: ` : "";
      const previewBody = lastNote ? previewMsgText(lastNote) : "Tocá para chatear con tu grupo";
      const tm = fmtChatTime(lastNote?.createdAt || g.createdAt);
      const role = getMyGroupRole(g);
      const pendCnt = role === "admin" ? (g.pendingRequests || []).length : 0;
      const grpBg = g.avatarColor || "linear-gradient(135deg,#eab308,#ca8a04)";
      const grpAv = (g.avatarPhoto || g.avatarIcon || g.avatarColor)
        ? `<div class="wa-row-av group-av" style="background:${grpBg};overflow:hidden;">${groupAvatarInner(g, 48)}</div>`
        : `<div class="wa-row-av group-av"><svg class="os-ico" viewBox="0 0 24 24"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>`;
      return `
        <button type="button" class="wa-chat-row" style="animation-delay:${Math.min(gi * 30, 180)}ms;" data-openchat="${esc(g.id)}">
          ${grpAv}
          <div class="wa-row-body">
            <div class="wa-row-top">
              <span class="wa-row-name">${esc(g.name)}</span>
              <span class="wa-row-time ${tm.recent ? "recent" : ""}">${esc(tm.txt)}</span>
            </div>
            <div class="wa-row-bot">
              <div class="wa-row-prev">
                ${isLastMe ? msgCheckHtml(lastNote, true) : ""}
                <span>${esc(authorPre + previewBody)}</span>
              </div>
              ${pendCnt > 0
                ? `<span class="wa-row-pill" style="background:var(--ok);color:#04120a;">+${pendCnt}</span>`
                : `<span class="wa-row-pill ${role === "guest" ? "guest" : ""}">${roleLabelEs(role)}</span>`}
            </div>
          </div>
        </button>
      `;
    };

    const renderFriendChatRow = (f, fi) => {
      const last = S.dmLastMap?.[f.uid] || null;
      const isLastMe = last && ((last.authorUid && last.authorUid === myUidList) || last.author === myUList);
      const previewBody = last ? previewMsgText(last) : (f.instrument || "Tocá para chatear");
      const tm = fmtChatTime(last?.createdAt || 0);
      const dispName = f.displayName || f.username || "Amigo";
      return `
        <button type="button" class="wa-chat-row" style="animation-delay:${Math.min(fi * 30, 180)}ms;" data-opendm="${esc(f.uid)}">
          ${avatarHtml(f, "wa-row-av", dispName)}
          <div class="wa-row-body">
            <div class="wa-row-top">
              <span class="wa-row-name">${esc(dispName)}</span>
              <span class="wa-row-time ${tm.recent ? "recent" : ""}">${esc(tm.txt)}</span>
            </div>
            <div class="wa-row-bot">
              <div class="wa-row-prev">
                ${isLastMe ? msgCheckHtml(last, false) : ""}
                <span>${esc(previewBody)}</span>
              </div>
              <span class="wa-row-pill">Amigo</span>
            </div>
          </div>
        </button>
      `;
    };

    // Pending group invites (shown in General)
    $("osGroupInvitesWrap").innerHTML = S.groupInvites.map((inv) => `
      <div class="os-card" style="border-color:var(--accent);">
        <div class="os-between">
          <div><strong>Invitación: ${esc(inv.groupName)}</strong><div class="os-muted">De ${esc(inv.fromName || inv.fromUsername)}</div></div>
          <div class="os-row">
            <button type="button" class="os-btn os-btn-primary os-btn-sm" data-giok="${esc(inv.id)}">Aceptar</button>
            <button type="button" class="os-btn os-btn-sm" data-gino="${esc(inv.id)}">✕</button>
          </div>
        </div>
      </div>
    `).join("");
    $("osGroupInvitesWrap").querySelectorAll("[data-giok]").forEach((b) => b.onclick = async () => {
      await CL.respondGroupInvite(b.dataset.giok, true); toast("✓ Te uniste al grupo"); refreshSocialAndChats();
    });
    $("osGroupInvitesWrap").querySelectorAll("[data-gino]").forEach((b) => b.onclick = async () => {
      await CL.respondGroupInvite(b.dataset.gino, false); refreshSocialAndChats();
    });

    const grps = S.groups.filter((g) => !q || g.name.toLowerCase().includes(q));
    const frs = S.friends.filter((f) => !q || `${f.displayName || ""} ${f.instrument || ""}`.toLowerCase().includes(q));

    // GENERAL TAB: All Group + Individual Friend chats combined, sorted by most recent message
    const genItems = [
      ...grps.map((g) => ({ kind: "group", ts: (g.notes || [])[0]?.createdAt || g.createdAt || 0, g })),
      ...frs.map((f) => ({ kind: "dm", ts: S.dmLastMap?.[f.uid]?.createdAt || 0, f })),
    ].sort((a, b) => b.ts - a.ts);

    const genEl = $("osGeneralChatsList");
    if (genEl) {
      genEl.innerHTML = genItems.length
        ? genItems.map((it, idx) => it.kind === "group" ? renderGroupRow(it.g, idx) : renderFriendChatRow(it.f, idx)).join("")
        : `<div class="os-empty">${mascotSvg("chat")}<strong>Sin conversaciones todavía</strong><p>Tocá ＋ arriba para crear un grupo o buscar músicos.</p></div>`;
      genEl.querySelectorAll("[data-openchat]").forEach((el) => el.onclick = () => { haptic(); openTeamChat(el.dataset.openchat); });
      genEl.querySelectorAll("[data-opendm]").forEach((el) => el.onclick = () => {
        const f = S.friends.find((x) => x.uid === el.dataset.opendm);
        if (f) { haptic(); openDirectChat(f); }
      });
    }

    // GRUPOS TAB: Groups only
    const tcEl = $("osTeamChatsList");
    tcEl.innerHTML = grps.length
      ? grps.map((g, gi) => renderGroupRow(g, gi)).join("")
      : `<div class="os-empty">${mascotSvg("chat")}<strong>Sin grupos todavía</strong><p>Tocá ＋ arriba para crear un grupo o unirte con un código.</p></div>`;
    tcEl.querySelectorAll("[data-openchat]").forEach((el) => el.onclick = () => { haptic(); openTeamChat(el.dataset.openchat); });

    // AMIGOS TAB: Incoming requests (if any) + Friends chat list (NO @username shown!)
    $("osFriendReqsCard")?.classList.toggle("hidden", !S.incomingReqs.length);
    $("osFriendReqsList").innerHTML = S.incomingReqs.map((r) => `
      <div class="os-between" style="padding:4px 0;gap:10px;">
        <div class="os-row" style="min-width:0;flex:1;">
          ${avatarHtml({ photoURL: r.fromPhoto || "" }, "os-avatar os-avatar-sm", r.fromName || r.fromUsername)}
          <div style="min-width:0;">
            <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(r.fromName || r.fromUsername)}</strong>
            <div class="os-muted">@${esc(r.fromUsername)}</div>
          </div>
        </div>
        <div class="os-row" style="gap:5px;flex-shrink:0;">
          <button type="button" class="os-btn os-btn-primary os-btn-sm" data-fok="${esc(r.id)}">Aceptar</button>
          <button type="button" class="os-btn os-btn-sm" data-fno="${esc(r.id)}">✕</button>
        </div>
      </div>
    `).join("");
    $("osFriendReqsList").querySelectorAll("[data-fok]").forEach((b) => b.onclick = async () => {
      const reqId = b.dataset.fok;
      const req = S.incomingReqs.find((x) => x.id === reqId);
      // Optimistic UI: update immediately (0ms lag)
      S.incomingReqs = S.incomingReqs.filter((x) => x.id !== reqId);
      if (req && !S.friends.some((f) => f.uid === req.fromUid)) {
        S.friends.unshift({
          reqId: req.id,
          uid: req.fromUid,
          username: req.fromUsername,
          displayName: req.fromName || req.fromUsername,
          photoURL: req.fromPhoto || "",
        });
      }
      haptic();
      renderChatsUi();
      toast("✓ Amigo agregado");
      CL.respondFriendRequest(reqId, true)
        .then(() => refreshSocialAndChats().catch(() => {}))
        .catch((e) => { toast(e.message || "Error aceptando solicitud", true); refreshSocialAndChats().catch(() => {}); });
    });
    $("osFriendReqsList").querySelectorAll("[data-fno]").forEach((b) => b.onclick = async () => {
      const reqId = b.dataset.fno;
      S.incomingReqs = S.incomingReqs.filter((x) => x.id !== reqId);
      haptic();
      renderChatsUi();
      CL.respondFriendRequest(reqId, false)
        .then(() => refreshSocialAndChats().catch(() => {}))
        .catch(() => refreshSocialAndChats().catch(() => {}));
    });

    const frEl = $("osFriendsList");
    frEl.innerHTML = frs.length
      ? frs.map((f, fi) => renderFriendChatRow(f, fi)).join("")
      : `<div class="os-empty">${mascotSvg("chat")}<strong>Sin amigos todavía</strong><p>Tocá ＋ arriba y elegí "Buscar músicos" para agregar compañeros.</p></div>`;
    frEl.querySelectorAll("[data-opendm]").forEach((el) => el.onclick = () => {
      const f = S.friends.find((x) => x.uid === el.dataset.opendm);
      if (f) { haptic(); openDirectChat(f); }
    });
  }

  let _userSearchSeq = 0;
  function openUserSearchModal() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="usCl">✕</button><strong>Buscar por @usuario</strong><span></span></div>
      <div class="os-row" style="gap:8px;">
        <input type="search" class="os-input" id="usQuery" placeholder="Escribí el @usuario exacto..." autocomplete="off" autocapitalize="none" style="flex:1;">
        <button type="button" class="os-btn os-btn-primary os-btn-sm" id="usGo">Buscar</button>
      </div>
      <div id="usResults" style="display:flex;flex-direction:column;gap:8px;max-height:50dvh;overflow-y:auto;">
        <div class="os-muted" style="font-size:12.5px;line-height:1.45;padding:6px 2px;">Por privacidad, solo se muestran resultados si escribís el <strong>nombre de usuario exacto</strong> de la persona (ej. <code>@nombre_usuario</code>).</div>
      </div>
    `, (box) => {
      const qEl = box.querySelector("#usQuery");
      const out = box.querySelector("#usResults");
      const run = async () => {
        const seq = ++_userSearchSeq;
        const q = (qEl.value || "").trim();
        const clean = CL.normHandle(q);
        if (!q || clean.length < 3) {
          out.innerHTML = `<div class="os-muted" style="font-size:12.5px;line-height:1.45;padding:6px 2px;">Escribí el <strong>@usuario exacto</strong> (mínimo 3 caracteres) para buscar a alguien conocido.</div>`;
          return;
        }
        out.innerHTML = `<div class="os-muted" style="font-size:12.5px;">Buscando @${esc(clean)}...</div>`;
        try {
          const users = await CL.searchUsers(clean);
          if (seq !== _userSearchSeq) return;
          const fSet = new Set(S.friends.map((f) => f.uid));
          const oSet = new Set(S.outgoingReqs.map((r) => r.toUid));
          out.innerHTML = users.length ? users.map((u) => {
            const isFriend = fSet.has(u.uid);
            const subLine = isFriend
              ? (u.instrument || "Amigo")
              : `@${u.username || "musico"}${u.instrument ? ` · ${u.instrument}` : ""}`;
            return `
              <div class="os-between" style="padding:5px 0;">
                <div class="os-row" style="min-width:0;flex:1;">${avatarHtml(u, "os-avatar os-avatar-sm", u.displayName || u.username)}<div style="min-width:0;"><strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(u.displayName || u.username)}</strong><div class="os-muted" style="font-size:12px;">${esc(subLine)}</div></div></div>
                ${isFriend ? `<span style="color:var(--ok);font-size:12px;font-weight:700;flex-shrink:0;">✓ Amigo</span>`
                  : (oSet.has(u.uid) ? `<span class="os-muted" style="font-size:12px;flex-shrink:0;">Enviada</span>`
                    : `<button type="button" class="os-btn os-btn-primary os-btn-sm" data-addfr="${esc(u.uid)}" style="flex-shrink:0;">＋ Agregar</button>`)}
              </div>
            `;
          }).join("") : `<div class="os-muted" style="font-size:12.5px;line-height:1.45;">No se encontró ninguna cuenta con <strong>@${esc(clean)}</strong>. Revisá que el nombre de usuario sea exacto.</div>`;
          out.querySelectorAll("[data-addfr]").forEach((b) => b.onclick = () => {
            if (b.disabled) return;
            const u = users.find((x) => x.uid === b.dataset.addfr);
            if (!u) return;
            b.disabled = true; b.textContent = "✓ Enviada";
            haptic();
            if (!S.outgoingReqs.some((r) => r.toUid === u.uid)) {
              S.outgoingReqs.unshift({ toUid: u.uid, toUsername: u.username, toName: u.displayName || u.username, status: "pending" });
            }
            toast(`✓ Solicitud enviada a ${u.displayName || "@" + u.username}`);
            CL.sendFriendRequest(u)
              .then(() => refreshSocialAndChats().catch(() => {}))
              .catch((e) => {
                S.outgoingReqs = S.outgoingReqs.filter((r) => r.toUid !== u.uid);
                b.disabled = false; b.textContent = "＋ Agregar";
                toast(e.message || "Error enviando solicitud", true);
              });
          });
        } catch (e) {
          if (seq !== _userSearchSeq) return;
          out.innerHTML = `<div class="os-muted" style="color:var(--danger);">${esc(e.message || "No se pudo buscar")}</div>`;
        }
      };
      box.querySelector("#usCl").onclick = closeModal;
      box.querySelector("#usGo").onclick = run;
      qEl.addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
      setTimeout(() => qEl.focus(), 100);
    });
  }

  $("osChatSearch").addEventListener("input", () => renderChatsUi());

  $("btnChatsAddMenu").addEventListener("click", (e) => {
    e.stopPropagation();
    showPopMenu(e.currentTarget, [
      { ico: ico("plus"), label: "Crear equipo / grupo", onClick: openCreateGroupModal },
      { ico: ico("key"), label: "Unirme por código", onClick: openJoinGroupModal },
      { ico: ico("search"), label: "Buscar músicos (@)", onClick: openUserSearchModal },
    ]);
  });

  function openCreateGroupModal() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="cgCl">✕</button><strong>Crear equipo</strong><span></span></div>
      <input type="text" class="os-input" id="cgName" placeholder="Nombre (ej: Red de Adoración, Jóvenes)">
      <input type="text" class="os-input" id="cgDesc" placeholder="Descripción (opcional)">
      <button type="button" class="os-btn os-btn-primary" id="cgGo" style="width:100%;height:46px;">Crear equipo</button>
    `, (box) => {
      box.querySelector("#cgCl").onclick = closeModal;
      box.querySelector("#cgGo").onclick = async () => {
        try {
          const g = await CL.createGroup(box.querySelector("#cgName").value, box.querySelector("#cgDesc").value);
          prefs.activeTeamId = g.id; applyPrefs();
          closeModal();
          await refreshSocialAndChats();
          toast(`✓ Equipo creado · Código ${g.inviteCode}`);
          openTeamChat(g.id);
        } catch (e) { toast(e.message, true); }
      };
    });
  }

  function openJoinGroupModal() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="jgCl">✕</button><strong>Unirme por código</strong><span></span></div>
      <input type="text" class="os-input" id="jgCode" placeholder="Ej: STAGE-2026">
      <button type="button" class="os-btn os-btn-primary" id="jgGo" style="width:100%;height:46px;">Unirme</button>
    `, (box) => {
      box.querySelector("#jgCl").onclick = closeModal;
      box.querySelector("#jgGo").onclick = async () => {
        try {
          const g = await CL.joinGroupByCode(box.querySelector("#jgCode").value);
          closeModal();
          if (g?.pendingApproval) {
            toast(`✓ Solicitud enviada a ${g.name}. Un Admin debe aprobar tu ingreso.`);
            return;
          }
          prefs.activeTeamId = g.id; applyPrefs();
          await refreshSocialAndChats();
          toast(`✓ Te uniste a ${g.name}`);
          openTeamChat(g.id);
        } catch (e) { toast(e.message, true); }
      };
    });
  }

  /* ==================== WHATSAPP / ONSTAGE MESSAGING ENGINE (GROUPS + 1-TO-1 DM) ==================== */
  const REACTION_DEFS = [
    { id: "thumb", emoji: "👍", label: "Me gusta" },
    { id: "heart", emoji: "❤️", label: "Me encanta" },
    { id: "laugh", emoji: "😂", label: "Jaja" },
    { id: "wow",   emoji: "😮", label: "Asombro" },
    { id: "sad",   emoji: "😢", label: "Triste" },
    { id: "pray",  emoji: "🙏", label: "Amén" },
    { id: "flame", emoji: "🔥", label: "Fuego" },
    { id: "music", emoji: "🎵", label: "Música" },
    { id: "clap",  emoji: "👏", label: "Aplauso" },
    { id: "raise", emoji: "🙌", label: "Aleluya" },
  ];
  const QUICK_REACTION_IDS = ["thumb", "heart", "laugh", "wow", "sad", "pray", "flame"];

  const LS_STARRED_MSGS = "ls_starred_msgs_v1";
  const LS_GROUP_NOTIFS = "ls_group_notifs_v1";
  function loadStarredSet() {
    try { return new Set(JSON.parse(localStorage.getItem(LS_STARRED_MSGS) || "[]")); } catch { return new Set(); }
  }
  function saveStarredSet(setObj) {
    try { localStorage.setItem(LS_STARRED_MSGS, JSON.stringify([...setObj])); } catch {}
  }
  const STARRED_MSGS = loadStarredSet();
  function getGroupNotifPref(gid) {
    try {
      const m = JSON.parse(localStorage.getItem(LS_GROUP_NOTIFS) || "{}");
      return m[gid] || "all";
    } catch { return "all"; }
  }
  function setGroupNotifPref(gid, val) {
    try {
      const m = JSON.parse(localStorage.getItem(LS_GROUP_NOTIFS) || "{}");
      m[gid] = val;
      localStorage.setItem(LS_GROUP_NOTIFS, JSON.stringify(m));
    } catch {}
  }

  function stopChatPolling() {
    clearInterval(S.chatPollTimer);
    S.chatPollTimer = 0;
  }
  function startChatPolling() {
    stopChatPolling();
    S.chatPollTimer = setInterval(async () => {
      if ($("ovTeamChat").classList.contains("hidden")) { stopChatPolling(); return; }
      try {
        if (S.activeChatMode === "dm" && S.activeDmFriend) {
          S.dmMessages = await CL.listDirectMessages(S.activeDmFriend.uid);
          renderTeamChat(true);
        } else if (S.activeGroupId) {
          const gi = await CL.listMyGroupsAndInvites();
          S.groups = gi.groups || [];
          renderTeamChat(true);
        }
      } catch (_) {}
    }, 4500);
  }

  function clearReplyDraft() {
    S.replyDraft = null;
    $("tcReplyBar").classList.add("hidden");
  }
  function setReplyDraft(msg) {
    const preview = msg.type === "song" ? `Canción: ${msg.song?.title || ""}` : (msg.type === "event" ? `Evento: ${msg.event?.name || ""}` : (msg.text || ""));
    S.replyDraft = { id: msg.id, author: msg.authorName || msg.author || "Músico", text: preview.slice(0, 90) };
    $("tcReplyAuthor").textContent = `Respondiendo a ${S.replyDraft.author}`;
    $("tcReplyText").textContent = S.replyDraft.text;
    $("tcReplyBar").classList.remove("hidden");
    $("tcMsgInput").focus();
  }
  $("tcReplyCancel").addEventListener("click", clearReplyDraft);

  function openTeamChat(gid) {
    S.activeChatMode = "group";
    S.activeGroupId = gid;
    S.activeDmFriend = null;
    S.msgMultiSelect = false;
    S.selectedMsgIds.clear();
    _lastChatSig = "";
    clearReplyDraft();
    renderTeamChat(false, true);
    openElAnim($("ovTeamChat"));
    startChatPolling();
  }

  async function openDirectChat(friend) {
    if (!friend) return;
    S.activeChatMode = "dm";
    S.activeDmFriend = friend;
    S.activeGroupId = null;
    S.msgMultiSelect = false;
    S.selectedMsgIds.clear();
    _lastChatSig = "";
    clearReplyDraft();
    S.dmMessages = await CL.listDirectMessages(friend.uid).catch(() => []);
    renderTeamChat(false, true);
    openElAnim($("ovTeamChat"));
    startChatPolling();
  }

  function normalizeChatMessage(n) {
    const out = { ...n, type: n.type || "text", reactions: n.reactions || {} };
    const raw = String(n.text || "");
    if (!out.song && raw.startsWith("__SONG__:")) {
      try { out.song = JSON.parse(raw.slice(9)); out.type = "song"; } catch (_) {}
    } else if (!out.poll && raw.startsWith("__POLL__:")) {
      try { out.poll = JSON.parse(raw.slice(9)); out.type = "poll"; } catch (_) {}
    } else if (!out.event && raw.startsWith("__EVENT__:")) {
      try { out.event = JSON.parse(raw.slice(10)); out.type = "event"; } catch (_) {}
    }
    return out;
  }

  function formatDateGroup(ts) {
    const d = new Date(ts || Date.now());
    const now = new Date();
    const diffDays = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
    if (diffDays === 0) return "Hoy";
    if (diffDays === 1) return "Ayer";
    return d.toLocaleDateString("es-AR", { day: "numeric", month: "short" });
  }

  const WA_SENDER_COLORS = ["#34d399", "#38bdf8", "#f472b6", "#fbbf24", "#a78bfa", "#fb923c", "#2dd4bf"];
  function waSenderColor(name) {
    const s = String(name || "a");
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return WA_SENDER_COLORS[h % WA_SENDER_COLORS.length];
  }
  function closeWaActionOverlay() {
    $("waActionOverlay")?.classList.add("hidden");
    $("waReactFloatBar")?.classList.add("hidden");
    $("tcSelPopMenu")?.classList.add("hidden");
  }
  $("waActionOverlay")?.addEventListener("click", (e) => {
    if (e.target === $("waActionOverlay")) closeWaActionOverlay();
  });

  function exitMsgSelectionMode() {
    S.msgMultiSelect = false;
    S.selectedMsgIds.clear();
    $("waReactFloatBar")?.classList.add("hidden");
    $("tcSelPopMenu")?.classList.add("hidden");
    renderTeamChat(true, true);
  }

  function isMsgFromMe(msg) {
    if (!msg) return false;
    const myU = CL?.getUser?.()?.username || "";
    const myUid = CL?.getUser?.()?.uid || "local_me";
    return (msg.authorUid && msg.authorUid === myUid) || (myU && msg.author === myU) || msg.fromUid === myUid;
  }

  function msgPreviewText(msg) {
    if (!msg) return "";
    if (msg.type === "song") return `🎵 ${msg.song?.title || "Canción"}`;
    if (msg.type === "event") return `📅 ${msg.event?.name || "Evento"}`;
    if (msg.type === "poll") return `📊 ${msg.poll?.q || "Encuesta"}`;
    return String(msg.text || "");
  }

  function getActiveChatNotes() {
    const isDm = S.activeChatMode === "dm";
    const g = !isDm ? S.groups.find((x) => x.id === S.activeGroupId) : null;
    const raw = isDm ? (S.dmMessages || []) : (g?.notes || []);
    return [...raw].map(normalizeChatMessage).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  async function toggleChatReaction(msgId, rKey) {
    const isDm = S.activeChatMode === "dm";
    const fr = isDm ? S.activeDmFriend : null;
    haptic();
    try {
      if (isDm && fr) {
        await CL.toggleDirectReaction(fr.uid, msgId, rKey);
        S.dmMessages = await CL.listDirectMessages(fr.uid);
        renderTeamChat(true, true);
      } else if (S.activeGroupId) {
        await CL.toggleGroupReaction(S.activeGroupId, msgId, rKey);
        await refreshSocialAndChats();
      }
    } catch (err) { toast(err.message || "Error al reaccionar", true); }
  }

  function positionFloatingReactionBar(msg, rowEl, isGuest) {
    const bar = $("waReactFloatBar");
    const shell = document.querySelector("#ovTeamChat .wa-wall-shell");
    if (!bar || !shell || !msg || !rowEl || isGuest) {
      bar?.classList.add("hidden");
      return;
    }
    const myU = CL?.getUser?.()?.username || "";
    const showQuick = (expanded = false) => {
      const defs = expanded ? REACTION_DEFS : REACTION_DEFS.filter((r) => QUICK_REACTION_IDS.includes(r.id));
      bar.innerHTML = defs.map((rd) => {
        const users = Array.isArray(msg.reactions?.[rd.id]) ? msg.reactions[rd.id] : [];
        const mine = users.includes(myU);
        return `<button type="button" class="wa-fr-btn ${mine ? "mine" : ""}" data-frkey="${rd.id}" title="${rd.label}">${rd.emoji}</button>`;
      }).join("") + (!expanded ? `<button type="button" class="wa-fr-plus" id="waFrMore" title="Más reacciones">＋</button>` : "");

      bar.querySelectorAll("[data-frkey]").forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const k = b.dataset.frkey;
        exitMsgSelectionMode();
        await toggleChatReaction(msg.id, k);
      });
      bar.querySelector("#waFrMore")?.addEventListener("click", (e) => {
        e.stopPropagation();
        showQuick(true);
      });
    };
    showQuick(false);
    bar.classList.remove("hidden");

    // Position cleanly just above the selected row (or below if near the top edge)
    const shellRect = shell.getBoundingClientRect();
    const rowRect = rowEl.getBoundingClientRect();
    const relTop = rowRect.top - shellRect.top;
    const targetTop = relTop > 64 ? (relTop - 54) : Math.min(shellRect.height - 62, (rowRect.bottom - shellRect.top) + 8);
    bar.style.top = `${Math.max(8, Math.round(targetTop))}px`;
  }

  function openWaMessageActions(msg, { isDm, fr, isGuest, canWrite }, rowEl = null) {
    if (!msg) return;
    haptic();
    S.msgMultiSelect = true;
    S.selectedMsgIds.clear();
    S.selectedMsgIds.add(msg.id);
    $("tcSelPopMenu")?.classList.add("hidden");
    renderTeamChat(true, true);
    requestAnimationFrame(() => {
      const selRow = $("tcMessagesWrap")?.querySelector(`.wa-msg-row.selected`);
      if (selRow && !isGuest) positionFloatingReactionBar(msg, selRow, isGuest);
    });
  }

  function openMessageInfoScreen(msg) {
    if (!msg) return;
    const isDm = S.activeChatMode === "dm";
    const g = !isDm ? S.groups.find((x) => x.id === S.activeGroupId) : null;
    const fr = isDm ? S.activeDmFriend : null;
    const myUid = CL?.getUser?.()?.uid || "local_me";
    const readIds = Array.isArray(msg.readBy) ? msg.readBy.filter((u) => u && u !== myUid) : [];
    const members = isDm
      ? (fr ? [{ uid: fr.uid, displayName: fr.displayName || fr.username, username: fr.username, photoData: fr.photoData, photoURL: fr.photoURL, avatarId: fr.avatarId }] : [])
      : Array.from(new Set([...(g?.members || []), ...Object.keys(g?.memberInfo || {})]))
          .filter((uid) => uid !== myUid)
          .map((uid) => ({ uid, ...(g?.memberInfo?.[uid] || { displayName: "Músico", username: "musico" }) }));

    const readers = members.filter((m) => readIds.includes(m.uid));
    const delivered = members.filter((m) => !readIds.includes(m.uid));
    const sentDt = new Date(msg.createdAt || Date.now());
    const sentStr = sentDt.toLocaleDateString("es-AR", { day: "numeric", month: "short" }) + ", " + sentDt.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
    const tm = sentDt.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
    const reactList = REACTION_DEFS.map((rd) => {
      const us = Array.isArray(msg.reactions?.[rd.id]) ? msg.reactions[rd.id] : [];
      return us.length ? `<span class="os-react-pill"><span class="wa-react-emoji">${rd.emoji}</span><span>${us.length}</span></span>` : "";
    }).filter(Boolean).join("");

    $("miScreenBody").innerHTML = `
      <div class="mi-preview-stage">
        <div class="os-msg me has-tail" style="max-width:88%;margin:0;">
          ${msg.replyTo ? `<div class="os-msg-quote"><strong style="font-size:11px;color:var(--accent);">${esc(msg.replyTo.author)}</strong><span>${esc(msg.replyTo.text)}</span></div>` : ""}
          <div style="font-size:14.5px;line-height:1.4;white-space:pre-wrap;word-break:break-word;">${esc(msgPreviewText(msg))}</div>
          <div class="os-msg-meta">
            ${msg.edited ? `<span class="wa-meta-edited">Editado</span>` : ""}
            ${STARRED_MSGS.has(msg.id) ? `<span class="wa-meta-star">★</span>` : ""}
            <span>${tm}</span>
            ${msgCheckHtml(msg, !isDm)}
          </div>
        </div>
        ${reactList ? `<div class="os-row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end;">${reactList}</div>` : ""}
      </div>

      <div class="mi-status-card">
        <div class="mi-status-head">
          <span style="color:#38bdf8;">✓✓ Leído por</span>
          <span class="os-muted" style="font-size:12px;">${readers.length}</span>
        </div>
        ${readers.length ? readers.map((m) => `
          <div class="mi-reader-row">
            <div class="os-row" style="gap:10px;min-width:0;flex:1;">
              ${avatarHtml(m, "os-avatar os-avatar-sm", m.displayName || m.username)}
              <div style="min-width:0;">
                <strong style="display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.displayName || m.username)}</strong>
                <span class="os-muted" style="font-size:11.5px;">@${esc(m.username || "musico")}</span>
              </div>
            </div>
            <span style="color:#38bdf8;font-size:12px;font-weight:700;">Leído</span>
          </div>`).join("") : `<div class="mi-reader-row"><span class="os-muted" style="font-size:13px;">Aún nadie lo leyó</span></div>`}
      </div>

      <div class="mi-status-card">
        <div class="mi-status-head">
          <span>✓✓ Entregado a</span>
          <span class="os-muted" style="font-size:12px;">${delivered.length}</span>
        </div>
        ${delivered.length ? delivered.map((m) => `
          <div class="mi-reader-row">
            <div class="os-row" style="gap:10px;min-width:0;flex:1;">
              ${avatarHtml(m, "os-avatar os-avatar-sm", m.displayName || m.username)}
              <div style="min-width:0;">
                <strong style="display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(m.displayName || m.username)}</strong>
                <span class="os-muted" style="font-size:11.5px;">@${esc(m.username || "musico")}</span>
              </div>
            </div>
            <span class="os-muted" style="font-size:12px;">Pendiente</span>
          </div>`).join("") : `<div class="mi-reader-row"><span class="os-muted" style="font-size:13px;">${members.length ? "Todos los integrantes ya lo leyeron" : "Solo vos en este grupo"}</span></div>`}
      </div>

      <div class="mi-status-card">
        <div class="mi-reader-row">
          <span class="os-muted" style="font-size:13px;">Enviado</span>
          <strong style="font-size:13.5px;">${esc(sentStr)}</strong>
        </div>
        ${msg.editedAt ? `<div class="mi-reader-row"><span class="os-muted" style="font-size:13px;">Última edición</span><strong style="font-size:13.5px;">${esc(new Date(msg.editedAt).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false }))}</strong></div>` : ""}
      </div>
    `;
    openElAnim($("ovMsgInfo"));
  }
  $("miOvBack")?.addEventListener("click", () => closeElAnim($("ovMsgInfo")));

  function openEditMessageModal(msg) {
    if (!msg || msg.type !== "text") return;
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="emCl">✕</button><strong>Editar mensaje</strong><span></span></div>
      <textarea class="os-input" id="emTxt" rows="3" style="min-height:84px;resize:none;">${esc(msg.text || "")}</textarea>
      <button type="button" class="os-btn os-btn-primary" id="emSave" style="width:100%;height:44px;border-radius:14px;">✓ Guardar cambios</button>
    `, (box) => {
      const ta = box.querySelector("#emTxt");
      setTimeout(() => ta?.focus(), 60);
      box.querySelector("#emCl").onclick = closeModal;
      box.querySelector("#emSave").onclick = async () => {
        const clean = String(ta?.value || "").trim();
        if (!clean) return toast("El mensaje no puede quedar vacío", true);
        closeModal();
        const isDm = S.activeChatMode === "dm";
        const fr = isDm ? S.activeDmFriend : null;
        if (isDm && fr) {
          S.dmMessages = (S.dmMessages || []).map((m) => m.id === msg.id ? { ...m, text: clean, edited: true, editedAt: Date.now() } : m);
          renderTeamChat(true, true);
          await CL.editDirectMessage?.(fr.uid, msg.id, clean).catch(() => {});
        } else if (S.activeGroupId) {
          const g = S.groups.find((x) => x.id === S.activeGroupId);
          if (g) g.notes = (g.notes || []).map((n) => n.id === msg.id ? { ...n, text: clean, edited: true, editedAt: Date.now() } : n);
          renderTeamChat(true, true);
          await CL.editGroupMessage?.(S.activeGroupId, msg.id, clean).catch(() => {});
        }
        toast("✓ Mensaje editado");
      };
    });
  }

  function openForwardMessagesModal(msgs) {
    if (!msgs?.length) return;
    const writableGroups = S.groups.filter((g) => getMyGroupRole(g) !== "guest");
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="fwCl">✕</button><strong>Reenviar ${msgs.length === 1 ? "mensaje" : msgs.length + " mensajes"}</strong><span></span></div>
      <div class="os-group" style="max-height:56dvh;overflow-y:auto;">
        ${writableGroups.map((g) => `<button type="button" class="os-row-item" data-fwg="${esc(g.id)}"><span class="os-row-left">${ico("users")}<span>Grupo: ${esc(g.name)}</span></span><span>↪</span></button>`).join("")}
        ${S.friends.map((f) => `<button type="button" class="os-row-item" data-fwf="${esc(f.uid)}"><span class="os-row-left">${ico("chat")}<span>${esc(f.displayName || f.username)}</span></span><span>↪</span></button>`).join("")}
        ${(!writableGroups.length && !S.friends.length) ? `<div class="os-muted" style="padding:16px;text-align:center;">No tenés otros grupos o amigos todavía.</div>` : ""}
      </div>
    `, (box) => {
      box.querySelector("#fwCl").onclick = closeModal;
      const buildPayload = (m) => {
        if (m.type === "song" && m.song) return { type: "song", text: `Canción: ${m.song.title}`, song: m.song };
        if (m.type === "event" && m.event) return { type: "event", text: `Evento: ${m.event.name}`, event: m.event };
        return { type: "text", text: msgPreviewText(m) };
      };
      box.querySelectorAll("[data-fwg]").forEach((b) => b.onclick = async () => {
        const gid = b.dataset.fwg;
        closeModal();
        for (const m of msgs) await CL.postGroupNote(gid, buildPayload(m)).catch(() => {});
        await refreshSocialAndChats().catch(() => {});
        toast(`✓ Reenviado al grupo`);
      });
      box.querySelectorAll("[data-fwf]").forEach((b) => b.onclick = async () => {
        const f = S.friends.find((x) => x.uid === b.dataset.fwf);
        if (!f) return;
        closeModal();
        for (const m of msgs) await CL.sendDirectMessage(f, buildPayload(m)).catch(() => {});
        toast(`✓ Reenviado a ${f.displayName || f.username}`);
      });
    });
  }

  async function replyPrivatelyToMsg(msg) {
    if (!msg) return;
    const g = S.groups.find((x) => x.id === S.activeGroupId);
    const uid = msg.authorUid || "";
    const memberInfo = (uid && g?.memberInfo?.[uid]) || {};
    const existingFriend = S.friends.find((f) => f.uid === uid || (msg.author && f.username === msg.author));
    const target = existingFriend || {
      uid: uid || ("u_" + (msg.author || "member")),
      displayName: memberInfo.displayName || msg.authorName || msg.author || "Músico",
      username: memberInfo.username || msg.author || "musico",
      instrument: memberInfo.instrument || "",
      photoData: memberInfo.photoData || "",
      photoURL: memberInfo.photoURL || "",
      avatarId: memberInfo.avatarId || "",
    };
    await openDirectChat(target);
    setReplyDraft(msg);
  }

  let _lastChatSig = "";
  function renderTeamChat(preserveScroll = false, forceRedraw = false) {
    const isDm = S.activeChatMode === "dm";
    const g = !isDm ? S.groups.find((x) => x.id === S.activeGroupId) : null;
    const fr = isDm ? S.activeDmFriend : null;
    if (!isDm && !g) { stopChatPolling(); $("ovTeamChat").classList.add("hidden"); return; }
    if (isDm && !fr) { stopChatPolling(); $("ovTeamChat").classList.add("hidden"); return; }

    const myRole = isDm ? "admin" : getMyGroupRole(g);
    const isGuest = !isDm && myRole === "guest";
    const canWrite = !isGuest;
    const canImport = !isGuest;

    const isSelMode = !!S.msgMultiSelect && S.selectedMsgIds.size > 0;
    if (S.msgMultiSelect && S.selectedMsgIds.size === 0) S.msgMultiSelect = false;

    const myU = CL.getUser()?.username || "";
    const myUid = CL.getUser()?.uid || "local_me";
    const rawList = isDm ? (S.dmMessages || []) : (g.notes || []);
    const notes = [...rawList].map(normalizeChatMessage).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    // Swap normal chat header <-> WhatsApp Contextual Top Selection Bar
    $("tcNormalHead")?.classList.toggle("hidden", isSelMode);
    $("tcSelHead")?.classList.toggle("hidden", !isSelMode);
    $("tcBtnInfo").classList.toggle("hidden", isDm || isSelMode);
    $("tcChatBar")?.classList.toggle("hidden", isGuest);
    $("tcGuestBar")?.classList.toggle("hidden", !isGuest);
    $("tcMsgBatchBar")?.classList.add("hidden");

    if (isSelMode) {
      const selMsgs = notes.filter((n) => S.selectedMsgIds.has(n.id));
      const single = selMsgs.length === 1 ? selMsgs[0] : null;
      const allStarred = selMsgs.length > 0 && selMsgs.every((m) => STARRED_MSGS.has(m.id));
      const canDelAny = selMsgs.some((m) => isMsgFromMe(m) || (!isDm && myRole === "admin"));
      if ($("tcSelCount")) $("tcSelCount").textContent = String(selMsgs.length);
      $("tcSelReply")?.classList.toggle("hidden", !(single && canWrite));
      $("tcSelStar")?.classList.toggle("starred", allStarred);
      $("tcSelDelete")?.classList.toggle("hidden", !canDelAny);
      if (!single) $("waReactFloatBar")?.classList.add("hidden");
    } else {
      $("waReactFloatBar")?.classList.add("hidden");
      $("tcSelPopMenu")?.classList.add("hidden");
      if (isGuest) clearReplyDraft();
    }

    // Pinned message bar
    const pinned = !isDm ? g?.pinnedNote : null;
    const pinBar = $("tcPinnedBar");
    if (pinBar) {
      pinBar.classList.toggle("hidden", !pinned);
      if (pinned) {
        if ($("tcPinnedAuthor")) $("tcPinnedAuthor").textContent = `Mensaje fijado · ${pinned.authorName || pinned.author || ""}`;
        if ($("tcPinnedText")) $("tcPinnedText").textContent = pinned.text || "";
      }
    }

    if (isDm) {
      applyAvatarEl($("tcAvatar"), fr, fr.displayName || fr.username);
      $("tcTitle").textContent = fr.displayName || fr.username;
      $("tcSub").textContent = fr.instrument ? `${fr.instrument} · Chat privado` : "Chat privado";
    } else {
      const mc = (g.members || []).length || 1;
      $("tcAvatar").style.background = g.avatarColor || "linear-gradient(135deg,#eab308,#ca8a04)";
      $("tcAvatar").innerHTML = groupAvatarInner(g, 40);
      $("tcTitle").textContent = g.name;
      $("tcSub").textContent = `${mc} ${mc === 1 ? "integrante" : "integrantes"} · Tocá para ver info`;
    }

    // Avoid wiping DOM on 4.5s background poll if nothing actually changed
    const sig = `${isDm ? "dm:" + fr.uid : "grp:" + g.id}|${myRole}|${isSelMode ? [...S.selectedMsgIds].join(",") : ""}|${pinned?.id || ""}|${S.songs.length}|${notes.map((n) => `${n.id}:${n.edited ? 1 : 0}:${STARRED_MSGS.has(n.id) ? 1 : 0}:${Object.values(n.reactions || {}).map((a) => a.length).join(",")}:${Object.keys(n.poll?.votes || {}).length}`).join(";")}`;
    if (preserveScroll && !forceRedraw && sig === _lastChatSig) return;
    _lastChatSig = sig;

    const wrap = $("tcMessagesWrap");
    const wasAtBottom = wrap.scrollHeight - wrap.scrollTop - wrap.clientHeight < 100;

    if (!notes.length) {
      wrap.innerHTML = `<div class="os-empty" style="margin:auto;">${mascotSvg("chat")}<strong>Aún no hay mensajes</strong><p>${isDm ? "Mandale un mensaje o compartile una canción con ＋" : (isGuest ? "Sos invitado (solo lectura). Acá verás los mensajes y canciones que comparta el equipo." : "Deslizá un mensaje a la derecha para responder o mantenelo apretado para reaccionar.")}</p></div>`;
      $("tcScrollDownBtn")?.classList.add("hidden");
      return;
    }

    let lastDateLbl = "";
    let prevSenderKey = "";
    const htmlParts = [];
    notes.forEach((n, idx) => {
      const dateLbl = formatDateGroup(n.createdAt);
      const isNewDay = dateLbl !== lastDateLbl;
      if (isNewDay) {
        lastDateLbl = dateLbl;
        prevSenderKey = "";
        htmlParts.push(`<div class="os-date-pill">${esc(dateLbl)}</div>`);
      }
      const isMe = (n.authorUid && n.authorUid === myUid) || (n.author === myU);
      const senderKey = isMe ? "__me__" : (n.authorUid || n.author || "other");
      const isGrouped = !isNewDay && senderKey === prevSenderKey;
      prevSenderKey = senderKey;

      let contentHtml = `<div style="font-size:14.5px;line-height:1.4;white-space:pre-wrap;word-break:break-word;">${esc(n.text || "")}</div>`;

      if (n.type === "song" && n.song) {
        const s = n.song;
        const localMatch = findLocalSongMatch(s);
        contentHtml = `<div class="os-song-card" style="background:color-mix(in srgb,var(--bg) 82%,transparent);padding:10px 11px;margin-top:2px;flex-direction:column;align-items:stretch;gap:8px;border-radius:12px;" data-csong="${idx}">
          <div class="os-between" style="gap:8px;">
            <div style="min-width:0;flex:1;">
              <div class="os-row" style="gap:6px;"><span style="color:var(--accent);display:inline-flex;">${ico("music")}</span><strong style="font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(s.title || "Canción")}</strong></div>
              <div class="os-muted" style="font-size:12px;">${esc(s.artist || "Adoración")} · ${Number(s.bpm) || 80} BPM</div>
            </div>
            <span class="os-key-chip" style="flex-shrink:0;">${esc(formatChordDisplay(s.key || "G"))}</span>
          </div>
          <div class="os-between" style="gap:6px;padding-top:6px;border-top:1px solid var(--border);">
            ${localMatch
              ? `<span style="font-size:11.5px;font-weight:700;color:var(--ok);">En tu repertorio</span>
                 <button type="button" class="os-btn os-btn-primary os-btn-sm" data-copen="${idx}">Abrir ›</button>`
              : (canImport
                ? `<span style="font-size:11.5px;font-weight:700;color:var(--amber);">Nueva para vos</span>
                   <div class="os-row" style="gap:5px;">
                     <button type="button" class="os-btn os-btn-sm" data-copen="${idx}">Ver</button>
                     <button type="button" class="os-btn os-btn-primary os-btn-sm" data-cimp="${idx}">${ico("download")} Importar</button>
                   </div>`
                : `<span style="font-size:11.5px;font-weight:700;color:var(--muted);">Solo lectura</span>
                   <button type="button" class="os-btn os-btn-sm" data-copen="${idx}">Ver ›</button>`)}
          </div>
        </div>`;
      } else if (n.type === "event" && n.event) {
        const ev = n.event;
        contentHtml = `<div class="os-song-card" style="background:color-mix(in srgb,var(--bg) 82%,transparent);padding:10px 11px;margin-top:2px;flex-direction:column;align-items:stretch;gap:6px;border-radius:12px;">
          <div class="os-between">
            <div class="os-row" style="gap:6px;"><span style="color:var(--accent);display:inline-flex;">${ico("calendar")}</span><strong style="font-size:14px;">${esc(ev.name || "Evento")}</strong></div>
            <span class="os-muted" style="font-size:11.5px;">${esc(ev.date || "")}</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:3px;font-size:12.5px;color:var(--fg-soft);">
            ${(ev.songs || []).map((t, i) => `<div>${i + 1}. ${esc(t.title)} <span class="os-muted">(${esc(t.key || "G")})</span></div>`).join("") || `<span class="os-muted">Sin canciones</span>`}
          </div>
          ${canImport ? `<button type="button" class="os-btn os-btn-primary os-btn-sm" data-cimev="${idx}" style="margin-top:2px;">${ico("download")} Guardar setlist</button>` : `<span class="os-muted" style="font-size:11px;">Modo invitado · Solo lectura</span>`}
        </div>`;
      } else if (n.type === "poll" && n.poll) {
        const p = n.poll;
        const votes = p.votes && typeof p.votes === "object" ? p.votes : {};
        const totalV = Object.keys(votes).length;
        const myVote = votes[myU];
        contentHtml = `<div style="margin-top:2px;display:flex;flex-direction:column;gap:6px;">
          <div class="os-row" style="gap:6px;"><span style="color:var(--accent);display:inline-flex;">${ico("poll")}</span><strong style="font-size:13.5px;">${esc(p.q)}</strong></div>
          ${(p.opts || []).map((o, oi) => {
            const cnt = Object.values(votes).filter((v) => Number(v) === oi).length;
            const pct = totalV ? Math.round((cnt / totalV) * 100) : 0;
            return `<button type="button" class="os-poll-opt ${myVote === oi ? "voted" : ""}" data-pmsg="${esc(n.id)}" data-popt="${oi}" ${isGuest ? "disabled" : ""}>
              <div class="os-poll-fill" style="width:${pct}%;"></div>
              <span>${esc(o)}</span>
              <span class="os-muted" style="font-size:11.5px;font-weight:800;">${totalV ? `${pct}% (${cnt})` : ""}</span>
            </button>`;
          }).join("")}
          <span class="os-muted" style="font-size:11px;">${totalV} ${totalV === 1 ? "voto" : "votos"}</span>
        </div>`;
      }

      const quoteHtml = n.replyTo ? `<div class="os-msg-quote"><strong style="color:${waSenderColor(n.replyTo.author)};font-size:11px;">${esc(n.replyTo.author)}</strong><span>${esc(n.replyTo.text)}</span></div>` : "";
      const tm = new Date(n.createdAt || Date.now()).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
      const activeReacts = REACTION_DEFS.map((rd) => {
        const users = Array.isArray(n.reactions?.[rd.id]) ? n.reactions[rd.id] : [];
        if (!users.length) return "";
        const mine = users.includes(myU);
        return `<button type="button" class="os-react-pill ${mine ? "mine" : ""}" data-rmsg="${esc(n.id)}" data-rkey="${rd.id}" ${isGuest ? "disabled" : ""}><span class="wa-react-emoji">${rd.emoji}</span><span>${users.length}</span></button>`;
      }).filter(Boolean).join("");
      const hasReacts = !!activeReacts;
      const authorCol = waSenderColor(n.authorName || n.author);
      const isMsgSel = isSelMode && S.selectedMsgIds.has(n.id);
      const isStarred = STARRED_MSGS.has(n.id);
      const senderInfo = (!isMe && !isDm && n.authorUid && g?.memberInfo?.[n.authorUid]) || {
        displayName: n.authorName || n.author || "Músico",
        username: n.author || "musico",
      };
      const senderAvHtml = !isMe && !isDm
        ? (!isGrouped
          ? `<button type="button" class="wa-sender-av" data-avuid="${esc(n.authorUid || "")}" data-avname="${esc(senderInfo.displayName || n.authorName || n.author || "Músico")}" style="border:none;padding:0;background:${authorCol};">${senderInfo.photoData || senderInfo.photoURL ? `<img src="${esc(senderInfo.photoData || senderInfo.photoURL)}" alt="">` : esc(initials(senderInfo.displayName || n.authorName || n.author))}</button>`
          : `<span class="wa-sender-spacer"></span>`)
        : "";
      const senderHeadHtml = !isMe && !isDm && !isGrouped
        ? `<div class="wa-sender-head"><strong style="font-size:12.5px;color:${authorCol};line-height:1.15;">${esc(n.authorName || "@" + n.author)}</strong>${n.author ? `<span class="wa-sender-handle">@${esc(n.author)}</span>` : ""}</div>`
        : "";

      htmlParts.push(`
        <div class="wa-msg-row ${isMe ? "mine" : ""} ${isGrouped ? "grouped" : ""} ${hasReacts ? "has-reacts" : ""} ${isSelMode ? "selectable" : ""} ${isMsgSel ? "selected" : ""}" data-wrow="${idx}" data-mid="${esc(n.id)}">
          ${canWrite && !isSelMode ? `<span class="wa-swipe-ico">${ico("reply", "width:15px;height:15px;")}</span>` : ""}
          ${senderAvHtml}
          <div class="os-msg ${isMe ? "me" : ""} ${!isGrouped ? "has-tail" : ""}" data-midx="${idx}">
            ${senderHeadHtml}
            ${quoteHtml}
            ${contentHtml}
            <div class="os-msg-meta">
              ${isStarred ? `<span class="wa-meta-star">★</span>` : ""}
              ${n.edited ? `<span class="wa-meta-edited">Editado</span>` : ""}
              <span>${tm}</span>
              ${isMe ? msgCheckHtml(n, !isDm) : ""}
            </div>
            ${hasReacts ? `<div class="wa-react-float">${activeReacts}</div>` : ""}
          </div>
        </div>
      `);
    });

    wrap.innerHTML = htmlParts.join("");

    // Bind interactive actions inside chat bubbles
    wrap.querySelectorAll("[data-copen]").forEach((el) => el.onclick = (e) => {
      e.stopPropagation();
      let s = notes[Number(el.dataset.copen)]?.song;
      if (!s) return;
      if (!String(s.body || "").trim() && g && Array.isArray(g.songs)) {
        const full = g.songs.find((gs) => normSongKey(gs.title) === normSongKey(s.title));
        if (full && full.body) s = { ...full, ...s, body: full.body };
      }
      openSongViewer(findLocalSongMatch(s) || s);
    });
    wrap.querySelectorAll("[data-cimp]").forEach((el) => el.onclick = (e) => {
      e.stopPropagation();
      if (!canImport) return toast("Los invitados solo tienen permiso de lectura", true);
      const s = notes[Number(el.dataset.cimp)]?.song;
      if (!s) return toast("Esta canción no tiene datos para importar", true);
      try {
        const saved = importSharedSong(s, "", g);
        haptic();
        toast(`✓ "${saved?.title || s.title}" importada a tu repertorio`);
        renderTeamChat(true, true);
      } catch (err) {
        toast("Error al importar: " + (err.message || "intentá de nuevo"), true);
      }
    });
    wrap.querySelectorAll("[data-csong]").forEach((el) => el.onclick = (e) => {
      if (e.target.closest("button")) return;
      let s = notes[Number(el.dataset.csong)]?.song;
      if (!s) return;
      if (!String(s.body || "").trim() && g && Array.isArray(g.songs)) {
        const full = g.songs.find((gs) => normSongKey(gs.title) === normSongKey(s.title));
        if (full && full.body) s = { ...full, ...s, body: full.body };
      }
      openSongViewer(findLocalSongMatch(s) || s);
    });
    wrap.querySelectorAll("[data-cimev]").forEach((el) => el.onclick = (e) => {
      e.stopPropagation();
      if (!canImport) return toast("Los invitados solo tienen permiso de lectura", true);
      const evData = notes[Number(el.dataset.cimev)]?.event;
      if (!evData) return;
      const songIds = [];
      (evData.songs || []).forEach((s) => {
        const local = findLocalSongMatch(s) || importSharedSong(s, "", g);
        if (local) songIds.push(local.id);
      });
      S.events.unshift({ id: "ev_" + Date.now(), name: evData.name || "Setlist compartido", date: evData.date || new Date().toISOString().slice(0, 10), time: evData.time || "19:00", songIds });
      persistEvents();
      renderEvents(); renderHome();
      toast(`✓ Setlist "${evData.name}" guardado en Eventos`);
    });
    wrap.querySelectorAll("[data-rmsg]").forEach((el) => el.onclick = async (e) => {
      e.stopPropagation();
      if (isGuest) return;
      haptic();
      try {
        if (isDm) {
          await CL.toggleDirectReaction(fr.uid, el.dataset.rmsg, el.dataset.rkey);
          S.dmMessages = await CL.listDirectMessages(fr.uid);
          renderTeamChat(true, true);
        } else {
          await CL.toggleGroupReaction(S.activeGroupId, el.dataset.rmsg, el.dataset.rkey);
          await refreshSocialAndChats();
        }
      } catch (err) { toast(err.message, true); }
    });
    wrap.querySelectorAll("[data-pmsg]").forEach((el) => el.onclick = async (e) => {
      e.stopPropagation();
      if (isDm || isGuest) return;
      haptic();
      try {
        await CL.voteGroupPoll(S.activeGroupId, el.dataset.pmsg, Number(el.dataset.popt));
        await refreshSocialAndChats();
      } catch (err) { toast(err.message, true); }
    });

    // Tap member avatar inside group chat -> open Member Profile screen
    wrap.querySelectorAll(".wa-sender-av[data-avuid]").forEach((av) => av.onclick = (e) => {
      e.stopPropagation();
      if (isSelMode || isDm || !g) return;
      haptic();
      openMemberProfileScreen(g.id, av.dataset.avuid || av.dataset.avname);
    });

    // TACTILE GESTURES PER MESSAGE (or Tap-to-Select when Message Selection is active)
    wrap.querySelectorAll(".wa-msg-row[data-wrow]").forEach((row) => {
      const idx = Number(row.dataset.wrow);
      const msg = notes[idx];
      const bubble = row.querySelector(".os-msg");
      const swipeIco = row.querySelector(".wa-swipe-ico");
      if (!bubble || !msg) return;

      if (isSelMode) {
        row.onclick = (e) => {
          e.stopPropagation();
          $("tcSelPopMenu")?.classList.add("hidden");
          haptic();
          if (S.selectedMsgIds.has(msg.id)) S.selectedMsgIds.delete(msg.id);
          else S.selectedMsgIds.add(msg.id);
          if (S.selectedMsgIds.size === 0) S.msgMultiSelect = false;
          renderTeamChat(true, true);
          if (S.selectedMsgIds.size === 1 && !isGuest) {
            const onlyId = [...S.selectedMsgIds][0];
            const onlyMsg = notes.find((x) => x.id === onlyId);
            const onlyRow = $("tcMessagesWrap")?.querySelector(".wa-msg-row.selected");
            if (onlyMsg && onlyRow) positionFloatingReactionBar(onlyMsg, onlyRow, isGuest);
          } else {
            $("waReactFloatBar")?.classList.add("hidden");
          }
        };
        return;
      }

      // Desktop right-click anywhere on message row enters WhatsApp contextual selection cleanly
      row.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openWaMessageActions(msg, { isDm, fr, isGuest, canWrite }, row);
      });

      let sx = 0, sy = 0, swiping = false, lockedScroll = false, armed = false, dx = 0;
      let lpTimer = 0, lpFired = false, lastTapTs = 0;

      const clearLp = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = 0; } bubble.classList.remove("pressing"); };

      bubble.addEventListener("pointerdown", (e) => {
        if (e.target.closest("button, a, input")) return;
        sx = e.clientX; sy = e.clientY; dx = 0; swiping = false; lockedScroll = false; armed = false; lpFired = false;
        lpTimer = setTimeout(() => {
          lpFired = true;
          bubble.classList.remove("pressing");
          openWaMessageActions(msg, { isDm, fr, isGuest, canWrite });
        }, 420);
        bubble.classList.add("pressing");
      });

      bubble.addEventListener("pointermove", (e) => {
        if (!sx && !sy) return;
        const mx = e.clientX - sx;
        const my = e.clientY - sy;
        if (Math.abs(mx) > 8 || Math.abs(my) > 8) clearLp();
        if (!canWrite || lockedScroll || lpFired) return;
        if (!swiping) {
          if (Math.abs(my) > 12 && Math.abs(my) > Math.abs(mx)) { lockedScroll = true; return; }
          if (mx > 12 && Math.abs(mx) > Math.abs(my) * 1.2) {
            swiping = true;
            bubble.classList.add("swiping");
            try { bubble.setPointerCapture(e.pointerId); } catch (_) {}
          }
        }
        if (swiping) {
          // Smooth rubber-band drag resistance (feels elastic like native WhatsApp)
          const raw = Math.max(0, mx);
          dx = raw <= 48 ? raw * 0.85 : 40.8 + (1 - Math.exp(-(raw - 48) / 48)) * 34;
          bubble.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
          if (swipeIco) {
            const p = Math.min(1, dx / 44);
            const nowArmed = dx >= 42;
            const sc = nowArmed ? 1.14 : (0.5 + p * 0.52);
            const rot = nowArmed ? 0 : (-24 * (1 - p));
            swipeIco.style.opacity = String(p.toFixed(2));
            swipeIco.style.transform = `translate3d(${(dx * 0.22).toFixed(1)}px, -50%, 0) scale(${sc.toFixed(2)}) rotate(${rot.toFixed(1)}deg)`;
            if (nowArmed && !armed) haptic();
            armed = nowArmed;
            swipeIco.classList.toggle("armed", armed);
          }
        }
      });

      const finishTouch = () => {
        clearLp();
        if (swiping) {
          bubble.classList.remove("swiping");
          bubble.style.transform = "";
          if (swipeIco) {
            swipeIco.style.opacity = "0";
            swipeIco.style.transform = "translate3d(0, -50%, 0) scale(0.45)";
            swipeIco.classList.remove("armed");
          }
          if (armed && canWrite) {
            bubble.classList.add("wa-reply-flash");
            setTimeout(() => bubble.classList.remove("wa-reply-flash"), 420);
            setReplyDraft(msg);
          }
          swiping = false; armed = false; sx = 0; sy = 0;
          return;
        }
        if (!lpFired && !lockedScroll && Math.abs(dx) < 6 && sx > 0) {
          const now = Date.now();
          if (now - lastTapTs < 300 && !isGuest) {
            lastTapTs = 0;
            haptic();
            const burst = document.createElement("span");
            burst.className = "wa-heart-burst";
            burst.innerHTML = `<span style="font-size:32px;line-height:1;">❤️</span>`;
            bubble.appendChild(burst);
            setTimeout(() => burst.remove(), 580);
            if (isDm) {
              CL.toggleDirectReaction(fr.uid, msg.id, "heart").then(async () => {
                S.dmMessages = await CL.listDirectMessages(fr.uid);
                renderTeamChat(true, true);
              }).catch(() => {});
            } else {
              CL.toggleGroupReaction(S.activeGroupId, msg.id, "heart").then(() => refreshSocialAndChats()).catch(() => {});
            }
          } else {
            lastTapTs = now;
          }
        }
        sx = 0; sy = 0;
      };
      bubble.addEventListener("pointerup", finishTouch);
      bubble.addEventListener("pointercancel", finishTouch);
    });

    if (!preserveScroll || wasAtBottom) wrap.scrollTop = wrap.scrollHeight;

    // Mark unread messages from other users as read when viewing this chat
    const unreadIds = notes
      .filter((n) => {
        if (!n || !n.id || String(n.id).startsWith("opt_") || _markedReadIds.has(n.id)) return false;
        const fromMe = (n.authorUid && n.authorUid === myUid) || (n.author && n.author === myU);
        if (fromMe) return false;
        const rb = Array.isArray(n.readBy) ? n.readBy : [];
        return !rb.includes(myUid);
      })
      .map((n) => n.id);
    if (unreadIds.length) {
      unreadIds.forEach((id) => _markedReadIds.add(id));
      if (isDm && fr?.uid && typeof CL.markDirectMessagesRead === "function") {
        CL.markDirectMessagesRead(fr.uid, unreadIds).catch(() => {});
      } else if (!isDm && S.activeGroupId && typeof CL.markGroupNotesRead === "function") {
        CL.markGroupNotesRead(S.activeGroupId, unreadIds).catch(() => {});
      }
    }
  }

  $("tcBtnBack").addEventListener("click", () => {
    S.msgMultiSelect = false;
    S.selectedMsgIds.clear();
    stopChatPolling();
    clearReplyDraft();
    closeWaActionOverlay();
    closeElAnim($("ovTeamChat"));
    renderChatsUi();
  });
  $("tcBatchCancel")?.addEventListener("click", () => {
    haptic();
    exitMsgSelectionMode();
  });

  // ==================== WHATSAPP CONTEXTUAL TOP SELECTION BAR HANDLERS ====================
  $("tcSelBack")?.addEventListener("click", () => { haptic(); exitMsgSelectionMode(); });
  $("tcSelReply")?.addEventListener("click", () => {
    const notes = getActiveChatNotes();
    const sel = notes.filter((n) => S.selectedMsgIds.has(n.id));
    if (sel.length !== 1) return;
    const target = sel[0];
    exitMsgSelectionMode();
    setReplyDraft(target);
  });
  $("tcSelStar")?.addEventListener("click", () => {
    const ids = [...S.selectedMsgIds];
    if (!ids.length) return;
    haptic();
    const allStarred = ids.every((id) => STARRED_MSGS.has(id));
    ids.forEach((id) => {
      if (allStarred) STARRED_MSGS.delete(id);
      else STARRED_MSGS.add(id);
    });
    saveStarredSet(STARRED_MSGS);
    toast(allStarred ? "Destacado quitado" : `★ ${ids.length === 1 ? "Mensaje destacado" : ids.length + " mensajes destacados"}`);
    exitMsgSelectionMode();
  });
  $("tcSelDelete")?.addEventListener("click", () => {
    $("tcSelPopMenu")?.classList.add("hidden");
    $("tcBatchDelete")?.click();
  });
  $("tcSelForward")?.addEventListener("click", () => {
    const notes = getActiveChatNotes();
    const sel = notes.filter((n) => S.selectedMsgIds.has(n.id));
    if (!sel.length) return;
    exitMsgSelectionMode();
    openForwardMessagesModal(sel);
  });
  $("tcSelMore")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const menu = $("tcSelPopMenu");
    if (!menu) return;
    if (!menu.classList.contains("hidden")) {
      menu.classList.add("hidden");
      return;
    }
    const isDm = S.activeChatMode === "dm";
    const g = !isDm ? S.groups.find((x) => x.id === S.activeGroupId) : null;
    const notes = getActiveChatNotes();
    const sel = notes.filter((n) => S.selectedMsgIds.has(n.id));
    if (!sel.length) return;

    const single = sel.length === 1 ? sel[0] : null;
    const isMine = single ? isMsgFromMe(single) : false;
    const isPinned = !!(single && !isDm && g?.pinnedNote?.id === single.id);
    const items = [];

    if (single && isMine) {
      // MY OWN MESSAGE MENU (Info. / Editar / Copiar / Fijar)
      items.push({ id: "info", label: "Info." });
      if (single.type === "text") items.push({ id: "edit", label: "Editar" });
      items.push({ id: "copy", label: "Copiar" });
      if (!isDm) items.push({ id: "pin", label: isPinned ? "Desfijar" : "Fijar" });
    } else if (single && !isMine) {
      // OTHER PERSON'S MESSAGE MENU (Copiar / Responder en privado / Fijar / Ver perfil)
      items.push({ id: "copy", label: "Copiar" });
      if (!isDm) items.push({ id: "replyPriv", label: "Responder en privado" });
      if (!isDm) items.push({ id: "pin", label: isPinned ? "Desfijar" : "Fijar" });
      if (!isDm) {
        const nm = single.authorName || single.author || "miembro";
        items.push({ id: "profile", label: `Ver perfil de ${nm}` });
      }
    } else {
      items.push({ id: "copyAll", label: `Copiar (${sel.length})` });
      items.push({ id: "selAll", label: "Seleccionar todos" });
    }

    menu.innerHTML = items.map((it) => `<button type="button" data-smact="${it.id}">${esc(it.label)}</button>`).join("");
    menu.classList.remove("hidden");
    $("waReactFloatBar")?.classList.add("hidden");

    menu.querySelectorAll("[data-smact]").forEach((btn) => btn.onclick = async (ev) => {
      ev.stopPropagation();
      const act = btn.dataset.smact;
      menu.classList.add("hidden");
      if (act === "info" && single) {
        exitMsgSelectionMode();
        openMessageInfoScreen(single);
      } else if (act === "edit" && single) {
        exitMsgSelectionMode();
        openEditMessageModal(single);
      } else if (act === "copy" && single) {
        const txt = single.type === "song" ? (single.song?.body || single.song?.title || "") : msgPreviewText(single);
        try { await navigator.clipboard.writeText(txt); } catch (_) {}
        toast("✓ Mensaje copiado");
        exitMsgSelectionMode();
      } else if (act === "copyAll") {
        $("tcBatchCopy")?.click();
      } else if (act === "selAll") {
        $("tcBatchSelectAll")?.click();
      } else if (act === "pin" && single && g) {
        const nextPin = isPinned ? null : {
          id: single.id,
          authorName: single.authorName || single.author || "Mensaje",
          author: single.author || "",
          text: msgPreviewText(single).slice(0, 120),
          pinnedAt: Date.now(),
        };
        g.pinnedNote = nextPin;
        exitMsgSelectionMode();
        await CL.pinGroupMessage?.(g.id, nextPin).catch(() => {});
        toast(nextPin ? "📌 Mensaje fijado en el grupo" : "Mensaje desfijado");
        renderTeamChat(true, true);
      } else if (act === "replyPriv" && single) {
        exitMsgSelectionMode();
        await replyPrivatelyToMsg(single);
      } else if (act === "profile" && single && g) {
        exitMsgSelectionMode();
        openMemberProfileScreen(g.id, single.authorUid || single.authorName || single.author);
      }
    });
  });

  $("tcPinnedBody")?.addEventListener("click", () => {
    const g = S.groups.find((x) => x.id === S.activeGroupId);
    const pid = g?.pinnedNote?.id;
    if (!pid) return;
    const row = $("tcMessagesWrap")?.querySelector(`.wa-msg-row[data-mid="${CSS.escape(pid)}"]`);
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      row.classList.add("selected");
      setTimeout(() => { if (!S.msgMultiSelect) row.classList.remove("selected"); }, 1100);
    }
  });
  $("tcPinnedClose")?.addEventListener("click", async (e) => {
    e.stopPropagation();
    const g = S.groups.find((x) => x.id === S.activeGroupId);
    if (!g) return;
    g.pinnedNote = null;
    renderTeamChat(true, true);
    await CL.pinGroupMessage?.(g.id, null).catch(() => {});
    toast("Mensaje desfijado");
  });
  $("tcMessagesWrap")?.addEventListener("click", () => {
    $("tcSelPopMenu")?.classList.add("hidden");
  });
  $("tcBatchSelectAll")?.addEventListener("click", () => {
    haptic();
    const isDm = S.activeChatMode === "dm";
    const grp = isDm ? null : S.groups.find((x) => x.id === S.activeGroupId);
    const list = isDm ? (S.dmMessages || []) : (grp?.notes || []);
    if (list.length && S.selectedMsgIds.size >= list.length) {
      S.selectedMsgIds.clear();
    } else {
      list.forEach((m) => S.selectedMsgIds.add(m.id));
    }
    renderTeamChat(true, true);
  });
  $("tcBatchCopy")?.addEventListener("click", async () => {
    if (!S.selectedMsgIds.size) return;
    const isDm = S.activeChatMode === "dm";
    const grp = isDm ? null : S.groups.find((x) => x.id === S.activeGroupId);
    const list = isDm ? (S.dmMessages || []) : (grp?.notes || []);
    const picked = list
      .filter((m) => S.selectedMsgIds.has(m.id))
      .map((raw) => {
        const m = normalizeChatMessage(raw);
        if (m.type === "song") return `🎵 ${m.song?.title || m.text || "Canción"}`;
        if (m.type === "event") return `📅 ${m.event?.name || m.text || "Evento"}`;
        if (m.type === "poll") return `📊 ${m.poll?.q || m.poll?.question || m.text || "Encuesta"}`;
        return m.text || "";
      })
      .filter(Boolean);
    if (!picked.length) { toast("No hay texto para copiar", true); return; }
    try { await navigator.clipboard.writeText(picked.join("\n")); } catch (_) {}
    haptic();
    toast(`✓ ${picked.length} mensaje${picked.length > 1 ? "s" : ""} copiado${picked.length > 1 ? "s" : ""}`);
    S.msgMultiSelect = false;
    S.selectedMsgIds.clear();
    renderTeamChat(true, true);
  });
  $("tcBatchDelete")?.addEventListener("click", () => {
    if (!S.selectedMsgIds.size) return;
    const isDm = S.activeChatMode === "dm";
    const fr = isDm ? S.activeDmFriend : null;
    const grp = isDm ? null : S.groups.find((x) => x.id === S.activeGroupId);
    const list = isDm ? (S.dmMessages || []) : (grp?.notes || []);
    const myUid = CL?.getUser?.()?.uid || "local_me";
    const myU = CL?.getUser?.()?.username || "";
    const isAdmin = !isDm && grp && getMyGroupRole(grp) === "admin";
    const deletableIds = list
      .filter((m) => S.selectedMsgIds.has(m.id) && (
        (m.authorUid && m.authorUid === myUid) ||
        (myU && m.author === myU) ||
        m.fromUid === myUid ||
        (!isDm && isAdmin)
      ))
      .map((m) => m.id);
    if (!deletableIds.length) {
      toast("Solo podés eliminar tus propios mensajes", true);
      return;
    }
    const n = deletableIds.length;
    confirmSheet(
      "Eliminar mensajes",
      `¿Eliminar ${n} mensaje${n > 1 ? "s" : ""}? Esta acción no se puede deshacer.`,
      "Eliminar",
      true,
      async () => {
        haptic();
        const delSet = new Set(deletableIds);
        if (isDm) {
          S.dmMessages = (S.dmMessages || []).filter((m) => !delSet.has(m.id));
          if (fr) {
            const lastLeft = S.dmMessages[S.dmMessages.length - 1] || null;
            if (lastLeft) S.dmLastMap[fr.uid] = lastLeft;
            else delete S.dmLastMap[fr.uid];
          }
        } else if (grp) {
          grp.notes = (grp.notes || []).filter((m) => !delSet.has(m.id));
        }
        S.msgMultiSelect = false;
        S.selectedMsgIds.clear();
        renderTeamChat(true, true);
        renderChatsUi();
        let okCount = 0;
        for (const id of deletableIds) {
          try {
            if (isDm && fr) await CL.deleteDirectMessage(fr.uid, id);
            else if (!isDm && S.activeGroupId) await CL.deleteGroupMessage(S.activeGroupId, id);
            okCount++;
          } catch (_) {}
        }
        toast(okCount === n ? `✓ ${n} mensaje${n > 1 ? "s" : ""} eliminado${n > 1 ? "s" : ""}` : `Se eliminaron ${okCount} de ${n} mensajes`, okCount < n);
      }
    );
  });
  $("tcHeadProfile")?.addEventListener("click", () => {
    if (S.activeChatMode === "group" && S.activeGroupId) { haptic(); openGroupInfoModal(S.activeGroupId); }
  });
  $("tcMessagesWrap")?.addEventListener("scroll", () => {
    const w = $("tcMessagesWrap");
    if (!w) return;
    const dist = w.scrollHeight - w.scrollTop - w.clientHeight;
    $("tcScrollDownBtn")?.classList.toggle("hidden", dist < 160);
  }, { passive: true });
  $("tcScrollDownBtn")?.addEventListener("click", () => {
    const w = $("tcMessagesWrap");
    if (!w) return;
    haptic();
    w.scrollTo({ top: w.scrollHeight, behavior: "smooth" });
  });
  $("tcMsgInput")?.addEventListener("input", () => {
    $("tcBtnSend")?.classList.toggle("has-text", !!($("tcMsgInput").value || "").trim());
  });

  // Left-edge swipe right on #ovTeamChat to smoothly close chat back to list
  (() => {
    const ov = $("ovTeamChat");
    if (!ov) return;
    let ex = 0, ey = 0, edgeActive = false, lastDx = 0;
    ov.addEventListener("pointerdown", (e) => {
      if (e.clientX <= 24 && $("waActionOverlay")?.classList.contains("hidden")) {
        ex = e.clientX; ey = e.clientY; edgeActive = true; lastDx = 0;
        ov.style.transition = "none";
      } else edgeActive = false;
    });
    ov.addEventListener("pointermove", (e) => {
      if (!edgeActive) return;
      const dx = e.clientX - ex, dy = e.clientY - ey;
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 14 && lastDx < 10) {
        edgeActive = false; ov.style.transition = ""; ov.style.transform = ""; return;
      }
      if (dx > 0) {
        lastDx = dx;
        ov.style.transform = `translateX(${dx.toFixed(1)}px)`;
      }
    });
    const endEdge = () => {
      if (!edgeActive) return;
      edgeActive = false;
      ov.style.transition = "transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)";
      if (lastDx > 88) {
        haptic();
        ov.style.transform = "translateX(100%)";
        setTimeout(() => {
          ov.style.transition = ""; ov.style.transform = "";
          stopChatPolling(); clearReplyDraft(); closeWaActionOverlay();
          ov.classList.add("hidden");
        }, 210);
      } else {
        ov.style.transform = "";
        setTimeout(() => { ov.style.transition = ""; }, 220);
      }
    };
    ov.addEventListener("pointerup", endEdge);
    ov.addEventListener("pointercancel", endEdge);
  })();

  async function sendActiveChatPayload(payload) {
    const full = { ...payload, replyTo: S.replyDraft || null };
    clearReplyDraft();
    const u = CL?.getUser?.() || {};
    const optId = "opt_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    const optMsg = {
      ...full,
      id: optId,
      authorUid: u.uid || "local_me",
      author: u.username || "musico",
      authorName: u.displayName || u.username || "Vos",
      authorPhoto: u.photoData || u.photoURL || "",
      reactions: {},
      createdAt: Date.now(),
    };

    if (S.activeChatMode === "dm" && S.activeDmFriend) {
      const fr = S.activeDmFriend;
      // Optimistic render (0ms lag, chronological order!)
      S.dmMessages = [...(S.dmMessages || []), optMsg];
      S.dmLastMap = S.dmLastMap || {};
      S.dmLastMap[fr.uid] = optMsg;
      renderTeamChat(false, true);
      renderChatsUi();
      try {
        const saved = await CL.sendDirectMessage(fr, full);
        if (saved && saved.id) {
          const hit = (S.dmMessages || []).find((m) => m.id === optId);
          if (hit) hit.id = saved.id;
          S.dmLastMap[fr.uid] = hit || saved;
          renderTeamChat(true, true);
          renderChatsUi();
        }
        if (full.type === "song" && full.song) {
          CL.shareSongWithFriend(fr, full.song, "").catch(() => {});
        }
      } catch (e) {
        S.dmMessages = (S.dmMessages || []).filter((m) => m.id !== optId);
        renderTeamChat(true, true);
        renderChatsUi();
        toast("No se pudo enviar: " + (e.message || "error"), true);
      }
    } else if (S.activeGroupId) {
      const gid = S.activeGroupId;
      const g = S.groups.find((x) => x.id === gid);
      // Optimistic render (0ms lag!)
      if (g) {
        g.notes = [optMsg, ...(Array.isArray(g.notes) ? g.notes : [])];
        renderTeamChat(false, true);
        renderChatsUi();
      }
      try {
        const saved = await CL.postGroupNote(gid, full);
        if (g && saved && saved.id) {
          const hit = (g.notes || []).find((m) => m.id === optId);
          if (hit) hit.id = saved.id;
          renderTeamChat(true, true);
          renderChatsUi();
        }
        if (full.type === "song" && full.song) {
          CL.addSongToGroup(gid, full.song, "").catch(() => {});
        }
      } catch (e) {
        if (g) {
          g.notes = (g.notes || []).filter((m) => m.id !== optId);
          renderTeamChat(true, true);
          renderChatsUi();
        }
        toast("No se pudo enviar: " + (e.message || "error"), true);
      }
    }
  }

  async function sendChatText() {
    if (!$("tcMsgInput").value.trim()) return;
    const txt = $("tcMsgInput").value.trim();
    $("tcMsgInput").value = "";
    $("tcBtnSend")?.classList.remove("has-text");
    await sendActiveChatPayload({ type: "text", text: txt });
  }
  $("tcBtnSend").addEventListener("click", sendChatText);
  $("tcMsgInput").addEventListener("keydown", (e) => { if (e.key === "Enter") sendChatText(); });

  $("tcBtnAttach").addEventListener("click", (e) => {
    e.stopPropagation();
    const items = [
      { ico: ico("music"), label: "Canción", onClick: openChatSongPicker },
      { ico: ico("calendar"), label: "Evento / Setlist", onClick: openChatEventPicker },
    ];
    if (S.activeChatMode === "group") {
      items.push({ ico: ico("poll"), label: "Encuesta", onClick: openChatPollCreator });
    }
    items.push({ ico: ico("pin"), label: "Aviso destacado", onClick: () => { $("tcMsgInput").value = "AVISO: "; $("tcMsgInput").focus(); } });
    showPopMenu(e.currentTarget, items);
  });

  function openChatSongPicker() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="csCl">✕</button><strong>Enviar canción al chat</strong><span></span></div>
      <input type="search" class="os-input" id="csQ" placeholder="Buscar canción...">
      <div id="csList" style="display:flex;flex-direction:column;gap:7px;max-height:48dvh;overflow-y:auto;"></div>
    `, (box) => {
      box.querySelector("#csCl").onclick = closeModal;
      const draw = () => {
        const q = (box.querySelector("#csQ").value || "").trim().toLowerCase();
        const arr = S.songs.filter((s) => !q || `${s.title} ${s.artist}`.toLowerCase().includes(q)).slice(0, 40);
        const list = box.querySelector("#csList");
        list.innerHTML = arr.map((s) => `<div class="os-song-card" style="padding:10px 12px;" data-csid="${esc(s.id)}"><div><strong style="font-size:14px;">${esc(s.title)}</strong><div class="os-muted" style="font-size:12px;">${esc(s.artist || "")} · ${esc(s.key || "G")}</div></div><span style="color:var(--accent);font-weight:800;">Enviar</span></div>`).join("");
        list.querySelectorAll("[data-csid]").forEach((el) => el.onclick = async () => {
          const s = S.songs.find((x) => x.id === el.dataset.csid);
          if (!s) return;
          closeModal();
          await sendActiveChatPayload({ type: "song", text: s.title, song: serializeSharedSong(s) });
          toast(`"${s.title}" enviada al chat`);
        });
      };
      box.querySelector("#csQ").oninput = draw;
      draw();
    });
  }

  function openChatEventPicker() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="ceCl">✕</button><strong>Enviar Evento / Setlist</strong><span></span></div>
      <div class="os-group">
        ${S.events.map((ev) => `<button type="button" class="os-row-item" data-ceid="${esc(ev.id)}"><span class="os-row-left">${ico("calendar")}<span>${esc(ev.name)}</span></span><span class="os-muted">${(ev.songIds || []).length} temas ›</span></button>`).join("") || `<div class="os-row-item os-muted">Creá un evento primero en la pestaña Eventos</div>`}
      </div>
    `, (box) => {
      box.querySelector("#ceCl").onclick = closeModal;
      box.querySelectorAll("[data-ceid]").forEach((b) => b.onclick = async () => {
        const ev = S.events.find((x) => x.id === b.dataset.ceid);
        if (!ev) return;
        const evSongs = (ev.songIds || []).map((id) => S.songs.find((x) => x.id === id)).filter(Boolean).map(serializeSharedSong);
        closeModal();
        await sendActiveChatPayload({ type: "event", text: ev.name, event: { name: ev.name, date: ev.date, time: ev.time, songs: evSongs } });
        toast(`Setlist "${ev.name}" enviado al chat`);
      });
    });
  }

  function openChatPollCreator() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="plCl">✕</button><strong>Crear encuesta</strong><span></span></div>
      <input type="text" class="os-input" id="plQ" placeholder="Pregunta (ej: ¿En qué tono hacemos Way Maker?)">
      <input type="text" class="os-input" id="plO1" placeholder="Opción 1 (ej: En E original)">
      <input type="text" class="os-input" id="plO2" placeholder="Opción 2 (ej: En D para voces)">
      <input type="text" class="os-input" id="plO3" placeholder="Opción 3 (opcional)">
      <button type="button" class="os-btn os-btn-primary" id="plGo" style="width:100%;">Publicar encuesta</button>
    `, (box) => {
      box.querySelector("#plCl").onclick = closeModal;
      box.querySelector("#plGo").onclick = async () => {
        const q = box.querySelector("#plQ").value.trim();
        const opts = [box.querySelector("#plO1").value, box.querySelector("#plO2").value, box.querySelector("#plO3").value].map((x) => x.trim()).filter(Boolean);
        if (!q || opts.length < 2) return toast("Escribí pregunta y al menos 2 opciones", true);
        closeModal();
        await sendActiveChatPayload({ type: "poll", text: q, poll: { q, opts, votes: {} } });
        toast("Encuesta publicada");
      };
    });
  }

  let activeGroupInfoId = null;
  let activeGroupInfoTab = "members";
  let activeMemberProfileCtx = { gid: null, uid: null, tab: "personal" };

  function groupNotifLabelEs(pref) {
    if (pref === "mentions") return "Solo menciones";
    if (pref === "mute") return "Silenciado";
    return "Mensajes nuevos";
  }

  function openGroupInviteSheet(gid) {
    const g = S.groups.find((x) => x.id === gid);
    if (!g) return;
    openTeamInviteSub(g);
  }

  function openMemberRoleSheet(gid, uid) {
    const g = S.groups.find((x) => x.id === gid);
    if (!g) return;
    const info = g.memberInfo?.[uid] || { displayName: "Músico", username: "musico" };
    const curRole = CL.getGroupRole(g, uid);
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="mrCl">✕</button><strong>${esc(info.displayName || info.username)}</strong><span></span></div>
      <div class="os-muted" style="font-size:12.5px;text-align:center;">Elegí los permisos de ${esc(S.friends.some((f) => f.uid === uid) ? (info.displayName || "este integrante") : "@" + (info.username || "musico"))} en ${esc(g.name)}</div>
      <div class="os-group">
        <button type="button" class="os-row-item" data-setr="admin"><span><strong>Administrador</strong><span class="os-muted" style="display:block;font-size:11.5px;">Control total del equipo, miembros, eventos y configuración</span></span><span style="color:var(--accent);font-weight:800;">${curRole === "admin" ? "✓" : ""}</span></button>
        <button type="button" class="os-row-item" data-setr="editor"><span><strong>Editor</strong><span class="os-muted" style="display:block;font-size:11.5px;">Edita canciones, repertorio, temas y artistas del equipo</span></span><span style="color:#38bdf8;font-weight:800;">${curRole === "editor" ? "✓" : ""}</span></button>
        <button type="button" class="os-row-item" data-setr="scheduler"><span><strong>Programador</strong><span class="os-muted" style="display:block;font-size:11.5px;">Crea y organiza eventos, horarios y asignaciones</span></span><span style="color:#a78bfa;font-weight:800;">${curRole === "scheduler" ? "✓" : ""}</span></button>
        <button type="button" class="os-row-item" data-setr="member"><span><strong>Miembro</strong><span class="os-muted" style="display:block;font-size:11.5px;">Participa en chats, eventos e importa canciones del equipo</span></span><span style="color:var(--ok);font-weight:800;">${curRole === "member" ? "✓" : ""}</span></button>
        <button type="button" class="os-row-item" data-setr="guest"><span><strong>Invitado</strong><span class="os-muted" style="display:block;font-size:11.5px;">Solo lectura de lo compartido en el equipo</span></span><span style="color:var(--muted);font-weight:800;">${curRole === "guest" ? "✓" : ""}</span></button>
      </div>
      <button type="button" class="os-btn os-btn-danger" id="mrKick" style="width:100%;">Quitar del grupo</button>
    `, (mb) => {
      mb.querySelector("#mrCl").onclick = closeModal;
      mb.querySelectorAll("[data-setr]").forEach((rb) => rb.onclick = async () => {
        try {
          await CL.setGroupMemberRole(g.id, uid, rb.dataset.setr);
          await refreshSocialAndChats();
          closeModal();
          toast(`✓ Rol cambiado a ${roleLabelEs(rb.dataset.setr)}`);
          if (!$("ovMemberProfile").classList.contains("hidden")) renderMemberProfileScreen();
          if (!$("ovGroupInfo").classList.contains("hidden")) renderGroupInfoScreen();
        } catch (e) { toast(e.message, true); }
      });
      mb.querySelector("#mrKick").onclick = async () => {
        try {
          await CL.removeGroupMember(g.id, uid);
          await refreshSocialAndChats();
          closeModal();
          closeElAnim($("ovMemberProfile"));
          toast("Integrante quitado del grupo");
          if (!$("ovGroupInfo").classList.contains("hidden")) renderGroupInfoScreen();
        } catch (e) { toast(e.message, true); }
      };
    });
  }

  function renderMemberProfileScreen() {
    const { gid, uid, tab } = activeMemberProfileCtx;
    const g = S.groups.find((x) => x.id === gid);
    if (!g) return;
    const myUser = CL?.getUser?.() || null;
    const myUid = myUser?.uid || "local_me";
    const resolvedUid = g.memberInfo?.[uid] ? uid : (Object.keys(g.memberInfo || {}).find((k) => {
      const m = g.memberInfo[k];
      return m && (m.displayName === uid || m.username === uid);
    }) || uid);
    const isSelf = resolvedUid === myUid;
    const baseInfo = g.memberInfo?.[resolvedUid] || {};
    const friendMatch = S.friends.find((f) => f.uid === resolvedUid);
    const info = {
      uid: resolvedUid,
      displayName: isSelf ? (myUser?.displayName || baseInfo.displayName || "Vos") : (baseInfo.displayName || friendMatch?.displayName || resolvedUid || "Músico"),
      username: isSelf ? (myUser?.username || baseInfo.username || "musico") : (baseInfo.username || friendMatch?.username || ""),
      // Privacy: only display email on your own profile, never for other users
      email: isSelf ? (myUser?.email || "") : "",
      instrument: isSelf ? (myUser?.instrument || baseInfo.instrument || "") : (baseInfo.instrument || friendMatch?.instrument || ""),
      photoData: isSelf ? (myUser?.photoData || baseInfo.photoData) : (baseInfo.photoData || friendMatch?.photoData),
      photoURL: isSelf ? (myUser?.photoURL || baseInfo.photoURL) : (baseInfo.photoURL || friendMatch?.photoURL),
      avatarId: isSelf ? (myUser?.avatarId || baseInfo.avatarId) : (baseInfo.avatarId || friendMatch?.avatarId),
    };
    const isOwner = g.ownerUid === resolvedUid;
    const role = CL.getGroupRole(g, resolvedUid);
    const rolePillText = isOwner ? "PROPIETARIO" : (role === "admin" ? "ADMIN" : (role === "guest" ? "INVITADO" : "MIEMBRO"));
    const myRole = getMyGroupRole(g);
    const canManage = myRole === "admin" && !isOwner && !isSelf;

    const avPalette = ["#1d9bf0", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#06b6d4"];
    const avBg = isOwner || isSelf ? "#1d9bf0" : avPalette[Math.abs([...String(resolvedUid)].reduce((a, c) => a + c.charCodeAt(0), 0)) % avPalette.length];
    const hasImg = !!(info.photoData || info.photoURL);
    const bigAvatarInner = hasImg
      ? `<img src="${esc(info.photoData || info.photoURL)}" alt="">`
      : esc(initials(info.displayName || info.username || "M"));

    const groupEvents = (S.events || [])
      .filter((ev) => ev.groupId === g.id)
      .sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

    $("mpScreenBody").innerHTML = `
      <div class="gi-hero-center">
        <div class="gi-big-avatar" style="background:${avBg};">${bigAvatarInner}</div>
        <div class="gi-hero-name">${esc(info.displayName)}</div>
        <button type="button" class="mp-role-pill" id="mpRoleInfoBtn" title="Ver roles y permisos">
          <span>${esc(rolePillText)}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
        </button>
      </div>

      <div class="gi-seg-tabs" id="mpSegTabs">
        <button type="button" class="${tab === "personal" ? "active" : ""}" data-mptab="personal">Personal</button>
        <button type="button" class="${tab === "schedule" ? "active" : ""}" data-mptab="schedule">Horario</button>
      </div>

      ${tab === "personal" ? `
        <div class="gi-member-card">
          <div class="mp-info-row">
            <span class="mp-info-ico">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
            </span>
            <div style="min-width:0;flex:1;">
              <span class="mp-info-lbl">Nombre de usuario</span>
              <span class="mp-info-val">${esc(info.username || "musico")}</span>
            </div>
          </div>
          ${info.email ? `
            <div class="mp-info-row">
              <span class="mp-info-ico">@</span>
              <div style="min-width:0;flex:1;">
                <span class="mp-info-lbl">Correo electrónico</span>
                <span class="mp-info-val">${esc(info.email)}</span>
              </div>
            </div>` : ""}
          ${info.instrument ? `
            <div class="mp-info-row">
              <span class="mp-info-ico">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              </span>
              <div style="min-width:0;flex:1;">
                <span class="mp-info-lbl">Instrumento</span>
                <span class="mp-info-val">${esc(info.instrument)}</span>
              </div>
            </div>` : ""}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;margin-top:2px;">
          ${!isSelf ? `
            <button type="button" class="os-btn os-btn-primary" id="mpBtnDm" style="width:100%;height:46px;border-radius:14px;">
              Enviar mensaje privado
            </button>` : ""}
          ${canManage ? `
            <button type="button" class="os-btn" id="mpBtnRole" style="width:100%;height:44px;border-radius:14px;">
              Cambiar rol o quitar del grupo
            </button>` : ""}
        </div>
      ` : `
        <div class="gi-member-card">
          ${groupEvents.length ? groupEvents.map((ev) => `
            <button type="button" class="gi-member-row" data-mpev="${esc(ev.id)}">
              <div style="min-width:0;flex:1;">
                <strong style="display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ev.title || "Ensayo / Servicio")}</strong>
                <span class="os-muted" style="font-size:12px;">${esc(ev.date || "Sin fecha")}${ev.time ? ` · ${esc(ev.time)}` : ""} · ${(ev.songIds || []).length} canciones</span>
              </div>
              <span class="os-muted" style="font-size:18px;">›</span>
            </button>`).join("") : `
            <div class="mp-info-row" style="justify-content:center;padding:26px 16px;">
              <span class="os-muted" style="font-size:13.5px;text-align:center;">No hay ensayos ni eventos programados en ${esc(g.name)} todavía.</span>
            </div>`}
        </div>
      `}
    `;

    $("mpRoleInfoBtn")?.addEventListener("click", () => { haptic(); openRolesOverlay(); });
    $("mpSegTabs")?.querySelectorAll("[data-mptab]").forEach((b) => {
      b.onclick = () => {
        activeMemberProfileCtx.tab = b.dataset.mptab;
        renderMemberProfileScreen();
      };
    });
    $("mpBtnDm")?.addEventListener("click", () => {
      haptic();
      closeElAnim($("ovMemberProfile"));
      closeElAnim($("ovGroupInfo"));
      openDirectChat({
        uid: resolvedUid,
        displayName: info.displayName,
        username: info.username || "musico",
        photoData: info.photoData,
        photoURL: info.photoURL,
        avatarId: info.avatarId,
      });
    });
    $("mpBtnRole")?.addEventListener("click", () => openMemberRoleSheet(g.id, resolvedUid));
    $("mpScreenBody")?.querySelectorAll("[data-mpev]").forEach((b) => {
      b.onclick = () => {
        const ev = S.events.find((e) => e.id === b.dataset.mpev);
        if (ev) {
          closeElAnim($("ovMemberProfile"));
          closeElAnim($("ovGroupInfo"));
          openEventDetail(ev.id);
        }
      };
    });
  }

  function openMemberProfileScreen(gid, uidOrName) {
    if (!gid) return;
    activeMemberProfileCtx = { gid, uid: uidOrName, tab: "personal" };
    renderMemberProfileScreen();
    openElAnim($("ovMemberProfile"));
  }
  $("mpOvBack")?.addEventListener("click", () => closeElAnim($("ovMemberProfile")));

  function renderGroupInfoScreen() {
    const g = S.groups.find((x) => x.id === activeGroupInfoId);
    if (!g) return;
    const myUid = CL?.getUser?.()?.uid || "local_me";
    const myRole = getMyGroupRole(g);
    const isAdmin = myRole === "admin";
    const isGuest = myRole === "guest";
    const memberUids = Array.from(new Set([...(g.members || []), ...Object.keys(g.memberInfo || {})]));
    const pendingReqs = Array.isArray(g.pendingRequests) ? g.pendingRequests : [];
    const grpSongs = Array.isArray(g.songs) ? g.songs : [];
    const notes = Array.isArray(g.notes) ? g.notes : [];
    const mediaNotes = notes.filter((n) => n && (n.imageData || n.photoUrl || /https?:\/\/\S+/i.test(n.text || "")));
    const eventNotes = notes.filter((n) => n && n.type === "event" && (n.event || n.eventData));
    const fileCount = grpSongs.length + eventNotes.length;
    const notifPref = getGroupNotifPref(g.id);

    $("giOvInviteBtn")?.classList.toggle("hidden", !isAdmin);

    $("giScreenBody").innerHTML = `
      <div class="gi-hero-center">
        <div class="gi-big-avatar" style="background:${g.avatarColor || "linear-gradient(145deg, #d8a600, #bc8a00)"};">${groupAvatarInner(g, 96)}</div>
        <div class="gi-hero-name">${esc(g.name)}</div>
        <button type="button" class="gi-code-chip" id="giCopyCodeBtn" title="Copiar código de invitación">
          <span>Código · ${esc(g.inviteCode || "—")}</span>
        </button>
      </div>

      <button type="button" class="gi-notif-card" id="giNotifBtn">
        <span class="os-row" style="gap:12px;">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
          <strong style="font-size:15.5px;font-weight:700;">Notificaciones</strong>
        </span>
        <span class="os-row" style="gap:6px;color:var(--muted);font-size:14.5px;max-width:48%;">
          <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(groupNotifLabelEs(notifPref))}</span>
          <span style="font-size:18px;line-height:1;">›</span>
        </span>
      </button>

      <div class="gi-seg-tabs" id="giSegTabs">
        <button type="button" class="${activeGroupInfoTab === "members" ? "active" : ""}" data-gitab="members">Miembros · ${memberUids.length}</button>
        <button type="button" class="${activeGroupInfoTab === "photos" ? "active" : ""}" data-gitab="photos">Fotos · ${mediaNotes.length}</button>
        <button type="button" class="${activeGroupInfoTab === "files" ? "active" : ""}" data-gitab="files">Archivos · ${fileCount}</button>
      </div>

      ${activeGroupInfoTab === "members" ? `
        <div class="gi-member-card">
          ${memberUids.map((uid) => {
            const info = g.memberInfo?.[uid] || { displayName: uid === myUid ? (CL.getUser()?.displayName || "Vos") : "Músico", username: "musico", instrument: "" };
            const r = CL.getGroupRole(g, uid);
            const isOwner = g.ownerUid === uid;
            return `<button type="button" class="gi-member-row" data-giopenmp="${esc(uid)}">
              <div class="os-row" style="gap:12px;min-width:0;flex:1;">
                ${avatarHtml(info, "os-avatar os-avatar-sm", info.displayName || info.username)}
                <div style="min-width:0;flex:1;">
                  <strong style="display:block;font-size:15.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(info.displayName || info.username)}${uid === myUid ? " (vos)" : ""}</strong>
                  ${info.instrument ? `<span class="os-muted" style="font-size:12px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(info.instrument)}</span>` : ""}
                </div>
              </div>
              <div class="os-row" style="gap:8px;flex-shrink:0;">
                ${isOwner ? `<span class="os-muted" style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;">Propietario</span>` : (r !== "member" ? roleBadgeHtml(r) : "")}
                <span class="os-muted" style="font-size:18px;line-height:1;">›</span>
              </div>
            </button>`;
          }).join("")}
        </div>

        ${isAdmin && pendingReqs.length ? `
          <div class="os-sec-lbl" style="margin-top:4px;">Solicitudes pendientes (${pendingReqs.length})</div>
          <div class="gi-member-card">
            ${pendingReqs.map((req) => `
              <div style="padding:12px 14px;display:flex;flex-direction:column;gap:10px;border-top:1px solid var(--border);">
                <div class="os-row" style="gap:10px;min-width:0;">
                  ${avatarHtml(req, "os-avatar os-avatar-sm", req.displayName || req.username)}
                  <div style="min-width:0;flex:1;">
                    <strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(req.displayName || req.username)}</strong>
                    <span class="os-muted" style="font-size:11.5px;">@${esc(req.username || "musico")}${req.instrument ? ` · ${esc(req.instrument)}` : ""}</span>
                  </div>
                </div>
                <div class="os-row" style="gap:6px;">
                  <button type="button" class="os-btn os-btn-primary os-btn-sm" data-jrok="${esc(req.uid)}" data-jrrole="member" style="flex:1;">＋ Miembro</button>
                  <button type="button" class="os-btn os-btn-sm" data-jrok="${esc(req.uid)}" data-jrrole="guest" style="flex:1;">＋ Invitado</button>
                  <button type="button" class="os-btn os-btn-danger os-btn-sm" data-jrno="${esc(req.uid)}">✕</button>
                </div>
              </div>`).join("")}
          </div>` : ""}

        ${isAdmin ? `
          <div class="os-sec-lbl" style="margin-top:4px;">Administración del grupo</div>
          <div class="gi-member-card">
            <div class="gi-member-row" style="cursor:default;">
              <div style="min-width:0;flex:1;">
                <strong style="display:block;font-size:14px;">Aprobar nuevos integrantes</strong>
                <span class="os-muted" style="font-size:11.5px;display:block;margin-top:2px;">Quien use el código necesita aprobación</span>
              </div>
              <button type="button" class="os-switch ${g.requireApproval ? "on" : ""}" id="giSwApprove"></button>
            </div>
            <button type="button" class="gi-member-row" id="giOpenInviteRow">
              <strong style="font-size:14px;color:var(--accent);">＋ Añadir o invitar integrante</strong>
              <span class="os-muted" style="font-size:18px;">›</span>
            </button>
          </div>` : ""}
      ` : ""}

      ${activeGroupInfoTab === "photos" ? `
        <div class="gi-member-card">
          ${mediaNotes.length ? mediaNotes.slice(-30).reverse().map((n) => {
            const urlMatch = String(n.text || "").match(/https?:\/\/\S+/i);
            const dt = new Date(n.createdAt || Date.now()).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
            return `<div class="gi-member-row" style="cursor:${urlMatch ? "pointer" : "default"};" ${urlMatch ? `data-giurl="${esc(urlMatch[0])}"` : ""}>
              <div style="min-width:0;flex:1;">
                <strong style="display:block;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(urlMatch ? urlMatch[0] : (n.text || "Imagen compartida"))}</strong>
                <span class="os-muted" style="font-size:11.5px;">${esc(n.authorName || n.author || "Integrante")} · ${dt}</span>
              </div>
              ${urlMatch ? `<span class="os-muted" style="font-size:16px;">↗</span>` : ""}
            </div>`;
          }).join("") : `
            <div class="mp-info-row" style="justify-content:center;padding:28px 16px;">
              <span class="os-muted" style="font-size:13.5px;text-align:center;">Aún no hay fotos ni enlaces compartidos en el chat.</span>
            </div>`}
        </div>
      ` : ""}

      ${activeGroupInfoTab === "files" ? `
        <div class="gi-member-card">
          ${grpSongs.map((s, idx) => {
            const hasLocal = !!findLocalSongMatch(s);
            return `<div class="gi-member-row" style="cursor:default;">
              <div style="min-width:0;flex:1;">
                <strong style="display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">🎵 ${esc(s.title)}</strong>
                <span class="os-muted" style="font-size:11.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(s.artist || "Adoración")} · ${esc(formatChordDisplay(s.key || "G"))}</span>
              </div>
              <div class="os-row" style="gap:6px;flex-shrink:0;">
                <button type="button" class="os-btn os-btn-sm" data-gsopen="${idx}">Ver</button>
                ${!isGuest && !hasLocal ? `<button type="button" class="os-btn os-btn-primary os-btn-sm" data-gsimp="${idx}">Importar</button>` : (hasLocal ? `<span style="color:var(--ok);font-size:13px;font-weight:800;padding:0 4px;">✓</span>` : "")}
              </div>
            </div>`;
          }).join("")}
          ${eventNotes.map((n, idx) => {
            const evObj = n.event || n.eventData;
            return `<div class="gi-member-row" style="cursor:default;">
              <div style="min-width:0;flex:1;">
                <strong style="display:block;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">📅 ${esc(evObj.name || evObj.title || "Setlist compartido")}</strong>
                <span class="os-muted" style="font-size:11.5px;">${esc(evObj.date || "Evento")} · ${(evObj.songs || []).length} canciones</span>
              </div>
              <button type="button" class="os-btn os-btn-sm" data-geimp="${idx}">Importar</button>
            </div>`;
          }).join("")}
          ${!fileCount ? `
            <div class="mp-info-row" style="justify-content:center;padding:28px 16px;">
              <span class="os-muted" style="font-size:13.5px;text-align:center;">Todavía no se compartieron canciones ni eventos en este grupo.</span>
            </div>` : ""}
        </div>
      ` : ""}
    `;

    const body = $("giScreenBody");
    body.querySelector("#giCopyCodeBtn")?.addEventListener("click", () => {
      if (!g.inviteCode) return;
      navigator.clipboard?.writeText(g.inviteCode).catch(() => {});
      haptic();
      toast(`Código ${g.inviteCode} copiado`);
    });
    body.querySelector("#giNotifBtn")?.addEventListener("click", () => {
      openModal(`
        <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="gnCl">✕</button><strong>Notificaciones</strong><span></span></div>
        <div class="os-group">
          <button type="button" class="os-row-item" data-gnp="all"><span><strong>Mensajes nuevos</strong><span class="os-muted" style="display:block;font-size:11.5px;">Recibir avisos de toda la actividad del grupo</span></span><span style="color:var(--accent);font-weight:800;">${notifPref === "all" ? "✓" : ""}</span></button>
          <button type="button" class="os-row-item" data-gnp="mentions"><span><strong>Solo menciones</strong><span class="os-muted" style="display:block;font-size:11.5px;">Solo cuando te mencionen o respondan</span></span><span style="color:var(--accent);font-weight:800;">${notifPref === "mentions" ? "✓" : ""}</span></button>
          <button type="button" class="os-row-item" data-gnp="mute"><span><strong>Silenciado</strong><span class="os-muted" style="display:block;font-size:11.5px;">Sin notificaciones de este grupo</span></span><span style="color:var(--accent);font-weight:800;">${notifPref === "mute" ? "✓" : ""}</span></button>
        </div>
      `, (mb) => {
        mb.querySelector("#gnCl").onclick = closeModal;
        mb.querySelectorAll("[data-gnp]").forEach((b) => b.onclick = () => {
          setGroupNotifPref(g.id, b.dataset.gnp);
          closeModal();
          haptic();
          toast(`Notificaciones: ${groupNotifLabelEs(b.dataset.gnp)}`);
          renderGroupInfoScreen();
        });
      });
    });
    body.querySelectorAll("[data-gitab]").forEach((b) => {
      b.onclick = () => {
        activeGroupInfoTab = b.dataset.gitab;
        renderGroupInfoScreen();
      };
    });
    body.querySelectorAll("[data-giopenmp]").forEach((b) => {
      b.onclick = () => { haptic(); openMemberProfileScreen(g.id, b.dataset.giopenmp); };
    });
    body.querySelector("#giSwApprove")?.addEventListener("click", async () => {
      try {
        await CL.setGroupApprovalMode(g.id, !g.requireApproval);
        await refreshSocialAndChats();
        toast(!g.requireApproval ? "Aprobación de Admin activada" : "Ingreso libre por código activado");
        renderGroupInfoScreen();
      } catch (e) { toast(e.message, true); }
    });
    body.querySelector("#giOpenInviteRow")?.addEventListener("click", () => openGroupInviteSheet(g.id));
    body.querySelectorAll("[data-jrok]").forEach((b) => b.onclick = async () => {
      const uid = b.dataset.jrok;
      const role = b.dataset.jrrole || "member";
      const reqObj = pendingReqs.find((r) => r.uid === uid);
      try {
        await CL.respondGroupJoinRequest(g.id, uid, true, role, reqObj);
        await refreshSocialAndChats();
        toast(`✓ Integrante aceptado como ${roleLabelEs(role)}`);
        renderGroupInfoScreen();
      } catch (e) { toast(e.message, true); }
    });
    body.querySelectorAll("[data-jrno]").forEach((b) => b.onclick = async () => {
      const uid = b.dataset.jrno;
      const reqObj = pendingReqs.find((r) => r.uid === uid);
      try {
        await CL.respondGroupJoinRequest(g.id, uid, false, "member", reqObj);
        await refreshSocialAndChats();
        toast("Solicitud rechazada");
        renderGroupInfoScreen();
      } catch (e) { toast(e.message, true); }
    });
    body.querySelectorAll("[data-giurl]").forEach((b) => {
      b.onclick = () => { try { window.open(b.dataset.giurl, "_blank", "noopener"); } catch {} };
    });
    body.querySelectorAll("[data-gsopen]").forEach((b) => b.onclick = () => {
      const s = grpSongs[Number(b.dataset.gsopen)];
      if (s) openSongViewer(findLocalSongMatch(s) || s);
    });
    body.querySelectorAll("[data-gsimp]").forEach((b) => b.onclick = () => {
      const s = grpSongs[Number(b.dataset.gsimp)];
      if (!s || isGuest) return;
      const saved = importSharedSong(s, "", g);
      haptic();
      toast(`✓ "${saved?.title || s.title}" importada a tu repertorio`);
      renderGroupInfoScreen();
    });
    body.querySelectorAll("[data-geimp]").forEach((b) => b.onclick = () => {
      const n = eventNotes[Number(b.dataset.geimp)];
      const evObj = n?.event || n?.eventData;
      if (!evObj) return;
      const evSongs = Array.isArray(evObj.songs) ? evObj.songs : [];
      const ids = evSongs.map((s) => (findLocalSongMatch(s) || importSharedSong(s, "", g))?.id).filter(Boolean);
      const newEv = {
        id: "ev_" + Date.now().toString(36),
        title: evObj.name || evObj.title || "Evento compartido",
        date: evObj.date || new Date().toISOString().slice(0, 10),
        time: evObj.time || "",
        groupId: g.id,
        songIds: ids,
      };
      S.events.unshift(newEv);
      saveEvents();
      haptic();
      toast(`✓ Evento "${newEv.title}" importado`);
    });
  }

  async function openGroupInfoModal(gid) {
    const g = S.groups.find((x) => x.id === gid);
    if (!g) return;
    activeGroupInfoId = g.id;
    activeGroupInfoTab = "members";
    renderGroupInfoScreen();
    openElAnim($("ovGroupInfo"));
  }
  $("giOvBack")?.addEventListener("click", () => closeElAnim($("ovGroupInfo")));
  $("giOvInviteBtn")?.addEventListener("click", () => { if (activeGroupInfoId) openGroupInviteSheet(activeGroupInfoId); });
  $("tcBtnInfo").addEventListener("click", () => openGroupInfoModal(S.activeGroupId));

  function openShareSongModal(song) {
    if (!song) return;
    const writableGroups = S.groups.filter((g) => getMyGroupRole(g) !== "guest");
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="ssCl">✕</button><strong>Compartir "${esc(song.title)}"</strong><span></span></div>
      <div class="os-group">
        ${writableGroups.map((g) => `<button type="button" class="os-row-item" data-sg="${esc(g.id)}"><span class="os-row-left">${ico("users")}<span>Chat: ${esc(g.name)}</span></span><span style="color:var(--accent);">Enviar ›</span></button>`).join("")}
        ${S.friends.map((f) => `<button type="button" class="os-row-item" data-sf="${esc(f.uid)}"><span class="os-row-left">${ico("send")}<span>Amigo: ${esc(f.displayName)}</span></span><span style="color:var(--accent);">Enviar ›</span></button>`).join("")}
        <button type="button" class="os-row-item" id="ssCat"><span class="os-row-left">${ico("star")}<span>Proponer al Catálogo Principal</span></span><span style="color:var(--accent);">Enviar ›</span></button>
      </div>
    `, (box) => {
      box.querySelector("#ssCl").onclick = closeModal;
      box.querySelectorAll("[data-sg]").forEach((b) => b.onclick = async () => {
        try {
          const payload = serializeSharedSong(song);
          await CL.postGroupNote(b.dataset.sg, { type: "song", text: payload.title, song: payload });
          await CL.addSongToGroup(b.dataset.sg, payload, "").catch(() => {});
          closeModal();
          await refreshSocialAndChats();
          toast("Canción enviada al chat del equipo");
        } catch (e) { toast("No se pudo enviar: " + e.message, true); }
      });
      box.querySelectorAll("[data-sf]").forEach((b) => b.onclick = async () => {
        const f = S.friends.find((x) => x.uid === b.dataset.sf);
        if (!f) return;
        try {
          const payload = serializeSharedSong(song);
          await CL.sendDirectMessage(f, { type: "song", text: payload.title, song: payload });
          await CL.shareSongWithFriend(f, payload, "").catch(() => {});
          closeModal();
          toast(`Enviada al chat con ${f.displayName}`);
        } catch (e) { toast("No se pudo enviar: " + e.message, true); }
      });
      box.querySelector("#ssCat").onclick = async () => {
        await CL.proposeSongToMasterCatalog(song, "");
        closeModal();
        toast("Propuesta enviada al catálogo");
      };
    });
  }

  /* ==================== NOTIFICATIONS OVERLAY ==================== */
  function openNotifications() {
    const wrap = $("nfListWrap");
    const items = [];
    S.groupInvites.forEach((inv) => items.push({ title: `Invitación a ${inv.groupName}`, sub: `De ${inv.fromName || (inv.fromUsername ? "@" + inv.fromUsername : "un músico")}`, act: () => { $("ovNotifs").classList.add("hidden"); switchPage("chats"); } }));
    S.incomingReqs.forEach((r) => items.push({ title: `${r.fromName} quiere agregarte`, sub: `@${r.fromUsername}`, act: () => { $("ovNotifs").classList.add("hidden"); switchPage("chats"); document.querySelector('#osChatSeg button[data-csub="friends"]').click(); } }));
    S.directShares.forEach((sh) => {
      const fr = S.friends.find((f) => f.uid === sh.fromUid || (sh.fromUsername && f.username === sh.fromUsername));
      const fromLabel = fr ? fr.displayName : `@${sh.fromUsername}`;
      items.push({ title: `Te compartieron "${sh.song?.title}"`, sub: `De ${fromLabel}`, act: () => { $("ovNotifs").classList.add("hidden"); if (fr) { openDirectChat(fr.uid); } else { switchPage("chats"); document.querySelector('#osChatSeg button[data-csub="general"]').click(); } } });
    });
    if (!items.length) {
      wrap.innerHTML = `<div class="os-empty" style="margin:auto;">${mascotSvg("notifs")}<strong>Aún no hay notificaciones</strong><p>No tienes notificaciones por el momento. Aparecerán aquí cuando las recibas.</p></div>`;
    } else {
      wrap.innerHTML = `<div class="os-group">${items.map((it, i) => `<button type="button" class="os-row-item" data-nfi="${i}"><div><strong>${esc(it.title)}</strong><div class="os-muted">${esc(it.sub)}</div></div><span>›</span></button>`).join("")}</div>`;
      wrap.querySelectorAll("[data-nfi]").forEach((b) => b.onclick = () => items[Number(b.dataset.nfi)].act());
    }
    $("ovNotifs").classList.remove("hidden");
  }
  $("nfBtnBack").addEventListener("click", () => closeElAnim($("ovNotifs")));

  /* ==================== MUSICAL STUDIO (5 INSTRUMENTS CHORDS, SCALES, COF, TUNER) ==================== */
  let studioReady = false;
  function openStudio(tab = "chords") {
    if (!studioReady) initStudio();
    openElAnim($("ovStudio"));
    setStudioTab(tab);
  }
  function setStudioTab(tab) {
    document.querySelectorAll("#osStudioTabs button").forEach((b) => b.classList.toggle("active", b.dataset.st === tab));
    ["chords", "scales", "cof", "tuner"].forEach((k) => {
      const p = $(`stPane-${k}`);
      p.classList.toggle("hidden", k !== tab);
      if (k === tab) animatePane(p);
    });
    if (tab !== "tuner" && S.tunerRunning) stopTuner();
  }
  $("stBtnBack").addEventListener("click", () => { stopTuner(); closeElAnim($("ovStudio")); });
  document.querySelectorAll("#osStudioTabs button").forEach((b) => b.onclick = () => setStudioTab(b.dataset.st));

  let _cofAnimTimer = 0;
  function shortestCofRot(curDeg, targetIdx) {
    const base = -(((targetIdx % 12) + 12) % 12) * 30;
    let delta = ((base - curDeg) % 360 + 540) % 360 - 180;
    return curDeg + delta;
  }

  function renderStudioDict() {
    if (!SE) return;
    const dInst = S.stInst || "guitar";
    const isGuitar = dInst === "guitar";
    $("stInstChip").textContent = INST_SHORT[dInst] || "Guitarra";

    // Instrument pills
    const instBar = $("stDictInstBar");
    instBar.innerHTML = SE.MUSIC_INSTRUMENTS.map((ins) => `<button type="button" class="sb-mode-pill ${dInst === ins.id ? "active" : ""}" data-sdi="${ins.id}">${esc(INST_SHORT[ins.id])}</button>`).join("");
    instBar.querySelectorAll("[data-sdi]").forEach((b) => b.onclick = () => {
      S.stInst = b.dataset.sdi;
      S.stDictVoicing = 0;
      haptic();
      renderStudioDict();
      renderStudioScale();
    });

    // 12 Root pills (6x2 grid)
    const rootsEl = $("stDictRoots");
    rootsEl.innerHTML = SE.DICT_ROOTS.map((r) => `<button type="button" class="sb-pill-opt ${S.stDictRoot === r ? "active" : ""}" data-sdr="${esc(r)}">${esc(formatChordDisplay(r))}</button>`).join("");
    rootsEl.querySelectorAll("[data-sdr]").forEach((b) => b.onclick = () => {
      S.stDictRoot = b.dataset.sdr;
      S.stDictVoicing = 0;
      haptic();
      renderStudioDict();
    });

    // Core qualities + "+16 Jazz" expand toggle
    const qualsEl = $("stDictQuals");
    qualsEl.innerHTML = "";
    const visibleQuals = S.stDictShowMoreQuals ? SE.DICT_QUALITIES : SE.DICT_QUALITIES.filter((q) => q.core || q.id === S.stDictQual);
    visibleQuals.forEach((q) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sb-pill-opt" + (q.id === S.stDictQual ? " active" : "");
      b.textContent = q.label;
      b.onclick = () => { S.stDictQual = q.id; S.stDictVoicing = 0; haptic(); renderStudioDict(); };
      qualsEl.appendChild(b);
    });
    const moreBtn = document.createElement("button");
    moreBtn.type = "button";
    moreBtn.className = "sb-pill-opt";
    moreBtn.textContent = S.stDictShowMoreQuals ? "Menos −" : `+${Math.max(0, SE.DICT_QUALITIES.length - 10)} Jazz`;
    moreBtn.onclick = () => { S.stDictShowMoreQuals = !S.stDictShowMoreQuals; haptic(); renderStudioDict(); };
    qualsEl.appendChild(moreBtn);

    // Slash Bass bar
    const bassBar = $("stDictBassBar");
    if (!bassBar.childElementCount) {
      const nat = document.createElement("button");
      nat.type = "button"; nat.className = "sb-pill-opt"; nat.dataset.bass = "-1"; nat.textContent = "Nat.";
      nat.onclick = () => { S.stDictBass = -1; S.stDictVoicing = 0; haptic(); renderStudioDict(); };
      bassBar.appendChild(nat);
      SE.DICT_ROOTS.forEach((r, pc) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "sb-pill-opt"; b.dataset.bass = String(pc); b.textContent = "/" + r;
        b.onclick = () => { S.stDictBass = pc; S.stDictVoicing = 0; haptic(); renderStudioDict(); };
        bassBar.appendChild(b);
      });
    }
    bassBar.classList.toggle("hidden", !S.stDictBassOpen);
    bassBar.querySelectorAll("button").forEach((b) => b.classList.toggle("active", Number(b.dataset.bass) === S.stDictBass));
    const bassLbl = S.stDictBass >= 0 ? `/${SE.DICT_ROOTS[S.stDictBass]}` : "Natural";
    $("stDictBassToggle").textContent = `Bajo: ${bassLbl} ${S.stDictBassOpen ? "▴" : "▾"}`;
    $("stDictBassToggle").classList.toggle("os-btn-primary", S.stDictBass >= 0);

    // Guitar-only controls
    $("stDictVoicingModes").classList.toggle("hidden", !isGuitar);
    $("stDictModeBtn").classList.toggle("hidden", !isGuitar);
    $("stDictHandBtn").classList.toggle("hidden", !isGuitar);
    $("stDictModeBtn").textContent = S.stDictShowNotes ? "Notas" : "Dedos";
    $("stDictModeBtn").classList.toggle("os-btn-primary", S.stDictShowNotes);
    $("stDictHandBtn").textContent = S.stDictLeftHanded ? "Zurdo" : "Diestro";
    $("stDictHandBtn").classList.toggle("os-btn-primary", S.stDictLeftHanded);
    document.querySelectorAll("#stDictVoicingModes .sb-mode-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.vtype === S.stDictVoicingMode);
    });

    const fullSym = S.stDictRoot + S.stDictQual + (S.stDictBass >= 0 ? "/" + SE.DICT_ROOTS[S.stDictBass] : "");
    const vs = isGuitar
      ? SE.searchChordVoicings(fullSym, { mode: S.stDictVoicingMode, bassPc: S.stDictBass, maxResults: 36 })
      : (SE.getInstrumentChordVoicings ? SE.getInstrumentChordVoicings(fullSym, dInst) : []);
    S.stDictVoicingsCache = vs;
    const total = Math.max(1, vs.length);
    S.stDictVoicing = ((S.stDictVoicing % total) + total) % total;
    const curV = vs[S.stDictVoicing] || null;
    const th = SE.getChordTheory(fullSym);

    $("stDictCountHint").textContent = `${vs.length} ${dInst === "piano" ? (vs.length === 1 ? "inversión" : "inversiones") : (vs.length === 1 ? "digitación" : "digitaciones")}`;
    const svgWrap = $("stDictSvgWrap");
    svgWrap.classList.remove("anim-swap", "is-strumming");
    svgWrap.innerHTML = isGuitar
      ? SE.renderChordSvg(fullSym, S.stDictVoicing, {
          voicing: curV,
          showNotes: S.stDictShowNotes,
          leftHanded: S.stDictLeftHanded,
        })
      : SE.renderInstrumentChordSvg(fullSym, dInst, S.stDictVoicing, {
          width: dInst === "piano" ? 360 : 154,
          height: dInst === "piano" ? 118 : 180,
        });
    void svgWrap.offsetWidth;
    svgWrap.classList.add("anim-swap");
    bindMidiNotes(svgWrap, dInst);

    $("stDictVoicingTag").textContent = curV ? (curV.tag || curV.label || `Posición ${S.stDictVoicing + 1}`) : "Sin digitación en este filtro — probá 'Todas'";
    $("stDictTheoryBar").innerHTML = `<span class="sb-theory-chip">${esc(th.name)}</span><span>${esc(th.formula)}</span><span class="sb-theory-chip">${esc((th.notes || []).join(" · "))}</span>`;
    $("stDictPosLabel").textContent = `${dInst === "piano" ? "Inversión" : "Posición"} ${vs.length ? S.stDictVoicing + 1 : 0}/${vs.length}`;

    const strip = $("stDictPosStrip");
    strip.innerHTML = "";
    vs.forEach((v, idx) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "sb-pos-chip" + (idx === S.stDictVoicing ? " active" : "");
      chip.textContent = isGuitar ? `#${idx + 1} · Tr.${v.minF || 0}` : (v.label || `#${idx + 1}`);
      chip.onclick = () => { S.stDictVoicing = idx; haptic(); renderStudioDict(); };
      strip.appendChild(chip);
    });
  }

  function renderStudioScale() {
    const scaleInstBar = $("stScaleInstBar");
    scaleInstBar.innerHTML = SE.MUSIC_INSTRUMENTS.map((ins) => `<button type="button" class="os-inst-btn ${S.stInst === ins.id ? "active" : ""}" data-ssi="${ins.id}">${esc(INST_SHORT[ins.id])}</button>`).join("");
    scaleInstBar.querySelectorAll("[data-ssi]").forEach((b) => b.onclick = () => { haptic(); S.stInst = b.dataset.ssi; renderStudioDict(); renderStudioScale(); });
    scaleInstBar.querySelector(".os-inst-btn.active")?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });

    $("stScaleRoots").innerHTML = SE.SHARPS.map((r) => `<button type="button" class="os-pill-btn ${S.stScaleRoot === r ? "active" : ""}" data-ssr="${esc(r)}">${esc(formatChordDisplay(r))}</button>`).join("");
    $("stScaleRoots").querySelectorAll("[data-ssr]").forEach((b) => b.onclick = () => { S.stScaleRoot = b.dataset.ssr; renderStudioScale(); });

    const isP = S.stInst === "piano";
    $("stScaleBoxes").classList.toggle("hidden", isP);
    if (!isP) {
      $("stScaleBoxes").innerHTML = [0, 1, 2, 3, 4, 5].map((bx) => `<button type="button" class="os-pill-btn ${S.stScaleBox === bx ? "active" : ""}" data-sbx="${bx}">${bx === 0 ? "Todo" : `Caja ${bx}`}</button>`).join("");
      $("stScaleBoxes").querySelectorAll("[data-sbx]").forEach((b) => b.onclick = () => { S.stScaleBox = Number(b.dataset.sbx); renderStudioScale(); });
    }

    const def = SE.getScaleDef(S.stScaleId);
    const rpc = SE.SHARPS.indexOf(S.stScaleRoot);
    const notes = def.ints.map((iv) => SE.SHARPS[((rpc >= 0 ? rpc : 0) + iv) % 12]);
    $("stScaleTitle").textContent = `${formatChordDisplay(S.stScaleRoot)} · ${def.name}`;
    $("stScaleNotes").textContent = `Notas: ${notes.join(" · ")} · Fórmula: ${def.labels.join(" · ")}`;
    $("stScaleLblBtn").textContent = S.stScaleIntervals ? "Grados" : "Notas";
    const wrap = $("stScaleSvgWrap");
    wrap.innerHTML = SE.renderInstrumentScaleSvg(S.stScaleRoot, def.id, S.stInst, { showIntervals: S.stScaleIntervals, boxIdx: S.stScaleBox });
    bindMidiNotes(wrap, S.stInst);
  }

  function rotateStudioCofTo(targetIdx, targetMinor, playSound = true) {
    if (!SE) return;
    const nextRot = shortestCofRot(S.cofRotDeg, targetIdx);
    S.cofIdx = ((targetIdx % 12) + 12) % 12;
    S.cofMinor = !!targetMinor;
    S.cofRotDeg = nextRot;

    const svg = $("stCofWheel")?.querySelector(".sb-cof-svg");
    const wheel = svg?.querySelector(".cof-wheel");
    if (wheel) {
      wheel.style.transform = `rotate(${nextRot.toFixed(1)}deg)`;
      svg.querySelectorAll(".cof-lbl").forEach((lbl) => {
        lbl.style.transform = `rotate(${(-nextRot).toFixed(1)}deg)`;
      });
      clearTimeout(_cofAnimTimer);
      _cofAnimTimer = setTimeout(() => renderStudioCof(), 380);
    } else {
      renderStudioCof();
    }
    if (playSound) {
      const ci = SE.getKeyDegrees(S.cofIdx, S.cofMinor);
      if (ci?.degrees?.[0]?.chord) SE.strumChord(ci.degrees[0].chord, 0);
    }
  }

  function renderStudioCof() {
    if (!SE) return;
    const info = SE.getKeyDegrees(S.cofIdx, S.cofMinor);
    $("stCofInfo").textContent = `${info.keyTitle} · Relativa ${info.relativeTitle} · ${info.item.sig} (${info.item.acc})`;
    $("stCofDegTitle").textContent = `CAMPO ARMÓNICO DE ${info.keyTitle.toUpperCase()} (GRADOS I – VII)`;

    const wrap = $("stCofWheel");
    wrap.innerHTML = SE.renderCircleOfFifthsSvg(S.cofIdx, S.cofMinor, S.cofRotDeg);

    const svg = wrap.querySelector(".sb-cof-svg");
    const wheel = svg?.querySelector(".cof-wheel");
    let dragged = false;

    if (svg && wheel) {
      svg.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        const rect = svg.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        if (Math.hypot(e.clientX - cx, e.clientY - cy) < rect.width * 0.17) return;
        const startAng = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
        const startRot = S.cofRotDeg;
        let curRot = startRot;
        let moving = false;
        dragged = false;

        const onMove = (ev) => {
          const ang = Math.atan2(ev.clientY - cy, ev.clientX - cx) * (180 / Math.PI);
          let d = ang - startAng;
          if (d > 180) d -= 360;
          if (d < -180) d += 360;
          if (!moving && Math.abs(d) > 6) {
            moving = true; dragged = true;
            svg.classList.add("cof-dragging");
          }
          if (!moving) return;
          ev.preventDefault();
          curRot = startRot + d;
          wheel.style.transform = `rotate(${curRot.toFixed(1)}deg)`;
          svg.querySelectorAll(".cof-lbl").forEach((lbl) => {
            lbl.style.transform = `rotate(${(-curRot).toFixed(1)}deg)`;
          });
        };

        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          svg.classList.remove("cof-dragging");
          if (!moving) return;
          const snapped = Math.round(curRot / 30) * 30;
          const newIdx = (((-Math.round(snapped / 30)) % 12) + 12) % 12;
          S.cofRotDeg = snapped;
          S.cofIdx = newIdx;
          haptic();
          wheel.style.transform = `rotate(${snapped}deg)`;
          svg.querySelectorAll(".cof-lbl").forEach((lbl) => {
            lbl.style.transform = `rotate(${-snapped}deg)`;
          });
          clearTimeout(_cofAnimTimer);
          _cofAnimTimer = setTimeout(() => {
            renderStudioCof();
            const ci = SE.getKeyDegrees(S.cofIdx, S.cofMinor);
            if (ci?.degrees?.[0]?.chord) SE.strumChord(ci.degrees[0].chord, 0);
          }, 200);
        };

        window.addEventListener("pointermove", onMove, { passive: false });
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      });
    }

    wrap.querySelectorAll(".cof-seg").forEach((g) => {
      g.addEventListener("click", () => {
        if (dragged) return;
        haptic();
        rotateStudioCofTo(Number(g.dataset.cofIdx), g.dataset.cofMin === "1", true);
      });
    });

    const grid = $("stCofDegGrid");
    grid.innerHTML = "";
    (info.degrees || []).forEach((d) => {
      const card = document.createElement("div");
      card.className = `sb-deg-card grp-${d.group}`;
      card.innerHTML = `
        <span class="sb-deg-roman">${esc(d.roman)}</span>
        <span class="sb-deg-chord">${esc(formatChordDisplay(d.chord))}</span>
        <span class="sb-deg-7th">${esc(formatChordDisplay(d.seventh))}</span>
        <span class="sb-deg-role">${esc(d.role)}</span>
        <button type="button" class="sb-deg-diag-btn" data-diag="1">Ver</button>
      `;
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-diag]")) {
          e.stopPropagation();
          showChordPopup(d.chord);
          return;
        }
        haptic();
        SE.strumChord(d.chord, 0);
      });
      grid.appendChild(card);
    });
    // 8th balanced symmetry card: Relative Major / Minor quick toggle (completes clean 4x2 grid)
    const relCard = document.createElement("div");
    relCard.className = "sb-deg-card";
    relCard.style.borderStyle = "dashed";
    const relShort = String(info.relativeTitle || "").split(" ")[0] || (S.cofMinor ? "Mayor" : "Menor");
    relCard.innerHTML = `
      <span class="sb-deg-roman" style="color:var(--accent);">RELATIVA</span>
      <span class="sb-deg-chord">${esc(formatChordDisplay(relShort))}</span>
      <span class="sb-deg-7th">${S.cofMinor ? "Mayor" : "Menor"}</span>
      <span class="sb-deg-role">Cambiar</span>
      <button type="button" class="sb-deg-diag-btn" style="background:color-mix(in srgb,var(--accent) 18%,var(--s1));border-color:var(--accent);color:var(--accent);">Alternar</button>
    `;
    relCard.addEventListener("click", () => {
      haptic();
      rotateStudioCofTo(S.cofIdx, !S.cofMinor, true);
    });
    grid.appendChild(relCard);

    const progList = $("stCofProgList");
    progList.innerHTML = "";
    (info.progressions || []).forEach((pr) => {
      const row = document.createElement("div");
      row.className = "sb-prog-card";
      row.innerHTML = `
        <div style="min-width:0;">
          <div style="font-size:12.5px;font-weight:800;color:var(--fg);">${esc(pr.name)} <span style="color:var(--muted);font-weight:700;">(${esc(pr.numerals)})</span></div>
          <div class="sb-prog-chords">${esc(pr.chords.map((c) => formatChordDisplay(c)).join("  –  "))}</div>
        </div>
        <button type="button" class="sb-prog-play-btn">▷ Oír</button>
      `;
      row.querySelector("button").onclick = () => {
        haptic();
        SE.playChordProgression(pr.chords);
        toast(`Tocando: ${pr.chords.join(" – ")}`);
      };
      progList.appendChild(row);
    });
  }

  function initStudio() {
    studioReady = true;
    $("stDictModeBtn").onclick = () => { S.stDictShowNotes = !S.stDictShowNotes; haptic(); renderStudioDict(); };
    $("stDictHandBtn").onclick = () => { S.stDictLeftHanded = !S.stDictLeftHanded; haptic(); renderStudioDict(); };
    $("stDictBassToggle").onclick = () => { S.stDictBassOpen = !S.stDictBassOpen; haptic(); renderStudioDict(); };
    document.querySelectorAll("#stDictVoicingModes .sb-mode-pill").forEach((b) => {
      b.onclick = () => { S.stDictVoicingMode = b.dataset.vtype; S.stDictVoicing = 0; haptic(); renderStudioDict(); };
    });
    $("stDictPrevPos").onclick = () => { S.stDictVoicing--; haptic(); renderStudioDict(); };
    $("stDictNextPos").onclick = () => { S.stDictVoicing++; haptic(); renderStudioDict(); };
    const playDictChord = (arpeggio) => {
      haptic();
      const dInst = S.stInst || "guitar";
      const sym = S.stDictRoot + S.stDictQual + (S.stDictBass >= 0 ? "/" + SE.DICT_ROOTS[S.stDictBass] : "");
      if (dInst === "guitar") SE.strumChord(sym, S.stDictVoicing, { voicing: S.stDictVoicingsCache[S.stDictVoicing], arpeggio });
      else SE.playInstrumentChord(sym, dInst, S.stDictVoicing);
    };
    $("stDictStrum").onclick = () => playDictChord(false);
    $("stDictArp").onclick = () => playDictChord(true);
    (() => {
      let sx = 0, sy = 0;
      const w = $("stDictSvgWrap");
      w.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; });
      w.addEventListener("pointerup", (e) => {
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.abs(dx) > 42 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          S.stDictVoicing += dx < 0 ? 1 : -1;
          haptic();
          renderStudioDict();
        }
      });
    })();

    $("stCofToScaleBtn").onclick = () => {
      const info = SE.getKeyDegrees(S.cofIdx, S.cofMinor);
      const pc = S.cofMinor ? info.item.minPc : info.item.majPc;
      S.stScaleRoot = SE.SHARPS[((pc % 12) + 12) % 12] || "C";
      S.stScaleId = S.cofMinor ? "nat_min" : "major";
      $("stScaleSel").value = S.stScaleId;
      haptic();
      renderStudioScale();
      setStudioTab("scales");
    };

    $("stScaleSel").innerHTML = SE.SCALE_DEFS.map((sc) => `<option value="${sc.id}">${esc(sc.name)}</option>`).join("");
    $("stScaleSel").value = S.stScaleId;
    $("stScaleSel").onchange = () => { S.stScaleId = $("stScaleSel").value; renderStudioScale(); };
    $("stScaleLblBtn").onclick = () => { S.stScaleIntervals = !S.stScaleIntervals; renderStudioScale(); };
    $("stScalePlay").onclick = () => SE.playInstrumentScale(S.stScaleRoot, S.stScaleId, S.stInst);

    // Tuner UI
    const iSel = $("stTunerInst"), mSel = $("stTunerMode"), a4Btn = $("stTunerA4Btn");
    const A4_OPTS = [440, 432, 442, 444];
    S.tunerA4 = Number(localStorage.getItem("ls_tuner_a4_v1") || 440) || 440;
    if (a4Btn) {
      a4Btn.textContent = `${S.tunerA4}Hz`;
      a4Btn.onclick = () => {
        const idx = A4_OPTS.indexOf(S.tunerA4);
        S.tunerA4 = A4_OPTS[(idx + 1) % A4_OPTS.length];
        try { localStorage.setItem("ls_tuner_a4_v1", String(S.tunerA4)); } catch (_) {}
        a4Btn.textContent = `${S.tunerA4}Hz`;
        drawStrs();
        toast(`Calibración A4 = ${S.tunerA4} Hz`);
      };
    }
    iSel.innerHTML = SE.TUNER_INSTRUMENTS.map((ins) => `<option value="${ins.id}">${esc(ins.name)}</option>`).join("");
    const drawStrs = () => {
      const m = SE.getTunerMode(mSel.value);
      const midis = Array.isArray(m?.notes) ? m.notes : [];
      $("stTunerStrings").innerHTML = midis.map((midi, sidx) => {
        const nl = SE.midiToNoteLabel(midi, !!m?.useFlats);
        const lbl = typeof nl === "object" ? (nl.full || nl.name) : String(nl);
        const hz = SE.midiToFreq(midi, S.tunerA4 || 440);
        return `<button type="button" class="os-btn os-btn-sm os-tuner-str-btn" data-sidx="${sidx}" data-hz="${hz.toFixed(2)}">${esc(lbl)}</button>`;
      }).join("") || `<span class="os-muted" style="font-size:12px;">Cromático libre (todas las notas)</span>`;
      $("stTunerStrings").querySelectorAll("[data-hz]").forEach((b) => b.onclick = () => SE.playReferenceTone(Number(b.dataset.hz)));
    };
    const fillM = () => {
      const modes = SE.TUNER_MODES.filter((m) => m.instrumentId === iSel.value);
      mSel.innerHTML = modes.map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join("");
      drawStrs();
    };
    iSel.onchange = fillM; mSel.onchange = drawStrs; fillM();
    $("stTunerLeds").innerHTML = Array.from({ length: 15 }, (_, i) => `<div class="os-tuner-led" data-li="${i}"></div>`).join("");
    $("stTunerStrobeBtn").onclick = () => {
      S.tunerStrobe = !S.tunerStrobe;
      $("stTunerStrobe").classList.toggle("hidden", !S.tunerStrobe);
      $("stTunerStrobeBtn").classList.toggle("os-btn-primary", S.tunerStrobe);
    };
    $("stTunerToggle").onclick = toggleTuner;

    renderStudioDict();
    renderStudioScale();
    renderStudioCof();
  }

  let tunerFreqRing = [];
  let tunerSmoothCents = 0;
  let tunerLastMidi = null;
  let tunerLastValidTs = 0;
  let tunerHoldTimer = 0;

  function setTunerMicMeter(rms) {
    const fill = $("stTunerMeterFill");
    if (!fill) return;
    const pct = rms > 0 ? Math.min(100, Math.round(Math.pow(Math.min(1, rms * 11), 0.65) * 100)) : 0;
    fill.style.width = `${pct}%`;
  }

  function resetTunerVisuals() {
    clearTimeout(tunerHoldTimer);
    tunerFreqRing = [];
    tunerLastMidi = null;
    tunerLastValidTs = 0;
    const noteEl = $("stTunerNote");
    const freqEl = $("stTunerFreq");
    const guideEl = $("stTunerGuide");
    const needleEl = $("stTunerNeedle");
    if (noteEl) { noteEl.textContent = "—"; noteEl.style.color = "var(--fg)"; noteEl.classList.remove("holding"); }
    if (freqEl) freqEl.textContent = S.tunerRunning ? "Escuchando..." : "0.0 cents · — Hz";
    if (guideEl) { guideEl.textContent = S.tunerRunning ? "Tocá una cuerda..." : "Activá el micrófono o tocá una cuerda"; guideEl.className = "os-tuner-guide"; }
    if (needleEl) { needleEl.style.left = "50%"; needleEl.className = "os-tuner-needle"; }
    $("stTunerLeds")?.querySelectorAll(".os-tuner-led").forEach((l) => { l.className = "os-tuner-led"; });
    $("stTunerStrings")?.querySelectorAll(".os-tuner-str-btn").forEach((b) => { b.classList.remove("active", "in-tune"); });
    setTunerMicMeter(0);
  }

  function updateTunerDisp(freq, rms = 0) {
    if (rms !== undefined) setTunerMicMeter(Number(rms) || 0);
    const now = performance.now();
    if (!freq || freq < 25 || freq > 1900) {
      // Smooth hold for 750ms before wiping to "—" so pluck transients never flicker!
      if (tunerLastValidTs && (now - tunerLastValidTs) < 750) {
        $("stTunerNote")?.classList.add("holding");
        return;
      }
      resetTunerVisuals();
      if (rms) setTunerMicMeter(Number(rms) || 0);
      return;
    }

    // 5-frame rolling median filter rejects pick clicks & single-frame octave spikes
    tunerFreqRing.push(freq);
    if (tunerFreqRing.length > 5) tunerFreqRing.shift();
    const sorted = [...tunerFreqRing].sort((a, b) => a - b);
    const medFreq = sorted[Math.floor(sorted.length / 2)];
    // Reject if latest frame is wildly outside median (unless 3+ consecutive frames agree)
    const ratio = freq / medFreq;
    const stableFreq = (ratio > 0.92 && ratio < 1.08) ? (0.45 * freq + 0.55 * medFreq) : medFreq;

    const modeId = $("stTunerMode")?.value || "chromatic";
    const info = SE.freqToPitchInfo(stableFreq, S.tunerA4 || 440, modeId);
    if (!info) return;

    tunerLastValidTs = now;
    clearTimeout(tunerHoldTimer);
    tunerHoldTimer = setTimeout(() => {
      if (S.tunerRunning && (performance.now() - tunerLastValidTs) >= 740) resetTunerVisuals();
    }, 780);

    // Smooth cents with EMA (instant snap when switching note/string)
    if (tunerLastMidi !== info.midi || Math.abs(info.cents - tunerSmoothCents) > 35) {
      tunerSmoothCents = info.cents;
      tunerLastMidi = info.midi;
    } else {
      tunerSmoothCents = tunerSmoothCents * 0.62 + info.cents * 0.38;
    }
    const c = tunerSmoothCents;
    const inTune = Math.abs(c) <= 4.5;
    const isLow = c < -4.5;

    const noteEl = $("stTunerNote");
    noteEl.classList.remove("holding");
    noteEl.textContent = info.note + info.octave;
    noteEl.style.color = inTune ? "var(--ok)" : "var(--fg)";

    const guideEl = $("stTunerGuide");
    if (guideEl) {
      if (inTune) { guideEl.textContent = "✓ Afinado"; guideEl.className = "os-tuner-guide ok"; }
      else if (isLow) { guideEl.textContent = "♭ Bajo · Subí la cuerda"; guideEl.className = "os-tuner-guide low"; }
      else { guideEl.textContent = "♯ Alto · Bajá la cuerda"; guideEl.className = "os-tuner-guide hi"; }
    }

    $("stTunerFreq").textContent = `${c >= 0 ? "+" : ""}${c.toFixed(1)} cents · ${stableFreq.toFixed(1)} Hz`;

    const needleEl = $("stTunerNeedle");
    if (needleEl) {
      const pct = Math.max(2, Math.min(98, 50 + (c / 50) * 48));
      needleEl.style.left = `${pct.toFixed(1)}%`;
      needleEl.className = "os-tuner-needle active " + (inTune ? "ok" : (isLow ? "low" : "hi"));
    }

    const idx = Math.max(0, Math.min(14, Math.round(7 + (c / 50) * 7)));
    $("stTunerLeds").querySelectorAll(".os-tuner-led").forEach((l, i) => {
      l.className = "os-tuner-led";
      if (i === idx) l.classList.add(inTune ? "on-ok" : (isLow ? "on-low" : "on-hi"));
      else if (inTune && (i === 6 || i === 8)) l.classList.add("on-ok");
    });

    $("stTunerStrings")?.querySelectorAll(".os-tuner-str-btn").forEach((b) => {
      const match = info.stringIdx >= 0 && Number(b.dataset.sidx) === info.stringIdx;
      b.classList.toggle("active", match && !inTune);
      b.classList.toggle("in-tune", match && inTune);
    });

    if (S.tunerStrobe) {
      S.strobePhase = (S.strobePhase + c * 0.45) % 36;
      $("stTunerStrobe").style.backgroundPosition = `${S.strobePhase.toFixed(1)}px 0`;
    }
  }

  window.__onNativeTunerStatus = (status, msg) => {
    if (status === "started") {
      S.tunerRunning = true;
      if ($("stTunerToggle")) $("stTunerToggle").innerHTML = `${ico("stop")} Detener afinador`;
      if ($("stTunerGuide") && !tunerLastValidTs) $("stTunerGuide").textContent = "Tocá una cuerda...";
      if ($("stTunerFreq") && !tunerLastValidTs) $("stTunerFreq").textContent = "Escuchando...";
      return;
    }
    if (status === "paused") {
      stopTuner(false);
      return;
    }
    if (status === "error") {
      stopTuner(false);
      toast(msg || "No se pudo abrir el micrófono. Revisá el permiso en Ajustes.", true);
    }
  };

  window.__onNativeTunerPitch = (freq, clarity, rms) => {
    if (!S.tunerRunning) return;
    const f = Number(freq) || 0;
    const cl = clarity !== undefined ? Number(clarity) : 1;
    const lvl = rms !== undefined ? Number(rms) : 0;
    if (f <= 0 || cl < 0.68) return updateTunerDisp(0, lvl);
    updateTunerDisp(f, lvl);
  };

  function stopTuner(notifyNative = true) {
    S.tunerRunning = false;
    cancelAnimationFrame(S.tunerRaf);
    clearTimeout(tunerHoldTimer);
    if (notifyNative && HAS_ANDROID && typeof ANDROID.stopNativeTuner === "function") { try { ANDROID.stopNativeTuner(); } catch (_) {} }
    if (S.tunerStream) { S.tunerStream.getTracks().forEach((t) => t.stop()); S.tunerStream = null; }
    if (S.tunerCtx) { try { S.tunerCtx.close(); } catch (_) {} S.tunerCtx = null; }
    if ($("stTunerToggle")) $("stTunerToggle").innerHTML = `${ico("mic")} Activar micrófono`;
    if (studioReady) resetTunerVisuals();
  }

  async function toggleTuner() {
    if (S.tunerRunning) return stopTuner(true);
    S.tunerRunning = true;
    tunerFreqRing = [];
    tunerLastMidi = null;
    tunerLastValidTs = 0;
    $("stTunerToggle").innerHTML = `${ico("stop")} Detener afinador`;
    if ($("stTunerGuide")) { $("stTunerGuide").textContent = "Iniciando micrófono..."; $("stTunerGuide").className = "os-tuner-guide"; }
    if ($("stTunerFreq")) $("stTunerFreq").textContent = "Escuchando...";
    if (HAS_ANDROID && typeof ANDROID.startNativeTuner === "function") {
      try { ANDROID.startNativeTuner(); return; } catch (_) {}
    }
    try {
      S.tunerStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      S.tunerCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (S.tunerCtx.state === "suspended") await S.tunerCtx.resume();
      const src = S.tunerCtx.createMediaStreamSource(S.tunerStream);
      const an = S.tunerCtx.createAnalyser();
      an.fftSize = 4096;
      an.smoothingTimeConstant = 0;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      if ($("stTunerGuide")) $("stTunerGuide").textContent = "Tocá una cuerda...";
      let lastAnalysis = 0;
      const loop = (ts) => {
        if (!S.tunerRunning) return;
        if (ts - lastAnalysis >= 40) {
          lastAnalysis = ts;
          an.getFloatTimeDomainData(buf);
          const r = SE.detectPitchYin(buf, S.tunerCtx.sampleRate);
          updateTunerDisp(r && r.clarity >= 0.70 ? r.freq : 0, r?.rms || 0);
        }
        S.tunerRaf = requestAnimationFrame(loop);
      };
      S.tunerRaf = requestAnimationFrame(loop);
    } catch (_) {
      stopTuner(false);
      toast("Permiso de micrófono requerido", true);
    }
  }

  /* ==================== PAGE 5: AJUSTES, PERFIL, FOTO/AVATARES, PERSONALIZACIÓN & OTA ==================== */
  function renderSettings() {
    const u = CL?.getUser?.() || { displayName: "Músico", username: "musico", instrument: "Guitarra", role: "member" };
    const isFb = CL?.isFirebaseActive?.();
    const team = getActiveTeam();
    const mc = (team.members || []).length || 1;
    applyAvatarEl($("setAvatar"), u, u.displayName || "LS");
    $("setName").textContent = u.displayName || "Músico";
    $("setHandlePill").textContent = u.username || "musico";
    $("setTeamName").textContent = team.name;
    $("setTeamMembers").textContent = `${mc} ${mc === 1 ? "Miembro" : "Miembros"}`;
    const stAv = $("setTeamInitials");
    if (stAv) {
      stAv.style.background = team.avatarColor || "linear-gradient(135deg,#eab308,#ca8a04)";
      stAv.style.color = "#fff";
      stAv.innerHTML = groupAvatarInner(team, 36);
    }
    $("setCloudBadge").textContent = isFb ? "NUBE" : "LOCAL";
    $("setCloudBadge").style.color = isFb ? "var(--ok)" : "var(--muted)";
    $("setCloudSub").textContent = isFb ? (u.email || "Conectado a live-stage-e29de") : "live-stage-e29de · Correo, contraseña o respaldo";
    $("setRoleLabel").textContent = u.role === "admin" ? "PROPIETARIO" : "MIEMBRO";
    if ($("setGoogleTitle")) {
      $("setGoogleTitle").textContent = isFb ? "Cuenta vinculada en la nube" : "Respaldo y Sincronización";
      $("setGoogleSub").textContent = isFb
        ? `${u.email || u.displayName} · Tus canciones y eventos están listos para sincronizar`
        : "Vinculá tu cuenta de Google para guardar canciones, eventos y grupos en la nube";
      $("btnSettingsLinkGoogle").classList.toggle("hidden", !!isFb);
      $("setGoogleQuickRow").classList.toggle("hidden", !isFb);
    }
  }

  $("btnSettingsLinkGoogle")?.addEventListener("click", async () => {
    try {
      const r = await CL.signInWithGoogle();
      if (r?.pendingNative) {
        toast("Elegí tu cuenta de Google...");
        return;
      }
      renderSettings();
      renderHome();
      toast("✓ Cuenta de Google vinculada");
    } catch (e) {
      if (e?.message) toast(e.message, true);
      openCloudAccountModal();
    }
  });
  $("btnSettingsQuickBackup")?.addEventListener("click", async () => {
    try {
      toast("Guardando datos en la nube...");
      const r = await CL.backupAllSongsToCloud(S.songs, S.events);
      toast(`✓ Datos guardados (${r.songCount} canciones y eventos)`);
    } catch (e) { toast(e.message, true); }
  });
  $("btnSettingsQuickRestore")?.addEventListener("click", async () => {
    try {
      toast("Restaurando datos desde tu cuenta...");
      const r = await CL.restoreAllSongsFromCloud();
      const added = mergeSongs(r.songs);
      if (r.setlists?.length) {
        const names = new Set(S.events.map((x) => x.name));
        r.setlists.forEach((sl) => { if (sl?.name && !names.has(sl.name)) S.events.push({ id: sl.id || "ev_" + Date.now(), name: sl.name, date: sl.date || "", time: sl.time || "19:00", songIds: sl.songIds || [] }); });
        persistEvents();
      }
      renderSongsList(); renderEvents(); renderHome();
      toast(`✓ Datos restaurados (+${added} canciones nuevas)`);
    } catch (e) { toast(e.message, true); }
  });

  $("swDarkMode").addEventListener("click", () => { prefs.darkMode = !prefs.darkMode; applyPrefs(); });
  $("swNotifs").addEventListener("click", () => { prefs.notifs = !prefs.notifs; applyPrefs(); });
  $("swUiCompact").addEventListener("click", () => { prefs.uiCompact = !prefs.uiCompact; applyPrefs(); });
  $("rowChordStyle").addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="csCl">✕</button><strong>Estilo de acordes</strong><span></span></div>
      <div class="os-group">
        ${[["pill", "Píldora (con borde y tinte)"], ["solid", "Sólido (relleno de alto contraste)"], ["minimal", "Limpio (solo texto en color)"]].map(([id, lbl]) => `
          <button type="button" class="os-row-item" data-pcs="${id}"><span>${esc(lbl)}</span><span style="color:var(--accent);font-weight:800;">${(prefs.chordStyle || "pill") === id ? "✓" : ""}</span></button>
        `).join("")}
      </div>
    `, (box) => {
      box.querySelector("#csCl").onclick = closeModal;
      box.querySelectorAll("[data-pcs]").forEach((b) => b.onclick = () => {
        prefs.chordStyle = b.dataset.pcs; applyPrefs(); closeModal();
        toast(`Estilo de acordes: ${CHORD_STYLE_LABELS[prefs.chordStyle]}`);
      });
    });
  });
  $("rowChordColor").addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="ccCl">✕</button><strong>Color de acordes</strong><span></span></div>
      <div class="os-group">
        ${CHORD_COLORS.map((c) => `
          <button type="button" class="os-row-item" data-pcc="${c.id}">
            <span class="os-row-left"><span style="width:18px;height:18px;border-radius:50%;background:${c.id};display:inline-block;"></span><span>${esc(c.label)}</span></span>
            <span style="color:var(--accent);font-weight:800;">${(prefs.chordColor || "#e14b5a") === c.id ? "✓" : ""}</span>
          </button>
        `).join("")}
      </div>
    `, (box) => {
      box.querySelector("#ccCl").onclick = closeModal;
      box.querySelectorAll("[data-pcc]").forEach((b) => b.onclick = () => {
        prefs.chordColor = b.dataset.pcc; applyPrefs(); closeModal();
      });
    });
  });
  $("rowChatWall").addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="cwCl">✕</button><strong>Fondo de chats</strong><span></span></div>
      <div class="os-group">
        ${CHAT_WALLS.map((w) => `
          <button type="button" class="os-row-item" data-pcw="${w.id}">
            <span>${esc(w.label)}</span>
            <span style="color:var(--accent);font-weight:800;">${(prefs.chatWall || "doodle") === w.id ? "✓" : ""}</span>
          </button>
        `).join("")}
      </div>
    `, (box) => {
      box.querySelector("#cwCl").onclick = closeModal;
      box.querySelectorAll("[data-pcw]").forEach((b) => b.onclick = () => {
        prefs.chatWall = b.dataset.pcw; applyPrefs(); closeModal();
      });
    });
  });

  /* ==================== DETALLES DEL EQUIPO (ONSTAGE SETTINGS HUB + SUB-SCREENS) ==================== */
  const LS_TEAM_META = "ls_team_meta_v1";
  const DEFAULT_WORSHIP_THEMES = [
    "REDENCIÓN", "NAVIDAD", "ORACIÓN", "ESPÍRITU SANTO", "LIBERTAD",
    "MISERICORDIA", "SALVACIÓN", "PODER", "ACCIÓN DE GRACIAS", "ESPERANZA",
    "AMOR", "CONFIANZA", "ALABANZA", "FE", "RESURRECCIÓN", "SANTIDAD",
    "ADORACIÓN", "GRACIA",
  ];
  function loadTeamMetaStore() {
    try { return JSON.parse(localStorage.getItem(LS_TEAM_META) || "{}") || {}; } catch { return {}; }
  }
  function saveTeamMetaStore(store) {
    try { localStorage.setItem(LS_TEAM_META, JSON.stringify(store)); } catch {}
  }
  function getTeamMeta(gid) {
    const store = loadTeamMetaStore();
    const cur = store[gid] || {};
    return {
      groupTemplates: Array.isArray(cur.groupTemplates) ? cur.groupTemplates : [
        { id: "gt_band", name: "Band", positions: ["Guitarra Eléctrica"] },
        { id: "gt_vocals", name: "Vocals", positions: ["Voz Principal"] },
      ],
      eventTemplates: Array.isArray(cur.eventTemplates) ? cur.eventTemplates : [],
      themes: Array.isArray(cur.themes) && cur.themes.length ? cur.themes : [...DEFAULT_WORSHIP_THEMES],
      customArtists: Array.isArray(cur.customArtists) ? cur.customArtists : [],
      hiddenArtists: Array.isArray(cur.hiddenArtists) ? cur.hiddenArtists : [],
    };
  }
  function setTeamMeta(gid, patch) {
    const store = loadTeamMetaStore();
    store[gid] = { ...getTeamMeta(gid), ...patch };
    saveTeamMetaStore(store);
  }
  function fmtBytesEs(bytes) {
    const b = Math.max(0, Number(bytes) || 0);
    if (b < 1024) return `${Math.round(b)} B`;
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1048576).toFixed(2)} MB`;
  }
  function openTeamSubOverlay({ title, closeIcon = "back", rightHtml = "", bodyHtml = "", onBind = null }) {
    $("tsOvTitle").textContent = title || "Equipo";
    const backBtn = $("tsOvBack");
    backBtn.style.background = closeIcon === "close" ? "var(--s1)" : "transparent";
    backBtn.innerHTML = closeIcon === "close"
      ? `<svg class="os-ico os-ico-sm" viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`
      : `<svg class="os-ico" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>`;
    $("tsOvRight").innerHTML = rightHtml;
    $("tsScreenBody").innerHTML = bodyHtml;
    openElAnim($("ovTeamSub"));
    if (typeof onBind === "function") onBind($("tsScreenBody"), $("tsOvRight"));
  }
  $("tsOvBack")?.addEventListener("click", () => closeElAnim($("ovTeamSub")));

  const GROUP_COLORS = ["#d4a514", "#1d9bf0", "#10b981", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#06b6d4", "#64748b", "#111827"];
  const GROUP_ICONS = [
    { id: "", label: "Iniciales", svg: "" },
    { id: "cross", label: "Cruz", svg: '<path d="M12 3v18M6 9h12" stroke-width="2.6"/>' },
    { id: "guitar", label: "Guitarra", svg: '<path d="M19 3l2 2-6 6"/><circle cx="9" cy="15" r="5"/><circle cx="9" cy="15" r="1.4"/><path d="M13 11l2 2"/>' },
    { id: "mic", label: "Micrófono", svg: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>' },
    { id: "piano", label: "Piano", svg: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v9M12 5v9M16 5v9M6.5 5v6M10.5 5v6M14.5 5v6"/>' },
    { id: "drum", label: "Batería", svg: '<ellipse cx="12" cy="9" rx="8" ry="3"/><path d="M4 9v7c0 1.7 3.6 3 8 3s8-1.3 8-3V9M7 3l3 5M17 3l-3 5"/>' },
    { id: "note", label: "Música", svg: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
    { id: "dove", label: "Paloma", svg: '<path d="M3 13c4 0 6-2 8-6 1 3 3 5 7 5l3-2-1 4c-2 4-6 6-11 6l-3 2 1-4c-2-1-3-3-4-5z"/>' },
    { id: "flame", label: "Fuego", svg: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8 0 4 3 7 7 7z"/>' },
    { id: "heart", label: "Corazón", svg: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/>' },
  ];
  function groupAvatarInner(g, size = 96) {
    if (g?.avatarPhoto) return `<img src="${esc(g.avatarPhoto)}" alt="" style="width:100%;height:100%;object-fit:cover;">`;
    const ic = GROUP_ICONS.find((x) => x.id && x.id === g?.avatarIcon);
    if (ic) return `<svg viewBox="0 0 24 24" width="${Math.round(size * 0.5)}" height="${Math.round(size * 0.5)}" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ic.svg}</svg>`;
    return esc(initials(g?.name || "GR"));
  }

  function openTeamRenameSub(g) {
    let draft = { name: g.name || "", color: g.avatarColor || "#d4a514", icon: g.avatarIcon || "", photo: g.avatarPhoto || "" };
    const preview = () => groupAvatarInner({ name: draft.name, avatarIcon: draft.icon, avatarPhoto: draft.photo });
    openTeamSubOverlay({
      title: "Nombre del Equipo",
      rightHtml: `<button type="button" class="os-btn os-btn-sm os-btn-primary" id="tsRenameSave" style="border-radius:999px;padding:0 16px;">Guardar</button>`,
      bodyHtml: `
        <div class="td-clear-inp-wrap" style="margin-top:6px;">
          <input type="text" id="tsRenameInp" value="${esc(g.name || "")}" maxlength="48" placeholder="Nombre del equipo">
          <button type="button" class="td-tpl-iconbtn" id="tsRenameClr" aria-label="Limpiar">⊗</button>
        </div>
        <div class="gi-hero-center" style="padding-top:14px;">
          <div class="gi-big-avatar" id="tsAvPrev" style="background:${draft.color};">${preview()}</div>
          <div class="os-row" style="gap:8px;">
            <button type="button" class="os-btn os-btn-sm" id="tsAvPhotoBtn">📷 Foto personalizada</button>
            <button type="button" class="os-btn os-btn-sm" id="tsAvPhotoClr">Quitar foto</button>
          </div>
          <input type="file" id="tsAvFile" accept="image/*" class="hidden">
        </div>
        <div class="td-sec-head">Plantillas</div>
        <div class="td-ico-grid" id="tsIcoGrid">
          ${GROUP_ICONS.map((ic) => `<button type="button" class="td-ico-opt ${draft.icon === ic.id && !draft.photo ? "active" : ""}" data-gico="${ic.id}" title="${esc(ic.label)}">
            ${ic.svg ? `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ic.svg}</svg>` : `<strong style="font-size:13px;">Aa</strong>`}
            <span>${esc(ic.label)}</span></button>`).join("")}
        </div>
        <div class="td-sec-head">Color</div>
        <div class="td-color-row" id="tsColRow">
          ${GROUP_COLORS.map((c) => `<button type="button" class="td-color-dot ${draft.color === c ? "active" : ""}" data-gcol="${c}" style="background:${c};" aria-label="${c}"></button>`).join("")}
        </div>
      `,
      onBind: (body, right) => {
        const inp = body.querySelector("#tsRenameInp");
        const prev = body.querySelector("#tsAvPrev");
        const refresh = () => {
          prev.style.background = draft.color;
          prev.innerHTML = preview();
          body.querySelectorAll("[data-gico]").forEach((b) => b.classList.toggle("active", !draft.photo && b.dataset.gico === draft.icon));
          body.querySelectorAll("[data-gcol]").forEach((b) => b.classList.toggle("active", b.dataset.gcol === draft.color));
        };
        inp.addEventListener("input", () => { draft.name = inp.value; refresh(); });
        body.querySelector("#tsRenameClr").onclick = () => { inp.value = ""; draft.name = ""; inp.focus(); refresh(); };
        body.querySelectorAll("[data-gico]").forEach((b) => b.onclick = () => { draft.icon = b.dataset.gico; draft.photo = ""; haptic(); refresh(); });
        body.querySelectorAll("[data-gcol]").forEach((b) => b.onclick = () => { draft.color = b.dataset.gcol; haptic(); refresh(); });
        const file = body.querySelector("#tsAvFile");
        body.querySelector("#tsAvPhotoBtn").onclick = () => file.click();
        body.querySelector("#tsAvPhotoClr").onclick = () => { draft.photo = ""; refresh(); };
        file.onchange = () => {
          const f = file.files?.[0];
          if (!f) return;
          const img = new Image();
          img.onload = () => {
            const s = 256, cv = document.createElement("canvas");
            cv.width = cv.height = s;
            const m = Math.min(img.width, img.height);
            cv.getContext("2d").drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, s, s);
            draft.photo = cv.toDataURL("image/jpeg", 0.82);
            URL.revokeObjectURL(img.src);
            refresh();
          };
          img.src = URL.createObjectURL(f);
        };
        const doSave = async () => {
          const val = inp.value.trim();
          if (val.length < 2) { toast("Ingresá un nombre de al menos 2 caracteres", true); return; }
          try {
            if (val !== g.name) await CL.renameGroup(g.id, val);
            await CL.setGroupAppearance(g.id, { color: draft.color, iconId: draft.icon, photoData: draft.photo });
            Object.assign(g, { name: val, avatarColor: draft.color, avatarIcon: draft.icon, avatarPhoto: draft.photo });
            await refreshSocialAndChats().catch(() => {});
            renderSettings(); renderHome(); renderTeamDetailsScreen();
            closeElAnim($("ovTeamSub"));
            toast("✓ Equipo actualizado");
          } catch (e) { toast(e.message || "No se pudo guardar", true); }
        };
        right.querySelector("#tsRenameSave").onclick = doSave;
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") doSave(); });
      },
    });
  }

  function openTeamInviteSub(g) {
    let chosenRole = "member";
    const openRolePicker = (onPicked) => {
      let tempRole = chosenRole;
      const roleOpts = [
        { id: "admin", label: "Administrador" },
        { id: "editor", label: "Editor" },
        { id: "scheduler", label: "Programador" },
        { id: "member", label: "Miembro" },
      ];
      openModal(`
        <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="trpCl">✕</button><strong>Cambiar Rol</strong><span></span></div>
        <div style="display:flex;flex-direction:column;gap:10px;margin-top:4px;">
          ${roleOpts.map((ro) => `
            <button type="button" class="td-role-radio ${tempRole === ro.id ? "active" : ""}" data-trp="${ro.id}">
              <span>${esc(ro.label)}</span>
              <span class="td-radio-dot">${tempRole === ro.id ? "✓" : ""}</span>
            </button>`).join("")}
        </div>
        <button type="button" class="os-btn os-btn-primary" id="trpSave" style="width:100%;height:48px;border-radius:14px;font-size:15.5px;margin-top:4px;">Guardar</button>
        <button type="button" id="trpViewPerms" style="background:transparent;border:none;color:var(--accent);font-size:14.5px;font-weight:700;padding:8px;cursor:pointer;text-align:center;">Ver Permisos de Roles ›</button>
      `, (mb) => {
        mb.querySelector("#trpCl").onclick = closeModal;
        mb.querySelectorAll("[data-trp]").forEach((b) => {
          b.onclick = () => {
            tempRole = b.dataset.trp;
            mb.querySelectorAll("[data-trp]").forEach((x) => {
              const on = x.dataset.trp === tempRole;
              x.classList.toggle("active", on);
              x.querySelector(".td-radio-dot").textContent = on ? "✓" : "";
            });
          };
        });
        mb.querySelector("#trpSave").onclick = () => {
          chosenRole = tempRole;
          closeModal();
          onPicked(chosenRole);
        };
        mb.querySelector("#trpViewPerms").onclick = () => { closeModal(); openRolesOverlay(); };
      });
    };

    openTeamSubOverlay({
      title: "Invitar",
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:14px;flex:1;">
          <div style="display:flex;flex-direction:column;gap:8px;">
            <label style="font-size:13.5px;font-weight:700;">Correo o nombre de usuario</label>
            <input type="text" class="os-input" id="tsInvTarget" placeholder="usuario_exacto o correo@ejemplo.com" autocomplete="off" autocapitalize="none" style="height:50px;border-radius:14px;font-size:15.5px;">
            <span class="os-muted" style="font-size:12px;">Por privacidad, se requiere el @usuario o correo exacto de la persona.</span>
          </div>
          <button type="button" class="gi-notif-card" id="tsInvRoleRow">
            <strong style="font-size:15px;">Cambiar permisos</strong>
            <span class="os-row" style="gap:6px;color:var(--muted);font-size:14.5px;">
              <span id="tsInvRoleLbl">${esc(roleLabelEs(chosenRole))}</span>
              <span style="font-size:18px;line-height:1;">›</span>
            </span>
          </button>
          <div id="tsInvFeedback" class="os-muted" style="font-size:13px;"></div>
          <div style="margin-top:auto;padding-top:20px;">
            <button type="button" class="os-btn os-btn-primary" id="tsInvSendBtn" style="width:100%;height:50px;border-radius:14px;font-size:16px;">Invitar</button>
          </div>
        </div>
      `,
      onBind: (body) => {
        const inp = body.querySelector("#tsInvTarget");
        const roleLbl = body.querySelector("#tsInvRoleLbl");
        const fb = body.querySelector("#tsInvFeedback");
        const btn = body.querySelector("#tsInvSendBtn");
        body.querySelector("#tsInvRoleRow").onclick = () => {
          openRolePicker((r) => { roleLbl.textContent = roleLabelEs(r); });
        };
        const memberUids = new Set([...(g.members || []), ...Object.keys(g.memberInfo || {})]);
        const sendInvite = async () => {
          const raw = (inp.value || "").trim();
          if (raw.length < 3) { toast("Ingresá un @usuario o correo exacto", true); return; }
          btn.disabled = true; btn.textContent = "Buscando...";
          fb.textContent = "";
          try {
            const matches = await CL.searchUsers(raw, { allowExactEmail: true });
            const target = matches[0];
            if (!target) {
              fb.style.color = "var(--danger)";
              fb.textContent = `No se encontró ninguna cuenta exacta para "${raw}". Verificá que esté escrito igual.`;
              btn.disabled = false; btn.textContent = "Invitar";
              return;
            }
            if (memberUids.has(target.uid)) {
              fb.style.color = "var(--muted)";
              fb.textContent = `${target.displayName} (@${target.username}) ya forma parte de este equipo.`;
              btn.disabled = false; btn.textContent = "Invitar";
              return;
            }
            await CL.inviteUserToGroup(g, target, chosenRole);
            haptic();
            toast(`✓ Invitación enviada a ${target.displayName} como ${roleLabelEs(chosenRole)}`);
            closeElAnim($("ovTeamSub"));
          } catch (e) {
            fb.style.color = "var(--danger)";
            fb.textContent = e.message || "No se pudo enviar la invitación";
            btn.disabled = false; btn.textContent = "Invitar";
          }
        };
        btn.onclick = sendInvite;
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") sendInvite(); });
        setTimeout(() => inp.focus(), 100);
      },
    });
  }

  function openGroupTemplatesSub(g) {
    const render = () => {
      const meta = getTeamMeta(g.id);
      const tpls = meta.groupTemplates || [];
      openTeamSubOverlay({
        title: "Plantillas de grupo",
        rightHtml: `<button type="button" id="tsGtNew" style="background:transparent;border:none;color:var(--accent);font-size:15px;font-weight:700;cursor:pointer;">＋ Nuevo</button>`,
        bodyHtml: tpls.length ? `
          <div class="td-tpl-grid">
            ${tpls.map((t) => `
              <div class="td-tpl-card" data-gtcard="${esc(t.id)}">
                <div class="td-tpl-top">
                  <button type="button" class="td-tpl-iconbtn" data-gtaddpos="${esc(t.id)}" title="Agregar posición">＋</button>
                  <button type="button" class="td-tpl-iconbtn" data-gtmenu="${esc(t.id)}" title="Opciones">⋮</button>
                </div>
                <div>
                  <strong style="display:block;font-size:16.5px;">${esc(t.name)}</strong>
                  <span class="os-muted" style="font-size:13px;">${(t.positions || []).length} ${(t.positions || []).length === 1 ? "posición" : "posiciones"}</span>
                </div>
              </div>`).join("")}
          </div>
        ` : `<div class="td-empty-box"><div style="font-size:44px;">👥</div><div style="font-size:16px;font-weight:700;">Aún no tenés plantillas de grupo</div></div>`,
        onBind: (body, right) => {
          right.querySelector("#tsGtNew").onclick = () => {
            openModal(`
              <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="gtnCl">✕</button><strong>Nueva plantilla de grupo</strong><span></span></div>
              <input type="text" class="os-input" id="gtnName" placeholder="Ej. Banda, Voces, Producción...">
              <input type="text" class="os-input" id="gtnPos" placeholder="Posiciones separadas por coma (Ej. Batería, Bajo, Guitarra)">
              <button type="button" class="os-btn os-btn-primary" id="gtnSave" style="width:100%;">Crear plantilla</button>
            `, (mb) => {
              mb.querySelector("#gtnCl").onclick = closeModal;
              mb.querySelector("#gtnSave").onclick = () => {
                const name = mb.querySelector("#gtnName").value.trim();
                if (!name) { toast("Ingresá un nombre", true); return; }
                const pos = mb.querySelector("#gtnPos").value.split(",").map((x) => x.trim()).filter(Boolean);
                const next = [...tpls, { id: "gt_" + Date.now().toString(36), name, positions: pos.length ? pos : ["Músico"] }];
                setTeamMeta(g.id, { groupTemplates: next });
                closeModal();
                render();
                toast(`✓ Plantilla "${name}" creada`);
              };
            });
          };
          body.querySelectorAll("[data-gtaddpos]").forEach((b) => {
            b.onclick = () => {
              const t = tpls.find((x) => x.id === b.dataset.gtaddpos);
              if (!t) return;
              openModal(`
                <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="gtpCl">✕</button><strong>Posiciones · ${esc(t.name)}</strong><span></span></div>
                <div class="os-group">
                  ${(t.positions || []).map((p, idx) => `<div class="os-row-item" style="cursor:default;"><span>${esc(p)}</span><button type="button" class="os-btn os-btn-sm os-btn-danger" data-delpos="${idx}">✕</button></div>`).join("") || `<div class="os-row-item os-muted">Sin posiciones</div>`}
                </div>
                <div class="os-row" style="gap:8px;">
                  <input type="text" class="os-input" id="gtpInp" placeholder="Ej. Piano, Voz 2, Bajo..." style="flex:1;">
                  <button type="button" class="os-btn os-btn-primary os-btn-sm" id="gtpAdd">Añadir</button>
                </div>
              `, (mb) => {
                mb.querySelector("#gtpCl").onclick = closeModal;
                mb.querySelector("#gtpAdd").onclick = () => {
                  const p = mb.querySelector("#gtpInp").value.trim();
                  if (!p) return;
                  t.positions = [...(t.positions || []), p];
                  setTeamMeta(g.id, { groupTemplates: tpls });
                  closeModal();
                  render();
                  toast(`✓ "${p}" añadida a ${t.name}`);
                };
                mb.querySelectorAll("[data-delpos]").forEach((db) => {
                  db.onclick = () => {
                    t.positions.splice(Number(db.dataset.delpos), 1);
                    setTeamMeta(g.id, { groupTemplates: tpls });
                    closeModal();
                    render();
                  };
                });
              });
            };
          });
          body.querySelectorAll("[data-gtmenu]").forEach((b) => {
            b.onclick = () => {
              const t = tpls.find((x) => x.id === b.dataset.gtmenu);
              if (!t) return;
              openModal(`
                <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="gtmCl">✕</button><strong>${esc(t.name)}</strong><span></span></div>
                <input type="text" class="os-input" id="gtmName" value="${esc(t.name)}">
                <button type="button" class="os-btn os-btn-primary" id="gtmSave" style="width:100%;">Guardar nombre</button>
                <button type="button" class="os-btn os-btn-danger" id="gtmDel" style="width:100%;">Eliminar plantilla</button>
              `, (mb) => {
                mb.querySelector("#gtmCl").onclick = closeModal;
                mb.querySelector("#gtmSave").onclick = () => {
                  const nm = mb.querySelector("#gtmName").value.trim();
                  if (!nm) return;
                  t.name = nm;
                  setTeamMeta(g.id, { groupTemplates: tpls });
                  closeModal();
                  render();
                };
                mb.querySelector("#gtmDel").onclick = () => {
                  setTeamMeta(g.id, { groupTemplates: tpls.filter((x) => x.id !== t.id) });
                  closeModal();
                  render();
                  toast("Plantilla eliminada");
                };
              });
            };
          });
        },
      });
    };
    render();
  }

  function openEventTemplatesSub(g) {
    const render = () => {
      const meta = getTeamMeta(g.id);
      const tpls = meta.eventTemplates || [];
      const openNew = () => {
        openModal(`
          <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="etnCl">✕</button><strong>Nueva plantilla de evento</strong><span></span></div>
          <input type="text" class="os-input" id="etnName" placeholder="Ej. Culto Domingo Mañana, Ensayo Jueves">
          <input type="time" class="os-input" id="etnTime" value="19:30">
          <textarea class="os-input" id="etnNotes" rows="2" placeholder="Orden o notas por defecto (opcional)" style="min-height:68px;resize:none;"></textarea>
          <button type="button" class="os-btn os-btn-primary" id="etnSave" style="width:100%;">Guardar plantilla</button>
        `, (mb) => {
          mb.querySelector("#etnCl").onclick = closeModal;
          mb.querySelector("#etnSave").onclick = () => {
            const name = mb.querySelector("#etnName").value.trim();
            if (!name) { toast("Ingresá un nombre para la plantilla", true); return; }
            const next = [...tpls, {
              id: "et_" + Date.now().toString(36),
              name,
              time: mb.querySelector("#etnTime").value || "19:30",
              notes: mb.querySelector("#etnNotes").value.trim(),
            }];
            setTeamMeta(g.id, { eventTemplates: next });
            closeModal();
            render();
            toast(`✓ Plantilla "${name}" creada`);
          };
        });
      };

      openTeamSubOverlay({
        title: "Plantillas de eventos",
        rightHtml: `<button type="button" id="tsEtNew" style="background:transparent;border:none;color:var(--accent);font-size:15px;font-weight:700;cursor:pointer;">＋ Nuevo</button>`,
        bodyHtml: tpls.length ? `
          <div class="gi-member-card">
            ${tpls.map((t) => `
              <div class="gi-member-row" style="cursor:default;">
                <div style="min-width:0;flex:1;">
                  <strong style="display:block;font-size:15.5px;">${esc(t.name)}</strong>
                  <span class="os-muted" style="font-size:12px;">Horario: ${esc(t.time || "19:30")}${t.notes ? ` · ${esc(t.notes)}` : ""}</span>
                </div>
                <div class="os-row" style="gap:6px;flex-shrink:0;">
                  <button type="button" class="os-btn os-btn-primary os-btn-sm" data-etuse="${esc(t.id)}">Usar</button>
                  <button type="button" class="os-btn os-btn-sm os-btn-danger" data-etdel="${esc(t.id)}">✕</button>
                </div>
              </div>`).join("")}
          </div>
        ` : `
          <div class="td-empty-box">
            <svg width="68" height="68" viewBox="0 0 64 64" fill="none" aria-hidden="true">
              <rect x="14" y="10" width="36" height="46" rx="10" fill="color-mix(in srgb, var(--accent) 22%, var(--s2))" stroke="var(--accent)" stroke-width="2.5"/>
              <rect x="24" y="6" width="16" height="8" rx="4" fill="var(--accent)"/>
              <line x1="22" y1="26" x2="42" y2="26" stroke="var(--fg)" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="22" y1="35" x2="38" y2="35" stroke="var(--fg)" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="22" y1="44" x2="34" y2="44" stroke="var(--fg)" stroke-width="2.5" stroke-linecap="round"/>
            </svg>
            <div style="font-size:16.5px;font-weight:700;line-height:1.35;">
              Aún no tenés plantillas,<br><button type="button" id="tsEtAddInline" style="background:transparent;border:none;color:var(--accent);font-size:16.5px;font-weight:800;cursor:pointer;padding:0;">añade una.</button>
            </div>
          </div>
        `,
        onBind: (body, right) => {
          right.querySelector("#tsEtNew").onclick = openNew;
          body.querySelector("#tsEtAddInline")?.addEventListener("click", openNew);
          body.querySelectorAll("[data-etuse]").forEach((b) => {
            b.onclick = () => {
              const t = tpls.find((x) => x.id === b.dataset.etuse);
              if (!t) return;
              const newEv = {
                id: "ev_" + Date.now().toString(36),
                name: t.name,
                title: t.name,
                date: new Date().toISOString().slice(0, 10),
                time: t.time || "19:30",
                groupId: g.id,
                songIds: [],
                notes: t.notes || "",
              };
              S.events.unshift(newEv);
              persistEvents();
              renderEvents();
              haptic();
              toast(`✓ Evento "${t.name}" creado desde plantilla`);
              closeElAnim($("ovTeamSub"));
              closeElAnim($("ovTeamDetails"));
              switchPage("events");
            };
          });
          body.querySelectorAll("[data-etdel]").forEach((b) => {
            b.onclick = () => {
              setTeamMeta(g.id, { eventTemplates: tpls.filter((x) => x.id !== b.dataset.etdel) });
              render();
              toast("Plantilla eliminada");
            };
          });
        },
      });
    };
    render();
  }

  function openManageThemesSub(g) {
    let q = "";
    const render = () => {
      const meta = getTeamMeta(g.id);
      const themes = meta.themes || [];
      const filtered = q ? themes.filter((t) => t.toLowerCase().includes(q.toLowerCase())) : themes;
      openTeamSubOverlay({
        title: "Gestionar Temas",
        closeIcon: "close",
        bodyHtml: `
          <div class="td-search-wrap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="search" id="tsThemeQ" placeholder="Buscar temas" value="${esc(q)}">
          </div>
          <button type="button" class="td-add-row" id="tsThemeAdd"><span>＋</span><span>Agregar nuevo tema</span></button>
          <div class="gi-member-card" id="tsThemeList">
            ${filtered.map((th) => `
              <div class="gi-member-row" style="cursor:default;">
                <span style="font-size:15px;font-weight:600;letter-spacing:0.03em;">${esc(th)}</span>
                <button type="button" class="td-tpl-iconbtn" data-thmenu="${esc(th)}">⋮</button>
              </div>`).join("") || `<div class="mp-info-row"><span class="os-muted">Sin resultados</span></div>`}
          </div>
        `,
        onBind: (body) => {
          const inp = body.querySelector("#tsThemeQ");
          inp.addEventListener("input", () => {
            q = inp.value;
            const list = body.querySelector("#tsThemeList");
            const cur = getTeamMeta(g.id).themes || [];
            const f = q ? cur.filter((t) => t.toLowerCase().includes(q.toLowerCase())) : cur;
            list.innerHTML = f.map((th) => `<div class="gi-member-row" style="cursor:default;"><span style="font-size:15px;font-weight:600;letter-spacing:0.03em;">${esc(th)}</span><button type="button" class="td-tpl-iconbtn" data-thmenu="${esc(th)}">⋮</button></div>`).join("") || `<div class="mp-info-row"><span class="os-muted">Sin resultados</span></div>`;
            bindMenu();
          });
          body.querySelector("#tsThemeAdd").onclick = () => {
            openModal(`
              <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="thaCl">✕</button><strong>Nuevo tema</strong><span></span></div>
              <input type="text" class="os-input" id="thaInp" placeholder="Ej. ADORACIÓN, PENTECOSTÉS, JÓVENES...">
              <button type="button" class="os-btn os-btn-primary" id="thaSave" style="width:100%;">Agregar</button>
            `, (mb) => {
              mb.querySelector("#thaCl").onclick = closeModal;
              mb.querySelector("#thaSave").onclick = () => {
                const v = mb.querySelector("#thaInp").value.trim().toUpperCase();
                if (!v) return;
                const cur = getTeamMeta(g.id).themes || [];
                if (!cur.includes(v)) setTeamMeta(g.id, { themes: [v, ...cur] });
                closeModal();
                render();
                toast(`✓ Tema "${v}" agregado`);
              };
            });
          };
          const bindMenu = () => {
            body.querySelectorAll("[data-thmenu]").forEach((b) => {
              b.onclick = () => {
                const th = b.dataset.thmenu;
                openModal(`
                  <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="thmCl">✕</button><strong>${esc(th)}</strong><span></span></div>
                  <input type="text" class="os-input" id="thmRen" value="${esc(th)}">
                  <button type="button" class="os-btn os-btn-primary" id="thmSave" style="width:100%;">Renombrar</button>
                  <button type="button" class="os-btn os-btn-danger" id="thmDel" style="width:100%;">Eliminar tema</button>
                `, (mb) => {
                  mb.querySelector("#thmCl").onclick = closeModal;
                  mb.querySelector("#thmSave").onclick = () => {
                    const nv = mb.querySelector("#thmRen").value.trim().toUpperCase();
                    if (!nv) return;
                    const cur = getTeamMeta(g.id).themes || [];
                    setTeamMeta(g.id, { themes: cur.map((x) => x === th ? nv : x) });
                    closeModal();
                    render();
                  };
                  mb.querySelector("#thmDel").onclick = () => {
                    const cur = getTeamMeta(g.id).themes || [];
                    setTeamMeta(g.id, { themes: cur.filter((x) => x !== th) });
                    closeModal();
                    render();
                    toast("Tema eliminado");
                  };
                });
              };
            });
          };
          bindMenu();
        },
      });
    };
    render();
  }

  function openManageArtistsSub(g) {
    let q = "";
    const getArtistsList = () => {
      const meta = getTeamMeta(g.id);
      const hidden = new Set(meta.hiddenArtists || []);
      const set = new Set(meta.customArtists || []);
      (S.songs || []).forEach((s) => {
        const a = String(s.artist || "").trim();
        if (a && !hidden.has(a)) set.add(a);
      });
      return Array.from(set).sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
    };
    const render = () => {
      const all = getArtistsList();
      const filtered = q ? all.filter((a) => a.toLowerCase().includes(q.toLowerCase())) : all;
      openTeamSubOverlay({
        title: "Gestionar Artistas",
        closeIcon: "close",
        bodyHtml: `
          <div class="td-search-wrap">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="search" id="tsArtQ" placeholder="Buscar un artista" value="${esc(q)}">
          </div>
          <button type="button" class="td-add-row" id="tsArtAdd"><span>＋</span><span>Añadir Nuevo Artista</span></button>
          <div class="gi-member-card" id="tsArtList">
            ${filtered.map((ar) => `
              <div class="gi-member-row" style="cursor:default;">
                <span style="font-size:15.5px;font-weight:500;">${esc(ar)}</span>
                <button type="button" class="td-tpl-iconbtn" data-armenu="${esc(ar)}">⋮</button>
              </div>`).join("") || `<div class="mp-info-row"><span class="os-muted">Sin artistas</span></div>`}
          </div>
        `,
        onBind: (body) => {
          const inp = body.querySelector("#tsArtQ");
          const bindMenu = () => {
            body.querySelectorAll("[data-armenu]").forEach((b) => {
              b.onclick = () => {
                const ar = b.dataset.armenu;
                const count = (S.songs || []).filter((s) => String(s.artist || "").trim() === ar).length;
                openModal(`
                  <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="armCl">✕</button><strong>${esc(ar)}</strong><span></span></div>
                  <div class="os-muted" style="font-size:12.5px;text-align:center;">${count} ${count === 1 ? "canción" : "canciones"} en tu biblioteca</div>
                  <button type="button" class="os-btn" id="armFilter" style="width:100%;">Ver canciones de ${esc(ar)}</button>
                  <input type="text" class="os-input" id="armRen" value="${esc(ar)}">
                  <button type="button" class="os-btn os-btn-primary" id="armSave" style="width:100%;">Renombrar en biblioteca</button>
                  <button type="button" class="os-btn os-btn-danger" id="armDel" style="width:100%;">Ocultar de la lista</button>
                `, (mb) => {
                  mb.querySelector("#armCl").onclick = closeModal;
                  mb.querySelector("#armFilter").onclick = () => {
                    closeModal();
                    closeElAnim($("ovTeamSub"));
                    closeElAnim($("ovTeamDetails"));
                    switchPage("songs");
                    if ($("osSongSearch")) { $("osSongSearch").value = ar; renderSongsList(); }
                  };
                  mb.querySelector("#armSave").onclick = () => {
                    const nv = mb.querySelector("#armRen").value.trim();
                    if (!nv || nv === ar) return;
                    let changed = 0;
                    (S.songs || []).forEach((s) => {
                      if (String(s.artist || "").trim() === ar) { s.artist = nv; changed++; }
                    });
                    if (changed) { persistSongs(); renderSongsList(); }
                    const meta = getTeamMeta(g.id);
                    const nextCustom = Array.from(new Set([...(meta.customArtists || []).filter((x) => x !== ar), nv]));
                    setTeamMeta(g.id, { customArtists: nextCustom });
                    closeModal();
                    render();
                    toast(`✓ Artista renombrado (${changed} canciones actualizadas)`);
                  };
                  mb.querySelector("#armDel").onclick = () => {
                    const meta = getTeamMeta(g.id);
                    setTeamMeta(g.id, {
                      customArtists: (meta.customArtists || []).filter((x) => x !== ar),
                      hiddenArtists: Array.from(new Set([...(meta.hiddenArtists || []), ar])),
                    });
                    closeModal();
                    render();
                    toast("Artista quitado de la lista");
                  };
                });
              };
            });
          };
          inp.addEventListener("input", () => {
            q = inp.value;
            const f = q ? getArtistsList().filter((a) => a.toLowerCase().includes(q.toLowerCase())) : getArtistsList();
            body.querySelector("#tsArtList").innerHTML = f.map((ar) => `<div class="gi-member-row" style="cursor:default;"><span style="font-size:15.5px;font-weight:500;">${esc(ar)}</span><button type="button" class="td-tpl-iconbtn" data-armenu="${esc(ar)}">⋮</button></div>`).join("") || `<div class="mp-info-row"><span class="os-muted">Sin resultados</span></div>`;
            bindMenu();
          });
          body.querySelector("#tsArtAdd").onclick = () => {
            openModal(`
              <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="araCl">✕</button><strong>Añadir Nuevo Artista</strong><span></span></div>
              <input type="text" class="os-input" id="araInp" placeholder="Nombre del artista o banda...">
              <button type="button" class="os-btn os-btn-primary" id="araSave" style="width:100%;">Añadir</button>
            `, (mb) => {
              mb.querySelector("#araCl").onclick = closeModal;
              mb.querySelector("#araSave").onclick = () => {
                const v = mb.querySelector("#araInp").value.trim();
                if (!v) return;
                const meta = getTeamMeta(g.id);
                setTeamMeta(g.id, {
                  customArtists: Array.from(new Set([...(meta.customArtists || []), v])),
                  hiddenArtists: (meta.hiddenArtists || []).filter((x) => x !== v),
                });
                closeModal();
                render();
                toast(`✓ Artista "${v}" añadido`);
              };
            });
          };
          bindMenu();
        },
      });
    };
    render();
  }

  let activeTeamDetailsId = null;
  let tdMemberSearchQ = "";

  function renderTeamDetailsScreen() {
    const g = S.groups.find((x) => x.id === activeTeamDetailsId) || getActiveTeam();
    if (!g) return;
    activeTeamDetailsId = g.id;
    const myUid = CL?.getUser?.()?.uid || "local_me";
    const myRole = getMyGroupRole(g);
    const isAdmin = myRole === "admin";
    const memberUids = Array.from(new Set([...(g.members || []), ...Object.keys(g.memberInfo || {})]));
    const filteredUids = memberUids.filter((uid) => {
      if (!tdMemberSearchQ) return true;
      const info = g.memberInfo?.[uid] || {};
      const hay = `${info.displayName || ""} ${info.username || ""} ${info.instrument || ""}`.toLowerCase();
      return hay.includes(tdMemberSearchQ.toLowerCase());
    });

    // Compute real storage usage (songs library + chat notes/attachments out of 100 MB)
    const songsBytes = new Blob([JSON.stringify(g.songs || []), JSON.stringify(S.songs || [])]).size;
    const chatBytes = new Blob([JSON.stringify(g.notes || [])]).size;
    const totalBytes = songsBytes + chatBytes;
    const maxBytes = 100 * 1024 * 1024;
    const songsPct = Math.max(1.5, Math.min(96, (songsBytes / maxBytes) * 100));
    const chatPct = Math.max(chatBytes > 0 ? 1 : 0, Math.min(96 - songsPct, (chatBytes / maxBytes) * 100));

    $("tdScreenBody").innerHTML = `
      <div class="td-sec-head">Nombre del Equipo</div>
      <div class="gi-member-card">
        <button type="button" class="gi-member-row" id="tdRenameRow">
          <strong style="font-size:15.5px;">Nombre</strong>
          <span class="os-row" style="gap:6px;color:var(--muted);font-size:15px;">
            <span>${esc(g.name)}</span>
            ${isAdmin ? `<span style="font-size:18px;line-height:1;">›</span>` : ""}
          </span>
        </button>
      </div>

      <div class="td-sec-head">Invitar</div>
      <div class="os-card" style="gap:12px;">
        <div style="font-size:14.5px;line-height:1.45;color:var(--fg);">
          Añadí compañeros compartiendo un enlace de invitación o el código de tu equipo.
        </div>
        <div class="td-code-box">
          <span class="td-code-val">${esc(g.inviteCode || "STAGE-2026")}</span>
          <button type="button" class="td-tpl-iconbtn" id="tdCopyCodeBtn" title="Copiar código" aria-label="Copiar código">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
        </div>
        <button type="button" class="td-link-btn" id="tdShareLinkBtn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          <span>Invitar mediante enlace</span>
        </button>
      </div>

      <div class="td-sec-head">
        <span>Miembros del equipo</span>
        <span class="td-count-pill">${memberUids.length}</span>
      </div>
      <div class="os-card" style="gap:10px;padding:12px;">
        <div class="td-search-wrap">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          <input type="search" id="tdMemSearch" placeholder="Buscar un miembro" value="${esc(tdMemberSearchQ)}">
        </div>
        <div id="tdMemList" style="display:flex;flex-direction:column;">
          ${filteredUids.map((uid) => {
            const info = g.memberInfo?.[uid] || { displayName: uid === myUid ? (CL.getUser()?.displayName || "Vos") : "Músico", username: "musico" };
            const isOwner = g.ownerUid === uid;
            const roleTxt = isOwner ? "Propietario" : roleLabelEs(CL.getGroupRole(g, uid));
            return `<button type="button" class="gi-member-row" style="padding:11px 6px;" data-tdmem="${esc(uid)}">
              <div class="os-row" style="gap:11px;min-width:0;flex:1;">
                ${avatarHtml(info, "os-avatar os-avatar-sm", info.displayName || info.username)}
                <strong style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(info.displayName || info.username)}${uid === myUid ? " (Tú)" : ""}</strong>
              </div>
              <span class="os-row" style="gap:6px;color:var(--muted);font-size:13.5px;flex-shrink:0;">
                <span>${esc(roleTxt)}</span>
                <span style="font-size:18px;line-height:1;">›</span>
              </span>
            </button>`;
          }).join("") || `<div class="os-muted" style="font-size:13px;padding:10px 6px;">Sin miembros que coincidan</div>`}
        </div>
        ${isAdmin ? `
          <button type="button" class="gi-member-row" id="tdInviteUserRow" style="padding:12px 6px 4px;border-top:1px solid var(--border);color:var(--accent);">
            <strong style="font-size:15px;line-height:1.35;">Invitar por correo o nombre de usuario</strong>
            <span style="font-size:18px;line-height:1;">›</span>
          </button>` : ""}
      </div>

      <div class="td-sec-head">Gestionar</div>
      <div class="gi-member-card">
        <button type="button" class="gi-member-row" id="tdRowGroupTpls">
          <span class="os-row" style="gap:12px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            <strong style="font-size:15.5px;font-weight:600;">Plantillas de grupo</strong>
          </span>
          <span class="os-muted" style="font-size:18px;">›</span>
        </button>
        <button type="button" class="gi-member-row" id="tdRowEventTpls">
          <span class="os-row" style="gap:12px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <strong style="font-size:15.5px;font-weight:600;">Plantillas de eventos</strong>
          </span>
          <span class="os-muted" style="font-size:18px;">›</span>
        </button>
        <button type="button" class="gi-member-row" id="tdRowThemes">
          <span class="os-row" style="gap:12px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
            <strong style="font-size:15.5px;font-weight:600;">Temas</strong>
          </span>
          <span class="os-muted" style="font-size:18px;">›</span>
        </button>
        <button type="button" class="gi-member-row" id="tdRowArtists">
          <span class="os-row" style="gap:12px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>
            <strong style="font-size:15.5px;font-weight:600;">Artistas</strong>
          </span>
          <span class="os-muted" style="font-size:18px;">›</span>
        </button>
        <button type="button" class="gi-member-row" id="tdRowShareLib">
          <span class="os-row" style="gap:12px;">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>
            <strong style="font-size:15.5px;font-weight:600;">Compartir Biblioteca de Canciones</strong>
          </span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--muted)" stroke-width="1.8"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
        </button>
      </div>

      <div class="td-sec-head">Almacenamiento</div>
      <div class="os-card" style="gap:12px;">
        <div class="os-row" style="gap:8px;color:var(--muted);font-size:14px;font-weight:600;">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="13" width="20" height="8" rx="2"/><path d="M5.45 5.11L2 13v0h20v0l-3.45-7.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>
          <span>Uso</span>
        </div>
        <div class="os-between" style="align-items:baseline;">
          <strong style="font-size:24px;font-weight:800;">${esc(fmtBytesEs(totalBytes))}</strong>
          <span class="os-muted" style="font-size:13.5px;">de 100.00 MB usado</span>
        </div>
        <div class="td-storage-bar">
          <div class="td-storage-seg songs" style="width:${songsPct.toFixed(1)}%;"></div>
          ${chatPct > 0 ? `<div class="td-storage-seg chat" style="width:${chatPct.toFixed(1)}%;"></div>` : ""}
        </div>
        <div class="os-row" style="gap:16px;flex-wrap:wrap;font-size:12.5px;color:var(--muted);">
          <span class="os-row" style="gap:6px;"><span class="td-legend-dot" style="background:#1d9bf0;"></span>Archivos de canciones (${esc(fmtBytesEs(songsBytes))})</span>
          <span class="os-row" style="gap:6px;"><span class="td-legend-dot" style="background:#9f3a3e;"></span>Archivos de chat (${esc(fmtBytesEs(chatBytes))})</span>
        </div>
      </div>
    `;

    const body = $("tdScreenBody");
    body.querySelector("#tdRenameRow")?.addEventListener("click", () => {
      if (!isAdmin) { toast("Solo un Administrador puede renombrar el equipo", true); return; }
      openTeamRenameSub(g);
    });
    body.querySelector("#tdCopyCodeBtn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(g.inviteCode || "").catch(() => {});
      haptic();
      toast(`Código ${g.inviteCode} copiado`);
    });
    body.querySelector("#tdShareLinkBtn")?.addEventListener("click", async () => {
      const shareUrl = `https://copperchain-labs.github.io/live-stage/?join=${encodeURIComponent(g.inviteCode || "")}`;
      const shareText = `Sumate a "${g.name}" en Live Stage con el código: ${g.inviteCode}\n${shareUrl}`;
      haptic();
      if (navigator.share) {
        try { await navigator.share({ title: `Invitación a ${g.name}`, text: shareText, url: shareUrl }); return; } catch (_) {}
      }
      navigator.clipboard?.writeText(shareText).catch(() => {});
      toast("✓ Enlace de invitación copiado al portapapeles");
    });
    const bindMemClicks = () => {
      body.querySelectorAll("[data-tdmem]").forEach((b) => {
        b.onclick = () => { haptic(); openMemberProfileScreen(g.id, b.dataset.tdmem); };
      });
    };
    bindMemClicks();
    const ms = body.querySelector("#tdMemSearch");
    ms?.addEventListener("input", () => {
      tdMemberSearchQ = ms.value;
      const listEl = body.querySelector("#tdMemList");
      if (!listEl) return;
      const filt = memberUids.filter((uid) => {
        if (!tdMemberSearchQ) return true;
        const info = g.memberInfo?.[uid] || {};
        return `${info.displayName || ""} ${info.username || ""} ${info.instrument || ""}`.toLowerCase().includes(tdMemberSearchQ.toLowerCase());
      });
      listEl.innerHTML = filt.map((uid) => {
        const info = g.memberInfo?.[uid] || { displayName: uid === myUid ? (CL.getUser()?.displayName || "Vos") : "Músico", username: "musico" };
        const isOwner = g.ownerUid === uid;
        const roleTxt = isOwner ? "Propietario" : roleLabelEs(CL.getGroupRole(g, uid));
        return `<button type="button" class="gi-member-row" style="padding:11px 6px;" data-tdmem="${esc(uid)}">
          <div class="os-row" style="gap:11px;min-width:0;flex:1;">
            ${avatarHtml(info, "os-avatar os-avatar-sm", info.displayName || info.username)}
            <strong style="font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(info.displayName || info.username)}${uid === myUid ? " (Tú)" : ""}</strong>
          </div>
          <span class="os-row" style="gap:6px;color:var(--muted);font-size:13.5px;flex-shrink:0;">
            <span>${esc(roleTxt)}</span>
            <span style="font-size:18px;line-height:1;">›</span>
          </span>
        </button>`;
      }).join("") || `<div class="os-muted" style="font-size:13px;padding:10px 6px;">Sin miembros que coincidan</div>`;
      bindMemClicks();
    });
    body.querySelector("#tdInviteUserRow")?.addEventListener("click", () => openTeamInviteSub(g));
    body.querySelector("#tdRowGroupTpls")?.addEventListener("click", () => openGroupTemplatesSub(g));
    body.querySelector("#tdRowEventTpls")?.addEventListener("click", () => openEventTemplatesSub(g));
    body.querySelector("#tdRowThemes")?.addEventListener("click", () => openManageThemesSub(g));
    body.querySelector("#tdRowArtists")?.addEventListener("click", () => openManageArtistsSub(g));
    body.querySelector("#tdRowShareLib")?.addEventListener("click", async () => {
      const list = (S.songs || []).map((s, i) => `${i + 1}. ${s.title}${s.artist ? ` — ${s.artist}` : ""} (${formatChordDisplay(s.key || "G")})`);
      const summary = `Biblioteca de "${g.name}" (${list.length} canciones):\n` + list.slice(0, 60).join("\n");
      haptic();
      if (navigator.share) {
        try { await navigator.share({ title: `Biblioteca · ${g.name}`, text: summary }); return; } catch (_) {}
      }
      navigator.clipboard?.writeText(summary).catch(() => {});
      toast(`✓ Lista de ${list.length} canciones copiada para compartir`);
    });
  }

  function openTeamDetailsScreen(gid) {
    const t = S.groups.find((x) => x.id === gid) || getActiveTeam();
    if (!t || !t.id) { openCreateGroupModal(); return; }
    activeTeamDetailsId = t.id;
    tdMemberSearchQ = "";
    renderTeamDetailsScreen();
    openElAnim($("ovTeamDetails"));
  }
  $("tdOvBack")?.addEventListener("click", () => closeElAnim($("ovTeamDetails")));

  $("setActiveTeamCard").addEventListener("click", () => {
    const t = getActiveTeam();
    if (t.id) openTeamDetailsScreen(t.id); else openCreateGroupModal();
  });
  $("btnSwitchTeam").addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="stCl">✕</button><strong>Cambiar equipo</strong><span></span></div>
      <div class="os-group">
        ${S.groups.map((g) => `<button type="button" class="os-row-item" data-swg="${esc(g.id)}"><span><strong>${esc(g.name)}</strong> <span class="os-muted">(${g.inviteCode})</span></span><span>${prefs.activeTeamId === g.id ? "✓" : ""}</span></button>`).join("") || `<div class="os-row-item os-muted">Sin equipos aún</div>`}
        <button type="button" class="os-row-item" id="stNewG" style="color:var(--accent);font-weight:700;"><span class="os-row-left">${ico("plus")}<span>Crear nuevo equipo</span></span></button>
      </div>
    `, (box) => {
      box.querySelector("#stCl").onclick = closeModal;
      box.querySelectorAll("[data-swg]").forEach((b) => b.onclick = () => { prefs.activeTeamId = b.dataset.swg; applyPrefs(); closeModal(); renderSettings(); renderHome(); });
      box.querySelector("#stNewG").onclick = () => { closeModal(); openCreateGroupModal(); };
    });
  });

  // Profile Edit Overlay + Gallery Photo Compressor + 8 Built-In SVG Avatars
  function openAvatarPickerModal() {
    const u = CL.getUser() || {};
    const curAv = S.draftAvatarId !== undefined ? S.draftAvatarId : (u.avatarId || "");
    const curPh = S.draftPhotoData !== undefined ? S.draftPhotoData : (u.photoData || "");
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="avCl">✕</button><strong>Foto de perfil</strong><span></span></div>
      <div class="os-row" style="gap:8px;">
        <button type="button" class="os-btn os-btn-primary" id="avGalBtn" style="flex:1;height:44px;">${ico("camera")} Elegir de galería</button>
        <button type="button" class="os-btn" id="avInitBtn" style="height:44px;">Iniciales</button>
      </div>
      <div class="os-sec-lbl">Avatares de Live Stage</div>
      <div class="os-av-grid">
        ${APP_AVATARS.map((a) => `
          <button type="button" class="os-av-opt ${!curPh && curAv === a.id ? "active" : ""}" data-avid="${a.id}">
            <span class="os-avatar" style="width:44px;height:44px;background:${a.bg};">${a.svg}</span>
            <span>${esc(a.label)}</span>
          </button>
        `).join("")}
      </div>
    `, (box) => {
      box.querySelector("#avCl").onclick = closeModal;
      box.querySelector("#avGalBtn").onclick = () => { closeModal(); $("pePhotoInput").click(); };
      box.querySelector("#avInitBtn").onclick = () => {
        S.draftPhotoData = ""; S.draftAvatarId = "";
        applyAvatarEl($("peAvatar"), { displayName: $("peFullName").value || u.displayName, photoData: "", avatarId: "" });
        closeModal();
      };
      box.querySelectorAll("[data-avid]").forEach((b) => b.onclick = () => {
        S.draftPhotoData = ""; S.draftAvatarId = b.dataset.avid;
        applyAvatarEl($("peAvatar"), { displayName: $("peFullName").value || u.displayName, photoData: "", avatarId: b.dataset.avid });
        closeModal();
      });
    });
  }

  $("peAvatarBtn").addEventListener("click", openAvatarPickerModal);
  $("peBtnPhoto").addEventListener("click", openAvatarPickerModal);
  $("pePhotoInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const cv = document.createElement("canvas");
        cv.width = size; cv.height = size;
        const ctx = cv.getContext("2d");
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        const dataUrl = cv.toDataURL("image/jpeg", 0.78);
        S.draftPhotoData = dataUrl;
        S.draftAvatarId = "";
        applyAvatarEl($("peAvatar"), { photoData: dataUrl });
        toast("Foto cargada · Tocá Guardar para aplicarla");
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  });

  $("btnOpenProfileEdit").addEventListener("click", () => {
    const u = CL.getUser();
    S.draftPhotoData = u.photoData || "";
    S.draftAvatarId = u.avatarId || "";
    applyAvatarEl($("peAvatar"), u, u.displayName || "GC");
    $("peNameHead").textContent = u.displayName || "Músico";
    $("peRolePill").textContent = u.role === "admin" ? "PROPIETARIO" : "MIEMBRO";
    $("peFullName").value = u.displayName || "";
    $("peUsername").value = u.username || "";
    $("peInstrument").value = u.instrument || "Guitarra";
    $("peEmail").value = u.email || "Sin iniciar sesión";
    $("ovProfileEdit").classList.remove("hidden");
  });
  $("peBtnBack").addEventListener("click", () => closeElAnim($("ovProfileEdit")));
  $("peRolePill").addEventListener("click", openRolesOverlay);
  $("peBtnSave").addEventListener("click", async () => {
    try {
      await CL.updateMyProfile({
        displayName: $("peFullName").value,
        username: $("peUsername").value,
        instrument: $("peInstrument").value,
        photoData: S.draftPhotoData,
        avatarId: S.draftAvatarId,
      });
      renderSettings();
      renderHome();
      $("ovProfileEdit").classList.add("hidden");
      toast("Perfil guardado");
    } catch (e) { toast(e.message, true); }
  });

  // Roles & Permissions Overlay (Aligned with Real Group Permissions: Admin / Miembro / Invitado)
  const ROLES_DATA = [
    { name: "ADMIN", team: [1, 1, 1, 1, 1], events: [1, 1, 1, 1], songs: [1, 1, 1, 1, 1] },
    { name: "MIEMBRO", team: [0, 0, 1, 0, 0], events: [0, 0, 1, 1], songs: [1, 1, 1, 1, 0] },
    { name: "INVITADO", team: [0, 0, 0, 0, 0], events: [0, 0, 1, 1], songs: [0, 0, 0, 0, 0] },
  ];
  function openRolesOverlay() {
    renderRolesBody();
    $("ovRoles").classList.remove("hidden");
  }
  function renderRolesBody() {
    const r = ROLES_DATA[S.roleIdx % ROLES_DATA.length];
    const teamL = ["Añadir / Aprobar personas nuevas", "Cambiar roles y quitar integrantes", "Escribir mensajes, reaccionar y votar", "Activar aprobación de ingresos", "Gestionar configuración del grupo"];
    const evL = ["Crear y editar eventos grupales", "Eliminar eventos grupales", "Ver eventos y setlists del grupo", "Cambiar tonalidad personal al tocar"];
    const sgL = ["Enviar canciones al chat grupal", "Importar canciones desde el chat", "Enviar encuestas y setlists", "Compartir con amigos", "Eliminar canciones del grupo"];
    const row = (lbl, ok) => `<div class="os-row-item" style="cursor:default;"><span>${esc(lbl)}</span><span style="color:${ok ? "var(--ok)" : "var(--muted)"};font-weight:800;">${ok ? "✓" : "—"}</span></div>`;
    $("rlBodyWrap").innerHTML = `
      <div class="os-row" style="justify-content:center;gap:20px;padding:6px 0;">
        <button type="button" class="os-circle-btn" id="rlPrev" style="background:transparent;">‹</button>
        <span class="os-role-pill">${esc(r.name)}</span>
        <button type="button" class="os-circle-btn" id="rlNext" style="background:transparent;">›</button>
      </div>
      <div class="os-sec-lbl">Equipo</div>
      <div class="os-group">${teamL.map((l, i) => row(l, r.team[i])).join("")}</div>
      <div class="os-sec-lbl">Eventos y Setlists</div>
      <div class="os-group">${evL.map((l, i) => row(l, r.events[i])).join("")}</div>
      <div class="os-sec-lbl">Canciones y Biblioteca</div>
      <div class="os-group">${sgL.map((l, i) => row(l, r.songs[i])).join("")}</div>
    `;
    $("rlPrev").onclick = () => { S.roleIdx = (S.roleIdx + ROLES_DATA.length - 1) % ROLES_DATA.length; renderRolesBody(); };
    $("rlNext").onclick = () => { S.roleIdx = (S.roleIdx + 1) % ROLES_DATA.length; renderRolesBody(); };
  }
  $("rowRolesPerms").addEventListener("click", openRolesOverlay);
  $("rlBtnClose").addEventListener("click", () => closeElAnim($("ovRoles")));

  // Cloud Account Modal (Firebase live-stage-e29de)
  $("rowCloudAccount").addEventListener("click", openCloudAccountModal);
  function openCloudAccountModal() {
    const u = CL.getUser();
    const isFb = CL.isFirebaseActive();
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="caCl">✕</button><strong>Cuenta en la Nube</strong><span></span></div>
      <div class="os-muted" style="text-align:center;">Proyecto Firebase: <strong style="color:var(--ok);">live-stage-e29de</strong></div>
      ${isFb ? `
        <div class="os-card" style="align-items:center;">
          ${avatarHtml(u, "os-avatar", u.displayName || "LS")}
          <strong>${esc(u.displayName)}</strong>
          <div class="os-muted">${esc(u.email || "@" + u.username)}</div>
          <span class="os-role-pill">${u.role === "admin" ? "PROPIETARIO / ADMIN" : "MIEMBRO"}</span>
        </div>
        <button type="button" class="os-btn os-btn-primary" id="caBackup" style="width:100%;">${ico("cloud")} Respaldar biblioteca (${S.songs.length} temas)</button>
        <button type="button" class="os-btn" id="caRestore" style="width:100%;">${ico("download")} Restaurar canciones desde mi cuenta</button>
        <button type="button" class="os-btn os-btn-danger" id="caLogout" style="width:100%;">Cerrar sesión</button>
      ` : `
        <button type="button" class="os-google-btn" id="caGoogle">
          <svg width="19" height="19" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z"/><path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10.1 0 12s.5 3.8 1.3 5.4l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>
          <span>Continuar con Google</span>
        </button>
        <div class="os-muted" style="text-align:center;font-size:11.5px;">o con correo y contraseña</div>
        <input type="email" class="os-input" id="caEmail" placeholder="Tu correo (ej: tu@gmail.com)">
        <input type="password" class="os-input" id="caPass" placeholder="Contraseña (mín. 6 caracteres)">
        <div class="os-row">
          <button type="button" class="os-btn os-btn-primary" id="caIn" style="flex:1;">Entrar</button>
          <button type="button" class="os-btn" id="caUp" style="flex:1;">Crear cuenta</button>
        </div>
        <button type="button" class="os-btn os-btn-sm" id="caReset" style="align-self:center;background:transparent;border:none;color:var(--accent);">¿Olvidaste tu contraseña?</button>
      `}
    `, (box) => {
      if (isFb) applyAvatarEl(box.querySelector("#caAvatar"), u, u.displayName || "LS");
      box.querySelector("#caCl").onclick = closeModal;
      box.querySelector("#caIn")?.addEventListener("click", async () => {
        try {
          toast("Iniciando sesión...");
          await CL.signInWithEmail(box.querySelector("#caEmail").value, box.querySelector("#caPass").value);
          closeModal(); await refreshSocialAndChats(); toast("✓ Conectado en la nube");
        } catch (e) { toast(e.message, true); }
      });
      box.querySelector("#caUp")?.addEventListener("click", async () => {
        try {
          toast("Creando cuenta...");
          await CL.signUpWithEmail(box.querySelector("#caEmail").value, box.querySelector("#caPass").value, u.displayName, u.username, u.instrument);
          closeModal(); await refreshSocialAndChats(); toast("✓ Cuenta creada y conectada");
        } catch (e) { toast(e.message, true); }
      });
      box.querySelector("#caGoogle")?.addEventListener("click", async () => {
        try {
          const r = await CL.signInWithGoogle();
          closeModal();
          if (r?.pendingNative) toast("Elegí tu cuenta de Google en el navegador...");
        } catch (e) { toast(e.message, true); }
      });
      box.querySelector("#caReset")?.addEventListener("click", async () => {
        try { await CL.sendPasswordReset(box.querySelector("#caEmail").value); toast("✓ Correo de recuperación enviado"); } catch (e) { toast(e.message, true); }
      });
      box.querySelector("#caBackup")?.addEventListener("click", async () => {
        try {
          toast("Respaldando en la nube...");
          const r = await CL.backupAllSongsToCloud(S.songs, S.events);
          closeModal(); toast(`✓ Respaldo guardado (${r.songCount} canciones)`);
        } catch (e) { toast(e.message, true); }
      });
      box.querySelector("#caRestore")?.addEventListener("click", async () => {
        try {
          toast("Descargando desde tu cuenta...");
          const r = await CL.restoreAllSongsFromCloud();
          const added = mergeSongs(r.songs);
          if (r.setlists?.length) {
            const names = new Set(S.events.map((x) => x.name));
            r.setlists.forEach((sl) => { if (sl?.name && !names.has(sl.name)) S.events.push({ id: sl.id || "ev_" + Date.now(), name: sl.name, date: sl.date || "", time: sl.time || "19:00", songIds: sl.songIds || [] }); });
            persistEvents();
          }
          closeModal(); renderSongsList(); renderEvents(); renderHome();
          toast(`✓ Biblioteca restaurada (+${added} nuevas)`);
        } catch (e) { toast(e.message, true); }
      });
      box.querySelector("#caLogout")?.addEventListener("click", async () => {
        await CL.signOutGoogle(); closeModal(); renderSettings(); renderHome(); toast("Sesión cerrada");
      });
    });
  }

  // Accent Themes & Instrument Picker
  $("rowAccentTheme").addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="atCl">✕</button><strong>Tema de color (${ACCENTS.length} estilos)</strong><span></span></div>
      <div class="os-swatches">
        ${ACCENTS.map((a) => `<button type="button" class="os-swatch ${prefs.accent === a.id ? "active" : ""}" data-ac="${a.id}"><span class="os-swatch-dot" style="background:${a.dot};"></span><span>${esc(a.label)}</span></button>`).join("")}
      </div>
    `, (box) => {
      box.querySelector("#atCl").onclick = closeModal;
      box.querySelectorAll("[data-ac]").forEach((b) => b.onclick = () => { prefs.accent = b.dataset.ac; applyPrefs(); closeModal(); });
    });
  });

  function openInstrumentPicker() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="ipCl">✕</button><strong>Mi instrumento principal</strong><span></span></div>
      <div class="os-group">
        ${SE.MUSIC_INSTRUMENTS.map((ins) => `<button type="button" class="os-row-item" data-ins="${ins.id}"><span>${esc(ins.name)}</span><span>${prefs.defInst === ins.id ? "✓" : ""}</span></button>`).join("")}
      </div>
    `, (box) => {
      box.querySelector("#ipCl").onclick = closeModal;
      box.querySelectorAll("[data-ins]").forEach((b) => b.onclick = () => {
        prefs.defInst = b.dataset.ins; S.stInst = b.dataset.ins;
        applyPrefs(); closeModal();
        if (!$("ovSongViewer").classList.contains("hidden")) renderSongViewer();
        toast(`Instrumento: ${INST_SHORT[prefs.defInst]}`);
      });
    });
  }
  $("rowDefInst").addEventListener("click", openInstrumentPicker);

  // Connections, Valeton GP-200 Rig (Native Fullscreen WebView on Android + Iframe Fallback on Web)
  let gp200Loaded = false;
  function openGp200Editor() {
    if (HAS_ANDROID && typeof ANDROID.openGp200Editor === "function") {
      ANDROID.openGp200Editor();
      return;
    }
    const frame = $("gp200EditorFrame");
    if (!gp200Loaded && frame) {
      gp200Loaded = true;
      frame.src = "gp200-editor.html";
    }
    $("ovGp200Editor").classList.remove("hidden");
  }
  window.__closeGp200Editor = () => {
    if (HAS_ANDROID && typeof ANDROID.closeGp200Editor === "function") ANDROID.closeGp200Editor();
    $("ovGp200Editor").classList.add("hidden");
  };

  // Forward Android native GP-200 USB/Wi-Fi/Discovery/BT callbacks into the embedded editor iframe
  ["__onNativeResponse", "__onUsbConnectResult", "__onPcDiscovered", "__onBtConnectResult", "__onBtState"].forEach(fnName => {
    window[fnName] = (...args) => {
      try {
        const fw = $("gp200EditorFrame")?.contentWindow;
        if (fw && typeof fw[fnName] === "function") return fw[fnName](...args);
      } catch {}
    };
  });

  $("homeGp200Card").addEventListener("click", openGp200Editor);
  $("cnBtnOpenGp200").addEventListener("click", () => { $("ovConnections").classList.add("hidden"); openGp200Editor(); });
  $("swGp200Rig").addEventListener("click", () => {
    prefs.gp200Enabled = !prefs.gp200Enabled;
    applyPrefs();
    renderHome();
    toast(prefs.gp200Enabled ? "Valeton GP-200 activada en Inicio" : "Valeton GP-200 oculta");
  });

  /* ==================== OPTIONAL MODULE 2: STUDIO ORGANIC WORSHIP AMBIENT PADS ENGINE (WEB AUDIO) ==================== */
  const PAD_KEYS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const PAD_SEMI = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
  const PAD_VOICES = [
    { id: "warm",    name: "Warm Analog",       wave: "warmPad",          subWave: "velvetSub", detune: 5.5, toneMul: 1.0,  reverbWet: 0.56, chorusMix: 0.34, shimmerMul: 0.55, add9: 0.14, breath: 0.0,   formant: false, swellRate: 0.075 },
    { id: "shimmer", name: "Shimmer Cathedral", wave: "cathedralStrings", subWave: "velvetSub", detune: 6.5, toneMul: 1.15, reverbWet: 0.78, chorusMix: 0.40, shimmerMul: 1.00, add9: 0.22, breath: 0.012, formant: false, swellRate: 0.065 },
    { id: "choir",   name: "Soft Choir",        wave: "vocalChoir",       subWave: "sine",      detune: 5.0, toneMul: 1.05, reverbWet: 0.74, chorusMix: 0.36, shimmerMul: 0.65, add9: 0.16, breath: 0.022, formant: true,  swellRate: 0.085 },
    { id: "drone",   name: "Deep Sub Drone",    wave: "velvetSub",        subWave: "sine",      detune: 3.2, toneMul: 0.68, reverbWet: 0.48, chorusMix: 0.22, shimmerMul: 0.30, add9: 0.08, breath: 0.0,   formant: false, swellRate: 0.055 },
    { id: "rhodes",  name: "Crystalline Rhodes",wave: "rhodesBell",       subWave: "velvetSub", detune: 4.2, toneMul: 1.25, reverbWet: 0.68, chorusMix: 0.44, shimmerMul: 0.85, add9: 0.24, breath: 0.0,   formant: false, swellRate: 0.095 },
    { id: "swell",   name: "Atmospheric Swell", wave: "cathedralStrings", subWave: "velvetSub", detune: 7.5, toneMul: 1.05, reverbWet: 0.82, chorusMix: 0.48, shimmerMul: 0.92, add9: 0.24, breath: 0.018, formant: false, swellRate: 0.135 },
  ];
  const PAD = {
    ctx: null,
    inputBus: null,
    reverbSend: null,
    reverbWetGain: null,
    chorusSend: null,
    chorusWetGain: null,
    filter1: null,
    filter2: null,
    masterGain: null,
    waves: null,
    noiseBuf: null,
    playing: false,
    activeKey: "",
    voiceId: "shimmer",
    vol: 0.75,
    toneHz: 1200,
    shimmer: 0.45,
    fadeSec: 2.5,
    curLayer: null,
  };

  function createOrganicPadWaves(ctx) {
    // Band-limited harmonic PeriodicWaves: warm musical roll-offs with ZERO raw aliased sawtooth buzz
    const build = (amps) => {
      const real = new Float32Array(amps.length + 1);
      const imag = new Float32Array(amps.length + 1);
      for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
      return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    };
    return {
      // Juno/Prophet warm analog strings: lush fundamental + gentle decaying even/odd partials
      warmPad: build([1.0, 0.56, 0.34, 0.20, 0.12, 0.075, 0.045, 0.025, 0.014, 0.008]),
      // Silky bowed cathedral strings: rich octave & 5th overtones, smooth highs
      cathedralStrings: build([1.0, 0.62, 0.40, 0.24, 0.15, 0.095, 0.055, 0.032, 0.018, 0.010, 0.005]),
      // Ethereal vocal choir harmonic bed (fed through vowel formant filters)
      vocalChoir: build([1.0, 0.72, 0.48, 0.28, 0.19, 0.11, 0.07, 0.04, 0.02]),
      // Warm Fender Rhodes / celesta tine overtones (bell-like warmth without harshness)
      rhodesBell: build([1.0, 0.32, 0.16, 0.09, 0.03, 0.015, 0.045, 0.018, 0.008]),
      // Velvety warm sub foundation (mostly fundamental + soft 2nd & 3rd harmonics so it speaks on phone & PA)
      velvetSub: build([1.0, 0.24, 0.08, 0.025]),
    };
  }

  function createCathedralImpulse(ctx, seconds = 5.2) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    const preDelay = Math.floor(sr * 0.026);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      // 2-pole progressive air-absorption lowpass state so the tail grows warmer & silkier over time
      let lp1 = 0;
      let lp2 = 0;
      let seed = ch === 0 ? 133791 : 982451;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return (seed / 4294967296) * 2 - 1;
      };
      for (let i = 0; i < len; i++) {
        if (i < preDelay) { out[i] = 0; continue; }
        const t = (i - preDelay) / (len - preDelay);
        // Smooth velvet attack into long exponential cathedral tail
        const env = Math.min(1, (i - preDelay) / (sr * 0.14)) * Math.pow(1 - t, 2.75);
        // Progressive darkening of tail (high frequencies decay faster, eliminating metallic ring)
        const alpha = 0.28 * (1 - t * 0.72) + 0.05;
        const white = rand();
        lp1 += alpha * (white - lp1);
        lp2 += (alpha * 0.85) * (lp1 - lp2);
        // Gentle early-reflection diffusion shimmer
        const mod = 1 + 0.06 * Math.sin(i * 0.00023 + ch * 1.7);
        out[i] = lp2 * env * mod * 1.45;
      }
    }
    return buf;
  }

  function createPinkAirBuffer(ctx, seconds = 3.0) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.05;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  function applyPadTone(now) {
    if (!PAD.ctx || !PAD.filter1 || !PAD.filter2) return;
    const vDef = PAD_VOICES.find((v) => v.id === PAD.voiceId) || PAD_VOICES[1];
    const cutoff = Math.max(260, Math.min(7200, PAD.toneHz * (vDef.toneMul || 1.0)));
    PAD.filter1.frequency.setTargetAtTime(cutoff, now, 0.12);
    PAD.filter2.frequency.setTargetAtTime(Math.min(8200, cutoff * 1.38), now, 0.12);
  }

  function ensurePadAudio() {
    if (!PAD.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = new AC();
      PAD.ctx = ctx;
      PAD.waves = createOrganicPadWaves(ctx);
      PAD.noiseBuf = createPinkAirBuffer(ctx, 3.0);

      // Stereo input bus -> HPF (clean sub mud) -> Warm Body Shelf -> Cascaded 24dB/oct Smooth Lowpass
      PAD.inputBus = ctx.createGain();
      PAD.inputBus.gain.value = 1.0;

      const hpf = ctx.createBiquadFilter();
      hpf.type = "highpass";
      hpf.frequency.value = 38;
      hpf.Q.value = 0.7;

      const warmShelf = ctx.createBiquadFilter();
      warmShelf.type = "lowshelf";
      warmShelf.frequency.value = 210;
      warmShelf.gain.value = 2.4;

      // Dual-stage smooth 24 dB/oct lowpass (musical Q=0.68 — never honky or nasal!)
      PAD.filter1 = ctx.createBiquadFilter();
      PAD.filter1.type = "lowpass";
      PAD.filter1.frequency.value = PAD.toneHz;
      PAD.filter1.Q.value = 0.68;

      PAD.filter2 = ctx.createBiquadFilter();
      PAD.filter2.type = "lowpass";
      PAD.filter2.frequency.value = PAD.toneHz * 1.38;
      PAD.filter2.Q.value = 0.65;

      // Gentle Juno-style Stereo Ensemble Chorus (2 out-of-phase LFO modulated L/R short delays)
      PAD.chorusSend = ctx.createGain();
      PAD.chorusSend.gain.value = 0.36;
      const chDelayL = ctx.createDelay(0.06);
      const chDelayR = ctx.createDelay(0.06);
      chDelayL.delayTime.value = 0.015;
      chDelayR.delayTime.value = 0.022;
      const chLfoL = ctx.createOscillator();
      const chLfoR = ctx.createOscillator();
      const chDepthL = ctx.createGain();
      const chDepthR = ctx.createGain();
      chLfoL.type = "sine"; chLfoL.frequency.value = 0.31;
      chLfoR.type = "sine"; chLfoR.frequency.value = 0.43;
      chDepthL.gain.value = 0.0032;
      chDepthR.gain.value = 0.0036;
      chLfoL.connect(chDepthL); chDepthL.connect(chDelayL.delayTime);
      chLfoR.connect(chDepthR); chDepthR.connect(chDelayR.delayTime);
      chLfoL.start(); chLfoR.start();

      const chPanL = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      const chPanR = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (chPanL) chPanL.pan.value = -0.82;
      if (chPanR) chPanR.pan.value = 0.82;
      PAD.chorusWetGain = ctx.createGain();
      PAD.chorusWetGain.gain.value = 0.42;

      PAD.chorusSend.connect(chDelayL);
      PAD.chorusSend.connect(chDelayR);
      if (chPanL && chPanR) {
        chDelayL.connect(chPanL); chPanL.connect(PAD.chorusWetGain);
        chDelayR.connect(chPanR); chPanR.connect(PAD.chorusWetGain);
      } else {
        chDelayL.connect(PAD.chorusWetGain);
        chDelayR.connect(PAD.chorusWetGain);
      }

      // True-Stereo 5.2s Algorithmic Cathedral Convolution Reverb
      PAD.reverbSend = ctx.createGain();
      PAD.reverbSend.gain.value = 0.92;
      const revPreHp = ctx.createBiquadFilter();
      revPreHp.type = "highpass";
      revPreHp.frequency.value = 115; // Keep reverb airy, never muddy
      const convolver = ctx.createConvolver();
      convolver.buffer = createCathedralImpulse(ctx, 5.2);
      PAD.reverbWetGain = ctx.createGain();
      PAD.reverbWetGain.gain.value = 0.68;

      PAD.reverbSend.connect(revPreHp);
      revPreHp.connect(convolver);
      convolver.connect(PAD.reverbWetGain);

      // Gentle Studio Glue Compressor + Master Volume
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 3.0;
      comp.attack.value = 0.03;
      comp.release.value = 0.35;

      PAD.masterGain = ctx.createGain();
      PAD.masterGain.gain.value = PAD.vol * 0.44;

      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.62;

      PAD.inputBus.connect(hpf);
      hpf.connect(warmShelf);
      warmShelf.connect(PAD.filter1);
      PAD.filter1.connect(PAD.filter2);

      PAD.filter2.connect(dryGain);
      PAD.filter2.connect(PAD.chorusSend);
      PAD.filter2.connect(PAD.reverbSend);

      dryGain.connect(comp);
      PAD.chorusWetGain.connect(comp);
      PAD.reverbWetGain.connect(comp);
      comp.connect(PAD.masterGain);
      PAD.masterGain.connect(ctx.destination);
    }
    if (PAD.ctx.state === "suspended") PAD.ctx.resume().catch(() => {});
  }

  function stopPadLayer(layer, fadeSec) {
    if (!layer || !PAD.ctx) return;
    const now = PAD.ctx.currentTime;
    const f = Math.max(0.25, fadeSec);
    try {
      [layer.gain, layer.shimGain, layer.airGain].forEach((gn) => {
        if (!gn) return;
        gn.gain.cancelScheduledValues(now);
        gn.gain.setValueAtTime(Math.max(0.0001, gn.gain.value), now);
        gn.gain.setTargetAtTime(0.0001, now, f * 0.32);
      });
      setTimeout(() => {
        layer.sources.forEach((s) => { try { s.stop(); s.disconnect(); } catch (_) {} });
        layer.nodes.forEach((n) => { try { n.disconnect(); } catch (_) {} });
      }, Math.round((f * 1.45 + 0.5) * 1000));
    } catch (_) {}
  }

  function startWorshipPad(keyName) {
    ensurePadAudio();
    const ctx = PAD.ctx;
    const k = PAD_SEMI[keyName] !== undefined ? keyName : "G";
    const semi = PAD_SEMI[k];
    // Sweet spot worship register: keep bass between F2 (41) and E3 (52) so neither C nor B sounds too muddy or too thin!
    const rootMidi = semi >= 7 ? (48 + semi - 12) : (48 + semi); // G2..F#3 centered right in warm baritone sweet spot
    const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const vDef = PAD_VOICES.find((v) => v.id === PAD.voiceId) || PAD_VOICES[1];
    const now = ctx.currentTime;
    const fade = Math.max(0.4, PAD.fadeSec);

    if (PAD.curLayer) stopPadLayer(PAD.curLayer, fade);

    // Update global reverb/chorus character smoothly for the selected voice
    PAD.reverbWetGain.gain.setTargetAtTime(vDef.reverbWet, now, 0.25);
    PAD.chorusWetGain.gain.setTargetAtTime(vDef.chorusMix, now, 0.25);
    applyPadTone(now);

    const sources = [];
    const nodes = [];

    // Layer master envelope (silky swell-in)
    const layerGain = ctx.createGain();
    layerGain.gain.setValueAtTime(0.0001, now);
    layerGain.gain.setTargetAtTime(1.0, now, fade * 0.36);
    nodes.push(layerGain);

    // Optional per-layer breathing filter (never stacks LFOs onto shared filter!)
    const layerFilter = ctx.createBiquadFilter();
    layerFilter.type = "lowpass";
    layerFilter.frequency.setValueAtTime(vDef.id === "swell" ? 1650 : 2800, now);
    layerFilter.Q.value = 0.65;
    nodes.push(layerFilter);

    const breathLfo = ctx.createOscillator();
    const breathDepth = ctx.createGain();
    breathLfo.type = "sine";
    breathLfo.frequency.value = vDef.swellRate;
    breathDepth.gain.value = vDef.id === "swell" ? 680 : 260;
    breathLfo.connect(breathDepth);
    breathDepth.connect(layerFilter.frequency);
    breathLfo.start(now);
    sources.push(breathLfo);
    nodes.push(breathDepth);

    // Optional real parallel vocal formant filter bank for "Soft Choir" ("Ooh / Aah" cathedral choir)
    let bedDest = layerFilter;
    if (vDef.formant) {
      const choirIn = ctx.createGain();
      choirIn.gain.value = 1.0;
      const choirDry = ctx.createGain();
      choirDry.gain.value = 0.22; // Keep gentle fundamental anchor
      choirIn.connect(choirDry);
      choirDry.connect(layerFilter);
      nodes.push(choirIn, choirDry);

      // Vowel formants ("Ooh/Aah" warm angelic choir)
      const formants = [
        { freq: 365, Q: 4.5, g: 0.72, pan: -0.35 },
        { freq: 810, Q: 5.2, g: 0.56, pan: 0.35 },
        { freq: 2380, Q: 6.0, g: 0.22, pan: 0.0 },
      ];
      formants.forEach((fm) => {
        const bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = fm.freq;
        bp.Q.value = fm.Q;
        const fg = ctx.createGain();
        fg.gain.value = fm.g;
        choirIn.connect(bp);
        bp.connect(fg);
        if (ctx.createStereoPanner) {
          const p = ctx.createStereoPanner();
          p.pan.value = fm.pan;
          fg.connect(p);
          p.connect(layerFilter);
          nodes.push(p);
        } else {
          fg.connect(layerFilter);
        }
        nodes.push(bp, fg);
      });
      bedDest = choirIn;
    }

    layerFilter.connect(layerGain);
    layerGain.connect(PAD.inputBus);

    // Dedicated Shimmer / Air Halo bus (routes heavily into Cathedral Reverb for angelic glass tail!)
    const shimGain = ctx.createGain();
    shimGain.gain.setValueAtTime(0.0001, now);
    shimGain.gain.setTargetAtTime(Math.max(0.0001, PAD.shimmer * 0.42 * vDef.shimmerMul), now, fade * 0.42);
    const shimToMain = ctx.createGain();
    shimToMain.gain.value = 0.32;
    const shimToRev = ctx.createGain();
    shimToRev.gain.value = 1.15; // Send ethereal shimmer straight into cathedral reverb!
    shimGain.connect(shimToMain);
    shimToMain.connect(layerGain);
    shimGain.connect(shimToRev);
    shimToRev.connect(PAD.reverbSend);
    nodes.push(shimGain, shimToMain, shimToRev);

    // Open, ultra-consonant worship voicing (works cleanly over I, ii, iii, IV, V, vi!):
    // Pure Sub (-12), Stereo Warm Root (0), Stereo Perfect Fifth (+7, +2 cents just-intonation sweetening!),
    // Warm Octave (+12), Subtle Emotional Add9 (+14), and Angelic Shimmer (+19, +24)
    const d = vDef.detune;
    const mainWave = vDef.wave;
    const subWave = vDef.subWave;
    const tones = [
      // Deep clean sub anchor (centered)
      { m: rootMidi - 12, g: vDef.id === "drone" ? 0.44 : 0.30, det: 0,           pan:  0.00, w: subWave,  dest: layerFilter, lfoHz: 0.05 },
      // Stereo warm root pair
      { m: rootMidi,      g: 0.25, det: -d,          pan: -0.45, w: mainWave, dest: bedDest,     lfoHz: 0.07 },
      { m: rootMidi,      g: 0.25, det:  d,          pan:  0.45, w: mainWave, dest: bedDest,     lfoHz: 0.083 },
      // Stereo sweet perfect fifth (+1.95 cents toward pure 3:2 just-intonation ratio = zero harsh beating!)
      { m: rootMidi + 7,  g: 0.19, det: 1.95 - d*0.7, pan: -0.58, w: mainWave, dest: bedDest,    lfoHz: 0.091 },
      { m: rootMidi + 7,  g: 0.19, det: 1.95 + d*0.7, pan:  0.58, w: subWave,  dest: bedDest,    lfoHz: 0.064 },
      // Warm octave singing voice
      { m: rootMidi + 12, g: 0.17, det: -d*0.5,      pan: -0.28, w: mainWave, dest: bedDest,     lfoHz: 0.105 },
      { m: rootMidi + 12, g: 0.15, det:  d*0.5,      pan:  0.28, w: "sine",   dest: bedDest,     lfoHz: 0.077 },
      // Soft worship Add9 (+14 semitones = 2nd an octave up) — silky emotional depth, consonant on all diatonic chords
      ...(vDef.add9 > 0 ? [
        { m: rootMidi + 14, g: vDef.add9 * 0.62, det: 3.9 - d*0.4, pan: -0.68, w: "sine", dest: bedDest, lfoHz: 0.115 },
        { m: rootMidi + 14, g: vDef.add9 * 0.55, det: 3.9 + d*0.4, pan:  0.68, w: "sine", dest: bedDest, lfoHz: 0.068 },
      ] : []),
      // Shimmer / Cathedral angelic high halo (pure sine & glassy bell overtones soaked in stereo reverb)
      { m: rootMidi + 19, g: 0.34, det: 1.95 - 4.5,  pan: -0.72, w: "sine",       dest: shimGain, lfoHz: 0.12 },
      { m: rootMidi + 19, g: 0.30, det: 1.95 + 4.5,  pan:  0.72, w: "rhodesBell", dest: shimGain, lfoHz: 0.09 },
      { m: rootMidi + 24, g: 0.36, det: -5.0,        pan: -0.52, w: "sine",       dest: shimGain, lfoHz: 0.14 },
      { m: rootMidi + 24, g: 0.32, det:  5.0,        pan:  0.52, w: "sine",       dest: shimGain, lfoHz: 0.08 },
    ];

    tones.forEach((tn) => {
      const o = ctx.createOscillator();
      if (tn.w === "sine") {
        o.type = "sine";
      } else if (PAD.waves && PAD.waves[tn.w]) {
        o.setPeriodicWave(PAD.waves[tn.w]);
      } else {
        o.type = "triangle";
      }
      o.frequency.setValueAtTime(midiToHz(tn.m), now);
      o.detune.setValueAtTime(tn.det, now);

      // Gentle independent amplitude breathing per harmonic voice (creates living acoustic motion)
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(tn.g, now);

      const ampLfo = ctx.createOscillator();
      const ampDepth = ctx.createGain();
      ampLfo.type = "sine";
      ampLfo.frequency.value = tn.lfoHz;
      ampDepth.gain.value = tn.g * (vDef.id === "swell" ? 0.34 : 0.18);
      ampLfo.connect(ampDepth);
      ampDepth.connect(voiceGain.gain);
      ampLfo.start(now);

      o.connect(voiceGain);
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(tn.pan, now);
        voiceGain.connect(pan);
        pan.connect(tn.dest);
        nodes.push(pan);
      } else {
        voiceGain.connect(tn.dest);
      }
      o.start(now);
      sources.push(o, ampLfo);
      nodes.push(voiceGain, ampDepth);
    });

    // Subtle acoustic air / breath texture (choir, shimmer & swell)
    let airGain = null;
    if (vDef.breath > 0 && PAD.noiseBuf) {
      const air = ctx.createBufferSource();
      air.buffer = PAD.noiseBuf;
      air.loop = true;
      const airBp = ctx.createBiquadFilter();
      airBp.type = "bandpass";
      airBp.frequency.value = vDef.formant ? 1950 : 2800;
      airBp.Q.value = 0.9;
      airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.0001, now);
      airGain.gain.setTargetAtTime(vDef.breath, now, fade * 0.36);
      air.connect(airBp);
      airBp.connect(airGain);
      airGain.connect(PAD.reverbSend);
      air.start(now);
      sources.push(air);
      nodes.push(airBp, airGain);
    }

    PAD.curLayer = { gain: layerGain, shimGain, airGain, shimmerMul: vDef.shimmerMul, sources, nodes };
    PAD.playing = true;
    PAD.activeKey = k;
    renderPadsUi();
    if (!$("ovSongViewer").classList.contains("hidden")) renderSongViewer();
  }

  function stopWorshipPad() {
    if (PAD.curLayer) {
      stopPadLayer(PAD.curLayer, Math.min(2.2, PAD.fadeSec));
      PAD.curLayer = null;
    }
    PAD.playing = false;
    renderPadsUi();
    if (!$("ovSongViewer").classList.contains("hidden")) renderSongViewer();
  }

  function renderPadsUi() {
    const vDef = PAD_VOICES.find((v) => v.id === PAD.voiceId) || PAD_VOICES[1];
    $("padStatusTitle").textContent = PAD.playing ? `Pad en ${formatChordDisplay(PAD.activeKey)}` : "En silencio";
    $("padStatusSub").textContent = PAD.playing ? `${vDef.name} · Estéreo orgánico en segundo plano` : "Tocá una tonalidad para iniciar el pad con fade suave";
    $("padBtnStopTop").classList.toggle("hidden", !PAD.playing);
    $("padPlayStopBtn").innerHTML = PAD.playing ? ico("stop") : `<svg class="os-ico" viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>`;
    if ($("homePadsSub")) $("homePadsSub").textContent = PAD.playing ? `Sonando: ${formatChordDisplay(PAD.activeKey)} · ${vDef.name}` : "12 tonalidades · 6 atmósferas estéreo";
    if ($("homePadsBadge")) $("homePadsBadge").textContent = PAD.playing ? `ON · ${formatChordDisplay(PAD.activeKey)}` : "Abrir ›";

    const vRow = $("padVoiceRow");
    vRow.innerHTML = PAD_VOICES.map((v) => `<button type="button" class="sb-mode-pill ${PAD.voiceId === v.id ? "active" : ""}" data-pvoice="${v.id}">${esc(v.name)}</button>`).join("");
    vRow.querySelectorAll("[data-pvoice]").forEach((b) => b.onclick = () => {
      PAD.voiceId = b.dataset.pvoice;
      haptic();
      if (PAD.playing && PAD.activeKey) startWorshipPad(PAD.activeKey);
      else renderPadsUi();
    });

    const kGrid = $("padKeyGrid");
    kGrid.innerHTML = PAD_KEYS.map((k) => `<button type="button" class="os-pad-btn ${PAD.playing && PAD.activeKey === k ? "playing" : ""}" data-pkey="${k}"><span>${esc(formatChordDisplay(k))}</span></button>`).join("");
    kGrid.querySelectorAll("[data-pkey]").forEach((b) => b.onclick = () => {
      haptic();
      const k = b.dataset.pkey;
      if (PAD.playing && PAD.activeKey === k) stopWorshipPad();
      else startWorshipPad(k);
    });
  }

  function openPadsOverlay() { renderPadsUi(); $("ovPads").classList.remove("hidden"); }
  $("homePadsCard").addEventListener("click", openPadsOverlay);
  $("cnBtnOpenPads").addEventListener("click", () => { $("ovConnections").classList.add("hidden"); openPadsOverlay(); });
  $("padBtnBack").addEventListener("click", () => closeElAnim($("ovPads")));
  $("padBtnStopTop").addEventListener("click", stopWorshipPad);
  $("padPlayStopBtn").addEventListener("click", () => {
    haptic();
    if (PAD.playing) stopWorshipPad();
    else startWorshipPad(PAD.activeKey || "G");
  });
  $("padVolSlider").addEventListener("input", (e) => {
    PAD.vol = Number(e.target.value) / 100;
    $("padVolVal").textContent = `${e.target.value}%`;
    if (PAD.masterGain && PAD.ctx) PAD.masterGain.gain.setTargetAtTime(PAD.vol * 0.44, PAD.ctx.currentTime, 0.08);
  });
  $("padToneSlider").addEventListener("input", (e) => {
    PAD.toneHz = Number(e.target.value);
    $("padToneVal").textContent = `${PAD.toneHz} Hz`;
    if (PAD.ctx) applyPadTone(PAD.ctx.currentTime);
  });
  $("padShimSlider").addEventListener("input", (e) => {
    PAD.shimmer = Number(e.target.value) / 100;
    $("padShimVal").textContent = `${e.target.value}%`;
    if (PAD.curLayer?.shimGain && PAD.ctx) {
      PAD.curLayer.shimGain.gain.setTargetAtTime(PAD.shimmer * 0.42 * (PAD.curLayer.shimmerMul || 1), PAD.ctx.currentTime, 0.08);
    }
  });
  $("padFadeSlider").addEventListener("input", (e) => {
    PAD.fadeSec = Number(e.target.value) / 10;
    $("padFadeVal").textContent = `${PAD.fadeSec.toFixed(1)} s`;
  });
  $("swPadsRig").addEventListener("click", () => {
    prefs.padsEnabled = !prefs.padsEnabled;
    if (!prefs.padsEnabled && PAD.playing) stopWorshipPad();
    applyPrefs();
    renderHome();
    toast(prefs.padsEnabled ? "Pads Ambientales activados en Inicio" : "Pads Ambientales ocultos");
  });
  $("svPadChip").addEventListener("click", () => {
    haptic();
    const k = $("svPadChip").dataset.padkey || "G";
    if (PAD.playing && PAD.activeKey === k) stopWorshipPad();
    else startWorshipPad(k);
  });

  /* ==================== OPTIONAL MODULE 3: M-VAVE / M-EFCS BLUETOOTH LE + USB-MIDI LIVE EDITOR ==================== */
  const MVAVE_PROFILES = {
    kptpro:   { name: "KPT Pro", banks: 30, perBank: 4, proto: "kptpro", movable: true, blkCount: 6 },
    mk300:    { name: "MK-300", banks: 40, perBank: 4, proto: "mk300", movable: true, blkCount: 11 },
    mk20:     { name: "MK-20", banks: 25, perBank: 4, proto: "mk20", movable: true, blkCount: 9 },
    blackbox: { name: "Blackbox / Tank-Mini", banks: 20, perBank: 4, proto: "blackbox", movable: true, blkCount: 6 },
    tankg:    { name: "Tank-G", banks: 9, perBank: 4, proto: "tankg", movable: false, blkCount: 6 },
    tankb:    { name: "Tank-B (Bajo)", banks: 9, perBank: 4, proto: "tankg", movable: false, blkCount: 6 },
    cubebaby: { name: "Cube Baby", banks: 12, perBank: 3, proto: "cubebaby", movable: false, blkCount: 5 },
    hush:     { name: "Microbox / Hush", banks: 10, perBank: 3, proto: "hush", movable: false, blkCount: 4 },
    chocolate:{ name: "Chocolate / Plus", banks: 8, perBank: 4, proto: "midi", movable: false, blkCount: 4 },
  };
  function mvIsBbFamily(prof) {
    return prof && (prof.proto === "blackbox" || prof.proto === "kptpro" || prof.proto === "mk300" || prof.proto === "mk20" || prof.proto === "cubebaby" || prof.proto === "hush");
  }

  // Per-pedal hardware block architectures (exact KPT Pro 142B & Blackbox 92B preserved + MK-300 11-blk, MK-20 9-blk, Cube Baby 5-blk, Microbox 4-blk)
  const BB_BLOCKS = [
    { id: 0, key: "fx",  label: "FX",  stateAddr: 0x08, modelAddr: 0x0E, knobBase: 0x14 },
    { id: 1, key: "amp", label: "AMP", stateAddr: 0x09, modelAddr: 0x0F, knobBase: 0x20 },
    { id: 2, key: "mod", label: "MOD", stateAddr: 0x0A, modelAddr: 0x10, knobBase: 0x2C },
    { id: 3, key: "dly", label: "DLY", stateAddr: 0x0B, modelAddr: 0x11, knobBase: 0x38 },
    { id: 4, key: "rev", label: "REV", stateAddr: 0x0C, modelAddr: 0x12, knobBase: 0x44 },
    { id: 5, key: "cab", label: "CAB", stateAddr: 0x0D, modelAddr: 0x13, knobBase: 0x50 },
  ];
  const KPT_BLOCKS = [
    { id: 0, key: "fx",  label: "FX",  stateAddr: 0x09, modelAddr: 0x10, knobBase: 0x18 },
    { id: 1, key: "amp", label: "AMP", stateAddr: 0x0A, modelAddr: 0x11, knobBase: 0x24 },
    { id: 2, key: "mod", label: "MOD", stateAddr: 0x0B, modelAddr: 0x12, knobBase: 0x30 },
    { id: 3, key: "dly", label: "DLY", stateAddr: 0x0C, modelAddr: 0x13, knobBase: 0x3C },
    { id: 4, key: "rev", label: "REV", stateAddr: 0x0D, modelAddr: 0x14, knobBase: 0x48 },
    { id: 5, key: "cab", label: "CAB", stateAddr: 0x0E, modelAddr: 0x15, knobBase: 0x54 },
  ];
  const MK300_BLOCKS = [
    { id: 0,  key: "nr",   label: "NR",   stateAddr: 0x08, modelAddr: 0x14, knobBase: 0x20 },
    { id: 1,  key: "wah",  label: "WAH",  stateAddr: 0x09, modelAddr: 0x15, knobBase: 0x2C },
    { id: 2,  key: "fx",   label: "COMP", stateAddr: 0x0A, modelAddr: 0x16, knobBase: 0x38 },
    { id: 3,  key: "ds",   label: "DS",   stateAddr: 0x0B, modelAddr: 0x17, knobBase: 0x44 },
    { id: 4,  key: "amp",  label: "AMP",  stateAddr: 0x0C, modelAddr: 0x18, knobBase: 0x50 },
    { id: 5,  key: "cab",  label: "CAB",  stateAddr: 0x0D, modelAddr: 0x19, knobBase: 0x5C },
    { id: 6,  key: "eq",   label: "EQ",   stateAddr: 0x0E, modelAddr: 0x1A, knobBase: 0x68 },
    { id: 7,  key: "mod",  label: "MOD",  stateAddr: 0x0F, modelAddr: 0x1B, knobBase: 0x74 },
    { id: 8,  key: "dly",  label: "DLY",  stateAddr: 0x10, modelAddr: 0x1C, knobBase: 0x80 },
    { id: 9,  key: "rev",  label: "REV",  stateAddr: 0x11, modelAddr: 0x1D, knobBase: 0x8C },
    { id: 10, key: "vol",  label: "VOL",  stateAddr: 0x12, modelAddr: 0x1E, knobBase: 0x98 },
  ];
  const MK20_BLOCKS = [
    { id: 0, key: "nr",  label: "NR",  stateAddr: 0x08, modelAddr: 0x12, knobBase: 0x1C },
    { id: 1, key: "ds",  label: "FX",  stateAddr: 0x09, modelAddr: 0x13, knobBase: 0x28 },
    { id: 2, key: "amp", label: "AMP", stateAddr: 0x0A, modelAddr: 0x14, knobBase: 0x34 },
    { id: 3, key: "cab", label: "CAB", stateAddr: 0x0B, modelAddr: 0x15, knobBase: 0x40 },
    { id: 4, key: "eq",  label: "EQ",  stateAddr: 0x0C, modelAddr: 0x16, knobBase: 0x4C },
    { id: 5, key: "mod", label: "MOD", stateAddr: 0x0D, modelAddr: 0x17, knobBase: 0x58 },
    { id: 6, key: "dly", label: "DLY", stateAddr: 0x0E, modelAddr: 0x18, knobBase: 0x64 },
    { id: 7, key: "rev", label: "REV", stateAddr: 0x0F, modelAddr: 0x19, knobBase: 0x70 },
    { id: 8, key: "vol", label: "VOL", stateAddr: 0x10, modelAddr: 0x1A, knobBase: 0x7C },
  ];
  const CUBEBABY_BLOCKS = [
    { id: 0, key: "amp", label: "AMP", stateAddr: 0x09, modelAddr: 0x0F, knobBase: 0x20 },
    { id: 1, key: "cab", label: "CAB", stateAddr: 0x0D, modelAddr: 0x13, knobBase: 0x50 },
    { id: 2, key: "mod", label: "MOD", stateAddr: 0x0A, modelAddr: 0x10, knobBase: 0x2C },
    { id: 3, key: "dly", label: "DLY", stateAddr: 0x0B, modelAddr: 0x11, knobBase: 0x38 },
    { id: 4, key: "rev", label: "REV", stateAddr: 0x0C, modelAddr: 0x12, knobBase: 0x44 },
  ];
  const HUSH_BLOCKS = [
    { id: 0, key: "amp", label: "AMP", stateAddr: 0x09, modelAddr: 0x0F, knobBase: 0x20 },
    { id: 1, key: "cab", label: "CAB", stateAddr: 0x0D, modelAddr: 0x13, knobBase: 0x50 },
    { id: 2, key: "mod", label: "MOD", stateAddr: 0x0A, modelAddr: 0x10, knobBase: 0x2C },
    { id: 3, key: "rev", label: "REV", stateAddr: 0x0C, modelAddr: 0x12, knobBase: 0x44 },
  ];
  function mvBbLayout(prof) {
    if (prof && prof.proto === "kptpro") {
      return { size: 142, chainLen: 7, stateBase: 0x09, modelBase: 0x10, blocks: KPT_BLOCKS, defaultChain: [0, 1, 5, 2, 4, 3] };
    }
    if (prof && prof.proto === "mk300") {
      return { size: 180, chainLen: 11, stateBase: 0x08, modelBase: 0x14, blocks: MK300_BLOCKS, defaultChain: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };
    }
    if (prof && prof.proto === "mk20") {
      return { size: 156, chainLen: 9, stateBase: 0x08, modelBase: 0x12, blocks: MK20_BLOCKS, defaultChain: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
    }
    if (prof && prof.proto === "cubebaby") {
      return { size: 92, chainLen: 5, stateBase: 0x08, modelBase: 0x0E, blocks: CUBEBABY_BLOCKS, defaultChain: [0, 1, 2, 3, 4] };
    }
    if (prof && prof.proto === "hush") {
      return { size: 92, chainLen: 4, stateBase: 0x08, modelBase: 0x0E, blocks: HUSH_BLOCKS, defaultChain: [0, 1, 2, 3] };
    }
    return { size: 92, chainLen: 6, stateBase: 0x08, modelBase: 0x0E, blocks: BB_BLOCKS, defaultChain: [0, 1, 5, 2, 4, 3] };
  }
  const BB_MODELS = {
    nr:  ["NoiseGate++", "AIGate MS", "Smart Gate", "Studio Gate"],
    wah: ["Cry Wah", "Vox V847", "Auto Wah", "Touch Filter"],
    fx:  ["NoiseGate++", "Boost", "Compress", "AIGate MS", "Opto Comp", "Ross Comp"],
    ds:  ["Tube Screamer", "Klon Centaur", "Timmy OD", "Blues Driver", "RAT Dist", "Big Muff Fuzz", "OCD Drive", "BB Preamp"],
    amp: ["1. Twin Clean", "2. Deluxe Clean", "3. AC30 Chime", "4. J120 Clean", "5. Plexi Crunch", "6. JCM800 Drive", "7. JCM900 Lead", "8. JVM HighGain", "9. Mesa LoneStar", "10. Dual Recto", "11. 5150 Lead", "12. Soldano SLO", "13. Engl Powerball", "14. Diezel VH4", "15. Friedman BE", "16. Orange Rocker", "17. Bogner Uberschall", "18. Bass SVT", "19. Bass B7K", "20. Acoustic Pre"],
    eq:  ["5-Band Graphic", "Parametric EQ", "Acoustic EQ", "Bass Sculpt"],
    mod: ["Chorus", "Phaser", "Tremolo", "Flanger", "Vibrato", "Univibe", "AutoFilter"],
    dly: ["Analog", "Duck", "Dtape", "Dual", "Lofi", "Reverse", "Ambient"],
    rev: ["Room", "Hall", "Swell", "Spring", "Shimmer", "Cloud", "Plate"],
    cab: ["1. AC-SeVin 2x10", "2. JVM 1960 4x12", "3. Mesa 4x12 V30", "4. Wangs 1x12", "5. Vox AC30 2x12", "6. HiFi 2x10", "7. Engl 4x12 V30", "8. V30 1x12 MD421", "9. Fender Twin 2x12", "10. Greenback 4x12", "11. Bogner 4x12", "12. Orange 4x12", "13. Recto 1x12", "14. Marshall 2x12", "15. EVH 4x12", "16. Matchless 2x12", "17. Ampeg 8x10", "18. Hartke 4x10", "19. Acoustic Dread", "20. User IR 20"],
    vol: ["Volume Pedal", "Boost +6dB", "Linear Taper"],
  };
  const BB_KNOBS = {
    nr:  ["Thresh", "Decay", "Release"],
    wah: ["Position", "Q-Factor", "Range", "Mix"],
    fx:  [["Gate"], ["Gate", "Gain"], ["Gate", "Sustain", "Attack", "Level"], ["Gate", "Bias"], ["Sustain", "Level", "Tone"], ["Sens", "Level", "Attack"]],
    ds:  ["Gain", "Tone", "Level", "Clip"],
    amp: ["Gain", "Level", "Bass", "Mid", "Treble"],
    eq:  ["100Hz", "250Hz", "800Hz", "2kHz", "6kHz", "Level"],
    mod: [["Speed", "Depth", "Mix"], ["Speed", "Depth", "Mix", "Feedback"], ["Speed", "Depth", "Bias"], ["Speed", "Depth", "Res", "Mix"], ["Speed", "Depth"], ["Speed", "Depth", "Mix"], ["Sens", "Depth", "Peak", "Mix", "Feedback"]],
    dly: [["Time", "Feedback", "Mix", "Phaser", "Pitch"], ["Time", "Feedback", "Mix", "Unpack", "Speed", "Depth"], ["Time", "Feedback", "Mix", "Grit", "Speed", "Depth"], ["Time", "Feedback", "Mix", "T-Mode", "Speed", "Depth"], ["Time", "Feedback", "Mix", "Grit", "Speed", "Depth"], ["Time", "Feedback", "Mix", "Tone"], ["Time", "Feedback", "Mix", "Shimmer", "Mod"]],
    rev: [["Decay", "Mix", "High Pass", "Low Pass", "Depth"], ["Decay", "Mix", "High Pass", "Low Pass", "Depth"], ["Decay", "Mix", "High Pass", "Low Pass", "Rise-T"], ["Decay", "Mix", "High Pass", "Low Pass", "Combs"], ["Decay", "Mix", "Tone", "Pitch", "Amount"], ["Decay", "Mix", "High Pass", "Low Pass", "Diffusion"], ["Decay", "Mix", "Pre-Dly", "Tone"]],
    cab: ["Level", "Low Cut", "High Cut"],
    vol: ["Volume", "Min", "Max"],
  };

  // Tank-G / Tank-B 21-byte preset architecture (verified from M-EFCS + tankg-control-center)
  const TG_AMPS = ["0. J120 Clean", "1. J900 Clean", "2. Vave TS OD", "3. RAT Fuzz/OD", "4. Vave HTS Lead", "5. Vave DS Metal", "6. MS Guv'nor", "7. J900 Heavy", "8. MS Bluesbreaker"];
  const TB_AMPS = ["0. Clean Studio", "1. Vintage Tube", "2. SVT Classic", "3. Modern Punch", "4. Warm Jazz", "5. Drive B7K", "6. Overdrive Bass", "7. Slap HiFi", "8. Fuzz Bass"];
  const TG_CABS = ["0. Sin CAB (Directo)", "1. AC-SeVin 2x10", "2. JVM 4x12 (SM57)", "3. MESA 4x12", "4. WANGS 1x12", "5. VOX AC30 2x12", "6. HiFi Yamaha 2x10", "7. ENGL 4x12 (V30)", "8. V30 1x12 (MD421)"];
  const TG_LED_COLORS = [
    { name: "Azul", r: 0, g: 160, b: 255 },
    { name: "Cian", r: 0, g: 240, b: 220 },
    { name: "Verde", r: 30, g: 220, b: 90 },
    { name: "Amarillo", r: 255, g: 210, b: 0 },
    { name: "Naranja", r: 255, g: 110, b: 0 },
    { name: "Rojo", r: 255, g: 25, b: 35 },
    { name: "Violeta", r: 175, g: 60, b: 255 },
    { name: "Blanco", r: 255, g: 255, b: 255 },
  ];
  const TG_FACTORY_NAMES = ["Limpio cristalino","Lead suave","Metal con gate","Distorsión eco","Limpio oscuro","Limpio sala","Overdrive TS","Crunch británico","Limpio chorus","RAT grueso","Rock chorus","Hard rock","Limpio phaser","Ambiente nube","Blues saturado","Fuzz espacial","Crunch Vox","Limpio Mesa","Trémolo vintage","Phaser 70s","Directo","Drive suave","Metal brillante","Metal con eco","Limpio spring","Blues medios","Crunch Guv'nor","Lead Guv'nor","Limpio Hi-Fi","Trémolo sat.","Bluesbreaker","Lead británico","Limpio brillante","RAT al máx.","Crunch spring","Solo con eco"];

  function makeDefaultBbState() {
    const knobs = [
      [50, 0, 0, 0, 0, 0],         // FX
      [45, 75, 55, 55, 60, 0],     // AMP
      [50, 50, 50, 50, 50, 0],     // MOD
      [50, 35, 25, 0, 0, 39],      // DLY
      [40, 20, 47, 49, 42, 0],     // REV
      [80, 15, 85, 0, 0, 0],       // CAB
    ];
    return {
      patchVol: 60,
      chain: [0, 1, 5, 2, 4, 3],
      states: [false, true, false, true, true, true],
      models: [0, 2, 0, 2, 5, 4],
      knobs,
      rawDump: null,
      selectedBlk: 1,
    };
  }
  function makeDefaultTgBank() {
    // 36 presets × 21 bytes default playable worship/rock bank
    return Array.from({ length: 36 }, (_, idx) => {
      const rec = new Uint8Array([1, 0, idx % 2 === 1 ? 1 : 0, 1, 12, idx % 9, 48, 66, 60, 62, 92, 20, 35, 25, 55, 42, 36, (idx % 8) + 1, 0, 160, 255]);
      return rec;
    });
  }

  const LS_MV_UI_PREFS = "os_mvave_ui_prefs_v1";
  const LS_MV_OFFLINE_LIB = "os_mvave_offline_lib_v1";
  function mvLoadUiPrefs() {
    try { return JSON.parse(localStorage.getItem(LS_MV_UI_PREFS) || "{}") || {}; } catch { return {}; }
  }
  function mvSaveUiPrefs() {
    try {
      localStorage.setItem(LS_MV_UI_PREFS, JSON.stringify({
        pedalStyle: MVAVE.pedalStyle,
        knobStyle: MVAVE.knobStyle,
        controlMode: MVAVE.controlMode,
        chainLayout: MVAVE.chainLayout,
        uiFont: MVAVE.uiFont,
        uiRadius: MVAVE.uiRadius,
        uiDensity: MVAVE.uiDensity,
        ambientGlow: !!MVAVE.ambientGlow,
        twoTapLock: MVAVE.twoTapLock !== false,
        tgLiveSync: !!MVAVE.tgLiveSync,
      }));
    } catch {}
  }
  function mvLoadOfflineLib() {
    try {
      const arr = JSON.parse(localStorage.getItem(LS_MV_OFFLINE_LIB) || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  function mvSaveOfflineLib() {
    try { localStorage.setItem(LS_MV_OFFLINE_LIB, JSON.stringify(MVAVE.offlineLib)); } catch {}
  }
  const _mvUiInit = mvLoadUiPrefs();

  const MVAVE = {
    connected: false,
    bleConnected: false,
    bleMode: "none",
    bleScanning: false,
    bleAddress: "",
    devName: "",
    bank: 0,
    slot: 0,
    nav: "param",           // "param" | "offline" | "tools" | "import"
    subTab: "looper",       // "looper" | "drum" | "settings" (inside Extras tab)
    connTab: "ble",         // "ble" | "usb" | "offline"
    editorMode: "preset",   // "preset" | "scenes"
    scenesOpen: false,
    activeScene: "base",    // "base" | "A" | "B" | "C" | "D"
    scenes: {},             // per-model/slot snapshots
    pedalStyle: _mvUiInit.pedalStyle === "mvave-hw" || _mvUiInit.pedalStyle === "gp200-hw" ? "mvave-hw" : "realistic",
    knobStyle: ["glyph", "hw", "classic"].includes(_mvUiInit.knobStyle) ? _mvUiInit.knobStyle : "glyph",
    controlMode: ["faders", "knobs"].includes(_mvUiInit.controlMode) ? _mvUiInit.controlMode : "faders",
    chainLayout: ["pinned", "scurve"].includes(_mvUiInit.chainLayout) ? _mvUiInit.chainLayout : "pinned",
    uiFont: ["sans", "mono", "tight"].includes(_mvUiInit.uiFont) ? _mvUiInit.uiFont : "sans",
    uiRadius: ["round", "soft", "sharp"].includes(_mvUiInit.uiRadius) ? _mvUiInit.uiRadius : "round",
    uiDensity: ["comfy", "normal", "compact"].includes(_mvUiInit.uiDensity) ? _mvUiInit.uiDensity : "normal",
    ambientGlow: _mvUiInit.ambientGlow !== false,
    twoTapLock: _mvUiInit.twoTapLock !== false,
    armedCtrlKey: null,
    tgLiveSync: !!_mvUiInit.tgLiveSync,
    knobPage: 0,
    undoStack: [],
    redoStack: [],
    copiedBlock: null,
    tapTimes: [],
    impTab: "amp",          // "amp" | "cab"
    musicVol: 80,
    looperVol: 75,
    looperAutoRec: 1,
    looperPos: 0,
    drumVol: 100,
    drumBpm: 88,
    drumSync: 2,
    globalEqOn: false,
    globalEq: [0, 1, 3, 4, 3], // dB -12..+12 for 100Hz, 250Hz, 800Hz, 2kHz, 10kHz
    inputGain: 0,
    impLevel: 100,
    impFiles: { amp: ["VOX_AC30_TIMMY.am4Data", "Fender_DRRI_Clean.am4Data", "Tube_Screamer_808.am4Data"], cab: ["4x12_Vintage30.wav", "VX_2x12_1964_Alnico.wav", "Acoustic_Taylor_IR.wav"] },
    bleDevices: new Map(),
    usbDevices: [],
    offlineLib: mvLoadOfflineLib(),
    activeOfflineId: "",
    bb: makeDefaultBbState(),
    tgBank: makeDefaultTgBank(),
    tgSelectedBlk: "amp",
    tgDirty: false,
    tgLiveTimer: 0,
    bleBuf: [],
    bleWaiters: [],
    knobTimers: {},
    lastTxAt: 0,
    keepaliveTimer: 0,
    autoConnectArmed: false,
    autoDetectedModel: "",
  };
  const LS_MV_LAST_BLE = "os_mvave_last_ble_v1";
  function mvLoadLastBle() {
    try { return JSON.parse(localStorage.getItem(LS_MV_LAST_BLE) || "null"); } catch { return null; }
  }
  function mvSaveLastBle(address, name, model) {
    if (!address) return;
    try { localStorage.setItem(LS_MV_LAST_BLE, JSON.stringify({ address, name: name || "", model: model || "" })); } catch {}
  }
  function mvDetectModelFromName(rawName) {
    const n = String(rawName || "").toLowerCase();
    if (n.includes("kpt")) return "kptpro";
    if (n.includes("mk-300") || n.includes("mk300") || n.includes("urm1000")) return "mk300";
    if (n.includes("mk-20") || n.includes("mk20") || n.includes("urm500") || n.includes("moyubox_plus") || n.includes("moyuboxplus")) return "mk20";
    if (n.includes("tank-b") || n.includes("tankb") || n.includes("tank_b")) return "tankb";
    if (n.includes("tank-g") || n.includes("tankg") || n.includes("tank_g")) return "tankg";
    if (n.includes("tank-mini") || n.includes("tankmini") || n.includes("tank_mini")) return "blackbox";
    if (n.includes("tank")) return "tankg";
    if (n.includes("hush") || n.includes("microbox")) return "hush";
    if (n.includes("cube")) return "cubebaby";
    if (n.includes("blackbox") || n.includes("black_box") || n.includes("pocket") || n.includes("moyubox") || n.includes("ampsim") || n.includes("baio") || n.includes("ke1") || n.includes("sk17")) return "blackbox";
    if (n.includes("chocolate") || n.includes("footctrl") || n.includes("midi") || n.includes("sinco") || n.includes("sk-1")) return "chocolate";
    return "";
  }
  function mvIsValidPerm(arr, n) {
    if (!arr || arr.length < n) return false;
    const seen = new Set();
    for (let i = 0; i < n; i++) {
      const v = arr[i];
      if (v < 0 || v >= n || seen.has(v)) return false;
      seen.add(v);
    }
    return seen.size === n;
  }
  async function mvAutoIdentifyAndSync() {
    if (!MVAVE.bleConnected) return;
    if (MVAVE.bleMode === "midi") {
      prefs.mvaveModel = "chocolate";
      MVAVE.autoDetectedModel = "chocolate";
      applyPrefs();
      mvSaveLastBle(MVAVE.bleAddress, MVAVE.devName, "chocolate");
      renderMvaveUi();
      toast("✓ Pedal reconocido automáticamente: Chocolate / BLE-MIDI");
      return;
    }
    if (MVAVE.bleMode !== "ae40") return;

    const nameHint = mvDetectModelFromName(MVAVE.devName);
    let detected = "";
    let decodedRam = false;

    // Step 1: If name strongly suggests Tank-G / Tank-B, verify Flash signature 0xA5 0x5A first
    if (nameHint === "tankg" || nameHint === "tankb") {
      const sig = await mvBleRead(0x00, 0x00, 2, 2, 4);
      if (sig && sig[0] === 0xA5 && sig[1] === 0x5A) {
        detected = nameHint;
      }
    }

    // Step 1b: Pedals with dedicated block layouts are trusted by BLE name (MK-300 / MK-20 / Cube Baby / Microbox)
    if (!detected && ["mk300", "mk20", "cubebaby", "hush"].includes(nameHint)) {
      detected = nameHint;
    }

    // Step 2: Probe 142-byte RAM layout (distinguishes KPT Pro 7-slot vs Blackbox/Tank-Mini 6-slot mathematically!)
    if (!detected) {
      const d142 = await mvBleRead(0x01, 0x00, 142, 2, 4);
      if (d142 && d142.length >= 142) {
        if (mvIsValidPerm(d142.slice(2, 9), 7)) {
          detected = "kptpro";
          prefs.mvaveModel = detected;
          bbDecodeDump(d142, MVAVE_PROFILES.kptpro);
          decodedRam = true;
        } else if (mvIsValidPerm(d142.slice(2, 8), 6)) {
          detected = nameHint === "cubebaby" ? "cubebaby" : "blackbox";
          prefs.mvaveModel = detected;
          bbDecodeDump(d142, MVAVE_PROFILES[detected]);
          decodedRam = true;
        }
      }
    }

    // Step 3: Fallback 92-byte Blackbox RAM read (older firmware rejects reads > 92B)
    if (!detected) {
      const d92 = await mvBleRead(0x01, 0x00, 92, 2, 4);
      if (d92 && d92.length >= 92 && mvIsValidPerm(d92.slice(2, 8), 6)) {
        detected = nameHint === "cubebaby" ? "cubebaby" : "blackbox";
        prefs.mvaveModel = detected;
        bbDecodeDump(d92, MVAVE_PROFILES[detected]);
        decodedRam = true;
      }
    }

    // Step 4: Fallback Tank-G / Tank-B Flash signature probe (even for generic BLE names!)
    if (!detected) {
      const sig = await mvBleRead(0x00, 0x00, 2, 2, 4);
      if (sig && sig[0] === 0xA5 && sig[1] === 0x5A) {
        detected = /bass|tank-?b/i.test(MVAVE.devName) ? "tankb" : "tankg";
      }
    }

    if (!detected) detected = nameHint || prefs.mvaveModel || "kptpro";
    prefs.mvaveModel = detected;
    MVAVE.autoDetectedModel = detected;
    applyPrefs();
    mvSaveLastBle(MVAVE.bleAddress, MVAVE.devName, detected);
    const prof = MVAVE_PROFILES[detected] || MVAVE_PROFILES.kptpro;
    renderMvaveUi();
    toast(`✓ Pedal reconocido automáticamente: ${prof.name}`);

    if (prof.proto === "tankg") {
      await tgReadFullBank(true);
    } else if (!decodedRam && mvIsBbFamily(prof)) {
      await bbReadLiveRam(true);
    }
  }

  const MV_BLK_COLORS = {
    nr: "#0284c7", gate: "#0284c7", fx: "#2563eb",
    wah: "#7c3aed", ds: "#ea580c",
    amp: "#dc2626",
    cab: "#d97706",
    eq: "#16a34a",
    mod: "#0891b2",
    dly: "#4f46e5",
    rev: "#0d9488",
    vol: "#64748b",
  };
  const MV_BLK_GP_FAM = {
    nr: "NR", gate: "NR", fx: "PRE", wah: "WAH", ds: "DST",
    amp: "AMP", cab: "CAB", eq: "EQ", mod: "MOD", dly: "DLY", rev: "RVB", vol: "VOL",
  };
  const MV_BLK_ICONS = {
    nr:   '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" stroke-dasharray="3 2"/></svg>',
    fx:   '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" stroke-dasharray="3 2"/></svg>',
    gate: '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" stroke-dasharray="3 2"/></svg>',
    wah:  '<svg class="os-ico" viewBox="0 0 24 24"><path d="M5 18l14-4v4H5z"/><path d="M7 14l10-3"/></svg>',
    ds:   '<svg class="os-ico" viewBox="0 0 24 24"><polyline points="3 14 7 6 11 18 15 8 19 14 21 12"/></svg>',
    amp:  '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.4" fill="currentColor"/><circle cx="10" cy="12" r="1.4" fill="currentColor"/><circle cx="14" cy="12" r="1.4" fill="currentColor"/><circle cx="18" cy="12" r="1.4" fill="currentColor"/></svg>',
    eq:   '<svg class="os-ico" viewBox="0 0 24 24"><line x1="6" y1="5" x2="6" y2="19"/><line x1="12" y1="5" x2="12" y2="19"/><line x1="18" y1="5" x2="18" y2="19"/><circle cx="6" cy="9" r="2"/><circle cx="12" cy="15" r="2"/><circle cx="18" cy="11" r="2"/></svg>',
    dly:  '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="3.5" stroke-dasharray="2 2"/></svg>',
    rev:  '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" stroke-dasharray="2 2"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
    mod:  '<svg class="os-ico" viewBox="0 0 24 24"><circle cx="9.5" cy="12" r="5.5"/><circle cx="14.5" cy="12" r="5.5"/></svg>',
    cab:  '<svg class="os-ico" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="3"/><circle cx="12" cy="8.5" r="2.2"/><circle cx="12" cy="15.5" r="2.5"/></svg>',
    vol:  '<svg class="os-ico" viewBox="0 0 24 24"><polygon points="4 16 20 8 20 16 4 16"/></svg>',
  };
  function mvPedalArtObj(blkKey, modelName = "") {
    return {
      familyName: MV_BLK_GP_FAM[blkKey] || "DST",
      name: String(modelName || blkKey || "").replace(/^\d+\.\s*/, ""),
      algorithmName: String(modelName || blkKey || "").replace(/^\d+\.\s*/, ""),
      isNone: false,
    };
  }
  function mvStockBlockSvg(blkKey, modelName = "") {
    const col = MV_BLK_COLORS[blkKey] || "#1a8cff";
    const glyphMap = {
      nr:   '<path d="M18 31h6l3-8 4 14 3-9 2 3h10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      fx:   '<polygon points="34,17 22,33 31,33 29,46 42,29 33,29" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>',
      gate: '<path d="M18 31h6l3-8 4 14 3-9 2 3h10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      wah:  '<path d="M19 39l26-10v10H19z" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><line x1="21" y1="33" x2="43" y2="25" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
      ds:   '<polyline points="17,36 23,22 29,40 35,23 41,35 47,29" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
      amp:  '<rect x="18" y="21" width="28" height="20" rx="3.5" fill="none" stroke="currentColor" stroke-width="2.4"/><line x1="18" y1="28" x2="46" y2="28" stroke="currentColor" stroke-width="2"/><circle cx="23" cy="24.5" r="1.4" fill="currentColor"/><circle cx="28" cy="24.5" r="1.4" fill="currentColor"/><circle cx="33" cy="24.5" r="1.4" fill="currentColor"/><circle cx="40" cy="24.5" r="1.6" fill="currentColor"/>',
      cab:  '<rect x="21" y="18" width="22" height="26" rx="4" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="32" cy="26" r="3.6" fill="none" stroke="currentColor" stroke-width="2.1"/><circle cx="32" cy="36.5" r="4.2" fill="none" stroke="currentColor" stroke-width="2.1"/>',
      eq:   '<line x1="23" y1="20" x2="23" y2="42" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><line x1="32" y1="20" x2="32" y2="42" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><line x1="41" y1="20" x2="41" y2="42" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><circle cx="23" cy="26" r="2.8" fill="currentColor"/><circle cx="32" cy="35" r="2.8" fill="currentColor"/><circle cx="41" cy="29" r="2.8" fill="currentColor"/>',
      mod:  '<path d="M18 31c3-7 7-7 10 0s7 7 10 0 5-7 8 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>',
      dly:  '<circle cx="27" cy="31" r="7.5" fill="none" stroke="currentColor" stroke-width="2.5"/><circle cx="39" cy="31" r="5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-dasharray="3 2.5"/>',
      rev:  '<circle cx="32" cy="31" r="11" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3.5 3"/><circle cx="32" cy="31" r="6.5" fill="none" stroke="currentColor" stroke-width="2.3"/><circle cx="32" cy="31" r="2.4" fill="currentColor"/>',
      vol:  '<polygon points="18,38 45,23 45,38" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>',
    };
    const g = glyphMap[blkKey] || glyphMap.fx;
    return `<svg viewBox="0 0 64 64" width="44" height="44" aria-hidden="true">
      <defs>
        <linearGradient id="mvStBg_${blkKey}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2a3140"/>
          <stop offset="100%" stop-color="#12161f"/>
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="15" fill="url(#mvStBg_${blkKey})" stroke="${col}" stroke-width="2.4"/>
      <rect x="8" y="8" width="48" height="4" rx="2" fill="${col}" opacity="0.88"/>
      <g style="color:${col};">${g}</g>
      <circle cx="32" cy="52" r="3.4" fill="#cbd5e1" stroke="#0f172a" stroke-width="1.4"/>
    </svg>`;
  }
  function mvPedalArtSvg(blkKey, modelName = "") {
    if (MVAVE.pedalStyle === "mvave-hw") {
      return mvStockBlockSvg(blkKey, modelName);
    }
    if (window.PedalArt && typeof window.PedalArt.render === "function") {
      try {
        return window.PedalArt.render(mvPedalArtObj(blkKey, modelName), "realistic");
      } catch (_) {}
    }
    return mvStockBlockSvg(blkKey, modelName);
  }
  function mvSkinColor(blkKey, modelName = "") {
    if (MVAVE.pedalStyle === "mvave-hw") {
      return MV_BLK_COLORS[blkKey] || "#1a8cff";
    }
    if (window.PedalArt && typeof window.PedalArt.skinColor === "function") {
      try {
        const c = window.PedalArt.skinColor(mvPedalArtObj(blkKey, modelName), "realistic");
        if (c && c.startsWith("#")) return c;
      } catch (_) {}
    }
    return MV_BLK_COLORS[blkKey] || "#1a8cff";
  }
  function mvEnsureBbForLayout(layout) {
    const bb = MVAVE.bb;
    const n = layout.blocks.length;
    if (!Array.isArray(bb.chain) || bb.chain.length !== n || bb.chain.some((id) => id < 0 || id >= n)) {
      bb.chain = layout.defaultChain ? [...layout.defaultChain] : layout.blocks.map((b) => b.id);
    }
    while (bb.states.length < n) bb.states.push(true);
    while (bb.models.length < n) bb.models.push(0);
    while (bb.knobs.length < n) bb.knobs.push([50, 50, 50, 50, 50, 50]);
    if (bb.selectedBlk < 0 || bb.selectedBlk >= n) {
      const ampIdx = layout.blocks.findIndex((b) => b.key === "amp");
      bb.selectedBlk = ampIdx >= 0 ? ampIdx : 0;
    }
  }

  /* EXACT LIVE STUDIO 3-STYLE ROTARY KNOB ENGINE (GLYPH LED RING | HARDWARE | CLASSIC) */
  function mvKnobArcPath(cx, cy, r, startDeg, endDeg) {
    const rad = (d) => (d * Math.PI) / 180;
    const x1 = cx + r * Math.cos(rad(startDeg)), y1 = cy + r * Math.sin(rad(startDeg));
    const x2 = cx + r * Math.cos(rad(endDeg)), y2 = cy + r * Math.sin(rad(endDeg));
    const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  function mvRotaryKnobSvg(val, max = 100, accent = "#1a8cff") {
    const n = Math.max(0, Math.min(1, (Number(val) || 0) / (max || 100)));
    const style = MVAVE.knobStyle || "glyph";
    const cx = 33, cy = 33, startDeg = 135, sweep = 270;
    const endDeg = startDeg + sweep * n;
    const ptrRad = (endDeg * Math.PI) / 180;
    const isLight = !prefs.darkMode;
    const offTrack = isLight ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.14)";
    const capBg = isLight ? "#f8fafc" : "#16181d";
    const capStroke = isLight ? "rgba(15,23,42,0.16)" : "rgba(255,255,255,0.16)";
    const ptrCol = isLight ? "#111418" : "#f5f7fa";

    if (style === "hw") {
      const bgArc = mvKnobArcPath(cx, cy, 25, startDeg, startDeg + sweep);
      const valArc = n > 0.008 ? mvKnobArcPath(cx, cy, 25, startDeg, endDeg) : "";
      const px = cx + 14 * Math.cos(ptrRad), py = cy + 14 * Math.sin(ptrRad);
      const ix = cx + 6 * Math.cos(ptrRad), iy = cy + 6 * Math.sin(ptrRad);
      return `<svg class="mv-kcell-svg" viewBox="0 0 66 66">
        <path d="${bgArc}" fill="none" stroke="${offTrack}" stroke-width="4.2" stroke-linecap="round"/>
        <path class="mv-k-arc" d="${valArc}" fill="none" stroke="${accent}" stroke-width="4.2" stroke-linecap="round"/>
        <circle cx="${cx}" cy="${cy}" r="18" fill="${capBg}" stroke="${capStroke}" stroke-width="1.6"/>
        <circle cx="${cx}" cy="${cy}" r="13.5" fill="none" stroke="${accent}" stroke-opacity="0.32" stroke-width="1"/>
        <line class="mv-k-ptr" x1="${ix.toFixed(1)}" y1="${iy.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
      </svg>`;
    }
    if (style === "classic") {
      let ticks = "";
      for (let i = 0; i <= 10; i++) {
        const deg = startDeg + (sweep * i) / 10;
        const rad = (deg * Math.PI) / 180;
        const x1 = cx + 22.5 * Math.cos(rad), y1 = cy + 22.5 * Math.sin(rad);
        const x2 = cx + 26.5 * Math.cos(rad), y2 = cy + 26.5 * Math.sin(rad);
        const lit = (i / 10) <= n + 0.01;
        ticks += `<line class="mv-k-tick" data-ti="${i}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${lit ? accent : offTrack}" stroke-width="${i % 5 === 0 ? 2.1 : 1.4}" stroke-linecap="round"/>`;
      }
      const px = cx + 15 * Math.cos(ptrRad), py = cy + 15 * Math.sin(ptrRad);
      return `<svg class="mv-kcell-svg" viewBox="0 0 66 66">${ticks}
        <circle cx="${cx}" cy="${cy}" r="18.5" fill="${capBg}" stroke="${capStroke}" stroke-width="1.8"/>
        <circle cx="${cx}" cy="${cy}" r="14" fill="none" stroke="${capStroke}" stroke-dasharray="2 3" stroke-width="1"/>
        <line class="mv-k-ptr" x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${accent}" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    }
    // Default: "glyph" (15-dot LED ring)
    const px = cx + 13 * Math.cos(ptrRad), py = cy + 13 * Math.sin(ptrRad);
    let dots = "";
    const total = 15;
    for (let i = 0; i < total; i++) {
      const frac = i / (total - 1);
      const deg = startDeg + sweep * frac;
      const rad = (deg * Math.PI) / 180;
      const x = cx + 25 * Math.cos(rad), y = cy + 25 * Math.sin(rad);
      const lit = frac <= n + 0.01;
      dots += `<circle class="mv-k-dot" data-di="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${lit ? 2.2 : 1.5}" fill="${lit ? accent : offTrack}"/>`;
    }
    return `<svg class="mv-kcell-svg" viewBox="0 0 66 66">${dots}<circle cx="${cx}" cy="${cy}" r="16" fill="${capBg}" stroke="${capStroke}" stroke-width="1.5"/><line class="mv-k-ptr" x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${ptrCol}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
  }

  function setMvArmedCtrl(key) {
    MVAVE.armedCtrlKey = key || null;
    const root = $("ovMvaveRig");
    if (!root) return;
    root.querySelectorAll(".mv-tfader[data-armkey], .mv-kcell[data-armkey], .mv-bar-ctrl[data-armkey]").forEach((el) => {
      el.classList.toggle("armed", !!key && el.dataset.armkey === key);
    });
  }

  function bindMvRotaryKnobs(container, onUpdate) {
    const isLight = !prefs.darkMode;
    const offTrack = isLight ? "rgba(15,23,42,0.14)" : "rgba(255,255,255,0.14)";
    container.querySelectorAll(".mv-kcell[data-kkey]").forEach((cell) => {
      const kkey = cell.dataset.kkey;
      const armKey = cell.dataset.armkey || `knob:${kkey}`;
      cell.dataset.armkey = armKey;
      const max = Number(cell.dataset.kmax) || 100;
      const accent = cell.dataset.kacc || "#1a8cff";
      let val = Number(cell.dataset.kval) || 0;
      let startY = 0, startX = 0, startVal = val, mode = null, activeId = null;

      function applyVisual(nextVal) {
        val = Math.max(0, Math.min(max, Math.round(nextVal)));
        cell.dataset.kval = String(val);
        const n = val / (max || 100);
        const cx = 33, cy = 33, startDeg = 135, sweep = 270;
        const endDeg = startDeg + sweep * n;
        const ptrRad = (endDeg * Math.PI) / 180;
        const style = MVAVE.knobStyle || "glyph";
        const ptr = cell.querySelector(".mv-k-ptr");
        if (ptr) {
          if (style === "hw") {
            ptr.setAttribute("x1", (cx + 6 * Math.cos(ptrRad)).toFixed(1));
            ptr.setAttribute("y1", (cy + 6 * Math.sin(ptrRad)).toFixed(1));
            ptr.setAttribute("x2", (cx + 14 * Math.cos(ptrRad)).toFixed(1));
            ptr.setAttribute("y2", (cy + 14 * Math.sin(ptrRad)).toFixed(1));
          } else {
            const len = style === "classic" ? 15 : 13;
            ptr.setAttribute("x2", (cx + len * Math.cos(ptrRad)).toFixed(1));
            ptr.setAttribute("y2", (cy + len * Math.sin(ptrRad)).toFixed(1));
          }
        }
        const arc = cell.querySelector(".mv-k-arc");
        if (arc) arc.setAttribute("d", n > 0.008 ? mvKnobArcPath(cx, cy, 25, startDeg, endDeg) : "");
        cell.querySelectorAll(".mv-k-dot").forEach((dot) => {
          const i = Number(dot.dataset.di) || 0;
          const lit = (i / 14) <= n + 0.01;
          dot.setAttribute("r", lit ? "2.2" : "1.5");
          dot.setAttribute("fill", lit ? accent : offTrack);
        });
        cell.querySelectorAll(".mv-k-tick").forEach((tk) => {
          const i = Number(tk.dataset.ti) || 0;
          const lit = (i / 10) <= n + 0.01;
          tk.setAttribute("stroke", lit ? accent : offTrack);
        });
        const outTxt = onUpdate(kkey, val, true);
        const num = cell.querySelector(".mv-kcell-val");
        if (num) num.textContent = String(outTxt ?? val);
      }

      const resetBtn = cell.querySelector(".mv-ctrl-reset");
      if (resetBtn) {
        resetBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
        resetBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          haptic();
          mvPushUndo();
          applyVisual(Math.round(max * 0.5));
        });
      }

      cell.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".mv-ctrl-reset")) return;
        activeId = e.pointerId;
        startY = e.clientY; startX = e.clientX; startVal = val;
        if (!MVAVE.twoTapLock || MVAVE.armedCtrlKey === armKey) {
          mode = "drag";
          mvPushUndo();
          cell.classList.add("dragging");
          try { cell.setPointerCapture(e.pointerId); } catch (_) {}
        } else {
          mode = "tap-arm";
        }
      });
      cell.addEventListener("pointermove", (e) => {
        if (e.pointerId !== activeId) return;
        if (mode === "drag") {
          const dy = startY - e.clientY;
          const dx = e.clientX - startX;
          const delta = Math.abs(dy) >= Math.abs(dx) ? dy : dx;
          const nextVal = startVal + (delta / 135) * max;
          if (Math.round(nextVal) !== val) applyVisual(nextVal);
        } else if (mode === "tap-arm") {
          if (Math.hypot(e.clientX - startX, e.clientY - startY) > 12) mode = "cancelled";
        }
      });
      const endDrag = (e) => {
        if (e.pointerId !== activeId) return;
        const endedMode = mode;
        activeId = null; mode = null;
        if (endedMode === "drag") {
          cell.classList.remove("dragging");
        } else if (endedMode === "tap-arm") {
          haptic();
          setMvArmedCtrl(armKey);
        }
      };
      cell.addEventListener("pointerup", endDrag);
      cell.addEventListener("pointercancel", endDrag);
    });
  }

  /* WIDE TACTILE STUDIO TOUCH FADER (52px THUMB-FRIENDLY DRAG BAR + 2-TAP ARM LOCK) */
  function mvTouchFaderHtml(key, label, val, max = 100, accent = "#1a8cff") {
    const v = Math.max(0, Math.min(max, Math.round(Number(val) || 0)));
    const pct = Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100));
    const armKey = `fader:${key}`;
    const isArmed = MVAVE.armedCtrlKey === armKey;
    return `
      <div class="mv-tfader ${isArmed ? "armed" : ""}" data-tfkey="${esc(key)}" data-armkey="${esc(armKey)}" data-tfmax="${max}" data-tfval="${v}" style="--deck-c:${accent};">
        <div class="mv-tfader-fill" style="width:${pct.toFixed(1)}%;"></div>
        <span class="mv-tfader-lbl">${esc(label)}</span>
        <div class="mv-tfader-right">
          <button type="button" class="mv-ctrl-reset" title="Centrar (50%)">↺</button>
          <span class="mv-tfader-val">${v}</span>
        </div>
      </div>`;
  }
  function bindMvTouchFaders(container, onValue) {
    container.querySelectorAll(".mv-tfader[data-tfkey]").forEach((bar) => {
      const key = bar.dataset.tfkey;
      const armKey = bar.dataset.armkey || `fader:${key}`;
      const max = Number(bar.dataset.tfmax) || 100;
      const fill = bar.querySelector(".mv-tfader-fill");
      const valEl = bar.querySelector(".mv-tfader-val");
      let val = Number(bar.dataset.tfval) || 0;
      let mode = null, activeId = null, startX = 0, startY = 0;

      const applyVal = (nv) => {
        const clamped = Math.max(0, Math.min(max, Math.round(nv)));
        if (clamped === val) return;
        val = clamped;
        bar.dataset.tfval = String(val);
        if (fill) fill.style.width = `${((val / max) * 100).toFixed(1)}%`;
        const disp = onValue ? onValue(key, val) : String(val);
        if (valEl) valEl.textContent = disp !== undefined ? disp : String(val);
      };

      const fromEvent = (e) => {
        const r = bar.getBoundingClientRect();
        const p = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
        applyVal(p * max);
      };

      const resetBtn = bar.querySelector(".mv-ctrl-reset");
      if (resetBtn) {
        resetBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
        resetBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          haptic();
          mvPushUndo();
          applyVal(Math.round(max * 0.5));
        });
      }

      bar.addEventListener("pointerdown", (e) => {
        if (e.target.closest(".mv-ctrl-reset")) return;
        activeId = e.pointerId;
        startX = e.clientX; startY = e.clientY;
        if (!MVAVE.twoTapLock || MVAVE.armedCtrlKey === armKey) {
          mode = "drag";
          mvPushUndo();
          bar.classList.add("dragging");
          try { bar.setPointerCapture(e.pointerId); } catch (_) {}
          fromEvent(e);
        } else {
          mode = "tap-arm";
        }
      });
      bar.addEventListener("pointermove", (e) => {
        if (e.pointerId !== activeId) return;
        if (mode === "drag") fromEvent(e);
        else if (mode === "tap-arm" && Math.hypot(e.clientX - startX, e.clientY - startY) > 12) mode = "cancelled";
      });
      const finish = (e) => {
        if (e.pointerId !== activeId) return;
        const endedMode = mode;
        activeId = null; mode = null;
        if (endedMode === "drag") {
          bar.classList.remove("dragging");
        } else if (endedMode === "tap-arm") {
          haptic();
          setMvArmedCtrl(armKey);
        }
      };
      bar.addEventListener("pointerup", finish);
      bar.addEventListener("pointercancel", finish);
    });
  }

  /* M-EFCS Official Blue Bar Slider (- [==== 64] + WITH 2-TAP ARM LOCK) */
  function mvBlueBarHtml(key, label, val, min, max, fmt = (v) => String(v)) {
    const pct = Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
    const armKey = `bar:${key}`;
    const isArmed = MVAVE.armedCtrlKey === armKey;
    return `
      <div class="mv-bar-ctrl ${isArmed ? "armed" : ""}" data-barkey="${esc(key)}" data-armkey="${esc(armKey)}" data-bmin="${min}" data-bmax="${max}" data-bval="${val}">
        <button type="button" class="mv-bar-step" data-bstep="-1">−</button>
        <div class="mv-bar-track">
          <div class="mv-bar-fill" style="width:${pct.toFixed(1)}%;"></div>
          <span class="mv-bar-lbl">${esc(label)}</span>
          <span class="mv-bar-num">${esc(fmt(val))}</span>
        </div>
        <button type="button" class="mv-bar-step" data-bstep="1">+</button>
      </div>`;
  }
  function bindMvBlueBars(container, onBarChange, fmtMap = {}) {
    container.querySelectorAll(".mv-bar-ctrl[data-barkey]").forEach((bar) => {
      const key = bar.dataset.barkey;
      const armKey = bar.dataset.armkey || `bar:${key}`;
      const min = Number(bar.dataset.bmin), max = Number(bar.dataset.bmax);
      const track = bar.querySelector(".mv-bar-track");
      const fill = bar.querySelector(".mv-bar-fill");
      const num = bar.querySelector(".mv-bar-num");
      const fmt = fmtMap[key] || ((v) => String(v));
      const setVal = (nv) => {
        const v = Math.max(min, Math.min(max, Math.round(nv)));
        bar.dataset.bval = String(v);
        if (fill) fill.style.width = `${(((v - min) / (max - min)) * 100).toFixed(1)}%`;
        if (num) num.textContent = fmt(v);
        onBarChange(key, v);
      };
      bar.querySelectorAll("[data-bstep]").forEach((btn) => btn.onclick = () => {
        haptic();
        if (MVAVE.twoTapLock && MVAVE.armedCtrlKey !== armKey) { setMvArmedCtrl(armKey); return; }
        setVal(Number(bar.dataset.bval) + Number(btn.dataset.bstep));
      });
      if (track) {
        const fromEv = (e) => {
          const rect = track.getBoundingClientRect();
          const p = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
          setVal(min + p * (max - min));
        };
        let mode = null, activeId = null, sx = 0, sy = 0;
        track.addEventListener("pointerdown", (e) => {
          activeId = e.pointerId; sx = e.clientX; sy = e.clientY;
          if (!MVAVE.twoTapLock || MVAVE.armedCtrlKey === armKey) {
            mode = "drag";
            try { track.setPointerCapture(e.pointerId); } catch (_) {}
            fromEv(e);
          } else {
            mode = "tap-arm";
          }
        });
        track.addEventListener("pointermove", (e) => {
          if (e.pointerId !== activeId) return;
          if (mode === "drag") fromEv(e);
          else if (mode === "tap-arm" && Math.hypot(e.clientX - sx, e.clientY - sy) > 12) mode = "cancelled";
        });
        const done = (e) => {
          if (e.pointerId !== activeId) return;
          const ended = mode; activeId = null; mode = null;
          if (ended === "tap-arm") { haptic(); setMvArmedCtrl(armKey); }
        };
        track.addEventListener("pointerup", done);
        track.addEventListener("pointercancel", done);
      }
    });
  }

  /* ---------- UNIFIED M-VAVE BLE FRAMING (00 59 PROTOCOL FOR BLACKBOX & TANK-G/B) ---------- */
  function mvHexToBytes(h) {
    const clean = String(h || "").replace(/[^0-9a-fA-F]/g, "");
    const out = [];
    for (let i = 0; i + 1 < clean.length; i += 2) out.push(parseInt(clean.slice(i, i + 2), 16));
    return out;
  }
  function mvBytesToHex(arr) {
    return Array.from(arr, (b) => (b & 0xFF).toString(16).padStart(2, "0")).join("");
  }
  function mvLe32(v) {
    return [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
  }
  function mvBleFrame(cmd, space, addr, len, data = [], mem = 4) {
    const f1 = mvLe32(((addr & 0xFFFFFF) << 8) | (mem & 0xFF));
    const f2 = mvLe32(((len & 0xFFFFFF) << 8) | ((space & 0x0F) << 4));
    const payload = [...f1, ...f2, ...data];
    let sum = 0;
    for (let i = 0; i < payload.length; i++) sum += payload[i];
    const ck = (0xFF - (sum & 0xFF)) & 0xFF;
    return [0x00, 0x59, cmd & 0xFF, payload.length & 0xFF, (payload.length >>> 8) & 0xFF, 0x00, ...payload, ck];
  }
  function mvBlePushBytes(bytes) {
    MVAVE.bleBuf.push(...bytes);
    const out = [];
    for (;;) {
      let start = -1;
      for (let i = 0; i < MVAVE.bleBuf.length - 1; i++) {
        if (MVAVE.bleBuf[i] === 0x00 && MVAVE.bleBuf[i + 1] === 0x59) { start = i; break; }
      }
      if (start < 0) { MVAVE.bleBuf = MVAVE.bleBuf.slice(-1); return out; }
      if (start > 0) MVAVE.bleBuf = MVAVE.bleBuf.slice(start);
      if (MVAVE.bleBuf.length < 6) return out;
      const plen = MVAVE.bleBuf[3] | (MVAVE.bleBuf[4] << 8);
      const total = 6 + plen + 1;
      if (total > 4096) { MVAVE.bleBuf = MVAVE.bleBuf.slice(2); continue; }
      if (MVAVE.bleBuf.length < total) return out;
      const frame = MVAVE.bleBuf.slice(0, total);
      MVAVE.bleBuf = MVAVE.bleBuf.slice(total);
      const payload = frame.slice(6, -1);
      let sum = 0;
      for (let i = 0; i < payload.length; i++) sum += payload[i];
      const expectedCk = (0xFF - (sum & 0xFF)) & 0xFF;
      if (expectedCk === frame[total - 1]) {
        out.push({ cmd: frame[2], payload, raw: frame });
      }
    }
  }
  function mvBleSendFrame(frameBytes) {
    if (!HAS_ANDROID || typeof ANDROID.bleWriteHex !== "function" || !MVAVE.bleConnected || MVAVE.bleMode !== "ae40") return false;
    MVAVE.lastTxAt = Date.now();
    return !!ANDROID.bleWriteHex(mvBytesToHex(frameBytes));
  }
  function mvStopKeepalive() {
    if (MVAVE.keepaliveTimer) {
      clearInterval(MVAVE.keepaliveTimer);
      MVAVE.keepaliveTimer = 0;
    }
  }
  function mvStartKeepalive() {
    mvStopKeepalive();
    MVAVE.keepaliveTimer = setInterval(() => {
      if (!MVAVE.bleConnected || MVAVE.bleMode !== "ae40") { mvStopKeepalive(); return; }
      if (MVAVE.bleWaiters.length > 0) return;
      if (Date.now() - MVAVE.lastTxAt < 4200) return;
      // Lightweight 2-byte RAM read keeps Jieli BLE supervision link alive without altering tone
      mvBleSendFrame(mvBleFrame(0x23, 0x01, 0x00, 2, [], 4));
    }, 5000);
  }
  function mvBleTransact(frameBytes, acceptFn, timeoutMs = 2400) {
    return new Promise((resolve) => {
      const waiter = { accept: acceptFn, resolve };
      MVAVE.bleWaiters.push(waiter);
      const tmr = setTimeout(() => {
        const idx = MVAVE.bleWaiters.indexOf(waiter);
        if (idx >= 0) { MVAVE.bleWaiters.splice(idx, 1); resolve(null); }
      }, timeoutMs);
      waiter.timer = tmr;
      if (!mvBleSendFrame(frameBytes)) {
        clearTimeout(tmr);
        const idx = MVAVE.bleWaiters.indexOf(waiter);
        if (idx >= 0) MVAVE.bleWaiters.splice(idx, 1);
        resolve(null);
      }
    });
  }
  async function mvBleRead(space, addr, len, retries = 3, mem = 4) {
    const frame = mvBleFrame(0x23, space, addr, len, [], mem);
    const echo = frame.slice(6, 14);
    for (let r = 0; r < retries; r++) {
      const data = await mvBleTransact(frame, (f) => {
        if (f.cmd === 0x23 && f.payload.length >= 8 + len && echo.every((b, j) => f.payload[j] === b)) {
          return f.payload.slice(8, 8 + len);
        }
        return null;
      }, 1700);
      if (data) return data;
    }
    return null;
  }
  async function mvBleWrite(space, addr, data, mem = 4, waitAck = true) {
    const frame = mvBleFrame(0x22, space, addr, data.length, data, mem);
    if (!waitAck) return mvBleSendFrame(frame);
    const ok = await mvBleTransact(frame, (f) => (f.cmd === 0x00 && f.payload.length >= 1 && f.payload[0] === 0x00 ? true : null), 1600);
    return !!ok;
  }

  /* ---------- KPT PRO (142B), MK-300 (180B), MK-20 (156B) & BLACKBOX/CUBE/HUSH (92B) DYNAMIC PROTOCOL OPS ---------- */
  function bbDecodeDump(dump, prof) {
    const layout = mvBbLayout(prof);
    if (!dump || dump.length < Math.min(92, layout.size)) return;
    const bb = MVAVE.bb;
    const n = layout.blocks.length;
    mvEnsureBbForLayout(layout);
    bb.rawDump = Array.from(dump.slice(0, Math.min(dump.length, layout.size)));
    bb.patchVol = Math.max(0, Math.min(100, dump[0] | (dump[1] << 8)));
    const rawChain = Array.from(dump.slice(2, 2 + layout.chainLen)).filter((x) => x >= 0 && x < n);
    if (rawChain.length === n && new Set(rawChain).size === n) bb.chain = rawChain;
    layout.blocks.forEach((blk) => {
      if (blk.stateAddr < dump.length) bb.states[blk.id] = dump[blk.stateAddr] !== 0;
      if (blk.modelAddr < dump.length) bb.models[blk.id] = dump[blk.modelAddr] || 0;
      if (!Array.isArray(bb.knobs[blk.id])) bb.knobs[blk.id] = [50, 50, 50, 50, 50, 0];
      for (let k = 0; k < 6; k++) {
        const a = blk.knobBase + k * 2;
        if (a + 1 < dump.length) {
          bb.knobs[blk.id][k] = Math.max(0, Math.min(100, dump[a] | (dump[a + 1] << 8)));
        }
      }
    });
  }
  function bbEncodeDump(prof) {
    const layout = mvBbLayout(prof);
    const bb = MVAVE.bb;
    const n = layout.blocks.length;
    mvEnsureBbForLayout(layout);
    const d = (bb.rawDump && bb.rawDump.length === layout.size) ? Array.from(bb.rawDump) : new Array(layout.size).fill(0);
    d[0] = bb.patchVol & 0xFF; d[1] = (bb.patchVol >>> 8) & 0xFF;
    for (let i = 0; i < n && (2 + i) < d.length; i++) d[2 + i] = bb.chain[i] ?? i;
    if (layout.chainLen === 7 && n === 6 && (2 + 6) < d.length) d[2 + 6] = 6;
    layout.blocks.forEach((blk) => {
      if (blk.stateAddr < d.length) d[blk.stateAddr] = bb.states[blk.id] ? 1 : 0;
      if (blk.modelAddr < d.length) d[blk.modelAddr] = bb.models[blk.id] || 0;
      const arr = bb.knobs[blk.id] || [];
      for (let k = 0; k < 6; k++) {
        const v = Math.max(0, Math.min(100, Math.round(arr[k] ?? 50)));
        const a = blk.knobBase + k * 2;
        if (a + 1 < d.length) { d[a] = v & 0xFF; d[a + 1] = (v >>> 8) & 0xFF; }
      }
    });
    return d;
  }
  async function bbReadLiveRam(silent = false) {
    if (!MVAVE.bleConnected || MVAVE.bleMode !== "ae40") {
      if (!silent) toast("Conectá tu pedal M-VAVE por Bluetooth primero", true);
      return false;
    }
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const layout = mvBbLayout(prof);
    const dump = await mvBleRead(0x01, 0x00, layout.size, 3, 4);
    if (!dump) {
      if (!silent) toast("El pedal no devolvió el estado RAM (verificá el modelo)", true);
      return false;
    }
    bbDecodeDump(dump, prof);
    renderMvaveUi();
    if (!silent) toast("✓ Estado en vivo leído del pedal");
    return true;
  }
  function bbSendLiveParam(addr, bytes) {
    if (MVAVE.bleConnected && MVAVE.bleMode === "ae40") {
      mvBleSendFrame(mvBleFrame(0x22, 0x01, addr, bytes.length, bytes, 4));
    }
  }
  async function bbSaveFlash(slot) {
    if (!MVAVE.bleConnected || MVAVE.bleMode !== "ae40") return toast("Conectá tu pedal por Bluetooth para guardar en Flash", true);
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const layout = mvBbLayout(prof);
    const dump = bbEncodeDump(prof);
    toast(`Guardando en Flash (${mvaveSlotLabel(slot)})...`);
    const ok = await mvBleWrite(0x00, slot * layout.size, dump, 4, true);
    await mvBleWrite(0x0F, 0, [], 4, false);
    toast(ok ? `✓ Preset ${mvaveSlotLabel(slot)} guardado en el pedal` : "Error escribiendo Flash del pedal", !ok);
  }

  /* ---------- TANK-G / TANK-B LIVE PROTOCOL OPS (758-BYTE BANK / 21-BYTE RECORD) ---------- */
  async function tgReadFullBank(silent = false) {
    if (!MVAVE.bleConnected || MVAVE.bleMode !== "ae40") {
      if (!silent) toast("Conectá tu Tank-G / Tank-B por Bluetooth primero", true);
      return false;
    }
    if (!silent) toast("Leyendo los 36 presets por Bluetooth...");
    const bytes = [];
    for (let addr = 0; addr < 758; addr += 200) {
      const chunkLen = Math.min(200, 758 - addr);
      const chunk = await mvBleRead(0x00, addr, chunkLen, 3, 4);
      if (!chunk) {
        if (!silent) toast("Error leyendo banco Tank-G por Bluetooth", true);
        return false;
      }
      bytes.push(...chunk);
    }
    if (bytes[0] !== 0xA5 || bytes[1] !== 0x5A) {
      if (!silent) toast("Respuesta recibida, pero la firma no coincide con Tank-G (probá modo Blackbox)", true);
      return false;
    }
    for (let s = 0; s < 36; s++) {
      const off = 2 + s * 21;
      MVAVE.tgBank[s] = Uint8Array.from(bytes.slice(off, off + 21));
    }
    MVAVE.tgDirty = false;
    renderMvaveUi();
    if (!silent) toast("✓ 36 presets sincronizados desde el pedal");
    return true;
  }
  async function tgSaveSlot(slot, silent = false) {
    if (!MVAVE.bleConnected || MVAVE.bleMode !== "ae40") {
      if (!silent) toast("Conectá tu Tank-G / Tank-B por Bluetooth primero", true);
      return false;
    }
    const rec = Array.from(MVAVE.tgBank[slot] || new Uint8Array(21));
    const ok1 = await mvBleWrite(0x00, 2 + 21 * slot, rec, 4, true);
    const ok2 = ok1 ? await mvBleWrite(0x0F, 0, [], 4, true) : false;
    if (ok1 && ok2) {
      MVAVE.tgDirty = false;
      if (!silent) toast(`✓ Preset ${mvaveSlotLabel(slot)} guardado en la pedalera`);
      return true;
    }
    if (!silent) toast("La pedalera no confirmó el guardado", true);
    return false;
  }

  /* ---------- UNIFIED PRESET SELECTOR (BLE AE40 + BLE-MIDI + USB-MIDI) ---------- */
  async function mvSelectPreset(pc, silent = false) {
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const maxSlots = prof.banks * prof.perBank;
    const slot = Math.max(0, Math.min(maxSlots - 1, Number(pc) || 0));
    MVAVE.slot = slot;
    MVAVE.bank = Math.floor(slot / prof.perBank);

    if (MVAVE.bleConnected && MVAVE.bleMode === "ae40") {
      mvBleSendFrame(mvBleFrame(0x22, 0x0E, slot, 1, [0x01], 4));
      if (mvIsBbFamily(prof)) {
        setTimeout(() => {
          mvBleSendFrame(mvBleFrame(0x22, 0x0F, 0, 0, [], 4));
          setTimeout(() => bbReadLiveRam(true), 240);
        }, 80);
      }
    } else if (MVAVE.bleConnected && MVAVE.bleMode === "midi" && HAS_ANDROID && typeof ANDROID.bleSendMidi === "function") {
      ANDROID.bleSendMidi(0xC0 | ((prefs.mvaveChan || 0) & 0x0F), slot & 0x7F, 0);
    } else if (MVAVE.connected && HAS_ANDROID && typeof ANDROID.mvaveSendPc === "function") {
      ANDROID.mvaveSendPc(prefs.mvaveChan || 0, slot);
    }
    renderMvaveUi();
    if (!silent) toast(`M-VAVE → ${mvaveSlotLabel(slot)}`);
  }

  function mvaveSlotLabel(pc) {
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    if (prof.proto === "tankg") {
      const b = Math.floor(pc / 4) + 1;
      const ch = ["A", "B", "C", "D"][pc % 4] || "A";
      return `${b}${ch}`;
    }
    if (mvIsBbFamily(prof)) {
      return `P${String(pc + 1).padStart(2, "0")}`;
    }
    const b = Math.floor(pc / prof.perBank) + 1;
    const ch = ["A", "B", "C", "D"][pc % prof.perBank] || "A";
    return `${String(b).padStart(2, "0")}-${ch}`;
  }

  function mvSendKnobThrottled(addr, val) {
    const k = String(addr);
    clearTimeout(MVAVE.knobTimers[k]);
    MVAVE.knobTimers[k] = setTimeout(() => {
      const v = Math.max(0, Math.min(100, Math.round(val)));
      bbSendLiveParam(addr, [v & 0xFF, (v >>> 8) & 0xFF]);
    }, 45);
  }

  function renderMvBleDevices() {
    const wrap = $("mvBleDevList");
    if (!wrap) return;
    const list = Array.from(MVAVE.bleDevices.values()).sort((a, b) => {
      if (a.address === MVAVE.bleAddress && MVAVE.bleConnected) return -1;
      if (b.address === MVAVE.bleAddress && MVAVE.bleConnected) return 1;
      if (a.isMvave !== b.isMvave) return a.isMvave ? -1 : 1;
      return (b.rssi || -100) - (a.rssi || -100);
    });
    if (!list.length) {
      wrap.innerHTML = `<div class="os-muted" style="font-size:12px;text-align:center;padding:6px 0;">
        ${MVAVE.bleScanning ? "Escaneando pedales Bluetooth cercanos..." : "Encendé tu pedal M-VAVE y tocá <strong>Buscar</strong> para conectarlo por Bluetooth."}
      </div>`;
      return;
    }
    const modelLabel = (m) => ({ kptpro: "KPT PRO", mk300: "MK-300", mk20: "MK-20", blackbox: "BLACKBOX", tankg: "TANK-G", tankb: "TANK-B", cubebaby: "CUBE BABY", hush: "MICROBOX", chocolate: "BLE-MIDI", unknown: "BLE" }[m] || "BLE");
    wrap.innerHTML = list.map((d) => {
      const isConn = MVAVE.bleConnected && MVAVE.bleAddress === d.address;
      const badgeCls = d.detectedModel === "chocolate" || d.hasMidi ? "os-ble-badge midi" : "os-ble-badge";
      return `
        <div class="os-ble-dev ${isConn ? "connected" : ""}">
          <div style="min-width:0;flex:1;">
            <div class="os-row" style="gap:6px;flex-wrap:wrap;">
              <strong style="font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(d.name)}</strong>
              <span class="${badgeCls}">${modelLabel(d.detectedModel)}</span>
            </div>
            <div class="os-muted" style="font-size:11px;font-family:var(--mono);">${esc(d.address)}${d.bonded ? " · Vinculado" : ""}${d.rssi ? ` · ${d.rssi} dBm` : ""}</div>
          </div>
          <button type="button" class="os-btn os-btn-sm ${isConn ? "os-btn-danger" : "os-btn-primary"}" data-bleconn="${esc(d.address)}" data-blename="${esc(d.name)}" data-blemod="${esc(d.detectedModel)}" style="flex-shrink:0;">
            ${isConn ? "Salir" : "Conectar"}
          </button>
        </div>
      `;
    }).join("");
    wrap.querySelectorAll("[data-bleconn]").forEach((btn) => btn.onclick = () => {
      haptic();
      const addr = btn.dataset.bleconn;
      if (MVAVE.bleConnected && MVAVE.bleAddress === addr) {
        if (HAS_ANDROID && typeof ANDROID.bleDisconnect === "function") ANDROID.bleDisconnect();
        return;
      }
      const mod = btn.dataset.blemod;
      if (mod && MVAVE_PROFILES[mod]) {
        prefs.mvaveModel = mod;
        applyPrefs();
      }
      MVAVE.bleAddress = addr;
      if (HAS_ANDROID && typeof ANDROID.bleConnect === "function") {
        ANDROID.bleConnect(addr, btn.dataset.blename || "M-VAVE");
      } else {
        toast("Conexión BLE disponible desde el APK de Android", true);
      }
    });
  }

  /* ---------- UNDO/REDO, SCENES A-D, TANK-G LIVE SYNC & OFFLINE ENGINE ---------- */
  function mvSnapshotState() {
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    return {
      model: prefs.mvaveModel || "kptpro",
      slot: MVAVE.slot,
      bb: {
        patchVol: MVAVE.bb.patchVol,
        chain: [...MVAVE.bb.chain],
        states: [...MVAVE.bb.states],
        models: [...MVAVE.bb.models],
        knobs: MVAVE.bb.knobs.map((a) => [...a]),
      },
      tgRec: prof.proto === "tankg" ? Array.from(MVAVE.tgBank[Math.max(0, Math.min(35, MVAVE.slot))] || new Uint8Array(21)) : null,
    };
  }
  function mvPushUndo() {
    MVAVE.undoStack.push(mvSnapshotState());
    if (MVAVE.undoStack.length > 30) MVAVE.undoStack.shift();
    MVAVE.redoStack = [];
    mvUpdateUndoRedoBtns();
  }
  function mvUpdateUndoRedoBtns() {
    if ($("mvBtnUndo")) $("mvBtnUndo").disabled = MVAVE.undoStack.length === 0;
    if ($("mvBtnRedo")) $("mvBtnRedo").disabled = MVAVE.redoStack.length === 0;
  }
  function mvApplySnapshot(snap, pushBle = true) {
    if (!snap) return;
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const layout = mvBbLayout(prof);
    if (snap.bb && mvIsBbFamily(prof)) {
      const prev = MVAVE.bb;
      MVAVE.bb.patchVol = snap.bb.patchVol ?? prev.patchVol;
      MVAVE.bb.chain = [...(snap.bb.chain || prev.chain)];
      MVAVE.bb.states = [...(snap.bb.states || prev.states)];
      MVAVE.bb.models = [...(snap.bb.models || prev.models)];
      MVAVE.bb.knobs = (snap.bb.knobs || prev.knobs).map((a) => [...a]);
      if (pushBle && MVAVE.bleConnected && MVAVE.bleMode === "ae40") {
        // Send live deltas to pedal RAM immediately
        const wireChain = layout.chainLen === 7 && layout.blocks.length === 6 ? [...MVAVE.bb.chain, 6] : MVAVE.bb.chain;
        bbSendLiveParam(0x02, wireChain);
        layout.blocks.forEach((blk) => {
          bbSendLiveParam(blk.stateAddr, [MVAVE.bb.states[blk.id] ? 1 : 0]);
          bbSendLiveParam(blk.modelAddr, [(MVAVE.bb.models[blk.id] || 0) & 0xFF]);
          const arr = MVAVE.bb.knobs[blk.id] || [];
          for (let k = 0; k < Math.min(6, arr.length); k++) {
            const v = Math.max(0, Math.min(100, Math.round(arr[k] ?? 50)));
            bbSendLiveParam(blk.knobBase + k * 2, [v & 0xFF, (v >>> 8) & 0xFF]);
          }
        });
      }
    } else if (snap.tgRec && prof.proto === "tankg") {
      const sIdx = Math.max(0, Math.min(35, MVAVE.slot));
      MVAVE.tgBank[sIdx] = Uint8Array.from(snap.tgRec);
      MVAVE.tgDirty = true;
      if (pushBle && MVAVE.tgLiveSync) tgScheduleLiveSync();
    }
  }
  function mvUndo() {
    if (!MVAVE.undoStack.length) return;
    MVAVE.redoStack.push(mvSnapshotState());
    mvApplySnapshot(MVAVE.undoStack.pop(), true);
    haptic();
    renderMvaveUi();
  }
  function mvRedo() {
    if (!MVAVE.redoStack.length) return;
    MVAVE.undoStack.push(mvSnapshotState());
    mvApplySnapshot(MVAVE.redoStack.pop(), true);
    haptic();
    renderMvaveUi();
  }
  function mvSceneKey() {
    return `${prefs.mvaveModel || "kptpro"}:${MVAVE.slot}`;
  }
  function mvCaptureScene(scId) {
    const key = mvSceneKey();
    if (!MVAVE.scenes[key]) MVAVE.scenes[key] = {};
    MVAVE.scenes[key][scId] = mvSnapshotState();
    MVAVE.activeScene = scId;
    haptic();
    renderMvaveUi();
    toast(`✓ Escena ${scId.toUpperCase()} capturada`);
  }
  function mvSelectScene(scId) {
    const key = mvSceneKey();
    const bucket = MVAVE.scenes[key] || {};
    if (scId === "base") {
      if (bucket.base) mvApplySnapshot(bucket.base, true);
      MVAVE.activeScene = "base";
      haptic();
      renderMvaveUi();
      return;
    }
    if (!bucket.base) {
      if (!MVAVE.scenes[key]) MVAVE.scenes[key] = {};
      MVAVE.scenes[key].base = mvSnapshotState();
    }
    if (!bucket[scId]) {
      mvCaptureScene(scId);
      return;
    }
    mvApplySnapshot(bucket[scId], true);
    MVAVE.activeScene = scId;
    haptic();
    renderMvaveUi();
    toast(`Escena ${scId}`);
  }
  function tgScheduleLiveSync() {
    if (!MVAVE.tgLiveSync || !MVAVE.bleConnected || MVAVE.bleMode !== "ae40") return;
    clearTimeout(MVAVE.tgLiveTimer);
    MVAVE.tgLiveTimer = setTimeout(() => {
      const slot = Math.max(0, Math.min(35, MVAVE.slot));
      tgSaveSlot(slot, true);
    }, 260);
  }

  function mvSaveToOfflineLib(customName = "") {
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const snap = mvSnapshotState();
    const defName = customName || `${prof.name} ${mvaveSlotLabel(MVAVE.slot)}`;
    const entry = {
      id: `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: String(defName).trim().slice(0, 32) || "Preset M-VAVE",
      model: prefs.mvaveModel || "kptpro",
      modelName: prof.name,
      slotLabel: mvaveSlotLabel(MVAVE.slot),
      savedAt: Date.now(),
      snap,
    };
    MVAVE.offlineLib.unshift(entry);
    MVAVE.activeOfflineId = entry.id;
    mvSaveOfflineLib();
    renderMvOfflineLib();
    toast(`✓ Guardado offline: ${entry.name}`);
  }

  function renderMvOfflineLib() {
    const wrap = $("mvOffListWrap");
    const cnt = $("mvOffCountLbl");
    if (cnt) cnt.textContent = `${MVAVE.offlineLib.length} preset${MVAVE.offlineLib.length === 1 ? "" : "s"} guardado${MVAVE.offlineLib.length === 1 ? "" : "s"}`;
    if (!wrap) return;
    const q = ($("mvOffSearchInput")?.value || "").trim().toLowerCase();
    const list = MVAVE.offlineLib.filter((it) => !q || `${it.name} ${it.modelName} ${it.slotLabel}`.toLowerCase().includes(q));
    if (!list.length) {
      wrap.innerHTML = `<div class="os-muted" style="text-align:center;padding:18px 8px;font-size:12.5px;">
        ${MVAVE.offlineLib.length ? "Sin coincidencias para esa búsqueda." : "Todavía no tenés presets M-VAVE guardados offline.<br>Armá tu sonido en Studio y tocá <strong>＋ Guardar actual</strong>."}
      </div>`;
      return;
    }
    wrap.innerHTML = list.map((it) => {
      const dt = new Date(it.savedAt || Date.now()).toLocaleDateString();
      return `
        <div class="mv-off-item">
          <div class="mv-off-top">
            <div style="min-width:0;flex:1;">
              <strong style="font-size:13.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(it.name)}</strong>
              <span class="os-muted" style="font-size:11px;font-family:var(--mono);">${esc(it.modelName || it.model)} · ${esc(it.slotLabel || "")} · ${dt}</span>
            </div>
            <button type="button" class="mv-gp-btn mv-gp-btn-red" data-mvoffload="${esc(it.id)}">Abrir</button>
          </div>
          <div class="mv-off-actions">
            <button type="button" class="mv-act-btn" style="height:28px;font-size:11px;" data-mvoffflash="${esc(it.id)}">⚡ Al pedal</button>
            <button type="button" class="mv-act-btn" style="height:28px;font-size:11px;" data-mvoffren="${esc(it.id)}">Renombrar</button>
            <button type="button" class="mv-act-btn" style="height:28px;font-size:11px;" data-mvoffclone="${esc(it.id)}">Clonar</button>
            <button type="button" class="mv-act-btn" style="height:28px;font-size:11px;margin-left:auto;" data-mvoffdel="${esc(it.id)}">✕</button>
          </div>
        </div>`;
    }).join("");

    wrap.querySelectorAll("[data-mvoffload]").forEach((b) => b.onclick = () => {
      const it = MVAVE.offlineLib.find((x) => x.id === b.dataset.mvoffload);
      if (!it) return;
      haptic();
      if (it.model && MVAVE_PROFILES[it.model]) { prefs.mvaveModel = it.model; applyPrefs(); }
      mvPushUndo();
      mvApplySnapshot(it.snap, true);
      MVAVE.activeOfflineId = it.id;
      MVAVE.nav = "param";
      MVAVE.subTab = "preset";
      renderMvaveUi();
      toast(`Cargado: ${it.name}`);
    });
    wrap.querySelectorAll("[data-mvoffflash]").forEach((b) => b.onclick = () => {
      const it = MVAVE.offlineLib.find((x) => x.id === b.dataset.mvoffflash);
      if (!it) return;
      haptic();
      if (it.model && MVAVE_PROFILES[it.model]) { prefs.mvaveModel = it.model; applyPrefs(); }
      mvApplySnapshot(it.snap, false);
      if (!MVAVE.bleConnected) {
        MVAVE.nav = "param";
        renderMvaveUi();
        return toast("Conectá tu pedal M-VAVE por Bluetooth para flashear", true);
      }
      openMvPresetPickerModal(true);
    });
    wrap.querySelectorAll("[data-mvoffren]").forEach((b) => b.onclick = () => {
      const it = MVAVE.offlineLib.find((x) => x.id === b.dataset.mvoffren);
      if (!it) return;
      const next = prompt("Nuevo nombre del preset:", it.name);
      if (next && next.trim()) {
        it.name = next.trim().slice(0, 32);
        mvSaveOfflineLib();
        renderMvOfflineLib();
        toast("✓ Renombrado");
      }
    });
    wrap.querySelectorAll("[data-mvoffclone]").forEach((b) => b.onclick = () => {
      const it = MVAVE.offlineLib.find((x) => x.id === b.dataset.mvoffclone);
      if (!it) return;
      haptic();
      const copy = JSON.parse(JSON.stringify(it));
      copy.id = `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      copy.name = `${it.name} (Copia)`.slice(0, 32);
      copy.savedAt = Date.now();
      MVAVE.offlineLib.unshift(copy);
      mvSaveOfflineLib();
      renderMvOfflineLib();
      toast(`✓ Clonado: ${copy.name}`);
    });
    wrap.querySelectorAll("[data-mvoffdel]").forEach((b) => b.onclick = () => {
      const idx = MVAVE.offlineLib.findIndex((x) => x.id === b.dataset.mvoffdel);
      if (idx < 0) return;
      haptic();
      MVAVE.offlineLib.splice(idx, 1);
      mvSaveOfflineLib();
      renderMvOfflineLib();
      toast("Eliminado de la biblioteca offline");
    });
  }

  function renderMvUsbDevices() {
    const wrap = $("mvUsbDevList");
    if (!wrap) return;
    if (!HAS_ANDROID || typeof ANDROID.mvaveList !== "function") {
      wrap.innerHTML = `<div class="os-muted" style="font-size:12px;text-align:center;padding:8px 0;">La conexión USB-C OTG nativa funciona desde el APK de Android.</div>`;
      return;
    }
    try { MVAVE.usbDevices = JSON.parse(ANDROID.mvaveList() || "[]"); } catch { MVAVE.usbDevices = []; }
    if (!MVAVE.usbDevices.length) {
      wrap.innerHTML = `<div class="os-muted" style="font-size:12px;text-align:center;padding:8px 0;">Ningún pedal USB-MIDI detectado. Enchufá tu M-VAVE con cable USB-C OTG y tocá <strong>Buscar USB</strong>.</div>`;
      return;
    }
    wrap.innerHTML = MVAVE.usbDevices.map((d) => {
      const isConn = MVAVE.connected && MVAVE.devName === d.name;
      return `
        <div class="os-ble-dev ${isConn ? "connected" : ""}">
          <div style="min-width:0;flex:1;">
            <strong style="font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(d.name)}</strong>
            <span class="os-muted" style="font-size:11px;font-family:var(--mono);">${esc(d.manufacturer || "USB-MIDI")} · IN:${d.inputs} OUT:${d.outputs}</span>
          </div>
          <button type="button" class="mv-gp-btn ${isConn ? "" : "mv-gp-btn-red"}" data-usbconn="${d.id}">${isConn ? "Salir" : "Conectar"}</button>
        </div>`;
    }).join("");
    wrap.querySelectorAll("[data-usbconn]").forEach((btn) => btn.onclick = () => {
      haptic();
      const id = Number(btn.dataset.usbconn);
      if (MVAVE.connected) {
        ANDROID.mvaveDisconnect();
        MVAVE.connected = false;
        if (!MVAVE.bleConnected) MVAVE.devName = "";
        renderMvaveUi();
        toast("USB M-VAVE desconectado");
        return;
      }
      toast("Conectando pedal M-VAVE por USB-C...");
      ANDROID.mvaveConnectAsync(id);
    });
  }

  const MV_ACCENT_PALETTE = [
    ["onstage-blue", "#1a8cff", "Azul Stage"],
    ["fuego-altar", "#f59e0b", "Ámbar"],
    ["obsidiana-carmesi", "#e11d48", "Carmesí"],
    ["cobalto-nocturno", "#3b82f6", "Cobalto"],
    ["escenario-polar", "#38bdf8", "Polar"],
    ["brasas-vivo", "#f97316", "Brasas"],
    ["consola-esmeralda", "#10b981", "Esmeralda"],
    ["horizonte-neon", "#06b6d4", "Cian Neón"],
    ["acustica-indigo", "#6366f1", "Índigo"],
    ["atmosfera-violeta", "#a855f7", "Violeta"],
    ["bruma-nordica", "#67b7d1", "Nórdico"],
    ["pergamino-vintage", "#d97706", "Vintage"],
    ["rosa-neon", "#ec4899", "Rosa"],
    ["menta-electrica", "#2dd4bf", "Menta"],
    ["oro-estudio", "#eab308", "Oro"],
    ["lavanda-estelar", "#c084fc", "Lavanda"],
    ["lima-stage", "#84cc16", "Lima"],
    ["coral-sunset", "#fb7185", "Coral"],
    ["turquesa-abismo", "#14b8a6", "Turquesa"],
    ["titanio-puro", "#94a3b8", "Titanio"],
  ];

  function applyMvAppearanceAttrs() {
    const ov = $("ovMvaveRig");
    if (!ov) return;
    ov.dataset.mvfont = MVAVE.uiFont || "sans";
    ov.dataset.mvradius = MVAVE.uiRadius || "round";
    ov.dataset.mvdensity = MVAVE.uiDensity || "normal";
    ov.dataset.mvglow = MVAVE.ambientGlow ? "1" : "0";
  }

  function openMvStyleModal() {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="mvStCl">✕</button><strong>Personalización M-VAVE Studio</strong><span></span></div>
      <div style="display:flex;flex-direction:column;gap:12px;max-height:74dvh;overflow-y:auto;padding-right:2px;">
        <div class="os-card" style="gap:10px;">
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;">SUPERFICIE</div>
          <div class="os-seg" id="mvStThemeMode">
            <button type="button" class="${prefs.darkMode !== false ? "active" : ""}" data-mvdm="1">Oscuro</button>
            <button type="button" class="${prefs.darkMode === false ? "active" : ""}" data-mvdm="0">Claro</button>
          </div>
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;margin-top:4px;">COLOR DE ACENTO (20 ESTILOS)</div>
          <div class="mv-swatch-grid" id="mvStAccents">
            ${MV_ACCENT_PALETTE.map(([id, hex, nm]) => `
              <button type="button" class="mv-swatch-btn ${(prefs.accent || "onstage-blue") === id ? "active" : ""}" data-mvacc="${id}" title="${nm}" style="background:${hex};">${(prefs.accent || "onstage-blue") === id ? "✓" : ""}</button>
            `).join("")}
          </div>
        </div>

        <div class="os-card" style="gap:10px;">
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;">CADENA DE EFECTOS</div>
          <div class="os-seg" id="mvStChainLayout">
            <button type="button" class="${MVAVE.chainLayout !== "scurve" ? "active" : ""}" data-mvcl="pinned">Fija arriba (1 fila)</button>
            <button type="button" class="${MVAVE.chainLayout === "scurve" ? "active" : ""}" data-mvcl="scurve">S-Curve completa</button>
          </div>
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;margin-top:4px;">BLOQUES EN LA CADENA</div>
          <div class="os-seg" id="mvStPedalSeg">
            <button type="button" class="${MVAVE.pedalStyle === "realistic" ? "active" : ""}" data-mvps="realistic">Stompbox 3D</button>
            <button type="button" class="${MVAVE.pedalStyle === "mvave-hw" ? "active" : ""}" data-mvps="mvave-hw">M-VAVE Stock</button>
          </div>
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;margin-top:4px;">CONTROLES TÁCTILES</div>
          <div class="os-seg" id="mvStCtrlSeg">
            <button type="button" class="${MVAVE.controlMode !== "knobs" ? "active" : ""}" data-mvcm2="faders">Barras táctiles</button>
            <button type="button" class="${MVAVE.controlMode === "knobs" ? "active" : ""}" data-mvcm2="knobs">Perillas (Knobs)</button>
          </div>
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;margin-top:4px;">ESTILO DE PERILLAS</div>
          <div class="os-seg" id="mvStKnobSeg">
            <button type="button" class="${MVAVE.knobStyle === "glyph" ? "active" : ""}" data-mvks="glyph">Anillo LED</button>
            <button type="button" class="${MVAVE.knobStyle === "hw" ? "active" : ""}" data-mvks="hw">Hardware</button>
            <button type="button" class="${MVAVE.knobStyle === "classic" ? "active" : ""}" data-mvks="classic">Clásico</button>
          </div>
        </div>

        <div class="os-card" style="gap:10px;">
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;">TIPOGRAFÍA</div>
          <div class="os-seg" id="mvStFontSeg">
            <button type="button" class="${MVAVE.uiFont === "sans" ? "active" : ""}" data-mvfn="sans">Moderna</button>
            <button type="button" class="${MVAVE.uiFont === "mono" ? "active" : ""}" data-mvfn="mono">Técnica</button>
            <button type="button" class="${MVAVE.uiFont === "tight" ? "active" : ""}" data-mvfn="tight">Compacta</button>
          </div>
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;margin-top:4px;">BORDES Y ESQUINAS</div>
          <div class="os-seg" id="mvStRadSeg">
            <button type="button" class="${MVAVE.uiRadius === "round" ? "active" : ""}" data-mvrd="round">Redondo</button>
            <button type="button" class="${MVAVE.uiRadius === "soft" ? "active" : ""}" data-mvrd="soft">Suave</button>
            <button type="button" class="${MVAVE.uiRadius === "sharp" ? "active" : ""}" data-mvrd="sharp">Recto</button>
          </div>
          <div class="os-muted" style="font-size:11px;font-weight:800;letter-spacing:0.06em;margin-top:4px;">DENSIDAD</div>
          <div class="os-seg" id="mvStDensSeg">
            <button type="button" class="${MVAVE.uiDensity === "comfy" ? "active" : ""}" data-mvds="comfy">Cómodo</button>
            <button type="button" class="${MVAVE.uiDensity === "normal" ? "active" : ""}" data-mvds="normal">Normal</button>
            <button type="button" class="${MVAVE.uiDensity === "compact" ? "active" : ""}" data-mvds="compact">Compacto</button>
          </div>
          <div class="os-between" style="margin-top:4px;">
            <span style="font-size:13px;font-weight:700;">Resplandor ambiental (Glow)</span>
            <button type="button" class="os-switch ${MVAVE.ambientGlow ? "on" : ""}" id="mvSwGlow"></button>
          </div>
          <div class="os-between">
            <span style="font-size:13px;font-weight:700;">Bloqueo anti-accidentes (2 toques)</span>
            <button type="button" class="os-switch ${MVAVE.twoTapLock !== false ? "on" : ""}" id="mvSwTwoTap"></button>
          </div>
        </div>
      </div>
    `, (box) => {
      box.querySelector("#mvStCl").onclick = closeModal;
      const syncSeg = (attr, val) => box.querySelectorAll(`[${attr}]`).forEach((x) => x.classList.toggle("active", x.getAttribute(attr) === val));
      box.querySelectorAll("[data-mvdm]").forEach((b) => b.onclick = () => {
        prefs.darkMode = b.dataset.mvdm === "1";
        applyPrefs();
        haptic();
        syncSeg("data-mvdm", b.dataset.mvdm);
        renderMvaveUi();
      });
      box.querySelectorAll("[data-mvacc]").forEach((b) => b.onclick = () => {
        prefs.accent = b.dataset.mvacc;
        applyPrefs();
        haptic();
        box.querySelectorAll("[data-mvacc]").forEach((x) => {
          const on = x.dataset.mvacc === prefs.accent;
          x.classList.toggle("active", on);
          x.textContent = on ? "✓" : "";
        });
        renderMvaveUi();
      });
      box.querySelectorAll("[data-mvcl]").forEach((b) => b.onclick = () => {
        MVAVE.chainLayout = b.dataset.mvcl; mvSaveUiPrefs(); haptic(); syncSeg("data-mvcl", MVAVE.chainLayout); renderMvaveUi();
      });
      box.querySelectorAll("[data-mvps]").forEach((b) => b.onclick = () => {
        MVAVE.pedalStyle = b.dataset.mvps; mvSaveUiPrefs(); haptic(); syncSeg("data-mvps", MVAVE.pedalStyle); renderMvaveUi();
      });
      box.querySelectorAll("[data-mvcm2]").forEach((b) => b.onclick = () => {
        MVAVE.controlMode = b.dataset.mvcm2; MVAVE.armedCtrlKey = null; mvSaveUiPrefs(); haptic(); syncSeg("data-mvcm2", MVAVE.controlMode); renderMvaveUi();
      });
      box.querySelectorAll("[data-mvks]").forEach((b) => b.onclick = () => {
        MVAVE.knobStyle = b.dataset.mvks; mvSaveUiPrefs(); haptic(); syncSeg("data-mvks", MVAVE.knobStyle); renderMvaveUi();
      });
      box.querySelectorAll("[data-mvfn]").forEach((b) => b.onclick = () => {
        MVAVE.uiFont = b.dataset.mvfn; mvSaveUiPrefs(); haptic(); syncSeg("data-mvfn", MVAVE.uiFont); applyMvAppearanceAttrs();
      });
      box.querySelectorAll("[data-mvrd]").forEach((b) => b.onclick = () => {
        MVAVE.uiRadius = b.dataset.mvrd; mvSaveUiPrefs(); haptic(); syncSeg("data-mvrd", MVAVE.uiRadius); applyMvAppearanceAttrs();
      });
      box.querySelectorAll("[data-mvds]").forEach((b) => b.onclick = () => {
        MVAVE.uiDensity = b.dataset.mvds; mvSaveUiPrefs(); haptic(); syncSeg("data-mvds", MVAVE.uiDensity); applyMvAppearanceAttrs();
      });
      box.querySelector("#mvSwGlow")?.addEventListener("click", (e) => {
        MVAVE.ambientGlow = !MVAVE.ambientGlow; mvSaveUiPrefs(); haptic();
        e.currentTarget.classList.toggle("on", MVAVE.ambientGlow);
        applyMvAppearanceAttrs();
      });
      box.querySelector("#mvSwTwoTap")?.addEventListener("click", (e) => {
        MVAVE.twoTapLock = !MVAVE.twoTapLock; MVAVE.armedCtrlKey = null; mvSaveUiPrefs(); haptic();
        e.currentTarget.classList.toggle("on", MVAVE.twoTapLock);
        renderMvaveUi();
      });
    });
  }

  function openMvPresetPickerModal(forSaveTo = false) {
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const total = prof.banks * prof.perBank;
    let items = "";
    for (let i = 0; i < total; i++) {
      const code = mvaveSlotLabel(i);
      const nm = prof.proto === "tankg" ? (TG_FACTORY_NAMES[i] || `Preset ${code}`) : `Preset ${code}`;
      items += `<button type="button" class="os-row-item" data-mvpick="${i}"><span style="font-family:var(--mono);font-weight:800;">${code} <span class="os-muted" style="font-family:var(--font);font-weight:500;">· ${esc(nm)}</span></span><span style="color:var(--accent);font-weight:900;">${MVAVE.slot === i ? "✓" : ""}</span></button>`;
    }
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="mvpCl">✕</button><strong>${forSaveTo ? "Guardar preset en slot" : "Seleccionar Preset"}</strong><span></span></div>
      <div class="os-group" style="max-height:60dvh;overflow-y:auto;">${items}</div>
    `, (box) => {
      box.querySelector("#mvpCl").onclick = closeModal;
      box.querySelectorAll("[data-mvpick]").forEach((b) => b.onclick = () => {
        const slot = Number(b.dataset.mvpick);
        closeModal();
        haptic();
        if (forSaveTo) {
          MVAVE.slot = slot;
          if (prof.proto === "tankg") tgSaveSlot(slot, false);
          else bbSaveFlash(slot);
          renderMvaveUi();
        } else {
          mvSelectPreset(slot, false);
        }
      });
    });
  }

  function renderMvSubPanes() {
    // 1) Looper controls + Music VOL
    if ($("mvLooperVolWrap")) {
      $("mvLooperVolWrap").innerHTML = mvBlueBarHtml("loopVol", "Play Vol", MVAVE.looperVol, 0, 100);
      bindMvBlueBars($("mvLooperVolWrap"), (_, v) => { MVAVE.looperVol = v; });
    }
    if ($("mvMusicVolWrap")) {
      $("mvMusicVolWrap").innerHTML = mvBlueBarHtml("musicVol", "Music VOL", MVAVE.musicVol, 0, 100);
      bindMvBlueBars($("mvMusicVolWrap"), (_, v) => { MVAVE.musicVol = v; });
    }
    $("mvLoopAutoRec")?.querySelectorAll("[data-lar]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.lar) === MVAVE.looperAutoRec);
      b.onclick = () => { MVAVE.looperAutoRec = Number(b.dataset.lar); haptic(); renderMvSubPanes(); };
    });
    $("mvLoopPos")?.querySelectorAll("[data-lpos]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.lpos) === MVAVE.looperPos);
      b.onclick = () => { MVAVE.looperPos = Number(b.dataset.lpos); haptic(); renderMvSubPanes(); };
    });

    // 2) Drum controls
    if ($("mvDrumVolWrap")) {
      $("mvDrumVolWrap").innerHTML = mvBlueBarHtml("drumVol", "VOL", MVAVE.drumVol, 0, 100);
      bindMvBlueBars($("mvDrumVolWrap"), (_, v) => { MVAVE.drumVol = v; });
    }
    if ($("mvDrumBpmWrap")) {
      $("mvDrumBpmWrap").innerHTML = mvBlueBarHtml("drumBpm", "BPM", MVAVE.drumBpm, 40, 240);
      bindMvBlueBars($("mvDrumBpmWrap"), (_, v) => { MVAVE.drumBpm = v; });
    }
    $("mvDrumSync")?.querySelectorAll("[data-dsync]").forEach((b) => {
      b.classList.toggle("active", Number(b.dataset.dsync) === MVAVE.drumSync);
      b.onclick = () => { MVAVE.drumSync = Number(b.dataset.dsync); haptic(); renderMvSubPanes(); };
    });

    // 3) Settings: Global EQ 5 bands + Input Gain + Tank-G Live Sync
    $("mvGlobalEqSw")?.classList.toggle("on", !!MVAVE.globalEqOn);
    $("swMvTgLiveSync")?.classList.toggle("on", !!MVAVE.tgLiveSync);
    if ($("mvGlobalEqBars")) {
      const bands = ["100Hz", "250Hz", "800Hz", "2kHz", "10kHz"];
      const fmts = {};
      bands.forEach((_, i) => { fmts[`eq_${i}`] = (v) => `${v > 0 ? "+" : ""}${v} dB`; });
      $("mvGlobalEqBars").innerHTML = bands.map((lbl, i) => `
        <div>
          <div class="os-muted" style="font-size:11.5px;margin-bottom:4px;">${lbl}</div>
          ${mvBlueBarHtml(`eq_${i}`, "", MVAVE.globalEq[i], -12, 12, fmts[`eq_${i}`])}
        </div>`).join("");
      bindMvBlueBars($("mvGlobalEqBars"), (k, v) => {
        const idx = Number(k.replace("eq_", ""));
        MVAVE.globalEq[idx] = v;
      }, fmts);
    }
    if ($("mvInputGainWrap")) {
      const fmtDb = (v) => `${v > 0 ? "+" : ""}${v} dB`;
      $("mvInputGainWrap").innerHTML = mvBlueBarHtml("inGain", "Input Gain", MVAVE.inputGain, -12, 12, fmtDb);
      bindMvBlueBars($("mvInputGainWrap"), (_, v) => { MVAVE.inputGain = v; }, { inGain: fmtDb });
    }

    // 4) Import Pane (AMP .am2/.am4/.nam & CAB .wav IR)
    $("mvImportTabs")?.querySelectorAll("[data-mvimp]").forEach((b) => b.classList.toggle("active", b.dataset.mvimp === MVAVE.impTab));
    if ($("mvImpLevelWrap")) {
      const lbl = MVAVE.impTab === "amp" ? "AMP Level" : "CAB Level";
      $("mvImpLevelWrap").innerHTML = mvBlueBarHtml("impLvl", lbl, MVAVE.impLevel, 0, 100);
      bindMvBlueBars($("mvImpLevelWrap"), (_, v) => { MVAVE.impLevel = v; });
    }
    if ($("mvImpListWrap")) {
      const files = MVAVE.impFiles[MVAVE.impTab] || [];
      $("mvImpListWrap").innerHTML = files.map((fn, i) => `
        <div class="os-between" style="padding:7px 2px;${i > 0 ? "border-top:1px solid var(--gp-s3);" : ""}">
          <span style="font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1;">${esc(fn)}</span>
          <button type="button" class="mv-act-btn" data-mvaud="${esc(fn)}" style="height:30px;font-size:11.5px;flex-shrink:0;">Audition</button>
        </div>`).join("") || `<div class="os-muted" style="text-align:center;padding:12px;">Tocá "Archivo local" para importar .am4Data, .nam o .wav</div>`;
      $("mvImpListWrap").querySelectorAll("[data-mvaud]").forEach((b) => b.onclick = () => {
        haptic();
        toast(`Audition cargado: ${b.dataset.mvaud}`);
      });
    }
  }

  /* LIVE STUDIO IDENTICAL SIGNAL CHAIN (BRAIDED CABLE + GOLD JACKS + FLOATING PEDALS; PINNED 1-ROW OR S-CURVE) */
  function mvBuildSCurveBoardHtml(items, dataAttr, pedalMetaText) {
    const n = items.length;
    const activeCnt = items.filter((x) => x.on).length;
    const scActive = MVAVE.scenesOpen;
    const scLbl = MVAVE.activeScene && MVAVE.activeScene !== "base" ? `Escena ${MVAVE.activeScene}` : "Escenas";
    const renderNode = (it) => {
      const skinC = mvSkinColor(it.key, it.modelName);
      return `
        <button type="button" class="mv-mblock ${it.on ? "on" : "off"}${it.selected ? " selected" : ""}" ${dataAttr}="${esc(it.attrVal)}" style="--mc:${skinC};">
          <div class="mv-mblock-top">
            <span class="mv-mblock-led"></span>
            <span class="mv-mblock-fam">${esc(it.label)}</span>
          </div>
          <div class="mv-mblock-art">${mvPedalArtSvg(it.key, it.modelName)}</div>
          <div class="mv-mblock-name">${esc(it.modelName)}</div>
        </button>`;
    };

    const headHtml = `
      <div class="mv-chain-head">
        <span class="mv-chain-eyebrow">${esc(pedalMetaText)} · ${activeCnt}/${n} ON</span>
        <button type="button" class="mv-scenes-toggle-chip ${scActive ? "active" : ""}" id="mvBtnToggleScenes">
          <span>${esc(scLbl)}</span>
          <span>${scActive ? "▴" : "▾"}</span>
        </button>
      </div>`;

    // MODE 1 (DEFAULT): PINNED ALWAYS-ACCESSIBLE 1-ROW LIVE STUDIO BRAIDED-CABLE CHAIN
    if (MVAVE.chainLayout !== "scurve") {
      return `
        <div class="mv-chain-wrap">
          ${headHtml}
          <div class="mv-ls-hstrip" id="mvStompStrip">
            <div class="mv-ls-hstrip-inner">
              <div class="mv-ls-cable-track"></div>
              <span class="mv-cable-jack jack-in">IN</span>
              ${items.map(renderNode).join("")}
              <span class="mv-cable-jack jack-out-r">OUT</span>
            </div>
          </div>
        </div>`;
    }

    // MODE 2: FULL MULTI-ROW LIVE STUDIO S-CURVE PEDALBOARD
    let svgHtml = "";
    let rowsHtml = "";
    if (n <= 4) {
      const pathD = "M 24 47 L 372 47";
      svgHtml = `<svg class="mv-chain-s-svg" viewBox="0 0 400 94" preserveAspectRatio="none" aria-hidden="true">
        <path class="mv-chain-s-cable-shadow" d="${pathD}" transform="translate(0,3)"/>
        <path class="mv-chain-s-cable-outer" d="${pathD}"/><path class="mv-chain-s-cable-braid" d="${pathD}"/></svg>`;
      rowsHtml = `<div class="mv-chain-s-row row-both"><span class="mv-cable-jack jack-in">IN</span><div class="mv-chain-s-slots slots-${Math.max(2, n)}">${items.map(renderNode).join("")}</div><span class="mv-cable-jack jack-out-r">OUT</span></div>`;
    } else if (n <= 6) {
      const r1 = items.slice(0, 3), r2 = items.slice(3).reverse();
      const pathD = "M 24 47 L 385 47 C 397 47 397 141 385 141 L 24 141";
      svgHtml = `<svg class="mv-chain-s-svg" viewBox="0 0 400 188" preserveAspectRatio="none" aria-hidden="true">
        <path class="mv-chain-s-cable-shadow" d="${pathD}" transform="translate(0,3)"/>
        <path class="mv-chain-s-cable-outer" d="${pathD}"/><path class="mv-chain-s-cable-braid" d="${pathD}"/>
        <polygon class="mv-chain-s-arrow" points="393,91 397,99 389,99"/></svg>`;
      rowsHtml = `<div class="mv-chain-s-row row-in"><span class="mv-cable-jack jack-in">IN</span><div class="mv-chain-s-slots slots-3">${r1.map(renderNode).join("")}</div><div></div></div>
        <div class="mv-chain-s-row row-out-l"><span class="mv-cable-jack jack-out-l">OUT</span><div class="mv-chain-s-slots slots-${r2.length}">${r2.map(renderNode).join("")}</div><div></div></div>`;
    } else {
      const c1 = n >= 10 ? 4 : 3, c2 = n >= 10 ? 4 : 3;
      const r1 = items.slice(0, c1), r2 = items.slice(c1, c1 + c2).reverse(), r3 = items.slice(c1 + c2);
      const pathD = "M 24 47 L 385 47 C 397 47 397 141 385 141 L 15 141 C 3 141 3 235 15 235 L 372 235";
      svgHtml = `<svg class="mv-chain-s-svg" viewBox="0 0 400 282" preserveAspectRatio="none" aria-hidden="true">
        <path class="mv-chain-s-cable-shadow" d="${pathD}" transform="translate(0,3)"/>
        <path class="mv-chain-s-cable-outer" d="${pathD}"/><path class="mv-chain-s-cable-braid" d="${pathD}"/>
        <polygon class="mv-chain-s-arrow" points="393,91 397,99 389,99"/><polygon class="mv-chain-s-arrow" points="7,185 11,193 3,193"/></svg>`;
      rowsHtml = `<div class="mv-chain-s-row row-in"><span class="mv-cable-jack jack-in">IN</span><div class="mv-chain-s-slots slots-${c1}">${r1.map(renderNode).join("")}</div><div></div></div>
        <div class="mv-chain-s-row row-mid"><div></div><div class="mv-chain-s-slots slots-${c2}">${r2.map(renderNode).join("")}</div><div></div></div>
        <div class="mv-chain-s-row row-out-r"><div></div><div class="mv-chain-s-slots slots-${Math.max(2, r3.length)}">${r3.map(renderNode).join("")}</div><span class="mv-cable-jack jack-out-r">OUT</span></div>`;
    }
    return `<div class="mv-card" style="padding:10px 6px;gap:6px;">${headHtml}<div class="mv-chain-s-board">${svgHtml}${rowsHtml}</div></div>`;
  }

  function mvBindScenesToggle(container) {
    container.querySelector("#mvBtnToggleScenes")?.addEventListener("click", () => {
      haptic();
      MVAVE.scenesOpen = !MVAVE.scenesOpen;
      MVAVE.editorMode = MVAVE.scenesOpen ? "scenes" : "preset";
      renderMvaveUi();
    });
    const sel = container.querySelector(".mv-mblock.selected");
    if (sel && typeof sel.scrollIntoView === "function") {
      try { sel.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); } catch (_) {}
    }
  }

  function renderMvToneEditor() {
    const wrap = $("mvToneEditorWrap");
    const volWrap = $("mvVolBarsWrap");
    const pinnedChain = $("mvPinnedChain");
    if (!wrap) return;
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;

    // MODE A: KPT PRO (6) / MK-300 (11) / MK-20 (9) / BLACKBOX (6) / CUBE BABY (5) / MICROBOX (4)
    if (mvIsBbFamily(prof)) {
      const bb = MVAVE.bb;
      const layout = mvBbLayout(prof);
      mvEnsureBbForLayout(layout);
      const blocks = layout.blocks;
      const nBlks = blocks.length;
      const selBlk = blocks[bb.selectedBlk] || blocks[0];
      const mList = BB_MODELS[selBlk.key] || ["Default"];
      const curModel = Math.max(0, Math.min(mList.length - 1, bb.models[selBlk.id] || 0));
      const curModelName = (mList[curModel] || selBlk.label).replace(/^\d+\.\s*/, "");
      const deckC = mvSkinColor(selBlk.key, curModelName);
      const knobSpec = BB_KNOBS[selBlk.key] || ["Level"];
      const knobLabels = Array.isArray(knobSpec[0]) ? (knobSpec[curModel] || knobSpec[0]) : knobSpec;
      const chainPos = bb.chain.indexOf(selBlk.id);
      if (!Array.isArray(bb.knobs[selBlk.id])) bb.knobs[selBlk.id] = [50, 50, 50, 50, 50, 50];
      const isSelOn = !!bb.states[selBlk.id];
      const isFaders = MVAVE.controlMode !== "knobs";

      if (volWrap) {
        volWrap.innerHTML = mvBlueBarHtml("presetVol", "Volumen del Preset", bb.patchVol, 0, 100);
        bindMvBlueBars(volWrap, (_, v) => { bb.patchVol = v; mvSendKnobThrottled(0x00, v); });
      }

      const chainItems = bb.chain.map((blkId) => {
        const blk = blocks[blkId] || blocks[0];
        const bList = BB_MODELS[blk.key] || [];
        const bModel = (bList[bb.models[blk.id] || 0] || blk.label).replace(/^\d+\.\s*/, "");
        return {
          key: blk.key,
          label: blk.label,
          modelName: bModel,
          on: !!bb.states[blk.id],
          selected: bb.selectedBlk === blk.id,
          attrVal: String(blk.id),
        };
      });

      const controlsHtml = isFaders
        ? `<div class="mv-faders-stack">${knobLabels.map((kl, idx) => mvTouchFaderHtml(idx, kl, bb.knobs[selBlk.id][idx] ?? 50, 100, deckC)).join("")}</div>`
        : `<div class="mv-gp-knobs-grid">${knobLabels.map((kl, idx) => {
            const val = bb.knobs[selBlk.id][idx] ?? 50;
            const armKey = `knob:${idx}`;
            return `
              <div class="mv-kcell ${MVAVE.armedCtrlKey === armKey ? "armed" : ""}" data-kkey="${idx}" data-armkey="${armKey}" data-kmax="100" data-kval="${val}" data-kacc="${deckC}" style="--deck-c:${deckC};">
                <button type="button" class="mv-ctrl-reset" title="Centrar (50%)">↺</button>
                ${mvRotaryKnobSvg(val, 100, deckC)}
                <span class="mv-kcell-lbl">${esc(kl)}</span>
                <span class="mv-kcell-val">${Math.round(val)}</span>
              </div>`;
          }).join("")}</div>`;

      const canPaste = MVAVE.copiedBlock && MVAVE.copiedBlock.key === selBlk.key;

      // Render chain in PINNED ALWAYS-ACCESSIBLE dock (1-row) or inside body (S-Curve)
      const usePinned = pinnedChain && MVAVE.chainLayout !== "scurve";
      const chainTarget = usePinned ? pinnedChain : wrap;
      if (pinnedChain) {
        if (usePinned) {
          pinnedChain.innerHTML = mvBuildSCurveBoardHtml(chainItems, "data-bbblk", `${prof.name}`);
          pinnedChain.classList.toggle("hidden", MVAVE.nav !== "param");
        } else {
          pinnedChain.innerHTML = "";
          pinnedChain.classList.add("hidden");
        }
      }

      wrap.innerHTML = `
        ${usePinned ? "" : mvBuildSCurveBoardHtml(chainItems, "data-bbblk", `${prof.name}`)}

        <div class="mv-card mv-insp-card" style="--deck-c:${deckC};">
          <div class="mv-insp-top">
            <span class="mv-insp-badge">${selBlk.label}</span>
            <select class="mv-deck-sel" id="bbModelSel" aria-label="Modelo de efecto">
              ${mList.map((nm, idx) => `<option value="${idx}" ${idx === curModel ? "selected" : ""}>${esc(nm.replace(/^\d+\.\s*/, ""))}</option>`).join("")}
            </select>
            <button type="button" class="mv-power-pill ${isSelOn ? "on" : ""}" id="bbBlkToggle">
              <span class="pled"></span><span>${isSelOn ? "ON" : "OFF"}</span>
            </button>
          </div>

          <div class="mv-insp-tools">
            <div class="mv-ctrl-switch" id="mvCtrlModeSw">
              <button type="button" class="${isFaders ? "active" : ""}" data-mvcm="faders">Barras</button>
              <button type="button" class="${!isFaders ? "active" : ""}" data-mvcm="knobs">Perillas</button>
            </div>
            <div class="mv-mini-actions">
              ${prof.movable ? `
                <button type="button" class="mv-mini-btn" id="bbMoveLeft" title="Mover antes" ${chainPos <= 0 ? "disabled" : ""}>◀</button>
                <button type="button" class="mv-mini-btn" id="bbMoveRight" title="Mover después" ${chainPos >= nBlks - 1 ? "disabled" : ""}>▶</button>
              ` : ""}
              <button type="button" class="mv-mini-btn" id="mvCopyBlk" title="Copiar bloque">Copiar</button>
              ${canPaste ? `<button type="button" class="mv-mini-btn" id="mvPasteBlk" title="Pegar bloque" style="border-color:var(--accent);color:var(--accent);">Pegar</button>` : ""}
            </div>
          </div>
          <div class="os-muted" style="font-size:11px;margin-top:-4px;">Bloqueo táctil: 1 toque activa · arrastrá para editar</div>

          ${controlsHtml}
        </div>
      `;

      mvBindScenesToggle(chainTarget);
      const toggleBlk = (id) => {
        haptic();
        mvPushUndo();
        bb.states[id] = !bb.states[id];
        const bObj = blocks[id];
        if (bObj && (prof.proto === "kptpro" || prof.proto === "blackbox" || MVAVE.bleConnected)) {
          bbSendLiveParam(bObj.stateAddr, [bb.states[id] ? 1 : 0]);
        }
        renderMvToneEditor();
      };

      chainTarget.querySelectorAll("[data-bbblk]").forEach((tile) => tile.onclick = () => {
        haptic();
        const id = Number(tile.dataset.bbblk);
        if (bb.selectedBlk === id) toggleBlk(id);
        else { bb.selectedBlk = id; MVAVE.knobPage = 0; MVAVE.armedCtrlKey = null; renderMvToneEditor(); }
      });
      wrap.querySelector("#bbBlkToggle")?.addEventListener("click", () => toggleBlk(selBlk.id));
      wrap.querySelectorAll("#mvCtrlModeSw [data-mvcm]").forEach((b) => b.onclick = () => {
        haptic();
        MVAVE.controlMode = b.dataset.mvcm;
        MVAVE.armedCtrlKey = null;
        mvSaveUiPrefs();
        renderMvToneEditor();
      });
      wrap.querySelector("#bbModelSel")?.addEventListener("change", (e) => {
        mvPushUndo();
        const m = Number(e.target.value) || 0;
        bb.models[selBlk.id] = m;
        MVAVE.knobPage = 0;
        MVAVE.armedCtrlKey = null;
        bbSendLiveParam(selBlk.modelAddr, [m & 0xFF]);
        renderMvToneEditor();
      });
      const moveChain = (delta) => {
        const i = bb.chain.indexOf(selBlk.id);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= nBlks) return;
        mvPushUndo();
        const tmp = bb.chain[i]; bb.chain[i] = bb.chain[j]; bb.chain[j] = tmp;
        const wireChain = layout.chainLen === 7 && nBlks === 6 ? [...bb.chain, 6] : bb.chain;
        bbSendLiveParam(0x02, wireChain);
        haptic();
        renderMvToneEditor();
      };
      wrap.querySelector("#bbMoveLeft")?.addEventListener("click", () => moveChain(-1));
      wrap.querySelector("#bbMoveRight")?.addEventListener("click", () => moveChain(1));
      wrap.querySelector("#mvCopyBlk")?.addEventListener("click", () => {
        MVAVE.copiedBlock = { key: selBlk.key, model: bb.models[selBlk.id] || 0, enabled: !!bb.states[selBlk.id], knobs: [...(bb.knobs[selBlk.id] || [])] };
        haptic();
        toast(`✓ Bloque ${selBlk.label} copiado`);
        renderMvToneEditor();
      });
      wrap.querySelector("#mvPasteBlk")?.addEventListener("click", () => {
        if (!canPaste) return;
        mvPushUndo();
        bb.models[selBlk.id] = MVAVE.copiedBlock.model;
        bb.states[selBlk.id] = MVAVE.copiedBlock.enabled;
        bb.knobs[selBlk.id] = [...MVAVE.copiedBlock.knobs];
        bbSendLiveParam(selBlk.stateAddr, [bb.states[selBlk.id] ? 1 : 0]);
        bbSendLiveParam(selBlk.modelAddr, [bb.models[selBlk.id] & 0xFF]);
        bb.knobs[selBlk.id].forEach((v, kIdx) => bbSendLiveParam(selBlk.knobBase + kIdx * 2, [v & 0xFF, (v >>> 8) & 0xFF]));
        haptic();
        toast(`✓ Bloque ${selBlk.label} pegado`);
        renderMvToneEditor();
      });
      const onParamVal = (kkey, val) => {
        const kIdx = Number(kkey);
        bb.knobs[selBlk.id][kIdx] = val;
        mvSendKnobThrottled(selBlk.knobBase + kIdx * 2, val);
        return String(val);
      };
      if (isFaders) bindMvTouchFaders(wrap, onParamVal);
      else bindMvRotaryKnobs(wrap, onParamVal);
      return;
    }

    // MODE B: TANK-G / TANK-B (21-BYTE FLASH ENGINE + TACTILE STUDIO UI)
    if (prof.proto === "tankg") {
      const slot = Math.max(0, Math.min(35, MVAVE.slot));
      const rec = MVAVE.tgBank[slot] || new Uint8Array(21);
      const isBass = prefs.mvaveModel === "tankb";
      const ampNames = isBass ? TB_AMPS : TG_AMPS;
      const modType = rec[11] < 43 ? "Chorus" : (rec[11] < 85 ? "Phaser" : "Tremolo");
      const dlyType = rec[13] < 43 ? "Analog" : (rec[13] < 85 ? "Tape" : "Dual");
      const rvbType = rec[15] < 43 ? "Room" : (rec[15] < 85 ? "Spring" : "Cloud");
      const isFaders = MVAVE.controlMode !== "knobs";

      if (volWrap) {
        volWrap.innerHTML = mvBlueBarHtml("tgVol", "Volumen del Preset", rec[10], 0, 127);
        bindMvBlueBars(volWrap, (_, v) => { rec[10] = v; MVAVE.tgDirty = true; $("mvBtnSaveFlash")?.classList.add("dirty"); tgScheduleLiveSync(); });
      }

      const tgChain = [
        { id: "gate", label: "NR",  name: "Noise Gate", on: rec[4] > 0,  togIdx: -1 },
        { id: "amp",  label: "AMP", name: (ampNames[rec[5]] || "Amp").replace(/^\d+\.\s*/, ""), on: !!rec[0], togIdx: 0 },
        { id: "mod",  label: "MOD", name: modType, on: !!rec[1], togIdx: 1 },
        { id: "dly",  label: "DLY", name: dlyType, on: !!rec[2], togIdx: 2 },
        { id: "rev",  label: "REV", name: rvbType, on: !!rec[3], togIdx: 3 },
        { id: "cab",  label: "CAB", name: (TG_CABS[rec[17]] || "CAB").replace(/^\d+\.\s*/, ""), on: rec[17] > 0, togIdx: -1 },
      ];
      const sel = tgChain.find((b) => b.id === MVAVE.tgSelectedBlk) || tgChain[1];
      const deckC = mvSkinColor(sel.id, sel.name);

      const paramItem = (idx, lbl) => {
        if (isFaders) return mvTouchFaderHtml(idx, lbl, rec[idx], 127, deckC);
        const armKey = `knob:${idx}`;
        return `<div class="mv-kcell ${MVAVE.armedCtrlKey === armKey ? "armed" : ""}" data-kkey="${idx}" data-armkey="${armKey}" data-kmax="127" data-kval="${rec[idx]}" data-kacc="${deckC}" style="--deck-c:${deckC};">
            <button type="button" class="mv-ctrl-reset" title="Centrar (50%)">↺</button>
            ${mvRotaryKnobSvg(rec[idx], 127, deckC)}
            <span class="mv-kcell-lbl">${esc(lbl)}</span>
            <span class="mv-kcell-val">${Math.round(rec[idx])}</span>
          </div>`;
      };

      let headSelect = `<span style="flex:1;font-weight:800;font-size:15px;padding:0 4px;">${esc(sel.name)}</span>`;
      let paramsList = [];
      let extraHtml = "";
      if (sel.id === "gate") {
        paramsList = [[4, "Gate"]];
      } else if (sel.id === "amp") {
        headSelect = `<select class="mv-deck-sel" id="tgAmpSel">
          ${ampNames.map((n, i) => `<option value="${i}" ${rec[5] === i ? "selected" : ""}>${esc(n.replace(/^\d+\.\s*/, ""))}</option>`).join("")}
        </select>`;
        paramsList = [[6, "Gain"], [10, "Level"], [9, "Bass"], [8, "Mid"], [7, "Treble"]];
        extraHtml = `
          <div style="border-top:1px solid var(--gp-s3);padding-top:11px;">
            <div class="mv-chain-eyebrow" style="margin-bottom:8px;">COLOR LED FOOTSWITCH</div>
            <div class="os-mv-led-row">
              ${TG_LED_COLORS.map((c, idx) => {
                const active = Math.abs(rec[18] - c.r) < 35 && Math.abs(rec[19] - c.g) < 35 && Math.abs(rec[20] - c.b) < 35;
                return `<button type="button" class="os-mv-led-swatch ${active ? "active" : ""}" data-tgled="${idx}" style="background:rgb(${c.r},${c.g},${c.b});color:rgb(${c.r},${c.g},${c.b});"></button>`;
              }).join("")}
            </div>
          </div>`;
      } else if (sel.id === "mod") {
        paramsList = [[11, modType], [12, "Speed"]];
      } else if (sel.id === "dly") {
        paramsList = [[13, dlyType], [14, "Time"]];
      } else if (sel.id === "rev") {
        paramsList = [[15, rvbType], [16, "Mix"]];
      } else if (sel.id === "cab") {
        headSelect = `<select class="mv-deck-sel" id="tgCabSel">
          ${TG_CABS.map((n, i) => `<option value="${i}" ${rec[17] === i ? "selected" : ""}>${esc(n.replace(/^\d+\.\s*/, ""))}</option>`).join("")}
        </select>`;
      }

      const controlsHtml = paramsList.length
        ? (isFaders
            ? `<div class="mv-faders-stack">${paramsList.map(([i, l]) => paramItem(i, l)).join("")}</div>`
            : `<div class="mv-gp-knobs-grid">${paramsList.map(([i, l]) => paramItem(i, l)).join("")}</div>`)
        : `<div class="os-muted" style="font-size:13px;padding:12px 4px;text-align:center;">Gabinete IR interno (${esc(sel.name)}).</div>`;

      const tgItems = tgChain.map((blk) => ({
        key: blk.id,
        label: blk.label,
        modelName: blk.name,
        on: blk.on,
        selected: sel.id === blk.id,
        attrVal: blk.id,
      }));

      const usePinned = pinnedChain && MVAVE.chainLayout !== "scurve";
      const chainTarget = usePinned ? pinnedChain : wrap;
      if (pinnedChain) {
        if (usePinned) {
          pinnedChain.innerHTML = mvBuildSCurveBoardHtml(tgItems, "data-tgblk", `${prof.name}${MVAVE.tgLiveSync ? " · SYNC VIVO" : ""}`);
          pinnedChain.classList.toggle("hidden", MVAVE.nav !== "param");
        } else {
          pinnedChain.innerHTML = "";
          pinnedChain.classList.add("hidden");
        }
      }

      wrap.innerHTML = `
        ${usePinned ? "" : mvBuildSCurveBoardHtml(tgItems, "data-tgblk", `${prof.name}${MVAVE.tgLiveSync ? " · SYNC VIVO" : ""}`)}

        <div class="mv-card mv-insp-card" style="--deck-c:${deckC};">
          <div class="mv-insp-top">
            <span class="mv-insp-badge">${sel.label}</span>
            ${headSelect}
            ${sel.togIdx >= 0 ? `<button type="button" class="mv-power-pill ${sel.on ? "on" : ""}" id="tgBlkToggle"><span class="pled"></span><span>${sel.on ? "ON" : "OFF"}</span></button>` : ""}
          </div>
          ${paramsList.length ? `
            <div class="mv-insp-tools">
              <div class="mv-ctrl-switch" id="mvCtrlModeSw">
                <button type="button" class="${isFaders ? "active" : ""}" data-mvcm="faders">Barras</button>
                <button type="button" class="${!isFaders ? "active" : ""}" data-mvcm="knobs">Perillas</button>
              </div>
              <span class="os-muted" style="font-size:11px;">1 toque activa · arrastrá</span>
            </div>` : ""}
          ${controlsHtml}
          ${extraHtml}
        </div>
      `;

      mvBindScenesToggle(chainTarget);
      chainTarget.querySelectorAll("[data-tgblk]").forEach((b) => b.onclick = () => {
        haptic();
        const id = b.dataset.tgblk;
        const blk = tgChain.find((x) => x.id === id);
        if (MVAVE.tgSelectedBlk === id && blk && blk.togIdx >= 0) {
          mvPushUndo();
          rec[blk.togIdx] = rec[blk.togIdx] ? 0 : 1; MVAVE.tgDirty = true; tgScheduleLiveSync();
        } else { MVAVE.tgSelectedBlk = id; MVAVE.armedCtrlKey = null; }
        renderMvaveUi();
      });
      wrap.querySelectorAll("#mvCtrlModeSw [data-mvcm]").forEach((b) => b.onclick = () => {
        haptic();
        MVAVE.controlMode = b.dataset.mvcm;
        MVAVE.armedCtrlKey = null;
        mvSaveUiPrefs();
        renderMvToneEditor();
      });
      wrap.querySelector("#tgBlkToggle")?.addEventListener("click", () => {
        if (sel.togIdx < 0) return;
        mvPushUndo();
        haptic(); rec[sel.togIdx] = rec[sel.togIdx] ? 0 : 1; MVAVE.tgDirty = true; tgScheduleLiveSync(); renderMvaveUi();
      });
      wrap.querySelector("#tgAmpSel")?.addEventListener("change", (e) => { mvPushUndo(); rec[5] = Number(e.target.value) || 0; MVAVE.tgDirty = true; tgScheduleLiveSync(); renderMvaveUi(); });
      wrap.querySelector("#tgCabSel")?.addEventListener("change", (e) => { mvPushUndo(); rec[17] = Number(e.target.value) || 0; MVAVE.tgDirty = true; tgScheduleLiveSync(); renderMvaveUi(); });
      wrap.querySelectorAll("[data-tgled]").forEach((b) => b.onclick = () => {
        const c = TG_LED_COLORS[Number(b.dataset.tgled)]; if (!c) return;
        mvPushUndo();
        rec[18] = c.r; rec[19] = c.g; rec[20] = c.b; MVAVE.tgDirty = true; haptic(); tgScheduleLiveSync(); renderMvaveUi();
      });
      const onTgVal = (kkey, val) => {
        const idx = Number(kkey);
        rec[idx] = val;
        MVAVE.tgDirty = true;
        $("mvBtnSaveFlash")?.classList.add("dirty");
        tgScheduleLiveSync();
        return String(val);
      };
      if (isFaders) bindMvTouchFaders(wrap, onTgVal);
      else bindMvRotaryKnobs(wrap, onTgVal);
      return;
    }

    // MODE C: CHOCOLATE / BLE-MIDI (NO CHAIN NEEDED)
    if (pinnedChain) { pinnedChain.innerHTML = ""; pinnedChain.classList.add("hidden"); }
    if (volWrap) volWrap.innerHTML = "";
    const baseBank = Math.floor(MVAVE.slot / 4) * 4;
    wrap.innerHTML = `
      <div class="mv-card">
        <div class="os-between">
          <span class="mv-chain-eyebrow">CHOCOLATE MIDI · BANCO ${Math.floor(MVAVE.slot / 4) + 1}</span>
          <span class="mv-chain-eyebrow" style="color:var(--gp-fg);">4 PULSADORES</span>
        </div>
        <div class="mv-gp-fs-grid">
          ${["A", "B", "C", "D"].map((ltr, i) => {
            const pc = baseBank + i;
            const act = MVAVE.slot === pc;
            return `
              <button type="button" class="mv-gp-fs-pad ${act ? "active" : ""}" data-chocpc="${pc}">
                <span class="mv-gp-fs-led"></span>
                <span class="mv-gp-fs-ring"></span>
                <strong style="font-family:var(--mono);font-size:15px;">${ltr}</strong>
                <span class="os-muted" style="font-family:var(--mono);font-size:11px;">PC #${pc}</span>
              </button>`;
          }).join("")}
        </div>
      </div>`;
    wrap.querySelectorAll("[data-chocpc]").forEach((b) => b.onclick = () => {
      haptic();
      mvSelectPreset(Number(b.dataset.chocpc), false);
    });
  }

  function renderMvaveUi() {
    applyMvAppearanceAttrs();
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const curModelKey = prefs.mvaveModel || "kptpro";
    if ($("mvModelSel")) $("mvModelSel").value = curModelKey;
    $("mvModelChips")?.querySelectorAll("[data-mvmodel]").forEach((b) => b.classList.toggle("active", b.dataset.mvmodel === curModelKey));
    if ($("mvHeaderTitle")) $("mvHeaderTitle").textContent = prof.name;
    const anyConn = MVAVE.bleConnected || MVAVE.connected;
    if ($("mvHeaderVer")) $("mvHeaderVer").textContent = MVAVE.bleConnected
      ? (MVAVE.autoDetectedModel ? "AUTO · BLE" : "BLE")
      : (MVAVE.connected ? "USB" : (MVAVE.bleScanning ? "Buscando..." : "Offline"));

    const cSel = $("mvChanSel");
    if (cSel && !cSel.options.length) {
      cSel.innerHTML = Array.from({ length: 16 }, (_, i) => `<option value="${i}">Ch ${i + 1}</option>`).join("");
    }
    if (cSel) cSel.value = String(prefs.mvaveChan || 0);

    const connLbl = MVAVE.bleConnected ? `BLE: ${MVAVE.devName}` : (MVAVE.connected ? `USB: ${MVAVE.devName}` : "Modo Offline · BLE / USB");
    if ($("mvConnStatus")) $("mvConnStatus").textContent = connLbl;
    $("mvBtnBleScan")?.classList.toggle("live", anyConn);
    $("mvBtnBleScan")?.classList.toggle("offline", !anyConn);
    if ($("mvBtnBleLbl")) $("mvBtnBleLbl").textContent = MVAVE.bleConnected ? "BLE" : (MVAVE.connected ? "USB" : (MVAVE.bleScanning ? "Buscando..." : "Offline"));
    if ($("mvBleScanToggle")) $("mvBleScanToggle").textContent = MVAVE.bleScanning ? "Detener" : "Buscar BLE";
    if ($("mvBtnConnect")) $("mvBtnConnect").textContent = MVAVE.connected ? "Desconectar USB" : "Buscar USB";
    if ($("homeMvaveSub")) {
      $("homeMvaveSub").textContent = anyConn
        ? `${connLbl} · ${mvaveSlotLabel(MVAVE.slot)}`
        : "KPT Pro · MK-300 · Blackbox · Tank-G/B · Chocolate · BLE & USB";
    }

    // Connection drawer tabs
    $("mvConnTabs")?.querySelectorAll("[data-mvctab]").forEach((b) => b.classList.toggle("active", b.dataset.mvctab === MVAVE.connTab));
    ["ble", "usb", "offline"].forEach((t) => $(`mvConnPane-${t}`)?.classList.toggle("hidden", MVAVE.connTab !== t));

    const slotCode = mvaveSlotLabel(MVAVE.slot);
    if ($("mvOledCode")) $("mvOledCode").textContent = slotCode;
    const presetName = prof.proto === "tankg"
      ? (TG_FACTORY_NAMES[MVAVE.slot] || `Preset ${slotCode}`)
      : (mvIsBbFamily(prof) ? (() => {
          const ampIdx = Math.max(0, mvBbLayout(prof).blocks.findIndex((b) => b.key === "amp"));
          return (BB_MODELS.amp[MVAVE.bb.models[ampIdx] || 0] || `Preset ${slotCode}`).replace(/^\d+\.\s*/, "");
        })() : `MIDI PC #${MVAVE.slot}`);
    if ($("mvActivePresetLbl")) $("mvActivePresetLbl").textContent = presetName;
    $("mvBtnSaveFlash")?.classList.toggle("dirty", !!MVAVE.tgDirty);

    // Collapsible Scenes drawer
    $("mvScenesRow")?.classList.toggle("hidden", !MVAVE.scenesOpen);
    const scBucket = MVAVE.scenes[mvSceneKey()] || {};
    $("mvScenesRow")?.querySelectorAll("[data-mvsc]").forEach((b) => {
      const id = b.dataset.mvsc;
      b.classList.toggle("active", id === MVAVE.activeScene);
      b.classList.toggle("has-snap", id !== "base" && !!scBucket[id]);
    });
    mvUpdateUndoRedoBtns();

    // Clean 4-tab bottom nav panes (param | offline | tools | import)
    $("mvBottomNav")?.querySelectorAll("[data-mvnav]").forEach((b) => b.classList.toggle("active", b.dataset.mvnav === MVAVE.nav));
    ["param", "offline", "tools", "import"].forEach((p) => $(`mvNavPane-${p}`)?.classList.toggle("hidden", MVAVE.nav !== p));
    if (MVAVE.nav !== "param") $("mvPinnedChain")?.classList.add("hidden");

    // Sub-tabs inside Extras (looper | drum | settings)
    const activeTool = ["looper", "drum", "settings"].includes(MVAVE.subTab) ? MVAVE.subTab : "looper";
    MVAVE.subTab = activeTool;
    $("mvSubTabs")?.querySelectorAll("[data-mvsub]").forEach((b) => b.classList.toggle("active", b.dataset.mvsub === activeTool));
    ["looper", "drum", "settings"].forEach((st) => $(`mvSubPane-${st}`)?.classList.toggle("hidden", activeTool !== st));

    renderMvBleDevices();
    if (MVAVE.connTab === "usb") renderMvUsbDevices();
    if (MVAVE.nav === "offline") renderMvOfflineLib();
    else if (MVAVE.nav === "param") renderMvToneEditor();
    else renderMvSubPanes();
  }

  function startMvBleScan() {
    $("mvBlePanel")?.classList.remove("hidden");
    if (!HAS_ANDROID || typeof ANDROID.bleStartScan !== "function") {
      renderMvBleDevices();
      return toast("El escáner Bluetooth nativo funciona desde el APK de Android");
    }
    if (MVAVE.bleScanning) {
      ANDROID.bleStopScan();
      MVAVE.bleScanning = false;
      renderMvaveUi();
      return;
    }
    MVAVE.bleDevices.clear();
    try {
      const bonded = JSON.parse(ANDROID.bleBondedList() || "[]");
      bonded.forEach((d) => { if (d?.address && d.isMvave) MVAVE.bleDevices.set(d.address, d); });
    } catch {}
    const res = ANDROID.bleStartScan();
    if (res === "BT_OFF") return toast("Activá el Bluetooth del teléfono para buscar pedales M-VAVE", true);
    if (res === "NO_BLUETOOTH" || res === "NO_SCANNER") return toast("Este dispositivo no soporta Bluetooth LE", true);
    MVAVE.bleScanning = true;
    renderMvaveUi();
    if (res === "REQUESTING_PERM") toast("Aceptá el permiso de Bluetooth para escanear pedales M-VAVE");
  }

  function mvRefreshNativeImports() {
    if (!HAS_ANDROID || typeof ANDROID.listMvaveImports !== "function") return;
    try {
      const list = JSON.parse(ANDROID.listMvaveImports() || "[]");
      list.forEach((it) => {
        if (!it?.name) return;
        const cat = it.cat === "cab" ? "cab" : "amp";
        if (!MVAVE.impFiles[cat].includes(it.name)) {
          MVAVE.impFiles[cat] = [it.name, ...MVAVE.impFiles[cat]];
        }
      });
    } catch {}
  }

  function openMvaveOverlay() {
    MVAVE.nav = "param";
    MVAVE.subTab = "looper";
    mvRefreshNativeImports();
    renderMvaveUi();
    openElAnim($("ovMvaveRig"));
    if (HAS_ANDROID && typeof ANDROID.bleHasPermissions === "function" && ANDROID.bleHasPermissions()) {
      const last = mvLoadLastBle();
      try {
        const bonded = JSON.parse(ANDROID.bleBondedList() || "[]");
        bonded.forEach((d) => { if (d?.address && d.isMvave) MVAVE.bleDevices.set(d.address, d); });
        renderMvBleDevices();
      } catch {}
      // Auto-discover & auto-connect known/nearby M-VAVE pedal when opening M-EFCS!
      if (!MVAVE.bleConnected && typeof ANDROID.bleIsEnabled === "function" && ANDROID.bleIsEnabled()) {
        if (last?.address && MVAVE.bleDevices.has(last.address)) {
          MVAVE.bleAddress = last.address;
          MVAVE.autoConnectArmed = false;
          ANDROID.bleConnect(last.address, last.name || "M-VAVE");
        } else if (!MVAVE.bleScanning && typeof ANDROID.bleStartScan === "function") {
          MVAVE.autoConnectArmed = true;
          const res = ANDROID.bleStartScan();
          if (res === "OK") {
            MVAVE.bleScanning = true;
            renderMvaveUi();
          } else {
            MVAVE.autoConnectArmed = false;
          }
        }
      }
    }
  }
  $("homeMvaveCard").addEventListener("click", openMvaveOverlay);
  $("cnBtnOpenMvave").addEventListener("click", () => { $("ovConnections").classList.add("hidden"); openMvaveOverlay(); });
  $("mvBtnBack").addEventListener("click", () => {
    MVAVE.autoConnectArmed = false;
    MVAVE.armedCtrlKey = null;
    if (HAS_ANDROID && typeof ANDROID.closeMvaveWebTab === "function") ANDROID.closeMvaveWebTab();
    if (MVAVE.bleScanning && HAS_ANDROID && typeof ANDROID.bleStopScan === "function") ANDROID.bleStopScan();
    closeElAnim($("ovMvaveRig"));
  });
  $("ovMvaveRig")?.addEventListener("pointerdown", (e) => {
    if (MVAVE.armedCtrlKey && !e.target.closest(".mv-tfader, .mv-kcell, .mv-bar-ctrl")) {
      setMvArmedCtrl(null);
    }
  });
  $("mvBtnBleScan").addEventListener("click", () => {
    haptic();
    const pan = $("mvBlePanel");
    if (pan && !pan.classList.contains("hidden")) {
      if (MVAVE.bleScanning && HAS_ANDROID && typeof ANDROID.bleStopScan === "function") ANDROID.bleStopScan();
      pan.classList.add("hidden");
    } else {
      pan?.classList.remove("hidden");
      if (MVAVE.connTab === "ble" && !MVAVE.bleConnected) startMvBleScan();
      else renderMvaveUi();
    }
  });
  $("mvBtnStyle")?.addEventListener("click", () => { haptic(); openMvStyleModal(); });
  $("mvConnTabs")?.querySelectorAll("[data-mvctab]").forEach((b) => b.onclick = () => {
    MVAVE.connTab = b.dataset.mvctab;
    haptic();
    renderMvaveUi();
  });
  $("mvBtnEnterOffline")?.addEventListener("click", () => {
    haptic();
    if (MVAVE.bleScanning && HAS_ANDROID && typeof ANDROID.bleStopScan === "function") ANDROID.bleStopScan();
    if (MVAVE.bleConnected && HAS_ANDROID && typeof ANDROID.bleDisconnect === "function") ANDROID.bleDisconnect();
    if (MVAVE.connected && HAS_ANDROID && typeof ANDROID.mvaveDisconnect === "function") { ANDROID.mvaveDisconnect(); MVAVE.connected = false; }
    $("mvBlePanel")?.classList.add("hidden");
    renderMvaveUi();
    toast("Modo Offline M-VAVE activo");
  });
  $("mvModeSeg")?.querySelectorAll("[data-mvmode]").forEach((b) => b.onclick = () => {
    MVAVE.editorMode = b.dataset.mvmode;
    haptic();
    renderMvaveUi();
  });
  $("mvScenesRow")?.querySelectorAll("[data-mvsc]").forEach((b) => b.onclick = () => mvSelectScene(b.dataset.mvsc));
  $("mvBtnCapScene")?.addEventListener("click", () => {
    const target = MVAVE.activeScene === "base" ? "A" : MVAVE.activeScene;
    mvCaptureScene(target);
  });
  $("mvBtnUndo")?.addEventListener("click", mvUndo);
  $("mvBtnRedo")?.addEventListener("click", mvRedo);
  $("swMvTgLiveSync")?.addEventListener("click", () => {
    MVAVE.tgLiveSync = !MVAVE.tgLiveSync;
    mvSaveUiPrefs();
    haptic();
    renderMvSubPanes();
    toast(MVAVE.tgLiveSync ? "⚡ Sync en vivo Tank-G/B activado" : "Sync en vivo pausado (guardado manual)");
  });
  $("mvOffSaveCurBtn")?.addEventListener("click", () => {
    haptic();
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const defName = `${prof.name} ${mvaveSlotLabel(MVAVE.slot)}`;
    const nm = prompt("Nombre para guardar en tu biblioteca offline:", defName);
    if (nm !== null) mvSaveToOfflineLib(nm || defName);
  });
  $("mvOffSearchInput")?.addEventListener("input", () => renderMvOfflineLib());
  $("mvOffExportBtn")?.addEventListener("click", () => {
    if (!MVAVE.offlineLib.length) return toast("Biblioteca offline M-VAVE vacía", true);
    const raw = JSON.stringify({ app: "livestage-mvave-studio", presets: MVAVE.offlineLib }, null, 2);
    const fn = `mvave-offline-presets-${new Date().toISOString().slice(0, 10)}.json`;
    if (HAS_ANDROID && typeof ANDROID.shareTextFile === "function") ANDROID.shareTextFile(fn, "application/json", raw);
    else downloadText(fn, raw);
    toast(`✓ Exportados ${MVAVE.offlineLib.length} presets M-VAVE`);
  });
  $("mvOffImportBtn")?.addEventListener("click", () => $("mvOffImportFile")?.click());
  $("mvOffImportFile")?.addEventListener("change", async (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const arr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.presets) ? parsed.presets : [parsed]);
      let added = 0;
      arr.forEach((p) => {
        if (p?.snap) {
          MVAVE.offlineLib.unshift({ ...p, id: `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` });
          added++;
        } else if (p?.bb || p?.tg) {
          MVAVE.offlineLib.unshift({
            id: `mv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: p.name || `Importado ${p.model || ""}`,
            model: p.model || prefs.mvaveModel || "kptpro",
            modelName: (MVAVE_PROFILES[p.model]?.name) || "M-VAVE",
            slotLabel: mvaveSlotLabel(p.slot || 0),
            savedAt: Date.now(),
            snap: { model: p.model || "kptpro", slot: p.slot || 0, bb: p.bb || null, tgRec: p.tg || null },
          });
          added++;
        }
      });
      mvSaveOfflineLib();
      renderMvOfflineLib();
      toast(`✓ Importados ${added} preset(s) M-VAVE`);
    } catch { toast("Archivo JSON inválido", true); } finally { e.target.value = ""; }
  });
  $("mvBlePanelClose")?.addEventListener("click", () => {
    if (MVAVE.bleScanning && HAS_ANDROID && typeof ANDROID.bleStopScan === "function") ANDROID.bleStopScan();
    $("mvBlePanel")?.classList.add("hidden");
  });
  $("mvBleScanToggle").addEventListener("click", () => { haptic(); startMvBleScan(); });
  $("mvPresetOpenPicker")?.addEventListener("click", () => { haptic(); openMvPresetPickerModal(false); });
  $("mvModelChips")?.querySelectorAll("[data-mvmodel]").forEach((b) => b.onclick = () => {
    haptic();
    prefs.mvaveModel = b.dataset.mvmodel;
    MVAVE.bank = 0;
    applyPrefs();
    renderMvaveUi();
  });
  $("mvOpenBankGridBtn")?.addEventListener("click", () => { haptic(); openMvPresetPickerModal(false); });
  const _openMvWebHub = (dest, url, title) => {
    haptic();
    if (HAS_ANDROID && typeof ANDROID.openMvaveWebTab === "function") {
      const navH = Math.round($("mvBottomNav")?.getBoundingClientRect().height || 66);
      ANDROID.openMvaveWebTab(dest, url, title, navH);
    } else {
      window.open(url, "_blank");
    }
  };
  $("mvQuickTone3000")?.addEventListener("click", () => _openMvWebHub("tone3000", "https://www.tone3000.com/", "TONE3000"));
  $("mvQuickCommunity")?.addEventListener("click", () => _openMvWebHub("community", "https://community.m-vave.com/#/?from=app", "M-VAVE Community"));
  $("mvBtnMoreMenu")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const menuItems = [];
    if (MVAVE.undoStack.length) menuItems.push({ ico: ico("undo") || "↶", label: "Deshacer último cambio", onClick: mvUndo });
    if (MVAVE.redoStack.length) menuItems.push({ ico: ico("redo") || "↷", label: "Rehacer cambio", onClick: mvRedo });
    menuItems.push(
      { ico: ico("refresh"), label: "Leer tono desde el pedal", onClick: () => {
        if (prof.proto === "tankg") tgReadFullBank(false);
        else bbReadLiveRam(false);
      }},
      { ico: ico("save"), label: "Guardar en biblioteca Offline", onClick: () => mvSaveToOfflineLib() },
      { ico: ico("download"), label: "Guardar en otro slot del pedal", onClick: () => openMvPresetPickerModal(true) },
      { ico: ico("sliders"), label: "Estilo visual (Pedales y Perillas)", onClick: () => openMvStyleModal() },
      { ico: ico("share"), label: "Exportar preset actual (.json)", onClick: () => {
        const raw = JSON.stringify({ model: prefs.mvaveModel, slot: MVAVE.slot, bb: MVAVE.bb, tg: Array.from(MVAVE.tgBank[MVAVE.slot] || []) }, null, 2);
        const fn = `mvave-${mvaveSlotLabel(MVAVE.slot)}.json`;
        if (HAS_ANDROID && typeof ANDROID.shareTextFile === "function") ANDROID.shareTextFile(fn, "application/json", raw);
        else downloadText(fn, raw);
      }},
      { ico: ico("trash") || "↻", label: "Restaurar tono por defecto", onClick: () => {
        mvPushUndo();
        MVAVE.bb = makeDefaultBbState(); MVAVE.tgDirty = true; renderMvaveUi(); toast("Preset restaurado en el editor");
      }},
    );
    showPopMenu(e.currentTarget, menuItems);
  });
  $("mvSubTabs")?.querySelectorAll("[data-mvsub]").forEach((b) => b.onclick = () => {
    MVAVE.subTab = b.dataset.mvsub;
    haptic();
    renderMvaveUi();
    animatePane($(`mvSubPane-${MVAVE.subTab}`));
  });
  $("mvBottomNav")?.querySelectorAll("[data-mvnav]").forEach((b) => b.onclick = () => {
    const dest = b.dataset.mvnav;
    haptic();
    if (HAS_ANDROID && typeof ANDROID.closeMvaveWebTab === "function") ANDROID.closeMvaveWebTab();
    MVAVE.nav = dest;
    if (dest === "import") mvRefreshNativeImports();
    renderMvaveUi();
    animatePane($(`mvNavPane-${dest}`));
  });
  $("mvImportTabs")?.querySelectorAll("[data-mvimp]").forEach((b) => b.onclick = () => {
    MVAVE.impTab = b.dataset.mvimp; haptic(); renderMvSubPanes();
  });
  $("mvImpLoadBtn")?.addEventListener("click", () => $("mvImpFileInput")?.click());
  $("mvImpFileInput")?.addEventListener("change", (e) => {
    const f = e.target.files?.[0]; if (!f) return;
    MVAVE.impFiles[MVAVE.impTab] = [f.name, ...(MVAVE.impFiles[MVAVE.impTab] || []).filter((x) => x !== f.name)];
    renderMvSubPanes();
    toast(`Archivo cargado: ${f.name}`);
    e.target.value = "";
  });
  $("mvImpSaveBtn")?.addEventListener("click", () => {
    toast(MVAVE.bleConnected ? "Conectado: elegí un archivo y tocá Audition / Save en el pedal" : "Conectá tu pedal M-VAVE por Bluetooth primero", !MVAVE.bleConnected);
  });
  $("mvGlobalEqSw")?.addEventListener("click", () => { MVAVE.globalEqOn = !MVAVE.globalEqOn; haptic(); renderMvSubPanes(); });
  $("mvGlobalEqReset")?.addEventListener("click", () => { MVAVE.globalEq = [0, 0, 0, 0, 0]; haptic(); renderMvSubPanes(); toast("Global EQ en plano (0 dB)"); });
  $("mvPresetPrev")?.addEventListener("click", () => {
    haptic();
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const total = prof.banks * prof.perBank;
    mvSelectPreset((MVAVE.slot - 1 + total) % total, false);
  });
  $("mvPresetNext")?.addEventListener("click", () => {
    haptic();
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    const total = prof.banks * prof.perBank;
    mvSelectPreset((MVAVE.slot + 1) % total, false);
  });
  $("mvModelSel").addEventListener("change", (e) => { prefs.mvaveModel = e.target.value; MVAVE.bank = 0; applyPrefs(); renderMvaveUi(); });
  $("mvChanSel").addEventListener("change", (e) => { prefs.mvaveChan = Number(e.target.value) || 0; applyPrefs(); });
  $("mvBtnReadPedal")?.addEventListener("click", () => {
    haptic();
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    if (prof.proto === "tankg") tgReadFullBank(false);
    else bbReadLiveRam(false);
  });
  $("mvBtnSaveFlash").addEventListener("click", () => {
    haptic();
    if (!MVAVE.bleConnected) {
      mvSaveToOfflineLib();
      return;
    }
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.kptpro;
    if (prof.proto === "tankg") tgSaveSlot(MVAVE.slot, false);
    else bbSaveFlash(MVAVE.slot);
  });
  $("mvFootTap")?.addEventListener("click", () => {
    haptic();
    const now = Date.now();
    MVAVE.tapTimes = MVAVE.tapTimes.filter((t) => now - t < 2500);
    MVAVE.tapTimes.push(now);
    let bpmMsg = "Tap Tempo enviado (CC 64)";
    if (MVAVE.tapTimes.length >= 2) {
      let sum = 0;
      for (let i = 1; i < MVAVE.tapTimes.length; i++) sum += (MVAVE.tapTimes[i] - MVAVE.tapTimes[i - 1]);
      const bpm = Math.max(40, Math.min(240, Math.round(60000 / (sum / (MVAVE.tapTimes.length - 1)))));
      MVAVE.drumBpm = bpm;
      renderMvSubPanes();
      bpmMsg = `TAP Tempo · ${bpm} BPM`;
    }
    if (MVAVE.bleConnected && MVAVE.bleMode === "midi" && HAS_ANDROID) ANDROID.bleSendMidi(0xB0 | ((prefs.mvaveChan || 0) & 0x0F), 64, 127);
    else if (HAS_ANDROID && typeof ANDROID.mvaveSendCc === "function" && MVAVE.connected) ANDROID.mvaveSendCc(prefs.mvaveChan || 0, 64, 127);
    toast(bpmMsg);
  });
  $("mvFootTuner")?.addEventListener("click", () => {
    haptic();
    if (MVAVE.bleConnected && MVAVE.bleMode === "midi" && HAS_ANDROID) ANDROID.bleSendMidi(0xB0 | ((prefs.mvaveChan || 0) & 0x0F), 68, 127);
    else if (HAS_ANDROID && typeof ANDROID.mvaveSendCc === "function" && MVAVE.connected) ANDROID.mvaveSendCc(prefs.mvaveChan || 0, 68, 127);
    toast("Toggle afinador enviado (CC 68)");
  });
  $("mvFootPrevSong")?.addEventListener("click", () => {
    haptic();
    if (MVAVE.bleConnected && MVAVE.bleMode === "midi" && HAS_ANDROID) ANDROID.bleSendMidi(0xC0 | ((prefs.mvaveChan || 0) & 0x0F), 0, 0);
    else if (HAS_ANDROID && typeof ANDROID.mvaveSendPc === "function" && MVAVE.connected) ANDROID.mvaveSendPc(prefs.mvaveChan || 0, 0);
    toast("Footswitch: Canción anterior (PC 0)");
  });
  $("mvFootNextSong")?.addEventListener("click", () => {
    haptic();
    if (MVAVE.bleConnected && MVAVE.bleMode === "midi" && HAS_ANDROID) ANDROID.bleSendMidi(0xC0 | ((prefs.mvaveChan || 0) & 0x0F), 1, 0);
    else if (HAS_ANDROID && typeof ANDROID.mvaveSendPc === "function" && MVAVE.connected) ANDROID.mvaveSendPc(prefs.mvaveChan || 0, 1);
    toast("Footswitch: Siguiente canción (PC 1)");
  });
  $("mvFootBanks")?.addEventListener("click", () => { haptic(); openMvPresetPickerModal(false); });
  $("swMvaveFootswitch").addEventListener("click", () => { prefs.mvaveFootswitch = !prefs.mvaveFootswitch; applyPrefs(); });
  $("swMvaveRig").addEventListener("click", () => {
    prefs.mvaveEnabled = !prefs.mvaveEnabled;
    applyPrefs();
    renderHome();
    toast(prefs.mvaveEnabled ? "M-VAVE Bluetooth activado en Inicio" : "M-VAVE oculto");
  });
  $("mvBtnConnect").addEventListener("click", () => {
    if (!HAS_ANDROID || typeof ANDROID.mvaveConnectAsync !== "function") {
      renderMvUsbDevices();
      return toast("Conectá tu pedal M-VAVE por USB-C OTG desde el APK de Android");
    }
    if (MVAVE.connected) {
      ANDROID.mvaveDisconnect();
      MVAVE.connected = false;
      if (!MVAVE.bleConnected) MVAVE.devName = "";
      renderMvaveUi();
      toast("USB M-VAVE desconectado");
      return;
    }
    renderMvUsbDevices();
    if (MVAVE.usbDevices.length === 1) {
      toast(`Conectando ${MVAVE.usbDevices[0].name}...`);
      ANDROID.mvaveConnectAsync(MVAVE.usbDevices[0].id);
    } else if (!MVAVE.usbDevices.length) {
      toast("Buscando pedal M-VAVE por USB-MIDI...");
      ANDROID.mvaveConnectAsync(-1);
    } else {
      toast(`${MVAVE.usbDevices.length} dispositivos USB-MIDI encontrados — elegí uno abajo`);
    }
  });

  // Native Embedded Web Hub Callbacks (TONE3000 & M-VAVE Community)
  window.__onMvHubClosed = () => {
    if (MVAVE.nav === "tone3000" || MVAVE.nav === "community") {
      MVAVE.nav = "param";
      renderMvaveUi();
    }
  };
  window.__onMvaveFileDownloaded = (fileName, sizeBytes, category) => {
    const cat = category === "cab" ? "cab" : "amp";
    MVAVE.impFiles[cat] = [fileName, ...(MVAVE.impFiles[cat] || []).filter((x) => x !== fileName)];
    renderMvSubPanes();
    const kb = Math.max(1, Math.round((Number(sizeBytes) || 0) / 1024));
    toast(`✓ Descargado en Import (${cat.toUpperCase()}): ${fileName} (${kb} KB)`);
  };
  window.__onMvaveFileDownloadError = (err) => {
    toast(String(err || "No se pudo descargar el archivo"), true);
  };

  // Native BLE Callbacks from MvaveBleDriver.kt
  window.__onBleDeviceFound = (jsonStr) => {
    try {
      const d = JSON.parse(jsonStr);
      if (!d?.address) return;
      MVAVE.bleDevices.set(d.address, d);
      renderMvBleDevices();
      if (MVAVE.autoConnectArmed && !MVAVE.bleConnected && HAS_ANDROID && typeof ANDROID.bleConnect === "function") {
        const last = mvLoadLastBle();
        const isSaved = last?.address && d.address === last.address;
        const isKnownMvave = d.isMvave && (d.hasAe40 || d.hasMidi || (d.detectedModel && d.detectedModel !== "unknown"));
        if (isSaved || isKnownMvave) {
          MVAVE.autoConnectArmed = false;
          MVAVE.bleAddress = d.address;
          if (d.detectedModel && MVAVE_PROFILES[d.detectedModel]) {
            prefs.mvaveModel = d.detectedModel;
            applyPrefs();
          }
          ANDROID.bleConnect(d.address, d.name || "M-VAVE");
        }
      }
    } catch {}
  };
  window.__onBlePermResult = (ok) => {
    if (!ok) {
      MVAVE.bleScanning = false;
      MVAVE.autoConnectArmed = false;
      renderMvaveUi();
      toast("Permiso de Bluetooth denegado", true);
    }
  };
  window.__onBleState = (st, detail, mode, devName) => {
    if (st === "scanning") {
      MVAVE.bleScanning = true;
      renderMvaveUi();
    } else if (st === "scan_stopped") {
      MVAVE.bleScanning = false;
      MVAVE.autoConnectArmed = false;
      renderMvaveUi();
    } else if (st === "connecting" || st === "reconnecting") {
      if (st === "reconnecting") {
        MVAVE.bleConnected = false;
        mvStopKeepalive();
      }
      if ($("mvConnStatus")) $("mvConnStatus").textContent = detail || "Reconectando por Bluetooth...";
      if ($("mvHeaderVer")) $("mvHeaderVer").textContent = "SYNC";
    } else if (st === "ready") {
      MVAVE.bleConnected = true;
      MVAVE.autoConnectArmed = false;
      MVAVE.bleMode = mode || "ae40";
      MVAVE.devName = devName || "M-VAVE BLE";
      MVAVE.bleBuf = [];
      renderMvaveUi();
      if (MVAVE.bleMode === "ae40") {
        mvStartKeepalive();
      }
      setTimeout(() => mvAutoIdentifyAndSync(), 260);
    } else if (st === "disconnected") {
      MVAVE.bleConnected = false;
      MVAVE.bleMode = "none";
      MVAVE.autoDetectedModel = "";
      mvStopKeepalive();
      if (!MVAVE.connected) MVAVE.devName = "";
      renderMvaveUi();
      toast("Pedal M-VAVE Bluetooth desconectado");
    } else if (st === "error" || st === "scan_error") {
      MVAVE.bleConnected = false;
      MVAVE.bleScanning = false;
      MVAVE.autoConnectArmed = false;
      mvStopKeepalive();
      renderMvaveUi();
      toast(detail || "Error Bluetooth BLE", true);
    }
  };
  window.__onBleData = (hexStr) => {
    const bytes = mvHexToBytes(hexStr);
    if (!bytes.length) return;
    const frames = mvBlePushBytes(bytes);
    for (const f of frames) {
      for (const w of [...MVAVE.bleWaiters]) {
        const res = w.accept(f);
        if (res !== undefined && res !== null) {
          clearTimeout(w.timer);
          const idx = MVAVE.bleWaiters.indexOf(w);
          if (idx >= 0) MVAVE.bleWaiters.splice(idx, 1);
          w.resolve(res);
        }
      }
    }
  };
  window.__onMvaveConnectResult = (ok, msg) => {
    MVAVE.connected = !!ok;
    if (ok) MVAVE.devName = String(msg || "M-VAVE USB-MIDI");
    else if (!MVAVE.bleConnected) MVAVE.devName = "";
    renderMvaveUi();
    toast(ok ? `Conectado por USB: ${MVAVE.devName}` : String(msg || "No se pudo conectar"), !ok);
  };
  window.__onMidiMessage = (st, d1, d2) => {
    const type = st & 0xF0;
    const lbl = type === 0xC0 ? `PC #${d1}` : (type === 0xB0 ? `CC ${d1} = ${d2}` : `0x${st.toString(16)} ${d1}`);
    if ($("mvLastMidi")) $("mvLastMidi").textContent = lbl;
    if (!prefs.mvaveFootswitch) return;
    if (type === 0xC0 || (type === 0xB0 && d2 > 63)) {
      const code = type === 0xC0 ? d1 : (d1 >= 20 && d1 <= 23 ? d1 - 20 : -1);
      if (code === 0 && !$("ovSongViewer").classList.contains("hidden")) $("svPrevInSet")?.click();
      else if (code === 1 && !$("ovSongViewer").classList.contains("hidden")) $("svNextInSet")?.click();
      else if (code === 2 && !$("ovSongViewer").classList.contains("hidden")) toggleViewerScroll();
      else if (code === 3 && prefs.padsEnabled) $("svPadChip")?.click();
    }
  };
  $("svMvaveChip").addEventListener("click", () => {
    if (!S.activeSong) return;
    const prof = MVAVE_PROFILES[prefs.mvaveModel] || MVAVE_PROFILES.blackbox;
    const total = prof.banks * prof.perBank;
    let opts = `<button type="button" class="os-row-item" data-mvs="-1"><span>Sin preset M-VAVE vinculado</span><span>${(S.activeSong.mvSlot ?? -1) < 0 ? "✓" : ""}</span></button>`;
    for (let i = 0; i < total; i++) {
      const extra = prof.proto === "tankg" && TG_FACTORY_NAMES[i] ? ` · ${esc(TG_FACTORY_NAMES[i])}` : "";
      opts += `<button type="button" class="os-row-item" data-mvs="${i}"><span style="font-family:var(--mono);font-weight:700;">${mvaveSlotLabel(i)}${extra}</span><span>${S.activeSong.mvSlot === i ? "✓" : ""}</span></button>`;
    }
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="mvCl">✕</button><strong>Preset M-VAVE</strong><span></span></div>
      <div class="os-group" style="max-height:54dvh;overflow-y:auto;">${opts}</div>
    `, (box) => {
      box.querySelector("#mvCl").onclick = closeModal;
      box.querySelectorAll("[data-mvs]").forEach((b) => b.onclick = () => {
        S.activeSong.mvSlot = Number(b.dataset.mvs);
        persistSongs();
        closeModal();
        renderSongViewer();
        toast(S.activeSong.mvSlot >= 0 ? `Vinculada a M-VAVE ${mvaveSlotLabel(S.activeSong.mvSlot)}` : "Vínculo M-VAVE quitado");
      });
    });
  });

  $("rowConnections").addEventListener("click", () => $("ovConnections").classList.remove("hidden"));
  $("cnBtnBack").addEventListener("click", () => closeElAnim($("ovConnections")));
  $("cnBtnCheckOta").addEventListener("click", () => checkCloudOta(true));
  $("cnBtnSyncCatalog").addEventListener("click", () => syncCloudLibrary(true));
  $("cnBtnImportFile").addEventListener("click", () => $("osFileInput").click());
  $("cnBtnExportJson").addEventListener("click", () => {
    const raw = JSON.stringify({ app: "live-stage", songs: S.songs, events: S.events, exportedAt: new Date().toISOString() }, null, 2);
    const fn = `live-stage-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (HAS_ANDROID && typeof ANDROID.shareTextFile === "function") ANDROID.shareTextFile(fn, "application/json", raw);
    else downloadText(fn, raw);
  });

  function downloadText(filename, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    a.download = filename; a.click();
  }

  $("osFileInput").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    let totalAdded = 0;
    let totalSkipped = 0;
    let totalErrors = 0;
    const incomingBatch = [];
    const now = Date.now();
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const txt = await file.text();
          if (file.name.toLowerCase().endsWith(".json")) {
            const d = JSON.parse(txt);
            const arr = Array.isArray(d.songs) ? d.songs : (Array.isArray(d) ? d : []);
            for (const s of arr) {
              if (!s || !s.title) continue;
              const cleaned = SE ? SE.cleanAndAlignChords(String(s.body || "")) : String(s.body || "").trim();
              incomingBatch.push({
                id: s.id || `my_${now}_${i}_${incomingBatch.length}`,
                title: String(s.title).trim(),
                artist: String(s.artist || "").trim(),
                key: String(s.key || (SE ? SE.detectKeyFromText(cleaned) : "") || "G").trim(),
                bpm: Number(s.bpm) || 80,
                capo: Number(s.capo) || 0,
                setlist: String(s.setlist || "Importadas").trim(),
                notes: String(s.notes || ""),
                fav: !!s.fav,
                body: cleaned,
                updatedAt: s.updatedAt || now,
              });
            }
          } else {
            const meta = (SE && typeof SE.extractChordProMeta === "function") ? (SE.extractChordProMeta(txt) || {}) : {};
            // Parse standard ChordPro directives {title:...}, {t:...}, {artist:...}, {subtitle:...}, {key:...}, {capo:...}, {tempo:...}
            const cpVal = (re) => { const m = txt.match(re); return m ? m[1].trim() : ""; };
            const cpTitle = meta.title || cpVal(/\{\s*(?:title|t)\s*:\s*([^}]+)\}/i);
            const cpArtist = meta.artist || cpVal(/\{\s*(?:artist|subtitle|st|a)\s*:\s*([^}]+)\}/i);
            const cpKey = meta.key || cpVal(/\{\s*(?:key|k)\s*:\s*([^}]+)\}/i);
            const cpCapo = meta.capo || cpVal(/\{\s*(?:capo)\s*:\s*(\d{1,2})\s*\}/i);
            const cpBpm = meta.bpm || cpVal(/\{\s*(?:tempo|bpm)\s*:\s*(\d{2,3})\s*\}/i);
            const mCapo = txt.match(/(?:capo(?:traste)?|cejilla)\s*:?\s*(\d{1,2})/i);
            const bodyNoDirectives = txt.replace(/^\s*\{\s*(?:title|t|artist|subtitle|st|a|key|k|capo|tempo|bpm|time|meta|comment|c)\s*:[^}]*\}\s*$/gim, "");
            const cleanBody = SE ? SE.cleanAndAlignChords(bodyNoDirectives) : bodyNoDirectives.trim();
            const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").trim();
            let title = (cpTitle || baseName || "Canción importada").trim();
            let artist = cpArtist.trim();
            if (!artist && title.includes(" - ")) {
              const pts = title.split(" - ");
              artist = pts[0].trim();
              title = pts.slice(1).join(" - ").trim() || title;
            }
            incomingBatch.push({
              id: `my_${now}_${i}`,
              title,
              artist,
              key: cpKey || (SE ? SE.detectKeyFromText(cleanBody) : "") || "G",
              bpm: Number(cpBpm) || 80,
              capo: Number(cpCapo) || (mCapo ? Math.min(11, parseInt(mCapo[1], 10) || 0) : 0),
              setlist: "Importadas",
              notes: "",
              fav: false,
              body: cleanBody,
              updatedAt: now,
            });
          }
        } catch (_) {
          totalErrors++;
        }
      }
      if (incomingBatch.length) {
        totalAdded = mergeSongs(incomingBatch);
        totalSkipped = Math.max(0, incomingBatch.length - totalAdded);
        await flushSongsNow();
      }
      renderSongsList();
      renderHome();
      if (totalAdded > 0) {
        const extra = [
          totalSkipped ? `${totalSkipped} ya existían` : "",
          totalErrors ? `${totalErrors} con error` : "",
        ].filter(Boolean).join(" · ");
        toast(`✓ Importadas ${totalAdded} ${totalAdded === 1 ? "canción" : "canciones"}${extra ? ` (${extra})` : ""}`);
      } else if (totalSkipped > 0) {
        toast(`Todas las canciones (${totalSkipped}) ya estaban en tu biblioteca`);
      } else {
        toast("No se pudieron importar canciones del archivo seleccionado", true);
      }
    } catch (err) {
      toast("Error leyendo archivos: " + err.message, true);
    }
    e.target.value = "";
  });

  /* ==================== CLOUD SYNC & RELIABLE ZERO-CACHE OTA ==================== */
  const OTA_REPO = "copperchain-labs/live-stage";
  const RAW_BASE = `https://raw.githubusercontent.com/${OTA_REPO}/main`;
  let pendingOtaApk = null;

  window.__onOtaStatus = (kind, msg) => {
    const txt = String(msg || "");
    if ($("cnOtaHint") && txt) $("cnOtaHint").textContent = txt;
    if ($("homeOtaSub") && txt && !$("homeOtaBanner")?.classList.contains("hidden")) $("homeOtaSub").textContent = txt;
    if (txt) toast(txt, kind === "error");
  };

  window.__onNativeGoogleAuth = async (idToken, accessToken) => {
    try {
      toast("Verificando cuenta de Google...");
      await CL.signInWithGoogleCredential(idToken, accessToken);
      const u = CL.getUser();
      renderSettings();
      renderHome();
      await refreshSocialAndChats();
      if ($("obAuthStatus")) {
        $("obAuthStatus").style.color = "var(--ok)";
        $("obAuthStatus").textContent = `✓ Conectado como ${u.email || u.displayName}`;
      }
      if ($("ovOnboarding") && !$("ovOnboarding").classList.contains("hidden")) {
        setTimeout(() => finishOnboarding(false), 600);
      }
      toast(`✓ Cuenta de Google vinculada (${u.email || u.displayName})`);
    } catch (e) {
      if ($("obAuthStatus")) {
        $("obAuthStatus").style.color = "var(--danger)";
        $("obAuthStatus").textContent = e?.message || "No se pudo vincular con Google";
      }
      toast(e?.message || "Error vinculando cuenta de Google", true);
    }
  };
  window.__onNativeGoogleAuthError = (msg) => {
    if ($("obAuthStatus")) {
      $("obAuthStatus").style.color = "var(--danger)";
      $("obAuthStatus").textContent = msg || "Error iniciando sesión con Google";
    }
    toast(msg || "Error con Google Sign-In", true);
  };

  let _otaResolvedRawBase = "";
  async function resolveLatestCommitRawBase(repo, branch = "main") {
    try {
      const r = await fetch(`https://api.github.com/repos/${repo}/commits/${branch}?t=${Date.now()}`, {
        cache: "no-store",
        headers: { Accept: "application/vnd.github.v3+json" },
      });
      if (r.ok) {
        const meta = await r.json();
        if (meta && typeof meta.sha === "string" && /^[0-9a-f]{40}$/i.test(meta.sha)) {
          return `https://raw.githubusercontent.com/${repo}/${meta.sha}`;
        }
      }
    } catch (_) {}
    return `https://raw.githubusercontent.com/${repo}/${branch}`;
  }

  async function fetchOtaManifestFresh() {
    // 1) Resolve exact latest commit SHA on main -> ZERO Fastly CDN stale cache for manifest, APK & UI!
    _otaResolvedRawBase = await resolveLatestCommitRawBase(OTA_REPO, "main");
    try {
      const resp = await fetch(`${_otaResolvedRawBase}/ota-manifest.json?t=${Date.now()}`, { cache: "no-store" });
      if (resp.ok) return await resp.json();
    } catch (_) {}
    // 2) Fallback: GitHub Contents API (0-second cache)
    try {
      const apiResp = await fetch(`https://api.github.com/repos/${OTA_REPO}/contents/ota-manifest.json?ref=main&t=${Date.now()}`, {
        cache: "no-store",
        headers: { Accept: "application/vnd.github.v3+json" },
      });
      if (apiResp.ok) {
        const meta = await apiResp.json();
        if (meta && meta.content) {
          const decoded = atob(String(meta.content).replace(/\s+/g, ""));
          return JSON.parse(decoded);
        }
      }
    } catch (_) {}
    // 3) Final fallback: raw main
    const resp = await fetch(`${RAW_BASE}/ota-manifest.json?t=${Date.now()}`, { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    return await resp.json();
  }

  async function triggerOtaApkInstall(rv) {
    if (!rv || !HAS_ANDROID || typeof ANDROID.otaInstallApkFromUrl !== "function") return;
    // Always re-resolve latest commit SHA right before downloading so we NEVER get an older cached APK!
    const freshBase = await resolveLatestCommitRawBase(OTA_REPO, "main");
    _otaResolvedRawBase = freshBase;
    const rawUrl = /^https?:\/\//i.test(rv.apkUrl) ? rv.apkUrl : `${freshBase}/${rv.apkUrl}`;
    const url = `${rawUrl}${rawUrl.includes("?") ? "&" : "?"}t=${Date.now()}`;
    toast(`Descargando última versión Live Stage v${rv.apkVersionName}...`);
    ANDROID.otaInstallApkFromUrl(url, rv.apkHash || String(rv.apkVersionCode || ""));
  }

  $("homeOtaBtn")?.addEventListener("click", () => {
    if (pendingOtaApk) triggerOtaApkInstall(pendingOtaApk);
    else checkCloudOta(true);
  });

  async function syncCloudLibrary(manual = false) {
    try {
      let pack = null;
      // 1) Try latest catalog from main repository
      try {
        const resp = await fetch(`${RAW_BASE}/web/worship-pack.json?t=${Date.now()}`, { cache: "no-store" });
        if (resp.ok) pack = await resp.json();
      } catch (_) {}
      // 2) Fallback to bundled offline catalog inside APK if no network
      if (!pack) {
        for (const path of ["worship-pack.json", "worship-catalog.json"]) {
          try {
            const r2 = await fetch(path, { cache: "no-store" });
            if (r2.ok) { pack = await r2.json(); break; }
          } catch (_) {}
        }
      }
      if (!pack) throw new Error("No se pudo obtener la biblioteca principal");
      pruneLegacyStubs();
      const added = mergeSongs(pack.songs || []);
      localStorage.setItem("os_wp_full_v3", "1");
      localStorage.setItem(LS_CAT_SYNCED, "1");
      if (catalogRemoteHash) localStorage.setItem(LS.WP_VER, catalogRemoteHash);
      else if (!localStorage.getItem(LS.WP_VER)) localStorage.setItem(LS.WP_VER, "synced_local");
      if (CL?.isFirebaseActive?.()) {
        const st = await CL.fetchCloudPersonalState().catch(() => null);
        if (st?.cloudCatalogExtra?.length) mergeSongs(st.cloudCatalogExtra);
      }
      updateSyncCloudBtn();
      renderSongsList();
      renderHome();
      if (manual) toast(added > 0 ? `✓ +${added} canciones sincronizadas (${S.songs.length} total)` : `✓ Biblioteca al día (${S.songs.length} canciones)`);
    } catch (e) {
      if (manual) toast("No se pudo sincronizar (" + e.message + ")", true);
    }
  }

  async function checkCloudOta(manual = false) {
    try {
      if (manual) toast("Buscando actualización en GitHub...");
      const rv = await fetchOtaManifestFresh();
      if (rv.worshipPackHash) {
        catalogRemoteHash = rv.worshipPackHash;
        updateSyncCloudBtn();
      }
      if (!HAS_ANDROID) {
        $("cnOtaHint").textContent = `Versión web al día (v${rv.apkVersionName || "2.7.0"})`;
        if (manual) toast("✓ Live Stage al día");
        return;
      }
      const lv = JSON.parse(ANDROID.getAppVersionInfo?.() || "{}");
      const curUi = lv.uiHash || window.__BUNDLED_UI_HASH__ || "";
      const remoteVc = Number(rv.apkVersionCode || 0);
      const localVc = Number(lv.versionCode || 0);

      if (remoteVc > localVc && rv.apkUrl && typeof ANDROID.otaInstallApkFromUrl === "function") {
        pendingOtaApk = rv;
        if ($("homeOtaBanner")) {
          $("homeOtaTitle").textContent = `Nueva versión v${rv.apkVersionName} disponible`;
          $("homeOtaSub").textContent = `Tu APK: v${lv.versionName || "?"} → Nueva: v${rv.apkVersionName} (Bluetooth + mejoras)`;
          $("homeOtaBanner").classList.remove("hidden");
        }
        $("cnOtaHint").textContent = `Actualización lista: v${rv.apkVersionName} (tocá para instalar)`;
        if (manual) {
          triggerOtaApkInstall(rv);
          return;
        }
        // Still update web UI immediately in background if uiHash changed (using immutable commit SHA!)
        if (rv.uiHash && rv.uiHash !== curUi && typeof ANDROID.otaUpdateUiFromCloud === "function") {
          ANDROID.otaUpdateUiFromCloud(_otaResolvedRawBase || RAW_BASE, rv.uiHash);
        }
        return;
      }

      $("homeOtaBanner")?.classList.add("hidden");
      pendingOtaApk = null;
      if (rv.uiHash && rv.uiHash !== curUi && typeof ANDROID.otaUpdateUiFromCloud === "function") {
        $("cnOtaHint").textContent = `Actualizando interfaz (${rv.uiHash})...`;
        if (manual) toast("Descargando interfaz actualizada...");
        ANDROID.otaUpdateUiFromCloud(_otaResolvedRawBase || RAW_BASE, rv.uiHash);
        return;
      }
      $("cnOtaHint").textContent = `Al día · v${lv.versionName || rv.apkVersionName || "2.7.0"} (${curUi || rv.uiHash})`;
      if (manual) toast(`✓ Ya tenés la última versión (v${lv.versionName || rv.apkVersionName})`);
    } catch (e) {
      if (manual) toast("Error al verificar OTA: " + e.message, true);
    }
  }

  /* ==================== ONE-TIME WELCOME ONBOARDING WIZARD (4 STEPS) ==================== */
  const LS_ONBOARD_DONE = "os_onboarding_done_v1";
  const OB = { step: 1, photoData: "", avatarId: "" };

  function renderOnboardingStep(shouldAnim = false) {
    const s = OB.step;
    $("obStepLbl").textContent = `Paso ${s} de 4`;
    $("obBars").querySelectorAll(".os-ob-bar").forEach((bar, i) => bar.classList.toggle("done", i < s));
    for (let i = 1; i <= 4; i++) {
      const el = $(`obStep${i}`);
      if (!el) continue;
      el.classList.toggle("hidden", i !== s);
      if (i === s && shouldAnim) animatePane(el);
    }
    if (shouldAnim) {
      const obBody = $("ovOnboarding")?.querySelector(".os-ob-body");
      if (obBody) obBody.scrollTop = 0;
    }
    $("obBtnPrev").classList.toggle("hidden", s === 1);
    $("obBtnNext").textContent = s < 4 ? "Siguiente" : "Empezar a usar Live Stage";

    if (s === 1) {
      applyAvatarEl($("obAvatar"), { displayName: $("obName").value || "Live Stage", photoData: OB.photoData, avatarId: OB.avatarId }, $("obName").value || "LS");
    } else if (s === 2) {
      const insts = [
        ["guitar", "Guitarra"],
        ["piano", "Piano / Teclado"],
        ["bass", "Bajo"],
        ["ukulele", "Ukelele"],
        ["charango", "Charango"],
      ];
      $("obInstGrid").innerHTML = insts.map(([id, lbl]) => `
        <button type="button" class="os-ob-inst-card ${(prefs.defInst || "guitar") === id ? "active" : ""}" data-obinst="${id}">
          ${ico("music")}
          <span>${lbl}</span>
        </button>
      `).join("");
      $("obInstGrid").querySelectorAll("[data-obinst]").forEach((b) => b.onclick = () => {
        prefs.defInst = b.dataset.obinst;
        S.inst = b.dataset.obinst;
        S.stInst = b.dataset.obinst;
        applyPrefs();
        haptic();
        renderOnboardingStep(false);
      });
      $("obSwPads").classList.toggle("on", !!prefs.padsEnabled);
      $("obSwMvave").classList.toggle("on", !!prefs.mvaveEnabled);
      $("obSwGp200").classList.toggle("on", !!prefs.gp200Enabled);
    } else if (s === 3) {
      $("obSwDark").classList.toggle("on", !!prefs.darkMode);
      $("obAccentGrid").innerHTML = ACCENTS.map((t) => `
        <button type="button" class="os-swatch ${prefs.accent === t.id ? "active" : ""}" data-obacc="${t.id}">
          <span class="os-swatch-dot" style="background:${t.dot};"></span>
          <span>${esc(t.label)}</span>
        </button>
      `).join("");
      $("obAccentGrid").querySelectorAll("[data-obacc]").forEach((b) => b.onclick = () => {
        prefs.accent = b.dataset.obacc;
        applyPrefs();
        haptic();
        renderOnboardingStep(false);
      });
      $("obChordStyleSeg").querySelectorAll("[data-obcs]").forEach((b) => b.classList.toggle("active", (prefs.chordStyle || "pill") === b.dataset.obcs));
      $("obChordColors").innerHTML = CHORD_COLORS.map((c) => `
        <button type="button" class="os-swatch-btn ${(prefs.chordColor || "#e14b5a") === c.id ? "active" : ""}" data-obcc="${c.id}" style="background:${c.id};" title="${esc(c.label)}"></button>
      `).join("");
      $("obChordColors").querySelectorAll("[data-obcc]").forEach((b) => b.onclick = () => {
        prefs.chordColor = b.dataset.obcc;
        applyPrefs();
        haptic();
        renderOnboardingStep(false);
      });
    } else if (s === 4) {
      const isFb = CL?.isFirebaseActive?.();
      if (isFb) {
        const u = CL.getUser();
        $("obAuthStatus").style.color = "var(--ok)";
        $("obAuthStatus").textContent = `✓ Conectado como ${u.email || u.displayName}`;
      }
    }
  }

  async function saveOnboardingProfileOnly() {
    const nm = ($("obName").value || "").trim() || "Músico";
    const rawU = ($("obUser").value || "").trim() || nm;
    const handle = CL.normHandle(rawU) || "musico";
    const instName = INST_SHORT[prefs.defInst] || "Guitarra";
    try {
      await CL.updateMyProfile({
        displayName: nm,
        username: handle,
        instrument: instName,
        photoData: OB.photoData,
        avatarId: OB.avatarId,
      });
    } catch (_) {}
  }

  async function finishOnboarding(saveProfile = true) {
    if (saveProfile) await saveOnboardingProfileOnly();
    localStorage.setItem(LS_ONBOARD_DONE, "1");
    $("ovOnboarding").classList.add("hidden");
    applyPrefs();
    renderHome();
    renderSettings();
    renderSongsList();
  }

  function openOnboardingIfFirstTime() {
    if (localStorage.getItem(LS_ONBOARD_DONE) === "1") return;
    // Pre-populate cleanly without leaking any hardcoded personal name
    const u = CL?.getUser?.() || {};
    const isRealName = u.displayName && u.displayName !== "Músico";
    $("obName").value = isRealName ? u.displayName : "";
    $("obUser").value = (u.username && u.username !== "musico") ? u.username : "";
    OB.step = 1;
    OB.photoData = u.photoData || "";
    OB.avatarId = u.avatarId || "";
    renderOnboardingStep(true);
    $("ovOnboarding").classList.remove("hidden");
  }

  $("obName")?.addEventListener("input", () => {
    const v = $("obName").value.trim();
    if (!$("obUser").dataset.touched) {
      $("obUser").value = CL.normHandle(v.replace(/\s+/g, "_"));
    }
    applyAvatarEl($("obAvatar"), { displayName: v || "Live Stage", photoData: OB.photoData, avatarId: OB.avatarId }, v || "LS");
  });
  $("obUser")?.addEventListener("input", () => { $("obUser").dataset.touched = "1"; });
  $("obAvatarBtn")?.addEventListener("click", () => {
    openModal(`
      <div class="os-sheet-head"><button type="button" class="os-circle-btn" id="obAvCl">✕</button><strong>Elegir avatar</strong><span></span></div>
      <div class="os-row" style="gap:8px;">
        <button type="button" class="os-btn os-btn-primary" id="obAvGal" style="flex:1;height:42px;">${ico("camera")} Galería</button>
        <button type="button" class="os-btn" id="obAvInit" style="height:42px;">Iniciales</button>
      </div>
      <div class="os-av-grid">
        ${APP_AVATARS.map((a) => `
          <button type="button" class="os-av-opt ${!OB.photoData && OB.avatarId === a.id ? "active" : ""}" data-obavid="${a.id}">
            <span class="os-avatar" style="width:44px;height:44px;background:${a.bg};">${a.svg}</span>
            <span>${esc(a.label)}</span>
          </button>
        `).join("")}
      </div>
    `, (box) => {
      box.querySelector("#obAvCl").onclick = closeModal;
      box.querySelector("#obAvGal").onclick = () => {
        closeModal();
        const inp = document.createElement("input");
        inp.type = "file"; inp.accept = "image/*";
        inp.onchange = (ev) => {
          const file = ev.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              const cv = document.createElement("canvas"); cv.width = 192; cv.height = 192;
              const ctx = cv.getContext("2d");
              const side = Math.min(img.width, img.height);
              ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 192, 192);
              OB.photoData = cv.toDataURL("image/jpeg", 0.78);
              OB.avatarId = "";
              renderOnboardingStep();
            };
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
        };
        inp.click();
      };
      box.querySelector("#obAvInit").onclick = () => { OB.photoData = ""; OB.avatarId = ""; closeModal(); renderOnboardingStep(); };
      box.querySelectorAll("[data-obavid]").forEach((b) => b.onclick = () => { OB.photoData = ""; OB.avatarId = b.dataset.obavid; closeModal(); renderOnboardingStep(); });
    });
  });
  $("obSwPads")?.addEventListener("click", () => { prefs.padsEnabled = !prefs.padsEnabled; applyPrefs(); haptic(); renderOnboardingStep(false); });
  $("obSwMvave")?.addEventListener("click", () => { prefs.mvaveEnabled = !prefs.mvaveEnabled; applyPrefs(); haptic(); renderOnboardingStep(false); });
  $("obSwGp200")?.addEventListener("click", () => { prefs.gp200Enabled = !prefs.gp200Enabled; applyPrefs(); haptic(); renderOnboardingStep(false); });
  $("obSwDark")?.addEventListener("click", () => { prefs.darkMode = !prefs.darkMode; applyPrefs(); haptic(); renderOnboardingStep(false); });
  $("obChordStyleSeg")?.querySelectorAll("[data-obcs]").forEach((b) => b.onclick = () => {
    prefs.chordStyle = b.dataset.obcs; applyPrefs(); haptic(); renderOnboardingStep(false);
  });
  $("obBtnGoogle")?.addEventListener("click", async () => {
    await saveOnboardingProfileOnly();
    try {
      const r = await CL.signInWithGoogle();
      if (r?.pendingNative) {
        $("obAuthStatus").style.color = "var(--accent)";
        $("obAuthStatus").textContent = "Elegí tu cuenta de Google...";
        return;
      }
      await finishOnboarding(false);
    } catch (e) {
      $("obAuthStatus").style.color = "var(--danger)";
      $("obAuthStatus").textContent = e?.message || "No se pudo conectar con Google";
    }
  });
  $("obBtnEmailIn")?.addEventListener("click", async () => {
    try {
      $("obAuthStatus").textContent = "Iniciando sesión...";
      await CL.signInWithEmail($("obEmail").value, $("obPass").value);
      await finishOnboarding(false);
      toast("✓ Sesión iniciada");
    } catch (e) {
      $("obAuthStatus").style.color = "var(--danger)";
      $("obAuthStatus").textContent = e?.message || "Error al iniciar sesión";
    }
  });
  $("obBtnEmailUp")?.addEventListener("click", async () => {
    try {
      $("obAuthStatus").textContent = "Creando cuenta...";
      const nm = ($("obName").value || "").trim() || ($("obEmail").value || "").split("@")[0] || "Músico";
      const un = ($("obUser").value || "").trim() || nm;
      await CL.signUpWithEmail($("obEmail").value, $("obPass").value, nm, un, INST_SHORT[prefs.defInst] || "Guitarra");
      await finishOnboarding(false);
      toast("✓ Cuenta creada y sincronizada");
    } catch (e) {
      $("obAuthStatus").style.color = "var(--danger)";
      $("obAuthStatus").textContent = e?.message || "Error creando cuenta";
    }
  });
  $("obBtnPrev")?.addEventListener("click", () => { if (OB.step > 1) { OB.step--; haptic(); renderOnboardingStep(true); } });
  $("obBtnNext")?.addEventListener("click", async () => {
    haptic();
    if (OB.step === 1) await saveOnboardingProfileOnly();
    if (OB.step < 4) { OB.step++; renderOnboardingStep(true); }
    else await finishOnboarding(true);
  });
  $("obBtnSkip")?.addEventListener("click", () => finishOnboarding(true));

  /* ==================== ANDROID BACK BUTTON & LIFECYCLE ==================== */
  window.__onAndroidBack = () => {
    if ($("waActionOverlay") && !$("waActionOverlay").classList.contains("hidden")) { closeWaActionOverlay(); return true; }
    if (!$("popMenu").classList.contains("hidden")) { hidePopMenu(); return true; }
    if (!$("ovOnboarding").classList.contains("hidden")) {
      if (OB.step > 1) { OB.step--; renderOnboardingStep(true); return true; }
      finishOnboarding(true);
      return true;
    }
    if (!$("ovGp200Editor").classList.contains("hidden")) {
      try {
        const fw = $("gp200EditorFrame")?.contentWindow;
        if (fw && typeof fw.__onAndroidBack === "function" && fw.__onAndroidBack()) return true;
      } catch (_) {}
      $("ovGp200Editor").classList.add("hidden");
      return true;
    }
    for (const id of ["shModal", "shChordPicker", "shKey", "shPrefs", "shSync", "ovMsgInfo", "ovMemberProfile", "ovTeamSub", "ovGroupInfo", "ovTeamDetails", "ovSongPreview", "ovSongEditor", "ovAttachments", "ovWebSearch", "ovSongViewer", "ovPads", "ovMvaveRig", "ovRoles", "ovProfileEdit", "ovConnections", "ovNotifs", "ovStudio", "ovTeamChat", "ovEventDetail"]) {
      const el = $(id);
      if (el && !el.classList.contains("hidden")) {
        if (id === "ovSongViewer") {
          if (S.editMode) {
            cancelInPlaceEditMode();
            return true;
          }
          stopViewerTimers();
          S.annotOpen = false;
          $("svAnnotDock").classList.add("hidden");
          $("svBtnAnnot").classList.remove("active");
        }
        if (id === "ovStudio") stopTuner();
        if (id === "ovTeamChat") {
          if (S.msgMultiSelect) {
            S.msgMultiSelect = false;
            S.selectedMsgIds.clear();
            renderTeamChat(true, true);
            return true;
          }
          S.msgMultiSelect = false;
          S.selectedMsgIds.clear();
          stopChatPolling();
          clearReplyDraft();
        }
        if (id === "ovMvaveRig" && MVAVE.bleScanning && HAS_ANDROID && typeof ANDROID.bleStopScan === "function") ANDROID.bleStopScan();
        closeElAnim(el);
        return true;
      }
    }
    if (S.page === "songs" && S.multiSelect) {
      S.multiSelect = false;
      S.selectedIds.clear();
      renderSongsList();
      return true;
    }
    if (S.page !== "home") { switchPage("home"); return true; }
    return false;
  };
  window.__handleBackPress = () => (window.__onAndroidBack() ? "handled" : "exit");

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { stopViewerTimers(); if (S.tunerRunning) stopTuner(); }
  });

  if (CL) {
    CL.onEvent((ev) => {
      renderSettings();
      renderHome();
      if (ev === "sync_ready") refreshSocialAndChats();
    });
  }

  /* ==================== BOOT + 1-SECOND ONSTAGE SPLASH ==================== */
  const _splashStart = Date.now();
  applyPrefs();
  (async () => {
    await loadInitialSongs();
    renderHome();
    renderSongsList();
    renderEvents();
    renderSettings();
    if (CL) {
      await CL.initFirebaseIfConfigured();
      await refreshSocialAndChats();
    }
    const elapsed = Date.now() - _splashStart;
    setTimeout(() => {
      $("osSplash")?.classList.add("done");
      openOnboardingIfFirstTime();
    }, Math.max(0, 950 - elapsed));
    setTimeout(() => checkCloudOta(false), 2400);
  })();
})();
