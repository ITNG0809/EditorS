/* ======================================================================
 * sound-editor.js — 音エディター（旧 sound-editor.js ＋ video-audio-extract.js を1つにまとめたもの）
 *
 * 中身（上から順。元の読み込み順のまま。順序・内容は変えていません）:
 *   1. sound-editor 部分 … 音エディターの画面
 *   2. video-audio-extract 部分 … 動画音声抽出の画面と処理（＋ MP4/MOVの音声トラックだけを読み出す部品）
 *
 * 各部分の境目は「ここから 〇〇.js（統合前のファイル名）」で検索できます。
 * animation.js の後に読み込む（本体の SCN / SPS などに接続するため）。
 * ====================================================================== */

/* ======================================================================
 * ここから sound-editor.js（統合前のファイル名）。音エディターの画面
 * ====================================================================== */
(function (global) {
  "use strict";
  const audio = global.PaintAudio,
    q = (s) => root.querySelector(s);
  const state = {
    open: false,
    owner: null,
    record: null,
    clipboard: null,
    busy: false,
    generation: 0,
    worker: null,
    preview: null,
    frame: 0,
    anchor: 0,
    drag: false,
    syncing: false,
  };
  const records = new WeakMap(),
    waveforms = new WeakMap();
  let root, entry;
  // ---- 作曲エディターの曲を「音」にしたもの（meta.song = { id, sig, th, edited }）----
  //   id: 作曲エディターのシーンのid / sig: 変換した時点の曲の印（今の曲と違えば「更新あり」）
  //   th: 特殊な見た目用の音符の要約 / edited: 音エディターで波形を編集したか（編集済みは自動更新しない）
  const songs = { list: null, error: "", loading: null, panel: false, hooked: false };
  const songOf = (meta) => (meta?.song && songs.list ? songs.list.find((s) => s.id === meta.song.id) : null);
  const songStale = (meta) => {
    const sc = songOf(meta);
    return !!sc && sc.sig !== meta.song.sig;
  };
  const SONG_COLORS = ["#4C97FF", "#CF63CF", "#FFAB19", "#59C059", "#9966FF", "#FF6680", "#5CB1D6", "#FF8C1A"];
  const frames = (pcm) => audio.length(pcm),
    seconds = (pcm) => frames(pcm) / pcm.sampleRate;
  const time = (n) => (Number.isFinite(n) ? n.toFixed(2) : "0.00");
  const assetKey = (meta) => meta.md5ext || meta.assetId + "." + meta.dataFormat;
  const sounds = (owner) => owner?.ex?.sounds || [];
  Object.assign(IC, {
    snd_wave: '<path d="M3 10v4M7 6v12M12 3v18M17 7v10M21 10v4"/>',
    snd_video: '<rect x="3" y="5" width="12" height="14" rx="2"/><path d="m15 10 6-3v10l-6-3"/>',
    snd_play: '<path d="m8 5 11 7-11 7z"/>',
    snd_stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    snd_speed: '<path d="m3 5 8 7-8 7zm10 0 8 7-8 7z"/>',
    snd_pitch:
      '<path d="M9 18V5l11-2v13M9 8l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>',
    snd_undo: '<path d="M9 6 4 11l5 5M4 11h10a6 6 0 0 1 0 12" transform="translate(0 -3)"/>',
    snd_redo: '<path d="m15 6 5 5-5 5m5-5H10a6 6 0 0 0 0 12" transform="translate(0 -3)"/>',
  });
  const icon = (name) => ic(name, 18);
  const button = (action, label, i, cls = "") =>
    `<button type="button" data-action="${action}" class="${cls}" aria-label="${label}">${i ? icon(i) : ""}<span>${label}</span></button>`;
  // 音の加工パネル用の小さな部品（core.js の「sound-effects」部分 の加工を呼ぶ）
  const fxNum = (id, group, label, value, min, max, step, unit, placeholder = "") =>
    `<label class="se-mini">${label}<input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${value}" placeholder="${placeholder}" aria-label="${group}の${label}（${unit}）">${unit}</label>`;
  const fxApplyButton = (action, group) =>
    `<button type="button" data-action="${action}" class="primary" aria-label="${group}を適用"><span>適用</span></button>`;
  function status(message, error = false) {
    if (!root) return;
    const node = q(".se-status");
    node.textContent = message;
    node.classList.toggle("error", error);
  }
  function hasSelection() {
    const r = state.record;
    return r && r.end > r.start;
  }
  function range(allWhenEmpty = true) {
    const r = state.record;
    return hasSelection()
      ? [r.start, r.end]
      : allWhenEmpty
        ? [0, frames(r.pcm)]
        : [r.start, r.start];
  }
  function build() {
    if (root) return;
    root = document.createElement("section");
    root.id = "sound-editor";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "音エディター");
    root.innerHTML = `
      <header class="se-header">
        <h1>音エディター</h1>
        <label>編集するスプライト<select id="se_owner" aria-label="編集するスプライト"></select></label>
      </header>
      <div class="se-body">
        <aside class="se-sidebar">
          <div class="se-library-title"><strong>音のライブラリ</strong><span class="se-count">0</span></div>
          <div class="se-list" role="listbox" aria-label="音の一覧"></div>
          ${button("import", "音を読み込む", "plus", "primary se-import")}
          ${button("video-extract", "動画から音声を抽出", "snd_video", "se-import se-video")}
          ${button("song-panel", "作曲エディターの曲を追加", "nv_cmp", "se-import se-song")}
          <div class="se-songs" hidden></div>
          <input id="se_file" type="file" hidden multiple accept="audio/*,.mp3,.wav,.ogg,.oga,.m4a,.aac,.flac,.aif,.aiff,.webm,.mp4,.sprite3,.sb3,.zip">
          <p class="se-import-note">MP3 / WAV / OGG / M4A / FLAC など<br>sprite3・sb3内の音にも対応<br>1ファイル64 MB・音の長さ10分まで</p>
        </aside>
        <main class="se-main">
          <div class="se-empty">
            ${icon("snd_wave")}<h2>音を、思いどおりに。</h2>
            <p>音を読み込むか、左のライブラリから選んでください。<br>波形の編集から、音程とスピードの調整まで。</p>
            ${button("import", "最初の音を読み込む", "plus", "primary")}${button("video-extract", "動画から音声を抽出", "snd_video")}
          </div>
          <div class="se-workspace" hidden>
            <div class="se-heading">
              <div class="se-title"><span class="se-eyebrow">SOUND EDITOR</span>
                <input id="se_name" type="text" aria-label="音の名前" maxlength="80" spellcheck="false">
                <div class="se-meta"></div>
              </div>
              <div class="se-actions">
                ${button("undo", "元に戻す", "snd_undo")}${button("redo", "やり直す", "snd_redo")}
                ${button("export", "WAVを書き出す", "save")}
                ${button("delete-sound", "音を削除", "del", "danger")}
              </div>
            </div>
            <div class="se-song-bar" hidden>
              <span class="se-song-tag">${icon("nv_cmp")}曲</span>
              <span class="se-song-name"></span>
              <span class="se-song-state"></span>
              <span class="se-song-btns">${button("song-edit", "曲を編集", "nv_cmp")}${button("song-sync", "曲から作り直す", "snd_redo")}${button("song-keep", "このまま使う", "")}</span>
            </div>
            <div class="se-wave-card" style="margin-top:24px">
              <div class="se-wave-tools">
                ${button("play", "再生", "snd_play", "primary")}${button("stop", "停止", "snd_stop")}
                <span class="se-time">0.00 / 0.00 秒</span>
                <span class="se-hint">ドラッグで範囲選択 · クリックで挿入位置を指定</span>
              </div>
              <div class="se-canvas-wrap">
                <canvas id="se_wave" tabindex="0" role="img" aria-label="音の波形。開始と終了の数値入力でも範囲選択できます"></canvas>
                <div class="se-ruler"></div>
              </div>
              <div class="se-selection">
                <label>開始<input id="se_start" type="number" step="0.01" min="0" aria-label="選択開始（秒）">秒</label>
                <label>終了<input id="se_end" type="number" step="0.01" min="0" aria-label="選択終了（秒）">秒</label>
                <span class="se-selected"></span>${button("select-all", "すべて選択", "")}
              </div>
            </div>
            <div class="se-edit-bar" style="margin-top:16px">
              ${button("cut", "切り取り", "scissors")}${button("copy", "コピー", "copy")}${button("paste", "貼り付け", "paste")}
              <span class="se-divider"></span>${button("remove", "選択範囲を削除", "del")}${button("trim", "選択範囲だけ残す", "")}
            </div>
            <div class="se-effects" style="margin-top:24px">
              <section class="se-effect se-engine" style="grid-column:1/-1">
                <h2>${icon("snd_wave")}スピード・音程の処理方法</h2>
                <p>下の「スピード」「音程」に共通の設定です。音の種類に合う処理を選ぶと、音質がよくなります（おまかせなら自動で選びます）。</p>
                <div class="se-engine-row">
                  <label>音の種類<select id="se_material" aria-label="音の種類">
                    <option value="auto" selected>おまかせ（自動判定）</option><option value="voice">声・ナレーション</option>
                    <option value="instrument">楽器・単音</option><option value="bgm">BGM・曲</option><option value="sfx">効果音</option>
                  </select></label>
                  <label>品質<select id="se_quality" aria-label="処理の品質">
                    <option value="fast">高速（軽い・確認用）</option><option value="standard" selected>標準</option><option value="high">高品質（時間がかかる）</option>
                  </select></label>
                  <label>エンジン<select id="se_engine" aria-label="処理エンジン">
                    <option value="auto" selected>高品質エンジン（おすすめ）</option><option value="wsola">時間領域（WSOLA）</option>
                    <option value="pv">周波数領域（位相ボコーダー）</option><option value="soundtouch2">SoundTouch（調整版）</option><option value="soundtouch">従来（これまでと同じ SoundTouch）</option>
                  </select></label>
                </div>
              </section>
              <section class="se-effect">
                <h2>${icon("snd_speed")}スピード</h2>
                <p>音程はそのまま、速く・ゆっくりに。<br>選択範囲がないときは音全体に適用します。</p>
                <div class="se-effect-controls">
                  <select id="se_tempo" aria-label="速度の倍率">
                    <option value=".25">0.25倍</option><option value=".5">0.5倍</option><option value=".75">0.75倍</option>
                    <option value="1.25" selected>1.25倍</option><option value="1.5">1.5倍</option><option value="2">2倍</option><option value="4">4倍</option>
                  </select>${button("tempo", "適用する", "", "primary")}
                </div>
              </section>
              <section class="se-effect">
                <h2>${icon("snd_pitch")}音程</h2>
                <p>速さと長さはそのまま、高く・低く。<br>12半音で1オクターブ変化します。</p>
                <div class="se-effect-controls">
                  <select id="se_pitch" aria-label="音程の変化">
                    <option value="-24">−24半音（2オクターブ下）</option><option value="-12">−12半音（1オクターブ下）</option>
                    <option value="-7">−7半音</option><option value="-5">−5半音</option><option value="-2">−2半音</option><option value="-1">−1半音</option>
                    <option value="1" selected>＋1半音</option><option value="2">＋2半音</option><option value="5">＋5半音</option>
                    <option value="7">＋7半音</option><option value="12">＋12半音（1オクターブ上）</option><option value="24">＋24半音（2オクターブ上）</option>
                  </select>${button("pitch", "適用する", "", "primary")}
                </div>
              </section>
            </div>
            <section class="se-fx" aria-label="音の加工">
              <div class="se-fx-quick">
                <strong>音の加工</strong>
                ${button("fx-fadeIn", "フェードイン", "")}${button("fx-fadeOut", "フェードアウト", "")}
                ${fxNum("se_fade", "フェード", "長さ", "", 0, 600, 0.1, "秒", "全体")}
                <span class="se-divider"></span>
                ${button("fx-reverse", "逆再生", "")}${button("fx-normalize", "ノーマライズ", "")}${button("fx-silence", "選択範囲を無音に", "")}
              </div>
              <span class="se-fx-note">選択範囲があればその範囲に、なければ音全体に適用します。エコー・リバーブは余韻のぶん長くなります。</span>
              <div class="se-fx-grid">
                <div class="se-fx-row" title="音を大きく・小さく（dB）。+6dBでおよそ2倍">
                  <b>音量</b>${fxNum("se_gain", "音量", "変化", 6, -30, 30, 1, "dB")}${fxApplyButton("fx-gain", "音量")}
                </div>
                <div class="se-fx-row" title="間隔：エコーが返ってくるまでの時間／減衰：1回ごとに残る音の割合／強さ：最初のエコーの大きさ">
                  <b>エコー</b>${fxNum("se_echo_ms", "エコー", "間隔", 300, 20, 2000, 10, "ms")}${fxNum("se_echo_decay", "エコー", "減衰", 50, 5, 90, 5, "%")}${fxNum("se_echo_level", "エコー", "強さ", 50, 5, 100, 5, "%")}${fxApplyButton("fx-echo", "エコー")}
                </div>
                <div class="se-fx-row" title="広さ：部屋の大きさ（大きいほど余韻が長い）／強さ：残響の大きさ">
                  <b>リバーブ</b>${fxNum("se_rev_room", "リバーブ", "広さ", 50, 0, 100, 5, "%")}${fxNum("se_rev_level", "リバーブ", "強さ", 30, 0, 100, 5, "%")}${fxApplyButton("fx-reverb", "リバーブ")}
                </div>
                <div class="se-fx-row" title="周波数より上（ローパス）／下（ハイパス）をカット、または周りだけ残す（バンドパス）">
                  <b>フィルター</b><select id="se_filter_type" aria-label="フィルターの種類"><option value="lowpass">ローパス（こもらせる）</option><option value="highpass">ハイパス（低音を削る）</option><option value="bandpass">バンドパス（電話風）</option></select>${fxNum("se_filter_freq", "フィルター", "周波数", 1000, 50, 18000, 50, "Hz")}${fxApplyButton("fx-filter", "フィルター")}
                </div>
                <div class="se-fx-row" title="声や音色を変える。強さが大きいほど変化が大きくなります">
                  <b>変化</b><select id="se_voice_type" aria-label="声や音色の変化の種類"><option value="robot">ロボット声</option><option value="vibrato">ビブラート</option><option value="tremolo">トレモロ</option><option value="distort">ひずみ</option><option value="crush">8bit風</option></select>${fxNum("se_voice_amount", "変化", "強さ", 50, 1, 100, 5, "%")}${fxApplyButton("fx-voice", "変化")}
                </div>
              </div>
            </section>
          </div>
          <footer class="se-footer">
            <span class="se-status" role="status" aria-live="polite"></span>
            ${button("cancel", "処理をキャンセル", "")}
            ${button("save-project", "音を含めてプロジェクト保存", "save")}
            ${button("save-slots", "サイトに保存・読み込み", "save")}
          </footer>
        </main>
      </div>`;
    if (global.PaintNav) root.querySelector(".se-header h1").after(global.PaintNav.make("sound", ""));
    document.body.append(root);
    root.addEventListener("click", (event) => {
      const node = event.target.closest("[data-action]"),
        action = node?.dataset.action;
      if (action)
        Promise.resolve(actions[action]?.(node)).catch((error) => status(error.message, true));
    });
    q("#se_owner").onchange = () => selectOwner(SPS[Number(q("#se_owner").value)]);
    loadEnginePrefs();
    q("#se_file").onchange = (event) => {
      const files = [...event.target.files];
      event.target.value = "";
      importFiles(files).catch((error) => status(error.message, true));
    };
    q("#se_name").onchange = rename;
    for (const id of ["se_start", "se_end"])
      q("#" + id).onchange = () => {
        if (!state.record || state.busy) return;
        const r = state.record,
          n = frames(r.pcm),
          rate = r.pcm.sampleRate;
        const a = Math.min(n, Math.max(0, Math.round(Number(q("#se_start").value) * rate) || 0));
        const b = Math.min(n, Math.max(0, Math.round(Number(q("#se_end").value) * rate) || 0));
        select(Math.min(a, b), Math.max(a, b));
      };
    const canvas = q("#se_wave");
    const point = (e) =>
      Math.round(
        Math.max(
          0,
          Math.min(1, (e.clientX - canvas.getBoundingClientRect().left) / canvas.clientWidth),
        ) * frames(state.record.pcm),
      );
    canvas.onpointerdown = (e) => {
      if (!state.record || state.busy) return;
      e.preventDefault();
      stopPreview();
      canvas.focus();
      state.anchor = point(e);
      state.drag = true;
      canvas.setPointerCapture(e.pointerId);
      select(state.anchor, state.anchor);
    };
    canvas.onpointermove = (e) => {
      if (!state.drag || !state.record) return;
      const p = point(e);
      select(Math.min(p, state.anchor), Math.max(p, state.anchor));
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      state.drag = false;
    };
    new ResizeObserver(draw).observe(canvas);
    global.addEventListener("keydown", keyboard, true);
    update();
  }
  function ownerOptions() {
    const select = q("#se_owner");
    select.replaceChildren();
    SPS.forEach((owner, i) => {
      const option = document.createElement("option");
      option.value = i;
      option.textContent = owner.stage ? "ステージ" : owner.n;
      option.selected = owner === state.owner;
      select.append(option);
    });
  }
  async function selectOwner(owner) {
    cancel();
    stopPreview();
    state.owner = owner;
    state.record = null;
    ownerOptions();
    renderList();
    update();
    renderSongPanel();
    if (sounds(owner).some((m) => m.song) && !songs.list) refreshSongs().catch(() => {});
    if (sounds(owner).length) await selectSound(sounds(owner)[0]);
    else
      status(
        "音はスプライトごとに保存されます。MP3等を読み込むか、音を含むScratchファイルを開いてください。",
      );
  }
  function renderList() {
    const list = q(".se-list");
    list.replaceChildren();
    const items = sounds(state.owner);
    q(".se-count").textContent = items.length;
    for (const meta of items) {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "option");
      b.setAttribute("aria-selected", String(state.record?.meta === meta));
      b.disabled = state.busy;
      b.innerHTML = `<span class="se-sound-icon">${icon(meta.song ? "nv_cmp" : "snd_wave")}</span><span class="se-sound-label"><b></b><small></small></span>`;
      b.querySelector("b").textContent = meta.name;
      b.querySelector("small").textContent = meta.song
        ? `${time((meta.sampleCount || 0) / (meta.rate || 44100))} 秒 · 曲${songStale(meta) ? " · 更新あり" : ""}`
        : `${time((meta.sampleCount || 0) / (meta.rate || 44100))} 秒 · ${(meta.dataFormat || "audio").toUpperCase()}`;
      if (meta.song) {
        b.classList.add("se-song-item");
        const badge = document.createElement("em");
        badge.className = "se-song-badge";
        badge.textContent = "曲";
        b.append(badge);
      }
      b.onclick = () => selectSound(meta).catch((error) => status(error.message, true));
      list.append(b);
    }
  }
  async function recordFor(owner, meta) {
    const key = assetKey(meta),
      bytes = owner.snd?.[key];
    let map = records.get(owner);
    if (!map) {
      map = new Map();
      records.set(owner, map);
    }
    let record = map.get(meta);
    if (record?.bytes === bytes) return record;
    const pcm = await audio.decode(bytes);
    record = { owner, meta, bytes, pcm, start: 0, end: frames(pcm), undo: [], redo: [] };
    map.set(meta, record);
    return record;
  }
  async function selectSound(meta) {
    cancel();
    stopPreview();
    state.record = null;
    const generation = state.generation,
      owner = state.owner;
    state.busy = true;
    status("音を読み込み中…");
    update();
    renderList();
    try {
      const record = await recordFor(owner, meta);
      if (generation !== state.generation || !state.open) return;
      state.record = record;
      status(
        "波形をドラッグして編集できます。変更はプロジェクトへ反映されます。保存には音を含むプロジェクト保存を使ってください。",
      );
    } catch (error) {
      if (generation === state.generation) status(error.message, true);
    } finally {
      if (generation === state.generation) {
        state.busy = false;
        update();
        renderList();
      }
    }
    if (meta.song && generation === state.generation && state.record?.meta === meta) songCheck(meta);
  }
  function update() {
    if (!root) return;
    const r = state.record;
    q(".se-empty").hidden = !!r;
    q(".se-workspace").hidden = !r;
    root.setAttribute("aria-busy", String(state.busy));
    for (const node of root.querySelectorAll("button,select,input")) {
      const action = node.dataset.action;
      node.disabled = state.busy && !["cancel", "close"].includes(action);
    }
    q('[data-action="cancel"]').hidden = !state.busy;
    if (r) {
      if (document.activeElement !== q("#se_name")) q("#se_name").value = r.meta.name;
      q(".se-meta").textContent =
        `${time(seconds(r.pcm))} 秒  /  ${(r.pcm.sampleRate / 1000).toFixed(1)} kHz  /  ${r.pcm.channels.length === 1 ? "モノラル" : "ステレオ"}  /  ${(r.meta.dataFormat || "audio").toUpperCase()}`;
      q('[data-action="undo"]').disabled ||= !r.undo.length;
      q('[data-action="redo"]').disabled ||= !r.redo.length;
      q('[data-action="paste"]').disabled ||= !state.clipboard;
      for (const a of ["cut", "copy", "remove", "trim", "fx-silence"])
        q(`[data-action="${a}"]`).disabled ||= !hasSelection();
      q("#se_start").max = q("#se_end").max = seconds(r.pcm);
      q("#se_start").value = (r.start / r.pcm.sampleRate).toFixed(4);
      q("#se_end").value = (r.end / r.pcm.sampleRate).toFixed(4);
      q(".se-selected").textContent = hasSelection()
        ? `${time((r.end - r.start) / r.pcm.sampleRate)} 秒を選択`
        : "挿入位置";
    }
    updateSongBar();
    draw();
  }
  // 曲の音のときだけ、上に「曲」の帯を出す（曲を編集／曲から作り直す／更新の知らせ）
  function updateSongBar() {
    const r = state.record,
      song = r?.meta.song,
      bar = q(".se-song-bar");
    bar.hidden = !song;
    q(".se-wave-card").classList.toggle("song", !!song);
    q(".se-eyebrow").textContent = song ? "SONG SOUND" : "SOUND EDITOR";
    if (!song) return;
    const sc = songOf(r.meta),
      stale = songStale(r.meta);
    q(".se-song-name").textContent = sc ? `「${sc.name}」` : "";
    let text;
    if (songs.loading || (!songs.list && !songs.error)) text = "曲の状態を確認中…";
    else if (songs.error) text = "作曲エディターを確認できません（音としてはそのまま使えます）";
    else if (!sc)
      text = "作曲エディターにこの曲がありません。音としてはそのまま使えます（曲のファイル .bgmnp を作曲エディターで開くと、再びつながります）";
    else if (stale && song.edited) text = "曲が変更されています。この音は編集済みのため、自動では更新していません";
    else if (stale) text = "曲が変更されています";
    else if (song.edited) text = "曲から作った音に、波形の編集を加えています";
    else text = "曲と同じ内容です（作曲エディターで曲を変えると、ここも更新されます）";
    q(".se-song-state").textContent = text;
    q(".se-song-state").classList.toggle("warn", !!sc && stale);
    q('[data-action="song-edit"]').disabled ||= !sc;
    q('[data-action="song-sync"]').disabled ||= !sc;
    q('[data-action="song-keep"]').hidden = !(sc && stale && song.edited);
  }
  // 曲の音の背景に、曲の音符を小さなピアノロール風に重ねる（波形を編集するまで。編集すると位置がずれるため外す）
  function drawSongNotes(x, th, width, height, duration) {
    if (!th?.n?.length || !(duration > 0) || !(th.b > 0)) return;
    let lo = 127,
      hi = 0;
    for (const n of th.n) {
      lo = Math.min(lo, n[1]);
      hi = Math.max(hi, n[1]);
    }
    const span = Math.max(12, hi - lo + 3),
      mid = (hi + lo) / 2,
      rowH = Math.max(2, Math.min(9, (height * 0.84) / span));
    x.save();
    x.globalAlpha = 0.5;
    for (const [s, p, d, t] of th.n) {
      const px = (((s / 16) * 60) / th.b / duration) * width,
        pw = Math.max(1.5, (((d / 16) * 60) / th.b / duration) * width - 0.5),
        py = height / 2 - ((p - mid) / span) * height * 0.9 - rowH / 2;
      x.fillStyle = SONG_COLORS[t % SONG_COLORS.length];
      x.fillRect(px, py, pw, rowH);
    }
    x.restore();
  }
  function draw() {
    if (!root || root.hidden || !state.record) return;
    const canvas = q("#se_wave"),
      r = state.record,
      pcm = r.pcm,
      n = frames(pcm),
      dpr = devicePixelRatio || 1;
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const w = Math.round(width * dpr),
      h = Math.round(height * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const x = canvas.getContext("2d");
    const song = r.meta.song,
      pal = song
        ? { bg: "#fff8f1", grid: "#f7e4d4", sel: "#855cd633", mid: "#f0cdb4", wave: "#df5a45", head: "#855cd6" }
        : { bg: "#fcfbff", grid: "#eeeaf5", sel: "#a57be322", mid: "#d6c9eb", wave: "#9470d1", head: "#f18a66" };
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, width, height);
    x.fillStyle = pal.bg;
    x.fillRect(0, 0, width, height);
    x.strokeStyle = pal.grid;
    x.lineWidth = 1;
    x.beginPath();
    for (let i = 0; i <= 10; i++) {
      const p = (width * i) / 10;
      x.moveTo(p, 0);
      x.lineTo(p, height);
    }
    x.stroke();
    const a = (r.start / n) * width,
      b = (r.end / n) * width;
    if (a !== b) {
      x.fillStyle = pal.sel;
      x.fillRect(a, 0, b - a, height);
    }
    if (song && !song.edited && song.th?.n?.length) drawSongNotes(x, song.th, width, height, seconds(pcm));
    const lane = height / pcm.channels.length;
    let peaks = waveforms.get(pcm);
    if (!peaks) {
      const bins = Math.min(n, 4096);
      peaks = pcm.channels.map((channel) => {
        const lo = new Float32Array(bins),
          hi = new Float32Array(bins);
        for (let bin = 0; bin < bins; bin++) {
          const first = Math.floor((bin / bins) * n),
            last = Math.ceil(((bin + 1) / bins) * n);
          for (let i = first; i < last; i++) {
            lo[bin] = Math.min(lo[bin], channel[i]);
            hi[bin] = Math.max(hi[bin], channel[i]);
          }
        }
        return { lo, hi };
      });
      waveforms.set(pcm, peaks);
    }
    peaks.forEach(({ lo, hi }, ch) => {
      const mid = lane * (ch + 0.5),
        amplitude = lane * 0.37;
      x.strokeStyle = pal.mid;
      x.beginPath();
      x.moveTo(0, mid);
      x.lineTo(width, mid);
      x.stroke();
      x.strokeStyle = pal.wave;
      x.beginPath();
      for (let px = 0; px < width; px++) {
        const first = Math.floor((px / width) * lo.length),
          last = Math.max(first + 1, Math.ceil(((px + 1) / width) * lo.length));
        let low = 0,
          high = 0;
        for (let i = first; i < last && i < lo.length; i++) {
          low = Math.min(low, lo[i]);
          high = Math.max(high, hi[i]);
        }
        x.moveTo(px + 0.5, mid - high * amplitude);
        x.lineTo(px + 0.5, mid - low * amplitude);
      }
      x.stroke();
    });
    x.strokeStyle = "#855cd6";
    x.lineWidth = 1.5;
    x.beginPath();
    x.moveTo(a, 0);
    x.lineTo(a, height);
    if (b !== a) {
      x.moveTo(b, 0);
      x.lineTo(b, height);
    }
    x.stroke();
    let playhead = state.record.start;
    if (state.preview) {
      playhead = Math.min(
        state.preview.end,
        state.preview.start +
          (state.preview.context.currentTime - state.preview.startedAt) * pcm.sampleRate,
      );
      const p = (playhead / n) * width;
      x.strokeStyle = pal.head;
      x.beginPath();
      x.moveTo(p, 0);
      x.lineTo(p, height);
      x.stroke();
    }
    q(".se-time").textContent = `${time(playhead / pcm.sampleRate)} / ${time(seconds(pcm))} 秒`;
    const ruler = q(".se-ruler");
    if (ruler.dataset.duration !== n + ":" + pcm.sampleRate) {
      ruler.dataset.duration = n + ":" + pcm.sampleRate;
      ruler.replaceChildren();
      for (let i = 0; i <= 5; i++) {
        const label = document.createElement("span");
        label.textContent = time((seconds(pcm) * i) / 5) + "s";
        ruler.append(label);
      }
    }
  }
  function select(start, end) {
    if (!state.record) return;
    state.record.start = start;
    state.record.end = end;
    update();
  }
  function snapshot(r) {
    return { pcm: r.pcm, name: r.meta.name, start: r.start, end: r.end };
  }
  function remember(r) {
    r.undo.push(snapshot(r));
    r.redo = [];
    let size = r.undo.reduce((n, s) => n + frames(s.pcm) * s.pcm.channels.length * 4, 0);
    while (r.undo.length > 20 || (size > 96 * 1024 * 1024 && r.undo.length > 1)) {
      const old = r.undo.shift();
      size -= frames(old.pcm) * old.pcm.channels.length * 4;
    }
  }
  function store(r, pcm, name = r.meta.name) {
    if (r.meta.song && !state.syncing && pcm !== r.pcm) r.meta.song.edited = 1;
    if (name !== r.meta.name) renameReferences(r.owner, r.meta.name, name);
    const bytes = audio.encode(pcm),
      id = md5(bytes),
      key = id + ".wav",
      oldKey = assetKey(r.meta);
    r.owner.snd ||= {};
    r.owner.snd[key] = bytes;
    Object.assign(r.meta, {
      name,
      assetId: id,
      md5ext: key,
      dataFormat: "wav",
      rate: pcm.sampleRate,
      sampleCount: frames(pcm),
      format: "",
    });
    if (oldKey !== key && !sounds(r.owner).some((s) => assetKey(s) === oldKey))
      delete r.owner.snd[oldKey];
    r.pcm = pcm;
    r.bytes = bytes;
    r.start = Math.min(frames(pcm), r.start);
    r.end = Math.min(frames(pcm), r.end);
    dirty = 1;
    clearTimeout(fin.t);
    fin.t = setTimeout(bkRun, 1200);
    renderList();
    update();
  }
  function edit(pcm, start, end, message) {
    const r = state.record;
    remember(r);
    stopPreview();
    store(r, pcm);
    select(start, end);
    status(message + "（元に戻す操作が使えます）");
  }
  function copySelection() {
    if (!hasSelection() || state.busy) return;
    state.clipboard = audio.slice(state.record.pcm, state.record.start, state.record.end);
    update();
    status(
      `${time(seconds(state.clipboard))}秒をコピーしました。別の音やスプライトにも貼り付けできます。`,
    );
  }
  function removeSelection(cut = false) {
    if (!hasSelection() || state.busy) return;
    const r = state.record,
      a = r.start,
      b = r.end;
    if (cut) copySelection();
    edit(
      audio.replace(r.pcm, a, b, null),
      Math.min(a, Math.max(1, frames(r.pcm) - (b - a))),
      Math.min(a, Math.max(1, frames(r.pcm) - (b - a))),
      cut ? "切り取りました" : "削除しました",
    );
  }
  function paste() {
    if (!state.clipboard || !state.record || state.busy) return;
    const r = state.record,
      clip = audio.resample(state.clipboard, r.pcm.sampleRate);
    edit(
      audio.replace(r.pcm, r.start, r.end, clip),
      r.start,
      r.start + frames(clip),
      "貼り付けました",
    );
  }
  function history(redo) {
    const r = state.record;
    if (!r || state.busy) return;
    const from = redo ? r.redo : r.undo,
      to = redo ? r.undo : r.redo;
    const previous = from.pop();
    if (!previous) return;
    to.push(snapshot(r));
    stopPreview();
    store(r, previous.pcm, previous.name);
    select(previous.start, previous.end);
    status(redo ? "やり直しました" : "元に戻しました");
  }
  function renameReferences(owner, previous, name) {
    for (const block of Object.values(owner.ex.blocks || {})) {
      if (block?.opcode === "sound_sounds_menu" && block.fields?.SOUND_MENU?.[0] === previous) {
        block.fields.SOUND_MENU[0] = name;
      }
    }
    for (const scene of SCN.S.scenes)
      for (const o of scene.objs) {
        if (SCN.ownerOf(o.c)?.s !== owner) continue;
        const walk = (list) => {
          for (const b of list) {
            if (["sound_start", "sound_playwait"].includes(b.op) && b.in.S === previous)
              b.in.S = name;
            for (const sub of Object.values(b.c || {})) walk(sub);
          }
        };
        o.sc.forEach((s) => walk(s.b));
      }
    SCN.touch();
  }
  function rename() {
    const r = state.record;
    if (!r || state.busy) return;
    const name = q("#se_name").value.trim().slice(0, 80);
    if (!name || sounds(r.owner).some((s) => s !== r.meta && s.name === name)) {
      q("#se_name").value = r.meta.name;
      status("空の名前や、同じスプライト内で重複した名前は使えません。", true);
      return;
    }
    if (name === r.meta.name) return;
    remember(r);
    store(r, r.pcm, name);
    status("音の名前を変更しました");
  }
  const PREF_KEY = "pe.sound.engine";
  function saveEnginePrefs() {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ material: q("#se_material").value, quality: q("#se_quality").value, engine: q("#se_engine").value }));
    } catch (e) {}
  }
  function loadEnginePrefs() {
    try {
      const v = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
      for (const k of ["material", "quality", "engine"]) {
        const el = q("#se_" + k);
        if (el && [...el.options].some((o) => o.value === v[k])) el.value = v[k];
      }
    } catch (e) {}
  }
  async function effect(mode) {
    if (!state.record || state.busy) return;
    stopPreview();
    const r = state.record,
      [a, b] = range();
    const params = {
      ...(mode === "tempo" ? { tempo: Number(q("#se_tempo").value) } : { semitones: Number(q("#se_pitch").value) }),
      material: q("#se_material").value,
      quality: q("#se_quality").value,
      engine: q("#se_engine").value,
    };
    saveEnginePrefs();
    const resultLength = frames(r.pcm) - (b - a) + Math.round((b - a) / (params.tempo || 1));
    if (resultLength / r.pcm.sampleRate > audio.MAX_SECONDS)
      throw Error("処理後の音が10分を超えます。範囲を短くしてください。");
    state.busy = true;
    const generation = ++state.generation;
    update();
    renderList();
    try {
      state.worker = audio.transform(audio.slice(r.pcm, a, b), params, (p) =>
        status(`音声処理中… ${p}%`),
      );
      const pcm = await state.worker.promise;
      if (generation !== state.generation || !state.open || state.record !== r) return;
      const used = pcm.info || {};
      const result = audio.replace(r.pcm, a, b, pcm);
      remember(r);
      store(r, result);
      select(a, a + frames(pcm));
      const how = used.label ? `（${used.label}）` : "";
      status(
        (mode === "tempo"
          ? "音程を保ってスピードを変更しました。"
          : "スピードと長さを保って音程を変更しました。") + how + "変更済みの音を再生できます。",
      );
    } catch (error) {
      if (generation === state.generation) status(error.message, error.name !== "AbortError");
    } finally {
      if (generation === state.generation) {
        state.worker = null;
        state.busy = false;
        update();
        renderList();
      }
    }
  }
  // ---- 音の加工（core.js の「sound-effects」部分）。スピード/音程と同じく、元に戻す・キャンセルに対応 ----
  const FX_VOICE = { amount: "se_voice_amount" };
  const FX_INPUTS = {
    fadeIn: { seconds: "se_fade" },
    fadeOut: { seconds: "se_fade" },
    gain: { db: "se_gain" },
    echo: { delayMs: "se_echo_ms", decay: "se_echo_decay", level: "se_echo_level" },
    reverb: { room: "se_rev_room", level: "se_rev_level" },
    filter: { type: "se_filter_type", freq: "se_filter_freq" },
    robot: FX_VOICE,
    vibrato: FX_VOICE,
    tremolo: FX_VOICE,
    distort: FX_VOICE,
    crush: FX_VOICE,
  };
  async function fxApply(name) {
    if (!state.record || state.busy) return;
    if (name === "silence" && !hasSelection())
      throw Error("無音にする範囲を、波形をドラッグして選んでください。");
    stopPreview();
    const fx = audio.fx,
      r = state.record,
      [a, b] = range(),
      inputs = FX_INPUTS[name] || {},
      raw = {};
    for (const [key, id] of Object.entries(inputs)) raw[key] = q("#" + id).value;
    state.busy = true;
    const generation = ++state.generation;
    update();
    renderList();
    try {
      const job = (state.worker = fx.run(name, audio.slice(r.pcm, a, b), raw, (p) =>
        status(`${fx.label(name)}を処理中… ${p}%`),
      ));
      // 範囲外の数値は補正して、入力欄にも反映する（空欄の「全体」はそのまま）
      for (const [key, id] of Object.entries(inputs)) {
        const input = q("#" + id);
        if (input.value !== "") input.value = job.params[key];
      }
      const pcm = await job.promise;
      if (generation !== state.generation || !state.open || state.record !== r) return;
      if ((frames(r.pcm) - (b - a) + frames(pcm)) / r.pcm.sampleRate > audio.MAX_SECONDS)
        throw Error("処理後の音が10分を超えます。範囲を短くしてください。");
      const result = audio.replace(r.pcm, a, b, pcm);
      remember(r);
      store(r, result);
      select(a, a + frames(pcm));
      const longer = (frames(pcm) - (b - a)) / r.pcm.sampleRate;
      status(
        `${fx.label(name)}を適用しました。` +
          (longer > 0.01 ? `余韻のぶん${time(longer)}秒長くなりました。` : "") +
          job.notes.join("") +
          "（元に戻す操作が使えます）",
      );
    } catch (error) {
      if (generation === state.generation) status(error.message, error.name !== "AbortError");
    } finally {
      if (generation === state.generation) {
        state.worker = null;
        state.busy = false;
        update();
        renderList();
      }
    }
  }
  function cancel() {
    state.generation++;
    state.worker?.cancel();
    state.worker = null;
    state.busy = false;
    if (root) {
      status("処理をキャンセルしました。音は変更していません。");
      update();
      renderList();
    }
  }
  function stopPreview() {
    state.preview?.stop();
    state.preview = null;
    audio.stop("editor");
    cancelAnimationFrame(state.frame);
    state.frame = 0;
    draw();
  }
  async function preview() {
    if (!state.record || state.busy) return;
    if (state.preview) {
      stopPreview();
      return;
    }
    const r = state.record,
      [start, end] = range(false);
    const generation = state.generation;
    try {
      const voice = await audio.play(r.pcm, {
        start,
        end: end > start ? end : frames(r.pcm),
        guard: () => state.open && state.record === r && generation === state.generation,
      });
      state.preview = voice;
      const animate = () => {
        if (!state.preview) return;
        draw();
        state.frame = requestAnimationFrame(animate);
      };
      animate();
      voice.ended.then(() => {
        if (state.preview === voice) stopPreview();
      });
    } catch (error) {
      if (error.name !== "AbortError") status(error.message, true);
    }
  }
  async function importFiles(files) {
    if (state.busy || !files.length) return;
    stopPreview();
    const generation = ++state.generation;
    state.busy = true;
    update();
    renderList();
    let added = 0,
      last,
      failures = [];
    const owner = state.owner;
    try {
      for (const file of files) {
        if (generation !== state.generation || !state.open) return;
        if (/\.(sprite3|sb3|zip)$/i.test(file.name)) {
          await s3in(file);
          if (generation !== state.generation || !state.open) return;
          state.owner = SPS[SPI];
          ownerOptions();
          state.record = null;
          continue;
        }
        if (file.size > audio.MAX_BYTES) {
          failures.push(file.name + ": 64 MBを超えています");
          continue;
        }
        try {
          status(file.name + " を読み込み中…");
          const bytes = new Uint8Array(await file.arrayBuffer()),
            pcm = await audio.decode(bytes);
          if (generation !== state.generation || !state.open) return;
          const target = state.owner === owner ? owner : state.owner;
          const list = ((target.ex ||= {}).sounds ||= []);
          const base = file.name.replace(/\.[^.]+$/, "").slice(0, 70) || "音";
          let name = base,
            n = 2;
          while (list.some((s) => s.name === name)) name = base + " " + n++;
          const meta = { name };
          list.push(meta);
          const r = { owner: target, meta, pcm, start: 0, end: frames(pcm), undo: [], redo: [] };
          if (!records.has(target)) records.set(target, new Map());
          records.get(target).set(meta, r);
          store(r, pcm);
          last = r;
          added++;
        } catch (error) {
          failures.push(file.name + ": " + error.message);
        }
      }
    } finally {
      if (generation === state.generation) {
        state.busy = false;
        if (last?.owner === state.owner) state.record = last;
        ownerOptions();
        renderList();
        update();
        if (!state.record && sounds(state.owner).length) await selectSound(sounds(state.owner)[0]);
        status(
          failures.length
            ? failures.join("\n")
            : added
              ? `${added}個の音を読み込みました。Scratch互換WAVとして保存されます。`
              : "Scratchファイル内の音をライブラリに反映しました。",
          !!failures.length,
        );
      }
    }
  }
  // 動画音声抽出など、外部で作ったPCMを新しい音としてライブラリへ追加する（保存はWAV化して既存の仕組みへ）
  async function addPcm(pcm, name = "動画の音声") {
    if (!state.open) await open();
    if (state.busy) throw Error("音エディターが処理中です。終わってからもう一度お試しください。");
    audio.validate(pcm);
    stopPreview();
    const target = state.owner,
      list = ((target.ex ||= {}).sounds ||= []);
    const base = String(name).trim().slice(0, 70) || "音";
    let unique = base,
      n = 2;
    while (list.some((s) => s.name === unique)) unique = base + " " + n++;
    const meta = { name: unique };
    list.push(meta);
    const r = { owner: target, meta, pcm, start: 0, end: frames(pcm), undo: [], redo: [] };
    if (!records.has(target)) records.set(target, new Map());
    records.get(target).set(meta, r);
    store(r, pcm);
    state.record = r;
    ownerOptions();
    renderList();
    update();
    status(`動画から抽出した音「${unique}」を追加しました。Scratch互換WAVとして保存されます。`);
    return r;
  }
  // ---------------------------------------------------------------
  // 作曲エディターの曲 → 音
  //  ・曲(シーン)を音エディターのライブラリに「曲の音」として追加する（特殊な見た目）。中身は普通のWAVなので、編集は他の音と同じ
  //  ・曲を作曲エディターで変えると「更新あり」になる。波形を編集していない音は、選んだときに自動で最新の曲に更新する
  //  ・編集済みの音は自動では上書きしない（「曲から作り直す」を押したときだけ。元に戻す操作で戻せる）
  // ---------------------------------------------------------------
  async function refreshSongs() {
    const composer = global.PaintComposer;
    if (!composer?.scenes) {
      songs.list = null;
      songs.error = "作曲エディターを読み込めませんでした";
    } else {
      songs.loading ||= (async () => {
        try {
          songs.list = await composer.scenes();
          songs.error = "";
        } catch (e) {
          songs.list = null;
          songs.error = e.message;
        } finally {
          songs.loading = null;
        }
      })();
      update();
      await songs.loading;
    }
    if (root) {
      renderList();
      renderSongPanel();
      update();
    }
  }
  async function songCheck(meta) {
    await refreshSongs();
    autoSync(meta);
  }
  function autoSync(meta) {
    if (!state.open || state.busy || state.record?.meta !== meta || !meta.song) return;
    if (songStale(meta) && !meta.song.edited) syncSong(meta, state.owner, { auto: true }).catch(() => {});
  }
  // 曲を音に変換している間の表示（経過秒数。軽くするために音質を下げたときはそれも知らせる）
  const songProgress = (m) =>
    status(
      m.retry
        ? "うまく変換できなかったため、軽くして作り直しています…"
        : `曲を音に変換中… ${m.sec}秒経過${m.sr < 44100 ? `（軽くするため ${m.sr}Hz で変換）` : ""}（長い曲は少し時間がかかります）`,
    );
  const songNote = (info) => {
    const notes = [];
    if (info.sr && info.sr < 44100) notes.push(`長い曲のため ${info.sr}Hz で変換しました`);
    if (info.warn) notes.push(info.warn);
    return notes.length ? " " + notes.join("。") + "。" : "";
  };
  async function syncSong(meta, owner = state.owner, { auto = false } = {}) {
    if (state.busy) throw Error("音エディターが処理中です。終わってからもう一度お試しください");
    if (!meta.song) throw Error("曲の音ではありません");
    const generation = ++state.generation;
    state.busy = true;
    stopPreview();
    update();
    renderList();
    status(auto ? "曲が変更されていたため、最新の曲に更新しています…" : "曲を音に変換中…（長い曲は少し時間がかかります）");
    try {
      const info = await global.PaintComposer.renderScene(meta.song.id, { onProgress: songProgress });
      if (generation !== state.generation || !state.open) return false;
      audio.validate(info.pcm);
      const r = await recordFor(owner, meta);
      if (generation !== state.generation || !state.open) return false;
      remember(r);
      state.syncing = true;
      try {
        store(r, info.pcm);
      } finally {
        state.syncing = false;
      }
      Object.assign(meta.song, { sig: info.sig, th: info.th, edited: 0 });
      if (state.owner === owner) state.record = r;
      select(0, frames(info.pcm));
      status(
        auto
          ? `曲「${info.name}」の最新の状態に更新しました。` + songNote(info)
          : `曲「${info.name}」から音を作り直しました（元に戻す操作が使えます）。` + songNote(info),
      );
      return true;
    } catch (error) {
      if (generation === state.generation) status("曲を音にできませんでした: " + error.message, true);
      throw error;
    } finally {
      if (generation === state.generation) {
        state.busy = false;
        refreshSongs().catch(() => {});
        renderList();
        update();
      }
    }
  }
  // 作曲エディターの曲(シーン)を、今のスプライトの音として追加する。すでに追加済みなら、その音を最新の曲に作り直す
  async function addSong(sceneId) {
    if (!state.open) await open();
    if (state.busy) throw Error("音エディターが処理中です。終わってからもう一度お試しください");
    stopPreview();
    const owner = state.owner,
      list = ((owner.ex ||= {}).sounds ||= []),
      existing = list.find((m) => m.song?.id === sceneId);
    if (existing) {
      await selectSound(existing);
      if (
        existing.song.edited &&
        !(await uiConfirm(
          `音「${existing.name}」は波形を編集しています。\n最新の曲から作り直すと、編集内容は置き換わります（元に戻す操作で戻せます）。`,
          "作り直す",
        ))
      )
        return existing;
      await syncSong(existing, owner);
      return existing;
    }
    const generation = ++state.generation;
    state.busy = true;
    update();
    renderList();
    status("曲を音に変換中…（長い曲は少し時間がかかります）");
    try {
      const info = await global.PaintComposer.renderScene(sceneId, { onProgress: songProgress });
      if (generation !== state.generation || !state.open) return null;
      audio.validate(info.pcm);
      const target = state.owner === owner ? owner : state.owner,
        tlist = ((target.ex ||= {}).sounds ||= []),
        base = String(info.name || "曲").trim().slice(0, 70) || "曲";
      let name = base,
        n = 2;
      while (tlist.some((s) => s.name === name)) name = base + " " + n++;
      const meta = { name, song: { id: sceneId, sig: info.sig, th: info.th, edited: 0 } };
      tlist.push(meta);
      const r = { owner: target, meta, pcm: info.pcm, start: 0, end: frames(info.pcm), undo: [], redo: [] };
      if (!records.has(target)) records.set(target, new Map());
      records.get(target).set(meta, r);
      state.syncing = true;
      try {
        store(r, info.pcm);
      } finally {
        state.syncing = false;
      }
      state.record = r;
      ownerOptions();
      status(`曲「${info.name}」を音「${name}」として追加しました。波形の編集は他の音と同じようにできます。` + songNote(info));
      return meta;
    } catch (error) {
      if (generation === state.generation) status("曲を音にできませんでした: " + error.message, true);
      throw error;
    } finally {
      if (generation === state.generation) {
        state.busy = false;
        refreshSongs().catch(() => {});
        renderList();
        update();
      }
    }
  }
  // 左の「作曲エディターの曲を追加」の中身（曲の一覧と、追加／更新ボタン）
  function renderSongPanel() {
    if (!root) return;
    const box = q(".se-songs");
    box.hidden = !songs.panel;
    q('[data-action="song-panel"]').setAttribute("aria-expanded", String(songs.panel));
    if (!songs.panel) return;
    box.replaceChildren();
    const head = document.createElement("p");
    head.className = "se-songs-head";
    head.textContent = "作曲エディターの曲（シーン）";
    box.append(head);
    if (songs.loading || (!songs.list && !songs.error)) {
      const p = document.createElement("p");
      p.className = "se-songs-note";
      p.textContent = "作曲エディターを読み込み中…";
      box.append(p);
      return;
    }
    if (songs.error) {
      const p = document.createElement("p");
      p.className = "se-songs-note error";
      p.textContent = songs.error;
      box.append(p);
      return;
    }
    const mine = sounds(state.owner);
    for (const sc of songs.list) {
      const row = document.createElement("div"),
        label = document.createElement("span"),
        name = document.createElement("b"),
        sub = document.createElement("small"),
        go = document.createElement("button"),
        added = mine.some((m) => m.song?.id === sc.id);
      row.className = "se-songs-row";
      label.className = "se-songs-label";
      name.textContent = sc.name;
      sub.textContent = `${sc.bars} 小節 · BPM ${sc.bpm}${added ? " · 追加済み" : ""}`;
      label.append(name, sub);
      go.type = "button";
      go.dataset.action = "song-add";
      go.dataset.songId = sc.id;
      go.textContent = added ? "更新" : "追加";
      go.disabled = state.busy;
      go.setAttribute("aria-label", `曲「${sc.name}」を${added ? "最新の状態に更新" : "音として追加"}`);
      row.append(label, go);
      box.append(row);
    }
    const open = document.createElement("button");
    open.type = "button";
    open.dataset.action = "song-open-composer";
    open.textContent = "作曲エディターで曲を作る";
    box.append(open);
  }
  function hookComposer() {
    if (songs.hooked || !global.PaintComposer?.on) return;
    songs.hooked = true;
    // 作曲エディターを閉じて戻ってきたら、曲が変わっていないか確認する
    global.PaintComposer.on("close", () => {
      if (!state.open) return;
      if (!songs.panel && !sounds(state.owner).some((m) => m.song)) return;
      refreshSongs()
        .then(() => {
          const m = state.record?.meta;
          if (m?.song) autoSync(m);
        })
        .catch(() => {});
    });
  }
  function keyboard(event) {
    if (!state.open || document.querySelector("#uidlg, #video-extract:not([hidden]), #composer:not([hidden])")) return;
    const typing = event.target.matches("input,select,textarea") || event.target.isContentEditable;
    if (event.key === "Tab") {
      const nodes = [
        ...root.querySelectorAll(
          "button:not(:disabled),input:not(:disabled),select:not(:disabled),canvas",
        ),
      ].filter((n) => n.getClientRects().length);
      if (
        (event.shiftKey && document.activeElement === nodes[0]) ||
        (!event.shiftKey && document.activeElement === nodes.at(-1))
      ) {
        event.preventDefault();
        (event.shiftKey ? nodes.at(-1) : nodes[0]).focus();
      }
      event.stopImmediatePropagation();
      return;
    }
    if (typing) {
      if (event.key === "Escape") {
        event.target.blur();
        event.stopImmediatePropagation();
      }
      return;
    }
    event.stopImmediatePropagation();
    const modifier = event.ctrlKey || event.metaKey,
      key = event.key.toLowerCase();
    let action;
    if (modifier)
      action = {
        a: "select-all",
        c: "copy",
        x: "cut",
        v: "paste",
        z: event.shiftKey ? "redo" : "undo",
        y: "redo",
      }[key];
    else action = { " ": "play", delete: "remove", backspace: "remove", escape: "close" }[key];
    if (action) {
      event.preventDefault();
      Promise.resolve(actions[action]()).catch((e) => status(e.message, true));
    }
  }
  async function open() {
    build();
    spLeave();
    spSave();
    SCN.close();
    state.open = true;
    root.hidden = false;
    entry.classList.add("on");
    hookComposer();
    await selectOwner(SPS[SPI]);
    q('.se-header .pe-nav-b.on')?.focus();
  }
  function close() {
    cancel();
    stopPreview();
    state.open = false;
    state.record = null;
    root.hidden = true;
    entry.classList.remove("on");
    entry.focus();
  }
  const actions = {
    open,
    close,
    import: () => q("#se_file").click(),
    "video-extract": () => {
      if (!global.PaintVideoExtract) throw Error("動画音声抽出を読み込めませんでした");
      return global.PaintVideoExtract.open();
    },
    "song-panel": () => {
      songs.panel = !songs.panel;
      renderSongPanel();
      if (songs.panel) refreshSongs().catch(() => {});
    },
    "song-add": (node) => addSong(node?.dataset.songId),
    "song-open-composer": () => global.PaintComposer?.open(),
    "song-edit": async () => {
      const m = state.record?.meta;
      if (m?.song) await global.PaintComposer.open({ scene: m.song.id });
    },
    "song-sync": async () => {
      const r = state.record;
      if (!r?.meta.song || state.busy) return;
      if (
        r.meta.song.edited &&
        !(await uiConfirm(
          "この音には波形の編集が加わっています。\n曲から作り直すと、編集内容は置き換わります（元に戻す操作で戻せます）。",
          "作り直す",
        ))
      )
        return;
      await syncSong(r.meta, r.owner);
    },
    "song-keep": () => {
      const m = state.record?.meta,
        sc = songOf(m);
      if (!m?.song || !sc) return;
      m.song.sig = sc.sig;
      dirty = 1;
      renderList();
      update();
      status("この音のまま使います。曲とのつながりは残しています。");
    },
    copy: copySelection,
    cut: () => removeSelection(true),
    remove: () => removeSelection(false),
    paste,
    undo: () => history(false),
    redo: () => history(true),
    play: preview,
    stop: stopPreview,
    "select-all": () => {
      if (state.record && !state.busy) select(0, frames(state.record.pcm));
    },
    trim: () => {
      if (hasSelection() && !state.busy) {
        const r = state.record,
          pcm = audio.slice(r.pcm, r.start, r.end);
        edit(pcm, 0, frames(pcm), "選択範囲だけを残しました");
      }
    },
    tempo: () => effect("tempo"),
    pitch: () => effect("pitch"),
    "fx-fadeIn": () => fxApply("fadeIn"),
    "fx-fadeOut": () => fxApply("fadeOut"),
    "fx-reverse": () => fxApply("reverse"),
    "fx-normalize": () => fxApply("normalize"),
    "fx-silence": () => fxApply("silence"),
    "fx-gain": () => fxApply("gain"),
    "fx-echo": () => fxApply("echo"),
    "fx-reverb": () => fxApply("reverb"),
    "fx-filter": () => fxApply("filter"),
    "fx-voice": () => fxApply(q("#se_voice_type").value),
    cancel,
    export: () => {
      if (state.record)
        dl(
          new Blob([audio.encode(state.record.pcm)], { type: "audio/wav" }),
          safeName(state.record.meta.name) + ".wav",
        );
    },
    "save-project": () => dl(new Blob([ser()], { type: "application/json" }), "project.costume"),
    "save-slots": () => global.EditorSlots?.open(),
    "delete-sound": async () => {
      if (!state.record || state.busy) return;
      const r = state.record;
      if (
        !(await uiConfirm(
          `音「${r.meta.name}」を削除しますか？\n音を使うブロックは残ります。この削除は元に戻せません。`,
        ))
      )
        return;
      stopPreview();
      const list = sounds(r.owner),
        key = assetKey(r.meta);
      list.splice(list.indexOf(r.meta), 1);
      if (!list.some((s) => assetKey(s) === key)) delete r.owner.snd[key];
      records.get(r.owner)?.delete(r.meta);
      state.record = null;
      dirty = 1;
      await selectOwner(r.owner);
    },
  };
  entry = document.createElement("button");
  entry.id = "sound_open";
  entry.type = "button";
  entry.className = "mbtn";
  entry.innerHTML = icon("snd_wave") + "<span>音</span>";
  entry.title = "音の読み込み・波形編集・音程とスピードの調整";
  entry.onclick = () =>
    open().catch((e) => {
      build();
      status(e.message, true);
    });
  document.querySelector("#scn_open").after(entry);
  global.PaintSoundEditor = {
    open,
    close,
    importFiles,
    addPcm,
    addSong,
    selectOwner,
    selectSound,
    select,
    actions,
    get state() {
      return state;
    },
  };
})(window);
;

