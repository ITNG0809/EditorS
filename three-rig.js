/* ======================================================================
   three-rig.js — Phase 9: ボーン・IK(3Dエディター用・新規ファイル)
   ----------------------------------------------------------------------
   ・three-editor.js の拡張API(PaintThree.ext = G0 共通基盤)だけを使う。three-editor.js・ほかのエディターは変更しない
     (index.html に <script> を1行足すだけ)。
   ・データ: アーマチュア(type:'armature')は e.x.rig = { v, bones, pose, ik, cons, lib, display, front }。
            メッシュは e.x.rig = { vg:{ボーンid:[[頂点番号, 重み],…]}, lock:{ボーンid:true} } と、スタック先頭固定の「アーマチュア」モディファイア。
            オブジェクトのコンストレイントは e.x.rig.cons(owner:{type:'obj'})。参照はつねに id。
   ・座標系 Y-up・右手系・m。ボーン: {id,name,parent,head:[x,y,z],tail:[x,y,z],roll(度),conn,deform,inheritRot,inheritScale}(アーマチュアのローカル空間)
            ポーズ: pose:{ボーンid:{t:[x,y,z], q:[x,y,z,w], s:[x,y,z]}}(ボーンのローカル=休め姿勢からの差)。
   ・評価: ポーズ行列 → コンストレイント → IK → 最終行列。スキニングは CPU の線形ブレンド(最大4影響)。
   構成: 1.基本・数学 2.ポーズ行列・コンストレイント・IK 3.スキニング・自動ウェイト 4.表示(ボーン) 5.ボーン編集・ポーズ・ウェイトペイント
        6.親子UI・メニュー・プロパティ 7.組み込み(保存・アニメーション登録・API)
   ====================================================================== */
