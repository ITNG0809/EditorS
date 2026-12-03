/* =====================================================================
   color-picker.js — 共通カラーピッカー
   コスチュームエディターの独自カラーピッカー(#cp)と同じ見た目・同じ機能(色相/彩度/明度の
   パネル・色相スライダー・変更前/後の比較・HEX と RGB の入力・最近使った色・マイカラー)で、
   ブラウザ標準の <input type="color"> の代わりに使う。
   ・<input type="color"> をタップ/クリックすると、標準のダイアログの代わりにこのピッカーが開く
     (input の value を更新し、input / change イベントを通常どおり発火するので、既存の処理はそのまま動く)
   ・CedColor.open({value, anchor, title, onInput, onChange}) で input なしでも開ける
   ・小さい画面(幅700px以下、または横向きで高さ520px以下のタッチ端末)では、下から出る
     コンパクトなシートになる(機能は減らさない)
   ・最近使った色/マイカラーはコスチュームエディターと共通(localStorage の ced_pal)
   ・editors.html と composer.html(作曲エディターの枠の中)の両方で読み込む
   ===================================================================== */
(() => {
  'use strict';
  if (window.CedColor) return;

  const PAL_KEY = 'ced_pal';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const h2 = n => Math.round(n).toString(16).padStart(2, '0');
  const IC = {
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    del: '<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    eye: '<path d="M15 4l5 5-3 2-1-1-7 7-4 1 1-4 7-7-1-1z"/>'
  };
  const ic = n => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

  function parseC(str) {
    str = String(str || '').trim();
    let m = str.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = [...h].map(c => c + c).join('');
      if (h.length === 6) h += 'ff';
      if (h.length !== 8) return null;
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: parseInt(h.slice(6, 8), 16) / 255 };
    }
    m = str.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i);
    if (m) {
      const a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      return { r: clamp(Math.round(+m[1]), 0, 255), g: clamp(Math.round(+m[2]), 0, 255), b: clamp(Math.round(+m[3]), 0, 255), a: clamp(a, 0, 1) };
    }
    return null;
  }
  const hexOf = c => '#' + h2(c.r) + h2(c.g) + h2(c.b);
  function rgb2hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
    let h = 0;
    if (d) { h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
    return { h, s: M ? d / M : 0, v: M };
  }
  function hsv2rgb(h, s, v) {
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
  }

  /* ---------- 最近使った色・マイカラー(コスチュームエディターと共通) ---------- */
  const loadPal = () => {
    const p = { recent: [], custom: [] };
    try { Object.assign(p, JSON.parse(localStorage.getItem(PAL_KEY) || '{}')); } catch (e) {}
    if (!Array.isArray(p.recent)) p.recent = [];
    if (!Array.isArray(p.custom)) p.custom = [];
    return p;
  };
  const savePal = p => { try { localStorage.setItem(PAL_KEY, JSON.stringify(p)); } catch (e) {} };
  /* このピッカーは不透明色のみ扱うので、透明度つきの色は一覧に出さない */
  const opaque = s => { const c = parseC(s); return !!c && c.a >= .999; };

  /* ---------- 見た目(コスチュームエディターの #cp と同じ。小さい画面では更にコンパクト) ---------- */
  const CSS = `
input[type=color]{pointer-events:none!important}
.cpg,.cpg *{box-sizing:border-box}
.cpg{position:fixed;z-index:2147483000;width:248px;max-width:calc(100vw - 8px);background:#fff;color:#575e75;border:1px solid #c9d0d9;border-radius:10px;box-shadow:0 6px 24px #0004;padding:6px;display:flex;flex-direction:column;gap:5px;font:12px system-ui,-apple-system,"Segoe UI",sans-serif;max-height:92vh;overflow:auto;text-align:left;-webkit-user-select:none;user-select:none;overscroll-behavior:contain}
.cpg[hidden]{display:none}
.cpg button{display:inline-flex;align-items:center;justify-content:center;gap:2px;min-height:32px;min-width:32px;padding:0 4px;margin:0;border:1px solid #c9d0d9;background:#fff;border-radius:8px;font:inherit;color:inherit;cursor:pointer}
.cpg button:hover{background:#eef0ff}.cpg button:active{background:#d9c9f7}
.cpg button.on{background:#855cd6;color:#fff;border-color:#855cd6}
.cpg button:focus-visible,.cpg input:focus-visible{outline:3px solid #4c97ff;outline-offset:1px}
.cpg svg{display:block}
.cpg .cg-r{display:flex;gap:4px;align-items:center}
.cpg .cg-t{flex:1;min-width:0;font-size:12px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cpg .cg-svw{position:relative;touch-action:none;border-radius:8px;overflow:hidden;height:112px;flex:none}
.cpg .cg-svw canvas{width:100%;height:100%;display:block}
.cpg .cg-svt,.cpg .cg-sl i{position:absolute;width:18px;height:18px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px #0008;transform:translate(-50%,-50%);pointer-events:none}
.cpg .cg-sl{position:relative;height:22px;border-radius:11px;touch-action:none;border:1px solid #c9d0d9;flex:none;background:linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)}
.cpg .cg-sl i{top:50%}
.cpg .cg-cmp{display:flex;flex:1;height:32px;border-radius:8px;overflow:hidden;border:1px solid #c9d0d9}
.cpg .cg-cmp>*{flex:1;border:0;border-radius:0;padding:0;min-width:0;min-height:0;background:var(--c,#000)}
.cpg .cg-in label{display:flex;flex-direction:column;align-items:stretch;font-size:11px;flex:1;gap:1px;min-width:0}
.cpg .cg-in label:first-child{flex:2}
.cpg .cg-in input{min-width:0;width:100%;min-height:30px;border:1px solid #c9d0d9;border-radius:6px;padding:0 3px;font:inherit;font-size:12px;color:#575e75;background:#fff;-webkit-user-select:text;user-select:text;margin:0}
.cpg .cg-lab{font-size:12px;display:flex;justify-content:space-between;align-items:center;gap:4px}
.cpg .cg-lab>span{display:flex;gap:4px}
.cpg .cg-sw{display:flex;flex-wrap:wrap;gap:6px;min-height:8px}
.cpg .cg-sw button{width:30px;height:30px;min-width:0;min-height:0;padding:0;border-radius:8px;background:var(--c,#000);border:1px solid #0005}
.cpg .cg-sw button.sel{outline:3px solid #855cd6;outline-offset:1px}
@media (max-width:700px),(max-height:520px) and (pointer:coarse){
  /* 小さい画面: 下から出るコンパクトなシート。全ての機能はそのまま、余白・高さ・ボタンを詰める */
  .cpg{left:50%!important;right:auto;top:auto!important;bottom:calc(4px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(400px,calc(100vw - 8px));max-height:60vh;padding:4px 6px;gap:3px;border-radius:9px}
  @supports (height:100dvh){.cpg{max-height:60dvh}}
  .cpg button{min-height:28px;min-width:28px;border-radius:7px}
  .cpg .cg-r{gap:3px}
  .cpg .cg-svw{height:clamp(64px,13vh,96px);border-radius:7px}
  .cpg .cg-svt,.cpg .cg-sl i{width:15px;height:15px}
  .cpg .cg-sl{height:18px;border-radius:9px}
  .cpg .cg-cmp{height:28px;flex:0 0 72px;border-radius:7px}
  .cpg .cg-in label{font-size:10px;gap:0}
  .cpg .cg-in input{min-height:26px;font-size:12px;padding:0 2px;border-radius:5px}
  .cpg .cg-lab{font-size:11px}
  .cpg .cg-sw{gap:4px}
  .cpg .cg-sw button{width:24px;height:24px;border-radius:6px}
  .cpg svg{width:17px;height:17px}
}
@media (max-height:520px) and (orientation:landscape){
  /* 横向きの小さい画面: 左右2列にして高さをさらに節約 */
  .cpg{width:min(560px,calc(100vw - 8px));max-height:calc(100vh - 8px);display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:8px;row-gap:3px;align-content:start;align-items:start}
  @supports (height:100dvh){.cpg{max-height:calc(100dvh - 8px)}}
  .cpg .cg-top{grid-column:1/-1}
  .cpg .cg-svw{grid-column:1;grid-row:2/span 2;height:auto;min-height:64px;align-self:stretch}
  .cpg .cg-svw canvas{position:absolute;left:0;top:0}
  .cpg .cg-h{grid-column:1;grid-row:4}
  .cpg .cg-in{grid-column:1;grid-row:5}
  .cpg .cg-l1{grid-column:2;grid-row:2}
  .cpg .cg-rec{grid-column:2;grid-row:3;max-height:56px;overflow:auto;align-content:flex-start;align-self:stretch}
  .cpg .cg-l2{grid-column:2;grid-row:4}
  .cpg .cg-cus{grid-column:2;grid-row:5;max-height:56px;overflow:auto;align-content:flex-start}
}
`;
  const cssEl = document.createElement('style');
  cssEl.textContent = CSS;
  (document.head || document.documentElement).appendChild(cssEl);

  /* ---------- ピッカー本体 ---------- */
  const SMALL = matchMedia('(max-width:700px), (max-height:520px) and (pointer:coarse)');
  const S = { open: false, h: 0, s: 0, v: 1, old: '#000000', opt: null, input: null, anchor: null, del: false, pal: null };
  let root = null, E = {};

  function build() {
    root = document.createElement('div');
    root.className = 'cpg';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'カラーピッカー');
    root.innerHTML =
      '<div class="cg-r cg-top"><b class="cg-t">色</b><div class="cg-cmp"><button type="button" class="cg-old" title="変更前の色(タップで戻す)" aria-label="変更前の色に戻す"></button><span class="cg-new" title="変更後の色"></span></div><button type="button" class="cg-eye" title="スポイトで色を取得" aria-label="スポイトで色を取得" hidden>' + ic('eye') + '</button><button type="button" class="cg-x" title="閉じる" aria-label="閉じる">' + ic('close') + '</button></div>' +
      '<div class="cg-svw"><canvas class="cg-sv" width="280" height="160"></canvas><i class="cg-svt"></i></div>' +
      '<div class="cg-sl cg-h"><i></i></div>' +
      '<div class="cg-r cg-in"><label>HEX<input class="cg-hex" type="text" maxlength="7" spellcheck="false" autocomplete="off" autocapitalize="off"></label><label>R<input class="cg-rr" type="number" min="0" max="255" inputmode="numeric"></label><label>G<input class="cg-gg" type="number" min="0" max="255" inputmode="numeric"></label><label>B<input class="cg-bb" type="number" min="0" max="255" inputmode="numeric"></label></div>' +
      '<div class="cg-lab cg-l1">最近使った色</div><div class="cg-sw cg-rec"></div>' +
      '<div class="cg-lab cg-l2">マイカラー<span><button type="button" class="cg-add" title="現在の色をマイカラーに登録" aria-label="現在の色をマイカラーに登録">' + ic('plus') + '</button><button type="button" class="cg-del" title="削除モード(タップした色を削除)" aria-label="削除モード(タップした色を削除)">' + ic('del') + '</button></span></div><div class="cg-sw cg-cus"></div>';
    document.body.appendChild(root);
    const q = s => root.querySelector(s);
    E = { t: q('.cg-t'), old: q('.cg-old'), nw: q('.cg-new'), eye: q('.cg-eye'), x: q('.cg-x'), svw: q('.cg-svw'), sv: q('.cg-sv'), svt: q('.cg-svt'), h: q('.cg-h'), hex: q('.cg-hex'), r: q('.cg-rr'), g: q('.cg-gg'), b: q('.cg-bb'), rec: q('.cg-rec'), cus: q('.cg-cus'), add: q('.cg-add'), del: q('.cg-del') };

    if (typeof window.EyeDropper === 'function') E.eye.hidden = false;
    E.eye.onclick = async () => {
      try {
        const r = await new window.EyeDropper().open();
        const c = parseC(r.sRGBHex);
        if (c) setFrom(c, true);
      } catch (e) { /* キャンセル */ }
    };
    E.x.onclick = close;
    E.old.onclick = () => { const c = parseC(S.old); if (c) setFrom(c, true); };
    bindDrag(E.svw, (x, y) => { S.s = x; S.v = 1 - y; apply(); });
    bindDrag(E.h, x => { S.h = x * 360; apply(); });
    const rgbIn = () => {
      const c = { r: clamp(Math.round(+E.r.value || 0), 0, 255), g: clamp(Math.round(+E.g.value || 0), 0, 255), b: clamp(Math.round(+E.b.value || 0), 0, 255) };
      const o = rgb2hsv(c.r, c.g, c.b);
      if (o.s > 0) S.h = o.h;
      S.s = o.s; S.v = o.v;
      apply(['r', 'g', 'b']);
    };
    ['r', 'g', 'b'].forEach(k => {
      E[k].addEventListener('input', rgbIn);
      E[k].addEventListener('change', () => { commit(); paint(); });
    });
    E.hex.addEventListener('change', () => {
      let v = E.hex.value.trim();
      if (!v.startsWith('#')) v = '#' + v;
      const c = parseC(v);
      if (c) setFrom(c, true); else paint();
    });
    E.hex.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); E.hex.blur(); } });
    E.add.onclick = () => {
      const p = pal(), c = hexOf(cur());
      if (!p.custom.includes(c)) { p.custom.push(c); if (p.custom.length > 30) p.custom.shift(); savePal(p); }
      lists();
    };
    E.del.onclick = () => { S.del = !S.del; E.del.classList.toggle('on', S.del); };
    /* 外側のタップで閉じる / Esc で閉じる */
    document.addEventListener('pointerdown', e => {
      if (!S.open) return;
      if (root.contains(e.target)) return;
      const t = (e.target.closest && e.target.closest('input[type=color]')) || colorAt(e.clientX, e.clientY, e.target);
      if (t && t === S.input) return; /* 同じ色ボタンの再タップはクリック側で閉じる */
      const lb = e.target.closest && e.target.closest('label');
      if (lb && S.input && lb.control === S.input) return; /* その色ボタンのラベルも同様 */
      close();
    }, true);
    document.addEventListener('keydown', e => {
      if (S.open && e.key === 'Escape') { e.stopPropagation(); close(); }
    }, true);
    /* ピッカーの中のキー操作が、アプリ側のショートカット(Delete・矢印・Space など)に伝わらないようにする */
    root.addEventListener('keydown', e => { if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); });
    addEventListener('resize', place);
    if (window.visualViewport) visualViewport.addEventListener('resize', place);
  }

  function bindDrag(el, fn) {
    let on = false;
    const m = e => { const r = el.getBoundingClientRect(); fn(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) {} on = true; m(e); });
    el.addEventListener('pointermove', e => { if (on) m(e); });
    const end = () => { if (on) { on = false; commit(); } };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  const cur = () => hsv2rgb(S.h, S.s, S.v);
  const pal = () => (S.pal = loadPal());

  function field() {
    const x = E.sv.getContext('2d'), W = E.sv.width, H = E.sv.height;
    x.fillStyle = `hsl(${S.h},100%,50%)`; x.fillRect(0, 0, W, H);
    let g = x.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  function paint(skip) {
    if (!S.open) return;
    const c = cur(), hx = hexOf(c);
    field();
    E.svt.style.cssText = `left:${S.s * 100}%;top:${(1 - S.v) * 100}%;background:${hx}`;
    E.h.firstElementChild.style.cssText = `left:${S.h / 360 * 100}%;background:hsl(${S.h},100%,50%)`;
    E.nw.style.setProperty('--c', hx);
    E.old.style.setProperty('--c', S.old);
    const sk = Array.isArray(skip) ? skip : [];
    if (!sk.includes('hex')) E.hex.value = hx;
    if (!sk.includes('r')) E.r.value = c.r;
    if (!sk.includes('g')) E.g.value = c.g;
    if (!sk.includes('b')) E.b.value = c.b;
    sel();
  }
  /* 値を input とコールバックへ反映(ドラッグ中は input イベント、離したら change イベント) */
  function emit(final) {
    const hx = hexOf(cur()), o = S.opt || {};
    if (S.input) {
      S.input.value = hx;
      S.input.dispatchEvent(new Event('input', { bubbles: true }));
      if (final) S.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (typeof o.onInput === 'function') o.onInput(hx);
    if (final && typeof o.onChange === 'function') o.onChange(hx);
  }
  let dirty = false;
  function apply(skip) { dirty = true; emit(false); paint(skip); }
  function commit() {
    if (!dirty) return;
    dirty = false;
    emit(true);
    const hx = hexOf(cur()), p = pal();
    p.recent = [hx, ...p.recent.filter(x => x !== hx)].slice(0, 14);
    savePal(p);
    lists();
  }
  function setFrom(c, doCommit) {
    const o = rgb2hsv(c.r, c.g, c.b);
    if (o.s > 0) S.h = o.h;
    S.s = o.s; S.v = o.v;
    dirty = true; emit(false); paint();
    if (doCommit) commit();
  }
  function sel() {
    const st = hexOf(cur());
    root.querySelectorAll('.cg-sw button').forEach(b => b.classList.toggle('sel', b.title === st));
  }
  function lists() {
    const p = pal();
    for (const [el, arr, kind] of [[E.rec, p.recent, 'rec'], [E.cus, p.custom, 'cus']]) {
      el.innerHTML = '';
      arr.forEach((c, i) => {
        if (!opaque(c)) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.style.setProperty('--c', c);
        b.title = hexOf(parseC(c));
        b.setAttribute('aria-label', (kind === 'cus' ? 'マイカラー ' : '履歴 ') + b.title);
        b.onclick = () => {
          if (kind === 'cus' && S.del) { const q = pal(); q.custom.splice(i, 1); savePal(q); lists(); return; }
          setFrom(parseC(c), true);
        };
        el.append(b);
      });
    }
    sel();
  }

  function place() {
    if (!S.open || !root) return;
    if (SMALL.matches || innerWidth <= 700) { root.style.left = root.style.top = ''; return; }
    root.style.transform = 'none';
    root.style.bottom = 'auto';
    const a = S.anchor, w = root.offsetWidth, h = root.offsetHeight;
    let L, T;
    if (a && a.getBoundingClientRect) {
      const r = a.getBoundingClientRect();
      L = r.left;
      T = r.top - h - 6;
      if (T < 4) T = r.bottom + 6; /* 上に入らなければ下に出す */
    } else if (a && typeof a.x === 'number') {
      L = a.x; T = a.y;
    } else { L = (innerWidth - w) / 2; T = (innerHeight - h) / 2; }
    root.style.left = clamp(L, 4, Math.max(4, innerWidth - w - 4)) + 'px';
    root.style.top = clamp(T, 4, Math.max(4, innerHeight - h - 4)) + 'px';
  }

  /* ---------- 公開API ---------- */
  function open(opt) {
    opt = opt || {};
    if (!root) build();
    if (S.open) commit();
    const c = parseC(opt.value) || { r: 133, g: 92, b: 214 };
    const o = rgb2hsv(c.r, c.g, c.b);
    S.opt = opt;
    S.input = opt.input || null;
    S.anchor = opt.anchor || S.input || null;
    S.h = o.s > 0 ? o.h : (S.h || 0); S.s = o.s; S.v = o.v;
    S.old = hexOf(c);
    S.del = false; E.del.classList.remove('on');
    dirty = false;
    E.t.textContent = opt.title || '色';
    S.open = true;
    root.hidden = false;
    root.style.transform = '';
    root.style.bottom = '';
    lists();
    paint();
    place();
  }
  function close() {
    if (!S.open) return;
    commit();
    S.open = false;
    root.hidden = true;
    const cb = S.opt && S.opt.onClose, inp = S.input;
    S.opt = null; S.input = null; S.anchor = null;
    if (typeof cb === 'function') cb();
    if (inp && inp.isConnected && typeof inp.focus === 'function') { try { inp.focus({ preventScroll: true }); } catch (_) {} }
  }

  /* ---------- 標準の色入力(<input type="color">)をこのピッカーに置き換える ---------- */
  const titleOf = el => {
    const t = el.getAttribute('aria-label') || el.title;
    if (t) return t;
    const l = (el.labels && el.labels[0]) || el.closest('label');
    return l ? (l.textContent || '').trim().slice(0, 20) : '';
  };
  /* 色入力そのものはタップを受けない(CSS の pointer-events:none)ので、ブラウザ標準のダイアログは開かない。
     代わりに、入力の位置へのタップ・ラベルのタップ・キー操作を拾って、このピッカーを開く */
  const colorAt = (x, y, tgt) => {
    for (const el of document.querySelectorAll('input[type=color]')) {
      if (el.disabled) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      if (tgt && !(tgt.contains(el) || (el.parentElement && el.parentElement.contains(tgt)))) continue;
      return el;
    }
    return null;
  };
  const openFor = el => {
    if (S.open && S.input === el) { close(); return; }
    open({ value: el.value, input: el, title: titleOf(el) });
  };
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t || !t.closest) return;
    let el = t.closest('input[type=color]');
    if (!el) {
      const lb = t.closest('label');
      const c = lb && lb.control;
      if (c && c.matches && c.matches('input[type=color]')) el = c; /* ラベルのタップ(標準の動作で色入力が反応しないよう止める) */
    }
    if (!el) el = colorAt(e.clientX, e.clientY, t);
    if (!el || el.disabled) return;
    e.preventDefault();
    openFor(el);
  }, true);
  document.addEventListener('keydown', e => {
    const el = e.target;
    if (!el || !el.matches || !el.matches('input[type=color]')) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openFor(el); }
  }, true);

  window.CedColor = { open, close, isOpen: () => S.open };
})();
