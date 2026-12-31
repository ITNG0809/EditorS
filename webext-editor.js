/* ブラウザ拡張機能(Manifest V3)を、フォームから作る画面。拡張機能エディター(ext-editor.js)の中に表示する。
 * 出力は zip。content.js の先頭に設計データ(ESWEB コメント)が入るので、保存した zip を開き直せます。 */
(function (G) {
  'use strict';
  const KEY = 'es_webextmaker';
  const KINDS = {
    hide: ['要素を隠す', [['sel', '隠す場所(CSSセレクタ 例: .ad, #banner)']]],
    color: ['ページの色を変える', [['bg', '背景の色', 'color', '#fff7e0'], ['fg', '文字の色', 'color', '#222222']]],
    replace: ['文字を置き換える', [['from', '探す文字'], ['to', '置き換える文字']]],
    banner: ['メッセージを表示する', [['msg', '表示する文']]],
    top: ['「上へ戻る」ボタンを付ける', []],
    image: ['画像を表示する', [['img', '画像', 'image'], ['pos', '場所', 'select', '右下', ['右下', '左下', '右上', '左上', '中央']], ['width', '横幅(px)', 'number', '160']]],
    bgimg: ['背景を画像にする', [['img', '画像', 'image']]],
    swap: ['ページの画像を置き換える', [['img', '画像', 'image']]],
    css: ['CSSを書く', [['code', 'CSS', 'area']]],
    js: ['JavaScriptを書く', [['code', 'JavaScript', 'area']]]
  };
  const make = k => ({ k, v: Object.fromEntries(KINDS[k][1].map(f => [f[0], f[3] || ''])) });
  const fresh = () => ({ name: 'マイ拡張機能', version: '1.0', desc: '', site: '', items: [] });
  const valid = d => d && typeof d.name == 'string' && typeof d.site == 'string' && Array.isArray(d.items) && d.items.every(i => i && KINDS[i.k] && i.v);
  let D = fresh(), main, $;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (valid(s)) D = s; } catch (_) {}

  /* 対象サイトの入力(URLでもドメインでもよい)を、マッチパターンにする。空欄は全サイト。使えない入力は null */
  function match() {
    const t = D.site.trim();
    if (!t) return '<all_urls>';
    try {
      const h = new URL(/^[a-z]+:\/\//i.test(t) ? t : 'http://' + t).hostname;
      if (!/^[a-z0-9.-]+$/i.test(h)) return null;
      return '*://' + (h.includes('.') && !/^[\d.]+$/.test(h) ? '*.' : '') + h + '/*';
    } catch (_) { return null; }
  }
  const of = k => D.items.filter(i => i.k == k);
  const images = () => D.images || [];
  const find = name => images().findIndex(m => m.name == name);
  const path = x => 'images/' + x + '.' + (images()[x].data.startsWith('data:image/gif') ? 'gif' : 'png');
  const bytes = data => Uint8Array.from(atob(data.split(',')[1]), c => c.charCodeAt(0));
  const POS = { 右下: 'right:12px;bottom:12px', 左下: 'left:12px;bottom:12px', 右上: 'right:12px;top:12px', 左上: 'left:12px;top:12px', 中央: 'left:50%;top:50%;transform:translate(-50%,-50%)' };
  const css = () => [
    ...of('hide').filter(i => i.v.sel.trim()).map(i => i.v.sel.trim() + ' { display: none !important; }'),
    ...of('color').map(i => 'html, body { background: ' + i.v.bg + ' !important; color: ' + i.v.fg + ' !important; }'),
    ...of('css').map(i => i.v.code)
  ].join('\n') + '\n';

  function script() {
    const q = JSON.stringify, out = [];
    const rep = of('replace').filter(i => i.v.from).map(i => [i.v.from, i.v.to]);
    if (rep.length) out.push(`  const pairs = ${q(rep)};
  function swap(node) {
    if (node.nodeType === 3) {
      const p = node.parentElement;
      if (!p || p.isContentEditable || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName)) return;
      let t = node.nodeValue;
      for (const [from, to] of pairs) t = t.split(from).join(to);
      if (t !== node.nodeValue) node.nodeValue = t;
    } else {
      node.childNodes.forEach(swap);
    }
  }
  swap(document.body);
  // あとから追加された部分も置き換える
  new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(swap)))
    .observe(document.body, { childList: true, subtree: true });`);
    for (const i of of('banner')) if (i.v.msg) out.push(`  {
    const bar = document.createElement('div');
    bar.textContent = ${q(i.v.msg)} + '  ×';
    bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147483647;padding:10px;background:#855cd6;color:#fff;font:16px sans-serif;text-align:center;cursor:pointer';
    bar.onclick = () => bar.remove();
    document.body.append(bar);
  }`);
    if (of('top').length) out.push(`  {
    const b = document.createElement('button');
    b.textContent = '↑';
    b.title = '上へ戻る';
    b.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:48px;height:48px;border:0;border-radius:50%;background:#855cd6;color:#fff;font-size:22px;cursor:pointer';
    b.onclick = () => scrollTo({ top: 0, behavior: 'smooth' });
    document.body.append(b);
  }`);
    const src = i => 'chrome.runtime.getURL(' + q(path(find(i.v.img))) + ')';
    for (const i of of('bgimg')) if (find(i.v.img) >= 0) out.push(`  document.body.style.setProperty('background-image', 'url("' + ${src(i)} + '")', 'important');`);
    for (const i of of('swap')) if (find(i.v.img) >= 0) out.push(`  {
    const url = ${src(i)};
    const swap = node => {
      if (node.nodeType !== 1) return;
      for (const img of [node, ...node.querySelectorAll('img')]) {
        if (img.tagName !== 'IMG' || img.dataset.myExtension) continue;
        if (img.parentElement && img.parentElement.tagName === 'PICTURE') img.parentElement.querySelectorAll('source').forEach(s => s.remove());
        img.removeAttribute('srcset');
        img.src = url;
      }
    };
    swap(document.body);
    new MutationObserver(list => list.forEach(m => m.addedNodes.forEach(swap)))
      .observe(document.body, { childList: true, subtree: true });
  }`);
    for (const i of of('image')) if (find(i.v.img) >= 0) out.push(`  {
    const img = document.createElement('img');
    img.dataset.myExtension = '1'; // 「画像を置き換える」の対象にしない
    img.src = ${src(i)};
    img.style.cssText = ${q('position:fixed;z-index:2147483646;pointer-events:none;height:auto;width:' + (Number(i.v.width) || 160) + 'px;' + (POS[i.v.pos] || POS['右下']))};
    document.body.append(img);
  }`);
    for (const i of of('js')) out.push('  try {\n' + i.v.code + '\n  } catch (e) {\n    console.error(e);\n  }');
    return '/*ESWEB:' + q(D).replace(/\*\//g, '*\\/') + '*/\n(() => {\n  \'use strict\';\n' + out.join('\n') + '\n})();\n';
  }
  const manifest = () => {
    const matches = [match() || '<all_urls>'];
    return JSON.stringify({
      manifest_version: 3, name: D.name.trim(), version: D.version.trim(), description: D.desc,
      icons: D.icon ? { 128: 'icon.png' } : undefined,
      content_scripts: [{ matches, js: ['content.js'], css: ['content.css'], run_at: 'document_idle' }],
      web_accessible_resources: images().length ? [{ resources: ['images/*'], matches }] : undefined
    }, null, 2) + '\n';
  };

  function problems() {
    const out = [], n = D.name.trim();
    if (!n) out.push('名前を入力してください');
    if (n.length > 75) out.push('名前は75文字以内にしてください');
    if (D.desc.length > 132) out.push('説明は132文字以内にしてください');
    const parts = D.version.trim().split('.');
    if (parts.length > 4 || !parts.every(p => /^(0|[1-9]\d{0,4})$/.test(p) && +p <= 65535)) out.push('バージョンは 1.0 のような数字にしてください');
    if (match() === null) out.push('対象サイトは example.com のように入力してください');
    if (!D.items.length) out.push('機能を1つ以上追加してください');
    D.items.forEach((i, x) => {
      const at = (x + 1) + '番目の機能: ';
      if (i.k == 'hide') {
        try { if (/[{}]/.test(i.v.sel)) throw 0; document.querySelector(i.v.sel); } catch (_) { out.push(at + 'CSSセレクタが正しくありません'); }
      }
      if (i.k == 'replace' && !i.v.from) out.push(at + '探す文字を入力してください');
      if (KINDS[i.k][1].some(f => f[2] == 'image') && find(i.v.img) < 0) out.push(at + '画像を追加して選んでください');
      if (i.k == 'banner' && !i.v.msg) out.push(at + '表示する文を入力してください');
      if (i.k == 'js') try { new Function(i.v.code); } catch (e) { out.push(at + 'コードの文法エラー: ' + e.message); }
    });
    return out;
  }

  /* 無圧縮の zip を作る(名前は半角のみ、中身は UTF-8) */
  function zip(files) {
    const enc = new TextEncoder(), parts = [], dir = [];
    const crc = d => { let c = -1; for (const x of d) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
    const rec = list => {
      const v = new DataView(new ArrayBuffer(list.reduce((s, x) => s + x[0], 0)));
      let o = 0;
      for (const [n, x] of list) { n == 2 ? v.setUint16(o, x, true) : v.setUint32(o, x, true); o += n; }
      return new Uint8Array(v.buffer);
    };
    let off = 0;
    for (const [name, text] of Object.entries(files)) {
      const n = enc.encode(name), d = typeof text == 'string' ? enc.encode(text) : text;
      // 版, フラグ, 無圧縮, 時刻, 日付(1980-01-01), CRC, サイズ×2, 名前長, 追加長
      const com = [[2, 20], [2, 0], [2, 0], [2, 0], [2, 33], [4, crc(d)], [4, d.length], [4, d.length], [2, n.length], [2, 0]];
      const local = rec([[4, 0x04034b50], ...com]);
      parts.push(local, n, d);
      dir.push(rec([[4, 0x02014b50], [2, 20], ...com, [2, 0], [2, 0], [2, 0], [4, 0], [4, off]]), n);
      off += local.length + n.length + d.length;
    }
    const size = dir.reduce((s, x) => s + x.length, 0), count = dir.length / 2;
    return new Blob([...parts, ...dir, rec([[4, 0x06054b50], [2, 0], [2, 0], [2, count], [2, count], [4, size], [4, off], [2, 0]])], { type: 'application/zip' });
  }
  const files = () => Object.assign({ 'manifest.json': manifest(), 'content.js': script(), 'content.css': css() },
    D.icon ? { 'icon.png': bytes(D.icon) } : {}, ...images().map((m, x) => ({ [path(x)]: bytes(m.data) })));

  function el(tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
  }
  const btn = (t, f) => el('button', { type: 'button', textContent: t, onclick: f });
  const field = (label, node) => el('label', {}, el('span', { textContent: label }), node);
  const bind = (obj, key, type, ph, options) => {
    if (type == 'image' || type == 'select') {
      const list = type == 'image' ? ['', ...images().map(m => m.name)] : options;
      const s = el('select', {}, ...list.map(x => el('option', { value: x, textContent: x || '選ぶ' })));
      s.value = obj[key]; s.onchange = () => { obj[key] = s.value; changed(); };
      return s;
    }
    const i = type == 'area' ? el('textarea', { rows: 6, spellcheck: false }) : el('input', { type: type || 'text', spellcheck: false, placeholder: ph || '' });
    i.value = obj[key];
    i.oninput = () => { obj[key] = i.value; changed(); };
    return i;
  };
  const ask = async m => typeof uiConfirm == 'function' ? uiConfirm(m) : confirm(m);
  const say = (t, bad) => { $.msg.textContent = t; $.msg.className = 'msg' + (bad ? ' bad' : ''); };

  function changed() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (_) { say('自動保存できませんでした。「zipを保存」で残してください', 1); }
    $.out.value = G.ExtImages.shorten(Object.entries(files()).map(([n, t]) => '───── ' + n + ' ─────\n' + (typeof t == 'string' ? t : '(画像ファイル)')).join('\n'));
    const p = problems();
    say(p.join('\n') || '文法チェックOK', p.length);
  }
  function render() {
    $.meta.replaceChildren(
      field('拡張機能の名前', bind(D, 'name')),
      field('バージョン', bind(D, 'version')),
      field('説明', bind(D, 'desc')),
      field('対象サイト(空欄なら全サイト)', bind(D, 'site', 'text', '例: example.com')),
      G.ExtImages.panel(D, 1024, render, t => say(t, 1)));
    const add = el('select', { ariaLabel: '機能を追加' }, el('option', { value: '', textContent: '＋ 機能を追加' }),
      ...Object.entries(KINDS).map(([k, v]) => el('option', { value: k, textContent: v[0] })));
    add.onchange = () => { if (add.value) { D.items.push(make(add.value)); render(); } };
    $.form.replaceChildren(...D.items.map((i, x) => el('div', { className: 'node st' },
      el('div', { className: 'row' }, el('b', { textContent: KINDS[i.k][0] }),
        btn('↑', () => { if (x) { D.items.splice(x - 1, 0, D.items.splice(x, 1)[0]); render(); } }),
        btn('×', async () => { if (await ask('この機能を削除しますか?')) { D.items.splice(x, 1); render(); } })),
      ...KINDS[i.k][1].map(f => field(f[1], bind(i.v, f[0], f[2], '', f[4]))))), add);
    changed();
  }
  function save() {
    const p = problems();
    if (p.length) return say(p.join('\n'), 1); // エラーがあるとブラウザが読み込めないので保存しない
    const a = el('a', { href: URL.createObjectURL(zip(files())), download: (D.name.trim().replace(/[\\/:*?"<>|]/g, '_') || 'extension') + '.zip' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  async function openFile(file) {
    try {
      const m = (await file.text()).match(/\/\*ESWEB:([\s\S]*?)\*\//), d = m && JSON.parse(m[1]);
      if (!valid(d)) throw Error('このエディターで保存した zip か content.js だけ開けます');
      if (!await ask('今の内容を、開くファイルの内容に置き換えますか?')) return;
      D = d; render();
    } catch (e) { say('開けませんでした: ' + e.message, 1); }
  }

  function mount(root) {
    if (main) return main;
    $ = { meta: el('section'), form: el('section'), out: el('textarea', { readOnly: true, rows: 18, ariaLabel: '生成されたファイル' }), msg: el('p') };
    const file = el('input', { type: 'file', accept: '.zip,.js', hidden: true });
    file.onchange = () => { const f = file.files[0]; file.value = ''; if (f) openFile(f); };
    main = el('main', { hidden: true }, $.meta, $.form, el('section', {},
      el('div', { className: 'row' }, btn('zipを保存', save), btn('zipを開く', () => file.click()),
        btn('新規作成', async () => { if (await ask('今の内容を消して新しく作りますか?(残す場合は先に zip を保存)')) { D = fresh(); render(); } })),
      $.msg,
      el('p', { textContent: '使い方(PCの Chrome / Edge): zipを展開 → 拡張機能の管理画面(chrome://extensions)で「デベロッパーモード」をON →「パッケージ化されていない拡張機能を読み込む」で展開したフォルダを選ぶ。' }),
      $.out, file));
    root.append(main);
    render();
    return main;
  }
  G.WebExt = { mount, files, zip };
})(window);
