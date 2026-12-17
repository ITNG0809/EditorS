/* =====================================================================
   map-editor.js — マップコスチュームエディター(独立モジュール)
   ・既存のコスチューム・PRG・アニメーション・音・作曲・3Dエディターからは独立した新規モジュール(既存のJS/CSSは変更していない)
   ・共通部品は es-common.js(window.EsX)。先に読み込むこと
   ・開き方: メニューバーの「マップ」、またはほかのエディターの切り替えボタン(PaintNav)の「マップ」
   ・window.PaintMap = { open, close, state, project, features, render }
   ・プロジェクトは JSON(.mapcostume.json)。画像はデータURLで同梱するので持ち運べる

   ■ データの形(拡張しやすいよう、機能ごとに分けてある)
     P = { name, tilesets[], images[], costumes[], cur }
       tileset  = { id, name, v(画像の版), tw, th, margin, spacing, auto('' | '4' | '47') }
       image    = { id, name, v }                       … 自由配置で使う画像
       costume  = { id, name, w, h, gw, gh, bg, smooth, layers[] }   … 1つのマップ(Scratchの背景コスチューム1枚分)
       layer    = { id, name, type('tile'|'object'|'bg'|'other'), vis, lock, op(0-100), cells{}, objs[], color }
         cells   : { "x,y": [タイルセットid, タイル番号(-1=オートタイル), 回転(0-3), 反転(0/1)] }(タイルレイヤー)
         objs    : [{ id, img, x, y, w, h, rot, fx, fy }]   (オブジェクト・背景・その他レイヤー。x,y は回転前の左上)
     当たり判定レイヤー('collision')は Phase 2 で、同じ layer の形のまま追加する(座標・サイズは costume と共通)

   ■ 構成(節の見出しで検索できます)
     1. データ・状態  2. 画像  3. オートタイル  4. 描画  5. タイルの操作  6. オブジェクトの操作  7. レイヤー・マップ設定
     8. 入力  9. 画面(DOM)  10. 保存・書き出し  11. 開閉・登録
   ===================================================================== */
