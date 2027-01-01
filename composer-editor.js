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
  // ms: 「何の連絡もない」状態がこれだけ続いたら失敗にする（変換中は枠から1秒ごとに連絡が来るので、その都度リセット）
  // maxMs: 連絡が来ていても、これを超えたら失敗にする（動かなくなったままの待ちぼうけを防ぐ）
  const rpc = (method, args, ms = 30000, onProgress, maxMs = 0) =>
    new Promise((resolve, reject) => {
      const id = ++rpcSeq;
      const w = { resolve, reject, timer: 0, maxTimer: 0, onProgress };
      const fail = (msg) => {
        rpcWait.delete(id);
        clearTimeout(w.timer);
        clearTimeout(w.maxTimer);
        // 枠はまだ変換を続けているかもしれないので、こちらから重ねて変換し直さない（fatal）
        reject(Object.assign(Error(msg), { fatal: true }));
      };
      w.arm = () => {
        clearTimeout(w.timer);
        w.timer = setTimeout(() => fail("作曲エディターから返事がありません。もう一度お試しください"), ms);
      };
      w.arm();
      if (maxMs) w.maxTimer = setTimeout(() => fail("曲の変換に時間がかかりすぎました"), maxMs);
      rpcWait.set(id, w);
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
  // 画面を離れている間も、変換中は枠を「見えないだけ」で残す（display:none だと、ブラウザによっては処理が極端に遅くなったり止まったりするため）
  let pending = 0;
  const parkRoot = () => {
    if (state.open || !root) return;
    if (pending > 0) {
      root.hidden = false;
      root.classList.add("cp-bg");
    } else {
      root.classList.remove("cp-bg");
      root.hidden = true;
    }
  };
  async function call(method, args, ms, onProgress, maxMs) {
    build();
    pending++;
    parkRoot();
    try {
      await ready();
      return await rpc(method, args, ms, onProgress, maxMs);
    } finally {
      pending--;
      parkRoot();
    }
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
      clearTimeout(w.maxTimer);
      m.ok ? w.resolve(m.value) : w.reject(Object.assign(Error(m.error || "作曲エディターでエラーが起きました"), { fatal: !!m.fatal }));
    } else if (m.type === "rpc-progress") {
      const w = rpcWait.get(m.id);
      if (!w) return;
      w.arm();
      try {
        w.onProgress?.(m);
      } catch (_) {}
    } else if (m.type === "chrome-ready") {
      root.querySelector(".cp-menus").hidden = false;
    } else if (m.type === "project-name") {
      root.querySelector(".cp-project b").textContent = String(m.name || "BGM");
    } else if (m.type === "jk-list") {
      // ジャケット用: コスチュームエディターの一覧を渡す
      try {
        post("jk-list", { list: global.CEIO.fontList() });
      } catch (err) {
        post("jk-list", { list: [], error: "コスチュームの一覧を取得できませんでした: " + err.message });
      }
    } else if (m.type === "jk-get") {
      // ジャケット用: 選んだコスチュームの画像を渡す
      Promise.resolve()
        .then(() => global.CEIO.fontAsset(m.i, m.j))
        .then((a) => post("jk-asset", { data: a.data, ext: a.ext }))
        .catch((err) => post("jk-asset", { error: "コスチュームを取り込めませんでした: " + err.message }));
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
    // 作曲エディターのメニュー(ファイル・編集…)と作品名を、この紫バーに並べる。中身のドロップダウンは枠の中で開く
    const menus = document.createElement("nav");
    menus.className = "cp-menus";
    menus.hidden = true;
    menus.innerHTML =
      [["project", "ファイル"], ["edit", "編集"], ["view", "表示"], ["tools", "ツール"], ["help", "ヘルプ"]]
        .map(([k, n]) => `<button type="button" data-menu="${k}">${n}</button>`)
        .join("") + `<span class="cp-project">PROJECT <b></b></span>`;
    root.querySelector(".cp-header").append(menus);
    document.body.append(root);
    frame = root.querySelector("iframe");
    menus.addEventListener("click", (e) => {
      const b = e.target.closest("[data-menu]");
      if (b) post("menu", { key: b.dataset.menu, x: b.getBoundingClientRect().left - frame.getBoundingClientRect().left });
    });
    root.querySelector(".cp-header").addEventListener("pointerdown", (e) => {
      if (!e.target.closest("[data-menu]")) post("menu-close");
    });
    note = root.querySelector(".cp-note");
    // この画面にフォーカスがあるときのキー操作が、背後のエディターのショートカットへ渡らないようにする
    for (const t of ["keydown", "keyup"]) root.addEventListener(t, (e) => e.stopPropagation());
    frame.addEventListener("load", () => {
      state.loaded = true;
      post("chrome");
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
    root.classList.remove("cp-bg");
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
    parkRoot();
    for (const f of listeners.close) {
      try {
        f();
      } catch (_) {}
    }
  }
  // 作曲エディターにあるシーン(曲)の一覧: [{ id, name, sig, bpm, bars, cur }]
  const scenes = () => call("list", {}, 15000);
  // 曲を音(PCM)にして返す: { id, name, sig, th, pcm: { sampleRate, channels } }
  // 長い曲ほど軽く作る: 曲の長さで最初の音質（サンプルレート）を決め、失敗したら一段ずつ軽くして必ず最後までやり直す
  //   opts.onProgress({ sec, sr, attempt }) … 変換中の経過（秒）を知らせる
  async function renderScene(id, opts = {}) {
    let secs = 0;
    try {
      const sc = (await scenes()).find((s) => s.id === id);
      if (sc && sc.bpm > 0) secs = ((sc.bars * 4) * 60) / sc.bpm;
    } catch (_) {}
    const ladder = secs > 300 ? [22050] : secs > 120 ? [32000, 22050] : [44100, 32000, 22050];
    let lastErr;
    for (let i = 0; i < ladder.length; i++) {
      const sr = ladder[i];
      try {
        const r = await call(
          "render",
          { id, sr },
          90000,
          (m) => opts.onProgress?.({ sec: m.sec || 0, sr, attempt: i }),
          420000,
        );
        r.sr = sr;
        return r;
      } catch (e) {
        lastErr = e;
        if (e.fatal || i === ladder.length - 1) throw e;
        opts.onProgress?.({ sec: 0, sr: ladder[i + 1], attempt: i + 1, retry: true });
      }
    }
    throw lastErr;
  }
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
    call,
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
