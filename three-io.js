/* =====================================================================
 EditorS 3Dエディター — ファイルの読み込み・書き出し: .glb / .gltf / .blend (three-io.js)
 ---------------------------------------------------------------------
 ・three-editor.js の PaintThree.ext だけを使う追加モジュール(本体は変更しない)。index.html で three-anim.js の「後ろ」に読み込む
 ・外部ライブラリ・Worker・ES Modules・fetch は使わない(file:// のダブルクリック起動と GitHub Pages の両方で動く)
 ・やりとりの形は、エディターの共通データ(PaintThree.ext.core.exportScene() の形: { objects, materials, images })そのもの
   読み込み: ファイルのバイト列 → その形 → ext.core.importScene(…, { append:true })
   書き出し: ext.core.exportScene()(+モディファイアを通した形) → その形 → ファイルのバイト列
 ・座標系: エディターは Y-up(右手)。glTF も Y-up なのでそのまま。.blend は Z-up なので (x,y,z) → (x,z,-y) に変換する

 ■ このファイルの構成(節の見出しで検索できます)
   1. 小道具           … バイト列・Base64・4×4行列・色
   2. glTF 書き出し    … メッシュ(三角形化・法線・UV・スロット別プリミティブ)・マテリアル・テクスチャ(ノードの画像テクスチャ・粗さ/メタリックの合成を含む)・階層・カメラ・ライト・ボーン(スキン・重み)・アニメーション(オブジェクトとボーン)
   3. glTF 読み込み    … .glb / .gltf(アクセサー・スパース・三角形ストリップ/ファン・KHR_lights_punctual・KHR_texture_transform ほか)
   4. 圧縮の解凍       … gzip(ブラウザ標準)と zstd(自前の解凍器)。.blend の圧縮保存に使う
   5. .blend 読み込み  … SDNA(構造定義)を読んで構造を組み立てる方式。メッシュ・UV・マテリアル・オブジェクト・親子・カメラ・ライト・埋め込み画像・アーマチュア(ボーン・ロール・ポーズ)・スキンの重み(頂点グループ)・ノード経由のテクスチャ
   6. .blend 書き出し  … 最小の SDNA で Object・Mesh・Material・Camera・Light のブロックを書く(アペンド用。実機未検証)
   7. 画面(メニュー・ダイアログ・ドラッグ&ドロップ)と公開API PaintThree.io
 ===================================================================== */
