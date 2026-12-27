/* iPhone / iPad 用: ファイル選択で必要なファイルが灰色になり選べない問題への対処。
   iOS は accept の独自拡張子(.costume .sb3 .bgmnp .sf2 など)を認識できないため、
   画像・動画だけの指定以外は accept を外してから選択画面を開く。他の端末では何もしない。 */
(function () {
  'use strict';
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!ios) return;

  function relax(input) {
    var accept = input.getAttribute('accept');
    if (!accept) return;
    var mediaOnly = accept.split(',').every(function (t) {
      return /^\s*(image|video)\/[\w.+*-]+\s*$/.test(t) || /^\s*\.svg\s*$/i.test(t);
    });
    if (!mediaOnly) input.removeAttribute('accept'); // 写真ライブラリを出す指定は残す
  }

  // 画面上の入力欄(直接タップ・label 経由・click() 呼び出し)
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.tagName === 'INPUT' && t.type === 'file') relax(t);
  }, true);

  // 画面に追加していない入力欄。iOS では選択結果が届かないことがあるので一時的に追加する
  var click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file') {
      relax(this);
      if (!this.isConnected && document.body) {
        var self = this;
        self.style.display = 'none';
        document.body.appendChild(self);
        var done = function () { setTimeout(function () { self.remove(); }, 0); };
        self.addEventListener('change', done, { once: true });
        self.addEventListener('cancel', done, { once: true });
      }
    }
    return click.apply(this, arguments);
  };
})();