(function (global) {
  'use strict';
  const PT = global.PaintThree;
  if (!PT || !PT.ext) {
    console.warn('[three-rig] PaintThree.ext が見つかりません(three-editor.js より後に読み込んでください)');
    return;
  }
  const ext = PT.ext;

  /* ============================ 1. 基本・数学 ============================ */
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
  const num = (v, d) => (isFinite(+v) && v !== '' && v !== null ? +v : d || 0);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const D2R = Math.PI / 180;
  const R2D = 180 / Math.PI;
  const NOTE = (t, ms) => ext.ui.toast(t, ms || 3200);
  const T = () => ext.THREE;
  const v3 = (a) => new (T().Vector3)(a[0], a[1], a[2]);
  const qd = (a) => new (T().Quaternion)(a[0], a[1], a[2], a[3]).normalize(); // 長さ0のときは単位クォータニオンになる
  const IQ = [0, 0, 0, 1];
  const ONE = [1, 1, 1];
  const ZERO = [0, 0, 0];
  const MAX_INFL = 4;
  const SKIN_INFL = 8; // スキンの計算に使う、1頂点あたりの影響ボーンの上限(.blend から読み込んだ重みを、Blender と同じように変形するため)
  const VERT_WARN = 100000; // これを超える頂点のスキニングは負荷警告

  // ボーンの休め姿勢の行列(アーマチュア空間): 原点=head、Y軸=head→tail、roll は Y軸まわり
  const _vy = () => new (T().Vector3)(0, 1, 0);
  function restMatrix(b) {
    const THREE = T();
    const h = v3(b.head);
    const d = v3(b.tail).sub(h);
    const len = d.length();
    const y = len > 1e-9 ? d.clone().divideScalar(len) : _vy();
    // Y軸を y に回すクォータニオン(最短)。真逆のときは X軸まわり180°
    const q = new THREE.Quaternion().setFromUnitVectors(_vy(), y);
    if (b.roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(_vy(), b.roll * D2R));
    return new THREE.Matrix4().compose(h, q, new THREE.Vector3(1, 1, 1));
  }
  const boneLen = (b) => v3(b.tail).distanceTo(v3(b.head));
  const idOf = (list) => list.reduce((m, x) => Math.max(m, x.id), 0) + 1;

  // 新しい rig(アーマチュア)
  const newRig = () => ({ v: 1, bones: [], pose: {}, ik: [], cons: [], lib: [], display: 'octa', front: true, env: {} });
  const rigOf = (e) => (e && e.x && e.x.rig ? e.x.rig : null);
  const isArm = (e) => !!(e && e.type === 'armature');
  function ensureRig(e) {
    if (!e.x.rig) e.x.rig = newRig();
    const r = e.x.rig;
    for (const k of Object.keys(newRig())) if (r[k] === undefined) r[k] = newRig()[k];
    return r;
  }
  const boneById = (rig, id) => rig.bones.find((b) => b.id === id) || null;
  const childrenOfBone = (rig, id) => rig.bones.filter((b) => b.parent === id);
  function boneDescendants(rig, id) {
    const r = [];
    const walk = (i) => { for (const c of childrenOfBone(rig, i)) { r.push(c.id); walk(c.id); } };
    walk(id);
    return r;
  }
  const newBone = (rig, o) => Object.assign({ id: idOf(rig.bones), name: 'ボーン', parent: null, head: [0, 0, 0], tail: [0, 0.5, 0], roll: 0, conn: false, deform: true, inheritRot: true, inheritScale: true, lim: null }, o || {});
  function uniqueBoneName(rig, base) {
    if (!rig.bones.some((b) => b.name === base)) return base;
    let n = 1;
    const m = /^(.*?)(?:\.(\d{3}))?$/.exec(base);
    const stem = m[1];
    while (rig.bones.some((b) => b.name === `${stem}.${String(n).padStart(3, '0')}`)) n++;
    return `${stem}.${String(n).padStart(3, '0')}`;
  }
  // 左右の名前(.L/.R や _L/_R や Left/Right)
  function mirrorName(name) {
    const sw = [[/\.L$/, '.R'], [/\.R$/, '.L'], [/_L$/, '_R'], [/_R$/, '_L'], [/^Left/, 'Right'], [/^Right/, 'Left'], [/左/, '右'], [/右/, '左']];
    for (const [re, to] of sw) if (re.test(name)) return name.replace(re, to);
    return null;
  }
  const poseOf = (rig, id) => rig.pose[id] || (rig.pose[id] = { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
  const isIdentPose = (p) => !p || (p.t.every((x) => Math.abs(x) < 1e-9) && Math.abs(p.q[0]) + Math.abs(p.q[1]) + Math.abs(p.q[2]) < 1e-9 && p.s.every((x) => Math.abs(x - 1) < 1e-9));
  function eulerOfQ(q) {
    const e = new (T().Euler)().setFromQuaternion(qd(q), 'XYZ');
    return [e.x * R2D, e.y * R2D, e.z * R2D];
  }
  const qOfEuler = (d) => new (T().Quaternion)().setFromEuler(new (T().Euler)(d[0] * D2R, d[1] * D2R, d[2] * D2R, 'XYZ')).toArray();

  /* ============================ 2. ポーズ行列・コンストレイント・IK ============================ */
  const CON_TYPES = {
    copyloc: ['位置コピー', { axes: [true, true, true], offset: [0, 0, 0] }],
    copyrot: ['回転コピー', { axes: [true, true, true] }],
    copyscale: ['拡大コピー', { axes: [true, true, true] }],
    limit: ['範囲制限', { loc: [null, null, null], rot: [null, null, null], scale: [null, null, null] }],
    track: ['ダンプトラック', { axis: 'Y' }],
  };
  const topoOrder = (rig) => {
    const out = [];
    const seen = new Set();
    const ids = new Set(rig.bones.map((b) => b.id));
    const visit = (b, depth) => {
      if (seen.has(b.id) || depth > 512) return;
      const p = b.parent != null && ids.has(b.parent) ? boneById(rig, b.parent) : null;
      if (p) visit(p, depth + 1);
      if (seen.has(b.id)) return;
      seen.add(b.id);
      out.push(b);
    };
    for (const b of rig.bones) visit(b, 0);
    return out;
  };
  function clampQ(qa, lim) {
    if (!lim || (!lim[0] && !lim[1] && !lim[2])) return qa;
    const e = eulerOfQ(qa);
    let ch = false;
    for (let i = 0; i < 3; i++) if (lim[i] && lim[i].length === 2) {
      const c = clamp(e[i], Math.min(lim[i][0], lim[i][1]), Math.max(lim[i][0], lim[i][1]));
      if (c !== e[i]) { e[i] = c; ch = true; }
    }
    return ch ? qOfEuler(e) : qa;
  }
  // 親の「休めからの差」行列(Dp)から、継承設定(回転・拡大を引き継ぐか)を反映する
  function inheritD(b, Dp) {
    if (b.inheritRot !== false && b.inheritScale !== false) return Dp;
    const THREE = T();
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    Dp.decompose(p, q, s);
    if (b.inheritRot === false) q.identity();
    if (b.inheritScale === false) s.set(1, 1, 1);
    return new THREE.Matrix4().compose(p, q, s);
  }
  const localMat = (b, p, q) => new (T().Matrix4)().compose(b.conn ? new (T().Vector3)() : v3(p.t), qd(q || p.q), v3(p.s));
  const EULER_AX = ['x', 'y', 'z'];

  // 1つのコンストレイントを適用する。ownerM / targetM は同じ空間(ボーン: アーマチュア空間、オブジェクト: ワールド)の行列。返すのは新しい ownerM
  function applyCon(c, ownerM, targetM) {
    const THREE = T();
    const infl = clamp(num(c.influence, 1), 0, 1);
    if (!c.on || infl <= 0) return ownerM;
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    ownerM.decompose(p, q, s);
    const P = c.p || {};
    const out = { p: p.clone(), q: q.clone(), s: s.clone() };
    const tp = new THREE.Vector3(), tq = new THREE.Quaternion(), ts = new THREE.Vector3();
    if (targetM) targetM.decompose(tp, tq, ts);
    if (c.type === 'copyloc' && targetM) {
      const ax = P.axes || [true, true, true];
      const off = P.offset || [0, 0, 0];
      for (let i = 0; i < 3; i++) if (ax[i]) out.p.setComponent(i, p.getComponent(i) + (tp.getComponent(i) + off[i] - p.getComponent(i)) * infl);
    } else if (c.type === 'copyrot' && targetM) {
      const ax = P.axes || [true, true, true];
      const eo = new THREE.Euler().setFromQuaternion(q, 'XYZ');
      const et = new THREE.Euler().setFromQuaternion(tq, 'XYZ');
      const en = new THREE.Euler(ax[0] ? et.x : eo.x, ax[1] ? et.y : eo.y, ax[2] ? et.z : eo.z, 'XYZ');
      out.q = q.clone().slerp(new THREE.Quaternion().setFromEuler(en), infl);
    } else if (c.type === 'copyscale' && targetM) {
      const ax = P.axes || [true, true, true];
      for (let i = 0; i < 3; i++) if (ax[i]) out.s.setComponent(i, s.getComponent(i) + (ts.getComponent(i) - s.getComponent(i)) * infl);
    } else if (c.type === 'limit') {
      for (let i = 0; i < 3; i++) {
        const r = P.loc && P.loc[i];
        if (r && r.length === 2) out.p.setComponent(i, p.getComponent(i) + (clamp(p.getComponent(i), Math.min(r[0], r[1]), Math.max(r[0], r[1])) - p.getComponent(i)) * infl);
        const sr = P.scale && P.scale[i];
        if (sr && sr.length === 2) out.s.setComponent(i, s.getComponent(i) + (clamp(s.getComponent(i), Math.min(sr[0], sr[1]), Math.max(sr[0], sr[1])) - s.getComponent(i)) * infl);
      }
      if (P.rot && P.rot.some((r) => r && r.length === 2)) {
        const eo = new THREE.Euler().setFromQuaternion(q, 'XYZ');
        const a = [eo.x * R2D, eo.y * R2D, eo.z * R2D];
        for (let i = 0; i < 3; i++) if (P.rot[i] && P.rot[i].length === 2) a[i] = clamp(a[i], Math.min(P.rot[i][0], P.rot[i][1]), Math.max(P.rot[i][0], P.rot[i][1]));
        out.q = q.clone().slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(a[0] * D2R, a[1] * D2R, a[2] * D2R, 'XYZ')), infl);
      }
    } else if (c.type === 'track' && targetM) {
      const ax = String(P.axis || 'Y');
      const sign = ax.startsWith('-') ? -1 : 1;
      const k = 'XYZ'.indexOf(ax.replace('-', ''));
      const local = new THREE.Vector3(); local.setComponent(k < 0 ? 1 : k, sign);
      const cur = local.clone().applyQuaternion(q).normalize();
      const dir = tp.clone().sub(p);
      if (dir.lengthSq() > 1e-14) {
        dir.normalize();
        const r = new THREE.Quaternion().setFromUnitVectors(cur, dir);
        out.q = q.clone().slerp(r.multiply(q), infl);
      }
    } else return ownerM;
    return new THREE.Matrix4().compose(out.p, out.q.normalize(), out.s);
  }

  // ターゲットの行列(参照 {type:'bone', id:アーマチュアid, bone:ボーンid} / {type:'obj', id})を、基準空間 base で返す
  const worldOf = (e) => { e.mesh.updateWorldMatrix(true, false); return e.mesh.matrixWorld.clone(); };
  const SOLVING = new Set();
  function targetMatrix(ref, ctx) {
    if (!ref) return null;
    const THREE = T();
    if (ref.type === 'bone') {
      const ae = ext.core.entry(ref.id);
      if (!ae || !isArm(ae) || !rigOf(ae)) return null;
      let Mt;
      if (ref.id === ctx.armId) Mt = ctx.prev && ctx.prev.get(ref.bone);
      else if (!SOLVING.has(ref.id)) { const s = solveRig(ae); Mt = s && s.M.get(ref.bone); }
      if (!Mt) return null;
      const wa = worldOf(ae).multiply(Mt); // ワールド
      return ctx.space === 'world' ? wa : ctx.invWa.clone().multiply(wa);
    }
    if (ref.type === 'obj') {
      const oe = ext.core.entry(ref.id);
      if (!oe) return null;
      const w = worldOf(oe);
      return ctx.space === 'world' ? w : ctx.invWa.clone().multiply(w);
    }
    return null;
  }

  // ポーズ(ボーンのローカル)から、各ボーンのアーマチュア空間の行列を作る。ov: IK が上書きするローカル回転 Map(id→q)
  function evalPose(e, rig, ov, prev) {
    const THREE = T();
    const M = new Map();
    const Dm = new Map();
    const Wa = worldOf(e);
    const ctx = { armId: e.id, prev, space: 'arm', invWa: Wa.clone().invert() };
    for (const b of topoOrder(rig)) {
      const rest = restMatrix(b);
      const p = rig.pose[b.id] || { t: [0, 0, 0], q: IQ, s: ONE };
      let q = ov && ov.has(b.id) ? ov.get(b.id) : p.q;
      q = clampQ(q, b.lim);
      const L = localMat(b, p, q);
      const Dp = b.parent != null && Dm.has(b.parent) ? inheritD(b, Dm.get(b.parent)) : new THREE.Matrix4();
      let Mb = Dp.clone().multiply(rest).multiply(L);
      for (const c of rig.cons) {
        if (!c.owner || c.owner.type !== 'bone' || c.owner.bone !== b.id || !c.on) continue;
        const tm = c.type === 'limit' ? null : targetMatrix(c.target, ctx);
        Mb = applyCon(c, Mb, tm);
      }
      M.set(b.id, Mb);
      Dm.set(b.id, Mb.clone().multiply(rest.clone().invert()));
    }
    return { M, Dm };
  }

  /* ---- IK ---- */
  const IK_DEF = () => ({ id: 0, bone: null, chain: 2, target: null, pole: null, poleAngle: 0, iter: 20, tol: 0.001, influence: 1, on: true, solver: 'auto', name: 'IK' });
  function chainOf(rig, tipId, n) {
    const ch = [];
    let b = boneById(rig, tipId);
    while (b && ch.length < n) {
      ch.unshift(b);
      b = b.parent != null ? boneById(rig, b.parent) : null;
    }
    return ch;
  }
  // ボーン b の行列を、親の D(Dp)・ローカル(t,q,s)から作る
  function boneM(b, Dp0, p, q) {
    const rest = restMatrix(b);
    return inheritD(b, Dp0).clone().multiply(rest).multiply(localMat(b, p, clampQ(q, b.lim)));
  }
  const posOf = (m) => new (T().Vector3)().setFromMatrixPosition(m);
  const tailOf = (b, M) => v3(b.tail).clone().applyMatrix4(restMatrix(b).clone().invert()).applyMatrix4(M); // 休め姿勢の tail をボーンのローカルに直し、行列で動かす
  // 解いた関節位置 pts(長さ n+1)から、各ボーンのローカル回転を順に求める
  function jointsToRotations(rig, chain, Dm, pts, fkPose, limitOn) {
    const THREE = T();
    const out = [];
    let Dparent = chain[0].parent != null && Dm.get(chain[0].parent) ? Dm.get(chain[0].parent) : new THREE.Matrix4();
    for (let i = 0; i < chain.length; i++) {
      const b = chain[i];
      const p = fkPose(b);
      const M = boneM(b, Dparent, p, p.q);
      const head = posOf(M);
      const yAxis = new THREE.Vector3().setFromMatrixColumn(M, 1).normalize();
      const want = pts[i + 1].clone().sub(head);
      let M2 = M;
      if (want.lengthSq() > 1e-14) {
        want.normalize();
        const R = new THREE.Quaternion().setFromUnitVectors(yAxis, want);
        const rot = new THREE.Matrix4().makeRotationFromQuaternion(R);
        const t0 = new THREE.Matrix4().makeTranslation(head.x, head.y, head.z);
        const t1 = new THREE.Matrix4().makeTranslation(-head.x, -head.y, -head.z);
        M2 = t0.multiply(rot).multiply(t1).multiply(M);
      }
      // ローカル = rest⁻¹ · Dp⁻¹ · M2
      const rest = restMatrix(b);
      const Dp = inheritD(b, Dparent);
      const Lm = rest.clone().invert().multiply(Dp.clone().invert()).multiply(M2);
      const pp = new THREE.Vector3(), qq = new THREE.Quaternion(), ss = new THREE.Vector3();
      Lm.decompose(pp, qq, ss);
      let qa = clampQ(qq.normalize().toArray(), b.lim);
      out.push(qa);
      const Mf = boneM(b, Dparent, p, qa);
      Dparent = Mf.clone().multiply(rest.clone().invert());
    }
    return out;
  }
  function fabrik(pts, lens, target, iter, tol) {
    const n = pts.length - 1;
    const root = pts[0].clone();
    const total = lens.reduce((a, b) => a + b, 0);
    if (target.distanceTo(root) >= total) {
      const dir = target.clone().sub(root).normalize();
      for (let i = 0; i < n; i++) pts[i + 1] = pts[i].clone().addScaledVector(dir, lens[i]);
      return;
    }
    for (let it = 0; it < iter; it++) {
      if (pts[n].distanceTo(target) < tol) break;
      pts[n] = target.clone();
      for (let i = n - 1; i >= 0; i--) pts[i] = pts[i + 1].clone().add(pts[i].clone().sub(pts[i + 1]).normalize().multiplyScalar(lens[i]));
      pts[0] = root.clone();
      for (let i = 0; i < n; i++) pts[i + 1] = pts[i].clone().add(pts[i + 1].clone().sub(pts[i]).normalize().multiplyScalar(lens[i]));
    }
  }
  function twoBone(pts, lens, target, pole) {
    const THREE = T();
    const p0 = pts[0];
    const toT = target.clone().sub(p0);
    const total = lens[0] + lens[1];
    const d = clamp(toT.length(), Math.abs(lens[0] - lens[1]) + 1e-5, total - 1e-5);
    const dir = toT.lengthSq() > 1e-14 ? toT.clone().normalize() : new THREE.Vector3(0, 1, 0);
    let hint = pole ? pole.clone().sub(p0) : pts[1].clone().sub(p0);
    hint.addScaledVector(dir, -hint.dot(dir));
    if (hint.lengthSq() < 1e-12) hint = new THREE.Vector3(1, 0, 0).addScaledVector(dir, -dir.x);
    if (hint.lengthSq() < 1e-12) hint = new THREE.Vector3(0, 0, 1);
    hint.normalize();
    const cosA = clamp((lens[0] * lens[0] + d * d - lens[1] * lens[1]) / (2 * lens[0] * d), -1, 1);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    pts[1] = p0.clone().addScaledVector(dir, cosA * lens[0]).addScaledVector(hint, sinA * lens[0]);
    pts[2] = p0.clone().addScaledVector(dir, d);
    if (toT.length() >= total) pts[2] = p0.clone().addScaledVector(dir, total);
  }
  // 極(ポール)ターゲット: 根元と先端を結ぶ軸のまわりに、中間の関節をポールの向きへ回す(+角度)
  function applyPole(pts, pole, angleDeg) {
    const THREE = T();
    const root = pts[0];
    const axis = pts[pts.length - 1].clone().sub(root);
    if (axis.lengthSq() < 1e-12) return;
    axis.normalize();
    const mid = pts[Math.floor(pts.length / 2)].clone().sub(root);
    mid.addScaledVector(axis, -mid.dot(axis));
    const pv = pole.clone().sub(root);
    pv.addScaledVector(axis, -pv.dot(axis));
    if (mid.lengthSq() < 1e-12 || pv.lengthSq() < 1e-12) return;
    mid.normalize(); pv.normalize();
    let ang = Math.acos(clamp(mid.dot(pv), -1, 1));
    if (new THREE.Vector3().crossVectors(mid, pv).dot(axis) < 0) ang = -ang;
    ang += angleDeg * D2R;
    const q = new THREE.Quaternion().setFromAxisAngle(axis, ang);
    for (let i = 1; i < pts.length - 1; i++) pts[i] = root.clone().add(pts[i].clone().sub(root).applyQuaternion(q));
  }
  const lastGood = new Map(); // ikキー → 前回うまくいった回転(収束失敗時はこれに保つ)
  // 1本のIKを解く。戻り値: Map(ボーンid → ローカル回転 q)。失敗のときは前回の値
  function solveIK(e, rig, ik, state, ctx) {
    const THREE = T();
    const chain = chainOf(rig, ik.bone, clamp(Math.round(ik.chain) || 1, 1, 32));
    if (!chain.length) return null;
    const tm = targetMatrix(ik.target, ctx);
    if (!tm) return null;
    const target = posOf(tm);
    const polePos = ik.pole ? (targetMatrix(ik.pole, ctx) ? posOf(targetMatrix(ik.pole, ctx)) : null) : null;
    const key = e.id + ':' + ik.id;
    const fk = (b) => state.pose(b);
    const Dm = state.Dm;
    const Dp0 = chain[0].parent != null && Dm.get(chain[0].parent) ? Dm.get(chain[0].parent) : new THREE.Matrix4();
    // 現在(FK)の関節位置
    const pts = [];
    const lens = [];
    let Dc = Dp0;
    for (let i = 0; i < chain.length; i++) {
      const b = chain[i];
      const p = fk(b);
      const M = boneM(b, Dc, p, p.q);
      pts.push(posOf(M));
      lens.push(Math.max(boneLen(b), 1e-6));
      if (i === chain.length - 1) pts.push(tailOf(b, M));
      Dc = M.clone().multiply(restMatrix(b).invert());
    }
    let qs;
    try {
      const solver = ik.solver || 'auto';
      if (solver === 'ccd') qs = solveCCD(rig, chain, Dp0, target, fk, ik);
      else {
        if (chain.length === 2 && (solver === 'auto' || solver === 'analytic')) twoBone(pts, lens, target, polePos);
        else {
          fabrik(pts, lens, target, Math.max(1, Math.round(ik.iter)), Math.max(1e-6, ik.tol));
          if (polePos) applyPole(pts, polePos, ik.poleAngle || 0);
        }
        if (chain.length === 2 && polePos == null && ik.poleAngle) applyPole(pts, pts[1].clone().add(new THREE.Vector3(0, 0, 0)), ik.poleAngle);
        if (chain.length === 2 && polePos && ik.poleAngle) applyPole(pts, polePos, ik.poleAngle);
        qs = jointsToRotations(rig, chain, Dm, pts, fk);
      }
      if (!qs || qs.some((q) => q.some((x) => !isFinite(x)))) throw Error('収束しませんでした');
      lastGood.set(key, qs);
    } catch (err) {
      qs = lastGood.get(key) || null; // 収束失敗: 前フレームの値に保つ
      state.warn.push(`IK「${ik.name || ik.id}」: ${err.message}(前の値のまま)`);
      if (!qs) return null;
    }
    const infl = clamp(num(ik.influence, 1), 0, 1);
    const res = new Map();
    chain.forEach((b, i) => {
      const fq = qd(fk(b).q);
      const iq = qd(qs[i]);
      res.set(b.id, fq.slerp(iq, infl).normalize().toArray());
    });
    return res;
  }
  // CCD: ローカル回転のまま関節を1つずつ回す(各軸の制限つき)
  function solveCCD(rig, chain, Dp0, target, fk, ik) {
    const THREE = T();
    const qs = chain.map((b) => fk(b).q.slice());
    const fkChain = () => {
      let Dc = Dp0;
      const Ms = [];
      chain.forEach((b, i) => {
        const M = boneM(b, Dc, fk(b), qs[i]);
        Ms.push(M);
        Dc = M.clone().multiply(restMatrix(b).invert());
      });
      return Ms;
    };
    for (let it = 0; it < Math.max(1, Math.round(ik.iter)); it++) {
      for (let i = chain.length - 1; i >= 0; i--) {
        const Ms = fkChain();
        const eff = tailOf(chain[chain.length - 1], Ms[chain.length - 1]);
        if (eff.distanceTo(target) < ik.tol) return qs;
        const head = posOf(Ms[i]);
        const a = eff.clone().sub(head);
        const c = target.clone().sub(head);
        if (a.lengthSq() < 1e-14 || c.lengthSq() < 1e-14) continue;
        const R = new THREE.Quaternion().setFromUnitVectors(a.normalize(), c.normalize());
        const t0 = new THREE.Matrix4().makeTranslation(head.x, head.y, head.z);
        const t1 = new THREE.Matrix4().makeTranslation(-head.x, -head.y, -head.z);
        const M2 = t0.multiply(new THREE.Matrix4().makeRotationFromQuaternion(R)).multiply(t1).multiply(Ms[i]);
        const b = chain[i];
        const Dp = inheritD(b, i === 0 ? Dp0 : Ms[i - 1].clone().multiply(restMatrix(chain[i - 1]).invert()));
        const Lm = restMatrix(b).invert().multiply(Dp.clone().invert()).multiply(M2);
        const pp = new THREE.Vector3(), qq = new THREE.Quaternion(), ss = new THREE.Vector3();
        Lm.decompose(pp, qq, ss);
        qs[i] = clampQ(qq.normalize().toArray(), b.lim);
      }
    }
    return qs;
  }

  /* ---- アーマチュア全体を解く ---- */
  const SOLVE_CACHE = new Map(); // アーマチュアid → { sig, res }
  function rigSig(e, rig) {
    const parts = [JSON.stringify([rig.bones, rig.pose, rig.ik, rig.cons]), worldOf(e).elements.join(',')];
    // ターゲットの位置も署名に入れる(動いたら解き直す)
    const refs = [];
    for (const i of rig.ik) { refs.push(i.target, i.pole); }
    for (const c of rig.cons) refs.push(c.target);
    for (const r of refs) {
      if (!r) continue;
      const te = ext.core.entry(r.id);
      if (te) parts.push(worldOf(te).elements.join(','));
      if (r.type === 'bone' && te && rigOf(te) && te.id !== e.id) parts.push(JSON.stringify(rigOf(te).pose));
    }
    return parts.join('|');
  }
  function solveRig(e) {
    const rig = rigOf(e);
    if (!rig) return null;
    const sig = rigSig(e, rig);
    const c = SOLVE_CACHE.get(e.id);
    if (c && c.sig === sig) return c.res;
    if (SOLVING.has(e.id)) return c ? c.res : null;
    SOLVING.add(e.id);
    try {
      const THREE = T();
      const Wa = worldOf(e);
      const ctx = { armId: e.id, prev: null, space: 'arm', invWa: Wa.clone().invert() };
      let st = evalPose(e, rig, null, null);
      const ov = new Map();
      const warn = [];
      for (const ik of rig.ik) {
        if (!ik.on || !boneById(rig, ik.bone) || !ik.target) continue;
        ctx.prev = st.M;
        const state = { Dm: st.Dm, warn, pose: (b) => ({ t: (rig.pose[b.id] || {}).t || ZERO, s: (rig.pose[b.id] || {}).s || ONE, q: ov.has(b.id) ? ov.get(b.id) : (rig.pose[b.id] || {}).q || IQ }) };
        const r = solveIK(e, rig, ik, state, ctx);
        if (r) {
          for (const [id, q] of r) ov.set(id, q);
          st = evalPose(e, rig, ov, st.M);
        }
      }
      const fin = evalPose(e, rig, ov, st.M);
      const skin = new Map();
      for (const b of rig.bones) skin.set(b.id, fin.M.get(b.id).clone().multiply(restMatrix(b).invert()));
      const res = { M: fin.M, Dm: fin.Dm, skin, warn, sig, Wa };
      void THREE;
      SOLVE_CACHE.set(e.id, { sig, res });
      return res;
    } finally {
      SOLVING.delete(e.id);
    }
  }

  /* ============================ 3. スキニング・自動ウェイト ============================ */
  // メッシュの重み e.x.rig.vg = { ボーンid: [[頂点番号, 重み], …] }。頂点ごとに最大4影響・合計1に整える
  const vgOf = (e) => (e && e.x && e.x.rig && e.x.rig.vg ? e.x.rig.vg : null);
  function influences(e, n) {
    const vg = vgOf(e);
    if (!vg) return null;
    const arr = new Array(n);
    for (const bid of Object.keys(vg)) for (const [vi, w] of vg[bid]) if (w > 0 && vi < n) (arr[vi] || (arr[vi] = [])).push([+bid, w]);
    for (let i = 0; i < n; i++) {
      const a = arr[i];
      if (!a) continue;
      a.sort((p, q) => q[1] - p[1]);
      if (a.length > SKIN_INFL) a.length = SKIN_INFL; // 変形の計算は8つまで(ウェイトペイントで描く時は MAX_INFL=4 のまま)
      const s = a.reduce((t2, x) => t2 + x[1], 0);
      if (s > 1) for (const x of a) x[1] /= s;
    }
    return arr;
  }
  // 線形ブレンドスキニング(CPU)。メッシュのローカル空間 → アーマチュア空間 → ボーン行列 → 戻す
  function skinVerts(e, ae, verts, warn) {
    const rig = rigOf(ae);
    const sol = solveRig(ae);
    const infl = influences(e, verts.length);
    if (!rig || !sol || !infl) return verts;
    if (verts.length > VERT_WARN && warn) warn.push(`頂点が${verts.length}個あります。スキニングが重くなることがあります`);
    const THREE = T();
    e.mesh.updateWorldMatrix(true, false);
    const Wm = e.mesh.matrixWorld;
    const toMesh = Wm.clone().invert().multiply(sol.Wa);
    const toArm = sol.Wa.clone().invert().multiply(Wm);
    const B = new Map();
    for (const b of rig.bones) {
      const S = sol.skin.get(b.id);
      if (S) B.set(b.id, new THREE.Matrix4().multiplyMatrices(toMesh, S).multiply(toArm).elements);
    }
    const out = new Array(verts.length);
    for (let i = 0; i < verts.length; i++) {
      const a = infl[i];
      const v = verts[i];
      if (!a) { out[i] = v.slice(); continue; }
      let x = 0, y = 0, z = 0, ws = 0;
      for (const [bid, w] of a) {
        const m = B.get(bid);
        if (!m) continue;
        x += w * (m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12]);
        y += w * (m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13]);
        z += w * (m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]);
        ws += w;
      }
      const rest = Math.max(0, 1 - ws);
      out[i] = [x + rest * v[0], y + rest * v[1], z + rest * v[2]];
    }
    return out;
  }
  // 「アーマチュア」モディファイア(スタック先頭に固定): 重みとアーマチュアのポーズで頂点を動かす
  function modArmature(m, p, warn, entry) {
    const ae = p && p.arm != null ? ext.core.entry(p.arm) : null;
    if (!ae || !isArm(ae) || !rigOf(ae)) {
      warn.push('アーマチュア: 対象のアーマチュアがありません');
      return m;
    }
    if (!entry) return m;
    const v = skinVerts(entry, ae, m.v, warn);
    return v === m.v ? m : Object.assign({}, m, { v, _t: null });
  }

  /* ---- 重みの操作(頂点ごとの {ボーンid: 重み} の配列 = vw で扱い、vg に書き戻す) ---- */
  function vwFromVG(e) {
    const n = e.em.v.length;
    const vw = new Array(n);
    for (let i = 0; i < n; i++) vw[i] = null;
    const vg = vgOf(e) || {};
    for (const bid of Object.keys(vg)) for (const [vi, w] of vg[bid]) if (vi < n && w > 0) (vw[vi] || (vw[vi] = {}))[bid] = w;
    return vw;
  }
  function vgFromVW(vw) {
    const vg = {};
    for (let i = 0; i < vw.length; i++) {
      const o = vw[i];
      if (!o) continue;
      for (const bid of Object.keys(o)) if (o[bid] > 1e-4) (vg[bid] || (vg[bid] = [])).push([i, +o[bid].toFixed(4)]);
    }
    return vg;
  }
  // 影響を4つまでにして、合計を1にそろえる。locks: ロックされたボーンは変えない。keep: 直前に描いたボーン(その値は保ち、ほかを調整する。ほかに重みがなければ、合計は1未満のままにする)
  function limitNorm(o, locks, keep) {
    if (!o) return null;
    let ks = Object.keys(o).filter((k) => o[k] > 1e-4);
    if (ks.length > MAX_INFL) {
      ks.sort((a, b) => (locks && locks[b] ? 1 : 0) - (locks && locks[a] ? 1 : 0) || (b === keep ? 1 : 0) - (a === keep ? 1 : 0) || o[b] - o[a]);
      for (const k of ks.slice(MAX_INFL)) delete o[k];
      ks = ks.slice(0, MAX_INFL);
    }
    const fixed = (k) => (locks && locks[k]) || k === keep;
    const fixedSum = ks.filter(fixed).reduce((s, k) => s + o[k], 0);
    const free = ks.filter((k) => !fixed(k));
    const fs = free.reduce((s, k) => s + o[k], 0);
    if (!free.length || fs <= 1e-9) {
      if (fixedSum > 1) for (const k of ks) o[k] /= fixedSum;
      else if (keep == null && fixedSum > 1e-9 && fixedSum < 1) for (const k of ks) o[k] /= fixedSum; // 全体の正規化では、1つだけでも合計を1にする
      return ks.length ? o : null;
    }
    const target = Math.max(0, 1 - fixedSum);
    for (const k of free) o[k] = (o[k] / fs) * target;
    return o;
  }
  const adjacency = (em) => {
    const adj = em.v.map(() => new Set());
    for (const f of em.f) for (let i = 0; i < f.length; i++) { adj[f[i]].add(f[(i + 1) % f.length]); adj[f[(i + 1) % f.length]].add(f[i]); }
    return adj;
  };
  const segDist = (p, a, b) => {
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
    const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
    const t = l2 > 1e-12 ? clamp((ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2, 0, 1) : 0;
    const dx = p[0] - (a[0] + ab[0] * t), dy = p[1] - (a[1] + ab[1] * t), dz = p[2] - (a[2] + ab[2] * t);
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  };
  // 自動ウェイト: ボーン線分までの距離 + エンベロープ(半径) + ガウス平滑
  function autoWeights(e, ae, o) {
    o = o || {};
    const rig = rigOf(ae);
    const THREE = T();
    e.mesh.updateWorldMatrix(true, false);
    ae.mesh.updateWorldMatrix(true, false);
    const toArm = ae.mesh.matrixWorld.clone().invert().multiply(e.mesh.matrixWorld);
    const bones = rig.bones.filter((b) => b.deform !== false);
    const n = e.em.v.length;
    const P = e.em.v.map((v) => v3(v).applyMatrix4(toArm).toArray());
    const seg = bones.map((b) => ({ id: b.id, a: b.head, b: b.tail, len: Math.max(boneLen(b), 1e-4), env: (rig.env && rig.env[b.id]) || 0 }));
    let vw = new Array(n);
    for (let i = 0; i < n; i++) {
      const o2 = {};
      let best = null, bd = 1e9, sum = 0;
      for (const s of seg) {
        const d = segDist(P[i], s.a, s.b);
        if (d < bd) { bd = d; best = s.id; }
        const r0 = s.env > 0 ? s.env : s.len * 0.3; // エンベロープ(この半径の中は強く効く)
        const sg = Math.max(s.len * 0.7, 0.02);
        const w = d <= r0 ? 1 : Math.exp(-(((d - r0) / sg) ** 2));
        if (w > 1e-3) { o2[s.id] = w; sum += w; }
      }
      if (sum < 1e-6 && best != null) o2[best] = 1;
      vw[i] = limitNorm(o2, null);
    }
    // ガウス平滑(隣の頂点と混ぜる)
    const adj = adjacency(e.em);
    const iters = o.smooth == null ? 3 : o.smooth;
    for (let it = 0; it < iters; it++) {
      const nv = new Array(n);
      for (let i = 0; i < n; i++) {
        const acc = {};
        const self = vw[i] || {};
        for (const k of Object.keys(self)) acc[k] = (acc[k] || 0) + self[k] * 2;
        let cnt = 2;
        for (const j of adj[i]) {
          const nb = vw[j];
          if (!nb) continue;
          cnt++;
          for (const k of Object.keys(nb)) acc[k] = (acc[k] || 0) + nb[k];
        }
        for (const k of Object.keys(acc)) acc[k] /= cnt;
        nv[i] = limitNorm(acc, null);
      }
      vw = nv;
    }
    e.x.rig = e.x.rig || {};
    e.x.rig.vg = vgFromVW(vw);
    return vw;
  }

  /* ---- トポロジー変更に追従: 近い頂点から重みを引き継ぐ ---- */
  function transferWeights(entry, oldEm, newEm) {
    const vg = vgOf(entry);
    if (!vg || !oldEm || !newEm) return;
    const vwOld = new Array(oldEm.v.length).fill(null);
    for (const bid of Object.keys(vg)) for (const [vi, w] of vg[bid]) if (vi < vwOld.length) (vwOld[vi] || (vwOld[vi] = {}))[bid] = w;
    // 空間ハッシュ
    let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const v of oldEm.v) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], v[k]); mx[k] = Math.max(mx[k], v[k]); }
    const size = Math.max(1e-6, Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / Math.max(4, Math.cbrt(oldEm.v.length) * 1.5));
    const key = (v) => Math.floor(v[0] / size) + ',' + Math.floor(v[1] / size) + ',' + Math.floor(v[2] / size);
    const grid = new Map();
    oldEm.v.forEach((v, i) => {
      const k = key(v);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    const nearest = (v) => {
      let best = -1, bd = Infinity;
      const cx = Math.floor(v[0] / size), cy = Math.floor(v[1] / size), cz = Math.floor(v[2] / size);
      for (let r = 0; r < 6 && best < 0; r++) {
        for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) {
          const l = grid.get(x + ',' + y + ',' + z);
          if (!l) continue;
          for (const i of l) {
            const o = oldEm.v[i];
            const d = (o[0] - v[0]) ** 2 + (o[1] - v[1]) ** 2 + (o[2] - v[2]) ** 2;
            if (d < bd) { bd = d; best = i; }
          }
        }
      }
      if (best < 0) for (let i = 0; i < oldEm.v.length; i++) {
        const o = oldEm.v[i];
        const d = (o[0] - v[0]) ** 2 + (o[1] - v[1]) ** 2 + (o[2] - v[2]) ** 2;
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    };
    const vwNew = newEm.v.map((v, i) => {
      let src = -1;
      const o = oldEm.v[i];
      if (o && Math.abs(o[0] - v[0]) + Math.abs(o[1] - v[1]) + Math.abs(o[2] - v[2]) < 1e-6) src = i; // 同じ番号で動いていなければそのまま
      else src = nearest(v);
      return src >= 0 && vwOld[src] ? Object.assign({}, vwOld[src]) : null;
    });
    entry.x.rig.vg = vgFromVW(vwNew);
  }

  /* ============================ 4. 表示(ボーン) ============================ */
  // 画面だけの状態(保存しない): 選択中のボーン
  const RG = { sel: new Map(), active: new Map(), mode: null };
  const selOf = (id) => { if (!RG.sel.has(id)) RG.sel.set(id, new Set()); return RG.sel.get(id); };
  const activeBone = (id) => RG.active.get(id) || null;
  const DISP = new Map(); // アーマチュアid → { g, meshes: Map(boneId → Mesh), disp, front }
  const GEO = {};
  function mergeGeos(list) {
    const THREE = T();
    const pos = [];
    for (const g0 of list) {
      const g = g0.index ? g0.toNonIndexed() : g0;
      pos.push(...g.attributes.position.array);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
  }
  function boneGeo(kind) {
    if (GEO[kind]) return GEO[kind];
    const THREE = T();
    let g;
    if (kind === 'stick') g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    else if (kind === 'ball') g = mergeGeos([new THREE.SphereGeometry(0.5, 12, 8), new THREE.BoxGeometry(0.4, 1, 0.4).translate(0, 0.5, 0)]);
    else {
      const w = 0.5;
      const A = [0, 0, 0], B = [0, 1, 0], C = [w, 0.12, 0], D = [0, 0.12, w], E = [-w, 0.12, 0], F = [0, 0.12, -w];
      const tris = [[A, D, C], [A, E, D], [A, F, E], [A, C, F], [B, C, D], [B, D, E], [B, E, F], [B, F, C]];
      g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
      g.computeVertexNormals();
    }
    GEO[kind] = g;
    return g;
  }
  const COL = { norm: 0x8fa9d6, sel: 0xff9a3c, act: 0xffd24d, ik: 0xb58cff, nodef: 0x8a8a8a };
  function ensureDisp(e) {
    const THREE = T();
    let d = DISP.get(e.id);
    if (!d) {
      const g = new THREE.Group();
      g.name = 'rig-display';
      e.mesh.add(g);
      d = { g, meshes: new Map(), disp: null, front: null };
      DISP.set(e.id, d);
    }
    if (d.g.parent !== e.mesh) e.mesh.add(d.g);
    return d;
  }
  function clearDisp(e) {
    const d = DISP.get(e.id);
    if (!d) return;
    for (const m of d.meshes.values()) { if (m.material) m.material.dispose(); }
    if (d.g.parent) d.g.parent.remove(d.g);
    DISP.delete(e.id);
  }
  // 画面のボーンを、現在の行列に合わせる。editRest = true のときは休め姿勢(ボーン編集)
  function updateDisp(e, sol, editRest) {
    const rig = rigOf(e);
    if (!rig) return;
    const THREE = T();
    const d = ensureDisp(e);
    const kind = rig.display || 'octa';
    if (d.disp !== kind || d.front !== !!rig.front) {
      for (const m of d.meshes.values()) { d.g.remove(m); m.material.dispose(); }
      d.meshes.clear();
      d.disp = kind;
      d.front = !!rig.front;
    }
    const ids = new Set(rig.bones.map((b) => b.id));
    for (const [id, m] of [...d.meshes]) if (!ids.has(id)) { d.g.remove(m); m.material.dispose(); if (m.userData.unpick) m.userData.unpick(); d.meshes.delete(id); }
    const sel = selOf(e.id);
    const act = activeBone(e.id);
    const ikTips = new Set(rig.ik.filter((i) => i.on).map((i) => i.bone));
    for (const b of rig.bones) {
      let m = d.meshes.get(b.id);
      if (!m) {
        m = new THREE.Mesh(boneGeo(kind), new THREE.MeshBasicMaterial({ color: COL.norm, depthTest: !rig.front, transparent: !!rig.front, opacity: rig.front ? 0.9 : 1 }));
        m.matrixAutoUpdate = false;
        m.frustumCulled = false;
        m.renderOrder = rig.front ? 999 : 0;
        m.userData.boneId = b.id;
        m.userData.armId = e.id;
        d.g.add(m);
        d.meshes.set(b.id, m);
        m.userData.unpick = ext.pick.register(m, e.id);
        const wire = new THREE.LineSegments(new THREE.EdgesGeometry(boneGeo(kind), 20), new THREE.LineBasicMaterial({ color: 0x1b2433, depthTest: !rig.front, transparent: true, opacity: 0.8 }));
        wire.matrixAutoUpdate = true;
        wire.renderOrder = rig.front ? 1000 : 0;
        m.add(wire);
      }
      const len = Math.max(boneLen(b), 1e-4);
      const base = editRest || !sol ? restMatrix(b) : sol.M.get(b.id) || restMatrix(b);
      const wd = kind === 'octa' ? len * 0.22 : kind === 'ball' ? Math.min(len * 0.25, 0.08) : Math.min(len * 0.12, 0.03);
      m.matrix.copy(base).multiply(new THREE.Matrix4().makeScale(wd, len, wd));
      m.matrixWorldNeedsUpdate = true;
      const isSel = sel.has(b.id);
      m.visible = !isHid(rig, b.id);
      m.material.color.setHex(act === b.id ? COL.act : isSel ? COL.sel : ikTips.has(b.id) ? COL.ik : b.deform === false ? COL.nodef : COL.norm);
    }
  }

  /* ---- 種別「アーマチュア」 ---- */
  const ICON_ARM = '<path d="M6 18l7-9 3 3-9 7zM13 9l2.5-4 3.5 3.5-4 2.5"/><circle cx="6" cy="18" r="1.4"/>';
  ext.kinds.register('armature', {
    label: 'アーマチュア', type: 'armature', icon: ICON_ARM, addable: true,
    create(e) {
      ensureRig(e);
      const d = ensureDisp(e);
      void d;
      updateDisp(e, solveRig(e), false);
    },
    dispose(e) {
      clearDisp(e);
      SOLVE_CACHE.delete(e.id);
    },
  });

  /* ============================ 5. ボーン編集・ポーズ・評価 ============================ */
  const UI = { refresh() {} };
  const entries = () => ext.core.entries();
  const activeEntry = () => {
    const s = ext.objects.selection();
    return s.active != null ? ext.core.entry(s.active) : null;
  };
  const activeArm = () => {
    const e = activeEntry();
    return isArm(e) ? e : null;
  };
  const armEntries = () => entries().filter(isArm);
  function commitRig(label) {
    ext.history.commit(label);
    ext.viewport.invalidate();
    UI.refresh();
  }
  const selBones = (e) => {
    const rig = rigOf(e);
    const s = selOf(e.id);
    for (const id of [...s]) if (!rig.bones.some((b) => b.id === id)) s.delete(id);
    return rig.bones.filter((b) => s.has(b.id));
  };
  function fixConnected(rig) {
    for (const b of topoOrder(rig)) {
      if (!b.conn || b.parent == null) continue;
      const p = boneById(rig, b.parent);
      if (p) b.head = p.tail.slice();
    }
  }
  function selectBone(e, id, add) {
    const s = selOf(e.id);
    if (!add) s.clear();
    if (id != null) {
      if (add && s.has(id)) s.delete(id);
      else s.add(id);
      RG.active.set(e.id, s.has(id) ? id : [...s][0] || null);
    } else RG.active.set(e.id, null);
    ext.viewport.invalidate();
    UI.refresh();
  }

  /* ---- ボーン編集の操作 ---- */
  function addBone(e, o) {
    const rig = ensureRig(e);
    const act = boneById(rig, activeBone(e.id));
    const b = newBone(rig, Object.assign({ name: uniqueBoneName(rig, 'ボーン') }, o || {}));
    if (!o && act) {
      b.head = act.tail.slice();
      b.tail = [act.tail[0], act.tail[1] + Math.max(0.3, boneLen(act) * 0.6), act.tail[2]];
    }
    rig.bones.push(b);
    selectBone(e, b.id, false);
    return b;
  }
  function extrudeBone(e) {
    const rig = ensureRig(e);
    const sel = selBones(e);
    if (!sel.length) return null;
    const out = [];
    for (const p of sel) {
      const dir = v3(p.tail).sub(v3(p.head));
      const len = Math.max(dir.length(), 0.1);
      dir.normalize();
      const nb = newBone(rig, { name: uniqueBoneName(rig, p.name.replace(/\.\d{3}$/, '')), parent: p.id, conn: true, head: p.tail.slice(), tail: v3(p.tail).addScaledVector(dir, len * 0.8).toArray(), roll: p.roll });
      rig.bones.push(nb);
      out.push(nb);
    }
    selOf(e.id).clear();
    for (const b of out) selOf(e.id).add(b.id);
    RG.active.set(e.id, out[0].id);
    return out;
  }
  function splitBone(e, n) {
    const rig = ensureRig(e);
    const sel = selBones(e);
    n = clamp(Math.round(n) || 2, 2, 16);
    let made = 0;
    for (const b of sel) {
      const h = v3(b.head);
      const t = v3(b.tail);
      const kids = childrenOfBone(rig, b.id);
      let prev = b;
      const origTail = b.tail.slice();
      b.tail = h.clone().lerp(t, 1 / n).toArray();
      for (let i = 1; i < n; i++) {
        const nb = newBone(rig, { name: uniqueBoneName(rig, b.name.replace(/\.\d{3}$/, '')), parent: prev.id, conn: true, head: prev.tail.slice(), tail: i === n - 1 ? origTail : h.clone().lerp(t, (i + 1) / n).toArray(), roll: b.roll, deform: b.deform, inheritRot: b.inheritRot, inheritScale: b.inheritScale });
        rig.bones.push(nb);
        prev = nb;
        made++;
      }
      for (const k of kids) k.parent = prev.id;
    }
    return made;
  }
  function pruneBoneRefs(e, ids) {
    const rig = rigOf(e);
    const gone = new Set(ids);
    for (const id of ids) delete rig.pose[id];
    rig.ik = rig.ik.filter((i) => !gone.has(i.bone) && !(i.target && i.target.type === 'bone' && i.target.id === e.id && gone.has(i.target.bone)));
    for (const i of rig.ik) if (i.pole && i.pole.type === 'bone' && i.pole.id === e.id && gone.has(i.pole.bone)) i.pole = null;
    rig.cons = rig.cons.filter((c) => !(c.owner && c.owner.type === 'bone' && gone.has(c.owner.bone)) && !(c.target && c.target.type === 'bone' && c.target.id === e.id && gone.has(c.target.bone)));
    for (const k of Object.keys(rig.env || {})) if (gone.has(+k)) delete rig.env[k];
    for (const lib of rig.lib) for (const id of ids) delete lib.pose[id];
    // 重みもほかのメッシュから取り除く
    for (const m of entries()) {
      const mr = m.x && m.x.rig;
      if (!mr || !mr.vg) continue;
      const bound = m.mods.some((x) => x.type === 'armature' && x.p.arm === e.id);
      if (bound) for (const id of ids) delete mr.vg[id];
    }
  }
  function deleteBones(e, ids) {
    const rig = ensureRig(e);
    const set = new Set(ids);
    for (const b of rig.bones) if (b.parent != null && set.has(b.parent) && !set.has(b.id)) {
      const p = boneById(rig, b.parent);
      b.parent = p ? p.parent : null; // 子は、消すボーンの親につなぎ直す
      b.conn = false;
    }
    rig.bones = rig.bones.filter((b) => !set.has(b.id));
    pruneBoneRefs(e, [...set]);
    for (const id of set) selOf(e.id).delete(id);
    if (set.has(activeBone(e.id))) RG.active.set(e.id, null);
  }
  function duplicateBones(e, ids) {
    const rig = ensureRig(e);
    const src = rig.bones.filter((b) => ids.includes(b.id));
    const map = new Map();
    const made = [];
    for (const b of src) {
      const nb = Object.assign(clone(b), { id: idOf(rig.bones), name: uniqueBoneName(rig, b.name) });
      rig.bones.push(nb);
      map.set(b.id, nb.id);
      made.push(nb);
    }
    for (const nb of made) {
      const orig = src.find((b) => map.get(b.id) === nb.id);
      nb.parent = orig.parent != null && map.has(orig.parent) ? map.get(orig.parent) : orig.parent;
      if (orig.parent != null && !map.has(orig.parent)) nb.conn = false;
      const p = rig.pose[orig.id];
      if (p) rig.pose[nb.id] = clone(p);
    }
    selOf(e.id).clear();
    for (const nb of made) selOf(e.id).add(nb.id);
    RG.active.set(e.id, made.length ? made[0].id : null);
    return made;
  }
  // ミラー(X軸): 選択したボーンの左右反対側にボーンを作る。名前は .L/.R
  function mirrorBones(e, ids) {
    const rig = ensureRig(e);
    const src = rig.bones.filter((b) => ids.includes(b.id));
    const map = new Map();
    const made = [];
    for (const b of src) {
      let mn = mirrorName(b.name);
      if (!mn) {
        // 左右の名前がなければ、元を .L にして、反対側を .R にする
        if (b.center !== true) { const base = b.name; b.name = base + '.L'; mn = base + '.R'; }
      }
      const nb = Object.assign(clone(b), { id: idOf(rig.bones), name: uniqueBoneName(rig, mn || b.name + '.mirror') });
      nb.head = [-b.head[0], b.head[1], b.head[2]];
      nb.tail = [-b.tail[0], b.tail[1], b.tail[2]];
      nb.roll = -b.roll;
      rig.bones.push(nb);
      map.set(b.id, nb.id);
      made.push([b, nb]);
    }
    for (const [b, nb] of made) {
      if (b.parent != null) {
        if (map.has(b.parent)) nb.parent = map.get(b.parent);
        else {
          const pm = mirrorName((boneById(rig, b.parent) || {}).name || '');
          const pb = pm ? rig.bones.find((x) => x.name === pm) : null;
          nb.parent = pb ? pb.id : b.parent;
          if (!pb && Math.abs((boneById(rig, b.parent) || { tail: [1] }).tail[0]) > 1e-4) nb.conn = false;
        }
      }
      const p = rig.pose[b.id];
      if (p) rig.pose[nb.id] = { t: [-p.t[0], p.t[1], p.t[2]], q: [p.q[0], -p.q[1], -p.q[2], p.q[3]], s: p.s.slice() };
    }
    fixConnected(rig);
    selOf(e.id).clear();
    for (const [, nb] of made) selOf(e.id).add(nb.id);
    RG.active.set(e.id, made.length ? made[0][1].id : null);
    return made.map((m) => m[1]);
  }
  function setBoneParent(e, ids, pid, conn) {
    const rig = ensureRig(e);
    for (const id of ids) {
      if (id === pid) continue;
      if (pid != null && boneDescendants(rig, id).includes(pid)) { NOTE('親の循環はつくれません'); return false; }
      const b = boneById(rig, id);
      b.parent = pid;
      b.conn = pid != null && !!conn;
    }
    fixConnected(rig);
    return true;
  }
  function toggleConnect(e, ids) {
    const rig = ensureRig(e);
    const bs = rig.bones.filter((b) => ids.includes(b.id) && b.parent != null);
    if (!bs.length) return false;
    const on = !bs.every((b) => b.conn);
    for (const b of bs) b.conn = on;
    fixConnected(rig);
    return true;
  }

  /* ---- ボーンの選択・表示の操作(Blender と同じキー) ---- */
  const isHid = (rig, id) => !!(rig.hide && rig.hide.includes(id));
  function hideBones(e, ids) {
    const rig = ensureRig(e);
    rig.hide = [...new Set([...(rig.hide || []), ...ids])];
    for (const id of ids) selOf(e.id).delete(id);
    if (!selOf(e.id).has(RG.active.get(e.id))) RG.active.set(e.id, [...selOf(e.id)][0] || null);
  }
  function revealBones(e) {
    const rig = ensureRig(e);
    const had = (rig.hide || []).filter((id) => rig.bones.some((b) => b.id === id));
    rig.hide = [];
    for (const id of had) selOf(e.id).add(id); // 表示したボーンは選択状態にする(Blender と同じ)
    return had.length;
  }
  function invertSel(e) {
    const rig = ensureRig(e);
    const s = selOf(e.id);
    const now = new Set(rig.bones.filter((b) => !isHid(rig, b.id) && !s.has(b.id)).map((b) => b.id));
    s.clear();
    for (const id of now) s.add(id);
    RG.active.set(e.id, [...s][0] || null);
  }
  // [ = 親を選ぶ / ] = 子を選ぶ(Shift で今の選択に足す)
  function selectRelative(e, dir, extend) {
    const rig = ensureRig(e);
    const s = selOf(e.id);
    const out = new Set(extend ? s : []);
    let any = false;
    for (const b of rig.bones) {
      if (!s.has(b.id)) continue;
      if (dir === 'parent') { if (b.parent != null && !isHid(rig, b.parent)) { out.add(b.parent); any = true; } }
      else for (const c of rig.bones) if (c.parent === b.id && !isHid(rig, c.id)) { out.add(c.id); any = true; }
    }
    if (!any) return false;
    s.clear();
    for (const id of out) s.add(id);
    const nw = [...out].filter((id) => !(extend && false));
    RG.active.set(e.id, nw[nw.length - 1] || null);
    return true;
  }
  // L = マウスの下のボーンとつながったボーンを全部選ぶ
  function selectLinked(e, id, extend) {
    const rig = ensureRig(e);
    let root = id;
    for (let g = 0; g < 200; g++) { const b = boneById(rig, root); if (!b || b.parent == null) break; root = b.parent; }
    const ids = [root, ...boneDescendants(rig, root)].filter((i) => !isHid(rig, i));
    const s = selOf(e.id);
    if (!extend) s.clear();
    for (const i of ids) s.add(i);
    RG.active.set(e.id, id);
  }
  // Alt+F = ボーンの向きを逆にする(頭と先を入れ替える。親とのつながりは外れる)
  function switchDirection(e, ids) {
    const rig = ensureRig(e);
    let n = 0;
    for (const id of ids) {
      const b = boneById(rig, id);
      if (!b) continue;
      const h = b.head;
      b.head = b.tail;
      b.tail = h;
      b.conn = false;
      n++;
    }
    fixConnected(rig);
    return n;
  }
  function boneScreenSeg(e, b, sol, Wa) {
    const M = sol ? sol.M.get(b.id) : restMatrix(b);
    if (!M) return null;
    return [toScreen(posOf(M).applyMatrix4(Wa)), toScreen(tailOf(b, M).applyMatrix4(Wa))];
  }
  // ボックス選択: 四角の中に、ボーンの線(頭〜先)が少しでもかかっていれば選ぶ
  function boxSelectBones(e, bx, add) {
    const rig = rigOf(e);
    if (!rig) return;
    const sol = RG.mode === 'bone' ? null : solveRig(e);
    const Wa = worldOf(e);
    const x0 = Math.min(bx.x0, bx.x1), x1 = Math.max(bx.x0, bx.x1), y0 = Math.min(bx.y0, bx.y1), y1 = Math.max(bx.y0, bx.y1);
    const hits = [];
    for (const b of rig.bones) {
      if (isHid(rig, b.id)) continue;
      const sg = boneScreenSeg(e, b, sol, Wa);
      if (!sg) continue;
      let ok = false;
      for (let i = 0; i <= 10 && !ok; i++) {
        const x = sg[0].x + (sg[1].x - sg[0].x) * (i / 10), y = sg[0].y + (sg[1].y - sg[0].y) * (i / 10);
        ok = x >= x0 && x <= x1 && y >= y0 && y <= y1;
      }
      if (ok) hits.push(b.id);
    }
    const s = selOf(e.id);
    if (!add) s.clear();
    for (const id of hits) s.add(id);
    if (hits.length) RG.active.set(e.id, hits[hits.length - 1]);
    else if (!add) RG.active.set(e.id, null);
    ext.viewport.invalidate();
    UI.refresh();
  }

  /* ---- ポーズの操作 ---- */
  function resetPose(e, ids, parts) {
    const rig = ensureRig(e);
    parts = parts || { t: true, q: true, s: true };
    for (const id of ids) {
      const p = rig.pose[id];
      if (!p) continue;
      if (parts.t) p.t = [0, 0, 0];
      if (parts.q) p.q = [0, 0, 0, 1];
      if (parts.s) p.s = [1, 1, 1];
      if (isIdentPose(p)) delete rig.pose[id];
    }
  }
  const mirrorPose = (p) => ({ t: [-p.t[0], p.t[1], p.t[2]], q: [p.q[0], -p.q[1], -p.q[2], p.q[3]], s: p.s.slice() });
  function copyPose(e, ids) {
    const rig = rigOf(e);
    RG.clip = {};
    for (const id of ids) {
      const b = boneById(rig, id);
      if (b) RG.clip[b.name] = clone(rig.pose[id] || { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
    }
    return Object.keys(RG.clip).length;
  }
  function pastePose(e, mirror) {
    const rig = ensureRig(e);
    if (!RG.clip) return 0;
    let n = 0;
    for (const name of Object.keys(RG.clip)) {
      const dstName = mirror ? mirrorName(name) || name : name;
      const b = rig.bones.find((x) => x.name === dstName);
      if (!b) continue;
      rig.pose[b.id] = mirror ? mirrorPose(RG.clip[name]) : clone(RG.clip[name]);
      n++;
    }
    return n;
  }
  const poseSnapshot = (e, ids) => {
    const rig = rigOf(e);
    const r = {};
    for (const b of rig.bones) if (!ids || ids.includes(b.id)) r[b.id] = clone(rig.pose[b.id] || { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
    return r;
  };
  // ポーズライブラリ: 保存・適用・部分適用(選択ボーンだけ)・ブレンド(0〜1)
  function libSave(e, name) {
    const rig = ensureRig(e);
    const id = idOf(rig.lib);
    rig.lib.push({ id, name: name || 'ポーズ' + id, pose: poseSnapshot(e, null) });
    return id;
  }
  function libApply(e, libId, o) {
    const rig = ensureRig(e);
    const lib = rig.lib.find((l) => l.id === libId);
    if (!lib) return 0;
    o = o || {};
    const blend = clamp(o.blend == null ? 1 : o.blend, 0, 1);
    const only = o.only ? new Set(o.only) : null;
    let n = 0;
    for (const b of rig.bones) {
      if (only && !only.has(b.id)) continue;
      const lp = lib.pose[b.id] || { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] };
      const cur = rig.pose[b.id] || { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] };
      const base = o.base && o.base[b.id] ? o.base[b.id] : cur; // ブレンドは、適用前の姿勢との間
      const T3 = T();
      const q = new T3.Quaternion(...base.q).slerp(new T3.Quaternion(...lp.q), blend).normalize().toArray();
      rig.pose[b.id] = { t: base.t.map((x, i) => x + (lp.t[i] - x) * blend), q, s: base.s.map((x, i) => x + (lp.s[i] - x) * blend) };
      n++;
    }
    return n;
  }

  /* ---- IK・コンストレイントの操作 ---- */
  function addIK(e, boneId, o) {
    const rig = ensureRig(e);
    const ik = Object.assign(IK_DEF(), { id: idOf(rig.ik), bone: boneId, name: 'IK' + idOf(rig.ik) }, o || {});
    rig.ik.push(ik);
    return ik;
  }
  function addCon(e, owner, type) {
    const rig = isArm(e) ? ensureRig(e) : (e.x.rig = e.x.rig || {}); // メッシュなどの x.rig は {vg, lock, cons} だけ
    rig.cons = rig.cons || [];
    const c = { id: idOf(rig.cons), owner, type, target: null, influence: 1, on: true, p: clone(CON_TYPES[type][1]) };
    rig.cons.push(c);
    return c;
  }
  function moveCon(rig, id, d) {
    const i = rig.cons.findIndex((c) => c.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= rig.cons.length) return;
    [rig.cons[i], rig.cons[j]] = [rig.cons[j], rig.cons[i]];
  }

  /* ---- ボーンの座標変換(ポーズの数値入力・画面のドラッグ共通) ---- */
  function setPoseFromMatrix(e, rig, b, Mdesired) {
    const THREE = T();
    const res = evalPose(e, rig, null, null);
    const Dp = b.parent != null && res.Dm.get(b.parent) ? inheritD(b, res.Dm.get(b.parent)) : new THREE.Matrix4();
    const L = restMatrix(b).invert().multiply(Dp.clone().invert()).multiply(Mdesired);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    L.decompose(p, q, s);
    rig.pose[b.id] = { t: b.conn ? [0, 0, 0] : p.toArray(), q: q.normalize().toArray(), s: s.toArray() };
  }
  /* ---- 画面での変換セッション(G/R/S・ロール・ドラッグ) ---- */
  let TS = null;
  const camera = () => ext.viewport.camera();
  function rayAt(px, py) {
    const THREE = T();
    const sz = ext.viewport.size();
    const cam = camera();
    const ndc = new THREE.Vector2((px / sz.w) * 2 - 1, -(py / sz.h) * 2 + 1);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(ndc, cam);
    return rc.ray;
  }
  function planeHit(px, py, point, normal) {
    const THREE = T();
    const ray = rayAt(px, py);
    const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, point);
    return ray.intersectPlane(pl, new THREE.Vector3());
  }
  const camDir = () => { const v = new (T().Vector3)(); camera().getWorldDirection(v); return v; };
  function toScreen(w) {
    const THREE = T();
    const sz = ext.viewport.size();
    const v = w.clone().project(camera());
    return { x: (v.x * 0.5 + 0.5) * sz.w, y: (-v.y * 0.5 + 0.5) * sz.h, z: v.z };
  }
  function beginTransform(kind, axis, x0, y0) {
    const e = activeArm();
    if (!e || !RG.mode) return false;
    const rig = ensureRig(e);
    const sel = selBones(e);
    if (!sel.length) { NOTE('ボーンを選んでください'); return false; }
    const THREE = T();
    const Wa = worldOf(e);
    const sol = solveRig(e);
    const edit = RG.mode === 'bone';
    const snap = edit ? clone(rig.bones) : { pose: clone(rig.pose), M: new Map([...sol.M].map(([k, m]) => [k, m.clone()])) };
    // 軸(アーマチュア空間)の中心 = 選択ボーンの頭の平均
    const heads = sel.map((b) => (edit ? v3(b.head) : posOf(sol.M.get(b.id))));
    const pivotArm = heads.reduce((a, h) => a.add(h), new THREE.Vector3()).divideScalar(heads.length);
    const pivotW = pivotArm.clone().applyMatrix4(Wa);
    // ローカル軸(X・Y・Z を2回押す)は、アクティブなボーンの向き
    const ab = boneById(rig, activeBone(e.id)) || sel[0];
    const Mact = ab ? (edit ? restMatrix(ab) : sol.M.get(ab.id)) : null;
    TS = {
      kind, axis: axis || null, local: false, plane: false, e, ids: sel.map((b) => b.id), snap, edit, Wa, pivotArm, pivotW,
      x0, y0, sx: x0, sy: y0, ex: x0, ey: y0, lx: x0, ly: y0, vx: x0, vy: y0, aPrev: null, aAcc: 0, moved: false, num: '', info: '',
      Mact: Mact ? Mact.clone() : null,
    };
    rigLock(TS);
    return true;
  }
  const axisWorld = (ts) => {
    const THREE = T();
    if (!ts.axis) return null;
    const i = 'xyz'.indexOf(ts.axis);
    if (ts.local && ts.Mact) {
      // ローカル: アクティブなボーンの X・Y・Z 軸(ワールドの向き)
      return new THREE.Vector3().setFromMatrixColumn(new THREE.Matrix4().multiplyMatrices(ts.Wa, ts.Mact), i).normalize();
    }
    return new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
  };
  const numVal = (ts) => {
    if (!ts.num || !/\d/.test(ts.num)) return null;
    const v = parseFloat(ts.num);
    return Number.isFinite(v) ? v : null;
  };
  // マウスの動きを足していく(Shift: 精密=10分の1、Ctrl: きざみ)。ロック中の無限移動でも、画面の端で止まらない
  function tsMove(ts, x, y, e) {
    const tm = ext.viewport.touchMods ? ext.viewport.touchMods() : {};
    const slow = (e && e.shiftKey) || tm.prec ? 0.1 : 1; // Shift(タッチでは「精密」)
    ts.ex += (x - ts.lx) * slow;
    ts.ey += (y - ts.ly) * slow;
    ts.lx = x;
    ts.ly = y;
    ts.snapOn = !!(e && (e.ctrlKey || e.metaKey)) || !!tm.snap; // Ctrl(タッチでは「きざみ」)
    applyTransform(ts, ts.ex, ts.ey);
  }
  function applyTransform(ts, x, y) {
    const THREE = T();
    const e = ts.e;
    const rig = rigOf(e);
    const invWa = ts.Wa.clone().invert();
    const lin = new THREE.Matrix3().setFromMatrix4(invWa);
    let dArm = new THREE.Vector3();
    let rotQ = null;
    let sc = null;
    const ax = axisWorld(ts); // ワールド軸
    const num = numVal(ts);
    const axTag = ts.axis ? ` [${ts.plane ? '平面除外 ' : ''}${ts.axis.toUpperCase()} ${ts.local ? 'ローカル' : 'グローバル'}]` : '';
    const typed = ts.num ? '  入力: ' + ts.num : '';
    if (ts.kind === 'g') {
      let d;
      if (num != null) d = (ax || new THREE.Vector3(1, 0, 0)).clone().multiplyScalar(num);
      else {
        const n = camDir();
        const p0 = planeHit(ts.x0, ts.y0, ts.pivotW, n);
        const p1 = planeHit(x, y, ts.pivotW, n);
        if (!p0 || !p1) return;
        d = p1.clone().sub(p0);
        if (ax) d = ts.plane ? d.sub(ax.clone().multiplyScalar(d.dot(ax))) : ax.clone().multiplyScalar(d.dot(ax));
        if (ts.snapOn) {
          const st = 0.1;
          if (ax && !ts.plane) d = ax.clone().multiplyScalar(Math.round(d.dot(ax) / st) * st);
          else d.set(Math.round(d.x / st) * st, Math.round(d.y / st) * st, Math.round(d.z / st) * st);
        }
      }
      ts.info = `移動 ${d.length().toFixed(4)} m${axTag}${typed}`;
      dArm = d.applyMatrix3(lin);
    } else if (ts.kind === 'r' || ts.kind === 'roll') {
      let da;
      if (num != null) da = num * D2R;
      else {
        // 回した量を足していく(1周以上も回せる)
        const ps = toScreen(ts.pivotW);
        const a1 = Math.atan2(y - ps.y, x - ps.x);
        if (ts.aPrev == null) ts.aPrev = Math.atan2(ts.y0 - ps.y, ts.x0 - ps.x);
        let st = a1 - ts.aPrev;
        if (st > Math.PI) st -= 2 * Math.PI;
        if (st < -Math.PI) st += 2 * Math.PI;
        ts.aAcc += st;
        ts.aPrev = a1;
        da = ts.aAcc;
        if (ts.snapOn) da = Math.round(da / (5 * D2R)) * 5 * D2R;
      }
      const fwd = camDir();
      const axisV = (ax || fwd).clone();
      const ang = da * (Math.sign(axisV.dot(fwd)) || 1); // 画面で時計まわりに動かすと、時計まわりに回る
      const axArm = axisV.applyMatrix3(lin).normalize();
      ts.angle = da;
      ts.info = `${ts.kind === 'roll' ? 'ロール' : '回転'} ${(da * R2D).toFixed(2)}°${axTag}${typed}`;
      rotQ = new THREE.Quaternion().setFromAxisAngle(axArm, ang);
    } else if (ts.kind === 's') {
      let f;
      if (num != null) f = num;
      else {
        const ps = toScreen(ts.pivotW);
        const d0 = Math.hypot(ts.x0 - ps.x, ts.y0 - ps.y) || 1;
        const d1 = Math.hypot(x - ps.x, y - ps.y);
        f = clamp(d1 / d0, 0.01, 100);
        if (ts.snapOn) f = Math.max(0.01, Math.round(f / 0.1) * 0.1);
      }
      sc = new THREE.Vector3(f, f, f);
      if (ax) {
        const a = ax.clone().applyMatrix3(lin).normalize();
        const w = ts.plane ? [1 - Math.abs(a.x), 1 - Math.abs(a.y), 1 - Math.abs(a.z)] : [Math.abs(a.x), Math.abs(a.y), Math.abs(a.z)];
        sc = new THREE.Vector3(1 + (f - 1) * w[0], 1 + (f - 1) * w[1], 1 + (f - 1) * w[2]);
      }
      ts.f = f;
      ts.info = `拡大縮小 ×${f.toFixed(3)}${axTag}${typed}`;
    }
    ts.moved = true;
    if (ts.edit) {
      const rb = clone(ts.snap);
      const P = ts.pivotArm;
      const Tp = new THREE.Matrix4().makeTranslation(P.x, P.y, P.z);
      const Tn = new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z);
      let X = new THREE.Matrix4();
      if (ts.kind === 'g') X.makeTranslation(dArm.x, dArm.y, dArm.z);
      else if (ts.kind === 'r') X = Tp.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(rotQ)).multiply(Tn);
      else if (ts.kind === 's') X = Tp.clone().multiply(new THREE.Matrix4().makeScale(sc.x, sc.y, sc.z)).multiply(Tn);
      rig.bones = rb;
      for (const b of rb) {
        if (!ts.ids.includes(b.id)) continue;
        if (ts.kind === 'roll') { b.roll = (ts.snap.find((o) => o.id === b.id).roll || 0) + (ts.angle || 0) * R2D; continue; }
        b.head = v3(b.head).applyMatrix4(X).toArray();
        b.tail = v3(b.tail).applyMatrix4(X).toArray();
      }
      // 選択したボーンと一緒に動く、つながったボーンの頭
      fixConnected(rig);
    } else {
      rig.pose = clone(ts.snap.pose);
      for (const id of topoOrder(rig).map((b) => b.id).filter((i) => ts.ids.includes(i))) {
        const b = boneById(rig, id);
        const M0 = ts.snap.M.get(id);
        let X = new THREE.Matrix4();
        const hp = posOf(M0);
        const P = ts.ids.length === 1 ? hp : ts.pivotArm;
        const Tp = new THREE.Matrix4().makeTranslation(P.x, P.y, P.z);
        const Tn = new THREE.Matrix4().makeTranslation(-P.x, -P.y, -P.z);
        if (ts.kind === 'g') X.makeTranslation(dArm.x, dArm.y, dArm.z);
        else if (ts.kind === 'r') X = Tp.clone().multiply(new THREE.Matrix4().makeRotationFromQuaternion(rotQ)).multiply(Tn);
        else if (ts.kind === 's') X = Tp.clone().multiply(new THREE.Matrix4().makeScale(sc.x, sc.y, sc.z)).multiply(Tn);
        else if (ts.kind === 'roll') continue;
        setPoseFromMatrix(e, rig, b, X.multiply(M0));
      }
    }
    ext.viewport.invalidate();
  }
  function endTransform(ok) {
    const ts = TS;
    TS = null;
    rigUnlock();
    if (!ts) return;
    const rig = rigOf(ts.e);
    if (!ok) {
      if (ts.edit) rig.bones = ts.snap;
      else rig.pose = ts.snap.pose;
      ext.viewport.invalidate();
      UI.refresh();
      return;
    }
    if (ts.moved) commitRig(ts.edit ? 'ボーン編集' : 'ポーズ');
  }

  /* ---- 評価ステージ ---- */
  const SKIN_SIG = new Map(); // メッシュid → 最後にスキンを作ったときの署名
  function boundMeshes(armId) {
    return entries().filter((m) => m.type !== 'armature' && m.mods && m.mods.some((x) => x.type === 'armature' && x.on && x.p.arm === armId));
  }
  const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-9;
  const OBJ_BASE = new Map(); // オブジェクトid → { base:{p,q,s}, last:{p,q,s} }
  // オブジェクトのコンストレイント(constraint ステージ): 手で動かした値を「元の値」として覚え、その上に結果を重ねる
  function objConstraintStage() {
    const THREE = T();
    for (const e of entries()) {
      const rig = rigOf(e);
      const cons = rig && rig.cons ? rig.cons.filter((c) => c.owner && c.owner.type === 'obj' && c.on) : [];
      const st = OBJ_BASE.get(e.id);
      const m = e.mesh;
      const cur = { p: m.position.toArray(), q: m.quaternion.toArray(), s: m.scale.toArray() };
      const same = st && st.last && near(cur.p, st.last.p) && near(cur.s, st.last.s) && Math.abs(cur.q[0] - st.last.q[0]) + Math.abs(cur.q[1] - st.last.q[1]) + Math.abs(cur.q[2] - st.last.q[2]) + Math.abs(cur.q[3] - st.last.q[3]) < 1e-9;
      const base = same ? st.base : cur;
      if (!cons.length) {
        if (same) {
          m.position.fromArray(base.p); m.quaternion.fromArray(base.q); m.scale.fromArray(base.s);
          OBJ_BASE.delete(e.id);
        }
        continue;
      }
      m.position.fromArray(base.p); m.quaternion.fromArray(base.q); m.scale.fromArray(base.s);
      m.updateMatrix();
      m.updateWorldMatrix(true, false);
      let W = m.matrixWorld.clone();
      const ctx = { armId: -1, prev: null, space: 'world', invWa: new THREE.Matrix4() };
      for (const c of cons) {
        const tm = c.type === 'limit' ? null : targetMatrix(c.target, ctx);
        W = applyCon(c, W, tm);
      }
      const par = m.parent ? m.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
      par.multiply(W).decompose(m.position, m.quaternion, m.scale);
      OBJ_BASE.set(e.id, { base, last: { p: m.position.toArray(), q: m.quaternion.toArray(), s: m.scale.toArray() } });
    }
    for (const id of [...OBJ_BASE.keys()]) if (!ext.core.entry(id)) OBJ_BASE.delete(id);
  }
  function rigStage() {
    for (const e of armEntries()) {
      if (!rigOf(e)) continue;
      const sol = solveRig(e);
      updateDisp(e, sol, RG.mode === 'bone' && activeArm() === e);
      if (!sol) continue;
      for (const m of boundMeshes(e.id)) {
        m.mesh.updateWorldMatrix(true, false);
        const sig = sol.sig + '|' + m.mesh.matrixWorld.elements.join(',') + '|' + m.em.v.length + '|' + JSON.stringify(m.x.rig && m.x.rig.vg ? Object.keys(m.x.rig.vg).length : 0);
        if (SKIN_SIG.get(m.id) !== sig) {
          SKIN_SIG.set(m.id, sig);
          ext.core.rebuild(m.id);
        }
      }
    }
    if (WPS) wpSync();
  }

  /* ============================ ウェイトペイント ============================ */
  const WP = { brush: 'add', radius: 60, strength: 0.5, falloff: 'smooth', value: 1, front: true, sym: [false, false, false], pressStr: true, pressSize: false, finger: false, heat: true, norm: true, active: null, pick: false, showBones: true, filter: '' };
  const WP_BRUSHES = { add: '追加', sub: '減算', blend: 'ブレンド', smooth: 'スムーズ', mix: 'ミックス' };
  const FALLOFFS = { smooth: (t) => 1 - (3 * t * t - 2 * t * t * t), sphere: (t) => Math.sqrt(Math.max(0, 1 - t * t)), root: (t) => Math.sqrt(Math.max(0, 1 - t)), sharp: (t) => (1 - t) * (1 - t), linear: (t) => 1 - t, constant: () => 1 };
  const FALLOFF_NAMES = { smooth: 'スムーズ', sphere: '球', root: 'ルート', sharp: 'シャープ', linear: 'リニア', constant: '一定' };
  let WPS = null;
  function heatColor(w, out, o) {
    const t = clamp(w, 0, 1);
    // 青 → 水 → 緑 → 黄 → 赤
    let r, g, b;
    if (t < 0.25) { r = 0; g = t * 4; b = 1; } else if (t < 0.5) { r = 0; g = 1; b = 1 - (t - 0.25) * 4; } else if (t < 0.75) { r = (t - 0.5) * 4; g = 1; b = 0; } else { r = 1; g = 1 - (t - 0.75) * 4; b = 0; }
    out[o] = r; out[o + 1] = g; out[o + 2] = b;
  }
  function wpEntry() {
    const e = activeEntry();
    if (!e || e.type === 'armature' || !e.mods) return null;
    const md = e.mods.find((m) => m.type === 'armature' && m.p.arm != null);
    if (!md) return null;
    const ae = ext.core.entry(md.p.arm);
    return ae && isArm(ae) && rigOf(ae) ? { e, ae, md } : null;
  }
  function wpBuild() {
    const THREE = T();
    const w = WPS;
    const e = w.e;
    const sol = solveRig(w.ae);
    const posed = skinVerts(e, w.ae, e.em.v, null);
    e.mesh.updateWorldMatrix(true, false);
    const M = e.mesh.matrixWorld;
    w.W = posed.map((v) => new THREE.Vector3(v[0], v[1], v[2]).applyMatrix4(M));
    w.tris = [];
    for (const f of e.em.f) for (let i = 1; i < f.length - 1; i++) w.tris.push([f[0], f[i], f[i + 1]]);
    // 頂点法線(前面のみ判定用)
    const nrm = w.W.map(() => new THREE.Vector3());
    for (const t of w.tris) {
      const n = new THREE.Vector3().subVectors(w.W[t[1]], w.W[t[0]]).cross(new THREE.Vector3().subVectors(w.W[t[2]], w.W[t[0]]));
      for (const i of t) nrm[i].add(n);
    }
    w.N = nrm.map((n) => n.normalize());
    w.sig = sol ? sol.sig + M.elements.join(',') : '';
    // ヒートマップ用メッシュ(元のメッシュの少し手前に重ねて描く)
    if (!w.heat) {
      const g = new THREE.BufferGeometry();
      const idx = [];
      for (const t of w.tris) idx.push(t[0], t[1], t[2]);
      g.setIndex(idx);
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(w.W.length * 3), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(w.W.length * 3), 3));
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      w.heat = new THREE.Mesh(g, mat);
      w.heat.frustumCulled = false;
      w.heat.matrixAutoUpdate = false;
      w.heat.renderOrder = 2;
      w.heat.userData.noPick = true;
      w.removeHeat = ext.viewport.addSceneObject(w.heat);
    }
    const pa = w.heat.geometry.attributes.position;
    for (let i = 0; i < w.W.length; i++) { pa.array[i * 3] = posed[i][0]; pa.array[i * 3 + 1] = posed[i][1]; pa.array[i * 3 + 2] = posed[i][2]; }
    pa.needsUpdate = true;
    w.heat.matrix.copy(M);
    w.heat.matrixWorldNeedsUpdate = true;
    wpColors();
  }
  function wpColors(list) {
    const w = WPS;
    if (!w || !w.heat) return;
    const ca = w.heat.geometry.attributes.color;
    const key = String(WP.active);
    const n = w.vw.length;
    if (list) for (const i of list) heatColor((w.vw[i] && w.vw[i][key]) || 0, ca.array, i * 3);
    else for (let i = 0; i < n; i++) heatColor((w.vw[i] && w.vw[i][key]) || 0, ca.array, i * 3);
    ca.needsUpdate = true;
    w.heat.visible = !!WP.heat;
    ext.viewport.invalidate();
  }
  function wpSync() {
    const w = WPS;
    if (!w || w.stroke) return;
    const sol = solveRig(w.ae);
    w.e.mesh.updateWorldMatrix(true, false);
    const sig = (sol ? sol.sig : '') + w.e.mesh.matrixWorld.elements.join(',');
    if (sig !== w.sig) wpBuild();
  }
  function enterWeight() {
    const t = wpEntry();
    if (!t) return;
    const rig = rigOf(t.ae);
    WPS = { e: t.e, ae: t.ae, md: t.md, vw: vwFromVG(t.e), heat: null, stroke: null, dirty: false, mir: {} };
    // ボーン編集・ポーズで選んでいたボーンがあれば、それを描くボーンにする
    const ab = activeBone(t.ae.id);
    const fromArm = ab != null ? rig.bones.find((b) => b.id === ab && b.deform !== false) : null;
    const first = fromArm || rig.bones.find((b) => b.id === WP.active && b.deform !== false) || rig.bones.find((b) => b.deform !== false);
    WP.active = first ? first.id : null;
    wpBuild();
    UI.refresh();
  }
  function exitWeight() {
    const w = WPS;
    WPS = null;
    if (!w) return;
    if (w.removeHeat) w.removeHeat();
    if (w.heat) { w.heat.geometry.dispose(); w.heat.material.dispose(); }
    ext.viewport.invalidate();
    UI.refresh();
  }
  function wpWrite(label) {
    const w = WPS;
    if (!w) return;
    w.e.x.rig = w.e.x.rig || {};
    w.e.x.rig.vg = vgFromVW(w.vw);
    SKIN_SIG.delete(w.e.id);
    ext.core.rebuild(w.e.id);
    commitRig(label);
    wpBuild();
  }
  function mirrorMap(axis) {
    const w = WPS;
    if (w.mir[axis]) return w.mir[axis];
    const v = w.e.em.v;
    const map = new Array(v.length).fill(-1);
    const size = 1e-3;
    const key = (a, b, c) => Math.round(a / size) + ',' + Math.round(b / size) + ',' + Math.round(c / size);
    const grid = new Map();
    v.forEach((p, i) => grid.set(key(p[0], p[1], p[2]), i));
    v.forEach((p, i) => {
      const q = p.slice();
      q[axis] = -q[axis];
      const j = grid.get(key(q[0], q[1], q[2]));
      map[i] = j != null ? j : -1;
    });
    w.mir[axis] = map;
    return map;
  }
  const lockMap = (w) => (w.e.x.rig && w.e.x.rig.lock) || {};
  // 1回分のブラシ(画面の座標 px, py)。筆圧 pr
  function wpDab(px, py, pr, hitIdx) {
    const THREE = T();
    const w = WPS;
    if (!w || WP.active == null) return;
    const cam = camera();
    const sz = ext.viewport.size();
    const camPos = new THREE.Vector3();
    cam.getWorldPosition(camPos);
    const radius = WP.radius * (WP.pressSize ? clamp(pr, 0.1, 1) : 1);
    const amtBase = WP.strength * (WP.pressStr ? clamp(pr, 0.05, 1) : 1);
    const fo = FALLOFFS[WP.falloff] || FALLOFFS.smooth;
    const locks = lockMap(w);
    const touched = [];
    const key = String(WP.active);
    const rigA = rigOf(w.ae);
    const mirB = (() => { const b = boneById(rigA, WP.active); const mn = b && mirrorName(b.name); const o = mn && rigA.bones.find((x) => x.name === mn); return o ? String(o.id) : key; })();
    const center = w.vw[hitIdx] ? Object.assign({}, w.vw[hitIdx]) : {};
    const dir = new THREE.Vector3();
    const tmp = new THREE.Vector3();
    const doVert = (i, k, amt) => {
      if (locks[k]) return;
      let o = w.vw[i];
      if (!o) o = w.vw[i] = {};
      const cur = o[k] || 0;
      if (WP.brush === 'add') o[k] = clamp(cur + amt * WP.value, 0, 1);
      else if (WP.brush === 'sub') o[k] = clamp(cur - amt * WP.value, 0, 1);
      else if (WP.brush === 'mix') o[k] = cur + (WP.value - cur) * clamp(amt, 0, 1);
      else if (WP.brush === 'smooth') {
        const nb = w.adj[i];
        let s = 0, c = 0;
        for (const j of nb) { s += (w.vw[j] && w.vw[j][k]) || 0; c++; }
        if (c) o[k] = cur + (s / c - cur) * clamp(amt * 2, 0, 1);
      } else if (WP.brush === 'blend') {
        // 中心の頂点のウェイトの分布へ、まとめて近づける
        const all = new Set([...Object.keys(o), ...Object.keys(center)]);
        for (const kk of all) if (!locks[kk]) o[kk] = (o[kk] || 0) + ((center[kk] || 0) - (o[kk] || 0)) * clamp(amt, 0, 1);
      }
      if (WP.norm) limitNorm(o, locks, k);
      else for (const kk of Object.keys(o)) o[kk] = clamp(o[kk], 0, 1);
      for (const kk of Object.keys(o)) if (o[kk] <= 1e-4) delete o[kk];
      if (!Object.keys(o).length) w.vw[i] = null;
      touched.push(i);
    };
    if (!w.adj) w.adj = adjacency(w.e.em);
    for (let i = 0; i < w.W.length; i++) {
      tmp.copy(w.W[i]).project(cam);
      const sx = (tmp.x * 0.5 + 0.5) * sz.w;
      const sy = (-tmp.y * 0.5 + 0.5) * sz.h;
      const d = Math.hypot(sx - px, sy - py);
      if (d > radius || tmp.z > 1) continue;
      if (WP.front) {
        dir.copy(camPos).sub(w.W[i]).normalize();
        if (w.N[i].dot(dir) <= 0) continue;
      }
      const amt = amtBase * fo(d / radius);
      if (amt <= 0) continue;
      doVert(i, key, amt);
      for (let ax = 0; ax < 3; ax++) if (WP.sym[ax]) {
        const j = mirrorMap(ax)[i];
        if (j >= 0 && j !== i) doVert(j, ax === 0 ? mirB : key, amt);
      }
    }
    w.dirty = true;
    wpColors(touched);
  }
  // ブラシがメッシュに当たる頂点番号(最も近い頂点)を返す
  function wpHit(px, py) {
    const THREE = T();
    const w = WPS;
    const ray = rayAt(px, py);
    let best = null, bd = Infinity;
    const out = new THREE.Vector3();
    for (const t of w.tris) {
      const hit = ray.intersectTriangle(w.W[t[0]], w.W[t[1]], w.W[t[2]], false, out);
      if (!hit) continue;
      const d = hit.distanceTo(ray.origin);
      if (d < bd) { bd = d; best = { t, p: hit.clone() }; }
    }
    if (!best) return -1;
    let bi = best.t[0], bdd = Infinity;
    for (const i of best.t) { const dd = w.W[i].distanceTo(best.p); if (dd < bdd) { bdd = dd; bi = i; } }
    return bi;
  }
  /* ---- 描くボーンを選ぶ(ビューポートで直接) ---- */
  const distSeg = (px, py, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const u = l2 > 1e-9 ? clamp(((px - a.x) * dx + (py - a.y) * dy) / l2, 0, 1) : 0;
    return Math.hypot(px - (a.x + dx * u), py - (a.y + dy * u));
  };
  // 画面の (px,py) に近いボーン(線分への距離が tol 以内で最も近いもの)
  function wpBoneAt(px, py, tol) {
    const w = WPS;
    if (!w) return null;
    const rig = rigOf(w.ae);
    const sol = solveRig(w.ae);
    const Wa = worldOf(w.ae);
    let best = null, bd = tol;
    for (const b of rig.bones) {
      if (b.deform === false || isHid(rig, b.id)) continue;
      const sg = boneScreenSeg(w.ae, b, sol, Wa);
      if (!sg) continue;
      const d = distSeg(px, py, sg[0], sg[1]);
      if (d < bd) { bd = d; best = b.id; }
    }
    return best;
  }
  // メッシュの表面の (px,py) を、いちばん強く動かしているボーン
  function wpSampleBone(px, py) {
    const w = WPS;
    if (!w) return null;
    const hit = wpHit(px, py);
    if (hit < 0) return null;
    const o = w.vw[hit];
    if (!o) return null;
    let bid = null, bw = 0;
    for (const k of Object.keys(o)) if (o[k] > bw) { bw = o[k]; bid = +k; }
    return bid;
  }
  // 描くボーンを決める。ボーン編集・ポーズの選択も同じボーンにそろえる
  function setWeightBone(id, notify) {
    const w = WPS;
    if (!w || id == null) return;
    const rig = rigOf(w.ae);
    const b = boneById(rig, id);
    if (!b) return;
    WP.active = id;
    const s = selOf(w.ae.id);
    s.clear();
    s.add(id);
    RG.active.set(w.ae.id, id);
    wpColors();
    if (notify !== false) NOTE('描くボーン: ' + b.name, 1400);
    UI.refresh();
    setTimeout(() => {
      const row = document.querySelector('#three-editor .rg-list .act');
      if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
    }, 80);
  }
  // クリック・タップで描くボーンを選ぶ: ボーンの近くならそのボーン、なければ、その場所を動かしているボーン
  function wpPickAt(px, py, pointerType) {
    const tol = pointerType === 'touch' ? 26 : 14;
    const id = wpBoneAt(px, py, tol);
    const pick = id != null ? id : wpSampleBone(px, py);
    if (pick == null) { NOTE('そこにはボーンも、ウェイトのある面もありません', 1500); return false; }
    setWeightBone(pick);
    return true;
  }
  // 親へ・子へ(Blender のボーン選択の [ と ] と同じ)
  function wpStep(dir) {
    const w = WPS;
    if (!w) return;
    const rig = rigOf(w.ae);
    const cur = boneById(rig, WP.active);
    if (!cur) return;
    let next = null;
    if (dir === 'parent') next = cur.parent != null ? boneById(rig, cur.parent) : null;
    else next = rig.bones.find((b) => b.parent === cur.id && b.deform !== false);
    if (next && next.deform === false) next = null;
    if (next) setWeightBone(next.id);
    else NOTE(dir === 'parent' ? '親のボーンがありません' : '子のボーンがありません', 1400);
  }
  // ウェイトペイント中のボーン表示(画面の手前に重ねる。描くボーンは黄色・ロックは赤)
  function drawWeightBones(c) {
    const w = WPS;
    if (!w || !WP.showBones) return;
    const rig = rigOf(w.ae);
    const sol = solveRig(w.ae);
    const Wa = worldOf(w.ae);
    const lock = lockMap(w);
    c.lineCap = 'round';
    let act = null;
    for (const b of rig.bones) {
      if (b.deform === false || isHid(rig, b.id)) continue;
      const sg = boneScreenSeg(w.ae, b, sol, Wa);
      if (!sg) continue;
      if (b.id === WP.active) { act = [b, sg]; continue; }
      c.strokeStyle = lock[b.id] ? 'rgba(255,110,110,0.85)' : 'rgba(255,255,255,0.55)';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(sg[0].x, sg[0].y);
      c.lineTo(sg[1].x, sg[1].y);
      c.stroke();
      c.fillStyle = c.strokeStyle;
      c.beginPath();
      c.arc(sg[0].x, sg[0].y, 3, 0, Math.PI * 2);
      c.fill();
    }
    if (act) {
      const [b, sg] = act;
      c.strokeStyle = 'rgba(0,0,0,0.7)';
      c.lineWidth = 8;
      c.beginPath(); c.moveTo(sg[0].x, sg[0].y); c.lineTo(sg[1].x, sg[1].y); c.stroke();
      c.strokeStyle = '#ffd84a';
      c.lineWidth = 5;
      c.beginPath(); c.moveTo(sg[0].x, sg[0].y); c.lineTo(sg[1].x, sg[1].y); c.stroke();
      c.fillStyle = '#ffd84a';
      c.beginPath(); c.arc(sg[0].x, sg[0].y, 5, 0, Math.PI * 2); c.fill();
      c.font = '600 13px system-ui, sans-serif';
      const tw = c.measureText(b.name).width + 14;
      const lx = (sg[0].x + sg[1].x) / 2 + 10, ly = (sg[0].y + sg[1].y) / 2 - 10;
      c.fillStyle = 'rgba(0,0,0,0.72)';
      c.fillRect(lx, ly - 11, tw, 22);
      c.fillStyle = '#ffd84a';
      c.textBaseline = 'middle';
      c.fillText(b.name, lx + 7, ly);
    }
  }
  // 操作ボタン
  function wpOp(kind) {
    const w = WPS;
    if (!w) return;
    const locks = lockMap(w);
    const key = String(WP.active);
    const rigA = rigOf(w.ae);
    if (kind === 'normalize' || kind === 'limit') for (let i = 0; i < w.vw.length; i++) w.vw[i] = limitNorm(w.vw[i], locks);
    else if (kind === 'clean') for (let i = 0; i < w.vw.length; i++) {
      const o = w.vw[i];
      if (!o) continue;
      for (const k of Object.keys(o)) if (o[k] < 0.01 && !locks[k]) delete o[k];
      w.vw[i] = limitNorm(Object.keys(o).length ? o : null, locks);
    } else if (kind === 'invert') {
      for (let i = 0; i < w.vw.length; i++) {
        const o = w.vw[i] || (w.vw[i] = {});
        if (locks[key]) break;
        o[key] = 1 - (o[key] || 0);
        limitNorm(o, locks);
        if (!Object.keys(o).length) w.vw[i] = null;
      }
    } else if (kind === 'mirror') {
      const map = mirrorMap(0);
      const src = w.vw.map((o) => (o ? Object.assign({}, o) : null));
      for (let i = 0; i < src.length; i++) {
        if (w.e.em.v[i][0] <= 1e-6) continue; // +X 側を -X 側へ
        const j = map[i];
        if (j < 0 || !src[i]) continue;
        const o = {};
        for (const k of Object.keys(src[i])) {
          const b = boneById(rigA, +k);
          const mn = b && mirrorName(b.name);
          const ob = mn && rigA.bones.find((x) => x.name === mn);
          o[ob ? ob.id : k] = src[i][k];
        }
        w.vw[j] = o;
      }
    } else if (kind === 'clear') for (let i = 0; i < w.vw.length; i++) if (w.vw[i]) { delete w.vw[i][key]; w.vw[i] = limitNorm(Object.keys(w.vw[i]).length ? w.vw[i] : null, locks); }
    wpWrite({ normalize: 'ウェイトを正規化', limit: '影響数を4に制限', clean: 'ウェイトのクリーン', invert: 'ウェイトの反転', mirror: 'ウェイトのミラー', clear: 'ボーンのウェイトを消す' }[kind]);
  }

  /* ============================ 6. 親子UI・メニュー・プロパティ ============================ */
  const gl = () => document.querySelector('#three-editor .te-gl');
  const MOUSE = { x: 0, y: 0 };
  document.addEventListener('pointermove', (e) => {
    MOUSE.x = e.clientX; MOUSE.y = e.clientY;
    RG.hp = e.pointerType;
    if (!TS) return;
    if (TS.locked && document.pointerLockElement === gl()) {
      // ポインターロック中: 動いた量を足していく(画面の端で止まらない)
      if (TS.lockSkip) { TS.lockSkip = false; return; } // ロック直後の1回目は、ブラウザによって大きく飛ぶので捨てる
      TS.vx += clamp(e.movementX || 0, -1500, 1500);
      TS.vy += clamp(e.movementY || 0, -1500, 1500);
      tsMove(TS, TS.vx, TS.vy, e);
      return;
    }
    if (TS.keyDrive) {
      const c = gl();
      if (!c) return;
      const r = c.getBoundingClientRect();
      tsMove(TS, e.clientX - r.left, e.clientY - r.top, e);
    }
  }, true);
  // ---- 変形中のマウス無限移動(ポインターロック): 3Dエディター本体の設定「変形中にマウスを無限に動かす」に従う ----
  function rigLock(ts) {
    const c = gl();
    if (!c || !c.requestPointerLock || !ext.viewport.infMouse || !ext.viewport.infMouse() || RG.hp === 'touch' || RG.hp === 'pen' || document.pointerLockElement === c) return;
    try {
      const r = c.requestPointerLock();
      if (r && r.catch) r.catch(() => {});
    } catch (_) { /* ロックできないブラウザでは、ふつうの動きのまま */ }
    void ts;
  }
  function rigUnlock() {
    if (document.pointerLockElement && document.pointerLockElement === gl()) {
      RG.lockOwn = true;
      try { document.exitPointerLock(); } catch (_) { /* 解除できなくても続行 */ }
    }
  }
  document.addEventListener('pointerlockchange', () => {
    const on = !!gl() && document.pointerLockElement === gl();
    if (on && TS) { TS.locked = true; TS.lockSkip = true; TS.vx = TS.lx; TS.vy = TS.ly; }
    else if (!on) {
      const own = RG.lockOwn;
      RG.lockOwn = false;
      if (TS && TS.locked && !own) endTransform(false); // Esc でロックが外れた = 取り消し
      if (TS) TS.locked = false;
    }
    ext.viewport.invalidate();
  });
  // 右クリックで取り消し(Blender と同じ)。そのあとに出る右クリックメニューは止める
  document.addEventListener('pointerdown', (e) => {
    if (TS && TS.keyDrive && e.button === 2) {
      e.preventDefault(); e.stopPropagation();
      RG.ctxBlock = performance.now() + 500;
      endTransform(false);
    }
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (TS || (RG.ctxBlock && performance.now() < RG.ctxBlock)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  const mouseP = () => { const r = gl().getBoundingClientRect(); return { x: MOUSE.x - r.left, y: MOUSE.y - r.top }; };

  /* ---- 親子(Ctrl+P / Alt+P / アウトライナーのドラッグ) ---- */
  function selectedIds() { return ext.objects.selection().ids.slice(); }
  function parentSet(child, parent) {
    try {
      const r = ext.parent.set(child, parent, { keepTransform: true });
      if (r === false) NOTE('親にできませんでした(ループになるなど)');
      return r !== false;
    } catch (err) { NOTE('親にできませんでした: ' + err.message); return false; }
  }
  // メッシュをアーマチュアにバインドする
  function bindMesh(me, ae, mode) {
    if (!me || !ae || me.type === 'armature' || !me.em) return NOTE('メッシュとアーマチュアを選んでください');
    parentSet(me.id, ae.id);
    if (mode === 'none') return true;
    me.x.rig = me.x.rig || {};
    me.x.rig.vg = me.x.rig.vg || {};
    me.x.rig.lock = me.x.rig.lock || {};
    let md = me.mods.find((m) => m.type === 'armature');
    if (!md) PT.addModifier(me.id, 'armature', { arm: ae.id });
    else md.p.arm = ae.id;
    if (mode === 'auto') {
      if (!rigOf(ae) || !rigOf(ae).bones.length) NOTE('アーマチュアにボーンがありません(空のウェイトでバインドします)');
      else autoWeights(me, ae, {});
    } else me.x.rig.vg = {};
    SKIN_SIG.delete(me.id);
    ext.core.rebuild(me.id);
    commitRig(mode === 'auto' ? 'アーマチュアにバインド(自動ウェイト)' : 'アーマチュアにバインド(空のウェイト)');
    return true;
  }
  function unbindMesh(me) {
    if (!me || !me.mods) return;
    me.mods = me.mods.filter((m) => m.type !== 'armature');
    ext.core.rebuild(me.id);
    commitRig('バインド解除');
  }
  function parentMenu() {
    const ids = selectedIds();
    const act = ext.objects.selection().active;
    if (ids.length < 2 || act == null) return NOTE('子にするオブジェクトを選んでから、最後に親にするオブジェクトを選んでください(2つ以上)');
    const pe = ext.core.entry(act);
    const kids = ids.filter((i) => i !== act);
    const body = document.createElement('div');
    body.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    const opts = [['obj', 'オブジェクト(変形を保つ)']];
    if (isArm(pe)) opts.push(['auto', 'アーマチュア変形(自動ウェイト)'], ['empty', 'アーマチュア変形(空のウェイト)'], ['none', 'アーマチュアの子(変形なし)']);
    let dlg;
    for (const [k, l] of opts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'te-spk';
      b.style.minHeight = '40px';
      b.textContent = l;
      b.onclick = () => {
        dlg && dlg.close();
        if (k === 'obj') { for (const c of kids) parentSet(c, act); commitRig('ペアレント設定'); } else for (const c of kids) { const me = ext.core.entry(c); if (me && me.type !== 'armature') bindMesh(me, pe, k); else parentSet(c, act); }
      };
      body.append(b);
    }
    dlg = ext.ui.dialog({ title: `ペアレント設定(親: ${pe.name})`, body, buttons: [{ label: 'キャンセル' }] });
  }
  function clearParent() {
    const ids = selectedIds().filter((i) => ext.core.entry(i) && ext.core.entry(i).parent != null);
    if (!ids.length) return NOTE('親のあるオブジェクトを選んでください');
    for (const i of ids) try { ext.parent.clear(i, { keepTransform: true }); } catch (err) { NOTE(err.message); }
    commitRig('ペアレント解除');
  }
  // アウトライナーのドラッグ(行を別の行へ落とす = 親にする / 空きへ落とす = 親を外す)。マウスは少し動かすと開始、タッチは長押しで開始
  let OD = null;
  function wireOutlinerDrag() {
    const rowOf = (el) => el && el.closest && el.closest('#three-editor .te-ol .te-row[data-id]');
    document.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      const row = rowOf(e.target);
      if (!row || e.target.closest('button,input,.te-eye')) return;
      OD = { id: +row.dataset.id, x: e.clientX, y: e.clientY, active: false, touch: e.pointerType === 'touch', timer: 0, over: null, ghost: null };
      if (OD.touch) OD.timer = setTimeout(() => { if (OD) startOD(); }, 420);
    }, true);
    document.addEventListener('pointermove', (e) => {
      if (!OD) return;
      if (!OD.active) {
        if (!OD.touch && Math.hypot(e.clientX - OD.x, e.clientY - OD.y) > 7) startOD();
        else if (OD.touch && Math.hypot(e.clientX - OD.x, e.clientY - OD.y) > 12) { clearTimeout(OD.timer); OD = null; }
        return;
      }
      e.preventDefault();
      if (OD.ghost) { OD.ghost.style.left = e.clientX + 10 + 'px'; OD.ghost.style.top = e.clientY + 6 + 'px'; }
      const under = document.elementFromPoint(e.clientX, e.clientY);
      const r = rowOf(under);
      document.querySelectorAll('#three-editor .te-row.rig-drop').forEach((x) => x.classList.remove('rig-drop'));
      OD.over = r ? +r.dataset.id : null;
      OD.inList = !!(under && under.closest && under.closest('#three-editor .te-ol'));
      if (r && +r.dataset.id !== OD.id) r.classList.add('rig-drop');
    }, true);
    const end = (e) => {
      if (!OD) return;
      clearTimeout(OD.timer);
      const od = OD;
      OD = null;
      document.querySelectorAll('#three-editor .te-row.rig-drop').forEach((x) => x.classList.remove('rig-drop'));
      if (od.ghost) od.ghost.remove();
      if (!od.active) return;
      e.preventDefault();
      const ids = ext.objects.selection().ids.includes(od.id) ? selectedIds() : [od.id];
      if (od.over != null && od.over !== od.id) {
        let n = 0;
        for (const c of ids) if (c !== od.over && parentSet(c, od.over)) n++;
        if (n) commitRig('ペアレント設定(アウトライナー)');
      } else if (od.over == null && od.inList) {
        const has = ids.filter((i) => ext.core.entry(i) && ext.core.entry(i).parent != null);
        for (const c of has) try { ext.parent.clear(c, { keepTransform: true }); } catch (err) { /* 外せないものは飛ばす */ }
        if (has.length) commitRig('ペアレント解除(アウトライナー)');
      }
    };
    // 長押しでドラッグが始まったあとは、指の動きで画面がスクロールしないようにする
    document.addEventListener('touchmove', (e) => { if (OD && OD.active && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', (e) => { if (OD) { clearTimeout(OD.timer); if (OD.ghost) OD.ghost.remove(); OD = null; document.querySelectorAll('#three-editor .te-row.rig-drop').forEach((x) => x.classList.remove('rig-drop')); } void e; }, true);
    // ドラッグ後の click で選択が変わらないように
    document.addEventListener('click', (e) => { if (OD && OD.active) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  function startOD() {
    OD.active = true;
    const en = ext.core.entry(OD.id);
    const g = document.createElement('div');
    g.textContent = en ? en.name : '';
    g.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;padding:4px 10px;border-radius:6px;background:#8a5cff;color:#fff;font-size:12px;left:' + OD.x + 'px;top:' + OD.y + 'px';
    document.body.append(g);
    OD.ghost = g;
  }

  /* ---- ボーンをクリックして選ぶ(画面上の線分への近さ) ---- */
  function hitBone(e, p, maxD, outD) {
    const rig = rigOf(e);
    if (!rig) return null;
    const sol = RG.mode === 'bone' ? null : solveRig(e);
    const Wa = worldOf(e);
    let best = null, bd = maxD || 18;
    for (const b of rig.bones) {
      if (isHid(rig, b.id)) continue;
      const M = sol ? sol.M.get(b.id) : restMatrix(b);
      if (!M) continue;
      const a = toScreen(posOf(M).applyMatrix4(Wa));
      const t = toScreen(tailOf(b, M).applyMatrix4(Wa));
      const dx = t.x - a.x, dy = t.y - a.y;
      const l2 = dx * dx + dy * dy;
      const k = l2 > 1e-6 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
      const d = Math.hypot(p.x - (a.x + dx * k), p.y - (a.y + dy * k));
      if (d < bd) { bd = d; best = b.id; }
    }
    if (outD && best != null) outD.d = bd;
    return best;
  }
  RG.tool = null; // 'g' | 'r' | 's' | 'roll' | null(選択だけ)
  RG.axis = null;
  RG.extend = false;
  const ptrHandler = {
    down(e, p) {
      RG.hp = e.pointerType; // タッチ・ペンではポインターロックを使わない(ロックの判定より先に記録する)
      MOUSE.x = e.clientX; MOUSE.y = e.clientY;
      if (TS && TS.keyDrive) {
        if (e.pointerType === 'touch') { TS.lx = p.x; TS.ly = p.y; return true; } // 指: 触れただけでは確定しない。動かすと変形が進む(確定・取消は操作バー)
        endTransform(e.button !== 2);
        return true;
      }
      if (RG.boxOnce && RG.mode !== 'weight') { RG.boxOnce = false; RG.box = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, add: !!(e.shiftKey || RG.extend), moved: false }; return true; } // 範囲選択(操作バー) // キーで始めた変形はクリックで確定(右クリックは取り消し)
      if (RG.mode === 'weight') {
        // ボーンを選ぶ: 「ボーンを選ぶ」モード中、または Ctrl+クリック(マウス)
        if (WPS && (WP.pick || e.ctrlKey || e.metaKey)) {
          if (e.pointerType === 'touch') return false; // 指のタップは tap() で選ぶ(ドラッグは視点操作)
          if (e.button === 0) { wpPickAt(p.x, p.y, e.pointerType); return true; }
        }
        if (e.pointerType === 'touch' && !WP.finger) return false;
        if (e.pointerType === 'touch' && WP.pick) return false;
        if (!WPS || WP.active == null) return false;
        if (e.pointerType !== 'touch' && e.button !== 0) return false;
        const hit = wpHit(p.x, p.y);
        if (hit < 0) return e.pointerType !== 'touch';
        WPS.stroke = { lx: p.x, ly: p.y };
        wpDab(p.x, p.y, e.pointerType === 'mouse' ? 1 : e.pressure || 1, hit);
        return true;
      }
      const ae = activeArm();
      if (!ae || !RG.mode) return false;
      const hit = hitBone(ae, p);
      const add = e.shiftKey || RG.extend;
      if (hit != null && !(selOf(ae.id).has(hit) && RG.tool)) selectBone(ae, hit, add);
      else if (hit == null && !RG.tool) { if (e.pointerType === 'touch') return false; RG.box = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, add, moved: false }; return true; } // 何もない所のドラッグ = ボックス選択(動かさずに離すと選択解除)
      if (RG.tool && selBones(ae).length) {
        if (beginTransform(RG.tool, RG.axis, p.x, p.y)) { TS.drag = true; return true; }
      }
      return hit != null || e.pointerType !== 'touch';
    },
    // 指で何もない所をちょんと触れた: ボーンの選択だけを解除する(アーマチュアのオブジェクトの選択は外さない)
    tap(e, p) {
      if (RG.mode === 'weight') {
        // ウェイトペイント中の指のタップ: 「ボーンを選ぶ」モードならボーンを選ぶ。そうでなければ何もしない(メッシュの選択が外れて、ウェイトペイントが終わってしまわないように)
        if (WPS && WP.pick) wpPickAt(p.x, p.y, e.pointerType);
        return !!WPS;
      }
      const ae = activeArm();
      if (!ae || !RG.mode) return false;
      if (hitBone(ae, p) != null) return false;
      if (!(e.shiftKey || RG.extend)) selectBone(ae, null, false);
      return true;
    },
    move(e, p) {
      if (RG.mode === 'weight' && WPS && WPS.stroke) {
        const s = WPS.stroke;
        if (Math.hypot(p.x - s.lx, p.y - s.ly) < Math.max(2, WP.radius * 0.15)) return;
        s.lx = p.x; s.ly = p.y;
        const hit = wpHit(p.x, p.y);
        if (hit >= 0) wpDab(p.x, p.y, e.pointerType === 'mouse' ? 1 : e.pressure || 1, hit);
        return;
      }
      if (RG.box) {
        RG.box.x1 = p.x; RG.box.y1 = p.y;
        if (Math.hypot(p.x - RG.box.x0, p.y - RG.box.y0) > 4) RG.box.moved = true;
        ext.viewport.invalidate();
        return;
      }
      if (TS && TS.drag && !TS.locked) tsMove(TS, p.x, p.y, e);
    },
    up() {
      if (RG.mode === 'weight' && WPS && WPS.stroke) {
        WPS.stroke = null;
        wpWrite('ウェイトペイント');
        return;
      }
      if (RG.box) {
        const bx = RG.box;
        RG.box = null;
        const ae = activeArm();
        if (ae) {
          if (bx.moved) boxSelectBones(ae, bx, bx.add);
          else if (!bx.add) selectBone(ae, null, false);
        }
        ext.viewport.invalidate();
        return;
      }
      if (TS && TS.drag) endTransform(true);
    },
  };

  /* ---- キー ---- */
  function startKeyTransform(kind) {
    let p = mouseP();
    if (RG.hp === 'touch') {
      // 指で操作するときは、回転・拡大縮小の「ダイヤル」の基準を、ピボットから少し離れた位置にする
      const ae = activeArm();
      const sel = ae ? selBones(ae) : [];
      if (sel.length && kind !== 'g') {
        const sol = RG.mode === 'bone' ? null : solveRig(ae);
        const Wa = worldOf(ae);
        const hs = sel.map((b) => (sol ? posOf(sol.M.get(b.id)) : v3(b.head)));
        const c = hs.reduce((a, h) => a.add(h), new (T().Vector3)()).divideScalar(hs.length).applyMatrix4(Wa);
        const sp = toScreen(c);
        p = { x: sp.x + 110, y: sp.y };
      }
    }
    if (beginTransform(kind, null, p.x, p.y)) { TS.keyDrive = true; NOTE({ g: '移動', r: '回転', s: '拡大縮小', roll: 'ロール' }[kind] + ': クリック・Enter で確定 / 右クリック・Esc で取り消し / X・Y・Z(2回でローカル・Shiftで平面)/ 数字で数値入力 / Shift 精密・Ctrl きざみ', 3200); }
  }
  function rigKey(e) {
    const mode = ext.mode.current();
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const mod = e.ctrlKey || e.metaKey;
    if (TS && TS.keyDrive) {
      const redo = () => applyTransform(TS, TS.ex, TS.ey);
      if (k === 'Escape') { endTransform(false); return true; }
      if (k === 'Enter' || k === ' ') { endTransform(true); return true; }
      if (k === 'x' || k === 'y' || k === 'z') {
        // 1回押す = グローバル軸 / もう1回 = ローカル軸 / もう1回 = 解除。Shift+軸 = その軸を除いた平面
        if (e.shiftKey) {
          if (TS.axis === k && TS.plane) { TS.axis = null; TS.plane = false; TS.local = false; }
          else { TS.axis = k; TS.plane = true; TS.local = false; }
        } else if (TS.axis === k && !TS.plane && !TS.local) TS.local = true;
        else if (TS.axis === k && !TS.plane && TS.local) { TS.axis = null; TS.local = false; }
        else { TS.axis = k; TS.local = false; TS.plane = false; }
        redo();
        return true;
      }
      // 数値入力(移動はm・回転は度・拡大縮小は倍率)
      if (/^[0-9]$/.test(k) || k === '.') { TS.num += k; redo(); return true; }
      if (k === '-') { TS.num = TS.num.startsWith('-') ? TS.num.slice(1) : '-' + TS.num; redo(); return true; }
      if (k === 'Backspace') { TS.num = TS.num.slice(0, -1); redo(); return true; }
      return true;
    }
    if (mode === 'weight' && WPS && !mod && !e.altKey && (k === '[' || k === ']')) { wpStep(k === '[' ? 'parent' : 'child'); return true; } // 描くボーンを、親へ・子へ
    if (mode === 'object') {
      if (mod && k === 'p') { parentMenu(); return true; }
      if (e.altKey && k === 'p') { clearParent(); return true; }
      if (k === 'Tab' && !mod && activeArm()) { ext.mode.enter('bone'); return true; }
      return false;
    }
    if (mode === 'bone' || mode === 'pose') {
      const ae = activeArm();
      if (!ae) return false;
      if (k === 'Tab') { ext.mode.exit(); return true; }
      if (k === 'g' && !mod && !e.altKey) { startKeyTransform('g'); return true; }
      if (k === 'r' && !mod && !e.altKey) { startKeyTransform('r'); return true; }
      if (k === 's' && !mod && !e.altKey) { startKeyTransform('s'); return true; }
      if (k === 'a' && !mod) { const s = selOf(ae.id); s.clear(); if (!e.altKey) for (const b of rigOf(ae).bones) if (!isHid(rigOf(ae), b.id)) s.add(b.id); ext.viewport.invalidate(); UI.refresh(); return true; }
      if (mod && k === 'i') { invertSel(ae); ext.viewport.invalidate(); UI.refresh(); return true; }
      if (!mod && !e.altKey && (k === '[' || k === ']')) { if (selectRelative(ae, k === '[' ? 'parent' : 'child', e.shiftKey)) { ext.viewport.invalidate(); UI.refresh(); } else NOTE(k === '[' ? '親のボーンがありません' : '子のボーンがありません', 1600); return true; }
      if (!mod && !e.altKey && k === 'l') { const p = mouseP(); const id = hitBone(ae, p); if (id != null) { selectLinked(ae, id, e.shiftKey); ext.viewport.invalidate(); UI.refresh(); } else NOTE('マウスの下にボーンがありません(L: つながったボーンを選びます)', 1800); return true; }
      if (e.altKey && !mod && k === 'h') { if (revealBones(ae)) commitRig('ボーンを表示'); else NOTE('隠したボーンはありません', 1400); return true; }
      if (!mod && !e.altKey && k === 'h') { const rg = rigOf(ae); const ids = e.shiftKey ? rg.bones.filter((b) => !selOf(ae.id).has(b.id) && !isHid(rg, b.id)).map((b) => b.id) : selBones(ae).map((b) => b.id); if (ids.length) { hideBones(ae, ids); commitRig(e.shiftKey ? '選択以外を隠す' : 'ボーンを隠す'); } return true; }
      if (mode === 'bone') {
        if (k === 'e' && !mod) { extrudeBone(ae); commitRig('ボーンの押し出し'); startKeyTransform('g'); return true; }
        if (mod && k === 'r') { startKeyTransform('roll'); return true; }
        if (e.altKey && !mod && k === 'f') { const n = switchDirection(ae, selBones(ae).map((b) => b.id)); if (n) commitRig('ボーンの向きを反転'); else NOTE('ボーンを選んでください', 1400); return true; }
        if (e.altKey && !mod && k === 'p') { const ids = selBones(ae).map((b) => b.id); if (ids.length && setBoneParent(ae, ids, null, false)) commitRig('ボーンの親を解除'); return true; }
        if (k === 'x' || k === 'Delete') { const ids = selBones(ae).map((b) => b.id); if (ids.length) { deleteBones(ae, ids); commitRig('ボーンを削除'); } return true; }
        if (e.shiftKey && k === 'd') { duplicateBones(ae, selBones(ae).map((b) => b.id)); commitRig('ボーンを複製'); startKeyTransform('g'); return true; }
        if (mod && k === 'm') { mirrorBones(ae, selBones(ae).map((b) => b.id)); commitRig('ボーンをミラー'); return true; }
        if (e.shiftKey && k === 'a') { addBone(ae); commitRig('ボーンを追加'); return true; }
        if (e.altKey && k === 'c') { if (toggleConnect(ae, selBones(ae).map((b) => b.id))) commitRig('接続の切り替え'); return true; }
        if (mod && k === 'p') { const act = activeBone(ae.id); const ids = selBones(ae).map((b) => b.id).filter((i) => i !== act); if (act != null && ids.length && setBoneParent(ae, ids, act, false)) commitRig('ボーンの親を設定'); else NOTE('子にするボーンを選んでから、親にするボーンを最後に選んでください'); return true; }
      } else {
        if (e.altKey && (k === 'g' || k === 'r' || k === 's')) { resetPose(ae, selBones(ae).map((b) => b.id), { t: k === 'g', q: k === 'r', s: k === 's' }); commitRig('ポーズをリセット'); return true; }
        if (mod && e.shiftKey && k === 'v') { if (pastePose(ae, true)) commitRig('ミラー貼り付け'); return true; }
        if (mod && k === 'c') { NOTE(copyPose(ae, selBones(ae).map((b) => b.id)) + '本のポーズをコピーしました', 1800); return true; }
        if (mod && k === 'v') { if (pastePose(ae, false)) commitRig('ポーズの貼り付け'); return true; }
      }
      return false;
    }
    if (mode === 'weight') {
      if (k === '[' || k === ']') { WP.radius = clamp(WP.radius + (k === ']' ? 1 : -1) * (e.shiftKey ? 20 : 5), 8, 300); UI.refresh(); return true; }
      if (e.shiftKey && (k === 'x' || k === 'y' || k === 'z')) { const i = 'xyz'.indexOf(k); WP.sym[i] = !WP.sym[i]; UI.refresh(); return true; }
      if (k === 'Tab') { ext.mode.exit(); return true; }
    }
    return false;
  }

  /* ---- プロパティ欄 ---- */
  const CSS9 = `
#three-editor .rg9{display:flex;flex-direction:column;gap:8px;font-size:12px}
#three-editor .rg9 .rg-h{margin-top:4px;padding-top:6px;border-top:1px solid #ffffff22;font-weight:600;color:var(--te-tx)}
#three-editor .rg9 .rg-r{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
#three-editor .rg9 .rg-r>label{display:flex;align-items:center;gap:4px;color:#cfcfcf}
#three-editor .rg9 button{min-height:34px;padding:0 9px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;cursor:pointer}
#three-editor .rg9 button:hover{background:#ffffff1f}
#three-editor .rg9 button[aria-pressed="true"]{background:var(--te-ac);color:#fff;border-color:transparent}
#three-editor .rg9 button:disabled{opacity:.4}
#three-editor .rg9 input[type=number],#three-editor .rg9 input[type=text],#three-editor .rg9 select{min-height:30px;padding:0 5px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit}
#three-editor .rg9 input[type=number]{width:62px}
#three-editor .rg9 input[type=range]{flex:1;min-width:90px}
#three-editor .rg9 .rg-list{display:flex;flex-direction:column;gap:2px;max-height:190px;overflow:auto;border:1px solid #ffffff1c;border-radius:6px;padding:3px}
#three-editor .rg9 .rg-list button{min-height:30px;text-align:left;border-color:transparent}
#three-editor .rg9 .rg-list button.sel{background:#ff9a3c33;border-color:#ff9a3c}
#three-editor .rg9 .rg-list button.act{background:#ffd24d44;border-color:#ffd24d}
#three-editor .rg9 .rg-card{border:1px solid #ffffff1f;border-radius:6px;padding:6px;display:flex;flex-direction:column;gap:5px;background:#ffffff08}
#three-editor .rg9 .rg-note{color:var(--te-dim);line-height:1.5}
#three-editor .rg9 .rg-warn{color:#ffd9a0;line-height:1.5}
#three-editor .te-row.rig-drop{outline:2px solid #8a5cff;outline-offset:-2px;background:#8a5cff33}
`;
  const btn = (a, v, label, o) => `<button type="button" data-a="${a}"${v != null ? ` data-v="${v}"` : ''}${o && o.id != null ? ` data-id="${o.id}"` : ''}${o && o.on != null ? ` aria-pressed="${!!o.on}"` : ''}${o && o.dis ? ' disabled' : ''}${o && o.title ? ` title="${esc(o.title)}"` : ''}>${label}</button>`;
  const numIn = (a, f, val, o) => `<input type="number" data-a="${a}" data-f="${f}"${o && o.id != null ? ` data-id="${o.id}"` : ''}${o && o.i != null ? ` data-i="${o.i}"` : ''} step="${(o && o.step) || 0.05}" value="${+(+val).toFixed(4)}"${o && o.min != null ? ` min="${o.min}"` : ''}${o && o.max != null ? ` max="${o.max}"` : ''} aria-label="${esc((o && o.l) || f)}">`;
  const targetOpts = (cur, selfArm) => {
    let h = `<option value="">(なし)</option>`;
    const val = (t) => (!t ? '' : t.type === 'obj' ? 'o:' + t.id : `b:${t.id}:${t.bone}`);
    const cv = val(cur);
    for (const en of entries()) {
      const s = 'o:' + en.id;
      h += `<option value="${s}"${cv === s ? ' selected' : ''}>${esc(en.name)}</option>`;
    }
    for (const ae of armEntries()) for (const b of (rigOf(ae) || { bones: [] }).bones) {
      const s = `b:${ae.id}:${b.id}`;
      h += `<option value="${s}"${cv === s ? ' selected' : ''}>${esc(ae.name)} / ${esc(b.name)}</option>`;
    }
    void selfArm;
    return h;
  };
  const parseTarget = (v) => {
    if (!v) return null;
    const p = v.split(':');
    return p[0] === 'o' ? { type: 'obj', id: +p[1] } : { type: 'bone', id: +p[1], bone: +p[2] };
  };
  const targetSel = (a, id, cur, f) => `<select data-a="${a}" data-id="${id}" data-f="${f || 'target'}">${targetOpts(cur)}</select>`;
  function consHtml(rig, filter, arm) {
    const list = (rig.cons || []).filter(filter);
    let h = `<div class="rg-r"><select data-a="con-type">${Object.keys(CON_TYPES).map((k) => `<option value="${k}">${CON_TYPES[k][0]}</option>`).join('')}</select>${btn('con-add', null, '＋ コンストレイントを追加')}</div>`;
    for (const c of list) {
      const P = c.p || {};
      let ex = '';
      if (c.type === 'copyloc' || c.type === 'copyrot' || c.type === 'copyscale') ex = `<div class="rg-r">軸 ${[0, 1, 2].map((i) => `<label><input type="checkbox" data-a="conf" data-id="${c.id}" data-f="axis" data-i="${i}"${(P.axes || [1, 1, 1])[i] ? ' checked' : ''}>${'XYZ'[i]}</label>`).join('')}</div>`;
      else if (c.type === 'track') ex = `<div class="rg-r">向ける軸 <select data-a="conf" data-id="${c.id}" data-f="trackaxis">${['Y', '-Y', 'X', '-X', 'Z', '-Z'].map((a) => `<option${(P.axis || 'Y') === a ? ' selected' : ''}>${a}</option>`).join('')}</select></div>`;
      else if (c.type === 'limit') {
        ex = ['loc', 'rot', 'scale'].map((g) => `<div class="rg-r">${{ loc: '位置', rot: '回転(°)', scale: '拡大' }[g]} ${[0, 1, 2].map((i) => { const r = (P[g] || [])[i]; return `<label>${'XYZ'[i]}<input type="checkbox" data-a="conf" data-id="${c.id}" data-f="lim-${g}-on" data-i="${i}"${r ? ' checked' : ''}></label>${r ? numIn('conf', `lim-${g}-min`, r[0], { id: c.id, i, step: g === 'rot' ? 5 : 0.1, l: '最小' }) + numIn('conf', `lim-${g}-max`, r[1], { id: c.id, i, step: g === 'rot' ? 5 : 0.1, l: '最大' }) : ''}`; }).join(' ')}</div>`).join('');
      }
      h += `<div class="rg-card"><div class="rg-r"><label><input type="checkbox" data-a="conf" data-id="${c.id}" data-f="on"${c.on ? ' checked' : ''}>${esc(CON_TYPES[c.type][0])}</label>${btn('con-up', null, '↑', { id: c.id })}${btn('con-down', null, '↓', { id: c.id })}${btn('con-del', null, '削除', { id: c.id })}</div>${c.type === 'limit' ? '' : `<div class="rg-r">ターゲット ${targetSel('conf', c.id, c.target)}</div>`}${ex}<div class="rg-r">影響 <input type="range" min="0" max="1" step="0.01" data-a="conf" data-id="${c.id}" data-f="influence" value="${c.influence}"></div></div>`;
    }
    void arm;
    return h;
  }
  function armHtml(e, rig) {
    const mode = RG.mode;
    const sel = selOf(e.id);
    const act = activeBone(e.id);
    const ab = boneById(rig, act);
    let h = `<div class="rg9">`;
    h += `<div class="rg-r">${btn('mode', 'object', 'オブジェクト', { on: !mode })}${btn('mode', 'bone', 'ボーン編集', { on: mode === 'bone' })}${btn('mode', 'pose', 'ポーズ', { on: mode === 'pose' })}</div>`;
    h += `<div class="rg-r"><label>表示 <select data-a="disp">${[['octa', '八面体'], ['stick', 'スティック'], ['ball', 'ボール&スティック']].map((o) => `<option value="${o[0]}"${rig.display === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label><label><input type="checkbox" data-a="front"${rig.front ? ' checked' : ''}>手前に表示(X線)</label></div>`;
    if (!rig.bones.length) h += `<div class="rg-note">ボーンがありません。「ボーン編集」で追加するか、テンプレートから作れます。</div><div class="rg-r">${btn('tmpl', 'human', '人型を作る')}${btn('tmpl', 'chain', 'チェーンを作る')}</div>`;
    if (mode) {
      h += `<div class="rg-r">${btn('tool', 'none', '選択', { on: !RG.tool })}${btn('tool', 'g', '移動', { on: RG.tool === 'g' })}${btn('tool', 'r', '回転', { on: RG.tool === 'r' })}${btn('tool', 's', '拡大縮小', { on: RG.tool === 's' })}${mode === 'bone' ? btn('tool', 'roll', 'ロール', { on: RG.tool === 'roll' }) : ''}</div>`;
      h += `<div class="rg-r">軸 ${['free', 'x', 'y', 'z'].map((a) => btn('axis', a, a === 'free' ? '自由' : a.toUpperCase(), { on: (RG.axis || 'free') === a })).join('')}<label><input type="checkbox" data-a="extend"${RG.extend ? ' checked' : ''}>追加選択</label></div>`;
    }
    // ボーン一覧
    const depth = (b) => { let d = 0, x = b; while (x && x.parent != null && d < 40) { x = boneById(rig, x.parent); d++; } return d; };
    h += `<div class="rg-h">ボーン(${rig.bones.length})</div><div class="rg-list">${topoOrder(rig).map((b) => `<button type="button" data-a="pick" data-id="${b.id}" class="${act === b.id ? 'act' : sel.has(b.id) ? 'sel' : ''}" style="padding-left:${6 + depth(b) * 12}px">${b.conn ? '└ ' : ''}${esc(b.name)}</button>`).join('') || '<div class="rg-note">(なし)</div>'}</div>`;
    if (mode === 'bone') {
      h += `<div class="rg-r">${btn('op', 'add', '追加')}${btn('op', 'extrude', '押し出し(E)')}${btn('op', 'split', '分割')}${btn('op', 'dup', '複製')}${btn('op', 'mirror', 'ミラー(.L/.R)')}${btn('op', 'del', '削除')}${btn('op', 'conn', '接続')}${btn('op', 'parent', '親を設定')}${btn('op', 'unparent', '親を外す')}</div>`;
      if (ab) {
        h += `<div class="rg-h">アクティブなボーン</div><div class="rg-r"><input type="text" data-a="bf" data-f="name" value="${esc(ab.name)}" aria-label="ボーンの名前" style="flex:1;min-width:100px"></div>`;
        h += `<div class="rg-r">頭 ${[0, 1, 2].map((i) => numIn('bf', 'head', ab.head[i], { i, l: '頭' + 'XYZ'[i] })).join('')}</div><div class="rg-r">先 ${[0, 1, 2].map((i) => numIn('bf', 'tail', ab.tail[i], { i, l: '先' + 'XYZ'[i] })).join('')}</div>`;
        h += `<div class="rg-r">ロール° ${numIn('bf', 'roll', ab.roll, { step: 5 })} エンベロープ ${numIn('bf', 'env', (rig.env && rig.env[ab.id]) || 0, { step: 0.02, min: 0 })}</div>`;
        h += `<div class="rg-r"><label><input type="checkbox" data-a="bf" data-f="deform"${ab.deform !== false ? ' checked' : ''}>変形する</label><label><input type="checkbox" data-a="bf" data-f="inheritRot"${ab.inheritRot !== false ? ' checked' : ''}>回転を継承</label><label><input type="checkbox" data-a="bf" data-f="inheritScale"${ab.inheritScale !== false ? ' checked' : ''}>拡大を継承</label></div>`;
        h += `<div class="rg-r">親 <select data-a="bf" data-f="parent"><option value="">(なし)</option>${rig.bones.filter((b) => b.id !== ab.id && !boneDescendants(rig, ab.id).includes(b.id)).map((b) => `<option value="${b.id}"${ab.parent === b.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>`;
      }
      h += `<div class="rg-r">分割数 ${numIn('splitn', 'n', RG.splitN || 2, { step: 1, min: 2, max: 16 })}</div>`;
    }
    if (ab && mode === 'pose') {
      const p = rig.pose[ab.id] || { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] };
      const eu = eulerOfQ(p.q);
      h += `<div class="rg-h">ポーズ: ${esc(ab.name)}</div>`;
      h += `<div class="rg-r">位置 ${[0, 1, 2].map((i) => numIn('pf', 't', p.t[i], { i, l: '位置' + 'XYZ'[i], step: 0.02 })).join('')}</div><div class="rg-r">回転° ${[0, 1, 2].map((i) => numIn('pf', 'r', eu[i], { i, l: '回転' + 'XYZ'[i], step: 5 })).join('')}</div><div class="rg-r">拡大 ${[0, 1, 2].map((i) => numIn('pf', 's', p.s[i], { i, l: '拡大' + 'XYZ'[i], step: 0.05 })).join('')}</div>`;
      h += `<div class="rg-r">${btn('pose', 'reset-t', '位置リセット')}${btn('pose', 'reset-r', '回転リセット')}${btn('pose', 'reset-s', '拡大リセット')}${btn('pose', 'reset-all', '選択をリセット')}${btn('pose', 'reset-everything', '全ボーンをリセット')}</div>`;
      h += `<div class="rg-r">${btn('pose', 'copy', 'コピー')}${btn('pose', 'paste', '貼り付け')}${btn('pose', 'mpaste', 'ミラー貼り付け')}</div>`;
      h += `<div class="rg-h">回転の制限(°)</div>` + [0, 1, 2].map((i) => { const r = ab.lim && ab.lim[i]; return `<div class="rg-r"><label>${'XYZ'[i]}<input type="checkbox" data-a="lim" data-i="${i}" data-f="on"${r ? ' checked' : ''}></label>${r ? numIn('lim', 'min', r[0], { i, step: 5, l: '最小' }) + numIn('lim', 'max', r[1], { i, step: 5, l: '最大' }) : '<span class="rg-note">制限なし</span>'}</div>`; }).join('');
    }
    // ポーズライブラリ
    if (mode === 'pose') {
      h += `<div class="rg-h">ポーズライブラリ</div><div class="rg-r"><input type="text" id="rg-libname" placeholder="名前" style="flex:1;min-width:90px">${btn('lib', 'save', '現在のポーズを保存')}</div>`;
      for (const l of rig.lib) h += `<div class="rg-card"><div class="rg-r"><b style="flex:1">${esc(l.name)}</b>${btn('lib', 'apply', '適用', { id: l.id })}${btn('lib', 'part', '選択ボーンだけ', { id: l.id })}${btn('lib', 'del', '削除', { id: l.id })}</div><div class="rg-r">ブレンド <input type="range" min="0" max="1" step="0.01" value="1" data-a="libblend" data-id="${l.id}"></div></div>`;
    }
    // IK
    h += `<div class="rg-h">IK</div>`;
    h += `<div class="rg-r">${btn('ik-add', null, '選択ボーンにIKを追加', { dis: !ab })}</div>`;
    for (const ik of rig.ik) {
      const tip = boneById(rig, ik.bone);
      h += `<div class="rg-card"><div class="rg-r"><label><input type="checkbox" data-a="ikf" data-id="${ik.id}" data-f="on"${ik.on ? ' checked' : ''}><b>${esc(ik.name || 'IK')}</b> (先端: ${tip ? esc(tip.name) : '?'})</label>${btn('ik-del', null, '削除', { id: ik.id })}</div>
<div class="rg-r">チェーンの長さ ${numIn('ikf', 'chain', ik.chain, { id: ik.id, step: 1, min: 1, max: 32 })} 解法 <select data-a="ikf" data-id="${ik.id}" data-f="solver">${[['auto', '自動(2本は解析解/FABRIK)'], ['fabrik', 'FABRIK'], ['ccd', 'CCD(各軸の制限)']].map((o) => `<option value="${o[0]}"${(ik.solver || 'auto') === o[0] ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></div>
<div class="rg-r">ターゲット ${targetSel('ikf', ik.id, ik.target)}</div><div class="rg-r">ポール ${targetSel('ikf', ik.id, ik.pole, 'pole')} 角度° ${numIn('ikf', 'poleAngle', ik.poleAngle, { id: ik.id, step: 5 })}</div>
<div class="rg-r">反復 ${numIn('ikf', 'iter', ik.iter, { id: ik.id, step: 1, min: 1, max: 200 })} 許容 ${numIn('ikf', 'tol', ik.tol, { id: ik.id, step: 0.001, min: 0.00001 })}</div><div class="rg-r">FK ⇄ IK <input type="range" min="0" max="1" step="0.01" data-a="ikf" data-id="${ik.id}" data-f="influence" value="${ik.influence}"></div></div>`;
    }
    const warn = (SOLVE_CACHE.get(e.id) || { res: { warn: [] } }).res.warn;
    if (warn && warn.length) h += warn.map((w) => `<div class="rg-warn">${esc(w)}</div>`).join('');
    // ボーンのコンストレイント
    if (ab) h += `<div class="rg-h">ボーンのコンストレイント: ${esc(ab.name)}</div>` + consHtml(rig, (c) => c.owner && c.owner.type === 'bone' && c.owner.bone === ab.id, e);
    return h + '</div>';
  }
  function armAct(ev) {
    const t = ev.target.closest('[data-a]');
    if (!t) return;
    const e = activeArm();
    if (!e) return;
    const rig = ensureRig(e);
    const a = t.dataset.a;
    const v = t.dataset.v;
    const isChange = ev.type === 'change';
    const isInput = ev.type === 'input';
    const id = t.dataset.id != null ? +t.dataset.id : null;
    const ids = () => selBones(e).map((b) => b.id);
    const live = (label) => { if (isChange) commitRig(label); else ext.viewport.invalidate(); };
    if (ev.type === 'click') {
      if (a === 'mode') { if (v === 'object') ext.mode.exit(); else ext.mode.enter(v); }
      else if (a === 'tool') { RG.tool = v === 'none' ? null : v; UI.refresh(); }
      else if (a === 'axis') { RG.axis = v === 'free' ? null : v; UI.refresh(); }
      else if (a === 'pick') selectBone(e, id, ev.shiftKey || RG.extend);
      else if (a === 'tmpl') { if (v === 'human') buildHumanoid(e); else buildChain(e, 5); commitRig('ボーンを作成'); }
      else if (a === 'op') {
        const sel = ids();
        if (v === 'add') { addBone(e); commitRig('ボーンを追加'); }
        else if (v === 'extrude') { if (extrudeBone(e)) commitRig('ボーンの押し出し'); else NOTE('ボーンを選んでください'); }
        else if (v === 'split') { if (sel.length && splitBone(e, RG.splitN || 2)) commitRig('ボーンを分割'); else NOTE('ボーンを選んでください'); }
        else if (v === 'dup') { if (sel.length) { duplicateBones(e, sel); commitRig('ボーンを複製'); } else NOTE('ボーンを選んでください'); }
        else if (v === 'mirror') { if (sel.length) { mirrorBones(e, sel); commitRig('ボーンをミラー'); } else NOTE('ボーンを選んでください'); }
        else if (v === 'del') { if (sel.length) { deleteBones(e, sel); commitRig('ボーンを削除'); } else NOTE('ボーンを選んでください'); }
        else if (v === 'conn') { if (toggleConnect(e, sel)) commitRig('接続の切り替え'); else NOTE('親のあるボーンを選んでください'); }
        else if (v === 'parent') { const act = activeBone(e.id); const kids = sel.filter((i) => i !== act); if (act != null && kids.length && setBoneParent(e, kids, act, false)) commitRig('ボーンの親を設定'); else NOTE('子にするボーンを選んでから、親にするボーンを最後(アクティブ)に選んでください'); }
        else if (v === 'unparent') { if (sel.length && setBoneParent(e, sel, null, false)) commitRig('ボーンの親を外す'); }
      } else if (a === 'pose') {
        const sel = ids();
        if (v === 'reset-t') resetPose(e, sel, { t: true }); else if (v === 'reset-r') resetPose(e, sel, { q: true }); else if (v === 'reset-s') resetPose(e, sel, { s: true });
        else if (v === 'reset-all') resetPose(e, sel); else if (v === 'reset-everything') resetPose(e, rig.bones.map((b) => b.id));
        else if (v === 'copy') { NOTE(copyPose(e, sel) + '本のポーズをコピーしました', 1800); return; }
        else if (v === 'paste') { if (!pastePose(e, false)) NOTE('コピーしたポーズがありません'); }
        else if (v === 'mpaste') { if (!pastePose(e, true)) NOTE('コピーしたポーズがありません'); }
        commitRig('ポーズ');
      } else if (a === 'lib') {
        if (v === 'save') { const el = t.closest('.rg9').querySelector('#rg-libname'); libSave(e, el && el.value.trim()); commitRig('ポーズを保存'); }
        else if (v === 'apply') { libApply(e, id, { blend: LIBBLEND[id] }); commitRig('ポーズを適用'); }
        else if (v === 'part') { libApply(e, id, { only: ids(), blend: LIBBLEND[id] }); commitRig('ポーズを部分適用'); }
        else if (v === 'del') { rig.lib = rig.lib.filter((l) => l.id !== id); commitRig('ポーズを削除'); }
      } else if (a === 'ik-add') { const ab = activeBone(e.id); if (ab != null) { addIK(e, ab, { target: null }); commitRig('IKを追加'); } }
      else if (a === 'ik-del') { rig.ik = rig.ik.filter((i) => i.id !== id); commitRig('IKを削除'); }
      else if (a === 'con-add') { const ab = activeBone(e.id); const type = t.closest('.rg9').querySelector('[data-a="con-type"]').value; if (ab != null) { addCon(e, { type: 'bone', bone: ab }, type); commitRig('コンストレイントを追加'); } }
      else if (a === 'con-del') { rig.cons = rig.cons.filter((c) => c.id !== id); commitRig('コンストレイントを削除'); }
      else if (a === 'con-up') { moveCon(rig, id, -1); commitRig('コンストレイントの順序'); }
      else if (a === 'con-down') { moveCon(rig, id, 1); commitRig('コンストレイントの順序'); }
      return;
    }
    if (!isChange && !isInput) return;
    if (a === 'disp') { rig.display = t.value; commitRig('ボーンの表示'); }
    else if (a === 'front') { rig.front = t.checked; commitRig('X線表示'); }
    else if (a === 'extend') { RG.extend = t.checked; }
    else if (a === 'splitn') RG.splitN = clamp(Math.round(+t.value) || 2, 2, 16);
    else if (a === 'bf') {
      const b = boneById(rig, activeBone(e.id));
      if (!b) return;
      const f = t.dataset.f;
      if (f === 'name') { if (isChange) { b.name = t.value.trim() ? (rig.bones.some((x) => x !== b && x.name === t.value.trim()) ? uniqueBoneName(rig, t.value.trim()) : t.value.trim()) : b.name; commitRig('ボーン名'); } return; }
      if (f === 'head' || f === 'tail') { b[f][+t.dataset.i] = num(t.value); fixConnected(rig); live('ボーンの位置'); return; }
      if (f === 'roll') b.roll = num(t.value);
      else if (f === 'env') { rig.env = rig.env || {}; rig.env[b.id] = Math.max(0, num(t.value)); }
      else if (f === 'deform' || f === 'inheritRot' || f === 'inheritScale') b[f] = t.checked;
      else if (f === 'parent') { if (isChange) { setBoneParent(e, [b.id], t.value === '' ? null : +t.value, false); commitRig('ボーンの親'); } return; }
      live('ボーンの設定');
    } else if (a === 'pf') {
      const b = boneById(rig, activeBone(e.id));
      if (!b) return;
      const p = poseOf(rig, b.id);
      const i = +t.dataset.i;
      if (t.dataset.f === 't') p.t[i] = num(t.value);
      else if (t.dataset.f === 's') p.s[i] = num(t.value, 1) || 1e-3;
      else { const eu = eulerOfQ(p.q); eu[i] = num(t.value); p.q = qOfEuler(eu); }
      live('ポーズ');
    } else if (a === 'lim') {
      const b = boneById(rig, activeBone(e.id));
      if (!b) return;
      b.lim = b.lim || [null, null, null];
      const i = +t.dataset.i;
      if (t.dataset.f === 'on') { b.lim[i] = t.checked ? [-90, 90] : null; if (!b.lim.some(Boolean)) b.lim = null; if (isChange) commitRig('回転の制限'); return; }
      b.lim[i] = b.lim[i] || [-90, 90];
      b.lim[i][t.dataset.f === 'min' ? 0 : 1] = num(t.value);
      live('回転の制限');
    } else if (a === 'libblend') {
      LIBBLEND[id] = +t.value;
      if (!LIBBASE[id]) LIBBASE[id] = poseSnapshot(e, null);
      libApply(e, id, { blend: LIBBLEND[id], base: LIBBASE[id] });
      if (isChange) { LIBBASE[id] = null; commitRig('ポーズのブレンド'); } else ext.viewport.invalidate();
    } else if (a === 'ikf') {
      const ik = rig.ik.find((x) => x.id === id);
      if (!ik) return;
      const f = t.dataset.f;
      if (f === 'on') ik.on = t.checked;
      else if (f === 'target') ik.target = parseTarget(t.value);
      else if (f === 'pole') ik.pole = parseTarget(t.value);
      else if (f === 'solver') ik.solver = t.value;
      else ik[f] = num(t.value, ik[f]);
      live('IK');
    } else if (a === 'conf') {
      const c = rig.cons.find((x) => x.id === id);
      if (!c) return;
      conField(c, t);
      live('コンストレイント');
    }
  }
  const LIBBLEND = {};
  const LIBBASE = {};
  function conField(c, t) {
    const f = t.dataset.f;
    const i = +t.dataset.i;
    c.p = c.p || {};
    if (f === 'on') c.on = t.checked;
    else if (f === 'target') c.target = parseTarget(t.value);
    else if (f === 'influence') c.influence = clamp(num(t.value, 1), 0, 1);
    else if (f === 'axis') { c.p.axes = c.p.axes || [true, true, true]; c.p.axes[i] = t.checked; }
    else if (f === 'trackaxis') c.p.axis = t.value;
    else if (f.startsWith('lim-')) {
      const [, g, k] = f.split('-');
      c.p[g] = c.p[g] || [null, null, null];
      if (k === 'on') c.p[g][i] = t.checked ? [g === 'scale' ? 0.5 : g === 'rot' ? -90 : -1, g === 'scale' ? 1.5 : g === 'rot' ? 90 : 1] : null;
      else if (c.p[g][i]) c.p[g][i][k === 'min' ? 0 : 1] = num(t.value);
    }
  }
  // セクションの共通: シグネチャが変わったときだけ作り直す(入力中の欄を壊さない)
  function mountSection(body, sig, html, onEvent) {
    if (body._sig !== sig) {
      body._sig = sig;
      body.innerHTML = html;
    }
    if (!body._wired) {
      body._wired = true;
      for (const ty of ['click', 'change', 'input']) body.addEventListener(ty, onEvent);
    }
  }
  function armSection(body, pub) {
    const e = ext.core.entry(pub.id);
    if (!isArm(e)) { body.innerHTML = ''; body._sig = ''; return; }
    const rig = ensureRig(e);
    const sig = JSON.stringify([rig, RG.mode, [...selOf(e.id)], activeBone(e.id), RG.tool, RG.axis, RG.extend, RG.splitN, ((SOLVE_CACHE.get(e.id) || { res: { warn: [] } }).res.warn || []).join('|'), !!RG.clip]);
    mountSection(body, sig, armHtml(e, rig), armAct);
  }
  /* ---- メッシュ: バインド・ウェイトペイント ---- */
  function meshHtml(e) {
    const md = e.mods.find((m) => m.type === 'armature');
    const bound = md && md.p.arm != null ? ext.core.entry(md.p.arm) : null;
    const arms = armEntries();
    let h = `<div class="rg9">`;
    h += `<div class="rg-r">アーマチュア <select data-a="m-arm">${arms.length ? '' : '<option value="">(なし)</option>'}${arms.map((a) => `<option value="${a.id}"${bound && bound.id === a.id ? ' selected' : (!bound && ext.objects.selection().ids.includes(a.id) ? ' selected' : '')}>${esc(a.name)}</option>`).join('')}</select></div>`;
    h += `<div class="rg-r">${btn('m-bind', 'auto', 'バインド(自動ウェイト)', { dis: !arms.length })}${btn('m-bind', 'empty', 'バインド(空のウェイト)', { dis: !arms.length })}${btn('m-bind', 'none', '親にするだけ', { dis: !arms.length })}${md ? btn('m-unbind', null, 'バインド解除') : ''}</div>`;
    if (bound) {
      h += `<div class="rg-r">${btn('m-weight', null, RG.mode === 'weight' ? 'ウェイトペイントを終える' : 'ウェイトペイントへ', { on: RG.mode === 'weight' })}${btn('m-auto', null, '自動ウェイトをやり直す')}</div>`;
      if (RG.mode === 'weight' && WPS) {
        const rig = rigOf(bound);
        h += `<div class="rg-h">ブラシ</div><div class="rg-r">${Object.keys(WP_BRUSHES).map((k) => btn('w-brush', k, WP_BRUSHES[k], { on: WP.brush === k })).join('')}</div>`;
        const sl = (k, l, mn, mx, st) => `<div class="rg-r"><span style="width:72px">${l}</span><input type="range" min="${mn}" max="${mx}" step="${st}" data-a="w-set" data-f="${k}" value="${WP[k]}"><span>${+(+WP[k]).toFixed(2)}</span></div>`;
        h += sl('radius', '半径(px)', 8, 300, 1) + sl('strength', '強さ', 0.01, 1, 0.01) + sl('value', 'ウェイト値', 0, 1, 0.01);
        h += `<div class="rg-r">減衰 <select data-a="w-set" data-f="falloff">${Object.keys(FALLOFF_NAMES).map((k) => `<option value="${k}"${WP.falloff === k ? ' selected' : ''}>${FALLOFF_NAMES[k]}</option>`).join('')}</select></div>`;
        h += `<div class="rg-r"><label><input type="checkbox" data-a="w-set" data-f="front"${WP.front ? ' checked' : ''}>前面のみ</label><label><input type="checkbox" data-a="w-set" data-f="heat"${WP.heat ? ' checked' : ''}>ヒートマップ</label><label><input type="checkbox" data-a="w-set" data-f="norm"${WP.norm ? ' checked' : ''}>自動正規化</label></div>`;
        h += `<div class="rg-r">対称 ${[0, 1, 2].map((i) => `<label><input type="checkbox" data-a="w-sym" data-i="${i}"${WP.sym[i] ? ' checked' : ''}>${'XYZ'[i]}</label>`).join('')}<label><input type="checkbox" data-a="w-set" data-f="pressStr"${WP.pressStr ? ' checked' : ''}>筆圧→強さ</label><label><input type="checkbox" data-a="w-set" data-f="pressSize"${WP.pressSize ? ' checked' : ''}>筆圧→半径</label></div>`;
        h += `<div class="rg-r"><label><input type="checkbox" data-a="w-set" data-f="finger"${WP.finger ? ' checked' : ''}>指でも描く(タブレット)</label></div>`;
        h += `<div class="rg-h">ウェイトの操作</div><div class="rg-r">${['normalize|正規化', 'limit|影響数を4に制限', 'clean|クリーン(0.01未満を消す)', 'mirror|ミラー(+X→-X)', 'invert|アクティブを反転', 'clear|アクティブを消す'].map((s) => btn('w-op', s.split('|')[0], s.split('|')[1])).join('')}</div>`;
        const actB = rig.bones.find((b) => b.id === WP.active);
        const depthOf = (b) => { let d = 0, c = b; while (c && c.parent != null && d < 40) { c = rig.bones.find((x) => x.id === c.parent); d++; } return d; };
        const flt = (WP.filter || '').trim().toLowerCase();
        h += `<div class="rg-h">描くボーンを選ぶ</div><div class="rg-r">${btn('w-pickmode', null, 'ボーンを選ぶモード', { on: WP.pick })}${btn('w-showbones', null, 'ボーン表示', { on: WP.showBones })}</div>`;
        h += `<div class="rg-r"><span style="flex:1">いま描くボーン: <b>${actB ? esc(actB.name) : '(なし)'}</b></span>${btn('w-step', 'parent', '↑親')}${btn('w-step', 'child', '↓子')}</div>`;
        h += `<div class="rg-r" style="font-size:11px;opacity:.75">${WP.pick ? 'クリック/タップ: ボーンの近く→そのボーン、メッシュ上→そこを動かしているボーンを選びます' : 'Ctrl+クリックでも選べます(ボーンの近く/メッシュ上)'}</div>`;
        h += `<div class="rg-r"><input type="search" data-a="w-filter" placeholder="ボーン名で絞り込み" value="${esc(WP.filter || '')}" style="flex:1"></div>`;
        h += `<div class="rg-h">描くボーン(🔒=ロック)</div><div class="rg-list">${rig.bones.filter((b) => b.deform !== false).map((b) => { const lk = e.x.rig.lock && e.x.rig.lock[b.id]; const hid = flt && !b.name.toLowerCase().includes(flt); return `<div class="rg-r" style="gap:2px${hid ? ';display:none' : ''}"><button type="button" data-a="w-pick" data-id="${b.id}" class="${WP.active === b.id ? 'act' : ''}" style="flex:1;text-align:left;padding-left:${6 + depthOf(b) * 10}px">${esc(b.name)}</button><button type="button" data-a="w-lock" data-id="${b.id}" aria-pressed="${!!lk}" title="ロック" style="min-width:36px">${lk ? '🔒' : '🔓'}</button></div>`; }).join('')}</div>`;
      }
    }
    return h + '</div>';
  }
  function meshAct(ev) {
    const t = ev.target.closest('[data-a]');
    if (!t) return;
    const e = activeEntry();
    if (!e || isArm(e)) return;
    const a = t.dataset.a;
    const isChange = ev.type === 'change';
    const arm = () => { const s = t.closest('.rg9').querySelector('[data-a="m-arm"]'); return s && s.value ? ext.core.entry(+s.value) : null; };
    if (ev.type === 'click') {
      if (a === 'm-bind') { const ae = arm(); if (ae) bindMesh(e, ae, t.dataset.v); }
      else if (a === 'm-unbind') unbindMesh(e);
      else if (a === 'm-weight') { if (RG.mode === 'weight') ext.mode.exit(); else ext.mode.enter('weight'); }
      else if (a === 'm-auto') { const md = e.mods.find((m) => m.type === 'armature'); const ae = md && ext.core.entry(md.p.arm); if (ae) { autoWeights(e, ae, {}); if (WPS) WPS.vw = vwFromVG(e); SKIN_SIG.delete(e.id); ext.core.rebuild(e.id); commitRig('自動ウェイト'); if (WPS) wpBuild(); } }
      else if (a === 'w-brush') { WP.brush = t.dataset.v; UI.refresh(); }
      else if (a === 'w-op') wpOp(t.dataset.v);
      else if (a === 'w-pick') setWeightBone(+t.dataset.id, false);
      else if (a === 'w-pickmode') { WP.pick = !WP.pick; UI.refresh(); }
      else if (a === 'w-showbones') { WP.showBones = !WP.showBones; ext.viewport.invalidate(); UI.refresh(); }
      else if (a === 'w-step') wpStep(t.dataset.v);
      else if (a === 'w-lock') { e.x.rig.lock = e.x.rig.lock || {}; const k = +t.dataset.id; if (e.x.rig.lock[k]) delete e.x.rig.lock[k]; else e.x.rig.lock[k] = true; commitRig('ウェイトのロック'); }
      return;
    }
    if (!isChange && ev.type !== 'input') return;
    if (a === 'w-filter') {
      // 入力のたびに一覧を作り直すと入力欄の選択が外れるので、表示の出し入れだけをその場で行う
      WP.filter = t.value;
      const f = (t.value || '').trim().toLowerCase();
      for (const row of t.closest('.rg9').querySelectorAll('.rg-list > .rg-r')) {
        const nm = (row.querySelector('[data-a="w-pick"]') || {}).textContent || '';
        row.style.display = f && !nm.toLowerCase().includes(f) ? 'none' : '';
      }
      return;
    }
    if (a === 'w-set') {
      const f = t.dataset.f;
      if (t.type === 'checkbox') WP[f] = t.checked;
      else if (t.tagName === 'SELECT') WP[f] = t.value;
      else WP[f] = +t.value;
      if (f === 'heat') wpColors();
      if (isChange) UI.refresh();
    } else if (a === 'w-sym') { WP.sym[+t.dataset.i] = t.checked; }
  }
  function meshSection(body, pub) {
    const e = ext.core.entry(pub.id);
    if (!e || isArm(e) || !e.em || e.type === 'camera' || e.type === 'light' || e.type === 'empty' || !e.em.v.length) { body.innerHTML = ''; body._sig = ''; return; }
    const md = e.mods.find((m) => m.type === 'armature');
    const sig = JSON.stringify([md && md.p, RG.mode, WP, WPS ? 1 : 0, armEntries().map((a) => [a.id, a.name]), (e.x.rig && e.x.rig.lock) || null, ext.objects.selection().ids]);
    mountSection(body, sig, meshHtml(e), meshAct);
  }
  /* ---- オブジェクトのコンストレイント ---- */
  function objSection(body, pub) {
    const e = ext.core.entry(pub.id);
    if (!e) return;
    const rig = e.x.rig;
    const cons = rig && rig.cons ? rig.cons.filter((c) => c.owner && c.owner.type === 'obj') : [];
    const sig = JSON.stringify([cons, entries().map((x) => [x.id, x.name]), e.parent]);
    const html = `<div class="rg9"><div class="rg-r">親 <select data-a="o-parent"><option value="">(なし)</option>${entries().filter((x) => x.id !== e.id && !ext.parent.descendants(e.id).includes(x.id)).map((x) => `<option value="${x.id}"${e.parent === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>${consHtml(rig || { cons: [] }, (c) => c.owner && c.owner.type === 'obj', e)}</div>`;
    mountSection(body, sig, html, (ev) => {
      const t = ev.target.closest('[data-a]');
      const en = activeEntry();
      if (!t || !en) return;
      const a = t.dataset.a;
      const id = t.dataset.id != null ? +t.dataset.id : null;
      const r2 = isArm(en) ? ensureRig(en) : (en.x.rig = en.x.rig || {}); r2.cons = r2.cons || [];
      if (ev.type === 'click') {
        if (a === 'con-add') { addCon(en, { type: 'obj' }, t.closest('.rg9').querySelector('[data-a="con-type"]').value); commitRig('コンストレイントを追加'); }
        else if (a === 'con-del') { r2.cons = r2.cons.filter((c) => c.id !== id); commitRig('コンストレイントを削除'); }
        else if (a === 'con-up') { moveCon(r2, id, -1); commitRig('コンストレイントの順序'); }
        else if (a === 'con-down') { moveCon(r2, id, 1); commitRig('コンストレイントの順序'); }
        return;
      }
      if (ev.type !== 'change' && ev.type !== 'input') return;
      if (a === 'o-parent') { if (ev.type === 'change') { if (t.value === '') { try { ext.parent.clear(en.id, { keepTransform: true }); } catch (err) { NOTE(err.message); } } else parentSet(en.id, +t.value); commitRig('ペアレント'); } }
      else if (a === 'conf') { const c = r2.cons.find((x) => x.id === id); if (c) { conField(c, t); if (ev.type === 'change') commitRig('コンストレイント'); else ext.viewport.invalidate(); } }
    });
  }

  /* ---- テンプレート ---- */
  function buildChain(e, n) {
    const rig = ensureRig(e);
    let prev = null;
    for (let i = 0; i < n; i++) {
      const b = newBone(rig, { name: uniqueBoneName(rig, 'チェーン'), parent: prev ? prev.id : null, conn: !!prev, head: [0, i * 0.4, 0], tail: [0, (i + 1) * 0.4, 0] });
      rig.bones.push(b);
      prev = b;
    }
    selOf(e.id).clear();
    RG.active.set(e.id, null);
  }
  function buildHumanoid(e) {
    const rig = ensureRig(e);
    const mk = (name, parent, head, tail, conn) => {
      const p = parent ? rig.bones.find((b) => b.name === parent) : null;
      const b = newBone(rig, { name, parent: p ? p.id : null, conn: !!conn, head, tail });
      rig.bones.push(b);
      return b;
    };
    mk('腰', null, [0, 0.95, 0], [0, 1.08, 0]);
    mk('脊椎', '腰', [0, 1.08, 0], [0, 1.26, 0], true);
    mk('胸', '脊椎', [0, 1.26, 0], [0, 1.46, 0], true);
    mk('首', '胸', [0, 1.46, 0], [0, 1.56, 0], true);
    mk('頭', '首', [0, 1.56, 0], [0, 1.76, 0], true);
    for (const [s, x] of [['.L', 1], ['.R', -1]]) {
      mk('肩' + s, '胸', [0.04 * x, 1.42, 0], [0.17 * x, 1.42, 0]);
      mk('上腕' + s, '肩' + s, [0.17 * x, 1.42, 0], [0.45 * x, 1.42, 0], true);
      mk('前腕' + s, '上腕' + s, [0.45 * x, 1.42, 0], [0.72 * x, 1.42, 0], true);
      mk('手' + s, '前腕' + s, [0.72 * x, 1.42, 0], [0.84 * x, 1.42, 0], true);
      mk('上脚' + s, '腰', [0.09 * x, 0.95, 0], [0.09 * x, 0.52, 0.01]);
      mk('下脚' + s, '上脚' + s, [0.09 * x, 0.52, 0.01], [0.09 * x, 0.09, 0], true);
      mk('足' + s, '下脚' + s, [0.09 * x, 0.09, 0], [0.09 * x, 0.02, 0.14], true);
      mk('つま先' + s, '足' + s, [0.09 * x, 0.02, 0.14], [0.09 * x, 0.02, 0.24], true);
    }
    selOf(e.id).clear();
    RG.active.set(e.id, null);
  }
  function addArmature(kind) {
    const pub = ext.kinds.add('armature', { name: 'アーマチュア', commit: false });
    const e = pub && ext.core.entry(pub.id);
    const id = e && e.id;
    if (!e) return null;
    ensureRig(e);
    if (kind === 'human') buildHumanoid(e);
    else if (kind === 'chain') buildChain(e, 5);
    ext.objects.select([id], id);
    commitRig('アーマチュアを追加');
    return e;
  }

  /* ============================ 7. 組み込み(モード・メニュー・保存・アニメーション登録・API) ============================ */
  UI.refresh = () => { try { ext.ui.update(); } catch (_) { /* 表示だけ */ } };
  const style = document.createElement('style');
  style.id = 'three-rig-css';
  style.textContent = CSS9;
  document.head.append(style);

  // アーマチュア・モディファイア(スタック先頭に固定、追加メニューには出さない。「バインド」から付く)
  ext.modifiers.register('armature', { label: 'アーマチュア', def: () => ({ arm: null }), fields: [], run: modArmature }, { pin: 'top', hidden: true });
  // 形(頂点)が変わっても、重みを近い頂点から引き継ぐ
  ext.mesh.onTopologyChange((entry, oldEm, newEm) => {
    try { transferWeights(entry, oldEm, newEm); } catch (err) { console.warn('[three-rig] 重みを引き継げませんでした', err); }
    if (WPS && WPS.e === entry) { WPS.vw = vwFromVG(entry); WPS.adj = null; WPS.mir = {}; wpBuild(); }
  });
  ext.evaluate.use('constraint', objConstraintStage);
  ext.evaluate.use('rig', rigStage);

  const modeReset = () => { if (TS) endTransform(false); RG.tool = null; };
  ext.mode.register('bone', {
    label: 'ボーン編集', key: 'Tab', when: () => !!activeArm(), whenMsg: 'アーマチュアを選んでから、ボーン編集に入ってください',
    enter() { RG.mode = 'bone'; ext.viewport.invalidate(); UI.refresh(); },
    exit() { modeReset(); RG.mode = null; ext.viewport.invalidate(); UI.refresh(); },
  });
  ext.mode.register('pose', {
    label: 'ポーズ', when: () => !!activeArm(), whenMsg: 'アーマチュアを選んでから、ポーズモードに入ってください',
    enter() { RG.mode = 'pose'; ext.viewport.invalidate(); UI.refresh(); },
    exit() { modeReset(); RG.mode = null; ext.viewport.invalidate(); UI.refresh(); },
  });
  ext.mode.register('weight', {
    label: 'ウェイトペイント', when: () => !!wpEntry(), whenMsg: 'アーマチュアにバインドしたメッシュを選んでください',
    enter() { RG.mode = 'weight'; enterWeight(); },
    exit() { modeReset(); exitWeight(); RG.mode = null; UI.refresh(); },
  });
  // 変形中の情報(値・軸)と、ロック中のカーソル、ボックス選択の四角
  ext.viewport.overlay((c) => {
    const sz = ext.viewport.size();
    if (RG.mode === 'weight') drawWeightBones(c);
    if (RG.box && RG.box.moved) {
      const b = RG.box;
      const x = Math.min(b.x0, b.x1), y = Math.min(b.y0, b.y1), w = Math.abs(b.x1 - b.x0), h = Math.abs(b.y1 - b.y0);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(x, y, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.lineWidth = 1;
      c.setLineDash([5, 4]);
      c.strokeRect(x + 0.5, y + 0.5, w, h);
      c.setLineDash([]);
    }
    if (!TS) return;
    if (TS.locked) {
      const wr = (v, n) => (n > 0 ? ((v % n) + n) % n : v);
      const x = wr(TS.vx, sz.w), y = wr(TS.vy, sz.h);
      if (TS.kind !== 'g') {
        const ps = toScreen(TS.pivotW);
        c.strokeStyle = 'rgba(255,255,255,0.7)';
        c.lineWidth = 1;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.moveTo(ps.x, ps.y);
        c.lineTo(x, y);
        c.stroke();
        c.setLineDash([]);
      }
      c.strokeStyle = '#fff';
      c.fillStyle = '#000';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x - 9, y); c.lineTo(x + 9, y); c.moveTo(x, y - 9); c.lineTo(x, y + 9);
      c.stroke();
      c.beginPath();
      c.arc(x, y, 2.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    if (TS.info) {
      c.font = '13px sans-serif';
      const tw = c.measureText(TS.info).width + 20;
      c.fillStyle = 'rgba(0,0,0,0.62)';
      c.fillRect(8, sz.h - 34, tw, 26);
      c.fillStyle = '#fff';
      c.textBaseline = 'middle';
      c.fillText(TS.info, 18, sz.h - 21);
    }
  });
  // タッチ用の操作バー: 変形中は 確定・取消・軸・数値入力、そうでないときは 移動・回転・拡大縮小・範囲選択 のはじめるボタン
  ext.ui.touchHud(() => {
    if (RG.mode === 'weight' && WPS) {
      return { key: 'wp', actions: [
        { label: 'ボーンを選ぶ', act: () => { WP.pick = !WP.pick; UI.refresh(); }, on: !!WP.pick },
        { label: '↑親', act: () => wpStep('parent') },
        { label: '↓子', act: () => wpStep('child') },
        { label: 'ボーン表示', act: () => { WP.showBones = !WP.showBones; ext.viewport.invalidate(); UI.refresh(); }, on: !!WP.showBones },
      ] };
    }
    const ae = activeArm();
    if (!RG.mode || !ae || RG.mode === 'weight') return null;
    if (TS) {
      if (!TS.keyDrive) return null;
      const fk = (k, sh) => ({ key: k, shiftKey: !!sh, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} });
      return {
        key: 'rig', title: { g: '移動', r: '回転', s: '拡大縮小', roll: 'ロール' }[TS.kind] || '変形', info: TS.info,
        axis: TS.axis ? TS.axis.toUpperCase() : null, plane: !!TS.plane, local: !!TS.local, num: TS.num,
        onKey: (k, sh) => { rigKey(fk(k, sh)); ext.viewport.invalidate(); },
        onOk: () => endTransform(true), onCancel: () => endTransform(false),
      };
    }
    const has = selBones(ae).length > 0;
    const acts = [];
    if (has) {
      acts.push({ label: '移動', act: () => startKeyTransform('g') }, { label: '回転', act: () => startKeyTransform('r') }, { label: '拡大縮小', act: () => startKeyTransform('s') });
      if (RG.mode === 'bone') acts.push({ label: 'ロール', act: () => startKeyTransform('roll') });
    }
    acts.push({ label: '範囲選択', act: () => { RG.boxOnce = true; NOTE('範囲選択: 囲みたい範囲を指でなぞってください', 2400); }, on: !!RG.boxOnce });
    acts.push({ label: RG.extend ? '追加選択:入' : '追加選択', act: () => { RG.extend = !RG.extend; UI.refresh(); }, on: !!RG.extend });
    return { key: 'rig-idle:' + RG.mode + (has ? 1 : 0), actions: acts };
  });
  ext.input.key(rigKey, { priority: 50 });
  ext.input.pointer(ptrHandler, { mode: ['bone', 'pose', 'weight'] });
  /* ---- オブジェクトモード: 最前面(X線)表示のボーンをクリックすると、そのアーマチュアを選ぶ ----
     最前面のボーンはメッシュの奥にあっても手前に描かれるが、クリックの判定は「いちばん手前の面」なので、
     ボーンの上をクリックしても奥のボーンではなく手前のメッシュが選ばれていた。画面上でボーンの線に近いクリックは、ボーンを優先する。 */
  function frontArmatureAt(p) {
    let best = null, bd = 1e9;
    for (const e of ext.core.entries()) {
      if (!isArm(e) || !e.mesh.visible) continue;
      const rig = rigOf(e);
      if (!rig || !rig.front || !rig.bones.length) continue;
      const out = {};
      if (hitBone(e, p, 10, out) != null && out.d < bd) { bd = out.d; best = e; }
    }
    return best;
  }
  function selectArmatureAt(e, p, add) {
    const a = frontArmatureAt(p);
    if (!a) return false;
    const cur = ext.objects.selection().ids;
    // 移動・回転などの道具を使っているとき、選択済みのアーマチュアのボーンの上からのドラッグは、変形の操作を優先する
    const st = typeof PT.state === 'function' ? PT.state() : PT.state;
    const tool = (st && st.tool) || 'select';
    if (tool !== 'select' && cur.includes(a.id)) return false;
    ext.objects.select(add ? [...new Set([...cur, a.id])] : [a.id], a.id);
    return true;
  }
  ext.input.pointer({
    down(e, p) { return e.pointerType !== 'touch' && selectArmatureAt(e, p, e.shiftKey || e.ctrlKey || e.metaKey); },
    tap(e, p) { return selectArmatureAt(e, p, false); },
  }, { mode: ['object'], priority: 5 });
  wireOutlinerDrag();

  ext.ui.propsSection({ id: 'rig-arm', title: 'アーマチュア(ボーン・IK)', order: 80, when: (en) => isArm(ext.core.entry(en.id)), render: (body, en) => armSection(body, en) });
  ext.ui.propsSection({ id: 'rig-mesh', title: 'アーマチュアにバインド・ウェイト', order: 82, when: (en) => { const e = ext.core.entry(en.id); return !!(e && !isArm(e) && e.em && e.em.v.length); }, render: (body, en) => meshSection(body, en) });
  ext.ui.propsSection({ id: 'rig-obj', title: '親・コンストレイント', order: 84, when: (en) => !!ext.core.entry(en.id), render: (body, en) => objSection(body, en) });

  const inMode = (m) => () => ext.mode.current() === m;
  const withArm = (fn) => () => { const e = activeArm(); if (e) fn(e); };
  ext.ui.menu.create('bone', {
    label: 'ボーン', order: 75,
    items: [
      { label: 'アーマチュアを追加(空)', act: () => addArmature('empty') },
      { label: '人型アーマチュアを追加', act: () => addArmature('human') },
      { label: 'チェーンのアーマチュアを追加', act: () => addArmature('chain') },
      { sep: 1 },
      { label: 'ペアレント設定…', key: 'Ctrl+P', act: parentMenu },
      { label: 'ペアレント解除', key: 'Alt+P', act: clearParent },
      { sep: 1 },
      { label: 'ボーン編集', key: 'Tab', check: inMode('bone'), disabled: () => !activeArm(), act: () => (ext.mode.current() === 'bone' ? ext.mode.exit() : ext.mode.enter('bone')) },
      { label: 'ポーズモード', check: inMode('pose'), disabled: () => !activeArm(), act: () => (ext.mode.current() === 'pose' ? ext.mode.exit() : ext.mode.enter('pose')) },
      { label: 'ウェイトペイント', check: inMode('weight'), disabled: () => !wpEntry() && ext.mode.current() !== 'weight', act: () => (ext.mode.current() === 'weight' ? ext.mode.exit() : ext.mode.enter('weight')) },
      { sep: 1 },
      { label: 'ボーンを追加', key: 'Shift+A', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { addBone(e); commitRig('ボーンを追加'); }) },
      { label: 'ボーンを押し出し', key: 'E', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { if (extrudeBone(e)) commitRig('ボーンの押し出し'); }) },
      { label: 'ボーンを複製', key: 'Shift+D', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { duplicateBones(e, selBones(e).map((b) => b.id)); commitRig('ボーンを複製'); }) },
      { label: 'ボーンをミラー', key: 'Ctrl+M', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { mirrorBones(e, selBones(e).map((b) => b.id)); commitRig('ボーンをミラー'); }) },
      { label: 'ボーンを削除', key: 'X', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { const ids = selBones(e).map((b) => b.id); if (ids.length) { deleteBones(e, ids); commitRig('ボーンを削除'); } }) },
      { label: 'ロール(ボーンの回転軸まわり)', key: 'Ctrl+R', disabled: () => ext.mode.current() !== 'bone', act: withArm(() => startKeyTransform('roll')) },
      { label: 'ボーンの向きを反転', key: 'Alt+F', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { if (switchDirection(e, selBones(e).map((b) => b.id))) commitRig('ボーンの向きを反転'); }) },
      { label: 'ボーンの親を解除', key: 'Alt+P', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { const ids = selBones(e).map((b) => b.id); if (ids.length && setBoneParent(e, ids, null, false)) commitRig('ボーンの親を解除'); }) },
      { sep: 1 },
      { label: '選択を反転', key: 'Ctrl+I', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { invertSel(e); ext.viewport.invalidate(); UI.refresh(); }) },
      { label: '親を選択', key: '[', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { selectRelative(e, 'parent', false); ext.viewport.invalidate(); UI.refresh(); }) },
      { label: '子を選択', key: ']', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { selectRelative(e, 'child', false); ext.viewport.invalidate(); UI.refresh(); }) },
      { label: 'ボーンを隠す', key: 'H', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { const ids = selBones(e).map((b) => b.id); if (ids.length) { hideBones(e, ids); commitRig('ボーンを隠す'); } }) },
      { label: '選択以外を隠す', key: 'Shift+H', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { const rg = rigOf(e); const ids = rg.bones.filter((b) => !selOf(e.id).has(b.id) && !isHid(rg, b.id)).map((b) => b.id); if (ids.length) { hideBones(e, ids); commitRig('選択以外を隠す'); } }) },
      { label: 'すべて表示', key: 'Alt+H', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { if (revealBones(e)) commitRig('ボーンを表示'); }) },
      { sep: 1 },
      { label: '全選択', key: 'A', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { const s = selOf(e.id); s.clear(); const rg = rigOf(e); for (const b of rg.bones) if (!isHid(rg, b.id)) s.add(b.id); ext.viewport.invalidate(); UI.refresh(); }) },
      { label: '選択を解除', key: 'Alt+A', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { selOf(e.id).clear(); ext.viewport.invalidate(); UI.refresh(); }) },
      { label: 'つながったボーンをすべて選択', key: 'L', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm((e) => { const sel = selBones(e); if (!sel.length) return; for (const b of sel) selectLinked(e, b.id, true); ext.viewport.invalidate(); UI.refresh(); }) },
      { label: '移動(ドラッグ・数値入力)', key: 'G', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm(() => startKeyTransform('g')) },
      { label: '回転', key: 'R', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm(() => startKeyTransform('r')) },
      { label: '拡大縮小', key: 'S', disabled: () => !['bone', 'pose'].includes(ext.mode.current()), act: withArm(() => startKeyTransform('s')) },
      { label: '接続の切り替え(親とつなぐ/切る)', key: 'Alt+C', disabled: () => ext.mode.current() !== 'bone', act: withArm((e) => { if (toggleConnect(e, selBones(e).map((b) => b.id))) commitRig('接続の切り替え'); }) },
      { label: 'ポーズをコピー', key: 'Ctrl+C', disabled: () => ext.mode.current() !== 'pose', act: withArm((e) => NOTE(copyPose(e, selBones(e).map((b) => b.id)) + '本のポーズをコピーしました', 1600)) },
      { label: 'ポーズを貼り付け', key: 'Ctrl+V', disabled: () => ext.mode.current() !== 'pose', act: withArm((e) => { if (pastePose(e, false)) commitRig('ポーズの貼り付け'); }) },
      { label: 'ポーズをミラー貼り付け', key: 'Shift+Ctrl+V', disabled: () => ext.mode.current() !== 'pose', act: withArm((e) => { if (pastePose(e, true)) commitRig('ミラー貼り付け'); }) },
      { sep: 1 },
      { label: '選択ボーンのポーズをリセット', key: 'Alt+G/R/S', disabled: () => ext.mode.current() !== 'pose', act: withArm((e) => { resetPose(e, selBones(e).map((b) => b.id)); commitRig('ポーズをリセット'); }) },
      { label: '全ボーンのポーズをリセット', disabled: () => ext.mode.current() !== 'pose', act: withArm((e) => { resetPose(e, rigOf(e).bones.map((b) => b.id)); commitRig('ポーズをリセット'); }) },
    ],
  });

  /* ---- アニメーション可能なプロパティ(P8 がキーにする) ---- */
  const apSplit = (path) => { const i = path.indexOf('/'); return [path.slice(0, i), path.slice(i + 1)]; };
  ext.animatable.register({
    id: 'rig',
    owners: () => armEntries().filter((e) => rigOf(e)).map((e) => ({ key: 'rig:' + e.id, label: e.name + '(ボーン・IK)' })),
    list(owner) {
      const e = ext.core.entry(+owner.split(':')[1]);
      const rig = rigOf(e);
      if (!rig) return [];
      const r = [];
      for (const b of rig.bones) {
        const g = 'ボーン: ' + b.name;
        for (let i = 0; i < 3; i++) r.push({ path: `${owner}/b.${b.id}.pos.${i}`, rel: `b.${b.id}.pos.${i}`, label: `${b.name} 位置${'XYZ'[i]}`, type: 'float', group: g });
        for (let i = 0; i < 3; i++) r.push({ path: `${owner}/b.${b.id}.rot.${i}`, rel: `b.${b.id}.rot.${i}`, label: `${b.name} 回転${'XYZ'[i]}(°)`, type: 'float', group: g });
        for (let i = 0; i < 4; i++) r.push({ path: `${owner}/b.${b.id}.rotq.${i}`, rel: `b.${b.id}.rotq.${i}`, label: `${b.name} クォータニオン${'XYZW'[i]}`, type: 'float', group: g });
        for (let i = 0; i < 3; i++) r.push({ path: `${owner}/b.${b.id}.scale.${i}`, rel: `b.${b.id}.scale.${i}`, label: `${b.name} 拡大${'XYZ'[i]}`, type: 'float', group: g });
      }
      for (const k of rig.ik) r.push({ path: `${owner}/ik.${k.id}.influence`, rel: `ik.${k.id}.influence`, label: `${k.name || 'IK'} FK⇄IK`, type: 'float', group: 'IK' });
      for (const c of rig.cons) r.push({ path: `${owner}/con.${c.id}.influence`, rel: `con.${c.id}.influence`, label: `${CON_TYPES[c.type][0]} 影響`, type: 'float', group: 'コンストレイント' });
      return r;
    },
    get(path) {
      const [own, rel] = apSplit(path);
      const e = ext.core.entry(+own.split(':')[1]);
      const rig = rigOf(e);
      if (!rig) return undefined;
      let m = /^b\.(\d+)\.(pos|rot|rotq|scale)\.(\d)$/.exec(rel);
      if (m) {
        const p = rig.pose[+m[1]] || { t: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] };
        return m[2] === 'pos' ? p.t[+m[3]] : m[2] === 'scale' ? p.s[+m[3]] : m[2] === 'rotq' ? p.q[+m[3]] : eulerOfQ(p.q)[+m[3]];
      }
      m = /^(ik|con)\.(\d+)\.influence$/.exec(rel);
      if (m) { const o = (m[1] === 'ik' ? rig.ik : rig.cons).find((x) => x.id === +m[2]); return o ? o.influence : undefined; }
      return undefined;
    },
    set(path, v) {
      const [own, rel] = apSplit(path);
      const e = ext.core.entry(+own.split(':')[1]);
      const rig = rigOf(e);
      if (!rig) return false;
      let m = /^b\.(\d+)\.(pos|rot|rotq|scale)\.(\d)$/.exec(rel);
      if (m) {
        const p = poseOf(rig, +m[1]);
        const i = +m[3];
        if (m[2] === 'pos') p.t[i] = +v;
        else if (m[2] === 'scale') p.s[i] = +v;
        else if (m[2] === 'rotq') { p.q[i] = +v; if (i === 3 || true) { const l = Math.hypot(...p.q) || 1; if (Math.abs(l - 1) > 0.5) p.q = p.q.map((x) => x / l); } }
        else { const eu = eulerOfQ(p.q); eu[i] = +v; p.q = qOfEuler(eu); }
        ext.viewport.invalidate();
        return true;
      }
      m = /^(ik|con)\.(\d+)\.influence$/.exec(rel);
      if (m) { const o = (m[1] === 'ik' ? rig.ik : rig.cons).find((x) => x.id === +m[2]); if (o) { o.influence = clamp(+v, 0, 1); ext.viewport.invalidate(); return true; } }
      return false;
    },
  });

  /* ---- 保存(ボーン・重み・IK・コンストレイントはシーン内の x.rig に入る。ここには画面の設定を入れる) ---- */
  const WP_KEYS = ['brush', 'radius', 'strength', 'falloff', 'value', 'front', 'sym', 'pressStr', 'pressSize', 'finger', 'heat', 'norm'];
  ext.serial.register('rig', {
    version: 1,
    toJSON: () => ({ wp: Object.fromEntries(WP_KEYS.map((k) => [k, clone(WP[k])])) }),
    fromJSON(d) {
      if (!d || !d.wp) return;
      for (const k of WP_KEYS) if (d.wp[k] !== undefined) WP[k] = clone(d.wp[k]);
      WP.radius = clamp(num(WP.radius, 60), 8, 300);
      WP.strength = clamp(num(WP.strength, 0.5), 0.01, 1);
      if (!Array.isArray(WP.sym) || WP.sym.length !== 3) WP.sym = [false, false, false];
    },
    clear() { Object.assign(WP, { brush: 'add', radius: 60, strength: 0.5, falloff: 'smooth', value: 1, front: true, sym: [false, false, false], pressStr: true, pressSize: false, finger: false, heat: true, norm: true }); },
  });
  const resetCaches = () => { SOLVE_CACHE.clear(); SKIN_SIG.clear(); OBJ_BASE.clear(); lastGood.clear(); };
  const refreshAll = () => {
    resetCaches();
    for (const e of armEntries()) if (rigOf(e)) { const s = selOf(e.id); for (const id of [...s]) if (!rigOf(e).bones.some((b) => b.id === id)) s.delete(id); }
    for (const [id, d] of [...DISP]) if (!ext.core.entry(id)) { DISP.delete(id); void d; }
    if (RG.mode && ((RG.mode === 'weight' && !wpEntry()) || (RG.mode !== 'weight' && !activeArm()))) ext.mode.exit();
    else if (WPS) { WPS.vw = vwFromVG(WPS.e); WPS.adj = null; WPS.mir = {}; wpBuild(); }
    ext.viewport.invalidate();
    UI.refresh();
  };
  ext.on('historyRestore', refreshAll);
  ext.on('sceneImport', refreshAll);
  ext.on('selection', () => {
    if (RG.mode && ((RG.mode === 'weight' && !wpEntry()) || (RG.mode !== 'weight' && !activeArm()))) ext.mode.exit();
    UI.refresh();
  });
  ext.help.section('ボーン・IK(Phase 9)', [
    ['アーマチュア', '「追加」→「アーマチュア」、または「ボーン」メニューから空・人型・チェーンを追加。アーマチュアを選んで Tab でボーン編集'],
    ['ボーン編集', 'クリックで選択(Shift・「追加選択」で複数)。Shift+A 追加 / E 押し出し / G R S 移動・回転・拡大(X Y Z で軸固定)/ Shift+D 複製 / Ctrl+M ミラー(.L/.R)/ X 削除 / Ctrl+P ボーンの親 / Alt+C 接続。数値入力と画面の「移動・回転・拡大縮小」ボタン(タブレット)でも操作できます'],
    ['ポーズ', 'ポーズモードでボーンを選び、G R S や数値で動かす。Alt+G/R/S でリセット、Ctrl+C/V コピー・貼り付け、Ctrl+Shift+V ミラー貼り付け。ポーズライブラリに保存・適用(選択だけ・ブレンド)できます'],
    ['IK', 'ポーズモードで先端のボーンを選び「IKを追加」。チェーンの長さ・ターゲット(ボーン/オブジェクト)・ポール・反復・FK⇄IKを調整。2本は解析解、3本以上はFABRIK(またはCCD)。回転の制限を使えます'],
    ['コンストレイント', '位置コピー・回転コピー・拡大コピー・範囲制限・ダンプトラック。ボーン(ポーズモード)とオブジェクトに付けられ、影響度・オン/オフ・順序を持ちます'],
    ['バインドとウェイト', 'メッシュを選び「バインド(自動ウェイト)」。またはメッシュ→アーマチュアの順に選んで Ctrl+P。ウェイトペイントは追加・減算・ブレンド・スムーズ・ミックス、[ ] で半径、ヒートマップ表示、正規化・クリーン・ミラー・反転・ロック'],
    ['ペアレント', 'Ctrl+P で設定(最後に選んだものが親)、Alt+P で解除。アウトライナーで行をドラッグして別の行へ落とすと親になり、空きへ落とすと外れます(タッチは長押し)'],
    ['スキニング', 'CPU の線形ブレンド(1頂点あたり最大4ボーン)。頂点が多い(10万以上)と重くなります'],
  ]);
  ext.feature(9, { name: 'ボーン・IK', done: true, note: 'ボーン編集・ポーズ・IK(解析解/FABRIK/CCD)・コンストレイント5種・CPUスキニング・自動ウェイト・ウェイトペイント・親子UI' });

  /* ---- 公開API: PaintThree.rig(スクリプト・テスト・ほかのPhase用) ---- */
  const A = (id) => { const e = ext.core.entry(id); if (!isArm(e)) throw Error('アーマチュアではありません'); return e; };
  Object.assign(PT.rig, {
    version: 1,
    addArmature: (kind) => { const e = addArmature(kind || 'empty'); return e ? e.id : null; },
    bones: (armId) => clone(ensureRig(A(armId)).bones),
    addBone: (armId, o) => { const e = A(armId); const b = addBone(e, o); commitRig('ボーンを追加'); return b.id; },
    extrude: (armId, boneId) => { const e = A(armId); selectBone(e, boneId, false); const r = extrudeBone(e); commitRig('ボーンの押し出し'); return r ? r.map((b) => b.id) : []; },
    removeBones: (armId, ids) => { deleteBones(A(armId), ids); commitRig('ボーンを削除'); },
    mirror: (armId, ids) => { const r = mirrorBones(A(armId), ids); commitRig('ボーンをミラー'); return r.map((b) => b.id); },
    setPose: (armId, boneId, p) => { const e = A(armId); const rig = ensureRig(e); const cur = poseOf(rig, boneId); if (p.t) cur.t = p.t.slice(); if (p.q) cur.q = p.q.slice(); if (p.rot) cur.q = qOfEuler(p.rot); if (p.s) cur.s = p.s.slice(); ext.viewport.invalidate(); commitRig('ポーズ'); },
    pose: (armId, boneId) => clone(rigOf(A(armId)).pose[boneId] || null),
    // 書き出し用: ボーンごとの休め姿勢(rest)と、いまの姿勢(pose)の行列(どちらもアーマチュア空間・列優先16個)。IK・コンストレイントも反映した結果
    skeleton: (armId) => {
      const e = A(armId), rig = e && rigOf(e);
      if (!rig) return null;
      const sol = solveRig(e);
      return { bones: rig.bones.map((b) => { const rest = restMatrix(b), M = sol && sol.M.get(b.id); return { id: b.id, name: b.name, parent: b.parent == null ? null : b.parent, deform: b.deform !== false, rest: rest.elements.slice(), pose: (M || rest).elements.slice() }; }) };
    },
    boneWorld: (armId, boneId) => { const e = A(armId); const s = solveRig(e); const M = s && s.M.get(boneId); if (!M) return null; const w = worldOf(e).multiply(M); return { head: posOf(w).toArray(), tail: tailOf(boneById(rigOf(e), boneId), w).toArray() }; },
    solve: (armId) => { const s = solveRig(A(armId)); return s ? { warn: s.warn.slice() } : null; },
    addIK: (armId, boneId, o) => { const ik = addIK(A(armId), boneId, o); commitRig('IKを追加'); return ik.id; },
    setIK: (armId, ikId, patch) => { const ik = rigOf(A(armId)).ik.find((x) => x.id === ikId); if (ik) Object.assign(ik, clone(patch)); commitRig('IK'); },
    addConstraint: (armId, owner, type, patch) => { const c = addCon(A(armId), owner, type); if (patch) Object.assign(c, clone(patch)); commitRig('コンストレイントを追加'); return c.id; },
    addObjectConstraint: (objId, type, patch) => { const e = ext.core.entry(objId); const c = addCon(e, { type: 'obj' }, type); if (patch) Object.assign(c, clone(patch)); commitRig('コンストレイントを追加'); return c.id; },
    bind: (meshId, armId, mode) => bindMesh(ext.core.entry(meshId), A(armId), mode || 'auto'),
    unbind: (meshId) => unbindMesh(ext.core.entry(meshId)),
    weights: (meshId) => clone((ext.core.entry(meshId).x.rig || {}).vg || {}),
    setWeights: (meshId, vg) => { const e = ext.core.entry(meshId); e.x.rig = e.x.rig || {}; e.x.rig.vg = clone(vg); SKIN_SIG.delete(meshId); ext.core.rebuild(meshId); commitRig('ウェイトを設定'); },
    skinned: (meshId) => { const e = ext.core.entry(meshId); const md = e.mods.find((m) => m.type === 'armature'); if (!md) return null; return skinVerts(e, A(md.p.arm), e.em.v, null); },
    libSave: (armId, name) => { const id = libSave(A(armId), name); commitRig('ポーズを保存'); return id; },
    libApply: (armId, id, o) => { const n = libApply(A(armId), id, o); commitRig('ポーズを適用'); return n; },
    selected: (armId) => [...selOf(armId)], // いま選んでいるボーンのID
    selectBones: (armId, ids) => { const e = A(armId); const s = selOf(armId); s.clear(); ids.forEach((i) => s.add(i)); RG.active.set(armId, ids[0] == null ? null : ids[0]); ext.viewport.invalidate(); UI.refresh(); void e; },
    mode: (m) => (m === 'object' || !m ? ext.mode.exit() : ext.mode.enter(m)),
    weightBrush: Object.assign(WP, {}),
    paint: (px, py, pr) => { if (!WPS) return false; const h = wpHit(px, py); if (h < 0) return false; wpDab(px, py, pr == null ? 1 : pr, h); wpWrite('ウェイトペイント'); return true; },
    weightOp: wpOp,
    parentMenu, clearParent,
    constraintTypes: () => Object.keys(CON_TYPES),
    limits: { maxInfluences: MAX_INFL, vertexWarn: VERT_WARN },
  });
})(window);
