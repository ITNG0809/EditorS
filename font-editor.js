/* Fontエディター: Font Studio を EditorS の独立した画面として開く。
 * Font Studio 本体（fontstudio.html と fontstudio.js / fontstudio.css）は、機能も操作も見た目も元のまま。
 * 1ページ分の大きなアプリなので、作曲エディターと同じように専用の枠（iframe）に入れて、EditorS側の画面・キー操作・保存と干渉しないようにしている。
 *   ・初めて開くときに読み込む（起動を重くしない）。読み込んだ後は、閉じても作りかけのフォントはそのまま残る
 *   ・プロジェクトの保存（IndexedDB「fontstudio-v1」）・JSON・フォント書き出し(TTF/OTF/WOFF など)・ZIP/画像の読み込みは、Font Studio 本来の機能がそのまま動く
 *   ・Font Studio の元の14個のJSは、ファイル数を減らすため fontstudio.js 1本につないである（見出しで探せる）。独自グリフ機能(custom-glyphs.js の節)もここに入っている
 * 開き方: メニューバーの「Font」、またはほかのエディターの切り替えボタン（PaintNav）の「Font」
 * コスチュームエディターとは window.parent.CEIO を通して連携する（ZIP読込の「コスチュームから選ぶ」／画像で書き出しの「コスチュームエディターへ送る」）。連携の入口として open / close / ready / on / state / frame だけ用意している */
(function (global) {
  "use strict";
  const SRC = "./fontstudio.html";
  const state = { open: false, loaded: false, failed: false };
  let root, frame, note;
  const listeners = { open: [], close: [], load: [] };
  const emit = (type) => {
    for (const f of listeners[type] || []) {
      try {
        f();
      } catch (e) {
        console.error(e);
      }
    }
  };
  const focusFrame = () => {
    try {
      frame.contentWindow.focus();
    } catch (_) {}
  };
  function build() {
    if (root) return;
    root = document.createElement("section");
    root.id = "fontstudio";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "Fontエディター");
    root.innerHTML = `
      <header class="cp-header"><h1>Fontエディター</h1></header>
      <div class="cp-body">
        <div class="cp-note" role="status"></div>
        <iframe class="cp-frame" title="Fontエディター（Font Studio）" allow="clipboard-write; fullscreen" referrerpolicy="same-origin"></iframe>
      </div>`;
    if (global.PaintNav) root.querySelector(".cp-header").append(global.PaintNav.make("font", ""));
    document.body.append(root);
    frame = root.querySelector("iframe");
    note = root.querySelector(".cp-note");
    // この画面にフォーカスがあるときのキー操作が、背後のエディターのショートカットへ渡らないようにする
    for (const t of ["keydown", "keyup"]) root.addEventListener(t, (e) => e.stopPropagation());
    frame.addEventListener("load", () => {
      state.loaded = true;
      if (state.open) {
        note.hidden = true;
        focusFrame();
      }
      emit("load");
    });
  }
  // 画面を出さずに、枠だけ読み込んでおく（今後ほかのエディターから使うとき用）
  function ready() {
    build();
    if (state.failed) return Promise.reject(Error("Fontエディターを読み込めませんでした。ページを再読み込みしてください"));
    if (!frame.getAttribute("src")) frame.src = SRC;
    if (state.loaded) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(Error("Fontエディターの読み込みに時間がかかっています")), 30000);
      listeners.load.push(function once() {
        clearTimeout(t);
        listeners.load.splice(listeners.load.indexOf(once), 1);
        resolve();
      });
    });
  }
  function open() {
    build();
    // 音エディターなど、ほかの画面で鳴っている音は止める
    try {
      global.PaintAudio?.stop();
    } catch (_) {}
    state.open = true;
    root.hidden = false;
    if (!frame.getAttribute("src")) {
      note.hidden = false;
      note.classList.remove("error");
      note.textContent = "Fontエディターを読み込み中…";
      frame.src = SRC;
    } else {
      note.hidden = true;
      focusFrame();
    }
    emit("open");
  }
  function close() {
    if (!state.open) return;
    state.open = false;
    root.hidden = true;
    emit("close");
  }

  // 切り替えボタン(PaintNav)に「Font」を足す。animation.js 側のコードは変更せず、外側から包む（3Dエディターと同じやり方）
  (function hookNav() {
    const N = global.PaintNav;
    if (!N || N._font) return;
    N._font = true;
    try {
      if (typeof IC !== "undefined") IC.nv_font = '<path d="M4 20L12 4l8 16"/><path d="M7.5 14h9"/>';
    } catch (_) {}
    N.list.push(["font", "nv_font", "Font", "Fontエディター: フォントを作る・編集する・書き出す画面へ"]);
    const orig = N.go;
    N.go = function (t) {
      if (t === "font") {
        if (state.open) return;
        orig.call(N, "costume"); // 開いているほかのエディター(3D・作曲など)を閉じて、土台のコスチューム画面へ戻す
        return open();
      }
      if (state.open) close();
      return orig.apply(N, arguments);
    };
  })();

  // メニューバーに「Font」ボタンを追加(マップ・シート・3Dのボタンの隣。読み込み順は index.html の通り)
  (function addMenuButton() {
    const M = document.querySelector("#mbar");
    if (!M) return;
    const b = document.createElement("button");
    b.id = "font_open";
    b.type = "button";
    b.className = "mbtn";
    b.innerHTML = (typeof ic === "function" ? ic("nv_font", 20) : "") + "<span>Font</span>";
    b.setAttribute("aria-label", "Fontエディター");
    b.title = "Fontエディター: フォントを作る・編集する・書き出す（Font Studio）";
    b.onclick = () => (global.PaintNav ? global.PaintNav.go("font") : open());
    const a = document.querySelector("#map_open") || document.querySelector("#sprite_open") || document.querySelector("#three_open") || document.querySelector("#ae_open") || document.querySelector("#composer_open");
    if (a) a.after(b);
    else M.append(b);
  })();

  global.PaintFont = {
    open,
    close,
    ready,
    on(type, fn) {
      (listeners[type] ||= []).push(fn);
    },
    get state() {
      return state;
    },
    get frame() {
      return frame;
    },
  };
})(window);
