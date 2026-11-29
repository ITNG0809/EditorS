/* 作曲エディター: BGM-notpc を EditorS の独立した画面として開く。
 * BGM-notpc 本体（composer.html と composer-app.js）は、機能も操作もそのまま。
 * 1ページ分の大きなアプリなので、専用の枠（iframe）に入れて、EditorS側の画面・キー操作・保存と干渉しないようにしている。
 *   ・初めて開くときに読み込む（起動を重くしない）。読み込んだ後は、閉じても作りかけの曲はそのまま残る
 *   ・保存(.bgmnp)・JSON・WAV・MIDI・SF2 などは、BGM-notpc本来の機能がそのまま動く
 *   ・画面を離れる（ほかのエディターへ移る）と、鳴っている曲は止まる
 * 開き方: メニューバーの「作曲」、またはほかのエディターの切り替えボタン（PaintNav）の「作曲エディター」
 * 複数の曲(シーン): 作曲エディター内のシーンバーで作る。音エディターへ「音」として渡すための窓口（scenes / renderScene / openScene）もここ。
 *   枠(iframe)とは postMessage でやり取りする（file:// で開いても動くよう、枠の中身を直接は触らない） */
(function (global) {
  "use strict";
  const SRC = "./composer.html";
  const state = { open: false, loaded: false, failed: false };
  let root, frame, note;
  const post = (type, extra) => {
    try {
      frame?.contentWindow?.postMessage({ ns: "editors-composer", v: 1, type, ...(extra || {}) }, "*");
    } catch (_) {}
  };
  // ---- 枠の中の作曲エディターへの呼び出し（RPC） ----
  const rpcWait = new Map();
  let rpcSeq = 0,
    loadWaiters = [];
  const listeners = { close: [] };
  const rpc = (method, args, ms = 30000) =>
    new Promise((resolve, reject) => {
      const id = ++rpcSeq;
      const timer = setTimeout(() => {
        rpcWait.delete(id);
        reject(Error("作曲エディターから返事がありません。もう一度お試しください"));
      }, ms);
      rpcWait.set(id, { resolve, reject, timer });
      post("rpc", { id, method, args });
    });
  // 画面を出さずに、枠だけ読み込んで使えるようにする（音エディターから曲を取り込むときなど）
  function ready() {
    build();
    if (state.failed) return Promise.reject(Error("作曲エディターを読み込めませんでした。ページを再読み込みしてください"));
    if (!frame.getAttribute("src")) frame.src = SRC;
    if (state.loaded) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(Error("作曲エディターの読み込みに時間がかかっています")), 30000);
      loadWaiters.push({
        ok: () => {
          clearTimeout(t);
          resolve();
        },
        ng: (e) => {
          clearTimeout(t);
          reject(e);
        },
      });
    });
  }
  async function call(method, args, ms) {
    await ready();
    return rpc(method, args, ms);
  }
  window.addEventListener("message", (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    const m = e.data;
    if (!m || typeof m !== "object" || m.ns !== "editors-composer" || m.v !== 1) return;
    if (m.type === "rpc-result") {
      const w = rpcWait.get(m.id);
      if (!w) return;
      rpcWait.delete(m.id);
      clearTimeout(w.timer);
      m.ok ? w.resolve(m.value) : w.reject(Error(m.error || "作曲エディターでエラーが起きました"));
    } else if (m.type === "send-song") {
      // 作曲エディターの「音エディターへ」: 曲を音にして音エディターで開く
      const SE = global.PaintSoundEditor;
      if (!SE?.addSong) return;
      close();
      SE.addSong(m.id).catch((err) => alert("曲を音エディターへ渡せませんでした: " + err.message));
    }
  });
  function build() {
    if (root) return;
    root = document.createElement("section");
    root.id = "composer";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-label", "作曲エディター");
    root.innerHTML = `
      <header class="cp-header"><h1>作曲エディター</h1></header>
      <div class="cp-body">
        <div class="cp-note" role="status"></div>
        <iframe class="cp-frame" title="作曲エディター" allow="autoplay; fullscreen" referrerpolicy="same-origin"></iframe>
      </div>`;
    if (global.PaintNav) root.querySelector(".cp-header").append(global.PaintNav.make("composer", ""));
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
      for (const w of loadWaiters.splice(0)) w.ok();
    });
    frame.addEventListener("error", () => fail("作曲エディターの読み込みに失敗しました。"));
  }
  const focusFrame = () => {
    try {
      frame.contentWindow.focus();
    } catch (_) {}
  };
  function fail(message) {
    state.failed = true;
    for (const w of loadWaiters.splice(0)) w.ng(Error(message));
    note.hidden = false;
    note.textContent = message + " ページを再読み込みしてからもう一度お試しください。";
    note.classList.add("error");
  }
  // open({ scene: "シーンのid" }) でそのシーンを開いた状態にする
  async function open(opts) {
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
      note.textContent = "作曲エディターを読み込み中…";
      frame.src = SRC;
    } else {
      post("show");
      focusFrame();
    }
    if (opts?.scene) {
      try {
        await ready();
        await rpc("go", { id: opts.scene }, 15000);
      } catch (e) {
        if (state.open) alert("曲(シーン)を開けませんでした: " + e.message);
      }
    }
  }
  function close() {
    if (!state.open) return;
    post("hide");
    state.open = false;
    root.hidden = true;
    for (const f of listeners.close) {
      try {
        f();
      } catch (_) {}
    }
  }
  // 作曲エディターにあるシーン(曲)の一覧: [{ id, name, sig, bpm, bars, cur }]
  const scenes = () => call("list", {}, 15000);
  // 曲を音(PCM)にして返す: { id, name, sig, th, pcm: { sampleRate, channels } }
  const renderScene = (id) => call("render", { id, sr: 44100 }, 180000);
  // メニューバーに「作曲」ボタンを追加（音エディターのボタンの隣）
  (function () {
    const anchor = document.querySelector("#sound_open") || document.querySelector("#scn_open");
    if (!anchor) return;
    const b = document.createElement("button");
    b.id = "composer_open";
    b.type = "button";
    b.className = "mbtn";
    b.innerHTML = (typeof ic === "function" ? ic("nv_cmp", 20) : "") + "<span>作曲</span>";
    b.title = "ピアノロール・ソングエディターで曲を作る（作曲エディター）";
    b.onclick = () => open().catch((e) => alert("作曲エディターを開けませんでした: " + e.message));
    anchor.after(b);
  })();
  global.PaintComposer = {
    open,
    close,
    ready,
    scenes,
    renderScene,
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
