/* ======================================================================
   three-nodes.js — Phase 6: ノードエディター(3Dエディター用・新規ファイル)
   ----------------------------------------------------------------------
   ・three-editor.js の拡張API(PaintThree.ext = G0 共通基盤)だけを使って、3Dエディターにノードエディターを足す。
     three-editor.js・ほかのエディターのファイルは変更しない(index.html に <script> を1行足すだけ)。
   ・マテリアルの mat.nodes(ノードグラフ)が null/未設定なら、従来(Phase 5)のマテリアルのまま。
   ・グラフは JSON 互換: { v:1, nodes:[{id,type,x,y,props,inputs,mute,label,frame,collapsed}], links:[{from:[id,sock],to:[id,sock]}], groups:{gid:{name,nodes,links,iface}} }
   ・評価: グラフを GLSL に変換し、MeshStandardMaterial(クリアコートを使うときは MeshPhysicalMaterial)に onBeforeCompile で差し込む。
     照明・影・フォグは Three.js 標準のまま。複数のシェーダー(BSDF)の合成は「PBRパラメーターの混合」による近似。
   ・ワールド: ワールドのノードを 1024×512 の等距円筒画像に描き、PMREM で環境照明にする(ビューポートの背景・環境に反映)。
   ・ベイク: メッシュを UV 空間に描いて画像(IMG)にする。
   ・コスチューム連携: 画像の入力元「コスチューム」(ピクセルを複製・更新可)と、コスチュームエディターで描き直す往復。
   構成: 1.基本 2.GLSL ライブラリ 3.ノード定義 4.グラフ操作・変換・コンパイル 5.マテリアル(THREE)・プレビュー
        6.ワールド 7.ベイク 8.コスチューム連携 9.ノードエディターの画面 10.組み込み(ワークスペース・プロパティ欄・メニュー・保存・API)
   ====================================================================== */
