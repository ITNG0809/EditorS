# EditorS ドキュメント

機能ごとの仕様メモと調査結果を、1つにまとめたものです（以前は docs-*.md と SOUND-QUALITY.md に分かれていました）。

- [Scratch対応の音エディター](#scratch対応の音エディター)
- [音エディター: 音程変更・速度変更の音質](#音エディター-音程変更速度変更の音質)
- [動画音声抽出](#動画音声抽出)
- [作曲エディター（BGM-notpc の統合）](#作曲エディターbgm-notpc-の統合)
- [アニメーションの実行エンジン（TurboWarp / Scratch 方式）](#アニメーションの実行エンジンturbowarp--scratch-方式)
- [重いプロジェクトを軽く動かすための仕組み](#重いプロジェクトを軽く動かすための仕組み)
- [Scratchプログラムの取り込み](#scratchプログラムの取り込み)
- [PaintEditor: TurboWarp Canvas compatibility](#painteditor-turbowarp-canvas-compatibility)
- [アニメーション: ステージモニター（チェックボックスとスライダー）](#アニメーション-ステージモニターチェックボックスとスライダー)

---

<!-- 統合前: docs-sound-editor.md -->
## Scratch対応の音エディター

### 開く・読み込む

上部メニューの「アニメーション」の**すぐ右の「音」**で開きます。
右上で編集するスプライト／ステージを選べます。

- 「音を読み込む」からMP3・WAV・OGG・M4A・FLACなどを選びます。複数選択も可能です。
  MP3・WAV・OGG・M4A・FLACは実Chromiumで読み込みを検証済みです。
  AAC・AIFF・WebM等はブラウザの`decodeAudioData`が対応していれば読み込めます。
- `.sprite3`／`.sb3`に含まれる音も、読み込んだスプライト／ステージのライブラリへ
  そのまま表示されます。音エディターのファイル選択からScratchファイルを開くこともできます。
- `.sprite3`の既存確認で「新しいスプライトとして追加」を選ぶと、音も含めて取り込みます。
  従来の「コスチュームを追加」は画像のみの操作として残しています。
- Scratch旧形式のWAV **IMA ADPCM（形式タグ0x11）**は、専用デコーダーで読み込めます。
  RIFFチャンク・サンプルレート・ブロックヘッダー・予測値・インデックスを実際に解釈します。
- 音声のデコードと加工はブラウザ内で行い、音源を外部サーバーへ送信しません。

### 編集

- 波形をドラッグして範囲選択します。開始・終了秒の数値入力も使えます。
- クリックすると挿入位置になります。カーソル位置への貼り付け、選択範囲の置き換えに対応します。
- **切り取り・コピー・貼り付け・範囲削除・選択範囲だけ残す**を用意しています。
  コピーした音は、別の音や別のスプライトへも貼り付けできます。
- コピー＆ペーストのクリップボードはこのアプリ内専用です。
  OSの任意の音声クリップボードへのアクセスは行いません。
- **元に戻す／やり直し**に対応しています。波形を不変データとして履歴に持ち、
  最大20操作、履歴メモリー約96 MiBを目安に古い操作を破棄します
  （大きい音でも直前の1操作は保持します）。
- 音全体を切り取った場合は、有効なScratch WAVとして保存できるよう1サンプルの無音を残します。
- 音の名前を変更すると、静的なScratch音メニューと取り込み済み音ブロックの参照も追従します。
  名前変更のUndo／Redoでも参照を更新します。
- 音そのものの削除は確認付きで行います。この削除はUndo対象外です。

#### 速度と音程は独立

| 操作                              | 変わるもの             | 保つもの               |
| --------------------------------- | ---------------------- | ---------------------- |
| スピード（0.25〜4倍のプリセット） | 選択範囲の長さ・テンポ | 音程                   |
| 音程（±24半音までのプリセット）   | 音の高さ               | 選択範囲の長さ・テンポ |

選択範囲がない場合は音全体に適用します。範囲外のPCMサンプルは変更しません。
処理中もメインスレッドをブロックしないようWeb Workerを使い、
キャンセル・エディターを閉じる操作では未完了の処理を破棄します。

`AudioBufferSource.playbackRate`を変更しただけの処理ではありません。
同梱の**SoundTouchJS 0.2.1**で実際に新しいPCMを生成し、加工結果を保存します。
ステレオは左右を連動させて処理します。タイムストレッチ／ピッチシフトの性質上、
音源や極端な設定によって音質の変化・つなぎ目の違和感が発生することがあります。

#### ショートカット

波形や編集画面にフォーカスがあるとき：

- Ctrl／Command + A：すべて選択
- Ctrl／Command + C／X／V：コピー／切り取り／貼り付け
- Ctrl／Command + Z、Shift + Z、Ctrl + Y：元に戻す／やり直し
- Space：再生／停止
- Delete／Backspace：選択範囲を削除
- Escape：閉じる

文字・数値入力欄では入力欄の標準操作を優先します。
音編集のショートカットが裏側のコスチュームを変更しないよう分離しています。

### 音の加工（フェード・エコーなど）

「スピード」「音程」の下の**「音の加工」パネル**から使います。小さなボタン・入力欄で、
縦・横のスペースをとらないようにしています（ボタン高さ28px。画面幅が狭いときは折り返します）。
**選択範囲があればその範囲に、なければ音全体に**適用し、すべて「元に戻す」「やり直す」に対応します。
処理中は進捗が表示され、「処理をキャンセル」で止められます（キャンセルしても音は変わりません）。

| 加工 | 内容 | 設定 |
|---|---|---|
| フェードイン／フェードアウト | 音を直線的に0から元の大きさへ／元の大きさから0へ | 長さ（秒）。空欄＝範囲全体 |
| 逆再生 | 並びを逆にする | なし |
| ノーマライズ | 最大音量を −1 dB に揃える（無音は不可） | なし |
| 選択範囲を無音に | 選択した範囲だけを無音にする（長さは変わらない） | 範囲選択が必要 |
| 音量 | 大きく・小さく | −30〜+30 dB（+6dBでおよそ2倍） |
| エコー | やまびこ。余韻のぶん長くなる | 間隔 20〜2000ms／減衰 5〜90%／強さ 5〜100% |
| リバーブ | 部屋の響き（Freeverb方式）。余韻のぶん長くなる | 広さ 0〜100%／強さ 0〜100% |
| フィルター | ローパス（こもらせる）／ハイパス（低音を削る）／バンドパス（電話風） | 周波数 50〜18000Hz |
| 変化 | ロボット声／ビブラート／トレモロ／ひずみ／8bit風 | 強さ 1〜100% |

- 範囲外の数値は自動で補正され、入力欄にも反映されます。
- エコー・リバーブは余韻が付くため、選択範囲に使うと**その後ろの音が余韻のぶん後ろにずれます**（元に戻せます）。
  余韻は最大8秒で、最後は短くフェードして「ぶつっ」と切れないようにしています。
- 音量・エコー・リバーブ・フィルターで1.0を超える場合は、エコー・リバーブ・フィルターは全体を自動で少し下げ、
  音量は上限で頭打ちにして「音割れしています」と表示します。
- 加工後の音も、従来どおりScratch互換のWAVとして保存されます（保存形式・プロジェクト形式は変わりません）。
- 計算は `sound-core.js`（後半の「sound-effects」部分）（`PaintAudio.fx`）にあり、入力の音は書き換えず新しい音を返します。
  長い音でも画面が固まらないよう、処理を小分けにして進めます。
- 新しい加工を足すときは、`sound-core.js`（後半の「sound-effects」部分） の `EFFECTS` に1つ追加し、`sound-editor.js` の
  パネルHTML・`FX_INPUTS`・`actions` に対応するボタンを追加します。

### 保存・Scratchとの互換性

- 編集や通常音源の読み込み結果は16-bit PCM WAVへ変換します。
  `assetId = MD5(bytes)`、`md5ext`、`dataFormat`、`rate`、`sampleCount`を更新し、
  既存の`ex.sounds`と`snd`へ格納します。新しいプロジェクト形式は作っていません。
- Scratchから読み込んだ未編集のMP3／ADPCM等は、元のバイト列を保持します。
  最初の編集以降はWAVになります。Undoは音声内容を戻しますが、元の圧縮形式には戻しません。
- 「WAVを書き出す」で音単体を保存できます。
- **「音を含めてプロジェクト保存」**で、音を含むプロジェクトJSONを保存できます。
  通常のプロジェクト保存・読み込み、sprite3／sb3書き出しにも反映されます。
- 既存の自動バックアップは容量制約からサウンドファイルを除外します。
  **音を残すには、音を含むプロジェクト保存またはScratch形式書き出しを行ってください。**
- 複数の音が同じアセットを参照している場合、片方を編集・削除しても他方のデータを消しません。
- 読み込めない音源はエラー表示し、既存の音を上書きしません。

### アニメーションでの使用

既存のブロックエンジンへ音カテゴリを追加しています。

- 音を鳴らす／終わるまで音を鳴らす
- すべての音を止める
- 音量を設定／増減／取得

Scratchファイルの対応する音ブロックも変換します。
停止、リセット、クローン削除時には関連音源を解放し、デコード待ちだった音が後から鳴ることも防ぎます。
ここでの音程・速度加工は音データへ適用する編集機能です。
Scratchの全リアルタイム音響効果・音楽拡張・録音機能を実装したものではありません。

### 制限と構成

- 1ファイル64 MiB、デコード後／編集後の音は10分まで。
- モノラル／ステレオ、8〜96 kHz。3チャンネル以上は明示的なエラーにします。
- 通常の音源はWeb Audioでデコードするため、対応コーデックはブラウザ依存です。
- ADPCM対応はScratchで使われるIMA WAVEであり、すべてのADPCM方式ではありません。
- ページ再読み込み後に続けるには、事前に保存したプロジェクトを読み込みます。
- SoundTouchJSのライセンス・差し替え可能なモジュール本体は
  `js/vendor/soundtouch/`に同梱しています（LGPL 2.1以降）。

主な実装：

- `js/sound-core.js`：PCM／WAV／ADPCM、再生、音ブロック
- `js/sound-dsp-worker.js`：SoundTouchのオフライン加工
- `sound-core.js`（後半の「sound-effects」部分）：フェード・エコー・リバーブ・フィルターなど14種の加工（`PaintAudio.fx`）
- `js/sound-editor.js`、`css/style.css`（音エディター部分）：編集UIと既存ストレージの接続

### テスト

検証結果：音編集17項目、Scratchプログラム取り込み10項目、
Animated Text回帰14項目の**計41項目が成功**し、`pnpm build`も成功しました（※整理前の構成での結果。現在はビルド工程のない静的サイトです）。

`tests/sound-editor.mjs`は、FFmpegで生成した実音源をChromiumで読み込みます。
速度変更後の周波数、音程変更後のサンプル数、左右チャンネル、部分加工、
コピー＆ペースト、Undo／Redo、キャンセル、実再生、Scratchアーカイブ取り込み、
プロジェクトの往復保存、壊れた音源の拒否などを検証します。
テスト用にFFmpegとPlaywright Coreが必要です（製品の実行時には不要）。

```sh
PLAYWRIGHT_MODULE=/tmp/paint-test/node_modules/playwright-core/index.mjs \
node tests/sound-editor.mjs
```

`tests/sound-effects.mjs`は音の加工のテストです。第1部（数値検証16項目：フェードの値、エコーが0.5→0.25→0.125と減衰、
フィルターの周波数特性、キャンセル、10分超の拒否など）はブラウザ不要で、`FX_UNIT_ONLY=1`でここだけ実行できます。
第2部（画面操作14項目：各ボタンの動作、元に戻す、UIの小ささ、10分の音でのキャンセルなど）は実Chromiumで動かします。

プロジェクトのルートを静的サーバーで配信（例：`python3 -m http.server 3000`）して実行します。`PREVIEW_URL`で接続先を指定できます。

---

<!-- 統合前: SOUND-QUALITY.md -->
## 音エディター: 音程変更・速度変更の音質

### 使い方
音エディターの「スピード・音程の処理方法」で、スピード/音程の両方に共通の設定を選びます（選択は保存されます）。

| 設定 | 選択肢 |
|---|---|
| 音の種類 | おまかせ（自動判定）/ 声 / 楽器 / BGM / 効果音 |
| 品質 | 高速 / 標準 / 高品質 |
| エンジン | 高品質エンジン（おすすめ）/ WSOLA / 位相ボコーダー / SoundTouch調整版 / 従来（これまでと同じ設定） |

処理後のメッセージに、実際に使った方式が出ます。新エンジンが例外を出した場合は従来方式へ自動で切り替わります。
範囲選択・Undo/Redo・Scratch互換の保存形式・Web Worker処理は従来のままです（出力は同じPCM）。

### 現状調査（SoundTouchJS 0.2.1）
- 従来の設定: シーケンス長=自動(約50〜125ms)、探索窓=自動(約15〜25ms)、オーバーラップ=8ms、高速探索=ON。左右は同時に相関を取るので同期は保たれる。
- 劣化の原因（測定で確認）
  1. 先頭・立ち上がりがクロスフェードで弱まる（短いクリック音のピーク 0.80→0.08）。
  2. 長いシーケンスで、ゆっくり再生時にドラムのヒットが重複/欠落（BGMを0.5倍速でオンセット一致率0.12）。
  3. 音程変更が線形補間で、折り返し雑音が出る（±24半音で顕著）。

### 実装
- SoundTouch調整版: シーケンス60ms / 探索窓15ms / 重なり8ms / 全探索 / 先頭に無音の助走20ms。
- 新エンジン（WSOLA）: 立ち上がり位置で区切って処理（アタックを一度だけ元のまま通す）、左右同時の粗密2段探索、放物線補間+3次補間による小数サンプル位置合わせ。音程は時間伸縮のあと、Kaiser窓sincのリサンプリング（折り返し防止付き）で変える。
- 位相ボコーダー: 位相ロック、左右の位相関係を保持、立ち上がりは元波形で置き換え。
- 品質3段階: 高速=粗探索を粗く/8タップ、標準=標準、高品質=細かい探索/32タップ/大きいFFT。

### 測定結果（合成音・標準品質・値が良い方向は各行の右）
| 項目 | 従来 | SoundTouch調整版 | 新エンジン | 位相ボコーダー | Rubber Band(基準) |
|---|---|---|---|---|---|
| 周期音の純度 音程変更 dB（低いほど良い） | -30.2 | -32.5 | -40.5 | -41.1 | -25.9 |
| 周期音の純度 速度変更 dB | -34.6 | -39.0 | -40.0 | -40.5 | -16.7 |
| 和音の純度 速度変更 dB | -13.1 | -14.9 | -18.4 | -14.6 | -6.6 |
| 5回連続加工後の純度 dB | -30.4 | -33.6 | -38.7 | -41.1 | -5.0 |
| BGMオンセット一致率（高いほど良い） | 0.52 | 0.74 | 0.88 | 0.92 | 0.75 |
| 立ち上がり時間の比（1.0が理想） | 1.50 | 1.21 | 0.96 | 1.51 | 2.17 |
| プリエコー dB（低いほど良い） | +3.7 | +2.3 | -1.5 | -0.2 | +7.2 |
| 効果音ピーク変化 dB（0が理想） | -5.3 | -3.2 | 0.0 | -0.4 | -6.9 |
| 往復変換の誤差 dB（低いほど良い） | 7.36 | 5.77 | 5.01 | 6.06 | 10.25 |
| 音程誤差 cent | 1.6 | 1.6 | 0.0 | 0.0 | 3.5 |

- ステレオ（左右の時間差・レベル差）は全エンジンで維持（差は出ない緩いテスト）。
- 高速/標準/高品質の差は、これらの指標ではごく小さい（高品質は往復誤差が標準よりやや大きい）。差は主に処理時間とリサンプリング精度。
- 処理時間（60秒のステレオBGM、このPCのNode上）: 高速1.8秒 / 標準3.5秒 / 高品質9.8秒、位相ボコーダー約3秒、SoundTouch調整版4.9秒、従来0.3秒。タブレットでは数倍かかる見込み（未測定）。上限の10分では標準で約35秒×タブレット係数。

### できていないこと・注意
- 実際の再生音の試聴は、このテストでは行えていません（`samples` の聞き比べ用音声は別に用意）。測定は合成音での代理指標です。
- 位相ボコーダーは、周期音の純度は最も高い一方、アタックがなまります（立ち上がり比1.51）。「おまかせ」では使わず、手動で選べます。
- 「おまかせ」の音の種類判定は合成音で確認しただけで、実際の録音での精度は未確認です。合わないときは手動で選んでください。
- Rubber Band（GPL）と Signalsmith Stretch（MIT、WASM版あり）は、ネットワークがなく取得できなかったため組み込んでいません。容量・ブラウザ対応・タブレット性能は未確認です。Rubber Band は比較の基準としてのみ使用しました。
- 外部サーバーへの音声送信はありません（すべてブラウザ内のWorkerで処理）。

### エンジンの追加・戻し方
`sound-dsp-engines.js` の `render()` が `engine` 名で分岐します。新エンジンは同じ形の関数を足して分岐と `ENGINES`（sound-core.js）・UIの選択肢に加えます。従来の動作は「従来」を選ぶか、`engine:"soundtouch"` を渡せば戻ります。検証ツールは別ファイル `sound-quality-lab.zip`（展開すればそのまま動く）。

---

<!-- 統合前: docs-video-extract.md -->
## 動画音声抽出

音エディターの左サイドバー「動画から音声を抽出」から開く専用画面です（`video-audio-extract.js`）。動画ファイルは書き換えません。処理はすべてブラウザ内で行います。

### 使い方
1. 動画を選ぶ（またはドラッグ＆ドロップ）。ファイル名・長さ・サイズ・解像度が出ます。「別の動画を読み込む」で差し替え。
2. 動画を再生しながら範囲を決める。タイムラインのつまみのドラッグ、数値入力、「現在位置を開始/終了に」、つまみにフォーカスして矢印キー（0.1秒、Shiftで1秒）で調整できます。トラックを押すと再生位置が動きます。
3. 「選択範囲を再生」で範囲だけを確認（終わりで自動停止、ループも可）。
4. 「選択範囲を抽出」または「動画全体の音声を抽出」。
5. 抽出後に「音エディターで編集する」「WAVとして保存」「別の範囲を抽出する」を選べます。「抽出したらすぐ音エディターで開く」にチェックすると、抽出直後に音エディターへ渡します。

音エディターへ渡した音は、読み込んだ音と同じ扱い（Scratch互換WAVとして保存・プロジェクト／ZIPに含まれる・速度/音程変更などが使える）です。「動画から音声を抽出」で再び開くと、読み込んだ動画がそのまま残っています。

### iPhone（.mov）の動画への対応
- iPhoneの画面収録・撮影動画（.mov、H.264＋AAC）から音声を取り出せるようにしました
- 動画の中身（音声トラック）を直接読んで確認できた場合は、ブラウザの `audioTracks` が空でも「音声なし」にしません（iPhoneのSafari系は、読み込み直後に空になることがあり、音声があっても「音声トラックがありません」と誤判定していたため）。ブラウザの情報で「音声なし」と判断するのは、中身を直接読めない動画だけです
- 「MP4直接読み出し」は、AACをむき出し（ADTS）で渡してデコードし、失敗したり音声が極端に短い場合は、AACフレームから小さなM4A（MP4）を組み立て直してデコードします（`composer` ではなく `video-audio-extract.js` 先頭のデマルチプレクサの `toM4a`）。M4Aの組み立ては ffmpeg で元の動画とサンプル単位で一致することを確認済み

### 抽出方式（上から順に試し、失敗したら次へ）
| 方式 | 内容 | メモリ・速度 |
|---|---|---|
| MP4直接読み出し | MP4/MOV(AAC・MP3)の音声トラックだけを、必要な範囲だけ読む（`video-audio-extract.js` 内のMP4読み出し部分） | 非常に軽い。40分・35MBの動画から10分を約3秒 |
| ファイル一括デコード | ファイル全体を `decodeAudioData` し、範囲を切り出す | 300MB・約19分相当まで。それ以上は使わない |
| 再生しながら取り込み | 非表示の動画を実時間で再生して録る | 範囲の長さと同じ時間がかかる。形式を選ばない最後の手段 |

- 5.1/7.1などの多チャンネルはステレオに合成します。
- 音エディターの上限（10分）を超える範囲は、理由を表示して抽出しません。
- 音声トラックのない動画はエラーを表示します（MP4/MOVは中身を直接確認、ほかはブラウザの情報で判定）。
- 動画を再生できない形式（コーデック未対応）は、原因とMP4(H.264+AAC)/WebMへの変換の案内を出します。

### 組み込み
- `sound-editor.js` … ボタン、`PaintSoundEditor.addPcm(pcm, name)`（外部で作ったPCMを新しい音として追加）。動画画面が開いている間は音エディターのショートカットを止めます。
- `style.css` … 末尾の「動画音声抽出」ブロック（`#video-extract`）。
- `index.html` … `sound-editor.js` の後ろに `video-audio-extract.js`（MP4読み出し部品も含む）を読み込みます。

---

<!-- 統合前: docs-composer.md -->
## 作曲エディター（BGM-notpc の統合）

EditorS の4つ目のエディターです。ピアノロール・ソングエディター・音源（内蔵シンセ/SF2）・ミキサー・エフェクト・オートメーションなど、BGM-notpc の機能と操作はそのまま使えます。

### 開き方
- メニューバーの「作曲」
- アニメーション／音エディターなど、ほかの画面の切り替えボタンにある「作曲エディター」

作曲エディターの上のバーから、ほかのエディターへ移れます。移ると、鳴っている曲は止まります。作りかけの曲は、ほかの画面へ移っても、ページを閉じるまで残ります（ファイルへの保存は従来どおり手動です）。

### 保存・読み込み・書き出し（BGM-notpc本来の機能）
- 保存／別名／開く：`.bgmnp`（Ctrl+S でも保存）。対応ブラウザでは保存先を選んで上書き保存、非対応ブラウザではダウンロード／ファイル選択
- JSON の書き出し・読み込み、WAV など音声の書き出し、MIDI の書き出し・読み込み、SF2 の読み込み・ライブラリ・音色を選んでの書き出し
- SF2の音質: SF2が持つフィルター(カットオフ/レゾナンス)、モジュレーションエンベロープ、LFO(ビブラート等)、音量エンベロープの遅延/ホールド/dB直線の減衰、24bitサンプル(sm24)、左右ペアのサンプルの自動パンに対応しています。マスターの「仕上げ」は、既定の「ナチュラル」(ピークだけ抑える)と「旧コンプ」(従来の強い圧縮)を選べます
- 作曲エディターの曲（シーン）は EditorS のプロジェクト（.costume）には含まれません。必ず `.bgmnp` で保存してください。音エディターへ渡した曲の音（WAV）はプロジェクトに含まれます

### 複数の曲（シーン）と、曲を音エディターへ渡す
**シーン（作曲エディター）**
- 上のバー「シーン」で、アニメーションのシーンのように曲を複数作れます。追加／複製／名前の変更（タブのダブルクリックでも可）／左右へ移動／削除。名前は自由に付けられます（最大40文字）
- 1シーン = 1曲ぶんのデータ全部（トラック・パターン・ソング・音源・エフェクト・BPM）。切り替えても他のシーンには影響せず、元に戻す(↶)の履歴もシーンごとに別
- 作品名と保存ファイルは全シーン共通。`.bgmnp` / JSON には全シーンが入ります（今のシーンが従来どおりの本体、全シーンの一覧が `"scenes"`）。シーンのスキャン用 id も保存されるので、同じファイルを開き直すと音エディターの曲の音と再びつながります。古い1曲だけのファイルもそのまま開けます
- 実装: `composer-app.js` 末尾の「composer-scenes」ブロックと `composer.html` の `#scbar`

**曲の音（音エディター）**
- 作曲エディターのバーの「音エディターへ」、または音エディター左の「作曲エディターの曲を追加」から、曲を**今のスプライトの音**として追加します（44.1kHz・ステレオ、曲の終わりの無音は除く、10分まで）
- 「曲の音」は特殊な見た目です: 一覧は橙〜ピンクの「曲」バッジ付き、上に「曲」の帯（曲を編集／曲から作り直す）、波形の背景に曲の音符が重なります
- 中身は普通のWAVなので、切り取り・コピー・フェード・スピード・音程・エコーなどの編集は**他の音とまったく同じ**にできます。プロジェクト保存・Scratch用書き出しも同じ（Scratch用の書き出しからは曲とのつながり情報 `song` を外します）
- 曲を作曲エディターで変えると「更新あり」になります。波形を編集していない音は、選んだとき・作曲エディターから戻ったときに自動で最新の曲に更新。編集済みの音は自動では上書きせず、「曲から作り直す」（元に戻す操作で戻せます）か「このまま使う」を選べます。編集を加えると、背景の音符の重ね表示は外れます（位置がずれるため）
- 作曲エディターに曲がない（ファイルを開いていない・シーンを削除した）ときも、音としてはそのまま使えます
- 作曲エディターの曲そのものは、これまでどおり `.bgmnp` で保存します（EditorS のプロジェクトには、変換した音（WAV）と、つながり情報だけが入ります）
- 実装: `sound-editor.js`（`addSong` / `syncSong` など）／`composer-editor.js`（枠との通信。`PaintComposer.scenes()` / `renderScene()`）／`style.css` 末尾の「曲の音」ブロック。枠とは postMessage でやり取りするので file:// でも動きます
- 長い曲の変換（音エディターへ渡すとき）: 曲の長さで最初の音質を決めます（約2分まで 44100Hz、それ以上は 32000Hz / 22050Hz）。うまく変換できなかったときは自動で一段ずつ軽くして最後までやり直します。変換中は画面に経過秒数が出ます。作曲エディターの枠は変換中だけ「見えないが残っている」状態（`#composer.cp-bg`）にして、画面を離れても処理が遅くならないようにしています。SF2が未読込のトラックは確認画面を出さず内蔵シンセで続け、結果の表示でお知らせします。WAVへの変換（`sound-core.js` の `encode`）とID計算（`md5`）も長い音向けに高速化しています

### しくみ
BGM-notpc は1ページ分の大きなアプリなので、専用の枠（iframe）に入れて組み込んでいます。EditorS 側の画面・キー操作・保存と干渉せず、BGM-notpc のコードはほぼそのままです。

| ファイル | 役割 |
|---|---|
| `composer-editor.js` | 起動・表示切り替え・上のバー。初めて開くときに読み込む |
| `composer.html` | BGM-notpc 本体のページ（元の index.html） |
| `composer-app.js` | 元の script.js / song-editor.js / piano-keys.js / instrument.js / sf2-extract(-ui).js / bgm-shell.js を1つにまとめたもの |
| （`composer.html` 内の `<style>`） | 元の style.css。配色の変数を EditorS の紫・淡い背景に変え、末尾に統一用の上書きを追加 |

### Scratchっぽい見た目（見た目だけ。配置・操作は変えていません）
EditorS のコスチュームエディター・アニメーションエディターの見た目（Scratch 3 風）に合わせています。
- 色：水色の背景（#E6F0FF）、白いパネルと細い灰色の枠（#D9D9D9）、文字は #575E75。アイコンと選択色は紫（#855CD6）
- ボタン：白地・細い枠・角丸、アイコンは紫。選択中（ON）は薄い紫の面＋紫の枠。押せないボタンは薄い紫
- 入力欄・セレクト：コスチューム名の入力欄のような丸い形
- 再生は緑の旗色、停止は赤い八角形（ステージ上部と同じくアイコンだけ）。停止は再生していないとき薄く表示。再生位置はオレンジの数値バッジ
- ソング／ピアノロールは二つ組みの切り替えボタン。トラック欄の選択中トラックは、スプライトのタイルのように紫の枠
- 音符はScratchの「音」ブロックの色（ピンク）の角丸。ソングのパターンブロックは平らな色＋角丸＋同じ色相の縁取り
- 新しいトラックの色：Scratchのブロックカテゴリ色（青・ピンク・オレンジ・緑・紫・赤・水色・橙）。保存済みの曲の色は変わりません
- 色は `composer.html` 内の `<style>`（冒頭の変数）と、末尾の「Scratchっぽさ」ブロックで調整できます（描画の角丸は `composer-app.js` の `rrPath` / `shade`）

### BGM-notpc 側で変えた点
- 配色：青 → EditorS の紫（#855cd6）、背景・枠線・文字色も EditorS に統一。常にライトテーマで表示
- ヘッダーの「保存／別名／開く」ボタンが、元のコードの書き間違い（`$('save')`）で反応しなかったため修正（`composer-app.js` 内の bgm-shell 部分）
- EditorS から「画面を離れる」を受け取って再生を止める処理を追加（`composer-app.js` 内の bgm-shell 部分）
- ファイル名を `composer-` 付きに変更（EditorS の同名ファイルとの重複を避けるため）

---

<!-- 統合前: docs-engine.md -->
## アニメーションの実行エンジン（TurboWarp / Scratch 方式）

`js/animation.js` 第2部（スクリプトを動かす部分）の仕組みメモです。

### なぜ作り直したか

以前のエンジンは「1フレームに、各スクリプトをブロック1周分だけ進める」作りで、ループは必ず1周ごとに
1フレーム待っていました。そのため、Scratchでは一瞬で終わる作品が極端に遅くなっていました。

- `ずっと{変数を1ずつ変える}` … 毎秒約30回（Scratchは1フレームで数万回）
- `10万回繰り返す{…}` … 約1時間（Scratchは一瞬）
- `200回繰り返す{クローンを作る}` … クローンが毎秒30個ずつ

あわせて、ブロックを1つ実行するたびに検索・引数オブジェクトの作成・ジェネレータの生成が入ること、
「触れた」判定のたびにキャンバスを作り直してピクセルを読み出していることも重い原因でした。

### 1. スケジューラ（Scratchの `Sequencer.stepThreads` と同じ考え方）

1フレーム（既定30fps）の間に、次を繰り返します。

1. すべてのスレッドを1周進める
2. 「まだ動けるスレッド（ループの途中）」があり、**画面更新が要求されておらず**、時間（`ENG.workMs`=75ms）に
   余裕があれば、もう1周

- **画面更新を要求するブロック**: 見えているオブジェクトの「動き」「見た目」、ペンの操作、「隠す」、
  「○秒待つ」、拡張機能の再描画。ここまで来たらそのフレームは描画して終わり。
- **要求しないブロック**: 計算・変数・リスト・メッセージ・クローン作成・調べる。これだけのループは
  1フレームで何千回も回ります（Scratchと同じ）。
- 隠れているオブジェクトの移動は画面更新を要求しません（Scratchと同じ）。
- 「画面を更新せずに実行する」定義ブロックは、500msごとにだけ譲ります（従来どおり）。
- 終わらないループでも `workMs` で必ず戻るので、画面は固まりません。1周の中でスレッドが増え続ける場合
  （自分自身にメッセージを送り続ける等）も上限で戻ります。
- スレッドは `yield 1`（ループ=まだ動ける）と `yield`（待ち中）を区別します。待ち中だけのフレームは1周で終わります。

### 2. コンパイラ（TurboWarp方式）

スクリプトを最初に動かす時に、ブロックの木をJavaScriptのジェネレータ関数に変換して使い回します
（`cjBuild` / `scriptGen`）。

- 計算・変数・移動などの主なブロックは式を直接生成。それ以外は定義済みの関数を直接呼ぶ。
- 変換結果は、実行ごとに作られるスクリプトの写しに紐づくので、編集内容は常に反映されます。
- **変換できないもの（拡張機能のブロックを含むスクリプト）は、自動で従来のインタプリタ
  （`execBlock` / `runList`）に戻ります。** 動作は同じです。
- `SCN.H.engine.compile = false` で全部インタプリタにできます（不具合の切り分け用）。
- 定義ブロックの本体の検索も1回だけにして、本体もコンパイル済みを使います。

### 3. 当たり判定（TurboWarpのシルエット方式）

実行中は、コスチュームの透明度を最初の1回だけ配列に読み出して使い回します。

- 「触れた」「端に触れた」「クリックの判定」は、ステージの1ピクセルずつ、各オブジェクトの絵の上の位置を
  求めて透明でないか調べる（Scratchと同じ最近傍）。キャンバスの作り直しやピクセルの読み出しをしません。
- 文字（拡張機能）のオブジェクトなど配列にできないものは、従来の計算に自動で戻ります。
- 色に触れた（`色[]に触れた`）は従来の計算のままです。

### 4. 追加した演算

Scratchの `tan / asin / acos / atan / ln / log / e^ / 10^` に対応しました（以前は「未対応」でスクリプトが止まっていました）。

### 設定・計測（`SCN.H.engine`）

| 項目 | 意味 |
|---|---|
| `fps` | 1秒あたりのフレーム数（既定30） |
| `workMs` | 1フレームで実行に使う最大時間（既定75ms） |
| `compile` | false でインタプリタのみ |
| `st` | `{ticks, passes, ms, max}` 計測用（フレーム数・周回数・合計時間・最大時間） |

### 確認

```sh
python3 -m http.server 3000        # 別ターミナルで配信
PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs node tests/engine-scheduler.mjs   # スケジューラ・コンパイラの動作
PLAYWRIGHT_MODULE=... N=300 SEED=1 node tests/engine-fuzz.mjs                          # ランダムなスクリプトで「コンパイル版=インタプリタ版」を確認
PLAYWRIGHT_MODULE=... node tests/engine-collision.mjs                                   # 新しい当たり判定が従来とほぼ一致・高速か
```

### 既知の違い・未対応

- 描画は30fps固定です（TurboWarpのような補間・60fps・ターボモードのUIはありません。`ENG.fps` は変えられます）。
- 「色に触れた」は毎回ステージを描き直すため重いままです。
- 拡張機能のブロックを含むスクリプトはコンパイルされません（動作は同じで、速度はインタプリタ並み）。
- Scratchのブロックのうち、音楽拡張・背景切り替え・回転方法など未対応のものは従来どおりです
  （`docs/scratch-program-import.md` 参照）。

---

<!-- 統合前: docs-performance.md -->
### 実行エンジンの追加の高速化

Scratch の動き方（スレッドは 1 周ごとに交代／画面更新の要求で 1 フレームを終える／warp は 500ms ごとに譲る）は変えず、中の無駄だけを減らしています。

- **単独スレッドのループ**: 動いているスレッドが自分だけで、画面更新の要求もないときは、ループ 1 周ごとに譲らず続けます（他のスレッドが増えた時点で従来どおり交代）。時間の確認は軽いときだけ間引き、1 フレームの作業上限は従来どおりです。
- **変数・リスト**: 名前が定数のときは `in` で直接参照します（`constructor` など Object の名前と被る場合は従来の方式）。数値の添字は文字列化しません。
- **コンパイラ**: 止まる可能性のない命令の直後では、停止確認とペン追跡を省きます。
- **自作ブロック**: ループ・待ち・再帰を含まないものは、ジェネレータなしの普通の関数として呼びます。含むものは従来どおりです。
- **拡張機能ブロック**: 引数だけコンパイルし、実行は `exRun` に任せます（値ブロックを含むスクリプトは従来方式）。
- **当たり判定**: 足切り用の範囲を、位置・大きさ・向き・絵が同じ間は使い回します。

### 「画面を更新せずに実行する」の高速化

- **時間の確認**: ループ1周ごとの時刻の取得をやめ、256周に1回にしました(500msごとに譲る動きは同じ)。1周が非常に重いループでは、譲る間隔が500msより長くなります。
- **変数・リスト**: 持ち主(オブジェクト固有か全体か)を、スクリプトの先頭で1回だけ調べます。
- **定数**: `+ 1` などの定数は、コンパイル時に数値へ変換します。数値どうしの比較は変換なしで行います。
- **定義ブロック**: 呼び出しを直接つなぎ、ジェネレータの二重生成と引数のコピーをなくしました。引数は本体の先頭で1回だけ取り出します。

### 見た目を変えない追加の高速化

- 数学の関数(abs・floor・ceil・sqrt・sin・cos)は、コンパイル版で直接計算します。
- リストの「位置」「含まれる」は、明らかに違う数値を文字列に変換しません。
- クローンの変数・リストは JSON を経由せずに複製します(Infinity / NaN も、そのまま引き継ぎます)。
- ペンの色の文字列と画面下の情報欄は、変化した時だけ作り直します。

## 重いプロジェクトを軽く動かすための仕組み

数百枚のコスチューム・エフェクト多用の .sb3(例: UTSAengine.sb3, 518枚)で、メモリ約1.5GB・約3tick/秒だったのを、メモリ約0.3GB・30tick/秒にした改修のまとめ。

### 1. ビットマップは「元サイズのまま」(compact)
- 編集用のキャンバスはステージ全体サイズ(解像度2で960×720=2.7MB)だが、読み込んだだけの絵まで全部そのサイズで持つと数百枚で1GB超になる。
- 読み込み(.sb3 / プロジェクトJSON)では絵のある部分だけの小さなキャンバス `c._tp = {cv, ox, oy}` で持つ。`ox,oy` は全体サイズ上の位置。
- `c.bc`(全体サイズ)は読んだ瞬間に自動で作られる(`cpReal`)。編集・取り消しなど既存の処理はそのまま動く。一度作られたら通常のキャンバスになる。
- 描画(`paintSrc`)・当たり判定(`alphaAt` / `silPack`)・サムネイル(`thumbBox`/`dc`)・複製・履歴(`st`/`rs`)は `_tp` から直接読むので、動かすだけでは実体化しない。シルエットの配列も絵の大きさ分だけで済む。

### 2. 色・明るさのエフェクトはサイズ非依存でキャッシュ
- 色(color)と明るさ(brightness)だけのエフェクトは位置を動かさないので、コスチューム本来の大きさで1回だけ計算して使い回す(`fxRecolor`)。大きさ・向き・位置が毎フレーム変わっても再計算しない。同じコスチュームのクローンは全員で共有。
- 小さい絵(約6.5万px以下)はCPU、大きい絵はGPU(WebGL)で計算。結果は 8Mpx まで LRU で保持。
- 魚眼・渦巻き・モザイク・ピクセル化は次の「画面解像度で計算する方式」(`fxScreen`)で描く。WebGLの `getError`(GPUとの同期待ち)は最初の数回だけにした。

### 2b. 魚眼・渦巻きなどは「画面に映る部分だけ」を画面解像度で計算(`fxScreen`)
以前は、巨大に拡大したスプライトの bbox 全体を「予算内の解像度」の中間キャンバスに作ってから拡大して描いていたため、拡大するほどぼやけ・粗くなっていた。TurboWarp と同じ考え方に切り替えた。
- 出力は「スプライトの回転後の範囲 ∩ ステージ(480x360)」だけ。計算量はスプライトの大きさではなく画面の画素数で決まる(8000%でも同じ)。
- 元の絵はコスチューム本来の画像(`paintSrc`)をそのままテクスチャにする。bbox 用の中間キャンバスは作らない。
- 出力ピクセル→bbox座標(回転・移動・拡大)は倍精度でアフィン係数を作ってシェーダーに渡す。巨大拡大でも精度が落ちない。
- 拡大して見るとき: ビットマップはニアレスト(元のドットがくっきり)、ベクターは線形。縮小して見るとき: 1/2ずつ縮めた段階(ミップ)を作り、その段階を線形補間(ジャギーを防ぐ)。段階はコスチュームごとに実行中は使い回す。GPUのテクスチャは合計1,600万px まで LRU で保持。
- 解像度の自動調整(`FXPX`)は、WebGLが使えずCPUで計算するときだけ働く。
- 拡張機能の絵(テキスト等)・未読込のベクターなど `paintSrc` が使えない物は、従来の方式(bbox を作って計算)に自動で切り替わる。
- 確認: `tests/screen-effects.mjs`(巨大拡大で滲まない・8000%・回転/画面端/画面外・GPUとCPUの一致)。

### 3. Scratch互換
- 定義にない引数を参照する `argument_reporter` は本家と同じ 0 として扱う(以前は実行エラーでスクリプトが止まった)。定義の外に残った孤立ブロックは黙って捨てる。
- `music_setTempo` / `music_changeTempo` / `music_getTempo` を実装(音は鳴らさず、テンポ値だけ保持)。
- SVGに文字(`<text>`)や埋め込み画像(`<image>`)が含まれるときは、それらが消えないよう全体を画像として配置する(個別編集は不可)。

### テスト
`SB3=/path/to/UTSAengine.sb3 node tests/sb3-heavy.mjs`(取り込み・往復の同一性・実行速度)
`node tests/screen-effects.mjs`(画面解像度の空間エフェクト。先に `python3 -m http.server 3000`)

---

<!-- 統合前: docs-scratch-program-import.md -->
## Scratchプログラムの取り込み

### 使い方

- **sprite3**：「新しいスプライトとして追加」を選ぶと、現在のシーンへ
  スプライトとプログラムが追加されます。既存のオブジェクトやプログラムは残ります。
- **sb3**：既存の「置き換えて読み込む」確認後、ステージと全スプライトを
  読み込み、配置順を反映した新しいシーンにプログラムを取り込みます。
- 「アニメーション」を開き、**緑の旗**で実行します。読み込み直後には自動実行しません。
- 「現在のスプライトにコスチュームを追加」は従来どおり画像だけの操作です。
  既存スプライトのプログラムを上書きしません。
- 読み込み済みのScratchスプライトをアニメーションの「追加」から再配置する場合も、
  そのスプライトに保持されている元のプログラムを取り込みます。

### 変換内容

`js/scratch-compat.js`（後半＝旧 scratch-program-import.js）がScratch 3のID参照型ブロックグラフを、
既存のPaintEditorインタープリターが使うブロックツリーへ変換します。
別の実行エンジンは追加していません。

- 緑の旗、クリック、キー、メッセージ、タイマー、クローンのイベント
- 移動、座標、向き、滑らかな移動、端で跳ね返る
- 表示・非表示、コスチューム、サイズ、画像効果、重なり順、発言
- 待つ、繰り返し、ずっと、条件分岐、条件待ち、停止、クローン
- 対応する演算・調べるブロックと、入れ子の値／真偽値ブロック
- 変数、リスト、グローバル／ローカルの初期値と参照
- 引数と真偽値引数付きの定義ブロック、再帰／先行呼び出し、warp設定
- 既存のペンブロック
- 音の再生／再生完了待ち／停止、音量設定・増減・取得、音の効果(音程・左右パン)の設定・増減・解除
- 背景ブロック(背景を切り替える／切り替えて待つ／次の背景／背景の番号・名前／背景が切り替わったとき)、回転方法、マイクの音量(調べる・「が○○より大きいとき」)
- **すでに読み込まれている**カスタム拡張のブロックと引数
  （Animated Textなど。Scratchの拡張IDからJavaScriptを自動取得・実行はしません）

元のスプライトの座標、向き、サイズ、表示状態、選択コスチュームも反映します。
sb3のステージのプログラムはステージ用オブジェクトに取り込み、変数／リストは
シーン共有にします。ステージは初期描画順の最背面です。

同じ名前のグローバル変数とローカル変数がある場合は、ローカル側の表示名へ
` (2)` 等を付け、Scratchの変数IDに基づいて参照を分離します。
sprite3に定義が含まれない共有変数は、既存の同名共有変数を使うか0で作ります。
定義が含まれない共有リストは同様に空リストを初期値とします。

### 保持・未対応時の動作

- 元のScratchブロックJSON・変数・サウンド定義は従来どおり保持されます。
- 変換後の編集内容はPaintEditorのプロジェクトJSON／シーンJSONへ保存されます。
  **編集後のブロックをScratch形式へ逆変換する機能は追加していません。**
  sprite3／sb3書き出しには、保持している元のScratchブロックが使われます。
- 未対応ブロックは、opcodeを表示する「未対応」ブロックとして残し、
  読み込み完了メッセージにも対象スプライトとopcodeを表示します。
  入れ子のSUBSTACKも表示用に保持します。
- 未対応の命令・値ブロックが実行された場合、そのスクリプトはエラーで停止します。
  音声などを空処理で成功扱いにして後続処理へ進めることはしません。
  未対応イベントは自動的に緑の旗イベントへ置き換えません。
- 音楽拡張、一部の数学演算ブロック、未読込の拡張などは完全対応ではありません。
  既存インタープリターが対応する範囲での取り込みです。
- 未読込の拡張ブロックは、その拡張を信頼確認付きで先に読み込んでから
  Scratchファイルを再度取り込むと変換できます。
- 変換には深さ・ブロック数・スクリプト数の上限を設け、
  循環参照を持つ壊れたブロックグラフが読み込みを無限ループさせないようにしています。
- 既存シーン形式の制限（文字列長など）はそのまま適用します。元のScratchデータは
  変更しないため、変換による制限が元ファイルの書き出し用データを壊すことはありません。

### 検証

sprite3／sb3取り込みの10項目と、`tests/animated-text.mjs`の既存Animated Text回帰テスト
14項目はすべて成功しました。`pnpm build`も成功しています（※整理前の構成での結果。現在はビルド工程のない静的サイトです）。

`tests/scratch-program-import.mjs` は実Chromium上で、テスト用sprite3／sb3を
既存ZIP生成機能で作り、元の`s3in(File)`と確認ダイアログを通して読み込みます。
モックの変換結果だけでなく、既存インタープリターの実行結果を検証します。

```sh
PLAYWRIGHT_MODULE=/tmp/paint-test/node_modules/playwright-core/index.mjs \
TEXT_SOURCE=/tmp/lab-text.js node tests/scratch-program-import.mjs
```

`TEXT_SOURCE`は任意で、指定時は公式Animated Textの登録済みブロック変換も確認します。
プロジェクトのルートを静的サーバーで配信（例：`python3 -m http.server 3000`、既定`http://localhost:3000`、
`PREVIEW_URL`で変更可能）して実行します。

---

<!-- 統合前: docs-turbowarp-renderer.md -->
## PaintEditor: TurboWarp Canvas compatibility

### Source investigation

Inspected the official gallery source at
<https://extensions.turbowarp.org/lab/text.js> on 2026-11-22, without modifying it.
SHA-256: `baa093e7fab2ac4d2ee03de2758098968fd81b651a7e0a6b403b639acbf6d01b`.
The root `/text.js` is **Text / strings**, not Animated Text / text.
The official file is not bundled or automatically executed in the application.
Use the existing Animation → Extensions → URL/file/text loader and its trust confirmation.

#### Complete external API inventory of this source

| Surface                        | Actual uses in the inspected source                                                                                                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Scratch`                      | `vm`, `translate` / `translate.setup`, `Cast.toString`, `Cast.toNumber`, `BlockType` COMMAND / REPORTER / BOOLEAN / BUTTON / LABEL, `ArgumentType` STRING / NUMBER / COLOR, `extensions.register`               |
| `vm`                           | `renderer`, `runtime`, `exports.RenderedTarget`, `extensionManager.refreshBlocks()`                                                                                                                             |
| `runtime`                      | `stageWidth`, `targets`, `on("BEFORE_EXECUTE")`, `on("PROJECT_START")`, `on("PROJECT_STOP_ALL")`, `on("targetWasRemoved")`; optional `fontManager.getFonts()`                                                   |
| `util`                         | `target`, `runtime.requestRedraw()`                                                                                                                                                                             |
| Target                         | symbol-keyed custom state, `drawableID`, `currentCostume`, `setCostume()`                                                                                                                                       |
| RenderedTarget                 | wraps `prototype.makeClone()` and copies text, width, alignment, font, color and animation duration settings to the new target                                                                                  |
| Renderer                       | `gl`, `exports`, `_allDrawables`, `_allSkins`, `_nextSkinId`, `createTextWrapper()`, `updateDrawableSkinId()`, `destroySkin()`                                                                                  |
| Drawable                       | `.skin`, `.scale[0]`, target-to-drawable lookup by ID                                                                                                                                                           |
| Renderer exports               | `Skin`, `CanvasMeasurementProvider`, `twgl.createTexture()`                                                                                                                                                     |
| Skin base                      | `constructor(id, renderer)`, `.id`, `_texture`, `_rotationCenter` / `rotationCenter`, `_setTexture(canvas)`, `emitWasAltered()`, `dispose()`, `_silhouette.unlazy()`                                            |
| Skin subclass consumed by host | `getTexture(scale)`, `size`, `useNearest()`, rotation center; source also implements `updateSilhouette(scale)` and `isMetricsReady()`                                                                           |
| Text measurement/wrapping      | `new CanvasMeasurementProvider(ctx)`, `measureText(string)`, `renderer.createTextWrapper(provider).wrapText(width, text)`                                                                                       |
| WebGL-shaped texture adapter   | `gl.CLAMP_TO_EDGE`, `gl.deleteTexture(texture)`, `twgl.createTexture(gl, {auto: false, wrap: gl.CLAMP_TO_EDGE})`                                                                                                |
| Browser APIs                   | Canvas2D font measurement, fill/stroke text, linear gradients and color stops, `Date.now()`, Promise, interval/timeout and cancellation, `confirm()`, `alert()` for old-VM rejection, optional custom-font menu |

There are no calls to shader compilation, framebuffer operations, raw GL texture
upload, `createDrawable`, `createBitmapSkin`, or VM target creation APIs. None are
invented as placeholders. `targetWasCreated` appears in a comment in this
extension, not as a registered listener.

### Implementation

- `index.html` + `css/style.css` + `js/costume-editor.js` + `js/animation.js` retain the complete
  supplied editor (costume tools, effects, pen, scenes, block interpreter, loader and project
  formats). They were split out of the former single `paint-editor.html` without code changes.
- (Restructure note) The former `src/App.tsx` React/Vite shell only displayed the editor in a
  full-window iframe to isolate it from Tailwind/React. That shell has been removed; the editor
  is now served directly as the static `index.html` (no build step).
- `js/scratch-compat.js` (first half, formerly `tw-canvas-compat.js`) implements only the required renderer surface.
  Text layout and animation remain in the **unmodified official extension**.
- The extension's `Skin._setTexture` snapshots a Canvas into an owned Canvas
  texture. `getTexture()` runs during the existing drawing pass. The existing
  target transform, ghost value and scene object order determine the result.
  The original pen/effect pipeline continues to call the same drawing function.
- Skin rotation centers and alpha pixels are used for text selection bounds and
  direct picking; no duplicate text DOM overlays or separate WebGL renderer exist.
- `emitWasAltered()` and redraw requests are coalesced. `BEFORE_EXECUTE` is emitted
  before interpreter ticks and on animation redraws, including when there are
  no active block threads. The pump stops on stop/reset/closing the scene.
- RenderedTarget classes and wrapper caches are **per extension load**. Official
  monkey patches cannot accumulate on one shared prototype after reload, or
  interfere with another extension's patch. Native clone blocks and
  `target.makeClone()` both traverse the hooks after allocating the drawable.
- Skin IDs and drawable IDs are monotonic shared IDs; source ownership controls
  disposal. Delete-clone, stop's clone cleanup, reset, unload and failed load
  release associated renderer data. Cancellation happens before official skin
  disposal because its `dispose()` does not itself clear animation timers.
- Costume changes restore the original costume, including a change to the same
  costume index. The costume data itself is not replaced by transient text.
- Existing source-code persistence and trust prompts remain in use. No backend
  or new storage format is introduced.
- `SCN.H.extensions` exposes load/unload/sources for integration testing using
  the same core loader as the dialog. It is not a sandbox or a security boundary;
  existing custom extensions already run unrestricted JavaScript.

### Deliberate boundaries / unsupported features

- `renderer.gl` is explicitly a **Canvas texture adapter**, not a WebGL context.
  Unimplemented GL member access throws a descriptive error. Arbitrary shaders,
  framebuffers and other TWGL APIs are unsupported, not silently ignored.
- The texture adapter supports the `auto`, `wrap`, and Canvas `src` options, with
  a 16-megapixel allocation bound. Other options fail explicitly.
- No generic renderer API beyond the audited subset, no full Scratch VM, and no
  extension-created standalone drawables or generic VM target factory. Imported
  Scratch stage scripts use a scene-backed target marked `isStage`.
- Optional `runtime.fontManager` is not advertised. The default families fall
  back to browser fonts unless matching fonts have been installed in the page;
  Scratch Lab font faces are not bundled. Exact Scratch typography is not claimed.
- The wrapper preserves newlines and uses measured word/grapheme wrapping.
  Its Unicode line-breaking is not bit-for-bit scratch-render TextWrapper.
- Animated Text defines one text skin per target. Multiple independent texts use
  multiple scene targets or clones, as in the official extension.
- The official clone hook does not copy outline/shake intensity settings or
  restart in-progress animations; this implementation does not secretly rewrite it.
- Arbitrary independent static-gradient control is not exposed by Animated Text.
  Its actual animated rainbow gradient is supported.
- Advanced sensing operations that directly sample the original costume
  (`mask`, touching-color and some edge/collision paths) still use costume pixels.
  Text picking/bounds are integrated, but full Scratch collision equivalence
  for every sensing block is not claimed.
- Existing stubs unrelated to this change (such as `util.ioQuery` and variable
  lookup) are not broadened or represented as newly implemented APIs.
- Transient text skins are not serialized. Existing scripts, extension source,
  scenes and costumes are; executing the saved scripts regenerates text.

### Verification

Result for the source hash above: **14/14 Chromium checks passed**, with no
extension errors or uncaught page errors. `pnpm build` also passed (both results are from before the restructure; there is no build step now).
JavaScript syntax checks passed for the compatibility module and all inline HTML scripts.

`tests/animated-text.mjs` runs against a statically served copy of the project root (e.g. `python3 -m http.server 3000`) with real
Chromium Canvas2D, not a mocked canvas. The official source can be provided with
`TEXT_SOURCE` for a pinned offline copy. Otherwise it is fetched from the gallery
and its SHA-256 is printed.

Example (test tooling may live outside the app's production dependencies):

```sh
PLAYWRIGHT_MODULE=/tmp/paint-test/node_modules/playwright-core/index.mjs \
TEXT_SOURCE=/tmp/lab-text.js node tests/animated-text.mjs
```

The suite covers registration without API warnings, original sample block
execution (reporter, boolean, loop/command and target movement), actual text/color
pixels, outline/multiline wrapping, rainbow/zoom/shake/type frame changes and
Promise completion, multicolor gradient pixels, position/scale/visibility/ghost,
simultaneous targets and ordering, native and API clones, timer/texture cleanup,
reload/reset, bitmap rendering and the original project/scene save/load path.

### Future compatibility work

1. Audit each additional extension before expanding the API surface.
2. Share a skin-aware geometry/silhouette provider across every sensing path,
   pen mask and edge calculation, then add pixel-level regression cases.
3. Add real bitmap/SVG skin APIs and standalone drawable lifecycle only when a
   concrete extension requires them; integrate their ordering with scene targets.
4. Add a real font manager and licensed font assets if exact Scratch font metrics
   are required; compare wrapping using multilingual reference fixtures.
5. Decide explicitly which WebGL extensions can be translated to Canvas, which
   need a real GL backend, and which should be rejected with capability errors.
6. Broaden interpreter/extension regression coverage for HAT/EVENT, async reporters,
   clone limits, multiple independently patching extensions, and malformed input.

---

<!-- 追加: ステージモニター -->
## アニメーション: ステージモニター（チェックボックスとスライダー）

アニメーションエディターのブロックパレットで、**演算以外の「入れ子にできるブロック」**（X座標・Y座標・向き・大きさ・コスチュームの番号/名前・タイマー・答え・マウスのX/Y・音量・現在の時刻・変数など）の**左にあるチェックボックス**を付けると、ステージの左上に表示が出ます。

- 見た目は変数の表示と同じ（ラベル＋値のバッジ）。値のバッジの色は、そのブロックのカテゴリーの色（動き=青、見た目=紫、調べる=水色、変数=オレンジ など）
- オブジェクトごとの値（X座標など）は、「オブジェクト名: X座標」のように表示。チェックの状態は、選んでいるオブジェクトごと
- 編集中は今の値（タイマーは0）、実行中は実際の値を表示。数値は小数第3位まで
- 設定はシーンに保存（JSON書き出し・自動保存・シーンの複製にも含まれる）。変数の名前変更・削除、オブジェクトの名前変更・削除にも追従
- 「変数[ ]を隠す／表示する」ブロックは、チェックで出した表示にも効く（実行中だけ。リセットすると元に戻る）

### 変数のスライダー表示
- パレットの変数の「⋯」→「スライダー表示にする」（まだチェックしていなければ、同時に表示される）。ステージ上で右クリックしても同じメニューが開く
- スライダーのつまみをステージ上でドラッグすると、変数の値が変わる（マウス・タッチ対応）。実行中は実行中の値、編集中は変数の初期値が変わる
- 範囲は「スライダーの範囲…」で「最小値,最大値」（初期値 0,100）。整数の範囲なら整数、小数を含む範囲なら小数第2位まで
- 「標準表示にする」で元の表示に戻る

実装は `animation.js` の「第6部: ステージモニター」（`animation.js` 末尾近く）。リストは今回の対象外です（従来どおり「リストを表示する」ブロックで表示）。

## サイト内の保存スペース（3か所）
- 好きなタイミングで、今のプロジェクトを「このサイト（ブラウザの保存領域 IndexedDB）」へ保存できます。開き方: コスチュームエディターの「ファイル > サイトに保存・読み込み(3か所)」、または音エディターの下のボタン
- スペースは3つ。空きへ保存／使用中なら確認して上書き／読み込み（今の内容は置き換わる）／削除。名前を付けられ、日時と大きさが表示されます
- 保存内容は「プロジェクトを保存(JSON)」と同じ（コスチューム・音・アニメーションのシーン）。作曲エディターを一度でも開いていれば、曲（全シーン）も一緒に保存・復元します
- 読み込むときは、ほかの画面が古いデータを持ったままにならないよう、コスチュームエディターへ切り替えてから読み込みます
- ブラウザのサイトデータを消すと一緒に消えます。別のブラウザ・端末へは移りません。大事なものはJSONでも保存してください。容量が足りないときは、メッセージが出ます
- 実装: `costume-editor.js` 末尾の「サイト内の保存スペース」（`EditorSlots.open()`）／`sound-editor.js`（ボタン）／`composer-app.js` の RPC `saveText` / `loadText`／`index.html` の `#slots`

## 小さい画面（スマホ・狭い画面）用のコスチュームエディター
- 幅700px以下（または背の低い横向きのタッチ端末）で、専用の配置に切り替わります。機能は減らさず、置き方だけを変えています
- メニューバーは1行（移動ボタンは文字を外してアイコンだけ）。ツールバー・ツール・設定は、それぞれ1行の横スクロール（右端が薄く消えているのは「続きがある」合図）
- スプライト一覧とコスチューム一覧は「素材」ボタン（ツールバーの左端）で下から開くシートにまとめました。閉じると描く場所が広がります。ベクター/ビット/書き出しのボタンも横長にならず、本来の大きさです
- カラーピッカーは下から出る小さめのシート（画面幅いっぱいには広げません）
- 実装: `style.css` 末尾の「小さい画面用レイアウト」／`costume-editor.js` 末尾（`#dock` の組み立てと開閉）と `cpPos`（判定を CSS の @media と同じ条件に）。画面が広いときは `#dock` を `display:contents` にしているので、従来の見た目・動作は変わりません


## アニメーションの一時停止ボタン
- 実行ボタンの並びは「緑の旗・一時停止・停止・リセット」。全画面のバーも「旗・一時停止・停止・戻す」。広い画面ではステージ上のバー、狭い画面では上のバーに、ほかの実行ボタンと一緒に置かれます
- 一時停止中は、ボタンが再開(緑の三角)に変わり、黄色の面で示します。実行していないとき・停止後は押せません
- 仕組み: `RT.pause` を立ててフレームの予約(`loop` / `ensureLoop`)を止めます。時計は `PAU`(`now()` の基準)で、止めている間の長さを引くため、待つ・タイマー・秒数つきの動き・「〜秒言う」が止めた分だけ延びます。ほかの `performance.now()` はUIや処理時間の計測だけで、実行の時間には使っていません
- 音: 再生中の音があれば `AudioContext` を `suspend` し、再開で `resume`。止めた位置から続きます
- 止めている間は、クリック・キーのイベントでスクリプトを始めません(`click()` と キー入力の `keydown` が `RT.pause` で戻る)。拡張機能の `BEFORE_EXECUTE` の再描画も止まります
- 旗・停止・リセット(シーン切り替えやエディターを閉じる操作も含む)は、先に `unpause()` で時計と音を戻してから処理します
- 確認: 実Chromiumで、一時停止中に変数が増えない／待つが進まない／キーが効かない／再開で続き／停止・旗・リセットで解除／全画面バーの連動／狭い画面の並び、をテストして通りました

## コスチュームエディターの「縁を図形に」
- ボタン `#s2s`(「縁→図形」)は、オフセットと同じグループ `#g_ofs`(ベクターのときだけ表示)。押せるのは、縁(`s` と `sw>0`)のある、ロックされていない rect / ell / path / pd / line を選んでいるとき(`s2sOK`)
- 縁の経路は、描画と同じ `dOf(s)` を `parseD` で読み、ベジェを `GEO.flattenCubic` で折れ線にして、ワールド座標にする(`strokeSubs`)。なめらかな線(`sm:1`)も描画どおりの形になる(`shapeGeom` はこの形が描画と少し違うので使わない)
- 帯の作り方(`strokeBand`): 片側ずつオフセット線を作り、外側の角は縁の設定(丸=円弧 / 角=マイター(上限10)/ 面取り)、内側の角は頂点を通す。開いた線は「片側+丸い端+反対側+丸い端」の1ループ、閉じた形は左右の2ループ。`GEO.region` の「0でない所」で領域にする。`GEO.offsetLoops` は、往復する線や、図形より太い縁だと空になるので使わない
- 複数のサブパス(穴のある図形など)は、塗りのルールに関係なく、サブパスごとに帯を作って合わせる(描画の `stroke` と同じ)
- 結果は `loopsToShape`(編集できるベジェのパス、`fr:'nonzero'`、色=縁の色、`s:null`)。塗りのある図形は `s=null` にして、その直後に重ねる。塗りのない図形は置き換える。元の図形のグループ・非表示は引き継ぐ。`hist()` を呼んでから変更するので、戻す・やり直すが使える
- 確認: 実Chromiumで、四角(角/丸)・楕円・三角・星・ペンの線(400点)・折れ線・2点の直線・穴のある図形・細い縁・図形より太い縁を、変換前後の描画の差(0〜0.2%)、複数選択、ロック、戻す/やり直す、ボタンの有効/無効を確認して通りました

## 色選択の独自UI（共通カラーピッカー）
- アプリ内のすべての色選択（縁取りの色・編集画面の背景色・アニメーションのブロックの色・作曲エディターのトラック/ブロックの色）は、ブラウザ標準のダイアログではなく、コスチュームエディターの塗り・線で使っている独自カラーピッカーと同じ見た目・機能のUIで開きます（色相/彩度/明度パネル・色相スライダー・変更前/後の比較・HEXとRGBの入力・最近使った色・マイカラー）。
- 実装: `color-picker.js`。`<input type="color">` のクリックを横取りして開き、`input` / `change` イベントを通常どおり発火するので、既存の処理（`oninput` など）はそのまま動きます。コードから開くときは `CedColor.open({value, anchor, title, onInput, onChange})`。最近使った色とマイカラーは塗り・線のピッカーと共通（localStorage の `ced_pal`）。
- 小さい画面（幅700px以下、または横向きで高さ520px以下のタッチ端末）では、塗り・線のピッカー（`#cp`）も共通ピッカーも、下から出るコンパクトなシートになります（余白・高さ・ボタンを詰めただけで、機能は減らしていません。横向きは左右2列）。スタイルは `style.css` の「カラーピッカー(下から出るコンパクトなシート)」と `color-picker.js` 内の CSS。

## 書き出し・読み込みの再設計(.sprite3/.sb3 はアニメーションへ、コスチュームはZIPへ)
- .sprite3 の書き出し・.sb3 の書き出し・.sprite3 / .sb3 の読み込みのボタンは、コスチュームエディターから**アニメーションエディター**へ移動(旧ボタン `s3o` `sb3o` `s3i` と、スプライトの右クリック「書き出し(.sprite3)」は削除)。処理の中身(`s3out` / `sb3out` / `s3in` / `spTarget` / `peFill` / `pePlan`)は変更せず、`window.CEIO` から呼ぶ。`s3in` は音エディターからも従来どおり使われる。
- `s3out(sp)` は書き出すスプライトを引数で指定できる(省略時は従来どおり開いているスプライト)。アニメーションでは、選んでいるオブジェクトのスプライトを渡す。
- コスチュームエディターには「コスチュームをZIPで書き出す / 読み込む」を追加(画像ファイル+`manifest.json`)。仕様はREADME.mdの「コスチュームZIPの書き出し・読み込み」。
- 変更していないもの: コスチューム編集機能、Scratch互換、既存の .sprite3 / .sb3 読み込み、アニメーションの実行、作曲・音エディター、動画音声抽出、保存・自動バックアップ、既存の `unzip()`。

## アニメーションエディター: スプライトのコスチューム切り替え

- レイヤー種別 `sprite`(`ae-editor.js`)。`L.spr={n,st}` でスプライトを参照し、`L.p.cos` に切り替えキーフレーム(`{t,v,cn,i:'hold'}`)を持つ。`L.cn` はキーが無いときの固定コスチューム名。
- スプライト/コスチュームは `SPS` を読み取り専用で使用(`spSave()` で現在編集中の分を同期するだけ)。描画は `thumbBox` / `dc` で一度ラスタライズしてキャッシュ(ベクターは拡大率に応じて解像度を上げる)。キャッシュはアニメーションを開く時と左パネルの「更新」で作り直す。
- `localM` でアンカーに「コスチュームの回転中心」を足すため、コスチュームが変わっても位置・回転・拡大の基準点は動かない。アンカーXYは回転中心からのずれ(初期値0)。
- 切り替えは `hold` 固定(補間変更・グラフ編集の対象外)。
- 確認済み: 瞬時切り替え、回転90度+位置移動での基準点維持、ベクター/ビットマップ、並べ替え(名前で追従)、スプライト削除時の参照切れ表示と情報の保持、.esanim保存→読み込み、元データ(SPS)が変わらないこと。

## 追加: 3Dエディター(three-editor.js) — Phase 5(マテリアル・テクスチャ・UV)+ 共通基盤 G0 まで実装済み(Phase 6〜9 は下の節)

- Blender風の **独立した** 3D制作画面です。既存のコスチューム・PRG・アニメーション・音・作曲エディターとは、データも画面もキー操作も共有しません。既存のJS/CSSは変更していません(`index.html` に `<script src="./three-editor.js">` を1行足しただけ)。
- 新規ファイルは `three-editor.js` の1つ(CSSもこの中)。`three.min.js`(Three.js r128、MIT)は、置いてあれば3Dエディターを**初めて開いたときに**読み込みます(起動時は読み込みません)。無い場合は画面に理由と「再読み込み」ボタンが出て、ほかのエディターには影響しません。
- 開き方: メニューバーの「3D」、または各エディターの切り替えボタン(`PaintNav.go('three')`)。公開API: `window.PaintThree = { open, close, phase, features, state, kinds, add, objects, undo, redo, mode, enterEdit, exitEdit }`。
- 内部の座標系は Three.js / glTF と同じ Y-up(X=赤・Y=緑・Z=青)。
- **Phase 1 でできること**: 形状の追加(立方体・UV球・円柱・円錐・トーラス・平面)/ 選択(クリック・Shift+クリック・ボックス選択・アウトライナー)と選択の輪郭表示 / 移動・回転・拡大縮小(ギズモ、または G・R・S キー、X/Y/Z での軸固定、数値入力、スナップ、グローバル/ローカル軸)/ 複製・削除・表示/非表示 / 名前・位置・回転・拡大縮小の数値編集 / 元に戻す・やり直す(100回)/ 視点操作(回転・平行移動・ズーム・前/右/上などの視点・透視/平行・選択へ寄る・全体表示)/ ワイヤーフレーム・グリッド表示。
- 入力方式: PC はマウス・キーボード・ショートカット。タブレットは、指1本=視点回転、指2本=ピンチでズーム+平行移動、タップ=選択、ペン=選択・ギズモ操作、画面内ボタン(ナビ切り替え・追加選択・スナップ等)。機能の差はありません。操作の一覧は3Dエディター内の「ヘルプ → 操作一覧」で見られます。
- **Phase 2 でできること(編集モード)**: Tab でアクティブな1つのオブジェクトの編集モードに出入り。頂点/辺/面の選択モード(1・2・3)、クリック・Shift+クリック・ボックス選択(奥に隠れた要素は選ばない。Alt+Z の透過表示で選べる)、すべて/解除/反転、広げる/狭める、つながった部分、辺ループ・辺リング / 選んだ頂点の移動・回転・拡大縮小(ギズモ・G/R/S・軸固定・数値入力・スナップ)/ 押し出し(E。面は法線方向。辺も可)・差し込み(I。厚み・深さ・個別)・ループカット(Ctrl+R。分割数・位置)・面の分割・削除(頂点/辺/面)・溶解・結合(中心・崩壊・距離)・面の作成(F)・複製(Shift+D)・分離(P)・面の反転・法線を外向き・スムーズ/フラットシェード・三角化・頂点をなめらかに / プロパティで選んだ頂点の中央値を数値入力 / 元に戻す・やり直す。パラメーターのある操作は、ビューポート右下の調整パネルであとから数値を変えられる。タブレットは、左のボタン・メニュー・調整パネルだけで同じ操作ができる。
- **Phase 2 の仕組み**: 形は、頂点・面(三角形/四角形/多角形)・面ごとのスムーズ表示のポリゴンメッシュで持ち、描画用の三角形は編集のたびに作り直す(履歴に入れたメッシュは書き換えない)。選択・隠れ判定は、メッシュをカメラからの距離で描いた深度マップを読み出して行う。
- **Phase 2 で未実装**: ベベル・ブリッジ・ナイフ・辺スライド・頂点だけの押し出し(辺だけのメッシュ)・複数オブジェクトの同時編集・編集中の一部の非表示。
- **Phase 3 でできること(モディファイア)**: 各オブジェクトに、非破壊のモディファイアを積み重ねられる(元のメッシュは書き換わらず、上から順に計算した結果を表示)。種類: ミラー(軸ごと・中心でつなぐ)/ 配列(個数・相対/定数のずらし・接した頂点をつなぐ)/ サブディビジョン(Catmull-Clark・レベル0〜4・開いた形の縁も対応)/ ソリッド化(厚み・オフセット・均一な厚み。開いた形は縁をふさぐ)/ 変形(ねじり・曲げ・先細り、軸を選択)/ スムーズ / 三角化 / 頂点の結合。追加は「モディファイア」メニューまたはプロパティの「＋ モディファイアを追加」から。モディファイアごとに、設定の変更・上下の入れ替え・オン/オフ(目のボタン)・削除・「適用」(上からそのモディファイアまでを元のメッシュへ焼き込む)・「すべて適用」。複製すると、モディファイアも複製される。元に戻す・やり直しの対象。アウトライナーに、モディファイアを持つオブジェクトの印が付く。タブレットも、同じボタンだけで操作できる。
- **Phase 3 の仕組み**: `three-editor.js` の節5e。各オブジェクトが `mods`(種類・オン/オフ・設定)を持ち、`rebuildGeo` が「元のメッシュ(`e.em`) → モディファイア → 評価後のメッシュ(`e.dm`)」を計算して描く。各モディファイアは「メッシュ+設定 → 新しいメッシュ」の純粋関数で、`MODS` の表に種類・初期値・設定欄の定義がまとまっている(設定欄は、この表から自動で作られる)。種類を足すときは、`MODS` に1項目と関数を足すだけでよい。結果の面が30万を超えるときは、サブディビジョンのレベルや配列の個数を自動で制限し、プロパティに警告を出す。公開API: `PaintThree.modifierTypes() / addModifier(id, type, params) / applyModifiers(id) / stats(id)`。
- **Phase 3 で未実装**: ベベル・ブーリアン・デシメート・リメッシュ・ディスプレイスなど、上記以外のモディファイア。編集モード中は、モディファイアを適用していない元のメッシュを表示する(モディファイアの追加・設定はオブジェクトモードで)。ミラーはオブジェクトの原点を通る面で反転する(ミラー用の別オブジェクトの指定は未実装)。変形は頂点をずらすだけなので、頂点が少ないメッシュはきれいに変形しない(先にサブディビジョンやループカットで細かくする)。
- **Phase 4 でできること(スカルプト)**: Shift+Tab、メニュー「スカルプト」、左のブラシのボタンで、アクティブなオブジェクト1つのスカルプトモードに出入り(Tab でもオブジェクトモードへ戻る)。ブラシ: ドロー・クレイ・膨張・スムーズ・平ら・つまむ・クリース・グラブ(1〜8キーで切り替え)。設定(画面内パネル): 半径(px。[ ]キーでも)・強さ・間隔・減衰(スムーズ/球/ルート/シャープ/リニア/一定)・反転(Ctrl+ドラッグでも)・前面のみ・X/Y/Z対称(Shift+X/Y/Z)・筆圧→強さ/サイズ(ペン)・指で描く(タブレット)。Shift+ドラッグで一時的にスムーズ。Esc で描いている途中のストロークを取り消し。1ストロークが1回の履歴(元に戻す・やり直す)。細分化(形を保つ/丸める)とスムーズ・フラットシェードの切り替え。マウス・ペンは最初にオブジェクトのないところを押しても、ブラシが上に入った時点から彫り始める。
- **Phase 4 の仕組み**: `three-editor.js` の節5f。ストロークの最初に元のメッシュ(`e.em`)を複製し、ブラシの範囲の頂点をローカル座標で動かす。ドラッグ中は動いた頂点のまわりの面だけ法線と描画用の三角形を更新し(全体は作り直さない)、終わったら1回分の履歴にする。対称・複数の筆先は、すべて同じ元の位置から動かす量を計算してからまとめて足すので、左右が完全にそろう。ブラシは `BRUSHES` と `scApply` の1項目で、減衰は `FALLOFFS` の表で足せる。公開API: `PaintThree.enterSculpt() / exitSculpt() / sculpt(設定) / sculptBrushes() / sculptSubdivide(smooth) / sculptShade(smooth) / meshData(id)`。
- **Phase 4 で未実装**: マスク・フェイスセット・ダイナミックトポロジー(自動細分化)・リメッシュ・マルチレゾ・スネークフック/ナッジなどのブラシ・ブラシ形状テクスチャ・手ブレ補正。形のつながりは変わらないので、細かく彫るには「細分化」で頂点を増やす(面は30万まで)。スカルプト中は、モディファイアを通さない元のメッシュを彫る。対称はオブジェクトの原点を通る面で、拡大縮小が不均一なオブジェクトでは半径が近似。スカルプト中は、オブジェクトの追加・複製・削除・非表示・選択の変更はできない。
- **Phase 5 でできること(マテリアル・テクスチャ・UV)**: プロパティの「マテリアル」欄とメニュー「マテリアル」。1つのオブジェクトに複数のスロット(編集モードで面を選んで「割り当て」・「選択」)。マテリアルは、ベースカラー・粗さ・メタリック・発光(色と強さ)・ブレンド(不透明/アルファブレンド/アルファクリップ)・不透明度・片面表示。画像テクスチャはベースカラー・粗さ・ノーマル・発光に設定でき、「画像を読み込む」(PNG・JPEG・WebPなど。4096pxまで縮小)と手続き画像(チェッカー・UVグリッド・グラデーション・ノイズ)。タイル・ずらし・回転。複製したオブジェクトはマテリアルを共有する。履歴(元に戻す・やり直す)に対応。
- **Phase 5 のUV**: メニュー「UV」(編集モードでは U キーでも)から、シームで展開(LSCM)・スマートUV投影・立方体/円柱/球投影・ビューから投影・初期のUVに戻す。編集モードで面を選んでいればその面だけ。シームは編集モードで辺を選んで「シームをマーク/クリア」(赤い辺)。基本形(立方体・球・円柱・円錐・トーラス・平面)には最初からUVがある。上のタブ「UV編集」で、左にUV・右に3D: 頂点/面の選択(クリック・ボックス)・移動・回転・拡大縮小(ドラッグ・G/R/S・数値入力)・反転U/V・90°回転・パック・スナップ・つなげて選択(L)・背景画像の選択・ホイール/ピンチで拡大・2本指/右ボタンで移動。タブレットでは、指1本で選択・ドラッグ、2本指で表示の操作。
- **Phase 5 の仕組み**: `three-editor.js` の節5g〜5i。マテリアル(MAT)と画像(IMG)はアプリ全体の置き場で、オブジェクトは `e.slots`(マテリアルの id の並び)を持つ。面ごとのスロット番号はメッシュの `sm`(スムーズ)の2ビット目以降に入れる(`sm = スムーズ | スロット番号 << 1`)ので、押し出し・分割・分離など、面から面へ `sm` を引き継ぐ既存の操作がスロットも引き継ぐ。UVはメッシュの `uv[面][角] = [u, v]`、シームは `seam`(辺のキーの Set)。履歴と共有するので書き換えるときは複製してから。編集の操作で形が変わったときは `uvTransfer` が、同じ位置の面はそのまま、新しい面は近い面のUVの伸び方から求める。モディファイア(ミラー・配列・サブディビジョン・ソリッド化・三角化・頂点の結合)もUVを引き継ぐ。複数スロットのときは、スロット順に面を並べて描画グループにする。公開API: `PaintThree.materials() / newMaterial() / setMaterial() / addSlot() / assignFaces() / addImage() / loadImage(file) / unwrap(method) / markSeam() / uvData() / editOp(name) / editSelect() / workspace() / uvEditor` ほか。
- **Phase 5 で未実装**: ノードでのマテリアル(Phase 6)・テクスチャペイント・ベイク・複数のUVマップ・UVの縫い合わせ(ステッチ)・ピン留め・保存時の画像の書き出し(Phase 10)。画面の陰影は簡易で、色の管理(ガンマ)は行っていない(レンダリングの質は Phase 7)。UVがない面は、表示のときだけ立方体投影の仮のUVになる(保存はしない)。形が大きく変わる操作では、新しくできた面のUVは近い面からの推定になる。
- **まだできないこと**: 親子関係(ペアレント)・コレクション、ノード以降(Phase 6〜)、保存・読み込み(Phase 10。.glb / .gltf / .blend の読み込み・書き出しは「ファイル」メニューで使える)。作ったオブジェクトは、ページを閉じる・再読み込みすると消えます。回転したオブジェクトをグローバル軸で拡大縮小するときの軸別の拡大率は近似です。
- 実装済み/未実装の一覧は、3Dエディター内の「ヘルプ: 実装状況」に実際の状態で表示されます。FEATURES(`three-editor.js` の節1)を更新すると反映されます。
- 切り替えボタンへの登録は `three-editor.js` が外側から行います(`PaintNav.list` に追加し、`PaintNav.go` を包む)。`animation.js` は変更していません。
- 後から直すとき: `three-editor.js` の冒頭に節の一覧があります(1 定数・状態 / 2 ローダー / 3 画面 / 4 レイアウト / 5 オブジェクト・履歴 / 6 ビューポート・カメラ / 7 変形セッション / 8 ギズモ・入力 / 9 パネル・メニュー / 10 ヘルプ / 11 開閉・ナビ連携 / 12 公開API)。操作感の数値(スナップの刻み・ギズモの大きさ・回転の速さなど)は節1の `CFG` にまとめてあります。

## 追加: 3Dエディター 共通基盤 G0(Phase 5.5) — `PaintThree.ext`

Phase 6〜10 を `three-editor.js` に手を入れず**別ファイル**で作れるようにするための拡張API。画面に見える新機能はなく、`ext` に何も登録しなければ Phase 1〜5 の動きは変わりません(`three-editor.js` の節5j)。各Phaseは新規ファイル1つ(`three-nodes.js` / `three-render.js` / `three-anim.js` / `three-rig.js` / `three-io.js`)を `index.html` の `three-editor.js` の**あと**に読み込んで使います。登録口は画面を開く前に呼んでも、あとから呼んでもかまいません。登録した関数で例外が出ても本体は止まらず、`console.error` に出ます。

- **G0-1 起動・状況・イベント**: `ext.onReady(fn)`(Three.js 読み込み後に1回)/ `ext.feature(phase, {name, done, note})`(「実装状況」へ反映。`PaintThree.phase` は連続して done の最後のフェーズ)/ `ext.help.section(title, rows)`(操作一覧へ追加)/ `ext.on(name, fn)`・`off`・`emit`。イベント: `selection` `objectAdd` `objectRemove`(`restore:true` は元に戻す由来) `transformCommit` `frame` `modeChange` `topologyChange` `historyCommit` `historyRestore` `sceneImport`。
- **G0-2 履歴の拡張**: オブジェクトごとの JSON互換データ袋 `e.x.<キー>`(`ext.objects.get(id).x` / `ext.core.entry(id).x`)とシーン袋 `ext.sceneData.<キー>`は、履歴(元に戻す・やり直す)に自動で入ります(タイプ配列可)。変えたら `ext.history.commit(label, replace)`。ほかの状態は `ext.history.contribute(key, {capture, apply, sig?})`。
- **G0-3 種別**: `e.type`(既定 `'mesh'`。`camera`/`light`/`armature`/`empty`)。`ext.kinds.register(kind, {label, type, icon, addable, gen?, create(e), dispose(e)})`。メッシュを持たない種別は頂点0の空メッシュを持ち、編集・スカルプト・モディファイアは「メッシュのみ」と案内して拒否します。見た目は `create(e)` の中で `e.object3d`(= `e.mesh`)へ子の `Object3D` を足し、`ext.pick.register(obj3d, e.id)` でクリック選択できるようにします(`create` は元に戻す・複製でも呼ばれ、オブジェクトを消すと pick は自動解除)。`ext.kinds.add(kind, {name,t,q,s,x,parent})`。
- **G0-4 親子の土台**: `e.parent` / `e.parentInv`。ワールド = 親のワールド × `parentInv` × ローカル(プロパティに出る値はローカル)。`ext.parent.set(child, parent, {keepTransform})` / `clear` / `children` / `descendants` / `world` / `setWorld` / `fold`(循環は拒否)。変形セッション(G/R/S・ギズモ)はワールドで動かしてローカルへ変換し、親も選んでいる子は親について動きます。親を消すと子は見た目の位置を保って外れ、複製は親子ごとつなぎ直し、履歴・アウトライナーのインデントと▾▸に対応。**親を非表示にすると子も見えなくなります**(Three.js の仕様)。親子を作る画面操作(Ctrl+P 等)は Phase 9。
- **G0-5 UI**: `ext.ui.menu.add(menu, items, {order, at})`(項目の label/key/disabled/check は関数可)/ `ext.ui.menu.create(id, {label, order, items})`(`'file'` は先頭に予約)/ `ext.ui.propsSection({id, title, order, when, render(body, entry, first)})` / `ext.ui.outliner.badge(fn)`・`button({id,title,html,show,act})` / `ext.ui.toolbar.add({id,label,icon,act,pressed,disabled,show})` / `ext.workspace.register(id, {label, layout:{columns,rows,areas,narrow}, panels:[名前], enter, leave})`と `ext.workspace.panel(id, 名前)` / `ext.ui.timelineBody()`(下の枠。最初に取ると仮の文を消す)/ `ext.ui.dialog({title, body, buttons})`・`toast(text, ms)` / `ext.mode.register(id, {label, enter, exit, when, key})`(「編集」メニューの項目と左のボタンが付く。`ext.mode.enter/exit`)/ `ext.input.key(fn, {priority, mode})`(0以上は本体より先、負は本体が使わなかったとき)・`ext.input.pointer({down, move, up}, {mode})`。
- **G0-6 ビューポート**: `ext.viewport.onBeforeRender / onAfterRender / overlay(fn(ctx2d, info)) / addSceneObject / setCameraOverride(cam|null) / renderFn(fn|null) / studioLights(on) / project / invalidate`。
- **G0-7 素材**: `ext.material.provider(fn(mat) → THREE.Material|null)`(最初の非nullが勝つ。`userData.onDispose` で後始末)/ `ext.material.invalidate(matId?)` / `ext.image.sources.register({id, label, pick})`(マテリアル欄に入力元ボタン)/ `ext.image.add(canvas, name, link)` / `ext.image.update(id, canvas)`。
- **G0-8 モディファイア**: `ext.modifiers.register(type, {label, def, fields, run(m, p, warn, entry)}, {pin:'top', hidden})`(`pin:'top'` は常に先頭で動かせない)/ `ext.mesh.onTopologyChange(fn(entry, oldEm, newEm))`(編集操作・細分化・モディファイア適用の形の変化)。
- **G0-9 評価ステージ**: `ext.evaluate.use(stage, fn)`。順序は `animate → constraint → rig → geometry → render` 固定で、描画のたび(`invalidate`)に実行。`ext.evaluate.run()` は手動実行。
- **G0-10 アニメーション可能なプロパティ**: プロパティの数値欄に `data-ap="obj:<id>/pos.0"`(`rot.N` `scale.N` `visible` `mod.<modId>.<key>[.i]`)、`mat:<id>/rough` などを付与。`ext.animatable.register({id, owners, list, get, set})` / `owners()` / `list(owner)` / `get(path)` / `set(path, v)`(履歴なしでライブ反映)/ `describe(path)`。オブジェクトとマテリアルの提供元は本体が内蔵(同じ id で登録すれば差し替え可)。`ext.ui.onPropsRendered(cb)` で ◆ボタンなどを足す。
- **G0-11 保存の登録口**: `ext.serial.register(key, {version, toJSON, fromJSON, clear})` / `save()` / `load(obj)`(不明キーは戻り値で返す)/ `clear()`。**P10用の出入口(追加)**: `ext.core.exportScene()` / `importScene(data, {append})`(Promise。メッシュ・UV・シーム・マテリアル・画像・親子・`x`・`sceneData`)/ `clearScene()` / `entry(id)` / `entries()`。
- **G0-12 名前空間**: `PaintThree.nodes / render / anim / rig / io` は空のオブジェクト(各Phaseが埋める)。`PHASE = 5`。
- **G0-B**: `ae-editor.js` の `PaintAE` に `importFiles` を公開(1語)。
- **検証**: `file://` で Chromium(headless)を使い、旧版と新版で既存 `PaintThree.*` の操作結果が一致すること、上記APIの動作(イベント・履歴・親子・複製・削除・元に戻す・メニュー・ワークスペース・モード・モディファイア先頭固定・素材提供元・入力フック・往復)を確認済み。実機のタブレット・ペン入力は未検証。

## 追加: 3Dエディター Phase 6 — ノードエディター(`three-nodes.js`)

マテリアルとワールドを、**ノード(つなぐ部品)**で作れるようにしました。Phase 5 までのマテリアル(色・テクスチャなど)は、ノードを使わなければ**そのまま**動きます。

- **新規ファイルは `three-nodes.js` の1つだけ**(CSSもこの中)。既存のJS/CSSは変更していません。`index.html` に `<script src="./three-nodes.js">` を `three-editor.js` の次に1行足しただけです。`three-editor.js` の拡張API(`PaintThree.ext`、G0)だけを使っています。
- **開き方**: 上部の「シェーディング」タブ(上: ビューポート、下: ノードエディター、右: プロパティ)。マテリアルのプロパティ欄の「ノードを使う」をオンにすると、いまの設定(色・金属・粗さ・発光・テクスチャ・タイル/ずらし/回転・法線マップ)と**同じ見た目**のノードに自動変換されます(確認: 変換前後のピクセル差は最大1/255)。オフにしてもノードは消えず、Phase 5 の設定で表示します。「ノードを削除」で完全にやめられます。
- **ノード(約50種)**: 入力(テクスチャ座標・ジオメトリ情報・値・RGB・フレネル・レイヤーの重み・オブジェクト情報)/ シェーダー(プリンシプルBSDF・拡散・光沢・放射・透過・トゥーン・ミックス・加算・マテリアル出力)/ テクスチャ(画像・チェッカー・グラデーション7種・ノイズ・ボロノイ・レンガ・波)/ 色(ミックス9種・カラーランプ・明るさ/コントラスト・色相/彩度/明度・ガンマ・反転・RGB→BW・ブラックボディ)/ ベクトル(マッピング・バンプ・ノーマルマップ・ベクトル演算・ベクトル回転・ミックス)/ コンバーター(数式24演算・範囲マップ・クランプ・スムーズステップ・比較・XYZ/RGB/HSVの分離と結合)/ ワールド(背景・環境テクスチャ・ワールド出力)/ レイアウト(フレーム・リルート)/ グループ。
- **操作**: ノード追加は Shift+A か「＋追加」(検索つき)。つなぐのはソケットからソケットへのドラッグ、または**タップ→タップ**(出力→入力)。つなぎを切るのは Ctrl+右ドラッグか「カット」ボタン。選択(クリック・Shiftで追加・範囲ドラッグ)/ G 移動 / Shift+D 複製 / X 削除 / M ミュート / H 折りたたみ / Ctrl+J フレーム / Ctrl+C・V コピー・貼り付け(別のマテリアルへも可)/ Ctrl+G グループ化 / Ctrl+Alt+G 解除 / Tab でグループに入る・出る / Home 全体表示。タッチは、空白のドラッグで移動、ピンチで拡大縮小、画面内ボタンで追加・削除など(範囲選択は「範囲」ボタン)。**ノードエディターにフォーカスがあるあいだだけ**キーが効き、3Dビューのショートカットは動きません(元に戻す・やり直しは共通)。
- **グラフの形式**: `mat.nodes = {v:1, nodes:[{id,type,x,y,props,inputs,mute,label,frame,collapsed}], links:[{from:[id,socket],to:[id,socket]}], groups:{gid:{name,nodes,links,iface}}}`。上限はノード500個。マテリアルの履歴(元に戻す)・保存(`exportScene`)にそのまま乗ります。ワールドは `scene.data.world.nodes`(同じ形式。`on:true` のときだけ使う)。`mat.nodes` が `null` なら Phase 5 のまま。
- **評価のしくみ**: グラフを GLSL に変換して、`MeshStandardMaterial`(クリアコートを使うときは `MeshPhysicalMaterial`)に `onBeforeCompile` で差し込みます。照明・影・フォグは Three.js 標準のままです。`ext.material.provider` で登録し、シェーダーのキャッシュキーはグラフ(GLSL)のハッシュです。数値だけを変えたときは、シェーダーを作り直さず uniform の値だけ更新します(スライダーが重くなりません)。編集で作り直すのは、そのマテリアルを使っているオブジェクトだけです。
- **近似・できないこと**: 複数のシェーダー(ミックス・加算)の合成は、ベースカラー・金属・粗さ・発光・アルファ・法線などの**PBRパラメーターを混ぜる近似**です(真のマルチBSDF合成は未対応。ヘルプにも明記)。透過はアルファで表現するので、マテリアルの「ブレンド」を「アルファブレンド」にしてください(警告が出ます)。トゥーンは陰影の段階化の近似、拡散BSDFは粗さ1の近似です。1マテリアルで使える画像テクスチャは**8枚まで**(超えるとマゼンタ表示+警告)。ノイズはvalue noise+fBm(1〜10オクターブ)です。
- **GLSLのコンパイルに失敗したとき**: 描画後に検知して、そのマテリアルをPhase 5の見た目に戻し、ノードに赤い枠とエラーを出します(ノードを直すと再び試します)。Three.js側が `#define r1 0.8` のような短い名前を使うので、ライブラリ内の変数名は `r0〜r6`・`v0〜v6`・`m0〜m6` を避けています(環境照明を使うと衝突します)。
- **ワールド**: ワールドのノードを 1024×512 の等距円筒画像に描き(WebGL2では半精度浮動小数)、`PMREMGenerator` で環境照明に、立方体にして背景にします。「ワールド」タブ→「ワールドノードを使う」でビューポートに反映(`scene.environment` / `scene.background`)。Phase 7 は `PaintThree.nodes.world`(`texture()` / `envMap()` / `background()` / `setApplyToViewport(false)` / `onChange`)で取り出せます。
- **ベイク**: プロパティの「ベイク…」。メッシュを `gl_Position = uv*2-1` でUV空間に描き、ベースカラー・発光・粗さ・メタリック・ノーマル(接空間)を 256〜4096px の画像にして、画像リスト(IMG)に追加します。縁のにじみ補正(0〜32px)つき。照明や影は入りません。視線・微分(バンプなど)に頼るノードの結果は、UV空間で描くため目安になります。確認: 焼いた画像をテクスチャとして貼ると、ノードの描画と見た目が一致します(平均差0.4/255)。
- **コスチューム連携**: 画像の入力元に「**コスチューム**」を追加(`ext.image.sources`。P5のテクスチャ選択と、画像ノードの両方)。ピクセルを**複製**して取り込み、`link:{sprite,costume}` を覚えて「更新」で取り直せます。「描く」は、画像をコスチューム(ビットマップ)のZIPにして `CEIO.czin` で送り、コスチュームエディターに切り替えます(使えなければPNGをダウンロード)。戻ってきたら「更新」。画像ノードが保存後に別の番号の画像を指さないよう、ノードには画像の番号と**名前**を持たせ、番号が合わなければ名前で探し直します。
- **公開API**: `PaintThree.nodes`(`types()` / `use(matId,on)` / `graph` / `setGraph` / `addNode` / `connect` / `compile` / `status` / `failed` / `bake(opts)` / `world` / `costume` / `openEditor`)。`ext.serial` には画面の表示位置を `nodes` として登録しています。
- **確認したこと**(ヘッドレスChromium・WebGL2・SwiftShader): 全ノード・全演算(137通り)がGLSLエラーなく描画/P5変換の見た目一致/ドラッグ・タップでの接続/カット/グループの作成・展開・中の編集/コピー・貼り付け(別マテリアルへ)/元に戻す・やり直し/ワールドの反映・解除/ベイクのUV位置/保存→読み込みでグラフが同一/タッチ(タップで追加・選択・削除・接続、ドラッグ移動、ピンチ)/タブレット縦の表示/500ノードのグラフ。実機の iPad・GPU差(精度・テクスチャユニット数)は未確認です。
- **後から直すとき**: `three-nodes.js` の冒頭に節の一覧があります(1 基本 / 2 GLSLライブラリ / 3 ノード定義 / 4 グラフ操作・変換・コンパイル / 5 マテリアル・プレビュー / 6 ワールド / 7 ベイク / 8 コスチューム連携 / 9 ノードエディターの画面 / 10 組み込み)。ノードを足すときは「3 ノード定義」に `def(...)` を1つ足すだけです(入力・出力・プロパティ・GLSLを作る関数)。

## 追加: 3Dエディター Phase 9 — ボーン・IK(`three-rig.js`)

アーマチュア(ボーン)・ポーズ・IK・コンストレイント・スキニング・ウェイトペイント・親子の操作を追加しました。Phase 5 までの機能と保存形式はそのまま動きます。

- **新規ファイルは `three-rig.js` の1つだけ**(CSSもこの中)。既存のJS/CSSは変更していません。`index.html` に `<script src="./three-rig.js">` を `three-editor.js` の次に1行足しただけです。`three-editor.js` の拡張API(`PaintThree.ext`、G0)だけを使っています。
- **使い方**: 「追加」→「アーマチュア」、または新しい「ボーン」メニュー(空・人型・チェーン)。アーマチュアを選んで **Tab** でボーン編集、左のツールバーとプロパティの「オブジェクト/ボーン編集/ポーズ」ボタンでも切り替えます。メッシュはプロパティの「アーマチュアにバインド」(自動ウェイト/空のウェイト/親にするだけ)、またはメッシュ→アーマチュアの順に選んで **Ctrl+P**。
- **ボーン編集**: クリックで選択(Shift・「追加選択」で複数)/ Shift+A 追加 / E 押し出し / G R S 移動・回転・拡大(X Y Z で軸固定、クリックで確定、Esc で取り消し)/ ロール / 分割 / Shift+D 複製 / Ctrl+M ミラー(.L/.R を自動命名)/ X 削除 / 接続 / 親の設定 / 名前・頭・先・ロール・変形する・回転と拡大の継承・エンベロープ半径の数値入力。タブレットは、プロパティの「移動・回転・拡大縮小・ロール」ボタンを押してから画面をドラッグします。
- **ポーズ**: G R S・数値入力・Alt+G/R/S でリセット・コピー/貼り付け/ミラー貼り付け・**ポーズライブラリ**(保存・適用・選択ボーンだけ・ブレンド0〜1)・軸ごとの回転制限。
- **IK**: 先端ボーン・チェーンの長さ・ターゲット(ボーン/オブジェクト)・**ポール**(+角度)・反復回数・許容誤差・**FK⇄IK**の影響度。2本は解析解、3本以上は FABRIK、または CCD(各軸の回転制限つき)。収束しなかったときは前フレームの値に保ち、警告を出します。ターゲットが届かないときは、まっすぐ伸びて向けます。
- **コンストレイント**(ボーンとオブジェクト): 位置コピー・回転コピー・拡大コピー・範囲制限・ダンプトラック。ターゲット・影響度・オン/オフ・順序・削除。オブジェクトのコンストレイントは、手で動かした値を「元の値」として覚え、その上に結果を重ねます(外すと元に戻ります)。
- **スキニング**: CPU の線形ブレンド(1頂点あたり最大4ボーン)。スタック先頭に固定の「アーマチュア」モディファイア。頂点が10万を超えると負荷の警告を出します(目安: 約1.5万頂点で、ポーズ更新が約0.1秒)。
- **自動ウェイト**: ボーン線分までの距離 + エンベロープ(半径) + ガウス平滑。
- **ウェイトペイント**: 追加・減算・ブレンド・スムーズ・ミックス / 半径(px)・強さ・減衰・前面のみ・X/Y/Z対称・筆圧 / `[ ]` で半径(Shift で大きく)/ ヒートマップ / 自動正規化・影響4本まで・ボーンのロック / 正規化・クリーン・ミラー・アクティブの反転・消去。指で描くかどうかを切り替えられます(タブレット)。
- **親子**: Ctrl+P(オブジェクト/アーマチュア変形(自動・空)/変形なし)・Alt+P で解除。アウトライナーで行を別の行へドラッグして親にし、空きへ落として外します(タッチは長押し)。変形はつねに保ちます。
- **形が変わったとき**: メッシュ編集で頂点が増減しても、近い頂点から重みを引き継ぎます。
- **データ**: アーマチュアは `e.x.rig = {v, bones:[{id,name,parent,head,tail,roll,conn,deform,inheritRot,inheritScale,lim}], pose:{ボーンid:{t,q,s}}, ik, cons, lib, display, front, env}`、メッシュは `e.x.rig = {vg:{ボーンid:[[頂点番号,重み],…]}, lock, cons}` と `armature` モディファイア `{arm:アーマチュアid}`。座標はY-up・右手系。履歴(元に戻す)と保存(`exportScene`)にそのまま乗ります。`ext.animatable` には、ボーンの位置・回転(オイラー°/クォータニオン)・拡大、IKとコンストレイントの影響度を登録しています(キー化は Phase 8)。`ext.serial` の `rig` にはウェイトブラシの設定を保存します。
- **公開API**: `PaintThree.rig`(`addArmature` / `bones` / `addBone` / `setPose` / `addIK` / `setIK` / `addConstraint` / `addObjectConstraint` / `bind` / `unbind` / `weights` / `setWeights` / `skinned` / `libSave` / `libApply` / `boneWorld` / `mode` / `paint` / `weightOp` など)。
- **できないこと・注意**: デュアルクォータニオンのスキニングは未対応(線形ブレンドのみ)。IKのターゲットボーンは「頭」の位置を使います。ボーンの位置コピー等は、ワールド空間のターゲットに対して働きます(空間の選択は未対応)。ボーンの複数選択は、ボックス選択ではなく Shift/「追加選択」です。**保存の注意**: 読み込み(追加読み込み)でオブジェクトの番号が振り直される場合、メッシュの `armature` モディファイアが指すアーマチュアの番号と、コンストレイント・IKのターゲットの番号は、共通の読み込み処理側で振り直す必要があります(現在の「全部読み込み」では番号が保たれ、往復で同一になることを確認済み)。
- **確認したこと**(ヘッドレスChromium・WebGL2): バインド・自動ウェイト(全頂点・合計1・最大4)・スキニング/ボーン編集とポーズのキー・マウス・数値操作/ミラー/分割/削除と元に戻す/IK(2本・FABRIK・CCD・ポール・影響度0)/コンストレイントと外したときの復元/ウェイトペイントの各ブラシと操作・ロール・ヒートマップ/保存→読み込みの往復/親子(Ctrl+P・Alt+P・アウトライナーのドラッグ・タッチ長押し)/頂点追加時の重みの引き継ぎ/タッチ操作(ツールのドラッグ・指で描く)。実機の iPad・GPU差は未確認です。

## 追加: 3Dエディター Blender互換の操作(`three-editor.js`)

3Dエディターの操作を Blender の標準キーマップに近づけました。既存のキー(G/R/S・Shift+A・X・H・Tab・テンキーの視点・編集モードの 1/2/3・E・I・Ctrl+R など)は変えていません。

| 操作 | 内容 |
|---|---|
| 右クリック(動かさずに離す)/ タブレットは長押し | コンテキストメニュー。オブジェクトモード=移動・回転・拡大縮小・複製・削除・名前変更・非表示・ローカルビュー・トランスフォームのクリア・追加・モード切替、編集モード=選択モード・押し出し・差し込み・ループカット・削除/溶解/結合など、スカルプト=ブラシ・対称・半径。他のモジュールは `ext.ui.menu.add('context', …)` で項目を足せます |
| 右クリック(変形中・B待ち) | 変形の取り消し / ボックス選択の中止(メニューは出ません) |
| Z | 表示メニュー(ワイヤー・ソリッド・マテリアルプレビュー・レンダー・X線・グリッド)。ソリッド/マテリアル/レンダーは Phase 7 が読み込まれているとき |
| Ctrl+Tab | モードメニュー(オブジェクト・編集・スカルプト) |
| N / T | サイドパネル(アウトライナー・プロパティ)/ ツールバーの表示・非表示(横長画面。UV編集など別ワークスペースでは動きません) |
| F2 | アクティブなオブジェクトの名前を変更 |
| Alt+G / Alt+R / Alt+S | 位置 / 回転 / 拡大縮小をクリア(履歴に入ります) |
| B | 次のドラッグを1回だけボックス選択に(Esc で中止) |
| テンキー / | ローカルビュー(選択だけ表示。もう一度で元の表示に戻す) |
| Shift+C | 全体表示 |
| Ctrl+テンキー 4 6 8 2 | 視点を平行移動 |
| Alt+クリック(編集モード) | 辺ループ選択(Shift+Alt+クリックで追加)。Alt+ドラッグは従来どおり回転 |
| Ctrl+V / Ctrl+E / Ctrl+F、Alt+M(編集モード) | 頂点 / 辺 / 面のメニュー、結合メニュー |

近似・制限: Blender のパイメニューは放射状ではなく、通常のメニューで出ます。ホイールの Ctrl はトラックパッドのピンチ(ズーム)と区別できないため、従来どおりズームのままです。Shift+Tab は Blender ではスナップですが、このエディターではスカルプトの出入りに使っています。ローカルビューはカメラ・ライトなど全オブジェクトの表示を一時的に切り替えます。

## 追加: 3Dエディター 編集モードのツール拡張(`three-editor.js`)

Blender の編集モードにあって足りなかったツールを追加しました。どれも元に戻せ、パラメーターがあるものは右の調整パネルで数値をあとから変えられます。メッシュメニュー(サブメニュー)・右クリック・Ctrl+V/E/F のメニューから呼べます。

| ツール | 操作 | 内容 |
|---|---|---|
| ベベル | Ctrl+B | 選んだ辺を面取り。幅と分割数(丸め)。単独の辺・つながった辺・全辺・円柱の縁のリングなどで、閉じた正しい形になることを確認済み |
| ブリッジ | 辺のツール | 選んだ2本の辺ループ(辺の列)のあいだに面を張る。間の分割数・ねじり |
| 頂点を接続 | J | 同じ面の上の選択頂点を辺で結び、面を分ける |
| 辺を細分化 | 辺のツール | 選んだ辺を n 個の点で区切る |
| 回転押し出し(スピン) | 辺のツール | 選んだ辺を軸のまわりにまわして面を張る(角度・分割数・軸) |
| 面を個別に押し出し | Alt+E メニュー | 選んだ面をそれぞれ別々に押し出す(量・先端の大きさ) |
| ソリッド化 | 面のツール | 面に厚みをつける。まわりに面がつながっていない面(開いたメッシュの縁)向け |
| ポーク | 面のツール | 面の中心に点を作り三角形の扇にする |
| 三角形を四角形に | Alt+J | となりあう三角形をほぼ同一平面のときだけ四角形にする |
| 分割 | Y | 選んだ面を、まわりの面から切り離す |
| 縮小/拡大(法線方向) | Alt+S | 選んだ頂点を法線方向に動かす |
| 平坦化・球状にする・ランダムに動かす・グリッドにスナップ | 頂点のツール | 選んだ頂点だけを加工 |
| 比例編集 | O | オンの間、移動・回転・拡大縮小がまわりの頂点にもなだらかに及ぶ。減衰(スムーズ・リニア・シャープ・球・一定)、半径は変形中にホイールか PageUp/PageDown |
| 選択ツール | Shift+G | ランダム選択・チェッカー選択解除・選択範囲の境界・似た面(向き・面積・辺の数)/似た頂点(辺の数)/似た辺(長さ) |

ツールバー(編集モード)には、ベベル・ブリッジ・頂点を接続・比例編集のボタンを足しました。`PaintThree.editOp('bevel', { w: 0.1, n: 3 })` のように、名前で実行もできます。

未実装だったものは、次の節で追加しました。

## 追加: 3Dエディター 編集モードの残りのツール(`three-editor.js`)

前の節の「未実装」だったものを追加しました。

| ツール | 操作 | 内容 |
|---|---|---|
| ナイフ | K | 面の上をドラッグして引いた線(カメラから見た平面)で、見えている面を切る。X線表示のときは奥の面も切る。Esc・右クリックで終了 |
| エッジスライド | G を2回(GG) / 辺のツール | 選んだ辺の列を、となりの辺に沿ってすべらせる。調整パネルで量(−1〜1) |
| 頂点スライド | Shift+V | 選んだ頂点を、つながった辺に沿ってすべらせる(辺の番号と量) |
| リップ | V | 選んだ辺(辺がなければ頂点のまわりの辺)でメッシュを引き裂く。行き止まりの辺は途中までしか裂けません |
| グリッドフィル | 辺のツール | 選んだ閉じた辺ループ(辺の数が偶数)を、四角形の格子でふさぐ |
| 隠す / 選択以外を隠す / すべて表示 | H / Shift+H / Alt+H | 面を隠す(頂点・辺の選択では、選んだ頂点を使う面が隠れる)。隠した面は描かれず、選べず、操作の対象になりません。オブジェクトモードでは全部見え、編集モードに戻るとまた隠れます。表示すると、出てきた面が選ばれます |
| ミラー編集 | ツールバー(X)/ メッシュメニュー(X・Y・Z) | 移動・回転・拡大縮小で、選んだ頂点と、鏡の位置にある頂点(オブジェクトのローカル座標)をいっしょに動かす。鏡の面の上の頂点は面に留まる |
| Symmetrize | メッシュメニュー | 軸と向きを選び、片側を残して反対側へ鏡写しにする(メッシュ全体が対象) |
| 円選択 | C | 円の中をなぞって選ぶ。Shift・Ctrl で解除、ホイールで円の大きさ、Esc・右クリックで終了。オブジェクトモードでも使えます |
| 比例編集: つながった部分のみ | Alt+O | メッシュの辺をたどった道のりで半径を測る(離れた部品には及ばない) |

近似・制限: Symmetrize は面の重心でどちらの側かを決めるので、中心の面をまたぐ面は切りません(中心で面が割れているメッシュ向け)。ナイフは「見えている点」で判定するので、切りたい場所が画面で隠れていないか確認してください。比例編集とミラー編集の組み合わせでは、比例の影響を受けた頂点は鏡写しにしません。

まだ無いもの: エッジスライドのマウス操作(いまは調整パネルの数値)、リップのマウス方向。

## 追加: 3Dエディター ナイフ(点から点)(`three-editor.js`)

ナイフ(K)に、Blender と同じ「クリックで切る点を順に打つ」切り方を追加しました。従来の「ドラッグした直線で切る」切り方もそのまま使えます(動かさずに離すと点、少し動かすと直線)。

| 操作 | 内容 |
|---|---|
| クリック | 切る点を打つ。点は、面の上なら一番近い辺や頂点に吸着します(緑の丸が打つ前の候補)。輪郭の辺のすぐ外でも、見えている辺が近ければ吸着します |
| Enter / 最後の点をもう一度クリック(タブレットはタップ) | 確定して切る。点の列を、間の面をたどってつなぎます(同じ面の上の2点は、その面を直接切ります) |
| Backspace | 打った点を1つ戻す |
| Esc / 右クリック | 打った点を取り消す(点がなければナイフを終了) |
| C | 貫通(X線表示)の切り替え。オフなら見えている面だけ切る |
| ドラッグ | 従来どおり、引いた直線で切る |

確定すると、切り口の辺と新しい頂点が選択されます(元に戻す対応)。

制限: 面の中に途中で止まる切り込みは、面の中に線だけを残せないため作れません(次の節の「端の点を面の縁まで延ばす」で代用しています)。ナイフの角度制限(A)・中点への吸着(Ctrl)・新しい切り込みを始める(E)は未対応です。

## 追加: ナイフで点を通らずに切る(面の中の点)(`three-editor.js`)

ナイフ(点から点)の点が、辺・頂点だけでなく、面の中のどこにでも打てるようになりました。

| 操作 | 内容 |
|---|---|
| 面の中をクリック | クリックした場所そのものが切る点になる(辺・頂点に近い、約7ピクセル以内のときだけ吸着)。面の中の点は新しい頂点になり、切り口は点から点への折れ線になる |
| Shift+クリック | 辺・頂点の近くでも吸着せず、その場所に点を打つ |
| 端の点が面の中のとき | そこで行き止まりにせず、切り口の向きのまま面の縁まで延ばして面を分ける(面の中に線だけを残せないため) |

点の間が別の面にまたがるときは、これまでどおり、画面で結んだ線の通る面をたどってつなぎます。面の中の2点だけを打つと、その2点を通る直線で面が分かれます。

## 追加: 3Dエディター オブジェクトモードの機能(`three-editor.js`)

メニューバーに「オブジェクト」メニューを足し、足りなかったオブジェクト操作を追加しました(どれも元に戻せます)。

| 機能 | 操作 | 内容 |
|---|---|---|
| 統合 | Ctrl+J | 選んだメッシュを、アクティブなオブジェクトにまとめる。位置・回転・拡大縮小はそのままの見た目で頂点に焼き込み、マテリアルのスロット・UV・シームも引き継ぐ。ほかのオブジェクトは消え、そのモディファイアは捨てる(消えるときにメッセージで数を知らせる)。アーマチュアに結びつけたメッシュは統合しない |
| トランスフォームを適用 | Ctrl+A | 位置・回転・拡大縮小(すべて / 個別 / 回転と拡大縮小)を頂点に焼き込み、オブジェクト側を 0・0・1 に戻す。負の拡大縮小は面の向きも直す。子オブジェクトの見た目の位置は保つ。回転だけを適用できるのは、拡大縮小が縦横高さ同じのとき |
| 原点を設定 | オブジェクトメニュー | メッシュを囲む箱の中心 / 頂点の重心 / 3Dカーソルへ。見た目は変わらず、子の位置も保つ |
| 3Dカーソル | Shift+右クリック | クリックした場所(メッシュの上、なければ視点に垂直な面の上)に置く。Shift+C で原点へ戻す。新しく追加するオブジェクトは、カーソルの位置に作られる |
| スナップ | Shift+S | 選択物をカーソルへ / カーソルを選択物(アクティブ)へ / 選択物をワールド原点・グリッドへ。編集モードでは、選択した頂点をカーソルへ / カーソルを選択の重心へ |
| 位置を揃える | オブジェクトメニュー | アクティブなオブジェクトの位置に、X・Y・Z(または全部)を揃える |
| ミラー | Ctrl+M | オブジェクトの拡大縮小の符号を、ローカルの X・Y・Z で反転する |
| スムーズ / フラットシェード | オブジェクトメニュー | 選んだメッシュ全体のシェード |
| 似たものを選ぶ | Shift+G | 同じ種類 / 同じマテリアル / 同じ親 / 子オブジェクト / 親オブジェクト(いまの選択に足す) |
| 分離メニュー | P(編集モード) | 選んだ面 / ばらばらのパーツ / マテリアルごとに、別のオブジェクトへ分ける |

右クリックメニューにも、統合・適用・原点・スナップを入れました。

未対応: 複製(リンク)・コレクション・オブジェクトの配列(Array は「モディファイア」メニューを使います)・ミラーの「ワールド軸」。

## 3Dエディター: ファイルの読み込み・書き出し(.glb / .gltf / .blend) — `three-io.js`

メニュー「ファイル」から、3Dのファイルを読み込み・書き出しできます。ファイル1つ(`three-io.js`)の追加で、`three-editor.js` には手を入れていません。外部ライブラリ・Node・サーバーは不要で、`index.html` のダブルクリック(file://)でも GitHub Pages でも動きます。画面に .glb / .gltf / .blend をドラッグ&ドロップしても読み込めます。

| | 読み込み | 書き出し |
|---|---|---|
| **.glb / .gltf** | メッシュ・UV・なめらか/平ら・マテリアル(色・金属度・粗さ・発光・透明・両面)・テクスチャ(ベースカラー・粗さ・メタリック・ノーマル・発光、タイル/オフセット。ノードで作った画像テクスチャも)・親子・カメラ・ライト(KHR_lights_punctual)・**ボーン(スキン・重み)・アニメーション(オブジェクトの動きとボーン)**(書き出し)。スパース・ストライド・三角形ストリップ/ファンに対応。.gltf は同じフォルダーの .bin・画像もいっしょに選ぶ | 同上(モディファイアは適用した形。範囲はシーン全体/選択中+子)。.gltf は1ファイル(データ埋め込み) |
| **.blend** | Blender 2.8〜4.x の構造(メッシュ・UV・面ごとのなめらか/平ら・マテリアルスロット・プリンシプルBSDFの色/金属/粗さ/発光/アルファ・ベースカラー/粗さ/発光/ノーマルの**パックされた**画像・親子と親の逆行列・カメラ・ライト)。gzip/zstd 圧縮保存にも対応(自前の解凍器) | **アペンド用の簡易版**(下記) |

- **座標**: エディターは Y-up。.blend(Z-up)とは (x,y,z)→(x,z,-y) で自動変換。カメラ・ライトは向きの補正も入る。単位はメートル。
- **読み込めないもの(お知らせとして表示)**: .glb の Draco/Meshopt 圧縮・スキン・アニメーション・モーフ / .blend のモディファイア・ボーン・カーブ・テキスト・アニメーション・外部画像(Blender の「外部データ → 全てをパック」をしておく)・プリンシプルBSDF以外のノード。
- **書き出せないもの**: ボーン・アニメーション(両形式)、.blend ではテクスチャ・ノードも。
- **.blend の書き出しは実機の Blender で未確認**です(この開発環境に Blender がないため)。Blender 4.2 のメッシュの持ち方に合わせ、必要な構造だけを定義した最小の SDNA で Object・Mesh・Material・Camera・Light を書きます。Scene は書かないので、ファイルを開くと空のシーンになり、「ファイル → アペンド → (このファイル) → Object」で取り込みます。自分の読み込み処理での往復テストは通っていますが、Blender 本体が受け付けるかは未確認です。確実に Blender へ送るなら .glb(Blender の「インポート → glTF」)を使ってください。
- **.blend の読み込みも、実際の Blender が作ったファイルでは未確認**です(構造定義を読んで名前でメンバーを探す方式なので、バージョン差には強い作りです。Blender 5.x のメッシュ形式は特に推測を含みます)。読めないときは、画面に理由が出ます。
- 公開API: `PaintThree.io.importFiles(files, { append, silent })` / `PaintThree.io.exportFile('glb'|'gltf'|'blend', { name, scope:'all'|'sel', mods, hidden })` / 変換だけ使うなら `EditorS3DIO.gltfRead(bytes)` ほか(`PaintThree.io.codec`)。

## 追加: スプライトシートエディター・マップコスチュームエディター(`sprite-editor.js` / `map-editor.js` / `es-common.js`)

- **構成**: 共通部品 `es-common.js`(`window.EsX`)＋ 各エディター本体。どちらも既存エディターのJS/CSSを変更せず、PaintNav と `#mbar` に外側から「シート」「マップ」を足す(`EsX.register`)。`index.html` では `three-io.js` の後・`font-editor.js` の前に読み込む(`font-editor.js` はメニューのボタンを `#map_open` の隣に置く)。
- **シートのデータ**: `P = { name, assets[], sheet, cuts, anims }`。保存形式は `EditorS-spritesheet`(v1)、拡張子 `.spritesheet.json`、画像はデータURL同梱。
- **マップのデータ**: `P = { name, tilesets[], images[], ctypes, costumes[], cur }`。保存形式は `EditorS-mapcostume`(v1)、拡張子 `.mapcostume.json`、画像はデータURL同梱。マップ1枚(costume)は `{ w, h, gw, gh, bg, smooth, layers[] }`、レイヤーは `type: tile | object | bg | other`(当たり判定は同じレイヤーの形で別に持つ)。タイルは `cells{"x,y": [タイルセットid, 番号(-1=オートタイル), 回転, 反転]}`、オートタイルは 4方向16種 / 47種。上限は 16384px・100万セル。
- **市松模様**: `EsX.checker(g,x0,y0,w,h,z)` がコスチュームエディターの `drawChecker` と同じ規則(1マス=画像4px・画像に固定・#fff と #e3e3e3、1マスが3px未満なら単色)で描く。シートの主キャンバス、マップの主キャンバス・全体図・タイルセット表示で共通。サムネイル用の `.esx-chk` も同じ色の8px固定。
- **コスチューム選択**: `EsX.pickCostumes` は、スプライトごとの「全部選ぶ/全部外す」ボタンと、コスチューム単位の選択の両方を持つ。
- **橋渡し**: `EsX.bridge.costumes()`(コスチュームの読み取り)・`sendCostumes()`(`CEIO.czin` 経由でコスチュームZIPを渡す)・`sendToAE()`(`PaintAE.importFiles`)。窓口が無いときは、例外で止めずに使えないと返す。
- **確認したこと**(ヘッドレスChromium・file://で `index.html` を開いて): 起動時のエラーなし、シート/マップ/3D/Font/コスチュームの切り替え(開いているのは常に1つ)、シートへの画像の読み込み(2枚)→配置→PNG書き出し→別画面へ移って戻っても内容が残ること、マップ画面が開くこと。マップの描画・保存・読み込みの細かい操作と実機のタブレットは未確認。

## 修正: 3Dの書き出し(.glb / .gltf)に、テクスチャ画像・ボーン・アニメーションを含める(`three-io.js` / `three-rig.js`)

書き出した .glb / .gltf にテクスチャ画像とボーンが入っていなかったので、入るようにしました。

- **テクスチャ画像**: これまでは「マテリアルの画像」(通常のマテリアル)だけでした。**ノードで作ったマテリアル**(ノードエディターで画像テクスチャをつないだもの)は、色と数値しか書き出されず、画像が落ちていました。いまは、マテリアル出力につながったシェーダー(プリンシプル・拡散・光沢・放射・ミックス/加算の片方)から、ベースカラー・粗さ・メタリック・発光・ノーマル・アルファを取り出し、画像テクスチャとして書き出します。マッピング(タイル・ずらし)、色の乗算(ミックス)、RGB分離、数式の掛け算、ノーマルマップを間に挟んでいてもたどれます。粗さとメタリックの画像は、glTF の形(緑=粗さ・青=メタリック)に1枚へまとめます。
- **ノイズなどの手続き的なノード**: glTF には書けないので、警告を出して、色と数値だけ書き出します。ノードの「ベイク…」で画像にして画像テクスチャとしてつなぐと、テクスチャとして書き出せます。
- **ボーン**: アーマチュアをボーンのノード+スキン(逆バインド行列)にして、重みつきのメッシュに `JOINTS_0` / `WEIGHTS_0`(1頂点あたり最大4つ)を付けます。ボーンに結びつけたメッシュは、ワールドの座標で書き出し、ノードは原点に置きます(どのビューアー・Blender でも同じ形になります)。重みが足りない頂点は、アーマチュア自身にまかせます(動かない)。休め姿勢をノードの初期値にします。
- **アニメーション**: キーフレームがあるときは、エディターの再生と同じ計算(ベジェ・IK・コンストレイント込み)でフレームごとに読み取り、オブジェクトの移動・回転・拡大縮小とボーンの動きを glTF のアニメーションにします(動いていないものは入れません)。キーがなくても、ボーンにポーズを付けてあれば、そのポーズを「ポーズ」という1コマのアニメーションとして入れます。書き出しダイアログの「アニメーションを含める」で外せます。マテリアル・ライト・カメラのキーは書き出されません。
- **ボーンつきメッシュとモディファイア**: アーマチュア以外のモディファイアは、ボーンつきのメッシュには適用されません(重みが元の頂点に付いているため)。お知らせが出ます。
- **`three-rig.js`**: `PaintThree.rig.skeleton(アーマチュアid)` を追加(ボーンごとの休め姿勢 `rest` と、いまの姿勢 `pose` の行列。どちらもアーマチュア空間・列優先16個)。
- **確認したこと**(ヘッドレスChromium): 2本のボーンのアーマチュアに箱を結びつけ、ポーズを付けた状態と、キーフレームで動かした状態(メッシュとアーマチュアを移動・回転させた場合を含む)で、書き出した .glb の変形を別に計算して、エディターの変形と比べ、誤差0(1e-7程度)でした。ノードの画像テクスチャ(ベースカラー・粗さ・ノーマル・マッピング)が入ること、粗さ/メタリックの合成画像、.glb / .gltf の構造の整合も確認しました。Blender など実際のビューアーでの確認はしていません。
- **.blend の書き出し**は、このあとの節で Blender 3.5 の形式に作り直しました(テクスチャ画像・ボーン・重み・ポーズが入ります)。

## 修正: ボーンの適用(.glb)と、.blend の書き出し(テクスチャ・ボーン対応)(`three-io.js` / `blend-writer.js` / `blend35-data.js`)

### .glb / .gltf
- **ポーズを付けた形で書き出す(既定)**: これまでは、ボーンのノードに「休め姿勢」を入れ、いまのポーズは別の「ポーズ」というアニメーションにしていたため、アニメーションを再生しないビューアーでは、ポーズが付かない(ボーンが適用されていない)ように見えました。いまは、ボーンのノードにいまのポーズを入れます(逆バインド行列は休め姿勢のままなので、どのビューアーでも見たままの形になります)。書き出しダイアログの「いまのポーズを付けた形で書き出す」を外すと、従来どおり休め姿勢+「ポーズ」のアニメーションになります。
- **スキンの関節からアーマチュア自身を外した**: 重みが足りない頂点のために入れていた、アーマチュアのノードの関節をやめました(Blender に取り込んだときに余分なボーンになるため)。重みが1つもない頂点は、いちばん近い重みつきの頂点と同じ重みにします。1頂点の重みは、合計がちょうど1になるようにそろえます。
- **読み込み(.glb)でスキンを復元**: 関節 → ボーン、`JOINTS_0/1`・`WEIGHTS_0/1` → 頂点グループ(アーマチュアのモディファイア付き)、いまの姿勢 → ポーズ。書き出した .glb を読み込み直すと、ボーン・重み・ポーズが元に戻ります(誤差は 1e-4 以下。重みが1つもない頂点だけ、近くの頂点の重みになります)。

### .blend(Blender 3.5 の形式)
- 本物の Blender 3.5 の .blend から取り出した構造定義(SDNA)と既定値のひな形(`blend35-data.js`。元の .blend の中身は含みません)を使って、`blend-writer.js` が書きます。メンバーの名前・並び・大きさが本物と同じなので、Blender 3.5 以降(3.6 / 4.x を含む)が読み込める形です。
- **入るもの**: メッシュ(UV・面ごとのなめらか・マテリアルスロット)・親子・オブジェクトの変換・**アーマチュア(ボーン・休め姿勢・いまのポーズ)・頂点グループ(ボーンの重み)・アーマチュアのモディファイア**・**マテリアル(プリンシプルBSDF のノード+画像テクスチャ: ベースカラー・粗さ・メタリック・発光・ノーマル・アルファ)・パックした画像**・カメラ・ライト。まとめて取り込めるよう、「EditorS」というコレクションに入れます。
- **取り込み方**: Blender の「ファイル → アペンド」→ この .blend → 「Collection」→「EditorS」。Scene は書かないので、ファイルを直接開くと空のシーンになります。
- **入らないもの**: キーフレームのアニメーション(.glb を使う)、テクスチャのタイル・ずらし、テクスチャにかける色(ノードを足さずに、テクスチャの色だけになります)、アーマチュア以外のモディファイア(適用した形で入る)。
- **確認したこと**(ヘッドレスChromium・独立に作った .blend 読み取りプログラム): 元の「魔法少女.blend」(Blender 3.5 製)を読み込んで書き出し、元のファイルと比べると、ボーン52本の位置・向き・ロール・親子・ポーズ、頂点位置、UV、頂点グループの名前と並びが一致しました(ボーンは 1e-6 以下の差)。ブロックの長さ・ポインターの宛先も全部整合しました。このエディターの .blend 読み込みで開き直しても、ボーン・ポーズ・アーマチュアのモディファイア・画像・UV・テクスチャ(ベース・粗さ・ノーマル・発光)が復元されました。**実際の Blender で開いての確認はしていません**(この環境には Blender がありません)。

## 追加: シェーダー拡張機能(WebGLを使う拡張機能)への対応

- `renderer.gl` / `renderer.canvas` / `renderer.draw()` / `renderer._drawThese` を使う拡張機能が動きます。本体は `scratch-compat.js` の `createPaintGL`、ステージとのつなぎは `animation.js` の「WebGLステージ」。
- ステージは普段2D描画のままです。拡張機能が `_drawThese` を差し替えている間だけ WebGL で合成します。
- `runtime.extensionStorage` はシーンの `exts[].storage` に保存し、読み込み後に `PROJECT_LOADED` を送ります。
- `runtime.targets` は停止中もオブジェクトを返します。`target.id` は実行のたびに変わりません(クローンは除く)。`target.getBounds()` に対応。
- 制限: 拡張機能を削除・再読込したあと画面を完全に初期化するには、ページの再読み込みが確実です(拡張機能側に終了処理がないため)。吹き出しと変数モニターにはシェーダーはかかりません。

## 拡張機能の互換機能追加(Iframe・画面効果)

- `animation.js` に追加: `Scratch.renderer.addOverlay/removeOverlay`、`canEmbed`、`vm.on`、`translate.setup`(日本語訳)、拡張機能からの変数の読み書き、`renderer.draw` を差し替える拡張機能への毎コマ呼び出しと `renderer.dirty`。
- `renderer.canvas` は、コードで `canvas.parentElement` を使う拡張機能にだけ表示中のステージcanvasを返し、それ以外はこれまで通りWebGL用canvasを返します。
- 画面効果は、ステージ上の変数表示や吹き出しにもかかります。

## ブロックをタップして実行

- 作業エリアのブロックをタップ/クリックすると、つながっているスクリプト全体を実行(`animation.js` の `tapRun`)。実行中にもう一度タップすると停止。
- パレットのブロックはそのブロックだけ実行。値・条件ブロックは結果を吹き出しで表示。
- 実行結果は旗と同じ扱いで、リセットで編集時の状態に戻ります。

## 一つ戻る / 進む

- 上のバーの矢印ボタン、または Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z(`animation.js` の `HS` / `histGo`)。対象はブロック・オブジェクト・シーン・変数の編集(最大100回)。
- エディターを閉じる・プロジェクトを読み込む・拡張機能を削除すると、履歴は消えます。

## 追加: 独自エンジンの拡張機能API(リスト・変数・標準ハット・画像効果)

`animation.js` の拡張機能の節だけを変更。TurboWarp 連携(`tw-mode.js`)は `index.html` でコメントアウト中のため、緑の旗もこのエンジンで動きます。

- 変数とリスト: `lookupVariableByNameAndType`(`''` / `'list'`、自分→全体の順)、`lookupVariableById`、`createVariable`、`lookupOrCreateVariable`、`lookupOrCreateList`、`runtime.createNewGlobalVariable`。作った変数はプロジェクトに残ります。
- `startHats`: 緑の旗・メッセージ・キー・クリック・背景切り替え・クローンの標準ハットも起動できます(「〜が○より大きいとき」は未対応)。
- `setEffect` / `clearEffects` / `effects`: 標準ブロックの画像効果と同じ値を使います。
- 当たり判定: `isTouchingEdge`、`isTouchingColor`、`colorIsTouchingColor`。
- クローンごとのデータ: `getCustomState` / `setCustomState`(クローン作成時に JSON として複製)。
- 色の当たり判定は、コスチュームの色を使い回して重なる物だけを調べます。画像効果や拡張機能の描画があるときは、描いて比べる方式に戻ります。
- `util.ioQuery` / `ioDevices` のキーボード・時計・ユーザー名(このエディターでは常に空)、重なり順の4操作、`isTouchingSprite` / `isTouchingPoint`、Promise を返すハット。

---

## 音楽拡張(プログラミングエディター)

`music-ext.js`。21楽器・18ドラム・休符・テンポに対応。音源ファイルは使わず合成するため、音色は本家と違う。Scratch作品の取り込み・書き出しにも対応。音色を本家の音源に差し替える場合は `note()` / `drum()` を置き換える。

### スクリプトの位置(Scratchとの座標変換)

Scratchのブロックは EditorS の約1.5倍の大きさなので、書き出し時はスクリプトの座標を1.5倍、取り込み時は1/1.5にする(`scratch-compat.js`)。

## ステージの表示サイズと音量バー
- ステージ上のバーで「小・標準・大」を切り替え(表示だけ。座標は480×360のまま。横幅900px以下では非表示)。
- 音量バーはプログラミングで鳴る音全体に効く(sound-core.js の ESVOL)。音声・作曲エディターの音は変えない。拡張機能が独自に鳴らす音は対象外になることがある。

## 仮想キーボード(幅900px以下)
- vkeyboard.js。ステージ画面の下に表示し、keydown / keyup を送る。長押しで連打、指を滑らせると次のキーに切り替え。⇧・ctrl・alt は短く押すと次の1文字だけ有効。
