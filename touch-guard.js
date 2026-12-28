/* スマホ・タブレット用: 長押しでの文字選択・メニュー表示と、画面全体の拡大を防ぐ。
   全ページ(index / composer / fontstudio / split)の先頭で読み込む。マウス操作には影響しない。 */
(function () {
  'use strict';
  var d = document;
  var TEXT = 'input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]),' +
    'textarea,[contenteditable]:not([contenteditable=false]),[contenteditable]:not([contenteditable=false]) *,' +
    'pre,pre *,code,.tn-bad,.tn-warn';   // 文字入力欄と、コピーしたい文章は選択できるままにする

  var st = d.createElement('style');
  st.textContent =
    /* 指1〜2本のスクロールは残し、ピンチ拡大とダブルタップ拡大だけを止める。
       描画キャンバスなどの touch-action:none はそのまま優先される(キャンバス内の拡大は従来どおり) */
    'html{touch-action:pan-x pan-y;-webkit-text-size-adjust:100%;text-size-adjust:100%}' +
    /* すでに拡大してしまった時は、指で縮めて戻せるようにする */
    'html.es-zoomed{touch-action:auto}' +
    '@media (any-pointer:coarse){' +
    '*,*::before,*::after{-webkit-user-select:none!important;user-select:none!important;-webkit-touch-callout:none!important}' +
    ':is(' + TEXT + '){-webkit-user-select:text!important;user-select:text!important;-webkit-touch-callout:default!important}' +
    '}';
  (d.head || d.documentElement).appendChild(st);

  var vv = window.visualViewport;
  function zoomed() { return !!vv && vv.scale > 1.01; }
  if (vv) vv.addEventListener('resize', function () { d.documentElement.classList.toggle('es-zoomed', zoomed()); });

  // iOS Safari は viewport の指定を無視して拡大するので、ピンチ操作を直接止める(拡大中は戻せるように通す)
  ['gesturestart', 'gesturechange'].forEach(function (type) {
    d.addEventListener(type, function (e) { if (!zoomed()) e.preventDefault(); }, { passive: false });
  });

  var touch = false;
  window.addEventListener('pointerdown', function (e) { touch = e.pointerType !== 'mouse'; }, true);
  function isText(t) {
    if (t && t.nodeType !== 1) t = t.parentNode;
    return !!(t && t.closest && t.closest(TEXT));
  }
  d.addEventListener('selectstart', function (e) { if (touch && !isText(e.target)) e.preventDefault(); });
  // 長押しで出るブラウザのメニューを止める。各エディターの長押しメニューは先に処理されるのでそのまま動く。
  // ドラッグで並べ替える行は、ブラウザ側のドラッグ開始を妨げないよう対象外
  window.addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (touch && !isText(t) && !(t.closest && t.closest('[draggable=true]'))) e.preventDefault();
  });
})();
