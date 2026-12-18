/* GP-200 Mod Studio · Smart Songbook & Guitar Chord Engine (smartChord / CifraClub / Ultimate Guitar style)
 * 100% Offline: Transposer, Capo, ChordPro + CifraClub/UG Parser, Multi-Voicing SVG Guitar Diagrams & WebAudio Strum
 */
window.SongbookEngine = (() => {
  const SHARPS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const FLATS  = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const NOTE_TO_PC = {
    C: 0, "B#": 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, Fb: 4,
    F: 5, "E#": 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11, Cb: 11,
  };
  const FLAT_KEYS = new Set(["F", "Bb", "Eb", "Ab", "Db", "Gb", "Dm", "Gm", "Cm", "Fm", "Bbm", "Ebm"]);
  const LATIN_TO_AM = { do: "C", re: "D", mi: "E", fa: "F", sol: "G", la: "A", si: "B" };
  const LATIN_TOK_RE = /^(do|re|mi|fa|sol|la|si)([#b]?)((?:maj|min|m|M|dim|aug|sus|add|no|º|ø|\+|-)?[0-9]{0,2}(?:\([^)\s]{1,8}\))?)(?:\/(do|re|mi|fa|sol|la|si)([#b]?))?$/i;
  const LATIN_CLEAR_RE = /^(?:(?:do|re|mi|fa|sol|la|si)(?:[#b]|(?:maj|min|m|M|dim|aug|sus|add|no|º|ø|\+|-)[0-9]*|[0-9]+)(?:\/(?:do|re|mi|fa|sol|la|si)[#b]?)?|(?:DO|RE|MI|FA|SOL|LA|SI)(?:[#b]?)(?:\/(?:DO|RE|MI|FA|SOL|LA|SI)[#b]?)?)$/;

  // Regex matching standard + worship/jazz guitar chords: C, Am, F#m7, BM7, Bbmaj7, Dsus4, D2, C/G, Bm7(11), D(add4), A(add9), E5, etc.
  const CHORD_CORE = "([A-G])([#b]?)(maj|min|m|M|dim|aug|sus|add|no|º|ø|\\+|-)?([0-9]{0,2})((?:(?:\\([^)\\s]{1,8}\\)|(?:sus|add|maj|min|dim|aug|no|b|#)[0-9]{0,2}|[b#+-][0-9]{1,2}))*)(?:/([A-G][#b]?))?";
  const CHORD_FULL_RE = new RegExp(`^${CHORD_CORE}$`);
  const CHORD_TOKEN_RE = new RegExp(`(^|[\\s|(\\[-])(${CHORD_CORE})(?=$|[\\s|)\\],.;:!?*-])`, "g");
  const SEC_PREFIX_RE = /^((?:intro|verso|verse|coro|chorus|estribillo|puente|bridge|pre-?coro|pre-?chorus|solo|outro|final|interludio|interlude|instrumental|refr[aã]o|parte\s*\d?|coda|tag|riff)\s*\d*)\s*:\s*(.+)$/i;

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function noteToPc(note) {
    if (!note) return -1;
    const norm = note[0].toUpperCase() + (note.slice(1) || "");
    return Object.prototype.hasOwnProperty.call(NOTE_TO_PC, norm) ? NOTE_TO_PC[norm] : -1;
  }

  function pcToNote(pc, useFlats = false) {
    const idx = ((pc % 12) + 12) % 12;
    return useFlats ? FLATS[idx] : SHARPS[idx];
  }

  function isChordToken(tok) {
    if (!tok) return false;
    const clean = tok.trim().replace(/^[\(\[]+|[\],.;:!*]+$/g, "").replace(/\)+$/, (m) => {
      // Keep closing ')' if it matches an opening '(' inside the chord (e.g. D(add4), Bm7(11))
      const opens = (tok.match(/\(/g) || []).length;
      const closes = (tok.match(/\)/g) || []).length;
      return closes > opens ? m.slice(closes - opens) : m;
    });
    if (!clean || clean.length > 16) return false;
    const m = clean.match(CHORD_FULL_RE);
    if (!m) return false;
    const suffix = (m[3] || "") + (m[4] || "") + (m[5] || "");
    if (suffix && !/^(m|min|maj|M|dim|aug|sus|add|no|º|ø|\+|-|\(|\)|[0-9]|b|#)+$/.test(suffix)) return false;
    return true;
  }

  function parseChord(symbol) {
    const clean = String(symbol || "").trim();
    const m = clean.match(CHORD_FULL_RE);
    if (!m) return null;
    const root = m[1] + (m[2] || "");
    const rootPc = noteToPc(root);
    if (rootPc < 0) return null;
    const qual = m[3] || "";
    const num = m[4] || "";
    const ext = m[5] || "";
    const bass = m[6] || "";
    const bassPc = bass ? noteToPc(bass) : -1;
    return { raw: clean, root, rootPc, qual, num, ext, bass, bassPc, suffix: qual + num + ext };
  }

  function transposeNote(note, semitones, useFlats = false) {
    const pc = noteToPc(note);
    if (pc < 0) return note;
    return pcToNote(pc + semitones, useFlats);
  }

  function transposeChord(symbol, semitones, useFlats = false) {
    if (!semitones) {
      const p = parseChord(symbol);
      if (!p) return symbol;
      const r = pcToNote(p.rootPc, useFlats);
      const b = p.bassPc >= 0 ? "/" + pcToNote(p.bassPc, useFlats) : "";
      return r + p.suffix + b;
    }
    const p = parseChord(symbol);
    if (!p) return symbol;
    const newRoot = transposeNote(p.root, semitones, useFlats);
    const newBass = p.bass ? "/" + transposeNote(p.bass, semitones, useFlats) : "";
    return newRoot + p.suffix + newBass;
  }

  function simplifyChord(symbol) {
    const p = parseChord(symbol);
    if (!p) return symbol;
    const isMinor = p.qual === "m" || p.qual === "min" || p.qual === "-";
    const isDim = p.qual === "dim" || p.qual === "º" || p.qual === "ø";
    if (isDim) return p.root + "m";
    return p.root + (isMinor ? "m" : "");
  }

  const EASY_OPEN_SET = new Set(["C", "G", "D", "A", "E", "Am", "Em", "Dm", "A7", "E7", "D7", "G7", "Cadd9", "Dsus4", "Asus2"]);

  function suggestBestCapo(rawBody, semitones = 0, baseKey = "") {
    // Score capo frets 0..9 by how many chords become easy open shapes (classic smartChord feature)
    const baseRes = renderSongHtml(rawBody, { semitones, capo: 0, baseKey, showChords: true });
    if (!baseRes.chords.length) return { capo: 0, easyPct: 100, chords: [] };
    let best = { capo: 0, score: -1, easyPct: 0, chords: baseRes.chords };
    for (let capo = 0; capo <= 9; capo++) {
      const r = renderSongHtml(rawBody, { semitones, capo, baseKey, showChords: true });
      let easy = 0;
      r.chords.forEach((ch) => {
        const simp = simplifyChord(ch);
        if (EASY_OPEN_SET.has(ch) || EASY_OPEN_SET.has(simp)) easy++;
      });
      // Slight preference for lower capo frets when tied
      const score = (easy / r.chords.length) * 100 - capo * 1.2;
      if (score > best.score) {
        best = { capo, score, easyPct: Math.round((easy / r.chords.length) * 100), chords: r.chords };
      }
    }
    return best;
  }

  function shouldUseFlats(baseKey, semitones, accidentalPref = "auto") {
    if (accidentalPref === "flat") return true;
    if (accidentalPref === "sharp") return false;
    if (!baseKey) return false;
    const p = parseChord(baseKey);
    if (!p) return false;
    const targetPc = ((p.rootPc + semitones) % 12 + 12) % 12;
    const isMinor = p.qual === "m" || p.qual === "min" || p.qual === "-";
    const candFlat = FLATS[targetPc] + (isMinor ? "m" : "");
    return FLAT_KEYS.has(candFlat);
  }

  /* ==================== SMART PARSER (CHORDPRO + CIFRACLUB + ULTIMATE GUITAR) ==================== */
  function isTabLine(line) {
    const t = line.trim();
    if (!t) return false;
    if (/^[eEBGDAdg]\|[-0-9hHpP\/\\b~x()^s| ]{4,}/.test(t)) return true;
    if (/^\|?[-]{3,}[-0-9hHpP\/\\b~x| ]+\|?$/.test(t) && /[0-9]/.test(t)) return true;
    return false;
  }

  function isSectionLine(line) {
    const t = line.trim();
    if (!t) return false;
    if (/^\[(intro|verso|verse|coro|chorus|estribillo|puente|bridge|pre-?coro|pre-?chorus|solo|outro|final|interludio|interlude|instrumental|refrão|refrao|parte|part|coda|tag|riff)[^\]]*\]$/i.test(t)) {
      return true;
    }
    if (/^(intro|verso|verse|coro|chorus|estribillo|puente|bridge|pre-?coro|solo|outro|final|interludio|refrão|parte\s*\d?)(\s*\d*)?\s*:$/i.test(t)) {
      return true;
    }
    return false;
  }

  function unglueChords(line) {
    return String(line || "")
      .replace(/([A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|º|ø|\+|-)?[0-9]{0,2}(?:\([^)\s]{1,8}\))?(?:\/[A-G][#b]?)?)(?=[A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|º|ø|\+|-|[0-9]|\/|\(|$))/g, "$1 ")
      .replace(/([A-G][#b]?(?:m|maj|min|dim|aug|sus|add)?[0-9]?(?:\([^)]+\))?(?:\/[A-G][#b]?)?)\s*[-–—]\s*(?=[A-G][#b]?)/g, "$1 ");
  }

  function splitChordTokens(line) {
    return unglueChords(line)
      .split(/[\s|]+/)
      .filter(Boolean);
  }

  function isChordOnlyLine(line) {
    const t = line.trim();
    if (!t || isTabLine(t) || isSectionLine(t)) return false;
    // Ignore ChordPro lines containing [Am]
    if (/\[[A-G][#b]?[^\]]*\]/.test(t)) return false;
    const rawTokens = splitChordTokens(t);
    if (!rawTokens.length) return false;
    let chordHits = 0;
    let nonNoise = 0;
    for (const tok of rawTokens) {
      if (/^([xX][0-9]+|[0-9]+[xX]|[-–—\/\\.,:;()\[\]*•·]+)$/.test(tok)) continue;
      nonNoise++;
      if (isChordToken(tok)) chordHits++;
    }
    if (nonNoise === 0) return false;
    // Single "A" or "E" alone on a line could be Spanish preposition; require >1 token or chord with suffix/accidental
    if (nonNoise === 1 && chordHits === 1) {
      const only = rawTokens.find((x) => isChordToken(x)) || "";
      if (only === "A" || only === "E" || only === "a" || only === "e") return false;
      return true;
    }
    return chordHits >= 1 && chordHits / nonNoise >= 0.58;
  }

  function normalizeLatinIfNeeded(text) {
    // Convert Latin chord names (Do/DO, Sol/SOL, Lam7, SIm, mim...) only on lines that clearly look like chord lines
    return text.split(/\r?\n/).map((line) => {
      const t = line.trim();
      if (!t) return line;
      const toks = t.split(/[\s|\-]+/).filter((x) => x && !/^([xX]\d+|\d+[xX]|\/\/|[:.,()]+)$/.test(x));
      if (!toks.length) return line;
      const latinHits = toks.filter((w) => LATIN_TOK_RE.test(w)).length;
      const clearHits = toks.filter((w) => LATIN_CLEAR_RE.test(w)).length;
      const isSingleClear = toks.length === 1 && clearHits === 1;
      const isMultiLatin = latinHits >= 2 && latinHits / toks.length >= 0.65 && (clearHits >= 1 || latinHits === toks.length);
      if (isSingleClear || isMultiLatin) {
        return line.replace(/(^|[\s|(\[-])([a-zA-Z#b0-9/()+ºø-]+)(?=$|[\s|)\],.;:!?*-])/g, (full, lead, tok) => {
          const m = tok.match(LATIN_TOK_RE);
          if (!m) return full;
          const root = LATIN_TO_AM[m[1].toLowerCase()] || m[1];
          const acc = m[2] || "";
          const rest = m[3] || "";
          const bass = m[4] ? "/" + (LATIN_TO_AM[m[4].toLowerCase()] || m[4]) + (m[5] || "") : "";
          return lead + root + acc + rest + bass;
        });
      }
      return line;
    }).join("\n");
  }

  function extractChordProMeta(rawText) {
    const meta = { title: "", artist: "", key: "", capo: 0, tempo: 0 };
    const cleanLines = [];
    const lines = String(rawText || "").split(/\r?\n/);
    for (const line of lines) {
      const dir = line.trim().match(/^\{([a-z_]+)\s*(?::\s*(.*?))?\}$/i);
      if (dir) {
        const k = dir[1].toLowerCase();
        const v = (dir[2] || "").trim();
        if (k === "t" || k === "title") meta.title = v;
        else if (k === "st" || k === "subtitle" || k === "artist" || k === "a") meta.artist = v;
        else if (k === "key") meta.key = v;
        else if (k === "capo") meta.capo = Math.max(0, Math.min(11, parseInt(v, 10) || 0));
        else if (k === "tempo" || k === "bpm") meta.tempo = parseInt(v, 10) || 0;
        else if (k === "c" || k === "comment" || k === "ci") cleanLines.push(`[${v}]`);
        else if (k === "soc" || k === "start_of_chorus") cleanLines.push("[Coro]");
        else if (k === "sov" || k === "start_of_verse") cleanLines.push("[Verso]");
        else if (k === "sob" || k === "start_of_bridge") cleanLines.push("[Puente]");
        // Ignore end_of_* directives cleanly
        continue;
      }
      cleanLines.push(line);
    }
    return { meta, body: cleanLines.join("\n").trim() };
  }

  function detectKeyFromText(text) {
    const counts = {};
    let firstChord = "";
    const lines = String(text || "").split(/\r?\n/);
    for (const line of lines) {
      const inlineMatches = line.match(/\[([A-G][#b]?[^\]]*)\]/g);
      if (inlineMatches) {
        for (const m of inlineMatches) {
          const ch = m.slice(1, -1).trim();
          const p = parseChord(ch);
          if (p) {
            const norm = p.root + (p.qual === "m" || p.qual === "min" ? "m" : "");
            if (!firstChord) firstChord = norm;
            counts[norm] = (counts[norm] || 0) + 1;
          }
        }
      } else if (isChordOnlyLine(line)) {
        for (const tok of line.trim().split(/[\s|]+/)) {
          const p = parseChord(tok);
          if (p) {
            const norm = p.root + (p.qual === "m" || p.qual === "min" ? "m" : "");
            if (!firstChord) firstChord = norm;
            counts[norm] = (counts[norm] || 0) + 1;
          }
        }
      }
    }
    if (firstChord) return firstChord;
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted[0]?.[0] || "C";
  }

  /* Render song text into interactive HTML + return unique transposed chords list */
  function renderSongHtml(rawBody, opts = {}) {
    const semitones = Number(opts.semitones || 0);
    const capo = Number(opts.capo || 0);
    const totalShift = semitones - capo;
    const viewMode = opts.viewMode || (opts.showChords === false ? "lyrics" : "both"); // "both" | "lyrics" | "chords"
    const showChords = viewMode !== "lyrics";
    const chordsOnly = viewMode === "chords";
    const simplify = !!opts.simplify;
    const useFlats = shouldUseFlats(opts.baseKey || "", totalShift, opts.accidentalPref || "auto");
    const uniqueChords = [];
    const seen = new Set();

    const registerChord = (ch) => {
      let tr = transposeChord(ch, totalShift, useFlats);
      if (simplify) tr = simplifyChord(tr);
      if (!seen.has(tr)) {
        seen.add(tr);
        uniqueChords.push(tr);
      }
      return tr;
    };

    const renderWordGroupedPairs = (tokens, extraCls = "") => {
      const groups = [];
      for (const tok of tokens) {
        if (groups.length && tok.joinPrev && groups[groups.length - 1][groups[groups.length - 1].length - 1].joinNext) {
          groups[groups.length - 1].push(tok);
        } else {
          groups.push([tok]);
        }
      }
      const pairHtml = (t) => {
        const chHtml = t.chord
          ? `<button type="button" class="sb-ch" data-chord="${escHtml(t.chord)}">${escHtml(t.chord)}</button>`
          : `<span class="sb-ch-empty">&nbsp;</span>`;
        const tx = t.text ? escHtml(t.text) : "&nbsp;";
        return `<span class="sb-pair">${chHtml}<span class="sb-tx">${tx}</span></span>`;
      };
      const inner = groups.map((grp) => {
        if (grp.length === 1) return pairHtml(grp[0]);
        return `<span class="sb-wg">${grp.map(pairHtml).join("")}</span>`;
      }).join("");
      return `<div class="sb-pro-line${extraCls}${inChorus ? " in-chorus" : ""}">${inner}</div>`;
    };

    const pushSegmentedText = (tokens, text, firstChord) => {
      if (!text) {
        if (firstChord) tokens.push({ chord: registerChord(firstChord), text: "", joinPrev: false, joinNext: false });
        return;
      }
      const chunks = text.match(/^\s+\S+\s*|\S+\s*|\s+/g) || [text];
      chunks.forEach((chunk, idx) => {
        const ch = idx === 0 && firstChord ? registerChord(firstChord) : "";
        const startsWs = /^\s/.test(chunk);
        const endsWs = /\s$/.test(chunk);
        tokens.push({
          chord: ch,
          text: chunk,
          joinPrev: idx === 0 && !startsWs,
          joinNext: idx === chunks.length - 1 && !endsWs,
        });
      });
    };

    const renderWrappedChordLine = (rawLine) => {
      const tokenRe = new RegExp(`(^|[\\s|(\\[-])(${CHORD_CORE})(?=$|[\\s|)\\],.;:!?*-])`, "g");
      let lastIdx = 0;
      let html = "";
      let m;
      while ((m = tokenRe.exec(rawLine)) !== null) {
        const lead = m[1] || "";
        const tok = m[2] || "";
        const before = rawLine.slice(lastIdx, m.index) + lead;
        const cleanBefore = before.replace(/\s+/g, " ").trim();
        if (cleanBefore) html += `<span class="sb-chord-sep">${escHtml(cleanBefore)}</span>`;
        if (isChordToken(tok)) {
          const tr = registerChord(tok);
          html += `<button type="button" class="sb-ch${chordsOnly ? " chord-chip" : " inline"}" data-chord="${escHtml(tr)}">${escHtml(tr)}</button>`;
        } else {
          html += `<span class="sb-chord-sep">${escHtml(tok)}</span>`;
        }
        lastIdx = m.index + m[0].length;
      }
      const tail = rawLine.slice(lastIdx).replace(/\s+/g, " ").trim();
      if (tail) html += `<span class="sb-chord-sep">${escHtml(tail)}</span>`;
      return `<div class="sb-chord-line chord-wrap${inChorus ? " in-chorus" : ""}">${html}</div>`;
    };

    const isLyricFollowerLine = (ln) => {
      if (ln === undefined || ln === null) return false;
      const t = ln.trim();
      if (!t || isSectionLine(t) || isTabLine(ln)) return false;
      if (/\[[A-G][#b]?[^\]]*\]/.test(t)) return false;
      if (SEC_PREFIX_RE.test(t)) return false;
      if (isChordOnlyLine(ln)) return false;
      if ((t === "A" || t === "E") && t.length === 1) return false;
      return true;
    };

    const lines = normalizeLatinIfNeeded(String(rawBody || "").replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/[\u200B-\u200D\uFEFF]/g, "")).split(/\r?\n/);
    const out = [];
    let inChorus = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) {
        if (!chordsOnly) out.push(`<div class="sb-blank"></div>`);
        continue;
      }

      if (isSectionLine(trimmed)) {
        const label = trimmed.replace(/^\[|\]$/g, "").replace(/:$/, "").trim();
        const isChorus = /^(coro|chorus|estribillo|refr[aã]o|pre-?coro|pre-?chorus)/i.test(label);
        const isBridge = /^(puente|bridge|coda)/i.test(label);
        const isSolo = /^(solo|intro|riff|outro|final|interludio|interlude|instrumental)/i.test(label);
        inChorus = isChorus;
        const cls = isChorus ? " chorus" : (isBridge ? " bridge" : (isSolo ? " solo" : ""));
        out.push(`<div class="sb-sec${cls}"><span>${escHtml(label)}</span></div>`);
        continue;
      }

      if (isTabLine(line)) {
        if (showChords) {
          out.push(`<div class="sb-tab">${escHtml(line)}</div>`);
        }
        continue;
      }

      // ChordPro inline format: [Am]Hello [G]world
      if (/\[[A-G][#b]?[^\]]*\]/.test(line)) {
        if (!showChords) {
          const lyricOnly = line.replace(/\[[^\]]+\]/g, "").trim();
          if (lyricOnly) out.push(`<div class="sb-lyric${inChorus ? " in-chorus" : ""}">${escHtml(lyricOnly)}</div>`);
          continue;
        }
        if (chordsOnly) {
          const ms = line.match(/\[([A-G][#b]?[^\]]*)\]/g) || [];
          const btns = ms.map((m) => m.slice(1, -1).trim()).filter(isChordToken).map((ch) => {
            const tr = registerChord(ch);
            return `<button type="button" class="sb-ch chord-chip" data-chord="${escHtml(tr)}">${escHtml(tr)}</button>`;
          }).join(" ");
          if (btns) out.push(`<div class="sb-chord-line chord-wrap${inChorus ? " in-chorus" : ""}">${btns}</div>`);
          continue;
        }
        // Build word-grouped stacked chord-over-lyric segments (smartChord / ChordPro style)
        const parts = line.split(/(\[[A-G][#b]?[^\]]*\])/g);
        const tokens = [];
        let pendingChord = "";
        for (const part of parts) {
          if (!part) continue;
          const cm = part.match(/^\[([A-G][#b]?[^\]]*)\]$/);
          if (cm && isChordToken(cm[1])) {
            if (pendingChord) {
              pushSegmentedText(tokens, "", pendingChord);
            }
            pendingChord = cm[1];
          } else {
            pushSegmentedText(tokens, part, pendingChord);
            pendingChord = "";
          }
        }
        if (pendingChord) {
          pushSegmentedText(tokens, "", pendingChord);
        }
        out.push(renderWordGroupedPairs(tokens));
        continue;
      }

      // Section label + chords on the same line (e.g. "Intro: D A Bm G", "SOLO: Am F G")
      const secPref = trimmed.match(SEC_PREFIX_RE);
      if (secPref && (isChordOnlyLine(secPref[2]) || isChordToken(secPref[2].trim()))) {
        const label = secPref[1].trim();
        const chordPart = secPref[2];
        const isChorus = /^(coro|chorus|estribillo|refr[aã]o|pre-?coro|pre-?chorus)/i.test(label);
        const isBridge = /^(puente|bridge|coda)/i.test(label);
        const isSolo = /^(solo|intro|riff|outro|final|interludio|interlude|instrumental)/i.test(label);
        inChorus = isChorus;
        const cls = isChorus ? " chorus" : (isBridge ? " bridge" : (isSolo ? " solo" : ""));
        out.push(`<div class="sb-sec${cls}"><span>${escHtml(label)}</span></div>`);
        if (showChords) {
          out.push(renderWrappedChordLine(chordPart));
        }
        continue;
      }

      // CifraClub / Ultimate Guitar chord-over-lyric line (including standalone uppercase A/E right above lyrics)
      const isStandaloneAE = (trimmed === "A" || trimmed === "E") && (i + 1 < lines.length) && lines[i + 1].trim().length > 2 && !isChordOnlyLine(lines[i + 1]) && !isSectionLine(lines[i + 1].trim());
      if (isChordOnlyLine(line) || isStandaloneAE) {
        if (!showChords) continue;
        if (chordsOnly) {
          const toks = splitChordTokens(line.trim()).filter(isChordToken);
          const btns = toks.map((tok) => {
            const tr = registerChord(tok);
            return `<button type="button" class="sb-ch chord-chip" data-chord="${escHtml(tr)}">${escHtml(tr)}</button>`;
          }).join(" ");
          if (btns) out.push(`<div class="sb-chord-line chord-wrap${inChorus ? " in-chorus" : ""}">${btns}</div>`);
          continue;
        }
        // Pair chord line with lyric line underneath into word-grouped flex-wrap blocks so large fonts never clip horizontally!
        const nextLine = i + 1 < lines.length ? lines[i + 1] : null;
        if (isLyricFollowerLine(nextLine)) {
          const chordMatches = [];
          const tokenRe = new RegExp(`(^|[\\s|(\\[-])(${CHORD_CORE})(?=$|[\\s|)\\],.;:!?*-])`, "g");
          let m;
          while ((m = tokenRe.exec(line)) !== null) {
            const tok = m[2];
            if (isChordToken(tok)) {
              chordMatches.push({ col: m.index + (m[1] || "").length, tok });
            }
          }
          if (chordMatches.length) {
            const tokens = [];
            let cursor = 0;
            for (let k = 0; k < chordMatches.length; k++) {
              const { col, tok } = chordMatches[k];
              if (col > cursor) {
                const preText = cursor < nextLine.length ? nextLine.slice(cursor, col) : "";
                if (preText) pushSegmentedText(tokens, preText, "");
                cursor = col;
              }
              const nextCol = k + 1 < chordMatches.length ? chordMatches[k + 1].col : Math.max(nextLine.length, col);
              const segText = cursor < nextLine.length ? nextLine.slice(cursor, nextCol) : "";
              pushSegmentedText(tokens, segText, tok);
              cursor = nextCol;
            }
            if (cursor < nextLine.length) {
              pushSegmentedText(tokens, nextLine.slice(cursor), "");
            }
            out.push(renderWordGroupedPairs(tokens, " mono-align"));
            i++; // consumed lyric line underneath
            continue;
          }
        }
        out.push(renderWrappedChordLine(line));
        continue;
      }

      if (chordsOnly) continue;
      out.push(`<div class="sb-lyric${inChorus ? " in-chorus" : ""}">${escHtml(line)}</div>`);
    }

    return { html: out.join(""), chords: uniqueChords, useFlats };
  }

  function _walkSongChords(rawBody, onChord) {
    const norm = normalizeLatinIfNeeded(
      String(rawBody || "").replace(/[\u00A0\u2000-\u200A\u202F]/g, " ").replace(/[\u200B-\u200D\uFEFF]/g, "")
    );
    const lines = norm.split(/\r?\n/);
    const outLines = [];
    let count = 0;

    const replaceLineTokens = (ln) => {
      const tokenRe = new RegExp(`(^|[\\s|(\\[-])(${CHORD_CORE})(?=$|[\\s|)\\],.;:!?*-])`, "g");
      let res = "";
      let last = 0;
      let deltaSpace = 0;
      let m;
      while ((m = tokenRe.exec(ln)) !== null) {
        const lead = m[1] || "";
        const tok = m[2] || "";
        const segStart = m.index + lead.length;
        let between = ln.slice(last, segStart);
        if (deltaSpace < 0 && /^[ ]+/.test(between)) {
          const leadSp = between.match(/^[ ]+/)[0].length;
          const trim = Math.min(Math.max(0, leadSp - 1), -deltaSpace);
          between = between.slice(trim);
          deltaSpace = 0;
        } else if (deltaSpace > 0 && /^[ ]+/.test(between)) {
          between = " ".repeat(deltaSpace) + between;
          deltaSpace = 0;
        } else {
          deltaSpace = 0;
        }
        res += between;
        if (isChordToken(tok)) {
          const rep = onChord(tok, count++);
          if (rep === "") {
            res += " ".repeat(tok.length);
            deltaSpace = 0;
          } else {
            res += rep;
            deltaSpace = tok.length - rep.length;
          }
        } else {
          res += tok;
        }
        last = m.index + m[0].length;
      }
      let tail = ln.slice(last);
      if (deltaSpace < 0 && /^[ ]+/.test(tail)) {
        const leadSp = tail.match(/^[ ]+/)[0].length;
        const trim = Math.min(Math.max(0, leadSp - 1), -deltaSpace);
        tail = tail.slice(trim);
      }
      res += tail;
      return res;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (!trimmed || isSectionLine(trimmed) || isTabLine(line)) {
        outLines.push(line);
        continue;
      }
      // Pipe bar-chart line (|G |D/F# |Em7 |C2 |)
      if (trimmed.startsWith("|") && trimmed.endsWith("|") && (trimmed.match(/\|/g) || []).length >= 3) {
        const updated = line.replace(/[^|\s]+/g, (tok) => (isChordToken(tok) ? onChord(tok, count++) : tok));
        outLines.push(updated);
        continue;
      }
      // Inline ChordPro line: [Am]Hello [G]world
      if (/\[[A-G][#b]?[^\]]*\]/.test(line)) {
        const updated = line.replace(/\[([A-G][#b]?[^\]]*)\]/g, (full, ch) => {
          if (!isChordToken(ch)) return full;
          const rep = onChord(ch, count++);
          return rep === "" ? "" : `[${rep}]`;
        });
        outLines.push(updated);
        continue;
      }
      // Section label + chords on the same line (e.g. "Intro: D A Bm G")
      const secPref = trimmed.match(SEC_PREFIX_RE);
      if (secPref && (isChordOnlyLine(secPref[2]) || isChordToken(secPref[2].trim()))) {
        const colonIdx = line.indexOf(":");
        if (colonIdx >= 0) {
          const head = line.slice(0, colonIdx + 1);
          const rest = replaceLineTokens(line.slice(colonIdx + 1));
          outLines.push(head + rest);
          continue;
        }
      }
      // 2-line chord-over-lyric or standalone chord line
      const isStandaloneAE = (trimmed === "A" || trimmed === "E") && (i + 1 < lines.length) && lines[i + 1].trim().length > 2 && !isChordOnlyLine(lines[i + 1]) && !isSectionLine(lines[i + 1].trim());
      if (isChordOnlyLine(line) || isStandaloneAE) {
        const updated = replaceLineTokens(line);
        if (updated.trim() === "" && trimmed !== "") {
          continue; // drop now-empty chord line after deleting its last chord
        }
        outLines.push(updated.replace(/ +$/, ""));
        continue;
      }
      outLines.push(line);
    }
    return outLines.join("\n");
  }

  function replaceChordOccurrence(rawBody, targetIdx, newChord) {
    const cleanNew = String(newChord || "").trim();
    return _walkSongChords(rawBody, (tok, idx) => (idx === targetIdx ? cleanNew : tok));
  }

  function transposeSongBody(rawBody, semitones, useFlats = false) {
    if (!semitones) return String(rawBody || "");
    return _walkSongChords(rawBody, (tok) => transposeChord(tok, semitones, useFlats));
  }

  function exportChordPro(song) {
    const hdr = [
      `{title: ${song.title || "Sin título"}}`,
      song.artist ? `{artist: ${song.artist}}` : "",
      song.key ? `{key: ${song.key}}` : "",
      song.capo ? `{capo: ${song.capo}}` : "",
      song.bpm ? `{tempo: ${song.bpm}}` : "",
    ].filter(Boolean).join("\n");
    return `${hdr}\n\n${song.body || ""}\n`;
  }

  /* ==================== GUITAR TUNINGS, STRUMMING PATTERNS & DURATION HELPERS ==================== */
  const TUNINGS = [
    { id: "std",    name: "Estándar (E A D G B E)", short: "STD",    midi: [40, 45, 50, 55, 59, 64] },
    { id: "eb",     name: "½ Tono Abajo (Eb)",      short: "Eb",     midi: [39, 44, 49, 54, 58, 63] },
    { id: "dropd",  name: "Drop D (D A D G B E)",   short: "Drop D", midi: [38, 45, 50, 55, 59, 64] },
    { id: "dstd",   name: "D Estándar (1 Tono Ab.)",short: "D Std",  midi: [38, 43, 48, 53, 57, 62] },
    { id: "openg",  name: "Open G (D G D G B D)",   short: "Open G", midi: [38, 43, 50, 55, 59, 62] },
    { id: "dadgad", name: "DADGAD",                 short: "DADGAD", midi: [38, 45, 50, 55, 57, 62] },
  ];

  function getTuning(id) {
    return TUNINGS.find((t) => t.id === id) || TUNINGS[0];
  }

  const STRUM_PATTERNS = [
    { id: "",          name: "Sin patrón",        pattern: "" },
    { id: "poprock",   name: "Pop / Rock",        pattern: "D - D U - U D U" },
    { id: "fogon",     name: "Fogón / Acústico",  pattern: "D D U U D U" },
    { id: "ballad",    name: "Balada Lenta",      pattern: "D - D U D U D U" },
    { id: "rock8",     name: "Rock 8vos",         pattern: "D D D D D D D D" },
    { id: "reggae",    name: "Reggae / Ska",      pattern: "- U - U - U - U" },
    { id: "funk",      name: "Funk / Muted",      pattern: "D x U x D U x U" },
    { id: "waltz",     name: "Vals 3/4",          pattern: "D - U - U -" },
    { id: "arpeggio",  name: "Arpegio P-i-m-a",   pattern: "P i m a m i" },
  ];

  function parseStrumTokens(patternStr) {
    return String(patternStr || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 16)
      .map((tok) => {
        const u = tok.toUpperCase();
        if (u === "D" || u === "↓" || u === "B") return { type: "down", sym: "↓" };
        if (u === "U" || u === "↑" || u === "S") return { type: "up", sym: "↑" };
        if (u === "X" || u === "×") return { type: "mute", sym: "✕" };
        if (u === "-" || u === "." || u === "_") return { type: "rest", sym: "·" };
        return { type: "finger", sym: tok };
      });
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function parseDuration(str) {
    const t = String(str || "").trim();
    if (!t) return 210;
    if (t.includes(":")) {
      const [m, s] = t.split(":").map((x) => parseInt(x, 10) || 0);
      return Math.max(30, Math.min(1800, m * 60 + s));
    }
    const n = parseInt(t, 10);
    return Number.isFinite(n) && n > 0 ? Math.max(30, Math.min(1800, n)) : 210;
  }

  /* ==================== GUITAR CHORD VOICINGS & SVG DIAGRAM ENGINE ==================== */
  // Standard tuning MIDI notes: E2(40), A2(45), D3(50), G3(55), B3(59), E4(64)
  const TUNING = TUNINGS[0].midi;

  // Curated open voicings (frets: -1 muted, 0 open, >0 fret; fingers: 0 open/muted, 1-4 finger)
  const OPEN_VOICINGS = {
    "C":     [{ f: [-1, 3, 2, 0, 1, 0], d: [0, 3, 2, 0, 1, 0] }],
    "C2":    [{ f: [-1, 3, 2, 0, 3, 3], d: [0, 2, 1, 0, 3, 4] }, { f: [-1, 3, 0, 0, 1, 0], d: [0, 3, 0, 0, 1, 0] }],
    "Cmaj7": [{ f: [-1, 3, 2, 0, 0, 0], d: [0, 3, 2, 0, 0, 0] }],
    "C7":    [{ f: [-1, 3, 2, 3, 1, 0], d: [0, 3, 2, 4, 1, 0] }],
    "Cadd9": [{ f: [-1, 3, 2, 0, 3, 3], d: [0, 2, 1, 0, 3, 4] }, { f: [-1, 3, 2, 0, 3, 0], d: [0, 2, 1, 0, 3, 0] }],
    "Csus4": [{ f: [-1, 3, 3, 0, 1, 1], d: [0, 3, 4, 0, 1, 1] }],
    "C5":    [{ f: [-1, 3, 5, 5, -1, -1], d: [0, 1, 3, 4, 0, 0] }],
    "C/G":   [{ f: [3, 3, 2, 0, 1, 0], d: [3, 4, 2, 0, 1, 0] }],
    "C/E":   [{ f: [0, 3, 2, 0, 1, 0], d: [0, 3, 2, 0, 1, 0] }],
    "D":     [{ f: [-1, -1, 0, 2, 3, 2], d: [0, 0, 0, 1, 3, 2] }],
    "D2":    [{ f: [-1, -1, 0, 2, 3, 0], d: [0, 0, 0, 1, 3, 0] }],
    "Dm":    [{ f: [-1, -1, 0, 2, 3, 1], d: [0, 0, 0, 2, 3, 1] }],
    "D7":    [{ f: [-1, -1, 0, 2, 1, 2], d: [0, 0, 0, 2, 1, 3] }],
    "Dmaj7": [{ f: [-1, -1, 0, 2, 2, 2], d: [0, 0, 0, 1, 1, 1] }],
    "Dm7":   [{ f: [-1, -1, 0, 2, 1, 1], d: [0, 0, 0, 2, 1, 1] }],
    "Dsus2": [{ f: [-1, -1, 0, 2, 3, 0], d: [0, 0, 0, 1, 3, 0] }],
    "Dsus4": [{ f: [-1, -1, 0, 2, 3, 3], d: [0, 0, 0, 1, 3, 4] }],
    "D5":    [{ f: [-1, -1, 0, 2, 3, -1], d: [0, 0, 0, 1, 3, 0] }],
    "D/F#":  [{ f: [2, 0, 0, 2, 3, 2], d: [1, 0, 0, 2, 4, 3] }],
    "D/A":   [{ f: [-1, 0, 0, 2, 3, 2], d: [0, 0, 0, 1, 3, 2] }],
    "E":     [{ f: [0, 2, 2, 1, 0, 0], d: [0, 2, 3, 1, 0, 0] }],
    "E2":    [{ f: [0, 2, 4, 1, 0, 0], d: [0, 2, 4, 1, 0, 0] }],
    "E5":    [{ f: [0, 2, 2, -1, -1, -1], d: [0, 1, 2, 0, 0, 0] }],
    "Em":    [{ f: [0, 2, 2, 0, 0, 0], d: [0, 2, 3, 0, 0, 0] }],
    "E7":    [{ f: [0, 2, 0, 1, 0, 0], d: [0, 2, 0, 1, 0, 0] }, { f: [0, 2, 2, 1, 3, 0], d: [0, 2, 3, 1, 4, 0] }],
    "Em7":   [{ f: [0, 2, 2, 0, 3, 3], d: [0, 1, 2, 0, 3, 4] }, { f: [0, 2, 2, 0, 3, 0], d: [0, 1, 2, 0, 3, 0] }, { f: [0, 2, 0, 0, 0, 0], d: [0, 2, 0, 0, 0, 0] }],
    "Emaj7": [{ f: [0, 2, 1, 1, 0, 0], d: [0, 3, 1, 2, 0, 0] }],
    "Esus4": [{ f: [0, 2, 2, 2, 0, 0], d: [0, 2, 3, 4, 0, 0] }],
    "Eadd9": [{ f: [0, 2, 4, 1, 0, 0], d: [0, 2, 4, 1, 0, 0] }],
    "E/G#":  [{ f: [4, 2, 2, 1, 0, 0], d: [4, 2, 3, 1, 0, 0] }],
    "F":     [{ f: [1, 3, 3, 2, 1, 1], d: [1, 3, 4, 2, 1, 1] }, { f: [-1, -1, 3, 2, 1, 1], d: [0, 0, 3, 2, 1, 1] }],
    "Fmaj7": [{ f: [-1, -1, 3, 2, 1, 0], d: [0, 0, 3, 2, 1, 0] }, { f: [1, 3, 3, 2, 1, 0], d: [1, 3, 4, 2, 1, 0] }],
    "Fadd9": [{ f: [-1, -1, 3, 2, 1, 3], d: [0, 0, 3, 2, 1, 4] }],
    "F/A":   [{ f: [-1, 0, 3, 2, 1, 1], d: [0, 0, 3, 2, 1, 1] }],
    "F#m7":  [{ f: [2, 4, 2, 2, 2, 2], d: [1, 3, 1, 1, 1, 1] }, { f: [2, 0, 2, 2, 0, 0], d: [1, 0, 2, 3, 0, 0] }],
    "G":     [{ f: [3, 2, 0, 0, 3, 3], d: [2, 1, 0, 0, 3, 4] }, { f: [3, 2, 0, 0, 0, 3], d: [2, 1, 0, 0, 0, 3] }],
    "G2":    [{ f: [3, 0, 0, 2, 3, 3], d: [2, 0, 0, 1, 3, 4] }, { f: [3, 2, 0, 2, 3, 3], d: [2, 1, 0, 1, 3, 4] }],
    "G5":    [{ f: [3, 5, 5, -1, -1, -1], d: [1, 3, 4, 0, 0, 0] }, { f: [3, -1, 0, 0, 3, 3], d: [2, 0, 0, 0, 3, 4] }],
    "G7":    [{ f: [3, 2, 0, 0, 0, 1], d: [3, 2, 0, 0, 0, 1] }],
    "Gmaj7": [{ f: [3, 2, 0, 0, 0, 2], d: [2, 1, 0, 0, 0, 3] }],
    "Gsus4": [{ f: [3, 3, 0, 0, 1, 3], d: [2, 3, 0, 0, 1, 4] }],
    "G/B":   [{ f: [-1, 2, 0, 0, 3, 3], d: [0, 1, 0, 0, 3, 4] }, { f: [-1, 2, 0, 0, 0, 3], d: [0, 1, 0, 0, 0, 3] }],
    "A":     [{ f: [-1, 0, 2, 2, 2, 0], d: [0, 0, 1, 2, 3, 0] }],
    "A2":    [{ f: [-1, 0, 2, 2, 0, 0], d: [0, 0, 2, 3, 0, 0] }],
    "A5":    [{ f: [-1, 0, 2, 2, -1, -1], d: [0, 0, 1, 2, 0, 0] }],
    "Am":    [{ f: [-1, 0, 2, 2, 1, 0], d: [0, 0, 2, 3, 1, 0] }],
    "A7":    [{ f: [-1, 0, 2, 0, 2, 0], d: [0, 0, 2, 0, 3, 0] }],
    "Am7":   [{ f: [-1, 0, 2, 0, 1, 0], d: [0, 0, 2, 0, 1, 0] }],
    "Amaj7": [{ f: [-1, 0, 2, 1, 2, 0], d: [0, 0, 2, 1, 3, 0] }],
    "Asus2": [{ f: [-1, 0, 2, 2, 0, 0], d: [0, 0, 2, 3, 0, 0] }],
    "Asus4": [{ f: [-1, 0, 2, 2, 3, 0], d: [0, 0, 1, 2, 3, 0] }],
    "Aadd9": [{ f: [-1, 0, 2, 4, 2, 0], d: [0, 0, 1, 4, 2, 0] }, { f: [-1, 0, 2, 2, 0, 0], d: [0, 0, 1, 2, 0, 0] }],
    "A/C#":  [{ f: [-1, 4, 2, 2, 2, 0], d: [0, 4, 1, 1, 1, 0] }],
    "Am/G":  [{ f: [3, 0, 2, 2, 1, 0], d: [3, 0, 2, 4, 1, 0] }],
    "A9":    [{ f: [-1, 0, 2, 0, 2, 3], d: [0, 0, 1, 0, 2, 3] }, { f: [-1, 0, 2, 4, 2, 3], d: [0, 0, 1, 4, 2, 3] }],
    "E9":    [{ f: [0, 2, 0, 1, 0, 2], d: [0, 2, 0, 1, 0, 3] }],
    "Bm7":   [{ f: [-1, 2, 4, 2, 3, 2], d: [0, 1, 3, 1, 2, 1] }, { f: [-1, 2, 0, 2, 3, 2], d: [0, 1, 0, 2, 4, 3] }],
    "B/D#":  [{ f: [-1, -1, 1, 4, 4, 2], d: [0, 0, 1, 3, 4, 2] }],
    "B7":    [{ f: [-1, 2, 1, 2, 0, 2], d: [0, 2, 1, 3, 0, 4] }],
    "C#m7":  [{ f: [-1, 4, 6, 4, 5, 4], d: [0, 1, 3, 1, 2, 1] }, { f: [-1, 4, 6, 6, 0, 0], d: [0, 1, 3, 4, 0, 0] }],
  };

  // Movable CAGED / Barre templates anchored at E-shape (root on string 6, pc=4) and A-shape (root on string 5, pc=9)
  const MOVABLE_E = {
    "":      { f: [0, 2, 2, 1, 0, 0], d: [1, 3, 4, 2, 1, 1] },
    "m":     { f: [0, 2, 2, 0, 0, 0], d: [1, 3, 4, 1, 1, 1] },
    "7":     { f: [0, 2, 0, 1, 0, 0], d: [1, 3, 1, 2, 1, 1] },
    "m7":    { f: [0, 2, 0, 0, 0, 0], d: [1, 3, 1, 1, 1, 1] },
    "maj7":  { f: [0, -1, 1, 1, 0, -1], d: [1, 0, 3, 4, 2, 0] },
    "sus4":  { f: [0, 2, 2, 2, 0, 0], d: [1, 2, 3, 4, 1, 1] },
    "sus2":  { f: [0, 2, 4, 4, -1, -1], d: [1, 2, 3, 4, 0, 0] },
    "add9":  { f: [0, 2, 4, 1, -1, -1], d: [1, 3, 4, 2, 0, 0] },
    "6":     { f: [0, 2, 2, 1, 2, 0], d: [1, 2, 3, 1, 4, 1] },
    "m6":    { f: [0, 2, 2, 0, 2, 0], d: [1, 2, 3, 1, 4, 1] },
    "9":     { f: [0, 2, 0, 1, 0, 2], d: [1, 2, 1, 3, 1, 4] },
    "dim":   { f: [0, 1, 2, 0, -1, -1], d: [1, 2, 4, 1, 0, 0] },
    "dim7":  { f: [1, -1, 0, 1, 0, -1], d: [2, 0, 1, 3, 1, 0], relRoot: 1 },
    "aug":   { f: [0, 3, 2, 1, 1, -1], d: [1, 4, 3, 2, 2, 0] },
    "5":     { f: [0, 2, 2, -1, -1, -1], d: [1, 3, 4, 0, 0, 0] },
    "m7b5":  { f: [1, -1, 1, 1, 0, -1], d: [2, 0, 3, 4, 1, 0], relRoot: 1 },
  };
  const MOVABLE_A = {
    "":      { f: [-1, 0, 2, 2, 2, 0], d: [0, 1, 3, 3, 3, 1] },
    "m":     { f: [-1, 0, 2, 2, 1, 0], d: [0, 1, 3, 4, 2, 1] },
    "7":     { f: [-1, 0, 2, 0, 2, 0], d: [0, 1, 3, 1, 4, 1] },
    "m7":    { f: [-1, 0, 2, 0, 1, 0], d: [0, 1, 3, 1, 2, 1] },
    "maj7":  { f: [-1, 0, 2, 1, 2, 0], d: [0, 1, 3, 2, 4, 1] },
    "sus4":  { f: [-1, 0, 2, 2, 3, 0], d: [0, 1, 2, 3, 4, 1] },
    "sus2":  { f: [-1, 0, 2, 2, 0, 0], d: [0, 1, 3, 4, 1, 1] },
    "add9":  { f: [-1, 0, 2, 4, 2, 0], d: [0, 1, 2, 4, 3, 1] },
    "6":     { f: [-1, 0, 2, 2, 2, 2], d: [0, 1, 3, 3, 3, 3] },
    "m6":    { f: [-1, 0, 2, 2, 1, 2], d: [0, 1, 3, 3, 2, 4] },
    "9":     { f: [-1, 1, 0, 1, 1, 1], d: [0, 2, 1, 3, 3, 3], relRoot: 1 },
    "dim":   { f: [-1, 0, 1, 2, 1, -1], d: [0, 1, 2, 4, 3, 0] },
    "dim7":  { f: [-1, 0, 1, 0, 1, -1], d: [0, 1, 3, 1, 4, 0] },
    "aug":   { f: [-1, 0, 3, 2, 2, 1], d: [0, 1, 4, 2, 3, 1] },
    "5":     { f: [-1, 0, 2, 2, -1, -1], d: [0, 1, 3, 4, 0, 0] },
    "m7b5":  { f: [-1, 0, 1, 0, 1, -1], d: [0, 1, 3, 2, 4, 0] },
  };
  // Movable D-shape (root on string 4, pc=2) — crisp upper-neck triads & worship voicings
  const MOVABLE_D = {
    "":      { f: [-1, -1, 0, 2, 3, 2], d: [0, 0, 1, 2, 4, 3] },
    "m":     { f: [-1, -1, 0, 2, 3, 1], d: [0, 0, 1, 3, 4, 2] },
    "7":     { f: [-1, -1, 0, 2, 1, 2], d: [0, 0, 1, 3, 2, 4] },
    "maj7":  { f: [-1, -1, 0, 2, 2, 2], d: [0, 0, 1, 3, 3, 3] },
    "m7":    { f: [-1, -1, 0, 2, 1, 1], d: [0, 0, 1, 3, 2, 2] },
    "sus4":  { f: [-1, -1, 0, 2, 3, 3], d: [0, 0, 1, 2, 3, 4] },
    "sus2":  { f: [-1, -1, 0, 2, 3, 0], d: [0, 0, 1, 3, 4, 1] },
  };

  function normalizeQualityKey(p) {
    let q = (p.qual || "") + (p.num || "") + (p.ext || "");
    q = q.replace(/[()]/g, "").replace(/min/g, "m").replace(/M(?=[0-9]|$)/g, "maj").replace(/º/g, "dim").replace(/ø/g, "m7b5");
    if (q === "m7-5" || q === "m7b5" || q === "m75-") q = "m7b5";
    if (q === "maj") q = "";
    if (q === "+") q = "aug";
    if (q === "-") q = "m";
    if (q === "2" || q === "add2") q = "sus2";
    if (q === "4" || q === "sus" || q === "add4") q = "sus4";
    if (MOVABLE_E[q] || MOVABLE_A[q]) return q;
    // Graceful fallbacks for extended jazz / worship alterations
    if (/^m7/.test(q)) return "m7";
    if (/^maj/.test(q)) return "maj7";
    if (/^m9|^m11|^m13/.test(q)) return "m7";
    if (/^11|^13/.test(q)) return "9";
    if (/^7/.test(q)) return "7";
    if (/^m/.test(q)) return "m";
    if (/sus2/.test(q)) return "sus2";
    if (/sus|add4/.test(q)) return "sus4";
    if (/add9|add2/.test(q)) return "add9";
    if (/dim/.test(q)) return "dim7";
    if (/aug/.test(q)) return "aug";
    return "";
  }

  function shiftTemplate(tpl, shift) {
    if (!tpl) return null;
    const adj = shift - (tpl.relRoot || 0);
    if (adj < 0) return null;
    const f = tpl.f.map((x) => (x < 0 ? -1 : x + adj));
    if (f.some((x) => x > 15)) return null;
    // Clear finger numbers on open strings (fret 0) so open strings never display a bogus finger
    const d = tpl.d.map((dig, i) => (f[i] <= 0 ? 0 : dig));
    return { f, d };
  }

  function getChordVoicings(symbol) {
    const p = parseChord(symbol);
    if (!p) return [];
    const out = [];
    const seenKey = new Set();
    const add = (v) => {
      if (!v) return;
      const k = v.f.join(",");
      if (!seenKey.has(k)) {
        seenKey.add(k);
        out.push(v);
      }
    };

    // 1. Exact open voicing match (sharp or flat canonical)
    const qKey = normalizeQualityKey(p);
    const canonSharp = SHARPS[p.rootPc] + qKey + (p.bassPc >= 0 ? "/" + SHARPS[p.bassPc] : "");
    const canonFlat  = FLATS[p.rootPc] + qKey + (p.bassPc >= 0 ? "/" + FLATS[p.bassPc] : "");
    (OPEN_VOICINGS[p.raw] || OPEN_VOICINGS[canonSharp] || OPEN_VOICINGS[canonFlat] || []).forEach(add);

    // If slash chord not in open list, also include base chord voicings
    if (p.bassPc >= 0) {
      const baseSharp = SHARPS[p.rootPc] + qKey;
      (OPEN_VOICINGS[baseSharp] || []).forEach(add);
    }

    // 2. Movable E-shape (root on string 6, E=4)
    const eShift = ((p.rootPc - 4) % 12 + 12) % 12;
    if (MOVABLE_E[qKey]) {
      const tpl = MOVABLE_E[qKey];
      const minNeed = tpl.relRoot || 1;
      add(shiftTemplate(tpl, eShift >= minNeed ? eShift : eShift + 12));
    }

    // 3. Movable A-shape (root on string 5, A=9)
    const aShift = ((p.rootPc - 9) % 12 + 12) % 12;
    if (MOVABLE_A[qKey]) {
      const tpl = MOVABLE_A[qKey];
      const minNeed = tpl.relRoot || 1;
      add(shiftTemplate(tpl, aShift >= minNeed ? aShift : aShift + 12));
    }

    // 4. Movable D-shape (root on string 4, D=2) — crisp upper voicing
    const dShift = ((p.rootPc - 2) % 12 + 12) % 12;
    if (MOVABLE_D[qKey] && dShift > 0) {
      add(shiftTemplate(MOVABLE_D[qKey], dShift));
    }

    // Sort: prefer open chords first, then lower fret positions
    out.sort((a, b) => {
      const minA = Math.min(...a.f.filter((x) => x > 0), 99);
      const minB = Math.min(...b.f.filter((x) => x > 0), 99);
      const openA = a.f.includes(0) ? 0 : 1;
      const openB = b.f.includes(0) ? 0 : 1;
      return (openA - openB) || (minA - minB);
    });

    return out.slice(0, 5);
  }

  const CHORD_FORMULAS = {
    "":      { name: "Mayor",              ints: [0, 4, 7],             labels: ["1", "3", "5"] },
    "m":     { name: "Menor",              ints: [0, 3, 7],             labels: ["1", "b3", "5"] },
    "7":     { name: "Séptima Dominante",  ints: [0, 4, 7, 10],         labels: ["1", "3", "5", "b7"] },
    "maj7":  { name: "Mayor 7",            ints: [0, 4, 7, 11],         labels: ["1", "3", "5", "7"] },
    "m7":    { name: "Menor 7",            ints: [0, 3, 7, 10],         labels: ["1", "b3", "5", "b7"] },
    "sus2":  { name: "Suspendido 2",       ints: [0, 2, 7],             labels: ["1", "2", "5"] },
    "sus4":  { name: "Suspendido 4",       ints: [0, 5, 7],             labels: ["1", "4", "5"] },
    "add9":  { name: "Add 9",              ints: [0, 4, 7, 2],          labels: ["1", "3", "5", "9"] },
    "add4":  { name: "Add 4",              ints: [0, 4, 5, 7],          labels: ["1", "3", "4", "5"] },
    "5":     { name: "Power Chord",        ints: [0, 7],                labels: ["1", "5"] },
    "6":     { name: "Sexta",              ints: [0, 4, 7, 9],          labels: ["1", "3", "5", "6"] },
    "m6":    { name: "Menor 6",            ints: [0, 3, 7, 9],          labels: ["1", "b3", "5", "6"] },
    "6/9":   { name: "6/9",                ints: [0, 4, 7, 9, 2],       labels: ["1", "3", "5", "6", "9"] },
    "9":     { name: "Novena",             ints: [0, 4, 7, 10, 2],      labels: ["1", "3", "5", "b7", "9"] },
    "maj9":  { name: "Mayor 9",            ints: [0, 4, 7, 11, 2],      labels: ["1", "3", "5", "7", "9"] },
    "m9":    { name: "Menor 9",            ints: [0, 3, 7, 10, 2],      labels: ["1", "b3", "5", "b7", "9"] },
    "11":    { name: "Oncena",             ints: [0, 7, 10, 2, 5],      labels: ["1", "5", "b7", "9", "11"] },
    "m11":   { name: "Menor 11",           ints: [0, 3, 7, 10, 5],      labels: ["1", "b3", "5", "b7", "11"] },
    "13":    { name: "Trecena",            ints: [0, 4, 10, 9],         labels: ["1", "3", "b7", "13"] },
    "7sus4": { name: "7 Suspendido 4",     ints: [0, 5, 7, 10],         labels: ["1", "4", "5", "b7"] },
    "dim":   { name: "Disminuido",         ints: [0, 3, 6],             labels: ["1", "b3", "b5"] },
    "dim7":  { name: "Disminuido 7",       ints: [0, 3, 6, 9],          labels: ["1", "b3", "b5", "bb7"] },
    "m7b5":  { name: "Semidisminuido",     ints: [0, 3, 6, 10],         labels: ["1", "b3", "b5", "b7"] },
    "aug":   { name: "Aumentado",          ints: [0, 4, 8],             labels: ["1", "3", "#5"] },
    "7#9":   { name: "7 #9 (Hendrix)",     ints: [0, 4, 10, 3],         labels: ["1", "3", "b7", "#9"] },
    "7b9":   { name: "7 b9",               ints: [0, 4, 10, 1],         labels: ["1", "3", "b7", "b9"] },
  };

  function inferFingers(frets) {
    const pos = frets.filter((x) => x > 0);
    if (!pos.length) return [0, 0, 0, 0, 0, 0];
    const minF = Math.min(...pos);
    const uniqueFrets = Array.from(new Set(pos)).sort((a, b) => a - b);
    const minCount = pos.filter((x) => x === minF).length;
    const hasOpen = frets.includes(0);
    const out = [0, 0, 0, 0, 0, 0];

    // Assign finger 1 to barre if >=2 strings at minF and no open string sits between them
    let barre = false;
    if (minCount >= 2 && (!hasOpen || minF === 1)) {
      const idxs = frets.map((f, i) => (f === minF ? i : -1)).filter((i) => i >= 0);
      const lo = idxs[0], hi = idxs[idxs.length - 1];
      let blocked = false;
      for (let k = lo + 1; k < hi; k++) {
        if (frets[k] === 0) { blocked = true; break; }
      }
      if (!blocked) {
        barre = true;
        idxs.forEach((i) => { out[i] = 1; });
      }
    }

    let nextF = barre ? 2 : 1;
    // Order remaining fretted strings by fret ascending, then low-to-high string
    const rem = [];
    frets.forEach((f, s) => {
      if (f > 0 && out[s] === 0) rem.push({ f, s });
    });
    rem.sort((a, b) => (a.f - b.f) || (a.s - b.s));

    for (const item of rem) {
      out[item.s] = Math.min(4, nextF);
      if (nextF < 4) nextF++;
    }
    return out;
  }

  function describeVoicingTag(frets, rootPc, bassPc) {
    const activeIdx = frets.map((f, s) => (f >= 0 ? s : -1)).filter((s) => s >= 0);
    const posFrets = frets.filter((f) => f > 0);
    const minF = posFrets.length ? Math.min(...posFrets) : 0;
    const hasOpen = frets.includes(0);
    const lowStr = activeIdx[0] ?? 0;
    const lowPc = (TUNING[lowStr] + frets[lowStr]) % 12;

    if (activeIdx.length === 3 && activeIdx[2] - activeIdx[0] === 2) {
      const hiStrNum = 6 - activeIdx[2];
      const loStrNum = 6 - activeIdx[0];
      const inv = lowPc === rootPc ? "Fund." : (bassPc >= 0 && lowPc === bassPc ? "Bajo/" + SHARPS[bassPc] : "Inv.");
      return `Tríada C.${hiStrNum}–${loStrNum} · ${inv} · Tr.${minF}`;
    }
    if (bassPc >= 0 && bassPc !== rootPc && lowPc === bassPc) {
      return `${hasOpen ? "Abierta" : `Tr.${minF}`} · Bajo ${SHARPS[bassPc]}`;
    }
    if (hasOpen) return `Abierta · Tr.${minF || 1}`;
    if (activeIdx.length === 4) return `Voicing 4c · Tr.${minF}`;
    return `Cejilla / Pos. Tr.${minF}`;
  }

  function resolveFormulaKey(p) {
    let rawQ = (p.qual || "") + (p.num || "") + (p.ext || "");
    rawQ = rawQ.replace(/[()]/g, "").replace(/min/g, "m").replace(/M(?=[0-9]|$)/g, "maj").replace(/º/g, "dim").replace(/ø/g, "m7b5");
    if (rawQ === "maj") rawQ = "";
    if (rawQ === "+") rawQ = "aug";
    if (rawQ === "-") rawQ = "m";
    if (rawQ === "2" || rawQ === "add2") rawQ = "sus2";
    if (rawQ === "4" || rawQ === "sus") rawQ = "sus4";
    if (CHORD_FORMULAS[rawQ]) return rawQ;
    return normalizeQualityKey(p);
  }

  /* Algorithmic Multi-Voicing Fretboard Solver (Triads, Slash Bass, Open, Barre, Jazz 4-string & All!) */
  function searchChordVoicings(symbol, opts = {}) {
    const p = parseChord(symbol);
    if (!p) return [];
    const mode = opts.mode || "all"; // "all" | "open" | "triads" | "barre" | "jazz"
    const maxResults = Number(opts.maxResults || 36);
    const fKey = resolveFormulaKey(p);
    const formula = CHORD_FORMULAS[fKey] || CHORD_FORMULAS[""];
    const reqBassPc = (opts.bassPc !== undefined && opts.bassPc !== null && opts.bassPc >= 0) ? opts.bassPc : p.bassPc;
    const effectiveBass = reqBassPc >= 0 ? reqBassPc : p.rootPc;

    const chordPcs = new Set(formula.ints.map((iv) => (p.rootPc + iv) % 12));
    if (reqBassPc >= 0) chordPcs.add(reqBassPc);

    // Essential tones to preserve chord identity (always root + 3rd/sus + 7th/color if extended)
    const essentialInts = formula.ints.length <= 4
      ? formula.ints
      : [formula.ints[0], formula.ints[1], formula.ints[formula.ints.length - 2], formula.ints[formula.ints.length - 1]];
    const essentialPcs = essentialInts.map((iv) => (p.rootPc + iv) % 12);

    const results = [];
    const seen = new Set();

    const pushVoicing = (frets, fingers, scoreBonus = 0, customTag = "") => {
      const key = frets.join(",");
      if (seen.has(key)) return;
      const active = frets.map((f, s) => (f >= 0 ? s : -1)).filter((s) => s >= 0);
      if (active.length < 2) return;
      const lowStr = active[0];
      const lowPc = (TUNING[lowStr] + frets[lowStr]) % 12;
      if (reqBassPc >= 0 && lowPc !== reqBassPc) return;

      seen.add(key);
      const posFrets = frets.filter((f) => f > 0);
      const minF = posFrets.length ? Math.min(...posFrets) : 0;
      const maxF = posFrets.length ? Math.max(...posFrets) : 0;
      const span = posFrets.length ? (maxF - minF) : 0;
      const hasOpen = frets.includes(0);
      const d = fingers || inferFingers(frets);
      const tag = customTag || describeVoicingTag(frets, p.rootPc, reqBassPc);

      // Ergonomic score (lower is better / earlier)
      let score = minF * 3 + span * 4 + (hasOpen ? -14 : 0) + (lowPc === effectiveBass ? -12 : 10) - scoreBonus;
      if (active.length >= 4 && mode !== "triads") score -= 6;
      results.push({ f: frets, d, tag, minF, maxF, hasOpen, stringsUsed: active.length, score });
    };

    // 1. Seed curated open & movable voicings when compatible with mode, bass, and extended tones
    if (mode !== "triads") {
      const baseCurated = getChordVoicings(symbol);
      baseCurated.forEach((v, idx) => {
        const hasOpen = v.f.includes(0);
        const activeCount = v.f.filter((x) => x >= 0).length;
        if (mode === "open" && !hasOpen) return;
        if (mode === "barre" && hasOpen) return;
        if (mode === "jazz" && activeCount > 4) return;
        // Verify curated fallback actually contains color tone on extended chords (e.g. 7#9, maj9, 13)
        if (formula.ints.length >= 4) {
          const vPcs = new Set(v.f.map((fr, s) => (fr >= 0 ? (TUNING[s] + fr) % 12 : -1)).filter((x) => x >= 0));
          const colorPc = (p.rootPc + formula.ints[formula.ints.length - 1]) % 12;
          if (!vPcs.has(colorPc)) return;
        }
        pushVoicing(v.f, v.d, 25 - idx * 3);
      });
    }

    // 2. TRIAD SOLVER: All adjacent 3-string sets ([3,4,5]=1-3, [2,3,4]=2-4, [1,2,3]=3-5, [0,1,2]=4-6) across frets 0..14
    const runTriadSolver = () => {
      const triadPcs = formula.ints.slice(0, 3).map((iv) => (p.rootPc + iv) % 12);
      const sets = [[3, 4, 5], [2, 3, 4], [1, 2, 3], [0, 1, 2]];
      for (const set of sets) {
        for (let win = 0; win <= 12; win++) {
          const maxF = win === 0 ? 4 : Math.min(15, win + 3);
          const minF = win;
          const optsPerStr = set.map((s) => {
            const arr = [];
            for (let f = minF; f <= maxF; f++) {
              const pc = (TUNING[s] + f) % 12;
              if (chordPcs.has(pc)) arr.push({ f, pc });
            }
            if (win > 0 && win <= 2) {
              const pc0 = TUNING[s] % 12;
              if (chordPcs.has(pc0) && !arr.some((x) => x.f === 0)) arr.push({ f: 0, pc: pc0 });
            }
            return arr;
          });
          for (const a of optsPerStr[0]) {
            if (reqBassPc >= 0 && a.pc !== reqBassPc) continue;
            for (const b of optsPerStr[1]) {
              for (const c of optsPerStr[2]) {
                const pcs = new Set([a.pc, b.pc, c.pc]);
                if (triadPcs.length >= 3 && pcs.size < 3) continue;
                if (!triadPcs.every((t) => pcs.has(t))) continue;
                const pos = [a.f, b.f, c.f].filter((x) => x > 0);
                if (pos.length && (Math.max(...pos) - Math.min(...pos)) > 4) continue;
                const frets = [-1, -1, -1, -1, -1, -1];
                frets[set[0]] = a.f;
                frets[set[1]] = b.f;
                frets[set[2]] = c.f;
                pushVoicing(frets, null, a.pc === effectiveBass ? 10 : 2);
              }
            }
          }
        }
      }
    };

    // 3. FULL / SLASH-BASS / BARRE / JAZZ 4-to-6 STRING WINDOW SOLVER
    const runFullSolver = () => {
      const minWin = mode === "barre" ? 1 : 0;
      const maxWin = mode === "open" ? 2 : 11;

      for (let win = minWin; win <= maxWin; win++) {
        const hi = Math.min(14, win + 3);
        // For each string, list valid frets inside [win..hi] (plus open 0 if allowed)
        const cand = [];
        for (let s = 0; s < 6; s++) {
          const list = [];
          if (mode !== "barre" && win <= 2) {
            if (chordPcs.has(TUNING[s] % 12)) list.push(0);
          }
          for (let f = Math.max(1, win); f <= hi; f++) {
            if (chordPcs.has((TUNING[s] + f) % 12)) list.push(f);
          }
          cand.push(list);
        }

        // Try bass on string 6 (0), string 5 (1), or string 4 (2)
        const bassStrings = mode === "jazz" ? [0, 1, 2] : [0, 1, 2];
        for (const bs of bassStrings) {
          const bassFrets = cand[bs].filter((f) => ((TUNING[bs] + f) % 12) === effectiveBass);
          for (const bf of bassFrets) {
            // Greedy + branching builder for upper strings
            const build = (sIdx, curFrets, usedPcs, mutedInside) => {
              if (results.length > 180) return;
              if (sIdx === 6) {
                const activeCount = curFrets.filter((x) => x >= 0).length;
                if (mode === "jazz" && (activeCount < 3 || activeCount > 4)) return;
                if (mode !== "jazz" && activeCount < (formula.ints.length <= 2 ? 2 : 4)) return;
                const hasOpen = curFrets.includes(0);
                if (mode === "open" && !hasOpen) return;
                if (mode === "barre" && hasOpen) return;
                // Check essential chord tones
                let covered = 0;
                for (const ep of essentialPcs) if (usedPcs.has(ep)) covered++;
                if (covered < Math.min(essentialPcs.length, activeCount)) return;
                // Check max 4 fingers (accounting for possible barre at minFret)
                const pos = curFrets.filter((x) => x > 0);
                if (pos.length) {
                  const minF = Math.min(...pos);
                  const maxF = Math.max(...pos);
                  if (maxF - minF > (minF <= 2 && hasOpen ? 3 : 4)) return;
                  const aboveMin = pos.filter((x) => x > minF).length;
                  const atMin = pos.filter((x) => x === minF).length;
                  if (aboveMin + (atMin > 0 ? 1 : 0) > 4) return;
                }
                pushVoicing(curFrets.slice(), null, (mutedInside === 0 ? 6 : 0) + (activeCount >= 5 ? 4 : 0));
                return;
              }

              const strOpts = cand[sIdx];
              // Try sounding notes on this string (limit branching to keep solver <5ms!)
              for (let k = 0; k < strOpts.length && k < 2; k++) {
                const f = strOpts[k];
                const pc = (TUNING[sIdx] + f) % 12;
                curFrets[sIdx] = f;
                const nextPcs = new Set(usedPcs);
                nextPcs.add(pc);
                build(sIdx + 1, curFrets, nextPcs, mutedInside);
              }
              // Allow muting strings (especially for 4-string jazz/shell voicings or top string)
              if (mode === "jazz" || sIdx === 5 || (sIdx === bs + 1 && mutedInside === 0)) {
                curFrets[sIdx] = -1;
                build(sIdx + 1, curFrets, usedPcs, mutedInside + (sIdx < 5 ? 1 : 0));
              }
            };

            const init = [-1, -1, -1, -1, -1, -1];
            init[bs] = bf;
            const initPcs = new Set([(TUNING[bs] + bf) % 12]);
            build(bs + 1, init, initPcs, 0);
          }
        }
      }
    };

    if (mode === "triads") {
      runTriadSolver();
    } else {
      runFullSolver();
      if (mode === "all") runTriadSolver();
    }

    results.sort((a, b) => a.score - b.score || a.minF - b.minF);
    return results.slice(0, maxResults);
  }

  function getChordTheory(symbol) {
    const p = parseChord(symbol);
    if (!p) return { name: symbol, formula: "", notes: [] };
    const q = resolveFormulaKey(p);
    const info = CHORD_FORMULAS[q] || CHORD_FORMULAS[""];
    const useFlats = symbol.includes("b");
    const notes = info.ints.map((iv) => pcToNote(p.rootPc + iv, useFlats));
    const bassNote = p.bassPc >= 0 ? pcToNote(p.bassPc, useFlats) : "";
    return {
      name: info.name + (bassNote ? ` / Bajo ${bassNote}` : ""),
      formula: info.labels.join(" · "),
      notes,
      bassNote,
    };
  }

  function renderChordSvg(symbol, voicingIdx = 0, opts = {}) {
    const voicings = Array.isArray(opts.voicings) ? opts.voicings : getChordVoicings(symbol);
    const v = opts.voicing || (voicingIdx && typeof voicingIdx === "object" && Array.isArray(voicingIdx.f) ? voicingIdx : (voicings[voicingIdx] || voicings[0]));
    const compact = !!opts.compact;
    const showNotesInDots = !!opts.showNotes;
    const leftHanded = !!opts.leftHanded;
    // Voicings are defined in standard chord-shape coordinates so notes always match the chord symbol
    const midiBase = TUNING;
    const w = Number(opts.width) || (compact ? 88 : 196);
    const h = Number(opts.height) || (compact ? 104 : 226);
    if (!v) {
      return `<svg viewBox="0 0 132 152" width="${w}" height="${h}"><text x="66" y="76" text-anchor="middle" dominant-baseline="central" fill="var(--grey)" font-size="11">${escHtml(symbol)}</text></svg>`;
    }

    const p = parseChord(symbol);
    const posFrets = v.f.filter((x) => x > 0);
    const minFret = posFrets.length ? Math.min(...posFrets) : 1;
    const maxFret = posFrets.length ? Math.max(...posFrets) : 1;
    const baseFret = maxFret <= 4 ? 1 : minFret;
    const numFrets = Math.max(4, Math.min(5, maxFret - baseFret + 1));

    const x0 = 28, y0 = 36, gridW = 80, gridH = 88;
    const sx = gridW / 5;
    const sy = gridH / numFrets;
    const stringX = (s) => x0 + (leftHanded ? (5 - s) : s) * sx;
    const rootColor = "var(--sb-root-color, #d71921)";
    const keyColor = "var(--sb-key-color, #fbbf24)";

    let svg = `<svg viewBox="0 0 132 152" width="${w}" height="${h}" class="sb-chord-svg" aria-label="${escHtml(symbol)}">`;
    svg += `<text x="66" y="15" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="14" font-weight="900" fill="var(--fg)">${escHtml(symbol)}</text>`;

    if (baseFret === 1) {
      svg += `<rect x="${x0 - 1}" y="${y0 - 3.2}" width="${gridW + 2}" height="4.4" rx="1.2" fill="var(--fg)"/>`;
    } else {
      svg += `<line x1="${x0}" y1="${y0}" x2="${x0 + gridW}" y2="${y0}" stroke="var(--grey)" stroke-width="1.5"/>`;
      svg += `<text x="${x0 - 6}" y="${(y0 + sy * 0.5).toFixed(1)}" text-anchor="end" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="9.5" font-weight="900" fill="${keyColor}">${baseFret}fr</text>`;
    }

    for (let r = 1; r <= numFrets; r++) {
      const y = y0 + r * sy;
      svg += `<line x1="${x0}" y1="${y.toFixed(1)}" x2="${x0 + gridW}" y2="${y.toFixed(1)}" stroke="var(--s3)" stroke-width="1.2"/>`;
    }
    for (let s = 0; s < 6; s++) {
      const x = stringX(s);
      const sw = (1.7 - s * 0.14).toFixed(2);
      svg += `<line x1="${x.toFixed(1)}" y1="${y0}" x2="${x.toFixed(1)}" y2="${y0 + gridH}" stroke="var(--grey)" stroke-width="${sw}" opacity="0.72"/>`;
    }

    // Detect clean barre (same finger 1 or 3 on >= 2 strings at same fret)
    let barreFret = -1;
    let barreFinger = 0;
    let barreMinS = 99;
    let barreMaxS = -1;
    if (v.d) {
      const byFret = {};
      v.f.forEach((fr, s) => {
        if (fr > 0 && v.d[s] > 0) {
          const key = `${fr}:${v.d[s]}`;
          byFret[key] = byFret[key] || [];
          byFret[key].push(s);
        }
      });
      for (const [key, strs] of Object.entries(byFret)) {
        if (strs.length >= 2) {
          const [frS, digS] = key.split(":").map(Number);
          // Only draw full barre bar if no open string lies strictly between min and max strings
          const lo = Math.min(...strs), hi = Math.max(...strs);
          let blocked = false;
          for (let k = lo + 1; k < hi; k++) {
            if (v.f[k] >= 0 && v.f[k] < frS) { blocked = true; break; }
          }
          if (!blocked && (digS === 1 || barreFret < 0)) {
            barreFret = frS;
            barreFinger = digS;
            barreMinS = lo;
            barreMaxS = hi;
            if (digS === 1) break;
          }
        }
      }
    }

    if (barreFret > 0) {
      const rel = barreFret - baseFret;
      if (rel >= 0 && rel < numFrets) {
        const cy = y0 + (rel + 0.5) * sy;
        const xA = stringX(barreMinS);
        const xB = stringX(barreMaxS);
        const bx1 = Math.min(xA, xB);
        const bx2 = Math.max(xA, xB);
        svg += `<rect x="${(bx1 - 7.2).toFixed(1)}" y="${(cy - 6.8).toFixed(1)}" width="${(bx2 - bx1 + 14.4).toFixed(1)}" height="13.6" rx="6.8" fill="var(--fg)" opacity="0.94"/>`;
      }
    }

    const useFlats = symbol.includes("b");
    for (let s = 0; s < 6; s++) {
      const x = stringX(s);
      const fr = v.f[s];
      const noteName = fr >= 0 ? pcToNote(midiBase[s] + fr, useFlats) : "";
      const isRoot = !!(p && fr >= 0 && ((midiBase[s] + fr) % 12) === p.rootPc);

      if (fr < 0) {
        svg += `<text x="${x.toFixed(1)}" y="${y0 - 9.5}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="10.5" font-weight="800" fill="var(--grey)">×</text>`;
      } else if (fr === 0) {
        svg += `<circle cx="${x.toFixed(1)}" cy="${y0 - 10}" r="3.6" fill="none" stroke="${isRoot ? rootColor : "var(--fg)"}" stroke-width="${isRoot ? "2" : "1.5"}"/>`;
      } else {
        const rel = fr - baseFret;
        if (rel >= 0 && rel < numFrets) {
          const cy = y0 + (rel + 0.5) * sy;
          const onBarre = barreFret === fr && v.d && v.d[s] === barreFinger && s >= barreMinS && s <= barreMaxS;
          // Draw crisp circle (skip duplicate background circle for non-root notes sitting cleanly inside the barre bar)
          if (!onBarre || isRoot) {
            const fill = isRoot ? rootColor : "var(--fg)";
            svg += `<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="7.0" fill="${fill}"${onBarre && isRoot ? ` stroke="var(--bg)" stroke-width="1"` : ""}/>`;
          }
          if (!compact) {
            const innerTxt = showNotesInDots ? noteName : (v.d && v.d[s] ? String(v.d[s]) : "");
            if (innerTxt) {
              const txtFill = isRoot ? "#ffffff" : "var(--ink)";
              const fs = innerTxt.length >= 2 ? 6.6 : 8.8;
              svg += `<text x="${x.toFixed(1)}" y="${cy.toFixed(1)}" dy="0.3" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="${fs}" font-weight="900" fill="${txtFill}">${innerTxt}</text>`;
            }
          }
        }
      }
      if (!compact && fr >= 0) {
        svg += `<text x="${x.toFixed(1)}" y="${y0 + gridH + 14}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="8.6" font-weight="${isRoot ? "900" : "700"}" fill="${isRoot ? rootColor : "var(--grey)"}">${noteName}</text>`;
      }
    }

    svg += `</svg>`;
    return svg;
  }

  /* ==================== WEBAUDIO STUDIO ACOUSTIC ENGINE (GUITAR, PIANO, BASS, SCALES & METRONOME) ==================== */
  let _audioCtx = null;
  let _studioBus = null;

  function getAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!_audioCtx || _audioCtx.state === "closed") {
      _audioCtx = new AC();
      _studioBus = null;
    }
    if (_audioCtx.state !== "running") {
      try { _audioCtx.resume().catch(() => {}); } catch (_) {}
    }
    return _audioCtx;
  }

  function ensureStudioBus() {
    const ctx = getAudioCtx();
    if (!ctx) return null;
    if (_studioBus && _studioBus.ctx === ctx) return _studioBus;

    const buildWave = (amps) => {
      const real = new Float32Array(amps.length + 1);
      const imag = new Float32Array(amps.length + 1);
      for (let i = 0; i < amps.length; i++) imag[i + 1] = amps[i];
      return ctx.createPeriodicWave(real, imag, { disableNormalization: false });
    };

    const waves = {
      guitarSteel: buildWave([1.0, 0.72, 0.48, 0.30, 0.19, 0.12, 0.075, 0.045, 0.025, 0.012]),
      pianoGrand:  buildWave([1.0, 0.58, 0.32, 0.22, 0.13, 0.08, 0.045, 0.022, 0.010]),
      nylonPluck:  buildWave([1.0, 0.52, 0.26, 0.12, 0.05, 0.02]),
      warmBass:    buildWave([1.0, 0.54, 0.24, 0.10, 0.04]),
    };

    // Short reusable noise burst buffer for acoustic pick/finger pluck & piano felt hammer thump
    const sr = ctx.sampleRate;
    const pluckBuf = ctx.createBuffer(1, Math.floor(sr * 0.045), sr);
    const pd = pluckBuf.getChannelData(0);
    for (let i = 0; i < pd.length; i++) {
      pd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / pd.length, 2.2);
    }

    // Warm 1.7s stereo wooden studio room impulse response
    const irLen = Math.floor(sr * 1.7);
    const irBuf = ctx.createBuffer(2, irLen, sr);
    const preDel = Math.floor(sr * 0.012);
    for (let ch = 0; ch < 2; ch++) {
      const out = irBuf.getChannelData(ch);
      let lp = 0;
      let seed = ch === 0 ? 48271 : 69621;
      const rnd = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return (seed / 4294967296) * 2 - 1;
      };
      for (let i = 0; i < irLen; i++) {
        if (i < preDel) { out[i] = 0; continue; }
        const t = (i - preDel) / (irLen - preDel);
        const env = Math.min(1, (i - preDel) / (sr * 0.025)) * Math.pow(1 - t, 3.1);
        const alpha = 0.34 * (1 - t * 0.65) + 0.06;
        lp += alpha * (rnd() - lp);
        out[i] = lp * env * 1.25;
      }
    }

    const dryBus = ctx.createGain();
    dryBus.gain.value = 0.86;

    const revSend = ctx.createGain();
    revSend.gain.value = 0.34;
    const revHp = ctx.createBiquadFilter();
    revHp.type = "highpass";
    revHp.frequency.value = 165;
    const conv = ctx.createConvolver();
    conv.buffer = irBuf;
    const revWet = ctx.createGain();
    revWet.gain.value = 0.58;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 16;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.008;
    comp.release.value = 0.22;

    const master = ctx.createGain();
    master.gain.value = 0.92;

    dryBus.connect(comp);
    revSend.connect(revHp);
    revHp.connect(conv);
    conv.connect(revWet);
    revWet.connect(comp);
    comp.connect(master);
    master.connect(ctx.destination);

    _studioBus = { ctx, dryBus, revSend, waves, pluckBuf };
    return _studioBus;
  }

  function playMetronomeClick(accent = false) {
    try {
      const bus = ensureStudioBus();
      if (!bus) return;
      const ctx = bus.ctx;
      const now = ctx.currentTime;

      // Warm studio woodblock / rimshot click (organic wooden body + subtle stick tap)
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = "sine";
      body.frequency.setValueAtTime(accent ? 1180 : 820, now);
      body.frequency.exponentialRampToValueAtTime(accent ? 760 : 540, now + 0.024);

      bodyGain.gain.setValueAtTime(0.0001, now);
      bodyGain.gain.linearRampToValueAtTime(accent ? 0.22 : 0.14, now + 0.002);
      bodyGain.gain.exponentialRampToValueAtTime(0.0006, now + 0.048);

      body.connect(bodyGain);
      bodyGain.connect(bus.dryBus);

      // Subtle crisp wood transient
      const tap = ctx.createBufferSource();
      tap.buffer = bus.pluckBuf;
      const tapBp = ctx.createBiquadFilter();
      tapBp.type = "bandpass";
      tapBp.frequency.value = accent ? 2600 : 1850;
      tapBp.Q.value = 3.5;
      const tapGain = ctx.createGain();
      tapGain.gain.setValueAtTime(accent ? 0.16 : 0.10, now);
      tapGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.018);

      tap.connect(tapBp);
      tapBp.connect(tapGain);
      tapGain.connect(bus.dryBus);

      body.start(now);
      body.stop(now + 0.055);
      tap.start(now);
      tap.stop(now + 0.025);
    } catch (_) {}
  }

  function strumChord(symbol, voicingIdx = 0, opts = {}) {
    const voicings = Array.isArray(opts.voicings) ? opts.voicings : getChordVoicings(symbol);
    const v = opts.voicing || (voicingIdx && typeof voicingIdx === "object" && Array.isArray(voicingIdx.f) ? voicingIdx : (voicings[voicingIdx] || voicings[0]));
    if (!v) return;
    try {
      const bus = ensureStudioBus();
      if (!bus) return;
      const stepDelay = opts.arpeggio ? 0.155 : 0.028;
      const midiBase = getTuning(opts.tuningId).midi;
      let delay = 0;
      const activeCount = v.f.filter((fr) => fr >= 0).length || 1;
      let idx = 0;
      v.f.forEach((fr, s) => {
        if (fr < 0) return;
        const midi = midiBase[s] + fr;
        const humanJitter = opts.arpeggio ? 0 : (Math.random() - 0.5) * 0.004;
        const pan = activeCount > 1 ? (-0.28 + (idx / (activeCount - 1)) * 0.56) : 0;
        const vel = opts.arpeggio ? 0.92 : (0.82 + (idx / Math.max(1, activeCount)) * 0.18);
        playNoteMidi(midi, "guitar", Math.max(0, delay + humanJitter), opts.arpeggio ? 1.85 : 2.15, { pan, vel });
        delay += stepDelay;
        idx++;
      });
    } catch (_) {}
  }

  /* ==================== SONG HARMONIC ANALYZER & GUITAR SCALE FRETBOARD ENGINE ==================== */
  const SCALE_DEFS = [
    { id: "pent_maj",   name: "Pentatónica Mayor",    short: "Pent. Mayor", ints: [0, 2, 4, 7, 9],           labels: ["1", "2", "3", "5", "6"],               tip: "Punteos melódicos y limpios: todas las notas suenan bien sobre la base." },
    { id: "major",      name: "Mayor (Jónica)",       short: "Mayor",       ints: [0, 2, 4, 5, 7, 9, 11],    labels: ["1", "2", "3", "4", "5", "6", "7"],     tip: "Escala completa para melodías cantables, intros y arreglos principales." },
    { id: "pent_min",   name: "Pentatónica Menor",    short: "Pent. Menor", ints: [0, 3, 5, 7, 10],          labels: ["1", "b3", "4", "5", "b7"],             tip: "Ideal para solos con overdrive, bendings y frases con energía." },
    { id: "minor",      name: "Menor Natural (Eólica)",short: "Menor",      ints: [0, 2, 3, 5, 7, 8, 10],    labels: ["1", "2", "b3", "4", "5", "b6", "b7"],  tip: "Solos expresivos y melodías emotivas en canciones menores." },
    { id: "blues",      name: "Escala Blues",         short: "Blues",       ints: [0, 3, 5, 6, 7, 10],       labels: ["1", "b3", "4", "b5", "5", "b7"],       tip: "Pentatónica menor + blue note (b5) para darle mordida y fraseo rock/blues." },
    { id: "dorian",     name: "Dórico",               short: "Dórico",      ints: [0, 2, 3, 5, 7, 9, 10],    labels: ["1", "2", "b3", "4", "5", "6", "b7"],   tip: "Menor moderno con 6ta brillante (cuando aparece un acorde IV mayor en tema menor)." },
    { id: "mixolydian", name: "Mixolidio",            short: "Mixolidio",   ints: [0, 2, 4, 5, 7, 9, 10],    labels: ["1", "2", "3", "4", "5", "6", "b7"],    tip: "Mayor rockero con b7 (cuando la canción usa el acorde bVII)." },
    { id: "lydian",     name: "Lidio",                short: "Lidio",       ints: [0, 2, 4, 6, 7, 9, 11],    labels: ["1", "2", "3", "#4", "5", "6", "7"],    tip: "Sonido abierto y ambiental (#4), ideal con delay y reverb shimmer." },
  ];

  function getScaleDef(id) {
    return SCALE_DEFS.find((s) => s.id === id) || SCALE_DEFS[0];
  }

  function extractSongChordSequence(rawBody, semitones = 0) {
    const seq = [];
    const lines = normalizeLatinIfNeeded(String(rawBody || "")).split(/\r?\n/);
    for (const line of lines) {
      const t = line.trim();
      if (!t || isTabLine(t) || isSectionLine(t)) continue;
      if (/\[[A-G][#b]?[^\]]*\]/.test(line)) {
        const ms = line.match(/\[([A-G][#b]?[^\]]*)\]/g) || [];
        ms.forEach((m) => {
          const tok = m.slice(1, -1).trim();
          if (isChordToken(tok)) seq.push(transposeChord(tok, semitones, false));
        });
      } else {
        const secPref = t.match(SEC_PREFIX_RE);
        const target = secPref ? secPref[2] : t;
        if (isChordOnlyLine(target) || (secPref && isChordToken(target.trim()))) {
          splitChordTokens(target).forEach((tok) => {
            const clean = tok.replace(/^[\(\[]+|[\],.;:!*]+$/g, "");
            if (isChordToken(clean)) seq.push(transposeChord(clean, semitones, false));
          });
        }
      }
    }
    return seq;
  }

  function chordTriadPcs(parsed) {
    const q = normalizeQualityKey(parsed);
    const info = CHORD_FORMULAS[q] || CHORD_FORMULAS[""];
    return info.ints.slice(0, 3).map((iv) => (parsed.rootPc + iv) % 12);
  }

  function isMinorParsed(p) {
    return p && (p.qual === "m" || p.qual === "min" || p.qual === "-" || p.qual === "dim" || p.qual === "º" || p.qual === "ø");
  }

  function romanForChord(parsed, keyRootPc, keyIsMinor) {
    const iv = ((parsed.rootPc - keyRootPc) % 12 + 12) % 12;
    const min = isMinorParsed(parsed);
    const majMap = { 0: "I", 1: "bII", 2: "II", 3: "bIII", 4: "III", 5: "IV", 6: "#IV", 7: "V", 8: "bVI", 9: "VI", 10: "bVII", 11: "VII" };
    const minMap = { 0: "i", 1: "bII", 2: "ii", 3: "III", 4: "#III", 5: "iv", 6: "#iv", 7: "v", 8: "VI", 9: "#VI", 10: "VII", 11: "vii" };
    let base = (keyIsMinor ? minMap : majMap)[iv] || "?";
    if (min) base = base.toLowerCase();
    else base = base.replace(/^([#b]?)(.+)$/, (_, acc, num) => acc + num.toUpperCase());
    if (parsed.qual === "dim" || parsed.qual === "º") base += "°";
    return base;
  }

  function analyzeSongScales(rawBody, opts = {}) {
    const semitones = Number(opts.semitones || 0);
    const capo = Number(opts.capo || 0);
    const seq = extractSongChordSequence(rawBody, semitones);
    const parsedSeq = seq.map(parseChord).filter(Boolean);

    // Fallback to declared baseKey if song has no chords yet
    const declared = opts.baseKey ? parseChord(transposeChord(opts.baseKey, semitones, false)) : null;

    if (!parsedSeq.length) {
      const rPc = declared ? declared.rootPc : 0;
      const rMin = declared ? isMinorParsed(declared) : false;
      const useFlats = shouldUseFlats(opts.baseKey || "C", semitones, opts.accidentalPref || "auto");
      const rootName = pcToNote(rPc, useFlats);
      const relPc = rMin ? (rPc + 3) % 12 : (rPc + 9) % 12;
      return {
        detectedKey: rootName + (rMin ? "m" : ""),
        rootPc: rPc,
        isMinor: rMin,
        relativeKey: pcToNote(relPc, useFlats) + (rMin ? "" : "m"),
        relativeRootPc: relPc,
        useFlats,
        confidence: declared ? 80 : 0,
        chordsBreakdown: [],
        recommendations: [
          { rootPc: rPc, rootName, scaleId: rMin ? "pent_min" : "pent_maj", matchPct: 100, badge: "Recomendada" },
          { rootPc: rPc, rootName, scaleId: rMin ? "minor" : "major", matchPct: 100, badge: "Completa" },
        ],
        capo,
        playRootPc: ((rPc - capo) % 12 + 12) % 12,
      };
    }

    // Score all 12 Major and 12 Natural Minor keys
    const majorInts = new Set([0, 2, 4, 5, 7, 9, 11]);
    const minorInts = new Set([0, 2, 3, 5, 7, 8, 10]);
    const majorDiatonic = { 0: "M", 2: "m", 4: "m", 5: "M", 7: "M", 9: "m" };
    const minorDiatonic = { 0: "m", 3: "M", 5: "m", 7: "m", 8: "M", 10: "M" };

    const firstP = parsedSeq[0];
    const lastP = parsedSeq[parsedSeq.length - 1];
    let best = { score: -1e9, rootPc: 0, isMinor: false, fitPct: 0 };

    for (let root = 0; root < 12; root++) {
      for (const isMin of [false, true]) {
        const scaleSet = isMin ? minorInts : majorInts;
        const diat = isMin ? minorDiatonic : majorDiatonic;
        let score = 0;
        let inScaleHits = 0;
        let totalNotes = 0;

        for (const ch of parsedSeq) {
          const iv = ((ch.rootPc - root) % 12 + 12) % 12;
          const chMin = isMinorParsed(ch);
          const triad = chordTriadPcs(ch);
          let allIn = true;
          for (const n of triad) {
            totalNotes++;
            if (scaleSet.has(((n - root) % 12 + 12) % 12)) inScaleHits++;
            else allIn = false;
          }
          if (diat[iv]) {
            const expectedMin = diat[iv] === "m";
            if (expectedMin === chMin) score += (iv === 0 ? 4.2 : (iv === 5 || iv === 7 ? 2.6 : 2.0));
            else if (isMin && iv === 7 && !chMin) score += 2.4; // V major (harmonic minor dominant!)
            else score += 0.4;
          } else if (allIn) {
            score += 0.8;
          } else {
            score -= 1.4;
          }
        }

        // Strong tonal gravity on first & last chord + declared key
        if (firstP.rootPc === root && isMinorParsed(firstP) === isMin) score += parsedSeq.length * 0.42;
        if (lastP.rootPc === root && isMinorParsed(lastP) === isMin) score += parsedSeq.length * 0.55;
        if (declared && declared.rootPc === root && isMinorParsed(declared) === isMin) score += parsedSeq.length * 0.35;

        const fitPct = totalNotes ? Math.round((inScaleHits / totalNotes) * 100) : 0;
        if (score > best.score) {
          best = { score, rootPc: root, isMinor: isMin, fitPct };
        }
      }
    }

    const candKeySharp = SHARPS[best.rootPc] + (best.isMinor ? "m" : "");
    const candKeyFlat = FLATS[best.rootPc] + (best.isMinor ? "m" : "");
    const useFlats = opts.accidentalPref === "flat"
      ? true
      : (opts.accidentalPref === "sharp" ? false : FLAT_KEYS.has(candKeyFlat));
    const rootName = pcToNote(best.rootPc, useFlats);
    const relPc = best.isMinor ? (best.rootPc + 3) % 12 : (best.rootPc + 9) % 12;
    const relName = pcToNote(relPc, useFlats);

    // Build harmonic progression breakdown (unique chords sorted by frequency, with Roman numerals)
    const chordMap = new Map();
    parsedSeq.forEach((p) => {
      const lbl = pcToNote(p.rootPc, useFlats) + (isMinorParsed(p) ? "m" : (p.num === "7" ? "7" : ""));
      if (!chordMap.has(lbl)) {
        chordMap.set(lbl, { chord: lbl, roman: romanForChord(p, best.rootPc, best.isMinor), count: 0, parsed: p });
      }
      chordMap.get(lbl).count++;
    });
    const chordsBreakdown = Array.from(chordMap.values()).sort((a, b) => b.count - a.count).slice(0, 8);

    // Measure exact note-fit % of any candidate scale against the song's chords
    const songNotePcs = [];
    parsedSeq.forEach((p) => chordTriadPcs(p).forEach((n) => songNotePcs.push(n)));
    const scaleMatchPct = (rPc, scaleId) => {
      const def = getScaleDef(scaleId);
      const set = new Set(def.ints.map((iv) => (rPc + iv) % 12));
      if (!songNotePcs.length) return 100;
      const hits = songNotePcs.filter((n) => set.has(n)).length;
      return Math.min(100, Math.round((hits / songNotePcs.length) * 100));
    };

    // Detect modal colors (bVII major -> Mixolydian, IV major in minor -> Dorian, II major -> Lydian)
    const hasFlatVII = parsedSeq.some((p) => !isMinorParsed(p) && ((p.rootPc - best.rootPc + 12) % 12) === 10);
    const hasMajorIVinMinor = best.isMinor && parsedSeq.some((p) => !isMinorParsed(p) && ((p.rootPc - best.rootPc + 12) % 12) === 5);
    const hasMajorII = !best.isMinor && parsedSeq.some((p) => !isMinorParsed(p) && ((p.rootPc - best.rootPc + 12) % 12) === 2);

    const recs = [];
    const pushRec = (rPc, scaleId, badge, customTip = "") => {
      if (recs.some((x) => x.rootPc === rPc && x.scaleId === scaleId)) return;
      const def = getScaleDef(scaleId);
      recs.push({
        rootPc: rPc,
        rootName: pcToNote(rPc, useFlats),
        scaleId,
        name: `${pcToNote(rPc, useFlats)} ${def.name}`,
        shortName: `${pcToNote(rPc, useFlats)} ${def.short}`,
        matchPct: scaleMatchPct(rPc, scaleId),
        badge,
        tip: customTip || def.tip,
      });
    };

    if (!best.isMinor) {
      pushRec(best.rootPc, "pent_maj", "Top Punteos", `La más segura y melódica sobre ${rootName}. Comparte exactas las mismas notas que ${relName} Pentatónica Menor.`);
      pushRec(best.rootPc, "major", "Melodía Base", `Escala principal del tema (${rootName} Mayor) para intros, riffs y arreglos cantables.`);
      pushRec(relPc, "pent_min", "Relativa Menor", `Usá tus dibujos clásicos de ${relName}m Pentatónica — caen perfecto sobre ${rootName} Mayor.`);
      pushRec(relPc, "blues", "Solos Rock", `Agregá bendings y la blue note desde la relativa ${relName} Blues.`);
      if (hasFlatVII) pushRec(best.rootPc, "mixolydian", "Color Modal", `Detectado acorde bVII (${pcToNote((best.rootPc + 10) % 12, useFlats)}): ${rootName} Mixolidio le da un vuelo rockero tremendo.`);
      if (hasMajorII) pushRec(best.rootPc, "lydian", "Ambiente", `Detectado acorde II mayor: ${rootName} Lidio suma un brillo moderno ideal con reverb/delay.`);
    } else {
      pushRec(best.rootPc, "pent_min", "Top Solos", `La reina para puntear y hacer bendings en ${rootName}m sin errarle a una nota.`);
      pushRec(best.rootPc, "minor", "Melodía Base", `Escala completa de ${rootName} Menor Natural para melodías y puentes emotivos.`);
      pushRec(best.rootPc, "blues", "Rock / Blues", `Sumá la blue note (b5) sobre ${rootName}m para fraseos con más garra.`);
      pushRec(relPc, "pent_maj", "Relativa Mayor", `Mismas notas que ${rootName}m Pentatónica, pensadas desde ${relName} Mayor para frases más luminosas.`);
      if (hasMajorIVinMinor) pushRec(best.rootPc, "dorian", "Color Modal", `Detectado acorde IV mayor: ${rootName} Dórico encaja perfecto con esa 6ta mayor brillante.`);
    }

    return {
      detectedKey: rootName + (best.isMinor ? "m" : ""),
      rootPc: best.rootPc,
      isMinor: best.isMinor,
      relativeKey: relName + (best.isMinor ? "" : "m"),
      relativeRootPc: relPc,
      useFlats,
      confidence: best.fitPct,
      chordsBreakdown: chordsBreakdown.map(({ chord, roman, count }) => ({ chord, roman, count })),
      recommendations: recs,
      capo,
      playRootPc: ((best.rootPc - capo) % 12 + 12) % 12,
    };
  }

  function getScaleBoxRange(rootPc, scaleId, boxIdx) {
    if (!boxIdx || boxIdx <= 0) return { startFret: 0, endFret: 12, label: "Trastes 0–12" };
    // Anchor Box 1 on lowest root on 6th string (E=4)
    let r6 = ((rootPc - 4) % 12 + 12) % 12;
    const isMajLike = scaleId === "major" || scaleId === "pent_maj" || scaleId === "mixolydian" || scaleId === "lydian";
    // 5 classic overlapping fretboard positions (minor/major CAGED-aligned)
    const offsets = isMajLike ? [-3, 0, 2, 5, 7] : [0, 3, 5, 7, 10];
    let sF = r6 + offsets[(boxIdx - 1) % 5];
    if (sF < 0) sF += 12;
    if (sF > 11) sF -= 12;
    const startFret = Math.max(0, sF);
    const endFret = Math.min(15, startFret + 4);
    return { startFret, endFret, label: `Caja ${boxIdx} · Trastes ${startFret}–${endFret}` };
  }

  function renderScaleFretboardSvg(rootPc, scaleId, opts = {}) {
    if (typeof rootPc === "string") {
      const pc = noteToPc(rootPc);
      rootPc = pc >= 0 ? pc : 0;
    }
    const def = getScaleDef(scaleId);
    const useFlats = !!opts.useFlats;
    const showIntervals = !!opts.showIntervals;
    const boxIdx = Number(opts.boxIdx || 0); // 0 = full 0..12, 1..5 = Box 1..5
    const range = getScaleBoxRange(rootPc, scaleId, boxIdx);
    const startFret = range.startFret;
    const endFret = range.endFret;
    const numCols = endFret - startFret + (startFret === 0 ? 0 : 1);
    const showOpen = startFret === 0;
    const fretsCount = endFret - (showOpen ? 1 : startFret) + 1;

    const mapIv = new Map();
    def.ints.forEach((iv, i) => mapIv.set(iv, def.labels[i]));
    const chordTones = new Set([3, 4, 7]); // b3, 3, 5 (safe resting tones)
    const blueTone = 6; // b5 in blues scale

    const leftPad = showOpen ? 38 : 26;
    const rightPad = 14;
    const fretW = boxIdx === 0 ? 46 : 58;
    const gridW = fretsCount * fretW;
    const W = leftPad + gridW + rightPad;
    const topPad = 18;
    const stringGap = 24;
    const gridH = stringGap * 5;
    const H = topPad + gridH + 26;

    // Strings top-to-bottom like guitar tab: high e(5) down to low E(0)
    const strNames = ["e", "B", "G", "D", "A", "E"];
    const inlays = new Set([3, 5, 7, 9, 12, 15]);
    const firstFretNum = showOpen ? 1 : startFret;

    let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="sb-scale-svg" style="display:block;min-width:${W}px;height:auto;">`;

    // Fretboard wood/slate bed
    svg += `<rect x="${leftPad}" y="${topPad - 4}" width="${gridW}" height="${gridH + 8}" rx="6" fill="var(--bg)" stroke="var(--s3)" stroke-width="1"/>`;

    // Nut or left fret bar
    if (showOpen) {
      svg += `<rect x="${leftPad - 2}" y="${topPad - 4}" width="4.5" height="${gridH + 8}" rx="1.2" fill="var(--fg)"/>`;
    }

    // Vertical fret wires + inlay dots + fret numbers
    for (let i = 0; i <= fretsCount; i++) {
      const x = leftPad + i * fretW;
      if (i > 0) {
        svg += `<line x1="${x}" y1="${topPad - 3}" x2="${x}" y2="${topPad + gridH + 3}" stroke="var(--s3)" stroke-width="1.3"/>`;
      }
      if (i < fretsCount) {
        const fNum = firstFretNum + i;
        const cx = x + fretW / 2;
        if (inlays.has(fNum)) {
          if (fNum === 12) {
            svg += `<circle cx="${cx}" cy="${topPad + stringGap * 1.5}" r="3.4" fill="var(--s3)" opacity="0.8"/>`;
            svg += `<circle cx="${cx}" cy="${topPad + stringGap * 3.5}" r="3.4" fill="var(--s3)" opacity="0.8"/>`;
          } else {
            svg += `<circle cx="${cx}" cy="${topPad + stringGap * 2.5}" r="3.6" fill="var(--s3)" opacity="0.75"/>`;
          }
        }
        svg += `<text x="${cx}" y="${topPad + gridH + 17}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="10" font-weight="800" fill="var(--grey)">${fNum}</text>`;
      }
    }

    // Horizontal strings + labels
    for (let row = 0; row < 6; row++) {
      const y = topPad + row * stringGap;
      const sw = (1.05 + row * 0.22).toFixed(2);
      svg += `<line x1="${leftPad}" y1="${y}" x2="${leftPad + gridW}" y2="${y}" stroke="var(--grey)" stroke-width="${sw}" opacity="0.65"/>`;
      svg += `<text x="${showOpen ? 10 : 12}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="10" font-weight="800" fill="var(--grey)">${strNames[row]}</text>`;
    }

    // Scale notes (clickable exact MIDI pitch!)
    const gOpenMidi = [40, 45, 50, 55, 59, 64];
    for (let row = 0; row < 6; row++) {
      const strIdx = 5 - row; // 5=high e, 0=low E
      const y = topPad + row * stringGap;
      for (let f = startFret; f <= endFret; f++) {
        const pc = (TUNING[strIdx] + f) % 12;
        const iv = ((pc - rootPc) % 12 + 12) % 12;
        if (!mapIv.has(iv)) continue;

        const isRoot = iv === 0;
        const isBlue = scaleId === "blues" && iv === blueTone;
        const isKeyTone = !isRoot && !isBlue && chordTones.has(iv);
        const midi = gOpenMidi[strIdx] + f;

        const cx = f === 0 ? (leftPad - 13) : (leftPad + (f - firstFretNum + 0.5) * fretW);
        const fill = isRoot ? "var(--sb-root-color, #d71921)" : (isBlue ? "var(--sb-dom-color, #38bdf8)" : (isKeyTone ? "var(--sb-key-color, #fbbf24)" : "var(--fg)"));
        const txtFill = isRoot ? "#ffffff" : (isBlue || isKeyTone ? "#0b0d12" : "var(--ink)");
        const r = isRoot ? 9.6 : 8.6;
        const label = showIntervals ? mapIv.get(iv) : pcToNote(pc, useFlats);
        const fs = label.length >= 2 ? 7.6 : 9.4;

        svg += `<g class="ls-pkey" data-midi="${midi}" style="cursor:pointer;">`;
        svg += `<circle cx="${cx.toFixed(1)}" cy="${y}" r="${r}" fill="${fill}"${f === 0 ? ` stroke="var(--bg)" stroke-width="1.2"` : ""}/>`;
        svg += `<text x="${cx.toFixed(1)}" y="${y}" dy="0.3" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="${fs}" font-weight="900" fill="${txtFill}">${label}</text>`;
        svg += `</g>`;
      }
    }

    svg += `</svg>`;
    return svg;
  }

  function playScaleAudio(rootPc, scaleId) {
    if (typeof rootPc === "string") {
      const pc = noteToPc(rootPc);
      rootPc = pc >= 0 ? pc : 0;
    }
    const def = getScaleDef(scaleId);
    try {
      const bus = ensureStudioBus();
      if (!bus) return;
      const baseMidi = 48 + rootPc; // C3..B3 comfortable guitar range
      const steps = [...def.ints, 12];
      steps.forEach((iv, i) => {
        const midi = baseMidi + iv;
        const isRoot = i === 0 || i === steps.length - 1;
        playNoteMidi(midi, "guitar", i * 0.21, isRoot ? 0.95 : 0.62, {
          vel: isRoot ? 1.0 : 0.82,
          pan: -0.2 + (i / Math.max(1, steps.length - 1)) * 0.4,
        });
      });
    } catch (_) {}
  }

  /* ==================== CIRCLE OF FIFTHS, DIATONIC DEGREES & PROGRESSIONS ==================== */
  const CIRCLE_OF_FIFTHS = [
    { idx: 0,  maj: "C",  min: "Am",  majPc: 0,  minPc: 9,  sig: "0",  acc: "Sin alteraciones",    useFlats: false },
    { idx: 1,  maj: "G",  min: "Em",  majPc: 7,  minPc: 4,  sig: "1♯", acc: "F#",                  useFlats: false },
    { idx: 2,  maj: "D",  min: "Bm",  majPc: 2,  minPc: 11, sig: "2♯", acc: "F#, C#",              useFlats: false },
    { idx: 3,  maj: "A",  min: "F#m", majPc: 9,  minPc: 6,  sig: "3♯", acc: "F#, C#, G#",          useFlats: false },
    { idx: 4,  maj: "E",  min: "C#m", majPc: 4,  minPc: 1,  sig: "4♯", acc: "F#, C#, G#, D#",      useFlats: false },
    { idx: 5,  maj: "B",  min: "G#m", majPc: 11, minPc: 8,  sig: "5♯", acc: "F#, C#, G#, D#, A#",  useFlats: false },
    { idx: 6,  maj: "F#", min: "Ebm", majPc: 6,  minPc: 3,  sig: "6♯/♭",acc: "6 alteraciones",     useFlats: false },
    { idx: 7,  maj: "Db", min: "Bbm", majPc: 1,  minPc: 10, sig: "5♭", acc: "Bb, Eb, Ab, Db, Gb",  useFlats: true  },
    { idx: 8,  maj: "Ab", min: "Fm",  majPc: 8,  minPc: 5,  sig: "4♭", acc: "Bb, Eb, Ab, Db",      useFlats: true  },
    { idx: 9,  maj: "Eb", min: "Cm",  majPc: 3,  minPc: 0,  sig: "3♭", acc: "Bb, Eb, Ab",          useFlats: true  },
    { idx: 10, maj: "Bb", min: "Gm",  majPc: 10, minPc: 7,  sig: "2♭", acc: "Bb, Eb",              useFlats: true  },
    { idx: 11, maj: "F",  min: "Dm",  majPc: 5,  minPc: 2,  sig: "1♭", acc: "Bb",                  useFlats: true  },
  ];

  function findCofIndexByRoot(rootPc, isMinor = false) {
    if (typeof rootPc === "string") {
      const m = rootPc.trim().match(/^([A-Ga-g][#b]?)(m)?/);
      if (m) {
        if (m[2]) isMinor = true;
        const parsed = noteToPc(m[1]);
        rootPc = parsed >= 0 ? parsed : 0;
      } else {
        rootPc = 0;
      }
    }
    const n = Number(rootPc);
    const pc = Number.isFinite(n) ? (((n % 12) + 12) % 12) : 0;
    const hit = CIRCLE_OF_FIFTHS.find((c) => (isMinor ? c.minPc : c.majPc) === pc);
    return hit ? hit.idx : 0;
  }

  function getKeyDegrees(cofIdx, isMinor = false) {
    let idx = Number(cofIdx);
    if (typeof cofIdx === "string" || !Number.isFinite(idx)) {
      if (typeof cofIdx === "string" && /^[A-Ga-g][#b]?m\b/.test(cofIdx.trim())) isMinor = true;
      idx = findCofIndexByRoot(cofIdx, isMinor);
    }
    const item = CIRCLE_OF_FIFTHS[((idx % 12) + 12) % 12] || CIRCLE_OF_FIFTHS[0];
    const rootPc = isMinor ? item.minPc : item.majPc;
    const useFlats = item.useFlats;
    const n = (iv) => pcToNote(rootPc + iv, useFlats);

    const degrees = isMinor
      ? [
          { deg: 1, roman: "i",    chord: n(0) + "m",    seventh: n(0) + "m7",    role: "Tónica",       group: "tonic" },
          { deg: 2, roman: "ii°",  chord: n(2) + "dim",  seventh: n(2) + "m7b5",  role: "Subdom.",      group: "sub"   },
          { deg: 3, roman: "III",  chord: n(3),          seventh: n(3) + "maj7",  role: "Relativa Maj", group: "tonic" },
          { deg: 4, roman: "iv",   chord: n(5) + "m",    seventh: n(5) + "m7",    role: "Subdominante", group: "sub"   },
          { deg: 5, roman: "v",    chord: n(7) + "m",    seventh: n(7) + "7",     role: "Dominante",    group: "dom"   },
          { deg: 6, roman: "VI",   chord: n(8),          seventh: n(8) + "maj7",  role: "Subdom.",      group: "sub"   },
          { deg: 7, roman: "VII",  chord: n(10),         seventh: n(10) + "7",    role: "Dominante",    group: "dom"   },
        ]
      : [
          { deg: 1, roman: "I",    chord: n(0),          seventh: n(0) + "maj7",  role: "Tónica",       group: "tonic" },
          { deg: 2, roman: "ii",   chord: n(2) + "m",    seventh: n(2) + "m7",    role: "Subdominante", group: "sub"   },
          { deg: 3, roman: "iii",  chord: n(4) + "m",    seventh: n(4) + "m7",    role: "Tónica",       group: "tonic" },
          { deg: 4, roman: "IV",   chord: n(5),          seventh: n(5) + "maj7",  role: "Subdominante", group: "sub"   },
          { deg: 5, roman: "V",    chord: n(7),          seventh: n(7) + "7",     role: "Dominante",    group: "dom"   },
          { deg: 6, roman: "vi",   chord: n(9) + "m",    seventh: n(9) + "m7",    role: "Relativa Min", group: "tonic" },
          { deg: 7, roman: "vii°", chord: n(11) + "dim", seventh: n(11) + "m7b5", role: "Dominante",    group: "dom"   },
        ];

    const c = (d) => degrees[d - 1].chord;
    const s7 = (d) => degrees[d - 1].seventh;
    const progressions = isMinor
      ? [
          { name: "Rock / Épica",   numerals: "i – VI – III – VII", chords: [c(1), c(6), c(3), c(7)] },
          { name: "Worship Menor",  numerals: "i – VII – VI – VII", chords: [c(1), c(7), c(6), c(7)] },
          { name: "Cadencia Menor", numerals: "i – iv – v – i",     chords: [c(1), c(4), c(5), c(1)] },
          { name: "Andaluza",       numerals: "i – VII – VI – V7",  chords: [c(1), c(7), c(6), s7(5)] },
        ]
      : [
          { name: "Pop / Worship",  numerals: "I – V – vi – IV",    chords: [c(1), c(5), c(6), c(4)] },
          { name: "Balada Épica",   numerals: "vi – IV – I – V",    chords: [c(6), c(4), c(1), c(5)] },
          { name: "Clásica",        numerals: "I – IV – V – I",     chords: [c(1), c(4), c(5), c(1)] },
          { name: "Jazz / Suave",   numerals: "ii7 – V7 – Imaj7",   chords: [s7(2), s7(5), s7(1)] },
          { name: "Nostálgica",     numerals: "I – vi – IV – V",    chords: [c(1), c(6), c(4), c(5)] },
        ];

    return {
      item,
      isMinor,
      keyTitle: isMinor ? `${item.min} (Menor)` : `${item.maj} Mayor`,
      relativeTitle: isMinor ? `${item.maj} Mayor` : `${item.min} Menor`,
      rootPc,
      degrees,
      progressions,
    };
  }

  function renderCircleOfFifthsSvg(cofIdx = 0, isMinor = false, rotDeg = null) {
    const sel = ((cofIdx % 12) + 12) % 12;
    const prev = (sel + 11) % 12; // IV / iv (at 11 o'clock when rotated!)
    const next = (sel + 1) % 12;  // V / v (at 1 o'clock when rotated!)
    const wheelRot = rotDeg !== null && Number.isFinite(rotDeg) ? rotDeg : (-sel * 30);
    const cx = 164, cy = 168;
    const rOut = 144, rMid = 100, rIn = 60;

    const polar = (r, deg) => {
      const a = ((deg - 90) * Math.PI) / 180;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const wedgePath = (r1, r2, a0, a1) => {
      const [x1, y1] = polar(r2, a0);
      const [x2, y2] = polar(r2, a1);
      const [x3, y3] = polar(r1, a1);
      const [x4, y4] = polar(r1, a0);
      return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r2} ${r2} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} L ${x3.toFixed(1)} ${y3.toFixed(1)} A ${r1} ${r1} 0 0 0 ${x4.toFixed(1)} ${y4.toFixed(1)} Z`;
    };

    const cur = CIRCLE_OF_FIFTHS[sel];
    const cRoot = "var(--sb-root-color, #d71921)";
    const cKey  = "var(--sb-key-color, #fbbf24)";
    const cDom  = "var(--sb-dom-color, #38bdf8)";

    let svg = `<svg viewBox="0 0 328 332" width="310" height="314" class="sb-cof-svg" style="display:block;max-width:100%;height:auto;margin:0 auto;touch-action:none;">`;

    // Fixed top harmonic focus pointer (12 o'clock) + subtle top arc frame (11..1 o'clock)
    svg += `<polygon points="${cx},11 ${cx - 8},2 ${cx + 8},2" fill="${cRoot}"/>`;
    const [fx1, fy1] = polar(rOut + 5, -44);
    const [fx2, fy2] = polar(rOut + 5, 44);
    svg += `<path d="M ${fx1.toFixed(1)} ${fy1.toFixed(1)} A ${rOut + 5} ${rOut + 5} 0 0 1 ${fx2.toFixed(1)} ${fy2.toFixed(1)}" fill="none" stroke="${cKey}" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>`;

    // ROTATING WHEEL GROUP (rotates smoothly so selected key sits at 12 o'clock!)
    svg += `<g class="cof-wheel" style="transform-origin:${cx}px ${cy}px;transform:rotate(${wheelRot.toFixed(1)}deg);">`;

    for (let i = 0; i < 12; i++) {
      const item = CIRCLE_OF_FIFTHS[i];
      const a0 = i * 30 - 15;
      const a1 = i * 30 + 15;
      const aMid = i * 30;
      const inWindow = i === sel || i === prev || i === next;

      // Outer Major wedge
      const isMainMaj = !isMinor && i === sel;
      const isDomWedge = !isMinor && i === next;
      const majFill = isMainMaj
        ? cRoot
        : (isDomWedge
            ? `color-mix(in srgb, ${cDom} 22%, var(--s2))`
            : (inWindow ? `color-mix(in srgb, ${cKey} 22%, var(--s2))` : "var(--s1)"));
      const majStroke = isMainMaj ? cRoot : (isDomWedge ? cDom : (inWindow ? cKey : "var(--s3)"));
      const majTxt = isMainMaj ? "#ffffff" : (isDomWedge ? cDom : (inWindow ? cKey : "var(--fg)"));

      const [mx, my] = polar((rOut + rMid) / 2, aMid);
      svg += `<g class="cof-seg" data-cof-idx="${i}" data-cof-min="0" style="cursor:pointer;">`;
      svg += `<path d="${wedgePath(rMid + 1.5, rOut, a0 + 0.8, a1 - 0.8)}" fill="${majFill}" stroke="${majStroke}" stroke-width="${inWindow ? "1.7" : "1"}"/>`;
      // Counter-rotate label so every key name stays perfectly upright!
      svg += `<text class="cof-lbl" x="${mx.toFixed(1)}" y="${my.toFixed(1)}" dy="0.3" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="${isMainMaj ? "16" : "13.5"}" font-weight="900" fill="${majTxt}" style="transform-origin:${mx.toFixed(1)}px ${my.toFixed(1)}px;transform:rotate(${(-wheelRot).toFixed(1)}deg);">${item.maj}</text>`;
      svg += `</g>`;

      // Inner Minor wedge
      const isMainMin = isMinor && i === sel;
      const isDomMin = isMinor && i === next;
      const minFill = isMainMin
        ? cRoot
        : (isDomMin
            ? `color-mix(in srgb, ${cDom} 18%, var(--bg))`
            : (inWindow ? `color-mix(in srgb, ${cKey} 16%, var(--bg))` : "var(--bg)"));
      const minStroke = isMainMin ? cRoot : (isDomMin ? cDom : (inWindow ? `color-mix(in srgb, ${cKey} 70%, transparent)` : "var(--s2)"));
      const minTxt = isMainMin ? "#ffffff" : (inWindow ? "var(--fg)" : "var(--grey)");
      const [nx, ny] = polar((rMid + rIn) / 2, aMid);

      svg += `<g class="cof-seg" data-cof-idx="${i}" data-cof-min="1" style="cursor:pointer;">`;
      svg += `<path d="${wedgePath(rIn + 1.5, rMid - 1.5, a0 + 1.0, a1 - 1.0)}" fill="${minFill}" stroke="${minStroke}" stroke-width="${inWindow ? "1.5" : "1"}"/>`;
      svg += `<text class="cof-lbl" x="${nx.toFixed(1)}" y="${ny.toFixed(1)}" dy="0.3" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="${isMainMin ? "11.5" : "10"}" font-weight="${inWindow ? "900" : "700"}" fill="${minTxt}" style="transform-origin:${nx.toFixed(1)}px ${ny.toFixed(1)}px;transform:rotate(${(-wheelRot).toFixed(1)}deg);">${item.min}</text>`;
      svg += `</g>`;
    }

    svg += `</g>`; // /cof-wheel

    // Fixed degree markers right above the top 3 wedges (IV · I · V)
    const [l4x, l4y] = polar(rOut + 15, -30);
    const [l5x, l5y] = polar(rOut + 15, 30);
    svg += `<text x="${l4x.toFixed(1)}" y="${l4y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="9.5" font-weight="900" fill="${cKey}">${isMinor ? "iv" : "IV"}</text>`;
    svg += `<text x="${l5x.toFixed(1)}" y="${l5y.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="9.5" font-weight="900" fill="${cDom}">${isMinor ? "v" : "V"}</text>`;

    // Fixed Center Hub (upright info for the key currently at 12 o'clock)
    svg += `<circle cx="${cx}" cy="${cy}" r="${rIn - 2}" fill="var(--s1)" stroke="var(--s3)" stroke-width="1.5"/>`;
    svg += `<text x="${cx}" y="${cy - 17}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="8.8" font-weight="800" fill="var(--grey)">${isMinor ? "MENOR · i" : "MAYOR · I"}</text>`;
    svg += `<text x="${cx}" y="${cy + 2}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="22" font-weight="900" fill="var(--fg)">${isMinor ? cur.min : cur.maj}</text>`;
    svg += `<text x="${cx}" y="${cy + 23}" text-anchor="middle" dominant-baseline="central" font-family="ui-monospace, monospace" font-size="9.5" font-weight="800" fill="${cKey}">${cur.sig}</text>`;

    svg += `</svg>`;
    return svg;
  }

  let _progTimers = [];
  function playChordProgression(chords) {
    _progTimers.forEach(clearTimeout);
    _progTimers = [];
    (chords || []).forEach((ch, idx) => {
      const tid = setTimeout(() => strumChord(ch, 0, { arpeggio: false }), idx * 1050);
      _progTimers.push(tid);
    });
  }

  /* ==================== CHROMATIC YIN PRECISION TUNER ENGINE ==================== */
  const TUNER_INSTRUMENTS = [
    {
      id: "chromatic",
      name: "Cromático",
      tunings: [
        { id: "chromatic", name: "Cromático libre (todas las notas)", notes: [] },
      ],
    },
    {
      id: "guitar",
      name: "Guitarra",
      tunings: [
        { id: "std",        name: "Estándar (E A D G B E)",          notes: [40, 45, 50, 55, 59, 64] },
        { id: "dropd",      name: "Drop D (D A D G B E)",            notes: [38, 45, 50, 55, 59, 64] },
        { id: "eb",         name: "½ Tono Abajo · Eb",               notes: [39, 44, 49, 54, 58, 63], useFlats: true },
        { id: "dropcs",     name: "Drop C# / Db",                    notes: [37, 44, 49, 54, 58, 63], useFlats: true },
        { id: "dstd",       name: "D Estándar (1 Tono Abajo)",       notes: [38, 43, 48, 53, 57, 62] },
        { id: "dropc",      name: "Drop C (C G C F A D)",            notes: [36, 43, 48, 53, 57, 62] },
        { id: "cstd",       name: "C Estándar (2 Tonos Abajo)",      notes: [36, 41, 46, 51, 55, 60], useFlats: true },
        { id: "dropb",      name: "Drop B (B F# B E G# C#)",        notes: [35, 42, 47, 52, 56, 61] },
        { id: "dadgad",     name: "DADGAD (Celta)",                  notes: [38, 45, 50, 55, 57, 62] },
        { id: "ddropd",     name: "Doble Drop D (D A D G B D)",      notes: [38, 45, 50, 55, 59, 62] },
        { id: "openg",      name: "Open G (D G D G B D)",            notes: [38, 43, 50, 55, 59, 62] },
        { id: "opend",      name: "Open D (D A D F# A D)",           notes: [38, 45, 50, 54, 57, 62] },
        { id: "opene",      name: "Open E (E B E G# B E)",           notes: [40, 47, 52, 56, 59, 64] },
        { id: "openc",      name: "Open C (C G C G C E)",            notes: [36, 43, 48, 55, 60, 64] },
        { id: "opena",      name: "Open A (E A E A C# E)",           notes: [40, 45, 52, 57, 61, 64] },
        { id: "g7std",      name: "7 Cuerdas Estándar (B–E)",        notes: [35, 40, 45, 50, 55, 59, 64] },
        { id: "g7dropa",    name: "7 Cuerdas Drop A (A–E)",          notes: [33, 40, 45, 50, 55, 59, 64] },
        { id: "g8std",      name: "8 Cuerdas Estándar (F#–E)",       notes: [30, 35, 40, 45, 50, 55, 59, 64] },
        { id: "gbaritone",  name: "Barítono B (B E A D F# B)",       notes: [35, 40, 45, 50, 54, 59] },
      ],
    },
    {
      id: "bass",
      name: "Bajo",
      tunings: [
        { id: "bass4",      name: "4 Cuerdas Estándar (E A D G)",    notes: [28, 33, 38, 43] },
        { id: "bass4dropd", name: "4 Cuerdas Drop D (D A D G)",      notes: [26, 33, 38, 43] },
        { id: "bass4eb",    name: "4 Cuerdas Eb (½ Tono Abajo)",     notes: [27, 32, 37, 42], useFlats: true },
        { id: "bass4dstd",  name: "4 Cuerdas D Estándar (D G C F)",  notes: [26, 31, 36, 41] },
        { id: "bass5",      name: "5 Cuerdas Estándar (B E A D G)",  notes: [23, 28, 33, 38, 43] },
        { id: "bass5dropa", name: "5 Cuerdas Drop A (A E A D G)",    notes: [21, 28, 33, 38, 43] },
        { id: "bass6",      name: "6 Cuerdas Estándar (B E A D G C)",notes: [23, 28, 33, 38, 43, 48] },
      ],
    },
    {
      id: "ukulele",
      name: "Ukelele",
      tunings: [
        { id: "uke_std",    name: "Estándar High-G (G4 C4 E4 A4)",   notes: [67, 60, 64, 69], hint: "Soprano / Concierto / Tenor · 4ª cuerda reentrante (G4 aguda)" },
        { id: "uke_lowg",   name: "Low-G (G3 C4 E4 A4)",             notes: [55, 60, 64, 69], hint: "4ª cuerda grave (G3)" },
        { id: "uke_bari",   name: "Barítono (D3 G3 B3 E4)",          notes: [50, 55, 59, 64] },
        { id: "uke_d",      name: "D-Tuning / Canadiense (A D F# B)",notes: [69, 62, 66, 71] },
        { id: "uke_eb",     name: "½ Tono Abajo (Gb B Eb Ab)",       notes: [66, 59, 63, 68], useFlats: true },
      ],
    },
    {
      id: "charango",
      name: "Charango",
      tunings: [
        { id: "cha_std",    name: "Estándar · Temple Natural (G C E A E)", notes: [67, 72, 64, 69, 76], hint: "5 órdenes · 3ª orden octavada: E4 grave + E5 aguda (igual que 1ª)" },
        { id: "cha_d",      name: "Charango en Re · 1 Tono Abajo",         notes: [65, 70, 62, 67, 74], useFlats: true, hint: "3ª orden octavada: D4 + D5" },
        { id: "cha_ron_ar", name: "Ronroco Argentino (D G B E B)",         notes: [62, 67, 59, 64, 71], hint: "4ª abajo del charango · 3ª orden octavada: B3 + B4" },
        { id: "cha_ron_bo", name: "Ronroco Boliviano (G3 C4 E3 A3 E4)",    notes: [55, 60, 52, 57, 64], hint: "1 octava abajo del charango · 3ª orden octavada: E3 + E4" },
        { id: "cha_wala",   name: "Walaycho / Maulincho (C F A D A)",      notes: [72, 77, 69, 74, 81], hint: "Agudo · 3ª orden octavada: A4 + A5" },
      ],
    },
    {
      id: "violin",
      name: "Violín",
      tunings: [
        { id: "vln_std",    name: "Estándar (G3 D4 A4 E5)",          notes: [55, 62, 69, 76] },
        { id: "vln_cajun",  name: "Cajun · 1 Tono Abajo (F C G D)",  notes: [53, 60, 67, 74] },
        { id: "vln_aeae",   name: "Cross Tuning (A3 E4 A4 E5)",      notes: [57, 64, 69, 76] },
        { id: "vln_gdgd",   name: "Sawmill (G3 D4 G4 D5)",           notes: [55, 62, 67, 74] },
      ],
    },
    {
      id: "viola",
      name: "Viola",
      tunings: [
        { id: "vla_std",    name: "Estándar (C3 G3 D4 A4)",          notes: [48, 55, 62, 69] },
      ],
    },
    {
      id: "cello",
      name: "Cello",
      tunings: [
        { id: "cel_std",    name: "Estándar (C2 G2 D3 A3)",          notes: [36, 43, 50, 57] },
        { id: "cel_scord",  name: "Scordatura Bach Suite 5 (C G D G)", notes: [36, 43, 50, 55] },
      ],
    },
    {
      id: "mandolin",
      name: "Mandolina",
      tunings: [
        { id: "mnd_std",    name: "Estándar (G3 D4 A4 E5)",          notes: [55, 62, 69, 76] },
        { id: "mnd_gdgd",   name: "Cross Tuning (G3 D4 G4 D5)",      notes: [55, 62, 67, 74] },
        { id: "mnd_oct",    name: "Mandolina Octavada (G2 D3 A3 E4)",notes: [43, 50, 57, 64] },
      ],
    },
    {
      id: "banjo",
      name: "Banjo",
      tunings: [
        { id: "bnj_openg",  name: "5 Cuerdas Open G (G4 D3 G3 B3 D4)",  notes: [67, 50, 55, 59, 62], hint: "5ª cuerda bordón aguda (G4)" },
        { id: "bnj_dblc",   name: "5 Cuerdas Double C (G4 C3 G3 C4 D4)",notes: [67, 48, 55, 60, 62], hint: "5ª cuerda bordón aguda (G4)" },
        { id: "bnj_saw",    name: "5 Cuerdas Sawmill (G4 D3 G3 C4 D4)", notes: [67, 50, 55, 60, 62], hint: "5ª cuerda bordón aguda (G4)" },
        { id: "bnj_tenor",  name: "4 Cuerdas Tenor (C3 G3 D4 A4)",      notes: [48, 55, 62, 69] },
        { id: "bnj_irish",  name: "4 Cuerdas Irlandés (G2 D3 A3 E4)",   notes: [43, 50, 57, 64] },
      ],
    },
    {
      id: "cuatro",
      name: "Cuatro",
      tunings: [
        { id: "cua_ven",    name: "Cuatro Venezolano (A3 D4 F#4 B3)",   notes: [57, 62, 66, 59], hint: "1ª cuerda reentrante (B3 grave)" },
        { id: "cua_pr",     name: "Cuatro Puertorriqueño (B E A D G)",  notes: [47, 52, 57, 62, 67] },
      ],
    },
    {
      id: "cavaquinho",
      name: "Cavaquinho",
      tunings: [
        { id: "cav_std",    name: "Estándar / Samba (D4 G4 B4 D5)",     notes: [62, 67, 71, 74] },
        { id: "cav_port",   name: "Portugués (C4 G4 A4 D5)",            notes: [60, 67, 69, 74] },
        { id: "cav_sol",    name: "Sol Mayor (D4 G4 B4 E5)",            notes: [62, 67, 71, 76] },
      ],
    },
  ];

  const TUNER_MODES = TUNER_INSTRUMENTS.flatMap((inst) =>
    inst.tunings.map((t) => ({ ...t, instrumentId: inst.id, instrumentName: inst.name }))
  );

  function getTunerMode(modeId) {
    return TUNER_MODES.find((m) => m.id === modeId) || TUNER_MODES[0];
  }

  function getTunerInstrumentForMode(modeId) {
    const m = getTunerMode(modeId);
    return TUNER_INSTRUMENTS.find((inst) => inst.id === m.instrumentId) || TUNER_INSTRUMENTS[0];
  }

  function midiToFreq(midi, a4 = 440) {
    return a4 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToNoteLabel(midi, useFlats = false) {
    const pc = ((midi % 12) + 12) % 12;
    const oct = Math.floor(midi / 12) - 1;
    return { name: (useFlats ? FLATS : SHARPS)[pc], oct, full: (useFlats ? FLATS : SHARPS)[pc] + oct, pc };
  }

  function freqToPitchInfo(freq, a4 = 440, modeId = "chromatic") {
    if (!Number.isFinite(freq) || freq < 24 || freq > 2100) return null;
    const midiFloat = 69 + 12 * Math.log2(freq / a4);
    const mode = getTunerMode(modeId);

    let targetMidi = Math.round(midiFloat);
    let stringIdx = -1;
    if (mode.notes.length) {
      // Find closest string in chosen tuning (supports re-entrant tunings like Ukulele, Charango, Banjo, Cuatro)
      let bestDist = Infinity;
      mode.notes.forEach((m, idx) => {
        const d = Math.abs(midiFloat - m);
        if (d < bestDist) { bestDist = d; targetMidi = m; stringIdx = idx; }
      });
      // If very far (>3.5 semitones from any string), still display actual chromatic note
      if (bestDist > 3.5) {
        targetMidi = Math.round(midiFloat);
        stringIdx = -1;
      }
    }

    const cents = (midiFloat - targetMidi) * 100;
    const lbl = midiToNoteLabel(targetMidi, !!mode.useFlats);
    const targetFreq = midiToFreq(targetMidi, a4);
    return {
      freq,
      targetFreq,
      midi: targetMidi,
      note: lbl.name,
      octave: lbl.oct,
      cents: Math.max(-50, Math.min(50, cents)),
      rawCents: cents,
      stringIdx,
      inTune: Math.abs(cents) <= 3.0,
      close: Math.abs(cents) <= 12.0,
    };
  }

  // YIN pitch detector (Cheveigné & Kawahara) with DC removal, 2x anti-aliased decimation,
  // fundamental octave-lock guard & parabolic sub-sample interpolation (<0.2 cents accuracy!)
  function detectPitchYin(buf, sampleRate = 44100) {
    const rawN = buf.length;
    if (rawN < 256) return { freq: 0, clarity: 0, rms: 0 };
    let mean = 0;
    for (let i = 0; i < rawN; i++) mean += buf[i];
    mean /= rawN;

    const doDec = sampleRate >= 40000 && rawN >= 2048;
    const N = doDec ? Math.floor(rawN / 2) : rawN;
    const effSr = doDec ? sampleRate / 2 : sampleRate;
    const sig = new Float32Array(N);
    let energy = 0;
    let prevIn = 0;
    let prevHp = 0;
    if (doDec) {
      for (let k = 0; k < N; k++) {
        const avg = 0.5 * ((buf[k * 2] - mean) + (buf[k * 2 + 1] - mean));
        const hp = 0.9937 * (prevHp + avg - prevIn);
        prevIn = avg;
        prevHp = hp;
        sig[k] = hp;
        energy += hp * hp;
      }
    } else {
      for (let k = 0; k < N; k++) {
        const v = buf[k] - mean;
        const hp = 0.995 * (prevHp + v - prevIn);
        prevIn = v;
        prevHp = hp;
        sig[k] = hp;
        energy += hp * hp;
      }
    }
    const rms = Math.sqrt(energy / N);
    if (rms < 0.0025) return { freq: 0, clarity: 0, rms };

    const half = Math.floor(N / 2);
    const minTau = Math.max(10, Math.floor(effSr / 1850)); // ~A#6
    const maxTau = Math.min(half - 2, Math.floor(effSr / 26)); // ~G#0 (5/6-string Bass B0 & Drop A)
    if (maxTau <= minTau) return { freq: 0, clarity: 0, rms };

    const diff = new Float32Array(maxTau + 2);
    for (let tau = 1; tau <= maxTau; tau++) {
      let sum = 0;
      for (let i = 0; i < half; i++) {
        const d = sig[i] - sig[i + tau];
        sum += d * d;
      }
      diff[tau] = sum;
    }

    // Cumulative mean normalized difference (CMNDF)
    const cmndf = new Float32Array(maxTau + 2);
    cmndf[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= maxTau; tau++) {
      running += diff[tau];
      cmndf[tau] = running > 0 ? (diff[tau] * tau) / running : 1;
    }

    const threshold = 0.16;
    let tauEst = -1;
    for (let tau = minTau; tau <= maxTau; tau++) {
      if (cmndf[tau] < threshold) {
        while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) tau++;
        tauEst = tau;
        break;
      }
    }
    if (tauEst < 0) {
      let minV = 1;
      for (let tau = minTau; tau <= maxTau; tau++) {
        if (cmndf[tau] < minV) { minV = cmndf[tau]; tauEst = tau; }
      }
      if (minV > 0.28) return { freq: 0, clarity: 1 - minV, rms };
    }

    // Fundamental octave guard: prefer 2*tauEst if it has a strictly deeper dip (avoids 2nd-harmonic lock on low strings)
    const dbl = tauEst * 2;
    if (dbl <= maxTau - 2) {
      const win = Math.max(2, Math.floor(dbl * 0.03));
      const lo = Math.max(minTau, dbl - win);
      const hi = Math.min(maxTau, dbl + win);
      let best2 = dbl;
      let min2 = cmndf[dbl];
      for (let k = lo; k <= hi; k++) {
        if (cmndf[k] < min2) { min2 = cmndf[k]; best2 = k; }
      }
      if (min2 < cmndf[tauEst] - 0.025 && min2 < 0.16) {
        tauEst = best2;
      }
    }

    // Parabolic interpolation around tauEst for sub-sample precision
    let betterTau = tauEst;
    if (tauEst > 1 && tauEst < maxTau) {
      const s0 = cmndf[tauEst - 1];
      const s1 = cmndf[tauEst];
      const s2 = cmndf[tauEst + 1];
      const denom = 2 * (2 * s1 - s2 - s0);
      if (Math.abs(denom) > 1e-9) {
        const shift = (s2 - s0) / denom;
        if (Math.abs(shift) < 1) betterTau = tauEst + shift;
      }
    }

    const clarity = Math.max(0, Math.min(1, 1 - cmndf[tauEst]));
    return { freq: effSr / betterTau, clarity, rms };
  }

  function playReferenceTone(freq) {
    if (!Number.isFinite(freq) || freq < 24) return;
    try {
      const midi = 69 + 12 * Math.log2(freq / 440);
      playNoteMidi(midi, freq < 75 ? "bass" : "guitar", 0, 2.35, { vel: 0.95, pan: 0 });
    } catch (_) {}
  }

  const DICT_ROOTS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  const DICT_QUALITIES = [
    { id: "", label: "Mayor", core: true }, { id: "m", label: "m", core: true },
    { id: "7", label: "7", core: true }, { id: "maj7", label: "maj7", core: true },
    { id: "m7", label: "m7", core: true }, { id: "sus2", label: "sus2", core: true },
    { id: "sus4", label: "sus4", core: true }, { id: "add9", label: "add9", core: true },
    { id: "5", label: "5", core: true }, { id: "dim", label: "dim", core: true },
    // Extended / Jazz (toggled via "+ Más")
    { id: "6", label: "6" }, { id: "m6", label: "m6" }, { id: "6/9", label: "6/9" },
    { id: "9", label: "9" }, { id: "maj9", label: "maj9" }, { id: "m9", label: "m9" },
    { id: "11", label: "11" }, { id: "m11", label: "m11" }, { id: "13", label: "13" },
    { id: "7sus4", label: "7sus4" }, { id: "add4", label: "add4" },
    { id: "dim7", label: "dim7" }, { id: "m7b5", label: "m7b5" },
    { id: "aug", label: "aug" }, { id: "7#9", label: "7#9" }, { id: "7b9", label: "7b9" },
  ];

  const CERTIFIED_CHORD_DOMAINS = [
    "cifraclub.com", "cifraclub.com.br", "lacuerda.net", "acordes.lacuerda.net",
    "tabs.ultimate-guitar.com", "ultimate-guitar.com", "worshiptogether.com",
    "praisecharts.com", "multitracks.com", "e-chords.com", "acordesweb.com", "cifras.com.br",
  ];

  function cleanAndAlignChords(body) {
    const lineJunkRe = /^(?:descargar|imprimir|compartir|ver video|video aula|cifra club|la cuerda|lacuerda\.net|ultimate[- ]guitar|enviad[oa] por|transcripci[oó]n|calificaci[oó]n|puntuaci[oó]n|acordes de guitarra|www\.|https?:\/\/|iniciar sesi[oó]n|registrarse|buscar|men[uú]|inicio|artistas|canciones|letras|acordes|tablaturas|afinaci[oó]n|transponer|auto-?scroll|desplazar|desplazamiento|medios|opciones|tama[nñ]o de letra|diagramas|simplificar|versi[oó]n\s*\d*|principal|capo(?:traste)?\s*:?.*|tono\s*:?\s*[A-G]?[#b]?m?.*|subir tono|bajar tono|1\/2 tono|ver letra|solo letra|mostrar acordes|ocultar acordes|copiar|favoritos?|agregar a|playlist|reportar|corregir|error en la letra|\d{1,2}|\d+\s*(?:vistas|visitas|votos|me gusta|likes|comentarios)|[+-]\s*1\/?2?|[+-]\d+)$/i;
    const footerStopRe = /^(?:desplazar|medios|opciones|informaci[oó]n de la canci[oó]n|composici[oó]n\s*:|¿?los datos est[aá]n equivocados\??|revisar composici[oó]n|comentarios(?:\s*\(\d+\))?|canciones relacionadas|tambi[eé]n te puede interesar|m[aá]s canciones de|otras versiones|m[aá]s cifrados|letras relacionadas|sobre el artista|env[ií]a tu comentario|deja tu comentario|publicidad|anuncio|todos los derechos reservados|t[eé]rminos y condiciones|pol[ií]tica de privacidad|©\s*\d{4})/i;

    const rawLines = String(body || "")
      .replace(/[\u00A0\u2000-\u200A\u202F]/g, " ")
      .replace(/[\u200B-\u200D\uFEFF]/g, "")
      .replace(/\r\n?/g, "\n")
      .split("\n");

    const preFiltered = [];
    for (let ln of rawLines) {
      ln = ln.replace(/\t/g, "    ").replace(/ +$/g, "");
      const t = ln.trim();
      if (!t) {
        preFiltered.push("");
        continue;
      }
      if (footerStopRe.test(t)) break;
      if (lineJunkRe.test(t)) continue;
      if (/^(?:inicio|home)\s*[>»\/|]/i.test(t)) continue;
      preFiltered.push(ln);
    }

    let startIdx = 0;
    while (startIdx < preFiltered.length && startIdx < 10) {
      const cur = preFiltered[startIdx].trim();
      if (!cur) { startIdx++; continue; }
      const toks = splitChordTokens(cur);
      const next = (preFiltered[startIdx + 1] || "").trim();
      if (toks.length === 1 && isChordToken(toks[0]) && (!next || splitChordTokens(next).length <= 1)) {
        startIdx++;
        continue;
      }
      break;
    }

    const trimmedLines = preFiltered.slice(startIdx).map((ln) => {
      const cand = unglueChords(ln);
      return isChordOnlyLine(cand) ? cand : ln;
    });

    return trimmedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function analyzeSongQuality(body) {
    const txt = String(body || "");
    const rendered = renderSongHtml(txt, { transpose: 0, capo: 0 });
    const chords = rendered.chords || [];
    const lines = txt.split("\n");
    const hasSections = /^\[[^\]]+\]/m.test(txt);
    const hasTabs = /\t/.test(txt);
    let score = 0;
    if (chords.length >= 2) score += 45;
    else if (chords.length === 1) score += 20;
    if (hasSections) score += 25;
    if (!hasTabs) score += 15;
    if (lines.filter((l) => l.trim().length > 0).length >= 6) score += 15;
    return {
      score: Math.min(100, score),
      chordCount: chords.length,
      hasSections,
      alignmentOk: !hasTabs && chords.length >= 2,
      badge: score >= 85 ? "Verificada ★" : (score >= 60 ? "Buena" : "Revisar acordes"),
    };
  }

  /* ==================== MULTI-INSTRUMENT CHORDS & SCALES (PIANO, GUITAR, BASS, UKULELE, CHARANGO) ==================== */
  const MUSIC_INSTRUMENTS = [
    { id: "guitar",   name: "Guitarra (6c)",  short: "Guitarra", kind: "fretted", strings: [40, 45, 50, 55, 59, 64], labels: ["E", "A", "D", "G", "B", "e"] },
    { id: "piano",    name: "Piano / Teclado", short: "Piano",    kind: "piano",   strings: [], labels: [] },
    { id: "bass",     name: "Bajo (4c)",      short: "Bajo",     kind: "fretted", strings: [28, 33, 38, 43], labels: ["E", "A", "D", "G"] },
    { id: "ukulele",  name: "Ukelele (GCEA)", short: "Ukelele",  kind: "fretted", strings: [67, 60, 64, 69], labels: ["G", "C", "E", "A"] },
    { id: "charango", name: "Charango (5c)",  short: "Charango", kind: "fretted", strings: [67, 72, 76, 69, 76], labels: ["G", "C", "E", "A", "E"] },
  ];

  function _resolveChordPcs(symbol) {
    const p = parseChord(symbol);
    if (!p) return { rootPc: 0, bassPc: -1, pcs: [0, 4, 7], intervals: [0, 4, 7], useFlats: false };
    const th = getChordTheory(symbol);
    const pcs = [];
    const seen = new Set();
    const notes = th?.notes || [p.root];
    for (const n of notes) {
      const pc = noteToPc(n);
      if (pc >= 0 && !seen.has(pc)) { seen.add(pc); pcs.push(pc); }
    }
    if (!pcs.length) pcs.push(p.rootPc, (p.rootPc + 4) % 12, (p.rootPc + 7) % 12);
    const bassPc = p.bass ? noteToPc(p.bass) : -1;
    const intervals = pcs.map((pc) => (pc - p.rootPc + 12) % 12);
    return { rootPc: p.rootPc, bassPc, pcs, intervals, useFlats: shouldUseFlats(p.root) };
  }

  function playNoteMidi(midi, timbre = "piano", startDelay = 0, dur = 1.45, opts = {}) {
    try {
      const bus = ensureStudioBus();
      if (!bus) return;
      const ctx = bus.ctx;
      const now = ctx.currentTime + Math.max(0, startDelay);
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const vel = Math.max(0.25, Math.min(1.2, opts.vel != null ? opts.vel : 0.9));

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const bodyEq = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      const g2 = ctx.createGain();

      let revSendAmt = 0.34;
      let autoPan = Math.max(-0.55, Math.min(0.55, (midi - 60) * 0.022));

      if (timbre === "piano") {
        // Concert grand piano: unison slightly-detuned harmonic strings + warm felt hammer transient
        osc1.setPeriodicWave(bus.waves.pianoGrand);
        osc2.setPeriodicWave(bus.waves.pianoGrand);
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq, now);
        osc1.detune.setValueAtTime(-1.1, now);
        osc2.detune.setValueAtTime(1.2, now);
        g2.gain.value = 0.72;

        filt.type = "lowpass";
        filt.Q.value = 0.72;
        filt.frequency.setValueAtTime(Math.min(6400, freq * 8.5), now);
        filt.frequency.exponentialRampToValueAtTime(Math.max(460, freq * 1.9), now + dur * 0.85);

        bodyEq.type = "peaking";
        bodyEq.frequency.value = 260;
        bodyEq.Q.value = 1.1;
        bodyEq.gain.value = 2.0;

        // Dual-stage acoustic piano decay (initial hammer bloom -> warm ringing sustain)
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.19 * vel, now + 0.007);
        gain.gain.exponentialRampToValueAtTime(0.095 * vel, now + Math.min(0.22, dur * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0007, now + dur);

        // Soft felt hammer thump
        const ham = ctx.createBufferSource();
        ham.buffer = bus.pluckBuf;
        const hamLp = ctx.createBiquadFilter();
        hamLp.type = "lowpass";
        hamLp.frequency.value = Math.min(1400, Math.max(420, freq * 2.4));
        const hamG = ctx.createGain();
        hamG.gain.setValueAtTime(0.075 * vel, now);
        hamG.gain.exponentialRampToValueAtTime(0.0005, now + 0.028);
        ham.connect(hamLp); hamLp.connect(hamG); hamG.connect(bodyEq);
        ham.start(now); ham.stop(now + 0.04);
        revSendAmt = 0.42;
      } else if (timbre === "bass") {
        // Warm electric/acoustic bass with clear phone-friendly harmonic warmth & finger attack
        osc1.setPeriodicWave(bus.waves.warmBass);
        osc2.type = "sine";
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq, now);
        g2.gain.value = 0.55;

        filt.type = "lowpass";
        filt.Q.value = 0.8;
        filt.frequency.setValueAtTime(Math.min(1150, freq * 7.5), now);
        filt.frequency.exponentialRampToValueAtTime(Math.max(210, freq * 2.2), now + Math.min(0.32, dur * 0.4));

        bodyEq.type = "peaking";
        bodyEq.frequency.value = 135;
        bodyEq.Q.value = 1.2;
        bodyEq.gain.value = 3.2;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.28 * vel, now + 0.011);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        revSendAmt = 0.16;
        autoPan = 0;
      } else {
        // Acoustic Guitar, Ukulele & Charango: plucked string wave + wood body resonance + finger/pick transient
        const isBright = timbre === "ukulele" || timbre === "charango";
        osc1.setPeriodicWave(isBright ? bus.waves.nylonPluck : bus.waves.guitarSteel);
        osc2.setPeriodicWave(bus.waves.nylonPluck);
        osc1.frequency.setValueAtTime(freq, now);
        osc2.frequency.setValueAtTime(freq * 2.0, now);
        osc1.detune.setValueAtTime(-0.8, now);
        osc2.detune.setValueAtTime(1.4, now);
        g2.gain.value = isBright ? 0.24 : 0.18;

        filt.type = "lowpass";
        filt.Q.value = 0.72;
        filt.frequency.setValueAtTime(Math.min(isBright ? 5200 : 4400, freq * (isBright ? 8.0 : 7.0)), now);
        filt.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.55), now + Math.min(1.4, dur * 0.78));

        // Acoustic wood body resonance (210 Hz guitar dreadnought / 420 Hz ukulele/charango)
        bodyEq.type = "peaking";
        bodyEq.frequency.value = isBright ? 420 : 215;
        bodyEq.Q.value = 1.4;
        bodyEq.gain.value = isBright ? 2.4 : 2.8;

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime((isBright ? 0.16 : 0.15) * vel, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.072 * vel, now + Math.min(0.24, dur * 0.22));
        gain.gain.exponentialRampToValueAtTime(0.0006, now + dur);

        // Authentic pick/finger pluck attack transient
        const pluck = ctx.createBufferSource();
        pluck.buffer = bus.pluckBuf;
        const plBp = ctx.createBiquadFilter();
        plBp.type = "bandpass";
        plBp.frequency.value = Math.min(3400, Math.max(950, freq * 4.5));
        plBp.Q.value = 1.6;
        const plG = ctx.createGain();
        plG.gain.setValueAtTime(0.11 * vel, now);
        plG.gain.exponentialRampToValueAtTime(0.0005, now + 0.022);
        pluck.connect(plBp); plBp.connect(plG); plG.connect(bodyEq);
        pluck.start(now); pluck.stop(now + 0.035);
        revSendAmt = 0.38;
      }

      osc1.connect(filt);
      osc2.connect(g2);
      g2.connect(filt);
      filt.connect(bodyEq);
      bodyEq.connect(gain);

      const panVal = opts.pan != null ? opts.pan : autoPan;
      let outNode = gain;
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panVal)), now);
        gain.connect(pan);
        outNode = pan;
      }
      outNode.connect(bus.dryBus);
      const rs = ctx.createGain();
      rs.gain.value = revSendAmt;
      outNode.connect(rs);
      rs.connect(bus.revSend);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.06);
      osc2.stop(now + dur + 0.06);
    } catch (_) {}
  }

  function _getPianoChordMidis(symbol, inversion = 0) {
    const info = _resolveChordPcs(symbol);
    let base = 48 + info.rootPc; // C3..B3
    let midis = info.intervals.map((iv) => base + iv);
    const inv = ((Number(inversion) || 0) % Math.max(1, midis.length));
    for (let i = 0; i < inv; i++) {
      const low = midis.shift();
      midis.push(low + 12);
    }
    // Keep within 2-octave display range C3 (48) .. B4 (71)
    while (midis.some((m) => m > 71)) midis = midis.map((m) => m - 12);
    while (midis.some((m) => m < 48)) midis = midis.map((m) => m + 12);
    let bassMidi = -1;
    if (info.bassPc >= 0 && info.bassPc !== info.rootPc) {
      bassMidi = 48 + info.bassPc;
      if (bassMidi >= midis[0]) midis = midis.map((m) => (m + 12 <= 71 ? m + 12 : m));
    }
    return { midis, bassMidi, rootPc: info.rootPc, useFlats: info.useFlats };
  }

  function _renderPianoKeyboardSvg(activeMap, opts = {}) {
    // 2 octaves: C3 (48) .. B4 (71) -> 14 white keys, 10 black keys
    const startMidi = 48;
    const whiteOffsets = [0, 2, 4, 5, 7, 9, 11];
    const blackPos = { 1: 0.68, 3: 1.72, 6: 3.66, 8: 4.70, 10: 5.74 };
    const compact = !!opts.compact;
    const ww = compact ? 15 : 26;
    const wh = compact ? 54 : 104;
    const bw = Math.round(ww * 0.64);
    const bh = Math.round(wh * 0.62);
    const totalW = ww * 14 + 4;
    const totalH = wh + (compact ? 6 : 12);

    let whites = "", blacks = "";
    for (let oct = 0; oct < 2; oct++) {
      whiteOffsets.forEach((semi, wi) => {
        const midi = startMidi + oct * 12 + semi;
        const x = 2 + (oct * 7 + wi) * ww;
        const st = activeMap.get(midi);
        const fill = st ? (st.role === "root" ? "#ef4444" : (st.role === "bass" ? "#38bdf8" : "#f59e0b")) : "#f4f6fa";
        const txtCol = st ? "#111111" : "#64748b";
        whites += `<g class="ls-pkey" data-midi="${midi}" style="cursor:pointer;">
          <rect x="${x}" y="2" width="${ww - 1}" height="${wh}" rx="${compact ? 2 : 4}" fill="${fill}" stroke="#1e2433" stroke-width="1"/>
          ${st && !compact ? `<text x="${x + (ww - 1) / 2}" y="${wh - 8}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" font-weight="900" fill="${txtCol}">${escHtml(st.label)}</text>` : ""}
        </g>`;
      });
      Object.entries(blackPos).forEach(([semiStr, pos]) => {
        const semi = Number(semiStr);
        const midi = startMidi + oct * 12 + semi;
        const x = 2 + (oct * 7 + pos) * ww - bw / 2;
        const st = activeMap.get(midi);
        const fill = st ? (st.role === "root" ? "#ef4444" : (st.role === "bass" ? "#38bdf8" : "#f59e0b")) : "#131620";
        blacks += `<g class="ls-pkey" data-midi="${midi}" style="cursor:pointer;">
          <rect x="${x.toFixed(1)}" y="2" width="${bw}" height="${bh}" rx="${compact ? 1.5 : 3}" fill="${fill}" stroke="#08090e" stroke-width="1"/>
          ${st && !compact ? `<text x="${(x + bw / 2).toFixed(1)}" y="${bh - 6}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="8" font-weight="900" fill="#111">${escHtml(st.label)}</text>` : ""}
        </g>`;
      });
    }
    return `<svg viewBox="0 0 ${totalW} ${totalH}" style="width:100%;max-width:${totalW}px;height:auto;display:block;margin:0 auto;">${whites}${blacks}</svg>`;
  }

  function renderPianoChordSvg(symbol, inversion = 0, opts = {}) {
    const { midis, bassMidi, rootPc, useFlats } = _getPianoChordMidis(symbol, inversion);
    const map = new Map();
    if (bassMidi >= 48 && bassMidi <= 71) {
      map.set(bassMidi, { role: "bass", label: pcToNote(bassMidi % 12, useFlats) });
    }
    midis.forEach((m) => {
      if (m >= 48 && m <= 71) {
        const isR = (m % 12) === rootPc;
        map.set(m, { role: isR ? "root" : "tone", label: pcToNote(m % 12, useFlats) });
      }
    });
    return _renderPianoKeyboardSvg(map, opts);
  }

  function playPianoChord(symbol, inversion = 0) {
    const { midis, bassMidi } = _getPianoChordMidis(symbol, inversion);
    const all = bassMidi >= 0 ? [bassMidi, ...midis] : midis;
    all.forEach((m, idx) => playNoteMidi(m, "piano", idx * 0.03, 1.5));
  }

  function renderPianoScaleSvg(rootPc, scaleId, opts = {}) {
    if (typeof rootPc === "string") {
      const pc = noteToPc(rootPc);
      rootPc = pc >= 0 ? pc : 0;
    }
    const def = getScaleDef(scaleId);
    const useFlats = !!opts.useFlats;
    const showIntervals = !!opts.showIntervals;
    const ivMap = new Map();
    def.ints.forEach((iv, i) => ivMap.set(iv, def.labels[i]));
    const map = new Map();
    for (let m = 48; m <= 71; m++) {
      const iv = ((m % 12) - rootPc + 12) % 12;
      if (ivMap.has(iv)) {
        const lbl = showIntervals ? ivMap.get(iv) : pcToNote(m % 12, useFlats);
        map.set(m, { role: iv === 0 ? "root" : "tone", label: lbl });
      }
    }
    return _renderPianoKeyboardSvg(map, opts);
  }

  function _solveFrettedChordVoicings(symbol, inst) {
    const info = _resolveChordPcs(symbol);
    const wanted = new Set(info.pcs);
    const strings = inst.strings;
    const nStr = strings.length;
    const results = [];
    // Try 3 fret windows: open (0..4), mid (3..7), high (5..9)
    for (const winStart of [0, 3, 5]) {
      const frets = [];
      let matched = new Set();
      for (let s = 0; s < nStr; s++) {
        let bestF = -1;
        // Prefer open string if winStart === 0 and note belongs to chord
        if (winStart === 0 && wanted.has(strings[s] % 12)) {
          bestF = 0;
        } else {
          for (let f = Math.max(1, winStart); f <= winStart + 4; f++) {
            const pc = (strings[s] + f) % 12;
            if (wanted.has(pc)) {
              // Prefer root on lowest string or missing chord tone
              if (bestF < 0 || (s === 0 && pc === info.rootPc) || (!matched.has(pc) && matched.has((strings[s] + bestF) % 12))) {
                bestF = f;
              }
            }
          }
        }
        frets.push(bestF);
        if (bestF >= 0) matched.add((strings[s] + bestF) % 12);
      }
      if (inst.id === "bass") {
        // For bass: highlight root on lowest playable string + 5th/3rd arpeggio shape
        const rootFrets = strings.map((openM, si) => {
          for (let f = winStart; f <= winStart + 4; f++) {
            const pc = (openM + f) % 12;
            if (si === 0 && pc === (info.bassPc >= 0 ? info.bassPc : info.rootPc)) return f;
            if (si > 0 && wanted.has(pc)) return f;
          }
          return -1;
        });
        const key = rootFrets.join(",");
        if (rootFrets.some((x) => x >= 0) && !results.some((r) => r.f.join(",") === key)) {
          results.push({ f: rootFrets, label: winStart === 0 ? "Posición Abierta" : `Traste ${winStart}` });
        }
      } else {
        const key = frets.join(",");
        if (matched.size >= Math.min(2, wanted.size) && !results.some((r) => r.f.join(",") === key)) {
          results.push({ f: frets, label: winStart === 0 ? "Posición Abierta" : `Traste ${winStart}` });
        }
      }
    }
    return results.length ? results : [{ f: strings.map(() => 0), label: "Base" }];
  }

  function _renderGenericFrettedChordSvg(symbol, inst, voicing, opts = {}) {
    const nStr = inst.strings.length;
    const frets = voicing.f;
    const p = parseChord(symbol);
    const rootPc = p ? p.rootPc : 0;
    const posFrets = frets.filter((x) => x > 0);
    const minF = posFrets.length ? Math.min(...posFrets) : 1;
    const maxF = posFrets.length ? Math.max(...posFrets) : 1;
    const baseFret = maxF <= 4 ? 1 : minF;
    const numFrets = 4;
    const compact = !!opts.compact;
    const w = Number(opts.width) || (compact ? 88 : 148);
    const h = Number(opts.height) || (compact ? 104 : 172);
    const x0 = 26, y0 = 32, gridW = 76, gridH = 84;
    const strGap = gridW / Math.max(1, nStr - 1);
    const fretGap = gridH / numFrets;

    let svg = `<svg viewBox="0 0 128 144" width="${w}" height="${h}" style="display:block;margin:0 auto;">`;
    // Nut or fret indicator
    if (baseFret === 1) {
      svg += `<rect x="${x0}" y="${y0 - 3}" width="${gridW}" height="4" rx="1.5" fill="var(--fg)"/>`;
    } else {
      svg += `<text x="${x0 - 8}" y="${y0 + fretGap * 0.55}" text-anchor="end" font-family="ui-monospace, monospace" font-size="10" font-weight="800" fill="var(--accent)">${baseFret}fr</text>`;
    }
    // Grid lines
    for (let f = 0; f <= numFrets; f++) {
      const y = y0 + f * fretGap;
      svg += `<line x1="${x0}" y1="${y}" x2="${x0 + gridW}" y2="${y}" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>`;
    }
    for (let s = 0; s < nStr; s++) {
      const x = x0 + s * strGap;
      svg += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + gridH}" stroke="rgba(255,255,255,0.34)" stroke-width="${1.2 + (nStr - 1 - s) * 0.25}"/>`;
      svg += `<text x="${x}" y="${y0 + gridH + 14}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9" fill="var(--muted)">${inst.labels[s] || ""}</text>`;
      const fr = frets[s];
      if (fr < 0) {
        svg += `<text x="${x}" y="${y0 - 9}" text-anchor="middle" font-size="11" font-weight="800" fill="var(--muted)">×</text>`;
      } else if (fr === 0) {
        const isR = (inst.strings[s] % 12) === rootPc;
        svg += `<circle cx="${x}" cy="${y0 - 12}" r="4.5" fill="none" stroke="${isR ? "#ef4444" : "var(--fg)"}" stroke-width="1.6"/>`;
      } else {
        const rel = fr - baseFret + 0.5;
        const cy = y0 + rel * fretGap;
        const midi = inst.strings[s] + fr;
        const isR = (midi % 12) === rootPc;
        svg += `<g class="ls-pkey" data-midi="${midi}" style="cursor:pointer;">
          <circle cx="${x}" cy="${cy}" r="7.5" fill="${isR ? "#ef4444" : "#f59e0b"}"/>
          <text x="${x}" y="${cy + 3}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="7.5" font-weight="900" fill="#111">${pcToNote(midi % 12, false)}</text>
        </g>`;
      }
    }
    svg += `</svg>`;
    return svg;
  }

  function getInstrumentChordVoicings(symbol, instId = "guitar") {
    if (instId === "guitar") return getChordVoicings(symbol);
    if (instId === "piano") {
      return [
        { idx: 0, label: "Fundamental" },
        { idx: 1, label: "1ª Inversión" },
        { idx: 2, label: "2ª Inversión" },
      ];
    }
    const inst = MUSIC_INSTRUMENTS.find((x) => x.id === instId) || MUSIC_INSTRUMENTS[0];
    return _solveFrettedChordVoicings(symbol, inst);
  }

  function renderInstrumentChordSvg(symbol, instId = "guitar", voicingIdx = 0, opts = {}) {
    if (instId === "guitar") return renderChordSvg(symbol, voicingIdx, opts);
    if (instId === "piano") return renderPianoChordSvg(symbol, Number(voicingIdx) || 0, opts);
    const inst = MUSIC_INSTRUMENTS.find((x) => x.id === instId) || MUSIC_INSTRUMENTS[0];
    const vs = _solveFrettedChordVoicings(symbol, inst);
    const v = vs[voicingIdx] || vs[0];
    return _renderGenericFrettedChordSvg(symbol, inst, v, opts);
  }

  function playInstrumentChord(symbol, instId = "guitar", voicingIdx = 0) {
    if (instId === "guitar") return strumChord(symbol, voicingIdx);
    if (instId === "piano") return playPianoChord(symbol, Number(voicingIdx) || 0);
    const inst = MUSIC_INSTRUMENTS.find((x) => x.id === instId) || MUSIC_INSTRUMENTS[0];
    const vs = _solveFrettedChordVoicings(symbol, inst);
    const v = vs[voicingIdx] || vs[0];
    if (!v) return;
    const timbre = inst.id === "bass" ? "bass" : (inst.id === "ukulele" || inst.id === "charango" ? "ukulele" : "guitar");
    let delay = 0;
    v.f.forEach((fr, si) => {
      if (fr < 0) return;
      playNoteMidi(inst.strings[si] + fr, timbre, delay, timbre === "bass" ? 0.9 : 1.3);
      delay += timbre === "bass" ? 0.14 : 0.038;
    });
  }

  function renderInstrumentScaleSvg(rootPc, scaleId, instId = "guitar", opts = {}) {
    if (typeof rootPc === "string") {
      const pc = noteToPc(rootPc);
      rootPc = pc >= 0 ? pc : 0;
    }
    if (instId === "piano") return renderPianoScaleSvg(rootPc, scaleId, opts);
    if (instId === "guitar") return renderScaleFretboardSvg(rootPc, scaleId, opts);

    // Custom fretted fretboard for Bass (4c), Ukulele (4c), Charango (5c)
    const inst = MUSIC_INSTRUMENTS.find((x) => x.id === instId) || MUSIC_INSTRUMENTS[2];
    const def = getScaleDef(scaleId);
    const useFlats = !!opts.useFlats;
    const showIntervals = !!opts.showIntervals;
    const boxIdx = Number(opts.boxIdx || 0);
    const startFret = boxIdx > 0 ? Math.max(0, (boxIdx - 1) * 3) : 0;
    const endFret = boxIdx > 0 ? Math.min(12, startFret + 4) : 12;
    const showOpen = startFret === 0;
    const numFrets = endFret - (showOpen ? 1 : startFret) + 1;

    const mapIv = new Map();
    def.ints.forEach((iv, i) => mapIv.set(iv, def.labels[i]));

    const nStr = inst.strings.length;
    const leftPad = 36, rightPad = 14, topPad = 24, botPad = 22;
    const fretW = boxIdx === 0 ? 44 : 58;
    const strH = 28;
    const totalW = leftPad + numFrets * fretW + rightPad;
    const totalH = topPad + (nStr - 1) * strH + botPad;

    let svg = `<svg viewBox="0 0 ${totalW} ${totalH}" style="width:100%;min-width:${Math.min(540, totalW)}px;height:auto;display:block;">`;
    svg += `<rect x="${leftPad}" y="${topPad - 8}" width="${numFrets * fretW}" height="${(nStr - 1) * strH + 16}" rx="6" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.12)"/>`;
    for (let c = 0; c <= numFrets; c++) {
      const x = leftPad + c * fretW;
      const isNut = showOpen && c === 0;
      svg += `<line x1="${x}" y1="${topPad - 6}" x2="${x}" y2="${topPad + (nStr - 1) * strH + 6}" stroke="${isNut ? "var(--fg)" : "rgba(255,255,255,0.22)"}" stroke-width="${isNut ? 3.2 : 1.2}"/>`;
      if (c > 0) {
        const fNum = (showOpen ? 0 : startFret - 1) + c;
        svg += `<text x="${x - fretW / 2}" y="${totalH - 5}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="9.5" fill="var(--muted)">${fNum}</text>`;
      }
    }
    // Render high string at top, low string at bottom (standard TAB orientation!)
    for (let row = 0; row < nStr; row++) {
      const sIdx = nStr - 1 - row;
      const y = topPad + row * strH;
      const openM = inst.strings[sIdx];
      svg += `<line x1="${leftPad}" y1="${y}" x2="${leftPad + numFrets * fretW}" y2="${y}" stroke="rgba(255,255,255,0.34)" stroke-width="${1.2 + row * 0.3}"/>`;
      svg += `<text x="12" y="${y + 3.5}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="10.5" font-weight="800" fill="var(--muted)">${inst.labels[sIdx]}</text>`;
      for (let f = startFret; f <= endFret; f++) {
        const midi = openM + f;
        const iv = ((midi % 12) - rootPc + 12) % 12;
        if (!mapIv.has(iv)) continue;
        const cx = f === 0 ? (leftPad - 12) : (leftPad + (f - (showOpen ? 1 : startFret) + 0.5) * fretW);
        const isR = iv === 0;
        const lbl = showIntervals ? mapIv.get(iv) : pcToNote(midi % 12, useFlats);
        svg += `<g class="ls-pkey" data-midi="${midi}" style="cursor:pointer;">
          <circle cx="${cx}" cy="${y}" r="${isR ? 10.5 : 9}" fill="${isR ? "#ef4444" : "#f59e0b"}" stroke="#08090e" stroke-width="1.2"/>
          <text x="${cx}" y="${y + 3.3}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="8.5" font-weight="900" fill="#111">${escHtml(lbl)}</text>
        </g>`;
      }
    }
    svg += `</svg>`;
    return svg;
  }

  function playInstrumentScale(rootPc, scaleId, instId = "guitar") {
    if (typeof rootPc === "string") {
      const pc = noteToPc(rootPc);
      rootPc = pc >= 0 ? pc : 0;
    }
    const def = getScaleDef(scaleId);
    const baseMidi = instId === "bass" ? (36 + rootPc) : (instId === "ukulele" || instId === "charango" ? (60 + rootPc) : (48 + rootPc));
    const timbre = instId === "piano" ? "piano" : (instId === "bass" ? "bass" : (instId === "ukulele" || instId === "charango" ? "ukulele" : "guitar"));
    const steps = [...def.ints, 12];
    steps.forEach((iv, i) => playNoteMidi(baseMidi + iv, timbre, i * 0.21, 0.55));
  }

  return {
    SHARPS, FLATS, DICT_ROOTS, DICT_QUALITIES, TUNINGS, STRUM_PATTERNS, SCALE_DEFS, CIRCLE_OF_FIFTHS, TUNER_INSTRUMENTS, TUNER_MODES,
    MUSIC_INSTRUMENTS, CERTIFIED_CHORD_DOMAINS, cleanAndAlignChords, analyzeSongQuality,
    playNoteMidi, renderPianoChordSvg, renderPianoScaleSvg, playPianoChord,
    getInstrumentChordVoicings, renderInstrumentChordSvg, playInstrumentChord, renderInstrumentScaleSvg, playInstrumentScale,
    getTuning, getScaleDef, parseStrumTokens, formatDuration, parseDuration,
    isChordToken, parseChord, transposeChord, simplifyChord, shouldUseFlats, suggestBestCapo,
    replaceChordOccurrence, transposeSongBody,
    extractChordProMeta, detectKeyFromText, renderSongHtml, exportChordPro,
    getChordVoicings, searchChordVoicings, getChordTheory, renderChordSvg, strumChord, playMetronomeClick,
    analyzeSongScales, getScaleBoxRange, renderScaleFretboardSvg, playScaleAudio,
    findCofIndexByRoot, getKeyDegrees, renderCircleOfFifthsSvg, playChordProgression,
    getTunerMode, getTunerInstrumentForMode, midiToFreq, midiToNoteLabel, freqToPitchInfo, detectPitchYin, playReferenceTone,
  };
})();
