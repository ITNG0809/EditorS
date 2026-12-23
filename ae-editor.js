/* =====================================================================
   ae-editor.js — アニメーションエディター(After Effects風・2D)
   ・既存のプログラミング(PRG)・コスチューム・音・作曲エディターからは完全に独立した新規モジュール
   ・タイムライン+キーフレーム中心。Canvas 2D で描画(エンジン部 / 画面部 / 書き出し部に分離)
   ・プロジェクトは独自形式 .esanim(JSON。素材はデータURLで同梱するので持ち運べる)
   ・開き方: メニューバーの「アニメーション」、またはほかのエディターの切り替えボタン(PaintNav)
   ・window.PaintAE = { open, close, state }
   未実装の機能は「ヘルプ → 実装状況」に正直に書いてある(ダミーのボタンは置いていない)
   ===================================================================== */
(function (global) {
  'use strict';
  const FORMAT = 'esanim', VER = 1;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = () => Math.random().toString(36).slice(2, 7);
  const nid = p => p + Date.now().toString(36).slice(-4) + rnd();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v, d) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : d);
  const fmt = v => (Math.round(v * 100) / 100).toString();

  /* ============================ 1. データモデル ============================ */
  // 変換プロパティ: [key,ラベル,初期値,step,min,max]
  const PROPS = [['x', '位置 X', 0, 1], ['y', '位置 Y', 0, 1], ['ax', 'アンカー X', 0, 1], ['ay', 'アンカー Y', 0, 1],
    ['sx', '拡大率 X(%)', 100, 1], ['sy', '拡大率 Y(%)', 100, 1], ['rot', '回転(度)', 0, 1], ['op', '不透明度(%)', 100, 1, 0, 100]];
  const TEXTP = [['size', '文字サイズ', 64, 1, 1, 2000], ['spacing', '文字間隔', 0, .5, -50, 500]];
  const FX = {
    blur: { n: 'ぼかし', p: [['r', '半径(px)', 5, .5, 0, 200]] },
    bc: { n: '明るさ・コントラスト', p: [['b', '明るさ(%)', 100, 1, 0, 400], ['c', 'コントラスト(%)', 100, 1, 0, 400]] },
    hs: { n: '色相・彩度', p: [['h', '色相(度)', 0, 1, -360, 360], ['s', '彩度(%)', 100, 1, 0, 500]] },
    shadow: { n: 'ドロップシャドウ', p: [['dx', '距離 X', 6, 1], ['dy', '距離 Y', 6, 1], ['r', 'ぼかし', 6, .5, 0, 100], ['a', '濃さ(%)', 60, 1, 0, 100]], color: '#000000' },
    shake: { n: '画面揺れ', p: [['amp', '強さ(px)', 8, .5, 0, 500], ['hz', '速さ(回/秒)', 12, .5, 0, 60]] }
  };
  const BLENDS = [['normal', '通常', 'source-over'], ['add', '加算', 'lighter'], ['multiply', '乗算', 'multiply'], ['screen', 'スクリーン', 'screen'],
    ['overlay', 'オーバーレイ', 'overlay'], ['darken', '比較(暗)', 'darken'], ['lighten', '比較(明)', 'lighten'], ['difference', '差の絶対値', 'difference']];
  const PRESETS = [['1920×1080 (HD)', 1920, 1080], ['1280×720 (HD)', 1280, 720], ['1080×1920 (縦)', 1080, 1920], ['1080×1080 (正方形)', 1080, 1080]];
  const FONTS = ['sans-serif', 'serif', 'monospace', 'cursive', '"Hiragino Sans","Noto Sans JP",sans-serif', '"Yu Mincho","Noto Serif JP",serif', 'Impact,sans-serif'];
  window.AE_FONTS = FONTS; // Fontエディターや追加したフォントもここに入る
  const SHAPES = { rect: '長方形', ellipse: '楕円', polygon: '多角形', star: '星' };
  const LTYPE = { image: '画像', svg: 'SVG', text: 'テキスト', shape: 'シェイプ', solid: '平面', null: 'ヌル', comp: 'コンポジション', sprite: 'スプライト' };
  const LCOL = { image: '#58a6ff', svg: '#58d6a5', text: '#ffd166', shape: '#ff8fa3', solid: '#c792ea', null: '#9aa3b8', comp: '#ff9f43', sprite: '#4dd0e1' };

  let P = null; // 現在のプロジェクト {name, comps[], assets[]}
  const newComp = (name, w, h, fps, dur, bg) => ({ id: nid('c'), name: name || 'コンポ 1', w: w || 1920, h: h || 1080, fps: fps || 30, dur: dur || 10, bg: bg || '#000000', layers: [] });
  const newProject = () => { const c = newComp('コンポ 1'); return { name: 'ムービー', comps: [c], assets: [] }; };
  const compOf = id => P.comps.find(c => c.id === id);
  const assetOf = id => P.assets.find(a => a.id === id);
  const hasFx = (L, k) => k.startsWith('fx.');

  function mkLayer(comp, type, extra) {
    const L = Object.assign({ id: nid('l'), name: LTYPE[type] || type, type, in: 0, out: comp.dur, vis: true, lock: false, parent: null, blend: 'normal', p: {}, fx: [] }, extra || {});
    PROPS.forEach(([k, , d]) => { L.p[k] = { v: d, k: [] }; });
    return L;
  }
  const gp = (L, k, def) => (L.p[k] || (L.p[k] = { v: def, k: [] }));

  /* ============================ 2. 補間エンジン ============================ */
  function bez(x1, y1, x2, y2, x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 10; i++) {
      const u = 1 - t, cx = 3 * x1 * t * u * u + 3 * x2 * t * t * u + t * t * t;
      const d = 3 * x1 * u * u + 6 * (x2 - x1) * u * t + 3 * (1 - x2) * t * t;
      if (Math.abs(cx - x) < 1e-6 || Math.abs(d) < 1e-7) break;
      t = clamp(t - (cx - x) / d, 0, 1);
    }
    const u = 1 - t; return 3 * y1 * t * u * u + 3 * y2 * t * t * u + t * t * t;
  }
  const EASE = { in: [.42, 0, 1, 1], out: [0, 0, .58, 1], inout: [.42, 0, .58, 1] };
  const INTERP = [['linear', 'リニア'], ['in', 'イーズイン'], ['out', 'イーズアウト'], ['inout', 'イーズイン・アウト'], ['bezier', 'ベジェ'], ['hold', 'ホールド']];
  const keyB = a => a.i === 'bezier' ? (a.b || [.25, .1, .25, 1]) : EASE[a.i] || [0, 0, 1, 1];
  /* ---- レイヤーのJavaScript。このブラウザで「実行」を押したコードだけ動かす(読み込んだファイルのコードは勝手に実行しない) ---- */
  const jsOK = new Set((() => { try { return JSON.parse(localStorage.getItem('aeJsTrust')) || []; } catch (e) { return []; } })());
  const jsFn = new Map(), jsErr = new Map(); let jsBusy = false;
  const JSKEYS = ['x', 'y', 'ax', 'ay', 'sx', 'sy', 'rot', 'op', 'size', 'spacing'];
  const rand = n => { const v = Math.sin((+n || 0) * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  function runJS(L, t) {
    if (!L.js || jsBusy || !jsOK.has(L.js)) return null;
    jsBusy = true;
    try {
      const c = P.comps.find(q => q.layers.some(l => l.id === L.id)) || P.comps[0], me = {};
      JSKEYS.forEach(k => { me[k] = pv(L, k, t, k === 'sx' || k === 'sy' || k === 'op' ? 100 : k === 'size' ? 64 : 0); });
      let fn = jsFn.get(L.js); if (!fn) { fn = new Function('me', 't', 'f', 'fps', 'W', 'H', 'rand', '"use strict";\n' + L.js); jsFn.set(L.js, fn); }
      fn(me, t, Math.round(t * c.fps), c.fps, c.w, c.h, rand); jsErr.delete(L.id); return me;
    } catch (e) { jsErr.set(L.id, e.message); return null; } finally { jsBusy = false; }
  }
  function trustJS(code) { jsOK.add(code); try { localStorage.setItem('aeJsTrust', JSON.stringify([...jsOK].slice(-200))); } catch (e) {} }
  function pv(L, k, t, def) {
    if (L.js && !jsBusy && JSKEYS.includes(k)) { const me = runJS(L, t); if (me && Number.isFinite(me[k])) return me[k]; }
    if (k === 'cos' && L.type === 'sprite') return cosIndexAt(L, t);
    const p = L.p[k]; if (!p) return def;
    const ks = p.k; if (!ks.length) return p.v;
    if (t <= ks[0].t) return ks[0].v;
    const n = ks.length - 1; if (t >= ks[n].t) return ks[n].v;
    let i = 0; while (ks[i + 1].t < t) i++;
    const a = ks[i], b = ks[i + 1];
    if (a.i === 'hold') return a.v;
    const u = (t - a.t) / (b.t - a.t);
    if (a.i === 'linear' || !a.i) return a.v + (b.v - a.v) * u;
    const e = keyB(a); return a.v + (b.v - a.v) * bez(e[0], e[1], e[2], e[3], u);
  }
  const sortKeys = p => p.k.sort((a, b) => a.t - b.t);
  function putKey(L, k, t, v, def, fps) {
    const p = gp(L, k, def); const ft = fps ? Math.round(t * fps) / fps : t;
    let key = p.k.find(q => Math.abs(q.t - ft) < 1e-6);
    if (key) key.v = v; else { key = { t: ft, v, i: 'linear' }; p.k.push(key); sortKeys(p); }
    if (k === 'cos') cosKeyFix(L, key);
    return key;
  }

  /* ---- スプライトのコスチューム切り替え ----
     スプライト・コスチュームのデータは既存のコスチュームエディター(グローバルの SPS)を「読み取り専用」で参照するだけ。
     コピーも書き換えもしない。レイヤーには「どのスプライトか(L.spr)」と、キーフレーム(L.p.cos.k: {t, v=番号, cn=名前, i:'hold'})だけを持つ。
     コスチュームは名前で探し(並べ替えに強い)、見つからなければ番号で探す。 */
  const spAll = () => { try { if (typeof spSave === 'function') spSave(); } catch (e) {} return typeof SPS !== 'undefined' && Array.isArray(SPS) ? SPS : []; };
  const spOf = L => { if (!L.spr) return null; return spAll().find(s => !!s.stage === !!L.spr.st && (s.stage || s.n === L.spr.n)) || null; };
  function cosFind(sp, v, cn) {
    const cs = sp && sp.cs; if (!cs || !cs.length) return null;
    if (cn != null) { const h = []; cs.forEach((c, i) => { if (c.n === cn) h.push(i); }); if (h.length) return h.includes(v) ? v : h[0]; }
    const i = Math.round(v); return i >= 0 && i < cs.length ? i : -1;
  }
  function cosRef(L, t) {
    const p = L.p.cos; if (!p) return { v: 0, cn: L.cn };
    const ks = p.k; if (!ks.length) return { v: p.v, cn: L.cn };
    let k = ks[0]; for (let i = 0; i < ks.length; i++) { if (ks[i].t <= t + 1e-9) k = ks[i]; else break; } return { v: k.v, cn: k.cn };
  }
  function cosIndexAt(L, t) { const r = cosRef(L, t), i = cosFind(spOf(L), r.v, r.cn); return i == null || i < 0 ? r.v : i; }
  function cosAt(L, t) { const sp = spOf(L); if (!sp) return null; const r = cosRef(L, t), i = cosFind(sp, r.v, r.cn); return i == null || i < 0 ? null : sp.cs[i]; }
  function cosKeyFix(L, key) { key.i = 'hold'; const sp = spOf(L), c = sp && sp.cs && sp.cs[Math.round(key.v)]; if (c) key.cn = c.n; }
  let SPC = new WeakMap(), pendT = 0;
  let AEPX = 0; // 高解像度にしたベクター画像の合計ピクセル(増えすぎ防止)
  const clearCos = () => { SPC = new WeakMap(); AEPX = 0; };
  function cosEntry(c) {
    let e = SPC.get(c); if (e) return e;
    const R = (typeof RS === 'function' ? RS(c) : 1) || 1; let bb = null; try { bb = thumbBox(c); } catch (err) {}
    const empty = !bb; if (bb && c.k === 'b') bb = bb.map(v => v / R);
    if (!bb) bb = [c.cx / R - 12, c.cy / R - 12, c.cx / R + 12, c.cy / R + 12];
    const x0 = bb[0] - 1, y0 = bb[1] - 1, x1 = bb[2] + 1, y1 = bb[3] + 1;
    e = { R, empty, x0, y0, w: x1 - x0, h: y1 - y0, cx: c.cx / R - x0, cy: c.cy / R - y0, cv: null, S: 0 };
    if (c.k === 'v' && c.sh.some(s => s.t === 'img' && !s.hid && !(s.im && s.im.complete))) { if (!pendT) pendT = setTimeout(() => { pendT = 0; onAssetLoad(); }, 300); } else SPC.set(c, e);
    return e;
  }
  function cosRaster(e, c, need) {
    if (e.cv && (c.k === 'b' || e.S >= Math.min(need, e.smax) - 1e-6)) return e.cv;
    let smax = 1; while (smax < 64 && e.w * smax * 2 <= 4096 && e.h * smax * 2 <= 4096 && e.w * e.h * smax * smax * 4 <= 8388608) smax *= 2; e.smax = smax;
    let S = e.R; if (c.k !== 'b') { S = 1; while (S < need && S < smax) S *= 2; }
    const prev = e.cv ? e.cv.width * e.cv.height : 0;
    if (c.k !== 'b' && e.cv && AEPX - prev + Math.ceil(e.w * S) * Math.ceil(e.h * S) > 1.2e8) return e.cv; // メモリ上限: 今の絵のまま(足りない分は直接描画)
    const cv = e.cv && e.S === S ? e.cv : document.createElement('canvas'); cv.width = Math.max(1, Math.ceil(e.w * S)); cv.height = Math.max(1, Math.ceil(e.h * S));
    const x = cv.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cv.width, cv.height);
    if (c.k === 'b') x.setTransform(1, 0, 0, 1, -e.x0 * e.R, -e.y0 * e.R); else x.setTransform(S, 0, 0, S, -e.x0 * S, -e.y0 * S);
    try { dc(x, c); } catch (err) {}
    if (c.k !== 'b') AEPX += cv.width * cv.height - prev;
    e.cv = cv; e.S = S; return cv;
  }
  /* 縮小の高画質化: 1/2ずつ縮めた段階画像(holderごとに保存)+高品質補間。ratio=元の絵の1ドットが画面で何pxか */
  function mipDraw(ctx, src, holder, w, h, ratio, pix) {
    ctx.imageSmoothingEnabled = !(pix && ratio >= 8); /* ビットマップは8倍以上の拡大だけドット表示 */ if (Math.abs(ratio - 1) > 0.02) { try { ctx.imageSmoothingQuality = 'high'; } catch (err) {} }
    const sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height;
    if (ratio < 0.5 && holder && sw > 1 && sh > 1) {
      const L = Math.min(12, Math.floor(Math.log2(1 / ratio)));
      let m = holder.mip; if (!m || m.src !== src) m = holder.mip = { src, lv: [] };
      for (let i = 1; i <= L; i++) {
        if (m.lv[i]) continue; const p = i === 1 ? src : m.lv[i - 1], pw = i === 1 ? sw : p.width, ph = i === 1 ? sh : p.height;
        const b = document.createElement('canvas'); b.width = Math.max(1, Math.ceil(pw / 2)); b.height = Math.max(1, Math.ceil(ph / 2));
        const g = b.getContext('2d'); g.imageSmoothingEnabled = true; try { g.imageSmoothingQuality = 'high'; } catch (err) {} g.drawImage(p, 0, 0, pw, ph, 0, 0, pw / 2, ph / 2); m.lv[i] = b;
      }
      const b = m.lv[L], f = Math.pow(2, L); ctx.drawImage(b, 0, 0, b.width, b.height, 0, 0, w * b.width * f / sw, h * b.height * f / sh); return;
    }
    ctx.drawImage(src, 0, 0, w, h);
  }
  const IMM = new WeakMap(); // 画像 → 縮小用の段階画像
  function cosThumb(cv, c) {
    const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height); if (!c) return;
    try { const e = cosEntry(c); if (e.empty) return; const k = Math.min(cv.width / e.w, cv.height / e.h), src = cosRaster(e, c, 1); x.imageSmoothingEnabled = true; try { x.imageSmoothingQuality = 'high'; } catch (err2) {} x.drawImage(src, (cv.width - e.w * k) / 2, (cv.height - e.h * k) / 2, e.w * k, e.h * k); } catch (err) {}
  }

  /* ============================ 3. 描画エンジン ============================ */
  const IMG = new Map(); // assetId -> HTMLImageElement
  let onAssetLoad = () => {};
  function img(a) {
    if (!a) return null; let i = IMG.get(a.id);
    if (!i) { i = new Image(); i.onload = () => onAssetLoad(); i.src = a.data; IMG.set(a.id, i); }
    return i.complete && i.naturalWidth ? i : null;
  }
  const mctx = document.createElement('canvas').getContext('2d');
  function fontOf(L, size) { return (L.italic ? 'italic ' : '') + (L.bold ? 'bold ' : '') + Math.max(1, size) + 'px ' + (L.font || FONTS[4]); }
  function textLines(L, t) {
    const size = pv(L, 'size', t, 64), sp = pv(L, 'spacing', t, 0), lh = L.lh || 1.2;
    mctx.font = fontOf(L, size); try { mctx.letterSpacing = sp + 'px'; } catch (e) {}
    const lines = String(L.text || '').split('\n'); let w = 1;
    lines.forEach(s => { w = Math.max(w, mctx.measureText(s).width); });
    return { lines, w, h: Math.max(1, lines.length * size * lh), size, sp, lh };
  }
  function lsize(L, t) {
    switch (L.type) {
      case 'image': case 'svg': { const a = assetOf(L.asset); return a ? [a.w || 100, a.h || 100] : [100, 100]; }
      case 'text': { const m = textLines(L, t); return [m.w, m.h]; }
      case 'shape': case 'solid': return [L.w || 100, L.h || 100];
      case 'comp': { const c = compOf(L.comp); return c ? [c.w, c.h] : [100, 100]; }
      case 'sprite': { const c = cosAt(L, t); if (!c) return [100, 100]; const e = cosEntry(c); return [e.w, e.h]; }
      default: return [100, 100];
    }
  }
  function shakeOff(L, t) {
    let ox = 0, oy = 0;
    (L.fx || []).forEach(e => {
      if (e.type !== 'shake' || !e.on) return;
      const amp = pv(L, 'fx.' + e.id + '.amp', t, 8), hz = pv(L, 'fx.' + e.id + '.hz', t, 12), f = Math.floor(t * hz);
      const r = n => { const s = Math.sin(f * 127.1 + n * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
      ox += r(1) * amp; oy += r(2) * amp;
    });
    return [ox, oy];
  }
  function localM(L, t) {
    const [ox, oy] = shakeOff(L, t);
    const x = pv(L, 'x', t, 0) + ox, y = pv(L, 'y', t, 0) + oy; let ax = pv(L, 'ax', t, 0), ay = pv(L, 'ay', t, 0);
    if (L.type === 'sprite') { const c = cosAt(L, t); if (c) { const e = cosEntry(c); ax += e.cx; ay += e.cy; } } // 回転の中心(コスチュームの中心)を、コスチュームが変わっても同じ位置に保つ
    const m = new DOMMatrix(); m.translateSelf(x, y); m.rotateSelf(pv(L, 'rot', t, 0));
    m.scaleSelf(pv(L, 'sx', t, 100) / 100, pv(L, 'sy', t, 100) / 100); m.translateSelf(-ax, -ay); return m;
  }
  function worldM(L, comp, t, memo, depth) {
    memo = memo || new Map(); depth = depth || 0;
    if (memo.has(L.id)) return memo.get(L.id);
    let m = localM(L, t);
    const par = L.parent && depth < 30 ? comp.layers.find(q => q.id === L.parent) : null;
    if (par) m = worldM(par, comp, t, memo, depth + 1).multiply(m);
    memo.set(L.id, m); return m;
  }
  const alive = (L, t) => t >= L.in - 1e-9 && t < L.out - 1e-9;
  function filterOf(L, t) {
    const f = [];
    (L.fx || []).forEach(e => {
      if (!e.on) return; const g = k => pv(L, 'fx.' + e.id + '.' + k, t, (FX[e.type].p.find(q => q[0] === k) || [0, 0, 0])[2]);
      if (e.type === 'blur') f.push('blur(' + Math.max(0, g('r')) + 'px)');
      else if (e.type === 'bc') f.push('brightness(' + g('b') + '%) contrast(' + g('c') + '%)');
      else if (e.type === 'hs') f.push('hue-rotate(' + g('h') + 'deg) saturate(' + g('s') + '%)');
      else if (e.type === 'shadow') {
        const c = e.color || '#000000', r = parseInt(c.slice(1, 3), 16), gg = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
        f.push('drop-shadow(' + g('dx') + 'px ' + g('dy') + 'px ' + Math.max(0, g('r')) + 'px rgba(' + r + ',' + gg + ',' + b + ',' + clamp(g('a') / 100, 0, 1) + '))');
      }
    });
    return f.join(' ') || 'none';
  }
  function shapePath(ctx, L, w, h) {
    ctx.beginPath();
    if (L.kind === 'ellipse') ctx.ellipse(w / 2, h / 2, Math.max(.01, w / 2), Math.max(.01, h / 2), 0, 0, Math.PI * 2);
    else if (L.kind === 'polygon' || L.kind === 'star') {
      const n = clamp(Math.round(L.pts || 5), 3, 60), star = L.kind === 'star', inner = clamp((L.inner == null ? 45 : L.inner) / 100, .05, .95);
      const cnt = star ? n * 2 : n;
      for (let i = 0; i < cnt; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / cnt, r = star && i % 2 ? inner : 1;
        const px = w / 2 + Math.cos(a) * r * w / 2, py = h / 2 + Math.sin(a) * r * h / 2; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath();
    } else {
      const r = clamp(L.round || 0, 0, Math.min(w, h) / 2);
      if (r > 0 && ctx.roundRect) ctx.roundRect(0, 0, w, h, r); else ctx.rect(0, 0, w, h);
    }
  }
  const POOL = [];
  const getTmp = (w, h) => { const c = POOL.pop() || document.createElement('canvas'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c; };
  function drawContent(ctx, L, t, w, h, q, depth) {
    const me = runJS(L, t);
    if (me && typeof me.draw === 'function') { ctx.save(); try { me.draw(ctx, w, h); } catch (e) { jsErr.set(L.id, e.message); } ctx.restore(); return; }
    if (L.type === 'image' || L.type === 'svg') {
      const a = assetOf(L.asset), i = img(a);
      if (i) {
        const m = ctx.getTransform(), sc = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) || 1, nw = i.naturalWidth || w, nh = i.naturalHeight || h;
        const vec = L.type === 'svg' || /^data:image\/svg/i.test(a.data || ''); // SVGはブラウザが描画サイズで描き直すのでそのまま
        let h0 = null; if (!vec) { h0 = IMM.get(i); if (!h0) IMM.set(i, h0 = {}); }
        mipDraw(ctx, i, h0, w, h, Math.max(sc * w / nw, sc * h / nh), !vec);
      }
    }
    else if (L.type === 'sprite') {
      const c = cosAt(L, t); if (c) {
        const e = cosEntry(c);
        if (!e.empty) {
          const m = ctx.getTransform(), sc = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) || 1, need = Math.max(1, sc), cv = cosRaster(e, c, need);
          if (c.k !== 'b' && need > e.S * 1.25) { ctx.save(); ctx.translate(-e.x0, -e.y0); try { dc(ctx, c); } catch (err) {} ctx.restore(); } // 上限を超える拡大はベクターのまま直接描く
          else mipDraw(ctx, cv, e, w, h, sc * w / cv.width, c.k === 'b');
        }
      }
    }
    else if (L.type === 'solid') { ctx.fillStyle = L.color || '#808080'; ctx.fillRect(0, 0, w, h); }
    else if (L.type === 'shape') {
      shapePath(ctx, L, w, h);
      if (L.fill !== false) { ctx.fillStyle = L.color || '#855cd6'; ctx.fill(); }
      if ((L.sw || 0) > 0) { ctx.lineWidth = L.sw; ctx.strokeStyle = L.stroke || '#001026'; ctx.lineJoin = L.join || 'miter'; ctx.stroke(); }
    } else if (L.type === 'text') {
      const m = textLines(L, t); ctx.font = fontOf(L, m.size); ctx.textBaseline = 'top'; try { ctx.letterSpacing = m.sp + 'px'; } catch (e) {}
      const al = L.align || 'left'; ctx.textAlign = al; const x0 = al === 'center' ? w / 2 : al === 'right' ? w : 0;
      m.lines.forEach((s, i) => {
        const y0 = i * m.size * m.lh;
        if ((L.sw || 0) > 0) { ctx.lineWidth = L.sw; ctx.strokeStyle = L.stroke || '#000'; ctx.lineJoin = 'round'; ctx.strokeText(s, x0, y0); }
        ctx.fillStyle = L.color || '#ffffff'; ctx.fillText(s, x0, y0);
      });
    } else if (L.type === 'comp' && depth < 6) {
      const sub = compOf(L.comp); if (!sub) return;
      const m = ctx.getTransform(), s0 = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) || q, // 入れ子コンポも、画面での実際の拡大率で描く
        sq = Math.max(0.02, Math.min(s0, 4096 / Math.max(sub.w, sub.h), Math.sqrt(16777216 / (sub.w * sub.h))));
      const tmp = getTmp(Math.max(1, Math.round(sub.w * sq)), Math.max(1, Math.round(sub.h * sq)));
      renderComp(sub, tmp.getContext('2d'), t - L.in, sq, depth + 1, false); ctx.imageSmoothingEnabled = true; if (sq < s0 * 0.999 || s0 < 1) { try { ctx.imageSmoothingQuality = 'high'; } catch (err) {} } ctx.drawImage(tmp, 0, 0, sub.w, sub.h); POOL.push(tmp);
    }
  }
  function renderComp(c, ctx, t, q, depth, opaque, view) {
    depth = depth || 0; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; try { ctx.filter = 'none'; } catch (e) {}
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    if (view) { ctx.beginPath(); ctx.rect(view.x, view.y, c.w * q, c.h * q); ctx.clip(); }
    if (opaque !== false) { ctx.fillStyle = c.bg; if (view) ctx.fillRect(view.x, view.y, c.w * q, c.h * q); else ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
    const memo = new Map(), base = new DOMMatrix().translate(view ? view.x : 0, view ? view.y : 0).scale(q);
    for (let i = c.layers.length - 1; i >= 0; i--) {
      const L = c.layers[i]; if (!L.vis || !alive(L, t) || L.type === 'null') continue;
      const [w, h] = lsize(L, t); const m = base.multiply(worldM(L, c, t, memo));
      ctx.save(); ctx.setTransform(m);
      ctx.globalAlpha = clamp(pv(L, 'op', t, 100) / 100, 0, 1);
      ctx.globalCompositeOperation = (BLENDS.find(b => b[0] === L.blend) || BLENDS[0])[2];
      const f = filterOf(L, t); try { ctx.filter = f; } catch (e) {}
      drawContent(ctx, L, t, w, h, q, depth); ctx.restore();
    }
    ctx.restore();
  }

  /* ============================ 4. ZIP(PNG連番用・無圧縮) ============================ */
  const CRCT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u8 => { let c = -1; for (let i = 0; i < u8.length; i++) c = CRCT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  function zipBlob(files) {
    const enc = new TextEncoder(), parts = [], cd = []; let off = 0;
    for (const f of files) {
      const nm = enc.encode(f.name), crc = crc32(f.data), sz = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, nm.length, true);
      parts.push(lh.buffer, nm, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
      cd.push(ch.buffer, nm); off += 30 + nm.length + sz;
    }
    let cs = 0; cd.forEach(p => { cs += p.byteLength; });
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cd, e.buffer], { type: 'application/zip' });
  }

  /* ============================ 5. 保存・読み込み・自動バックアップ ============================ */
  function projectJSON(ui) { return JSON.stringify({ format: FORMAT, v: VER, name: P.name, comps: P.comps, assets: P.assets, ui: ui || {} }); }
  function parseProject(text) {
    const o = JSON.parse(text);
    if (o.format !== FORMAT || !Array.isArray(o.comps) || !o.comps.length) throw new Error('.esanim 形式のファイルではありません');
    o.comps.forEach(c => { c.layers = c.layers || []; c.layers.forEach(L => { L.p = L.p || {}; L.fx = L.fx || []; PROPS.forEach(([k, , d]) => { if (!L.p[k]) L.p[k] = { v: d, k: [] }; }); if (L.type === 'sprite' && !L.p.cos) L.p.cos = { v: 0, k: [] }; Object.values(L.p).forEach(p => { p.k = p.k || []; }); }); });
    return { name: o.name || 'ムービー', comps: o.comps, assets: o.assets || [], ui: o.ui || {} };
  }
  const idb = () => new Promise((res, rej) => { const r = indexedDB.open('ae-editor', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idbPut = async (k, v) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction('k', 'readwrite'); t.objectStore('k').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); };
  const idbGet = async k => { const d = await idb(); return new Promise((res, rej) => { const r = d.transaction('k').objectStore('k').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); };

  // 画面部は ae-editor-ui(同じファイルの後半)で定義する
  const CORE = { jsOK, jsErr, runJS, trustJS, PROPS, TEXTP, FX, BLENDS, PRESETS, FONTS, SHAPES, LTYPE, LCOL, INTERP, FORMAT, VER, clamp, rnd, nid, esc, num, fmt,
    get P() { return P; }, set P(v) { P = v; }, newComp, newProject, compOf, assetOf, mkLayer, gp, bez, keyB, pv, putKey, sortKeys, img, lsize, textLines, localM, worldM, alive,
    renderComp, spAll, spOf, cosFind, cosAt, cosIndexAt, cosKeyFix, cosThumb, clearCos, zipBlob, projectJSON, parseProject, idbPut, idbGet, setAssetLoad(f) { onAssetLoad = f; }, EASE };
  global.__AE_CORE__ = CORE;

  /* ============================ 6. 画面部(UI) ============================ */
  const C = CORE, RH = 24, LW = 250;
  const S = { open: false, comp: null, sel: [], t: 0, playing: false, tool: 'v', zoom: 1, pan: [20, 20], auto: false, loop: true, onion: 0, ostep: 1, range: null, grid: false, safe: false,
    q: 1, exp: new Set(), ks: new Set(), gprop: null, gmode: 'value', pps: 80, t0: 0, clipL: null, clipK: null, dirty: false, tab: 'prop', fps: 0, name: 'ムービー' };
  const V = {}; // DOM参照
  let hist = [], hi = -1, raf = 0, built = false, assetFilter = '', lastTick = 0, fpsN = 0, fpsT = 0, saveT = 0;
  const $ = (s, r) => (r || V.root).querySelector(s);
  const el = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const comp = () => C.compOf(S.comp) || C.P.comps[0];
  const LBY = id => comp().layers.find(l => l.id === id);
  const sels = () => S.sel.map(LBY).filter(Boolean);
  const prim = () => LBY(S.sel[0]);
  const toast = (m, bad) => { if (!V.toast) return; V.toast.textContent = m; V.toast.className = 'ae-toast' + (bad ? ' bad' : ''); V.toast.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { V.toast.hidden = true; }, bad ? 6000 : 2500); };
  const dlFile = (blob, name) => { const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); };
  const tcOf = (t, fps) => { const f = Math.round(t * fps), s = Math.floor(f / fps); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ':' + String(f - s * fps).padStart(2, '0'); };
  const defOf = (L, k) => { let d = PROPS.find(q => q[0] === k) || TEXTP.find(q => q[0] === k); if (d) return d[2]; if (k.startsWith('fx.')) { const [, id, kk] = k.split('.'); const e = L.fx.find(q => q.id === id); const pd = e && FX[e.type].p.find(q => q[0] === kk); if (pd) return pd[2]; } return 0; };
  const propInfo = (L, k) => { if (k === 'cos') return ['cos', 'コスチューム', 0, 1, 0]; let d = PROPS.find(q => q[0] === k) || TEXTP.find(q => q[0] === k); if (d) return d; if (k.startsWith('fx.')) { const [, id, kk] = k.split('.'); const e = L.fx.find(q => q.id === id); const pd = e && FX[e.type].p.find(q => q[0] === kk); if (pd) return pd; } return [k, k, 0, 1]; };
  function allKeys(L) {
    const ks = PROPS.map(q => q[0]); if (L.type === 'text') TEXTP.forEach(q => ks.push(q[0]));
    if (L.type === 'sprite') ks.push('cos');
    L.fx.forEach(e => FX[e.type].p.forEach(q => ks.push('fx.' + e.id + '.' + q[0]))); return ks;
  }

  /* ---- 履歴(Undo/Redo): プロジェクトのコンポジション部分のスナップショット。素材データは対象外 ---- */
  const snap = () => JSON.stringify(C.P.comps);
  function resetHist() { hist = [snap()]; hi = 0; }
  function commit() { const j = snap(); if (j === hist[hi]) return; hist.length = hi + 1; hist.push(j); hi++; if (hist.length > 120) { hist.shift(); hi--; } S.dirty = true; updTitle(); }
  function undoRedo(d) {
    const n = hi + d; if (n < 0 || n >= hist.length) return; hi = n; C.P.comps = JSON.parse(hist[hi]); S.ks.clear();
    if (!C.compOf(S.comp)) S.comp = C.P.comps[0].id; S.sel = S.sel.filter(id => LBY(id)); S.dirty = true; refreshAll();
  }
  const updTitle = () => { if (V.pname) V.pname.value = C.P.name; if (V.dirty) V.dirty.hidden = !S.dirty; };

  /* ---- プロパティ書き込み(キーフレームがあれば現在時刻にキーを作る / 自動キー) ---- */
  function setProp(L, k, v) {
    const def = defOf(L, k), p = C.gp(L, k, def), pi = propInfo(L, k);
    if (pi[4] != null) v = Math.max(pi[4], v); if (pi[5] != null) v = Math.min(pi[5], v);
    if (p.k.length || S.auto) C.putKey(L, k, S.t, v, def, comp().fps); else p.v = v;
  }
  function toggleWatch(L, k) {
    const p = C.gp(L, k, defOf(L, k));
    if (p.k.length) { const cur = C.pv(L, k, S.t, p.v); if (k === 'cos') { const c = C.cosAt(L, S.t); if (c) L.cn = c.n; } p.k.forEach(q => S.ks.delete(q)); p.k = []; p.v = cur; }
    else { p.k = [{ t: Math.round(S.t * comp().fps) / comp().fps, v: k === 'cos' ? C.pv(L, k, S.t, p.v) : p.v, i: 'linear' }]; if (k === 'cos') { C.cosKeyFix(L, p.k[0]); S.exp.add(L.id); } }
    commit(); refreshAll();
  }
  function addKeyNow(L, k) { const def = defOf(L, k); C.putKey(L, k, S.t, C.pv(L, k, S.t, def), def, comp().fps); commit(); refreshAll(); }

  /* ---- レイヤー操作 ---- */
  function cloneLayer(L) {
    const s = JSON.parse(JSON.stringify(L)); s.id = nid('l');
    s.fx.forEach(e => { const o = e.id; e.id = nid('f'); Object.keys(s.p).forEach(k => { if (k.startsWith('fx.' + o + '.')) { s.p['fx.' + e.id + '.' + k.split('.')[2]] = s.p[k]; delete s.p[k]; } }); });
    return s;
  }
  function addLayer(type, extra, pos) {
    const c = comp(), L = C.mkLayer(c, type, extra); L.p.x.v = pos ? pos[0] : c.w / 2; L.p.y.v = pos ? pos[1] : c.h / 2;
    const [w, h] = C.lsize(L, 0); L.p.ax.v = w / 2; L.p.ay.v = h / 2;
    c.layers.unshift(L); S.sel = [L.id]; commit(); refreshAll(); return L;
  }
  function addAssetLayer(a) {
    const c = comp(), k = Math.min(1, c.w / (a.w || 1), c.h / (a.h || 1)) * 100, L = addLayer(a.kind, { name: a.name, asset: a.id });
    L.p.sx.v = L.p.sy.v = Math.round(k * 100) / 100; commit(); refreshAll();
  }
  /* ---- スプライト(コスチュームエディターのスプライトを参照するレイヤー) ---- */
  function addSpriteLayer(sp) {
    const c = comp(), cs = sp.cs || []; if (!cs.length) return toast('このスプライトにはコスチュームがありません', true);
    const idx = clamp(sp.ci | 0, 0, cs.length - 1), ex = sp.ex || {}, k = Math.min(c.w / 480, c.h / 360), sz = sp.stage ? 100 : num(ex.size, 100);
    const L = C.mkLayer(c, 'sprite', { name: sp.stage ? 'ステージ' : sp.n, spr: { n: sp.n, st: !!sp.stage }, cn: cs[idx].n });
    L.p.cos = { v: idx, k: [] }; L.p.ax.v = 0; L.p.ay.v = 0; // アンカーは「コスチュームの回転中心からのずれ」(0 = 回転中心)
    L.p.x.v = c.w / 2 + (sp.stage ? 0 : num(ex.x, 0)) * k; L.p.y.v = c.h / 2 - (sp.stage ? 0 : num(ex.y, 0)) * k; L.p.sx.v = L.p.sy.v = Math.round(k * sz * 100) / 100;
    c.layers.unshift(L); S.sel = [L.id]; commit(); refreshAll();
  }
  // 再生ヘッドの位置でコスチュームを選ぶ: キーフレームがある(または自動キーON)ならキーを作り、なければ固定のコスチュームを変える
  function setCostume(L, i) {
    const sp = C.spOf(L), c = sp && sp.cs && sp.cs[i]; if (!c) return; const p = C.gp(L, 'cos', 0), fps = comp().fps;
    if (p.k.length || S.auto) {
      if (!p.k.length) { const t0 = Math.min(S.t, Math.max(0, L.in)); if (t0 < S.t - 1e-6) C.putKey(L, 'cos', t0, C.cosIndexAt(L, S.t), 0, fps); }
      C.putKey(L, 'cos', S.t, i, 0, fps); S.exp.add(L.id);
    } else { p.v = i; L.cn = c.n; }
    commit(); refreshAll();
  }
  function buildCostumeSec(body, L) {
    const s = sec(body, 'コスチューム(スプライト「' + (L.spr && L.spr.st ? 'ステージ' : (L.spr && L.spr.n) || '') + '」)'), sp = C.spOf(L);
    if (!sp) {
      s.append(el('div', 'bad', 'スプライトが見つかりません(コスチュームエディター側で削除・改名された可能性があります)。切り替え情報は残っています。別のスプライトを指定: '));
      s.append(selIn([['', '(選択)'], ...C.spAll().filter(q => q.cs && q.cs.length).map((q, i) => [String(C.spAll().indexOf(q)), q.stage ? 'ステージ(背景)' : q.n])], '', v => { const q = C.spAll()[+v]; if (v !== '' && q) { L.spr = { n: q.n, st: !!q.stage }; commit(); refreshAll(); } })); return;
    }
    const cs = sp.cs || [], p = C.gp(L, 'cos', 0), r = el('div', 'pr');
    const sw = el('button', 'sw' + (p.k.length ? ' on' : ''), '⏱'); sw.type = 'button'; sw.title = 'ストップウォッチ: コスチューム切り替えのキーフレームを ON / OFF'; sw.onclick = () => toggleWatch(L, 'cos');
    const sl = el('select'); cs.forEach((c, i) => sl.append(new Option((i + 1) + '. ' + c.n, String(i)))); sl.title = '再生ヘッドの位置で表示するコスチューム'; sl.onchange = () => setCostume(L, +sl.value);
    const pk = el('button', 'sm', '◀'), nk = el('button', 'sm', '▶'), ak = el('button', 'sm', '◆'); [pk, nk, ak].forEach(b => { b.type = 'button'; });
    pk.title = '前のキーフレームへ'; nk.title = '次のキーフレームへ'; ak.title = '現在時刻に、いま表示中のコスチュームでキーフレームを追加';
    pk.onclick = () => { const k = [...p.k].reverse().find(q => q.t < S.t - 1e-6); if (k) seek(k.t); }; nk.onclick = () => { const k = p.k.find(q => q.t > S.t + 1e-6); if (k) { seek(k.t); } };
    ak.onclick = () => { addKeyNow(L, 'cos'); S.exp.add(L.id); refreshTL(); };
    r.append(el('span', 'lb', 'コスチューム'), pk, ak, nk, sl, sw); s.append(r); r.onclick = () => { S.gprop = { id: L.id, key: 'cos' }; };
    const fr = el('div', 'pr'), st = el('select'), go = el('button', 'sm', 'パラパラ配置');
    [1, 2, 3, 4, 6, 8, 12].forEach(n => st.append(new Option(n + 'コマごと', String(n)))); st.value = '2'; go.type = 'button';
    go.title = '再生ヘッドから作業範囲の終わりまで、コスチュームを順番に繰り返して並べる(範囲内の切り替えキーは置き換え)'; go.onclick = () => flipKeys(L, +st.value);
    fr.append(el('span', 'lb', '連番'), st, go); s.append(fr);
    const g = el('div'); g.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;margin-top:6px'; const btns = [];
    cs.forEach((c, i) => {
      const b = el('button', 'b'); b.type = 'button'; b.title = (i + 1) + '. ' + c.n + '(クリックで再生ヘッドの位置のコスチュームにする)'; b.style.cssText = 'width:56px;height:52px;padding:2px;display:flex;flex-direction:column;align-items:center;gap:1px;overflow:hidden';
      const cv = el('canvas'); cv.width = 48; cv.height = 34; cv.style.cssText = 'background:#0006;border-radius:3px'; const nm = el('span', '', esc(c.n)); nm.style.cssText = 'font-size:9px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
      b.append(cv, nm); b.onclick = () => setCostume(L, i); g.append(b); btns.push(b); C.cosThumb(cv, c);
    });
    s.append(g); s.append(el('div', '', '<small style="opacity:.7">キーフレームは瞬時に切り替わります。位置・回転・拡大率・不透明度はそのまま保たれます。</small>'));
    V.cosUpd = () => { const cur = C.cosIndexAt(L, S.t), ok = C.cosAt(L, S.t); if (document.activeElement !== sl) sl.value = ok ? String(cur) : ''; sw.classList.toggle('on', !!p.k.length); btns.forEach((b, i) => b.classList.toggle('on', !!ok && i === cur)); };
  }
  const newShape = (kind, x, y, w, h) => addLayer('shape', { name: SHAPES[kind], kind, w, h, color: '#855cd6', stroke: '#001026', sw: 0, round: 0, pts: 5, inner: 45 }, [x, y]);
  function moveLayer(dir) {
    const c = comp(), ids = S.sel.slice(), arr = c.layers; if (!ids.length) return;
    const idx = ids.map(id => arr.findIndex(l => l.id === id)).sort((a, b) => a - b);
    if (dir === 'top') { const m = idx.map(i => arr[i]); c.layers = [...m, ...arr.filter((_, i) => !idx.includes(i))]; }
    else if (dir === 'bottom') { const m = idx.map(i => arr[i]); c.layers = [...arr.filter((_, i) => !idx.includes(i)), ...m]; }
    else if (dir === 'up') { if (idx[0] === 0) return; idx.forEach(i => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; }); }
    else { if (idx[idx.length - 1] === arr.length - 1) return; idx.slice().reverse().forEach(i => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; }); }
    commit(); refreshAll();
  }
  function delLayers() {
    const c = comp(), ids = new Set(S.sel); if (!ids.size) return;
    c.layers = c.layers.filter(l => !ids.has(l.id)); c.layers.forEach(l => { if (ids.has(l.parent)) l.parent = null; }); S.sel = []; commit(); refreshAll();
  }
  function dupLayers() { const c = comp(), out = []; sels().forEach(L => { const s = cloneLayer(L); s.name = L.name + ' コピー'; c.layers.splice(c.layers.indexOf(L), 0, s); out.push(s.id); }); if (out.length) { S.sel = out; commit(); refreshAll(); } }
  function precompose() {
    const c = comp(), ls = sels(); if (!ls.length) return toast('プリコンポーズするレイヤーを選んでください', true);
    const n = C.newComp('プリコンポ ' + (C.P.comps.length + 1), c.w, c.h, c.fps, c.dur, c.bg), ids = new Set(ls.map(l => l.id));
    n.layers = c.layers.filter(l => ids.has(l.id)); n.layers.forEach(l => { if (!ids.has(l.parent)) l.parent = null; });
    const top = Math.min(...ls.map(l => c.layers.indexOf(l))); c.layers = c.layers.filter(l => !ids.has(l.id)); C.P.comps.push(n);
    const L = C.mkLayer(c, 'comp', { name: n.name, comp: n.id }); L.out = c.dur; c.layers.splice(Math.min(top, c.layers.length), 0, L); S.sel = [L.id]; commit(); refreshAll();
  }
  function placeComp(id) {
    const c = comp(), s = C.compOf(id); if (!s) return;
    const reach = (a, tgt, d) => d < 8 && (a === tgt || C.compOf(a).layers.some(l => l.type === 'comp' && reach(l.comp, tgt, d + 1)));
    if (reach(id, c.id, 0)) return toast('自分自身を含むコンポジションは配置できません', true);
    const L = C.mkLayer(c, 'comp', { name: s.name, comp: s.id }); L.out = Math.min(c.dur, s.dur); c.layers.unshift(L); S.sel = [L.id]; commit(); refreshAll();
  }
  function addFx(type) {
    const L = prim(); if (!L) return toast('エフェクトを付けるレイヤーを選んでください', true);
    const e = { id: nid('f'), type, on: true }; if (FX[type].color) e.color = FX[type].color; L.fx.push(e);
    FX[type].p.forEach(([k, , d]) => { L.p['fx.' + e.id + '.' + k] = { v: d, k: [] }; }); commit(); S.tab = 'fx'; refreshAll();
  }

  /* ---- 素材 ---- */
  async function importFiles(files) {
    for (const f of files) {
      try {
        const isSvg = /svg/i.test(f.type) || /\.svg$/i.test(f.name); let data, w = 100, h = 100;
        if (isSvg) {
          const txt = await f.text(); const doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), r = doc.documentElement, vb = (r.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
          const pw = parseFloat(r.getAttribute('width')), ph = parseFloat(r.getAttribute('height'));
          w = pw > 0 && !/%/.test(r.getAttribute('width')) ? pw : vb.length === 4 && vb[2] > 0 ? vb[2] : 300; h = ph > 0 && !/%/.test(r.getAttribute('height')) ? ph : vb.length === 4 && vb[3] > 0 ? vb[3] : 150;
          if (!r.getAttribute('width') || !r.getAttribute('height')) { if (vb.length === 4) { r.setAttribute('width', vb[2]); r.setAttribute('height', vb[3]); } }
          data = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(new XMLSerializer().serializeToString(r))));
        } else if (/^image\//.test(f.type)) {
          data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(f); });
          const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('画像を読み込めません')); i.src = data; }); w = im.naturalWidth; h = im.naturalHeight;
        } else { toast(f.name + ': 画像・SVG以外は未対応です(動画・音声は未実装)', true); continue; }
        let name = f.name, n = 1; while (C.P.assets.some(a => a.name === name)) { n++; name = f.name.replace(/(\.[^.]*)?$/, ' ' + n + '$1'); }
        C.P.assets.push({ id: nid('a'), name, kind: isSvg ? 'svg' : 'image', data, w, h }); S.dirty = true;
      } catch (e) { toast(f.name + ': ' + e.message, true); }
    }
    refreshLeft(); refreshAll();
  }
  const missing = L => ((L.type === 'image' || L.type === 'svg') && !C.assetOf(L.asset)) || (L.type === 'sprite' && !C.spOf(L));

  const CSS = `#ae{--bg:#1e2230;--pn:#2a2f42;--pn2:#343a52;--bd:#454c68;--tx:#dfe3f2;--ac:#855cd6;--in:#3b4262;--lw:230px;--rw:290px;--tlh:260px;position:fixed;inset:0;z-index:61;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto minmax(0,1fr) 6px var(--tlh);overflow:hidden;background:var(--bg);color:var(--tx);font:13px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;user-select:none;-webkit-user-select:none;touch-action:manipulation}
#ae[hidden]{display:none}#ae *{box-sizing:border-box}
#ae button,#ae select,#ae input{font:inherit;color:inherit}
#ae .ae-top{display:flex;align-items:center;gap:2px 4px;flex-wrap:wrap;padding:calc(2px + env(safe-area-inset-top)) 6px 2px calc(6px + env(safe-area-inset-left));background:#855cd6;color:#fff;min-height:44px}
#ae .ae-title{display:none}#ae .ae-top input.nm{width:150px;background:#ffffff26;border:1px solid #ffffff55;border-radius:6px;color:#fff;padding:4px 8px}
#ae .ae-mb{min-height:40px;border:0;background:transparent;color:#fff;padding:0 10px;border-radius:6px;cursor:pointer;font-size:14px;flex:none}#ae .ae-mb:hover{background:#ffffff2e}#ae .ae-mb.on{background:#ffffff4d}#ae #ae-menus{display:inline-flex;align-items:center;gap:2px}#ae .ae-top .pe-nav{display:inline-flex;gap:2px;margin-left:4px;padding-left:8px;border-left:1px dashed #ffffff73;flex-wrap:nowrap}#ae .ae-top .pe-nav-b{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:40px;min-width:0;padding:0 10px!important;border:0!important;border-radius:6px;background:transparent!important;color:#fff;font:600 14px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif!important;box-shadow:none;cursor:pointer;white-space:nowrap}#ae .ae-top .pe-nav-b svg{display:inline-block;width:18px;height:18px}#ae .ae-top .pe-nav-b:hover:not(.on){background:#ffffff2e!important}#ae .ae-top .pe-nav-b.on{background:#ffffff4d!important;color:#fff!important;cursor:default}
#ae .ae-sp{flex:1}#ae .ae-dot{width:9px;height:9px;border-radius:50%;background:#ffd166}
#ae .ae-tools{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:4px 8px;background:var(--pn);border-bottom:1px solid var(--bd)}
#ae .ae-top .b{height:36px;background:#ffffff26;border-color:#ffffff40;color:#fff}#ae .ae-top .b:hover{background:#ffffff40}#ae .b{min-width:34px;height:32px;padding:0 9px;border:1px solid var(--bd);border-radius:6px;background:var(--pn2);cursor:pointer;white-space:nowrap}#ae .b:hover{background:var(--in)}#ae .b.on{background:var(--ac);border-color:var(--ac);color:#fff}#ae .b:disabled{opacity:.4;cursor:default}
#ae .sep{width:1px;align-self:stretch;background:var(--bd);margin:0 4px}
/* 上部バーは常に1段: 隙間を詰め、ほかのエディターへの移動ボタンは今のエディター以外アイコンだけ(名前はホバー/長押しで表示) */
#ae .ae-top{flex-wrap:nowrap;gap:0 2px;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;-webkit-overflow-scrolling:touch}
#ae .ae-top::-webkit-scrollbar{display:none}
#ae .ae-top>*{flex:none}
#ae .ae-top .ae-sp{flex:1 1 0;min-width:2px}
#ae .ae-top .ae-mb{padding:0 7px}
#ae #ae-menus{gap:0}
#ae .ae-top .pe-nav{margin-left:2px;padding-left:4px;gap:0}
#ae .ae-top .pe-nav-b{padding:0 7px!important;gap:4px}
#ae .ae-top .pe-nav-b:not(.on) span{display:none}
#ae .ae-top input.nm{width:104px;margin-left:4px}
#ae .ae-top .b{min-width:0;padding:0 8px;margin-left:2px}
#ae .ae-top #ae-undo,#ae .ae-top #ae-redo{min-width:32px;padding:0 6px}
@media(min-width:1500px){#ae .ae-top .ae-mb{padding:0 10px}#ae .ae-top .pe-nav-b{padding:0 10px!important}#ae .ae-top .pe-nav-b:not(.on) span{display:inline}#ae .ae-top input.nm{width:150px}}
@media(max-width:760px){#ae .ae-top .pe-nav-b.on span{display:none}#ae .ae-top input.nm{width:84px}}

#ae select,#ae input[type=number],#ae input[type=text],#ae textarea{background:var(--in);border:1px solid var(--bd);border-radius:5px;padding:3px 6px;min-width:0}
#ae input[type=color]{width:34px;height:26px;padding:0;border:1px solid var(--bd);background:transparent}
#ae .ae-main{display:grid;grid-template-columns:var(--lw) 6px minmax(0,1fr) 6px var(--rw);min-height:0}
#ae .pnl{background:var(--pn);min-height:0;min-width:0;display:flex;flex-direction:column;overflow:hidden}
#ae .pnl h4{margin:0;padding:6px 8px;font-size:12px;background:var(--pn2);border-bottom:1px solid var(--bd);display:flex;align-items:center;gap:6px}
#ae .scr{overflow:auto;flex:1;min-height:0}
#ae .spl{background:var(--bd);cursor:col-resize;touch-action:none}#ae .spl.h{cursor:row-resize}#ae .spl:hover{background:var(--ac)}
#ae .ae-view{position:relative;min-width:0;min-height:0;background:#14171f}#ae .ae-view canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none}
#ae .asset,#ae .cmp{display:flex;align-items:center;gap:6px;padding:4px 8px;border-bottom:1px solid #ffffff12;cursor:pointer}#ae .asset:hover,#ae .cmp:hover{background:var(--pn2)}#ae .cmp.on{background:var(--ac);color:#fff}
#ae .asset img{width:34px;height:34px;object-fit:contain;background:#0006;border-radius:3px;flex:none}#ae .asset small,#ae .cmp small{opacity:.7;display:block}#ae .asset .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ae .bad{color:#ff7b7b}
#ae .tabs{display:flex;background:var(--pn2);border-bottom:1px solid var(--bd)}#ae .tabs button{flex:1;padding:7px 4px;border:0;background:transparent;cursor:pointer;border-bottom:2px solid transparent}#ae .tabs button.on{border-bottom-color:var(--ac);color:#fff;font-weight:700}
#ae .sec{padding:6px 8px;border-bottom:1px solid var(--bd)}#ae .sec>b{display:block;font-size:12px;margin-bottom:4px;opacity:.85}
#ae .pr{display:flex;align-items:center;gap:4px;margin:3px 0}#ae .pr>span.lb{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ae .pr input[type=number]{width:74px}
#ae .sw{width:26px;height:26px;border:1px solid var(--bd);border-radius:5px;background:var(--pn2);cursor:pointer;padding:0;line-height:1}#ae .sw.on{background:var(--ac);color:#fff}
#ae .sm{width:22px;height:26px;border:1px solid var(--bd);border-radius:5px;background:var(--pn2);cursor:pointer;padding:0;font-size:11px}
#ae textarea{width:100%;min-height:54px;resize:vertical;user-select:text}
#ae .ae-tl{display:flex;flex-direction:column;min-height:0;background:var(--pn)}
#ae .tlh{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:3px 8px;background:var(--pn2);border-bottom:1px solid var(--bd)}
#ae .tlr{display:flex;min-height:0}#ae .tlr .rs{width:${LW}px;flex:none}#ae .tlr canvas{touch-action:none}
#ae .tls{flex:1;overflow:auto;display:flex;align-items:flex-start;min-height:0}#ae .tll{width:${LW}px;flex:none}#ae .tlc{touch-action:none}
#ae .tr{height:${RH}px;display:flex;align-items:center;gap:3px;padding:0 4px;border-bottom:1px solid #ffffff10;white-space:nowrap;overflow:hidden}#ae .tr.sel{background:#855cd655}#ae .tr.pp{padding-left:30px;font-size:12px;opacity:.9}
#ae .tr .tn{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;cursor:pointer}#ae .tr .ib{width:20px;height:20px;border:0;background:transparent;cursor:pointer;padding:0;opacity:.85}#ae .tr .ib.off{opacity:.3}
#ae .tr .cd{width:10px;height:10px;border-radius:2px;flex:none}#ae .tr .vl{font-size:11px;opacity:.7;width:56px;text-align:right}
#ae .ae-toast{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);background:#000c;color:#fff;padding:8px 14px;border-radius:8px;z-index:5;max-width:90%;pointer-events:none}#ae .ae-toast.bad{background:#a32}
#ae .ae-pop{position:fixed;z-index:80;background:var(--pn);border:1px solid var(--bd);border-radius:8px;padding:4px;min-width:190px;box-shadow:0 6px 24px #0008;max-height:80vh;overflow:auto}#ae .ae-pop button{display:block;width:100%;text-align:left;padding:7px 10px;border:0;background:transparent;border-radius:5px;cursor:pointer}#ae .ae-pop button:hover:not(:disabled){background:var(--ac);color:#fff}#ae .ae-pop button:disabled{opacity:.4}#ae .ae-pop hr{border:0;border-top:1px solid var(--bd);margin:3px 0}
#ae .ae-mask{position:fixed;inset:0;z-index:90;background:#0009;display:flex;align-items:center;justify-content:center;padding:12px}#ae .ae-dlg{background:var(--pn);border:1px solid var(--bd);border-radius:10px;padding:14px;max-width:560px;width:100%;max-height:92vh;overflow:auto;user-select:text}#ae .ae-dlg h3{margin:0 0 10px}#ae .ae-dlg .ft{display:flex;justify-content:flex-end;gap:8px;margin-top:12px}#ae .ae-dlg label{display:flex;align-items:center;gap:8px;margin:6px 0}#ae .ae-dlg label>span{width:130px;flex:none}#ae .ae-dlg li{margin:2px 0}
#ae .ae-prog{height:10px;background:var(--in);border-radius:5px;overflow:hidden;margin:8px 0}#ae .ae-prog i{display:block;height:100%;width:0;background:var(--ac)}
#ae .ae-main{overflow:hidden;min-width:0}#ae .ae-tl{min-width:0;overflow:hidden}#ae .tlr,#ae .tls{min-width:0}#ae .rw,#ae .tlw{flex:1;min-width:0;position:relative}#ae .rw{height:24px}#ae .rw canvas,#ae .tlw canvas{position:absolute;left:0;top:0;width:100%}#ae .rw canvas{height:100%}#ae .ae-main>.lp{grid-column:1}#ae .ae-main>.ls{grid-column:2}#ae .ae-main>.ae-view{grid-column:3}#ae .ae-main>.rs2{grid-column:4}#ae .ae-main>.rp{grid-column:5}#ae.hl{--lw:0px}#ae.hl .ae-main>.lp,#ae.hl .ae-main>.ls{display:none}#ae.hr{--rw:0px}#ae.hr .ae-main>.rp,#ae.hr .ae-main>.rs2{display:none}#ae.hl .ae-main,#ae.hr .ae-main{column-gap:0}
@media(max-width:900px){#ae{--lw:min(200px,45vw);--rw:min(240px,50vw)}#ae .tlr .rs,#ae .tll{width:170px}}`;

  function build() {
    if (built) return; built = true;
    const st = el('style'); st.textContent = CSS; document.head.append(st);
    const r = el('div'); r.id = 'ae'; r.hidden = true; r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'アニメーションエディター'); V.root = r;
    r.innerHTML = `<div class="ae-top"><b class="ae-title">アニメーションエディター</b><span id="ae-menus"></span><span id="ae-nav"></span><input class="nm" id="ae-pname" type="text" maxlength="60" aria-label="プロジェクト名" title="プロジェクト名"><i class="ae-dot" id="ae-dirty" title="未保存の変更があります" hidden></i><span class="ae-sp"></span>
<button class="b" id="ae-undo" title="元に戻す (Ctrl+Z)">↶</button><button class="b" id="ae-redo" title="やり直し (Ctrl+Y)">↷</button><button class="b" id="ae-save" title="プロジェクトを保存 (.esanim)">保存</button><button class="b" id="ae-exp" title="書き出し">書き出し</button><button class="b" id="ae-tgl" title="左パネル">素材</button><button class="b" id="ae-tgr" title="右パネル">詳細</button></div>
<div class="ae-tools" id="ae-tools"></div>
<div class="ae-main"><div class="pnl lp" id="ae-left"></div><div class="spl ls" data-sp="lw"></div><div class="ae-view" id="ae-view"><canvas id="ae-cv"></canvas><div class="ae-toast" id="ae-toast" hidden></div></div><div class="spl rs2" data-sp="rw"></div><div class="pnl rp" id="ae-right"></div></div>
<div class="spl h" data-sp="tlh"></div>
<div class="ae-tl"><div class="tlh" id="ae-tlh"></div><div class="tlr"><div class="rs"></div><div class="rw"><canvas id="ae-ruler"></canvas></div></div><div class="tls" id="ae-tls"><div class="tll" id="ae-tll"></div><div class="tlw" id="ae-tlw"><canvas class="tlc" id="ae-tlc"></canvas></div></div></div>
<input type="file" id="ae-f1" accept=".esanim,.json" hidden><input type="file" id="ae-f2" accept="image/*,.svg" multiple hidden>`;
    document.body.append(r);
    V.toast = $('#ae-toast'); V.pname = $('#ae-pname'); V.dirty = $('#ae-dirty'); V.cv = $('#ae-cv'); V.ctx = V.cv.getContext('2d'); V.oc = document.createElement('canvas'); V.octx = V.oc.getContext('2d');
    V.ruler = $('#ae-ruler'); V.tlc = $('#ae-tlc'); V.tlw = $('#ae-tlw'); V.tll = $('#ae-tll'); V.tls = $('#ae-tls'); V.left = $('#ae-left'); V.right = $('#ae-right');
    if (global.PaintNav) $('#ae-nav').append(global.PaintNav.make('ae', ''));
    V.pname.onchange = () => { C.P.name = V.pname.value.trim() || 'ムービー'; S.dirty = true; updTitle(); };
    $('#ae-undo').onclick = () => undoRedo(-1); $('#ae-redo').onclick = () => undoRedo(1); $('#ae-save').onclick = saveProject; $('#ae-exp').onclick = exportDlg;
    $('#ae-tgl').onclick = () => { r.classList.toggle('hl'); invalidate(); }; $('#ae-tgr').onclick = () => { r.classList.toggle('hr'); invalidate(); };
    $('#ae-f1').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) loadProjectFile(f); };
    $('#ae-f2').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) importFiles(fs); };
    buildMenus(); buildTools(); buildTLHead(); buildSplitters(); buildViewEvents(); buildTLEvents();
    if (innerWidth < 900) r.classList.add('hl', 'hr');
    new ResizeObserver(() => invalidate()).observe(r);
    C.setAssetLoad(invalidate);
    r.addEventListener('keydown', e => e.stopPropagation()); // 背後のエディターのショートカットへ渡さない
    document.addEventListener('keydown', onKey, true);
    addEventListener('beforeunload', e => { if (S.open && S.dirty) { e.preventDefault(); e.returnValue = ''; } });
    setInterval(autosave, 30000);
  }
  function buildSplitters() {
    V.root.querySelectorAll('.spl').forEach(s => {
      s.addEventListener('pointerdown', e => {
        e.preventDefault(); s.setPointerCapture(e.pointerId); const k = s.dataset.sp, x0 = e.clientX, y0 = e.clientY, cs = getComputedStyle(V.root), v0 = parseFloat(cs.getPropertyValue('--' + k));
        const mv = ev => {
          let v = v0; if (k === 'lw') v = v0 + ev.clientX - x0; else if (k === 'rw') v = v0 - (ev.clientX - x0); else v = v0 - (ev.clientY - y0);
          v = clamp(v, k === 'tlh' ? 120 : 140, k === 'tlh' ? innerHeight - 220 : 520); V.root.style.setProperty('--' + k, v + 'px'); invalidate();
        };
        const up = () => { s.removeEventListener('pointermove', mv); s.removeEventListener('pointerup', up); s.removeEventListener('pointercancel', up); };
        s.addEventListener('pointermove', mv); s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up);
      });
    });
  }

  /* ---- ポップアップメニュー・ダイアログ ---- */
  function closePop() { const p = V.root && V.root.querySelector('.ae-pop'); if (p) p.remove(); }
  function popMenu(items, x, y) {
    closePop(); const p = el('div', 'ae-pop');
    items.forEach(it => { if (it === '-') return p.append(el('hr')); const b = el('button', '', esc(it[0])); b.type = 'button'; if (it[2]) b.disabled = true; b.onclick = () => { closePop(); it[1](); }; p.append(b); });
    V.root.append(p); const w = p.offsetWidth, h = p.offsetHeight; p.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + 'px'; p.style.top = Math.max(4, Math.min(y, innerHeight - h - 4)) + 'px';
    setTimeout(() => { const off = ev => { if (!p.contains(ev.target)) { closePop(); document.removeEventListener('pointerdown', off, true); } }; document.addEventListener('pointerdown', off, true); }, 0);
  }
  function dialog(title, body, buttons) {
    const m = el('div', 'ae-mask'), d = el('div', 'ae-dlg'); d.append(el('h3', '', esc(title)));
    if (typeof body === 'string') d.append(el('div', '', body)); else d.append(body);
    const ft = el('div', 'ft'); const close = () => m.remove();
    (buttons || [['閉じる']]).forEach(([l, fn, pri]) => { const b = el('button', 'b' + (pri ? ' on' : ''), esc(l)); b.type = 'button'; b.onclick = () => { if (!fn || fn(close) !== false) close(); }; ft.append(b); });
    d.append(ft); m.append(d); V.root.append(m); m.addEventListener('pointerdown', e => { if (e.target === m && !buttons) close(); }); return close;
  }
  const confirmDlg = msg => new Promise(res => { dialog('確認', '<div>' + esc(msg).replace(/\n/g, '<br>') + '</div>', [['キャンセル', () => res(false)], ['OK', () => res(true), true]]); });

  /* ---- メニューバー ---- */
  function buildMenus() {
    const defs = [
      ['ファイル', () => [['新規プロジェクト', newProj], ['サンプルを読み込む(確認用)', loadSample], ['開く…(.esanim)', () => $('#ae-f1').click()], ['保存(.esanim)', saveProject], '-', ['素材を読み込む…(画像・SVG)', () => $('#ae-f2').click()], ['現在のフレームをPNGで保存', () => exportPng()], ['書き出し…(WebM / MP4 / PNG連番)', exportDlg], '-', ['自動バックアップを復元', restoreBackup]]],
      ['編集', () => [['元に戻す', () => undoRedo(-1), hi <= 0], ['やり直し', () => undoRedo(1), hi >= hist.length - 1], '-', ['コピー', copyAny], ['貼り付け', pasteAny], ['複製', dupLayers], ['削除', delAny], ['すべてのレイヤーを選択', () => { S.sel = comp().layers.map(l => l.id); refreshAll(); }]]],
      ['コンポジション', () => [['新規コンポジション…', () => compDlg(null)], ['コンポジション設定…', () => compDlg(comp())], ['コンポジションを複製', dupComp], ['コンポジションを削除', delComp], '-', ['作業範囲の開始を現在位置に (B)', () => { S.range = [S.t, Math.max(S.t, S.range ? S.range[1] : comp().dur)]; invalidate(); }], ['作業範囲の終了を現在位置に (N)', () => { S.range = [Math.min(S.t, S.range ? S.range[0] : 0), S.t]; invalidate(); }], ['作業範囲を解除', () => { S.range = null; invalidate(); }]]],
      ['レイヤー', () => [['テキスト', () => addLayer('text', { name: 'テキスト', text: 'テキスト', color: '#ffffff', stroke: '#000000', sw: 0, font: FONTS[4], align: 'left', lh: 1.2 })], ['長方形', () => newShape('rect', comp().w / 2, comp().h / 2, 400, 300)], ['楕円', () => newShape('ellipse', comp().w / 2, comp().h / 2, 400, 300)], ['多角形', () => newShape('polygon', comp().w / 2, comp().h / 2, 360, 360)], ['星', () => newShape('star', comp().w / 2, comp().h / 2, 360, 360)], ['平面', () => addLayer('solid', { name: '平面', w: comp().w, h: comp().h, color: '#808080' })], ['ヌル', () => addLayer('null', { name: 'ヌル' })], ...C.P.comps.filter(c => c.id !== comp().id).map(c => ['配置: ' + c.name, () => placeComp(c.id)]), '-', ['複製', dupLayers], ['削除', delLayers], ['1つ前面へ', () => moveLayer('up')], ['1つ背面へ', () => moveLayer('down')], ['最前面へ', () => moveLayer('top')], ['最背面へ', () => moveLayer('bottom')], '-', ['プリコンポーズ', precompose], ['開始を現在位置に', () => { sels().forEach(L => { L.in = Math.min(S.t, L.out - 1 / comp().fps); }); commit(); refreshAll(); }], ['終了を現在位置に', () => { sels().forEach(L => { L.out = Math.max(S.t, L.in + 1 / comp().fps); }); commit(); refreshAll(); }]]],
      ['アニメーション', () => [['自動キーフレーム: ' + (S.auto ? 'ON → OFF' : 'OFF → ON'), () => { S.auto = !S.auto; buildTLHead(); }], ['選択中のキーフレームを削除', delKeys], ...INTERP.map(([k, n]) => ['補間: ' + n, () => setInterp(k)])]],
      ['エフェクト', () => Object.keys(FX).map(k => [FX[k].n + ' を追加', () => addFx(k)])],
      ['表示', () => [['グリッド ' + (S.grid ? '✓' : ''), () => { S.grid = !S.grid; buildTools(); invalidate(); }], ['セーフエリア ' + (S.safe ? '✓' : ''), () => { S.safe = !S.safe; buildTools(); invalidate(); }], ['画面に合わせる', fitView], ['100%', () => zoomTo(1)], ['50%', () => zoomTo(.5)], ['200%', () => zoomTo(2)], '-', ['左パネルの表示切替', () => { V.root.classList.toggle('hl'); invalidate(); }], ['右パネルの表示切替', () => { V.root.classList.toggle('hr'); invalidate(); }]]],
      ['ヘルプ', () => [['ショートカット・操作', helpDlg], ['実装状況', statusDlg]]]];
    const w = $('#ae-menus');
    defs.forEach(([n, f]) => { const b = el('button', 'ae-mb', n); b.type = 'button'; b.onclick = () => { const rc = b.getBoundingClientRect(); popMenu(f(), rc.left, rc.bottom + 2); }; w.append(b); });
  }

  /* ---- ツールバー(ツール・ズーム・再生) ---- */
  const TOOLS = [['v', '選択', '選択・移動・回転・拡大縮小 (V)'], ['h', '手のひら', '画面を移動 (H / スペース押しながらドラッグ)'], ['t', 'テキスト', 'クリックでテキストを追加 (T)'], ['r', '長方形', 'ドラッグで長方形 (R)'], ['e', '楕円', 'ドラッグで楕円 (E)'], ['p', '多角形', 'ドラッグで多角形 (P)'], ['s', '星', 'ドラッグで星 (S)']];
  function buildTools() {
    const t = $('#ae-tools'); t.innerHTML = '';
    TOOLS.forEach(([k, n, tt]) => { const b = el('button', 'b' + (S.tool === k ? ' on' : ''), n); b.type = 'button'; b.title = tt; b.onclick = () => { S.tool = k; buildTools(); }; t.append(b); });
    t.append(el('span', 'sep'));
    const mk = (h, tt, fn, on) => { const b = el('button', 'b' + (on ? ' on' : ''), h); b.type = 'button'; b.title = tt; b.onclick = fn; t.append(b); return b; };
    mk('⏮', '最初へ (Home)', () => seek(S.range ? S.range[0] : 0)); mk('◀', '1フレーム戻る (←)', () => seek(S.t - 1 / comp().fps));
    V.play = mk(S.playing ? '⏸' : '▶', '再生 / 一時停止 (スペース)', togglePlay, S.playing); mk('▶|', '1フレーム進む (→)', () => seek(S.t + 1 / comp().fps)); mk('⏭', '最後へ (End)', () => seek(S.range ? S.range[1] : comp().dur));
    mk('🔁', 'ループ再生', () => { S.loop = !S.loop; buildTools(); }, S.loop);
    mk('◆◀', '前のキーフレームへ (J)', () => jumpKey(-1)); mk('▶◆', '次のキーフレームへ (K)', () => jumpKey(1));
    mk('🧅' + (S.onion || ''), 'オニオンスキン: 前後の残像の枚数を切り替え (O)。レイヤーを選ぶとそのレイヤーだけ表示', () => { S.onion = (S.onion + 1) % 4; buildTools(); invalidate(); }, S.onion);
    if (S.onion) mk(S.ostep + 'コマ', 'オニオンスキンの残像の間隔', () => { S.ostep = S.ostep % 4 + 1; buildTools(); invalidate(); });
    const f = el('input'); f.type = 'number'; f.min = 0; f.step = 1; f.style.width = '70px'; f.title = '現在のフレーム番号(入力で移動)'; f.setAttribute('aria-label', 'フレーム'); f.onchange = () => seek(num(f.value, 0) / comp().fps); V.frame = f; t.append(f);
    V.tc = el('span', '', ''); V.tc.style.minWidth = '110px'; t.append(V.tc); V.fpsL = el('span', '', ''); V.fpsL.style.opacity = '.7'; t.append(V.fpsL);
    t.append(el('span', 'sep'));
    mk('グリッド', 'グリッド表示', () => { S.grid = !S.grid; buildTools(); invalidate(); }, S.grid); mk('セーフ', 'セーフエリア表示', () => { S.safe = !S.safe; buildTools(); invalidate(); }, S.safe);
    const z = el('select'); z.title = 'ズーム'; [['fit', '画面に合わせる'], ['0.25', '25%'], ['0.5', '50%'], ['1', '100%'], ['2', '200%']].forEach(([v, n]) => z.append(new Option(n, v))); z.value = ''; z.onchange = () => { if (z.value === 'fit') fitView(); else zoomTo(+z.value); z.value = ''; }; z.prepend(new Option('ズーム', '')); z.value = ''; t.append(z);
    const q = el('select'); q.title = 'プレビュー品質(編集用の描画解像度)'; [['1', 'フル'], ['0.5', '1/2'], ['0.25', '1/4']].forEach(([v, n]) => q.append(new Option('品質 ' + n, v))); q.value = String(S.q); q.onchange = () => { S.q = +q.value; invalidate(); }; t.append(q);
    if (V.frame) updTime();
  }
  function buildTLHead() {
    const h = $('#ae-tlh'); h.innerHTML = '';
    const mk = (t, tt, fn, on) => { const b = el('button', 'b' + (on ? ' on' : ''), t); b.type = 'button'; b.title = tt; b.onclick = fn; h.append(b); return b; };
    mk('自動キー', '自動キーフレーム: ONの間、値を変えると現在時刻にキーフレームが打たれます', () => { S.auto = !S.auto; buildTLHead(); }, S.auto);
    mk('▲', '選択レイヤーを1つ前面へ', () => moveLayer('up')); mk('▼', '選択レイヤーを1つ背面へ', () => moveLayer('down'));
    mk('＋', 'レイヤーを追加', ev => { const rc = ev.currentTarget.getBoundingClientRect(); popMenu([['テキスト', () => menuAdd('t')], ['長方形', () => menuAdd('r')], ['楕円', () => menuAdd('e')], ['平面', () => menuAdd('s')], ['ヌル', () => menuAdd('n')]], rc.left, rc.bottom); });
    mk('－', 'タイムラインを縮小', () => { S.pps = clamp(S.pps / 1.4, 4, 800); invalidate(); }); mk('＋', 'タイムラインを拡大', () => { S.pps = clamp(S.pps * 1.4, 4, 800); invalidate(); }); mk('全体', 'タイムライン全体を表示', fitTL);
    mk('キー補間', '選択したキーフレームの補間方法', ev => { const rc = ev.currentTarget.getBoundingClientRect(); popMenu(C.INTERP.map(([k, n]) => [n, () => setInterp(k)]), rc.left, rc.bottom); });
    mk('キー削除', '選択したキーフレームを削除 (Delete)', delKeys);
    const s = el('span', '', ''); s.style.cssText = 'opacity:.7;margin-left:6px'; s.id = 'ae-tlinfo'; h.append(s);
  }
  function menuAdd(k) {
    const c = comp();
    if (k === 't') addLayer('text', { name: 'テキスト', text: 'テキスト', color: '#ffffff', stroke: '#000000', sw: 0, font: FONTS[4], align: 'left', lh: 1.2 });
    else if (k === 'r') newShape('rect', c.w / 2, c.h / 2, 400, 300); else if (k === 'e') newShape('ellipse', c.w / 2, c.h / 2, 400, 300);
    else if (k === 's') addLayer('solid', { name: '平面', w: c.w, h: c.h, color: '#808080' }); else addLayer('null', { name: 'ヌル' });
  }

  /* ---- 左パネル(素材・コンポジション) ---- */
  function refreshLeft() {
    const p = V.left; p.innerHTML = '';
    const h1 = el('h4', '', '素材'); const ib = el('button', 'b', '読込'); ib.type = 'button'; ib.title = '画像・SVGを読み込む'; ib.onclick = () => $('#ae-f2').click(); h1.append(el('span', 'ae-sp'), ib); p.append(h1);
    const sr = el('input'); sr.type = 'text'; sr.placeholder = '素材を検索'; sr.value = assetFilter; sr.style.cssText = 'margin:4px 8px;width:calc(100% - 16px)'; sr.oninput = () => { assetFilter = sr.value; fillAssets(); }; p.append(sr);
    V.assets = el('div', 'scr'); V.assets.style.flex = '1.2'; p.append(V.assets); fillAssets();
    const hs = el('h4', '', 'スプライト'); const rb = el('button', 'b', '更新'); rb.type = 'button'; rb.title = 'コスチュームエディターのスプライト一覧を読み直す'; rb.onclick = () => { C.clearCos(); refreshLeft(); invalidate(); }; hs.append(el('span', 'ae-sp'), rb); p.append(hs);
    const sl = el('div', 'scr'); sl.style.flex = '1'; p.append(sl); const sps = C.spAll().filter(q => q.cs && q.cs.length);
    if (!sps.length) sl.append(el('div', 'sec', '<small style="opacity:.7">コスチュームエディターのスプライトがここに並びます。ダブルクリックでレイヤーに配置します。</small>'));
    sps.forEach(q => {
      const d = el('div', 'asset'), cv = el('canvas'); cv.width = 34; cv.height = 34; cv.style.cssText = 'width:34px;height:34px;background:#0006;border-radius:3px;flex:none'; C.cosThumb(cv, q.cs[clamp(q.ci | 0, 0, q.cs.length - 1)]);
      const nm = el('span', 'nm', esc(q.stage ? 'ステージ(背景)' : q.n) + '<small>コスチューム ' + q.cs.length + '個</small>'); d.append(cv, nm); d.title = 'ダブルクリックでレイヤーに配置(コスチュームは参照のみ。元データは変わりません)'; d.ondblclick = () => addSpriteLayer(q);
      const ad = el('button', 'sm', '＋'); ad.type = 'button'; ad.title = 'スプライトのレイヤーとして配置'; ad.onclick = () => addSpriteLayer(q); d.append(ad); sl.append(d);
    });
    const h2 = el('h4', '', 'コンポジション'); const nb = el('button', 'b', '＋'); nb.type = 'button'; nb.title = '新規コンポジション'; nb.onclick = () => compDlg(null); h2.append(el('span', 'ae-sp'), nb); p.append(h2);
    const cl = el('div', 'scr');
    C.P.comps.forEach(c => {
      const d = el('div', 'cmp' + (c.id === S.comp ? ' on' : ''), '<span style="flex:1;min-width:0">' + esc(c.name) + '<small>' + c.w + '×' + c.h + ' / ' + c.fps + 'fps / ' + fmt(c.dur) + '秒</small></span>');
      d.onclick = () => { if (S.comp !== c.id) { S.comp = c.id; S.sel = []; S.t = 0; S.ks.clear(); fitView(); refreshAll(); } }; d.ondblclick = () => compDlg(c); d.title = 'ダブルクリックで設定';
      const pb = el('button', 'sm', '配'); pb.type = 'button'; pb.title = '現在のコンポジションにレイヤーとして配置'; pb.onclick = ev => { ev.stopPropagation(); if (c.id !== S.comp) placeComp(c.id); }; d.append(pb); cl.append(d);
    });
    p.append(cl);
  }
  function fillAssets() {
    const w = V.assets; w.innerHTML = ''; const q = assetFilter.trim().toLowerCase(), list = C.P.assets.filter(a => !q || a.name.toLowerCase().includes(q));
    if (!list.length) w.append(el('div', 'sec', '<small style="opacity:.7">' + (C.P.assets.length ? '該当なし' : '「読込」で画像・SVGを追加。ダブルクリックでレイヤーに配置します。') + '</small>'));
    list.forEach(a => {
      const d = el('div', 'asset', '<img alt="" src="' + a.data + '"><span class="nm">' + esc(a.name) + '<small>' + (a.kind === 'svg' ? 'SVG' : '画像') + ' ' + a.w + '×' + a.h + '</small></span>');
      d.ondblclick = () => addAssetLayer(a); d.title = 'ダブルクリックでレイヤーに配置';
      const ad = el('button', 'sm', '＋'); ad.type = 'button'; ad.title = 'レイヤーとして配置'; ad.onclick = () => addAssetLayer(a);
      const dl = el('button', 'sm', '✕'); dl.type = 'button'; dl.title = '素材を削除(使用中のレイヤーは参照切れになります)'; dl.onclick = async () => { const used = C.P.comps.some(c => c.layers.some(l => l.asset === a.id)); if (used && !(await confirmDlg('この素材は使われています。削除すると参照切れになります(あとで再指定できます)。削除しますか?'))) return; C.P.assets = C.P.assets.filter(x => x.id !== a.id); IMG.delete(a.id); S.dirty = true; refreshAll(); };
      d.append(ad, dl); w.append(d);
    });
  }

  /* ---- 右パネル(プロパティ / エフェクト / グラフ) ---- */
  function refreshRight() {
    const p = V.right; p.innerHTML = '';
    const t = el('div', 'tabs'); [['prop', 'プロパティ'], ['fx', 'エフェクト'], ['graph', 'グラフ']].forEach(([k, n]) => { const b = el('button', S.tab === k ? 'on' : '', n); b.type = 'button'; b.onclick = () => { S.tab = k; refreshRight(); invalidate(); }; t.append(b); }); p.append(t);
    V.pr = []; V.cosUpd = null; const body = el('div', 'scr'); p.append(body); V.rbody = body;
    if (S.tab === 'prop') buildProps(body); else if (S.tab === 'fx') buildFxTab(body); else buildGraphTab(body);
  }
  function prow(body, L, key, label, big) {
    const [, lb, , step, mn, mx] = propInfo(L, key); const p = C.gp(L, key, defOf(L, key)), r = el('div', 'pr');
    const sw = el('button', 'sw' + (p.k.length ? ' on' : ''), '⏱'); sw.type = 'button'; sw.title = 'ストップウォッチ: キーフレームのアニメーションを ON / OFF'; sw.onclick = () => toggleWatch(L, key);
    const i = el('input'); i.type = 'number'; i.step = step; if (mn != null) i.min = mn; if (mx != null) i.max = mx; i.setAttribute('aria-label', label || lb);
    i.onchange = () => { setProp(L, key, num(i.value, p.v)); commit(); refreshAll(); };
    const pk = el('button', 'sm', '◀'), nk = el('button', 'sm', '▶'), ak = el('button', 'sm', '◆'); [pk, nk, ak].forEach(b => { b.type = 'button'; });
    pk.title = '前のキーフレームへ'; nk.title = '次のキーフレームへ'; ak.title = '現在時刻にキーフレームを追加';
    pk.onclick = () => { const k = [...p.k].reverse().find(q => q.t < S.t - 1e-6); if (k) seek(k.t); }; nk.onclick = () => { const k = p.k.find(q => q.t > S.t + 1e-6); if (k) seek(k.t); }; ak.onclick = () => addKeyNow(L, key);
    r.append(el('span', 'lb', esc(label || lb)), pk, ak, nk, i, sw); body.append(r); V.pr.push({ i, L, key, sw }); r.onclick = () => { S.gprop = { id: L.id, key }; };
    return r;
  }
  const sec = (body, title) => { const s = el('div', 'sec'); if (title) s.append(el('b', '', esc(title))); body.append(s); return s; };
  const row = (parent, label, ctl) => { const r = el('div', 'pr'); r.append(el('span', 'lb', esc(label)), ctl); parent.append(r); return r; };
  function colorIn(v, fn) { const i = el('input'); i.type = 'color'; i.value = /^#[0-9a-f]{6}$/i.test(v) ? v : '#808080'; i.oninput = () => fn(i.value); i.onchange = () => { fn(i.value); commit(); }; return i; }
  function selIn(opts, v, fn) { const s = el('select'); opts.forEach(([k, n]) => s.append(new Option(n, k))); s.value = v; s.onchange = () => { fn(s.value); }; return s; }
  function numIn(v, fn, o) { const i = el('input'); i.type = 'number'; i.value = fmt(v); Object.assign(i, o || {}); i.onchange = () => { fn(num(i.value, v)); }; return i; }
  const JSEX = [
    ['例を選ぶ…', ''],
    ['ゆらゆら揺れる', '// 左右に15度ゆれる\nme.rot += Math.sin(t * 4) * 15;'],
    ['跳ねる', '// 1秒に2回、200px跳ねる\nme.y -= Math.abs(Math.sin(t * Math.PI * 2)) * 200;'],
    ['円を描いて回る', '// 半径150px、2秒で1周\nme.x += Math.cos(t * Math.PI) * 150;\nme.y += Math.sin(t * Math.PI) * 150;'],
    ['フェードイン', '// 最初の1秒でだんだん現れる\nme.op = Math.min(1, t) * 100;'],
    ['雪を降らせる(描画)', "// 平面レイヤー向け。rand(番号) は毎回同じ値になる乱数\nme.draw = (ctx, w, h) => {\n  ctx.fillStyle = '#fff';\n  for (let i = 0; i < 150; i++) {\n    const x = rand(i) * w + Math.sin(t + i) * 20;\n    const y = (rand(i + 500) * h + t * (60 + rand(i + 900) * 90)) % h;\n    ctx.beginPath();\n    ctx.arc(x, y, 2 + rand(i + 300) * 4, 0, Math.PI * 2);\n    ctx.fill();\n  }\n};"]
  ];
  function buildJsSec(body, L) {
    const s = sec(body, 'JavaScript'), ta = el('textarea'), msg = el('div'), run = el('button', 'sm', '実行'), off = el('button', 'sm', '削除');
    ta.value = L.js || ''; ta.rows = 9; ta.spellcheck = false; ta.style.cssText = 'width:100%;font-family:monospace;font-size:16px;white-space:pre';
    ta.placeholder = '例: me.rot = t * 90;';
    const state = () => { const e = C.jsErr.get(L.id); msg.className = e || (L.js && !C.jsOK.has(L.js)) ? 'bad' : ''; msg.textContent = e ? 'エラー: ' + e : !L.js ? '' : C.jsOK.has(L.js) ? '実行中' : 'まだ実行していません。内容を確認し、信頼できる場合だけ「実行」を押してください。'; };
    run.type = off.type = 'button';
    run.onclick = () => { L.js = ta.value.trim(); if (!L.js) delete L.js; else { C.trustJS(L.js); C.jsErr.delete(L.id); const me = C.runJS(L, S.t); if (me && me.draw) try { me.draw(document.createElement('canvas').getContext('2d'), comp().w, comp().h); } catch (e) { C.jsErr.set(L.id, e.message); } } commit(); state(); invalidate(); };
    off.onclick = () => { delete L.js; ta.value = ''; C.jsErr.delete(L.id); commit(); state(); invalidate(); };
    const help = el('details'); help.innerHTML = '<summary>使い方</summary><div style="line-height:1.7">コードはコマごとに実行され、このレイヤーを動かします。<br><b>t</b> 時間(秒) / <b>f</b> コマ番号 / <b>fps</b><br><b>W, H</b> 画面の幅と高さ<br><b>me.x, me.y</b> 位置 / <b>me.sx, me.sy</b> 拡大率(%) / <b>me.rot</b> 回転(度) / <b>me.op</b> 不透明度(%)<br>最初はキーフレームの値が入っているので、<b>+=</b> なら手付けの動きに足せます。<br><b>me.draw = (ctx, w, h) =&gt; { }</b> と書くと、レイヤーの中身の代わりに Canvas で自由に描けます。<br><b>rand(番号)</b> は0〜1の固定の乱数です。Math.random() は書き出しのたびに結果が変わります。<br>終わらないループ(while(true) など)を書くと画面が固まるので注意してください。</div>';
    s.append(help, selIn(JSEX.map((e, i) => [String(i), e[0]]), '0', v => { if (+v) ta.value = JSEX[+v][1]; }), ta, run, off, msg); state();
  }

  function buildProps(body) {
    const L = prim(), c = comp();
    if (!L) { const s = sec(body, 'コンポジション'); s.innerHTML += '<div>' + esc(c.name) + '</div><small>' + c.w + '×' + c.h + ' / ' + c.fps + 'fps / ' + fmt(c.dur) + '秒</small>'; const b = el('button', 'b', '設定…'); b.type = 'button'; b.style.marginTop = '6px'; b.onclick = () => compDlg(c); s.append(b); body.append(el('div', 'sec', '<small style="opacity:.7">レイヤーを選ぶと、座標・サイズ・回転・不透明度などを編集できます。</small>')); return; }
    const hd = sec(body, LTYPE[L.type] + 'レイヤー' + (S.sel.length > 1 ? '(' + S.sel.length + '個選択中。編集は先頭の1つ)' : ''));
    const nm = el('input'); nm.type = 'text'; nm.value = L.name; nm.style.width = '100%'; nm.onchange = () => { L.name = nm.value || L.name; commit(); refreshTL(); }; hd.append(nm);
    if (missing(L) && L.type !== 'sprite') {
      const w = el('div', 'bad', '素材の参照切れ。別の素材を指定してください: '); const s = selIn([['', '(選択)'], ...C.P.assets.filter(a => a.kind === L.type).map(a => [a.id, a.name])], '', v => { if (v) { L.asset = v; commit(); refreshAll(); } }); w.append(s); hd.append(w);
    }
    const tm = sec(body, '時間・合成');
    row(tm, '開始(秒)', numIn(L.in, v => { L.in = clamp(v, 0, L.out - 1 / c.fps); commit(); refreshAll(); }, { step: 1 / c.fps }));
    row(tm, '終了(秒)', numIn(L.out, v => { L.out = Math.max(v, L.in + 1 / c.fps); commit(); refreshAll(); }, { step: 1 / c.fps }));
    row(tm, 'ブレンドモード', selIn(BLENDS.map(b => [b[0], b[1]]), L.blend, v => { L.blend = v; commit(); invalidate(); }));
    const desc = new Set(); (function walk(id) { c.layers.forEach(q => { if (q.parent === id && !desc.has(q.id)) { desc.add(q.id); walk(q.id); } }); })(L.id);
    row(tm, '親レイヤー', selIn([['', 'なし'], ...c.layers.filter(q => q.id !== L.id && !desc.has(q.id)).map(q => [q.id, q.name])], L.parent || '', v => { L.parent = v || null; commit(); refreshAll(); }));
    if (L.type === 'sprite') buildCostumeSec(body, L);
    if (L.type !== 'null') buildJsSec(body, L);
    const tr = sec(body, '変換'); PROPS.forEach(([k]) => prow(tr, L, k));
    if (L.type === 'text') {
      const s = sec(body, 'テキスト'); const ta = el('textarea'); ta.value = L.text || ''; ta.oninput = () => { L.text = ta.value; L.name = (ta.value.split('\n')[0] || 'テキスト').slice(0, 30); invalidate(); }; ta.onchange = () => { commit(); refreshTL(); }; s.append(ta);
      row(s, 'フォント', selIn(FONTS.map((f, i) => [String(i), f.split(',')[0].replace(/"/g, '')]), String(Math.max(0, FONTS.indexOf(L.font))), v => { L.font = FONTS[+v]; commit(); invalidate(); }));
      TEXTP.forEach(([k]) => prow(s, L, k));
      row(s, '行間(倍)', numIn(L.lh || 1.2, v => { L.lh = clamp(v, .5, 5); commit(); invalidate(); }, { step: .1 }));
      row(s, '配置', selIn([['left', '左'], ['center', '中央'], ['right', '右']], L.align || 'left', v => { L.align = v; commit(); invalidate(); }));
      const bi = el('span'); [['bold', '太字'], ['italic', '斜体']].forEach(([k, n]) => { const b = el('button', 'b' + (L[k] ? ' on' : ''), n); b.type = 'button'; b.onclick = () => { L[k] = !L[k]; commit(); refreshAll(); }; bi.append(b); }); row(s, '書体', bi);
      row(s, '塗り', colorIn(L.color || '#ffffff', v => { L.color = v; invalidate(); })); row(s, '縁取りの色', colorIn(L.stroke || '#000000', v => { L.stroke = v; invalidate(); }));
      row(s, '縁取りの太さ', numIn(L.sw || 0, v => { L.sw = Math.max(0, v); commit(); invalidate(); }, { min: 0, step: .5 }));
    } else if (L.type === 'shape') {
      const s = sec(body, 'シェイプ(' + SHAPES[L.kind] + ')');
      row(s, '幅', numIn(L.w, v => { L.w = Math.max(1, v); commit(); invalidate(); }, { min: 1 })); row(s, '高さ', numIn(L.h, v => { L.h = Math.max(1, v); commit(); invalidate(); }, { min: 1 }));
      if (L.kind === 'rect') row(s, '角丸', numIn(L.round || 0, v => { L.round = Math.max(0, v); commit(); invalidate(); }, { min: 0 }));
      if (L.kind === 'polygon' || L.kind === 'star') row(s, '頂点数', numIn(L.pts || 5, v => { L.pts = clamp(Math.round(v), 3, 60); commit(); invalidate(); }, { min: 3, max: 60 }));
      if (L.kind === 'star') row(s, '内側の半径(%)', numIn(L.inner == null ? 45 : L.inner, v => { L.inner = clamp(v, 5, 95); commit(); invalidate(); }, { min: 5, max: 95 }));
      const fo = el('input'); fo.type = 'checkbox'; fo.checked = L.fill !== false; fo.onchange = () => { L.fill = fo.checked; commit(); invalidate(); }; row(s, '塗りあり', fo);
      row(s, '塗りの色', colorIn(L.color || '#855cd6', v => { L.color = v; invalidate(); })); row(s, '線の色', colorIn(L.stroke || '#001026', v => { L.stroke = v; invalidate(); }));
      row(s, '線幅', numIn(L.sw || 0, v => { L.sw = Math.max(0, v); commit(); invalidate(); }, { min: 0, step: .5 }));
      row(s, '線の結合', selIn([['miter', '角'], ['round', '丸'], ['bevel', '面取り']], L.join || 'miter', v => { L.join = v; commit(); invalidate(); }));
    } else if (L.type === 'solid') {
      const s = sec(body, '平面'); row(s, '色', colorIn(L.color || '#808080', v => { L.color = v; invalidate(); }));
      row(s, '幅', numIn(L.w, v => { L.w = Math.max(1, v); commit(); invalidate(); }, { min: 1 })); row(s, '高さ', numIn(L.h, v => { L.h = Math.max(1, v); commit(); invalidate(); }, { min: 1 }));
    }
    updVals();
  }
  function buildFxTab(body) {
    const L = prim(); if (!L) { body.append(el('div', 'sec', '<small style="opacity:.7">レイヤーを選ぶとエフェクトを追加できます。</small>')); return; }
    const s = sec(body, 'エフェクトを追加'); s.append(selIn([['', '(選択)'], ...Object.keys(FX).map(k => [k, FX[k].n])], '', v => { if (v) addFx(v); }));
    if (!('filter' in CanvasRenderingContext2D.prototype)) s.append(el('div', 'bad', 'このブラウザは描画フィルター(ぼかし等)に未対応です。画面揺れのみ有効です。'));
    L.fx.forEach((e, idx) => {
      const x = sec(body, ''); const h = el('div', 'pr'); const on = el('input'); on.type = 'checkbox'; on.checked = e.on; on.title = '有効 / 無効'; on.onchange = () => { e.on = on.checked; commit(); invalidate(); };
      const up = el('button', 'sm', '▲'), dn = el('button', 'sm', '▼'), del = el('button', 'sm', '✕'); [up, dn, del].forEach(b => { b.type = 'button'; }); up.title = '順序を上へ'; dn.title = '順序を下へ'; del.title = 'エフェクトを削除';
      up.onclick = () => { if (idx) { [L.fx[idx - 1], L.fx[idx]] = [L.fx[idx], L.fx[idx - 1]]; commit(); refreshAll(); } }; dn.onclick = () => { if (idx < L.fx.length - 1) { [L.fx[idx + 1], L.fx[idx]] = [L.fx[idx], L.fx[idx + 1]]; commit(); refreshAll(); } };
      del.onclick = () => { L.fx.splice(idx, 1); Object.keys(L.p).forEach(k => { if (k.startsWith('fx.' + e.id + '.')) delete L.p[k]; }); commit(); refreshAll(); };
      h.append(on, el('b', 'lb', esc(FX[e.type].n)), up, dn, del); x.append(h);
      if (FX[e.type].color) row(x, '色', colorIn(e.color, v => { e.color = v; invalidate(); }));
      FX[e.type].p.forEach(([k]) => prow(x, L, 'fx.' + e.id + '.' + k));
    });
    updVals();
  }
  function updVals() {
    if (V.cosUpd) V.cosUpd();
    (V.pr || []).forEach(({ i, L, key, sw }) => { const p = L.p[key]; if (document.activeElement !== i) i.value = fmt(C.pv(L, key, S.t, defOf(L, key))); if (sw) sw.classList.toggle('on', !!(p && p.k.length)); });
  }

  /* ---- 全体の更新 ---- */
  function refreshAll() { refreshLeft(); refreshRight(); refreshTL(); updTime(); invalidate(); }
  function invalidate() { if (!raf && S.open) raf = requestAnimationFrame(draw); }
  function updTime() { const c = comp(); if (V.frame && document.activeElement !== V.frame) V.frame.value = Math.round(S.t * c.fps); if (V.tc) V.tc.textContent = tcOf(S.t, c.fps) + ' / ' + tcOf(c.dur, c.fps); if (V.fpsL) V.fpsL.textContent = S.playing ? Math.round(S.fps) + ' fps' : ''; }
  function seek(t) { const c = comp(); S.t = clamp(Math.round(t * c.fps) / c.fps, 0, Math.max(0, c.dur - 1 / c.fps)); updTime(); invalidate(); }
  function togglePlay() {
    S.playing = !S.playing; lastTick = 0; const c = comp(); if (S.playing) { const R = S.range || [0, c.dur]; if (S.t >= R[1] - 1 / c.fps || S.t < R[0]) S.t = R[0]; }
    buildTools(); invalidate();
  }
  function tick(now) {
    if (!S.playing) return; const c = comp(), R = S.range || [0, c.dur];
    if (lastTick) { const dt = (now - lastTick) / 1000; S.t += dt; if (S.t >= R[1]) { if (S.loop) S.t = R[0] + ((S.t - R[0]) % Math.max(1 / c.fps, R[1] - R[0])); else { S.t = Math.max(R[0], R[1] - 1 / c.fps); S.playing = false; buildTools(); } } fpsN++; if (now - fpsT > 500) { S.fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; updTime(); } } else fpsT = now;
    lastTick = now;
  }

  /* ---- コンポジション画面(表示・選択・移動・回転・拡大縮小・図形作成) ---- */
  const sizeCv = cv => { const d = global.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } return [W, H, d]; };
  function fitView() { const c = comp(), W = V.cv.clientWidth, H = V.cv.clientHeight; if (!W || !H) { S.fitted = false; return; } S.zoom = clamp(Math.min((W - 40) / c.w, (H - 40) / c.h), .02, 8); S.pan = [(W - c.w * S.zoom) / 2, (H - c.h * S.zoom) / 2]; S.fitted = true; invalidate(); }
  function zoomAt(z, cx, cy) { z = clamp(z, .02, 16); const k = z / S.zoom; S.pan = [cx - (cx - S.pan[0]) * k, cy - (cy - S.pan[1]) * k]; S.zoom = z; invalidate(); }
  const zoomTo = z => zoomAt(z, V.cv.clientWidth / 2, V.cv.clientHeight / 2);
  const toComp = (x, y) => [(x - S.pan[0]) / S.zoom, (y - S.pan[1]) / S.zoom];
  const toScr = (x, y) => [x * S.zoom + S.pan[0], y * S.zoom + S.pan[1]];
  function corners(L) {
    const c = comp(), m = C.worldM(L, c, S.t), [w, h] = C.lsize(L, S.t);
    const f = (x, y) => { const q = m.transformPoint(new DOMPoint(x, y)); return toScr(q.x, q.y); };
    return { pts: [f(0, 0), f(w, 0), f(w, h), f(0, h)], anchor: f(C.pv(L, 'ax', S.t, 0), C.pv(L, 'ay', S.t, 0)) };
  }
  function rotHandle(pts) {
    const mid = [(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2], ctr = [(pts[0][0] + pts[2][0]) / 2, (pts[0][1] + pts[2][1]) / 2];
    let dx = mid[0] - ctr[0], dy = mid[1] - ctr[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; return [mid[0] + dx * 30, mid[1] + dy * 30, mid];
  }
  /* ---- オニオンスキン(前=赤・次=緑の残像。再生中と書き出しには出ない) ---- */
  let ocA = null, ocB = null;
  function drawOnion(c, ctx, W, H, k, z, ox, oy, d) {
    ocA = ocA || document.createElement('canvas'); ocB = ocB || document.createElement('canvas');
    const w = V.oc.width, h = V.oc.height; [ocA, ocB].forEach(v => { if (v.width !== w || v.height !== h) { v.width = w; v.height = h; } });
    const a = ocA.getContext('2d'), b = ocB.getContext('2d'), ids = new Set(S.sel);
    const only = ids.size ? { ...c, layers: c.layers.map(L => ids.has(L.id) ? L : { ...L, vis: false }) } : c;
    for (let n = S.onion; n >= 1; n--) for (const dir of [-1, 1]) {
      const t = (Math.round(S.t * c.fps) + dir * n * S.ostep) / c.fps; if (t < 0 || t >= c.dur) continue;
      C.renderComp(only, a, t, k, 0, false, { x: ox * d * S.q, y: oy * d * S.q });
      b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, w, h); b.drawImage(ocA, 0, 0);
      b.globalCompositeOperation = 'source-atop'; b.globalAlpha = .65; b.fillStyle = dir < 0 ? '#ff3b4e' : '#22c55e'; b.fillRect(0, 0, w, h); b.globalAlpha = 1;
      ctx.globalAlpha = .45 / n; ctx.drawImage(ocB, 0, 0, W, H); ctx.globalAlpha = 1;
    }
  }
  /* 選択レイヤー(未選択なら全レイヤー)の前後のキーフレームへ移動 */
  function jumpKey(d) {
    const Ls = S.sel.length ? sels() : comp().layers, ts = Ls.flatMap(L => Object.values(L.p).flatMap(p => p.k.map(q => q.t))).sort((x, y) => x - y);
    if (d < 0) ts.reverse(); const t = ts.find(x => d * (x - S.t) > 1e-6); if (t !== undefined) seek(t);
  }
  /* パラパラ配置: 表示中のコスチュームから順に、指定コマ数ごとのキーを範囲の終わりまで並べて繰り返す */
  function flipKeys(L, step) {
    const sp = C.spOf(L), c = comp(), fps = c.fps; if (!sp || !sp.cs || !sp.cs.length) return;
    const t0 = Math.max(Math.round(S.t * fps) / fps, L.in), end = Math.min(S.range ? S.range[1] : c.dur, L.out), first = C.cosIndexAt(L, t0);
    if (t0 >= end - 1e-6) return;
    const p = C.gp(L, 'cos', 0);
    if (!p.k.length && t0 > L.in + 1e-6) C.putKey(L, 'cos', L.in, first, 0, fps);
    const after = p.k.some(q => q.t >= end - 1e-6), last = C.cosIndexAt(L, end);
    p.k = p.k.filter(q => q.t < t0 - 1e-6 || q.t >= end - 1e-6); S.ks.clear();
    for (let n = 0; t0 + n * step / fps < end - 1e-6; n++) C.putKey(L, 'cos', t0 + n * step / fps, (first + n) % sp.cs.length, 0, fps);
    if (!after && end < L.out - 1e-6) C.putKey(L, 'cos', end, last, 0, fps);
    S.exp.add(L.id); commit(); refreshAll();
  }

  function drawView() {
    const c = comp(), cv = V.cv, [W, H, d] = sizeCv(cv), ctx = V.ctx; if (!S.fitted) fitView();
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = '#14171f'; ctx.fillRect(0, 0, W, H);
    /* 画面に見えている範囲だけを、画面の解像度(ズーム×端末の解像度)で描く → どれだけ拡大・縮小しても高画質。品質1/2・1/4は画面解像度の何分の一かで描く */
    const z = S.zoom, ox = S.pan[0], oy = S.pan[1], q = S.q, ow = Math.max(1, Math.round(W * d * q)), oh = Math.max(1, Math.round(H * d * q)); if (V.oc.width !== ow || V.oc.height !== oh) { V.oc.width = ow; V.oc.height = oh; }
    C.renderComp(c, V.octx, S.playing ? Math.floor(S.t * c.fps + 1e-6) / c.fps : S.t, z * d * q, 0, true, { x: ox * d * q, y: oy * d * q });
    ctx.imageSmoothingEnabled = true; ctx.drawImage(V.oc, 0, 0, W, H);
    if (S.onion && !S.playing) drawOnion(c, ctx, W, H, z * d * q, z, ox, oy, d);
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 1; ctx.strokeRect(ox + .5, oy + .5, c.w * z, c.h * z);
    if (S.grid) { const g = 100 * z >= 10 ? 100 : 500; ctx.strokeStyle = '#ffffff22'; ctx.beginPath(); for (let x = 0; x <= c.w; x += g) { ctx.moveTo(ox + x * z, oy); ctx.lineTo(ox + x * z, oy + c.h * z); } for (let y = 0; y <= c.h; y += g) { ctx.moveTo(ox, oy + y * z); ctx.lineTo(ox + c.w * z, oy + y * z); } ctx.stroke(); }
    if (S.safe) { ctx.strokeStyle = '#ffd16688'; [.9, .8].forEach(k => ctx.strokeRect(ox + c.w * z * (1 - k) / 2, oy + c.h * z * (1 - k) / 2, c.w * z * k, c.h * z * k)); }
    sels().forEach((L, i) => {
      if (!L.vis || !C.alive(L, S.t)) return; const g = corners(L); ctx.strokeStyle = '#855cd6'; ctx.lineWidth = 1.5; ctx.beginPath(); g.pts.forEach((p, j) => j ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.closePath(); ctx.stroke();
      const a = g.anchor; ctx.beginPath(); ctx.moveTo(a[0] - 6, a[1]); ctx.lineTo(a[0] + 6, a[1]); ctx.moveTo(a[0], a[1] - 6); ctx.lineTo(a[0], a[1] + 6); ctx.stroke();
      if (i === 0 && !L.lock) { ctx.fillStyle = '#fff'; g.pts.forEach(p => { ctx.fillRect(p[0] - 5, p[1] - 5, 10, 10); ctx.strokeRect(p[0] - 5, p[1] - 5, 10, 10); }); const r = rotHandle(g.pts); ctx.beginPath(); ctx.moveTo(r[2][0], r[2][1]); ctx.lineTo(r[0], r[1]); ctx.stroke(); ctx.beginPath(); ctx.arc(r[0], r[1], 6, 0, 7); ctx.fill(); ctx.stroke(); }
    });
    if (V.pv) { const p = V.pv; ctx.strokeStyle = '#fff'; ctx.setLineDash([5, 4]); const a = toScr(p[0], p[1]), b = toScr(p[2], p[3]); ctx.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])); ctx.setLineDash([]); }
  }
  function hitTest(p) {
    const c = comp(), memo = new Map();
    for (const L of c.layers) {
      if (!L.vis || L.lock || !C.alive(L, S.t)) continue; const [w, h] = C.lsize(L, S.t), q = C.worldM(L, c, S.t, memo).inverse().transformPoint(new DOMPoint(p[0], p[1]));
      if (q.x >= 0 && q.x <= w && q.y >= 0 && q.y <= h) return L;
    }
    return null;
  }
  function selChanged() { refreshRight(); refreshTL(); invalidate(); }
  function buildViewEvents() {
    const cv = V.cv, ptrs = new Map(); let drag = null, pinch = null;
    cv.addEventListener('contextmenu', e => { e.preventDefault(); const h = hitTest(toComp(e.offsetX, e.offsetY)); if (h && !S.sel.includes(h.id)) { S.sel = [h.id]; selChanged(); } popMenu([['複製', dupLayers], ['削除', delLayers], ['1つ前面へ', () => moveLayer('up')], ['1つ背面へ', () => moveLayer('down')], ['プリコンポーズ', precompose]], e.clientX, e.clientY); });
    cv.addEventListener('wheel', e => { e.preventDefault(); if (e.shiftKey) { S.pan[0] -= e.deltaY; invalidate(); } else zoomAt(S.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)), e.offsetX, e.offsetY); }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.offsetX, e.offsetY]); closePop();
      if (ptrs.size === 2) { drag = null; V.pv = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: S.zoom, pan: S.pan.slice(), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; return; }
      if (ptrs.size > 2) return;
      const p = toComp(e.offsetX, e.offsetY), c = comp();
      if (S.tool === 'h' || S.space || e.button === 1) { drag = { k: 'pan', x0: e.offsetX, y0: e.offsetY, pan0: S.pan.slice() }; return; }
      if (['r', 'e', 'p', 's'].includes(S.tool)) { drag = { k: 'create', p0: p }; V.pv = [p[0], p[1], p[0], p[1]]; return; }
      if (S.tool === 't') { addLayer('text', { name: 'テキスト', text: 'テキスト', color: '#ffffff', stroke: '#000000', sw: 0, font: FONTS[4], align: 'left', lh: 1.2 }, p); S.tool = 'v'; S.tab = 'prop'; buildTools(); refreshRight(); const ta = V.right.querySelector('textarea'); if (ta) { ta.focus(); ta.select(); } return; }
      const P0 = prim();
      if (P0 && !P0.lock && C.alive(P0, S.t)) {
        const g = corners(P0), sp = [e.offsetX, e.offsetY], r = rotHandle(g.pts), near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 13;
        const ac = C.worldM(P0, c, S.t).transformPoint(new DOMPoint(C.pv(P0, 'ax', S.t, 0), C.pv(P0, 'ay', S.t, 0))), acP = [ac.x, ac.y];
        if (near(sp, r)) { drag = { k: 'rot', L: P0, ac: acP, a0: Math.atan2(p[1] - acP[1], p[0] - acP[0]), r0: C.pv(P0, 'rot', S.t, 0), moved: false }; return; }
        if (g.pts.some(q => near(sp, q))) { drag = { k: 'scale', L: P0, ac: acP, d0: Math.hypot(p[0] - acP[0], p[1] - acP[1]) || 1, sx0: C.pv(P0, 'sx', S.t, 100), sy0: C.pv(P0, 'sy', S.t, 100), moved: false }; return; }
      }
      const h = hitTest(p);
      if (h) { if (e.shiftKey) { S.sel = S.sel.includes(h.id) ? S.sel.filter(i => i !== h.id) : [...S.sel, h.id]; selChanged(); } else if (!S.sel.includes(h.id)) { S.sel = [h.id]; selChanged(); } }
      else { if (!e.shiftKey && S.sel.length) { S.sel = []; selChanged(); } drag = { k: 'pan0', x0: e.offsetX, y0: e.offsetY, pan0: S.pan.slice(), moved: false }; if (S.sel.length) drag = null; return; }
      const items = sels().filter(L => !L.lock).map(L => { const par = L.parent && c.layers.find(q => q.id === L.parent), pi = par ? C.worldM(par, c, S.t).inverse() : new DOMMatrix(); return { L, x0: C.pv(L, 'x', S.t, 0), y0: C.pv(L, 'y', S.t, 0), pi }; });
      drag = { k: 'move', p0: p, items, moved: false };
    });
    cv.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.offsetX, e.offsetY]);
      if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z = clamp(pinch.z * d / pinch.d, .02, 16), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, kx = (pinch.cx - pinch.pan[0]) / pinch.z, ky = (pinch.cy - pinch.pan[1]) / pinch.z; S.zoom = z; S.pan = [cx - kx * z, cy - ky * z]; invalidate(); return; }
      if (!drag) return; const p = toComp(e.offsetX, e.offsetY), c = comp();
      if (drag.k === 'pan' || drag.k === 'pan0') { S.pan = [drag.pan0[0] + e.offsetX - drag.x0, drag.pan0[1] + e.offsetY - drag.y0]; invalidate(); }
      else if (drag.k === 'create') { V.pv = [drag.p0[0], drag.p0[1], p[0], p[1]]; invalidate(); }
      else if (drag.k === 'move') {
        const dx = p[0] - drag.p0[0], dy = p[1] - drag.p0[1]; if (!drag.moved && Math.hypot(dx, dy) * S.zoom < 3) return; drag.moved = true;
        drag.items.forEach(it => { const a = it.pi.transformPoint(new DOMPoint(drag.p0[0], drag.p0[1])), b = it.pi.transformPoint(new DOMPoint(p[0], p[1])); let nx = it.x0 + b.x - a.x, ny = it.y0 + b.y - a.y; if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) ny = it.y0; else nx = it.x0; } setProp(it.L, 'x', nx); setProp(it.L, 'y', ny); }); invalidate();
      } else if (drag.k === 'scale') { const k = (Math.hypot(p[0] - drag.ac[0], p[1] - drag.ac[1]) || 1) / drag.d0; drag.moved = true; setProp(drag.L, 'sx', drag.sx0 * k); setProp(drag.L, 'sy', drag.sy0 * k); invalidate(); }
      else if (drag.k === 'rot') { let dg = (Math.atan2(p[1] - drag.ac[1], p[0] - drag.ac[0]) - drag.a0) * 180 / Math.PI; if (e.shiftKey) dg = Math.round(dg / 15) * 15; drag.moved = true; setProp(drag.L, 'rot', drag.r0 + dg); invalidate(); }
    });
    const end = e => {
      ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; if (ptrs.size === 0 && drag) {
        const d = drag; drag = null;
        if (d.k === 'create') {
          const v = V.pv; V.pv = null; const w = Math.abs(v[2] - v[0]), h = Math.abs(v[3] - v[1]), kind = { r: 'rect', e: 'ellipse', p: 'polygon', s: 'star' }[S.tool];
          if (w < 4 && h < 4) newShape(kind, d.p0[0], d.p0[1], 300, 300); else newShape(kind, (v[0] + v[2]) / 2, (v[1] + v[3]) / 2, Math.max(2, w), Math.max(2, h)); S.tool = 'v'; buildTools();
        } else if (d.moved) { commit(); updVals(); refreshTL(); }
      }
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }

  /* ---- タイムライン ---- */
  const tx = t => (t - S.t0) * S.pps, xt = x => x / S.pps + S.t0, qf = t => Math.round(t * comp().fps) / comp().fps;
  function fitTL() { const w = V.tlc.clientWidth || 600; S.t0 = 0; S.pps = clamp((w - 30) / comp().dur, 4, 800); invalidate(); }
  function buildRows() { const R = []; comp().layers.forEach(L => { R.push({ k: 'l', L }); if (S.exp.has(L.id)) allKeys(L).forEach(key => R.push({ k: 'p', L, key })); }); V.rows = R; }
  function refreshTL() {
    buildRows(); const w = V.tll; w.innerHTML = '';
    V.rows.forEach(r => {
      const L = r.L, d = el('div', 'tr' + (r.k === 'p' ? ' pp' : '') + (S.sel.includes(L.id) && r.k === 'l' ? ' sel' : ''));
      if (r.k === 'l') {
        const ar = el('button', 'ib', S.exp.has(L.id) ? '▾' : '▸'); ar.type = 'button'; ar.title = 'プロパティの展開 / 折りたたみ'; ar.onclick = () => { S.exp.has(L.id) ? S.exp.delete(L.id) : S.exp.add(L.id); refreshTL(); };
        const ey = el('button', 'ib' + (L.vis ? '' : ' off'), '👁'); ey.type = 'button'; ey.title = '表示 / 非表示'; ey.onclick = () => { L.vis = !L.vis; commit(); refreshTL(); invalidate(); };
        const lk = el('button', 'ib' + (L.lock ? '' : ' off'), '🔒'); lk.type = 'button'; lk.title = 'ロック'; lk.onclick = () => { L.lock = !L.lock; commit(); refreshTL(); };
        const cd = el('span', 'cd'); cd.style.background = LCOL[L.type] || '#999'; const nm = el('span', 'tn' + (missing(L) ? ' bad' : ''), esc(L.name)); nm.title = LTYPE[L.type] + '(ダブルクリックで名前変更)';
        nm.onclick = e => { S.sel = e.shiftKey ? (S.sel.includes(L.id) ? S.sel.filter(i => i !== L.id) : [...S.sel, L.id]) : [L.id]; selChanged(); };
        nm.ondblclick = () => { const i = el('input'); i.type = 'text'; i.value = L.name; i.style.cssText = 'flex:1;min-width:0;height:20px'; nm.replaceWith(i); i.focus(); i.select(); const ok = () => { L.name = i.value || L.name; commit(); refreshTL(); }; i.onblur = ok; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.onblur = null; refreshTL(); } }; };
        d.append(ar, ey, lk, cd, nm); d.draggable = true; d.ondragstart = e => { e.dataTransfer.setData('text/plain', L.id); }; d.ondragover = e => e.preventDefault();
        d.ondrop = e => { e.preventDefault(); const id = e.dataTransfer.getData('text/plain'), c = comp(), a = c.layers.findIndex(l => l.id === id), b = c.layers.indexOf(L); if (a < 0 || a === b) return; const [m] = c.layers.splice(a, 1); c.layers.splice(b, 0, m); commit(); refreshAll(); };
        d.oncontextmenu = e => { e.preventDefault(); if (!S.sel.includes(L.id)) { S.sel = [L.id]; selChanged(); } popMenu([['複製', dupLayers], ['削除', delLayers], ['1つ前面へ', () => moveLayer('up')], ['1つ背面へ', () => moveLayer('down')], ['プリコンポーズ', precompose]], e.clientX, e.clientY); };
      } else {
        const [, lb] = propInfo(L, r.key); let label = lb; if (r.key.startsWith('fx.')) { const e = L.fx.find(q => q.id === r.key.split('.')[1]); label = (e ? FX[e.type].n : '') + ': ' + lb; }
        const sw = el('button', 'ib', '⏱'); sw.type = 'button'; sw.title = 'キーフレームのアニメーション ON / OFF'; if (!(L.p[r.key] && L.p[r.key].k.length)) sw.classList.add('off'); sw.onclick = () => toggleWatch(L, r.key);
        const nm = el('span', 'tn', esc(label)); nm.onclick = () => { S.gprop = { id: L.id, key: r.key }; if (S.tab === 'graph') { fitGraph(); invalidate(); } };
        d.append(sw, nm);
      }
      w.append(d);
    });
    const info = $('#ae-tlinfo'); if (info) info.textContent = comp().name + ' / ' + comp().layers.length + 'レイヤー';
    invalidate();
  }
  const keyOf = (L, key) => (L.p[key] ? L.p[key].k : []);
  function drawRuler() {
    const cv = V.ruler, [W, H, d] = sizeCv(cv), ctx = cv.getContext('2d'), c = comp(); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = '#343a52'; ctx.fillRect(0, 0, W, H);
    const steps = [1 / c.fps, 2 / c.fps, 5 / c.fps, .1, .2, .5, 1, 2, 5, 10, 30, 60, 120, 300], st = steps.find(s => s * S.pps >= 70) || 600;
    ctx.fillStyle = '#dfe3f2'; ctx.strokeStyle = '#9aa3b8'; ctx.font = '10px system-ui'; ctx.textBaseline = 'top';
    for (let t = Math.floor(S.t0 / st) * st; tx(t) < W; t += st) { const x = Math.round(tx(t)) + .5; if (x < -50) continue; ctx.beginPath(); ctx.moveTo(x, 12); ctx.lineTo(x, H); ctx.stroke(); ctx.fillText(tcOf(t, c.fps), x + 3, 2); }
    if (S.range) { ctx.fillStyle = '#855cd6'; ctx.fillRect(tx(S.range[0]), H - 5, tx(S.range[1]) - tx(S.range[0]), 5); }
    const px = tx(S.t); ctx.fillStyle = '#ff5c7a'; ctx.beginPath(); ctx.moveTo(px - 6, 0); ctx.lineTo(px + 6, 0); ctx.lineTo(px, 10); ctx.fill(); ctx.fillRect(px - .5, 0, 1, H);
  }
  function drawTL() {
    const cv = V.tlc, c = comp(), rows = V.rows || [], ph = Math.max(rows.length * RH, V.tls.clientHeight); cv.style.height = ph + 'px'; V.tlw.style.height = ph + 'px';
    const [W, H, d] = sizeCv(cv), ctx = cv.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = '#23273a'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#0006'; if (tx(c.dur) < W) ctx.fillRect(tx(c.dur), 0, W - tx(c.dur), H);
    rows.forEach((r, i) => {
      const y = i * RH, L = r.L, sel = S.sel.includes(L.id); ctx.fillStyle = r.k === 'l' ? (sel ? '#855cd633' : '#2a2f42') : '#262b3d'; ctx.fillRect(0, y, W, RH - 1);
      if (r.k === 'l') {
        const x1 = tx(L.in), x2 = tx(L.out); ctx.globalAlpha = L.vis ? 1 : .35; ctx.fillStyle = LCOL[L.type] || '#999'; ctx.globalAlpha *= sel ? .95 : .55; ctx.fillRect(x1, y + 4, Math.max(2, x2 - x1), RH - 9); ctx.globalAlpha = 1;
        if (!S.exp.has(L.id)) { ctx.fillStyle = '#fff'; allKeys(L).forEach(k => keyOf(L, k).forEach(key => { const x = tx(key.t); ctx.fillRect(x - 1.5, y + RH / 2 - 1.5, 3, 3); })); }
      } else keyOf(L, r.key).forEach(key => { const x = tx(key.t), yc = y + RH / 2, on = S.ks.has(key); ctx.fillStyle = on ? '#ffd166' : '#c9d1ee'; ctx.strokeStyle = '#000a'; ctx.beginPath(); if (key.i === 'hold') ctx.rect(x - 5, yc - 5, 10, 10); else { ctx.moveTo(x, yc - 6); ctx.lineTo(x + 6, yc); ctx.lineTo(x, yc + 6); ctx.lineTo(x - 6, yc); ctx.closePath(); } ctx.fill(); ctx.stroke(); if (r.key === 'cos' && key.cn != null) { ctx.fillStyle = '#dfe3f2'; ctx.font = '10px system-ui'; ctx.textBaseline = 'middle'; ctx.fillText(String(key.cn), x + 8, yc); } });
    });
    if (S.range) { ctx.fillStyle = '#855cd622'; ctx.fillRect(tx(S.range[0]), 0, tx(S.range[1]) - tx(S.range[0]), H); }
    if (V.marq) { const m = V.marq; ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 3]); ctx.strokeRect(Math.min(m[0], m[2]), Math.min(m[1], m[3]), Math.abs(m[2] - m[0]), Math.abs(m[3] - m[1])); ctx.setLineDash([]); }
    ctx.fillStyle = '#ff5c7a'; ctx.fillRect(Math.round(tx(S.t)) - .5, 0, 1, H);
  }
  function buildTLEvents() {
    const ptrs = new Map(); let drag = null, pinch = null, lastTap = 0;
    const scrub = e => { const r = V.ruler.getBoundingClientRect(); seek(xt(e.clientX - r.left)); };
    V.ruler.addEventListener('pointerdown', e => { V.ruler.setPointerCapture(e.pointerId); drag = { k: 'scrub' }; scrub(e); });
    V.ruler.addEventListener('pointermove', e => { if (drag && drag.k === 'scrub') scrub(e); }); V.ruler.addEventListener('pointerup', () => { drag = null; });
    const wheel = e => { if (e.ctrlKey || e.metaKey || e.altKey) { e.preventDefault(); const r = V.tlc.getBoundingClientRect(), tc = xt(e.clientX - r.left); S.pps = clamp(S.pps * Math.exp(-e.deltaY * .002), 4, 800); S.t0 = Math.max(0, tc - (e.clientX - r.left) / S.pps); invalidate(); } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); S.t0 = Math.max(0, S.t0 + (e.deltaX || e.deltaY) / S.pps); invalidate(); } };
    V.tlc.addEventListener('wheel', wheel, { passive: false }); V.ruler.addEventListener('wheel', wheel, { passive: false });
    V.tlc.addEventListener('pointerdown', e => {
      V.tlc.setPointerCapture(e.pointerId); const x = e.offsetX, y = e.offsetY; ptrs.set(e.pointerId, [e.clientX, e.clientY]); closePop();
      if (ptrs.size === 2) { drag = null; V.marq = null; const [a, b] = [...ptrs.values()]; pinch = { d: Math.abs(a[0] - b[0]) || 1, pps: S.pps, t0: S.t0, cx: (a[0] + b[0]) / 2 - V.tlc.getBoundingClientRect().left }; pinch.tc = pinch.cx / pinch.pps + pinch.t0; return; }
      if (ptrs.size > 2) return;
      const rows = V.rows || [], ri = Math.floor(y / RH), r = rows[ri], t = xt(x);
      if (e.button === 1 || S.space) { drag = { k: 'tpan', x0: e.clientX, t0: S.t0 }; return; }
      if (r && r.k === 'p') {
        const ks = keyOf(r.L, r.key), hit = ks.find(k => Math.abs(tx(k.t) - x) <= 8);
        S.gprop = { id: r.L.id, key: r.key };
        if (hit) { if (e.shiftKey) { S.ks.has(hit) ? S.ks.delete(hit) : S.ks.add(hit); } else if (!S.ks.has(hit)) { S.ks.clear(); S.ks.add(hit); } if (S.tab === 'graph') fitGraph(); const orig = new Map([...S.ks].map(k => [k, k.t])); drag = { k: 'keys', x0: x, orig, moved: false }; invalidate(); return; }
        const now = Date.now(); if (now - lastTap < 350 && Math.abs(lastTap.x - x) < 10) { const def = defOf(r.L, r.key); C.putKey(r.L, r.key, qf(t), C.pv(r.L, r.key, t, def), def, comp().fps); commit(); refreshAll(); lastTap = 0; return; } lastTap = now; lastTap = Object.assign(new Number(now), { x });
      }
      if (r && r.k === 'l') {
        const L = r.L; if (!S.sel.includes(L.id)) { S.sel = e.shiftKey ? [...S.sel, L.id] : [L.id]; selChanged(); }
        const x1 = tx(L.in), x2 = tx(L.out);
        if (x >= x1 - 6 && x <= x2 + 6 && !L.lock) { const mode = Math.abs(x - x1) <= 7 ? 'in' : Math.abs(x - x2) <= 7 ? 'out' : 'move'; drag = { k: 'bar', mode, x0: x, orig: sels().map(q => [q, q.in, q.out]), moved: false }; return; }
      }
      if (!e.shiftKey) { if (S.ks.size) { S.ks.clear(); invalidate(); } } drag = { k: 'marq', x0: x, y0: y, moved: false };
    });
    V.tlc.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinch && ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.abs(a[0] - b[0]) || 1, cx = (a[0] + b[0]) / 2 - V.tlc.getBoundingClientRect().left; S.pps = clamp(pinch.pps * d / pinch.d, 4, 800); S.t0 = Math.max(0, pinch.tc - cx / S.pps); invalidate(); return; }
      if (!drag) return; const x = e.offsetX, y = e.offsetY, c = comp();
      if (drag.k === 'tpan') { S.t0 = Math.max(0, drag.t0 - (e.clientX - drag.x0) / S.pps); invalidate(); }
      else if (drag.k === 'keys') { const dt = (x - drag.x0) / S.pps; if (!drag.moved && Math.abs(x - drag.x0) < 3) return; drag.moved = true; drag.orig.forEach((t0, k) => { k.t = Math.max(0, qf(t0 + dt)); }); sortAll(); invalidate(); }
      else if (drag.k === 'bar') {
        const dt = (x - drag.x0) / S.pps; if (!drag.moved && Math.abs(x - drag.x0) < 3) return; drag.moved = true;
        drag.orig.forEach(([L, i0, o0]) => { if (drag.mode === 'move') { const n = qf(i0 + dt); L.in = n; L.out = o0 + (n - i0); } else if (drag.mode === 'in') L.in = clamp(qf(i0 + dt), -c.dur, L.out - 1 / c.fps); else L.out = Math.max(L.in + 1 / c.fps, qf(o0 + dt)); }); invalidate();
      } else if (drag.k === 'marq') {
        if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 4) return; drag.moved = true; V.marq = [drag.x0, drag.y0, x, y];
        const [xa, xb] = [Math.min(drag.x0, x), Math.max(drag.x0, x)], [ya, yb] = [Math.min(drag.y0, y), Math.max(drag.y0, y)]; if (!e.shiftKey) S.ks.clear();
        (V.rows || []).forEach((r, i) => { if (r.k !== 'p') return; const yc = i * RH + RH / 2; if (yc < ya || yc > yb) return; keyOf(r.L, r.key).forEach(k => { const kx = tx(k.t); if (kx >= xa && kx <= xb) S.ks.add(k); }); }); invalidate();
      }
    });
    const end = e => {
      ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
      if (ptrs.size === 0 && drag) { const d = drag; drag = null; V.marq = null; if (d.moved && (d.k === 'keys' || d.k === 'bar')) { commit(); updVals(); refreshTL(); if (S.tab === 'graph') invalidate(); } else invalidate(); }
    };
    V.tlc.addEventListener('pointerup', end); V.tlc.addEventListener('pointercancel', end);
  }
  const sortAll = () => comp().layers.forEach(L => Object.values(L.p).forEach(p => { if (p.k.length > 1) C.sortKeys(p); }));
  function setInterp(k) {
    if (!S.ks.size) return toast('キーフレームを選んでください(タイムラインでクリック)', true);
    S.ks.forEach(a => { if (comp().layers.some(L => L.p.cos && L.p.cos.k.includes(a))) return; if (k === 'bezier' && a.i !== 'bezier') a.b = C.keyB(a).slice(); a.i = k; }); commit(); refreshAll();
  }
  function delKeys() {
    if (!S.ks.size) return; comp().layers.forEach(L => Object.values(L.p).forEach(p => { p.k = p.k.filter(k => !S.ks.has(k)); })); S.ks.clear(); commit(); refreshAll();
  }
  const delAny = () => { if (S.ks.size) delKeys(); else delLayers(); };

  /* ---- グラフエディター(値グラフ / 速度グラフ・ベジェハンドル) ---- */
  const G = { t0: 0, t1: 1, v0: 0, v1: 1 };
  function curKeys() { const g = S.gprop; if (!g) return null; const L = LBY(g.id); return L && L.p[g.key] && g.key !== 'cos' ? { L, p: L.p[g.key], key: g.key } : null; }
  function fitGraph() {
    const o = curKeys(); if (!o || !o.p.k.length) { Object.assign(G, { t0: 0, t1: comp().dur, v0: 0, v1: 100 }); return; }
    const ks = o.p.k; let t0 = ks[0].t, t1 = ks[ks.length - 1].t; if (t1 - t0 < .2) { t0 -= .5; t1 += .5; } let lo = Infinity, hi = -Infinity;
    for (let i = 0; i <= 60; i++) { const v = C.pv(o.L, o.key, t0 + (t1 - t0) * i / 60, 0); lo = Math.min(lo, v); hi = Math.max(hi, v); } ks.forEach(k => { lo = Math.min(lo, k.v); hi = Math.max(hi, k.v); });
    const pad = Math.max(1, (hi - lo) * .2), pt = (t1 - t0) * .1; Object.assign(G, { t0: t0 - pt, t1: t1 + pt, v0: lo - pad, v1: hi + pad });
  }
  function buildGraphTab(body) {
    body.style.overflow = 'hidden'; const w = el('div'); w.style.cssText = 'display:flex;flex-direction:column;height:100%';
    const bar = el('div', 'sec'); bar.style.cssText += ';display:flex;gap:4px;flex-wrap:wrap;align-items:center';
    bar.append(selIn([['value', '値グラフ'], ['speed', '速度グラフ']], S.gmode, v => { S.gmode = v; if (v === 'speed') V.gh = []; invalidate(); }));
    const fb = el('button', 'b', '全体'); fb.type = 'button'; fb.title = 'グラフ全体を表示'; fb.onclick = () => { fitGraph(); invalidate(); }; bar.append(fb);
    const ib = el('select'); ib.title = '選択したキーフレームの補間方法(ベジェを選ぶとハンドルで曲線を編集できます)'; ib.append(new Option('補間を変更…', '')); C.INTERP.forEach(([k, n]) => ib.append(new Option(n, k))); ib.onchange = () => { if (ib.value) setInterp(ib.value); ib.value = ''; }; bar.append(ib);
    const info = el('div', 'sec'); info.id = 'ae-ginfo'; info.style.cssText += ';font-size:11px;opacity:.8'; info.textContent = 'タイムラインのプロパティ名またはキーフレームをクリックして選びます。';
    V.gc = el('canvas'); V.gc.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;touch-action:none;display:block'; const gw = el('div'); gw.style.cssText = 'flex:1;min-height:120px;position:relative;min-width:0'; gw.append(V.gc); w.append(bar, info, gw); body.append(w); V.ginfo = info; fitGraph(); graphEvents();
  }
  function drawGraph() {
    const cv = V.gc; if (!cv || !cv.isConnected) return; const [W, H, d] = sizeCv(cv), ctx = cv.getContext('2d'); ctx.setTransform(d, 0, 0, d, 0, 0); ctx.fillStyle = '#1b1f2d'; ctx.fillRect(0, 0, W, H);
    const o = curKeys(); V.gh = []; if (!o || !o.p.k.length) { ctx.fillStyle = '#9aa3b8'; ctx.font = '12px system-ui'; ctx.fillText('キーフレームのあるプロパティを選んでください', 10, 24); return; }
    const speed = S.gmode === 'speed', N = Math.max(40, Math.floor(W / 2)); let v0 = G.v0, v1 = G.v1;
    const vals = [], tsv = []; for (let i = 0; i <= N; i++) { const t = G.t0 + (G.t1 - G.t0) * i / N; tsv.push(t); if (speed) { const e = 1 / 600; vals.push((C.pv(o.L, o.key, t + e, 0) - C.pv(o.L, o.key, t - e, 0)) / (2 * e)); } else vals.push(C.pv(o.L, o.key, t, 0)); }
    if (speed) { let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals); if (hi - lo < 1e-6) hi = lo + 1; const pd = (hi - lo) * .15; v0 = lo - pd; v1 = hi + pd; }
    const gx = t => (t - G.t0) / (G.t1 - G.t0) * W, gy = v => H - (v - v0) / (v1 - v0) * H;
    ctx.strokeStyle = '#ffffff18'; ctx.fillStyle = '#9aa3b8'; ctx.font = '10px system-ui'; const ns = (v1 - v0) / 5, mag = Math.pow(10, Math.floor(Math.log10(ns))), st = [1, 2, 5, 10].map(m => m * mag).find(s => s >= ns) || ns;
    for (let v = Math.ceil(v0 / st) * st; v < v1; v += st) { const y = gy(v); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.fillText(fmt(v), 3, y - 2); }
    const ts = (G.t1 - G.t0) / 6, tm = Math.pow(10, Math.floor(Math.log10(ts))), tst = [1, 2, 5, 10].map(m => m * tm).find(s => s >= ts) || ts; for (let t = Math.ceil(G.t0 / tst) * tst; t < G.t1; t += tst) { const x = gx(t); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); ctx.fillText(fmt(t) + 's', x + 2, H - 3); }
    ctx.strokeStyle = speed ? '#58d6a5' : '#58a6ff'; ctx.lineWidth = 2; ctx.beginPath(); vals.forEach((v, i) => { const x = gx(tsv[i]), y = gy(v); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.lineWidth = 1;
    ctx.strokeStyle = '#ff5c7a'; ctx.beginPath(); ctx.moveTo(gx(S.t), 0); ctx.lineTo(gx(S.t), H); ctx.stroke();
    if (speed) { if (V.ginfo) V.ginfo.textContent = '速度グラフ(値の変化の速さ)。速さを変えるには「値グラフ」でベジェのハンドルを動かします。'; return; }
    const ks = o.p.k; V.gh = [];
    ks.forEach((a, i) => {
      const b = ks[i + 1];
      if (b && a.i === 'bezier') {
        const e = C.keyB(a), dv = (b.v - a.v) || 1, h1 = [gx(a.t + e[0] * (b.t - a.t)), gy(a.v + e[1] * dv)], h2 = [gx(a.t + e[2] * (b.t - a.t)), gy(a.v + e[3] * dv)], p1 = [gx(a.t), gy(a.v)], p2 = [gx(b.t), gy(b.v)];
        ctx.strokeStyle = '#ffd16699'; ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(h1[0], h1[1]); ctx.moveTo(p2[0], p2[1]); ctx.lineTo(h2[0], h2[1]); ctx.stroke();
        ctx.fillStyle = '#ffd166'; [h1, h2].forEach(h => { ctx.beginPath(); ctx.arc(h[0], h[1], 5, 0, 7); ctx.fill(); }); V.gh.push({ t: 'h1', a, b, x: h1[0], y: h1[1] }, { t: 'h2', a, b, x: h2[0], y: h2[1] });
      }
      const x = gx(a.t), y = gy(a.v); ctx.fillStyle = S.ks.has(a) ? '#ffd166' : '#fff'; ctx.fillRect(x - 5, y - 5, 10, 10); V.gh.push({ t: 'k', a, x, y });
    });
    const lastK = ks[ks.length - 1], x = gx(lastK.t), y = gy(lastK.v); if (!ks.length || V.gh.every(h => h.a !== lastK || h.t !== 'k')) { ctx.fillStyle = S.ks.has(lastK) ? '#ffd166' : '#fff'; ctx.fillRect(x - 5, y - 5, 10, 10); V.gh.push({ t: 'k', a: lastK, x, y }); }
    if (V.ginfo) { const sel = [...S.ks][0]; V.ginfo.textContent = (sel ? '選択中のキー: ' + fmt(sel.t) + '秒 / 値 ' + fmt(sel.v) + ' / ' + (C.INTERP.find(q => q[0] === sel.i) || [0, 'リニア'])[1] : '白い□=キーフレーム(ドラッグで時間・値を変更)') + '。ベジェの黄色い●で曲線(速度)を編集。'; }
  }
  function graphEvents() {
    const cv = V.gc; let drag = null; const ptr = e => [e.offsetX, e.offsetY];
    const W = () => cv.clientWidth, H = () => cv.clientHeight, vT = x => G.t0 + x / W() * (G.t1 - G.t0), vV = y => G.v0 + (H() - y) / H() * (G.v1 - G.v0);
    cv.addEventListener('wheel', e => { e.preventDefault(); const k = Math.exp(e.deltaY * .0015), ct = vT(e.offsetX), cvv = vV(e.offsetY); if (e.shiftKey) { G.t0 = ct - (ct - G.t0) * k; G.t1 = ct + (G.t1 - ct) * k; } else if (e.altKey) { G.v0 = cvv - (cvv - G.v0) * k; G.v1 = cvv + (G.v1 - cvv) * k; } else { G.t0 = ct - (ct - G.t0) * k; G.t1 = ct + (G.t1 - ct) * k; G.v0 = cvv - (cvv - G.v0) * k; G.v1 = cvv + (G.v1 - cvv) * k; } invalidate(); }, { passive: false });
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId); const [x, y] = ptr(e), hit = (V.gh || []).slice().reverse().find(h => Math.hypot(h.x - x, h.y - y) < 11);
      if (hit && hit.t === 'k') { if (e.shiftKey) { S.ks.has(hit.a) ? S.ks.delete(hit.a) : S.ks.add(hit.a); } else { S.ks.clear(); S.ks.add(hit.a); } drag = { k: 'key', a: hit.a, moved: false }; invalidate(); refreshTL(); }
      else if (hit) drag = { k: hit.t, a: hit.a, b: hit.b, moved: false };
      else drag = { k: 'pan', x0: x, y0: y, g: Object.assign({}, G) };
    });
    cv.addEventListener('pointermove', e => {
      if (!drag) return; const [x, y] = ptr(e), o = curKeys(); if (!o) return;
      if (drag.k === 'pan') { const dt = (x - drag.x0) / W() * (drag.g.t1 - drag.g.t0), dv = (y - drag.y0) / H() * (drag.g.v1 - drag.g.v0); G.t0 = drag.g.t0 - dt; G.t1 = drag.g.t1 - dt; G.v0 = drag.g.v0 + dv; G.v1 = drag.g.v1 + dv; invalidate(); return; }
      drag.moved = true;
      if (drag.k === 'key') { drag.a.t = Math.max(0, qf(vT(x))); drag.a.v = vV(y); C.sortKeys(o.p); }
      else { const a = drag.a, b = drag.b, e0 = (a.b || C.keyB(a)).slice(), dv = (b.v - a.v) || 1; const u = clamp((vT(x) - a.t) / ((b.t - a.t) || 1), 0, 1), w = (vV(y) - a.v) / dv; if (drag.k === 'h1') { e0[0] = u; e0[1] = w; } else { e0[2] = u; e0[3] = w; } a.b = e0; }
      invalidate();
    });
    const end = () => { if (drag && drag.moved && drag.k !== 'pan') { commit(); updVals(); refreshTL(); } drag = null; }; cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  }

  /* ---- コピー・貼り付け(キーフレーム / レイヤー) ---- */
  function copyAny() {
    if (S.ks.size) {
      const items = []; let mn = Infinity; sels().forEach(L => Object.keys(L.p).forEach(k => L.p[k].k.forEach(q => { if (S.ks.has(q)) { items.push({ prop: k, q }); mn = Math.min(mn, q.t); } })));
      comp().layers.forEach(L => Object.keys(L.p).forEach(k => L.p[k].k.forEach(q => { if (S.ks.has(q) && !items.some(i => i.q === q)) { items.push({ prop: k, q }); mn = Math.min(mn, q.t); } })));
      S.clipK = items.map(i => ({ prop: i.prop, dt: i.q.t - mn, v: i.q.v, i: i.q.i, cn: i.q.cn, b: i.q.b ? i.q.b.slice() : null })); S.clipType = 'k'; toast(S.clipK.length + '個のキーフレームをコピー');
    } else if (S.sel.length) { S.clipL = JSON.stringify(sels()); S.clipType = 'l'; toast(S.sel.length + '個のレイヤーをコピー'); }
  }
  function pasteAny() {
    const c = comp();
    if (S.clipType === 'k' && S.clipK) {
      const L = prim(); if (!L) return toast('貼り付け先のレイヤーを選んでください', true); let n = 0;
      S.clipK.forEach(it => { if (!(it.prop in L.p) && !PROPS.some(p => p[0] === it.prop)) return; const def = defOf(L, it.prop), k = C.putKey(L, it.prop, Math.max(0, S.t + it.dt), it.v, def, c.fps); k.i = it.i || 'linear'; if (it.b) k.b = it.b.slice(); if (it.prop === 'cos') { k.i = 'hold'; if (it.cn != null) k.cn = it.cn; } n++; });
      commit(); refreshAll(); toast(n ? n + '個のキーフレームを貼り付け' : '貼り付けられるプロパティがありません', !n);
    } else if (S.clipType === 'l' && S.clipL) {
      const out = []; JSON.parse(S.clipL).forEach(o => { const s = cloneLayer(o); if (!c.layers.some(q => q.id === s.parent)) s.parent = null; if (s.type === 'comp' && s.comp === c.id) return; c.layers.unshift(s); out.push(s.id); }); if (out.length) { S.sel = out; commit(); refreshAll(); }
    }
  }

  /* ---- コンポジション ---- */
  function compDlg(c) {
    const isNew = !c, d = c || { name: 'コンポ ' + (C.P.comps.length + 1), w: comp().w, h: comp().h, fps: comp().fps, dur: 10, bg: '#000000' }, b = el('div');
    b.innerHTML = '<label><span>名前</span><input type="text" id="cd_n"></label><label><span>プリセット</span><select id="cd_p"></select></label><label><span>幅(px)</span><input type="number" id="cd_w" min="1" max="8192"></label><label><span>高さ(px)</span><input type="number" id="cd_h" min="1" max="8192"></label><label><span>FPS</span><input type="number" id="cd_f" min="1" max="120"></label><label><span>再生時間(秒)</span><input type="number" id="cd_d" min="0.1" max="3600" step="0.1"></label><label><span>背景色</span><input type="color" id="cd_b"></label>';
    const g = id => b.querySelector('#' + id); g('cd_n').value = d.name; g('cd_w').value = d.w; g('cd_h').value = d.h; g('cd_f').value = d.fps; g('cd_d').value = d.dur; g('cd_b').value = d.bg;
    g('cd_p').append(new Option('カスタム', '')); PRESETS.forEach(([n, w, h], i) => g('cd_p').append(new Option(n, String(i)))); g('cd_p').onchange = () => { const p = PRESETS[+g('cd_p').value]; if (p) { g('cd_w').value = p[1]; g('cd_h').value = p[2]; } };
    dialog(isNew ? '新規コンポジション' : 'コンポジション設定', b, [['キャンセル'], ['OK', () => {
      const w = clamp(Math.round(num(g('cd_w').value, d.w)), 1, 8192), h = clamp(Math.round(num(g('cd_h').value, d.h)), 1, 8192), fps = clamp(Math.round(num(g('cd_f').value, d.fps)), 1, 120), dur = clamp(num(g('cd_d').value, d.dur), .1, 3600), name = g('cd_n').value.trim() || d.name, bg = g('cd_b').value;
      if (isNew) { const n = C.newComp(name, w, h, fps, dur, bg); C.P.comps.push(n); S.comp = n.id; S.sel = []; S.t = 0; fitView(); }
      else { const od = c.dur; Object.assign(c, { name, w, h, fps, dur, bg }); c.layers.forEach(L => { if (Math.abs(L.out - od) < 1e-6 || L.out > dur) L.out = dur; if (L.in >= L.out) L.in = 0; }); S.t = Math.min(S.t, dur); fitView(); }
      commit(); refreshAll(); fitTL();
    }, true]]);
  }
  function dupComp() { const c = comp(), n = JSON.parse(JSON.stringify(c)); n.id = nid('c'); n.name = c.name + ' コピー'; C.P.comps.push(n); S.comp = n.id; S.sel = []; commit(); refreshAll(); }
  async function delComp() {
    if (C.P.comps.length <= 1) return toast('最後のコンポジションは削除できません', true); const c = comp(); if (!(await confirmDlg('「' + c.name + '」を削除しますか?(これを使っているレイヤーも消えます)'))) return;
    C.P.comps = C.P.comps.filter(x => x.id !== c.id); C.P.comps.forEach(x => { x.layers = x.layers.filter(L => !(L.type === 'comp' && L.comp === c.id)); }); S.comp = C.P.comps[0].id; S.sel = []; S.t = 0; commit(); fitView(); refreshAll();
  }

  /* ---- プロジェクトの保存・読み込み ---- */
  const safeName = () => (C.P.name || 'ムービー').replace(/[\\/:*?"<>|]/g, '_');
  const uiState = () => ({ comp: S.comp, pps: S.pps, lw: V.root.style.getPropertyValue('--lw'), rw: V.root.style.getPropertyValue('--rw'), tlh: V.root.style.getPropertyValue('--tlh') });
  function saveProject() { dlFile(new Blob([C.projectJSON(uiState())], { type: 'application/json' }), safeName() + '.esanim'); S.dirty = false; updTitle(); toast('保存しました(' + safeName() + '.esanim)'); }
  function applyProject(o) {
    C.P = { name: o.name, comps: o.comps, assets: o.assets }; IMG.clear(); S.comp = (o.ui && C.compOf(o.ui.comp)) ? o.ui.comp : o.comps[0].id; S.sel = []; S.ks.clear(); S.t = 0; S.range = null; S.exp.clear();
    if (o.ui) { ['lw', 'rw', 'tlh'].forEach(k => { if (o.ui[k]) V.root.style.setProperty('--' + k, o.ui[k]); }); if (o.ui.pps) S.pps = o.ui.pps; } resetHist(); S.dirty = false; S.fitted = false; refreshAll(); fitTL(); updTitle();
    const miss = []; C.P.comps.forEach(c => c.layers.forEach(L => { if (missing(L)) miss.push(L.name); })); if (miss.length) toast('参照切れの素材があります: ' + miss.slice(0, 3).join('、') + (miss.length > 3 ? ' ほか' : '') + '(プロパティで再指定できます)', true);
  }
  async function loadProjectFile(f) {
    if (S.dirty && !(await confirmDlg('未保存の変更があります。破棄して開きますか?'))) return;
    try { applyProject(C.parseProject(await f.text())); toast('読み込みました: ' + f.name); } catch (e) { toast('読み込めませんでした: ' + e.message, true); }
  }
  /* ---- サンプル: コスチュームエディターでスプライトを作り(SPS に追加)、そのスプライトを使ったアニメーションを読み込む ---- */
  function sampleSprite() {
    const NAME = 'ぷるる(サンプル)', sk = typeof skDef === 'function' ? skDef() : {}, sj = typeof SJ !== 'undefined' ? SJ : 'round';
    const CIR = 'M-.5 0A.5 .5 0 1 0 .5 0A.5 .5 0 1 0 -.5 0z';
    const star = (() => { const pts = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? .2 : .5, a = -Math.PI / 2 + i * Math.PI / 5; pts.push((Math.cos(a) * r).toFixed(3) + ' ' + (Math.sin(a) * r).toFixed(3)); } return 'M' + pts.join('L') + 'z'; })();
    const sh = (d, x, y, w, h, f, s, sw, r) => Object.assign({ t: 'pd', d, w0: 1, h0: 1, x, y, r: r || 0, w, h, f: f || null, s: s || null, sw: s ? (sw == null ? 4 : sw) : 0, sj }, sk);
    const INK = '#2b2358', BODY = '#8a63e0', body = () => [
      sh('M-.5 .5L0 -.5L.5 .5z', 168, 98, 52, 66, BODY, '#3b2a78', 5, -.25), sh('M-.5 .5L0 -.5L.5 .5z', 312, 98, 52, 66, BODY, '#3b2a78', 5, .25),
      sh(CIR, 240, 190, 214, 200, BODY, '#3b2a78', 5), sh(CIR, 240, 220, 140, 110, '#a98af0'), sh(star, 240, 122, 46, 46, '#ffd23f', '#c99400', 3),
      sh(CIR, 183, 208, 34, 22, '#ff9ec7'), sh(CIR, 297, 208, 34, 22, '#ff9ec7')];
    const open = () => [...body(), sh(CIR, 206, 176, 38, 46, '#fff', INK, 3), sh(CIR, 274, 176, 38, 46, '#fff', INK, 3), sh(CIR, 209, 180, 18, 22, INK), sh(CIR, 271, 180, 18, 22, INK),
      sh(CIR, 214, 172, 7, 7, '#fff'), sh(CIR, 276, 172, 7, 7, '#fff'), sh('M-.5 0Q0 .9 .5 0', 240, 216, 34, 18, null, INK, 4)];
    const shut = () => [...body(), sh('M-.5 -.1Q0 .6 .5 -.1', 206, 180, 38, 16, null, INK, 4), sh('M-.5 -.1Q0 .6 .5 -.1', 274, 180, 38, 16, null, INK, 4), sh('M-.5 0Q0 .9 .5 0', 240, 216, 34, 18, null, INK, 4)];
    const joy = () => [...body(), sh('M-.5 .1Q0 -.7 .5 .1', 206, 178, 38, 16, null, INK, 4), sh('M-.5 .1Q0 -.7 .5 .1', 274, 178, 38, 16, null, INK, 4),
      sh('M-.5 -.5L.5 -.5Q.5 .5 0 .5Q-.5 .5 -.5 -.5z', 240, 222, 50, 38, '#7a1f3d', INK, 3), sh(CIR, 240, 235, 24, 12, '#ff8fb1')];
    const names = ['ひらく', 'とじる', 'わらう'], mkv = (n, shapes) => { const c = mk('v', n); c.sh = shapes; return c; };
    const cs = [mkv(names[0], open()), mkv(names[1], shut()), mkv(names[2], joy())];
    try { spSave(); } catch (err) {}
    let sp = SPS.find(s => !s.stage && s.n === NAME);
    if (sp) { sp.cs = cs; sp.ci = 0; } else { sp = { n: NAME, cs, ci: 0, ex: SPD(), snd: {}, stage: false }; SPS.push(sp); }
    try { spUI(); } catch (err) {}
    return { sp, names };
  }
  async function loadSample() {
    if (typeof mk !== 'function' || typeof SPS === 'undefined') return toast('コスチュームエディターが読み込まれていません', true);
    if (S.dirty && !(await confirmDlg('未保存の変更があります。サンプルを読み込みますか?(今の内容は置き換わります)'))) return;
    const { sp, names } = sampleSprite(); C.clearCos();
    const c = C.newComp('サンプル: ぷるる', 1280, 720, 30, 6, '#1b1636'), K = a => a.map(([t, v, i]) => ({ t, v, i: i || 'linear' }));
    const bg = C.mkLayer(c, 'solid', { name: '背景', w: 1280, h: 720, color: '#2b2358' });
    const pl = C.mkLayer(c, 'sprite', { name: sp.n, spr: { n: sp.n, st: false }, cn: names[0] });
    pl.p.cos = { v: 0, k: [[0, 0], [1.2, 1], [1.35, 0], [2.4, 1], [2.55, 0], [3.3, 2]].map(([t, v]) => ({ t, v, cn: names[v], i: 'hold' })) };
    pl.p.ax.v = 0; pl.p.ay.v = 0; pl.p.x.v = 640; pl.p.y = { v: 420, k: K([[0, 420, 'out'], [.5, 300, 'in'], [1, 420, 'out'], [1.5, 300, 'in'], [2, 420, 'out'], [2.5, 300, 'in'], [3, 420, 'inout'], [5, 360]]) };
    pl.p.sx = { v: 200, k: K([[0, 200], [3, 200, 'inout'], [5.5, 900]]) }; pl.p.sy = { v: 200, k: K([[0, 200], [3, 200, 'inout'], [5.5, 900]]) };
    pl.p.rot = { v: 0, k: K([[0, 0, 'inout'], [.75, -8, 'inout'], [1.5, 8, 'inout'], [2.25, -8, 'inout'], [3, 0]]) };
    const tx = (name, text, size, x, y, extra) => { const L = C.mkLayer(c, 'text', Object.assign({ name, text, color: '#ffffff', stroke: '#000000', sw: 0, font: FONTS[4], align: 'left', lh: 1.2 }, extra || {})); L.p.size = { v: size, k: [] }; L.p.spacing = { v: 0, k: [] }; L.p.x.v = x; L.p.y.v = y; return L; };
    const t1 = tx('タイトル', 'ぷるる ― コスチュームエディターで作ったスプライト', 44, 48, 36), cap = tx('ようす', '拡大しても縁はくっきり(最大900%)', 40, 48, 620, { in: 3.4, out: 6 });
    cap.p.op = { v: 100, k: K([[3.4, 0], [4, 100]]) };
    c.layers = [t1, cap, pl, bg];
    applyProject({ name: 'サンプル', comps: [c], assets: [] }); S.dirty = false; updTitle();
    S.q = 1; S.t = 0; toast('サンプルを読み込みました。スペースキーか ▶ で再生。スプライトはコスチュームエディターの一覧にも追加されています');
  }
  async function newProj() { if (S.dirty && !(await confirmDlg('未保存の変更があります。破棄して新規作成しますか?'))) return; const p = C.newProject(); applyProject({ name: p.name, comps: p.comps, assets: [] }); }
  async function autosave() { if (!S.open || !S.dirty) return; try { await C.idbPut('auto', { at: Date.now(), json: C.projectJSON(uiState()) }); } catch (e) {} }
  async function restoreBackup() {
    try { const b = await C.idbGet('auto'); if (!b) return toast('自動バックアップはまだありません', true); if (!(await confirmDlg(new Date(b.at).toLocaleString() + ' のバックアップを開きますか?(今の内容は置き換わります)'))) return; applyProject(C.parseProject(b.json)); S.dirty = true; updTitle(); }
    catch (e) { toast('バックアップを復元できませんでした: ' + e.message, true); }
  }

  /* ---- 書き出し ---- */
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function exportPng() {
    const c = comp(), cv = document.createElement('canvas'); cv.width = c.w; cv.height = c.h; C.renderComp(c, cv.getContext('2d'), S.t, 1, 0, true);
    cv.toBlob(b => { if (!b) return toast('PNGを作れませんでした', true); dlFile(b, safeName() + '_' + String(Math.round(S.t * c.fps)).padStart(5, '0') + '.png'); }, 'image/png');
  }
  const MIMES = { webm: ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'], mp4: ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'] };
  const pickMime = f => typeof MediaRecorder === 'undefined' ? null : (MIMES[f] || []).find(m => MediaRecorder.isTypeSupported(m)) || null;
  function verifyVideo(blob) {
    return new Promise(res => { const v = document.createElement('video'), u = URL.createObjectURL(blob); v.muted = true; v.preload = 'auto'; const done = r => { URL.revokeObjectURL(u); res(r); }; v.onloadeddata = () => done(true); v.onerror = () => done(false); setTimeout(() => done(null), 8000); v.src = u; });
  }
  function exportDlg() {
    const c = comp(), b = el('div'), canW = !!pickMime('webm'), canM = !!pickMime('mp4');
    b.innerHTML = '<label><span>形式</span><select id="ex_f"><option value="webm"' + (canW ? '' : ' disabled') + '>WebM' + (canW ? '' : '(このブラウザは非対応)') + '</option><option value="mp4"' + (canM ? '' : ' disabled') + '>MP4' + (canM ? '' : '(このブラウザは非対応)') + '</option><option value="png">PNG連番(ZIP)</option></select></label><label><span>解像度</span><select id="ex_s"><option value="1">100%</option><option value=".75">75%</option><option value=".5">50%</option><option value=".25">25%</option></select></label><label><span>FPS</span><input type="number" id="ex_r" min="1" max="120"></label><label><span>時間範囲</span><select id="ex_t"><option value="all">全体</option><option value="work"' + (S.range ? '' : ' disabled') + '>作業範囲</option></select></label><label><span>画質(動画)</span><select id="ex_q"><option value="0.2">高</option><option value="0.1" selected>標準</option><option value="0.05">低</option></select></label><div class="ae-prog"><i id="ex_bar"></i></div><div id="ex_msg" style="min-height:2.6em"></div><small style="opacity:.7">動画はブラウザ標準の録画機能(MediaRecorder)で、実時間で書き出します。完了後に再生できるか自動で確認します。</small>';
    const g = id => b.querySelector('#' + id); g('ex_r').value = c.fps; g('ex_f').value = canW ? 'webm' : canM ? 'mp4' : 'png'; let abort = false, running = false;
    const close = dialog('書き出し', b, [['閉じる / 中止', () => { abort = true; }], ['書き出し開始', () => {
      if (running) return false; running = true; abort = false; const msg = t => { g('ex_msg').textContent = t; };
      runExport({ fmt: g('ex_f').value, scale: +g('ex_s').value, fps: clamp(Math.round(num(g('ex_r').value, c.fps)), 1, 120), range: g('ex_t').value, bpp: +g('ex_q').value }, (i, n) => { g('ex_bar').style.width = (i / n * 100) + '%'; msg('書き出し中… ' + i + ' / ' + n + ' フレーム'); }, () => abort, msg).then(m => msg(m)).catch(e => msg('失敗しました: ' + e.message)).finally(() => { running = false; });
      return false;
    }, true]]);
  }
  async function runExport(o, prog, aborted, msg) {
    const c = comp(), [t0, t1] = o.range === 'work' && S.range ? S.range : [0, c.dur], fps = o.fps, n = Math.max(1, Math.round((t1 - t0) * fps));
    let W = Math.max(2, Math.round(c.w * o.scale)), H = Math.max(2, Math.round(c.h * o.scale)); if (o.fmt !== 'png') { W &= ~1; H &= ~1; }
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d'), q = W / c.w, base = safeName(); if (S.playing) togglePlay();
    if (o.fmt === 'png') {
      const files = []; for (let i = 0; i < n; i++) {
        if (aborted()) return '中止しました'; C.renderComp(c, ctx, t0 + i / fps, q, 0, true); const bl = await new Promise(r => cv.toBlob(r, 'image/png')); if (!bl) throw new Error('PNGを生成できませんでした(解像度が大きすぎる可能性があります)');
        files.push({ name: base + '_' + String(i).padStart(5, '0') + '.png', data: new Uint8Array(await bl.arrayBuffer()) }); prog(i + 1, n); if (i % 4 === 3) await sleep(0);
      }
      dlFile(zipBlob(files), base + '_png.zip'); return '完了: PNG ' + n + '枚をZIPで保存しました';
    }
    const mime = pickMime(o.fmt); if (!mime) throw new Error('このブラウザは ' + o.fmt.toUpperCase() + ' の書き出しに対応していません');
    if (!cv.captureStream) throw new Error('このブラウザはキャンバスの録画に対応していません');
    const stream = cv.captureStream(fps), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(clamp(W * H * fps * o.bpp, 5e5, 5e7)) }), chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); }; const done = new Promise((res, rej) => { rec.onstop = res; rec.onerror = e => rej((e && e.error) || new Error('録画エラー')); });
    C.renderComp(c, ctx, t0, q, 0, true); rec.start(500); const st = performance.now(); let stopped = false;
    for (let i = 0; i < n; i++) {
      if (aborted()) { stopped = true; break; } C.renderComp(c, ctx, t0 + i / fps, q, 0, true); prog(i + 1, n); const wait = st + (i + 1) * 1000 / fps - performance.now(); if (wait > 0) await sleep(wait); else await sleep(0);
    }
    await sleep(1000 / fps + 50); rec.stop(); await done; stream.getTracks().forEach(t => t.stop());
    if (stopped) return '中止しました'; if (!chunks.length) throw new Error('映像データが空でした');
    const blob = new Blob(chunks, { type: mime.split(';')[0] }), ok = await verifyVideo(blob); dlFile(blob, base + '.' + o.fmt);
    return ok === true ? '完了: ' + o.fmt.toUpperCase() + ' を保存しました(再生確認OK)' : ok === false ? '保存しましたが、このブラウザではこのファイルを再生できませんでした。別形式(WebM/PNG連番)もお試しください' : '保存しました(再生確認は時間内に完了しませんでした)';
  }

  /* ---- ヘルプ ---- */
  function helpDlg() {
    dialog('ショートカット・操作', '<ul style="padding-left:18px;margin:0"><li>スペース: 再生 / 一時停止 ・ ← →: 1フレーム(Shiftで10フレーム) ・ Home / End: 最初 / 最後</li><li>V 選択 ・ H 手のひら ・ T テキスト ・ R 長方形 ・ E 楕円 ・ P 多角形 ・ S 星</li><li>Ctrl+Z / Ctrl+Y: 元に戻す / やり直し ・ Ctrl+C / V / D: コピー / 貼り付け / 複製 ・ Delete: 削除(キー選択中はキーを削除)</li><li>Ctrl+S: 保存 ・ B / N: 作業範囲の開始 / 終了 ・ Ctrl+] / [: 前面 / 背面へ</li><li>画面: ホイール=ズーム、ドラッグ(手のひら)=移動、2本指=ピンチ拡大縮小。回転ハンドルはShiftで15°刻み</li><li>タイムライン: ルーラーをドラッグで時間移動、バー端ドラッグでトリミング、キーフレームはドラッグで移動、空きをドラッグで範囲選択、プロパティ行のダブルクリックでキー追加、2本指でズーム</li><li>プロパティの ⏱ でアニメーション開始。値を変えると現在時刻にキーが打たれます(「自動キー」ONなら未アニメのプロパティにも)</li><li>グラフ: 補間を「ベジェ」にすると黄色いハンドルで曲線を編集できます</li></ul>');
  }
  function statusDlg() {
    dialog('実装状況', '<b>実装済み</b><ul style="padding-left:18px;margin:4px 0 10px"><li>JavaScript: レイヤーごとのコードで動き(位置・拡大率・回転・不透明度)と Canvas 描画を追加(プロパティ欄の「JavaScript」→「使い方」)</li><li>2D作画の補助: オニオンスキン(O)、コスチュームのパラパラ配置(1〜12コマごと)、前後のキーフレームへ移動(J/K)、再生はFPSどおりのコマ表示</li><li>スプライトのコスチューム切り替え: 左の「スプライト」から配置、キーフレーム(瞬時切り替え)で切り替え。コスチュームエディターのデータは参照のみ</li><li>基盤: 独立エディター、コンポジション複数・プリセット・設定、素材(画像/SVG)読み込み、プロジェクト保存(.esanim)・自動バックアップ・未保存警告</li><li>レイヤー: 画像・SVG・テキスト・シェイプ(長方形/角丸/楕円/多角形/星)・平面・ヌル・コンポジション(プリコンポーズ)、表示/ロック/名前/複製/削除/並べ替え/トリミング/親子/ブレンドモード</li><li>キーフレーム: 位置・アンカー・拡大率・回転・不透明度・文字サイズと間隔・エフェクトの各値、追加/削除/移動/複数選択/コピペ/自動キー、リニア・イーズ・ベジェ・ホールド</li><li>グラフエディター(値・速度、ベジェハンドル)、エフェクト5種(ぼかし・明るさコントラスト・色相彩度・ドロップシャドウ・画面揺れ)、Undo/Redo、タッチ操作</li><li>書き出し: WebM / MP4(対応ブラウザのみ)/ PNG連番(ZIP)/ 現在フレームPNG、進捗表示・エラー表示・再生確認</li></ul><b>未実装</b>(今後のフェーズ)<ul style="padding-left:18px;margin:4px 0"><li>動画・音声素材、波形、音量(Phase 5)・GIF書き出し・JPEG連番・WAV</li><li>ペンツール/カスタムパス、グラデーション、複数の塗り線、マスク・マット、調整レイヤー、カメラ・ライト</li><li>文字単位のアニメーション、モーションブラー、発光・ノイズ・ピクセル化・クロマキー・ワープ・ビネット、素材フォルダー、ピクセル縦横比</li><li>ほかのエディター(コスチューム・音・作曲)からの素材の直接受け渡し、3D連携、ガイド線・スナップ</li></ul>');
  }

  /* ---- キー操作 ---- */
  function onKey(e) {
    if (!S.open) return; const tg = e.target, typing = tg && (tg.tagName === 'INPUT' && !['checkbox', 'color', 'button'].includes(tg.type) || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable);
    const k = e.key, mod = e.ctrlKey || e.metaKey; if (document.querySelector('.ae-mask') && !mod) return;
    if (k === ' ' && !typing) { S.space = true; e.preventDefault(); if (!e.repeat) togglePlay(); return; }
    if (mod && k.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
    if (typing) { if (k === 'Enter' && tg.tagName === 'INPUT') tg.blur(); return; }
    const kl = k.toLowerCase();
    if (mod && kl === 'z') { e.preventDefault(); undoRedo(e.shiftKey ? 1 : -1); }
    else if (mod && kl === 'y') { e.preventDefault(); undoRedo(1); }
    else if (mod && kl === 'c') { e.preventDefault(); copyAny(); } else if (mod && kl === 'v') { e.preventDefault(); pasteAny(); } else if (mod && kl === 'd') { e.preventDefault(); dupLayers(); }
    else if (mod && kl === 'a') { e.preventDefault(); S.sel = comp().layers.map(l => l.id); selChanged(); }
    else if (mod && k === ']') { e.preventDefault(); moveLayer('up'); } else if (mod && k === '[') { e.preventDefault(); moveLayer('down'); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); delAny(); }
    else if (k === 'ArrowLeft') { e.preventDefault(); seek(S.t - (e.shiftKey ? 10 : 1) / comp().fps); } else if (k === 'ArrowRight') { e.preventDefault(); seek(S.t + (e.shiftKey ? 10 : 1) / comp().fps); }
    else if (k === 'Home') seek(S.range ? S.range[0] : 0); else if (k === 'End') seek(S.range ? S.range[1] : comp().dur);
    else if (k === 'Escape') { closePop(); if (S.sel.length) { S.sel = []; selChanged(); } }
    else if (!mod && 'vhtreps'.includes(kl) && kl.length === 1 && !e.altKey) { S.tool = kl; buildTools(); }
    else if (!mod && kl === 'j') jumpKey(-1); else if (!mod && kl === 'k') jumpKey(1);
    else if (!mod && kl === 'o') { S.onion = (S.onion + 1) % 4; buildTools(); invalidate(); }
    else if (!mod && kl === 'b') { S.range = [S.t, Math.max(S.t, S.range ? S.range[1] : comp().dur)]; invalidate(); } else if (!mod && kl === 'n') { S.range = [Math.min(S.t, S.range ? S.range[0] : 0), S.t]; invalidate(); }
  }
  document.addEventListener('keyup', e => { if (e.key === ' ') S.space = false; });

  /* ---- 描画ループ・開閉 ---- */
  function draw() {
    raf = 0; if (!S.open) return; tick(performance.now()); drawView(); drawRuler(); drawTL(); if (S.tab === 'graph') drawGraph(); updVals(); if (S.playing) { updTime(); invalidate(); }
  }
  function open() {
    build(); C.clearCos(); V.root.hidden = false; S.open = true; S.fitted = false; refreshAll(); buildTools(); setTimeout(() => { fitView(); fitTL(); invalidate(); }, 0); return Promise.resolve();
  }
  function close() { if (!S.open) return; S.playing = false; autosave(); S.open = false; if (V.root) V.root.hidden = true; closePop(); }

  C.P = C.newProject(); S.comp = C.P.comps[0].id; resetHist();
  global.PaintAE = { open, close, importFiles, get state() { return S; }, get project() { return C.P; } };
  // メニューバーに「アニメーション」を追加(PRGの「プログラミング」ボタンの直後)
  (function () {
    const M = document.querySelector && document.querySelector('#mbar'); if (!M) return;
    const b = document.createElement('button'); b.className = 'mbtn'; b.id = 'ae_open'; b.type = 'button'; b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M3 20h18M8 20v-2M16 20v-2M10 8l5 2-5 2z"/></svg><span>アニメーション</span>'; b.setAttribute('aria-label', 'アニメーション'); b.title = 'アニメーションエディター: タイムラインとキーフレームで映像・モーショングラフィックスを作る'; b.onclick = () => (global.PaintNav ? global.PaintNav.go('ae') : open());
    const a = document.querySelector('#scn_open'); if (a) a.after(b); else M.append(b);
  })();
})(window);
