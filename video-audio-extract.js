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
