/* ======================================================================
   paint-mode.js — 絵描きモード(アイビスのようなお絵描き画面)
   コスチュームエディターの上部「絵描き」ボタンから開く全画面の描画モード。
   ・ペン10種類(Gペン/鉛筆/マーカー/筆/エアブラシ/水彩/厚塗り/チョーク/スプレー/カリグラフィー)＋消しゴム
     筆圧・手ブレ補正・太さ/濃度(各ペンごとに記憶)
   ・キャンバスのサイズ変更(数値指定・基準位置・内容を拡大縮小/そのまま)
   ・選択ツール: 投げ縄(指でぐるっと囲む)・四角・自動選択、追加/削除/反転、移動・反転・新規レイヤーへ
   ・レイヤー: 追加/複製/削除/結合/順序/表示/ロック/不透明度/合成モード(乗算・スクリーン・加算 など)/透明度ロック/クリッピング
   ・2本指でズーム・移動、元に戻す/やり直し(ペン・塗りつぶし・選択移動・レイヤー操作すべて)
   ・「完了」でいま編集中のビットマップのコスチュームへ反映(レイヤー・合成モードも保持。元に戻す可)。
     ベクターのコスチュームのときは、新しいビットマップのコスチュームとして追加する
   ※ costume-editor.js の直後に読み込む。C / hist / rs / fin / add / RS / dc / BL など costume-editor.js のグローバルを使う
   ====================================================================== */
