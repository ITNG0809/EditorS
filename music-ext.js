/* Scratchの音楽拡張。音源ファイルは使わず、その場で波形を合成する(本家と音色は違う)。
   再生は PaintAudio.play を使うので、音量・停止・一時停止は「音」ブロックと同じように効く。 */
(() => {
  "use strict";
  const SCN = window.SCN, A = window.PaintAudio;
  if (!SCN || !A) return;
  const H = SCN.H, RATE = 22050;
  // [名前, 倍音の強さ, 立ち上がり秒, 減衰(大きいほど早く消える), ビブラートの深さ]
  const INST = [
    ["ピアノ", [1, .5, .25, .12, .06], .005, 2.5], ["エレクトリックピアノ", [1, 0, .35, 0, .1], .005, 2],
    ["オルガン", [1, .8, .6, .4, 0, .3], .02, 0], ["ギター", [1, .7, .4, .25, .15], .003, 3.5],
    ["エレキギター", [1, .9, .7, .6, .5, .4], .005, 1.2], ["ベース", [1, .6, .2, .1], .008, 2],
    ["ピチカート", [1, .5, .3], .003, 9], ["チェロ", [1, .7, .5, .35, .25, .15], .09, 0, .005],
    ["トロンボーン", [1, .9, .7, .4, .2], .06, 0], ["クラリネット", [1, 0, .6, 0, .35, 0, .15], .04, 0],
    ["サックス", [1, .7, .6, .45, .3, .2], .04, 0, .004], ["フルート", [1, .2, .05], .07, 0, .006],
    ["木のフルート", [1, .08, .12], .05, 0, .003], ["ファゴット", [.6, 1, .5, .3, .2], .04, 0],
    ["合唱", [1, .45, .3, .1], .15, 0, .008], ["ビブラフォン", [1, 0, 0, .3], .003, 1.5, .004],
    ["オルゴール", [1, 0, .15, 0, 0, .2], .002, 3], ["スチールドラム", [1, .7, 0, .35], .003, 3],
    ["マリンバ", [1, 0, 0, .4], .002, 6], ["シンセリード", [1, .5, .33, .25, .2, .17], .01, 0],
    ["シンセパッド", [1, .6, .3, .2], .3, 0, .006],
  ];
  // [名前, 高さHz, 下がる高さHz, ノイズの割合, 長さ秒]
  const DRUM = [
    ["スネア", 190, 150, .75, .2], ["バス", 130, 45, .02, .35], ["サイドスティック", 1700, 1600, .25, .05],
    ["クラッシュシンバル", 5200, 5000, .9, 1.2], ["開いたハイハット", 8000, 8000, .97, .45],
    ["閉じたハイハット", 8000, 8000, .97, .07], ["タンバリン", 6500, 6000, .8, .22], ["手拍子", 1100, 1000, .95, .14],
    ["クラベス", 2500, 2500, 0, .08], ["ウッドブロック", 900, 850, .05, .1], ["カウベル", 560, 550, .05, .3],
    ["トライアングル", 4200, 4200, 0, 1], ["ボンゴ", 420, 330, .08, .15], ["コンガ", 260, 210, .08, .25],
    ["カバサ", 7000, 7000, 1, .12], ["ギロ", 2500, 2000, .85, .25], ["ビブラスラップ", 900, 800, .6, .7],
    ["クイーカ", 350, 800, 0, .25],
  ];
  const css = document.createElement("style");
  css.textContent = "#scn .cat-music{--c:#0fbd8c}";
  document.head.append(css);
  const cache = new Map();
  function pcm(key, sec, fill) {
    let p = cache.get(key);
    if (p) return p;
    const d = new Float32Array(Math.max(1, Math.ceil(sec * RATE)));
    fill(d);
    p = { channels: [d], sampleRate: RATE };
    cache.set(key, p);
    if (cache.size > 64) cache.delete(cache.keys().next().value); // メモリが増え続けないように
    return p;
  }
  /* エレキギター: 弦をはじく音(Karplus-Strong法) → 歪み → スピーカーの音色、の順に作る。
     音を変えたいときは DRIVE(歪み)、T60(伸びる秒数)、CAB(こもり具合 Hz)を調整する。 */
  const DRIVE = 7, T60 = 6, CAB = 3800;
  const biquad = (d, type, hz, q, db = 0) => {
    const w = 2 * Math.PI * hz / RATE, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (db / 40);
    const [b0, b1, b2, a0, a1, a2] = type === "lp" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al]
      : type === "hp" ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al]
      : [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let k = 0; k < d.length; k++) {
      const x = d[k], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x; y2 = y1; y1 = y; d[k] = y;
    }
  };
  function eguitar(d, f) {
    const period = Math.max(2, RATE / f - .5), size = Math.ceil(period * 1.02) + 3;
    const line = new Float32Array(size), r = 10 ** (-3 / (f * T60));
    // はじく瞬間: 少し丸めたノイズ。弦の端に近い位置をはじくと、硬い「ジャキッ」とした音になる
    const pick = Math.max(1, Math.round(period * .13)), burst = new Float32Array(Math.ceil(period));
    let lp = 0;
    for (let k = 0; k < burst.length; k++) { lp += .7 * (Math.random() * 2 - 1 - lp); burst[k] = lp; }
    let w = 0, peak = 0;
    for (let k = 0; k < d.length; k++) {
      const t = k / RATE;
      // 伸ばした音には、少し遅れてビブラートがかかる
      const vib = .004 * Math.min(1, Math.max(0, t - .35) * 2) * Math.sin(2 * Math.PI * 5.5 * t);
      const p = (w - period * (1 + vib) + 2 * size) % size, i = p | 0, q = p - i;
      const at = (j) => line[(i + j + size) % size];
      let v = r * .5 * (at(0) * (1 - q) + at(1) * q + at(-1) * (1 - q) + at(0) * q);
      if (k < burst.length) v += burst[k] - (k >= pick ? burst[k - pick] : 0);
      line[w] = v; w = (w + 1) % size; d[k] = v;
      peak = Math.max(peak, Math.abs(v));
    }
    biquad(d, "hp", 140, .7);
    biquad(d, "pk", 750, .8, 6);
    // 歪み(上下を少し非対称にして、真空管アンプらしい倍音を足す)
    for (let k = 0; k < d.length; k++) d[k] = Math.tanh(d[k] / (peak || 1) * DRIVE + .25) - Math.tanh(.25);
    biquad(d, "hp", 90, .7);
    biquad(d, "pk", 2200, 1, 5);
    biquad(d, "lp", CAB, .9);
    biquad(d, "lp", CAB * 1.2, .6);
    let max = 0;
    for (let k = 0; k < d.length; k++) max = Math.max(max, Math.abs(d[k]));
    for (let k = 0; k < d.length; k++)
      d[k] *= .3 / (max || 1) * Math.min(1, k / RATE / .003) * Math.exp(-.35 * k / RATE) * Math.min(1, (d.length - k) / (.06 * RATE));
  }
  // 音を離したあとの余韻(秒)。ピアノだけ長め。テンポや次の音のタイミングは変わらない
  const release = (i) => i === 0 ? .35 : .06;
  /* ピアノ: ハンマーで叩いた弦をまねる。
     倍音は上ほど少し高くずれ(弦の硬さ)、高い倍音ほど早く消える。わずかにずれた2本の弦でうなりと長い余韻を出す。 */
  /* ピアノ: piano-samples.js の録音(6半音おき)を、いちばん近い音から高さを変えて鳴らす */
  const decoded = {};
  const sample = (m) => decoded[m] || (decoded[m] = Float32Array.from(
    new Int16Array(Uint8Array.from(atob(window.PIANO_SAMPLES[m]), (c) => c.charCodeAt(0)).buffer), (v) => v / 32768));
  function piano(d, n, rel) {
    const m = Object.keys(window.PIANO_SAMPLES).map(Number).reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));
    const src = sample(m), step = 2 ** ((n - m) / 12);
    for (let k = 0; k < d.length; k++) {
      const p = k * step, i = p | 0;
      if (i + 1 >= src.length) break;
      // 鳴らし終わりと録音の終わりは、ぷつっと切れないように小さくしていく
      const tail = Math.min(1, (d.length - k) / (rel * RATE)), end = Math.min(1, (src.length - i) / (.4 * RATE));
      d[k] = (src[i] + (src[i + 1] - src[i]) * (p - i)) * tail * tail * end;
    }
  }
  const note = (i, n, sec) => pcm(`n${i},${n},${sec.toFixed(3)}`, sec + release(i), (d) => {
    const [, h, att, decay, vib = 0] = INST[i], f = 440 * 2 ** ((n - 69) / 12);
    const amp = .5 / h.reduce((a, b) => a + b, 0);
    if (INST[i][0] === "エレキギター") return eguitar(d, f);
    if (i === 0 && window.PIANO_SAMPLES) return piano(d, n, release(i));
    let ph = 0;
    for (let k = 0; k < d.length; k++) {
      const t = k / RATE;
      ph += 2 * Math.PI * f * (1 + vib * Math.sin(2 * Math.PI * 5.5 * t)) / RATE;
      let v = 0;
      for (let j = 0; j < h.length; j++) if (h[j] && f * (j + 1) < RATE / 2) v += h[j] * Math.sin(ph * (j + 1));
      d[k] = v * amp * Math.min(1, t / att) * Math.exp(-decay * t) * Math.min(1, (d.length - k) / (.06 * RATE));
    }
  });
  const drum = (i) => pcm("d" + i, DRUM[i][4], (d) => {
    const [, f0, f1, noise, sec] = DRUM[i];
    let ph = 0, last = 0;
    for (let k = 0; k < d.length; k++) {
      const t = k / RATE, w = Math.random() * 2 - 1;
      ph += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * 30)) / RATE;
      const nz = f0 > 2000 ? (w - last) / 2 : w;
      last = w;
      d[k] = .6 * (nz * noise + Math.sin(ph) * (1 - noise)) * Math.exp(-5 * t / sec) * Math.min(1, (d.length - k) / 100);
    }
  });
  const num = (v) => H.toNum(v), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrap = (v, len) => ((((Math.round(num(v)) - 1) % len) + len) % len);
  const tempo = () => H.tempo() || 60;
  const seconds = (beats) => clamp(num(beats), 0, 100) * 60 / tempo();
  function play(T, data) {
    const volume = T.volume ?? SCN.ownerOf(T.c || T.src?.c)?.s?.ex?.volume ?? 100;
    const fx = T.sfx || {};
    A.play(data, { group: T.id, volume, guard: () => !T.dead, pitch: fx.pitch || 0, pan: fx.pan || 0 })
      .catch((e) => { if (e.name !== "AbortError") window.toast("音の再生に失敗しました: " + e.message); });
  }
  function* hold(T, th, sec) {
    const end = H.now() + sec * 1000;
    while (H.now() < end) {
      yield;
      if (th.stop || T.dead) return;
    }
  }
  H.CATS.splice(H.CATS.findIndex((c) => c.id === "sound") + 1, 0, { id: "music", n: "音楽", c: "#0fbd8c" });
  H.PAL.music = [];
  H.menuDefs.drum = () => DRUM.map((d, i) => [String(i + 1), `(${i + 1}) ${d[0]}`]);
  H.menuDefs.instrument = () => INST.map((d, i) => [String(i + 1), `(${i + 1}) ${d[0]}`]);
  SCN.def("music_drum", "music", "stack", "[D]のドラムを[B]拍鳴らす", { D: ["m", "drum", "1"], B: ["n", 0.25] },
    function* (T, V, th) {
      const sec = seconds(V.B);
      play(T, drum(wrap(V.D, DRUM.length)));
      yield* hold(T, th, sec);
    });
  SCN.def("music_rest", "music", "stack", "[B]拍休む", { B: ["n", 0.25] },
    function* (T, V, th) { yield* hold(T, th, seconds(V.B)); });
  SCN.def("music_note", "music", "stack", "[N]の音符を[B]拍鳴らす", { N: ["n", 60], B: ["n", 0.25] },
    function* (T, V, th) {
      const sec = seconds(V.B), n = clamp(num(V.N), 0, 130);
      if (sec > 0) play(T, note(T.instrument || 0, n, Math.min(sec, 30)));
      yield* hold(T, th, sec);
    });
  SCN.def("music_instrument", "music", "stack", "楽器を[I]にする", { I: ["m", "instrument", "1"] },
    (T, V) => { T.instrument = wrap(V.I, INST.length); });
  // テンポの3ブロックは animation.js の動きのまま、パレットに出す
  for (const op of ["music_settempo", "music_changetempo", "music_gettempo"]) {
    const d = H.BK[op];
    d.cat = "music";
    d.pal = true;
    H.PAL.music.push(op);
  }
})();
