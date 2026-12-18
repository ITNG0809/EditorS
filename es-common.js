/* =====================================================================
   es-common.js — スプライトシートエディター / マップコスチュームエディター 共通部品
   ・既存のエディター(コスチューム・PRG・アニメーション・音・作曲・3D)からは独立した新規ファイル。既存のJS/CSSは変更していない
   ・window.EsX = { esc, uid, clamp, ic, toast, dlg, alert, confirm, prompt, form, zipMake, crc32, gifEncode,
                    idb, download, blobOf, canvasBlob, loadImage, register, colorPick, css, bridge }
   ・構成:  1. 基本の道具  2. アイコン  3. 共通CSS  4. ダイアログ・通知  5. ZIP  6. GIF  7. ブラウザ内保存(IndexedDB)
            8. エディターの登録(切り替えボタン・メニューバー・キー操作の分離)  9. 既存エディターとの橋渡し(bridge)
   ===================================================================== */
(function (global) {
  'use strict';
  if (global.EsX) return;
  const X = {};

  /* ============================ 1. 基本の道具 ============================ */
  X.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  X.uid = (p) => (p || 'i') + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 7);
  X.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  X.num = (v, d) => (v !== '' && v != null && Number.isFinite(+v) ? +v : d);
  X.round = (v, n) => { const k = Math.pow(10, n == null ? 2 : n); return Math.round(v * k) / k; };
  X.clone = (o) => JSON.parse(JSON.stringify(o));
  X.safeName = (s) => String(s || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'file';
  // 重複しない名前を作る(同名があれば末尾に番号を付ける)
  X.uniqueName = (base, used) => {
    used = used instanceof Set ? used : new Set(used);
    if (!used.has(base)) return base;
    const m = base.match(/^(.*?)(\d+)$/), b = m ? m[1] : base;
    let k = m ? +m[2] + 1 : 2;
    while (used.has(b + k)) k++;
    return b + k;
  };
  X.download = (blob, name) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  };
  X.canvasBlob = (cv, type) => new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('画像の作成に失敗しました(大きすぎる可能性があります)'))), type || 'image/png'));
  X.dataToBytes = (url) => {
    const b = atob(url.slice(url.indexOf(',') + 1)), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  };
  X.loadImage = (src) => new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('画像を読み込めませんでした'));
    im.src = src;
  });
  X.readDataURL = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error(file.name + ': 読み込みに失敗しました'));
    r.readAsDataURL(file);
  });
  X.readText = (file) => new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(new Error(file.name + ': 読み込みに失敗しました'));
    r.readAsText(file);
  });
  X.el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };
  X.yield = () => new Promise((r) => setTimeout(r, 0));

  /* ============================ 2. アイコン ============================ */
  const IC = {
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', del: '<path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', left: '<path d="M19 12H5M11 6l-6 6 6 6"/>', right: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>', redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
    save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>', load: '<path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>',
    imp: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>', exp: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    png: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>', zip: '<path d="M6 3h8l4 4v14H6z"/><path d="M10 3v3M10 8v2M10 12v2M10 16h2v3h-2z"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.6 5.1A9.6 9.6 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.9M6.5 6.6A17 17 0 002 12s4 7 10 7a9.7 9.7 0 004.4-1"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>', unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 017.5-2"/>',
    grid: '<path d="M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16"/>', play: '<path d="M7 4l13 8-13 8z"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
    flipH: '<path d="M12 3v18M8 7L3 12l5 5zM16 7l5 5-5 5z"/>', flipV: '<path d="M3 12h18M7 8l5-5 5 5zM7 16l5 5 5-5z"/>',
    rotR: '<path d="M20 12a8 8 0 11-3-6.2M20 4v5h-5"/>', rotL: '<path d="M4 12a8 8 0 103-6.2M4 4v5h5"/>',
    brush: '<path d="M18 3l3 3-9 9-4 1 1-4z"/><path d="M7 16c-2 0-3 1-3 3 0 1-1 1-1 2 3 1 7 0 7-4"/>', eraser: '<path d="M4 15l9-9 6 6-6 6H8z"/><path d="M8 19h12M9 10l6 6"/>',
    fill: '<path d="M6 11l6-6 7 7-6 6a2 2 0 01-3 0z"/><path d="M5 11h14M20 16c1 1.5 1.5 2.5 1.5 3.5a1.5 1.5 0 01-3 0c0-1 .5-2 1.5-3.5z"/>',
    rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>', select: '<rect x="4" y="4" width="16" height="16" rx="1" stroke-dasharray="3 3"/>',
    move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    hand: '<path d="M8 12V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7c0 4-2 7-6 7-3 0-4-1-6-4l-2-4a1.5 1.5 0 012.5-1.5L8 14"/>',
    replace: '<path d="M4 8h12M12 4l4 4-4 4M20 16H8M12 12l-4 4 4 4"/>', layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5M3 17l9 5 9-5"/>',
    image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>', copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 00-2-2H6a2 2 0 00-2 2v8a2 2 0 002 2h2"/>',
    paste: '<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M9 12h6M9 16h6"/>', cut: '<circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M8 8l12 12M8 16L20 4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>', help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 115 0c0 1.5-2.5 2-2.5 3.5M12 17v.5"/>',
    send: '<path d="M4 12l16-8-6 16-3-7z"/>', recv: '<path d="M12 3v12M7 11l5 5 5-5"/><rect x="4" y="18" width="16" height="3" rx="1"/>',
    auto: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>',
    scissor: '<path d="M4 4h16v16H4z"/><path d="M4 12h16M12 4v16"/>', trim: '<path d="M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14"/>',
    size: '<path d="M4 20V4h16"/><path d="M4 20L20 4M14 4h6v6"/>', ren: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    frame: '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M7 5v14M17 5v14M3 10h4M3 14h4M17 10h4M17 14h4"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>', sheet: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="6" y="6" width="5" height="5"/><rect x="13" y="6" width="5" height="5"/><rect x="6" y="13" width="5" height="5"/><rect x="13" y="13" width="5" height="5"/>',
    tile: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8" fill="currentColor"/>',
    obj: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>', zoomin: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6M11 8v6"/>',
    zoomout: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5M8 11h6"/>', fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    alignL: '<path d="M4 3v18M8 6h12v4H8zM8 14h7v4H8z"/>', alignC: '<path d="M12 3v18M5 6h14v4H5zM8 14h8v4H8z"/>', alignR: '<path d="M20 3v18M4 6h12v4H4zM9 14h7v4H9z"/>',
    alignT: '<path d="M3 4h18M6 8v12h4V8zM14 8v7h4V8z"/>', alignM: '<path d="M3 12h18M6 5v14h4V5zM14 8v8h4V8z"/>', alignB: '<path d="M3 20h18M6 4v12h4V4zM14 9v7h4V9z"/>',
    front: '<rect x="8" y="8" width="12" height="12" fill="currentColor"/><path d="M4 16V4h12"/>', back: '<rect x="4" y="4" width="12" height="12"/><path d="M20 8v12H8" />',
    check: '<path d="M5 12l5 5 9-10"/>', multi: '<rect x="3" y="3" width="10" height="10" rx="1" stroke-dasharray="3 2"/><rect x="11" y="11" width="10" height="10" rx="1" stroke-dasharray="3 2"/>',
    gif: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M8 10H6v4h2v-2M11 10v4M14 14v-4h3M14 12h2"/>', json: '<path d="M8 4c-2 0-3 1-3 3v2c0 1-1 3-2 3 1 0 2 2 2 3v2c0 2 1 3 3 3M16 4c2 0 3 1 3 3v2c0 1 1 3 2 3-1 0-2 2-2 3v2c0 2-1 3-3 3"/>',
  };
  X.IC = IC;
  X.ic = (n, s) => `<svg viewBox="0 0 24 24" width="${s || 20}" height="${s || 20}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${IC[n] || ''}</svg>`;
  // ボタンを作る: X.btn('undo','元に戻す', {label:'戻す', cls:'pri', on:fn})
  X.btn = (icon, title, o) => {
    o = o || {};
    const b = X.el('button', 'esx-b' + (o.cls ? ' ' + o.cls : ''));
    b.type = 'button';
    b.innerHTML = (icon ? X.ic(icon, o.size || 20) : '') + (o.label ? '<span>' + X.esc(o.label) + '</span>' : '');
    b.title = title || o.label || '';
    b.setAttribute('aria-label', title || o.label || '');
    if (o.on) b.onclick = o.on;
    return b;
  };

  /* ============================ 3. 共通CSS ============================ */
  // 2つのエディターが共有する見た目(.esx- で始まるクラスだけ。ほかの画面のスタイルには触れない)。明るい/暗いは OS の設定に合わせる
  X.css = `.esx-root{--bg:#e9eef2;--pn:#fff;--pn2:#f4f6fa;--bd:#c9d0d9;--tx:#575e75;--dim:#8a91a6;--ac:#855cd6;--ws:#dfe4ea;--in:#fff;--ok:#2e9d6a;--bad:#d9534f;
position:fixed;inset:0;display:flex;flex-direction:column;background:var(--bg);color:var(--tx);font:13px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;user-select:none;-webkit-user-select:none;outline:none;touch-action:manipulation;padding-bottom:env(safe-area-inset-bottom)}
@media(prefers-color-scheme:dark){.esx-root{--bg:#1e2230;--pn:#2a2f42;--pn2:#343a52;--bd:#454c68;--tx:#dfe3f2;--dim:#98a0bb;--ws:#171b28;--in:#3b4262}}
.esx-root[hidden]{display:none!important}.esx-root *{box-sizing:border-box}
.esx-root button,.esx-root select,.esx-root input,.esx-root textarea{font:inherit;color:inherit}
.esx-head{display:flex;align-items:center;flex-wrap:wrap;gap:2px 4px;padding:2px 6px;padding-top:max(2px,env(safe-area-inset-top));min-height:46px;background:#855cd6;color:#fff;flex:none}
.esx-head h1{margin:0 8px 0 6px;font-size:15px;font-weight:700;white-space:nowrap;color:#fff}
.esx-head .pe-nav{display:inline-flex;flex-wrap:wrap;gap:2px;margin-left:2px;padding-left:8px;border-left:1px dashed #ffffff73}
.esx-head .pe-nav-b{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:40px;padding:0 12px;border:0;border-radius:6px;background:transparent;color:#fff;font:600 14px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;cursor:pointer;white-space:nowrap}
.esx-head .pe-nav-b svg{width:18px;height:18px}.esx-head .pe-nav-b:hover:not(.on){background:#ffffff2e}.esx-head .pe-nav-b.on{background:#ffffff4d;cursor:default}
.esx-head .esx-sp{flex:1}
.esx-head .esx-b{background:transparent;color:#fff;border-color:transparent}.esx-head .esx-b:hover{background:#ffffff2e}.esx-head .esx-b:disabled{opacity:.45}
.esx-bar{display:flex;align-items:center;flex-wrap:wrap;gap:4px;padding:4px 6px;background:var(--pn);border-bottom:1px solid var(--bd);flex:none}
.esx-grp{display:inline-flex;align-items:center;gap:3px;flex-wrap:wrap}.esx-grp[hidden]{display:none}
.esx-sep{width:1px;align-self:stretch;min-height:24px;background:var(--bd);margin:0 3px}
.esx-b{min-height:38px;min-width:38px;border:1px solid var(--bd);background:var(--pn);border-radius:8px;padding:0 8px;display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;font-size:13px;white-space:nowrap;touch-action:manipulation}
.esx-b:hover{background:var(--pn2)}.esx-b:active{filter:brightness(.92)}.esx-b:disabled{opacity:.4;cursor:default;pointer-events:none}
.esx-b.on{background:var(--ac);color:#fff;border-color:var(--ac)}.esx-b.pri{background:var(--ac);color:#fff;border-color:var(--ac)}.esx-b.dng{color:var(--bad)}
.esx-b.sm{min-height:30px;min-width:30px;padding:0 6px;font-size:12px}
.esx-b svg{flex:none}
.esx-root .esx-in,.esx-root input.esx-in,.esx-root select.esx-in{min-height:34px;border:1px solid var(--bd);background:var(--in);color:var(--tx);border-radius:6px;padding:0 6px;min-width:0}
.esx-root .esx-in:focus{outline:2px solid var(--ac);outline-offset:-1px}
input[type=number].esx-in{width:72px}input[type=text].esx-in{width:140px}select.esx-in{max-width:170px}
.esx-lb{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}.esx-lb>span{color:var(--dim);font-size:12px}
.esx-body{flex:1;min-height:0;display:flex;position:relative}
.esx-side{flex:none;width:230px;display:flex;flex-direction:column;min-height:0;background:var(--pn);overflow:hidden}
.esx-side.l{border-right:1px solid var(--bd)}.esx-side.r{border-left:1px solid var(--bd);width:270px}
.esx-ph{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:5px 8px;font-weight:700;background:var(--pn2);border-bottom:1px solid var(--bd);border-top:1px solid var(--bd);flex:none}
.esx-ph:first-child{border-top:0}.esx-ph .esx-sp{flex:1}
.esx-pb{padding:6px 8px;display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0}
.esx-pb.grow{flex:1}.esx-scroll{overflow:auto;min-height:0}
.esx-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.esx-row .esx-lb{flex:1 1 auto}
.esx-main{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--ws);position:relative}
.esx-cvw{flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none}
.esx-cvw canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
.esx-stat{flex:none;padding:3px 8px;font-size:12px;color:var(--dim);background:var(--pn);border-top:1px solid var(--bd);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.esx-li{display:flex;align-items:center;gap:6px;padding:4px 6px;border:1px solid transparent;border-radius:8px;cursor:pointer;min-height:44px}
.esx-li:hover{background:var(--pn2)}.esx-li.on{background:color-mix(in srgb,var(--ac) 18%,var(--pn));border-color:var(--ac)}
.esx-li canvas,.esx-li .th{flex:none;width:40px;height:40px;border-radius:4px;border:1px solid var(--bd);background:var(--chk)}
.esx-li .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.esx-li .nm small{display:block;color:var(--dim);font-size:11px}
.esx-li.drop{box-shadow:0 -3px 0 var(--ac)}
.esx-chk{--chk:repeating-conic-gradient(#e3e3e3 0% 25%,#fff 0% 50%) 0 0/8px 8px}
.esx-chk{background:var(--chk)}
.esx-tabs{display:inline-flex;border:1px solid var(--bd);border-radius:8px;overflow:hidden}
.esx-tabs button{min-height:36px;padding:0 12px;border:0;border-right:1px solid var(--bd);background:var(--pn);cursor:pointer;display:inline-flex;align-items:center;gap:4px;white-space:nowrap}
.esx-tabs button:last-child{border-right:0}.esx-tabs button.on{background:var(--ac);color:#fff}
.esx-sw{width:34px;height:34px;border-radius:6px;border:1px solid var(--bd);cursor:pointer;padding:0}
.esx-note{font-size:12px;color:var(--dim);line-height:1.5}
.esx-h4{margin:2px 0 0;font-size:12px;color:var(--dim);font-weight:700}
.esx-ov{position:fixed;inset:0;z-index:2147482000;background:#0006;display:flex;align-items:center;justify-content:center;padding:10px}
.esx-root>.esx-ov{position:absolute;z-index:200}
.esx-dl{background:var(--pn);color:var(--tx);border:1px solid var(--bd);border-radius:12px;box-shadow:0 8px 30px #0006;max-width:min(560px,100%);width:max-content;min-width:min(320px,100%);max-height:100%;display:flex;flex-direction:column;overflow:hidden;font:13px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.esx-dl.wide{width:min(860px,100%);max-width:100%}
.esx-dl h3{margin:0;padding:12px 14px;font-size:15px;background:var(--pn2);border-bottom:1px solid var(--bd)}
.esx-dl .bd{padding:12px 14px;overflow:auto;display:flex;flex-direction:column;gap:8px;white-space:pre-wrap;line-height:1.5;min-height:0}
.esx-dl .ac{display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap;padding:8px 12px;border-top:1px solid var(--bd);background:var(--pn2)}
.esx-dl .fr{display:grid;grid-template-columns:auto 1fr;gap:6px 10px;align-items:center;white-space:normal}
.esx-dl .fr>label.fl{color:var(--dim)}.esx-dl .fr .fc{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.esx-dl .fr.one{grid-template-columns:1fr}
.esx-toast{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:300;max-width:min(560px,92%);padding:9px 14px;border-radius:10px;background:#2b2f42;color:#fff;box-shadow:0 4px 16px #0006;font:13px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;pointer-events:none;white-space:pre-wrap}
.esx-toast.bad{background:#b3362f}
.esx-menu{position:absolute;z-index:150;min-width:200px;max-width:calc(100% - 8px);max-height:calc(100% - 60px);overflow:auto;background:var(--pn);color:var(--tx);border:1px solid var(--bd);border-radius:10px;box-shadow:0 4px 16px #0005;padding:4px;display:flex;flex-direction:column;gap:2px}
.esx-menu button{display:flex;align-items:center;gap:10px;min-height:42px;padding:0 10px;border:0;background:transparent;border-radius:6px;cursor:pointer;text-align:left;white-space:nowrap}
.esx-menu button:hover{background:var(--pn2)}.esx-menu hr{border:0;border-top:1px solid var(--bd);margin:2px 0;width:100%}
.esx-menu .mh{padding:4px 10px;font-size:11px;color:var(--dim)}
.esx-seg{display:none}
.esx-bar input[type=range],.esx-pb input[type=range]{accent-color:var(--ac);min-width:0}
.esx-help{white-space:normal}.esx-help h4{margin:10px 0 2px;font-size:13px;color:var(--ac)}.esx-help table{border-collapse:collapse;width:100%}.esx-help td{padding:2px 6px;border-bottom:1px solid var(--bd);vertical-align:top}
.esx-help td:first-child{white-space:nowrap;font-weight:600}
@media(max-width:860px){.esx-side,.esx-side.r{position:absolute;top:0;bottom:0;z-index:40;width:min(300px,86%);box-shadow:0 0 14px #0006}.esx-side.l{left:0}.esx-side.r{right:0}.esx-side[hidden]{display:none}
.esx-seg{display:inline-flex}}
@media(max-width:700px){.esx-head h1{display:none}}`;
  (function inject() {
    if (document.getElementById('esx-css')) return;
    const s = document.createElement('style');
    s.id = 'esx-css';
    s.textContent = X.css;
    document.head.append(s);
  })();

  /* ============================ 4. ダイアログ・通知 ============================ */
  // 開いているエディターの中に出す(キー操作がほかの画面へ漏れないように)。無ければ body
  X.host = () => X._active || document.body;
  X.toast = (msg, bad) => {
    const h = X.host(), t = X.el('div', 'esx-toast' + (bad ? ' bad' : ''));
    t.textContent = msg;
    t.setAttribute('role', 'status');
    if (h === document.body) { t.style.position = 'fixed'; t.style.zIndex = '2147483001'; }
    h.append(t);
    setTimeout(() => t.remove(), bad ? 5200 : 2600);
  };
  // 汎用ダイアログ: buttons=[{t,v,pri,dng}]。body は文字列(テキスト)か要素。Esc でキャンセル扱い(esc の値を返す)
  X.dlg = (o) => new Promise((resolve) => {
    const ov = X.el('div', 'esx-ov'), d = X.el('div', 'esx-dl' + (o.wide ? ' wide' : ''));
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-modal', 'true');
    const h = X.el('h3');
    h.textContent = o.title || '';
    const bd = X.el('div', 'bd');
    if (o.body instanceof Node) bd.append(o.body);
    else bd.textContent = o.body || '';
    const ac = X.el('div', 'ac');
    let done = false;
    const fin = (v) => { if (done) return; done = true; ov.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
    const key = (e) => {
      if (!ov.isConnected) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fin(o.esc === undefined ? null : o.esc); }
      else if (e.key === 'Enter' && !/^(TEXTAREA|BUTTON|SELECT)$/.test(e.target.tagName) && o.enter !== undefined) { e.preventDefault(); e.stopPropagation(); fin(typeof o.enter === 'function' ? o.enter() : o.enter); }
    };
    document.addEventListener('keydown', key, true);
    (o.buttons || [{ t: 'OK', v: true, pri: 1 }]).forEach((b) => {
      const e = X.el('button', 'esx-b' + (b.pri ? ' pri' : '') + (b.dng ? ' dng' : ''));
      e.type = 'button';
      e.textContent = b.t;
      e.onclick = () => fin(typeof b.v === 'function' ? b.v() : b.v);
      ac.append(e);
    });
    d.append(h, bd, ac);
    ov.append(d);
    ov.onpointerdown = (e) => { if (e.target === ov && o.dismiss !== false) fin(o.esc === undefined ? null : o.esc); };
    (o.mount || X.host()).append(ov);
    const f = d.querySelector('input:not([type=hidden]),select,textarea') || ac.querySelector('.pri') || ac.lastChild;
    if (f && f.focus) setTimeout(() => f.focus(), 30);
    if (o.onOpen) o.onOpen(d, fin);
  });
  X.alert = (msg, title) => X.dlg({ title: title || 'お知らせ', body: msg, esc: true });
  X.confirm = (msg, ok, title, dng) => X.dlg({ title: title || '確認', body: msg, buttons: [{ t: 'キャンセル', v: false }, { t: ok || 'OK', v: true, pri: !dng, dng: !!dng }], esc: false, enter: true });
  // 入力欄が1つのダイアログ
  X.prompt = (label, value, title) => X.form(title || label, [{ k: 'v', label, type: 'text', value: value == null ? '' : value, wide: 1 }]).then((r) => (r ? r.v : null));
  // 入力フォーム: fields=[{k,label,type:'number'|'text'|'select'|'check'|'color'|'note',value,min,max,step,options:[[value,label]],note}]
  X.form = (title, fields, o) => {
    o = o || {};
    const fr = X.el('div', 'fr'), els = {};
    fields.forEach((f) => {
      if (f.type === 'note') { const n = X.el('div', 'esx-note'); n.style.gridColumn = '1/-1'; n.textContent = f.text; fr.append(n); return; }
      const lb = X.el('label', 'fl');
      lb.textContent = f.label || '';
      const c = X.el('div', 'fc');
      let e;
      if (f.type === 'select') {
        e = X.el('select', 'esx-in');
        (f.options || []).forEach(([v, t]) => { const op = X.el('option'); op.value = v; op.textContent = t; e.append(op); });
        e.value = f.value;
      } else if (f.type === 'check') { e = X.el('input'); e.type = 'checkbox'; e.checked = !!f.value; }
      else if (f.type === 'color') { e = X.el('input', 'esx-sw'); e.type = 'color'; e.value = f.value || '#000000'; }
      else {
        e = X.el('input', 'esx-in');
        e.type = f.type === 'number' ? 'number' : 'text';
        if (f.type === 'number') { if (f.min != null) e.min = f.min; if (f.max != null) e.max = f.max; e.step = f.step || 1; e.inputMode = 'decimal'; }
        e.value = f.value == null ? '' : f.value;
        if (f.wide) e.style.width = '260px';
      }
      e.id = 'esxf_' + f.k;
      lb.htmlFor = e.id;
      els[f.k] = e;
      c.append(e);
      if (f.note) { const n = X.el('span', 'esx-note'); n.textContent = f.note; c.append(n); }
      fr.append(lb, c);
    });
    const read = () => {
      const r = {};
      for (const f of fields) {
        if (f.type === 'note') continue;
        const e = els[f.k];
        if (f.type === 'check') r[f.k] = e.checked;
        else if (f.type === 'number') { r[f.k] = X.num(e.value, f.value); if (f.min != null) r[f.k] = Math.max(f.min, r[f.k]); if (f.max != null) r[f.k] = Math.min(f.max, r[f.k]); }
        else r[f.k] = e.value;
      }
      return r;
    };
    return X.dlg({ title, body: fr, buttons: [{ t: 'キャンセル', v: null }, { t: o.ok || 'OK', v: () => read(), pri: 1 }], esc: null, enter: () => read(), onOpen: o.onOpen && ((d, fin) => o.onOpen(d, els, fin)) });
  };
  // 色の選択: 共通カラーピッカー(CedColor)があればそれを使う。なければ標準の色入力
  X.colorPick = (value, anchor, title, onInput, onChange) => {
    if (global.CedColor) global.CedColor.open({ value, anchor, title: title || '色', onInput, onChange: onChange || onInput });
    else {
      const i = document.createElement('input');
      i.type = 'color';
      i.value = /^#[0-9a-f]{6}/i.test(value) ? value.slice(0, 7) : '#ff0000';
      i.oninput = () => onInput && onInput(i.value);
      i.onchange = () => (onChange || onInput) && (onChange || onInput)(i.value);
      i.click();
    }
  };
  // 色のスウォッチボタン(押すと色の選択)
  X.swatch = (value, title, onChange) => {
    const b = X.el('button', 'esx-sw');
    b.type = 'button';
    b.title = title || '色';
    b.setAttribute('aria-label', title || '色');
    const set = (v) => { b.style.background = v; b.dataset.v = v; };
    set(value);
    b.onclick = () => X.colorPick(b.dataset.v, b, title, (v) => { set(v); }, (v) => { set(v); onChange && onChange(v); });
    b.setValue = set;
    return b;
  };
  // 簡易メニュー(アンカー要素の下に出る)。items=[[label, fn, iconName?] | 'hr' | {h:'見出し'}]
  X.menu = (anchor, items, host) => {
    const root = host || X.host(), m = X.el('div', 'esx-menu');
    const close = () => { m.remove(); document.removeEventListener('pointerdown', out, true); };
    const out = (e) => { if (!m.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
    items.forEach((it) => {
      if (it === 'hr') { m.append(X.el('hr')); return; }
      if (it && it.h) { const h = X.el('div', 'mh'); h.textContent = it.h; m.append(h); return; }
      const b = X.el('button', '', (it[2] ? X.ic(it[2], 18) : '') + '<span></span>');
      b.type = 'button';
      b.lastChild.textContent = it[0];
      if (it[3]) b.disabled = true;
      b.onclick = () => { close(); it[1](); };
      m.append(b);
    });
    root.append(m);
    const rr = root.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
    const w = m.offsetWidth;
    m.style.left = Math.max(4, Math.min(ar.left - rr.left, rr.width - w - 4)) + 'px';
    m.style.top = Math.min(ar.bottom - rr.top + 2, Math.max(4, rr.height - m.offsetHeight - 4)) + 'px';
    setTimeout(() => document.addEventListener('pointerdown', out, true), 0);
    return close;
  };

  /* ============================ 5. ZIP(無圧縮) ============================ */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  X.crc32 = (u) => { let c = 0xffffffff; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  // files=[{name, data:Uint8Array|string}] → Blob(zip)。名前が重複したときは上書きせず番号を付ける。パスは / 区切り
  X.zipMake = (files) => {
    const te = new TextEncoder(), parts = [], cen = [], used = new Set();
    let off = 0;
    const d = new Date(), dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xffff, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xffff;
    for (const f of files) {
      let name = String(f.name).replace(/\\/g, '/').replace(/^\/+/, '');
      if (used.has(name)) { const m = name.match(/^(.*?)(\.[^./]*)?$/); let k = 2; while (used.has(m[1] + ' (' + k + ')' + (m[2] || ''))) k++; name = m[1] + ' (' + k + ')' + (m[2] || ''); }
      used.add(name);
      const nb = te.encode(name), data = typeof f.data === 'string' ? te.encode(f.data) : f.data, crc = X.crc32(data);
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, dt, true); lh.setUint16(12, dd, true);
      lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nb.length, true); lh.setUint16(28, 0, true);
      parts.push(lh.buffer, nb, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
      cen.push(ch.buffer, nb);
      off += 30 + nb.length + data.length;
    }
    let cs = 0;
    cen.forEach((c) => { cs += c.byteLength || c.length; });
    const en = new DataView(new ArrayBuffer(22));
    en.setUint32(0, 0x06054b50, true); en.setUint16(8, files.length, true); en.setUint16(10, files.length, true); en.setUint32(12, cs, true); en.setUint32(16, off, true);
    return new Blob([...parts, ...cen, en.buffer], { type: 'application/zip' });
  };

  /* ============================ 6. GIFエンコーダー ============================ */
  // frames=[{rgba:Uint8ClampedArray(w*h*4), delay:ms}] → Uint8Array(GIF89a)。透明はアルファ128未満。色は全フレーム共通の256色(中央値分割)
  X.gifEncode = (frames, w, h, opt) => {
    opt = opt || {};
    const hist = new Uint32Array(32768);
    let hasT = false;
    for (const f of frames) {
      const d = f.rgba;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) { hasT = true; continue; }
        hist[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)]++;
      }
    }
    const maxC = hasT ? 255 : 256;
    const bins = [];
    for (let k = 0; k < 32768; k++) if (hist[k]) bins.push(k);
    let boxes = [bins];
    const rng = (b) => {
      let r0 = 31, r1 = 0, g0 = 31, g1 = 0, b0 = 31, b1 = 0;
      for (const k of b) { const r = k >> 10, g = (k >> 5) & 31, bl = k & 31; if (r < r0) r0 = r; if (r > r1) r1 = r; if (g < g0) g0 = g; if (g > g1) g1 = g; if (bl < b0) b0 = bl; if (bl > b1) b1 = bl; }
      return [r1 - r0, g1 - g0, b1 - b0];
    };
    while (boxes.length < maxC) {
      let bi = -1, best = 0;
      boxes.forEach((b, i) => { if (b.length > 1) { const r = rng(b), m = Math.max(r[0], r[1], r[2]) + 1; const sc = m * 1000 + b.length; if (sc > best) { best = sc; bi = i; } } });
      if (bi < 0) break;
      const b = boxes[bi], r = rng(b), ax = r[0] >= r[1] && r[0] >= r[2] ? 0 : r[1] >= r[2] ? 1 : 2;
      const val = (k) => (ax === 0 ? k >> 10 : ax === 1 ? (k >> 5) & 31 : k & 31);
      b.sort((a, c) => val(a) - val(c));
      let tot = 0;
      b.forEach((k) => { tot += hist[k]; });
      let acc = 0, cut = 1;
      for (let i = 0; i < b.length - 1; i++) { acc += hist[b[i]]; cut = i + 1; if (acc >= tot / 2) break; }
      boxes.splice(bi, 1, b.slice(0, cut), b.slice(cut));
    }
    const pal = [], map = new Uint8Array(32768), off = hasT ? 1 : 0;
    if (hasT) pal.push(0, 0, 0);
    boxes.forEach((b, i) => {
      let r = 0, g = 0, bl = 0, n = 0;
      for (const k of b) { const c = hist[k]; r += (k >> 10) * c; g += ((k >> 5) & 31) * c; bl += (k & 31) * c; n += c; map[k] = i + off; }
      n = n || 1;
      pal.push(Math.min(255, Math.round((r / n) * 8 + 4)), Math.min(255, Math.round((g / n) * 8 + 4)), Math.min(255, Math.round((bl / n) * 8 + 4)));
    });
    let nb = 1;
    while ((1 << nb) < pal.length / 3) nb++;
    nb = Math.max(nb, 1);
    while (pal.length < (1 << nb) * 3) pal.push(0);
    const out = [];
    const w16 = (v) => out.push(v & 255, (v >> 8) & 255);
    out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);
    w16(w); w16(h);
    out.push(0x80 | (7 << 4) | (nb - 1), 0, 0);
    for (const v of pal) out.push(v);
    if (opt.loop !== false) out.push(0x21, 0xff, 11, 0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30, 3, 1, 0, 0, 0);
    const minCode = Math.max(2, nb);
    for (const f of frames) {
      out.push(0x21, 0xf9, 4, (hasT ? 2 << 2 | 1 : 1 << 2));
      w16(Math.max(2, Math.round((f.delay || 100) / 10)));
      out.push(hasT ? 0 : 0, 0);
      out.push(0x2c);
      w16(0); w16(0); w16(w); w16(h);
      out.push(0);
      const d = f.rgba, idx = new Uint8Array(w * h);
      for (let i = 0, p = 0; i < d.length; i += 4, p++) idx[p] = d[i + 3] < 128 ? 0 : map[((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3)];
      out.push(minCode);
      const clear = 1 << minCode, eoi = clear + 1, bytes = [];
      let codeSize = minCode + 1, next = eoi + 1, cur = 0, bits = 0;
      let dict = new Map();
      const emit = (c) => { cur |= c << bits; bits += codeSize; while (bits >= 8) { bytes.push(cur & 255); cur >>>= 8; bits -= 8; } };
      emit(clear);
      let prefix = idx[0];
      for (let i = 1; i < idx.length; i++) {
        const k = idx[i], key = prefix * 256 + k, v = dict.get(key);
        if (v !== undefined) { prefix = v; continue; }
        emit(prefix);
        if (next < 4096) { dict.set(key, next); if (next === 1 << codeSize && codeSize < 12) codeSize++; next++; }
        else { emit(clear); dict = new Map(); codeSize = minCode + 1; next = eoi + 1; }
        prefix = k;
      }
      emit(prefix); emit(eoi);
      if (bits > 0) bytes.push(cur & 255);
      for (let i = 0; i < bytes.length; i += 255) { const n = Math.min(255, bytes.length - i); out.push(n); for (let j = 0; j < n; j++) out.push(bytes[i + j]); }
      out.push(0);
    }
    out.push(0x3b);
    return new Uint8Array(out);
  };

  /* ============================ 7. ブラウザ内保存(IndexedDB) ============================ */
  // X.idb(dbName) → { get(key), set(key,val), del(key), keys() }。値は JSON 化できるもの(画像はデータURL)
  X.idb = (name) => {
    let dbp;
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      if (!global.indexedDB) return rej(new Error('このブラウザは保存機能(IndexedDB)に未対応です'));
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error || new Error('保存領域を開けませんでした'));
    }));
    const tx = (mode, fn) => open().then((db) => new Promise((res, rej) => {
      const t = db.transaction('kv', mode), s = t.objectStore('kv'), q = fn(s);
      t.oncomplete = () => res(q && q.result);
      t.onerror = () => rej(t.error || new Error('保存に失敗しました'));
      t.onabort = () => rej(t.error || new Error('保存に失敗しました(容量不足の可能性があります)'));
    }));
    return { get: (k) => tx('readonly', (s) => s.get(k)), set: (k, v) => tx('readwrite', (s) => s.put(v, k)), del: (k) => tx('readwrite', (s) => s.delete(k)), keys: () => tx('readonly', (s) => s.getAllKeys()) };
  };

  /* ============================ 8. エディターの登録 ============================ */
  // 切り替えボタン(PaintNav)とメニューバーのボタンを足し、開いている間はほかの画面へキー操作を漏らさない。animation.js 側は変更せず、外側から包む
  X.register = (o) => {
    // o = { key, label, title, icon(svg path), menuId, open(), close(), isOpen(), root(), onKey(e) }
    const N = global.PaintNav;
    try { if (typeof IC !== 'undefined') IC['nv_' + o.key] = o.icon; } catch (_) {}
    if (N && !N['_esx_' + o.key]) {
      N['_esx_' + o.key] = true;
      N.list.push([o.key, 'nv_' + o.key, o.label, o.title]);
      const orig = N.go;
      N.go = function (t) {
        if (t === o.key) {
          if (o.isOpen()) return;
          orig.call(N, 'costume'); // 開いているほかのエディターを閉じて、土台のコスチューム画面へ戻す
          return o.open();
        }
        if (o.isOpen()) o.close();
        return orig.apply(N, arguments);
      };
    }
    const M = document.querySelector('#mbar');
    if (M && !document.getElementById(o.menuId)) {
      const b = document.createElement('button');
      b.id = o.menuId; b.type = 'button'; b.className = 'mbtn';
      b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${o.icon}</svg><span>${X.esc(o.label)}</span>`;
      b.setAttribute('aria-label', o.title);
      b.title = o.title;
      b.onclick = () => (N ? N.go(o.key) : o.open());
      const prev = [...document.querySelectorAll('#three_open,#sprite_open,#map_open,#composer_open,#ae_open')].pop();
      if (prev) prev.after(b); else M.append(b);
    }
    // 開いていてもフォーカスが画面の外(body)にあるときは、ほかの画面のショートカットが動かないようにここで受ける
    document.addEventListener('keydown', (e) => {
      if (!o.isOpen()) return;
      const r = o.root();
      if (!r || r.contains(e.target)) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (o.onKey) o.onKey(e);
      e.stopPropagation();
    }, true);
  };
  // ルート要素の共通設定(キー・コピー・貼り付け・ドロップを内側で止める。フォーカス)
  X.isolate = (root, onKey) => {
    root.tabIndex = -1;
    for (const t of ['keydown', 'keyup', 'paste', 'copy', 'cut']) root.addEventListener(t, (e) => e.stopPropagation());
    root.addEventListener('keydown', (e) => {
      const t = e.target;
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !/^(checkbox|range|button)$/.test(t.type || '')) return; // 入力欄の中は入力欄に任せる
      onKey && onKey(e);
    });
    root.addEventListener('pointerdown', (e) => { if (!e.target.closest('input,select,textarea,button,[tabindex="0"]')) root.focus({ preventScroll: true }); });
    root.addEventListener('gesturestart', (e) => e.preventDefault());
    root.addEventListener('contextmenu', (e) => { if (e.target.closest('canvas')) e.preventDefault(); });
    for (const t of ['dragover', 'drop']) root.addEventListener(t, (e) => e.preventDefault());
  };

  /* ============================ 9. 既存エディターとの橋渡し(bridge) ============================ */
  // 既存ファイルは変更せず、公開されている窓口(PaintAE / CEIO)と、コスチュームエディターの読み取り専用の参照だけを使う。
  // どれかが無い・形が違うときは、使えないと正直に返す(例外で止めない)。
  X.bridge = {
    // コスチュームエディターのスプライト一覧: [{name, stage, costumes:[{name, w, h, res, kind('b'|'v'), canvas()}]}]。見つからなければ null
    costumes() {
      try {
        if (typeof SPS === 'undefined' || typeof spSave !== 'function' || typeof dc !== 'function') return null;
        spSave();
        return SPS.map((s) => ({
          name: s.stage ? 'ステージ' : s.n, stage: !!s.stage,
          costumes: (s.cs || []).map((c) => ({
            name: c.n, w: c.w, h: c.h, kind: c.k, res: c.res || 1, cx: c.cx, cy: c.cy,
            canvas() { const o = document.createElement('canvas'); o.width = Math.max(1, c.w); o.height = Math.max(1, c.h); dc(o.getContext('2d'), c); return o; },
          })),
        }));
      } catch (e) { return null; }
    },
    // 画像(PNG)を複数、コスチュームとしてコスチュームエディターへ渡す(コスチュームZIP経由。追加先はコスチュームエディター側のダイアログで選ぶ)
    async sendCostumes(items, spriteName) {
      // items=[{name, blob(PNG), w, h, res?}]
      if (!global.CEIO || typeof global.CEIO.czin !== 'function') throw new Error('コスチュームエディターに接続できませんでした');
      const files = [], costumes = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i], fn = 'costume_' + String(i + 1).padStart(3, '0') + '.png', res = it.res || 1;
        files.push({ name: fn, data: new Uint8Array(await it.blob.arrayBuffer()) });
        costumes.push({ id: 'c' + String(i + 1).padStart(3, '0'), index: i, name: it.name, file: fn, format: 'png', type: 'bitmap', width: it.w, height: it.h, rotationCenterX: it.cx != null ? it.cx : it.w / 2, rotationCenterY: it.cy != null ? it.cy : it.h / 2, bitmapResolution: res });
      }
      const man = { format: 'EditorS-costumes', version: 1, app: 'EditorS', exportedAt: new Date().toISOString(), sprite: { name: spriteName || 'スプライト', stage: false, currentCostume: 0 }, costumes };
      const zip = X.zipMake([{ name: 'manifest.json', data: JSON.stringify(man, null, 2) }, ...files]);
      const f = new File([zip], X.safeName(spriteName || 'costumes') + '_costumes.zip', { type: 'application/zip' });
      return global.CEIO.czin(f);
    },
    // 画像ファイルをアニメーションエディターの素材として渡す(渡したあとアニメーションエディターを開く)
    async sendToAE(files, openAfter) {
      if (!global.PaintAE || typeof global.PaintAE.importFiles !== 'function') throw new Error('アニメーションエディターに接続できませんでした');
      await global.PaintAE.importFiles(files);
      if (openAfter && global.PaintNav) global.PaintNav.go('ae');
    },
  };
  // 市松模様(コスチュームエディターと同じ描き方): 1マス=画像の4px分・画像に固定(拡大縮小しても絵とのバランスが変わらない)・白と薄いグレー。
  // g は (dpr 変換のみの)キャンバスの2Dコンテキスト、(x0,y0,w,h) は画面上の描画範囲、z は表示倍率。見えている範囲だけ描く。
  X.checker = (g, x0, y0, w, h, z) => {
    const t = g.getTransform(), s = t.a || 1, vw = g.canvas.width / s, vh = g.canvas.height / s, cs = 4 * z, snap = (v) => Math.round(v * s) / s;
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    g.fillStyle = '#ffffff'; g.fillRect(x0, y0, w, h);
    if (cs < 3) { g.fillStyle = '#f1f1f1'; g.fillRect(x0, y0, w, h); g.restore(); return; }
    g.fillStyle = '#e3e3e3';
    const i0 = Math.max(0, Math.floor(-x0 / cs)), i1 = Math.min(Math.ceil(w / cs) - 1, Math.floor((vw - x0) / cs)), j0 = Math.max(0, Math.floor(-y0 / cs)), j1 = Math.min(Math.ceil(h / cs) - 1, Math.floor((vh - y0) / cs));
    for (let j = j0; j <= j1; j++) {
      const ya = snap(y0 + j * cs), yb = snap(y0 + (j + 1) * cs); if (yb <= ya) continue;
      for (let i = i0 + ((i0 + j) & 1 ? 0 : 1); i <= i1; i += 2) { const xa = snap(x0 + i * cs), xb = snap(x0 + (i + 1) * cs); if (xb > xa) g.fillRect(xa, ya, xb - xa, yb - ya); }
    }
    g.restore();
  };
  // コスチュームエディターのコスチュームを選んでもらうダイアログ。選ばれたものを [{name, canvas}] で返す(キャンセルは null)
  X.pickCostumes = (title) => {
    const L = X.bridge.costumes();
    if (!L) { X.toast('コスチュームエディターに接続できませんでした', true); return Promise.resolve(null); }
    const body = X.el('div'), picked = new Set(), all = [];
    L.forEach((sp) => {
      if (!sp.costumes.length) return;
      const h = X.el('div', 'esx-h4'); h.style.cssText = 'display:flex;align-items:center;gap:8px;flex-wrap:wrap'; const hn = X.el('span'); hn.textContent = sp.name; h.append(hn);
      const sb = X.el('button', 'esx-b'); sb.type = 'button'; sb.style.cssText = 'height:auto;min-height:28px;padding:2px 10px;font-size:12px'; h.append(sb);
      body.append(h);
      const g = X.el('div', 'esx-row'), mine = [], btns = [];
      // スプライトのボタン: このスプライトのコスチュームを全部選ぶ(全部選んであるときは全部外す)
      const syncSp = () => { const n = mine.filter((it) => picked.has(it)).length; sb.textContent = n === mine.length ? '✓ このスプライトを全部外す' : 'このスプライトを全部選ぶ(' + mine.length + '個)'; sb.classList.toggle('on', n === mine.length); };
      sb.onclick = () => { const on = !mine.every((it) => picked.has(it)); mine.forEach((it, i) => { if (on) picked.add(it); else picked.delete(it); btns[i].classList.toggle('on', on); }); syncSp(); };
      sp.costumes.forEach((c) => {
        const b = X.el('button', 'esx-b'); b.type = 'button'; b.style.cssText = 'flex-direction:column;height:auto;padding:4px;min-width:84px;max-width:96px';
        const cv = document.createElement('canvas'); cv.width = 72; cv.height = 54; cv.className = 'esx-chk';
        const x = cv.getContext('2d'), src = c.canvas(), k = Math.min(72 / src.width, 54 / src.height, 1);
        x.imageSmoothingEnabled = false; x.drawImage(src, (72 - src.width * k) / 2, (54 - src.height * k) / 2, src.width * k, src.height * k);
        const t = X.el('span'); t.textContent = c.name; t.style.cssText = 'font-size:11px;max-width:84px;overflow:hidden;text-overflow:ellipsis';
        b.append(cv, t); b.title = sp.name + ' / ' + c.name + '(' + c.w + '×' + c.h + ')';
        const it = { name: c.name, c };
        all.push(it); mine.push(it); btns.push(b);
        b.onclick = () => { if (picked.has(it)) { picked.delete(it); b.classList.remove('on'); } else { picked.add(it); b.classList.add('on'); } syncSp(); };
        g.append(b);
      });
      syncSp(); body.append(g);
    });
    if (!all.length) { X.toast('コスチュームエディターに、取り込めるコスチュームがありません', true); return Promise.resolve(null); }
    const note = X.el('div', 'esx-note'); note.textContent = 'タップで選びます(複数選べます)。スプライト名の横のボタンで、そのスプライトのコスチュームをまとめて選べます。'; body.prepend(note);
    return X.dlg({ title: title || 'コスチュームを選ぶ', body, wide: true, buttons: [{ t: 'キャンセル', v: null }, { t: '取り込む', v: 'ok', pri: 1 }], esc: null }).then((v) => {
      if (v !== 'ok') return null;
      if (!picked.size) { X.toast('コスチュームを選んでください(タップで選択)', true); return null; }
      return all.filter((it) => picked.has(it)).map((it) => ({ name: it.name, canvas: it.c.canvas() }));
    });
  };
  global.EsX = X;
})(window);
