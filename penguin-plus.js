// ペンギン+ : PenguinModにあってScratch/TurboWarpの標準にないブロックを再現した拡張機能
// TurboWarpで使うときは「サンドボックスなしで実行」を選んで読み込んでください
(function (Scratch) {
  'use strict';
  if (!Scratch.extensions.unsandboxed) throw new Error('ペンギン+は「サンドボックスなし」で読み込んでください');
  const C = Scratch.Cast, B = Scratch.BlockType, A = Scratch.ArgumentType;
  const n = v => C.toNumber(v), s = v => C.toString(v), t = v => C.toBoolean(v);
  const S = d => ({ type: A.STRING, defaultValue: d }), N = d => ({ type: A.NUMBER, defaultValue: d }), Q = { type: A.BOOLEAN };
  const blocks = [], impl = {};
  // 色は [本体, 影, ふち]。1つのブロックだけ変えたいときは add / rep / bool の後ろで color1 などを指定
  const COLORS = {
    '制御': ['#FFAB19', '#EC9C13', '#CF8B17'],
    'カウンター': ['#FF8C1A', '#FF8000', '#DB6E00'],
    '演算': ['#59C059', '#46B946', '#389438'],
    '文字': ['#CF63CF', '#C94FC9', '#BD42BD'],
    '調べる': ['#5CB1D6', '#47A8D1', '#2E8EB8']
  };
  let color = COLORS['制御'];
  const paint = () => ({ color1: color[0], color2: color[1], color3: color[2] });
  const add = (opcode, blockType, text, args, fn, extra) => {
    blocks.push(Object.assign({ opcode, blockType, text, arguments: args }, paint(), extra)); impl[opcode] = fn;
  };
  const label = text => { color = COLORS[text]; blocks.push({ blockType: B.LABEL, text }); };
  const rep = (o, text, args, fn) => add(o, B.REPORTER, text, args, fn, { disableMonitor: true });
  const bool = (o, text, args, fn) => add(o, B.BOOLEAN, text, args, fn, { disableMonitor: true });
  let counter = 0;
  const switches = new WeakMap();
  const stackOf = u => { let a = switches.get(u.thread); if (!a) switches.set(u.thread, a = []); return a; };

  label('制御');
  add('waitOrUntil', B.COMMAND, '[S]秒か[COND]まで待つ', { S: N(1), COND: Q }, (a, u) => {
    const f = u.stackFrame, first = f.end === undefined;
    if (first) f.end = Date.now() + Math.max(0, n(a.S)) * 1000;
    if (first || (!t(a.COND) && Date.now() < f.end)) u.yield();
  });
  add('repeatSeconds', B.LOOP, '[S]秒間くり返す', { S: N(1) }, (a, u) => {
    const f = u.stackFrame;
    if (f.end === undefined) f.end = Date.now() + Math.max(0, n(a.S)) * 1000;
    if (Date.now() < f.end) u.startBranch(1, true);
  });
  add('whileLoop', B.LOOP, '[COND]の間くり返す', { COND: Q }, (a, u) => { if (t(a.COND)) u.startBranch(1, true); });
  add('ifElseIf', B.CONDITIONAL, ['もし[A]なら', 'でなくもし[B2]なら'], { A: Q, B2: Q },
    (a, u) => { if (t(a.A)) u.startBranch(1, false); else if (t(a.B2)) u.startBranch(2, false); }, { branchCount: 2 });
  add('ifElseIfElse', B.CONDITIONAL, ['もし[A]なら', 'でなくもし[B2]なら', 'でなければ'], { A: Q, B2: Q },
    (a, u) => { u.startBranch(t(a.A) ? 1 : t(a.B2) ? 2 : 3, false); }, { branchCount: 3 });
  add('switchBlock', B.LOOP, '[V]で分岐する', { V: S('1') }, (a, u) => {
    const f = u.stackFrame, st = stackOf(u);
    if (f.sw) { st.splice(st.indexOf(f.sw), 1); f.sw = null; return; }
    f.sw = { value: a.V, done: false }; st.push(f.sw); u.startBranch(1, true);
  });
  add('caseBlock', B.CONDITIONAL, '[V]の場合', { V: S('1') }, (a, u) => {
    const st = stackOf(u), sw = st[st.length - 1];
    if (sw && !sw.done && C.compare(sw.value, a.V) === 0) { sw.done = true; u.startBranch(1, false); }
  });
  add('defaultBlock', B.CONDITIONAL, 'どれでもない場合', {}, (a, u) => {
    const st = stackOf(u), sw = st[st.length - 1];
    if (sw && !sw.done) { sw.done = true; u.startBranch(1, false); }
  });
  color = COLORS['カウンター'];
  rep('counter', 'カウンター', {}, () => counter);
  add('incrCounter', B.COMMAND, 'カウンターを1増やす', {}, () => { counter++; });
  add('decrCounter', B.COMMAND, 'カウンターを1減らす', {}, () => { counter--; });
  add('setCounter', B.COMMAND, 'カウンターを[V]にする', { V: N(0) }, a => { counter = n(a.V); });
  add('clearCounter', B.COMMAND, 'カウンターを0にする', {}, () => { counter = 0; });

  label('演算');
  rep('power', '[A] ^ [B2]', { A: N(2), B2: N(3) }, a => Math.pow(n(a.A), n(a.B2)));
  bool('gte', '[A] ≥ [B2]', { A: S(''), B2: S('50') }, a => C.compare(a.A, a.B2) >= 0);
  bool('lte', '[A] ≤ [B2]', { A: S(''), B2: S('50') }, a => C.compare(a.A, a.B2) <= 0);
  bool('neq', '[A] ≠ [B2]', { A: S(''), B2: S('50') }, a => C.compare(a.A, a.B2) !== 0);
  bool('exactly', '[A]と[B2]が完全に同じ', { A: S('a'), B2: S('A') }, a => a.A === a.B2);
  bool('yes', 'true', {}, () => true);
  bool('no', 'false', {}, () => false);
  rep('ternary', 'もし[COND]なら[A]でなければ[B2]', { COND: Q, A: S('はい'), B2: S('いいえ') }, a => t(a.COND) ? a.A : a.B2);
  rep('orFalsey', '[A]、空や偽なら[B2]', { A: S(''), B2: S('なし') }, a => t(a.A) ? a.A : a.B2);
  rep('clamp', '[V]を[MIN]以上[MAX]以下にする', { V: N(150), MIN: N(0), MAX: N(100) }, a => Math.min(Math.max(n(a.V), n(a.MIN)), n(a.MAX)));
  rep('lerp', '[A]から[B2]へ[T]の割合で補間', { A: N(0), B2: N(100), T: N(0.5) }, a => n(a.A) + (n(a.B2) - n(a.A)) * n(a.T));
  rep('trunc', '[V]の小数部分を切り捨てる', { V: N(-3.7) }, a => Math.trunc(n(a.V)));
  bool('multiple', '[A]は[B2]の倍数', { A: N(10), B2: N(5) }, a => n(a.A) % n(a.B2) === 0);
  bool('even', '[V]は偶数', { V: N(4) }, a => n(a.V) % 2 === 0);
  bool('integer', '[V]は整数', { V: N(4) }, a => Number.isInteger(n(a.V)));
  bool('prime', '[V]は素数', { V: N(7) }, a => {
    const v = n(a.V); if (!Number.isSafeInteger(v) || v < 2 || v > 1e12) return false;
    for (let i = 2; i * i <= v; i++) if (v % i === 0) return false; return true;
  });
  rep('pi', 'π', {}, () => Math.PI);
  rep('e', 'e', {}, () => Math.E);
  rep('infinity', '∞', {}, () => Infinity);

  label('文字');
  rep('newLine', '改行', {}, () => '\n');
  rep('tab', 'タブ文字', {}, () => '\t');
  rep('join3', '[A]と[B2]と[C3]', { A: S('りんご '), B2: S('と '), C3: S('バナナ') }, a => s(a.A) + s(a.B2) + s(a.C3));
  rep('indexOf', '[A]が[B2]で最初に出る位置', { A: S('o'), B2: S('hello world') }, a => s(a.B2).indexOf(s(a.A)) + 1);
  rep('lastIndexOf', '[A]が[B2]で最後に出る位置', { A: S('o'), B2: S('hello world') }, a => s(a.B2).lastIndexOf(s(a.A)) + 1);
  rep('letters', '[V]の[A]文字目から[B2]文字目まで', { V: S('hello'), A: N(2), B2: N(4) }, a => s(a.V).slice(Math.max(0, n(a.A) - 1), Math.max(0, n(a.B2))));
  rep('replaceAll', '[V]の[A]をすべて[B2]に置き換える', { V: S('banana'), A: S('a'), B2: S('o') }, a => s(a.A) ? s(a.V).split(s(a.A)).join(s(a.B2)) : s(a.V));
  rep('replaceFirst', '[V]の最初の[A]を[B2]に置き換える', { V: S('banana'), A: S('a'), B2: S('o') }, a => s(a.A) ? s(a.V).replace(s(a.A), () => s(a.B2)) : s(a.V));
  rep('regex', '[V]を正規表現[R]で検索した結果', { V: S('a1b22'), R: S('[0-9]+') }, a => {
    try { return JSON.stringify(s(a.V).match(new RegExp(s(a.R), 'g')) || []); } catch (e) { return '[]'; }
  });
  rep('reverse', '[V]を逆さにする', { V: S('hello') }, a => Array.from(s(a.V)).reverse().join(''));
  rep('shuffle', '[V]の文字をまぜる', { V: S('hello') }, a => {
    const x = Array.from(s(a.V));
    for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; }
    return x.join('');
  });
  rep('toCode', '[V]の文字コード', { V: S('a') }, a => s(a.V) ? s(a.V).codePointAt(0) : '');
  rep('fromCode', '文字コード[V]の文字', { V: N(97) }, a => { const v = Math.floor(n(a.V)); return v >= 0 && v <= 0x10ffff ? String.fromCodePoint(v) : ''; });

  label('調べる');
  bool('mobile', 'モバイル端末?', {}, () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent));

  class PenguinPlus {
    constructor () {
      Scratch.vm.runtime.on('PROJECT_START', () => { counter = 0; });
    }
    getInfo () { return { id: 'penguinplus', name: 'ペンギン+', color1: '#00A8D6', blocks }; }
  }
  Object.assign(PenguinPlus.prototype, impl);
  Scratch.extensions.register(new PenguinPlus());
})(Scratch);
