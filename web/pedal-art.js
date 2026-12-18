/* Multi-Theme Minimalist Geometric Pedal / Amp / Cab / NAM SVG Engine
 * Modes:
 *   - "mono-dark"  : Glyph Dark (pure black/white + Nothing Red #D71921)
 *   - "mono-light" : Glyph Light (Theme.qml glyphLight: #FFF/#F1F1F1/#0B0B0B + #D71921)
 *   - "color-dark" : Glyph Color & GP-200 Hardware (distinct iconic pedal colors)
 */

window.PedalArt = (() => {
  const esc = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function isLightUi(lightOpt) {
    if (typeof lightOpt === "boolean") return lightOpt;
    return typeof document !== "undefined" && !!document.body?.classList?.contains("light-mode");
  }

  function hexRgb(h) {
    const m = String(h || "").trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return null;
    const s = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
    return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  }

  function hexLuma(h) {
    const c = hexRgb(h);
    return c ? (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) : 128;
  }

  function hexSat(h) {
    const c = hexRgb(h);
    if (!c) return 0;
    const mx = Math.max(c[0], c[1], c[2]);
    const mn = Math.min(c[0], c[1], c[2]);
    return mx === 0 ? 0 : (mx - mn) / mx;
  }

  function mixHex(hexA, hexB, t) {
    const a = hexRgb(hexA);
    const b = hexRgb(hexB);
    if (!a || !b) return hexB || hexA || "#efe6d5";
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `#${[r, g, bl].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
  }

  // Pure-vector hardware desaturation for bypassed blocks (avoids WebKit2GTK 1x CSS filter rasterization!)
  function desatHex(h, dim = 0.74) {
    const c = hexRgb(h);
    if (!c) return h;
    const g = Math.round((0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) * dim);
    const v = Math.max(12, Math.min(220, g)).toString(16).padStart(2, "0");
    return `#${v}${v}${v}`;
  }

  // Keep vibrant colors rich & punchy in Light Mode; only lift pitch-black/charcoal into warm studio cream/titanium
  function lightModeFinish(topHex, botHex, fallbackTop = "#ece3d2", fallbackBot = "#cfc2aa") {
    const isDarkNeutral = hexSat(topHex) < 0.24 && hexLuma(topHex) < 82;
    const isVeryDarkColor = hexLuma(topHex) < 52;
    if (isDarkNeutral) {
      return { top: fallbackTop, bot: fallbackBot, isLightBody: true };
    }
    if (isVeryDarkColor) {
      const liftedTop = mixHex(topHex, "#f5ede0", 0.34);
      const liftedBot = mixHex(botHex, topHex, 0.55);
      return { top: liftedTop, bot: mixHex(liftedBot, "#e8dcc6", 0.2), isLightBody: hexLuma(liftedTop) > 165 };
    }
    const vividTop = mixHex(topHex, "#ffffff", 0.08);
    const vividBot = mixHex(botHex, topHex, 0.42);
    return { top: vividTop, bot: vividBot, isLightBody: hexLuma(vividTop) > 175 };
  }

  function normParam(ef, idx, fallback = 0.5) {
    const pd = ef.paramDefs?.[idx];
    const v = ef.parameters?.[pd ? pd.slot : idx];
    if (pd && typeof v === "number" && pd.max > pd.min) {
      return Math.max(0, Math.min(1, (v - pd.min) / (pd.max - pd.min)));
    }
    return fallback;
  }

  function themePalette(mode) {
    if (mode === "mono-light") {
      return {
        bg: "#E9E9E9", s1: "#FFFFFF", s2: "#F1F1F1", s3: "#D9D9D9",
        mute: "#B8B8B8", grey: "#6E6E6E", fg: "#0B0B0B", inv: "#FFFFFF",
        red: "#D71921", colored: false, light: true,
      };
    }
    return {
      bg: "#000000", s1: "#0E0E0E", s2: "#1A1A1A", s3: "#2A2A2A",
      mute: "#4A4A4A", grey: "#8C8C8C", fg: "#F2F2F2", inv: "#000000",
      red: "#D71921", colored: mode === "color-dark", light: false,
    };
  }

  function miniKnob(cx, cy, r, norm, P, accent = null, darkBody = true) {
    const deg = -135 + norm * 270;
    const rad = ((deg - 90) * Math.PI) / 180;
    const x2 = cx + (r - 2.1) * Math.cos(rad);
    const y2 = cy + (r - 2.1) * Math.sin(rad);
    const body = P.light ? (darkBody ? "#0B0B0B" : "#F1F1F1") : (darkBody ? "#0E0E0E" : "#1A1A1A");
    const ring = P.light ? (darkBody ? "#0B0B0B" : "#B8B8B8") : "rgba(255,255,255,0.24)";
    const ptr = accent || (P.light ? (darkBody ? "#FFFFFF" : "#0B0B0B") : "#F2F2F2");
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${body}" stroke="${ring}" stroke-width="1.3"/>
      <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${ptr}" stroke-width="1.75" stroke-linecap="round"/>
    `;
  }

  function led(cx, cy, enabled, P, color = null) {
    const c = color || P.red;
    if (!enabled) {
      return `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${P.s2}" stroke="${P.s3}" stroke-width="1"/>`;
    }
    return `
      <circle cx="${cx}" cy="${cy}" r="6.8" fill="${c}" opacity="0.28"/>
      <circle cx="${cx}" cy="${cy}" r="3.2" fill="${c}"/>
    `;
  }

  function stompButton(cx, cy, P, r = 9) {
    return `
      <circle cx="${cx}" cy="${cy}" r="${r + 2.5}" fill="${P.light ? "#E9E9E9" : "#000000"}" stroke="${P.s3}" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${P.s2}" stroke="${P.grey}" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${cy}" r="3.2" fill="${P.fg}"/>
    `;
  }

  /* ==================== IDENTITIES ==================== */
  function resolveDst(name, P) {
    const n = name.toLowerCase();
    let base = { layout: "tri", badge: "DRV", inv: false, bg: "#7c2d12", face: "#9a3412", accent: "#fb923c", text: "#ffedd5" };
    if (/scream|green|ts|808|9\b|tube/.test(n))
      base = { layout: "tri", badge: "TS", inv: false, bg: "#14532d", face: "#166534", accent: "#4ade80", text: "#dcfce7" };
    else if (/klon|cent|gold|horse|myth|taur/.test(n))
      base = { layout: "tri", badge: "KLN", inv: true, bg: "#5c4418", face: "#856220", accent: "#fde047", text: "#fef9c3" };
    else if (/blue|bd|blues/.test(n))
      base = { layout: "boss", badge: "BD", inv: false, bg: "#1e3a8a", face: "#1d4ed8", accent: "#93c5fd", text: "#dbeafe" };
    else if (/rat|mouse|rodent|darktale/.test(n))
      base = { layout: "row3", badge: "RAT", inv: false, bg: "#18181b", face: "#27272a", accent: "#f4f4f5", text: "#fafafa" };
    else if (/muff|fuzz|pi\b|face|bender|velvet/.test(n))
      base = { layout: "muff", badge: "FUZ", inv: false, bg: "#27272a", face: "#3f3f46", accent: "#f87171", text: "#ffffff" };
    else if (/ocd|obsess|force|white|clean|tim|bb/.test(n))
      base = { layout: "tri", badge: "OCD", inv: true, bg: "#475569", face: "#e2e8f0", accent: "#0f172a", text: "#0f172a", lightFace: true };
    else if (/ds|dist|orange|crunch|satch|shred/.test(n))
      base = { layout: "boss", badge: "DST", inv: false, bg: "#9a3412", face: "#c2410c", accent: "#fdba74", text: "#ffedd5" };
    else if (/metal|chug|zone|hell|core|modern|evil|revv|diezel/.test(n))
      base = { layout: "quad", badge: "MTL", inv: false, bg: "#11131a", face: "#1e1b29", accent: "#ef4444", text: "#fecaca" };
    else if (/yellow|sd|super|od/.test(n))
      base = { layout: "boss", badge: "OD", inv: false, bg: "#854d0e", face: "#ca8a04", accent: "#fef08a", text: "#fefce8" };

    if (!P.colored) {
      base.face = base.inv ? P.fg : P.s1;
      base.bg = P.s1;
      base.accent = base.inv ? P.inv : P.fg;
      base.text = base.inv ? P.inv : P.fg;
    }
    return base;
  }

  function resolveAmp(name, P) {
    const n = name.toLowerCase();
    let id = { style: "dots", tag: "AMP", whitePanel: false, cab: "#181c26", grill: "#11141c", panel: "#334155", accent: "#f87171" };
    if (/match|dc30|ch30|club/.test(n))
      id = { style: "diamond", tag: "CLASS A", whitePanel: true, cab: "#1f1d24", grill: "#2a2326", panel: "#d6c7a9", accent: "#f59e0b" };
    else if (/vox|ac\s?15|ac\s?30|ac pre|top boost|class/.test(n))
      id = { style: "diamond", tag: "AC", whitePanel: false, cab: "#24171a", grill: "#3a2228", panel: "#7f1d1d", accent: "#fca5a5" };
    else if (/tweed|bellman|bassman|59|champ|deluxe/.test(n))
      id = { style: "tweed", tag: "TWEED", whitePanel: true, cab: "#785a2b", grill: "#9e7738", panel: "#d4d4d8", accent: "#fde047" };
    else if (/twin|black|super|princ|vibr|us |fend|clean/.test(n))
      id = { style: "dots", tag: "CLEAN", whitePanel: false, cab: "#161a24", grill: "#202738", panel: "#cbd5e1", accent: "#38bdf8" };
    else if (/uk|jcm|plexi|800|900|brit|lead|mar|jtm|jubilee|dsl/.test(n))
      id = { style: "dots", tag: "BRIT", whitePanel: true, cab: "#14161c", grill: "#1d2029", panel: "#d4a744", accent: "#facc15" };
    else if (/orange|orng|rocker|tiny|dark terror/.test(n))
      id = { style: "dots", tag: "ORNG", whitePanel: true, cab: "#c2410c", grill: "#9a3412", panel: "#f8fafc", accent: "#fb923c" };
    else if (/rect|dual|mesa|mark|solo|cali|boog|lonestar|jp/.test(n))
      id = { style: "tread", tag: "RECT", whitePanel: false, cab: "#12151d", grill: "#1b1f2b", panel: "#94a3b8", accent: "#ef4444" };
    else if (/5150|6505|ev|peav|van|brown/.test(n))
      id = { style: "stripe", tag: "5150", whitePanel: false, cab: "#13161f", grill: "#1c202e", panel: "#1e293b", accent: "#f8fafc" };
    else if (/bass|ampeg|svt|flip|gk|aguilar/.test(n))
      id = { style: "dots", tag: "BASS", whitePanel: false, cab: "#151924", grill: "#20273b", panel: "#2563eb", accent: "#93c5fd" };

    if (!P.colored) {
      id.cab = P.s1;
      id.grill = P.light ? "#F1F1F1" : "#000000";
      id.panel = id.whitePanel ? P.fg : P.s2;
      id.accent = P.fg;
    }
    return id;
  }

  function resolveCab(name, P) {
    const n = name.toLowerCase();
    let cfg = "2x12";
    if (/4x12|412|4\*12/.test(n)) cfg = "4x12";
    else if (/4x10|410|8x10/.test(n)) cfg = "4x10";
    else if (/2x12|212|2x10|210/.test(n)) cfg = "2x12";
    else if (/1x12|112|1x10|110|1x15|115|1x8|twd|champ|deluxe|princ/.test(n)) cfg = "1x12";
    const isUserIr = /^ir\s*\d+|user\s*ir/i.test(name);

    let cab = P.s1, cloth = P.light ? "#F1F1F1" : "#000000", accent = isUserIr ? P.red : P.fg;
    if (P.colored) {
      cab = "#181d2b"; cloth = "#10141f"; accent = "#f59e0b";
      if (isUserIr) { cab = "#102438"; cloth = "#0c1b2b"; accent = "#38bdf8"; }
      else if (/twd|tweed|bassman|59/.test(n)) { cab = "#7c5d2c"; cloth = "#5c441e"; accent = "#fde68a"; }
      else if (/orng|orange|ppc/.test(n)) { cab = "#c2410c"; cloth = "#7c2d12"; accent = "#fdba74"; }
      else if (/vox|ac30|match|matt|dc30/.test(n)) { cab = "#2c1e24"; cloth = "#1f1519"; accent = "#fbbf24"; }
    }
    return { cfg, isUserIr, cab, cloth, accent };
  }

  /* ==================== RENDERERS ==================== */
  function renderAmp(ef, P) {
    const id = resolveAmp(ef.algorithmName, P);
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5), k2 = normParam(ef, 2, 0.5),
          k3 = normParam(ef, 3, 0.5), k4 = normParam(ef, 4, 0.5);
    const strokeGrill = P.colored ? id.accent : P.mute;

    let grill = "";
    if (id.style === "diamond") {
      grill = `<path d="M18 46 L34 30 L50 46 L34 62 Z M50 46 L66 30 L82 46 L66 62 Z M82 46 L98 30 L106 38" fill="none" stroke="${strokeGrill}" stroke-opacity="0.4" stroke-width="1.2"/>`;
    } else if (id.style === "tweed") {
      grill = `<line x1="18" y1="36" x2="102" y2="36" stroke="${strokeGrill}" stroke-dasharray="4 3" stroke-width="1.4" stroke-opacity="0.5"/>
               <line x1="18" y1="46" x2="102" y2="46" stroke="${strokeGrill}" stroke-dasharray="4 3" stroke-width="1.4" stroke-opacity="0.5"/>
               <line x1="18" y1="56" x2="102" y2="56" stroke="${strokeGrill}" stroke-dasharray="4 3" stroke-width="1.4" stroke-opacity="0.5"/>`;
    } else if (id.style === "stripe") {
      grill = `<line x1="16" y1="38" x2="104" y2="38" stroke="${P.fg}" stroke-width="2"/>
               <line x1="16" y1="54" x2="104" y2="54" stroke="${P.red}" stroke-width="1.8"/>`;
    } else if (id.style === "tread") {
      grill = `<path d="M22 40 L28 34 M38 40 L44 34 M54 40 L60 34 M70 40 L76 34 M86 40 L92 34 M28 54 L34 48 M44 54 L50 48 M60 54 L66 48 M76 54 L82 48 M92 54 L98 48" stroke="${P.mute}" stroke-width="1.8" stroke-linecap="round"/>`;
    } else {
      const dots = [];
      for (let x = 22; x <= 98; x += 8) for (let y = 34; y <= 58; y += 8) dots.push(`<circle cx="${x}" cy="${y}" r="1.1" fill="${P.s3}"/>`);
      grill = dots.join("");
    }

    const knobAcc = P.colored ? id.accent : (id.whitePanel ? P.inv : P.fg);
    const plateName = esc(ef.algorithmName.slice(0, 11).toUpperCase());
    const shortTitle = esc(ef.algorithmName.slice(0, 14));
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <path d="M44 22 C44 15, 76 15, 76 22" fill="none" stroke="${P.mute}" stroke-width="2.6" stroke-linecap="round"/>
        <rect x="8" y="22" width="104" height="92" rx="14" fill="${id.cab}" stroke="${P.s3}" stroke-width="1.4"/>
        <rect x="14" y="28" width="92" height="39" rx="8" fill="${id.grill}" stroke="${P.s2}"/>
        ${grill}
        <rect x="24" y="40" width="72" height="15" rx="7.5" fill="${P.s1}" stroke="${P.colored ? id.accent : P.s3}" stroke-width="1"/>
        <text x="60" y="50.3" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="${P.colored ? id.accent : P.fg}" letter-spacing="0.4">${plateName}</text>
        <rect x="14" y="72" width="92" height="35" rx="8" fill="${id.panel}" stroke="${P.s3}" stroke-width="1"/>
        ${led(24, 90, ef.enabled, P, P.colored ? id.accent : P.red)}
        ${miniKnob(39, 90, 6.2, k0, P, knobAcc, true)}
        ${miniKnob(54, 90, 6.2, k1, P, knobAcc, true)}
        ${miniKnob(69, 90, 6.2, k2, P, knobAcc, true)}
        ${miniKnob(84, 90, 6.2, k3, P, knobAcc, true)}
        ${miniKnob(98, 90, 5.5, k4, P, knobAcc, true)}
        <rect x="20" y="114" width="12" height="4" rx="2" fill="${P.s3}"/>
        <rect x="88" y="114" width="12" height="4" rx="2" fill="${P.s3}"/>
        <text x="60" y="132" text-anchor="middle" font-family="Space Mono, monospace" font-size="7.5" fill="${P.grey}">${shortTitle}</text>
      </svg>
    `;
  }

  function renderCab(ef, P) {
    const id = resolveCab(ef.algorithmName, P);
    const spk = (cx, cy, r) => `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${id.cloth}" stroke="${P.mute}" stroke-width="1.3"/>
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.66).toFixed(1)}" fill="none" stroke="${P.s3}" stroke-dasharray="2 2" stroke-width="1"/>
      <circle cx="${cx}" cy="${cy}" r="${(r * 0.3).toFixed(1)}" fill="${P.s2}" stroke="${id.accent}" stroke-width="1.3"/>
    `;
    let speakers = "";
    if (id.cfg === "4x12" || id.cfg === "4x10") {
      const r = id.cfg === "4x10" ? 15 : 17;
      speakers = spk(40, 48, r) + spk(80, 48, r) + spk(40, 88, r) + spk(80, 88, r);
    } else if (id.cfg === "2x12") {
      speakers = spk(38, 68, 19) + spk(82, 68, 19);
    } else {
      speakers = spk(60, 68, 27);
    }
    const label = id.isUserIr
      ? esc(ef.algorithmName.replace(/^IR\s*\d+\s*·\s*/i, "").slice(0, 14) || "USER IR")
      : `${id.cfg.toUpperCase()} CAB`;
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="12" y="16" width="96" height="102" rx="16" fill="${id.cab}" stroke="${P.s3}" stroke-width="1.4"/>
        <rect x="18" y="22" width="84" height="90" rx="11" fill="${id.cloth}" stroke="${P.s2}"/>
        ${speakers}
        ${led(94, 30, ef.enabled, P, P.colored ? id.accent : P.red)}
        <text x="60" y="133" text-anchor="middle" font-family="Space Mono, monospace" font-size="7.5" font-weight="700" fill="${P.colored ? id.accent : (id.isUserIr ? P.fg : P.grey)}" letter-spacing="0.8">${label}</text>
      </svg>
    `;
  }

  function namArcKnob(cx, cy, r, norm, accent, bg = "#0d0f16", light = false) {
    const deg = -135 + norm * 270;
    const rad = ((deg - 90) * Math.PI) / 180;
    const x2 = cx + (r - 2.2) * Math.cos(rad);
    const y2 = cy + (r - 2.2) * Math.sin(rad);
    const arcR = r + 2.3;
    const circ = 2 * Math.PI * arcR;
    const maxArc = circ * 0.75;
    const fillArc = Math.max(2, maxArc * norm);
    const trackCol = light ? "rgba(64,46,24,0.16)" : "rgba(255,255,255,0.12)";
    const bodyFill = light ? "#fbf6ec" : bg;
    const bodyStroke = light ? "#cbb99b" : "rgba(255,255,255,0.22)";
    const ptrCol = light ? "#2b2118" : "#f8fafc";
    return `
      <circle cx="${cx}" cy="${cy}" r="${arcR.toFixed(1)}" fill="none" stroke="${trackCol}" stroke-width="1.8"
              stroke-dasharray="${maxArc.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(135 ${cx} ${cy})" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="${arcR.toFixed(1)}" fill="none" stroke="${accent}" stroke-width="1.9"
              stroke-dasharray="${fillArc.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(135 ${cx} ${cy})" stroke-linecap="round"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${bodyFill}" stroke="${bodyStroke}" stroke-width="1.1"/>
      <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${ptrCol}" stroke-width="1.6" stroke-linecap="round"/>
    `;
  }

  function renderNam(ef, P) {
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5), k2 = normParam(ef, 2, 0.5);
    const rawLabel = (ef.algorithmName || "NAM").replace(/^NAM\s*\d+\s*·\s*/i, "").slice(0, 12).toUpperCase();
    const acc = P.colored ? "#7c5cff" : (P.light ? "#0B0B0B" : "#F2F2F2");
    const acc2 = P.colored ? "#a78bfa" : P.red;
    const body = P.light ? "#F1F1F1" : "#111218";
    const screen = P.light ? "#FFFFFF" : "#08090d";
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="12" y="12" width="96" height="114" rx="14" fill="${body}" stroke="${ef.enabled ? acc : P.s3}" stroke-width="1.6"/>
        <!-- NAM VST top header bar + iconic sine wave logo -->
        <rect x="18" y="18" width="84" height="22" rx="6" fill="${P.colored ? "#1b1630" : P.s2}" stroke="${P.colored ? "rgba(124,92,255,0.45)" : P.s3}" stroke-width="1"/>
        <path d="M24 29 Q29 21 34 29 T44 29" fill="none" stroke="${acc2}" stroke-width="1.8" stroke-linecap="round"/>
        <text x="68" y="32.5" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="11.5" font-weight="900" fill="${P.fg}" letter-spacing="1.4">NAM</text>
        ${led(94, 29, ef.enabled, P, acc2)}
        <!-- NAM VST Model Loader Slot -->
        <rect x="18" y="45" width="84" height="18" rx="5" fill="${screen}" stroke="${P.s3}" stroke-width="1"/>
        <text x="60" y="56.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="${ef.enabled ? acc2 : P.grey}">${esc(rawLabel || "MODEL")}</text>
        <!-- Signature NAM VST Ring-Arc Knobs -->
        <g opacity="${ef.enabled ? 1 : 0.38}">
          ${namArcKnob(32, 86, 8.2, k0, acc, P.light ? "#222" : "#0c0e14")}
          ${namArcKnob(60, 86, 8.2, k1, acc2, P.light ? "#222" : "#0c0e14")}
          ${namArcKnob(88, 86, 8.2, k2, acc, P.light ? "#222" : "#0c0e14")}
        </g>
        <text x="32" y="106" text-anchor="middle" font-family="Space Mono, monospace" font-size="5" fill="${P.grey}">IN</text>
        <text x="60" y="106" text-anchor="middle" font-family="Space Mono, monospace" font-size="5" fill="${P.grey}">EQ</text>
        <text x="88" y="106" text-anchor="middle" font-family="Space Mono, monospace" font-size="5" fill="${P.grey}">OUT</text>
        <rect x="24" y="113" width="72" height="4.5" rx="2.2" fill="${P.s2}"/>
        <rect x="24" y="113" width="${ef.enabled ? 48 : 14}" height="4.5" rx="2.2" fill="${acc}"/>
      </svg>
    `;
  }

  function renderDst(ef, P) {
    const id = resolveDst(ef.algorithmName, P);
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5), k2 = normParam(ef, 2, 0.5), k3 = normParam(ef, 3, 0.5);
    const kAcc = P.colored ? id.accent : (id.inv ? P.inv : P.fg);
    let knobs = "";
    if (id.layout === "tri") {
      knobs = miniKnob(37, 34, 7.6, k0, P, kAcc) + miniKnob(83, 34, 7.6, k1, P, kAcc) + miniKnob(60, 52, 7.2, k2, P, kAcc);
    } else if (id.layout === "quad") {
      knobs = miniKnob(38, 32, 6.8, k0, P, kAcc) + miniKnob(82, 32, 6.8, k1, P, kAcc) +
              miniKnob(38, 52, 6.8, k2, P, kAcc) + miniKnob(82, 52, 6.8, k3, P, kAcc);
    } else {
      knobs = miniKnob(35, 36, 7, k0, P, kAcc) + miniKnob(60, 36, 7, k1, P, kAcc) + miniKnob(85, 36, 7, k2, P, kAcc);
    }

    const footswitch = id.layout === "boss"
      ? `<rect x="28" y="85" width="64" height="28" rx="8" fill="${P.light ? "#E9E9E9" : "#000000"}" stroke="${P.s3}" stroke-width="1.2"/>
         <line x1="38" y1="96" x2="82" y2="96" stroke="${P.mute}" stroke-width="1.6" stroke-linecap="round"/>
         <line x1="38" y1="102" x2="82" y2="102" stroke="${P.mute}" stroke-width="1.6" stroke-linecap="round"/>`
      : stompButton(60, 100, P, 9);

    const pillFill = id.layout === "muff" ? P.red : (P.colored ? "rgba(0,0,0,0.34)" : (id.inv ? P.inv : P.s2));
    const pillTxt = id.layout === "muff" ? "#FFFFFF" : (P.colored ? id.text : P.fg);
    const dstPlate = esc(ef.algorithmName.slice(0, 10).toUpperCase());

    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="13" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="102" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${id.face}" stroke="${P.colored ? "rgba(255,255,255,0.2)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 22, ef.enabled, P, P.colored && !id.lightFace ? id.accent : P.red)}
        ${knobs}
        <rect x="24" y="65" width="72" height="14" rx="7" fill="${pillFill}"/>
        <text x="60" y="74.6" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="${pillTxt}" letter-spacing="0.4">${dstPlate}</text>
        ${footswitch}
      </svg>
    `;
  }

  function renderDelay(ef, P) {
    const n = ef.algorithmName.toLowerCase();
    const isTape = /tape|echo|space|reel|binson/.test(n);
    const isAnalog = /analog|bbd|dm|bucket|warm/.test(n);
    const face = P.colored ? (isTape ? "#1c4038" : (isAnalog ? "#611d36" : "#222b63")) : P.s1;
    const acc = P.colored ? (isTape ? "#5eead4" : (isAnalog ? "#fda4af" : "#818cf8")) : P.fg;
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.4), k2 = normParam(ef, 2, 0.5);
    const graphic = isTape
      ? `<circle cx="44" cy="70" r="10" fill="${P.bg}" stroke="${acc}" stroke-width="1.3"/>
         <circle cx="44" cy="70" r="2.6" fill="${P.red}"/>
         <circle cx="76" cy="70" r="10" fill="${P.bg}" stroke="${acc}" stroke-width="1.3"/>
         <circle cx="76" cy="70" r="2.6" fill="${acc}"/>
         <line x1="44" y1="80" x2="76" y2="80" stroke="${P.grey}" stroke-width="1.2"/>`
      : `<circle cx="36" cy="70" r="4.5" fill="${acc}"/>
         <circle cx="52" cy="70" r="3.8" fill="${acc}" opacity="0.72"/>
         <circle cx="67" cy="70" r="3.1" fill="${acc}" opacity="0.48"/>
         <circle cx="80" cy="70" r="2.4" fill="${acc}" opacity="0.28"/>`;
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="13" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="102" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.18)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 22, ef.enabled, P, P.colored ? acc : P.red)}
        ${miniKnob(35, 38, 7, k0, P, acc)}
        ${miniKnob(60, 38, 7, k1, P, acc)}
        ${miniKnob(85, 38, 7, k2, P, acc)}
        ${graphic}
        ${stompButton(60, 102, P, 8.8)}
      </svg>
    `;
  }

  function renderReverb(ef, P) {
    const isSpring = /spring|tank/i.test(ef.algorithmName);
    const face = P.colored ? (isSpring ? "#223840" : "#124242") : P.s1;
    const acc = P.colored ? (isSpring ? "#fbbf24" : "#2dd4bf") : P.fg;
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5), k2 = normParam(ef, 2, 0.5);
    const graphic = isSpring
      ? `<path d="M30 70 L37 62 L44 78 L51 62 L58 78 L65 62 L72 78 L79 62 L86 70" fill="none" stroke="${acc}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`
      : `<circle cx="60" cy="70" r="3.5" fill="${acc}"/>
         <circle cx="60" cy="70" r="9.5" fill="none" stroke="${acc}" stroke-dasharray="2 2.5" stroke-width="1.4" opacity="0.8"/>
         <circle cx="60" cy="70" r="16" fill="none" stroke="${P.colored ? acc : P.mute}" stroke-dasharray="2 3" stroke-width="1.3" opacity="0.45"/>`;
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="13" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="102" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.18)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 22, ef.enabled, P, P.colored ? acc : P.red)}
        ${miniKnob(35, 38, 7, k0, P, acc)}
        ${miniKnob(60, 38, 7, k1, P, acc)}
        ${miniKnob(85, 38, 7, k2, P, acc)}
        ${graphic}
        ${stompButton(60, 102, P, 8.8)}
      </svg>
    `;
  }

  function renderMod(ef, P) {
    const n = ef.algorithmName.toLowerCase();
    const isPhaser = /phas|90/.test(n);
    const isFlanger = /flang|jet/.test(n);
    const face = P.colored ? (isPhaser ? "#b5420e" : (isFlanger ? "#511fa6" : "#075985")) : P.s1;
    const acc = P.colored ? (isPhaser ? "#fed7aa" : (isFlanger ? "#ddd6fe" : "#7dd3fc")) : P.fg;
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5);
    const knobs = isPhaser
      ? miniKnob(60, 44, 11.5, k0, P, acc)
      : miniKnob(42, 38, 7.6, k0, P, acc) + miniKnob(78, 38, 7.6, k1, P, acc);
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="13" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="102" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.18)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 22, ef.enabled, P, P.colored ? acc : P.red)}
        ${knobs}
        <path d="M30 70 Q45 56, 60 70 T90 70" fill="none" stroke="${acc}" stroke-width="1.7" stroke-linecap="round"/>
        <path d="M30 74 Q45 60, 60 74 T90 74" fill="none" stroke="${P.colored ? acc : P.mute}" opacity="0.45" stroke-width="1.3" stroke-linecap="round"/>
        ${stompButton(60, 102, P, 8.8)}
      </svg>
    `;
  }

  function renderEq(ef, P) {
    const face = P.colored ? "#143322" : P.s1;
    const acc = P.colored ? "#4ade80" : P.fg;
    const sliders = [0, 1, 2, 3, 4, 5].map((i) => {
      const x = 32 + i * 11.2;
      const v = normParam(ef, i, 0.5);
      const y = 76 - v * 36;
      return `
        <line x1="${x.toFixed(1)}" y1="36" x2="${x.toFixed(1)}" y2="78" stroke="${P.s3}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.4" fill="${acc}"/>
      `;
    }).join("");
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.18)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 23, ef.enabled, P, P.colored ? acc : P.red)}
        <line x1="28" y1="57" x2="92" y2="57" stroke="${P.s3}" stroke-dasharray="2 2"/>
        ${sliders}
        ${stompButton(60, 102, P, 8.8)}
      </svg>
    `;
  }

  function renderRocker(ef, isWah, P) {
    const face = P.colored ? (isWah ? "#3b1764" : "#263244") : P.s1;
    const baseFill = P.colored ? (isWah ? "#1d0b33" : "#111827") : (P.light ? "#D9D9D9" : "#07080C");
    const padFill = P.light ? "#262626" : "#090B10";
    const acc = P.colored ? (isWah ? "#c084fc" : "#cbd5e1") : P.fg;
    const pos = normParam(ef, 0, 0.5);
    const barY = (94 - pos * 58).toFixed(1);
    const ribs = [34, 41, 48, 55, 62, 69, 76, 83, 90]
      .map((y) => `<line x1="40" y1="${y}" x2="80" y2="${y}" stroke="${P.colored ? acc : (P.light ? "#6E6E6E" : P.s3)}" stroke-opacity="${P.colored ? 0.42 : 0.9}" stroke-width="2.2" stroke-linecap="round"/>`)
      .join("");
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <!-- Side jacks on lower base -->
        <rect x="14" y="48" width="6" height="14" rx="2" fill="${P.s3}"/>
        <rect x="100" y="48" width="6" height="14" rx="2" fill="${P.s3}"/>
        <!-- Cast metal base -->
        <path d="M22 24 Q22 14 32 14 L88 14 Q98 14 98 24 L100 116 Q100 128 88 128 L32 128 Q20 128 20 116 Z" fill="${baseFill}" stroke="${P.s3}" stroke-width="1.4"/>
        <!-- Lateral rocker hinge pins -->
        <rect x="16" y="92" width="7" height="12" rx="2.5" fill="${P.mute}" stroke="${P.s3}" stroke-width="1"/>
        <rect x="97" y="92" width="7" height="12" rx="2.5" fill="${P.mute}" stroke="${P.s3}" stroke-width="1"/>
        <!-- Tapered rocker treadle plate -->
        <path d="M31 12 L89 12 Q94 12 94 18 L91 114 Q91 122 83 122 L37 122 Q29 122 29 114 L26 18 Q26 12 31 12 Z" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.22)" : P.mute}" stroke-width="1.4"/>
        <!-- Rubber grip tread pad -->
        <path d="M36 27 L84 27 L82 98 Q82 102 78 102 L42 102 Q38 102 38 98 Z" fill="${padFill}" stroke="${P.s3}" stroke-width="1.1"/>
        ${ribs}
        <!-- Live pedal position gauge on right rim -->
        <line x1="87.5" y1="36" x2="87.5" y2="94" stroke="${P.s3}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="87.5" cy="${barY}" r="2.6" fill="${acc}"/>
        ${led(60, 19, ef.enabled, P, P.colored ? acc : P.red)}
        <text x="60" y="115" text-anchor="middle" font-family="Space Mono, monospace" font-size="8" font-weight="700" fill="${acc}" letter-spacing="1.6">${isWah ? "WAH" : "VOL"}</text>
      </svg>
    `;
  }

  function renderPre(ef, P) {
    const n = ef.algorithmName.toLowerCase();
    const isPitch = /pitch|oct|harmon|wham|detune|poly/.test(n);
    const isBoost = /boost|clean|ep|micro/.test(n);
    const face = P.colored ? (isPitch ? "#312e81" : (isBoost ? "#273347" : "#1e3a8a")) : P.s1;
    const acc = P.colored ? (isPitch ? "#a5b4fc" : (isBoost ? "#f8fafc" : "#60a5fa")) : P.fg;
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5);
    const graphic = isPitch
      ? `<path d="M40 76 L54 62 L66 74 L80 58" fill="none" stroke="${acc}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
      : (isBoost
        ? `<text x="60" y="75" text-anchor="middle" font-family="Space Mono, monospace" font-size="10" font-weight="700" fill="${acc}" letter-spacing="1">+DB</text>`
        : `<path d="M32 78 L54 66 L88 60" fill="none" stroke="${acc}" stroke-width="1.8" stroke-linecap="round"/><circle cx="54" cy="66" r="2.6" fill="${P.red}"/>`);
    const knobs = isBoost ? miniKnob(60, 44, 11.5, k0, P, acc) : miniKnob(42, 38, 7.6, k0, P, acc) + miniKnob(78, 38, 7.6, k1, P, acc);
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="13" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="102" y="54" width="5" height="14" rx="2" fill="${P.s3}"/>
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.18)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 22, ef.enabled, P, P.colored ? acc : P.red)}
        ${knobs}
        ${graphic}
        ${stompButton(60, 102, P, 8.8)}
      </svg>
    `;
  }

  function renderNr(ef, P) {
    const face = P.colored ? "#1e293b" : P.s1;
    const acc = P.colored ? "#38bdf8" : P.fg;
    const k0 = normParam(ef, 0, 0.4), k1 = normParam(ef, 1, 0.5);
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="18" y="12" width="84" height="114" rx="18" fill="${face}" stroke="${P.colored ? "rgba(255,255,255,0.18)" : P.s3}" stroke-width="1.5"/>
        ${led(60, 22, ef.enabled, P, P.colored ? acc : P.red)}
        ${miniKnob(44, 42, 8, k0, P, acc)}
        ${miniKnob(76, 42, 8, k1, P, acc)}
        <line x1="32" y1="72" x2="88" y2="72" stroke="${P.colored ? acc : P.red}" stroke-dasharray="2.5 2.5" stroke-width="1.2"/>
        <path d="M32 76 L50 76 L58 60 L68 76 L88 76" fill="none" stroke="${P.fg}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        ${stompButton(60, 102, P, 8.8)}
      </svg>
    `;
  }

  function renderNone(P) {
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="22" y="24" width="76" height="92" rx="16" fill="none" stroke="${P.s3}" stroke-dasharray="3 4" stroke-width="1.4"/>
        <text x="60" y="74" text-anchor="middle" font-family="Space Mono, monospace" font-size="9.5" fill="${P.mute}" letter-spacing="1.8">EMPTY</text>
      </svg>
    `;
  }

  const FAMILY_HEX = {
    PRE: "#3b82f6", WAH: "#a855f7", DST: "#f97316", AMP: "#ef4444",
    NR: "#0ea5e9", CAB: "#f59e0b", EQ: "#22c55e", MOD: "#06b6d4",
    DLY: "#6366f1", RVB: "#14b8a6", VOL: "#94a3b8", NAM: "#ec4899",
  };

  function familyGlyphSymbol(fam, col, bg) {
    switch (fam) {
      case "AMP":
        return `<rect x="26" y="34" width="68" height="44" rx="7" fill="none" stroke="${col}" stroke-width="2.4"/>
                <line x1="26" y1="58" x2="94" y2="58" stroke="${col}" stroke-width="1.6"/>
                <circle cx="38" cy="68" r="3" fill="${col}"/><circle cx="52" cy="68" r="3" fill="${col}"/>
                <circle cx="66" cy="68" r="3" fill="${col}"/><circle cx="80" cy="68" r="3" fill="${col}"/>
                <path d="M46 34 C46 27, 74 27, 74 34" fill="none" stroke="${col}" stroke-width="2.2"/>`;
      case "CAB":
        return `<rect x="28" y="30" width="64" height="52" rx="8" fill="none" stroke="${col}" stroke-width="2.2"/>
                <circle cx="46" cy="56" r="11" fill="none" stroke="${col}" stroke-width="2"/>
                <circle cx="46" cy="56" r="3.2" fill="${col}"/>
                <circle cx="74" cy="56" r="11" fill="none" stroke="${col}" stroke-width="2"/>
                <circle cx="74" cy="56" r="3.2" fill="${col}"/>`;
      case "NAM":
        return `<line x1="36" y1="42" x2="60" y2="34" stroke="${col}" stroke-width="1.8"/>
                <line x1="36" y1="42" x2="60" y2="56" stroke="${col}" stroke-width="1.8"/>
                <line x1="36" y1="68" x2="60" y2="56" stroke="${col}" stroke-width="1.8"/>
                <line x1="60" y1="34" x2="84" y2="50" stroke="${col}" stroke-width="1.8"/>
                <line x1="60" y1="56" x2="84" y2="50" stroke="${col}" stroke-width="1.8"/>
                <line x1="60" y1="56" x2="84" y2="68" stroke="${col}" stroke-width="1.8"/>
                <circle cx="36" cy="42" r="4" fill="${col}"/><circle cx="36" cy="68" r="4" fill="${col}"/>
                <circle cx="60" cy="34" r="4.5" fill="${col}"/><circle cx="60" cy="56" r="4.5" fill="${col}"/>
                <circle cx="84" cy="50" r="4" fill="${col}"/><circle cx="84" cy="68" r="4" fill="${col}"/>`;
      case "DST":
        return `<path d="M64 28 L42 58 L58 58 L54 84 L78 52 L62 52 Z" fill="${col}" stroke="${bg}" stroke-width="1.2" stroke-linejoin="round"/>`;
      case "DLY":
        return `<circle cx="36" cy="56" r="8" fill="${col}"/>
                <circle cx="56" cy="56" r="6.5" fill="${col}" opacity="0.72"/>
                <circle cx="73" cy="56" r="5" fill="${col}" opacity="0.48"/>
                <circle cx="87" cy="56" r="3.6" fill="${col}" opacity="0.28"/>`;
      case "RVB":
        return `<circle cx="60" cy="56" r="5" fill="${col}"/>
                <circle cx="60" cy="56" r="14" fill="none" stroke="${col}" stroke-width="2" opacity="0.8"/>
                <circle cx="60" cy="56" r="24" fill="none" stroke="${col}" stroke-dasharray="4 3" stroke-width="1.8" opacity="0.5"/>`;
      case "MOD":
        return `<path d="M26 56 Q43 32, 60 56 T94 56" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>
                <path d="M26 64 Q43 40, 60 64 T94 64" fill="none" stroke="${col}" stroke-width="1.8" opacity="0.45" stroke-linecap="round"/>`;
      case "EQ":
        return `<line x1="36" y1="34" x2="36" y2="78" stroke="${col}" stroke-width="2.2" opacity="0.45"/>
                <line x1="52" y1="34" x2="52" y2="78" stroke="${col}" stroke-width="2.2" opacity="0.45"/>
                <line x1="68" y1="34" x2="68" y2="78" stroke="${col}" stroke-width="2.2" opacity="0.45"/>
                <line x1="84" y1="34" x2="84" y2="78" stroke="${col}" stroke-width="2.2" opacity="0.45"/>
                <rect x="31" y="46" width="10" height="7" rx="2" fill="${col}"/>
                <rect x="47" y="60" width="10" height="7" rx="2" fill="${col}"/>
                <rect x="63" y="40" width="10" height="7" rx="2" fill="${col}"/>
                <rect x="79" y="54" width="10" height="7" rx="2" fill="${col}"/>`;
      case "WAH":
      case "VOL":
        return `<path d="M28 76 L92 76" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>
                <path d="M30 68 L88 44 L90 52 L32 74 Z" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>
                <circle cx="34" cy="73" r="4" fill="${bg}" stroke="${col}" stroke-width="2"/>
                <line x1="48" y1="60" x2="78" y2="48" stroke="${col}" stroke-dasharray="3 3" stroke-width="1.6" opacity="0.7"/>
                <text x="60" y="34" text-anchor="middle" font-family="Space Mono, monospace" font-size="10" font-weight="700" fill="${col}">${fam}</text>`;
      case "NR":
        return `<line x1="26" y1="64" x2="94" y2="64" stroke="${col}" stroke-dasharray="3 3" stroke-width="1.6" opacity="0.6"/>
                <path d="M26 68 L48 68 L58 36 L68 68 L94 68" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
      default: // PRE
        return `<path d="M30 74 L56 54 L90 44" fill="none" stroke="${col}" stroke-width="2.8" stroke-linecap="round"/>
                <circle cx="56" cy="54" r="4.5" fill="${col}"/>`;
    }
  }

  function renderHelixFlat(ef) {
    const col = FAMILY_HEX[ef.familyName] || "#f97316";
    const plate = esc(ef.algorithmName.slice(0, 11).toUpperCase());
    const bg = "#14161c";
    const stroke = ef.enabled ? col : "#333947";
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="10" y="10" width="100" height="118" rx="12" fill="${bg}" stroke="${stroke}" stroke-width="2"/>
        <rect x="10" y="10" width="100" height="10" rx="5" fill="${ef.enabled ? col : "#2a303d"}"/>
        <rect x="10" y="15" width="100" height="5" fill="${ef.enabled ? col : "#2a303d"}"/>
        ${familyGlyphSymbol(ef.familyName, ef.enabled ? col : "#6b7280", bg)}
        <rect x="18" y="96" width="84" height="22" rx="6" fill="#0c0e13" stroke="#262c38" stroke-width="1"/>
        <text x="60" y="110.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="7.2" font-weight="700" fill="${ef.enabled ? "#f8fafc" : "#64748b"}" letter-spacing="0.4">${plate}</text>
      </svg>
    `;
  }

  function renderBlueprint(ef) {
    const col = FAMILY_HEX[ef.familyName] || "#38bdf8";
    const plate = esc(ef.algorithmName.slice(0, 11).toUpperCase());
    const ink = ef.enabled ? col : "#64748b";
    let dots = "";
    for (let x = 22; x <= 98; x += 19) {
      for (let y = 24; y <= 104; y += 20) {
        dots += `<circle cx="${x}" cy="${y}" r="0.9" fill="${ink}" opacity="0.22"/>`;
      }
    }
    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <rect x="12" y="10" width="96" height="118" rx="8" fill="none" stroke="${ink}" stroke-dasharray="4 3" stroke-width="1.5"/>
        <path d="M12 22 L24 22 M12 116 L24 116 M96 22 L108 22 M96 116 L108 116" stroke="${ink}" stroke-width="1.2" opacity="0.55"/>
        ${dots}
        ${familyGlyphSymbol(ef.familyName, ink, "none")}
        <line x1="20" y1="94" x2="100" y2="94" stroke="${ink}" stroke-width="1" opacity="0.45"/>
        <text x="60" y="108" text-anchor="middle" font-family="Space Mono, monospace" font-size="7.2" font-weight="700" fill="${ink}" letter-spacing="0.6">${plate}</text>
        <text x="60" y="121" text-anchor="middle" font-family="Space Mono, monospace" font-size="6" fill="${ink}" opacity="0.65">${ef.enabled ? "ACTIVE" : "BYPASS"}</text>
      </svg>
    `;
  }

  let _uidSeq = 0;

  function renderRealistic(ef, light = false) {
    const P = themePalette(light ? "mono-light" : "color-dark");
    const uid = `r_${light ? "l_" : ""}${ef.familyName || "X"}_${++_uidSeq}`;
    const k0 = normParam(ef, 0, 0.5), k1 = normParam(ef, 1, 0.5), k2 = normParam(ef, 2, 0.5);
    const col = FAMILY_HEX[ef.familyName] || "#f97316";
    const plate = esc(ef.algorithmName.slice(0, 11).toUpperCase());

    const stripPrefix = (s) => String(s || "").replace(/^(?:IR|NAM|SnapTone)\s*\d+\s*[·:\-_]?\s*/i, "").trim();
    const isEmptySlot = (s) => !s || /^(vac[ií]o|empty|none|---|\d+)$/i.test(s);
    const normModelText = (raw) => String(raw || "").replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

    const matchAmpByName = (raw) => {
      const n = normModelText(raw);
      if (!n) return null;
      const base = {
        badge: _shortPlate(stripPrefix(raw) || raw, 9), tolexTop: "#2b2f3a", tolexBot: "#0c0e14",
        grille: "#11141c", panelTop: "#334155", panelBot: "#1a1d24",
        accent: "#f87171", jewel: "#ef4444", knobCol: "#111318", ptrCol: "#ffffff",
        pattern: "mesh", eq5: false, leds4: false, glow: "#f59e0b",
      };
      // ==================== GP FORGE (NEURAL-STYLE REAL HARDWARE AMP SKINS) ====================
      if (/gp\s*-\s*fortin|fortin\s*nameless|nameless/.test(n))
        return { ...base, badge: "NAMELESS", realModel: "Fortin Nameless Suite X", tolexTop: "#16171d", tolexBot: "#07080a", grille: "#180a0d", panelTop: "#22242c", panelBot: "#0d0e12", accent: "#ef4444", jewel: "#ef4444", knobCol: "#111318", ptrCol: "#ef4444", pattern: "bars", glow: "#ef4444" };
      if (/gp\s*nts\s*clean|nts\s*cl/.test(n))
        return { ...base, badge: "NTS CLN", realModel: "Fortin NTS (Clean)", tolexTop: "#262a33", tolexBot: "#0d0f14", grille: "#171a21", panelTop: "#d4dce6", panelBot: "#7e8a9c", accent: "#7dd3fc", jewel: "#38bdf8", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "mesh", glow: "#38bdf8" };
      if (/gp\s*nts\b|fortin\s*nts/.test(n))
        return { ...base, badge: "FORT NTS", realModel: "Fortin NTS (High-Gain)", tolexTop: "#17181d", tolexBot: "#070709", grille: "#282b33", panelTop: "#25272e", panelBot: "#0f1014", accent: "#f87171", jewel: "#ef4444", knobCol: "#d4d4d8", ptrCol: "#111", pattern: "treadplate", glow: "#ef4444" };
      if (/gp\s*petrucci|jp-?2c/.test(n))
        return { ...base, badge: "JP-2C", realModel: "Mesa/Boogie JP-2C (Petrucci)", tolexTop: "#1b1e27", tolexBot: "#090b10", grille: "#13161f", panelTop: "#272b36", panelBot: "#101218", accent: "#38bdf8", jewel: "#38bdf8", knobCol: "#111318", ptrCol: "#38bdf8", eq5: true, pattern: "mesh", glow: "#38bdf8" };
      if (/gp\s*gojira\s*rust|gojira\s*rust/.test(n))
        return { ...base, badge: "5150 RST", realModel: "EVH 5150 III 'Rust' (Gojira)", tolexTop: "#6b3320", tolexBot: "#2c1209", grille: "#241510", panelTop: "#7c4328", panelBot: "#3a1d10", accent: "#fb923c", jewel: "#f97316", knobCol: "#f5efe6", ptrCol: "#1c120d", pattern: "stripes", glow: "#f97316" };
      if (/gp\s*gojira|gojira\s*hot/.test(n))
        return { ...base, badge: "5150 HOT", realModel: "EVH 5150 III 'Hot' (Gojira)", tolexTop: "#1e171b", tolexBot: "#090709", grille: "#1f0c10", panelTop: "#4a141b", panelBot: "#1c070a", accent: "#f87171", jewel: "#ef4444", knobCol: "#f8fafc", ptrCol: "#111", pattern: "stripes", glow: "#ef4444" };
      if (/gp\s*asato\s*3/.test(n))
        return { ...base, badge: "ASATO 3", realModel: "Bogner/Soldano (Asato Amp 3)", tolexTop: "#1f2a44", tolexBot: "#0b1120", grille: "#151d30", panelTop: "#d4dce6", panelBot: "#7a869a", accent: "#60a5fa", jewel: "#38bdf8", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "mesh", glow: "#38bdf8" };
      if (/gp\s*asato\s*2/.test(n))
        return { ...base, badge: "ASATO 2", realModel: "Boutique Crunch (Asato Amp 2)", tolexTop: "#541e29", tolexBot: "#240a10", grille: "#9c8258", panelTop: "#cfa95a", panelBot: "#876929", accent: "#fde047", jewel: "#f59e0b", knobCol: "#faf5eb", ptrCol: "#18181b", pattern: "tweed", glow: "#f59e0b" };
      if (/gp\s*asato\b/.test(n))
        return { ...base, badge: "ASATO CL", realModel: "Morgan Clean (Asato Amp 1)", tolexTop: "#dfd1b7", tolexBot: "#9e8b6a", grille: "#574128", panelTop: "#422e1b", panelBot: "#1f140b", accent: "#fbbf24", jewel: "#fbbf24", knobCol: "#faf5eb", ptrCol: "#1c140c", pattern: "tweed", glow: "#d9a05b" };
      if (/gp\s*henson\s*pink/.test(n))
        return { ...base, badge: "PINK AMP", realModel: "Tim Henson 'Pink' (Mod JCM800)", tolexTop: "#ec8aad", tolexBot: "#9d3962", grille: "#c9a57e", panelTop: "#e6c675", panelBot: "#a88332", accent: "#fbcfe8", jewel: "#f472b6", knobCol: "#fffdf8", ptrCol: "#3b1224", pattern: "diamond", glow: "#f472b6" };
      if (/gp\s*henson\s*cherub/.test(n))
        return { ...base, badge: "CHERUBS", realModel: "Tim Henson 'Cherubs' Crunch", tolexTop: "#efe6d6", tolexBot: "#b2a186", grille: "#614c33", panelTop: "#d8b468", panelBot: "#91702d", accent: "#fde68a", jewel: "#fbbf24", knobCol: "#261e16", ptrCol: "#fffdf7", pattern: "diamond", glow: "#eab308" };
      if (/gp\s*henson\s*rose/.test(n))
        return { ...base, badge: "ROSES", realModel: "Tim Henson 'Roses' Acoustic/Clean", tolexTop: "#641a32", tolexBot: "#2a0915", grille: "#3d1423", panelTop: "#d69ca5", panelBot: "#8a4854", accent: "#fda4af", jewel: "#fb7185", knobCol: "#fffaf5", ptrCol: "#3b0d1b", pattern: "diamond", glow: "#fb7185" };
      if (/gp\s*plini/.test(n))
        return { ...base, badge: "PLINI CL", realModel: "Roland JC / Friedman (Plini)", tolexTop: "#242934", tolexBot: "#0d1016", grille: "#2e3545", panelTop: "#e2e8f0", panelBot: "#94a3b8", accent: "#38bdf8", jewel: "#38bdf8", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "silver", glow: "#38bdf8" };
      if (/gp\s*ac20|morgan\s*ac20/.test(n))
        return { ...base, badge: "AC20 DLX", realModel: "Morgan AC20 Deluxe", tolexTop: "#243a40", tolexBot: "#0f1b1f", grille: "#7e735f", panelTop: "#dce2ea", panelBot: "#8c96a6", accent: "#fbbf24", jewel: "#f59e0b", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "diamond", glow: "#2dd4bf" };
      if (/gp\s*nolly/.test(n))
        return { ...base, badge: "NOLLY 51", realModel: "Peavey 5150 Block Letter (Nolly)", tolexTop: "#1b1f27", tolexBot: "#090b0f", grille: "#141821", panelTop: "#363c48", panelBot: "#181b22", accent: "#22d3ee", jewel: "#22d3ee", knobCol: "#f8fafc", ptrCol: "#111", pattern: "mesh", glow: "#22d3ee" };
      if (/gp\s*soldano/.test(n))
        return { ...base, badge: "SLO-100", realModel: "Soldano SLO-100 X", tolexTop: "#6d28d9", tolexBot: "#2e1065", grille: "#1b102c", panelTop: "#e2e8f0", panelBot: "#94a3b8", accent: "#d8b4fe", jewel: "#c084fc", knobCol: "#ffffff", ptrCol: "#111", pattern: "mesh", glow: "#a855f7" };
      if (/gp\s*abasi\s*clean/.test(n))
        return { ...base, badge: "ABASI CL", realModel: "Archetype: Abasi (Clean)", tolexTop: "#342d23", tolexBot: "#14110d", grille: "#54452d", panelTop: "#d4c096", panelBot: "#8b7750", accent: "#34d399", jewel: "#34d399", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "tweed", glow: "#34d399" };
      if (/gp\s*abasi\s*rhythm/.test(n))
        return { ...base, badge: "ABASI RH", realModel: "Archetype: Abasi (Rhythm)", tolexTop: "#27211d", tolexBot: "#0d0b09", grille: "#241914", panelTop: "#4b3326", panelBot: "#1f140e", accent: "#fb923c", jewel: "#f97316", knobCol: "#f8fafc", ptrCol: "#111", pattern: "bars", glow: "#f97316" };
      if (/gp\s*abasi\s*lead/.test(n))
        return { ...base, badge: "ABASI LD", realModel: "Archetype: Abasi (Lead)", tolexTop: "#231c30", tolexBot: "#0b0812", grille: "#171222", panelTop: "#383152", panelBot: "#181426", accent: "#facc15", jewel: "#facc15", knobCol: "#f8fafc", ptrCol: "#111", pattern: "mesh", glow: "#a78bfa" };
      if (/gp\s*misha\s*clean/.test(n))
        return { ...base, badge: "MISHA CL", realModel: "Peavey Invective Clean (Misha)", tolexTop: "#1f2e45", tolexBot: "#0b1220", grille: "#27374f", panelTop: "#d4dde8", panelBot: "#7d8da3", accent: "#38bdf8", jewel: "#38bdf8", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "silver", glow: "#38bdf8" };
      if (/gp\s*misha\s*rhythm/.test(n))
        return { ...base, badge: "INVECTV", realModel: "Peavey Invective Rhythm (Misha)", tolexTop: "#191c24", tolexBot: "#08090d", grille: "#121722", panelTop: "#293040", panelBot: "#11151f", accent: "#60a5fa", jewel: "#3b82f6", knobCol: "#f8fafc", ptrCol: "#111", pattern: "stripes", glow: "#3b82f6" };
      if (/gp\s*misha\s*lead/.test(n))
        return { ...base, badge: "MISHA LD", realModel: "Peavey Invective Lead (Misha)", tolexTop: "#28151d", tolexBot: "#0c0609", grille: "#291018", panelTop: "#4f1a27", panelBot: "#1e090f", accent: "#fb7185", jewel: "#f43f5e", knobCol: "#f8fafc", ptrCol: "#111", pattern: "bars", glow: "#f43f5e" };
      if (/gp\s*mgf/.test(n))
        return { ...base, badge: "FORT CALI", realModel: "Fortin Cali High-Gain (GPF)", tolexTop: "#242922", tolexBot: "#0c0e0b", grille: "#181c16", panelTop: "#3d4539", panelBot: "#1a1e18", accent: "#fbbf24", jewel: "#fbbf24", knobCol: "#111318", ptrCol: "#fbbf24", pattern: "mesh", glow: "#eab308" };
      if (/octopus|parallax/.test(n))
        return { ...base, badge: "PARALLAX", realModel: "Neural DSP Parallax X (Bass)", tolexTop: "#25193d", tolexBot: "#0c0816", grille: "#181029", panelTop: "#42246b", panelBot: "#1b0e2e", accent: "#22d3ee", jewel: "#22d3ee", knobCol: "#14101f", ptrCol: "#22d3ee", eq5: true, pattern: "mesh", glow: "#a855f7" };

      // ==================== VALETON GP-200 OFFICIAL MANUAL AMP MODELS + NAM REAL-WORLD AMP RECOGNITION ====================
      if (/bellman|bassman|5f6|\b59\b/.test(n))
        return { ...base, badge: "59 BASSMN", realModel: /59b/.test(n) ? "Fender '59 Bassman (Bright)" : "Fender '59 Bassman (Normal)", tolexTop: "#c8964b", tolexBot: "#7c5620", grille: "#6b4722", panelTop: "#e2e8f0", panelBot: "#94a3b8", accent: "#fde047", knobCol: "#18181b", pattern: "tweed", glow: "#c8964b" };
      if (/tweedy|tweed|champ|5e3|5f1/.test(n))
        return { ...base, badge: /champ|5f1/.test(n) ? "CHAMP" : "TWD DLX", realModel: /champ|5f1/.test(n) ? "Fender Tweed Champ" : "Fender Tweed Deluxe", tolexTop: "#c8964b", tolexBot: "#7c5620", grille: "#6b4722", panelTop: "#e2e8f0", panelBot: "#94a3b8", accent: "#fde047", knobCol: "#18181b", pattern: "tweed", glow: "#c8964b" };
      if (/silver\s?twin|silverface/.test(n))
        return { ...base, badge: "SF TWIN", realModel: "Fender Silverface Twin Reverb", tolexTop: "#252932", tolexBot: "#0e1015", grille: "#334155", panelTop: "#e2e8f0", panelBot: "#cbd5e1", accent: "#38bdf8", jewel: "#38bdf8", pattern: "silver", glow: "#38bdf8" };
      if (/dark\s?twin|dark\s?dlx|dark\s?vib|fender|twin\s?rev|\btwin\b|deluxe|drri|princeton|blackface|vibro|super\s?rev|hot\s?rod|blues\s?jr|blues\s?junior|pro\s?junior|showman|bandmaster|ab763|6g16/.test(n)) {
        const isDlx = /dlx|deluxe|drri/.test(n);
        const isPrinc = /princ/.test(n);
        const isVib = /vib|6g16/.test(n);
        const isSuper = /super\s?rev/.test(n);
        const isHr = /hot\s?rod|blues\s?j/.test(n);
        return {
          ...base,
          badge: isDlx ? "DLX REV" : (isPrinc ? "PRINCETN" : (isVib ? "63 VIBRO" : (isSuper ? "SUP REV" : (isHr ? "HOT ROD" : "65 TWIN")))),
          realModel: isDlx ? "Fender Deluxe Reverb" : (isPrinc ? "Fender Princeton Reverb" : (isVib ? "Fender '63 Vibroverb" : (isSuper ? "Fender Super Reverb" : (isHr ? "Fender Hot Rod / Blues Jr" : "Fender '65 Twin Reverb")))),
          tolexTop: "#22252e", tolexBot: "#0b0d12", grille: "#2c3340", panelTop: "#18181b", panelBot: "#09090b", accent: "#38bdf8", pattern: "silver", glow: "#38bdf8",
        };
      }
      if (/supdual|supro|black\s?mag/.test(n))
        return { ...base, badge: /od/.test(n) ? "SUPRO OD" : (/cl/.test(n) ? "SUPRO CL" : "SUPRO"), realModel: /od/.test(n) ? "Supro Dual-Tone 1624T (Drive)" : (/cl/.test(n) ? "Supro Dual-Tone 1624T (Clean)" : "Supro Dual-Tone 1624T"), tolexTop: "#1e3a5f", tolexBot: "#0f1e36", grille: "#d6ccb8", panelTop: "#1e293b", panelBot: "#0f172a", accent: "#fbbf24", pattern: "tweed", glow: "#fbbf24" };
      if (/foxy\s?bass|ac\s?100/.test(n))
        return { ...base, badge: "AC-100 B", realModel: "Vox AC-100 Bass Amp", tolexTop: "#331e24", tolexBot: "#140b0e", grille: "#4a232a", panelTop: "#7f1d1d", panelBot: "#450a0a", accent: "#fca5a5", knobCol: "#fef3c7", ptrCol: "#18181b", pattern: "diamond", glow: "#b91c1c" };
      if (/foxy|\bvox\b|ac\s?30|ac\s?15|ac\s?10|ac\s?4|top\s?boost|tb30/.test(n)) {
        const is15 = /15/.test(n);
        const isN = /30n/.test(n);
        return {
          ...base,
          badge: is15 ? "VOX AC15" : (isN ? "VOX AC30" : "AC30 TB"),
          realModel: is15 ? "Vox AC15 Top Boost" : (isN ? "Vox AC30HW (Normal)" : "Vox AC30HW (Top Boost)"),
          tolexTop: "#3b2328", tolexBot: "#180d10", grille: "#4a232a", panelTop: "#7f1d1d", panelBot: "#450a0a", accent: "#fca5a5", knobCol: "#fef3c7", ptrCol: "#18181b", pattern: "diamond", glow: "#b91c1c",
        };
      }
      if (/j\s?120|jc\s?120|jc\s?40|roland|jazz\s?chorus/.test(n))
        return { ...base, badge: "JC-120", realModel: "Roland JC-120 Jazz Chorus", tolexTop: "#1f242d", tolexBot: "#0b0d12", grille: "#141820", panelTop: "#cbd5e1", panelBot: "#64748b", accent: "#38bdf8", jewel: "#38bdf8", pattern: "silver", glow: "#38bdf8" };
      if (/matchless|\bmatch\b|dc\s?30|ch\s?30|hc\s?30|\bc30\b|clubman|chieftain|spitfire/.test(n))
        return { ...base, badge: /dc\s?30|\bc30\b/.test(n) ? "DC-30" : "CHIEFTN", realModel: /dc\s?30|\bc30\b/.test(n) ? "Matchless DC-30" : (/od/.test(n) ? "Matchless Chieftain 212 (Drive)" : "Matchless Chieftain 212 (Clean)"), tolexTop: "#2e2b33", tolexBot: "#121016", grille: "#38322c", panelTop: "#d6c7a9", panelBot: "#9e8d6d", accent: "#f59e0b", jewel: "#f59e0b", knobCol: "#18181b", pattern: "diamond", glow: "#f59e0b" };
      if (/l\s?star|lone\s?star/.test(n))
        return { ...base, badge: "LONE STR", realModel: /od/.test(n) ? "Mesa/Boogie Lone Star (Ch 2)" : "Mesa/Boogie Lone Star (Ch 1)", tolexTop: "#1d3557", tolexBot: "#0d1b2a", grille: "#bfa67a", panelTop: "#e2e8f0", panelBot: "#94a3b8", accent: "#60a5fa", jewel: "#3b82f6", pattern: "tweed", glow: "#38bdf8" };
      if (/bogsv|shiva/.test(n))
        return { ...base, badge: "SHIVA", realModel: /od/.test(n) ? "Bogner Shiva 20th Anniv. (Ch 2)" : "Bogner Shiva 20th Anniv. (Ch 1)", tolexTop: "#262421", tolexBot: "#0f0e0d", grille: "#c2b296", panelTop: "#1f1d1b", panelBot: "#0c0b0a", accent: "#fbbf24", knobCol: "#f8fafc", ptrCol: "#111", pattern: "tweed", glow: "#fbbf24" };
      if (/bog\s?blue|ecstasy\s?blue|xtc\s?bl/.test(n))
        return { ...base, badge: "XTC BLUE", realModel: /bluem/.test(n) ? "Bogner Ecstasy Blue (Modern)" : "Bogner Ecstasy Blue (Vintage)", tolexTop: "#232733", tolexBot: "#0c0e14", grille: "#181c26", panelTop: "#1e3a8a", panelBot: "#0f172a", accent: "#60a5fa", jewel: "#3b82f6", knobCol: "#f8fafc", ptrCol: "#111", pattern: "mesh", glow: "#38bdf8" };
      if (/bog\s?red|ecstasy|xtc|bogner|uberschall|\buber\b|helios|atma/.test(n))
        return { ...base, badge: /uber/.test(n) ? "UBERSCHL" : "XTC RED", realModel: /uber/.test(n) ? "Bogner Überschall" : (/redm/.test(n) ? "Bogner Ecstasy Red (Modern)" : "Bogner Ecstasy Red (Vintage)"), tolexTop: "#2d1b20", tolexBot: "#0f090b", grille: "#1f1215", panelTop: "#7f1d1d", panelBot: "#3b0a0a", accent: "#f87171", jewel: "#ef4444", knobCol: "#f8fafc", ptrCol: "#111", pattern: "mesh", glow: "#ef4444" };
      if (/z38|dr\s?z|\bmaz\b|z\s?wreck|carmen\s?ghia/.test(n))
        return { ...base, badge: "MAZ 38", realModel: /od/.test(n) ? "Dr. Z Maz 38 Sr. (Drive)" : "Dr. Z Maz 38 Sr. (Clean)", tolexTop: "#6b1d2f", tolexBot: "#300a13", grille: "#a8987e", panelTop: "#18181b", panelBot: "#09090b", accent: "#fda4af", knobCol: "#f8fafc", ptrCol: "#111", pattern: "tweed", glow: "#ef4444" };
      if (/knights|pendragon|grindrod/.test(n))
        return { ...base, badge: "PENDRGN", realModel: /od/.test(n) ? "Grindrod Pendragon PG20C (Drive)" : (/\+/.test(n) ? "Grindrod Pendragon PG20C (Bright)" : "Grindrod Pendragon PG20C (Clean)"), tolexTop: "#1e222b", tolexBot: "#090b0f", grille: "#202530", panelTop: "#1e3a5f", panelBot: "#0f1e36", accent: "#93c5fd", pattern: "mesh", glow: "#60a5fa" };
      if (/hiwatt|dr103|dr504|custom\s?100/.test(n))
        return { ...base, badge: "HIWATT", realModel: "Hiwatt DR103 Custom 100", tolexTop: "#1e222b", tolexBot: "#090b0f", grille: "#202530", panelTop: "#1e3a5f", panelBot: "#0f1e36", accent: "#93c5fd", pattern: "mesh", glow: "#60a5fa" };
      if (/bad\s?kt|bad\s?cat|hot\s?cat/.test(n))
        return { ...base, badge: "HOT CAT", realModel: /od/.test(n) ? "Bad Cat Hot Cat 30 (Drive)" : "Bad Cat Hot Cat 30 (Clean)", tolexTop: "#1c1c21", tolexBot: "#09090b", grille: "#15151a", panelTop: "#18181b", panelBot: "#09090b", accent: "#facc15", jewel: "#facc15", pattern: "mesh", glow: "#facc15" };
      if (/solo\s?100|soldano|\bslo\b|slo\s?100|slo\s?30|avenger/.test(n))
        return { ...base, badge: /30/.test(n) ? "SLO-30" : "SLO-100", realModel: /cl/.test(n) ? "Soldano SLO-100 (Clean)" : (/od/.test(n) ? "Soldano SLO-100 (Crunch)" : "Soldano SLO-100 (Lead)"), tolexTop: "#581c87", tolexBot: "#2e1065", grille: "#1a1026", panelTop: "#cbd5e1", panelBot: "#64748b", accent: "#d8b4fe", jewel: "#a855f7", knobCol: "#ffffff", ptrCol: "#111", pattern: "mesh", glow: "#a855f7" };
      if (/mess\s?2c|mess\s?4|mark\s?(ii|iii|iv|v|2|3|4|5)\b|iic|jp\s?2c/.test(n))
        return { ...base, badge: /2c|ii\b|iic/.test(n) ? "MK IIC+" : (/mark\s?(v|5)\b/.test(n) ? "MARK V" : "MARK IV"), realModel: /2c|ii\b|iic/.test(n) ? "Mesa/Boogie Mark IIC+" : (/mark\s?(v|5)\b/.test(n) ? "Mesa/Boogie Mark V" : "Mesa/Boogie Mark IV (Lead)"), tolexTop: "#1c1e24", tolexBot: "#090a0d", grille: "#14161b", panelTop: "#27272a", panelBot: "#09090b", accent: "#38bdf8", eq5: true, pattern: "mesh", glow: "#38bdf8" };
      if (/^uk |marshall|jcm|plexi|jtm|jmp|jubilee|dsl|jvm|1959|1987|2203|2204|2555|\bafd\b|super\s?lead/.test(n)) {
        const b = /800|2203|2204/.test(n) ? "JCM800" : (/900/.test(n) ? "JCM900" : (/jvm/.test(n) ? "JVM410" : (/dsl/.test(n) ? "DSL100" : (/jubilee|2555/.test(n) ? "JUBILEE" : (/50|jmp/.test(n) ? "JMP 50" : (/plexi|slp|1959|super\s?lead/.test(n) ? "1959HW" : (/jtm|45/.test(n) ? "JTM45" : "MARSH")))))));
        const rm = /800|2203|2204/.test(n) ? "Marshall JCM800 2203" : (/900/.test(n) ? "Marshall JCM900 Hi-Gain" : (/jvm/.test(n) ? "Marshall JVM410H" : (/dsl/.test(n) ? "Marshall DSL100" : (/jubilee|2555/.test(n) ? "Marshall Silver Jubilee" : (/50|jmp/.test(n) ? "Marshall JMP 50" : (/plexi|slp|1959|super\s?lead/.test(n) ? "Marshall 1959HW Plexi" : (/jtm|45/.test(n) ? "Marshall JTM45" : "Marshall Classic Head")))))));
        return { ...base, badge: b, realModel: rm, tolexTop: "#1f2229", tolexBot: "#0a0c10", grille: "#14161c", panelTop: "#e6be53", panelBot: "#9e7a22", accent: "#facc15", knobCol: "#18181b", ptrCol: "#facc15", pattern: "mesh", glow: "#facc15" };
      }
      if (/snaptone/.test(n))
        return { ...base, badge: "SNAPTONE", realModel: "Valeton SnapTone Neural", tolexTop: "#251c3d", tolexBot: "#0d0a1a", grille: "#18122b", panelTop: "#362a5c", panelBot: "#1a1430", accent: "#c084fc", jewel: "#a855f7", knobCol: "#111318", ptrCol: "#e9d5ff", pattern: "mesh", glow: "#a855f7" };
      if (/flagman|friedman|be\s?100|be\s?50|\bhbe\b|dirty\s?shirley|smallbox|twin\s?sister|pink\s?taco|butterslax|\brunt\b|jj\s?100/.test(n))
        return { ...base, badge: /\+|hbe/.test(n) ? "HBE-100" : (/shirley/.test(n) ? "SHIRLEY" : "BE-100"), realModel: /\+|hbe/.test(n) ? "Friedman BE-100 (HBE)" : (/shirley/.test(n) ? "Friedman Dirty Shirley" : "Friedman BE-100 (BE)"), tolexTop: "#1a1c22", tolexBot: "#090a0d", grille: "#121318", panelTop: "#27272a", panelBot: "#18181b", accent: "#f59e0b", knobCol: "#f8fafc", ptrCol: "#111", pattern: "mesh", glow: "#f59e0b" };
      if (/mess\s?bass|bass\s?400/.test(n))
        return { ...base, badge: "BASS 400", realModel: "Mesa/Boogie Bass 400", tolexTop: "#22242b", tolexBot: "#0b0c10", grille: "#3f4450", panelTop: "#71717a", panelBot: "#27272a", accent: "#ef4444", knobCol: "#d4d4d8", ptrCol: "#111", pattern: "treadplate", glow: "#ef4444" };
      if (/mess\s?dual|dual\s?rec|triple\s?rec|mesa|recto|rectifier|boogie|badlander|roadster|stiletto|tremoverb/.test(n))
        return { ...base, badge: /triple/.test(n) ? "TRPL REC" : (/badlander/.test(n) ? "BADLNDR" : "DUAL REC"), realModel: /dualv/.test(n) ? "Mesa Dual Rectifier (Vintage)" : (/triple/.test(n) ? "Mesa Triple Rectifier" : "Mesa Dual Rectifier (Modern)"), tolexTop: "#22242b", tolexBot: "#0b0c10", grille: "#3f4450", panelTop: "#71717a", panelBot: "#27272a", accent: "#ef4444", knobCol: "#d4d4d8", ptrCol: "#111", pattern: "treadplate", glow: "#ef4444" };
      if (/juice|orange|rockerverb|\bad\s?30\b|terror|\bor\s?(120|100|50|15)\b|\bth\s?30\b|thunderverb|dual\s?dark/.test(n))
        return { ...base, badge: /30/.test(n) ? "AD30" : (/terror/.test(n) ? "TERROR" : "ROCKRVB"), realModel: /30/.test(n) ? "Orange AD30 (Dirty)" : (/terror/.test(n) ? "Orange Terror" : "Orange Rockerverb 100"), tolexTop: "#f97316", tolexBot: "#9a3412", grille: "#7c4d21", panelTop: "#f8fafc", panelBot: "#cbd5e1", accent: "#fb923c", knobCol: "#18181b", pattern: "tweed", glow: "#f97316" };
      if (/ev\s?51|evh|5150|5153|6505|6534|peavey|invective|\bxxx\b|\bjsx\b/.test(n))
        return { ...base, badge: /6505|6534/.test(n) ? "6505" : (/5153|iii/.test(n) ? "5150 III" : (/invective/.test(n) ? "INVECTV" : "5150")), realModel: /6505|6534/.test(n) ? "Peavey 6505 (Lead)" : (/5153|iii/.test(n) ? "EVH 5150 III" : "Peavey 5150 (Lead)"), tolexTop: "#f1f5f9", tolexBot: "#94a3b8", grille: "#0f172a", panelTop: "#18181b", panelBot: "#09090b", accent: "#38bdf8", jewel: "#38bdf8", knobCol: "#ffffff", ptrCol: "#111", pattern: "stripes", glow: "#38bdf8" };
      if (/eagle|power\s?ld|engl|savage|powerball|fireball|invader|blackmore|ironball|e530/.test(n))
        return { ...base, badge: /power/.test(n) ? "PWRBALL" : (/fire/.test(n) ? "FIREBAL" : "SAVAGE"), realModel: /power/.test(n) ? "ENGL Powerball II (Ch 4)" : (/fire/.test(n) ? "ENGL Fireball" : "ENGL Savage 120"), tolexTop: "#181a20", tolexBot: "#07080b", grille: "#2a0d10", panelTop: "#27272a", panelBot: "#09090b", accent: "#ef4444", jewel: "#ef4444", pattern: "bars", glow: "#ef4444" };
      if (/dizz|diezel|vh4|vh2|herbert|hagen|einstein|d\s?moll/.test(n))
        return { ...base, badge: /herb/.test(n) ? "HERBERT" : (/hagen/.test(n) ? "HAGEN" : "VH4"), realModel: /herb/.test(n) ? "Diezel Herbert" : (/hagen/.test(n) ? "Diezel Hagen" : "Diezel VH4"), tolexTop: "#181a20", tolexBot: "#07080b", grille: "#14161c", panelTop: "#cbd5e1", panelBot: "#64748b", accent: "#38bdf8", jewel: "#38bdf8", leds4: true, pattern: "mesh", glow: "#38bdf8" };
      if (/revv|generator|g120|g100|g20|d20/.test(n))
        return { ...base, badge: /g20/.test(n) ? "REVV G20" : (/d20/.test(n) ? "REVV D20" : "REVV 120"), realModel: /g20/.test(n) ? "Revv G20" : (/d20/.test(n) ? "Revv D20" : "Revv Generator 120"), tolexTop: "#191724", tolexBot: "#08070d", grille: "#23122d", panelTop: "#272238", panelBot: "#0f0d18", accent: "#c084fc", jewel: "#ef4444", knobCol: "#e2e8f0", ptrCol: "#111", leds4: true, pattern: "bars", glow: "#a855f7" };
      if (/victory|kraken|\bvx\b|countess|sheriff|duchess/.test(n))
        return { ...base, badge: /kraken/.test(n) ? "KRAKEN" : (/sheriff/.test(n) ? "SHERIFF" : "VICTORY"), realModel: /kraken/.test(n) ? "Victory VX Kraken" : "Victory Boutique Head", tolexTop: "#1c2028", tolexBot: "#090b10", grille: "#131720", panelTop: "#272d38", panelBot: "#101319", accent: "#38bdf8", jewel: "#38bdf8", knobCol: "#e2e8f0", ptrCol: "#111", pattern: "mesh", glow: "#38bdf8" };
      if (/\bprs\b|archon|mt\s?15|hdrx|sonzera/.test(n))
        return { ...base, badge: /mt\s?15/.test(n) ? "PRS MT15" : "ARCHON", realModel: /mt\s?15/.test(n) ? "PRS MT 15" : "PRS Archon", tolexTop: "#1a202e", tolexBot: "#080b12", grille: "#111622", panelTop: "#272e3f", panelBot: "#0f131d", accent: "#60a5fa", jewel: "#3b82f6", knobCol: "#f8fafc", ptrCol: "#111", pattern: "bars", glow: "#3b82f6" };
      if (/laney|ironheart|\birt\b|gh100|vh100|\baor\b|supergroup|lionheart/.test(n))
        return { ...base, badge: /iron|irt/.test(n) ? "IRONHRT" : "LANEY", realModel: /iron|irt/.test(n) ? "Laney Ironheart" : "Laney Classic Head", tolexTop: "#1b1c22", tolexBot: "#09090c", grille: "#260f12", panelTop: "#27272a", panelBot: "#111114", accent: "#ef4444", jewel: "#ef4444", knobCol: "#18181b", ptrCol: "#ef4444", pattern: "bars", glow: "#ef4444" };
      if (/tone\s?king|toneking|imperial|gremlin|sky\s?king/.test(n))
        return { ...base, badge: /imp/.test(n) ? "IMPERIAL" : "TONEKING", realModel: /imp/.test(n) ? "Tone King Imperial" : "Tone King Boutique", tolexTop: "#2dd4bf", tolexBot: "#0f766e", grille: "#efe6d6", panelTop: "#f3ead8", panelBot: "#c7b89c", accent: "#5eead4", jewel: "#f59e0b", knobCol: "#1e1a16", ptrCol: "#fffdf7", pattern: "tweed", glow: "#2dd4bf" };
      if (/hughes|kettner|triamp|tubemeister|grandmeister/.test(n))
        return { ...base, badge: "H&K AMP", realModel: "Hughes & Kettner", tolexTop: "#161b28", tolexBot: "#07090f", grille: "#0f2140", panelTop: "#1e3a8a", panelBot: "#0b1530", accent: "#38bdf8", jewel: "#38bdf8", knobCol: "#cbd5e1", ptrCol: "#0f172a", pattern: "silver", glow: "#38bdf8" };
      if (/randall|satan|\bksr\b|orthos|fryette|pitbull|deliverance|wizard|fortin|cali|natas|sigil/.test(n))
        return { ...base, badge: /fryette/.test(n) ? "FRYETTE" : (/ksr/.test(n) ? "KSR AMP" : (/randall|satan/.test(n) ? "RANDALL" : "HI-GAIN")), realModel: /fryette/.test(n) ? "Fryette Pitbull / Deliverance" : (/ksr/.test(n) ? "KSR High-Gain" : (/randall|satan/.test(n) ? "Randall Satan" : "Boutique High-Gain")), tolexTop: "#1a1b22", tolexBot: "#07080b", grille: "#1c1215", panelTop: "#2a2c36", panelBot: "#101116", accent: "#f87171", jewel: "#ef4444", knobCol: "#d4d4d8", ptrCol: "#111", pattern: "bars", glow: "#ef4444" };
      if (/two\s?rock|tworock|classic\s?reverb|bloomfield/.test(n))
        return { ...base, badge: "TWO-ROCK", realModel: "Two-Rock Boutique", tolexTop: "#1e293b", tolexBot: "#090f1d", grille: "#334155", panelTop: "#d4dce6", panelBot: "#8593a6", accent: "#93c5fd", jewel: "#38bdf8", knobCol: "#18181b", ptrCol: "#ffffff", pattern: "silver", glow: "#38bdf8" };
      if (/dumble|\bods\b|steel\s?string/.test(n))
        return { ...base, badge: "DUMBLE", realModel: "Dumble Overdrive Special", tolexTop: "#9a7b56", tolexBot: "#57422a", grille: "#3d2f20", panelTop: "#18181b", panelBot: "#09090b", accent: "#fde68a", knobCol: "#f8fafc", ptrCol: "#111", pattern: "tweed", glow: "#d9a05b" };
      if (/markbass|little\s?mark|\blm3\b/.test(n))
        return { ...base, badge: "MARKBASS", realModel: "Markbass Little Mark", tolexTop: "#18181b", tolexBot: "#09090b", grille: "#111114", panelTop: "#eab308", panelBot: "#a16207", accent: "#facc15", jewel: "#facc15", pattern: "mesh", glow: "#facc15" };
      if (/mini\s?bass|b\s?15|flip\s?top|portaflex/.test(n))
        return { ...base, badge: "B-15 FT", realModel: "Ampeg B-15 Flip-Top", tolexTop: "#1e3a5f", tolexBot: "#0c192c", grille: "#334155", panelTop: "#d4dce6", panelBot: "#8593a6", accent: "#60a5fa", jewel: "#38bdf8", pattern: "diamond", glow: "#38bdf8" };
      if (/classic\s?bass|ampeg|svt|v4b/.test(n))
        return { ...base, badge: "SVT", realModel: "Ampeg SVT Classic", tolexTop: "#1c2029", tolexBot: "#090b10", grille: "#2b3648", panelTop: "#1e293b", panelBot: "#0f172a", accent: "#60a5fa", jewel: "#38bdf8", pattern: "diamond", glow: "#38bdf8" };
      if (/bass\s?pre|alembic|f\s?2b/.test(n))
        return { ...base, badge: "F-2B PRE", realModel: "Alembic F-2B Bass Preamp", tolexTop: "#27272a", tolexBot: "#09090b", grille: "#1c1e24", panelTop: "#cbd5e1", panelBot: "#64748b", accent: "#38bdf8", jewel: "#38bdf8", pattern: "silver", glow: "#38bdf8" };
      if (/aguilar|ag700|db751|gallien|\bgk\b|800rb|700rb/.test(n))
        return { ...base, badge: /aguilar|ag700|db751/.test(n) ? "AGUILAR" : "GK BASS", realModel: /aguilar|ag700|db751/.test(n) ? "Aguilar Bass Head" : "Gallien-Krueger Bass", tolexTop: "#23262e", tolexBot: "#0a0c10", grille: "#181a20", panelTop: "#334155", panelBot: "#141821", accent: "#facc15", jewel: "#38bdf8", pattern: "mesh", glow: "#facc15" };
      if (/ac\s?pre|acoustic|\baer\b|fishman|baggs/.test(n))
        return { ...base, badge: "AER COL2", realModel: "AER Colourizer 2 Acoustic", tolexTop: "#7c4a21", tolexBot: "#3b1f0b", grille: "#4a2c14", panelTop: "#d4af37", panelBot: "#856218", accent: "#fde047", pattern: "tweed", glow: "#d9a05b" };
      return null;
    };

    const renderRealisticAmpHead = (a, cornerTag = "") => {
      const on = !!ef.enabled;
      const fx = (h) => (on ? h : desatHex(h, 0.72));
      const ampFin = light ? lightModeFinish(a.tolexTop, a.tolexBot, "#f2e6cf", "#d2be9c") : { top: a.tolexTop, bot: a.tolexBot, isLightBody: false };
      const lTolexTop = fx(ampFin.top);
      const lTolexBot = fx(ampFin.bot);
      const lGrille = fx(light ? (hexLuma(a.grille) < 80 ? "#d9cab0" : mixHex(a.grille, "#e6dac4", 0.25)) : a.grille);
      const panelDark = light && hexLuma(a.panelTop) < 85;
      const lPanelTop = fx(light ? (panelDark ? "#e6cfa0" : mixHex(a.panelTop, "#ffffff", 0.1)) : a.panelTop);
      const lPanelBot = fx(light ? (panelDark ? "#bfa16a" : mixHex(a.panelBot, a.panelTop, 0.45)) : a.panelBot);
      const lAcc = fx(a.accent);
      const lStroke = light ? "rgba(92,70,42,0.45)" : "rgba(255,255,255,0.22)";
      const lPatCol = light ? "rgba(74,54,30,0.22)" : "rgba(255,255,255,0.13)";
      const patSvg = a.pattern === "diamond"
        ? `<path d="M16 32 L104 68 M16 52 L74 70 M46 26 L104 52 M104 32 L16 68 M74 26 L16 52 M104 52 L46 70" stroke="${lPatCol}" stroke-width="1"/>`
        : a.pattern === "treadplate"
        ? `<path d="M18 32 L28 42 M38 32 L48 42 M58 32 L68 42 M78 32 L88 42 M28 52 L38 62 M48 52 L58 62 M68 52 L78 62 M88 52 L98 62" stroke="${light ? "rgba(74,54,30,0.28)" : "rgba(255,255,255,0.22)"}" stroke-width="2.2" stroke-linecap="round"/>`
        : a.pattern === "stripes"
        ? `<path d="M14 34 H106 M14 44 H106 M14 54 H106 M14 64 H106" stroke="${light ? "#7a6346" : "#f8fafc"}" stroke-opacity="0.34" stroke-width="2.4"/>`
        : a.pattern === "bars"
        ? `<path d="M14 33 H106 M14 43 H106 M14 53 H106 M14 63 H106" stroke="${light ? "#8c7658" : "#94a3b8"}" stroke-width="2.8"/><rect x="16" y="28" width="88" height="40" fill="#ef4444" opacity="${ef.enabled ? (light ? 0.14 : 0.18) : 0.03}"/>`
        : `<path d="M16 34 H104 M16 42 H104 M16 50 H104 M16 58 H104 M16 66 H104" stroke="${light ? "#5c462b" : "#ffffff"}" stroke-opacity="${light ? 0.16 : 0.09}" stroke-width="1.4"/>`;

      const k3 = normParam(ef, 3, 0.5);
      const drawAmpKnob = (cx, cy, norm) => {
        const deg = -135 + norm * 270;
        const rad = ((deg - 90) * Math.PI) / 180;
        const x2 = cx + 4.8 * Math.cos(rad), y2 = cy + 4.8 * Math.sin(rad);
        const kFill = light ? "#2b2218" : a.knobCol;
        const kStroke = light ? "rgba(255,250,240,0.55)" : "rgba(255,255,255,0.35)";
        const kPtr = light ? "#fffdf7" : a.ptrCol;
        return `<circle cx="${cx}" cy="${cy}" r="6.4" fill="${kFill}" stroke="${kStroke}" stroke-width="1.15"/><line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${kPtr}" stroke-width="1.7" stroke-linecap="round"/>`;
      };
      const extraPanel = a.eq5
        ? [82, 87, 92, 97, 102].map((x, i) => `<line x1="${x}" y1="81" x2="${x}" y2="103" stroke="${light ? "#7a664a" : "#52525b"}" stroke-width="1.4"/><rect x="${x - 1.6}" y="${86 + (i % 2) * 7}" width="3.2" height="3.5" fill="${a.accent}"/>`).join("")
        : a.leds4
        ? [36, 52, 68, 84].map((x, i) => `<circle cx="${x}" cy="80" r="2.2" fill="${i === 2 && ef.enabled ? "#0284c7" : (light ? "#baa686" : "#1e293b")}"/>`).join("")
        : "";
      const tagBadge = cornerTag
        ? `<rect x="78" y="23" width="28" height="11" rx="3" fill="#6d28d9" stroke="#ddd6fe" stroke-width="0.8"/><text x="92" y="30.6" text-anchor="middle" font-family="Space Mono, monospace" font-size="6" font-weight="900" fill="#ffffff">${cornerTag}</text>`
        : "";

      return `
        <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${lTolexTop}"/><stop offset="100%" stop-color="${lTolexBot}"/></linearGradient>
            <linearGradient id="${uid}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${lPanelTop}"/><stop offset="100%" stop-color="${lPanelBot}"/></linearGradient>
          </defs>
          <path d="M40 20 C40 12, 80 12, 80 20" fill="none" stroke="${light ? "#7d684c" : "#525a6b"}" stroke-width="4" stroke-linecap="round"/>
          <rect x="6" y="20" width="108" height="96" rx="10" fill="url(#${uid}c)" stroke="${lStroke}" stroke-width="1.6"/>
          <rect x="12" y="26" width="96" height="44" rx="5" fill="${lGrille}" stroke="${light ? "#9b8563" : "#000"}" stroke-width="1.4"/>
          ${patSvg}
          <rect x="24" y="40" width="72" height="17" rx="3" fill="${light ? "#2a2118" : "#0d0f14"}" stroke="${lAcc}" stroke-width="1.2"/>
          <text x="60" y="51.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="7.2" font-weight="800" fill="${light ? "#fffaf0" : lAcc}">${a.badge}</text>
          ${tagBadge}
          <rect x="12" y="75" width="96" height="34" rx="4" fill="url(#${uid}p)" stroke="${light ? "#8c7554" : "#000"}" stroke-width="1.2"/>
          <circle cx="21" cy="92" r="4.5" fill="${ef.enabled ? a.jewel : (light ? "#c9b89c" : "#3a1a1a")}" stroke="${light ? "#6e5a3e" : "#cbd5e1"}" stroke-width="1.1"/>
          ${ef.enabled ? `<circle cx="21" cy="92" r="8" fill="${a.jewel}" opacity="0.34"/>` : ""}
          ${drawAmpKnob(38, 92, k0)}
          ${drawAmpKnob(55, 92, k1)}
          ${drawAmpKnob(72, 92, k2)}
          ${a.eq5 ? extraPanel : `${drawAmpKnob(89, 92, k3)}${extraPanel}`}
          <rect x="18" y="116" width="14" height="5" rx="2" fill="${light ? "#8c785c" : "#0f1218"}"/>
          <rect x="88" y="116" width="14" height="5" rx="2" fill="${light ? "#8c785c" : "#0f1218"}"/>
        </svg>
      `;
    };

    if (ef.__specOnly && ef.familyName === "NAM") {
      const cleanNam = stripPrefix(ef.algorithmName || "");
      if (!isEmptySlot(cleanNam)) {
        const matchedAmp = matchAmpByName(cleanNam);
        if (matchedAmp) return { kind: "amp", cornerTag: "NAM", ...matchedAmp, realModel: cleanNam };
        const matchedPedal = resolveCatalogStompSpec({ ...ef, familyName: "DST", algorithmName: cleanNam }, true);
        if (matchedPedal) return { kind: matchedPedal.faders ? "eq" : "stomp", cornerTag: "NAM", ...matchedPedal, realModel: cleanNam };
      }
      return {
        kind: "stomp", top: "#272b38", bot: "#0d0f16", accent: "#a78bfa", ledCol: "#a78bfa",
        badge: !isEmptySlot(cleanNam) ? _shortPlate(cleanNam, 9) : "NAM A2",
        realModel: !isEmptySlot(cleanNam) ? cleanNam : "Neural Amp Modeler A2",
      };
    }
    if (ef.familyName === "NAM") {
      const cleanNam = stripPrefix(ef.algorithmName || "");
      if (!isEmptySlot(cleanNam)) {
        const matchedAmp = matchAmpByName(cleanNam);
        if (matchedAmp) return renderRealisticAmpHead(matchedAmp, "NAM");
        const matchedPedal = resolveCatalogStompSpec({ ...ef, familyName: "DST", algorithmName: cleanNam }, true);
        if (matchedPedal) return renderRealisticStompSvg(ef, uid, { ...matchedPedal, cornerTag: "NAM" }, light);
      }
      // Clean, modern anodized obsidian-titanium Neural boutique pedal (matches the rest of the hardware chain)
      const on = !!ef.enabled;
      const dispTxt = esc((!isEmptySlot(cleanNam) ? cleanNam : "NAM A2").slice(0, 10).toUpperCase());
      const drawNamKnob = (cx, cy, r, val) => {
        const deg = -135 + val * 270;
        const rad = ((deg - 90) * Math.PI) / 180;
        const x2 = cx + (r - 1.6) * Math.cos(rad);
        const y2 = cy + (r - 1.6) * Math.sin(rad);
        return `
          <circle cx="${cx}" cy="${cy + 1.2}" r="${r + 1.1}" fill="rgba(0,0,0,0.48)"/>
          <circle cx="${cx}" cy="${cy}" r="${r}" fill="#12141c" stroke="rgba(255,255,255,0.34)" stroke-width="1.15"/>
          <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#e9d5ff" stroke-width="1.7" stroke-linecap="round"/>
        `;
      };
      return `
        <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}nb" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2c3140"/>
              <stop offset="52%" stop-color="#181b25"/>
              <stop offset="100%" stop-color="#0b0d13"/>
            </linearGradient>
            <radialGradient id="${uid}nsw" cx="40%" cy="35%" r="60%">
              <stop offset="0%" stop-color="#ffffff"/><stop offset="60%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#334155"/>
            </radialGradient>
          </defs>
          <!-- Side 1/4" input/output jacks -->
          <rect x="11" y="48" width="7" height="18" rx="2" fill="#64748b"/>
          <rect x="102" y="48" width="7" height="18" rx="2" fill="#64748b"/>
          <!-- Matte anodized titanium enclosure -->
          <rect x="17" y="10" width="86" height="118" rx="14" fill="url(#${uid}nb)" stroke="${on ? "rgba(167,139,250,0.58)" : "rgba(255,255,255,0.20)"}" stroke-width="1.6"/>
          <rect x="21" y="14" width="78" height="110" rx="11" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="1.2"/>
          <!-- 4 corner screws -->
          <circle cx="26" cy="20" r="1.8" fill="#cbd5e1" opacity="0.65"/><circle cx="94" cy="20" r="1.8" fill="#cbd5e1" opacity="0.65"/>
          <circle cx="26" cy="118" r="1.8" fill="#cbd5e1" opacity="0.65"/><circle cx="94" cy="118" r="1.8" fill="#cbd5e1" opacity="0.65"/>
          <!-- Centered top LED jewel -->
          <circle cx="60" cy="20" r="3.8" fill="${on ? "#a78bfa" : "#1f2937"}" stroke="#e2e8f0" stroke-width="1.1"/>
          ${on ? `<circle cx="60" cy="20" r="7.8" fill="#a78bfa" opacity="0.34"/>` : ""}
          <!-- 3 clean hardware rotary knobs -->
          ${drawNamKnob(35, 42, 7.4, k0)}
          ${drawNamKnob(60, 42, 7.4, k1)}
          ${drawNamKnob(85, 42, 7.4, k2)}
          <!-- Recessed dark-glass neural micro-OLED -->
          <rect x="24" y="61" width="72" height="22" rx="5" fill="#07090f" stroke="${on ? "rgba(167,139,250,0.65)" : "rgba(255,255,255,0.16)"}" stroke-width="1.1"/>
          <path d="M29 72 Q33 65 37 72 T45 72" fill="none" stroke="${on ? "#c4b5fd" : "#64748b"}" stroke-width="1.5" stroke-linecap="round"/>
          <text x="70" y="74.6" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="800" fill="${on ? "#f8fafc" : "#94a3b8"}" letter-spacing="0.4">${dispTxt}</text>
          <!-- Modern chrome stomp footswitch -->
          <circle cx="60" cy="105" r="11.5" fill="#475569" stroke="#cbd5e1" stroke-width="1.4"/>
          <circle cx="60" cy="105" r="8.2" fill="url(#${uid}nsw)"/>
          <circle cx="60" cy="105" r="3.8" fill="#e2e8f0"/>
        </svg>
      `;
    }

    if (ef.__specOnly && ef.familyName === "AMP") return matchAmpByName(stripPrefix(ef.algorithmName) || ef.algorithmName);
    if (ef.familyName === "AMP") {
      const a = matchAmpByName(ef.algorithmName) || {
        badge: plate.slice(0, 9), tolexTop: "#2b2f3a", tolexBot: "#0c0e14",
        grille: "#11141c", panelTop: "#334155", panelBot: "#1a1d24",
        accent: "#f87171", jewel: "#ef4444", knobCol: "#111318", ptrCol: "#ffffff",
        pattern: "mesh", eq5: false, leds4: false,
      };
      return renderRealisticAmpHead(a);
    }

    if (ef.familyName === "CAB") {
      const rawName = String(ef.algorithmName || "");
      const isIrSlot = /^ir\s*\d+/i.test(rawName);
      const cleanName = isIrSlot ? stripPrefix(rawName) : rawName;
      const n = cleanName.toLowerCase();
      const shortLbl = _shortPlate(cleanName || rawName, 9);

      // Recognize Acoustic guitar & acoustic bass body IRs / cabs
      if (!isEmptySlot(cleanName) && /^(ac$|ac dream|om$|jumbo|bird|ga$|classic ac|mandolin|fretless bass|double bass)|acoustic|taylor|martin|gibson\s?ac|dreadnought/.test(n)) {
        const acMap = [
          [/^ac dream/, "DREAD 2", "Dreadnought Acoustic V2"],
          [/^ac$/, "DREAD 1", "Dreadnought Acoustic V1"],
          [/^om$/, "OM BODY", "OM Acoustic Guitar"],
          [/^jumbo/, "JUMBO", "Jumbo Acoustic Guitar"],
          [/^bird/, "H-BIRD", "Gibson Hummingbird Acoustic"],
          [/^ga$/, "GA BODY", "Grand Auditorium Acoustic"],
          [/classic ac/, "NYLON AC", "Classical Nylon Guitar"],
          [/mandolin/, "MANDOLIN", "Mandolin Acoustic Body"],
          [/fretless/, "FRETLESS", "Fretless Acoustic Bass"],
          [/double bass/, "UPRIGHT", "Upright Double Bass"],
        ];
        const hit = acMap.find(([re]) => re.test(n));
        const acBadge = hit ? hit[1] : shortLbl;
        const acReal = hit ? hit[2] : (cleanName || "Acoustic Body IR");
        if (ef.__specOnly) {
          return { cones: 1, cfgTxt: "ACOUSTIC", tolexTop: "#d9a05b", tolexBot: "#8c5319", cloth: "#1c1108", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: acBadge, realModel: acReal, pattern: "tweed" };
        }
        return `
          <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
            <defs>
              <linearGradient id="${uid}wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d9a05b"/><stop offset="100%" stop-color="#8c5319"/></linearGradient>
            </defs>
            <rect x="12" y="14" width="96" height="112" rx="14" fill="url(#${uid}wd)" stroke="#fde68a" stroke-opacity="0.4" stroke-width="1.6"/>
            <circle cx="60" cy="64" r="28" fill="#1c1108" stroke="#fef3c7" stroke-width="2.2"/>
            <circle cx="60" cy="64" r="32" fill="none" stroke="#78350f" stroke-width="1.8" stroke-dasharray="3 2"/>
            ${[48, 53, 58, 63, 68, 73].map((x) => `<line x1="${x}" y1="16" x2="${x}" y2="124" stroke="#fef3c7" stroke-opacity="0.45" stroke-width="0.8"/>`).join("")}
            ${isIrSlot ? `<rect x="82" y="19" width="21" height="11" rx="3" fill="#0284c7" stroke="#bae6fd" stroke-width="0.8"/><text x="92.5" y="26.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="6" font-weight="900" fill="#fff">IR</text>` : ""}
            <rect x="28" y="102" width="64" height="14" rx="4" fill="#1c1108" stroke="#f59e0b" stroke-width="1"/>
            <text x="60" y="111.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.8" font-weight="800" fill="#fef3c7">${acBadge}</text>
          </svg>
        `;
      }

      // Match real cab/amp brand even inside custom IR filenames (official Valeton GP-200 manual + GP Forge)
      let c = null;
      const explicitCones = /4x12|4x10|8x10/.test(n) ? 4 : (/2x12|2x10/.test(n) ? 2 : (/1x15|1x12|1x10|1x8|1x6/.test(n) ? 1 : 0));
      const explicitCfg = (n.match(/(8x10|4x12|4x10|2x12|2x10|1x15|1x12|1x10|1x8|1x6)/i)?.[1] || "").replace(/x/i, "×");
      if (!isEmptySlot(cleanName)) {
        if (/fortin|nameless|nts\b/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#181a20", tolexBot: "#08090c", cloth: "#170b0d", piping: "#ef4444", badgeCol: "#ef4444", badgeTxt: "FORTIN", realModel: "Fortin 4×12 Cab", pattern: "bars" };
        else if (/petrucci|jp-?2c/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1b1e27", tolexBot: "#090b10", cloth: "#131720", piping: "#38bdf8", badgeCol: "#38bdf8", badgeTxt: "JP 4×12", realModel: "Mesa Petrucci 4×12", pattern: "mesh" };
        else if (/gojira/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#4a2419", tolexBot: "#1c0c08", cloth: "#161110", piping: "#fb923c", badgeCol: "#fb923c", badgeTxt: "GOJIRA", realModel: "EVH Gojira 4×12", pattern: "bars" };
        else if (/henson|cherub|pink\s*amp/.test(n))
          c = { cones: explicitCones || 2, cfgTxt: explicitCfg || "2×12", tolexTop: "#df89a8", tolexBot: "#8a3154", cloth: "#bfa17c", piping: "#fde68a", badgeCol: "#fbcfe8", badgeTxt: "HENSON", realModel: "Tim Henson 2×12", pattern: "diamond" };
        else if (/asato|morgan|ac20/.test(n))
          c = { cones: explicitCones || 2, cfgTxt: explicitCfg || "2×12", tolexTop: "#d9cab0", tolexBot: "#8e7b5c", cloth: "#54402a", piping: "#fbbf24", badgeCol: "#fde68a", badgeTxt: /morgan|ac20/.test(n) ? "MORGAN" : "ASATO", realModel: /morgan|ac20/.test(n) ? "Morgan AC20 2×12" : "Archetype: Asato 2×12", pattern: "tweed" };
        else if (/plini/.test(n))
          c = { cones: explicitCones || 2, cfgTxt: explicitCfg || "2×12", tolexTop: "#242a36", tolexBot: "#0e1118", cloth: "#262d3c", piping: "#e2e8f0", badgeCol: "#38bdf8", badgeTxt: "PLINI", realModel: "Archetype: Plini 2×12", pattern: "silver" };
        else if (/nolly|zilla/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1b2029", tolexBot: "#090b10", cloth: "#131720", piping: "#22d3ee", badgeCol: "#22d3ee", badgeTxt: /zilla/.test(n) ? "ZILLA" : "NOLLY", realModel: /zilla/.test(n) ? "Zilla 4×12 Cab" : "Nolly Custom 4×12", pattern: "mesh" };
        else if (/abasi/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#2c241e", tolexBot: "#100d0a", cloth: "#221a14", piping: "#fb923c", badgeCol: "#fb923c", badgeTxt: "ABASI", realModel: "Archetype: Abasi 4×12", pattern: "mesh" };
        else if (/misha|horizon|invective/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1c2436", tolexBot: "#090d16", cloth: "#121826", piping: "#60a5fa", badgeCol: "#60a5fa", badgeTxt: "MISHA", realModel: "Invective 4×12 (Misha)", pattern: "bars" };
        else if (/darkglass|parallax|octopus|b7k/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×10", tolexTop: "#22242c", tolexBot: "#0b0c10", cloth: "#1a1728", piping: "#38bdf8", badgeCol: "#38bdf8", badgeTxt: /parallax|octopus/.test(n) ? "PARALLAX" : "DARKGLS", realModel: /parallax|octopus/.test(n) ? "Parallax Bass Cab" : "Darkglass Bass Cab", pattern: "mesh", silverCap: true };
        // ==================== OFFICIAL VALETON GP-200 70 CABINETS ====================
        else if (/sup\s*zep/.test(n))
          c = { cones: 1, cfgTxt: "1×6", tolexTop: "#1e3a5f", tolexBot: "#0f1e36", cloth: "#bfb5a2", piping: "#fbbf24", badgeCol: "#fbbf24", badgeTxt: "SUPRO 1×6", realModel: "Supro Oval 1×6", pattern: "tweed" };
        else if (/sup\s*star/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#1d3557", tolexBot: "#090a0d", cloth: "#8c7654", piping: "#94a3b8", badgeCol: "#e2e8f0", badgeTxt: "L-STAR 2", realModel: "Mesa/Boogie Lone Star 2×12", pattern: "tweed" };
        else if (/d\s*star|lone\s?star/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#1d3557", tolexBot: "#090a0d", cloth: "#8c7654", piping: "#94a3b8", badgeCol: "#e2e8f0", badgeTxt: "L-STAR 1", realModel: "Mesa/Boogie Lone Star 1×12", pattern: "tweed" };
        else if (/^sup$|supro/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#1e3a5f", tolexBot: "#0f1e36", cloth: "#bfb5a2", piping: "#fbbf24", badgeCol: "#fbbf24", badgeTxt: "SUP 1624", realModel: "Supro 1624T 2×12", pattern: "tweed" };
        else if (/twd\s*cp|champ/.test(n))
          c = { cones: 1, cfgTxt: "1×8", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "CHAMP", realModel: "Vintage Fender Champ 1×8", pattern: "tweed" };
        else if (/twd\s*prc|princeton/.test(n))
          c = { cones: 1, cfgTxt: "1×10", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "PRINCETN", realModel: "Vintage Fender Princeton 1×10", pattern: "tweed" };
        else if (/twd\s*sup/.test(n))
          c = { cones: 2, cfgTxt: "2×10", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "TWD 2×10", realModel: "Custom Fender Tweed 2×10", pattern: "tweed" };
        else if (/twd\s*lux/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "TWD DLX", realModel: "Fender Tweed Deluxe 1×12", pattern: "tweed" };
        else if (/matt\s*twd/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "MATCH TW", realModel: "Matchless Tweed 2×12", pattern: "tweed" };
        else if (/^matt$/.test(n) || /markbass/.test(n))
          c = { cones: 2, cfgTxt: "2×10", tolexTop: "#18181b", tolexBot: "#09090b", cloth: "#141418", piping: "#facc15", badgeCol: "#facc15", badgeTxt: "MARKBASS", realModel: "Markbass 2×10 Bass", pattern: "mesh" };
        else if (/bellman\s*1/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "BASSM 2×12", realModel: "Fender Piggyback Bassman 2×12", pattern: "tweed" };
        else if (/bellman\s*2|bassman/.test(n))
          c = { cones: 4, cfgTxt: "4×10", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "59 BASSMN", realModel: "Fender '59 Bassman 4×10", pattern: "tweed" };
        else if (/dark\s*lux/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#22262e", tolexBot: "#0b0d12", cloth: "#374151", piping: "#e2e8f0", badgeCol: "#e2e8f0", badgeTxt: "DLX 1×12", realModel: "Vintage Fender Deluxe 1×12", pattern: "silver" };
        else if (/dark\s*vit/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#22262e", tolexBot: "#0b0d12", cloth: "#374151", piping: "#e2e8f0", badgeCol: "#e2e8f0", badgeTxt: "VIBROLUX", realModel: "Vintage Fender Vibrolux 1×12", pattern: "silver" };
        else if (/dark\s*twin|twin/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#22262e", tolexBot: "#0b0d12", cloth: "#374151", piping: "#e2e8f0", badgeCol: "#e2e8f0", badgeTxt: "65 TWIN", realModel: "Fender '65 Twin Reverb 2×12", pattern: "silver" };
        else if (/dark\s*cs/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#22262e", tolexBot: "#0b0d12", cloth: "#374151", piping: "#e2e8f0", badgeCol: "#e2e8f0", badgeTxt: "FEND CS", realModel: "Fender Custom Mod 2×12", pattern: "silver" };
        else if (/^rout$/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#27221d", tolexBot: "#0e0c0a", cloth: "#8a7658", piping: "#fde68a", badgeCol: "#fbbf24", badgeTxt: "RAMBLER", realModel: "Carr Rambler 1×12", pattern: "tweed" };
        else if (/tom\s*open/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#6b3e26", tolexBot: "#2c170c", cloth: "#c4ad86", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "SWART", realModel: "Swart Atomic Space 1×12", pattern: "tweed" };
        else if (/^ace$/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#243a40", tolexBot: "#0f1b1f", cloth: "#7e735f", piping: "#fbbf24", badgeCol: "#fde68a", badgeTxt: "AC-20", realModel: "Morgan AC-20 Deluxe 1×12", pattern: "diamond" };
        else if (/us\s*sto/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#1c1e24", tolexBot: "#090a0d", cloth: "#14161c", piping: "#94a3b8", badgeCol: "#e2e8f0", badgeTxt: "MESA 80s", realModel: "1980s Mesa/Boogie 1×12", pattern: "mesh" };
        else if (/^bouti$/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#2b2530", tolexBot: "#100d14", cloth: "#3b3242", piping: "#f59e0b", badgeCol: "#fbbf24", badgeTxt: "BOUTIQUE", realModel: "Custom Boutique 2×12", pattern: "diamond" };
        else if (/blue\s*sk/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#1e3a5f", tolexBot: "#0c192c", cloth: "#384b68", piping: "#93c5fd", badgeCol: "#60a5fa", badgeTxt: "ALNICO 2", realModel: "Custom Celestion Alnico Blue 2×12", pattern: "diamond" };
        else if (/^freed$|fryette/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#1d1f26", tolexBot: "#0a0b0f", cloth: "#17181d", piping: "#eab308", badgeCol: "#facc15", badgeTxt: "FRYETTE", realModel: "Fryette Deliverance 2×12", pattern: "mesh" };
        else if (/db\s?rock|two-?rock/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#1e293b", tolexBot: "#0b1120", cloth: "#334155", piping: "#e2e8f0", badgeCol: "#f8fafc", badgeTxt: "TWO-ROCK", realModel: "Two-Rock 2×12", pattern: "silver" };
        else if (/^way$/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#272420", tolexBot: "#0e0c0a", cloth: "#5c4d3a", piping: "#fde68a", badgeCol: "#fde68a", badgeTxt: "WEM 4×12", realModel: "Vintage WEM 4×12", pattern: "tweed" };
        else if (/^trp$/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#1b2234", tolexBot: "#090c14", cloth: "#141a29", piping: "#38bdf8", badgeCol: "#38bdf8", badgeTxt: "TRIAMPS", realModel: "Hughes & Kettner TriAmp 4×12", pattern: "mesh" };
        else if (/^king$|road\s?king/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#1c1e24", tolexBot: "#090a0d", cloth: "#14161c", piping: "#ef4444", badgeCol: "#f87171", badgeTxt: "ROADKING", realModel: "Mesa/Boogie Road King 4×12", pattern: "mesh" };
        else if (/adm\s*1/.test(n))
          c = { cones: 1, cfgTxt: "1×15", tolexTop: "#1c2029", tolexBot: "#090b10", cloth: "#283347", piping: "#facc15", badgeCol: "#facc15", badgeTxt: "EDEN 115", realModel: "David Eden 1×15 Bass", pattern: "mesh", silverCap: true };
        else if (/adm\s*2/.test(n))
          c = { cones: 4, cfgTxt: "4×10", tolexTop: "#1c2029", tolexBot: "#090b10", cloth: "#283347", piping: "#facc15", badgeCol: "#facc15", badgeTxt: "EDEN 410", realModel: "David Eden 4×10 Bass", pattern: "mesh", silverCap: true };
        else if (/workman\s*1/.test(n))
          c = { cones: 1, cfgTxt: "1×15", tolexTop: "#242730", tolexBot: "#0b0d12", cloth: "#1d2028", piping: "#cbd5e1", badgeCol: "#e2e8f0", badgeTxt: "SWR 115", realModel: "SWR 1×15 Bass", pattern: "bars", silverCap: true };
        else if (/workman\s*2/.test(n))
          c = { cones: 4, cfgTxt: "4×10", tolexTop: "#242730", tolexBot: "#0b0d12", cloth: "#1d2028", piping: "#cbd5e1", badgeCol: "#e2e8f0", badgeTxt: "SWR 410", realModel: "SWR Workingman's 4×10", pattern: "bars", silverCap: true };
        else if (/us\s*bass/.test(n))
          c = { cones: 2, cfgTxt: "2×10", tolexTop: "#1c1e24", tolexBot: "#090a0d", cloth: "#171920", piping: "#94a3b8", badgeCol: "#f8fafc", badgeTxt: "MESA 210", realModel: "Mesa/Boogie 2×10 Bass", pattern: "mesh" };
        else if (/f-?top/.test(n))
          c = { cones: 1, cfgTxt: "1×15", tolexTop: "#1c2029", tolexBot: "#090b10", cloth: "#283347", piping: "#60a5fa", badgeCol: "#60a5fa", badgeTxt: "PF-115HE", realModel: "Ampeg PF-115HE 1×15", pattern: "diamond" };
        else if (/ampg\s*1/.test(n))
          c = { cones: 4, cfgTxt: "4×10", tolexTop: "#1c2029", tolexBot: "#090b10", cloth: "#283347", piping: "#60a5fa", badgeCol: "#60a5fa", badgeTxt: "SVT-410", realModel: "Ampeg SVT-410HE 4×10", pattern: "diamond" };
        else if (/ampg\s*2|ampeg|svt/.test(n))
          c = { cones: 4, cfgTxt: "8×10", tolexTop: "#1c2029", tolexBot: "#090b10", cloth: "#283347", piping: "#60a5fa", badgeCol: "#60a5fa", badgeTxt: "SVT-810", realModel: "Ampeg SVT-810E 8×10", pattern: "diamond" };
        else if (/hack|hartke/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#1c2028", tolexBot: "#090b10", cloth: "#1f2430", piping: "#cbd5e1", badgeCol: "#e2e8f0", badgeTxt: "HARTKE", realModel: "Hartke 4×12 Bass", pattern: "mesh", silverCap: true };
        else if (/juice|orange|ppc/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#f97316", tolexBot: "#9a3412", cloth: "#8c5b2b", piping: "#18181b", badgeCol: "#18181b", badgeTxt: "PPC412", realModel: "Orange PPC412 4×12", pattern: "tweed" };
        else if (/uban|uberkab|uberschall/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#221e1b", tolexBot: "#0a0908", cloth: "#6d5f4a", piping: "#f59e0b", badgeCol: "#fbbf24", badgeTxt: "UBERKAB", realModel: "Bogner Uberkab 4×12", pattern: "tweed" };
        else if (/foxy\s*1|ac\s?15/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#3b2328", tolexBot: "#180d10", cloth: "#4a232a", piping: "#d4af37", badgeCol: "#d4af37", badgeTxt: "VOX AC15", realModel: "Vintage Vox AC15 1×12", pattern: "diamond" };
        else if (/foxy|vox|ac\s?30/.test(n))
          c = { cones: explicitCones || 2, cfgTxt: explicitCfg || "2×12", tolexTop: "#3b2328", tolexBot: "#180d10", cloth: "#4a232a", piping: "#d4af37", badgeCol: "#d4af37", badgeTxt: "VOX AC30", realModel: "Vintage Vox AC30 2×12", pattern: "diamond" };
        else if (/j-?120|jc-?120|roland/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#22262f", tolexBot: "#0c0e13", cloth: "#181c24", piping: "#cbd5e1", badgeCol: "#38bdf8", badgeTxt: "JC-120", realModel: "Roland JC-120 2×12", pattern: "mesh", silverCap: true };
        else if (/^ev$|ev |evh|5150|6505|peavey/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#f1f5f9", tolexBot: "#94a3b8", cloth: "#111318", piping: "#0f172a", badgeCol: "#38bdf8", badgeTxt: "6505", realModel: "Peavey 6505 4×12", pattern: "stripes" };
        else if (/eagle|engl/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1a1c22", tolexBot: "#07080b", cloth: "#1e0c0f", piping: "#94a3b8", badgeCol: "#ef4444", badgeTxt: "ENGL", realModel: "ENGL 4×12", pattern: "bars" };
        else if (/solo|soldano|slo/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#581c87", tolexBot: "#2e1065", cloth: "#14101c", piping: "#d8b4fe", badgeCol: "#e9d5ff", badgeTxt: "SOLDANO", realModel: "Soldano 4×12", pattern: "mesh" };
        else if (/dizz|diezel|vh4/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1a1d24", tolexBot: "#08090c", cloth: "#14171f", piping: "#cbd5e1", badgeCol: "#38bdf8", badgeTxt: "DIEZEL", realModel: "Diezel 4×12", pattern: "mesh" };
        else if (/friedman|be-?100/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1d1f26", tolexBot: "#0a0b0f", cloth: "#17181d", piping: "#eab308", badgeCol: "#facc15", badgeTxt: "FRIEDMN", realModel: "Friedman 4×12", pattern: "mesh" };
        else if (/bogsv|shiva/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#272420", tolexBot: "#0e0d0b", cloth: "#8a7a60", piping: "#f8fafc", badgeCol: "#fbbf24", badgeTxt: "SHIVA", realModel: "Bogner Shiva 1×12", pattern: "tweed" };
        else if (/bog|bogner/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#272420", tolexBot: "#0e0d0b", cloth: "#8a7a60", piping: "#f8fafc", badgeCol: "#fbbf24", badgeTxt: "BOGNER", realModel: "Bogner 4×12", pattern: "tweed" };
        else if (/match|dc\s?30/.test(n))
          c = { cones: explicitCones || 2, cfgTxt: explicitCfg || "2×12", tolexTop: "#33313b", tolexBot: "#15141a", cloth: "#2c2824", piping: "#f59e0b", badgeCol: "#f59e0b", badgeTxt: "CHIEFTN", realModel: "Matchless Chieftain 2×12", pattern: "diamond" };
        else if (/bad-?kt|bad\s?cat/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#1c1c21", tolexBot: "#09090b", cloth: "#16161b", piping: "#facc15", badgeCol: "#facc15", badgeTxt: "HOT CAT", realModel: "Bad Cat Hot Cat 1×12", pattern: "mesh" };
        else if (/mess|mesa|recto|boogie|v30/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#1c1e24", tolexBot: "#090a0d", cloth: "#111318", piping: "#94a3b8", badgeCol: "#e2e8f0", badgeTxt: "RECTO", realModel: "Mesa/Boogie Rectifier 4×12", pattern: "mesh" };
        else if (/fender|deluxe|jensen/.test(n))
          c = { cones: explicitCones || 2, cfgTxt: explicitCfg || "2×12", tolexTop: "#22262e", tolexBot: "#0b0d12", cloth: "#374151", piping: "#e2e8f0", badgeCol: "#e2e8f0", badgeTxt: "FENDER", realModel: "Fender Vintage Cab", pattern: "silver" };
        else if (/dumb|dumble/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#9a7b56", tolexBot: "#57422a", cloth: "#3d2f20", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "DUMBLE", realModel: "Dumble 4×12", pattern: "tweed" };
        else if (/h-way|hiwatt/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#1f232c", tolexBot: "#0a0c10", cloth: "#1d2433", piping: "#f8fafc", badgeCol: "#93c5fd", badgeTxt: "HIWATT", realModel: "Hiwatt SE4123 4×12", pattern: "mesh" };
        else if (/uk\s*g12/.test(n))
          c = { cones: 1, cfgTxt: "1×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "MAR G12", realModel: "Marshall G12 1×12", pattern: "mesh" };
        else if (/uk\s*grn\s*1/.test(n))
          c = { cones: 2, cfgTxt: "2×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "MAR 2550", realModel: "Marshall 2550 2×12", pattern: "mesh" };
        else if (/uk\s*ld/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "1960AV", realModel: "Marshall 1960AV 4×12", pattern: "mesh" };
        else if (/uk\s*td/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#5c4d3a", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "68 BSKT", realModel: "1968 Marshall Basketweave 4×12", pattern: "tweed" };
        else if (/uk\s*md/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "MAR MOD", realModel: "Custom Modified Marshall 4×12", pattern: "mesh" };
        else if (/uk\s*grn\s*2|greenback/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "GRNBACK", realModel: "Marshall Greenback 4×12", pattern: "mesh" };
        else if (/uk\s*75/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "G12T-75", realModel: "Marshall G12T-75 4×12", pattern: "mesh" };
        else if (/uk\s*dark/.test(n))
          c = { cones: 4, cfgTxt: "4×12", tolexTop: "#1a1c22", tolexBot: "#08090c", cloth: "#12141a", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "MAR 1968", realModel: "1968 Marshall 4×12", pattern: "mesh" };
        else if (/^uk |marshall|1960|g12|celestion|jcm|plexi/.test(n))
          c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#22252e", tolexBot: "#0c0e13", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: "MARSHALL", realModel: "Marshall 4×12", pattern: "mesh" };
        else if (/twd|tweed/.test(n))
          c = { cones: explicitCones || 1, cfgTxt: explicitCfg || "1×12", tolexTop: "#c59548", tolexBot: "#7c5823", cloth: "#6b4722", piping: "#fde68a", badgeCol: "#fef3c7", badgeTxt: "TWEED", realModel: "Fender Tweed Cab", pattern: "tweed" };
      }

      // If custom IR slot is empty or didn't match any known amp/cab brand, draw the Custom IR Waveform Monitor
      if ((isIrSlot || /^user\s*ir/i.test(rawName)) && !c) {
        if (ef.__specOnly) {
          return { cones: 1, cfgTxt: "USER IR", tolexTop: "#0d131f", tolexBot: "#050810", cloth: "#050810", piping: "#0284c7", badgeCol: "#38bdf8", badgeTxt: !isEmptySlot(cleanName) ? shortLbl : "USER IR", realModel: !isEmptySlot(cleanName) && !/^user\s*ir$/i.test(cleanName) ? cleanName : "Custom Impulse Response", pattern: "mesh" };
        }
        return `
          <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
            <rect x="12" y="16" width="96" height="108" rx="11" fill="${light ? "#fdfaf2" : "#0d131f"}" stroke="${ef.enabled ? "#0284c7" : (light ? "#c7b9a2" : "#334155")}" stroke-width="1.8"/>
            <rect x="20" y="26" width="80" height="54" rx="6" fill="${light ? "#f0e7d5" : "#050810"}" stroke="${light ? "#cbb99b" : "#1e3a5f"}" stroke-width="1.2"/>
            <path d="M24 53 L34 53 L39 34 L45 70 L51 42 L57 62 L63 48 L70 57 L78 53 L96 53" fill="none" stroke="${ef.enabled ? (light ? "#0284c7" : "#38bdf8") : (light ? "#9a8a72" : "#475569")}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
            <text x="60" y="96" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="11" font-weight="900" fill="${light ? "#0369a1" : "#38bdf8"}" letter-spacing="1">CUSTOM IR</text>
            <text x="60" y="111" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="${light ? "#574938" : "#cbd5e1"}">${shortLbl}</text>
          </svg>
        `;
      }
      if (!c) {
        c = { cones: explicitCones || 4, cfgTxt: explicitCfg || "4×12", tolexTop: "#2b2f3a", tolexBot: "#111319", cloth: "#16181f", piping: "#f8fafc", badgeCol: "#facc15", badgeTxt: shortLbl.slice(0, 7), realModel: cleanName || rawName, pattern: "mesh", silverCap: false };
      }
      // For loaded User IR slots (e.g. "IR 02 · Match DC 30"), keep the matched brand hardware skin
      // while ALWAYS preserving the user's actual loaded IR name & USER IR tag!
      if (isIrSlot && !isEmptySlot(cleanName)) {
        c = { ...c, cfgTxt: "USER IR", realModel: cleanName, badgeTxt: _shortPlate(cleanName, 9) || c.badgeTxt };
      }
      if (ef.__specOnly) return c;

      const onCab = !!ef.enabled;
      const cfx = (h) => (onCab ? h : desatHex(h, 0.72));
      const cabFin = light ? lightModeFinish(c.tolexTop, c.tolexBot, "#efe2ca", "#cbb795") : { top: c.tolexTop, bot: c.tolexBot, isLightBody: false };
      const lCabTop = cfx(cabFin.top);
      const lCabBot = cfx(cabFin.bot);
      const lCloth = cfx(light ? (hexLuma(c.cloth) < 75 ? "#d8c7aa" : mixHex(c.cloth, "#e6d8be", 0.22)) : c.cloth);
      const lPiping = cfx(light ? mixHex(c.piping, "#9b8563", 0.35) : c.piping);
      const lBadgeCol = cfx(c.badgeCol);

      const drawCone = (cx, cy, r) => `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${light ? "#b8a382" : "#090a0e"}" opacity="${light ? "0.7" : "0.72"}"/>
        <circle cx="${cx}" cy="${cy}" r="${(r * 0.88).toFixed(1)}" fill="url(#${uid}cone)" stroke="${light ? "rgba(74,54,30,0.28)" : "rgba(255,255,255,0.12)"}" stroke-width="0.9"/>
        <circle cx="${cx}" cy="${cy}" r="${(r * 0.62).toFixed(1)}" fill="none" stroke="${light ? "rgba(74,54,30,0.2)" : "rgba(255,255,255,0.08)"}" stroke-width="0.8"/>
        <circle cx="${cx}" cy="${cy}" r="${(r * 0.36).toFixed(1)}" fill="${c.silverCap ? "#f1f5f9" : `url(#${uid}cap)`}" stroke="${light ? "rgba(74,54,30,0.4)" : "rgba(0,0,0,0.65)"}" stroke-width="0.9"/>
      `;
      const conesSvg = c.cones === 4
        ? [[42, 50], [78, 50], [42, 86], [78, 86]].map(([cx, cy]) => drawCone(cx, cy, 15.5)).join("")
        : c.cones === 2
        ? [[41, 68], [79, 68]].map(([cx, cy]) => drawCone(cx, cy, 17.5)).join("")
        : drawCone(60, 68, 26.5);

      const weaveSvg = c.pattern === "diamond"
        ? `<path d="M22 36 L98 100 M22 56 L78 104 M42 32 L98 80 M98 36 L22 100 M78 32 L22 80 M98 56 L42 104" stroke="${light ? "rgba(130,94,42,0.28)" : "rgba(212,175,55,0.18)"}" stroke-width="1"/>`
        : c.pattern === "bars"
        ? `<path d="M21 44 H99 M21 56 H99 M21 68 H99 M21 80 H99 M21 92 H99" stroke="${light ? "#8c7658" : "#94a3b8"}" stroke-opacity="0.38" stroke-width="2.2"/>`
        : `<path d="M22 44 H98 M22 56 H98 M22 68 H98 M22 80 H98 M22 92 H98 M36 32 V104 M52 32 V104 M68 32 V104 M84 32 V104" stroke="${light ? "rgba(74,54,30,0.16)" : "rgba(255,255,255,0.07)"}" stroke-width="0.8"/>`;

      return `
        <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}cab" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${lCabTop}"/><stop offset="100%" stop-color="${lCabBot}"/>
            </linearGradient>
            <radialGradient id="${uid}cone" cx="45%" cy="40%" r="60%">
              <stop offset="0%" stop-color="${light ? "#cbb898" : "#2c313d"}"/><stop offset="70%" stop-color="${light ? "#b09c7b" : "#14171f"}"/><stop offset="100%" stop-color="${light ? "#948060" : "#07080c"}"/>
            </radialGradient>
            <radialGradient id="${uid}cap" cx="35%" cy="30%" r="65%">
              <stop offset="0%" stop-color="${light ? "#9e8a6b" : "#4b5563"}"/><stop offset="100%" stop-color="${light ? "#6e5c42" : "#0b0d12"}"/>
            </radialGradient>
          </defs>
          <path d="M44 17 Q44 10 52 10 L68 10 Q76 10 76 17" fill="none" stroke="${light ? "#7d684c" : "#18181b"}" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M44 17 Q44 10 52 10 L68 10 Q76 10 76 17" fill="none" stroke="${light ? "#efe4d0" : "#94a3b8"}" stroke-width="1.3" stroke-linecap="round" opacity="0.65"/>
          <rect x="11" y="18" width="98" height="106" rx="10" fill="url(#${uid}cab)" stroke="${light ? "rgba(92,70,42,0.45)" : "rgba(255,255,255,0.16)"}" stroke-width="1.5"/>
          <path d="M11 28 V21 Q11 18 14 18 H21 M109 28 V21 Q109 18 106 18 H99 M11 114 V121 Q11 124 14 124 H21 M109 114 V121 Q109 124 106 124 H99" fill="none" stroke="${light ? "#7a664a" : "#94a3b8"}" stroke-width="2.4" stroke-linecap="round" opacity="0.78"/>
          <rect x="19" y="26" width="82" height="84" rx="5" fill="${lCloth}" stroke="${lPiping}" stroke-width="1.4" stroke-opacity="0.82"/>
          ${weaveSvg}
          ${conesSvg}
          <rect x="35" y="29" width="50" height="11" rx="2.5" fill="${light ? "#2a2118" : "#0b0d12"}" stroke="${lBadgeCol}" stroke-width="0.9"/>
          <text x="60" y="36.8" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="6.4" font-weight="900" fill="${light ? "#fffaf0" : lBadgeCol}" letter-spacing="1">${c.badgeTxt}</text>
          ${isIrSlot ? `<rect x="85" y="20" width="20" height="10" rx="3" fill="#0284c7" stroke="#bae6fd" stroke-width="0.8"/><text x="95" y="27.2" text-anchor="middle" font-family="Space Mono, monospace" font-size="5.8" font-weight="900" fill="#ffffff">IR</text>` : ""}
          <text x="60" y="119.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="800" fill="${light ? (cabFin.isLightBody ? "#2b2118" : "#fffaf0") : "#cbd5e1"}" opacity="0.95">${c.cfgTxt || `${c.cones}×12`} · ${shortLbl.slice(0, 7)}</text>
          <rect x="20" y="124" width="12" height="4" rx="1.5" fill="${light ? "#8c785c" : "#090a0d"}"/>
          <rect x="88" y="124" width="12" height="4" rx="1.5" fill="${light ? "#8c785c" : "#090a0d"}"/>
        </svg>
      `;
    }

    if (ef.familyName === "WAH" || ef.familyName === "VOL") {
      const isWah = ef.familyName === "WAH";
      const pos = normParam(ef, 0, 0.5);
      // Slight subtle perspective shift of rocker shadow based on expression position
      const toeLift = (2.5 + pos * 3.5).toFixed(1);

      if (isWah) {
        const wahSpec = resolveCatalogStompSpec(ef, false);
        const wahLbl = esc((wahSpec?.badge || plate).slice(0, 9));
        // Iconic CryBaby-inspired cast-iron rocker with sculpted waist, beveled metallic rim & ribbed rubber tread
        const grooves = [36, 42, 48, 54, 60, 66, 72, 78, 84, 90, 96, 102]
          .map((y) => `
            <line x1="42" y1="${y}" x2="78" y2="${y}" stroke="${light ? "#b9a88e" : "#050608"}" stroke-width="2.4" stroke-linecap="round"/>
            <line x1="42.5" y1="${y - 1.1}" x2="77.5" y2="${y - 1.1}" stroke="${light ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.13)"}" stroke-width="0.9" stroke-linecap="round"/>
          `).join("");
        return `
          <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
            <defs>
              <linearGradient id="${uid}wb" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="${light ? "#ebe1f7" : "#302b3d"}"/>
                <stop offset="50%" stop-color="${light ? "#d8c8eb" : "#171520"}"/>
                <stop offset="100%" stop-color="${light ? "#c4b0dc" : "#09080d"}"/>
              </linearGradient>
              <linearGradient id="${uid}wt" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="${light ? "#fbf7ff" : "#4c4266"}"/>
                <stop offset="18%" stop-color="${light ? "#efe6fa" : "#251f33"}"/>
                <stop offset="78%" stop-color="${light ? "#dfd1f0" : "#14111c"}"/>
                <stop offset="100%" stop-color="${light ? "#cfc0e4" : "#0b0910"}"/>
              </linearGradient>
              <linearGradient id="${uid}wr" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="${light ? "#e2d6c2" : "#1c1e24"}"/>
                <stop offset="50%" stop-color="${light ? "#ede2cf" : "#2d303a"}"/>
                <stop offset="100%" stop-color="${light ? "#d8cab3" : "#16181e"}"/>
              </linearGradient>
              <linearGradient id="${uid}wrim" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="${light ? "#a855f7" : "#d8b4fe"}" stop-opacity="${light ? "0.65" : "0.85"}"/>
                <stop offset="45%" stop-color="#7c3aed" stop-opacity="0.55"/>
                <stop offset="100%" stop-color="${light ? "#9b87b8" : "#1e1b2e"}" stop-opacity="0.85"/>
              </linearGradient>
            </defs>
            <path d="M31 20 Q31 11 42 11 L78 11 Q89 11 89 20 L93 116 Q93 130 78 130 L42 130 Q27 130 27 116 Z"
                  fill="url(#${uid}wb)" stroke="${light ? "#a78bfa" : "#4c1d95"}" stroke-opacity="0.55" stroke-width="1.3"/>
            <ellipse cx="60" cy="${(119 + Number(toeLift) * 0.4).toFixed(1)}" rx="28" ry="6" fill="${light ? "#5c4a32" : "#000"}" opacity="${light ? "0.2" : "0.55"}"/>
            <rect x="24.5" y="52" width="5.5" height="13" rx="1.8" fill="${light ? "#dfd3be" : "#64748b"}" stroke="${light ? "#9e8b70" : "#0f172a"}" stroke-width="0.9"/>
            <rect x="90" y="52" width="5.5" height="13" rx="1.8" fill="${light ? "#dfd3be" : "#64748b"}" stroke="${light ? "#9e8b70" : "#0f172a"}" stroke-width="0.9"/>
            <path d="M37 8 L83 8 Q90 8 89 16 L86 58 L88 111 Q88 121 77 121 L43 121 Q32 121 32 111 L34 58 L31 16 Q30 8 37 8 Z"
                  fill="url(#${uid}wt)" stroke="url(#${uid}wrim)" stroke-width="1.6"/>
            <path d="M35 12 Q60 15 85 12" fill="none" stroke="${light ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.28)"}" stroke-width="1.4" stroke-linecap="round"/>
            <path d="M39 29 L81 29 L79 60 L81 106 Q81 111 75 111 L45 111 Q39 111 39 106 L41 60 Z"
                  fill="url(#${uid}wr)" stroke="${light ? "#c2b298" : "#090a0f"}" stroke-width="1.2"/>
            ${grooves}
            <rect x="42" y="15" width="36" height="10" rx="5" fill="${light ? "#fdfaf2" : "#0d0b14"}" stroke="#a855f7" stroke-opacity="0.7" stroke-width="1"/>
            <text x="60" y="22.4" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="${light ? "#6d28d9" : "#e9d5ff"}" letter-spacing="0.8">WAH</text>
            <text x="60" y="118.2" text-anchor="middle" font-family="Space Mono, monospace" font-size="5.5" font-weight="700" fill="${light ? "#5b21b6" : "#a855f7"}" opacity="0.9" letter-spacing="0.5">${wahLbl}</text>
            <circle cx="83" cy="20" r="2.9" fill="${ef.enabled ? "#a855f7" : (light ? "#d8cbb4" : "#1f1b2b")}" stroke="${light ? "#9b876a" : "#e2e8f0"}" stroke-width="0.9"/>
            ${ef.enabled ? `<circle cx="83" cy="20" r="6" fill="#a855f7" opacity="0.34"/>` : ""}
          </svg>
        `;
      }

      // VOL: Brushed-aluminum Ernie Ball VP Jr / Dunlop DVP expression pedal
      const grips = [30, 36, 42, 48, 54, 60, 66, 72, 78, 84]
        .map((y) => `
          <line x1="41" y1="${y}" x2="79" y2="${y}" stroke="${light ? "#b8a78c" : "#06070a"}" stroke-width="2" stroke-linecap="round" opacity="${light ? "0.85" : "0.75"}"/>
          <line x1="42" y1="${y - 1}" x2="78" y2="${y - 1}" stroke="${light ? "rgba(255,255,255,0.65)" : "rgba(255,255,255,0.11)"}" stroke-width="0.8" stroke-linecap="round"/>
        `).join("");
      const fillH = Math.max(4, Math.round(pos * 54));
      return `
        <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
          <defs>
            <linearGradient id="${uid}vb" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="${light ? "#e8decb" : "#475569"}"/>
              <stop offset="55%" stop-color="${light ? "#d5c7ae" : "#1e293b"}"/>
              <stop offset="100%" stop-color="${light ? "#bfa989" : "#090d14"}"/>
            </linearGradient>
            <linearGradient id="${uid}val" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="${light ? "#fffdf9" : "#e2e8f0"}"/>
              <stop offset="28%" stop-color="${light ? "#f1e8d6" : "#94a3b8"}"/>
              <stop offset="62%" stop-color="${light ? "#faf4e8" : "#cbd5e1"}"/>
              <stop offset="100%" stop-color="${light ? "#ddd0b8" : "#475569"}"/>
            </linearGradient>
            <linearGradient id="${uid}vpad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${light ? "#e7dcc8" : "#1e222b"}"/>
              <stop offset="100%" stop-color="${light ? "#d8cab2" : "#0b0d12"}"/>
            </linearGradient>
          </defs>
          <path d="M28 19 Q28 11 36 11 L84 11 Q92 11 92 19 L94 119 Q94 129 84 129 L36 129 Q26 129 26 119 Z"
                fill="url(#${uid}vb)" stroke="${light ? "#b8a586" : "#64748b"}" stroke-width="1.3"/>
          <rect x="23" y="42" width="5.5" height="12" rx="1.6" fill="${light ? "#e6dac6" : "#94a3b8"}" stroke="${light ? "#a39175" : "#0f172a"}" stroke-width="0.9"/>
          <rect x="91.5" y="42" width="5.5" height="12" rx="1.6" fill="${light ? "#e6dac6" : "#94a3b8"}" stroke="${light ? "#a39175" : "#0f172a"}" stroke-width="0.9"/>
          <rect x="33" y="18" width="54" height="106" rx="7" fill="${light ? "#5c4a32" : "#000"}" opacity="${light ? "0.18" : "0.45"}"/>
          <path d="M35 8 L85 8 Q90 8 90 14 L88 115 Q88 122 81 122 L39 122 Q32 122 32 115 L30 14 Q30 8 35 8 Z"
                fill="url(#${uid}val)" stroke="${light ? "#c9b89c" : "#f8fafc"}" stroke-opacity="${light ? "0.9" : "0.7"}" stroke-width="1.3"/>
          <line x1="34" y1="12" x2="86" y2="12" stroke="#ffffff" stroke-opacity="0.85" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="37" y1="97" x2="83" y2="97" stroke="${light ? "rgba(74,56,34,0.22)" : "rgba(15,23,42,0.2)"}" stroke-width="1"/>
          <rect x="37" y="21" width="46" height="71" rx="5" fill="url(#${uid}vpad)" stroke="${light ? "#bfb096" : "#334155"}" stroke-width="1.1"/>
          ${grips}
          <rect x="39" y="29" width="2.4" height="54" rx="1.2" fill="${light ? "#c4b498" : "#0f172a"}"/>
          <rect x="39" y="${83 - fillH}" width="2.4" height="${fillH}" rx="1.2" fill="${ef.enabled ? "#16a34a" : "#94a3b8"}"/>
          <text x="60" y="109" text-anchor="middle" font-family="Space Mono, monospace" font-size="8.2" font-weight="700" fill="${light ? "#261d14" : "#0f172a"}" letter-spacing="1.4">VOL</text>
          <text x="60" y="117.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="5.2" font-weight="700" fill="${light ? "#6b5d47" : "#334155"}" letter-spacing="0.4">EXPRESSION</text>
          <circle cx="84" cy="16" r="3" fill="${ef.enabled ? "#16a34a" : (light ? "#d8cbb4" : "#334155")}" stroke="${light ? "#9b876a" : "#0f172a"}" stroke-width="0.9"/>
          ${ef.enabled ? `<circle cx="84" cy="16" r="6" fill="#22c55e" opacity="0.3"/>` : ""}
        </svg>
      `;
    }

    // Model-unique 3D Realistic Stompbox / EQ / Mod / Delay / Reverb / Pre / NR
    const sp = resolveCatalogStompSpec(ef, false);
    return renderRealisticStompSvg(ef, uid, sp, light);
  }

  function renderRealisticStompSvg(ef, uid, sp, light = false) {
    const on = !!ef.enabled;
    const sfx = (h) => (on ? h : desatHex(h, 0.72));
    const fin = light ? lightModeFinish(sp.top, sp.bot, "#ebe3d4", "#cec2ad") : { top: sp.top, bot: sp.bot, isLightBody: false };
    const bodyTop = sfx(fin.top);
    const bodyBot = sfx(fin.bot);
    const isLightCh = light && fin.isLightBody;
    const bodyStroke = light ? (isLightCh ? mixHex(sfx(sp.accent), "#a89578", 0.42) : "rgba(255,255,255,0.45)") : "rgba(255,255,255,0.28)";
    const draw3dKnob = (k) => {
      const val = normParam(ef, k.p, 0.5);
      const deg = -135 + val * 270;
      const rad = ((deg - 90) * Math.PI) / 180;
      const x2 = k.x + (k.r - 1.5) * Math.cos(rad);
      const y2 = k.y + (k.r - 1.5) * Math.sin(rad);
      const kf = light ? (isLightCh ? "#2b2118" : (sp.knobCol || "#1e1a16")) : (sp.knobCol || "#14161d");
      const kStroke = light ? "rgba(255,252,245,0.58)" : "rgba(255,255,255,0.34)";
      const ptr = light ? (isLightCh ? "#fffdf7" : (sp.ptrCol || "#ffffff")) : (sp.ptrCol || "#f8fafc");
      const kShad = light ? "rgba(40,28,14,0.28)" : "rgba(0,0,0,0.48)";
      return `
        <circle cx="${k.x}" cy="${k.y + 1.2}" r="${k.r + 1.1}" fill="${kShad}"/>
        <circle cx="${k.x}" cy="${k.y}" r="${k.r}" fill="${kf}" stroke="${kStroke}" stroke-width="1.15"/>
        <line x1="${k.x}" y1="${k.y}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${ptr}" stroke-width="1.7" stroke-linecap="round"/>
      `;
    };
    const draw3dToggle = (t) => `
      <circle cx="${t.x}" cy="${t.y}" r="3.4" fill="${light ? "#e8decb" : "#94a3b8"}" stroke="${light ? "#6e5c42" : "#1e293b"}" stroke-width="1"/>
      <line x1="${t.x}" y1="${t.y}" x2="${t.x}" y2="${on ? t.y - 4.4 : t.y + 4.4}" stroke="${light ? "#2b2118" : "#f8fafc"}" stroke-width="2" stroke-linecap="round"/>
    `;
    const draw3dFoot = () => {
      if (sp.foot === "boss") {
        return `
          <rect x="23" y="88" width="74" height="34" rx="6" fill="${light ? (isLightCh ? "#d5c8b2" : "#272320") : "#12141a"}" stroke="${light ? (isLightCh ? "rgba(92,70,42,0.38)" : "rgba(255,255,255,0.3)") : "rgba(255,255,255,0.22)"}" stroke-width="1.3"/>
          <line x1="29" y1="95" x2="91" y2="95" stroke="${light ? (isLightCh ? "#a8967a" : "#4a433d") : "#334155"}" stroke-width="1.4"/>
          <line x1="29" y1="101" x2="91" y2="101" stroke="${light ? (isLightCh ? "#a8967a" : "#4a433d") : "#334155"}" stroke-width="1.2"/>
          <circle cx="60" cy="116" r="3" fill="${light ? "#fffdf7" : "#cbd5e1"}" stroke="${light ? "#7a684e" : "#475569"}" stroke-width="1"/>
        `;
      }
      if (sp.foot === "ts") {
        return `
          <rect x="33" y="92" width="54" height="28" rx="4" fill="${light ? (isLightCh ? "#d5c8b2" : "#272320") : "#101318"}" stroke="${light ? "rgba(255,255,255,0.32)" : "rgba(255,255,255,0.24)"}" stroke-width="1.2"/>
          <line x1="39" y1="101" x2="81" y2="101" stroke="${light ? (isLightCh ? "#a8967a" : "#4a433d") : "#334155"}" stroke-width="1.4"/>
          <line x1="39" y1="109" x2="81" y2="109" stroke="${light ? (isLightCh ? "#a8967a" : "#4a433d") : "#334155"}" stroke-width="1.4"/>
        `;
      }
      if (sp.foot === "dual") {
        return `
          <circle cx="38" cy="106" r="9.5" fill="${light ? "#9a8a74" : "#475569"}" stroke="${light ? "#fffdf8" : "#cbd5e1"}" stroke-width="1.2"/><circle cx="38" cy="106" r="6" fill="url(#${uid}sw)"/><circle cx="38" cy="106" r="2.6" fill="#fff"/>
          <circle cx="82" cy="106" r="9.5" fill="${light ? "#9a8a74" : "#475569"}" stroke="${light ? "#fffdf8" : "#cbd5e1"}" stroke-width="1.2"/><circle cx="82" cy="106" r="6" fill="url(#${uid}sw)"/><circle cx="82" cy="106" r="2.6" fill="#fff"/>
        `;
      }
      return `
        <circle cx="60" cy="104" r="12" fill="${light ? "#9a8a74" : "#475569"}" stroke="${light ? "#fffdf8" : "#cbd5e1"}" stroke-width="1.4"/>
        <circle cx="60" cy="104" r="8.6" fill="url(#${uid}sw)"/>
        <circle cx="60" cy="104" r="4" fill="${light ? "#fffdf8" : "#e2e8f0"}"/>
      `;
    };
    const fadersSvg = sp.faders
      ? `<rect x="23" y="29" width="74" height="50" rx="5" fill="${light ? "#efe6d6" : "#0b0d12"}" stroke="${light ? "rgba(92,70,42,0.34)" : "rgba(255,255,255,0.16)"}" stroke-width="1"/>` +
        Array.from({ length: sp.faders }, (_, i) => {
          const x = 30 + i * (60 / (sp.faders - 1));
          const v = normParam(ef, i, 0.5);
          const y = 72 - v * 34;
          return `<line x1="${x.toFixed(1)}" y1="35" x2="${x.toFixed(1)}" y2="73" stroke="${light ? "#a89578" : "#334155"}" stroke-width="2" stroke-linecap="round"/><rect x="${(x - 3.2).toFixed(1)}" y="${(y - 2.6).toFixed(1)}" width="6.4" height="5.2" rx="1.4" fill="${on ? sp.accent : "#8c7d66"}" stroke="${light ? "#3b2e21" : "#000"}" stroke-width="0.7"/>`;
        }).join("")
      : "";
    const cornerBadge = sp.cornerTag
      ? `<rect x="74" y="13" width="26" height="11" rx="3" fill="#6d28d9" stroke="#ddd6fe" stroke-width="0.8"/><text x="87" y="20.6" text-anchor="middle" font-family="Space Mono, monospace" font-size="6" font-weight="900" fill="#ffffff">${sp.cornerTag}</text>`
      : "";

    return `
      <svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${bodyTop}"/>
            <stop offset="100%" stop-color="${bodyBot}"/>
          </linearGradient>
          <radialGradient id="${uid}sw" cx="40%" cy="35%" r="60%">
            <stop offset="0%" stop-color="#ffffff"/><stop offset="60%" stop-color="${light ? "#d8cbb5" : "#94a3b8"}"/><stop offset="100%" stop-color="${light ? "#8c7a60" : "#334155"}"/>
          </radialGradient>
        </defs>
        <rect x="11" y="48" width="7" height="18" rx="2" fill="${light ? "#d8cbb5" : "#64748b"}" stroke="${light ? "#9b876a" : "none"}" stroke-width="0.8"/>
        <rect x="102" y="48" width="7" height="18" rx="2" fill="${light ? "#d8cbb5" : "#64748b"}" stroke="${light ? "#9b876a" : "none"}" stroke-width="0.8"/>
        <rect x="17" y="10" width="86" height="118" rx="14" fill="url(#${uid}b)" stroke="${bodyStroke}" stroke-width="1.6"/>
        <rect x="21" y="14" width="78" height="110" rx="11" fill="none" stroke="${light ? "rgba(64,46,24,0.22)" : "rgba(0,0,0,0.42)"}" stroke-width="1.2"/>
        <circle cx="26" cy="20" r="1.9" fill="${light ? (isLightCh ? "#9b886c" : "#ffffff") : "#cbd5e1"}" opacity="0.72"/><circle cx="94" cy="20" r="1.9" fill="${light ? (isLightCh ? "#9b886c" : "#ffffff") : "#cbd5e1"}" opacity="0.72"/>
        <circle cx="26" cy="118" r="1.9" fill="${light ? (isLightCh ? "#9b886c" : "#ffffff") : "#cbd5e1"}" opacity="0.72"/><circle cx="94" cy="118" r="1.9" fill="${light ? (isLightCh ? "#9b886c" : "#ffffff") : "#cbd5e1"}" opacity="0.72"/>
        ${sp.oled
          ? `<rect x="33" y="16" width="54" height="13" rx="3" fill="${light ? "#261e18" : "#06080d"}" stroke="${sp.accent}" stroke-width="1"/><text x="60" y="25" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="800" fill="${on ? sp.accent : "#94a3b8"}">${sp.badge}</text>`
          : `<circle cx="60" cy="20" r="3.8" fill="${on ? (sp.ledCol || "#ef4444") : (light ? "#d8cbb4" : "#1f2937")}" stroke="${light ? "#ffffff" : "#e2e8f0"}" stroke-width="1.1"/>${on ? `<circle cx="60" cy="20" r="7.5" fill="${sp.ledCol || "#ef4444"}" opacity="0.34"/>` : ""}`}
        ${cornerBadge}
        ${fadersSvg}
        ${(sp.knobs || []).map(draw3dKnob).join("")}
        ${(sp.toggles || []).map(draw3dToggle).join("")}
        ${sp.faders ? "" : `<rect x="24" y="69" width="72" height="15" rx="4" fill="${light ? (isLightCh ? "#2b2118" : "rgba(20,16,12,0.58)") : "rgba(0,0,0,0.52)"}" stroke="${light ? (isLightCh ? sp.accent : "rgba(255,255,255,0.34)") : "rgba(255,255,255,0.22)"}"/><text x="60" y="79" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="800" fill="#ffffff" letter-spacing="0.4">${sp.badge}</text>`}
        ${draw3dFoot()}
      </svg>
    `;
  }

  function resolveCatalogStompSpec(ef, strictOnly = false) {
    const fam = ef.familyName || "DST";
    const n = `${ef.algorithmName || ""}`.replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    const plate = _shortPlate(ef.algorithmName || fam, 9);
    const k1 = [{ x: 60, y: 45, r: 10.5, p: 0 }];
    const k2 = [{ x: 40, y: 44, r: 8.2, p: 0 }, { x: 80, y: 44, r: 8.2, p: 1 }];
    const k3 = [{ x: 35, y: 43, r: 7.4, p: 0 }, { x: 60, y: 43, r: 7.4, p: 1 }, { x: 85, y: 43, r: 7.4, p: 2 }];
    const kTri = [{ x: 36, y: 39, r: 7.4, p: 0 }, { x: 84, y: 39, r: 7.4, p: 1 }, { x: 60, y: 54, r: 7.4, p: 2 }];
    const k4 = [{ x: 37, y: 37, r: 6.4, p: 0 }, { x: 83, y: 37, r: 6.4, p: 1 }, { x: 37, y: 55, r: 6.4, p: 2 }, { x: 83, y: 55, r: 6.4, p: 3 }];
    const k5 = [{ x: 32, y: 40, r: 5.5, p: 0 }, { x: 60, y: 40, r: 5.5, p: 1 }, { x: 88, y: 40, r: 5.5, p: 2 }, { x: 43, y: 57, r: 5.5, p: 3 }, { x: 77, y: 57, r: 5.5, p: 4 }];

    if (fam === "EQ") {
      if (/dg\s*eq|darkglass.*eq/.test(n)) return { top: "#272a32", bot: "#0d0f14", accent: "#38bdf8", badge: "DG EQ9", realModel: "Darkglass 9-Band Bass EQ", faders: 7, foot: "stomp" };
      if (/gpf\s*eq6/.test(n)) return { top: "#291a42", bot: "#0f091a", accent: "#c084fc", badge: "EQ6 PLX", realModel: "Parallax 6-Band Bass EQ", faders: 6, foot: "stomp" };
      if (/gpf\s*eq9/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#facc15", badge: "GPF EQ9", realModel: "GP Forge 9-Band Graphic EQ", faders: 7, foot: "stomp" };
      if (/mess\s*eq/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#ef4444", badge: "MESA 5EQ", realModel: "Mesa/Boogie 5-Band EQ", faders: 5, foot: "stomp" };
      if (/guitar\s*eq\s*2|bass\s*eq\s*2|mxr/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#ef4444", badge: /bass/.test(n) ? "MXR BASS" : "MXR 10EQ", realModel: /bass/.test(n) ? "MXR M108S Bass EQ" : "MXR M108S 10-Band EQ", faders: 6, foot: "stomp" };
      if (/guitar\s*eq\s*1|bass\s*eq\s*1/.test(n)) return { top: "#e2e8f0", bot: "#94a3b8", accent: "#38bdf8", badge: /bass/.test(n) ? "GEB-7" : "GE-7", realModel: /bass/.test(n) ? "Boss GEB-7 Bass EQ" : "Boss GE-7 Graphic EQ", faders: 6, foot: "boss" };
      if (/hyper|para/.test(n)) return { top: "#b59449", bot: "#5c4418", accent: "#fde047", badge: "HYPER EQ", realModel: "Studio 10-Band Graphic EQ", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      return strictOnly ? null : { top: "#e2e8f0", bot: "#94a3b8", accent: "#38bdf8", badge: "GE-7", realModel: "Boss GE-7 Graphic EQ", faders: 6, foot: "boss" };
    }
    if (fam === "NR") {
      if (/gpf\s*gate|gate\s*sc|zuul/.test(n)) return { top: "#1c1d24", bot: "#090a0d", accent: "#22d3ee", ledCol: "#22d3ee", badge: "ZUUL SC", realModel: "Fortin Zuul Sidechain Gate", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/gate\s*1|decim/.test(n)) return { top: "#1e3a5f", bot: "#0c192c", accent: "#38bdf8", badge: "DECIMAT", realModel: "ISP Decimator", knobs: k1, toggles: [{ x: 82, y: 34 }], foot: "stomp" };
      if (/gate\s*2/.test(n)) return { top: "#94a3b8", bot: "#334155", accent: "#38bdf8", badge: "ISP G2", realModel: "ISP Decimator G-String II", knobs: k2, toggles: [{ x: 82, y: 34 }], foot: "stomp" };
      if (/gate\s*3|ns-?2/.test(n)) return { top: "#cbd5e1", bot: "#475569", accent: "#22c55e", badge: "BOSS NS2", realModel: "Boss NS-2 Noise Suppressor", knobs: k3, foot: "boss" };
      if (/swell/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: "SG-1 SWL", realModel: "Boss SG-1 Slow Gear", knobs: k2, foot: "stomp" };
      return strictOnly ? null : { top: "#1e3a5f", bot: "#0c192c", accent: "#38bdf8", badge: "DECIMAT", realModel: "ISP Decimator", knobs: k2, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
    }
    if (fam === "DST" || fam === "PRE") {
      // ==================== GP FORGE REAL HARDWARE STOMPBOX SKINS ====================
      if (/eq\s*-\s*fortin|fortin.*eq/.test(n)) return { top: "#1b1c22", bot: "#09090c", accent: "#ef4444", ledCol: "#ef4444", badge: "FRTN EQ9", realModel: "Fortin 9-Band Graphic EQ", faders: 7, foot: "stomp" };
      if (/gp\s*grind/.test(n)) return { top: "#1a1b20", bot: "#09090b", accent: "#ef4444", ledCol: "#ef4444", knobCol: "#27272a", ptrCol: "#ef4444", badge: "GRIND", realModel: "Fortin Grind Boost", knobs: k1, foot: "stomp" };
      if (/gp\s*hexdrive|hexdrive/.test(n)) return { top: "#166534", bot: "#062111", accent: "#4ade80", ledCol: "#4ade80", knobCol: "#111318", ptrCol: "#4ade80", badge: "HEXDRIVE", realModel: "Fortin Hexdrive OD", knobs: kTri, foot: "stomp" };
      if (/gp-?petrucci\s*drive|jp\s*drive/.test(n)) return { top: "#1e2638", bot: "#0a0e18", accent: "#60a5fa", ledCol: "#38bdf8", knobCol: "#d4af37", ptrCol: "#111", badge: "JP DRIVE", realModel: "Archetype: Petrucci Overdrive", knobs: kTri, foot: "stomp" };
      if (/gp\s*gojira\s*drt/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#f4f4f5", ledCol: "#ef4444", badge: "DRT RAT", realModel: "ProCo RAT 'DRT' (Gojira)", knobs: k3, foot: "stomp" };
      if (/gp\s*gojira\s*od/.test(n)) return { top: "#15803d", bot: "#062e16", accent: "#86efac", ledCol: "#4ade80", badge: "GOJ OD", realModel: "Tube Screamer OD (Gojira)", knobs: kTri, foot: "ts" };
      if (/gp\s*gojira\s*wow/.test(n)) return { top: "#dc2626", bot: "#7f1d1d", accent: "#fca5a5", ledCol: "#ef4444", badge: "GOJ WOW", realModel: "DigiTech Whammy 'WOW' (Gojira)", knobs: k3, oled: true, foot: "stomp" };
      if (/gp\s*gojira\s*oct/.test(n)) return { top: "#475569", bot: "#1e293b", accent: "#fbbf24", ledCol: "#fbbf24", badge: "GOJ OCT", realModel: "Gojira Sub-Octaver", knobs: k3, foot: "stomp" };
      if (/gp\s*asato\s*drive\s*1/.test(n)) return { top: "#d4af37", bot: "#7a5b18", accent: "#fef08a", ledCol: "#fbbf24", knobCol: "#5c1620", badge: "ASAT OD1", realModel: "Asato Drive 1 (Klon-Style)", knobs: k4, foot: "stomp" };
      if (/gp\s*asato\s*drive\s*2/.test(n)) return { top: "#0f766e", bot: "#083344", accent: "#fde68a", ledCol: "#fbbf24", knobCol: "#faf5eb", ptrCol: "#111", badge: "ASAT OD2", realModel: "Asato Drive 2 (Bluesbreaker)", knobs: k3, foot: "stomp" };
      if (/gp\s*asato\s*comp/.test(n)) return { top: "#e2d5be", bot: "#9e8d70", accent: "#f59e0b", ledCol: "#f59e0b", knobCol: "#1e1a16", badge: "ASAT CMP", realModel: "Asato Studio Compressor", knobs: k4, foot: "stomp" };
      if (/gp\s*henson\s*od/.test(n)) return { top: "#e08eab", bot: "#833455", accent: "#fbcfe8", ledCol: "#f472b6", knobCol: "#fffdf8", ptrCol: "#3b1224", badge: "HNSN OD", realModel: "Tim Henson Boost / Overdrive", knobs: kTri, foot: "stomp" };
      if (/gp\s*plini\s*od/.test(n)) return { top: "#e2e8f0", bot: "#94a3b8", accent: "#0284c7", ledCol: "#38bdf8", knobCol: "#18181b", badge: "PLINI OD", realModel: "Archetype: Plini Overdrive", knobs: kTri, foot: "stomp" };
      if (/gp\s*misha\s*drive/.test(n)) return { top: "#181b22", bot: "#090a0d", accent: "#38bdf8", ledCol: "#38bdf8", knobCol: "#111318", ptrCol: "#38bdf8", badge: "PREC DRV", realModel: "Horizon Precision Drive (Misha)", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/gp\s*misha\s*comp/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#7dd3fc", ledCol: "#38bdf8", knobCol: "#cbd5e1", ptrCol: "#0f172a", badge: "MSH CMP", realModel: "Misha Precision Compressor", knobs: k5, foot: "stomp" };
      if (/gp\s*misha\s*laser/.test(n)) return { top: "#9d174d", bot: "#3b0724", accent: "#f472b6", ledCol: "#f472b6", badge: "LASER", realModel: "Misha Laser Synth Filter", knobs: k5, oled: true, foot: "stomp" };
      if (/gp\s*misha\s*oct/.test(n)) return { top: "#6d28d9", bot: "#2e1065", accent: "#67e8f9", ledCol: "#a78bfa", badge: "MSH OCT", realModel: "Misha Poly Octaver", knobs: k3, foot: "stomp" };
      if (/gp\s*pathos/.test(n)) return { top: "#94a3b8", bot: "#334155", accent: "#f87171", ledCol: "#ef4444", knobCol: "#18181b", badge: "PATHOS", realModel: "Abasi Concepts Pathos", knobs: k5, toggles: [{ x: 60, y: 32 }], foot: "stomp" };
      if (/gp\s*abasi\s*logos/.test(n)) return { top: "#a16236", bot: "#4a2510", accent: "#fde047", ledCol: "#fbbf24", knobCol: "#faf5eb", ptrCol: "#1c120a", badge: "LOGOS", realModel: "Abasi Concepts Logos Comp", knobs: k3, foot: "stomp" };
      if (/gp\s*rabea\s*synth/.test(n)) return { top: "#221e2b", bot: "#0a0810", accent: "#c084fc", ledCol: "#c084fc", badge: "OVERLORD", realModel: "Overlord Analog Mono Synth", knobs: k5, oled: true, foot: "dual" };
      if (/gpf\s*mono\s*synth/.test(n)) return { top: "#1e1b4b", bot: "#070614", accent: "#22d3ee", ledCol: "#22d3ee", badge: "MONO SYN", realModel: "Moog-Style Analog Mono Synth", knobs: k5, oled: true, foot: "dual" };
      if (/gpf\s*pitch\s*fix/.test(n)) return { top: "#334155", bot: "#0f172a", accent: "#34d399", ledCol: "#34d399", badge: "PTCH FIX", realModel: "Polyphonic Pitch Shifter", knobs: k4, oled: true, foot: "stomp" };
      if (/gpf\s*transpose/.test(n)) return { top: "#991b1b", bot: "#2b0808", accent: "#f87171", ledCol: "#ef4444", knobCol: "#18181b", ptrCol: "#f87171", badge: "TRANSPS", realModel: "DigiTech Drop / Transpose", knobs: k1, foot: "stomp" };
      if (/dg\s*b7k/.test(n)) return { top: "#272a30", bot: "#0d0f12", accent: "#38bdf8", ledCol: "#38bdf8", knobCol: "#cbd5e1", ptrCol: "#0f172a", badge: "B7K ULTR", realModel: "Darkglass Microtubes B7K Ultra", knobs: k5, toggles: [{ x: 46, y: 29 }, { x: 74, y: 29 }], foot: "dual" };
      if (/dg\s*vdu/.test(n)) return { top: "#cbd5e1", bot: "#64748b", accent: "#fbbf24", ledCol: "#fbbf24", knobCol: "#1e293b", ptrCol: "#ffffff", badge: "DG VINT", realModel: "Darkglass Vintage Ultra (VMT)", knobs: k5, toggles: [{ x: 46, y: 29 }, { x: 74, y: 29 }], foot: "dual" };
      if (/dg\s*fuzz/.test(n)) return { top: "#334155", bot: "#0f172a", accent: "#fb923c", ledCol: "#fb923c", knobCol: "#e2e8f0", ptrCol: "#0f172a", badge: "DUALITY", realModel: "Darkglass Duality Bass Fuzz", knobs: k4, foot: "stomp" };
      if (/dg\s*comp/.test(n)) return { top: "#cbd5e1", bot: "#64748b", accent: "#38bdf8", ledCol: "#38bdf8", knobCol: "#18181b", badge: "HYPER LM", realModel: "Darkglass Hyper Luminal Comp", knobs: k3, foot: "stomp" };
      if (/dg\s*auto\s*wah/.test(n)) return { top: "#475569", bot: "#1e293b", accent: "#22d3ee", ledCol: "#22d3ee", knobCol: "#f1f5f9", ptrCol: "#0f172a", badge: "DG WAH", realModel: "Darkglass Envelope Filter", knobs: k4, foot: "stomp" };
      if (/dg\s*octaver/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#a78bfa", ledCol: "#a78bfa", knobCol: "#cbd5e1", ptrCol: "#0f172a", badge: "DG OCT", realModel: "Darkglass Harmonic Octaver", knobs: k3, foot: "stomp" };

      // ==================== OFFICIAL VALETON GP-200 DST & PRE MODELS + BOUTIQUE NAM PEDALS ====================
      if (/snaptone/.test(n)) return { top: "#362a5c", bot: "#130e24", accent: "#c084fc", ledCol: "#a855f7", badge: "SNAPTONE", realModel: "Valeton SnapTone Neural", knobs: k3, oled: true, foot: "stomp" };
      if (/nobels|odr\s?1/.test(n)) return { top: "#15803d", bot: "#052e16", accent: "#86efac", badge: "ODR-1", realModel: "Nobels ODR-1 Natural OD", knobs: k3, foot: "stomp" };
      if (/vemuram|jan\s?ray/.test(n)) return { top: "#b45309", bot: "#451a03", accent: "#fde68a", knobCol: "#18181b", badge: "JAN RAY", realModel: "Vemuram Jan Ray", knobs: k4, foot: "stomp" };
      if (/browne|protein/.test(n)) return { top: "#166534", bot: "#062e16", accent: "#bbf7d0", knobCol: "#f8fafc", ptrCol: "#111", badge: "PROTEIN", realModel: "Browne Protein Dual OD", knobs: k5, foot: "dual" };
      if (/1981|\bdrv\b/.test(n)) return { top: "#e2e8f0", bot: "#94a3b8", accent: "#0f172a", knobCol: "#18181b", badge: "1981 DRV", realModel: "1981 Inventions DRV", knobs: k3, foot: "stomp" };
      if (/plumes/.test(n)) return { top: "#65a30d", bot: "#365314", accent: "#d9f99d", badge: "PLUMES", realModel: "EQD Plumes Overdrive", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/king\s?of\s?tone|\bkot\b/.test(n)) return { top: "#6d28d9", bot: "#2e1065", accent: "#fde047", badge: "K.O.T.", realModel: "Analog.Man King of Tone", knobs: k4, foot: "dual" };
      if (/fortin\s?33/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#ef4444", badge: "FORTIN 33", realModel: "Fortin 33 Boost", knobs: k1, foot: "stomp" };
      if (/alpha\s?omega/.test(n)) return { top: "#272a30", bot: "#0d0f12", accent: "#ef4444", ledCol: "#ef4444", knobCol: "#cbd5e1", ptrCol: "#0f172a", badge: "ALPHA OMG", realModel: "Darkglass Alpha Omega", knobs: k5, foot: "dual" };
      if (/strymon|sunset|riverside|iridium/.test(n)) return { top: "#b91c1c", bot: "#450a0a", accent: "#fde68a", badge: /irid/.test(n) ? "IRIDIUM" : (/river/.test(n) ? "RIVERSIDE" : "SUNSET"), realModel: /irid/.test(n) ? "Strymon Iridium" : (/river/.test(n) ? "Strymon Riverside" : "Strymon Sunset"), knobs: k5, foot: "dual" };
      if (/green\s?od|od\s?9|od\s?808|scream|ts\s?9|ts\s?808|ts\s?10|tube\s?scream|maxon/.test(n)) {
        const is9 = /9/.test(n);
        const isScream = /scream/.test(n);
        return { top: "#22c55e", bot: "#14532d", accent: "#4ade80", badge: is9 ? "TS-9" : (/ts\s?10/.test(n) ? "TS-10" : "TS-808"), realModel: is9 ? "Ibanez TS9 Tube Screamer" : (isScream ? "Tube Screamer Hot-Mod" : "Ibanez TS-808 Tube Screamer"), knobs: kTri, foot: "ts" };
      }
      if (/^tube$|tube\s?driver/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#f59e0b", badge: "TUBE DRV", realModel: "B.K. Butler Tube Driver", knobs: k4, foot: "stomp" };
      if (/penesas|klon|centaur|archer|tumnus|\bktr\b/.test(n)) return { top: /\bktr\b/.test(n) ? "#b91c1c" : "#d4af37", bot: /\bktr\b/.test(n) ? "#450a0a" : "#7c5c1f", accent: "#fde047", knobCol: "#5c1620", badge: /\bktr\b/.test(n) ? "KLON KTR" : "KLON", realModel: /\bktr\b/.test(n) ? "Klon KTR" : "Klon Centaur", knobs: k3, foot: "stomp" };
      if (/swarm/.test(n)) return { top: "#1e293b", bot: "#0f172a", accent: "#38bdf8", badge: "SOV-2 OD", realModel: "Providence SOV-2 Stampede OD", knobs: k3, foot: "stomp" };
      if (/empire\s?od|prince\s?of\s?tone|\bpot\b/.test(n)) return { top: "#6d28d9", bot: "#2e1065", accent: "#e9d5ff", badge: "PRINCE", realModel: "Analog.Man Prince of Tone", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/blues\s?master|bluesbreaker|morning\s?glory/.test(n)) return { top: "#1e293b", bot: "#090d16", accent: "#93c5fd", badge: "BLUESBRK", realModel: "Marshall Bluesbreaker", knobs: k3, foot: "stomp" };
      if (/yellow\s?od|\bod\s?1\b/.test(n)) return { top: "#facc15", bot: "#a16207", accent: "#fef08a", badge: "BOSS OD1", realModel: "Boss OD-1 OverDrive", knobs: kTri, foot: "boss" };
      if (/bass\s?od|odb\s?3?/.test(n)) return { top: "#facc15", bot: "#a16207", accent: "#fef08a", badge: "ODB-3", realModel: "Boss ODB-3 Bass OverDrive", knobs: kTri, foot: "boss" };
      if (/super\s?od|\bsd\s?1\b/.test(n)) return { top: "#facc15", bot: "#a16207", accent: "#fef08a", badge: "BOSS SD1", realModel: "Boss SD-1 Super OverDrive", knobs: kTri, foot: "boss" };
      if (/blues\s?od|blues\s?driver|\bbd\s?2\b/.test(n)) return { top: "#2563eb", bot: "#1e3a8a", accent: "#93c5fd", badge: "BOSS BD2", realModel: "Boss BD-2 Blues Driver", knobs: kTri, foot: "boss" };
      if (/force|\bocd\b|obsess|fulltone/.test(n)) return { top: "#f1f5f9", bot: "#94a3b8", accent: "#0f172a", badge: "OCD", realModel: "Fulltone OCD", knobs: kTri, toggles: [{ x: 60, y: 34 }], foot: "stomp" };
      if (/taichi|zen\s?drive|dumble/.test(n)) return { top: "#1f2937", bot: "#090a0f", accent: "#fde68a", knobCol: "#f8fafc", ptrCol: "#111", badge: "ZENDRIVE", realModel: "Hermida Audio Zendrive", knobs: k4, foot: "stomp" };
      if (/timmy/.test(n)) return { top: "#0284c7", bot: "#0c4a6e", accent: "#7dd3fc", badge: "TIMMY", realModel: "Paul Cochrane Timmy OD", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/precise|precision|horizon/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#38bdf8", badge: "PREC DRV", realModel: "Horizon Precision Drive", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/lazaro|muff|big\s?muff/.test(n)) return { top: "#71717a", bot: "#27272a", accent: "#ef4444", badge: "BIG MUFF", realModel: "EHX Big Muff Pi", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/red\s?haze|fuzz\s?face/.test(n)) return { top: "#dc2626", bot: "#7f1d1d", accent: "#fca5a5", badge: "FUZZ FC", realModel: "Dallas-Arbiter Fuzz Face", knobs: k2, foot: "stomp" };
      if (/sora|bender|fuzz/.test(n)) return { top: "#a16207", bot: "#422006", accent: "#fde047", badge: "TONE BND", realModel: "Sola Sound Tone Bender", knobs: k2, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/plustortion|dist\+|mxr\s?dist/.test(n)) return { top: "#eab308", bot: "#854d0e", accent: "#fef08a", badge: "MXR D+", realModel: "MXR M104 Distortion+", knobs: k2, foot: "stomp" };
      if (/master\s?dist|shredmaster/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#facc15", badge: "SHREDMST", realModel: "Marshall ShredMaster", knobs: k4, foot: "stomp" };
      if (/master\s?od|drivemaster/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#facc15", badge: "DRVMAST", realModel: "Marshall DriveMaster", knobs: k4, foot: "stomp" };
      if (/chief|guv\s?nor/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#facc15", badge: "GUV'NOR", realModel: "Marshall Guv'nor", knobs: k4, foot: "stomp" };
      if (/sm\s?dist|\bds\s?1\b|\bds\s?2\b/.test(n)) return { top: "#f97316", bot: "#9a3412", accent: "#fdba74", badge: /ds\s?2/.test(n) ? "BOSS DS2" : "BOSS DS1", realModel: /ds\s?2/.test(n) ? "Boss DS-2 Turbo Distortion" : "Boss DS-1 Distortion", knobs: kTri, foot: "boss" };
      if (/flex\s?od|bb\s?pre/.test(n)) return { top: "#f97316", bot: "#9a3412", accent: "#fdba74", badge: "XOTIC BB", realModel: "Xotic BB Preamp", knobs: kTri, foot: "stomp" };
      if (/darktale|\brat\b|proco/.test(n)) return { top: "#27272a", bot: "#09090b", accent: "#f8fafc", badge: "PROCO RAT", realModel: "ProCo RAT", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/revolt|riot/.test(n)) return { top: "#7e22ce", bot: "#3b0764", accent: "#d8b4fe", badge: "SUHR RIOT", realModel: "Suhr Riot Distortion", knobs: k3, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/revv/.test(n)) return { top: "#7e22ce", bot: "#3b0764", accent: "#d8b4fe", badge: /g4/.test(n) ? "REVV G4" : "REVV G3", realModel: /g4/.test(n) ? "Revv G4 Distortion" : "Revv G3 Distortion", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/flagman|be\s?od|friedman/.test(n)) return { top: "#1c1917", bot: "#09090b", accent: "#facc15", knobCol: "#d4af37", ptrCol: "#111", badge: "BE-OD", realModel: "Friedman BE-OD", knobs: k4, foot: "stomp" };
      if (/la\s?charger|crunch\s?box|angry\s?charlie/.test(n)) return { top: "#b91c1c", bot: "#450a0a", accent: "#fca5a5", badge: "CRUNCH BX", realModel: "MI Audio Crunch Box", knobs: k3, foot: "stomp" };
      if (/bass\s?hammer|tone\s?hammer/.test(n)) return { top: "#1f2937", bot: "#09090b", accent: "#eab308", badge: "TONE HMR", realModel: "Aguilar Tone Hammer", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/black\s?bass|sansamp|tech\s?21|vt\s?bass|darkglass|b7k|b3k|microtubes/.test(n)) return { top: "#1f2937", bot: "#09090b", accent: /sansamp|tech\s?21|vt\s?bass/.test(n) ? "#f59e0b" : "#38bdf8", badge: /sansamp|tech\s?21|vt\s?bass/.test(n) ? "SANSAMP" : "B7K BASS", realModel: /sansamp|tech\s?21|vt\s?bass/.test(n) ? "Tech 21 SansAmp Bass" : "Darkglass Microtubes B7K", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/metal\s?zone|\bmt\s?2\b|\bhm\s?2\b/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#f97316", badge: /hm/.test(n) ? "HM-2" : "MT-2", realModel: /hm/.test(n) ? "Boss HM-2 Heavy Metal" : "Boss MT-2 Metal Zone", knobs: k4, foot: "boss" };
      if (/14\s?boost|grind/.test(n)) return { top: "#18181b", bot: "#09090b", accent: "#ef4444", badge: "GRIND", realModel: "Fortin Grind Boost", knobs: k1, foot: "stomp" };
      if (/micro\s?boost|micro\s?amp/.test(n)) return { top: "#e2e8f0", bot: "#64748b", accent: "#f59e0b", badge: "MICRO AMP", realModel: "MXR M133 Micro Amp", knobs: k1, foot: "stomp" };
      if (/ac\s?boost/.test(n)) return { top: "#eab308", bot: "#854d0e", accent: "#fef08a", badge: "XOTIC AC", realModel: "Xotic AC Booster", knobs: k4, foot: "stomp" };
      if (/b-?boost/.test(n)) return { top: "#f97316", bot: "#9a3412", accent: "#fed7aa", badge: "XOTIC BB", realModel: "Xotic BB Preamp", knobs: k4, foot: "stomp" };
      if (/p-?boost/.test(n)) return { top: "#e2e8f0", bot: "#94a3b8", accent: "#38bdf8", badge: "RC BOOST", realModel: "Xotic RC Booster", knobs: k4, foot: "stomp" };
      if (/fat\s?bb/.test(n)) return { top: "#334155", bot: "#0f172a", accent: "#fbbf24", badge: "FAT BOOST", realModel: "Fulltone Fat-Boost", knobs: k3, foot: "stomp" };
      if (/boost|ep\s?boost/.test(n)) return { top: "#1f2937", bot: "#09090b", accent: "#f59e0b", badge: "EP BOOST", realModel: "Xotic EP Booster", knobs: k1, toggles: [{ x: 82, y: 34 }], foot: "stomp" };
      if (/comp4|keeley/.test(n)) return { top: "#94a3b8", bot: "#334155", accent: "#38bdf8", badge: "KEELEY C4", realModel: "Keeley 4-Knob Compressor", knobs: k4, foot: "stomp" };
      if (/s-?comp/.test(n)) return { top: "#dc2626", bot: "#7f1d1d", accent: "#fca5a5", badge: "DYNA CMP", realModel: "MXR Dyna Comp", knobs: k2, foot: "stomp" };
      if (/comp|ross/.test(n)) return { top: "#dc2626", bot: "#7f1d1d", accent: "#fca5a5", badge: "ROSS CMP", realModel: "Ross Compressor", knobs: k2, foot: "stomp" };
      if (/hammy|whammy/.test(n)) return { top: "#dc2626", bot: "#7f1d1d", accent: "#fca5a5", badge: "WHAMMY", realModel: "DigiTech Whammy", knobs: k3, oled: true, foot: "stomp" };
      if (/p-?bend/.test(n)) return { top: "#be123c", bot: "#4c0519", accent: "#fda4af", badge: "P-BEND", realModel: "Pitch Bend / Whammy", knobs: k3, foot: "stomp" };
      if (/octa|pitch|pog|harmony/.test(n)) {
        const b = /oct/.test(n) ? "POG OCT" : (/harm/.test(n) ? "HARMONY" : "PITCH");
        const rm = /oct/.test(n) ? "EHX POG Octaver" : (/harm/.test(n) ? "Boss PS-6 Harmonist" : "Polyphonic Pitch Shifter");
        return { top: "#be123c", bot: "#4c0519", accent: "#fda4af", badge: b, realModel: rm, knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      }
      if (/ac\s?ref/.test(n)) return { top: "#b45309", bot: "#451a03", accent: "#fde68a", badge: "AC REFIN", realModel: "Acoustic Guitar Refiner", knobs: k3, foot: "boss" };
      if (/ac\s?sim/.test(n)) return { top: "#b45309", bot: "#451a03", accent: "#fde68a", badge: "BOSS AC3", realModel: "Boss AC-3 Acoustic Simulator", knobs: k3, foot: "boss" };
      if (/ring\s?mod/.test(n)) return { top: "#db2777", bot: "#500724", accent: "#f9a8d4", badge: "RING MOD", realModel: "Moogerfooger MF-102 Ring Mod", knobs: k3, foot: "stomp" };
      if (/saturate/.test(n)) return { top: "#9a3412", bot: "#431407", accent: "#fdba74", badge: "TAPE SAT", realModel: "Strymon Deco Tape Saturation", knobs: k3, foot: "stomp" };
      if (/swell/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: "SG-1 SWL", realModel: "Boss SG-1 Slow Gear", knobs: k2, foot: "stomp" };
      if (/hold|freeze/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#93c5fd", badge: /hold/.test(n) ? "HOLD" : "FREEZE", realModel: "EHX Freeze Sound Retainer", knobs: k2, foot: "stomp" };
      if (/wah|step/.test(n)) {
        const b = /step/.test(n) ? "STEP FLT" : (/t-?wah/.test(n) ? "TOUCH WAH" : "AUTO WAH");
        const rm = /step/.test(n) ? "ZVex Seek Wah / Step Filter" : (/t-?wah/.test(n) ? "Boss TW-1 Touch Wah" : "Envelope Auto-Wah");
        return { top: "#7c3aed", bot: "#3b0764", accent: "#d8b4fe", badge: b, realModel: rm, knobs: k3, foot: "stomp" };
      }
      if (strictOnly) return null;
      return fam === "PRE"
        ? { top: "#2563eb", bot: "#172554", accent: "#93c5fd", badge: plate, realModel: ef.algorithmName || "Pre Effect", knobs: k2, foot: "stomp" }
        : { top: "#c2410c", bot: "#431407", accent: "#fb923c", badge: plate, realModel: ef.algorithmName || "Drive Pedal", knobs: kTri, foot: "stomp" };
    }
    if (fam === "MOD") {
      if (/dg\s*chorus/.test(n)) return { top: "#1e3a5f", bot: "#0b192c", accent: "#67e8f9", ledCol: "#38bdf8", knobCol: "#cbd5e1", ptrCol: "#0f172a", badge: "DG CHOR", realModel: "Darkglass Bass Chorus", knobs: k4, foot: "stomp" };
      if (/gp\s*asato\s*mod/.test(n)) return { top: "#0d9488", bot: "#115e59", accent: "#fde68a", ledCol: "#fbbf24", knobCol: "#faf5eb", ptrCol: "#111", badge: "ASAT MOD", realModel: "Asato Chorus / Vibrato", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/gp\s*gojira\s*chorus/.test(n)) return { top: "#2563eb", bot: "#172554", accent: "#93c5fd", ledCol: "#60a5fa", knobCol: "#e2e8f0", ptrCol: "#0f172a", badge: "GOJ CHOR", realModel: "Gojira Stereo Chorus", knobs: k4, foot: "stomp" };
      if (/gp\s*gojira\s*phaser/.test(n)) return { top: "#ea580c", bot: "#7c2d12", accent: "#fed7aa", ledCol: "#fb923c", badge: "GOJ PHAS", realModel: "Gojira Vintage Phaser", knobs: k1, foot: "stomp" };
      if (/gp\s*misha\s*mod/.test(n)) return { top: "#1e3a8a", bot: "#0f172a", accent: "#2dd4bf", ledCol: "#2dd4bf", badge: "MSH MOD", realModel: "Misha Stereo Modulator", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "stomp" };
      if (/gp\s*petrucci\s*flanger/.test(n)) return { top: "#6b21a8", bot: "#2e1065", accent: "#e9d5ff", ledCol: "#c084fc", knobCol: "#cbd5e1", ptrCol: "#111", badge: "JP FLANG", realModel: "Archetype: Petrucci Flanger", knobs: k4, foot: "stomp" };
      if (/s-?phase/.test(n)) return { top: "#ea580c", bot: "#7c2d12", accent: "#fed7aa", badge: "SM STONE", realModel: "EHX Small Stone Phaser", knobs: k1, toggles: [{ x: 84, y: 34 }], foot: "stomp" };
      if (/g-?phase/.test(n)) return { top: "#ea580c", bot: "#7c2d12", accent: "#fed7aa", badge: "PHASE100", realModel: "MXR Phase 100", knobs: k2, toggles: [{ x: 84, y: 34 }], foot: "stomp" };
      if (/pan\s?phase/.test(n)) return { top: "#ea580c", bot: "#7c2d12", accent: "#fed7aa", badge: "PAN PHAS", realModel: "Stereo Panning Phaser", knobs: k3, foot: "stomp" };
      if (/phase/.test(n)) return { top: "#ea580c", bot: "#7c2d12", accent: "#fed7aa", badge: "PHASE 90", realModel: "MXR M101 Phase 90", knobs: k1, toggles: [{ x: 84, y: 34 }], foot: "stomp" };
      if (/a-?chorus/.test(n)) return { top: "#0284c7", bot: "#0c4a6e", accent: "#7dd3fc", badge: "BOSS CE1", realModel: "Boss CE-1 Chorus Ensemble", knobs: k2, toggles: [{ x: 60, y: 56 }], foot: "boss" };
      if (/g-?chorus/.test(n)) return { top: "#0284c7", bot: "#0c4a6e", accent: "#7dd3fc", badge: "BOSS CE2", realModel: "Boss CE-2 Chorus", knobs: k2, toggles: [{ x: 60, y: 56 }], foot: "boss" };
      if (/c-?chorus/.test(n)) return { top: "#0369a1", bot: "#082f49", accent: "#7dd3fc", badge: "SM CLONE", realModel: "EHX Small Clone Chorus", knobs: k2, toggles: [{ x: 60, y: 56 }], foot: "stomp" };
      if (/b-?chorus/.test(n)) return { top: "#0284c7", bot: "#0c4a6e", accent: "#7dd3fc", badge: "CEB-3", realModel: "Boss CEB-3 Bass Chorus", knobs: k3, foot: "boss" };
      if (/m-?chorus|chorus/.test(n)) return { top: "#0284c7", bot: "#0c4a6e", accent: "#7dd3fc", badge: "TRI-CHOR", realModel: "Dytronics Tri-Stereo Chorus", knobs: k3, foot: "boss" };
      if (/trem\s*jet/.test(n)) return { top: "#7e22ce", bot: "#3b0764", accent: "#e9d5ff", badge: "TRM FLG", realModel: "Tremolo Jet Flanger", knobs: k4, foot: "stomp" };
      if (/b-?jet/.test(n)) return { top: "#7e22ce", bot: "#3b0764", accent: "#e9d5ff", badge: "BASS FLG", realModel: "Bass Jet Flanger", knobs: k4, foot: "stomp" };
      if (/n-?jet/.test(n)) return { top: "#7e22ce", bot: "#3b0764", accent: "#e9d5ff", badge: "TZ FLANG", realModel: "Through-Zero Jet Flanger", knobs: k4, foot: "stomp" };
      if (/jet|flang/.test(n)) return { top: "#7e22ce", bot: "#3b0764", accent: "#e9d5ff", badge: "MISTRESS", realModel: "EHX Electric Mistress Flanger", knobs: k4, foot: "stomp" };
      if (/v-?roto/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: "LESLIE", realModel: "Leslie 122 Rotary Speaker", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "dual" };
      if (/g-?roto|roto/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: "VIBRATON", realModel: "Fender Vibratone Rotary", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "dual" };
      if (/vibrato/.test(n)) return { top: "#1d4ed8", bot: "#1e1b4b", accent: "#93c5fd", badge: "BOSS VB2", realModel: /t$/.test(n) ? "Boss VB-2 Vibrato (Tap)" : "Boss VB-2 Vibrato", knobs: k3, foot: "boss" };
      if (/m-?vibe/.test(n)) return { top: "#1e1b4b", bot: "#09081a", accent: "#818cf8", badge: "M-VIBE", realModel: "Voodoo Lab Micro-Vibe", knobs: k2, foot: "stomp" };
      if (/vibe/.test(n)) return { top: "#1e1b4b", bot: "#09081a", accent: "#818cf8", badge: "UNI-VIBE", realModel: "Shin-ei Uni-Vibe", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/o-?trem/.test(n)) return { top: "#059669", bot: "#064e3b", accent: "#6ee7b7", badge: "TRM-1", realModel: "Demeter TRM-1 Tremulator", knobs: k2, foot: "stomp" };
      if (/bias\s?trem/.test(n)) return { top: "#059669", bot: "#064e3b", accent: "#6ee7b7", badge: "BIAS TRM", realModel: "Fender Tube Bias Tremolo", knobs: k3, foot: "boss" };
      if (/triangle\s?trem/.test(n)) return { top: "#059669", bot: "#064e3b", accent: "#6ee7b7", badge: "TRI TREM", realModel: "Triangle Wave Tremolo", knobs: k3, foot: "boss" };
      if (/trem/.test(n)) return { top: "#059669", bot: "#064e3b", accent: "#6ee7b7", badge: "SINE TRM", realModel: "Optical Sine Tremolo", knobs: k3, foot: "boss" };
      if (/detune/.test(n)) return { top: "#0891b2", bot: "#164e63", accent: "#67e8f9", badge: "MICROPCH", realModel: "Eventide H3000 MicroPitch", knobs: k3, foot: "stomp" };
      if (/bit|ring/.test(n)) return { top: "#db2777", bot: "#500724", accent: "#f9a8d4", badge: "BITCRSH", realModel: "Lo-Fi Bitcrusher", knobs: k3, foot: "stomp" };
      if (/swell/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: "SG-1 SWL", realModel: "Boss SG-1 Slow Gear", knobs: k2, foot: "stomp" };
      if (/hold|freeze/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#93c5fd", badge: /hold/.test(n) ? "HOLD" : "FREEZE", realModel: "EHX Freeze Sound Retainer", knobs: k2, foot: "stomp" };
      return { top: "#0891b2", bot: "#164e63", accent: "#67e8f9", badge: plate, realModel: ef.algorithmName || "Modulation", knobs: k3, foot: "stomp" };
    }
    if (fam === "DLY") {
      if (/dg\s*delay/.test(n)) return { top: "#1e293b", bot: "#090d14", accent: "#38bdf8", ledCol: "#38bdf8", knobCol: "#cbd5e1", ptrCol: "#0f172a", badge: "DG DLY", realModel: "Darkglass Studio Delay", knobs: k5, oled: true, foot: "dual" };
      if (/gp\s*asato\s*echo/.test(n)) return { top: "#14532d", bot: "#052e16", accent: "#fde68a", ledCol: "#fbbf24", knobCol: "#faf5eb", ptrCol: "#111", badge: "ASAT ECH", realModel: "Asato 3-Head Tape Echo", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "dual" };
      if (/gp\s*gojira\s*delay/.test(n)) return { top: "#3f3a34", bot: "#171412", accent: "#fbbf24", ledCol: "#fbbf24", badge: "GOJ DLY", realModel: "Gojira Digital Delay", knobs: k5, oled: true, foot: "dual" };
      if (/gp\s*misha\s*glitch/.test(n)) return { top: "#be185d", bot: "#4c0519", accent: "#fde047", ledCol: "#f472b6", badge: "GLITCH", realModel: "Misha Granular Glitch Delay", knobs: k5, oled: true, foot: "dual" };
      if (/gp\s*misha\s*echo/.test(n)) return { top: "#115e59", bot: "#042f2e", accent: "#5eead4", ledCol: "#2dd4bf", badge: "MSH ECHO", realModel: "Misha Tape Echo", knobs: k5, oled: true, foot: "dual" };
      if (/gp\s*misha\s*delay/.test(n)) return { top: "#1e3a8a", bot: "#0b1224", accent: "#38bdf8", ledCol: "#38bdf8", badge: "MSH DLY", realModel: "Misha Stereo Delay", knobs: k5, oled: true, foot: "dual" };
      if (/999/.test(n)) return { top: "#1e3a8a", bot: "#0f172a", accent: "#60a5fa", badge: "AD900", realModel: "Maxon AD900 Analog Delay", knobs: k4, oled: true, foot: "dual" };
      if (/m-echo/.test(n)) return { top: "#15803d", bot: "#052e16", accent: "#86efac", badge: "ECHOPLEX", realModel: "Maestro Echoplex EP-3", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "dual" };
      if (/tape/.test(n)) return { top: "#15803d", bot: "#052e16", accent: "#86efac", badge: "RE-201", realModel: "Roland RE-201 Space Echo", knobs: k4, toggles: [{ x: 60, y: 46 }], foot: "dual" };
      if (/bbd/.test(n)) return { top: "#164e63", bot: "#083344", accent: "#67e8f9", badge: "BOSS DM2", realModel: "Boss DM-2 Analog Delay", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/sweet/.test(n)) return { top: "#164e63", bot: "#083344", accent: "#67e8f9", badge: "MEM MAN", realModel: "EHX Deluxe Memory Man", knobs: k4, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/analog/.test(n)) return { top: "#164e63", bot: "#083344", accent: "#67e8f9", badge: "CARBON", realModel: "MXR Carbon Copy Analog", knobs: k3, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/digital/.test(n)) return { top: "#1e3a8a", bot: "#0f172a", accent: "#60a5fa", badge: "TC 2290", realModel: "TC Electronic 2290 Digital", knobs: k5, oled: true, foot: "dual" };
      if (/vintage/.test(n)) return { top: "#4c1d95", bot: "#1e1b4b", accent: "#c4b5fd", badge: "SDE-3000", realModel: "Roland SDE-3000 Rack Delay", knobs: k4, oled: true, foot: "dual" };
      if (/sweep/.test(n)) return { top: "#4c1d95", bot: "#1e1b4b", accent: "#c4b5fd", badge: "SWP ECHO", realModel: "Filter Sweep Echo", knobs: k4, oled: true, foot: "dual" };
      if (/ring/.test(n)) return { top: "#be185d", bot: "#4c0519", accent: "#f9a8d4", badge: "RNG ECHO", realModel: "Ring Modulated Delay", knobs: k4, oled: true, foot: "dual" };
      if (/tube/.test(n)) return { top: "#15803d", bot: "#052e16", accent: "#fde68a", badge: "ECHOREC", realModel: "Binson Echorec Tube Delay", knobs: k4, foot: "dual" };
      if (/slap/.test(n)) return { top: "#e2e8f0", bot: "#64748b", accent: "#f59e0b", badge: "SLAPBACK", realModel: "Vintage Tape Slapback", knobs: k3, foot: "stomp" };
      if (/dual|ping|ice|ambience/.test(n)) {
        const b = /ping/.test(n) ? "PINGPONG" : (/dual/.test(n) ? "DUAL DLY" : (/ice/.test(n) ? "ICE DLY" : "AMBIENCE"));
        const rm = /ping/.test(n) ? "Stereo Ping-Pong Delay" : (/dual/.test(n) ? "Dual Stereo Delay" : (/ice/.test(n) ? "Pitch Shimmer Ice Delay" : "Studio Ambience Delay"));
        return { top: "#1e3a8a", bot: "#0f172a", accent: "#60a5fa", badge: b, realModel: rm, knobs: k5, oled: true, foot: "dual" };
      }
      if (/lofi|broken|rev/.test(n)) {
        const b = /rev/.test(n) ? "REV ECHO" : (/broken/.test(n) ? "BRKN DLY" : "LOFI DLY");
        const rm = /rev/.test(n) ? "Reverse Tape Echo" : (/broken/.test(n) ? "Worn Tape Glitch Delay" : "Lo-Fi Vinyl/Tape Delay");
        return { top: "#4c1d95", bot: "#1e1b4b", accent: "#c4b5fd", badge: b, realModel: rm, knobs: k4, oled: true, foot: "dual" };
      }
      return { top: "#e2e8f0", bot: "#64748b", accent: "#38bdf8", badge: "BOSS DD3", realModel: "Boss DD-3 Digital Delay", knobs: k4, foot: "boss" };
    }
    if (fam === "RVB") {
      if (/echo\s*reverb.*asato|asato.*reverb/.test(n)) return { top: "#1d4ed8", bot: "#0f172a", accent: "#fde68a", ledCol: "#60a5fa", badge: "ASAT RVB", realModel: "Asato Echo Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/gp\s*gojira\s*reverb/.test(n)) return { top: "#155e75", bot: "#08242e", accent: "#67e8f9", ledCol: "#22d3ee", badge: "GOJ RVB", realModel: "Gojira Atmospheric Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/gp\s*misha\s*reverb/.test(n)) return { top: "#3730a3", bot: "#13113c", accent: "#c4b5fd", ledCol: "#a78bfa", badge: "MSH RVB", realModel: "Misha Ambient Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/sweet/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#93c5fd", badge: "BIGSKY", realModel: "Strymon BigSky Mod Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/n-?star/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#93c5fd", badge: "NEUNABER", realModel: "Neunaber Wet / Immerse", knobs: k5, oled: true, foot: "dual" };
      if (/shimmer/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#93c5fd", badge: "SHIMMER", realModel: "Strymon Shimmer Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/deepsea/.test(n)) return { top: "#0369a1", bot: "#082f49", accent: "#7dd3fc", badge: "DEEPSEA", realModel: "Ambient Modulated Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/church|arena/.test(n)) return { top: "#1d4ed8", bot: "#172554", accent: "#93c5fd", badge: /church/.test(n) ? "CHURCH" : "ARENA", realModel: /church/.test(n) ? "Cathedral Church Reverb" : "Stadium Arena Reverb", knobs: k5, oled: true, foot: "dual" };
      if (/concert|hall/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: "LEXICON", realModel: /concert/.test(n) ? "Lexicon Concert Hall" : "Lexicon Studio Hall", knobs: k4, foot: "boss" };
      if (/tube\s*spring/.test(n)) return { top: "#cbd5e1", bot: "#64748b", accent: "#2563eb", badge: "6G15 TNK", realModel: "Fender 6G15 Tube Spring", knobs: k3, foot: "stomp" };
      if (/amp\s*spring/.test(n)) return { top: "#cbd5e1", bot: "#64748b", accent: "#2563eb", badge: "AMP SPRG", realModel: "Combo Amp Spring Tank", knobs: k2, foot: "stomp" };
      if (/spring/.test(n)) return { top: "#cbd5e1", bot: "#64748b", accent: "#2563eb", badge: "SPRING", realModel: "Fender Spring Reverb Tank", knobs: k2, toggles: [{ x: 60, y: 58 }], foot: "stomp" };
      if (/plate/.test(n)) return { top: "#475569", bot: "#1e293b", accent: "#38bdf8", badge: "EMT 140", realModel: "EMT 140 Studio Plate", knobs: k4, foot: "stomp" };
      if (/studio|club|room/.test(n)) return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: plate, realModel: /studio/.test(n) ? "Studio Chamber Reverb" : (/club/.test(n) ? "Live Club Reverb" : "Studio Room Reverb"), knobs: k4, foot: "boss" };
      return { top: "#0f766e", bot: "#134e4a", accent: "#5eead4", badge: plate, realModel: ef.algorithmName || "Reverb", knobs: k4, foot: "boss" };
    }
    if (fam === "WAH") {
      const wn = (ef.algorithmName || "").toLowerCase();
      const wb = /v-?wah/.test(wn) ? "VOX V846" : (/c-?wah/.test(wn) ? "CRY BABY" : (/p-?wah/.test(wn) ? "JP95 WAH" : (/b-?wah/.test(wn) ? "105Q WAH" : (/hammy/.test(wn) ? "WHAMMY" : "SOUL WAH"))));
      const wrm = /v-?wah/.test(wn) ? "Vox V846 Wah" : (/c-?wah/.test(wn) ? "Dunlop Cry Baby GCB95" : (/p-?wah/.test(wn) ? "Dunlop JP95 Petrucci Wah" : (/b-?wah/.test(wn) ? "Dunlop 105Q Bass Wah" : (/hammy/.test(wn) ? "DigiTech Whammy" : "Studio Optical Wah"))));
      return { top: "#2b2538", bot: "#120f1a", accent: "#a855f7", ledCol: "#a855f7", badge: wb, realModel: wrm, knobs: k1, foot: "stomp" };
    }
    if (fam === "VOL") {
      return { top: "#cbd5e1", bot: "#64748b", accent: "#22c55e", ledCol: "#22c55e", badge: "VP JR", realModel: "Ernie Ball VP Jr Volume", knobs: k1, foot: "stomp" };
    }
    return { top: col, bot: "#0c0e14", accent: "#f8fafc", badge: plate, realModel: ef.algorithmName || fam, knobs: k3, foot: "stomp" };
  }

  /* ---- NEW STYLE 1: VALETON GP-200 HARDWARE LCD BLOCKS (100% Authentic Stock Colors & Shapes) ---- */
  function renderGp200Hardware(ef, light = false) {
    const fam = ef.familyName || "DST";
    const on = !!ef.enabled;
    const uid = `gp2_${light ? "l_" : ""}${fam}_${ef.module ?? 0}_${ef.family ?? 0}_${ef.ordinal ?? 0}`;
    const dim = on ? 1 : (light ? 0.72 : 0.42);

    if (fam === "AMP") {
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}ab" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${light ? "#f8f0e1" : "#3c4048"}"/><stop offset="100%" stop-color="${light ? "#d9c8aa" : "#111317"}"/></linearGradient>
          <linearGradient id="${uid}ap" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${on ? (light ? "#ebd098" : "#c4a775") : (light ? "#e2d6c2" : "#5e564a")}"/><stop offset="100%" stop-color="${on ? (light ? "#c8a35d" : "#8a6d3f") : (light ? "#cbbca2" : "#3a352e")}"/></linearGradient>
        </defs>
        <g opacity="${dim}">
          <path d="M36 33 Q60 22 84 33" fill="none" stroke="${light ? "#9b876a" : "#454a54"}" stroke-width="4" stroke-linecap="round"/>
          <rect x="6" y="33" width="108" height="76" rx="11" fill="url(#${uid}ab)" stroke="${light ? "#b9a688" : "#23262d"}" stroke-width="2"/>
          <rect x="13" y="40" width="94" height="36" rx="5" fill="${light ? "#ece0ca" : "#181a1f"}" stroke="${light ? "#c4b294" : "#525866"}" stroke-width="1.4"/>
          <text x="60" y="66" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="25" font-weight="900" fill="${light ? "#2a2016" : "#ffffff"}" letter-spacing="1.2">AMP</text>
          <rect x="13" y="79" width="94" height="23" rx="4" fill="url(#${uid}ap)" stroke="${light ? "#a8926d" : "#3e3322"}" stroke-width="1.2"/>
          <rect x="20" y="83" width="10" height="15" rx="3" fill="${light ? "#f6ecda" : "#181113"}" stroke="${light ? "#9b8563" : "#3a2a2a"}" stroke-width="1"/>
          <rect x="22.5" y="85.5" width="5" height="10" rx="1.5" fill="${on ? "#dc2626" : (light ? "#cbbba0" : "#5a2228")}"/>
          <circle cx="48" cy="90.5" r="5.5" fill="${light ? "#fffdf7" : "#d6c5a3"}" stroke="${light ? "#7a6648" : "#4f412c"}" stroke-width="1.4"/>
          <circle cx="70" cy="90.5" r="5.5" fill="${light ? "#fffdf7" : "#d6c5a3"}" stroke="${light ? "#7a6648" : "#4f412c"}" stroke-width="1.4"/>
          <circle cx="92" cy="90.5" r="5.5" fill="${light ? "#fffdf7" : "#d6c5a3"}" stroke="${light ? "#7a6648" : "#4f412c"}" stroke-width="1.4"/>
          <line x1="48" y1="90.5" x2="48" y2="86" stroke="#3b3020" stroke-width="1.5" stroke-linecap="round"/>
          <line x1="70" y1="90.5" x2="73" y2="87" stroke="#3b3020" stroke-width="1.5" stroke-linecap="round"/>
          <line x1="92" y1="90.5" x2="90" y2="86" stroke="#3b3020" stroke-width="1.5" stroke-linecap="round"/>
        </g>
      </svg>`;
    }

    if (fam === "CAB") {
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <g opacity="${dim}">
          <path d="M36 22 Q60 12 84 22" fill="none" stroke="${light ? "#9b876a" : "#454a54"}" stroke-width="4" stroke-linecap="round"/>
          <rect x="11" y="22" width="98" height="96" rx="8" fill="${light ? "#f5ebd8" : "#17191e"}" stroke="${light ? "#bfa989" : "#353942"}" stroke-width="2"/>
          <path d="M11 38 V22 H27 L21 29 H18 V32 Z" fill="${light ? "#fffdf8" : "#f1f5f9"}"/>
          <path d="M109 38 V22 H93 L99 29 H102 V32 Z" fill="${light ? "#fffdf8" : "#f1f5f9"}"/>
          <path d="M11 102 V118 H27 L21 111 H18 V108 Z" fill="${light ? "#fffdf8" : "#f1f5f9"}"/>
          <path d="M109 102 V118 H93 L99 111 H102 V108 Z" fill="${light ? "#fffdf8" : "#f1f5f9"}"/>
          <rect x="20" y="31" width="80" height="78" rx="6" fill="${light ? "#e8dcc6" : "#23252a"}" stroke="${light ? "#b8a586" : "#9ca3af"}" stroke-width="2.2"/>
          <rect x="24" y="35" width="72" height="70" rx="4" fill="${light ? "#dfd1b8" : "#1d1f24"}"/>
          <text x="60" y="79" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="25" font-weight="900" fill="${light ? "#2a2016" : "#f8fafc"}" letter-spacing="1">CAB</text>
        </g>
      </svg>`;
    }

    if (fam === "WAH" || fam === "VOL") {
      const isWah = fam === "WAH";
      const letters = isWah ? ["W", "A", "H"] : ["V", "O", "L"];
      const topC = light
        ? (on ? (isWah ? "#fde68a" : "#c7d2fe") : "#f2e8d7")
        : (on ? (isWah ? "#ffcf38" : "#5e3bff") : (isWah ? "#6b5418" : "#271b66"));
      const botC = light
        ? (on ? (isWah ? "#f59e0b" : "#818cf8") : "#dfd2bc")
        : (on ? (isWah ? "#c97d06" : "#2b12b8") : (isWah ? "#3d2c09" : "#150b47"));
      const rimC = light
        ? (on ? (isWah ? "#d97706" : "#6366f1") : "#c5b496")
        : (on ? (isWah ? "#ffe680" : "#8b72ff") : "#475569");
      const treadFill = light ? "#ebe0cc" : "#12141a";
      const ribCol = light ? "#c7b699" : "#2c313d";
      const txtCol = light ? "#261d14" : "#ffffff";
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}rk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${topC}"/><stop offset="100%" stop-color="${botC}"/></linearGradient>
        </defs>
        <g opacity="${dim}">
          <rect x="24" y="62" width="7" height="16" rx="2" fill="${light ? "#e8decb" : "#cbd5e1"}" stroke="${light ? "#a8967a" : "#334155"}" stroke-width="1"/>
          <rect x="89" y="62" width="7" height="16" rx="2" fill="${light ? "#e8decb" : "#cbd5e1"}" stroke="${light ? "#a8967a" : "#334155"}" stroke-width="1"/>
          <path d="M27 12 Q27 8 33 8 H87 Q93 8 93 12 L84 126 Q83 132 77 132 H43 Q37 132 36 126 Z" fill="url(#${uid}rk)" stroke="${rimC}" stroke-width="2"/>
          <path d="M35 17 H85 L78 121 H42 Z" fill="${treadFill}" stroke="${light ? "rgba(110,88,58,0.34)" : "rgba(0,0,0,0.5)"}" stroke-width="1.4"/>
          <line x1="40" y1="26" x2="80" y2="26" stroke="${ribCol}" stroke-width="2"/>
          <line x1="41" y1="36" x2="79" y2="36" stroke="${ribCol}" stroke-width="2"/>
          <line x1="42" y1="46" x2="78" y2="46" stroke="${ribCol}" stroke-width="2"/>
          <line x1="42" y1="56" x2="78" y2="56" stroke="${ribCol}" stroke-width="2"/>
          <line x1="43" y1="66" x2="77" y2="66" stroke="${ribCol}" stroke-width="2"/>
          <line x1="43" y1="76" x2="77" y2="76" stroke="${ribCol}" stroke-width="2"/>
          <line x1="44" y1="86" x2="76" y2="86" stroke="${ribCol}" stroke-width="2"/>
          <line x1="44" y1="96" x2="76" y2="96" stroke="${ribCol}" stroke-width="2"/>
          <line x1="45" y1="106" x2="75" y2="106" stroke="${ribCol}" stroke-width="2"/>
          <line x1="45" y1="115" x2="75" y2="115" stroke="${ribCol}" stroke-width="2"/>
          <text x="60" y="48" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="25" font-weight="900" fill="${txtCol}">${letters[0]}</text>
          <text x="60" y="79" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="25" font-weight="900" fill="${txtCol}">${letters[1]}</text>
          <text x="60" y="110" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="25" font-weight="900" fill="${txtCol}">${letters[2]}</text>
        </g>
      </svg>`;
    }

    if (fam === "NAM") {
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}nh" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${on ? "#7c3aed" : (light ? "#c4b5fd" : "#2f2454")}"/><stop offset="100%" stop-color="${on ? "#9333ea" : (light ? "#d8b4fe" : "#44306e")}"/></linearGradient>
        </defs>
        <g opacity="${dim}">
          <rect x="11" y="60" width="7" height="18" rx="2" fill="${light ? "#e8decb" : "#e2e8f0"}" stroke="${light ? "#a8967a" : "#475569"}" stroke-width="1"/>
          <rect x="102" y="60" width="7" height="18" rx="2" fill="${light ? "#e8decb" : "#e2e8f0"}" stroke="${light ? "#a8967a" : "#475569"}" stroke-width="1"/>
          <rect x="17" y="12" width="86" height="116" rx="13" fill="${light ? "#fdfaf2" : "#13141d"}" stroke="${on ? "#8b5cf6" : (light ? "#c5b496" : "#475569")}" stroke-width="2.2"/>
          <rect x="21" y="16" width="78" height="30" rx="9" fill="url(#${uid}nh)"/>
          <path d="M27 31 Q32 21 37 31 T47 31" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
          <text x="72" y="36.5" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="17" font-weight="900" fill="#ffffff" letter-spacing="0.8">NAM</text>
          <rect x="23" y="52" width="74" height="16" rx="4" fill="${light ? "#f3ecff" : "#08090e"}" stroke="${light ? "#cbb8f5" : "#3b2f6e"}" stroke-width="1.2"/>
          <rect x="28" y="58.5" width="42" height="3" rx="1.5" fill="${on ? "#7c3aed" : (light ? "#b8a7c9" : "#475569")}"/>
          <circle cx="88" cy="60" r="3" fill="${on ? "#16a34a" : (light ? "#d8cbb4" : "#334155")}"/>
          ${namArcKnob(35, 95, 7.6, 0.62, on ? "#7c3aed" : "#94a3b8", "#0d0f16", light)}
          ${namArcKnob(60, 95, 7.6, 0.50, on ? "#9333ea" : "#94a3b8", "#0d0f16", light)}
          ${namArcKnob(85, 95, 7.6, 0.74, on ? "#7c3aed" : "#94a3b8", "#0d0f16", light)}
          <text x="60" y="120" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.8" font-weight="700" fill="${on ? (light ? "#5b21b6" : "#c4b5fd") : (light ? "#8c7d66" : "#64748b")}" letter-spacing="1">NEURAL AMP</text>
        </g>
      </svg>`;
    }

    // Authentic GP-200 Boss-style stomp tiles with Light Boutique Ceramic adaptation when light=true
    const PAL = {
      PRE: { top: "#3b98ff", bot: "#186ce8", pad: "#2680fa", rim: "#7cc0ff", fg: "#ffffff", sym: "#9cd0ff", lSym: "#1d4ed8" },
      DST: { top: "#ff3856", bot: "#c9122e", pad: "#ed2442", rim: "#ff788d", fg: "#ffffff", sym: "#8f0c20", lSym: "#be123c" },
      NR:  { top: "#eceff4", bot: "#b4bac6", pad: "#d6dbe3", rim: "#ffffff", fg: "#333842", sym: "#6b7280", lSym: "#5c4e3c" },
      EQ:  { top: "#3cf5b5", bot: "#0ec282", pad: "#1fe09c", rim: "#8effd8", fg: "#ffffff", sym: "#0a4f36", lSym: "#047857" },
      MOD: { top: "#3cd6ff", bot: "#0e9fd9", pad: "#1ebdf2", rim: "#8ce8ff", fg: "#ffffff", sym: "#0b5e85", lSym: "#0369a1" },
      DLY: { top: "#ff3d96", bot: "#bf1261", pad: "#e6247c", rim: "#ff85bd", fg: "#ffffff", sym: "#850a42", lSym: "#be185d" },
      RVB: { top: "#ffac36", bot: "#de6d06", pad: "#f78d19", rim: "#ffd080", fg: "#ffffff", sym: "#b85506", lSym: "#c2410c" },
    };
    const c = PAL[fam] || PAL.DST;
    // Keep vivid, full-saturation GP-200 colors when ON in Light Mode; only replace dark charcoal bypassed tiles with warm studio stone!
    const topC = light
      ? (on ? c.top : "#eae0ce")
      : (on ? c.top : "#3d424d");
    const botC = light
      ? (on ? mixHex(c.bot, c.top, 0.22) : "#d2c3aa")
      : (on ? c.bot : "#1e2128");
    const padC = light
      ? (on ? c.pad : "#e0d4be")
      : (on ? c.pad : "#2a2e37");
    const fgC  = light
      ? (on ? c.fg : "#6e5f4a")
      : (on ? c.fg  : "#9ca3af");
    const symC = light
      ? (on ? c.sym : "#8c7d66")
      : (on ? c.sym : "#6b7280");
    const rimCol = light
      ? (on ? c.rim : "#b8a68a")
      : (on ? c.rim : "#475569");

    let glyph = "";
    if (fam === "PRE") {
      glyph = `<circle cx="60" cy="44" r="18" fill="${symC}" opacity="0.88"/>
               <rect x="57" y="28" width="6" height="17" rx="3" fill="${on ? "#ffffff" : (light ? "#6e5f4a" : "#ffffff")}"/>`;
    } else if (fam === "DST") {
      glyph = `<path d="M27 46 L32 30 L37 54 L42 29 L46 53 L51 35 L55 49 L60 28 L65 55 L70 33 L75 51 L80 31 L85 52 L92 43" fill="none" stroke="${symC}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (fam === "NR") {
      glyph = `<path d="M26 44 L31 35 L35 53 L39 28 L43 56 L47 34 L51 50 L55 41 L60 44 H93" fill="none" stroke="${symC}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else if (fam === "EQ") {
      glyph = `<rect x="37" y="27" width="4.5" height="34" rx="2.2" fill="#18221e"/>
               <rect x="34" y="34" width="10.5" height="9" rx="2.5" fill="#ffffff" stroke="#18221e" stroke-width="1"/>
               <rect x="57.75" y="27" width="4.5" height="34" rx="2.2" fill="#18221e"/>
               <rect x="54.75" y="45" width="10.5" height="9" rx="2.5" fill="#ffffff" stroke="#18221e" stroke-width="1"/>
               <rect x="78.5" y="27" width="4.5" height="34" rx="2.2" fill="#18221e"/>
               <rect x="75.5" y="36" width="10.5" height="9" rx="2.5" fill="#ffffff" stroke="#18221e" stroke-width="1"/>`;
    } else if (fam === "MOD") {
      glyph = `<path d="M27 44 Q33 25 39 44 T51 44 T63 44 T75 44 T87 44 T93 44" fill="none" stroke="${symC}" stroke-width="2.8" stroke-linecap="round"/>`;
    } else if (fam === "DLY") {
      glyph = `<line x1="34" y1="53" x2="34" y2="39" stroke="${symC}" stroke-width="3.6" stroke-linecap="round"/>
               <line x1="44" y1="53" x2="44" y2="37" stroke="${symC}" stroke-width="3.6" stroke-linecap="round"/>
               <line x1="54" y1="53" x2="54" y2="35" stroke="${symC}" stroke-width="3.6" stroke-linecap="round"/>
               <line x1="64" y1="53" x2="64" y2="32" stroke="${symC}" stroke-width="3.6" stroke-linecap="round"/>
               <line x1="74" y1="53" x2="74" y2="29" stroke="${symC}" stroke-width="3.6" stroke-linecap="round"/>
               <line x1="84" y1="53" x2="84" y2="27" stroke="${symC}" stroke-width="3.6" stroke-linecap="round"/>`;
    } else if (fam === "RVB") {
      glyph = `<circle cx="60" cy="43" r="5" fill="none" stroke="${symC}" stroke-width="2.4"/>
               <path d="M49 35 A14 14 0 0 0 49 51 M71 35 A14 14 0 0 1 71 51 M41 30 A22 22 0 0 0 41 56 M79 30 A22 22 0 0 1 79 56 M33 26 A30 30 0 0 0 33 60 M87 26 A30 30 0 0 1 87 60" fill="none" stroke="${symC}" stroke-width="2.2" stroke-linecap="round"/>`;
    }

    return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${topC}"/><stop offset="100%" stop-color="${botC}"/></linearGradient>
      </defs>
      <g opacity="${dim}">
        <rect x="12" y="60" width="7" height="18" rx="2" fill="${light ? "#e8decb" : "#e2e8f0"}" stroke="${light ? "#9b876a" : "#475569"}" stroke-width="1"/>
        <rect x="101" y="60" width="7" height="18" rx="2" fill="${light ? "#e8decb" : "#e2e8f0"}" stroke="${light ? "#9b876a" : "#475569"}" stroke-width="1"/>
        <rect x="18" y="12" width="84" height="116" rx="14" fill="url(#${uid}b)" stroke="${rimCol}" stroke-width="1.8"/>
        ${glyph}
        <rect x="21" y="69" width="78" height="53" rx="10" fill="${padC}" stroke="${light && !on ? "rgba(110,88,58,0.28)" : "rgba(255,255,255,0.34)"}" stroke-width="1.3"/>
        <line x1="29" y1="71" x2="91" y2="71" stroke="${light && !on ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.52)"}" stroke-width="1.4" stroke-linecap="round"/>
        <text x="60" y="106" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="${fam.length === 2 ? 29 : 25}" font-weight="900" fill="${fgC}" letter-spacing="0.4">${fam}</text>
      </g>
    </svg>`;
  }

  const _shortPlate = (s, n = 9) => String(s || "").replace(/[&<>]/g, "").trim().slice(0, n).toUpperCase();

  /* ---- NEW STYLE 2: RACK 19" STUDIO ---- */
  function renderRack19(ef) {
    const isNam = ef.familyName === "NAM";
    const col = isNam ? "#8b5cf6" : (FAMILY_HEX[ef.familyName] || "#38bdf8");
    const on = !!ef.enabled;
    const plate = _shortPlate(ef.algorithmName || ef.familyName, 10);
    const uid = `rk_${ef.familyName || "X"}_${ef.module ?? 0}_${ef.family ?? 0}`;
    return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isNam ? "#1d1a2e" : "#272b35"}"/><stop offset="100%" stop-color="#101219"/>
        </linearGradient>
      </defs>
      <rect x="6" y="22" width="108" height="96" rx="8" fill="url(#${uid}bg)" stroke="${on ? col : "#3f4654"}" stroke-width="2"/>
      <!-- Rack mount ears & screws -->
      <rect x="10" y="26" width="8" height="88" rx="2" fill="#0b0d12"/>
      <rect x="102" y="26" width="8" height="88" rx="2" fill="#0b0d12"/>
      <circle cx="14" cy="36" r="2.2" fill="#94a3b8"/><circle cx="14" cy="104" r="2.2" fill="#94a3b8"/>
      <circle cx="106" cy="36" r="2.2" fill="#94a3b8"/><circle cx="106" cy="104" r="2.2" fill="#94a3b8"/>
      <!-- Backlit LED VU / NAM Model display -->
      <rect x="23" y="32" width="74" height="26" rx="4" fill="#07090e" stroke="${isNam ? "#4c368a" : "#2d3340"}" stroke-width="1"/>
      ${isNam ? `<path d="M27 42 Q31 35 35 42 T43 42" fill="none" stroke="${on ? "#a78bfa" : "#64748b"}" stroke-width="1.6" stroke-linecap="round"/>` : ""}
      <text x="${isNam ? 68 : 60}" y="44" text-anchor="middle" font-family="Space Mono, monospace" font-size="8.5" font-weight="800" fill="${on ? col : "#64748b"}">${ef.familyName}</text>
      <rect x="28" y="49" width="64" height="4" rx="2" fill="#1e2430"/>
      <rect x="28" y="49" width="${on ? 46 : 10}" height="4" rx="2" fill="${on ? col : "#475569"}"/>
      <!-- 3 recessed rack knobs (NAM uses VST ring-arc knobs) -->
      ${isNam
        ? `${namArcKnob(35, 80, 7.4, 0.58, on ? "#8b5cf6" : "#475569")}${namArcKnob(60, 80, 7.4, 0.50, on ? "#a78bfa" : "#475569")}${namArcKnob(85, 80, 7.4, 0.72, on ? "#8b5cf6" : "#475569")}`
        : `<circle cx="34" cy="79" r="9" fill="#0c0e14" stroke="#64748b" stroke-width="1.5"/><line x1="34" y1="79" x2="30" y2="72" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round"/>
           <circle cx="60" cy="79" r="9" fill="#0c0e14" stroke="#64748b" stroke-width="1.5"/><line x1="60" y1="79" x2="60" y2="71" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round"/>
           <circle cx="86" cy="79" r="9" fill="#0c0e14" stroke="#64748b" stroke-width="1.5"/><line x1="86" y1="79" x2="91" y2="73" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round"/>`}
      <text x="60" y="106" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.8" font-weight="700" fill="#cbd5e1">${plate}</text>
    </svg>`;
  }

  /* ---- NEW STYLE 3: NEÓN WIREFRAME ---- */
  function renderNeonWire(ef) {
    const isNam = ef.familyName === "NAM";
    const col = isNam ? "#8b5cf6" : (FAMILY_HEX[ef.familyName] || "#06b6d4");
    const on = !!ef.enabled;
    const stroke = on ? col : "#475569";
    const plate = _shortPlate(ef.algorithmName || ef.familyName, 9);
    return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
      <rect x="18" y="12" width="84" height="116" rx="15" fill="#05070b" stroke="${stroke}" stroke-width="${on ? "2.6" : "1.6"}"/>
      ${on ? `<rect x="22" y="16" width="76" height="108" rx="12" fill="none" stroke="${stroke}" stroke-opacity="0.32" stroke-width="3.5"/>` : ""}
      ${isNam
        ? `<path d="M34 32 Q42 20 50 32 T66 32 T86 32" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
           <rect x="26" y="42" width="68" height="14" rx="4" fill="none" stroke="${stroke}" stroke-width="1.4" opacity="0.8"/>
           <text x="60" y="51.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.2" font-weight="700" fill="${stroke}">${plate}</text>
           <text x="60" y="79" text-anchor="middle" font-family="Space Mono, monospace" font-size="16" font-weight="900" fill="${stroke}" letter-spacing="1.4">NAM</text>
           ${namArcKnob(36, 102, 6.2, 0.6, stroke, "#05070b")}${namArcKnob(60, 102, 6.2, 0.5, stroke, "#05070b")}${namArcKnob(84, 102, 6.2, 0.75, stroke, "#05070b")}`
        : `<circle cx="60" cy="27" r="4" fill="${on ? col : "none"}" stroke="${stroke}" stroke-width="1.6"/>
           <circle cx="40" cy="52" r="8" fill="none" stroke="${stroke}" stroke-width="1.8"/><line x1="40" y1="52" x2="36" y2="46" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
           <circle cx="80" cy="52" r="8" fill="none" stroke="${stroke}" stroke-width="1.8"/><line x1="80" y1="52" x2="85" y2="47" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
           <text x="60" y="83" text-anchor="middle" font-family="Space Mono, monospace" font-size="16" font-weight="900" fill="${stroke}" letter-spacing="1.2">${ef.familyName}</text>
           <text x="60" y="96" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.2" font-weight="700" fill="${stroke}" opacity="0.75">${plate}</text>
           <circle cx="60" cy="112" r="7.5" fill="none" stroke="${stroke}" stroke-width="2"/>
           <circle cx="60" cy="112" r="2.6" fill="${on ? col : "none"}"/>`}
    </svg>`;
  }

  /* ---- NEW STYLE 4: BOUTIQUE MADERA ---- */
  function renderBoutiqueWood(ef) {
    const isNam = ef.familyName === "NAM";
    const col = isNam ? "#7c5cff" : (FAMILY_HEX[ef.familyName] || "#d97706");
    const on = !!ef.enabled;
    const plate = _shortPlate(ef.algorithmName || ef.familyName, 9);
    return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
      <!-- Warm walnut wood side cheeks -->
      <rect x="13" y="14" width="11" height="112" rx="4" fill="#6b3e1f" stroke="#3b1f0e" stroke-width="1.4"/>
      <rect x="96" y="14" width="11" height="112" rx="4" fill="#6b3e1f" stroke="#3b1f0e" stroke-width="1.4"/>
      <!-- Vintage cream faceplate -->
      <rect x="22" y="12" width="76" height="116" rx="9" fill="#efe4cf" stroke="#a68a64" stroke-width="1.8"/>
      <rect x="27" y="18" width="66" height="44" rx="6" fill="${isNam ? "#1c182c" : "#2c241d"}"/>
      ${isNam
        ? `<path d="M34 31 Q40 22 46 31 T58 31" fill="none" stroke="#a78bfa" stroke-width="1.8" stroke-linecap="round"/>
           <circle cx="83" cy="29" r="3.4" fill="${on ? "#4ade80" : "#475569"}" stroke="#e7d7bc" stroke-width="1"/>
           ${namArcKnob(42, 48, 6.2, 0.58, "#8b5cf6", "#151221")}${namArcKnob(60, 48, 6.2, 0.50, "#a78bfa", "#151221")}${namArcKnob(78, 48, 6.2, 0.72, "#8b5cf6", "#151221")}`
        : `<circle cx="60" cy="28" r="4" fill="${on ? "#ef4444" : "#57483d"}" stroke="#e7d7bc" stroke-width="1.2"/>
           <circle cx="43" cy="46" r="8" fill="#d4af37" stroke="#4a3812" stroke-width="1.4"/><line x1="43" y1="46" x2="39" y2="40" stroke="#1c1917" stroke-width="1.8" stroke-linecap="round"/>
           <circle cx="77" cy="46" r="8" fill="#d4af37" stroke="#4a3812" stroke-width="1.4"/><line x1="77" y1="46" x2="82" y2="41" stroke="#1c1917" stroke-width="1.8" stroke-linecap="round"/>`}
      <text x="60" y="80" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="15" font-weight="900" fill="#2c241d" letter-spacing="0.8">${ef.familyName}</text>
      <rect x="31" y="85" width="58" height="3.2" rx="1.6" fill="${on ? col : "#9ca3af"}"/>
      <text x="60" y="99" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="#57483d">${plate}</text>
      <circle cx="60" cy="113" r="8.5" fill="#94a3b8" stroke="#475569" stroke-width="1.4"/>
      <circle cx="60" cy="113" r="4.5" fill="#f8fafc"/>
    </svg>`;
  }

  /* ==================== REAL-WORLD HARDWARE SKIN ENGINE (ALL BLOCK STYLES) ==================== */
  function resolveRealHardwareSpec(ef) {
    const fam = ef.familyName || "DST";
    const n = `${ef.algorithmName || ""} ${ef.realModel || ""} ${ef.basedOn || ""}`.toLowerCase();
    const plate = _shortPlate(ef.algorithmName || fam, 10);

    // Helper for knob layouts
    const kRow2 = (y = 42) => [{ x: 40, y, r: 8.5, p: 0 }, { x: 80, y, r: 8.5, p: 1 }];
    const kRow3 = (y = 40) => [{ x: 34, y, r: 7.2, p: 0 }, { x: 60, y, r: 7.2, p: 1 }, { x: 86, y, r: 7.2, p: 2 }];
    const kTri  = (y1 = 38, y2 = 58) => [{ x: 36, y: y1, r: 7.6, p: 0 }, { x: 84, y: y1, r: 7.6, p: 1 }, { x: 60, y: y2, r: 7.6, p: 2 }];
    const kQuad = (y1 = 36, y2 = 57) => [{ x: 37, y: y1, r: 6.8, p: 0 }, { x: 83, y: y1, r: 6.8, p: 1 }, { x: 37, y: y2, r: 6.8, p: 2 }, { x: 83, y: y2, r: 6.8, p: 3 }];
    const kFive = () => [
      { x: 31, y: 40, r: 5.8, p: 0 }, { x: 60, y: 40, r: 5.8, p: 1 }, { x: 89, y: 40, r: 5.8, p: 2 },
      { x: 42, y: 61, r: 5.8, p: 3 }, { x: 78, y: 61, r: 5.8, p: 4 },
    ];
    const kAmp6 = (y = 92) => [
      { x: 22, y, r: 4.5, p: 0 }, { x: 37, y, r: 4.5, p: 1 }, { x: 52, y, r: 4.5, p: 2 },
      { x: 67, y, r: 4.5, p: 3 }, { x: 82, y, r: 4.5, p: 4 }, { x: 97, y, r: 4.5, p: 5 },
    ];

    if (fam === "NAM") {
      return {
        kind: "nam", badge: "NAM", plate: _shortPlate((ef.algorithmName || "NAM").replace(/^NAM\s*\d+\s*·\s*/i, ""), 11),
        body: "#151422", face: "#5b3df5", accent: "#a78bfa", text: "#ffffff",
        knobs: [{ x: 28, y: 88, r: 6.5, p: 0 }, { x: 49, y: 88, r: 6.5, p: 1 }, { x: 71, y: 88, r: 6.5, p: 2 }, { x: 92, y: 88, r: 6.5, p: 3 }],
        toggles: [{ x: 94, y: 31 }], footswitch: "none", oled: true,
      };
    }

    if (fam === "WAH" || fam === "VOL") {
      const isWah = fam === "WAH";
      return {
        kind: "rocker", isWah, badge: isWah ? "WAH" : "VOL", plate,
        body: isWah ? "#18181b" : "#cbd5e1", face: isWah ? "#27272a" : "#94a3b8",
        accent: isWah ? "#eab308" : "#38bdf8", text: isWah ? "#fef08a" : "#0f172a",
        knobs: isWah ? [{ x: 95, y: 42, r: 5.2, p: 0 }] : [{ x: 95, y: 42, r: 5.2, p: 0 }],
        toggles: isWah ? [{ x: 60, y: 24 }] : [], footswitch: "rocker",
      };
    }

    if (fam === "EQ") {
      return {
        kind: "eq", badge: "EQ", plate,
        body: /mxr|10/.test(n) ? "#18181b" : "#e2e8f0", face: "#0f172a",
        accent: "#38bdf8", text: /mxr|10/.test(n) ? "#f8fafc" : "#0f172a",
        faders: 6, knobs: [], toggles: [], footswitch: /mxr|10/.test(n) ? "stomp" : "boss",
      };
    }

    if (fam === "CAB") {
      const cones = /4x12|4x10|1960|mesa|rect|green|v30/.test(n) ? 4 : (/2x12|2x10|twin|ac30|jc/.test(n) ? 2 : 1);
      const isTweed = /tweed|bassman|champ|deluxe/.test(n);
      const isOrange = /orange|orng|ppc/.test(n);
      const isVox = /vox|ac|match/.test(n);
      return {
        kind: "cab", cones, badge: `${cones}x12`, plate,
        body: isOrange ? "#c2410c" : (isTweed ? "#926c35" : (isVox ? "#291a1d" : "#181a20")),
        face: isTweed ? "#b58b4c" : (isVox ? "#3a2228" : "#111318"),
        accent: isOrange ? "#fdba74" : (isTweed ? "#fde047" : "#f59e0b"),
        text: "#f8fafc", knobs: [{ x: 96, y: 112, r: 4.8, p: 0 }], toggles: [], footswitch: "none",
      };
    }

    if (fam === "AMP") {
      if (/match|dc30|ch30|club/.test(n))
        return { kind: "amp", grille: "diamond", badge: "DC30", plate, body: "#1f1d24", face: "#d6c7a9", accent: "#f59e0b", text: "#18181b", knobStyle: "chicken", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }], footswitch: "none" };
      if (/vox|ac\s?15|ac\s?30|top boost/.test(n))
        return { kind: "amp", grille: "diamond", badge: "AC30", plate, body: "#24171a", face: "#7f1d1d", accent: "#fca5a5", text: "#fef2f2", knobStyle: "chicken", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }], footswitch: "none" };
      if (/tweed|bassman|champ|deluxe|59/.test(n))
        return { kind: "amp", grille: "tweed", badge: "TWEED", plate, body: "#8c652c", face: "#d4d4d8", accent: "#fde047", text: "#18181b", knobStyle: "chicken", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }], footswitch: "none" };
      if (/twin|black|princ|vibr|us |fend|clean|super/.test(n))
        return { kind: "amp", grille: "silver", badge: "TWIN", plate, body: "#141821", face: "#cbd5e1", accent: "#38bdf8", text: "#0f172a", knobStyle: "skirted", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }], footswitch: "none" };
      if (/uk|jcm|plexi|800|900|brit|lead|mar|jtm|jubilee|dsl/.test(n))
        return { kind: "amp", grille: "mesh", badge: "BRIT", plate, body: "#14161c", face: "#d4a744", accent: "#facc15", text: "#14161c", knobStyle: "gold", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }], footswitch: "none" };
      if (/orange|orng|rocker|terror/.test(n))
        return { kind: "amp", grille: "mesh", badge: "ORNG", plate, body: "#c2410c", face: "#f8fafc", accent: "#fb923c", text: "#18181b", knobStyle: "skirted", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }], footswitch: "none" };
      if (/rect|dual|mesa|mark|solo|cali|boog/.test(n))
        return { kind: "amp", grille: "treadplate", badge: "RECTO", plate, body: "#18181b", face: "#52525b", accent: "#ef4444", text: "#fafafa", knobStyle: "chrome", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }, { x: 48, y: 110 }], footswitch: "none" };
      return { kind: "amp", grille: "mesh", badge: "AMP", plate, body: "#161a24", face: "#334155", accent: "#f87171", text: "#f8fafc", knobStyle: "skirted", knobs: kAmp6(92), toggles: [{ x: 24, y: 110 }, { x: 36, y: 110 }], footswitch: "none" };
    }

    if (fam === "DST") {
      if (/scream|green|ts|808|9\b|tube/.test(n))
        return { kind: "stomp", badge: "TS-9", plate, body: "#166534", face: "#14532d", accent: "#4ade80", text: "#dcfce7", knobs: kTri(36, 55), toggles: [], footswitch: "ts-pad" };
      if (/klon|cent|gold|horse|myth|taur/.test(n))
        return { kind: "stomp", badge: "KLON", plate, body: "#a17d35", face: "#7c5c1f", accent: "#fde047", text: "#fef9c3", knobStyle: "oxblood", knobs: kRow3(39), toggles: [], footswitch: "stomp" };
      if (/blue|bd|blues/.test(n))
        return { kind: "stomp", badge: "BD-2", plate, body: "#1d4ed8", face: "#1e3a8a", accent: "#93c5fd", text: "#dbeafe", knobs: kTri(35, 53), toggles: [], footswitch: "boss" };
      if (/rat|mouse|rodent|darktale/.test(n))
        return { kind: "stomp", badge: "RAT", plate, body: "#18181b", face: "#27272a", accent: "#f4f4f5", text: "#fafafa", knobs: kRow3(38), toggles: [{ x: 60, y: 60 }], footswitch: "stomp" };
      if (/muff|fuzz|pi\b|face|bender|velvet/.test(n))
        return { kind: "stomp", badge: "MUFF", plate, body: "#3f3f46", face: "#18181b", accent: "#ef4444", text: "#ffffff", knobs: kRow3(38), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      if (/ocd|obsess|force|white|clean|tim|bb/.test(n))
        return { kind: "stomp", badge: "OCD", plate, body: "#e2e8f0", face: "#cbd5e1", accent: "#0f172a", text: "#0f172a", knobs: kTri(35, 55), toggles: [{ x: 60, y: 37 }], footswitch: "stomp" };
      if (/ds|dist|orange|crunch|satch|shred/.test(n))
        return { kind: "stomp", badge: "DS-1", plate, body: "#ea580c", face: "#9a3412", accent: "#fdba74", text: "#fff7ed", knobs: kTri(35, 53), toggles: [], footswitch: "boss" };
      if (/metal|chug|zone|hell|core|modern|evil|revv|diezel/.test(n))
        return { kind: "stomp", badge: "MTL", plate, body: "#11131a", face: "#1e1b29", accent: "#ef4444", text: "#fecaca", knobs: kQuad(35, 56), toggles: [{ x: 60, y: 46 }], footswitch: "stomp" };
      if (/yellow|sd|super|od/.test(n))
        return { kind: "stomp", badge: "SD-1", plate, body: "#ca8a04", face: "#854d0e", accent: "#fef08a", text: "#fefce8", knobs: kTri(35, 53), toggles: [], footswitch: "boss" };
      return { kind: "stomp", badge: "DRV", plate, body: "#b45309", face: "#78350f", accent: "#fbbf24", text: "#fef3c7", knobs: kTri(36, 55), toggles: [{ x: 60, y: 36 }], footswitch: "stomp" };
    }

    if (fam === "DLY") {
      if (/time|stry|dual|multi|ping|slap|dig/.test(n))
        return { kind: "stomp", badge: "DLY", plate, body: "#1e293b", face: "#0f172a", accent: "#38bdf8", text: "#e0f2fe", knobs: kFive(), toggles: [{ x: 60, y: 23 }], footswitch: "dual", oled: true };
      if (/tape|echo|space|re-/.test(n))
        return { kind: "stomp", badge: "TAPE", plate, body: "#14532d", face: "#052e16", accent: "#86efac", text: "#dcfce7", knobs: kQuad(36, 57), toggles: [{ x: 60, y: 46 }], footswitch: "dual" };
      if (/carbon|analog|dm/.test(n))
        return { kind: "stomp", badge: "ANLG", plate, body: "#164e63", face: "#083344", accent: "#67e8f9", text: "#ecfeff", knobs: kRow3(39), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      return { kind: "stomp", badge: "DD", plate, body: "#e2e8f0", face: "#cbd5e1", accent: "#0284c7", text: "#0f172a", knobs: kQuad(34, 53), toggles: [], footswitch: "boss" };
    }

    if (fam === "RVB") {
      if (/sky|cloud|shim|bloom|church|amb/.test(n))
        return { kind: "stomp", badge: "SKY", plate, body: "#1d4ed8", face: "#1e3a8a", accent: "#93c5fd", text: "#eff6ff", knobs: kFive(), toggles: [{ x: 60, y: 23 }], footswitch: "dual", oled: true };
      if (/spring|holy|grail/.test(n))
        return { kind: "stomp", badge: "SPRG", plate, body: "#cbd5e1", face: "#94a3b8", accent: "#2563eb", text: "#0f172a", knobs: kRow2(41), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      return { kind: "stomp", badge: "RV-6", plate, body: "#0f766e", face: "#134e4a", accent: "#5eead4", text: "#f0fdfa", knobs: kQuad(34, 53), toggles: [], footswitch: "boss" };
    }

    if (fam === "MOD") {
      if (/phase|90|script/.test(n))
        return { kind: "stomp", badge: "PH90", plate, body: "#ea580c", face: "#c2410c", accent: "#fed7aa", text: "#fff7ed", knobs: [{ x: 60, y: 44, r: 12, p: 0 }], toggles: [{ x: 85, y: 30 }], footswitch: "stomp" };
      if (/chorus|ce-|clone|dim/.test(n))
        return { kind: "stomp", badge: "CE-2", plate, body: "#0284c7", face: "#0369a1", accent: "#bae6fd", text: "#f0f9ff", knobs: kRow2(40), toggles: [{ x: 60, y: 55 }], footswitch: "boss" };
      if (/flang|mistress|jet/.test(n))
        return { kind: "stomp", badge: "FLNG", plate, body: "#6d28d9", face: "#4c1d95", accent: "#ddd6fe", text: "#f5f3ff", knobs: kRow3(39), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      if (/trem|vibe|rotary|uni/.test(n))
        return { kind: "stomp", badge: "TREM", plate, body: "#047857", face: "#064e3b", accent: "#6ee7b7", text: "#ecfdf5", knobs: kRow3(39), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      return { kind: "stomp", badge: "MOD", plate, body: "#7c3aed", face: "#5b21b6", accent: "#c4b5fd", text: "#f5f3ff", knobs: kTri(36, 55), toggles: [{ x: 60, y: 36 }], footswitch: "stomp" };
    }

    if (fam === "PRE") {
      if (/comp|dyna|ross|opt|sust/.test(n))
        return { kind: "stomp", badge: "COMP", plate, body: "#dc2626", face: "#991b1b", accent: "#fca5a5", text: "#fef2f2", knobs: kRow2(41), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      if (/pitch|oct|pog|wham|harm/.test(n))
        return { kind: "stomp", badge: "OCT", plate, body: "#be123c", face: "#881337", accent: "#fda4af", text: "#fff1f2", knobs: kRow3(39), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
      return { kind: "stomp", badge: "PRE", plate, body: "#b45309", face: "#78350f", accent: "#fde68a", text: "#fffbeb", knobs: kRow2(41), toggles: [{ x: 60, y: 58 }], footswitch: "stomp" };
    }

    // NR / Gate
    return {
      kind: "stomp", badge: "GATE", plate, body: "#334155", face: "#1e293b", accent: "#38bdf8", text: "#f1f5f9",
      knobs: kRow2(41), toggles: [{ x: 60, y: 58 }], footswitch: "stomp",
    };
  }

  function renderRealHardwarePedal(ef, mode = "realistic") {
    const spec = resolveRealHardwareSpec(ef);
    const on = !!ef.enabled;
    const uid = `rh_${mode}_${ef.module ?? 0}_${ef.family ?? 0}_${ef.ordinal ?? 0}`;

    // Theme adaptation per block style while preserving 100% of real hardware knobs, toggles, faders & footswitches
    const isWire = mode === "neon-wire" || mode === "blueprint";
    const isWood = mode === "boutique-wood";
    const isRack = mode === "rack-19";
    const isMonoLight = mode === "mono-light";
    const isMonoDark = mode === "mono-dark";
    const isFlat = mode === "helix-flat";

    const accent = on ? spec.accent : "#64748b";
    let bodyFill = spec.body;
    let faceFill = spec.face;
    let strokeCol = on ? accent : "#3f4654";
    let textCol = spec.text;
    if (isWire) {
      bodyFill = mode === "blueprint" ? "#081221" : "#05070b";
      faceFill = "none";
      textCol = on ? accent : "#64748b";
    } else if (isWood) {
      bodyFill = "#efe4cf";
      faceFill = spec.body;
      strokeCol = "#a68a64";
      textCol = "#2c241d";
    } else if (isRack) {
      bodyFill = "#181c24";
      faceFill = "#0f1218";
      textCol = "#e2e8f0";
    } else if (isMonoDark) {
      bodyFill = "#0e0e0e";
      faceFill = "#181818";
      strokeCol = on ? "#f2f2f2" : "#333333";
      textCol = "#f2f2f2";
    } else if (isMonoLight) {
      bodyFill = "#ffffff";
      faceFill = "#f1f1f1";
      strokeCol = on ? "#0b0b0b" : "#b8b8b8";
      textCol = "#0b0b0b";
    } else if (isFlat) {
      bodyFill = "#14161c";
      faceFill = "#1c202a";
      textCol = "#f8fafc";
    }

    const drawKnob = (k) => {
      const val = normParam(ef, k.p, 0.5);
      const deg = -135 + val * 270;
      const rad = ((deg - 90) * Math.PI) / 180;
      const x2 = k.x + (k.r - 1.6) * Math.cos(rad);
      const y2 = k.y + (k.r - 1.6) * Math.sin(rad);
      const kFill = isWire ? "none" : (spec.knobStyle === "oxblood" ? "#5c1620" : (spec.knobStyle === "gold" ? "#d4af37" : (spec.knobStyle === "chrome" ? "#cbd5e1" : (isWood ? "#d4af37" : "#111318"))));
      const kStroke = isWire ? strokeCol : "rgba(255,255,255,0.45)";
      const ptrCol = isWire ? strokeCol : (spec.knobStyle === "gold" || spec.knobStyle === "chrome" || isWood ? "#111318" : "#ffffff");
      return `
        <circle cx="${k.x}" cy="${k.y}" r="${k.r + 1.2}" fill="rgba(0,0,0,0.35)"/>
        <circle cx="${k.x}" cy="${k.y}" r="${k.r}" fill="${kFill}" stroke="${kStroke}" stroke-width="1.2"/>
        <line x1="${k.x}" y1="${k.y}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${ptrCol}" stroke-width="1.7" stroke-linecap="round"/>
      `;
    };

    const drawToggle = (t) => `
      <circle cx="${t.x}" cy="${t.y}" r="3.4" fill="${isWire ? "none" : "#94a3b8"}" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="1"/>
      <line x1="${t.x}" y1="${t.y}" x2="${t.x}" y2="${on ? t.y - 4.2 : t.y + 4.2}" stroke="${isWire ? strokeCol : "#f8fafc"}" stroke-width="2" stroke-linecap="round"/>
    `;

    const drawFootswitch = () => {
      if (spec.footswitch === "boss") {
        return `
          <rect x="24" y="88" width="72" height="34" rx="6" fill="${isWire ? "none" : "#111318"}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.2)"}" stroke-width="1.4"/>
          <line x1="30" y1="95" x2="90" y2="95" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="1.2"/>
          <circle cx="60" cy="117" r="3" fill="${isWire ? "none" : "#cbd5e1"}" stroke="${isWire ? strokeCol : "#475569"}" stroke-width="1"/>
        `;
      }
      if (spec.footswitch === "ts-pad") {
        return `
          <rect x="34" y="92" width="52" height="28" rx="4" fill="${isWire ? "none" : "#111318"}" stroke="${isWire ? strokeCol : "#4ade80"}" stroke-width="1.2"/>
          <line x1="40" y1="101" x2="80" y2="101" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="1.4"/>
          <line x1="40" y1="109" x2="80" y2="109" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="1.4"/>
        `;
      }
      if (spec.footswitch === "dual") {
        return `
          <circle cx="38" cy="109" r="8" fill="${isWire ? "none" : "#94a3b8"}" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="1.4"/><circle cx="38" cy="109" r="3.6" fill="${isWire ? (on ? accent : "none") : "#f8fafc"}"/>
          <circle cx="82" cy="109" r="8" fill="${isWire ? "none" : "#94a3b8"}" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="1.4"/><circle cx="82" cy="109" r="3.6" fill="${isWire ? "none" : "#f8fafc"}"/>
        `;
      }
      if (spec.footswitch === "stomp") {
        return `
          <circle cx="60" cy="108" r="10.5" fill="${isWire ? "none" : "#475569"}" stroke="${isWire ? strokeCol : "#cbd5e1"}" stroke-width="1.4"/>
          <circle cx="60" cy="108" r="6" fill="${isWire ? "none" : "#e2e8f0"}" stroke="${isWire ? strokeCol : "#64748b"}" stroke-width="1"/>
          <circle cx="60" cy="108" r="2.6" fill="${isWire ? (on ? accent : "none") : "#ffffff"}"/>
        `;
      }
      return "";
    };

    const woodCheeks = isWood ? `
      <rect x="9" y="14" width="9" height="112" rx="3" fill="#6b3e1f" stroke="#3b1f0e" stroke-width="1.2"/>
      <rect x="102" y="14" width="9" height="112" rx="3" fill="#6b3e1f" stroke="#3b1f0e" stroke-width="1.2"/>
    ` : "";
    const rackEars = isRack ? `
      <rect x="7" y="18" width="8" height="104" rx="2" fill="#0b0d12" stroke="#334155" stroke-width="1"/>
      <rect x="105" y="18" width="8" height="104" rx="2" fill="#0b0d12" stroke="#334155" stroke-width="1"/>
      <circle cx="11" cy="28" r="2" fill="#94a3b8"/><circle cx="11" cy="112" r="2" fill="#94a3b8"/>
      <circle cx="109" cy="28" r="2" fill="#94a3b8"/><circle cx="109" cy="112" r="2" fill="#94a3b8"/>
    ` : "";

    // Special enclosures: Rocker (WAH / VOL), CAB, AMP, EQ, NAM
    if (spec.kind === "rocker") {
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        ${woodCheeks}${rackEars}
        <rect x="28" y="10" width="64" height="120" rx="14" fill="${bodyFill}" stroke="${strokeCol}" stroke-width="2"/>
        <rect x="35" y="18" width="50" height="104" rx="9" fill="${faceFill}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.18)"}" stroke-width="1.2"/>
        ${[30, 42, 54, 66, 78, 90, 102].map((y) => `<line x1="41" y1="${y}" x2="79" y2="${y}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.22)"}" stroke-width="2.2" stroke-linecap="round"/>`).join("")}
        <circle cx="60" cy="22" r="3.4" fill="${on ? "#ef4444" : "#334155"}"/>
        ${spec.knobs.map(drawKnob).join("")}
        <text x="60" y="116" text-anchor="middle" font-family="Space Mono, monospace" font-size="8" font-weight="800" fill="${textCol}">${spec.badge}</text>
      </svg>`;
    }

    if (spec.kind === "cab") {
      const coneSvg = spec.cones === 4
        ? [[41, 44], [79, 44], [41, 82], [79, 82]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="15" fill="none" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.22)"}" stroke-width="1.8"/><circle cx="${cx}" cy="${cy}" r="5.5" fill="${isWire ? "none" : "rgba(255,255,255,0.12)"}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.3)"}" stroke-width="1"/>`).join("")
        : spec.cones === 2
        ? [[41, 63], [79, 63]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="16.5" fill="none" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.24)"}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="6" fill="${isWire ? "none" : "rgba(255,255,255,0.12)"}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.3)"}" stroke-width="1"/>`).join("")
        : `<circle cx="60" cy="63" r="26" fill="none" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.25)"}" stroke-width="2.2"/><circle cx="60" cy="63" r="9.5" fill="${isWire ? "none" : "rgba(255,255,255,0.14)"}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.35)"}" stroke-width="1.2"/>`;
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        ${woodCheeks}${rackEars}
        <rect x="14" y="14" width="92" height="112" rx="10" fill="${bodyFill}" stroke="${strokeCol}" stroke-width="2"/>
        <rect x="20" y="22" width="80" height="82" rx="5" fill="${faceFill}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.15)"}" stroke-width="1.2"/>
        ${coneSvg}
        ${spec.knobs.map(drawKnob).join("")}
        <rect x="34" y="109" width="52" height="12" rx="3" fill="${isWire ? "none" : "#0b0d12"}" stroke="${isWire ? strokeCol : accent}" stroke-width="1"/>
        <text x="60" y="117.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="7" font-weight="800" fill="${isWire ? textCol : "#f8fafc"}">${spec.badge} CAB</text>
      </svg>`;
    }

    if (spec.kind === "amp") {
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        ${woodCheeks}${rackEars}
        <rect x="10" y="16" width="100" height="108" rx="9" fill="${bodyFill}" stroke="${strokeCol}" stroke-width="2"/>
        <!-- Amp Grille -->
        <rect x="16" y="22" width="88" height="54" rx="5" fill="${isWire ? "none" : "#0b0d12"}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.16)"}" stroke-width="1.2"/>
        <text x="60" y="53" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="13" font-weight="900" fill="${on ? accent : "#64748b"}" letter-spacing="1.2">${spec.badge}</text>
        <!-- Control Faceplate -->
        <rect x="16" y="80" width="88" height="38" rx="4" fill="${faceFill}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.22)"}" stroke-width="1.1"/>
        ${spec.knobs.map(drawKnob).join("")}
        ${spec.toggles.map(drawToggle).join("")}
        <circle cx="96" cy="110" r="3.6" fill="${on ? "#ef4444" : "#334155"}" stroke="#000" stroke-width="0.9"/>
        <text x="68" y="113" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.2" font-weight="700" fill="${textCol}">${spec.plate}</text>
      </svg>`;
    }

    if (spec.kind === "eq") {
      const faders = Array.from({ length: spec.faders || 6 }, (_, i) => {
        const x = 28 + i * 12.8;
        const v = normParam(ef, i, 0.5);
        const y = 74 - v * 40;
        return `
          <line x1="${x}" y1="30" x2="${x}" y2="76" stroke="${isWire ? strokeCol : "#334155"}" stroke-width="2.2" stroke-linecap="round"/>
          <rect x="${x - 3.6}" y="${y - 3}" width="7.2" height="6" rx="1.5" fill="${on ? accent : "#64748b"}" stroke="#000" stroke-width="0.8"/>
        `;
      }).join("");
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        ${woodCheeks}${rackEars}
        <rect x="16" y="10" width="88" height="120" rx="12" fill="${bodyFill}" stroke="${strokeCol}" stroke-width="2"/>
        <rect x="22" y="24" width="76" height="58" rx="5" fill="${faceFill}" stroke="${isWire ? strokeCol : "rgba(255,255,255,0.16)"}" stroke-width="1"/>
        <circle cx="60" cy="17" r="3.2" fill="${on ? "#ef4444" : "#334155"}"/>
        ${faders}
        ${drawFootswitch()}
      </svg>`;
    }

    if (spec.kind === "nam") {
      return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
        ${woodCheeks}${rackEars}
        <rect x="10" y="14" width="100" height="112" rx="11" fill="${bodyFill}" stroke="${strokeCol}" stroke-width="2"/>
        <rect x="16" y="20" width="88" height="22" rx="5" fill="${faceFill}" opacity="${on ? 0.92 : 0.35}"/>
        <path d="M22 31 Q26 23 30 31 T38 31" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round"/>
        <text x="64" y="34.5" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="12" font-weight="900" fill="#ffffff" letter-spacing="1.4">NAM</text>
        ${spec.toggles.map(drawToggle).join("")}
        <rect x="16" y="48" width="88" height="18" rx="4" fill="#07080d" stroke="${strokeCol}" stroke-width="1"/>
        <text x="60" y="60" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.4" font-weight="700" fill="${on ? "#c4b5fd" : "#64748b"}">${spec.plate}</text>
        ${spec.knobs.map(drawKnob).join("")}
      </svg>`;
    }

    // Standard / Wide Stompbox with exact real-world knobs, toggles, OLED & footswitch
    return `<svg viewBox="0 0 120 140" class="minimal-pedal-svg" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${bodyFill}"/><stop offset="100%" stop-color="${faceFill === "none" ? bodyFill : faceFill}"/>
        </linearGradient>
      </defs>
      ${woodCheeks}${rackEars}
      <rect x="16" y="10" width="88" height="120" rx="13" fill="${isWire || isMonoDark || isMonoLight ? bodyFill : `url(#${uid}g)`}" stroke="${strokeCol}" stroke-width="2"/>
      ${spec.oled ? `<rect x="34" y="16" width="52" height="12" rx="3" fill="#05070b" stroke="${accent}" stroke-width="0.9"/><text x="60" y="24.5" text-anchor="middle" font-family="Space Mono, monospace" font-size="6.2" font-weight="700" fill="${on ? accent : "#64748b"}">${spec.badge}</text>` : `<circle cx="60" cy="19" r="3.4" fill="${on ? "#ef4444" : "#334155"}" stroke="#000" stroke-width="0.8"/>`}
      ${spec.knobs.map(drawKnob).join("")}
      ${spec.toggles.map(drawToggle).join("")}
      <text x="60" y="79" text-anchor="middle" font-family="Space Grotesk, sans-serif" font-size="10.5" font-weight="900" fill="${textCol}" letter-spacing="0.8">${spec.badge}</text>
      <text x="60" y="87" text-anchor="middle" font-family="Space Mono, monospace" font-size="5.6" font-weight="700" fill="${textCol}" opacity="0.78">${spec.plate}</text>
      ${drawFootswitch()}
    </svg>`;
  }

  function render(ef, mode = "realistic", light = null) {
    const isLight = isLightUi(light);
    const P = themePalette(isLight ? "mono-light" : mode);
    if (!ef || ef.isNone) return renderNone(P);
    // Keep authentic dark-mode pedal artwork across Dark & Light modes; CSS softens shadows/contrast harmoniously on parchment
    if (mode === "gp200-hw") return renderGp200Hardware(ef, false);
    return renderRealistic(ef, false);
  }

  function skinColor(ef, mode = "realistic") {
    if (!ef || ef.isNone) return "#64748b";
    const fam = ef.familyName || "DST";
    if (mode === "gp200-hw") {
      const HW_GLOW = {
        PRE: "#3b98ff",
        WAH: "#94a3b8",
        DST: "#ff3856",
        AMP: "#c4a775",
        NR:  "#cbd5e1",
        CAB: "#94a3b8",
        EQ:  "#1fe09c",
        MOD: "#3cd6ff",
        DLY: "#ff3d96",
        RVB: "#ffac36",
        VOL: "#94a3b8",
        NAM: "#8b5cf6",
      };
      return HW_GLOW[fam] || "#ff3856";
    }
    const clean = String(ef.algorithmName || "").replace(/^(?:IR|NAM|SnapTone)\s*\d+\s*[·:\-_]?\s*/i, "").trim();
    const n = clean.replace(/[_\-./]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    const empty = !clean || /^(vac[ií]o|empty|none|---|\d+)$/i.test(clean);
    if (fam === "WAH") return "#a855f7";
    if (fam === "VOL") return "#94a3b8";

    if (fam === "NAM") {
      const namSp = resolveSpec(ef);
      if (namSp) {
        if (namSp.glow) return namSp.glow;
        const top = namSp.tolexTop || namSp.top || "";
        return hexLuma(top) < 62 ? (namSp.accent || "#a78bfa") : (top || namSp.accent || "#a78bfa");
      }
      return "#a78bfa";
    }

    const brandGlow = () => {
      if (empty) return null;
      if (/gp\s*henson\s*pink|pink\s*amp/.test(n)) return "#f472b6";
      if (/gp\s*henson\s*rose/.test(n)) return "#fb7185";
      if (/gp\s*henson\s*cherub|gp\s*asato\b|gp\s*asato\s*2/.test(n)) return "#f59e0b";
      if (/gp\s*gojira\s*rust|gp\s*abasi\s*rhythm/.test(n)) return "#f97316";
      if (/gp\s*-\s*fortin|fortin|nameless|gp\s*nts\b|gp\s*gojira|gp\s*misha\s*lead/.test(n)) return "#ef4444";
      if (/octopus|parallax|gp\s*abasi\s*lead|gp\s*soldano/.test(n)) return "#a855f7";
      if (/gp\s*nolly|gp\s*ac20|morgan\s*ac20|gp\s*abasi\s*clean/.test(n)) return "#22d3ee";
      if (/gp\s*petrucci|jp-?2c|gp\s*plini|gp\s*asato\s*3|gp\s*misha|gp\s*nts\s*clean|darkglass|b7k/.test(n)) return "#38bdf8";
      if (/gp\s*mgf/.test(n)) return "#eab308";
      if (/juice|orange|ppc|rockerverb|ad30|terror/.test(n)) return "#f97316";
      if (/tweedy|tweed|bellman|bassman|dumb|dumble|^ac$|om$|jumbo|bird|ga$|mandolin|acoustic|taylor|martin/.test(n)) return "#d9a05b";
      if (/foxy|vox|ac\s?30|ac\s?15|alnico/.test(n)) return "#b91c1c";
      if (/solo|soldano|slo|revolt|revv/.test(n)) return "#a855f7";
      if (/^uk |marshall|1960|greenback|jcm|plexi|flagman|friedman|match|matt|dc\s?30|bad-?kt|bad\s?cat|mini\s?bass|markbass/.test(n)) return "#facc15";
      if (/ev\s?51|evh|5150|6505|dizz|diezel|vh4|j-?120|jc-?120|roland|dark |fender|twin|deluxe|silver|l-?star|lone\s?star|bog\s?blue|ampg|ampeg|svt|h-way|hiwatt|bass\s?pre|darkglass/.test(n)) return "#38bdf8";
      if (/z38|dr\.?\s?z|bog\s?red|eagle|engl|power\s?ld|mess\s?dual|mesa|recto|boogie/.test(n)) return "#ef4444";
      return null;
    };

    if (fam === "AMP") return brandGlow() || "#f59e0b";
    if (fam === "CAB") {
      const bg = brandGlow();
      if (bg) return bg;
      if (/^ir\s*\d+/i.test(ef.algorithmName || "")) return "#38bdf8";
      return "#f59e0b";
    }
    const sp = resolveCatalogStompSpec({ ...ef, algorithmName: clean || ef.algorithmName }, false);
    const darkSet = new Set(["#18181b", "#1c1917", "#1f2937", "#27272a", "#1e1b4b", "#09090b", "#1e3a5f"]);
    return darkSet.has((sp.top || "").toLowerCase()) ? (sp.accent || "#ef4444") : (sp.top || sp.accent || "#ef4444");
  }

  function resolveSpec(ef) {
    if (!ef) return null;
    try {
      const fam = ef.familyName || "DST";
      const P = themePalette("realistic");
      if (fam === "NAM") {
        const namSpec = renderRealistic({ ...ef, __specOnly: true }, false);
        if (namSpec && typeof namSpec === "object") return namSpec;
      }
      if (fam === "AMP") {
        const amp = renderRealistic({ ...ef, __specOnly: true }, false);
        return { kind: "amp", ...(amp && typeof amp === "object" ? amp : resolveAmp(ef.algorithmName || "", P)) };
      }
      if (fam === "CAB") {
        const cab = renderRealistic({ ...ef, __specOnly: true }, false);
        return { kind: "cab", ...(cab && typeof cab === "object" ? cab : resolveCab(ef.algorithmName || "", P)) };
      }
      const sp = resolveCatalogStompSpec(ef, false);
      if (fam === "EQ" || sp.faders) return { kind: "eq", ...sp };
      return { kind: "stomp", ...sp };
    } catch {
      return null;
    }
  }

  return { render, skinColor, resolveSpec };
})();
