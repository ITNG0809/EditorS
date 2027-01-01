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

  /* 見本サイトに機能を当てはめて表示する。iframe は sandbox なのでスクリプトは動かない */
  const pic = (c, t) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="360" height="160"><rect width="360" height="160" fill="' + c + '"/><circle cx="280" cy="50" r="24" fill="#fff8"/><path d="M0 160L110 60l70 60 50-35 130 75z" fill="#0003"/><text x="16" y="32" font-size="20" fill="#fff" font-family="sans-serif">' + t + '</text></svg>');
  /* 見本サイトは架空のもの。よくあるサイトの配置だけを参考にし、名前・ロゴは使わない。どれにも #banner と .ad がある */
  const img = (c, t) => `<img src="${pic(c, t)}" alt="">`;
  const each = (list, f) => list.map(f).join('');
  const NOTE = '<div id="banner">お知らせ欄 (#banner)</div>', AD = '<div class="ad">広告 (.ad)</div>';
  const SITES = {
    ニュース: ['header{background:#1f4e79;color:#fff}nav{background:#dbe7f3}', () => `<header>見本ニュース</header><nav>ホーム　天気　スポーツ　お店</nav>${NOTE}<main><article><h1>公園の花が見ごろです</h1>${img('#3a9a6a', '記事の画像')}<p>町の公園で花が咲き始めました。週末は多くの人でにぎわいそうです。</p></article><aside>${AD}<h3>人気の記事</h3><p>新しいお店が開店</p>${img('#c06a3a', '写真')}</aside></main>`],
    検索: ['header{border-bottom:1px solid #ddd}.q{flex:1;max-width:440px;border:1px solid #ccc;border-radius:24px;padding:8px 18px;font-size:15px}h3{margin:0;color:#1a4fc4;font-weight:400;font-size:19px}small{color:#27702f}', () => `<header><b>さがすん</b><div class="q">ねこ 飼い方</div></header><nav>すべて　画像　動画　地図　ニュース</nav>${NOTE}<main><article>${AD}${each(['はじめてのねこの飼い方', 'ねこが喜ぶ部屋づくり', '子ねこの食事の基本'], t => `<p><small>example.com</small><h3>${t}</h3>毎日の世話や気をつけたいことを、わかりやすくまとめたページです。</p>`)}</article><aside>${img('#7a6ab0', 'ねこ')}<p>ねこは小型の動物です。</p></aside></main>`],
    動画: ['body{background:#111;color:#eee}nav{background:#222}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;flex:1}.g p{margin:4px 0}small{color:#aaa}', () => `<header><b>▶ みるみる動画</b></header><nav>すべて　音楽　ゲーム　料理　ライブ</nav>${NOTE}<main><div class="g">${each([['#a8434f', '料理'], ['#3566a8', 'ゲーム'], ['#3a8a5a', '旅行'], ['#8a5aa8', '音楽'], ['#a87a35', '工作']], ([c, t]) => `<div>${img(c, t)}<p>${t}の動画を作ってみた</p><small>見本チャンネル・1.2万回</small></div>`)}${AD}</div></main>`],
    通販: ['header{background:#263445;color:#fff}nav{background:#3b4d63;color:#fff}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;flex:1}.c{border:1px solid #ddd;border-radius:8px;padding:8px}.c b{color:#b12704;font-size:18px}aside{order:-1;width:140px}', () => `<header>みほん市場　<small>🛒 カート (0)</small></header><nav>本　家電　服　食品　おもちゃ</nav>${NOTE}<main><aside>絞り込み<p>価格<br>評価<br>在庫あり</p>${AD}</aside><div class="g">${each([['#5a7a9a', 'マグカップ', '980'], ['#9a6a5a', 'かばん', '3,480'], ['#6a8a5a', '観葉植物', '1,280'], ['#8a6a9a', 'ヘッドホン', '5,980'], ['#4a8a8a', 'ノート', '220'], ['#a08a40', 'ランプ', '2,750']], ([c, t, y]) => `<div class="c">${img(c, t)}<p>${t}</p><b>¥${y}</b></div>`)}</div></main>`],
    SNS: ['body{background:#f0f2f5}header{background:#fff;border-bottom:1px solid #ddd}article{max-width:440px}.c{background:#fff;border:1px solid #ddd;border-radius:12px;padding:12px;margin-bottom:12px}.side{width:140px;line-height:2.4}', () => `<header><b>つぶやき広場</b></header>${NOTE}<main><div class="side">ホーム<br>検索<br>通知<br>メッセージ</div><article>${each([['みどり', '今日は公園を散歩しました。', '#3a9a6a'], ['そら', '夕焼けがきれいだった！', '#c06a3a']], ([n, t, c]) => `<div class="c"><b>${n}</b><p>${t}</p>${img(c, '投稿の写真')}<p>♡ 12　返信 3</p></div>`)}</article><aside>${AD}<p>話題: 公園、お弁当</p></aside></main>`],
    事典: ['body{font-family:serif}header{border-bottom:1px solid #a2a9b1}h1{font-weight:400;border-bottom:1px solid #a2a9b1}a{color:#2458b3}.side{width:130px;font-size:13px;line-height:2}aside{border:1px solid #a2a9b1;background:#f8f9fa;padding:8px;align-self:flex-start}', () => `<header>みんなの見本事典</header>${NOTE}<main><div class="side"><a>メインページ</a><br><a>最近の更新</a><br><a>おまかせ表示</a>${AD}</div><article><h1>公園</h1><p><b>公園</b>は、人々が休んだり遊んだりするための<a>広場</a>である。多くの公園には<a>樹木</a>や<a>遊具</a>がある。</p><h2>概要</h2><p>町の中の小さなものから、自然を保護する広いものまで、さまざまな種類がある。</p></article><aside>${img('#4a8a6a', '公園')}<p>町の公園の例</p></aside></main>`]
  };
  let site = 'ニュース';
  const BASE = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><style>body{margin:0;font:15px sans-serif;background:#fff;color:#222}header{display:flex;gap:18px;align-items:center;padding:14px 24px;font-size:21px}nav{padding:8px 24px}main{display:flex;gap:20px;padding:16px 24px}article{flex:1}aside{width:180px}img{max-width:100%}#banner,.ad{background:#ffe08a;color:#222;padding:12px;text-align:center}`;
  const SAMPLE = () => BASE + SITES[site][0] + '</style>' + SITES[site][1]();
  function preview() {
    const doc = new DOMParser().parseFromString(SAMPLE(), 'text/html'), b = doc.body;
    const add = (tag, text, style) => { const e = doc.createElement(tag); e.textContent = text; e.style.cssText = style; b.append(e); return e; };
    const data = i => images()[find(i.v.img)]?.data;
    const walk = doc.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) for (const i of of('replace')) if (i.v.from) n.nodeValue = n.nodeValue.split(i.v.from).join(i.v.to);
    for (const i of of('bgimg')) if (data(i)) b.style.setProperty('background-image', 'url("' + data(i) + '")', 'important');
    for (const i of of('swap')) if (data(i)) b.querySelectorAll('img').forEach(m => m.setAttribute('src', data(i)));
    for (const i of of('image')) if (data(i)) add('img', '', 'position:fixed;z-index:9;height:auto;max-width:none;width:' + (Number(i.v.width) || 160) + 'px;' + (POS[i.v.pos] || POS['右下'])).setAttribute('src', data(i));
    for (const i of of('banner')) if (i.v.msg) add('div', i.v.msg + '  ×', 'position:fixed;left:0;right:0;top:0;z-index:10;padding:10px;background:#855cd6;color:#fff;font:16px sans-serif;text-align:center');
    if (of('top').length) add('button', '↑', 'position:fixed;right:16px;bottom:16px;z-index:10;width:48px;height:48px;border:0;border-radius:50%;background:#855cd6;color:#fff;font-size:22px');
    const s = doc.createElement('style'); s.textContent = css(); doc.head.append(s);
    $.frame.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
    $.note.textContent = of('js').length ? '見本サイトのプレビューです。「JavaScriptを書く」の動きは、安全のためここでは実行しません。' : '見本サイトのプレビューです。実際のサイトでは見え方が変わります。';
  }

  function changed() {
    preview();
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
    $.frame = el('iframe', { title: '見本サイトのプレビュー', tabIndex: -1 });
    $.frame.setAttribute('sandbox', '');
    $.frame.style.cssText = 'position:absolute;left:0;top:0;width:800px;height:560px;border:0;background:#fff;transform-origin:0 0';
    const view = el('div', {}, $.frame);
    view.style.cssText = 'position:relative;overflow:hidden;flex-shrink:0;width:100%;aspect-ratio:800/560;border:1px solid #9bbbb5;border-radius:8px';
    new ResizeObserver(() => { $.frame.style.transform = 'scale(' + view.clientWidth / 800 + ')'; }).observe(view);
    $.note = el('p');
    $.note.style.margin = '0';
    const tabs = el('div', { className: 'row' }, ...Object.keys(SITES).map(n => btn(n, () => { site = n; mark(); preview(); })));
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', '見本サイトの種類');
    const mark = () => [...tabs.children].forEach(b => {
      const on = b.textContent == site;
      b.setAttribute('aria-pressed', on);
      b.style.cssText = on ? 'background:#14302c;color:#fff;font-weight:700' : '';
    });
    mark();
    main = el('main', { hidden: true }, $.meta, $.form, el('section', {}, tabs, view, $.note,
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
