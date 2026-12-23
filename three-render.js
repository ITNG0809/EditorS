/* =====================================================================
 EditorS 3Dエディター — Phase 7: カメラ・ライト・レンダリング (three-render.js)
 ---------------------------------------------------------------------
 ・three-editor.js(G0 共通基盤)の PaintThree.ext だけを使う追加モジュール。three-editor.js 本体は変更しない
 ・index.html で three-editor.js の「後ろ」に読み込む(クラシック <script>。Worker・ES Modules・ローカル fetch は使わない=file:// と GitHub Pages の両方で動く)
 ・追加するもの: カメラ/ライト(オブジェクト)・ワールド・レンダー設定・表示モード(ソリッド/マテリアル/レンダー)・カメラビュー・静止画レンダー・
   ターンテーブル(3Dスプライト化)・ポストエフェクト7種・連番書き出しAPI・コスチューム/AEの素材への受け渡し
 ・保存データ(共通データ辞書 v1): オブジェクトの x.cam / x.light、シーンの scene.data.world / scene.data.render (ext.sceneData.world / .render)
 ・公開API: PaintThree.render = { still, turntable, sequence, ... } (下の「公開API」を参照)
 ===================================================================== */
(function (global) {
  'use strict';
  const PT = global.PaintThree;
  if (!PT || !PT.ext) {
    console.warn('[three-render] PaintThree.ext が見つかりません。three-editor.js のあとに読み込んでください');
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
  const DEG = Math.PI / 180;
  const isCoarse = () => !!(global.matchMedia && global.matchMedia('(pointer:coarse)').matches);
  const THREE_ = () => ext.THREE;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const hex2rgb = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    const n = m ? parseInt(m[1], 16) : 0xffffff;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
  };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((x) => clamp(Math.round(x * 255), 0, 255).toString(16).padStart(2, '0')).join('');
  const srgb2lin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lin2srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  // dst に def の足りない項目を足す(dst を直接書き換える。既にある値・知らないキーは触らない)
  function fill(dst, def) {
    for (const k of Object.keys(def)) {
      if (!(k in dst) || dst[k] === undefined) dst[k] = clone(def[k]);
      else if (isObj(def[k]) && isObj(dst[k])) fill(dst[k], def[k]);
    }
    return dst;
  }
  // 低食い違い数列(サブピクセルのずらし・ソフトシャドウに使う。毎回同じ並びなので結果が再現できる)
  function halton(i, b) {
    let f = 1,
      r = 0;
    i = i + 1;
    while (i > 0) {
      f /= b;
      r += f * (i % b);
      i = Math.floor(i / b);
    }
    return r;
  }

  /* ============================ 1. データ(既定値) ============================ */
  const PRESETS = [
    ['1920x1080', '1920×1080(フルHD)', 1920, 1080],
    ['1280x720', '1280×720(HD)', 1280, 720],
    ['1080x1920', '縦 1080×1920', 1080, 1920],
    ['1080x1080', '正方形 1080×1080', 1080, 1080],
    ['480x360', 'Scratchステージ 480×360', 480, 360],
    ['sprite', 'スプライト用 256×256', 256, 256],
    ['custom', 'カスタム', 0, 0],
  ];
  const TONEMAPS = [['none', 'なし'], ['linear', 'Linear(露出のみ)'], ['reinhard', 'Reinhard'], ['cineon', 'Cineon'], ['aces', 'ACES']];
  const LIGHT_KINDS = { point: 'ポイント', sun: 'サン(平行光)', spot: 'スポット', area: 'エリア(点光源で近似)' };
  const defCam = () => ({
    proj: 'persp', lens: 50, sensor: 36, fovMode: 'lens', near: 0.1, far: 1000, ortho: 6, shiftX: 0, shiftY: 0,
    dof: { on: false, focus: null, dist: 8, fstop: 2.8 },
    look: { target: null, up: 'Y' },
    guides: { thirds: false, center: false, diag: false, safe: false },
  });
  const defLight = (kind) => ({
    kind: kind || 'point', color: '#ffffff', energy: kind === 'sun' ? 1.5 : 500, radius: kind === 'sun' ? 0 : 0.1, angle: 1,
    spot: { size: 45, blend: 0.15 }, area: { w: 2, h: 2 },
    shadow: { on: true, res: 2048, bias: 0.0005 },
    look: { target: null, up: 'Y' },
  });
  const defWorld = () => ({
    bg: { type: 'gradient', color: '#3a4a63', top: '#5f8fd0', horizon: '#d6e4f2', bottom: '#6e6a64', strength: 1 },
    env: { mode: 'bg', color: '#ffffff', strength: 0.6 },
    image: { kind: 'none', id: null, name: '' },
    hdr: null,
    rot: 0,
    fog: { on: false, type: 'linear', color: '#c8d6e6', near: 10, far: 80, density: 0.02 },
    transparent: false,
  });
  const defRender = () => ({
    preset: '1920x1080', w: 1920, h: 1080, scale: 100, aa: 'msaa', samples: 16,
    tm: 'none', ev: 0, gamma: 1, srgb: true, camId: null, post: [], previewPost: true,
  });
  const POST = {
    bloom: { label: 'ブルーム', p: { threshold: 1, knee: 0.5, intensity: 0.6, radius: 1 }, f: [['threshold', 'しきい値', 0, 5, 0.05], ['knee', 'なだらかさ', 0, 1, 0.01], ['intensity', '強さ', 0, 3, 0.01], ['radius', '広がり', 0.3, 2, 0.05]] },
    dof: { label: '被写界深度', p: { amount: 1, maxBlur: 24 }, f: [['amount', 'ぼかしの強さ', 0, 4, 0.05], ['maxBlur', '最大ぼかし(px)', 2, 64, 1]] },
    outline: { label: 'アウトライン', p: { color: '#000000', width: 1.5, depth: 0.08, normal: 0.35, strength: 1 }, f: [['color', '色', 'color'], ['width', '太さ(px)', 0.5, 6, 0.1], ['depth', '奥行きの感度', 0.005, 0.5, 0.005], ['normal', '法線の感度', 0.05, 1, 0.01], ['strength', '濃さ', 0, 1, 0.01]] },
    vignette: { label: 'ビネット', p: { strength: 0.5, size: 0.55, soft: 0.6 }, f: [['strength', '強さ', 0, 1, 0.01], ['size', '範囲', 0.1, 1.2, 0.01], ['soft', 'なめらかさ', 0.05, 1, 0.01]] },
    color: { label: '色調整', p: { bright: 0, contrast: 1, sat: 1, hue: 0, tint: '#ffffff', tintAmt: 0 }, f: [['bright', '明るさ', -1, 1, 0.01], ['contrast', 'コントラスト', 0, 2, 0.01], ['sat', '彩度', 0, 2, 0.01], ['hue', '色相(°)', -180, 180, 1], ['tint', '色かぶり', 'color'], ['tintAmt', 'かぶりの量', 0, 1, 0.01]] },
    pixel: { label: 'ピクセル化', p: { size: 4 }, f: [['size', 'ブロックの大きさ(px)', 1, 64, 1]] },
    grain: { label: 'グレイン', p: { amount: 0.15, size: 1 }, f: [['amount', '量', 0, 1, 0.01], ['size', '粒の大きさ(px)', 1, 8, 0.5]] },
  };
  // 3Dエディターの保存データはそのまま JSON 互換にしておく(P10 がこの形のまま保存する)
  const W = () => fill(ext.sceneData.world || (ext.sceneData.world = {}), defWorld());
  const R = () => {
    const r = fill(ext.sceneData.render || (ext.sceneData.render = {}), defRender());
    if (!Array.isArray(r.post)) r.post = [];
    return r;
  };
  const CAMD = (p) => fill(p.x.cam || (p.x.cam = {}), defCam());
  const LIGD = (p) => fill(p.x.light || (p.x.light = {}), defLight(p.x.light && p.x.light.kind));
  const postDef = (fx) => Object.assign({}, POST[fx.type] ? POST[fx.type].p : {}, fx.p || {});
  const entries = () => ext.objects.list();
  const cameras = () => entries().filter((p) => p.type === 'camera');
  const lights = () => entries().filter((p) => p.type === 'light');
  // 親が非表示なら子も見えない(three.js の仕様と同じ)
  function shown(p) {
    for (let c = p; c; c = c.parent != null ? ext.objects.get(c.parent) : null) if (!c.visible) return false;
    return true;
  }
  function activeCamera() {
    const r = R();
    const cs = cameras();
    return cs.find((c) => c.id === r.camId) || cs[0] || null;
  }

  /* ============================ 2. 状態 ============================ */
  const P = {
    mode: 'solid', // solid | material | render(ビューポートの表示モード。保存しない)
    camView: false, lock: false, helpers: true,
    vc: null, vcO: null, frame: null, vwSnap: null, lockTimer: 0,
    ready: false, busy: false, job: null,
    env: { sig: '', rt: null, tex: null, own: null, pmrem: null, dirty: true },
    lightsGroup: null, lightObjs: new Map(), helperMap: new Map(),
    studioEnv: null, rts: new Map(), shaders: null, quad: null,
    caps: null, dome: null, notes: [],
  };

  /* ============================ 3. カメラ・ライトの種別とヘルパー表示 ============================ */
  const ICON_CAM = '<path d="M3 8h12a1.5 1.5 0 0 1 1.5 1.5v5A1.5 1.5 0 0 1 15 16H3z"/><path d="M16.5 11.5L21 9v6l-4.5-2.5"/>';
  const ICON_LIGHT = '<circle cx="12" cy="10" r="4"/><path d="M12 2.5v2M12 15.5V18M4.5 10h-2M21.5 10h-2M6.7 4.7l1.4 1.4M15.9 5.9l1.4-1.4M9 21h6"/>';

  function aspect() {
    const r = R();
    const [w, h] = outSize();
    return w / h || r.w / r.h || 1;
  }
  function outSize() {
    const r = R();
    const s = clamp(num(r.scale, 100), 5, 400) / 100;
    return [Math.max(1, Math.round(num(r.w, 1920) * s)), Math.max(1, Math.round(num(r.h, 1080) * s))];
  }
  // カメラのデータ → 投影の情報。センサー幅は「画像の長い辺」にかかる(Blender の「自動」と同じ)
  function camSpec(p, w, h) {
    const c = CAMD(p);
    const longSide = Math.max(w, h);
    const lens = clamp(num(c.lens, 50), 1, 5000);
    const sensor = clamp(num(c.sensor, 36), 1, 200);
    const tanL = Math.tan(Math.atan(sensor / (2 * lens)));
    const tanY = h >= w ? tanL : (tanL * h) / w;
    const tanX = w >= h ? tanL : (tanL * w) / h;
    return {
      id: p.id, proj: c.proj, lens, sensor, tanY, tanX, fovY: 2 * Math.atan(tanY) / DEG,
      near: clamp(num(c.near, 0.1), 0.001, 1e5), far: clamp(num(c.far, 1000), 0.01, 1e6), ortho: clamp(num(c.ortho, 6), 0.001, 1e5),
      shiftX: num(c.shiftX, 0), shiftY: num(c.shiftY, 0), longSide, dof: c.dof,
    };
  }
  // オブジェクトのワールド位置・向き(拡大縮小は無視)
  function worldPQ(p) {
    const T = THREE_();
    const o = p.object3d;
    o.updateWorldMatrix(true, false);
    const pos = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    o.matrixWorld.decompose(pos, q, s);
    return { pos, q, s };
  }
  // 1pxが何mか(ヘルパーを画面上で一定の大きさにする)
  function pxWorld(pos) {
    const cam = ext.viewport.camera();
    const sz = ext.viewport.size();
    if (!cam || !sz.h) return 0.01;
    if (cam.isOrthographicCamera) return (cam.top - cam.bottom) / (cam.zoom || 1) / sz.h;
    const v = pos.clone().applyMatrix4(cam.matrixWorldInverse);
    const d = Math.max(-v.z, 0.05);
    return (2 * d * Math.tan((cam.fov * DEG) / 2)) / sz.h;
  }
  const HCOL = { n: 0xcfcfcf, s: 0xd47a00, a: 0xffa630 };

  function mkHelper(p) {
    const T = THREE_();
    const g = new T.Group();
    g.name = 'p7-helper';
    g.userData.p7helper = true;
    g.renderOrder = 998;
    const lm = new T.LineBasicMaterial({ color: HCOL.n, depthTest: false, transparent: true });
    const lines = new T.LineSegments(new T.BufferGeometry(), lm);
    lines.frustumCulled = false;
    lines.raycast = () => {};
    const fm = new T.MeshBasicMaterial({ color: HCOL.n, depthTest: false, transparent: true, opacity: 0.9, side: T.DoubleSide });
    const fl = new T.Mesh(new T.BufferGeometry(), fm);
    fl.frustumCulled = false;
    fl.raycast = () => {};
    const proxy = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ visible: false }));
    proxy.frustumCulled = false;
    g.add(lines, fl, proxy);
    p.object3d.add(g);
    const unreg = ext.pick.register(proxy, p.id);
    return { g, lines, fl, proxy, lm, fm, sig: '', unreg };
  }
  function freeHelper(h) {
    if (!h) return;
    try {
      h.unreg();
    } catch (_) {}
    if (h.g.parent) h.g.parent.remove(h.g);
    h.lines.geometry.dispose();
    h.fl.geometry.dispose();
    h.proxy.geometry.dispose();
    h.lm.dispose();
    h.fm.dispose();
    h.proxy.material.dispose();
  }
  const circle = (out, cx, cy, cz, r, plane, n) => {
    n = n || 32;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2;
      const pt = (t) => (plane === 'xy' ? [cx + Math.cos(t) * r, cy + Math.sin(t) * r, cz] : plane === 'yz' ? [cx, cy + Math.cos(t) * r, cz + Math.sin(t) * r] : [cx + Math.cos(t) * r, cy, cz + Math.sin(t) * r]);
      out.push(...pt(a), ...pt(b));
    }
  };
  function setGeo(mesh, pos, isLines) {
    const T = THREE_();
    const g = mesh.geometry;
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    if (!isLines) g.setIndex(null);
  }
  // ヘルパーの形(単位=group の拡大率。カメラは奥行き=depth の四角錐)
  function shapeCam(h, p, active, asp) {
    const c = CAMD(p);
    const L = [];
    let hw, hh, depth;
    if (c.proj === 'ortho') {
      hw = asp >= 1 ? 0.5 : 0.5 * asp;
      hh = asp >= 1 ? 0.5 / asp : 0.5;
      depth = 1.2;
      const k = (z) => [[-hw, -hh, z], [hw, -hh, z], [hw, hh, z], [-hw, hh, z]];
      const a = k(0), b = k(-depth);
      for (let i = 0; i < 4; i++) L.push(...a[i], ...a[(i + 1) % 4], ...b[i], ...b[(i + 1) % 4], ...a[i], ...b[i]);
    } else {
      const spec = camSpec(p, 1000 * asp, 1000);
      const m = Math.max(spec.tanX, spec.tanY);
      depth = clamp(0.5 / m, 0.25, 2.5);
      hw = spec.tanX * depth;
      hh = spec.tanY * depth;
      const k = [[-hw, -hh, -depth], [hw, -hh, -depth], [hw, hh, -depth], [-hw, hh, -depth]];
      for (let i = 0; i < 4; i++) L.push(0, 0, 0, ...k[i], ...k[i], ...k[(i + 1) % 4]);
    }
    const zf = c.proj === 'ortho' ? 0 : -depth;
    const tri = [-hw * 0.4, hh + 0.04, zf, hw * 0.4, hh + 0.04, zf, 0, hh + 0.04 + Math.min(hw, 0.5) * 0.55, zf];
    L.push(...tri.slice(0, 3), ...tri.slice(3, 6), ...tri.slice(3, 6), ...tri.slice(6, 9), ...tri.slice(6, 9), ...tri.slice(0, 3));
    setGeo(h.lines, L, true);
    setGeo(h.fl, active ? tri : [], false);
    h.proxy.scale.set(Math.max(hw * 2, 0.3), Math.max(hh * 2, 0.3), Math.max(depth, 0.3));
    h.proxy.position.set(0, 0, c.proj === 'ortho' ? -depth / 2 : -depth / 2);
  }
  function shapeLight(h, p, su) {
    const d = LIGD(p);
    const L = [];
    const r0 = 0.22;
    let px = [1, 1, 1], pz = 0;
    if (d.kind === 'sun') {
      circle(L, 0, 0, 0, r0, 'xy');
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        L.push(Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0, Math.cos(a) * 0.52, Math.sin(a) * 0.52, 0);
      }
      L.push(0, 0, 0, 0, 0, -3, 0, 0, -3, 0.12, 0, -2.7, 0, 0, -3, -0.12, 0, -2.7, 0, 0, -3, 0, 0.12, -2.7, 0, 0, -3, 0, -0.12, -2.7);
      h.proxy.scale.set(0.8, 0.8, 3);
      h.proxy.position.set(0, 0, -1.4);
    } else if (d.kind === 'spot') {
      const len = 2.5;
      const rr = clamp(Math.tan((clamp(num(d.spot.size, 45), 1, 170) * DEG) / 2) * len, 0.05, 2.6);
      circle(L, 0, 0, 0, 0.16, 'xy');
      circle(L, 0, 0, -len, rr, 'xy');
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        L.push(0, 0, 0, Math.cos(a) * rr, Math.sin(a) * rr, -len);
      }
      h.proxy.scale.set(Math.max(rr * 2, 0.5), Math.max(rr * 2, 0.5), len);
      h.proxy.position.set(0, 0, -len / 2);
    } else if (d.kind === 'area') {
      const ww = Math.max(num(d.area.w, 2) / su, 0.2) / 2, hh = Math.max(num(d.area.h, 2) / su, 0.2) / 2;
      const k = [[-ww, -hh, 0], [ww, -hh, 0], [ww, hh, 0], [-ww, hh, 0]];
      for (let i = 0; i < 4; i++) L.push(...k[i], ...k[(i + 1) % 4]);
      L.push(-ww, -hh, 0, ww, hh, 0, -ww, hh, 0, ww, -hh, 0, 0, 0, 0, 0, 0, -1, 0, 0, -1, 0.1, 0, -0.85, 0, 0, -1, -0.1, 0, -0.85);
      h.proxy.scale.set(ww * 2, hh * 2, 0.3);
      h.proxy.position.set(0, 0, -0.1);
    } else {
      circle(L, 0, 0, 0, r0, 'xy', 24);
      circle(L, 0, 0, 0, r0, 'yz', 24);
      circle(L, 0, 0, 0, r0, 'xz', 24);
      const ru = num(d.radius, 0) / su;
      if (ru > 0.3) {
        const rr = Math.min(ru, 60);
        circle(L, 0, 0, 0, rr, 'xy', 40);
        circle(L, 0, 0, 0, rr, 'yz', 40);
        circle(L, 0, 0, 0, rr, 'xz', 40);
      }
      h.proxy.scale.set(0.7, 0.7, 0.7);
      h.proxy.position.set(0, 0, 0);
    }
    setGeo(h.lines, L, true);
    setGeo(h.fl, [], false);
  }
  // 毎フレーム: ヘルパーを作る/更新する/いらないものを消す
  function syncHelpers() {
    const T = THREE_();
    const live = new Set();
    const act = activeCamera();
    for (const p of entries()) {
      if (p.type !== 'camera' && p.type !== 'light') continue;
      live.add(p.id);
      let h = P.helperMap.get(p.id);
      if (!h || h.g.parent !== p.object3d) {
        if (h) freeHelper(h);
        h = mkHelper(p);
        P.helperMap.set(p.id, h);
      }
      const wq = worldPQ(p);
      const unit = pxWorld(wq.pos) * (p.type === 'camera' ? 70 : 30);
      const sc = p.object3d.scale;
      h.g.scale.set(unit / (Math.abs(sc.x) || 1), unit / (Math.abs(sc.y) || 1), unit / (Math.abs(sc.z) || 1));
      const isAct = p.type === 'camera' && act && act.id === p.id;
      const hide = !P.helpers || (P.camView && isAct);
      h.g.visible = !hide;
      const col = p.active ? HCOL.a : p.selected ? HCOL.s : HCOL.n;
      let sig;
      if (p.type === 'camera') {
        const asp = aspect();
        sig = 'c' + JSON.stringify(CAMD(p)) + '|' + asp.toFixed(3) + '|' + isAct;
        if (sig !== h.sig) shapeCam(h, p, isAct, asp);
      } else {
        sig = 'l' + JSON.stringify(LIGD(p)) + '|' + Math.round((num(LIGD(p).radius, 0) / unit) * 8);
        if (sig !== h.sig) shapeLight(h, p, unit);
      }
      h.sig = sig;
      h.lm.color.setHex(col);
      h.fm.color.setHex(col);
    }
    for (const [id, h] of [...P.helperMap]) {
      if (!live.has(id)) {
        freeHelper(h);
        P.helperMap.delete(id);
      }
    }
  }
  function registerKinds() {
    const mk = (kind, label, type, icon, def) => {
      ext.kinds.register(kind, {
        label, type, icon,
        create(e) {
          e.x = e.x || {};
          if (kind === 'camera') fill(e.x.cam || (e.x.cam = {}), defCam());
          else fill(e.x.light || (e.x.light = {}), defLight(e.x.light && e.x.light.kind));
        },
        dispose(e) {
          const h = P.helperMap.get(e.id);
          if (h) {
            freeHelper(h);
            P.helperMap.delete(e.id);
          }
          const lo = P.lightObjs.get(e.id);
          if (lo) dropLightObjs(lo);
          P.lightObjs.delete(e.id);
        },
      });
    };
    mk('camera', 'カメラ', 'camera', ICON_CAM);
    mk('light', 'ライト', 'light', ICON_LIGHT);
  }

  /* ============================ 4. 注視(Track To)の拘束 ============================ */
  // カメラ・ライトの「注視」。評価ステージ constraint で、向きを対象へ合わせる
  function lookConstraint() {
    const T = THREE_();
    for (const p of entries()) {
      if (p.type !== 'camera' && p.type !== 'light') continue;
      const look = p.type === 'camera' ? CAMD(p).look : LIGD(p).look;
      if (!look || look.target == null || look.target === p.id) continue;
      const tp = ext.objects.get(look.target);
      if (!tp) continue;
      const me = worldPQ(p), tg = worldPQ(tp);
      if (tg.pos.distanceToSquared(me.pos) < 1e-12) continue;
      const up = look.up === 'Z' ? new T.Vector3(0, 0, 1) : look.up === 'X' ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
      const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(me.pos, tg.pos, up)); // 手前(-Z)が対象を向く
      if (Math.abs(q.dot(me.q)) < 1 - 1e-9) ext.parent.setWorld(p.id, { q: q.toArray() });
    }
  }

  /* ============================ 5. ワールド(背景・環境・フォグ・HDR) ============================ */
  let ELN = 0;
  const elId = (el) => el.__p7id || (el.__p7id = ++ELN);
  const rend = () => ext.viewport.renderer();
  function half(v) {
    const T = THREE_();
    return T.DataUtils && T.DataUtils.toHalfFloat ? T.DataUtils.toHalfFloat(v) : 0;
  }
  // Radiance .hdr (RGBE, 新旧RLE) を読む。最大 1024×512 に縮小して Uint16(半精度)の RGB で持つ
  function parseHDR(buf) {
    const u = new Uint8Array(buf);
    let p = 0;
    const line = () => {
      let s = '';
      while (p < u.length && u[p] !== 10) s += String.fromCharCode(u[p++]);
      p++;
      return s;
    };
    if (!/^#\?(RADIANCE|RGBE)/.test(line())) throw Error('.hdr(Radiance形式)ではありません');
    let l;
    while ((l = line()) !== '' && p < u.length);
    const m = /^([-+])Y (\d+) ([-+])X (\d+)/.exec(line());
    if (!m) throw Error('.hdr の大きさ情報を読めません');
    const h = +m[2], w = +m[4];
    if (!(w > 0 && h > 0) || w > 16384 || h > 16384) throw Error('.hdr の大きさが不正です');
    const rgbe = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      const o = y * w * 4;
      if (w >= 8 && w < 32768 && u[p] === 2 && u[p + 1] === 2 && !(u[p + 2] & 128)) {
        if (((u[p + 2] << 8) | u[p + 3]) !== w) throw Error('.hdr の走査線が不正です');
        p += 4;
        for (let c = 0; c < 4; c++) {
          let x = 0;
          while (x < w) {
            if (p >= u.length) throw Error('.hdr が途中で切れています');
            let n = u[p++];
            if (n > 128) {
              n -= 128;
              const v = u[p++];
              while (n-- > 0 && x < w) rgbe[o + 4 * x++ + c] = v;
            } else {
              while (n-- > 0 && x < w) rgbe[o + 4 * x++ + c] = u[p++];
            }
          }
        }
      } else {
        for (let x = 0; x < w; x++) {
          if (p + 4 > u.length) throw Error('.hdr が途中で切れています');
          for (let c = 0; c < 4; c++) rgbe[o + 4 * x + c] = u[p++];
        }
      }
    }
    const tw = Math.min(w, 1024), th = Math.min(h, 512);
    const fx = w / tw, fy = h / th;
    const out = new Uint16Array(tw * th * 3);
    const flt = new Float32Array(3);
    for (let ty = 0; ty < th; ty++) {
      for (let tx = 0; tx < tw; tx++) {
        let r = 0, g = 0, b = 0, n = 0;
        const x0 = Math.floor(tx * fx), x1 = Math.max(x0 + 1, Math.floor((tx + 1) * fx));
        const y0 = Math.floor(ty * fy), y1 = Math.max(y0 + 1, Math.floor((ty + 1) * fy));
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const i = (y * w + x) * 4, e = rgbe[i + 3];
            if (e) {
              const f = Math.pow(2, e - 136);
              r += rgbe[i] * f;
              g += rgbe[i + 1] * f;
              b += rgbe[i + 2] * f;
            }
            n++;
          }
        flt[0] = r / n;
        flt[1] = g / n;
        flt[2] = b / n;
        const o = (ty * tw + tx) * 3;
        out[o] = half(Math.min(flt[0], 60000));
        out[o + 1] = half(Math.min(flt[1], 60000));
        out[o + 2] = half(Math.min(flt[2], 60000));
      }
    }
    return { w: tw, h: th, data: out };
  }
  function hdrTexture(hd) {
    const T = THREE_();
    const n = hd.w * hd.h;
    const rgba = new Uint16Array(n * 4);
    const one = half(1);
    for (let y = 0; y < hd.h; y++) {
      const sy = hd.h - 1 - y; // 上下を逆にして、データの先頭行が画像の上になるようにする
      for (let x = 0; x < hd.w; x++) {
        const s = (sy * hd.w + x) * 3, d = (y * hd.w + x) * 4;
        rgba[d] = hd.data[s];
        rgba[d + 1] = hd.data[s + 1];
        rgba[d + 2] = hd.data[s + 2];
        rgba[d + 3] = one;
      }
    }
    const t = new T.DataTexture(rgba, hd.w, hd.h, T.RGBAFormat, T.HalfFloatType);
    t.minFilter = t.magFilter = T.LinearFilter;
    t.generateMipmaps = false;
    t.mapping = T.EquirectangularReflectionMapping;
    t.needsUpdate = true;
    return t;
  }
  const workLin = () => !!R().srgb; // true = リニア計算(色を sRGB→リニアにして計算し、最後に sRGB で出す)
  const colLin = (hex) => {
    const c = hex2rgb(hex);
    return workLin() ? c.map(srgb2lin) : c;
  };
  // 空(単色・グラデーション)の等距円筒キャンバス(環境照明の元)。描画ロジックは背景ドームと同じ
  function skyCanvas(wd) {
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const c = cv.getContext('2d');
    const top = hex2rgb(wd.bg.top).map(srgb2lin), hor = hex2rgb(wd.bg.horizon).map(srgb2lin), bot = hex2rgb(wd.bg.bottom).map(srgb2lin), col = hex2rgb(wd.bg.color).map(srgb2lin);
    for (let y = 0; y < cv.height; y++) {
      const t = 1 - ((y + 0.5) / cv.height) * 2; // 上=+1, 下=-1
      let rgb;
      if (wd.bg.type === 'gradient') {
        const a = t >= 0 ? top : bot, k = Math.abs(t);
        rgb = [0, 1, 2].map((i) => hor[i] + (a[i] - hor[i]) * k);
      } else rgb = col;
      c.fillStyle = rgb2hex(lin2srgb(rgb[0]), lin2srgb(rgb[1]), lin2srgb(rgb[2]));
      c.fillRect(0, y, cv.width, 1);
    }
    return cv;
  }
  function flatCanvas(hex) {
    const cv = document.createElement('canvas');
    cv.width = 8;
    cv.height = 4;
    const c = cv.getContext('2d');
    c.fillStyle = hex;
    c.fillRect(0, 0, 8, 4);
    return cv;
  }
  function rotatedCanvas(src, rot) {
    const cv = document.createElement('canvas');
    cv.width = src.width || src.naturalWidth;
    cv.height = src.height || src.naturalHeight;
    const c = cv.getContext('2d');
    const sh = Math.round(((((rot % 360) + 360) % 360) / 360) * cv.width);
    c.drawImage(src, sh, 0);
    c.drawImage(src, sh - cv.width, 0);
    return cv;
  }
  function worldSig(wd) {
    const im = wd.image;
    let isig = im.kind;
    if (im.kind === 'img') {
      const e = ext.image.get(im.id);
      isig += ':' + (e && e.el ? elId(e.el) + ':' + e.w + 'x' + e.h : 'none');
    } else if (im.kind === 'hdr') isig += ':' + (wd.hdr ? wd.hdr.name + wd.hdr.w + 'x' + wd.hdr.h + ':' + (wd.hdr.rev || 0) : 'none');
    return JSON.stringify([wd.bg.type, wd.bg.color, wd.bg.top, wd.bg.horizon, wd.bg.bottom, wd.env.mode, wd.env.color, wd.rot, isig]);
  }
  function disposeEnv() {
    const E = P.env;
    if (E.rt) E.rt.dispose();
    if (E.srcTex) E.srcTex.dispose();
    E.rt = E.map = E.srcTex = null;
  }
  // 環境マップ(PMREM)と、背景に使う画像テクスチャを作る(設定が変わったときだけ)
  function ensureEnv() {
    const E = P.env;
    const wd = W();
    const sig = worldSig(wd);
    if (!E.dirty && E.sig === sig) return E;
    const T = THREE_();
    disposeEnv();
    E.sig = sig;
    E.dirty = false;
    E.imgDecode = false;
    let src = null; // 環境の元になるテクスチャ
    let imgTex = null; // 背景に使う画像
    try {
      const im = wd.image;
      const mkImg = () => {
        if (im.kind === 'hdr' && wd.hdr && wd.hdr.data) {
          const t = hdrTexture(wd.hdr);
          return { t, dec: false };
        }
        if (im.kind === 'img') {
          const e = ext.image.get(im.id);
          if (e && e.el) {
            const cv = rotatedCanvas(e.el, 0);
            const t = new T.CanvasTexture(cv);
            t.mapping = T.EquirectangularReflectionMapping;
            t.encoding = T.sRGBEncoding;
            t.minFilter = T.LinearFilter;
            t.generateMipmaps = false;
            return { t, dec: true };
          }
        }
        return null;
      };
      const needImg = (wd.bg.type === 'image' || wd.env.mode === 'image' || (wd.env.mode === 'bg' && wd.bg.type === 'image'));
      const I = needImg ? mkImg() : null;
      if (I) {
        imgTex = I.t;
        E.imgDecode = I.dec;
      }
      E.dome = imgTex;
      let envSrc = null;
      if (wd.env.mode === 'image' && I) envSrc = imgTex;
      else if (wd.env.mode === 'bg') envSrc = wd.bg.type === 'image' && I ? imgTex : new T.CanvasTexture(skyCanvas(wd.bg.type === 'image' ? Object.assign({}, wd, { bg: Object.assign({}, wd.bg, { type: 'gradient' }) }) : wd));
      else if (wd.env.mode === 'color') envSrc = new T.CanvasTexture(flatCanvas(wd.env.color));
      if (envSrc) {
        if (envSrc.isCanvasTexture) {
          envSrc.mapping = T.EquirectangularReflectionMapping;
          envSrc.encoding = T.sRGBEncoding;
          envSrc.minFilter = envSrc.magFilter = T.LinearFilter;
          envSrc.generateMipmaps = false;
          envSrc.needsUpdate = true;
        }
        // 回転は画像そのものをずらして反映する(r128 には環境の回転がないため)
        let use = envSrc;
        if (num(wd.rot, 0) % 360 !== 0 && envSrc.isCanvasTexture) {
          use = new T.CanvasTexture(rotatedCanvas(envSrc.image, num(wd.rot, 0)));
          use.mapping = T.EquirectangularReflectionMapping;
          use.encoding = T.sRGBEncoding;
          use.minFilter = use.magFilter = T.LinearFilter;
          use.generateMipmaps = false;
          use.needsUpdate = true;
        } else if (num(wd.rot, 0) % 360 !== 0 && envSrc.isDataTexture) {
          use = rotatedHdr(envSrc, num(wd.rot, 0));
        }
        E.pmrem = E.pmrem || new T.PMREMGenerator(rend());
        E.rt = E.pmrem.fromEquirectangular(use);
        E.map = E.rt.texture;
        if (use !== envSrc) use.dispose();
        if (envSrc !== imgTex) envSrc.dispose();
      }
    } catch (err) {
      console.error('[three-render] 環境マップの作成に失敗:', err);
      E.map = null;
    }
    E.srcTex = imgTex;
    return E;
  }
  function rotatedHdr(tex, rot) {
    const T = THREE_();
    const d = tex.image.data, w = tex.image.width, h = tex.image.height;
    const out = new Uint16Array(d.length);
    const sh = Math.round(((((rot % 360) + 360) % 360) / 360) * w);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) out[(y * w + ((x + sh) % w)) * 4 + c] = d[(y * w + x) * 4 + c];
    const t = new T.DataTexture(out, w, h, T.RGBAFormat, T.HalfFloatType);
    t.minFilter = t.magFilter = T.LinearFilter;
    t.generateMipmaps = false;
    t.mapping = T.EquirectangularReflectionMapping;
    t.needsUpdate = true;
    return t;
  }
  // マテリアルプレビュー用の既定の環境(ワールドの環境が「なし」のとき)
  function studioEnvMap() {
    if (P.studioEnv) return P.studioEnv;
    const T = THREE_();
    const cv = document.createElement('canvas');
    cv.width = 256;
    cv.height = 128;
    const c = cv.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#f2f2f2');
    g.addColorStop(0.5, '#a8a8a8');
    g.addColorStop(1, '#3c3c3c');
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
    c.fillStyle = '#ffffff';
    c.fillRect(30, 20, 40, 20);
    c.fillRect(150, 14, 50, 18);
    const t = new T.CanvasTexture(cv);
    t.mapping = T.EquirectangularReflectionMapping;
    t.encoding = T.sRGBEncoding;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.generateMipmaps = false;
    const pm = new T.PMREMGenerator(rend());
    const rt = pm.fromEquirectangular(t);
    pm.dispose();
    t.dispose();
    P.studioEnv = rt;
    return rt;
  }

  const DOME_VS = 'varying vec2 vNdc;\nvoid main(){ vNdc = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }';
  const DOME_FS = [
    'varying vec2 vNdc;',
    'uniform mat4 uInvProj; uniform mat4 uCamW; uniform bool uOrtho;',
    'uniform int uType; uniform vec3 uColor; uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uBot; uniform float uStr; uniform float uRot; uniform bool uDec;',
    'uniform sampler2D tImg;',
    'vec3 srgbDec(vec3 c){ return pow(c, vec3(2.2)); }',
    'void main(){',
    '  vec3 dir;',
    '  if (uOrtho) { dir = normalize((uCamW * vec4(0.0, 0.0, -1.0, 0.0)).xyz); }',
    '  else { vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0); dir = normalize((uCamW * vec4(normalize(v.xyz / v.w), 0.0)).xyz); }',
    '  vec3 col;',
    '  if (uType == 0) col = uColor;',
    '  else if (uType == 1) { float t = asin(clamp(dir.y, -1.0, 1.0)) * 0.63661977; col = t >= 0.0 ? mix(uHor, uTop, t) : mix(uHor, uBot, -t); }',
    '  else { vec2 uv = vec2(atan(dir.z, dir.x) * 0.15915494 + 0.5 + uRot, asin(clamp(dir.y, -1.0, 1.0)) * 0.31830989 + 0.5); col = texture2D(tImg, uv).rgb; if (uDec) col = srgbDec(col); col *= uStr; }',
    '  gl_FragColor = vec4(col, 1.0);',
    '}',
  ].join('\n');
  function getDome() {
    if (P.dome) return P.dome;
    const T = THREE_();
    const mat = new T.ShaderMaterial({
      vertexShader: DOME_VS, fragmentShader: DOME_FS, depthTest: false, depthWrite: false, fog: false,
      uniforms: {
        uInvProj: { value: new T.Matrix4() }, uCamW: { value: new T.Matrix4() }, uOrtho: { value: false }, uType: { value: 0 },
        uColor: { value: new T.Vector3() }, uTop: { value: new T.Vector3() }, uHor: { value: new T.Vector3() }, uBot: { value: new T.Vector3() },
        uStr: { value: 1 }, uRot: { value: 0 }, uDec: { value: false }, tImg: { value: null },
      },
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10000;
    mesh.visible = false;
    mesh.userData.p7dome = true;
    ext.viewport.addSceneObject(mesh);
    P.dome = mesh;
    return mesh;
  }

  /* ============================ 6. ライト(THREE のライトを、描画のたびにオブジェクトから作る) ============================ */
  function makeLightObjs(kind) {
    const T = THREE_();
    const lo = { kind, objs: [], lights: [], target: null };
    if (kind === 'sun') {
      const l = new T.DirectionalLight(0xffffff, 1);
      lo.target = l.target;
      lo.lights = [l];
      lo.objs = [l, l.target];
    } else if (kind === 'spot') {
      const l = new T.SpotLight(0xffffff, 1, 0, Math.PI / 4, 0.15, 2);
      lo.target = l.target;
      lo.lights = [l];
      lo.objs = [l, l.target];
    } else if (kind === 'area') {
      for (let i = 0; i < 9; i++) lo.lights.push(new T.PointLight(0xffffff, 1, 0, 2));
      lo.objs = lo.lights.slice();
    } else {
      const l = new T.PointLight(0xffffff, 1, 0, 2);
      lo.lights = [l];
      lo.objs = [l];
    }
    return lo;
  }
  function dropLightObjs(lo) {
    for (const o of lo.objs) {
      if (o.parent) o.parent.remove(o);
      if (o.shadow && o.shadow.map) {
        o.shadow.map.dispose();
        o.shadow.map = null;
      }
      if (o.dispose) o.dispose();
    }
  }
  const visE = (e) => {
    for (let c = e; c; c = c.parent != null ? ext.core.entry(c.parent) : null) if (!c.mesh.visible) return false;
    return true;
  };
  const bbCache = new WeakMap();
  // 描画対象の外接球(影の範囲・ターンテーブルの枠合わせに使う)
  function sceneBounds(idSet) {
    const T = THREE_();
    const box = new T.Box3();
    let any = false;
    for (const e of ext.core.entries()) {
      if (e.type === 'camera' || e.type === 'light') continue;
      if (idSet && !idSet.has(e.id)) continue;
      if (!visE(e)) continue;
      const g = e.mesh.geometry;
      const pa = g.attributes && g.attributes.position;
      if (!pa || !pa.count) continue;
      const k = pa.version + ':' + pa.count;
      let b = bbCache.get(g);
      if (!b || b.k !== k) {
        g.computeBoundingBox();
        b = { k, box: g.boundingBox.clone() };
        bbCache.set(g, b);
      }
      e.mesh.updateWorldMatrix(true, false);
      box.union(b.box.clone().applyMatrix4(e.mesh.matrixWorld));
      any = true;
    }
    if (!any) box.set(new T.Vector3(-3, 0, -3), new T.Vector3(3, 3, 3));
    const c = box.getCenter(new T.Vector3());
    const size = box.getSize(new T.Vector3());
    return { box, c, r: Math.max(0.5, size.length() / 2), size, any };
  }
  function diskSample(i, a, b) {
    const r = Math.sqrt(halton(i, a)), t = halton(i, b) * Math.PI * 2;
    return [r * Math.cos(t), r * Math.sin(t)];
  }
  // o: { shadows, sample(ソフトシャドウ用の通し番号。null でずらさない) }
  function syncLights(o) {
    const T = THREE_();
    const gr = P.lightsGroup;
    const seen = new Set();
    const bd = sceneBounds();
    let shadowLeft = 4;
    const lin = workLin();
    for (const p of lights()) {
      if (!shown(p)) continue;
      const d = LIGD(p);
      seen.add(p.id);
      let lo = P.lightObjs.get(p.id);
      if (!lo || lo.kind !== d.kind) {
        if (lo) dropLightObjs(lo);
        lo = makeLightObjs(d.kind);
        P.lightObjs.set(p.id, lo);
        for (const x of lo.objs) gr.add(x);
      }
      const wq = worldPQ(p);
      const dir = new T.Vector3(0, 0, -1).applyQuaternion(wq.q).normalize();
      const col = colLin(d.color);
      const s = o.sample == null ? null : o.sample + p.id * 17;
      const energy = Math.max(0, num(d.energy, 0));
      const wantSh = !!(o.shadows && d.shadow.on && shadowLeft > 0);
      if (wantSh) shadowLeft--;
      const res = clamp(Math.round(num(d.shadow.res, 2048)), 256, 4096);
      const setShadow = (l, far, near) => {
        l.castShadow = wantSh;
        if (!wantSh) return;
        if (l.shadow.mapSize.x !== res) {
          l.shadow.mapSize.set(res, res);
          if (l.shadow.map) {
            l.shadow.map.dispose();
            l.shadow.map = null;
          }
        }
        l.shadow.bias = -Math.abs(num(d.shadow.bias, 0.0005));
        l.shadow.normalBias = 0.02;
        l.shadow.radius = 1.5;
        if (far != null) {
          l.shadow.camera.near = near || 0.05;
          l.shadow.camera.far = far;
          l.shadow.camera.updateProjectionMatrix();
        }
      };
      for (const l of lo.lights) {
        l.color.setRGB(col[0], col[1], col[2]);
        l.visible = true;
      }
      const rad = Math.max(0, num(d.radius, 0));
      const farD = Math.max(50, wq.pos.distanceTo(bd.c) + bd.r * 3);
      const jit = (pos) => {
        if (s == null || rad <= 0) return pos;
        const u = halton(s, 5) * 2 - 1, ph = halton(s, 7) * Math.PI * 2, rr = rad * Math.cbrt(halton(s, 11));
        const q = Math.sqrt(Math.max(0, 1 - u * u));
        return pos.clone().add(new T.Vector3(rr * q * Math.cos(ph), rr * u, rr * q * Math.sin(ph)));
      };
      if (d.kind === 'sun') {
        const l = lo.lights[0];
        l.intensity = energy * Math.PI;
        let dj = dir.clone();
        const ang = Math.max(0, num(d.angle, 0)) * DEG * 0.5;
        if (s != null && ang > 0) {
          const [a, b] = diskSample(s, 5, 7);
          const t1 = new T.Vector3().crossVectors(dir, Math.abs(dir.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0)).normalize();
          const t2 = new T.Vector3().crossVectors(dir, t1);
          dj = dir.clone().add(t1.multiplyScalar(a * Math.tan(ang))).add(t2.multiplyScalar(b * Math.tan(ang))).normalize();
        }
        const R_ = bd.r;
        l.position.copy(bd.c).addScaledVector(dj, -(R_ * 2 + 1));
        l.target.position.copy(bd.c);
        l.target.updateMatrixWorld();
        setShadow(l, R_ * 4 + 2, 0.1);
        if (wantSh) {
          const c = l.shadow.camera;
          c.left = -R_;
          c.right = R_;
          c.top = R_;
          c.bottom = -R_;
          c.updateProjectionMatrix();
        }
      } else if (d.kind === 'spot') {
        const l = lo.lights[0];
        l.intensity = energy / 40;
        l.position.copy(jit(wq.pos));
        l.target.position.copy(wq.pos).add(dir);
        l.target.updateMatrixWorld();
        l.angle = clamp(num(d.spot.size, 45), 1, 170) * DEG * 0.5;
        l.penumbra = clamp(num(d.spot.blend, 0.15), 0, 1);
        setShadow(l, farD, 0.05);
      } else if (d.kind === 'area') {
        const w = Math.max(0.01, num(d.area.w, 2)), h = Math.max(0.01, num(d.area.h, 2));
        const m = new T.Matrix4().compose(wq.pos, wq.q, new T.Vector3(1, 1, 1));
        let k = 0;
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 3; i++, k++) {
            const l = lo.lights[k];
            l.intensity = energy / 40 / 9;
            l.position.set((i - 1) * 0.5 * w * 0.8, (j - 1) * 0.5 * h * 0.8, 0).applyMatrix4(m);
            l.castShadow = false;
            if (i === 1 && j === 1) setShadow(l, farD, 0.05);
          }
      } else {
        const l = lo.lights[0];
        l.intensity = energy / 40;
        l.position.copy(jit(wq.pos));
        setShadow(l, farD, 0.05);
      }
    }
    for (const [id, lo] of [...P.lightObjs]) {
      if (!seen.has(id)) {
        dropLightObjs(lo);
        P.lightObjs.delete(id);
      }
    }
    return { count: seen.size, shadowed: 4 - shadowLeft };
  }

  /* ============================ 7. レンダーエンジン(共有 WebGL レンダラーの上で動く) ============================ */
  function capsOf() {
    if (P.caps) return P.caps;
    const r = rend();
    const T = THREE_();
    const gl2 = !!r.capabilities.isWebGL2;
    const flt = gl2 ? r.extensions.has('EXT_color_buffer_float') : r.extensions.has('OES_texture_half_float') && r.extensions.has('EXT_color_buffer_half_float');
    P.caps = {
      gl2, hdr: !!flt, msaa: gl2 && (r.capabilities.maxSamples || 0) >= 4,
      type: flt ? T.HalfFloatType : T.UnsignedByteType,
      gtype: gl2 && r.extensions.has('EXT_color_buffer_float') ? T.FloatType : flt ? T.HalfFloatType : T.UnsignedByteType,
      maxTex: Math.min(r.capabilities.maxTextureSize || 4096, 16384),
    };
    return P.caps;
  }
  function getRT(name, w, h, o) {
    o = o || {};
    const T = THREE_();
    const c = capsOf();
    const type = o.type != null ? o.type : c.type;
    const key = [w, h, type, o.msaa ? 1 : 0, o.depth === false ? 0 : 1].join('|');
    const cur = P.rts.get(name);
    if (cur && cur.key === key) return cur.rt;
    if (cur) cur.rt.dispose();
    const opt = { type, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: o.depth !== false, stencilBuffer: false, generateMipmaps: false };
    let rt;
    if (o.msaa && c.msaa) {
      rt = new T.WebGLMultisampleRenderTarget(w, h, opt);
      rt.samples = 4;
    } else rt = new T.WebGLRenderTarget(w, h, opt);
    rt.texture.generateMipmaps = false;
    P.rts.set(name, { key, rt });
    return rt;
  }
  function freeRTs(prefix) {
    for (const [k, v] of [...P.rts]) {
      if (!prefix || k.startsWith(prefix)) {
        v.rt.dispose();
        P.rts.delete(k);
      }
    }
  }
  const VS_QUAD = 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const FS = {};
  FS.copy = 'uniform sampler2D tDiffuse; varying vec2 vUv;\nvoid main(){ gl_FragColor = texture2D(tDiffuse, vUv); }';
  FS.mix = 'uniform sampler2D tPrev; uniform sampler2D tCur; uniform float uW; varying vec2 vUv;\nvoid main(){ gl_FragColor = mix(texture2D(tPrev, vUv), texture2D(tCur, vUv), uW); }';
  FS.final = [
    'uniform sampler2D tDiffuse; uniform vec2 uInv; uniform float uK; uniform float uExp; uniform int uTM; uniform float uGamma; uniform bool uSrgb; uniform bool uUn; varying vec2 vUv;',
    'vec3 aces(vec3 c){ const mat3 I = mat3(vec3(0.59719,0.07600,0.02840), vec3(0.35458,0.90834,0.13383), vec3(0.04823,0.01566,0.83777)); const mat3 O = mat3(vec3(1.60475,-0.10208,-0.00327), vec3(-0.53108,1.10813,-0.07276), vec3(-0.07367,-0.00605,1.07602));',
    '  c *= uExp / 0.6; c = I * c; vec3 a = c * (c + 0.0245786) - 0.000090537; vec3 b = c * (0.983729 * c + 0.4329510) + 0.238081; c = a / b; c = O * c; return clamp(c, 0.0, 1.0); }',
    'vec3 cineon(vec3 c){ c *= uExp; c = max(vec3(0.0), c - 0.004); return pow((c * (6.2 * c + 0.5)) / (c * (6.2 * c + 1.7) + 0.06), vec3(2.2)); }',
    'vec3 oetf(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(0.41666667)) - 0.055, step(0.0031308, c)); }',
    'void main(){',
    '  vec4 s = vec4(0.0); int k = int(uK + 0.5);',
    '  for (int j = 0; j < 3; j++) for (int i = 0; i < 3; i++) { if (i >= k || j >= k) continue; s += texture2D(tDiffuse, vUv + (vec2(float(i), float(j)) + 0.5 - uK * 0.5) * uInv); }',
    '  s /= uK * uK; vec3 c = s.rgb; float a = s.a; if (uUn) c = c / max(a, 1e-4);',
    '  c = max(c, vec3(0.0));',
    '  if (uTM == 1) c = c * uExp; else if (uTM == 2) { c *= uExp; c = c / (vec3(1.0) + c); } else if (uTM == 3) c = cineon(c); else if (uTM == 4) c = aces(c);',
    '  c = clamp(c, 0.0, 1.0);',
    '  if (abs(uGamma - 1.0) > 0.001) c = pow(c, vec3(1.0 / uGamma));',
    '  if (uSrgb) c = oetf(c);',
    '  gl_FragColor = vec4(c, uUn ? a : 1.0);',
    '}',
  ].join('\n');
  FS.bloomPre = 'uniform sampler2D tDiffuse; uniform vec2 uInv; uniform float uTh; uniform float uKnee; varying vec2 vUv;\nvec3 pre(vec3 c){ float br = max(c.r, max(c.g, c.b)); float soft = clamp(br - uTh + uKnee, 0.0, 2.0 * uKnee + 1e-4); soft = soft * soft / (4.0 * uKnee + 1e-4); float k = max(soft, br - uTh) / max(br, 1e-4); return c * max(k, 0.0); }\nvoid main(){ vec3 c = pre(texture2D(tDiffuse, vUv + uInv * vec2(-0.5, -0.5)).rgb) + pre(texture2D(tDiffuse, vUv + uInv * vec2(0.5, -0.5)).rgb) + pre(texture2D(tDiffuse, vUv + uInv * vec2(-0.5, 0.5)).rgb) + pre(texture2D(tDiffuse, vUv + uInv * vec2(0.5, 0.5)).rgb); gl_FragColor = vec4(c * 0.25, 1.0); }';
  FS.down = 'uniform sampler2D tDiffuse; uniform vec2 uInv; varying vec2 vUv;\nvoid main(){ gl_FragColor = 0.25 * (texture2D(tDiffuse, vUv + uInv * vec2(-0.5, -0.5)) + texture2D(tDiffuse, vUv + uInv * vec2(0.5, -0.5)) + texture2D(tDiffuse, vUv + uInv * vec2(-0.5, 0.5)) + texture2D(tDiffuse, vUv + uInv * vec2(0.5, 0.5))); }';
  FS.blur = 'uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;\nvoid main(){ vec4 c = texture2D(tDiffuse, vUv) * 0.2270270270; c += texture2D(tDiffuse, vUv + uDir * 1.3846153846) * 0.3162162162; c += texture2D(tDiffuse, vUv - uDir * 1.3846153846) * 0.3162162162; c += texture2D(tDiffuse, vUv + uDir * 3.2307692308) * 0.0702702703; c += texture2D(tDiffuse, vUv - uDir * 3.2307692308) * 0.0702702703; gl_FragColor = c; }';
  FS.bloomComb = 'uniform sampler2D tDiffuse; uniform sampler2D t0; uniform sampler2D t1; uniform sampler2D t2; uniform sampler2D t3; uniform sampler2D t4; uniform vec4 uW; uniform float uW4; uniform float uI; varying vec2 vUv;\nvoid main(){ vec4 b = texture2D(tDiffuse, vUv); vec3 g = texture2D(t0, vUv).rgb * uW.x + texture2D(t1, vUv).rgb * uW.y + texture2D(t2, vUv).rgb * uW.z + texture2D(t3, vUv).rgb * uW.w + texture2D(t4, vUv).rgb * uW4; gl_FragColor = vec4(b.rgb + g * uI, b.a); }';
  FS.vignette = 'uniform sampler2D tDiffuse; uniform float uAsp; uniform float uStr; uniform float uSize; uniform float uSoft; varying vec2 vUv;\nvoid main(){ vec4 c = texture2D(tDiffuse, vUv); float d = length((vUv - 0.5) * vec2(uAsp, 1.0) * 2.0); float v = 1.0 - uStr * smoothstep(uSize, uSize + uSoft, d); gl_FragColor = vec4(c.rgb * v, c.a); }';
  FS.color = 'uniform sampler2D tDiffuse; uniform float uBr; uniform float uCt; uniform float uSat; uniform float uHue; uniform vec3 uTint; uniform float uTa; varying vec2 vUv;\nvoid main(){ vec4 s = texture2D(tDiffuse, vUv); vec3 c = s.a > 0.0001 ? s.rgb / s.a : s.rgb; c = (c - 0.18) * uCt + 0.18 + uBr; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat); float h = uHue * 0.0174533; float cs = cos(h); float sn = sin(h); mat3 Y = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312); mat3 B = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703); vec3 q = Y * c; q.yz = mat2(cs, sn, -sn, cs) * q.yz; c = B * q; c *= mix(vec3(1.0), uTint, uTa); c = max(c, vec3(0.0)); gl_FragColor = vec4(c * s.a, s.a); }';
  FS.pixel = 'uniform sampler2D tDiffuse; uniform vec2 uCell; varying vec2 vUv;\nvoid main(){ vec2 uv = (floor(vUv / uCell) + 0.5) * uCell; gl_FragColor = texture2D(tDiffuse, uv); }';
  FS.grain = 'uniform sampler2D tDiffuse; uniform float uAmt; uniform float uSize; uniform float uSeed; varying vec2 vUv;\nfloat hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nvoid main(){ vec4 c = texture2D(tDiffuse, vUv); float n = hash(floor(gl_FragCoord.xy / uSize) + uSeed) - 0.5; float l = clamp(dot(c.rgb, vec3(0.333)), 0.0, 1.0); c.rgb += n * uAmt * (0.3 + 0.7 * sqrt(l)) * c.a; gl_FragColor = vec4(max(c.rgb, vec3(0.0)), c.a); }';
  FS.outline = [
    'uniform sampler2D tDiffuse; uniform sampler2D tG; uniform vec2 uInv; uniform vec3 uCol; uniform float uW; uniform float uDT; uniform float uNT; uniform float uStr; varying vec2 vUv;',
    'float edge(vec4 c, vec4 n){ float bg = (c.w > 0.0) != (n.w > 0.0) ? 1.0 : 0.0; float e = bg; if (c.w > 0.0 && n.w > 0.0) { float dd = abs(c.w - n.w) / max(c.w, n.w); if (dd > uDT) e = 1.0; float nd = 1.0 - dot(normalize(c.xyz * 2.0 - 1.0), normalize(n.xyz * 2.0 - 1.0)); if (nd > uNT) e = 1.0; } return e; }',
    'void main(){ vec4 c = texture2D(tG, vUv); vec2 o = uInv * uW; float e = 0.0;',
    '  e = max(e, edge(c, texture2D(tG, vUv + vec2(o.x, 0.0)))); e = max(e, edge(c, texture2D(tG, vUv - vec2(o.x, 0.0)))); e = max(e, edge(c, texture2D(tG, vUv + vec2(0.0, o.y)))); e = max(e, edge(c, texture2D(tG, vUv - vec2(0.0, o.y))));',
    '  vec4 s = texture2D(tDiffuse, vUv); gl_FragColor = mix(s, vec4(uCol, 1.0), e * uStr * (c.w > 0.0 ? 1.0 : 0.0)); }',
  ].join('\n');
  FS.dof = [
    'uniform sampler2D tDiffuse; uniform sampler2D tG; uniform vec2 uRes; uniform float uFocus; uniform float uF; uniform float uN; uniform float uSensor; uniform float uLong; uniform float uAmt; uniform float uMax; uniform float uFar; varying vec2 vUv;',
    'float cocOf(float d){ if (d <= 0.0) d = uFar; float s = max(uFocus, uF * 1.01); float c = (uF * uF / (uN * (s - uF))) * abs(d - s) / max(d, 1e-4); return min(c / uSensor * uLong * uAmt, uMax); }',
    'void main(){ vec4 g = texture2D(tG, vUv); float c0 = cocOf(g.w); vec4 sum = texture2D(tDiffuse, vUv); float ws = 1.0;',
    '  if (c0 > 0.5) { for (int i = 0; i < 48; i++) { float fi = float(i); float r = sqrt((fi + 0.5) / 48.0); float a = fi * 2.39996323; vec2 off = vec2(cos(a), sin(a)) * r * c0; vec2 uv2 = vUv + off / uRes; float cs = cocOf(texture2D(tG, uv2).w); float w = smoothstep(length(off) - 1.0, length(off) + 1.0, cs); sum += texture2D(tDiffuse, uv2) * w; ws += w; } }',
    '  gl_FragColor = sum / ws; }',
  ].join('\n');
  const GBUF_VS = 'varying vec3 vN; varying float vD;\nvoid main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }';
  const GBUF_FS = 'varying vec3 vN; varying float vD;\nvoid main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n * 0.5 + 0.5, vD); }';

  function shaders() {
    if (P.shaders) return P.shaders;
    const T = THREE_();
    const S = {};
    const mk = (fs, uni, vs) =>
      new T.ShaderMaterial({ vertexShader: vs || VS_QUAD, fragmentShader: fs, uniforms: uni, depthTest: false, depthWrite: false, blending: T.NoBlending });
    const tex = () => ({ value: null });
    const f = (v) => ({ value: v });
    const v2 = () => ({ value: new T.Vector2(1, 1) });
    const v3 = () => ({ value: new T.Vector3(1, 1, 1) });
    S.copy = mk(FS.copy, { tDiffuse: tex() });
    S.mix = mk(FS.mix, { tPrev: tex(), tCur: tex(), uW: f(1) });
    S.final = mk(FS.final, { tDiffuse: tex(), uInv: v2(), uK: f(1), uExp: f(1), uTM: f(0), uGamma: f(1), uSrgb: f(true), uUn: f(false) });
    S.bloomPre = mk(FS.bloomPre, { tDiffuse: tex(), uInv: v2(), uTh: f(1), uKnee: f(0.5) });
    S.down = mk(FS.down, { tDiffuse: tex(), uInv: v2() });
    S.blur = mk(FS.blur, { tDiffuse: tex(), uDir: v2() });
    S.bloomComb = mk(FS.bloomComb, { tDiffuse: tex(), t0: tex(), t1: tex(), t2: tex(), t3: tex(), t4: tex(), uW: { value: new T.Vector4(1, 0, 0, 0) }, uW4: f(0), uI: f(0.5) });
    S.vignette = mk(FS.vignette, { tDiffuse: tex(), uAsp: f(1), uStr: f(0.5), uSize: f(0.5), uSoft: f(0.5) });
    S.color = mk(FS.color, { tDiffuse: tex(), uBr: f(0), uCt: f(1), uSat: f(1), uHue: f(0), uTint: v3(), uTa: f(0) });
    S.pixel = mk(FS.pixel, { tDiffuse: tex(), uCell: v2() });
    S.grain = mk(FS.grain, { tDiffuse: tex(), uAmt: f(0.1), uSize: f(1), uSeed: f(0) });
    S.outline = mk(FS.outline, { tDiffuse: tex(), tG: tex(), uInv: v2(), uCol: v3(), uW: f(1), uDT: f(0.08), uNT: f(0.35), uStr: f(1) });
    S.dof = mk(FS.dof, { tDiffuse: tex(), tG: tex(), uRes: v2(), uFocus: f(5), uF: f(0.05), uN: f(2.8), uSensor: f(0.036), uLong: f(1000), uAmt: f(1), uMax: f(24), uFar: f(1e4) });
    S.gbuf = new T.ShaderMaterial({ vertexShader: GBUF_VS, fragmentShader: GBUF_FS, side: T.DoubleSide });
    P.shaders = S;
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), S.copy);
    q.frustumCulled = false;
    const sc = new T.Scene();
    sc.add(q);
    P.quad = { mesh: q, scene: sc, cam: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    return S;
  }
  // 全画面の1枚絵を描く。out=null なら画面へ
  function pass(mat, uni, out) {
    const r = rend();
    const Q_ = P.quad;
    for (const k of Object.keys(uni)) {
      if (!mat.uniforms[k]) continue;
      const u = mat.uniforms[k];
      if (u.value && u.value.isVector2) u.value.set(uni[k][0], uni[k][1]);
      else if (u.value && u.value.isVector3) u.value.set(uni[k][0], uni[k][1], uni[k][2]);
      else if (u.value && u.value.isVector4) u.value.set(uni[k][0], uni[k][1], uni[k][2], uni[k][3]);
      else u.value = uni[k];
    }
    Q_.mesh.material = mat;
    r.setRenderTarget(out);
    r.render(Q_.scene, Q_.cam);
    // 描画先を画面へ戻しておく(await で処理を譲った間に、ビューポート側の描画が私のレンダーターゲットへ書き込まないように)
    r.setRenderTarget(null);
  }

  /* ---- カメラの組み立て(タイル・サブピクセルずらし・シフトは、すべて setViewOffset で表す) ---- */
  const CAMS = {};
  function setupCam(spec, pq, fullW, fullH, vx, vy, vw, vh, jx, jy, slot) {
    const T = THREE_();
    const ortho = spec.proj === 'ortho';
    const ck = (ortho ? 'o' : 'p') + (slot || '');
    const cam = CAMS[ck] || (CAMS[ck] = ortho ? new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100) : new T.PerspectiveCamera(50, 1, 0.1, 100));
    cam.position.copy(pq.pos);
    cam.quaternion.copy(pq.q);
    cam.scale.set(1, 1, 1);
    cam.near = spec.near;
    cam.far = spec.far;
    if (ortho) {
      const hf = spec.ortho / 2;
      if (fullW >= fullH) {
        cam.right = hf;
        cam.top = (hf * fullH) / fullW;
      } else {
        cam.top = hf;
        cam.right = (hf * fullW) / fullH;
      }
      cam.left = -cam.right;
      cam.bottom = -cam.top;
    } else {
      cam.fov = spec.fovY;
      cam.aspect = fullW / fullH;
    }
    const sh = Math.max(fullW, fullH);
    cam.setViewOffset(fullW, fullH, vx + spec.shiftX * sh + (jx || 0), vy - spec.shiftY * sh + (jy || 0), vw, vh);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld(true);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    return cam;
  }
  // いまのビューポートの視点を「カメラ」として扱う(カメラが1つもないときの代わり)
  function viewSpec(w, h) {
    const T = THREE_();
    const cam = ext.viewport.camera();
    cam.updateMatrixWorld(true);
    const pos = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    cam.matrixWorld.decompose(pos, q, s);
    const ortho = !!cam.isOrthographicCamera;
    const tanY = ortho ? 0.5 : Math.tan((cam.fov * DEG) / 2);
    const asp = w / h;
    return {
      spec: {
        id: null, proj: ortho ? 'ortho' : 'persp', lens: 50, sensor: 36, tanY, tanX: tanY * asp, fovY: ortho ? 50 : cam.fov, near: ortho ? -500 : 0.05, far: 2000,
        ortho: ortho ? Math.max((cam.top - cam.bottom) / (cam.zoom || 1) * Math.max(1, asp), 0.01) : 6, shiftX: 0, shiftY: 0, longSide: Math.max(w, h), dof: { on: false },
      },
      pq: { pos, q },
    };
  }

  /* ---- 描画の前後(共有レンダラーの状態を借りて、終わったら必ず元へ戻す) ---- */
  function fogFor() {
    const f = W().fog;
    if (!f.on) return null;
    const T = THREE_();
    const c = colLin(f.color);
    const col = new T.Color().setRGB(c[0], c[1], c[2]);
    return f.type === 'exp' ? new T.FogExp2(col, clamp(num(f.density, 0.02), 0, 5)) : new T.Fog(col, num(f.near, 10), Math.max(num(f.far, 80), num(f.near, 10) + 0.01));
  }
  // o: { cam, final, mode:'render'|'material', gbuf, isolate:Set|null, transparent, sample, lights, shadows, fog }
  function beginPass(o) {
    const T = THREE_();
    const r = rend();
    const scene = ext.viewport.scene();
    const undo = [];
    const rs = { ph: r.physicallyCorrectLights, sh: r.shadowMap.enabled, st: r.shadowMap.type, ac: r.autoClear, ca: r.getClearAlpha(), cc: r.getClearColor(new T.Color()).clone(), rt: r.getRenderTarget() };
    undo.push(() => {
      r.physicallyCorrectLights = rs.ph;
      r.shadowMap.enabled = rs.sh;
      r.shadowMap.type = rs.st;
      r.autoClear = rs.ac;
      r.setClearColor(rs.cc, rs.ca);
      r.setRenderTarget(rs.rt);
    });
    r.physicallyCorrectLights = true;
    r.shadowMap.enabled = !!o.shadows;
    r.shadowMap.type = T.PCFShadowMap;
    r.autoClear = true;
    const strict = !!(o.final || o.gbuf);
    const hide = (ob) => {
      if (ob.visible) {
        ob.visible = false;
        undo.push(() => (ob.visible = true));
      }
    };
    for (const c of scene.children) {
      if (c === P.lightsGroup || c === P.dome) continue;
      if (c.userData && c.userData.eid != null) continue;
      if (c.isLight) hide(c);
      else if (strict) hide(c);
      else if (c.isGroup && c.children.some((x) => x.isGridHelper)) hide(c);
    }
    P.lightsGroup.visible = !!o.lights;
    undo.push(() => (P.lightsGroup.visible = false));
    const lin = workLin();
    const mats = new Set();
    const iso = o.isolate;
    for (const e of ext.core.entries()) {
      const m = e.mesh;
      if (strict && e.outline) hide(e.outline);
      if (e.type === 'camera' || e.type === 'light') continue;
      const cs = m.castShadow, rsh = m.receiveShadow, lm = m.layers.mask;
      m.castShadow = m.receiveShadow = !!o.shadows;
      if (iso && !iso.has(e.id)) m.layers.set(1);
      undo.push(() => {
        m.castShadow = cs;
        m.receiveShadow = rsh;
        m.layers.mask = lm;
      });
      for (const mm of Array.isArray(m.material) ? m.material : [m.material]) mats.add(mm);
    }
    if (strict) for (const h of P.helperMap.values()) hide(h.g);
    if (!o.gbuf) {
      const env = o.envInfo;
      for (const mm of mats) {
        const sv = { wf: mm.wireframe, env: mm.envMapIntensity, col: mm.color ? mm.color.clone() : null, em: mm.emissive ? mm.emissive.clone() : null, e1: mm.map ? mm.map.encoding : null, e2: mm.emissiveMap ? mm.emissiveMap.encoding : null };
        let upd = false;
        if (o.final) mm.wireframe = false;
        if (mm.envMapIntensity !== undefined) mm.envMapIntensity = env ? env.strength : 1;
        if (lin) {
          if (mm.color) mm.color.convertSRGBToLinear();
          if (mm.emissive) mm.emissive.convertSRGBToLinear();
          if (mm.map && mm.map.encoding !== T.sRGBEncoding) {
            mm.map.encoding = T.sRGBEncoding;
            upd = true;
          }
          if (mm.emissiveMap && mm.emissiveMap.encoding !== T.sRGBEncoding) {
            mm.emissiveMap.encoding = T.sRGBEncoding;
            upd = true;
          }
        }
        if (upd) mm.needsUpdate = true;
        undo.push(() => {
          mm.wireframe = sv.wf;
          if (mm.envMapIntensity !== undefined) mm.envMapIntensity = sv.env;
          if (sv.col) mm.color.copy(sv.col);
          if (sv.em) mm.emissive.copy(sv.em);
          if (upd) {
            if (mm.map && sv.e1 != null) mm.map.encoding = sv.e1;
            if (mm.emissiveMap && sv.e2 != null) mm.emissiveMap.encoding = sv.e2;
            mm.needsUpdate = true;
          }
        });
      }
      const pe = scene.environment, pf = scene.fog;
      scene.environment = env ? env.map : null;
      scene.fog = o.fog ? fogFor() : null;
      undo.push(() => {
        scene.environment = pe;
        scene.fog = pf;
      });
    }
    // 背景ドーム
    const dome = getDome();
    const wd = W();
    const showDome = !o.gbuf && !o.transparent;
    dome.visible = showDome;
    undo.push(() => (dome.visible = false));
    if (showDome) {
      const U = dome.material.uniforms;
      const E = ensureEnv();
      const cam = o.cam;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      U.uInvProj.value.copy(cam.projectionMatrixInverse);
      U.uCamW.value.copy(cam.matrixWorld);
      U.uOrtho.value = !!cam.isOrthographicCamera;
      const useImg = wd.bg.type === 'image' && E.dome;
      U.uType.value = useImg ? 2 : wd.bg.type === 'color' || wd.bg.type === 'image' ? 0 : 1;
      const set = (u, hex) => {
        const c = colLin(hex);
        u.value.set(c[0], c[1], c[2]);
      };
      set(U.uColor, wd.bg.color);
      set(U.uTop, wd.bg.top);
      set(U.uHor, wd.bg.horizon);
      set(U.uBot, wd.bg.bottom);
      U.uStr.value = Math.max(0, num(wd.bg.strength, 1));
      U.uRot.value = -num(wd.rot, 0) / 360;
      U.uDec.value = !!(useImg && E.imgDecode && lin);
      U.tImg.value = useImg ? E.dome : null;
    }
    r.setClearColor(0x000000, o.transparent || o.gbuf ? 0 : 1);
    if (o.lights) syncLights({ shadows: !!o.shadows, sample: o.sample });
    return () => {
      for (let i = undo.length - 1; i >= 0; i--) undo[i]();
    };
  }
  function envInfo(mode) {
    const wd = W();
    const E = ensureEnv();
    if (mode === 'material') return E.map ? { map: E.map, strength: num(wd.env.strength, 1) } : { map: studioEnvMap().texture, strength: 1 };
    return E.map ? { map: E.map, strength: num(wd.env.strength, 1) } : null;
  }
  // 1回分の描画(target に描く)
  function drawScene(o) {
    const r = rend();
    const scene = ext.viewport.scene();
    const full = o.mode !== 'material';
    const undo = beginPass(Object.assign({ lights: full, shadows: full, fog: full, envInfo: envInfo(o.mode) }, o));
    try {
      r.setRenderTarget(o.target);
      r.render(scene, o.cam);
    } finally {
      undo();
    }
  }
  function renderG(cam, target, o) {
    const r = rend();
    const scene = ext.viewport.scene();
    const S = shaders();
    const undo = beginPass(Object.assign({}, o, { cam, gbuf: true, lights: false, shadows: false, fog: false, final: false }));
    try {
      scene.overrideMaterial = S.gbuf;
      r.setRenderTarget(target);
      r.render(scene, cam);
    } finally {
      scene.overrideMaterial = null;
      undo();
    }
  }

  /* ---- ポストエフェクト ---- */
  const TM_INDEX = { none: 0, linear: 1, reinhard: 2, cineon: 3, aces: 4 };
  function postList() {
    return R().post.filter((fx) => fx && fx.on && POST[fx.type]);
  }
  // c: { W, H, k, fullLong, pre, spec, focus, gbuf:()=>texture|null, seed }
  function runPost(srcTex, c) {
    const S = shaders();
    const list = postList();
    if (!list.length) return srcTex;
    const pp = [getRT(c.pre + 'pp0', c.W, c.H, { depth: false }), getRT(c.pre + 'pp1', c.W, c.H, { depth: false })];
    let cur = srcTex;
    let n = 0;
    for (const fx of list) {
      const p = postDef(fx);
      const out = pp[n & 1];
      let done = true;
      if (fx.type === 'bloom') {
        const lv = [];
        let lw = Math.max(2, c.W >> 1), lh = Math.max(2, c.H >> 1);
        for (let i = 0; i < 5; i++) {
          lv.push([getRT(c.pre + 'bl' + i + 'a', lw, lh, { depth: false }), getRT(c.pre + 'bl' + i + 'b', lw, lh, { depth: false }), lw, lh]);
          lw = Math.max(2, lw >> 1);
          lh = Math.max(2, lh >> 1);
        }
        pass(S.bloomPre, { tDiffuse: cur, uInv: [1 / c.W, 1 / c.H], uTh: num(p.threshold, 1), uKnee: Math.max(0.001, num(p.knee, 0.5)) }, lv[0][0]);
        for (let i = 0; i < 5; i++) {
          if (i > 0) pass(S.down, { tDiffuse: lv[i - 1][0].texture, uInv: [1 / lv[i - 1][2], 1 / lv[i - 1][3]] }, lv[i][0]);
          pass(S.blur, { tDiffuse: lv[i][0].texture, uDir: [1 / lv[i][2], 0] }, lv[i][1]);
          pass(S.blur, { tDiffuse: lv[i][1].texture, uDir: [0, 1 / lv[i][3]] }, lv[i][0]);
        }
        const rad = clamp(num(p.radius, 1), 0.3, 2);
        const w = [0, 1, 2, 3, 4].map((i) => Math.pow(rad, i));
        const sum = w.reduce((a, b) => a + b, 0);
        const wn = w.map((x) => x / sum);
        pass(S.bloomComb, { tDiffuse: cur, t0: lv[0][0].texture, t1: lv[1][0].texture, t2: lv[2][0].texture, t3: lv[3][0].texture, t4: lv[4][0].texture, uW: [wn[0], wn[1], wn[2], wn[3]], uW4: wn[4], uI: num(p.intensity, 0.6) * 2 }, out);
      } else if (fx.type === 'dof') {
        const g = c.gbuf ? c.gbuf() : null;
        if (!g || !c.spec || c.spec.proj === 'ortho' || !c.spec.dof || !c.spec.dof.on) done = false;
        else {
          pass(S.dof, { tDiffuse: cur, tG: g, uRes: [c.W, c.H], uFocus: c.focus, uF: c.spec.lens / 1000, uN: Math.max(0.1, num(c.spec.dof.fstop, 2.8)), uSensor: c.spec.sensor / 1000, uLong: c.fullLong, uAmt: num(p.amount, 1), uMax: num(p.maxBlur, 24) * c.k, uFar: Math.min(c.spec.far, 1e4) }, out);
        }
      } else if (fx.type === 'outline') {
        const g = c.gbuf ? c.gbuf() : null;
        if (!g) done = false;
        else {
          const col = colLin(p.color);
          pass(S.outline, { tDiffuse: cur, tG: g, uInv: [1 / c.W, 1 / c.H], uCol: col, uW: num(p.width, 1.5) * c.k * 0.5, uDT: num(p.depth, 0.08), uNT: 0.5 + (0.02 - 0.5) * clamp(num(p.normal, 0.35), 0, 1), uStr: num(p.strength, 1) }, out);
        }
      } else if (fx.type === 'vignette') pass(S.vignette, { tDiffuse: cur, uAsp: c.W / c.H, uStr: num(p.strength, 0.5), uSize: num(p.size, 0.55), uSoft: Math.max(0.01, num(p.soft, 0.6)) }, out);
      else if (fx.type === 'color') pass(S.color, { tDiffuse: cur, uBr: num(p.bright, 0), uCt: num(p.contrast, 1), uSat: num(p.sat, 1), uHue: num(p.hue, 0), uTint: colLin(p.tint), uTa: num(p.tintAmt, 0) }, out);
      else if (fx.type === 'pixel') pass(S.pixel, { tDiffuse: cur, uCell: [(Math.max(1, num(p.size, 4)) * c.k) / c.W, (Math.max(1, num(p.size, 4)) * c.k) / c.H] }, out);
      else if (fx.type === 'grain') pass(S.grain, { tDiffuse: cur, uAmt: num(p.amount, 0.15), uSize: Math.max(1, num(p.size, 1)) * c.k, uSeed: c.seed || 0 }, out);
      else done = false;
      if (done) {
        cur = out.texture;
        n++;
      } else if (fx.type === 'dof' || fx.type === 'outline') P.notes.push(fx.type === 'dof' ? '被写界深度は、透視カメラでアクティブカメラの「被写界深度」をONにしたときだけ効きます' : '');
    }
    return cur;
  }
  const needsG = () => postList().some((fx) => fx.type === 'dof' || fx.type === 'outline');
  function composite(tex, out, o) {
    const S = shaders();
    const r = R();
    pass(S.final, { tDiffuse: tex, uInv: [1 / o.inW, 1 / o.inH], uK: o.k || 1, uExp: Math.pow(2, num(r.ev, 0)), uTM: TM_INDEX[r.tm] || 0, uGamma: clamp(num(r.gamma, 1), 0.2, 5), uSrgb: !!r.srgb, uUn: !!o.transparent }, out);
  }
  function focusDist(spec, pq) {
    const d = spec.dof || {};
    if (!d.on) return 5;
    if (d.focus != null) {
      const t = ext.objects.get(d.focus);
      if (t) {
        const T = THREE_();
        const fw = new T.Vector3(0, 0, -1).applyQuaternion(pq.q);
        return Math.max(0.05, worldPQ(t).pos.clone().sub(pq.pos).dot(fw));
      }
    }
    return Math.max(0.05, num(d.dist, 8));
  }

  /* ============================ 8. ビューポート表示(ソリッド / マテリアル / レンダー) ============================ */
  function previewRender(r, scene, cam) {
    const T = THREE_();
    const sz = ext.viewport.size();
    let w = Math.max(2, Math.round(sz.w * sz.dpr)), h = Math.max(2, Math.round(sz.h * sz.dpr));
    const cap = isCoarse() ? 1800 : 3200;
    if (Math.max(w, h) > cap) {
      const f = cap / Math.max(w, h);
      w = Math.round(w * f);
      h = Math.round(h * f);
    }
    shaders();
    capsOf();
    const full = P.mode === 'render';
    const main = getRT('pv.main', w, h, { msaa: true });
    const prevAlpha = null;
    drawScene({ cam, target: main, mode: full ? 'render' : 'material', final: false, transparent: false, isolate: null, sample: null });
    let tex = main.texture;
    if (full && R().previewPost && postList().length) {
      const spec = P.camView && activeCamera() ? camSpec(activeCamera(), w, h) : null;
      const pq = P.camView && activeCamera() ? worldPQ(activeCamera()) : null;
      tex = runPost(tex, {
        W: w, H: h, k: 1, fullLong: Math.max(w, h), pre: 'pv.', spec, focus: spec ? focusDist(spec, pq) : 5, seed: 0,
        gbuf: needsG() ? () => {
          const g = getRT('pv.gb', w, h, { type: capsOf().gtype, depth: true });
          renderG(cam, g, { isolate: null });
          return g.texture;
        } : null,
      });
    }
    composite(tex, null, { inW: w, inH: h, k: 1, transparent: false });
    r.setRenderTarget(null);
  }
  function installRenderFn() {
    ext.viewport.renderFn((r, scene, cam, defaultRender) => {
      if (P.mode === 'solid') return defaultRender();
      try {
        previewRender(r, scene, cam);
      } catch (err) {
        console.error('[three-render] プレビュー描画に失敗:', err);
        P.mode = 'solid';
        syncButtons();
        ext.ui.toast('レンダー表示でエラーが出たため、ソリッド表示へ戻しました: ' + (err && err.message));
        defaultRender();
      }
    });
  }
  function setMode(m) {
    if (!P.ready) return;
    if (!['solid', 'material', 'render'].includes(m)) return;
    P.mode = m;
    syncButtons();
    ext.viewport.invalidate();
  }

  /* ============================ 9. 静止画レンダー(プログレッシブ・タイル描画) ============================ */
  const nextTick = () => new Promise((res) => setTimeout(res, 0));
  function limits() {
    const c = capsOf();
    const maxFinal = Math.min(8192, c.maxTex);
    return { maxFinal: isCoarse() ? Math.min(maxFinal, 4096) : maxFinal, maxSamples: isCoarse() ? 64 : 256, maxK: isCoarse() ? 2 : 3 };
  }
  // 解像度・サンプル数・超解像を、端末の上限の中へ収める(収めたときは warns に理由を入れる)
  function fitLimits(w, h, samples, k, warns) {
    const L = limits();
    const side = Math.max(w, h);
    if (side > L.maxFinal) {
      const f = L.maxFinal / side;
      w = Math.max(1, Math.round(w * f));
      h = Math.max(1, Math.round(h * f));
      warns.push(`解像度が上限(${L.maxFinal}px)を超えるため ${w}×${h} に縮小しました`);
    }
    if (samples > L.maxSamples) {
      samples = L.maxSamples;
      warns.push(`この端末ではサンプル数を ${L.maxSamples} までにしました`);
    }
    if (k > L.maxK) {
      k = L.maxK;
      warns.push(`この端末では超解像を ${L.maxK}× までにしました`);
    }
    return { w, h, samples, k };
  }
  // o: { size:[w,h], samples, aa, camera:id|null, camSpec/pq(直接指定), transparent, isolate, cancel(), onProgress(frac,text), onPreview(canvas) }
  async function renderStill(o) {
    if (!P.ready) throw Error('3Dエディターの準備ができていません');
    const T = THREE_();
    const r = rend();
    const c = capsOf();
    const S = shaders();
    const rs = R();
    const warns = [];
    let [w0, h0] = o.size || outSize();
    const aa = o.aa || rs.aa;
    let k = aa === 's2' ? 2 : aa === 's3' ? 3 : 1;
    const lim = fitLimits(w0, h0, clamp(Math.round(o.samples != null ? o.samples : rs.samples), 1, 256), k, warns);
    w0 = lim.w;
    h0 = lim.h;
    k = lim.k;
    const N = lim.samples;
    const transparent = o.transparent != null ? !!o.transparent : !!W().transparent;
    // カメラ
    let spec, pq;
    if (o.camSpec) {
      spec = o.camSpec;
      pq = o.pq;
    } else {
      const cp = o.camera != null ? ext.objects.get(o.camera) : activeCamera();
      if (cp && cp.type === 'camera') {
        spec = camSpec(cp, w0, h0);
        pq = worldPQ(cp);
      } else {
        const v = viewSpec(w0, h0);
        spec = v.spec;
        pq = v.pq;
        warns.push('カメラがないため、いまの視点でレンダーしました');
      }
    }
    const list = postList();
    const needMargin = list.some((fx) => fx.type === 'bloom' || fx.type === 'dof' || fx.type === 'outline');
    const gOn = needsG();
    P.notes = [];
    const mgBase = needMargin ? 64 : 0;
    const maxInternal = Math.min(c.maxTex, 4096);
    let tileMax = Math.max(64, Math.min(2048, Math.floor(maxInternal / k) - 2 * mgBase));
    const nx = Math.ceil(w0 / tileMax), ny = Math.ceil(h0 / tileMax);
    const tw = Math.ceil(w0 / nx), th = Math.ceil(h0 / ny);
    const mg = nx * ny > 1 ? mgBase : 0;
    const out = document.createElement('canvas');
    out.width = w0;
    out.height = h0;
    const o2 = out.getContext('2d');
    const total = nx * ny * N;
    let doneN = 0;
    let lastYield = performance.now(), lastPrev = 0;
    const mkInfo = (tx, ty) => {
      const x0 = tx * tw, y0 = ty * th, w = Math.min(tw, w0 - x0), h = Math.min(th, h0 - y0);
      const mL = x0 > 0 ? mg : 0, mR = x0 + w < w0 ? mg : 0, mT = y0 > 0 ? mg : 0, mB = y0 + h < h0 ? mg : 0;
      return { x0, y0, w, h, mL, mR, mT, mB, rx: x0 - mL, ry: y0 - mT, rw: w + mL + mR, rh: h + mT + mB };
    };
    const finishTile = (accTex, ti, seed) => {
      const IW = ti.rw * k, IH = ti.rh * k;
      const ctx = {
        W: IW, H: IH, k, fullLong: Math.max(w0, h0) * k, pre: 'fin.', spec, focus: focusDist(spec, pq), seed,
        gbuf: gOn ? () => {
          const g = getRT('fin.gb', IW, IH, { type: c.gtype });
          const cam = setupCam(spec, pq, w0 * k, h0 * k, ti.rx * k, ti.ry * k, IW, IH, 0, 0);
          renderG(cam, g, { isolate: o.isolate || null });
          return g.texture;
        } : null,
      };
      const tex = runPost(accTex, ctx);
      const ot = getRT('fin.out', ti.rw, ti.rh, { type: T.UnsignedByteType, depth: false });
      composite(tex, ot, { inW: IW, inH: IH, k, transparent });
      const px = new Uint8Array(ti.rw * ti.rh * 4);
      r.readRenderTargetPixels(ot, 0, 0, ti.rw, ti.rh, px);
      const img = new ImageData(ti.rw, ti.rh);
      for (let y = 0; y < ti.rh; y++) img.data.set(px.subarray((ti.rh - 1 - y) * ti.rw * 4, (ti.rh - y) * ti.rw * 4), y * ti.rw * 4);
      o2.putImageData(img, ti.x0 - ti.mL, ti.y0 - ti.mT, ti.mL, ti.mT, ti.w, ti.h);
      r.setRenderTarget(null);
    };
    try {
      for (let ty = 0; ty < ny; ty++) {
        for (let tx = 0; tx < nx; tx++) {
          const ti = mkInfo(tx, ty);
          const IW = ti.rw * k, IH = ti.rh * k;
          const smp = getRT('fin.smp', IW, IH, { msaa: aa === 'msaa' });
          const acc = [getRT('fin.acc0', IW, IH, { depth: false }), getRT('fin.acc1', IW, IH, { depth: false })];
          let a = 0;
          for (let i = 0; i < N; i++) {
            if (o.cancel && o.cancel()) throw Error('cancelled');
            if (r.getContext().isContextLost()) throw Error('WebGL の描画が止まりました。しばらく待ってからやり直してください');
            const jx = N > 1 ? (halton(i, 2) - 0.5) * (aa === 'msaa' ? 1 : 1) : 0, jy = N > 1 ? (halton(i, 3) - 0.5) : 0;
            const cam = setupCam(spec, pq, w0 * k, h0 * k, ti.rx * k, ti.ry * k, IW, IH, jx, jy);
            drawScene({ cam, target: smp, mode: 'render', final: true, transparent, isolate: o.isolate || null, sample: N > 1 ? i : null });
            if (i === 0) {
              pass(S.copy, { tDiffuse: smp.texture }, acc[0]);
              a = 0;
            } else {
              pass(S.mix, { tPrev: acc[a].texture, tCur: smp.texture, uW: 1 / (i + 1) }, acc[1 - a]);
              a = 1 - a;
            }
            doneN++;
            const now = performance.now();
            if (now - lastYield > 40) {
              lastYield = now;
              if (o.onProgress) o.onProgress(doneN / total, `サンプル ${i + 1} / ${N}` + (nx * ny > 1 ? `(タイル ${ty * nx + tx + 1} / ${nx * ny})` : ''));
              if (o.onPreview && now - lastPrev > 400) {
                lastPrev = now;
                finishTile(acc[a].texture, ti, i);
                o.onPreview(out);
              }
              await nextTick();
            }
          }
          finishTile(acc[a].texture, ti, 1);
          if (o.onPreview) o.onPreview(out);
        }
      }
      if (o.onProgress) o.onProgress(1, '完了');
    } finally {
      r.setRenderTarget(null);
      freeRTs('fin.');
      ext.viewport.invalidate();
    }
    out.p7info = { warns: warns.concat(P.notes.filter(Boolean)), w: w0, h: h0, samples: N, k, tiles: nx * ny };
    return out;
  }
  /* ============================ 10. ターンテーブル(3Dスプライト化) ============================ */
  const isModel = (p) => p.type !== 'camera' && p.type !== 'light';
  function selectedModels() {
    const s = ext.objects.selection();
    return s.ids.map((id) => ext.objects.get(id)).filter((p) => p && isModel(p));
  }
  // o: { dirs, size, samples, fit, margin, cancel, onProgress, onFrame(canvas, i, name) }
  async function renderTurntable(o) {
    const T = THREE_();
    const sel = selectedModels();
    if (!sel.length) throw Error('ターンテーブルにするオブジェクトを選んでください(カメラ・ライト以外)');
    const selIds = new Set(sel.map((p) => p.id));
    const roots = sel.filter((p) => {
      for (let c = p.parent; c != null; ) {
        if (selIds.has(c)) return false;
        const q = ext.objects.get(c);
        c = q ? q.parent : null;
      }
      return true;
    });
    const iso = new Set(selIds);
    for (const p of roots) for (const d of ext.parent.descendants(p.id)) iso.add(d);
    const bd = sceneBounds(iso);
    const pivot = bd.c.clone();
    const rad = Math.max(0.1, bd.r);
    const [w, h] = o.size || [256, 256];
    const N = o.dirs || 8;
    const init = roots.map((p) => ({ id: p.id, w: ext.parent.world(p.id) }));
    const cp = activeCamera();
    let spec, pq;
    if (cp) {
      spec = camSpec(cp, w, h);
      pq = worldPQ(cp);
    } else {
      const v = viewSpec(w, h);
      spec = v.spec;
      pq = v.pq;
    }
    if (o.fit !== false) {
      const mgn = 1 + clamp(num(o.margin, 0.12), 0, 1);
      const fw = new T.Vector3(0, 0, -1).applyQuaternion(pq.q);
      spec = Object.assign({}, spec);
      if (spec.proj === 'ortho') {
        spec.ortho = rad * 2 * mgn * (Math.max(w, h) / Math.min(w, h));
        pq = { pos: pivot.clone().addScaledVector(fw, -(rad * 3 + 1)), q: pq.q };
        spec.near = 0.01;
        spec.far = rad * 8 + 4;
      } else {
        const half = Math.atan(Math.min(spec.tanX, spec.tanY));
        const d = (rad * mgn) / Math.sin(half);
        pq = { pos: pivot.clone().addScaledVector(fw, -d), q: pq.q };
        spec.near = Math.max(0.01, d - rad * 1.5);
        spec.far = d + rad * 3 + 1;
      }
    }
    const outs = [];
    try {
      for (let i = 0; i < N; i++) {
        if (o.cancel && o.cancel()) throw Error('cancelled');
        const ang = (Math.PI * 2 * i) / N;
        const qy = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ang);
        for (const it of init) {
          const pos = new T.Vector3(...it.w.t).sub(pivot).applyQuaternion(qy).add(pivot);
          const q = qy.clone().multiply(new T.Quaternion(...it.w.q));
          ext.parent.setWorld(it.id, { t: pos.toArray(), q: q.toArray() });
        }
        const cv = await renderStill({
          size: [w, h], samples: o.samples, aa: o.aa, camSpec: spec, pq, transparent: true, isolate: iso, cancel: o.cancel,
          onProgress: (f, t) => o.onProgress && o.onProgress((i + f) / N, `向き ${i + 1} / ${N}  ${t}`),
        });
        const deg = Math.round((360 * i) / N);
        const name = `${sel[0].name} ${deg}°`;
        outs.push({ name, canvas: cv, deg });
        if (o.onFrame) o.onFrame(cv, i, name);
        await nextTick();
      }
    } finally {
      for (const it of init) ext.parent.setWorld(it.id, { t: it.w.t, q: it.w.q, s: it.w.s });
      ext.viewport.invalidate();
    }
    return outs;
  }

  /* ============================ 11. 連番(PNG連番ZIP / WebM・MP4)と、ZIP・保存まわり ============================ */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  // 無圧縮ZIP(files = [[パス, Uint8Array], ...])
  function zipStore(files) {
    const enc = new TextEncoder();
    const parts = [], cen = [];
    let off = 0;
    const d = new Date();
    const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff;
    const dd = (((Math.max(1980, d.getFullYear()) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    for (const [name, data] of files) {
      const nb = enc.encode(name);
      const crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0x0800, true);
      lh.setUint16(8, 0, true);
      lh.setUint16(10, dt, true);
      lh.setUint16(12, dd, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, nb.length, true);
      lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), nb, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0x0800, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, dt, true);
      ch.setUint16(14, dd, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, nb.length, true);
      ch.setUint32(42, off, true);
      cen.push(new Uint8Array(ch.buffer), nb);
      off += 30 + nb.length + data.length;
    }
    let cl = 0;
    for (const x of cen) cl += x.length;
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cl, true);
    end.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  const toBlob = (cv, type, q) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(Error('画像を書き出せませんでした'))), type || 'image/png', q));
  const blobBytes = async (b) => new Uint8Array(await b.arrayBuffer());
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(a.href);
    }, 4000);
  }
  const safeName = (s) => String(s || 'render').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 80) || 'render';
  const stamp = () => {
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
  };
  // 連番を回す。setFrame(f) は呼び出し側が用意(PaintThree.anim があればそれ、なければターンテーブル)
  // format: 'png'(ZIP) | 'webm' | 'mp4'。結果 = { blob, name, mime, frames, canvases? }
  async function sequence(o) {
    o = o || {};
    const start = Math.round(num(o.start, 1));
    const end = Math.max(start, Math.round(num(o.end, start)));
    const fps = clamp(num(o.fps, 30), 1, 120);
    const format = o.format || 'png';
    const total = end - start + 1;
    if (total > 5000) throw Error('フレーム数が多すぎます(5000まで)');
    let setFrame = o.setFrame;
    let restore = null;
    if (typeof setFrame !== 'function') {
      const an = PT.anim;
      if (an && typeof an.setFrame === 'function') setFrame = (f) => an.setFrame(f);
      else {
        const t = makeTurntableDriver(start, end);
        setFrame = t.set;
        restore = t.restore;
      }
    }
    const size = o.size || outSize();
    const frames = [];
    const keep = format === 'png' ? null : [];
    try {
      for (let f = start; f <= end; f++) {
        if (o.cancel && o.cancel()) throw Error('cancelled');
        await setFrame(f);
        const cv = await renderStill({
          size, samples: o.samples, aa: o.aa, camera: o.camera, transparent: o.transparent, cancel: o.cancel,
          onProgress: (fr, t) => o.onProgress && o.onProgress((f - start + fr) / total, `フレーム ${f - start + 1} / ${total}  ${t}`),
        });
        const png = await toBlob(cv, 'image/png');
        frames.push({ f, blob: png, w: cv.width, h: cv.height });
        await nextTick();
      }
    } finally {
      if (restore) restore();
      ext.viewport.invalidate();
    }
    const base = safeName(o.name || 'sequence');
    if (format === 'png') {
      const files = [];
      for (const fr of frames) files.push([`${base}_${String(fr.f).padStart(5, '0')}.png`, await blobBytes(fr.blob)]);
      return { blob: zipStore(files), name: base + '_png.zip', mime: 'application/zip', frames: frames.length, pngs: frames };
    }
    // 動画: 1フレームずつ 1/fps 秒かけて MediaRecorder へ流す(描画に時間がかかっても再生速度は変わらない)
    const mime = format === 'mp4' ? ['video/mp4;codecs=avc1', 'video/mp4'].find((m) => global.MediaRecorder && MediaRecorder.isTypeSupported(m)) : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) => global.MediaRecorder && MediaRecorder.isTypeSupported(m));
    if (!mime) throw Error(format === 'mp4' ? 'このブラウザは MP4 の書き出しに対応していません(WebM または PNG連番を使ってください)' : 'このブラウザは動画の書き出しに対応していません(PNG連番を使ってください)');
    const cvs = document.createElement('canvas');
    cvs.width = frames[0].w;
    cvs.height = frames[0].h;
    const c2 = cvs.getContext('2d');
    const stream = cvs.captureStream(fps);
    let audioCtx = null;
    const tracks = [...stream.getVideoTracks()];
    if (o.audioStream) tracks.push(...o.audioStream.getAudioTracks());
    else if (o.audio !== false && PT.anim && PT.anim.audio && typeof PT.anim.audio.mixdown === 'function') {
      try {
        const buf = await PT.anim.audio.mixdown([start, end]);
        if (buf) {
          audioCtx = new (global.AudioContext || global.webkitAudioContext)();
          const dest = audioCtx.createMediaStreamDestination();
          const src = audioCtx.createBufferSource();
          src.buffer = buf;
          src.connect(dest);
          o._audioStart = () => src.start();
          tracks.push(...dest.stream.getAudioTracks());
        }
      } catch (err) {
        console.warn('[three-render] 音のミックスダウンに失敗(映像のみ書き出します):', err);
      }
    }
    const rec = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 8e6 });
    const chunks = [];
    rec.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
    const stopped = new Promise((res) => (rec.onstop = res));
    rec.start(200);
    if (o._audioStart) o._audioStart();
    for (let i = 0; i < frames.length; i++) {
      if (o.cancel && o.cancel()) {
        rec.stop();
        throw Error('cancelled');
      }
      const bmp = await createImageBitmap(frames[i].blob);
      c2.clearRect(0, 0, cvs.width, cvs.height);
      c2.drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      const t0 = performance.now();
      if (o.onProgress) o.onProgress(1, `動画を書き込み中 ${i + 1} / ${frames.length}`);
      await sleep(Math.max(0, 1000 / fps - (performance.now() - t0)));
    }
    rec.stop();
    await stopped;
    if (audioCtx) audioCtx.close();
    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    return { blob, name: base + (format === 'mp4' ? '.mp4' : '.webm'), mime, frames: frames.length };
  }
  // PaintThree.anim がないときの連番: 選んだオブジェクト(なければ全部)を縦軸のまわりに1回転させる
  function makeTurntableDriver(start, end) {
    const T = THREE_();
    let sel = selectedModels();
    if (!sel.length) sel = entries().filter(isModel);
    const ids = new Set(sel.map((p) => p.id));
    const roots = sel.filter((p) => {
      for (let c = p.parent; c != null; ) {
        if (ids.has(c)) return false;
        const q = ext.objects.get(c);
        c = q ? q.parent : null;
      }
      return true;
    });
    const bd = sceneBounds(new Set([...ids].concat(...roots.map((p) => ext.parent.descendants(p.id)))));
    const init = roots.map((p) => ({ id: p.id, w: ext.parent.world(p.id) }));
    const n = end - start + 1;
    return {
      set(f) {
        const qy = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), (Math.PI * 2 * (f - start)) / n);
        for (const it of init) {
          const pos = new T.Vector3(...it.w.t).sub(bd.c).applyQuaternion(qy).add(bd.c);
          ext.parent.setWorld(it.id, { t: pos.toArray(), q: qy.clone().multiply(new T.Quaternion(...it.w.q)).toArray() });
        }
      },
      restore() {
        for (const it of init) ext.parent.setWorld(it.id, { t: it.w.t, q: it.w.q, s: it.w.s });
      },
    };
  }

  /* ============================ 12. 他のエディターへの受け渡し ============================ */
  // コスチュームZIP(manifest付き。EditorS-costumes v1)を作って CEIO.czin へ渡す
  async function buildCostumeZip(items, spriteName) {
    const files = [], costumes = [];
    let k = 0;
    for (const it of items) {
      k++;
      const fn = `costume_${String(k).padStart(3, '0')}.png`;
      files.push([fn, await blobBytes(await toBlob(it.canvas, 'image/png'))]);
      costumes.push({ id: 'c' + String(k).padStart(3, '0'), index: k - 1, name: it.name, file: fn, format: 'png', type: 'bitmap', width: it.canvas.width, height: it.canvas.height, rotationCenterX: it.canvas.width / 2, rotationCenterY: it.canvas.height / 2, bitmapResolution: 1 });
    }
    const man = { format: 'EditorS-costumes', version: 1, app: 'EditorS', exportedAt: new Date().toISOString(), sprite: { name: spriteName || '3Dレンダー', stage: false, currentCostume: 0 }, costumes };
    files.unshift(['manifest.json', new TextEncoder().encode(JSON.stringify(man, null, 2))]);
    return zipStore(files);
  }
  async function toCostumes(items, spriteName) {
    if (!items || !items.length) throw Error('送る画像がありません');
    const blob = await buildCostumeZip(items, spriteName);
    const name = safeName(spriteName || '3Dレンダー') + '_costumes.zip';
    if (global.CEIO && typeof global.CEIO.czin === 'function') {
      const file = new File([blob], name, { type: 'application/zip' });
      // コスチュームエディターの確認ダイアログが見えるように、先にコスチューム画面へ切り替える(3Dのデータはそのまま残る)
      if (global.PaintNav) global.PaintNav.go('costume');
      await nextTick();
      // czin はユーザーが確認ダイアログに答えるまで終わらないので、完了は待たずに渡す
      Promise.resolve(global.CEIO.czin(file)).catch((err) => ext.ui.toast('コスチュームへ取り込めませんでした: ' + (err && err.message)));
      return 'costume';
    }
    saveBlob(blob, name);
    return 'download';
  }
  async function toAE(items) {
    if (!items || !items.length) throw Error('送る画像がありません');
    const files = [];
    for (const it of items) files.push(new File([await toBlob(it.canvas, 'image/png')], safeName(it.name) + '.png', { type: 'image/png' }));
    if (global.PaintAE && typeof global.PaintAE.importFiles === 'function') {
      try {
        // AE の画面がまだ作られていないと取り込めないので、先にアニメーション(AE)画面へ切り替える(3Dのデータはそのまま残る)
        if (global.PaintNav) global.PaintNav.go('ae');
        await nextTick();
        await global.PaintAE.importFiles(files);
        return 'ae';
      } catch (err) {
        console.warn('[three-render] AEへの受け渡しに失敗。PNGで保存します:', err);
      }
    }
    if (files.length === 1) saveBlob(files[0], files[0].name);
    else saveBlob(zipStore(await Promise.all(files.map(async (f) => [f.name, new Uint8Array(await f.arrayBuffer())]))), 'render_png.zip');
    return 'download';
  }

  /* ============================ 13. カメラビュー・ビューにロック ============================ */
  function viewMat(v) {
    const T = THREE_();
    const cp = Math.cos(v.pitch);
    const t = new T.Vector3(...v.t);
    const eye = t.clone().add(new T.Vector3(cp * Math.sin(v.yaw), Math.sin(v.pitch), cp * Math.cos(v.yaw)).multiplyScalar(v.dist));
    const m = new T.Matrix4().lookAt(eye, t, new T.Vector3(0, 1, 0));
    m.setPosition(eye);
    return m;
  }
  const viewChanged = (a, b) => !a || !b || a.t.some((x, i) => Math.abs(x - b.t[i]) > 1e-9) || Math.abs(a.dist - b.dist) > 1e-9 || Math.abs(a.yaw - b.yaw) > 1e-9 || Math.abs(a.pitch - b.pitch) > 1e-9 || a.ortho !== b.ortho;
  function computeViewCam() {
    const p = activeCamera();
    const sz = ext.viewport.size();
    const Wc = sz.w, Hc = sz.h;
    if (!p || !Wc || !Hc) return null;
    const [ow, oh] = outSize();
    const Ar = ow / oh, Av = Wc / Hc;
    let fw, fh;
    if (Ar >= Av) {
      fw = Wc * 0.9;
      fh = fw / Ar;
    } else {
      fh = Hc * 0.9;
      fw = fh * Ar;
    }
    const spec = camSpec(p, ow, oh);
    const f = Hc / fh;
    const vs = Object.assign({}, spec);
    if (spec.proj === 'ortho') {
      const frameTop = ow >= oh ? ((spec.ortho / 2) * oh) / ow : spec.ortho / 2;
      vs.ortho = Wc >= Hc ? (2 * frameTop * f * Wc) / Hc : 2 * frameTop * f;
    } else vs.fovY = (2 * Math.atan(spec.tanY * f)) / DEG;
    vs.shiftX = (spec.shiftX * Math.max(fw, fh)) / Math.max(Wc, Hc);
    vs.shiftY = (spec.shiftY * Math.max(fw, fh)) / Math.max(Wc, Hc);
    P.frame = { x: (Wc - fw) / 2, y: (Hc - fh) / 2, w: fw, h: fh, ow, oh, spec };
    return setupCam(vs, worldPQ(p), Wc, Hc, 0, 0, Wc, Hc, 0, 0, 'v');
  }
  function enterCamView() {
    if (!P.ready) return false;
    if (!activeCamera()) {
      ext.ui.toast('カメラがありません。「追加」メニューからカメラを追加してください');
      return false;
    }
    P.camView = true;
    P.vwSnap = ext.viewport.view();
    P.vcCur = computeViewCam();
    ext.viewport.setCameraOverride(P.vcCur);
    syncButtons();
    return true;
  }
  function exitCamView() {
    if (!P.camView) return;
    P.camView = false;
    P.frame = null;
    P.vcCur = null;
    ext.viewport.setCameraOverride(null);
    syncButtons();
  }
  const toggleCamView = () => (P.camView ? exitCamView() : enterCamView());
  function applyLock(oldV, newV) {
    const T = THREE_();
    const p = activeCamera();
    if (!p) return;
    const wq = worldPQ(p);
    const camW = new T.Matrix4().compose(wq.pos, wq.q, new T.Vector3(1, 1, 1));
    const nw = viewMat(newV).multiply(viewMat(oldV).invert()).multiply(camW);
    const pos = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    nw.decompose(pos, q, s);
    ext.parent.setWorld(p.id, { t: pos.toArray(), q: q.toArray() });
    clearTimeout(P.lockTimer);
    P.lockTimer = setTimeout(() => ext.history.commit('カメラをビューにロックして移動'), 450);
  }
  // 毎フレーム(描画の直前)
  function onBefore() {
    if (!P.ready) return;
    if (P.camView) {
      const v = ext.viewport.view();
      if (viewChanged(P.vwSnap, v)) {
        if (P.lock) {
          applyLock(P.vwSnap, v);
          P.vwSnap = v;
        } else {
          exitCamView();
        }
      }
    }
    if (P.camView) {
      const cam = computeViewCam();
      if (!cam) exitCamView();
      else if (cam !== P.vcCur) {
        P.vcCur = cam;
        ext.viewport.setCameraOverride(cam);
      }
    }
    syncHelpers();
  }
  function alignCameraToView() {
    const T = THREE_();
    const p = activeCamera();
    if (!p) return ext.ui.toast('カメラがありません。「追加」メニューからカメラを追加してください');
    if (P.camView) return ext.ui.toast('カメラビューの間は使えません(カメラビューを抜けてから)');
    const m = viewMat(ext.viewport.view());
    const pos = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    m.decompose(pos, q, s);
    ext.parent.setWorld(p.id, { t: pos.toArray(), q: q.toArray() });
    ext.history.commit('ビューにカメラを合わせる');
    ext.ui.toast('アクティブカメラをいまの視点へ合わせました');
  }
  function setActiveCamera(id) {
    const p = ext.objects.get(id);
    if (!p || p.type !== 'camera') return false;
    R().camId = id;
    ext.history.commit('アクティブカメラを変更');
    ext.viewport.invalidate();
    ext.ui.update();
    return true;
  }
  function frameOverlay(ctx, info) {
    if (!P.camView || !P.frame) return;
    const f = P.frame;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.rect(0, 0, info.w, info.h);
    ctx.rect(f.x, f.y, f.w, f.h);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1;
    ctx.strokeRect(f.x + 0.5, f.y + 0.5, f.w, f.h);
    const p = activeCamera();
    const g = p ? CAMD(p).guides : {};
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    const ln = (x0, y0, x1, y1) => {
      ctx.beginPath();
      ctx.moveTo(f.x + x0 * f.w, f.y + y0 * f.h);
      ctx.lineTo(f.x + x1 * f.w, f.y + y1 * f.h);
      ctx.stroke();
    };
    if (g.thirds) [1 / 3, 2 / 3].forEach((t) => (ln(t, 0, t, 1), ln(0, t, 1, t)));
    if (g.center) (ln(0.5, 0, 0.5, 1), ln(0, 0.5, 1, 0.5));
    if (g.diag) (ln(0, 0, 1, 1), ln(0, 1, 1, 0));
    if (g.safe) {
      ctx.setLineDash([4, 4]);
      for (const s of [0.9, 0.8]) ctx.strokeRect(f.x + (f.w * (1 - s)) / 2 + 0.5, f.y + (f.h * (1 - s)) / 2 + 0.5, f.w * s, f.h * s);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`${p ? p.name : ''}  ${f.ow}×${f.oh}${f.spec.proj === 'ortho' ? '  平行投影' : '  ' + Math.round(f.spec.lens) + 'mm'}${P.lock ? '  🔒ビューにロック中' : ''}`, f.x + 8, f.y + f.h - 8);
  }

  /* ============================ 14. 画面の部品(表示モードのボタン・フォーム) ============================ */
  const CSS = `
#three-editor .p7-bar{margin-top:2px}
#three-editor .p7 .te-f1{margin-bottom:5px}
#three-editor .p7 input[type=number],#three-editor .p7 input[type=text],#three-editor .p7 select{width:100%;min-width:0;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;box-sizing:border-box}
#three-editor .p7 input[type=color]{width:100%;min-height:32px;padding:0;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f}
#three-editor .p7 input[type=range]{width:100%;min-height:32px}
#three-editor .p7 .p7-rg{display:grid;grid-template-columns:minmax(0,1fr) 62px;gap:4px;align-items:center}
#three-editor .p7 .p7-ck{display:flex;align-items:center;gap:6px;min-height:32px}
#three-editor .p7 .p7-ck input{width:20px;height:20px}
#three-editor .p7 .p7-btns{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}
#three-editor .p7 .p7-note{color:var(--te-dim);font-size:11px;line-height:1.5;margin:2px 0 6px}
#three-editor .p7 .p7-head{margin:8px 0 4px;color:#e8e8e8;font-weight:600;font-size:12px}
#three-editor .p7 .te-f1[hidden]{display:none}
#three-editor .p7-fx{border:1px solid #ffffff22;border-radius:6px;margin:4px 0;background:#ffffff08}
#three-editor .p7-fxh{display:flex;align-items:center;gap:4px;padding:2px 4px}
#three-editor .p7-fxh .p7-nm{flex:1;min-width:0;font-weight:600;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .p7-fxh button{min-width:30px;min-height:30px;border:1px solid #ffffff2e;border-radius:5px;background:#ffffff0d;color:var(--te-tx);cursor:pointer}
#three-editor .p7-fxb{padding:4px 6px 2px;border-top:1px solid #ffffff1a}
#three-editor .p7-rp{display:flex;flex-direction:column;gap:8px;min-width:0}
#three-editor .p7-prog{height:10px;border-radius:5px;background:#ffffff1f;overflow:hidden}
#three-editor .p7-prog i{display:block;height:100%;width:0;background:var(--te-ac);transition:width .1s}
#three-editor .p7-ptxt{font-size:12px;color:var(--te-dim);min-height:16px}
#three-editor .p7-view{overflow:auto;max-height:min(60vh,640px);border:1px solid #ffffff22;border-radius:6px;background:repeating-conic-gradient(#3a3a3a 0% 25%,#2f2f2f 0% 50%) 50%/16px 16px;text-align:center}
#three-editor .p7-view canvas{display:inline-block;vertical-align:top;max-width:none}
#three-editor .p7-tool{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
#three-editor .p7-tool button,#three-editor .p7 .p7-btns button{min-height:34px;padding:0 10px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;font-weight:600;cursor:pointer}
#three-editor .p7-tool button:hover:not(:disabled),#three-editor .p7 .p7-btns button:hover:not(:disabled){background:#ffffff24}
#three-editor .p7-tool button:disabled{opacity:.4;cursor:default}
#three-editor .p7-tool .p7-sp{flex:1}
#three-editor .p7-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(110px,1fr));gap:6px}
#three-editor .p7-grid div{background:repeating-conic-gradient(#3a3a3a 0% 25%,#2f2f2f 0% 50%) 50%/12px 12px;border:1px solid #ffffff22;border-radius:6px;padding:4px;text-align:center;font-size:11px}
#three-editor .p7-grid canvas{max-width:100%;height:auto;display:block;margin:0 auto 2px}
#three-editor .p7-warn{color:#ffd37a;font-size:12px;line-height:1.5}
`;
  function injectCSS() {
    if (document.getElementById('three-render-css')) return;
    const st = document.createElement('style');
    st.id = 'three-render-css';
    st.textContent = CSS;
    document.head.append(st);
  }
  const getPath = (o, path) => path.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, path, v) {
    const ks = path.split('.');
    const last = ks.pop();
    const t = ks.reduce((a, k) => (a[k] == null || typeof a[k] !== 'object' ? (a[k] = {}) : a[k]), o);
    t[last] = v;
  }
  // 設定欄の部品。rows = [{ t:'num'|'range'|'color'|'check'|'select'|'text'|'btn'|'head'|'note'|'custom', label, get, set, ... }]
  function mkForm(host, rows) {
    host.innerHTML = '';
    host.classList.add('p7');
    const items = [];
    let live = false;
    const commit = (label) => {
      ext.history.commit(label, live);
      live = true;
      ext.viewport.invalidate();
    };
    for (const row of rows) {
      const wrap = document.createElement('div');
      let ctl = null;
      const it = { row, wrap, ctl: null, refresh: null };
      if (row.t === 'head') {
        wrap.className = 'p7-head';
        wrap.textContent = row.label;
      } else if (row.t === 'note') {
        wrap.className = 'p7-note';
        wrap.textContent = row.label;
      } else if (row.t === 'btn') {
        wrap.className = 'p7-btns';
        for (const b of row.btns || [row]) {
          const bt = document.createElement('button');
          bt.type = 'button';
          bt.textContent = b.label;
          if (b.title) bt.title = b.title;
          bt.onclick = () => b.act();
          wrap.append(bt);
        }
      } else if (row.t === 'custom') {
        wrap.className = 'p7-custom';
        const c = row.build(wrap);
        it.refresh = c && c.refresh;
      } else {
        wrap.className = 'te-f1';
        const sp = document.createElement('span');
        sp.textContent = row.label;
        wrap.append(sp);
        const apAttr = () => (typeof row.ap === 'function' ? row.ap() : row.ap);
        if (row.t === 'num' || row.t === 'range') {
          ctl = document.createElement('input');
          ctl.type = row.t === 'range' ? 'range' : 'number';
          if (row.min != null) ctl.min = row.min;
          if (row.max != null) ctl.max = row.max;
          ctl.step = row.step != null ? row.step : 'any';
          const read = () => {
            let v = parseFloat(ctl.value);
            if (!Number.isFinite(v)) return null;
            if (row.min != null) v = Math.max(row.min, v);
            if (row.max != null && row.t === 'range') v = Math.min(row.max, v);
            return v;
          };
          ctl.addEventListener('input', () => {
            const v = read();
            if (v == null) return;
            row.set(v);
            if (out) out.value = fmt(v);
            commit('設定: ' + row.label);
          });
          ctl.addEventListener('change', () => {
            live = false;
          });
          let out = null;
          if (row.t === 'range') {
            const g = document.createElement('div');
            g.className = 'p7-rg';
            out = document.createElement('input');
            out.type = 'number';
            out.step = 'any';
            out.addEventListener('input', () => {
              const v = parseFloat(out.value);
              if (!Number.isFinite(v)) return;
              row.set(row.min != null ? Math.max(row.min, v) : v);
              ctl.value = v;
              commit('設定: ' + row.label);
            });
            out.addEventListener('change', () => (live = false));
            g.append(ctl, out);
            wrap.append(g);
            it.out = out;
          } else wrap.append(ctl);
        } else if (row.t === 'color') {
          ctl = document.createElement('input');
          ctl.type = 'color';
          ctl.addEventListener('input', () => {
            row.set(ctl.value);
            commit('設定: ' + row.label);
          });
          ctl.addEventListener('change', () => (live = false));
          wrap.append(ctl);
        } else if (row.t === 'check') {
          const lab = document.createElement('label');
          lab.className = 'p7-ck';
          ctl = document.createElement('input');
          ctl.type = 'checkbox';
          ctl.addEventListener('change', () => {
            row.set(ctl.checked);
            live = false;
            commit('設定: ' + row.label);
            live = false;
            ext.ui.update();
          });
          const tx = document.createElement('span');
          tx.textContent = row.text || '';
          lab.append(ctl, tx);
          wrap.append(lab);
        } else if (row.t === 'select') {
          ctl = document.createElement('select');
          ctl.addEventListener('change', () => {
            row.set(ctl.value);
            live = false;
            commit('設定: ' + row.label);
            live = false;
            ext.ui.update();
          });
          wrap.append(ctl);
        } else if (row.t === 'text') {
          ctl = document.createElement('input');
          ctl.type = 'text';
          ctl.addEventListener('change', () => {
            row.set(ctl.value);
            live = false;
            commit('設定: ' + row.label);
            live = false;
          });
          wrap.append(ctl);
        }
        if (ctl) {
          it.ctl = ctl;
          const setAp = () => {
            const a = apAttr();
            if (a) ctl.setAttribute('data-ap', a);
            else ctl.removeAttribute('data-ap');
          };
          setAp();
          it.refresh = () => {
            setAp();
            if (row.t === 'select') {
              const opts = typeof row.opts === 'function' ? row.opts() : row.opts;
              const sig = JSON.stringify(opts);
              if (ctl._sig !== sig) {
                ctl._sig = sig;
                ctl.innerHTML = opts.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
              }
              const v = String(row.get());
              if (ctl.value !== v) ctl.value = v;
              return;
            }
            if (document.activeElement === ctl || (it.out && document.activeElement === it.out)) return;
            const v = row.get();
            if (row.t === 'check') ctl.checked = !!v;
            else if (row.t === 'color') ctl.value = /^#[0-9a-f]{6}$/i.test(v) ? v : '#ffffff';
            else if (row.t === 'text') ctl.value = v == null ? '' : v;
            else {
              ctl.value = Number.isFinite(+v) ? +(+v).toFixed(5) : '';
              if (it.out) it.out.value = fmt(v);
            }
          };
        }
      }
      host.append(wrap);
      items.push(it);
    }
    return {
      refresh() {
        for (const it of items) {
          if (it.row.show) it.wrap.hidden = !it.row.show();
          if (it.refresh && !it.wrap.hidden) it.refresh();
        }
      },
    };
  }
  const fmt = (v) => String(+(+v).toFixed(4));
  function section(id, title, order, when, build) {
    ext.ui.propsSection({
      id, title, order, when,
      render(body, p, first) {
        let f = body._p7f;
        if (!f || first || body._p7id !== p.id) {
          f = body._p7f = mkForm(body, build(p.id));
          body._p7id = p.id;
        }
        f.refresh();
      },
    });
  }
  const objOpts = (excl, none) => () => [['', none || 'なし']].concat(entries().filter((p) => p.id !== excl).map((p) => [String(p.id), p.name]));
  const idOrNull = (v) => (v === '' || v == null ? null : +v);

  /* ---- カメラ・ライト・ワールド・レンダー設定の欄 ---- */
  const camRows = (id) => {
    const C = () => CAMD(ext.objects.get(id) || { x: {} });
    const ap = (rel) => () => `cam:${id}/${rel}`;
    return [
      { t: 'btn', btns: [{ label: 'アクティブカメラにする', act: () => setActiveCamera(id) }, { label: 'カメラビュー(テンキー0)', act: () => toggleCamView() }] },
      { t: 'note', label: '', show: () => false },
      { t: 'select', label: '投影', opts: [['persp', '透視投影'], ['ortho', '平行投影']], get: () => C().proj, set: (v) => (C().proj = v) },
      { t: 'select', label: '入力方式', opts: [['lens', '焦点距離(mm)'], ['fov', '画角(°)']], get: () => C().fovMode, set: (v) => (C().fovMode = v), show: () => C().proj === 'persp' },
      { t: 'num', label: '焦点距離(mm)', min: 1, max: 5000, step: 1, get: () => C().lens, set: (v) => (C().lens = v), ap: ap('lens'), show: () => C().proj === 'persp' && C().fovMode === 'lens' },
      { t: 'num', label: '画角(°)', min: 1, max: 175, step: 1, get: () => (2 * Math.atan(C().sensor / (2 * C().lens))) / DEG, set: (v) => (C().lens = C().sensor / (2 * Math.tan((clamp(v, 1, 175) * DEG) / 2))), show: () => C().proj === 'persp' && C().fovMode === 'fov' },
      { t: 'num', label: 'センサー幅(mm)', min: 1, max: 200, step: 0.5, get: () => C().sensor, set: (v) => (C().sensor = v), show: () => C().proj === 'persp' },
      { t: 'num', label: '平行投影の大きさ(m)', min: 0.01, max: 10000, step: 0.1, get: () => C().ortho, set: (v) => (C().ortho = v), ap: ap('ortho'), show: () => C().proj === 'ortho' },
      { t: 'num', label: 'ニア(m)', min: 0.001, step: 0.01, get: () => C().near, set: (v) => (C().near = v), ap: ap('near') },
      { t: 'num', label: 'ファー(m)', min: 0.01, step: 10, get: () => C().far, set: (v) => (C().far = v), ap: ap('far') },
      { t: 'num', label: 'シフト X', step: 0.01, get: () => C().shiftX, set: (v) => (C().shiftX = v), ap: ap('shiftX') },
      { t: 'num', label: 'シフト Y', step: 0.01, get: () => C().shiftY, set: (v) => (C().shiftY = v), ap: ap('shiftY') },
      { t: 'head', label: '被写界深度(ポストエフェクト「被写界深度」と併用)' },
      { t: 'check', label: '被写界深度', text: 'ONにする(透視のみ)', get: () => C().dof.on, set: (v) => (C().dof.on = v) },
      { t: 'select', label: 'フォーカス対象', opts: objOpts(id, '距離で指定'), get: () => (C().dof.focus == null ? '' : C().dof.focus), set: (v) => (C().dof.focus = idOrNull(v)), show: () => C().dof.on },
      { t: 'num', label: 'フォーカス距離(m)', min: 0.05, step: 0.1, get: () => C().dof.dist, set: (v) => (C().dof.dist = v), ap: ap('dof.dist'), show: () => C().dof.on && C().dof.focus == null },
      { t: 'num', label: 'F値', min: 0.4, max: 64, step: 0.1, get: () => C().dof.fstop, set: (v) => (C().dof.fstop = v), ap: ap('dof.fstop'), show: () => C().dof.on },
      { t: 'head', label: '注視(Track To)' },
      { t: 'select', label: '注視する対象', opts: objOpts(id, 'なし'), get: () => (C().look.target == null ? '' : C().look.target), set: (v) => (C().look.target = idOrNull(v)) },
      { t: 'select', label: 'アップ軸', opts: [['Y', 'ワールド Y'], ['Z', 'ワールド Z'], ['X', 'ワールド X']], get: () => C().look.up, set: (v) => (C().look.up = v), show: () => C().look.target != null },
      { t: 'head', label: '構図ガイド(カメラビューに表示)' },
      { t: 'check', label: '三分割', text: '三分割線', get: () => C().guides.thirds, set: (v) => (C().guides.thirds = v) },
      { t: 'check', label: '中心', text: '中心線', get: () => C().guides.center, set: (v) => (C().guides.center = v) },
      { t: 'check', label: '対角', text: '対角線', get: () => C().guides.diag, set: (v) => (C().guides.diag = v) },
      { t: 'check', label: 'セーフエリア', text: '90% / 80%', get: () => C().guides.safe, set: (v) => (C().guides.safe = v) },
    ];
  };
  const lightRows = (id) => {
    const L = () => LIGD(ext.objects.get(id) || { x: {} });
    const ap = (rel) => () => `light:${id}/${rel}`;
    return [
      { t: 'select', label: '種類', opts: Object.entries(LIGHT_KINDS), get: () => L().kind, set: (v) => {
        const l = L();
        const was = l.kind;
        l.kind = v;
        if (was === 'sun' && v !== 'sun') (l.energy = 500), (l.radius = 0.1);
        if (was !== 'sun' && v === 'sun') (l.energy = 1.5), (l.radius = 0);
      } },
      { t: 'color', label: '色', get: () => L().color, set: (v) => (L().color = v), ap: ap('color') },
      { t: 'num', label: '強さ(W・サンは強さ)', min: 0, step: 1, get: () => L().energy, set: (v) => (L().energy = v), ap: ap('energy') },
      { t: 'num', label: '半径(m)・ソフトシャドウ', min: 0, step: 0.05, get: () => L().radius, set: (v) => (L().radius = v), ap: ap('radius'), show: () => L().kind === 'point' || L().kind === 'spot' },
      { t: 'num', label: '角度(°)・ソフトシャドウ', min: 0, max: 30, step: 0.1, get: () => L().angle, set: (v) => (L().angle = v), ap: ap('angle'), show: () => L().kind === 'sun' },
      { t: 'num', label: 'スポットの角度(°)', min: 1, max: 170, step: 1, get: () => L().spot.size, set: (v) => (L().spot.size = v), ap: ap('spot.size'), show: () => L().kind === 'spot' },
      { t: 'range', label: 'スポットのぼかし', min: 0, max: 1, step: 0.01, get: () => L().spot.blend, set: (v) => (L().spot.blend = v), ap: ap('spot.blend'), show: () => L().kind === 'spot' },
      { t: 'num', label: 'エリアの幅(m)', min: 0.01, step: 0.1, get: () => L().area.w, set: (v) => (L().area.w = v), ap: ap('area.w'), show: () => L().kind === 'area' },
      { t: 'num', label: 'エリアの高さ(m)', min: 0.01, step: 0.1, get: () => L().area.h, set: (v) => (L().area.h = v), ap: ap('area.h'), show: () => L().kind === 'area' },
      { t: 'note', label: 'エリアライトは 3×3 個の点光源による近似です(影は中央の1灯のみ)', show: () => L().kind === 'area' },
      { t: 'head', label: '影' },
      { t: 'check', label: '影', text: '影を落とす', get: () => L().shadow.on, set: (v) => (L().shadow.on = v) },
      { t: 'select', label: '影の解像度', opts: [[512, '512'], [1024, '1024'], [2048, '2048'], [4096, '4096']], get: () => L().shadow.res, set: (v) => (L().shadow.res = +v), show: () => L().shadow.on },
      { t: 'num', label: 'バイアス', min: 0, max: 0.05, step: 0.0001, get: () => L().shadow.bias, set: (v) => (L().shadow.bias = v), ap: ap('shadow.bias'), show: () => L().shadow.on },
      { t: 'head', label: '注視(Track To)' },
      { t: 'select', label: '注視する対象', opts: objOpts(id, 'なし'), get: () => (L().look.target == null ? '' : L().look.target), set: (v) => (L().look.target = idOrNull(v)) },
      { t: 'select', label: 'アップ軸', opts: [['Y', 'ワールド Y'], ['Z', 'ワールド Z'], ['X', 'ワールド X']], get: () => L().look.up, set: (v) => (L().look.up = v), show: () => L().look.target != null },
    ];
  };
  // ライトの「強さ」の見出しは種類で変える
  function fixLightLabels(rows, id) {
    return rows.map((r) => (typeof r.label === 'function' ? Object.assign({}, r, { label: 'ワット数 / 強さ' }) : r));
  }
  // ワールドの画像(.hdr か、IMGの画像)の選択
  function worldImageUI(host) {
    host.innerHTML = '';
    const sel = document.createElement('select');
    const b1 = document.createElement('button');
    b1.type = 'button';
    b1.textContent = '画像・.hdr を読み込む';
    b1.title = '等距円筒(パノラマ)の画像。.hdr は 1024×512 に縮小して保持します';
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'image/*,.hdr';
    inp.hidden = true;
    const msg = document.createElement('div');
    msg.className = 'p7-note';
    host.append(sel, document.createElement('div'), msg, inp);
    host.children[1].className = 'p7-btns';
    host.children[1].append(b1);
    const cur = () => W().image;
    sel.onchange = () => {
      const v = sel.value;
      const im = W().image;
      if (v === 'hdr') (im.kind = 'hdr'), (im.id = null);
      else if (v === '') (im.kind = 'none'), (im.id = null);
      else (im.kind = 'img'), (im.id = +v);
      ext.history.commit('ワールドの画像');
      ext.viewport.invalidate();
      ext.ui.update();
    };
    b1.onclick = () => inp.click();
    inp.onchange = async () => {
      const f = inp.files && inp.files[0];
      inp.value = '';
      if (!f) return;
      try {
        const wd = W();
        if (/\.hdr$/i.test(f.name)) {
          const hd = parseHDR(await f.arrayBuffer());
          hd.name = f.name;
          hd.rev = (wd.hdr && wd.hdr.rev ? wd.hdr.rev : 0) + 1;
          wd.hdr = hd;
          wd.image.kind = 'hdr';
          wd.image.id = null;
          wd.image.name = f.name;
          if (wd.bg.type !== 'image') wd.bg.type = 'image';
        } else {
          const id = await PT.loadImage(f);
          if (id == null) throw Error('画像を読み込めませんでした');
          wd.image.kind = 'img';
          wd.image.id = id;
          wd.image.name = f.name;
          if (wd.bg.type !== 'image') wd.bg.type = 'image';
        }
        ext.history.commit('ワールドの画像を読み込み');
        ext.viewport.invalidate();
        ext.ui.update();
      } catch (err) {
        ext.ui.toast('読み込めませんでした: ' + (err && err.message));
      }
    };
    return {
      refresh() {
        const wd = W();
        const opts = [['', '画像なし']].concat(ext.image.list().map((im) => [String(im.id), im.name + '(画像)']));
        if (wd.hdr) opts.push(['hdr', '.hdr: ' + wd.hdr.name]);
        const sig = JSON.stringify(opts);
        if (sel._sig !== sig) {
          sel._sig = sig;
          sel.innerHTML = opts.map((o) => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
        }
        const im = cur();
        sel.value = im.kind === 'hdr' ? 'hdr' : im.kind === 'img' ? String(im.id) : '';
        msg.textContent = '等距円筒(パノラマ)の画像を選びます。.hdr は自前のデコーダーで読み込みます。';
      },
    };
  }
  const worldRows = () => {
    const w = () => W();
    const wap = (rel) => () => `world/${rel}`;
    return [
      { t: 'select', label: '背景', opts: [['color', '単色'], ['gradient', 'グラデーション'], ['image', '画像(パノラマ)']], get: () => w().bg.type, set: (v) => (w().bg.type = v), show: () => !w().transparent || true },
      { t: 'color', label: '背景の色', get: () => w().bg.color, set: (v) => (w().bg.color = v), ap: wap('bg.color'), show: () => w().bg.type === 'color' },
      { t: 'color', label: '空の上', get: () => w().bg.top, set: (v) => (w().bg.top = v), ap: wap('bg.top'), show: () => w().bg.type === 'gradient' },
      { t: 'color', label: '地平線', get: () => w().bg.horizon, set: (v) => (w().bg.horizon = v), ap: wap('bg.horizon'), show: () => w().bg.type === 'gradient' },
      { t: 'color', label: '地面', get: () => w().bg.bottom, set: (v) => (w().bg.bottom = v), ap: wap('bg.bottom'), show: () => w().bg.type === 'gradient' },
      { t: 'custom', build: worldImageUI, show: () => w().bg.type === 'image' || w().env.mode === 'image' },
      { t: 'num', label: '背景画像の明るさ', min: 0, step: 0.1, get: () => w().bg.strength, set: (v) => (w().bg.strength = v), ap: wap('bg.strength'), show: () => w().bg.type === 'image' },
      { t: 'select', label: '環境照明', opts: [['bg', '背景から'], ['color', '色'], ['image', '画像'], ['none', 'なし']], get: () => w().env.mode, set: (v) => (w().env.mode = v) },
      { t: 'color', label: '環境の色', get: () => w().env.color, set: (v) => (w().env.color = v), show: () => w().env.mode === 'color' },
      { t: 'num', label: '環境の強さ', min: 0, step: 0.05, get: () => w().env.strength, set: (v) => (w().env.strength = v), ap: wap('env.strength'), show: () => w().env.mode !== 'none' },
      { t: 'num', label: '回転(°)', step: 1, get: () => w().rot, set: (v) => (w().rot = v), ap: wap('rot') },
      { t: 'head', label: 'フォグ' },
      { t: 'check', label: 'フォグ', text: 'ONにする', get: () => w().fog.on, set: (v) => (w().fog.on = v) },
      { t: 'select', label: '種類', opts: [['linear', '距離(線形)'], ['exp', '指数']], get: () => w().fog.type, set: (v) => (w().fog.type = v), show: () => w().fog.on },
      { t: 'color', label: 'フォグの色', get: () => w().fog.color, set: (v) => (w().fog.color = v), ap: wap('fog.color'), show: () => w().fog.on },
      { t: 'num', label: '開始距離(m)', min: 0, step: 1, get: () => w().fog.near, set: (v) => (w().fog.near = v), ap: wap('fog.near'), show: () => w().fog.on && w().fog.type === 'linear' },
      { t: 'num', label: '終了距離(m)', min: 0.1, step: 1, get: () => w().fog.far, set: (v) => (w().fog.far = v), ap: wap('fog.far'), show: () => w().fog.on && w().fog.type === 'linear' },
      { t: 'num', label: '濃さ', min: 0, step: 0.005, get: () => w().fog.density, set: (v) => (w().fog.density = v), ap: wap('fog.density'), show: () => w().fog.on && w().fog.type === 'exp' },
      { t: 'check', label: '背景', text: '透過(静止画・連番のPNGを透明にする)', get: () => w().transparent, set: (v) => (w().transparent = v) },
    ];
  };
  // ポストエフェクトの一覧(順番・ON/OFF・設定)
  function postUI(host) {
    host.innerHTML = '';
    const list = document.createElement('div');
    const add = document.createElement('div');
    add.className = 'p7-btns';
    const sel = document.createElement('select');
    sel.innerHTML = Object.keys(POST).map((k) => `<option value="${k}">${esc(POST[k].label)}</option>`).join('');
    sel.style.maxWidth = '60%';
    const bt = document.createElement('button');
    bt.type = 'button';
    bt.textContent = '追加';
    add.append(sel, bt);
    host.append(list, add);
    const open = new Set();
    let sig = '';
    let seq = 1;
    const commit = (l) => {
      ext.history.commit(l);
      ext.viewport.invalidate();
    };
    bt.onclick = () => {
      const r = R();
      const id = 'fx' + Date.now().toString(36) + seq++;
      r.post.push({ id, type: sel.value, on: true, p: clone(POST[sel.value].p) });
      open.add(id);
      commit('ポストエフェクトを追加: ' + POST[sel.value].label);
      build(true);
    };
    function build(force) {
      const r = R();
      const s = JSON.stringify(r.post.map((f) => [f.id, f.type, f.on])) + [...open].join(',');
      if (!force && s === sig) return syncVals();
      if (!force && list.contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON') return;
      sig = s;
      list.innerHTML = '';
      r.post.forEach((fx, i) => {
        const def = POST[fx.type];
        if (!def) return;
        const box = document.createElement('div');
        box.className = 'p7-fx';
        box.innerHTML = `<div class="p7-fxh"><input type="checkbox" ${fx.on ? 'checked' : ''} aria-label="ON/OFF" style="width:20px;height:20px"><span class="p7-nm">${esc(def.label)}</span><button type="button" data-a="up" aria-label="上へ" ${i === 0 ? 'disabled' : ''}>↑</button><button type="button" data-a="dn" aria-label="下へ" ${i === r.post.length - 1 ? 'disabled' : ''}>↓</button><button type="button" data-a="op" aria-label="設定">⚙</button><button type="button" data-a="rm" aria-label="削除">×</button></div>`;
        box.querySelector('input').onchange = (e) => {
          fx.on = e.target.checked;
          commit('ポストエフェクト ' + (fx.on ? 'ON' : 'OFF') + ': ' + def.label);
        };
        box.querySelector('[data-a=up]').onclick = () => {
          [r.post[i - 1], r.post[i]] = [r.post[i], r.post[i - 1]];
          commit('ポストエフェクトの順番');
          build(true);
        };
        box.querySelector('[data-a=dn]').onclick = () => {
          [r.post[i + 1], r.post[i]] = [r.post[i], r.post[i + 1]];
          commit('ポストエフェクトの順番');
          build(true);
        };
        box.querySelector('[data-a=rm]').onclick = () => {
          r.post.splice(i, 1);
          commit('ポストエフェクトを削除');
          build(true);
        };
        box.querySelector('[data-a=op]').onclick = () => {
          if (open.has(fx.id)) open.delete(fx.id);
          else open.add(fx.id);
          build(true);
        };
        if (open.has(fx.id)) {
          const pb = document.createElement('div');
          pb.className = 'p7-fxb';
          for (const f of def.f) {
            const row = document.createElement('div');
            row.className = 'te-f1';
            const isCol = f[2] === 'color';
            row.innerHTML = `<span>${esc(f[1])}</span><input type="${isCol ? 'color' : 'number'}" data-k="${f[0]}" ${isCol ? '' : `min="${f[2]}" max="${f[3]}" step="${f[4]}"`}>`;
            const inp = row.querySelector('input');
            let live = false;
            inp.addEventListener('input', () => {
              const v = isCol ? inp.value : parseFloat(inp.value);
              if (v === '' || (!isCol && !Number.isFinite(v))) return;
              fx.p = fx.p || {};
              fx.p[f[0]] = isCol ? v : clamp(v, f[2], f[3]);
              ext.history.commit('ポストエフェクト設定: ' + def.label, live);
              live = true;
              ext.viewport.invalidate();
            });
            inp.addEventListener('change', () => (live = false));
            pb.append(row);
          }
          box.append(pb);
        }
        list.append(box);
      });
      if (!r.post.length) list.innerHTML = '<div class="p7-note">ポストエフェクトはありません(上から順に適用します。「追加」で足せます)</div>';
      syncVals(true);
    }
    function syncVals() {
      const r = R();
      const boxes = list.querySelectorAll('.p7-fx');
      r.post.forEach((fx, i) => {
        const box = boxes[i];
        if (!box) return;
        const p = postDef(fx);
        box.querySelectorAll('[data-k]').forEach((inp) => {
          if (document.activeElement === inp) return;
          const v = p[inp.dataset.k];
          if (inp.value !== String(v)) inp.value = v;
        });
        const cb = box.querySelector('input[type=checkbox]');
        if (cb && cb.checked !== !!fx.on) cb.checked = !!fx.on;
      });
    }
    return { refresh: () => build(false) };
  }
  const renderRows = () => {
    const r = () => R();
    const sizeCustom = () => r().preset === 'custom';
    return [
      { t: 'select', label: 'アクティブカメラ', opts: () => (cameras().length ? cameras().map((c) => [String(c.id), c.name]) : [['', 'カメラなし(いまの視点)']]), get: () => (activeCamera() ? activeCamera().id : ''), set: (v) => (r().camId = idOrNull(v)) },
      { t: 'btn', btns: [{ label: '静止画をレンダー (F12)', act: () => openStillPanel() }, { label: 'ターンテーブル…', act: () => openTurntableDialog() }, { label: '連番を書き出し…', act: () => openSequenceDialog() }] },
      { t: 'select', label: '解像度', opts: PRESETS.map((x) => [x[0], x[1]]), get: () => r().preset, set: (v) => {
        const pr = PRESETS.find((x) => x[0] === v);
        r().preset = v;
        if (pr && pr[2]) (r().w = pr[2]), (r().h = pr[3]);
      } },
      { t: 'num', label: '幅(px)', min: 1, max: 8192, step: 1, get: () => r().w, set: (v) => ((r().w = Math.round(v)), (r().preset = 'custom')), show: sizeCustom },
      { t: 'num', label: '高さ(px)', min: 1, max: 8192, step: 1, get: () => r().h, set: (v) => ((r().h = Math.round(v)), (r().preset = 'custom')), show: sizeCustom },
      { t: 'num', label: 'スケール(%)', min: 5, max: 400, step: 5, get: () => r().scale, set: (v) => (r().scale = v) },
      { t: 'select', label: 'アンチエイリアス', opts: [['msaa', 'MSAA(4倍)'], ['s1', '超解像 1×'], ['s2', '超解像 2×'], ['s3', '超解像 3×']], get: () => r().aa, set: (v) => (r().aa = v) },
      { t: 'num', label: 'サンプル数(1〜256)', min: 1, max: 256, step: 1, get: () => r().samples, set: (v) => (r().samples = Math.round(clamp(v, 1, 256))) },
      { t: 'head', label: '色管理' },
      { t: 'check', label: '色空間', text: 'リニアで計算して sRGB で出力', get: () => r().srgb, set: (v) => (r().srgb = v) },
      { t: 'select', label: 'トーンマッピング', opts: TONEMAPS, get: () => r().tm, set: (v) => (r().tm = v) },
      { t: 'num', label: '露出(EV)', min: -10, max: 10, step: 0.1, get: () => r().ev, set: (v) => (r().ev = v), ap: () => 'world/ev' },
      { t: 'num', label: 'ガンマ', min: 0.2, max: 5, step: 0.05, get: () => r().gamma, set: (v) => (r().gamma = v) },
      { t: 'note', label: '「なし」のトーンマッピングは露出も無効です。ガンマは sRGB 変換のあとではなく前に掛かります。' },
      { t: 'head', label: 'ポストエフェクト(上から順に適用)' },
      { t: 'check', label: 'プレビュー', text: 'ビューポートの「レンダー」表示にも使う', get: () => r().previewPost, set: (v) => (r().previewPost = v) },
      { t: 'custom', build: postUI },
    ];
  };

  /* ---- 表示モードのボタン(画面上部)と、タブレット用のボタン ---- */
  function buildButtons() {
    const top = Q('#three-editor .te-vtop');
    if (!top || top.querySelector('.p7-bar')) return;
    const bar = document.createElement('div');
    bar.className = 'te-pills p7-bar';
    const b = (a, t, tip) => `<button type="button" class="te-pill" data-p7="${a}" aria-pressed="false" title="${esc(tip)}">${esc(t)}</button>`;
    bar.innerHTML =
      b('mode:solid', 'ソリッド', '従来の表示(編集用の照明)') +
      b('mode:material', 'マテリアル', 'ワールドの環境光だけでマテリアルを確認する表示') +
      b('mode:render', 'レンダー', 'ライト・影・ワールド・トーンマッピング・ポストエフェクトを反映した表示') +
      b('camview', 'カメラビュー', 'アクティブカメラの視点で見る(テンキー0)') +
      b('lock', 'カメラをビューにロック', 'オンの間は、カメラビューで視点を動かすとカメラが動く') +
      b('render', 'レンダー実行', '静止画をレンダーする(F12)');
    top.append(bar);
    bar.addEventListener('click', (e) => {
      const el = e.target.closest('[data-p7]');
      if (!el) return;
      const a = el.dataset.p7;
      if (a.startsWith('mode:')) setMode(a.slice(5));
      else if (a === 'camview') toggleCamView();
      else if (a === 'lock') {
        P.lock = !P.lock;
        syncButtons();
        ext.ui.toast(P.lock ? 'カメラをビューにロック: カメラビューで視点を動かすとカメラも動きます' : 'ロックを解除しました(カメラビューで視点を動かすとカメラビューを抜けます)');
      } else if (a === 'render') openStillPanel();
    });
    P.bar = bar;
    syncButtons();
  }
  function syncButtons() {
    if (!P.bar) return;
    P.bar.querySelectorAll('[data-p7]').forEach((el) => {
      const a = el.dataset.p7;
      const on = a.startsWith('mode:') ? P.mode === a.slice(5) : a === 'camview' ? P.camView : a === 'lock' ? P.lock : null;
      if (on == null) el.removeAttribute('aria-pressed');
      else el.setAttribute('aria-pressed', String(!!on));
    });
  }

  /* ============================ 15. レンダーのパネル(静止画・ターンテーブル・連番) ============================ */
  function leaveEditModes() {
    const m = ext.mode.current();
    if (m === 'edit') PT.exitEdit();
    else if (m === 'sculpt') PT.exitSculpt();
  }
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  const btn = (label, act, title) => {
    const b = el('button');
    b.type = 'button';
    b.textContent = label;
    if (title) b.title = title;
    b.onclick = act;
    return b;
  };
  async function blobToCanvas(blob) {
    const bmp = await createImageBitmap(blob);
    const cv = document.createElement('canvas');
    cv.width = bmp.width;
    cv.height = bmp.height;
    cv.getContext('2d').drawImage(bmp, 0, 0);
    if (bmp.close) bmp.close();
    return cv;
  }
  function sendTools(getItems, spriteName, tool) {
    const run = async (fn, ok) => {
      try {
        const items = getItems();
        const how = await fn(items, spriteName);
        ext.ui.toast(how === 'download' ? 'ファイルとして保存しました' : ok);
      } catch (err) {
        ext.ui.toast('送れませんでした: ' + (err && err.message));
      }
    };
    const b1 = btn('コスチュームへ追加', () => run(toCostumes, 'コスチュームエディターへ送りました'), 'manifest付きのコスチュームZIPにして、コスチュームエディターへ渡します');
    const b2 = btn('AEの素材へ', () => run((it) => toAE(it), 'アニメーション(AE)エディターの素材へ追加しました'), 'アニメーションエディターの素材として取り込みます(使えないときはPNGで保存)');
    tool.append(b1, b2);
    return [b1, b2];
  }
  // 静止画パネル
  function openStillPanel(extra) {
    if (!P.ready) return;
    if (P.busy) return ext.ui.toast('レンダー中です');
    leaveEditModes();
    const body = el('div', 'p7 p7-rp');
    const bar = el('div', 'p7-prog', '<i></i>');
    const txt = el('div', 'p7-ptxt', '準備中…');
    const warn = el('div', 'p7-warn');
    const view = el('div', 'p7-view');
    const tool = el('div', 'p7-tool');
    body.append(bar, txt, warn, view, tool);
    let result = null;
    let zoom = 'fit';
    const job = { cancel: false };
    const applyZoom = () => {
      const cv = result;
      if (!cv) return;
      cv.style.width = zoom === 'fit' ? '100%' : Math.round(cv.width * zoom) + 'px';
      cv.style.maxWidth = zoom === 'fit' ? '100%' : 'none';
      cv.style.height = 'auto';
    };
    const show = (cv) => {
      if (result !== cv) {
        view.innerHTML = '';
        view.append(cv);
        result = cv;
      }
      applyZoom();
    };
    const bCancel = btn('キャンセル', () => (job.cancel = true));
    const bFit = btn('フィット', () => ((zoom = 'fit'), applyZoom()));
    const b100 = btn('等倍', () => ((zoom = 1), applyZoom()));
    const bZi = btn('拡大', () => ((zoom = (zoom === 'fit' ? 1 : zoom) * 1.5), applyZoom()));
    const bZo = btn('縮小', () => ((zoom = Math.max(0.1, (zoom === 'fit' ? 1 : zoom) / 1.5)), applyZoom()));
    const save = (type, ext_, q) => async () => {
      if (!result) return;
      try {
        saveBlob(await toBlob(result, type, q), `render_${stamp()}.${ext_}`);
      } catch (err) {
        ext.ui.toast('保存できませんでした: ' + err.message);
      }
    };
    const bPng = btn('PNG保存', save('image/png', 'png'));
    const bJpg = btn('JPEG保存', save('image/jpeg', 'jpg', 0.92), '透過部分は黒くなります');
    const bWebp = btn('WebP保存', save('image/webp', 'webp', 0.92));
    const bCopy = btn('コピー', async () => {
      try {
        if (!global.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) throw Error('このブラウザはクリップボードへの画像コピーに対応していません。PNG保存を使ってください');
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': await toBlob(result, 'image/png') })]);
        ext.ui.toast('クリップボードへコピーしました');
      } catch (err) {
        ext.ui.toast(err.message);
      }
    });
    const bAgain = btn('もう一度レンダー', () => start());
    tool.append(bCancel, bFit, b100, bZi, bZo, el('span', 'p7-sp'), bPng, bJpg, bWebp, bCopy);
    const sent = sendTools(() => [{ name: '3Dレンダー ' + stamp(), canvas: result }], '3Dレンダー', tool);
    tool.append(bAgain);
    const setBusy = (b) => {
      P.busy = b;
      bCancel.disabled = !b;
      for (const x of [bPng, bJpg, bWebp, bCopy, bAgain, ...sent]) x.disabled = b || !result;
      bAgain.disabled = b;
    };
    const dlg = ext.ui.dialog({
      title: 'レンダー結果', body, width: 'min(1100px,100%)', dismiss: false,
      buttons: [{ label: '閉じる', primary: true }],
      onClose: () => {
        job.cancel = true;
      },
    });
    async function start() {
      job.cancel = false;
      warn.textContent = '';
      setBusy(true);
      const t0 = performance.now();
      try {
        const cv = await renderStill(Object.assign({
          cancel: () => job.cancel || !dlg.el.isConnected,
          onProgress: (f, t) => {
            bar.firstChild.style.width = Math.round(f * 100) + '%';
            txt.textContent = t;
          },
          onPreview: (c) => show(c),
        }, extra || {}));
        show(cv);
        const info = cv.p7info;
        txt.textContent = `完了: ${info.w}×${info.h}px・${info.samples}サンプル${info.k > 1 ? `・超解像${info.k}×` : ''}${info.tiles > 1 ? `・タイル${info.tiles}` : ''}・${((performance.now() - t0) / 1000).toFixed(1)}秒`;
        warn.textContent = info.warns.join(' / ');
      } catch (err) {
        txt.textContent = err && err.message === 'cancelled' ? 'キャンセルしました' : 'レンダーに失敗しました: ' + (err && err.message);
      } finally {
        setBusy(false);
        if (!dlg.el.isConnected) freeRTs('fin.');
      }
    }
    start();
    return dlg;
  }
  // ターンテーブル(3Dスプライト化)
  function openTurntableDialog() {
    if (!P.ready) return;
    if (P.busy) return ext.ui.toast('レンダー中です');
    leaveEditModes();
    if (!selectedModels().length) return ext.ui.toast('ターンテーブルにするオブジェクトを選んでください(カメラ・ライト以外)');
    const body = el('div', 'p7 p7-rp');
    const set = { dirs: 8, size: '256x256', samples: 8, fit: true, margin: 0.12 };
    const sizes = [['128x128', '128×128'], ['256x256', '256×256'], ['512x512', '512×512'], ['480x360', 'Scratchステージ 480×360'], ['out', '出力サイズ(レンダー設定)']];
    const form = el('div');
    const prog = el('div', 'p7-prog', '<i></i>');
    const txt = el('div', 'p7-ptxt');
    const grid = el('div', 'p7-grid');
    const tool = el('div', 'p7-tool');
    body.append(form, prog, txt, grid, tool);
    mkForm(form, [
      { t: 'note', label: '選んだオブジェクトを縦軸のまわりに回して、向きごとに透過PNGをレンダーします(Scratchの「向きごとのコスチューム」用)。アクティブカメラの向きで撮ります。' },
      { t: 'select', label: '向きの数', opts: [[4, '4方向'], [8, '8方向'], [16, '16方向'], [32, '32方向']], get: () => set.dirs, set: (v) => (set.dirs = +v) },
      { t: 'select', label: 'サイズ', opts: sizes, get: () => set.size, set: (v) => (set.size = v) },
      { t: 'num', label: 'サンプル数', min: 1, max: 64, step: 1, get: () => set.samples, set: (v) => (set.samples = Math.round(clamp(v, 1, 64))) },
      { t: 'check', label: '枠に合わせる', text: '選択物がちょうど入るようにカメラを自動調整', get: () => set.fit, set: (v) => (set.fit = v) },
      { t: 'num', label: '余白', min: 0, max: 0.6, step: 0.01, get: () => set.margin, set: (v) => (set.margin = v), show: () => set.fit },
    ]).refresh();
    let outs = [];
    const job = { cancel: false };
    const bGo = btn('レンダー開始', () => go());
    const bCancel = btn('キャンセル', () => (job.cancel = true));
    bCancel.disabled = true;
    const bZip = btn('PNG連番ZIPで保存', async () => {
      const files = [];
      let i = 0;
      for (const o of outs) files.push([`${safeName(o.name)}_${String(i++).padStart(2, '0')}.png`, await blobBytes(await toBlob(o.canvas, 'image/png'))]);
      saveBlob(zipStore(files), `turntable_${stamp()}.zip`);
    });
    tool.append(bGo, bCancel, el('span', 'p7-sp'));
    const sent = sendTools(() => outs, selectedModels()[0] ? selectedModels()[0].name : 'ターンテーブル', tool);
    tool.append(bZip);
    const sendBtns = [bZip, ...sent];
    sendBtns.forEach((b) => (b.disabled = true));
    const dlg = ext.ui.dialog({ title: 'ターンテーブル(3Dスプライト化)', body, width: 'min(900px,100%)', dismiss: false, buttons: [{ label: '閉じる', primary: true }], onClose: () => (job.cancel = true) });
    async function go() {
      job.cancel = false;
      outs = [];
      grid.innerHTML = '';
      sendBtns.forEach((b) => (b.disabled = true));
      bGo.disabled = true;
      bCancel.disabled = false;
      P.busy = true;
      let size = [256, 256];
      if (set.size === 'out') size = outSize();
      else size = set.size.split('x').map(Number);
      try {
        outs = await renderTurntable({
          dirs: set.dirs, size, samples: set.samples, fit: set.fit, margin: set.margin, cancel: () => job.cancel || !dlg.el.isConnected,
          onProgress: (f, t) => {
            prog.firstChild.style.width = Math.round(f * 100) + '%';
            txt.textContent = t;
          },
          onFrame: (cv, i, name) => {
            const d = el('div');
            const c2 = document.createElement('canvas');
            c2.width = cv.width;
            c2.height = cv.height;
            c2.getContext('2d').drawImage(cv, 0, 0);
            d.append(c2, document.createTextNode(name));
            grid.append(d);
          },
        });
        txt.textContent = `完了: ${outs.length}方向 × ${outs[0].canvas.width}×${outs[0].canvas.height}px(透過PNG)`;
        sendBtns.forEach((b) => (b.disabled = false));
      } catch (err) {
        txt.textContent = err && err.message === 'cancelled' ? 'キャンセルしました' : 'レンダーに失敗しました: ' + (err && err.message);
      } finally {
        P.busy = false;
        bGo.disabled = false;
        bCancel.disabled = true;
        freeRTs('fin.');
      }
    }
    return dlg;
  }
  // 連番書き出し
  function openSequenceDialog() {
    if (!P.ready) return;
    if (P.busy) return ext.ui.toast('レンダー中です');
    leaveEditModes();
    const body = el('div', 'p7 p7-rp');
    const hasAnim = !!(PT.anim && typeof PT.anim.setFrame === 'function');
    const set = { start: 1, end: 24, fps: 24, format: 'png', samples: Math.min(8, R().samples), name: 'sequence' };
    const form = el('div');
    const prog = el('div', 'p7-prog', '<i></i>');
    const txt = el('div', 'p7-ptxt');
    const tool = el('div', 'p7-tool');
    body.append(form, prog, txt, tool);
    const mp4 = !!(global.MediaRecorder && MediaRecorder.isTypeSupported('video/mp4'));
    mkForm(form, [
      { t: 'note', label: hasAnim ? 'タイムラインのフレームを進めながらレンダーします。' : 'タイムライン(Phase 8)がまだ無いため、選んだオブジェクト(なければ全体)を縦軸で1回転させて連番にします。' },
      { t: 'num', label: '開始フレーム', step: 1, get: () => set.start, set: (v) => (set.start = Math.round(v)) },
      { t: 'num', label: '終了フレーム', step: 1, get: () => set.end, set: (v) => (set.end = Math.round(v)) },
      { t: 'num', label: 'fps', min: 1, max: 120, step: 1, get: () => set.fps, set: (v) => (set.fps = clamp(v, 1, 120)) },
      { t: 'select', label: '形式', opts: [['png', 'PNG連番(ZIP)'], ['webm', 'WebM 動画'], ['mp4', mp4 ? 'MP4 動画' : 'MP4 動画(このブラウザでは使えません)']], get: () => set.format, set: (v) => (set.format = v) },
      { t: 'num', label: 'サンプル数', min: 1, max: 64, step: 1, get: () => set.samples, set: (v) => (set.samples = Math.round(clamp(v, 1, 64))) },
      { t: 'note', label: '解像度・カメラ・色管理・ポストエフェクトは「レンダー設定」のとおりです。動画は1フレームずつ 1/fps 秒かけて書き込みます。' },
    ]).refresh();
    const job = { cancel: false };
    let res = null;
    const bGo = btn('書き出し開始', () => go());
    const bCancel = btn('キャンセル', () => (job.cancel = true));
    bCancel.disabled = true;
    const bSave = btn('保存', () => res && saveBlob(res.blob, res.name));
    bSave.disabled = true;
    tool.append(bGo, bCancel, el('span', 'p7-sp'), bSave);
    const sent = sendTools(async () => [], '連番', tool);
    // 連番 → コスチューム(PNG連番のときだけ)
    for (const b of sent) b.disabled = true;
    sent[0].onclick = async () => {
      try {
        const items = [];
        for (const fr of res.pngs.slice(0, 150)) items.push({ name: `フレーム ${fr.f}`, canvas: await blobToCanvas(fr.blob) });
        const how = await toCostumes(items, '3Dレンダー連番');
        ext.ui.toast(how === 'download' ? 'ファイルとして保存しました' : 'コスチュームエディターへ送りました' + (res.pngs.length > 150 ? '(最初の150枚)' : ''));
      } catch (err) {
        ext.ui.toast('送れませんでした: ' + err.message);
      }
    };
    sent[1].onclick = async () => {
      try {
        const items = [];
        for (const fr of res.pngs.slice(0, 150)) items.push({ name: `フレーム ${fr.f}`, canvas: await blobToCanvas(fr.blob) });
        await toAE(items);
        ext.ui.toast('AEの素材へ追加しました');
      } catch (err) {
        ext.ui.toast('送れませんでした: ' + err.message);
      }
    };
    const dlg = ext.ui.dialog({ title: '連番の書き出し', body, width: 'min(720px,100%)', dismiss: false, buttons: [{ label: '閉じる', primary: true }], onClose: () => (job.cancel = true) });
    async function go() {
      job.cancel = false;
      res = null;
      bSave.disabled = true;
      sent.forEach((b) => (b.disabled = true));
      bGo.disabled = true;
      bCancel.disabled = false;
      P.busy = true;
      try {
        res = await sequence({
          start: set.start, end: set.end, fps: set.fps, format: set.format, samples: set.samples, name: set.name, cancel: () => job.cancel || !dlg.el.isConnected,
          onProgress: (f, t) => {
            prog.firstChild.style.width = Math.round(f * 100) + '%';
            txt.textContent = t;
          },
        });
        txt.textContent = `完了: ${res.frames}フレーム(${(res.blob.size / 1048576).toFixed(1)}MB)`;
        bSave.disabled = false;
        if (res.pngs) sent.forEach((b) => (b.disabled = false));
      } catch (err) {
        txt.textContent = err && err.message === 'cancelled' ? 'キャンセルしました' : '書き出せませんでした: ' + (err && err.message);
      } finally {
        P.busy = false;
        bGo.disabled = false;
        bCancel.disabled = true;
        freeRTs('fin.');
      }
    }
    return dlg;
  }
  function openSettingsDialog(which) {
    const body = el('div', 'p7');
    const rows = which === 'world' ? worldRows() : renderRows();
    const f = mkForm(body, rows);
    f.refresh();
    const dlg = ext.ui.dialog({ title: which === 'world' ? 'ワールド設定' : 'レンダー設定', body, width: 'min(560px,100%)', buttons: [{ label: '閉じる', primary: true }] });
    const tm = setInterval(() => {
      if (!dlg || !dlg.el.isConnected) return clearInterval(tm);
      f.refresh();
    }, 400);
    return dlg;
  }

  /* ============================ 16. 追加メニュー・レンダーメニュー ============================ */
  function lookAtQuat(from, to) {
    const T = THREE_();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(new T.Vector3(...from), new T.Vector3(...to), new T.Vector3(0, 1, 0)));
  }
  function addCamera(o) {
    o = o || {};
    const pos = o.t || [7, 5, 9];
    const q = o.q || lookAtQuat(pos, [0, 1, 0]).toArray();
    const p = ext.kinds.add('camera', { name: o.name || 'カメラ', x: { cam: Object.assign(defCam(), o.cam || {}) }, t: pos, q });
    if (p) ext.ui.toast('カメラを追加しました(テンキー0でカメラビュー)');
    return p ? p.id : null;
  }
  function addLight(kind, o) {
    o = o || {};
    kind = LIGHT_KINDS[kind] ? kind : 'point';
    const names = { point: 'ポイントライト', sun: 'サン', spot: 'スポット', area: 'エリアライト' };
    let pos = o.t, q = o.q;
    if (!pos) pos = kind === 'sun' ? [4, 6, 3] : kind === 'point' ? [0, 3, 0] : [0, 4, 0];
    if (!q) q = kind === 'sun' ? lookAtQuat(pos, [0, 0, 0]).toArray() : kind === 'point' ? [0, 0, 0, 1] : lookAtQuat(pos, [pos[0], 0, pos[2] - 0.0001]).toArray();
    const p = ext.kinds.add('light', { name: o.name || names[kind], x: { light: Object.assign(defLight(kind), o.light || {}, { kind }) }, t: pos, q });
    return p ? p.id : null;
  }
  function installMenus() {
    ext.ui.menu.add('add', () => [
      { label: 'カメラ', act: () => addCamera(), disabled: !ext.isReady() },
      { label: 'ライト: ポイント', act: () => addLight('point'), disabled: !ext.isReady() },
      { label: 'ライト: サン(平行光)', act: () => addLight('sun'), disabled: !ext.isReady() },
      { label: 'ライト: スポット', act: () => addLight('spot'), disabled: !ext.isReady() },
      { label: 'ライト: エリア(近似)', act: () => addLight('area'), disabled: !ext.isReady() },
    ], { order: 50 });
    ext.ui.menu.create('render', {
      label: 'レンダー', order: 920,
      items: () => {
        const rdy = ext.isReady();
        const sel = ext.objects.selection();
        const sp = sel.active != null ? ext.objects.get(sel.active) : null;
        return [
          { label: '静止画をレンダー', key: 'F12', act: () => openStillPanel(), disabled: !rdy || P.busy },
          { label: 'ターンテーブル(3Dスプライト化)…', act: () => openTurntableDialog(), disabled: !rdy || P.busy },
          { label: '連番を書き出し…', act: () => openSequenceDialog(), disabled: !rdy || P.busy },
          { sep: 1 },
          { label: 'カメラビュー', key: 'テンキー0', check: P.camView, act: () => toggleCamView(), disabled: !rdy },
          { label: 'カメラをビューにロック', check: P.lock, act: () => ((P.lock = !P.lock), syncButtons()), disabled: !rdy },
          { label: 'ビューにカメラを合わせる', key: 'Ctrl+Alt+テンキー0', act: () => alignCameraToView(), disabled: !rdy },
          { label: '選択中のカメラをアクティブにする', act: () => sp && setActiveCamera(sp.id), disabled: !rdy || !sp || sp.type !== 'camera' },
          { sep: 1 },
          { label: '表示: ソリッド', check: P.mode === 'solid', act: () => setMode('solid'), disabled: !rdy },
          { label: '表示: マテリアル', check: P.mode === 'material', act: () => setMode('material'), disabled: !rdy },
          { label: '表示: レンダー', check: P.mode === 'render', act: () => setMode('render'), disabled: !rdy },
          { label: 'カメラ・ライトの表示', check: P.helpers, act: () => ((P.helpers = !P.helpers), ext.viewport.invalidate()), disabled: !rdy },
          { sep: 1 },
          { label: 'レンダー設定…', act: () => openSettingsDialog('render'), disabled: !rdy },
          { label: 'ワールド設定…', act: () => openSettingsDialog('world'), disabled: !rdy },
        ];
      },
    });
  }

  /* ============================ 17. アニメーション可能なプロパティ(Phase 8 が列挙してキーを打てる) ============================ */
  function fieldsOf(kind) {
    if (kind === 'cam') return [['lens', '焦点距離(mm)', 'float', 1, 5000], ['near', 'ニア', 'float', 0.001, 1e5], ['far', 'ファー', 'float', 0.01, 1e6], ['ortho', '平行投影の大きさ', 'float', 0.01, 1e5], ['shiftX', 'シフト X', 'float'], ['shiftY', 'シフト Y', 'float'], ['dof.dist', 'フォーカス距離', 'float', 0.05, 1e5], ['dof.fstop', 'F値', 'float', 0.4, 64]];
    return [['color', '色', 'color'], ['energy', '強さ', 'float', 0, 1e6], ['radius', '半径', 'float', 0, 1000], ['angle', '角度(サン)', 'float', 0, 30], ['spot.size', 'スポットの角度', 'float', 1, 170], ['spot.blend', 'スポットのぼかし', 'float', 0, 1], ['area.w', 'エリアの幅', 'float', 0.01, 1000], ['area.h', 'エリアの高さ', 'float', 0.01, 1000], ['shadow.bias', '影のバイアス', 'float', 0, 0.05]];
  }
  const WORLD_AP = [
    ['bg.color', '背景の色', 'color'], ['bg.top', '空の上', 'color'], ['bg.horizon', '地平線', 'color'], ['bg.bottom', '地面', 'color'], ['bg.strength', '背景画像の明るさ', 'float', 0, 1000],
    ['env.strength', '環境の強さ', 'float', 0, 1000], ['rot', '回転(°)', 'float'], ['fog.color', 'フォグの色', 'color'], ['fog.near', 'フォグ開始', 'float', 0, 1e5], ['fog.far', 'フォグ終了', 'float', 0.1, 1e5], ['fog.density', 'フォグの濃さ', 'float', 0, 5], ['ev', '露出(EV)', 'float', -10, 10],
  ];
  function registerAnimatable() {
    const mk = (id, kind, label) => ({
      id,
      owners: () => (kind === 'cam' ? cameras() : lights()).map((p) => ({ key: `${id}:${p.id}`, label: p.name })),
      list(owner) {
        const pid = +owner.split(':')[1];
        const p = ext.objects.get(pid);
        if (!p || p.type !== (kind === 'cam' ? 'camera' : 'light')) return [];
        return fieldsOf(kind).map((f) => ({ path: `${owner}/${f[0]}`, rel: f[0], label: f[1], type: f[2], group: kind === 'cam' ? 'カメラ' : 'ライト', min: f[3], max: f[4] }));
      },
      get(path) {
        const p = ext.objects.get(+path.split('/')[0].split(':')[1]);
        if (!p || !p.x) return undefined;
        return getPath(kind === 'cam' ? CAMD(p) : LIGD(p), path.split('/').slice(1).join('/'));
      },
      set(path, v) {
        const p = ext.objects.get(+path.split('/')[0].split(':')[1]);
        const rel = path.split('/').slice(1).join('/');
        const f = fieldsOf(kind).find((x) => x[0] === rel);
        if (!p || !f) return false;
        if (f[2] === 'float') v = clamp(num(v, 0), f[3] != null ? f[3] : -1e9, f[4] != null ? f[4] : 1e9);
        setPath(kind === 'cam' ? CAMD(p) : LIGD(p), rel, v);
        ext.viewport.invalidate();
        return true;
      },
    });
    ext.animatable.register(mk('cam', 'cam'));
    ext.animatable.register(mk('light', 'light'));
    ext.animatable.register({
      id: 'world',
      owners: () => [{ key: 'world', label: 'ワールド' }],
      list: (owner) => WORLD_AP.map((f) => ({ path: `${owner}/${f[0]}`, rel: f[0], label: f[1], type: f[2], group: f[0] === 'ev' ? 'レンダー' : 'ワールド', min: f[3], max: f[4] })),
      get(path) {
        const rel = path.split('/').slice(1).join('/');
        return rel === 'ev' ? R().ev : getPath(W(), rel);
      },
      set(path, v) {
        const rel = path.split('/').slice(1).join('/');
        const f = WORLD_AP.find((x) => x[0] === rel);
        if (!f) return false;
        if (f[2] === 'float') v = clamp(num(v, 0), f[3] != null ? f[3] : -1e9, f[4] != null ? f[4] : 1e9);
        if (rel === 'ev') R().ev = v;
        else setPath(W(), rel, v);
        ext.viewport.invalidate();
        return true;
      },
      match: (owner) => owner === 'world',
    });
  }

  /* ============================ 18. 公開API・保存・初期化 ============================ */
  const API = {
    version: 1,
    still: (o) => renderStill(o || {}),
    turntable: (o) => renderTurntable(o || {}),
    sequence,
    addCamera,
    addLight,
    activeCamera: () => (activeCamera() ? activeCamera().id : null),
    setActiveCamera,
    cameraView: (on) => (on == null ? P.camView : on ? enterCamView() : (exitCamView(), false)),
    lockToView: (on) => {
      if (on != null) {
        P.lock = !!on;
        syncButtons();
      }
      return P.lock;
    },
    alignCameraToView,
    mode: (m) => (m ? setMode(m) : P.mode),
    settings: (patch) => {
      const r = R();
      if (patch) {
        Object.assign(r, clone(patch));
        ext.history.commit('レンダー設定');
        ext.viewport.invalidate();
      }
      return clone(r);
    },
    world: (patch) => {
      const w = W();
      if (patch) {
        for (const k of Object.keys(patch)) w[k] = isObj(w[k]) && isObj(patch[k]) ? Object.assign(w[k], clone(patch[k])) : clone(patch[k]);
        ext.history.commit('ワールド設定');
        ext.viewport.invalidate();
      }
      return clone(w);
    },
    post: {
      list: () => clone(R().post),
      add(type, p) {
        if (!POST[type]) return null;
        const id = 'fx' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
        R().post.push({ id, type, on: true, p: Object.assign(clone(POST[type].p), p || {}) });
        ext.history.commit('ポストエフェクトを追加: ' + POST[type].label);
        ext.viewport.invalidate();
        return id;
      },
      remove(id) {
        const r = R();
        const i = r.post.findIndex((f) => f.id === id);
        if (i < 0) return false;
        r.post.splice(i, 1);
        ext.history.commit('ポストエフェクトを削除');
        ext.viewport.invalidate();
        return true;
      },
      move(id, to) {
        const r = R();
        const i = r.post.findIndex((f) => f.id === id);
        if (i < 0) return false;
        const [x] = r.post.splice(i, 1);
        r.post.splice(clamp(to, 0, r.post.length), 0, x);
        ext.history.commit('ポストエフェクトの順番');
        ext.viewport.invalidate();
        return true;
      },
      set(id, patch) {
        const fx = R().post.find((f) => f.id === id);
        if (!fx) return false;
        if (patch.on != null) fx.on = !!patch.on;
        if (patch.p) fx.p = Object.assign(postDef(fx), patch.p);
        ext.history.commit('ポストエフェクト設定');
        ext.viewport.invalidate();
        return true;
      },
      types: () => Object.keys(POST),
    },
    toCostumes, toAE,
    zip: zipStore,
    parseHDR,
    openPanel: openStillPanel,
    capabilities: () => Object.assign({}, capsOf(), limits()),
  };
  Object.assign(PT.render, API);

  function registerAll() {
    registerKinds();
    installMenus();
    registerAnimatable();
    ext.evaluate.use('constraint', lookConstraint);
    ext.viewport.onBeforeRender(onBefore);
    ext.viewport.overlay(frameOverlay);
    ext.input.key((e, k) => {
      if (!P.ready) return false;
      if (k.code === 'F12' && !k.ctrl && !k.alt && !k.shift) {
        openStillPanel();
        return true;
      }
      if (k.code === 'Numpad0') {
        if (k.ctrl && k.alt) return alignCameraToView(), true;
        if (!k.ctrl && !k.alt && !k.shift) return toggleCamView(), true;
      }
      return false;
    }, { priority: 10 });
    section('p7cam', 'カメラ', 60, (p) => p.type === 'camera', camRows);
    section('p7light', 'ライト', 60, (p) => p.type === 'light', (id) => lightRows(id).map((r) => (typeof r.label === 'function' ? Object.assign({}, r, { label: '強さ(W・サンは強さ)' }) : r)));
    section('p7world', 'ワールド', 200, null, () => worldRows());
    section('p7render', 'レンダー設定', 210, null, () => renderRows());
    ext.on('objectRemove', () => {
      setTimeout(() => {
        if (P.camView && !activeCamera()) exitCamView();
      }, 0);
    });
    ext.on('historyRestore', () => {
      syncButtons();
      ext.viewport.invalidate();
    });
    ext.serial.register('three-render', {
      version: 1,
      toJSON: () => ({ world: clone(W()), render: clone(R()) }),
      fromJSON(d) {
        if (!d) return;
        if (d.world) ext.sceneData.world = clone(d.world);
        if (d.render) ext.sceneData.render = clone(d.render);
        W();
        R();
        P.env.dirty = true;
        ext.viewport.invalidate();
      },
      clear() {
        delete ext.sceneData.world;
        delete ext.sceneData.render;
        P.env.dirty = true;
      },
    });
    ext.feature(7, {
      name: 'カメラ・ライト・レンダリング', done: true,
      note: '実装済み: カメラ(透視/平行・焦点距離・シフト・被写界深度・注視・カメラビュー・ビューにロック)、ライト(ポイント/サン/スポット・影・ソフトシャドウ)、ワールド(単色/グラデーション/画像/.hdr・環境照明・フォグ・透過背景)、レンダー設定(解像度・超解像/MSAA・サンプル数・トーンマッピング・露出・ガンマ)、表示モード(ソリッド/マテリアル/レンダー)、静止画レンダー(F12・タイル描画)、ターンテーブル、ポストエフェクト7種、連番API、コスチューム/AEへの受け渡し。近似・制限: エリアライトは点光源の近似、被写界深度は簡易ボケ、複数BSDFなどノード材質はPhase 6、動画の音はPhase 8(PaintThree.anim)連携後。',
    });
    const rows = [
      ['Numpad0', 'カメラビューの切り替え'],
      ['Ctrl+Alt+Numpad0', 'アクティブカメラをいまの視点に合わせる'],
      ['F12', '静止画をレンダー(レンダーパネル)'],
      ['追加 ▸ カメラ / ライト', 'カメラ・ポイント/サン/スポット/エリア(近似)を追加。ライトの向きは −Z 方向(ギズモ・回転で向ける)'],
      ['ライトの強さ', 'ポイント/スポット/エリア: W ÷ 40 = 光度(cd)・距離の2乗に反比例(既定 500W を高さ3mに置くと床がほどよく明るい)。サン: 強さ × π = 放射照度(強さ1で、光に正対した白い面がちょうど白)'],
      ['色の計算', '「リニアで計算して sRGB で出力」ON のとき、材質の色・テクスチャを sRGB→リニアに直して計算し、最後に sRGB へ戻します(ソリッド表示は従来どおりガンマ処理なし)'],
      ['表示モード', 'ソリッド=従来 / マテリアル=ワールドの環境光だけ(影なし) / レンダー=ライト・影・フォグ・ポストを反映'],
      ['ポストエフェクト', 'ブルーム・被写界深度・アウトライン・ビネット・色調整・ピクセル化・グレイン。上から順に適用(順番変更可)'],
      ['ターンテーブル', '選択物を縦軸で4/8/16/32方向に回して透過PNG。コスチュームへ追加できます'],
      ['保存', 'カメラ・ライトは各オブジェクトの x.cam / x.light、ワールドとレンダー設定はシーンデータ(world / render)に入ります'],
    ];
    ext.help.section('カメラ・ライト・レンダリング(Phase 7)', rows);
  }
  registerAll();

  ext.onReady(() => {
    const T = THREE_();
    injectCSS();
    P.lightsGroup = new T.Group();
    P.lightsGroup.name = 'p7-lights';
    P.lightsGroup.visible = false;
    ext.viewport.addSceneObject(P.lightsGroup);
    getDome();
    installRenderFn();
    buildButtons();
    W();
    R();
    ext.history.commit('初期状態', true);
    const cv = rend().domElement;
    cv.addEventListener('webglcontextlost', () => {
      P.rts.clear();
      P.env.dirty = true;
      P.studioEnv = null;
      P.shaders = null;
      P.caps = null;
    });
    cv.addEventListener('webglcontextrestored', () => {
      P.env.dirty = true;
      ext.viewport.invalidate();
    });
    P.ready = true;
    syncButtons();
    ext.viewport.invalidate();
  });
})(window);