(function (global) {
  'use strict';

  /* ============================ 1. 小道具 ============================ */
  const TE = new TextEncoder();
  const TD = new TextDecoder('utf-8');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const num = (v, d) => {
    v = +v;
    return Number.isFinite(v) ? v : d;
  };
  const HID = 1 << 30; // three-editor.js の面フラグ(非表示)。slot = (sm & (HID-1)) >> 1、なめらか = sm & 1
  const slotOfSm = (sm) => (sm & (HID - 1)) >> 1;
  const mkSm = (smooth, slot) => (smooth ? 1 : 0) | (Math.max(0, slot | 0) << 1);

  function b64enc(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64dec(str) {
    const s = atob(str);
    const u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  const dataUrl = (mime, u8) => 'data:' + mime + ';base64,' + b64enc(u8);
  function parseDataUrl(s) {
    const m = /^data:([^;,]*)((?:;[^;,]*)*?),(.*)$/s.exec(String(s));
    if (!m) return null;
    const isB64 = /;base64/i.test(m[2]);
    return { mime: m[1] || 'application/octet-stream', bytes: isB64 ? b64dec(m[3]) : TE.encode(decodeURIComponent(m[3])) };
  }
  function sniffImage(u) {
    if (u.length > 8 && u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return 'image/png';
    if (u.length > 3 && u[0] === 0xff && u[1] === 0xd8) return 'image/jpeg';
    if (u.length > 12 && u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50) return 'image/webp';
    if (u.length > 6 && u[0] === 0x47 && u[1] === 0x49 && u[2] === 0x46) return 'image/gif';
    if (u.length > 2 && u[0] === 0x42 && u[1] === 0x4d) return 'image/bmp';
    if (u.length > 12 && u[0] === 0xab && u[1] === 0x4b && u[2] === 0x54 && u[3] === 0x58) return 'image/ktx2';
    return null;
  }
  const concat = (list) => {
    let n = 0;
    for (const a of list) n += a.length;
    const out = new Uint8Array(n);
    let o = 0;
    for (const a of list) {
      out.set(a, o);
      o += a.length;
    }
    return out;
  };
  const pad4 = (n) => (n + 3) & ~3;

  // ---- 4×4 行列(列優先の16個。Three.js と同じ並び) ----
  const M4 = {
    ident: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    mul(a, b) {
      const o = new Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      return o;
    },
    compose(t, q, s) {
      const [x, y, z, w] = q;
      const x2 = x + x, y2 = y + y, z2 = z + z;
      const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
      return [
        (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
        (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
        (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
        t[0], t[1], t[2], 1,
      ];
    },
    decompose(m) {
      let sx = Math.hypot(m[0], m[1], m[2]);
      const sy = Math.hypot(m[4], m[5], m[6]);
      const sz = Math.hypot(m[8], m[9], m[10]);
      const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
      if (det < 0) sx = -sx;
      const ix = sx ? 1 / sx : 0, iy = sy ? 1 / sy : 0, iz = sz ? 1 / sz : 0;
      const r = [m[0] * ix, m[1] * ix, m[2] * ix, m[4] * iy, m[5] * iy, m[6] * iy, m[8] * iz, m[9] * iz, m[10] * iz];
      return { t: [m[12], m[13], m[14]], q: quatFromRot(r), s: [sx, sy, sz] };
    },
    inv(m) {
      const a = m, o = new Array(16);
      const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
      const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return M4.ident();
      det = 1 / det;
      o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * det; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * det; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * det; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * det;
      o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * det; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * det; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * det; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * det;
      o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * det; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * det; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * det; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * det;
      o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * det; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * det; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * det; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * det;
      return o;
    },
    isIdent(m, eps) {
      eps = eps || 1e-9;
      const I = M4.ident();
      for (let i = 0; i < 16; i++) if (Math.abs(m[i] - I[i]) > eps) return false;
      return true;
    },
  };
  // 3×3 回転(列優先の9個)→ クォータニオン [x,y,z,w]
  function quatFromRot(m) {
    const m11 = m[0], m12 = m[3], m13 = m[6], m21 = m[1], m22 = m[4], m23 = m[7], m31 = m[2], m32 = m[5], m33 = m[8];
    const tr = m11 + m22 + m33;
    let x, y, z, w;
    if (tr > 0) {
      const s = 0.5 / Math.sqrt(tr + 1);
      w = 0.25 / s;
      x = (m32 - m23) * s;
      y = (m13 - m31) * s;
      z = (m21 - m12) * s;
    } else if (m11 > m22 && m11 > m33) {
      const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
      w = (m32 - m23) / s;
      x = 0.25 * s;
      y = (m12 + m21) / s;
      z = (m13 + m31) / s;
    } else if (m22 > m33) {
      const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
      w = (m13 - m31) / s;
      x = (m12 + m21) / s;
      y = 0.25 * s;
      z = (m23 + m32) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
      w = (m21 - m12) / s;
      x = (m13 + m31) / s;
      y = (m23 + m32) / s;
      z = 0.25 * s;
    }
    const l = Math.hypot(x, y, z, w) || 1;
    return [x / l, y / l, z / l, w / l];
  }
  const qmul = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
  const qnorm = (q) => {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  };
  const qaxis = (ax, ang) => {
    const l = Math.hypot(ax[0], ax[1], ax[2]);
    if (!l) return [0, 0, 0, 1];
    const s = Math.sin(ang / 2) / l;
    return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(ang / 2)];
  };

  // ---- 色(エディターの色は #rrggbb の sRGB。glTF・Blender の数値は線形) ----
  const s2l = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const l2s = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  function hexToLin(h) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || ''));
    const n = m ? parseInt(m[1], 16) : 0xffffff;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => s2l(x / 255));
  }
  const linToHex = (r, g, b) => '#' + [r, g, b].map((x) => clamp(Math.round(l2s(clamp(num(x, 0), 0, 1)) * 255), 0, 255).toString(16).padStart(2, '0')).join('');
  const rd = (v, n) => Math.round(v * (n || 1e6)) / (n || 1e6);

  const warnList = () => {
    const w = [];
    w.add = (s) => {
      if (!w.includes(s)) w.push(s);
    };
    return w;
  };
  const IOError = (m) => Object.assign(new Error(m), { io: true });

  // 面の三角形分け(耳切り法。面の法線へ投影して判定)。P = 角の座標の配列。戻り値 = [[i,j,k],…](P の添え字)
  function triangulate(P) {
    const n = P.length;
    if (n < 3) return [];
    if (n === 3) return [[0, 1, 2]];
    // Newell 法の法線
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < n; i++) {
      const a = P[i], b = P[(i + 1) % n];
      nx += (a[1] - b[1]) * (a[2] + b[2]);
      ny += (a[2] - b[2]) * (a[0] + b[0]);
      nz += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-20) return fanTris(n);
    nx /= nl; ny /= nl; nz /= nl;
    // 法線に垂直な2軸へ投影
    const ax = Math.abs(nx) > 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ux = ny * ax[2] - nz * ax[1], uy = nz * ax[0] - nx * ax[2], uz = nx * ax[1] - ny * ax[0];
    const ul = Math.hypot(ux, uy, uz);
    ux /= ul; uy /= ul; uz /= ul;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    const Q = P.map((p) => [p[0] * ux + p[1] * uy + p[2] * uz, p[0] * vx + p[1] * vy + p[2] * vz]);
    if (n === 4) {
      // 四角形: 両方の三角形が同じ向きになる対角線を選ぶ(凹みのある四角形でも壊れにくい)
      const cr = (a, b, c) => (Q[b][0] - Q[a][0]) * (Q[c][1] - Q[a][1]) - (Q[b][1] - Q[a][1]) * (Q[c][0] - Q[a][0]);
      if (cr(0, 1, 2) > 0 && cr(0, 2, 3) > 0) return [[0, 1, 2], [0, 2, 3]];
      if (cr(1, 2, 3) > 0 && cr(1, 3, 0) > 0) return [[1, 2, 3], [1, 3, 0]];
      return [[0, 1, 2], [0, 2, 3]];
    }
    // Newell 法線を基準にした投影なので、面は常に反時計回り(面積が正)になる
    const idx = [];
    for (let i = 0; i < n; i++) idx.push(i);
    const out = [];
    const cross = (a, b, c) => (Q[b][0] - Q[a][0]) * (Q[c][1] - Q[a][1]) - (Q[b][1] - Q[a][1]) * (Q[c][0] - Q[a][0]);
    const inTri = (p, a, b, c) => cross(a, b, p) >= -1e-12 && cross(b, c, p) >= -1e-12 && cross(c, a, p) >= -1e-12;
    let guard = n * n + 10;
    while (idx.length > 3 && guard-- > 0) {
      let ear = -1;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (cross(a, b, c) <= 1e-14) continue;
        let ok = true;
        for (const p of idx) {
          if (p === a || p === b || p === c) continue;
          if (inTri(p, a, b, c)) {
            ok = false;
            break;
          }
        }
        if (ok) {
          ear = i;
          break;
        }
      }
      if (ear < 0) break;
      out.push([idx[(ear + idx.length - 1) % idx.length], idx[ear], idx[(ear + 1) % idx.length]]);
      idx.splice(ear, 1);
    }
    if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
    else if (idx.length > 3) for (let i = 1; i + 1 < idx.length; i++) out.push([idx[0], idx[i], idx[i + 1]]);
    return out;
  }
  const fanTris = (n) => {
    const o = [];
    for (let i = 1; i + 1 < n; i++) o.push([0, i, i + 1]);
    return o;
  };

  /* ============================ 2. glTF 書き出し ============================ */
  const GL = { BYTE: 5120, UBYTE: 5121, SHORT: 5122, USHORT: 5123, UINT: 5125, FLOAT: 5126, ARRAY: 34962, ELEMENT: 34963 };
  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm3 = (a) => {
    const l = len3(a);
    return l > 1e-20 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
  };
  // 面の法線(Newell 法。three-editor.js の faceNormal と同じ)
  function faceNormalOf(v, f) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < f.length; i++) {
      const a = v[f[i]], b = v[f[(i + 1) % f.length]];
      x += (a[1] - b[1]) * (a[2] + b[2]);
      y += (a[2] - b[2]) * (a[0] + b[0]);
      z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return norm3([x, y, z]);
  }
  // 頂点の法線: 角の大きさで重みづけ(three-editor.js の rebuildGeo と同じ)。smoothOnly=true: なめらかな面だけを平均する
  function vertexNormals(m, smoothOnly) {
    const acc = m.v.map(() => [0, 0, 0]);
    const fns = [];
    for (let i = 0; i < m.f.length; i++) {
      const f = m.f[i];
      const n = faceNormalOf(m.v, f);
      fns.push(n);
      if (smoothOnly && !(m.sm[i] & 1)) continue;
      const k = f.length;
      for (let j = 0; j < k; j++) {
        const p = m.v[f[j]];
        const a = norm3(sub3(m.v[f[(j + 1) % k]], p));
        const b = norm3(sub3(m.v[f[(j + k - 1) % k]], p));
        const w = Math.acos(clamp(dot3(a, b), -1, 1));
        for (let c = 0; c < 3; c++) acc[f[j]][c] += n[c] * w;
      }
    }
    return { vn: acc.map(norm3), fns };
  }

  class BinBuilder {
    constructor() {
      this.parts = [];
      this.size = 0;
      this.views = [];
      this.accessors = [];
    }
    addView(u8, target) {
      const off = pad4(this.size);
      if (off > this.size) this.parts.push(new Uint8Array(off - this.size));
      this.parts.push(u8);
      this.size = off + u8.length;
      const v = { buffer: 0, byteOffset: off, byteLength: u8.length };
      if (target) v.target = target;
      this.views.push(v);
      return this.views.length - 1;
    }
    addAccessor(arr, type, comp, o) {
      o = o || {};
      const ncomp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type];
      const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
      const view = this.addView(bytes, o.target);
      const acc = { bufferView: view, componentType: comp, count: arr.length / ncomp, type };
      if (o.min) acc.min = o.min;
      if (o.max) acc.max = o.max;
      this.accessors.push(acc);
      return this.accessors.length - 1;
    }
    finish() {
      const end = pad4(this.size);
      if (end > this.size) this.parts.push(new Uint8Array(end - this.size));
      return concat(this.parts);
    }
  }

  // マテリアルの KHR_texture_transform(回転0のときだけ。エディターの v は上向き、glTF は下向きなので offset を変換する)
  function texXform(m, warn) {
    const tile = m.tile || [1, 1], off = m.off || [0, 0];
    const sx = num(tile[0], 1), sy = num(tile[1], 1), tx = num(off[0], 0), ty = num(off[1], 0);
    if (Math.abs(num(m.rot, 0)) > 1e-9) {
      warn.add('テクスチャの回転(' + (m.name || '') + ')は書き出されません(回転を0にするか、画像を回しておいてください)');
      return null;
    }
    if (sx === 1 && sy === 1 && tx === 0 && ty === 0) return null;
    return { offset: [rd(tx), rd(1 - sy - ty)], scale: [sx, sy] };
  }

  /* ---- ノードのマテリアル(mat.nodes)→ glTF に書ける形 ---- */
  // マテリアル出力につながったシェーダーから、色・金属度・粗さ・発光・アルファ・ノーマルと、それぞれのテクスチャ(画像)を取り出す。
  // 画像テクスチャ(マッピング・色の掛け算・RGB分離・数式の掛け算を経由してもよい)はテクスチャとして書き出す。
  // ノイズなどの手続き的なノードは glTF に書けないので、警告を出して、そのまま使えるところだけ書き出す。
  const NODE_LABEL = { noise: 'ノイズ', checker: 'チェッカー', gradient: 'グラデーション', voronoi: 'ボロノイ', brick: 'レンガ', wave: '波', ramp: 'カラーランプ', bricon: '明るさ/コントラスト', hsv: '色相/彩度/明度', gamma: 'ガンマ', invert: '反転', fresnel: 'フレネル', geometry: 'ジオメトリ情報', texcoord: 'テクスチャ座標', bump: 'バンプ', group: 'ノードグループ', vecmath: 'ベクトル演算' };
  const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  function nodeMaterial(m) {
    const g = m && m.nodes;
    if (!g || g.off || !Array.isArray(g.nodes) || !Array.isArray(g.links)) return m;
    const warns = new Set(), proc = new Set();
    const N = new Map(g.nodes.map((n) => [n.id, n]));
    const labelOf = (n) => NODE_LABEL[n.type] || n.type;
    const linkOf = (n, sock) => g.links.find((l) => l.to[0] === n.id && l.to[1] === sock) || null;
    const srcOf = (n, sock) => {
      let l = linkOf(n, sock), k = 0;
      while (l && k++ < 60) {
        const s = N.get(l.from[0]);
        if (!s) return null;
        if (s.type !== 'reroute') return { node: s, out: l.from[1] };
        l = linkOf(s, 'in');
      }
      return null;
    };
    const val = (n, sock, d) => (n.inputs && n.inputs[sock] !== undefined && n.inputs[sock] !== null ? n.inputs[sock] : d);
    // 画像ノードのマッピング(タイル・ずらし)
    const xfOf = (n) => {
      const s = srcOf(n, 'vec');
      if (!s || s.node.type === 'texcoord') return null;
      if (s.node.type !== 'mapping') {
        proc.add('UVの変形(' + labelOf(s.node) + ')');
        return null;
      }
      const mp = s.node, ty = (mp.props && mp.props.type) || 'p5';
      if (['loc', 'rot', 'scale'].some((k) => linkOf(mp, k))) {
        proc.add('マッピングの入力につないだノード');
        return null;
      }
      const up = srcOf(mp, 'vec');
      if (up && up.node.type !== 'texcoord') proc.add('マッピングの前のUV変形');
      const loc = val(mp, 'loc', [0, 0, 0]), rot = val(mp, 'rot', [0, 0, 0]), sc = val(mp, 'scale', [1, 1, 1]);
      if (ty === 'texture') {
        const sx = num(sc[0], 1) || 1, sy = num(sc[1], 1) || 1;
        return { tile: [1 / sx, 1 / sy], off: [-num(loc[0], 0) / sx, -num(loc[1], 0) / sy], rot: num(rot[2], 0), name: m.name };
      }
      return { tile: [num(sc[0], 1), num(sc[1], 1)], off: [num(loc[0], 0), num(loc[1], 0)], rot: num(rot[2], 0), name: m.name };
    };
    const imgTex = (n, ch) => (n.props && n.props.img != null ? { lin: [1, 1, 1], f: 1, tex: { img: n.props.img, ch, xf: xfOf(n) } } : null);
    function colorOf(n, sock, d) {
      const s = srcOf(n, sock);
      return s ? colorFrom(s.node, s.out) : { lin: hexToLin(val(n, sock, d)), tex: null };
    }
    function colorFrom(n, out) {
      if (n.type === 'rgb') return { lin: hexToLin((n.props && n.props.c) || '#cccccc'), tex: null };
      if (n.type === 'image' && out === 'color') {
        const r = imgTex(n, 'color');
        if (r) return r;
        proc.add('画像が選ばれていない画像テクスチャ');
        return { lin: [0.8, 0.8, 0.8], tex: null };
      }
      if (n.type === 'mixcolor') {
        const blend = (n.props && n.props.blend) || 'mix', fac = linkOf(n, 'fac') ? null : num(val(n, 'fac', 0.5), 0.5);
        const a = colorOf(n, 'a', '#808080'), b = colorOf(n, 'b', '#808080');
        if (fac !== null) {
          if (fac <= 0.001) return a;
          if (fac >= 0.999 && blend === 'mix') return b;
          if (fac >= 0.999 && blend === 'multiply' && !(a.tex && b.tex)) return { lin: a.lin.map((x, i) => x * b.lin[i]), tex: a.tex || b.tex };
        }
        proc.add('色のミックス(掛け算・ファクター1以外)');
        return a.tex ? a : b.tex ? b : a;
      }
      proc.add(labelOf(n));
      return { lin: [0.8, 0.8, 0.8], tex: null };
    }
    function floatOf(n, sock, d) {
      const s = srcOf(n, sock);
      return s ? floatFrom(s.node, s.out) : { f: num(val(n, sock, d), d), tex: null };
    }
    function floatFrom(n, out) {
      if (n.type === 'value') return { f: num(n.props && n.props.v, 0.5), tex: null };
      if (n.type === 'image' && out === 'alpha') {
        const r = imgTex(n, 'alpha');
        return r ? { f: 1, tex: r.tex } : { f: 1, tex: null };
      }
      if (n.type === 'math' && n.props && n.props.op === 'mul') {
        const a = floatOf(n, 'a', 0.5), b = floatOf(n, 'b', 0.5);
        if (a.tex && b.tex) {
          proc.add('数式(画像どうしの掛け算)');
          return a;
        }
        return { f: a.f * b.f, tex: a.tex || b.tex };
      }
      if (n.type === 'seprgb') {
        const c = colorOf(n, 'color', '#808080'), i = 'rgb'.indexOf(out);
        if (c.tex && c.tex.ch === 'color' && i >= 0) return { f: c.lin[i], tex: Object.assign({}, c.tex, { ch: out }) };
        return { f: c.lin[Math.max(0, i)], tex: null };
      }
      if (n.type === 'rgbbw') {
        const c = colorOf(n, 'color', '#808080');
        return { f: c.tex ? 1 : luma(c.lin[0], c.lin[1], c.lin[2]), tex: c.tex };
      }
      proc.add(labelOf(n));
      return { f: 0.5, tex: null };
    }
    function normalOf(n, sock) {
      const s = srcOf(n, sock);
      if (!s) return null;
      if (s.node.type === 'normalmap') {
        const c = colorOf(s.node, 'color', '#8080ff');
        if (c.tex && c.tex.ch === 'color') return { tex: c.tex, str: num(floatOf(s.node, 'str', 1).f, 1) };
        proc.add('ノーマルマップ(画像でないもの)');
        return null;
      }
      proc.add(labelOf(s.node));
      return null;
    }
    function shaderOf(n, depth) {
      if (depth > 20) return null;
      const t = n.type;
      if (t === 'principled') return { kind: 'pbr', n };
      if (t === 'diffuse' || t === 'toon') return { kind: 'diffuse', n };
      if (t === 'glossy') return { kind: 'glossy', n };
      if (t === 'emission') return { kind: 'emission', n };
      if (t === 'mixshader' || t === 'addshader') {
        const sa = srcOf(n, 'a'), sb = srcOf(n, 'b');
        const A = sa && shaderOf(sa.node, depth + 1), Bb = sb && shaderOf(sb.node, depth + 1);
        if (A && Bb) {
          if (A.kind === 'emission' && Bb.kind !== 'emission') return Object.assign({}, Bb, { emit: A });
          if (Bb.kind === 'emission' && A.kind !== 'emission') return Object.assign({}, A, { emit: Bb });
          warns.add('マテリアル「' + (m.name || '') + '」: ミックスシェーダー・加算シェーダーは、1つ目のシェーダーだけを書き出しました');
          return A;
        }
        return A || Bb || null;
      }
      return null;
    }
    const outN = g.nodes.find((n) => n.type === 'output');
    const first = outN && srcOf(outN, 'surface');
    const S = first && shaderOf(first.node, 0);
    if (!S) return m;
    const n = S.n;
    let base = { lin: [0.8, 0.8, 0.8], tex: null }, metal = { f: 0, tex: null }, rough = { f: 0.5, tex: null }, emitC = { lin: [0, 0, 0], tex: null }, estr = 1, alpha = { f: 1, tex: null }, nrm = null;
    if (S.kind === 'pbr') {
      base = colorOf(n, 'base', '#b4b4b4');
      metal = floatOf(n, 'metal', 0);
      rough = floatOf(n, 'rough', 0.5);
      emitC = colorOf(n, 'emit', '#000000');
      if (srcOf(n, 'estr')) proc.add('発光の強さにつないだノード');
      else estr = num(val(n, 'estr', 1), 1);
      alpha = floatOf(n, 'alpha', 1);
      nrm = normalOf(n, 'normal');
    } else if (S.kind === 'diffuse') {
      base = colorOf(n, 'color', '#cccccc');
      rough = { f: 1, tex: null };
      nrm = normalOf(n, 'normal');
    } else if (S.kind === 'glossy') {
      base = colorOf(n, 'color', '#ffffff');
      metal = { f: 1, tex: null };
      rough = floatOf(n, 'rough', 0.2);
      nrm = normalOf(n, 'normal');
    } else if (S.kind === 'emission') {
      base = { lin: [0, 0, 0], tex: null };
      emitC = colorOf(n, 'color', '#ffffff');
      estr = num(val(n, 'str', 1), 1);
    }
    if (S.emit) {
      const en = S.emit.n;
      emitC = colorOf(en, 'color', '#ffffff');
      estr = num(val(en, 'str', 1), 1);
    }
    let blend = 'opaque', opacity = 1;
    if (alpha.tex) {
      if (alpha.tex.ch === 'alpha' && base.tex && base.tex.img === alpha.tex.img) {
        blend = m.blend === 'clip' ? 'clip' : 'blend';
        opacity = clamp(alpha.f, 0, 1);
      } else proc.add('ベースカラーと別の画像のアルファ');
    } else if (alpha.f < 0.999) {
      blend = 'blend';
      opacity = clamp(alpha.f, 0, 1);
    }
    if (proc.size) warns.add('マテリアル「' + (m.name || '') + '」: ' + [...proc].join('・') + ' は、そのままでは書き出せません(色や数値だけ書き出しました)。ノードの「ベイク…」で画像にして、画像テクスチャとしてつなぐと、テクスチャとして書き出せます');
    return Object.assign({}, m, {
      isNode: true,
      nt: { base: base.tex, emit: emitC.tex, normal: nrm && nrm.tex, rough: rough.tex, metal: metal.tex },
      colorLin: base.lin, metal: clamp(metal.f, 0, 1), rough: clamp(rough.f, 0, 1), emitLin: emitC.lin, emitStr: estr, opacity, blend, normalStr: nrm ? nrm.str : 1, warns: [...warns],
    });
  }
  // 書き出し用のマテリアル(m)と、テクスチャの一覧(D: base/rough/metal/normal/emit、それぞれ {img, ch, xf} か null)
  function matInfo(m0) {
    const m = nodeMaterial(m0);
    if (m.isNode) return { m, D: m.nt };
    const t = m.tex || {};
    const L = (k, ch) => (t[k] != null ? { img: t[k], ch, xf: m } : null);
    return { m, D: { base: L('base', 'color'), rough: L('rough', 'g'), metal: null, normal: L('normal', 'color'), emit: L('emit', 'color') } };
  }
  const mrPart = (d) => (d ? d.img + '.' + d.ch : '-');
  const mrKeyOf = (r, mt) => 'mr:' + mrPart(r) + ':' + mrPart(mt);

  // scene: エディターの共通データ(exportScene の形)。メッシュは書き出したい形(モディファイア適用後など)にしておく
  // opts: { format:'glb'|'gltf', includeHidden, aspect, images: Map(key→{mime,bytes}), name }
  function gltfWrite(scene, opts) {
    opts = opts || {};
    const warn = warnList();
    const objs = (scene.objects || []).filter((o) => opts.includeHidden || o.visible !== false);
    const byId = new Map(objs.map((o) => [o.id, o]));
    const mats = new Map((scene.materials || []).map((m) => [m.id, m]));
    const imgs = new Map((scene.images || []).map((m) => [m.id, m]));
    const bin = new BinBuilder();
    const J = { asset: { version: '2.0', generator: 'EditorS 3D (three-io.js)' }, scene: 0, scenes: [{ nodes: [] }], nodes: [] };
    const used = new Set();
    const stats = { nodes: 0, meshes: 0, materials: 0, images: 0, triangles: 0, bones: 0, animations: 0 };

    // ---- 画像・テクスチャ ----
    const imgIndex = new Map(); // key → image 番号
    const texIndex = new Map(); // key → texture 番号
    let samplerIdx = -1;
    function imageBytes(id) {
      const k = String(id);
      if (opts.images && opts.images.has(k)) return { key: k, ...opts.images.get(k) };
      const im = imgs.get(id);
      if (!im || !im.src) return null;
      const p = parseDataUrl(im.src);
      if (!p) return null;
      return { key: k, mime: sniffImage(p.bytes) || p.mime, bytes: p.bytes };
    }
    function addTexture(cacheKey, d, name) {
      if (texIndex.has(cacheKey)) return texIndex.get(cacheKey);
      if (!d || !/^image\/(png|jpeg|webp)$/.test(d.mime)) {
        warn.add('画像「' + name + '」は PNG/JPEG/WebP として書き出せないため、テクスチャを省きました');
        texIndex.set(cacheKey, null);
        return null;
      }
      if (!imgIndex.has(d.key)) {
        const view = bin.addView(d.bytes);
        (J.images = J.images || []).push({ bufferView: view, mimeType: d.mime, name });
        imgIndex.set(d.key, J.images.length - 1);
        stats.images++;
      }
      if (samplerIdx < 0) {
        J.samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
        samplerIdx = 0;
      }
      (J.textures = J.textures || []).push({ sampler: samplerIdx, source: imgIndex.get(d.key) });
      texIndex.set(cacheKey, J.textures.length - 1);
      return J.textures.length - 1;
    }
    const texture = (id) => (id == null ? null : addTexture('i|' + id, imageBytes(id), (imgs.get(id) || {}).name || 'image'));
    const textureMR = (key) => addTexture('m|' + key, opts.images && opts.images.has(key) ? { key, ...opts.images.get(key) } : null, '粗さ・メタリック');
    const ext = new Set();
    const matIndex = new Map();
    function material(id) {
      if (id == null || !mats.has(id)) return undefined;
      if (matIndex.has(id)) return matIndex.get(id);
      const { m, D } = matInfo(mats.get(id));
      (m.warns || []).forEach((w) => warn.add(w));
      const base = m.colorLin || hexToLin(m.color);
      const op = m.blend === 'blend' ? clamp(num(m.opacity, 1), 0, 1) : 1;
      const g = { name: m.name || 'Material', pbrMetallicRoughness: { baseColorFactor: [rd(base[0]), rd(base[1]), rd(base[2]), rd(op)], metallicFactor: clamp(num(m.metal, 0), 0, 1), roughnessFactor: clamp(num(m.rough, 0.65), 0, 1) } };
      if (m.blend === 'blend') g.alphaMode = 'BLEND';
      else if (m.blend === 'clip') {
        g.alphaMode = 'MASK';
        g.alphaCutoff = 0.5;
      }
      if (m.side !== 'front') g.doubleSided = true;
      const tinfo = (tid, d) => {
        const t = { index: tid, texCoord: 0 };
        const xf = d && d.xf ? texXform(d.xf, warn) : null;
        if (xf) {
          t.extensions = { KHR_texture_transform: { offset: xf.offset.slice(), scale: xf.scale.slice() } };
          ext.add('KHR_texture_transform');
        }
        return t;
      };
      const tb = D.base ? texture(D.base.img) : null;
      if (tb != null) g.pbrMetallicRoughness.baseColorTexture = tinfo(tb, D.base);
      if (D.rough || D.metal) {
        const tr = textureMR(mrKeyOf(D.rough, D.metal));
        if (tr != null) g.pbrMetallicRoughness.metallicRoughnessTexture = tinfo(tr, D.rough || D.metal);
      }
      const tn = D.normal ? texture(D.normal.img) : null;
      if (tn != null) g.normalTexture = Object.assign(tinfo(tn, D.normal), { scale: num(m.normalStr, 1) });
      const te = D.emit ? texture(D.emit.img) : null;
      const ec = m.emitLin || hexToLin(m.emit || '#000000');
      const es = Math.max(0, num(m.emitStr, 1));
      if (ec[0] + ec[1] + ec[2] > 0 || te != null) {
        const f = es > 1 ? ec : ec.map((x) => x * es);
        g.emissiveFactor = f.map((x) => rd(clamp(x, 0, 1)));
        if (es > 1) {
          g.extensions = { KHR_materials_emissive_strength: { emissiveStrength: es } };
          ext.add('KHR_materials_emissive_strength');
        }
        if (te != null) g.emissiveTexture = tinfo(te, D.emit);
      }
      (J.materials = J.materials || []).push(g);
      matIndex.set(id, J.materials.length - 1);
      stats.materials++;
      return J.materials.length - 1;
    }

    // ---- メッシュ ----
    // 皮膚(ボーン)つきのメッシュは、ワールドの座標で書き出す(メッシュのノードは原点・親なしに置く。ボーンの動きがそのまま効く)
    const normalMat3 = (W) => {
      const a = W[0], b = W[1], c = W[2], d = W[4], e = W[5], f = W[6], g = W[8], h = W[9], i = W[10];
      const A = e * i - f * h, Bq = f * g - d * i, C = d * h - e * g, det = a * A + b * Bq + c * C;
      const k = Math.abs(det) > 1e-20 ? 1 / det : 0;
      return [A * k, Bq * k, C * k, (c * h - b * i) * k, (a * i - c * g) * k, (b * g - a * h) * k, (b * f - c * e) * k, (c * d - a * f) * k, (a * e - b * d) * k];
    };
    function meshOf(o, sk) {
      const m = o.mesh;
      if (!m || !m.v || !m.v.length || !m.f || !m.f.length) return null;
      const sm = m.sm || m.f.map(() => 0);
      const W = sk ? sk.world : null, NM = W ? normalMat3(W) : null;
      const { vn, fns } = vertexNormals({ v: m.v, f: m.f, sm }, true);
      const hasUV = !!m.uv && m.uv.length === m.f.length;
      const nSlot = Math.max(1, (o.slots || []).length);
      const groups = new Map();
      for (let fi = 0; fi < m.f.length; fi++) {
        const f = m.f[fi];
        if (f.length < 3 || (sm[fi] & HID && opts.skipHiddenFaces)) continue;
        const slot = Math.min(slotOfSm(sm[fi]), nSlot - 1);
        let g = groups.get(slot);
        if (!g) groups.set(slot, (g = { pos: [], nor: [], uv: [], idx: [], vi: [], map: new Map() }));
        const smooth = !!(sm[fi] & 1);
        const P = f.map((i) => m.v[i]);
        const uvf = hasUV ? m.uv[fi] : null;
        const corner = (ci) => {
          const vi = f[ci];
          const n = smooth && len3(vn[vi]) > 0 ? vn[vi] : fns[fi];
          const uv = uvf && uvf[ci] ? uvf[ci] : [0, 0];
          const key = vi + '|' + Math.round(n[0] * 1e5) + ',' + Math.round(n[1] * 1e5) + ',' + Math.round(n[2] * 1e5) + '|' + Math.round(uv[0] * 1e6) + ',' + Math.round(uv[1] * 1e6);
          let k = g.map.get(key);
          if (k === undefined) {
            k = g.pos.length / 3;
            g.map.set(key, k);
            const p = P[ci];
            if (W) {
              g.pos.push(W[0] * p[0] + W[4] * p[1] + W[8] * p[2] + W[12], W[1] * p[0] + W[5] * p[1] + W[9] * p[2] + W[13], W[2] * p[0] + W[6] * p[1] + W[10] * p[2] + W[14]);
              const nn = norm3([NM[0] * n[0] + NM[3] * n[1] + NM[6] * n[2], NM[1] * n[0] + NM[4] * n[1] + NM[7] * n[2], NM[2] * n[0] + NM[5] * n[1] + NM[8] * n[2]]);
              g.nor.push(nn[0], nn[1], nn[2]);
            } else {
              g.pos.push(p[0], p[1], p[2]);
              g.nor.push(n[0], n[1], n[2]);
            }
            g.uv.push(uv[0], 1 - uv[1]);
            g.vi.push(vi);
          }
          return k;
        };
        for (const t of triangulate(P)) {
          g.idx.push(corner(t[0]), corner(t[1]), corner(t[2]));
          stats.triangles++;
        }
      }
      const prims = [];
      for (const [slot, g] of [...groups].sort((a, b) => a[0] - b[0])) {
        if (!g.idx.length) continue;
        const pos = new Float32Array(g.pos);
        const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < pos.length; i += 3) for (let c = 0; c < 3; c++) {
          mn[c] = Math.min(mn[c], pos[i + c]);
          mx[c] = Math.max(mx[c], pos[i + c]);
        }
        const attrs = { POSITION: bin.addAccessor(pos, 'VEC3', GL.FLOAT, { min: mn, max: mx, target: GL.ARRAY }), NORMAL: bin.addAccessor(new Float32Array(g.nor), 'VEC3', GL.FLOAT, { target: GL.ARRAY }) };
        if (hasUV) attrs.TEXCOORD_0 = bin.addAccessor(new Float32Array(g.uv), 'VEC2', GL.FLOAT, { target: GL.ARRAY });
        if (sk) {
          const nv = g.vi.length, jj = new Array(nv * 4).fill(0), ww = new Float32Array(nv * 4);
          for (let i = 0; i < nv; i++) {
            const list = sk.influences(g.vi[i]);
            for (let c = 0; c < 4 && c < list.length; c++) {
              jj[i * 4 + c] = list[c][0];
              ww[i * 4 + c] = list[c][1];
            }
          }
          const wide = sk.jointCount > 255;
          attrs.JOINTS_0 = bin.addAccessor(wide ? new Uint16Array(jj) : new Uint8Array(jj), 'VEC4', wide ? GL.USHORT : GL.UBYTE, { target: GL.ARRAY });
          attrs.WEIGHTS_0 = bin.addAccessor(ww, 'VEC4', GL.FLOAT, { target: GL.ARRAY });
        }
        const big = g.pos.length / 3 > 65535;
        const indices = bin.addAccessor(big ? new Uint32Array(g.idx) : new Uint16Array(g.idx), 'SCALAR', big ? GL.UINT : GL.USHORT, { target: GL.ELEMENT });
        const prim = { attributes: attrs, indices, mode: 4 };
        const mi = material((o.slots || [])[slot]);
        if (mi !== undefined) prim.material = mi;
        prims.push(prim);
      }
      return prims.length ? prims : null;
    }

    // ---- カメラ・ライト ----
    const aspect = opts.aspect > 0 ? opts.aspect : 16 / 9;
    function cameraOf(o) {
      const c = (o.x && o.x.cam) || {};
      const near = Math.max(1e-4, num(c.near, 0.1)), far = Math.max(near * 1.01, num(c.far, 1000));
      if (c.proj === 'ortho') {
        const s = Math.max(1e-3, num(c.ortho, 6)) / 2;
        const xm = aspect >= 1 ? s : s * aspect, ym = aspect >= 1 ? s / aspect : s;
        return { type: 'orthographic', name: o.name, orthographic: { xmag: xm, ymag: ym, znear: near, zfar: far } };
      }
      const lens = clamp(num(c.lens, 50), 1, 5000), sensor = clamp(num(c.sensor, 36), 1, 200);
      const tanL = sensor / (2 * lens);
      const tanY = aspect >= 1 ? tanL / aspect : tanL;
      return { type: 'perspective', name: o.name, perspective: { yfov: 2 * Math.atan(tanY), znear: near, zfar: far, aspectRatio: aspect } };
    }
    function lightOf(o) {
      const l = (o.x && o.x.light) || {};
      const col = hexToLin(l.color || '#ffffff').map((x) => rd(x));
      const e = Math.max(0, num(l.energy, 500));
      const k = l.kind || 'point';
      if (k === 'area') warn.add('エリアライト「' + o.name + '」はポイントライトとして書き出しました(glTF にエリアライトはありません)');
      if (k === 'sun') return { type: 'directional', name: o.name, color: col, intensity: e };
      const cd = e / (4 * Math.PI);
      if (k === 'spot') {
        const outer = clamp((num(l.spot && l.spot.size, 45) * Math.PI) / 360, 0.001, Math.PI / 2);
        const blend = clamp(num(l.spot && l.spot.blend, 0.15), 0, 1);
        return { type: 'spot', name: o.name, color: col, intensity: cd, spot: { innerConeAngle: outer * (1 - blend), outerConeAngle: outer } };
      }
      return { type: 'point', name: o.name, color: col, intensity: cd };
    }

    // ---- ノード ----
    const nodeOf = new Map();
    objs.forEach((o, i) => nodeOf.set(o.id, i));
    // 親の「親子の逆行列」を取り込んだ、書き出し用のローカル変換
    const localOf = (o, t, q, sc) => {
      t = t || [0, 0, 0];
      q = q || [0, 0, 0, 1];
      sc = sc || [1, 1, 1];
      if (o.parentInv && byId.has(o.parent) && !M4.isIdent(o.parentInv, 1e-7)) {
        const d = M4.decompose(M4.mul(o.parentInv, M4.compose(t, q, sc)));
        return { t: d.t, q: d.q, s: d.s };
      }
      return { t, q, s: sc };
    };
    const worldM = new Map();
    const worldOfObj = (o) => {
      if (worldM.has(o.id)) return worldM.get(o.id);
      worldM.set(o.id, M4.ident()); // 親子がループしていても止まるように
      const L = localOf(o, o.t, o.q, o.s);
      let w = M4.compose(L.t, L.q, L.s);
      const p = o.parent != null ? byId.get(o.parent) : null;
      if (p) w = M4.mul(worldOfObj(p), w);
      worldM.set(o.id, w);
      return w;
    };
    const setTRS = (node, t, q, sc) => {
      if (t[0] || t[1] || t[2]) node.translation = t.map((x) => rd(x, 1e7));
      if (q[0] || q[1] || q[2] || q[3] !== 1) node.rotation = qnorm(q).map((x) => rd(x, 1e8));
      if (sc[0] !== 1 || sc[1] !== 1 || sc[2] !== 1) node.scale = sc.slice();
    };
    // ボーン: 書き出すアーマチュアごとに、ボーンのノード(親が先)を用意する
    const skels = opts.skeletons || new Map();
    const armOf = new Map();
    let nextNode = objs.length;
    for (const o of objs) {
      if (o.type !== 'armature' || !skels.has(o.id)) continue;
      const raw = skels.get(o.id).bones || [];
      const byB = new Map(raw.map((b) => [b.id, b]));
      const order = [], seen = new Set();
      const visit = (b) => {
        if (seen.has(b.id)) return;
        seen.add(b.id);
        const p = b.parent != null ? byB.get(b.parent) : null;
        if (p) visit(p);
        order.push(b);
      };
      raw.forEach(visit);
      const A = { obj: o, bones: order, byB, node: new Map(), joint: new Map(), skin: null, extra: false, used: false };
      order.forEach((b, i) => {
        A.node.set(b.id, nextNode++);
        A.joint.set(b.id, i);
      });
      armOf.set(o.id, A);
    }
    // 皮膚つきメッシュ: アーマチュアのモディファイアと、ボーンごとの重み(頂点グループ)がそろっているもの
    const skinned = new Map();
    for (const o of objs) {
      if (!o.mesh || !o.mesh.v || !o.mesh.v.length || o.type === 'armature' || o.type === 'camera' || o.type === 'light') continue;
      const md = (o.mods || []).find((x) => x.type === 'armature' && x.on !== false && x.p && armOf.has(x.p.arm));
      const vg = o.x && o.x.rig && o.x.rig.vg;
      if (!md || !vg) continue;
      const A = armOf.get(md.p.arm);
      const nv = o.mesh.v.length, raw = new Array(nv);
      for (const bid of Object.keys(vg)) {
        if (!A.joint.has(+bid)) continue;
        const ji = A.joint.get(+bid);
        for (const [vi, w] of vg[bid]) if (w > 0 && vi < nv) (raw[vi] || (raw[vi] = [])).push([ji, w]);
      }
      // 1頂点あたり最大4つ(多い順)。足して1に足りない分は、アーマチュア自身(動かない)にまかせる
      for (let i = 0; i < nv; i++) {
        let l = raw[i] || [];
        l.sort((p, q) => q[1] - p[1]);
        if (l.length > 4) l = l.slice(0, 4);
        const sum = l.reduce((t, x) => t + x[1], 0);
        // 足して1にならないときは、合計で割って1にそろえる(Blender のアーマチュア変形と同じ)。重みが1つもない頂点は、いちばん根のボーンに付ける
        if (sum > 1e-9) l = l.map(([j, w]) => [j, w / sum]);
        raw[i] = { l, sum: sum > 1e-9 ? 1 : 0 };
      }
      // 重みが1つもない頂点(Blender では動かない頂点)は、いちばん近い重みつきの頂点と同じ重みにする(関節をひとつ増やさずに、ほぼ動かないままにするため)
      const none = [], have = [];
      for (let i = 0; i < nv; i++) (raw[i].sum ? have : none).push(i);
      if (none.length && have.length) {
        const V = o.mesh.v;
        const fast = none.length * have.length <= 4e7;
        for (const i of none) {
          if (!fast) break;
          let bi = have[0], bd = Infinity;
          for (const k of have) {
            const dx = V[i][0] - V[k][0], dy = V[i][1] - V[k][1], dz = V[i][2] - V[k][2], d = dx * dx + dy * dy + dz * dz;
            if (d < bd) {
              bd = d;
              bi = k;
            }
          }
          raw[i] = { l: raw[bi].l.map((x) => x.slice()), sum: 1 };
        }
      }
      A.used = true;
      skinned.set(o.id, { A, raw });
    }
    // スキン(アーマチュアごとに1つ): 関節 = ボーンのノード、逆バインド行列 = 休め姿勢のワールド行列の逆
    for (const A of armOf.values()) {
      if (!A.used) continue;
      const aw = worldOfObj(A.obj);
      const joints = A.bones.map((b) => A.node.get(b.id));
      const ibm = A.bones.map((b) => M4.inv(M4.mul(aw, b.rest)));
      const acc = bin.addAccessor(new Float32Array(ibm.flat()), 'MAT4', GL.FLOAT, {});
      (J.skins = J.skins || []).push({ name: A.obj.name || 'Armature', joints, inverseBindMatrices: acc, skeleton: nodeOf.get(A.obj.id) });
      A.skin = J.skins.length - 1;
    }
    let skipped = 0;
    for (const o of objs) {
      const node = { name: o.name || 'Object' };
      const sk0 = skinned.get(o.id);
      if (!sk0) {
        const L = localOf(o, o.t, o.q, o.s);
        setTRS(node, L.t, L.q, L.s);
      }
      if (o.type === 'camera') {
        (J.cameras = J.cameras || []).push(cameraOf(o));
        node.camera = J.cameras.length - 1;
      } else if (o.type === 'light') {
        const L = lightOf(o);
        const lights = (J.extensions = J.extensions || {}).KHR_lights_punctual || (J.extensions.KHR_lights_punctual = { lights: [] });
        lights.lights.push(L);
        node.extensions = { KHR_lights_punctual: { light: lights.lights.length - 1 } };
        ext.add('KHR_lights_punctual');
      } else if (o.type === 'armature') {
        if (!armOf.has(o.id)) skipped++;
      } else {
        const prims = meshOf(o, sk0 ? { world: worldOfObj(o), jointCount: sk0.A.bones.length, influences: (vi) => {
          const r = sk0.raw[vi];
          return r && r.l.length ? r.l : [[0, 1]];
        } } : null);
        if (prims) {
          (J.meshes = J.meshes || []).push({ name: o.name, primitives: prims });
          node.mesh = J.meshes.length - 1;
          if (sk0) node.skin = sk0.A.skin;
          stats.meshes++;
        }
      }
      J.nodes.push(node);
    }
    for (const o of objs) {
      if (o.parent != null && byId.has(o.parent) && !skinned.has(o.id)) {
        const p = J.nodes[nodeOf.get(o.parent)];
        (p.children = p.children || []).push(nodeOf.get(o.id));
      } else J.scenes[0].nodes.push(nodeOf.get(o.id));
    }
    // ボーンのノード。ローカル = 親の行列の逆 × 自分の行列。ポーズを付けた状態(既定)ならいまのポーズ、opts.restPose なら休め姿勢
    // (逆バインド行列は、どちらでも休め姿勢のもの。ポーズ付きでも、どのビューアーでも見たままの形になる)
    const boneMat = (b) => (opts.restPose ? b.rest : b.pose || b.rest);
    for (const A of armOf.values()) {
      for (const b of A.bones) {
        const p = b.parent != null ? A.byB.get(b.parent) : null;
        const d = M4.decompose(p ? M4.mul(M4.inv(boneMat(p)), boneMat(b)) : boneMat(b));
        const node = { name: b.name || 'Bone' + b.id };
        setTRS(node, d.t, d.q, d.s);
        J.nodes.push(node);
        const pn = J.nodes[p ? A.node.get(p.id) : nodeOf.get(A.obj.id)];
        (pn.children = pn.children || []).push(A.node.get(b.id));
        stats.bones++;
      }
    }
    // ---- アニメーション(opts.animation: exportFile が、フレームごとに読み取ったもの) ----
    const sameV = (a, b, e) => a.every((x, i) => Math.abs(x - b[i]) <= e);
    for (const clip of (opts.animation && opts.animation.clips) || []) {
      const fr = clip.frames || [];
      if (!fr.length) continue;
      const times = new Float32Array(fr.map((f) => f.t));
      const channels = [], samplers = [];
      let timeAcc = null;
      const addCh = (node, path, list, comp) => {
        if (timeAcc === null) timeAcc = bin.addAccessor(times, 'SCALAR', GL.FLOAT, { min: [times[0]], max: [times[times.length - 1]] });
        const acc = bin.addAccessor(new Float32Array(list.flat()), comp === 4 ? 'VEC4' : 'VEC3', GL.FLOAT, {});
        samplers.push({ input: timeAcc, output: acc, interpolation: 'LINEAR' });
        channels.push({ sampler: samplers.length - 1, target: { node, path } });
      };
      // 3つの値(移動・回転・拡大)のうち、動いているものだけを書く。rest: 書き出したノードの値
      const addTRS = (node, T, Q, S, rest) => {
        for (let i = 1; i < Q.length; i++) if (Q[i][0] * Q[i - 1][0] + Q[i][1] * Q[i - 1][1] + Q[i][2] * Q[i - 1][2] + Q[i][3] * Q[i - 1][3] < 0) Q[i] = Q[i].map((x) => -x);
        if (!T.every((v) => sameV(v, rest.t, 1e-6))) addCh(node, 'translation', T.map((v) => v.map((x) => rd(x, 1e7))), 3);
        if (!Q.every((v) => sameV(v, rest.q, 1e-6) || sameV(v, rest.q.map((x) => -x), 1e-6))) addCh(node, 'rotation', Q.map((v) => qnorm(v).map((x) => rd(x, 1e8))), 4);
        if (!S.every((v) => sameV(v, rest.s, 1e-6))) addCh(node, 'scale', S, 3);
      };
      for (const id of Object.keys(fr[0].objs || {})) {
        const o = byId.get(+id);
        if (!o || skinned.has(o.id)) continue;
        const Ls = fr.map((f) => (f.objs[id] ? localOf(o, f.objs[id].t, f.objs[id].q, f.objs[id].s) : null));
        if (Ls.some((x) => !x)) continue;
        addTRS(nodeOf.get(o.id), Ls.map((x) => x.t), Ls.map((x) => x.q), Ls.map((x) => x.s), localOf(o, o.t, o.q, o.s));
      }
      for (const A of armOf.values()) {
        for (const b of A.bones) {
          const T = [], Q = [], S = [];
          const p = b.parent != null ? A.byB.get(b.parent) : null;
          const restL = M4.decompose(p ? M4.mul(M4.inv(boneMat(p)), boneMat(b)) : boneMat(b));
          for (const f of fr) {
            const pm = f.arms && f.arms[A.obj.id];
            const M = pm && pm[b.id] ? pm[b.id] : b.rest;
            const PM = p ? (pm && pm[p.id] ? pm[p.id] : p.rest) : null;
            const d = M4.decompose(PM ? M4.mul(M4.inv(PM), M) : M);
            T.push(d.t); Q.push(d.q); S.push(d.s);
          }
          addTRS(A.node.get(b.id), T, Q, S, restL);
        }
      }
      if (channels.length) {
        (J.animations = J.animations || []).push({ name: clip.name || 'Animation', channels, samplers });
        stats.animations++;
      }
    }
    stats.nodes = J.nodes.length;
    if (skipped) warn.add('アーマチュアのボーンを取得できなかったため、ボーンは書き出されていません');
    if (opts.hasAnimation) warn.add('アニメーションは、オブジェクトの移動・回転・拡大縮小とボーンの動きを書き出しました(マテリアル・ライト・カメラなどのキーは書き出されません)');
    for (const w of opts.extraWarnings || []) warn.add(w);
    if (opts.hasModifiers) warn.add('モディファイアは適用した形で書き出しました');
    if (ext.size) J.extensionsUsed = [...ext];
    const binData = bin.finish();
    if (binData.length) {
      J.bufferViews = bin.views;
      J.accessors = bin.accessors;
      J.buffers = [{ byteLength: binData.length }];
    }
    if (!J.nodes.length) J.scenes[0] = {};
    for (const k of ['accessors', 'bufferViews']) if (J[k] && !J[k].length) delete J[k];

    let out, mime, extn;
    if (opts.format === 'gltf') {
      if (binData.length) J.buffers[0].uri = dataUrl('application/octet-stream', binData);
      out = TE.encode(JSON.stringify(J, null, 1));
      mime = 'model/gltf+json';
      extn = 'gltf';
    } else {
      let js = TE.encode(JSON.stringify(J));
      const jlen = pad4(js.length);
      const total = 12 + 8 + jlen + (binData.length ? 8 + binData.length : 0);
      out = new Uint8Array(total);
      const dv = new DataView(out.buffer);
      dv.setUint32(0, 0x46546c67, true);
      dv.setUint32(4, 2, true);
      dv.setUint32(8, total, true);
      dv.setUint32(12, jlen, true);
      dv.setUint32(16, 0x4e4f534a, true);
      out.set(js, 20);
      out.fill(0x20, 20 + js.length, 20 + jlen);
      if (binData.length) {
        const o2 = 20 + jlen;
        dv.setUint32(o2, binData.length, true);
        dv.setUint32(o2 + 4, 0x004e4942, true);
        out.set(binData, o2 + 8);
      }
      mime = 'model/gltf-binary';
      extn = 'glb';
    }
    return { bytes: out, mime, ext: extn, warnings: warn, stats, json: J };
  }

  /* ============================ 3. glTF 読み込み ============================ */
  const COMP = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2], 5125: [Uint32Array, 4], 5126: [Float32Array, 4] };
  const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
  const NORM_DIV = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

  // 戻り値: { scene(エディターの共通データ), warnings, stats }
  // opts: { resolve(uri)→Uint8Array|null (外部ファイル), aspect }
  function gltfRead(bytes, opts) {
    opts = opts || {};
    const warn = warnList();
    let json = null;
    let glbBin = null;
    if (bytes.length >= 12 && bytes[0] === 0x67 && bytes[1] === 0x6c && bytes[2] === 0x54 && bytes[3] === 0x46) {
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      if (dv.getUint32(4, true) !== 2) throw IOError('glTF 2.0 以外の .glb は読み込めません');
      const total = Math.min(dv.getUint32(8, true), bytes.length);
      let p = 12;
      while (p + 8 <= total) {
        const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true);
        const body = bytes.subarray(p + 8, p + 8 + len);
        if (type === 0x4e4f534a) json = JSON.parse(TD.decode(body));
        else if (type === 0x004e4942 && !glbBin) glbBin = body;
        p += 8 + pad4(len);
      }
      if (!json) throw IOError('.glb の中に JSON が見つかりません(壊れたファイルです)');
    } else {
      let text = TD.decode(bytes);
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      try {
        json = JSON.parse(text);
      } catch (e) {
        throw IOError('glTF として読めません(JSON が壊れています)');
      }
    }
    if (!json.asset || !/^2\./.test(String(json.asset.version))) throw IOError('glTF 2.0 のファイルではありません');
    const req = (json.extensionsRequired || []).filter((x) => !/^(KHR_lights_punctual|KHR_texture_transform|KHR_materials_emissive_strength|KHR_materials_unlit|EXT_texture_webp|KHR_mesh_quantization)$/.test(x));
    const noDecode = req.filter((x) => /draco|meshopt|basisu/i.test(x));
    if (noDecode.length) warn.add('この環境では解凍できない圧縮(' + noDecode.join(', ') + ')が使われています。該当する形・画像は読み込まれません(Blender で圧縮なしで書き出し直してください)');
    else if (req.length) warn.add('未対応の必須拡張: ' + req.join(', '));

    // ---- バッファ ----
    const buffers = (json.buffers || []).map((b, i) => {
      if (b.uri == null) return i === 0 ? glbBin : null;
      if (/^data:/i.test(b.uri)) {
        const p = parseDataUrl(b.uri);
        return p ? p.bytes : null;
      }
      const u = opts.resolve ? opts.resolve(b.uri) : null;
      if (!u) warn.add('外部ファイル「' + b.uri + '」が見つかりません(.gltf と一緒に .bin と画像も選んでください)');
      return u;
    });
    const viewBytes = (vi) => {
      const v = (json.bufferViews || [])[vi];
      if (!v) return null;
      const b = buffers[v.buffer];
      if (!b) return null;
      const o = v.byteOffset || 0;
      if (o + v.byteLength > b.length) return null;
      return b.subarray(o, o + v.byteLength);
    };
    const accCache = new Map();
    function readAcc(ai) {
      if (accCache.has(ai)) return accCache.get(ai);
      const a = (json.accessors || [])[ai];
      let res = null;
      try {
        if (a && COMP[a.componentType] && NCOMP[a.type]) {
          const [TA, csz] = COMP[a.componentType];
          const nc = NCOMP[a.type];
          const out = new Float64Array(a.count * nc);
          const v = a.bufferView != null ? (json.bufferViews || [])[a.bufferView] : null;
          if (v) {
            const raw = viewBytes(a.bufferView);
            if (!raw) throw Error('buffer');
            const stride = v.byteStride || csz * nc;
            const base = a.byteOffset || 0;
            const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
            const norm = a.normalized && NORM_DIV[a.componentType];
            const getter = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
            if (base + (a.count - 1) * stride + csz * nc > raw.length && a.count > 0) throw Error('range');
            for (let i = 0; i < a.count; i++) for (let c = 0; c < nc; c++) {
              let x = dv[getter](base + i * stride + c * csz, true);
              if (norm) x = Math.max(x / norm, -1);
              out[i * nc + c] = x;
            }
          }
          if (a.sparse) {
            const sp = a.sparse;
            const ib = viewBytes(sp.indices.bufferView), vb = viewBytes(sp.values.bufferView);
            if (ib && vb) {
              const [IT, isz] = COMP[sp.indices.componentType];
              const idv = new DataView(ib.buffer, ib.byteOffset, ib.byteLength);
              const vdv = new DataView(vb.buffer, vb.byteOffset, vb.byteLength);
              const ig = { 5121: 'getUint8', 5123: 'getUint16', 5125: 'getUint32' }[sp.indices.componentType];
              const vg = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
              void IT;
              for (let k = 0; k < sp.count; k++) {
                const idx = idv[ig]((sp.indices.byteOffset || 0) + k * isz, true);
                for (let c = 0; c < nc; c++) out[idx * nc + c] = vdv[vg]((sp.values.byteOffset || 0) + (k * nc + c) * csz, true);
              }
            }
          }
          res = { data: out, n: nc, count: a.count };
        }
      } catch (e) {
        res = null;
      }
      accCache.set(ai, res);
      return res;
    }

    // ---- 画像・マテリアル ----
    const images = [];
    const imgMap = new Map(); // key → エディターの画像 id
    let imgNext = 1;
    function imageBytesOf(src) {
      const im = (json.images || [])[src];
      if (!im) return null;
      let b = null, mime = im.mimeType || null;
      if (im.bufferView != null) b = viewBytes(im.bufferView);
      else if (im.uri != null) {
        if (/^data:/i.test(im.uri)) {
          const p = parseDataUrl(im.uri);
          if (p) {
            b = p.bytes;
            mime = mime || p.mime;
          }
        } else {
          b = opts.resolve ? opts.resolve(im.uri) : null;
          if (!b) warn.add('画像ファイル「' + im.uri + '」が見つかりません(.gltf と一緒に選ぶと読み込めます)');
        }
      }
      if (!b) return null;
      const m = sniffImage(b) || mime;
      if (!m || !/^image\/(png|jpeg|webp|gif|bmp)$/.test(m)) {
        warn.add('画像「' + (im.name || im.uri || src) + '」は未対応の形式(' + (m || '不明') + ')です');
        return null;
      }
      return { bytes: b, mime: m, name: im.name || (im.uri && !/^data:/i.test(im.uri) ? im.uri.split('/').pop() : 'image' + src) };
    }
    function texImage(ti, usage) {
      if (!ti || ti.index == null) return null;
      const t = (json.textures || [])[ti.index];
      if (!t) return null;
      let src = t.source;
      if (src == null && t.extensions && t.extensions.EXT_texture_webp) src = t.extensions.EXT_texture_webp.source;
      if (src == null) return null;
      if ((ti.texCoord || 0) !== 0) warn.add('2番目以降の UV(TEXCOORD_' + ti.texCoord + ')を使うテクスチャは、1番目の UV で表示されます');
      const key = src + (usage === 'rough' ? ':rough' : '');
      if (imgMap.has(key)) return imgMap.get(key);
      const d = imageBytesOf(src);
      if (!d) {
        imgMap.set(key, null);
        return null;
      }
      const im = { id: imgNext++, kind: 'file', name: d.name, w: 0, h: 0, src: dataUrl(d.mime, d.bytes), link: null };
      if (usage === 'rough') im.derive = { channel: 'g', usage: 'rough' }; // 画面側で、緑チャンネル(粗さ)を取り出して白黒の画像にする
      images.push(im);
      imgMap.set(key, im.id);
      return im.id;
    }
    const materials = [];
    const matMap = new Map();
    const ignoredExt = new Set();
    function convMaterial(gi) {
      if (matMap.has(gi)) return matMap.get(gi);
      let id = null;
      const g = gi >= 0 ? (json.materials || [])[gi] : null;
      const m = { id: materials.length + 1, name: g ? g.name || 'Material' + gi : 'glTF既定', color: '#ffffff', metal: 0, rough: 1, emit: '#000000', emitStr: 1, opacity: 1, blend: 'opaque', side: 'front', normalStr: 1, tex: { base: null, rough: null, normal: null, emit: null }, tile: [1, 1], off: [0, 0], rot: 0 };
      if (g) {
        const p = g.pbrMetallicRoughness || {};
        const bc = p.baseColorFactor || [1, 1, 1, 1];
        m.color = linToHex(bc[0], bc[1], bc[2]);
        m.metal = clamp(num(p.metallicFactor, 1), 0, 1);
        m.rough = clamp(num(p.roughnessFactor, 1), 0, 1);
        m.side = g.doubleSided ? 'double' : 'front';
        const mode = g.alphaMode || 'OPAQUE';
        if (mode === 'BLEND') {
          m.blend = 'blend';
          m.opacity = clamp(num(bc[3], 1), 0, 1);
        } else if (mode === 'MASK') m.blend = 'clip';
        const ec = g.emissiveFactor || [0, 0, 0];
        m.emit = linToHex(ec[0], ec[1], ec[2]);
        const es = g.extensions && g.extensions.KHR_materials_emissive_strength;
        if (es) m.emitStr = Math.max(0, num(es.emissiveStrength, 1));
        m.normalStr = g.normalTexture ? num(g.normalTexture.scale, 1) : 1;
        m.tex.base = texImage(p.baseColorTexture, 'base');
        m.tex.rough = texImage(p.metallicRoughnessTexture, 'rough');
        m.tex.normal = texImage(g.normalTexture, 'normal');
        m.tex.emit = texImage(g.emissiveTexture, 'emit');
        if (p.metallicRoughnessTexture) warn.add('メタリックのテクスチャは未対応です(粗さのテクスチャだけ使います)');
        const tx = [p.baseColorTexture, g.normalTexture, g.emissiveTexture, p.metallicRoughnessTexture].map((t) => t && t.extensions && t.extensions.KHR_texture_transform).find((x) => x);
        if (tx) {
          if (Math.abs(num(tx.rotation, 0)) > 1e-9) warn.add('テクスチャの回転(KHR_texture_transform)は読み込まれません');
          else {
            const sc = tx.scale || [1, 1], of = tx.offset || [0, 0];
            m.tile = [num(sc[0], 1), num(sc[1], 1)];
            m.off = [num(of[0], 0), rd(1 - num(sc[1], 1) - num(of[1], 0))];
          }
        }
        for (const k of Object.keys(g.extensions || {})) if (k !== 'KHR_materials_emissive_strength') ignoredExt.add(k);
        if (g.extensions && g.extensions.KHR_materials_unlit) {
          m.emit = m.color;
          m.emitStr = 1;
          m.rough = 1;
          m.metal = 0;
        }
        if (p.baseColorTexture && /^#?ffffff$/i.test(m.color) === false) void 0;
      }
      materials.push(m);
      id = m.id;
      matMap.set(gi, id);
      return id;
    }

    // ---- メッシュ ----
    const meshCache = new Map();
    let skippedPrims = 0;
    function buildMesh(mi) {
      if (meshCache.has(mi)) return meshCache.get(mi);
      const gm = (json.meshes || [])[mi];
      const out = { v: [], f: [], sm: [], uv: [], slots: [], jw: [] };
      const weld = new Map();
      const slotOfMat = new Map();
      let anyUV = false;
      for (const prim of (gm && gm.primitives) || []) {
        const mode = prim.mode == null ? 4 : prim.mode;
        if (prim.extensions && (prim.extensions.KHR_draco_mesh_compression || prim.extensions.EXT_meshopt_compression)) {
          skippedPrims++;
          continue;
        }
        if (mode < 4 || mode > 6) {
          warn.add('線・点のメッシュ(mode ' + mode + ')は読み込まれません');
          continue;
        }
        if (prim.targets && prim.targets.length) warn.add('モーフターゲット(シェイプキー)は読み込まれません');
        const pos = prim.attributes && prim.attributes.POSITION != null ? readAcc(prim.attributes.POSITION) : null;
        if (!pos) {
          skippedPrims++;
          continue;
        }
        const nor = prim.attributes.NORMAL != null ? readAcc(prim.attributes.NORMAL) : null;
        const uv0 = prim.attributes.TEXCOORD_0 != null ? readAcc(prim.attributes.TEXCOORD_0) : null;
        // 皮膚の重み(JOINTS_0/1・WEIGHTS_0/1)。頂点ごとに [関節の番号, 重み] のリスト
        const jwSets = [];
        for (const k of ['0', '1']) {
          const Jn = prim.attributes['JOINTS_' + k] != null ? readAcc(prim.attributes['JOINTS_' + k]) : null, Wt = prim.attributes['WEIGHTS_' + k] != null ? readAcc(prim.attributes['WEIGHTS_' + k]) : null;
          if (Jn && Wt && Jn.n === 4 && Wt.n === 4) jwSets.push([Jn, Wt]);
        }
        const jwOf = (i) => {
          const l = [];
          for (const [Jn, Wt] of jwSets) for (let c = 0; c < 4; c++) {
            const w = Wt.data[i * 4 + c];
            if (w > 0) l.push([Jn.data[i * 4 + c], w]);
          }
          return l;
        };
        let ind = null;
        if (prim.indices != null) {
          const ia = readAcc(prim.indices);
          if (!ia) {
            skippedPrims++;
            continue;
          }
          ind = ia.data;
        }
        const nIdx = ind ? ind.length : pos.count;
        const at = (i) => (ind ? ind[i] : i);
        const tris = [];
        if (mode === 4) for (let i = 0; i + 2 < nIdx; i += 3) tris.push([at(i), at(i + 1), at(i + 2)]);
        else if (mode === 5) for (let i = 0; i + 2 < nIdx; i++) tris.push(i % 2 ? [at(i + 1), at(i), at(i + 2)] : [at(i), at(i + 1), at(i + 2)]);
        else for (let i = 1; i + 1 < nIdx; i++) tris.push([at(0), at(i), at(i + 1)]);
        const mkey = prim.material == null ? -1 : prim.material;
        if (!slotOfMat.has(mkey)) {
          slotOfMat.set(mkey, out.slots.length);
          out.slots.push(convMaterial(mkey));
        }
        const slot = slotOfMat.get(mkey);
        const wv = (i) => {
          const x = pos.data[i * 3], y = pos.data[i * 3 + 1], z = pos.data[i * 3 + 2];
          const k = Math.fround(x) + ',' + Math.fround(y) + ',' + Math.fround(z);
          let r = weld.get(k);
          if (r === undefined) {
            r = out.v.length;
            weld.set(k, r);
            out.v.push([x, y, z]);
            if (jwSets.length) out.jw[r] = jwOf(i);
          }
          return r;
        };
        for (const t of tris) {
          if (t.some((i) => i >= pos.count)) continue;
          const f = t.map(wv);
          if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) continue;
          let smooth = false;
          if (nor) {
            const fn = faceNormalOf(out.v, f);
            for (const i of t) {
              const n = [nor.data[i * 3], nor.data[i * 3 + 1], nor.data[i * 3 + 2]];
              if (dot3(norm3(n), fn) < 0.9999) smooth = true;
            }
          }
          out.f.push(f);
          out.sm.push(mkSm(smooth, slot));
          if (uv0) {
            anyUV = true;
            out.uv.push(t.map((i) => [uv0.data[i * 2], 1 - uv0.data[i * 2 + 1]]));
          } else out.uv.push(null);
        }
      }
      if (!anyUV) out.uv = null;
      meshCache.set(mi, out);
      return out;
    }

    // ---- ノード ----
    const nodes = json.nodes || [];
    const sc = (json.scenes || [])[json.scene != null ? json.scene : 0];
    let roots = sc && sc.nodes ? sc.nodes.slice() : null;
    if (!roots) {
      const isChild = new Set();
      for (const n of nodes) for (const c of n.children || []) isChild.add(c);
      roots = nodes.map((_, i) => i).filter((i) => !isChild.has(i));
    }
    const objects = [];
    const aspect = opts.aspect > 0 ? opts.aspect : 16 / 9;
    let skinned = false, nextId = 1;
    const seen = new Set();
    const objOfNode = new Map(), nodeOfObj = new Map(), skinJobs = [];
    function visit(ni, parentId) {
      if (seen.has(ni) || !nodes[ni]) return;
      seen.add(ni);
      const n = nodes[ni];
      let t = n.translation || [0, 0, 0], q = n.rotation || [0, 0, 0, 1], s = n.scale || [1, 1, 1];
      if (n.matrix && n.matrix.length === 16) {
        const d = M4.decompose(n.matrix);
        t = d.t; q = d.q; s = d.s;
      }
      const o = { id: nextId++, name: n.name || 'Node' + ni, type: 'mesh', kind: 'mesh', parent: parentId, parentInv: null, t: t.slice(), q: qnorm(q), s: s.slice(), visible: true, slots: [], mods: [], mesh: null, x: {} };
      if (n.mesh != null) {
        const m = buildMesh(n.mesh);
        if (m.f.length) {
          o.mesh = { v: m.v.map((p) => p.slice()), f: m.f.map((f) => f.slice()), sm: m.sm.slice(), uv: m.uv ? m.uv.map((u) => (u ? u.map((p) => p.slice()) : null)) : null, seam: [] };
          o.slots = m.slots.slice();
        }
        const gm = (json.meshes || [])[n.mesh];
        if (!n.name && gm && gm.name) o.name = gm.name;
        if (n.skin != null) {
          skinned = true;
          if (o.mesh && m.jw.some(Boolean)) skinJobs.push({ o, skin: n.skin, jw: m.jw, node: ni });
        }
      } else if (n.camera != null) {
        const c = (json.cameras || [])[n.camera];
        if (c) {
          o.type = o.kind = 'camera';
          const cam = {};
          if (c.type === 'orthographic' && c.orthographic) {
            cam.proj = 'ortho';
            cam.ortho = 2 * Math.max(num(c.orthographic.xmag, 3), num(c.orthographic.ymag, 3));
            cam.near = num(c.orthographic.znear, 0.1);
            cam.far = num(c.orthographic.zfar, 1000);
          } else if (c.perspective) {
            const asp = c.perspective.aspectRatio > 0 ? c.perspective.aspectRatio : aspect;
            const tanY = Math.tan(num(c.perspective.yfov, 0.8) / 2);
            const tanL = asp >= 1 ? tanY * asp : tanY;
            cam.proj = 'persp';
            cam.sensor = 36;
            cam.lens = clamp(rd(36 / (2 * tanL), 1e4), 1, 5000);
            cam.near = num(c.perspective.znear, 0.1);
            cam.far = c.perspective.zfar > 0 ? c.perspective.zfar : 1000;
          }
          o.x.cam = cam;
          if (c.name && !n.name) o.name = c.name;
        }
      } else if (n.extensions && n.extensions.KHR_lights_punctual) {
        const L = ((json.extensions || {}).KHR_lights_punctual || {}).lights;
        const l = L && L[n.extensions.KHR_lights_punctual.light];
        if (l) {
          o.type = o.kind = 'light';
          const col = l.color || [1, 1, 1];
          const li = { kind: l.type === 'directional' ? 'sun' : l.type === 'spot' ? 'spot' : 'point', color: linToHex(col[0], col[1], col[2]) };
          const it = num(l.intensity, 1);
          li.energy = li.kind === 'sun' ? it : rd(it * 4 * Math.PI, 1e3);
          li.radius = li.kind === 'sun' ? 0 : 0.1;
          if (li.kind === 'spot') {
            const outer = num(l.spot && l.spot.outerConeAngle, Math.PI / 4), inner = num(l.spot && l.spot.innerConeAngle, 0);
            li.spot = { size: clamp(rd((outer * 360) / Math.PI, 1e3), 1, 170), blend: clamp(rd(1 - inner / (outer || 1), 1e4), 0, 1) };
          }
          o.x.light = li;
          if (l.name && !n.name) o.name = l.name;
        }
      }
      objects.push(o);
      objOfNode.set(ni, o);
      nodeOfObj.set(o.id, ni);
      for (const c of n.children || []) visit(c, o.id);
    }
    for (const r of roots) visit(r, null);
    // ---- スキン: 関節 → ボーン、重み → 頂点グループ(アーマチュアのモディファイア)。いま付いているポーズも読み込む ----
    let skinLoaded = 0;
    if (skinJobs.length) {
      const nodeParent = new Map();
      nodes.forEach((n, i) => (n.children || []).forEach((c) => nodeParent.set(c, i)));
      const localN = (n) => (n.matrix && n.matrix.length === 16 ? n.matrix.slice() : M4.compose(n.translation || [0, 0, 0], qnorm(n.rotation || [0, 0, 0, 1]), n.scale || [1, 1, 1]));
      const wMemo = new Map();
      const worldN = (ni) => {
        if (wMemo.has(ni)) return wMemo.get(ni);
        wMemo.set(ni, M4.ident());
        let w = localN(nodes[ni] || {});
        if (nodeParent.has(ni)) w = M4.mul(worldN(nodeParent.get(ni)), w);
        wMemo.set(ni, w);
        return w;
      };
      const removed = new Set();
      const bySkin = new Map();
      for (const j of skinJobs) (bySkin.get(j.skin) || bySkin.set(j.skin, []).get(j.skin)).push(j);
      for (const [si, jobs] of bySkin) {
        const sk = (json.skins || [])[si];
        const ibmA = sk && sk.inverseBindMatrices != null ? readAcc(sk.inverseBindMatrices) : null;
        if (!sk || !sk.joints || !sk.joints.length || !ibmA || ibmA.count < sk.joints.length) {
          warn.add('逆バインド行列がないスキンは、静止した形で読み込みました');
          continue;
        }
        const Jn = sk.joints, nj = Jn.length;
        const IBM = Jn.map((_, i) => Array.from(ibmA.data.subarray(i * 16, i * 16 + 16)));
        // 皮膚つきメッシュの「見た目の座標系」X: ファイルがバインド姿勢なら 関節の世界行列 × 逆バインド行列 が全部同じ(それが X)。
        // ポーズが付いているときは、メッシュのノードの世界行列を使う(.glb をこのエディターで書き出したものは、単位行列)
        const Xj = Jn.map((jn, i) => M4.mul(worldN(jn), IBM[i]));
        const dev = Xj.reduce((m, x) => Math.max(m, ...x.map((v, k) => Math.abs(v - Xj[0][k]))), 0);
        const X = dev < 1e-3 ? Xj[0] : worldN(jobs[0].node);
        const bindW = IBM.map((m) => M4.mul(X, M4.inv(m)));
        // アーマチュア: スキンが指す骨格のノードが、ただの空なら、それをアーマチュアにする。なければ原点に新しく作る
        const skelNi = sk.skeleton != null ? sk.skeleton : null;
        let armObj = skelNi != null ? objOfNode.get(skelNi) : null;
        if (armObj && (armObj.mesh || armObj.type !== 'mesh' || Jn.includes(skelNi) || armObj.x.rig)) armObj = null;
        let armW = M4.ident();
        if (armObj) armW = worldN(skelNi);
        else {
          armObj = { id: 0, name: sk.name || 'Armature', type: 'armature', kind: 'armature', parent: null, parentInv: null, t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1], visible: true, slots: [], mods: [], mesh: null, x: {} };
          armObj.id = Math.max(0, ...objects.map((x) => x.id)) + 1;
          objects.unshift(armObj);
        }
        armObj.type = armObj.kind = 'armature';
        const armInv = M4.inv(armW);
        const inArm = (m) => M4.mul(armInv, m);
        const jointSet = new Map(Jn.map((jn, i) => [jn, i]));
        const parentJ = Jn.map((jn) => (jointSet.has(nodeParent.get(jn)) ? jointSet.get(nodeParent.get(jn)) : -1));
        const kids = Jn.map(() => []);
        parentJ.forEach((p, i) => p >= 0 && kids[p].push(i));
        // 親が先の順に並べる
        const order = [], seenJ = new Set();
        const visitJ = (i) => {
          if (seenJ.has(i)) return;
          seenJ.add(i);
          if (parentJ[i] >= 0) visitJ(parentJ[i]);
          order.push(i);
        };
        for (let i = 0; i < nj; i++) visitJ(i);
        const heads = bindW.map((m) => { const a = inArm(m); return [a[12], a[13], a[14]]; });
        const lens = new Array(nj).fill(0);
        const bones = [], boneOf = new Map();
        for (const i of order) {
          const a = inArm(bindW[i]), head = heads[i];
          let tail = null;
          if (kids[i].length) {
            const k = kids[i].map((c) => heads[c]).sort((p, q) => len3([p[0] - head[0], p[1] - head[1], p[2] - head[2]]) - len3([q[0] - head[0], q[1] - head[1], q[2] - head[2]]))[0];
            if (len3([k[0] - head[0], k[1] - head[1], k[2] - head[2]]) > 1e-5) tail = k;
          }
          if (!tail) {
            const p = parentJ[i] >= 0 ? parentJ[i] : -1;
            let d = p >= 0 ? norm3([head[0] - heads[p][0], head[1] - heads[p][1], head[2] - heads[p][2]]) : [a[4], a[5], a[6]];
            if (!(len3(d) > 1e-9)) d = [0, 1, 0];
            const L = Math.max(0.02, p >= 0 ? lens[p] * 0.5 : 0.1);
            tail = [head[0] + d[0] * L, head[1] + d[1] * L, head[2] + d[2] * L];
          }
          lens[i] = len3([tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]]);
          const xAxis = norm3([a[0], a[1], a[2]]);
          const b = { id: bones.length + 1, name: (nodes[Jn[i]] && nodes[Jn[i]].name) || 'Bone' + (i + 1), parent: parentJ[i] >= 0 ? boneOf.get(parentJ[i]) : null, head: head.map((x) => rd(x, 1e7)), tail: tail.map((x) => rd(x, 1e7)), roll: rd(boneRollFor(head, tail, xAxis), 1e4), conn: false, deform: true, inheritRot: true, inheritScale: true, lim: null };
          bones.push(b);
          boneOf.set(i, b.id);
        }
        // いまのポーズ: 関節の現在のワールド行列(ノードの値)と、休め姿勢の差を、ボーンごとの位置・回転・拡大にする(休め姿勢と同じなら入れない)
        const pose = {};
        const BM = (b) => {
          // ボーンの休め姿勢の行列(エディターと同じ規則)
          const d = norm3([b.tail[0] - b.head[0], b.tail[1] - b.head[1], b.tail[2] - b.head[2]]);
          const q0 = (() => {
            const r = d[1] + 1;
            return r < 1e-6 ? [0, 0, 1, 0] : qnorm([d[2], 0, -d[0], r]);
          })();
          const qr = b.roll ? qmul(q0, qaxis([0, 1, 0], (b.roll * Math.PI) / 180)) : q0;
          return M4.compose(b.head, qr, [1, 1, 1]);
        };
        const Dm = new Map();
        for (const i of order) {
          // 関節のノードの向きと、ボーンの向き(Y軸 = head→tail)は別なので、「ノードがバインドから動いた分」D を求めて、ボーンの座標で表す
          const b = bones[boneOf.get(i) - 1], rest = BM(b), Dc = M4.mul(inArm(worldN(Jn[i])), M4.inv(inArm(bindW[i])));
          const Dp = parentJ[i] >= 0 ? Dm.get(parentJ[i]) : M4.ident();
          const L = M4.mul(M4.inv(rest), M4.mul(M4.inv(Dp), M4.mul(Dc, rest)));
          const d = M4.decompose(L);
          const ident = d.t.every((x) => Math.abs(x) < 1e-5) && d.s.every((x) => Math.abs(x - 1) < 1e-5) && Math.abs(d.q[3]) > 1 - 1e-7;
          if (!ident) pose[b.id] = { t: d.t.map((x) => rd(x, 1e7)), q: d.q.map((x) => rd(x, 1e8)), s: d.s.map((x) => rd(x, 1e7)) };
          Dm.set(i, Dc);
        }
        armObj.x.rig = { v: 1, bones, pose, ik: [], cons: [], lib: [], display: 'octa', front: true, env: {} };
        Jn.forEach((jn) => removed.add(jn));
        // 皮膚つきメッシュ
        for (const j of jobs) {
          const vg = {};
          let used = 0;
          j.jw.forEach((ws, vi) => {
            if (!ws || !ws.length) return;
            const acc = new Map();
            for (const [ji, w] of ws) if (boneOf.has(ji)) acc.set(boneOf.get(ji), (acc.get(boneOf.get(ji)) || 0) + w);
            const top = [...acc].sort((p, q) => q[1] - p[1]).slice(0, 8);
            const sum = top.reduce((t, x) => t + x[1], 0);
            if (!(sum > 1e-9)) return;
            for (const [bid, w] of top) if (w / sum > 1e-4) (vg[bid] || (vg[bid] = [])).push([vi, rd(w / sum, 1e5)]);
            used++;
          });
          if (!used) continue;
          j.o.x.rig = { vg, lock: {} };
          j.o.mods.push({ type: 'armature', on: true, p: { arm: armObj.id } });
          const d = M4.decompose(X);
          j.o.parent = null;
          j.o.parentInv = null;
          j.o.t = d.t;
          j.o.q = qnorm(d.q);
          j.o.s = d.s;
          skinLoaded++;
        }
      }
      // 関節のノード(空のオブジェクト)は、ボーンになったので取り除く。その子は、残っている親(なければ親なし)の下に、見た目の位置を保ったまま移す
      if (removed.size) {
        const keptObj = (ni) => {
          let p = nodeParent.get(ni);
          while (p !== undefined && removed.has(p)) p = nodeParent.get(p);
          return p === undefined ? null : objOfNode.get(p) || null;
        };
        for (const o of objects) {
          const ni = nodeOfObj.get(o.id);
          if (ni === undefined || removed.has(ni) || skinJobs.some((j) => j.o === o)) continue;
          let p = nodeParent.get(ni), hit = false;
          while (p !== undefined) {
            if (removed.has(p)) hit = true;
            p = nodeParent.get(p);
          }
          if (!hit && !(nodeParent.has(ni) && removed.has(nodeParent.get(ni)))) continue;
          const K = keptObj(ni);
          let w = worldN(ni);
          if (K) w = M4.mul(M4.inv(worldN(nodeOfObj.get(K.id))), w);
          const d = M4.decompose(w);
          o.parent = K ? K.id : null;
          o.parentInv = null;
          o.t = d.t;
          o.q = qnorm(d.q);
          o.s = d.s;
        }
        for (let i = objects.length - 1; i >= 0; i--) {
          const ni = nodeOfObj.get(objects[i].id);
          if (ni !== undefined && removed.has(ni) && objects[i].type !== 'armature') objects.splice(i, 1);
        }
      }
    }
    if (skippedPrims) warn.add('読み込めなかった形が ' + skippedPrims + ' 個あります(データの欠け・圧縮・破損など)');
    if (skinLoaded) warn.add('スキン(ボーンと重み)を ' + skinLoaded + ' 個のメッシュに読み込みました(1頂点あたり影響の大きいボーン8つまで・合計を1にそろえました)');
    else if (skinned || (json.skins || []).length) warn.add('スキン(ボーン)を読み込めませんでした。メッシュは静止した形で入ります');
    if ((json.animations || []).length) warn.add('アニメーション ' + json.animations.length + ' 個は読み込まれません(未対応)');
    if (ignoredExt.size) warn.add('未対応のマテリアル拡張は無視しました: ' + [...ignoredExt].join(', '));
    const usedMat = new Set();
    for (const o of objects) for (const id of o.slots) usedMat.add(id);
    const scene = { format: 'EditorS-3D', version: 1, units: 'm', up: 'Y', objects, materials, images, selection: { sel: [], active: null } };
    return { scene, warnings: warn, stats: { objects: objects.length, materials: materials.length, images: images.length, triangles: objects.reduce((n, o) => n + (o.mesh ? o.mesh.f.length : 0), 0) } };
  }

  /* ============================ 4. 圧縮の解凍 ============================ */
  // gzip: ブラウザ標準の DecompressionStream を使う(Blender 2.x の「圧縮」保存)
  async function gunzip(u8) {
    if (typeof DecompressionStream === 'undefined') throw IOError('このブラウザは gzip の解凍に対応していません(Chrome・Edge・Safari 16.4 以降・Firefox 113 以降が必要です)');
    const ds = new DecompressionStream('gzip');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  // zstd(RFC 8878)の解凍器。Blender 3.0 以降の「圧縮」保存で使われる。辞書つきの圧縮には対応しない(Blender は辞書を使わない)
  const ZSTD = (() => {
    const LL_BASE = [], LL_BITS = [], ML_BASE = [], ML_BITS = [];
    for (let i = 0; i < 16; i++) {
      LL_BASE.push(i);
      LL_BITS.push(0);
    }
    [[16, 1], [18, 1], [20, 1], [22, 1], [24, 2], [28, 2], [32, 3], [40, 3], [48, 4], [64, 6], [128, 7], [256, 8], [512, 9], [1024, 10], [2048, 11], [4096, 12], [8192, 13], [16384, 14], [32768, 15], [65536, 16]].forEach(([b, n]) => {
      LL_BASE.push(b);
      LL_BITS.push(n);
    });
    for (let i = 0; i < 32; i++) {
      ML_BASE.push(i + 3);
      ML_BITS.push(0);
    }
    [[35, 1], [37, 1], [39, 1], [41, 1], [43, 2], [47, 2], [51, 3], [59, 3], [67, 4], [83, 4], [99, 5], [131, 7], [259, 8], [515, 9], [1027, 10], [2051, 11], [4099, 12], [8195, 13], [16387, 14], [32771, 15], [65539, 16]].forEach(([b, n]) => {
      ML_BASE.push(b);
      ML_BITS.push(n);
    });
    const LL_DEF = [4, 3, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 3, 2, 1, 1, 1, 1, 1, -1, -1, -1, -1];
    const ML_DEF = [1, 4, 3, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1, -1, -1];
    const OF_DEF = [1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1, -1, -1, -1, -1];
    const fail = (m) => {
      throw IOError('zstd の解凍に失敗しました: ' + m);
    };
    const hb = (x) => 31 - Math.clz32(x); // 最上位ビットの位置

    // 後ろから読むビット列(zstd の逆向きビットストリーム)。最後のバイトの最上位の 1 が終端の印
    class RevBits {
      constructor(u8) {
        this.u = u8;
        if (!u8.length || !u8[u8.length - 1]) fail('ビット列の終端がありません');
        this.p = (u8.length - 1) * 8 + hb(u8[u8.length - 1]);
        this.total = this.p;
      }
      bits(pos, n) {
        let v = 0, got = 0;
        while (got < n) {
          const q = pos + got;
          if (q < 0) {
            got += Math.min(-q, n - got);
            continue;
          }
          const bi = q >> 3, off = q & 7, take = Math.min(8 - off, n - got);
          v += ((this.u[bi] >> off) & ((1 << take) - 1)) * Math.pow(2, got);
          got += take;
        }
        return v;
      }
      peek(n) {
        return n ? this.bits(this.p - n, n) : 0;
      }
      read(n) {
        const v = this.peek(n);
        this.p -= n;
        return v;
      }
    }

    // FSE の表: { al, sym[], nb[], base[] }
    function fseBuild(norm, al) {
      const size = 1 << al;
      const sym = new Uint16Array(size), nb = new Uint8Array(size), base = new Uint32Array(size);
      const next = new Uint32Array(norm.length);
      let high = size - 1;
      for (let s = 0; s < norm.length; s++) {
        if (norm[s] === -1) {
          sym[high--] = s;
          next[s] = 1;
        } else next[s] = norm[s];
      }
      const step = (size >> 1) + (size >> 3) + 3, mask = size - 1;
      let pos = 0;
      for (let s = 0; s < norm.length; s++) {
        for (let i = 0; i < norm[s]; i++) {
          sym[pos] = s;
          do pos = (pos + step) & mask;
          while (pos > high);
        }
      }
      if (pos !== 0) fail('FSE 表が不正です');
      for (let i = 0; i < size; i++) {
        const s = sym[i];
        const ns = next[s]++;
        const n = al - hb(ns);
        nb[i] = n;
        base[i] = (ns << n) - size;
      }
      return { al, sym, nb, base };
    }
    const fseRle = (s) => ({ al: 0, sym: Uint16Array.of(s), nb: Uint8Array.of(0), base: Uint32Array.of(0) });
    // 正規化カウントを前から読む。戻り値 { norm, al, used(バイト数) }
    function fseReadNorm(u, p0, maxSym, maxAl) {
      let bitPos = 0;
      const rb = (n) => {
        let v = 0;
        for (let i = 0; i < n; i++) {
          const q = bitPos + i;
          const byte = p0 + (q >> 3) < u.length ? u[p0 + (q >> 3)] : 0;
          v |= ((byte >> (q & 7)) & 1) << i;
        }
        return v;
      };
      const al = rb(4) + 5;
      bitPos = 4;
      if (al > maxAl) fail('FSE の精度が大きすぎます');
      let remaining = (1 << al) + 1, threshold = 1 << al, nbBits = al + 1;
      const norm = [];
      let prev0 = false;
      while (remaining > 1 && norm.length <= maxSym) {
        if (prev0) {
          let n0 = norm.length;
          while (rb(16) === 0xffff) {
            n0 += 24;
            bitPos += 16;
          }
          while ((rb(2) & 3) === 3) {
            n0 += 3;
            bitPos += 2;
          }
          n0 += rb(2) & 3;
          bitPos += 2;
          if (n0 > maxSym + 1) fail('FSE のカウントが不正です');
          while (norm.length < n0) norm.push(0);
          prev0 = false;
          if (remaining <= 1) break;
        }
        const max = 2 * threshold - 1 - remaining;
        let count;
        const lo = rb(nbBits - 1);
        if (lo < max) {
          count = lo;
          bitPos += nbBits - 1;
        } else {
          count = rb(nbBits) & (2 * threshold - 1);
          if (count >= threshold) count -= max;
          bitPos += nbBits;
        }
        count--;
        remaining -= Math.abs(count);
        norm.push(count);
        prev0 = count === 0;
        while (remaining < threshold) {
          nbBits--;
          threshold >>= 1;
        }
      }
      if (remaining !== 1) fail('FSE のカウントの合計が合いません');
      return { norm, al, used: (bitPos + 7) >> 3 };
    }

    // Huffman 表: 重み → { maxBits, sym, nb }
    function hufBuild(weights) {
      let sum = 0;
      for (const w of weights) if (w) sum += 1 << (w - 1);
      if (!sum) fail('Huffman の重みが不正です');
      const maxBits = hb(sum) + 1;
      const left = (1 << maxBits) - sum;
      if (left & (left - 1)) fail('Huffman の重みが 2 のべき乗になりません');
      const all = weights.concat([hb(left) + 1]);
      if (maxBits > 11) fail('Huffman の符号が長すぎます');
      const size = 1 << maxBits;
      const sym = new Uint8Array(size), nb = new Uint8Array(size);
      let pos = 0;
      for (let w = 1; w <= maxBits; w++) {
        for (let s = 0; s < all.length; s++) {
          if (all[s] !== w) continue;
          const n = 1 << (w - 1);
          for (let i = 0; i < n; i++) {
            sym[pos + i] = s;
            nb[pos + i] = maxBits + 1 - w;
          }
          pos += n;
        }
      }
      return { maxBits, sym, nb };
    }
    function hufStream(h, u, nOut) {
      const out = new Uint8Array(nOut);
      const r = new RevBits(u);
      for (let i = 0; i < nOut; i++) {
        const st = r.peek(h.maxBits);
        out[i] = h.sym[st];
        r.p -= h.nb[st];
        if (r.p < 0 && i < nOut - 1) fail('Huffman のデータが足りません');
      }
      return out;
    }

    class Out {
      constructor() {
        this.b = new Uint8Array(1 << 16);
        this.n = 0;
      }
      need(k) {
        if (this.n + k <= this.b.length) return;
        let c = this.b.length;
        while (c < this.n + k) c *= 2;
        const nb = new Uint8Array(c);
        nb.set(this.b.subarray(0, this.n));
        this.b = nb;
      }
      add(a) {
        this.need(a.length);
        this.b.set(a, this.n);
        this.n += a.length;
      }
      fill(v, k) {
        this.need(k);
        this.b.fill(v, this.n, this.n + k);
        this.n += k;
      }
      match(off, len) {
        if (off > this.n || off < 1) fail('参照位置が範囲外です');
        this.need(len);
        const b = this.b;
        let s = this.n - off, d = this.n;
        for (let i = 0; i < len; i++) b[d++] = b[s++];
        this.n = d;
      }
    }

    function decodeBlock(blk, out, st) {
      let p = 0;
      const b0 = blk[0];
      const ltype = b0 & 3, lfmt = (b0 >> 2) & 3;
      let lits;
      if (ltype <= 1) {
        let size;
        if (lfmt === 0 || lfmt === 2) {
          size = b0 >> 3;
          p = 1;
        } else if (lfmt === 1) {
          size = (b0 >> 4) | (blk[1] << 4);
          p = 2;
        } else {
          size = (b0 >> 4) | (blk[1] << 4) | (blk[2] << 12);
          p = 3;
        }
        if (ltype === 0) {
          lits = blk.subarray(p, p + size);
          p += size;
        } else {
          lits = new Uint8Array(size).fill(blk[p]);
          p += 1;
        }
      } else {
        let nStreams = lfmt === 0 ? 1 : 4, rsz, csz, hdr;
        if (lfmt <= 1) {
          const v = blk[0] | (blk[1] << 8) | (blk[2] << 16);
          rsz = (v >> 4) & 0x3ff;
          csz = (v >> 14) & 0x3ff;
          hdr = 3;
        } else if (lfmt === 2) {
          const v = (blk[0] | (blk[1] << 8) | (blk[2] << 16) | (blk[3] << 24)) >>> 0;
          rsz = (v >>> 4) & 0x3fff;
          csz = (v >>> 18) & 0x3fff;
          hdr = 4;
        } else {
          const v = blk[0] + blk[1] * 256 + blk[2] * 65536 + blk[3] * 16777216 + blk[4] * 4294967296;
          rsz = Math.floor(v / 16) % 262144;
          csz = Math.floor(v / 4194304) % 262144;
          hdr = 5;
        }
        p = hdr;
        const end = hdr + csz;
        if (end > blk.length) fail('リテラルの長さが不正です');
        if (ltype === 2) {
          const h0 = blk[p++];
          let weights = [];
          if (h0 >= 128) {
            const n = h0 - 127;
            for (let i = 0; i < n; i++) weights.push(i & 1 ? blk[p + (i >> 1)] & 15 : blk[p + (i >> 1)] >> 4);
            p += (n + 1) >> 1;
          } else {
            const hs = blk.subarray(p, p + h0);
            const { norm, al, used } = fseReadNorm(hs, 0, 12, 6);
            const tab = fseBuild(norm, al);
            const r = new RevBits(hs.subarray(used));
            let s1 = r.read(al), s2 = r.read(al);
            for (;;) {
              weights.push(tab.sym[s1]);
              s1 = tab.base[s1] + r.read(tab.nb[s1]);
              if (r.p < 0) {
                weights.push(tab.sym[s2]);
                break;
              }
              weights.push(tab.sym[s2]);
              s2 = tab.base[s2] + r.read(tab.nb[s2]);
              if (r.p < 0) {
                weights.push(tab.sym[s1]);
                break;
              }
              if (weights.length > 255) fail('Huffman の重みが多すぎます');
            }
            p += h0;
          }
          st.huf = hufBuild(weights);
        } else if (!st.huf) fail('Huffman 表がありません');
        const body = blk.subarray(p, end);
        if (nStreams === 1) lits = hufStream(st.huf, body, rsz);
        else {
          const s1 = body[0] | (body[1] << 8), s2 = body[2] | (body[3] << 8), s3 = body[4] | (body[5] << 8);
          const q = Math.ceil(rsz / 4);
          const parts = [body.subarray(6, 6 + s1), body.subarray(6 + s1, 6 + s1 + s2), body.subarray(6 + s1 + s2, 6 + s1 + s2 + s3), body.subarray(6 + s1 + s2 + s3)];
          lits = new Uint8Array(rsz);
          let o = 0;
          for (let i = 0; i < 4; i++) {
            const n = i < 3 ? q : rsz - 3 * q;
            lits.set(hufStream(st.huf, parts[i], n), o);
            o += n;
          }
        }
        p = end;
      }
      // ---- シーケンス ----
      let nSeq = blk[p++];
      if (nSeq >= 128) {
        if (nSeq === 255) {
          nSeq = blk[p] + (blk[p + 1] << 8) + 0x7f00;
          p += 2;
        } else {
          nSeq = ((nSeq - 128) << 8) + blk[p];
          p += 1;
        }
      }
      if (nSeq === 0) {
        out.add(lits);
        return;
      }
      const modes = blk[p++];
      const mk = (mode, prevKey, def, defAl, maxSym, maxAl) => {
        if (mode === 0) return (st[prevKey] = fseBuild(def, defAl));
        if (mode === 1) return (st[prevKey] = fseRle(blk[p++]));
        if (mode === 3) {
          if (!st[prevKey]) fail('再利用する表がありません');
          return st[prevKey];
        }
        const { norm, al, used } = fseReadNorm(blk, p, maxSym, maxAl);
        p += used;
        return (st[prevKey] = fseBuild(norm, al));
      };
      const tLL = mk(modes >> 6, 'll', LL_DEF, 6, 35, 9);
      const tOF = mk((modes >> 4) & 3, 'of', OF_DEF, 5, 31, 8);
      const tML = mk((modes >> 2) & 3, 'ml', ML_DEF, 6, 52, 9);
      const r = new RevBits(blk.subarray(p));
      let sLL = r.read(tLL.al), sOF = r.read(tOF.al), sML = r.read(tML.al);
      let lp = 0;
      const rep = st.rep;
      for (let i = 0; i < nSeq; i++) {
        const ofc = tOF.sym[sOF], mlc = tML.sym[sML], llc = tLL.sym[sLL];
        const ofv = Math.pow(2, ofc) + r.read(ofc);
        const ml = ML_BASE[mlc] + r.read(ML_BITS[mlc]);
        const ll = LL_BASE[llc] + r.read(LL_BITS[llc]);
        let off;
        if (ofv > 3) {
          off = ofv - 3;
          rep[2] = rep[1];
          rep[1] = rep[0];
          rep[0] = off;
        } else {
          let idx = ofv;
          if (ll === 0) idx++;
          if (idx === 1) off = rep[0];
          else if (idx === 2) {
            off = rep[1];
            rep[1] = rep[0];
            rep[0] = off;
          } else if (idx === 3) {
            off = rep[2];
            rep[2] = rep[1];
            rep[1] = rep[0];
            rep[0] = off;
          } else {
            off = rep[0] - 1;
            if (off < 1) fail('繰り返しオフセットが不正です');
            rep[2] = rep[1];
            rep[1] = rep[0];
            rep[0] = off;
          }
        }
        if (ll) {
          if (lp + ll > lits.length) fail('リテラルが足りません');
          out.add(lits.subarray(lp, lp + ll));
          lp += ll;
        }
        out.match(off, ml);
        if (i < nSeq - 1) {
          sLL = tLL.base[sLL] + r.read(tLL.nb[sLL]);
          sML = tML.base[sML] + r.read(tML.nb[sML]);
          sOF = tOF.base[sOF] + r.read(tOF.nb[sOF]);
        }
        if (r.p < 0) fail('ビット列を読み過ぎました');
      }
      if (lp < lits.length) out.add(lits.subarray(lp));
    }

    return function decode(src) {
      const out = new Out();
      let p = 0;
      const u32 = (q) => (src[q] | (src[q + 1] << 8) | (src[q + 2] << 16) | (src[q + 3] << 24)) >>> 0;
      while (p + 4 <= src.length) {
        const magic = u32(p);
        if (((magic & 0xfffffff0) >>> 0) === 0x184d2a50) {
          p += 8 + u32(p + 4);
          continue;
        }
        if (magic !== 0xfd2fb528) fail('zstd のデータではありません');
        p += 4;
        const fhd = src[p++];
        const fcs = fhd >> 6, single = (fhd >> 5) & 1, cks = (fhd >> 2) & 1, dict = fhd & 3;
        if (!single) p++;
        if (dict) fail('辞書つきの zstd には対応していません');
        p += fcs === 0 ? (single ? 1 : 0) : [0, 2, 4, 8][fcs];
        const st = { huf: null, ll: null, of: null, ml: null, rep: [1, 4, 8] };
        for (;;) {
          if (p + 3 > src.length) fail('データが途中で終わっています');
          const bh = src[p] | (src[p + 1] << 8) | (src[p + 2] << 16);
          p += 3;
          const last = bh & 1, type = (bh >> 1) & 3, size = bh >>> 3;
          if (type === 0) out.add(src.subarray(p, p + size));
          else if (type === 1) out.fill(src[p], size);
          else if (type === 2) decodeBlock(src.subarray(p, p + size), out, st);
          else fail('ブロックの種類が不正です');
          p += type === 1 ? 1 : size;
          if (last) break;
        }
        if (cks) p += 4;
      }
      return out.b.subarray(0, out.n);
    };
  })();

  /* ============================ 5. .blend 読み込み ============================ */
  // .blend は「ブロックの並び + 構造の定義(SDNA)」でできている。構造を名前で引けるようにして、バージョン差(メンバー名の違い)を吸収する
  const BTYPES = { char: ['getInt8', 1], uchar: ['getUint8', 1], short: ['getInt16', 2], ushort: ['getUint16', 2], int: ['getInt32', 4], uint: ['getUint32', 4], float: ['getFloat32', 4], double: ['getFloat64', 8], int8_t: ['getInt8', 1], uint8_t: ['getUint8', 1], int16_t: ['getInt16', 2], uint16_t: ['getUint16', 2], int32_t: ['getInt32', 4], uint32_t: ['getUint32', 4], bool: ['getUint8', 1], int64_t: ['getBigInt64', 8], uint64_t: ['getBigUint64', 8], long: ['getInt32', 4], ulong: ['getUint32', 4] };

  class BlendFile {
    constructor(u8) {
      this.u = u8;
      this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      const hdr = String.fromCharCode(...u8.subarray(0, 17));
      if (hdr.slice(0, 7) !== 'BLENDER') throw IOError('.blend ファイルではありません(先頭が BLENDER ではありません)');
      let layouts;
      if (hdr[7] === '_' || hdr[7] === '-') {
        this.ptr = hdr[7] === '_' ? 4 : 8;
        this.le = hdr[8] === 'v';
        this.version = parseInt(hdr.slice(9, 12), 10);
        this.hlen = 12;
        layouts = [this.ptr === 4 ? 'L4' : 'L8'];
      } else if (/^\d\d$/.test(hdr.slice(7, 9))) {
        this.hlen = parseInt(hdr.slice(7, 9), 10);
        this.ptr = hdr[9] === '_' ? 4 : 8;
        this.fmt = parseInt(hdr.slice(10, 12), 10);
        this.le = hdr[12] === 'v';
        this.version = parseInt(hdr.slice(13, 17), 10);
        layouts = this.fmt >= 1 ? ['L1', 'L8'] : ['L8', 'L1'];
      } else throw IOError('.blend のヘッダーを読めません');
      this.verStr = Math.floor(this.version / 100) + '.' + (this.version % 100);
      let ok = null;
      for (const L of layouts) {
        const r = this.walk(L);
        if (r) {
          ok = r;
          this.layout = L;
          break;
        }
      }
      if (!ok) throw IOError('.blend のブロック構造を読めません(壊れているか、未対応の新しい形式です)');
      this.blocks = ok;
      this.byOld = new Map();
      for (const b of this.blocks) if (b.old && !this.byOld.has(b.old)) this.byOld.set(b.old, b);
      this.sorted = null;
      const dna = this.blocks.find((b) => b.code === 'DNA1');
      if (!dna) throw IOError('.blend に構造定義(DNA1)がありません');
      this.parseSDNA(dna);
    }
    u32(o) {
      return this.dv.getUint32(o, this.le);
    }
    i32(o) {
      return this.dv.getInt32(o, this.le);
    }
    ptrAt(o) {
      if (this.ptr === 4) return this.dv.getUint32(o, this.le);
      const lo = this.dv.getUint32(o + (this.le ? 0 : 4), this.le), hi = this.dv.getUint32(o + (this.le ? 4 : 0), this.le);
      return hi * 4294967296 + lo;
    }
    // ブロックの並びをたどる。最後が ENDB でファイル末尾にぴったり合えば成功
    walk(L) {
      const size = { L4: 20, L8: 24, L1: 32 }[L];
      const blocks = [];
      let p = this.hlen;
      const n = this.u.length;
      while (p + size <= n) {
        const code = String.fromCharCode(this.u[p], this.u[p + 1], this.u[p + 2], this.u[p + 3]).replace(/\0+$/, '');
        let len, old, sdna, nr;
        if (L === 'L1') {
          sdna = this.i32(p + 4);
          old = this.ptrAt(p + 8);
          len = this.dv.getUint32(p + 16 + (this.le ? 0 : 4), this.le) + this.dv.getUint32(p + 16 + (this.le ? 4 : 0), this.le) * 4294967296;
          nr = this.dv.getUint32(p + 24 + (this.le ? 0 : 4), this.le);
        } else {
          len = this.i32(p + 4);
          old = L === 'L4' ? this.u32(p + 8) : this.ptrAt(p + 8);
          const q = p + (L === 'L4' ? 12 : 16);
          sdna = this.i32(q);
          nr = this.i32(q + 4);
        }
        if (len < 0 || p + size + len > n) return null;
        blocks.push({ code, len, old, sdna, nr, off: p + size });
        p += size + len;
        if (code === 'ENDB') return p === n || n - p < 16 ? blocks : null;
        if (blocks.length > 5e6) return null;
      }
      return null;
    }
    parseSDNA(b) {
      let p = b.off;
      const rdTag = (tag) => {
        if (String.fromCharCode(...this.u.subarray(p, p + 4)) !== tag) throw IOError('構造定義(SDNA)が壊れています(' + tag + ')');
        p += 4;
      };
      const al = () => {
        p = b.off + ((p - b.off + 3) & ~3);
      };
      const str = () => {
        let q = p;
        while (this.u[q]) q++;
        const s = TD.decode(this.u.subarray(p, q));
        p = q + 1;
        return s;
      };
      rdTag('SDNA');
      rdTag('NAME');
      const nn = this.i32(p);
      p += 4;
      const names = [];
      for (let i = 0; i < nn; i++) names.push(str());
      al();
      rdTag('TYPE');
      const nt = this.i32(p);
      p += 4;
      const types = [];
      for (let i = 0; i < nt; i++) types.push(str());
      al();
      rdTag('TLEN');
      const tlen = [];
      for (let i = 0; i < nt; i++) {
        tlen.push(this.dv.getInt16(p, this.le));
        p += 2;
      }
      al();
      rdTag('STRC');
      const ns = this.i32(p);
      p += 4;
      this.structs = [];
      this.sByName = new Map();
      for (let i = 0; i < ns; i++) {
        const ti = this.dv.getInt16(p, this.le), nm = this.dv.getInt16(p + 2, this.le);
        p += 4;
        const st = { name: types[ti], size: tlen[ti], fields: [], by: new Map() };
        let off = 0;
        for (let k = 0; k < nm; k++) {
          const ty = this.dv.getInt16(p, this.le), na = this.dv.getInt16(p + 2, this.le);
          p += 4;
          const raw = names[na];
          const isPtr = raw[0] === '*' || raw.startsWith('(*');
          const dims = [...raw.matchAll(/\[(\d+)\]/g)].map((m) => +m[1]);
          const count = dims.reduce((a, c) => a * c, 1);
          const base = raw.replace(/^[*(]+/, '').replace(/[)\[].*$/, '');
          const f = { name: base, type: types[ty], ptr: isPtr, dims, count, off, size: (isPtr ? this.ptr : tlen[ty]) * count, tsize: tlen[ty] };
          off += f.size;
          st.fields.push(f);
          if (!st.by.has(base)) st.by.set(base, f);
        }
        this.structs.push(st);
        if (!this.sByName.has(st.name)) this.sByName.set(st.name, st);
      }
    }
    // 古いアドレス → { blk, abs }(ブロックの途中を指すポインターにも対応)
    find(ptr) {
      if (!ptr) return null;
      const b = this.byOld.get(ptr);
      if (b) return { blk: b, abs: b.off };
      if (!this.sorted) this.sorted = this.blocks.filter((x) => x.old && x.len).sort((a, c) => a.old - c.old);
      let lo = 0, hi = this.sorted.length - 1, best = null;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (this.sorted[mid].old <= ptr) {
          best = this.sorted[mid];
          lo = mid + 1;
        } else hi = mid - 1;
      }
      if (best && ptr < best.old + best.len) return { blk: best, abs: best.off + (ptr - best.old) };
      return null;
    }
    // ポインター先を、ブロックの構造で見る(struct 名を渡せばそれで見る)
    view(ptr, sname) {
      const f = this.find(ptr);
      if (!f) return null;
      const st = sname ? this.sByName.get(sname) : this.structs[f.blk.sdna];
      if (!st) return null;
      return new SView(this, f.abs, st, f.blk);
    }
    blockOf(ptr) {
      const f = this.find(ptr);
      return f ? f.blk : null;
    }
    // ポインター先を、ただのバイト列として得る
    bytesOf(ptr) {
      const f = this.find(ptr);
      return f ? this.u.subarray(f.abs, f.blk.off + f.blk.len) : null;
    }
    all(code) {
      return this.blocks.filter((b) => b.code === code);
    }
  }

  // 構造体の1つ分を見る窓
  class SView {
    constructor(B, abs, st, blk) {
      this.B = B;
      this.abs = abs;
      this.st = st;
      this.blk = blk || null;
    }
    has(n) {
      return this.st.by.has(n);
    }
    fld(n) {
      return this.st.by.get(n);
    }
    // 数値(配列なら最初の要素)。なければ def
    n(name, def) {
      const f = this.st.by.get(name);
      if (!f || f.ptr) return def;
      const t = BTYPES[f.type];
      if (!t) return def;
      const o = this.abs + f.off;
      if (o + t[1] > this.B.u.length) return def;
      const v = this.B.dv[t[0]](o, this.B.le);
      return typeof v === 'bigint' ? Number(v) : v;
    }
    // 数値の配列(count 個)
    a(name, cnt) {
      const f = this.st.by.get(name);
      if (!f) return null;
      const t = BTYPES[f.type];
      if (!t || f.ptr) return null;
      const k = cnt || f.count;
      const out = [];
      for (let i = 0; i < k; i++) {
        const o = this.abs + f.off + i * t[1];
        if (o + t[1] > this.B.u.length) return null;
        const v = this.B.dv[t[0]](o, this.B.le);
        out.push(typeof v === 'bigint' ? Number(v) : v);
      }
      return out;
    }
    s(name) {
      const f = this.st.by.get(name);
      if (!f || f.ptr) return '';
      let q = this.abs + f.off;
      const e = q + f.size;
      let r = '';
      const bytes = [];
      while (q < e && this.B.u[q]) bytes.push(this.B.u[q++]);
      r = TD.decode(Uint8Array.from(bytes));
      return r;
    }
    p(name) {
      const f = this.st.by.get(name);
      if (!f || !f.ptr) return 0;
      return this.B.ptrAt(this.abs + f.off);
    }
    sv(name) {
      const f = this.st.by.get(name);
      if (!f || f.ptr) return null;
      const st = this.B.sByName.get(f.type);
      return st ? new SView(this.B, this.abs + f.off, st, this.blk) : null;
    }
    // ポインター先
    ref(name, sname) {
      return this.B.view(this.p(name), sname);
    }
    // ListBase の中身(リンクの next をたどる)
    list(name) {
      const lb = this.sv(name);
      const out = [];
      if (!lb) return out;
      let ptr = lb.p('first');
      const seen = new Set();
      while (ptr && !seen.has(ptr) && out.length < 1e6) {
        seen.add(ptr);
        const v = this.B.view(ptr);
        if (!v) break;
        out.push(v);
        ptr = v.p('next');
      }
      return out;
    }
    // ID の名前(先頭の 2 文字は種別なので除く)
    idName() {
      const id = this.sv('id');
      const n = id ? id.s('name') : '';
      return n.slice(2);
    }
  }

  // Blender → エディターの座標変換 C: (x,y,z) → (x, z, -y)(Z-up → Y-up)
  const C_M = [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1];
  const CI_M = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
  const cV = (p) => [p[0], p[2], -p[1]];
  const ciV = (p) => [p[0], -p[2], p[1]];
  const cQ = (q) => [q[0], q[2], -q[1], q[3]]; // [x,y,z,w] の回転を C で共役変換
  const ciQ = (q) => [q[0], -q[2], q[1], q[3]];
  const K_Q = [-Math.SQRT1_2, 0, 0, Math.SQRT1_2]; // カメラ・ライトの向きの補正(Blender は -Z を向き、変換後のローカル軸では -Y に当たる)
  const K_QI = [Math.SQRT1_2, 0, 0, Math.SQRT1_2];
  const eulerToQuat = (e, mode) => {
    const qx = qaxis([1, 0, 0], e[0]), qy = qaxis([0, 1, 0], e[1]), qz = qaxis([0, 0, 1], e[2]);
    const by = { X: qx, Y: qy, Z: qz };
    const order = { 1: 'XYZ', 2: 'XZY', 3: 'YXZ', 4: 'YZX', 5: 'ZXY', 6: 'ZYX' }[mode] || 'XYZ';
    return qmul(by[order[2]], qmul(by[order[1]], by[order[0]])); // 最初の軸から順に回す = R_c · R_b · R_a
  };

  // CustomData の層の一覧(名前の候補は Blender のバージョンで違う)
  function layersOf(B, mesh, names) {
    for (const n of names) {
      const cd = mesh.sv(n);
      if (!cd) continue;
      const tot = cd.n('totlayer', 0), lp = cd.p('layers');
      const f = lp && B.find(lp);
      const st = B.sByName.get('CustomDataLayer');
      if (!tot || !f || !st) continue;
      const out = [];
      for (let i = 0; i < tot; i++) {
        const v = new SView(B, f.abs + i * st.size, st, f.blk);
        out.push({ type: v.n('type', -1), name: v.s('name'), data: v.p('data') });
      }
      return out;
    }
    return [];
  }
  // Blender 5.x の属性ストレージ(未検証): 名前つきの配列として読む
  function storageLayers(B, mesh) {
    const as = mesh.sv('attribute_storage');
    if (!as) return [];
    const arr = as.p('dna_attributes'), cnt = as.n('dna_attributes_num', 0);
    const f = arr && B.find(arr);
    const st = B.sByName.get('Attribute');
    const out = [];
    if (!f || !st) return out;
    for (let i = 0; i < cnt; i++) {
      const v = new SView(B, f.abs + i * st.size, st, f.blk);
      const nameBytes = B.bytesOf(v.p('name'));
      let name = '';
      if (nameBytes) {
        let q = 0;
        while (q < nameBytes.length && nameBytes[q]) q++;
        name = TD.decode(nameBytes.subarray(0, q));
      }
      const d = B.view(v.p('data'));
      let dp = 0;
      if (d && d.has('data')) dp = d.p('data');
      out.push({ type: -1, name, data: dp, domain: v.n('domain', -1) });
    }
    return out;
  }
  const rdArr = (B, ptr, count, kind) => {
    const f = B.find(ptr);
    if (!f) return null;
    const sz = { i32: 4, f32: 4, u8: 1, i16: 2 }[kind];
    if (f.abs + count * sz > B.u.length) return null;
    const out = new Array(count);
    const get = { i32: 'getInt32', f32: 'getFloat32', u8: 'getUint8', i16: 'getInt16' }[kind];
    for (let i = 0; i < count; i++) out[i] = B.dv[get](f.abs + i * sz, B.le);
    return out;
  };
  const rdStructArr = (B, ptr, count, sname, field, n) => {
    const f = B.find(ptr);
    const st = B.sByName.get(sname);
    if (!f || !st) return null;
    const out = [];
    for (let i = 0; i < count; i++) out.push(new SView(B, f.abs + i * st.size, st, f.blk));
    void field;
    void n;
    return out;
  };

  function readBlendMesh(B, me, warn, label) {
    const first = (names) => {
      for (const n of names) {
        const v = me.n(n, 0);
        if (v) return v;
      }
      return 0;
    };
    const nv = first(['totvert', 'verts_num']), np = first(['totpoly', 'faces_num', 'face_num', 'poly_num']), nl = first(['totloop', 'corners_num']);
    if (!nv) return null;
    const vl = layersOf(B, me, ['vdata', 'vert_data']);
    const ll = layersOf(B, me, ['ldata', 'loop_data', 'corner_data']);
    const pl = layersOf(B, me, ['pdata', 'face_data', 'poly_data']);
    const sl = !vl.length ? storageLayers(B, me) : [];
    const named = (list, n) => list.find((l) => l.name === n) || sl.find((l) => l.name === n);
    // 頂点の位置
    let pos = null;
    const lp = named(vl, 'position');
    if (lp) {
      const a = rdArr(B, lp.data, nv * 3, 'f32');
      if (a) pos = Array.from({ length: nv }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]]);
    }
    if (!pos) {
      const l0 = vl.find((l) => l.type === 0);
      const arr = rdStructArr(B, l0 ? l0.data : me.p('mvert'), nv, 'MVert');
      if (arr) pos = arr.map((s) => s.a('co', 3));
    }
    if (!pos) {
      warn.add('「' + label + '」の頂点の位置を読めませんでした(この Blender の形式は未対応かもしれません)');
      return null;
    }
    // 面と角
    let offs = null, cverts = null, smooth = null, mats = null;
    const fo = me.p('face_offset_indices') || me.p('poly_offset_indices');
    const cv = named(ll, '.corner_vert');
    if (fo && cv && np) {
      offs = rdArr(B, fo, np + 1, 'i32');
      cverts = rdArr(B, cv.data, nl, 'i32');
      const sf = named(pl, 'sharp_face');
      smooth = sf ? (rdArr(B, sf.data, np, 'u8') || []).map((x) => !x) : null;
      const mi = named(pl, 'material_index');
      mats = mi ? rdArr(B, mi.data, np, 'i32') : null;
      if (!smooth) smooth = new Array(np).fill(true);
    } else {
      const pol = rdStructArr(B, (pl.find((l) => l.type === 25) || {}).data || me.p('mpoly'), np, 'MPoly');
      const lop = rdStructArr(B, (ll.find((l) => l.type === 26) || {}).data || me.p('mloop'), nl, 'MLoop');
      if (!pol || !lop) {
        if (np === 0) return { v: pos.map(cV), f: [], sm: [], uv: null, mats: [] };
        warn.add('「' + label + '」の面のデータを読めませんでした');
        return null;
      }
      offs = [];
      smooth = [];
      mats = [];
      for (const s of pol) {
        offs.push(s.n('loopstart', 0));
        smooth.push(!!(s.n('flag', 0) & 1));
        mats.push(s.n('mat_nr', s.n('mat_nr_legacy', 0)));
      }
      offs.push(nl);
      cverts = lop.map((s) => s.n('v', 0));
    }
    const faces = [];
    const sm = [];
    const fi = [];
    for (let i = 0; i < np; i++) {
      const a = offs[i], b = offs[i + 1];
      if (!(b - a >= 3) || b > cverts.length) continue;
      const f = cverts.slice(a, b);
      if (f.some((x) => x < 0 || x >= nv)) continue;
      faces.push(f);
      sm.push(smooth[i]);
      fi.push(i);
    }
    // UV(最初の UV マップ)
    let uv = null;
    for (const l of ll) {
      const st12 = l.type === 16;
      const f2 = l.type === 49 || (l.type !== 26 && l.type !== 16 && l.name && l.name[0] !== '.' && (B.blockOf(l.data) || { len: 0 }).len === nl * 8 && l.type < 0);
      if (!st12 && !f2) continue;
      if (l.name && l.name[0] === '.') continue;
      let vals = null;
      if (st12) {
        const arr = rdStructArr(B, l.data, nl, 'MLoopUV');
        if (arr) vals = arr.map((s) => s.a('uv', 2));
      } else {
        const a = rdArr(B, l.data, nl * 2, 'f32');
        if (a) vals = Array.from({ length: nl }, (_, i) => [a[i * 2], a[i * 2 + 1]]);
      }
      if (vals) {
        uv = fi.map((i) => {
          const a = offs[i], b = offs[i + 1];
          return vals.slice(a, b).map((p) => p.slice());
        });
        break;
      }
    }
    // 頂点グループ(スキンの重み): 頂点ごとの [グループ番号, 重み] と、グループの名前
    let dw = null, groups = [];
    try {
      groups = me.list('vertex_group_names').map((g) => g.s('name'));
      const dl = vl.find((l) => l.type === 2); // CD_MDEFORMVERT
      const dptr = dl ? dl.data : me.p('dvert');
      const arr = dptr && groups.length ? rdStructArr(B, dptr, nv, 'MDeformVert') : null;
      if (arr) {
        dw = arr.map((sv) => {
          const tw = sv.n('totweight', 0), wp = sv.p('dw');
          if (!tw || !wp || tw > 512) return null;
          const ws = rdStructArr(B, wp, tw, 'MDeformWeight');
          return ws ? ws.map((w) => [w.n('def_nr', 0), w.n('weight', 0)]).filter((x) => x[1] > 0) : null;
        });
      }
    } catch (e) {
      dw = null;
    }
    return { v: pos.map(cV), f: faces, sm, uv, mats: fi.map((i) => (mats ? mats[i] : 0)), dw, groups };
  }

  /* ---- アーマチュア(ボーン): Blender の Z-up を、エディターの Y-up に直して読む ---- */
  const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const v3dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const v3len = (a) => Math.hypot(a[0], a[1], a[2]);
  // クォータニオン q=[x,y,z,w] でベクトルを回す
  const qrot = (q, v) => {
    const [x, y, z, w] = q;
    const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
    return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
  };
  // ボーンのロール(度): エディターのボーンの向きの決め方(Y軸を head→tail へ最短で回し、そこから Y軸まわりに roll)で、xAxis がボーンの X軸になる角度
  function boneRollFor(head, tail, xAxis) {
    const d = v3sub(tail, head), l = v3len(d);
    const y = l > 1e-9 ? [d[0] / l, d[1] / l, d[2] / l] : [0, 1, 0];
    const r = v3dot([0, 1, 0], y) + 1;
    let q;
    if (r < 1e-6) q = [0, 0, 1, 0]; // 真逆(Y → -Y): Z軸まわり180°
    else q = qnorm([1 * y[2] - 0 * y[1], 0 * y[0] - 0 * y[2], 0 * y[1] - 1 * y[0], r]);
    const x0 = qrot(q, [1, 0, 0]), z0 = qrot(q, [0, 0, 1]);
    return (Math.atan2(-v3dot(xAxis, z0), v3dot(xAxis, x0)) * 180) / Math.PI;
  }
  function readBlendArmature(B, ar, ob, warn, label) {
    const bones = [];
    const byName = new Map();
    const byAddr = new Map();
    const walk = (bv, parentId) => {
      const name = bv.s('name') || 'Bone' + (bones.length + 1);
      const ah = bv.a('arm_head', 3) || [0, 0, 0], at = bv.a('arm_tail', 3) || [0, 1, 0];
      const am = bv.a('arm_mat', 16);
      const head = cV(ah), tail = cV(at);
      let roll = 0;
      if (am && (Math.abs(am[0]) + Math.abs(am[1]) + Math.abs(am[2])) > 1e-6) roll = boneRollFor(head, tail, cV([am[0], am[1], am[2]]));
      const fl = bv.n('flag', 0);
      const b = { id: bones.length + 1, name, parent: parentId, head, tail, roll: rd(roll, 1e4), conn: false, deform: !(fl & 4096), inheritRot: !(fl & 512), inheritScale: true, lim: null };
      bones.push(b);
      byName.set(name, b.id);
      byAddr.set(addrOf(bv), b.id);
      for (const c of bv.list('childbase')) walk(c, b.id);
    };
    for (const bv of ar.list('bonebase')) walk(bv, null);
    // いま付いているポーズ(位置・回転・拡大)。ボーン自身の向きの座標系で、軸の入れ替えは要らない
    const pose = {};
    try {
      const pp = ob.p('pose') ? B.view(ob.p('pose')) : null;
      if (pp) {
        for (const ch of pp.list('chanbase')) {
          const id = byName.get(ch.s('name'));
          if (!id) continue;
          const loc = ch.a('loc', 3) || [0, 0, 0], sz = ch.a('size', 3) || [1, 1, 1];
          const rm = ch.n('rotmode', 0);
          let q;
          if (rm === 0) {
            const w = ch.a('quat', 4) || [1, 0, 0, 0];
            q = qnorm([w[1], w[2], w[3], w[0]]);
          } else if (rm < 0) q = qaxis(ch.a('rotAxis', 3) || [0, 1, 0], ch.n('rotAngle', 0));
          else q = eulerToQuat(ch.a('eul', 3) || [0, 0, 0], rm);
          const ident = loc.every((x) => Math.abs(x) < 1e-6) && sz.every((x) => Math.abs(x - 1) < 1e-6) && Math.abs(q[3]) > 1 - 1e-7;
          if (!ident) pose[id] = { t: loc.slice(), q: q.slice(), s: sz.slice() };
        }
      }
    } catch (e) {
      warn.add('「' + label + '」のポーズを読めませんでした(休め姿勢で入ります)');
    }
    if (bones.some((b) => v3len(v3sub(b.tail, b.head)) < 1e-7)) warn.add('「' + label + '」に長さ0のボーンがあります');
    return { rig: { v: 1, bones, pose, ik: [], cons: [], lib: [], display: 'octa', front: true, env: {} }, byName };
  }

  const addrOf = (v) => v.blk.old + (v.abs - v.blk.off);
  const mimeOf = (u) => sniffImage(u);

  function blendRead(u8, info, opts) {
    opts = opts || {};
    const warn = warnList();
    const B = new BlendFile(u8);
    const sceneImages = [];
    const imgByOld = new Map();
    const materials = [];
    const matByOld = new Map();
    function imageOf(iv) {
      if (!iv) return null;
      const key = addrOf(iv);
      if (imgByOld.has(key)) return imgByOld.get(key);
      let bytes = null;
      const pf = iv.p('packedfile');
      const cands = [];
      if (pf) cands.push(pf);
      for (const ip of iv.list('packedfiles')) if (ip.p('packedfile')) cands.push(ip.p('packedfile'));
      for (const c of cands) {
        const v = B.view(c, 'PackedFile');
        if (!v) continue;
        const sz = v.n('size', 0), d = B.bytesOf(v.p('data'));
        if (d && sz > 0) {
          bytes = d.subarray(0, Math.min(sz, d.length));
          break;
        }
      }
      let id = null;
      const nm = iv.idName() || 'image';
      if (bytes && mimeOf(bytes) && /^image\/(png|jpeg|webp|gif|bmp)$/.test(mimeOf(bytes))) {
        id = sceneImages.length + 1;
        sceneImages.push({ id, kind: 'file', name: nm, w: 0, h: 0, src: dataUrl(mimeOf(bytes), bytes.slice()), link: null });
      } else warn.add('画像「' + nm + '」は .blend に埋め込まれていないか、未対応の形式のため読み込めません(Blender の「外部データ → 全てをパック」をしてから保存してください)');
      imgByOld.set(key, id);
      return id;
    }
    let defMat = null;
    function defaultMatId() {
      if (defMat == null) {
        defMat = materials.length + 1;
        materials.push({ id: defMat, name: 'マテリアル', color: '#cccccc', metal: 0, rough: 0.5, emit: '#000000', emitStr: 1, opacity: 1, blend: 'opaque', side: 'double', normalStr: 1, tex: { base: null, rough: null, normal: null, emit: null }, tile: [1, 1], off: [0, 0], rot: 0 });
      }
      return defMat;
    }
    function readMaterial(mv) {
      const key = addrOf(mv);
      if (matByOld.has(key)) return matByOld.get(key);
      const m = { id: materials.length + 1, name: mv.idName() || 'Material', color: linToHex(mv.n('r', 0.8), mv.n('g', 0.8), mv.n('b', 0.8)), metal: clamp(mv.n('metallic', 0), 0, 1), rough: clamp(mv.n('roughness', 0.5), 0, 1), emit: '#000000', emitStr: 1, opacity: 1, blend: 'opaque', side: 'double', normalStr: 1, tex: { base: null, rough: null, normal: null, emit: null }, tile: [1, 1], off: [0, 0], rot: 0 };
      try {
        const tree = mv.p('nodetree') ? B.view(mv.p('nodetree')) : null;
        if (tree && mv.n('use_nodes', 1)) {
          const nodes = tree.list('nodes');
          const links = tree.list('links').map((l) => ({ from: l.p('fromnode'), to: l.p('tonode'), fs: l.p('fromsock'), ts: l.p('tosock') }));
          const bsdf = nodes.find((n) => n.s('idname') === 'ShaderNodeBsdfPrincipled');
          if (bsdf) {
            const socks = new Map();
            for (const s of bsdf.list('inputs')) socks.set(s.s('name'), s);
            const val = (name) => {
              const s = socks.get(name);
              const dv = s && s.p('default_value') ? B.view(s.p('default_value')) : null;
              return dv ? dv.a('value') : null;
            };
            const src = (name) => {
              const s = socks.get(name);
              if (!s) return null;
              const l = links.find((x) => x.ts === addrOf(s));
              return l ? B.view(l.from) : null;
            };
            const texOf = (node) => (node && node.s('idname') === 'ShaderNodeTexImage' && node.p('id') ? imageOf(B.view(node.p('id'))) : null);
            // 画像テクスチャとの間に色のノード(ミックス・色相/彩度・ガンマ・明るさ/コントラストなど)が挟まっていても、さかのぼって見つける
            const PASS = ['ShaderNodeMix', 'ShaderNodeMixRGB', 'ShaderNodeHueSaturation', 'ShaderNodeGamma', 'ShaderNodeBrightContrast', 'ShaderNodeInvert', 'ShaderNodeRGBCurve', 'ShaderNodeValToRGB', 'ShaderNodeSeparateColor', 'ShaderNodeSeparateRGB'];
            const findTex = (node, depth) => {
              if (!node || depth > 8) return null;
              const idn = node.s('idname');
              if (idn === 'ShaderNodeTexImage') return node;
              if (!PASS.includes(idn)) return null;
              for (const sk of node.list('inputs')) {
                const l = links.find((x) => x.ts === addrOf(sk));
                const r = l ? findTex(B.view(l.from), depth + 1) : null;
                if (r) return r;
              }
              return null;
            };
            // ミックス(乗算)の、つながっていない側の色 = 画像にかける色
            const tintOf = (node) => {
              if (!node) return null;
              const idn = node.s('idname');
              if (idn !== 'ShaderNodeMix' && idn !== 'ShaderNodeMixRGB') return null;
              let blend = 0;
              if (idn === 'ShaderNodeMix') {
                const sb = node.p('storage') ? B.bytesOf(node.p('storage')) : null;
                if (!sb || sb[0] !== 2) return null; // 色のミックスだけ
                blend = sb[4];
              } else blend = node.n('custom1', 0);
              if (blend !== 2) return null; // 乗算だけ
              const cols = node.list('inputs').filter((sk) => {
                const dv = sk.p('default_value') ? B.view(sk.p('default_value')) : null;
                const a4 = dv && dv.a('value');
                return a4 && a4.length === 4 && (idn === 'ShaderNodeMixRGB' || ['A', 'B'].includes(sk.s('name')));
              });
              const free = cols.filter((sk) => !links.some((x) => x.ts === addrOf(sk)));
              const sk = free[free.length - 1];
              if (!sk || cols.length - free.length < 1) return null;
              const c = B.view(sk.p('default_value')).a('value');
              return c;
            }
            const bc = val('Base Color');
            if (bc) m.color = linToHex(bc[0], bc[1], bc[2]);
            const me2 = val('Metallic');
            if (me2) m.metal = clamp(me2[0], 0, 1);
            const ro = val('Roughness');
            if (ro) m.rough = clamp(ro[0], 0, 1);
            const al = val('Alpha');
            if (al && al[0] < 1) {
              m.opacity = clamp(al[0], 0, 1);
              m.blend = 'blend';
            }
            const ec = val('Emission Color') || val('Emission');
            const es = val('Emission Strength');
            if (ec) m.emit = linToHex(ec[0], ec[1], ec[2]);
            if (es && es[0] > 0) m.emitStr = es[0];
            else if (es) m.emit = '#000000';
            const baseNode = src('Base Color');
            const baseTex = findTex(baseNode, 0);
            m.tex.base = texOf(baseTex);
            if (baseTex && baseNode !== baseTex) {
              const tint = tintOf(baseNode);
              if (tint) m.color = linToHex(tint[0], tint[1], tint[2]);
            }
            m.tex.rough = texOf(findTex(src('Roughness'), 0));
            m.tex.emit = texOf(findTex(src('Emission Color') || src('Emission'), 0));
            const nn = src('Normal');
            if (nn && nn.s('idname') === 'ShaderNodeNormalMap') {
              const cs = new Map();
              for (const s of nn.list('inputs')) cs.set(s.s('name'), s);
              const cl = cs.get('Color') ? links.find((x) => x.ts === addrOf(cs.get('Color'))) : null;
              m.tex.normal = texOf(cl ? B.view(cl.from) : null);
              const st = cs.get('Strength') && cs.get('Strength').p('default_value') ? B.view(cs.get('Strength').p('default_value')) : null;
              if (st && st.a('value')) m.normalStr = st.a('value')[0];
            }
            if (src('Metallic')) warn.add('メタリックにつながったテクスチャは読み込まれません(数値だけ使います)');
          } else if (nodes.length) warn.add('マテリアル「' + m.name + '」はプリンシプルBSDF以外のノードなので、ビューポートの色で読み込みました');
        }
      } catch (e) {
        warn.add('マテリアル「' + m.name + '」のノードを読めませんでした(ビューポートの色で読み込みました)');
      }
      materials.push(m);
      matByOld.set(key, m.id);
      return m.id;
    }

    // ---- オブジェクトの集め方: 現在のシーン(集合)に入っているもの。シーンが見つからなければ全部 ----
    const obViews = [];
    const seenOb = new Set();
    const addOb = (v) => {
      if (!v || seenOb.has(addrOf(v))) return;
      seenOb.add(addrOf(v));
      obViews.push(v);
    };
    try {
      const gb = B.all('GLOB')[0];
      const cur = gb ? new SView(B, gb.off, B.structs[gb.sdna], gb).p('curscene') : 0;
      const scs = B.all('SC');
      const sb = scs.find((b) => b.old === cur) || scs[0];
      if (sb) {
        const sc = new SView(B, sb.off, B.structs[sb.sdna], sb);
        const visited = new Set();
        const addColl = (c) => {
          if (!c || visited.has(addrOf(c))) return;
          visited.add(addrOf(c));
          for (const co of c.list('gobject')) addOb(co.ref('ob'));
          for (const ch of c.list('children')) addColl(ch.ref('collection'));
        };
        if (sc.p('master_collection')) addColl(B.view(sc.p('master_collection')));
        for (const b of sc.list('base')) addOb(b.ref('object'));
      }
    } catch (e) {
      /* シーンをたどれなければ全部のオブジェクトを使う */
    }
    if (!obViews.length) {
      for (const b of B.all('OB')) addOb(new SView(B, b.off, B.structs[b.sdna], b));
      if (obViews.length) warn.add('シーン情報が見つからないため、ファイル内のすべてのオブジェクトを読み込みました');
    }
    // 親は、シーンに入っていなくても必ず含める(階層を保つ)
    for (let i = 0; i < obViews.length; i++) {
      const par = obViews[i].ref('parent');
      if (par) addOb(par);
    }
    const idOfOb = new Map();
    obViews.forEach((v, i) => idOfOb.set(addrOf(v), i + 1));
    const meshCache = new Map();
    const objects = [];
    const ignoredTypes = {};
    const armInfo = new Map(); // アーマチュアのオブジェクト(アドレス) → { id, byName }
    const skinJobs = []; // メッシュ → アーマチュアの結び付け(あとでまとめて)
    let modWarn = 0, deltaWarn = 0, parTypeWarn = 0, skinWarn = 0;
    for (const ob of obViews) {
      const name = ob.idName() || 'Object';
      const type = ob.n('type', 0);
      const loc = ob.a('loc', 3) || [0, 0, 0];
      const sca = ob.a('scale', 3) || ob.a('size', 3) || [1, 1, 1];
      const rm = ob.n('rotmode', 1);
      let q;
      if (rm === 0) {
        const w = ob.a('quat', 4) || [1, 0, 0, 0];
        q = qnorm([w[1], w[2], w[3], w[0]]);
      } else if (rm < 0) q = qaxis(ob.a('rotAxis', 3) || [0, 1, 0], ob.n('rotAngle', 0));
      else q = eulerToQuat(ob.a('rot', 3) || [0, 0, 0], rm);
      const dl = ob.a('dloc', 3);
      if (dl && (dl[0] || dl[1] || dl[2])) deltaWarn++;
      const pi = ob.a('parentinv', 16);
      const o = { id: idOfOb.get(addrOf(ob)), name, type: 'mesh', kind: 'mesh', parent: null, parentInv: null, t: cV(loc), q: cQ(q), s: [sca[0], sca[2], sca[1]], visible: true, slots: [], mods: [], mesh: null, x: {} };
      const par = ob.ref('parent');
      if (par) {
        o.parent = idOfOb.get(addrOf(par)) || null;
        if (![0, 4].includes(ob.n('partype', 0) & 15)) parTypeWarn++;
        if (pi && !M4.isIdent(pi, 1e-7)) {
          const m = M4.mul(C_M, M4.mul(pi, CI_M));
          o.parentInv = m;
        }
      }
      const data = ob.p('data') ? B.view(ob.p('data')) : null;
      // モディファイア: アーマチュア(スキン)は結び付けとして読み込む。それ以外は読み込まない
      let armMod = null;
      for (const mv of ob.list('modifiers')) {
        if (mv.has('deformflag') && mv.has('defgrp_name')) {
          if (!armMod) armMod = mv;
        } else modWarn++;
      }
      try {
        if (type === 1 && data) {
          const key = addrOf(data);
          if (!meshCache.has(key)) {
            const mm = readBlendMesh(B, data, warn, name);
            let mats = [];
            const tc = data.n('totcol', 0);
            const mp = data.p('mat') ? B.bytesOf(data.p('mat')) : null;
            if (mp && tc) {
              const f = B.find(data.p('mat'));
              for (let i = 0; i < tc; i++) mats.push(f.abs + (i + 1) * B.ptr <= B.u.length ? B.ptrAt(f.abs + i * B.ptr) : 0);
            }
            meshCache.set(key, mm ? { mm, mats } : null);
          }
          const mc = meshCache.get(key);
          if (mc) {
            // オブジェクト側のスロット(リンク先がオブジェクトのもの)を優先
            const slotPtrs = mc.mats.slice();
            const otc = ob.n('totcol', 0);
            if (otc && ob.p('mat') && ob.p('matbits')) {
              const f = B.find(ob.p('mat')), bits = B.bytesOf(ob.p('matbits'));
              for (let i = 0; i < Math.min(otc, slotPtrs.length) && f && bits; i++) if (bits[i]) slotPtrs[i] = B.ptrAt(f.abs + i * B.ptr);
            }
            const slotIds = slotPtrs.map((pp) => {
              const mv = pp ? B.view(pp) : null;
              return mv ? readMaterial(mv) : null;
            });
            const nSlot = Math.max(1, slotIds.length);
            o.slots = slotIds.map((x) => x || defaultMatId());
            if (mc.mm.dw && mc.mm.groups.length) skinJobs.push({ o, mm: mc.mm, arm: armMod && armMod.ref('object') ? addrOf(armMod.ref('object')) : par ? addrOf(par) : 0 });
            o.mesh = { v: mc.mm.v.map((p) => p.slice()), f: mc.mm.f.map((f) => f.slice()), sm: mc.mm.sm.map((s, i) => mkSm(s, clamp(mc.mm.mats[i] | 0, 0, nSlot - 1))), uv: mc.mm.uv ? mc.mm.uv.map((u) => u.map((p) => p.slice())) : null, seam: [] };
          }
        } else if (type === 25 && data) {
          const ra = readBlendArmature(B, data, ob, warn, name);
          o.type = o.kind = 'armature';
          o.x.rig = ra.rig;
          armInfo.set(addrOf(ob), { id: o.id, byName: ra.byName });
        } else if (type === 11 && data) {
          o.type = o.kind = 'camera';
          const pr = data.n('type', 0);
          const cam = { proj: pr === 1 ? 'ortho' : 'persp', lens: clamp(data.n('lens', 50), 1, 5000), sensor: clamp(data.n('sensor_x', 36), 1, 200), near: data.n('clip_start', 0.1), far: data.n('clip_end', 1000), ortho: data.n('ortho_scale', 6), shiftX: data.n('shiftx', 0), shiftY: data.n('shifty', 0) };
          if (pr === 2) warn.add('パノラマカメラは透視カメラとして読み込みました');
          o.x.cam = cam;
          o.q = qmul(o.q, K_Q);
        } else if (type === 10 && data) {
          o.type = o.kind = 'light';
          const lt = data.n('type', 0);
          const kind = { 0: 'point', 1: 'sun', 2: 'spot', 4: 'area' }[lt] || 'point';
          const li = { kind, color: linToHex(data.n('r', 1), data.n('g', 1), data.n('b', 1)), energy: Math.max(0, data.n('energy', 10)) };
          if (kind === 'spot') li.spot = { size: clamp(rd((data.n('spotsize', Math.PI / 4) * 180) / Math.PI, 1e3), 1, 170), blend: clamp(data.n('spotblend', 0.15), 0, 1) };
          if (kind === 'point') li.radius = Math.max(0, data.n('radius', data.n('area_size', 0.1)));
          o.x.light = li;
          o.q = qmul(o.q, K_Q);
        } else if (type !== 0 && type !== 1) {
          const nm = { 2: 'カーブ', 3: 'サーフェス', 4: 'テキスト', 5: 'メタボール', 12: 'スピーカー', 22: 'ラティス', 25: 'アーマチュア', 26: 'グリースペンシル', 27: 'ヘアカーブ', 28: 'ポイントクラウド', 29: 'ボリューム', 13: 'ライトプローブ' }[type] || 'その他(type ' + type + ')';
          ignoredTypes[nm] = (ignoredTypes[nm] || 0) + 1;
        }
      } catch (e) {
        warn.add('オブジェクト「' + name + '」を読み込めませんでした(' + e.message + ')');
      }
      objects.push(o);
    }
    // スキン: 頂点グループ名 = ボーン名 で、ボーンへの重みにする。アーマチュアのモディファイアを付ける
    for (const j of skinJobs) {
      const ai = armInfo.get(j.arm);
      if (!ai) continue;
      const vg = {};
      let used = 0;
      j.mm.dw.forEach((ws, vi) => {
        if (!ws) return;
        // 同じボーンに複数のグループが当たる場合は足す。影響の大きい8つまで残し、合計を1にそろえる
        // (Blender のアーマチュア変形は、重みの合計で割って必ず100%ボーンに追従させる。合計が1未満でも、残りは元の位置に混ざらない)
        const acc = new Map();
        for (const [gi, w] of ws) {
          const bid = ai.byName.get(j.mm.groups[gi]);
          if (bid != null) acc.set(bid, (acc.get(bid) || 0) + w);
        }
        const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 8);
        const sum = top.reduce((t, x) => t + x[1], 0);
        if (!(sum > 1e-9)) return;
        for (const [bid, w] of top) if (w / sum > 1e-4) (vg[bid] || (vg[bid] = [])).push([vi, rd(w / sum, 1e5)]);
        used++;
      });
      if (!used) continue;
      j.o.x.rig = { vg, lock: {} };
      j.o.mods.push({ type: 'armature', on: true, p: { arm: ai.id } });
      skinWarn++;
    }
    const ign = Object.entries(ignoredTypes);
    if (ign.length) warn.add('次のオブジェクトは形が読み込まれません(位置だけの空として入ります): ' + ign.map(([k, v]) => k + ' ' + v + '個').join('、'));
    if (skinWarn) warn.add('スキン(アーマチュア変形)を ' + skinWarn + ' 個のメッシュに読み込みました(1頂点あたり影響の大きいボーン8つまで・合計を1にそろえました)');
    if (modWarn) warn.add('モディファイアは読み込まれません(' + modWarn + ' 個のオブジェクトに付いています。適用前の形で入ります)');
    if (deltaWarn) warn.add('デルタ変換(位置のずれ)は読み込まれません');
    if (parTypeWarn) warn.add('ボーン・頂点への親子付けはオブジェクトの親子付けとして読み込みました');
    const scene = { format: 'EditorS-3D', version: 1, units: 'm', up: 'Y', objects, materials, images: sceneImages, selection: { sel: [], active: null } };
    const tris = objects.reduce((n, o) => n + (o.mesh ? o.mesh.f.length : 0), 0);
    return { scene, warnings: warn, stats: { objects: objects.length, materials: materials.length, images: sceneImages.length, faces: tris, blender: B.verStr } };
  }

  // 圧縮を解いてから読む(gzip・zstd)
  async function blendReadAny(bytes, opts) {
    let u = bytes;
    let comp = null;
    if (u[0] === 0x1f && u[1] === 0x8b) {
      comp = 'gzip';
      u = await gunzip(u);
    } else if (u.length > 4 && u[0] === 0x28 && u[1] === 0xb5 && u[2] === 0x2f && u[3] === 0xfd) {
      comp = 'zstd';
      u = ZSTD(u);
    }
    const r = blendRead(u, null, opts);
    r.stats.compression = comp;
    return r;
  }

  /* ============================ 6. .blend 書き出し ============================ */
  /* ※ 実機の Blender では未検証です(この環境に Blender がないため)。
     方式: Blender のファイルは「自分の構造定義(SDNA)を中に持つ」ので、必要なものだけを定義した最小の SDNA で
           Object・Mesh・Material・Camera・Light のブロックを書く(Blender は名前でメンバーを対応づけて読むため、定義にない項目はゼロ・既定になる)。
     ・シーン(Scene)は書かない: Blender が開くときに空のシーンを作る。オブジェクトは「ファイル → アペンド → (このファイル) → Object」で取り込む
     ・Blender 4.2 の Mesh の持ち方(CustomData の position / .corner_vert / .edge_verts … と face_offset_indices)で書く。別名のメンバー(totvert と verts_num など)は両方書く
     ・書けないもの: テクスチャ・ノード・モディファイア・ボーン・アニメーション */
  const DNA = (() => {
    const prim = { char: 1, uchar: 1, short: 2, ushort: 2, int: 4, uint: 4, float: 4, double: 8, int64_t: 8, uint64_t: 8, void: 0 };
    const defs = new Map(); // name → { members:[{type,name,raw,ptr,count,off,size}], size, align }
    const order = [];
    function def(name, specs) {
      const members = [];
      let off = 0, maxAl = 1, padN = 0;
      const place = (type, raw, ptr, count, size, al) => {
        if (off % al) {
          const k = al - (off % al);
          members.push({ type: 'char', name: '_pad' + padN, raw: '_pad' + padN++ + '[' + k + ']', ptr: false, count: k, off, size: k });
          off += k;
        }
        members.push({ type, name: raw.replace(/^\**/, '').replace(/\[.*$/, ''), raw, ptr, count, off, size });
        off += size;
        maxAl = Math.max(maxAl, al);
      };
      for (const sp of specs) {
        const m = /^(\w+)\s+(\**)(\w+)((?:\[\d+\])*)$/.exec(sp);
        if (!m) throw Error('bad spec ' + sp);
        const type = m[1], ptr = m[2].length > 0, raw = m[2] + m[3] + m[4];
        const count = [...m[4].matchAll(/\[(\d+)\]/g)].reduce((a, x) => a * +x[1], 1);
        let tsz, al;
        if (ptr) {
          tsz = 8;
          al = 8;
        } else if (prim[type] != null) {
          tsz = prim[type];
          al = Math.max(1, Math.min(8, tsz));
        } else if (defs.has(type)) {
          tsz = defs.get(type).size;
          al = defs.get(type).align;
        } else throw Error('unknown type ' + type);
        place(type, raw, ptr, count, tsz * count, al);
      }
      const A = Math.max(maxAl, 4);
      if (off % A || off % 8) {
        const k = (off % 8 ? 8 - (off % 8) : 0) + 0;
        if (k) {
          members.push({ type: 'char', name: '_pad' + padN, raw: '_pad' + padN++ + '[' + k + ']', ptr: false, count: k, off, size: k });
          off += k;
        }
      }
      defs.set(name, { name, members, size: off, align: Math.max(maxAl, 4) });
      order.push(name);
    }
    // ---- 構造の定義(メンバーの名前は Blender 4.2 のものに合わせる) ----
    def('ID', ['void *next', 'void *prev', 'ID *newid', 'Library *lib', 'AssetMetaData *asset_data', 'char name[66]', 'short flag', 'int tag', 'int us', 'int icon_id', 'uint recalc', 'uint recalc_up_to_undo_push', 'uint recalc_after_undo_push', 'uint session_uid', 'IDProperty *properties', 'void *override_library', 'ID *orig_id', 'void *py_instance', 'void *library_weak_reference']);
    def('CustomDataLayer', ['int type', 'int offset', 'int flag', 'int active', 'int active_rnd', 'int active_clone', 'int active_mask', 'int uid', 'char name[68]', 'char _pad2[4]', 'void *data', 'void *sharing_info']);
    def('CustomData', ['CustomDataLayer *layers', 'int typemap[53]', 'char _pad0[4]', 'int totlayer', 'int maxlayer', 'int totsize', 'void *pool', 'void *external']);
    def('Mesh', ['ID id', 'CustomData vdata', 'CustomData edata', 'CustomData ldata', 'CustomData pdata', 'CustomData vert_data', 'CustomData edge_data', 'CustomData loop_data', 'CustomData corner_data', 'CustomData face_data', 'int *face_offset_indices', 'int *poly_offset_indices', 'Material **mat', 'int totvert', 'int totedge', 'int totpoly', 'int totloop', 'int verts_num', 'int edges_num', 'int faces_num', 'int corners_num', 'short totcol', 'short flag', 'float smoothresh', 'float texspace_size[3]', 'float texspace_location[3]']);
    def('Object', ['ID id', 'short type', 'short partype', 'int par1', 'int par2', 'int par3', 'char parsubstr[64]', 'Object *parent', 'void *data', 'float loc[3]', 'float dloc[3]', 'float scale[3]', 'float dscale[3]', 'float rot[3]', 'float drot[3]', 'float quat[4]', 'float dquat[4]', 'float rotAxis[3]', 'float drotAxis[3]', 'float rotAngle', 'float drotAngle', 'float parentinv[4][4]', 'float object_to_world[4][4]', 'float obmat[4][4]', 'short rotmode', 'short trackflag', 'short upflag', 'short visibility_flag', 'char dt', 'char dtx', 'char empty_drawtype', 'char _padx', 'float empty_drawsize', 'float color[4]', 'float instance_faces_scale', 'int totcol']);
    def('Material', ['ID id', 'float r', 'float g', 'float b', 'float a', 'float specr', 'float specg', 'float specb', 'float spec', 'float roughness', 'float metallic', 'float alpha_threshold', 'char use_nodes', 'bNodeTree *nodetree']);
    def('Camera', ['ID id', 'char type', 'char dtx', 'short flag', 'float passepartalpha', 'float clip_start', 'float clip_end', 'float lens', 'float ortho_scale', 'float drawsize', 'float sensor_x', 'float sensor_y', 'float shiftx', 'float shifty', 'char sensor_fit']);
    def('Light', ['ID id', 'short type', 'short flag', 'int mode', 'float r', 'float g', 'float b', 'float energy', 'float spotsize', 'float spotblend', 'float clipsta', 'float clipend', 'float att_dist', 'float area_size', 'float area_sizey', 'float area_sizez', 'float radius', 'float sun_angle']);
    def('FileGlobal', ['short subversion', 'short minversion', 'short minsubversion', 'char _pad[2]', 'int fileflags', 'int globalf', 'char filepath[1024]']);
    return { prim, defs, order, def };
  })();

  function dnaBytes() {
    // 型の表: 基本型 + 構造体 + 参照される未定義の型名(ポインターの型名)
    const types = [], tlen = [];
    const tIdx = new Map();
    const addType = (n, sz) => {
      if (!tIdx.has(n)) {
        tIdx.set(n, types.length);
        types.push(n);
        tlen.push(sz);
      }
      return tIdx.get(n);
    };
    for (const [n, s] of Object.entries(DNA.prim)) addType(n, s);
    for (const n of DNA.order) addType(n, DNA.defs.get(n).size);
    const names = [], nIdx = new Map();
    const addName = (n) => {
      if (!nIdx.has(n)) {
        nIdx.set(n, names.length);
        names.push(n);
      }
      return nIdx.get(n);
    };
    const strc = [];
    for (const n of DNA.order) {
      const d = DNA.defs.get(n);
      strc.push([tIdx.get(n), d.members.map((m) => [addType(m.type, DNA.prim[m.type] != null ? DNA.prim[m.type] : DNA.defs.has(m.type) ? DNA.defs.get(m.type).size : 0), addName(m.raw)])]);
    }
    const out = [];
    const w32 = (v) => out.push(Uint8Array.of(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255));
    const w16 = (v) => out.push(Uint8Array.of(v & 255, (v >> 8) & 255));
    let len = 0;
    const push = (u) => {
      out.push(u);
      len += u.length;
    };
    const tag = (s) => push(TE.encode(s));
    const i32 = (v) => push(Uint8Array.of(v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >> 24) & 255));
    const i16 = (v) => push(Uint8Array.of(v & 255, (v >> 8) & 255));
    const align = () => {
      const k = (4 - (len % 4)) % 4;
      if (k) push(new Uint8Array(k));
    };
    void w32; void w16;
    out.length = 0;
    tag('SDNA');
    tag('NAME');
    i32(names.length);
    for (const n of names) push(TE.encode(n + '\0'));
    align();
    tag('TYPE');
    i32(types.length);
    for (const n of types) push(TE.encode(n + '\0'));
    align();
    tag('TLEN');
    for (const l of tlen) i16(l);
    align();
    tag('STRC');
    i32(strc.length);
    for (const [ti, ms] of strc) {
      i16(ti);
      i16(ms.length);
      for (const [t, n] of ms) {
        i16(t);
        i16(n);
      }
    }
    align();
    return { bytes: concat(out), structIndex: new Map(DNA.order.map((n, i) => [n, i])) };
  }

  // 構造体 1 つ分のバイト列を作る(values: メンバー名 → 数値・配列・文字列・ポインター値・入れ子の values)
  function packStruct(name, values) {
    const d = DNA.defs.get(name);
    const buf = new Uint8Array(d.size);
    const dv = new DataView(buf.buffer);
    const put = (st, base, vals) => {
      for (const m of st.members) {
        const v = vals[m.name];
        if (v === undefined) continue;
        const o = base + m.off;
        if (m.ptr) {
          dv.setBigUint64(o, BigInt(v), true);
        } else if (DNA.defs.has(m.type)) {
          put(DNA.defs.get(m.type), o, v);
        } else if (m.type === 'char' && typeof v === 'string') {
          const e = TE.encode(v);
          buf.set(e.subarray(0, m.count - 1), o);
        } else {
          const arr = Array.isArray(v) ? v.flat() : [v];
          const sz = DNA.prim[m.type];
          for (let i = 0; i < Math.min(arr.length, m.count); i++) {
            const x = arr[i], oo = o + i * sz;
            if (m.type === 'float') dv.setFloat32(oo, x, true);
            else if (m.type === 'double') dv.setFloat64(oo, x, true);
            else if (m.type === 'int' || m.type === 'int32_t') dv.setInt32(oo, x, true);
            else if (m.type === 'uint') dv.setUint32(oo, x >>> 0, true);
            else if (m.type === 'short') dv.setInt16(oo, x, true);
            else if (m.type === 'ushort') dv.setUint16(oo, x, true);
            else if (m.type === 'char') dv.setInt8(oo, x);
            else if (m.type === 'uchar') dv.setUint8(oo, x);
            else throw Error('pack ' + m.type);
          }
        }
      }
    };
    put(d, 0, values);
    return buf;
  }

  // 名前(最大 63 バイト、同じ種類の中で重複しない)
  function uniqueIdName(base, used) {
    const cut = (s) => {
      let b = TE.encode(s);
      while (b.length > 63) {
        s = s.slice(0, -1);
        b = TE.encode(s);
      }
      return s;
    };
    let n = cut(base || 'Object');
    let k = 0;
    const root = n;
    while (used.has(n)) n = cut(root.slice(0, 59)) + '.' + String(++k).padStart(3, '0');
    used.add(n);
    return n;
  }


  // ブロックの並び → ファイルのバイト列(旧形式の 24 バイトのブロックヘッダー)
  function assembleBlend(blocks, header) {
    const parts = [TE.encode(header)];
    for (const b of blocks.concat([{ code: 'ENDB', sdna: 0, nr: 0, bytes: new Uint8Array(0), addr: 0 }])) {
      const h = new Uint8Array(24);
      const dv = new DataView(h.buffer);
      for (let i = 0; i < 4; i++) h[i] = b.code.charCodeAt(i) || 0;
      const pad = (4 - (b.bytes.length % 4)) % 4; // ブロックの長さは 4 の倍数にそろえる(Blender の書き方に合わせる)
      dv.setInt32(4, b.bytes.length + pad, true);
      dv.setBigUint64(8, BigInt(b.addr), true);
      dv.setInt32(16, b.sdna, true);
      dv.setInt32(20, b.nr, true);
      parts.push(h, b.bytes);
      if (pad) parts.push(new Uint8Array(pad));
    }
    return concat(parts);
  }

  function blendWrite(scene, opts) {
    opts = opts || {};
    const warn = warnList();
    const objs = (scene.objects || []).filter((o) => opts.includeHidden || o.visible !== false);
    const mats = new Map((scene.materials || []).map((m) => [m.id, m]));
    const dna = dnaBytes();
    const blocks = [];
    let addrN = 0;
    const newAddr = () => 0x20000000 + ++addrN * 0x1000;
    const block = (code, sname, nr, bytes, addr) => {
      blocks.push({ code, sdna: sname ? dna.structIndex.get(sname) : 0, nr: nr || 1, bytes, addr: addr || newAddr() });
      return blocks[blocks.length - 1].addr;
    };
    const FAKE = 512; // LIB_FAKEUSER(読み込み後に消されないように)
    const idv = (prefix, name) => ({ name: prefix + name, flag: FAKE, us: 1 });
    const usedNames = { OB: new Set(), ME: new Set(), MA: new Set(), CA: new Set(), LA: new Set() };

    // ---- マテリアル(使われているものだけ) ----
    const matAddr = new Map();
    const matBlockAt = [];
    const needMat = new Set();
    for (const o of objs) if (o.mesh && o.mesh.f && o.mesh.f.length) for (const id of o.slots || []) needMat.add(id);
    // ブロックのアドレスは先に決める(DATA は ID の直後に並べる必要がある)
    const objAddr = new Map();
    for (const o of objs) objAddr.set(o.id, newAddr());
    for (const id of needMat) {
      const m = mats.get(id);
      if (!m) continue;
      const addr = newAddr();
      matAddr.set(id, addr);
      const c = hexToLin(m.color);
      const mname = uniqueIdName(m.name || 'Material', usedNames.MA);
      matBlockAt.push({ addr, vals: { id: idv('MA', mname), r: c[0], g: c[1], b: c[2], a: m.blend === 'blend' ? clamp(num(m.opacity, 1), 0, 1) : 1, specr: 1, specg: 1, specb: 1, spec: 0.5, roughness: clamp(num(m.rough, 0.5), 0, 1), metallic: clamp(num(m.metal, 0), 0, 1), alpha_threshold: 0.5, use_nodes: 0 } });
      const t = m.tex || {};
      if (t.base != null || t.rough != null || t.normal != null || t.emit != null) warn.add('テクスチャ・ノードは .blend に書き出されません(色・金属度・粗さだけ)。テクスチャが必要なときは .glb を使ってください');
      if (m.blend && m.blend !== 'opaque') warn.add('透明の設定(アルファ)は、ビューポートの色の不透明度だけ書き出されます');
    }
    const cd = (layers, count) => {
      // layers: [{type, name, bytes}] → CustomData の値(layers のアドレスは呼び出し側で割り当て)
      return layers;
    };
    void cd;
    // ---- メッシュとオブジェクト ----
    const meshBlocks = [];
    const dataAddr = new Map(); // オブジェクト id → data の ID アドレス
    for (const o of objs) {
      if (o.type === 'camera') {
        const c = (o.x && o.x.cam) || {};
        const nm = uniqueIdName(o.name, usedNames.CA);
        const a = newAddr();
        dataAddr.set(o.id, a);
        meshBlocks.push({ code: 'CA', sname: 'Camera', addr: a, vals: { id: idv('CA', nm), type: c.proj === 'ortho' ? 1 : 0, flag: 0, passepartalpha: 0.5, clip_start: num(c.near, 0.1), clip_end: num(c.far, 1000), lens: clamp(num(c.lens, 50), 1, 5000), ortho_scale: num(c.ortho, 6), drawsize: 1, sensor_x: clamp(num(c.sensor, 36), 1, 200), sensor_y: 24, shiftx: num(c.shiftX, 0), shifty: num(c.shiftY, 0), sensor_fit: 0 } });
      } else if (o.type === 'light') {
        const l = (o.x && o.x.light) || {};
        const nm = uniqueIdName(o.name, usedNames.LA);
        const a = newAddr();
        dataAddr.set(o.id, a);
        const col = hexToLin(l.color || '#ffffff');
        const kind = { point: 0, sun: 1, spot: 2, area: 4 }[l.kind || 'point'] || 0;
        meshBlocks.push({ code: 'LA', sname: 'Light', addr: a, vals: { id: idv('LA', nm), type: kind, flag: 0, mode: 0, r: col[0], g: col[1], b: col[2], energy: Math.max(0, num(l.energy, 500)), spotsize: (clamp(num(l.spot && l.spot.size, 45), 1, 170) * Math.PI) / 180, spotblend: clamp(num(l.spot && l.spot.blend, 0.15), 0, 1), clipsta: 0.05, clipend: 40, att_dist: 40, area_size: 0.25, area_sizey: 0.25, area_sizez: 0.25, radius: Math.max(0, num(l.radius, 0.1)), sun_angle: 0.00918 } });
      } else if (o.type === 'armature') {
        warn.add('アーマチュアは書き出されません(空のオブジェクトとして入ります)');
      } else if (o.mesh && o.mesh.f && o.mesh.f.length && o.mesh.v && o.mesh.v.length) {
        const nm = uniqueIdName(o.name, usedNames.ME);
        const a = newAddr();
        dataAddr.set(o.id, a);
        meshBlocks.push({ code: 'ME', sname: 'Mesh', addr: a, mesh: o.mesh, slots: o.slots || [], name: nm });
      }
    }
    // ---- ブロックを書く ----
    const hdr = TE.encode('BLENDER-v402');
    for (const mb of matBlockAt) block('MA', 'Material', 1, packStruct('Material', mb.vals), mb.addr);
    for (const mb of meshBlocks) {
      if (mb.code !== 'ME') {
        block(mb.code, mb.sname, 1, packStruct(mb.sname, mb.vals), mb.addr);
        continue;
      }
      const m = mb.mesh;
      const nv = m.v.length, nf = m.f.length;
      const sm = m.sm || m.f.map(() => 0);
      const offs = [0];
      const cverts = [], cedges = [];
      const edgeMap = new Map(), edges = [];
      m.f.forEach((f) => {
        for (let i = 0; i < f.length; i++) {
          const a = f[i], b = f[(i + 1) % f.length];
          const key = a < b ? a + '_' + b : b + '_' + a;
          let e = edgeMap.get(key);
          if (e === undefined) {
            e = edges.length;
            edgeMap.set(key, e);
            edges.push([a, b]);
          }
          cverts.push(a);
          cedges.push(e);
        }
        offs.push(cverts.length);
      });
      const nc = cverts.length;
      const f32 = (arr) => {
        const u = new Uint8Array(arr.length * 4);
        const dv = new DataView(u.buffer);
        arr.forEach((x, i) => dv.setFloat32(i * 4, x, true));
        return u;
      };
      const i32a = (arr) => {
        const u = new Uint8Array(arr.length * 4);
        const dv = new DataView(u.buffer);
        arr.forEach((x, i) => dv.setInt32(i * 4, x, true));
        return u;
      };
      const posB = [];
      for (const p of m.v) posB.push(...ciV(p));
      const vertL = [{ type: 48, name: 'position', bytes: f32(posB) }];
      const edgeL = [{ type: 46, name: '.edge_verts', bytes: i32a(edges.flat()) }];
      const cornL = [{ type: 11, name: '.corner_vert', bytes: i32a(cverts) }, { type: 11, name: '.corner_edge', bytes: i32a(cedges) }];
      if (m.uv && m.uv.length === nf) {
        const u = [];
        m.f.forEach((f, fi) => f.forEach((_, ci) => u.push(...((m.uv[fi] && m.uv[fi][ci]) || [0, 0]))));
        cornL.push({ type: 49, name: 'UVMap', bytes: f32(u) });
      }
      const faceL = [];
      if (m.f.some((_, i) => !(sm[i] & 1))) faceL.push({ type: 50, name: 'sharp_face', bytes: Uint8Array.from(m.f.map((_, i) => (sm[i] & 1 ? 0 : 1))) });
      const nSlot = mb.slots.length;
      if (nSlot > 1 || m.f.some((_, i) => slotOfSm(sm[i]) > 0)) faceL.push({ type: 11, name: 'material_index', bytes: i32a(m.f.map((_, i) => Math.min(slotOfSm(sm[i]), Math.max(0, nSlot - 1)))) });
      // CustomData ごとに: 層の配列ブロック・各層のデータブロックのアドレスを割り当てる
      const lists = { v: vertL, e: edgeL, l: cornL, p: faceL };
      const lay = {};
      for (const k of Object.keys(lists)) lay[k] = { addr: lists[k].length ? newAddr() : 0, data: lists[k].map(() => newAddr()) };
      const cdVal = (k) => ({ layers: lay[k].addr, totlayer: lists[k].length, maxlayer: lists[k].length });
      const offAddr = newAddr();
      const matArr = newAddr();
      const vals = { id: idv('ME', mb.name), vdata: cdVal('v'), vert_data: cdVal('v'), edata: cdVal('e'), edge_data: cdVal('e'), ldata: cdVal('l'), loop_data: cdVal('l'), corner_data: cdVal('l'), pdata: cdVal('p'), face_data: cdVal('p'), face_offset_indices: offAddr, poly_offset_indices: offAddr, mat: nSlot ? matArr : 0, totvert: nv, totedge: edges.length, totpoly: nf, totloop: nc, verts_num: nv, edges_num: edges.length, faces_num: nf, corners_num: nc, totcol: nSlot, flag: 0, smoothresh: (30 * Math.PI) / 180, texspace_size: [1, 1, 1] };
      block('ME', 'Mesh', 1, packStruct('Mesh', vals), mb.addr);
      // この Mesh に続く DATA ブロック(ID の直後に置く)
      for (const k of ['v', 'e', 'l', 'p']) {
        const L = lists[k];
        if (!L.length) continue;
        const arr = new Uint8Array(DNA.defs.get('CustomDataLayer').size * L.length);
        L.forEach((ly, i) => arr.set(packStruct('CustomDataLayer', { type: ly.type, name: ly.name, data: lay[k].data[i] }), i * DNA.defs.get('CustomDataLayer').size));
        block('DATA', 'CustomDataLayer', L.length, arr, lay[k].addr);
        L.forEach((ly, i) => block('DATA', null, 1, ly.bytes, lay[k].data[i]));
      }
      block('DATA', null, 1, i32a(offs), offAddr);
      if (nSlot) {
        const pa = new Uint8Array(8 * nSlot);
        const dv = new DataView(pa.buffer);
        mb.slots.forEach((id, i) => dv.setBigUint64(i * 8, BigInt(matAddr.get(id) || 0), true));
        block('DATA', null, 1, pa, matArr);
      }
    }
    // オブジェクト
    const byId = new Map(objs.map((o) => [o.id, o]));
    for (const o of objs) {
      const isCam = o.type === 'camera', isLight = o.type === 'light';
      let q = o.q || [0, 0, 0, 1];
      if (isCam || isLight) q = qmul(q, K_QI);
      const qb = ciQ(qnorm(q));
      const t = ciV(o.t || [0, 0, 0]);
      const s = o.s || [1, 1, 1];
      const pinv = o.parentInv && byId.has(o.parent) ? M4.mul(CI_M, M4.mul(o.parentInv, C_M)) : M4.ident();
      const type = isCam ? 11 : isLight ? 10 : dataAddr.has(o.id) ? 1 : 0;
      const vals = {
        id: idv('OB', uniqueIdName(o.name, usedNames.OB)), type, partype: 0, loc: t, dloc: [0, 0, 0], scale: [s[0], s[2], s[1]], dscale: [1, 1, 1], rot: [0, 0, 0], drot: [0, 0, 0],
        quat: [qb[3], qb[0], qb[1], qb[2]], dquat: [1, 0, 0, 0], rotAxis: [0, 1, 0], drotAxis: [0, 1, 0], rotAngle: 0, drotAngle: 0, parentinv: pinv, object_to_world: M4.ident(), obmat: M4.ident(),
        rotmode: 0, trackflag: 1, upflag: 2, visibility_flag: 0, dt: 5, dtx: 0, empty_drawtype: 1, empty_drawsize: 1, color: [1, 1, 1, 1], instance_faces_scale: 1, totcol: 0,
        parent: byId.has(o.parent) ? objAddr.get(o.parent) : 0, data: dataAddr.get(o.id) || 0,
      };
      block('OB', 'Object', 1, packStruct('Object', vals), objAddr.get(o.id));
    }
    const glob = packStruct('FileGlobal', { subversion: 0, minversion: 0, minsubversion: 0, fileflags: 0, globalf: 0 });
    block('GLOB', 'FileGlobal', 1, glob);
    block('DNA1', null, 1, dna.bytes);
    const bytes = assembleBlend(blocks, 'BLENDER-v402');
    if (opts.hasAnimation) warn.add('キーフレームアニメーションは書き出されません(未対応)');
    if (opts.hasModifiers) warn.add('モディファイアは適用した形で書き出しました');
    warn.add('この .blend は、実際の Blender での動作確認ができていません。開けない・形が違うときは .glb をお使いください');
    return { bytes, mime: 'application/x-blender', ext: 'blend', warnings: warn, stats: { objects: objs.length, meshes: meshBlocks.filter((m) => m.code === 'ME').length, materials: matBlockAt.length } };
  }

  /* ============================ 7. 画面(メニュー・ダイアログ・ドラッグ&ドロップ)と公開API ============================ */
  // 変換部分だけを使いたいとき用(テスト・他のモジュール): EditorS3DIO.gltfRead(bytes) など
  const CODEC = { gltfWrite, gltfRead, blendWrite, blendRead: blendReadAny, zstdDecode: ZSTD, gunzip, triangulate };
  global.EditorS3DIO = CODEC;
  const PT = global.PaintThree;
  if (!PT || !PT.ext || !PT.io) return;
  const ext = PT.ext;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const toast = (t, ms) => ext.ui.toast(t, ms);
  const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const MAX_BYTES = 400 * 1048576;

  function download(bytes, filename, mime) {
    const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 5000);
  }
  const safeName = (s) => String(s || 'scene').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/\.(glb|gltf|blend)$/i, '').slice(0, 80) || 'scene';
  const loadImgEl = (src) =>
    new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
    });
  const pngBytesOf = (cv) =>
    new Promise((res) =>
      cv.toBlob(async (b) => {
        res(b ? new Uint8Array(await b.arrayBuffer()) : null);
      }, 'image/png'),
    );
  function drawToCanvas(el) {
    const w = el.naturalWidth || el.width, h = el.naturalHeight || el.height;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    cv.getContext('2d').drawImage(el, 0, 0);
    return cv;
  }

  function showResult(title, lines, warnings, extra) {
    const w = [...(warnings || [])];
    ext.ui.dialog({
      title,
      width: 560,
      body: `${lines.map((l) => `<div>${esc(l)}</div>`).join('')}${extra || ''}${w.length ? `<h3>お知らせ(${w.length})</h3><ul style="margin:4px 0 0 18px;padding:0">${w.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`,
      buttons: [{ label: '閉じる', primary: true }],
    });
  }

  /* ---- 読み込み ---- */
  async function resolveDerived(scene) {
    for (const im of scene.images || []) {
      if (!im.derive) continue;
      try {
        const el = await loadImgEl(im.src);
        if (!el) throw Error('decode');
        const cv = drawToCanvas(el);
        const c = cv.getContext('2d');
        const d = c.getImageData(0, 0, cv.width, cv.height);
        for (let i = 0; i < d.data.length; i += 4) {
          const g = d.data[i + 1]; // glTF の粗さは緑チャンネル
          d.data[i] = d.data[i + 1] = d.data[i + 2] = g;
          d.data[i + 3] = 255;
        }
        c.putImageData(d, 0, 0);
        im.src = cv.toDataURL('image/png');
      } catch (e) {
        /* 取り出せなければ元の画像のまま */
      }
      delete im.derive;
    }
  }
  async function parseFiles(files) {
    const main = files.find((f) => /\.(glb|gltf|blend)$/i.test(f.name)) || files.find((f) => /\.(blend1|blend@)$/i.test(f.name));
    if (!main) throw IOError('.glb / .gltf / .blend のファイルを選んでください(.obj・.fbx などには対応していません)');
    if (main.size > MAX_BYTES) throw IOError('ファイルが大きすぎます(' + fmtSize(main.size) + ')。400 MB までです');
    const bytes = new Uint8Array(await main.arrayBuffer());
    const aspect = (() => {
      const r = ext.sceneData && ext.sceneData.render;
      return r && r.w > 0 && r.h > 0 ? r.w / r.h : 16 / 9;
    })();
    const isBlend = /\.blend/i.test(main.name) || (bytes[0] === 0x42 && bytes[1] === 0x4c && bytes[2] === 0x45 && bytes[3] === 0x4e) || (bytes[0] === 0x1f && bytes[1] === 0x8b) || (bytes[0] === 0x28 && bytes[1] === 0xb5);
    let res, kind;
    if (isBlend) {
      kind = 'blend';
      res = await blendReadAny(bytes, { aspect });
    } else {
      kind = 'gltf';
      const aux = new Map();
      for (const f of files) if (f !== main && f.size < MAX_BYTES) aux.set(f.name.toLowerCase(), new Uint8Array(await f.arrayBuffer()));
      res = gltfRead(bytes, {
        aspect,
        resolve: (uri) => {
          let n = uri;
          try {
            n = decodeURIComponent(uri);
          } catch (e) {
            /* そのまま */
          }
          return aux.get(n.split('/').pop().toLowerCase()) || null;
        },
      });
    }
    await resolveDerived(res.scene);
    return { res, kind, name: main.name, size: main.size };
  }
  async function importFiles(fileList, o) {
    o = o || {};
    if (!ext.isReady()) return toast('3Dエディターの準備ができてから読み込んでください');
    if (ext.mode.current() !== 'object') return toast('オブジェクトモードにしてから読み込んでください(Tab キーで編集モードを出ます)');
    const files = [...fileList];
    let parsed;
    try {
      toast('読み込み中… ' + (files[0] ? files[0].name : ''), 20000);
      parsed = await parseFiles(files);
    } catch (e) {
      toast('読み込めませんでした');
      return showResult('読み込めませんでした', [e.message || String(e)], []);
    }
    const { res, kind, name, size } = parsed;
    const S = res.scene;
    if (!S.objects.length) return showResult('読み込めるものがありませんでした', [name + ': 読み込めるオブジェクトがありません'], res.warnings);
    const lines = [`${name}(${fmtSize(size)}${res.stats.blender ? '、Blender ' + res.stats.blender + (res.stats.compression ? '・' + res.stats.compression + '圧縮' : '') : ''})`, `オブジェクト ${res.stats.objects} 個・マテリアル ${res.stats.materials} 個・画像 ${res.stats.images} 枚・面 ${res.stats.triangles != null ? res.stats.triangles : res.stats.faces}`];
    const heavy = (res.stats.triangles != null ? res.stats.triangles : res.stats.faces) > 300000;
    const doImport = (append) => {
      return ext.core
        .importScene(S, { append, label: '読み込み: ' + name })
        .then((r) => {
          toast(name + ' を読み込みました(' + r.ids.length + ' 個)', 4000);
          if (res.warnings.length) showResult('読み込みました', [name + ': ' + r.ids.length + ' 個のオブジェクトを読み込みました'], res.warnings);
          return r;
        })
        .catch((e) => {
          toast('読み込めませんでした');
          showResult('読み込めませんでした', [e.message || String(e)], res.warnings);
        });
    };
    if (o.silent) return doImport(o.append !== false);
    const hasObjs = ext.objects.list().length > 0;
    ext.ui.dialog({
      title: 'ファイルを読み込む',
      width: 560,
      body: `${lines.map((l) => `<div>${esc(l)}</div>`).join('')}${heavy ? '<div style="color:#ffb74d">面の数がとても多いので、重くなることがあります</div>' : ''}
        ${hasObjs ? `<label style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" data-k="append" checked> 今のシーンに追加する(外すと、今のシーンを消して置き換える)</label>` : ''}
        ${res.warnings.length ? `<h3>お知らせ(${res.warnings.length})</h3><ul style="margin:4px 0 0 18px;padding:0">${[...res.warnings].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`,
      buttons: [
        {
          label: '読み込む',
          primary: true,
          act: ({ body }) => {
            const cb = body.querySelector('[data-k=append]');
            const append = cb ? cb.checked : true;
            if (!append && !confirm('今のシーンを消して置き換えます(元に戻す履歴も消えます)。よろしいですか?')) return false;
            doImport(append);
          },
        },
        { label: 'やめる' },
      ],
    });
    void kind;
  }
  function pickFiles() {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.multiple = true;
    inp.accept = '.glb,.gltf,.blend,.bin,.png,.jpg,.jpeg,.webp,application/octet-stream';
    inp.style.display = 'none';
    inp.onchange = () => {
      if (inp.files && inp.files.length) importFiles(inp.files);
      inp.remove();
    };
    document.body.appendChild(inp);
    inp.click();
  }

  /* ---- 書き出し ---- */
  async function buildExportScene(o) {
    const sc = ext.core.exportScene();
    const sel = new Set(ext.objects.selection().ids);
    let keep = null;
    if (o.scope === 'sel') {
      keep = new Set();
      for (const id of sel) {
        keep.add(id);
        for (const d of ext.parent.descendants(id)) keep.add(d);
      }
      if (!keep.size) throw IOError('選択しているオブジェクトがありません(範囲を「シーン全体」にするか、先に選んでください)');
    }
    let objs = sc.objects.filter((x) => (!keep || keep.has(x.id)) && (o.hidden || x.visible !== false));
    const have = new Set(objs.map((x) => x.id));
    for (const x of objs) {
      if (x.parent != null && !have.has(x.parent)) {
        // 親を書き出さないときは、ワールドの位置に直す(見た目の位置を保つ)
        const w = ext.parent.world(x.id);
        if (w) {
          x.t = w.t;
          x.q = w.q;
          x.s = w.s;
        }
        x.parent = null;
        x.parentInv = null;
      }
    }
    let anyMods = false;
    const extraWarnings = [];
    for (const x of objs) {
      const m = ext.core.mesh(x.id);
      if (!m) continue;
      // ボーンに結びつけたメッシュ(アーマチュアのモディファイア+重みあり)は、ポーズを付ける前の形と重みを書き出す(動きはボーンがつける)
      const armMod = o.skin && (x.mods || []).find((md) => md.type === 'armature' && md.on !== false && md.p && have.has(md.p.arm));
      const skinIt = !!(armMod && x.x && x.x.rig && x.x.rig.vg && Object.keys(x.x.rig.vg).length);
      const hasMods = (x.mods || []).some((md) => md.on !== false && !(skinIt && md.type === 'armature'));
      if (skinIt && hasMods && o.mods) extraWarnings.push('「' + x.name + '」はボーンつきのため、アーマチュア以外のモディファイアは適用せずに書き出しました');
      const src = o.mods && hasMods && !skinIt && m.dm ? m.dm : m.em;
      if (o.mods && hasMods && !skinIt) anyMods = true;
      if (src && src.v && src.v.length) {
        const hasUV = !!src.uv && src.uv.length === src.f.length;
        x.mesh = { v: src.v.map((p) => p.slice()), f: src.f.map((f) => f.slice()), sm: src.sm.slice(), uv: hasUV ? src.uv.map((u) => (u ? u.map((p) => p.slice()) : null)) : null, seam: [] };
      } else x.mesh = null;
    }
    objs = objs.filter((x) => x);
    const r = ext.sceneData && ext.sceneData.render;
    const anim = ext.sceneData && ext.sceneData.anim;
    return { scene: { ...sc, objects: objs }, extraWarnings, hasModifiers: anyMods, hasAnimation: !!(anim && Array.isArray(anim.actions) && anim.actions.length), aspect: r && r.w > 0 && r.h > 0 ? r.w / r.h : 16 / 9 };
  }
  // 使っているテクスチャ(通常のマテリアルも、ノードのマテリアルも)の画像を、PNG/JPEG/WebP のバイト列にする。
  // 粗さ・メタリックは、glTF の形(緑 = 粗さ・青 = メタリック)に1枚へまとめる
  async function prepareImages(sc, extraWarn) {
    const map = new Map();
    const need = new Set(); // 画像 id
    const mr = new Map(); // key → { r, m }
    const usedMat = new Set();
    for (const x of sc.objects) if (x.mesh) for (const id of x.slots || []) usedMat.add(id);
    const mats = new Map(sc.materials.map((m) => [m.id, m]));
    for (const id of usedMat) {
      const m0 = mats.get(id);
      if (!m0) continue;
      const { D } = matInfo(m0);
      for (const k of ['base', 'normal', 'emit']) if (D[k]) need.add(D[k].img);
      if (D.rough || D.metal) mr.set(mrKeyOf(D.rough, D.metal), { r: D.rough, m: D.metal });
    }
    for (const r of mr.values()) {
      if (r.r) need.add(r.r.img);
      if (r.m) need.add(r.m.img);
    }
    const imById = new Map(sc.images.map((im) => [im.id, im]));
    const cvs = new Map();
    async function canvasOf(id) {
      if (cvs.has(id)) return cvs.get(id);
      const im = imById.get(id) || (ext.image.get && ext.image.get(id));
      let el = im && (im.el || null);
      if (!el && im && im.src) el = await loadImgEl(im.src);
      const cv = el ? drawToCanvas(el) : null;
      cvs.set(id, cv);
      return cv;
    }
    for (const id of need) {
      const im = imById.get(id);
      if (!im) {
        extraWarn.push('マテリアルが使っている画像(番号 ' + id + ')が見つかりません');
        continue;
      }
      const p = im.src ? parseDataUrl(im.src) : null;
      if (p && /^image\/(png|jpeg|webp)$/.test(sniffImage(p.bytes) || p.mime)) {
        map.set(String(id), { mime: sniffImage(p.bytes) || p.mime, bytes: p.bytes });
        continue;
      }
      const cv = await canvasOf(id);
      if (!cv) {
        extraWarn.push('画像「' + (im.name || id) + '」の中身を取り出せなかったため、テクスチャを省きました');
        continue;
      }
      const b = await pngBytesOf(cv);
      if (b) map.set(String(id), { mime: 'image/png', bytes: b });
    }
    for (const [key, d] of mr) {
      const cr = d.r ? await canvasOf(d.r.img) : null, cm = d.m ? await canvasOf(d.m.img) : null;
      if ((d.r && !cr) || (d.m && !cm)) {
        extraWarn.push('粗さ・メタリックの画像を取り出せなかったため、そのテクスチャを省きました');
        continue;
      }
      const size = Math.max(cr ? Math.max(cr.width, cr.height) : 1, cm ? Math.max(cm.width, cm.height) : 1);
      const W = Math.min(4096, size), H = W;
      const px = (cv) => {
        if (!cv) return null;
        const t = document.createElement('canvas');
        t.width = W;
        t.height = H;
        const c = t.getContext('2d');
        c.drawImage(cv, 0, 0, W, H);
        return c.getImageData(0, 0, W, H).data;
      };
      const pr = px(cr), pm = px(cm);
      const chv = (data, i, ch) => (ch === 'r' ? data[i] : ch === 'g' ? data[i + 1] : ch === 'b' ? data[i + 2] : ch === 'alpha' ? data[i + 3] : Math.round(luma(data[i], data[i + 1], data[i + 2])));
      const out = document.createElement('canvas');
      out.width = W;
      out.height = H;
      const oc = out.getContext('2d');
      const od = oc.createImageData(W, H);
      for (let i = 0; i < od.data.length; i += 4) {
        od.data[i] = 255;
        od.data[i + 1] = pr ? chv(pr, i, d.r.ch) : 255;
        od.data[i + 2] = pm ? chv(pm, i, d.m.ch) : 255;
        od.data[i + 3] = 255;
      }
      oc.putImageData(od, 0, 0);
      const b = await pngBytesOf(out);
      if (b) map.set(key, { mime: 'image/png', bytes: b });
    }
    return map;
  }
  // アニメーションを、フレームごとに読み取る(エディターの再生と同じ計算なので、ベジェ・IK・コンストレイントもそのまま反映される)
  async function sampleAnimation(sc, skeletons, extraWarn, restPose) {
    const PTg = global.PaintThree, an = PTg && PTg.anim, rig = PTg && PTg.rig;
    const d = ext.sceneData && ext.sceneData.anim;
    const hasActs = !!(d && Array.isArray(d.actions) && d.actions.length);
    const objIds = sc.objects.map((x) => x.id);
    const snap = () => {
      const objs = {}, arms = {}, poses = {};
      for (const id of objIds) {
        const e = ext.core.entry(id);
        if (e && e.mesh) objs[id] = { t: e.mesh.position.toArray(), q: e.mesh.quaternion.toArray(), s: e.mesh.scale.toArray() };
      }
      for (const id of skeletons.keys()) {
        const sk = rig && rig.skeleton ? rig.skeleton(id) : null;
        if (!sk) continue;
        const o = {};
        for (const b of sk.bones) o[b.id] = b.pose;
        arms[id] = o;
        // .blend 用: ボーンのポーズ値そのもの(休め姿勢からの差。ローカルの移動・回転・拡大)
        const pz = {};
        for (const b of sk.bones) {
          const pp = rig && rig.pose ? rig.pose(id, b.id) : null;
          pz[b.id] = pp ? { t: (pp.t || [0, 0, 0]).slice(0, 3), q: (pp.q || [0, 0, 0, 1]).slice(0, 4), s: (pp.s || [1, 1, 1]).slice(0, 3) } : { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] };
        }
        poses[id] = pz;
      }
      return { objs, arms, poses };
    };
    if (hasActs && an && an.setFrame) {
      const f0 = an.frame(), r = an.range(), fps = an.fps() || 30;
      const a = r[0];
      let b = r[1];
      if (b - a + 1 > 1500) {
        b = a + 1499;
        extraWarn.push('アニメーションが長いため、最初の1500フレームだけ書き出しました');
      }
      const frames = [];
      try {
        for (let f = a; f <= b; f++) {
          an.setFrame(f);
          const sn = snap();
          frames.push({ t: (f - a) / fps, objs: sn.objs, arms: sn.arms, poses: sn.poses });
        }
      } finally {
        an.setFrame(f0);
      }
      return { clips: [{ name: 'アニメーション', frames, fps, f0: a }] };
    }
    if (skeletons.size && restPose) {
      // 休め姿勢で書き出すときは、ポーズをつけてあれば、そのポーズを1コマのアニメーションとして付ける
      const sn = snap();
      return { clips: [{ name: 'ポーズ', frames: [{ t: 0, objs: {}, arms: sn.arms }] }] };
    }
    return null;
  }
  async function exportFile(fmt, o) {
    o = Object.assign({ scope: 'all', mods: true, hidden: false, name: 'scene' }, o || {});
    if (!ext.isReady()) return toast('3Dエディターの準備ができてから書き出してください');
    if (ext.mode.current() !== 'object') return toast('オブジェクトモードにしてから書き出してください');
    try {
      toast('書き出し中…', 20000);
      const b = await buildExportScene(Object.assign({}, o, { skin: fmt !== 'blend' || !!global.EditorSBlendWriter }));
      let out;
      if (fmt === 'blend') {
        const BW = global.EditorSBlendWriter;
        if (BW) {
          // Blender 3.5 の形式で書く(テクスチャの画像・ボーン・重み・マテリアルのノード・キーフレームのアニメーションを含む)
          const extraWarnings = b.extraWarnings.slice();
          const images = await prepareImages(b.scene, extraWarnings);
          const skeletons = new Map();
          const PTb = global.PaintThree;
          for (const x of b.scene.objects) if (x.type === 'armature' && PTb && PTb.rig && PTb.rig.skeleton) { const sk = PTb.rig.skeleton(x.id); if (sk && sk.bones.length) skeletons.set(x.id, sk); }
          let animation = null;
          if (b.hasAnimation && o.anim !== false) {
            const sa = await sampleAnimation(b.scene, skeletons, extraWarnings, false);
            const clip = sa && sa.clips && sa.clips[0];
            if (clip && clip.frames && clip.frames.length > 1) animation = { frames: clip.frames, fps: clip.fps || 30, f0: clip.f0 || 1 };
            for (const id of skeletons.keys()) {
              const e = ext.core.entry(id), rg = e && e.x && e.x.rig;
              if (rg && ((rg.ik && rg.ik.length) || (rg.cons && rg.cons.length))) extraWarnings.push('IK・コンストレイントは .blend では再現されません(ボーンのポーズ値だけが入ります。IK・コンストレイントで動かしている部分は、動きがずれることがあります)');
            }
          }
          const w = await BW.write(b.scene, { includeHidden: true, images, animation }, { ciV, ciQ, hexToLin, clamp, num, warnList, uniqueIdName, slotOfSm, matInfo, norm3, qnorm, qmul, qaxis, qrot, K_QI, M4, CI_M, C_M, parseDataUrl, sniffImage });
          extraWarnings.forEach((x) => w.warnings.add(x));
          if (b.hasModifiers) w.warnings.add('アーマチュア以外のモディファイアは、適用した形で書き出しました');
          if (animation) w.warnings.add('アニメーションは、フレームごとの値を直線のキーで書き出しました(1フレームに1つのキー。直線に並ぶキーは間引いています)。Blender では「アクション」として入り、フレームレートは取り込み先のシーンの設定(' + animation.fps + ' fps で作ったアニメーション)に合わせてください');
          else if (b.hasAnimation) w.warnings.add('アニメーションは書き出していません(書き出しの設定でアニメーションを切っているか、動きが読み取れませんでした)');
          w.warnings.add('Blender では「ファイル → アペンド → (この .blend) → Collection → EditorS」で取り込めます。実際の Blender での動作確認はしていません');
          out = { bytes: w.bytes, mime: 'application/x-blender', ext: 'blend', warnings: w.warnings, stats: w.stats };
        } else out = blendWrite(b.scene, { includeHidden: true, hasModifiers: b.hasModifiers, hasAnimation: b.hasAnimation });
      } else {
        const extraWarnings = b.extraWarnings.slice();
        const images = await prepareImages(b.scene, extraWarnings);
        const skeletons = new Map();
        const PTg = global.PaintThree;
        for (const x of b.scene.objects) if (x.type === 'armature' && PTg && PTg.rig && PTg.rig.skeleton) { const sk = PTg.rig.skeleton(x.id); if (sk && sk.bones.length) skeletons.set(x.id, sk); }
        const animation = o.anim === false ? null : await sampleAnimation(b.scene, skeletons, extraWarnings, !!o.restPose);
        out = gltfWrite(b.scene, { format: fmt, includeHidden: true, aspect: b.aspect, images, skeletons, animation, extraWarnings, restPose: !!o.restPose, hasModifiers: b.hasModifiers, hasAnimation: b.hasAnimation });
      }
      const file = safeName(o.name) + '.' + out.ext;
      download(out.bytes, file, out.mime);
      toast(file + ' を書き出しました(' + fmtSize(out.bytes.length) + ')', 5000);
      const st = out.stats;
      const lines = [file + '(' + fmtSize(out.bytes.length) + ')を書き出しました', fmt === 'blend' ? `オブジェクト ${st.objects} 個・メッシュ ${st.meshes} 個・マテリアル ${st.materials} 個` + (st.actions ? `・アクション ${st.actions} 個(キー ${st.keys} 個)` : '') : `ノード ${st.nodes} 個・メッシュ ${st.meshes} 個・三角形 ${st.triangles}・マテリアル ${st.materials} 個・画像 ${st.images} 枚・ボーン ${st.bones} 本・アニメーション ${st.animations} 個`];
      showResult('書き出しました', lines, out.warnings, fmt === 'blend' ? '<div style="margin-top:8px">Blender で使うには: 「ファイル → アペンド」でこの .blend を選び、「Collection」の中の「EditorS」を取り込みます(オブジェクト・ボーン・マテリアル・画像がまとめて入ります)。ファイルを直接開くと空のシーンになります。</div>' : '');
      return out;
    } catch (e) {
      console.error('3D export failed:', e);
      toast('書き出せませんでした');
      showResult('書き出せませんでした', [e.message || String(e)], []);
      return null;
    }
  }
  function exportDialog(fmt) {
    const label = { glb: 'glTF バイナリ(.glb)', gltf: 'glTF(.gltf・1ファイル)', blend: 'Blender(.blend)' }[fmt];
    const hasSel = ext.objects.selection().ids.length > 0;
    ext.ui.dialog({
      title: '書き出し: ' + label,
      width: 520,
      body: `<div style="display:grid;gap:8px">
        <label style="display:flex;gap:8px;align-items:center">ファイル名 <input data-k="name" type="text" value="scene" style="flex:1;min-width:0;min-height:34px;padding:0 8px;border:1px solid #ffffff33;border-radius:6px;background:#222;color:#fff"></label>
        <div>範囲:
          <label style="margin-left:8px"><input type="radio" name="ioscope" value="all" ${hasSel ? '' : 'checked'}> シーン全体</label>
          <label style="margin-left:8px"><input type="radio" name="ioscope" value="sel" ${hasSel ? 'checked' : ''}> 選択中(子も含む)</label></div>
        <label><input type="checkbox" data-k="mods" checked> モディファイアを適用した形で書き出す</label>
        <label><input type="checkbox" data-k="hidden"> 非表示のオブジェクトも含める</label>
        <label><input type="checkbox" data-k="anim" checked> アニメーション(オブジェクトの動き・ボーン)を含める</label>
        ${fmt === 'blend' ? '' : '<label><input type="checkbox" data-k="pose" checked> いまのポーズを付けた形で書き出す(外すと休め姿勢で書き出し、ポーズは別のアニメーションにします)</label>'}
        <div style="font-size:12px;opacity:.8">${fmt === 'blend' ? 'メッシュ・UV(テクスチャのタイル・ずらし・回転を含む)・なめらか/平ら・マテリアル(色・金属度・粗さ・発光・透明・画像テクスチャ)・位置/回転/拡大・親子・ボーン(重み・ポーズ)・カメラ・ライトと、オブジェクト・ボーンのキーフレームのアニメーションを書き出します。<b>実機の Blender では未確認です</b>(うまく開けないときは .glb をお使いください)。' : 'メッシュ・UV・法線・マテリアル(色・金属度・粗さ・発光・透明・テクスチャ。ノードの画像テクスチャも)・親子・カメラ・ライトに加えて、ボーン(スキン・重み)と、オブジェクト・ボーンのアニメーションを書き出します。'}</div>
      </div>`,
      buttons: [
        {
          label: '書き出す',
          primary: true,
          act: ({ body }) => {
            const g = (k) => body.querySelector('[data-k=' + k + ']');
            const sc = body.querySelector('input[name=ioscope]:checked');
            exportFile(fmt, { name: g('name').value, scope: sc ? sc.value : 'all', mods: g('mods').checked, hidden: g('hidden').checked, anim: g('anim') ? g('anim').checked : false, restPose: g('pose') ? !g('pose').checked : false });
          },
        },
        { label: 'やめる' },
      ],
    });
  }
  function infoDialog() {
    ext.ui.dialog({
      title: 'ファイル形式の対応状況',
      width: 640,
      body: `<table><tr><th></th><th>.glb / .gltf</th><th>.blend</th></tr>
        <tr><td>読み込み</td><td>メッシュ・UV・マテリアル(PBR)・テクスチャ・階層・カメラ・ライト。Draco/Meshopt 圧縮は不可。スキン(ボーン・重み・いまのポーズ)も読み込まれます。アニメーションは読み込まれません</td><td>メッシュ・UV・なめらか/平ら・マテリアルスロット・プリンシプルBSDF(色/金属/粗さ/発光/ベースカラー・粗さ・発光・ノーマルの画像)・親子・カメラ・ライト。gzip/zstd 圧縮の .blend も可。<b>パックされた画像だけ</b>(外部画像は不可)。アーマチュア(ボーン・重み・ポーズ)も読み込まれます。アーマチュア以外のモディファイア・カーブ・アニメーションは読み込まれません</td></tr>
        <tr><td>書き出し</td><td>メッシュ・UV・法線・マテリアル・テクスチャ(ノードの画像テクスチャも)・階層・カメラ・ライト・ボーン(スキン・重み)・オブジェクトとボーンのアニメーション。ノイズなど手続き的なノードは、ベイクして画像にすると書き出せます</td><td>メッシュ・UV・マテリアル(色/金属/粗さ)・階層・カメラ・ライト。<b>実機の Blender での確認が取れていません</b>。テクスチャ・ノード・ボーン・アニメーションは書き出されません</td></tr></table>
        <div style="margin-top:8px;font-size:12px;opacity:.85">座標は Blender の Z-up と自動で変換します(.glb は Y-up のまま)。単位はメートル。</div>`,
      buttons: [{ label: '閉じる', primary: true }],
    });
  }

  /* ---- メニュー・ヘルプ・ドロップ ---- */
  ext.ui.menu.create('file', {
    label: 'ファイル',
    items: () => {
      const rdy = ext.isReady();
      return [
        { label: '読み込み(.glb / .gltf / .blend)…', act: () => pickFiles(), disabled: !rdy },
        { sep: 1 },
        { label: '書き出し: glTF バイナリ(.glb)…', act: () => exportDialog('glb'), disabled: !rdy },
        { label: '書き出し: glTF(.gltf・1ファイル)…', act: () => exportDialog('gltf'), disabled: !rdy },
        { label: '書き出し: Blender(.blend)…', act: () => exportDialog('blend'), disabled: !rdy },
        { sep: 1 },
        { label: 'ファイル形式の対応状況…', act: () => infoDialog() },
      ];
    },
  });
  ext.help.section('ファイルの読み込み・書き出し', [
    ['読み込み', 'メニュー「ファイル → 読み込み」で .glb / .gltf / .blend を選びます。画面へのドラッグ&ドロップでも読み込めます。.gltf は、同じフォルダーの .bin や画像もいっしょに選んでください'],
    ['書き出し', '「ファイル → 書き出し」で .glb(おすすめ)・.gltf(1ファイル)・.blend を選びます。範囲(シーン全体/選択)とモディファイアを適用するかを選べます。.glb / .gltf には、テクスチャ画像(通常のマテリアルもノードの画像テクスチャも)・ボーン(重みつきのメッシュ)・アニメーション(オブジェクトの動きとボーン)が入ります。.blend には、テクスチャ画像(タイル・ずらし・回転は UV に反映)・ボーン・重み・ポーズ・キーフレームのアニメーション(オブジェクトの動きとボーン。「アクション」として入ります)が入ります(Blender 3.5 の形式。「ファイル → アペンド」で取り込みます)'],
    ['Blender との行き来', 'Blender へは .glb(Blender の「ファイル → インポート → glTF」)か、.blend(「ファイル → アペンド」。Blender 3.5 の形式で、メッシュ・ボーン・重み・ポーズ・マテリアル・画像が入ります。実際の Blender での確認はまだです)で渡せます。Blender から持ってくるときは .blend をそのまま読み込めます(画像は「全てをパック」しておく)'],
    ['座標と単位', 'Blender(Z-up)とは自動で変換します。単位はメートルです'],
  ]);
  ext.onReady(() => {
    let tries = 0;
    const hook = () => {
      const root = document.getElementById('three-editor');
      if (!root) {
        if (tries++ < 40) setTimeout(hook, 500);
        return;
      }
      if (root.dataset.ioDrop) return;
      root.dataset.ioDrop = '1';
      root.addEventListener('drop', (e) => {
        const fl = e.dataTransfer && e.dataTransfer.files;
        if (fl && fl.length && [...fl].some((f) => /\.(glb|gltf|blend)$/i.test(f.name))) importFiles(fl);
      });
    };
    hook();
  });

  Object.assign(PT.io, { importFiles, exportFile, pickFiles, codec: CODEC, formats: { import: ['glb', 'gltf', 'blend'], export: ['glb', 'gltf', 'blend'] } });
})(typeof window !== 'undefined' ? window : globalThis);