(function (global) {
  'use strict';
  const PT = global.PaintThree;
  if (!PT || !PT.ext) {
    console.warn('[three-nodes] PaintThree.ext が見つかりません(three-editor.js より後に読み込んでください)');
    return;
  }
  const ext = PT.ext;

  /* ============================ 1. 基本 ============================ */
  const NODE_LIMIT = 500; // 1つのグラフ(グループの中も含めた1ツリー)のノード上限
  const TEX_LIMIT = 8; // 1マテリアルで使える画像テクスチャ(サンプラー)の数。影用に16ユニットのうち8を確保
  const POOL_MAX = 96; // 定数のプール(uniform)の数。超えた分は数値を直接埋め込む
  const GROUP_DEPTH = 12;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const num = (v, d) => (isFinite(+v) && v !== '' && v !== null ? +v : d || 0);
  const hexOk = (h) => /^#[0-9a-f]{6}$/i.test(String(h));
  function hexToRgb(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    if (!m) return [0, 0, 0];
    const n = parseInt(m[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  const rgbToHex = (c) => '#' + c.map((x) => Math.round(clamp(x, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
  const fl = (x) => {
    x = +x;
    if (!isFinite(x)) x = 0;
    let s = String(Math.round(x * 1e6) / 1e6);
    if (/e/i.test(s)) s = x.toFixed(6);
    if (!/[.]/.test(s)) s += '.0';
    return x < 0 ? '(' + s + ')' : s;
  };
  const hash32 = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36);
  };

  // ソケットの型(float / vector / color / shader)
  const TY = {
    float: { gl: 'float', col: '#a3a3a3', label: '数値' },
    vector: { gl: 'vec3', col: '#7b7bdc', label: 'ベクトル' },
    color: { gl: 'vec3', col: '#dcc82e', label: '色' },
    shader: { gl: 'NS', col: '#4dbd6c', label: 'シェーダー' },
  };

  /* ============================ 2. GLSL ライブラリ ============================ */
  // シェーダー値 NS: ベースカラー・金属・粗さ・発光・アルファ・法線・クリアコート・トゥーンをまとめた構造体(複数のBSDFは、この値の混合で合成する)
  function glslLib(mode, nTex, nPool) {
    const vars =
      mode === 'world'
        ? `#define N_WORLD
vec3 nDir; vec2 nUv; vec3 nPosW; vec3 nPosO; vec3 nNrmW; vec3 nObjW;`
        : `varying vec2 nUv; varying vec3 nPosW; varying vec3 nPosO; varying vec3 nNrmW; varying vec3 nObjW;`;
    let samplers = '';
    for (let i = 0; i < nTex; i++) samplers += `uniform sampler2D nTex${i};\n`;
    return `${vars}
${samplers}uniform vec4 nC[${Math.max(1, nPool)}];
struct NS { vec3 col; float metal; float rough; vec3 emit; float alpha; vec3 nrm; float cc; float ccr; float toon; float tlv; };
float n_fd() {
#ifdef N_BAKE
  return 1.0;
#else
  return gl_FrontFacing ? 1.0 : -1.0;
#endif
}
vec3 n_V() {
#ifdef N_WORLD
  return nDir;
#elif defined(N_BAKE)
  return normalize(nNrmW);
#else
  return normalize(cameraPosition - nPosW);
#endif
}
vec3 n_geoN() {
#ifdef N_WORLD
  return nDir;
#else
  return normalize(nNrmW) * n_fd();
#endif
}
vec3 n_envdir() {
#ifdef N_WORLD
  return nDir;
#else
  return reflect(-n_V(), n_geoN());
#endif
}
float n_lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float n_avg(vec3 c) { return (c.x + c.y + c.z) / 3.0; }
NS ns_new() { NS s; s.col = vec3(0.0); s.metal = 0.0; s.rough = 0.5; s.emit = vec3(0.0); s.alpha = 1.0; s.nrm = n_geoN(); s.cc = 0.0; s.ccr = 0.03; s.toon = 0.0; s.tlv = 4.0; return s; }
NS ns_principled(vec3 base, float metal, float rough, vec3 emit, float estr, float alpha, vec3 nrm, float cc, float ccr) {
  NS s = ns_new(); s.col = base; s.metal = metal; s.rough = rough; s.emit = emit * estr; s.alpha = alpha; s.nrm = nrm; s.cc = cc; s.ccr = ccr; return s;
}
NS ns_diffuse(vec3 col, vec3 nrm) { NS s = ns_new(); s.col = col; s.rough = 1.0; s.nrm = nrm; return s; }
NS ns_glossy(vec3 col, float rough, vec3 nrm) { NS s = ns_new(); s.col = col; s.metal = 1.0; s.rough = rough; s.nrm = nrm; return s; }
NS ns_emission(vec3 col, float str) { NS s = ns_new(); s.rough = 1.0; s.emit = col * str; return s; }
NS ns_transparent() { NS s = ns_new(); s.alpha = 0.0; return s; }
NS ns_toon(vec3 col, float lv, vec3 nrm) { NS s = ns_new(); s.col = col; s.rough = 1.0; s.nrm = nrm; s.toon = 1.0; s.tlv = lv; return s; }
NS ns_mix(NS a, NS b, float f) {
  f = clamp(f, 0.0, 1.0); NS s;
  s.col = mix(a.col, b.col, f); s.metal = mix(a.metal, b.metal, f); s.rough = mix(a.rough, b.rough, f); s.emit = mix(a.emit, b.emit, f);
  s.alpha = mix(a.alpha, b.alpha, f); s.nrm = normalize(mix(a.nrm, b.nrm, f) + vec3(1e-6)); s.cc = mix(a.cc, b.cc, f); s.ccr = mix(a.ccr, b.ccr, f);
  s.toon = mix(a.toon, b.toon, f); s.tlv = mix(a.tlv, b.tlv, f); return s;
}
NS ns_add(NS a, NS b) {
  NS s; s.col = min(a.col + b.col, vec3(1.0)); s.metal = 0.5 * (a.metal + b.metal); s.rough = 0.5 * (a.rough + b.rough); s.emit = a.emit + b.emit;
  s.alpha = max(a.alpha, b.alpha); s.nrm = normalize(a.nrm + b.nrm + vec3(1e-6)); s.cc = max(a.cc, b.cc); s.ccr = 0.5 * (a.ccr + b.ccr);
  s.toon = max(a.toon, b.toon); s.tlv = max(a.tlv, b.tlv); return s;
}
float n_hash31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 n_hash33(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453); }
float n_vnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(n_hash31(i), n_hash31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(n_hash31(i + vec3(0.0, 1.0, 0.0)), n_hash31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y);
  float b = mix(mix(n_hash31(i + vec3(0.0, 0.0, 1.0)), n_hash31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(n_hash31(i + vec3(0.0, 1.0, 1.0)), n_hash31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y);
  return mix(a, b, f.z);
}
float n_fbm(vec3 p, float detail, float rough) {
  float s = 0.0; float a = 1.0; float t = 0.0;
  for (int i = 0; i < 10; i++) { if (float(i) > detail) break; s += a * n_vnoise(p); t += a; a *= rough; p *= 2.0; }
  return s / max(t, 1e-5);
}
void n_voro(vec3 x, float rnd, out float d, out vec3 col, out vec3 pos) {
  vec3 p = floor(x); vec3 f = fract(x); float best = 8.0; vec3 bp = vec3(0.0); vec3 bc = vec3(0.0);
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)); vec3 o = n_hash33(p + g) * rnd + vec3(0.5) * (1.0 - rnd); vec3 r = g + o - f; float dd = dot(r, r);
    if (dd < best) { best = dd; bp = p + g + o; bc = n_hash33(p + g + vec3(7.3)); }
  }
  d = sqrt(best); col = bc; pos = bp;
}
void n_brick(vec3 p, vec3 c1, vec3 c2, vec3 cm, float scale, float mortar, float bias, float bw, float bh, float offs, float offsF, out vec3 col, out float fac) {
  p *= scale; float row = floor(p.y / bh); float k = mod(row, max(offsF, 1.0));
  float shift = (k > 0.5 || offsF < 1.5) ? offs : 0.0; float x = p.x / bw + shift;
  float cell = floor(x); float u = fract(x); float v = fract(p.y / bh);
  float ex = min(u, 1.0 - u) * bw; float ey = min(v, 1.0 - v) * bh;
  float edge = min(ex, ey); float m = smoothstep(mortar * 0.5, mortar * 0.5 + 0.002, edge);
  float h = clamp(n_hash31(vec3(cell, row, 3.7)) + bias, 0.0, 1.0);
  col = mix(cm, mix(c1, c2, h), m); fac = m;
}
float n_checker(vec3 p, float scale) { p = p * scale; return mod(floor(p.x) + floor(p.y) + floor(p.z), 2.0) < 0.5 ? 1.0 : 0.0; }
vec3 n_rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g)); vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y); float e = 1e-10; return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}
vec3 n_hsv2rgb(vec3 c) { vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }
vec3 n_rot(vec3 v, vec3 deg) {
  vec3 a = radians(deg); float cx = cos(a.x); float sx = sin(a.x); float cy = cos(a.y); float sy = sin(a.y); float cz = cos(a.z); float sz = sin(a.z);
  v = vec3(v.x, cx * v.y - sx * v.z, sx * v.y + cx * v.z); v = vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z); return vec3(cz * v.x - sz * v.y, sz * v.x + cz * v.y, v.z);
}
vec3 n_unrot(vec3 v, vec3 deg) {
  vec3 a = radians(deg); float cx = cos(a.x); float sx = sin(a.x); float cy = cos(a.y); float sy = sin(a.y); float cz = cos(a.z); float sz = sin(a.z);
  v = vec3(cz * v.x + sz * v.y, -sz * v.x + cz * v.y, v.z); v = vec3(cy * v.x - sy * v.z, v.y, sy * v.x + cy * v.z); return vec3(v.x, cx * v.y + sx * v.z, -sx * v.y + cx * v.z);
}
vec3 n_rotaxis(vec3 v, vec3 c, vec3 axis, float ang) {
  vec3 k = normalize(axis + vec3(1e-6, 0.0, 0.0)); vec3 p = v - c; float co = cos(ang); float si = sin(ang);
  return c + p * co + cross(k, p) * si + k * dot(k, p) * (1.0 - co);
}
// 注意: Three.js のシェーダーは r0〜r6・v0〜v6・m0〜m6 などを #define している(環境マップ使用時)。同じ名前の変数は使わない
// 法線マップ(Three.js の perturbNormal2Arb と同じ計算。ワールド空間)
vec3 n_nmap(vec3 N, vec3 c, float str, vec2 uv) {
  vec3 mapN = c * 2.0 - 1.0; mapN.xy *= str;
  vec3 q0 = dFdx(nPosW); vec3 q1 = dFdy(nPosW); vec2 st0 = dFdx(uv); vec2 st1 = dFdy(uv);
  vec3 q1perp = cross(q1, N); vec3 q0perp = cross(N, q0);
  vec3 T = q1perp * st0.x + q0perp * st1.x; vec3 B = q1perp * st0.y + q0perp * st1.y;
  float det = max(dot(T, T), dot(B, B)); float sc = (det == 0.0) ? 0.0 : n_fd() * inversesqrt(det);
  return normalize(T * (mapN.x * sc) + B * (mapN.y * sc) + N * mapN.z);
}
vec3 n_bump(float h, float str, float dist, vec3 N) {
  vec3 dpx = dFdx(nPosW); vec3 dpy = dFdy(nPosW); float dhx = dFdx(h); float dhy = dFdy(h);
  vec3 bp1 = cross(dpy, N); vec3 bp2 = cross(N, dpx); float det = dot(dpx, bp1);
  vec3 grad = sign(det) * (dhx * bp1 + dhy * bp2);
  return normalize(abs(det) * N - str * dist * grad + vec3(1e-7));
}
float n_fresnel(float ior, vec3 N) {
  ior = max(ior, 1.0001); float f0 = (ior - 1.0) / (ior + 1.0); f0 *= f0;
  return f0 + (1.0 - f0) * pow(1.0 - clamp(abs(dot(N, n_V())), 0.0, 1.0), 5.0);
}
vec2 n_equi(vec3 d) { d = normalize(d); return vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); }
`;
}

  /* ============================ 3. ノード定義 ============================ */
  // 各ノード: { type, label, cat, ins:[{k,l,t,d,min,max,step,hide}], outs:[{k,l,t}], props:[{k,l,t,d,opts,min,max,step}], gen(c), trees? }
  //   gen(c) の c: c.in(k)(入力の式) c.pv(k)(プロパティの値) c.num(k)/c.col(k)(プロパティを定数プールへ) c.set(k,式)(出力を宣言) c.line(文) c.v(名前)(この節点だけの変数名)
  //   入力の d: 数値 / [x,y,z] / '#rrggbb' / { g:'GLSLの式' }(接続がないときの既定の式・編集不可)
  const NODES = {};
  const CATS = [
    ['input', '入力'], ['shader', 'シェーダー'], ['texture', 'テクスチャ'], ['color', '色'], ['vector', 'ベクトル'],
    ['converter', 'コンバーター'], ['world', 'ワールド'], ['layout', 'レイアウト'], ['group', 'グループ'],
  ];
  const I = (k, l, t, d, o) => Object.assign({ k, l, t, d }, o || {});
  const OUT = (k, l, t) => ({ k, l, t });
  const PE = (k, l, opts, d) => ({ k, l, t: 'enum', opts, d: d == null ? opts[0][0] : d });
  const PN = (k, l, d, o) => Object.assign({ k, l, t: 'num', d }, o || {});
  const PB = (k, l, d) => ({ k, l, t: 'bool', d: !!d });
  const PC = (k, l, d) => ({ k, l, t: 'color', d });
  function def(type, label, cat, ins, outs, props, gen, extra) {
    NODES[type] = Object.assign({ type, label, cat, ins: ins || [], outs: outs || [], props: props || [], gen: gen || null }, extra || {});
  }
  const UVG = { g: 'vec3(nUv,0.0)' };
  const NG = { g: 'n_geoN()' };
  const fnOf = (a, b) => `${a}(${b})`;

  /* ---- 入力 ---- */
  def('texcoord', 'テクスチャ座標', 'input', [], [OUT('uv', 'UV', 'vector'), OUT('obj', 'オブジェクト', 'vector'), OUT('world', 'ワールド', 'vector'), OUT('normal', '法線', 'vector'), OUT('view', '視線', 'vector'), OUT('reflect', '反射', 'vector')], [], (c) => {
    const w = c.mode === 'world';
    c.set('uv', 'vec3(nUv,0.0)');
    c.set('obj', w ? 'nDir' : 'nPosO');
    c.set('world', w ? 'nDir' : 'nPosW');
    c.set('normal', 'n_geoN()');
    c.set('view', 'n_V()');
    c.set('reflect', 'n_envdir()');
  });
  def('geometry', 'ジオメトリ情報', 'input', [], [OUT('pos', '位置', 'vector'), OUT('normal', '法線', 'vector'), OUT('incoming', '入射', 'vector'), OUT('back', '裏面', 'float')], [], (c) => {
    c.set('pos', c.mode === 'world' ? 'nDir' : 'nPosW');
    c.set('normal', 'n_geoN()');
    c.set('incoming', '(-n_V())');
    c.set('back', 'n_fd() > 0.0 ? 0.0 : 1.0');
  });
  def('value', '値', 'input', [], [OUT('value', '値', 'float')], [PN('v', '値', 0.5, { step: 0.05 })], (c) => c.set('value', c.num('v')));
  def('rgb', 'RGB', 'input', [], [OUT('color', '色', 'color')], [PC('c', '色', '#cccccc')], (c) => c.set('color', c.col('c')));
  def('fresnel', 'フレネル', 'input', [I('ior', 'IOR', 'float', 1.45, { min: 1, max: 4, step: 0.05 }), I('normal', 'ノーマル', 'vector', NG, { hide: 1 })], [OUT('fac', 'ファクター', 'float')], [], (c) =>
    c.set('fac', `n_fresnel(${c.in('ior')}, ${c.in('normal')})`));
  def('layerweight', 'レイヤーの重み', 'input', [I('blend', 'ブレンド', 'float', 0.5, { min: 0, max: 0.99, step: 0.05 }), I('normal', 'ノーマル', 'vector', NG, { hide: 1 })], [OUT('fresnel', 'フレネル', 'float'), OUT('facing', '正対', 'float')], [], (c) => {
    const b = c.v('b');
    c.line(`float ${b} = clamp(${c.in('blend')}, 0.0, 0.9999);`);
    c.set('fresnel', `n_fresnel(1.0 / max(1.0 - ${b}, 1e-4), ${c.in('normal')})`);
    c.set('facing', `pow(1.0 - clamp(abs(dot(${c.in('normal')}, n_V())), 0.0, 1.0), (${b} < 0.5) ? 2.0 * ${b} : 0.5 / max(1.0 - ${b}, 1e-4))`);
  });
  def('objinfo', 'オブジェクト情報', 'input', [], [OUT('loc', '位置', 'vector'), OUT('rnd', 'ランダム', 'float')], [], (c) => {
    c.set('loc', 'nObjW');
    c.set('rnd', 'n_hash31(nObjW)');
  });

  /* ---- シェーダー ---- */
  def('principled', 'プリンシプルBSDF', 'shader', [
    I('base', 'ベースカラー', 'color', '#b4b4b4'), I('metal', 'メタリック', 'float', 0, { min: 0, max: 1, step: 0.05 }), I('rough', '粗さ', 'float', 0.5, { min: 0, max: 1, step: 0.05 }),
    I('emit', '発光', 'color', '#000000'), I('estr', '発光の強さ', 'float', 1, { min: 0, max: 100, step: 0.1 }), I('alpha', 'アルファ', 'float', 1, { min: 0, max: 1, step: 0.05 }),
    I('normal', 'ノーマル', 'vector', NG, { hide: 1 }), I('cc', 'クリアコート', 'float', 0, { min: 0, max: 1, step: 0.05 }), I('ccr', 'クリアコートの粗さ', 'float', 0.03, { min: 0, max: 1, step: 0.05 }),
  ], [OUT('bsdf', 'BSDF', 'shader')], [], (c) => {
    if (c.linked('normal')) c.flag('needNrm');
    if (c.linked('cc') || +c.raw('cc') > 0) c.flag('cc');
    if (c.linked('alpha') || +c.raw('alpha') < 1) c.flag('alpha');
    c.set('bsdf', `ns_principled(${c.in('base')}, ${c.in('metal')}, ${c.in('rough')}, ${c.in('emit')}, ${c.in('estr')}, ${c.in('alpha')}, ${c.in('normal')}, ${c.in('cc')}, ${c.in('ccr')})`);
  }, { trees: ['shader'] });
  def('diffuse', '拡散BSDF', 'shader', [I('color', '色', 'color', '#cccccc'), I('normal', 'ノーマル', 'vector', NG, { hide: 1 })], [OUT('bsdf', 'BSDF', 'shader')], [], (c) => {
    if (c.linked('normal')) c.flag('needNrm');
    c.set('bsdf', `ns_diffuse(${c.in('color')}, ${c.in('normal')})`);
  }, { trees: ['shader'] });
  def('glossy', '光沢BSDF', 'shader', [I('color', '色', 'color', '#ffffff'), I('rough', '粗さ', 'float', 0.2, { min: 0, max: 1, step: 0.05 }), I('normal', 'ノーマル', 'vector', NG, { hide: 1 })], [OUT('bsdf', 'BSDF', 'shader')], [], (c) => {
    if (c.linked('normal')) c.flag('needNrm');
    c.set('bsdf', `ns_glossy(${c.in('color')}, ${c.in('rough')}, ${c.in('normal')})`);
  }, { trees: ['shader'] });
  def('emission', '放射', 'shader', [I('color', '色', 'color', '#ffffff'), I('str', '強さ', 'float', 1, { min: 0, max: 100, step: 0.1 })], [OUT('emission', '放射', 'shader')], [], (c) =>
    c.set('emission', `ns_emission(${c.in('color')}, ${c.in('str')})`), { trees: ['shader'] });
  def('transparent', '透過', 'shader', [I('color', '色', 'color', '#ffffff')], [OUT('bsdf', 'BSDF', 'shader')], [], (c) => {
    c.flag('alpha');
    c.set('bsdf', 'ns_transparent()');
  }, { trees: ['shader'] });
  def('toon', 'トゥーンBSDF', 'shader', [I('color', '色', 'color', '#cccccc'), I('levels', '段数', 'float', 4, { min: 2, max: 8, step: 1 }), I('normal', 'ノーマル', 'vector', NG, { hide: 1 })], [OUT('bsdf', 'BSDF', 'shader')], [], (c) => {
    c.flag('toon');
    if (c.linked('normal')) c.flag('needNrm');
    c.set('bsdf', `ns_toon(${c.in('color')}, clamp(${c.in('levels')}, 2.0, 8.0), ${c.in('normal')})`);
  }, { trees: ['shader'] });
  def('mixshader', 'ミックスシェーダー', 'shader', [I('fac', 'ファクター', 'float', 0.5, { min: 0, max: 1, step: 0.05 }), I('a', 'シェーダー', 'shader', null), I('b', 'シェーダー', 'shader', null)], [OUT('shader', 'シェーダー', 'shader')], [], (c) =>
    c.set('shader', `ns_mix(${c.in('a')}, ${c.in('b')}, ${c.in('fac')})`));
  def('addshader', '加算シェーダー', 'shader', [I('a', 'シェーダー', 'shader', null), I('b', 'シェーダー', 'shader', null)], [OUT('shader', 'シェーダー', 'shader')], [], (c) =>
    c.set('shader', `ns_add(${c.in('a')}, ${c.in('b')})`));
  def('output', 'マテリアル出力', 'shader', [I('surface', 'サーフェス', 'shader', null)], [], [], null, { kind: 'output', trees: ['shader'], single: true });

  /* ---- ワールド ---- */
  def('background', '背景', 'world', [I('color', '色', 'color', '#8a9bb4'), I('str', '強さ', 'float', 1, { min: 0, max: 100, step: 0.1 })], [OUT('bg', '背景', 'shader')], [], (c) =>
    c.set('bg', `ns_emission(${c.in('color')}, ${c.in('str')})`), { trees: ['world'] });
  def('envtex', '環境テクスチャ', 'world', [I('vec', 'ベクトル', 'vector', { g: 'n_envdir()' }, { hide: 1 })], [OUT('color', '色', 'color')], [{ k: 'img', l: '画像(等距円筒)', t: 'img', d: null }, PE('interp', '補間', [['linear', 'リニア'], ['closest', 'クローズ']])], (c) => {
    const im = c.image();
    const s = im ? c.tex(im.id, 'repeat', c.pv('interp')) : null;
    c.set('color', s ? `texture2D(${s}, n_equi(${c.in('vec')})).rgb` : 'vec3(0.8, 0.0, 0.8)');
  });
  def('worldout', 'ワールド出力', 'world', [I('surface', 'サーフェス', 'shader', null)], [], [], null, { kind: 'output', trees: ['world'], single: true });

  /* ---- テクスチャ ---- */
  def('image', '画像テクスチャ', 'texture', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 })], [OUT('color', '色', 'color'), OUT('alpha', 'アルファ', 'float')],
    [{ k: 'img', l: '画像', t: 'img', d: null }, PE('interp', '補間', [['linear', 'リニア'], ['closest', 'クローズ']]), PE('ext', '拡張', [['repeat', '繰り返し'], ['clamp', 'クランプ'], ['mirror', 'ミラー']])],
    (c) => {
      const im = c.image();
      const s = im ? c.tex(im.id, c.pv('ext'), c.pv('interp')) : null;
      if (!s) {
        c.set('color', 'vec3(0.8, 0.0, 0.8)');
        c.set('alpha', '1.0');
        return;
      }
      const t = c.v('t');
      c.line(`vec4 ${t} = texture2D(${s}, (${c.in('vec')}).xy);`);
      c.set('color', `${t}.rgb`);
      c.set('alpha', `${t}.a`);
    });
  def('checker', 'チェッカーテクスチャ', 'texture', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 }), I('c1', '色1', 'color', '#cccccc'), I('c2', '色2', 'color', '#333333'), I('scale', 'スケール', 'float', 5, { step: 0.5 })], [OUT('color', '色', 'color'), OUT('fac', 'ファクター', 'float')], [], (c) => {
    const f = c.v('f');
    c.line(`float ${f} = n_checker(${c.in('vec')}, ${c.in('scale')});`);
    c.set('color', `mix(${c.in('c2')}, ${c.in('c1')}, ${f})`);
    c.set('fac', f);
  });
  def('gradient', 'グラデーションテクスチャ', 'texture', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 })], [OUT('color', '色', 'color'), OUT('fac', 'ファクター', 'float')],
    [PE('type', 'タイプ', [['linear', 'リニア'], ['quadratic', '2次'], ['easing', 'イージング'], ['diagonal', '斜め'], ['radial', '放射'], ['qsphere', '2次球'], ['sphere', '球']])], (c) => {
      const p = c.in('vec');
      const f = c.v('f');
      const E = {
        linear: `clamp((${p}).x, 0.0, 1.0)`, quadratic: `pow(clamp((${p}).x, 0.0, 1.0), 2.0)`, easing: `smoothstep(0.0, 1.0, (${p}).x)`, diagonal: `clamp(((${p}).x + (${p}).y) * 0.5, 0.0, 1.0)`,
        radial: `atan((${p}).y - 0.5, (${p}).x - 0.5) * 0.15915494 + 0.5`, qsphere: `pow(max(1.0 - length(${p}), 0.0), 2.0)`, sphere: `max(1.0 - length(${p}), 0.0)`,
      };
      c.line(`float ${f} = ${E[c.pv('type')] || E.linear};`);
      c.set('color', `vec3(${f})`);
      c.set('fac', f);
    });
  def('noise', 'ノイズテクスチャ', 'texture', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 }), I('scale', 'スケール', 'float', 5, { step: 0.5 }), I('detail', 'ディテール', 'float', 2, { min: 0, max: 9, step: 1 }), I('rough', '粗さ', 'float', 0.5, { min: 0, max: 1, step: 0.05 }), I('dist', '歪み', 'float', 0, { step: 0.1 })],
    [OUT('fac', 'ファクター', 'float'), OUT('color', '色', 'color')], [], (c) => {
      const p = c.v('p');
      const d = c.in('detail');
      const r = c.in('rough');
      c.line(`vec3 ${p} = ${c.in('vec')} * ${c.in('scale')};`);
      c.line(`${p} += ${c.in('dist')} * vec3(n_vnoise(${p} + vec3(11.1)), n_vnoise(${p} + vec3(23.7)), n_vnoise(${p} + vec3(37.3)));`);
      const f = c.v('f');
      c.line(`float ${f} = n_fbm(${p}, ${d}, ${r});`);
      c.set('fac', f);
      c.set('color', `vec3(${f}, n_fbm(${p} + vec3(31.7, 17.3, 5.9), ${d}, ${r}), n_fbm(${p} + vec3(61.1, 43.9, 29.5), ${d}, ${r}))`);
    });
  def('voronoi', 'ボロノイテクスチャ', 'texture', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 }), I('scale', 'スケール', 'float', 5, { step: 0.5 }), I('rnd', 'ランダムさ', 'float', 1, { min: 0, max: 1, step: 0.05 })],
    [OUT('dist', '距離', 'float'), OUT('color', '色', 'color'), OUT('pos', '位置', 'vector')], [], (c) => {
      const t = c.v('t');
      c.line(`float ${t}d; vec3 ${t}c; vec3 ${t}p;`);
      c.line(`n_voro(${c.in('vec')} * ${c.in('scale')}, clamp(${c.in('rnd')}, 0.0, 1.0), ${t}d, ${t}c, ${t}p);`);
      c.set('dist', `${t}d`);
      c.set('color', `${t}c`);
      c.set('pos', `${t}p`);
    });
  def('brick', 'レンガテクスチャ', 'texture', [
    I('vec', 'ベクトル', 'vector', UVG, { hide: 1 }), I('c1', '色1', 'color', '#a8452f'), I('c2', '色2', 'color', '#7a2f20'), I('cm', '目地の色', 'color', '#cccccc'), I('scale', 'スケール', 'float', 5, { step: 0.5 }),
    I('mortar', '目地の幅', 'float', 0.02, { min: 0, max: 1, step: 0.01 }), I('bias', 'バイアス', 'float', 0, { min: -1, max: 1, step: 0.05 }), I('bw', 'レンガの幅', 'float', 0.5, { min: 0.01, max: 100, step: 0.05 }), I('bh', '段の高さ', 'float', 0.25, { min: 0.01, max: 100, step: 0.05 }),
    I('offs', 'ずらし', 'float', 0.5, { min: 0, max: 1, step: 0.05 }), I('offsf', 'ずらす頻度', 'float', 2, { min: 1, max: 99, step: 1 }),
  ], [OUT('color', '色', 'color'), OUT('fac', 'ファクター', 'float')], [], (c) => {
    const t = c.v('t');
    c.line(`vec3 ${t}c; float ${t}f;`);
    c.line(`n_brick(${c.in('vec')}, ${c.in('c1')}, ${c.in('c2')}, ${c.in('cm')}, ${c.in('scale')}, ${c.in('mortar')}, ${c.in('bias')}, max(${c.in('bw')}, 0.01), max(${c.in('bh')}, 0.01), ${c.in('offs')}, ${c.in('offsf')}, ${t}c, ${t}f);`);
    c.set('color', `${t}c`);
    c.set('fac', `${t}f`);
  });
  def('wave', '波テクスチャ', 'texture', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 }), I('scale', 'スケール', 'float', 5, { step: 0.5 }), I('dist', '歪み', 'float', 0, { step: 0.1 }), I('phase', '位相', 'float', 0, { step: 0.1 })], [OUT('color', '色', 'color'), OUT('fac', 'ファクター', 'float')],
    [PE('type', 'タイプ', [['bands', 'バンド'], ['rings', 'リング']]), PE('dir', '方向', [['x', 'X'], ['y', 'Y'], ['z', 'Z'], ['diag', '斜め']]), PE('profile', 'プロファイル', [['sine', 'サイン'], ['saw', 'ノコギリ'], ['tri', '三角']])], (c) => {
      const p = c.in('vec');
      const w = c.v('w');
      const base = c.pv('type') === 'rings' ? `length(${p})` : { x: `(${p}).x`, y: `(${p}).y`, z: `(${p}).z`, diag: `((${p}).x + (${p}).y + (${p}).z) / 3.0` }[c.pv('dir')] || `(${p}).x`;
      c.line(`float ${w} = ${base} * ${c.in('scale')} + ${c.in('phase')} + ${c.in('dist')} * (n_vnoise(${p} * ${c.in('scale')}) - 0.5) * 8.0;`);
      const f = c.v('f');
      const P = { sine: `0.5 + 0.5 * sin(${w} * 6.2831853 - 1.5707963)`, saw: `fract(${w})`, tri: `abs(fract(${w}) * 2.0 - 1.0)` };
      c.line(`float ${f} = ${P[c.pv('profile')] || P.sine};`);
      c.set('fac', f);
      c.set('color', `vec3(${f})`);
    });

  /* ---- 色 ---- */
  const BLEND = [['mix', '混ぜる'], ['multiply', '乗算'], ['add', '加算'], ['sub', '減算'], ['screen', 'スクリーン'], ['overlay', 'オーバーレイ'], ['diff', '差の絶対値'], ['dark', '比較(暗)'], ['light', '比較(明)']];
  def('mixcolor', 'ミックス(色)', 'color', [I('fac', 'ファクター', 'float', 0.5, { min: 0, max: 1, step: 0.05 }), I('a', '色1', 'color', '#808080'), I('b', '色2', 'color', '#808080')], [OUT('color', '結果', 'color')], [PE('blend', 'ブレンド', BLEND), PB('clamp', 'クランプ', false)], (c) => {
    const a = c.in('a');
    const b = c.in('b');
    const R = {
      mix: b, multiply: `${a} * ${b}`, add: `${a} + ${b}`, sub: `${a} - ${b}`, screen: `vec3(1.0) - (vec3(1.0) - ${a}) * (vec3(1.0) - ${b})`,
      overlay: `mix(2.0 * ${a} * ${b}, vec3(1.0) - 2.0 * (vec3(1.0) - ${a}) * (vec3(1.0) - ${b}), step(vec3(0.5), ${a}))`, diff: `abs(${a} - ${b})`, dark: `min(${a}, ${b})`, light: `max(${a}, ${b})`,
    };
    let e = `mix(${a}, ${R[c.pv('blend')] || R.mix}, clamp(${c.in('fac')}, 0.0, 1.0))`;
    if (c.pv('clamp')) e = `clamp(${e}, 0.0, 1.0)`;
    c.set('color', e);
  });
  def('ramp', 'カラーランプ', 'color', [I('fac', 'ファクター', 'float', 0.5, { min: 0, max: 1, step: 0.05 })], [OUT('color', '色', 'color'), OUT('alpha', 'アルファ', 'float')],
    [{ k: 'ramp', l: 'ランプ', t: 'ramp', d: { stops: [[0, '#000000'], [1, '#ffffff']] } }, PE('interp', '補間', [['linear', 'リニア'], ['ease', 'イーズ'], ['constant', '一定']])], (c) => {
      let st = ((c.pv('ramp') || {}).stops || []).filter((s) => s && isNum(+s[0]) && hexOk(s[1])).map((s) => [+s[0], s[1]]);
      if (!st.length) st = [[0, '#000000'], [1, '#ffffff']];
      st.sort((p, q) => p[0] - q[0]);
      st = st.slice(0, 8);
      const idx = st.map((s) => c.cst4([...hexToRgb(s[1]), s[0]]));
      const f = c.v('f');
      const col = c.v('c');
      c.line(`float ${f} = ${c.in('fac')};`);
      c.line(`vec3 ${col} = (${idx[0]}).xyz;`);
      const mode = c.pv('interp');
      for (let i = 1; i < st.length; i++) {
        const a = idx[i - 1];
        const b = idx[i];
        if (mode === 'constant') c.line(`if (${f} >= (${b}).w) ${col} = (${b}).xyz;`);
        else {
          const t = `clamp((${f} - (${a}).w) / max((${b}).w - (${a}).w, 1e-5), 0.0, 1.0)`;
          c.line(`if (${f} >= (${a}).w) ${col} = mix((${a}).xyz, (${b}).xyz, ${mode === 'ease' ? `smoothstep(0.0, 1.0, ${t})` : t});`);
        }
      }
      c.set('color', col);
      c.set('alpha', '1.0');
    });
  def('bricon', '明るさ/コントラスト', 'color', [I('color', '色', 'color', '#808080'), I('bright', '明るさ', 'float', 0, { step: 0.05 }), I('contrast', 'コントラスト', 'float', 0, { step: 0.05 })], [OUT('color', '色', 'color')], [], (c) =>
    c.set('color', `max(${c.in('color')} * (1.0 + ${c.in('contrast')}) + vec3(${c.in('bright')} - ${c.in('contrast')} * 0.5), vec3(0.0))`));
  def('hsv', '色相/彩度/明度', 'color', [I('hue', '色相', 'float', 0.5, { min: 0, max: 1, step: 0.01 }), I('sat', '彩度', 'float', 1, { min: 0, max: 2, step: 0.05 }), I('val', '明度', 'float', 1, { min: 0, max: 2, step: 0.05 }), I('fac', 'ファクター', 'float', 1, { min: 0, max: 1, step: 0.05 }), I('color', '色', 'color', '#808080')], [OUT('color', '色', 'color')], [], (c) => {
    const h = c.v('h');
    c.line(`vec3 ${h} = n_rgb2hsv(${c.in('color')}); ${h}.x = fract(${h}.x + ${c.in('hue')} - 0.5); ${h}.y = clamp(${h}.y * ${c.in('sat')}, 0.0, 1.0); ${h}.z *= ${c.in('val')};`);
    c.set('color', `mix(${c.in('color')}, n_hsv2rgb(${h}), clamp(${c.in('fac')}, 0.0, 1.0))`);
  });
  def('gamma', 'ガンマ', 'color', [I('color', '色', 'color', '#808080'), I('gamma', 'ガンマ', 'float', 1, { min: 0.01, max: 10, step: 0.05 })], [OUT('color', '色', 'color')], [], (c) =>
    c.set('color', `pow(max(${c.in('color')}, vec3(0.0)), vec3(max(${c.in('gamma')}, 0.001)))`));
  def('invert', '反転', 'color', [I('fac', 'ファクター', 'float', 1, { min: 0, max: 1, step: 0.05 }), I('color', '色', 'color', '#000000')], [OUT('color', '色', 'color')], [], (c) =>
    c.set('color', `mix(${c.in('color')}, vec3(1.0) - ${c.in('color')}, clamp(${c.in('fac')}, 0.0, 1.0))`));
  def('rgbbw', 'RGB→BW', 'color', [I('color', '色', 'color', '#808080')], [OUT('val', '値', 'float')], [], (c) => c.set('val', `n_lum(${c.in('color')})`));
  def('blackbody', 'ブラックボディ', 'color', [I('temp', '温度(K)', 'float', 6500, { min: 1000, max: 40000, step: 100 })], [OUT('color', '色', 'color')], [], (c) => {
    const t = c.v('t');
    c.line(`float ${t} = clamp(${c.in('temp')}, 1000.0, 40000.0) / 100.0;`);
    c.set('color', `vec3(${t} <= 66.0 ? 1.0 : clamp(1.292936 * pow(${t} - 60.0, -0.1332047), 0.0, 1.0), ${t} <= 66.0 ? clamp(0.390081 * log(${t}) - 0.631841, 0.0, 1.0) : clamp(1.129891 * pow(${t} - 60.0, -0.0755148), 0.0, 1.0), ${t} >= 66.0 ? 1.0 : (${t} <= 19.0 ? 0.0 : clamp(0.543207 * log(${t} - 10.0) - 1.196254, 0.0, 1.0)))`);
  });

  /* ---- ベクトル ---- */
  def('mapping', 'マッピング', 'vector', [I('vec', 'ベクトル', 'vector', UVG, { hide: 1 }), I('loc', '位置', 'vector', [0, 0, 0], { step: 0.05 }), I('rot', '回転(°)', 'vector', [0, 0, 0], { step: 1 }), I('scale', 'スケール', 'vector', [1, 1, 1], { step: 0.05 })], [OUT('vec', 'ベクトル', 'vector')],
    [PE('type', 'タイプ', [['p5', 'P5互換(タイル・ずらし・回転)'], ['point', 'ポイント'], ['texture', 'テクスチャ']])], (c) => {
      const v = c.in('vec');
      const loc = c.in('loc');
      const rot = c.in('rot');
      const sc = c.in('scale');
      const t = c.pv('type');
      if (t === 'point') c.set('vec', `(n_rot(${v} * ${sc}, ${rot}) + ${loc})`);
      else if (t === 'texture') c.set('vec', `(n_unrot(${v} - ${loc}, ${rot}) / (${sc} + vec3(1e-6)))`);
      else {
        // Three.js のテクスチャ変換(repeat・offset・rotation)と同じ式: uv' = S・R(uv) + T (R は rotation だけ逆向きに回す)
        const a = c.v('a');
        c.line(`float ${a} = radians((${rot}).z); float ${a}c = cos(${a}); float ${a}s = sin(${a});`);
        c.set('vec', `vec3((${sc}).x * (${a}c * (${v}).x + ${a}s * (${v}).y) + (${loc}).x, (${sc}).y * (-${a}s * (${v}).x + ${a}c * (${v}).y) + (${loc}).y, (${v}).z)`);
      }
    });
  def('bump', 'バンプ', 'vector', [I('str', '強さ', 'float', 1, { min: 0, max: 10, step: 0.05 }), I('dist', '距離', 'float', 1, { min: 0, max: 10, step: 0.05 }), I('height', '高さ', 'float', 0, { step: 0.05 }), I('normal', 'ノーマル', 'vector', NG, { hide: 1 })], [OUT('normal', 'ノーマル', 'vector')], [PB('inv', '反転', false)], (c) => {
    c.set('normal', `n_bump(${c.in('height')}, ${c.pv('inv') ? '-' : ''}${c.in('str')}, ${c.in('dist')}, ${c.in('normal')})`);
  });
  def('normalmap', 'ノーマルマップ', 'vector', [I('str', '強さ', 'float', 1, { min: 0, max: 10, step: 0.05 }), I('color', '色', 'color', '#8080ff'), I('uv', 'UV', 'vector', UVG, { hide: 1 })], [OUT('normal', 'ノーマル', 'vector')], [], (c) =>
    c.set('normal', `n_nmap(n_geoN(), ${c.in('color')}, ${c.in('str')}, (${c.in('uv')}).xy)`));
  const VOPS = [['add', '足す'], ['sub', '引く'], ['mul', '掛ける'], ['div', '割る'], ['cross', '外積'], ['project', '射影'], ['reflect', '反射'], ['dot', '内積'], ['dist', '距離'], ['len', '長さ'], ['scale', 'スケール'], ['norm', '正規化'], ['abs', '絶対値'], ['min', '最小'], ['max', '最大'], ['floor', '切り捨て'], ['fract', '小数部'], ['mod', '剰余']];
  def('vecmath', 'ベクトル演算', 'vector', [I('a', 'ベクトル', 'vector', [0, 0, 0], { step: 0.05 }), I('b', 'ベクトル', 'vector', [0, 0, 0], { step: 0.05 }), I('s', 'スケール', 'float', 1, { step: 0.05 })], [OUT('vec', 'ベクトル', 'vector'), OUT('val', '値', 'float')], [PE('op', '演算', VOPS)], (c) => {
    const a = c.in('a');
    const b = c.in('b');
    const s = c.in('s');
    const V = {
      add: `${a} + ${b}`, sub: `${a} - ${b}`, mul: `${a} * ${b}`, div: `${a} / (${b} + vec3(1e-9))`, cross: `cross(${a}, ${b})`, project: `(dot(${b}, ${b}) > 0.0 ? ${b} * (dot(${a}, ${b}) / dot(${b}, ${b})) : vec3(0.0))`,
      reflect: `reflect(${a}, normalize(${b} + vec3(1e-9)))`, scale: `${a} * ${s}`, norm: `normalize(${a} + vec3(1e-9))`, abs: `abs(${a})`, min: `min(${a}, ${b})`, max: `max(${a}, ${b})`, floor: `floor(${a})`, fract: `fract(${a})`, mod: `mod(${a}, ${b} + vec3(1e-9))`,
    };
    const F = { dot: `dot(${a}, ${b})`, dist: `distance(${a}, ${b})`, len: `length(${a})` };
    const op = c.pv('op');
    c.set('vec', V[op] || 'vec3(0.0)');
    c.set('val', F[op] || '0.0');
  });
  def('vecmix', 'ミックス(ベクトル)', 'vector', [I('fac', 'ファクター', 'float', 0.5, { min: 0, max: 1, step: 0.05 }), I('a', 'ベクトル', 'vector', [0, 0, 0], { step: 0.05 }), I('b', 'ベクトル', 'vector', [0, 0, 0], { step: 0.05 })], [OUT('vec', 'ベクトル', 'vector')], [], (c) =>
    c.set('vec', `mix(${c.in('a')}, ${c.in('b')}, clamp(${c.in('fac')}, 0.0, 1.0))`));
  def('vecrotate', 'ベクトル回転', 'vector', [I('vec', 'ベクトル', 'vector', [0, 0, 0]), I('center', '中心', 'vector', [0, 0, 0]), I('axis', '軸', 'vector', [0, 0, 1]), I('angle', '角度(°)', 'float', 0, { step: 1 })], [OUT('vec', 'ベクトル', 'vector')], [], (c) =>
    c.set('vec', `n_rotaxis(${c.in('vec')}, ${c.in('center')}, ${c.in('axis')}, radians(${c.in('angle')}))`));

  /* ---- コンバーター ---- */
  const MOPS = [['add', '足す'], ['sub', '引く'], ['mul', '掛ける'], ['div', '割る'], ['pow', '累乗'], ['log', '対数'], ['sqrt', '平方根'], ['abs', '絶対値'], ['min', '最小'], ['max', '最大'], ['lt', '小さい'], ['gt', '大きい'], ['sign', '符号'], ['round', '丸め'], ['floor', '切り捨て'], ['ceil', '切り上げ'], ['fract', '小数部'], ['mod', '剰余'], ['sin', 'サイン'], ['cos', 'コサイン'], ['tan', 'タンジェント'], ['atan2', 'アークタンジェント2'], ['snap', 'スナップ'], ['pingpong', 'ピンポン']];
  def('math', '数式', 'converter', [I('a', '値', 'float', 0.5, { step: 0.05 }), I('b', '値', 'float', 0.5, { step: 0.05 })], [OUT('value', '値', 'float')], [PE('op', '演算', MOPS), PB('clamp', 'クランプ', false)], (c) => {
    const a = c.in('a');
    const b = c.in('b');
    const M = {
      add: `${a} + ${b}`, sub: `${a} - ${b}`, mul: `${a} * ${b}`, div: `(abs(${b}) > 1e-9 ? ${a} / ${b} : 0.0)`, pow: `(${a} >= 0.0 ? pow(${a}, ${b}) : 0.0)`, log: `(${a} > 0.0 && ${b} > 0.0 ? log(${a}) / log(${b}) : 0.0)`,
      sqrt: `sqrt(max(${a}, 0.0))`, abs: `abs(${a})`, min: `min(${a}, ${b})`, max: `max(${a}, ${b})`, lt: `(${a} < ${b} ? 1.0 : 0.0)`, gt: `(${a} > ${b} ? 1.0 : 0.0)`, sign: `sign(${a})`, round: `floor(${a} + 0.5)`, floor: `floor(${a})`, ceil: `ceil(${a})`,
      fract: `fract(${a})`, mod: `(abs(${b}) > 1e-9 ? mod(${a}, ${b}) : 0.0)`, sin: `sin(${a})`, cos: `cos(${a})`, tan: `tan(${a})`, atan2: `atan(${a}, ${b})`, snap: `(abs(${b}) > 1e-9 ? floor(${a} / ${b}) * ${b} : 0.0)`,
      pingpong: `(abs(${b}) > 1e-9 ? abs(fract((${a} - ${b}) / (${b} * 2.0)) * ${b} * 2.0 - ${b}) : 0.0)`,
    };
    const e = M[c.pv('op')] || M.add;
    c.set('value', c.pv('clamp') ? `clamp(${e}, 0.0, 1.0)` : e);
  });
  def('maprange', '範囲マップ', 'converter', [I('v', '値', 'float', 1, { step: 0.05 }), I('fmin', '元の最小', 'float', 0, { step: 0.05 }), I('fmax', '元の最大', 'float', 1, { step: 0.05 }), I('tmin', '先の最小', 'float', 0, { step: 0.05 }), I('tmax', '先の最大', 'float', 1, { step: 0.05 })], [OUT('r', '結果', 'float')],
    [PE('interp', '補間', [['linear', 'リニア'], ['smooth', 'スムーズ']]), PB('clamp', 'クランプ', true)], (c) => {
      const t = c.v('t');
      c.line(`float ${t} = (abs(${c.in('fmax')} - ${c.in('fmin')}) > 1e-9) ? (${c.in('v')} - ${c.in('fmin')}) / (${c.in('fmax')} - ${c.in('fmin')}) : 0.0;`);
      if (c.pv('clamp')) c.line(`${t} = clamp(${t}, 0.0, 1.0);`);
      if (c.pv('interp') === 'smooth') c.line(`${t} = ${t} * ${t} * (3.0 - 2.0 * ${t});`);
      c.set('r', `mix(${c.in('tmin')}, ${c.in('tmax')}, ${t})`);
    });
  def('clampn', 'クランプ', 'converter', [I('v', '値', 'float', 0.5, { step: 0.05 }), I('min', '最小', 'float', 0, { step: 0.05 }), I('max', '最大', 'float', 1, { step: 0.05 })], [OUT('r', '結果', 'float')], [], (c) =>
    c.set('r', `clamp(${c.in('v')}, min(${c.in('min')}, ${c.in('max')}), max(${c.in('min')}, ${c.in('max')}))`));
  def('compare', '比較', 'converter', [I('a', 'A', 'float', 0.5, { step: 0.05 }), I('b', 'B', 'float', 0.5, { step: 0.05 }), I('eps', '許容差', 'float', 0.001, { min: 0, step: 0.001 })], [OUT('r', '結果', 'float')], [PE('op', '演算', [['lt', 'A < B'], ['le', 'A ≤ B'], ['gt', 'A > B'], ['ge', 'A ≥ B'], ['eq', 'A = B'], ['ne', 'A ≠ B']])], (c) => {
    const a = c.in('a');
    const b = c.in('b');
    const e = c.in('eps');
    const E = { lt: `${a} < ${b}`, le: `${a} <= ${b}`, gt: `${a} > ${b}`, ge: `${a} >= ${b}`, eq: `abs(${a} - ${b}) <= ${e}`, ne: `abs(${a} - ${b}) > ${e}` };
    c.set('r', `((${E[c.pv('op')] || E.lt}) ? 1.0 : 0.0)`);
  });
  def('smoothstepn', 'スムーズステップ', 'converter', [I('v', '値', 'float', 0.5, { step: 0.05 }), I('e0', '下限', 'float', 0, { step: 0.05 }), I('e1', '上限', 'float', 1, { step: 0.05 })], [OUT('r', '結果', 'float')], [], (c) =>
    c.set('r', `smoothstep(min(${c.in('e0')}, ${c.in('e1')} - 1e-5), max(${c.in('e1')}, ${c.in('e0')} + 1e-5), ${c.in('v')})`));
  def('sepxyz', 'XYZ分離', 'converter', [I('vec', 'ベクトル', 'vector', [0, 0, 0], { step: 0.05 })], [OUT('x', 'X', 'float'), OUT('y', 'Y', 'float'), OUT('z', 'Z', 'float')], [], (c) => {
    const v = c.in('vec');
    c.set('x', `(${v}).x`);
    c.set('y', `(${v}).y`);
    c.set('z', `(${v}).z`);
  });
  def('combxyz', 'XYZ結合', 'converter', [I('x', 'X', 'float', 0, { step: 0.05 }), I('y', 'Y', 'float', 0, { step: 0.05 }), I('z', 'Z', 'float', 0, { step: 0.05 })], [OUT('vec', 'ベクトル', 'vector')], [], (c) => c.set('vec', `vec3(${c.in('x')}, ${c.in('y')}, ${c.in('z')})`));
  def('seprgb', 'RGB分離', 'converter', [I('color', '色', 'color', '#808080')], [OUT('r', 'R', 'float'), OUT('g', 'G', 'float'), OUT('b', 'B', 'float')], [], (c) => {
    const v = c.in('color');
    c.set('r', `(${v}).r`);
    c.set('g', `(${v}).g`);
    c.set('b', `(${v}).b`);
  });
  def('combrgb', 'RGB結合', 'converter', [I('r', 'R', 'float', 0, { min: 0, max: 1, step: 0.05 }), I('g', 'G', 'float', 0, { min: 0, max: 1, step: 0.05 }), I('b', 'B', 'float', 0, { min: 0, max: 1, step: 0.05 })], [OUT('color', '色', 'color')], [], (c) => c.set('color', `vec3(${c.in('r')}, ${c.in('g')}, ${c.in('b')})`));
  def('sephsv', 'HSV分離', 'converter', [I('color', '色', 'color', '#808080')], [OUT('h', 'H', 'float'), OUT('s', 'S', 'float'), OUT('v', 'V', 'float')], [], (c) => {
    const h = c.v('h');
    c.line(`vec3 ${h} = n_rgb2hsv(${c.in('color')});`);
    c.set('h', `${h}.x`);
    c.set('s', `${h}.y`);
    c.set('v', `${h}.z`);
  });
  def('combhsv', 'HSV結合', 'converter', [I('h', 'H', 'float', 0, { min: 0, max: 1, step: 0.05 }), I('s', 'S', 'float', 0, { min: 0, max: 1, step: 0.05 }), I('v', 'V', 'float', 0, { min: 0, max: 1, step: 0.05 })], [OUT('color', '色', 'color')], [], (c) => c.set('color', `n_hsv2rgb(vec3(${c.in('h')}, ${c.in('s')}, ${c.in('v')}))`));

  /* ---- レイアウト・グループ(特別扱い。gen は持たず、コンパイラーが直接扱う) ---- */
  def('frame', 'フレーム', 'layout', [], [], [], null, { kind: 'frame' });
  def('reroute', 'リルート', 'layout', [I('in', '入力', 'float', 0, { hide: 1 })], [OUT('out', '出力', 'float')], [], null, { kind: 'reroute' });
  def('group', 'ノードグループ', 'group', [], [], [], null, { kind: 'group', noMenu: true });
  def('groupin', 'グループ入力', 'group', [], [], [], null, { kind: 'groupin', noMenu: true });
  def('groupout', 'グループ出力', 'group', [], [], [], null, { kind: 'groupout', noMenu: true });

  /* ============================ 4. グラフ操作・変換・コンパイル ============================ */
  const newGraph = () => ({ v: 1, nodes: [], links: [], groups: {} });
  const allGraphs = (root) => [root, ...Object.values(root.groups || {})];
  const nodeTotal = (root) => allGraphs(root).reduce((n, g) => n + g.nodes.length, 0);
  const nextId = (g) => g.nodes.reduce((m, n) => Math.max(m, n.id), 0) + 1;
  const getNode = (g, id) => g.nodes.find((n) => n.id === id);
  const isGroupGraph = (g, root) => g !== root;
  // ノードの定義(グループ系は、グループのインターフェースから動的に作る)
  function defOf(root, g, node) {
    const D = NODES[node.type];
    if (!D) return { type: node.type, label: node.type, cat: 'layout', ins: [], outs: [], props: [], unknown: true };
    if (D.kind === 'group') {
      const gd = root.groups && root.groups[node.props && node.props.gid];
      const f = (gd && gd.iface) || { inputs: [], outputs: [] };
      return Object.assign({}, D, { label: (gd && gd.name) || D.label, ins: f.inputs.map((s) => I(s.k, s.l, s.t, s.d, { hide: s.t === 'vector' && s.d && s.d.g })), outs: f.outputs.map((s) => OUT(s.k, s.l, s.t)) });
    }
    if (D.kind === 'groupin') return Object.assign({}, D, { outs: ((g.iface && g.iface.inputs) || []).map((s) => OUT(s.k, s.l, s.t)) });
    if (D.kind === 'groupout') return Object.assign({}, D, { ins: ((g.iface && g.iface.outputs) || []).map((s) => I(s.k, s.l, s.t, s.d == null ? (s.t === 'float' ? 0 : s.t === 'shader' ? null : s.t === 'color' ? '#000000' : [0, 0, 0]) : s.d, { hide: 1 })) });
    return D;
  }
  function propVal(node, D, k) {
    const p = D.props.find((x) => x.k === k);
    const v = node.props ? node.props[k] : undefined;
    if (!p) return v;
    if (v === undefined || v === null) return p.d;
    if (p.t === 'enum' && !p.opts.some((o) => o[0] === v)) return p.d;
    return v;
  }
  function mkNode(g, type, x, y, o) {
    const D = NODES[type];
    const n = { id: nextId(g), type, x: Math.round(x || 0), y: Math.round(y || 0), props: {}, inputs: {} };
    for (const p of D.props) if (p.d !== undefined && p.t !== 'img') n.props[p.k] = clone(p.d);
    if (o) {
      if (o.props) Object.assign(n.props, clone(o.props));
      if (o.inputs) Object.assign(n.inputs, clone(o.inputs));
    }
    g.nodes.push(n);
    return n;
  }
  const addLink = (g, fn, fs, tn, ts) => {
    g.links = g.links.filter((l) => !(l.to[0] === tn && l.to[1] === ts));
    g.links.push({ from: [fn, fs], to: [tn, ts] });
  };
  // ソケットの型(リルートは、つながっているものに合わせる)
  function sockType(root, g, node, k, dir, depth) {
    const D = defOf(root, g, node);
    if (D.kind === 'reroute') {
      if ((depth || 0) > 40) return 'float';
      const l = g.links.find((x) => x.to[0] === node.id);
      const sn = l && getNode(g, l.from[0]);
      return sn ? sockType(root, g, sn, l.from[1], 'out', (depth || 0) + 1) : 'float';
    }
    const s = (dir === 'out' ? D.outs : D.ins).find((x) => x.k === k);
    return s ? s.t : null;
  }
  const typeOk = (a, b) => !!a && !!b && (a === 'shader') === (b === 'shader');
  function wouldCycle(g, fromId, toId) {
    const seen = new Set();
    const stack = [toId];
    while (stack.length) {
      const id = stack.pop();
      if (id === fromId) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      for (const l of g.links) if (l.from[0] === id) stack.push(l.to[0]);
    }
    return false;
  }
  function canLink(root, g, from, to) {
    const fn = getNode(g, from[0]);
    const tn = getNode(g, to[0]);
    if (!fn || !tn || fn === tn) return '同じノードにはつなげません';
    const ft = sockType(root, g, fn, from[1], 'out');
    const D = defOf(root, g, tn);
    const ts = D.kind === 'reroute' ? { t: ft } : D.ins.find((s) => s.k === to[1]);
    if (!ft || !ts) return 'つなげません';
    if (!typeOk(ft, ts.t)) return 'シェーダーと、数値・ベクトル・色はつなげません';
    if (wouldCycle(g, fn.id, tn.id)) return 'ループになるためつなげません';
    return null;
  }
  // 壊れた参照を取り除く(読み込み・元に戻す・グループの変更のあと)
  function normalize(root) {
    for (const g of allGraphs(root)) {
      const ids = new Set(g.nodes.map((n) => n.id));
      g.nodes = g.nodes.filter((n, i) => g.nodes.findIndex((m) => m.id === n.id) === i);
      for (const n of g.nodes) {
        n.props = n.props || {};
        n.inputs = n.inputs || {};
        if (n.frame != null && !ids.has(n.frame)) delete n.frame;
      }
      const seen = new Set();
      g.links = g.links.filter((l) => {
        const fn = getNode(g, l.from && l.from[0]);
        const tn = getNode(g, l.to && l.to[0]);
        if (!fn || !tn) return false;
        const key = tn.id + ':' + l.to[1];
        if (seen.has(key)) return false;
        const ft = sockType(root, g, fn, l.from[1], 'out');
        const D = defOf(root, g, tn);
        const ts = D.kind === 'reroute' ? { t: ft } : D.ins.find((s) => s.k === l.to[1]);
        if (!ft || !ts || !typeOk(ft, ts.t)) return false;
        seen.add(key);
        return true;
      });
    }
    for (const n of root.nodes) if (NODES[n.type] && NODES[n.type].kind === 'group' && !(root.groups && root.groups[n.props.gid])) n.props.gid = null;
    return root;
  }

  // 新しいグラフ(プリンシプルBSDF → マテリアル出力)
  function defaultShaderGraph() {
    const g = newGraph();
    const o = mkNode(g, 'output', 520, 0);
    const p = mkNode(g, 'principled', 220, 0);
    addLink(g, p.id, 'bsdf', o.id, 'surface');
    return g;
  }
  function defaultWorldGraph() {
    const g = newGraph();
    const o = mkNode(g, 'worldout', 520, 0);
    const bg = mkNode(g, 'background', 220, 0, { inputs: { color: '#8a9bb4', str: 1 } });
    const tc = mkNode(g, 'texcoord', -260, 160);
    const sp = mkNode(g, 'sepxyz', -60, 160);
    const rp = mkNode(g, 'ramp', 120, 160, { props: { ramp: { stops: [[0.35, '#c9d3df'], [0.5, '#8fa6c4'], [1, '#3d6db3']] }, interp: 'linear' } });
    const mr = mkNode(g, 'maprange', -60, 330, { inputs: { fmin: -1, fmax: 1 } });
    addLink(g, tc.id, 'world', sp.id, 'vec');
    addLink(g, sp.id, 'y', mr.id, 'v');
    addLink(g, mr.id, 'r', rp.id, 'fac');
    addLink(g, rp.id, 'color', bg.id, 'color');
    addLink(g, bg.id, 'bg', o.id, 'surface');
    g.on = false;
    return g;
  }

  // P5 のマテリアルと見た目が同じになるノードを自動生成する
  function graphFromP5(mat) {
    const g = newGraph();
    const t = mat.tex || {};
    const hasTex = ['base', 'rough', 'normal', 'emit'].some((k) => t[k] != null && ext.image.get(t[k]));
    const out = mkNode(g, 'output', 760, 0);
    const pr = mkNode(g, 'principled', 500, 0, { inputs: { base: mat.color, metal: mat.metal, rough: mat.rough, emit: mat.emit, estr: mat.emitStr } });
    addLink(g, pr.id, 'bsdf', out.id, 'surface');
    const opa = mat.blend === 'blend' ? num(mat.opacity, 1) : 1;
    pr.inputs.alpha = opa;
    if (!hasTex) return g;
    const tc = mkNode(g, 'texcoord', -520, 40);
    const mp = mkNode(g, 'mapping', -330, 40, { props: { type: 'p5' }, inputs: { loc: [num(mat.off[0]), num(mat.off[1]), 0], rot: [0, 0, num(mat.rot)], scale: [num(mat.tile[0], 1), num(mat.tile[1], 1), 1] } });
    addLink(g, tc.id, 'uv', mp.id, 'vec');
    const imgs = {};
    let y = -150;
    const imgNode = (key) => {
      if (imgs[key]) return imgs[key];
      const im = ext.image.get(t[key]);
      const n = mkNode(g, 'image', -90, y, { props: { img: im.id, iname: im.name, interp: 'linear', ext: 'repeat' } });
      y += 260;
      addLink(g, mp.id, 'vec', n.id, 'vec');
      return (imgs[key] = n);
    };
    const has = (k) => t[k] != null && ext.image.get(t[k]);
    if (has('base')) {
      const im = imgNode('base');
      const mx = mkNode(g, 'mixcolor', 200, -150, { props: { blend: 'multiply' }, inputs: { fac: 1, a: mat.color } });
      addLink(g, im.id, 'color', mx.id, 'b');
      addLink(g, mx.id, 'color', pr.id, 'base');
      if (mat.blend !== 'opaque') {
        const m = mkNode(g, 'math', 200, -20, { props: { op: 'mul' }, inputs: { a: opa } });
        addLink(g, im.id, 'alpha', m.id, 'b');
        addLink(g, m.id, 'value', pr.id, 'alpha');
      }
    }
    if (has('rough')) {
      const im = imgNode('rough');
      const sp = mkNode(g, 'seprgb', 60, 120);
      const m = mkNode(g, 'math', 200, 120, { props: { op: 'mul' }, inputs: { a: mat.rough } });
      addLink(g, im.id, 'color', sp.id, 'color');
      addLink(g, sp.id, 'g', m.id, 'b');
      addLink(g, m.id, 'value', pr.id, 'rough');
    }
    if (has('emit')) {
      const im = imgNode('emit');
      const mx = mkNode(g, 'mixcolor', 200, 240, { props: { blend: 'multiply' }, inputs: { fac: 1, a: mat.emit } });
      addLink(g, im.id, 'color', mx.id, 'b');
      addLink(g, mx.id, 'color', pr.id, 'emit');
    }
    if (has('normal')) {
      const im = imgNode('normal');
      const nm = mkNode(g, 'normalmap', 220, 360, { inputs: { str: num(mat.normalStr, 1) } });
      addLink(g, im.id, 'color', nm.id, 'color');
      addLink(g, mp.id, 'vec', nm.id, 'uv');
      addLink(g, nm.id, 'normal', pr.id, 'normal');
    }
    return g;
  }

  /* ---- グループの作成・解除 ---- */
  const newGid = (root) => {
    let i = 1;
    while (root.groups['g' + i]) i++;
    return 'g' + i;
  };
  function makeGroup(root, g, idList) {
    const ids = new Set(idList.filter((id) => {
      const n = getNode(g, id);
      const k = n && NODES[n.type] && NODES[n.type].kind;
      return n && k !== 'output' && k !== 'groupin' && k !== 'groupout';
    }));
    if (!ids.size) return null;
    const gid = newGid(root);
    const sel = g.nodes.filter((n) => ids.has(n.id));
    const inner = { name: 'グループ', nodes: clone(sel), links: [], iface: { inputs: [], outputs: [] } };
    const inKeys = new Map();
    const outKeys = new Map();
    const crossIn = [];
    const crossOut = [];
    for (const l of g.links) {
      const a = ids.has(l.from[0]);
      const b = ids.has(l.to[0]);
      if (a && b) inner.links.push(clone(l));
      else if (!a && b) crossIn.push(l);
      else if (a && !b) crossOut.push(l);
    }
    const minX = Math.min(...sel.map((n) => n.x));
    const maxX = Math.max(...sel.map((n) => n.x));
    const midY = sel.reduce((s, n) => s + n.y, 0) / sel.length;
    const gi = { id: 0, type: 'groupin', x: minX - 280, y: midY, props: {}, inputs: {} };
    const go = { id: 0, type: 'groupout', x: maxX + 300, y: midY, props: {}, inputs: {} };
    const base = Math.max(...inner.nodes.map((n) => n.id)) + 1;
    gi.id = base;
    go.id = base + 1;
    inner.nodes.push(gi, go);
    const inLinks = []; // [外の元(from), 内側のソケット名]
    for (const l of crossIn) {
      const tn = getNode(g, l.to[0]);
      const D = defOf(root, g, tn);
      const sd = D.ins.find((s) => s.k === l.to[1]);
      const fk = l.from[0] + ':' + l.from[1];
      let k = inKeys.get(fk);
      if (!k) {
        k = 'i' + (inner.iface.inputs.length + 1);
        inKeys.set(fk, k);
        inner.iface.inputs.push({ k, l: sd ? sd.l : '入力', t: sd ? sd.t : 'float', d: sd && sd.d != null && !(sd.d && sd.d.g) ? clone(sd.d) : sd && sd.t === 'float' ? 0 : sd && sd.t === 'color' ? '#808080' : [0, 0, 0] });
        inLinks.push({ from: l.from, k });
      }
      inner.links.push({ from: [gi.id, k], to: [l.to[0], l.to[1]] });
    }
    const outLinks = [];
    for (const l of crossOut) {
      const fk = l.from[0] + ':' + l.from[1];
      let k = outKeys.get(fk);
      if (!k) {
        k = 'o' + (inner.iface.outputs.length + 1);
        outKeys.set(fk, k);
        const fn = getNode(g, l.from[0]);
        const D = defOf(root, g, fn);
        const sd = D.outs.find((s) => s.k === l.from[1]);
        inner.iface.outputs.push({ k, l: sd ? sd.l : '出力', t: sockType(root, g, fn, l.from[1], 'out') || 'float' });
        inner.links.push({ from: [l.from[0], l.from[1]], to: [go.id, k] });
      }
      outLinks.push({ k, to: l.to });
    }
    for (const n of inner.nodes) if (n.frame != null && !ids.has(n.frame) && n.type !== 'groupin' && n.type !== 'groupout') delete n.frame;
    root.groups[gid] = inner;
    g.nodes = g.nodes.filter((n) => !ids.has(n.id));
    g.links = g.links.filter((l) => !ids.has(l.from[0]) && !ids.has(l.to[0]));
    const gn = { id: nextId(g), type: 'group', x: Math.round((minX + maxX) / 2), y: Math.round(midY), props: { gid }, inputs: {} };
    g.nodes.push(gn);
    for (const il of inLinks) addLink(g, il.from[0], il.from[1], gn.id, il.k);
    for (const ol of outLinks) addLink(g, gn.id, ol.k, ol.to[0], ol.to[1]);
    for (const n of g.nodes) if (n.frame != null && ids.has(n.frame)) delete n.frame;
    return gn;
  }
  function ungroup(root, g, gnId) {
    const gn = getNode(g, gnId);
    if (!gn || NODES[gn.type].kind !== 'group') return null;
    const gd = root.groups[gn.props.gid];
    if (!gd) return null;
    const map = new Map();
    let id = nextId(g);
    const made = [];
    const gin = gd.nodes.find((n) => n.type === 'groupin');
    const gout = gd.nodes.find((n) => n.type === 'groupout');
    for (const n of gd.nodes) {
      if (n === gin || n === gout) continue;
      const c = clone(n);
      map.set(n.id, id);
      c.id = id++;
      c.x = Math.round(gn.x + (n.x - (gin ? gin.x + 280 : 0)));
      c.y = Math.round(gn.y + (n.y - (gin ? gin.y : 0)));
      delete c.frame;
      g.nodes.push(c);
      made.push(c);
    }
    const outerIn = new Map(g.links.filter((l) => l.to[0] === gn.id).map((l) => [l.to[1], l.from]));
    const outerOut = g.links.filter((l) => l.from[0] === gn.id);
    for (const l of gd.links) {
      const fromIn = gin && l.from[0] === gin.id;
      const toOut = gout && l.to[0] === gout.id;
      if (!fromIn && !toOut) {
        addLink(g, map.get(l.from[0]), l.from[1], map.get(l.to[0]), l.to[1]);
      } else if (fromIn && !toOut) {
        const src = outerIn.get(l.from[1]);
        const tn = getNode(g, map.get(l.to[0]));
        if (src) addLink(g, src[0], src[1], tn.id, l.to[1]);
        else {
          const si = gd.iface.inputs.find((s) => s.k === l.from[1]);
          if (si && si.d != null) tn.inputs[l.to[1]] = clone(si.d);
        }
      } else if (toOut && !fromIn) {
        for (const ol of outerOut) if (ol.from[1] === l.to[1]) addLink(g, map.get(l.from[0]), l.from[1], ol.to[0], ol.to[1]);
      }
    }
    g.nodes = g.nodes.filter((n) => n !== gn);
    g.links = g.links.filter((l) => l.from[0] !== gn.id && l.to[0] !== gn.id);
    if (!allGraphs(root).some((x) => x.nodes.some((n) => n.type === 'group' && n.props.gid === gn.props.gid))) delete root.groups[gn.props.gid];
    return made.map((n) => n.id);
  }
  // グループが自分自身(や、それを含むグループ)を含まないか
  function groupUses(root, gid, target, depth) {
    if ((depth || 0) > GROUP_DEPTH) return true;
    const gd = root.groups[gid];
    if (!gd) return false;
    for (const n of gd.nodes) if (n.type === 'group' && n.props.gid) {
      if (n.props.gid === target || groupUses(root, n.props.gid, target, (depth || 0) + 1)) return true;
    }
    return false;
  }

  /* ---- コンパイル(グラフ → GLSL) ---- */
  // opts: { mode:'shader'|'world'|'bake', imgOf(node) → {id}|null }
  function compileTree(root, opts) {
    opts = opts || {};
    const mode = opts.mode || 'shader';
    const st = { lines: [], pool: [], texs: [], texMap: new Map(), flags: {}, errors: [], warns: [], memo: new Map(), visiting: new Set() };
    const err = (msg, nid, path) => st.errors.push({ msg, nid: nid == null ? null : nid, path: path || '' });
    const poolAdd = (arr, swz, lit) => {
      if (st.pool.length < POOL_MAX) {
        st.pool.push(arr);
        return `nC[${st.pool.length - 1}]${swz}`;
      }
      return lit;
    };
    const cst = (type, v) => {
      if (type === 'float') {
        const x = num(v);
        return poolAdd([x, 0, 0, 0], '.x', fl(x));
      }
      const a = type === 'color' ? (hexOk(v) ? hexToRgb(v) : Array.isArray(v) ? v.map(Number) : [0, 0, 0]) : Array.isArray(v) ? v.map(Number) : [0, 0, 0];
      const r = [num(a[0]), num(a[1]), num(a[2])];
      return poolAdd([r[0], r[1], r[2], 0], '.xyz', `vec3(${fl(r[0])}, ${fl(r[1])}, ${fl(r[2])})`);
    };
    const conv = (e, a, b) => {
      if (a === b) return e;
      if (a === 'shader' || b === 'shader') return null;
      if (b === 'float') return a === 'color' ? `n_lum(${e})` : `n_avg(${e})`;
      return a === 'float' ? `vec3(${e})` : e;
    };
    const zero = (t) => (t === 'float' ? '0.0' : t === 'shader' ? 'ns_new()' : 'vec3(0.0)');
    const mkScope = (graph, prefix, gin) => ({ graph, prefix, gin, nodes: new Map(graph.nodes.map((n) => [n.id, n])), linkTo: new Map(graph.links.map((l) => [l.to[0] + ':' + l.to[1], l])) });

    function inputOf(sc, node, D, k) {
      const sd = D.ins.find((s) => s.k === k);
      if (!sd) return '0.0';
      const lk = sc.linkTo.get(node.id + ':' + k);
      if (lk) {
        const src = sc.nodes.get(lk.from[0]);
        if (src) {
          const outs = evalNode(sc, src);
          const o = outs[lk.from[1]];
          if (o) {
            const e = conv(o.e, o.t, sd.t);
            if (e != null) return e;
          }
        }
      }
      const d = node.inputs && node.inputs[k] !== undefined ? node.inputs[k] : sd.d;
      if (sd.t === 'shader') return 'ns_new()';
      if (d && typeof d === 'object' && !Array.isArray(d) && d.g) return d.g;
      if (sd.t === 'float') return cst('float', isNum(+d) ? +d : sd.d);
      if (sd.t === 'color') return cst('color', hexOk(d) ? d : Array.isArray(d) ? d : sd.d);
      return cst('vector', Array.isArray(d) ? d : sd.d);
    }
    function evalNode(sc, node) {
      const mk = sc.prefix + node.id;
      if (st.memo.has(mk)) return st.memo.get(mk);
      const outs = {};
      if (st.visiting.has(mk)) {
        err('ノードがループしています', node.id, sc.prefix);
        return outs;
      }
      st.visiting.add(mk);
      const D = defOf(root, sc.graph, node);
      const vn = (k) => `n${sc.prefix}${node.id}_${k}`;
      const decl = (k, t, e) => {
        st.lines.push(`${TY[t].gl} ${vn(k)} = ${e};`);
        outs[k] = { e: vn(k), t };
      };
      try {
        if (D.unknown) err('未対応のノードです: ' + node.type, node.id, sc.prefix);
        else if (D.kind === 'reroute') {
          const lk = sc.linkTo.get(node.id + ':in');
          const src = lk && sc.nodes.get(lk.from[0]);
          const o = src && evalNode(sc, src)[lk.from[1]];
          outs.out = o || { e: '0.0', t: 'float' };
        } else if (D.kind === 'groupin') {
          for (const s of D.outs) outs[s.k] = { e: sc.gin ? sc.gin(s.k) : zero(s.t), t: s.t };
        } else if (D.kind === 'group') {
          const gd = root.groups[node.props.gid];
          const depth = sc.prefix.split('g').length - 1;
          if (!gd) err('グループの定義がありません', node.id, sc.prefix);
          else if (depth >= GROUP_DEPTH) err('グループが深すぎます', node.id, sc.prefix);
          else {
            const inner = mkScope(gd, sc.prefix + 'g' + node.id + '_', (k) => inputOf(sc, node, D, k));
            const go = gd.nodes.find((n) => n.type === 'groupout');
            const GD = go && defOf(root, gd, go);
            for (const s of D.outs) decl(s.k, s.t, go ? inputOf(inner, go, GD, s.k) : zero(s.t));
          }
        } else if (node.mute) {
          for (const o of D.outs) {
            const cand = D.ins.find((s) => s.t === o.t && (s.t !== 'shader' || true));
            decl(o.k, o.t, cand ? inputOf(sc, node, D, cand.k) : zero(o.t));
          }
        } else if (D.gen) {
          const c = {
            mode,
            in: (k) => inputOf(sc, node, D, k),
            linked: (k) => sc.linkTo.has(node.id + ':' + k),
            raw: (k) => (node.inputs && node.inputs[k] !== undefined ? node.inputs[k] : (D.ins.find((s) => s.k === k) || {}).d),
            pv: (k) => propVal(node, D, k),
            num: (k) => cst('float', propVal(node, D, k)),
            col: (k) => cst('color', propVal(node, D, k)),
            cst4: (a) => poolAdd(a.map(Number), '', `vec4(${a.map(fl).join(', ')})`),
            set: (k, e) => {
              const o = D.outs.find((s) => s.k === k);
              if (o) decl(k, o.t, e);
            },
            line: (s) => st.lines.push(s),
            v: (n) => vn('v' + n),
            flag: (f) => (st.flags[f] = true),
            image: () => (opts.imgOf ? opts.imgOf(node) : null),
            tex: (imgId, wrap, interp) => {
              const key = `${imgId}|${wrap}|${interp}`;
              if (st.texMap.has(key)) return 'nTex' + st.texMap.get(key);
              if (st.texs.length >= TEX_LIMIT) {
                if (!st.warns.some((w) => w.limit)) st.warns.push({ limit: 1, nid: node.id, msg: `画像テクスチャは1マテリアルに最大${TEX_LIMIT}枚までです(超えた分はマゼンタで表示します)` });
                return null;
              }
              st.texs.push({ imgId, wrap, interp });
              st.texMap.set(key, st.texs.length - 1);
              return 'nTex' + (st.texs.length - 1);
            },
          };
          D.gen(c);
          for (const o of D.outs) if (!outs[o.k]) decl(o.k, o.t, zero(o.t));
        }
      } catch (e) {
        err('このノードをGLSLにできませんでした: ' + e.message, node.id, sc.prefix);
      }
      st.visiting.delete(mk);
      st.memo.set(mk, outs);
      return outs;
    }

    const outType = mode === 'world' ? 'worldout' : 'output';
    const sc0 = mkScope(root, '', null);
    const outNode = root.nodes.find((n) => n.type === outType && !n.mute);
    let expr = 'ns_new()';
    if (!outNode) err(mode === 'world' ? 'ワールド出力ノードがありません' : 'マテリアル出力ノードがありません');
    else {
      const D = NODES[outType];
      const lk = sc0.linkTo.get(outNode.id + ':surface');
      expr = lk ? inputOf(sc0, outNode, D, 'surface') : mode === 'world' ? 'ns_emission(vec3(0.2), 1.0)' : 'ns_diffuse(vec3(0.8), n_geoN())';
    }
    const code = st.lines.join('\n  ') + `\n  NS nsv = ${expr};`;
    const pool = new Float32Array(Math.max(1, st.pool.length) * 4);
    st.pool.forEach((a, i) => pool.set(a, i * 4));
    const texSig = st.texs.map((t) => `${t.wrap}:${t.interp}`).join(',');
    const flagSig = Object.keys(st.flags).sort().join(',');
    return {
      mode, code, lib: glslLib(mode, st.texs.length, st.pool.length), pool, poolN: st.pool.length, texs: st.texs, flags: st.flags, errors: st.errors, warns: st.warns,
      key: 'tn' + hash32(mode + '|' + code + '|' + st.texs.length + '|' + st.pool.length + '|' + texSig + '|' + flagSig),
    };
  }

  /* ============================ 5. マテリアル(THREE)・プレビュー ============================ */
  const T3 = () => ext.THREE;
  const LIVE = new Map(); // matId → このマテリアルから作った THREE マテリアル(画面用)
  const PENDING = new Set(); // 描画してシェーダーの成否をまだ確かめていないもの
  const FAIL = new Map(); // matId → { key, log, nids } GLSLのコンパイルに失敗したグラフ
  const STAT = new Map(); // matId → { errors, warns }(画面に出す)
  const TEXC = new Map();
  const COMP = new Map();

  function resolveImg(node) {
    const p = node.props || {};
    let im = p.img != null ? ext.image.get(p.img) : null;
    // 読み込み時に画像の番号が振り直されても、名前で探し直す
    if (p.iname && (!im || im.name !== p.iname)) im = ext.image.list().find((x) => x.name === p.iname) || im;
    return im || null;
  }
  function getTex(T, im, wrap, interp) {
    const key = `${im.id}|${wrap}|${interp}`;
    let e = TEXC.get(key);
    if (e && e.el !== im.el) {
      e.tex.dispose();
      e = null;
    }
    if (!e) {
      const t = new T.Texture(im.el);
      t.wrapS = t.wrapT = wrap === 'clamp' ? T.ClampToEdgeWrapping : wrap === 'mirror' ? T.MirroredRepeatWrapping : T.RepeatWrapping;
      t.anisotropy = 4;
      if (interp === 'closest') {
        t.magFilter = T.NearestFilter;
        t.minFilter = T.NearestFilter;
        t.generateMipmaps = false;
      }
      t.needsUpdate = true;
      e = { tex: t, el: im.el };
      TEXC.set(key, e);
    }
    return e.tex;
  }
  function dropTexOfImage(id) {
    for (const [k, e] of [...TEXC]) if (k.startsWith(id + '|')) {
      e.tex.dispose();
      TEXC.delete(k);
    }
  }
  const matSig = (mat) => JSON.stringify(mat.nodes) + '|' + mat.blend + '|' + mat.side;
  function compileMat(mat) {
    const sig = matSig(mat) + '|' + ext.image.list().map((i) => i.id + ':' + i.name).join(',');
    const c = COMP.get(mat.id);
    if (c && c.sig === sig) return c.res;
    const res = compileTree(mat.nodes, { mode: 'shader', imgOf: resolveImg });
    COMP.set(mat.id, { sig, res });
    return res;
  }

  // シェーダーの文字列に、ノード用のコードを差し込む
  function patchShader(sh, res) {
    const rep = (s, from, to, label) => {
      if (s.indexOf(from) < 0) {
        console.warn('[three-nodes] シェーダーの差し込み位置が見つかりません: ' + label);
        return s;
      }
      return s.replace(from, () => to);
    };
    let vs = sh.vertexShader;
    let fs = sh.fragmentShader;
    vs = rep(vs, 'void main() {', 'varying vec2 nUv; varying vec3 nPosW; varying vec3 nPosO; varying vec3 nNrmW; varying vec3 nObjW;\nvoid main() {', 'vs main');
    vs = rep(vs, '#include <project_vertex>', '#include <project_vertex>\n  nUv = uv; nPosO = transformed; nPosW = (modelMatrix * vec4(transformed, 1.0)).xyz; nNrmW = normalize(mat3(modelMatrix) * objectNormal); nObjW = modelMatrix[3].xyz;', 'vs project');
    fs = rep(fs, 'void main() {', res.lib + '\nvoid main() {', 'fs main');
    fs = rep(fs, '#include <map_fragment>', res.code + '\n  diffuseColor.rgb = nsv.col; diffuseColor.a = nsv.alpha;', 'fs map');
    fs = rep(fs, '#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(nsv.rough, 0.0, 1.0);', 'fs rough');
    fs = rep(fs, '#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(nsv.metal, 0.0, 1.0);', 'fs metal');
    fs = rep(fs, '#include <emissivemap_fragment>', 'totalEmissiveRadiance = nsv.emit;', 'fs emit');
    if (res.flags.needNrm) fs = rep(fs, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize((viewMatrix * vec4(nsv.nrm, 0.0)).xyz);', 'fs normal');
    if (res.flags.cc) fs = rep(fs, '#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef CLEARCOAT\n  material.clearcoat = clamp(nsv.cc, 0.0, 1.0); material.clearcoatRoughness = min(max(nsv.ccr, 0.0525) + geometryRoughness, 1.0);\n#endif', 'fs clearcoat');
    if (res.flags.toon) {
      fs = rep(fs, 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;',
        `vec3 nDif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse; vec3 nSpc = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
  if (nsv.toon > 0.0) {
    float nBase = max(n_lum(diffuseColor.rgb * (1.0 - metalnessFactor)), 1e-3); float nK = n_lum(nDif) / nBase; float nT = clamp(nK, 0.0, 1.0);
    float nQ = floor(nT * nsv.tlv + 0.5) / nsv.tlv; nDif *= mix(1.0, nQ / max(nK, 1e-4), nsv.toon); nSpc *= (1.0 - nsv.toon);
  }
  vec3 outgoingLight = nDif + nSpc + totalEmissiveRadiance;`, 'fs toon');
    }
    sh.vertexShader = vs;
    sh.fragmentShader = fs;
  }
  function buildThree(T, mat, res, preview) {
    const phys = !!res.flags.cc;
    const m = new (phys ? T.MeshPhysicalMaterial : T.MeshStandardMaterial)({ color: 0xffffff, roughness: 1, metalness: 0, side: mat.side === 'front' ? T.FrontSide : T.DoubleSide });
    if (phys) m.clearcoat = 1; // CLEARCOAT を有効にするため(値はノードから入れる)
    m.extensions = Object.assign({}, m.extensions, { derivatives: true });
    if (mat.blend === 'blend') {
      m.transparent = true;
      m.depthWrite = false;
    } else if (mat.blend === 'clip') m.alphaTest = 0.5;
    const info = { matId: mat.id, res, uniforms: null, preview: !!preview };
    m.userData.tn = info;
    m.customProgramCacheKey = () => info.res.key + (phys ? 'P' : 'S');
    m.onBeforeCompile = (sh) => {
      patchShader(sh, info.res);
      sh.uniforms.nC = { value: info.res.pool.slice() };
      info.res.texs.forEach((t, i) => {
        const im = ext.image.get(t.imgId);
        sh.uniforms['nTex' + i] = { value: im ? getTex(T, im, t.wrap, t.interp) : null };
      });
      info.uniforms = sh.uniforms;
    };
    if (!preview) {
      if (!LIVE.has(mat.id)) LIVE.set(mat.id, new Set());
      LIVE.get(mat.id).add(m);
      PENDING.add(m);
      m.userData.onDispose = () => {
        const s = LIVE.get(mat.id);
        if (s) s.delete(m);
        PENDING.delete(m);
      };
    }
    return m;
  }
  // ext.material.provider に登録する関数: ノードを使うマテリアルだけ THREE マテリアルを返す(それ以外は null = 従来のP5のまま)
  function provider(mat, c) {
    if (!mat || !mat.nodes || mat.nodes.off) {
      if (mat) STAT.delete(mat.id);
      return null;
    }
    const res = compileMat(mat);
    STAT.set(mat.id, { errors: res.errors, warns: res.warns, failed: null, alpha: !!res.flags.alpha });
    if (res.errors.length) return null;
    const f = FAIL.get(mat.id);
    if (f && f.key === res.key) {
      STAT.get(mat.id).failed = f;
      return null;
    }
    return buildThree(c.THREE, mat, res, false);
  }
  const programInfo = (renderer, m) => {
    const pr = renderer.properties.get(m);
    return pr && pr.currentProgram ? pr.currentProgram : null;
  };
  function failMat(m, d) {
    const info = m.userData.tn;
    const log = [d.programLog, d.fragmentShader && d.fragmentShader.log, d.vertexShader && d.vertexShader.log].filter(Boolean).join('\n');
    const nids = new Set();
    for (const mm of log.matchAll(/\bn((?:g\d+_)*)(\d+)_/g)) nids.add(mm[1] + mm[2]);
    FAIL.set(info.matId, { key: info.res.key, log, nids });
    return log;
  }
  // 描画後に、新しく作ったシェーダーが動いたかを確かめる(失敗したら P5 の見た目に戻し、ノードに赤エラーを出す)
  function checkPrograms(ctx) {
    if (!PENDING.size) return;
    let failed = false;
    for (const m of [...PENDING]) {
      const p = programInfo(ctx.renderer, m);
      if (!p) continue;
      PENDING.delete(m);
      if (p.diagnostics && p.diagnostics.runnable === false) {
        failMat(m, p.diagnostics);
        failed = true;
        const id = m.userData.tn.matId;
        setTimeout(() => {
          ext.material.invalidate(id);
          UI.refreshAll();
        }, 0);
      }
    }
    if (failed) UI.refreshAll();
  }
  const sameTexs = (a, b) => a.length === b.length && a.every((t, i) => t.imgId === b[i].imgId);
  // ノードを編集したあとの反映: 形(GLSL)が同じなら uniform の値だけ更新(再コンパイルなし)、違えばそのマテリアルだけ作り直す
  function refreshMat(matId) {
    const mat = ext.material.get(matId);
    if (!mat) return;
    if (!mat.nodes || mat.nodes.off) {
      ext.material.invalidate(matId);
      schedulePreview();
      return;
    }
    const res = compileMat(mat);
    const live = LIVE.get(matId);
    const fine = live && live.size && !res.errors.length && !FAIL.has(matId) && [...live].every((m) => m.userData.tn.res.key === res.key && m.userData.tn.uniforms);
    if (fine) {
      const T = T3();
      for (const m of live) {
        const info = m.userData.tn;
        info.res = res;
        info.uniforms.nC.value.set(res.pool);
        res.texs.forEach((t, i) => {
          const im = ext.image.get(t.imgId);
          info.uniforms['nTex' + i].value = im ? getTex(T, im, t.wrap, t.interp) : null;
        });
      }
      STAT.set(matId, { errors: res.errors, warns: res.warns, failed: null, alpha: !!res.flags.alpha });
      ext.viewport.invalidate();
    } else {
      if (FAIL.has(matId) && FAIL.get(matId).key !== res.key) FAIL.delete(matId);
      ext.material.invalidate(matId);
    }
    schedulePreview();
  }

  /* ---- プレビュー球(小さな別レンダラー) ---- */
  const PV = { r: null, scene: null, cam: null, mesh: null, targets: new Set(), timer: 0, size: 112 };
  function pvInit() {
    if (PV.r) return true;
    const T = T3();
    if (!T) return false;
    try {
      PV.r = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      return false;
    }
    PV.r.setSize(PV.size, PV.size, false);
    PV.r.setPixelRatio(1);
    PV.scene = new T.Scene();
    PV.cam = new T.PerspectiveCamera(30, 1, 0.1, 20);
    PV.cam.position.set(0, 0, 3.6);
    PV.scene.add(new T.HemisphereLight(0xffffff, 0x555566, 0.9));
    const d = new T.DirectionalLight(0xffffff, 1.1);
    d.position.set(2, 3, 4);
    PV.scene.add(d);
    PV.mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32));
    PV.scene.add(PV.mesh);
    return true;
  }
  function pvMaterial(mat) {
    const T = T3();
    let m = null;
    if (mat && mat.nodes && !mat.nodes.off) {
      const res = compileMat(mat);
      const f = FAIL.get(mat.id);
      if (!res.errors.length && !(f && f.key === res.key)) m = buildThree(T, mat, res, true);
    }
    if (!m) {
      m = new T.MeshStandardMaterial({ color: mat ? mat.color : '#b4b4b4', roughness: mat ? mat.rough : 0.65, metalness: mat ? mat.metal : 0, emissive: mat ? mat.emit : '#000000', emissiveIntensity: mat ? mat.emitStr : 1 });
      if (mat && mat.tex) {
        if (mat.tex.base != null) m.map = ext.material.texture(mat.tex.base, mat);
        if (mat.blend === 'blend') {
          m.transparent = true;
          m.opacity = mat.opacity;
        }
      }
    }
    return m;
  }
  function pvDraw(canvas, mat) {
    if (!pvInit()) return;
    const m = pvMaterial(mat);
    PV.mesh.material = m;
    PV.r.setClearColor(0x000000, 0);
    PV.r.render(PV.scene, PV.cam);
    if (m.userData.tn) {
      const p = programInfo(PV.r, m);
      if (p && p.diagnostics && p.diagnostics.runnable === false) {
        failMat(m, p.diagnostics);
        setTimeout(() => {
          ext.material.invalidate(m.userData.tn.matId);
          UI.refreshAll();
        }, 0);
      }
    }
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.drawImage(PV.r.domElement, 0, 0, canvas.width, canvas.height);
    for (const k of ['map']) if (m[k] && !m.userData.tn) m[k].dispose();
    m.dispose();
  }
  // プレビューの描き直し(まとめて1回)
  function schedulePreview() {
    if (PV.timer) return;
    PV.timer = setTimeout(() => {
      PV.timer = 0;
      for (const t of [...PV.targets]) {
        if (!t.canvas.isConnected) {
          PV.targets.delete(t);
          continue;
        }
        pvDraw(t.canvas, t.get());
      }
    }, 60);
  }
  function pvBind(canvas, get) {
    for (const t of PV.targets) if (t.canvas === canvas) {
      t.get = get;
      schedulePreview();
      return;
    }
    PV.targets.add({ canvas, get });
    schedulePreview();
  }

  /* ============================ 6. ワールド ============================ */
  // ワールドのノード(scene.data.world.nodes)を 1024×512 の等距円筒画像に描き、PMREM で環境照明に、立方体の背景にする。
  // 保存は ext.sceneData.world.nodes に入る(world のほかのキーは Phase 7 のもの。触らない)。graph.on が true のときだけ使う。
  const WORLD = { rt: null, env: null, bg: null, timer: 0, apply: true, applied: false, status: { errors: [], warns: [] }, listeners: new Set(), lastKey: '' };
  const worldGraph = () => {
    const w = ext.sceneData.world;
    return w && w.nodes && Array.isArray(w.nodes.nodes) ? w.nodes : null;
  };
  function worldEnsure() {
    if (!ext.sceneData.world || typeof ext.sceneData.world !== 'object') ext.sceneData.world = {};
    if (!worldGraph()) ext.sceneData.world.nodes = defaultWorldGraph();
    return worldGraph();
  }
  function worldClear() {
    const scene = ext.viewport.scene();
    if (scene && WORLD.applied) {
      if (WORLD.env && scene.environment === WORLD.env.texture) scene.environment = null;
      if (WORLD.bg && scene.background === WORLD.bg.texture) scene.background = null;
    }
    WORLD.applied = false;
    for (const k of ['rt', 'env', 'bg']) if (WORLD[k]) {
      WORLD[k].dispose();
      WORLD[k] = null;
    }
    ext.viewport.invalidate();
  }
  const WVS = 'varying vec2 vUv0; void main() { vUv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  function worldRender() {
    const T = T3();
    const r = ext.viewport.renderer();
    if (!T || !r) return;
    const g = worldGraph();
    if (!g || !g.on) {
      if (WORLD.env || WORLD.rt) worldClear();
      WORLD.status = { errors: [], warns: [] };
      WORLD.listeners.forEach((f) => f());
      return;
    }
    const res = compileTree(g, { mode: 'world', imgOf: resolveImg });
    WORLD.status = { errors: res.errors, warns: res.warns };
    if (res.errors.length) {
      WORLD.listeners.forEach((f) => f());
      return;
    }
    const uniforms = { nC: { value: res.pool.slice() } };
    res.texs.forEach((t, i) => {
      const im = ext.image.get(t.imgId);
      uniforms['nTex' + i] = { value: im ? getTex(T, im, t.wrap, t.interp) : null };
    });
    const fs = `varying vec2 vUv0;\n${res.lib}\nvoid main() {
  nUv = vUv0; float lon = (vUv0.x - 0.5) * 6.2831853; float lat = (vUv0.y - 0.5) * 3.1415927;
  nDir = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon)); nPosW = nDir; nPosO = nDir; nNrmW = nDir; nObjW = vec3(0.0);
  ${res.code}
  gl_FragColor = vec4(max(nsv.emit, vec3(0.0)), 1.0);
}`;
    const mat = new T.ShaderMaterial({ uniforms, vertexShader: WVS, fragmentShader: fs, depthTest: false, depthWrite: false });
    mat.extensions = { derivatives: true };
    mat.toneMapped = false;
    const scene = new T.Scene();
    scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), mat));
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const half = r.capabilities.isWebGL2 && r.extensions.has('EXT_color_buffer_float');
    if (!WORLD.rt) WORLD.rt = new T.WebGLRenderTarget(1024, 512, { type: half ? T.HalfFloatType : T.UnsignedByteType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, depthBuffer: false });
    const old = r.getRenderTarget();
    r.setRenderTarget(WORLD.rt);
    r.render(scene, cam);
    r.setRenderTarget(old);
    mat.dispose();
    const pm = new T.PMREMGenerator(r);
    if (WORLD.env) WORLD.env.dispose();
    WORLD.env = pm.fromEquirectangular(WORLD.rt.texture);
    pm.dispose();
    if (WORLD.bg) WORLD.bg.dispose();
    WORLD.bg = new T.WebGLCubeRenderTarget(512);
    WORLD.bg.fromEquirectangularTexture(r, WORLD.rt.texture);
    worldApply();
    WORLD.listeners.forEach((f) => f());
  }
  function worldApply() {
    const sc = ext.viewport.scene();
    if (!sc || !WORLD.env) return;
    if (WORLD.apply) {
      sc.environment = WORLD.env.texture;
      sc.background = WORLD.bg.texture;
      WORLD.applied = true;
    }
    ext.viewport.invalidate();
  }
  const worldSchedule = () => {
    if (WORLD.timer) return;
    WORLD.timer = setTimeout(() => {
      WORLD.timer = 0;
      try {
        worldRender();
      } catch (e) {
        console.error('[three-nodes] ワールドの描画に失敗しました', e);
        WORLD.status = { errors: [{ msg: 'ワールドを描けませんでした: ' + e.message }], warns: [] };
      }
    }, 60);
  };

  /* ============================ 7. ベイク ============================ */
  const BAKE_CH = { base: ['ベースカラー', 'nsv.col'], emit: ['発光', 'nsv.emit'], rough: ['粗さ', 'vec3(nsv.rough)'], metal: ['メタリック', 'vec3(nsv.metal)'], normal: ['ノーマル(接空間)', null] };
  const BVS = 'varying vec2 nUv; varying vec3 nPosW; varying vec3 nPosO; varying vec3 nNrmW; varying vec3 nObjW;\nvoid main() { nUv = uv; nPosO = position; nPosW = (modelMatrix * vec4(position, 1.0)).xyz; nNrmW = normalize(mat3(modelMatrix) * normal); nObjW = modelMatrix[3].xyz; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }';
  // 縁のにじみ補正: 描いた部分の色を、まわりの空きへ margin ピクセル広げる
  function dilate(px, w, h, margin) {
    let cur = px;
    for (let it = 0; it < margin; it++) {
      const nxt = cur.slice();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (cur[i + 3]) continue;
        let r = 0, g = 0, b = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const j = (yy * w + xx) * 4;
          if (cur[j + 3]) { r += cur[j]; g += cur[j + 1]; b += cur[j + 2]; n++; }
        }
        if (n) { nxt[i] = r / n; nxt[i + 1] = g / n; nxt[i + 2] = b / n; nxt[i + 3] = 255; }
      }
      cur = nxt;
    }
    return cur;
  }
  // opts: { id: オブジェクトid, slot, channels:['base',..], size:256..4096, margin }
  function bake(opts) {
    opts = opts || {};
    const T = T3();
    const r = ext.viewport.renderer();
    if (!T || !r) throw Error('3Dエディターを開いてからベイクしてください');
    const e = ext.core.entry(opts.id);
    if (!e) throw Error('ベイクするオブジェクトがありません');
    const slot = clamp(opts.slot | 0, 0, Math.max(0, e.slots.length - 1));
    const mat = ext.material.get(e.slots[slot]);
    if (!mat || !mat.nodes || mat.nodes.off) throw Error('このマテリアルはノードを使っていません。「ノードを使う」をオンにしてください');
    const geo = e.mesh.geometry;
    if (!geo || !geo.attributes.uv || !geo.attributes.position) throw Error('UVのないメッシュはベイクできません');
    const maxTex = Math.min(4096, r.capabilities.maxTextureSize || 2048);
    const size = clamp(Math.round(num(opts.size, 1024)), 64, maxTex);
    const margin = clamp(Math.round(num(opts.margin, 4)), 0, 32);
    const chans = (opts.channels && opts.channels.length ? opts.channels : ['base']).filter((c) => BAKE_CH[c]);
    const res = compileTree(mat.nodes, { mode: 'shader', imgOf: resolveImg });
    if (res.errors.length) throw Error('ノードにエラーがあります: ' + res.errors[0].msg);
    const rt = new T.WebGLRenderTarget(size, size, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, depthBuffer: false });
    const oldRT = r.getRenderTarget();
    const oldCol = new T.Color();
    r.getClearColor(oldCol);
    const oldA = r.getClearAlpha();
    const made = {};
    try {
      e.mesh.updateWorldMatrix(true, false);
      for (const ch of chans) {
        const uniforms = { nC: { value: res.pool.slice() } };
        res.texs.forEach((t, i) => {
          const im = ext.image.get(t.imgId);
          uniforms['nTex' + i] = { value: im ? getTex(T, im, t.wrap, t.interp) : null };
        });
        const outExpr = ch === 'normal'
          ? `vec3 bN = normalize(nNrmW); vec3 q0 = dFdx(nPosW); vec3 q1 = dFdy(nPosW); vec2 s0 = dFdx(nUv); vec2 s1 = dFdy(nUv);
  vec3 bT = normalize(q0 * s1.y - q1 * s0.y + vec3(1e-9)); vec3 bB = normalize(cross(bN, bT)); if (dot(bB, q1 * s0.x - q0 * s1.x) < 0.0) bB = -bB;
  vec3 tn = vec3(dot(nsv.nrm, bT), dot(nsv.nrm, bB), dot(nsv.nrm, bN)); vec3 bakeOut = clamp(tn * 0.5 + 0.5, 0.0, 1.0);`
          : `vec3 bakeOut = clamp(${BAKE_CH[ch][1]}, 0.0, 1.0);`;
        const fs = `#define N_BAKE\n${res.lib}\nvoid main() {\n  ${res.code}\n  ${outExpr}\n  gl_FragColor = vec4(bakeOut, 1.0);\n}`;
        const mt = new T.ShaderMaterial({ uniforms, vertexShader: BVS, fragmentShader: fs, side: T.DoubleSide, depthTest: false, depthWrite: false });
        mt.extensions = { derivatives: true };
        mt.toneMapped = false;
        const n = Math.max(1, e.slots.length);
        const hidden = new T.MeshBasicMaterial({ visible: false });
        const arr = [];
        for (let i = 0; i < n; i++) arr.push(i === slot ? mt : hidden);
        const mesh = new T.Mesh(geo, n === 1 ? mt : arr);
        mesh.matrixAutoUpdate = false;
        mesh.matrixWorld.copy(e.mesh.matrixWorld);
        mesh.frustumCulled = false;
        const sc = new T.Scene();
        sc.add(mesh);
        r.setRenderTarget(rt);
        r.setClearColor(0x000000, 0);
        r.clear();
        r.render(sc, new T.OrthographicCamera(-1, 1, 1, -1, 0, 1));
        const buf = new Uint8Array(size * size * 4);
        r.readRenderTargetPixels(rt, 0, 0, size, size, buf);
        mt.dispose();
        hidden.dispose();
        let px = dilate(buf, size, size, margin);
        const cv = document.createElement('canvas');
        cv.width = cv.height = size;
        const cx = cv.getContext('2d');
        const img = cx.createImageData(size, size);
        const fillN = ch === 'normal' ? [128, 128, 255] : [0, 0, 0];
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const s = ((size - 1 - y) * size + x) * 4; // 縦を反転(画像の上が V=1)
          const d = (y * size + x) * 4;
          if (px[s + 3]) { img.data[d] = px[s]; img.data[d + 1] = px[s + 1]; img.data[d + 2] = px[s + 2]; }
          else { img.data[d] = fillN[0]; img.data[d + 1] = fillN[1]; img.data[d + 2] = fillN[2]; }
          img.data[d + 3] = 255;
        }
        cx.putImageData(img, 0, 0);
        const id = ext.image.add(cv, `${mat.name}_${BAKE_CH[ch][0].replace(/\(.*\)/, '')}`, null);
        if (id != null) made[ch] = id;
      }
    } finally {
      r.setRenderTarget(oldRT);
      r.setClearColor(oldCol, oldA);
      rt.dispose();
    }
    return made;
  }

  /* ============================ 8. コスチューム連携 ============================ */
  // コスチュームのデータは、コスチュームエディターの SPS(スプライトの配列)を読み取るだけ。ピクセルは複製して取り込み、link:{sprite,costume} を覚えて「更新」で取り直す。
  const spriteList = () => {
    try {
      if (typeof spSave === 'function') spSave();
    } catch (e) { /* 読み取りだけなので無視 */ }
    return typeof SPS !== 'undefined' && Array.isArray(SPS) ? SPS : [];
  };
  function costumeCanvas(c, maxSide) {
    const w = Math.max(1, Math.round(c.w || 480));
    const h = Math.max(1, Math.round(c.h || 360));
    const k = Math.min(1, (maxSide || 2048) / Math.max(w, h));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * k));
    cv.height = Math.max(1, Math.round(h * k));
    const core = global.__AE_CORE__;
    if (c.k === 'b' && c.bc) {
      cv.getContext('2d').drawImage(c.bc, 0, 0, cv.width, cv.height);
      return cv;
    }
    if (core && core.cosThumb) {
      core.cosThumb(cv, c);
      return cv;
    }
    throw Error('このコスチュームを画像にできません(アニメーションエディターが読み込まれていません)');
  }
  const findCostume = (link) => {
    if (!link) return null;
    const sp = spriteList().find((s) => !!s.stage === !!link.stage && (s.stage || s.n === link.sprite));
    const c = sp && sp.cs && sp.cs.find((x) => x.n === link.costume);
    return c ? { sp, c } : null;
  };
  function pickCostume() {
    return new Promise((resolve) => {
      const sps = spriteList().filter((s) => s.cs && s.cs.length);
      if (!sps.length) {
        ext.ui.toast('コスチュームがありません。コスチュームエディターで作ってください', 4000);
        resolve(null);
        return;
      }
      const body = document.createElement('div');
      body.className = 'tn-cospick';
      let done = false;
      let dlg = null;
      for (const sp of sps) {
        const h = document.createElement('div');
        h.className = 'tn-cosh';
        h.textContent = sp.stage ? 'ステージ' : sp.n;
        body.append(h);
        const row = document.createElement('div');
        row.className = 'tn-cosrow';
        for (const c of sp.cs) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'tn-costile';
          b.title = c.n;
          const cv = document.createElement('canvas');
          cv.width = 72;
          cv.height = 54;
          try {
            if (global.__AE_CORE__) global.__AE_CORE__.cosThumb(cv, c);
          } catch (e) { /* サムネイルが描けなくても選べる */ }
          const nm = document.createElement('span');
          nm.textContent = c.n;
          b.append(cv, nm);
          b.onclick = () => {
            try {
              const canvas = costumeCanvas(c);
              done = true;
              resolve({ canvas, name: c.n, link: { sprite: sp.n, costume: c.n, stage: !!sp.stage } });
            } catch (err) {
              done = true;
              ext.ui.toast(err.message, 4000);
              resolve(null);
            }
            if (dlg) dlg.close('pick');
          };
          row.append(b);
        }
        body.append(row);
      }
      dlg = ext.ui.dialog({ title: 'コスチュームから画像を取り込む', body, width: 560, buttons: [{ label: 'キャンセル' }], onClose: () => { if (!done) resolve(null); } });
    });
  }
  // 画像を使っているノードのマテリアル(と、ワールド)を、作り直す
  function touchImageUsers(imgId) {
    dropTexOfImage(imgId);
    const uses = (g) => allGraphs(g).some((gg) => gg.nodes.some((n) => n.props && (n.props.img === imgId) && NODES[n.type] && NODES[n.type].props.some((p) => p.t === 'img')));
    for (const m of ext.material.list()) if (m.nodes && uses(m.nodes)) {
      COMP.delete(m.id);
      refreshMat(m.id);
    }
    const w = worldGraph();
    if (w && uses(w)) worldSchedule();
  }
  function imageLinkUpdate(imgId) {
    const im = ext.image.get(imgId);
    if (!im || !im.link) throw Error('この画像はコスチュームと連携していません');
    const f = findCostume(im.link);
    if (!f) throw Error(`コスチューム「${im.link.costume}」(スプライト「${im.link.sprite}」)が見つかりません`);
    const cv = costumeCanvas(f.c);
    ext.image.update(imgId, cv);
    touchImageUsers(imgId);
    return true;
  }
  /* ---- 無圧縮 ZIP(コスチュームZIP送信用) ---- */
  const CRC_T = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  const crc32 = (u8) => {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  function zipStore(files) {
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let off = 0;
    const u16 = (v) => [v & 255, (v >> 8) & 255];
    const u32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
    for (const [name, data] of files) {
      const nb = enc.encode(name);
      const crc = crc32(data);
      const head = new Uint8Array([0x50, 0x4b, 3, 4, ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0)]);
      chunks.push(head, nb, data);
      central.push(new Uint8Array([0x50, 0x4b, 1, 2, ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(0), ...u16(0x21), ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nb.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(off)]), nb);
      off += head.length + nb.length + data.length;
    }
    const csz = central.reduce((s, a) => s + a.length, 0);
    const end = new Uint8Array([0x50, 0x4b, 5, 6, ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(csz), ...u32(off), ...u16(0)]);
    return new Blob([...chunks, ...central, end], { type: 'application/zip' });
  }
  const canvasPng = (cv) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(Error('PNGにできませんでした'))), 'image/png'));
  // 画像をコスチューム(ビットマップ)としてコスチュームエディターへ送り、その画面に切り替える
  async function sendToCostumeEditor(imgId) {
    const im = ext.image.get(imgId);
    if (!im) throw Error('画像がありません');
    const cv = document.createElement('canvas');
    cv.width = im.el.width || im.el.naturalWidth;
    cv.height = im.el.height || im.el.naturalHeight;
    cv.getContext('2d').drawImage(im.el, 0, 0);
    const png = new Uint8Array(await (await canvasPng(cv)).arrayBuffer());
    const name = String(im.name || '画像').slice(0, 60);
    const man = {
      format: 'EditorS-costumes', version: 1, app: 'EditorS', exportedAt: new Date().toISOString(),
      sprite: { name: '3Dテクスチャ', stage: false, currentCostume: 0 },
      costumes: [{ id: 'c001', index: 0, name, file: 'costume_001.png', format: 'png', type: 'bitmap', width: cv.width, height: cv.height, rotationCenterX: cv.width / 2, rotationCenterY: cv.height / 2, bitmapResolution: 1 }],
    };
    const blob = zipStore([['manifest.json', new TextEncoder().encode(JSON.stringify(man, null, 2))], ['costume_001.png', png]]);
    const io = global.CEIO;
    if (!io || !io.czin) {
      // 退避: PNG をダウンロード
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
      a.download = name + '.png';
      document.body.append(a);
      a.click();
      a.remove();
      ext.ui.toast('コスチュームエディターに送れないため、PNGをダウンロードしました', 5000);
      return false;
    }
    if (global.PaintNav) global.PaintNav.go('costume');
    await io.czin(new File([blob], name + '_costumes.zip', { type: 'application/zip' }));
    // 取り込まれた場所を探して、更新できるようにリンクを付ける
    for (const sp of spriteList().slice().reverse()) {
      const c = sp.cs && sp.cs.find((x) => x.n === name);
      if (c) {
        im.link = { sprite: sp.n, costume: c.n, stage: !!sp.stage };
        break;
      }
    }
    return true;
  }

  /* ============================ 9. ノードエディターの画面 ============================ */
  const CSS = `
#three-editor .tn-ed{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--te-bg);outline:none;position:relative}
#three-editor .tn-bar{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px 6px;background:var(--te-hd);border-bottom:1px solid var(--te-bd);flex:none;-webkit-user-select:none;user-select:none}
#three-editor .tn-b{min-height:34px;min-width:34px;padding:0 9px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;cursor:pointer;white-space:nowrap}
#three-editor .tn-b:hover:not(:disabled){background:#ffffff1f}
#three-editor .tn-b[aria-pressed="true"]{background:var(--te-ac);color:#fff;border-color:transparent}
#three-editor .tn-b:disabled{opacity:.38;cursor:default}
#three-editor .tn-sep{width:1px;align-self:stretch;background:#ffffff26;margin:0 2px}
#three-editor .tn-tt{font-size:12px;color:var(--te-dim);max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .tn-bar input[type=text]{min-height:32px;width:120px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .tn-cv{position:relative;flex:1;min-height:0;overflow:hidden;touch-action:none;background:#2b2b2b radial-gradient(#ffffff14 1px,transparent 1px) 0 0/22px 22px;-webkit-user-select:none;user-select:none}
#three-editor .tn-world{position:absolute;left:0;top:0;transform-origin:0 0}
#three-editor .tn-links{position:absolute;left:0;top:0;width:1px;height:1px;overflow:visible;pointer-events:none;z-index:2}
#three-editor .tn-links path{fill:none;stroke-width:2.4;stroke-linecap:round}
#three-editor .tn-links path.tn-tmp{stroke-dasharray:6 4;opacity:.85}
#three-editor .tn-nodes{position:absolute;left:0;top:0;z-index:3}
#three-editor .tn-node{position:absolute;width:190px;border-radius:7px;background:#3d3d3d;border:1px solid #151515;box-shadow:0 2px 8px #0009;font-size:12px;color:var(--te-tx)}
#three-editor .tn-node.sel{border-color:#ffb43c;box-shadow:0 0 0 1px #ffb43c,0 2px 8px #0009}
#three-editor .tn-node.mute{opacity:.55}
#three-editor .tn-node.err{border-color:#ff4d4d;box-shadow:0 0 0 2px #ff4d4d88}
#three-editor .tn-nh{display:flex;align-items:center;gap:4px;min-height:26px;padding:0 6px;border-radius:6px 6px 0 0;background:var(--hc,#555);color:#fff;font-weight:600;cursor:grab;touch-action:none}
#three-editor .tn-nh .tn-nt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .tn-nh button{flex:none;width:24px;height:24px;padding:0;border:0;border-radius:4px;background:#ffffff1f;color:#fff;font-size:11px;cursor:pointer}
#three-editor .tn-nb{padding:4px 0 6px}
#three-editor .tn-r{position:relative;display:flex;align-items:center;gap:4px;min-height:24px;padding:1px 10px}
#three-editor .tn-r.tn-o{justify-content:flex-end}
#three-editor .tn-r .tn-l{flex:none;max-width:84px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#cfcfcf}
#three-editor .tn-r.tn-i .tn-ed1{flex:1;min-width:0}
#three-editor .tn-sk{position:absolute;top:50%;width:12px;height:12px;margin-top:-6px;border-radius:50%;border:1px solid #000;background:var(--c,#999);cursor:crosshair;touch-action:none;z-index:1}
#three-editor .tn-sk::after{content:"";position:absolute;inset:calc(-1 * min(11px, 10px / var(--tz,1)))}
#three-editor .tn-i .tn-sk{left:-7px}
#three-editor .tn-o .tn-sk{right:-7px}
#three-editor .tn-sk.hot{box-shadow:0 0 0 3px #ffb43c}
#three-editor .tn-sk.ok{box-shadow:0 0 0 3px #7fe08a}
#three-editor .tn-node input[type=number],#three-editor .tn-node input[type=text],#three-editor .tn-node select{min-height:26px;min-width:0;width:100%;padding:0 4px;border:1px solid #1a1a1a;border-radius:4px;background:#2a2a2a;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .tn-node input[type=color]{width:100%;min-height:24px;padding:0;border:1px solid #1a1a1a;border-radius:4px;background:#2a2a2a}
#three-editor .tn-vec{display:flex;gap:2px;flex:1;min-width:0}
#three-editor .tn-vec input{flex:1;min-width:0;padding:0 2px !important}
#three-editor .tn-pr{display:flex;align-items:center;gap:6px;padding:2px 10px}
#three-editor .tn-pr>span{flex:none;color:#cfcfcf;max-width:70px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .tn-pr>*:last-child{flex:1;min-width:0}
#three-editor .tn-img{padding:2px 10px;display:flex;flex-direction:column;gap:4px}
#three-editor .tn-img canvas{width:100%;height:auto;max-height:90px;border-radius:4px;background:#222 repeating-conic-gradient(#2c2c2c 0 25%,#242424 0 50%) 0 0/12px 12px;display:block;object-fit:contain}
#three-editor .tn-mini{display:flex;flex-wrap:wrap;gap:3px}
#three-editor .tn-mini button{min-height:28px;padding:0 6px;border:1px solid #ffffff2e;border-radius:5px;background:#ffffff0d;color:var(--te-tx);font-size:11px;cursor:pointer}
#three-editor .tn-ramp{padding:2px 10px;display:flex;flex-direction:column;gap:3px}
#three-editor .tn-ramp .tn-rr{display:flex;gap:3px;align-items:center}
#three-editor .tn-ramp .tn-bar2{height:14px;border-radius:3px;border:1px solid #1a1a1a}
#three-editor .tn-err{margin:4px 8px 2px;padding:3px 6px;border-radius:4px;background:#5b1d1d;color:#ffd0d0;font-size:11px;line-height:1.4;-webkit-user-select:text;user-select:text}
#three-editor .tn-frame{position:absolute;border-radius:8px;background:#ffffff12;border:1px dashed #ffffff55;z-index:1}
#three-editor .tn-frame.sel{border-color:#ffb43c}
#three-editor .tn-frame .tn-fh{display:flex;gap:4px;padding:3px 6px;color:#ddd;font-weight:600;cursor:grab;touch-action:none}
#three-editor .tn-frame .tn-fh input{flex:1;min-height:24px;border:0;background:transparent;color:#ddd;font:inherit;font-weight:600;-webkit-user-select:text;user-select:text}
#three-editor .tn-reroute{width:30px;height:16px;min-height:16px;border-radius:8px;background:#555;box-shadow:none;cursor:grab;touch-action:none}
#three-editor .tn-reroute .tn-sk{top:50%}
#three-editor .tn-reroute .tn-sk.si{left:-7px}
#three-editor .tn-reroute .tn-sk.so{right:-7px}
#three-editor .tn-box{position:absolute;border:1px dashed #ffb43c;background:#ffb43c1f;z-index:5;pointer-events:none}
#three-editor .tn-knife{position:absolute;z-index:5;pointer-events:none;left:0;top:0;width:100%;height:100%}
#three-editor .tn-empty{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:20px;text-align:center;color:#cfcfcf;line-height:1.7;z-index:6;background:var(--te-bg)}
#three-editor .tn-empty .tn-b{min-height:40px;padding:0 16px;background:var(--te-ac);color:#fff}
#three-editor .tn-menu{position:absolute;z-index:8;width:240px;max-height:80%;display:flex;flex-direction:column;border-radius:8px;background:#363636;border:1px solid #1a1a1a;box-shadow:0 8px 24px #000a}
#three-editor .tn-menu input{margin:6px;min-height:34px;padding:0 8px;border:1px solid #4a4a4a;border-radius:6px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .tn-menu .tn-ml{overflow:auto;padding:0 0 6px}
#three-editor .tn-menu .tn-mc{padding:6px 10px 2px;font-size:11px;color:var(--te-dim)}
#three-editor .tn-menu button{display:block;width:100%;min-height:34px;padding:0 14px;border:0;background:transparent;color:var(--te-tx);font-size:13px;text-align:left;cursor:pointer}
#three-editor .tn-menu button:hover{background:#ffffff1a}
#three-editor .tn-msg{white-space:pre-line;padding:4px 8px;font-size:12px;color:#ffd9a0;background:#4a3a1a;flex:none}
#three-editor .tn-cospick{max-height:60vh;overflow:auto}
#three-editor .tn-cosh{margin:8px 0 4px;font-weight:600}
#three-editor .tn-cosrow{display:flex;flex-wrap:wrap;gap:6px}
#three-editor .tn-costile{width:92px;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:11px;cursor:pointer}
#three-editor .tn-costile canvas{width:72px;height:54px;background:#222}
#three-editor .tn-costile span{max-width:84px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .tn-ps{display:flex;flex-direction:column;gap:6px}
#three-editor .tn-ps .tn-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#three-editor .tn-ps canvas.tn-pv{width:112px;height:112px;border-radius:8px;background:#222 repeating-conic-gradient(#2c2c2c 0 25%,#242424 0 50%) 0 0/12px 12px}
#three-editor .tn-ps .tn-note{font-size:11px;color:var(--te-dim);line-height:1.5}
#three-editor .tn-ps .tn-bad{font-size:11px;color:#ff9a9a;line-height:1.5;-webkit-user-select:text;user-select:text}
#three-editor .tn-ps .tn-warn{font-size:11px;color:#ffd9a0;line-height:1.5}
#three-editor .tn-sw{display:flex;align-items:center;gap:8px;min-height:34px;cursor:pointer}
#three-editor .tn-sw input{width:20px;height:20px}
#three-editor .tn-bk label{display:flex;align-items:center;gap:6px;min-height:30px}
#three-editor .tn-bk select,#three-editor .tn-bk input[type=number]{min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit}
@media (min-width:821px){#three-editor[data-ws="shading"] .te-timeline{display:none}}
#three-editor[data-ws="shading"] .te-body{--th:340px}
`;

  // 画面の状態(保存はしない。表示位置だけ ext.serial で保存する)
  const ED = { el: null, cv: null, world: null, nodesEl: null, svg: null, bar: null, emptyEl: null, tree: 'shader', path: [], sel: new Set(), tool: 'select', pending: null, views: new Map(), lastKey: '', drag: null, menu: null, clip: null, msg: '', spaceDown: false, pointers: new Map(), mouse: { x: 0, y: 0 } };
  const SK = new Map(); // 'nid:sock:i|o' → { x, y }(ワールド座標のソケット位置)

  const activeEntry = () => {
    const s = ext.objects.selection();
    return s.active != null ? ext.core.entry(s.active) : null;
  };
  const activeSlotMatId = () => {
    const e = activeEntry();
    if (!e || !e.slots.length) return null;
    const i = clamp(e.aslot | 0, 0, e.slots.length - 1);
    return e.slots[i] == null ? null : e.slots[i];
  };
  const ctxMat = () => (ED.tree === 'shader' && activeSlotMatId() != null ? ext.material.get(activeSlotMatId()) : null);
  function ctxRoot() {
    if (ED.tree === 'world') return worldGraph();
    const m = ctxMat();
    return m && m.nodes ? m.nodes : null;
  }
  function ctxGraph() {
    const root = ctxRoot();
    if (!root) return null;
    let g = root;
    for (const gid of ED.path) {
      g = root.groups[gid];
      if (!g) return null;
    }
    return g;
  }
  const viewKey = () => `${ED.tree}:${ED.tree === 'shader' ? activeSlotMatId() : 'w'}:${ED.path.join('/')}`;
  function getView() {
    const k = viewKey();
    if (!ED.views.has(k)) ED.views.set(k, { x: 60, y: 60, z: 1 });
    return ED.views.get(k);
  }
  const applyView = () => {
    const v = getView();
    if (ED.world) {
      ED.world.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.z})`;
      ED.world.style.setProperty('--tz', v.z);
    }
    if (ED.cv) ED.cv.style.backgroundPosition = `${v.x}px ${v.y}px`;
    if (ED.cv) ED.cv.style.backgroundSize = `${22 * v.z}px ${22 * v.z}px`;
  };
  const toWorld = (cx, cy) => {
    const r = ED.cv.getBoundingClientRect();
    const v = getView();
    return { x: (cx - r.left - v.x) / v.z, y: (cy - r.top - v.y) / v.z };
  };

  // ---- 編集の共通口: fn で書き換え → 整える → 反映 → 履歴 ----
  function afterEdit(label, o) {
    o = o || {};
    if (ED.tree === 'shader') {
      const id = activeSlotMatId();
      if (id != null) {
        COMP.delete(id);
        refreshMat(id);
      }
    } else worldSchedule();
    if (!o.noRender) renderAll();
    if (!o.noCommit) ext.history.commit(label);
    UI.refreshProps();
  }
  function edit(label, fn, o) {
    const root = ctxRoot();
    const g = ctxGraph();
    if (!root || !g) return false;
    const r = fn(root, g);
    if (r === false) return false;
    normalize(root);
    afterEdit(label, o);
    return true;
  }
  const errOf = (root, g, nid) => {
    if (g !== root) return null;
    const msgs = [];
    const st = ED.tree === 'shader' ? STAT.get(activeSlotMatId()) : WORLD.status;
    if (st) for (const e of st.errors) if (e.nid === nid && !e.path) msgs.push(e.msg);
      else if (e.path && e.path.startsWith('g' + nid + '_')) msgs.push('グループの中: ' + e.msg);
    if (ED.tree === 'shader') {
      const f = FAIL.get(activeSlotMatId());
      if (f && f.nids) for (const k of f.nids) {
        const m = /^(?:g(\d+)_)?/.exec(k);
        const rootId = m && m[1] ? +m[1] : +k;
        if (rootId === nid) msgs.push('GLSLのエラー: ' + (f.log.split('\n').find((l) => l.includes('ERROR')) || '').slice(0, 160));
      }
    }
    return msgs.length ? [...new Set(msgs)].join('\n') : null;
  };
  const CATCOL = { input: '#7a4a4a', shader: '#2f7a46', texture: '#8a6a2a', color: '#7a7a2a', vector: '#4a4a96', converter: '#2f6f7a', world: '#5a4a8a', layout: '#555', group: '#3f6a3f' };

  /* ---- ノードの HTML ---- */
  function inEditorHtml(n, s) {
    const v = n.inputs && n.inputs[s.k] !== undefined ? n.inputs[s.k] : s.d;
    const a = `data-nid="${n.id}" data-k="${s.k}"`;
    if (s.t === 'float') {
      return `<input class="tn-in tn-ed1" type="number" ${a} step="${s.step || 0.1}" ${s.min != null ? `min="${s.min}"` : ''} ${s.max != null ? `max="${s.max}"` : ''} value="${isNum(+v) ? +v : 0}" aria-label="${esc(s.l)}">`;
    }
    if (s.t === 'color') return `<input class="tn-in tn-ed1" type="color" ${a} value="${hexOk(v) ? v : '#808080'}" aria-label="${esc(s.l)}">`;
    if (s.t === 'vector') {
      if (v && !Array.isArray(v) && v.g) return '';
      const arr = Array.isArray(v) ? v : [0, 0, 0];
      return `<span class="tn-vec tn-ed1">${[0, 1, 2].map((i) => `<input class="tn-in" type="number" ${a} data-i="${i}" step="${s.step || 0.1}" value="${num(arr[i])}" aria-label="${esc(s.l)} ${'XYZ'[i]}">`).join('')}</span>`;
    }
    return '';
  }
  function propHtml(n, D, p) {
    const v = propVal(n, D, p.k);
    const a = `data-nid="${n.id}" data-p="${p.k}"`;
    if (p.t === 'enum') return `<div class="tn-pr"><span>${esc(p.l)}</span><select class="tn-in" ${a}>${p.opts.map((o) => `<option value="${o[0]}"${o[0] === v ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select></div>`;
    if (p.t === 'num') return `<div class="tn-pr"><span>${esc(p.l)}</span><input class="tn-in" type="number" ${a} step="${p.step || 0.1}" value="${num(v)}"></div>`;
    if (p.t === 'bool') return `<div class="tn-pr"><span>${esc(p.l)}</span><input class="tn-in" type="checkbox" ${a}${v ? ' checked' : ''} style="width:20px;flex:none"></div>`;
    if (p.t === 'color') return `<div class="tn-pr"><span>${esc(p.l)}</span><input class="tn-in" type="color" ${a} value="${hexOk(v) ? v : '#808080'}"></div>`;
    if (p.t === 'img') {
      const im = resolveImg(n);
      const opts = ext.image.list().map((i) => `<option value="${i.id}"${im && im.id === i.id ? ' selected' : ''}>${esc(i.name)}</option>`).join('');
      const srcs = `<button type="button" data-a="imgload" data-nid="${n.id}">読み込む</button><button type="button" data-a="imgcos" data-nid="${n.id}">コスチューム</button>${im && im.link ? `<button type="button" data-a="imgupd" data-nid="${n.id}" title="コスチュームから取り直します">更新</button>` : ''}${im ? `<button type="button" data-a="imgdraw" data-nid="${n.id}" title="この画像をコスチュームエディターで描き直します">描く</button>` : ''}`;
      return `<div class="tn-img"><canvas class="tn-th" width="160" height="90" data-nid="${n.id}"></canvas><select class="tn-in" ${a}><option value="">(画像なし)</option>${opts}</select><div class="tn-mini">${srcs}</div></div>`;
    }
    if (p.t === 'ramp') {
      const st = ((v && v.stops) || []).slice();
      const grad = st.slice().sort((x, y) => x[0] - y[0]).map((s) => `${s[1]} ${clamp(+s[0], 0, 1) * 100}%`).join(',');
      return `<div class="tn-ramp"><div class="tn-bar2" style="background:linear-gradient(90deg,${grad || '#000,#fff'})"></div>${st.map((s, i) => `<div class="tn-rr"><input class="tn-in" type="number" ${a} data-si="${i}" data-sk="p" step="0.05" value="${num(s[0])}" aria-label="位置"><input class="tn-in" type="color" ${a} data-si="${i}" data-sk="c" value="${hexOk(s[1]) ? s[1] : '#000000'}" aria-label="色"><button type="button" class="tn-b" data-a="rampdel" data-nid="${n.id}" data-si="${i}" style="min-height:26px;min-width:26px;padding:0">×</button></div>`).join('')}<div class="tn-mini"><button type="button" data-a="rampadd" data-nid="${n.id}">＋ 色を追加</button></div></div>`;
    }
    return '';
  }
  function ifaceHtml(n, g, out) {
    const list = (g.iface && (out ? g.iface.outputs : g.iface.inputs)) || [];
    return `<div class="tn-ramp">${list.map((s, i) => `<div class="tn-rr"><input class="tn-in" type="text" data-nid="${n.id}" data-if="${out ? 'o' : 'i'}" data-ik="${s.k}" data-f="l" value="${esc(s.l)}" aria-label="ソケット名"><select class="tn-in" data-nid="${n.id}" data-if="${out ? 'o' : 'i'}" data-ik="${s.k}" data-f="t" aria-label="型">${['float', 'vector', 'color', 'shader'].map((t) => `<option value="${t}"${s.t === t ? ' selected' : ''}>${TY[t].label}</option>`).join('')}</select><button type="button" class="tn-b" data-a="ifdel" data-if="${out ? 'o' : 'i'}" data-ik="${s.k}" style="min-height:26px;min-width:26px;padding:0">×</button></div>`).join('')}<div class="tn-mini"><button type="button" data-a="ifadd" data-if="${out ? 'o' : 'i'}">＋ ソケットを追加</button></div></div>`;
  }
  function nodeHtml(n, root, g, linkedTo, linkedFrom) {
    const D = defOf(root, g, n);
    const sel = ED.sel.has(n.id) ? ' sel' : '';
    const col = TY;
    if (D.kind === 'frame') {
      const w = n.props.w || 240;
      const h = n.props.h || 140;
      return `<div class="tn-frame${sel}" data-nid="${n.id}" data-frame="1" style="left:${n.x}px;top:${n.y}px;width:${w}px;height:${h}px"><div class="tn-fh" data-h="1"><input type="text" class="tn-in" data-nid="${n.id}" data-lbl="1" value="${esc(n.label || 'フレーム')}" aria-label="フレームの名前"></div></div>`;
    }
    if (D.kind === 'reroute') {
      const t = sockType(root, g, n, 'out', 'out');
      return `<div class="tn-node tn-reroute${sel}" data-nid="${n.id}" data-h="1" style="left:${n.x}px;top:${n.y}px;--c:${TY[t].col}"><i class="tn-sk si" data-nid="${n.id}" data-k="in" data-d="i" data-t="${t}" style="--c:${TY[t].col}"></i><i class="tn-sk so" data-nid="${n.id}" data-k="out" data-d="o" data-t="${t}" style="--c:${TY[t].col}"></i></div>`;
    }
    const err = errOf(root, g, n.id);
    const coll = !!n.collapsed;
    const title = n.label || D.label;
    let h = `<div class="tn-node${sel}${n.mute ? ' mute' : ''}${err ? ' err' : ''}${coll ? ' coll' : ''}" data-nid="${n.id}" style="left:${n.x}px;top:${n.y}px;--hc:${CATCOL[D.cat] || '#555'}">`;
    h += `<div class="tn-nh" data-h="1"><button type="button" data-a="fold" data-nid="${n.id}" aria-label="折りたたみ" title="折りたたみ">${coll ? '▸' : '▾'}</button><span class="tn-nt">${esc(title)}</span><button type="button" data-a="mute" data-nid="${n.id}" aria-label="ミュート" title="ミュート(M)">${n.mute ? '◌' : '●'}</button></div><div class="tn-nb">`;
    for (const o of D.outs) {
      if (coll && !linkedFrom.has(n.id + ':' + o.k)) continue;
      h += `<div class="tn-r tn-o"><span class="tn-l">${esc(o.l)}</span><i class="tn-sk" data-nid="${n.id}" data-k="${o.k}" data-d="o" data-t="${o.t}" style="--c:${col[o.t].col}"></i></div>`;
    }
    if (!coll) for (const p of D.props) h += propHtml(n, D, p);
    for (const s of D.ins) {
      const linked = linkedTo.has(n.id + ':' + s.k);
      if (coll && !linked) continue;
      const t = s.t;
      h += `<div class="tn-r tn-i"><i class="tn-sk" data-nid="${n.id}" data-k="${s.k}" data-d="i" data-t="${t}" style="--c:${col[t].col}"></i><span class="tn-l">${esc(s.l)}</span>${!linked && !coll && !s.hide && t !== 'shader' ? inEditorHtml(n, s) : ''}</div>`;
    }
    if (!coll) {
      if (D.kind === 'group') h += `<div class="tn-mini" style="padding:4px 10px 0"><button type="button" data-a="enter" data-nid="${n.id}">グループに入る(Tab)</button></div>`;
      if (D.kind === 'groupin') h += ifaceHtml(n, g, false);
      if (D.kind === 'groupout') h += ifaceHtml(n, g, true);
    }
    if (err) h += `<div class="tn-err">${esc(err)}</div>`;
    return h + '</div></div>';
  }

  function renderAll() {
    if (!ED.el) return;
    const root = ctxRoot();
    const g = ctxGraph();
    renderBar();
    const empty = ED.emptyEl;
    if (!root || !g || (ED.tree === 'world' && !root.on) || (ED.tree === 'shader' && root.off)) {
      if (root && !g) ED.path = [];
      ED.nodesEl.innerHTML = '';
      ED.svg.innerHTML = '';
      SK.clear();
      empty.hidden = false;
      empty.innerHTML = emptyHtml();
      return;
    }
    empty.hidden = true;
    for (const id of [...ED.sel]) if (!getNode(g, id)) ED.sel.delete(id);
    const linkedTo = new Set(g.links.map((l) => l.to[0] + ':' + l.to[1]));
    const linkedFrom = new Set(g.links.map((l) => l.from[0] + ':' + l.from[1]));
    const frames = g.nodes.filter((n) => n.type === 'frame');
    const others = g.nodes.filter((n) => n.type !== 'frame');
    ED.nodesEl.innerHTML = [...frames, ...others].map((n) => nodeHtml(n, root, g, linkedTo, linkedFrom)).join('');
    for (const cv of ED.nodesEl.querySelectorAll('canvas.tn-th')) {
      const n = getNode(g, +cv.dataset.nid);
      const im = n && resolveImg(n);
      const c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      if (im) {
        const k = Math.min(cv.width / (im.el.width || im.el.naturalWidth), cv.height / (im.el.height || im.el.naturalHeight));
        const w = (im.el.width || im.el.naturalWidth) * k;
        const h = (im.el.height || im.el.naturalHeight) * k;
        try { c.drawImage(im.el, (cv.width - w) / 2, (cv.height - h) / 2, w, h); } catch (e) { /* 描けなくても続ける */ }
      }
    }
    // タッチでは、小さい要素のタップが近くのボタンに寄せられることがある。ソケットとノードの頭を「タップできる要素」として扱わせる
    for (const el of ED.nodesEl.querySelectorAll('.tn-sk,.tn-nh,.tn-fh')) el.onclick = noop;
    fitFrames();
    measure();
    drawLinks();
    applyView();
  }
  const noop = () => {};
  function emptyHtml() {
    if (ED.tree === 'world') {
      return `<div>ワールドノードは使っていません。<br>背景と環境照明をノードで作ります。</div><button type="button" class="tn-b" data-a="worldon">ワールドノードを使う</button>`;
    }
    const e = activeEntry();
    if (!e) return '<div>オブジェクトを選ぶと、そのマテリアルのノードを編集できます。</div>';
    const m = ctxMat();
    if (!m) return '<div>このオブジェクトにはマテリアルがありません。</div><button type="button" class="tn-b" data-a="newmat">新しいマテリアルを作る</button>';
    return `<div>マテリアル「${esc(m.name)}」は、ノードを使っていません。<br>いまの設定(色・テクスチャなど)と同じ見た目のノードに変換できます。</div><button type="button" class="tn-b" data-a="nodeson">ノードを使う</button>`;
  }
  // フレーム: 中のノードを囲むように大きさを合わせる
  function fitFrames() {
    const root = ctxRoot();
    const g = ctxGraph();
    if (!g) return;
    for (const f of g.nodes) {
      if (f.type !== 'frame') continue;
      const kids = g.nodes.filter((n) => n.frame === f.id);
      const fe = ED.nodesEl.querySelector(`.tn-frame[data-nid="${f.id}"]`);
      if (!kids.length || !fe) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const k of kids) {
        const el = ED.nodesEl.querySelector(`.tn-node[data-nid="${k.id}"]`);
        const w = el ? el.offsetWidth : 190;
        const h = el ? el.offsetHeight : 80;
        x0 = Math.min(x0, k.x); y0 = Math.min(y0, k.y); x1 = Math.max(x1, k.x + w); y1 = Math.max(y1, k.y + h);
      }
      f.x = Math.round(x0 - 20);
      f.y = Math.round(y0 - 40);
      f.props.w = Math.round(x1 - x0 + 40);
      f.props.h = Math.round(y1 - y0 + 60);
      fe.style.left = f.x + 'px';
      fe.style.top = f.y + 'px';
      fe.style.width = f.props.w + 'px';
      fe.style.height = f.props.h + 'px';
    }
    void root;
  }
  function measure() {
    SK.clear();
    for (const sk of ED.nodesEl.querySelectorAll('.tn-sk')) {
      const ne = sk.closest('.tn-node');
      if (!ne) continue;
      let x = 0, y = 0;
      for (let e = sk; e && e !== ne; e = e.offsetParent) {
        x += e.offsetLeft;
        y += e.offsetTop;
      }
      SK.set(`${sk.dataset.nid}:${sk.dataset.k}:${sk.dataset.d}`, { x: parseFloat(ne.style.left) + x + sk.offsetWidth / 2, y: parseFloat(ne.style.top) + y + sk.offsetHeight / 2 });
    }
  }
  const bez = (a, b) => {
    const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
    return `M${a.x},${a.y} C${a.x + dx},${a.y} ${b.x - dx},${b.y} ${b.x},${b.y}`;
  };
  function drawLinks() {
    const root = ctxRoot();
    const g = ctxGraph();
    if (!g) return;
    let h = '';
    for (const l of g.links) {
      const a = SK.get(`${l.from[0]}:${l.from[1]}:o`);
      const b = SK.get(`${l.to[0]}:${l.to[1]}:i`);
      if (!a || !b) continue;
      const fn = getNode(g, l.from[0]);
      const t = fn ? sockType(root, g, fn, l.from[1], 'out') : 'float';
      h += `<path d="${bez(a, b)}" stroke="${TY[t || 'float'].col}"/>`;
    }
    ED.svg.innerHTML = h;
  }
  const socketEl = (nid, k, d) => ED.nodesEl.querySelector(`.tn-sk[data-nid="${nid}"][data-k="${k}"][data-d="${d}"]`);
  const UI = { refreshAll() { renderAll(); UI.refreshProps(); }, refreshProps() {} };

  /* ---- 操作(グラフの書き換え) ---- */
  const NOTE = (t, ms) => ext.ui.toast(t, ms || 3500);
  function useNodes(matId, on) {
    const m = ext.material.get(matId);
    if (!m) return false;
    if (on) {
      if (!m.nodes) m.nodes = graphFromP5(m);
      else delete m.nodes.off;
    } else if (m.nodes) m.nodes.off = true;
    COMP.delete(matId);
    FAIL.delete(matId); // シェーダーの失敗の記録は、切り替えたときにもう一度試せるように消す
    refreshMat(matId);
    ext.history.commit(on ? 'ノードを使う' : 'ノードを使わない');
    ED.path = [];
    ED.sel = new Set();
    UI.refreshAll();
    return true;
  }
  function useWorld(on) {
    const g = worldEnsure();
    g.on = !!on;
    worldSchedule();
    ext.history.commit(on ? 'ワールドノードを使う' : 'ワールドノードを使わない');
    UI.refreshAll();
  }
  function addNodeAt(type, wx, wy, o) {
    const D = NODES[type];
    if (!D) return null;
    let made = null;
    edit('ノードを追加: ' + D.label, (root, g) => {
      if (nodeTotal(root) >= NODE_LIMIT) {
        NOTE(`ノードは${NODE_LIMIT}個までです`);
        return false;
      }
      if (D.single && root.nodes.some((n) => n.type === type)) {
        NOTE(`${D.label}は1つだけです`);
        return false;
      }
      made = mkNode(g, type, wx, wy, o);
      ED.sel = new Set([made.id]);
    });
    return made;
  }
  function connect(from, to) {
    return edit('ノードをつなぐ', (root, g) => {
      const why = canLink(root, g, from, to);
      if (why) {
        NOTE(why);
        return false;
      }
      addLink(g, from[0], from[1], to[0], to[1]);
    });
  }
  function deleteSelected() {
    if (!ED.sel.size) return;
    edit('ノードを削除', (root, g) => {
      const ids = new Set();
      for (const id of ED.sel) {
        const n = getNode(g, id);
        const k = n && NODES[n.type] && NODES[n.type].kind;
        if (!n) continue;
        if (k === 'output' || k === 'groupin' || k === 'groupout') {
          NOTE('出力ノード・グループの入出力ノードは削除できません');
          continue;
        }
        ids.add(id);
      }
      if (!ids.size) return false;
      g.nodes = g.nodes.filter((n) => !ids.has(n.id));
      g.links = g.links.filter((l) => !ids.has(l.from[0]) && !ids.has(l.to[0]));
      for (const n of g.nodes) if (ids.has(n.frame)) delete n.frame;
      ED.sel = new Set();
      for (const gid of Object.keys(root.groups)) if (!allGraphs(root).some((x) => x.nodes.some((n) => n.type === 'group' && n.props.gid === gid))) delete root.groups[gid];
    });
  }
  function copyNodes(g, ids) {
    const root = ctxRoot();
    const set = new Set(ids);
    const nodes = clone(g.nodes.filter((n) => set.has(n.id)));
    const links = clone(g.links.filter((l) => set.has(l.from[0]) && set.has(l.to[0])));
    const groups = {};
    const collect = (list) => {
      for (const n of list) if (n.type === 'group' && n.props.gid && root.groups[n.props.gid] && !groups[n.props.gid]) {
        groups[n.props.gid] = clone(root.groups[n.props.gid]);
        collect(groups[n.props.gid].nodes);
      }
    };
    collect(nodes);
    return { nodes, links, groups };
  }
  function pasteNodes(root, g, clip, dx, dy) {
    const gmap = {};
    for (const gid of Object.keys(clip.groups)) {
      const ex = root.groups[gid];
      if (ex && JSON.stringify(ex) === JSON.stringify(clip.groups[gid])) gmap[gid] = gid;
      else {
        const ng = newGid(root);
        root.groups[ng] = clone(clip.groups[gid]);
        gmap[gid] = ng;
      }
    }
    for (const gid of Object.values(gmap)) for (const n of root.groups[gid].nodes) if (n.type === 'group' && gmap[n.props.gid]) n.props.gid = gmap[n.props.gid];
    const map = new Map();
    const made = [];
    let id = nextId(g);
    for (const n of clip.nodes) {
      const D = NODES[n.type];
      if (!D) continue;
      const tr = D.trees;
      if (tr && !tr.includes(ED.tree)) continue;
      if (D.single && root.nodes.some((x) => x.type === n.type)) continue;
      if (nodeTotal(root) + made.length >= NODE_LIMIT) break;
      const c = clone(n);
      map.set(n.id, id);
      c.id = id++;
      c.x += dx;
      c.y += dy;
      if (c.type === 'group' && gmap[c.props.gid]) c.props.gid = gmap[c.props.gid];
      if (c.type === 'group' && ED.path.length && groupUses(root, c.props.gid, ED.path[ED.path.length - 1])) continue;
      made.push(c);
    }
    for (const c of made) c.frame = c.frame != null && map.has(c.frame) ? map.get(c.frame) : undefined;
    for (const c of made) if (c.frame === undefined) delete c.frame;
    g.nodes.push(...made);
    for (const l of clip.links) if (map.has(l.from[0]) && map.has(l.to[0])) g.links.push({ from: [map.get(l.from[0]), l.from[1]], to: [map.get(l.to[0]), l.to[1]] });
    return made.map((n) => n.id);
  }
  function duplicateSelected() {
    if (!ED.sel.size) return;
    edit('ノードを複製', (root, g) => {
      const clip = copyNodes(g, [...ED.sel]);
      const ids = pasteNodes(root, g, clip, 36, 36);
      if (!ids.length) return false;
      ED.sel = new Set(ids);
    });
  }
  function toggleSel(field) {
    if (!ED.sel.size) return;
    edit(field === 'mute' ? 'ミュート' : '折りたたみ', (root, g) => {
      const ns = [...ED.sel].map((id) => getNode(g, id)).filter((n) => n && NODES[n.type].kind !== 'frame');
      const on = !ns.every((n) => (field === 'mute' ? n.mute : n.collapsed));
      for (const n of ns) {
        if (field === 'mute') {
          if (NODES[n.type].kind === 'output') continue;
          n.mute = on || undefined;
          if (!on) delete n.mute;
        } else {
          n.collapsed = on || undefined;
          if (!on) delete n.collapsed;
        }
      }
    });
  }
  function makeFrame() {
    if (!ED.sel.size) return;
    edit('フレームで囲む', (root, g) => {
      const ids = [...ED.sel].filter((id) => getNode(g, id) && getNode(g, id).type !== 'frame');
      if (!ids.length) return false;
      const f = mkNode(g, 'frame', 0, 0, { props: { w: 240, h: 140 } });
      f.label = 'フレーム';
      for (const id of ids) getNode(g, id).frame = f.id;
      ED.sel = new Set([f.id]);
    });
  }
  function addReroute() {
    const r = ED.cv.getBoundingClientRect();
    const p = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    addNodeAt('reroute', p.x, p.y);
  }
  function groupSelected() {
    const root = ctxRoot();
    if (!root) return;
    edit('グループ化', (rt, g) => {
      const gn = makeGroup(rt, g, [...ED.sel]);
      if (!gn) {
        NOTE('グループにするノードを選んでください(出力ノードは含められません)');
        return false;
      }
      ED.sel = new Set([gn.id]);
    });
  }
  function ungroupSelected() {
    const g = ctxGraph();
    const id = [...ED.sel].find((i) => g && getNode(g, i) && getNode(g, i).type === 'group');
    if (id == null) return NOTE('グループのノードを選んでください');
    edit('グループ解除', (root, gg) => {
      const ids = ungroup(root, gg, id);
      if (!ids) return false;
      ED.sel = new Set(ids);
    });
  }
  function enterGroup(id) {
    const g = ctxGraph();
    const n = g && getNode(g, id != null ? id : [...ED.sel][0]);
    if (!n || n.type !== 'group' || !n.props.gid) return NOTE('グループのノードを選んでください');
    ED.path.push(n.props.gid);
    ED.sel = new Set();
    ED.pending = null;
    renderAll();
  }
  function exitGroup() {
    if (!ED.path.length) return;
    const gid = ED.path.pop();
    const g = ctxGraph();
    const gn = g && g.nodes.find((n) => n.type === 'group' && n.props.gid === gid);
    ED.sel = new Set(gn ? [gn.id] : []); // 出たあとは、そのグループのノードを選んだ状態にする
    renderAll();
  }
  function setSelect(ids, add) {
    if (!add) ED.sel = new Set();
    for (const id of ids) ED.sel.add(id);
    refreshSel();
  }
  function refreshSel() {
    for (const el of ED.nodesEl.querySelectorAll('[data-nid].tn-node,[data-nid].tn-frame')) el.classList.toggle('sel', ED.sel.has(+el.dataset.nid));
    renderBar();
  }
  function fitView() {
    const g = ctxGraph();
    if (!g || !g.nodes.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of g.nodes) {
      const el = ED.nodesEl.querySelector(`[data-nid="${n.id}"].tn-node`);
      x0 = Math.min(x0, n.x); y0 = Math.min(y0, n.y);
      x1 = Math.max(x1, n.x + (el ? el.offsetWidth : 190)); y1 = Math.max(y1, n.y + (el ? el.offsetHeight : 90));
    }
    const r = ED.cv.getBoundingClientRect();
    const z = clamp(Math.min((r.width - 60) / (x1 - x0), (r.height - 60) / (y1 - y0)), 0.25, 1.2);
    const v = getView();
    v.z = z;
    v.x = (r.width - (x1 - x0) * z) / 2 - x0 * z;
    v.y = (r.height - (y1 - y0) * z) / 2 - y0 * z;
    applyView();
  }
  // 入力欄の値を、グラフへ反映する(commit=false は入力の途中)
  function applyField(t, commit) {
    const nid = +t.dataset.nid;
    const lab = 'ノードの値';
    const structural = t.tagName === 'SELECT' || t.type === 'checkbox';
    const o = commit ? { noRender: !structural } : { noCommit: true, noRender: true };
    if (t.dataset.lbl) return edit('ラベル', (root, g) => { const n = getNode(g, nid); if (n) n.label = t.value.slice(0, 60); }, { noRender: true, noCommit: !commit });
    if (t.dataset.if) {
      return edit('グループのソケット', (root, g) => {
        const list = t.dataset.if === 'o' ? g.iface.outputs : g.iface.inputs;
        const s = list.find((x) => x.k === t.dataset.ik);
        if (!s) return false;
        if (t.dataset.f === 'l') s.l = t.value.slice(0, 30) || s.l;
        else {
          s.t = t.value;
          s.d = s.t === 'float' ? 0 : s.t === 'color' ? '#808080' : s.t === 'vector' ? [0, 0, 0] : null;
        }
      }, { noRender: t.dataset.f === 'l' || !commit, noCommit: !commit });
    }
    if (t.dataset.p) {
      const k = t.dataset.p;
      return edit(lab, (root, g) => {
        const n = getNode(g, nid);
        if (!n) return false;
        const D = defOf(root, g, n);
        const p = D.props.find((x) => x.k === k);
        if (!p) return false;
        if (p.t === 'ramp') {
          const st = (n.props.ramp && n.props.ramp.stops ? n.props.ramp.stops : clone(p.d.stops)).map((s) => s.slice());
          const i = +t.dataset.si;
          if (!st[i]) return false;
          if (t.dataset.sk === 'p') st[i][0] = clamp(num(t.value), 0, 1);
          else if (hexOk(t.value)) st[i][1] = t.value.toLowerCase();
          n.props.ramp = { stops: st };
        } else if (p.t === 'img') {
          const im = t.value === '' ? null : ext.image.get(+t.value);
          n.props.img = im ? im.id : null;
          n.props.iname = im ? im.name : undefined;
        } else if (p.t === 'num') n.props[k] = num(t.value);
        else if (p.t === 'bool') n.props[k] = t.checked;
        else n.props[k] = t.value;
      }, o);
    }
    if (t.dataset.k) {
      const k = t.dataset.k;
      return edit(lab, (root, g) => {
        const n = getNode(g, nid);
        if (!n) return false;
        const D = defOf(root, g, n);
        const s = D.ins.find((x) => x.k === k);
        if (!s) return false;
        if (s.t === 'float') n.inputs[k] = num(t.value);
        else if (s.t === 'color') n.inputs[k] = t.value.toLowerCase();
        else if (s.t === 'vector') {
          const cur = Array.isArray(n.inputs[k]) ? n.inputs[k].slice() : Array.isArray(s.d) ? s.d.slice() : [0, 0, 0];
          cur[+t.dataset.i] = num(t.value);
          n.inputs[k] = cur;
        }
      }, o);
    }
    return false;
  }
  // ボタン(ノードの中・バー・空の画面)
  async function doAction(a, el) {
    const nid = el && el.dataset ? +el.dataset.nid : NaN;
    const g = ctxGraph();
    const node = g && getNode(g, nid);
    switch (a) {
      case 'fold': ED.sel = new Set([nid]); return toggleSel('fold');
      case 'mute': ED.sel = new Set([nid]); return toggleSel('mute');
      case 'enter': return enterGroup(nid);
      case 'rampadd':
        return edit('カラーランプ', (root, gg) => { const n = getNode(gg, nid); const st = (n.props.ramp ? n.props.ramp.stops : [[0, '#000000'], [1, '#ffffff']]).map((s) => s.slice()); if (st.length >= 8) { NOTE('色は8つまでです'); return false; } st.push([1, '#ffffff']); n.props.ramp = { stops: st }; });
      case 'rampdel':
        return edit('カラーランプ', (root, gg) => { const n = getNode(gg, nid); const st = (n.props.ramp ? n.props.ramp.stops : []).map((s) => s.slice()); if (st.length <= 1) { NOTE('色は1つ以上必要です'); return false; } st.splice(+el.dataset.si, 1); n.props.ramp = { stops: st }; });
      case 'ifadd':
        return edit('グループのソケット', (root, gg) => {
          const out = el.dataset.if === 'o';
          const list = out ? gg.iface.outputs : gg.iface.inputs;
          let i = list.length + 1;
          while (list.some((s) => s.k === (out ? 'o' : 'i') + i)) i++;
          list.push({ k: (out ? 'o' : 'i') + i, l: (out ? '出力' : '入力') + i, t: 'float', d: 0 });
        });
      case 'ifdel':
        return edit('グループのソケット', (root, gg) => {
          const out = el.dataset.if === 'o';
          const list = out ? gg.iface.outputs : gg.iface.inputs;
          const i = list.findIndex((s) => s.k === el.dataset.ik);
          if (i >= 0) list.splice(i, 1);
        });
      case 'imgload': {
        const f = document.createElement('input');
        f.type = 'file';
        f.accept = 'image/*';
        f.onchange = async () => {
          if (!f.files[0]) return;
          try {
            const id = await PT.loadImage(f.files[0]);
            if (id != null) setNodeImage(nid, id);
          } catch (e) { NOTE('画像を読み込めませんでした: ' + e.message); }
        };
        f.click();
        return;
      }
      case 'imgcos': {
        const r = await pickCostume();
        if (!r) return;
        const id = ext.image.add(r.canvas, r.name, r.link);
        if (id != null) setNodeImage(nid, id);
        return;
      }
      case 'imgupd':
        try { if (node) imageLinkUpdate(resolveImg(node).id); NOTE('コスチュームから画像を更新しました'); } catch (e) { NOTE(e.message, 5000); }
        return;
      case 'imgdraw':
        try {
          const im = node && resolveImg(node);
          if (im) await sendToCostumeEditor(im.id);
        } catch (e) { NOTE('コスチュームエディターへ送れませんでした: ' + e.message, 5000); }
        return;
      case 'nodeson': { const id = activeSlotMatId(); if (id != null) useNodes(id, true); return; }
      case 'worldon': return useWorld(true);
      case 'newmat': {
        const e = activeEntry();
        if (e) { PT.newMaterial(e.id, 'マテリアル'); UI.refreshAll(); }
        return;
      }
      default:
    }
  }
  function setNodeImage(nid, imgId) {
    const im = ext.image.get(imgId);
    edit('画像を選ぶ', (root, g) => {
      const n = getNode(g, nid);
      if (!n || !im) return false;
      n.props.img = im.id;
      n.props.iname = im.name;
    });
  }

  /* ---- ノード追加メニュー(検索つき) ---- */
  function closeMenu() {
    if (ED.menu) ED.menu.remove();
    ED.menu = null;
  }
  function openMenu(cx, cy) {
    closeMenu();
    const root = ctxRoot();
    if (!root || !ctxGraph()) return;
    const r = ED.cv.getBoundingClientRect();
    const wp = toWorld(cx, cy);
    const m = document.createElement('div');
    m.className = 'tn-menu';
    m.innerHTML = '<input type="text" placeholder="ノードを検索…" aria-label="ノードを検索"><div class="tn-ml"></div>';
    m.style.left = clamp(cx - r.left, 4, Math.max(4, r.width - 250)) + 'px';
    m.style.top = clamp(cy - r.top, 4, Math.max(4, r.height - 260)) + 'px';
    const list = m.querySelector('.tn-ml');
    const items = () => {
      const q = m.querySelector('input').value.trim().toLowerCase();
      let h = '';
      for (const [cat, cl] of CATS) {
        const rows = [];
        for (const t of Object.keys(NODES)) {
          const D = NODES[t];
          if (D.cat !== cat || D.noMenu) continue;
          if (D.trees && !D.trees.includes(ED.tree)) continue;
          if (ED.tree === 'world' && D.cat === 'shader' && !D.trees) { /* ミックス・加算は使える */ }
          if (D.single && root.nodes.some((n) => n.type === t)) continue;
          if (q && !D.label.toLowerCase().includes(q) && !t.includes(q)) continue;
          rows.push(`<button type="button" data-t="${t}">${esc(D.label)}</button>`);
        }
        if (cat === 'group') {
          for (const gid of Object.keys(root.groups)) {
            if (ED.path.length && (gid === ED.path[ED.path.length - 1] || groupUses(root, gid, ED.path[ED.path.length - 1]))) continue;
            const nm = root.groups[gid].name || gid;
            if (q && !nm.toLowerCase().includes(q) && !'グループ'.includes(q)) continue;
            rows.push(`<button type="button" data-gid="${gid}">${esc(nm)}</button>`);
          }
        }
        if (rows.length) h += `<div class="tn-mc">${cl}</div>${rows.join('')}`;
      }
      list.innerHTML = h || '<div class="tn-mc">見つかりません</div>';
    };
    items();
    m.querySelector('input').addEventListener('input', items);
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    m.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      closeMenu();
      if (b.dataset.gid) addNodeAt('group', wp.x, wp.y, { props: { gid: b.dataset.gid } });
      else addNodeAt(b.dataset.t, wp.x, wp.y);
      ED.el.focus({ preventScroll: true });
    });
    m.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        closeMenu();
        ED.el.focus({ preventScroll: true });
      } else if (e.key === 'Enter') {
        const b = list.querySelector('button');
        if (b) b.click();
      }
    });
    ED.cv.append(m);
    ED.menu = m;
    m.querySelector('input').focus({ preventScroll: true });
  }

  /* ---- バー・入力(マウス/タッチ/ペン/キーボード) ---- */
  const BAR = `
<button type="button" class="tn-b" data-a="tree-shader">シェーダー</button><button type="button" class="tn-b" data-a="tree-world">ワールド</button>
<span class="tn-sep"></span><span class="tn-tt" data-r="title"></span><button type="button" class="tn-b" data-a="use" data-r="use"></button>
<span class="tn-sep"></span>
<button type="button" class="tn-b" data-a="back" data-r="back" hidden>← 戻る</button><input type="text" data-r="gname" hidden aria-label="グループの名前">
<button type="button" class="tn-b" data-a="add" title="ノードを追加(Shift+A)">＋ 追加</button>
<button type="button" class="tn-b" data-a="dup" title="複製(Shift+D)">複製</button>
<button type="button" class="tn-b" data-a="del" title="削除(X)">削除</button>
<button type="button" class="tn-b" data-a="mutesel" title="ミュート(M)">ミュート</button>
<button type="button" class="tn-b" data-a="foldsel" title="折りたたみ(H)">折りたたみ</button>
<button type="button" class="tn-b" data-a="group" title="グループ化(Ctrl+G)">グループ化</button>
<button type="button" class="tn-b" data-a="ungroup" title="グループ解除(Ctrl+Alt+G)">解除</button>
<button type="button" class="tn-b" data-a="enter" title="グループに入る(Tab)">入る</button>
<button type="button" class="tn-b" data-a="frame" title="フレームで囲む(Ctrl+J)">フレーム</button>
<button type="button" class="tn-b" data-a="reroute">リルート</button>
<span class="tn-sep"></span>
<button type="button" class="tn-b" data-a="copy" title="コピー(Ctrl+C)">コピー</button><button type="button" class="tn-b" data-a="paste" title="貼り付け(Ctrl+V)">貼り付け</button>
<span class="tn-sep"></span>
<button type="button" class="tn-b" data-a="tool-select" title="選択・移動">選択</button><button type="button" class="tn-b" data-a="tool-box" title="範囲選択(タッチ用)">範囲</button><button type="button" class="tn-b" data-a="tool-pan" title="画面を動かす">手</button><button type="button" class="tn-b" data-a="tool-knife" title="線を引いて、つなぎを切る(Ctrl+右ドラッグ)">カット</button>
<button type="button" class="tn-b" data-a="fit" title="全体を表示(Home)">全体</button>
<span class="tn-sep"></span>
<button type="button" class="tn-b" data-a="undo" aria-label="元に戻す">↶</button><button type="button" class="tn-b" data-a="redo" aria-label="やり直す">↷</button>
<button type="button" class="tn-b" data-a="bake" data-r="bake" title="ノードの結果を画像(UV)に焼き込む">ベイク</button>`;
  function renderBar() {
    const bar = ED.bar;
    if (!bar) return;
    const root = ctxRoot();
    const g = ctxGraph();
    const live = !!(root && g && (ED.tree === 'world' ? root.on : !root.off));
    const q = (r) => bar.querySelector(`[data-r="${r}"]`);
    const set = (a, f) => { const b = bar.querySelector(`[data-a="${a}"]`); if (b) f(b); };
    set('tree-shader', (b) => b.setAttribute('aria-pressed', ED.tree === 'shader'));
    set('tree-world', (b) => b.setAttribute('aria-pressed', ED.tree === 'world'));
    const m = ctxMat();
    q('title').textContent = ED.tree === 'world' ? 'ワールド' : m ? `マテリアル: ${m.name}` : 'マテリアルなし';
    const use = q('use');
    use.hidden = ED.tree === 'shader' ? !m : false;
    use.textContent = ED.tree === 'world' ? 'ワールドノードを使う' : 'ノードを使う';
    use.setAttribute('aria-pressed', live);
    q('back').hidden = !ED.path.length;
    const gn = q('gname');
    gn.hidden = !ED.path.length;
    if (ED.path.length && root && root.groups[ED.path[ED.path.length - 1]] && document.activeElement !== gn) gn.value = root.groups[ED.path[ED.path.length - 1]].name || '';
    for (const a of ['add', 'dup', 'del', 'mutesel', 'foldsel', 'group', 'ungroup', 'enter', 'frame', 'reroute', 'copy', 'paste', 'fit']) set(a, (b) => (b.disabled = !live || (['dup', 'del', 'mutesel', 'foldsel', 'group', 'frame', 'copy'].includes(a) && !ED.sel.size) || (a === 'paste' && !ED.clip)));
    set('ungroup', (b) => (b.disabled = !live || ![...ED.sel].some((i) => g && getNode(g, i) && getNode(g, i).type === 'group')));
    set('enter', (b) => (b.disabled = !live || ![...ED.sel].some((i) => g && getNode(g, i) && getNode(g, i).type === 'group')));
    for (const t of ['select', 'box', 'pan', 'knife']) set('tool-' + t, (b) => b.setAttribute('aria-pressed', ED.tool === t));
    // 警告・エラー(テクスチャ8枚の上限、GLSLのエラーなど)
    const msg = bar.parentElement.querySelector('.tn-msg');
    if (msg) {
      const st = ED.tree === 'shader' ? STAT.get(activeSlotMatId()) : WORLD.status;
      const lines = [];
      if (st) {
        for (const e of st.errors) lines.push('エラー: ' + e.msg);
        for (const w of st.warns) lines.push('注意: ' + w.msg);
        if (st.failed) lines.push('シェーダーを作れなかったため、Phase 5の見た目で表示しています(赤いノードを確認してください)');
        if (st.alpha && ED.tree === 'shader' && m && m.blend === 'opaque') lines.push('注意: 透過を使っています。マテリアルの「ブレンド」を「アルファブレンド」にすると効きます');
      }
      msg.hidden = !lines.length;
      msg.textContent = lines.join('\n');
    }
    q('bake').hidden = ED.tree !== 'shader';
    q('bake').disabled = !live;
    if (ED.pending) {
      const s = socketEl(ED.pending.nid, ED.pending.k, ED.pending.d);
      if (s) s.classList.add('hot');
    }
  }
  const segX = (a, b, c, d) => {
    const o = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
  };
  function knifeCut(pts) {
    const g = ctxGraph();
    if (!g || pts.length < 2) return;
    const hit = [];
    for (const l of g.links) {
      const a = SK.get(`${l.from[0]}:${l.from[1]}:o`);
      const b = SK.get(`${l.to[0]}:${l.to[1]}:i`);
      if (!a || !b) continue;
      const dx = Math.max(40, Math.abs(b.x - a.x) * 0.5);
      const poly = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const u = 1 - t;
        poly.push({ x: u * u * u * a.x + 3 * u * u * t * (a.x + dx) + 3 * u * t * t * (b.x - dx) + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t * t * t * b.y });
      }
      let cut = false;
      for (let i = 0; i < poly.length - 1 && !cut; i++) for (let j = 0; j < pts.length - 1; j++) if (segX(poly[i], poly[i + 1], pts[j], pts[j + 1])) { cut = true; break; }
      if (cut) hit.push(l);
    }
    if (!hit.length) return;
    edit('つなぎを切る', (root, gg) => { gg.links = gg.links.filter((l) => !hit.some((h) => h.from[0] === l.from[0] && h.from[1] === l.from[1] && h.to[0] === l.to[0] && h.to[1] === l.to[1])); });
  }
  const movedIds = () => {
    const g = ctxGraph();
    const s = new Set(ED.sel);
    for (const id of ED.sel) {
      const n = getNode(g, id);
      if (n && n.type === 'frame') for (const k of g.nodes) if (k.frame === id) s.add(k.id);
    }
    return s;
  };
  function moveNodes(starts, dx, dy) {
    const g = ctxGraph();
    for (const [id, p] of starts) {
      const n = getNode(g, id);
      if (!n) continue;
      n.x = Math.round(p.x + dx);
      n.y = Math.round(p.y + dy);
      const el = ED.nodesEl.querySelector(`[data-nid="${id}"].tn-node,[data-nid="${id}"].tn-frame`);
      if (el) {
        el.style.left = n.x + 'px';
        el.style.top = n.y + 'px';
      }
    }
    measure();
    drawLinks();
  }
  function startPinch() {
    const ps = [...ED.pointers.values()];
    if (ps.length < 2) return;
    const v = getView();
    ED.drag = { kind: 'pinch', d0: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1, v0: { x: v.x, y: v.y, z: v.z }, m0: { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 } };
  }
  function tempLink(a, pt) {
    let t = ED.svg.querySelector('.tn-tmp');
    if (!t) {
      ED.svg.insertAdjacentHTML('beforeend', '<path class="tn-tmp"/>');
      t = ED.svg.querySelector('.tn-tmp');
    }
    t.setAttribute('d', a.dir === 'o' ? bez(a.p, pt) : bez(pt, a.p));
    t.setAttribute('stroke', TY[a.t || 'float'].col);
  }
  function clearTemp() {
    const t = ED.svg.querySelector('.tn-tmp');
    if (t) t.remove();
    for (const s of ED.nodesEl.querySelectorAll('.tn-sk.ok')) s.classList.remove('ok');
  }
  function socketTap(nid, k, d) {
    const g = ctxGraph();
    if (!ED.pending) {
      if (d === 'i') {
        const l = g.links.find((x) => x.to[0] === nid && x.to[1] === k);
        if (l) {
          ED.pending = { nid: l.from[0], k: l.from[1], d: 'o' };
          edit('つなぎを外す', (r, gg) => { gg.links = gg.links.filter((x) => x !== gg.links.find((y) => y.to[0] === nid && y.to[1] === k)); });
          NOTE('つなぎ先を選んでください(空白をタップで取り消し)', 2500);
          return;
        }
      }
      ED.pending = { nid, k, d };
      renderBar();
      NOTE('つなぎ先のソケットをタップしてください', 2200);
      return;
    }
    const p = ED.pending;
    if (p.d === d) {
      ED.pending = p.nid === nid && p.k === k ? null : { nid, k, d };
      for (const s of ED.nodesEl.querySelectorAll('.tn-sk.hot')) s.classList.remove('hot');
      renderBar();
      return;
    }
    ED.pending = null;
    if (p.d === 'o') connect([p.nid, p.k], [nid, k]);
    else connect([nid, k], [p.nid, p.k]);
  }
  function wirePointers() {
    const cv = ED.cv;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => {
      if (e.target.closest('.tn-menu')) return;
      e.preventDefault();
      const v = getView();
      const r = cv.getBoundingClientRect();
      const nz = clamp(v.z * Math.pow(1.0015, -e.deltaY * (e.ctrlKey ? 3 : 1)), 0.25, 2);
      const wx = (e.clientX - r.left - v.x) / v.z;
      const wy = (e.clientY - r.top - v.y) / v.z;
      v.z = nz;
      v.x = e.clientX - r.left - wx * nz;
      v.y = e.clientY - r.top - wy * nz;
      applyView();
    }, { passive: false });
    cv.addEventListener('pointerdown', (e) => {
      const tg = e.target;
      if (tg.closest('.tn-menu')) return;
      if (ED.menu) closeMenu();
      if (tg.closest('.tn-empty') || (tg.closest('input,select,textarea') && !tg.closest('.tn-fh'))) return; // フレームの名前欄は、ドラッグで動かせて、クリックで入力できる
      ED.el.focus({ preventScroll: true });
      ED.mouse = { x: e.clientX, y: e.clientY };
      ED.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ED.pointers.size >= 2) {
        startPinch();
        return;
      }
      if (tg.closest('button')) return;
      const g = ctxGraph();
      if (!g) return;
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 無視 */ }
      const base = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, shift: e.shiftKey || e.ctrlKey || e.metaKey };
      if (ED.drag && ED.drag.kind === 'grab') {
        endGrab(e.button === 0);
        return;
      }
      const sk = tg.closest('.tn-sk');
      const onNode = tg.closest('.tn-node,.tn-fh');
      if (e.button === 1 || ED.spaceDown || ED.tool === 'pan') {
        const v = getView();
        ED.drag = Object.assign(base, { kind: 'pan', vx: v.x, vy: v.y });
        return;
      }
      if (ED.tool === 'knife' || (e.button === 2 && e.ctrlKey)) {
        ED.drag = Object.assign(base, { kind: 'knife', pts: [{ x: e.clientX, y: e.clientY }] });
        return;
      }
      if (e.button === 2) return;
      if (sk) {
        const nid = +sk.dataset.nid;
        const k = sk.dataset.k;
        const d = sk.dataset.d;
        const root = ctxRoot();
        const nd = getNode(g, nid);
        const t = sockType(root, g, nd, k, d === 'o' ? 'out' : 'in');
        const link = d === 'i' ? g.links.find((l) => l.to[0] === nid && l.to[1] === k) : null;
        const from = link ? { nid: link.from[0], k: link.from[1], d: 'o' } : { nid, k, d };
        const srcNode = getNode(g, from.nid);
        const ft = sockType(root, g, srcNode, from.k, from.d === 'o' ? 'out' : 'in');
        ED.drag = Object.assign(base, { kind: 'link', sock: { nid, k, d }, from, t: ft || t, link });
        return;
      }
      if (onNode) {
        const el = onNode.closest('[data-nid]');
        const nid = +el.dataset.nid;
        if (base.shift) {
          if (ED.sel.has(nid)) ED.sel.delete(nid);
          else ED.sel.add(nid);
          base.toggled = true;
        } else if (!ED.sel.has(nid)) ED.sel = new Set([nid]);
        else base.pendingSingle = nid;
        refreshSel();
        const ids = movedIds();
        const starts = new Map();
        for (const id of ids) {
          const n = getNode(g, id);
          if (n) starts.set(id, { x: n.x, y: n.y });
        }
        ED.drag = Object.assign(base, { kind: 'node', nid, starts });
        return;
      }
      if (e.pointerType === 'touch' && ED.tool === 'select') {
        const v = getView();
        ED.drag = Object.assign(base, { kind: 'pan', vx: v.x, vy: v.y, tapClear: true });
        return;
      }
      ED.drag = Object.assign(base, { kind: 'box' });
    });
    cv.addEventListener('pointermove', (e) => {
      ED.mouse = { x: e.clientX, y: e.clientY };
      if (ED.pointers.has(e.pointerId)) ED.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const d = ED.drag;
      if (!d) return;
      if (d.kind === 'pinch') {
        const ps = [...ED.pointers.values()];
        if (ps.length < 2) return;
        const dist = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y) || 1;
        const m = { x: (ps[0].x + ps[1].x) / 2, y: (ps[0].y + ps[1].y) / 2 };
        const r = cv.getBoundingClientRect();
        const v = getView();
        const nz = clamp(d.v0.z * dist / d.d0, 0.25, 2);
        const wx = (d.m0.x - r.left - d.v0.x) / d.v0.z;
        const wy = (d.m0.y - r.top - d.v0.y) / d.v0.z;
        v.z = nz;
        v.x = m.x - r.left - wx * nz;
        v.y = m.y - r.top - wy * nz;
        applyView();
        return;
      }
      if (d.kind === 'grab') {
        const w = toWorld(e.clientX, e.clientY);
        moveNodes(d.starts, w.x - d.w0.x, w.y - d.w0.y);
        return;
      }
      if (e.pointerId !== d.id) return;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      if (!d.moved && Math.hypot(dx, dy) > 4) d.moved = true;
      if (!d.moved) return;
      const v = getView();
      if (d.kind === 'pan') {
        v.x = d.vx + dx;
        v.y = d.vy + dy;
        applyView();
      } else if (d.kind === 'node') {
        moveNodes(d.starts, dx / v.z, dy / v.z);
      } else if (d.kind === 'box') {
        const r = cv.getBoundingClientRect();
        let b = cv.querySelector('.tn-box');
        if (!b) {
          b = document.createElement('div');
          b.className = 'tn-box';
          cv.append(b);
        }
        b.style.left = Math.min(d.x0, e.clientX) - r.left + 'px';
        b.style.top = Math.min(d.y0, e.clientY) - r.top + 'px';
        b.style.width = Math.abs(dx) + 'px';
        b.style.height = Math.abs(dy) + 'px';
      } else if (d.kind === 'knife') {
        d.pts.push({ x: e.clientX, y: e.clientY });
        let k = cv.querySelector('.tn-knife');
        if (!k) {
          cv.insertAdjacentHTML('beforeend', '<svg class="tn-knife"><polyline fill="none" stroke="#ff7070" stroke-width="2" stroke-dasharray="5 4"/></svg>');
          k = cv.querySelector('.tn-knife');
        }
        const r = cv.getBoundingClientRect();
        k.querySelector('polyline').setAttribute('points', d.pts.map((p) => `${p.x - r.left},${p.y - r.top}`).join(' '));
      } else if (d.kind === 'link') {
        if (!d.started) {
          d.started = true;
          const root = ctxRoot();
          const g = ctxGraph();
          d.p = SK.get(`${d.from.nid}:${d.from.k}:${d.from.d}`);
          for (const s of ED.nodesEl.querySelectorAll('.tn-sk')) {
            if (s.dataset.d === d.from.d) continue;
            const a = d.from.d === 'o' ? [d.from.nid, d.from.k] : [+s.dataset.nid, s.dataset.k];
            const b = d.from.d === 'o' ? [+s.dataset.nid, s.dataset.k] : [d.from.nid, d.from.k];
            if (!canLink(root, g, a, b)) s.classList.add('ok');
          }
        }
        if (d.p) tempLink({ p: d.p, dir: d.from.d, t: d.t }, toWorld(e.clientX, e.clientY));
      }
    });
    const up = (e) => {
      ED.pointers.delete(e.pointerId);
      const d = ED.drag;
      if (!d) return;
      if (d.kind === 'pinch') {
        if (ED.pointers.size < 2) ED.drag = null;
        return;
      }
      if (d.kind === 'grab') return;
      if (e.pointerId !== d.id) return;
      ED.drag = null;
      if (d.kind === 'node') {
        if (d.moved) {
          fitFrames();
          drawLinks();
          afterEdit('ノードを移動', { noRender: true });
        } else if (d.pendingSingle != null) {
          ED.sel = new Set([d.pendingSingle]);
          refreshSel();
          const now = Date.now();
          const last = ED.lastTap;
          ED.lastTap = { id: d.pendingSingle, t: now };
          const g = ctxGraph();
          const n = g && getNode(g, d.pendingSingle);
          if (last && last.id === d.pendingSingle && now - last.t < 380 && n && n.type === 'group') enterGroup(n.id);
        }
        return;
      }
      if (d.kind === 'box') {
        const b = cv.querySelector('.tn-box');
        if (b) b.remove();
        if (!d.moved) {
          if (!d.shift) {
            ED.sel = new Set();
            ED.pending = null;
            for (const s of ED.nodesEl.querySelectorAll('.tn-sk.hot')) s.classList.remove('hot');
            refreshSel();
          }
          return;
        }
        const a = toWorld(d.x0, d.y0);
        const c = toWorld(e.clientX, e.clientY);
        const x0 = Math.min(a.x, c.x), x1 = Math.max(a.x, c.x), y0 = Math.min(a.y, c.y), y1 = Math.max(a.y, c.y);
        const ids = [];
        for (const el of ED.nodesEl.querySelectorAll('.tn-node')) {
          const n = getNode(ctxGraph(), +el.dataset.nid);
          if (n && n.x < x1 && n.x + el.offsetWidth > x0 && n.y < y1 && n.y + el.offsetHeight > y0) ids.push(n.id);
        }
        setSelect(ids, d.shift);
        return;
      }
      if (d.kind === 'pan') {
        if (!d.moved && d.tapClear) {
          ED.sel = new Set();
          ED.pending = null;
          refreshSel();
          for (const s of ED.nodesEl.querySelectorAll('.tn-sk.hot')) s.classList.remove('hot');
        }
        return;
      }
      if (d.kind === 'knife') {
        const k = cv.querySelector('.tn-knife');
        if (k) k.remove();
        if (d.moved) knifeCut(d.pts.map((p) => toWorld(p.x, p.y)));
        return;
      }
      if (d.kind === 'link') {
        clearTemp();
        if (!d.moved) {
          socketTap(d.sock.nid, d.sock.k, d.sock.d);
          return;
        }
        ED.pending = null;
        const under = document.elementFromPoint(e.clientX, e.clientY);
        const sk = under && under.closest && under.closest('.tn-sk');
        if (sk && sk.dataset.d !== d.from.d) {
          const a = d.from.d === 'o' ? [d.from.nid, d.from.k] : [+sk.dataset.nid, sk.dataset.k];
          const b = d.from.d === 'o' ? [+sk.dataset.nid, sk.dataset.k] : [d.from.nid, d.from.k];
          if (d.link && d.link.to[0] === b[0] && d.link.to[1] === b[1]) return;
          connect(a, b);
        } else if (d.link) {
          edit('つなぎを外す', (root, g) => { g.links = g.links.filter((l) => !(l.to[0] === d.link.to[0] && l.to[1] === d.link.to[1])); });
        }
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', (e) => {
      ED.pointers.delete(e.pointerId);
      const d = ED.drag;
      if (d && d.kind === 'node' && d.moved) {
        const g = ctxGraph();
        for (const [id, p] of d.starts) {
          const n = getNode(g, id);
          if (n) { n.x = p.x; n.y = p.y; }
        }
        renderAll();
      }
      clearTemp();
      const b = cv.querySelector('.tn-box'); if (b) b.remove();
      const k = cv.querySelector('.tn-knife'); if (k) k.remove();
      if (!d || d.kind !== 'grab') ED.drag = null;
    });
    // 入力欄・ボタン
    ED.nodesEl.addEventListener('input', (e) => {
      if (e.target.classList.contains('tn-in')) applyField(e.target, false);
    });
    ED.nodesEl.addEventListener('change', (e) => {
      if (e.target.classList.contains('tn-in')) applyField(e.target, true);
    });
    ED.nodesEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]');
      if (b) doAction(b.dataset.a, b);
    });
    ED.emptyEl.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]');
      if (b) doAction(b.dataset.a, b);
    });
  }
  // G: 選択ノードをマウスで動かす(PC)
  function startGrab() {
    const g = ctxGraph();
    if (!g || !ED.sel.size) return;
    const starts = new Map();
    for (const id of movedIds()) {
      const n = getNode(g, id);
      if (n) starts.set(id, { x: n.x, y: n.y });
    }
    ED.drag = { kind: 'grab', starts, w0: toWorld(ED.mouse.x, ED.mouse.y) };
  }
  function endGrab(ok) {
    const d = ED.drag;
    ED.drag = null;
    if (!d) return;
    if (ok) {
      fitFrames();
      drawLinks();
      afterEdit('ノードを移動', { noRender: true });
    } else moveNodes(d.starts, 0, 0);
  }
  function wireBar() {
    ED.bar.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]');
      if (!b || b.disabled) return;
      const a = b.dataset.a;
      const g = ctxGraph();
      switch (a) {
        case 'tree-shader': case 'tree-world':
          ED.tree = a === 'tree-world' ? 'world' : 'shader';
          ED.path = [];
          ED.sel = new Set();
          ED.pending = null;
          renderAll();
          break;
        case 'use':
          if (ED.tree === 'world') { const w = worldGraph(); useWorld(!(w && w.on)); } else { const id = activeSlotMatId(); const m = ctxMat(); if (id != null) useNodes(id, !(m && m.nodes && !m.nodes.off)); }
          break;
        case 'back': exitGroup(); break;
        case 'add': { const r = ED.cv.getBoundingClientRect(); openMenu(r.left + 30, r.top + 20); break; }
        case 'dup': duplicateSelected(); break;
        case 'del': deleteSelected(); break;
        case 'mutesel': toggleSel('mute'); break;
        case 'foldsel': toggleSel('fold'); break;
        case 'group': groupSelected(); break;
        case 'ungroup': ungroupSelected(); break;
        case 'enter': enterGroup(); break;
        case 'frame': makeFrame(); break;
        case 'reroute': addReroute(); break;
        case 'copy': if (g && ED.sel.size) { ED.clip = copyNodes(g, [...ED.sel]); NOTE('コピーしました', 1500); renderBar(); } break;
        case 'paste': pasteClip(); break;
        case 'tool-select': case 'tool-box': case 'tool-pan': case 'tool-knife': ED.tool = a.slice(5); renderBar(); break;
        case 'fit': fitView(); break;
        case 'undo': ext.history.undo(); break;
        case 'redo': ext.history.redo(); break;
        case 'bake': UI.bake(); break;
        default:
      }
    });
    ED.bar.querySelector('[data-r="gname"]').addEventListener('change', (e) => {
      const gid = ED.path[ED.path.length - 1];
      edit('グループ名', (root) => { if (root.groups[gid]) root.groups[gid].name = e.target.value.slice(0, 40) || 'グループ'; }, { noRender: true });
    });
  }
  function pasteClip() {
    if (!ED.clip) return;
    const r = ED.cv.getBoundingClientRect();
    const c = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    edit('ノードを貼り付け', (root, g) => {
      const clip = ED.clip;
      const minX = Math.min(...clip.nodes.map((n) => n.x));
      const minY = Math.min(...clip.nodes.map((n) => n.y));
      const ids = pasteNodes(root, g, clip, Math.round(c.x - 100 - minX), Math.round(c.y - 40 - minY));
      if (!ids.length) { NOTE('このツリーでは貼り付けられるノードがありません'); return false; }
      ED.sel = new Set(ids);
    });
  }
  // キー操作: 本体のキー処理(document の捕捉段階)が先に動くため、公式の ext.input.key(優先度つき)で受ける。
  // ノードエディターにフォーカスがあるときだけ動き、そのあいだ3Dビューのショートカットは動かさない。
  function nodeKey(e) {
    if (!ED.el || !ED.el.contains(document.activeElement)) return false;
    const t = e.target;
    if (t.closest && t.closest('input,select,textarea')) return false; // 入力欄は普通に打てる(本体側も入力欄は無視する)
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && (k === 'z' || k === 'Z' || k === 'y' || k === 'Y')) return false; // 元に戻す・やり直しは全体のものに任せる
    if (k === ' ') { ED.spaceDown = true; return true; }
    const lower = k.length === 1 ? k.toLowerCase() : k;
    if (e.shiftKey && lower === 'a' && !mod) openMenu(ED.mouse.x, ED.mouse.y);
    else if (lower === 'x' || k === 'Delete' || k === 'Backspace') deleteSelected();
    else if (e.shiftKey && lower === 'd') duplicateSelected();
    else if (lower === 'g' && !mod) startGrab();
    else if (mod && e.altKey && lower === 'g') ungroupSelected();
    else if (mod && lower === 'g') groupSelected();
    else if (lower === 'm' && !mod) toggleSel('mute');
    else if (lower === 'h' && !mod) toggleSel('fold');
    else if (mod && lower === 'j') makeFrame();
    else if (mod && lower === 'c') { const g = ctxGraph(); if (g && ED.sel.size) { ED.clip = copyNodes(g, [...ED.sel]); NOTE('コピーしました', 1500); renderBar(); } }
    else if (mod && lower === 'v') pasteClip();
    else if (lower === 'a' && !mod) {
      const g = ctxGraph();
      if (g) {
        ED.sel = e.altKey ? new Set() : new Set(g.nodes.map((n) => n.id));
        refreshSel();
      }
    } else if (k === 'Tab') {
      const g = ctxGraph();
      const sg = g && [...ED.sel].find((i) => getNode(g, i) && getNode(g, i).type === 'group');
      if (sg != null && !e.shiftKey) enterGroup(sg);
      else exitGroup();
    } else if (k === 'Home') fitView();
    else if (k === 'Escape') {
      if (ED.drag && ED.drag.kind === 'grab') endGrab(false);
      ED.pending = null;
      closeMenu();
      for (const s of ED.nodesEl.querySelectorAll('.tn-sk.hot')) s.classList.remove('hot');
    } else if (k === 'Enter' && ED.drag && ED.drag.kind === 'grab') endGrab(true);
    else return true; // 使わないキーも、3Dビューへは渡さない(R・S・Tab などでオブジェクトが動かないように)
    return true;
  }
  function wireKeys() {
    ext.input.key(nodeKey, { priority: 100 });
    // 入力欄の中のキーは、3Dビューへ渡さない
    ED.el.addEventListener('keydown', (e) => { if (e.target.closest && e.target.closest('input,select,textarea')) e.stopPropagation(); });
    ED.el.addEventListener('keyup', (e) => { if (e.key === ' ') ED.spaceDown = false; });
    ED.el.addEventListener('blur', () => { ED.spaceDown = false; }, true);
  }
  // ワークスペース「シェーディング」のパネルに画面を作る
  function mountEditor(el) {
    if (ED.el) return;
    el.innerHTML = `<div class="tn-ed" tabindex="0" aria-label="ノードエディター"><div class="tn-bar">${BAR}</div><div class="tn-msg" hidden></div><div class="tn-cv"><div class="tn-world"><svg class="tn-links"></svg><div class="tn-nodes"></div></div><div class="tn-empty" hidden></div></div></div>`;
    ED.el = el.querySelector('.tn-ed');
    ED.bar = el.querySelector('.tn-bar');
    ED.cv = el.querySelector('.tn-cv');
    ED.world = el.querySelector('.tn-world');
    ED.svg = el.querySelector('.tn-links');
    ED.nodesEl = el.querySelector('.tn-nodes');
    ED.emptyEl = el.querySelector('.tn-empty');
    wireBar();
    wirePointers();
    wireKeys();
    renderAll();
  }

  /* ============================ 10. 組み込み(プロパティ欄・メニュー・保存・公開API) ============================ */
  const PS = { body: null, entry: null };
  const matOfEntry = (pub) => {
    const e = pub && (pub.slots ? pub : ext.core.entry(pub.id)); // プロパティ欄に渡るのは公開用の情報なので、内部のエントリーを引く
    if (!e || !e.slots || !e.slots.length) return null;
    const i = clamp(e.aslot | 0, 0, e.slots.length - 1);
    return e.slots[i] == null ? null : ext.material.get(e.slots[i]);
  };
  const usingNodes = (m) => !!(m && m.nodes && !m.nodes.off);
  function nodeImageIds(m) {
    const ids = new Set();
    if (m && m.tex) for (const k of Object.keys(m.tex)) if (m.tex[k] != null) ids.add(m.tex[k]);
    if (m && m.nodes) for (const g of allGraphs(m.nodes)) for (const n of g.nodes) if (n.props && n.props.img != null) {
      const im = resolveImg(n);
      if (im) ids.add(im.id);
    }
    return [...ids].map((id) => ext.image.get(id)).filter(Boolean);
  }
  function propsRender(body, entry) {
    let ps = body.querySelector('.tn-ps');
    if (!ps) {
      body.innerHTML = '';
      ps = document.createElement('div');
      ps.className = 'tn-ps';
      ps.innerHTML = `<label class="tn-sw"><input type="checkbox" data-r="use"><span>ノードを使う</span></label>
<div class="tn-row"><canvas class="tn-pv" width="112" height="112" aria-label="マテリアルのプレビュー球"></canvas><div class="tn-note" data-r="note"></div></div>
<div data-r="msgs"></div>
<div class="tn-row"><button type="button" class="te-spk" data-r="open">ノードエディターを開く</button><button type="button" class="te-spk" data-r="bake">ベイク…</button><button type="button" class="te-spk" data-r="del">ノードを削除</button></div>
<div data-r="links"></div>`;
      body.append(ps);
      ps.querySelector('[data-r="use"]').addEventListener('change', (e) => {
        const m = matOfEntry(PS.entry);
        if (m) useNodes(m.id, e.target.checked);
      });
      ps.querySelector('[data-r="open"]').addEventListener('click', () => {
        ED.tree = 'shader';
        ext.workspace.set('shading');
        UI.refreshAll();
      });
      ps.querySelector('[data-r="bake"]').addEventListener('click', () => UI.bake());
      ps.querySelector('[data-r="del"]').addEventListener('click', () => {
        const m = matOfEntry(PS.entry);
        if (!m || !m.nodes) return;
        ext.ui.dialog({
          title: 'ノードを削除', body: `「${esc(m.name)}」のノードを全部削除して、ノードを使わない状態(Phase 5の設定)に戻します。元に戻す(Ctrl+Z)で戻せます。`,
          buttons: [{ label: 'キャンセル' }, { label: '削除', primary: true, act: () => { m.nodes = null; COMP.delete(m.id); FAIL.delete(m.id); ED.path = []; ED.sel = new Set(); refreshMat(m.id); ext.history.commit('ノードを削除'); UI.refreshAll(); } }],
        });
      });
      ps.addEventListener('click', async (e) => {
        const b = e.target.closest('button[data-a]');
        if (!b) return;
        const id = +b.dataset.id;
        try {
          if (b.dataset.a === 'upd') {
            imageLinkUpdate(id);
            NOTE('コスチュームから画像を更新しました');
          } else if (b.dataset.a === 'draw') await sendToCostumeEditor(id);
        } catch (err) { NOTE(err.message, 5000); }
        UI.refreshProps();
      });
    }
    PS.body = ps;
    PS.entry = entry;
    psUpdate();
  }
  function psUpdate() {
    const ps = PS.body;
    if (!ps || !ps.isConnected) return;
    const m = matOfEntry(PS.entry);
    const q = (r) => ps.querySelector(`[data-r="${r}"]`);
    const on = usingNodes(m);
    q('use').checked = on;
    q('use').disabled = !m;
    q('open').hidden = !on;
    q('bake').hidden = !on;
    q('del').hidden = !(m && m.nodes);
    q('note').textContent = !m ? 'マテリアルがありません。' : on ? 'ノードでマテリアルを作っています。シェーディングのタブで編集します。' : m.nodes ? 'ノードは保存されていますが、いまは使っていません(Phase 5の設定で表示中)。' : 'いまの設定と同じ見た目のノードに変換して、細かく作り込めます。';
    const cv = ps.querySelector('canvas.tn-pv');
    const sig = m ? JSON.stringify(m) + '|' + (m.nodes ? matSig(m) : '') + ((FAIL.get(m.id) || {}).key || '') : '';
    if (cv._sig !== sig) {
      cv._sig = sig;
      pvBind(cv, () => matOfEntry(PS.entry));
    }
    let h = '';
    const st = m && STAT.get(m.id);
    if (st) {
      for (const e of st.errors) h += `<div class="tn-bad">エラー: ${esc(e.msg)}</div>`;
      for (const w of st.warns) h += `<div class="tn-warn">${esc(w.msg)}</div>`;
      if (st.failed) h += `<div class="tn-bad">シェーダーを作れなかったため、Phase 5の見た目で表示しています(ノードを直すと、もう一度試します)。<br>${esc((st.failed.log || '').split('\n').find((l) => l.includes('ERROR')) || '')}</div>`;
      if (on && st.alpha && m.blend === 'opaque') h += '<div class="tn-warn">このグラフは透過を使っています。マテリアルの「ブレンド」を「アルファブレンド」か「アルファクリップ」にすると効きます。</div>';
    }
    if (q('msgs').innerHTML !== h) q('msgs').innerHTML = h;
    const imgs = nodeImageIds(m).filter((i) => i.link || true);
    let lh = '';
    if (imgs.length) {
      lh = '<div class="tn-note" style="margin-top:4px">使っている画像</div>';
      for (const im of imgs) {
        lh += `<div class="tn-row"><span class="tn-note" style="flex:1;min-width:80px">${esc(im.name)}${im.link ? '(コスチューム連携)' : ''}</span>${im.link ? `<button type="button" class="te-spk" data-a="upd" data-id="${im.id}" title="コスチュームから取り直します">更新</button>` : ''}<button type="button" class="te-spk" data-a="draw" data-id="${im.id}" title="コスチュームエディターで描き直します">描く</button></div>`;
      }
    }
    if (q('links').innerHTML !== lh) q('links').innerHTML = lh;
  }
  UI.refreshProps = () => psUpdate();

  /* ---- ベイクのダイアログ ---- */
  UI.bake = function () {
    const e = activeEntry();
    const m = e && matOfEntry(e);
    if (!e || !usingNodes(m)) return NOTE('ノードを使うマテリアルのオブジェクトを選んでください');
    const body = document.createElement('div');
    body.className = 'tn-bk';
    const slots = e.slots.map((id, i) => `<option value="${i}"${i === clamp(e.aslot | 0, 0, e.slots.length - 1) ? ' selected' : ''}>${i + 1}: ${esc((ext.material.get(id) || {}).name || '')}</option>`).join('');
    body.innerHTML = `<div class="tn-note" style="margin-bottom:6px">メッシュをUV空間に描いて、ノードの結果を画像にします(画像リストに追加)。照明や影は入りません。</div>
${e.slots.length > 1 ? `<label>スロット <select data-b="slot">${slots}</select></label>` : ''}
<div class="tn-note">焼き込む項目</div>
${Object.keys(BAKE_CH).map((k) => `<label><input type="checkbox" data-b="ch" value="${k}"${k === 'base' ? ' checked' : ''}> ${BAKE_CH[k][0]}</label>`).join('')}
<label>大きさ <select data-b="size">${[256, 512, 1024, 2048, 4096].map((s) => `<option value="${s}"${s === 1024 ? ' selected' : ''}>${s}×${s}</option>`).join('')}</select></label>
<label>縁のにじみ補正 <input type="number" data-b="margin" min="0" max="32" step="1" value="4" style="width:72px"> px</label>`;
    ext.ui.dialog({
      title: 'ノードをベイク', body, width: 380,
      buttons: [{ label: 'キャンセル' }, {
        label: '焼き込む', primary: true,
        act: ({ body: b }) => {
          const channels = [...b.querySelectorAll('[data-b="ch"]:checked')].map((x) => x.value);
          if (!channels.length) { NOTE('焼き込む項目を選んでください'); return false; }
          try {
            const made = bake({ id: e.id, slot: +((b.querySelector('[data-b="slot"]') || {}).value || e.aslot || 0), channels, size: +b.querySelector('[data-b="size"]').value, margin: +b.querySelector('[data-b="margin"]').value });
            ext.history.commit('ノードをベイク');
            NOTE(`ベイクしました: ${Object.keys(made).map((k) => BAKE_CH[k][0]).join('・')}(画像リストに追加)`, 5000);
            UI.refreshProps();
          } catch (err) {
            NOTE('ベイクできませんでした: ' + err.message, 6000);
            return false;
          }
        },
      }],
    });
  };

  /* ---- 公開API: PaintThree.nodes ---- */
  const worldApi = {
    enabled: () => { const g = worldGraph(); return !!(g && g.on); },
    use: useWorld,
    graph: () => clone(worldGraph()),
    texture: () => (WORLD.rt ? WORLD.rt.texture : null), // 等距円筒(1024×512)
    envMap: () => (WORLD.env ? WORLD.env.texture : null), // PMREM(環境照明)
    background: () => (WORLD.bg ? WORLD.bg.texture : null), // 立方体(背景)
    status: () => clone(WORLD.status),
    // Phase 7 などが背景・環境を自分で扱うときは false にする(ノードの結果は texture()/envMap() で使える)
    setApplyToViewport(v) { WORLD.apply = !!v; if (!v) { const sc = ext.viewport.scene(); if (sc && WORLD.applied) { if (sc.environment === (WORLD.env && WORLD.env.texture)) sc.environment = null; if (sc.background === (WORLD.bg && WORLD.bg.texture)) sc.background = null; } WORLD.applied = false; ext.viewport.invalidate(); } else worldSchedule(); },
    update: worldSchedule,
    onChange(fn) { WORLD.listeners.add(fn); return () => WORLD.listeners.delete(fn); },
  };
  PT.nodes = {
    version: 1,
    types: () => Object.keys(NODES).filter((t) => !NODES[t].noMenu).map((t) => ({ type: t, label: NODES[t].label, cat: NODES[t].cat, ins: NODES[t].ins.map((s) => ({ k: s.k, t: s.t })), outs: NODES[t].outs.map((s) => ({ k: s.k, t: s.t })) })),
    isUsing: (id) => usingNodes(ext.material.get(id)),
    use: useNodes,
    graph: (id) => { const m = ext.material.get(id); return m && m.nodes ? clone(m.nodes) : null; },
    // グラフを丸ごと差し替える(履歴に1回記録)
    setGraph(id, graph, label) {
      const m = ext.material.get(id);
      if (!m) return false;
      m.nodes = normalize(clone(graph));
      COMP.delete(id);
      FAIL.delete(id);
      refreshMat(id);
      ext.history.commit(label || 'ノードを設定');
      UI.refreshAll();
      return true;
    },
    // 現在編集中のツリーではなく、指定マテリアルのグラフにノードを足す(スクリプト用)
    addNode(id, type, x, y, o) {
      const m = ext.material.get(id);
      if (!m || !m.nodes || !NODES[type]) return null;
      const n = mkNode(m.nodes, type, x, y, o);
      normalize(m.nodes);
      refreshMat(id);
      ext.history.commit('ノードを追加');
      UI.refreshAll();
      return n.id;
    },
    connect(id, from, to) {
      const m = ext.material.get(id);
      if (!m || !m.nodes) return 'ノードがありません';
      const why = canLink(m.nodes, m.nodes, from, to);
      if (why) return why;
      addLink(m.nodes, from[0], from[1], to[0], to[1]);
      refreshMat(id);
      ext.history.commit('ノードをつなぐ');
      UI.refreshAll();
      return null;
    },
    compile: (id) => {
      const m = ext.material.get(id);
      if (!m || !m.nodes) return null;
      const r = compileTree(m.nodes, { mode: 'shader', imgOf: resolveImg });
      return { key: r.key, errors: r.errors, warns: r.warns, flags: r.flags, code: r.code, textures: r.texs.length, constants: r.poolN };
    },
    status: (id) => clone(STAT.get(id) || null),
    failed: (id) => (FAIL.has(id) ? { log: FAIL.get(id).log } : null), // GLSLのコンパイルに失敗したときの記録(なければ null)
    bake,
    world: worldApi,
    costume: { pick: pickCostume, update: imageLinkUpdate, send: sendToCostumeEditor },
    openEditor() { ext.workspace.set('shading'); UI.refreshAll(); },
    limits: { nodes: NODE_LIMIT, textures: TEX_LIMIT },
  };

  /* ---- 組み込み ---- */
  const style = document.createElement('style');
  style.id = 'three-nodes-css';
  style.textContent = CSS + '#three-editor .tn-frame{pointer-events:none}#three-editor .tn-frame .tn-fh{pointer-events:auto}';
  document.head.append(style);

  ext.material.provider(provider);
  ext.viewport.onAfterRender(checkPrograms);
  ext.workspace.register('shading', {
    label: 'シェーディング',
    title: 'ノードでマテリアルとワールドを作ります',
    layout: { areas: ['tools view vs right', 'tools hs vs right', 'tools nodes vs right'] },
    panels: ['nodes'],
    onPanel(name, el) { if (name === 'nodes') mountEditor(el); },
    enter() { UI.refreshAll(); },
  });
  ext.ui.propsSection({
    id: 'nodes', title: 'ノード', order: 95,
    when: (e) => !!e,
    render: (body, entry) => propsRender(body, entry),
  });
  ext.ui.menu.add('material', [
    { sep: 1 },
    { label: 'ノードを使う', check: () => usingNodes(matOfEntry(activeEntry())), disabled: () => !matOfEntry(activeEntry()), act: () => { const m = matOfEntry(activeEntry()); if (m) useNodes(m.id, !usingNodes(m)); } },
    { label: 'ノードエディターを開く', act: () => { ED.tree = 'shader'; PT.nodes.openEditor(); } },
    { label: 'ワールドノード…', act: () => { ED.tree = 'world'; PT.nodes.openEditor(); } },
    { label: 'ノードをベイク…', disabled: () => !usingNodes(matOfEntry(activeEntry())), act: () => UI.bake() },
    { label: 'コスチュームから画像を取り込む…', act: async () => { const r = await pickCostume(); if (r) { const id = ext.image.add(r.canvas, r.name, r.link); if (id != null) NOTE(`画像「${r.name}」を取り込みました`); } } },
  ]);
  ext.image.sources.register({ id: 'costume', label: 'コスチューム', title: 'コスチュームエディターのコスチュームを画像として取り込みます', pick: () => pickCostume() });
  ext.serial.register('nodes', {
    version: 1,
    toJSON: () => ({ views: Object.fromEntries([...ED.views].slice(-200).map(([k, v]) => [k, { x: Math.round(v.x), y: Math.round(v.y), z: +v.z.toFixed(3) }])) }),
    fromJSON(d) {
      ED.views = new Map();
      if (d && d.views) for (const k of Object.keys(d.views)) { const v = d.views[k]; if (v && isNum(v.x) && isNum(v.y) && isNum(v.z)) ED.views.set(k, { x: v.x, y: v.y, z: clamp(v.z, 0.25, 2) }); }
    },
    clear() { ED.views = new Map(); },
  });
  const refreshEv = () => {
    for (const k of [...COMP.keys()]) COMP.delete(k);
    FAIL.clear();
    ED.pending = null;
    UI.refreshAll();
  };
  ext.on('historyRestore', () => { refreshEv(); worldSchedule(); });
  ext.on('sceneImport', () => { refreshEv(); worldSchedule(); });
  ext.on('selection', () => { ED.sel = new Set(); UI.refreshAll(); });
  ext.on('frame', () => {
    if (!ED.el || !ED.el.offsetParent) return;
    const k = ED.tree + ':' + (ED.tree === 'shader' ? activeSlotMatId() : 'w');
    if (k !== ED.lastKey) {
      ED.lastKey = k;
      ED.path = [];
      ED.sel = new Set();
      ED.pending = null;
      renderAll();
    }
  });
  ext.onReady(() => worldSchedule());
  ext.help.section('ノードエディター(Phase 6)', [
    ['シェーディングのタブ', '上にビューポート、下にノードエディター。マテリアルのプロパティの「ノードを使う」で、いまの設定と同じ見た目のノードに変換できます'],
    ['ノードを追加', 'Shift+A または「＋ 追加」(検索つき)'],
    ['つなぐ', 'ソケットからソケットへドラッグ / 2回タップ(出力→入力)。つなぎは、つないだ先のソケットから外せます'],
    ['つなぎを切る', 'Ctrl+右ドラッグ、または「カット」ボタンで線を引く'],
    ['選択・移動', 'クリック(Shift で追加)・ドラッグで範囲選択・ノードのドラッグ / G で移動(PC)'],
    ['画面操作', '中ボタン・Space+ドラッグ・「手」ボタン・タッチは空白をドラッグで移動、ホイール・ピンチで拡大縮小'],
    ['整理', 'M ミュート / H 折りたたみ / Shift+D 複製 / X 削除 / Ctrl+J フレーム / Ctrl+C・V コピー・貼り付け'],
    ['グループ', 'Ctrl+G でグループ化、Tab で中に入る(もう一度 Tab で出る)、Ctrl+Alt+G で解除。グループ入出力のソケットは中のノードで増減できます'],
    ['シェーダーの合成(近似)', '複数のシェーダー(ミックス・加算)の合成は、ベースカラー・金属・粗さ・発光・アルファ・法線などのPBRパラメーターを混ぜる「近似」です。真のマルチBSDF合成(光の反射の合成)には未対応です。透過は、アルファで表現します'],
    ['画像テクスチャの上限', '1つのマテリアルで使える画像は8枚までです(同じ画像・同じ設定は1枚と数えます)。超えるとマゼンタで表示し、警告を出します'],
    ['ワールド', '「ワールド」タブ → 「ワールドノードを使う」。背景と環境照明をノードで作ります'],
    ['ベイク', 'プロパティの「ベイク…」。ノードの結果を、UVに沿った画像にします'],
    ['コスチューム', '画像の入力元「コスチューム」で取り込み、「更新」で取り直し、「描く」でコスチュームエディターで描き直せます'],
  ]);
  ext.feature(6, { name: 'ノードエディター', done: true, note: '約50種のノード・グループ・フレーム・ワールド・ベイク・コスチューム連携。シェーダーの合成はPBRパラメーターの混合による近似(docs参照)' });
})(window);
