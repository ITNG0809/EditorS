/* 細い画面(900px以下)用の仮想キーボード。ステージ画面の下に置き、本物と同じ keydown / keyup を送る */
(() => {
  const NAMED = { esc: 'Escape', tab: 'Tab', caps: 'CapsLock', ins: 'Insert', del: 'Delete', home: 'Home', end: 'End', pgup: 'PageUp', pgdn: 'PageDown', '⌫': 'Backspace', enter: 'Enter', '⇧': 'Shift', ctrl: 'Control', alt: 'Alt', space: ' ', '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' };
  const CODE = { Shift: 'ShiftLeft', Control: 'ControlLeft', Alt: 'AltLeft', ' ': 'Space' };
  const NUM = { Backspace: 8, Tab: 9, Enter: 13, Shift: 16, Control: 17, Alt: 18, CapsLock: 20, Escape: 27, ' ': 32, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Insert: 45, Delete: 46 };
  const MODS = ['Shift', 'Control', 'Alt'];
  const F = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => 'F' + (a + i));
  const PAGES = {
    abc: [[...'1234567890'], [...'qwertyuiop'], [...'asdfghjkl'], ['⇧', ...'zxcvbnm', '⌫']],
    sym: [[...'!@#$%^&*()'], [...'-_=+[]{}\\|'], [...';:\'"<>/?`'], ['⇧', ...'~,.、。ー・', '⌫']],
  };
  window.ESKB = (ps) => {
    const kb = document.createElement('div'); kb.className = 'es-kb'; kb.setAttribute('aria-label', '仮想キーボード');
    const down = new Map() /* pointerId → 押しているキー */, latched = new Set();
    let page = 'abc', caps = false, used = false;
    const make = (label) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = label; b.textContent = label; return b; };
    const row = (keys, cls) => { const r = document.createElement('div'); r.className = 'es-row ' + (cls || ''); r.append(...keys.map(make)); return r; };
    const main = document.createElement('div');
    function drawPage() { main.replaceChildren(...PAGES[page].map((k) => row(k))); paint(); }
    const low = document.createElement('div'); low.className = 'es-low';
    const left = document.createElement('div'); left.append(row(['ctrl', 'alt', 'tab']), row(['記号', ',', '.', 'enter']), row(['space']));
    const cross = document.createElement('div'); cross.className = 'es-cross';
    ['↑', '←', '→', '↓'].forEach((k) => cross.append(make(k)));
    low.append(left, cross);
    kb.append(row(F(1, 12), 'fn fkeys'), row(['esc', 'caps', 'ins', 'del', 'home', 'end', 'pgup', 'pgdn'], 'fn'), main, low);

    const typed = (label) => {
      let k = NAMED[label] || label;
      if (/^[a-z]$/.test(k) && (caps !== (latched.has('Shift') || held('Shift')))) k = k.toUpperCase();
      return k;
    };
    const held = (name) => [...down.values()].some((p) => p.key === name);
    const target = () => { const a = document.activeElement; return a && /^(INPUT|TEXTAREA)$/.test(a.tagName) ? a : document.querySelector('#scs'); };
    function send(type, key, repeat) {
      const code = CODE[key] || (/^[a-z]$/i.test(key) ? 'Key' + key.toUpperCase() : /^[0-9]$/.test(key) ? 'Digit' + key : key.length > 1 ? key : '');
      const n = NUM[key] || (/^F\d+$/.test(key) ? 111 + +key.slice(1) : key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0);
      const has = (m) => latched.has(m) || held(m);
      const el = target(); if (!el) return;
      const e = new KeyboardEvent(type, { key, code, keyCode: n, which: n, repeat: !!repeat, bubbles: true, cancelable: true, shiftKey: has('Shift'), ctrlKey: has('Control'), altKey: has('Alt') });
      e.esKb = true;
      const ok = el.dispatchEvent(e);
      /* 入力欄(「聞いて待つ」など)が開いているときは文字を書き込む */
      if (type !== 'keydown' || !ok || el.tagName === 'CANVAS' || has('Control') || has('Alt')) return;
      let a = el.selectionStart ?? el.value.length; const b = el.selectionEnd ?? a;
      if (key.length === 1) { if (el.maxLength > 0 && el.value.length - (b - a) >= el.maxLength) return; el.setRangeText(key, a, b, 'end'); }
      else if (key === 'Backspace' || key === 'Delete') { let c = b; if (a === b) { if (key === 'Delete') c++; else a = Math.max(0, a - 1); } el.setRangeText('', a, Math.min(c, el.value.length), 'end'); }
      else if (key === 'ArrowLeft' || key === 'ArrowRight') { const p = Math.max(0, Math.min(el.value.length, a + (key === 'ArrowLeft' ? -1 : 1))); el.setSelectionRange(p, p); return; }
      else return;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    function paint() {
      kb.querySelectorAll('button').forEach((b) => {
        const l = b.dataset.k, k = NAMED[l] || l;
        b.classList.toggle('on', [...down.values()].some((p) => p.label === l) || latched.has(k) || (k === 'CapsLock' && caps));
      });
    }
    function press(id, label) {
      if (label === '記号') { down.set(id, { label }); page = page === 'abc' ? 'sym' : 'abc'; drawPage(); return; }
      const key = typed(label), p = { label, key };
      if (MODS.includes(key)) {
        used = false; down.set(id, p);
        if (!latched.has(key)) send('keydown', key); else p.unlatch = true;
      } else {
        used = true; if (key === 'CapsLock') caps = !caps;
        down.set(id, p); send('keydown', key);
        const again = (ms) => { p.timer = setTimeout(() => { send('keydown', key, true); again(70); }, ms); };
        again(450);
      }
      paint();
    }
    function release(id, tap) {
      const p = down.get(id); if (!p) return;
      down.delete(id); clearTimeout(p.timer);
      if (p.label === '記号') { /* 何もしない */ }
      else if (MODS.includes(p.key)) {
        /* 短く押すだけなら次の1文字まで押したままにする。長押し中に他のキーを押したら離した時点で解除 */
        if (p.unlatch) { latched.delete(p.key); send('keyup', p.key); }
        else if (tap && !used) latched.add(p.key);
        else { latched.delete(p.key); send('keyup', p.key); }
      } else {
        send('keyup', p.key);
        for (const m of [...latched]) { latched.delete(m); send('keyup', m); }
      }
      paint();
    }
    const keyAt = (e) => { const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('button'); return b && kb.contains(b) ? b : null; };
    const fingers = new Set();
    kb.addEventListener('pointerdown', (e) => {
      e.preventDefault(); /* 入力欄のフォーカスを奪わない */
      try { kb.setPointerCapture(e.pointerId); } catch (x) {}
      fingers.add(e.pointerId);
      const b = keyAt(e); if (b) press(e.pointerId, b.dataset.k);
    });
    kb.addEventListener('pointermove', (e) => {
      if (!fingers.has(e.pointerId)) return;
      const b = keyAt(e), p = down.get(e.pointerId), l = b?.dataset.k;
      if (p?.label === l || p?.label === '記号') return;
      release(e.pointerId, false); if (l && l !== '記号') press(e.pointerId, l);
    });
    const up = (e) => { if (fingers.delete(e.pointerId)) release(e.pointerId, e.type === 'pointerup'); };
    kb.addEventListener('pointerup', up); kb.addEventListener('pointercancel', up);
    kb.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => { fingers.clear(); [...down.keys()].forEach((i) => release(i, false)); for (const m of [...latched]) { latched.delete(m); send('keyup', m); } paint(); });
    drawPage(); ps.append(kb);
  };
})();
