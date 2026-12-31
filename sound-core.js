(function (global) {
  "use strict";
  const MAX_SECONDS = 600,
    MAX_BYTES = 64 * 1024 * 1024;
  let context,
    epoch = 0;
  const decoded = new WeakMap(),
    buffers = new WeakMap(),
    voices = new Set(),
    versions = new Map();
  function audioContext() {
    const Audio = global.AudioContext || global.webkitAudioContext;
    if (!Audio) throw Error("このブラウザはWeb Audioに対応していません");
    if (!context || context.state === "closed") context = new Audio({ sampleRate: 44100 });
    return context;
  }
  function validate(pcm) {
    if (
      !pcm.channels?.length ||
      pcm.channels.length > 2 ||
      !pcm.channels[0].length ||
      pcm.channels.some((c) => c.length !== pcm.channels[0].length) ||
      pcm.channels[0].length / pcm.sampleRate > MAX_SECONDS ||
      !Number.isFinite(pcm.sampleRate) ||
      pcm.sampleRate < 8000 ||
      pcm.sampleRate > 96000
    ) {
      throw Error("音はモノラル／ステレオ、長さ10分以内で読み込んでください");
    }
    return pcm;
  }
  function decodeIMA(bytes) {
    // Scratch legacy sounds use WAVE IMA ADPCM (tag 0x11), which browsers often
    // cannot decode. Decode the real predictor/index blocks rather than dropping them.
    if (bytes.length < 12) return null;
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const word = (p) => String.fromCharCode(...bytes.subarray(p, p + 4));
    if (word(0) !== "RIFF" || word(8) !== "WAVE") return null;
    let fmt, data, fact;
    for (let p = 12; p + 8 <= bytes.length;) {
      const size = v.getUint32(p + 4, true),
        end = p + 8 + size;
      if (end > bytes.length) throw Error("WAVファイルの長さが壊れています");
      if (word(p) === "fmt ") fmt = { p: p + 8, size };
      if (word(p) === "data") data = { p: p + 8, size };
      if (word(p) === "fact" && size >= 4) fact = v.getUint32(p + 8, true);
      p = end + (size & 1);
    }
    if (!fmt || fmt.size < 16 || v.getUint16(fmt.p, true) !== 0x11) return null;
    if (!data || fmt.size < 20) throw Error("ADPCMの音声ヘッダーが壊れています");
    const count = v.getUint16(fmt.p + 2, true),
      sampleRate = v.getUint32(fmt.p + 4, true);
    const alignment = v.getUint16(fmt.p + 12, true),
      bits = v.getUint16(fmt.p + 14, true);
    const perBlock = v.getUint16(fmt.p + 18, true);
    if (
      ![1, 2].includes(count) ||
      bits !== 4 ||
      alignment < count * 4 ||
      !perBlock ||
      sampleRate < 8000 ||
      sampleRate > 96000 ||
      perBlock > Math.floor(((alignment - count * 4) * 2) / count) + 1
    ) {
      throw Error("このADPCM音声の形式には対応していません");
    }
    const capacity = Math.ceil(data.size / alignment) * perBlock;
    const n = fact > 0 && fact <= capacity ? fact : capacity;
    if (!n || n / sampleRate > MAX_SECONDS) throw Error("ADPCMの音は10分以内にしてください");
    const channels = Array.from({ length: count }, () => new Float32Array(n));
    const steps = [
      7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66,
      73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408,
      449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066,
      2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630,
      9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
      32767,
    ];
    const indices = [-1, -1, -1, -1, 2, 4, 6, 8];
    let blockNumber = 0;
    for (let p = data.p; p < data.p + data.size; p += alignment, blockNumber++) {
      const end = Math.min(p + alignment, data.p + data.size);
      if (end - p < 4 * count) throw Error("ADPCMのブロックが途中で切れています");
      const predictor = [],
        index = [],
        positions = [];
      for (let ch = 0; ch < count; ch++) {
        predictor[ch] = v.getInt16(p + ch * 4, true);
        index[ch] = Math.min(88, bytes[p + ch * 4 + 2]);
        positions[ch] = blockNumber * perBlock;
        if (positions[ch] < n) channels[ch][positions[ch]++] = predictor[ch] / 32768;
      }
      let cursor = p + count * 4;
      while (cursor < end)
        for (let ch = 0; ch < count; ch++) {
          // Stereo WAVE interleaves four bytes from each channel, not each nibble.
          for (let j = 0; j < 4 && cursor < end; j++) {
            const value = bytes[cursor++];
            for (const code of [value & 15, value >> 4]) {
              const step = steps[index[ch]];
              let delta = step >> 3;
              if (code & 1) delta += step >> 2;
              if (code & 2) delta += step >> 1;
              if (code & 4) delta += step;
              predictor[ch] = Math.max(
                -32768,
                Math.min(32767, predictor[ch] + (code & 8 ? -delta : delta)),
              );
              index[ch] = Math.max(0, Math.min(88, index[ch] + indices[code & 7]));
              if (positions[ch] < n && positions[ch] < (blockNumber + 1) * perBlock) {
                channels[ch][positions[ch]++] = predictor[ch] / 32768;
              }
            }
          }
        }
    }
    return validate({ channels, sampleRate });
  }
  async function decode(bytes) {
    if (!(bytes instanceof Uint8Array) || !bytes.length) throw Error("音声データがありません");
    let promise = decoded.get(bytes);
    if (!promise) {
      promise = (async () => {
        const ima = decodeIMA(bytes);
        if (ima) return ima;
        let buffer;
        try {
          buffer = await audioContext().decodeAudioData(bytes.slice().buffer);
        } catch {
          throw Error(
            "この音源を読み込めません。破損していないMP3・WAV・OGG・M4A等をお試しください（対応形式はブラウザによります）",
          );
        }
        if (buffer.numberOfChannels > 2)
          throw Error("3チャンネル以上の音源は、先にモノラルかステレオへ変換してください");
        return validate({
          sampleRate: buffer.sampleRate,
          channels: Array.from({ length: buffer.numberOfChannels }, (_, i) =>
            buffer.getChannelData(i).slice(),
          ),
        });
      })();
      decoded.set(bytes, promise);
      promise.catch(() => decoded.delete(bytes));
    }
    return promise;
  }
  const LITTLE_ENDIAN = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
  function encode(pcm) {
    validate(pcm);
    const channels = pcm.channels.length,
      length = pcm.channels[0].length;
    const bytes = new Uint8Array(44 + length * channels * 2),
      v = new DataView(bytes.buffer);
    const text = (offset, s) => {
      for (let i = 0; i < s.length; i++) bytes[offset + i] = s.charCodeAt(i);
    };
    text(0, "RIFF");
    v.setUint32(4, bytes.length - 8, true);
    text(8, "WAVE");
    text(12, "fmt ");
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, channels, true);
    v.setUint32(24, pcm.sampleRate, true);
    v.setUint32(28, pcm.sampleRate * channels * 2, true);
    v.setUint16(32, channels * 2, true);
    v.setUint16(34, 16, true);
    text(36, "data");
    v.setUint32(40, bytes.length - 44, true);
    if (LITTLE_ENDIAN) {
      // 長い音でも速いように、型付き配列へ直接書き込む（結果は下の従来方式と同じ）
      const out = new Int16Array(bytes.buffer, 44, length * channels);
      for (let c = 0; c < channels; c++) {
        const ch = pcm.channels[c];
        for (let i = 0, p = c; i < length; i++, p += channels) {
          let x = ch[i];
          if (x - x !== 0) x = 0;
          else if (x > 1) x = 1;
          else if (x < -1) x = -1;
          out[p] = Math.round(x * (x < 0 ? 32768 : 32767));
        }
      }
      return bytes;
    }
    for (let i = 0, p = 44; i < length; i++)
      for (const channel of pcm.channels) {
        const value = Math.max(-1, Math.min(1, Number.isFinite(channel[i]) ? channel[i] : 0));
        v.setInt16(p, Math.round(value * (value < 0 ? 32768 : 32767)), true);
        p += 2;
      }
    return bytes;
  }
  const length = (pcm) => pcm.channels[0].length;
  function slice(pcm, start, end) {
    return { sampleRate: pcm.sampleRate, channels: pcm.channels.map((c) => c.slice(start, end)) };
  }
  function resample(pcm, rate) {
    if (pcm.sampleRate === rate) return pcm;
    const n = Math.max(1, Math.round((length(pcm) * rate) / pcm.sampleRate));
    return {
      sampleRate: rate,
      channels: pcm.channels.map((c) => {
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const t = (i * pcm.sampleRate) / rate,
            j = Math.min(c.length - 1, Math.floor(t)),
            f = t - j;
          out[i] = c[j] * (1 - f) + c[Math.min(j + 1, c.length - 1)] * f;
        }
        return out;
      }),
    };
  }
  function replace(pcm, start, end, inserted) {
    if (inserted) inserted = resample(inserted, pcm.sampleRate);
    const add = inserted ? length(inserted) : 0,
      n = Math.max(1, length(pcm) - (end - start) + add);
    const channels = Array.from(
      { length: Math.max(pcm.channels.length, inserted?.channels.length || 0) },
      (_, ch) => {
        const out = new Float32Array(n),
          original = pcm.channels[ch] || pcm.channels[0];
        out.set(original.subarray(0, start));
        if (inserted) out.set(inserted.channels[ch] || inserted.channels[0], start);
        out.set(original.subarray(end), start + add);
        return out;
      },
    );
    return validate({ sampleRate: pcm.sampleRate, channels });
  }
  const ENGINES = ["auto", "wsola", "pv", "soundtouch2", "soundtouch"], QUALITIES = ["fast", "standard", "high"], MATERIALS = ["auto", "voice", "instrument", "bgm", "sfx"];
  function transform(pcm, { tempo = 1, semitones = 0, engine = "auto", quality = "standard", material = "auto" } = {}, progress = () => {}) {
    validate(pcm);
    if (
      !Number.isFinite(tempo) ||
      tempo < 0.25 ||
      tempo > 4 ||
      !Number.isFinite(semitones) ||
      Math.abs(semitones) > 24 ||
      length(pcm) / pcm.sampleRate / tempo > MAX_SECONDS ||
      !ENGINES.includes(engine) ||
      !QUALITIES.includes(quality) ||
      !MATERIALS.includes(material)
    ) {
      throw Error("速度は0.25〜4倍、音程は±24半音、処理後の長さは10分以内にしてください");
    }
    // 注: パスは index.html（document.baseURI）基準。ワーカーを移動したらここも直すこと
    const worker = new Worker(new URL("./sound-dsp-worker.js", document.baseURI), {
      type: "module",
    });
    let settled = false,
      rejectPromise;
    const promise = new Promise((resolve, reject) => {
      rejectPromise = reject;
      worker.onmessage = ({ data }) => {
        if (data.progress !== undefined) {
          progress(data.progress);
          return;
        }
        settled = true;
        worker.terminate();
        if (data.error) reject(Error(data.error));
        else resolve(Object.assign(validate({ channels: data.channels, sampleRate: data.sampleRate }), { info: data.info }));
      };
      worker.onerror = (e) => {
        settled = true;
        worker.terminate();
        reject(Error(e.message || "音声処理に失敗しました"));
      };
      // Transfer disposable copies, never detach the editable PCM or undo history.
      const channels = pcm.channels.map((c) => c.slice());
      worker.postMessage(
        { channels, sampleRate: pcm.sampleRate, tempo, semitones, engine, quality, material },
        channels.map((c) => c.buffer),
      );
    });
    return {
      promise,
      cancel() {
        if (settled) return;
        settled = true;
        worker.terminate();
        rejectPromise(new DOMException("キャンセルしました", "AbortError"));
      },
    };
  }
  function stop(group) {
    if (group === undefined) {
      epoch++;
      versions.clear();
    } else versions.set(group, (versions.get(group) || 0) + 1);
    for (const voice of [...voices]) if (group === undefined || voice.group === group) voice.stop();
  }
  /* ステージの音量バー。AudioContextごとに出口のつまみを1つ持つ */
  if (!global.ESVOL) {
    const nodes = new Map();
    let saved = 1;
    try {
      const v = parseFloat(localStorage.getItem("es_stage_volume"));
      if (v >= 0 && v <= 1) saved = v;
    } catch (e) {}
    global.ESVOL = {
      v: saved,
      out(ctx) {
        let n = nodes.get(ctx);
        if (!n) {
          n = ctx.createGain();
          n.gain.value = this.v;
          n.connect(ctx.destination);
          nodes.set(ctx, n);
        }
        return n;
      },
      set(v) {
        this.v = Math.max(0, Math.min(1, Number(v) || 0));
        for (const n of nodes.values()) n.gain.value = this.v;
        try {
          localStorage.setItem("es_stage_volume", this.v);
        } catch (e) {}
      },
    };
  }

  async function play(
    pcm,
    { start = 0, end = length(pcm), group = "editor", volume = 100, guard = () => true, pitch, pan } = {},
  ) {
    const ctx = audioContext(),
      requestEpoch = epoch,
      requestVersion = versions.get(group) || 0;
    await ctx.resume();
    if (requestEpoch !== epoch || requestVersion !== (versions.get(group) || 0) || !guard()) {
      throw new DOMException("再生を取り消しました", "AbortError");
    }
    let buffer = buffers.get(pcm);
    if (!buffer) {
      buffer = ctx.createBuffer(pcm.channels.length, length(pcm), pcm.sampleRate);
      pcm.channels.forEach((c, i) => buffer.copyToChannel(c, i));
      buffers.set(pcm, buffer);
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = Math.max(0, Math.min(1, volume / 100));
    if (pitch) source.playbackRate.value = Math.pow(2, pitch / 120); // Scratch: 音程10 = 1半音
    let panner = null;
    if (pan !== undefined && ctx.createStereoPanner) {
      panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan / 100));
    }
    // ステージの音量バーはプログラミングの音だけに効かせる(音声エディターの試聴は対象外)
    const out = group === "editor" || group === "video-extract" || !global.ESVOL ? ctx.destination : global.ESVOL.out(ctx);
    source.connect(gain);
    if (panner) {
      gain.connect(panner);
      panner.connect(out);
    } else gain.connect(out);
    let finish;
    const ended = new Promise((resolve) => {
      finish = resolve;
    });
    const voice = {
      source,
      gain,
      panner,
      group,
      ended,
      context: ctx,
      startedAt: ctx.currentTime,
      start,
      end,
      stop() {
        try {
          source.stop();
        } catch {}
        cleanup();
      },
    };
    let done = false;
    function cleanup() {
      if (done) return;
      done = true;
      source.disconnect();
      gain.disconnect();
      if (panner) panner.disconnect();
      voices.delete(voice);
      finish();
    }
    source.onended = cleanup;
    voices.add(voice);
    try {
      source.start(0, start / pcm.sampleRate, Math.max(1, end - start) / pcm.sampleRate);
    } catch (error) {
      cleanup();
      throw error;
    }
    return voice;
  }
  function ownerFor(T) {
    return global.SCN?.ownerOf(T.c || T.src?.c)?.s;
  }
  function volumeFor(T) {
    return T.volume ?? ownerFor(T)?.ex?.volume ?? 100;
  }
  async function playTarget(T, name) {
    const owner = ownerFor(T),
      sounds = owner?.ex?.sounds || [];
    let meta = sounds.find((s) => s.name === String(name));
    if (!meta && String(name).trim() && Number.isFinite(Number(name)) && sounds.length) {
      const i = (((Math.round(Number(name)) - 1) % sounds.length) + sounds.length) % sounds.length;
      meta = sounds[i];
    }
    if (!meta) return; // Scratch ignores requests for a nonexistent sound.
    const bytes = owner.snd[meta.md5ext || meta.assetId + "." + meta.dataFormat];
    const requestEpoch = epoch,
      version = versions.get(T.id) || 0;
    const guard = () => !T.dead && epoch === requestEpoch && version === (versions.get(T.id) || 0);
    const pcm = await decode(bytes);
    if (!guard()) return;
    for (const old of [...voices]) if (old.group === T.id && old.meta === meta) old.stop();
    const fx = T.sfx || {};
    const voice = await play(pcm, { group: T.id, volume: volumeFor(T), guard, pitch: fx.pitch || 0, pan: fx.pan || 0 });
    voice.meta = meta;
    await voice.ended;
  }
  function setVolume(T, value) {
    T.volume = Math.min(100, Math.max(0, Number(value) || 0));
    for (const voice of voices) if (voice.group === T.id) voice.gain.gain.value = T.volume / 100;
  }
  // 音の効果(Scratch互換): 音程 -360〜360(10で1半音) / 左右 -100〜100。再生中の音にも、あとから鳴らす音にも効く
  const SFX = { pitch: [-360, 360], pan: [-100, 100] };
  function setEffect(T, name, value, relative) {
    const r = SFX[name];
    if (!r) return;
    const fx = T.sfx || (T.sfx = { pitch: 0, pan: 0 });
    const v = Math.min(r[1], Math.max(r[0], (relative ? fx[name] : 0) + (Number(value) || 0)));
    fx[name] = v;
    for (const voice of voices) {
      if (voice.group !== T.id) continue;
      if (name === "pitch") voice.source.playbackRate.value = Math.pow(2, v / 120);
      else if (voice.panner) voice.panner.pan.value = v / 100;
    }
  }
  function installRuntime(SCN) {
    const H = SCN.H;
    H.CATS.push({ id: "sound", n: "音", c: "#cf63cf" });
    H.PAL.sound = [];
    H.menuDefs.sound = (o) => {
      const sounds = (o && ownerFor(o)?.ex?.sounds) || [];
      return sounds.length ? sounds.map((s) => [s.name, s.name]) : [["", "(音がありません)"]];
    };
    const report = (error) => {
      if (error.name !== "AbortError") global.toast("音の再生に失敗しました: " + error.message);
    };
    SCN.def("sound_start", "sound", "stack", "音[S]を鳴らす", { S: ["m", "sound"] }, (T, A) => {
      playTarget(T, A.S).catch(report);
    });
    SCN.def(
      "sound_playwait",
      "sound",
      "stack",
      "終わるまで音[S]を鳴らす",
      { S: ["m", "sound"] },
      function* (T, A, th) {
        let done = false,
          error;
        playTarget(T, A.S).then(
          () => {
            done = true;
          },
          (e) => {
            done = true;
            error = e;
          },
        );
        while (!done) {
          yield;
          if (th.stop || T.dead) return;
        }
        if (error && error.name !== "AbortError") throw error;
      },
    );
    SCN.def("sound_stopall", "sound", "stack", "すべての音を止める", {}, () => stop());
    H.menuDefs.sfx = () => [
      ["pitch", "音程"],
      ["pan", "左右にパン"],
    ];
    SCN.def("sound_fxchange", "sound", "stack", "[E]の効果を[V]ずつ変える", { E: ["m", "sfx", "pitch"], V: ["n", 10] }, (T, A) =>
      setEffect(T, String(A.E), H.toNum(A.V), true),
    );
    SCN.def("sound_fxset", "sound", "stack", "[E]の効果を[V]にする", { E: ["m", "sfx", "pitch"], V: ["n", 100] }, (T, A) =>
      setEffect(T, String(A.E), H.toNum(A.V), false),
    );
    SCN.def("sound_fxclear", "sound", "stack", "音の効果をなくす", {}, (T) => {
      setEffect(T, "pitch", 0, false);
      setEffect(T, "pan", 0, false);
    });
    SCN.def("sound_setvolume", "sound", "stack", "音量を[V]%にする", { V: ["n", 100] }, (T, A) =>
      setVolume(T, H.toNum(A.V)),
    );
    SCN.def(
      "sound_changevolume",
      "sound",
      "stack",
      "音量を[V]ずつ変える",
      { V: ["n", -10] },
      (T, A) => setVolume(T, volumeFor(T) + H.toNum(A.V)),
    );
    SCN.def("sound_volume", "sound", "r", "音量", {}, (T) => volumeFor(T));
    H.stopSound = stop;
  }
  global.PaintAudio = {
    audioContext,
    decode,
    encode,
    slice,
    replace,
    resample,
    transform,
    play,
    stop,
    playTarget,
    installRuntime,
    length,
    validate,
    MAX_SECONDS,
    MAX_BYTES,
    get activeCount() {
      return voices.size;
    },
  };
})(window);

