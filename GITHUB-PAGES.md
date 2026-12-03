# EditorS：GitHub Pages公開と改造

## 起動と公開（ビルド不要）

- **ローカル**: `index.html` をダブルクリックするだけで起動します（`file://` 対応。Node.js・npm・サーバー不要）。
- **GitHub Pages**: このフォルダのファイルを、そのままリポジトリの直下に置いてpushします。
  Settings → Pages → Deploy from a branch → main / (root) を選択します。ビルド工程はありません。
- すべてのファイルは同じ階層（サブフォルダなし）で、参照は相対パスです。`https://<ユーザー名>.github.io/<リポジトリ名>/` のようなサブパスでも動きます。
- 公開に必要なファイルが欠けないよう、`index.html` / `editors.html` / `composer.html` と、そこから読み込む `*.js` / `style.css` / `icon.svg` はすべて同梱です。

## 改造する場所

ファイルの一覧と統合前の名前は [README.md](README.md) を参照。編集後は保存してブラウザを再読み込みするだけで反映されます。

| ファイル | 役割 |
| --- | --- |
| `index.html` | アニメーション画面。`<style>`（配色）／`react-vendor`（編集しない）／`animation-app`（画面・再生・素材受け渡し・補間） |
| `editor-switch.js` | 既存の切り替えバー（prg-label部分）・作曲の起動（composer-editor部分）・エディター間連携 |
| `costume-editor.js` | 既存コスチューム |
| `sound-editor.js` | 既存の音編集（後半は動画音声抽出） |
| `composer-app.js` | 既存の作曲 |

統合したのは「同じ機能で、元々隣り合って読み込まれていたもの」だけです
（`core.js` / `sound-editor.js` / `editor-switch.js` / `sound-dsp-worker.js`）。
統合したファイルの中は「ここから 〇〇.js（統合前のファイル名）」で区切っています。

### file:// で動かすための注意（改造時）

- ES Module（`import` / `export`、`type="module"`）と Worker ファイルの直接読み込みは `file://` では動きません。使わないでください。
- 音の速度・音程の Worker は、`soundtouch.js` の `__soundTouchLibFactory` と `sound-dsp-worker.js` の `__soundDspWorkerMain` の中身を `core.js` が Blob にして起動します。Worker 内で使うコードは、必ずこの関数の中に書いてください。
- `postMessage` は、`file://` のとき宛先 `'*'` ＋ `event.source` の照合を使います（origin が `"null"` になるため）。

Worker 関連（`sound-dsp-worker.js`、`soundtouch.js`）、アイコン、第三者ライセンスは削除しないでください。
Paper.js（図形の結合・マスク・切り抜き）は、`paper-core.min.js`（0.12.17）を同じ場所に置けばオフラインで使えます。置かない場合はCDNから読み込みます（読み込めなくても、ほかの機能は動きます）。
Google Fonts は、コスチュームエディターでWebフォントを選んだときだけ接続します。

## 素材連携

- コスチューム：選択中のベクターはSVG、ビットマップはPNGとしてコピー。
- 音：選択中の音の**現在の編集済み全体**をWAVとしてコピー。
- 作曲：現在の曲をPCMへレンダリングしてWAVとしてコピー。長い曲は時間がかかります。
- アニメーション画面上の「素材連携」、または既存画面の「アニメーションへ送る」を使います。
- 音声はタイムラインに配置され、再生ヘッドと連動して再生します。開始・終了・音量を調整できます。
- 現在のコンポジションは10秒です。長い音は先頭10秒までの配置が初期値です。
- 「現在フレームをコスチュームへ」は新しいコスチュームにPNGを追加します。元のコスチュームは上書きしません。
- 音声レイヤーの「選択音声を音で編集」は音ライブラリに新しい音を作ります。
- コピー連携でありライブリンクではありません。元素材を編集したら再送信してください。
- 曲へ戻すための音符逆変換、アニメーション音声の動画への合成書き出しは未実装です。
- `.esanim` には音声もdata URLとして内包します。容量が増えるため重要な作品はファイル保存してください。
- 自動保存はこのブラウザだけのlocalStorageです。GitHub上へのアップロードや共有保存は行いません。
- 既存EditorS側のプロジェクトと新しい `.esanim` は別形式のまま保持します。

## 実装状況（旧 IMPLEMENTATION.md）

### Phase 0
The uploaded static EditorS source is retained in the project root (flat layout, no subfolders), including licenses.
Existing `animation.js` exposes `window.SCN`, uses scene/block data and `ced_scn`
storage, and is not replaced. Existing scripts share globals and CSS, so they
run inside a same-origin iframe to avoid collisions with the new React module.
The prg-label part of `editor-switch.js` (formerly `prg-label.js`) changes visible SCR launch/title labels and extends the existing
purple bar / PaintNav with an independent animation workspace switch. Its script
tag (now the merged `editor-switch.js`) is the only change to the original HTML. Other source files remain unchanged.
The previously added Studio header is removed. The original application stays
mounted, while the animation workspace is displayed directly below its purple
menu bar. A ResizeObserver tracks wrapped bar height for tablet layouts.
Same-origin, source-checked messages coordinate workspace selection without
resetting either editor's state; legacy project formats remain unchanged.
Costume, audio, composition and Scratch save/export functionality stay in the
original application. Network-loaded paper.js still requires connectivity.

### Initial implementation
- Independent Japanese animation workspace, original-editor navigation.
- Representative editable composition with text, shapes and image/SVG import.
- Layer selection, move, rotation/scale tools, visibility, locking, duplication,
  deletion, rename, color, text, blur and glow.
- Basic per-property position/scale/rotation/opacity keyframes, draggable
  timeline keys, linear/ease/hold interpolation, read-only value graph.
- Playback, frame advance, loop, timeline seek and zoom, grid/safe-area overlays.
- Basic undo/redo for committed property and layer actions.
- Separate localStorage autosave, versioned JSON `.esanim` download/open.
- Current frame PNG export using SVG rasterization.
- Snapshot transfer from selected costume (SVG/PNG), selected edited sound (WAV)
  and current composer scene (rendered WAV); source media is not overwritten.
- Audio layers with timeline-synchronized HTML audio preview, volume and placement
  start/end controls. Audio is included in `.esanim` as data URLs.
- Current frame → new costume; audio layer → new sound-editor library entry.
- `npm run build` (alias `npm run export:pages`) builds a Figma-independent static distribution of 12 files
  in one flat directory. The development sources are now flat as well (no `src/` or `public/` folders).
- Interpolation lives in `animation.ts`. Later restructuring: all folders were removed and some scripts were merged (see the file list in `README.md`).
- A separate preview tab verified real selected-costume SVG transfer and
  selected-sound WAV transfer (one-second PCM fixture), including audio-layer
  rendering. The fixture's motion localStorage snapshot was restored afterward.
  Full composer rendering and reverse-transfer interaction regression testing
  are not yet performed.

### Not complete / not claimed
Composition settings and multiple compositions, editable Bezier graph handles,
multiple selection, masks/mattes, parent relationships, precomposition, camera,
video media handling, advanced audio waveform/fades/keyframes, layer reordering, custom paths, rich
typography, animated effects, robust asset relinking, backup management,
WebM/MP4/GIF/sequences/WAV mix export, 3D interchange and live-linked asset editing.
The graph is a value preview and is not the requested full graph editor.
No backend exists; autosave is browser-local and may be removed with site data.
`.esanim` is a new format and never overwrites legacy project formats.
Full original-editor regression tests and video-file playback validation have
not been performed. This remains a foundation, not the
specification's completion milestone.
