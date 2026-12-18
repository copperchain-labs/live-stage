/* Live Stage — Dual-Engine Multi-User Cloud & Social Layer
 * Works 100% offline/local from minute 1, and seamlessly switches to real-time
 * Google Sign-In + Firebase Cloud Firestore as soon as a firebaseConfig is pasted!
 */
window.LiveStageCloud = (() => {
  // Pre-configured Live Stage Firebase project (shared across Live Studio & Live Stage!)
  const DEFAULT_FIREBASE_CONFIG = {
    apiKey: "AIzaSyClxUvVyktkhBuCeDxZ2fWxZW80Yv9jSZ8",
    authDomain: "live-stage-e29de.firebaseapp.com",
    projectId: "live-stage-e29de",
    storageBucket: "live-stage-e29de.firebasestorage.app",
    messagingSenderId: "715680114318",
    appId: "1:715680114318:web:99ea9e943a7322f2c34bdf",
    measurementId: "G-QND08Z4Q9J",
  };
  const ADMIN_EMAIL_HINTS = [];
  const DEFAULT_OTA_REPO = "copperchain-labs/live-stage";

  const LS = {
    FB_CFG: "ls_firebase_config_v1",
    PROFILE: "ls_profile_v1",
    MY_SONGS: "ls_my_songs_v1",
    HIDDEN_CAT: "ls_hidden_catalog_v1",
    SETLISTS: "ls_setlists_v1",
    SOCIAL_LOCAL: "ls_social_local_v1",
    SUBMISSIONS: "ls_submissions_local_v1",
    PREFS: "ls_prefs_v1",
    OTA_REPO: "ls_ota_repo_v1",
  };

  let fbApp = null, fbAuth = null, fbDb = null, fbReady = false;
  let currentUser = null; // { uid, displayName, username, email, photoURL, instrument, role, mode: 'firebase'|'local' }
  const listeners = new Set();

  function emit(ev, payload) {
    listeners.forEach((fn) => { try { fn(ev, payload); } catch (_) {} });
  }
  function onEvent(fn) { listeners.add(fn); return () => listeners.delete(fn); }

  const RESERVED_HANDLES = new Set([
    "admin", "administrator", "root", "system", "support", "soporte",
    "livestage", "livestagelabs", "oficial", "official", "moderator", "mod",
  ]);
  function normHandle(s) {
    return String(s || "").toLowerCase().trim().replace(/^@+/, "").replace(/[^a-z0-9._-]/g, "").replace(/^\.+|\.+$/g, "").replace(/\.{2,}/g, ".").slice(0, 24);
  }
  function validateHandle(raw) {
    const clean = normHandle(raw);
    if (clean.length < 3) return { ok: false, clean, error: "El @usuario debe tener al menos 3 caracteres (letras, números, . _ -)." };
    if (RESERVED_HANDLES.has(clean)) return { ok: false, clean, error: `El nombre @${clean} está reservado. Elegí otro.` };
    return { ok: true, clean };
  }
  function sanitizePublicUser(data, uid, myUid) {
    const d = data && typeof data === "object" ? data : {};
    const id = uid || d.uid || "";
    const isSelf = !!id && id === myUid;
    const displayName = d.displayName || d.username || "Músico";
    const username = d.username || normHandle(displayName) || "musico";
    const out = {
      uid: id,
      displayName,
      username,
      usernameLower: String(d.usernameLower || username).toLowerCase(),
      instrument: d.instrument || "Músico",
      photoURL: d.photoURL || "",
      photoData: d.photoData || "",
      avatarId: d.avatarId || "",
      role: d.role || "member",
    };
    // Privacy: NEVER expose another user's email address in search or hydrated profiles
    if (isSelf && d.email) out.email = d.email;
    return out;
  }
  async function isUsernameAvailable(rawHandle, excludeUid = "") {
    const v = validateHandle(rawHandle);
    if (!v.ok) return { available: false, clean: v.clean, error: v.error };
    const target = v.clean.toLowerCase();
    // Always check local directory first (works offline / local mode)
    const socL = loadLocalSocial();
    const takenL = (socL.directory || []).some((u) => u && u.uid !== excludeUid && normHandle(u.username) === target);
    if (takenL) return { available: false, clean: v.clean, error: `El nombre de usuario @${v.clean} ya está en uso. Elegí otro.` };
    if (fbReady && fbDb) {
      try {
        const snap = await fbDb.collection("users").where("usernameLower", "==", target).limit(2).get();
        const taken = snap.docs.some((d) => d.id !== excludeUid);
        if (taken) return { available: false, clean: v.clean, error: `El nombre de usuario @${v.clean} ya está en uso. Elegí otro.` };
        return { available: true, clean: v.clean };
      } catch (_) {
        // If offline or rules disallow pre-auth read, fail open softly on pre-check
        return { available: true, clean: v.clean };
      }
    }
    const soc = loadLocalSocial();
    const takenLocal = (soc.directory || []).some((u) => u && u.uid !== excludeUid && normHandle(u.username) === target);
    if (takenLocal) return { available: false, clean: v.clean, error: `El nombre de usuario @${v.clean} ya está en uso. Elegí otro.` };
    return { available: true, clean: v.clean };
  }
  async function pickUniqueHandle(desired, excludeUid = "") {
    let base = normHandle(desired);
    if (base.length < 3 || RESERVED_HANDLES.has(base)) base = `musico_${String(excludeUid || "").slice(0, 5) || Math.floor(1000 + Math.random() * 9000)}`;
    const first = await isUsernameAvailable(base, excludeUid);
    if (first.available) return first.clean;
    for (let i = 0; i < 6; i++) {
      const suf = String(Math.floor(100 + Math.random() * 900));
      const cand = `${base.slice(0, 20)}_${suf}`;
      const chk = await isUsernameAvailable(cand, excludeUid);
      if (chk.available) return chk.clean;
    }
    return `${base.slice(0, 17)}_${String(excludeUid || Date.now().toString(36)).slice(0, 6)}`;
  }
  function genCode(prefix = "STAGE") {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let s = "";
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return `${prefix}-${s}`;
  }

  /* ---------------- LOCAL / DEMO STORE (INSTANT ZERO-CONFIG MODE) ---------------- */
  function defaultLocalSocial() {
    return {
      directory: [
        { uid: "demo_lucas", username: "lucas_keys", displayName: "Lucas Fernández", instrument: "Teclado / Piano", role: "member" },
        { uid: "demo_sofia", username: "sofia_voz", displayName: "Sofía Morales", instrument: "Voz / Líder", role: "member" },
        { uid: "demo_mateo", username: "mateo_bajo", displayName: "Mateo Ruiz", instrument: "Bajo", role: "member" },
        { uid: "demo_cami", username: "cami_bateria", displayName: "Camila Gómez", instrument: "Batería", role: "member" },
        { uid: "demo_tomas", username: "tomas_elec", displayName: "Tomás Herrera", instrument: "Guitarra Eléctrica", role: "member" },
      ],
      friendRequests: [
        {
          id: "fr_demo_1", fromUid: "demo_sofia", fromUsername: "sofia_voz", fromName: "Sofía Morales",
          toUid: "local_me", toUsername: "musico", status: "accepted", createdAt: Date.now() - 86400000,
        },
        {
          id: "fr_demo_2", fromUid: "demo_lucas", fromUsername: "lucas_keys", fromName: "Lucas Fernández",
          toUid: "local_me", toUsername: "musico", status: "pending", createdAt: Date.now() - 3600000,
        },
      ],
      directShares: [
        {
          id: "ds_demo_1", fromUid: "demo_sofia", fromUsername: "sofia_voz", fromName: "Sofía Morales",
          toUid: "local_me", note: "Para el domingo en el momento de altar, la hacemos en Sol!",
          song: {
            id: "sh_demo_1", title: "Sublime Gracia (Versión Banda)", artist: "Himno · Arreglo Domingo",
            key: "G", capo: 0, bpm: 72, setlist: "Recibidas",
            body: "[Intro]\n|G       |C2      |Em7     |D       |\n\n[Verso 1]\n   G              C2     G\nSublime gracia del Señor\n                    D\nQue a un infeliz salvó\n   G            C2     G\nFui ciego mas hoy veo ya\n   Em7      D      G\nPerdido y Él me halló",
          },
          createdAt: Date.now() - 7200000,
        },
      ],
      groups: [
        {
          id: "grp_domingo", name: "Alabanza Domingo", description: "Repertorio semanal y notas del equipo de adoración",
          inviteCode: "STAGE-2026", ownerUid: "local_me",
          members: ["local_me", "demo_sofia", "demo_mateo"],
          memberInfo: {
            local_me: { username: "musico", displayName: "Vos", instrument: "Guitarra" },
            demo_sofia: { username: "sofia_voz", displayName: "Sofía Morales", instrument: "Voz / Líder" },
            demo_mateo: { username: "mateo_bajo", displayName: "Mateo Ruiz", instrument: "Bajo" },
          },
          songs: [
            {
              id: "gs_1", title: "No Hay Lugar Más Alto", artist: "Miel San Marcos", key: "A", bpm: 68, addedBy: "sofia_voz",
              body: "[Intro]\n|D2      |A       |E       |F#m7    |\n\n[Verso 1]\n|A       |E/G#    |F#m7    |D2      |\n\n[Coro]\n|A       |E       |F#m7    |D2      |\n\n[Puente]\n|D2      |E       |F#m7    |A/C#    |",
              note: "Intro solo piano + swells suaves de guitarra",
            },
            {
              id: "gs_2", title: "Way Maker (Aquí Estás)", artist: "Sinach / Leeland", key: "E", bpm: 68, addedBy: "musico",
              body: "[Intro]\n|A2      |E       |B       |C#m7    |\n\n[Verso / Coro / Puente]\n|A2      |E       |B       |C#m7    |",
              note: "Delay dotted 8th en el coro 2, subimos intensidad en el puente",
            },
          ],
          notes: [
            { id: "n_1", author: "sofia_voz", authorName: "Sofía Morales", text: "Ensayo sábado 18:30 hs. Probamos 'No Hay Lugar Más Alto' en A y bajamos a E para Way Maker.", pinned: true, createdAt: Date.now() - 18000000 },
            { id: "n_2", author: "mateo_bajo", authorName: "Mateo Ruiz", text: "Llevo el bajo de 5 cuerdas para el puente final.", pinned: false, createdAt: Date.now() - 5400000 },
          ],
        },
      ],
      groupInvites: [
        {
          id: "gi_demo_1", groupId: "grp_jovenes", groupName: "Noche de Jóvenes", inviteCode: "JOVEN-7741",
          fromUid: "demo_tomas", fromUsername: "tomas_elec", fromName: "Tomás Herrera",
          toUid: "local_me", status: "pending", createdAt: Date.now() - 1800000,
        },
      ],
    };
  }

  function loadLocalSocial() {
    try {
      const raw = JSON.parse(localStorage.getItem(LS.SOCIAL_LOCAL) || "null");
      if (raw && typeof raw === "object" && Array.isArray(raw.groups)) return raw;
    } catch (_) {}
    const d = defaultLocalSocial();
    localStorage.setItem(LS.SOCIAL_LOCAL, JSON.stringify(d));
    return d;
  }
  function saveLocalSocial(s) {
    try { localStorage.setItem(LS.SOCIAL_LOCAL, JSON.stringify(s)); } catch (_) {}
  }

  function loadProfileLocal() {
    try {
      const p = JSON.parse(localStorage.getItem(LS.PROFILE) || "null");
      if (p && p.uid) return p;
    } catch (_) {}
    const def = {
      uid: "local_me", displayName: "Músico", username: "musico",
      email: "", photoURL: "", instrument: "Guitarra", role: "member", mode: "local",
    };
    localStorage.setItem(LS.PROFILE, JSON.stringify(def));
    return def;
  }

  /* ---------------- FIREBASE DYNAMIC LOADER (COMPAT SDK) ---------------- */
  function getFirebaseConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS.FB_CFG) || "null");
      if (saved && saved.apiKey && saved.projectId) return saved;
    } catch (_) {}
    return DEFAULT_FIREBASE_CONFIG;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error("No se pudo cargar SDK de Firebase (revisá tu conexión)"));
      document.head.appendChild(s);
    });
  }

  async function initFirebaseIfConfigured() {
    const cfg = getFirebaseConfig();
    if (!cfg || !cfg.apiKey || !cfg.projectId) {
      fbReady = false;
      currentUser = loadProfileLocal();
      emit("auth", currentUser);
      return false;
    }
    try {
      await loadScript("https://www.gstatic.com/firebasejs/10.12.5/firebase-app-compat.js");
      await loadScript("https://www.gstatic.com/firebasejs/10.12.5/firebase-auth-compat.js");
      await loadScript("https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore-compat.js");
      if (!window.firebase.apps.length) fbApp = window.firebase.initializeApp(cfg);
      else fbApp = window.firebase.app();
      fbAuth = window.firebase.auth();
      fbDb = window.firebase.firestore();
      try { await fbDb.enablePersistence({ synchronizeTabs: true }); } catch (_) {}
      fbReady = true;

      fbAuth.onAuthStateChanged(async (u) => {
        if (u) {
          const ref = fbDb.collection("users").doc(u.uid);
          const snap = await ref.get();
          let prof;
          const emailLower = String(u.email || "").toLowerCase();
          const isAutoAdmin = ADMIN_EMAIL_HINTS.some((h) => emailLower.includes(h));
          const googlePhoto = u.photoURL || (u.providerData || []).find((p) => p?.photoURL)?.photoURL || "";
          if (snap.exists) {
            prof = { ...snap.data(), uid: u.uid, mode: "firebase" };
            const patch = {};
            if (isAutoAdmin && prof.role !== "admin") { prof.role = "admin"; patch.role = "admin"; }
            if (googlePhoto && prof.photoURL !== googlePhoto) { prof.photoURL = googlePhoto; patch.photoURL = googlePhoto; }
            if (!prof.usernameLower && prof.username) { prof.usernameLower = String(prof.username).toLowerCase(); patch.usernameLower = prof.usernameLower; }
            if (!prof.email && u.email) { prof.email = u.email; patch.email = u.email; }
            if (u.email && prof.emailLower !== emailLower) { prof.emailLower = emailLower; patch.emailLower = emailLower; }
            if (Object.keys(patch).length) ref.set(patch, { merge: true }).catch(() => {});
          } else {
            const rawSeed = (u.email || u.displayName || "musico").split("@")[0];
            const baseUser = await pickUniqueHandle(rawSeed, u.uid);
            prof = {
              uid: u.uid,
              displayName: u.displayName || baseUser,
              username: baseUser,
              usernameLower: baseUser.toLowerCase(),
              email: u.email || "",
              emailLower,
              photoURL: googlePhoto,
              instrument: "Guitarra",
              role: isAutoAdmin ? "admin" : "member",
              createdAt: Date.now(),
              mode: "firebase",
            };
            await ref.set(prof, { merge: true });
          }
          currentUser = prof;
          localStorage.setItem(LS.PROFILE, JSON.stringify(prof));
          emit("auth", currentUser);
          emit("sync_ready", currentUser);
        } else {
          currentUser = loadProfileLocal();
          currentUser.mode = "firebase_signed_out";
          emit("auth", currentUser);
        }
      });
      return true;
    } catch (e) {
      console.warn("Firebase init fallback to local:", e);
      fbReady = false;
      currentUser = loadProfileLocal();
      emit("auth", currentUser);
      return false;
    }
  }

  async function saveFirebaseConfig(cfgObj) {
    if (!cfgObj || !cfgObj.apiKey || !cfgObj.projectId) {
      throw new Error("El JSON de Firebase necesita al menos apiKey, authDomain y projectId.");
    }
    localStorage.setItem(LS.FB_CFG, JSON.stringify(cfgObj));
    return await initFirebaseIfConfigured();
  }

  function clearFirebaseConfig() {
    localStorage.removeItem(LS.FB_CFG);
    fbReady = false;
    currentUser = loadProfileLocal();
    emit("auth", currentUser);
  }

  function friendlyAuthError(e) {
    const code = String(e?.code || "");
    if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) {
      return new Error("Correo o contraseña incorrectos (si todavía no te registraste, tocá 'Crear cuenta').");
    }
    if (code.includes("email-already-in-use")) return new Error("Ese correo ya tiene cuenta. Tocá 'Entrar'.");
    if (code.includes("weak-password")) return new Error("La contraseña debe tener al menos 6 caracteres.");
    if (code.includes("invalid-email")) return new Error("El formato del correo no es válido.");
    if (code.includes("operation-not-allowed")) return new Error("Activá 'Correo electrónico/contraseña' en Firebase Console → Authentication → Sign-in method.");
    if (code.includes("network-request-failed")) return new Error("Sin conexión a internet para conectar con Firebase.");
    return new Error(e?.message || "No se pudo iniciar sesión");
  }

  async function signInWithEmail(email, password) {
    if (!fbReady || !fbAuth) await initFirebaseIfConfigured();
    if (!fbReady || !fbAuth) throw new Error("No se pudo conectar con Firebase (revisá tu conexión).");
    const em = String(email || "").trim();
    const pw = String(password || "");
    if (!em || !pw) throw new Error("Ingresá tu correo y contraseña.");
    try {
      await fbAuth.signInWithEmailAndPassword(em, pw);
    } catch (e) {
      throw friendlyAuthError(e);
    }
  }

  async function signUpWithEmail(email, password, displayName = "", username = "", instrument = "Guitarra") {
    if (!fbReady || !fbAuth) await initFirebaseIfConfigured();
    if (!fbReady || !fbAuth) throw new Error("No se pudo conectar con Firebase (revisá tu conexión).");
    const em = String(email || "").trim();
    const pw = String(password || "");
    if (!em || pw.length < 6) throw new Error("Ingresá un correo válido y una contraseña de al menos 6 caracteres.");
    const desiredHandle = normHandle(username || em.split("@")[0]);
    const hCheck = await isUsernameAvailable(desiredHandle, "");
    if (!hCheck.available) throw new Error(hCheck.error || "Ese nombre de usuario no está disponible.");
    try {
      const cred = await fbAuth.createUserWithEmailAndPassword(em, pw);
      const u = cred.user;
      const cleanName = String(displayName || em.split("@")[0]).trim() || "Músico";
      const cleanUser = hCheck.clean || `user_${u.uid.slice(0, 6)}`;
      const isAutoAdmin = ADMIN_EMAIL_HINTS.some((h) => em.toLowerCase().includes(h));
      try { await u.updateProfile({ displayName: cleanName }); } catch (_) {}
      const prof = {
        uid: u.uid,
        displayName: cleanName,
        username: cleanUser,
        usernameLower: cleanUser.toLowerCase(),
        email: em,
        emailLower: em.toLowerCase(),
        photoURL: "",
        instrument: instrument || "Guitarra",
        role: isAutoAdmin ? "admin" : "member",
        createdAt: Date.now(),
        mode: "firebase",
      };
      await fbDb.collection("users").doc(u.uid).set(prof, { merge: true });
      currentUser = prof;
      localStorage.setItem(LS.PROFILE, JSON.stringify(prof));
      emit("auth", currentUser);
      emit("sync_ready", currentUser);
      return prof;
    } catch (e) {
      throw friendlyAuthError(e);
    }
  }

  async function sendPasswordReset(email) {
    if (!fbReady || !fbAuth) await initFirebaseIfConfigured();
    if (!fbReady || !fbAuth) throw new Error("Sin conexión a Firebase.");
    const em = String(email || "").trim();
    if (!em) throw new Error("Escribí tu correo arriba primero.");
    try {
      await fbAuth.sendPasswordResetEmail(em);
    } catch (e) {
      throw friendlyAuthError(e);
    }
  }

  async function signInWithGoogleCredential(idToken, accessToken) {
    if (!fbReady || !fbAuth) await initFirebaseIfConfigured();
    if (!fbReady || !fbAuth) throw new Error("No se pudo conectar con Firebase (revisá tu conexión).");
    if (!idToken && !accessToken) throw new Error("No se recibieron credenciales de Google.");
    try {
      const cred = window.firebase.auth.GoogleAuthProvider.credential(idToken || null, accessToken || null);
      const res = await fbAuth.signInWithCredential(cred);
      return res?.user || null;
    } catch (e) {
      throw friendlyAuthError(e);
    }
  }

  async function signInWithGoogle() {
    if (!fbReady || !fbAuth) await initFirebaseIfConfigured();
    if (!fbReady || !fbAuth) {
      throw new Error("No se pudo conectar con Firebase (revisá tu conexión).");
    }
    if (window.GP200Android && typeof window.GP200Android.startGoogleSignIn === "function") {
      window.GP200Android.startGoogleSignIn();
      return { pendingNative: true };
    }
    if (location.protocol === "file:") {
      throw new Error("Actualizá al último APK para usar el botón de Google, o iniciá con Correo y Contraseña.");
    }
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      await fbAuth.signInWithPopup(provider);
    } catch (e) {
      if (String(e.code || "").includes("popup")) {
        await fbAuth.signInWithRedirect(provider);
      } else {
        throw friendlyAuthError(e);
      }
    }
  }

  async function backupAllSongsToCloud(songs, setlists) {
    if (!fbReady || !fbDb || currentUser?.mode !== "firebase") {
      throw new Error("Iniciá sesión en tu cuenta primero para guardar respaldo en la nube.");
    }
    // Keep personal / custom / edited songs + setlists cleanly within Firestore 1MB doc limit
    const cleanSongs = (Array.isArray(songs) ? songs : []).map((s) => ({
      id: s.id, title: s.title || "", artist: s.artist || "", key: s.key || "",
      capo: Number(s.capo) || 0, bpm: Number(s.bpm) || 80, setlist: s.setlist || "",
      notes: s.notes || "", fav: !!s.fav, tuning: s.tuning || "std",
      strumPattern: s.strumPattern || "", body: s.body || "", updatedAt: s.updatedAt || Date.now(),
    }));
    const cleanSets = (Array.isArray(setlists) ? setlists : []).filter((sl) => sl && typeof sl === "object" && sl.name);
    // Split into chunks of 80 songs so even 1,000+ songs fit comfortably in Firestore!
    const chunkSize = 80;
    const totalChunks = Math.max(1, Math.ceil(cleanSongs.length / chunkSize));
    const baseRef = fbDb.collection("users").doc(currentUser.uid).collection("backups");
    await baseRef.doc("meta").set({
      songCount: cleanSongs.length,
      setlistCount: cleanSets.length,
      totalChunks,
      setlists: cleanSets,
      updatedAt: Date.now(),
    });
    for (let i = 0; i < totalChunks; i++) {
      await baseRef.doc(`songs_${i}`).set({ items: cleanSongs.slice(i * chunkSize, (i + 1) * chunkSize) });
    }
    return { songCount: cleanSongs.length, setlistCount: cleanSets.length };
  }

  async function restoreAllSongsFromCloud() {
    if (!fbReady || !fbDb || currentUser?.mode !== "firebase") {
      throw new Error("Iniciá sesión en tu cuenta primero para restaurar tu respaldo.");
    }
    const baseRef = fbDb.collection("users").doc(currentUser.uid).collection("backups");
    const metaSnap = await baseRef.doc("meta").get();
    if (!metaSnap.exists) throw new Error("Todavía no guardaste un respaldo en esta cuenta.");
    const meta = metaSnap.data() || {};
    const totalChunks = Number(meta.totalChunks || 1);
    const songs = [];
    for (let i = 0; i < totalChunks; i++) {
      const chSnap = await baseRef.doc(`songs_${i}`).get();
      if (chSnap.exists && Array.isArray(chSnap.data()?.items)) {
        songs.push(...chSnap.data().items);
      }
    }
    return { songs, setlists: Array.isArray(meta.setlists) ? meta.setlists : [], updatedAt: meta.updatedAt || 0 };
  }

  async function signOutGoogle() {
    if (fbReady && fbAuth) await fbAuth.signOut();
    // Privacy: wipe cached session profile & user cache on logout so no email/UID leaks
    _userProfileCache.clear();
    try { localStorage.removeItem(LS.PROFILE); } catch (_) {}
    currentUser = loadProfileLocal();
    emit("auth", currentUser);
  }

  async function updateMyProfile({ displayName, username, instrument, photoData, avatarId }) {
    const myUid = currentUser?.uid || "local_me";
    const hCheck = await isUsernameAvailable(username || currentUser?.username || "musico", myUid);
    if (!hCheck.available) throw new Error(hCheck.error || "El @usuario no está disponible.");
    const cleanU = hCheck.clean;
    const patch = {
      displayName: String(displayName || currentUser?.displayName || "Músico").trim().slice(0, 40),
      username: cleanU,
      usernameLower: cleanU.toLowerCase(),
      instrument: String(instrument || "Guitarra").trim().slice(0, 32),
    };
    if (photoData !== undefined) patch.photoData = String(photoData || "");
    if (avatarId !== undefined) patch.avatarId = String(avatarId || "");
    currentUser = { ...(currentUser || loadProfileLocal()), ...patch };
    localStorage.setItem(LS.PROFILE, JSON.stringify(currentUser));
    _userProfileCache.delete(myUid);

    if (fbReady && fbDb && currentUser.mode === "firebase") {
      await fbDb.collection("users").doc(currentUser.uid).set(patch, { merge: true });
      // Keep memberInfo synchronized across groups where this user belongs
      try {
        const gSnap = await fbDb.collection("groups").where("members", "array-contains", currentUser.uid).get();
        await Promise.all(gSnap.docs.map((d) => d.ref.update({
          [`memberInfo.${currentUser.uid}.displayName`]: patch.displayName,
          [`memberInfo.${currentUser.uid}.username`]: patch.username,
          [`memberInfo.${currentUser.uid}.instrument`]: patch.instrument,
        }).catch(() => {})));
      } catch (_) {}
    } else {
      const soc = loadLocalSocial();
      (soc.groups || []).forEach((g) => {
        if (g?.memberInfo?.[myUid]) {
          g.memberInfo[myUid] = { ...g.memberInfo[myUid], displayName: patch.displayName, username: patch.username, instrument: patch.instrument };
        }
      });
      saveLocalSocial(soc);
    }
    emit("auth", currentUser);
    return currentUser;
  }

  /* ---------------- PERSONAL REPERTOIRE + PROTECTED MASTER CATALOG ---------------- */
  function loadLocalMySongs() {
    try { return JSON.parse(localStorage.getItem(LS.MY_SONGS) || "[]"); } catch (_) { return []; }
  }
  function saveLocalMySongs(arr) {
    try { localStorage.setItem(LS.MY_SONGS, JSON.stringify(arr)); } catch (_) {}
  }
  function loadHiddenCatalogIds() {
    try { return new Set(JSON.parse(localStorage.getItem(LS.HIDDEN_CAT) || "[]")); } catch (_) { return new Set(); }
  }
  function saveHiddenCatalogIds(set) {
    try { localStorage.setItem(LS.HIDDEN_CAT, JSON.stringify([...set])); } catch (_) {}
  }

  async function fetchCloudPersonalState() {
    const localSongs = loadLocalMySongs();
    const hidden = loadHiddenCatalogIds();
    let cloudCatalogExtra = [];
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        const [uSongsSnap, metaSnap, catSnap] = await Promise.all([
          fbDb.collection("users").doc(currentUser.uid).collection("songs").get(),
          fbDb.collection("users").doc(currentUser.uid).collection("meta").doc("prefs").get(),
          fbDb.collection("catalog_songs").get(),
        ]);
        const byId = new Map(localSongs.map((s) => [s.id, s]));
        uSongsSnap.forEach((doc) => {
          const s = { ...doc.data(), id: doc.id, source: "personal" };
          const cur = byId.get(s.id);
          if (!cur || (s.updatedAt || 0) >= (cur.updatedAt || 0)) byId.set(s.id, s);
        });
        const mergedPersonal = [...byId.values()];
        saveLocalMySongs(mergedPersonal);
        if (metaSnap.exists) {
          const md = metaSnap.data() || {};
          if (Array.isArray(md.hiddenCatalogIds)) {
            md.hiddenCatalogIds.forEach((id) => hidden.add(id));
            saveHiddenCatalogIds(hidden);
          }
        }
        catSnap.forEach((doc) => cloudCatalogExtra.push({ ...doc.data(), id: doc.id, source: "catalog" }));
        return { personalSongs: mergedPersonal, hiddenIds: hidden, cloudCatalogExtra };
      } catch (e) {
        console.warn("Cloud personal fetch fallback:", e);
      }
    }
    return { personalSongs: localSongs, hiddenIds: hidden, cloudCatalogExtra };
  }

  async function savePersonalSong(song) {
    const clean = { ...song, source: "personal", updatedAt: Date.now() };
    const arr = loadLocalMySongs();
    const idx = arr.findIndex((s) => s.id === clean.id);
    if (idx >= 0) arr[idx] = clean;
    else arr.unshift(clean);
    saveLocalMySongs(arr);
    // If user customized a catalog song, keep it visible
    const hidden = loadHiddenCatalogIds();
    if (hidden.has(clean.id)) { hidden.delete(clean.id); saveHiddenCatalogIds(hidden); }
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("users").doc(currentUser.uid).collection("songs").doc(clean.id).set(clean, { merge: true });
    }
    return clean;
  }

  async function deleteSongForMe(songId, isCatalogSong) {
    // NEVER deletes from Master Catalog! Removes personal copy OR hides catalog song only for this user.
    const arr = loadLocalMySongs().filter((s) => s.id !== songId);
    saveLocalMySongs(arr);
    const hidden = loadHiddenCatalogIds();
    if (isCatalogSong) {
      hidden.add(songId);
      saveHiddenCatalogIds(hidden);
    }
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("users").doc(currentUser.uid).collection("songs").doc(songId).delete().catch(() => {});
      if (isCatalogSong) {
        await fbDb.collection("users").doc(currentUser.uid).collection("meta").doc("prefs")
          .set({ hiddenCatalogIds: [...hidden] }, { merge: true });
      }
    }
  }

  async function restoreHiddenCatalogSongs() {
    saveHiddenCatalogIds(new Set());
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("users").doc(currentUser.uid).collection("meta").doc("prefs")
        .set({ hiddenCatalogIds: [] }, { merge: true });
    }
  }

  /* ---------------- MASTER CATALOG PROPOSALS & ADMIN MODERATION ---------------- */
  async function proposeSongToMasterCatalog(song, note = "") {
    const item = {
      id: "sub_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      fromUid: currentUser?.uid || "local_me",
      fromUsername: currentUser?.username || "usuario",
      fromName: currentUser?.displayName || "Músico",
      note: String(note || "").trim().slice(0, 180),
      status: "pending",
      song: {
        id: "cat_" + Date.now(),
        title: song.title, artist: song.artist || "", key: song.key || "G",
        capo: Number(song.capo) || 0, bpm: Number(song.bpm) || 80,
        setlist: song.setlist || "Alabanza & Adoración",
        strumPattern: song.strumPattern || "", notes: song.notes || "",
        body: song.body || "", verified: true,
      },
      createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("catalog_submissions").doc(item.id).set(item);
      return item;
    }
    const list = JSON.parse(localStorage.getItem(LS.SUBMISSIONS) || "[]");
    list.unshift(item);
    localStorage.setItem(LS.SUBMISSIONS, JSON.stringify(list));
    return item;
  }

  async function listCatalogSubmissions() {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const snap = await fbDb.collection("catalog_submissions").where("status", "==", "pending").get();
      return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    return (JSON.parse(localStorage.getItem(LS.SUBMISSIONS) || "[]")).filter((x) => x.status === "pending");
  }

  async function reviewCatalogSubmission(subId, approve) {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const ref = fbDb.collection("catalog_submissions").doc(subId);
      const snap = await ref.get();
      if (!snap.exists) return;
      const data = snap.data();
      if (approve && data.song) {
        const s = { ...data.song, approvedBy: currentUser.username, updatedAt: Date.now() };
        await fbDb.collection("catalog_songs").doc(s.id).set(s);
      }
      await ref.update({ status: approve ? "approved" : "rejected", reviewedAt: Date.now() });
      return data.song;
    }
    const list = JSON.parse(localStorage.getItem(LS.SUBMISSIONS) || "[]");
    const sub = list.find((x) => x.id === subId);
    if (!sub) return null;
    sub.status = approve ? "approved" : "rejected";
    localStorage.setItem(LS.SUBMISSIONS, JSON.stringify(list));
    if (approve && sub.song) {
      await savePersonalSong({ ...sub.song, notes: `${sub.song.notes || ""} · Aprobada al catálogo principal`.trim() });
    }
    return sub.song;
  }

  function normSearch(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  /* ---------------- USER DIRECTORY (EXACT @USERNAME PRIVACY SEARCH), FRIEND REQUESTS & DIRECT SHARES ---------------- */
  async function searchUsers(query, opts = {}) {
    const rawTrim = String(query || "").trim();
    const myUid = currentUser?.uid || "local_me";
    if (!rawTrim) return [];

    const allowExactEmail = !!opts.allowExactEmail;
    const isExactEmailQuery = allowExactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawTrim);
    const emailLowerQ = isExactEmailQuery ? rawTrim.toLowerCase() : "";
    const handleQ = isExactEmailQuery ? "" : normHandle(rawTrim);

    // Privacy gate: require exact @username (>=3 chars) or exact email (only when allowed)
    if (!isExactEmailQuery && handleQ.length < 3) return [];

    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        let snap;
        if (isExactEmailQuery) {
          snap = await fbDb.collection("users").where("emailLower", "==", emailLowerQ).limit(2).get();
          if (snap.empty) {
            snap = await fbDb.collection("users").where("email", "==", rawTrim).limit(2).get();
          }
        } else {
          snap = await fbDb.collection("users").where("usernameLower", "==", handleQ).limit(2).get();
          if (snap.empty) {
            // Backwards compatibility for legacy docs created before usernameLower existed
            snap = await fbDb.collection("users").where("username", "==", handleQ).limit(2).get();
          }
        }
        return snap.docs
          .filter((d) => d.id !== myUid)
          .map((d) => sanitizePublicUser(d.data() || {}, d.id, myUid));
      } catch (e) {
        throw new Error("No se pudo buscar en la nube: " + (e.message || "revisá tu conexión"));
      }
    }

    const soc = loadLocalSocial();
    return (soc.directory || [])
      .filter((u) => {
        if (!u || !u.uid || u.uid === myUid) return false;
        if (isExactEmailQuery) return String(u.email || "").toLowerCase() === emailLowerQ;
        return normHandle(u.username || u.usernameLower || "") === handleQ;
      })
      .map((u) => sanitizePublicUser(u, u.uid, myUid));
  }

  const _userProfileCache = new Map();
  async function hydrateUserProfiles(uids) {
    const myUid = currentUser?.uid || "local_me";
    const clean = Array.from(new Set((uids || []).filter((u) => u && u !== "local_me")));
    const result = new Map();
    if (!clean.length) return result;
    const now = Date.now();
    const missing = [];
    for (const uid of clean) {
      const hit = _userProfileCache.get(uid);
      if (hit && now - hit.ts < 120000) result.set(uid, hit.data);
      else missing.push(uid);
    }
    if (missing.length) {
      if (fbReady && fbDb && currentUser?.mode === "firebase") {
        await Promise.all(missing.map(async (uid) => {
          try {
            const snap = await fbDb.collection("users").doc(uid).get();
            if (snap.exists) {
              const d = sanitizePublicUser(snap.data() || {}, uid, myUid);
              _userProfileCache.set(uid, { ts: now, data: d });
              result.set(uid, d);
            }
          } catch (_) {}
        }));
      } else {
        const dir = loadLocalSocial().directory || [];
        for (const uid of missing) {
          const d = dir.find((x) => x.uid === uid);
          if (d) {
            const pub = sanitizePublicUser(d, uid, myUid);
            _userProfileCache.set(uid, { ts: now, data: pub });
            result.set(uid, pub);
          }
        }
      }
    }
    return result;
  }

  async function listFriendRequestsAndFriends() {
    const myUid = currentUser?.uid || "local_me";
    let all = [];
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const [s1, s2] = await Promise.all([
        fbDb.collection("friend_requests").where("fromUid", "==", myUid).get(),
        fbDb.collection("friend_requests").where("toUid", "==", myUid).get(),
      ]);
      all = [...s1.docs, ...s2.docs].map((d) => ({ ...d.data(), id: d.id }));
    } else {
      all = loadLocalSocial().friendRequests;
    }
    const uidsToHydrate = all.map((r) => (r.fromUid !== myUid ? r.fromUid : r.toUid)).filter(Boolean);
    const profiles = await hydrateUserProfiles(uidsToHydrate);

    const incoming = all.filter((r) => r.toUid === myUid && r.status === "pending").map((r) => {
      const p = profiles.get(r.fromUid);
      return {
        ...r,
        fromName: p?.displayName || r.fromName,
        fromUsername: p?.username || r.fromUsername,
        fromPhoto: p?.photoURL || p?.photoData || r.fromPhoto || "",
      };
    });
    const outgoing = all.filter((r) => r.fromUid === myUid && r.status === "pending").map((r) => {
      const p = profiles.get(r.toUid);
      return {
        ...r,
        toName: p?.displayName || r.toName,
        toUsername: p?.username || r.toUsername,
        toPhoto: p?.photoURL || p?.photoData || r.toPhoto || "",
      };
    });
    const friends = all.filter((r) => r.status === "accepted").map((r) => {
      const otherIsFrom = r.fromUid !== myUid;
      const uid = otherIsFrom ? r.fromUid : r.toUid;
      const p = profiles.get(uid);
      return {
        reqId: r.id,
        uid,
        username: p?.username || (otherIsFrom ? r.fromUsername : r.toUsername),
        displayName: p?.displayName || (otherIsFrom ? r.fromName : (r.toName || r.toUsername)),
        instrument: p?.instrument || "",
        photoURL: p?.photoURL || p?.photoData || (otherIsFrom ? (r.fromPhoto || "") : (r.toPhoto || "")),
      };
    });
    return { incoming, outgoing, friends };
  }


  async function deleteGroupMessage(groupId, msgId) {
    if (!groupId || !msgId) return;
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        await fbDb.collection("groups").doc(groupId).collection("notes").doc(msgId).delete();
      } catch (_) {}
      try {
        const ref = fbDb.collection("groups").doc(groupId);
        const snap = await ref.get();
        if (snap.exists && Array.isArray(snap.data()?.notes)) {
          const notes = (snap.data().notes || []).filter((n) => n.id !== msgId);
          await ref.update({ notes });
        }
      } catch (_) {}
      return;
    }
    const soc = loadLocalSocial();
    const g = (soc.groups || []).find((x) => x.id === groupId);
    if (g) {
      g.notes = (g.notes || []).filter((n) => n.id !== msgId);
      saveLocalSocial(soc);
    }
  }

  async function deleteDirectMessage(friendUid, msgId) {
    if (!friendUid || !msgId) return;
    const myUid = currentUser?.uid || "local_me";
    const cid = getDmChatId(myUid, friendUid);
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        await fbDb.collection("direct_chats").doc(cid).collection("messages").doc(msgId).delete();
      } catch (_) {}
      return;
    }
    const key = "ls_dm_" + cid;
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]").filter((m) => m.id !== msgId);
      localStorage.setItem(key, JSON.stringify(list));
    } catch (_) {}
  }

  async function editGroupMessage(groupId, msgId, newText) {
    const clean = String(newText || "").trim();
    if (!groupId || !msgId || !clean) return;
    const editedAt = Date.now();
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        await fbDb.collection("groups").doc(groupId).collection("notes").doc(msgId).set({ text: clean, edited: true, editedAt }, { merge: true });
      } catch (_) {}
      try {
        const ref = fbDb.collection("groups").doc(groupId);
        const snap = await ref.get();
        if (snap.exists && Array.isArray(snap.data()?.notes)) {
          const notes = (snap.data().notes || []).map((n) => n.id === msgId ? { ...n, text: clean, edited: true, editedAt } : n);
          await ref.update({ notes });
        }
      } catch (_) {}
      return;
    }
    const soc = loadLocalSocial();
    const g = (soc.groups || []).find((x) => x.id === groupId);
    if (g) {
      g.notes = (g.notes || []).map((n) => n.id === msgId ? { ...n, text: clean, edited: true, editedAt } : n);
      saveLocalSocial(soc);
    }
  }

  async function editDirectMessage(friendUid, msgId, newText) {
    const clean = String(newText || "").trim();
    if (!friendUid || !msgId || !clean) return;
    const editedAt = Date.now();
    const myUid = currentUser?.uid || "local_me";
    const cid = getDmChatId(myUid, friendUid);
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        await fbDb.collection("direct_chats").doc(cid).collection("messages").doc(msgId).set({ text: clean, edited: true, editedAt }, { merge: true });
      } catch (_) {}
      return;
    }
    const key = "ls_dm_" + cid;
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]").map((m) => m.id === msgId ? { ...m, text: clean, edited: true, editedAt } : m);
      localStorage.setItem(key, JSON.stringify(list));
    } catch (_) {}
  }

  async function pinGroupMessage(groupId, pinnedMsgOrNull) {
    if (!groupId) return;
    const val = pinnedMsgOrNull || null;
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      try {
        await fbDb.collection("groups").doc(groupId).set({ pinnedNote: val }, { merge: true });
      } catch (_) {}
      return;
    }
    const soc = loadLocalSocial();
    const g = (soc.groups || []).find((x) => x.id === groupId);
    if (g) {
      g.pinnedNote = val;
      saveLocalSocial(soc);
    }
  }

  async function sendFriendRequest(targetUser) {
    const myUid = currentUser?.uid || "local_me";
    const req = {
      id: "fr_" + [myUid, targetUser.uid].sort().join("_"),
      fromUid: myUid, fromUsername: currentUser?.username || "musico", fromName: currentUser?.displayName || "Músico",
      fromPhoto: currentUser?.photoURL || currentUser?.photoData || "",
      toUid: targetUser.uid, toUsername: targetUser.username, toName: targetUser.displayName || targetUser.username,
      toPhoto: targetUser.photoURL || targetUser.photoData || "",
      status: "pending", createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("friend_requests").doc(req.id).set(req, { merge: true });
      return req;
    }
    const soc = loadLocalSocial();
    if (!soc.friendRequests.some((r) => r.id === req.id)) {
      soc.friendRequests.unshift(req);
      saveLocalSocial(soc);
    }
    return req;
  }

  async function respondFriendRequest(reqId, accept) {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      if (accept) {
        const myPhoto = currentUser?.photoURL || currentUser?.photoData || "";
        await fbDb.collection("friend_requests").doc(reqId).update({
          status: "accepted",
          acceptedAt: Date.now(),
          ...(myPhoto ? { toPhoto: myPhoto } : {}),
        });
      }
      else await fbDb.collection("friend_requests").doc(reqId).delete();
      return;
    }
    const soc = loadLocalSocial();
    const r = soc.friendRequests.find((x) => x.id === reqId);
    if (r) {
      if (accept) r.status = "accepted";
      else soc.friendRequests = soc.friendRequests.filter((x) => x.id !== reqId);
      saveLocalSocial(soc);
    }
  }

  async function shareSongWithFriend(friend, song, note = "") {
    const share = {
      id: "ds_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      fromUid: currentUser?.uid || "local_me",
      fromUsername: currentUser?.username || "musico",
      fromName: currentUser?.displayName || "Músico",
      toUid: friend.uid,
      note: String(note || "").trim().slice(0, 180),
      song: {
        id: "sh_" + Date.now(),
        title: song.title, artist: song.artist || "", key: song.key || "G",
        capo: Number(song.capo) || 0, bpm: Number(song.bpm) || 80,
        setlist: "Recibidas", strumPattern: song.strumPattern || "",
        notes: song.notes || "", body: song.body || "",
      },
      createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("direct_shares").doc(share.id).set(share);
      return share;
    }
    const soc = loadLocalSocial();
    soc.directShares.unshift({ ...share, toUid: "local_me", note: `(Enviada a @${friend.username}) ${share.note}`.trim() });
    saveLocalSocial(soc);
    return share;
  }

  async function listDirectShares() {
    const myUid = currentUser?.uid || "local_me";
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const snap = await fbDb.collection("direct_shares").where("toUid", "==", myUid).get();
      return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    return loadLocalSocial().directShares;
  }

  async function dismissDirectShare(shareId) {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("direct_shares").doc(shareId).delete();
      return;
    }
    const soc = loadLocalSocial();
    soc.directShares = soc.directShares.filter((x) => x.id !== shareId);
    saveLocalSocial(soc);
  }

  /* ---------------- WORSHIP BAND GROUPS, ROLES (ADMIN / MEMBER / GUEST), EVENTS & NOTES ---------------- */
  const VALID_GROUP_ROLES = new Set(["admin", "editor", "scheduler", "member", "guest"]);
  function getGroupRole(group, uid = null) {
    if (!group) return "guest";
    const u = uid || currentUser?.uid || "local_me";
    if (group.ownerUid && group.ownerUid === u) return "admin";
    const r = group.roles && group.roles[u];
    if (VALID_GROUP_ROLES.has(r)) return r;
    if (Array.isArray(group.members) && group.members.includes(u)) return "member";
    return "guest";
  }

  function sanitizeSongForCloud(song) {
    const s = song && typeof song === "object" ? song : {};
    return {
      id: String(s.id || ("gs_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5))),
      title: String(s.title || "Canción sin título").trim().slice(0, 140),
      artist: String(s.artist || "").trim().slice(0, 120),
      key: String(s.key || "G").trim().slice(0, 12),
      capo: Number(s.capo) || 0,
      bpm: Number(s.bpm) || 80,
      meter: String(s.meter || "4/4").slice(0, 10),
      setlist: String(s.setlist || "Compartidas").slice(0, 60),
      strumPattern: String(s.strumPattern || "").slice(0, 60),
      notes: String(s.notes || "").slice(0, 1200),
      body: String(s.body || "").slice(0, 48000),
    };
  }

  async function _loadGroupDoc(groupId) {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const ref = fbDb.collection("groups").doc(groupId);
      const snap = await ref.get();
      return snap.exists ? { ref, data: { ...snap.data(), id: snap.id } } : null;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === groupId);
    return g ? { soc, data: g } : null;
  }

  async function listMyGroupsAndInvites() {
    const myUid = currentUser?.uid || "local_me";
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const [gSnap, iSnap] = await Promise.all([
        fbDb.collection("groups").where("members", "array-contains", myUid).get(),
        // Single-field query (avoids Firestore composite index requirement!)
        fbDb.collection("group_invites").where("toUid", "==", myUid).get(),
      ]);
      const groups = [];
      for (const doc of gSnap.docs) {
        const g = { ...doc.data(), id: doc.id };
        if (!g.roles || typeof g.roles !== "object") g.roles = {};
        if (g.ownerUid && !g.roles[g.ownerUid]) g.roles[g.ownerUid] = "admin";
        g.events = Array.isArray(g.events) ? g.events : [];
        g.pendingRequests = Array.isArray(g.pendingRequests) ? g.pendingRequests : [];
        const [sSnap, nSnap] = await Promise.all([
          fbDb.collection("groups").doc(doc.id).collection("songs").get().catch(() => ({ docs: [] })),
          fbDb.collection("groups").doc(doc.id).collection("notes").get().catch(() => ({ docs: [] })),
        ]);
        g.songs = sSnap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        g.notes = nSnap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 80);
        groups.push(g);
      }
      const invites = iSnap.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .filter((inv) => inv.status === "pending");
      const joinRequests = iSnap.docs
        .map((d) => ({ ...d.data(), id: d.id }))
        .filter((inv) => inv.status === "join_request");
      groups.forEach((g) => {
        const fromInv = joinRequests.filter((r) => r.groupId === g.id).map((r) => ({
          reqId: r.id, uid: r.fromUid, username: r.fromUsername, displayName: r.fromName, instrument: r.fromInstrument || "Músico", requestedAt: r.createdAt || Date.now(),
        }));
        const existing = Array.isArray(g.pendingRequests) ? g.pendingRequests : [];
        const byUid = new Map();
        [...existing, ...fromInv].forEach((r) => { if (r?.uid) byUid.set(r.uid, r); });
        g.pendingRequests = Array.from(byUid.values());
      });
      // Hydrate fresh profile photos for all group members & pending join requests
      const allGrpUids = [];
      groups.forEach((g) => {
        (g.members || []).forEach((u) => allGrpUids.push(u));
        (g.pendingRequests || []).forEach((r) => { if (r?.uid) allGrpUids.push(r.uid); });
      });
      const grpProfiles = await hydrateUserProfiles(allGrpUids);
      groups.forEach((g) => {
        if (!g.memberInfo || typeof g.memberInfo !== "object") g.memberInfo = {};
        (g.members || []).forEach((u) => {
          const p = grpProfiles.get(u);
          if (p) {
            g.memberInfo[u] = {
              ...(g.memberInfo[u] || {}),
              displayName: p.displayName || g.memberInfo[u]?.displayName || p.username || "Músico",
              username: p.username || g.memberInfo[u]?.username || "musico",
              instrument: p.instrument || g.memberInfo[u]?.instrument || "",
              photoURL: p.photoURL || p.photoData || g.memberInfo[u]?.photoURL || "",
            };
          } else if (u === myUid && currentUser) {
            g.memberInfo[u] = {
              ...(g.memberInfo[u] || {}),
              photoURL: currentUser.photoURL || currentUser.photoData || g.memberInfo[u]?.photoURL || "",
            };
          }
        });
        (g.pendingRequests || []).forEach((r) => {
          const p = grpProfiles.get(r.uid);
          if (p) r.photoURL = p.photoURL || p.photoData || r.photoURL || "";
        });
      });
      return { groups, invites };
    }
    const soc = loadLocalSocial();
    return {
      groups: soc.groups.filter((g) => (g.members || []).includes(myUid)).map((g) => ({
        ...g,
        roles: g.roles || (g.ownerUid ? { [g.ownerUid]: "admin" } : {}),
        events: Array.isArray(g.events) ? g.events : [],
        pendingRequests: Array.isArray(g.pendingRequests) ? g.pendingRequests : [],
      })),
      invites: soc.groupInvites.filter((i) => i.toUid === myUid && i.status === "pending"),
    };
  }

  async function createGroup(name, description = "") {
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new Error("Poné un nombre para el grupo (ej: Alabanza Domingo).");
    const myUid = currentUser?.uid || "local_me";
    const g = {
      id: "grp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      name: cleanName.slice(0, 48),
      description: String(description || "").trim().slice(0, 140),
      inviteCode: genCode("STAGE"),
      ownerUid: myUid,
      members: [myUid],
      roles: { [myUid]: "admin" },
      requireApproval: false,
      pendingRequests: [],
      events: [],
      memberInfo: {
        [myUid]: {
          username: currentUser?.username || "musico",
          displayName: currentUser?.displayName || "Músico",
          instrument: currentUser?.instrument || "Guitarra",
          photoURL: currentUser?.photoURL || currentUser?.photoData || "",
        },
      },
      createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("groups").doc(g.id).set(g);
      return { ...g, songs: [], notes: [] };
    }
    const soc = loadLocalSocial();
    soc.groups.unshift({ ...g, songs: [], notes: [] });
    saveLocalSocial(soc);
    return g;
  }

  async function joinGroupByCode(code, invitedRole = null) {
    const c = String(code || "").trim().toUpperCase();
    if (!c) throw new Error("Ingresá el código del grupo (ej: STAGE-2026).");
    const myUid = currentUser?.uid || "local_me";
    const myInfo = {
      username: currentUser?.username || "musico",
      displayName: currentUser?.displayName || "Músico",
      instrument: currentUser?.instrument || "Guitarra",
      photoURL: currentUser?.photoURL || currentUser?.photoData || "",
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const snap = await fbDb.collection("groups").where("inviteCode", "==", c).limit(1).get();
      if (snap.empty) throw new Error(`No se encontró ningún grupo con el código ${c}.`);
      const doc = snap.docs[0];
      const data = doc.data();
      const existingMembers = Array.isArray(data.members) ? data.members : [];
      if (existingMembers.includes(myUid)) {
        return { ...data, id: doc.id, members: existingMembers };
      }
      // If group requires Admin approval and user joined via code (not direct admin invite)
      if (data.requireApproval && !invitedRole) {
        const reqId = "jr_" + doc.id + "_" + myUid;
        await fbDb.collection("group_invites").doc(reqId).set({
          id: reqId,
          groupId: doc.id,
          groupName: data.name || "Grupo",
          inviteCode: data.inviteCode || c,
          fromUid: myUid,
          fromUsername: myInfo.username,
          fromName: myInfo.displayName,
          fromInstrument: myInfo.instrument,
          toUid: data.ownerUid,
          toUsername: data.memberInfo?.[data.ownerUid]?.username || "admin",
          status: "join_request",
          createdAt: Date.now(),
        }, { merge: true });
        return { ...data, id: doc.id, pendingApproval: true };
      }
      const members = Array.from(new Set([...existingMembers, myUid]));
      const role = invitedRole === "guest" || invitedRole === "admin" ? invitedRole : "member";
      await doc.ref.update({
        members,
        [`memberInfo.${myUid}`]: myInfo,
        [`roles.${myUid}`]: role,
      });
      return { ...data, id: doc.id, members, roles: { ...(data.roles || {}), [myUid]: role } };
    }
    const soc = loadLocalSocial();
    let g = soc.groups.find((x) => (x.inviteCode || "").toUpperCase() === c);
    if (!g) {
      g = {
        id: "grp_" + Date.now(), name: `Banda ${c}`, description: "Unido por código de invitación",
        inviteCode: c, ownerUid: "demo_tomas", members: ["demo_tomas", myUid],
        roles: { demo_tomas: "admin", [myUid]: invitedRole || "member" },
        requireApproval: false, pendingRequests: [], events: [],
        memberInfo: { demo_tomas: { username: "tomas_elec", displayName: "Tomás Herrera", instrument: "Guitarra" }, [myUid]: myInfo },
        songs: [], notes: [{ id: "n_" + Date.now(), author: "tomas_elec", authorName: "Tomás Herrera", text: "¡Bienvenido al grupo!", createdAt: Date.now() }],
      };
      soc.groups.unshift(g);
    } else if (!g.members.includes(myUid)) {
      if (g.requireApproval && !invitedRole) {
        g.pendingRequests = (g.pendingRequests || []).filter((r) => r.uid !== myUid);
        g.pendingRequests.unshift({ uid: myUid, ...myInfo, requestedAt: Date.now() });
        saveLocalSocial(soc);
        return { ...g, pendingApproval: true };
      }
      g.members.push(myUid);
      g.memberInfo = { ...(g.memberInfo || {}), [myUid]: myInfo };
      g.roles = { ...(g.roles || {}), [myUid]: invitedRole || "member" };
    }
    saveLocalSocial(soc);
    return g;
  }

  async function inviteUserToGroup(group, targetUser, role = "member") {
    if (getGroupRole(group) !== "admin") {
      throw new Error("Solo los administradores del grupo pueden invitar personas nuevas.");
    }
    const cleanRole = VALID_GROUP_ROLES.has(role) ? role : "member";
    const inv = {
      id: "gi_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      groupId: group.id, groupName: group.name, inviteCode: group.inviteCode,
      role: cleanRole,
      fromUid: currentUser?.uid || "local_me",
      fromUsername: currentUser?.username || "musico",
      fromName: currentUser?.displayName || "Músico",
      toUid: targetUser.uid, toUsername: targetUser.username || "musico",
      status: "pending", createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("group_invites").doc(inv.id).set(inv);
      return inv;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === group.id);
    if (g && !g.members.includes(targetUser.uid)) {
      g.members.push(targetUser.uid);
      g.roles = { ...(g.roles || {}), [targetUser.uid]: cleanRole };
      g.memberInfo = { ...(g.memberInfo || {}), [targetUser.uid]: { username: targetUser.username, displayName: targetUser.displayName, instrument: targetUser.instrument || "Músico" } };
      saveLocalSocial(soc);
    }
    return inv;
  }

  async function respondGroupInvite(invId, accept) {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const ref = fbDb.collection("group_invites").doc(invId);
      const snap = await ref.get();
      if (!snap.exists) return;
      const inv = snap.data();
      if (accept) {
        await joinGroupByCode(inv.inviteCode, inv.role || "member");
        await ref.update({ status: "accepted" });
      } else {
        await ref.delete();
      }
      return;
    }
    const soc = loadLocalSocial();
    const inv = soc.groupInvites.find((x) => x.id === invId);
    if (inv) {
      if (accept) await joinGroupByCode(inv.inviteCode, inv.role || "member");
      soc.groupInvites = soc.groupInvites.filter((x) => x.id !== invId);
      saveLocalSocial(soc);
    }
  }

  async function setGroupMemberRole(groupId, targetUid, newRole) {
    const cleanRole = VALID_GROUP_ROLES.has(newRole) ? newRole : "member";
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Grupo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden cambiar roles.");
    if (ctx.data.ownerUid === targetUid) throw new Error("No se puede cambiar el rol del creador del grupo.");
    if (ctx.ref) {
      await ctx.ref.update({ [`roles.${targetUid}`]: cleanRole });
    } else {
      ctx.data.roles = { ...(ctx.data.roles || {}), [targetUid]: cleanRole };
      saveLocalSocial(ctx.soc);
    }
  }

  async function setGroupAppearance(groupId, { color, iconId, photoData } = {}) {
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Equipo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden cambiar la foto del equipo.");
    const photo = String(photoData || "");
    if (photo.length > 400000) throw new Error("La imagen es demasiado pesada.");
    const patch = {
      avatarColor: String(color || "").slice(0, 20),
      avatarIcon: String(iconId || "").slice(0, 24),
      avatarPhoto: photo,
    };
    if (ctx.ref) await ctx.ref.update(patch);
    else { Object.assign(ctx.data, patch); saveLocalSocial(ctx.soc); }
    return patch;
  }

  async function renameGroup(groupId, newName) {
    const clean = String(newName || "").trim().slice(0, 48);
    if (clean.length < 2) throw new Error("El nombre del equipo debe tener al menos 2 caracteres.");
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Equipo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden cambiar el nombre del equipo.");
    if (ctx.ref) {
      await ctx.ref.update({ name: clean });
    } else {
      ctx.data.name = clean;
      saveLocalSocial(ctx.soc);
    }
    return clean;
  }

  async function removeGroupMember(groupId, targetUid) {
    const myUid = currentUser?.uid || "local_me";
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Grupo no encontrado.");
    const isSelfLeave = targetUid === myUid;
    if (!isSelfLeave && getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden quitar personas del grupo.");
    if (ctx.data.ownerUid === targetUid) throw new Error("El creador del grupo no puede ser expulsado.");
    const nextMembers = (ctx.data.members || []).filter((u) => u !== targetUid);
    const nextRoles = { ...(ctx.data.roles || {}) }; delete nextRoles[targetUid];
    const nextInfo = { ...(ctx.data.memberInfo || {}) }; delete nextInfo[targetUid];
    if (ctx.ref) {
      await ctx.ref.update({ members: nextMembers, roles: nextRoles, memberInfo: nextInfo });
    } else {
      ctx.data.members = nextMembers;
      ctx.data.roles = nextRoles;
      ctx.data.memberInfo = nextInfo;
      saveLocalSocial(ctx.soc);
    }
  }

  async function setGroupApprovalMode(groupId, requireApproval) {
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Grupo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden cambiar esta configuración.");
    if (ctx.ref) {
      await ctx.ref.update({ requireApproval: !!requireApproval });
    } else {
      ctx.data.requireApproval = !!requireApproval;
      saveLocalSocial(ctx.soc);
    }
  }

  async function respondGroupJoinRequest(groupId, targetUid, accept, role = "member", reqObj = null) {
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Grupo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden aprobar ingresos.");
    const reqs = Array.isArray(ctx.data.pendingRequests) ? ctx.data.pendingRequests : [];
    const req = reqObj || reqs.find((r) => r.uid === targetUid);
    const nextReqs = reqs.filter((r) => r.uid !== targetUid);
    const cleanRole = (role === "guest" || role === "admin") ? role : "member";
    if (accept && req) {
      const members = Array.from(new Set([...(ctx.data.members || []), targetUid]));
      const info = { username: req.username || "musico", displayName: req.displayName || "Músico", instrument: req.instrument || "Músico" };
      if (ctx.ref) {
        await ctx.ref.update({
          members,
          pendingRequests: nextReqs,
          [`memberInfo.${targetUid}`]: info,
          [`roles.${targetUid}`]: cleanRole,
        });
        if (req.reqId) await fbDb.collection("group_invites").doc(req.reqId).delete().catch(() => {});
      } else {
        ctx.data.members = members;
        ctx.data.pendingRequests = nextReqs;
        ctx.data.memberInfo = { ...(ctx.data.memberInfo || {}), [targetUid]: info };
        ctx.data.roles = { ...(ctx.data.roles || {}), [targetUid]: cleanRole };
        saveLocalSocial(ctx.soc);
      }
    } else {
      if (ctx.ref) {
        await ctx.ref.update({ pendingRequests: nextReqs });
        if (req?.reqId) await fbDb.collection("group_invites").doc(req.reqId).delete().catch(() => {});
      } else {
        ctx.data.pendingRequests = nextReqs;
        saveLocalSocial(ctx.soc);
      }
    }
  }

  async function saveGroupEvent(groupId, ev) {
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Grupo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden crear o editar eventos grupales.");
    const cleanEv = {
      id: String(ev.id || ("gev_" + Date.now())),
      groupId,
      groupName: ctx.data.name || "Grupo",
      name: String(ev.name || "Evento grupal").trim().slice(0, 100),
      date: String(ev.date || "").slice(0, 20),
      time: String(ev.time || "19:00").slice(0, 10),
      songIds: Array.isArray(ev.songIds) ? ev.songIds.map(String) : [],
      songs: Array.isArray(ev.songs) ? ev.songs.map(sanitizeSongForCloud) : [],
      updatedBy: currentUser?.displayName || currentUser?.username || "Admin",
      updatedAt: Date.now(),
    };
    const cur = Array.isArray(ctx.data.events) ? [...ctx.data.events] : [];
    const idx = cur.findIndex((x) => x.id === cleanEv.id);
    if (idx >= 0) cur[idx] = cleanEv; else cur.unshift(cleanEv);
    if (ctx.ref) {
      await ctx.ref.update({ events: cur });
    } else {
      ctx.data.events = cur;
      saveLocalSocial(ctx.soc);
    }
    return cleanEv;
  }

  async function deleteGroupEvent(groupId, evId) {
    const ctx = await _loadGroupDoc(groupId);
    if (!ctx) throw new Error("Grupo no encontrado.");
    if (getGroupRole(ctx.data) !== "admin") throw new Error("Solo los administradores pueden eliminar eventos grupales.");
    const next = (Array.isArray(ctx.data.events) ? ctx.data.events : []).filter((x) => x.id !== evId);
    if (ctx.ref) {
      await ctx.ref.update({ events: next });
    } else {
      ctx.data.events = next;
      saveLocalSocial(ctx.soc);
    }
  }

  async function postGroupNote(groupId, textOrPayload) {
    const ctx = await _loadGroupDoc(groupId);
    if (ctx && getGroupRole(ctx.data) === "guest") {
      throw new Error("Estás como Invitado (solo lectura) en este grupo.");
    }
    const isObj = textOrPayload && typeof textOrPayload === "object";
    const rawText = isObj ? String(textOrPayload.text || "") : String(textOrPayload || "");
    const clean = rawText.trim();
    if (!isObj && !clean) return null;
    const cleanSong = isObj && textOrPayload.song ? sanitizeSongForCloud(textOrPayload.song) : null;
    const cleanEvent = isObj && textOrPayload.event ? {
      name: String(textOrPayload.event.name || "Evento"),
      date: String(textOrPayload.event.date || ""),
      time: String(textOrPayload.event.time || "19:00"),
      songs: Array.isArray(textOrPayload.event.songs) ? textOrPayload.event.songs.map(sanitizeSongForCloud) : [],
    } : null;
    const note = {
      id: "gn_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      authorUid: currentUser?.uid || "local_me",
      author: currentUser?.username || "musico",
      authorName: currentUser?.displayName || "Músico",
      authorPhoto: currentUser?.photoData || currentUser?.photoURL || "",
      authorAvatar: currentUser?.avatarId || "",
      type: isObj ? (textOrPayload.type || "text") : "text",
      text: clean.slice(0, 24000),
      song: cleanSong,
      event: cleanEvent,
      poll: isObj && textOrPayload.poll ? textOrPayload.poll : null,
      replyTo: isObj && textOrPayload.replyTo ? textOrPayload.replyTo : null,
      reactions: {},
      createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("groups").doc(groupId).collection("notes").doc(note.id).set(note);
      return note;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === groupId);
    if (g) {
      g.notes = g.notes || [];
      g.notes.unshift(note);
      saveLocalSocial(soc);
    }
    return note;
  }

  async function toggleGroupReaction(groupId, msgId, reactionKey) {
    const ctx = await _loadGroupDoc(groupId);
    if (ctx && getGroupRole(ctx.data) === "guest") throw new Error("Los invitados solo tienen permiso de lectura.");
    const myU = currentUser?.username || "musico";
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const ref = fbDb.collection("groups").doc(groupId).collection("notes").doc(msgId);
      const snap = await ref.get();
      if (!snap.exists) return;
      const cur = snap.data().reactions || {};
      const arr = Array.isArray(cur[reactionKey]) ? [...cur[reactionKey]] : [];
      const idx = arr.indexOf(myU);
      if (idx >= 0) arr.splice(idx, 1); else arr.push(myU);
      cur[reactionKey] = arr;
      await ref.update({ reactions: cur });
      return;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === groupId);
    const m = g?.notes?.find((x) => x.id === msgId);
    if (m) {
      m.reactions = m.reactions || {};
      const arr = Array.isArray(m.reactions[reactionKey]) ? [...m.reactions[reactionKey]] : [];
      const idx = arr.indexOf(myU);
      if (idx >= 0) arr.splice(idx, 1); else arr.push(myU);
      m.reactions[reactionKey] = arr;
      saveLocalSocial(soc);
    }
  }

  async function voteGroupPoll(groupId, msgId, optIdx) {
    const ctx = await _loadGroupDoc(groupId);
    if (ctx && getGroupRole(ctx.data) === "guest") throw new Error("Los invitados solo tienen permiso de lectura.");
    const myU = currentUser?.username || "musico";
    const applyVote = (poll) => {
      if (!poll || !Array.isArray(poll.opts)) return poll;
      poll.votes = poll.votes && typeof poll.votes === "object" ? { ...poll.votes } : {};
      poll.votes[myU] = Number(optIdx);
      return poll;
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const ref = fbDb.collection("groups").doc(groupId).collection("notes").doc(msgId);
      const snap = await ref.get();
      if (!snap.exists) return;
      const d = snap.data();
      if (d.poll) await ref.update({ poll: applyVote(d.poll) });
      return;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === groupId);
    const m = g?.notes?.find((x) => x.id === msgId);
    if (m?.poll) {
      m.poll = applyVote(m.poll);
      saveLocalSocial(soc);
    }
  }

  /* ---------------- 1-TO-1 PRIVATE DIRECT CHATS (TELEGRAM / WHATSAPP ENGINE) ---------------- */
  function getDmChatId(uidA, uidB) {
    return [String(uidA || "local_me"), String(uidB || "friend")].sort().join("__");
  }

  async function listDirectMessages(friendUid) {
    const myUid = currentUser?.uid || "local_me";
    const cid = getDmChatId(myUid, friendUid);
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const snap = await fbDb.collection("direct_chats").doc(cid).collection("messages").get().catch(() => ({ docs: [] }));
      return snap.docs.map((d) => ({ ...d.data(), id: d.id })).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)).slice(-80);
    }
    const key = "ls_dm_" + cid;
    try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) { return []; }
  }

  async function sendDirectMessage(friend, payload) {
    const myUid = currentUser?.uid || "local_me";
    const cid = getDmChatId(myUid, friend.uid);
    const isObj = payload && typeof payload === "object";
    const msg = {
      id: "dm_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      authorUid: myUid,
      author: currentUser?.username || "musico",
      authorName: currentUser?.displayName || "Músico",
      authorPhoto: currentUser?.photoData || currentUser?.photoURL || "",
      authorAvatar: currentUser?.avatarId || "",
      toUid: friend.uid,
      type: isObj ? (payload.type || "text") : "text",
      text: String(isObj ? (payload.text || "") : (payload || "")).trim().slice(0, 24000),
      song: isObj && payload.song ? payload.song : null,
      event: isObj && payload.event ? payload.event : null,
      replyTo: isObj && payload.replyTo ? payload.replyTo : null,
      reactions: {},
      createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("direct_chats").doc(cid).set({
        members: [myUid, friend.uid],
        updatedAt: Date.now(),
        lastText: msg.type === "song" ? `Canción: ${msg.song?.title || ""}` : msg.text.slice(0, 90),
      }, { merge: true });
      await fbDb.collection("direct_chats").doc(cid).collection("messages").doc(msg.id).set(msg);
      return msg;
    }
    const key = "ls_dm_" + cid;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) {}
    list.push(msg);
    localStorage.setItem(key, JSON.stringify(list.slice(-80)));
    return msg;
  }

  async function toggleDirectReaction(friendUid, msgId, reactionKey) {
    const myUid = currentUser?.uid || "local_me";
    const myU = currentUser?.username || "musico";
    const cid = getDmChatId(myUid, friendUid);
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      const ref = fbDb.collection("direct_chats").doc(cid).collection("messages").doc(msgId);
      const snap = await ref.get();
      if (!snap.exists) return;
      const cur = snap.data().reactions || {};
      const arr = Array.isArray(cur[reactionKey]) ? [...cur[reactionKey]] : [];
      const idx = arr.indexOf(myU);
      if (idx >= 0) arr.splice(idx, 1); else arr.push(myU);
      cur[reactionKey] = arr;
      await ref.update({ reactions: cur });
      return;
    }
    const key = "ls_dm_" + cid;
    let list = [];
    try { list = JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) {}
    const m = list.find((x) => x.id === msgId);
    if (m) {
      m.reactions = m.reactions || {};
      const arr = Array.isArray(m.reactions[reactionKey]) ? [...m.reactions[reactionKey]] : [];
      const idx = arr.indexOf(myU);
      if (idx >= 0) arr.splice(idx, 1); else arr.push(myU);
      m.reactions[reactionKey] = arr;
      localStorage.setItem(key, JSON.stringify(list));
    }
  }

  async function markGroupNotesRead(groupId, noteIds) {
    if (!groupId || !Array.isArray(noteIds) || !noteIds.length) return;
    const myUid = currentUser?.uid || "local_me";
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      for (const nid of noteIds.slice(0, 25)) {
        try {
          const ref = fbDb.collection("groups").doc(groupId).collection("notes").doc(nid);
          const snap = await ref.get();
          if (!snap.exists) continue;
          const rb = Array.isArray(snap.data()?.readBy) ? [...snap.data().readBy] : [];
          if (!rb.includes(myUid)) {
            rb.push(myUid);
            await ref.update({ readBy: rb });
          }
        } catch (_) {}
      }
      return;
    }
    const soc = loadLocalSocial();
    const g = (soc.groups || []).find((x) => x.id === groupId);
    if (!g || !Array.isArray(g.notes)) return;
    let changed = false;
    noteIds.forEach((nid) => {
      const m = g.notes.find((x) => x.id === nid);
      if (m) {
        m.readBy = Array.isArray(m.readBy) ? m.readBy : [];
        if (!m.readBy.includes(myUid)) { m.readBy.push(myUid); changed = true; }
      }
    });
    if (changed) saveLocalSocial(soc);
  }

  async function markDirectMessagesRead(friendUid, msgIds) {
    if (!friendUid || !Array.isArray(msgIds) || !msgIds.length) return;
    const myUid = currentUser?.uid || "local_me";
    const cid = getDmChatId(myUid, friendUid);
    const now = Date.now();
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      for (const mid of msgIds.slice(0, 25)) {
        try {
          const ref = fbDb.collection("direct_chats").doc(cid).collection("messages").doc(mid);
          const snap = await ref.get();
          if (!snap.exists) continue;
          const rb = Array.isArray(snap.data()?.readBy) ? [...snap.data().readBy] : [];
          if (!rb.includes(myUid)) {
            rb.push(myUid);
            await ref.update({ readBy: rb, readAt: now });
          }
        } catch (_) {}
      }
      return;
    }
    const key = "ls_dm_" + cid;
    try {
      const list = JSON.parse(localStorage.getItem(key) || "[]");
      let changed = false;
      msgIds.forEach((mid) => {
        const m = list.find((x) => x.id === mid);
        if (m) {
          m.readBy = Array.isArray(m.readBy) ? m.readBy : [];
          if (!m.readBy.includes(myUid)) { m.readBy.push(myUid); m.readAt = now; changed = true; }
        }
      });
      if (changed) localStorage.setItem(key, JSON.stringify(list));
    } catch (_) {}
  }

  async function addSongToGroup(groupId, song, note = "") {
    const ctx = await _loadGroupDoc(groupId);
    if (ctx && getGroupRole(ctx.data) === "guest") {
      throw new Error("Los invitados solo tienen permiso de lectura en este grupo.");
    }
    const base = sanitizeSongForCloud(song);
    const gs = {
      ...base,
      id: "gs_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
      note: String(note || "").trim().slice(0, 180),
      addedBy: currentUser?.username || "musico",
      createdAt: Date.now(),
    };
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("groups").doc(groupId).collection("songs").doc(gs.id).set(gs);
      return gs;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === groupId);
    if (g) {
      g.songs = g.songs || [];
      g.songs.unshift(gs);
      saveLocalSocial(soc);
    }
    return gs;
  }

  async function removeSongFromGroup(groupId, songId) {
    if (fbReady && fbDb && currentUser?.mode === "firebase") {
      await fbDb.collection("groups").doc(groupId).collection("songs").doc(songId).delete();
      return;
    }
    const soc = loadLocalSocial();
    const g = soc.groups.find((x) => x.id === groupId);
    if (g) {
      g.songs = (g.songs || []).filter((x) => x.id !== songId);
      saveLocalSocial(soc);
    }
  }

  return {
    DEFAULT_OTA_REPO, LS, onEvent, normHandle, validateHandle, isUsernameAvailable,
    getUser: () => currentUser || loadProfileLocal(),
    isFirebaseActive: () => fbReady && currentUser?.mode === "firebase",
    hasFirebaseConfig: () => !!getFirebaseConfig(),
    initFirebaseIfConfigured, saveFirebaseConfig, clearFirebaseConfig,
    signInWithGoogle, signInWithGoogleCredential, signInWithEmail, signUpWithEmail, sendPasswordReset, signOutGoogle, updateMyProfile,
    backupAllSongsToCloud, restoreAllSongsFromCloud,
    fetchCloudPersonalState, savePersonalSong, deleteSongForMe, restoreHiddenCatalogSongs,
    proposeSongToMasterCatalog, listCatalogSubmissions, reviewCatalogSubmission,
    searchUsers, listFriendRequestsAndFriends, sendFriendRequest, deleteGroupMessage, deleteDirectMessage, editGroupMessage, editDirectMessage, pinGroupMessage, respondFriendRequest,
    shareSongWithFriend, listDirectShares, dismissDirectShare,
    getGroupRole, listMyGroupsAndInvites, createGroup, renameGroup, setGroupAppearance, joinGroupByCode, inviteUserToGroup, respondGroupInvite,
    setGroupMemberRole, removeGroupMember, setGroupApprovalMode, respondGroupJoinRequest,
    saveGroupEvent, deleteGroupEvent,
    postGroupNote, toggleGroupReaction, voteGroupPoll, markGroupNotesRead, addSongToGroup, removeSongFromGroup,
    listDirectMessages, sendDirectMessage, toggleDirectReaction, markDirectMessagesRead,
  };
})();
