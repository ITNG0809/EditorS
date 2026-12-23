/* ============================================================================
 * blend-writer.js — 3D エディターの .blend 書き出し(Blender 3.5 の形式)
 *
 *  ・実際の Blender 3.5 の .blend から取り出した構造定義(SDNA)と、各構造の既定値のひな形(blend35-data.js)を使って書く。
 *    メンバーの名前・並び・大きさが本物と同じなので、Blender 3.5 以降(3.6 / 4.x を含む)が読み込める形になる。
 *  ・メッシュ(UV・面ごとのなめらか・マテリアルスロット・頂点グループ=ボーンの重み)・オブジェクトの親子・
 *    アーマチュア(ボーン・ポーズ)とアーマチュアのモディファイア・マテリアル(プリンシプルBSDFのノード+画像テクスチャ)・
 *    パックした画像・カメラ・ライトを書く。まとめて「アペンド」で取り込めるように、コレクションに入れる。
 *  ・キーフレームのアニメーション(オブジェクトの移動・回転・拡大、ボーンのポーズ)は、フレームごとに読み取った値を Action(FCurve)にして、オブジェクトにひもづける。
 *  ・テクスチャのタイル・ずらし・回転は、UV に焼き込む(three.js の変換式と同じ)。
 *  ・Scene は書かない(Blender は開くと空のシーンを作る)。「ファイル → アペンド → (このファイル) → Collection → EditorS」で取り込む。
 *
 *  公開: window.EditorSBlendWriter.write(scene, opts, helpers) → Promise<{ bytes, warnings, stats }>
 * ========================================================================== */