/* ================================================================
   ここから sound-effects.js（統合前のファイル名）。音の加工（PaintAudio.fx）。sound-core.js の IIFE の後ろ
   ================================================================ */
/* ======================================================================
   sound-effects（sound-core.js 後半）— 音の加工（PaintAudio.fx を追加）
   フェードイン/アウト・エコー・リバーブ・フィルター・音量・ノーマライズ・
   逆再生・無音化・ロボット声・ビブラート・トレモロ・ひずみ・8bit風。
   - 入力の音データ（{sampleRate, channels:[Float32Array…]}）は書き換えず、新しい音を返す
   - 戻り値は PaintAudio.transform と同じ形 {promise, cancel()}（キャンセルは AbortError）
   - 大きな音でも画面が固まらないよう、一定量ごとに処理を譲りながら進める
   ※ sound-core.js の後、sound-editor.js の前に読み込むこと
   ====================================================================== */
(function (global) {
  "use strict";
  const audio = global.PaintAudio;
  if (!audio) throw Error("sound-effects.js は sound-core.js の後に読み込んでください");

  const CHUNK = 1 << 17; // 1回に処理するサンプル数
  const TAIL_MAX_SECONDS = 8; // エコー/リバーブの余韻の最大長
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const abort = () => new DOMException("キャンセルしました", "AbortError");
  const frames = (pcm) => pcm.channels[0].length;
  const copy = (pcm) => ({ sampleRate: pcm.sampleRate, channels: pcm.channels.map((c) => c.slice()) });

  // ---- 長い処理を小分けにして進める ----
  async function chunks(n, ctl, fn) {
    for (let i = 0; i < n; i += CHUNK) {
      if (ctl.cancelled) throw abort();
      const end = Math.min(n, i + CHUNK);
      fn(i, end);
      ctl.done += end - i;
      ctl.progress(clamp(Math.round((100 * ctl.done) / Math.max(1, ctl.total)), 0, 99));
      await tick();
    }
  }
  // 全チャンネル × n サンプルの処理量を宣言してから、チャンネルごとに実行
  async function perChannel(pcm, ctl, n, fn) {
    ctl.total = pcm.channels.length * n;
    ctl.done = 0;
    const out = [];
    for (let ch = 0; ch < pcm.channels.length; ch++) out.push(await fn(pcm.channels[ch], ch));
    return out;
  }
  async function scale(channels, g, ctl) {
    for (const c of channels)
      await chunks(c.length, ctl, (a, b) => {
        for (let i = a; i < b; i++) c[i] *= g;
      });
  }
  // 1.0 を超える音は全体を少し下げて、音割れを防ぐ
  async function limitPeak(channels, ctl) {
    let peak = 0;
    for (const c of channels)
      for (let i = 0; i < c.length; i++) {
        const v = Math.abs(c[i]);
        if (v > peak) peak = v;
      }
    if (peak > 1) {
      await scale(channels, 1 / peak, ctl);
      ctl.notes.push("音割れしないよう、全体の音量を少し下げました。");
    }
  }
  // 余韻の最後に短いフェードアウトを入れて、ぶつっという音を防ぐ
  function endFade(channels, sampleRate, tail) {
    const len = Math.min(Math.round(0.1 * sampleRate), tail);
    for (const c of channels)
      for (let i = 0; i < len; i++) c[c.length - 1 - i] *= len > 1 ? i / (len - 1) : 0;
  }

  // ---- 各加工 ----
  const EFFECTS = {
    fadeIn: {
      label: "フェードイン",
      params: { seconds: [0, 0, 600] },
      async apply(pcm, p, ctl) {
        const n = frames(pcm),
          L = p.seconds > 0 ? Math.min(n, Math.max(1, Math.round(p.seconds * pcm.sampleRate))) : n;
        const out = copy(pcm);
        await perChannel(out, ctl, L, (c) =>
          chunks(L, ctl, (a, b) => {
            for (let i = a; i < b; i++) c[i] *= L > 1 ? i / (L - 1) : 1;
          }),
        );
        return out;
      },
    },
    fadeOut: {
      label: "フェードアウト",
      params: { seconds: [0, 0, 600] },
      async apply(pcm, p, ctl) {
        const n = frames(pcm),
          L = p.seconds > 0 ? Math.min(n, Math.max(1, Math.round(p.seconds * pcm.sampleRate))) : n;
        const out = copy(pcm);
        await perChannel(out, ctl, L, (c) =>
          chunks(L, ctl, (a, b) => {
            for (let i = a; i < b; i++) c[n - L + i] *= L > 1 ? 1 - i / (L - 1) : 0;
          }),
        );
        return out;
      },
    },
    reverse: {
      label: "逆再生",
      async apply(pcm, p, ctl) {
        const n = frames(pcm),
          out = copy(pcm);
        await perChannel(out, ctl, n, (c, ch) =>
          chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) c[i] = pcm.channels[ch][n - 1 - i];
          }),
        );
        return out;
      },
    },
    normalize: {
      label: "ノーマライズ",
      async apply(pcm, p, ctl) {
        let peak = 0;
        for (const c of pcm.channels)
          for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
        if (peak < 1e-5) throw Error("無音のため、ノーマライズできません。");
        const out = copy(pcm),
          g = 10 ** (-1 / 20) / peak; // 最大音量を −1 dB に揃える
        ctl.total = out.channels.length * frames(out);
        ctl.done = 0;
        await scale(out.channels, g, ctl);
        return out;
      },
    },
    gain: {
      label: "音量",
      params: { db: [6, -30, 30] },
      async apply(pcm, p, ctl) {
        const out = copy(pcm),
          g = 10 ** (p.db / 20);
        let clipped = 0;
        ctl.total = out.channels.length * frames(out);
        ctl.done = 0;
        for (const c of out.channels)
          await chunks(c.length, ctl, (a, b) => {
            for (let i = a; i < b; i++) {
              const v = c[i] * g;
              if (v > 1 || v < -1) clipped++;
              c[i] = clamp(v, -1, 1);
            }
          });
        if (clipped) ctl.notes.push("一部が上限を超えて音割れしています。dBを下げてください。");
        return out;
      },
    },
    silence: {
      label: "無音化",
      async apply(pcm) {
        return { sampleRate: pcm.sampleRate, channels: pcm.channels.map((c) => new Float32Array(c.length)) };
      },
    },
    echo: {
      label: "エコー",
      // 間隔(ミリ秒) / 減衰(1回ごとに残る音の割合 %) / 強さ(最初のエコーの大きさ %)
      params: { delayMs: [300, 20, 2000], decay: [50, 5, 90], level: [50, 5, 100] },
      async apply(pcm, p, ctl) {
        const sr = pcm.sampleRate,
          n = frames(pcm),
          D = Math.max(1, Math.round((p.delayMs / 1000) * sr)),
          fb = p.decay / 100,
          mix = p.level / 100;
        const echoes = clamp(Math.ceil(Math.log(0.001 / mix) / Math.log(fb)), 1, 30);
        const tail = Math.max(D, Math.min(echoes * D, Math.round(TAIL_MAX_SECONDS * sr)));
        const total = n + tail;
        const out = await perChannel(pcm, ctl, total, async (x) => {
          const y = new Float32Array(total),
            wet = new Float32Array(total);
          await chunks(total, ctl, (a, b) => {
            for (let t = a; t < b; t++) {
              if (t >= D) wet[t] = (t - D < n ? x[t - D] : 0) + fb * wet[t - D];
              y[t] = (t < n ? x[t] : 0) + mix * wet[t];
            }
          });
          return y;
        });
        endFade(out, sr, tail);
        await limitPeak(out, ctl);
        return { sampleRate: sr, channels: out };
      },
    },
    reverb: {
      label: "リバーブ",
      // 広さ(部屋の大きさ %) / 強さ(残響の大きさ %)   ※ Freeverb 方式
      params: { room: [50, 0, 100], level: [30, 0, 100] },
      async apply(pcm, p, ctl) {
        const sr = pcm.sampleRate,
          n = frames(pcm),
          s = sr / 44100,
          feedback = 0.7 + 0.28 * (p.room / 100),
          damp = 0.4,
          mix = p.level / 100;
        const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617],
          allpasses = [556, 441, 341, 225];
        const tailSeconds = clamp((0.04 * Math.log(1000)) / -Math.log(feedback) + 0.2, 0.5, 6);
        const tail = Math.round(tailSeconds * sr),
          total = n + tail;
        const WET = 3;
        const out = await perChannel(pcm, ctl, total, async (x, ch) => {
          const spread = ch ? Math.round(23 * s) : 0;
          const cb = combs.map((d) => new Float32Array(Math.max(2, Math.round(d * s) + spread))),
            cpos = combs.map(() => 0),
            cstore = combs.map(() => 0);
          const ab = allpasses.map((d) => new Float32Array(Math.max(2, Math.round(d * s) + spread))),
            apos = allpasses.map(() => 0);
          const y = new Float32Array(total);
          await chunks(total, ctl, (a, b) => {
            for (let t = a; t < b; t++) {
              const input = (t < n ? x[t] : 0) * 0.015;
              let acc = 0;
              for (let k = 0; k < 8; k++) {
                const buf = cb[k],
                  v = buf[cpos[k]];
                cstore[k] = v * (1 - damp) + cstore[k] * damp;
                buf[cpos[k]] = input + cstore[k] * feedback;
                if (++cpos[k] >= buf.length) cpos[k] = 0;
                acc += v;
              }
              for (let k = 0; k < 4; k++) {
                const buf = ab[k],
                  v = buf[apos[k]],
                  o = v - acc;
                buf[apos[k]] = acc + v * 0.5;
                if (++apos[k] >= buf.length) apos[k] = 0;
                acc = o;
              }
              y[t] = (t < n ? x[t] : 0) + acc * WET * mix;
            }
          });
          return y;
        });
        endFade(out, sr, tail);
        await limitPeak(out, ctl);
        return { sampleRate: sr, channels: out };
      },
    },
    filter: {
      label: "フィルター",
      // type: lowpass(高音をカット) / highpass(低音をカット) / bandpass(電話・ラジオ風)
      params: { type: ["lowpass"], freq: [1000, 50, 18000] },
      async apply(pcm, p, ctl) {
        const sr = pcm.sampleRate,
          n = frames(pcm),
          f = clamp(p.freq, 20, sr * 0.45),
          w = (2 * Math.PI * f) / sr,
          cos = Math.cos(w),
          Q = p.type === "bandpass" ? 1.2 : Math.SQRT1_2,
          alpha = Math.sin(w) / (2 * Q);
        let b0, b1, b2;
        if (p.type === "highpass") [b0, b1, b2] = [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
        else if (p.type === "bandpass") [b0, b1, b2] = [alpha, 0, -alpha];
        else [b0, b1, b2] = [(1 - cos) / 2, 1 - cos, (1 - cos) / 2];
        const a0 = 1 + alpha,
          c = { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
        const sections = p.type === "bandpass" ? 1 : 2; // 12dB/oct を2段で 24dB/oct に
        const out = await perChannel(pcm, ctl, n, async (x) => {
          const y = new Float32Array(n);
          const st = Array.from({ length: sections }, () => [0, 0, 0, 0]); // x1 x2 y1 y2
          await chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) {
              let v = x[i];
              for (let k = 0; k < sections; k++) {
                const s = st[k],
                  o = c.b0 * v + c.b1 * s[0] + c.b2 * s[1] - c.a1 * s[2] - c.a2 * s[3];
                s[1] = s[0];
                s[0] = v;
                s[3] = s[2];
                s[2] = o;
                v = o;
              }
              y[i] = v;
            }
          });
          return y;
        });
        await limitPeak(out, ctl);
        return { sampleRate: sr, channels: out };
      },
    },
    robot: {
      label: "ロボット声",
      params: { amount: [50, 1, 100] },
      async apply(pcm, p, ctl) {
        const sr = pcm.sampleRate,
          m = p.amount / 100,
          n = frames(pcm),
          w = (2 * Math.PI * 70) / sr; // 70Hz の波を掛け合わせる（リング変調）
        const out = await perChannel(pcm, ctl, n, async (x) => {
          const y = new Float32Array(n);
          await chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) y[i] = x[i] * (1 - m + m * Math.sin(w * i));
          });
          return y;
        });
        return { sampleRate: sr, channels: out };
      },
    },
    vibrato: {
      label: "ビブラート",
      params: { amount: [50, 1, 100] },
      async apply(pcm, p, ctl) {
        const sr = pcm.sampleRate,
          n = frames(pcm),
          depth = ((0.5 + (p.amount / 100) * 5.5) / 1000) * sr, // 0.5〜6ms 分の揺れ
          w = (2 * Math.PI * 5.5) / sr; // 毎秒5.5回
        const out = await perChannel(pcm, ctl, n, async (x) => {
          const y = new Float32Array(n);
          await chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) {
              const pos = Math.max(0, i - depth * (0.5 + 0.5 * Math.sin(w * i))),
                i0 = Math.floor(pos),
                fr = pos - i0;
              y[i] = x[i0] * (1 - fr) + x[Math.min(n - 1, i0 + 1)] * fr;
            }
          });
          return y;
        });
        return { sampleRate: sr, channels: out };
      },
    },
    tremolo: {
      label: "トレモロ",
      params: { amount: [50, 1, 100] },
      async apply(pcm, p, ctl) {
        const sr = pcm.sampleRate,
          n = frames(pcm),
          depth = p.amount / 100,
          w = (2 * Math.PI * 6) / sr; // 毎秒6回
        const out = await perChannel(pcm, ctl, n, async (x) => {
          const y = new Float32Array(n);
          await chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) y[i] = x[i] * (1 - depth * (0.5 - 0.5 * Math.cos(w * i)));
          });
          return y;
        });
        return { sampleRate: sr, channels: out };
      },
    },
    distort: {
      label: "ひずみ",
      params: { amount: [50, 1, 100] },
      async apply(pcm, p, ctl) {
        const n = frames(pcm),
          k = 1 + (p.amount / 100) * 19,
          norm = Math.tanh(k);
        const out = await perChannel(pcm, ctl, n, async (x) => {
          const y = new Float32Array(n);
          await chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) y[i] = Math.tanh(k * x[i]) / norm;
          });
          return y;
        });
        return { sampleRate: pcm.sampleRate, channels: out };
      },
    },
    crush: {
      label: "8bit風",
      params: { amount: [50, 1, 100] },
      async apply(pcm, p, ctl) {
        const n = frames(pcm),
          bits = Math.round(12 - (9 * p.amount) / 100), // 12〜3bit
          step = 2 ** (bits - 1),
          hold = 1 + Math.floor((p.amount / 100) * 8); // 1〜9サンプルごとに値を保持
        const out = await perChannel(pcm, ctl, n, async (x) => {
          const y = new Float32Array(n);
          let held = 0;
          await chunks(n, ctl, (a, b) => {
            for (let i = a; i < b; i++) {
              if (i % hold === 0) held = Math.round(x[i] * step) / step;
              y[i] = held;
            }
          });
          return y;
        });
        return { sampleRate: pcm.sampleRate, channels: out };
      },
    },
  };

  // ---- 引数を範囲内に収める（数値が壊れていても既定値に戻す） ----
  function normalize(name, params = {}) {
    const def = EFFECTS[name];
    if (!def) throw Error("未対応の加工です: " + name);
    const out = {};
    for (const [key, spec] of Object.entries(def.params || {})) {
      const raw = params[key];
      if (key === "type") {
        out.type = ["lowpass", "highpass", "bandpass"].includes(raw) ? raw : spec[0];
      } else {
        const v = Number(raw);
        out[key] = Number.isFinite(v) && raw !== "" && raw !== null ? clamp(v, spec[1], spec[2]) : spec[0];
      }
    }
    return out;
  }

  // PaintAudio.transform と同じ形 {promise, cancel()} を返す。notes は処理後に読める注意書き。
  function run(name, pcm, params = {}, progress = () => {}) {
    const def = EFFECTS[name];
    if (!def) throw Error("未対応の加工です: " + name);
    audio.validate(pcm);
    const p = normalize(name, params),
      notes = [],
      ctl = { cancelled: false, progress, total: 1, done: 0, notes };
    let reject;
    const aborted = new Promise((_, r) => (reject = r));
    const work = (async () => audio.validate(await def.apply(pcm, p, ctl)))();
    work.catch(() => {}); // キャンセル後に遅れて起きるエラーを無視
    return {
      promise: Promise.race([work, aborted]),
      notes,
      params: p,
      cancel() {
        ctl.cancelled = true;
        reject(abort());
      },
    };
  }

  audio.fx = {
    names: Object.keys(EFFECTS),
    label: (name) => EFFECTS[name]?.label || name,
    normalize,
    run,
    TAIL_MAX_SECONDS,
  };
})(window);