(() => {
'use strict';
if (window.PaintMode) return;

/* ---------- 基本 ---------- */
const BMODES = [['source-over', '通常'], ['multiply', '乗算'], ['screen', 'スクリーン'], ['overlay', 'オーバーレイ'], ['darken', '比較(暗)'], ['lighten', '比較(明)'], ['color-dodge', '覆い焼き'], ['color-burn', '焼き込み'], ['hard-light', 'ハードライト'], ['soft-light', 'ソフトライト'], ['difference', '差の絶対値'], ['exclusion', '除外'], ['hue', '色相'], ['saturation', '彩度'], ['color', 'カラー'], ['luminosity', '輝度'], ['lighter', '加算']];
const BMOK = new Set(BMODES.map(b => b[0]));
const BMNAME = Object.fromEntries(BMODES);
const MAXL = 30, MAXSIDE = 4096, MAXPX = 120e6, MAXHIST = 60, HISTBYTES = 300e6;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mkcv = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const g2 = c => c.getContext('2d');
const esc = s => String(s).replace(/[&<>"]/g, m => '&#' + m.charCodeAt(0) + ';');
const hex2rgb = h => { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
const rgb2hex = (r, g, b) => '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
let seq = 0;
const uid = () => 'pm' + Date.now().toString(36) + (++seq).toString(36);

const IC = {
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/>',
  eraser: '<path d="M20 20H9l-5-5a2 2 0 010-2.8L13 3.5a2 2 0 012.8 0l4.7 4.7a2 2 0 010 2.8L11 20"/><path d="M7 11l6 6"/>',
  fill: '<path d="M19 11l-8-8-7 7a2 2 0 000 2.8l5.2 5.2a2 2 0 002.8 0L19 11z"/><path d="M5 12h14"/><path d="M21 16s2 2.3 2 3.6a2 2 0 01-4 0C19 18.3 21 16 21 16z"/>',
  rotL: '<path d="M3 12a9 9 0 109-9 9 9 0 00-6.7 3L3 8"/><path d="M3 3v5h5"/>',
  rotR: '<path d="M21 12a9 9 0 11-9-9 9 9 0 016.7 3L21 8"/><path d="M21 3v5h-5"/>',
  eyedrop: '<path d="M20.5 3.5a2.1 2.1 0 00-3 0L14 7l-1-1-2 2 1 1-7 7-.5 4 4-.5 7-7 1 1 2-2-1-1 3.5-3.5a2.1 2.1 0 000-3z"/>',
  lasso: '<path d="M12 4c5 0 9 2 9 5s-4 5-9 5-9-2-9-5 4-5 9-5z" stroke-dasharray="3 2.5"/><path d="M8.5 13.5c-1.3 2 0 5.5 2 6.5s2.5-2 1.2-4"/>',
  rect: '<rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2.5"/>',
  wand: '<path d="M5 19L16 8"/><path d="M17 3v4M15 5h4M20 11v3M18.5 12.5h3M8 3v2M7 4h2"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  hand: '<path d="M8 12V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7M8 12l-1.3-2a1.5 1.5 0 00-2.5 1.7L7 17c1 2 3 4 6 4h1a5 5 0 005-5v-3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12l9 5 9-5M3 16l9 5 9-5"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" opacity=".45"/><path d="M4 4l16 16"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2" opacity=".5"/><path d="M8 11V8a4 4 0 017.5-2" opacity=".5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
  trash: '<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M5 12l7 7 7-7"/>',
  merge: '<path d="M6 4v5a6 6 0 006 6 6 6 0 006-6V4M12 15v6M9 18l3 3 3-3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  size: '<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>',
  fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  flipH: '<path d="M12 3v18" stroke-dasharray="2.5 2.5"/><path d="M9 7L3 17h6zM15 7l6 10h-6z"/>',
  flipV: '<path d="M3 12h18" stroke-dasharray="2.5 2.5"/><path d="M7 9l10-6v6zM7 15l10 6v-6z" transform="translate(0 0)"/>',
  invert: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 4l16 16M12 4l8 8M4 12l8 8" opacity=".6"/>',
  deselect: '<rect x="4" y="5" width="16" height="14" rx="1" stroke-dasharray="3 2.5"/><path d="M8 9l8 6M16 9l-8 6"/>',
  tolayer: '<rect x="3" y="3" width="12" height="12" rx="1" stroke-dasharray="3 2.5"/><path d="M11 11l4 0 0 4M9 9l8 8" opacity="0"/><path d="M9 9h12v12H9z"/>',
  cut: '<circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M8.5 8L20 19M8.5 16L20 5"/>',
  clip: '<path d="M7 7h10v10H7z"/><path d="M3 12V3h9"/>',
  alpha: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 4v16M4 8h16M4 12h16" opacity=".35"/>',
  touch: '<path d="M9 11V5a1.5 1.5 0 013 0v6M12 10V8.5a1.5 1.5 0 013 0V12M15 11a1.5 1.5 0 013 0v4a6 6 0 01-6 6h-1a6 6 0 01-5-3l-2-3a1.5 1.5 0 012.4-1.7L9 15"/>',
  fillsel: '<rect x="4" y="5" width="16" height="14" rx="1" fill="currentColor" opacity=".55"/>'
};
const svg = (n, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${IC[n] || ''}</svg>`;

/* ---------- ペン10種類 ----------
   t: hard(硬い丸) / soft(ぼかし) / grain(ざらざら) / bristle(毛束) / spray(吹き付け) / nib(平ペン)
   sp: 間隔(直径に対する割合) / ps: 筆圧→太さ / po: 筆圧→濃さ / sd: 速さ→細く / flow: 1つぶの濃さ */
const BRUSHES = [
  { id: 'g', name: 'Gペン', t: 'hard', size: 10, op: 100, sp: .06, ps: .85, po: 0, sd: 0, stab: 3, flow: 1 },
  { id: 'pencil', name: '鉛筆', t: 'grain', size: 7, op: 90, sp: .08, ps: .35, po: .6, sd: 0, stab: 1, flow: .9, hard: .75, gr: .55 },
  { id: 'marker', name: 'マーカー', t: 'hard', size: 26, op: 55, sp: .07, ps: 0, po: 0, sd: 0, stab: 3, flow: 1 },
  { id: 'fude', name: '筆', t: 'hard', size: 30, op: 100, sp: .05, ps: .7, po: .1, sd: .6, stab: 5, flow: 1 },
  { id: 'air', name: 'エアブラシ', t: 'soft', size: 64, op: 45, sp: .07, ps: .2, po: .6, sd: 0, stab: 2, flow: .14, hard: 0 },
  { id: 'water', name: '水彩', t: 'grain', size: 48, op: 50, sp: .06, ps: .2, po: .5, sd: 0, stab: 4, flow: .08, hard: .15, gr: .3 },
  { id: 'oil', name: '厚塗り', t: 'bristle', size: 36, op: 100, sp: .1, ps: .4, po: 0, sd: 0, stab: 4, flow: .9, nb: 16 },
  { id: 'chalk', name: 'チョーク', t: 'grain', size: 28, op: 92, sp: .09, ps: .2, po: .3, sd: 0, stab: 1, flow: .85, hard: .95, gr: .85 },
  { id: 'spray', name: 'スプレー', t: 'spray', size: 70, op: 100, sp: .14, ps: .2, po: .3, sd: 0, stab: 0, flow: 1, dots: 46 },
  { id: 'nib', name: 'カリグラフィー', t: 'nib', size: 18, op: 100, sp: .04, ps: .5, po: 0, sd: 0, stab: 4, flow: 1, ang: -45, ratio: .26 }
];
const ERASER = { id: 'er', name: '消しゴム', t: 'soft', hard: .88, sp: .06, ps: .5, po: 0, sd: 0, flow: 1 };
const BRMAP = Object.fromEntries(BRUSHES.map(b => [b.id, b]));

const col = (c, a) => 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')';
const grainCache = new Map();
function grainFor(gr) {
  const k = Math.round(gr * 20);
  let c = grainCache.get(k);
  if (c) return c;
  c = mkcv(256, 256);
  const x = g2(c), im = x.createImageData(256, 256), d = im.data, s = k / 20;
  for (let i = 0; i < d.length; i += 4) { const v = Math.pow((Math.random() + Math.random()) / 2, .8); d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = Math.round(255 * ((1 - s) + s * v)); }
  x.putImageData(im, 0, 0);
  grainCache.set(k, c);
  return c;
}
let tipCv = mkcv(64, 64);
/* ひと粒(ダブ)を描く。c=描画先, x,y=中心, d=直径, a=濃さ(0〜1) */
function dabAt(c, x, y, d, B, rgb, a, bris) {
  const r = d / 2;
  switch (B.t) {
    case 'hard':
      c.fillStyle = col(rgb, a); c.beginPath(); c.arc(x, y, Math.max(.3, r), 0, 6.2832); c.fill(); break;
    case 'soft': {
      const h = B.hard || 0, g = c.createRadialGradient(x, y, r * h, x, y, Math.max(r, .5));
      g.addColorStop(0, col(rgb, a)); g.addColorStop(1, col(rgb, 0));
      c.fillStyle = g; c.fillRect(x - r - 1, y - r - 1, d + 2, d + 2); break;
    }
    case 'grain': {
      const sz = Math.ceil(d) + 6;
      if (tipCv.width < sz || tipCv.height < sz) { tipCv.width = tipCv.height = Math.max(sz, tipCv.width * 2); }
      const t = g2(tipCv), px = Math.floor(x - sz / 2), py = Math.floor(y - sz / 2);
      t.setTransform(1, 0, 0, 1, 0, 0); t.globalCompositeOperation = 'source-over'; t.globalAlpha = 1; t.clearRect(0, 0, sz, sz);
      dabAt(t, x - px, y - py, d, { t: 'soft', hard: B.hard }, rgb, a);
      t.globalCompositeOperation = 'destination-in';
      const gc = grainFor(B.gr || .5);
      for (let ty = Math.floor(py / 256) * 256; ty < py + sz; ty += 256) for (let tx = Math.floor(px / 256) * 256; tx < px + sz; tx += 256) t.drawImage(gc, tx - px, ty - py);
      t.globalCompositeOperation = 'source-over';
      c.drawImage(tipCv, 0, 0, sz, sz, px, py, sz, sz); break;
    }
    case 'bristle':
      for (const b of bris || []) {
        const br = Math.max(.7, r * b.rs);
        c.fillStyle = col([rgb[0] + b.j, rgb[1] + b.j, rgb[2] + b.j], a * b.ja);
        c.beginPath(); c.arc(x + b.dx * r, y + b.dy * r, br, 0, 6.2832); c.fill();
      } break;
    case 'spray': {
      const n = Math.max(8, Math.round(B.dots * Math.pow(Math.max(d, 8) / 70, 2))), s = Math.max(1, d / 55);
      for (let pass = 0; pass < 3; pass++) {       /* 濃さを3段階にまとめて塗る(1粒ずつ色を作るより速い) */
        c.fillStyle = col(rgb, a * (.4 + .3 * pass));
        for (let i = 0; i < n / 3; i++) { const an = Math.random() * 6.2832, rr = Math.sqrt(Math.random()) * r; c.fillRect(x + Math.cos(an) * rr, y + Math.sin(an) * rr, s, s); }
      } break;
    }
    case 'nib':
      c.save(); c.translate(x, y); c.rotate(B.ang * Math.PI / 180); c.scale(1, B.ratio);
      c.fillStyle = col(rgb, a); c.beginPath(); c.arc(0, 0, Math.max(.4, r), 0, 6.2832); c.fill(); c.restore(); break;
  }
}
const mkBristles = n => Array.from({ length: n }, () => { const an = Math.random() * 6.2832, rr = Math.sqrt(Math.random()) * .85; return { dx: Math.cos(an) * rr, dy: Math.sin(an) * rr, rs: .1 + Math.random() * .1, j: Math.round((Math.random() - .5) * 34), ja: .6 + Math.random() * .4 }; });
/* 太さ・濃さ・間隔の計算 */
const dabSize = (B, size, p, sv) => Math.max(.6, size * (1 - B.ps + B.ps * p) * sv);
const dabAlpha = (B, p) => clamp(B.flow * (1 - B.po + B.po * p), .01, 1);

/* ---------- 状態 ---------- */
const S = {
  tool: 'pen', brush: 'g', color: '#1f1f2e', recent: [], sz: {}, opc: {}, stab: {},
  esize: 24, eop: 100, press: true, pc: 50, psim: true, ps: {}, po: {}, finger: true, fillTol: 24, fillExp: 1, fillAll: false, wandTol: 24, wandAll: false, selMode: 'new', layersOpen: null
};
BRUSHES.forEach(b => { S.sz[b.id] = b.size; S.opc[b.id] = b.op; S.stab[b.id] = b.stab; S.ps[b.id] = b.ps; S.po[b.id] = b.po; });
S.ps.er = ERASER.ps; S.po.er = ERASER.po;
try {
  const j = JSON.parse(localStorage.getItem('pm_cfg') || 'null');
  if (j && typeof j === 'object') {
    if (BRMAP[j.brush]) S.brush = j.brush;
    if (/^#[0-9a-f]{6}$/i.test(j.color)) S.color = j.color;
    if (Array.isArray(j.recent)) S.recent = j.recent.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 10);
    for (const k of ['sz', 'opc', 'stab', 'ps', 'po']) if (j[k]) BRUSHES.forEach(b => { const v = +j[k][b.id]; if (isFinite(v) && (v > 0 || (k !== 'sz' && k !== 'opc' && v >= 0))) S[k][b.id] = v; });
    for (const k of ['ps', 'po']) if (j[k] && isFinite(+j[k].er) && +j[k].er >= 0) S[k].er = clamp(+j[k].er, 0, 1);
    if (typeof j.press === 'boolean') S.press = j.press; if (typeof j.psim === 'boolean') S.psim = j.psim; if (isFinite(+j.pc)) S.pc = clamp(+j.pc, 0, 100);
    if (isFinite(+j.esize)) S.esize = clamp(+j.esize, 1, 400);
    if (isFinite(+j.eop)) S.eop = clamp(+j.eop, 1, 100);
    if (typeof j.finger === 'boolean') S.finger = j.finger;
    if (isFinite(+j.fillTol)) S.fillTol = clamp(+j.fillTol, 0, 100);
    if (isFinite(+j.fillExp)) S.fillExp = clamp(+j.fillExp, 0, 6);
    if (isFinite(+j.wandTol)) S.wandTol = clamp(+j.wandTol, 0, 100);
  }
} catch (e) { }
const saveCfg = () => { try { localStorage.setItem('pm_cfg', JSON.stringify({ brush: S.brush, color: S.color, recent: S.recent, sz: S.sz, opc: S.opc, stab: S.stab, ps: S.ps, po: S.po, press: S.press, pc: S.pc, psim: S.psim, esize: S.esize, eop: S.eop, finger: S.finger, fillTol: S.fillTol, fillExp: S.fillExp, wandTol: S.wandTol })); } catch (e) { } };

let root = null, stage, cvV, cvO, gV, gO, isOpen = false;
let D = null;                       /* ドキュメント {w,h,cx,cy,L:[レイヤー(下→上)],a:選択中のID, src:'b'|'v'} */
let compCv, actTmp, clipTmp, bufCv, mskTmp;
const view = { z: 1, ox: 0, oy: 0, rot: 0 };
let H = { u: [], r: [], grp: null }, modified = false;
let SEL = { mask: null, paths: [], has: false, bb: null }, tint = null, tintDirty = true;
let stk = null, flt = null, lasso = null, eyed = null, panDrag = null, pinch = null, hover = null, spaceDown = false;
const ptrs = new Map();
let needComp = true, needView = true, needOv = true, raf = 0, dashOff = 0, antTimer = 0;
let checkPat = null;

const A = () => D.L.find(l => l.id === D.a) || D.L[D.L.length - 1];
const curSize = () => S.tool === 'eraser' ? S.esize : S.sz[S.brush];
const curOp = () => S.tool === 'eraser' ? S.eop : S.opc[S.brush];

/* ---------- 画面更新(まとめて1フレームに1回) ---------- */
let compFull = true, compR = null;
const kick = () => { if (!raf && isOpen) raf = requestAnimationFrame(frame); };
function sched(c, v, o) { if (c) { needComp = true; compFull = true; } if (v || c) needView = true; if (o || c) needOv = true; kick(); }
function frame() {
  raf = 0; srCache = null;
  if (!isOpen || !D) return;
  let more = false;
  if (stk) {                                   /* 溜まったペン入力を、1フレーム10msまでで順に処理(長い一筆でも固まらない) */
    pumpStroke(10);
    if (stk.fr) { const f = stk.fr; stk.fr = null; if (!compFull) { const r = [f[0], f[1], f[2] - f[0], f[3] - f[1]]; compR = compR ? [Math.min(compR[0], r[0]), Math.min(compR[1], r[1]), Math.max(compR[0] + compR[2], r[0] + r[2]) - Math.min(compR[0], r[0]), Math.max(compR[1] + compR[3], r[1] + r[3]) - Math.min(compR[1], r[1])] : r; } needComp = true; needView = true; }
    more = stk.qi < stk.q.length;
  }
  if (needComp) { compose(compFull ? null : compR); needComp = false; compFull = false; compR = null; }
  if (needView) { drawView(); needView = false; }
  if (needOv) { drawOv(); needOv = false; }
  if (more) kick();
}

/* ---------- 合成 ---------- */
function fitScratch() {
  for (const c of [compCv, actTmp, clipTmp, bufCv, mskTmp]) if (c.width !== D.w || c.height !== D.h) { c.width = D.w; c.height = D.h; }
}
const blit = (x, s, r) => r ? x.drawImage(s, r[0], r[1], r[2], r[3], r[0], r[1], r[2], r[3]) : x.drawImage(s, 0, 0);
const clr = (x, r) => r ? x.clearRect(r[0], r[1], r[2], r[3]) : x.clearRect(0, 0, x.canvas.width, x.canvas.height);
const rst = x => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; };
/* r=[x,y,w,h] を渡すと、その範囲だけ作り直す(描いている最中は、ペンが通った所だけ) */
function layerSrc(l, r) {
  if (l.id !== D.a) return l.cv;
  if (stk) {
    const x = g2(actTmp); rst(x); clr(x, r); blit(x, l.cv, r);
    let b = bufCv;
    if (SEL.has) { const m = g2(mskTmp); rst(m); clr(m, r); blit(m, bufCv, r); m.globalCompositeOperation = 'destination-in'; blit(m, SEL.mask, r); m.globalCompositeOperation = 'source-over'; b = mskTmp; }
    x.globalAlpha = stk.op; x.globalCompositeOperation = stk.erase ? 'destination-out' : (l.al ? 'source-atop' : 'source-over'); blit(x, b, r); rst(x);
    return actTmp;
  }
  if (flt) {
    const x = g2(actTmp); rst(x); x.clearRect(0, 0, D.w, D.h); x.drawImage(flt.base, 0, 0);
    x.setTransform(...flt.m); x.drawImage(flt.fl, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0);
    return actTmp;
  }
  return l.cv;
}
function compose(r) {
  if (r) { r = clampRect([r[0] - 2, r[1] - 2, r[2] + 4, r[3] + 4]); if (r[2] <= 0 || r[3] <= 0) return; }
  const x = g2(compCv); rst(x); clr(x, r);
  let base = null, baseVis = true;
  for (const l of D.L) {
    if (l.clip && !baseVis) continue;      /* 土台のレイヤーが非表示なら、クリッピングされたレイヤーも出さない */
    if (!l.v) { if (!l.clip) { base = null; baseVis = false; } continue; }
    let src = layerSrc(l, r);
    const mine = src, clipped = l.clip && base;
    if (clipped) {
      const t = g2(clipTmp); rst(t); clr(t, r); blit(t, src, r); t.globalCompositeOperation = 'destination-in'; blit(t, base, r); t.globalCompositeOperation = 'source-over';
      src = clipTmp;
    }
    x.globalAlpha = l.o; x.globalCompositeOperation = BMOK.has(l.bm) ? l.bm : 'source-over'; blit(x, src, r);
    if (!l.clip) { base = mine === actTmp ? snapTmp(mine, r) : mine; baseVis = true; }
  }
  rst(x);
}
/* actTmp は使い回すので、クリッピングの土台にするときは別キャンバスにコピーして渡す(ふだんは使わない) */
let baseTmp = null;
function snapTmp(c, r) { if (!baseTmp) baseTmp = mkcv(1, 1); if (baseTmp.width !== c.width || baseTmp.height !== c.height) { baseTmp.width = c.width; baseTmp.height = c.height; r = null; } const x = g2(baseTmp); rst(x); clr(x, r); blit(x, c, r); return baseTmp; }

/* ---------- 画面の描画 ---------- */
function sizeStage() {
  const dpr = window.devicePixelRatio || 1, W = stage.clientWidth, Hh = stage.clientHeight;
  for (const c of [cvV, cvO]) if (c.width !== Math.round(W * dpr) || c.height !== Math.round(Hh * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(Hh * dpr); }
  return dpr;
}
function drawView() {
  const dpr = sizeStage(), W = stage.clientWidth, Hh = stage.clientHeight, { z, ox, oy, rot } = view, c = Math.cos(rot) * z, sn = Math.sin(rot) * z;
  gV.setTransform(dpr, 0, 0, dpr, 0, 0); gV.globalAlpha = 1; gV.globalCompositeOperation = 'source-over';
  gV.fillStyle = '#b9bdc9'; gV.fillRect(0, 0, W, Hh);
  gV.setTransform(dpr * c, dpr * sn, -dpr * sn, dpr * c, dpr * ox, dpr * oy);      /* 以降は「絵の座標」で描く(回転・拡大込み) */
  for (let k = 4; k >= 1; k--) { const g = k * 1.6 / z; gV.fillStyle = 'rgba(0,0,0,.035)'; gV.fillRect(-g, -g + 1.5 / z, D.w + 2 * g, D.h + 2 * g); }   /* 影(ぼかしは重いので重ね塗りで代用) */
  gV.fillStyle = '#fff'; gV.fillRect(0, 0, D.w, D.h);
  if (!checkPat) { const t = mkcv(16, 16), tx = g2(t); tx.fillStyle = '#fff'; tx.fillRect(0, 0, 16, 16); tx.fillStyle = '#dfe1e8'; tx.fillRect(0, 0, 8, 8); tx.fillRect(8, 8, 8, 8); checkPat = gV.createPattern(t, 'repeat'); }
  try { checkPat.setTransform(new DOMMatrix().scale(1 / z)); } catch (e) { }
  gV.fillStyle = checkPat; gV.fillRect(0, 0, D.w, D.h);
  gV.imageSmoothingEnabled = z < 2; gV.imageSmoothingQuality = 'high';
  gV.drawImage(compCv, 0, 0);
  gV.setTransform(dpr, 0, 0, dpr, 0, 0);
}
const toScr = (x, y) => { const c = Math.cos(view.rot), sn = Math.sin(view.rot); return [view.ox + view.z * (x * c - y * sn), view.oy + view.z * (x * sn + y * c)]; };
function pathScr(g, pts, close) { g.beginPath(); pts.forEach((p, i) => { const [sx, sy] = toScr(p[0], p[1]); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); if (close) g.closePath(); }
function dashed(g, pts, close) {
  g.lineWidth = 1.5; g.setLineDash([5, 5]);
  g.strokeStyle = '#000'; g.lineDashOffset = -dashOff; pathScr(g, pts, close); g.stroke();
  g.strokeStyle = '#fff'; g.lineDashOffset = -dashOff + 5; pathScr(g, pts, close); g.stroke();
  g.setLineDash([]);
}
function drawOv() {
  const dpr = sizeStage(), W = stage.clientWidth, Hh = stage.clientHeight;
  gO.setTransform(dpr, 0, 0, dpr, 0, 0); gO.clearRect(0, 0, W, Hh); gO.globalAlpha = 1;
  if (SEL.has && SEL.mask) {
    if (tintDirty) { if (!tint) tint = mkcv(1, 1); tint.width = D.w; tint.height = D.h; const t = g2(tint); t.drawImage(SEL.mask, 0, 0); t.globalCompositeOperation = 'source-in'; t.fillStyle = 'rgba(70,110,255,.26)'; t.fillRect(0, 0, D.w, D.h); t.globalCompositeOperation = 'source-over'; tintDirty = false; }
    { const z = view.z, c = Math.cos(view.rot) * z, sn = Math.sin(view.rot) * z; gO.setTransform(dpr * c, dpr * sn, -dpr * sn, dpr * c, dpr * view.ox, dpr * view.oy); gO.imageSmoothingEnabled = z < 2; gO.drawImage(tint, 0, 0); gO.setTransform(dpr, 0, 0, dpr, 0, 0); }
    for (const p of SEL.paths) dashed(gO, flt ? p.p.map(q => mapPt(q, flt.m)) : p.p, true);
  }
  if (lasso) {
    if (lasso.kind === 'rect') { const a = lasso.pts[0], b = lasso.pts[lasso.pts.length - 1]; dashed(gO, [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]], true); }
    else dashed(gO, lasso.pts, lasso.pts.length > 2);
  }
  if (hover && !panDrag && !pinch && (S.tool === 'pen' || S.tool === 'eraser') && hover.type !== 'touch') {
    const r = Math.max(2.5, curSize() * view.z / 2), [sx, sy] = toScr(hover.x, hover.y);
    gO.lineWidth = 1.5; gO.strokeStyle = 'rgba(255,255,255,.95)'; gO.beginPath(); gO.arc(sx, sy, r + .7, 0, 6.2832); gO.stroke();
    gO.lineWidth = 1; gO.strokeStyle = 'rgba(0,0,0,.8)'; gO.beginPath(); gO.arc(sx, sy, r, 0, 6.2832); gO.stroke();
  }
}
const mapPt = (p, m) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
function startAnts() { clearInterval(antTimer); antTimer = setInterval(() => { if (!isOpen) return; if (SEL.has || lasso) { dashOff = (dashOff + 1) % 10; sched(0, 0, 1); } }, 140); }

/* ---------- 画面の位置合わせ ---------- */
const normRot = r => Math.atan2(Math.sin(r), Math.cos(r));
function fitView() {
  const W = stage.clientWidth, Hh = stage.clientHeight, pad = 18;
  view.rot = 0; view.z = clamp(Math.min((W - pad * 2) / D.w, (Hh - pad * 2) / D.h), .05, 32);
  view.ox = (W - D.w * view.z) / 2; view.oy = (Hh - D.h * view.z) / 2; sched(0, 1, 1); updInfo();
}
let srCache = null;                          /* 位置の取得は重いので、1フレームに1回だけ */
const stageRect = () => srCache || (srCache = stage.getBoundingClientRect());
function toDocXY(sx, sy) { const c = Math.cos(view.rot), sn = Math.sin(view.rot), dx = sx - view.ox, dy = sy - view.oy; return [(dx * c + dy * sn) / view.z, (-dx * sn + dy * c) / view.z]; }
function toDoc(e) { const r = stageRect(); return toDocXY(e.clientX - r.left, e.clientY - r.top); }
/* 絵の点 p が画面の (sx,sy) に来るように位置を合わせる */
function anchorTo(sx, sy, p) { const c = Math.cos(view.rot), sn = Math.sin(view.rot); view.ox = sx - view.z * (p[0] * c - p[1] * sn); view.oy = sy - view.z * (p[0] * sn + p[1] * c); }
function zoomAt(sx, sy, nz) { const p = toDocXY(sx, sy); view.z = clamp(nz, .05, 32); anchorTo(sx, sy, p); sched(0, 1, 1); updInfo(); }
function rotateAt(sx, sy, r) { const p = toDocXY(sx, sy); view.rot = Math.abs(normRot(r)) < .004 ? 0 : normRot(r); anchorTo(sx, sy, p); sched(0, 1, 1); updInfo(); }
const rotateCenter = r => rotateAt(stage.clientWidth / 2, stage.clientHeight / 2, r);

/* ---------- 履歴(元に戻す) ---------- */
function clampRect(r) { let [x, y, w, h] = r; x = Math.floor(x); y = Math.floor(y); w = Math.ceil(w); h = Math.ceil(h); const x1 = clamp(x + w, 0, D.w), y1 = clamp(y + h, 0, D.h); x = clamp(x, 0, D.w); y = clamp(y, 0, D.h); return [x, y, x1 - x, y1 - y]; }
function crop(cv, x, y, w, h) { const c = mkcv(w, h); g2(c).drawImage(cv, x, y, w, h, 0, 0, w, h); return c; }
function histBytes(a) { return a.t === 'px' ? (a.b.width * a.b.height + a.a.width * a.a.height) * 4 : a.t === 'grp' ? a.list.reduce((s, q) => s + histBytes(q), 0) : 0; }
function pushH(a) {
  if (H.grp) { H.grp.push(a); modified = true; return; }
  H.u.push(a); H.r.length = 0; modified = true;
  let tot = H.u.reduce((s, q) => s + histBytes(q), 0);
  while (H.u.length > MAXHIST || (tot > HISTBYTES && H.u.length > 1)) { tot -= histBytes(H.u.shift()); }
  updHist();
}
function group(fn) { const prev = H.grp; H.grp = []; let g; try { fn(); } finally { g = H.grp; H.grp = prev; } if (g.length) pushH(g.length === 1 ? g[0] : { t: 'grp', list: g }); }
function edit(l, rect, fn) {
  const [x, y, w, h] = clampRect(rect); if (w <= 0 || h <= 0) return;
  const b = crop(l.cv, x, y, w, h), c = g2(l.cv); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; fn(c); c.restore();
  pushH({ t: 'px', lid: l.id, x, y, w, h, b, a: crop(l.cv, x, y, w, h) }); thumbDirty(l.id);
}
function snapDoc() { return { w: D.w, h: D.h, a: D.a, cx: D.cx, cy: D.cy, L: D.L.map(l => Object.assign({}, l)) }; }
function setDoc(s) {
  const resized = s.w !== D.w || s.h !== D.h;
  D.w = s.w; D.h = s.h; D.a = s.a; D.cx = s.cx; D.cy = s.cy; D.L = s.L.map(l => Object.assign({}, l));
  if (resized) { fitScratch(); selClear(true); }
}
function docChange(fn) { const b = snapDoc(); fn(); pushH({ t: 'doc', b, a: snapDoc() }); buildLayers(); sched(1); }
function run(a, un) {
  if (a.t === 'px') { const l = D.L.find(q => q.id === a.lid); if (!l) return; const c = g2(l.cv); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(a.x, a.y, a.w, a.h); c.drawImage(un ? a.b : a.a, a.x, a.y); c.restore(); thumbDirty(l.id); }
  else if (a.t === 'doc') { const w0 = D.w; setDoc(un ? a.b : a.a); if (w0 !== D.w) fitView(); buildLayers(); }
  else if (a.t === 'grp') { const L = un ? [...a.list].reverse() : a.list; L.forEach(q => run(q, un)); }
}
function undo() { cancelLive(); const a = H.u.pop(); if (!a) return; run(a, true); H.r.push(a); modified = true; afterHist(); }
function redo() { cancelLive(); const a = H.r.pop(); if (!a) return; run(a, false); H.u.push(a); modified = true; afterHist(); }
function afterHist() { updHist(); buildLayers(); sched(1); }

/* ---------- 選択範囲 ---------- */
function ensureSelMask() { if (!SEL.mask) SEL.mask = mkcv(D.w, D.h); if (SEL.mask.width !== D.w || SEL.mask.height !== D.h) { SEL.mask.width = D.w; SEL.mask.height = D.h; } }
function maskScan() {
  if (!SEL.mask) return null;
  const d = g2(SEL.mask).getImageData(0, 0, D.w, D.h).data, w = D.w, h = D.h;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) { let row = y * w * 4 + 3; for (let x = 0; x < w; x++, row += 4) if (d[row] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
  return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
function selCommitState() { SEL.bb = maskScan(); SEL.has = !!SEL.bb; if (!SEL.has) SEL.paths = []; tintDirty = true; updSel(); sched(0, 0, 1); }
function selClear(silent) { SEL.has = false; SEL.paths = []; SEL.bb = null; if (SEL.mask) g2(SEL.mask).clearRect(0, 0, SEL.mask.width, SEL.mask.height); tintDirty = true; if (!silent) { updSel(); sched(0, 0, 1); } }
function selApply(mode, drawFn, path) {
  if (mode === 'sub' && !SEL.has) return;
  ensureSelMask();
  const x = g2(SEL.mask);
  if (mode === 'new' || !SEL.has) { x.clearRect(0, 0, D.w, D.h); SEL.paths = []; }
  x.save(); x.fillStyle = '#000'; x.globalCompositeOperation = mode === 'sub' ? 'destination-out' : 'source-over'; drawFn(x); x.restore();
  if (path) SEL.paths.push({ p: path, sub: mode === 'sub' });
  selCommitState();
}
function selInvert() {
  ensureSelMask(); const x = g2(SEL.mask); x.save(); x.globalCompositeOperation = 'xor'; x.fillStyle = '#000'; x.fillRect(0, 0, D.w, D.h); x.restore();
  SEL.paths.push({ p: [[0, 0], [D.w, 0], [D.w, D.h], [0, D.h]], sub: false }); selCommitState();
}
const selRect = () => SEL.has ? SEL.bb : [0, 0, D.w, D.h];
function lassoEnd() {
  const L = lasso; lasso = null;
  if (!L) return;
  const pts = L.pts;
  if (L.kind === 'rect') {
    const a = pts[0], b = pts[pts.length - 1], x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), x1 = Math.max(a[0], b[0]), y1 = Math.max(a[1], b[1]);
    if (x1 - x0 < 2 || y1 - y0 < 2) { if (SEL.has) selClear(); sched(0, 0, 1); return; }
    selApply(S.selMode, x => x.fillRect(x0, y0, x1 - x0, y1 - y0), [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  } else {
    let ar = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; ar += p[0] * q[1] - q[0] * p[1]; }
    if (pts.length < 3 || Math.abs(ar) / 2 < 4) { if (SEL.has) selClear(); sched(0, 0, 1); return; }
    selApply(S.selMode, x => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); x.fill(); }, pts);
  }
  sched(0, 0, 1);
}
/* 選択範囲の中身を取り出す(移動・反転用) */
function lift(l) {
  const before = mkcv(D.w, D.h); g2(before).drawImage(l.cv, 0, 0);
  const m = SEL.has ? SEL.mask : null;
  const fl = mkcv(D.w, D.h), fx = g2(fl); fx.drawImage(l.cv, 0, 0); if (m) { fx.globalCompositeOperation = 'destination-in'; fx.drawImage(m, 0, 0); }
  const base = mkcv(D.w, D.h), bx = g2(base); bx.drawImage(l.cv, 0, 0); if (m) { bx.globalCompositeOperation = 'destination-out'; bx.drawImage(m, 0, 0); } else bx.clearRect(0, 0, D.w, D.h);
  return { fl, base, before };
}
function placeLift(l, f, m) {
  const x = g2(l.cv); x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, D.w, D.h); x.drawImage(f.base, 0, 0); x.setTransform(...m); x.drawImage(f.fl, 0, 0); x.restore();
  pushH({ t: 'px', lid: l.id, x: 0, y: 0, w: D.w, h: D.h, b: f.before, a: crop(l.cv, 0, 0, D.w, D.h) }); thumbDirty(l.id);
  if (SEL.has) {
    const nm = mkcv(D.w, D.h), nx = g2(nm); nx.setTransform(...m); nx.drawImage(SEL.mask, 0, 0); SEL.mask = nm;
    SEL.paths = SEL.paths.map(p => ({ p: p.p.map(q => mapPt(q, m)), sub: p.sub })); selCommitState();
  }
}
function layerOk(l, quiet) {
  if (!l || !l.v) { if (!quiet) note('非表示のレイヤーには描けません'); return false; }
  if (l.lk) { if (!quiet) note('ロック中のレイヤーは編集できません'); return false; }
  return true;
}
function flipSel(h) {
  const l = A(); if (!layerOk(l)) return;
  const r = selRect(), f = lift(l), m = h ? [-1, 0, 0, 1, 2 * r[0] + r[2], 0] : [1, 0, 0, -1, 0, 2 * r[1] + r[3]];
  placeLift(l, f, m); sched(1);
}
function selToLayer(cut) {
  if (!SEL.has) return; const src = A(); if (!src) return;
  if (D.L.length >= MAXL) { note('レイヤーは最大' + MAXL + '枚までです'); return; }
  if (cut && !layerOk(src)) return;
  if (!roomFor(1)) return;
  group(() => {
    const cv = mkcv(D.w, D.h), x = g2(cv); x.drawImage(src.cv, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(SEL.mask, 0, 0);
    if (cut) edit(src, SEL.bb, c => { c.globalCompositeOperation = 'destination-out'; c.drawImage(SEL.mask, 0, 0); });
    docChange(() => { const n = newLayer(layerName(), cv); D.L.splice(D.L.indexOf(src) + 1, 0, n); D.a = n.id; });
  });
}
function selFill() {
  const l = A(); if (!SEL.has || !layerOk(l)) return; const rgb = hex2rgb(S.color);
  edit(l, SEL.bb, c => {
    const t = g2(mskTmp); t.setTransform(1, 0, 0, 1, 0, 0); t.globalAlpha = 1; t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, D.w, D.h); t.fillStyle = col(rgb, 1); t.fillRect(0, 0, D.w, D.h); t.globalCompositeOperation = 'destination-in'; t.drawImage(SEL.mask, 0, 0); t.globalCompositeOperation = 'source-over';
    c.globalCompositeOperation = l.al ? 'source-atop' : 'source-over'; c.drawImage(mskTmp, 0, 0);
  }); sched(1); useColor(S.color);
}
function selClearPixels() {
  const l = A(); if (!SEL.has || !layerOk(l)) return;
  edit(l, SEL.bb, c => { c.globalCompositeOperation = 'destination-out'; c.drawImage(SEL.mask, 0, 0); }); sched(1);
}

/* ---------- ブラシ ---------- */
const pcv = p => Math.pow(clamp(p, 0, 1), Math.pow(2, (50 - S.pc) / 25));     /* 筆圧の感度カーブ(感度が高いほど軽いタッチでも濃く・太く) */
function beginStroke(e, erase) {
  const l = A(); if (!layerOk(l)) return false;
  const bid = erase ? 'er' : S.brush, B = Object.assign({}, erase ? ERASER : BRMAP[S.brush], { ps: S.ps[bid], po: S.po[bid] });
  const size = erase ? S.esize : S.sz[S.brush], op = (erase ? S.eop : S.opc[S.brush]) / 100;
  const p = toDoc(e), pen = e.pointerType === 'pen', sim = S.press && !pen && S.psim;
  const pr = !S.press ? 1 : pen ? clamp(e.pressure || .5, .05, 1) : sim ? .35 : 1;
  const stab = erase ? 1 : S.stab[S.brush], k = 1 / (1 + stab * 1.4);
  stk = { pid: e.pointerId, B, erase, op, size, rgb: hex2rgb(S.color), k, sx: p[0], sy: p[1], lx: p[0], ly: p[1], lp: pr, carry: 0, sv: 1, lt: e.timeStamp, rx: p[0], ry: p[1], rp: pr, pf: pr, pen, sim, trav: 0, dx: 0, dy: 0, lv: 0, x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, fr: null, q: [], qi: 0, bris: B.t === 'bristle' ? mkBristles(B.nb) : null, n: 0 };
  fitScratch(); dabNow(p[0], p[1], pcv(pr));
  stk.carry = Math.max(.5, B.sp * dabSize(B, size, pcv(pr), 1));
  showPv(pcv(pr)); sched(1); return true;
}
function dabNow(x, y, p) {
  const s = stk, d = dabSize(s.B, s.size, p, s.sv), a = dabAlpha(s.B, p), r = d / 2 + 3;
  dabAt(g2(bufCv), x, y, d, s.B, s.rgb, a, s.bris);
  s.x0 = Math.min(s.x0, x - r); s.y0 = Math.min(s.y0, y - r); s.x1 = Math.max(s.x1, x + r); s.y1 = Math.max(s.y1, y + r); s.n++;
  const f = s.fr; if (f) { if (x - r < f[0]) f[0] = x - r; if (y - r < f[1]) f[1] = y - r; if (x + r > f[2]) f[2] = x + r; if (y + r > f[3]) f[3] = y + r; } else s.fr = [x - r, y - r, x + r, y + r];
}
function strokeTo(x, y, p) {
  const s = stk, dx = x - s.lx, dy = y - s.ly, dist = Math.hypot(dx, dy);
  if (dist < .01) return;
  const d0 = dabSize(s.B, s.size, (s.lp + p) / 2, s.sv), step = Math.max(s.B.t === 'hard' || s.B.t === 'nib' ? .5 : .9, s.B.sp * d0);
  let t = s.carry;
  while (t <= dist) { const f = t / dist; dabNow(s.lx + dx * f, s.ly + dy * f, s.lp + (p - s.lp) * f); t += step; }
  s.carry = t - dist; s.lx = x; s.ly = y; s.lp = p;
}
/* ペンの動きは一度キューに入れて、描画フレームごとに時間内で処理する */
function qInput(e) {
  const s = stk; if (!s) return;
  const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
  for (const v of (evs && evs.length ? evs : [e])) { const q = toDoc(v); s.q.push([q[0], q[1], v.pressure, v.timeStamp]); }
  kick();
}
function strokeStep(it) {
  const s = stk, dt = Math.max(1, it[3] - s.lt), dist = Math.hypot(it[0] - s.rx, it[1] - s.ry), v = dist * view.z / dt;   /* v=画面上の速さ(px/ms) */
  let p = 1;
  if (S.press) {
    if (s.pen) p = it[2] > 0 ? clamp(it[2], .05, 1) : s.pf;
    else if (s.sim) p = clamp(1.12 - v * .34, .3, 1) * clamp(.35 + .65 * s.trav / Math.max(10, s.size * 1.2), .35, 1);   /* 指・マウス: ゆっくり=濃く太く、始まりは細く */
  }
  s.pf += (p - s.pf) * (s.pen ? .55 : .3);
  if (s.B.sd) s.sv += (clamp(1 - s.B.sd * Math.min(1, v / 2.2), .25, 1) - s.sv) * .25;
  if (dist > .01) { s.dx = s.dx * .6 + (it[0] - s.rx) / dist * .4; s.dy = s.dy * .6 + (it[1] - s.ry) / dist * .4; }
  s.lv = v; s.trav += dist; s.lt = it[3]; s.rx = it[0]; s.ry = it[1]; s.rp = s.pf;
  s.sx += (it[0] - s.sx) * s.k; s.sy += (it[1] - s.sy) * s.k;
  strokeTo(s.sx, s.sy, pcv(s.pf));
}
function pumpStroke(ms) {
  const s = stk, t0 = performance.now();
  while (s.qi < s.q.length && performance.now() - t0 < ms) strokeStep(s.q[s.qi++]);
  if (s.qi >= s.q.length) { s.q.length = 0; s.qi = 0; }
  showPv(pcv(s.pf));
}
let pvEl = null;
function showPv(p) { if (!pvEl && root) pvEl = $q('#pm_pvb'); if (pvEl) pvEl.style.width = Math.round(clamp(p, 0, 1) * 100) + '%'; }
function endStroke() {
  const s = stk; if (!s) return;
  while (s.qi < s.q.length) strokeStep(s.q[s.qi++]);
  for (let i = 0; i < 60 && Math.hypot(s.rx - s.sx, s.ry - s.sy) > .6; i++) { s.sx += (s.rx - s.sx) * Math.max(s.k, .3); s.sy += (s.ry - s.sy) * Math.max(s.k, .3); strokeTo(s.sx, s.sy, pcv(s.rp)); }
  strokeTo(s.rx, s.ry, pcv(s.rp));
  if (s.sim && !s.erase && s.lv > .12 && s.trav > s.size * .6 && (s.dx || s.dy)) {          /* 指・マウスの筆圧風: 動いたまま離したら、すっと細くして抜く */
    const len = Math.min(s.size * 1.1, 48), n = 7;
    for (let i = 1; i <= n; i++) { const f = i / n; strokeTo(s.rx + s.dx * len * f, s.ry + s.dy * len * f, pcv(s.pf * (1 - f * f * .92))); }
  }
  const l = A(), rect = [s.x0 - 1, s.y0 - 1, s.x1 - s.x0 + 2, s.y1 - s.y0 + 2], [rx, ry, rw, rh] = clampRect(rect);
  if (rw > 0 && rh > 0 && l && layerOk(l, true)) {
    let src = bufCv;
    if (SEL.has) { const m = g2(mskTmp); m.setTransform(1, 0, 0, 1, 0, 0); m.globalAlpha = 1; m.globalCompositeOperation = 'source-over'; m.clearRect(rx, ry, rw, rh); m.drawImage(bufCv, rx, ry, rw, rh, rx, ry, rw, rh); m.globalCompositeOperation = 'destination-in'; m.drawImage(SEL.mask, rx, ry, rw, rh, rx, ry, rw, rh); m.globalCompositeOperation = 'source-over'; src = mskTmp; }
    edit(l, [rx, ry, rw, rh], c => { c.globalAlpha = s.op; c.globalCompositeOperation = s.erase ? 'destination-out' : (l.al ? 'source-atop' : 'source-over'); c.drawImage(src, rx, ry, rw, rh, rx, ry, rw, rh); });
    if (!s.erase) useColor(S.color);
  }
  const bx = g2(bufCv); bx.setTransform(1, 0, 0, 1, 0, 0); bx.globalAlpha = 1; bx.globalCompositeOperation = 'source-over'; bx.clearRect(rx, ry, rw, rh);
  stk = null; showPv(0); sched(1);
}

/* ---------- 塗りつぶし・自動選択 ---------- */
function refImage(all) {
  if (all) { compose(); return g2(compCv).getImageData(0, 0, D.w, D.h); }
  const l = A(); return g2(l.cv).getImageData(0, 0, D.w, D.h);
}
function flood(im, sx, sy, tol) {
  const w = im.width, h = im.height, d = im.data, m = new Uint8Array(w * h), T = tol * 2.55;
  const i0 = (sy * w + sx) * 4, r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3];
  const match = i => { const a = d[i + 3]; if (a0 < 8 && a < 8) return true; return Math.abs(d[i] - r0) <= T && Math.abs(d[i + 1] - g0) <= T && Math.abs(d[i + 2] - b0) <= T && Math.abs(a - a0) <= T; };
  const st = [sx, sy]; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  while (st.length) {
    const y = st.pop(), x = st.pop(); let xl = x;
    if (m[y * w + x] || !match((y * w + x) * 4)) continue;
    while (xl >= 0 && !m[y * w + xl] && match((y * w + xl) * 4)) xl--; xl++;
    let xr = x; while (xr < w && !m[y * w + xr] && match((y * w + xr) * 4)) xr++; xr--;
    for (let i = xl; i <= xr; i++) m[y * w + i] = 1;
    if (xl < x0) x0 = xl; if (xr > x1) x1 = xr; if (y < y0) y0 = y; if (y > y1) y1 = y;
    for (const ny of [y - 1, y + 1]) { if (ny < 0 || ny >= h) continue; let ins = false; for (let i = xl; i <= xr; i++) { const ok = !m[ny * w + i] && match((ny * w + i) * 4); if (ok && !ins) { st.push(i, ny); ins = true; } else if (!ok) ins = false; } }
  }
  return { m, w, h, x0, y0, x1, y1 };
}
function maskCanvas(f) {
  const c = mkcv(f.w, f.h), x = g2(c), im = x.createImageData(f.w, f.h), d = im.data, m = f.m;
  for (let i = 0; i < m.length; i++) if (m[i]) d[i * 4 + 3] = 255;
  x.putImageData(im, 0, 0); return c;
}
function bucket(p) {
  const l = A(); if (!layerOk(l)) return;
  const sx = Math.floor(p[0]), sy = Math.floor(p[1]); if (sx < 0 || sy < 0 || sx >= D.w || sy >= D.h) return;
  if (SEL.has && g2(SEL.mask).getImageData(sx, sy, 1, 1).data[3] === 0) { note('選択範囲の外です'); return; }
  const f = flood(refImage(S.fillAll), sx, sy, S.fillTol); if (f.x1 < 0) return;
  let mc = maskCanvas(f);
  const n = Math.round(S.fillExp);
  if (n > 0) { const o = mkcv(D.w, D.h), ox = g2(o); for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) if (dx * dx + dy * dy <= n * n + .5) ox.drawImage(mc, dx, dy); mc = o; }
  const mx = g2(mc); mx.globalCompositeOperation = 'source-in'; mx.fillStyle = S.color; mx.fillRect(0, 0, D.w, D.h); mx.globalCompositeOperation = 'source-over';
  if (SEL.has) { mx.globalCompositeOperation = 'destination-in'; mx.drawImage(SEL.mask, 0, 0); mx.globalCompositeOperation = 'source-over'; }
  edit(l, [f.x0 - n - 1, f.y0 - n - 1, f.x1 - f.x0 + 2 * n + 3, f.y1 - f.y0 + 2 * n + 3], c => { c.globalCompositeOperation = l.al ? 'source-atop' : 'source-over'; c.drawImage(mc, 0, 0); });
  useColor(S.color); sched(1);
}
function wand(p) {
  const sx = Math.floor(p[0]), sy = Math.floor(p[1]); if (sx < 0 || sy < 0 || sx >= D.w || sy >= D.h) return;
  const f = flood(refImage(S.wandAll), sx, sy, S.wandTol); if (f.x1 < 0) return;
  const mc = maskCanvas(f); selApply(S.selMode, x => x.drawImage(mc, 0, 0), null);
}
function pickColor(e) {
  const p = toDoc(e), x = Math.floor(p[0]), y = Math.floor(p[1]); if (x < 0 || y < 0 || x >= D.w || y >= D.h) return;
  compose(); const d = g2(compCv).getImageData(x, y, 1, 1).data; if (d[3] === 0) return;
  setColor(rgb2hex(d[0], d[1], d[2]), true);
}

/* ---------- 移動ツール ---------- */
function beginMove(e) {
  const l = A(); if (!layerOk(l)) return false;
  const p = toDoc(e), f = lift(l);
  flt = { pid: e.pointerId, x0: p[0], y0: p[1], m: [1, 0, 0, 1, 0, 0], ...f, l }; sched(1); return true;
}
function endMove() {
  const f = flt; if (!f) return;
  const moved = Math.abs(f.m[4]) > .01 || Math.abs(f.m[5]) > .01;
  flt = null;
  if (moved) { const m = f.m.slice(); m[4] = Math.round(m[4]); m[5] = Math.round(m[5]); placeLift(f.l, f, m); }
  sched(1);
}
function cancelLive() {
  if (stk) { const bx = g2(bufCv); bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, D.w, D.h); stk = null; }
  flt = null; lasso = null; eyed = null; sched(1);
}

/* ---------- 入力(ポインター) ---------- */
const isSelTool = t => t === 'lasso' || t === 'rect' || t === 'wand';
function onDown(e) {
  if (!D || (e.target.closest && e.target.closest('#pm_selbar'))) return;
  e.preventDefault();
  if (document.activeElement && root.contains(document.activeElement) && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
  try { stage.setPointerCapture(e.pointerId); } catch (_) { }
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, type: e.pointerType });
  const touches = [...ptrs.values()].filter(q => q.type === 'touch');
  if (e.pointerType === 'touch' && touches.length >= 2) { cancelLive(); panDrag = null; startPinch(); return; }
  if (pinch) return;
  const mid = e.button === 1 || e.button === 2;
  const fingerOff = e.pointerType === 'touch' && !S.finger && (S.tool === 'pen' || S.tool === 'eraser' || S.tool === 'fill' || S.tool === 'move');
  if (spaceDown || mid || S.tool === 'hand' || fingerOff) { panDrag = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: view.ox, oy: view.oy }; return; }
  const p = toDoc(e);
  switch (S.tool) {
    case 'pen': beginStroke(e, false); break;
    case 'eraser': beginStroke(e, true); break;
    case 'fill': bucket(p); break;
    case 'eyedrop': eyed = { pid: e.pointerId }; pickColor(e); break;
    case 'lasso': lasso = { pid: e.pointerId, kind: 'free', pts: [p] }; sched(0, 0, 1); break;
    case 'rect': lasso = { pid: e.pointerId, kind: 'rect', pts: [p, p] }; sched(0, 0, 1); break;
    case 'wand': wand(p); break;
    case 'move': beginMove(e); break;
  }
}
function onMove(e) {
  const q = ptrs.get(e.pointerId);
  if (q) { q.x = e.clientX; q.y = e.clientY; }
  if (e.pointerType !== 'touch' || !q) { const p = toDoc(e); hover = { x: p[0], y: p[1], type: e.pointerType }; if (!stk) sched(0, 0, 1); }
  if (pinch) { updPinch(); return; }
  if (panDrag && panDrag.id === e.pointerId) { view.ox = panDrag.ox + e.clientX - panDrag.x; view.oy = panDrag.oy + e.clientY - panDrag.y; sched(0, 1, 1); return; }
  if (stk && stk.pid === e.pointerId) { qInput(e); return; }
  if (lasso && lasso.pid === e.pointerId) {
    const p = toDoc(e);
    if (lasso.kind === 'rect') lasso.pts[1] = p;
    else { const a = lasso.pts[lasso.pts.length - 1]; if (Math.hypot(p[0] - a[0], p[1] - a[1]) * view.z >= 2.5) lasso.pts.push(p); }
    sched(0, 0, 1); return;
  }
  if (flt && flt.pid === e.pointerId) { const p = toDoc(e); flt.m = [1, 0, 0, 1, p[0] - flt.x0, p[1] - flt.y0]; sched(1); return; }
  if (eyed && eyed.pid === e.pointerId) pickColor(e);
}
function onUp(e) {
  const had = ptrs.delete(e.pointerId);
  try { stage.releasePointerCapture(e.pointerId); } catch (_) { }
  if (pinch) { if ([...ptrs.values()].filter(q => q.type === 'touch').length < 2) { pinch = null; const rest = [...ptrs.entries()].find(([, v]) => v.type === 'touch'); if (rest) panDrag = null; } return; }
  if (panDrag && panDrag.id === e.pointerId) { panDrag = null; return; }
  if (stk && stk.pid === e.pointerId) { if (e.type === 'pointercancel') cancelLive(); else endStroke(); return; }
  if (lasso && lasso.pid === e.pointerId) { if (e.type === 'pointercancel') { lasso = null; sched(0, 0, 1); } else lassoEnd(); return; }
  if (flt && flt.pid === e.pointerId) { if (e.type === 'pointercancel') cancelLive(); else endMove(); return; }
  if (eyed && eyed.pid === e.pointerId) { eyed = null; useColor(S.color); }
}
function startPinch() {
  const t = [...ptrs.values()].filter(q => q.type === 'touch').slice(0, 2), r = stageRect();
  const cx = (t[0].x + t[1].x) / 2 - r.left, cy = (t[0].y + t[1].y) / 2 - r.top, d = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) || 1;
  pinch = { d, z: view.z, a: Math.atan2(t[1].y - t[0].y, t[1].x - t[0].x), rot: view.rot, rotOn: false, p: toDocXY(cx, cy) };
}
function updPinch() {
  const t = [...ptrs.values()].filter(q => q.type === 'touch').slice(0, 2); if (t.length < 2 || !pinch) return;
  const r = stageRect(), cx = (t[0].x + t[1].x) / 2 - r.left, cy = (t[0].y + t[1].y) / 2 - r.top, d = Math.hypot(t[0].x - t[1].x, t[0].y - t[1].y) || 1, a = Math.atan2(t[1].y - t[0].y, t[1].x - t[0].x);
  view.z = clamp(pinch.z * d / pinch.d, .05, 32);
  let da = normRot(a - pinch.a);
  if (!pinch.rotOn && Math.abs(da) > .17) { pinch.rotOn = true; pinch.a = a; da = 0; }    /* 約10°以上ひねったら回転開始(拡大縮小だけのときは回らない) */
  if (pinch.rotOn) { let rr = normRot(pinch.rot + da); if (Math.abs(rr) < .07) rr = 0; view.rot = rr; }   /* 0°の近くでは吸着 */
  anchorTo(cx, cy, pinch.p); sched(0, 1, 1); updInfo();
}
function onWheel(e) {
  e.preventDefault(); const r = stageRect(), sx = e.clientX - r.left, sy = e.clientY - r.top;
  if (e.altKey) rotateAt(sx, sy, view.rot + e.deltaY * .002);
  else if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX) && !e.shiftKey) zoomAt(sx, sy, view.z * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015)));
  else { view.ox -= e.deltaX; view.oy -= e.deltaY; sched(0, 1, 1); }
}

/* ---------- レイヤー ---------- */
function newLayer(n, cv) { return { id: uid(), n, v: true, lk: false, o: 1, bm: 'source-over', al: false, clip: false, cv: cv || mkcv(D.w, D.h) }; }
function layerName() { const u = new Set(D.L.map(l => l.n)); for (let i = 1; ; i++) if (!u.has('レイヤー' + i)) return 'レイヤー' + i; }
function roomFor(n) {
  if (D.L.length + n > MAXL) { note('レイヤーは最大' + MAXL + '枚までです'); return false; }
  if ((D.L.length + n + 7) * D.w * D.h > MAXPX) { note('画像が大きいため、これ以上レイヤーを増やせません'); return false; }
  return true;
}
const aIdx = () => D.L.indexOf(A());
function addLayer() { if (!roomFor(1)) return; docChange(() => { const n = newLayer(layerName()), i = aIdx(); D.L.splice(i + 1, 0, n); D.a = n.id; }); }
function dupLayer() {
  if (!roomFor(1)) return;
  docChange(() => { const l = A(), cv = mkcv(D.w, D.h); g2(cv).drawImage(l.cv, 0, 0); const n = Object.assign({}, l, { id: uid(), n: l.n + ' のコピー', cv, lk: false }); D.L.splice(D.L.indexOf(l) + 1, 0, n); D.a = n.id; });
}
function delLayer() {
  if (D.L.length < 2) { note('最後の1枚は削除できません'); return; }
  const l = A(); if (l.lk) { note('ロック中のレイヤーは削除できません'); return; }
  docChange(() => { const i = D.L.indexOf(l); D.L.splice(i, 1); D.a = D.L[Math.max(0, i - 1)].id; });
}
function moveLayer(d) { const i = aIdx(), j = i + d; if (j < 0 || j >= D.L.length) return; docChange(() => { const L = D.L; [L[i], L[j]] = [L[j], L[i]]; }); }
function mergeDown() {
  const i = aIdx(); if (i < 1) { note('いちばん下のレイヤーは、下に結合できません'); return; }
  const a = D.L[i], b = D.L[i - 1];
  if (a.lk || b.lk) { note('ロック中のレイヤーは結合できません'); return; }
  if (!a.v || !b.v) { note('非表示のレイヤーは結合できません'); return; }
  docChange(() => {
    const cv = mkcv(D.w, D.h), x = g2(cv); x.drawImage(b.cv, 0, 0);
    const t = a.clip && !b.clip ? (() => { const c = mkcv(D.w, D.h), q = g2(c); q.drawImage(a.cv, 0, 0); q.globalCompositeOperation = 'destination-in'; q.drawImage(b.cv, 0, 0); return c; })() : a.cv;
    x.globalAlpha = a.o; x.globalCompositeOperation = BMOK.has(a.bm) ? a.bm : 'source-over'; x.drawImage(t, 0, 0);
    const n = Object.assign({}, b, { id: uid(), cv }); D.L.splice(i - 1, 2, n); D.a = n.id;
  });
}
const layerSet = (l, k, v) => docChange(() => { l[k] = v; });
let propBefore = null;
function propBegin() { if (!propBefore) propBefore = snapDoc(); }
function propEnd() { if (!propBefore) return; const b = propBefore; propBefore = null; pushH({ t: 'doc', b, a: snapDoc() }); }
function buildLayers() {
  if (!root || !D) return;
  const wrap = $q('#pm_ll'); wrap.innerHTML = '';
  for (let k = D.L.length - 1; k >= 0; k--) {
    const l = D.L[k], r = document.createElement('div');
    r.className = 'pm-lr' + (l.id === D.a ? ' on' : '') + (l.v ? '' : ' hd') + (l.clip ? ' cl' : ''); r.dataset.id = l.id; r.setAttribute('role', 'button'); r.setAttribute('aria-pressed', l.id === D.a);
    r.innerHTML = `<button type="button" class="pm-ib" data-a="v" title="表示/非表示" aria-label="表示/非表示">${svg(l.v ? 'eye' : 'eyeoff', 18)}</button><canvas width="40" height="30"></canvas><span class="pm-ln"><b>${esc(l.n)}</b><small>${BMNAME[l.bm] || '通常'}${l.o < 1 ? ' ' + Math.round(l.o * 100) + '%' : ''}${l.clip ? ' ・クリップ' : ''}${l.al ? ' ・α固定' : ''}</small></span><button type="button" class="pm-ib" data-a="k" title="ロック/解除" aria-label="ロック/解除">${svg(l.lk ? 'lock' : 'unlock', 18)}</button>`;
    wrap.append(r);
  }
  thumbsAll(); syncLayerCtl();
}
function syncLayerCtl() {
  const l = A(); if (!l) return;
  const r = $q('#pm_lo'), n = $q('#pm_lon'), b = $q('#pm_lbm');
  if (document.activeElement !== r) r.value = Math.round(l.o * 100); if (document.activeElement !== n) n.value = Math.round(l.o * 100);
  b.value = BMOK.has(l.bm) ? l.bm : 'source-over';
  $q('#pm_lal').classList.toggle('on', !!l.al); $q('#pm_lcl').classList.toggle('on', !!l.clip);
  $q('#pm_lup').disabled = aIdx() >= D.L.length - 1; $q('#pm_ldn').disabled = aIdx() < 1; $q('#pm_ldl').disabled = D.L.length < 2;
}
const thumbQ = new Set(); let thumbT = 0;
function thumbDirty(id) { thumbQ.add(id); clearTimeout(thumbT); thumbT = setTimeout(() => { thumbQ.clear(); thumbsAll(); }, 160); }
function thumbsAll() {
  if (!root || !D) return;
  root.querySelectorAll('#pm_ll .pm-lr').forEach(r => {
    const l = D.L.find(q => q.id === r.dataset.id), c = r.querySelector('canvas'); if (!l || !c) return;
    const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    const k = Math.min(c.width / D.w, c.height / D.h), w = D.w * k, h = D.h * k, ox = (c.width - w) / 2, oy = (c.height - h) / 2;
    x.fillStyle = '#e9ebf1'; x.fillRect(ox, oy, w, h); x.fillStyle = '#fff'; for (let yy = 0; yy < h; yy += 6) for (let xx = (yy / 6 & 1) * 6; xx < w; xx += 12) x.fillRect(ox + xx, oy + yy, 6, 6);
    x.imageSmoothingQuality = 'medium'; x.drawImage(l.cv, ox, oy, w, h);
  });
}

/* ---------- キャンバスサイズの変更 ---------- */
function resizeDoc(W, Hh, anchor, scale) {
  W = Math.round(W); Hh = Math.round(Hh);
  if (!(W >= 1 && Hh >= 1) || W > MAXSIDE || Hh > MAXSIDE) { note('縦横とも1〜' + MAXSIDE + 'pxで指定してください'); return false; }
  if ((D.L.length + 7) * W * Hh > MAXPX) { note('このサイズではレイヤーの枚数ぶんのメモリが足りません。小さくするかレイヤーを減らしてください'); return false; }
  if (W === D.w && Hh === D.h) return true;
  cancelLive();
  const ax = (anchor % 3) / 2, ay = Math.floor(anchor / 3) / 2, dx = Math.round((W - D.w) * ax), dy = Math.round((Hh - D.h) * ay), sx = W / D.w, sy = Hh / D.h;
  const b = snapDoc();
  for (const l of D.L) {
    const n = mkcv(W, Hh), x = g2(n);
    if (scale) { x.imageSmoothingQuality = 'high'; x.drawImage(l.cv, 0, 0, D.w, D.h, 0, 0, W, Hh); } else x.drawImage(l.cv, dx, dy);
    l.cv = n;
  }
  if (scale) { D.cx *= sx; D.cy *= sy; } else { D.cx += dx; D.cy += dy; }
  D.w = W; D.h = Hh; fitScratch(); selClear(true); updSel();
  pushH({ t: 'doc', b, a: snapDoc() }); buildLayers(); fitView(); sched(1); return true;
}
function sizeDialog() {
  const ov = $q('#pm_dlg'), box = $q('#pm_dlgb'); let anchor = 4, lock = true, scale = false;
  const ratio = D.w / D.h;
  box.innerHTML = `<h3>キャンバスのサイズ</h3><div class="pm-dr"><label>幅<input type="number" id="pm_dw" min="1" max="${MAXSIDE}" value="${D.w}" inputmode="numeric"></label><span>×</span><label>高さ<input type="number" id="pm_dh" min="1" max="${MAXSIDE}" value="${D.h}" inputmode="numeric"></label><span>px</span></div>
  <label class="pm-ck"><input type="checkbox" id="pm_dk" checked>縦横の比率を保つ</label>
  <div class="pm-dp" id="pm_dpre"></div>
  <div class="pm-dr"><div><small>基準の位置(広げる/切り取る側)</small><div class="pm-anc" id="pm_anc">${Array.from({ length: 9 }, (_, i) => `<button type="button" data-i="${i}" class="${i === 4 ? 'on' : ''}" aria-label="基準位置 ${i + 1}"></button>`).join('')}</div></div>
  <div class="pm-dm"><label class="pm-ck"><input type="radio" name="pm_dmode" value="crop" checked>絵はそのままの大きさで、余白を足す/切り取る</label><label class="pm-ck"><input type="radio" name="pm_dmode" value="scale">絵も一緒に拡大・縮小する</label></div></div>
  <small id="pm_dnote">いまのサイズ: ${D.w}×${D.h}px(最大 ${MAXSIDE}px)。元に戻せます</small>
  <div class="pm-db"><button type="button" id="pm_dc">キャンセル</button><button type="button" id="pm_dok" class="pri">変更する</button></div>`;
  ov.hidden = false;
  const W = $q('#pm_dw'), Hh = $q('#pm_dh');
  [[960, 720, '960×720'], [480, 360, '480×360'], [1024, 1024, '1024²'], [1920, 1080, '1920×1080'], [2048, 2048, '2048²'], [D.w, D.h, '今のサイズ']].forEach(([w, h, t]) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { W.value = w; Hh.value = h; }; $q('#pm_dpre').append(b); });
  W.oninput = () => { if (lock && +W.value > 0) Hh.value = Math.max(1, Math.round(W.value / ratio)); };
  Hh.oninput = () => { if (lock && +Hh.value > 0) W.value = Math.max(1, Math.round(Hh.value * ratio)); };
  $q('#pm_dk').onchange = e => { lock = e.target.checked; };
  $q('#pm_anc').onclick = e => { const b = e.target.closest('button'); if (!b) return; anchor = +b.dataset.i; $q('#pm_anc').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
  box.querySelectorAll('input[name=pm_dmode]').forEach(r => r.onchange = () => { scale = r.value === 'scale' && r.checked; });
  $q('#pm_dc').onclick = () => { ov.hidden = true; };
  $q('#pm_dok').onclick = () => { if (resizeDoc(+W.value, +Hh.value, anchor, scale)) ov.hidden = true; };
}
function confirmDlg(msg, okText, cancelText) {
  return new Promise(res => {
    const ov = $q('#pm_dlg'), box = $q('#pm_dlgb');
    box.innerHTML = `<p class="pm-msg">${esc(msg).replace(/\n/g, '<br>')}</p><div class="pm-db"><button type="button" id="pm_dc">${esc(cancelText || 'キャンセル')}</button><button type="button" id="pm_dok" class="pri">${esc(okText || 'OK')}</button></div>`;
    ov.hidden = false;
    $q('#pm_dc').onclick = () => { ov.hidden = true; res(false); }; $q('#pm_dok').onclick = () => { ov.hidden = true; res(true); };
    $q('#pm_dok').focus();
  });
}

/* ---------- 色・設定の表示 ---------- */
function setColor(hex, live) { S.color = hex.toLowerCase().slice(0, 7); const b = $q('#pm_col'); if (b) b.style.background = S.color; if (!live) saveCfg(); }
function useColor(hex) { hex = hex.toLowerCase(); if (S.recent[0] === hex) return; S.recent = [hex, ...S.recent.filter(c => c !== hex)].slice(0, 10); buildRecent(); saveCfg(); }
function buildRecent() { const w = $q('#pm_rec'); if (!w) return; w.innerHTML = ''; S.recent.forEach(c => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pm-sw'; b.style.background = c; b.title = c; b.setAttribute('aria-label', '色 ' + c); b.onclick = () => setColor(c); w.append(b); }); }
const sizeToV = s => Math.round(1000 * Math.log(Math.max(1, s)) / Math.log(400));
const vToSize = v => Math.max(1, Math.round(Math.pow(400, v / 1000) * 10) / 10);
function syncCtl() {
  const sz = curSize(), op = curOp(), er = S.tool === 'eraser';
  const r = $q('#pm_sz'), n = $q('#pm_szn'), o = $q('#pm_op'), on = $q('#pm_opn'), st = $q('#pm_st');
  if (document.activeElement !== r) r.value = sizeToV(sz); if (document.activeElement !== n) n.value = sz;
  if (document.activeElement !== o) o.value = op; if (document.activeElement !== on) on.value = op;
  st.value = er ? 0 : S.stab[S.brush]; st.disabled = er;
  $q('#pm_brushes').classList.toggle('off', S.tool !== 'pen');
  root.querySelectorAll('#pm_brushes button').forEach(b => b.classList.toggle('on', S.tool === 'pen' && b.dataset.id === S.brush));
  syncPr();
  $q('#pm_cdesc').textContent = er ? '消しゴム' : (S.tool === 'pen' ? BRMAP[S.brush].name : '');
}
function setTool(t) {
  if (stk || flt) cancelLive(); S.tool = t;
  root.querySelectorAll('#pm_tools button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  root.querySelectorAll('.pm-opt').forEach(o => { o.hidden = !o.dataset.for.split(' ').includes(t); });
  stage.dataset.tool = t; syncCtl(); updSel(); sched(0, 0, 1);
}
function updSel() {
  const bar = $q('#pm_selbar'); if (!bar) return;
  bar.hidden = !(isSelTool(S.tool) || S.tool === 'move' || SEL.has);
  bar.querySelectorAll('[data-m]').forEach(b => b.classList.toggle('on', b.dataset.m === S.selMode));
  bar.querySelectorAll('[data-need]').forEach(b => { b.disabled = !SEL.has; });
}
function updHist() { if (!root) return; $q('#pm_undo').disabled = !H.u.length; $q('#pm_redo').disabled = !H.r.length; }
function updInfo() { if (!root || !D) return; const deg = Math.round(view.rot * 180 / Math.PI); $q('#pm_info').textContent = D.w + '×' + D.h + 'px  ' + Math.round(view.z * 100) + '%' + (deg ? '  ' + deg + '°' : ''); $q('#pm_rott').textContent = deg + '°'; }
function syncPr() {
  const bid = S.tool === 'eraser' ? 'er' : S.brush, b = $q('#pm_pr');
  b.textContent = S.press ? '筆圧 入' : '筆圧 切'; b.classList.toggle('on', S.press);
  const set = (id, v) => { const e = $q(id); if (document.activeElement !== e) e.value = v; e.disabled = !S.press; };
  set('#pm_pc', S.pc); set('#pm_pss', Math.round(S.ps[bid] * 100)); set('#pm_pso', Math.round(S.po[bid] * 100));
  const m = $q('#pm_psm'); m.checked = S.psim; m.disabled = !S.press;
}
let noteT = 0;
function note(msg) { const e = $q('#pm_toast'); if (!e) { if (typeof toast === 'function') toast(msg); return; } e.textContent = msg; e.classList.add('show'); clearTimeout(noteT); noteT = setTimeout(() => e.classList.remove('show'), 2600); }
const $q = s => root.querySelector(s);

/* ---------- 画面(HTML)の組み立て ---------- */
function build() {
  root = document.createElement('div'); root.id = 'pm'; root.hidden = true; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', '絵描きモード');
  const tool = (t, ic, tip) => `<button type="button" data-t="${t}" title="${tip}" aria-label="${tip}">${svg(ic, 22)}</button>`;
  root.innerHTML = `
<header id="pm_top">
 <button type="button" id="pm_close" class="pm-hb" title="閉じる(変更を捨てる)">${svg('close', 20)}<span>閉じる</span></button>
 <b class="pm-title">絵描きモード</b><span id="pm_info"></span><span class="pm-fill"></span>
 <button type="button" id="pm_undo" class="pm-hb" title="元に戻す (Ctrl+Z)" aria-label="元に戻す">${svg('undo', 20)}</button>
 <button type="button" id="pm_redo" class="pm-hb" title="やり直し (Ctrl+Shift+Z)" aria-label="やり直し">${svg('redo', 20)}</button>
 <button type="button" id="pm_fit" class="pm-hb" title="全体表示 (0)" aria-label="全体表示">${svg('fit', 20)}</button>
 <button type="button" id="pm_z1" class="pm-hb" title="等倍(100%)"><span>1:1</span></button>
 <button type="button" id="pm_rl" class="pm-hb" title="キャンバスを左に15°回す (,)" aria-label="左に回す">${svg('rotL', 20)}</button>
 <button type="button" id="pm_rot" class="pm-hb" title="キャンバスの角度(押すと0°に戻す)。2本指でひねる・Altを押しながらホイールでも回せます"><span id="pm_rott">0°</span></button>
 <button type="button" id="pm_rr" class="pm-hb" title="キャンバスを右に15°回す (.)" aria-label="右に回す">${svg('rotR', 20)}</button>
 <button type="button" id="pm_fg" class="pm-hb on" title="指で描く: 入だと指でも描けます。切にすると指は画面の移動・拡大縮小だけ(ペンやマウスで描く)。選択ツールは指でも使えます">${svg('touch', 20)}<span id="pm_fgt">指で描く</span></button>
 <button type="button" id="pm_size" class="pm-hb" title="キャンバスのサイズを変更">${svg('size', 20)}<span>サイズ</span></button>
 <button type="button" id="pm_lt" class="pm-hb" title="レイヤーパネルの表示切り替え">${svg('layers', 20)}<span>レイヤー</span></button>
 <button type="button" id="pm_ok" class="pm-hb pri" title="描いた絵をコスチュームに反映して戻る">${svg('check', 20)}<span>完了</span></button>
</header>
<div id="pm_mid">
 <nav id="pm_tools" aria-label="ツール">
  ${tool('pen', 'pen', 'ペン (B)')}${tool('eraser', 'eraser', '消しゴム (E)')}${tool('fill', 'fill', '塗りつぶし (G)')}${tool('eyedrop', 'eyedrop', 'スポイト (I)')}
  <i class="pm-hr"></i>
  ${tool('lasso', 'lasso', '投げ縄選択: 指やペンでぐるっと囲んで選択 (L)')}${tool('rect', 'rect', '四角選択 (M)')}${tool('wand', 'wand', '自動選択(同じ色の範囲) (W)')}${tool('move', 'move', '移動: 選択範囲(なければレイヤー全体)を動かす (V)')}
  <i class="pm-hr"></i>
  ${tool('hand', 'hand', '手のひら(画面の移動) (H・スペース+ドラッグ)')}
 </nav>
 <div id="pm_stage" data-tool="pen"><canvas id="pm_cv"></canvas><canvas id="pm_ov"></canvas>
  <div id="pm_selbar" hidden>
   <span class="pm-seg" role="group" aria-label="選択のしかた"><button type="button" data-m="new" title="新しく選択">新規</button><button type="button" data-m="add" title="いまの選択に追加">追加</button><button type="button" data-m="sub" title="いまの選択から削除">削除</button></span>
   <button type="button" id="pm_sinv" title="選択を反転">${svg('invert', 18)}<span>反転</span></button>
   <button type="button" id="pm_sdes" data-need title="選択を解除 (Ctrl+D)">${svg('deselect', 18)}<span>解除</span></button>
   <button type="button" id="pm_sfil" data-need title="選択範囲を現在の色で塗る">${svg('fillsel', 18)}<span>塗る</span></button>
   <button type="button" id="pm_sdel" data-need title="選択範囲の絵を消す (Delete)">${svg('trash', 18)}<span>消す</span></button>
   <button type="button" id="pm_scp" data-need title="選択範囲を新しいレイヤーにコピー">${svg('tolayer', 18)}<span>コピー</span></button>
   <button type="button" id="pm_sct" data-need title="選択範囲を切り取って新しいレイヤーへ">${svg('cut', 18)}<span>切取</span></button>
   <button type="button" id="pm_sfh" title="左右反転(選択範囲、なければレイヤー全体)">${svg('flipH', 18)}</button>
   <button type="button" id="pm_sfv" title="上下反転(選択範囲、なければレイヤー全体)">${svg('flipV', 18)}</button>
  </div>
  <div id="pm_toast" role="status" aria-live="polite"></div>
 </div>
 <aside id="pm_layers" aria-label="レイヤー">
  <div class="pm-lh"><b>レイヤー</b><span class="pm-fill"></span>
   <button type="button" id="pm_ladd" title="レイヤーを追加">${svg('plus', 18)}</button><button type="button" id="pm_ldp" title="複製">${svg('dup', 18)}</button><button type="button" id="pm_ldl" title="削除">${svg('trash', 18)}</button>
   <button type="button" id="pm_lup" title="1つ上へ">${svg('up', 18)}</button><button type="button" id="pm_ldn" title="1つ下へ">${svg('down', 18)}</button><button type="button" id="pm_lmg" title="下のレイヤーと結合">${svg('merge', 18)}</button></div>
  <div id="pm_ll"></div>
  <div class="pm-lc">
   <label>不透明度<input type="range" id="pm_lo" min="0" max="100" step="1"><input type="number" id="pm_lon" min="0" max="100" step="1" inputmode="numeric"></label>
   <label>合成モード<select id="pm_lbm" aria-label="合成モード">${BMODES.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
   <div class="pm-lf"><button type="button" id="pm_lal" title="透明度ロック: すでに描いてある部分にだけ色が乗ります">${svg('alpha', 18)}<span>透明度ロック</span></button><button type="button" id="pm_lcl" title="クリッピング: すぐ下のレイヤーの描いてある部分にだけ表示(完了時にその形で切り抜いて保存)">${svg('clip', 18)}<span>クリッピング</span></button><button type="button" id="pm_lrn" title="名前を変更(レイヤーをダブルタップでも可)"><span>名前</span></button></div>
  </div>
 </aside>
</div>
<footer id="pm_bot">
 <div class="pm-opt" data-for="pen eraser" hidden><button type="button" id="pm_pr" class="on" title="筆圧の入/切。切ると、筆圧に関係なく同じ太さ・濃さで描きます">筆圧 入</button><label title="高いほど、軽いタッチでも太く濃くなります">感度<input type="range" id="pm_pc" min="0" max="100"></label><label title="筆圧が太さに効く強さ(このペンだけ)">太さに効く<input type="range" id="pm_pss" min="0" max="100"></label><label title="筆圧が濃さに効く強さ(このペンだけ)">濃さに効く<input type="range" id="pm_pso" min="0" max="100"></label><label class="pm-ck" title="ペンの筆圧が無いとき、描く速さで太さ・濃さを変え、入り抜きもつけます"><input type="checkbox" id="pm_psm">指・マウスも筆圧風</label><span class="pm-pv" title="いまの筆圧"><i id="pm_pvb"></i></span></div>
 <div class="pm-opt" data-for="fill" hidden><label>許容差<input type="range" id="pm_ftol" min="0" max="100"><input type="number" id="pm_ftoln" min="0" max="100"></label><label>境界を広げる<input type="number" id="pm_fexp" min="0" max="6" step="1"><span>px</span></label><label class="pm-ck"><input type="checkbox" id="pm_fall">全レイヤーを見て塗る</label></div>
 <div class="pm-opt" data-for="wand" hidden><label>許容差<input type="range" id="pm_wtol" min="0" max="100"><input type="number" id="pm_wtoln" min="0" max="100"></label><label class="pm-ck"><input type="checkbox" id="pm_wall">全レイヤーを見て選択</label></div>
 <div id="pm_brushes" role="listbox" aria-label="ペンの種類"></div>
 <div id="pm_ctl">
  <button type="button" id="pm_col" title="色を選ぶ" aria-label="色を選ぶ"></button><div id="pm_rec" aria-label="最近使った色"></div>
  <label class="pm-sl"><span>太さ</span><input type="range" id="pm_sz" min="0" max="1000" step="1"><input type="number" id="pm_szn" min="1" max="400" step="any" inputmode="decimal"><i>px</i></label>
  <label class="pm-sl"><span>濃さ</span><input type="range" id="pm_op" min="1" max="100" step="1"><input type="number" id="pm_opn" min="1" max="100" inputmode="numeric"><i>%</i></label>
  <label class="pm-sl"><span>手ブレ補正</span><input type="range" id="pm_st" min="0" max="10" step="1"></label>
  <small id="pm_cdesc"></small>
 </div>
</footer>
<div id="pm_dlg" hidden><div id="pm_dlgb" role="dialog"></div></div>`;
  document.body.append(root);
  stage = $q('#pm_stage'); cvV = $q('#pm_cv'); cvO = $q('#pm_ov'); gV = g2(cvV); gO = g2(cvO);
  compCv = mkcv(1, 1); actTmp = mkcv(1, 1); clipTmp = mkcv(1, 1); bufCv = mkcv(1, 1); mskTmp = mkcv(1, 1);
  wire();
}
function brushThumb(B) {
  const c = mkcv(120, 34), x = g2(c), rgb = [34, 34, 50], d0 = Math.min(B.size, 22), bris = B.t === 'bristle' ? mkBristles(B.nb) : null;
  let prev = null, carry = 0;
  const N = 90;
  for (let i = 0; i <= N; i++) {
    const t = i / N, px = 8 + t * 104, py = 17 + Math.sin(t * Math.PI * 2) * 8, pr = .35 + .65 * Math.sin(t * Math.PI);
    const d = dabSize(B, d0, pr, 1), a = dabAlpha(B, pr);
    if (prev) { const dist = Math.hypot(px - prev[0], py - prev[1]), step = Math.max(.5, B.sp * d); let q = carry; while (q <= dist) { const f = q / dist; dabAt(x, prev[0] + (px - prev[0]) * f, prev[1] + (py - prev[1]) * f, d, B, rgb, a, bris); q += step; } carry = q - dist; } else dabAt(x, px, py, d, B, rgb, a, bris);
    prev = [px, py];
  }
  return c;
}
function wire() {
  const bw = $q('#pm_brushes');
  BRUSHES.forEach(B => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.id = B.id; b.title = B.name; b.setAttribute('role', 'option');
    b.innerHTML = `<span>${B.name}</span>`; const th = brushThumb(B); th.className = 'pm-bth'; b.prepend(th);
    b.onclick = () => { S.brush = B.id; setTool('pen'); saveCfg(); }; bw.append(b);
  });
  $q('#pm_tools').onclick = e => { const b = e.target.closest('button[data-t]'); if (b) setTool(b.dataset.t); };
  $q('#pm_close').onclick = () => closeMode(false); $q('#pm_ok').onclick = () => finish();
  $q('#pm_undo').onclick = undo; $q('#pm_redo').onclick = redo; $q('#pm_fit').onclick = fitView;
  $q('#pm_z1').onclick = () => zoomAt(stage.clientWidth / 2, stage.clientHeight / 2, 1);
  $q('#pm_fg').onclick = () => { S.finger = !S.finger; $q('#pm_fg').classList.toggle('on', S.finger); $q('#pm_fgt').textContent = S.finger ? '指で描く' : '指は移動のみ'; saveCfg(); note(S.finger ? '指でも描けます' : '指では描かず、移動・拡大縮小だけにします(ペンやマウスで描く)'); };
  $q('#pm_size').onclick = sizeDialog;
  $q('#pm_rl').onclick = () => rotateCenter(view.rot - Math.PI / 12); $q('#pm_rr').onclick = () => rotateCenter(view.rot + Math.PI / 12); $q('#pm_rot').onclick = () => rotateCenter(0);
  $q('#pm_pr').onclick = () => { S.press = !S.press; syncPr(); saveCfg(); note(S.press ? '筆圧を使います' : '筆圧を切りました(いつも同じ太さ・濃さ)'); };
  $q('#pm_pc').oninput = e => { S.pc = +e.target.value; saveCfg(); };
  $q('#pm_pss').oninput = e => { S.ps[S.tool === 'eraser' ? 'er' : S.brush] = +e.target.value / 100; saveCfg(); };
  $q('#pm_pso').oninput = e => { S.po[S.tool === 'eraser' ? 'er' : S.brush] = +e.target.value / 100; saveCfg(); };
  $q('#pm_psm').onchange = e => { S.psim = e.target.checked; saveCfg(); };
  $q('#pm_lt').onclick = () => { S.layersOpen = !S.layersOpen; $q('#pm_layers').classList.toggle('shut', !S.layersOpen); $q('#pm_lt').classList.toggle('on', S.layersOpen); setTimeout(() => { sizeStage(); sched(0, 1, 1); }, 30); };
  $q('#pm_col').onclick = () => { if (window.CedColor) CedColor.open({ value: S.color, anchor: $q('#pm_col'), title: '描く色', onInput: h => setColor(h, true), onChange: h => { setColor(h); useColor(h); } }); };
  const sz = $q('#pm_sz'), szn = $q('#pm_szn'), op = $q('#pm_op'), opn = $q('#pm_opn'), st = $q('#pm_st');
  const setSz = v => { v = clamp(+v || 1, 1, 400); if (S.tool === 'eraser') S.esize = v; else S.sz[S.brush] = v; syncCtl(); saveCfg(); sched(0, 0, 1); };
  const setOp = v => { v = clamp(Math.round(+v) || 1, 1, 100); if (S.tool === 'eraser') S.eop = v; else S.opc[S.brush] = v; syncCtl(); saveCfg(); };
  sz.oninput = () => setSz(vToSize(+sz.value)); szn.onchange = () => setSz(szn.value); szn.oninput = () => { if (szn.value !== '') setSz(szn.value); };
  op.oninput = () => setOp(op.value); opn.onchange = () => setOp(opn.value);
  st.oninput = () => { S.stab[S.brush] = +st.value; saveCfg(); };
  const fl = (id, key, nid) => { const r = $q(id), n = $q(nid); r.value = n.value = S[key]; r.oninput = () => { S[key] = +r.value; n.value = r.value; saveCfg(); }; n.onchange = () => { S[key] = clamp(+n.value || 0, 0, 100); r.value = n.value = S[key]; saveCfg(); }; };
  fl('#pm_ftol', 'fillTol', '#pm_ftoln'); fl('#pm_wtol', 'wandTol', '#pm_wtoln');
  $q('#pm_fexp').value = S.fillExp; $q('#pm_fexp').onchange = e => { S.fillExp = clamp(Math.round(+e.target.value) || 0, 0, 6); e.target.value = S.fillExp; saveCfg(); };
  $q('#pm_fall').onchange = e => { S.fillAll = e.target.checked; }; $q('#pm_wall').onchange = e => { S.wandAll = e.target.checked; };
  /* 選択バー */
  $q('#pm_selbar').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.selMode = b.dataset.m; updSel(); });
  $q('#pm_sinv').onclick = selInvert; $q('#pm_sdes').onclick = () => selClear(); $q('#pm_sfil').onclick = selFill; $q('#pm_sdel').onclick = selClearPixels;
  $q('#pm_scp').onclick = () => selToLayer(false); $q('#pm_sct').onclick = () => selToLayer(true); $q('#pm_sfh').onclick = () => flipSel(true); $q('#pm_sfv').onclick = () => flipSel(false);
  /* レイヤー */
  $q('#pm_ladd').onclick = addLayer; $q('#pm_ldp').onclick = dupLayer; $q('#pm_ldl').onclick = delLayer; $q('#pm_lup').onclick = () => moveLayer(1); $q('#pm_ldn').onclick = () => moveLayer(-1); $q('#pm_lmg').onclick = mergeDown;
  const rename = id => { const l = D.L.find(q => q.id === (id || D.a)); if (!l) return; const n = prompt('レイヤー名', l.n); if (n == null) return; const s = n.trim().slice(0, 60); if (s && s !== l.n) layerSet(l, 'n', s); };
  $q('#pm_lrn').onclick = () => rename();
  $q('#pm_ll').onclick = e => {
    const r = e.target.closest('.pm-lr'); if (!r) return; const l = D.L.find(q => q.id === r.dataset.id); if (!l) return;
    const b = e.target.closest('button[data-a]');
    if (b) { layerSet(l, b.dataset.a === 'v' ? 'v' : 'lk', b.dataset.a === 'v' ? !l.v : !l.lk); return; }
    if (D.a !== l.id) { cancelLive(); D.a = l.id; buildLayers(); sched(1); }
  };
  $q('#pm_ll').ondblclick = e => { const r = e.target.closest('.pm-lr'); if (r && !e.target.closest('button')) rename(r.dataset.id); };
  const lo = $q('#pm_lo'), lon = $q('#pm_lon'), setO = (v, done) => { const l = A(); v = clamp(Math.round(+v) || 0, 0, 100); propBegin(); l.o = v / 100; lo.value = lon.value = v; sched(1); if (done) { propEnd(); buildLayers(); } };
  lo.oninput = () => setO(lo.value, false); lo.onchange = () => setO(lo.value, true); lon.oninput = () => { if (lon.value !== '') setO(lon.value, false); }; lon.onchange = () => setO(lon.value, true);
  $q('#pm_lbm').onchange = e => { const l = A(); layerSet(l, 'bm', e.target.value); };
  $q('#pm_lal').onclick = () => { const l = A(); layerSet(l, 'al', !l.al); };
  $q('#pm_lcl').onclick = () => { const l = A(); if (aIdx() === 0 && !l.clip) { note('いちばん下のレイヤーはクリッピングできません'); return; } layerSet(l, 'clip', !l.clip); };
  /* 描画面 */
  stage.addEventListener('pointerdown', onDown); stage.addEventListener('pointermove', onMove); stage.addEventListener('pointerup', onUp); stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { hover = null; sched(0, 0, 1); } });
  stage.addEventListener('wheel', onWheel, { passive: false }); stage.addEventListener('contextmenu', e => e.preventDefault());
  new ResizeObserver(() => { srCache = null; if (isOpen && D) { sched(0, 1, 1); } }).observe(stage);
  window.addEventListener('resize', () => { srCache = null; }); window.addEventListener('scroll', () => { srCache = null; }, true);
  window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; }, true);
}
function onKey(e) {
  if (!isOpen) return;
  const t = e.target, typing = t && (t.tagName === 'INPUT' && !['range', 'checkbox', 'radio', 'button'].includes(t.type) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  if (window.CedColor && CedColor.isOpen && CedColor.isOpen() && t && t.closest && t.closest('#cp')) return;
  e.stopPropagation();
  if (typing) return;
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
  if (!$q('#pm_dlg').hidden) { if (k === 'escape') $q('#pm_dc').click(); return; }
  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
  if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === 'y') { e.preventDefault(); redo(); return; }
  if (mod && k === 'd') { e.preventDefault(); selClear(); return; }
  if (mod) return;
  const map = { b: 'pen', e: 'eraser', g: 'fill', i: 'eyedrop', l: 'lasso', m: 'rect', w: 'wand', v: 'move', h: 'hand' };
  if (map[k]) { setTool(map[k]); return; }
  if (k === '[' || k === ']') { const cur = curSize(), n = clamp(Math.round(cur * (k === ']' ? 1.15 : 1 / 1.15) * 10) / 10 + (k === ']' ? .1 : -.1), 1, 400); if (S.tool === 'eraser') S.esize = n; else S.sz[S.brush] = n; syncCtl(); saveCfg(); return; }
  if (k === '0') { fitView(); return; }
  if (k === ',') { rotateCenter(view.rot - Math.PI / 12); return; }
  if (k === '.') { rotateCenter(view.rot + Math.PI / 12); return; }
  if (k === 'delete' || k === 'backspace') { e.preventDefault(); selClearPixels(); return; }
  if (k === 'escape') { if (stk || flt || lasso) cancelLive(); else if (SEL.has) selClear(); }
}

/* ---------- コスチュームとのやりとり ---------- */
const hasCE = () => typeof C === 'function' && typeof rs === 'function' && typeof hist === 'function' && typeof fin === 'function';
function docFromCostume() {
  const c = hasCE() ? C() : null;
  if (c && c.k === 'b') {
    try { if (typeof bcommit === 'function') bcommit(); if (typeof pvClear === 'function') pvClear(); } catch (e) { }
    const L = [];
    if (c.ly && Array.isArray(c.ly.L)) {
      for (const s of c.ly.L) { const cv = mkcv(c.w, c.h); g2(cv).drawImage(s.cv, 0, 0); L.push({ id: s.id || uid(), n: s.n || 'レイヤー', v: s.v !== false, lk: !!s.lk, o: isFinite(+s.o) ? clamp(+s.o, 0, 1) : 1, bm: BMOK.has(s.bm) ? s.bm : 'source-over', al: false, clip: false, cv }); }
      return { w: c.w, h: c.h, cx: c.cx, cy: c.cy, L, a: c.ly.a, src: 'b' };
    }
    const cv = mkcv(c.w, c.h); g2(cv).drawImage(c._tp ? c._tp.cv : c.bc, c._tp ? c._tp.ox : 0, c._tp ? c._tp.oy : 0);
    L.push({ id: uid(), n: 'レイヤー1', v: true, lk: false, o: 1, bm: 'source-over', al: false, clip: false, cv });
    return { w: c.w, h: c.h, cx: c.cx, cy: c.cy, L, a: L[0].id, src: 'b' };
  }
  const R = typeof BR === 'number' ? BR : 2, w = 480 * R, h = 360 * R;
  const bg = { id: uid(), n: 'レイヤー1', v: true, lk: false, o: 1, bm: 'source-over', al: false, clip: false, cv: mkcv(w, h) };
  return { w, h, cx: w / 2, cy: h / 2, L: [bg], a: bg.id, src: 'v' };
}
function bakedLayers() {
  const out = []; let base = null;
  for (const l of D.L) {
    let cv = l.cv;
    if (l.clip && base) { cv = mkcv(D.w, D.h); const x = g2(cv); x.drawImage(l.cv, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(base, 0, 0); }
    out.push({ l, cv }); if (!l.clip) base = l.cv;
  }
  return out;
}
function finish() {
  if (!hasCE()) { note('コスチュームエディターが見つかりません'); return; }
  cancelLive();
  const baked = bakedLayers(), hadClip = D.L.some(l => l.clip);
  let c = C();
  if (!c || c.k !== 'b') { add('b'); c = C(); }
  try { if (typeof bcommit === 'function') bcommit(); if (typeof pvClear === 'function') pvClear(); } catch (e) { }
  const R = RS(c), single = baked.length === 1 && baked[0].l.o === 1 && baked[0].l.v && baked[0].l.bm === 'source-over' && !c.ly;
  const t = { k: 'b', sh: '[]', bm: null, tp: null, w: D.w, h: D.h, cx: D.cx, cy: D.cy, res: R };
  if (single) t.bm = g2(baked[0].cv).getImageData(0, 0, D.w, D.h);
  else t.ly = { a: D.L.some(l => l.id === D.a) ? D.a : D.L[D.L.length - 1].id, L: baked.map(({ l, cv }) => ({ id: l.id, n: l.n, v: l.v, lk: l.lk, o: l.o, bm: l.bm, im: g2(cv).getImageData(0, 0, D.w, D.h) })) };
  try {
    if (window.BL) BL.free(() => hist()); else hist();
    rs(c, t);
    c._fu = null; c._bb = undefined; if (window.BL && BL.enter) BL.enter(c);
    fin();
    if (typeof fit === 'function') fit();
  } catch (err) { console.error(err); note('反映に失敗しました: ' + err.message); return; }
  modified = false; closeMode(true);
  if (hadClip && typeof toast === 'function') toast('クリッピングは、その形で切り抜いて反映しました');
}
async function closeMode(applied) {
  if (!isOpen) return;
  if (!applied && modified && !await confirmDlg('描いた内容はコスチュームに反映されていません。\nこのまま閉じると変更は捨てられます。', '捨てて閉じる', '続ける')) return;
  isOpen = false; root.hidden = true; clearInterval(antTimer); cancelLive(); ptrs.clear(); pinch = panDrag = null;
  document.body.classList.remove('pm-open');
  D = null; H = { u: [], r: [], grp: null }; SEL = { mask: null, paths: [], has: false, bb: null }; tint = null; baseTmp = null;
  for (const c of [compCv, actTmp, clipTmp, bufCv, mskTmp]) { c.width = c.height = 1; }
  try { const b = document.getElementById('pmb'); if (b) b.focus({ preventScroll: true }); } catch (e) { }
}
function openMode() {
  if (isOpen) return;
  if (!hasCE()) { alert('コスチュームエディターが読み込まれていません'); return; }
  if (!root) build();
  D = docFromCostume(); H = { u: [], r: [], grp: null }; modified = false; SEL = { mask: null, paths: [], has: false, bb: null }; tint = null; tintDirty = true;
  stk = flt = lasso = eyed = panDrag = pinch = hover = null; ptrs.clear();
  fitScratch();
  if (S.layersOpen === null) S.layersOpen = window.innerWidth > 760;
  $q('#pm_layers').classList.toggle('shut', !S.layersOpen); $q('#pm_lt').classList.toggle('on', S.layersOpen);
  $q('#pm_fg').classList.toggle('on', S.finger); $q('#pm_fgt').textContent = S.finger ? '指で描く' : '指は移動のみ';
  isOpen = true; root.hidden = false; document.body.classList.add('pm-open');
  setColor(S.color, true); buildRecent(); buildLayers(); setTool(S.tool); updHist(); updSel();
  requestAnimationFrame(() => { sizeStage(); fitView(); sched(1); startAnts(); });
  if (D.src === 'v') note('ベクターのコスチュームは直接描けないので、完了すると新しいビットマップのコスチュームとして追加されます');
}

window.PaintMode = { open: openMode, close: () => closeMode(false), get isOpen() { return isOpen; }, BRUSHES };
const btn = document.getElementById('pmb');
if (btn) { btn.addEventListener('click', openMode); try { if (typeof setB === 'function') setB(btn, 'pmode', btn.dataset.t, btn.dataset.l); } catch (e) { } }
})();