/* ======================================================================
 * ここから video-audio-extract.js（統合前のファイル名）。動画音声抽出の画面と処理（＋ MP4/MOVの音声トラックだけを読み出す部品）
 * ====================================================================== */
/* ================================================================
   ここから mp4-audio.js（統合前のファイル名）。MP4/MOV の音声トラックだけを読む部品
   ================================================================ */
/* MP4 / MOV の音声トラックだけを、必要な範囲だけ読み出す軽量デマルチプレクサ（動画音声抽出用）
 * 動画全体を読み込まず、moov（目次）と必要な音声サンプルだけを File.slice で読みます。
 * AAC は ADTS、MP3 は生フレーム列にして、ブラウザの decodeAudioData に渡せる形で返します。
 * 対応外の構成（断片化MP4・HE-AAC・AC-3 など）は unsupported エラーを投げ、呼び出し側が別の方式に切り替えます。 */
(function (global) {
  "use strict";
  const MAX_MOOV = 96 * 1024 * 1024;
  const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
  const unsupported = (m) => Object.assign(Error(m), { unsupported: true });
  const abortError = () => new DOMException("処理を中止しました", "AbortError");
  const ascii = (u8, p) => String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3]);
  async function readAt(file, pos, len) {
    return new Uint8Array(await file.slice(pos, Math.min(file.size, pos + len)).arrayBuffer());
  }
  function* children(u8, start = 0, end = u8.length) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let p = start;
    while (p + 8 <= end) {
      let size = dv.getUint32(p),
        hdr = 8;
      if (size === 1) {
        if (p + 16 > end) return;
        size = Number(dv.getBigUint64(p + 8));
        hdr = 16;
      } else if (size === 0) size = end - p;
      if (size < hdr || p + size > end) return;
      yield { type: ascii(u8, p + 4), start: p + hdr, end: p + size };
      p += size;
    }
  }
  const child = (u8, box, type) => {
    for (const c of children(u8, box.start, box.end)) if (c.type === type) return c;
    return null;
  };
  async function findMoov(file) {
    const head = await readAt(file, 0, 12);
    if (head.length < 8) return null;
    if (!["ftyp", "moov", "mdat", "free", "skip", "wide", "pnot"].includes(ascii(head, 4))) return null;
    let pos = 0,
      fragmented = false;
    while (pos + 8 <= file.size) {
      const h = await readAt(file, pos, 16),
        dv = new DataView(h.buffer);
      let size = dv.getUint32(0),
        hdr = 8;
      const type = ascii(h, 4);
      if (size === 1) {
        if (h.length < 16) break;
        size = Number(dv.getBigUint64(8));
        hdr = 16;
      } else if (size === 0) size = file.size - pos;
      if (size < hdr) break;
      if (type === "moof") fragmented = true;
      if (type === "moov") {
        if (size > MAX_MOOV) throw unsupported("動画の管理情報が大きすぎます");
        return { moov: await readAt(file, pos + hdr, size - hdr), fragmented };
      }
      pos += size;
    }
    return null;
  }
  const descLen = (u8, p) => {
    let n = 0,
      i = 0;
    for (; i < 4; i++) {
      const b = u8[p + i];
      n = (n << 7) | (b & 127);
      if (!(b & 128)) break;
    }
    return [n, i + 1];
  };
  function parseEsds(u8, box) {
    let p = box.start + 4;
    if (u8[p] !== 3) throw unsupported("音声設定を読み取れません");
    let [, l] = descLen(u8, p + 1);
    p += 1 + l;
    const flags = u8[p + 2];
    p += 3;
    if (flags & 0x80) p += 2;
    if (flags & 0x40) p += 1 + u8[p];
    if (flags & 0x20) p += 2;
    if (u8[p] !== 4) throw unsupported("音声設定を読み取れません");
    [, l] = descLen(u8, p + 1);
    p += 1 + l;
    const oti = u8[p];
    p += 13;
    let asc = null;
    if (u8[p] === 5) {
      const [n, k] = descLen(u8, p + 1);
      asc = u8.subarray(p + 1 + k, p + 1 + k + n);
    }
    return { oti, asc };
  }
  function parseAsc(asc) {
    let bit = 0;
    const read = (n) => {
      let v = 0;
      for (let i = 0; i < n; i++, bit++) v = (v << 1) | ((asc[bit >> 3] >> (7 - (bit & 7))) & 1);
      return v;
    };
    if (!asc || asc.length < 2) throw unsupported("AACの設定がありません");
    let aot = read(5);
    if (aot === 31) aot = 32 + read(6);
    const idx = read(4);
    if (idx === 15) throw unsupported("特殊なサンプルレートのAACです");
    const channels = read(4);
    if (aot < 1 || aot > 4) throw unsupported("HE-AACなど、この方式で扱えないAACです");
    if (!channels || channels > 7) throw unsupported("このAACのチャンネル構成には対応していません");
    return { aot, idx, channels };
  }
  function findEsds(u8, start, end) {
    for (const c of children(u8, start, end)) {
      if (c.type === "esds") return c;
      if (c.type === "wave") {
        const r = findEsds(u8, c.start, c.end);
        if (r) return r;
      }
    }
    return null;
  }
  /** AACの生フレーム列から、最小限のM4Aを作る（ftyp + moov + mdat）。esds は元の動画のものをそのまま使う */
  function buildM4a(frames, esdsBox, channels, rate) {
    const u32 = (v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    const u16 = (v) => [(v >>> 8) & 255, v & 255];
    const tag = (t) => [...t].map((c) => c.charCodeAt(0));
    const box = (t, ...parts) => {
      const body = parts.flatMap((x) => (x instanceof Uint8Array ? [...x] : x));
      return [...u32(body.length + 8), ...tag(t), ...body];
    };
    const n = frames.length,
      samples = n * 1024;
    const zeros = (k) => new Array(k).fill(0);
    const mp4a = box(
      "mp4a",
      zeros(6), u16(1), // 予約 + データ参照番号
      u16(0), u16(0), u32(0), // バージョン0
      u16(channels), u16(16), u16(0), u16(0), u32(rate * 65536),
      esdsBox,
    );
    const stsd = box("stsd", u32(0), u32(1), mp4a);
    const stts = box("stts", u32(0), u32(1), u32(n), u32(1024));
    const stsc = box("stsc", u32(0), u32(1), u32(1), u32(n), u32(1));
    const stsz = box("stsz", u32(0), u32(0), u32(n), frames.flatMap((f) => u32(f.length)));
    const build = (offset) => {
      const stco = box("stco", u32(0), u32(1), u32(offset));
      const stbl = box("stbl", stsd, stts, stsc, stsz, stco);
      const dinf = box("dinf", box("dref", u32(0), u32(1), box("url ", u32(1))));
      const minf = box("minf", box("smhd", u32(0), u16(0), u16(0)), dinf, stbl);
      const hdlr = box("hdlr", u32(0), u32(0), tag("soun"), zeros(12), [...tag("Sound"), 0]);
      const mdhd = box("mdhd", u32(0), u32(0), u32(0), u32(rate), u32(samples), u16(0x55c4), u16(0));
      const tkhd = box("tkhd", u32(7), u32(0), u32(0), u32(1), u32(0), u32(samples), zeros(8), u16(0), u16(0), u16(0x0100), u16(0),
        u32(0x10000), zeros(12), u32(0x10000), zeros(12), u32(0x40000000), u32(0), u32(0));
      const mvhd = box("mvhd", u32(0), u32(0), u32(0), u32(rate), u32(samples), u32(0x10000), u16(0x0100), u16(0), zeros(8),
        u32(0x10000), zeros(12), u32(0x10000), zeros(12), u32(0x40000000), zeros(24), u32(2));
      return box("moov", mvhd, box("trak", tkhd, box("mdia", mdhd, hdlr, minf)));
    };
    const ftyp = box("ftyp", tag("M4A "), u32(0), tag("M4A "), tag("mp42"), tag("isom"));
    const moovLen = build(0).length,
      dataStart = ftyp.length + moovLen + 8;
    const head = [...ftyp, ...build(dataStart)];
    const dataLen = frames.reduce((a, f) => a + f.length, 0);
    const out = new Uint8Array(head.length + 8 + dataLen);
    out.set(head, 0);
    out.set([...u32(dataLen + 8), ...tag("mdat")], head.length);
    let w = head.length + 8;
    for (const f of frames) {
      out.set(f, w);
      w += f.length;
    }
    return out;
  }
  /** 音声トラックを解析する。MP4でなければ null。音声トラックが無ければ { noAudio:true } */
  async function open(file) {
    const found = await findMoov(file);
    if (!found) return null;
    if (found.fragmented) throw unsupported("断片化MP4には、この方式では対応していません");
    const u8 = found.moov,
      dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const full = { start: 0, end: u8.length };
    let movieScale = 1000;
    const mvhd = child(u8, full, "mvhd");
    if (mvhd) movieScale = dv.getUint32(mvhd.start + (u8[mvhd.start] === 1 ? 20 : 12)) || 1000;
    let hasTrack = false;
    for (const trak of children(u8, 0, u8.length)) {
      if (trak.type !== "trak") continue;
      const mdia = child(u8, trak, "mdia"),
        hdlr = mdia && child(u8, mdia, "hdlr");
      if (!hdlr || ascii(u8, hdlr.start + 8) !== "soun") continue;
      hasTrack = true;
      const mdhd = child(u8, mdia, "mdhd"),
        v1 = u8[mdhd.start] === 1,
        timescale = dv.getUint32(mdhd.start + (v1 ? 20 : 12)) || 1;
      const stbl = child(u8, child(u8, mdia, "minf"), "stbl");
      const stsd = child(u8, stbl, "stsd"),
        entry = stsd.start + 8,
        format = ascii(u8, entry + 4),
        entrySize = dv.getUint32(entry);
      if (format !== "mp4a") throw unsupported(`音声形式 ${format} には、この方式では対応していません`);
      const sver = dv.getUint16(entry + 16),
        extra = sver === 1 ? 16 : sver === 2 ? 36 : 0;
      const esds = findEsds(u8, entry + 36 + extra, entry + entrySize);
      if (!esds) throw unsupported("音声設定が見つかりません");
      const { oti, asc } = parseEsds(u8, esds);
      const esdsBox = u8.slice(esds.start - 8, esds.end); // M4Aを組み立て直すときにそのまま使う
      let kind, aac;
      if ([0x40, 0x66, 0x67, 0x68].includes(oti)) {
        kind = "aac";
        aac = parseAsc(asc);
      } else if ([0x69, 0x6b].includes(oti)) kind = "mp3";
      else throw unsupported("この音声コーデックには、この方式では対応していません");
      // サンプル表
      const stts = child(u8, stbl, "stts"),
        stsc = child(u8, stbl, "stsc"),
        stsz = child(u8, stbl, "stsz"),
        stco = child(u8, stbl, "stco") || child(u8, stbl, "co64");
      if (!stts || !stsc || !stsz || !stco) throw unsupported("サンプル表が見つかりません");
      const n = dv.getUint32(stsz.start + 8),
        constant = dv.getUint32(stsz.start + 4),
        sizes = new Uint32Array(n);
      for (let i = 0; i < n; i++) sizes[i] = constant || dv.getUint32(stsz.start + 12 + i * 4);
      const dts = new Float64Array(n + 1);
      let s = 0,
        t = 0;
      for (let e = 0, c = dv.getUint32(stts.start + 4); e < c && s < n; e++) {
        const count = dv.getUint32(stts.start + 8 + e * 8),
          delta = dv.getUint32(stts.start + 12 + e * 8);
        for (let k = 0; k < count && s < n; k++, s++) {
          dts[s] = t;
          t += delta;
        }
      }
      for (; s <= n; s++) dts[s] = t;
      const is64 = stco.type === "co64",
        chunks = dv.getUint32(stco.start + 4),
        offsets = new Float64Array(n),
        chunkOf = new Uint32Array(n),
        runs = dv.getUint32(stsc.start + 4);
      let sample = 0;
      for (let r = 0; r < runs; r++) {
        const first = dv.getUint32(stsc.start + 8 + r * 12),
          per = dv.getUint32(stsc.start + 12 + r * 12),
          last = r + 1 < runs ? dv.getUint32(stsc.start + 8 + (r + 1) * 12) - 1 : chunks;
        for (let c = first; c <= last && sample < n; c++) {
          let off = is64
            ? Number(dv.getBigUint64(stco.start + 8 + (c - 1) * 8))
            : dv.getUint32(stco.start + 8 + (c - 1) * 4);
          for (let k = 0; k < per && sample < n; k++, sample++) {
            offsets[sample] = off;
            chunkOf[sample] = c;
            off += sizes[sample];
          }
        }
      }
      if (sample < n || !n) throw unsupported("サンプル表が壊れています");
      // 編集リスト（先頭の無音・AACの先頭ずれ補正）
      let mediaTime = 0,
        delay = 0;
      const edts = child(u8, trak, "edts"),
        elst = edts && child(u8, edts, "elst");
      if (elst) {
        const ev = u8[elst.start] === 1,
          count = dv.getUint32(elst.start + 4);
        for (let e = 0; e < count; e++) {
          const p = elst.start + 8 + e * (ev ? 20 : 12);
          const dur = ev ? Number(dv.getBigUint64(p)) : dv.getUint32(p),
            mt = ev ? Number(dv.getBigInt64(p + 8)) : dv.getInt32(p + 4);
          if (mt === -1) delay += dur / movieScale;
          else {
            mediaTime = mt;
            break;
          }
        }
      }
      const pts = (i) => (dts[i] - mediaTime) / timescale + delay;
      const duration = pts(n);
      const rate = kind === "aac" ? RATES[aac.idx] : 0;
      return {
        kind,
        duration,
        channels: kind === "aac" ? aac.channels : 0,
        sampleRate: rate,
        samples: n,
        /** 秒 [start,end) に相当する音声を、デコード用のバイト列として取り出す */
        async extract(start, end, { onProgress = () => {}, signal, raw = false } = {}) {
          // start 以前で最後のサンプル（二分探索）。AACは助走のため2フレーム前から読む
          let lo = 0,
            hi = n - 1;
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (pts(mid) <= start) lo = mid;
            else hi = mid - 1;
          }
          const first = Math.max(0, lo - (kind === "aac" ? 2 : 1));
          let last = first;
          while (last < n - 1 && pts(last + 1) < end) last++;
          last = Math.min(n - 1, last + 1);
          const header = kind === "aac" ? 7 : 0;
          let total = 0;
          for (let i = first; i <= last; i++) total += sizes[i] + header;
          const out = new Uint8Array(total),
            frames = [];
          let w = 0,
            i = first;
          while (i <= last) {
            if (signal?.aborted) throw abortError();
            // 同じチャンク内で連続する範囲をまとめて1回で読む
            let j = i;
            while (j < last && chunkOf[j + 1] === chunkOf[i]) j++;
            const bytes = await readAt(file, offsets[i], offsets[j] + sizes[j] - offsets[i]);
            let q = 0;
            for (let k = i; k <= j; k++) {
              if (q + sizes[k] > bytes.length) throw unsupported("動画ファイルが途中で切れています");
              if (raw) frames.push(bytes.slice(q, q + sizes[k]));
              if (kind === "aac") {
                const len = sizes[k] + 7;
                out[w++] = 0xff;
                out[w++] = 0xf1;
                out[w++] = ((aac.aot - 1) << 6) | (aac.idx << 2) | (aac.channels >> 2);
                out[w++] = ((aac.channels & 3) << 6) | (len >> 11);
                out[w++] = (len >> 3) & 255;
                out[w++] = ((len & 7) << 5) | 0x1f;
                out[w++] = 0xfc;
              }
              out.set(bytes.subarray(q, q + sizes[k]), w);
              w += sizes[k];
              q += sizes[k];
            }
            i = j + 1;
            onProgress((i - first) / (last - first + 1));
          }
          return { bytes: out, frames, firstTime: pts(first) };
        },
        /** 取り出した生のAACフレーム列から、小さなM4A（MP4）ファイルを組み立てる。ADTSを受け付けないブラウザ（iPhoneなど）でも読めるようにするため */
        toM4a(frames) {
          if (kind !== "aac") return null;
          return buildM4a(frames, esdsBox, aac.channels, RATES[aac.idx]);
        },
      };
    }
    return hasTrack ? null : { noAudio: true, duration: 0 };
  }
  global.PaintMp4Audio = { open };
})(window);

