/* 診断表示: URL の末尾に ?diag を付けて開いたときだけ動きます(重さの原因調べ用) */
(() => {
  if (!/[?&]diag\b/.test(location.search)) return;
  const cvs = []; let made = 0, rafs = 0, draws = 0, frames = 0, worst = 0, last = performance.now(), from = last;
  const create = document.createElement;
  document.createElement = function (t) {
    const e = create.apply(this, arguments);
    if (String(t).toLowerCase() === 'canvas') { made++; if (window.WeakRef) cvs.push(new WeakRef(e)); }
    return e;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = f => { rafs++; return raf(f); };
  const fill = CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) { if (w === 480 && h === 360 && this.canvas.id === 'scs') draws++; return fill.apply(this, arguments); };
  const box = create.call(document, 'div');
  box.style.cssText = 'position:fixed;left:4px;top:40%;z-index:99999;background:#000c;color:#0f0;font:12px monospace;padding:6px;white-space:pre;pointer-events:none';
  const tick = () => {
    const t = performance.now(); frames++; worst = Math.max(worst, t - last); last = t;
    if (t - from >= 1000) {
      const s = (t - from) / 1000, live = cvs.map(r => r.deref()).filter(Boolean);
      const mp = new Set([...live, ...document.querySelectorAll('canvas')]);
      let px = 0; mp.forEach(c => px += c.width * c.height);
      const rt = window.SCN && SCN.H.rt && SCN.H.rt();
      box.textContent = 'fps ' + Math.round(frames / s) + '  最長 ' + Math.round(worst) + 'ms\n描画/秒 ' + Math.round(draws / s) + '  予約/秒 ' + Math.round(rafs / s) +
        '\nCanvas作成 ' + made + '  合計 ' + (px / 1e6).toFixed(1) + 'Mpx\nスクリプト ' + (rt ? rt.threads.length : '-') + '  クローン ' + (rt ? rt.list.filter(x => x.isClone).length : '-') +
        '\n要素数 ' + document.getElementsByTagName('*').length;
      from = t; frames = rafs = draws = worst = 0;
    }
    raf(tick);
  };
  addEventListener('DOMContentLoaded', () => { document.body.append(box); raf(tick); });
})();