(function (g) {
  'use strict';
  const D = g.EditorSBlend35Data;
  if (!D) return;
  const TE = new TextEncoder();
  const dec64 = (s) => {
    const b = atob(s), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  };
  async function gunzip(u8) {
    const ds = new DecompressionStream('gzip');
    const st = new Blob([u8]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(st).arrayBuffer());
  }

  /* ---------------- 構造定義(SDNA)の解析 ---------------- */
  const PRIM = { char: 1, uchar: 1, short: 2, ushort: 2, int: 4, uint: 4, float: 4, double: 8, int64_t: 8, uint64_t: 8, void: 0 };
  function parseDNA(d) {
    const dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
    const str = (o) => {
      let e = o;
      while (d[e]) e++;
      return [new TextDecoder().decode(d.subarray(o, e)), e + 1];
    };
    let o = 8;
    const tag = (t) => {
      if (new TextDecoder().decode(d.subarray(o, o + 4)) !== t) throw Error('SDNA: ' + t);
      o += 4;
    };
    let n = dv.getInt32(o, true);
    o += 4;
    const names = [];
    for (let i = 0; i < n; i++) {
      const [s, e] = str(o);
      names.push(s);
      o = e;
    }
    o = (o + 3) & ~3;
    tag('TYPE');
    n = dv.getInt32(o, true);
    o += 4;
    const types = [];
    for (let i = 0; i < n; i++) {
      const [s, e] = str(o);
      types.push(s);
      o = e;
    }
    o = (o + 3) & ~3;
    tag('TLEN');
    const tlen = [];
    for (let i = 0; i < types.length; i++) {
      tlen.push(dv.getUint16(o, true));
      o += 2;
    }
    o = (o + 3) & ~3;
    tag('STRC');
    n = dv.getInt32(o, true);
    o += 4;
    const structs = new Map();
    for (let i = 0; i < n; i++) {
      const t = dv.getUint16(o, true), nf = dv.getUint16(o + 2, true);
      o += 4;
      const members = [], byName = new Map();
      let off = 0;
      for (let k = 0; k < nf; k++) {
        const ft = dv.getUint16(o, true), fn = dv.getUint16(o + 2, true);
        o += 4;
        const raw = names[fn];
        const ptr = raw[0] === '*' || raw.startsWith('(*');
        const name = raw.replace(/^\(?\**/, '').replace(/[)[(].*$/, '');
        let dims = 1;
        for (const m of raw.matchAll(/\[(\d+)\]/g)) dims *= +m[1];
        const size = ptr ? 8 * dims : tlen[ft] * dims;
        const mem = { name, type: types[ft], ptr: ptr || raw.startsWith('(*'), dims, off, size };
        members.push(mem);
        byName.set(name, mem);
        off += size;
      }
      structs.set(types[t], { idx: i, members, byName, size: off });
    }
    return { structs, bytes: d };
  }
  let LAY = null;
  async function layout() {
    if (!LAY) LAY = parseDNA(await gunzip(dec64(D.dna)));
    return LAY;
  }

  /* ---------------- 構造体の読み書き(メンバー名で) ---------------- */
  function locate(sname, path) {
    let st = LAY.structs.get(sname);
    if (!st) throw Error('構造体がありません: ' + sname);
    const parts = path.split('.');
    let off = 0, m = null;
    for (let i = 0; i < parts.length; i++) {
      m = st.byName.get(parts[i]);
      if (!m) throw Error('メンバーがありません: ' + sname + '.' + path);
      off += m.off;
      if (i < parts.length - 1) st = LAY.structs.get(m.type);
    }
    return { off, m };
  }
  const has = (sname, path) => {
    try {
      locate(sname, path);
      return true;
    } catch (e) {
      return false;
    }
  };
  function put(buf, sname, path, val) {
    const { off, m } = locate(sname, path);
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    if (m.ptr) {
      dv.setBigUint64(off, BigInt(val || 0), true);
      return;
    }
    const t = m.type;
    if (t === 'char') {
      if (m.dims > 1 && typeof val === 'string') {
        buf.fill(0, off, off + m.dims);
        buf.set(TE.encode(val).subarray(0, m.dims - 1), off);
      } else if (Array.isArray(val)) val.forEach((x, i) => (buf[off + i] = x & 255));
      else buf[off] = val & 255;
      return;
    }
    const sz = PRIM[t];
    if (!sz) throw Error('型が書けません: ' + t + ' (' + sname + '.' + path + ')');
    const arr = Array.isArray(val) ? val : [val];
    for (let i = 0; i < arr.length && i < m.dims; i++) {
      const v = +arr[i] || 0, p = off + i * sz;
      if (t === 'float') dv.setFloat32(p, v, true);
      else if (t === 'double') dv.setFloat64(p, v, true);
      else if (t === 'short') dv.setInt16(p, v, true);
      else if (t === 'ushort') dv.setUint16(p, v & 0xffff, true);
      else if (t === 'int') dv.setInt32(p, v | 0, true);
      else if (t === 'uint') dv.setUint32(p, v >>> 0, true);
      else if (t === 'uchar') dv.setUint8(p, v & 255);
      else if (t === 'uint64_t') dv.setBigUint64(p, BigInt(Math.trunc(v)), true);
      else if (t === 'int64_t') dv.setBigInt64(p, BigInt(Math.trunc(v)), true);
      else throw Error('型が書けません: ' + t);
    }
  }
  const putOpt = (buf, sname, path, val) => {
    if (has(sname, path)) put(buf, sname, path, val);
  };
  function getStr(buf, sname, path) {
    const { off, m } = locate(sname, path);
    let e = off;
    while (e < off + m.dims && buf[e]) e++;
    return new TextDecoder().decode(buf.subarray(off, e));
  }
  const blank = (sname) => new Uint8Array(LAY.structs.get(sname).size);
  const SN = { Object1: 'Object', Object25: 'Object', Object11: 'Object', Object10: 'Object' };
  const tplCache = new Map();
  function tpl(key) {
    if (!tplCache.has(key)) tplCache.set(key, dec64(D.tpl[key]));
    return tplCache.get(key).slice();
  }
  const sOf = (key) => SN[key] || key;

  /* ---------------- ブロックの並び → バイト列 ---------------- */
  function assemble(blocks, dnaBytes) {
    const parts = [TE.encode('BLENDER-v305')];
    const all = blocks.concat([{ code: 'DNA1', sdna: 0, nr: 1, bytes: dnaBytes, old: 0 }, { code: 'ENDB', sdna: 0, nr: 0, bytes: new Uint8Array(0), old: 0 }]);
    for (const b of all) {
      const h = new Uint8Array(24), dv = new DataView(h.buffer);
      for (let i = 0; i < 4; i++) h[i] = b.code.charCodeAt(i) || 0;
      dv.setInt32(4, b.bytes.length, true);
      dv.setBigUint64(8, BigInt(b.old || 0), true);
      dv.setInt32(16, b.sdna || 0, true);
      dv.setInt32(20, b.nr, true);
      parts.push(h, b.bytes);
    }
    let n = 0;
    for (const p of parts) n += p.length;
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) {
      out.set(p, o);
      o += p.length;
    }
    return out;
  }

  /* ---------------- ボーンの数学(Blender の vec_roll_to_mat3 と同じ) ---------------- */
  const v3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]);
      return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
    },
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  };
  // 3x3 は列の配列 [x軸, y軸, z軸]
  function vecRollToMat3(nor, roll) {
    const x = nor[0], y = nor[1], z = nor[2];
    const SAFE = 6.1e-3, CRIT = 2.5e-4, T2 = CRIT * CRIT;
    let theta = 1 + y;
    const thetaAlt = x * x + z * z;
    let c0, c2;
    if (theta > SAFE || (theta > CRIT && thetaAlt > T2)) {
      if (theta <= SAFE) theta = thetaAlt / (1 - y);
      c0 = [1 - (x * x) / theta, -x, (-x * z) / theta];
      c2 = [(-x * z) / theta, -z, 1 - (z * z) / theta];
    } else {
      c0 = [-1, 0, 0];
      c2 = [0, 0, 1];
      nor = [0, -1, 0];
    }
    const base = [c0, [nor[0], nor[1], nor[2]], c2];
    if (!roll) return base;
    // ノーマル軸まわりに roll だけ回す(Rodrigues)
    const n = v3.norm(nor), c = Math.cos(roll), s = Math.sin(roll);
    const rot = (v) => {
      const d = v3.dot(n, v), cr = v3.cross(n, v);
      return [v[0] * c + cr[0] * s + n[0] * d * (1 - c), v[1] * c + cr[1] * s + n[1] * d * (1 - c), v[2] * c + cr[2] * s + n[2] * d * (1 - c)];
    };
    return base.map(rot);
  }
  function mat3ToRoll(M) {
    const V = vecRollToMat3(M[1], 0);
    return Math.atan2(v3.dot(V[0], M[2]), v3.dot(V[2], M[2]));
  }
  const flat3 = (M) => [M[0][0], M[0][1], M[0][2], M[1][0], M[1][1], M[1][2], M[2][0], M[2][1], M[2][2]];
  const mulT = (P, v) => [v3.dot(P[0], v), v3.dot(P[1], v), v3.dot(P[2], v)]; // P^T v (P は直交)
  const mat3mulT = (P, M) => M.map((col) => mulT(P, col)); // P^T M

  /* ============================== 書き出し本体 ============================== */
  async function write(scene, opts, H) {
    await layout();
    opts = opts || {};
    const { ciV, ciQ, hexToLin, clamp, num } = H;
    const warn = H.warnList();
    const objs = (scene.objects || []).filter((o) => opts.includeHidden || o.visible !== false);
    const byId = new Map(objs.map((o) => [o.id, o]));
    const mats = new Map((scene.materials || []).map((m) => [m.id, m]));
    const imgs = new Map((scene.images || []).map((i) => [i.id, i]));
    const stats = { objects: 0, meshes: 0, materials: 0, images: 0, bones: 0, actions: 0, fcurves: 0, keys: 0 };
    const out = []; // 最終のブロックの並び(ID の直後に、その DATA を置く)
    let addrN = 0;
    const newAddr = () => 0x5a1000000000 + ++addrN * 0x300;
    let K = null; // いま書いている ID の DATA ブロック置き場
    const dat = (sname, nr, bytes) => {
      const a = newAddr();
      K.push({ code: 'DATA', sdna: sname ? LAY.structs.get(sname).idx : 0, nr, bytes, old: a });
      return a;
    };
    const group = (code, sname, bytes, addr, kids) => {
      out.push({ code, sdna: LAY.structs.get(sname).idx, nr: 1, bytes, old: addr });
      for (const k of kids) out.push(k);
    };
    const used = { OB: new Set(), ME: new Set(), MA: new Set(), IM: new Set(), AR: new Set(), CA: new Set(), LA: new Set(), GR: new Set(), AC: new Set() };
    const FAKE = 512;
    const idInit = (buf, sname, prefix, name, extra) => {
      put(buf, sname, 'id.name', prefix + name);
      put(buf, sname, 'id.us', 1);
      put(buf, sname, 'id.flag', extra != null ? extra : FAKE);
      for (const f of ['id.tag', 'id.icon_id', 'id.recalc', 'id.recalc_up_to_undo_push', 'id.recalc_after_undo_push', 'id.session_uuid']) putOpt(buf, sname, f, 0);
    };
    const lblist = (buf, sname, path, first, last) => {
      put(buf, sname, path + '.first', first);
      put(buf, sname, path + '.last', last);
    };
    // 連結リストのブロックを書く(next/prev をつなぐ)。items: [{addr, bytes}] の bytes に next/prev を書き込む
    const chain = (sname, items) => {
      items.forEach((it, i) => {
        const buf = it.bytes || it.b;
        put(buf, sname, 'next', items[i + 1] ? items[i + 1].addr : 0);
        put(buf, sname, 'prev', items[i - 1] ? items[i - 1].addr : 0);
      });
    };

    /* ---------- 画像 ---------- */
    const imgAddr = new Map(); // 画像 id → IM のアドレス
    const imgUse = new Map(); // 画像 id → 'color' | 'data'
    const imgBytes = (id) => {
      const k = String(id);
      if (opts.images && opts.images.has(k)) return opts.images.get(k);
      const im = imgs.get(id);
      if (im && im.src && H.parseDataUrl) {
        const p = H.parseDataUrl(im.src);
        if (p) return { mime: H.sniffImage(p.bytes) || p.mime, bytes: p.bytes };
      }
      return null;
    };

    /* ---------- マテリアル(プリンシプルBSDF のノード + 画像テクスチャ) ---------- */
    const matAddr = new Map();
    const matInfoOf = new Map();
    const needMat = new Set();
    for (const o of objs) if (o.mesh && o.mesh.f && o.mesh.f.length) for (const id of o.slots || []) needMat.add(id);
    for (const id of needMat) {
      if (!mats.has(id)) continue;
      matInfoOf.set(id, H.matInfo(mats.get(id)));
      matAddr.set(id, newAddr());
    }
    // 使う画像を先に決める(色 or データ)
    for (const [, info] of matInfoOf) {
      for (const k of ['base', 'emit']) if (info.D[k]) imgUse.set(info.D[k].img, 'color');
      for (const k of ['normal', 'rough', 'metal']) if (info.D[k] && imgUse.get(info.D[k].img) !== 'color') imgUse.set(info.D[k].img, 'data');
    }
    const imgOrder = [];
    for (const id of imgUse.keys()) {
      if (imgBytes(id)) {
        imgAddr.set(id, newAddr());
        imgOrder.push(id);
      } else warn.add('画像(番号 ' + id + ')の中身を取り出せなかったため、テクスチャを省きました');
    }
    for (const id of imgOrder) {
      const im = imgs.get(id) || {}, pb = imgBytes(id);
      K = [];
      const ext = /jpeg/.test(pb.mime) ? 'jpg' : /webp/.test(pb.mime) ? 'webp' : 'png';
      const base = String(im.name || 'image').replace(/\.[A-Za-z0-9]{2,4}$/, '').replace(/[\\/:*?"<>|]/g, '_');
      const nm = H.uniqueIdName(base + '.' + ext, used.IM);
      const b = tpl('Image');
      idInit(b, 'Image', 'IM', nm);
      put(b, 'Image', 'source', 1);
      put(b, 'Image', 'name', nm);
      put(b, 'Image', 'colorspace_settings.name', imgUse.get(id) === 'color' ? 'sRGB' : 'Non-Color');
      const pf = tpl('PackedFile');
      put(pf, 'PackedFile', 'size', pb.bytes.length);
      put(pf, 'PackedFile', 'seek', 0);
      put(pf, 'PackedFile', 'data', dat(null, 1, pb.bytes));
      put(b, 'Image', 'packedfile', dat('PackedFile', 1, pf));
      group('IM', 'Image', b, imgAddr.get(id), K);
      stats.images++;
    }

    // ノード1つ分の部品を作る
    function mkSockets(list) {
      return list.map((s) => ({ b: dec64(s.b), ds: s.ds, dv: s.dv ? dec64(s.dv) : null, addr: newAddr(), dvAddr: 0, link: 0 }));
    }
    const sockBy = (arr, ident) => arr.find((s) => getStr(s.b, 'bNodeSocket', 'identifier') === ident);
    function setDefault(sock, v) {
      if (!sock || !sock.dv) return;
      if (sock.ds === 'bNodeSocketValueRGBA') put(sock.dv, sock.ds, 'value', v);
      else put(sock.dv, sock.ds, 'value', v);
    }
    function cloneSock(pat, o) {
      const s = { b: dec64(pat.b), ds: pat.ds, dv: pat.dv ? dec64(pat.dv) : null, addr: newAddr(), dvAddr: 0, link: 0 };
      put(s.b, 'bNodeSocket', 'name', o.name);
      put(s.b, 'bNodeSocket', 'identifier', o.name);
      put(s.b, 'bNodeSocket', 'idname', o.idname);
      put(s.b, 'bNodeSocket', 'type', o.type);
      put(s.b, 'bNodeSocket', 'in_out', o.inOut);
      if (o.flag != null) put(s.b, 'bNodeSocket', 'flag', o.flag);
      if (o.limit != null) put(s.b, 'bNodeSocket', 'limit', o.limit);
      if (o.ds && o.dvTemplate) {
        s.ds = o.ds;
        s.dv = dec64(o.dvTemplate);
      }
      if (o.value != null) setDefault(s, o.value);
      return s;
    }

    for (const [id, info] of matInfoOf) {
      const { m, D: TX } = info;
      K = [];
      const addr = matAddr.get(id);
      const mname = H.uniqueIdName(m.name || 'Material', used.MA);
      const base = m.colorLin || hexToLin(m.color || '#b4b4b4');
      const opa = clamp(num(m.opacity, 1), 0, 1);
      const mb = tpl('Material');
      idInit(mb, 'Material', 'MA', mname);
      put(mb, 'Material', 'r', base[0]);
      put(mb, 'Material', 'g', base[1]);
      put(mb, 'Material', 'b', base[2]);
      put(mb, 'Material', 'a', m.blend === 'blend' ? opa : 1);
      put(mb, 'Material', 'metallic', clamp(num(m.metal, 0), 0, 1));
      put(mb, 'Material', 'roughness', clamp(num(m.rough, 0.5), 0, 1));
      put(mb, 'Material', 'use_nodes', 1);
      put(mb, 'Material', 'blend_method', m.blend === 'blend' ? 5 : m.blend === 'clip' ? 3 : 0);
      put(mb, 'Material', 'alpha_threshold', 0.5);

      // ---- ノードの木 ----
      const nodes = [], links = [];
      let ident = 0;
      const addNode = (idname, key, name, label, x, y, w, o) => {
        o = o || {};
        const nb = dec64(D.tpl.nodes[key || idname]);
        put(nb, 'bNode', 'name', name);
        put(nb, 'bNode', 'idname', idname);
        put(nb, 'bNode', 'label', label || '');
        put(nb, 'bNode', 'identifier', ++ident);
        put(nb, 'bNode', 'locx', x);
        put(nb, 'bNode', 'locy', y);
        put(nb, 'bNode', 'width', w);
        if (o.type != null) put(nb, 'bNode', 'type', o.type);
        const n = { b: nb, addr: newAddr(), ins: o.ins || mkSockets(D.tpl.socks[idname].in), outs: o.outs || mkSockets(D.tpl.socks[idname].out), storage: o.storage || null, idAddr: o.idAddr || 0 };
        nodes.push(n);
        return nodes.length - 1;
      };
      const link = (a, ao, b, bi) => links.push([a, ao, b, bi]);
      const PR = addNode('ShaderNodeBsdfPrincipled', null, 'Principled BSDF', '', 10, 300, 240);
      const OUT = addNode('ShaderNodeOutputMaterial', null, 'Material Output', '', 300, 300, 140);
      link(PR, 0, OUT, 0);
      const prIn = (ident) => nodes[PR].ins.findIndex((s) => getStr(s.b, 'bNodeSocket', 'identifier') === ident);
      setDefault(sockBy(nodes[PR].ins, 'Base Color'), [base[0], base[1], base[2], 1]);
      setDefault(sockBy(nodes[PR].ins, 'Metallic'), clamp(num(m.metal, 0), 0, 1));
      setDefault(sockBy(nodes[PR].ins, 'Roughness'), clamp(num(m.rough, 0.5), 0, 1));
      setDefault(sockBy(nodes[PR].ins, 'Alpha'), m.blend === 'blend' ? opa : 1);
      const em = m.emitLin || hexToLin(m.emit || '#000000');
      setDefault(sockBy(nodes[PR].ins, 'Emission'), [em[0], em[1], em[2], 1]);
      setDefault(sockBy(nodes[PR].ins, 'Emission Strength'), Math.max(0, num(m.emitStr, 1)));
      let ty = 300;
      const addImage = (d, label) => {
        if (!d || !imgAddr.has(d.img)) return -1;
        const st = dec64(D.tpl.NodeTexImage);
        const ni = addNode('ShaderNodeTexImage', null, 'Image Texture' + (nodes.length > 2 ? '.' + String(nodes.length - 2).padStart(3, '0') : ''), label, -640, ty, 240, { storage: { sname: 'NodeTexImage', bytes: st }, idAddr: imgAddr.get(d.img) });
        ty -= 300;
        return ni;
      };
      const bi = addImage(TX.base, 'BASE COLOR');
      if (bi >= 0) {
        link(bi, 0, PR, prIn('Base Color'));
        if (m.blend === 'blend' || m.blend === 'clip') link(bi, 1, PR, prIn('Alpha'));
        const f = base;
        if (Math.abs(f[0] - 1) + Math.abs(f[1] - 1) + Math.abs(f[2] - 1) > 0.02) warn.add('マテリアル「' + (m.name || '') + '」: テクスチャにかける色(' + [f[0], f[1], f[2]].map((x) => x.toFixed(2)).join(',') + ')は、.blend ではテクスチャの色だけになります');
      }
      const ri = addImage(TX.rough, 'ROUGHNESS');
      if (ri >= 0) link(ri, 0, PR, prIn('Roughness'));
      const mi = addImage(TX.metal, 'METALLIC');
      if (mi >= 0) link(mi, 0, PR, prIn('Metallic'));
      const ei = addImage(TX.emit, 'EMISSION');
      if (ei >= 0) {
        link(ei, 0, PR, prIn('Emission'));
        setDefault(sockBy(nodes[PR].ins, 'Emission Strength'), Math.max(0, num(m.emitStr, 1)));
      }
      const ni0 = addImage(TX.normal, 'NORMAL');
      if (ni0 >= 0) {
        // 法線マップ: 画像の色 → 法線マップのノード → プリンシプルの Normal
        const P = D.tpl.socks.ShaderNodeBsdfPrincipled;
        const factorPat = P.in.find((s) => getStr(dec64(s.b), 'bNodeSocket', 'identifier') === 'Subsurface');
        const rgbaPat = P.in.find((s) => getStr(dec64(s.b), 'bNodeSocket', 'identifier') === 'Base Color');
        const vecIn = P.in.find((s) => getStr(dec64(s.b), 'bNodeSocket', 'identifier') === 'Normal');
        const colorOut = D.tpl.socks.ShaderNodeTexImage.out[0];
        const nmIns = [cloneSock(factorPat, { name: 'Strength', idname: 'NodeSocketFloat', type: 0, inOut: 1, flag: 64, limit: 1, value: num(m.normalStr, 1) }), cloneSock(rgbaPat, { name: 'Color', idname: 'NodeSocketColor', type: 2, inOut: 1, flag: 64, limit: 1, value: [0.5, 0.5, 1, 1] })];
        const nmOuts = [cloneSock(colorOut, { name: 'Normal', idname: 'NodeSocketVector', type: 1, inOut: 2, flag: 64, limit: 4095, ds: vecIn.ds, dvTemplate: vecIn.dv })];
        void colorOut;
        const nm = addNode('ShaderNodeNormalMap', 'ShaderNodeTexImage', 'Normal Map', '', -300, ty + 300, 150, { type: 175, ins: nmIns, outs: nmOuts, storage: { sname: 'NodeShaderNormalMap', bytes: dec64(D.tpl.NodeShaderNormalMap) } });
        // 法線マップのノードの idname は後で上書きされるので、画像ノードのひな形の ID(画像)は外す
        nodes[nm].idAddr = 0;
        link(ni0, 0, nm, 1);
        link(nm, 0, PR, prIn('Normal'));
      }
      // 画像ノードの出力側(Color/Alpha)の接続フラグは、リンクの有無で決まる(Blender が更新する)
      // ---- ブロックにする ----
      const nt = dec64(D.tpl.bNodeTree);
      const ntAddr = newAddr();
      idInit(nt, 'bNodeTree', 'NT', 'Shader Nodetree', 1024);
      put(nt, 'bNodeTree', 'idname', 'ShaderNodeTree');
      put(nt, 'bNodeTree', 'type', 0);
      put(nt, 'bNodeTree', 'cur_index', nodes.length);
      putOpt(nt, 'bNodeTree', 'owner_id', addr);
      const linkAddrs = links.map(() => newAddr());
      const linkTo = new Map(); // 入力ソケット → リンクのアドレス
      links.forEach(([a, ao, b2, bi2], i) => linkTo.set(nodes[b2].ins[bi2], linkAddrs[i]));
      const nodeBlocks = [];
      for (const n of nodes) {
        for (const list of [n.ins, n.outs]) list.forEach((s) => {
          if (s.dv) s.dvAddr = dat(s.ds, 1, s.dv);
        });
        for (const [list, key] of [[n.ins, 'in'], [n.outs, 'out']]) {
          chain('bNodeSocket', list);
          list.forEach((s) => {
            put(s.b, 'bNodeSocket', 'default_value', s.dvAddr);
            put(s.b, 'bNodeSocket', 'link', key === 'in' ? linkTo.get(s) || 0 : 0);
          });
        }
      }
      for (const n of nodes) {
        const insA = [], outsA = [];
        n.ins.forEach((s) => {
          const a = s.addr;
          K.push({ code: 'DATA', sdna: LAY.structs.get('bNodeSocket').idx, nr: 1, bytes: s.b, old: a });
          insA.push(a);
        });
        n.outs.forEach((s) => {
          const a = s.addr;
          K.push({ code: 'DATA', sdna: LAY.structs.get('bNodeSocket').idx, nr: 1, bytes: s.b, old: a });
          outsA.push(a);
        });
        if (n.storage) put(n.b, 'bNode', 'storage', dat(n.storage.sname, 1, n.storage.bytes));
        put(n.b, 'bNode', 'id', n.idAddr);
        lblist(n.b, 'bNode', 'inputs', insA[0] || 0, insA[insA.length - 1] || 0);
        lblist(n.b, 'bNode', 'outputs', outsA[0] || 0, outsA[outsA.length - 1] || 0);
        nodeBlocks.push({ addr: n.addr, bytes: n.b });
      }
      chain('bNode', nodeBlocks);
      for (const nb of nodeBlocks) K.push({ code: 'DATA', sdna: LAY.structs.get('bNode').idx, nr: 1, bytes: nb.bytes, old: nb.addr });
      const linkItems = links.map(([a, ao, b2, bi2], i) => {
        const lb = blank('bNodeLink');
        put(lb, 'bNodeLink', 'fromnode', nodes[a].addr);
        put(lb, 'bNodeLink', 'tonode', nodes[b2].addr);
        put(lb, 'bNodeLink', 'fromsock', nodes[a].outs[ao].addr);
        put(lb, 'bNodeLink', 'tosock', nodes[b2].ins[bi2].addr);
        put(lb, 'bNodeLink', 'flag', 2);
        return { addr: linkAddrs[i], bytes: lb };
      });
      chain('bNodeLink', linkItems);
      for (const l of linkItems) K.push({ code: 'DATA', sdna: LAY.structs.get('bNodeLink').idx, nr: 1, bytes: l.bytes, old: l.addr });
      lblist(nt, 'bNodeTree', 'nodes', nodes[0].addr, nodes[nodes.length - 1].addr);
      lblist(nt, 'bNodeTree', 'links', linkItems[0] ? linkItems[0].addr : 0, linkItems.length ? linkItems[linkItems.length - 1].addr : 0);
      K.push({ code: 'DATA', sdna: LAY.structs.get('bNodeTree').idx, nr: 1, bytes: nt, old: ntAddr });
      put(mb, 'Material', 'nodetree', ntAddr);
      group('MA', 'Material', mb, addr, K);
      stats.materials++;
    }

    /* ---------- アーマチュア(ボーン・ポーズ) ---------- */
    const armObjAddr = new Map(), armDataAddr = new Map(), armBones = new Map(); // armBones: arm id → [{b, name, id}]
    const objAddr = new Map();
    for (const o of objs) objAddr.set(o.id, newAddr());
    function boneFrame(b) {
      // エディターのボーン(head/tail/roll・Y上)→ Blender の座標(Z上)での 3x3(列 = x,y,z)と arm_head/arm_tail
      const h = ciV(b.head), t = ciV(b.tail);
      const yv = H.norm3([b.tail[0] - b.head[0], b.tail[1] - b.head[1], b.tail[2] - b.head[2]]);
      const r = yv[1] + 1;
      const q0 = r < 1e-6 ? [0, 0, 1, 0] : H.qnorm([yv[2], 0, -yv[0], r]);
      const qr = b.roll ? H.qmul(q0, H.qaxis([0, 1, 0], ((b.roll || 0) * Math.PI) / 180)) : q0;
      const xE = H.qrot(qr, [1, 0, 0]);
      const y = v3.norm(v3.sub(t, h));
      let x = ciV(xE);
      x = v3.norm(v3.sub(x, v3.scale(y, v3.dot(x, y))));
      const z = v3.cross(x, y);
      return { h, t, M: [x, y, z] };
    }
    for (const o of objs) {
      if (o.type !== 'armature' || !(o.x && o.x.rig && o.x.rig.bones && o.x.rig.bones.length)) continue;
      armObjAddr.set(o.id, objAddr.get(o.id));
      armDataAddr.set(o.id, newAddr());
    }
    const boneInfo = new Map(); // arm id → { list:[{b, fr, addr}], byId }
    const poseOf = (o) => (o.x.rig.pose) || {};
    for (const o of objs) {
      if (!armDataAddr.has(o.id)) continue;
      K = [];
      const rig = o.x.rig;
      const list = rig.bones.map((b) => ({ b, fr: boneFrame(b), addr: newAddr(), bytes: tpl('Bone') }));
      const byIdB = new Map(list.map((x) => [x.b.id, x]));
      boneInfo.set(o.id, { list, byId: byIdB });
      // 親が先 → 子の順(連結リスト用)
      const kids = new Map(), roots = [];
      for (const x of list) {
        const p = x.b.parent != null ? byIdB.get(x.b.parent) : null;
        if (p) (kids.get(p.b.id) || kids.set(p.b.id, []).get(p.b.id)).push(x);
        else roots.push(x);
      }
      for (const x of list) {
        const nm = String(x.b.name || 'Bone').slice(0, 63);
        const p = x.b.parent != null ? byIdB.get(x.b.parent) : null;
        const { fr } = x;
        const bb = x.bytes;
        put(bb, 'Bone', 'name', nm);
        put(bb, 'Bone', 'arm_head', fr.h);
        put(bb, 'Bone', 'arm_tail', fr.t);
        const am = [fr.M[0][0], fr.M[0][1], fr.M[0][2], 0, fr.M[1][0], fr.M[1][1], fr.M[1][2], 0, fr.M[2][0], fr.M[2][1], fr.M[2][2], 0, fr.h[0], fr.h[1], fr.h[2], 1];
        put(bb, 'Bone', 'arm_mat', am);
        put(bb, 'Bone', 'arm_roll', mat3ToRoll(fr.M));
        if (p) {
          const P3 = p.fr.M;
          const lh = mulT(P3, v3.sub(fr.h, p.fr.t)), lt = mulT(P3, v3.sub(fr.t, p.fr.t));
          const bm = mat3mulT(P3, fr.M);
          put(bb, 'Bone', 'head', lh);
          put(bb, 'Bone', 'tail', lt);
          put(bb, 'Bone', 'bone_mat', flat3(bm));
          put(bb, 'Bone', 'roll', mat3ToRoll(bm));
        } else {
          put(bb, 'Bone', 'head', fr.h);
          put(bb, 'Bone', 'tail', fr.t);
          put(bb, 'Bone', 'bone_mat', flat3(fr.M));
          put(bb, 'Bone', 'roll', mat3ToRoll(fr.M));
        }
        put(bb, 'Bone', 'length', v3.len(v3.sub(fr.t, fr.h)));
        put(bb, 'Bone', 'flag', (x.b.deform === false ? 4096 : 0) | (x.b.inheritRot === false ? 512 : 0));
        put(bb, 'Bone', 'parent', p ? p.addr : 0);
        stats.bones++;
      }
      const sibs = (arr) => {
        chain('Bone', arr.map((x) => ({ addr: x.addr, bytes: x.bytes })));
      };
      sibs(roots);
      for (const [pid, arr] of kids) {
        sibs(arr);
        const p = byIdB.get(pid);
        lblist(p.bytes, 'Bone', 'childbase', arr[0].addr, arr[arr.length - 1].addr);
      }
      for (const x of list) K.push({ code: 'DATA', sdna: LAY.structs.get('Bone').idx, nr: 1, bytes: x.bytes, old: x.addr });
      const ab = tpl('bArmature');
      idInit(ab, 'bArmature', 'AR', H.uniqueIdName(o.name || 'Armature', used.AR));
      lblist(ab, 'bArmature', 'bonebase', roots[0] ? roots[0].addr : 0, roots.length ? roots[roots.length - 1].addr : 0);
      put(ab, 'bArmature', 'act_bone', 0);
      group('AR', 'bArmature', ab, armDataAddr.get(o.id), K);
    }

    /* ---------- メッシュ ---------- */
    const meshAddr = new Map(); // オブジェクト id → ME のアドレス
    const meshGroups = new Map(); // オブジェクト id → 頂点グループの名前の並び(ボーン名)
    function customData(buf, field, layers) {
      const arr = layers.slice().sort((a, b) => a.type - b.type);
      const typemap = new Array(52).fill(-1);
      const lsz = LAY.structs.get('CustomDataLayer').size;
      const lb = new Uint8Array(lsz * arr.length);
      let off = 0;
      arr.forEach((ly, i) => {
        const L = blank('CustomDataLayer');
        put(L, 'CustomDataLayer', 'type', ly.type);
        put(L, 'CustomDataLayer', 'offset', off);
        put(L, 'CustomDataLayer', 'flag', 0);
        put(L, 'CustomDataLayer', 'active', 0);
        put(L, 'CustomDataLayer', 'uid', ly.uid || 0);
        if (ly.name) put(L, 'CustomDataLayer', 'name', ly.name);
        put(L, 'CustomDataLayer', 'data', dat(ly.sname, ly.nr, ly.bytes));
        lb.set(L, i * lsz);
        if (typemap[ly.type] < 0) typemap[ly.type] = i;
        off += ly.size;
      });
      put(buf, 'Mesh', field + '.layers', arr.length ? dat('CustomDataLayer', arr.length, lb) : 0);
      put(buf, 'Mesh', field + '.typemap', typemap);
      put(buf, 'Mesh', field + '.totlayer', arr.length);
      put(buf, 'Mesh', field + '.maxlayer', arr.length);
      put(buf, 'Mesh', field + '.totsize', off);
      put(buf, 'Mesh', field + '.pool', 0);
      return arr;
    }
    /* ---------- テクスチャのタイル・ずらし・回転: UV に焼き込む(three.js のテクスチャ変換と同じ式) ---------- */
    const uvXfCache = new Map();
    const sameXf = (a, b) => {
      const ta = a.tile || [1, 1], tb = b.tile || [1, 1], oa = a.off || [0, 0], ob = b.off || [0, 0];
      return Math.abs(num(ta[0], 1) - num(tb[0], 1)) < 1e-6 && Math.abs(num(ta[1], 1) - num(tb[1], 1)) < 1e-6 && Math.abs(num(oa[0], 0) - num(ob[0], 0)) < 1e-6 && Math.abs(num(oa[1], 0) - num(ob[1], 0)) < 1e-6 && Math.abs(num(a.rot, 0) - num(b.rot, 0)) < 1e-6;
    };
    const uvXfOf = (matId) => {
      if (matId == null || !matInfoOf.has(matId)) return null;
      if (uvXfCache.has(matId)) return uvXfCache.get(matId);
      const info = matInfoOf.get(matId), D0 = info.D || {};
      const xs = ['base', 'emit', 'normal', 'rough', 'metal'].map((k) => D0[k]).filter((d) => d && d.xf && imgAddr.has(d.img)).map((d) => d.xf);
      let res = null;
      if (xs.length) {
        const x = xs[0];
        if (xs.some((y) => !sameXf(x, y))) warn.add('マテリアル「' + ((mats.get(matId) || {}).name || '') + '」: テクスチャごとにタイル・ずらしが違います。色のテクスチャの値を、すべてのテクスチャの UV に使いました');
        const t = x.tile || [1, 1], f = x.off || [0, 0], r = (num(x.rot, 0) * Math.PI) / 180;
        const sx = num(t[0], 1), sy = num(t[1], 1), tx = num(f[0], 0), ty = num(f[1], 0);
        if (!(Math.abs(sx - 1) < 1e-9 && Math.abs(sy - 1) < 1e-9 && Math.abs(tx) < 1e-9 && Math.abs(ty) < 1e-9 && Math.abs(r) < 1e-9)) {
          const c = Math.cos(r), sn = Math.sin(r);
          res = { a: sx * c, b: sx * sn, c: -sy * sn, d: sy * c, tx, ty };
        }
      }
      uvXfCache.set(matId, res);
      return res;
    };
    const f32 = (n) => new Float32Array(n);
    for (const o of objs) {
      if (o.type === 'armature' || o.type === 'camera' || o.type === 'light') continue;
      const m = o.mesh;
      if (!(m && m.f && m.f.length && m.v && m.v.length)) continue;
      K = [];
      const addr = newAddr();
      meshAddr.set(o.id, addr);
      const mname = H.uniqueIdName(o.name || 'Mesh', used.ME);
      const mb = tpl('Mesh');
      idInit(mb, 'Mesh', 'ME', mname);
      const nv = m.v.length, nf = m.f.length;
      const sm = m.sm || m.f.map(() => 0);
      // 辺・ループ
      const edgeMap = new Map(), edges = [], loopV = [], loopE = [], polys = [];
      m.f.forEach((f, fi) => {
        polys.push([loopV.length, f.length]);
        for (let i = 0; i < f.length; i++) {
          const a = f[i], b = f[(i + 1) % f.length];
          const key = a < b ? a + '_' + b : b + '_' + a;
          let e = edgeMap.get(key);
          if (e === undefined) {
            e = edges.length;
            edgeMap.set(key, e);
            edges.push([a, b]);
          }
          loopV.push(a);
          loopE.push(e);
        }
      });
      const ne = edges.length, nl = loopV.length;
      const nSlot = Math.max(1, (o.slots || []).length);
      // 頂点(MVert: co[3] + flag + bweight + pad = 16 バイト)
      const vb = new Uint8Array(16 * nv), vdv = new DataView(vb.buffer);
      m.v.forEach((p, i) => {
        const c = ciV(p);
        vdv.setFloat32(i * 16, c[0], true);
        vdv.setFloat32(i * 16 + 4, c[1], true);
        vdv.setFloat32(i * 16 + 8, c[2], true);
      });
      const eb = new Uint8Array(12 * ne), edv = new DataView(eb.buffer);
      edges.forEach((e, i) => {
        edv.setUint32(i * 12, e[0], true);
        edv.setUint32(i * 12 + 4, e[1], true);
      });
      const pb = new Uint8Array(12 * nf), pdv = new DataView(pb.buffer);
      polys.forEach((p, i) => {
        pdv.setInt32(i * 12, p[0], true);
        pdv.setInt32(i * 12 + 4, p[1], true);
        pdv.setInt16(i * 12 + 8, Math.min(H.slotOfSm(sm[i]), nSlot - 1), true);
        pb[i * 12 + 10] = sm[i] & 1 ? 1 : 0;
      });
      const lbb = new Uint8Array(8 * nl), ldv = new DataView(lbb.buffer);
      for (let i = 0; i < nl; i++) {
        ldv.setUint32(i * 8, loopV[i], true);
        ldv.setUint32(i * 8 + 4, loopE[i], true);
      }
      const vlay = [{ type: 0, sname: 'MVert', nr: nv, bytes: vb, size: 16 }];
      // ボーンの重み(頂点グループ)
      const arm = ((o.mods || []).find((x) => x.type === 'armature' && x.on !== false && x.p && boneInfo.has(x.p.arm)) || {}).p;
      const vg = o.x && o.x.rig && o.x.rig.vg;
      let groupNames = [];
      if (arm && vg) {
        const BI = boneInfo.get(arm.arm);
        const gids = Object.keys(vg).map(Number).filter((id) => BI.byId.has(id) && vg[id] && vg[id].length).sort((a, b) => BI.list.indexOf(BI.byId.get(a)) - BI.list.indexOf(BI.byId.get(b)));
        groupNames = gids.map((id) => String(BI.byId.get(id).b.name || 'Bone').slice(0, 63));
        const per = Array.from({ length: nv }, () => []);
        gids.forEach((id, gi) => vg[id].forEach(([vi, w]) => vi < nv && w > 0 && per[vi].push([gi, w])));
        const dvb = new Uint8Array(16 * nv), ddv = new DataView(dvb.buffer);
        per.forEach((ws, i) => {
          if (!ws.length) return;
          const wb = new Uint8Array(8 * ws.length), wdv = new DataView(wb.buffer);
          ws.forEach(([gi, w], k) => {
            wdv.setInt32(k * 8, gi, true);
            wdv.setFloat32(k * 8 + 4, w, true);
          });
          ddv.setBigUint64(i * 16, BigInt(dat('MDeformWeight', ws.length, wb)), true);
          ddv.setInt32(i * 16 + 8, ws.length, true);
        });
        vlay.push({ type: 2, sname: 'MDeformVert', nr: nv, bytes: dvb, size: 16 });
        meshGroups.set(o.id, groupNames);
      }
      const llay = [{ type: 26, sname: 'MLoop', nr: nl, bytes: lbb, size: 8 }];
      if (m.uv && m.uv.length === nf) {
        const ub = new Uint8Array(12 * nl), udv = new DataView(ub.buffer);
        let k = 0;
        m.f.forEach((f, fi) => {
          const X = uvXfOf((o.slots || [])[Math.min(H.slotOfSm(sm[fi]), nSlot - 1)]);
          f.forEach((_, ci) => {
            let uv = (m.uv[fi] && m.uv[fi][ci]) || [0, 0];
            if (X) uv = [X.a * uv[0] + X.b * uv[1] + X.tx, X.c * uv[0] + X.d * uv[1] + X.ty];
            udv.setFloat32(k * 12, uv[0], true);
            udv.setFloat32(k * 12 + 4, uv[1], true);
            k++;
          });
        });
        llay.push({ type: 16, sname: 'MLoopUV', nr: nl, bytes: ub, size: 12, name: 'UVMap', uid: 1 });
      }
      const vl = customData(mb, 'vdata', vlay);
      const el = customData(mb, 'edata', [{ type: 3, sname: 'MEdge', nr: ne, bytes: eb, size: 12 }]);
      const pl = customData(mb, 'pdata', [{ type: 25, sname: 'MPoly', nr: nf, bytes: pb, size: 12 }]);
      const ll = customData(mb, 'ldata', llay);
      void vl; void el; void pl; void ll;
      customData(mb, 'fdata', []);
      // 古い形式の互換ポインター(本物の Blender 3.5 の保存と同じ。各レイヤーのデータと同じアドレス)
      const addrOfLayer = (cdArr, field, type) => {
        const { off } = locate('Mesh', field + '.layers');
        const lp = Number(new DataView(mb.buffer, mb.byteOffset).getBigUint64(off, true));
        const idx = cdArr.findIndex((x) => x.type === type);
        if (!lp || idx < 0) return 0;
        const blk = K.find((x) => x.old === lp);
        const lsz = LAY.structs.get('CustomDataLayer').size;
        const { off: doff } = (() => {
          const st = LAY.structs.get('CustomDataLayer').byName.get('data');
          return { off: st.off };
        })();
        return Number(new DataView(blk.bytes.buffer, blk.bytes.byteOffset).getBigUint64(idx * lsz + doff, true));
      };
      put(mb, 'Mesh', 'mvert', addrOfLayer(vl, 'vdata', 0));
      put(mb, 'Mesh', 'dvert', addrOfLayer(vl, 'vdata', 2));
      put(mb, 'Mesh', 'medge', addrOfLayer(el, 'edata', 3));
      put(mb, 'Mesh', 'mpoly', addrOfLayer(pl, 'pdata', 25));
      put(mb, 'Mesh', 'mloop', addrOfLayer(ll, 'ldata', 26));
      put(mb, 'Mesh', 'totvert', nv);
      put(mb, 'Mesh', 'totedge', ne);
      put(mb, 'Mesh', 'totpoly', nf);
      put(mb, 'Mesh', 'totloop', nl);
      put(mb, 'Mesh', 'totselect', 0);
      put(mb, 'Mesh', 'act_face', -1);
      put(mb, 'Mesh', 'flag', 0);
      put(mb, 'Mesh', 'vertex_group_active_index', groupNames.length ? 1 : 0);
      putOpt(mb, 'Mesh', 'attributes_active_index', 0);
      put(mb, 'Mesh', 'face_sets_color_seed', 0);
      put(mb, 'Mesh', 'face_sets_color_default', 1);
      // 頂点グループの名前
      if (groupNames.length) {
        const items = groupNames.map((nm) => {
          const gb = tpl('bDeformGroup');
          put(gb, 'bDeformGroup', 'name', nm);
          return { addr: newAddr(), bytes: gb };
        });
        chain('bDeformGroup', items);
        for (const it of items) K.push({ code: 'DATA', sdna: LAY.structs.get('bDeformGroup').idx, nr: 1, bytes: it.bytes, old: it.addr });
        lblist(mb, 'Mesh', 'vertex_group_names', items[0].addr, items[items.length - 1].addr);
      } else lblist(mb, 'Mesh', 'vertex_group_names', 0, 0);
      // マテリアルスロット
      const slotIds = (o.slots || []).slice();
      put(mb, 'Mesh', 'totcol', slotIds.length);
      if (slotIds.length) {
        const pa = new Uint8Array(8 * slotIds.length), pdv2 = new DataView(pa.buffer);
        slotIds.forEach((id, i) => pdv2.setBigUint64(i * 8, BigInt(matAddr.get(id) || 0), true));
        put(mb, 'Mesh', 'mat', dat(null, 1, pa));
      } else put(mb, 'Mesh', 'mat', 0);
      group('ME', 'Mesh', mb, addr, K);
      stats.meshes++;
    }

    /* ---------- カメラ・ライト ---------- */
    const dataAddr = new Map();
    for (const o of objs) {
      if (o.type === 'camera') {
        const c = (o.x && o.x.cam) || {};
        K = [];
        const a = newAddr();
        dataAddr.set(o.id, a);
        const b = tpl('Camera');
        idInit(b, 'Camera', 'CA', H.uniqueIdName(o.name || 'Camera', used.CA));
        put(b, 'Camera', 'type', c.proj === 'ortho' ? 1 : 0);
        put(b, 'Camera', 'clipsta', num(c.near, 0.1));
        put(b, 'Camera', 'clipend', num(c.far, 1000));
        put(b, 'Camera', 'lens', clamp(num(c.lens, 50), 1, 5000));
        put(b, 'Camera', 'ortho_scale', num(c.ortho, 6));
        put(b, 'Camera', 'sensor_x', clamp(num(c.sensor, 36), 1, 200));
        putOpt(b, 'Camera', 'shiftx', num(c.shiftX, 0));
        putOpt(b, 'Camera', 'shifty', num(c.shiftY, 0));
        group('CA', 'Camera', b, a, K);
      } else if (o.type === 'light') {
        const l = (o.x && o.x.light) || {};
        K = [];
        const a = newAddr();
        dataAddr.set(o.id, a);
        const col = hexToLin(l.color || '#ffffff');
        const b = tpl('Lamp');
        idInit(b, 'Lamp', 'LA', H.uniqueIdName(o.name || 'Light', used.LA));
        put(b, 'Lamp', 'type', { point: 0, sun: 1, spot: 2, area: 4 }[l.kind || 'point'] || 0);
        put(b, 'Lamp', 'r', col[0]);
        put(b, 'Lamp', 'g', col[1]);
        put(b, 'Lamp', 'b', col[2]);
        put(b, 'Lamp', 'energy', Math.max(0, num(l.energy, 500)));
        put(b, 'Lamp', 'spotsize', (clamp(num(l.spot && l.spot.size, 45), 1, 170) * Math.PI) / 180);
        put(b, 'Lamp', 'spotblend', clamp(num(l.spot && l.spot.blend, 0.15), 0, 1));
        put(b, 'Lamp', 'radius', Math.max(0, num(l.radius, 0.1)));
        group('LA', 'Lamp', b, a, K);
      }
    }

    /* ---------- アニメーション(キーフレーム): フレームごとの値から Action(FCurve)を作る ---------- */
    // opts.animation = { frames: [{ objs: {id: {t,q,s}}, poses: {armId: {boneId: {t,q,s}}} }], fps, f0 }
    // 全フレームを読み取った値(ベジェ・IK・補間をエディターの再生と同じ計算で反映済み)を、直線補間のキーとして書く。
    // 直線の上に並ぶキーは間引く(ファイルを小さくするため)
    const AN = opts.animation && opts.animation.frames && opts.animation.frames.length > 1 ? opts.animation : null;
    const AF0 = AN ? num(AN.f0, 1) : 1;
    const rdp = (pts, tol) => {
      const n = pts.length;
      if (n < 3) return pts;
      const keep = new Uint8Array(n);
      keep[0] = keep[n - 1] = 1;
      const st = [[0, n - 1]];
      while (st.length) {
        const [a, b] = st.pop();
        if (b - a < 2) continue;
        const fa = pts[a][0], va = pts[a][1], fb = pts[b][0], vb = pts[b][1];
        let md = -1, mi = -1;
        for (let i = a + 1; i < b; i++) {
          const e = Math.abs(va + (vb - va) * ((pts[i][0] - fa) / (fb - fa)) - pts[i][1]);
          if (e > md) {
            md = e;
            mi = i;
          }
        }
        if (md > tol) {
          keep[mi] = 1;
          st.push([a, mi], [mi, b]);
        }
      }
      return pts.filter((_, i) => keep[i]);
    };
    const escPath = (n) => String(n).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const BZ = 72; // BezTriple の大きさ
    // chans: [{ path, idx, vals:[フレームごとの値] }] → Action のアドレス(キーが1つも無ければ 0)
    const writeAction = (aname, chans) => {
      if (!chans.length) return 0;
      const K0 = K;
      K = [];
      const items = [];
      for (const c of chans) {
        const keys = rdp(c.vals.map((v, i) => [AF0 + i, v]), 2e-5);
        const bz = new Uint8Array(BZ * keys.length), dv = new DataView(bz.buffer);
        keys.forEach((k, i) => {
          const o0 = i * BZ, pv = keys[i - 1], nx = keys[i + 1];
          const lx = pv ? k[0] - (k[0] - pv[0]) / 3 : k[0] - 1 / 3, ly = pv ? k[1] - (k[1] - pv[1]) / 3 : k[1];
          const rx = nx ? k[0] + (nx[0] - k[0]) / 3 : k[0] + 1 / 3, ry = nx ? k[1] + (nx[1] - k[1]) / 3 : k[1];
          [lx, ly, 0, k[0], k[1], 0, rx, ry, 0].forEach((x, j) => dv.setFloat32(o0 + j * 4, x, true));
          dv.setFloat32(o0 + 36, 0, true); // alfa(tilt)
          dv.setFloat32(o0 + 40, 1, true); // weight
          dv.setFloat32(o0 + 44, 1, true); // radius
          bz[o0 + 48] = 1; // ipo: 直線補間
          bz[o0 + 49] = 2; // h1: ベクトル
          bz[o0 + 50] = 2; // h2: ベクトル
          bz[o0 + 51] = bz[o0 + 52] = bz[o0 + 53] = 1; // 選択
          bz[o0 + 55] = 0; // easing: 自動
          dv.setFloat32(o0 + 56, 1.70158, true); // back
          dv.setFloat32(o0 + 60, 0.8, true); // amplitude
          dv.setFloat32(o0 + 64, 4.1, true); // period
        });
        const fb = blank('FCurve');
        put(fb, 'FCurve', 'bezt', dat('BezTriple', keys.length, bz));
        put(fb, 'FCurve', 'totvert', keys.length);
        put(fb, 'FCurve', 'flag', 3); // 表示 + 選択
        put(fb, 'FCurve', 'array_index', c.idx);
        put(fb, 'FCurve', 'rna_path', dat(null, 1, TE.encode(c.path + '\0')));
        putOpt(fb, 'FCurve', 'color_mode', 0);
        items.push({ addr: newAddr(), bytes: fb });
        stats.keys += keys.length;
        stats.fcurves++;
      }
      chain('FCurve', items);
      for (const it of items) K.push({ code: 'DATA', sdna: LAY.structs.get('FCurve').idx, nr: 1, bytes: it.bytes, old: it.addr });
      const ab = blank('bAction');
      idInit(ab, 'bAction', 'AC', H.uniqueIdName(aname, used.AC));
      put(ab, 'bAction', 'idroot', 0x424f); // ID_OB
      putOpt(ab, 'bAction', 'frame_start', AF0);
      putOpt(ab, 'bAction', 'frame_end', AF0 + AN.frames.length - 1);
      lblist(ab, 'bAction', 'curves', items[0].addr, items[items.length - 1].addr);
      const aaddr = newAddr();
      group('AC', 'bAction', ab, aaddr, K);
      K = K0;
      stats.actions++;
      return aaddr;
    };
    const close = (a, b, e) => a.every((x, i) => Math.abs(x - b[i]) <= e);
    // 値の並び vecs(フレームごとの配列)のうち、基準 base と違うものがあれば、成分ごとのチャンネルを返す
    const addChans = (list, path, vecs, base, isQuat) => {
      const moved = vecs.some((v) => !(close(v, base, 1e-6) || (isQuat && close(v, base.map((x) => -x), 1e-6))));
      if (!moved) return;
      for (let i = 0; i < base.length; i++) list.push({ path, idx: i, vals: vecs.map((v) => v[i]) });
    };
    const keepQuatSigns = (Q) => {
      for (let i = 1; i < Q.length; i++) if (Q[i][0] * Q[i - 1][0] + Q[i][1] * Q[i - 1][1] + Q[i][2] * Q[i - 1][2] + Q[i][3] * Q[i - 1][3] < 0) Q[i] = Q[i].map((x) => -x);
      return Q;
    };
    const objChans = (o) => {
      const list = [];
      const rows = AN.frames.map((f) => f.objs && f.objs[o.id]);
      if (rows.some((r) => !r)) return list;
      const cs = o.type === 'camera' || o.type === 'light';
      const qOf = (q) => {
        const c = ciQ(H.qnorm(cs ? H.qmul(q, H.K_QI) : q));
        return [c[3], c[0], c[1], c[2]];
      };
      const sOf2 = (s) => [s[0], s[2], s[1]];
      const base = o.s || [1, 1, 1];
      addChans(list, 'location', rows.map((r) => ciV(r.t)), ciV(o.t || [0, 0, 0]), false);
      addChans(list, 'rotation_quaternion', keepQuatSigns(rows.map((r) => qOf(r.q))), qOf(o.q || [0, 0, 0, 1]), true);
      addChans(list, 'scale', rows.map((r) => sOf2(r.s)), sOf2(base), false);
      return list;
    };
    const boneChans = (o, BI) => {
      const list = [];
      const stat = poseOf(o);
      for (const x of BI.list) {
        const rows = AN.frames.map((f) => f.poses && f.poses[o.id] && f.poses[o.id][x.b.id]);
        if (rows.some((r) => !r)) continue;
        const nm = escPath(String(x.b.name || 'Bone').slice(0, 63));
        const ps = stat[x.b.id];
        const bt = ps ? ps.t : [0, 0, 0], bq = ps ? [ps.q[3], ps.q[0], ps.q[1], ps.q[2]] : [1, 0, 0, 0], bs = ps ? ps.s : [1, 1, 1];
        addChans(list, 'pose.bones["' + nm + '"].location', rows.map((r) => r.t.slice(0, 3)), bt, false);
        addChans(list, 'pose.bones["' + nm + '"].rotation_quaternion', keepQuatSigns(rows.map((r) => [r.q[3], r.q[0], r.q[1], r.q[2]])), bq, true);
        addChans(list, 'pose.bones["' + nm + '"].scale', rows.map((r) => r.s.slice(0, 3)), bs, false);
      }
      return list;
    };

    /* ---------- オブジェクト ---------- */
    const objBlocks = [];
    for (const o of objs) {
      K = [];
      const isCam = o.type === 'camera', isLight = o.type === 'light', isArm = armDataAddr.has(o.id);
      const key = isCam ? 'Object11' : isLight ? 'Object10' : isArm ? 'Object25' : 'Object1';
      const b = tpl(key);
      idInit(b, 'Object', 'OB', H.uniqueIdName(o.name || 'Object', used.OB));
      const hasMesh = meshAddr.has(o.id);
      put(b, 'Object', 'type', isCam ? 11 : isLight ? 10 : isArm ? 25 : hasMesh ? 1 : 0);
      let q = o.q || [0, 0, 0, 1];
      if (isCam || isLight) q = H.qmul(q, H.K_QI);
      const qb = ciQ(H.qnorm(q));
      const t = ciV(o.t || [0, 0, 0]);
      const s = o.s || [1, 1, 1];
      put(b, 'Object', 'loc', t);
      putOpt(b, 'Object', 'size', [s[0], s[2], s[1]]);
      putOpt(b, 'Object', 'scale', [s[0], s[2], s[1]]);
      put(b, 'Object', 'rot', [0, 0, 0]);
      put(b, 'Object', 'quat', [qb[3], qb[0], qb[1], qb[2]]);
      put(b, 'Object', 'rotmode', 0);
      const I = H.M4.ident();
      put(b, 'Object', 'obmat', I);
      put(b, 'Object', 'imat', I);
      put(b, 'Object', 'constinv', I);
      put(b, 'Object', 'parentinv', o.parentInv && byId.has(o.parent) ? H.M4.mul(H.CI_M, H.M4.mul(o.parentInv, H.C_M)) : I);
      put(b, 'Object', 'partype', 0);
      put(b, 'Object', 'parent', byId.has(o.parent) ? objAddr.get(o.parent) : 0);
      put(b, 'Object', 'data', isArm ? armDataAddr.get(o.id) : dataAddr.get(o.id) || meshAddr.get(o.id) || 0);
      for (const f of ['base_flag', 'mode', 'restore_mode', 'visibility_flag', 'restrictflag']) putOpt(b, 'Object', f, 0);
      // マテリアルのスロット(データ側にひもづけ)
      const nSlot = hasMesh ? (o.slots || []).length : 0;
      put(b, 'Object', 'totcol', nSlot);
      put(b, 'Object', 'actcol', nSlot ? 1 : 0);
      put(b, 'Object', 'mat', nSlot ? dat(null, 1, new Uint8Array(8 * nSlot)) : 0);
      put(b, 'Object', 'matbits', nSlot ? dat(null, 1, new Uint8Array(nSlot)) : 0);
      // アーマチュアのモディファイア
      const md = (o.mods || []).find((x) => x.type === 'armature' && x.on !== false && x.p && armObjAddr.has(x.p.arm));
      if (hasMesh && md && meshGroups.has(o.id)) {
        const mb = tpl('ArmatureModifierData');
        put(mb, 'ArmatureModifierData', 'modifier.name', 'Armature');
        putOpt(mb, 'ArmatureModifierData', 'modifier.session_uuid.uuid_', 0);
        put(mb, 'ArmatureModifierData', 'object', armObjAddr.get(md.p.arm));
        put(mb, 'ArmatureModifierData', 'deformflag', 1);
        const ma = dat('ArmatureModifierData', 1, mb);
        lblist(b, 'Object', 'modifiers', ma, ma);
      }
      // ポーズ(ボーンごとの位置・回転・拡大)
      if (isArm) {
        const BI = boneInfo.get(o.id), pose = poseOf(o);
        const pb = tpl('bPose');
        const items = BI.list.map((x) => ({ x, addr: newAddr(), bytes: tpl('bPoseChannel') }));
        const byIt = new Map(items.map((it) => [it.x.b.id, it]));
        for (const it of items) {
          const pc = it.bytes, ps = pose[it.x.b.id];
          put(pc, 'bPoseChannel', 'name', String(it.x.b.name || 'Bone').slice(0, 63));
          put(pc, 'bPoseChannel', 'bone', it.x.addr);
          const par = it.x.b.parent != null ? byIt.get(it.x.b.parent) : null;
          put(pc, 'bPoseChannel', 'parent', par ? par.addr : 0);
          put(pc, 'bPoseChannel', 'loc', ps ? ps.t : [0, 0, 0]);
          put(pc, 'bPoseChannel', 'quat', ps ? [ps.q[3], ps.q[0], ps.q[1], ps.q[2]] : [1, 0, 0, 0]);
          put(pc, 'bPoseChannel', 'size', ps ? ps.s : [1, 1, 1]);
          putOpt(pc, 'bPoseChannel', 'runtime.session_uuid.uuid_', 0);
        }
        chain('bPoseChannel', items);
        for (const it of items) K.push({ code: 'DATA', sdna: LAY.structs.get('bPoseChannel').idx, nr: 1, bytes: it.bytes, old: it.addr });
        lblist(pb, 'bPose', 'chanbase', items[0].addr, items[items.length - 1].addr);
        put(pb, 'bPose', 'flag', 1); // POSE_RECALC: 開くときに Blender がポーズを組み直す
        put(b, 'Object', 'pose', dat('bPose', 1, pb));
      }
      // キーフレーム(アクション)
      if (AN) {
        const chans = objChans(o).concat(isArm && boneInfo.has(o.id) ? boneChans(o, boneInfo.get(o.id)) : []);
        const aaddr = writeAction((o.name || 'Object') + 'Action', chans);
        if (aaddr) {
          const adt = blank('AnimData');
          put(adt, 'AnimData', 'action', aaddr);
          putOpt(adt, 'AnimData', 'act_influence', 1);
          put(b, 'Object', 'adt', dat('AnimData', 1, adt));
        }
      }
      objBlocks.push({ o, addr: objAddr.get(o.id), bytes: b, kids: K });
      stats.objects++;
    }
    for (const ob of objBlocks) group('OB', 'Object', ob.bytes, ob.addr, ob.kids);

    /* ---------- コレクション(まとめてアペンドするため) ---------- */
    if (objBlocks.length) {
      K = [];
      const cb = tpl('Collection');
      idInit(cb, 'Collection', 'GR', H.uniqueIdName('EditorS', used.GR));
      const items = objBlocks.map((ob) => ({ addr: newAddr(), bytes: tpl('CollectionObject'), ob }));
      for (const it of items) put(it.bytes, 'CollectionObject', 'ob', it.ob.addr);
      chain('CollectionObject', items);
      for (const it of items) K.push({ code: 'DATA', sdna: LAY.structs.get('CollectionObject').idx, nr: 1, bytes: it.bytes, old: it.addr });
      lblist(cb, 'Collection', 'gobject', items[0].addr, items[items.length - 1].addr);
      group('GR', 'Collection', cb, newAddr(), K);
    }
    const gl = tpl('FileGlobal');
    for (const f of ['fileflags', 'globalf']) putOpt(gl, 'FileGlobal', f, 0);
    const blocks = [{ code: 'GLOB', sdna: LAY.structs.get('FileGlobal').idx, nr: 1, bytes: gl, old: newAddr() }].concat(out);
    const bytes = assemble(blocks, LAY.bytes);
    return { bytes, warnings: warn, stats };
  }

  g.EditorSBlendWriter = { write };
})(typeof window !== 'undefined' ? window : globalThis);
