/* ======================================================================
 * editor-switch.js — エディター切り替え・連携（旧 composer-editor.js ＋ prg-label.js を1つにまとめたもの）
 *
 * 中身（上から順。元の読み込み順のまま。順序・内容は変えていません）:
 *   1. composer-editor 部分 … 作曲エディターの起動・切り替え ＋ 曲を音エディターへ渡す窓口
 *   2. prg-label 部分 … 上部の紫バーのラベル・アニメーション画面との切り替え連携（React側と postMessage でやり取り）
 *
 * 各部分の境目は「ここから 〇〇.js（統合前のファイル名）」で検索できます。
 * editors.html の最後に読み込む。
 * ====================================================================== */

/* ======================================================================
 * ここから composer-editor.js（統合前のファイル名）。作曲エディターの起動・切り替え ＋ 曲を音エディターへ渡す窓口
 * ====================================================================== */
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
;

/* ======================================================================
 * ここから prg-label.js（統合前のファイル名）。上部の紫バーのラベル・アニメーション画面との切り替え連携（React側と postMessage でやり取り）
 * ====================================================================== */
/* Isolated workspace bridge: original SCN and all project formats are retained. */
(() => {
  const nav = window.PaintNav;
  const bar = document.querySelector('#mbar');
  if (!nav || !bar) return;
  let motion = false;
  const embedded = window.parent !== window;
  // file:// では origin が "null" になるため、宛先は '*'、照合は event.source で行う
  const IS_FILE = window.location.protocol === 'file:';
  const send = (data) => {
    if (embedded) window.parent.postMessage(data, IS_FILE ? '*' : window.location.origin);
  };
  const reportHeight = () => send({
    type: 'editors:bar-height',
    height: Math.ceil(bar.getBoundingClientRect().bottom),
  });
  const originalGo = nav.go.bind(nav);
  let transferring = false;
  // アニメーション画面へ移ると音エディターが閉じて選択が消えるため、閉じる直前の「選択中の音」を覚えておく。
  // （アニメーション画面の「選択中の音から」ボタンが、直前に選んでいた音を取り込めるようにする）
  let lastSoundRecord = null;
  const rememberSound = () => {
    const se = window.PaintSoundEditor;
    if (se && se.state.open) lastSoundRecord = se.state.record || null;
  };
  const progress = (message, done = false) => send({ type: 'editors:transfer-status', message, done });
  const dataURL = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(Error('素材を読み込めませんでした'));
    reader.readAsDataURL(blob);
  });
  async function transfer(source) {
    if (transferring) return;
    transferring = true;
    try {
      if (source === 'costume') {
        if (typeof C !== 'function' || !C()) throw Error('コスチュームを選択してください');
        // Commit pending bitmap strokes / text before taking an independent snapshot.
        if (typeof teEnd === 'function') teEnd();
        if (typeof bcommit === 'function') bcommit();
        const costume = C();
        const src = costume.k === 'v'
          ? await dataURL(new Blob([svg(costume)], { type: 'image/svg+xml' }))
          : flatURL(costume);
        send({ type: 'editors:asset', asset: { type: 'image', name: costume.n, src, sourceEditor: 'costume' } });
      } else {
        let pcm, name;
        if (source === 'composer') {
          progress('現在の曲をWAVへ変換しています…');
          const scenes = await window.PaintComposer.scenes();
          const current = scenes.find(scene => scene.cur) || scenes[0];
          if (!current) throw Error('先に作曲エディターで曲を作成してください');
          const rendered = await window.PaintComposer.renderScene(current.id, {
            onProgress: info => progress(`曲を変換中：${info.sec}秒経過`),
          });
          pcm = rendered.pcm;
          name = rendered.name || current.name;
        } else {
          const state = window.PaintSoundEditor.state;
          if (state.busy) throw Error('音の処理が完了するまでお待ちください');
          // 音エディターを開いていればいまの選択、閉じていれば直前まで選んでいた音を使う
          const record = state.open ? state.record : (state.record || lastSoundRecord);
          if (!record) throw Error('先に音エディターで音を選択してください');
          pcm = record.pcm;
          name = record.meta.name;
        }
        window.PaintAudio.validate(pcm);
        const src = await dataURL(new Blob([window.PaintAudio.encode(pcm)], { type: 'audio/wav' }));
        send({ type: 'editors:asset', asset: {
          type: 'audio', name, src, sourceEditor: source,
          duration: window.PaintAudio.length(pcm) / pcm.sampleRate,
        } });
      }
      goMotion();
    } catch (error) {
      progress(error.message || String(error), true);
      if (!motion) alert(error.message || String(error));
    } finally { transferring = false; }
  }
  async function receiveAsset(message) {
    try {
      if (typeof message.src !== 'string' || !/^data:(image\/png|audio\/)/.test(message.src)) throw Error('対応していない素材です');
      const blob = await (await fetch(message.src)).blob();
      if (message.target === 'costume') {
        nav.go('costume');
        // New vector costume with an embedded PNG; never paint over an existing costume.
        add('v');
        C().n = String(message.name || 'アニメーションフレーム');
        const input = document.querySelector('#imp');
        input.onchange({ target: { files: [new File([blob], C().n, { type: 'image/png' })], value: '' }, __s: 1 });
      } else if (message.target === 'sound') {
        const pcm = await window.PaintAudio.decode(new Uint8Array(await blob.arrayBuffer()));
        nav.go('costume');
        await window.PaintSoundEditor.addPcm(pcm, String(message.name || 'アニメーション音声'));
      } else throw Error('受け渡し先が不明です');
      progress('素材をコピーしました。編集後は「アニメーションへ送る」で再送信できます。', true);
    } catch (error) {
      progress(error.message || String(error), true);
      alert(error.message || String(error));
    }
  }
  const goMotion = () => {
    if (!embedded) return;
    rememberSound();
    originalGo('costume');
    motion = true;
    const title = bar.querySelector('.mt');
    if (title) title.textContent = 'アニメーションエディター';
    sync();
    reportHeight();
    send({ type: 'editors:workspace', workspace: 'motion' });
  };
  const leaveMotion = () => {
    motion = false;
    const title = bar.querySelector('.mt');
    if (title) title.textContent = 'コスチュームエディター';
    sync();
    send({ type: 'editors:workspace', workspace: 'legacy' });
  };
  nav.list.forEach(entry => {
    if (entry[0] === 'anim') {
      entry[2] = 'プログラミング（PRG）';
      entry[3] = '既存のブロック・プログラミングエディター';
    }
  });
  if (embedded) nav.list.push(['motion', 'sc_film', 'アニメーション', 'タイムライン型アニメーションエディター']);
  nav.go = (target) => {
    if (target === 'motion') return goMotion();
    rememberSound();
    leaveMotion();
    return originalGo(target);
  };
  const makeButton = (id, label, action) => {
    const button = document.createElement('button');
    button.id = id;
    button.type = 'button';
    button.className = 'mbtn';
    button.textContent = label;
    button.style.minHeight = '44px';
    button.setAttribute('aria-label', `${label}に切り替え`);
    button.onclick = action;
    return button;
  };
  const prg = document.querySelector('#scn_open');
  const costume = makeButton('motion_costume', 'コスチューム', () => nav.go('costume'));
  if (prg) prg.before(costume); else bar.append(costume);
  if (embedded) {
    const launch = makeButton('motion_open', 'アニメーション', goMotion);
    if (prg) prg.after(launch); else bar.append(launch);
    const sendCurrent = makeButton('motion_send', 'アニメーションへ送る', () => {
      transfer(window.PaintComposer?.state.open ? 'composer' : window.PaintSoundEditor?.state.open ? 'sound' : 'costume');
    });
    bar.append(sendCurrent);
  }
  // Existing menu launchers retain their handlers; leave the motion overlay first.
  bar.addEventListener('click', event => {
    if (event.target.closest('#motion_open, #motion_costume')) return;
    if (motion) leaveMotion();
  }, true);
  function sync() {
    if (embedded) document.querySelectorAll('.pe-nav').forEach(container => {
      if (container.querySelector('[data-motion-send]')) return;
      const button = makeButton('', 'アニメーションへ送る', () => {
        transfer(container.closest('#composer') ? 'composer' : container.closest('#sound-editor') ? 'sound' : 'costume');
      });
      button.className = `${container.firstElementChild?.className || ''} motion-send`;
      button.dataset.motionSend = 'true';
      container.append(button);
    });
    const label = document.querySelector('#scn_open span');
    if (label && label.textContent !== 'プログラミング（PRG）') label.textContent = 'プログラミング（PRG）';
    document.querySelectorAll('.sc-title').forEach(el => {
      if (el.textContent === 'アニメーションエディター') el.textContent = 'プログラミング（PRG）';
    });
    document.querySelectorAll('[data-nav="anim"] span').forEach(el => {
      if (el.textContent !== 'プログラミング（PRG）') el.textContent = 'プログラミング（PRG）';
    });
    const launch = document.querySelector('#motion_open');
    if (launch) {
      launch.classList.toggle('on', motion);
      launch.setAttribute('aria-pressed', String(motion));
    }
  }
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  new ResizeObserver(reportHeight).observe(bar);
  window.addEventListener('resize', reportHeight);
  window.addEventListener('message', event => {
    if ((!IS_FILE && event.origin !== window.location.origin) || event.source !== window.parent) return;
    if (event.data?.type === 'editors:open-motion') goMotion();
    if (event.data?.type === 'editors:request-asset') transfer(event.data.source);
    if (event.data?.type === 'editors:receive-asset') receiveAsset(event.data);
  });
  sync();
  reportHeight();
  send({ type: 'editors:ready' });
})();
;
