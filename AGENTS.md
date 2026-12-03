# EditorS

Scratch風のエディター一式（コスチューム・音・作曲・アニメーション）。
**すべてのファイルは直下に一列で置く（サブフォルダを作らない）。** 構成の詳細は `README.md`。

## 最重要: ビルド不要・ダブルクリックで起動

- `index.html` をダブルクリック（`file://`）で開いて動くこと。GitHub Pagesでも同じファイルで動くこと。
- Node.js・npm・ローカルサーバー・ビルド工程を必要としない。ES Module（`import`/`export`）と Worker ファイルの直接読み込みは使わない（`file://` で動かない）。
- 変更したら `file://` で開いて確認する（白画面になっていないか、エディター間の移動・素材連携・保存読み込み）。

## 構成の要点

- `index.html`: アニメーション画面。`<style>` ＋ `react-vendor`（圧縮済み React。編集しない）＋ `animation-app`（旧 `animation.ts` ＋ `App.tsx` を読める形に変換したもの。ここを直接編集する）。既存エディターは iframe（`./editors.html`）で表示する。
- 既存エディター: `editors.html` ＋ `style.css` ＋ `core.js` / `color-picker.js` / `costume-editor.js` / `animation.js` / `sound-editor.js` / `editor-switch.js`。作曲は `composer.html` ＋ `composer-app.js`。
- 統合済みのJS（`core.js` / `sound-editor.js` / `editor-switch.js` / `sound-dsp-worker.js`）は、境目に「ここから 〇〇.js」がある。**中の順序は変えない**（`editors.html` の読み込み順そのもの）。
- 音の速度・音程の Worker: `soundtouch.js`（`__soundTouchLibFactory`）と `sound-dsp-worker.js`（`__soundDspWorkerMain`）を `editors.html` で普通に読み込み、`core.js` が関数の中身を Blob にして Worker を作る。
- `soundtouch.js` はLGPLの外部ライブラリ。`LICENSE-soundtouch` / `NOTICE-soundtouch.md` と一緒に残す。
- iframe間の `postMessage` は、`file://` では宛先 `'*'` ＋ `event.source` 照合（`IS_FILE`）。

## 作業の注意

- ファイルを増やす前に、既存ファイルに足せないか考える。足すときは境目コメントを付ける。
- ファイル名・読み込み順を変えたら、`editors.html` / `README.md` / `GITHUB-PAGES.md` / `docs.md` を合わせて直す。
