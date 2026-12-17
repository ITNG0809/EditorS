/* =====================================================================
   sprite-editor.js — スプライトシートエディター(独立モジュール)
   ・既存のコスチューム・PRG・アニメーション・音・作曲・3Dエディターからは独立した新規モジュール(既存のJS/CSSは変更していない)
   ・共通部品は es-common.js(window.EsX)。先に読み込むこと
   ・開き方: メニューバーの「シート」、またはほかのエディターの切り替えボタン(PaintNav)の「シート」
   ・window.PaintSprite = { open, close, state, project, features }
   ・プロジェクトは JSON(.spritesheet.json)。画像はデータURLで同梱するので持ち運べる

   ■ 構成(節の見出しで検索できます)
     1. データ・状態      … プロジェクト(P)・画像の置き場(STORE)・履歴(H)
     2. 素材              … 読み込み・複製・削除・名前・並び替え・画像編集(反転/回転/トリミング/リサイズ/背景透過)
     3. シート            … アイテム(配置)の操作・自動整列・グリッド整列・シートサイズ
     4. 描画              … キャンバスの再描画(シート・グリッド・選択枠)
     5. 入力              … ポインター(マウス/ペン/タッチ)・ズーム・移動・拡大縮小・回転・キー操作
     6. 画面(DOM)        … パネル・ツールバー
     7. 保存・書き出し    … プロジェクトJSON・PNG
     8. 開閉・登録
   ===================================================================== */
