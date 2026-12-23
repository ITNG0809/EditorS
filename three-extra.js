/* =====================================================================
   three-extra.js — 3Dエディター: Blenderにあって足りなかった機能の追加(第1〜5弾)
   ・three-editor.js の拡張API(PaintThree.ext)だけで作った別ファイル。index.html で three-editor.js のあとに読み込む。
   ■ 構成(検索用の目印)
     P1. オブジェクト管理 … 空(エンプティ)・リンク複製(Alt+D)・単一ユーザー化・ロック/選択不可・ランダム変形
     P2. メッシュデータ … シェイプキー(追加・値・形を編集・アニメーション)
     P4. 生成オブジェクト … テキスト(3D)・メタボール・カーブ(ベジェ)(設定→メッシュ。メッシュにするで確定)
     P3. モディファイア … ラティス(制御点メッシュ+モディファイア)。スクリュー・ウェーブ・ビルド・リメッシュは three-editor.js の MODS
   ===================================================================== */
(function (global) {
  'use strict';
  const PT = global.PaintThree;
  if (!PT || !PT.ext) return;
  const ext = PT.ext;
  const core = ext.core;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const T = () => global.THREE;
  const ent = (id) => core.entry(id);
  const sel = () => ext.objects.selection();
  const toast = (m) => ext.ui.toast(m);

  /* ============================ P1. オブジェクト管理 ============================ */

  /* ---- 空(エンプティ) ---- */
  const EMPTY_STYLES = {
    axes: '座標軸', plain: '十字', arrows: '矢印(3軸)', single: '矢印(1本)', circle: '円', cube: '立方体', sphere: '球', cone: '円錐',
  };
  const emptyLines = (style) => {
    const L = [];
    const seg = (a, b) => L.push(a, b);
    const ring = (axis, r, n) => {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        const p = (a) => (axis === 0 ? [0, Math.cos(a) * r, Math.sin(a) * r] : axis === 1 ? [Math.cos(a) * r, 0, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, 0]);
        seg(p(a0), p(a1));
      }
    };
    if (style === 'plain') {
      for (let a = 0; a < 3; a++) {
        const p = [0, 0, 0], q = [0, 0, 0];
        p[a] = -1; q[a] = 1;
        seg(p, q);
      }
    } else if (style === 'axes') {
      for (let a = 0; a < 3; a++) { const q = [0, 0, 0]; q[a] = 1; seg([0, 0, 0], q); }
    } else if (style === 'arrows' || style === 'single') {
      const axes = style === 'single' ? [2] : [0, 1, 2];
      for (const a of axes) {
        const u = [0, 0, 0]; u[a] = 1;
        seg([0, 0, 0], u);
        const o1 = (a + 1) % 3, o2 = (a + 2) % 3;
        for (const [s1, s2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const q = [0, 0, 0]; q[a] = 0.8; q[o1] = 0.08 * s1; q[o2] = 0.08 * s2;
          seg(u, q);
        }
      }
    } else if (style === 'circle') ring(2, 1, 32);
    else if (style === 'sphere') { ring(0, 1, 32); ring(1, 1, 32); ring(2, 1, 32); }
    else if (style === 'cube') {
      const c = [];
      for (let i = 0; i < 8; i++) c.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
      for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) seg(c[i], c[i | b]);
    } else if (style === 'cone') {
      ring(1, 1, 24);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; seg([0, 1, 0], [Math.cos(a), -1, Math.sin(a)]); }
      for (let i = 0; i < 24; i++) {
        const a0 = (i / 24) * Math.PI * 2, a1 = ((i + 1) / 24) * Math.PI * 2;
        seg([Math.cos(a0), -1, Math.sin(a0)], [Math.cos(a1), -1, Math.sin(a1)]);
      }
    }
    return L;
  };
  const AXCOL = [0xff4d4d, 0x4dff4d, 0x4d8dff];
  function buildEmpty(e) {
    const t = T();
    if (!t || !e.object3d) return;
    const old = e.object3d.getObjectByName('p1-empty');
    if (old) {
      if (old.userData.unreg) old.userData.unreg();
      e.object3d.remove(old);
      old.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    }
    const d = (e.x.empty = Object.assign({ style: 'axes', size: 1 }, e.x.empty || {}));
    const g = new t.Group();
    g.name = 'p1-empty';
    const pts = emptyLines(d.style);
    const pos = [], col = [];
    const base = new t.Color(0xdddddd);
    for (let i = 0; i < pts.length; i += 2) {
      for (let j = 0; j < 2; j++) {
        const p = pts[i + j];
        pos.push(p[0], p[1], p[2]);
        let c = base;
        if ((d.style === 'axes' || d.style === 'arrows') && i < 6 + (d.style === 'arrows' ? 12 : 0)) c = new t.Color(AXCOL[Math.floor(i / (d.style === 'arrows' ? 10 : 2)) % 3]);
        col.push(c.r, c.g, c.b);
      }
    }
    const geo = new t.BufferGeometry();
    geo.setAttribute('position', new t.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new t.Float32BufferAttribute(col, 3));
    const ls = new t.LineSegments(geo, new t.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
    ls.renderOrder = 997;
    ls.frustumCulled = false;
    ls.raycast = () => {};
    const proxy = new t.Mesh(new t.BoxGeometry(2, 2, 2), new t.MeshBasicMaterial({ visible: false }));
    proxy.frustumCulled = false;
    g.add(ls, proxy);
    g.scale.setScalar(Math.max(0.001, +d.size || 1));
    g.userData.unreg = ext.pick.register(proxy, e.id);
    e.object3d.add(g);
  }
  ext.kinds.register('empty', {
    label: '空(エンプティ)', type: 'empty', addable: true,
    icon: '<path d="M12 3v18M3 12h18M6 6l12 12M18 6L6 18"/>',
    gen: () => ({ uid: 1e9 + Math.floor(Math.random() * 1e8), v: [], f: [], sm: [], frozen: false, _t: null, uv: null, seam: null }),
    create(e) { e.x = e.x || {}; buildEmpty(e); },
    dispose(e) {
      const g = e.object3d && e.object3d.getObjectByName('p1-empty');
      if (g && g.userData.unreg) g.userData.unreg();
    },
  });
  ext.ui.propsSection({
    id: 'x-empty', title: '空(エンプティ)', order: 70,
    when: (en) => { const e = ent(en.id); return !!(e && e.kind === 'empty'); },
    render(body, en) {
      const e = ent(en.id);
      if (!e) return;
      const d = e.x.empty || (e.x.empty = { style: 'axes', size: 1 });
      const sig = JSON.stringify([e.id, d.style, d.size]);
      if (body._sig === sig) return;
      body._sig = sig;
      body.innerHTML = `<div class="te-fr" style="grid-template-columns:54px minmax(0,1fr)"><span>表示</span><select data-k="style">${Object.keys(EMPTY_STYLES).map((k) => `<option value="${k}"${k === d.style ? ' selected' : ''}>${EMPTY_STYLES[k]}</option>`).join('')}</select></div>
        <div class="te-fr" style="grid-template-columns:54px minmax(0,1fr)"><span>大きさ</span><input type="number" step="0.1" min="0.001" data-k="size" value="${esc(d.size)}"></div>`;
      body.onchange = (ev) => {
        const t = ev.target.closest('[data-k]');
        const en2 = ent(en.id);
        if (!t || !en2) return;
        en2.x.empty = Object.assign({}, en2.x.empty, { [t.dataset.k]: t.dataset.k === 'size' ? Math.max(0.001, +t.value || 1) : t.value });
        buildEmpty(en2);
        ext.viewport.invalidate();
        ext.history.commit('空の設定');
      };
    },
  });
  ext.on('historyRestore', () => {
    for (const e of core.entries()) if (e.kind === 'empty') buildEmpty(e);
  });

  /* ---- リンク複製(Alt+D)・単一ユーザー化 ----
     e.x.link = リンクグループ番号(同じ番号のオブジェクトは同じメッシュを共有する)。
     どれかの形が変わったら(historyCommit)、ほかの仲間へ同じメッシュ(e.em)を配る。 */
  let LINKN = 1;
  const linkGroup = (e) => (e.x && e.x.link) || 0;
  let syncing = false;
  function syncLinks(srcId) {
    let changed = false;
    if (syncing) return false;
    syncing = true;
    try {
      const all = core.entries();
      const groups = new Map();
      for (const e of all) { const g = linkGroup(e); if (g) { if (!groups.has(g)) groups.set(g, []); groups.get(g).push(e); } }
      for (const [, es] of groups) {
        if (es.length < 2) continue;
        // 形(em)が仲間と違うものがあれば、「最後に変わったもの」を元に揃える
        const src = es.find((x) => x.id === srcId) || es[0];
        for (const o of es) if (o !== src && o.em !== src.em) { o.em = src.em; o.mods = o.mods; changed = true; core.rebuild(o.id); }
      }
      if (changed) ext.viewport.invalidate();
    } finally { syncing = false; }
    return changed;
  }
  let busy = false;
  ext.on('historyCommit', () => {
    if (busy) return;
    busy = true;
    try {
      // 履歴のスナップショットは commit 時点の em を持つので、揃え直した結果を同じ履歴へ上書きする
      if (syncLinks(sel().active)) ext.history.commit('リンクの同期', true);
    } finally { busy = false; }
  });
  ext.on('historyRestore', () => {
    // 元に戻す・やり直しの直後は、リンクの仲間が同じ形になっているはず(履歴に同じ em が入っている)。念のため揃える
    syncLinks(null);
  });
  function linkDuplicate() {
    const s = sel();
    if (!s.ids.length) return false;
    const ids = [];
    let act = null;
    for (const id of s.ids) {
      const e = ent(id);
      if (!e || e.type !== 'mesh') continue;
      if (!linkGroup(e)) e.x = Object.assign({}, e.x, { link: LINKN++ });
      const r = ext.objects.add(e.kind, { name: e.name, em: e.em, x: JSON.parse(JSON.stringify(e.x)), slots: e.slots, mods: e.mods, t: e.mesh.position.toArray(), q: e.mesh.quaternion.toArray(), s: e.mesh.scale.toArray(), select: false, commit: false });
      if (r) { ids.push(r.id); if (s.active === id) act = r.id; }
    }
    if (!ids.length) { toast('リンク複製できるのはメッシュです'); return false; }
    ext.objects.select(ids, act);
    ext.history.commit('リンク複製');
    return true;
  }
  function makeSingle() {
    let n = 0;
    for (const id of sel().ids) {
      const e = ent(id);
      if (e && linkGroup(e)) {
        e.x = Object.assign({}, e.x);
        delete e.x.link;
        // メッシュを複製して独立させる(次に形を変えたとき、仲間へ配られないようにする)
        e.em = Object.assign({}, e.em, { v: e.em.v.map((p) => p.slice()), f: e.em.f.map((f) => f.slice()), sm: e.em.sm.slice(), uid: 1e9 + Math.floor(Math.random() * 1e8) + (LINKN++), frozen: false, _t: null });
        core.rebuild(e.id);
        n++;
      }
    }
    if (!n) return toast('リンクしているオブジェクトを選んでください'), false;
    ext.history.commit('単一ユーザーにする');
    return true;
  }

  /* ---- ロック(移動・回転・拡大縮小)・選択不可 ---- */
  // e.x.lock = [pos, rot, scale] のブール3つ / e.x.nosel = 選択不可
  const getLock = (e) => (e && e.x && e.x.lock) || [false, false, false];
  function setLock(ids, idx, on) {
    for (const id of ids) {
      const e = ent(id);
      if (!e) continue;
      const l = getLock(e).slice();
      l[idx] = !!on;
      e.x = Object.assign({}, e.x, { lock: l });
    }
    ext.history.commit('ロック');
    ext.ui.update();
  }
  // 変形が確定したとき、ロックされた成分を元の値へ戻す
  const lastT = new Map();
  const keepT = () => {
    for (const e of core.entries()) lastT.set(e.id, [e.mesh.position.toArray(), e.mesh.quaternion.toArray(), e.mesh.scale.toArray()]);
  };
  ext.on('historyCommit', keepT);
  ext.on('selection', keepT);
  ext.on('transformCommit', () => {
    let fix = false;
    for (const e of core.entries()) {
      const l = getLock(e), o = lastT.get(e.id);
      if (!o || !(l[0] || l[1] || l[2])) continue;
      if (l[0]) { e.mesh.position.fromArray(o[0]); fix = true; }
      if (l[1]) { e.mesh.quaternion.fromArray(o[1]); fix = true; }
      if (l[2]) { e.mesh.scale.fromArray(o[2]); fix = true; }
    }
    if (fix) { ext.viewport.invalidate(); ext.ui.update(); ext.history.commit('ロック', true); toast('ロックされた成分は変わりません'); }
    keepT();
  });
  ext.ui.propsSection({
    id: 'x-lock', title: 'ロック', order: 71,
    when: (en) => !!ent(en.id),
    render(body, en) {
      const e = ent(en.id);
      if (!e) return;
      const l = getLock(e);
      const ns = !!(e.x && e.x.nosel);
      const sig = JSON.stringify([e.id, l, ns, e.x && e.x.link]);
      if (body._sig === sig) return;
      body._sig = sig;
      body.innerHTML = `<label class="te-nr"><input type="checkbox" data-l="0"${l[0] ? ' checked' : ''}> 位置をロック</label>
        <label class="te-nr"><input type="checkbox" data-l="1"${l[1] ? ' checked' : ''}> 回転をロック</label>
        <label class="te-nr"><input type="checkbox" data-l="2"${l[2] ? ' checked' : ''}> 拡大縮小をロック</label>
        <label class="te-nr"><input type="checkbox" data-l="s"${ns ? ' checked' : ''}> 選択不可(ビューポートでクリックしても選べない)</label>
        ${e.x && e.x.link ? '<p class="te-empty">リンク複製のグループ ' + e.x.link + '(メッシュを共有)</p>' : ''}`;
      body.onchange = (ev) => {
        const t = ev.target.closest('[data-l]');
        if (!t) return;
        const ids = sel().ids.length ? sel().ids : [en.id];
        if (t.dataset.l === 's') {
          for (const id of ids) { const x = ent(id); if (x) x.x = Object.assign({}, x.x, { nosel: t.checked }); }
          ext.history.commit('選択不可');
        } else setLock(ids, +t.dataset.l, t.checked);
      };
    },
  });
  // 選択不可のオブジェクトは、選択が変わったとき外す
  ext.on('selection', (ev) => {
    const ids = (ev && ev.ids) || sel().ids;
    const bad = ids.filter((id) => { const e = ent(id); return e && e.x && e.x.nosel; });
    if (bad.length && ids.length > bad.length) {
      const keep = ids.filter((id) => !bad.includes(id));
      ext.objects.select(keep, keep.includes(sel().active) ? sel().active : keep[keep.length - 1]);
    } else if (bad.length && ids.length === bad.length && !PT._nosel_ok) {
      // アウトライナーからは選べる(Blenderも同じ)ので、そのままにする
    }
  });

  /* ---- ランダム変形 ---- */
  function randomize(o) {
    o = o || {};
    const s = sel();
    if (!s.ids.length) return toast('オブジェクトを選んでください');
    let seed = (o.seed || Date.now()) >>> 0;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
    for (const id of s.ids) {
      const e = ent(id);
      if (!e) continue;
      const l = getLock(e);
      const p = e.mesh.position, r = e.mesh.rotation, sc = e.mesh.scale;
      const mv = o.move || [0, 0, 0], ro = o.rot || [0, 0, 0], sk = o.scale || [0, 0, 0];
      if (!l[0]) p.set(p.x + rnd() * mv[0], p.y + rnd() * mv[1], p.z + rnd() * mv[2]);
      if (!l[1]) r.set(r.x + (rnd() * ro[0] * Math.PI) / 180, r.y + (rnd() * ro[1] * Math.PI) / 180, r.z + (rnd() * ro[2] * Math.PI) / 180);
      if (!l[2]) {
        if (o.uniform) { const k = 1 + rnd() * sk[0]; sc.multiplyScalar(Math.max(0.001, k)); } else sc.set(sc.x * Math.max(0.001, 1 + rnd() * sk[0]), sc.y * Math.max(0.001, 1 + rnd() * sk[1]), sc.z * Math.max(0.001, 1 + rnd() * sk[2]));
      }
    }
    ext.viewport.invalidate();
    ext.ui.update();
    ext.history.commit('ランダム変形');
  }
  function randomizeDialog() {
    if (!sel().ids.length) return toast('オブジェクトを選んでください');
    const f = (k, v) => `<div class="te-fr"><span>${k}</span>${[0, 1, 2].map((i) => `<input type="number" step="any" data-r="${k}${i}" value="${v}">`).join('')}</div>`;
    const html = `${f('移動', 0.5)}${f('回転', 15)}${f('拡大', 0.1)}<label class="te-nr"><input type="checkbox" data-r="uni"> 拡大縮小を均一に</label>`;
    ext.ui.dialog({ title: 'ランダム変形', body: html, buttons: [{ label: '閉じる' }, { label: '実行', primary: true, act: ({ body }) => {
      const g = (k) => [0, 1, 2].map((i) => +body.querySelector(`[data-r="${k}${i}"]`).value || 0);
      randomize({ move: g('移動'), rot: g('回転'), scale: g('拡大'), uniform: body.querySelector('[data-r="uni"]').checked });
    } }] });
  }


  /* ---- コレクション ----
     シーン全体の一覧は ext.sceneData.collections = [{id,name,visible}](履歴・保存に乗る)。
     オブジェクトの所属は e.x.col = コレクションの id。 */
  ext.history.contribute('x-collections', {
    capture: () => JSON.stringify(ext.sceneData.collections || []),
    apply: (v) => { ext.sceneData.collections = JSON.parse(v || '[]'); },
  });
  const cols = () => (ext.sceneData.collections = ext.sceneData.collections || []);
  const colOf = (e) => (e && e.x && e.x.col) || 0;
  let CN = 1;
  function colNew(name) {
    const c = cols();
    const id = Math.max(CN, ...c.map((x) => x.id + 1));
    CN = id + 1;
    c.push({ id, name: name || 'コレクション ' + id, visible: true });
    return id;
  }
  function colAssign(colId, ids) {
    ids = ids || sel().ids;
    for (const id of ids) { const e = ent(id); if (e) e.x = Object.assign({}, e.x, colId ? { col: colId } : {}); if (e && !colId) delete e.x.col; }
    ext.history.commit(colId ? 'コレクションへ移動' : 'コレクションから外す');
  }
  function colVisible(colId, on) {
    const c = cols().find((x) => x.id === colId);
    if (!c) return;
    c.visible = on;
    for (const e of core.entries()) if (colOf(e) === colId) e.mesh.visible = on;
    ext.viewport.invalidate();
    ext.ui.update();
    ext.history.commit(on ? 'コレクションを表示' : 'コレクションを非表示');
  }
  function colSelect(colId) {
    const ids = core.entries().filter((e) => colOf(e) === colId && e.mesh.visible).map((e) => e.id);
    ext.objects.select(ids, ids[ids.length - 1] == null ? null : ids[ids.length - 1]);
  }
  function colDelete(colId, withObjs) {
    const ids = core.entries().filter((e) => colOf(e) === colId).map((e) => e.id);
    if (withObjs) for (const id of ids) ext.objects.remove(id, { commit: false });
    else for (const id of ids) { const e = ent(id); if (e) delete e.x.col; }
    ext.sceneData.collections = cols().filter((x) => x.id !== colId);
    ext.history.commit('コレクションを削除');
  }
  ext.ui.propsSection({
    id: 'x-colls', title: 'コレクション', order: 72,
    when: () => true,
    render(body) {
      const e = ent(sel().active);
      const sig = JSON.stringify([cols(), core.entries().map((x) => [x.id, colOf(x), x.mesh.visible]), e && e.id]);
      if (body._sig === sig) return;
      body._sig = sig;
      const rows = cols().map((c) => {
        const n = core.entries().filter((x) => colOf(x) === c.id).length;
        return `<div class="te-fr" style="grid-template-columns:minmax(0,1fr) auto auto auto auto"><input type="text" data-c="name" data-id="${c.id}" value="${esc(c.name)}" maxlength="40"><button type="button" data-c="vis" data-id="${c.id}" title="表示/非表示">${c.visible ? '表示' : '非表示'}</button><button type="button" data-c="sel" data-id="${c.id}" title="中身を選択">${n}個</button><button type="button" data-c="add" data-id="${c.id}" title="選択中を入れる">入れる</button><button type="button" data-c="del" data-id="${c.id}" title="コレクションを削除(中身は残る)">×</button></div>`;
      }).join('');
      body.innerHTML = `${rows || '<p class="te-empty">コレクションはありません</p>'}<div class="te-fr" style="grid-template-columns:auto auto"><button type="button" data-c="new">新規コレクション</button><button type="button" data-c="newsel" title="選択中のオブジェクトを入れた新規コレクション">選択から作る</button></div>${e && colOf(e) ? '<button type="button" data-c="out">選択中をコレクションから外す</button>' : ''}`;
      body.onclick = (ev) => {
        const t = ev.target.closest('[data-c]');
        if (!t || t.tagName === 'INPUT') return;
        const id = +t.dataset.id, k = t.dataset.c;
        if (k === 'new') { colNew(); ext.history.commit('コレクションを作成'); }
        else if (k === 'newsel') { const nid = colNew(); colAssign(nid); }
        else if (k === 'vis') { const c = cols().find((x) => x.id === id); colVisible(id, !(c && c.visible)); }
        else if (k === 'sel') colSelect(id);
        else if (k === 'add') colAssign(id);
        else if (k === 'del') colDelete(id, false);
        else if (k === 'out') colAssign(0);
        ext.ui.update();
      };
      body.onchange = (ev) => {
        const t = ev.target.closest('[data-c="name"]');
        if (!t) return;
        const c = cols().find((x) => x.id === +t.dataset.id);
        if (c) { c.name = t.value.trim().slice(0, 40) || c.name; ext.history.commit('コレクション名'); }
      };
    },
  });
  ext.ui.menu.add('object', [{ label: '選択を新しいコレクションへ', key: 'M', act: () => { if (!sel().ids.length) return toast('オブジェクトを選んでください'); colAssign(colNew()); } }], { order: 41 });

  /* ============================ P2. メッシュデータ ============================ */

  /* ---- シェイプキー ----
     先頭固定のモディファイア 'shapekey'(md.p.keys = [{id, n, d:[[dx,dy,dz]…], w, on}])。d は元の形からの差。
     「形を編集」: 元の形に d を足した形を編集モードで直し、「確定」で差を取り直す。 */
  let SKU = 2e9;
  const newEM = (m, v) => Object.assign({}, m, { v, uid: ++SKU, frozen: false, _t: null });
  ext.modifiers.register('shapekey', {
    label: 'シェイプキー', hidden: true,
    def: () => ({ keys: [], kid: 1 }),
    fields: [],
    run(m, p, warn) {
      const act = (p.keys || []).filter((k) => k.on !== false && Math.abs(k.w) > 1e-9);
      if (!act.length) return m;
      const v = m.v.map((q) => q.slice());
      for (const k of act) {
        if (!k.d || k.d.length !== v.length) { warn.push(`シェイプキー「${k.n}」: 頂点の数が変わったため使えません(キーを作り直してください)`); continue; }
        for (let i = 0; i < v.length; i++) { const d = k.d[i]; v[i][0] += d[0] * k.w; v[i][1] += d[1] * k.w; v[i][2] += d[2] * k.w; }
      }
      return newEM(m, v);
    },
  }, { pin: 'top' });
  const skMod = (e) => (e && e.mods ? e.mods.find((m) => m.type === 'shapekey') : null);
  const skEnsure = (e) => skMod(e) || (PT.addModifier(e.id, 'shapekey', {}) && skMod(e));
  const skRebuild = (e, label) => { core.rebuild(e.id); ext.viewport.invalidate(); ext.ui.update(); ext.history.commit(label); };
  function skAdd(e, name, fromMix) {
    if (!e || e.type !== 'mesh' || !e.em.v.length) return null;
    if (e.x.skEdit) return toast('キーの形を編集中です。先に「確定」してください'), null;
    const md = skEnsure(e);
    if (!md) return null;
    let d = e.em.v.map(() => [0, 0, 0]);
    if (fromMix) {
      const ev = PT.evalMesh(e.id);
      if (ev && ev.vertices.length === d.length) d = ev.vertices.map((q, i) => [q[0] - e.em.v[i][0], q[1] - e.em.v[i][1], q[2] - e.em.v[i][2]]);
    }
    const k = { id: md.p.kid++, n: name || (md.p.keys.length ? 'キー ' + md.p.kid : 'キー 1'), d, w: 0, on: true };
    md.p.keys.push(k);
    skRebuild(e, 'シェイプキーを追加');
    return k;
  }
  function skSet(e, id, patch) {
    const md = skMod(e), k = md && md.p.keys.find((x) => x.id === id);
    if (!k) return false;
    Object.assign(k, patch);
    core.rebuild(e.id);
    ext.viewport.invalidate();
    return true;
  }
  function skDelete(e, id) {
    const md = skMod(e);
    if (!md) return;
    md.p.keys = md.p.keys.filter((k) => k.id !== id);
    skRebuild(e, 'シェイプキーを削除');
  }
  function skEditBegin(e, id) {
    const md = skMod(e), k = md && md.p.keys.find((x) => x.id === id);
    if (!k || e.x.skEdit) return false;
    if (k.d.length !== e.em.v.length) return toast('頂点の数が変わったため、このキーは編集できません'), false;
    e.x = Object.assign({}, e.x, { skEdit: { id, base: e.em.v.map((q) => q.slice()), wasOn: md.on } });
    md.on = false;
    e.em = newEM(e.em, e.em.v.map((q, i) => [q[0] + k.d[i][0], q[1] + k.d[i][1], q[2] + k.d[i][2]]));
    skRebuild(e, 'キーの形を編集');
    return true;
  }
  function skEditEnd(e, keep) {
    const st = e.x.skEdit, md = skMod(e);
    if (!st || !md) return false;
    const k = md.p.keys.find((x) => x.id === st.id);
    if (e.em.v.length !== st.base.length) { toast('頂点の数が変わったため、差を取れません(編集を破棄します)'); keep = false; }
    if (k && keep) k.d = e.em.v.map((q, i) => [q[0] - st.base[i][0], q[1] - st.base[i][1], q[2] - st.base[i][2]]);
    e.em = newEM(e.em, st.base.map((q) => q.slice()));
    md.on = st.wasOn !== false;
    const x = Object.assign({}, e.x);
    delete x.skEdit;
    e.x = x;
    skRebuild(e, keep ? 'キーの形を確定' : 'キーの編集を破棄');
    return true;
  }
  ext.ui.propsSection({
    id: 'x-shapekey', title: 'シェイプキー', order: 61,
    when: (en) => { const e = ent(en.id); return !!(e && e.type === 'mesh' && e.em && e.em.v.length); },
    render(body, en) {
      const e = ent(en.id);
      if (!e) return;
      const md = skMod(e), keys = md ? md.p.keys : [];
      const ed = e.x.skEdit;
      const sig = JSON.stringify([e.id, keys.map((k) => [k.id, k.n, k.w, k.on]), ed && ed.id]);
      if (body._sig === sig) return;
      body._sig = sig;
      const rows = keys.map((k) => `<div class="te-fr" style="grid-template-columns:minmax(0,1fr) 70px auto auto auto"><input type="text" data-s="n" data-id="${k.id}" value="${esc(k.n)}" maxlength="40"><input type="number" data-s="w" data-id="${k.id}" step="0.05" min="-2" max="2" value="${+(+k.w).toFixed(3)}"><button type="button" data-s="mute" data-id="${k.id}" title="オン/オフ">${k.on === false ? 'オフ' : 'オン'}</button><button type="button" data-s="edit" data-id="${k.id}" title="この形を編集モードで直す"${ed ? ' disabled' : ''}>形を編集</button><button type="button" data-s="del" data-id="${k.id}" title="削除">×</button></div>`).join('');
      body.innerHTML = `${rows || '<p class="te-empty">シェイプキーはありません。「元の形から追加」→「形を編集」で、表情などの変形を作れます</p>'}
        <div class="te-fr" style="grid-template-columns:auto auto"><button type="button" data-s="add"${ed ? ' disabled' : ''}>元の形から追加</button><button type="button" data-s="mix"${ed ? ' disabled' : ''} title="いまの値の合成結果を新しいキーにする">現在の形から追加</button></div>
        ${ed ? '<div class="te-fr" style="grid-template-columns:auto auto"><button type="button" data-s="ok">編集を確定</button><button type="button" data-s="cancel">破棄</button></div><p class="te-empty">キーの形を編集中です。Tab で編集モードに入って頂点を動かし、終わったら「編集を確定」。</p>' : ''}`;
      body.onclick = (ev) => {
        const t = ev.target.closest('[data-s]');
        const en2 = ent(en.id);
        if (!t || !en2 || t.tagName === 'INPUT') return;
        const id = +t.dataset.id, a = t.dataset.s;
        if (a === 'add') skAdd(en2, null, false);
        else if (a === 'mix') skAdd(en2, null, true);
        else if (a === 'del') skDelete(en2, id);
        else if (a === 'mute') { const k = skMod(en2).p.keys.find((x) => x.id === id); skSet(en2, id, { on: k.on === false }); ext.history.commit('シェイプキー'); ext.ui.update(); }
        else if (a === 'edit') skEditBegin(en2, id);
        else if (a === 'ok') skEditEnd(en2, true);
        else if (a === 'cancel') skEditEnd(en2, false);
      };
      body.onchange = (ev) => {
        const t = ev.target.closest('[data-s]');
        const en2 = ent(en.id);
        if (!t || !en2) return;
        const id = +t.dataset.id;
        if (t.dataset.s === 'n') { skSet(en2, id, { n: t.value.trim().slice(0, 40) || 'キー' }); ext.history.commit('シェイプキー名'); }
        else if (t.dataset.s === 'w') { skSet(en2, id, { w: Math.max(-2, Math.min(2, +t.value || 0)) }); ext.history.commit('シェイプキーの値'); }
      };
    },
  });
  // タイムラインでキーを打てるようにする
  ext.animatable.register({
    id: 'sk',
    owners: () => core.entries().filter((e) => skMod(e) && skMod(e).p.keys.length).map((e) => ({ key: 'sk:' + e.id, label: e.name })),
    list(owner) {
      const e = ent(+owner.split(':')[1]);
      const md = skMod(e);
      return md ? md.p.keys.map((k) => ({ path: `${owner}/${k.id}`, rel: String(k.id), label: 'シェイプキー: ' + k.n, type: 'float', group: 'シェイプキー', min: -2, max: 2 })) : [];
    },
    get(path) {
      const e = ent(+path.split('/')[0].split(':')[1]);
      const md = skMod(e), k = md && md.p.keys.find((x) => x.id === +path.split('/')[1]);
      return k ? k.w : undefined;
    },
    set(path, v) {
      const e = ent(+path.split('/')[0].split(':')[1]);
      return !!e && skSet(e, +path.split('/')[1], { w: Math.max(-2, Math.min(2, +v || 0)) });
    },
  });

  /* ============================ P3. モディファイア追加(ラティス) ============================ */
  /* ラティス = 格子状の制御点を持つ「メッシュ」(編集モードで制御点を普通に動かせる)。
     e.x.lat = {n:[nx,ny,nz]}。制御点の元の位置は [-1,1] の等間隔。モディファイア 'lattice' が、相手のオブジェクトの頂点を格子の動きに合わせてゆがめる。 */
  const latRest = (n, i, j, k) => [n[0] > 1 ? -1 + (2 * i) / (n[0] - 1) : 0, n[1] > 1 ? -1 + (2 * j) / (n[1] - 1) : 0, n[2] > 1 ? -1 + (2 * k) / (n[2] - 1) : 0];
  function latMesh(n) {
    const v = [];
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v.push(latRest(n, i, j, k));
    const id = (i, j, k) => i + n[0] * (j + n[1] * k);
    const f = [];
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
      if (i + 1 < n[0] && j + 1 < n[1]) f.push([id(i, j, k), id(i + 1, j, k), id(i + 1, j + 1, k), id(i, j + 1, k)]);
      if (i + 1 < n[0] && k + 1 < n[2]) f.push([id(i, j, k), id(i, j, k + 1), id(i + 1, j, k + 1), id(i + 1, j, k)]);
      if (j + 1 < n[1] && k + 1 < n[2]) f.push([id(i, j, k), id(i, j + 1, k), id(i, j + 1, k + 1), id(i, j, k + 1)]);
    }
    return { uid: ++SKU, v, f, sm: f.map(() => 0), frozen: false, _t: null, uv: null, seam: null };
  }
  ext.kinds.register('lattice', {
    label: 'ラティス', type: 'mesh', addable: true,
    icon: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>',
    gen: () => latMesh([3, 3, 3]),
    create(e) { e.x = e.x || {}; if (!e.x.lat) e.x.lat = { n: [3, 3, 3] }; },
  });
  function latDeform(m, p, warn, en) {
    const L = ent(+p.obj);
    if (!L || !L.x || !L.x.lat || !L.em) { warn.push('ラティス: ラティスのオブジェクトを選んでください'); return m; }
    const n = L.x.lat.n;
    const pts = L.em.v;
    if (pts.length !== n[0] * n[1] * n[2]) { warn.push('ラティス: 制御点の数が合いません'); return m; }
    const t = T();
    en.mesh.updateMatrixWorld(true);
    L.mesh.updateMatrixWorld(true);
    const to = new t.Matrix4().copy(L.mesh.matrixWorld).invert().multiply(en.mesh.matrixWorld); // 対象の局所 → ラティスの局所
    const back = new t.Matrix4().copy(to).invert();
    const a = to.elements, b = back.elements;
    const id = (i, j, k) => i + n[0] * (j + n[1] * k);
    const str = Math.max(0, Math.min(1, p.strength == null ? 1 : +p.strength));
    const v = m.v.map((q) => {
      const x = a[0] * q[0] + a[4] * q[1] + a[8] * q[2] + a[12], y = a[1] * q[0] + a[5] * q[1] + a[9] * q[2] + a[13], z = a[2] * q[0] + a[6] * q[1] + a[10] * q[2] + a[14];
      const u = [(x + 1) / 2, (y + 1) / 2, (z + 1) / 2];
      const g = u.map((w, ax) => Math.max(0, Math.min(n[ax] - 1, w * (n[ax] - 1))));
      const i0 = g.map((w, ax) => Math.min(Math.floor(w), Math.max(0, n[ax] - 2)));
      const fr = g.map((w, ax) => (n[ax] > 1 ? w - i0[ax] : 0));
      const d = [0, 0, 0];
      for (let c = 0; c < 2; c++) for (let bb = 0; bb < 2; bb++) for (let aa = 0; aa < 2; aa++) {
        const wgt = (aa ? fr[0] : 1 - fr[0]) * (bb ? fr[1] : 1 - fr[1]) * (c ? fr[2] : 1 - fr[2]);
        if (!wgt) continue;
        const ii = Math.min(i0[0] + aa, n[0] - 1), jj = Math.min(i0[1] + bb, n[1] - 1), kk = Math.min(i0[2] + c, n[2] - 1);
        const P = pts[id(ii, jj, kk)], R = latRest(n, ii, jj, kk);
        d[0] += wgt * (P[0] - R[0]); d[1] += wgt * (P[1] - R[1]); d[2] += wgt * (P[2] - R[2]);
      }
      const X2 = x + d[0] * str, Y2 = y + d[1] * str, Z2 = z + d[2] * str;
      return [b[0] * X2 + b[4] * Y2 + b[8] * Z2 + b[12], b[1] * X2 + b[5] * Y2 + b[9] * Z2 + b[13], b[2] * X2 + b[6] * Y2 + b[10] * Z2 + b[14]];
    });
    return Object.assign({}, m, { v, uid: ++SKU, frozen: false, _t: null });
  }
  ext.modifiers.register('lattice', {
    label: 'ラティス',
    def: () => ({ obj: '', strength: 1 }),
    fields: [
      { k: 'obj', t: 'obj', label: 'ラティスのオブジェクト' },
      { k: 'strength', t: 'num', label: '強さ', min: 0, max: 1, step: 0.1 },
    ],
    hint: '相手のラティスの制御点を動かすと、このオブジェクトがゆがみます。ラティスの枠([-1,1]の立方体)の中にある部分が変形します。',
    run: latDeform,
  });
  // 選択したオブジェクトを囲むラティスを作って、モディファイアを付ける
  function latAround() {
    const ids = sel().ids.filter((id) => { const e = ent(id); return e && e.type === 'mesh' && e.kind !== 'lattice'; });
    if (!ids.length) return toast('変形したいメッシュのオブジェクトを選んでください');
    const t = T();
    const box = new t.Box3();
    for (const id of ids) {
      const e = ent(id);
      e.mesh.updateMatrixWorld(true);
      const src = e.dm || e.em;
      for (const q of src.v) box.expandByPoint(new t.Vector3(q[0], q[1], q[2]).applyMatrix4(e.mesh.matrixWorld));
    }
    const c = box.getCenter(new t.Vector3()), sz = box.getSize(new t.Vector3());
    const L = ext.objects.add('lattice', { name: 'ラティス', select: false, commit: false });
    const le = ent(L.id);
    le.mesh.position.copy(c);
    le.mesh.scale.set(Math.max(sz.x, 0.01) / 2 * 1.02, Math.max(sz.y, 0.01) / 2 * 1.02, Math.max(sz.z, 0.01) / 2 * 1.02);
    for (const id of ids) PT.addModifier(id, 'lattice', { obj: String(L.id) });
    ext.objects.select([L.id], L.id);
    ext.history.commit('ラティスを作成');
  }
  ext.ui.propsSection({
    id: 'x-lattice', title: 'ラティス(制御点の数)', order: 73,
    when: (en) => { const e = ent(en.id); return !!(e && e.kind === 'lattice'); },
    render(body, en) {
      const e = ent(en.id);
      if (!e) return;
      const n = (e.x.lat && e.x.lat.n) || [3, 3, 3];
      const sig = JSON.stringify([e.id, n]);
      if (body._sig === sig) return;
      body._sig = sig;
      body.innerHTML = `<div class="te-fr">${['X', 'Y', 'Z'].map((a, i) => `<span>${a}</span><input type="number" min="2" max="12" step="1" data-n="${i}" value="${n[i]}">`).join('')}</div><button type="button" data-n="go">この数で作り直す(制御点は初期位置に戻ります)</button>`;
      body.onclick = (ev) => {
        if (!ev.target.closest('[data-n="go"]')) return;
        const e2 = ent(en.id);
        const nn = [0, 1, 2].map((i) => Math.max(2, Math.min(12, Math.round(+body.querySelector(`input[data-n="${i}"]`).value || 3))));
        e2.x = Object.assign({}, e2.x, { lat: { n: nn } });
        e2.em = latMesh(nn);
        core.rebuild(e2.id);
        ext.history.commit('ラティスの制御点数');
        ext.ui.update();
      };
    },
  });
  ext.ui.menu.add('object', [{ label: '選択物を囲むラティスを作る', act: latAround }], { order: 42 });

  /* ============================ P4. 生成オブジェクト(テキスト・メタボール・カーブ) ============================
     どれも「設定から形を作るメッシュ」。設定は e.x.gen に入り、変えるたびに e.em を作り直す(履歴に乗る)。
     「メッシュにする」で設定を捨てて普通のメッシュになる。編集モード・スカルプトに入るときも自動でメッシュになる。 */
  const GEN = {};
  const nEM = (v, f, smooth) => ({ uid: ++SKU, v, f, sm: f.map(() => (smooth ? 1 : 0)), frozen: false, _t: null, uv: null, seam: null });
  const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  function weld(pos, idx) {
    const map = new Map(), v = [], remap = [];
    for (let i = 0; i < pos.length; i += 3) {
      const k = Math.round(pos[i] * 1e5) + ',' + Math.round(pos[i + 1] * 1e5) + ',' + Math.round(pos[i + 2] * 1e5);
      let id = map.get(k);
      if (id == null) { id = v.length; map.set(k, id); v.push([pos[i], pos[i + 1], pos[i + 2]]); }
      remap.push(id);
    }
    const f = [];
    for (let i = 0; i < remap.length; i += 3) {
      const a = remap[i], b = remap[i + 1], c = remap[i + 2];
      if (a !== b && b !== c && a !== c) f.push([a, b, c]);
    }
    return { v, f };
  }
  // サーフェスネット(格子の値 F の iso の面を、四角形のメッシュにする)。o=格子の原点, size=1マス
  function surfaceNets(F, nx, ny, nz, o, size, iso) {
    const idxOf = (i, j, k) => (k * ny + j) * nx + i;
    const cellV = new Int32Array(nx * ny * nz).fill(-1);
    const V = [];
    const corner = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
    const cedges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const val = corner.map((c) => F[idxOf(i + c[0], j + c[1], k + c[2])]);
      let inside = 0;
      for (const x of val) if (x > iso) inside++;
      if (inside === 0 || inside === 8) continue;
      const pos = [0, 0, 0];
      let n = 0;
      for (const [a, b] of cedges) {
        if ((val[a] > iso) === (val[b] > iso)) continue;
        const t = (iso - val[a]) / (val[b] - val[a]);
        for (let q = 0; q < 3; q++) pos[q] += corner[a][q] + t * (corner[b][q] - corner[a][q]);
        n++;
      }
      cellV[idxOf(i, j, k)] = V.length;
      V.push([o[0] + (i + pos[0] / n) * size, o[1] + (j + pos[1] / n) * size, o[2] + (k + pos[2] / n) * size]);
    }
    const f = [];
    const cv = (i, j, k) => cellV[idxOf(i, j, k)];
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s0 = F[idxOf(i, j, k)] > iso;
      let q;
      if (s0 !== (F[idxOf(i + 1, j, k)] > iso)) { q = [cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k)]; if (q.every((x) => x >= 0)) f.push(s0 ? q : q.slice().reverse()); }
      if (s0 !== (F[idxOf(i, j + 1, k)] > iso)) { q = [cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1)]; if (q.every((x) => x >= 0)) f.push(s0 ? q : q.slice().reverse()); }
      if (s0 !== (F[idxOf(i, j, k + 1)] > iso)) { q = [cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k)]; if (q.every((x) => x >= 0)) f.push(s0 ? q : q.slice().reverse()); }
    }
    let vol = 0;
    for (const q of f) for (const tr of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) {
      const A = V[tr[0]], B = V[tr[1]], C = V[tr[2]];
      vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
    }
    return { V, f: vol < 0 ? f.map((q) => q.slice().reverse()) : f };
  }

  /* ---- テキスト ---- */
  const TXT_DEF = () => ({ type: 'text', text: 'テキスト', size: 1, depth: 0.2, font: 'sans-serif', bold: false, res: 96 });
  function textRings(g) {
    const lines = String(g.text || ' ').split('\n').slice(0, 12);
    const px = Math.max(16, Math.min(160, Math.round(+g.res || 64)));
    const font = `${g.bold ? 'bold ' : ''}${px}px ${g.font || 'sans-serif'}`;
    const cv = document.createElement('canvas');
    const cx = cv.getContext('2d');
    cx.font = font;
    const lh = Math.round(px * 1.3), pad = 4;
    const wmax = Math.max(8, ...lines.map((l) => Math.ceil(cx.measureText(l).width)));
    let W = wmax + pad * 2, H = lh * lines.length + pad * 2;
    if (W > 4096 || H > 4096) throw new Error('文字が大きすぎます(解像度か文字数を減らしてください)');
    cv.width = W; cv.height = H;
    cx.fillStyle = '#fff'; cx.fillRect(0, 0, W, H);
    cx.font = font; cx.fillStyle = '#000'; cx.textBaseline = 'alphabetic'; cx.textAlign = 'center';
    lines.forEach((l, i) => cx.fillText(l, W / 2, pad + i * lh + px));
    const d = cx.getImageData(0, 0, W, H).data;
    const inside = new Uint8Array(W * H);
    let any = false;
    for (let i = 0; i < W * H; i++) if (d[i * 4] < 128) { inside[i] = 1; any = true; }
    if (!any) throw new Error('文字が空です');
    const at = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? inside[y * W + x] : 0);
    const out = new Map();
    const addE = (ax, ay, bx, by) => { const k = ax + ',' + ay; (out.get(k) || out.set(k, []).get(k)).push([bx, by]); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) addE(x, y, x + 1, y);
      if (!at(x + 1, y)) addE(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) addE(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) addE(x, y + 1, x, y);
    }
    const rings = [];
    for (const [k0, list] of out) {
      while (list.length) {
        const [sx, sy] = k0.split(',').map(Number);
        const ring = [[sx, sy]];
        let [cx2, cy2] = list.pop();
        let guard = 0;
        while (!(cx2 === sx && cy2 === sy) && guard++ < 1e6) {
          ring.push([cx2, cy2]);
          const l2 = out.get(cx2 + ',' + cy2);
          if (!l2 || !l2.length) break;
          [cx2, cy2] = l2.pop();
        }
        if (ring.length >= 4) rings.push(ring);
      }
    }
    return { rings, W, H, px, baseY: pad + px };
  }
  function rdp(pts, eps) {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1];
    let md = -1, mi = 0;
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs(dy * (pts[i][0] - a[0]) - dx * (pts[i][1] - a[1])) / L;
      if (d > md) { md = d; mi = i; }
    }
    if (md <= eps) return [a, b];
    return rdp(pts.slice(0, mi + 1), eps).slice(0, -1).concat(rdp(pts.slice(mi), eps));
  }
  const simplifyRing = (r, eps) => {
    // 輪を2つに分けて、それぞれ単純化する
    let far = 0, fd = -1;
    for (let i = 1; i < r.length; i++) { const d = Math.hypot(r[i][0] - r[0][0], r[i][1] - r[0][1]); if (d > fd) { fd = d; far = i; } }
    const A = rdp(r.slice(0, far + 1), eps), B = rdp(r.slice(far).concat([r[0]]), eps);
    return A.slice(0, -1).concat(B.slice(0, -1));
  };
  const areaOf = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
  const inPoly = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  function buildText(g) {
    const t = T();
    const R = textRings(g);
    const s = (+g.size || 1) / R.px;
    const rings = R.rings.map((r) => simplifyRing(r, 0.7).map(([x, y]) => [(x - R.W / 2) * s, (R.baseY - y) * s])).filter((r) => r.length >= 3);
    if (!rings.length) throw new Error('形を取り出せませんでした');
    let big = rings[0];
    for (const r of rings) if (Math.abs(areaOf(r)) > Math.abs(areaOf(big))) big = r;
    const sg = Math.sign(areaOf(big));
    const outers = [], holes = [];
    for (const r of rings) (Math.sign(areaOf(r)) === sg ? outers : holes).push(r);
    const shapes = outers.map((r) => ({ r, shape: new t.Shape(r.map((p) => new t.Vector2(p[0], p[1]))) }));
    for (const h of holes) {
      let best = null;
      for (const o of shapes) if (inPoly(h[0], o.r) && (!best || Math.abs(areaOf(o.r)) < Math.abs(areaOf(best.r)))) best = o;
      if (best) best.shape.holes.push(new t.Path(h.map((p) => new t.Vector2(p[0], p[1]))));
    }
    const depth = Math.max(0, +g.depth || 0);
    let pos;
    if (depth > 1e-6) {
      const geo = new t.ExtrudeGeometry(shapes.map((o) => o.shape), { depth, bevelEnabled: false, curveSegments: 1 });
      pos = geo.attributes.position.array;
      geo.dispose();
    } else {
      const geo = new t.ShapeGeometry(shapes.map((o) => o.shape), 1);
      pos = geo.attributes.position.array;
      geo.dispose();
    }
    const w = weld(pos);
    return nEM(w.v, w.f, false);
  }
  GEN.text = { def: TXT_DEF, build: buildText };

  /* ---- メタボール ---- */
  const MB_DEF = () => ({ type: 'meta', balls: [{ p: [-0.45, 0, 0], r: 0.6 }, { p: [0.45, 0, 0], r: 0.5 }], thresh: 0.5, size: 0.1 });
  function buildMeta(g) {
    const balls = (g.balls || []).filter((b) => b && +b.r > 0);
    if (!balls.length) throw new Error('メタボールの球がありません');
    let size = Math.max(0.01, +g.size || 0.1);
    const infl = (b) => +b.r * 2.2;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const b of balls) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], b.p[i] - infl(b)); mx[i] = Math.max(mx[i], b.p[i] + infl(b)); }
    const dimOf = (sz) => [0, 1, 2].map((i) => Math.ceil((mx[i] - mn[i]) / sz) + 3);
    let d = dimOf(size);
    while (d[0] * d[1] * d[2] > 1500000) { size *= 1.25; d = dimOf(size); }
    const [nx, ny, nz] = d;
    const o = [mn[0] - size, mn[1] - size, mn[2] - size];
    const F = new Float32Array(nx * ny * nz);
    for (const b of balls) {
      const R = infl(b);
      const i0 = Math.max(0, Math.floor((b.p[0] - R - o[0]) / size)), i1 = Math.min(nx - 1, Math.ceil((b.p[0] + R - o[0]) / size));
      const j0 = Math.max(0, Math.floor((b.p[1] - R - o[1]) / size)), j1 = Math.min(ny - 1, Math.ceil((b.p[1] + R - o[1]) / size));
      const k0 = Math.max(0, Math.floor((b.p[2] - R - o[2]) / size)), k1 = Math.min(nz - 1, Math.ceil((b.p[2] + R - o[2]) / size));
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = o[0] + i * size - b.p[0], dy = o[1] + j * size - b.p[1], dz = o[2] + k * size - b.p[2];
        const q = (dx * dx + dy * dy + dz * dz) / (R * R);
        if (q < 1) F[(k * ny + j) * nx + i] += Math.pow(1 - q, 3) * (b.k == null ? 1 : +b.k);
      }
    }
    const r = surfaceNets(F, nx, ny, nz, o, size, clampN(+g.thresh || 0.5, 0.05, 0.95));
    if (!r.f.length) throw new Error('形ができませんでした(しきい値かボクセルの大きさを調整してください)');
    return nEM(r.V, r.f, true);
  }
  const clampN = (v, a, b) => Math.min(b, Math.max(a, v));
  GEN.meta = { def: MB_DEF, build: buildMeta };

  /* ---- カーブ(ベジェ) ---- */
  const CV_DEF = () => ({ type: 'curve', pts: [{ p: [-1.5, 0, 0], c: false }, { p: [-0.5, 0.8, 0], c: false }, { p: [0.5, -0.8, 0], c: false }, { p: [1.5, 0, 0], c: false }], closed: false, res: 12, radius: 0.1, rend: 1, sides: 8, mode: 'tube', width: 0.3 });
  function curveSamples(g) {
    const P = g.pts.map((q) => q.p);
    const n = P.length;
    if (n < 2) throw new Error('点が2つ以上必要です');
    const closed = !!g.closed && n > 2;
    const at = (i) => P[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
    // 自動ハンドル: 前後の点を結ぶ向きの 1/6(曲がり角の点 c は、ハンドルなし)
    const hOut = [], hIn = [];
    for (let i = 0; i < n; i++) {
      const prev = at(i - 1), next = at(i + 1), p = P[i];
      const corner = g.pts[i].c || (!closed && (i === 0 || i === n - 1));
      if (corner) { hOut.push(p.slice()); hIn.push(p.slice()); }
      else {
        const t = [(next[0] - prev[0]) / 6, (next[1] - prev[1]) / 6, (next[2] - prev[2]) / 6];
        hOut.push([p[0] + t[0], p[1] + t[1], p[2] + t[2]]);
        hIn.push([p[0] - t[0], p[1] - t[1], p[2] - t[2]]);
      }
    }
    const spans = closed ? n : n - 1;
    const res = Math.max(2, Math.min(64, Math.round(+g.res || 12)));
    const S = [];
    for (let s = 0; s < spans; s++) {
      const a = P[s], b = P[(s + 1) % n], c1 = hOut[s], c2 = hIn[(s + 1) % n];
      for (let k = 0; k < res; k++) {
        const t = k / res, u = 1 - t;
        S.push([0, 1, 2].map((q) => u * u * u * a[q] + 3 * u * u * t * c1[q] + 3 * u * t * t * c2[q] + t * t * t * b[q]));
      }
    }
    if (!closed) S.push(P[n - 1].slice());
    return { S, closed };
  }
  function buildCurve(g) {
    const { S, closed } = curveSamples(g);
    const m = S.length;
    const sides = g.mode === 'ribbon' ? 2 : Math.max(3, Math.min(32, Math.round(+g.sides || 8)));
    // 平行移動フレーム
    const tan = S.map((p, i) => { const a = S[closed ? (i + m - 1) % m : Math.max(0, i - 1)], b = S[closed ? (i + 1) % m : Math.min(m - 1, i + 1)]; const t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...t) || 1; return [t[0] / l, t[1] / l, t[2] / l]; });
    let nrm = Math.abs(tan[0][1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const nz = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
    const frames = [];
    let side = nz(cr(tan[0], nrm));
    nrm = nz(cr(side, tan[0]));
    for (let i = 0; i < m; i++) {
      if (i > 0) {
        side = nz(cr(tan[i], nrm));
        nrm = nz(cr(side, tan[i]));
        side = nz(cr(tan[i], nrm));
      }
      frames.push({ n: nrm.slice(), s: side.slice() });
    }
    const v = [], f = [];
    const ring = (i) => {
      const r = (+g.radius || 0.1) * (1 + ((+g.rend || 1) - 1) * (i / Math.max(1, m - 1)));
      const { n, s } = frames[i];
      const out = [];
      if (g.mode === 'ribbon') {
        const w = (+g.width || 0.3) / 2;
        out.push([S[i][0] - s[0] * w, S[i][1] - s[1] * w, S[i][2] - s[2] * w], [S[i][0] + s[0] * w, S[i][1] + s[1] * w, S[i][2] + s[2] * w]);
      } else for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2, c = Math.cos(a) * r, d = Math.sin(a) * r;
        out.push([S[i][0] + n[0] * c + s[0] * d, S[i][1] + n[1] * c + s[1] * d, S[i][2] + n[2] * c + s[2] * d]);
      }
      return out;
    };
    for (let i = 0; i < m; i++) v.push(...ring(i));
    const segs = closed ? m : m - 1;
    if (g.mode === 'ribbon') {
      for (let i = 0; i < segs; i++) { const a = i * 2, b = ((i + 1) % m) * 2; f.push([a, b, b + 1, a + 1]); }
    } else {
      for (let i = 0; i < segs; i++) for (let k = 0; k < sides; k++) {
        const a = i * sides, b = ((i + 1) % m) * sides;
        f.push([a + k, b + k, b + ((k + 1) % sides), a + ((k + 1) % sides)]);
      }
      if (!closed) {
        f.push(Array.from({ length: sides }, (_, k) => sides - 1 - k));
        f.push(Array.from({ length: sides }, (_, k) => (m - 1) * sides + k));
      }
    }
    let em = nEM(v, f, g.mode !== 'ribbon');
    let vol = 0;
    if (g.mode !== 'ribbon') {
      for (const q of f) for (let i = 1; i + 1 < q.length; i++) { const A = v[q[0]], B = v[q[i]], C = v[q[i + 1]]; vol += (A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6; }
      if (vol < 0) em = nEM(v, f.map((q) => q.slice().reverse()), true);
    }
    return em;
  }
  GEN.curve = { def: CV_DEF, build: buildCurve };

  function regen(e, label, quiet) {
    const g = e.x && e.x.gen;
    if (!g || !GEN[g.type]) return false;
    let em;
    try { em = GEN[g.type].build(g); } catch (err) { toast(err.message); return false; }
    e.em = em;
    core.rebuild(e.id);
    curveHelper(e);
    ext.viewport.invalidate();
    ext.ui.update();
    if (!quiet) ext.history.commit(label || '形を更新');
    return true;
  }
  const mkGenKind = (kind, label, icon, type) => ext.kinds.register(kind, {
    label, type: 'mesh', addable: true, icon,
    gen: () => { const g = GEN[type].def(); return GEN[type].build(g); },
    create(e) { e.x = e.x || {}; if (!e.x.gen) e.x.gen = GEN[type].def(); curveHelper(e); },
    dispose() {},
  });
  mkGenKind('text', 'テキスト(3D)', '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>', 'text');
  mkGenKind('metaball', 'メタボール', '<circle cx="9" cy="12" r="5"/><circle cx="16" cy="10" r="4"/>', 'meta');
  mkGenKind('curve', 'カーブ(ベジェ)', '<path d="M3 17C8 3 14 21 21 7"/><circle cx="3" cy="17" r="1.5"/><circle cx="21" cy="7" r="1.5"/>', 'curve');
  // カーブの制御点を、ビューポートに線と点で見せる(選んだとき・編集中)
  function curveHelper(e) {
    const t = T();
    if (!t || !e.object3d) return;
    let h = e.object3d.getObjectByName('p5-curvehelper');
    const g = e.x && e.x.gen;
    if (!g || g.type !== 'curve') { if (h) { e.object3d.remove(h); h.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); } return; }
    if (h) { e.object3d.remove(h); h.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    h = new t.Group();
    h.name = 'p5-curvehelper';
    const pos = [];
    g.pts.forEach((q, i) => { if (i) pos.push(...g.pts[i - 1].p, ...q.p); });
    const ls = new t.LineSegments(new t.BufferGeometry().setAttribute('position', new t.Float32BufferAttribute(pos, 3)), new t.LineBasicMaterial({ color: 0xffa630, depthTest: false, transparent: true }));
    const pts = new t.Points(new t.BufferGeometry().setAttribute('position', new t.Float32BufferAttribute(g.pts.flatMap((q) => q.p), 3)), new t.PointsMaterial({ color: 0xffd080, size: 8, sizeAttenuation: false, depthTest: false }));
    for (const o of [ls, pts]) { o.renderOrder = 996; o.frustumCulled = false; o.raycast = () => {}; h.add(o); }
    e.object3d.add(h);
  }
  // メッシュにする(設定を捨てる)
  function freeze(e, quiet) {
    if (!e || !e.x || !e.x.gen) return false;
    e.x = Object.assign({}, e.x);
    delete e.x.gen;
    curveHelper(e);
    if (!quiet) { ext.history.commit('メッシュにする'); ext.ui.update(); }
    return true;
  }
  ext.on('modeChange', () => {
    const m = PT.mode();
    if (m !== 'edit' && m !== 'sculpt') return;
    const e = ent(sel().active);
    if (e && e.x && e.x.gen && freeze(e, true)) toast('生成オブジェクトを、編集のために普通のメッシュにしました');
  });
  ext.on('historyRestore', () => { for (const e of core.entries()) if (e.x && e.x.gen) curveHelper(e); });

  const num = (v) => +(+v).toFixed(4);
  ext.ui.propsSection({
    id: 'x-gen', title: '生成オブジェクトの設定', order: 69,
    when: (en) => { const e = ent(en.id); return !!(e && e.x && e.x.gen); },
    render(body, en) {
      const e = ent(en.id);
      if (!e || !e.x.gen) return;
      const g = e.x.gen;
      const sig = JSON.stringify([e.id, g]);
      if (body._sig === sig) return;
      body._sig = sig;
      const F = (k, label, v, step, min, max) => `<div class="te-fr" style="grid-template-columns:96px minmax(0,1fr)"><span>${label}</span><input type="number" data-g="${k}" step="${step || 0.1}"${min != null ? ` min="${min}"` : ''}${max != null ? ` max="${max}"` : ''} value="${num(v)}"></div>`;
      const C = (k, label, v) => `<label class="te-nr"><input type="checkbox" data-g="${k}"${v ? ' checked' : ''}> ${label}</label>`;
      let h = '';
      if (g.type === 'text') {
        h = `<div class="te-fr" style="grid-template-columns:96px minmax(0,1fr)"><span>文字</span><textarea data-g="text" rows="2" maxlength="200" style="width:100%">${esc(g.text)}</textarea></div>
          <div class="te-fr" style="grid-template-columns:96px minmax(0,1fr)"><span>フォント</span><input type="text" data-g="font" value="${esc(g.font)}" maxlength="60"></div>
          ${F('size', '大きさ', g.size, 0.1, 0.05)}${F('depth', '厚み(0で平面)', g.depth, 0.05, 0)}${F('res', '輪郭の細かさ(px)', g.res, 8, 16, 160)}${C('bold', '太字', g.bold)}`;
      } else if (g.type === 'meta') {
        h = g.balls.map((b, i) => `<div class="te-fr" style="grid-template-columns:repeat(4,minmax(0,1fr)) auto">${[0, 1, 2].map((k) => `<input type="number" step="0.1" data-b="${i}" data-k="${k}" value="${num(b.p[k])}" title="${'XYZ'[k]}">`).join('')}<input type="number" step="0.1" min="0.05" data-b="${i}" data-k="r" value="${num(b.r)}" title="半径"><button type="button" data-g="bdel" data-i="${i}" title="この球を消す">×</button></div>`).join('') +
          `<button type="button" data-g="badd">球を追加</button>${F('thresh', 'しきい値', g.thresh, 0.05, 0.05, 0.95)}${F('size', 'ボクセルの大きさ', g.size, 0.01, 0.02)}`;
      } else {
        h = g.pts.map((q, i) => `<div class="te-fr" style="grid-template-columns:repeat(3,minmax(0,1fr)) auto auto">${[0, 1, 2].map((k) => `<input type="number" step="0.1" data-b="${i}" data-k="${k}" value="${num(q.p[k])}" title="${'XYZ'[k]}">`).join('')}<label title="角にする(なめらかにしない)"><input type="checkbox" data-b="${i}" data-k="c"${q.c ? ' checked' : ''}>角</label><button type="button" data-g="bdel" data-i="${i}" title="この点を消す">×</button></div>`).join('') +
          `<button type="button" data-g="badd">点を追加</button>
          <div class="te-fr" style="grid-template-columns:96px minmax(0,1fr)"><span>形</span><select data-g="mode"><option value="tube"${g.mode === 'tube' ? ' selected' : ''}>パイプ</option><option value="ribbon"${g.mode === 'ribbon' ? ' selected' : ''}>リボン(平ら)</option></select></div>
          ${F('radius', '太さ(半径)', g.radius, 0.02, 0.005)}${F('rend', '終わりの太さの倍率', g.rend, 0.1, 0)}${F('sides', 'パイプの辺の数', g.sides, 1, 3, 32)}${F('width', 'リボンの幅', g.width, 0.05, 0.01)}${F('res', '区間の分割数', g.res, 1, 2, 64)}${C('closed', '輪にする', g.closed)}`;
      }
      body.innerHTML = h + `<button type="button" data-g="freeze" title="設定を捨てて普通のメッシュにします(編集モード・スカルプトに入ると自動でこうなります)">メッシュにする</button>`;
      const apply = (label) => {
        const e2 = ent(en.id);
        if (!e2 || !e2.x.gen) return;
        regen(e2, label);
      };
      body.onchange = (ev) => {
        const t = ev.target;
        const e2 = ent(en.id);
        if (!e2 || !e2.x.gen) return;
        const gg = JSON.parse(JSON.stringify(e2.x.gen));
        if (t.dataset.b != null) {
          const arr = gg.type === 'meta' ? gg.balls : gg.pts;
          const it = arr[+t.dataset.b], k = t.dataset.k;
          if (k === 'c') it.c = t.checked;
          else if (k === 'r') it.r = Math.max(0.05, +t.value || 0.5);
          else (it.p = it.p || [0, 0, 0])[+k] = +t.value || 0;
        } else if (t.dataset.g) {
          const k = t.dataset.g;
          if (t.type === 'checkbox') gg[k] = t.checked;
          else if (t.tagName === 'TEXTAREA' || t.type === 'text' || t.tagName === 'SELECT') gg[k] = t.value;
          else gg[k] = +t.value;
        } else return;
        e2.x = Object.assign({}, e2.x, { gen: gg });
        apply('生成オブジェクトの設定');
      };
      body.onclick = (ev) => {
        const t = ev.target.closest('button[data-g]');
        const e2 = ent(en.id);
        if (!t || !e2 || !e2.x.gen) return;
        const k = t.dataset.g;
        const gg = JSON.parse(JSON.stringify(e2.x.gen));
        if (k === 'freeze') return void freeze(e2);
        if (k === 'badd') {
          if (gg.type === 'meta') { const l = gg.balls[gg.balls.length - 1]; gg.balls.push({ p: [l ? l.p[0] + 0.6 : 0, l ? l.p[1] : 0, l ? l.p[2] : 0], r: 0.5 }); }
          else { const l = gg.pts[gg.pts.length - 1]; gg.pts.push({ p: [l.p[0] + 1, l.p[1], l.p[2]], c: false }); }
        } else if (k === 'bdel') {
          const arr = gg.type === 'meta' ? gg.balls : gg.pts;
          if (arr.length <= (gg.type === 'meta' ? 1 : 2)) return toast('これ以上は減らせません');
          arr.splice(+t.dataset.i, 1);
        } else return;
        e2.x = Object.assign({}, e2.x, { gen: gg });
        apply('生成オブジェクトの点を変更');
      };
    },
  });

  /* ---- メニュー・キー ---- */
  ext.ui.menu.add('object', [
    { label: 'リンク複製', key: 'Alt+D', act: () => linkDuplicate() },
    { label: '単一ユーザーにする', act: makeSingle },
    { label: 'ランダム変形…', act: randomizeDialog },
  ], { order: 40 });
  ext.input.key((e, k) => {
    if (k.alt && !k.ctrl && !k.shift && k.code === 'KeyD' && PT.mode() === 'object') return linkDuplicate();
    if (!k.alt && !k.ctrl && !k.shift && k.code === 'KeyM' && PT.mode() === 'object' && sel().ids.length) { colAssign(colNew()); return true; }
    return false;
  });

  PT.extra = { gen: { regen, freeze, curveSamples }, latAround, shapekey: { add: skAdd, set: skSet, del: skDelete, editBegin: skEditBegin, editEnd: skEditEnd, mod: skMod }, colNew, colAssign, colVisible, colSelect, colDelete, collections: cols, linkDuplicate, makeSingle, randomize, emptyStyles: () => Object.keys(EMPTY_STYLES), lock: setLock, linkGroup };
})(window);