/* ================================================================
   ここから video-audio-extract.js（統合前のファイル名）。画面と抽出処理
   ================================================================ */
/* 動画音声抽出：動画を読み込み、プレビューしながら範囲を決めて、音声だけを取り出す専用画面。
 * 音エディターの「動画から音声を抽出」から開き、結果は PaintSoundEditor.addPcm で音エディターへ渡す。
 * 抽出方式（上から順に試し、失敗したら次へ）:
 *   1) mp4  : MP4/MOV の音声トラックから必要な範囲だけを読み出してデコード（低メモリ・高速）
 *   2) file : ファイルを読み込んで decodeAudioData し、範囲を切り出す（中サイズまで）
 *   3) live : 非表示の動画を実時間で再生して取り込む（大きな動画・特殊な形式の最後の手段）
 * 動画ファイル自体は一切変更しません。 */
(function (global) {
  "use strict";
  const audio = global.PaintAudio,
    mp4 = global.PaintMp4Audio;
  const MAX_SECONDS = audio.MAX_SECONDS,
    DECODE_FILE_LIMIT = 300 * 1024 * 1024,
    DECODE_MEMORY_LIMIT = 420 * 1024 * 1024,
    MIN_RANGE = 0.05;
  const state = {
    open: false,
    file: null,
    url: "",
    duration: 0,
    start: 0,
    end: 0,
    demux: null,
    noAudio: false,
    busy: false,
    abort: null,
    result: null,
    previewEnd: null,
    voice: null,
    raf: 0,
  };
  let root, video, trackEl;
  const q = (s) => root.querySelector(s);
  const icon = (name) => (typeof IC !== "undefined" && IC[name] && typeof ic === "function" ? ic(name, 18) : "");
  const btn = (action, label, i = "", cls = "") =>
    `<button type="button" data-action="${action}" class="${cls}">${i ? icon(i) : ""}<span>${label}</span></button>`;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  function fmt(t) {
    if (!Number.isFinite(t)) t = 0;
    t = Math.max(0, t);
    const h = Math.floor(t / 3600),
      m = Math.floor((t % 3600) / 60),
      s = t % 60;
    const ss = s.toFixed(2).padStart(5, "0");
    return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
  }
  const mb = (n) => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + " MB";
  function status(message, error = false) {
    if (!root) return;
    const node = q(".ve-status");
    node.textContent = message;
    node.classList.toggle("error", error);
  }
  function progress(frac, label) {
    const bar = q(".ve-progress");
    bar.hidden = frac == null;
    if (frac != null) {
      bar.querySelector("i").style.width = clamp(frac * 100, 0, 100).toFixed(1) + "%";
      bar.setAttribute("aria-valuenow", String(Math.round(clamp(frac, 0, 1) * 100)));
    }
    if (label) status(label);
  }
  const download = (blob, name) => {
    if (typeof dl === "function") return dl(blob, name);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const safe = (n) =>
    (typeof safeName === "function" ? safeName(n) : String(n).replace(/[\\/:*?"<>|]+/g, "_")) || "audio";

  // ---------------------------------------------------------------- 画面
  function build() {
    if (root) return;
    root = document.createElement("section");
    root.id = "video-extract";
    root.hidden = true;
    root.setAttribute("role", "dialog");
    root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", "動画音声抽出");
    root.innerHTML = `
      <header class="ve-header">
        ${btn("back", "音エディターへ戻る", "", "ve-back")}
        <h1>動画音声抽出</h1>
      </header>
      <main class="ve-main">
        <section class="ve-drop" aria-label="動画の読み込み">
          ${icon("snd_wave")}
          <h2>動画から、音だけを取り出す。</h2>
          <p>動画ファイルをここへドラッグ＆ドロップするか、下のボタンで選んでください。<br>動画は書き換えません。処理はすべてこのブラウザ内で行います。</p>
          ${btn("pick", "動画ファイルを選ぶ", "plus", "primary")}
          <small>MP4 / MOV / WebM / MKV / OGV など（再生できる形式はブラウザによります）</small>
        </section>
        <input id="ve_file" type="file" hidden accept="video/*,.mp4,.m4v,.mov,.webm,.mkv,.ogv,.ogg,.3gp,.avi">
        <div class="ve-work" hidden>
          <div class="ve-fileinfo">
            <div><b class="ve-fname"></b><span class="ve-fmeta"></span></div>
            ${btn("pick", "別の動画を読み込む", "plus")}
          </div>
          <div class="ve-card ve-player">
            <div class="ve-screen"><video playsinline preload="metadata" tabindex="-1"></video></div>
            <div class="ve-controls">
              ${btn("toggle", "再生", "snd_play", "primary ve-toggle")}
              <span class="ve-clock" aria-live="off">0:00.00 / 0:00.00</span>
              <input class="ve-seek" type="range" min="0" max="1000" value="0" step="1" aria-label="再生位置">
              <label class="ve-vol">音量<input class="ve-volume" type="range" min="0" max="1" step="0.01" value="1" aria-label="音量"></label>
              ${btn("mute", "ミュート", "")}
            </div>
          </div>
          <div class="ve-card ve-range">
            <div class="ve-title"><strong>抽出する範囲</strong><span class="ve-hint">つまみをドラッグ、または数値で指定。トラックを押すと再生位置が動きます</span></div>
            <div class="ve-timeline">
              <div class="ve-track" aria-label="タイムライン">
                <div class="ve-sel"></div>
                <div class="ve-play"></div>
                <div class="ve-head" data-h="start" role="slider" tabindex="0" aria-label="抽出の開始位置（矢印キーで0.1秒、Shiftで1秒）"><i></i></div>
                <div class="ve-head" data-h="end" role="slider" tabindex="0" aria-label="抽出の終了位置（矢印キーで0.1秒、Shiftで1秒）"><i></i></div>
              </div>
              <div class="ve-ruler"></div>
            </div>
            <div class="ve-fields">
              <label>開始<input id="ve_start" type="number" step="0.01" min="0" aria-label="開始（秒）">秒</label>
              <label>終了<input id="ve_end" type="number" step="0.01" min="0" aria-label="終了（秒）">秒</label>
              <span class="ve-len"></span>
              ${btn("set-start", "現在位置を開始に", "")}${btn("set-end", "現在位置を終了に", "")}${btn("select-all", "全体を選ぶ", "")}
            </div>
            <div class="ve-fields">
              ${btn("preview", "選択範囲を再生", "snd_play", "primary")}
              ${btn("preview-from", "現在位置から範囲の終わりまで", "")}
              <label class="ve-check"><input id="ve_loop" type="checkbox">ループ</label>
              <span class="ve-hint">範囲の終わりで自動停止します</span>
            </div>
          </div>
          <div class="ve-card ve-extract">
            <div class="ve-title"><strong>音声を抽出</strong></div>
            <div class="ve-fields">
              ${btn("extract-range", "選択範囲を抽出", "snd_wave", "primary")}
              ${btn("extract-all", "動画全体の音声を抽出", "snd_wave")}
              <label class="ve-check"><input id="ve_auto" type="checkbox">抽出したらすぐ音エディターで開く</label>
            </div>
            <div class="ve-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" hidden><i></i></div>
            <div class="ve-line"><span class="ve-status" role="status" aria-live="polite"></span>${btn("cancel", "中止", "", "ve-cancel")}</div>
          </div>
          <div class="ve-card ve-result" hidden>
            <div class="ve-title"><strong>抽出できました</strong><span class="ve-rmeta"></span></div>
            <div class="ve-fields"><label class="ve-name">名前<input id="ve_name" type="text" maxlength="70" spellcheck="false" aria-label="音の名前"></label></div>
            <canvas class="ve-wave" aria-label="抽出した音の波形"></canvas>
            <div class="ve-fields">
              ${btn("rplay", "抽出した音を再生", "snd_play")}${btn("rstop", "停止", "snd_stop")}
              <span class="ve-spacer"></span>
              ${btn("to-editor", "音エディターで編集する", "snd_wave", "primary")}
              ${btn("save", "音声ファイル(WAV)として保存", "save")}
              ${btn("again", "別の範囲を抽出する", "")}
            </div>
          </div>
        </div>
      </main>`;
    if (global.PaintNav) root.querySelector(".ve-header").append(global.PaintNav.make("", ""));
    document.body.append(root);
    video = root.querySelector("video");
    trackEl = q(".ve-track");
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-action]");
      if (!b || b.disabled) return;
      Promise.resolve(actions[b.dataset.action]?.()).catch((err) => status(err.message, true));
    });
    // 画面内のキー操作が、背後のエディターのショートカットに渡らないようにする
    for (const t of ["keydown", "keyup"]) root.addEventListener(t, (e) => e.stopPropagation());
    root.addEventListener("click", (e) => {
      if (e.target.closest(".pe-nav-b")) shut(false);
    }, true);
    global.addEventListener("keydown", keyboard, true);
    q("#ve_file").onchange = (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (file) loadFile(file);
    };
    // ドラッグ＆ドロップ
    let depth = 0;
    root.addEventListener("dragenter", (e) => {
      if (!e.dataTransfer?.types?.includes("Files")) return;
      e.preventDefault();
      depth++;
      root.classList.add("dragging");
    });
    root.addEventListener("dragover", (e) => {
      if (e.dataTransfer?.types?.includes("Files")) e.preventDefault();
    });
    root.addEventListener("dragleave", () => {
      if (--depth <= 0) {
        depth = 0;
        root.classList.remove("dragging");
      }
    });
    root.addEventListener("drop", (e) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      depth = 0;
      root.classList.remove("dragging");
      loadFile(e.dataTransfer.files[0]);
    });
    // 動画プレイヤー
    video.addEventListener("play", () => {
      q(".ve-toggle span").textContent = "一時停止";
      loop();
    });
    for (const t of ["pause", "ended"])
      video.addEventListener(t, () => {
        q(".ve-toggle span").textContent = "再生";
        cancelAnimationFrame(state.raf);
        state.raf = 0;
        refresh();
      });
    for (const t of ["timeupdate", "seeked", "durationchange"]) video.addEventListener(t, refresh);
    q(".ve-seek").oninput = () => {
      state.previewEnd = null;
      seek((q(".ve-seek").value / 1000) * state.duration);
    };
    q(".ve-volume").oninput = () => {
      video.volume = Number(q(".ve-volume").value);
      video.muted = false;
      refresh();
    };
    for (const id of ["ve_start", "ve_end"])
      q("#" + id).onchange = () => {
        const a = Number(q("#ve_start").value),
          b = Number(q("#ve_end").value);
        setRange(Number.isFinite(a) ? a : state.start, Number.isFinite(b) ? b : state.end, id === "ve_start");
      };
    setupTimeline();
    new ResizeObserver(() => drawResult()).observe(q(".ve-wave"));
  }
  function setupTimeline() {
    let mode = null;
    const timeAt = (e) => {
      const r = trackEl.getBoundingClientRect();
      return clamp((e.clientX - r.left) / r.width, 0, 1) * state.duration;
    };
    const apply = (e) => {
      const t = timeAt(e);
      if (mode === "start") setRange(Math.min(t, state.end - MIN_RANGE), state.end, true);
      else if (mode === "end") setRange(state.start, Math.max(t, state.start + MIN_RANGE), false);
      else {
        state.previewEnd = null;
        seek(t);
      }
    };
    trackEl.addEventListener("pointerdown", (e) => {
      if (state.busy || !state.duration) return;
      e.preventDefault();
      mode = e.target.closest(".ve-head")?.dataset.h || "seek";
      if (mode !== "seek") e.target.closest(".ve-head").focus();
      trackEl.setPointerCapture(e.pointerId);
      apply(e);
    });
    trackEl.addEventListener("pointermove", (e) => {
      if (mode) apply(e);
    });
    const end = () => {
      mode = null;
    };
    trackEl.addEventListener("pointerup", end);
    trackEl.addEventListener("pointercancel", end);
    trackEl.addEventListener("keydown", (e) => {
      const h = e.target.closest(".ve-head")?.dataset.h;
      const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
      if (!h || !step || state.busy) return;
      e.preventDefault();
      const d = step * (e.shiftKey ? 1 : 0.1);
      if (h === "start") setRange(Math.min(state.start + d, state.end - MIN_RANGE), state.end, true);
      else setRange(state.start, Math.max(state.end + d, state.start + MIN_RANGE), false);
    });
  }
  function keyboard(e) {
    if (!state.open) return;
    if (e.key === "Tab") {
      const nodes = [...root.querySelectorAll("button:not(:disabled),input:not(:disabled):not([hidden]),[tabindex='0']")].filter(
        (n) => n.getClientRects().length,
      );
      if (!nodes.length) return;
      if (!root.contains(document.activeElement)) {
        e.preventDefault();
        nodes[0].focus();
      } else if (e.shiftKey && document.activeElement === nodes[0]) {
        e.preventDefault();
        nodes.at(-1).focus();
      } else if (!e.shiftKey && document.activeElement === nodes.at(-1)) {
        e.preventDefault();
        nodes[0].focus();
      }
      e.stopImmediatePropagation();
      return;
    }
    if (!root.contains(e.target)) {
      // フォーカスが背後にあっても、背後のショートカットは動かさない
      e.stopImmediatePropagation();
      if (e.key === "Escape") actions.back();
      return;
    }
    if (e.key === "Escape" && !e.target.matches("input[type=number],input[type=text]")) {
      e.preventDefault();
      actions.back();
    }
  }

  // ---------------------------------------------------------------- 表示の更新
  function setRange(start, end, startChanged = true) {
    const d = state.duration;
    start = clamp(Number.isFinite(start) ? start : 0, 0, d);
    end = clamp(Number.isFinite(end) ? end : d, 0, d);
    if (end - start < MIN_RANGE) {
      if (startChanged) start = Math.max(0, end - MIN_RANGE);
      else end = Math.min(d, start + MIN_RANGE);
      if (end - start < MIN_RANGE) {
        start = Math.max(0, d - MIN_RANGE);
        end = d;
      }
    }
    state.start = start;
    state.end = end;
    stopPreview(false);
    refresh();
  }
  function refresh() {
    if (!root || !state.file) return;
    const d = state.duration || 0,
      t = video.currentTime || 0,
      pct = (x) => (d ? (clamp(x, 0, d) / d) * 100 : 0) + "%";
    q(".ve-sel").style.left = pct(state.start);
    q(".ve-sel").style.width = d ? ((state.end - state.start) / d) * 100 + "%" : "0";
    q(".ve-play").style.left = pct(t);
    const hs = trackEl.querySelector('[data-h="start"]'),
      he = trackEl.querySelector('[data-h="end"]');
    hs.style.left = pct(state.start);
    he.style.left = pct(state.end);
    for (const [h, v] of [[hs, state.start], [he, state.end]]) {
      h.setAttribute("aria-valuemin", "0");
      h.setAttribute("aria-valuemax", d.toFixed(2));
      h.setAttribute("aria-valuenow", v.toFixed(2));
      h.setAttribute("aria-valuetext", fmt(v));
    }
    if (document.activeElement !== q("#ve_start")) q("#ve_start").value = state.start.toFixed(2);
    if (document.activeElement !== q("#ve_end")) q("#ve_end").value = state.end.toFixed(2);
    q("#ve_start").max = q("#ve_end").max = d.toFixed(2);
    q(".ve-len").textContent = `選択 ${fmt(state.end - state.start)}（${fmt(state.start)} → ${fmt(state.end)}）`;
    q(".ve-clock").textContent = `${fmt(t)} / ${fmt(d)}`;
    if (document.activeElement !== q(".ve-seek")) q(".ve-seek").value = d ? Math.round((t / d) * 1000) : 0;
    q('[data-action="mute"] span').textContent = video.muted || video.volume === 0 ? "ミュート中" : "ミュート";
    const ruler = q(".ve-ruler");
    if (ruler.dataset.d !== String(d)) {
      ruler.dataset.d = String(d);
      ruler.replaceChildren();
      for (let i = 0; i <= 4; i++) {
        const s = document.createElement("span");
        s.textContent = fmt((d * i) / 4).replace(/\.\d+$/, "");
        ruler.append(s);
      }
    }
  }
  function lock() {
    for (const node of root.querySelectorAll("button,input,select,[role=slider]")) {
      const a = node.dataset.action;
      if (a === "cancel" || a === "back") continue;
      if (node.matches("[role=slider]")) node.tabIndex = state.busy ? -1 : 0;
      else node.disabled = state.busy;
    }
    q(".ve-cancel").hidden = !state.busy;
    root.setAttribute("aria-busy", String(state.busy));
    if (!state.busy) {
      q('[data-action="rplay"]').disabled = !state.result;
      q('[data-action="rstop"]').disabled = !state.result;
    }
  }

  // ---------------------------------------------------------------- 動画の読み込み・再生
  function loop() {
    cancelAnimationFrame(state.raf);
    const tick = () => {
      if (video.paused) return;
      if (state.previewEnd != null && video.currentTime >= state.previewEnd - 0.01) {
        if (q("#ve_loop").checked) {
          video.currentTime = state.start;
        } else {
          video.pause();
          video.currentTime = state.previewEnd;
          state.previewEnd = null;
          status("範囲の終わりで停止しました。");
          return;
        }
      }
      refresh();
      state.raf = requestAnimationFrame(tick);
    };
    state.raf = requestAnimationFrame(tick);
  }
  function seek(t) {
    if (!state.file) return;
    video.currentTime = clamp(t, 0, state.duration);
    refresh();
  }
  function stopPreview(pause = true) {
    state.previewEnd = null;
    if (pause && !video?.paused) video.pause();
  }
  const once = (target, ok, bad, ms = 20000) =>
    new Promise((resolve, reject) => {
      const done = (fn, v) => {
        clearTimeout(timer);
        target.removeEventListener(ok, onOk);
        if (bad) target.removeEventListener(bad, onBad);
        fn(v);
      };
      const onOk = () => done(resolve);
      const onBad = () => done(reject, target.error || Error("読み込みに失敗しました"));
      const timer = setTimeout(() => done(reject, Error("読み込みがタイムアウトしました")), ms);
      target.addEventListener(ok, onOk);
      if (bad) target.addEventListener(bad, onBad);
    });
  function mediaMessage(err, file) {
    const ext = (file.name.match(/\.([^.]+)$/) || [, ""])[1].toUpperCase();
    if (err?.code === 4 || err?.code === 3 || err?.code === 1 || /タイムアウト/.test(err?.message || "")) {
      if (/タイムアウト/.test(err.message)) return "動画の読み込みに時間がかかりすぎました。ファイルが壊れていないか確認してください。";
      return `この動画は、お使いのブラウザでは再生できない形式（${ext || "不明"}）かもしれません。映像や音声のコーデックが未対応の可能性があります。MP4（H.264＋AAC）またはWebMに変換してお試しください。`;
    }
    return "動画を読み込めませんでした。ファイルが壊れているか、対応していない形式です。";
  }
  /** 映像トラックはあるのに音声トラックが0本なら、音声なしの動画とみなす（Chromium系で有効） */
  function noAudioHint() {
    try {
      const stream = video.captureStream?.();
      return !!stream && stream.getVideoTracks().length > 0 && stream.getAudioTracks().length === 0;
    } catch {
      return false;
    }
  }
  async function loadFile(file) {
    if (state.busy) return;
    build();
    if (file.type.startsWith("audio/") || /\.(mp3|wav|ogg|oga|m4a|aac|flac|aiff?)$/i.test(file.name) && !file.type.startsWith("video/")) {
      return fail("これは音声ファイルです。音声は、音エディターの「音を読み込む」から読み込んでください。ここには動画ファイルを選びます。");
    }
    if (!file.type.startsWith("video/") && !/\.(mp4|m4v|mov|webm|mkv|ogv|ogg|3gp|avi)$/i.test(file.name)) {
      return fail(`「${file.name}」は動画ファイルではないようです。MP4・MOV・WebMなどを選んでください。`);
    }
    state.busy = true;
    lock();
    progress(0.02, "動画を読み込み中…");
    const url = URL.createObjectURL(file);
    try {
      stopPreview();
      audio.stop("video-extract");
      video.removeAttribute("src");
      video.load();
      video.src = url;
      await once(video, "loadedmetadata", "error");
      if (!Number.isFinite(video.duration)) {
        // 長さが不明（Infinity）な動画は、末尾へ一度シークして長さを確定させる
        video.currentTime = 1e101;
        await once(video, "durationchange", "error", 8000).catch(() => {});
        video.currentTime = 0;
      }
      if (!Number.isFinite(video.duration) || !(video.duration > 0)) throw Error("動画の長さを取得できませんでした。");
      if (state.url) URL.revokeObjectURL(state.url);
      Object.assign(state, {
        file,
        url,
        duration: video.duration,
        start: 0,
        end: video.duration,
        result: null,
        demux: null,
        noAudio: false,
      });
      // 音声トラックの確認（MP4/MOVは中身を直接解析。そのほかはブラウザの情報を使う）
      let note = "";
      try {
        const info = await mp4.open(file);
        if (info?.noAudio) state.noAudio = true;
        else if (info) state.demux = info;
      } catch (e) {
        if (!e.unsupported) note = "";
      }
      // 中身を直接読んで音声トラックが確認できた動画は、ブラウザの情報で「音声なし」にしない
      // （iPhoneのSafari系は、読み込み直後の audioTracks が空のことがあり、音声があっても「なし」と誤判定するため。mozHasAudio は Firefox 用）
      if (!state.demux && !state.noAudio) {
        if (video.mozHasAudio === false) state.noAudio = true;
        else if (noAudioHint()) state.noAudio = true;
      }
      q(".ve-drop").hidden = true;
      q(".ve-work").hidden = false;
      q(".ve-result").hidden = true;
      q(".ve-fname").textContent = file.name;
      q(".ve-fmeta").textContent =
        ` ${fmt(state.duration)} ・ ${mb(file.size)}` +
        (video.videoWidth ? ` ・ ${video.videoWidth}×${video.videoHeight}` : "") +
        (state.noAudio ? " ・ 音声トラックなし" : "");
      video.volume = Number(q(".ve-volume").value);
      refresh();
      progress(null);
      status(
        state.noAudio
          ? "この動画には音声トラックがありません。音声は抽出できません。"
          : state.duration > MAX_SECONDS
            ? `動画が10分を超えています。音エディターは10分までなので、範囲を選んで抽出してください。${note}`
            : "範囲を選んで「選択範囲を抽出」、または「動画全体の音声を抽出」を押してください。",
        state.noAudio,
      );
    } catch (error) {
      URL.revokeObjectURL(url);
      if (state.file) {
        video.src = state.url; // 前の動画に戻す
      } else {
        video.removeAttribute("src");
        video.load();
      }
      progress(null);
      status(mediaMessage(error, file), true);
      if (!state.file) {
        q(".ve-drop").hidden = false;
        q(".ve-work").hidden = true;
      }
    } finally {
      state.busy = false;
      lock();
    }
  }
  function fail(message) {
    status(message, true);
    if (!state.file) {
      q(".ve-drop").hidden = false;
      q(".ve-work").hidden = true;
    }
  }

  // ---------------------------------------------------------------- 音声の抽出
  /** AudioBuffer の [a,b) を、2ch以下の PCM にして返す（多チャンネルはステレオへ合成） */
  function toPcm(buffer, a, b) {
    const n = buffer.numberOfChannels,
      len = b - a;
    const get = (i) => buffer.getChannelData(i).subarray(a, b);
    let channels;
    if (n <= 2) channels = Array.from({ length: n }, (_, i) => get(i).slice());
    else {
      const L = new Float32Array(len),
        R = new Float32Array(len),
        k = Math.SQRT1_2;
      const add = (out, ch, gain) => {
        const src = get(ch);
        for (let i = 0; i < len; i++) out[i] += src[i] * gain;
      };
      if (n >= 6) {
        // 5.1 / 7.1: L R C LFE (Lb Rb) Ls Rs
        add(L, 0, 1);
        add(R, 1, 1);
        add(L, 2, k);
        add(R, 2, k);
        add(L, n === 6 ? 4 : 6, k);
        add(R, n === 6 ? 5 : 7, k);
        if (n === 8) {
          add(L, 4, k * 0.7);
          add(R, 5, k * 0.7);
        }
      } else
        for (let i = 0; i < n; i++) add(i % 2 ? R : L, i, 1 / Math.ceil(n / 2));
      let peak = 0;
      for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
      if (peak > 1)
        for (let i = 0; i < len; i++) {
          L[i] /= peak;
          R[i] /= peak;
        }
      channels = [L, R];
    }
    return { sampleRate: buffer.sampleRate, channels };
  }
  const decodeBuffer = (arrayBuffer) =>
    audio.audioContext().decodeAudioData(arrayBuffer);

  async function viaMp4(start, end, hooks) {
    const info = state.demux;
    if (!info) throw Error("MP4/MOVの音声トラックを直接読めない動画です");
    hooks.progress(0.05, "動画から音声の部分だけを読み込み中…");
    const { bytes, frames, firstTime } = await info.extract(start, end, {
      signal: hooks.signal,
      raw: true,
      onProgress: (f) => hooks.progress(0.05 + f * 0.7),
    });
    hooks.progress(0.8, "音声をデコード中…");
    // 1) AACをむき出し(ADTS)で渡す → うまくいかなければ 2) 小さなM4Aに組み立て直して渡す（iPhoneのブラウザなどはこちらのほうが確実）
    // 「エラーにならないのに中身が極端に短い」場合も失敗として扱い、次の方式へ進む
    const wanted = Math.max(0, Math.min(end, info.duration) - firstTime);
    const enough = (b) => b.length >= Math.min(b.sampleRate * wanted * 0.9, b.sampleRate * wanted - 4096) && b.length > 0;
    const attempts = [
      ["ADTS", () => bytes.buffer.slice(0)],
      ["M4A", () => info.toM4a(frames)?.buffer],
    ];
    let buffer = null;
    const why = [];
    for (const [name, make] of attempts) {
      if (hooks.signal.aborted) throw new DOMException("中止", "AbortError");
      try {
        const data = make();
        if (!data) continue;
        const b = await decodeBuffer(data);
        if (enough(b)) {
          buffer = b;
          break;
        }
        why.push(`${name}: 音声が短すぎます（${(b.length / b.sampleRate).toFixed(2)}秒）`);
      } catch (e) {
        why.push(`${name}: ${e?.message || e?.name || e}`);
      }
    }
    if (!buffer) throw Error("音声のデコードに失敗しました（" + why.join(" / ") + "）");
    const rate = buffer.sampleRate,
      from = clamp(Math.round((start - firstTime) * rate), 0, buffer.length),
      to = clamp(Math.round((end - firstTime) * rate), from + 1, buffer.length);
    if (to - from < 1) throw Error("この範囲の音声が見つかりません");
    return toPcm(buffer, from, to);
  }
  async function viaFile(start, end, hooks) {
    const file = state.file;
    if (file.size > DECODE_FILE_LIMIT) throw Error("ファイルが大きいため、一括デコードは行いません");
    if (state.duration * 44100 * 4 * 2 > DECODE_MEMORY_LIMIT) throw Error("動画が長く、一括デコードはメモリを使いすぎます");
    const data = new Uint8Array(file.size);
    for (let pos = 0; pos < file.size; pos += 8 << 20) {
      if (hooks.signal.aborted) throw new DOMException("中止", "AbortError");
      data.set(new Uint8Array(await file.slice(pos, pos + (8 << 20)).arrayBuffer()), pos);
      hooks.progress(0.05 + (pos / file.size) * 0.5, "動画ファイルを読み込み中…");
    }
    hooks.progress(0.6, "音声をデコード中…（動画が大きいと時間がかかります）");
    const buffer = await decodeBuffer(data.buffer);
    if (hooks.signal.aborted) throw new DOMException("中止", "AbortError");
    const rate = buffer.sampleRate,
      from = clamp(Math.round(start * rate), 0, buffer.length),
      to = clamp(Math.round(end * rate), from + 1, buffer.length);
    return toPcm(buffer, from, to);
  }
  const RECORDER_SRC = `class R extends AudioWorkletProcessor{constructor(){super();this.a=[];this.b=[];this.n=0}
process(i){const x=i[0];if(x&&x.length){this.a.push(x[0].slice());this.b.push((x[1]||x[0]).slice());this.n+=x[0].length;
if(this.n>=4096){this.port.postMessage([this.a,this.b]);this.a=[];this.b=[];this.n=0}}return true}}
registerProcessor('ve-rec',R)`;
  async function viaLive(start, end, hooks) {
    const need = Math.round((end - start) * 44100);
    const v = document.createElement("video");
    v.className = "ve-hidden-video";
    v.playsInline = true;
    v.preload = "auto";
    v.src = state.url;
    document.body.append(v);
    let ctx, node, mute, src, timer;
    const parts = [[], []];
    let got = 0,
      playing = false;
    const cleanup = () => {
      clearInterval(timer);
      try {
        v.pause();
      } catch {}
      try {
        node?.disconnect();
        src?.disconnect();
        mute?.disconnect();
      } catch {}
      ctx?.close().catch(() => {});
      v.remove();
    };
    try {
      await once(v, "loadedmetadata", "error");
      v.currentTime = start;
      await once(v, "seeked", "error", 15000);
      const AC = global.AudioContext || global.webkitAudioContext;
      ctx = new AC({ sampleRate: 44100 });
      await ctx.resume();
      src = ctx.createMediaElementSource(v);
      mute = ctx.createGain();
      mute.gain.value = 0;
      const push = (a, b) => {
        if (!playing || got >= need) return;
        const take = Math.min(a.length, need - got);
        parts[0].push(a.subarray(0, take));
        parts[1].push(b.subarray(0, take));
        got += take;
      };
      try {
        const url = URL.createObjectURL(new Blob([RECORDER_SRC], { type: "text/javascript" }));
        await ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        node = new AudioWorkletNode(ctx, "ve-rec", {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          outputChannelCount: [2],
          channelCount: 2,
          channelCountMode: "explicit",
        });
        node.port.onmessage = (e) => {
          const [A, B] = e.data;
          for (let i = 0; i < A.length; i++) push(A[i], B[i]);
        };
      } catch {
        node = ctx.createScriptProcessor(4096, 2, 2);
        node.onaudioprocess = (e) => push(e.inputBuffer.getChannelData(0).slice(), e.inputBuffer.getChannelData(1).slice());
      }
      src.connect(node);
      node.connect(mute);
      mute.connect(ctx.destination);
      v.addEventListener("playing", () => (playing = true), { once: true });
      await v.play();
      const t0 = performance.now();
      await new Promise((resolve, reject) => {
        timer = setInterval(() => {
          if (hooks.signal.aborted) return reject(new DOMException("中止", "AbortError"));
          hooks.progress(
            0.05 + (got / need) * 0.9,
            `再生しながら音声を取り込み中… ${fmt(got / 44100)} / ${fmt(need / 44100)}（実際の再生時間と同じだけかかります）`,
          );
          if (got >= need || v.ended) return resolve();
          if (performance.now() - t0 > 12000 && got === 0)
            reject(Error("音声が流れてきません。音声トラックがない、または自動再生がブロックされた可能性があります"));
        }, 120);
      });
      if (got < 1) throw Error("音声を取り込めませんでした");
      const join = (list) => {
        const out = new Float32Array(got);
        let p = 0;
        for (const c of list) {
          out.set(c, p);
          p += c.length;
        }
        return out;
      };
      let L = join(parts[0]),
        R = join(parts[1]),
        same = true;
      for (let i = 0; i < L.length && same; i++) if (L[i] !== R[i]) same = false;
      return { sampleRate: 44100, channels: same ? [L] : [L, R] };
    } finally {
      cleanup();
    }
  }
  /** 範囲 [start,end] の音声を PCM で返す。方式を順に試し、失敗理由をまとめる */
  async function extractPcm(start, end, hooks) {
    if (state.noAudio) throw Error("この動画には音声トラックがありません。");
    if (end - start > MAX_SECONDS)
      throw Error(
        `抽出する長さが10分を超えています（${fmt(end - start)}）。音エディターは10分までなので、範囲を10分以内に絞ってください。`,
      );
    const methods = [
      ["MP4直接読み出し", viaMp4],
      ["ファイル一括デコード", viaFile],
      ["再生しながら取り込み", viaLive],
    ];
    const reasons = [];
    for (const [name, fn] of methods) {
      if (state.only && state.only !== name) continue; // 検証用
      if (fn === viaLive && noAudioHint()) throw Error("この動画には音声トラックがありません。");
      if (hooks.signal.aborted) throw new DOMException("中止", "AbortError");
      try {
        const pcm = await fn(start, end, hooks);
        audio.validate(pcm);
        return { pcm, method: name };
      } catch (error) {
        if (error.name === "AbortError") throw error;
        reasons.push(`${name}: ${error.message || error}`);
      }
    }
    // すべて失敗：音声トラックが無い可能性を最後に確かめる
    try {
      const tracks = video.captureStream?.().getAudioTracks?.();
      if (tracks && tracks.length === 0) throw Error("この動画には音声トラックがありません。");
    } catch (e) {
      if (/音声トラック/.test(e.message)) throw e;
    }
    throw Error(
      "音声を取り出せませんでした。音声のコーデックがブラウザ未対応か、ファイルが壊れている可能性があります。\n詳細: " +
        reasons.join(" / "),
    );
  }
  async function runExtract(whole) {
    if (!state.file || state.busy) return;
    stopPreview();
    audio.stop("video-extract");
    const start = whole ? 0 : state.start,
      end = whole ? state.duration : state.end;
    if (end - start < MIN_RANGE) throw Error("範囲が短すぎます。");
    const abort = new AbortController();
    state.abort = abort;
    state.busy = true;
    q(".ve-result").hidden = true;
    state.result = null;
    lock();
    progress(0.02, "音声を抽出しています…");
    try {
      const { pcm, method } = await extractPcm(start, end, {
        signal: abort.signal,
        progress: (f, label) => progress(f, label),
      });
      if (abort.signal.aborted) throw new DOMException("中止", "AbortError");
      let peak = 0;
      for (const c of pcm.channels) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
      const base = state.file.name.replace(/\.[^.]+$/, "").slice(0, 50) || "動画の音声";
      state.result = {
        pcm,
        method,
        name: whole ? base : `${base} ${start.toFixed(1)}-${end.toFixed(1)}s`,
        silent: peak < 1e-4,
      };
      showResult();
      progress(null);
      status(
        `${fmt(pcm.channels[0].length / pcm.sampleRate)} の音声を抽出しました（${method}）。` +
          (state.result.silent ? " ※この範囲は無音のようです。" : ""),
      );
      if (q("#ve_auto").checked) await actions["to-editor"]();
    } catch (error) {
      progress(null);
      status(error.name === "AbortError" ? "抽出を中止しました。" : error.message, error.name !== "AbortError");
    } finally {
      state.busy = false;
      state.abort = null;
      lock();
    }
  }
  function showResult() {
    const r = state.result,
      n = r.pcm.channels[0].length;
    q(".ve-result").hidden = false;
    q("#ve_name").value = r.name;
    q(".ve-rmeta").textContent =
      ` ${fmt(n / r.pcm.sampleRate)} ・ ${(r.pcm.sampleRate / 1000).toFixed(1)} kHz ・ ${r.pcm.channels.length === 1 ? "モノラル" : "ステレオ"}`;
    drawResult();
    lock();
    q(".ve-result").scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }
  function drawResult() {
    const r = state.result;
    if (!root || !r || q(".ve-result").hidden) return;
    const c = q(".ve-wave"),
      dpr = devicePixelRatio || 1,
      w = c.clientWidth,
      h = c.clientHeight;
    if (!w || !h) return;
    c.width = Math.round(w * dpr);
    c.height = Math.round(h * dpr);
    const x = c.getContext("2d");
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = "#fcfbff";
    x.fillRect(0, 0, w, h);
    const ch = r.pcm.channels,
      n = ch[0].length,
      lane = h / ch.length;
    x.strokeStyle = "#9470d1";
    let peak = 0.05; // 小さな音も見やすいよう、表示だけ最大値に合わせて拡大する
    for (const data of ch) for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 20000))) peak = Math.max(peak, Math.abs(data[i]));
    const zoom = Math.min(1 / peak, 40);
    ch.forEach((data, k) => {
      const mid = lane * (k + 0.5);
      x.beginPath();
      for (let px = 0; px < w; px++) {
        const a = Math.floor((px / w) * n),
          b = Math.max(a + 1, Math.floor(((px + 1) / w) * n));
        let lo = 0,
          hi = 0;
        for (let i = a, step = Math.max(1, Math.floor((b - a) / 64)); i < b; i += step) {
          lo = Math.min(lo, data[i]);
          hi = Math.max(hi, data[i]);
        }
        x.moveTo(px + 0.5, mid - hi * zoom * lane * 0.45);
        x.lineTo(px + 0.5, mid - lo * zoom * lane * 0.45);
      }
      x.stroke();
    });
  }

  // ---------------------------------------------------------------- 操作
  function shut(returnFocus = true) {
    if (!state.open) return;
    state.abort?.abort();
    stopPreview();
    audio.stop("video-extract");
    state.open = false;
    root.hidden = true;
    if (returnFocus) document.querySelector("#sound-editor:not([hidden]) [data-action='video-extract']")?.focus();
  }
  const actions = {
    back: () => shut(),
    pick: () => q("#ve_file").click(),
    toggle: async () => {
      if (!state.file) return;
      if (video.paused) {
        state.previewEnd = null;
        await video.play();
      } else video.pause();
    },
    mute: () => {
      video.muted = !video.muted;
      refresh();
    },
    "set-start": () => setRange(Math.min(video.currentTime, state.end - MIN_RANGE), state.end, true),
    "set-end": () => setRange(state.start, Math.max(video.currentTime, state.start + MIN_RANGE), false),
    "select-all": () => setRange(0, state.duration, true),
    preview: async () => {
      if (!state.file) return;
      if (!video.paused && state.previewEnd != null) return stopPreview();
      video.currentTime = state.start;
      await once(video, "seeked", "error", 8000).catch(() => {});
      state.previewEnd = state.end;
      await video.play();
      status("選択範囲を再生中…（終わりで自動停止）");
    },
    "preview-from": async () => {
      if (!state.file) return;
      const t = video.currentTime;
      if (t < state.start || t >= state.end - 0.05) {
        video.currentTime = state.start;
        await once(video, "seeked", "error", 8000).catch(() => {});
      }
      state.previewEnd = state.end;
      await video.play();
    },
    "extract-range": () => runExtract(false),
    "extract-all": () => runExtract(true),
    cancel: () => state.abort?.abort(),
    rplay: async () => {
      const r = state.result;
      if (!r) return;
      stopPreview();
      audio.stop("video-extract");
      try {
        await audio.play(r.pcm, { group: "video-extract", guard: () => state.open && state.result === r });
      } catch (e) {
        if (e.name !== "AbortError") status(e.message, true);
      }
    },
    rstop: () => audio.stop("video-extract"),
    "to-editor": async () => {
      const r = state.result;
      if (!r) return;
      const editor = global.PaintSoundEditor;
      if (!editor?.addPcm) throw Error("音エディターが見つかりません");
      const name = q("#ve_name").value.trim() || r.name;
      audio.stop("video-extract");
      stopPreview();
      shut(false);
      try {
        await editor.addPcm(r.pcm, name);
      } catch (error) {
        // 失敗したら抽出画面へ戻し、結果は残す
        open().then(() => status("音エディターへ渡せませんでした: " + error.message, true));
      }
    },
    save: () => {
      const r = state.result;
      if (!r) return;
      const name = safe(q("#ve_name").value.trim() || r.name);
      download(new Blob([audio.encode(r.pcm)], { type: "audio/wav" }), name + ".wav");
      status(`「${name}.wav」を保存しました。`);
    },
    again: () => {
      q(".ve-result").hidden = true;
      audio.stop("video-extract");
      status("別の範囲を選んで、もう一度抽出できます。");
      q(".ve-range").scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    },
  };
  async function open() {
    build();
    state.open = true;
    root.hidden = false;
    lock();
    refresh();
    root.querySelector(state.file ? '[data-action="toggle"]' : '[data-action="pick"].primary')?.focus();
  }
  global.PaintVideoExtract = {
    open,
    close: shut,
    loadFile,
    get state() {
      return state;
    },
    _extractPcm: extractPcm,
  };
})(window);
;
