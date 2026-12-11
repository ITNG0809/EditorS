/* =====================================================================
 EditorS 3Dエディター — Phase 8: タイムライン・キーフレーム (three-anim.js)
 ---------------------------------------------------------------------
 ・three-editor.js(G0 共通基盤)の PaintThree.ext だけを使う追加モジュール。three-editor.js 本体は変更しない
 ・index.html で three-editor.js の「後ろ」に読み込む(クラシック <script>。Worker・ES Modules・外部ライブラリは使わない=file:// と GitHub Pages の両方で動く)
 ・追加するもの: 時間モデル(fps・範囲・ループ・マーカー)、キーフレーム(補間: 定数/リニア/ベジェ/イーズ)、ドープシート、グラフエディター、
   自動キー、再生(音と同期)、アクション、サウンドトラック(音エディター・作曲・音声ファイル)、モーションパス、◆ボタン
 ・保存データ(共通データ辞書 v1): シーンの scene.data.anim だけ(ext.sceneData.anim)。音声ファイルの中身だけは ext.serial の 'three-anim' に入る
 ・公開API: PaintThree.anim = { setFrame, frame, play, stop, ... , audio: { mixdown } }  (Phase 7 の連番書き出しが setFrame と mixdown を使う)
 ===================================================================== */
(function (global) {
  'use strict';
  const PT = global.PaintThree;
  if (!PT || !PT.ext) {
    console.warn('[three-anim] PaintThree.ext が見つかりません。three-editor.js のあとに読み込んでください');
    return;
  }
  const ext = PT.ext;
  const Q = (s, r) => (r || document).querySelector(s);

  /* ============================ 0. 小道具 ============================ */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => {
    v = +v;
    return Number.isFinite(v) ? v : d;
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v);
  const clone = (v) => ext.clone(v);
  const isCoarse = () => !!(global.matchMedia && global.matchMedia('(pointer:coarse)').matches);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  function fill(dst, def) {
    for (const k of Object.keys(def)) {
      if (!(k in dst) || dst[k] === undefined) dst[k] = clone(def[k]);
      else if (isObj(def[k]) && isObj(dst[k])) fill(dst[k], def[k]);
    }
    return dst;
  }
  const hex2rgb = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    const n = m ? parseInt(m[1], 16) : 0xffffff;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((x) => clamp(Math.round(x), 0, 255).toString(16).padStart(2, '0')).join('');
  const mixColor = (a, b, u) => {
    const x = hex2rgb(a), y = hex2rgb(b);
    return rgb2hex(x[0] + (y[0] - x[0]) * u, x[1] + (y[1] - x[1]) * u, x[2] + (y[2] - x[2]) * u);
  };
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b);

  /* ============================ 1. データ(scene.data.anim) ============================ */
  // scene.data.anim = { fps, start, end, cur, loop, markers, actions, bind, audio, autoKey, + 自前の rotq / defInterp }
  //  action  = { id, name, range:[a,b], loop, fcurves:[{ path(オーナーからの相対), keys:[{f,v,i,ht,hl,hr}], cycle }] }
  //  bind    = { 'obj:12': actionId, 'mat:3': actionId, 'world': actionId, ... }   (キーは ext.animatable のオーナー)
  //  audio   = [{ id, src:{type:'sound'|'song'|'file',…}, start, vol, mute }]
  const defAnim = () => ({
    fps: 30, start: 1, end: 60, cur: 1, loop: 'loop', markers: [], actions: [], bind: {}, audio: [], autoKey: false,
    rotq: {}, defInterp: 'bez',
  });
  const A = () => {
    const a = fill(ext.sceneData.anim || (ext.sceneData.anim = {}), defAnim());
    if (!Array.isArray(a.actions)) a.actions = [];
    if (!Array.isArray(a.audio)) a.audio = [];
    if (!Array.isArray(a.markers)) a.markers = [];
    return a;
  };
  const fps = () => clamp(Math.round(num(A().fps, 30)), 1, 120);
  const secOf = (f) => (f - 1) / fps();
  const actById = (id) => A().actions.find((a) => a.id === id) || null;
  const boundAction = (owner) => actById(A().bind[owner]);
  const nextId = (arr) => arr.reduce((m, x) => Math.max(m, +x.id || 0), 0) + 1;
  const rotQuat = (owner) => !!A().rotq[owner];

  /* ---- 補間 ---- */
  const EASE_FN = {
    sine: (t) => 1 - Math.cos((t * Math.PI) / 2),
    quad: (t) => t * t,
    cubic: (t) => t * t * t,
    expo: (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10)),
    back: (t) => 2.70158 * t * t * t - 1.70158 * t * t,
    bounce: (t) => {
      const o = (x) => {
        const n1 = 7.5625, d1 = 2.75;
        if (x < 1 / d1) return n1 * x * x;
        if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
        if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
        return n1 * (x -= 2.625 / d1) * x + 0.984375;
      };
      return 1 - o(1 - t);
    },
    elastic: (t) => (t === 0 ? 0 : t === 1 ? 1 : -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * ((2 * Math.PI) / 3))),
  };
  const EASE_NAMES = { sine: 'サイン', quad: '2次', cubic: '3次', expo: '指数', back: 'バック', bounce: 'バウンス', elastic: 'エラスティック' };
  const EASE_DIRS = { in: 'イン', out: 'アウト', inOut: 'インアウト' };
  const easeCache = new Map();
  function easeU(i, u) {
    let f = easeCache.get(i);
    if (!f) {
      const m = /^ease:(\w+):(in|out|inOut)$/.exec(i);
      const base = m && EASE_FN[m[1]];
      if (!base) f = (x) => x;
      else if (m[2] === 'in') f = base;
      else if (m[2] === 'out') f = (x) => 1 - base(1 - x);
      else f = (x) => (x < 0.5 ? base(2 * x) / 2 : 1 - base(2 - 2 * x) / 2);
      easeCache.set(i, f);
    }
    return f(clamp(u, 0, 1));
  }
  const INTERPS = ['const', 'linear', 'bez'];
  const isInterp = (i) => INTERPS.includes(i) || /^ease:(sine|quad|cubic|expo|back|bounce|elastic):(in|out|inOut)$/.test(i);
  const interpLabel = (i) => (i === 'const' ? '定数' : i === 'linear' ? 'リニア' : i === 'bez' ? 'ベジェ' : (() => {
    const m = /^ease:(\w+):(\w+)$/.exec(i);
    return m ? `イーズ ${EASE_NAMES[m[1]] || m[1]} ${EASE_DIRS[m[2]] || m[2]}` : i;
  })());
  const HT = { ac: '自動クランプ', au: '自動', ve: 'ベクトル', fr: 'フリー' };

  // 3次ベジェ(x が単調になるようにハンドルを抑える)で、時刻 t の値を求める
  function bez(k0, k1, t) {
    const x0 = k0.f, x3 = k1.f, dx = x3 - x0;
    if (dx <= 0) return k1.v;
    const hr = k0.hr || [1, 0], hl = k1.hl || [-1, 0];
    let h1 = clamp(hr[0], 0, dx), h2 = clamp(-hl[0], 0, dx);
    if (h1 + h2 > dx) {
      const s = dx / (h1 + h2);
      h1 *= s;
      h2 *= s;
    }
    const r1 = hr[0] > 1e-9 ? h1 / hr[0] : 1, r2 = hl[0] < -1e-9 ? h2 / -hl[0] : 1;
    const y0 = k0.v, y3 = k1.v, y1 = y0 + hr[1] * r1, y2 = y3 + hl[1] * r2;
    const x1 = x0 + h1, x2 = x3 - h2;
    let s = (t - x0) / dx;
    const X = (u) => { const a = 1 - u; return a * a * a * x0 + 3 * a * a * u * x1 + 3 * a * u * u * x2 + u * u * u * x3; };
    const dX = (u) => { const a = 1 - u; return 3 * a * a * (x1 - x0) + 6 * a * u * (x2 - x1) + 3 * u * u * (x3 - x2); };
    for (let n = 0; n < 8; n++) {
      const e = X(s) - t;
      if (Math.abs(e) < 1e-7) break;
      const d = dX(s);
      if (Math.abs(d) < 1e-9) break;
      s = clamp(s - e / d, 0, 1);
    }
    if (Math.abs(X(s) - t) > 1e-5) {
      let lo = 0, hi = 1;
      for (let n = 0; n < 40; n++) {
        const m = (lo + hi) / 2;
        if (X(m) < t) lo = m;
        else hi = m;
      }
      s = (lo + hi) / 2;
    }
    const a = 1 - s;
    return a * a * a * y0 + 3 * a * a * s * y1 + 3 * a * s * s * y2 + s * s * s * y3;
  }
  // 区間 k0→k1 の補間。type: 'float' | 'int' | 'bool' | 'color'
  function segEval(k0, k1, t, type) {
    const i = k0.i;
    if (k1.f - k0.f < 1e-9) return k1.v;
    if (type === 'bool' || type === 'int' || i === 'const') return k0.v;
    const u = (t - k0.f) / (k1.f - k0.f);
    const e = i === 'linear' || i === 'bez' ? u : easeU(i, u);
    if (type === 'color') return mixColor(k0.v, k1.v, e);
    if (i === 'linear') return k0.v + (k1.v - k0.v) * u;
    if (i === 'bez') return bez(k0, k1, t);
    return k0.v + (k1.v - k0.v) * e;
  }
  function evalFC(fc, t, type) {
    const ks = fc.keys, n = ks.length;
    if (!n) return undefined;
    if (fc.cycle && n > 1) {
      const a = ks[0].f, b = ks[n - 1].f;
      if (b > a) t = a + ((((t - a) % (b - a)) + (b - a)) % (b - a));
    }
    if (t <= ks[0].f) return ks[0].v;
    if (t >= ks[n - 1].f) return ks[n - 1].v;
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (ks[m].f <= t) lo = m;
      else hi = m;
    }
    return segEval(ks[lo], ks[lo + 1], t, type);
  }
  // クォータニオン(rotq.0〜3 の4本)は、キー間を球面補間(slerp)する
  function slerp(a, b, u) {
    let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    const bb = d < 0 ? b.map((x) => -x) : b;
    d = Math.abs(d);
    if (d > 0.9995) {
      const r = a.map((x, i) => x + (bb[i] - x) * u);
      const l = Math.hypot(...r) || 1;
      return r.map((x) => x / l);
    }
    const th = Math.acos(clamp(d, -1, 1)), s = Math.sin(th);
    const w1 = Math.sin((1 - u) * th) / s, w2 = Math.sin(u * th) / s;
    return a.map((x, i) => x * w1 + bb[i] * w2);
  }
  function evalQuat(fcs, t) {
    const ks = fcs[0].keys, n = ks.length;
    if (!n) return null;
    const at = (f) => fcs.map((c) => evalFC(c, f, 'float'));
    if (t <= ks[0].f) return norm4(at(ks[0].f));
    if (t >= ks[n - 1].f) return norm4(at(ks[n - 1].f));
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (ks[m].f <= t) lo = m;
      else hi = m;
    }
    const k0 = ks[lo], k1 = ks[lo + 1];
    const i = k0.i;
    if (i === 'const') return norm4(at(k0.f));
    const u = (t - k0.f) / (k1.f - k0.f);
    const e = i === 'linear' || i === 'bez' ? u : easeU(i, u);
    return slerp(norm4(at(k0.f)), norm4(at(k1.f)), e);
  }
  const norm4 = (q) => {
    const l = Math.hypot(...q) || 1;
    return q.map((x) => x / l);
  };

  /* ---- ハンドルの自動計算 ---- */
  function fixHandles(fc) {
    const ks = fc.keys;
    for (let i = 0; i < ks.length; i++) {
      const k = ks[i], p = ks[i - 1], n = ks[i + 1];
      const ht = k.ht || 'ac';
      if (typeof k.v !== 'number') {
        k.hl = [-1, 0];
        k.hr = [1, 0];
        continue;
      }
      if (ht === 'fr') {
        if (!k.hl) k.hl = [-1, 0];
        if (!k.hr) k.hr = [1, 0];
        continue;
      }
      const dxL = p ? (k.f - p.f) / 3 : n ? (n.f - k.f) / 3 : 1;
      const dxR = n ? (n.f - k.f) / 3 : p ? (k.f - p.f) / 3 : 1;
      if (ht === 've') {
        k.hl = p ? [(p.f - k.f) / 3, (p.v - k.v) / 3] : [-dxL, 0];
        k.hr = n ? [(n.f - k.f) / 3, (n.v - k.v) / 3] : [dxR, 0];
        continue;
      }
      let s = 0;
      if (p && n) s = (n.v - p.v) / (n.f - p.f);
      else if (n) s = (n.v - k.v) / (n.f - k.f);
      else if (p) s = (k.v - p.v) / (k.f - p.f);
      if (ht === 'ac' && (!p || !n || (k.v - p.v) * (n.v - k.v) <= 0)) s = 0;
      k.hl = [-dxL, -s * dxL];
      k.hr = [dxR, s * dxR];
    }
  }
  // 並べ替え・同じフレームの重複の整理・ハンドル更新。keep = 重複したときに残す側のキー
  function fixFC(fc, keep, soft) {
    fc.keys.sort((a, b) => a.f - b.f);
    if (!soft) {
      const isKeep = (k) => !!keep && (keep === k || (keep.has && keep.has(k)));
      const out = [];
      for (const k of fc.keys) {
        const last = out[out.length - 1];
        if (last && Math.abs(last.f - k.f) < 1e-6) {
          if (isKeep(k) || !isKeep(last)) out[out.length - 1] = k;
        } else out.push(k);
      }
      fc.keys = out;
    }
    fixHandles(fc);
  }

  /* ---- 型(float/int/bool/color)の判定 ---- */
  const typeCache = new Map();
  function typeOf(owner, rel) {
    const path = owner + '/' + rel;
    let t = typeCache.get(path);
    if (t) return t;
    const d = ext.animatable.describe(path);
    t = d && d.type ? d.type : null;
    if (!t) {
      const v = ext.animatable.get(path);
      t = typeof v === 'boolean' ? 'bool' : typeof v === 'string' ? 'color' : 'float';
    }
    typeCache.set(path, t);
    return t;
  }
  const toNum = (v, type) => (type === 'bool' ? (v ? 1 : 0) : type === 'color' ? String(v) : type === 'int' ? Math.round(num(v, 0)) : num(v, 0));
  const fromNum = (v, type) => (type === 'bool' ? !!v : type === 'int' ? Math.round(v) : v);
  const defInterpFor = (type) => (type === 'bool' || type === 'int' ? 'const' : type === 'color' ? 'linear' : A().defInterp || 'bez');
  // キーの値に使えるのは、数値(float/int/bool=0|1)と色('#rrggbb')
  function isSupportedValue(v) {
    return typeof v === 'number' || typeof v === 'boolean' || (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v));
  }

  /* ============================ 2. アクション・キーの操作 ============================ */
  function newAction(name) {
    const a = A();
    const act = { id: nextId(a.actions), name: name || 'アクション', range: [a.start, a.end], loop: false, fcurves: [] };
    a.actions.push(act);
    return act;
  }
  function uniqueActionName(base) {
    const names = new Set(A().actions.map((a) => a.name));
    if (!names.has(base)) return base;
    for (let i = 2; ; i++) if (!names.has(`${base}.${String(i).padStart(3, '0')}`)) return `${base}.${String(i).padStart(3, '0')}`;
  }
  function ownerLabel(owner) {
    const o = ext.animatable.owners().find((x) => x.key === owner);
    return o ? o.label : owner;
  }
  function ensureAction(owner) {
    let act = boundAction(owner);
    if (!act) {
      act = newAction(uniqueActionName(ownerLabel(owner) + 'のアクション'));
      A().bind[owner] = act.id;
    }
    return act;
  }
  // 型(float/int/bool/color)は実行中だけの補助情報。保存データ・履歴に入らないよう、列挙されない項目にする
  const setType = (fc, t) => Object.defineProperty(fc, 'type', { value: t, writable: true, enumerable: false, configurable: true });
  function getFC(act, rel, create, type) {
    let fc = act.fcurves.find((c) => c.path === rel);
    if (!fc && create) {
      fc = { path: rel, keys: [], cycle: false };
      act.fcurves.push(fc);
    }
    if (fc && type) setType(fc, type);
    return fc || null;
  }
  function updateRange(act) {
    let a = Infinity, b = -Infinity;
    for (const fc of act.fcurves) for (const k of fc.keys) (a = Math.min(a, k.f)), (b = Math.max(b, k.f));
    if (a <= b) act.range = [a, b];
  }
  // act の rel チャンネルへ、フレーム f にキーを入れる(同じフレームのキーは置き換える)
  function putKey(owner, act, rel, f, v, opts) {
    opts = opts || {};
    const type = opts.type || typeOf(owner, rel);
    const fc = getFC(act, rel, true, type);
    const val = toNum(v, type);
    const ex = fc.keys.find((k) => Math.abs(k.f - f) < 1e-6);
    let key;
    if (ex) {
      ex.v = val;
      if (opts.interp) ex.i = opts.interp;
      key = ex;
    } else {
      key = { f, v: val, i: opts.interp || defInterpFor(type), ht: opts.ht || 'ac', hl: [-1, 0], hr: [1, 0] };
      fc.keys.push(key);
    }
    fixFC(fc, key);
    updateRange(act);
    return key;
  }
  function removeKeyAt(act, rel, f) {
    const fc = getFC(act, rel, false);
    if (!fc) return false;
    const i = fc.keys.findIndex((k) => Math.abs(k.f - f) < 0.5 - 1e-6);
    if (i < 0) return false;
    fc.keys.splice(i, 1);
    if (!fc.keys.length) act.fcurves.splice(act.fcurves.indexOf(fc), 1);
    else fixFC(fc);
    updateRange(act);
    return true;
  }
  const keyAt = (act, rel, f) => {
    const fc = act && getFC(act, rel, false);
    return fc ? fc.keys.find((k) => Math.abs(k.f - f) < 0.5 - 1e-6) || null : null;
  };

  /* ---- 回転は、オブジェクトごとにオイラー/クォータニオンを選べる ---- */
  const isObjOwner = (owner) => /^obj:\d+$/.test(owner);
  // 欄の path(rot.i など)を、実際にキーを打つチャンネルの一覧に直す
  function keyRels(owner, rel) {
    if (isObjOwner(owner) && /^rot\.\d$/.test(rel) && rotQuat(owner)) return ['rotq.0', 'rotq.1', 'rotq.2', 'rotq.3'];
    return [rel];
  }
  function quatNear(owner, act, f, q) {
    // 前のキーの向きと反対側(dot<0)なら符号を反転して、最短の回転になるようにする
    const fc = act && getFC(act, 'rotq.0', false);
    if (!fc || !fc.keys.length) return q;
    let near = fc.keys[0];
    for (const k of fc.keys) if (Math.abs(k.f - f) < Math.abs(near.f - f)) near = k;
    const p = [0, 1, 2, 3].map((i) => {
      const c = getFC(act, 'rotq.' + i, false);
      return c ? evalFC(c, near.f, 'float') : 0;
    });
    const d = q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3];
    return d < 0 ? q.map((x) => -x) : q;
  }

  /* ============================ 3. 状態・評価(値を書き込む) ============================ */
  const P = {
    ready: false, playing: false, needEval: true, raf: 0, t0: 0, f0: 1, clock: 'perf', dir: 1,
    tsnap: new Map(), inCommit: false, warnedHeavy: false, files: new Map(), lastUi: 0,
    target: null, audioMute: false, motion: true, selOnly: false, sel: new Set(), hsel: new Map(), fcSel: null,
    mode: 'dope', secs: false, hidden: new Set(), collapsed: new Set(), boxMode: false,
    onFrame: null, onPlayState: null, onData: null, hover: false, snap: true,
  };
  const curFrame = () => num(A().cur, 1);
  const snapFrame = () => Math.round(curFrame());
  const DEGR = 180 / Math.PI;

  // アクションの時間(アクションが繰り返しONなら、範囲の中で巡回する)
  function actionTime(act, f) {
    if (act.loop && act.range && act.range[1] > act.range[0]) {
      const a = act.range[0], L = act.range[1] - a;
      return a + ((((f - a) % L) + L) % L);
    }
    return f;
  }
  const faceCount = (p) => {
    const g = p && p.object3d && p.object3d.geometry;
    const pa = g && g.attributes && g.attributes.position;
    return pa ? Math.floor((g.index ? g.index.count : pa.count) / 3) : 0;
  };
  // 1つの値を書き込む。位置・回転・拡大縮小は直接書き(速い)、それ以外は ext.animatable 経由
  function writeValue(owner, rel, v) {
    if (isObjOwner(owner)) {
      const p = ext.objects.get(+owner.slice(4));
      if (!p) return false;
      const m = p.object3d;
      const r = /^(pos|rot|scale)\.(\d)$/.exec(rel);
      if (r) {
        const i = +r[2];
        if (r[1] === 'pos') m.position.setComponent(i, v);
        else if (r[1] === 'scale') m.scale.setComponent(i, Math.abs(v) < 1e-4 ? 1e-4 : v);
        else m.rotation['xyz'[i]] = v / DEGR;
        P.moved = true;
        return true;
      }
      if (/^mod\./.test(rel) && !P.warnedHeavy && faceCount(p) > 20000) {
        P.warnedHeavy = true;
        ext.ui.toast('モディファイアの値をアニメーションしています。面数が多いため(' + faceCount(p) + '面)、再生が重くなることがあります');
      }
    }
    const path = owner + '/' + rel;
    const cur = ext.animatable.get(path);
    if (cur === undefined) return false;
    if (typeof cur === 'string' && typeof v === 'string' ? cur.toLowerCase() === v.toLowerCase() : same(cur, v)) return false;
    return !!ext.animatable.set(path, v);
  }
  function applyAll(f) {
    const a = A();
    P.moved = false;
    for (const owner of Object.keys(a.bind)) {
      const act = actById(a.bind[owner]);
      if (!act || !act.fcurves.length) continue;
      const ft = actionTime(act, f);
      const quat = isObjOwner(owner) && rotQuat(owner);
      let q = null;
      if (quat) {
        const fcs = [0, 1, 2, 3].map((i) => getFC(act, 'rotq.' + i, false));
        if (fcs.every((c) => c && c.keys.length)) q = evalQuat(fcs, ft);
      }
      for (const fc of act.fcurves) {
        const rel = fc.path;
        if (/^rotq\.\d$/.test(rel) && (!quat || q)) continue;
        if (/^rot\.\d$/.test(rel) && quat) continue;
        const type = typeOf(owner, rel);
        const v = evalFC(fc, ft, type);
        if (v === undefined) continue;
        writeValue(owner, rel, fromNum(v, type));
      }
      if (q) {
        const p = ext.objects.get(+owner.slice(4));
        if (p) {
          p.object3d.quaternion.set(q[0], q[1], q[2], q[3]);
          P.moved = true;
        }
      }
    }
    if (P.moved) {
      for (const owner of Object.keys(a.bind)) if (isObjOwner(owner)) snapOne(+owner.slice(4));
      ext.viewport.invalidate();
    }
  }
  // ステージ animate(順序: animate → constraint → rig → geometry → render)
  function evalStage() {
    if (!P.needEval || !P.ready) return;
    P.needEval = false;
    applyAll(curFrame());
  }
  const markEval = () => {
    P.needEval = true;
    ext.viewport.invalidate();
  };
  // 見た目・プロパティ欄の更新は、まとめて間引く
  let uiTimer = 0;
  function pingUi(now) {
    if (P.onFrame) P.onFrame();
    if (now) {
      clearTimeout(uiTimer);
      uiTimer = 0;
      ext.ui.update();
      return;
    }
    if (!uiTimer)
      uiTimer = setTimeout(() => {
        uiTimer = 0;
        ext.ui.update();
      }, P.playing ? 200 : 60);
  }

  /* ============================ 4. 時間(フレーム・再生) ============================ */
  function setFrame(f, opt) {
    f = num(f, 1);
    A().cur = f;
    P.needEval = true;
    ext.evaluate.run('anim');
    ext.viewport.invalidate();
    pingUi(!!(opt && opt.now));
    return f;
  }
  const stepFrame = (n) => setFrame(Math.round(curFrame()) + n);
  const jumpStart = () => setFrame(A().start);
  const jumpEnd = () => setFrame(A().end);
  // 選んだオブジェクト(なければ全部)にあるキーのフレームの一覧
  function keyFrames(onlySel) {
    const a = A();
    const owners = Object.keys(a.bind).filter((o) => !onlySel || !isObjOwner(o) || ext.objects.selection().ids.includes(+o.slice(4)));
    const set = new Set();
    for (const o of owners) {
      const act = actById(a.bind[o]);
      if (act) for (const fc of act.fcurves) for (const k of fc.keys) set.add(Math.round(k.f * 1000) / 1000);
    }
    return [...set].sort((x, y) => x - y);
  }
  function jumpKey(dir) {
    const sel = ext.objects.selection().ids.length > 0;
    let fr = keyFrames(sel);
    if (!fr.length && sel) fr = keyFrames(false);
    const c = curFrame();
    const t = dir > 0 ? fr.find((f) => f > c + 1e-6) : [...fr].reverse().find((f) => f < c - 1e-6);
    if (t == null) return ext.ui.toast(dir > 0 ? 'これより後ろにキーがありません' : 'これより前にキーがありません');
    setFrame(t);
  }
  const hasAudio = () => A().audio.some((t) => !t.mute) && !P.audioMute;
  const clockNow = () => (P.clock === 'audio' ? audioNow() : performance.now() / 1000);
  function play() {
    if (P.playing || !P.ready) return;
    const a = A();
    let f = curFrame();
    if (f < a.start || f >= a.end + (a.loop === 'once' ? 0 : 1)) f = a.start;
    P.playing = true;
    P.f0 = f;
    P.clock = hasAudio() && audioCtx() && a.loop !== 'pingpong' ? 'audio' : 'perf';
    if (P.clock === 'audio') audioResume();
    P.t0 = clockNow();
    setFrame(f);
    if (P.clock === 'audio') audioStartAt(f);
    P.raf = requestAnimationFrame(tick);
    if (P.onPlayState) P.onPlayState();
  }
  function stop(opt) {
    if (!P.playing) return;
    P.playing = false;
    cancelAnimationFrame(P.raf);
    audioStopAll();
    if (!(opt && opt.keep)) setFrame(Math.round(curFrame()), { now: true });
    else pingUi(true);
    if (P.onPlayState) P.onPlayState();
  }
  const togglePlay = () => (P.playing ? stop() : play());
  function tick() {
    if (!P.playing) return;
    const a = A();
    const L = Math.max(1, a.end - a.start + 1);
    const now = clockNow();
    let f = P.f0 + (now - P.t0) * fps();
    if (a.loop === 'pingpong') {
      const span = Math.max(1e-6, a.end - a.start), u = ((((f - a.start) % (2 * span)) + 2 * span) % (2 * span));
      f = a.start + (u <= span ? u : 2 * span - u);
    } else if (f >= a.end + 1) {
      if (a.loop === 'once') {
        setFrame(a.end);
        return stop({ keep: true });
      }
      f = a.start + ((f - a.start) % L);
      P.f0 = f;
      P.t0 = now;
      if (P.clock === 'audio') {
        audioStopAll();
        audioStartAt(f);
      }
    }
    setFrame(f);
    P.raf = requestAnimationFrame(tick);
  }

  /* ============================ 5. キーを打つ・消す・自動キー ============================ */
  const readT = (p) => {
    const m = p.object3d;
    return { pos: m.position.toArray(), rot: [m.rotation.x * DEGR, m.rotation.y * DEGR, m.rotation.z * DEGR], scale: m.scale.toArray() };
  };
  function snapOne(id) {
    const p = ext.objects.get(id);
    if (p) P.tsnap.set(id, readT(p));
  }
  function snapAll() {
    P.tsnap.clear();
    for (const p of ext.objects.list()) P.tsnap.set(p.id, readT(p));
  }
  const scheduleSnap = () => Promise.resolve().then(snapAll);
  function commitAnim(label, replace) {
    P.inCommit = true;
    try {
      ext.history.commit(label, !!replace);
    } finally {
      P.inCommit = false;
    }
    scheduleSnap();
    pingUi();
    if (P.onData) P.onData();
  }
  // owner の rels にキーを打つ(rels は keyRels で展開済み)。打てた数を返す
  function insertKeysFor(owner, rels, f, opts) {
    const act = ensureAction(owner);
    let n = 0;
    if (rels[0] === 'rotq.0') {
      const q = rels.map((r) => num(ext.animatable.get(owner + '/' + r), 0));
      const qn = quatNear(owner, act, f, norm4(q));
      rels.forEach((r, i) => putKey(owner, act, r, f, qn[i], { type: 'float', interp: opts && opts.interp }));
      return 4;
    }
    for (const rel of rels) {
      const v = ext.animatable.get(owner + '/' + rel);
      if (v === undefined || !isSupportedValue(v)) continue;
      putKey(owner, act, rel, f, v, opts);
      n++;
    }
    return n;
  }
  function deleteKeysFor(owner, rels, f) {
    const act = boundAction(owner);
    if (!act) return 0;
    let n = 0;
    for (const rel of rels) if (removeKeyAt(act, rel, f)) n++;
    return n;
  }
  const apOwner = (path) => String(path).split('/')[0];
  const apRel = (path) => String(path).split('/').slice(1).join('/');
  const TRANS_RELS = (owner) => ['pos.0', 'pos.1', 'pos.2'].concat(keyRels(owner, 'rot.0'), rotQuat(owner) ? [] : ['rot.1', 'rot.2'], ['scale.0', 'scale.1', 'scale.2']);
  function insertPathKey(path, f, opts) {
    const owner = apOwner(path), rel = apRel(path);
    return insertKeysFor(owner, keyRels(owner, rel), f == null ? snapFrame() : f, opts);
  }
  function deletePathKey(path, f) {
    const owner = apOwner(path), rel = apRel(path);
    return deleteKeysFor(owner, keyRels(owner, rel), f == null ? snapFrame() : f);
  }
  function insertTransformKeys(ids, f) {
    f = f == null ? snapFrame() : f;
    let n = 0;
    for (const id of ids) {
      const p = ext.objects.get(id);
      if (!p) continue;
      const owner = 'obj:' + id;
      n += insertKeysFor(owner, TRANS_RELS(owner), f);
    }
    return n;
  }
  function deleteTransformKeys(ids, f) {
    f = f == null ? snapFrame() : f;
    let n = 0;
    for (const id of ids) {
      const owner = 'obj:' + id;
      n += deleteKeysFor(owner, ['pos.0', 'pos.1', 'pos.2', 'rot.0', 'rot.1', 'rot.2', 'rotq.0', 'rotq.1', 'rotq.2', 'rotq.3', 'scale.0', 'scale.1', 'scale.2'], f);
    }
    return n;
  }
  const targetIds = () => {
    const s = ext.objects.selection();
    return s.ids.length ? s.ids : s.active != null ? [s.active] : [];
  };
  // I: 選択物の位置・回転・拡大縮小にキー / Alt+I: 現在フレームのキーを消す
  function keySelected() {
    const ids = targetIds();
    if (!ids.length) return ext.ui.toast('キーを打つオブジェクトを選んでください');
    const n = insertTransformKeys(ids);
    if (n) {
      commitAnim('キーを挿入');
      ext.ui.toast(`キーを挿入しました(フレーム ${snapFrame()})`);
    }
  }
  function unkeySelected() {
    const ids = targetIds();
    if (!ids.length) return ext.ui.toast('キーを消すオブジェクトを選んでください');
    const n = deleteTransformKeys(ids);
    if (n) {
      commitAnim('キーを削除');
      ext.ui.toast(`現在フレームのキーを削除しました`);
    } else ext.ui.toast('現在フレームにキーがありません');
  }
  const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  // 自動キー(1): 変形を確定したとき(transformCommit)に、変わった位置・回転・拡大縮小へキー
  function autoKeyTransform(ev) {
    if (!A().autoKey || P.playing || ev.edit || P.inCommit) return;
    const f = snapFrame();
    let n = 0;
    for (const id of ev.ids || []) {
      const p = ext.objects.get(id);
      const old = P.tsnap.get(id);
      if (!p || !old) continue;
      const cur = readT(p), owner = 'obj:' + id;
      const rels = [];
      if (!near(cur.pos, old.pos)) rels.push('pos.0', 'pos.1', 'pos.2');
      if (!near(cur.rot, old.rot)) rels.push(...keyRels(owner, 'rot.0'), ...(rotQuat(owner) ? [] : ['rot.1', 'rot.2']));
      if (!near(cur.scale, old.scale)) rels.push('scale.0', 'scale.1', 'scale.2');
      if (rels.length) n += insertKeysFor(owner, rels, f);
    }
    if (n) commitAnim('自動キー', true);
  }
  // 自動キー(2): すでにアニメーションしている値(マテリアル・モディファイアなど)を直接変えたとき
  function autoKeyAnimated() {
    if (!A().autoKey || P.playing || P.inCommit) return;
    const f = snapFrame();
    let n = 0;
    const a = A();
    for (const owner of Object.keys(a.bind)) {
      const act = actById(a.bind[owner]);
      if (!act) continue;
      for (const fc of act.fcurves) {
        if (isObjOwner(owner) && /^(pos|rot|rotq|scale)\./.test(fc.path)) continue;
        const type = typeOf(owner, fc.path);
        const live = ext.animatable.get(owner + '/' + fc.path);
        const want = evalFC(fc, actionTime(act, curFrame()), type);
        if (live === undefined || want === undefined) continue;
        const lv = toNum(live, type);
        if (typeof lv === 'string' ? lv.toLowerCase() !== String(want).toLowerCase() : Math.abs(lv - want) > 1e-6) {
          putKey(owner, act, fc.path, f, live);
          n++;
        }
      }
    }
    if (n) commitAnim('自動キー', true);
  }

  /* ============================ 6. サウンドトラック(Web Audio。AudioContext を「時間の親」にして再生と同期) ============================ */
  const AU = { ctx: null, voices: new Map(), bufs: new Map() }; // bufs: srcKey → { state, buf, peaks, err, promise }
  function audioCtx() {
    if (AU.ctx) return AU.ctx;
    try {
      AU.ctx = (global.PaintAudio && global.PaintAudio.audioContext && global.PaintAudio.audioContext()) || new (global.AudioContext || global.webkitAudioContext)();
    } catch (_) {
      AU.ctx = null;
    }
    return AU.ctx;
  }
  const audioNow = () => {
    const c = audioCtx();
    return c.currentTime - (c.outputLatency || 0);
  };
  function audioResume() {
    const c = audioCtx();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }
  const srcKey = (s) => (s.type === 'sound' ? `sound:${s.sprite}:${s.name}:${s.md5 || ''}` : s.type === 'song' ? `song:${s.id}` : `file:${s.fid}`);
  const srcName = (s) => (s.type === 'sound' ? `${s.name}(${s.sprite})` : s.type === 'song' ? `♪ ${s.name || s.id}` : s.name || 'ファイル');
  function soundList() {
    const out = [];
    if (typeof SPS === 'undefined') return out;
    for (const sp of SPS) {
      const ls = (sp.ex && Array.isArray(sp.ex.sounds) ? sp.ex.sounds : []).filter((x) => sp.snd && sp.snd[x.md5ext]);
      for (const x of ls) out.push({ sprite: sp.n, name: x.name, md5: x.md5ext, rate: x.rate, count: x.sampleCount });
    }
    return out;
  }
  function pcmToBuffer(pcm) {
    const c = audioCtx();
    const len = pcm.channels[0].length;
    const buf = c.createBuffer(pcm.channels.length, len, pcm.sampleRate);
    pcm.channels.forEach((ch, i) => buf.copyToChannel(ch, i));
    return buf;
  }
  // 波形(ピーク)を、1秒あたり400ブロックの最小・最大で持つ
  function computePeaks(buf) {
    const per = 400, n = Math.max(1, Math.ceil(buf.duration * per)), bl = Math.max(1, Math.floor(buf.sampleRate / per));
    const out = new Float32Array(n * 2);
    const chs = [];
    for (let c = 0; c < buf.numberOfChannels; c++) chs.push(buf.getChannelData(c));
    for (let i = 0; i < n; i++) {
      let mn = 0, mx = 0;
      const s0 = i * bl, s1 = Math.min(buf.length, s0 + bl);
      for (const ch of chs) for (let s = s0; s < s1; s++) (ch[s] < mn && (mn = ch[s]), ch[s] > mx && (mx = ch[s]));
      out[i * 2] = mn;
      out[i * 2 + 1] = mx;
    }
    return out;
  }
  async function decodeSource(src) {
    if (!audioCtx()) throw Error('このブラウザは Web Audio に対応していません');
    const dec = global.PaintAudio && global.PaintAudio.decode;
    if (!dec) throw Error('音のデコード(PaintAudio)が使えません');
    if (src.type === 'sound') {
      const sp = typeof SPS !== 'undefined' ? SPS.find((s) => s.n === src.sprite) : null;
      const meta = sp && (sp.ex.sounds || []).find((x) => x.name === src.name && (!src.md5 || x.md5ext === src.md5));
      const bytes = meta && sp.snd && sp.snd[meta.md5ext];
      if (!bytes) throw Error('音エディターに「' + src.name + '」(' + src.sprite + ')が見つかりません');
      return pcmToBuffer(await dec(bytes));
    }
    if (src.type === 'song') {
      const cp = global.PaintComposer;
      if (!cp || !cp.renderScene) throw Error('作曲エディターが使えません');
      const r = await cp.renderScene(src.id);
      return pcmToBuffer(r.pcm);
    }
    const f = P.files.get(src.fid);
    if (!f) throw Error('音声ファイルのデータがありません');
    return pcmToBuffer(await dec(f.data));
  }
  // トラックの音を用意する(デコードは非同期。済むまでは無音のまま進める)
  function ensureBuffer(tk) {
    const key = srcKey(tk.src);
    let e = AU.bufs.get(key);
    if (!e) {
      e = { state: 'loading', buf: null, peaks: null, err: null };
      e.promise = decodeSource(tk.src).then(
        (buf) => {
          e.buf = buf;
          e.peaks = computePeaks(buf);
          e.state = 'ready';
          if (P.onData) P.onData();
          return buf;
        },
        (err) => {
          e.state = 'error';
          e.err = err && err.message ? err.message : String(err);
          AU.bufs.delete(key);
          AU.failed = AU.failed || new Map();
          AU.failed.set(key, e);
          if (P.onData) P.onData();
          return null;
        },
      );
      AU.bufs.set(key, e);
    }
    return e;
  }
  const trackInfo = (tk) => {
    const key = srcKey(tk.src);
    return AU.bufs.get(key) || (AU.failed && AU.failed.get(key)) || null;
  };
  function startTrack(tk, atFrame) {
    const c = audioCtx();
    const e = AU.bufs.get(srcKey(tk.src));
    if (!c || !e || !e.buf || tk.mute || P.audioMute) return;
    stopVoice(tk.id);
    let off = secOf(atFrame) - secOf(num(tk.start, 1));
    const when = c.currentTime + (off < 0 ? -off : 0);
    off = Math.max(0, off);
    if (off >= e.buf.duration) return;
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = e.buf;
    g.gain.value = clamp(num(tk.vol, 1), 0, 2);
    src.connect(g);
    g.connect(c.destination);
    src.start(when, off);
    const v = { src, g };
    AU.voices.set(tk.id, v);
    src.onended = () => {
      if (AU.voices.get(tk.id) === v) AU.voices.delete(tk.id);
    };
  }
  function stopVoice(id) {
    const v = AU.voices.get(id);
    if (!v) return;
    AU.voices.delete(id);
    try {
      v.src.onended = null;
      v.src.stop();
      v.src.disconnect();
      v.g.disconnect();
    } catch (_) {}
  }
  function audioStopAll() {
    for (const id of [...AU.voices.keys()]) stopVoice(id);
  }
  function audioStartAt(frame) {
    for (const tk of A().audio) {
      if (tk.mute) continue;
      const e = ensureBuffer(tk);
      if (e.state === 'ready') startTrack(tk, frame);
      else if (e.state === 'loading')
        e.promise.then(() => {
          if (P.playing && P.clock === 'audio') startTrack(tk, curFrame()); // 済んだら、いまの位置から合流する
        });
    }
  }
  // 途中でミュート・音量を変えたとき
  function audioRefresh() {
    if (!P.playing || P.clock !== 'audio') return;
    for (const tk of A().audio) {
      const v = AU.voices.get(tk.id);
      if (tk.mute || P.audioMute) stopVoice(tk.id);
      else if (v) v.g.gain.value = clamp(num(tk.vol, 1), 0, 2);
      else {
        const e = ensureBuffer(tk);
        if (e.state === 'ready') startTrack(tk, curFrame());
      }
    }
  }
  // 範囲 [開始フレーム, 終了フレーム] の音を1本にまとめて AudioBuffer で返す(Phase 7 の動画書き出しが使う)
  async function mixdown(range) {
    const a = A();
    const s = range ? num(range[0], a.start) : a.start, e = range ? num(range[1], a.end) : a.end;
    const OC = global.OfflineAudioContext || global.webkitOfflineAudioContext;
    if (!OC) return null;
    const sr = 44100;
    const dur = Math.max(1 / fps(), (Math.max(e, s) - s + 1) / fps());
    const oc = new OC(2, Math.max(1, Math.ceil(dur * sr)), sr);
    for (const tk of a.audio) {
      if (tk.mute) continue;
      const ent = ensureBuffer(tk);
      const buf = ent.state === 'ready' ? ent.buf : await ent.promise;
      if (!buf) continue;
      const rel = secOf(num(tk.start, 1)) - secOf(s);
      const src = oc.createBufferSource(), g = oc.createGain();
      src.buffer = buf;
      g.gain.value = clamp(num(tk.vol, 1), 0, 2);
      src.connect(g);
      g.connect(oc.destination);
      if (rel >= 0) src.start(rel);
      else if (-rel < buf.duration) src.start(0, -rel);
    }
    return oc.startRendering();
  }
  // トラックの追加・削除
  function addTrack(src, start) {
    const a = A();
    const tk = { id: nextId(a.audio), src, start: start == null ? a.start : start, vol: 1, mute: false };
    a.audio.push(tk);
    ensureBuffer(tk);
    return tk;
  }
  function removeTrack(id) {
    const a = A();
    const i = a.audio.findIndex((t) => t.id === id);
    if (i < 0) return false;
    stopVoice(id);
    a.audio.splice(i, 1);
    return true;
  }
  async function addFileTrack(file) {
    const data = new Uint8Array(await file.arrayBuffer());
    if (!data.length) throw Error('空のファイルです');
    const fid = 'f' + (nextFid());
    P.files.set(fid, { name: file.name, mime: file.type || '', data });
    return addTrack({ type: 'file', fid, name: file.name });
  }
  const nextFid = () => {
    let n = 1;
    for (const k of P.files.keys()) n = Math.max(n, (parseInt(String(k).slice(1), 10) || 0) + 1);
    return n;
  };

  /* ============================ 7. タイムラインの画面(ドープシート / グラフ) ============================ */
  const TL = { box: null, bar: null, cv: null, g: null, W: 0, H: 0, dpr: 1, rows: [], need: false, menu: null, drag: null, ptrs: new Map(), lp: 0, armed: null };
  const RULER = 26;
  const ROWH = () => (isCoarse() ? 30 : 24);
  const AUDH = () => (isCoarse() ? 52 : 42);
  const LEFTW = () => (TL.W < 560 ? 118 : 190);
  const fx = (f) => LEFTW() + (f - P.x0) * P.zx;
  const fInv = (x) => P.x0 + (x - LEFTW()) / P.zx;
  const gyOf = (v) => RULER + (TL.H - RULER) / 2 - (v - P.y0) * P.zy;
  const vInv = (y) => P.y0 - (y - RULER - (TL.H - RULER) / 2) / P.zy;
  Object.assign(P, { x0: -2, zx: 14, y0: 0, zy: 20, scrollY: 0 });
  const KCOL = '#d4d4d4', KSEL = '#ffa630', GRID = '#ffffff14', TXT = '#d4d4d4', DIM = '#8c8c8c';
  const hue = (s) => {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return `hsl(${h},70%,62%)`;
  };
  const chanColor = (rel) => (/\.0$/.test(rel) ? '#ff6b6b' : /\.1$/.test(rel) ? '#6bd66b' : /\.2$/.test(rel) ? '#6b9bff' : /\.3$/.test(rel) ? '#dddddd' : hue(rel));

  /* ---- 行(トラックツリー)を作る ---- */
  const descCache = new Map();
  function descOf(owner, rel) {
    const path = owner + '/' + rel;
    let d = descCache.get(path);
    if (!d) {
      d = ext.animatable.describe(path) || {};
      descCache.set(path, d);
    }
    return d;
  }
  function buildRows() {
    const a = A();
    const rows = [];
    const sel = new Set(ext.objects.selection().ids);
    const order = ext.animatable.owners().map((x) => x.key);
    const rank = (o) => {
      const i = order.indexOf(o);
      return i < 0 ? 1e6 : i;
    };
    const owners = Object.keys(a.bind)
      .filter((o) => actById(a.bind[o]) && (!P.selOnly || !isObjOwner(o) || sel.has(+o.slice(4))))
      .sort((x, y) => rank(x) - rank(y));
    const RH = ROWH();
    const all = [];
    rows.push({ t: 'sum', id: 'sum', label: 'サマリー', depth: 0, h: RH, chans: all });
    for (const owner of owners) {
      const act = actById(a.bind[owner]);
      const oid = 'o:' + owner;
      const chans = act.fcurves.map((fc) => ({ fc, owner, act, rel: fc.path }));
      chans.forEach((c) => all.push(c));
      rows.push({ t: 'owner', id: oid, owner, act, label: ownerLabel(owner), sub: act.name, depth: 0, h: RH, chans, collapsible: true });
      if (P.collapsed.has(oid)) continue;
      const groups = new Map();
      for (const c of chans) {
        const g = descOf(owner, c.rel).group || 'その他';
        if (!groups.has(g)) groups.set(g, []);
        groups.get(g).push(c);
      }
      for (const [g, cs] of groups) {
        const gid = oid + '/g:' + g;
        rows.push({ t: 'group', id: gid, owner, label: g, depth: 1, h: RH, chans: cs, collapsible: true });
        if (P.collapsed.has(gid)) continue;
        for (const c of cs) rows.push({ t: 'chan', id: oid + '/' + c.rel, owner, act, fc: c.fc, rel: c.rel, label: descOf(owner, c.rel).label || c.rel, depth: 2, h: RH });
      }
    }
    rows.push({ t: 'audioh', id: 'audioh', label: 'サウンド', depth: 0, h: RH, collapsible: true });
    if (!P.collapsed.has('audioh')) for (const tk of a.audio) rows.push({ t: 'audio', id: 'a:' + tk.id, tk, label: srcName(tk.src), depth: 1, h: AUDH() });
    let y = 0;
    for (const r of rows) {
      r.y = y;
      y += r.h;
    }
    TL.total = y;
    return rows;
  }
  const typeFor = (r) => typeOf(r.owner, r.rel);
  // fcurve の種類(type)を、評価・編集で使えるように付ける
  function tagTypes(rows) {
    for (const r of rows) if (r.t === 'chan') setType(r.fc, typeFor(r));
  }

  /* ---- 描画の道具 ---- */
  function diamond(g, x, y, r, fill, stroke) {
    g.beginPath();
    g.moveTo(x, y - r);
    g.lineTo(x + r, y);
    g.lineTo(x, y + r);
    g.lineTo(x - r, y);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 1;
      g.stroke();
    }
  }
  const KR = () => (isCoarse() ? 7 : 5);
  function niceStep(minPx, perUnit, steps) {
    for (const s of steps) if (s * perUnit >= minPx) return s;
    return steps[steps.length - 1];
  }
  const FSTEPS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000];
  function frameTicks() {
    const f0 = fInv(LEFTW()), f1 = fInv(TL.W);
    let step;
    if (P.secs) step = niceStep(70, P.zx, [fps() / 10, fps() / 5, fps() / 2, fps(), fps() * 2, fps() * 5, fps() * 10, fps() * 30, fps() * 60, fps() * 300]);
    else step = niceStep(60, P.zx, FSTEPS);
    const out = [];
    const base = P.secs ? 1 : 0;
    for (let f = Math.ceil((f0 - base) / step) * step + base; f <= f1 + step; f += step) out.push(f);
    return out;
  }
  const fmtF = (f) => (P.secs ? (((f - 1) / fps()).toFixed(Math.abs(((f - 1) / fps()) % 1) < 1e-6 ? 0 : 2) + 's') : String(Math.round(f * 100) / 100));

  /* ---- 描画 ---- */
  function draw() {
    const g = TL.g;
    if (!g || !TL.W || !TL.H) return;
    const rows = buildRows();
    tagTypes(rows);
    TL.rows = rows;
    const RH = ROWH();
    const dataH = TL.H - RULER;
    P.scrollY = clamp(P.scrollY, 0, Math.max(0, TL.total - dataH));
    g.setTransform(TL.dpr, 0, 0, TL.dpr, 0, 0);
    g.fillStyle = '#262626';
    g.fillRect(0, 0, TL.W, TL.H);
    // データ領域
    g.save();
    g.beginPath();
    g.rect(LEFTW(), RULER, TL.W - LEFTW(), dataH);
    g.clip();
    // 範囲の外側を暗くする
    g.fillStyle = '#00000040';
    const sx = fx(A().start - 0.5), ex = fx(A().end + 0.5);
    g.fillRect(LEFTW(), RULER, Math.max(0, sx - LEFTW()), dataH);
    g.fillRect(Math.max(LEFTW(), ex), RULER, TL.W, dataH);
    if (P.mode === 'graph') drawGraph(g);
    else drawDope(g, rows);
    g.restore();
    drawLeft(g, rows);
    drawRuler(g);
    drawPlayhead(g);
    if (TL.drag && TL.drag.type === 'box') {
      const b = TL.drag;
      g.strokeStyle = '#ffffffb0';
      g.fillStyle = '#ffffff1a';
      const x = Math.min(b.x0, b.x1), y = Math.min(b.y0, b.y1);
      g.fillRect(x, y, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      g.strokeRect(x + 0.5, y + 0.5, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
    }
  }
  function drawGridV(g) {
    g.strokeStyle = GRID;
    g.lineWidth = 1;
    for (const f of frameTicks()) {
      const x = Math.round(fx(f)) + 0.5;
      g.beginPath();
      g.moveTo(x, RULER);
      g.lineTo(x, TL.H);
      g.stroke();
    }
  }
  // 行ごとの、キーのまとまり(同じフレームのキーを1つにする)
  function aggFrames(chans) {
    const m = new Map();
    for (const c of chans) for (const k of c.fc.keys) {
      const key = Math.round(k.f * 1000);
      if (!m.has(key)) m.set(key, { f: k.f, keys: [] });
      m.get(key).keys.push(k);
    }
    return [...m.values()];
  }
  function rowKeysOf(r) {
    if (r.t === 'chan') return r.fc.keys.map((k) => ({ f: k.f, keys: [k] }));
    if (r.chans) return (r._agg = r._agg || aggFrames(r.chans));
    return [];
  }
  function drawDope(g, rows) {
    drawGridV(g);
    const R = KR();
    for (const r of rows) {
      const y0 = RULER + r.y - P.scrollY;
      if (y0 > TL.H || y0 + r.h < RULER) continue;
      const cy = y0 + r.h / 2;
      g.fillStyle = r.t === 'owner' ? '#ffffff0f' : r.t === 'sum' || r.t === 'audioh' ? '#ffffff0a' : '#ffffff05';
      g.fillRect(LEFTW(), y0, TL.W, r.h);
      g.strokeStyle = '#00000040';
      g.beginPath();
      g.moveTo(LEFTW(), Math.round(y0 + r.h) + 0.5);
      g.lineTo(TL.W, Math.round(y0 + r.h) + 0.5);
      g.stroke();
      if (r.t === 'audio') {
        drawAudio(g, r, y0);
        continue;
      }
      if (r.t === 'audioh') continue;
      for (const a of rowKeysOf(r)) {
        const x = fx(a.f);
        if (x < LEFTW() - 10 || x > TL.W + 10) continue;
        const sel = a.keys.every((k) => P.sel.has(k));
        diamond(g, x, cy, r.t === 'chan' ? R : R - 1, sel ? KSEL : r.t === 'chan' ? KCOL : '#b8b8b8', '#000000a0');
      }
    }
  }
  function drawAudio(g, r, y0) {
    const tk = r.tk;
    const info = trackInfo(tk);
    const x0 = fx(num(tk.start, 1));
    const cy = y0 + r.h / 2;
    if (!info || info.state !== 'ready') {
      g.fillStyle = info && info.state === 'error' ? '#ff8a8a' : DIM;
      g.font = '11px system-ui,sans-serif';
      g.textBaseline = 'middle';
      g.fillText(info && info.state === 'error' ? '⚠ ' + info.err : '読み込み中…', Math.max(LEFTW() + 6, x0 + 4), cy);
      return;
    }
    const dur = info.buf.duration, w = dur * fps() * P.zx;
    g.fillStyle = tk.mute ? '#55555566' : '#3a7a5a66';
    g.fillRect(x0, y0 + 2, w, r.h - 4);
    g.strokeStyle = tk.mute ? '#999' : '#6bd6a0';
    g.lineWidth = 1;
    g.beginPath();
    const pk = info.peaks, n = pk.length / 2, half = (r.h - 8) / 2;
    const xa = Math.max(LEFTW(), Math.floor(x0)), xb = Math.min(TL.W, Math.ceil(x0 + w));
    for (let x = xa; x < xb; x++) {
      const i0 = Math.floor(((x - x0) / w) * n), i1 = Math.max(i0 + 1, Math.floor(((x + 1 - x0) / w) * n));
      let mn = 0, mx = 0;
      for (let i = Math.max(0, i0); i < Math.min(n, i1); i++) (pk[i * 2] < mn && (mn = pk[i * 2]), pk[i * 2 + 1] > mx && (mx = pk[i * 2 + 1]));
      g.moveTo(x + 0.5, cy - mx * half * clamp(num(tk.vol, 1), 0, 2));
      g.lineTo(x + 0.5, cy - mn * half * clamp(num(tk.vol, 1), 0, 2) + 0.5);
    }
    g.stroke();
    g.fillStyle = '#ffffffb0';
    g.fillRect(x0, y0 + 2, 2, r.h - 4);
  }
  function drawGraph(g) {
    drawGridV(g);
    // 値の横線
    const stepV = niceStep(34, P.zy, [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000]);
    const v1 = vInv(RULER), v0 = vInv(TL.H);
    g.font = '10px system-ui,sans-serif';
    g.textBaseline = 'bottom';
    for (let v = Math.floor(v0 / stepV) * stepV; v <= v1 + stepV; v += stepV) {
      const y = Math.round(gyOf(v)) + 0.5;
      g.strokeStyle = Math.abs(v) < stepV / 1e3 ? '#ffffff40' : GRID;
      g.beginPath();
      g.moveTo(LEFTW(), y);
      g.lineTo(TL.W, y);
      g.stroke();
      g.fillStyle = DIM;
      g.fillText(String(Math.round(v * 1e4) / 1e4), LEFTW() + 3, y - 1);
    }
    const R = KR() - 1;
    for (const r of TL.rows) {
      if (r.t !== 'chan' || P.hidden.has(r.id) || r.fc.type === 'color') continue;
      const col = chanColor(r.rel);
      const act = r.fc === P.fcSel;
      g.strokeStyle = col;
      g.globalAlpha = act ? 1 : 0.8;
      g.lineWidth = act ? 2 : 1.2;
      g.beginPath();
      let first = true;
      for (let x = LEFTW(); x <= TL.W; x += 2) {
        const v = evalFC(r.fc, fInv(x), r.fc.type);
        if (typeof v !== 'number') continue;
        const y = gyOf(v);
        if (first) g.moveTo(x, y);
        else g.lineTo(x, y);
        first = false;
      }
      g.stroke();
      g.globalAlpha = 1;
      const ks = r.fc.keys;
      ks.forEach((k, i) => {
        if (typeof k.v !== 'number') return;
        const x = fx(k.f), y = gyOf(k.v);
        const sel = P.sel.has(k);
        if (k.i === 'bez' && r.fc.type === 'float' && (sel || act)) {
          g.strokeStyle = sel ? '#ffd9a0' : '#ffffff60';
          g.lineWidth = 1;
          for (const [side, nb] of [['l', ks[i - 1]], ['r', ks[i + 1]]]) {
            if (!nb) continue;
            const h = side === 'l' ? k.hl : k.hr;
            const hx = fx(k.f + h[0]), hy = gyOf(k.v + h[1]);
            g.beginPath();
            g.moveTo(x, y);
            g.lineTo(hx, hy);
            g.stroke();
            g.fillStyle = '#272727';
            g.beginPath();
            g.arc(hx, hy, isCoarse() ? 5 : 3.5, 0, Math.PI * 2);
            g.fill();
            g.stroke();
          }
        }
        diamond(g, x, y, R, sel ? KSEL : col, '#000000a0');
      });
    }
  }
  function drawLeft(g, rows) {
    const L = LEFTW();
    g.save();
    g.beginPath();
    g.rect(0, RULER, L, TL.H - RULER);
    g.clip();
    g.fillStyle = '#2c2c2c';
    g.fillRect(0, RULER, L, TL.H - RULER);
    g.font = '12px system-ui,sans-serif';
    g.textBaseline = 'middle';
    for (const r of rows) {
      const y0 = RULER + r.y - P.scrollY;
      if (y0 > TL.H || y0 + r.h < RULER) continue;
      const cy = y0 + r.h / 2;
      const isTarget = r.owner && r.owner === targetOwner() && (r.t === 'owner');
      g.fillStyle = isTarget ? '#855cd633' : r.t === 'chan' && r.fc === P.fcSel ? '#ffffff14' : 'transparent';
      g.fillRect(0, y0, L, r.h);
      g.strokeStyle = '#00000050';
      g.beginPath();
      g.moveTo(0, Math.round(y0 + r.h) + 0.5);
      g.lineTo(L, Math.round(y0 + r.h) + 0.5);
      g.stroke();
      let x = 6 + r.depth * 12;
      if (r.collapsible) {
        g.fillStyle = DIM;
        g.beginPath();
        if (P.collapsed.has(r.id)) {
          g.moveTo(x, cy - 4);
          g.lineTo(x + 6, cy);
          g.lineTo(x, cy + 4);
        } else {
          g.moveTo(x - 1, cy - 3);
          g.lineTo(x + 7, cy - 3);
          g.lineTo(x + 3, cy + 4);
        }
        g.fill();
        x += 12;
      }
      if (r.t === 'chan') {
        g.fillStyle = chanColor(r.rel);
        g.fillRect(x, cy - 5, 3, 10);
        x += 8;
      }
      g.fillStyle = r.t === 'owner' || r.t === 'sum' || r.t === 'audioh' ? '#f0f0f0' : TXT;
      g.font = (r.t === 'owner' ? '600 ' : '') + '12px system-ui,sans-serif';
      const maxW = L - x - (P.mode === 'graph' && r.t === 'chan' ? 26 : 4);
      let txt = r.label;
      while (txt.length > 1 && g.measureText(txt).width > maxW) txt = txt.slice(0, -1);
      g.fillText(txt === r.label ? txt : txt + '…', x, r.t === 'audio' ? y0 + 12 : cy);
      if (P.mode === 'graph' && r.t === 'chan') {
        const on = !P.hidden.has(r.id);
        g.strokeStyle = DIM;
        g.strokeRect(L - 20.5, cy - 6.5, 12, 12);
        if (on) {
          g.fillStyle = KSEL;
          g.fillRect(L - 18, cy - 4, 8, 8);
        }
      }
    }
    g.restore();
    g.strokeStyle = '#000000';
    g.beginPath();
    g.moveTo(L + 0.5, RULER);
    g.lineTo(L + 0.5, TL.H);
    g.stroke();
  }
  function drawRuler(g) {
    const L = LEFTW();
    g.fillStyle = '#323232';
    g.fillRect(0, 0, TL.W, RULER);
    g.save();
    g.beginPath();
    g.rect(L, 0, TL.W - L, RULER);
    g.clip();
    const sx = fx(A().start - 0.5), ex = fx(A().end + 0.5);
    g.fillStyle = '#ffffff12';
    g.fillRect(sx, 0, ex - sx, RULER);
    g.fillStyle = DIM;
    g.strokeStyle = '#ffffff40';
    g.font = '10px system-ui,sans-serif';
    g.textBaseline = 'top';
    for (const f of frameTicks()) {
      const x = Math.round(fx(f)) + 0.5;
      g.beginPath();
      g.moveTo(x, RULER - 8);
      g.lineTo(x, RULER);
      g.stroke();
      g.fillText(fmtF(f), x + 3, 3);
    }
    // マーカー
    for (const m of A().markers) {
      const x = fx(m.f);
      g.fillStyle = '#ffd04a';
      g.beginPath();
      g.moveTo(x, RULER - 1);
      g.lineTo(x - 4, RULER - 9);
      g.lineTo(x + 4, RULER - 9);
      g.fill();
      if (m.name) {
        g.fillStyle = '#ffd04a';
        g.fillText(m.name, x + 6, RULER - 21 < 2 ? 2 : 13);
      }
    }
    g.restore();
    g.fillStyle = TXT;
    g.font = '11px system-ui,sans-serif';
    g.textBaseline = 'middle';
    g.fillText(P.mode === 'graph' ? 'グラフ' : 'ドープシート', 8, RULER / 2);
    g.strokeStyle = '#000000';
    g.beginPath();
    g.moveTo(0, RULER + 0.5);
    g.lineTo(TL.W, RULER + 0.5);
    g.stroke();
  }
  function drawPlayhead(g) {
    const f = curFrame();
    const x = fx(f);
    if (x < LEFTW() - 20 || x > TL.W + 20) return;
    g.save();
    g.beginPath();
    g.rect(LEFTW(), 0, TL.W - LEFTW(), TL.H);
    g.clip();
    const xi = fx(Math.round(f));
    g.fillStyle = '#ff4d4d22';
    g.fillRect(xi - P.zx / 2, RULER, P.zx, TL.H - RULER);
    g.strokeStyle = '#ff5050';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.round(x) + 0.5, 0);
    g.lineTo(Math.round(x) + 0.5, TL.H);
    g.stroke();
    const t = fmtF(Math.round(f * 100) / 100);
    g.font = '600 11px system-ui,sans-serif';
    const w = g.measureText(t).width + 10;
    g.fillStyle = '#ff5050';
    g.fillRect(x - w / 2, 2, w, 16);
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.fillText(t, x - w / 2 + 5, 10.5);
    g.restore();
  }
  const targetOwner = () => {
    if (P.target) return P.target;
    const s = ext.objects.selection();
    return s.active != null ? 'obj:' + s.active : null;
  };
  function redraw() {
    if (TL.need) return;
    TL.need = true;
    requestAnimationFrame(() => {
      TL.need = false;
      try {
        draw();
      } catch (err) {
        console.error('[three-anim] タイムライン描画エラー:', err);
      }
    });
  }
  function fitView(all) {
    const a = A();
    let lo = a.start, hi = a.end;
    if (all) {
      for (const act of a.actions) for (const fc of act.fcurves) for (const k of fc.keys) (lo = Math.min(lo, k.f)), (hi = Math.max(hi, k.f));
    }
    const w = Math.max(40, TL.W - LEFTW() - 24);
    P.zx = clamp(w / Math.max(1, hi - lo + 2), 0.5, 120);
    P.x0 = lo - 1 - 12 / P.zx;
    if (P.mode === 'graph') fitGraphY();
    redraw();
  }
  function fitGraphY() {
    TL.rows = buildRows();
    tagTypes(TL.rows);
    let lo = Infinity, hi = -Infinity;
    for (const r of TL.rows) {
      if (r.t !== 'chan' || P.hidden.has(r.id) || r.fc.type === 'color') continue;
      for (const k of r.fc.keys) if (typeof k.v === 'number') (lo = Math.min(lo, k.v)), (hi = Math.max(hi, k.v));
    }
    if (!(lo <= hi)) (lo = -1), (hi = 1);
    if (hi - lo < 1e-6) (lo -= 1), (hi += 1);
    const h = Math.max(40, TL.H - RULER - 30);
    P.zy = h / (hi - lo);
    P.y0 = (lo + hi) / 2;
  }

  /* ============================ 8. キーの編集・メニュー・ダイアログ ============================ */
  function keyIndex() {
    const m = new Map();
    for (const act of A().actions) for (const fc of act.fcurves) for (const k of fc.keys) m.set(k, { fc, act });
    return m;
  }
  const ownersOfAct = (act) => Object.keys(A().bind).filter((o) => A().bind[o] === act.id);
  function afterEdit(label, touched, keep, soft) {
    const a = A();
    const idx = new Set();
    for (const fc of touched) idx.add(fc);
    for (const act of a.actions) for (const fc of act.fcurves) if (idx.has(fc)) fixFC(fc, keep, soft);
    for (const act of a.actions) {
      act.fcurves = act.fcurves.filter((fc) => fc.keys.length);
      updateRange(act);
    }
    const alive = new Set(keyIndex().keys());
    P.sel = new Set([...P.sel].filter((k) => alive.has(k)));
    commitAnim(label);
    markEval();
    redraw();
  }
  const selectOnly = (keys) => {
    P.sel = new Set(keys);
    redraw();
  };
  const toggleSel = (keys) => {
    const all = keys.every((k) => P.sel.has(k));
    for (const k of keys) all ? P.sel.delete(k) : P.sel.add(k);
    redraw();
  };
  function selFCs() {
    const idx = keyIndex();
    const m = new Map();
    for (const k of P.sel) {
      const e = idx.get(k);
      if (e) {
        if (!m.has(e.fc)) m.set(e.fc, { act: e.act, keys: [] });
        m.get(e.fc).keys.push(k);
      }
    }
    return m;
  }
  const needSel = () => {
    if (P.sel.size) return true;
    ext.ui.toast('キーを選んでください');
    return false;
  };
  function deleteSelected() {
    if (!needSel()) return;
    const m = selFCs();
    for (const [fc, e] of m) fc.keys = fc.keys.filter((k) => !e.keys.includes(k));
    P.sel = new Set();
    afterEdit('キーを削除', m.keys());
  }
  function duplicateSelected() {
    if (!needSel()) return;
    const m = selFCs();
    const copies = [];
    for (const [fc, e] of m)
      for (const k of e.keys) {
        const c = clone(k);
        fc.keys.push(c);
        copies.push(c);
      }
    P.sel = new Set(copies);
    afterEdit('キーを複製', m.keys(), new Set(copies), true);
    P.sel = new Set(copies);
    ext.ui.toast('複製しました。選択中のキーをドラッグして動かせます');
  }
  function copyKeys() {
    if (!needSel()) return;
    const idx = keyIndex();
    const items = [];
    let lo = Infinity;
    for (const k of P.sel) {
      const e = idx.get(k);
      if (!e) continue;
      const owner = ownersOfAct(e.act)[0];
      items.push({ owner, rel: e.fc.path, key: clone(k) });
      lo = Math.min(lo, k.f);
    }
    P.clip = items.map((x) => Object.assign(x, { df: x.key.f - lo }));
    ext.ui.toast(`${items.length}個のキーをコピーしました`);
  }
  function pasteKeys() {
    if (!P.clip || !P.clip.length) return ext.ui.toast('コピーしたキーがありません');
    const f0 = snapFrame();
    const touched = new Set(), made = [];
    for (const it of P.clip) {
      const target = P.clip.owner || it.owner;
      const act = target && ensureAction(target);
      if (!act) continue;
      const fc = getFC(act, it.rel, true, typeOf(target, it.rel));
      const k = clone(it.key);
      k.f = f0 + it.df;
      fc.keys.push(k);
      touched.add(fc);
      made.push(k);
    }
    P.sel = new Set(made);
    afterEdit('キーを貼り付け', touched, new Set(made));
    P.sel = new Set(made);
  }
  function setInterp(i) {
    if (!needSel()) return;
    const m = selFCs();
    for (const [, e] of m) for (const k of e.keys) k.i = i;
    afterEdit('補間を変更: ' + interpLabel(i), m.keys());
  }
  function setHandleType(ht) {
    if (!needSel()) return;
    const m = selFCs();
    for (const [, e] of m) for (const k of e.keys) k.ht = ht;
    afterEdit('ハンドルを変更: ' + HT[ht], m.keys());
  }
  function snapSelected() {
    if (!needSel()) return;
    const m = selFCs();
    for (const [, e] of m) for (const k of e.keys) k.f = Math.round(k.f);
    afterEdit('キーをフレームに揃える', m.keys(), new Set(P.sel));
  }
  function selectAll() {
    P.sel = new Set(keyIndex().keys());
    redraw();
  }
  // 選んだチャンネル(なければ選択物の変形)へ、現在フレームでキーを打つ・消す
  function keyChannelOrSel(del) {
    if (P.fcSel) {
      const e = [...A().actions].flatMap((act) => act.fcurves.map((fc) => ({ act, fc }))).find((x) => x.fc === P.fcSel);
      const owner = e && ownersOfAct(e.act)[0];
      if (owner) {
        const n = del ? deletePathKey(owner + '/' + P.fcSel.path) : insertPathKey(owner + '/' + P.fcSel.path);
        if (n) return commitAnim(del ? 'キーを削除' : 'キーを挿入');
      }
    }
    del ? unkeySelected() : keySelected();
  }
  function addMarker(f, name) {
    f = Math.round(num(f, curFrame()));
    const a = A();
    if (a.markers.some((m) => m.f === f)) return ext.ui.toast('そのフレームにはすでにマーカーがあります');
    a.markers.push({ f, name: name || '' });
    a.markers.sort((x, y) => x.f - y.f);
    commitAnim('マーカーを追加');
    redraw();
  }
  function nearestMarker(f) {
    let best = null;
    for (const m of A().markers) if (!best || Math.abs(m.f - f) < Math.abs(best.f - f)) best = m;
    return best && Math.abs(best.f - f) * P.zx < 20 ? best : null;
  }

  /* ---- ダイアログ・メニュー ---- */
  function askValue(title, label, value, cb, opt) {
    opt = opt || {};
    const body = document.createElement('div');
    body.className = 'p8-dlg';
    body.innerHTML = `<label class="p8-dl"><span>${esc(label)}</span><input type="${opt.number ? 'number' : 'text'}" ${opt.min != null ? `min="${opt.min}"` : ''} ${opt.max != null ? `max="${opt.max}"` : ''} step="${opt.step || 'any'}" value="${esc(value)}"></label>`;
    const inp = body.querySelector('input');
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        body.closest('.te-ov').querySelector('button.te-prim, button:last-child').click();
      }
    });
    ext.ui.dialog({ title, body, width: 'min(420px,100%)', buttons: [{ label: 'キャンセル' }, { label: 'OK', primary: true, act: () => cb(inp.value) }] });
  }
  function closeMenu() {
    if (TL.menu) {
      TL.menu.remove();
      TL.menu = null;
      document.removeEventListener('pointerdown', onDocDown, true);
    }
  }
  function onDocDown(e) {
    if (TL.menu && !TL.menu.contains(e.target)) closeMenu();
  }
  function openMenu(items, cx, cy) {
    closeMenu();
    const root = Q('#three-editor');
    if (!root) return;
    const m = document.createElement('div');
    m.className = 'p8-menu';
    const render = (list, back) => {
      m.innerHTML = '';
      if (back) {
        const b = document.createElement('button');
        b.textContent = '‹ 戻る';
        b.onclick = () => render(back.list, back.back);
        m.append(b);
      }
      for (const it of list) {
        if (it.sep) {
          m.append(Object.assign(document.createElement('div'), { className: 'p8-sep2' }));
          continue;
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.disabled = !!it.disabled;
        b.innerHTML = `<span>${it.check != null ? (it.check ? '✓ ' : '　') : ''}${esc(it.label)}</span>${it.sub ? '<i>▸</i>' : it.key ? `<i>${esc(it.key)}</i>` : ''}`;
        b.onclick = () => {
          if (it.sub) return render(it.sub, { list, back });
          closeMenu();
          if (it.act) it.act();
        };
        m.append(b);
      }
    };
    render(items, null);
    m.style.visibility = 'hidden';
    root.append(m);
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = clamp(cx, 4, Math.max(4, innerWidth - w - 4)) + 'px';
    m.style.top = clamp(cy, 4, Math.max(4, innerHeight - h - 4)) + 'px';
    m.style.visibility = '';
    TL.menu = m;
    setTimeout(() => document.addEventListener('pointerdown', onDocDown, true), 0);
  }
  const interpItems = (apply) => [
    { label: '定数', act: () => apply('const') },
    { label: 'リニア', act: () => apply('linear') },
    { label: 'ベジェ', act: () => apply('bez') },
    ...Object.keys(EASE_NAMES).map((fn) => ({ label: 'イーズ: ' + EASE_NAMES[fn], sub: ['in', 'out', 'inOut'].map((d) => ({ label: EASE_DIRS[d], act: () => apply(`ease:${fn}:${d}`) })) })),
  ];
  const handleItems = (apply) => Object.keys(HT).map((k) => ({ label: HT[k], act: () => apply(k) }));
  function keyMenu() {
    return [
      { label: 'キーを複製', key: 'Shift+D', act: duplicateSelected },
      { label: 'コピー', key: 'Ctrl+C', act: copyKeys },
      { label: '貼り付け', key: 'Ctrl+V', act: pasteKeys },
      { label: 'キーを削除', key: 'X', act: deleteSelected },
      { sep: 1 },
      { label: '補間', sub: interpItems(setInterp) },
      { label: 'ハンドルの種類', sub: handleItems(setHandleType) },
      { label: '拡大縮小(ドラッグ)', key: 'S', act: () => armScale() },
      { label: 'フレームに揃える', act: snapSelected },
    ];
  }
  function armScale() {
    if (!needSel()) return;
    TL.armed = 'scale';
    ext.ui.toast('現在フレームを中心に、キーをドラッグで拡大縮小します(Escで取り消し)');
  }
  function moreMenu() {
    const cl = !!(P.clip && P.clip.length);
    return [
      { label: '補間(選択キー)', sub: interpItems(setInterp) },
      { label: 'ハンドルの種類(選択キー)', sub: handleItems(setHandleType) },
      { label: '新しいキーの補間', sub: interpItems((i) => ((A().defInterp = i), commitAnim('新しいキーの補間: ' + interpLabel(i))) ) },
      { sep: 1 },
      { label: 'キーを複製', key: 'Shift+D', act: duplicateSelected },
      { label: 'コピー', key: 'Ctrl+C', act: copyKeys },
      { label: '貼り付け', key: 'Ctrl+V', act: pasteKeys, disabled: !cl },
      { label: 'キーを削除', key: 'X', act: deleteSelected },
      { label: '拡大縮小', key: 'S', act: () => armScale() },
      { label: 'フレームに揃える', act: snapSelected },
      { label: '全選択', key: 'A', act: selectAll },
      { label: '選択解除', key: 'Alt+A', act: () => selectOnly([]) },
      { sep: 1 },
      { label: 'アクション管理…', act: openActionManager },
      { label: 'アクションの割り当てを外す', act: () => unbindTarget(), disabled: !(targetOwner() && A().bind[targetOwner()]) },
      { label: 'サウンドを追加…', act: openSoundDialog },
      { label: 'マーカーを追加', act: () => addMarker(snapFrame()) },
      { sep: 1 },
      { label: 'モーションパスを表示', check: P.motion, act: () => ((P.motion = !P.motion), ext.viewport.invalidate()) },
      { label: '選んだオブジェクトだけ表示', check: P.selOnly, act: () => ((P.selOnly = !P.selOnly), redraw()) },
      { label: 'フレームに吸着', check: P.snap, act: () => (P.snap = !P.snap) },
      { label: 'ルーラーを秒で表示', check: P.secs, act: () => ((P.secs = !P.secs), redraw()) },
      { label: '指でボックス選択(タッチ)', check: P.boxMode, act: () => (P.boxMode = !P.boxMode) },
      { label: '音を鳴らさない', check: P.audioMute, act: () => ((P.audioMute = !P.audioMute), audioRefresh(), syncBar()) },
      { label: '全体を表示', key: 'Home', act: () => fitView(true) },
    ];
  }
  function unbindTarget() {
    const o = targetOwner();
    if (!o || !A().bind[o]) return;
    delete A().bind[o];
    commitAnim('アクションの割り当てを外す');
    redraw();
    syncBar();
  }
  function bindTarget(actId) {
    const o = targetOwner();
    if (!o) return ext.ui.toast('アニメーションさせるオブジェクトを選んでください');
    if (actId === 'new') {
      const act = newAction(uniqueActionName(ownerLabel(o) + 'のアクション'));
      A().bind[o] = act.id;
    } else if (actId === '') delete A().bind[o];
    else A().bind[o] = +actId;
    commitAnim('アクションを割り当て');
    markEval();
    redraw();
    syncBar();
  }
  // アクション管理
  function openActionManager() {
    const body = document.createElement('div');
    body.className = 'p8-dlg';
    const build = () => {
      const a = A();
      body.innerHTML = '';
      if (!a.actions.length) body.innerHTML = '<p class="p8-note">アクションはまだありません。オブジェクトへキーを打つと自動で作られます。</p>';
      for (const act of a.actions) {
        const row = document.createElement('div');
        row.className = 'p8-ar';
        const users = ownersOfAct(act).map(ownerLabel).join('、') || '使われていません';
        row.innerHTML = `<input type="text" data-k="name" value="${esc(act.name)}" aria-label="名前">
          <div class="p8-ar2"><span>範囲</span><input type="number" data-k="r0" value="${act.range[0]}" aria-label="範囲の開始"><span>〜</span><input type="number" data-k="r1" value="${act.range[1]}" aria-label="範囲の終了">
          <label><input type="checkbox" data-k="loop" ${act.loop ? 'checked' : ''}> 繰り返し</label></div>
          <div class="p8-note">使用中: ${esc(users)} ／ ${act.fcurves.length}チャンネル</div>
          <div class="p8-btns"><button type="button" data-a="assign">いまの対象へ割り当て</button><button type="button" data-a="range">範囲をキーに合わせる</button><button type="button" data-a="dup">複製</button><button type="button" data-a="del">削除</button></div>`;
        row.addEventListener('change', (e) => {
          const k = e.target.dataset.k;
          if (k === 'name') act.name = e.target.value || act.name;
          else if (k === 'r0') act.range[0] = num(e.target.value, act.range[0]);
          else if (k === 'r1') act.range[1] = num(e.target.value, act.range[1]);
          else if (k === 'loop') act.loop = e.target.checked;
          else return;
          commitAnim('アクションを編集');
          markEval();
          redraw();
        });
        row.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-a]');
          if (!b) return;
          const t = b.dataset.a;
          if (t === 'assign') {
            const o = targetOwner();
            if (!o) return ext.ui.toast('先にオブジェクトを選んでください');
            A().bind[o] = act.id;
            commitAnim('アクションを割り当て');
            markEval();
          } else if (t === 'range') {
            updateRange(act);
            commitAnim('アクションの範囲');
          } else if (t === 'dup') {
            const c = clone(act);
            c.id = nextId(A().actions);
            c.name = uniqueActionName(act.name);
            A().actions.push(c);
            commitAnim('アクションを複製');
          } else if (t === 'del') {
            A().actions.splice(A().actions.indexOf(act), 1);
            for (const o of Object.keys(A().bind)) if (A().bind[o] === act.id) delete A().bind[o];
            commitAnim('アクションを削除');
          }
          redraw();
          syncBar();
          build();
        });
        body.append(row);
      }
    };
    build();
    ext.ui.dialog({ title: 'アクション管理', body, width: 'min(560px,100%)', buttons: [{ label: '閉じる', primary: true }] });
  }
  // サウンドを追加(音エディターの音 / 作曲の曲 / 音声ファイル)
  function openSoundDialog() {
    const body = document.createElement('div');
    body.className = 'p8-dlg';
    const snd = soundList();
    body.innerHTML = `<div class="p8-sh">音エディターの音</div><div class="p8-list" data-l="snd">${snd.length ? '' : '<p class="p8-note">音エディターに音がありません</p>'}</div>
      <div class="p8-sh">作曲エディターの曲</div><div class="p8-list" data-l="song"><p class="p8-note">読み込み中…</p></div>
      <div class="p8-sh">音声ファイル</div><div class="p8-btns"><button type="button" data-a="file">ファイルを選ぶ…</button></div><input type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a" hidden>`;
    const add = (src, label) => {
      const tk = addTrack(src);
      commitAnim('サウンドを追加: ' + label);
      redraw();
      ext.ui.toast('サウンドを追加しました: ' + label);
      return tk;
    };
    const L1 = body.querySelector('[data-l=snd]');
    for (const s of snd) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = `${s.name}(${s.sprite})`;
      b.onclick = () => add({ type: 'sound', sprite: s.sprite, name: s.name, md5: s.md5 }, s.name);
      L1.append(b);
    }
    const L2 = body.querySelector('[data-l=song]');
    const cp = global.PaintComposer;
    (cp && cp.scenes ? cp.scenes() : Promise.reject(Error('作曲エディターが使えません')))
      .then((list) => {
        L2.innerHTML = list.length ? '' : '<p class="p8-note">作曲エディターに曲がありません</p>';
        for (const s of list) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = `♪ ${s.name}`;
          b.onclick = () => add({ type: 'song', id: s.id, name: s.name }, s.name);
          L2.append(b);
        }
      })
      .catch((err) => (L2.innerHTML = `<p class="p8-note">曲の一覧を読めませんでした(${esc(err && err.message)})。作曲エディターを一度開いてからお試しください</p>`));
    const fi = body.querySelector('input[type=file]');
    body.querySelector('[data-a=file]').onclick = () => fi.click();
    fi.onchange = async () => {
      const f = fi.files && fi.files[0];
      fi.value = '';
      if (!f) return;
      try {
        const tk = await addFileTrack(f);
        commitAnim('サウンドを追加: ' + f.name);
        redraw();
        ext.ui.toast('サウンドを追加しました: ' + f.name);
        return tk;
      } catch (err) {
        ext.ui.toast('読み込めませんでした: ' + (err && err.message));
      }
    };
    ext.ui.dialog({ title: 'サウンドを追加', body, width: 'min(520px,100%)', buttons: [{ label: '閉じる', primary: true }] });
  }
  function trackMenu(tk) {
    return [
      { label: tk.mute ? 'ミュートを解除' : 'ミュート', act: () => ((tk.mute = !tk.mute), commitAnim('サウンドのミュート'), audioRefresh(), redraw()) },
      { label: '音量…', act: () => askValue('音量', '音量(0〜2。1が元の大きさ)', tk.vol, (v) => ((tk.vol = clamp(num(v, 1), 0, 2)), commitAnim('サウンドの音量'), audioRefresh(), redraw()), { number: true, min: 0, max: 2, step: 0.05 }) },
      { label: '開始フレーム…', act: () => askValue('開始フレーム', '音を始めるフレーム', tk.start, (v) => ((tk.start = num(v, tk.start)), commitAnim('サウンドの開始位置'), redraw()), { number: true, step: 1 }) },
      { label: '再読み込み', act: () => { AU.bufs.delete(srcKey(tk.src)); AU.failed && AU.failed.delete(srcKey(tk.src)); ensureBuffer(tk); redraw(); } },
      { sep: 1 },
      { label: '削除', act: () => (removeTrack(tk.id), commitAnim('サウンドを削除'), redraw()) },
    ];
  }

  /* ============================ 9. 画面の組み立て・操作(マウス・ペン・タッチ) ============================ */
  const CSS = `
#three-editor .p8-tl{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--te-pn)}
#three-editor .p8-bar{flex:none;display:flex;align-items:center;gap:4px;padding:3px 6px;overflow-x:auto;background:var(--te-hd);border-bottom:1px solid var(--te-bd);scrollbar-width:thin}
#three-editor .p8-bar button{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:32px;min-height:30px;padding:0 8px;border:1px solid #ffffff26;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;font-weight:600;cursor:pointer;white-space:nowrap}
#three-editor .p8-bar button:hover:not(:disabled){background:#ffffff24}
#three-editor .p8-bar button[aria-pressed="true"]{background:var(--te-ac);border-color:var(--te-ac);color:#fff}
#three-editor .p8-bar button svg{width:16px;height:16px;fill:currentColor;stroke:none}
#three-editor .p8-bar .p8-rec[aria-pressed="true"]{background:#c0392b;border-color:#c0392b}
#three-editor .p8-bar .p8-f{flex:none;display:inline-flex;align-items:center;gap:3px;font-size:11px;color:var(--te-dim)}
#three-editor .p8-bar input[type=number],#three-editor .p8-bar select{min-height:30px;padding:0 4px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;font-size:12px;-webkit-user-select:text;user-select:text}
#three-editor .p8-bar input[type=number]{width:58px}
#three-editor .p8-bar select{max-width:140px}
#three-editor .p8-bar select[data-i=loop]{min-width:84px}
#three-editor .p8-bar select[data-i=fps]{min-width:58px}
#three-editor .p8-bar select[data-i=act]{min-width:110px}
#three-editor .p8-bar .p8-sep{flex:none;width:1px;height:20px;background:#ffffff26;margin:0 2px}
#three-editor .p8-main{flex:1;min-height:0;position:relative}
#three-editor .p8-cv{position:absolute;inset:0;width:100%;height:100%;touch-action:none;outline:none;display:block}
#three-editor .p8-menu{position:fixed;z-index:200;min-width:190px;max-width:min(300px,94vw);max-height:min(70vh,520px);overflow:auto;padding:4px;border:1px solid #ffffff26;border-radius:8px;background:#2b2b2b;box-shadow:0 8px 24px #0009}
#three-editor .p8-menu button{display:flex;justify-content:space-between;align-items:center;gap:12px;width:100%;min-height:34px;padding:0 10px;border:0;border-radius:5px;background:transparent;color:var(--te-tx);font-size:13px;text-align:left;cursor:pointer}
#three-editor .p8-menu button:hover:not(:disabled){background:#ffffff1c}
#three-editor .p8-menu button:disabled{opacity:.4;cursor:default}
#three-editor .p8-menu button i{color:var(--te-dim);font-style:normal;font-size:11px}
#three-editor .p8-sep2{height:1px;margin:4px 2px;background:#ffffff22}
#three-editor .p8-w{position:relative;display:block;min-width:0}
#three-editor .p8-w>input[type=number],#three-editor .p8-w>input[type=text]{padding-right:22px}
#three-editor .p8-dia{position:absolute;right:2px;top:50%;transform:translateY(-50%);width:20px;height:24px;padding:0;border:0;background:transparent;color:#8c8c8c;font-size:13px;line-height:24px;cursor:pointer}
#three-editor .p8-dia.anim{color:#6bd66b}
#three-editor .p8-dia.key{color:#ffd04a}
#three-editor .p8-dia.inl{position:static;transform:none;margin-left:6px;vertical-align:middle}
#three-editor input.p8-anim{background:#2d4a2d!important}
#three-editor input.p8-key{background:#5c4d12!important}
#three-editor .p8-dlg{display:flex;flex-direction:column;gap:8px}
#three-editor .p8-dlg input[type=text],#three-editor .p8-dlg input[type=number]{width:100%;min-height:34px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .p8-dl{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--te-dim)}
#three-editor .p8-ar{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px solid #ffffff1f;border-radius:6px;background:#ffffff08}
#three-editor .p8-ar2{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:12px}
#three-editor .p8-ar2 input[type=number]{width:80px}
#three-editor .p8-note{margin:0;color:var(--te-dim);font-size:12px;line-height:1.5}
#three-editor .p8-sh{font-weight:600;font-size:12px;margin-top:4px}
#three-editor .p8-list{display:flex;flex-direction:column;gap:4px}
#three-editor .p8-dlg .p8-btns,#three-editor .p8-list{gap:4px}
#three-editor .p8-dlg .p8-btns{display:flex;flex-wrap:wrap}
#three-editor .p8-dlg button{min-height:34px;padding:0 10px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;font-weight:600;cursor:pointer;text-align:left}
#three-editor .p8-dlg button:hover{background:#ffffff24}
#three-editor .p8s .te-f1{margin-bottom:5px}
#three-editor .p8s select{width:100%;min-width:0;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;box-sizing:border-box}
#three-editor .p8s .p8-btns{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}
#three-editor .p8s button{min-height:34px;padding:0 10px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;font-weight:600;cursor:pointer;text-align:left}
#three-editor .p8s button:hover{background:#ffffff24}
#three-editor .p8-w.fx{display:flex;align-items:center;gap:2px}
#three-editor .p8-w.fx>input{flex:1;min-width:0}
`;
  const IC = {
    first: '<svg viewBox="0 0 24 24"><path d="M4.5 5h2.5v14H4.5zM19 5L8.5 12 19 19z"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><path d="M17 5L7 12l10 7z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6.5 5h4v14h-4zM13.5 5h4v14h-4z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M7 5l10 7-10 7z"/></svg>',
    last: '<svg viewBox="0 0 24 24"><path d="M17 5h2.5v14H17zM5 5l10.5 7L5 19z"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  };
  function buildTimeline() {
    const host = ext.ui.timelineBody({ flush: true });
    if (!host || TL.box) return;
    const st = document.createElement('style');
    st.id = 'three-anim-css';
    st.textContent = CSS;
    document.head.append(st);
    const box = document.createElement('div');
    box.className = 'p8-tl';
    box.innerHTML = `
<div class="p8-bar" role="toolbar" aria-label="タイムライン操作">
  <button type="button" data-a="first" title="開始フレームへ (Shift+←)" aria-label="開始フレームへ">${IC.first}</button>
  <button type="button" data-a="prev" title="前のフレーム (←)" aria-label="前のフレーム">${IC.prev}</button>
  <button type="button" data-a="play" title="再生・停止 (Space)" aria-label="再生・停止" class="p8-play">${IC.play}</button>
  <button type="button" data-a="next" title="次のフレーム (→)" aria-label="次のフレーム">${IC.next}</button>
  <button type="button" data-a="last" title="終了フレームへ (Shift+→)" aria-label="終了フレームへ">${IC.last}</button>
  <label class="p8-f"><span>F</span><input type="number" step="1" data-i="cur" aria-label="現在のフレーム"></label>
  <button type="button" data-a="auto" class="p8-rec" aria-pressed="false" title="自動キー: 変形を確定したとき、位置・回転・拡大縮小へ自動でキーを打つ">● 自動キー</button>
  <button type="button" data-a="key" title="キーを挿入 (I)" aria-label="キーを挿入">◆＋</button>
  <button type="button" data-a="unkey" title="キーを削除 (Alt+I)" aria-label="キーを削除">◇−</button>
  <span class="p8-sep"></span>
  <label class="p8-f"><span>fps</span><select data-i="fps" aria-label="フレームレート"><option>24</option><option>25</option><option>30</option><option>60</option><option value="other">その他…</option></select></label>
  <label class="p8-f"><span>開始</span><input type="number" step="1" data-i="start" aria-label="開始フレーム"></label>
  <label class="p8-f"><span>終了</span><input type="number" step="1" data-i="end" aria-label="終了フレーム"></label>
  <select data-i="loop" aria-label="再生のしかた"><option value="loop">繰り返し</option><option value="once">1回</option><option value="pingpong">往復</option></select>
  <span class="p8-sep"></span>
  <button type="button" data-a="m:dope" aria-pressed="true">ドープシート</button>
  <button type="button" data-a="m:graph" aria-pressed="false">グラフ</button>
  <span class="p8-sep"></span>
  <label class="p8-f"><span>アクション</span><select data-i="act" aria-label="アクション"></select></label>
  <button type="button" data-a="more" title="その他のメニュー" aria-label="その他のメニュー">${IC.more}</button>
</div>
<div class="p8-main"><canvas class="p8-cv" tabindex="0" aria-label="タイムライン(ドープシート・グラフ)"></canvas></div>`;
    host.append(box);
    TL.box = box;
    TL.bar = box.querySelector('.p8-bar');
    TL.cv = box.querySelector('canvas');
    TL.g = TL.cv.getContext('2d');
    TL.main = box.querySelector('.p8-main');
    bindBar();
    bindCanvas();
    const ro = new ResizeObserver(() => {
      const r = TL.main.getBoundingClientRect();
      TL.dpr = global.devicePixelRatio || 1;
      TL.W = Math.floor(r.width);
      TL.H = Math.floor(r.height);
      TL.cv.width = Math.max(1, Math.floor(TL.W * TL.dpr));
      TL.cv.height = Math.max(1, Math.floor(TL.H * TL.dpr));
      if (!TL.fitted && TL.W > 0) {
        TL.fitted = true;
        fitView(false);
      }
      redraw();
    });
    ro.observe(TL.main);
    P.onFrame = () => {
      syncBar(true);
      refreshDia();
      redraw();
    };
    P.onData = () => {
      syncBar();
      redraw();
    };
    P.onPlayState = () => syncBar();
    syncBar();
  }
  function syncBar(light) {
    if (!TL.bar) return;
    const a = A();
    const set = (sel, v) => {
      const el = TL.bar.querySelector(sel);
      if (el && document.activeElement !== el && el.value !== String(v)) el.value = v;
    };
    set('[data-i=cur]', Math.round(curFrame()));
    const pl = TL.bar.querySelector('.p8-play');
    const want = P.playing ? 'pause' : 'play';
    if (pl.dataset.s !== want) {
      pl.dataset.s = want;
      pl.innerHTML = IC[want];
    }
    if (light) return;
    set('[data-i=start]', a.start);
    set('[data-i=end]', a.end);
    set('[data-i=loop]', a.loop);
    const fs = TL.bar.querySelector('[data-i=fps]');
    const fv = String(fps());
    if (![...fs.options].some((o) => o.value === fv || o.textContent === fv)) {
      const o = document.createElement('option');
      o.textContent = fv;
      fs.insertBefore(o, fs.lastElementChild);
    }
    if (document.activeElement !== fs) fs.value = fv;
    const as = TL.bar.querySelector('[data-i=act]');
    const own = targetOwner();
    const opts = [['', own ? 'なし' : '(対象なし)']].concat(a.actions.map((x) => [String(x.id), x.name]), own ? [['new', '＋ 新しいアクション']] : []);
    const sig = JSON.stringify(opts);
    if (as._sig !== sig) {
      as._sig = sig;
      as.innerHTML = opts.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
    }
    as.disabled = !own;
    if (document.activeElement !== as) as.value = own && a.bind[own] ? String(a.bind[own]) : '';
    const tg = (sel, on) => TL.bar.querySelector(sel).setAttribute('aria-pressed', String(!!on));
    tg('[data-a=auto]', a.autoKey);
    tg('[data-a="m:dope"]', P.mode === 'dope');
    tg('[data-a="m:graph"]', P.mode === 'graph');
  }
  function bindBar() {
    TL.bar.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a]');
      if (!b) return;
      const a = b.dataset.a;
      b.blur(); // Space で再生を切り替えたとき、押したボタンがもう一度反応しないように
      if (a === 'first') jumpStart();
      else if (a === 'last') jumpEnd();
      else if (a === 'prev') stepFrame(-1);
      else if (a === 'next') stepFrame(1);
      else if (a === 'play') togglePlay();
      else if (a === 'auto') {
        A().autoKey = !A().autoKey;
        commitAnim('自動キー ' + (A().autoKey ? 'ON' : 'OFF'));
        syncBar();
      } else if (a === 'key') keyChannelOrSel(false);
      else if (a === 'unkey') keyChannelOrSel(true);
      else if (a === 'm:dope' || a === 'm:graph') {
        P.mode = a.slice(2);
        if (P.mode === 'graph') (TL.rows = buildRows()), tagTypes(TL.rows), fitGraphY();
        syncBar();
        redraw();
      } else if (a === 'more') {
        const r = b.getBoundingClientRect();
        openMenu(moreMenu(), r.left, Math.max(4, r.top - 420));
      }
    });
    TL.bar.addEventListener('change', (e) => {
      const i = e.target.dataset.i;
      if (!i) return;
      const v = e.target.value;
      const a = A();
      if (i === 'cur') setFrame(Math.round(num(v, 1)), { now: true });
      else if (i === 'start') {
        a.start = Math.round(num(v, a.start));
        if (a.end < a.start) a.end = a.start;
        commitAnim('開始フレーム');
        redraw();
      } else if (i === 'end') {
        a.end = Math.max(a.start, Math.round(num(v, a.end)));
        commitAnim('終了フレーム');
        redraw();
      } else if (i === 'loop') {
        a.loop = v;
        commitAnim('再生のしかた');
      } else if (i === 'fps') {
        if (v === 'other') askValue('フレームレート', 'fps(1〜120)', fps(), (x) => setFps(num(x, fps())), { number: true, min: 1, max: 120, step: 1 });
        else setFps(+v);
      } else if (i === 'act') bindTarget(v);
    });
  }
  function setFps(v) {
    const was = P.playing;
    if (was) stop({ keep: true });
    A().fps = clamp(Math.round(v), 1, 120);
    commitAnim('フレームレート');
    syncBar();
    redraw();
    audioRefresh();
  }

  /* ---- キャンバスの操作 ---- */
  const loc = (e) => {
    const r = TL.cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const rowAt = (y) => {
    const yy = y - RULER + P.scrollY;
    return TL.rows.find((r) => yy >= r.y && yy < r.y + r.h) || null;
  };
  const TOL = () => (isCoarse() ? 14 : 8);
  function hit(x, y) {
    if (y < RULER) return { zone: 'ruler', x, y };
    if (x < LEFTW()) return { zone: 'tree', row: rowAt(y), x, y };
    const tol = TOL();
    if (P.mode === 'graph') {
      let best = null, bd = tol * tol;
      for (const r of TL.rows) {
        if (r.t !== 'chan' || P.hidden.has(r.id) || r.fc.type === 'color') continue;
        const act = r.fc === P.fcSel, ks = r.fc.keys;
        ks.forEach((k, i) => {
          if (typeof k.v !== 'number') return;
          const kx = fx(k.f), ky = gyOf(k.v);
          if (k.i === 'bez' && r.fc.type === 'float' && (P.sel.has(k) || act))
            for (const [side, nb] of [['l', ks[i - 1]], ['r', ks[i + 1]]]) {
              if (!nb) continue;
              const h = side === 'l' ? k.hl : k.hr;
              const d = (fx(k.f + h[0]) - x) ** 2 + (gyOf(k.v + h[1]) - y) ** 2;
              if (d < bd) (bd = d), (best = { zone: 'handle', row: r, key: k, side, fc: r.fc, x, y });
            }
          const d = (kx - x) ** 2 + (ky - y) ** 2;
          if (d < bd) (bd = d), (best = { zone: 'key', row: r, keys: [k], fc: r.fc, x, y });
        });
      }
      return best || { zone: 'empty', x, y, row: rowAt(y) };
    }
    const r = rowAt(y);
    if (!r) return { zone: 'empty', x, y };
    if (r.t === 'audio') return { zone: 'audio', row: r, x, y };
    let best = null, bd = tol;
    for (const a of rowKeysOf(r)) {
      const d = Math.abs(fx(a.f) - x);
      if (d < bd) (bd = d), (best = a);
    }
    if (best) return { zone: 'key', row: r, keys: best.keys, fc: r.t === 'chan' ? r.fc : null, x, y };
    return { zone: 'empty', x, y, row: r };
  }
  function treeClick(h) {
    const r = h.row;
    if (!r) return;
    const arrowX = 6 + r.depth * 12;
    if (r.collapsible && h.x < arrowX + 16) {
      P.collapsed.has(r.id) ? P.collapsed.delete(r.id) : P.collapsed.add(r.id);
      return redraw();
    }
    if (P.mode === 'graph' && r.t === 'chan' && h.x > LEFTW() - 26) {
      P.hidden.has(r.id) ? P.hidden.delete(r.id) : P.hidden.add(r.id);
      return redraw();
    }
    if (r.t === 'owner') {
      P.target = r.owner;
      if (isObjOwner(r.owner)) ext.objects.select([+r.owner.slice(4)]);
      syncBar();
    } else if (r.t === 'chan') {
      P.fcSel = r.fc;
      P.target = r.owner;
      selectOnly(r.fc.keys);
      syncBar();
    } else if (r.t === 'group' || r.t === 'sum') selectOnly(r.chans.flatMap((c) => c.fc.keys));
    else if (r.collapsible) {
      P.collapsed.has(r.id) ? P.collapsed.delete(r.id) : P.collapsed.add(r.id);
    }
    redraw();
  }
  function contextAt(h, cx, cy) {
    if (h.zone === 'key' || h.zone === 'handle') {
      const keys = h.keys || [h.key];
      if (!keys.every((k) => P.sel.has(k))) selectOnly(keys);
      return openMenu(keyMenu(), cx, cy);
    }
    if (h.zone === 'audio') return openMenu(trackMenu(h.row.tk), cx, cy);
    if (h.zone === 'ruler') {
      const f = Math.round(fInv(h.x));
      const mk = nearestMarker(f);
      return openMenu([
        { label: 'マーカーを追加(現在フレーム)', act: () => addMarker(snapFrame()) },
        { label: 'マーカーを追加(ここ)', act: () => addMarker(f) },
        { label: 'マーカーの名前を変える', disabled: !mk, act: () => askValue('マーカー', '名前', mk.name, (v) => ((mk.name = v), commitAnim('マーカーの名前'), redraw())) },
        { label: 'マーカーを削除', disabled: !mk, act: () => (A().markers.splice(A().markers.indexOf(mk), 1), commitAnim('マーカーを削除'), redraw()) },
        { sep: 1 },
        { label: 'ここを開始フレームにする', act: () => ((A().start = f), (A().end = Math.max(A().end, f)), commitAnim('開始フレーム'), syncBar(), redraw()) },
        { label: 'ここを終了フレームにする', act: () => ((A().end = Math.max(A().start, f)), commitAnim('終了フレーム'), syncBar(), redraw()) },
      ], cx, cy);
    }
    if (h.zone === 'tree' && h.row) {
      const r = h.row;
      if (r.t === 'chan') {
        return openMenu([
          { label: '現在フレームにキーを挿入', act: () => { insertPathKey(r.owner + '/' + r.rel); commitAnim('キーを挿入'); redraw(); } },
          { label: 'サイクル(繰り返し)', check: !!r.fc.cycle, act: () => { r.fc.cycle = !r.fc.cycle; commitAnim('サイクル'); markEval(); redraw(); } },
          { label: 'このチャンネルを削除', act: () => { r.act.fcurves.splice(r.act.fcurves.indexOf(r.fc), 1); commitAnim('チャンネルを削除'); redraw(); } },
        ], cx, cy);
      }
      if (r.t === 'owner') {
        return openMenu([
          { label: 'アクションの割り当てを外す', act: () => { P.target = r.owner; unbindTarget(); } },
          { label: 'アクション管理…', act: openActionManager },
        ], cx, cy);
      }
    }
    // 何もない所
    const f = Math.round(fInv(h.x));
    openMenu([
      { label: 'キーを貼り付け', key: 'Ctrl+V', act: pasteKeys, disabled: !(P.clip && P.clip.length) },
      { label: '全選択', key: 'A', act: selectAll },
      { label: '選択解除', act: () => selectOnly([]) },
      { sep: 1 },
      { label: 'ここへ移動', act: () => setFrame(f) },
      { label: 'マーカーを追加(ここ)', act: () => addMarker(f) },
      { label: '全体を表示', key: 'Home', act: () => fitView(true) },
    ], cx, cy);
  }
  function startKeyDrag(keys, x, y) {
    const idx = keyIndex();
    const orig = new Map();
    for (const k of P.sel.size ? P.sel : keys) orig.set(k, { f: k.f, v: k.v });
    const fcs = new Set();
    for (const k of orig.keys()) {
      const e = idx.get(k);
      if (e) fcs.add(e.fc);
    }
    TL.drag = { type: 'keys', orig, x0: x, y0: y, moved: false, fcs };
  }
  function moveKeys(x, y) {
    const d = TL.drag;
    const dx = (x - d.x0) / P.zx;
    const df = P.snap ? Math.round(dx) : dx;
    const dv = P.mode === 'graph' ? -(y - d.y0) / P.zy : 0;
    if (Math.abs(x - d.x0) + Math.abs(y - d.y0) > 3) d.moved = true;
    for (const [k, o] of d.orig) {
      k.f = o.f + df;
      if (dv && typeof o.v === 'number') k.v = o.v + dv;
    }
    for (const fc of d.fcs) {
      if (dv && (fc.type === 'bool' || fc.type === 'int')) for (const k of fc.keys) if (d.orig.has(k)) k.v = fc.type === 'bool' ? clamp(Math.round(k.v), 0, 1) : Math.round(k.v);
      fc.keys.sort((p, q) => p.f - q.f);
      fixHandles(fc);
    }
    P.needEval = true;
    ext.evaluate.run('anim');
    ext.viewport.invalidate();
    redraw();
  }
  function endDrag(e, h0) {
    const d = TL.drag;
    TL.drag = null;
    if (!d) return;
    const L = loc(e);
    if (d.type === 'scrub' || d.type === 'pan' || d.type === 'treescroll') {
      if (d.type === 'treescroll' && !d.moved) treeClick(h0);
      return redraw();
    }
    if (d.type === 'keys') {
      if (!d.moved) {
        const keys = h0.keys || [];
        if (!e.shiftKey) selectOnly(keys);
        return;
      }
      afterEdit('キーを移動', d.fcs, new Set(d.orig.keys()));
    } else if (d.type === 'scale') {
      afterEdit('キーを拡大縮小', d.fcs, new Set(d.orig.keys()));
    } else if (d.type === 'handle') {
      afterEdit('ハンドルを動かす', [d.fc]);
    } else if (d.type === 'track') {
      if (d.moved) commitAnim('サウンドを動かす');
    } else if (d.type === 'box') {
      boxSelect(d, e.shiftKey);
    }
    redraw();
  }
  function boxSelect(b, add) {
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    const out = [];
    if (P.mode === 'graph') {
      for (const r of TL.rows) {
        if (r.t !== 'chan' || P.hidden.has(r.id) || r.fc.type === 'color') continue;
        for (const k of r.fc.keys) {
          if (typeof k.v !== 'number') continue;
          const kx = fx(k.f), ky = gyOf(k.v);
          if (kx >= x0 && kx <= x1 && ky >= y0 && ky <= y1) out.push(k);
        }
      }
    } else {
      for (const r of TL.rows) {
        const ry = RULER + r.y - P.scrollY;
        if (ry + r.h < y0 || ry > y1 || r.t === 'audio' || r.t === 'audioh') continue;
        if (r.t !== 'chan') continue;
        for (const k of r.fc.keys) {
          const kx = fx(k.f);
          if (kx >= x0 && kx <= x1) out.push(k);
        }
      }
    }
    P.sel = add ? new Set([...P.sel, ...out]) : new Set(out);
  }
  function bindCanvas() {
    const cv = TL.cv;
    let h0 = null, pinch = null;
    const cancelLP = () => {
      clearTimeout(TL.lp);
      TL.lp = 0;
    };
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const { x, y } = loc(e);
      contextAt(hit(x, y), e.clientX, e.clientY);
    });
    cv.addEventListener('pointerenter', () => (P.hover = true));
    cv.addEventListener('pointerleave', () => (P.hover = false));
    cv.addEventListener('pointerdown', (e) => {
      cv.focus({ preventScroll: true });
      cv.setPointerCapture(e.pointerId);
      closeMenu();
      const { x, y } = loc(e);
      TL.ptrs.set(e.pointerId, { x, y, type: e.pointerType });
      P.hover = true;
      if (TL.ptrs.size === 2) {
        cancelLP();
        TL.drag = null;
        const [p1, p2] = [...TL.ptrs.values()];
        pinch = { dx: Math.abs(p1.x - p2.x) || 1, dy: Math.abs(p1.y - p2.y) || 1, cx: (p1.x + p2.x) / 2, cy: (p1.y + p2.y) / 2, x0: P.x0, zx: P.zx, y0: P.y0, zy: P.zy, fAt: fInv((p1.x + p2.x) / 2) };
        return;
      }
      if (e.button === 2) return;
      const h = (h0 = hit(x, y));
      h.shift = e.shiftKey;
      if (e.button === 1) {
        e.preventDefault();
        TL.drag = { type: 'pan', x0: x, y0: y, ox: P.x0, oy: P.y0, os: P.scrollY };
        return;
      }
      const moved0 = { x, y };
      TL.lp = setTimeout(() => {
        TL.lp = 0;
        const d = TL.drag;
        if (d && d.moved) return;
        TL.drag = null;
        TL.ptrs.clear();
        contextAt(h, e.clientX, e.clientY);
      }, 520);
      if (h.zone === 'ruler') {
        if (P.playing) stop({ keep: true });
        const mk = nearestMarker(fInv(x));
        if (mk && Math.abs(fx(mk.f) - x) < 8 && y > RULER - 12) {
          TL.drag = { type: 'scrub', x0: x, y0: y };
          return setFrame(mk.f);
        }
        TL.drag = { type: 'scrub', x0: x, y0: y };
        return setFrame(P.snap ? Math.round(fInv(x)) : fInv(x));
      }
      if (h.zone === 'tree') {
        TL.drag = { type: 'treescroll', y0: y, s0: P.scrollY, moved: false };
        return;
      }
      if (TL.armed === 'scale') {
        TL.armed = null;
        const idx = keyIndex();
        const orig = new Map();
        const fcs = new Set();
        for (const k of P.sel) {
          orig.set(k, { f: k.f, v: k.v });
          const e2 = idx.get(k);
          if (e2) fcs.add(e2.fc);
        }
        TL.drag = { type: 'scale', orig, fcs, x0: x, pivot: curFrame(), moved: true };
        return;
      }
      if (h.zone === 'handle') {
        TL.drag = { type: 'handle', key: h.key, side: h.side, fc: h.fc, moved: false };
        return;
      }
      if (h.zone === 'key') {
        const keys = h.keys;
        if (e.shiftKey) toggleSel(keys);
        else if (!keys.every((k) => P.sel.has(k))) selectOnly(keys);
        if (h.fc) P.fcSel = h.fc;
        startKeyDrag(keys, x, y);
        return;
      }
      if (h.zone === 'audio') {
        TL.drag = { type: 'track', tk: h.row.tk, x0: x, s0: num(h.row.tk.start, 1), moved: false };
        return;
      }
      // 何もない所: マウスはボックス選択、指はパン(「指でボックス選択」をONにするとボックス選択)
      if (e.pointerType === 'touch' && !P.boxMode) TL.drag = { type: 'pan', x0: x, y0: y, ox: P.x0, oy: P.y0, os: P.scrollY, moved: false, clear: true };
      else TL.drag = { type: 'box', x0: x, y0: y, x1: x, y1: y, moved: false };
      void moved0;
    });
    cv.addEventListener('pointermove', (e) => {
      const { x, y } = loc(e);
      const p = TL.ptrs.get(e.pointerId);
      if (p) {
        p.x = x;
        p.y = y;
      }
      if (pinch && TL.ptrs.size >= 2) {
        const [p1, p2] = [...TL.ptrs.values()];
        const kx = (Math.abs(p1.x - p2.x) || 1) / pinch.dx, ky = (Math.abs(p1.y - p2.y) || 1) / pinch.dy;
        P.zx = clamp(pinch.zx * (pinch.dx > 24 ? kx : Math.hypot(kx, ky)), 0.3, 200);
        const cx = (p1.x + p2.x) / 2;
        P.x0 = pinch.fAt - (cx - LEFTW()) / P.zx;
        if (P.mode === 'graph' && pinch.dy > 24) P.zy = clamp(pinch.zy * ky, 0.001, 1e5);
        return redraw();
      }
      const d = TL.drag;
      if (!d) {
        const h = hit(x, y);
        cv.style.cursor = h.zone === 'key' || h.zone === 'handle' ? 'pointer' : h.zone === 'ruler' ? 'ew-resize' : 'default';
        return;
      }
      if (d.moved === false && Math.abs(x - (d.x0 ?? x)) + Math.abs(y - (d.y0 ?? y)) > 5) {
        d.moved = true;
        cancelLP();
      }
      if (d.type === 'scrub') {
        cancelLP();
        return setFrame(P.snap ? Math.round(fInv(x)) : fInv(x));
      }
      if (d.type === 'keys') {
        if (d.moved || Math.abs(x - d.x0) + Math.abs(y - d.y0) > 4) {
          cancelLP();
          moveKeys(x, y);
        }
        return;
      }
      if (d.type === 'scale') {
        const dp = fx(d.pivot), den = d.x0 - dp;
        const k = Math.abs(den) < 4 ? 1 : (x - dp) / den;
        for (const [key, o] of d.orig) key.f = d.pivot + (o.f - d.pivot) * k;
        for (const fc of d.fcs) {
          fc.keys.sort((a, b) => a.f - b.f);
          fixHandles(fc);
        }
        P.needEval = true;
        ext.evaluate.run('anim');
        return redraw();
      }
      if (d.type === 'handle') {
        cancelLP();
        d.moved = true;
        const k = d.key;
        let hx = fInv(x) - k.f, hy = vInv(y) - k.v;
        if (d.side === 'l') hx = Math.min(hx, -0.01);
        else hx = Math.max(hx, 0.01);
        k[d.side === 'l' ? 'hl' : 'hr'] = [hx, hy];
        k.ht = 'fr';
        P.needEval = true;
        ext.evaluate.run('anim');
        return redraw();
      }
      if (d.type === 'track') {
        if (!d.moved) return;
        cancelLP();
        d.tk.start = d.s0 + (P.snap ? Math.round((x - d.x0) / P.zx) : (x - d.x0) / P.zx);
        return redraw();
      }
      if (d.type === 'box') {
        if (d.moved) cancelLP();
        d.x1 = x;
        d.y1 = y;
        return redraw();
      }
      if (d.type === 'pan') {
        if (!d.moved && Math.abs(x - d.x0) + Math.abs(y - d.y0) < 5) return;
        d.moved = true;
        cancelLP();
        P.x0 = d.ox - (x - d.x0) / P.zx;
        if (P.mode === 'graph') P.y0 = d.oy + (y - d.y0) / P.zy;
        else P.scrollY = d.os - (y - d.y0);
        return redraw();
      }
      if (d.type === 'treescroll') {
        if (Math.abs(y - d.y0) > 5) {
          d.moved = true;
          cancelLP();
        }
        if (d.moved) {
          P.scrollY = d.s0 - (y - d.y0);
          redraw();
        }
      }
    });
    const up = (e) => {
      cancelLP();
      TL.ptrs.delete(e.pointerId);
      if (TL.ptrs.size < 2) pinch = null;
      try {
        cv.releasePointerCapture(e.pointerId);
      } catch (_) {}
      const d = TL.drag;
      if (d && d.type === 'pan' && !d.moved && d.clear && !e.shiftKey) selectOnly([]);
      if (d && d.type === 'box' && !d.moved && !e.shiftKey) selectOnly([]);
      if (d && d.type === 'treescroll' && !d.moved) {
        TL.drag = null;
        return treeClick(h0);
      }
      if (e.type === 'pointercancel') {
        TL.drag = null;
        return redraw();
      }
      endDrag(e, h0 || {});
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const { x, y } = loc(e);
        const k = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015));
        if (x < LEFTW() && !e.ctrlKey) {
          P.scrollY += e.deltaY;
          return redraw();
        }
        if (e.ctrlKey || e.metaKey) {
          if (P.mode === 'graph') {
            const v = vInv(y);
            P.zy = clamp(P.zy * k, 0.001, 1e5);
            P.y0 = v + (y - RULER - (TL.H - RULER) / 2) / P.zy;
          } else P.x0 += e.deltaY / P.zx / 3;
        } else if (e.shiftKey) {
          if (P.mode === 'graph') P.y0 -= e.deltaY / P.zy / 3;
          else P.scrollY += e.deltaY;
        } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) P.x0 += e.deltaX / P.zx;
        else {
          const f = fInv(x);
          P.zx = clamp(P.zx * k, 0.3, 200);
          P.x0 = f - (x - LEFTW()) / P.zx;
        }
        redraw();
      },
      { passive: false },
    );
  }
  // マウスが重なっているときの、タイムライン専用のキー(ビューポートの X・A などと取り合わないように)
  function timelineKey(k) {
    if (!P.hover || !TL.cv) return false;
    const c = k.code;
    if (c === 'Escape' && TL.armed) return (TL.armed = null), true;
    if (c === 'Delete' || (c === 'KeyX' && !k.ctrl && !k.shift && !k.alt)) return deleteSelected(), true;
    if (c === 'KeyD' && k.shift) return duplicateSelected(), true;
    if (c === 'KeyC' && k.ctrl) return copyKeys(), true;
    if (c === 'KeyV' && k.ctrl) return pasteKeys(), true;
    if (c === 'KeyA' && !k.ctrl && !k.shift) return k.alt ? selectOnly([]) : selectAll(), true;
    if (c === 'KeyS' && !k.ctrl && !k.alt && !k.shift) return armScale(), true;
    if (c === 'Home') return fitView(true), true;
    return false;
  }

  /* ============================ 10. プロパティ欄の◆ボタン(data-ap のある数値欄へ自動で付く) ============================ */
  function pathKeyState(path) {
    const owner = apOwner(path), rel = apRel(path);
    const act = boundAction(owner);
    if (!act) return 'none';
    const f = snapFrame();
    let anim = false, key = false;
    for (const r of keyRels(owner, rel)) {
      const fc = getFC(act, r, false);
      if (fc && fc.keys.length) {
        anim = true;
        if (fc.keys.some((k) => Math.abs(k.f - f) < 0.5 - 1e-6)) key = true;
      }
    }
    return key ? 'key' : anim ? 'anim' : 'none';
  }
  function toggleKeyAt(path) {
    const st = pathKeyState(path);
    if (st === 'key') {
      if (deletePathKey(path)) commitAnim('キーを削除');
    } else {
      const n = insertPathKey(path);
      if (n) commitAnim('キーを挿入');
      else ext.ui.toast('このプロパティにはキーを打てません');
    }
    refreshDia();
    redraw();
  }
  function paintDia(btn, inp, st) {
    btn.className = 'p8-dia' + (btn.dataset.inl ? ' inl' : '') + (st === 'key' ? ' key' : st === 'anim' ? ' anim' : '');
    btn.textContent = st === 'none' ? '◇' : '◆';
    btn.title = st === 'key' ? 'キーを削除(現在フレーム)' : 'キーを挿入(現在フレーム)';
    btn.setAttribute('aria-label', btn.title);
    inp.classList.toggle('p8-key', st === 'key');
    inp.classList.toggle('p8-anim', st === 'anim');
  }
  function decorateProps(info) {
    const root = (info && info.root) || Q('#three-editor .te-pp');
    if (!root) return;
    root.querySelectorAll('[data-ap]').forEach((inp) => {
      if (inp.dataset.p8) return;
      const path = inp.getAttribute('data-ap');
      const btn = document.createElement('button');
      btn.type = 'button';
      const t = inp.type;
      inp.dataset.p8 = '1';
      btn._inp = inp;
      btn.dataset.path = path;
      if (t === 'checkbox') {
        btn.dataset.inl = '1';
        (inp.closest('label') || inp.parentNode).append(btn);
      } else {
        const w = document.createElement('span');
        w.className = 'p8-w' + (t === 'range' || t === 'color' ? ' fx' : '');
        if (t === 'range' || t === 'color') btn.dataset.inl = '1';
        inp.parentNode.insertBefore(w, inp);
        w.append(inp, btn);
      }
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleKeyAt(path);
      });
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openMenu([{ label: 'このプロパティのアニメーションを削除', act: () => clearPathAnim(path) }], e.clientX, e.clientY);
      });
      let lp = 0;
      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        lp = setTimeout(() => {
          lp = -1;
          openMenu([{ label: 'このプロパティのアニメーションを削除', act: () => clearPathAnim(path) }], e.clientX, e.clientY);
        }, 520);
      });
      btn.addEventListener('pointerup', (e) => {
        if (lp === -1) e.stopPropagation();
        clearTimeout(lp > 0 ? lp : 0);
      });
      paintDia(btn, inp, pathKeyState(path));
    });
  }
  function clearPathAnim(path) {
    const owner = apOwner(path), act = boundAction(owner);
    if (!act) return;
    const rels = keyRels(owner, apRel(path));
    act.fcurves = act.fcurves.filter((fc) => !rels.includes(fc.path));
    commitAnim('アニメーションを削除');
    refreshDia();
    redraw();
  }
  function refreshDia() {
    document.querySelectorAll('#three-editor .p8-dia').forEach((b) => {
      if (!b.isConnected || !b._inp) return;
      paintDia(b, b._inp, pathKeyState(b.dataset.path));
    });
  }
  // プロパティ欄の「アニメーション」(回転のキーの種類・アクション・キーを打つ)
  function animSection(body, p, first) {
    const owner = 'obj:' + p.id;
    let f = body._p8;
    if (!f || first || body._p8id !== p.id) {
      body._p8id = p.id;
      body.classList.add('p8s');
      body.innerHTML = `
<div class="te-f1"><span>回転のキー</span><select data-k="rot" aria-label="回転のキーの種類"><option value="euler">オイラー角(XYZ)</option><option value="quat">クォータニオン(slerp)</option></select></div>
<div class="te-f1"><span>アクション</span><select data-k="act" aria-label="アクション"></select></div>
<div class="p8-btns"><button type="button" data-a="key">キーを打つ(位置・回転・拡大縮小)</button><button type="button" data-a="unkey">現在フレームのキーを消す</button></div>
<p class="p8-note">数値欄の ◇ を押すと、その値だけにキーを打てます。</p>`;
      body.addEventListener('change', (e) => {
        const k = e.target.dataset.k;
        const ow = 'obj:' + body._p8id;
        if (k === 'rot') {
          A().rotq[ow] = e.target.value === 'quat';
          commitAnim('回転キーの種類');
          markEval();
          refreshDia();
        } else if (k === 'act') {
          P.target = ow;
          bindTarget(e.target.value);
        }
      });
      body.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-a]');
        if (!b) return;
        const ow = 'obj:' + body._p8id;
        P.target = ow;
        if (b.dataset.a === 'key') {
          if (insertTransformKeys([body._p8id])) commitAnim('キーを挿入');
        } else if (deleteTransformKeys([body._p8id])) commitAnim('キーを削除');
        refreshDia();
        redraw();
      });
      body._p8 = f = true;
    }
    const a = A();
    const rs = body.querySelector('[data-k=rot]');
    if (document.activeElement !== rs) rs.value = rotQuat(owner) ? 'quat' : 'euler';
    const as = body.querySelector('[data-k=act]');
    const opts = [['', 'なし']].concat(a.actions.map((x) => [String(x.id), x.name]), [['new', '＋ 新しいアクション']]);
    const sig = JSON.stringify(opts);
    if (as._sig !== sig) {
      as._sig = sig;
      as.innerHTML = opts.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
    }
    if (document.activeElement !== as) as.value = a.bind[owner] ? String(a.bind[owner]) : '';
  }

  /* ============================ 11. モーションパス(ビューポートに、キー位置を結ぶ曲線) ============================ */
  function motionOverlay(c, info) {
    if (!P.motion || !P.ready) return;
    const T = ext.THREE;
    for (const id of ext.objects.selection().ids) {
      const p = ext.objects.get(id);
      const act = p && boundAction('obj:' + id);
      if (!act) continue;
      const fcs = [0, 1, 2].map((i) => getFC(act, 'pos.' + i, false));
      if (!fcs.some((x) => x && x.keys.length)) continue;
      const par = p.parent != null ? ext.objects.get(p.parent) : null;
      const base = p.object3d.position;
      const at = (f) => {
        const ft = actionTime(act, f);
        const v = new T.Vector3(...[0, 1, 2].map((i) => (fcs[i] && fcs[i].keys.length ? evalFC(fcs[i], ft, 'float') : base.getComponent(i))));
        if (par) v.applyMatrix4(par.object3d.matrixWorld);
        return v;
      };
      const f0 = act.range[0], f1 = Math.max(act.range[1], f0 + 1);
      const step = Math.max(1, Math.ceil((f1 - f0) / 500));
      c.lineWidth = 1.5;
      c.strokeStyle = '#ffa630cc';
      c.beginPath();
      let pen = false;
      for (let f = f0; f <= f1 + 1e-6; f += step) {
        const s = info.project(at(f));
        if (s.behind) {
          pen = false;
          continue;
        }
        if (pen) c.lineTo(s.x, s.y);
        else c.moveTo(s.x, s.y);
        pen = true;
      }
      c.stroke();
      const kf = new Set();
      for (const fc of fcs) if (fc) for (const k of fc.keys) kf.add(k.f);
      c.font = '10px system-ui,sans-serif';
      c.textBaseline = 'bottom';
      for (const f of kf) {
        const s = info.project(at(f));
        if (s.behind) continue;
        c.fillStyle = '#ffd04a';
        c.fillRect(s.x - 3, s.y - 3, 6, 6);
        c.fillStyle = '#ffffffcc';
        c.fillText(String(Math.round(f)), s.x + 5, s.y - 4);
      }
      const cs = info.project(at(curFrame()));
      if (!cs.behind) {
        c.strokeStyle = '#ff5050';
        c.lineWidth = 2;
        c.beginPath();
        c.arc(cs.x, cs.y, 6, 0, Math.PI * 2);
        c.stroke();
      }
    }
  }

  /* ============================ 12. メニュー・キー・イベント・保存・公開API ============================ */
  function installMenu() {
    ext.ui.menu.create('anim', {
      label: 'アニメーション', order: 940,
      items: () => {
        const rdy = ext.isReady();
        return [
          { label: P.playing ? '停止' : '再生', key: 'Space', act: () => togglePlay(), disabled: !rdy },
          { label: '前のフレーム', key: '←', act: () => stepFrame(-1), disabled: !rdy },
          { label: '次のフレーム', key: '→', act: () => stepFrame(1), disabled: !rdy },
          { label: '開始フレームへ', key: 'Shift+←', act: jumpStart, disabled: !rdy },
          { label: '終了フレームへ', key: 'Shift+→', act: jumpEnd, disabled: !rdy },
          { label: '次のキーへ', key: '↑', act: () => jumpKey(1), disabled: !rdy },
          { label: '前のキーへ', key: '↓', act: () => jumpKey(-1), disabled: !rdy },
          { sep: 1 },
          { label: 'キーを挿入', key: 'I', act: keySelected, disabled: !rdy },
          { label: '現在フレームのキーを削除', key: 'Alt+I', act: unkeySelected, disabled: !rdy },
          { label: '自動キー', check: A().autoKey, act: () => ((A().autoKey = !A().autoKey), commitAnim('自動キー'), syncBar()), disabled: !rdy },
          { sep: 1 },
          { label: 'ドープシート', check: P.mode === 'dope', act: () => { P.mode = 'dope'; syncBar(); redraw(); }, disabled: !rdy },
          { label: 'グラフエディター', check: P.mode === 'graph', act: () => { P.mode = 'graph'; TL.rows = buildRows(); tagTypes(TL.rows); fitGraphY(); syncBar(); redraw(); }, disabled: !rdy },
          { label: 'モーションパスを表示', check: P.motion, act: () => ((P.motion = !P.motion), ext.viewport.invalidate()), disabled: !rdy },
          { sep: 1 },
          { label: 'マーカーを追加', act: () => addMarker(snapFrame()), disabled: !rdy },
          { label: 'サウンドを追加…', act: openSoundDialog, disabled: !rdy },
          { label: 'アクション管理…', act: openActionManager, disabled: !rdy },
          { label: '音を鳴らさない', check: P.audioMute, act: () => ((P.audioMute = !P.audioMute), audioRefresh(), syncBar()), disabled: !rdy },
        ];
      },
    });
  }
  function installKeys() {
    ext.input.key((e, k) => {
      if (!P.ready) return false;
      if (timelineKey(k)) return true;
      const c = k.code;
      if (k.ctrl) return false;
      if (c === 'Space' && !k.alt && !k.shift) return togglePlay(), true;
      if ((c === 'ArrowLeft' || c === 'ArrowRight') && !k.alt) return k.shift ? (c === 'ArrowLeft' ? jumpStart() : jumpEnd()) : stepFrame(c === 'ArrowLeft' ? -1 : 1), true;
      if ((c === 'ArrowUp' || c === 'ArrowDown') && !k.alt && !k.shift) return jumpKey(c === 'ArrowUp' ? 1 : -1), true;
      if (c === 'KeyI' && !k.shift && k.mode !== 'edit' && k.mode !== 'sculpt') return k.alt ? unkeySelected() : keySelected(), true;
      return false;
    }, { priority: 10 });
  }
  function installEvents() {
    const refreshAll = () => {
      P.sel = new Set();
      P.fcSel = null;
      typeCache.clear();
      descCache.clear();
      scheduleSnap();
      syncBar();
      refreshDia();
      redraw();
    };
    ext.on('transformCommit', (ev) => autoKeyTransform(ev));
    ext.on('historyCommit', () => {
      if (P.inCommit) return;
      scheduleSnap();
      autoKeyAnimated();
      refreshDia();
    });
    ext.on('historyRestore', () => {
      if (P.playing) stop({ keep: true });
      refreshAll();
    });
    ext.on('sceneImport', () => {
      if (P.playing) stop({ keep: true });
      refreshAll();
      P.needEval = true;
      ext.viewport.invalidate();
      fitView(false);
    });
    ext.on('selection', () => {
      syncBar();
      refreshDia();
      redraw();
    });
    for (const n of ['objectAdd', 'objectRemove'])
      ext.on(n, () => {
        descCache.clear();
        scheduleSnap();
        redraw();
      });
  }
  // 追記読み込みで id が振り直されたとき、アクションの割り当てなどのキーを付け替える(Phase 10 が呼ぶ)
  function remap(idMap, matMap) {
    const a = A();
    const conv = (o) => {
      const m = /^(obj|mat):(\d+)$/.exec(o);
      if (!m) return o;
      const map = m[1] === 'obj' ? idMap : matMap;
      const nv = map && (map.get ? map.get(+m[2]) : map[m[2]]);
      return nv != null ? `${m[1]}:${nv}` : o;
    };
    for (const k of ['bind', 'rotq']) {
      const out = {};
      for (const o of Object.keys(a[k])) out[conv(o)] = a[k][o];
      a[k] = out;
    }
    typeCache.clear();
    descCache.clear();
    P.needEval = true;
    redraw();
  }
  const API = {
    version: 1,
    setFrame: (f) => setFrame(f, { now: true }),
    frame: () => curFrame(),
    play, stop, toggle: togglePlay,
    isPlaying: () => P.playing,
    fps: () => fps(),
    setFps: (v) => (setFps(v), fps()),
    range: () => [A().start, A().end],
    setRange(s, e) {
      A().start = Math.round(num(s, 1));
      A().end = Math.max(A().start, Math.round(num(e, A().end)));
      commitAnim('フレーム範囲');
      syncBar();
      redraw();
    },
    setLoop(m) {
      if (['loop', 'once', 'pingpong'].includes(m)) A().loop = m;
      commitAnim('再生のしかた');
      syncBar();
    },
    autoKey: (on) => {
      if (on != null) {
        A().autoKey = !!on;
        commitAnim('自動キー');
        syncBar();
      }
      return !!A().autoKey;
    },
    insertKey(path, f, opts) {
      const n = insertPathKey(path, f, opts);
      if (n) commitAnim('キーを挿入');
      redraw();
      return n;
    },
    deleteKey(path, f) {
      const n = deletePathKey(path, f);
      if (n) commitAnim('キーを削除');
      redraw();
      return n;
    },
    keys(path) {
      const act = boundAction(apOwner(path));
      const fc = act && getFC(act, apRel(path), false);
      return fc ? fc.keys.map((k) => ({ f: k.f, v: k.v, i: k.i })) : [];
    },
    valueAt(path, f) {
      const owner = apOwner(path), act = boundAction(owner);
      const fc = act && getFC(act, apRel(path), false);
      return fc ? evalFC(fc, actionTime(act, f), typeOf(owner, apRel(path))) : undefined;
    },
    setInterp(path, f, i) {
      const act = boundAction(apOwner(path)), fc = act && getFC(act, apRel(path), false);
      const k = fc && fc.keys.find((x) => Math.abs(x.f - f) < 0.5);
      if (!k || !isInterp(i)) return false;
      k.i = i;
      commitAnim('補間を変更');
      markEval();
      redraw();
      return true;
    },
    setRotationMode(id, mode) {
      A().rotq['obj:' + id] = mode === 'quat';
      commitAnim('回転キーの種類');
      markEval();
      return mode;
    },
    actions: {
      list: () => A().actions.map((a) => ({ id: a.id, name: a.name, range: a.range.slice(), loop: a.loop, channels: a.fcurves.length })),
      create(name) {
        const act = newAction(uniqueActionName(name || 'アクション'));
        commitAnim('アクションを作成');
        return act.id;
      },
      bind(owner, id) {
        if (id == null) delete A().bind[owner];
        else A().bind[owner] = id;
        commitAnim('アクションを割り当て');
        markEval();
        redraw();
        return true;
      },
      boundTo: (owner) => A().bind[owner] ?? null,
      remove(id) {
        const a = A();
        const i = a.actions.findIndex((x) => x.id === id);
        if (i < 0) return false;
        a.actions.splice(i, 1);
        for (const o of Object.keys(a.bind)) if (a.bind[o] === id) delete a.bind[o];
        commitAnim('アクションを削除');
        redraw();
        return true;
      },
    },
    markers: { add: (f, name) => addMarker(f, name), list: () => clone(A().markers) },
    audio: {
      mixdown,
      list: () => A().audio.map((t) => ({ id: t.id, name: srcName(t.src), start: t.start, vol: t.vol, mute: t.mute, state: (trackInfo(t) || { state: 'loading' }).state, error: (trackInfo(t) || {}).err || null })),
      addSound(sprite, name) {
        const s = soundList().find((x) => x.sprite === sprite && x.name === name);
        if (!s) return null;
        const tk = addTrack({ type: 'sound', sprite: s.sprite, name: s.name, md5: s.md5 });
        commitAnim('サウンドを追加');
        redraw();
        return tk.id;
      },
      addSong(id, name) {
        const tk = addTrack({ type: 'song', id, name: name || String(id) });
        commitAnim('サウンドを追加');
        redraw();
        return tk.id;
      },
      async addFile(file) {
        const tk = await addFileTrack(file);
        commitAnim('サウンドを追加');
        redraw();
        return tk.id;
      },
      remove(id) {
        const ok = removeTrack(id);
        if (ok) commitAnim('サウンドを削除');
        redraw();
        return ok;
      },
      ready: (id) => {
        const tk = A().audio.find((t) => t.id === id);
        return tk ? ensureBuffer(tk).promise.then((b) => !!b) : Promise.resolve(false);
      },
    },
    evaluate() {
      P.needEval = true;
      ext.evaluate.run('anim');
    },
    remap,
    // タイムラインの表示状態(読み取り専用。画面の座標とフレーム・値の対応を調べる用)
    view: () => ({ x0: P.x0, zx: P.zx, y0: P.y0, zy: P.zy, left: LEFTW(), ruler: RULER, scrollY: P.scrollY, W: TL.W, H: TL.H, mode: P.mode, selected: P.sel.size, rows: TL.rows.map((r) => ({ t: r.t, id: r.id, y: r.y, h: r.h })) }),
    data: () => clone(A()),
    jumpKey,
  };
  PT.anim = Object.assign(PT.anim || {}, API);

  function registerAll() {
    ext.evaluate.use('animate', evalStage);
    installMenu();
    installKeys();
    installEvents();
    ext.ui.onPropsRendered(decorateProps);
    ext.ui.propsSection({ id: 'p8anim', title: 'アニメーション', order: 150, when: () => true, render: animSection });
    ext.viewport.overlay(motionOverlay);
    ext.serial.register('three-anim', {
      version: 1,
      // アニメーションの本体は scene.data.anim。ここには音声ファイルの中身(バイナリ)だけを入れる
      toJSON() {
        const used = new Set(A().audio.filter((t) => t.src.type === 'file').map((t) => t.src.fid));
        const files = {};
        for (const [k, v] of P.files) if (used.has(k)) files[k] = { name: v.name, mime: v.mime, data: v.data };
        return { files };
      },
      fromJSON(d) {
        P.files.clear();
        const fl = (d && d.files) || {};
        for (const k of Object.keys(fl)) {
          const v = fl[k];
          if (v && v.data) P.files.set(k, { name: v.name, mime: v.mime, data: v.data instanceof Uint8Array ? v.data : new Uint8Array(v.data) });
        }
        AU.bufs.clear();
        AU.failed && AU.failed.clear();
        for (const tk of A().audio) ensureBuffer(tk);
        P.needEval = true;
        redraw();
      },
      clear() {
        if (P.playing) stop({ keep: true });
        P.files.clear();
        AU.bufs.clear();
        AU.failed && AU.failed.clear();
        audioStopAll();
        P.sel = new Set();
        P.fcSel = null;
        P.target = null;
        typeCache.clear();
        descCache.clear();
        redraw();
      },
    });
    ext.feature(8, {
      name: 'タイムライン・キーフレーム', done: true,
      note: '実装済み: 時間(fps・範囲・ループ/1回/往復・マーカー)、キーフレーム(定数/リニア/ベジェ[自動クランプ・自動・ベクトル・フリー]/イーズ21種)、ドープシート、グラフエディター、自動キー、再生(音と同期)、アクション(作成・割り当て・複製・削除・切り替え)、サウンドトラック(音エディターの音・作曲の曲・音声ファイル・波形)、モーションパス、◆ボタン、回転のオイラー/クォータニオン(slerp)選択、サイクル。未実装: NLA(ストリップ並べ)。制限: 色・整数・真偽値はグラフ編集の対象外(ドープシートで編集)、往復再生では音を鳴らさない、アクションの時間は開始フレームのずらし無し。',
    });
    ext.help.section('タイムライン・キーフレーム(Phase 8)', [
      ['Space', '再生 / 停止(音エディターの音・作曲の曲・音声ファイルと同期)'],
      ['← / →', '前 / 次のフレーム(Shift+←/→ で開始 / 終了フレームへ)'],
      ['↑ / ↓', '次 / 前のキーへ移動'],
      ['I / Alt+I', '選んだオブジェクトの位置・回転・拡大縮小へキーを打つ / 現在フレームのキーを消す(編集モードの I は従来どおり「差し込み」)'],
      ['◇ / ◆ ボタン', 'プロパティの数値欄の右にある。押すと、その値だけにキーを打つ / 消す(◆の黄色=いまのフレームにキー、緑=アニメーション中)'],
      ['自動キー ●', 'ONの間、移動・回転・拡大縮小を確定すると、変わった値へ自動でキーを打つ(アニメーションしているマテリアル値などを直接変えたときも)'],
      ['ドープシート', 'キーをクリックで選択(Shift で追加)・ドラッグで移動・ボックスで範囲選択。Shift+D 複製、X 削除、Ctrl+C/V コピー・貼り付け、S 拡大縮小。タイムラインにマウスを重ねているときだけ有効'],
      ['グラフ', 'キーとベジェのハンドルをドラッグ。ホイール=横ズーム、Ctrl+ホイール=縦ズーム、Shift+ホイール=縦スクロール。「補間」「ハンドルの種類」は ⋯ メニューまたはキーの長押し(右クリック)から'],
      ['タッチ操作', '2本指でパン・ズーム、キーの長押しでメニュー、空き地を指でなぞるとパン(「指でボックス選択」をONにすると範囲選択)。ルーラーをなぞるとフレーム移動。縦画面で狭いときは、ビューポートとタイムラインの境界線を指で上へドラッグすると広がります'],
      ['アクション', 'オブジェクトごとに1つ割り当て。同じアクションを複数のオブジェクトで共有できる。アクション管理…で名前・範囲・繰り返し・複製・削除'],
      ['回転のキー', 'プロパティの「アニメーション」で、オブジェクトごとにオイラー角 / クォータニオン(slerp)を選ぶ'],
      ['保存', 'アニメーションは scene.data.anim、音声ファイルの中身だけ ext.serial の three-anim に入ります'],
    ]);
  }
  registerAll();

  ext.onReady(() => {
    P.ready = true;
    A();
    snapAll();
    buildTimeline();
    P.needEval = true;
    ext.viewport.invalidate();
  });
})(window);
