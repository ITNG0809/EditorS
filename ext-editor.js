/* 拡張機能エディター: Scratch(TurboWarp形式)の拡張機能を、フォームと処理コードから作る画面。
 * 保存した .js には設計データ(ESEXT コメント)が入るので、このエディターで開き直せます。
 * 連携: window.SCN.H.extensions(プログラミングエディター)/ PaintNav。 */
(function (G) {
  'use strict';
  const KEY = 'es_extmaker';
  const TYPES = { COMMAND: '命令', REPORTER: '値', BOOLEAN: '真偽', HAT: 'ハット(〜のとき)' };
  const ARGS = { STRING: '文字', NUMBER: '数値', ANGLE: '角度', COLOR: '色', BOOLEAN: '真偽', MENU: 'メニュー' };
  const newBlock = n => ({ op: 'block' + n, type: 'COMMAND', text: '[TEXT] をコンソールに出す', args: { TEXT: { type: 'STRING', def: 'こんにちは' } }, mode: 'blocks', body: '', steps: [{ k: 'log', v: { V: { k: 'arg', v: { A: 'TEXT' } } }, c: [] }] });
  const fresh = () => ({ id: 'myext', name: 'マイ拡張', color: '#0f9d8a', blocks: [newBlock(1)] });
  const valid = d => d && typeof d.id == 'string' && Array.isArray(d.blocks) && d.blocks.every(b => b && typeof b.text == 'string' && b.args);
  let D = fresh(), cur = 0, open = false, root, $;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (valid(s)) D = s; } catch (_) {}

  /* ---------- 画像(ブラウザ拡張の画面と共通)。大きい画像は縮小して PNG に、GIF は動きを残すためそのまま ---------- */
  const url = f => new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ng(Error('読み込めません')); r.readAsDataURL(f); });
  async function readImage(file, max, square) {
    if (file.type == 'image/gif' && !square) {
      if (file.size > 1024 * 1024) throw Error('GIFは1MB以下にしてください');
      return url(file);
    }
    const i = new Image(); i.src = await url(file); await i.decode();
    const w = i.naturalWidth || max, h = i.naturalHeight || max, k = square ? max / Math.max(w, h) : Math.min(1, max / Math.max(w, h));
    const c = el('canvas', { width: square ? max : Math.max(1, Math.round(w * k)), height: square ? max : Math.max(1, Math.round(h * k)) });
    c.getContext('2d').drawImage(i, (c.width - w * k) / 2, (c.height - h * k) / 2, w * k, h * k);
    return c.toDataURL('image/png');
  }
  function imagePanel(data, max, redraw, fail) {
    const pick = (label, multiple, f) => {
      const i = el('input', { type: 'file', accept: 'image/*', multiple, hidden: true });
      i.onchange = async () => {
        const list = [...i.files]; i.value = '';
        try { for (const x of list) await f(x); redraw(); } catch (e) { redraw(); fail('画像を追加できませんでした: ' + e.message); }
      };
      return el('span', {}, btn(label, () => i.click()), i);
    };
    const thumb = src => el('img', { src, alt: '', className: 'thumb' });
    return el('div', { className: 'images' },
      el('b', { textContent: '画像' }),
      ...(data.images || []).map((m, x) => el('div', { className: 'row' }, thumb(m.data), el('span', { textContent: m.name }),
        btn('×', () => { data.images.splice(x, 1); redraw(); }))),
      pick('画像を追加', true, async f => {
        const d = await readImage(f, max), list = data.images ||= [], base = f.name.replace(/\.[^.]*$/, '') || '画像';
        let name = base, n = 2;
        while (list.some(m => m.name == name)) name = base + n++;
        list.push({ name, data: d });
      }),
      el('b', { textContent: 'アイコン' }),
      el('div', { className: 'row' }, ...(data.icon ? [thumb(data.icon), btn('アイコンを外す', () => { delete data.icon; redraw(); })] : []),
        pick('アイコンを選ぶ', false, async f => { data.icon = await readImage(f, 128, true); })));
  }
  const shorten = t => t.replace(/(data:image\/[\w+.-]+;base64,[A-Za-z0-9+\/=]{24})[A-Za-z0-9+\/=]{20,}/g, '$1…(省略)');
  const names = t => [...new Set([...t.matchAll(/\[([A-Za-z0-9_]+)\]/g)].map(m => m[1]))];
  const argOf = (b, n) => b.args[n] || (b.args[n] = { type: 'STRING', def: '' });
  /* ---------- 処理ブロック。'{名前}'=値の入る欄、'{名前:a|b}'=選択肢、'{名前:@}'=このブロックの入力 ---------- */
  const NUM = x => 'Scratch.Cast.toNumber(' + x + ')', S = x => 'Scratch.Cast.toString(' + x + ')', T = x => 'Scratch.Cast.toBoolean(' + x + ')';
  const LIMIT = 100000; // 固まらないための、くり返しの上限
  const OPS = {}, def = (k, group, label, js, stmt, kids) => OPS[k] = { group, label, js, stmt, kids: kids || 0 };
  def('if', '制御', 'もし {C} なら', (v, c) => 'if (' + T(v.C) + ') {\n' + c[0] + '}', 1, 1);
  def('ifelse', '制御', 'もし {C} なら / でなければ', (v, c) => 'if (' + T(v.C) + ') {\n' + c[0] + '} else {\n' + c[1] + '}', 1, 2);
  def('repeat', '制御', '{N} 回くり返す', (v, c) => 'for (let i = 0, n = Math.min(' + NUM(v.N) + ', ' + LIMIT + '); i < n; i++) {\n' + c[0] + '}', 1, 1);
  def('while', '制御', '{C} の間くり返す', (v, c) => 'for (let g = 0; g < ' + LIMIT + ' && ' + T(v.C) + '; g++) {\n' + c[0] + '}', 1, 1);
  def('wait', '制御', '{S} 秒待つ', v => 'await new Promise(r => setTimeout(r, ' + NUM(v.S) + ' * 1000));', 1);
  def('return', '制御', '{V} を返す', v => 'return ' + v.V + ';', 1);
  def('stop', '制御', 'このブロックの処理を終える', () => 'return;', 1);
  def('log', '制御', '{V} をコンソールに出す', v => 'console.log(' + v.V + ');', 1);
  def('set', '変数', '変数 {K} を {V} にする', v => 'this.vars[' + v.K + '] = ' + v.V + ';', 1);
  def('change', '変数', '変数 {K} を {V} ずつ変える', v => 'this.vars[' + v.K + '] = ' + NUM('this.vars[' + v.K + ']') + ' + ' + NUM(v.V) + ';', 1);
  def('push', 'リスト', 'リスト {K} に {V} を追加', v => '(this.lists[' + v.K + '] ||= []).push(' + v.V + ');', 1);
  def('clear', 'リスト', 'リスト {K} を空にする', v => 'this.lists[' + v.K + '] = [];', 1);
  def('goto', 'スプライト', 'x {X} y {Y} へ行く', v => 'util.target.setXY(' + NUM(v.X) + ', ' + NUM(v.Y) + ');', 1);
  def('turn', 'スプライト', '向きを {D} にする', v => 'util.target.setDirection(' + NUM(v.D) + ');', 1);
  def('size', 'スプライト', '大きさを {S} にする', v => 'util.target.setSize(' + NUM(v.S) + ');', 1);
  def('show', 'スプライト', '表示を {M:表示する|隠す}', v => 'util.target.setVisible(' + (v.M == '表示する') + ');', 1);
  def('image', '画像', '見た目を画像 {I:@img} にする', v => 'await this.setImage(util, ' + JSON.stringify(v.I) + ');', 1);
  def('imagereset', '画像', '見た目を元のコスチュームに戻す', () => 'util.target.setCostume(util.target.currentCostume);', 1);
  def('imageurl', '画像', '画像 {I:@img} のデータURL', v => '(this.images[' + JSON.stringify(v.I) + '] ?? "")');
  def('arg', '値', '入力 {A:@}', v => 'args[' + JSON.stringify(v.A || '') + ']');
  def('var', '値', '変数 {K}', v => '(this.vars[' + v.K + '] ?? 0)');
  def('item', '値', 'リスト {K} の {I} 番目', v => '((this.lists[' + v.K + '] || [])[' + NUM(v.I) + ' - 1] ?? "")');
  def('len', '値', 'リスト {K} の長さ', v => '(this.lists[' + v.K + '] || []).length');
  def('math', '演算', '{A} {O:+|-|*|/|%} {B}', v => '(' + NUM(v.A) + ' ' + (['+', '-', '*', '/', '%'].includes(v.O) ? v.O : '+') + ' ' + NUM(v.B) + ')');
  def('cmp', '演算', '{A} {O:=|>|<} {B}', v => '(Scratch.Cast.compare(' + v.A + ', ' + v.B + ') ' + (v.O == '>' ? '>' : v.O == '<' ? '<' : '===') + ' 0)');
  def('logic', '演算', '{A} {O:かつ|または} {B}', v => '(' + T(v.A) + (v.O == 'または' ? ' || ' : ' && ') + T(v.B) + ')');
  def('not', '演算', '{A} ではない', v => '!' + T(v.A));
  def('random', '演算', '{A} から {B} までの乱数', v => 'Math.floor(Math.random() * (' + NUM(v.B) + ' - ' + NUM(v.A) + ' + 1) + ' + NUM(v.A) + ')');
  def('round', '演算', '{A} を四捨五入', v => 'Math.round(' + NUM(v.A) + ')');
  def('join', '文字', '{A} と {B}', v => '(' + S(v.A) + ' + ' + S(v.B) + ')');
  def('letter', '文字', '{A} の {I} 文字目', v => '(' + S(v.A) + '[' + NUM(v.I) + ' - 1] ?? "")');
  def('strlen', '文字', '{A} の長さ', v => S(v.A) + '.length');
  def('has', '文字', '{A} に {B} が含まれる', v => S(v.A) + '.includes(' + S(v.B) + ')');
  def('pos', 'スプライト値', 'スプライトの {O:x|y|direction|size}', v => 'util.target.' + (['x', 'y', 'direction', 'size'].includes(v.O) ? v.O : 'x'));
  def('key', 'スプライト値', '{K} キーが押された', v => 'util.ioQuery("keyboard", "getKeyIsDown", [' + v.K + '])');

  const SLOT = /\{(\w+)(?::([^}]*))?\}/g;
  const make = k => {
    const n = { k, v: {}, c: Array.from({ length: OPS[k].kids }, () => []) };
    for (const [, name, opt] of OPS[k].label.matchAll(SLOT)) n.v[name] = opt && opt[0] != '@' ? opt.split('|')[0] : '';
    return n;
  };
  function expr(x) {
    if (x && typeof x == 'object') return OPS[x.k] && !OPS[x.k].stmt ? run(x) : '""';
    return JSON.stringify(String(x ?? ''));
  }
  function run(n, c) {
    const v = {};
    for (const [, name, opt] of OPS[n.k].label.matchAll(SLOT)) v[name] = opt ? n.v[name] : expr(n.v[name]);
    return OPS[n.k].js(v, c);
  }
  const gen = list => (list || []).map(n => OPS[n.k] && OPS[n.k].stmt ? run(n, (n.c || []).map(x => gen(x).replace(/^(?=.)/gm, '  '))) + '\n' : '').join('');
  const bodyOf = b => b.mode == 'blocks' ? gen(b.steps).trimEnd() : b.body;
  const usesArgs = x => !x || typeof x != 'object' ? [] : x.k == 'arg' ? [x.v.A] : [...Object.values(x.v || {}), ...(x.c || []).flat()].flatMap(usesArgs);

  const usesImage = x => !x || typeof x != 'object' ? [] : [...(x.k == 'image' || x.k == 'imageurl' ? [x.v.I] : []), ...Object.values(x.k ? x.v : x).concat(x.c || []).flatMap(usesImage)];

  function picker(stmt, label, f) {
    const s = el('select', { ariaLabel: label }, el('option', { value: '', textContent: label }));
    for (const g of new Set(Object.values(OPS).filter(o => !!o.stmt == stmt).map(o => o.group)))
      s.append(el('optgroup', { label: g }, ...Object.entries(OPS).filter(([, o]) => !!o.stmt == stmt && o.group == g)
        .map(([k, o]) => el('option', { value: k, textContent: o.label.replace(SLOT, '◯') }))));
    s.onchange = () => { if (s.value) f(make(s.value)); };
    return s;
  }
  function nodeView(n, b, redraw, remove, move) {
    const o = OPS[n.k], line = el('div', { className: 'line' });
    if (!o) return el('div', { textContent: '不明なブロック' });
    let last = 0;
    for (const m of o.label.matchAll(SLOT)) {
      const [all, name, opt] = m, val = n.v[name];
      line.append(o.label.slice(last, m.index)); last = m.index + all.length;
      if (opt) {
        const list = opt == '@' ? ['', ...names(b.text)] : opt == '@img' ? ['', ...(D.images || []).map(m => m.name)] : opt.split('|');
        const s = select(Object.fromEntries(list.map(x => [x, x || '選ぶ'])), val, v => { n.v[name] = v; changed(); });
        line.append(s);
      } else if (val && typeof val == 'object') {
        line.append(nodeView(val, b, redraw, () => { n.v[name] = ''; redraw(); }));
      } else {
        line.append(input(val, v => n.v[name] = v, { className: 'slot', ariaLabel: name }),
          picker(false, '値▾', x => { n.v[name] = x; redraw(); }));
      }
    }
    line.append(o.label.slice(last));
    if (move) line.append(btn('↑', () => move(-1)), btn('↓', () => move(1)));
    line.append(btn('×', remove));
    const box = el('div', { className: 'node ' + (o.stmt ? 'st' : 'ex') }, line);
    (n.c || []).forEach((kids, i) => {
      if (i) box.append(el('div', { textContent: 'でなければ' }));
      box.append(stack(kids, b, redraw));
    });
    return box;
  }
  function stack(list, b, redraw) {
    return el('div', { className: 'stack' }, ...list.map((n, i) => nodeView(n, b, redraw,
      () => { list.splice(i, 1); redraw(); },
      d => { if (list[i + d]) { [list[i], list[i + d]] = [list[i + d], list[i]]; redraw(); } })),
      picker(true, '＋ 処理を追加', n => { list.push(n); redraw(); }));
  }
  function bodyView(b) {
    const wrap = el('div');
    if (b.mode == 'blocks') {
      const redraw = () => { wrap.replaceChildren(stack(b.steps ||= [], b, redraw)); changed(); };
      wrap.append(stack(b.steps ||= [], b, redraw));
    } else {
      const t = el('textarea', { value: b.body, spellcheck: false, rows: 10 });
      t.style.width = '100%';
      t.oninput = () => { b.body = t.value; changed(); };
      wrap.append(t);
    }
    return wrap;
  }

  function problems() {
    const out = [], seen = new Set();
    if (!/^[a-z0-9]+$/i.test(D.id)) out.push('拡張機能IDは半角英数字だけにしてください');
    if (!D.blocks.length) out.push('ブロックを1つ以上追加してください');
    D.blocks.forEach((b, i) => {
      const at = (i + 1) + '番目のブロック: ';
      if (!/^[A-Za-z_]\w*$/.test(b.op) || b.op == 'getInfo' || b.op == 'constructor') out.push(at + '内部名は半角英数字(先頭は英字)にしてください');
      if (seen.has(b.op)) out.push(at + '内部名「' + b.op + '」が重複しています');
      seen.add(b.op);
      if (b.mode == 'blocks') {
        if ((b.steps || []).flatMap(usesArgs).some(a => !names(b.text).includes(a))) out.push(at + '「入力」で、文にある [NAME] を選んでください');
        if (b.type == 'HAT' && /\bawait\b/.test(bodyOf(b))) out.push(at + 'ハットブロックでは「秒待つ」「見た目を画像にする」を使えません');
        if (usesImage(b.steps).some(a => !(D.images || []).some(m => m.name == a))) out.push(at + '使う画像を選んでください');
      }
      if (!b.text.trim()) out.push(at + '表示する文が空です');
      try { new Function('return async function(args, util){\n' + bodyOf(b) + '\n}'); } catch (e) { out.push(at + 'コードの文法エラー: ' + e.message); }
    });
    return out;
  }
  function code() {
    const q = JSON.stringify, menus = {};
    const blocks = D.blocks.map(b => {
      const args = names(b.text).map(n => {
        const a = argOf(b, n), o = { type: a.type == 'MENU' ? 'STRING' : a.type };
        let def = a.def;
        if (a.type == 'MENU') {
          const items = String(a.def).split(/[,、]/).map(s => s.trim()).filter(Boolean);
          o.menu = b.op + '_' + n; menus[o.menu] = { acceptReporters: true, items: items.length ? items : ['-'] };
          def = menus[o.menu].items[0];
        }
        if (a.type != 'BOOLEAN') o.defaultValue = a.type == 'NUMBER' || a.type == 'ANGLE' ? Number(def) || 0 : String(def);
        return '          ' + n + ': ' + q(o);
      });
      return '        {\n          opcode: ' + q(b.op) + ',\n          blockType: Scratch.BlockType.' + b.type + ',\n' +
        (b.type == 'HAT' ? '          isEdgeActivated: true,\n' : '') +
        '          text: ' + q(b.text) + ',\n          arguments: {\n' + args.join(',\n') + '\n          }\n        }';
    });
    const methods = D.blocks.map(b => '    ' + (/\bawait\b/.test(bodyOf(b)) ? 'async ' : '') + b.op + '(args, util) {\n' + bodyOf(b).replace(/^/gm, '      ') + '\n    }');
    const images = Object.fromEntries((D.images || []).map(m => [m.name, m.data]));
    const helper = D.blocks.some(b => /\bsetImage\b/.test(bodyOf(b))) ? `    async setImage(util, name) {
      const src = this.images[name], target = util.target;
      if (!src || target.isStage) return;
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      const renderer = Scratch.vm.renderer;
      if (!this.skins[name]) this.skins[name] = renderer.createBitmapSkin(canvas, 2);
      renderer.updateDrawableSkinId(target.drawableID, this.skins[name]);
      Scratch.vm.runtime.requestRedraw();
    }
` : '';
    const icons = D.icon ? '        blockIconURI: ' + q(D.icon) + ',\n        menuIconURI: ' + q(D.icon) + ',\n' : '';
    return '/*ESEXT:' + q(D).replace(/\*\//g, '*\\/') + '*/\n(function (Scratch) {\n  \'use strict\';\n  class Extension {\n    constructor() {\n      this.vars = Object.create(null);\n      this.lists = Object.create(null);\n' + (D.images && D.images.length ? '      this.images = Object.assign(Object.create(null), ' + q(images) + ');\n      this.skins = Object.create(null);\n' : '') + '    }\n    getInfo() {\n      return {\n' +
      '        id: ' + q(D.id) + ',\n        name: ' + q(D.name) + ',\n        color1: ' + q(D.color) + ',\n' + icons + '        blocks: [\n' + blocks.join(',\n') + '\n        ],\n' +
      '        menus: ' + q(menus) + '\n      };\n    }\n' + methods.join('\n') + '\n' + helper + '  }\n  Scratch.extensions.register(new Extension());\n})(Scratch);\n';
  }

  function el(tag, props, ...kids) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...kids);
    return e;
  }
  const btn = (t, f, cls) => el('button', { type: 'button', textContent: t, onclick: f, className: cls || '' });
  const field = (label, input) => el('label', {}, el('span', { textContent: label }), input);
  const select = (map, value, f) => {
    const s = el('select', {}, ...Object.entries(map).map(([v, t]) => el('option', { value: v, textContent: t })));
    s.value = value; s.onchange = () => f(s.value); return s;
  };
  const input = (value, f, props) => {
    const i = el('input', Object.assign({ value, spellcheck: false }, props));
    i.oninput = () => { f(i.value); changed(); }; return i;
  };
  const say = (t, bad) => { $.msg.textContent = t; $.msg.className = 'msg' + (bad ? ' bad' : ''); };

  /* プログラミングエディターと同じ描画で、全ブロックを表示する */
  function preview() {
    const H = G.SCN && G.SCN.H;
    if (!H || !H.previewBlock) return $.pv.replaceChildren('プレビューを表示できません(プログラミングエディターを読み込めていません)');
    $.pv.replaceChildren(el('b', { textContent: 'プレビュー: ' + D.name }), ...D.blocks.map((b, i) => {
      const inp = {}, values = {}, menus = {}, keys = {};
      names(b.text).forEach((n, x) => {
        const a = argOf(b, n), k = keys[n] = 'A' + x;
        if (a.type == 'MENU') {
          const items = String(a.def).split(/[,、]/).map(s => s.trim()).filter(Boolean), m = 'preview:' + k;
          menus[m] = items.length ? items : ['-']; inp[k] = ['m', m]; values[k] = menus[m][0];
        } else {
          inp[k] = [{ NUMBER: 'n', ANGLE: 'n', COLOR: 'c', BOOLEAN: 'b' }[a.type] || 's'];
          if (a.type != 'BOOLEAN') values[k] = a.type == 'NUMBER' || a.type == 'ANGLE' ? Number(a.def) || 0 : String(a.def);
        }
      });
      const tpl = b.text.replace(/\[([A-Za-z0-9_]+)\]/g, (m, n) => '[' + keys[n] + ']');
      const view = el('div', { inert: true }, H.previewBlock({ COMMAND: 'stack', REPORTER: 'r', BOOLEAN: 'b', HAT: 'hat' }[b.type] || 'stack', tpl, inp, values, D.color, menus));
      return el('div', { className: 'pvb' + (i == cur ? ' on' : ''), onclick: () => { cur = i; render(); } }, view);
    }));
  }

  /* 入力中はフォームを作り直さず、一覧・引数・コードだけ更新する(フォーカスを保つため) */
  function changed() {
    try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (_) { say('自動保存できませんでした。「.jsを保存」で残してください', 1); }
    $.list.replaceChildren(...D.blocks.map((b, i) => {
      const x = btn(b.text || '(空)', () => { cur = i; render(); }, 'blk ' + b.type + (i == cur ? ' on' : ''));
      x.style.background = D.color; return x;
    }));
    preview();
    $.out.value = shorten(code());
    const p = problems();
    say(p.join('\n') || '文法チェックOK', p.length);
  }
  function renderArgs(b) {
    $.args.replaceChildren(...names(b.text).map(n => {
      const a = argOf(b, n);
      const def = a.type == 'BOOLEAN' ? el('span', { textContent: 'ブロックを差し込みます' })
        : input(a.def, v => a.def = v, { placeholder: a.type == 'MENU' ? '項目をカンマで区切る' : '初期値' });
      return el('div', { className: 'arg' }, el('b', { textContent: n }), select(ARGS, a.type, v => { a.type = v; renderArgs(b); changed(); }), def);
    }));
  }
  function render() {
    cur = Math.max(0, Math.min(cur, D.blocks.length - 1));
    const b = D.blocks[cur];
    $.meta.replaceChildren(
      field('拡張機能の名前', input(D.name, v => D.name = v)),
      field('ID(半角英数字)', input(D.id, v => D.id = v)),
      field('色', input(D.color, v => D.color = v, { type: 'color' })),
      imagePanel(D, 960, render, t => say(t, 1)));
    $.form.replaceChildren();
    if (b) {
      $.args = el('div');
      $.form.append(
        $.pv,
        field('種類', select(TYPES, b.type, v => { b.type = v; changed(); })),
        field('表示する文([NAME] と書くと入力欄になります)', input(b.text, v => { b.text = v; renderArgs(b); }, { onchange: () => render() })),
        $.args,
        field('内部名(作品に使った後は変えないでください)', input(b.op, v => b.op = v)),
        field('処理の作り方', select({ blocks: 'ブロックで作る', js: 'JavaScriptで書く' }, b.mode == 'blocks' ? 'blocks' : 'js', v => {
          if (v == 'js') b.body = bodyOf(b);
          b.mode = v; render();
          if (v == 'blocks') say('ブロックの内容を使います。JavaScriptの書き換えはブロックに反映されません。');
        })),
        el('p', { textContent: b.mode == 'blocks' ? '値・真偽・ハットは「◯を返す」で結果を返します。' : '入力は args.NAME、値・真偽・ハットは return で返します。' }),
        bodyView(b),
        el('div', { className: 'row' },
          btn('複製', () => { const c = JSON.parse(JSON.stringify(b)); while (D.blocks.some(x => x.op == c.op)) c.op += '_2'; D.blocks.splice(++cur, 0, c); render(); }),
          btn('上へ', () => { if (cur) { D.blocks.splice(cur - 1, 0, D.blocks.splice(cur, 1)[0]); cur--; render(); } }),
          btn('削除', async () => { if (await ask('このブロックを削除しますか?')) { D.blocks.splice(cur, 1); render(); } })));
      renderArgs(b);
    }
    changed();
  }
  const ask = async m => typeof uiConfirm == 'function' ? uiConfirm(m) : confirm(m);

  async function addToProject() {
    const p = problems();
    if (p.length) return say(p.join('\n'), 1);
    const X = G.SCN && G.SCN.H.extensions;
    if (!X) return say('プログラミングエディターを読み込めていません', 1);
    const old = X.sources().find(s => s.exts.some(e => e.id == D.id));
    if (!await ask((old ? 'ID「' + D.id + '」の拡張機能を置き換えます。\n' : '') + '作ったコードをこのページで実行して、プログラミングに追加しますか?')) return;
    let src;
    try {
      if (old) X.unload(old, false);
      src = X.load(code(), { name: D.name });
      if (!src.exts.length) throw Error('ブロックが登録されませんでした');
    } catch (e) {
      if (src) X.unload(src, false);
      if (old) try { X.load(old.code, { name: old.name, url: old.url }); } catch (_) {}
      return say('追加できませんでした: ' + e.message, 1);
    }
    G.SCN.touch && G.SCN.touch();
    G.SCN.H.refresh && G.SCN.H.refresh();
    G.PaintNav.go('anim');
  }
  function saveFile() {
    const p = problems();
    const a = el('a', { href: URL.createObjectURL(new Blob([code()], { type: 'text/javascript' })), download: (D.id || 'extension') + '.js' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    if (p.length) say('保存しました。ただしエラーが残っています:\n' + p.join('\n'), 1);
  }
  async function openFile(file) {
    try {
      const m = (await file.text()).match(/\/\*ESEXT:([\s\S]*?)\*\//), d = m && JSON.parse(m[1]);
      if (!valid(d)) throw Error('このエディターで保存した .js だけ開けます');
      if (!await ask('今の内容を、開くファイルの内容に置き換えますか?')) return;
      D = d; cur = 0; render();
    } catch (e) { say('開けませんでした: ' + e.message, 1); }
  }

  const CSS = `#extmaker{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;background:#eef3f2;color:#14302c;font:14px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif}
#extmaker[hidden]{display:none}
#extmaker header{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px 8px;background:#855cd6;color:#fff}
#extmaker h1{font-size:15px;margin:0 8px 0 0}
#extmaker .pe-nav{display:flex;flex-wrap:wrap}
#extmaker .pe-nav-b{display:inline-flex;align-items:center;gap:4px;background:transparent;color:#fff;border:0}
#extmaker .pe-nav-b.on{background:#ffffff4d}
#extmaker .pe-nav-b svg{width:18px;height:18px}
#extmaker main{flex:1;overflow:auto;display:grid;grid-template-columns:minmax(200px,1fr) minmax(280px,1.4fr) minmax(280px,1.4fr);gap:12px;padding:12px}
#extmaker section{display:flex;flex-direction:column;gap:8px;min-width:0}
#extmaker label{display:flex;flex-direction:column;gap:3px}
#extmaker input,#extmaker select,#extmaker textarea,#extmaker button{font:inherit;min-height:36px;border:1px solid #9bbbb5;border-radius:6px;background:#ffffff;color:#14302c;padding:4px 8px;min-width:0}
#extmaker textarea{font:13px ui-monospace,monospace;white-space:pre;tab-size:2}
#extmaker .row{display:flex;flex-wrap:wrap;gap:6px}
#extmaker .arg{display:grid;grid-template-columns:70px 100px 1fr;gap:6px;align-items:center;margin-bottom:4px;overflow-wrap:anywhere}
#extmaker .blk{color:#ffffff;text-align:left;font-weight:700;border:2px solid transparent}
#extmaker .blk.REPORTER{border-radius:20px}
#extmaker .blk.BOOLEAN{clip-path:polygon(12px 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,12px 100%,0 50%);padding:4px 16px}
#extmaker .blk.HAT{border-radius:18px 18px 4px 4px}
#extmaker .blk.on{border-color:#14302c}
#extmaker .stack{display:flex;flex-direction:column;gap:4px;align-items:flex-start;margin:4px 0;padding-left:8px;border-left:4px solid #9bbbb5}
#extmaker .node{border:1px solid #9bbbb5;border-radius:8px;padding:4px 6px;max-width:100%}
#extmaker .node.st{background:#dcefeb}
#extmaker .node.ex{background:#d9f2d0;border-radius:18px}
#extmaker .line{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
#extmaker .slot{width:90px}
#extmaker .line select{max-width:110px}
#extmaker .images{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
#extmaker .images .row{align-items:center;overflow-wrap:anywhere}
#extmaker .thumb{width:40px;height:40px;object-fit:contain;background:#fff;border:1px solid #9bbbb5;border-radius:4px}
#extmaker .msg{white-space:pre-wrap;margin:0}
#extmaker .msg.bad{color:#b3261e}
#extmaker main[hidden]{display:none}
#extmaker .pv{display:flex;flex-direction:column;align-items:flex-start;gap:6px;overflow:auto;max-height:260px;flex-shrink:0;padding:8px;background:#fff;border:1px solid #9bbbb5;border-radius:8px}
#extmaker .pvb{cursor:pointer;padding:3px;border:2px dashed transparent;border-radius:8px}
#extmaker .pvb.on{border-color:#14302c}
#extmaker .pv .sb-slot input{box-sizing:border-box;min-height:0;height:24px;border:1px solid var(--d);border-radius:12px;background:#fff;color:#575e75;font:700 12px sans-serif;text-align:center;padding:0 4px}
#extmaker .pv .sb-slot input[type=color]{width:2.6em;padding:0;border:0;background:none}
#extmaker .pv .sb-slot .csel,#extmaker .pv .sb-slot select{min-height:0;height:24px;padding:0 6px;border-radius:5px;background:var(--s);border:1px solid var(--d);color:#fff;font:700 12px sans-serif}
#extmaker .kinds{display:flex;flex-wrap:wrap;gap:4px;margin-right:8px}
#extmaker .kinds button.on{background:#14302c;color:#fff;font-weight:700}
@media(max-width:860px){#extmaker main{grid-template-columns:1fr}#extmaker section{flex-shrink:0}}`;

  function build() {
    if (root) return;
    document.head.append(el('style', { textContent: CSS }));
    $ = { pv: el('div', { className: 'pv' }), meta: el('div'), list: el('div'), form: el('section'), out: el('textarea', { readOnly: true, rows: 18, ariaLabel: '生成されたコード' }), msg: el('p') };
    $.meta.style.display = $.list.style.display = 'flex';
    $.meta.style.flexDirection = $.list.style.flexDirection = 'column';
    $.meta.style.gap = $.list.style.gap = '6px';
    const file = el('input', { type: 'file', accept: '.js', hidden: true });
    file.onchange = () => { const f = file.files[0]; file.value = ''; if (f) openFile(f); };
    const head = el('header', {}, el('h1', { textContent: '拡張機能エディター' }));
    if (G.PaintNav) head.append(G.PaintNav.make('ext', ''));
    root = el('div', { id: 'extmaker', hidden: true }, head, el('main', {},
      el('section', {}, $.meta, $.list, btn('ブロックを追加', () => { let n = 1; while (D.blocks.some(b => b.op == 'block' + n)) n++; D.blocks.push(newBlock(n)); cur = D.blocks.length - 1; render(); })),
      $.form,
      el('section', {},
        el('div', { className: 'row' }, btn('プログラミングに追加', addToProject), btn('.jsを保存', saveFile), btn('.jsを開く', () => file.click()),
          btn('新規作成', async () => { if (await ask('今の内容を消して新しく作りますか?(残す場合は先に .js を保存)')) { D = fresh(); cur = 0; render(); } })),
        $.msg, $.out, file)));
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '拡張機能エディター');
    for (const t of ['keydown', 'keyup']) root.addEventListener(t, e => e.stopPropagation());
    document.body.append(root);
    render();
    if (G.WebExt) kindSwitch(head);
  }
  /* Scratchブロック拡張 / ブラウザ拡張機能 の切り替え。選んだ方は次回も使う */
  function kindSwitch(head) {
    const scratch = root.querySelector('main'), web = G.WebExt.mount(root);
    const box = el('div', { className: 'kinds' });
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', '作る拡張機能の種類');
    const items = [['scratch', 'Scratchブロック拡張'], ['web', 'ブラウザ拡張機能']].map(([k, t]) => [k, btn(t, () => set(k))]);
    const set = k => {
      scratch.hidden = k == 'web'; web.hidden = k != 'web';
      for (const [n, b] of items) { b.className = n == k ? 'on' : ''; b.setAttribute('aria-pressed', n == k); }
      try { localStorage.setItem(KEY + '_kind', k); } catch (_) {}
    };
    box.append(...items.map(x => x[1]));
    head.querySelector('h1').after(box);
    let k = 'scratch';
    try { if (localStorage.getItem(KEY + '_kind') == 'web') k = 'web'; } catch (_) {}
    set(k);
  }
  const show = () => { build(); open = true; root.hidden = false; };
  const hide = () => { open = false; if (root) root.hidden = true; };

  const N = G.PaintNav;
  if (N) {
    try { IC.nv_ext = '<path d="M5 8h4a2.5 2.5 0 1 1 5 0h5v4a2.5 2.5 0 1 0 0 5v3H5z"/>'; } catch (_) {}
    N.list.push(['ext', 'nv_ext', '拡張作成', '拡張機能エディター: Scratch・ブラウザの拡張機能を作る画面へ']);
    const orig = N.go;
    N.go = function (t) {
      if (t === 'ext') { if (!open) { orig.call(N, 'costume'); show(); } return; }
      hide();
      return orig.apply(N, arguments);
    };
  }
  const M = document.querySelector('#mbar');
  if (M) {
    const b = el('button', { id: 'ext_open', type: 'button', className: 'mbtn', title: '拡張機能エディター: Scratch・ブラウザの拡張機能を作る', onclick: () => N.go('ext') });
    b.innerHTML = (typeof ic === 'function' ? ic('nv_ext', 20) : '') + '<span>拡張作成</span>';
    const a = document.querySelector('#font_open');
    a ? a.after(b) : M.append(b);
  }
  G.ExtImages = { panel: imagePanel, shorten };
  G.PaintExt = { open: show, close: hide, code };
})(window);