(function (global) {
  'use strict';
  const X = global.EsX;
  if (!X) { console.error('sprite-editor.js: es-common.js が読み込まれていません'); return; }
  const { esc, uid, clamp, num, round, el } = X;
  const FORMAT = 'EditorS-spritesheet', VER = 1;
  const FEATURES = [
    { phase: 1, name: '素材管理(読み込み・複数読み込み・追加/削除/複製・名前変更・並び替え・透過背景・プレビュー)', done: true },
    { phase: 1, name: 'シート編集(配置・自動整列・グリッド整列・自由配置・移動/拡大縮小/回転・余白/間隔・シートサイズ・グリッド/スナップ)', done: true },
    { phase: 1, name: '基本的な画像編集(左右/上下反転・90°回転・余白トリミング・リサイズ・背景色の透過)', done: true },
    { phase: 1, name: '元に戻す/やり直し・プロジェクトの保存/読み込み・シートのPNG書き出し', done: true },
    { phase: 2, name: '分割・切り出し(グリッド・指定サイズ・手動範囲・複数範囲の登録・透明部分を基準にした自動切り出し・個別保存)', done: true },
    { phase: 2, name: 'アニメーション制作(フレームの追加/削除/複製/並べ替え・表示時間・FPS・再生/停止/ループ・複数アニメーション・名前・プレビュー)', done: true },
    { phase: 3, name: 'GIF・JSON・個別画像の書き出し、ブラウザ内保存、既存エディターとの連携', done: false },
  ];

  /* ============================ 1. データ・状態 ============================ */
  const newSheet = () => ({ w: 512, h: 512, bg: '', margin: 0, gap: 0, gw: 32, gh: 32, smooth: false, items: [], opts: { sort: 'order', auto: true, pow2: false, cols: 4, cw: 0, ch: 0, align: 'tl' } });
  const newProject = () => ({ name: 'スプライトシート', assets: [], sheet: newSheet(), cuts: [], anims: [] });
  let P = newProject();
  const STORE = new Map(); // 画像の置き場: バージョン名 → { cv(canvas), w, h }。履歴で元に戻せるよう、古い版も残しておく
  const S = { ws: 'sheet', vs: {}, cutTool: 'rect', cutSel: new Set(), cutOpts: { mode: 'count', cols: 4, rows: 4, cw: 32, ch: 32, ox: 0, oy: 0, gap: 0, skip: true, rep: true }, autoOpts: { thr: 1, gap: 0, min: 2, pad: 0, rep: true }, anim: null, fi: 0, pi: 0, playing: false, pt: 0, az: 0, open: false, tool: 'sel', z: 1, ox: 0, oy: 0, sel: new Set(), asel: new Set(), aact: null, snap: false, grid: false, multi: false, space: false, dirty: false, built: false };
  const R = {}; // DOM参照
  const A = (id) => P.assets.find((a) => a.id === id);
  const AS = (a) => (a ? STORE.get(a.v) : null);
  const IT = (id) => P.sheet.items.find((i) => i.id === id);
  const itemSize = (it) => { const s = AS(A(it.a)); return s ? [s.w * it.sx, s.h * it.sy] : [0, 0]; };

  // 履歴: プロジェクトの JSON(画像データは含めない。画像は版名で参照)を積む
  const H = { u: [], r: [], cur: '' };
  const snap = () => JSON.stringify({ name: P.name, assets: P.assets, sheet: P.sheet, cuts: P.cuts, anims: P.anims });
  function histReset() { H.u = []; H.r = []; H.cur = snap(); syncUndo(); }
  function commit() {
    const s = snap();
    if (s === H.cur) return false;
    H.u.push(H.cur); if (H.u.length > 200) H.u.shift();
    H.cur = s; H.r.length = 0; S.dirty = true;
    syncUndo(); refreshAll();
    return true;
  }
  function restore(s) {
    const o = JSON.parse(s);
    P.name = o.name; P.assets = o.assets; P.sheet = o.sheet; P.cuts = o.cuts || []; P.anims = o.anims || [];
    S.cutSel = new Set([...S.cutSel].filter((id) => P.cuts.some((c) => c.id === id)));
    if (!P.anims.some((a) => a.id === S.anim)) S.anim = P.anims[0] ? P.anims[0].id : null;
    S.sel = new Set([...S.sel].filter((id) => IT(id)));
    S.asel = new Set([...S.asel].filter((id) => A(id)));
    if (!A(S.aact)) S.aact = [...S.asel][0] || (P.assets[0] && P.assets[0].id) || null;
    S.dirty = true;
    refreshAll();
  }
  function undo() { if (!H.u.length) return toast('これ以上、元に戻せません'); H.r.push(H.cur); H.cur = H.u.pop(); restore(H.cur); syncUndo(); }
  function redo() { if (!H.r.length) return toast('やり直せる操作がありません'); H.u.push(H.cur); H.cur = H.r.pop(); restore(H.cur); syncUndo(); }
  function syncUndo() { if (R.undo) { R.undo.disabled = !H.u.length; R.redo.disabled = !H.r.length; } }
  const toast = (m, bad) => X.toast(m, bad);

  /* ============================ 2. 素材 ============================ */
  const MAXPX = 16384;
  function newVersion(cv) { const v = uid('v'); STORE.set(v, { cv, w: cv.width, h: cv.height }); return v; }
  function addAsset(name, cv) {
    const a = { id: uid('a'), name: X.uniqueName(name, P.assets.map((x) => x.name)), v: newVersion(cv) };
    P.assets.push(a);
    return a;
  }
  const cvOf = (src, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(src, 0, 0); return c; };
  async function importFiles(files) {
    files = [...files];
    const ok = [], bad = [];
    let first = null;
    for (const f of files) {
      const isImg = /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(f.name);
      if (!isImg) { bad.push(f.name + '(画像ではありません)'); continue; }
      try {
        const url = URL.createObjectURL(f);
        let im;
        try { im = await X.loadImage(url); } finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
        let w = im.naturalWidth, h = im.naturalHeight;
        if (!w || !h) { w = 300; h = 300; }
        if (w > MAXPX || h > MAXPX) { bad.push(f.name + '(' + MAXPX + 'px を超えています)'); continue; }
        const a = addAsset(f.name.replace(/\.[^.]*$/, '') || '画像', cvOf(im, w, h));
        ok.push(a);
        first = first || a;
      } catch (e) { bad.push(f.name + '(' + e.message + ')'); }
    }
    if (ok.length) {
      S.asel = new Set(ok.map((a) => a.id)); S.aact = ok[0].id;
      commit();
      toast(ok.length + '個の画像を読み込みました');
    }
    if (bad.length) await X.alert('読み込めなかったファイル:\n・' + bad.join('\n・'));
  }
  const selAssets = () => P.assets.filter((a) => S.asel.has(a.id));
  const needAsset = () => { const l = selAssets(); if (!l.length) toast('先に素材を選んでください', true); return l; };
  function dupAssets() {
    const l = needAsset();
    if (!l.length) return;
    const n = [];
    for (const a of l) { const s = AS(a), b = addAsset(a.name, cvOf(s.cv, s.w, s.h)); n.push(b.id); }
    S.asel = new Set(n); S.aact = n[0]; commit();
  }
  async function delAssets() {
    const l = needAsset();
    if (!l.length) return;
    const used = P.sheet.items.filter((i) => l.some((a) => a.id === i.a)).length;
    if (!(await X.confirm(l.length + '個の素材を削除します。' + (used ? '\nシート上の配置(' + used + '個)も一緒に削除されます。' : '') + '\n(元に戻せます)', '削除する', '素材の削除', true))) return;
    const ids = new Set(l.map((a) => a.id));
    P.assets = P.assets.filter((a) => !ids.has(a.id));
    P.sheet.items = P.sheet.items.filter((i) => !ids.has(i.a));
    P.cuts = P.cuts.filter((c) => !ids.has(c.a)); P.anims.forEach((an) => { an.frames = an.frames.filter((f) => !ids.has(f.a)); });
    S.asel.clear(); S.aact = P.assets[0] ? P.assets[0].id : null; if (S.aact) S.asel.add(S.aact);
    commit();
  }
  async function renameAsset(a) {
    a = a || A(S.aact);
    if (!a) return toast('先に素材を選んでください', true);
    const n = await X.prompt('素材の名前', a.name, '名前の変更');
    if (n == null) return;
    const name = n.trim();
    if (!name) return toast('名前を入力してください', true);
    a.name = X.uniqueName(name, P.assets.filter((x) => x !== a).map((x) => x.name));
    commit();
  }
  function moveAssets(d) {
    const l = needAsset();
    if (!l.length) return;
    const ids = new Set(l.map((a) => a.id)), arr = P.assets;
    if (d < 0) for (let i = 1; i < arr.length; i++) { if (ids.has(arr[i].id) && !ids.has(arr[i - 1].id)) [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; }
    else for (let i = arr.length - 2; i >= 0; i--) { if (ids.has(arr[i].id) && !ids.has(arr[i + 1].id)) [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; }
    commit();
  }
  // 基本の画像編集: 選んだ素材すべてに適用。新しい版を作るので、元に戻せる
  function editAssets(fn, label) {
    const l = needAsset();
    if (!l.length) return;
    let n = 0;
    for (const a of l) { const s = AS(a), c = fn(s.cv, s); if (c) { a.v = newVersion(c); n++; } }
    if (n) { commit(); toast(label + '(' + n + '個)'); }
  }
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const flipAsset = (hz) => editAssets((cv) => { const c = mk(cv.width, cv.height), x = c.getContext('2d'); x.translate(hz ? cv.width : 0, hz ? 0 : cv.height); x.scale(hz ? -1 : 1, hz ? 1 : -1); x.drawImage(cv, 0, 0); return c; }, hz ? '左右反転しました' : '上下反転しました');
  const rotAsset = (cw) => editAssets((cv) => { const c = mk(cv.height, cv.width), x = c.getContext('2d'); x.translate(cw ? cv.height : 0, cw ? 0 : cv.width); x.rotate((cw ? 1 : -1) * Math.PI / 2); x.drawImage(cv, 0, 0); return c; }, cw ? '右に90°回転しました' : '左に90°回転しました');
  function bbox(cv, thr) {
    const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
  }
  const trimAsset = () => {
    let skipped = 0;
    editAssets((cv) => {
      const b = bbox(cv, 0);
      if (!b) { skipped++; return null; }
      if (b[2] === cv.width && b[3] === cv.height) return null;
      const c = mk(b[2], b[3]); c.getContext('2d').drawImage(cv, b[0], b[1], b[2], b[3], 0, 0, b[2], b[3]); return c;
    }, '透明な余白を取り除きました');
    if (skipped) toast('完全に透明な素材 ' + skipped + '個は、そのままにしました');
  };
  async function resizeAsset() {
    const l = needAsset();
    if (!l.length) return;
    const s0 = AS(l[0]);
    const r = await X.form('リサイズ', [
      { type: 'note', text: l.length > 1 ? '選んだ ' + l.length + '個の素材すべてに、同じ割合(%)で適用します。' : '現在: ' + s0.w + '×' + s0.h + ' px' },
      { k: 'pct', label: '倍率(%)', type: 'number', value: 100, min: 1, max: 1600, step: 1 },
      { k: 'sm', label: 'なめらかに拡大縮小', type: 'check', value: false, note: 'OFFだとドット絵向き(くっきり)' },
    ], { ok: '適用' });
    if (!r) return;
    if (r.pct === 100) return toast('倍率が100%なので、変更しませんでした');
    let tooBig = false;
    editAssets((cv) => {
      const w = Math.round(cv.width * r.pct / 100), h = Math.round(cv.height * r.pct / 100);
      if (w > MAXPX || h > MAXPX) { tooBig = true; return null; }
      const c = mk(w, h), x = c.getContext('2d'); x.imageSmoothingEnabled = r.sm; x.drawImage(cv, 0, 0, c.width, c.height); return c;
    }, r.pct + '%にリサイズしました');
    if (tooBig) toast('大きすぎて変更できなかった素材があります(' + MAXPX + 'pxまで)', true);
  }
  async function keyColorAsset() {
    const l = needAsset();
    if (!l.length) return;
    const r = await X.form('背景色を透明にする', [
      { type: 'note', text: '指定した色(に近い色)のピクセルを透明にします。' },
      { k: 'c', label: '透明にする色', type: 'color', value: '#ffffff' },
      { k: 't', label: '許容する差(0〜100)', type: 'number', value: 8, min: 0, max: 100, step: 1, note: '0=完全に同じ色だけ' },
    ], { ok: '適用' });
    if (!r) return;
    const m = /^#([0-9a-f]{6})/i.exec(r.c) || [0, 'ffffff'], R0 = parseInt(m[1].slice(0, 2), 16), G0 = parseInt(m[1].slice(2, 4), 16), B0 = parseInt(m[1].slice(4, 6), 16);
    const lim = (r.t / 100) * 441.7; // 最大の色差(√(255²×3))に対する割合
    editAssets((cv) => {
      const c = mk(cv.width, cv.height), x = c.getContext('2d');
      x.drawImage(cv, 0, 0);
      const id = x.getImageData(0, 0, c.width, c.height), d = id.data;
      for (let i = 0; i < d.length; i += 4) if (Math.hypot(d[i] - R0, d[i + 1] - G0, d[i + 2] - B0) <= lim) d[i + 3] = 0;
      x.putImageData(id, 0, 0);
      return c;
    }, '指定した色を透明にしました');
  }
  async function fromCostumes() {
    const l = await X.pickCostumes('コスチュームエディターから素材を取り込む');
    if (!l) return;
    const n = l.map((it) => addAsset(it.name, it.canvas).id);
    S.asel = new Set(n); S.aact = n[0]; commit(); toast(n.length + '個のコスチュームを素材に取り込みました');
  }

  /* ============================ 3. シート ============================ */
  const rad = (d) => (d * Math.PI) / 180;
  // 回転を含めた外接の四角(AABB)
  function aabb(it) {
    const [w, h] = itemSize(it), cx = it.x + w / 2, cy = it.y + h / 2, t = rad(it.rot), c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t));
    const bw = w * c + h * s, bh = w * s + h * c;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh, cx, cy };
  }
  function setAabbPos(it, x, y) { const b = aabb(it); it.x += x - b.x; it.y += y - b.y; }
  const sheetItems = (ids) => P.sheet.items.filter((i) => !ids || ids.has(i.id));
  function findFree(w, h) {
    const sh = P.sheet, m = sh.margin, g = sh.gap, bs = sh.items.map(aabb);
    if (!bs.length) return [m, m];
    const xs = new Set([m]), ys = new Set([m]);
    bs.forEach((b) => { xs.add(Math.ceil(b.x + b.w + g)); ys.add(Math.ceil(b.y + b.h + g)); });
    const hit = (x, y) => bs.some((b) => x < b.x + b.w + g && x + w + g > b.x && y < b.y + b.h + g && y + h + g > b.y);
    const X1 = [...xs].sort((a, b) => a - b), Y1 = [...ys].sort((a, b) => a - b);
    for (const y of Y1) for (const x of X1) { if (x + w + m <= sh.w && y + h + m <= sh.h && !hit(x, y)) return [x, y]; }
    return null;
  }
  function addToSheet(assets) {
    if (!assets.length) return toast('先に素材を選んでください', true);
    const sh = P.sheet, ids = [];
    let grew = false;
    for (const a of assets) {
      const s = AS(a), it = { id: uid('t'), a: a.id, x: 0, y: 0, sx: 1, sy: 1, rot: 0, fx: false, fy: false };
      let p = findFree(s.w, s.h);
      if (!p) { // 空きがなければ、いちばん下に置いてシートの高さを広げる
        const bs = sh.items.map(aabb), bottom = bs.length ? Math.max(...bs.map((b) => b.y + b.h)) : 0;
        p = [sh.margin, Math.ceil(bottom + (bs.length ? sh.gap : sh.margin))];
        const needW = s.w + sh.margin * 2, needH = p[1] + s.h + sh.margin;
        if (needW > sh.w) sh.w = needW;
        if (needH > sh.h) sh.h = needH;
        grew = true;
      }
      it.x = p[0]; it.y = p[1];
      sh.items.push(it); ids.push(it.id);
    }
    S.sel = new Set(ids);
    commit();
    toast(ids.length + '個をシートに配置しました' + (grew ? '(シートを広げました)' : ''));
  }
  const pow2 = (n) => { let p = 1; while (p < n) p *= 2; return p; };
  async function autoLayout() {
    const sh = P.sheet, o = sh.opts;
    if (!sh.items.length) return toast('シートに配置された画像がありません。先に「シートへ配置」してください', true);
    const r = await X.form('自動整列(詰め込み)', [
      { k: 'sort', label: '並び順', type: 'select', value: o.sort, options: [['order', '今の順番のまま'], ['h', '高さの大きい順(詰まりやすい)'], ['w', '幅の大きい順'], ['area', '面積の大きい順'], ['name', '素材名の順']] },
      { k: 'margin', label: '余白(px)', type: 'number', value: sh.margin, min: 0, max: 512 },
      { k: 'gap', label: '画像の間隔(px)', type: 'number', value: sh.gap, min: 0, max: 512 },
      { k: 'auto', label: 'シートのサイズも自動で決める', type: 'check', value: o.auto, note: 'OFFのときは、いまのシートの幅で折り返します' },
      { k: 'pow2', label: '幅と高さを2の累乗にする', type: 'check', value: o.pow2, note: 'ゲームエンジンで使うときに便利です(例: 256, 512, 1024)' },
    ], { ok: '整列する' });
    if (!r) return;
    sh.margin = r.margin; sh.gap = r.gap; Object.assign(o, { sort: r.sort, auto: r.auto, pow2: r.pow2 });
    const items = [...sh.items];
    const key = { order: () => 0, h: (i) => -aabb(i).h, w: (i) => -aabb(i).w, area: (i) => { const b = aabb(i); return -b.w * b.h; }, name: (i) => (A(i.a) || {}).name || '' }[r.sort];
    if (r.sort !== 'order') items.sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : 0; });
    const bs = items.map(aabb), m = r.margin, g = r.gap;
    let W = sh.w;
    if (r.auto) {
      const area = bs.reduce((s, b) => s + (b.w + g) * (b.h + g), 0), maxW = Math.max(...bs.map((b) => b.w));
      W = Math.max(Math.ceil(Math.sqrt(area * 1.15)) + m * 2, Math.ceil(maxW) + m * 2);
      if (r.pow2) W = pow2(W);
    } else if (Math.max(...bs.map((b) => b.w)) + m * 2 > W) { toast('シートの幅より大きい画像があるため、幅を広げました'); W = Math.ceil(Math.max(...bs.map((b) => b.w)) + m * 2); }
    let x = m, y = m, rowH = 0, usedW = 0;
    items.forEach((it, i) => {
      const b = bs[i];
      if (x + b.w + m > W && x > m) { x = m; y += rowH + g; rowH = 0; }
      setAabbPos(it, x, y);
      x += b.w + g; rowH = Math.max(rowH, b.h); usedW = Math.max(usedW, x - g + m);
    });
    const usedH = y + rowH + m;
    if (r.auto) { sh.w = r.pow2 ? pow2(Math.ceil(usedW)) : Math.ceil(usedW); sh.h = r.pow2 ? pow2(usedH) : Math.ceil(usedH); }
    else { sh.w = W; if (usedH > sh.h) { sh.h = usedH; toast('高さが足りないため、シートの高さを広げました'); } }
    S.sel.clear(); commit(); fit();
  }
  async function gridLayout() {
    const sh = P.sheet, o = sh.opts;
    if (!sh.items.length) return toast('シートに配置された画像がありません。先に「シートへ配置」してください', true);
    const bs0 = sh.items.map(aabb), mw = Math.ceil(Math.max(...bs0.map((b) => b.w))), mh = Math.ceil(Math.max(...bs0.map((b) => b.h)));
    const r = await X.form('グリッド整列', [
      { type: 'note', text: '画像を同じ大きさのマス目に並べます。アニメーション用のシートに向いています。' },
      { k: 'cols', label: '列の数', type: 'number', value: o.cols, min: 1, max: 256 },
      { k: 'cw', label: 'マスの幅(px)', type: 'number', value: o.cw || 0, min: 0, max: 8192, note: '0 = いちばん大きい画像(' + mw + ')に合わせる' },
      { k: 'ch', label: 'マスの高さ(px)', type: 'number', value: o.ch || 0, min: 0, max: 8192, note: '0 = いちばん大きい画像(' + mh + ')に合わせる' },
      { k: 'align', label: 'マスの中の位置', type: 'select', value: o.align, options: [['tl', '左上'], ['c', '中央'], ['bc', '下の中央(足元をそろえる)']] },
      { k: 'margin', label: '余白(px)', type: 'number', value: sh.margin, min: 0, max: 512 },
      { k: 'gap', label: 'マスの間隔(px)', type: 'number', value: sh.gap, min: 0, max: 512 },
      { k: 'auto', label: 'シートのサイズも自動で決める', type: 'check', value: o.auto },
      { k: 'pow2', label: '幅と高さを2の累乗にする', type: 'check', value: o.pow2 },
    ], { ok: '整列する' });
    if (!r) return;
    sh.margin = r.margin; sh.gap = r.gap; Object.assign(o, { cols: r.cols, cw: r.cw, ch: r.ch, align: r.align, auto: r.auto, pow2: r.pow2 });
    const cw = r.cw || mw, ch = r.ch || mh, m = r.margin, g = r.gap, n = sh.items.length, cols = Math.min(r.cols, n), rows = Math.ceil(n / cols);
    sh.items.forEach((it, i) => {
      const c = i % cols, rw = Math.floor(i / cols), b = aabb(it), px = m + c * (cw + g), py = m + rw * (ch + g);
      const ox = r.align === 'tl' ? 0 : (cw - b.w) / 2, oy = r.align === 'tl' ? 0 : r.align === 'c' ? (ch - b.h) / 2 : ch - b.h;
      setAabbPos(it, px + ox, py + oy);
    });
    const needW = m * 2 + cols * cw + (cols - 1) * g, needH = m * 2 + rows * ch + (rows - 1) * g;
    if (r.auto) { sh.w = r.pow2 ? pow2(needW) : needW; sh.h = r.pow2 ? pow2(needH) : needH; }
    else if (needW > sh.w || needH > sh.h) { sh.w = Math.max(sh.w, needW); sh.h = Math.max(sh.h, needH); toast('シートが小さいため広げました'); }
    S.sel.clear(); commit(); fit();
  }
  function fitSheet() {
    const sh = P.sheet;
    if (!sh.items.length) return toast('シートに配置された画像がありません', true);
    const bs = sh.items.map(aabb), W = Math.ceil(Math.max(...bs.map((b) => b.x + b.w)) + sh.margin), H2 = Math.ceil(Math.max(...bs.map((b) => b.y + b.h)) + sh.margin);
    sh.w = Math.max(1, W); sh.h = Math.max(1, H2); commit(); fit();
  }
  function setSheetSize(w, h) {
    const sh = P.sheet;
    w = Math.round(clamp(w, 1, MAXPX)); h = Math.round(clamp(h, 1, MAXPX));
    if (w === sh.w && h === sh.h) return;
    sh.w = w; sh.h = h; commit();
  }
  function selItems() { return P.sheet.items.filter((i) => S.sel.has(i.id)); }
  function delItems() { const l = selItems(); if (!l.length) return; P.sheet.items = P.sheet.items.filter((i) => !S.sel.has(i.id)); S.sel.clear(); commit(); }
  function dupItems() {
    const l = selItems();
    if (!l.length) return;
    const n = l.map((i) => ({ ...X.clone(i), id: uid('t'), x: i.x + 16, y: i.y + 16 }));
    P.sheet.items.push(...n); S.sel = new Set(n.map((i) => i.id)); commit();
  }
  function orderItems(front) {
    const l = selItems();
    if (!l.length) return;
    const ids = new Set(l.map((i) => i.id)), a = P.sheet.items.filter((i) => !ids.has(i.id)), b = P.sheet.items.filter((i) => ids.has(i.id));
    P.sheet.items = front ? a.concat(b) : b.concat(a); commit();
  }
  function flipItems(hz) { const l = selItems(); if (!l.length) return; l.forEach((i) => { if (hz) i.fx = !i.fx; else i.fy = !i.fy; }); commit(); }
  function rotItems(d) { const l = selItems(); if (!l.length) return; l.forEach((i) => { i.rot = ((Math.round((i.rot + d) * 100) / 100) % 360 + 360) % 360; if (i.rot > 180) i.rot -= 360; }); commit(); }
  function nudge(dx, dy) { const l = selItems(); if (!l.length) return; l.forEach((i) => { i.x += dx; i.y += dy; }); commit(); }
  function alignItems(m) {
    const l = selItems();
    if (!l.length) return toast('先に配置した画像を選んでください', true);
    const bs = l.map(aabb), sh = P.sheet;
    const box = l.length > 1 ? { x0: Math.min(...bs.map((b) => b.x)), y0: Math.min(...bs.map((b) => b.y)), x1: Math.max(...bs.map((b) => b.x + b.w)), y1: Math.max(...bs.map((b) => b.y + b.h)) } : { x0: 0, y0: 0, x1: sh.w, y1: sh.h };
    l.forEach((it, i) => {
      const b = bs[i];
      if (m === 'l') setAabbPos(it, box.x0, b.y); else if (m === 'r') setAabbPos(it, box.x1 - b.w, b.y); else if (m === 'c') setAabbPos(it, (box.x0 + box.x1) / 2 - b.w / 2, b.y);
      else if (m === 't') setAabbPos(it, b.x, box.y0); else if (m === 'b') setAabbPos(it, b.x, box.y1 - b.h); else if (m === 'm') setAabbPos(it, b.x, (box.y0 + box.y1) / 2 - b.h / 2);
    });
    commit();
  }

  /* ============================ 4. 描画 ============================ */
  let raf = 0;
  const draw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (S.ws === 'cut') paintCut(); else if (S.ws === 'sheet') paint(); }); };
  function drawItem(ctx, it) {
    const s = AS(A(it.a));
    if (!s) return;
    const w = s.w * it.sx, h = s.h * it.sy;
    ctx.save();
    ctx.translate(it.x + w / 2, it.y + h / 2);
    ctx.rotate(rad(it.rot));
    if (it.fx || it.fy) ctx.scale(it.fx ? -1 : 1, it.fy ? -1 : 1);
    ctx.drawImage(s.cv, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  function renderSheet(ctx) { const sh = P.sheet; ctx.imageSmoothingEnabled = !!sh.smooth; sh.items.forEach((it) => drawItem(ctx, it)); }
  const cssv = (n, d) => (R.root ? getComputedStyle(R.root).getPropertyValue(n).trim() || d : d);
  function paint() {
    const cv = R.cv; if (!cv || !S.open) return;
    const dpr = global.devicePixelRatio || 1, W = cv.clientWidth, H2 = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H2 * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H2 * dpr); }
    const g = cv.getContext('2d'), sh = P.sheet, z = S.z;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = cssv('--ws', '#dfe4ea'); g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // シートの下地(透明は市松模様)
    const x0 = S.ox, y0 = S.oy, w = sh.w * z, h = sh.h * z;
    g.save();
    g.shadowColor = '#0004'; g.shadowBlur = 10; g.fillStyle = '#fff'; g.fillRect(x0, y0, w, h); g.restore();
    g.save();
    g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    if (sh.bg) { g.fillStyle = sh.bg; g.fillRect(x0, y0, w, h); }
    else {
      const dark = matchMedia('(prefers-color-scheme: dark)').matches, c1 = dark ? '#4a5068' : '#c8ccd4', c2 = dark ? '#33384d' : '#ffffff', cs = Math.max(6, 8 * (z < 1 ? 1 : Math.min(z, 2)));
      g.fillStyle = c2; g.fillRect(x0, y0, w, h); g.fillStyle = c1;
      for (let yy = 0, r = 0; yy < h; yy += cs, r++) for (let xx = (r % 2) * cs; xx < w; xx += cs * 2) g.fillRect(x0 + xx, y0 + yy, Math.min(cs, w - xx), Math.min(cs, h - yy));
    }
    g.restore();
    // 画像(シートの外にはみ出した部分は薄く表示)
    g.save();
    g.translate(x0, y0); g.scale(z, z);
    g.imageSmoothingEnabled = z < 1 ? true : !!sh.smooth;
    g.globalAlpha = 0.35; sh.items.forEach((it) => drawItem(g, it)); g.globalAlpha = 1;
    g.save(); g.beginPath(); g.rect(0, 0, sh.w, sh.h); g.clip(); sh.items.forEach((it) => drawItem(g, it)); g.restore();
    g.restore();
    // グリッド
    if (S.grid && sh.gw > 0 && sh.gh > 0 && sh.gw * z >= 4 && sh.gh * z >= 4) {
      g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.lineWidth = 1; g.strokeStyle = '#855cd655'; g.beginPath();
      for (let x = sh.gw; x < sh.w; x += sh.gw) { const px = Math.round(x0 + x * z) + 0.5; g.moveTo(px, y0); g.lineTo(px, y0 + h); }
      for (let y = sh.gh; y < sh.h; y += sh.gh) { const py = Math.round(y0 + y * z) + 0.5; g.moveTo(x0, py); g.lineTo(x0 + w, py); }
      g.stroke(); g.restore();
    }
    g.strokeStyle = '#855cd6'; g.lineWidth = 1; g.strokeRect(x0 - 0.5, y0 - 0.5, w + 1, h + 1);
    // 余白の目安
    if (sh.margin > 0) { g.save(); g.setLineDash([4, 4]); g.strokeStyle = '#855cd688'; g.strokeRect(x0 + sh.margin * z, y0 + sh.margin * z, (sh.w - sh.margin * 2) * z, (sh.h - sh.margin * 2) * z); g.restore(); }
    // 選択の枠・ハンドル
    const sel = selItems();
    g.lineWidth = 1.5;
    sel.forEach((it) => { const c = corners(it); g.strokeStyle = '#855cd6'; g.beginPath(); c.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.stroke(); });
    if (sel.length === 1) {
      const hs = handles(sel[0]), hr = handleR();
      g.fillStyle = '#fff'; g.strokeStyle = '#855cd6';
      hs.forEach((h1) => { g.beginPath(); if (h1.k === 'rot') { g.arc(h1.x, h1.y, hr * 0.8, 0, 7); } else g.rect(h1.x - hr * 0.7, h1.y - hr * 0.7, hr * 1.4, hr * 1.4); g.fill(); g.stroke(); });
      const rh = hs.find((q) => q.k === 'rot'), tc = hs.find((q) => q.k === 'n');
      g.beginPath(); g.moveTo(tc.x, tc.y); g.lineTo(rh.x, rh.y); g.stroke();
    }
    if (G && G.k === 'band') { g.save(); g.fillStyle = '#855cd622'; g.strokeStyle = '#855cd6'; g.setLineDash([4, 3]); const b = G.band; g.fillRect(b.x, b.y, b.w, b.h); g.strokeRect(b.x, b.y, b.w, b.h); g.restore(); }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  const toScr = (x, y) => [S.ox + x * S.z, S.oy + y * S.z];
  const toWorld = (x, y) => [(x - S.ox) / S.z, (y - S.oy) / S.z];
  // アイテムの4隅(画面座標。回転込み)
  function corners(it) {
    const [w, h] = itemSize(it), cx = it.x + w / 2, cy = it.y + h / 2, t = rad(it.rot), c = Math.cos(t), s = Math.sin(t);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([px, py]) => toScr(cx + px * c - py * s, cy + px * s + py * c));
  }
  const handleR = () => (matchMedia('(pointer:coarse)').matches ? 12 : 7);
  function handles(it) {
    const [w, h] = itemSize(it), cx = it.x + w / 2, cy = it.y + h / 2, t = rad(it.rot), c = Math.cos(t), s = Math.sin(t);
    const P2 = (lx, ly) => toScr(cx + lx * c - ly * s, cy + lx * s + ly * c);
    const list = [['nw', -1, -1], ['n', 0, -1], ['ne', 1, -1], ['e', 1, 0], ['se', 1, 1], ['s', 0, 1], ['sw', -1, 1], ['w', -1, 0]].map(([k, sx, sy]) => { const p = P2((sx * w) / 2, (sy * h) / 2); return { k, sx, sy, x: p[0], y: p[1] }; });
    const n = P2(0, -h / 2), off = handleR() * 3.2, ux = -s, uy = -c; // 上向きの単位ベクトル(画面)
    const len = Math.hypot(ux, uy) || 1;
    list.push({ k: 'rot', x: n[0] + (ux / len) * off, y: n[1] + (uy / len) * off });
    return list;
  }
  function fit() {
    if (!R.cv) return;
    const W = R.cv.clientWidth, H2 = R.cv.clientHeight, sh = contentSize();
    if (W < 10 || H2 < 10) return;
    S.z = clamp(Math.min((W - 48) / sh.w, (H2 - 48) / sh.h), 0.02, 32);
    S.ox = (W - sh.w * S.z) / 2; S.oy = (H2 - sh.h * S.z) / 2;
    syncStatus(); draw();
  }
  function zoomAt(px, py, nz) {
    nz = clamp(nz, 0.02, 64);
    const [wx, wy] = toWorld(px, py);
    S.z = nz; S.ox = px - wx * nz; S.oy = py - wy * nz;
    syncStatus(); draw();
  }

  /* ============================ 5. 入力 ============================ */
  let G = null; // いまのドラッグ操作
  const ptrs = new Map();
  const rel = (e) => { const r = R.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function hitItem(wx, wy) {
    const its = P.sheet.items;
    for (let i = its.length - 1; i >= 0; i--) {
      const it = its[i], [w, h] = itemSize(it);
      if (!w) continue;
      const cx = it.x + w / 2, cy = it.y + h / 2, t = -rad(it.rot), dx = wx - cx, dy = wy - cy, lx = dx * Math.cos(t) - dy * Math.sin(t), ly = dx * Math.sin(t) + dy * Math.cos(t);
      if (Math.abs(lx) <= w / 2 && Math.abs(ly) <= h / 2) return it;
    }
    return null;
  }
  function hitHandle(px, py) {
    const sel = selItems();
    if (sel.length !== 1) return null;
    const hr = handleR() + 5;
    return handles(sel[0]).find((h) => Math.hypot(h.x - px, h.y - py) <= hr) || null;
  }
  const snapV = (v) => (S.snap && P.sheet.gw > 0 ? Math.round(v / P.sheet.gw) * P.sheet.gw : v);
  const snapY = (v) => (S.snap && P.sheet.gh > 0 ? Math.round(v / P.sheet.gh) * P.sheet.gh : v);
  function onDown(e) {
    R.cv.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { beginPinch(); return; }
    if (ptrs.size > 2) return;
    const [px, py] = rel(e), [wx, wy] = toWorld(px, py);
    if (e.button === 1 || (S.ws === 'cut' ? S.cutTool === 'hand' : S.tool === 'hand') || S.space) { G = { k: 'pan', px, py, ox: S.ox, oy: S.oy }; return; }
    if (e.button === 2) return;
    if (S.ws === 'cut') return cutDown(e, px, py, wx, wy);
    const h = hitHandle(px, py);
    if (h) {
      const it = selItems()[0], [w, hh] = itemSize(it);
      G = { k: h.k === 'rot' ? 'rot' : 'scale', h, it, w0: w, h0: hh, cx: it.x + w / 2, cy: it.y + hh / 2, rot0: it.rot, moved: false };
      return;
    }
    const it = hitItem(wx, wy), add = e.shiftKey || e.ctrlKey || e.metaKey || S.multi;
    if (it) {
      let toggleOff = false;
      if (add) { if (S.sel.has(it.id)) toggleOff = true; else S.sel.add(it.id); }
      else if (!S.sel.has(it.id)) S.sel = new Set([it.id]);
      G = { k: 'move', wx, wy, start: selItems().map((i) => [i, i.x, i.y]), moved: false, toggleOff, id: it.id };
    } else {
      if (!add) S.sel.clear();
      G = { k: 'band', px, py, band: { x: px, y: py, w: 0, h: 0 }, add };
    }
    syncPanel(); draw();
  }
  function onMove(e) {
    const p0 = ptrs.get(e.pointerId);
    if (p0) { p0.x = e.clientX; p0.y = e.clientY; }
    if (ptrs.size >= 2 && PI) { doPinch(); return; }
    const [px, py] = rel(e), [wx, wy] = toWorld(px, py);
    R.pos = [Math.round(wx), Math.round(wy)];
    if (!G) { syncStatus(); return; }
    if (G.k === 'pan') { S.ox = G.ox + px - G.px; S.oy = G.oy + py - G.py; draw(); return; }
    if (S.ws === 'cut') return cutMove(e, px, py, wx, wy);
    if (G.k === 'move') {
      const dx = wx - G.wx, dy = wy - G.wy;
      if (!G.moved && Math.hypot(dx, dy) * S.z < 3) return;
      G.moved = true;
      G.start.forEach(([it, x, y]) => { it.x = x + dx; it.y = y + dy; });
      if (S.snap) { const [it, x, y] = G.start[0], nx = snapV(x + dx), ny = snapY(y + dy), ddx = nx - it.x, ddy = ny - it.y; G.start.forEach(([i]) => { i.x += ddx; i.y += ddy; }); }
      draw(); syncPanel(true); return;
    }
    if (G.k === 'band') {
      const b = G.band; b.x = Math.min(G.px, px); b.y = Math.min(G.py, py); b.w = Math.abs(px - G.px); b.h = Math.abs(py - G.py);
      const ids = new Set(G.add ? S.sel : []);
      P.sheet.items.forEach((it) => { const c = corners(it), xs = c.map((q) => q[0]), ys = c.map((q) => q[1]); if (Math.max(...xs) >= b.x && Math.min(...xs) <= b.x + b.w && Math.max(...ys) >= b.y && Math.min(...ys) <= b.y + b.h) ids.add(it.id); });
      S.sel = ids; draw(); return;
    }
    if (G.k === 'rot') {
      const it = G.it, a = (Math.atan2(wy - G.cy, wx - G.cx) * 180) / Math.PI + 90;
      let r = a;
      if (e.shiftKey || S.snap) r = Math.round(a / 15) * 15;
      it.rot = ((Math.round(r * 100) / 100) % 360 + 360) % 360; if (it.rot > 180) it.rot -= 360;
      G.moved = true; draw(); syncPanel(true); return;
    }
    if (G.k === 'scale') {
      const it = G.it, h = G.h, t = -rad(G.rot0), dx = wx - G.cx, dy = wy - G.cy;
      const lx = dx * Math.cos(t) - dy * Math.sin(t), ly = dx * Math.sin(t) + dy * Math.cos(t); // 中心基準の、回転を戻した座標
      const s0 = AS(A(it.a));
      let nw = G.w0, nh = G.h0, ncx = 0, ncy = 0; // 新しい幅・高さ・中心(中心基準のローカル座標)
      const fx = h.sx !== 0, fy = h.sy !== 0;
      if (fx) { const fixed = (-h.sx * G.w0) / 2; nw = Math.max(1, (lx - fixed) * h.sx); ncx = fixed + (h.sx * nw) / 2; }
      if (fy) { const fixed = (-h.sy * G.h0) / 2; nh = Math.max(1, (ly - fixed) * h.sy); ncy = fixed + (h.sy * nh) / 2; }
      if (fx && fy && !(e.altKey)) { // 角: 縦横比を保つ(Altで自由に)
        const k = Math.max(nw / G.w0, nh / G.h0);
        nw = G.w0 * k; nh = G.h0 * k;
        ncx = (-h.sx * G.w0) / 2 + (h.sx * nw) / 2; ncy = (-h.sy * G.h0) / 2 + (h.sy * nh) / 2;
      }
      const c = Math.cos(rad(G.rot0)), s = Math.sin(rad(G.rot0)), cx = G.cx + ncx * c - ncy * s, cy = G.cy + ncx * s + ncy * c;
      it.sx = nw / s0.w; it.sy = nh / s0.h; it.x = cx - nw / 2; it.y = cy - nh / 2;
      G.moved = true; draw(); syncPanel(true); return;
    }
  }
  function onUp(e) {
    ptrs.delete(e.pointerId);
    if (PI && ptrs.size < 2) PI = null;
    if (!G) return;
    const g = G;
    if (ptrs.size === 0) G = null;
    else return;
    if (S.ws === 'cut') { cutUp(g); draw(); return; }
    if (g.k === 'move') {
      if (!g.moved && g.toggleOff) S.sel.delete(g.id);
      if (g.moved) commit();
    } else if (g.k === 'rot' || g.k === 'scale') { if (g.moved) commit(); }
    syncPanel(); draw();
  }
  let PI = null;
  function beginPinch() {
    G = null;
    const a = [...ptrs.values()], r = R.cv.getBoundingClientRect();
    const cx = (a[0].x + a[1].x) / 2 - r.left, cy = (a[0].y + a[1].y) / 2 - r.top;
    PI = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1, z: S.z, wx: toWorld(cx, cy)[0], wy: toWorld(cx, cy)[1] };
  }
  function doPinch() {
    const a = [...ptrs.values()], r = R.cv.getBoundingClientRect();
    const cx = (a[0].x + a[1].x) / 2 - r.left, cy = (a[0].y + a[1].y) / 2 - r.top, d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
    S.z = clamp(PI.z * (d / PI.d), 0.02, 64);
    S.ox = cx - PI.wx * S.z; S.oy = cy - PI.wy * S.z;
    syncStatus(); draw();
  }
  function onWheel(e) {
    e.preventDefault();
    const [px, py] = rel(e);
    if (e.ctrlKey || e.metaKey || !e.shiftKey) zoomAt(px, py, S.z * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)));
    else { S.ox -= e.deltaY; draw(); }
  }
  function onKey(e) {
    if (S.ws !== 'sheet') return wsKey(e);
    const k = e.key, mod = e.ctrlKey || e.metaKey;
    if (k === ' ') { S.space = true; e.preventDefault(); return; }
    if (mod && !e.shiftKey && (k === 'z' || k === 'Z')) { e.preventDefault(); undo(); }
    else if (mod && (k === 'y' || k === 'Y' || (e.shiftKey && (k === 'z' || k === 'Z')))) { e.preventDefault(); redo(); }
    else if (mod && (k === 'd' || k === 'D')) { e.preventDefault(); dupItems(); }
    else if (mod && (k === 'a' || k === 'A')) { e.preventDefault(); S.sel = new Set(P.sheet.items.map((i) => i.id)); syncPanel(); draw(); }
    else if (mod && (k === 's' || k === 'S')) { e.preventDefault(); saveProject(); }
    else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); delItems(); }
    else if (k === 'Escape') { S.sel.clear(); syncPanel(); draw(); }
    else if (k.startsWith('Arrow')) { e.preventDefault(); const d = e.shiftKey ? 10 : 1; nudge(k === 'ArrowLeft' ? -d : k === 'ArrowRight' ? d : 0, k === 'ArrowUp' ? -d : k === 'ArrowDown' ? d : 0); }
    else if (!mod && (k === '+' || k === '=')) zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z * 1.25);
    else if (!mod && (k === '-' || k === '_')) zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z / 1.25);
    else if (!mod && (k === '0' || k === 'f' || k === 'F')) fit();
    else if (!mod && (k === 'g' || k === 'G')) { S.grid = !S.grid; syncPanel(); draw(); }
  }

  /* ============================ 6. 画面(DOM) ============================ */
  const CSS = `#sse{z-index:77}
#sse .esx-side.l{width:244px}
#sse .sse-al{flex:1 1 140px;min-height:110px;display:flex;flex-direction:column}
#sse .sse-prev{height:120px;border:1px solid var(--bd);border-radius:8px;position:relative;overflow:hidden;flex:none}
#sse .sse-prev canvas{position:absolute;inset:0;width:100%;height:100%}
#sse .esx-li input[type=checkbox]{width:18px;height:18px;flex:none}
#sse .sse-btns{display:flex;flex-wrap:wrap;gap:4px}
#sse .sse-fields{display:grid;grid-template-columns:1fr 1fr;gap:4px 8px}
#sse .sse-fields label{display:flex;align-items:center;gap:4px;white-space:nowrap}
#sse .sse-fields label>span{flex:none;color:var(--dim);font-size:12px;min-width:2.2em}
#sse .sse-fields input[type=number]{width:100%;min-width:0}
#sse .esx-empty{padding:18px 10px;text-align:center;color:var(--dim);line-height:1.6}`;
  function build() {
    if (S.built) return;
    S.built = true;
    const st = document.createElement('style'); st.textContent = CSS + WS_CSS; document.head.append(st);
    const root = el('div', 'esx-root'); root.id = 'sse'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'スプライトシートエディター');
    R.root = root;
    X.isolate(root, onKey);
    root.addEventListener('keyup', (e) => { if (e.key === ' ') S.space = false; });
    // ヘッダー
    const head = el('div', 'esx-head'), h1 = el('h1'); h1.textContent = 'スプライトシートエディター';
    head.append(h1);
    if (global.PaintNav) head.append(global.PaintNav.make('sprite', ''));
    const sp = el('span', 'esx-sp');
    R.undo = X.btn('undo', '元に戻す(Ctrl+Z)', { on: undo }); R.redo = X.btn('redo', 'やり直し(Ctrl+Y)', { on: redo });
    R.save = X.btn('save', 'プロジェクトを保存(JSON)(Ctrl+S)', { on: saveProject }); R.load = X.btn('load', 'プロジェクトを読み込む', { on: () => R.pf.click() });
    R.pf = el('input'); R.pf.type = 'file'; R.pf.accept = '.json,application/json'; R.pf.hidden = true; R.pf.onchange = async () => { const f = R.pf.files[0]; R.pf.value = ''; if (f) loadProject(f); };
    R.png = X.btn('png', 'シートをPNGで書き出し', { label: 'PNG', on: exportPng });
    R.new = X.btn('plus', '新しいプロジェクト', { on: newProj });
    R.help = X.btn('help', '使い方・実装状況', { on: help });
    head.append(sp, R.undo, R.redo, R.new, R.save, R.load, R.pf, R.png, R.help);
    // ツールバー
    const bar = el('div', 'esx-bar');
    R.segL = X.btn('image', '素材パネルの表示切替', { label: '素材', cls: 'esx-seg', on: () => togglePanel('l') });
    R.tSel = X.btn('select', '選択・移動ツール', { on: () => setTool('sel') }); R.tHand = X.btn('hand', '手のひらツール(画面の移動)。Spaceを押しながらドラッグでも移動できます', { on: () => setTool('hand') });
    R.tMulti = X.btn('multi', '複数選択モード(タッチ用): タップで追加/解除', { on: () => { S.multi = !S.multi; syncPanel(); } });
    R.zi = X.btn('zoomin', '拡大', { on: () => zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z * 1.25) }); R.zo = X.btn('zoomout', '縮小', { on: () => zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z / 1.25) });
    R.zf = X.btn('fit', '全体を表示(0キー)', { on: fit }); R.z1 = X.btn('', '等倍(100%)', { label: '100%', on: () => zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, 1) });
    R.tGrid = X.btn('grid', 'グリッドの表示切替(Gキー)', { on: () => { S.grid = !S.grid; syncPanel(); draw(); } });
    R.tSnap = X.btn('', 'グリッドにスナップ(移動時にグリッドへ吸着)', { label: 'スナップ', on: () => { S.snap = !S.snap; syncPanel(); } });
    R.segR = X.btn('layers', '設定パネルの表示切替', { label: '設定', cls: 'esx-seg', on: () => togglePanel('r') });
    const g = (...c) => { const s = el('span', 'esx-grp'); s.append(...c); return s; }, sep = () => el('span', 'esx-sep');
    R.tabs = makeTabs(); R.gSheet = g(R.tSel, R.tHand, R.tMulti); R.gCut = makeCutTools(g); R.gView = g(R.zo, R.zi, R.zf, R.z1); R.gGrid = g(R.tGrid, R.tSnap); R.sepGrid = sep();
    bar.append(R.segL, R.tabs, sep(), R.gSheet, R.gCut, sep(), R.gView, R.sepGrid, R.gGrid, el('span', 'esx-sp'), R.segR);
    bar.lastChild.style.flex = '1'; bar.lastChild.style.display = 'none';
    // 本体
    const body = el('div', 'esx-body');
    R.left = el('div', 'esx-side l'); R.right = el('div', 'esx-side r');
    buildLeft(); buildRight(); wrapRight(); buildCutPanel(); buildAnimPanel();
    const main = el('div', 'esx-main'), cvw = el('div', 'esx-cvw'), cv = el('canvas');
    R.cv = cv; R.cvw = cvw; cvw.append(cv); R.stat = el('div', 'esx-stat'); R.animMain = buildAnimMain(); main.append(cvw, R.animMain, R.stat);
    body.append(R.left, main, R.right);
    root.append(head, bar, body);
    document.body.append(root);
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerup', onUp); cv.addEventListener('pointercancel', onUp);
    cv.addEventListener('wheel', onWheel, { passive: false });
    new ResizeObserver(() => { draw(); }).observe(cvw);
    // ファイルのドロップ・貼り付け
    root.addEventListener('drop', (e) => { const fs = [...(e.dataTransfer && e.dataTransfer.files || [])]; if (!fs.length) return; const pj = fs.find((f) => /\.json$/i.test(f.name)); if (pj && fs.length === 1) loadProject(pj); else importFiles(fs); });
    root.addEventListener('paste', (e) => { const fs = [...(e.clipboardData && e.clipboardData.files || [])]; if (fs.length) { e.preventDefault(); importFiles(fs); } });
    matchMedia('(prefers-color-scheme: dark)').addEventListener && matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
    syncUndo();
  }
  function togglePanel(w) {
    const p = w === 'l' ? R.left : R.right, o = w === 'l' ? R.right : R.left;
    const narrow = matchMedia('(max-width:860px)').matches;
    if (!narrow) return;
    p.hidden = !p.hidden; if (!p.hidden) o.hidden = true;
  }
  function setTool(t) { S.tool = t; syncPanel(); }
  function buildLeft() {
    const L = R.left;
    const ph = el('div', 'esx-ph'); ph.append(el('span', '', '素材'), el('span', 'esx-sp'));
    R.aImp = X.btn('imp', '画像を読み込む(PNG・JPEG・WebP・GIF・SVG。複数まとめて選べます。ドラッグ&ドロップ・貼り付けも可)', { cls: 'sm', on: () => R.af.click() });
    R.af = el('input'); R.af.type = 'file'; R.af.accept = 'image/*,.svg'; R.af.multiple = true; R.af.hidden = true; R.af.onchange = () => { const f = [...R.af.files]; R.af.value = ''; importFiles(f); };
    R.aCos = X.btn('recv', 'コスチュームエディターのコスチュームを素材として取り込む', { cls: 'sm', on: fromCostumes });
    ph.append(R.aImp, R.aCos, R.af);
    R.alist = el('div', 'esx-pb esx-scroll sse-al');
    const tb = el('div', 'esx-pb'); tb.style.flex = 'none'; tb.style.paddingTop = '0';
    const bt = el('div', 'sse-btns');
    bt.append(X.btn('dup', '選んだ素材を複製', { cls: 'sm', on: dupAssets }), X.btn('del', '選んだ素材を削除', { cls: 'sm dng', on: delAssets }), X.btn('ren', '名前を変更(行のダブルクリックでも可)', { cls: 'sm', on: () => renameAsset() }), X.btn('up', '1つ上へ', { cls: 'sm', on: () => moveAssets(-1) }), X.btn('down', '1つ下へ', { cls: 'sm', on: () => moveAssets(1) }));
    R.toSheet = X.btn('sheet', '選んだ素材をシートに配置します(空いている場所へ)', { label: 'シートへ配置', cls: 'pri', on: () => addToSheet(selAssets()) });
    R.selAll = X.btn('check', '素材をすべて選ぶ', { cls: 'sm', label: '全選択', on: () => { S.asel = new Set(P.assets.map((a) => a.id)); refreshAssets(); } });
    bt.append(R.selAll);
    tb.append(bt, R.toSheet);
    const ph2 = el('div', 'esx-ph', '<span>プレビュー</span>');
    const pb = el('div', 'esx-pb'); pb.style.flex = 'none';
    const pv = el('div', 'sse-prev esx-chk'); R.pcv = el('canvas'); pv.append(R.pcv); R.pinfo = el('div', 'esx-note'); pb.append(pv, R.pinfo);
    const ph3 = el('div', 'esx-ph', '<span>画像編集(選んだ素材すべてに適用)</span>');
    const eb = el('div', 'esx-pb'); eb.style.flex = 'none';
    const be = el('div', 'sse-btns');
    be.append(X.btn('flipH', '左右反転', { cls: 'sm', on: () => flipAsset(true) }), X.btn('flipV', '上下反転', { cls: 'sm', on: () => flipAsset(false) }), X.btn('rotL', '左に90°回転', { cls: 'sm', on: () => rotAsset(false) }), X.btn('rotR', '右に90°回転', { cls: 'sm', on: () => rotAsset(true) }),
      X.btn('trim', '透明な余白を取り除く', { cls: 'sm', label: '余白除去', on: trimAsset }), X.btn('size', 'リサイズ(倍率)', { cls: 'sm', label: 'リサイズ', on: resizeAsset }), X.btn('eraser', '指定した色を透明にする', { cls: 'sm', label: '色を透明に', on: keyColorAsset }));
    eb.append(be);
    L.append(ph, R.alist, tb, ph2, pb, ph3, eb);
    L.style.overflow = 'auto';
    R.alist.style.flex = '1 1 160px';
  }
  function fld(label, type, extra) { const l = el('label'), s = el('span'); s.textContent = label; const i = el('input', 'esx-in'); i.type = type || 'number'; if (extra) Object.assign(i, extra); l.append(s, i); return [l, i]; }
  function buildRight() {
    const Rg = R.right;
    // シート
    const p1 = el('div', 'esx-ph', '<span>シート</span>'), b1 = el('div', 'esx-pb'); b1.style.flex = 'none';
    const f1 = el('div', 'sse-fields');
    let a;
    [a, R.sw] = fld('幅', 'number', { min: 1, max: MAXPX, step: 1 }); const aw = a;
    [a, R.sh] = fld('高さ', 'number', { min: 1, max: MAXPX, step: 1 }); const ah = a;
    [a, R.sm] = fld('余白', 'number', { min: 0, max: 512, step: 1 }); const am = a;
    [a, R.sg] = fld('間隔', 'number', { min: 0, max: 512, step: 1 }); const ag = a;
    f1.append(aw, ah, am, ag);
    const chg = (fn) => () => { fn(); };
    R.sw.onchange = chg(() => setSheetSize(num(R.sw.value, P.sheet.w), P.sheet.h)); R.sh.onchange = chg(() => setSheetSize(P.sheet.w, num(R.sh.value, P.sheet.h)));
    R.sm.onchange = chg(() => { P.sheet.margin = clamp(Math.round(num(R.sm.value, 0)), 0, 512); commit(); }); R.sg.onchange = chg(() => { P.sheet.gap = clamp(Math.round(num(R.sg.value, 0)), 0, 512); commit(); });
    const bgr = el('div', 'esx-row'), bgl = el('label', 'esx-lb', '<span>背景</span>'); R.bgs = el('select', 'esx-in'); [['', '透明'], ['c', '色']].forEach(([v, t]) => { const o = el('option'); o.value = v; o.textContent = t; R.bgs.append(o); });
    R.bgc = X.swatch('#ffffff', 'シートの背景色', (v) => { P.sheet.bg = v; commit(); });
    R.bgs.onchange = () => { P.sheet.bg = R.bgs.value ? R.bgc.dataset.v : ''; commit(); };
    bgl.append(R.bgs, R.bgc); bgr.append(bgl);
    const smr = el('label', 'esx-lb'); R.smc = el('input'); R.smc.type = 'checkbox'; R.smc.onchange = () => { P.sheet.smooth = R.smc.checked; commit(); };
    const sms = el('span'); sms.textContent = 'なめらかに拡大縮小(OFFはドット絵向き)'; sms.style.color = 'var(--tx)'; smr.append(R.smc, sms);
    const fb = el('div', 'sse-btns'); fb.append(X.btn('fit', 'すべての画像が入る最小のサイズにします(余白を含む)', { cls: 'sm', label: '内容に合わせる', on: fitSheet }));
    b1.append(f1, bgr, smr, fb);
    // グリッド
    const p2 = el('div', 'esx-ph', '<span>グリッド</span>'), b2 = el('div', 'esx-pb'); b2.style.flex = 'none';
    const f2 = el('div', 'sse-fields'); let a2;
    [a2, R.gw] = fld('幅', 'number', { min: 1, max: 4096, step: 1 }); const gw = a2; [a2, R.gh] = fld('高さ', 'number', { min: 1, max: 4096, step: 1 }); const gh = a2; f2.append(gw, gh);
    R.gw.onchange = () => { P.sheet.gw = clamp(Math.round(num(R.gw.value, 32)), 1, 4096); commit(); }; R.gh.onchange = () => { P.sheet.gh = clamp(Math.round(num(R.gh.value, 32)), 1, 4096); commit(); };
    const gb = el('div', 'sse-btns'); R.gShow = X.btn('grid', 'グリッドの表示切替', { cls: 'sm', label: '表示', on: () => { S.grid = !S.grid; syncPanel(); draw(); } }); R.gSnap = X.btn('', '移動時にグリッドへ吸着', { cls: 'sm', label: 'スナップ', on: () => { S.snap = !S.snap; syncPanel(); } });
    gb.append(R.gShow, R.gSnap); b2.append(f2, gb);
    // 配置
    const p3 = el('div', 'esx-ph', '<span>配置</span>'), b3 = el('div', 'esx-pb'); b3.style.flex = 'none';
    const lb = el('div', 'sse-btns'); lb.append(X.btn('auto', '画像を隙間なく詰めて並べます', { cls: 'sm', label: '自動整列…', on: autoLayout }), X.btn('grid', '同じ大きさのマス目に並べます', { cls: 'sm', label: 'グリッド整列…', on: gridLayout }));
    b3.append(lb);
    // 選択中
    const p4 = el('div', 'esx-ph', '<span>選択中の画像</span>'), b4 = el('div', 'esx-pb'); b4.style.flex = 'none'; R.selBox = b4;
    R.selInfo = el('div', 'esx-note');
    const f4 = el('div', 'sse-fields'); R.sf = {};
    [['x', 'X', 'any'], ['y', 'Y', 'any'], ['w', '幅', 'any'], ['h', '高さ', 'any'], ['pct', '拡大%', 'any'], ['rot', '角度', 'any']].forEach(([k, lbl, step]) => { const [l, i] = fld(lbl, 'number', { step }); R.sf[k] = i; f4.append(l); i.onchange = () => applyField(k); });
    R.kr = el('label', 'esx-lb'); R.krc = el('input'); R.krc.type = 'checkbox'; R.krc.checked = true; const krs = el('span'); krs.textContent = '縦横比を保つ'; krs.style.color = 'var(--tx)'; R.kr.append(R.krc, krs);
    const ob = el('div', 'sse-btns');
    ob.append(X.btn('flipH', '配置した画像を左右反転', { cls: 'sm', on: () => flipItems(true) }), X.btn('flipV', '配置した画像を上下反転', { cls: 'sm', on: () => flipItems(false) }), X.btn('rotL', '左に90°', { cls: 'sm', on: () => rotItems(-90) }), X.btn('rotR', '右に90°', { cls: 'sm', on: () => rotItems(90) }),
      X.btn('front', '前面へ', { cls: 'sm', on: () => orderItems(true) }), X.btn('back', '背面へ', { cls: 'sm', on: () => orderItems(false) }), X.btn('dup', '複製(Ctrl+D)', { cls: 'sm', on: dupItems }), X.btn('del', 'シートから外す(Delete)', { cls: 'sm dng', on: delItems }));
    const ab = el('div', 'sse-btns');
    [['alignL', 'l', '左揃え'], ['alignC', 'c', '左右中央'], ['alignR', 'r', '右揃え'], ['alignT', 't', '上揃え'], ['alignM', 'm', '上下中央'], ['alignB', 'b', '下揃え']].forEach(([i, m, t]) => ab.append(X.btn(i, t + '(1つ選んだときはシートの端、複数のときは選んだ画像どうし)', { cls: 'sm', on: () => alignItems(m) })));
    b4.append(R.selInfo, f4, R.kr, ob, ab);
    Rg.append(p1, b1, p2, b2, p3, b3, p4, b4);
    Rg.style.overflow = 'auto';
  }
  function applyField(k) {
    const l = selItems();
    if (!l.length) return;
    const v = num(R.sf[k].value, null);
    if (v == null) return syncPanel();
    if (l.length > 1 && (k === 'x' || k === 'y' || k === 'w' || k === 'h')) return syncPanel();
    for (const it of l) {
      const s = AS(A(it.a));
      if (!s) continue;
      const w = s.w * it.sx, h = s.h * it.sy, cx = it.x + w / 2, cy = it.y + h / 2;
      if (k === 'x') it.x = v; else if (k === 'y') it.y = v;
      else if (k === 'rot') it.rot = ((v % 360) + 360) % 360 > 180 ? (((v % 360) + 360) % 360) - 360 : ((v % 360) + 360) % 360;
      else {
        let nsx = it.sx, nsy = it.sy;
        if (k === 'pct') { nsx = nsy = Math.max(0.001, v / 100); }
        else if (k === 'w') { nsx = Math.max(1, v) / s.w; if (R.krc.checked) nsy = nsx * (it.sy / it.sx); }
        else if (k === 'h') { nsy = Math.max(1, v) / s.h; if (R.krc.checked) nsx = nsy * (it.sx / it.sy); }
        it.sx = nsx; it.sy = nsy;
        const w2 = s.w * it.sx, h2 = s.h * it.sy; it.x = cx - w2 / 2; it.y = cy - h2 / 2; // 中心を保ったまま大きさを変える
      }
    }
    commit();
  }
  function refreshAssets() {
    const box = R.alist;
    if (!box) return;
    box.innerHTML = '';
    if (!P.assets.length) {
      const e = el('div', 'esx-empty', '素材がありません。<br>上の「読み込む」ボタン、または画像をここへドラッグ&ドロップ(貼り付けも可)してください。'); box.append(e);
    }
    P.assets.forEach((a) => {
      const s = AS(a), row = el('div', 'esx-li' + (S.asel.has(a.id) ? ' on' : '')), cb = el('input'); cb.type = 'checkbox'; cb.checked = S.asel.has(a.id); cb.title = '選択に追加/解除'; cb.setAttribute('aria-label', a.name + 'を選択');
      const th = el('canvas', 'esx-chk'); th.width = 40; th.height = 40;
      if (s) { const x = th.getContext('2d'), k = Math.min(40 / s.w, 40 / s.h, 1e9) * (s.w < 40 && s.h < 40 ? 1 : 1); x.imageSmoothingEnabled = s.w * k < s.w; const kk = Math.min(40 / s.w, 40 / s.h); x.drawImage(s.cv, (40 - s.w * kk) / 2, (40 - s.h * kk) / 2, s.w * kk, s.h * kk); }
      const nm = el('div', 'nm'); nm.textContent = a.name; const sm = el('small'); sm.textContent = s ? s.w + '×' + s.h : ''; nm.append(sm);
      const used = P.sheet.items.filter((i) => i.a === a.id).length;
      if (used) { const u = el('small'); u.textContent = 'シート上 ' + used + '個'; nm.append(u); }
      row.append(cb, th, nm);
      cb.onclick = (e) => { e.stopPropagation(); if (cb.checked) S.asel.add(a.id); else S.asel.delete(a.id); S.aact = a.id; refreshAssets(); };
      row.onclick = () => { S.asel = new Set([a.id]); S.aact = a.id; refreshAssets(); };
      row.ondblclick = () => renameAsset(a);
      box.append(row);
    });
    drawPreview();
  }
  function drawPreview() {
    const c = R.pcv; if (!c) return;
    const r = c.parentElement.getBoundingClientRect(), dpr = global.devicePixelRatio || 1, W = Math.max(40, Math.round(r.width)), H2 = Math.max(40, Math.round(r.height));
    c.width = W * dpr; c.height = H2 * dpr;
    const x = c.getContext('2d'), a = A(S.aact), s = AS(a);
    x.clearRect(0, 0, c.width, c.height);
    if (!s) { R.pinfo.textContent = '素材を選ぶと、ここにプレビューが出ます'; return; }
    const k = Math.min((W - 8) / s.w, (H2 - 8) / s.h), kk = k >= 1 ? Math.max(1, Math.floor(k)) : k;
    x.imageSmoothingEnabled = k < 1; x.drawImage(s.cv, ((W - s.w * kk) / 2) * dpr, ((H2 - s.h * kk) / 2) * dpr, s.w * kk * dpr, s.h * kk * dpr);
    R.pinfo.textContent = a.name + '(' + s.w + '×' + s.h + ' px)';
  }
  function syncPanel(live) {
    if (!R.sw) return;
    syncWs();
    const sh = P.sheet, set = (i, v) => { if (document.activeElement !== i) i.value = v; };
    set(R.sw, sh.w); set(R.sh, sh.h); set(R.sm, sh.margin); set(R.sg, sh.gap); set(R.gw, sh.gw); set(R.gh, sh.gh);
    if (document.activeElement !== R.bgs) R.bgs.value = sh.bg ? 'c' : '';
    if (sh.bg) R.bgc.setValue(sh.bg);
    R.bgc.style.display = sh.bg ? '' : 'none';
    R.smc.checked = !!sh.smooth;
    R.tSel.classList.toggle('on', S.tool === 'sel'); R.tHand.classList.toggle('on', S.tool === 'hand'); R.tMulti.classList.toggle('on', S.multi);
    R.tGrid.classList.toggle('on', S.grid); R.gShow.classList.toggle('on', S.grid); R.tSnap.classList.toggle('on', S.snap); R.gSnap.classList.toggle('on', S.snap);
    R.cv && (R.cv.style.cursor = S.tool === 'hand' ? 'grab' : 'default');
    const l = selItems();
    Object.values(R.sf).forEach((i) => { i.disabled = !l.length; });
    if (!l.length) { R.selInfo.textContent = '画像を選ぶと、ここで位置・大きさ・角度を数値で変えられます(キャンバスで画像をタップ/クリック)'; Object.values(R.sf).forEach((i) => { if (document.activeElement !== i) i.value = ''; }); }
    else {
      const it = l[0], s = AS(A(it.a)), multi = l.length > 1;
      R.selInfo.textContent = multi ? l.length + '個を選択中(位置・幅・高さは1つ選んだときだけ変えられます)' : (A(it.a) ? A(it.a).name : '') + (s ? '(元 ' + s.w + '×' + s.h + ')' : '');
      ['x', 'y', 'w', 'h'].forEach((k) => { R.sf[k].disabled = multi; });
      const [w, h] = itemSize(it);
      set(R.sf.x, multi ? '' : round(it.x)); set(R.sf.y, multi ? '' : round(it.y)); set(R.sf.w, multi ? '' : round(w)); set(R.sf.h, multi ? '' : round(h));
      set(R.sf.pct, multi ? '' : round(it.sx * 100)); set(R.sf.rot, multi ? '' : round(it.rot));
    }
    syncStatus();
  }
  function syncStatus() {
    if (!R.stat) return;
    if (S.ws === 'cut') { const a = A(S.aact), s = AS(a); R.stat.textContent = s ? '切り出し: ' + a.name + '(' + s.w + '×' + s.h + ' px) ・ 切り出し ' + curCuts().length + '個' + (S.cutSel.size ? '(選択 ' + S.cutSel.size + ')' : '') + ' ・ 倍率 ' + Math.round(S.z * 100) + '%' + (R.pos ? ' ・ 座標 ' + R.pos[0] + ', ' + R.pos[1] : '') + (S.dirty ? ' ・ 未保存の変更あり' : '') : '素材を選んでください'; return; }
    if (S.ws === 'anim') { const an = curAnim(); R.stat.textContent = 'アニメーション: ' + (an ? an.name + '(' + an.frames.length + 'フレーム・' + an.fps + ' FPS' + (an.loop ? '・ループ' : '') + ')' : 'なし') + (S.dirty ? ' ・ 未保存の変更あり' : ''); return; }
    const sh = P.sheet, bs = sh.items.map(aabb), out = bs.filter((b) => b.x < -0.5 || b.y < -0.5 || b.x + b.w > sh.w + 0.5 || b.y + b.h > sh.h + 0.5).length;
    R.stat.textContent = 'シート ' + sh.w + '×' + sh.h + ' px ・ 配置 ' + sh.items.length + '個' + (out ? '(はみ出し ' + out + '個)' : '') + ' ・ 倍率 ' + Math.round(S.z * 100) + '%' + (R.pos ? ' ・ 座標 ' + R.pos[0] + ', ' + R.pos[1] : '') + (S.dirty ? ' ・ 未保存の変更あり' : '');
  }
  function refreshAll() { refreshAssets(); syncPanel(); refreshCut(); refreshAnim(); draw(); }
  function help() {
    const d = el('div', 'esx-help');
    const rows = [['ドラッグ', '画像の移動(複数選択もまとめて移動)'], ['角のハンドル', '大きさを変更(縦横比を保つ。Altで自由に)'], ['辺のハンドル', '幅または高さだけ変更'], ['丸いハンドル', '回転(Shift またはスナップONで15°ずつ)'], ['空白をドラッグ', '範囲選択(Shiftで追加)'], ['ホイール / ピンチ', '拡大縮小'], ['Space+ドラッグ / 手のひら', '画面の移動'], ['矢印キー', '1px移動(Shiftで10px)'], ['Delete', '選んだ画像をシートから外す'], ['Ctrl+Z / Ctrl+Y', '元に戻す / やり直し'], ['Ctrl+D / Ctrl+A / Ctrl+S', '複製 / すべて選択 / 保存'], ['0・+・-・G', '全体表示・拡大・縮小・グリッド表示'], ['(切り出し) R / V / H', '範囲選択 / 選択・調整 / 手のひら'], ['(アニメーション) Space', '再生 / 停止'], ['(アニメーション) ← →', 'フレームを選ぶ']];
    d.innerHTML = '<h4>操作</h4><table>' + rows.map(([a, b]) => '<tr><td>' + esc(a) + '</td><td>' + esc(b) + '</td></tr>').join('') + '</table><h4>実装状況</h4><table>' + FEATURES.map((f) => '<tr><td>' + (f.done ? '✔ 済' : '… 予定') + '</td><td>Phase ' + f.phase + ': ' + esc(f.name) + '</td></tr>').join('') + '</table>';
    X.dlg({ title: 'スプライトシートエディターの使い方', body: d, wide: true, buttons: [{ t: '閉じる', v: true, pri: 1 }], esc: true });
  }

  /* ============================ 7. 保存・書き出し ============================ */
  function projectJSON() {
    const as = P.assets.map((a) => { const s = AS(a); return { id: a.id, name: a.name, w: s.w, h: s.h, data: s.cv.toDataURL('image/png') }; });
    return JSON.stringify({ format: FORMAT, version: VER, savedAt: new Date().toISOString(), name: P.name, assets: as, sheet: P.sheet, cuts: P.cuts, anims: P.anims });
  }
  async function saveProject() {
    try {
      const blob = new Blob([projectJSON()], { type: 'application/json' });
      X.download(blob, X.safeName(P.name) + '.spritesheet.json');
      S.dirty = false; syncStatus(); toast('プロジェクトを保存しました');
    } catch (e) { toast('保存に失敗しました: ' + e.message, true); }
  }
  async function loadProject(file) {
    try {
      const o = JSON.parse(await X.readText(file));
      if (!o || o.format !== FORMAT) throw new Error('スプライトシートエディターのプロジェクトではありません');
      if (S.dirty && !(await X.confirm('いまのプロジェクトには保存していない変更があります。読み込むと置き換わります。', '読み込む', '読み込みの確認', true))) return;
      const assets = [];
      for (const a of o.assets || []) {
        const im = await X.loadImage(a.data), cv = cvOf(im, im.naturalWidth || a.w, im.naturalHeight || a.h);
        assets.push({ id: a.id || uid('a'), name: a.name || '画像', v: newVersion(cv) });
      }
      const sh = Object.assign(newSheet(), o.sheet || {});
      sh.opts = Object.assign(newSheet().opts, sh.opts || {});
      sh.items = (sh.items || []).filter((i) => assets.some((a) => a.id === i.a)).map((i) => Object.assign({ sx: 1, sy: 1, rot: 0, fx: false, fy: false, x: 0, y: 0 }, i, { id: i.id || uid('t') }));
      sh.w = clamp(Math.round(sh.w) || 512, 1, MAXPX); sh.h = clamp(Math.round(sh.h) || 512, 1, MAXPX);
      const has = (id) => assets.some((a) => a.id === id);
      const cuts = (o.cuts || []).filter((c) => has(c.a)), anims = (o.anims || []).map((an) => Object.assign({ fps: 12, loop: true, align: 'c' }, an, { frames: (an.frames || []).filter((f) => has(f.a)).map((f) => Object.assign({ d: 0 }, f, { id: f.id || uid('f') })) }));
      P = { name: o.name || 'スプライトシート', assets, sheet: sh, cuts, anims };
      S.cutSel.clear(); S.anim = anims[0] ? anims[0].id : null; S.fi = 0; stopPlay();
      S.sel.clear(); S.asel = new Set(assets[0] ? [assets[0].id] : []); S.aact = assets[0] ? assets[0].id : null; S.dirty = false;
      gcStore(); histReset(); refreshAll(); fit(); toast('「' + P.name + '」を読み込みました');
    } catch (e) { X.alert('読み込めませんでした。現在のデータは変更されていません。\n' + e.message); }
  }
  function gcStore() { const keep = new Set(P.assets.map((a) => a.v)); [...STORE.keys()].forEach((k) => { if (!keep.has(k)) STORE.delete(k); }); }
  async function newProj() {
    if ((S.dirty || P.assets.length) && !(await X.confirm('新しいプロジェクトを始めます。保存していない内容は失われます。', '新しく始める', '新しいプロジェクト', true))) return;
    P = newProject(); S.sel.clear(); S.asel.clear(); S.aact = null; S.dirty = false; gcStore(); histReset(); refreshAll(); fit();
  }
  async function exportPng() {
    const sh = P.sheet;
    if (!sh.items.length) return toast('シートに配置された画像がありません', true);
    if (sh.w * sh.h > 1.6e8) return toast('シートが大きすぎてPNGにできません(約1億6千万ピクセルまで)', true);
    try {
      const c = mk(sh.w, sh.h), x = c.getContext('2d');
      if (sh.bg) { x.fillStyle = sh.bg; x.fillRect(0, 0, sh.w, sh.h); }
      renderSheet(x);
      X.download(await X.canvasBlob(c), X.safeName(P.name) + '.png');
      toast('PNGを書き出しました(' + sh.w + '×' + sh.h + ')');
    } catch (e) { toast('書き出しに失敗しました: ' + e.message, true); }
  }

  /* ============================ 9. 切り出し(Phase 2) ============================ */
  // 切り出し(cut) = 素材の中の四角い範囲 { id, a(素材id), x, y, w, h, name }。アニメーションのフレームも同じ形で素材の範囲を指す
  const cutsOf = (aid) => P.cuts.filter((c) => c.a === aid);
  const curCuts = () => cutsOf(S.aact);
  const CUT = (id) => P.cuts.find((c) => c.id === id);
  const selCuts = () => P.cuts.filter((c) => S.cutSel.has(c.id));
  function contentSize() { if (S.ws === 'cut') { const s = AS(A(S.aact)); if (s) return { w: s.w, h: s.h }; } return { w: P.sheet.w, h: P.sheet.h }; }
  function cropOf(r) { // 素材の範囲を新しいキャンバスに切り出す(範囲が素材からはみ出していたら内側に収める)
    const s = AS(A(r.a)); if (!s) return null;
    const x = clamp(Math.round(r.x), 0, s.w - 1), y = clamp(Math.round(r.y), 0, s.h - 1), w = clamp(Math.round(r.w), 1, s.w - x), h = clamp(Math.round(r.h), 1, s.h - y);
    const c = mk(w, h); c.getContext('2d').drawImage(s.cv, x, y, w, h, 0, 0, w, h); return c;
  }
  function addCut(a, x, y, w, h, name) {
    const s = AS(a); x = clamp(Math.round(x), 0, s.w - 1); y = clamp(Math.round(y), 0, s.h - 1); w = clamp(Math.round(w), 1, s.w - x); h = clamp(Math.round(h), 1, s.h - y);
    const used = new Set(cutsOf(a.id).map((c) => c.name)), n = name || X.uniqueName(a.name + '_' + String(cutsOf(a.id).length + 1).padStart(2, '0'), used);
    const c = { id: uid('c'), a: a.id, x, y, w, h, name: used.has(n) ? X.uniqueName(n, used) : n };
    P.cuts.push(c); return c;
  }
  function needCutAsset() { const a = A(S.aact); if (!a) { toast('先に左の一覧から、切り出す素材を選んでください', true); return null; } return a; }
  async function gridCut() {
    const a = needCutAsset(); if (!a) return;
    const s = AS(a), o = S.cutOpts;
    const r = await X.form('グリッドで分割: ' + a.name + '(' + s.w + '×' + s.h + ')', [
      { k: 'mode', label: '分け方', type: 'select', value: o.mode, options: [['count', '列と行の数で分ける'], ['size', '1コマの大きさで分ける']] },
      { k: 'cols', label: '列の数', type: 'number', value: o.cols, min: 1, max: 1024, note: '「列と行の数」のとき' }, { k: 'rows', label: '行の数', type: 'number', value: o.rows, min: 1, max: 1024 },
      { k: 'cw', label: 'コマの幅(px)', type: 'number', value: o.cw, min: 1, max: 8192, note: '「大きさ」のとき' }, { k: 'ch', label: 'コマの高さ(px)', type: 'number', value: o.ch, min: 1, max: 8192 },
      { k: 'ox', label: '左の余白(px)', type: 'number', value: o.ox, min: 0, max: 8192 }, { k: 'oy', label: '上の余白(px)', type: 'number', value: o.oy, min: 0, max: 8192 },
      { k: 'gap', label: 'コマの間隔(px)', type: 'number', value: o.gap, min: 0, max: 1024 },
      { k: 'skip', label: '透明なコマは作らない', type: 'check', value: o.skip },
      { k: 'rep', label: 'この素材の、いまの切り出しを置き換える', type: 'check', value: o.rep },
    ], { ok: '分割する' });
    if (!r) return;
    Object.assign(o, r);
    let cols, rows, cw, ch;
    if (r.mode === 'count') { cols = r.cols; rows = r.rows; cw = Math.floor((s.w - r.ox - r.gap * (cols - 1)) / cols); ch = Math.floor((s.h - r.oy - r.gap * (rows - 1)) / rows); }
    else { cw = r.cw; ch = r.ch; cols = Math.floor((s.w - r.ox + r.gap) / (cw + r.gap)); rows = Math.floor((s.h - r.oy + r.gap) / (ch + r.gap)); }
    if (cw < 1 || ch < 1 || cols < 1 || rows < 1) return toast('指定が大きすぎて、1コマも作れません', true);
    if (cols * rows > 5000) return toast('コマの数が多すぎます(5000個まで)', true);
    if (r.rep) P.cuts = P.cuts.filter((c) => c.a !== a.id);
    const d = r.skip ? s.cv.getContext('2d').getImageData(0, 0, s.w, s.h) : null, made = [];
    let n = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = r.ox + i * (cw + r.gap), y = r.oy + j * (ch + r.gap);
      n++;
      if (d) { let any = false; for (let yy = y; yy < y + ch && !any; yy++) for (let xx = x; xx < x + cw; xx++) if (d.data[(yy * s.w + xx) * 4 + 3] > 0) { any = true; break; } if (!any) continue; }
      made.push(addCut(a, x, y, cw, ch, a.name + '_' + String(n).padStart(2, '0')));
    }
    if (!made.length) { P.cuts = P.cuts.filter((c) => !made.includes(c)); return toast('中身のあるコマがありませんでした', true); }
    S.cutSel = new Set(made.map((c) => c.id)); commit(); toast(made.length + '個に分割しました(コマの大きさ ' + cw + '×' + ch + ')');
  }
  async function autoCut() {
    const a = needCutAsset(); if (!a) return;
    const s = AS(a), o = S.autoOpts;
    const r = await X.form('透明な部分を基準に自動で切り出す: ' + a.name, [
      { type: 'note', text: '絵のつながり(透明でない部分のかたまり)ごとに、ぴったり囲む四角を作ります。' },
      { k: 'thr', label: '透明とみなす濃さ(1〜255)', type: 'number', value: o.thr, min: 1, max: 255, note: '小さいほど薄い部分も絵とみなす' },
      { k: 'gap', label: 'この距離(px)以内のかたまりは1つにする', type: 'number', value: o.gap, min: 0, max: 512, note: '細かく分かれる絵をまとめたいとき' },
      { k: 'min', label: '小さすぎるものは無視(px)', type: 'number', value: o.min, min: 1, max: 512, note: '幅も高さもこの値より小さいゴミを除く' },
      { k: 'pad', label: '四角の余白(px)', type: 'number', value: o.pad, min: 0, max: 128 },
      { k: 'rep', label: 'この素材の、いまの切り出しを置き換える', type: 'check', value: o.rep },
    ], { ok: '切り出す' });
    if (!r) return;
    Object.assign(o, r);
    if (s.w * s.h > 3e7) return toast('画像が大きすぎて自動切り出しできません(約3000万ピクセルまで)', true);
    const boxes = findBoxes(s.cv, r.thr, r.gap, r.min);
    if (!boxes.length) return toast('切り出せる絵が見つかりませんでした(透明すぎる、または小さすぎる可能性があります)', true);
    if (boxes.length > 5000) return toast('かたまりが多すぎます(' + boxes.length + '個)。「距離」を大きくするか「無視する大きさ」を上げてください', true);
    if (r.rep) P.cuts = P.cuts.filter((c) => c.a !== a.id);
    const made = boxes.map((b, i) => addCut(a, b[0] - r.pad, b[1] - r.pad, b[2] + r.pad * 2, b[3] + r.pad * 2, a.name + '_' + String(i + 1).padStart(2, '0')));
    S.cutSel = new Set(made.map((c) => c.id)); commit(); toast(made.length + '個を切り出しました');
  }
  function findBoxes(cv, thr, gap, minS) {
    const w = cv.width, h = cv.height, d = cv.getContext('2d').getImageData(0, 0, w, h).data, seen = new Uint8Array(w * h);
    let boxes = [];
    for (let y0 = 0; y0 < h; y0++) for (let x0 = 0; x0 < w; x0++) {
      const p0 = y0 * w + x0;
      if (seen[p0] || d[p0 * 4 + 3] < thr) continue;
      let x1 = x0, y1 = y0, xa = x0, ya = y0; const st = [p0]; seen[p0] = 1;
      while (st.length) {
        const p = st.pop(), px = p % w, py = (p - px) / w;
        if (px < xa) xa = px; if (px > x1) x1 = px; if (py < ya) ya = py; if (py > y1) y1 = py;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = px + dx, ny = py + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx; if (seen[q] || d[q * 4 + 3] < thr) continue; seen[q] = 1; st.push(q);
        }
      }
      boxes.push([xa, ya, x1 - xa + 1, y1 - ya + 1]);
    }
    if (gap > 0 && boxes.length <= 3000) {
      let ch = true;
      while (ch) {
        ch = false;
        outer: for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          if (a[0] <= b[0] + b[2] + gap && b[0] <= a[0] + a[2] + gap && a[1] <= b[1] + b[3] + gap && b[1] <= a[1] + a[3] + gap) {
            const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0] + a[2], b[0] + b[2]), y1 = Math.max(a[1] + a[3], b[1] + b[3]);
            boxes[i] = [x0, y0, x1 - x0, y1 - y0]; boxes.splice(j, 1); ch = true; break outer;
          }
        }
      }
    }
    boxes = boxes.filter((b) => b[2] >= minS || b[3] >= minS);
    if (!boxes.length) return boxes;
    const hs = boxes.map((b) => b[3]).sort((a, b) => a - b), mh = Math.max(1, hs[hs.length >> 1]);
    boxes.sort((a, b) => { const ra = Math.round((a[1] + a[3] / 2) / mh), rb = Math.round((b[1] + b[3] / 2) / mh); return ra - rb || a[0] - b[0]; });
    return boxes;
  }
  function delCuts() { const l = selCuts(); if (!l.length) return toast('先に切り出しを選んでください', true); const ids = new Set(l.map((c) => c.id)); P.cuts = P.cuts.filter((c) => !ids.has(c.id)); S.cutSel.clear(); commit(); }
  async function clearCuts() {
    const a = A(S.aact); if (!a || !curCuts().length) return toast('この素材には切り出しがありません', true);
    if (!(await X.confirm('「' + a.name + '」の切り出し ' + curCuts().length + '個をすべて削除します。(元に戻せます)', 'すべて削除', '切り出しの削除', true))) return;
    P.cuts = P.cuts.filter((c) => c.a !== a.id); S.cutSel.clear(); commit();
  }
  async function renameCut(c) {
    const n = await X.prompt('切り出しの名前', c.name, '名前の変更'); if (n == null) return;
    const name = n.trim(); if (!name) return toast('名前を入力してください', true);
    c.name = X.uniqueName(name, curCuts().filter((q) => q !== c).map((q) => q.name)); commit();
  }
  function cutsToAssets() {
    const l = selCuts(); if (!l.length) return toast('先に切り出しを選んでください', true);
    const n = []; for (const c of l) { const cv = cropOf(c); if (cv) n.push(addAsset(c.name, cv).id); }
    S.asel = new Set(n); S.aact = n[0]; commit(); toast(n.length + '個を素材として追加しました(切り出しタブで元の素材を見るには、左の一覧から選び直してください)');
  }
  async function saveCuts() {
    const l = selCuts(); if (!l.length) return toast('先に切り出しを選んでください(「全選択」で全部選べます)', true);
    try {
      if (l.length === 1) { const cv = cropOf(l[0]); X.download(await X.canvasBlob(cv), X.safeName(l[0].name) + '.png'); toast('PNGを保存しました'); return; }
      const files = []; for (const c of l) { const cv = cropOf(c); files.push({ name: X.safeName(c.name) + '.png', data: new Uint8Array(await (await X.canvasBlob(cv)).arrayBuffer()) }); await X.yield(); }
      X.download(X.zipMake(files), X.safeName((A(S.aact) || {}).name || 'cuts') + '_cuts.zip'); toast(l.length + '個をZIPにして保存しました');
    } catch (e) { toast('保存に失敗しました: ' + e.message, true); }
  }
  function sheetToAsset() {
    const sh = P.sheet; if (!sh.items.length) return toast('シートに配置された画像がありません', true);
    if (sh.w * sh.h > 1.6e8) return toast('シートが大きすぎます', true);
    const c = mk(sh.w, sh.h), x = c.getContext('2d'); if (sh.bg) { x.fillStyle = sh.bg; x.fillRect(0, 0, sh.w, sh.h); } renderSheet(x);
    const a = addAsset(P.name + '_シート', c); S.asel = new Set([a.id]); S.aact = a.id; commit(); toast('シートを素材として追加しました。切り出しタブで分割できます');
  }
  /* 切り出しタブの描画・操作(拡大縮小・移動は、シートと同じ仕組みを使う) */
  function paintCut() {
    const cv = R.cv, dpr = global.devicePixelRatio || 1, W = cv.clientWidth, H2 = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H2 * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H2 * dpr); }
    const g = cv.getContext('2d'), z = S.z, a = A(S.aact), s = AS(a);
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = cssv('--ws', '#dfe4ea'); g.fillRect(0, 0, cv.width, cv.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!s) { g.fillStyle = cssv('--dim', '#888'); g.font = '14px system-ui'; g.textAlign = 'center'; g.fillText('左の一覧から、切り出す素材を選んでください', W / 2, H2 / 2); return; }
    const x0 = S.ox, y0 = S.oy, w = s.w * z, h = s.h * z;
    const dark = matchMedia('(prefers-color-scheme: dark)').matches, c1 = dark ? '#4a5068' : '#c8ccd4', c2 = dark ? '#33384d' : '#ffffff', cs = Math.max(6, 8 * (z < 1 ? 1 : Math.min(z, 2)));
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip(); g.fillStyle = c2; g.fillRect(x0, y0, w, h); g.fillStyle = c1;
    for (let yy = 0, r = 0; yy < h; yy += cs, r++) for (let xx = (r % 2) * cs; xx < w; xx += cs * 2) g.fillRect(x0 + xx, y0 + yy, Math.min(cs, w - xx), Math.min(cs, h - yy));
    g.imageSmoothingEnabled = z < 1; g.drawImage(s.cv, x0, y0, w, h); g.restore();
    g.strokeStyle = '#855cd6'; g.lineWidth = 1; g.strokeRect(x0 - 0.5, y0 - 0.5, w + 1, h + 1);
    const cuts = cutsOf(a.id);
    cuts.forEach((c, i) => {
      const on = S.cutSel.has(c.id), px = x0 + c.x * z, py = y0 + c.y * z;
      g.save(); g.lineWidth = on ? 2 : 1; g.strokeStyle = on ? '#855cd6' : '#e8590c'; if (on) { g.fillStyle = '#855cd633'; g.fillRect(px, py, c.w * z, c.h * z); } g.strokeRect(px + 0.5, py + 0.5, c.w * z - 1, c.h * z - 1);
      if (z * Math.min(c.w, c.h) >= 14) { g.font = 'bold 11px system-ui'; g.textBaseline = 'top'; g.textAlign = 'left'; const t = String(i + 1); g.fillStyle = on ? '#855cd6' : '#e8590c'; g.fillRect(px, py, g.measureText(t).width + 6, 14); g.fillStyle = '#fff'; g.fillText(t, px + 3, py + 2); }
      g.restore();
    });
    const sc = selCuts().filter((c) => c.a === a.id);
    if (sc.length === 1 && S.cutTool === 'sel') { const hr = handleR(); g_handles(sc[0]).forEach((q) => { g.fillStyle = '#fff'; g.strokeStyle = '#855cd6'; g.lineWidth = 1.5; g.beginPath(); g.rect(q.x - hr * 0.7, q.y - hr * 0.7, hr * 1.4, hr * 1.4); g.fill(); g.stroke(); }); }
    if (G && G.k === 'cnew') { const r = G.r; g.save(); g.setLineDash([4, 3]); g.strokeStyle = '#855cd6'; g.fillStyle = '#855cd622'; g.fillRect(x0 + r.x * z, y0 + r.y * z, r.w * z, r.h * z); g.strokeRect(x0 + r.x * z, y0 + r.y * z, r.w * z, r.h * z); g.restore(); }
  }
  function g_handles(c) {
    const l = toScr(c.x, c.y), r = toScr(c.x + c.w, c.y + c.h), mx = (l[0] + r[0]) / 2, my = (l[1] + r[1]) / 2;
    return [['nw', -1, -1, l[0], l[1]], ['n', 0, -1, mx, l[1]], ['ne', 1, -1, r[0], l[1]], ['e', 1, 0, r[0], my], ['se', 1, 1, r[0], r[1]], ['s', 0, 1, mx, r[1]], ['sw', -1, 1, l[0], r[1]], ['w', -1, 0, l[0], my]].map(([k, sx, sy, x, y]) => ({ k, sx, sy, x, y }));
  }
  function cutDown(e, px, py, wx, wy) {
    const a = A(S.aact), s = AS(a); if (!s) return;
    const add = e.shiftKey || e.ctrlKey || e.metaKey || S.multi;
    if (S.cutTool === 'rect') { G = { k: 'cnew', x0: clamp(wx, 0, s.w), y0: clamp(wy, 0, s.h), r: { x: 0, y: 0, w: 0, h: 0 } }; return; }
    const sc = selCuts().filter((c) => c.a === a.id);
    if (sc.length === 1) { const hr = handleR() + 5, h = g_handles(sc[0]).find((q) => Math.hypot(q.x - px, q.y - py) <= hr); if (h) { G = { k: 'cscale', h, c: sc[0], r0: { x: sc[0].x, y: sc[0].y, w: sc[0].w, h: sc[0].h }, wx, wy, moved: false }; return; } }
    const hit = [...cutsOf(a.id)].reverse().find((c) => wx >= c.x && wx < c.x + c.w && wy >= c.y && wy < c.y + c.h);
    if (hit) { let off = false; if (add) { if (S.cutSel.has(hit.id)) off = true; else S.cutSel.add(hit.id); } else if (!S.cutSel.has(hit.id)) S.cutSel = new Set([hit.id]); G = { k: 'cmove', wx, wy, start: selCuts().map((c) => [c, c.x, c.y]), moved: false, off, id: hit.id }; }
    else { if (!add) S.cutSel.clear(); G = { k: 'cnone' }; }
    refreshCut(); draw();
  }
  function cutMove(e, px, py, wx, wy) {
    const a = A(S.aact), s = AS(a); if (!s || !G) return;
    if (G.k === 'cnew') { const x1 = clamp(wx, 0, s.w), y1 = clamp(wy, 0, s.h); G.r = { x: Math.min(G.x0, x1), y: Math.min(G.y0, y1), w: Math.abs(x1 - G.x0), h: Math.abs(y1 - G.y0) }; draw(); }
    else if (G.k === 'cmove') {
      const dx = wx - G.wx, dy = wy - G.wy; if (!G.moved && Math.hypot(dx, dy) * S.z < 3) return; G.moved = true;
      let ddx = dx, ddy = dy; G.start.forEach(([c, x, y]) => { ddx = clamp(ddx, -x, s.w - c.w - x); ddy = clamp(ddy, -y, s.h - c.h - y); });
      G.start.forEach(([c, x, y]) => { c.x = Math.round(x + ddx); c.y = Math.round(y + ddy); }); draw(); refreshCutFields();
    } else if (G.k === 'cscale') {
      const { h, c, r0 } = G; let x0 = r0.x, y0 = r0.y, x1 = r0.x + r0.w, y1 = r0.y + r0.h;
      if (h.sx < 0) x0 = Math.round(clamp(wx, 0, x1 - 1)); if (h.sx > 0) x1 = Math.round(clamp(wx, x0 + 1, s.w));
      if (h.sy < 0) y0 = Math.round(clamp(wy, 0, y1 - 1)); if (h.sy > 0) y1 = Math.round(clamp(wy, y0 + 1, s.h));
      c.x = x0; c.y = y0; c.w = x1 - x0; c.h = y1 - y0; G.moved = true; draw(); refreshCutFields();
    }
  }
  function cutUp(g) {
    const a = A(S.aact);
    if (g.k === 'cnew' && a) { if (g.r.w >= 2 && g.r.h >= 2) { const c = addCut(a, g.r.x, g.r.y, g.r.w, g.r.h); S.cutSel = new Set([c.id]); commit(); } }
    else if (g.k === 'cmove') { if (!g.moved && g.off) S.cutSel.delete(g.id); if (g.moved) commit(); else refreshCut(); }
    else if (g.k === 'cscale') { if (g.moved) commit(); }
    else if (g.k === 'cnone') refreshCut();
  }
  function setCutTool(t) { S.cutTool = t; syncWs(); }
  /* ============================ 10. アニメーション(Phase 2) ============================ */
  const curAnim = () => P.anims.find((a) => a.id === S.anim) || null;
  const frameDelay = (an, f) => (f.d > 0 ? f.d : 1000 / Math.max(1, an.fps));
  function newAnim() {
    const an = { id: uid('n'), name: X.uniqueName('アニメーション' + (P.anims.length + 1), P.anims.map((a) => a.name)), fps: 12, loop: true, align: 'c', frames: [] };
    P.anims.push(an); S.anim = an.id; S.fi = 0; commit(); return an;
  }
  function dupAnim() { const an = curAnim(); if (!an) return toast('先にアニメーションを選んでください', true); const n = X.clone(an); n.id = uid('n'); n.name = X.uniqueName(an.name, P.anims.map((a) => a.name)); n.frames.forEach((f) => { f.id = uid('f'); }); P.anims.splice(P.anims.indexOf(an) + 1, 0, n); S.anim = n.id; commit(); }
  async function delAnim() { const an = curAnim(); if (!an) return toast('先にアニメーションを選んでください', true); if (!(await X.confirm('アニメーション「' + an.name + '」を削除します。(元に戻せます)', '削除する', 'アニメーションの削除', true))) return; stopPlay(); const i = P.anims.indexOf(an); P.anims.splice(i, 1); S.anim = P.anims[Math.min(i, P.anims.length - 1)] ? P.anims[Math.min(i, P.anims.length - 1)].id : null; S.fi = 0; commit(); }
  async function renameAnim() { const an = curAnim(); if (!an) return toast('先にアニメーションを選んでください', true); const n = await X.prompt('アニメーションの名前', an.name, '名前の変更'); if (n == null) return; const name = n.trim(); if (!name) return toast('名前を入力してください', true); an.name = X.uniqueName(name, P.anims.filter((a) => a !== an).map((a) => a.name)); commit(); }
  function insertFrames(list) {
    let an = curAnim(); if (!list.length) return;
    if (!an) an = newAnim();
    const at = an.frames.length ? Math.min(S.fi + 1, an.frames.length) : 0, fs = list.map((r) => ({ id: uid('f'), a: r.a, x: r.x, y: r.y, w: r.w, h: r.h, d: 0 }));
    an.frames.splice(at, 0, ...fs); S.fi = at + fs.length - 1; commit(); toast(fs.length + '個のフレームを追加しました');
  }
  function addFromAssets() { const l = selAssets(); if (!l.length) return toast('左の一覧で、フレームにする素材を選んでください', true); insertFrames(l.map((a) => { const s = AS(a); return { a: a.id, x: 0, y: 0, w: s.w, h: s.h }; })); }
  function addFromCuts() { const l = selCuts(); if (!l.length) return toast('切り出しタブで、フレームにする切り出しを選んでください', true); insertFrames(l.map((c) => ({ a: c.a, x: c.x, y: c.y, w: c.w, h: c.h }))); }
  function addFromAllCuts() { const l = curCuts(); if (!l.length) return toast('いま選んでいる素材には、切り出しがありません。切り出しタブで分割してください', true); insertFrames(l.map((c) => ({ a: c.a, x: c.x, y: c.y, w: c.w, h: c.h }))); }
  function selFrame() { const an = curAnim(); return an ? an.frames[S.fi] || null : null; }
  function frameOp(op) {
    const an = curAnim(); if (!an || !an.frames.length) return toast('フレームがありません', true);
    const i = clamp(S.fi, 0, an.frames.length - 1), f = an.frames[i];
    if (op === 'dup') { an.frames.splice(i + 1, 0, { ...f, id: uid('f') }); S.fi = i + 1; }
    else if (op === 'del') { an.frames.splice(i, 1); S.fi = clamp(i, 0, an.frames.length - 1); }
    else if (op === 'left' || op === 'right') { const j = i + (op === 'left' ? -1 : 1); if (j < 0 || j >= an.frames.length) return; [an.frames[i], an.frames[j]] = [an.frames[j], an.frames[i]]; S.fi = j; }
    else if (op === 'rev') an.frames.reverse();
    commit();
  }
  /* 再生 */
  function stopPlay() { S.playing = false; clearTimeout(S.pt); S.pt = 0; if (R.playBtn) syncAnimBar(); drawPv(); }
  function startPlay() {
    const an = curAnim(); if (!an || !an.frames.length) return toast('再生するフレームがありません。先にフレームを追加してください', true);
    S.playing = true; S.pi = clamp(S.fi, 0, an.frames.length - 1); syncAnimBar();
    const step = () => {
      const a2 = curAnim(); if (!S.playing || !a2 || !a2.frames.length) return stopPlay();
      S.pi = clamp(S.pi, 0, a2.frames.length - 1); drawPv(); markPlaying();
      const f = a2.frames[S.pi];
      S.pt = setTimeout(() => { const n = S.pi + 1; if (n >= a2.frames.length) { if (a2.loop) S.pi = 0; else { S.playing = false; S.pi = a2.frames.length - 1; syncAnimBar(); drawPv(); return; } } else S.pi = n; step(); }, Math.max(8, frameDelay(a2, f)));
    };
    step();
  }
  function togglePlay() { if (S.playing) stopPlay(); else startPlay(); }
  function drawFrameTo(ctx, f, x, y, k) { const s = AS(A(f.a)); if (!s) return; const sx = clamp(f.x, 0, s.w - 1), sy = clamp(f.y, 0, s.h - 1), sw = clamp(f.w, 1, s.w - sx), sh2 = clamp(f.h, 1, s.h - sy); ctx.drawImage(s.cv, sx, sy, sw, sh2, x, y, sw * k, sh2 * k); }
  function animBox(an) { let w = 1, h = 1; an.frames.forEach((f) => { w = Math.max(w, f.w); h = Math.max(h, f.h); }); return [w, h]; }
  function drawPv() {
    const c = R.pv; if (!c || S.ws !== 'anim') return;
    const wrap = c.parentElement, W = wrap.clientWidth, H2 = wrap.clientHeight, an = curAnim(), dpr = global.devicePixelRatio || 1;
    if (W < 10 || H2 < 10) return;
    c.width = Math.round(W * dpr); c.height = Math.round(H2 * dpr);
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H2);
    if (!an || !an.frames.length) { g.fillStyle = cssv('--dim', '#888'); g.font = '14px system-ui'; g.textAlign = 'center'; g.fillText(an ? 'フレームがありません。「追加」から素材や切り出しを入れてください' : 'アニメーションがありません。右の「+」で作ってください', W / 2, H2 / 2); return; }
    const [bw, bh] = animBox(an), fit1 = Math.min((W - 24) / bw, (H2 - 24) / bh), k = S.az || (fit1 >= 1 ? Math.max(1, Math.floor(Math.min(fit1, 16))) : fit1), ox = (W - bw * k) / 2, oy = (H2 - bh * k) / 2;
    const dark = matchMedia('(prefers-color-scheme: dark)').matches; g.fillStyle = dark ? '#33384d' : '#fff'; g.fillRect(ox, oy, bw * k, bh * k);
    g.strokeStyle = '#855cd688'; g.strokeRect(ox - 0.5, oy - 0.5, bw * k + 1, bh * k + 1);
    const f = an.frames[clamp(S.playing ? S.pi : S.fi, 0, an.frames.length - 1)];
    g.imageSmoothingEnabled = k < 1;
    const dx = an.align === 'tl' ? 0 : (bw - f.w) / 2, dy = an.align === 'tl' ? 0 : an.align === 'bc' ? bh - f.h : (bh - f.h) / 2;
    drawFrameTo(g, f, ox + dx * k, oy + dy * k, k);
    if (R.pvInfo) R.pvInfo.textContent = (clamp(S.playing ? S.pi : S.fi, 0, an.frames.length - 1) + 1) + ' / ' + an.frames.length + ' ・ ' + bw + '×' + bh + ' px ・ ' + Math.round(k * 100) + '%';
  }
  function refreshStrip() {
    const st = R.strip; if (!st) return;
    st.innerHTML = '';
    const an = curAnim();
    if (!an) { st.append(el('div', 'esx-empty', 'アニメーションがありません。右の「+」で作ってください。')); return; }
    if (!an.frames.length) { st.append(el('div', 'esx-empty', 'フレームがありません。下の「追加」から素材や切り出しを入れてください。')); return; }
    S.fi = clamp(S.fi, 0, an.frames.length - 1);
    an.frames.forEach((f, i) => {
      const t = el('div', 'sse-fr' + (i === S.fi ? ' on' : '')), cv = el('canvas', 'esx-chk'); cv.width = 64; cv.height = 64; t.dataset.i = i;
      const s = AS(A(f.a)); if (s) { const x = cv.getContext('2d'), k = Math.min(60 / f.w, 60 / f.h); x.imageSmoothingEnabled = k < 1; drawFrameTo(x, f, (64 - f.w * k) / 2, (64 - f.h * k) / 2, k); }
      const lb = el('span'); lb.textContent = (i + 1) + (f.d > 0 ? '・' + f.d + 'ms' : ''); t.append(cv, lb); t.title = (A(f.a) ? A(f.a).name : '(削除された素材)') + ' ' + f.w + '×' + f.h + (f.d > 0 ? '・表示 ' + f.d + 'ms' : '・表示 ' + Math.round(1000 / an.fps) + 'ms(FPS)');
      t.addEventListener('pointerdown', (e) => frameDown(e, t, i)); st.append(t);
    });
    markPlaying();
  }
  function markPlaying() { if (!R.strip) return; [...R.strip.children].forEach((t, i) => t.classList.toggle('pl', S.playing && i === S.pi)); const t = R.strip.children[S.playing ? S.pi : S.fi]; if (t && t.scrollIntoView && S.playing) { const r = R.strip.getBoundingClientRect(), q = t.getBoundingClientRect(); if (q.left < r.left || q.right > r.right) R.strip.scrollLeft += q.left - r.left - 20; } }
  let FD = null;
  function frameDown(e, tile, i) {
    if (S.playing) stopPlay();
    FD = { i, x: e.clientX, tile, moved: false, id: e.pointerId }; S.fi = i; [...R.strip.children].forEach((t, j) => t.classList.toggle('on', j === i)); syncAnimBar(); drawPv();
    try { tile.setPointerCapture(e.pointerId); } catch (_) {}
    tile.onpointermove = (ev) => { if (!FD) return; if (!FD.moved && Math.abs(ev.clientX - FD.x) < 6) return; FD.moved = true; tile.classList.add('drag'); const kids = [...R.strip.children]; let to = kids.findIndex((k) => ev.clientX < k.getBoundingClientRect().left + k.offsetWidth / 2); if (to < 0) to = kids.length - 1; FD.to = to; kids.forEach((k, j) => k.classList.toggle('drop', j === to && to !== FD.i)); };
    tile.onpointerup = tile.onpointercancel = () => { tile.onpointermove = tile.onpointerup = tile.onpointercancel = null; const f = FD; FD = null; if (!f) return; tile.classList.remove('drag'); [...R.strip.children].forEach((k) => k.classList.remove('drop')); if (f.moved && f.to != null && f.to !== f.i) { const an = curAnim(), [m] = an.frames.splice(f.i, 1); an.frames.splice(f.to, 0, m); S.fi = f.to; commit(); } };
  }
  function syncAnimBar() {
    if (!R.playBtn) return; const an = curAnim(), f = selFrame();
    R.playBtn.innerHTML = X.ic(S.playing ? 'stop' : 'play', 20) + '<span>' + (S.playing ? '停止' : '再生') + '</span>'; R.playBtn.classList.toggle('on', S.playing); R.playBtn.title = S.playing ? '停止(Space)' : '再生(Space)';
    if (document.activeElement !== R.fdur) R.fdur.value = f ? f.d || 0 : ''; R.fdur.disabled = !f; R.fdurAll.disabled = !f;
  }
  function refreshAnim() {
    if (!R.alistA) return;
    if (!curAnim()) S.anim = P.anims[0] ? P.anims[0].id : null;
    const box = R.alistA; box.innerHTML = '';
    if (!P.anims.length) box.append(el('div', 'esx-empty', 'アニメーションがありません。上の「+」で作ります。'));
    P.anims.forEach((an) => { const row = el('div', 'esx-li' + (an.id === S.anim ? ' on' : '')), nm = el('div', 'nm'); nm.textContent = an.name; const sm = el('small'); sm.textContent = an.frames.length + 'フレーム ・ ' + an.fps + ' FPS'; nm.append(sm); row.append(nm); row.onclick = () => { stopPlay(); S.anim = an.id; S.fi = 0; refreshAll(); }; row.ondblclick = renameAnim; box.append(row); });
    const an = curAnim(), set = (i, v) => { if (document.activeElement !== i) i.value = v; };
    R.aName.disabled = R.aFps.disabled = R.aLoop.disabled = R.aAlign.disabled = !an;
    if (an) { set(R.aName, an.name); set(R.aFps, an.fps); R.aLoop.checked = !!an.loop; R.aAlign.value = an.align || 'c'; const tot = an.frames.reduce((s, f) => s + frameDelay(an, f), 0); R.aInfo.textContent = an.frames.length + 'フレーム ・ 全体 ' + (tot / 1000).toFixed(2) + ' 秒'; } else { R.aName.value = ''; R.aFps.value = ''; R.aInfo.textContent = ''; }
    refreshStrip(); syncAnimBar(); drawPv();
  }
  function applyAnimProps() {
    const an = curAnim(); if (!an) return; const nm = R.aName.value.trim();
    if (nm && nm !== an.name) an.name = X.uniqueName(nm, P.anims.filter((a) => a !== an).map((a) => a.name));
    an.fps = clamp(Math.round(num(R.aFps.value, an.fps)), 1, 120); an.loop = R.aLoop.checked; an.align = R.aAlign.value; commit();
  }
  /* 切り出しパネルの更新 */
  function refreshCut() {
    if (!R.clist) return;
    if (S.ws === 'cut' && S._cutFor !== S.aact) { S._cutFor = S.aact; requestAnimationFrame(fit); }
    const a = A(S.aact), box = R.clist; box.innerHTML = '';
    S.cutSel = new Set([...S.cutSel].filter((id) => CUT(id)));
    R.cHead.textContent = a ? '「' + a.name + '」の切り出し(' + curCuts().length + '個)' : '切り出し';
    if (!a) box.append(el('div', 'esx-empty', '左の一覧から素材を選んでください。'));
    else if (!curCuts().length) box.append(el('div', 'esx-empty', 'まだ切り出しがありません。キャンバスをドラッグして範囲を選ぶか、上の「グリッド分割」「自動切り出し」を使います。'));
    curCuts().forEach((c, i) => {
      const row = el('div', 'esx-li' + (S.cutSel.has(c.id) ? ' on' : '')), cb = el('input'); cb.type = 'checkbox'; cb.checked = S.cutSel.has(c.id); cb.setAttribute('aria-label', c.name + 'を選択');
      const th = el('canvas', 'esx-chk'); th.width = 40; th.height = 40; const cr = cropOf(c); if (cr) { const x = th.getContext('2d'), k = Math.min(40 / cr.width, 40 / cr.height); x.imageSmoothingEnabled = k < 1; x.drawImage(cr, (40 - cr.width * k) / 2, (40 - cr.height * k) / 2, cr.width * k, cr.height * k); }
      const nm = el('div', 'nm'); nm.textContent = (i + 1) + '. ' + c.name; const sm = el('small'); sm.textContent = c.w + '×' + c.h + '(' + c.x + ', ' + c.y + ')'; nm.append(sm); row.append(cb, th, nm);
      cb.onclick = (e) => { e.stopPropagation(); if (cb.checked) S.cutSel.add(c.id); else S.cutSel.delete(c.id); refreshCut(); draw(); };
      row.onclick = () => { S.cutSel = new Set([c.id]); refreshCut(); draw(); }; row.ondblclick = () => renameCut(c); box.append(row);
    });
    refreshCutFields();
  }
  function refreshCutFields() {
    if (!R.cf) return; const l = selCuts().filter((c) => c.a === S.aact), set = (i, v) => { if (document.activeElement !== i) i.value = v; };
    Object.values(R.cf).forEach((i) => { i.disabled = l.length !== 1; });
    if (l.length === 1) { const c = l[0]; set(R.cf.x, c.x); set(R.cf.y, c.y); set(R.cf.w, c.w); set(R.cf.h, c.h); R.cInfo.textContent = '「' + c.name + '」の位置と大きさ(px)'; }
    else { Object.values(R.cf).forEach((i) => { if (document.activeElement !== i) i.value = ''; }); R.cInfo.textContent = l.length ? l.length + '個を選択中(数値は1つ選んだときだけ変えられます)' : '切り出しを選ぶと、位置と大きさを数値で変えられます'; }
  }
  function applyCutField(k) {
    const l = selCuts().filter((c) => c.a === S.aact), s = AS(A(S.aact)); if (l.length !== 1 || !s) return;
    const c = l[0], v = Math.round(num(R.cf[k].value, c[k]));
    if (k === 'x') c.x = clamp(v, 0, s.w - 1); else if (k === 'y') c.y = clamp(v, 0, s.h - 1); else if (k === 'w') c.w = clamp(v, 1, s.w - c.x); else c.h = clamp(v, 1, s.h - c.y);
    c.w = clamp(c.w, 1, s.w - c.x); c.h = clamp(c.h, 1, s.h - c.y); commit();
  }
  /* 作業画面の切り替え */
  function setWs(ws) {
    if (S.ws === ws) return;
    if (S.playing) stopPlay();
    S.vs[S.ws] = { z: S.z, ox: S.ox, oy: S.oy }; S.ws = ws; G = null;
    const v = S.vs[ws]; if (v) { S.z = v.z; S.ox = v.ox; S.oy = v.oy; }
    refreshAll(); if (ws !== 'anim' && !v) requestAnimationFrame(fit); if (ws === 'anim') requestAnimationFrame(drawPv);
  }
  function syncWs() {
    if (!R.tabs) return;
    const ws = S.ws;
    [...R.tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.ws === ws));
    R.cvw.style.display = ws === 'anim' ? 'none' : ''; R.animMain.style.display = ws === 'anim' ? '' : 'none';
    R.gSheet.hidden = ws !== 'sheet'; R.gCut.hidden = ws !== 'cut'; R.gView.hidden = ws === 'anim'; R.gGrid.hidden = ws !== 'sheet'; R.sepGrid.hidden = ws !== 'sheet';
    R.rSheet.style.display = ws === 'sheet' ? '' : 'none'; R.rCut.style.display = ws === 'cut' ? '' : 'none'; R.rAnim.style.display = ws === 'anim' ? '' : 'none';
    R.cTools.rect.classList.toggle('on', S.cutTool === 'rect'); R.cTools.sel.classList.toggle('on', S.cutTool === 'sel'); R.cTools.hand.classList.toggle('on', S.cutTool === 'hand');
    if (ws === 'cut') R.tMulti.classList.toggle('on', S.multi);
    R.toSheet.style.display = ws === 'sheet' ? '' : 'none';
  }
  const WS_CSS = `#sse .sse-am{flex:1;min-height:0;display:flex;flex-direction:column}
#sse .sse-pvw{flex:1;min-height:90px;position:relative;overflow:hidden;background:var(--chk)}#sse .sse-pvw canvas{position:absolute;inset:0;width:100%;height:100%}
#sse .sse-strip{flex:none;display:flex;gap:6px;overflow-x:auto;padding:6px;background:var(--pn);border-top:1px solid var(--bd);min-height:104px;align-items:flex-start}
#sse .sse-fr{flex:none;width:72px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:3px;border:2px solid transparent;border-radius:8px;cursor:grab;touch-action:pan-x;font-size:11px}
#sse .sse-fr canvas{width:64px;height:64px;border-radius:4px;border:1px solid var(--bd);pointer-events:none}
#sse .sse-fr.on{border-color:var(--ac);background:color-mix(in srgb,var(--ac) 15%,var(--pn))}#sse .sse-fr.pl{outline:2px solid var(--ok)}
#sse .sse-fr.drag{opacity:.55}#sse .sse-fr.drop{box-shadow:-4px 0 0 var(--ac)}`;
  function makeTabs() { const t = el('div', 'esx-tabs'); [['sheet', 'sheet', 'シート'], ['cut', 'scissor', '切り出し'], ['anim', 'frame', 'アニメーション']].forEach(([k, ic, lb]) => { const b = el('button', '', X.ic(ic, 18) + '<span>' + lb + '</span>'); b.type = 'button'; b.dataset.ws = k; b.title = { sheet: 'シート: 画像を並べてスプライトシートを作る', cut: '切り出し: 画像を分割して、コマごとに取り出す', anim: 'アニメーション: コマをつないで動きを作る' }[k]; b.onclick = () => setWs(k); t.append(b); }); return t; }
  function makeCutTools(g) {
    R.cTools = {};
    const t = (k, ic, title) => { const b = X.btn(ic, title, { on: () => setCutTool(k) }); R.cTools[k] = b; return b; };
    return g(t('rect', 'rect', '範囲選択: ドラッグして切り出す範囲を作る'), t('sel', 'select', '選択・調整: 切り出しをタップして選ぶ。ドラッグで移動、ハンドルで大きさを変える'), t('hand', 'hand', '手のひら(画面の移動)。Spaceを押しながらドラッグでも移動できます'));
  }
  function wrapRight() {
    const w = el('div'); while (R.right.firstChild) w.append(R.right.firstChild); R.right.append(w); R.rSheet = w;
  }
  function buildCutPanel() {
    const w = el('div'); R.rCut = w; const ph = el('div', 'esx-ph'); R.cHead = el('span'); R.cHead.style.flex = '1'; ph.append(R.cHead);
    const b1 = el('div', 'esx-pb'); b1.style.flex = 'none'; const bt = el('div', 'sse-btns');
    bt.append(X.btn('grid', 'グリッドで分割(列と行の数、または1コマの大きさで)', { cls: 'sm', label: 'グリッド分割…', on: gridCut }), X.btn('auto', '透明な部分を基準に、絵のかたまりごとに自動で切り出す', { cls: 'sm', label: '自動切り出し…', on: autoCut }), X.btn('sheet', 'いまのシートを1枚の素材にして、あとで分割できるようにする', { cls: 'sm', label: 'シートを素材に', on: sheetToAsset }), X.btn('del', 'この素材の切り出しをすべて削除', { cls: 'sm dng', label: '全削除', on: clearCuts }));
    b1.append(bt);
    R.clist = el('div', 'esx-pb esx-scroll'); R.clist.style.cssText = 'flex:none;max-height:260px;min-height:70px;gap:2px';
    const b2 = el('div', 'esx-pb'); b2.style.flex = 'none'; const bs = el('div', 'sse-btns');
    bs.append(X.btn('check', 'この素材の切り出しをすべて選ぶ', { cls: 'sm', label: '全選択', on: () => { S.cutSel = new Set(curCuts().map((c) => c.id)); refreshCut(); draw(); } }), X.btn('del', '選んだ切り出しを削除(Delete)', { cls: 'sm dng', on: delCuts }), X.btn('ren', '名前を変更(行のダブルクリックでも可)', { cls: 'sm', on: () => { const l = selCuts(); if (l.length === 1) renameCut(l[0]); else toast('名前を変えるには、切り出しを1つだけ選んでください', true); } }));
    const ba = el('div', 'sse-btns');
    ba.append(X.btn('png', '選んだ切り出しをPNGで保存(複数のときはZIP)', { cls: 'sm', label: '個別に保存', on: saveCuts }), X.btn('plus', '選んだ切り出しを、新しい素材として追加', { cls: 'sm', label: '素材にする', on: cutsToAssets }), X.btn('frame', '選んだ切り出しを、アニメーションのフレームに追加', { cls: 'sm', label: 'アニメへ', on: () => { addFromCuts(); } }));
    R.cInfo = el('div', 'esx-note'); const f = el('div', 'sse-fields'); R.cf = {};
    [['x', 'X'], ['y', 'Y'], ['w', '幅'], ['h', '高さ']].forEach(([k, lb]) => { const [l, i] = fld(lb, 'number', { step: 1, min: 0 }); R.cf[k] = i; f.append(l); i.onchange = () => applyCutField(k); });
    b2.append(bs, ba, R.cInfo, f); w.append(ph, b1, R.clist, b2); R.right.append(w);
  }
  function buildAnimPanel() {
    const w = el('div'); R.rAnim = w; const ph = el('div', 'esx-ph', '<span>アニメーション</span>'); ph.append(el('span', 'esx-sp'), X.btn('plus', 'アニメーションを新しく作る', { cls: 'sm', on: newAnim }), X.btn('dup', '複製', { cls: 'sm', on: dupAnim }), X.btn('del', '削除', { cls: 'sm dng', on: delAnim }), X.btn('ren', '名前を変更(行のダブルクリックでも可)', { cls: 'sm', on: renameAnim }));
    R.alistA = el('div', 'esx-pb esx-scroll'); R.alistA.style.cssText = 'flex:none;max-height:240px;min-height:60px;gap:2px';
    const ph2 = el('div', 'esx-ph', '<span>設定</span>'), b = el('div', 'esx-pb'); b.style.flex = 'none';
    const f = el('div', 'sse-fields'); let a;
    [a, R.aName] = fld('名前', 'text', {}); a.style.gridColumn = '1/-1'; R.aName.style.width = '100%'; R.aName.style.flex = '1'; [a, R.aFps] = fld('FPS', 'number', { min: 1, max: 120, step: 1 }); const af = a; f.append(R.aName.parentElement, af);
    R.aName.onchange = applyAnimProps; R.aFps.onchange = applyAnimProps;
    const lp = el('label', 'esx-lb'); R.aLoop = el('input'); R.aLoop.type = 'checkbox'; R.aLoop.onchange = applyAnimProps; const ls = el('span'); ls.textContent = 'ループする'; ls.style.color = 'var(--tx)'; lp.append(R.aLoop, ls);
    const al = el('label', 'esx-lb', '<span>コマの位置</span>'); R.aAlign = el('select', 'esx-in'); [['c', '中央'], ['bc', '下の中央(足元をそろえる)'], ['tl', '左上']].forEach(([v, t]) => { const o = el('option'); o.value = v; o.textContent = t; R.aAlign.append(o); }); R.aAlign.onchange = applyAnimProps; al.append(R.aAlign);
    R.aInfo = el('div', 'esx-note'); const nt = el('div', 'esx-note'); nt.textContent = '大きさの違うコマは、いちばん大きいコマの枠の中に「コマの位置」で並べて表示します。';
    b.append(f, lp, al, R.aInfo, nt); w.append(ph, R.alistA, ph2, b); R.right.append(w);
  }
  function buildAnimMain() {
    const m = el('div', 'sse-am'); const pw = el('div', 'sse-pvw esx-chk'); R.pv = el('canvas'); pw.append(R.pv);
    const bar = el('div', 'esx-bar'); R.playBtn = X.btn('play', '再生(Space)', { label: '再生', on: togglePlay }); R.pvInfo = el('span', 'esx-note');
    const zi = X.btn('zoomin', 'プレビューを拡大', { on: () => { const an = curAnim(); if (!an) return; const [bw, bh] = animBox(an), W = R.pv.parentElement.clientWidth, H2 = R.pv.parentElement.clientHeight, f1 = Math.min((W - 24) / bw, (H2 - 24) / bh), cur = S.az || (f1 >= 1 ? Math.floor(f1) : f1); S.az = clamp(cur >= 1 ? cur + 1 : cur * 2, 0.1, 32); drawPv(); } });
    const zo = X.btn('zoomout', 'プレビューを縮小', { on: () => { const an = curAnim(); if (!an) return; const [bw, bh] = animBox(an), W = R.pv.parentElement.clientWidth, H2 = R.pv.parentElement.clientHeight, f1 = Math.min((W - 24) / bw, (H2 - 24) / bh), cur = S.az || (f1 >= 1 ? Math.floor(f1) : f1); S.az = clamp(cur > 1 ? cur - 1 : cur / 2, 0.1, 32); drawPv(); } });
    const zf = X.btn('fit', 'プレビューを枠に合わせる', { on: () => { S.az = 0; drawPv(); } });
    bar.append(R.playBtn, zo, zi, zf, R.pvInfo);
    R.strip = el('div', 'sse-strip');
    const b2 = el('div', 'esx-bar'); R.addF = X.btn('plus', 'フレームを追加(選んでいるフレームの右に入ります)', { label: '追加', cls: 'pri', on: () => X.menu(R.addF, [{ h: 'フレームを追加' }, ['選んだ素材(左の一覧)から', addFromAssets, 'image'], ['選んだ切り出し(切り出しタブ)から', addFromCuts, 'scissor'], ['いまの素材の切り出しをすべて', addFromAllCuts, 'grid']]) });
    R.fdur = el('input', 'esx-in'); R.fdur.type = 'number'; R.fdur.min = 0; R.fdur.max = 60000; R.fdur.step = 10; R.fdur.title = '選んだフレームの表示時間(ミリ秒)。0 = FPSの設定に従う';
    R.fdur.onchange = () => { const f = selFrame(); if (f) { f.d = clamp(Math.round(num(R.fdur.value, 0)), 0, 60000); commit(); } };
    R.fdurAll = X.btn('', '選んだフレームの表示時間を、すべてのフレームにそろえる', { cls: 'sm', label: '全てに適用', on: () => { const an = curAnim(), f = selFrame(); if (!an || !f) return; an.frames.forEach((q) => { q.d = f.d; }); commit(); } });
    const dl = el('label', 'esx-lb', '<span>表示時間(ms)</span>'); dl.append(R.fdur, R.fdurAll);
    b2.append(R.addF, X.btn('left', 'フレームを左へ', { on: () => frameOp('left') }), X.btn('right', 'フレームを右へ', { on: () => frameOp('right') }), X.btn('dup', 'フレームを複製', { on: () => frameOp('dup') }), X.btn('del', 'フレームを削除', { cls: 'dng', on: () => frameOp('del') }), X.btn('rotL', '順番を逆にする', { label: '逆順', on: () => frameOp('rev') }), dl);
    m.append(pw, bar, R.strip, b2); new ResizeObserver(() => drawPv()).observe(pw); return m;
  }
  function wsKey(e) { // 切り出し・アニメーションタブのキー操作(シートタブ用の操作と混ざらないように分ける)
    const k = e.key, mod = e.ctrlKey || e.metaKey, kl = k.length === 1 ? k.toLowerCase() : k;
    if (mod && !e.shiftKey && kl === 'z') { e.preventDefault(); undo(); } else if (mod && (kl === 'y' || (e.shiftKey && kl === 'z'))) { e.preventDefault(); redo(); } else if (mod && kl === 's') { e.preventDefault(); saveProject(); }
    else if (S.ws === 'anim') {
      if (k === ' ') { e.preventDefault(); togglePlay(); }
      else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); const an = curAnim(); if (an && an.frames.length) { if (S.playing) stopPlay(); S.fi = clamp(S.fi + (k === 'ArrowLeft' ? -1 : 1), 0, an.frames.length - 1); refreshStrip(); syncAnimBar(); drawPv(); } }
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); const an = curAnim(); if (an && an.frames.length) frameOp('del'); }
      else if (mod && kl === 'd') { e.preventDefault(); const an = curAnim(); if (an && an.frames.length) frameOp('dup'); }
    } else if (S.ws === 'cut') {
      if (k === ' ') { S.space = true; e.preventDefault(); }
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); delCuts(); }
      else if (mod && kl === 'a') { e.preventDefault(); S.cutSel = new Set(curCuts().map((c) => c.id)); refreshCut(); draw(); }
      else if (k === 'Escape') { S.cutSel.clear(); refreshCut(); draw(); }
      else if (!mod && (k === '+' || k === '=')) zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z * 1.25);
      else if (!mod && (k === '-' || k === '_')) zoomAt(R.cv.clientWidth / 2, R.cv.clientHeight / 2, S.z / 1.25);
      else if (!mod && k === '0') fit();
      else if (!mod && kl === 'h') setCutTool('hand'); else if (!mod && kl === 'r') setCutTool('rect'); else if (!mod && kl === 'v') setCutTool('sel');
    }
  }

  /* ============================ 8. 開閉・登録 ============================ */
  function open() {
    build();
    try { global.PaintAudio && global.PaintAudio.stop(); } catch (_) {}
    S.open = true; R.root.hidden = false; X._active = R.root;
    R.root.focus({ preventScroll: true });
    if (matchMedia('(max-width:860px)').matches) { R.left.hidden = true; R.right.hidden = true; }
    refreshAll();
    requestAnimationFrame(() => { fit(); drawPreview(); });
    return Promise.resolve();
  }
  function close() { if (!S.open) return; stopPlay(); S.open = false; G = null; ptrs.clear(); if (R.root) R.root.hidden = true; if (X._active === R.root) X._active = null; }
  global.addEventListener('resize', () => { if (S.open) { draw(); drawPreview(); } });
  global.PaintSprite = { open, close, get state() { return S; }, get project() { return P; }, features: FEATURES, importFiles };
  histReset();
  X.register({ key: 'sprite', label: 'シート', title: 'スプライトシートエディター: 画像を並べてスプライトシートを作る画面へ', menuId: 'sprite_open', icon: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="6" y="6" width="5" height="5"/><rect x="13" y="6" width="5" height="5"/><rect x="6" y="13" width="5" height="5"/><rect x="13" y="13" width="5" height="5"/>', open, close, isOpen: () => S.open, root: () => R.root, onKey });
})(window);