(function (global) {
  'use strict';
  const X = global.EsX;
  if (!X) { console.error('map-editor.js: es-common.js が読み込まれていません'); return; }
  const { esc, uid, clamp, num, round, el } = X;
  const FORMAT = 'EditorS-mapcostume', VER = 1;
  const MAXPX = 16384, MAXCELLS = 1000000;
  const FEATURES = [
    { phase: 1, name: 'マップキャンバス(サイズ変更・Scratch 480×360 などのプリセット・グリッド表示/サイズ・ズーム/スクロール・範囲選択・コピー/貼り付け・全体プレビュー)', done: true },
    { phase: 1, name: 'タイル配置(タイルセット読み込み・タイル選択・ブラシ・消しゴム・塗りつぶし・範囲配置・タイル置き換え・回転/反転・オートタイル[4方向16種・47種])', done: true },
    { phase: 1, name: '自由配置(画像配置・ドラッグ移動・回転/拡大縮小・複製/削除・前面/背面・整列・数値指定・複数選択)', done: true },
    { phase: 1, name: 'レイヤー管理(追加/削除/複製・名前・表示/非表示・ロック・順序・不透明度。種類: タイル/オブジェクト/背景/その他)', done: true },
    { phase: 1, name: '元に戻す/やり直し・プロジェクトの保存/読み込み・マップのPNG書き出し', done: true },
    { phase: 2, name: '当たり判定(通常マップを見ながら同時編集・判定の種類と色・ブラシ/消しゴム/塗りつぶし/範囲塗り・表示ON/OFF・重ね合わせプレビュー・判定画像の個別書き出し)', done: true },
    { phase: 2, name: '複数コスチューム管理(追加・複製・削除・名前・並べ替え・通常マップと判定の関連付け)、高度なレイヤー操作(結合・他のマップへコピー・別レイヤーへ移動・一括表示/ロック)', done: true },
    { phase: 3, name: 'PNG(複数)・JSON・ZIP・Scratch用コスチューム出力、ブラウザ内保存、既存エディターとの連携', done: false },
  ];

  /* ============================ 1. データ・状態 ============================ */
  const LTYPE = { tile: 'タイル', object: 'オブジェクト', bg: '背景', collision: '当たり判定', other: 'その他' };
  const defaultTypes = () => [{ id: 'wall', name: '通行不可', color: '#ff0000', solid: true }];
  const newLayer = (type, name) => ({ id: uid('L'), name, type, vis: true, lock: false, op: 100, cells: {}, objs: [], color: '' });
  const newCostume = (name) => ({ id: uid('m'), name: name || 'マップ1', w: 480, h: 360, gw: 24, gh: 24, bg: '', smooth: false, colSuffix: '_判定', layers: [newLayer('bg', '背景1'), newLayer('tile', 'タイル1'), newLayer('object', 'オブジェクト1')] });
  const newProject = () => { const c = newCostume(); return { name: 'マップ', tilesets: [], images: [], ctypes: defaultTypes(), costumes: [c], cur: c.id }; };
  let P = newProject();
  const STORE = new Map(); // 画像の置き場: 版名 → { cv, w, h }
  const S = { open: false, built: false, co: null, ly: null, tool: 'brush', z: 1, ox: 0, oy: 0, grid: true, snap: true, multi: false, space: false, dirty: false,
    showCol: true, colOnly: false, ctype: 'wall', csize: 8, cround: true, ccell: false, lyOf: {}, sel: new Set(), csel: null, ts: null, img: null, pal: null, stamp: null, clip: null, oclip: null };
  const R = {};
  const MASKS = new Map(); // 当たり判定の画像: レイヤーid → canvas(マップと同じ大きさ)
  const CO = () => P.costumes.find((c) => c.id === S.co) || P.costumes[0];
  const LY = () => { const c = CO(); return c.layers.find((l) => l.id === S.ly) || null; };
  const TS = (id) => P.tilesets.find((t) => t.id === id);
  const IM = (id) => P.images.find((t) => t.id === id);
  const toast = (m, bad) => X.toast(m, bad);
  const cols = (c) => Math.ceil(c.w / c.gw), rows = (c) => Math.ceil(c.h / c.gh);

  // 履歴: 変更ごとの記録を積む。記録 = { b, a(変更前/後のプロジェクトJSON。画像データは含めない), masks(当たり判定の変更した区画), oldM/newM(マップの大きさ変更で入れ替えた判定画像) }
  const H = { u: [], r: [], cur: '' };
  const snap = () => JSON.stringify({ ...P, cur: 0 });
  function histReset() { H.u = []; H.r = []; H.cur = snap(); syncUndo(); }
  function commit(extra) {
    const s = snap(), ex = extra || {}, has = (ex.masks && ex.masks.length) || ex.oldM;
    if (s === H.cur && !has) return false;
    const it = Object.assign({ b: H.cur, a: s }, ex);
    if (s === H.cur) { it.b = null; it.a = null; }
    H.u.push(it); if (H.u.length > 120) H.u.shift();
    H.cur = s; H.r.length = 0; S.dirty = true; if (R.thumbs) R.thumbs.delete(S.co); syncUndo(); refreshAll();
    return true;
  }
  function applyHist(it, un) {
    if (un) { if (it.oldM) for (const [k, v] of it.oldM) MASKS.set(k, v); } else if (it.newM) for (const [k, v] of it.newM) MASKS.set(k, v);
    (it.masks || []).forEach((m) => { const cv = MASKS.get(m.lid); if (!cv) return; const g = cv.getContext('2d'); m.chunks.forEach((c) => g.putImageData(un ? c.b : c.a, c.x, c.y)); });
    R.thumbs = new Map();
    const st = un ? it.b : it.a;
    if (st != null) { H.cur = st; restore(st); } else { S.dirty = true; refreshAll(); }
  }
  function restore(s) {
    P = JSON.parse(s);
    if (!P.costumes.some((c) => c.id === S.co)) S.co = P.costumes[0].id;
    P.cur = S.co;
    const co = CO();
    if (!co.layers.some((l) => l.id === S.ly)) S.ly = co.layers[0] ? co.layers[co.layers.length - 1].id : null;
    S.sel = new Set([...S.sel].filter((id) => co.layers.some((l) => l.objs.some((o) => o.id === id))));
    if (S.ts && !TS(S.ts)) { S.ts = P.tilesets[0] ? P.tilesets[0].id : null; S.pal = null; S.stamp = null; }
    if (S.img && !IM(S.img)) S.img = null;
    if (!CT(S.ctype)) S.ctype = P.ctypes[0].id;
    S.dirty = true; refreshAll();
  }
  function undo() { if (!H.u.length) return toast('これ以上、元に戻せません'); const it = H.u.pop(); H.r.push(it); applyHist(it, true); syncUndo(); }
  function redo() { if (!H.r.length) return toast('やり直せる操作がありません'); const it = H.r.pop(); H.u.push(it); applyHist(it, false); syncUndo(); }
  function syncUndo() { if (R.undo) { R.undo.disabled = !H.u.length; R.redo.disabled = !H.r.length; } }

  /* ============================ 2. 画像 ============================ */
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const cvOf = (src, w, h) => { const c = mk(w, h); c.getContext('2d').drawImage(src, 0, 0); return c; };
  const newVersion = (cv) => { const v = uid('v'); STORE.set(v, { cv, w: cv.width, h: cv.height }); return v; };
  async function readImages(files) {
    const out = [], bad = [];
    for (const f of [...files]) {
      if (!(/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name))) { bad.push(f.name + '(画像ではありません)'); continue; }
      try {
        const url = URL.createObjectURL(f);
        let im;
        try { im = await X.loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
        const w = im.naturalWidth || 300, h = im.naturalHeight || 300;
        if (w > MAXPX || h > MAXPX) { bad.push(f.name + '(' + MAXPX + 'px を超えています)'); continue; }
        out.push({ name: f.name.replace(/\.[^.]*$/, '') || '画像', cv: cvOf(im, w, h) });
      } catch (e) { bad.push(f.name + '(' + e.message + ')'); }
    }
    if (bad.length) await X.alert('読み込めなかったファイル:\n・' + bad.join('\n・'));
    return out;
  }
  function addImages(list) {
    const ids = [];
    for (const it of list) {
      const a = { id: uid('i'), name: X.uniqueName(it.name, P.images.map((x) => x.name)), v: newVersion(it.cv) };
      P.images.push(a); ids.push(a.id);
    }
    if (ids.length) { S.img = ids[0]; S.tool = 'place'; commit(); toast(ids.length + '個の画像を追加しました。マップをタップすると配置できます'); }
  }
  async function addTilesets(list) {
    for (const it of list) {
      const r = await X.form('タイルセット「' + it.name + '」(' + it.cv.width + '×' + it.cv.height + ')', [
        { type: 'note', text: 'タイルセットは、同じ大きさのタイルを並べた1枚の画像です。' },
        { k: 'tw', label: 'タイルの幅(px)', type: 'number', value: CO().gw, min: 1, max: 1024 },
        { k: 'th', label: 'タイルの高さ(px)', type: 'number', value: CO().gh, min: 1, max: 1024 },
        { k: 'margin', label: '外側の余白(px)', type: 'number', value: 0, min: 0, max: 512 },
        { k: 'spacing', label: 'タイルの間隔(px)', type: 'number', value: 0, min: 0, max: 512 },
        { k: 'auto', label: 'オートタイル', type: 'select', value: '', options: [['', 'なし(普通のタイルセット)'], ['4', '4方向(16種類)'], ['47', '8方向(47種類)']], note: '隣と自動でつながるタイルセット。並べ方は、書き出せるテンプレートを見てください' },
        { k: 'gridfit', label: 'マップのグリッドをタイルの大きさに合わせる', type: 'check', value: !P.tilesets.length, note: 'マップにタイルがまだ無いときだけ変わります' },
      ], { ok: '追加' });
      if (!r) continue;
      const ts = { id: uid('s'), name: X.uniqueName(it.name, P.tilesets.map((x) => x.name)), v: newVersion(it.cv), tw: r.tw, th: r.th, margin: r.margin, spacing: r.spacing, auto: r.auto };
      P.tilesets.push(ts); S.ts = ts.id; S.pal = null; S.stamp = null;
      const co = CO();
      if (r.gridfit && !co.layers.some((l) => Object.keys(l.cells).length)) { co.gw = r.tw; co.gh = r.th; }
      commit();
      pickDefaultStamp();
    }
  }
  const memoGeom = () => { const m = new Map(); return (ts) => { if (m.has(ts.id)) return m.get(ts.id); const s = STORE.get(ts.v); let g = null; if (s) { const cs = Math.max(1, Math.floor((s.w - ts.margin * 2 + ts.spacing) / (ts.tw + ts.spacing))), rs = Math.max(1, Math.floor((s.h - ts.margin * 2 + ts.spacing) / (ts.th + ts.spacing))); g = { s, cols: cs, rows: rs }; } m.set(ts.id, g); return g; }; };

  /* ============================ 3. オートタイル ============================ */
  // 8方向の隣り合わせの組み合わせ(角は、両隣がつながっているときだけ数える)47種類 → 番号(0〜46)
  const A47 = new Map();
  (() => { const u = new Set(); for (let m = 0; m < 256; m++) { let n = m; if (!((n & 1) && (n & 4))) n &= ~2; if (!((n & 4) && (n & 16))) n &= ~8; if (!((n & 16) && (n & 64))) n &= ~32; if (!((n & 64) && (n & 1))) n &= ~128; u.add(n); } [...u].sort((a, b) => a - b).forEach((m, i) => A47.set(m, i)); })();
  // 並び: N=1, NE=2, E=4, SE=8, S=16, SW=32, W=64, NW=128(時計回り)
  function autoIndex(L, x, y, ts) {
    if (!ts.auto) return 0;
    const has = (a, b) => { const c = L.cells[a + ',' + b]; return c && c[0] === ts.id && c[1] < 0 ? 1 : 0; };
    const n = has(x, y - 1), e = has(x + 1, y), s = has(x, y + 1), w = has(x - 1, y);
    if (ts.auto === '4') return n | (e << 1) | (s << 2) | (w << 3);
    let m = n | (e << 2) | (s << 4) | (w << 6);
    if (n && e && has(x + 1, y - 1)) m |= 2;
    if (e && s && has(x + 1, y + 1)) m |= 8;
    if (s && w && has(x - 1, y + 1)) m |= 32;
    if (w && n && has(x - 1, y - 1)) m |= 128;
    return A47.get(m);
  }
  // オートタイルの絵のテンプレート(番号と、つながり方の目安を描いた画像)を作る。4方向は 4×4、47種類は 8×6 で並べる
  function autoTemplate(ts) {
    const is4 = ts.auto === '4', cs = is4 ? 4 : 8, rs = is4 ? 4 : 6, tw = Math.max(16, ts.tw), th = Math.max(16, ts.th);
    const cv = mk(cs * tw, rs * th), g = cv.getContext('2d'), masks = is4 ? [...Array(16).keys()] : [...A47.keys()].sort((a, b) => A47.get(a) - A47.get(b));
    masks.forEach((m, i) => {
      const x = (i % cs) * tw, y = Math.floor(i / cs) * th, b = Math.max(3, Math.round(Math.min(tw, th) / 6));
      g.fillStyle = '#7ccf8f'; g.fillRect(x, y, tw, th);
      g.fillStyle = '#2f6b45';
      const N = is4 ? m & 1 : m & 1, E = is4 ? m & 2 : m & 4, S2 = is4 ? m & 4 : m & 16, W = is4 ? m & 8 : m & 64;
      if (!N) g.fillRect(x, y, tw, b); if (!S2) g.fillRect(x, y + th - b, tw, b); if (!W) g.fillRect(x, y, b, th); if (!E) g.fillRect(x + tw - b, y, b, th);
      if (!is4) { if (N && E && !(m & 2)) g.fillRect(x + tw - b, y, b, b); if (E && S2 && !(m & 8)) g.fillRect(x + tw - b, y + th - b, b, b); if (S2 && W && !(m & 32)) g.fillRect(x, y + th - b, b, b); if (W && N && !(m & 128)) g.fillRect(x, y, b, b); }
      if (Math.min(tw, th) >= 24) { g.fillStyle = '#fff'; g.font = 'bold ' + Math.round(Math.min(tw, th) / 3) + 'px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i), x + tw / 2, y + th / 2); }
      g.strokeStyle = '#0003'; g.strokeRect(x + 0.5, y + 0.5, tw - 1, th - 1);
    });
    return cv;
  }

  /* ============================ 4. 描画 ============================ */
  function drawCell(ctx, L, x, y, cell, co, memo) {
    const ts = TS(cell[0]);
    if (!ts) return;
    const g = memo(ts);
    if (!g) return;
    let idx = cell[1];
    if (idx < 0) idx = autoIndex(L, x, y, ts);
    if (idx == null || idx < 0 || idx >= g.cols * g.rows) return;
    const sx = ts.margin + (idx % g.cols) * (ts.tw + ts.spacing), sy = ts.margin + Math.floor(idx / g.cols) * (ts.th + ts.spacing), dx = x * co.gw, dy = y * co.gh;
    if (!cell[2] && !cell[3]) ctx.drawImage(g.s.cv, sx, sy, ts.tw, ts.th, dx, dy, co.gw, co.gh);
    else {
      ctx.save(); ctx.translate(dx + co.gw / 2, dy + co.gh / 2); ctx.rotate((cell[2] * Math.PI) / 2); if (cell[3]) ctx.scale(-1, 1);
      ctx.drawImage(g.s.cv, sx, sy, ts.tw, ts.th, -co.gw / 2, -co.gh / 2, co.gw, co.gh); ctx.restore();
    }
  }
  function drawObj(ctx, o) {
    const im = IM(o.img), s = im && STORE.get(im.v);
    if (!s) return;
    ctx.save(); ctx.translate(o.x + o.w / 2, o.y + o.h / 2); ctx.rotate((o.rot * Math.PI) / 180);
    if (o.fx || o.fy) ctx.scale(o.fx ? -1 : 1, o.fy ? -1 : 1);
    ctx.drawImage(s.cv, -o.w / 2, -o.h / 2, o.w, o.h); ctx.restore();
  }
  // マップを描く(ワールド座標。呼び出し側が拡大・移動を設定しておく)。o: { view:{x0,y0,x1,y1}, filter(layer), outside }
  function renderMap(ctx, co, o) {
    o = o || {};
    const memo = memoGeom(), vb = o.view || { x0: 0, y0: 0, x1: co.w, y1: co.h };
    ctx.save();
    ctx.imageSmoothingEnabled = !!co.smooth;
    ctx.beginPath(); ctx.rect(0, 0, co.w, co.h); ctx.clip();
    if (co.bg) { ctx.fillStyle = co.bg; ctx.fillRect(0, 0, co.w, co.h); }
    for (const L of co.layers) {
      if (!L.vis || (o.filter && !o.filter(L))) continue;
      ctx.globalAlpha = L.op / 100;
      if (L.type === 'bg' && L.color) { ctx.fillStyle = L.color; ctx.fillRect(0, 0, co.w, co.h); }
      if (L.type === 'tile') {
        const c0 = Math.max(0, Math.floor(vb.x0 / co.gw)), c1 = Math.min(cols(co) - 1, Math.floor(vb.x1 / co.gw)), r0 = Math.max(0, Math.floor(vb.y0 / co.gh)), r1 = Math.min(rows(co) - 1, Math.floor(vb.y1 / co.gh));
        if (c1 >= c0 && r1 >= r0) {
          const keys = Object.keys(L.cells);
          if (keys.length < (c1 - c0 + 1) * (r1 - r0 + 1)) { for (const k of keys) { const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1); if (x >= c0 && x <= c1 && y >= r0 && y <= r1) drawCell(ctx, L, x, y, L.cells[k], co, memo); } }
          else for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) { const c = L.cells[x + ',' + y]; if (c) drawCell(ctx, L, x, y, c, co, memo); }
        }
      } else if (L.type === 'collision') {
        const m = MASKS.get(L.id);
        if (m && m.width === co.w && m.height === co.h) { ctx.save(); ctx.imageSmoothingEnabled = false; ctx.globalAlpha = o.solid ? 1 : o.colAlpha != null ? o.colAlpha : L.op / 100; ctx.drawImage(m, 0, 0); ctx.restore(); }
      } else L.objs.forEach((ob) => drawObj(ctx, ob));
    }
    ctx.restore();
    if (o.outside) { // マップの外にはみ出した画像を薄く見せる(編集画面だけ)
      ctx.save(); ctx.beginPath(); ctx.rect(-1e6, -1e6, 2e6, 2e6); ctx.rect(0, 0, co.w, co.h); ctx.clip('evenodd'); ctx.globalAlpha = 0.3; ctx.imageSmoothingEnabled = !!co.smooth;
      for (const L of co.layers) if (L.vis && isObjL(L)) L.objs.forEach((ob) => drawObj(ctx, ob));
      ctx.restore();
    }
  }
  let raf = 0, miniDirty = true;
  const draw = () => { miniDirty = true; if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); }); };
  const cssv = (n, d) => (R.root ? getComputedStyle(R.root).getPropertyValue(n).trim() || d : d);
  const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  function checker(g, x0, y0, w, h, z) {
    const c1 = dark() ? '#4a5068' : '#c8ccd4', c2 = dark() ? '#33384d' : '#ffffff', cs = Math.max(6, 8 * Math.min(Math.max(z, 1), 2));
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = c2; g.fillRect(x0, y0, w, h); g.fillStyle = c1;
    for (let yy = 0, r = 0; yy < h; yy += cs, r++) for (let xx = (r % 2) * cs; xx < w; xx += cs * 2) g.fillRect(x0 + xx, y0 + yy, Math.min(cs, w - xx), Math.min(cs, h - yy));
    g.restore();
  }
  const toScr = (x, y) => [S.ox + x * S.z, S.oy + y * S.z];
  const toWorld = (x, y) => [(x - S.ox) / S.z, (y - S.oy) / S.z];
  function paint() {
    const cv = R.cv; if (!cv || !S.open) return;
    const co = CO(), dpr = global.devicePixelRatio || 1, W = cv.clientWidth, H2 = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H2 * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H2 * dpr); }
    const g = cv.getContext('2d'), z = S.z;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = cssv('--ws', '#dfe4ea'); g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const x0 = S.ox, y0 = S.oy, w = co.w * z, h = co.h * z;
    g.save(); g.shadowColor = '#0004'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.fillRect(x0, y0, w, h); g.restore();
    checker(g, x0, y0, w, h, z);
    g.save(); g.translate(x0, y0); g.scale(z, z); g.imageSmoothingEnabled = z < 1 ? true : !!co.smooth;
    const [vx0, vy0] = toWorld(0, 0), [vx1, vy1] = toWorld(W, H2);
    renderMap(g, co, { view: { x0: vx0, y0: vy0, x1: vx1, y1: vy1 }, outside: true, filter: mainFilter });
    g.restore();
    // グリッド
    if (S.grid && co.gw * z >= 4 && co.gh * z >= 4) {
      g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.lineWidth = 1; g.strokeStyle = dark() ? '#ffffff30' : '#00000030'; g.beginPath();
      const a = Math.max(0, Math.floor(-x0 / (co.gw * z))), b = Math.min(cols(co), Math.ceil((W - x0) / (co.gw * z)));
      for (let i = a; i <= b; i++) { const px = Math.round(x0 + i * co.gw * z) + 0.5; g.moveTo(px, y0); g.lineTo(px, y0 + h); }
      const c = Math.max(0, Math.floor(-y0 / (co.gh * z))), d = Math.min(rows(co), Math.ceil((H2 - y0) / (co.gh * z)));
      for (let i = c; i <= d; i++) { const py = Math.round(y0 + i * co.gh * z) + 0.5; g.moveTo(x0, py); g.lineTo(x0 + w, py); }
      g.stroke(); g.restore();
    }
    g.strokeStyle = '#855cd6'; g.lineWidth = 1; g.strokeRect(x0 - 0.5, y0 - 0.5, w + 1, h + 1);
    overlay(g, co);
    g.setTransform(1, 0, 0, 1, 0, 0);
    drawMini();
  }
  const tileTool = () => ['brush', 'erase', 'fill', 'rect', 'replace', 'tsel'].includes(S.tool);
  function overlay(g, co) {
    const L = LY(), z = S.z;
    const cellRect = (a, b, fill) => { const cx0 = Math.min(a[0], b[0]), cy0 = Math.min(a[1], b[1]), cx1 = Math.max(a[0], b[0]) + 1, cy1 = Math.max(a[1], b[1]) + 1; const [px, py] = toScr(cx0 * co.gw, cy0 * co.gh); g.save(); if (fill) { g.fillStyle = '#855cd633'; g.fillRect(px, py, (cx1 - cx0) * co.gw * z, (cy1 - cy0) * co.gh * z); } g.strokeStyle = '#855cd6'; g.lineWidth = 1.5; g.setLineDash([5, 3]); g.strokeRect(px, py, (cx1 - cx0) * co.gw * z, (cy1 - cy0) * co.gh * z); g.restore(); };
    if (L && L.type === 'tile') {
      if (S.csel) cellRect([S.csel.x0, S.csel.y0], [S.csel.x1, S.csel.y1], true);
      if (G && G.k === 'rect') cellRect(G.a, G.b, true);
      if (G && G.k === 'csel') cellRect(G.a, G.b, true);
      // ブラシの見本(うす表示)
      if (R.hov && ['brush', 'fill', 'rect', 'replace'].includes(S.tool) && S.stamp && !(G && G.k !== 'paint')) {
        const memo = memoGeom(), st = S.stamp;
        g.save(); g.translate(S.ox, S.oy); g.scale(z, z); g.globalAlpha = 0.6; g.imageSmoothingEnabled = !!co.smooth;
        const ghostL = { cells: {} };
        for (let j = 0; j < st.h; j++) for (let i = 0; i < st.w; i++) { const c = st.cells[j * st.w + i]; if (c) drawCell(g, ghostL, R.hov[0] + i, R.hov[1] + j, c, co, memo); }
        g.restore();
        cellRect(R.hov, [R.hov[0] + (S.tool === 'brush' ? st.w - 1 : 0), R.hov[1] + (S.tool === 'brush' ? st.h - 1 : 0)], false);
      } else if (R.hov && S.tool === 'erase') cellRect(R.hov, R.hov, false);
    }
    if (L && L.type === 'collision') { colBrushCursor(g, co); colRectPreview(g, co); }
    if (isObjL(L)) {
      const sel = selObjs();
      g.lineWidth = 1.5;
      sel.forEach((o) => { const c = corners(o); g.strokeStyle = '#855cd6'; g.beginPath(); c.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke(); });
      if (sel.length === 1) {
        const hs = handles(sel[0]), hr = handleR();
        g.fillStyle = '#fff'; g.strokeStyle = '#855cd6';
        hs.forEach((q) => { g.beginPath(); if (q.k === 'rot') g.arc(q.x, q.y, hr * 0.8, 0, 7); else g.rect(q.x - hr * 0.7, q.y - hr * 0.7, hr * 1.4, hr * 1.4); g.fill(); g.stroke(); });
        const rh = hs.find((q) => q.k === 'rot'), tc = hs.find((q) => q.k === 'n'); g.beginPath(); g.moveTo(tc.x, tc.y); g.lineTo(rh.x, rh.y); g.stroke();
      }
      if (S.tool === 'place' && R.hovW && S.img) { const im = IM(S.img), s = im && STORE.get(im.v); if (s) { g.save(); g.globalAlpha = 0.55; g.translate(S.ox, S.oy); g.scale(z, z); const pos = placePos(R.hovW, s); g.drawImage(s.cv, pos[0], pos[1], s.w, s.h); g.restore(); } }
      if (G && G.k === 'band') { g.save(); g.fillStyle = '#855cd622'; g.strokeStyle = '#855cd6'; g.setLineDash([4, 3]); const b = G.band; g.fillRect(b.x, b.y, b.w, b.h); g.strokeRect(b.x, b.y, b.w, b.h); g.restore(); }
    }
  }
  function fit() {
    if (!R.cv) return;
    const W = R.cv.clientWidth, H2 = R.cv.clientHeight, co = CO();
    if (W < 10 || H2 < 10) return;
    S.z = clamp(Math.min((W - 48) / co.w, (H2 - 48) / co.h), 0.02, 32); S.ox = (W - co.w * S.z) / 2; S.oy = (H2 - co.h * S.z) / 2;
    syncStatus(); draw();
  }
  function zoomAt(px, py, nz) { nz = clamp(nz, 0.02, 64); const [wx, wy] = toWorld(px, py); S.z = nz; S.ox = px - wx * nz; S.oy = py - wy * nz; syncStatus(); draw(); }
  // 小さな全体図(右パネル)。クリック/ドラッグで表示位置を動かせる
  function drawMini() {
    const c = R.mini; if (!c || !miniDirty || R.right.hidden) return;
    miniDirty = false;
    const co = CO(), W = Math.max(60, Math.round(c.parentElement.clientWidth)), k = Math.min(W / co.w, 140 / co.h), cw = Math.max(1, Math.round(co.w * k)), ch = Math.max(1, Math.round(co.h * k)), dpr = global.devicePixelRatio || 1;
    c.style.width = cw + 'px'; c.style.height = ch + 'px'; c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    checker(g, 0, 0, cw, ch, 1);
    g.save(); g.scale(k, k); g.imageSmoothingEnabled = k < 1; renderMap(g, co, { filter: mainFilter }); g.restore();
    const vw = R.cv.clientWidth / S.z, vh = R.cv.clientHeight / S.z, [vx, vy] = toWorld(0, 0);
    g.strokeStyle = '#855cd6'; g.lineWidth = 1.5; g.strokeRect(vx * k, vy * k, vw * k, vh * k);
    R.miniK = k;
  }

  /* ============================ 5. タイルの操作 ============================ */
  // スタンプ(ブラシの形): { w, h, cells[ [tsId, idx, rot, flip] | null ] }
  function pickDefaultStamp() {
    const ts = TS(S.ts);
    if (!ts) { S.stamp = null; return; }
    if (ts.auto) { S.stamp = { w: 1, h: 1, cells: [[ts.id, -1, 0, 0]] }; S.pal = { x0: 0, y0: 0, x1: 0, y1: 0 }; return; }
    const g = memoGeom()(ts);
    if (!g) { S.stamp = null; return; }
    setPal(0, 0, 0, 0);
  }
  function setPal(x0, y0, x1, y1) {
    const ts = TS(S.ts), g = ts && memoGeom()(ts);
    if (!g) return;
    x0 = clamp(x0, 0, g.cols - 1); x1 = clamp(x1, 0, g.cols - 1); y0 = clamp(y0, 0, g.rows - 1); y1 = clamp(y1, 0, g.rows - 1);
    const a = Math.min(x0, x1), b = Math.max(x0, x1), c = Math.min(y0, y1), d = Math.max(y0, y1), cells = [];
    for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) cells.push([ts.id, ts.auto ? -1 : y * g.cols + x, 0, 0]);
    S.pal = { x0: a, y0: c, x1: b, y1: d };
    S.stamp = ts.auto ? { w: 1, h: 1, cells: [[ts.id, -1, 0, 0]] } : { w: b - a + 1, h: d - c + 1, cells };
    if (!tileTool() || S.tool === 'erase' || S.tool === 'tsel') S.tool = 'brush';
    syncPanel(); drawPal(); draw();
  }
  // スタンプの回転・反転(全体の形も入れ替える)
  function stampXform(kind) {
    const st = S.stamp;
    if (!st) return toast('先にタイルを選んでください', true);
    const co = CO();
    if ((kind === 'rot' || kind === 'rotl') && co.gw !== co.gh) return toast('マスが正方形でないので、回転はできません(反転は使えます)', true);
    const out = { w: st.w, h: st.h, cells: [] };
    const at = (x, y) => st.cells[y * st.w + x];
    if (kind === 'rot' || kind === 'rotl') {
      const n = kind === 'rot' ? 1 : 3;
      let cur = st;
      for (let t = 0; t < n; t++) { const nw = cur.h, nh = cur.w, cells = new Array(nw * nh).fill(null); for (let y = 0; y < cur.h; y++) for (let x = 0; x < cur.w; x++) { const c = cur.cells[y * cur.w + x]; cells[x * nw + (cur.h - 1 - y)] = c && [c[0], c[1], (c[2] + 1) % 4, c[3]]; } cur = { w: nw, h: nh, cells }; }
      S.stamp = cur;
    } else if (kind === 'fh') {
      for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) { const c = at(st.w - 1 - x, y); out.cells.push(c && [c[0], c[1], (4 - c[2]) % 4, 1 - c[3]]); }
      S.stamp = out;
    } else if (kind === 'fv') {
      for (let y = 0; y < st.h; y++) for (let x = 0; x < st.w; x++) { const c = at(x, st.h - 1 - y); out.cells.push(c && [c[0], c[1], (6 - c[2]) % 4, 1 - c[3]]); }
      S.stamp = out;
    }
    draw(); syncPanel();
  }
  const inMap = (co, x, y) => x >= 0 && y >= 0 && x < cols(co) && y < rows(co);
  const cellKey = (x, y) => x + ',' + y;
  function usable(type) {
    const L = LY();
    if (!L) { toast('先にレイヤーを選んでください', true); return null; }
    const okT = type === 'tile' ? L.type === 'tile' : type === 'col' ? L.type === 'collision' : isObjL(L);
    if (!okT) { toast(type === 'tile' ? 'タイルレイヤーを選んでください(いまは「' + LTYPE[L.type] + '」)' : type === 'col' ? '当たり判定レイヤーを選んでください(いまは「' + LTYPE[L.type] + '」)' : 'オブジェクト・背景・その他のレイヤーを選んでください', true); return null; }
    if (!L.vis) { toast('レイヤー「' + L.name + '」は非表示です。表示にしてから編集してください', true); return null; }
    if (L.lock) { toast('レイヤー「' + L.name + '」はロックされています', true); return null; }
    return L;
  }
  function stampAt(L, co, cx, cy, st) {
    for (let j = 0; j < st.h; j++) for (let i = 0; i < st.w; i++) { const c = st.cells[j * st.w + i]; if (c && inMap(co, cx + i, cy + j)) L.cells[cellKey(cx + i, cy + j)] = c.slice(); }
  }
  function lineCells(a, b, fn) { let [x0, y0] = a; const [x1, y1] = b, dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx - dy; for (;;) { fn(x0, y0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 > -dy) { e -= dy; x0 += sx; } if (e2 < dx) { e += dx; y0 += sy; } } }
  function tilePattern(st, ox, oy, x, y) { const i = (((x - ox) % st.w) + st.w) % st.w, j = (((y - oy) % st.h) + st.h) % st.h; return st.cells[j * st.w + i]; }
  function fillRegion(L, co, cx, cy) {
    if (!S.stamp) return toast('先にタイルを選んでください', true);
    if (!inMap(co, cx, cy)) return;
    const C = cols(co), Rr = rows(co);
    if (C * Rr > MAXCELLS) return toast('マスが多すぎて塗りつぶせません', true);
    const sg = (c) => (c ? c.join(',') : ''), target = sg(L.cells[cellKey(cx, cy)]), seen = new Uint8Array(C * Rr), q = [[cx, cy]], st = S.stamp;
    seen[cy * C + cx] = 1;
    let n = 0;
    while (q.length) {
      const [x, y] = q.pop(), nc = tilePattern(st, cx, cy, x, y);
      if (nc) L.cells[cellKey(x, y)] = nc.slice(); else delete L.cells[cellKey(x, y)];
      n++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= C || ny >= Rr || seen[ny * C + nx]) continue; if (sg(L.cells[cellKey(nx, ny)]) !== target) continue; seen[ny * C + nx] = 1; q.push([nx, ny]); }
    }
    return n;
  }
  function rectFill(L, co, a, b) {
    if (!S.stamp) return toast('先にタイルを選んでください', true);
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!inMap(co, x, y)) continue; const c = tilePattern(S.stamp, x0, y0, x, y); if (c) L.cells[cellKey(x, y)] = c.slice(); }
  }
  function replaceTiles(L, co, cx, cy) {
    if (!S.stamp) return toast('先に、置き換えたい新しいタイルを選んでください', true);
    const from = L.cells[cellKey(cx, cy)];
    if (!from) return toast('置き換えるタイルの上をタップしてください(何も置かれていません)', true);
    const to = S.stamp.cells[0];
    if (!to) return;
    const sel = S.csel, same = (c) => c && c[0] === from[0] && c[1] === from[1];
    let n = 0;
    for (const k of Object.keys(L.cells)) {
      if (!same(L.cells[k])) continue;
      const i = k.indexOf(','), x = +k.slice(0, i), y = +k.slice(i + 1);
      if (sel && !(x >= sel.x0 && x <= sel.x1 && y >= sel.y0 && y <= sel.y1)) continue;
      L.cells[k] = to.slice(); n++;
    }
    toast(n + '個のタイルを置き換えました' + (sel ? '(選択範囲の中だけ)' : '(このレイヤー全体)'));
  }
  function selCells(L) { // 選択範囲のタイルをコピー用に取り出す
    const s = S.csel; if (!s) return null;
    const w = s.x1 - s.x0 + 1, h = s.y1 - s.y0 + 1, cells = [];
    for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) { const c = L.cells[cellKey(x, y)]; cells.push(c ? c.slice() : null); }
    return { w, h, cells };
  }
  function copySel(cut) {
    const L = LY();
    if (!L || L.type !== 'tile') return false;
    if (!S.csel) { toast('先に「範囲選択」でマスを選んでください', true); return true; }
    S.clip = selCells(L);
    if (cut) { if (!usable('tile')) return true; clearSel(); } else toast('選択範囲をコピーしました。貼り付け(Ctrl+V)でブラシになります');
    return true;
  }
  function clearSel() {
    const L = usable('tile'); if (!L) return;
    if (!S.csel) return toast('先に「範囲選択」でマスを選んでください', true);
    const s = S.csel; for (let y = s.y0; y <= s.y1; y++) for (let x = s.x0; x <= s.x1; x++) delete L.cells[cellKey(x, y)];
    commit();
  }
  function pasteClip() {
    const L = LY();
    if (L && L.type !== 'tile') return false;
    if (!S.clip) { toast('コピーしたタイルがありません', true); return true; }
    S.stamp = { w: S.clip.w, h: S.clip.h, cells: S.clip.cells.map((c) => c && c.slice()) }; S.pal = null; S.tool = 'brush'; syncPanel(); drawPal(); draw();
    toast('貼り付けたい場所をタップしてください(ブラシと同じように置けます)');
    return true;
  }

  /* ============================ 6. オブジェクトの操作 ============================ */
  const rad = (d) => (d * Math.PI) / 180;
  const selObjs = () => { const L = LY(); return isObjL(L) ? L.objs.filter((o) => S.sel.has(o.id)) : []; };
  function aabb(o) { const cx = o.x + o.w / 2, cy = o.y + o.h / 2, t = rad(o.rot), c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)), bw = o.w * c + o.h * s, bh = o.w * s + o.h * c; return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }; }
  function setAabbPos(o, x, y) { const b = aabb(o); o.x += x - b.x; o.y += y - b.y; }
  function corners(o) { const cx = o.x + o.w / 2, cy = o.y + o.h / 2, t = rad(o.rot), c = Math.cos(t), s = Math.sin(t); return [[-o.w / 2, -o.h / 2], [o.w / 2, -o.h / 2], [o.w / 2, o.h / 2], [-o.w / 2, o.h / 2]].map(([px, py]) => toScr(cx + px * c - py * s, cy + px * s + py * c)); }
  const handleR = () => (matchMedia('(pointer:coarse)').matches ? 12 : 7);
  function handles(o) {
    const cx = o.x + o.w / 2, cy = o.y + o.h / 2, t = rad(o.rot), c = Math.cos(t), s = Math.sin(t), P2 = (lx, ly) => toScr(cx + lx * c - ly * s, cy + lx * s + ly * c);
    const list = [['nw', -1, -1], ['n', 0, -1], ['ne', 1, -1], ['e', 1, 0], ['se', 1, 1], ['s', 0, 1], ['sw', -1, 1], ['w', -1, 0]].map(([k, sx, sy]) => { const p = P2((sx * o.w) / 2, (sy * o.h) / 2); return { k, sx, sy, x: p[0], y: p[1] }; });
    const n = P2(0, -o.h / 2), off = handleR() * 3.2, ux = -s, uy = -c, len = Math.hypot(ux, uy) || 1;
    list.push({ k: 'rot', x: n[0] + (ux / len) * off, y: n[1] + (uy / len) * off });
    return list;
  }
  function hitObj(L, wx, wy) {
    for (let i = L.objs.length - 1; i >= 0; i--) {
      const o = L.objs[i], cx = o.x + o.w / 2, cy = o.y + o.h / 2, t = -rad(o.rot), dx = wx - cx, dy = wy - cy, lx = dx * Math.cos(t) - dy * Math.sin(t), ly = dx * Math.sin(t) + dy * Math.cos(t);
      if (Math.abs(lx) <= o.w / 2 && Math.abs(ly) <= o.h / 2) return o;
    }
    return null;
  }
  function placePos(w, s) { // 配置の位置(中心をポインターに。スナップONならグリッドの角・マスの中心へ)
    const co = CO();
    let x = w[0] - s.w / 2, y = w[1] - s.h / 2;
    if (S.snap) { x = Math.round(x / co.gw) * co.gw; y = Math.round(y / co.gh) * co.gh; }
    return [x, y];
  }
  function placeObj(wx, wy) {
    const L = usable('obj'); if (!L) return;
    const im = IM(S.img), s = im && STORE.get(im.v);
    if (!s) return toast('先に、右の「画像」から配置する画像を選んでください', true);
    const [x, y] = placePos([wx, wy], s), o = { id: uid('o'), img: im.id, x, y, w: s.w, h: s.h, rot: 0, fx: false, fy: false };
    L.objs.push(o); S.sel = new Set([o.id]); commit();
  }
  function delObjs() { const L = usable('obj'); if (!L) return; if (!S.sel.size) return; L.objs = L.objs.filter((o) => !S.sel.has(o.id)); S.sel.clear(); commit(); }
  function dupObjs() { const L = usable('obj'); if (!L) return; const l = selObjs(); if (!l.length) return toast('先に画像を選んでください', true); const n = l.map((o) => ({ ...X.clone(o), id: uid('o'), x: o.x + CO().gw, y: o.y + CO().gh })); L.objs.push(...n); S.sel = new Set(n.map((o) => o.id)); commit(); }
  function orderObjs(front) { const L = usable('obj'); if (!L) return; const l = selObjs(); if (!l.length) return toast('先に画像を選んでください', true); const a = L.objs.filter((o) => !S.sel.has(o.id)), b = L.objs.filter((o) => S.sel.has(o.id)); L.objs = front ? a.concat(b) : b.concat(a); commit(); }
  function flipObjs(hz) { const L = usable('obj'); if (!L) return; const l = selObjs(); if (!l.length) return toast('先に画像を選んでください', true); l.forEach((o) => { if (hz) o.fx = !o.fx; else o.fy = !o.fy; }); commit(); }
  function rotObjs(d) { const L = usable('obj'); if (!L) return; const l = selObjs(); if (!l.length) return toast('先に画像を選んでください', true); l.forEach((o) => { let r = ((o.rot + d) % 360 + 360) % 360; if (r > 180) r -= 360; o.rot = round(r); }); commit(); }
  function nudge(dx, dy) { const L = usable('obj'); if (!L) return; const l = selObjs(); if (!l.length) return; l.forEach((o) => { o.x += dx; o.y += dy; }); commit(); }
  function alignObjs(m) {
    const L = usable('obj'); if (!L) return;
    const l = selObjs(); if (!l.length) return toast('先に画像を選んでください', true);
    const co = CO(), bs = l.map(aabb);
    const box = l.length > 1 ? { x0: Math.min(...bs.map((b) => b.x)), y0: Math.min(...bs.map((b) => b.y)), x1: Math.max(...bs.map((b) => b.x + b.w)), y1: Math.max(...bs.map((b) => b.y + b.h)) } : { x0: 0, y0: 0, x1: co.w, y1: co.h };
    if (m === 'dh' || m === 'dv') {
      if (l.length < 3) return toast('等間隔に並べるには、3つ以上選んでください', true);
      const idx = l.map((o, i) => i).sort((a, b) => (m === 'dh' ? bs[a].x - bs[b].x : bs[a].y - bs[b].y));
      const tot = idx.reduce((s, i) => s + (m === 'dh' ? bs[i].w : bs[i].h), 0), span = m === 'dh' ? box.x1 - box.x0 : box.y1 - box.y0, gap = (span - tot) / (l.length - 1);
      let p = m === 'dh' ? box.x0 : box.y0;
      idx.forEach((i) => { if (m === 'dh') { setAabbPos(l[i], p, bs[i].y); p += bs[i].w + gap; } else { setAabbPos(l[i], bs[i].x, p); p += bs[i].h + gap; } });
    } else l.forEach((o, i) => { const b = bs[i]; if (m === 'l') setAabbPos(o, box.x0, b.y); else if (m === 'r') setAabbPos(o, box.x1 - b.w, b.y); else if (m === 'c') setAabbPos(o, (box.x0 + box.x1) / 2 - b.w / 2, b.y); else if (m === 't') setAabbPos(o, b.x, box.y0); else if (m === 'b') setAabbPos(o, b.x, box.y1 - b.h); else if (m === 'm') setAabbPos(o, b.x, (box.y0 + box.y1) / 2 - b.h / 2); });
    commit();
  }
  function copyObjs() { const L = LY(); if (!isObjL(L)) return false; const l = selObjs(); if (!l.length) { toast('先に画像を選んでください', true); return true; } S.oclip = X.clone(l); toast(l.length + '個をコピーしました'); return true; }
  function pasteObjs() { const L = LY(); if (!isObjL(L)) return false; if (!usable('obj')) return true; if (!S.oclip || !S.oclip.length) { toast('コピーした画像がありません', true); return true; } const n = S.oclip.map((o) => ({ ...X.clone(o), id: uid('o'), x: o.x + CO().gw, y: o.y + CO().gh })).filter((o) => IM(o.img)); L.objs.push(...n); S.sel = new Set(n.map((o) => o.id)); commit(); return true; }

  /* ============================ 7. レイヤー・マップ設定 ============================ */
  function selectLayer(id) {
    S.ly = id; S.sel.clear(); S.csel = null;
    const L = LY();
    if (L && S.tool !== 'hand') { if (L.type === 'tile' && !tileTool()) S.tool = 'brush'; else if (L.type === 'collision' && !colTool()) S.tool = 'cbrush'; else if (isObjL(L) && (tileTool() || colTool())) S.tool = S.img ? 'place' : 'osel'; }
    refreshAll();
  }
  function addLayer(type) {
    const co = CO(), n = co.layers.filter((l) => l.type === type).length + 1, L = newLayer(type, LTYPE[type] + n);
    if (type === 'collision') L.op = 70;
    const i = co.layers.findIndex((l) => l.id === S.ly);
    co.layers.splice(i + 1, 0, L); S.ly = L.id; commit(); selectLayer(L.id);
  }
  async function delLayer() {
    const co = CO(), L = LY();
    if (!L) return;
    if (co.layers.length <= 1) return toast('最後の1枚は削除できません', true);
    if (!(await X.confirm('レイヤー「' + L.name + '」を削除します。(元に戻せます)', '削除する', 'レイヤーの削除', true))) return;
    const i = co.layers.indexOf(L); co.layers.splice(i, 1); S.ly = co.layers[Math.min(i, co.layers.length - 1)].id; S.sel.clear(); S.csel = null; commit(); selectLayer(S.ly);
  }
  function dupLayer() {
    const co = CO(), L = LY(); if (!L) return;
    const n = X.clone(L); n.id = uid('L'); n.name = X.uniqueName(L.name, co.layers.map((l) => l.name)); n.objs.forEach((o) => { o.id = uid('o'); });
    if (L.type === 'collision') { const m = MASKS.get(L.id); if (m) { const c = mk(m.width, m.height); c.getContext('2d').drawImage(m, 0, 0); MASKS.set(n.id, c); } }
    co.layers.splice(co.layers.indexOf(L) + 1, 0, n); commit(); selectLayer(n.id);
  }
  async function renameLayer(L) {
    L = L || LY(); if (!L) return;
    const n = await X.prompt('レイヤーの名前', L.name, '名前の変更');
    if (n == null) return; const name = n.trim(); if (!name) return toast('名前を入力してください', true);
    L.name = name; commit();
  }
  function moveLayer(d) { const co = CO(), L = LY(); if (!L) return; const i = co.layers.indexOf(L), j = i + d; if (j < 0 || j >= co.layers.length) return; [co.layers[i], co.layers[j]] = [co.layers[j], co.layers[i]]; commit(); }
  function setMapSize(w, h) {
    const co = CO(); w = Math.round(clamp(w, 1, MAXPX)); h = Math.round(clamp(h, 1, MAXPX));
    if (w === co.w && h === co.h) return syncPanel();
    if (w * h > 1.6e8) { toast('マップが大きすぎます(約1億6千万ピクセルまで)', true); return syncPanel(); }
    if (Math.ceil(w / co.gw) * Math.ceil(h / co.gh) > MAXCELLS) { toast('マスの数が多すぎます。グリッドを大きくするか、マップを小さくしてください', true); return syncPanel(); }
    const oldM = new Map(), newM = new Map();
    co.layers.forEach((L) => { if (L.type !== 'collision') return; const m = MASKS.get(L.id); if (m) { oldM.set(L.id, m); const n = mk(w, h); n.getContext('2d').drawImage(m, 0, 0); newM.set(L.id, n); } });
    co.w = w; co.h = h; newM.forEach((v, k) => MASKS.set(k, v)); commit(oldM.size ? { oldM, newM } : undefined); fit();
  }
  function setGrid(gw, gh) {
    const co = CO(); gw = Math.round(clamp(gw, 1, 4096)); gh = Math.round(clamp(gh, 1, 4096));
    if (gw === co.gw && gh === co.gh) return syncPanel();
    if (Math.ceil(co.w / gw) * Math.ceil(co.h / gh) > MAXCELLS) { toast('マスの数が多すぎます', true); return syncPanel(); }
    if (co.layers.some((l) => Object.keys(l.cells).length)) toast('グリッドの大きさを変えました。置いたタイルは、マスの番号のまま新しい大きさで表示されます');
    co.gw = gw; co.gh = gh; commit();
  }

  /* ============================ 8. 入力 ============================ */
  let G = null, PI = null;
  const ptrs = new Map();
  const rel = (e) => { const r = R.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const cellAt = (wx, wy) => { const co = CO(); return [Math.floor(wx / co.gw), Math.floor(wy / co.gh)]; };
  function onDown(e) {
    R.cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { beginPinch(); return; }
    if (ptrs.size > 2) return;
    const [px, py] = rel(e), [wx, wy] = toWorld(px, py), co = CO();
    if (e.button === 1 || S.tool === 'hand' || S.space) { G = { k: 'pan', px, py, ox: S.ox, oy: S.oy }; return; }
    if (e.button === 2) return;
    const [cx, cy] = cellAt(wx, wy);
    R.hov = [cx, cy]; R.hovW = [wx, wy];
    if (colTool()) {
      const L = usable('col'); if (!L) return;
      if (!S.showCol) { S.showCol = true; syncCol(); }
      const ty = curType(); if (!ty) return toast('判定の種類がありません', true);
      const px = Math.floor(wx), py = Math.floor(wy), color = hex6(ty.color), t0 = S.tool;
      if (t0 === 'cbrush' || t0 === 'cerase') { strokeBegin(L, co); G = { k: 'cpaint', last: [px, py], erase: t0 === 'cerase', color }; maskDot(ST.cv.getContext('2d'), G, px, py, co); draw(); }
      else if (t0 === 'cfill') { strokeBegin(L, co); const ok = fillMask(L, co, px, py, color); if (!strokeEnd()) { ST = null; if (!ok) toast('そこはすでに同じ色です'); } draw(); }
      else G = { k: 'crect', a: [px, py], b: [px, py], color };
      return;
    }
    if (tileTool()) {
      const t = S.tool;
      if (t === 'tsel') { G = { k: 'csel', a: [cx, cy], b: [cx, cy] }; draw(); return; }
      const L = usable('tile'); if (!L) return;
      if (t === 'brush') { if (!S.stamp) return toast('先に右の「タイルセット」からタイルを選んでください', true); G = { k: 'paint', last: [cx, cy], changed: true }; stampAt(L, co, cx, cy, S.stamp); draw(); }
      else if (t === 'erase') { G = { k: 'paint', erase: true, last: [cx, cy] }; delete L.cells[cellKey(cx, cy)]; draw(); }
      else if (t === 'fill') { fillRegion(L, co, cx, cy); commit(); }
      else if (t === 'rect') { if (!S.stamp) return toast('先に右の「タイルセット」からタイルを選んでください', true); G = { k: 'rect', a: [cx, cy], b: [cx, cy] }; draw(); }
      else if (t === 'replace') { replaceTiles(L, co, cx, cy); commit(); }
      return;
    }
    // オブジェクト
    const L = LY();
    if (!isObjL(L)) return toast('オブジェクト・背景・その他のレイヤーを選んでください(いまは「' + (L ? LTYPE[L.type] : 'なし') + '」)', true);
    if (S.tool === 'place') { placeObj(wx, wy); return; }
    if (L.lock) return toast('レイヤー「' + L.name + '」はロックされています', true);
    const h = hitHandle(px, py);
    if (h) { const o = selObjs()[0]; G = { k: h.k === 'rot' ? 'rot' : 'scale', h, o, w0: o.w, h0: o.h, cx: o.x + o.w / 2, cy: o.y + o.h / 2, rot0: o.rot, moved: false }; return; }
    const o = hitObj(L, wx, wy), add = e.shiftKey || e.ctrlKey || e.metaKey || S.multi;
    if (o) {
      let toggleOff = false;
      if (add) { if (S.sel.has(o.id)) toggleOff = true; else S.sel.add(o.id); } else if (!S.sel.has(o.id)) S.sel = new Set([o.id]);
      G = { k: 'move', wx, wy, start: selObjs().map((q) => [q, q.x, q.y]), moved: false, toggleOff, id: o.id };
    } else { if (!add) S.sel.clear(); G = { k: 'band', px, py, band: { x: px, y: py, w: 0, h: 0 }, add }; }
    syncPanel(); draw();
  }
  function hitHandle(px, py) { const s = selObjs(); if (s.length !== 1) return null; const hr = handleR() + 5; return handles(s[0]).find((q) => Math.hypot(q.x - px, q.y - py) <= hr) || null; }
  function onMove(e) {
    const p0 = ptrs.get(e.pointerId); if (p0) { p0.x = e.clientX; p0.y = e.clientY; }
    if (ptrs.size >= 2 && PI) { doPinch(); return; }
    const [px, py] = rel(e), [wx, wy] = toWorld(px, py), co = CO(), [cx, cy] = cellAt(wx, wy);
    R.pos = [Math.round(wx), Math.round(wy), cx, cy]; R.hovW = [wx, wy];
    const hovChanged = !R.hov || R.hov[0] !== cx || R.hov[1] !== cy;
    R.hov = [cx, cy];
    if (!G) { syncStatus(); if ((tileTool() || colTool() || S.tool === 'place') && (hovChanged || S.tool === 'place' || colTool())) draw(); return; }
    if (G.k === 'pan') { S.ox = G.ox + px - G.px; S.oy = G.oy + py - G.py; draw(); return; }
    if (G.k === 'cpaint') { const px = Math.floor(wx), py = Math.floor(wy); if (px !== G.last[0] || py !== G.last[1]) { maskLine(ST.cv.getContext('2d'), G, G.last, [px, py], co); G.last = [px, py]; draw(); } return; }
    if (G.k === 'crect') { G.b = [Math.floor(wx), Math.floor(wy)]; draw(); return; }
    if (G.k === 'paint') {
      const L = LY(); if (!L) return;
      if (cx !== G.last[0] || cy !== G.last[1]) {
        lineCells(G.last, [cx, cy], (x, y) => { if (G.erase) delete L.cells[cellKey(x, y)]; else stampAt(L, co, x, y, S.stamp); });
        G.last = [cx, cy]; G.changed = true; draw();
      }
      syncStatus(); return;
    }
    if (G.k === 'rect' || G.k === 'csel') { G.b = [clamp(cx, 0, cols(co) - 1), clamp(cy, 0, rows(co) - 1)]; draw(); return; }
    if (G.k === 'move') {
      const dx = wx - G.wx, dy = wy - G.wy;
      if (!G.moved && Math.hypot(dx, dy) * S.z < 3) return;
      G.moved = true; G.start.forEach(([o, x, y]) => { o.x = x + dx; o.y = y + dy; });
      if (S.snap) { const [o, x, y] = G.start[0], nx = Math.round((x + dx) / co.gw) * co.gw, ny = Math.round((y + dy) / co.gh) * co.gh, ddx = nx - o.x, ddy = ny - o.y; G.start.forEach(([q]) => { q.x += ddx; q.y += ddy; }); }
      draw(); syncPanel(true); return;
    }
    if (G.k === 'band') {
      const b = G.band; b.x = Math.min(G.px, px); b.y = Math.min(G.py, py); b.w = Math.abs(px - G.px); b.h = Math.abs(py - G.py);
      const ids = new Set(G.add ? S.sel : []), L = LY();
      L.objs.forEach((o) => { const c = corners(o), xs = c.map((q) => q[0]), ys = c.map((q) => q[1]); if (Math.max(...xs) >= b.x && Math.min(...xs) <= b.x + b.w && Math.max(...ys) >= b.y && Math.min(...ys) <= b.y + b.h) ids.add(o.id); });
      S.sel = ids; draw(); return;
    }
    if (G.k === 'rot') {
      const o = G.o, a = (Math.atan2(wy - G.cy, wx - G.cx) * 180) / Math.PI + 90; let r = a;
      if (e.shiftKey || S.snap) r = Math.round(a / 15) * 15;
      r = ((Math.round(r * 100) / 100) % 360 + 360) % 360; o.rot = r > 180 ? r - 360 : r; G.moved = true; draw(); syncPanel(true); return;
    }
    if (G.k === 'scale') {
      const o = G.o, h = G.h, t = -rad(G.rot0), dx = wx - G.cx, dy = wy - G.cy, lx = dx * Math.cos(t) - dy * Math.sin(t), ly = dx * Math.sin(t) + dy * Math.cos(t);
      let nw = G.w0, nh = G.h0, ncx = 0, ncy = 0; const fx = h.sx !== 0, fy = h.sy !== 0;
      if (fx) { const f = (-h.sx * G.w0) / 2; nw = Math.max(1, (lx - f) * h.sx); ncx = f + (h.sx * nw) / 2; }
      if (fy) { const f = (-h.sy * G.h0) / 2; nh = Math.max(1, (ly - f) * h.sy); ncy = f + (h.sy * nh) / 2; }
      if (fx && fy && !e.altKey) { const k = Math.max(nw / G.w0, nh / G.h0); nw = G.w0 * k; nh = G.h0 * k; ncx = (-h.sx * G.w0) / 2 + (h.sx * nw) / 2; ncy = (-h.sy * G.h0) / 2 + (h.sy * nh) / 2; }
      const c = Math.cos(rad(G.rot0)), s = Math.sin(rad(G.rot0)), cx2 = G.cx + ncx * c - ncy * s, cy2 = G.cy + ncx * s + ncy * c;
      o.w = nw; o.h = nh; o.x = cx2 - nw / 2; o.y = cy2 - nh / 2; G.moved = true; draw(); syncPanel(true);
    }
  }
  function onUp(e) {
    ptrs.delete(e.pointerId);
    if (PI && ptrs.size < 2) PI = null;
    if (!G) return;
    const g = G;
    if (ptrs.size === 0) G = null; else return;
    const co = CO();
    if (g.k === 'cpaint') { strokeEnd(); }
    else if (g.k === 'crect') { finishColRect(g); }
    else if (g.k === 'paint') { if (g.changed || g.erase) commit(); }
    else if (g.k === 'rect') { const L = LY(); if (L && usable('tile')) { rectFill(L, co, g.a, g.b); commit(); } }
    else if (g.k === 'csel') { const x0 = Math.min(g.a[0], g.b[0]), x1 = Math.max(g.a[0], g.b[0]), y0 = Math.min(g.a[1], g.b[1]), y1 = Math.max(g.a[1], g.b[1]); S.csel = inMap(co, x0, y0) ? { x0, y0, x1, y1 } : null; syncPanel(); }
    else if (g.k === 'move') { if (!g.moved && g.toggleOff) S.sel.delete(g.id); if (g.moved) commit(); }
    else if (g.k === 'rot' || g.k === 'scale') { if (g.moved) commit(); }
    syncPanel(); draw();
  }
  function beginPinch() { G = null; const a = [...ptrs.values()], r = R.cv.getBoundingClientRect(), cx = (a[0].x + a[1].x) / 2 - r.left, cy = (a[0].y + a[1].y) / 2 - r.top, w = toWorld(cx, cy); PI = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, z: S.z, wx: w[0], wy: w[1] }; }
  function doPinch() { const a = [...ptrs.values()], r = R.cv.getBoundingClientRect(), cx = (a[0].x + a[1].x) / 2 - r.left, cy = (a[0].y + a[1].y) / 2 - r.top, d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1; S.z = clamp(PI.z * (d / PI.d), 0.02, 64); S.ox = cx - PI.wx * S.z; S.oy = cy - PI.wy * S.z; syncStatus(); draw(); }
  function onWheel(e) { e.preventDefault(); const [px, py] = rel(e); if (e.shiftKey && !e.ctrlKey) { S.ox -= e.deltaY; draw(); } else if (e.altKey) { S.oy -= e.deltaY; draw(); } else zoomAt(px, py, S.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }
  function setTool(t) { S.tool = t; if (t !== 'tsel' && t !== 'replace') { /* 選択範囲は残す */ } syncPanel(); draw(); }
  function onKey(e) {
    const k = e.key, mod = e.ctrlKey || e.metaKey, kl = k.length === 1 ? k.toLowerCase() : k;
    if (k === ' ') { S.space = true; e.preventDefault(); return; }
    if (mod && !e.shiftKey && kl === 'z') { e.preventDefault(); undo(); }
    else if (mod && (kl === 'y' || (e.shiftKey && kl === 'z'))) { e.preventDefault(); redo(); }
    else if (mod && kl === 's') { e.preventDefault(); saveProject(); }
    else if (mod && kl === 'c') { e.preventDefault(); if (!copyObjs()) copySel(false); }
    else if (mod && kl === 'x') { e.preventDefault(); const L = LY(); if (L && L.type === 'tile') copySel(true); else if (copyObjs()) delObjs(); }
    else if (mod && kl === 'v') { e.preventDefault(); if (!pasteObjs()) pasteClip(); }
    else if (mod && kl === 'd') { e.preventDefault(); dupObjs(); }
    else if (mod && kl === 'a') { e.preventDefault(); const L = LY(); if (isObjL(L)) { S.sel = new Set(L.objs.map((o) => o.id)); } else if (L && L.type === 'tile') { S.tool = 'tsel'; S.csel = { x0: 0, y0: 0, x1: cols(CO()) - 1, y1: rows(CO()) - 1 }; } syncPanel(); draw(); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); const L = LY(); if (L && L.type === 'tile') clearSel(); else if (isObjL(L)) delObjs(); }
    else if (k === 'Escape') { S.sel.clear(); S.csel = null; if (S.tool === 'place') S.tool = 'osel'; syncPanel(); draw(); }
    else if (k.startsWith('Arrow')) { const L = LY(); if (isObjL(L)) { e.preventDefault(); const d = e.shiftKey ? 10 : 1; nudge(k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0); } }
    else if (!mod && (k === '+' || k === '=')) zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z * 1.25);
    else if (!mod && (k === '-' || k === '_')) zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z / 1.25);
    else if (!mod && k === '0') fit();
    else if (!mod && e.shiftKey && kl === 'g') { S.grid = !S.grid; syncPanel(); draw(); }
    else if (!mod && !e.shiftKey) {
      const L = LY(), tile = L && L.type === 'tile';
      const T = { b: 'brush', e: 'erase', g: 'fill', u: 'rect', p: 'replace', m: 'tsel' }, TC = { b: 'cbrush', e: 'cerase', g: 'cfill', u: 'crect' };
      if (tile && T[kl]) setTool(T[kl]);
      else if (L && L.type === 'collision' && TC[kl]) setTool(TC[kl]);
      else if (kl === 'v' && isObjL(L)) setTool('osel');
      else if (kl === 'h') setTool('hand');
      else if (tile && kl === 'r') stampXform('rot'); else if (tile && kl === 'x') stampXform('fh'); else if (tile && kl === 'y') stampXform('fv');
    }
  }

  /* ============================ 9. 画面(DOM) ============================ */
  const CSS = `#mce{z-index:78}
#mce .esx-side.l{width:236px}#mce .esx-side.r{width:284px}
#mce .mce-btns{display:flex;flex-wrap:wrap;gap:4px}
#mce .mce-lay{flex:1 1 150px;min-height:120px;overflow:auto;padding:4px 6px;display:flex;flex-direction:column;gap:2px}
#mce .mce-lay .esx-li{min-height:40px;padding:2px 4px;gap:4px}
#mce .mce-lay .esx-li .tg{flex:none;min-width:30px;min-height:30px;border:0;background:transparent;border-radius:6px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;padding:0}
#mce .mce-lay .esx-li .tg:hover{background:var(--pn2)}#mce .mce-lay .esx-li .tg.off{opacity:.4}
#mce .mce-lay .ty{flex:none;font-size:10px;padding:1px 5px;border-radius:8px;background:var(--pn2);border:1px solid var(--bd);color:var(--dim)}
#mce .mce-fields{display:grid;grid-template-columns:1fr 1fr;gap:4px 8px}
#mce .mce-fields label{display:flex;align-items:center;gap:4px;white-space:nowrap}
#mce .mce-fields label>span{flex:none;color:var(--dim);font-size:12px;min-width:2.2em}
#mce .mce-fields input[type=number]{width:100%;min-width:0}
#mce .mce-palw{position:relative;border:1px solid var(--bd);border-radius:6px;max-height:260px;overflow:auto;background:var(--ws)}
#mce .mce-palw canvas{display:block;touch-action:none;image-rendering:pixelated}
#mce .mce-imgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:4px;max-height:210px;overflow:auto}
#mce .mce-imgs button{display:flex;flex-direction:column;align-items:center;gap:2px;padding:3px;border:1px solid var(--bd);background:var(--pn);border-radius:6px;cursor:pointer;min-height:64px;font-size:10px;overflow:hidden}
#mce .mce-imgs button.on{outline:2px solid var(--ac);background:color-mix(in srgb,var(--ac) 16%,var(--pn))}
#mce .mce-imgs canvas{width:48px;height:40px;border-radius:3px}
#mce .mce-imgs span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#mce .mce-mini{border:1px solid var(--bd);border-radius:6px;display:block;margin:0 auto;cursor:pointer;touch-action:none}
#mce .esx-empty{padding:14px 8px;text-align:center;color:var(--dim);line-height:1.6}`;
  const group = (...c) => { const s = el('span', 'esx-grp'); s.append(...c); return s; };
  const sep = () => el('span', 'esx-sep');
  function fld(label, type, extra) { const l = el('label'), s = el('span'); s.textContent = label; const i = el('input', 'esx-in'); i.type = type || 'number'; if (extra) Object.assign(i, extra); l.append(s, i); return [l, i]; }
  function build() {
    if (S.built) return; S.built = true;
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    const root = el('div', 'esx-root'); root.id = 'mce'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'マップコスチュームエディター'); R.root = root;
    X.isolate(root, onKey);
    root.addEventListener('keyup', (e) => { if (e.key === ' ') S.space = false; });
    const head = el('div', 'esx-head'), h1 = el('h1'); h1.textContent = 'マップコスチュームエディター'; head.append(h1);
    if (global.PaintNav) head.append(global.PaintNav.make('map', ''));
    R.undo = X.btn('undo', '元に戻す(Ctrl+Z)', { on: undo }); R.redo = X.btn('redo', 'やり直し(Ctrl+Y)', { on: redo });
    R.pf = el('input'); R.pf.type = 'file'; R.pf.accept = '.json,application/json'; R.pf.hidden = true; R.pf.onchange = () => { const f = R.pf.files[0]; R.pf.value = ''; if (f) loadProject(f); };
    head.append(el('span', 'esx-sp'), R.undo, R.redo, X.btn('plus', '新しいプロジェクト', { on: newProj }), X.btn('save', 'プロジェクトを保存(JSON)(Ctrl+S)', { on: saveProject }), X.btn('load', 'プロジェクトを読み込む', { on: () => R.pf.click() }), R.pf, X.btn('png', 'マップをPNGで書き出し(通常マップ)', { label: 'PNG', on: exportPng }), X.btn('help', '使い方・実装状況', { on: help }));
    head.firstChild.nextSibling; head.querySelector('.esx-sp').style.flex = '1';
    // ツールバー
    const bar = el('div', 'esx-bar');
    R.segL = X.btn('layers', 'レイヤーパネルの表示切替', { label: 'レイヤー', cls: 'esx-seg', on: () => togglePanel('l') });
    R.tools = {};
    const T = (key, icon, title, label) => { const b = X.btn(icon, title, { label, on: () => setTool(key) }); R.tools[key] = b; return b; };
    R.gTile = group(T('brush', 'brush', 'ブラシ(B): タイルを置く。ドラッグで連続して置けます'), T('erase', 'eraser', '消しゴム(E): タイルを消す'), T('fill', 'fill', '塗りつぶし(G): つながった同じマスをまとめて塗る'), T('rect', 'rect', '範囲配置(U): ドラッグした四角の中にタイルを敷き詰める'), T('replace', 'replace', 'タイル置き換え(P): タップしたタイルと同じタイルを、選んだタイルにまとめて置き換える(範囲選択があればその中だけ)'), T('tsel', 'select', '範囲選択(M): マスを四角で選ぶ(コピー・切り取り・削除用)'),
      sep(), X.btn('rotR', '選んだタイルを右に90°回転(R)', { on: () => stampXform('rot') }), X.btn('flipH', '選んだタイルを左右反転(X)', { on: () => stampXform('fh') }), X.btn('flipV', '選んだタイルを上下反転(Y)', { on: () => stampXform('fv') }),
      sep(), X.btn('copy', '範囲をコピー(Ctrl+C)', { on: () => copySel(false) }), X.btn('cut', '範囲を切り取り(Ctrl+X)', { on: () => copySel(true) }), X.btn('paste', '貼り付け(Ctrl+V): ブラシとして置けます', { on: pasteClip }), X.btn('del', '範囲のタイルを消す(Delete)', { cls: 'dng', on: clearSel }));
    R.gObj = group(T('osel', 'select', '選択・移動(V): 画像をタップして選ぶ。ドラッグで移動、ハンドルで拡大縮小・回転'), T('place', 'plus', '配置: 右の「画像」で選んだ画像を、タップした場所に置く'),
      R.tMulti = X.btn('multi', '複数選択モード(タッチ用): タップで追加/解除', { on: () => { S.multi = !S.multi; syncPanel(); } }),
      sep(), X.btn('flipH', '左右反転', { on: () => flipObjs(true) }), X.btn('flipV', '上下反転', { on: () => flipObjs(false) }), X.btn('rotR', '右に90°回転', { on: () => rotObjs(90) }),
      X.btn('front', '前面へ', { on: () => orderObjs(true) }), X.btn('back', '背面へ', { on: () => orderObjs(false) }), X.btn('dup', '複製(Ctrl+D)', { on: dupObjs }), X.btn('del', '削除(Delete)', { cls: 'dng', on: delObjs }),
      R.alignBtn = X.btn('alignL', '整列・等間隔(1つ選んだときはマップの端、複数のときは選んだ画像どうし)', { label: '整列', on: () => X.menu(R.alignBtn, [['左揃え', () => alignObjs('l'), 'alignL'], ['左右中央', () => alignObjs('c'), 'alignC'], ['右揃え', () => alignObjs('r'), 'alignR'], ['上揃え', () => alignObjs('t'), 'alignT'], ['上下中央', () => alignObjs('m'), 'alignM'], ['下揃え', () => alignObjs('b'), 'alignB'], 'hr', ['横に等間隔(3つ以上)', () => alignObjs('dh'), 'alignC'], ['縦に等間隔(3つ以上)', () => alignObjs('dv'), 'alignM']]) }));
    R.gView = group(T('hand', 'hand', '手のひら(H): 画面の移動。Spaceを押しながらドラッグでも移動できます'), X.btn('zoomout', '縮小', { on: () => zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z / 1.25) }), X.btn('zoomin', '拡大', { on: () => zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z * 1.25) }), X.btn('fit', '全体を表示(0キー)', { on: fit }), X.btn('', '等倍(100%)', { label: '100%', on: () => zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, 1) }));
    R.tGrid = X.btn('grid', 'グリッドの表示切替(Shift+G)', { on: () => { S.grid = !S.grid; syncPanel(); draw(); } }); R.tSnap = X.btn('', '画像の移動・配置をグリッドに合わせる', { label: 'スナップ', on: () => { S.snap = !S.snap; syncPanel(); } });
    R.segR = X.btn('tile', 'タイル・画像パネルの表示切替', { label: 'パレット', cls: 'esx-seg', on: () => togglePanel('r') });
    R.gCol = group(T('cbrush', 'brush', '判定ブラシ(B): 選んだ種類の色で、通れない場所などを塗る。ドラッグで連続して塗れます'), T('cerase', 'eraser', '判定の消しゴム(E): 判定を消して、通れる場所に戻す'), T('cfill', 'fill', '判定の塗りつぶし(G): つながった同じ色の範囲をまとめて塗る'), T('crect', 'rect', '判定の範囲塗り(U): ドラッグした四角の中を塗る'));
    R.tShowCol = X.btn('eye', '当たり判定を表示する/しない', { label: '判定', on: () => { S.showCol = !S.showCol; syncCol(); draw(); } }); R.tColOnly = X.btn('', '当たり判定だけを表示する(通常マップを隠す)', { label: '判定のみ', on: () => { S.colOnly = !S.colOnly; if (S.colOnly) S.showCol = true; syncCol(); draw(); } });
    bar.append(R.segL, R.gTile, R.gObj, R.gCol, sep(), R.gView, sep(), group(R.tGrid, R.tSnap, R.tShowCol, R.tColOnly, X.btn('map', 'マップ全体のプレビュー(当たり判定を重ねて確認できます)', { label: '全体', on: previewAll })), el('span', 'esx-sp'), R.segR);
    bar.children[bar.children.length - 2].style.flex = '1';
    // 本体
    const body = el('div', 'esx-body'); R.left = el('div', 'esx-side l'); R.right = el('div', 'esx-side r'); buildLeft(); buildRight();
    const main = el('div', 'esx-main'), cvw = el('div', 'esx-cvw'), cv = el('canvas'); R.cv = cv; cvw.append(cv); R.stat = el('div', 'esx-stat'); main.append(cvw, R.stat);
    body.append(R.left, main, R.right); root.append(head, bar, body); document.body.append(root);
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp); cv.addEventListener('pointerleave', () => { R.hov = null; R.hovW = null; if (!G) draw(); });
    cv.addEventListener('wheel', onWheel, { passive: false });
    new ResizeObserver(() => draw()).observe(cvw);
    root.addEventListener('drop', async (e) => { const fs = [...(e.dataTransfer && e.dataTransfer.files || [])]; if (!fs.length) return; const pj = fs.find((f) => /\.json$/i.test(f.name)); if (pj && fs.length === 1) return loadProject(pj); const l = LY(); if (l && l.type === 'tile') addTilesets(await readImages(fs)); else addImages(await readImages(fs)); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { draw(); drawPal(); });
    syncUndo();
  }
  function togglePanel(w) { if (!matchMedia('(max-width:860px)').matches) return; const p = w === 'l' ? R.left : R.right, o = w === 'l' ? R.right : R.left; p.hidden = !p.hidden; if (!p.hidden) { o.hidden = true; refreshAll(); } }
  function buildLeft() {
    const L = R.left, ph = el('div', 'esx-ph', '<span>レイヤー</span>'); ph.append(el('span', 'esx-sp'));
    R.addL = X.btn('plus', 'レイヤーを追加(種類を選びます)', { cls: 'sm', on: () => X.menu(R.addL, [{ h: 'レイヤーの種類' }, ['タイル(タイルを敷く)', () => addLayer('tile'), 'tile'], ['オブジェクト(画像を自由に置く)', () => addLayer('object'), 'obj'], ['背景(色と画像)', () => addLayer('bg'), 'image'], ['当たり判定(通れない場所を色で塗る)', () => addLayer('collision'), 'lock'], ['その他', () => addLayer('other'), 'layers']]) });
    ph.append(R.addL, X.btn('dup', 'レイヤーを複製', { cls: 'sm', on: dupLayer }), X.btn('del', 'レイヤーを削除', { cls: 'sm dng', on: delLayer }), X.btn('ren', '名前を変更(行のダブルクリックでも可)', { cls: 'sm', on: () => renameLayer() }), X.btn('up', '前面へ(上へ)', { cls: 'sm', on: () => moveLayer(1) }), X.btn('down', '背面へ(下へ)', { cls: 'sm', on: () => moveLayer(-1) }), R.layMore = X.btn('', 'レイヤーのその他の操作(結合・他のマップへコピー・表示とロックの一括切り替えなど)', { cls: 'sm', label: '…', on: layerMenu }));
    R.llist = el('div', 'mce-lay');
    const ob = el('div', 'esx-pb'); ob.style.flex = 'none'; ob.style.paddingTop = '2px';
    const orow = el('label', 'esx-lb'); orow.innerHTML = '<span>不透明度</span>'; R.lop = el('input'); R.lop.type = 'range'; R.lop.min = 0; R.lop.max = 100; R.lop.style.flex = '1'; R.lopn = el('input', 'esx-in'); R.lopn.type = 'number'; R.lopn.min = 0; R.lopn.max = 100; R.lopn.style.width = '58px'; orow.style.width = '100%'; orow.append(R.lop, R.lopn, el('span', '', '%'));
    R.lop.oninput = () => { const l = LY(); if (l) { l.op = +R.lop.value; R.lopn.value = l.op; draw(); } }; R.lop.onchange = () => { commit(); };
    R.lopn.onchange = () => { const l = LY(); if (l) { l.op = clamp(Math.round(num(R.lopn.value, 100)), 0, 100); commit(); } };
    R.bgRow = el('div', 'esx-row'); R.bgRow.innerHTML = '<span class="esx-note">背景レイヤーの色</span>'; R.lcol = X.swatch('#ffffff', '背景レイヤーの色', (v) => { const l = LY(); if (l) { l.color = v; commit(); } }); R.lcolx = X.btn('', '色をなしにする', { cls: 'sm', label: 'なし', on: () => { const l = LY(); if (l) { l.color = ''; commit(); } } }); R.bgRow.append(R.lcol, R.lcolx);
    ob.append(orow, R.bgRow);
    // マップ設定
    const p2 = el('div', 'esx-ph', '<span>マップ</span>'), b2 = el('div', 'esx-pb'); b2.style.flex = 'none';
    const pr = el('div', 'esx-row'); R.preset = el('select', 'esx-in'); [['', 'サイズ…'], ['480x360', 'Scratch 480×360'], ['960x720', 'Scratch高解像度 960×720'], ['640x480', '640×480'], ['1280x720', '1280×720'], ['1920x1080', '1920×1080']].forEach(([v, t]) => { const o = el('option'); o.value = v; o.textContent = t; R.preset.append(o); });
    R.preset.onchange = () => { const v = R.preset.value; R.preset.value = ''; if (v) { const [w, h] = v.split('x').map(Number); setMapSize(w, h); } };
    pr.append(R.preset);
    const f = el('div', 'mce-fields'); let a;
    [a, R.mw] = fld('幅', 'number', { min: 1, max: MAXPX }); const aw = a; [a, R.mh] = fld('高さ', 'number', { min: 1, max: MAXPX }); const ah = a; [a, R.gw] = fld('マス幅', 'number', { min: 1, max: 4096 }); const ag = a; [a, R.gh] = fld('マス高', 'number', { min: 1, max: 4096 }); const ai = a;
    f.append(aw, ah, ag, ai);
    R.mw.onchange = () => setMapSize(num(R.mw.value, CO().w), CO().h); R.mh.onchange = () => setMapSize(CO().w, num(R.mh.value, CO().h)); R.gw.onchange = () => setGrid(num(R.gw.value, CO().gw), CO().gh); R.gh.onchange = () => setGrid(CO().gw, num(R.gh.value, CO().gh));
    const br = el('div', 'esx-row'); br.innerHTML = '<span class="esx-note">下地の色</span>'; R.mbg = X.swatch('#ffffff', 'マップの下地の色', (v) => { CO().bg = v; commit(); }); R.mbgx = X.btn('', '下地を透明にする', { cls: 'sm', label: '透明', on: () => { CO().bg = ''; commit(); } }); br.append(R.mbg, R.mbgx);
    const sm = el('label', 'esx-lb'); R.msm = el('input'); R.msm.type = 'checkbox'; R.msm.onchange = () => { CO().smooth = R.msm.checked; commit(); }; const sms = el('span'); sms.textContent = 'なめらかに表示(OFFはドット絵向き)'; sms.style.color = 'var(--tx)'; sm.append(R.msm, sms);
    const nt = el('div', 'esx-note'); nt.textContent = 'マスの大きさを変えても、置いたタイルはマスの番号のまま残ります。';
    b2.append(pr, f, br, sm, nt);
    buildCostumePanel(L); L.append(ph, R.llist, ob, p2, b2); L.style.overflow = 'auto';
  }
  function buildRight() {
    const Rg = R.right;
    // タイルセット
    R.pTile = el('div'); R.pTile.style.cssText = 'display:flex;flex-direction:column;min-height:0';
    const ph = el('div', 'esx-ph', '<span>タイルセット</span>'); ph.append(el('span', 'esx-sp'));
    R.tsAdd = X.btn('imp', 'タイルセット画像を読み込む(複数選べます)', { cls: 'sm', on: () => R.tsf.click() }); R.tsf = el('input'); R.tsf.type = 'file'; R.tsf.accept = 'image/*,.svg'; R.tsf.multiple = true; R.tsf.hidden = true; R.tsf.onchange = async () => { const f = [...R.tsf.files]; R.tsf.value = ''; addTilesets(await readImages(f)); };
    R.tsCos = X.btn('recv', 'コスチュームエディターのコスチュームをタイルセットとして取り込む', { cls: 'sm', on: async () => { const l = await X.pickCostumes('タイルセットにするコスチュームを選ぶ'); if (l) addTilesets(l.map((it) => ({ name: it.name, cv: it.canvas }))); } });
    ph.append(R.tsAdd, R.tsCos, R.tsf);
    const pb = el('div', 'esx-pb'); pb.style.flex = 'none';
    const sr = el('div', 'esx-row'); R.tsSel = el('select', 'esx-in'); R.tsSel.style.flex = '1'; R.tsSel.onchange = () => { S.ts = R.tsSel.value; S.pal = null; S.stamp = null; pickDefaultStamp(); syncPanel(); drawPal(); draw(); };
    R.tsSet = X.btn('ren', 'タイルセットの設定(タイルの大きさ・オートタイル・名前)', { cls: 'sm', on: tsSettings }); R.tsDel = X.btn('del', 'タイルセットを削除', { cls: 'sm dng', on: delTileset });
    sr.append(R.tsSel, R.tsSet, R.tsDel);
    R.palW = el('div', 'mce-palw'); R.pal = el('canvas'); R.palW.append(R.pal); R.palInfo = el('div', 'esx-note');
    R.pal.addEventListener('pointerdown', palDown); R.pal.addEventListener('pointermove', palMove); R.pal.addEventListener('pointerup', palUp); R.pal.addEventListener('pointercancel', palUp);
    pb.append(sr, R.palW, R.palInfo); R.pTile.append(ph, pb);
    // 画像
    R.pObj = el('div'); R.pObj.style.cssText = 'display:flex;flex-direction:column;min-height:0';
    const ph2 = el('div', 'esx-ph', '<span>画像</span>'); ph2.append(el('span', 'esx-sp'));
    R.imAdd = X.btn('imp', '画像を読み込む(複数選べます)', { cls: 'sm', on: () => R.imf.click() }); R.imf = el('input'); R.imf.type = 'file'; R.imf.accept = 'image/*,.svg'; R.imf.multiple = true; R.imf.hidden = true; R.imf.onchange = async () => { const f = [...R.imf.files]; R.imf.value = ''; addImages(await readImages(f)); };
    R.imCos = X.btn('recv', 'コスチュームエディターのコスチュームを画像として取り込む', { cls: 'sm', on: async () => { const l = await X.pickCostumes('画像にするコスチュームを選ぶ'); if (l) addImages(l.map((it) => ({ name: it.name, cv: it.canvas }))); } });
    R.imDel = X.btn('del', '選んだ画像を削除(置いた画像も消えます)', { cls: 'sm dng', on: delImage });
    ph2.append(R.imAdd, R.imCos, R.imDel, R.imf);
    const pb2 = el('div', 'esx-pb'); pb2.style.flex = 'none'; R.imgs = el('div', 'mce-imgs'); R.imInfo = el('div', 'esx-note'); pb2.append(R.imgs, R.imInfo); R.pObj.append(ph2, pb2);
    // 選択中のオブジェクト
    R.pSel = el('div'); const ph3 = el('div', 'esx-ph', '<span>選択中の画像</span>'), pb3 = el('div', 'esx-pb'); pb3.style.flex = 'none'; R.selInfo = el('div', 'esx-note');
    const f = el('div', 'mce-fields'); R.sf = {};
    [['x', 'X'], ['y', 'Y'], ['w', '幅'], ['h', '高さ'], ['rot', '角度']].forEach(([k, lbl]) => { const [l, i] = fld(lbl, 'number', { step: 'any' }); R.sf[k] = i; f.append(l); i.onchange = () => applyField(k); });
    R.kr = el('label', 'esx-lb'); R.krc = el('input'); R.krc.type = 'checkbox'; R.krc.checked = true; const krs = el('span'); krs.textContent = '縦横比を保つ'; krs.style.color = 'var(--tx)'; R.kr.append(R.krc, krs);
    pb3.append(R.selInfo, f, R.kr); R.pSel.append(ph3, pb3);
    // 全体図
    const ph4 = el('div', 'esx-ph', '<span>全体図</span>'), pb4 = el('div', 'esx-pb'); pb4.style.flex = 'none'; R.mini = el('canvas', 'mce-mini'); pb4.append(R.mini);
    const mv = (e) => { const r = R.mini.getBoundingClientRect(), k = R.miniK || 1, wx = (e.clientX - r.left) / k, wy = (e.clientY - r.top) / k; S.ox = R.cv.clientWidth / 2 - wx * S.z; S.oy = R.cv.clientHeight / 2 - wy * S.z; draw(); };
    R.mini.addEventListener('pointerdown', (e) => { R.mini.setPointerCapture(e.pointerId); R.mini._d = true; mv(e); }); R.mini.addEventListener('pointermove', (e) => { if (R.mini._d) mv(e); }); R.mini.addEventListener('pointerup', () => { R.mini._d = false; });
    Rg.append(R.pTile, R.pObj, R.pSel, buildColPanel(), ph4, pb4); Rg.style.overflow = 'auto';
  }
  async function tsSettings() {
    const ts = TS(S.ts); if (!ts) return;
    const s = STORE.get(ts.v);
    const r = await X.form('タイルセットの設定: ' + ts.name, [
      { k: 'name', label: '名前', type: 'text', value: ts.name },
      { k: 'tw', label: 'タイルの幅(px)', type: 'number', value: ts.tw, min: 1, max: 1024 }, { k: 'th', label: 'タイルの高さ(px)', type: 'number', value: ts.th, min: 1, max: 1024 },
      { k: 'margin', label: '外側の余白(px)', type: 'number', value: ts.margin, min: 0, max: 512 }, { k: 'spacing', label: 'タイルの間隔(px)', type: 'number', value: ts.spacing, min: 0, max: 512 },
      { k: 'auto', label: 'オートタイル', type: 'select', value: ts.auto, options: [['', 'なし'], ['4', '4方向(16種類)'], ['47', '8方向(47種類)']] },
      { type: 'note', text: '画像: ' + s.w + '×' + s.h + ' px' },
    ], { ok: '決定', onOpen: (d, els) => {
      if (!ts.auto && !els.auto.value) { /* 何もしない */ }
      const b = el('button', 'esx-b'); b.type = 'button'; b.textContent = 'オートタイルのテンプレート画像を書き出す'; b.style.marginTop = '4px';
      b.onclick = async () => { const a = els.auto.value; if (!a) return toast('先に「オートタイル」を選んでください', true); const t = autoTemplate({ ...ts, auto: a, tw: num(els.tw.value, ts.tw), th: num(els.th.value, ts.th) }); X.download(await X.canvasBlob(t), X.safeName(ts.name) + '_autotile' + a + '_template.png'); };
      d.querySelector('.fr').append(b);
    } });
    if (!r) return;
    const name = r.name.trim();
    if (name) ts.name = X.uniqueName(name, P.tilesets.filter((x) => x !== ts).map((x) => x.name));
    const modeChanged = ts.auto !== r.auto;
    Object.assign(ts, { tw: r.tw, th: r.th, margin: r.margin, spacing: r.spacing, auto: r.auto });
    if (modeChanged) for (const c of P.costumes) for (const L of c.layers) for (const k of Object.keys(L.cells)) { const cell = L.cells[k]; if (cell[0] === ts.id && (cell[1] < 0) !== !!r.auto) delete L.cells[k]; }
    S.pal = null; pickDefaultStamp(); commit(); toast('設定を変えました' + (modeChanged ? '(オートタイルの切り替えにより、このタイルセットで置いたタイルは消えました)' : ''));
  }
  async function delTileset() {
    const ts = TS(S.ts); if (!ts) return;
    let n = 0; P.costumes.forEach((c) => c.layers.forEach((L) => Object.values(L.cells).forEach((cell) => { if (cell[0] === ts.id) n++; })));
    if (!(await X.confirm('タイルセット「' + ts.name + '」を削除します。' + (n ? '\nマップに置いた ' + n + '個のタイルも消えます。' : '') + '\n(元に戻せます)', '削除する', 'タイルセットの削除', true))) return;
    P.tilesets = P.tilesets.filter((t) => t !== ts);
    P.costumes.forEach((c) => c.layers.forEach((L) => { for (const k of Object.keys(L.cells)) if (L.cells[k][0] === ts.id) delete L.cells[k]; }));
    S.ts = P.tilesets[0] ? P.tilesets[0].id : null; S.pal = null; S.stamp = null; pickDefaultStamp(); commit();
  }
  async function delImage() {
    const im = IM(S.img); if (!im) return toast('先に画像を選んでください', true);
    let n = 0; P.costumes.forEach((c) => c.layers.forEach((L) => L.objs.forEach((o) => { if (o.img === im.id) n++; })));
    if (!(await X.confirm('画像「' + im.name + '」を削除します。' + (n ? '\nマップに置いた ' + n + '個も消えます。' : '') + '\n(元に戻せます)', '削除する', '画像の削除', true))) return;
    P.images = P.images.filter((t) => t !== im);
    P.costumes.forEach((c) => c.layers.forEach((L) => { L.objs = L.objs.filter((o) => o.img !== im.id); }));
    S.sel.clear(); S.img = P.images[0] ? P.images[0].id : null; commit();
  }
  /* パレット(タイルセットの画像)の描画と選択 */
  let PD = null;
  function palScale(g) { const w = Math.max(60, R.palW.clientWidth - 2); return g.s.w >= w ? w / g.s.w : Math.max(1, Math.floor(w / g.s.w)); }
  function drawPal() {
    if (!R.pal) return;
    const ts = TS(S.ts), g = ts && memoGeom()(ts);
    if (!g) { R.pal.width = 1; R.pal.height = 1; R.pal.style.width = '1px'; R.pal.style.height = '1px'; return; }
    const k = palScale(g), dpr = global.devicePixelRatio || 1, W = Math.round(g.s.w * k), H2 = Math.round(g.s.h * k);
    R.pal.style.width = W + 'px'; R.pal.style.height = H2 + 'px'; R.pal.width = Math.round(W * dpr); R.pal.height = Math.round(H2 * dpr);
    const c = R.pal.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    checker(c, 0, 0, W, H2, 1); c.imageSmoothingEnabled = k < 1; c.drawImage(g.s.cv, 0, 0, W, H2);
    c.lineWidth = 1; c.strokeStyle = '#00000044'; c.beginPath();
    for (let x = 0; x <= g.cols; x++) { const px = Math.round((ts.margin + x * (ts.tw + ts.spacing) - (x === g.cols ? ts.spacing : 0)) * k) + 0.5; c.moveTo(px, 0); c.lineTo(px, H2); }
    for (let y = 0; y <= g.rows; y++) { const py = Math.round((ts.margin + y * (ts.th + ts.spacing) - (y === g.rows ? ts.spacing : 0)) * k) + 0.5; c.moveTo(0, py); c.lineTo(W, py); }
    c.stroke();
    const p = S.pal;
    if (p && S.stamp && S.stamp.cells.some((q) => q && q[0] === ts.id)) {
      const x0 = (ts.margin + p.x0 * (ts.tw + ts.spacing)) * k, y0 = (ts.margin + p.y0 * (ts.th + ts.spacing)) * k, x1 = (ts.margin + p.x1 * (ts.tw + ts.spacing) + ts.tw) * k, y1 = (ts.margin + p.y1 * (ts.th + ts.spacing) + ts.th) * k;
      c.fillStyle = '#855cd644'; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeStyle = '#855cd6'; c.lineWidth = 2; c.strokeRect(x0 + 1, y0 + 1, x1 - x0 - 2, y1 - y0 - 2);
    }
  }
  function palCell(e) {
    const ts = TS(S.ts), g = ts && memoGeom()(ts); if (!g) return null;
    const r = R.pal.getBoundingClientRect(), k = palScale(g), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    return [clamp(Math.floor((x - ts.margin) / (ts.tw + ts.spacing)), 0, g.cols - 1), clamp(Math.floor((y - ts.margin) / (ts.th + ts.spacing)), 0, g.rows - 1)];
  }
  function palDown(e) { const c = palCell(e); if (!c) return; R.pal.setPointerCapture(e.pointerId); PD = { a: c }; setPal(c[0], c[1], c[0], c[1]); }
  function palMove(e) { if (!PD) return; const c = palCell(e); if (c) setPal(PD.a[0], PD.a[1], c[0], c[1]); }
  function palUp() { PD = null; }
  function refreshLayers() {
    const co = CO(), box = R.llist; box.innerHTML = '';
    [...co.layers].reverse().forEach((L) => {
      const row = el('div', 'esx-li' + (L.id === S.ly ? ' on' : '')), eye = el('button', 'tg' + (L.vis ? '' : ' off'), X.ic(L.vis ? 'eye' : 'eyeoff', 18)), lk = el('button', 'tg' + (L.lock ? '' : ' off'), X.ic(L.lock ? 'lock' : 'unlock', 18));
      eye.type = lk.type = 'button'; eye.title = L.vis ? '表示中(タップで非表示)' : '非表示(タップで表示)'; lk.title = L.lock ? 'ロック中(タップで解除)' : 'ロックなし(タップでロック)'; eye.setAttribute('aria-label', eye.title); lk.setAttribute('aria-label', lk.title);
      const nm = el('div', 'nm'); nm.textContent = L.name; const ty = el('span', 'ty'); ty.textContent = LTYPE[L.type] || L.type;
      row.append(eye, lk, nm, ty);
      eye.onclick = (e) => { e.stopPropagation(); L.vis = !L.vis; commit(); }; lk.onclick = (e) => { e.stopPropagation(); L.lock = !L.lock; commit(); };
      row.onclick = () => selectLayer(L.id); row.ondblclick = () => renameLayer(L);
      box.append(row);
    });
  }
  function refreshImages() {
    R.imgs.innerHTML = '';
    if (!P.images.length) R.imgs.append(el('div', 'esx-empty', '画像がありません。上の「読み込む」で追加してください(ドラッグ&ドロップも可)。'));
    P.images.forEach((im) => {
      const s = STORE.get(im.v), b = el('button', S.img === im.id ? 'on' : ''), cv = el('canvas', 'esx-chk'); b.type = 'button'; cv.width = 48; cv.height = 40;
      if (s) { const x = cv.getContext('2d'), k = Math.min(48 / s.w, 40 / s.h); x.imageSmoothingEnabled = k < 1; x.drawImage(s.cv, (48 - s.w * k) / 2, (40 - s.h * k) / 2, s.w * k, s.h * k); }
      const t = el('span'); t.textContent = im.name; b.title = im.name + (s ? '(' + s.w + '×' + s.h + ')' : ''); b.append(cv, t);
      b.onclick = () => { S.img = im.id; if (isObjL(LY())) S.tool = 'place'; syncPanel(); refreshImages(); draw(); };
      R.imgs.append(b);
    });
    const im = IM(S.img); R.imInfo.textContent = im ? '「' + im.name + '」を選択中。マップをタップすると配置します(Escで配置を終了)' : '画像を選んでから、マップをタップして配置します';
  }
  function applyField(k) {
    const l = selObjs(); if (!l.length || !usable('obj')) return syncPanel();
    const v = num(R.sf[k].value, null); if (v == null || l.length > 1) return syncPanel();
    const o = l[0], cx = o.x + o.w / 2, cy = o.y + o.h / 2, ar = o.w / o.h;
    if (k === 'x') o.x = v; else if (k === 'y') o.y = v;
    else if (k === 'rot') { let r = ((v % 360) + 360) % 360; if (r > 180) r -= 360; o.rot = r; }
    else { if (k === 'w') { o.w = Math.max(1, v); if (R.krc.checked) o.h = Math.max(1, o.w / ar); } else { o.h = Math.max(1, v); if (R.krc.checked) o.w = Math.max(1, o.h * ar); } o.x = cx - o.w / 2; o.y = cy - o.h / 2; }
    commit();
  }
  function syncPanel() {
    if (!R.mw) return;
    const co = CO(), L = LY(), set = (i, v) => { if (document.activeElement !== i) i.value = v; };
    const tile = !!L && L.type === 'tile';
    set(R.mw, co.w); set(R.mh, co.h); set(R.gw, co.gw); set(R.gh, co.gh);
    R.mbg.style.display = co.bg ? '' : 'none'; R.mbgx.style.display = co.bg ? '' : 'none'; if (co.bg) R.mbg.setValue(co.bg); else { R.mbg.setValue('#ffffff'); R.mbg.style.display = ''; }
    R.msm.checked = !!co.smooth;
    const colL = !!L && L.type === 'collision', objL = isObjL(L);
    R.gTile.hidden = !tile; R.gObj.hidden = !objL; R.gCol.hidden = !colL; R.pTile.style.display = tile ? '' : 'none'; R.pObj.style.display = objL ? '' : 'none'; R.pSel.style.display = objL ? '' : 'none'; R.pCol.style.display = colL ? '' : 'none';
    Object.entries(R.tools).forEach(([k, b]) => b.classList.toggle('on', S.tool === k));
    R.tMulti.classList.toggle('on', S.multi); R.tGrid.classList.toggle('on', S.grid); R.tSnap.classList.toggle('on', S.snap);
    if (L) { R.lop.value = L.op; set(R.lopn, L.op); R.lop.disabled = R.lopn.disabled = false; R.bgRow.style.display = L.type === 'bg' ? '' : 'none'; if (L.color) R.lcol.setValue(L.color); R.lcol.style.opacity = L.color ? 1 : 0.35; }
    // タイルセット選択
    R.tsSel.innerHTML = ''; P.tilesets.forEach((t) => { const o = el('option'); o.value = t.id; o.textContent = t.name + (t.auto ? '(オートタイル)' : ''); R.tsSel.append(o); }); if (S.ts) R.tsSel.value = S.ts;
    const has = P.tilesets.length > 0; R.tsSel.disabled = !has; R.tsSet.disabled = R.tsDel.disabled = !has; R.palW.style.display = has ? '' : 'none';
    const ts = TS(S.ts);
    R.palInfo.textContent = !has ? 'タイルセットがありません。上の「読み込む」で、タイルを並べた画像を追加してください(ドラッグ&ドロップも可)。' : ts && ts.auto ? 'オートタイル: 塗った場所の隣どうしが自動でつながります。' : S.stamp ? 'タイルを選びました。ドラッグで複数のタイルをまとめて選べます。マップをタップして置きます。' : 'タイルをタップして選んでください';
    // 選択中の画像
    const l = selObjs();
    Object.values(R.sf).forEach((i) => { i.disabled = l.length !== 1; });
    if (l.length !== 1) { R.selInfo.textContent = l.length ? l.length + '個を選択中(数値で変えられるのは1つだけ選んだときです)' : '画像をタップして選ぶと、位置・大きさ・角度を数値で変えられます'; Object.values(R.sf).forEach((i) => { if (document.activeElement !== i) i.value = ''; }); }
    else { const o = l[0], im = IM(o.img); R.selInfo.textContent = im ? im.name : ''; set(R.sf.x, round(o.x)); set(R.sf.y, round(o.y)); set(R.sf.w, round(o.w)); set(R.sf.h, round(o.h)); set(R.sf.rot, round(o.rot)); }
    syncStatus();
  }
  function syncStatus() {
    if (!R.stat) return;
    const co = CO(), L = LY();
    R.stat.textContent = co.name + ' ' + co.w + '×' + co.h + ' px(' + cols(co) + '×' + rows(co) + ' マス) ・ レイヤー: ' + (L ? L.name + '(' + LTYPE[L.type] + (L.lock ? '・ロック' : '') + (L.vis ? '' : '・非表示') + ')' : 'なし') + ' ・ 倍率 ' + Math.round(S.z * 100) + '%' + (R.pos ? ' ・ 座標 ' + R.pos[0] + ', ' + R.pos[1] + '(マス ' + R.pos[2] + ', ' + R.pos[3] + ')' : '') + (S.dirty ? ' ・ 未保存の変更あり' : '');
  }
  function refreshAll() { refreshCostumes(); refreshLayers(); refreshImages(); refreshTypes(); syncPanel(); syncCol(); drawPal(); draw(); }
  function help() {
    const d = el('div', 'esx-help');
    const rows = [['B / E / G / U / P / M', 'ブラシ / 消しゴム / 塗りつぶし / 範囲配置 / 置き換え / 範囲選択(タイルレイヤー)'], ['R / X / Y', '選んだタイルの回転 / 左右反転 / 上下反転'], ['V', '選択・移動(画像)'], ['H・Space+ドラッグ', '画面の移動'], ['ホイール / ピンチ', '拡大縮小'], ['Ctrl+C / X / V', 'コピー / 切り取り / 貼り付け(タイルは範囲、画像は選んだもの)'], ['Ctrl+D', '画像の複製'], ['Delete', '範囲のタイル / 選んだ画像を消す'], ['矢印キー', '画像を1px移動(Shiftで10px)'], ['B / E / G / U(当たり判定レイヤー)', '判定ブラシ / 消しゴム / 塗りつぶし / 範囲塗り'], ['Ctrl+Z / Ctrl+Y', '元に戻す / やり直し'], ['Ctrl+S', 'プロジェクトを保存'], ['0 / + / - / Shift+G', '全体表示 / 拡大 / 縮小 / グリッド表示']];
    d.innerHTML = '<h4>操作</h4><table>' + rows.map(([a, b]) => '<tr><td>' + esc(a) + '</td><td>' + esc(b) + '</td></tr>').join('') + '</table><h4>オートタイル</h4><div>タイルセットを読み込むときに「オートタイル」を選ぶと、置いたタイルの隣どうしが自動でつながります。画像の並べ方は、タイルセットの設定にある「テンプレート画像を書き出す」で確認できます(4方向は4×4、47種類は8×6。番号は左上から右へ)。</div><h4>実装状況</h4><table>' + FEATURES.map((f) => '<tr><td>' + (f.done ? '✔ 済' : '… 予定') + '</td><td>Phase ' + f.phase + ': ' + esc(f.name) + '</td></tr>').join('') + '</table>';
    X.dlg({ title: 'マップコスチュームエディターの使い方', body: d, wide: true, buttons: [{ t: '閉じる', v: true, pri: 1 }], esc: true });
  }

  /* ============================ 12. 当たり判定・複数コスチューム・高度なレイヤー操作(Phase 2) ============================ */
  // 当たり判定 = 通常マップと同じ座標・同じ大きさの透明な画像(マスク)。色が判定の種類を表す。
  //   初期: 赤=通行不可、透明=通行可。種類(色・名前・通行できるか)は P.ctypes で自由に増やせる。画像の置き場は MASKS(レイヤーid → canvas)
  const isObjL = (L) => !!L && (L.type === 'object' || L.type === 'bg' || L.type === 'other');
  const colTool = () => ['cbrush', 'cerase', 'cfill', 'crect'].includes(S.tool);
  const mainFilter = (L) => (L.type === 'collision' ? S.showCol : !S.colOnly);
  const hex6 = (c) => (/^#[0-9a-f]{6}/i.test(c || '') ? c.slice(0, 7).toLowerCase() : '#ff0000');
  const rgbOf = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const CT = (id) => P.ctypes.find((t) => t.id === id);
  const curType = () => CT(S.ctype) || P.ctypes[0];
  function maskOf(L, co, create) {
    let c = MASKS.get(L.id);
    if (!c && create !== false) { c = mk(co.w, co.h); MASKS.set(L.id, c); }
    if (c && (c.width !== co.w || c.height !== co.h)) { const n = mk(co.w, co.h); n.getContext('2d').drawImage(c, 0, 0); MASKS.set(L.id, n); c = n; }
    return c;
  }
  const CH = 64; // 変更の記録は、64×64ピクセルの区画ごと(大きなマップでも軽く元に戻せるように)
  let ST = null;
  function strokeBegin(L, co) { ST = { lid: L.id, cv: maskOf(L, co), saved: new Map() }; }
  function touchPx(x0, y0, x1, y1) {
    if (!ST) return; const cv = ST.cv, g = cv.getContext('2d');
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(cv.width - 1, Math.floor(x1)); y1 = Math.min(cv.height - 1, Math.floor(y1));
    if (x1 < x0 || y1 < y0) return;
    for (let cy = Math.floor(y0 / CH); cy <= Math.floor(y1 / CH); cy++) for (let cx = Math.floor(x0 / CH); cx <= Math.floor(x1 / CH); cx++) {
      const k = cx + ',' + cy; if (ST.saved.has(k)) continue;
      const x = cx * CH, y = cy * CH, w = Math.min(CH, cv.width - x), h = Math.min(CH, cv.height - y);
      ST.saved.set(k, { x, y, w, h, b: g.getImageData(x, y, w, h) });
    }
  }
  const sameData = (a, b) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  function chunkDiff(cv, saved) { const g = cv.getContext('2d'), out = []; for (const c of saved) { const a = g.getImageData(c.x, c.y, c.w, c.h); if (!sameData(a.data, c.b.data)) out.push({ x: c.x, y: c.y, w: c.w, h: c.h, b: c.b, a }); } return out; }
  function strokeEnd() {
    if (!ST) return false;
    const chunks = chunkDiff(ST.cv, ST.saved.values()), lid = ST.lid; ST = null;
    if (!chunks.length) return false;
    H.u.push({ b: null, a: null, masks: [{ lid, chunks }] }); if (H.u.length > 120) H.u.shift(); H.r.length = 0; S.dirty = true; R.thumbs = new Map(); syncUndo(); refreshAll();
    return true;
  }
  // 画像全体に何かする編集(色の置き換え・結合・全消去など)を、変わった区画だけ記録して返す
  function editMask(L, co, fn) {
    const cv = maskOf(L, co), before = mk(cv.width, cv.height); before.getContext('2d').drawImage(cv, 0, 0);
    fn(cv.getContext('2d'), cv);
    const bg = before.getContext('2d'), saved = [];
    for (let y = 0; y < cv.height; y += CH) for (let x = 0; x < cv.width; x += CH) { const w = Math.min(CH, cv.width - x), h = Math.min(CH, cv.height - y); saved.push({ x, y, w, h, b: bg.getImageData(x, y, w, h) }); }
    const chunks = chunkDiff(cv, saved);
    return chunks.length ? { lid: L.id, chunks } : null;
  }
  function stampMask(g, x, y, o) {
    const size = o.size, R0 = size / 2, fn = o.erase ? (a, b, c, d) => g.clearRect(a, b, c, d) : (a, b, c, d) => g.fillRect(a, b, c, d);
    g.fillStyle = o.color;
    if (!o.round || size <= 2) { const off = Math.floor(size / 2); touchPx(x - off, y - off, x - off + size - 1, y - off + size - 1); fn(x - off, y - off, size, size); return; }
    const cx = x + 0.5, cy = y + 0.5; touchPx(x - Math.ceil(R0), y - Math.ceil(R0), x + Math.ceil(R0), y + Math.ceil(R0));
    for (let j = Math.floor(cy - R0); j <= Math.ceil(cy + R0); j++) { const dy = j + 0.5 - cy; if (Math.abs(dy) > R0) continue; const dx = Math.sqrt(R0 * R0 - dy * dy), i0 = Math.ceil(cx - dx - 0.5), i1 = Math.floor(cx + dx - 0.5); if (i1 >= i0) fn(i0, j, i1 - i0 + 1, 1); }
  }
  function cellMask(g, cx, cy, o, co) { g.fillStyle = o.color; touchPx(cx * co.gw, cy * co.gh, (cx + 1) * co.gw - 1, (cy + 1) * co.gh - 1); if (o.erase) g.clearRect(cx * co.gw, cy * co.gh, co.gw, co.gh); else g.fillRect(cx * co.gw, cy * co.gh, co.gw, co.gh); }
  function maskDot(g, o, px, py, co) { if (S.ccell) cellMask(g, Math.floor(px / co.gw), Math.floor(py / co.gh), o, co); else stampMask(g, px, py, { size: S.csize, round: S.cround, erase: o.erase, color: o.color }); }
  function maskLine(g, o, a, b, co) {
    if (S.ccell) { lineCells([Math.floor(a[0] / co.gw), Math.floor(a[1] / co.gh)], [Math.floor(b[0] / co.gw), Math.floor(b[1] / co.gh)], (x, y) => cellMask(g, x, y, o, co)); return; }
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]), step = Math.max(1, Math.floor(S.csize / 3)), n = Math.max(1, Math.ceil(d / step));
    for (let i = 1; i <= n; i++) stampMask(g, Math.round(a[0] + ((b[0] - a[0]) * i) / n), Math.round(a[1] + ((b[1] - a[1]) * i) / n), { size: S.csize, round: S.cround, erase: o.erase, color: o.color });
  }
  function fillMask(L, co, px, py, color) {
    const cv = maskOf(L, co), g = cv.getContext('2d'), w = cv.width, h = cv.height;
    if (px < 0 || py < 0 || px >= w || py >= h) return false;
    const img = g.getImageData(0, 0, w, h), d = new Uint32Array(img.data.buffer), [r, gg, b] = rgbOf(color), nv = ((255 << 24) | (b << 16) | (gg << 8) | r) >>> 0, target = d[py * w + px];
    if (target === nv) return false;
    const seen = new Uint8Array(w * h), spans = [], st = [px, py]; let minx = px, maxx = px, miny = py, maxy = py;
    while (st.length) {
      const y = st.pop(), x = st.pop(); if (seen[y * w + x] || d[y * w + x] !== target) continue;
      let x0 = x, x1 = x; while (x0 > 0 && !seen[y * w + x0 - 1] && d[y * w + x0 - 1] === target) x0--; while (x1 < w - 1 && !seen[y * w + x1 + 1] && d[y * w + x1 + 1] === target) x1++;
      for (let i = x0; i <= x1; i++) seen[y * w + i] = 1; spans.push([y, x0, x1]); minx = Math.min(minx, x0); maxx = Math.max(maxx, x1); miny = Math.min(miny, y); maxy = Math.max(maxy, y);
      for (const ny of [y - 1, y + 1]) { if (ny < 0 || ny >= h) continue; let i = x0; while (i <= x1) { if (!seen[ny * w + i] && d[ny * w + i] === target) { st.push(i, ny); while (i <= x1 && d[ny * w + i] === target) i++; } else i++; } }
    }
    touchPx(minx, miny, maxx, maxy); g.fillStyle = color; for (const [y, x0, x1] of spans) g.fillRect(x0, y, x1 - x0 + 1, 1);
    return true;
  }
  function finishColRect(g) {
    const co = CO(), L = LY(); if (!L || L.type !== 'collision') return;
    let x0 = Math.min(g.a[0], g.b[0]), x1 = Math.max(g.a[0], g.b[0]), y0 = Math.min(g.a[1], g.b[1]), y1 = Math.max(g.a[1], g.b[1]);
    if (S.ccell) { x0 = Math.floor(x0 / co.gw) * co.gw; y0 = Math.floor(y0 / co.gh) * co.gh; x1 = (Math.floor(x1 / co.gw) + 1) * co.gw - 1; y1 = (Math.floor(y1 / co.gh) + 1) * co.gh - 1; }
    strokeBegin(L, co); touchPx(x0, y0, x1, y1); const c = ST.cv.getContext('2d'); c.fillStyle = g.color; c.fillRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1); strokeEnd(); draw();
  }
  function colBrushCursor(g, co) {
    const L = LY(); if (!L || L.type !== 'collision' || !R.hovW || !['cbrush', 'cerase'].includes(S.tool)) return;
    g.save(); g.strokeStyle = S.tool === 'cerase' ? '#2b8be0' : hex6((curType() || {}).color); g.lineWidth = 1.5; g.setLineDash([3, 2]);
    if (S.ccell) { const cx = Math.floor(R.hovW[0] / co.gw), cy = Math.floor(R.hovW[1] / co.gh), p = toScr(cx * co.gw, cy * co.gh); g.strokeRect(p[0], p[1], co.gw * S.z, co.gh * S.z); }
    else { const px = Math.floor(R.hovW[0]), py = Math.floor(R.hovW[1]), s = S.csize, off = S.cround && s > 2 ? s / 2 : Math.floor(s / 2), c = toScr(px + 0.5, py + 0.5); if (S.cround && s > 2) { g.beginPath(); g.arc(c[0], c[1], (s / 2) * S.z, 0, 7); g.stroke(); } else { const p = toScr(px - off, py - off); g.strokeRect(p[0], p[1], s * S.z, s * S.z); } }
    g.restore();
  }
  function colRectPreview(g, co) {
    if (!G || G.k !== 'crect') return; let x0 = Math.min(G.a[0], G.b[0]), x1 = Math.max(G.a[0], G.b[0]) + 1, y0 = Math.min(G.a[1], G.b[1]), y1 = Math.max(G.a[1], G.b[1]) + 1;
    if (S.ccell) { x0 = Math.floor(x0 / co.gw) * co.gw; y0 = Math.floor(y0 / co.gh) * co.gh; x1 = Math.ceil(x1 / co.gw) * co.gw; y1 = Math.ceil(y1 / co.gh) * co.gh; }
    const p = toScr(x0, y0); g.save(); g.fillStyle = G.color + '66'; g.strokeStyle = G.color; g.setLineDash([4, 3]); g.fillRect(p[0], p[1], (x1 - x0) * S.z, (y1 - y0) * S.z); g.strokeRect(p[0], p[1], (x1 - x0) * S.z, (y1 - y0) * S.z); g.restore();
  }
  /* 判定の種類 */
  async function editType(t) {
    const isNew = !t;
    const r = await X.form(isNew ? '判定の種類を追加' : '判定の種類を編集', [
      { k: 'name', label: '名前', type: 'text', value: t ? t.name : '', wide: 1 },
      { k: 'color', label: '色', type: 'color', value: t ? t.color : '#2b8be0', note: '塗った場所の色になります' },
      { k: 'solid', label: '通行できない', type: 'check', value: t ? t.solid : false, note: 'ONなら壁(通れない)、OFFなら通れる印(水・ダメージ床など)' },
    ], { ok: isNew ? '追加' : '決定' });
    if (!r) return;
    const name = r.name.trim(); if (!name) return toast('名前を入力してください', true);
    const color = hex6(r.color);
    if (P.ctypes.some((q) => q !== t && q.color === color)) return toast('同じ色の種類がすでにあります。色を変えてください(色で見分けるため)', true);
    if (!isNew && t.color !== color) {
      const masks = []; const [r0, g0, b0] = rgbOf(t.color), [r1, g1, b1] = rgbOf(color);
      P.costumes.forEach((co) => co.layers.forEach((L) => { if (L.type !== 'collision' || !MASKS.get(L.id)) return; const m = editMask(L, co, (g, cv) => { const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] === r0 && d[i + 1] === g0 && d[i + 2] === b0) { d[i] = r1; d[i + 1] = g1; d[i + 2] = b1; } g.putImageData(img, 0, 0); }); if (m) masks.push(m); }));
      t.name = name; t.color = color; t.solid = r.solid; commit({ masks });
    } else if (isNew) { const nt = { id: uid('t'), name, color, solid: r.solid }; P.ctypes.push(nt); S.ctype = nt.id; commit(); }
    else { t.name = name; t.solid = r.solid; commit(); }
  }
  async function delType(t) {
    t = t || curType();
    if (P.ctypes.length <= 1) return toast('判定の種類は、最低1つ必要です', true);
    if (!(await X.confirm('判定の種類「' + t.name + '」を削除します。この色で塗った判定も消えます。(元に戻せます)', '削除する', '種類の削除', true))) return;
    const masks = [], [r0, g0, b0] = rgbOf(t.color);
    P.costumes.forEach((co) => co.layers.forEach((L) => { if (L.type !== 'collision' || !MASKS.get(L.id)) return; const m = editMask(L, co, (g, cv) => { const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 0 && d[i] === r0 && d[i + 1] === g0 && d[i + 2] === b0) { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; } g.putImageData(img, 0, 0); }); if (m) masks.push(m); }));
    P.ctypes = P.ctypes.filter((q) => q !== t); S.ctype = P.ctypes[0].id; commit({ masks });
  }
  async function clearMaskLayer() {
    const L = LY(), co = CO(); if (!L || L.type !== 'collision') return toast('当たり判定レイヤーを選んでください', true);
    if (L.lock) return toast('レイヤーがロックされています', true);
    if (!(await X.confirm('レイヤー「' + L.name + '」の判定をすべて消します。(元に戻せます)', 'すべて消す', '判定の全消去', true))) return;
    const m = editMask(L, co, (g, cv) => g.clearRect(0, 0, cv.width, cv.height)); if (!m) return toast('消す判定がありません'); commit({ masks: [m] });
  }
  async function exportColPng() {
    const co = CO(), ls = co.layers.filter((L) => L.type === 'collision' && L.vis);
    if (!ls.length) return toast('表示中の当たり判定レイヤーがありません', true);
    if (co.w * co.h > 1.6e8) return toast('マップが大きすぎてPNGにできません', true);
    try { const c = mk(co.w, co.h), g = c.getContext('2d'); renderMap(g, co, { filter: (L) => L.type === 'collision', solid: true }); X.download(await X.canvasBlob(c), X.safeName(co.name + (co.colSuffix || '_判定')) + '.png'); toast('当たり判定のPNGを書き出しました(' + ls.length + 'レイヤー分)'); }
    catch (e) { toast('書き出しに失敗しました: ' + e.message, true); }
  }
  function refreshTypes() {
    if (!R.ctList) return; const box = R.ctList; box.innerHTML = '';
    P.ctypes.forEach((t) => {
      const row = el('div', 'esx-li' + (t.id === S.ctype ? ' on' : '')), sw = el('span', 'th'); sw.style.background = t.color; sw.style.width = sw.style.height = '26px'; sw.style.flex = 'none';
      const nm = el('div', 'nm'); nm.textContent = t.name; const sm = el('small'); sm.textContent = (t.solid ? '通行不可' : '通行可') + ' ・ ' + t.color; nm.append(sm);
      const ed = X.btn('ren', 'この種類を編集(名前・色・通行できるか)', { cls: 'sm', on: (e) => { e.stopPropagation(); editType(t); } });
      row.append(sw, nm, ed); row.onclick = () => { S.ctype = t.id; if (!colTool()) S.tool = 'cbrush'; refreshTypes(); syncPanel(); draw(); }; row.ondblclick = () => editType(t); box.append(row);
    });
  }
  function syncCol() {
    if (!R.cSize) return; const set = (i, v) => { if (document.activeElement !== i) i.value = v; };
    set(R.cSize, S.csize); R.cShape.value = S.cround ? 'round' : 'square'; R.cCell.checked = S.ccell; R.cShape.disabled = R.cSize.disabled = S.ccell;
    R.tShowCol.classList.toggle('on', S.showCol); R.tColOnly.classList.toggle('on', S.colOnly);
    const t = curType(); R.cNote.textContent = t ? '塗る種類: 「' + t.name + '」(' + (t.solid ? '通行不可' : '通行可の印') + ')。透明な場所は、通れる場所として扱います。' : '';
  }
  /* 複数コスチューム(マップ) */
  function thumbOf(co) {
    R.thumbs = R.thumbs || new Map(); let t = R.thumbs.get(co.id);
    if (!t) { const k = Math.min(56 / co.w, 42 / co.h); t = mk(Math.max(1, Math.round(co.w * k)), Math.max(1, Math.round(co.h * k))); const g = t.getContext('2d'); g.fillStyle = dark() ? '#33384d' : '#fff'; g.fillRect(0, 0, t.width, t.height); g.save(); g.scale(k, k); g.imageSmoothingEnabled = k < 1; renderMap(g, co, { filter: (L) => L.type !== 'collision' }); g.restore(); R.thumbs.set(co.id, t); }
    return t;
  }
  function refreshCostumes() {
    if (!R.costList) return; const box = R.costList; box.innerHTML = '';
    P.costumes.forEach((co) => {
      const row = el('div', 'esx-li' + (co.id === S.co ? ' on' : '')), th = el('canvas', 'esx-chk'); th.width = 56; th.height = 42; th.style.width = '56px'; th.style.height = '42px';
      const t = thumbOf(co), x = th.getContext('2d'); x.drawImage(t, (56 - t.width) / 2, (42 - t.height) / 2);
      const nm = el('div', 'nm'); nm.textContent = co.name; const sm = el('small'), n = co.layers.filter((L) => L.type === 'collision').length; sm.textContent = co.w + '×' + co.h + (n ? ' ・ 判定あり(' + n + ')' : ''); nm.append(sm);
      row.append(th, nm); row.onclick = () => selectCostume(co.id); row.ondblclick = () => renameCostume(co); box.append(row);
    });
  }
  function selectCostume(id) {
    if (id === S.co) return; S.lyOf[S.co] = S.ly; S.co = id; P.cur = id; const co = CO();
    S.ly = co.layers.some((l) => l.id === S.lyOf[id]) ? S.lyOf[id] : co.layers[co.layers.length - 1].id; S.sel.clear(); S.csel = null; G = null;
    selectLayer(S.ly); fit();
  }
  function addCostume() {
    const cur = CO(), c = newCostume(X.uniqueName('マップ' + (P.costumes.length + 1), P.costumes.map((q) => q.name))); c.w = cur.w; c.h = cur.h; c.gw = cur.gw; c.gh = cur.gh; c.bg = cur.bg; c.smooth = cur.smooth; c.colSuffix = cur.colSuffix;
    P.costumes.splice(P.costumes.indexOf(cur) + 1, 0, c); commit(); selectCostume(c.id);
  }
  function dupCostume() {
    const cur = CO(), c = X.clone(cur); c.id = uid('m'); c.name = X.uniqueName(cur.name, P.costumes.map((q) => q.name));
    c.layers.forEach((L, i) => { const old = cur.layers[i]; L.id = uid('L'); L.objs.forEach((o) => { o.id = uid('o'); }); if (L.type === 'collision') { const m = MASKS.get(old.id); if (m) { const n = mk(m.width, m.height); n.getContext('2d').drawImage(m, 0, 0); MASKS.set(L.id, n); } } });
    P.costumes.splice(P.costumes.indexOf(cur) + 1, 0, c); commit(); selectCostume(c.id);
  }
  async function delCostume() {
    if (P.costumes.length <= 1) return toast('最後の1つのマップは削除できません', true);
    const co = CO(); if (!(await X.confirm('マップ「' + co.name + '」を、レイヤーや当たり判定ごと削除します。(元に戻せます)', '削除する', 'マップの削除', true))) return;
    const i = P.costumes.indexOf(co); P.costumes.splice(i, 1); const nx = P.costumes[Math.min(i, P.costumes.length - 1)]; S.co = nx.id; P.cur = nx.id; S.ly = nx.layers[nx.layers.length - 1].id; S.sel.clear(); S.csel = null; commit(); selectLayer(S.ly); fit();
  }
  async function renameCostume(co) {
    co = co || CO();
    const r = await X.form('マップの名前と設定', [{ k: 'name', label: '名前', type: 'text', value: co.name, wide: 1 }, { k: 'suf', label: '判定の名前の末尾', type: 'text', value: co.colSuffix || '_判定', note: '当たり判定の画像・コスチュームの名前は「名前+末尾」になります' }], { ok: '決定' });
    if (!r) return; const name = r.name.trim(); if (!name) return toast('名前を入力してください', true);
    co.name = X.uniqueName(name, P.costumes.filter((q) => q !== co).map((q) => q.name)); co.colSuffix = r.suf; commit();
  }
  function moveCostume(d) { const co = CO(), i = P.costumes.indexOf(co), j = i + d; if (j < 0 || j >= P.costumes.length) return; [P.costumes[i], P.costumes[j]] = [P.costumes[j], P.costumes[i]]; commit(); }
  function buildCostumePanel(L) {
    const ph = el('div', 'esx-ph', '<span>マップ(コスチューム)</span>'); ph.append(el('span', 'esx-sp'), X.btn('plus', 'マップを追加(いまのマップと同じ大きさ)', { cls: 'sm', on: addCostume }), X.btn('dup', 'マップを複製(レイヤー・当たり判定ごと)', { cls: 'sm', on: dupCostume }), X.btn('del', 'マップを削除', { cls: 'sm dng', on: delCostume }), X.btn('ren', '名前・判定の名前の末尾を変更(行のダブルクリックでも可)', { cls: 'sm', on: () => renameCostume() }), X.btn('up', '前へ(上へ)', { cls: 'sm', on: () => moveCostume(-1) }), X.btn('down', '後ろへ(下へ)', { cls: 'sm', on: () => moveCostume(1) }));
    R.costList = el('div', 'mce-lay'); R.costList.style.cssText = 'flex:none;max-height:190px;min-height:56px;overflow:auto;padding:4px 6px;display:flex;flex-direction:column;gap:2px';
    L.append(ph, R.costList);
  }
  function buildColPanel() {
    const w = el('div'); R.pCol = w;
    const ph = el('div', 'esx-ph', '<span>当たり判定の種類</span>'); ph.append(el('span', 'esx-sp'), X.btn('plus', '判定の種類を追加', { cls: 'sm', on: () => editType(null) }), X.btn('del', '選んだ種類を削除', { cls: 'sm dng', on: () => delType() }));
    R.ctList = el('div', 'esx-pb'); R.ctList.style.cssText = 'flex:none;max-height:200px;overflow:auto;gap:2px';
    const ph2 = el('div', 'esx-ph', '<span>ブラシ</span>'), b = el('div', 'esx-pb'); b.style.flex = 'none';
    const f = el('div', 'mce-fields'); const [l1, i1] = fld('太さ', 'number', { min: 1, max: 512, step: 1 }); R.cSize = i1; i1.onchange = () => { S.csize = clamp(Math.round(num(i1.value, S.csize)), 1, 512); syncCol(); draw(); };
    const sl = el('label'); sl.innerHTML = '<span>形</span>'; R.cShape = el('select', 'esx-in'); [['round', '丸'], ['square', '四角']].forEach(([v, t]) => { const o = el('option'); o.value = v; o.textContent = t; R.cShape.append(o); }); R.cShape.onchange = () => { S.cround = R.cShape.value === 'round'; draw(); }; sl.append(R.cShape);
    f.append(l1, sl);
    const cl = el('label', 'esx-lb'); R.cCell = el('input'); R.cCell.type = 'checkbox'; R.cCell.onchange = () => { S.ccell = R.cCell.checked; syncCol(); draw(); }; const cs = el('span'); cs.textContent = 'マス(グリッド)単位で塗る'; cs.style.color = 'var(--tx)'; cl.append(R.cCell, cs);
    R.cNote = el('div', 'esx-note');
    const bt = el('div', 'mce-btns'); bt.append(X.btn('png', 'このマップの当たり判定だけを、透明な背景のPNGで書き出す', { cls: 'sm', label: '判定画像を書き出し', on: exportColPng }), X.btn('del', 'このレイヤーの判定をすべて消す', { cls: 'sm dng', label: '全消去', on: clearMaskLayer }));
    b.append(f, cl, R.cNote, bt); w.append(ph, R.ctList, ph2, b);
    return w;
  }
  /* 高度なレイヤー操作 */
  function setAllVis(v) { CO().layers.forEach((L) => { L.vis = v; }); commit(); }
  function soloLayer() { const L = LY(); if (!L) return; CO().layers.forEach((q) => { q.vis = q === L; }); commit(); }
  function unlockAll() { CO().layers.forEach((L) => { L.lock = false; }); commit(); }
  function mergeDown() {
    const co = CO(), L = LY(); if (!L) return; const i = co.layers.indexOf(L);
    if (i <= 0) return toast('いちばん下のレイヤーは、下に結合できません', true);
    const B = co.layers[i - 1], ok = (L.type === 'tile' && B.type === 'tile') || (L.type === 'collision' && B.type === 'collision') || (isObjL(L) && isObjL(B));
    if (!ok) return toast('同じ種類のレイヤーどうしだけ結合できます(上: ' + LTYPE[L.type] + '、下: ' + LTYPE[B.type] + ')', true);
    if (B.lock) return toast('下のレイヤー「' + B.name + '」はロックされています', true);
    const masks = [];
    if (L.type === 'tile') Object.keys(L.cells).forEach((k) => { B.cells[k] = L.cells[k].slice(); });
    else if (L.type === 'collision') { const lm = MASKS.get(L.id); if (lm) { const m = editMask(B, co, (g) => g.drawImage(maskOf(L, co), 0, 0)); if (m) masks.push(m); } }
    else { B.objs.push(...L.objs); if (L.type === 'bg' && L.color && !B.color) B.color = L.color; }
    co.layers.splice(i, 1); S.ly = B.id; S.sel.clear(); commit({ masks }); selectLayer(B.id); toast('「' + L.name + '」を「' + B.name + '」に結合しました');
  }
  async function copyLayerTo() {
    const L = LY(); if (!L) return; const others = P.costumes.filter((c) => c.id !== S.co);
    if (!others.length) return toast('コピー先の、ほかのマップがありません。先にマップを追加してください', true);
    const r = await X.form('レイヤーを他のマップへコピー', [{ k: 'to', label: 'コピー先', type: 'select', value: others[0].id, options: others.map((c) => [c.id, c.name]) }], { ok: 'コピー' });
    if (!r) return; const to = P.costumes.find((c) => c.id === r.to), n = X.clone(L); n.id = uid('L'); n.name = X.uniqueName(L.name, to.layers.map((q) => q.name)); n.objs.forEach((o) => { o.id = uid('o'); });
    if (L.type === 'collision') { const m = MASKS.get(L.id); if (m) { const c = mk(to.w, to.h); c.getContext('2d').drawImage(m, 0, 0); MASKS.set(n.id, c); } }
    to.layers.push(n); commit(); toast('「' + to.name + '」の最前面にコピーしました');
  }
  async function moveObjsTo() {
    const co = CO(), L = LY(), l = selObjs(); if (!L || !l.length) return toast('先に、移す画像を選んでください', true);
    const tg = co.layers.filter((q) => q !== L && isObjL(q) && !q.lock); if (!tg.length) return toast('移し先にできるレイヤー(オブジェクト・背景・その他)がありません', true);
    const r = await X.form('選んだ画像を別のレイヤーへ移す', [{ k: 'to', label: '移し先', type: 'select', value: tg[0].id, options: tg.map((q) => [q.id, q.name + '(' + LTYPE[q.type] + ')']) }], { ok: '移す' });
    if (!r) return; const to = co.layers.find((q) => q.id === r.to); L.objs = L.objs.filter((o) => !S.sel.has(o.id)); to.objs.push(...l); S.sel.clear(); commit(); selectLayer(to.id);
  }
  function layerMenu() {
    X.menu(R.layMore, [{ h: 'レイヤー' }, ['下のレイヤーと結合', mergeDown, 'layers'], ['他のマップへコピー…', copyLayerTo, 'copy'], ['選んだ画像を別のレイヤーへ移す…', moveObjsTo, 'move'], 'hr', { h: '表示とロック' }, ['すべて表示', () => setAllVis(true), 'eye'], ['すべて非表示', () => setAllVis(false), 'eyeoff'], ['このレイヤーだけ表示', soloLayer, 'eye'], ['すべてのロックを解除', unlockAll, 'unlock']]);
  }
  function syncToolsFor(L) { if (!L) return; if (L.type === 'collision' && !colTool() && S.tool !== 'hand') S.tool = 'cbrush'; }
  /* 全体プレビュー(判定の重ね合わせつき) */
  function previewAll() {
    const co = CO(), body = el('div'), cv = el('canvas', 'esx-chk');
    const hasCol = co.layers.some((L) => L.type === 'collision');
    const k = Math.min((Math.min(innerWidth, 900) - 80) / co.w, (innerHeight - 280) / co.h, 4), W = Math.max(1, Math.round(co.w * k)), Hh = Math.max(1, Math.round(co.h * k)), dpr = global.devicePixelRatio || 1;
    cv.style.width = W + 'px'; cv.style.height = Hh + 'px'; cv.width = Math.round(W * dpr); cv.height = Math.round(Hh * dpr); cv.style.margin = '0 auto'; cv.style.display = 'block'; cv.style.border = '1px solid var(--bd)';
    const mkChk = (lbl, on) => { const l = el('label', 'esx-lb'), c = el('input'); c.type = 'checkbox'; c.checked = on; const s = el('span'); s.textContent = lbl; s.style.color = 'var(--tx)'; l.append(c, s); return [l, c]; };
    const [l1, cN] = mkChk('通常マップを表示', true), [l2, cC] = mkChk('当たり判定を重ねる', hasCol), row = el('div', 'esx-row'); row.style.justifyContent = 'center';
    const al = el('label', 'esx-lb', '<span>判定の濃さ</span>'), rg = el('input'); rg.type = 'range'; rg.min = 10; rg.max = 100; rg.value = 60; al.append(rg); row.append(l1, l2, al);
    const render = () => { const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height); g.setTransform(dpr * k, 0, 0, dpr * k, 0, 0); g.imageSmoothingEnabled = k < 1 || !!co.smooth; renderMap(g, co, { filter: (L) => (L.type === 'collision' ? cC.checked : cN.checked), colAlpha: rg.value / 100 }); };
    [cN, cC, rg].forEach((c) => { c.oninput = render; }); render();
    const info = el('div', 'esx-note'); info.style.textAlign = 'center'; info.textContent = co.name + '(' + co.w + '×' + co.h + ' px)。表示中のレイヤーだけが映っています。' + (hasCol ? '' : '(当たり判定レイヤーはまだありません)'); body.append(cv, row, info);
    X.dlg({ title: 'マップ全体のプレビュー', body, wide: true, buttons: [{ t: '閉じる', v: true, pri: 1 }], esc: true });
  }

  /* ============================ 10. 保存・書き出し ============================ */
  function projectJSON() {
    const img = (a) => { const s = STORE.get(a.v); return { ...a, v: undefined, w: s.w, h: s.h, data: s.cv.toDataURL('image/png') }; };
    const costumes = P.costumes.map((c) => ({ ...c, layers: c.layers.map((L) => { if (L.type !== 'collision') return L; const m = MASKS.get(L.id); return { ...L, mask: m && m.width === c.w && m.height === c.h ? m.toDataURL('image/png') : '' }; }) }));
    return JSON.stringify({ format: FORMAT, version: VER, savedAt: new Date().toISOString(), name: P.name, cur: S.co, tilesets: P.tilesets.map(img), images: P.images.map(img), ctypes: P.ctypes, costumes });
  }
  function saveProject() {
    try { X.download(new Blob([projectJSON()], { type: 'application/json' }), X.safeName(P.name) + '.mapcostume.json'); S.dirty = false; syncStatus(); toast('プロジェクトを保存しました'); }
    catch (e) { toast('保存に失敗しました: ' + e.message, true); }
  }
  async function loadProject(file) {
    try {
      const o = JSON.parse(await X.readText(file));
      if (!o || o.format !== FORMAT) throw new Error('マップコスチュームエディターのプロジェクトではありません');
      if (S.dirty && !(await X.confirm('いまのプロジェクトには保存していない変更があります。読み込むと置き換わります。', '読み込む', '読み込みの確認', true))) return;
      const load = async (a) => { const im = await X.loadImage(a.data); const { data, w, h, ...rest } = a; return { ...rest, v: newVersion(cvOf(im, im.naturalWidth || w, im.naturalHeight || h)) }; };
      const tilesets = [], images = [];
      for (const a of o.tilesets || []) tilesets.push(Object.assign({ tw: 32, th: 32, margin: 0, spacing: 0, auto: '' }, await load(a)));
      for (const a of o.images || []) images.push(await load(a));
      const costumes = (o.costumes || []).map((c) => Object.assign(newCostume(c.name), c, { layers: (c.layers || []).map((L) => Object.assign(newLayer(L.type || 'other', L.name || 'レイヤー'), L)) }));
      if (!costumes.length) costumes.push(newCostume());
      costumes.forEach((c) => { c.w = clamp(Math.round(c.w) || 480, 1, MAXPX); c.h = clamp(Math.round(c.h) || 360, 1, MAXPX); c.gw = clamp(Math.round(c.gw) || 24, 1, 4096); c.gh = clamp(Math.round(c.gh) || 24, 1, 4096); if (!c.layers.length) c.layers.push(newLayer('tile', 'タイル1')); });
      MASKS.clear();
      for (const c of costumes) for (const L of c.layers) { if (L.type === 'collision' && L.mask) { const im = await X.loadImage(L.mask), cv = mk(c.w, c.h); cv.getContext('2d').drawImage(im, 0, 0); MASKS.set(L.id, cv); } delete L.mask; }
      const ctypes = (o.ctypes && o.ctypes.length ? o.ctypes : defaultTypes()).map((t) => ({ id: t.id || uid('t'), name: t.name || '判定', color: hex6(t.color), solid: t.solid !== false }));
      P = { name: o.name || 'マップ', tilesets, images, ctypes, costumes, cur: costumes.some((c) => c.id === o.cur) ? o.cur : costumes[0].id };
      S.co = P.cur; S.ly = CO().layers[CO().layers.length - 1].id; S.ctype = ctypes[0].id; S.lyOf = {}; R.thumbs = new Map(); S.sel.clear(); S.csel = null; S.ts = tilesets[0] ? tilesets[0].id : null; S.img = images[0] ? images[0].id : null; S.pal = null; S.stamp = null; S.dirty = false;
      S.tool = 'brush'; pickDefaultStamp(); gcStore(); histReset(); selectLayer(S.ly); fit(); toast('「' + P.name + '」を読み込みました');
    } catch (e) { X.alert('読み込めませんでした。現在のデータは変更されていません。\n' + e.message); }
  }
  function gcStore() { const keep = new Set([...P.tilesets, ...P.images].map((a) => a.v)); [...STORE.keys()].forEach((k) => { if (!keep.has(k)) STORE.delete(k); }); }
  async function newProj() {
    if ((S.dirty || P.tilesets.length || P.images.length) && !(await X.confirm('新しいプロジェクトを始めます。保存していない内容は失われます。', '新しく始める', '新しいプロジェクト', true))) return;
    P = newProject(); MASKS.clear(); R.thumbs = new Map(); S.ctype = 'wall'; S.lyOf = {}; S.co = P.cur; S.ly = CO().layers[1].id; S.sel.clear(); S.csel = null; S.ts = null; S.img = null; S.pal = null; S.stamp = null; S.dirty = false; S.tool = 'brush'; gcStore(); histReset(); selectLayer(S.ly); fit();
  }
  async function exportPng() {
    const co = CO();
    if (co.w * co.h > 1.6e8) return toast('マップが大きすぎてPNGにできません(約1億6千万ピクセルまで)', true);
    try { const c = mk(co.w, co.h), g = c.getContext('2d'); renderMap(g, co, { filter: (L) => L.type !== 'collision' }); X.download(await X.canvasBlob(c), X.safeName(co.name) + '.png'); toast('PNGを書き出しました(' + co.w + '×' + co.h + ')'); }
    catch (e) { toast('書き出しに失敗しました: ' + e.message, true); }
  }

  /* ============================ 11. 開閉・登録 ============================ */
  function open() {
    build();
    try { global.PaintAudio && global.PaintAudio.stop(); } catch (_) {}
    S.open = true; R.root.hidden = false; X._active = R.root; R.root.focus({ preventScroll: true });
    if (matchMedia('(max-width:860px)').matches) { R.left.hidden = true; R.right.hidden = true; }
    refreshAll();
    requestAnimationFrame(() => { fit(); drawPal(); });
    return Promise.resolve();
  }
  function close() { if (!S.open) return; S.open = false; G = null; ptrs.clear(); if (R.root) R.root.hidden = true; if (X._active === R.root) X._active = null; }
  global.addEventListener('resize', () => { if (S.open) { draw(); drawPal(); } });
  S.co = P.cur; S.ly = CO().layers[1].id;
  global.PaintMap = { open, close, get state() { return S; }, get project() { return P; }, features: FEATURES, render: renderMap, addTilesets, addImages, readImages, mask: (id) => MASKS.get(id) };
  histReset();
  X.register({ key: 'map', label: 'マップ', title: 'マップコスチュームエディター: タイルと画像でマップ(背景コスチューム)を作る画面へ', menuId: 'map_open', icon: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>', open, close, isOpen: () => S.open, root: () => R.root, onKey });
})(window);
