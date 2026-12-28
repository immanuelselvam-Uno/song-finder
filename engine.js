// Song matching, chord-chart parsing and transposing. No page code in here.
const Engine = (() => {
  /* ---------- sound-alike folding ----------
     Tamil script and any English-letter spelling of it end up as the same short code,
     so "aarathanai", "arathanai", "aradhanai" and "ஆராதனை" all match. */
  const CONS = { க:'k',ங:'n',ச:'s',ஜ:'s',ஞ:'n',ட:'t',ண:'n',த:'t',ந:'n',ன:'n',ப:'p',ம:'m',ய:'y',ர:'r',ல:'l',வ:'v',ழ:'l',ள:'l',ற:'r',ஷ:'s',ஸ:'s',ஹ:'h',ஶ:'s' };
  const VOW = { அ:'a',ஆ:'a',இ:'i',ஈ:'i',உ:'u',ஊ:'u',எ:'i',ஏ:'i',ஐ:'I',ஒ:'u',ஓ:'u',ஔ:'u' };
  const SIGN = { 'ா':'a','ி':'i','ீ':'i','ு':'u','ூ':'u','ெ':'i','ே':'i','ை':'I','ொ':'u','ோ':'u','ௌ':'u' };
  function fromTamil(s) {
    s = s.normalize('NFC').replace(/ற்ற/g, 'ட்ற');       // sounds like "tr"
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i], n = s[i + 1];
      if (CONS[c]) {
        out += CONS[c];
        if (n === '்') i++;
        else if (SIGN[n]) { out += SIGN[n]; i++; }
        else out += 'a';
      } else if (VOW[c]) out += VOW[c];
      else if (c !== 'ஃ' && c !== '்') out += c;
    }
    return out;
  }
  function foldWord(w) {
    w = w.toLowerCase();
    if (/[\u0B80-\u0BFF]/.test(w)) w = fromTamil(w);
    w = w.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return w
      .replace(/zh/g, 'l').replace(/sh|ch|x/g, 's').replace(/[td]h/g, 't').replace(/ph|bh|f/g, 'p').replace(/gh|kh|ck|q/g, 'k')
      .replace(/([aeiou])h(?=[aeiou])/g, '$1k').replace(/h/g, '')
      .replace(/[cg]/g, 'k').replace(/d/g, 't').replace(/b/g, 'p').replace(/[jz]/g, 's').replace(/w/g, 'v')
      .replace(/a[iy](?![aeiouI])|ai|e[iy](?![aeiouI])/g, 'I').replace(/au|ow|ou/g, 'u')
      .replace(/e/g, 'i').replace(/o/g, 'u').replace(/I/g, 'i').replace(/y/g, '')
      .replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1').replace(/ntr/g, 'nr');
  }
  const words = s => (s || '').split(/[^\p{L}\p{M}']+/u).map(foldWord).filter(Boolean);
  const fold = s => words(s).join('').replace(/(.)\1+/g, '$1');

  /* ---------- chords ---------- */
  const CH = /^\(?[A-G](?:#|b|♯|♭)?(?:maj|min|dim|aug|sus|add|alt|m|M|no|\+|°|ø|-|[0-9]|#|b|\(|\))*(?:\/[A-G](?:#|b|♯|♭)?m?)?\)?\.*$/;
  const MARK = /^(?:[|\/.\-–—:%*~>]+|\(?x?\d+x?\)?|N\.?C\.?)$/i;
  const isChord = t => CH.test(t);
  function isChordLine(l) {
    const t = l.trim().split(/\s+/).filter(Boolean);
    return t.length > 0 && t.some(isChord) && t.every(x => isChord(x) || MARK.test(x));
  }
  const tokens = l => [...l.matchAll(/\S+/g)].map(m => ({ pos: m.index, t: m[0], c: isChord(m[0]) }));

  /* ---------- parsing: Songlib text, ChordPro, or chords above words ---------- */
  const clean = text => (text || '').replace(/\r\n?/g, '\n').replace(/\t/g, '    ').replace(/\u00a0/g, ' ').split('\n');
  function kind(lines) {
    const inline = l => [...l.matchAll(/\[([^\]]+)\]/g)].filter(m => isChord(m[1])).length > 0 && !/^\s*\[[^\]]+\]\s*$/.test(l);
    return { pro: lines.some(l => /^\s*\{[^}]*\}\s*$/.test(l)) || lines.some(inline), dot: lines.some(l => /^\./.test(l) && isChordLine(l.slice(1))) };
  }
  /* Songs copied from a web page often come as a table: a row of chords, then a row of words, split by tabs.
     Each chord goes back above the words it sat over. */
  const alt = t => t.replace(/^([A-G][^\s()]*)\([A-G][^\s()]*\)$/, (m, a) => isChord(a) ? a : m);   // F#m(A): keep the first
  function tidy(text) {
    const L = (text || '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').split('\n'), out = []; let key = '';
    const chords = l => { const c = l.split('\t').map(x => alt(x.trim())); return c.some(isChord) && c.every(x => !x || x.split(/\s+/).every(y => isChord(alt(y)) || MARK.test(y))) ? c : null; };
    for (let i = 0; i < L.length; i++) {
      const k = L[i].match(/^\s*key\s*:\s*([A-G][#b♯♭]?m?)\s*$/i); if (k) { key = key || k[1]; continue; }
      if (/^\s*(current key\s*:|transpose\s*[:–+-]|play in original tune)/i.test(L[i])) continue;
      const c = chords(L[i]), n = L[i + 1];
      if (c && n != null && /^\s*current key\s*:/i.test(n)) { i++; continue; }
      if (!c || !/\t/.test(L[i]) || n == null || !n.trim() || chords(n)) { out.push(L[i].replace(/\s*\t\s*/g, ' ').replace(/\s+$/, '')); continue; }
      const w = n.split('\t').map(x => x.trim()); let a = '', b = '';
      while (c.length < w.length) c.unshift(''); while (w.length < c.length) w.unshift('');   // browsers leave out an empty first box
      for (let j = 0; j < Math.max(c.length, w.length); j++) {
        const x = c[j] || '', y = w[j] || '', at = Math.max(b ? b.length + 1 : 0, x && a ? a.length + 1 : 0);
        if (x) a = a.padEnd(at) + x; if (y) b = b.padEnd(x ? at : b ? b.length + 1 : 0) + y;
      }
      out.push(a, b); i++;
    }
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, ''), key };
  }
  function parse(text) {
    const lines = clean(text), { pro, dot } = kind(lines);
    const meta = {}, secs = [];
    let cur = null, pend = null;
    const sec = name => { cur = { name, rows: [] }; secs.push(cur); };
    const row = r => { if (!cur) sec(''); cur.rows.push(r); };
    const flush = () => { if (pend != null) { row({ chords: tokens(pend), text: '', solo: pend }); pend = null; } };
    for (let l of lines) {
      const d = pro && l.match(/^\s*\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}\s*$/i);
      if (d) {
        flush();
        const k = d[1].toLowerCase(), v = d[2] || '';
        if (k === 'title' || k === 't') meta.title = v;
        else if (k === 'key') meta.key = v;
        else if (k === 'artist' || k === 'subtitle' || k === 'st') meta.artist = meta.artist || v;
        else if (/^(soc|start_of_chorus)$/.test(k)) sec(v || 'Chorus');
        else if (/^(sov|start_of_verse)$/.test(k)) sec(v || 'Verse');
        else if (/^(sob|start_of_bridge)$/.test(k)) sec(v || 'Bridge');
        else if (/^(c|comment|ci|cb)$/.test(k) && v) sec(v);
        else if (/^(eoc|eov|eob|end_of_\w+)$/.test(k)) cur = null;
        continue;
      }
      const h = l.match(/^\s*\[([^\]]+)\]\s*$/) || l.match(/^\s*((?:pre[- ]?chorus|chorus|verse|bridge|intro|outro|tag|ending|end|interlude|refrain|pallavi|anupallavi|charanam|saranam)[\s:.-]*\d*)\s*:?\s*$/i);
      if (h && !(pro && isChord(h[1]))) { flush(); sec(h[1].trim().replace(/\s*:\s*/g, ' ').trim()); continue; }
      if (!l.trim()) { flush(); continue; }
      if (pro && /\[[^\]]+\]/.test(l)) {
        flush();
        let t = '', last = 0; const cs = [];
        for (const m of l.matchAll(/\[([^\]]+)\]/g)) { t += l.slice(last, m.index); cs.push({ pos: t.length, t: m[1], c: isChord(m[1]) }); last = m.index + m[0].length; }
        row({ chords: cs, text: t + l.slice(last) }); continue;
      }
      if (dot ? /^\./.test(l) : isChordLine(l)) { flush(); pend = dot ? l.slice(1) : l; continue; }
      const t = (dot && l[0] === ' ' ? l.slice(1) : l).replace(/\s+$/, '');
      if (pend != null) { row({ chords: tokens(pend), text: t }); pend = null; }
      else row({ chords: [], text: t });
    }
    flush();
    return { meta, secs: secs.filter(s => s.rows.length) };
  }
  const lyricLines = p => p.secs.flatMap(s => s.rows.map(r => r.text.trim())).filter(t => /\p{L}{2}/u.test(t));

  /* ---------- transposing ---------- */
  const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const SH = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'], FL = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const pc = n => (N[n[0]] + (/[#♯]/.test(n[1] || '') ? 1 : /[b♭]/.test(n[1] || '') ? 11 : 0)) % 12;
  // how the band names chords: Bb not A#, Db not C#, Eb not D#, Ab not G#, but F# not Gb. C#m and G#m stay as they are everywhere in the library
  const MAJ = ['C','Db','D','Eb','E','F','F#','G','Ab','A','Bb','B'], MIN = ['Cm','C#m','Dm','Ebm','Em','Fm','F#m','Gm','G#m','Am','Bbm','Bm'].map(x => x.slice(0, -1));
  const isMinor = rest => /^(?:m(?!aj)|min|dim|°|ø|-)/.test(rest);
  const simple = c => c.replace(/^(\(?)([A-G][#b♯♭]?)([^/).]*).*?(\)?)(\.*)$/, (_, o, n, rest, z, dots) => { const m = isMinor(rest); return o + (m ? MIN : MAJ)[pc(n)] + (m ? 'm' : '') + (o && z ? z : '') + dots; });
  // plain major and minor chords only, each one staying above the same word
  function simplify(text) {
    const { pro, dot } = kind(clean(text)); let n = 0;
    const one = t => { const s = simple(t); if (s !== t) n++; return s; };
    const out = clean(text).map(l => {
      if (/^\s*\{\s*key\s*:/i.test(l)) return l.replace(/(:\s*)([A-G][#b♯♭]?m?)(?=\s*\})/, (_, a, k) => a + one(k));
      if (pro) return /^\s*\[[^\]]+\]\s*$/.test(l) && !isChord(l.trim().slice(1, -1)) ? l : l.replace(/\[([^\]]+)\]/g, (m, t) => isChord(t) ? '[' + one(t) + ']' : m);
      if (dot ? !/^\./.test(l) : !isChordLine(l)) return l;
      return (dot ? '.' : '') + (dot ? l.slice(1) : l).replace(/\S+/g, t => isChord(t) ? one(t).padEnd(t.length) : t).replace(/\s+$/, '');
    });
    return { text: out.join('\n'), n };
  }
  const FLATKEYS = new Set(['F','Bb','Eb','Ab','Db','Dm','Gm','Cm','Fm','Bbm','Ebm']);
  function moveKey(key, by) {
    const m = (key || '').match(/^([A-G][#b♯♭]?)(m(?!aj))?/); if (!m) return '';
    const i = (pc(m[1]) + by + 120) % 12, min = m[2] || '';
    if (!by) return m[1] + min;
    return (FLATKEYS.has(FL[i] + min) ? FL[i] : SH[i]) + min;
  }
  function moveChord(c, by, key) {
    if (!by || !isChord(c)) return c;
    const flat = FLATKEYS.has(moveKey(key, by));
    return c.replace(/^(\(?)([A-G][#b♯♭]?)([^/)]*)/, (_, p, n, rest) => p + (isMinor(rest) ? MIN : MAJ)[(pc(n) + by + 120) % 12] + rest)
            .replace(/\/([A-G][#b♯♭]?)/, (_, n) => '/' + (flat ? FL : SH)[(pc(n) + by + 120) % 12]);
  }
  // the key: what the song says, else a Guide row's first chord, else the key its chords fit best
  function keyOf(song, p) {
    const said = moveKey(song.key || p.meta.key || '', 0); if (said) return said;
    const all = p.secs.flatMap(s => s.rows.flatMap(r => r.chords.filter(c => c.c).map(c => c.t.replace(/^\(/, ''))));
    if (!all.length) return '';
    if (/^guide$/i.test(p.secs[0].name)) return moveKey(all[0], 0);
    const cs = all.map(t => { const m = t.match(/^([A-G][#b♯♭]?)(m(?!aj))?/); return { n: m[1], r: pc(m[1]), m: !!m[2] }; });
    const a = cs[0], z = cs[cs.length - 1], FIT = { 0: 0, 2: 1, 4: 1, 5: 0, 7: 0, 9: 1 };
    let best = -1, key = '';
    for (let k = 0; k < 12; k++) {
      let f = 0, maj = 0, min = 0;
      for (const c of cs) { const d = (c.r - k + 12) % 12; if (FIT[d] === +c.m) f++; if (d === 0 && !c.m) maj++; if (d === 9 && c.m) min++; }
      const isMin = min > maj && a.m && a.r === (k + 9) % 12, h = isMin ? (k + 9) % 12 : k, m = isMin ? 'm' : '';
      const s = f / cs.length + (a.r === h && a.m === isMin ? .12 : 0) + (z.r === h && z.m === isMin ? .1 : 0) + .15 * (isMin ? min : maj) / cs.length;
      if (s > best) { best = s; key = (cs.find(c => c.r === h) || {}).n || (FLATKEYS.has(FL[h] + m) ? FL[h] : SH[h]); key += m; }
    }
    return key;
  }

  /* ---------- index and matching ---------- */
  const V = c => c === 'a' || c === 'i' || c === 'u';
  const NEAR = new Set(['nm','mn','lr','rl','lt','tl','pv','vp','rt','tr','ks','sk','st','ts','ln','nl']);
  const sub = (a, b) => a === b ? 0 : V(a) && V(b) ? .35 : NEAR.has(a + b) ? .6 : 1;
  const gap = c => V(c) ? .4 : .9;
  const grams = s => { const g = new Set(); for (let i = 0; i + 3 <= s.length; i++) g.add(s.slice(i, i + 3)); return g; };

  function index(songs) {
    const df = new Map();
    const rows = songs.map(song => {
      const p = parse(song.text), lines = [...new Set(lyricLines(p))];
      const fl = lines.map(fold).filter(Boolean), title = fold(song.title);
      const body = [title, ...fl].join('');
      const g = grams(body); for (const x of g) df.set(x, (df.get(x) || 0) + 1);
      return { song, p, lines, fl, title, body, g, artist: fold(song.artist) };
    });
    const idf = x => Math.log(1 + rows.length / (1 + (df.get(x) || 0)));
    return { rows, idf };
  }
  // cheapest place inside `s` to find all of `q`: 0 = perfect, 1 = nothing alike
  function inside(q, s) {
    const n = s.length; let a = new Float32Array(n + 1), b = new Float32Array(n + 1);
    for (let i = 1; i <= q.length; i++) {
      b[0] = a[0] + gap(q[i - 1]);
      for (let j = 1; j <= n; j++) b[j] = Math.min(a[j - 1] + sub(q[i - 1], s[j - 1]), a[j] + gap(q[i - 1]), b[j - 1] + gap(s[j - 1]));
      [a, b] = [b, a];
    }
    let m = Infinity; for (let j = 0; j <= n; j++) if (a[j] < m) m = a[j];
    let full = 0; for (const c of q) full += gap(c);
    return Math.min(1, m / full);
  }
  // best matching stretch of q against s (rest of q may be noise)
  function stretch(q, s) {
    const n = s.length; let a = new Float32Array(n + 1), b = new Float32Array(n + 1), best = 0;
    for (let i = 1; i <= q.length; i++) {
      b[0] = 0;
      for (let j = 1; j <= n; j++) {
        const c = sub(q[i - 1], s[j - 1]);
        const d = a[j - 1] + (c === 0 ? 1 : c < .5 ? .1 : c < 1 ? -.4 : -1);
        const v = Math.max(0, d, a[j] - gap(q[i - 1]) * .9, b[j - 1] - gap(s[j - 1]) * .9);
        b[j] = v; if (v > best) best = v;
      }
      [a, b] = [b, a];
    }
    return best;
  }
  function bestLine(r, q) {
    let bi = 0, bs = -1;
    r.fl.forEach((f, i) => { const v = stretch(q, f); if (v > bs) { bs = v; bi = i; } });
    return r.lines[bi] || '';
  }
  // typed search: a title, any line, or a few remembered words
  function search(ix, text, max = 30) {
    const ws = words(text), q = fold(text);
    if (!q) return [];
    const out = [], qg = [...grams(q)];
    // on a big library only the 120 songs sharing the most letter groups get the slow comparison
    const hit = ix.rows.map(r => { let t = 0; for (const x of qg) if (r.g.has(x)) t++; return t; });
    const cut = ix.rows.length > 120 ? [...hit].sort((a, b) => b - a)[119] : 0;
    ix.rows.forEach((r, i) => {
      let s = 0;
      if (r.title.startsWith(q)) s = 1.3;
      else if (r.title.includes(q)) s = 1.2;
      else if (r.fl.some(f => f.startsWith(q))) s = 1.1;
      else if (r.body.includes(q)) s = 1;
      else if (q.length > 3 && hit[i] >= cut) {
        s = 1 - inside(q, r.body);
        if (ws.length > 1) {
          let t = 0, w = 0; for (const x of ws) { const L = x.length; w += L; t += L * (r.body.includes(x) ? 1 : L > 3 ? Math.max(0, 1 - inside(x, r.body) * 1.3) : 0); }
          s = Math.max(s, t / w * .93);
        }
        if (s < .76) s = 0;
      }
      if (!s && q.length > 2 && r.artist.includes(q)) s = .95;
      if (s) out.push({ r, s });
    });
    out.sort((x, y) => y.s - x.s || x.r.song.title.localeCompare(y.r.song.title));
    const top = out[0]?.s || 0;
    return out.filter(o => o.s > top - .3).slice(0, max).map(o => ({ song: o.r.song, score: o.s, line: bestLine(o.r, q) }));
  }
  // live singing: long, messy text where only some of the words are right
  function listen(ix, text) {
    const q = fold(text);
    if (q.length < 8 || !ix.rows.length) return [];
    const qg = [...grams(q)];
    let c = ix.rows.map(r => { let t = 0; for (const x of qg) if (r.g.has(x)) t += ix.idf(x); return { r, t }; });
    c.sort((a, b) => b.t - a.t);
    c = c.slice(0, 50);
    for (const o of c) { o.a = stretch(q, o.r.body); }
    const tm = Math.max(1e-6, c[0].t), am = Math.max(1e-6, ...c.map(o => o.a));
    for (const o of c) o.s = .5 * o.t / tm + .5 * o.a / am;
    c.sort((a, b) => b.s - a.s);
    const lead = c[0].s - (c[1]?.s || 0);
    const strong = c[0].a >= 11 && (lead >= .14 || (c.length === 1 && c[0].a / q.length > .5));
    return c.slice(0, 3).filter((o, i) => o.a >= 6 && o.s > .45).map((o, i) => ({ song: o.r.song, score: o.s, strong: i === 0 && strong, line: bestLine(o.r, q) }));
  }
  return { simplify, tidy, fold, words, parse, lyricLines, isChord, isChordLine, moveKey, moveChord, keyOf, index, search, listen };
})();
if (typeof module !== 'undefined') module.exports = Engine;
