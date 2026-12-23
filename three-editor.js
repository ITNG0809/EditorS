/* =====================================================================
   three-editor.js — 3Dエディター(Blender風・独立モジュール)
   ・既存のコスチューム・PRG・アニメーション・音・作曲エディターからは完全に独立した新規モジュール
     (データも画面もキー操作も共有しない。既存のJS/CSSは1文字も変更していない)
   ・Three.js(three.min.js)は、3Dエディターを初めて開いたときに読み込む。起動時は何も読み込まない
   ・CSSもこのファイルの中(#three-editor 以下だけ。ほかの画面のスタイルには触れない)
   ・開き方: メニューバーの「3D」、またはほかのエディターの切り替えボタン(PaintNav)の「3D」
   ・window.PaintThree = { open, close, phase, features, ext, nodes, render, anim, rig, io, state, add, objects, undo, redo, mode, enterEdit, exitEdit, modifierTypes, addModifier, applyModifiers, stats, meshData, enterSculpt, exitSculpt, sculpt, sculptBrushes, sculptSubdivide, sculptShade, materials, images, newMaterial, setMaterial, addSlot, assignFaces, unwrap, markSeam, uvData, editOp, editSelect, workspace, uvEditor ... }
   ・内部の座標系は Three.js / glTF と同じ Y-up(右手系)。X=赤、Y=緑、Z=青

   ■ このファイルの構成(後から直すときの目印。節の見出しで検索できます)
     1. 定数・状態           … 調整用の数値(CFG)と機能一覧(FEATURES)がここ。実装が進んだらFEATURESを更新する
     2. Three.js ローダー    … three.min.js の読み込みと失敗時の扱い
     3. 画面(DOM + CSS)    … 画面の骨組みと見た目
     4. レイアウト            … 分割バー(ドラッグ・矢印キー)・狭い画面用のタブ
     5. オブジェクト          … 作成・複製・削除・選択・選択の輪郭・元に戻す/やり直す(履歴)
     5b. ポリゴンメッシュ     … 編集用のメッシュデータ(頂点・面)と、描画用の三角形への変換、基本形の作り方
     5c. 編集の操作           … 押し出し・差し込み・ループカット・削除・溶解・結合など(メッシュ → 新しいメッシュ)
     5d. 編集モード           … 編集モードの開始/終了・頂点/辺/面の選択・表示・操作の呼び出し
     5e. モディファイア       … 非破壊の積み重ね(ミラー・配列・サブディビジョンなど)・評価・適用。コードの位置は createEntry の直前
     5f. スカルプト           … ブラシ(BRUSHES・FALLOFFS・scApply)・ストローク(sculptBegin/Move/End)・細分化・設定パネル。ブラシを足すときは BRUSHES と scApply に1項目足す
     5g. マテリアル・UVの基礎 … MAT/IMG(置き場)・THREEマテリアル・UVの投影/展開(LSCM)/パック・形が変わったときの UV 引き継ぎ(uvTransfer)・基本形の初期UV
     5h. マテリアル・UVの操作 … matSet/slotAssignFaces/uvRun/seamSet・プロパティのマテリアル欄・メニュー
     5i. UVエディター         … ワークスペース「UV編集」(UVE)。UVの表示・選択・変形・パック
     5j. 拡張API(ext)        … G0 共通基盤。PaintThree.ext の本体(イベント・履歴の拡張・種別・親子・UI/ビューポート/素材/モディファイアの拡張口・評価ステージ・保存の登録口)。コードの位置は「12. 公開API」の直前
     6. ビューポート          … WebGLレンダラー・グリッド・カメラ(回転/平行移動/ズーム/視点)・再描画
     7. 変形セッション        … 移動/回転/拡大縮小(キー操作 G/R/S とギズモ共通)
     8. ギズモ・入力          … ギズモの描画と当たり判定・マウス/ペン/タッチ/ホイール/キーボード
     9. パネル・メニュー      … ツールバー・メニュー・アウトライナー・プロパティ
    10. ヘルプ                … 操作一覧・実装状況(実際の状態を表示する)
    11. 開閉・ナビ連携        … PaintNav への登録・メニューバーのボタン・キー操作の分離
    12. 公開API

   未実装の機能は「ヘルプ → 実装状況」に正直に書く。ダミーのボタンは置かない。
   ===================================================================== */
(function (global) {
  'use strict';

  /* ============================ 1. 定数・状態 ============================ */
  const PHASE = 5; // 基準版で実装が済んでいるフェーズ(Phase 5 = マテリアル・テクスチャ・UV)。表示上の現在地は curPhase()(ext.feature で進む)
  const THREE_SRC = './three.min.js';
  const THREE_REV = 128; // 同梱を想定している Three.js のリビジョン(r128)

  // 調整用の数値。操作感を変えたいときはここだけ直す
  const CFG = {
    fov: 50, // 透視投影の画角(度)
    orbitSpeed: 0.006, // 視点回転: 1pxあたりのラジアン
    snapMove: 0.5, // スナップ: 移動の刻み(m)
    snapRotate: 15, // スナップ: 回転の刻み(度)
    snapScale: 0.1, // スナップ: 拡大縮小の刻み
    gizmoPx: 90, // ギズモの軸の長さ(画面上のpx)・マウス
    gizmoPxCoarse: 112, // 同・タッチ画面
    hitPx: 10, // ギズモをつかめる範囲(px)・マウス
    hitPxPen: 14, // 同・ペン
    hitPxTouch: 22, // 同・指
    dragPx: 6, // これ以上動いたらクリックではなくドラッグ(ボックス選択)とみなす(px)
    tapPx: 10, // 指のタップとみなす移動量の上限(px)
    tapMs: 500, // 指のタップとみなす時間の上限(ms)
    outlinePx: 2.5, // 選択の輪郭の太さ(px)
    historyMax: 100, // 元に戻せる回数
    editPx: 12, // 編集モードで頂点・辺をつかめる範囲(px)・マウス
    editPxPen: 16, // 同・ペン
    editPxTouch: 26, // 同・指
  };

  // 機能一覧。done を true にしたものだけが「実装済み」と表示される
  const FEATURES = [
    { phase: 0, name: '土台: 独立した画面・エディター切り替え・パネル配置・ビューポート初期化', done: true },
    {
      phase: 1,
      name: '3Dオブジェクト管理・基本操作(追加・選択・移動/回転/拡大縮小・複製・削除・表示/非表示・元に戻す/やり直す・アウトライナー・プロパティ・カメラ操作)',
      done: true,
      note: 'コレクションは「プロパティ → コレクション」欄で作成・割り当て・表示切替・選択・削除ができます(アウトライナーの階層表示はありません)。Alt+Dでリンク複製、空・ロック・ランダム変形も追加済み(three-extra.js)。回転したオブジェクトをグローバル軸で拡大縮小する場合の軸別の拡大率は近似です。',
    },
    {
      phase: 2,
      name: '編集モード・頂点・辺・面編集(頂点/辺/面の選択・移動/回転/拡大縮小・押し出し・差し込み・ループカット・分割・削除・溶解・結合・面の作成・複製・分離・面の反転・シェード・三角化・頂点をなめらかに)',
      done: true,
      note: '追加済み: バイセクト・凸包・辺の回転・美しく・限定溶解・不要な頂点の削除・面/辺の種類で選択。未実装: 頂点の個別押し出し(辺だけのメッシュ)・複数オブジェクトの同時編集。編集できるのは、アクティブなオブジェクト1つです。',
    },
    {
      phase: 3,
      name: 'モディファイア(非破壊の積み重ね: ミラー・配列・サブディビジョン・ソリッド化・変形[ねじり/曲げ/先細り]・スムーズ・三角化・頂点の結合 / 追加・順序・オン/オフ・設定・削除・適用)',
      done: true,
      note: '追加済み: ベベル・ブーリアン・デシメート・ディスプレイス・エッジ分割・シュリンクラップ・キャスト・ワイヤーフレーム・スクリュー・ウェーブ・ビルド・リメッシュ・ラティス・シェイプキー、ミラーの基準オブジェクト、サブディビジョンのクリース/シンプル。未実装: カーブ・マスク(頂点グループ)・マルチレゾなど。編集モード中は、モディファイアを適用していない元のメッシュを表示します。他のオブジェクトを参照するモディファイアは、相手を動かして決定したあとに結果が更新されます。',
    },
    {
      phase: 4,
      name: 'スカルプト(ブラシ: ドロー・クレイ・膨らませる・スムーズ・平ら・つまむ・クリース・グラブ / 半径・強さ・減衰・間隔・反転・前面のみ・X/Y/Z対称・筆圧 / 細分化・シェード切り替え)',
      done: true,
      note: '追加済み: マスク・ナッジ・スネークフック・レイヤー・スクレープ・フィル・手ブレ補正・ボクセルリメッシュ。未実装: フェイスセット・ダイナミックトポロジー(自動細分化)・マルチレゾ・ブラシ形状テクスチャ・ポーズ/回転などのブラシ。マスクは暗い点で表示します(面の陰影は変えません)。スカルプト中は、モディファイアを通さない元のメッシュを彫ります。形のつながりは変わりません(細かく彫るには「細分化」で頂点を増やします)。対称はオブジェクトの原点を通る面で、拡大縮小が不均一なオブジェクトでは半径が近似になります。',
    },
    {
      phase: 5,
      name: 'マテリアル・テクスチャ・UV(マテリアル/スロット/面への割り当て・ベースカラー/粗さ/メタリック/発光/不透明・画像テクスチャ(読み込み・手続き)・UV展開(スマート/立方体/円柱/球/ビュー/シーム展開)・UVエディター)',
      done: true,
      note: '未実装: ノードによるマテリアル(Phase 6)・テクスチャペイント・ベイク・複数UVマップ・UVの縫い合わせ(ステッチ)・ピン留め・マテリアルの別ファイル保存(Phase 10)。画面の陰影は簡易(レンダリングの質は Phase 7)。',
    },
    {
      phase: 5.5,
      name: '共通基盤 G0(拡張API PaintThree.ext: イベント・履歴/オブジェクトの拡張データ・種別・親子の土台・メニュー/ツールバー/ワークスペース/プロパティ欄の追加・ビューポート拡張・素材/モディファイア拡張・評価ステージ・アニメーション可能プロパティ・保存登録口)',
      done: true,
      note: 'Phase 6〜10 を別ファイルで作るための土台です(画面に見える新機能はありません)。親子関係の操作画面(Ctrl+P など)は Phase 9 で実装します。親を非表示にすると、子も見えなくなります。',
    },
    { phase: 6, name: 'ノードエディター', done: false },
    { phase: 7, name: 'カメラ・ライト・レンダリング', done: false },
    { phase: 8, name: 'タイムライン・キーフレーム', done: false },
    { phase: 9, name: 'ボーン・IK', done: false },
    { phase: 10, name: '保存・読み込み・各種形式への書き出し', done: false },
  ];

  // 追加できる形状。geo は Three.js 読み込み後に呼ぶ(T = THREE)。open は面が閉じていない形(平面)
  const KINDS = {
    cube: { label: '立方体', gen: () => defUV(GEN.cube(), 'cube') },
    sphere: { label: 'UV球', gen: () => defUV(GEN.sphere(), 'sphere') },
    cylinder: { label: '円柱', gen: () => defUV(GEN.cylinder(), 'cylinder') },
    cone: { label: '円錐', gen: () => defUV(GEN.cone(), 'cone') },
    torus: { label: 'トーラス', gen: () => defUV(GEN.torus(), 'torus') },
    plane: { label: '平面', gen: () => defUV(GEN.plane(), 'plane') },
    circle: { label: '円', gen: () => defUV(GEN.circle(), 'plane') },
    grid: { label: 'グリッド', gen: () => defUV(GEN.grid(), 'plane') },
    icosphere: { label: 'アイコスフィア', gen: () => defUV(GEN.icosphere(), 'sphere') },
    mesh: { label: 'メッシュ' }, // 編集の「分離」で生まれる形(追加メニューには出ない)
  };
  const defUV = (m, kind) => {
    m.uv = uvDefault(m, kind);
    return m;
  };
  const ADDABLE = () => Object.keys(KINDS).filter((k) => KINDS[k].gen && !KINDS[k].noMenu);

  const S = {
    open: false,
    three: 'idle', // idle | loading | ready | missing | nowebgl
    threeError: '',
    tab: 'outliner', // 狭い画面で見せるパネル: outliner | props | timeline
    tool: 'select', // select | move | rotate | scale
    frame: 'global', // global | local | normal | view | parent(ギズモ・軸固定の向き = 変形の向き)
    pivot: 'median', // ピボットポイント: median 中央値 | bbox 境界ボックスの中心 | cursor 3Dカーソル | individual 個別の原点 | active アクティブ
    snapTo: 'increment', // スナップ先(移動): increment 増分 | vertex 頂点 | edge 辺 | edgecenter 辺の中心 | face 面
    snapFrom: 'center', // スナップの基準(移動): center 選択の中心 | closest つかんだ位置にいちばん近い点
    tm: { prec: false, snap: false, plane: false, num: false }, // タッチ用の操作バーの状態(精密・きざみ・軸の平面除外・数値入力の表示)
    thud: true, // タッチ用の操作バーを出す
    infMouse: true, // 変形中にマウスを無限に動かす(ポインターロック。Blender の「カーソルが画面端で反対側に回る」と同じ使い心地。PC のマウスのみ)
    snap: false,
    wire: false,
    grid: true,
    extend: false, // 「追加選択」(タブレット用: Shift なしで複数選択)
    nav: null, // null | orbit | pan | zoom(画面内のナビ切り替え。ペン・マウスでもドラッグで視点操作)
    smode: 'v', // 編集モードの選択: v 頂点 | e 辺 | f 面
    xray: false, // 編集モードの透過表示
    prop: { on: false, r: 1, fall: 'smooth', conn: false }, // conn=true: つながった部分だけ(メッシュ上の道のりで測る)
    mirror: { x: false, y: false, z: false }, // ミラー編集(オブジェクトのローカル軸)
    cr: 40, // 円選択(C)の半径(画面のピクセル) // 比例編集(O): 半径(ワールド単位)と減衰の形
  };
  // mode は読み書きのたびに ext へ知らせるため、アクセサーにする(値は object | edit | sculpt | ext.mode で登録したもの)
  let modeVal = 'object';
  Object.defineProperty(S, 'mode', {
    enumerable: true,
    get: () => modeVal,
    set: (v) => {
      if (v === modeVal) return;
      const prev = modeVal;
      modeVal = v;
      xOnMode(prev, v);
    },
  });
  // オブジェクト置き場。選択は id の集まり、active は「いちばん最後に選んだ」もの
  const O = { list: [], map: new Map(), sel: new Set(), active: null, next: 1 };
  // スカルプト: SCULPT = スカルプト中のオブジェクト { id }、STK = いま描いているストローク(なければ null)、SC = ブラシの設定
  let SCULPT = null;
  let STK = null;
  const SC = {
    brush: 'draw', radius: 60, strength: 0.5, spacing: 0.15, falloff: 'smooth', invert: false, front: true,
    sym: [false, false, false], pressStr: true, pressSize: false, finger: false, fold: false, stab: 0, vox: 64,
  };
  // 視点(ターンテーブル方式)。位置 = t + dist * (cos(pitch)sin(yaw), sin(pitch), cos(pitch)cos(yaw))
  const VW = { t: [0, 0, 0], dist: 11.7, yaw: 0.72, pitch: 0.43, ortho: false, userOrtho: false };
  let root = null; // 画面全体
  const V = {
    canvas: null, ov: null, ctx: null, view: null, status: null, info: null, hud: null,
    r: null, scene: null, cam: null, camP: null, camO: null, raf: 0, ro: null,
    grid: null, omat: {}, uRes: null, ray: null, sun: null, hemi: null,
    w: 1, h: 1, dpr: 1, mx: NaN, my: NaN, cx: 0, cy: 0, hover: null, box: null, ring: null, ptype: 'mouse', rt: null, buf: null, dmat: null,
  };

  const q = (s) => root.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fmt = (v) => String(+(+v).toFixed(4));
  const ready = () => S.three === 'ready';
  const isCoarse = () => !!(global.matchMedia && global.matchMedia('(pointer:coarse)').matches);

  /* ============================ 2. Three.js ローダー ============================ */
  let threePromise = null;
  function loadThree() {
    if (global.THREE && global.THREE.WebGLRenderer) return Promise.resolve(global.THREE);
    if (threePromise) return threePromise;
    threePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = THREE_SRC;
      s.async = true;
      s.onload = () =>
        global.THREE && global.THREE.WebGLRenderer
          ? resolve(global.THREE)
          : reject(Error('three.min.js を読み込みましたが、Three.js として認識できませんでした'));
      s.onerror = () => reject(Error('three.min.js が見つかりません(index.html と同じ場所に置いてください)'));
      document.head.append(s);
    }).catch((e) => {
      threePromise = null; // 置き直したあとの「再読み込み」でやり直せるようにする
      throw e;
    });
    return threePromise;
  }

  /* ============================ 3. 画面(DOM + CSS) ============================ */
  const CSS = `
#three-editor{--te-bg:#282828;--te-pn:#303030;--te-hd:#3a3a3a;--te-bd:#1a1a1a;--te-tx:#d4d4d4;--te-dim:#8c8c8c;--te-ac:#855cd6;
  position:fixed;inset:0;z-index:76;display:flex;flex-direction:column;background:var(--te-bg);color:var(--te-tx);
  font:13px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;outline:none;-webkit-user-select:none;user-select:none;
  padding-bottom:env(safe-area-inset-bottom)}
#three-editor[hidden]{display:none}
#three-editor *{box-sizing:border-box}
#three-editor button{font-family:inherit}
/* 上部の紫の帯(ほかのエディターと同じ見た目) */
#three-editor .te-header{display:flex;align-items:center;flex-wrap:wrap;gap:2px 4px;padding:2px 6px;padding-top:max(2px,env(safe-area-inset-top));min-height:46px;background:#855cd6;color:#fff;flex:none}
#three-editor .te-header h1{display:block;margin:0 8px 0 6px;font-size:15px;font-weight:700;white-space:nowrap;color:#fff}
#three-editor .te-header .pe-nav{display:inline-flex;flex-wrap:wrap;gap:2px;margin-left:2px;padding-left:8px;border-left:1px dashed #ffffff73}
#three-editor .te-header .pe-nav-b{display:inline-flex;flex-direction:row;align-items:center;justify-content:center;gap:5px;min-height:40px;min-width:0;padding:0 12px;border:0;border-radius:6px;background:transparent;color:#fff;font:600 14px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;cursor:pointer;white-space:nowrap}
#three-editor .te-header .pe-nav-b svg{display:inline-block;width:18px;height:18px}
#three-editor .te-header .pe-nav-b:hover:not(.on){background:#ffffff2e}
#three-editor .te-header .pe-nav-b.on{background:#ffffff4d;cursor:default}
/* メニュー行(ワークスペース + メニュー) */
#three-editor .te-menubar{display:flex;align-items:stretch;gap:2px;flex:none;min-height:36px;padding:0 6px;background:var(--te-hd);border-bottom:1px solid var(--te-bd);overflow-x:auto}
#three-editor .te-menubar button{min-height:36px;padding:0 12px;border:0;border-radius:0;background:transparent;color:var(--te-tx);font:inherit;cursor:pointer;white-space:nowrap}
#three-editor .te-menubar button:hover,#three-editor .te-menubar button.open{background:#ffffff1a}
#three-editor .te-menubar .te-ws{border-bottom:2px solid var(--te-ac);color:#fff;font-weight:600;cursor:default}
#three-editor .te-menubar .te-ws:hover{background:transparent}
#three-editor .te-menubar .te-sp{flex:1}
#three-editor .te-menubar .te-sep{width:1px;margin:6px 6px;background:#ffffff26;flex:none}
/* 本体: 左ツールバー | ビューポート | 分割バー | 右(アウトライナー・プロパティ) と 下(タイムライン) */
#three-editor .te-body{--rw:280px;--th:150px;flex:1;min-height:0;display:grid;
  grid-template-columns:48px minmax(0,1fr) 6px var(--rw);grid-template-rows:minmax(0,1fr) 6px var(--th);
  grid-template-areas:"tools view vs right" "tools hs vs right" "tools tl vs right"}
@media (min-width:821px){
#three-editor.te-hideT:is(:not([data-ws]),[data-ws="layout"]) .te-body{grid-template-columns:0 minmax(0,1fr) 6px var(--rw)}
#three-editor.te-hideT .te-tools{visibility:hidden;overflow:hidden;border:0;padding:0}
#three-editor.te-hideN:is(:not([data-ws]),[data-ws="layout"]) .te-body{grid-template-columns:48px minmax(0,1fr) 0 0}
#three-editor.te-hideN.te-hideT:is(:not([data-ws]),[data-ws="layout"]) .te-body{grid-template-columns:0 minmax(0,1fr) 0 0}
#three-editor.te-hideN:is(:not([data-ws]),[data-ws="layout"]) .te-right,#three-editor.te-hideN:is(:not([data-ws]),[data-ws="layout"]) .te-vs{display:none}
}
#three-editor .te-dock{display:contents}
#three-editor .te-tabs{display:none}
#three-editor .te-tools{grid-area:tools;background:var(--te-pn);border-right:1px solid var(--te-bd);overflow:auto;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 0}
#three-editor .te-tb{flex:none;width:40px;height:40px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--te-tx);display:flex;align-items:center;justify-content:center;cursor:pointer}
#three-editor .te-tb svg,#three-editor .te-nb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
#three-editor .te-tb:hover:not(:disabled){background:#ffffff1a}
#three-editor .te-tb[aria-pressed="true"]{background:var(--te-ac);color:#fff}
#three-editor .te-tb:disabled{opacity:.35;cursor:default}
#three-editor .te-tsep{flex:none;width:28px;height:1px;margin:4px 0;background:#ffffff26}
#three-editor .te-view{grid-area:view;position:relative;min-width:0;min-height:0;background:#3d3d3d;overflow:hidden;touch-action:none}
#three-editor .te-view canvas{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none}
/* タッチ用の操作バー(変形中の 確定・取消・軸・数値入力、と 移動・回転・拡大縮小・範囲選択 のはじめるボタン) */
#three-editor .te-thud{position:absolute;left:50%;transform:translateX(-50%);bottom:12px;z-index:30;display:none;flex-direction:column;gap:6px;align-items:center;max-width:calc(100% - 16px);pointer-events:none}
#three-editor .te-thud.on{display:flex}
#three-editor .te-thud .tr{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;pointer-events:auto;background:rgba(30,30,34,.94);border:1px solid #555;border-radius:12px;padding:6px;box-shadow:0 4px 16px rgba(0,0,0,.5)}
#three-editor .te-thud .ti{white-space:pre-line;font:600 13px/1.35 system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.7);padding:5px 12px;border-radius:8px;pointer-events:none;max-width:100%;text-align:center}
#three-editor .te-thud button{min-width:46px;min-height:46px;padding:0 12px;border-radius:9px;border:1px solid #555;background:#3d3d44;color:#fff;font:600 14px/1 system-ui,sans-serif;touch-action:manipulation;-webkit-user-select:none;user-select:none}
#three-editor .te-thud button.on{background:var(--te-ac);border-color:#b79af0}
#three-editor .te-thud button.ok{background:#2f8f4e;border-color:#5fd283}
#three-editor .te-thud button.ng{background:#b0392e;border-color:#ef8a80}
#three-editor .te-thud button:disabled{opacity:.4}

#three-editor .te-view canvas.te-ov2d{pointer-events:none}
#three-editor .te-status{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;color:#ddd;font-size:14px;line-height:1.7;pointer-events:none}
#three-editor .te-status[hidden]{display:none}
#three-editor .te-status.err{color:#ff9aa8}
#three-editor .te-status button{pointer-events:auto;min-height:40px;padding:0 16px;border:1px solid #ffffff59;border-radius:6px;background:#ffffff1a;color:#fff;font-weight:600;font-size:13px;cursor:pointer}
#three-editor .te-vtop{position:absolute;left:8px;top:6px;right:60px;display:flex;flex-direction:column;gap:5px;pointer-events:none}
#three-editor .te-hud{color:#ffffffc0;font-size:12px;line-height:1.4;text-shadow:0 1px 2px #000a}
#three-editor .te-pills{display:flex;flex-wrap:wrap;gap:4px}
#three-editor .te-pill{pointer-events:auto;min-height:30px;padding:0 11px;border:1px solid #ffffff33;border-radius:15px;background:#282828c0;color:#ddd;font-weight:600;font-size:12px;cursor:pointer;white-space:nowrap}
#three-editor .te-pill:hover:not(:disabled){background:#454545d0}
#three-editor .te-pill[aria-pressed="true"]{background:var(--te-ac);border-color:var(--te-ac);color:#fff}
#three-editor .te-nav{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px;max-height:calc(100% - 16px);overflow:auto;scrollbar-width:none}
#three-editor .te-nb{flex:none;width:40px;height:40px;padding:0;border:1px solid #ffffff33;border-radius:8px;background:#282828c0;color:#ddd;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;cursor:pointer}
#three-editor .te-nb:hover:not(:disabled){background:#454545d0}
#three-editor .te-nb[aria-pressed="true"]{background:var(--te-ac);border-color:var(--te-ac);color:#fff}
#three-editor .te-nb:disabled,#three-editor .te-pill:disabled{opacity:.4;cursor:default}
#three-editor .te-info{position:absolute;left:8px;bottom:8px;max-width:calc(100% - 16px);padding:5px 9px;border-radius:5px;background:#000b;color:#fff;font:12px/1.5 ui-monospace,Menlo,Consolas,monospace;pointer-events:none;white-space:pre-wrap}
#three-editor .te-info[hidden]{display:none}
#three-editor .te-split{background:var(--te-bd);touch-action:none;position:relative}
#three-editor .te-split::after{content:"";position:absolute;inset:-6px}
#three-editor .te-split:hover,#three-editor .te-split:focus-visible,#three-editor .te-split.drag{background:var(--te-ac);outline:none}
#three-editor .te-vs{grid-area:vs;cursor:col-resize}
#three-editor .te-hs{grid-area:hs;cursor:row-resize}
#three-editor .te-right{grid-area:right;display:flex;flex-direction:column;min-width:0;min-height:0;background:var(--te-pn)}
#three-editor .te-timeline{grid-area:tl;min-width:0;min-height:0;background:var(--te-pn);display:flex;flex-direction:column}
#three-editor .te-panel{display:flex;flex-direction:column;min-height:0;min-width:0;flex:1}
#three-editor .te-right .te-panel+.te-panel{border-top:1px solid var(--te-bd)}
#three-editor .te-ph{flex:none;display:flex;align-items:center;min-height:28px;padding:0 10px;background:var(--te-hd);color:#e8e8e8;font-weight:600;font-size:12px}
#three-editor .te-pb{flex:1;min-height:0;overflow:auto;padding:12px}
#three-editor .te-ol{padding:4px 0}
#three-editor .te-empty{margin:0;color:var(--te-dim);font-size:12px;line-height:1.7}
/* アウトライナー */
#three-editor .te-row{display:flex;align-items:center;gap:4px;min-height:34px;padding:0 8px 0 4px;cursor:pointer;border-left:3px solid transparent}
#three-editor .te-row:hover{background:#ffffff12}
#three-editor .te-row.sel{background:#4a3a78;border-left-color:#a98be8}
#three-editor .te-row.act{background:#6a4fb0;border-left-color:#ffa631;color:#fff}
#three-editor .te-row.hid .te-nm{opacity:.45;font-style:italic}
#three-editor .te-row .te-nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .te-row .te-ki{flex:none;width:16px;height:16px;fill:none;stroke:#b9b9b9;stroke-width:1.6;stroke-linejoin:round}
#three-editor .te-row .te-eye{flex:none;width:32px;height:32px;padding:0;border:0;border-radius:4px;background:transparent;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer}
#three-editor .te-row .te-eye:hover{background:#ffffff1f}
#three-editor .te-row .te-eye svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
#three-editor .te-row input{flex:1;min-width:0;min-height:28px;padding:0 6px;border:1px solid var(--te-ac);border-radius:4px;background:#1f1f1f;color:#fff;font:inherit;-webkit-user-select:text;user-select:text}
/* プロパティ */
#three-editor .te-sec+.te-sec{margin-top:12px}
#three-editor .te-row .te-mi{stroke:#9fd0ff}
#three-editor .te-mod{margin-bottom:6px;border:1px solid #1a1a1a;border-radius:6px;background:#383838}
#three-editor .te-mod.off .te-mn{opacity:.5;text-decoration:line-through}
#three-editor .te-mh{display:flex;align-items:center;gap:2px;padding:2px 4px;background:#424242;border-radius:6px 6px 0 0}
#three-editor .te-mn{flex:1;min-width:0;padding:0 4px;font-weight:600;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#three-editor .te-mbtn{flex:none;min-width:32px;min-height:32px;padding:0 6px;border:0;border-radius:4px;background:transparent;color:var(--te-tx);font-size:13px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
#three-editor .te-mbtn:hover:not(:disabled){background:#ffffff1f}
#three-editor .te-mbtn:disabled{opacity:.3;cursor:default}
#three-editor .te-mbtn svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
#three-editor .te-madd{display:block;width:100%;margin-top:6px;border:1px solid #ffffff33;background:#ffffff0d}
#three-editor .te-mb{padding:8px 8px 4px}
#three-editor .te-f1{display:grid;grid-template-columns:96px minmax(0,1fr);gap:4px;align-items:center;margin-bottom:4px}
#three-editor .te-f1>span,#three-editor .te-mods .te-fr>span,#three-editor .te-ax{color:var(--te-dim);font-size:12px}
#three-editor .te-mods .te-fr{grid-template-columns:96px repeat(3,minmax(0,1fr))}
#three-editor .te-ax{min-width:92px}
#three-editor .te-mods .te-nr{flex-wrap:wrap;gap:4px 12px}
#three-editor .te-mods .te-nr label{display:inline-flex;align-items:center;gap:4px}
#three-editor .te-mods select{width:100%;min-width:0;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit}
#three-editor .te-mods [data-mw]{margin-top:6px;color:#ffcf6b;white-space:pre-wrap}
#three-editor .te-sh{margin:0 0 6px;color:#e8e8e8;font-weight:600;font-size:12px}
#three-editor .te-fr{display:grid;grid-template-columns:54px repeat(3,minmax(0,1fr));gap:4px;align-items:center;margin-bottom:4px}
#three-editor .te-fr>span{color:var(--te-dim);font-size:12px}
#three-editor .te-pb input[type=text],#three-editor .te-pb input[type=number]{width:100%;min-width:0;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .te-pb input:focus{outline:none;border-color:var(--te-ac)}
#three-editor .te-nr{display:flex;align-items:center;gap:8px;min-height:32px}
#three-editor .te-nr input[type=checkbox]{width:18px;height:18px;margin:0}
#three-editor .te-kv{display:grid;grid-template-columns:70px 1fr;gap:2px 6px;font-size:12px;color:var(--te-dim)}
#three-editor .te-kv b{color:var(--te-tx);font-weight:500}
/* メニュー */
#three-editor .te-menu{position:absolute;z-index:8;min-width:210px;max-height:calc(100% - 16px);overflow:auto;padding:4px 0;border:1px solid #111;border-radius:6px;background:#2f2f2f;box-shadow:0 8px 28px #000a}
#three-editor .te-menu button{display:flex;align-items:center;gap:6px;width:100%;min-height:36px;padding:0 12px 0 6px;border:0;background:transparent;color:var(--te-tx);font-size:13px;text-align:left;cursor:pointer}
#three-editor .te-menu button:hover:not(:disabled){background:var(--te-ac);color:#fff}
#three-editor .te-menu button:disabled{opacity:.4;cursor:default}
#three-editor .te-menu .te-mc{flex:none;width:18px;text-align:center;color:#a98be8}
#three-editor .te-menu .te-ml{flex:1;white-space:nowrap}
#three-editor .te-menu kbd{margin-left:16px;color:var(--te-dim);font:11px system-ui,sans-serif}
#three-editor .te-menu button:hover:not(:disabled) kbd,#three-editor .te-menu button:hover:not(:disabled) .te-mc{color:#fff}
#three-editor .te-menu .te-msep{height:1px;margin:4px 0;background:#ffffff1f}
/* 狭い画面(タブレット縦・スマホ): 右とタイムラインを下の1か所にまとめ、タブで切り替える */
@media (max-width:820px){
  #three-editor .te-rp{right:56px;max-width:calc(100% - 70px)}
  #three-editor .te-body{grid-template-columns:44px minmax(0,1fr);grid-template-rows:minmax(0,1fr) 6px var(--th);grid-template-areas:"tools view" "tools hs" "tools dock"}
  #three-editor .te-vs{display:none}
  #three-editor .te-dock{display:flex;flex-direction:column;grid-area:dock;min-height:0;background:var(--te-pn)}
  #three-editor .te-tabs{display:flex;flex:none;background:var(--te-hd);border-bottom:1px solid var(--te-bd)}
  #three-editor .te-tabs button{flex:1;min-height:40px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--te-dim);font-weight:600;font-size:13px;cursor:pointer}
  #three-editor .te-tabs button[aria-selected="true"]{color:#fff;border-bottom-color:var(--te-ac)}
  #three-editor .te-right,#three-editor .te-timeline{grid-area:auto;flex:1}
  #three-editor[data-tab="timeline"] .te-right{display:none}
  #three-editor:not([data-tab="timeline"]) .te-timeline{display:none}
  #three-editor[data-tab="outliner"] .te-props{display:none}
  #three-editor[data-tab="props"] .te-outliner{display:none}
  #three-editor .te-header h1{display:none}
  #three-editor .te-header .pe-nav-b svg{display:none}
  #three-editor .te-tb{width:38px;height:38px}
}
/* スカルプトのブラシ設定パネル(ビューポートの左下) */
#three-editor .te-scp{position:absolute;left:8px;bottom:8px;z-index:3;width:272px;max-width:calc(100% - 78px);max-height:calc(100% - 120px);overflow:auto;padding:6px 10px 8px;border:1px solid #ffffff33;border-radius:8px;background:#282828e6;color:#ddd}
#three-editor .te-scp[hidden],#three-editor .te-spb[hidden]{display:none}
#three-editor .te-scp .te-rph button{width:30px;height:30px}
#three-editor .te-spg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:3px;margin-bottom:4px}
#three-editor .te-spt{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}
#three-editor .te-spk{min-height:30px;padding:0 6px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;font-weight:600;cursor:pointer}
#three-editor .te-spg .te-spk{font-size:11px;padding:0 2px}
#three-editor .te-spk:hover:not(:disabled){background:#ffffff24}
#three-editor .te-spk[aria-pressed="true"]{background:var(--te-ac);border-color:var(--te-ac);color:#fff}
#three-editor .te-spr{display:grid;grid-template-columns:62px minmax(0,1fr) 40px;align-items:center;gap:6px;min-height:28px;font-size:12px}
#three-editor .te-spr input[type=range]{width:100%;min-width:0;height:24px;accent-color:#a98be8}
#three-editor .te-spr select{grid-column:2/4;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit}
#three-editor .te-spr output{font-size:11px;color:var(--te-dim);text-align:right}
#three-editor .te-scp .te-empty{margin-top:4px;font-size:11px}
@media (max-width:820px){#three-editor .te-scp{width:250px;max-height:calc(100% - 150px)}}
/* 編集モード専用のボタンは、編集モードのときだけ出す */
#three-editor:not([data-mode="edit"]) [data-eo]{display:none}
#three-editor .te-rp{position:absolute;right:62px;bottom:8px;z-index:3;min-width:190px;max-width:calc(100% - 78px);padding:6px 10px 8px;border:1px solid #ffffff33;border-radius:8px;background:#282828e6;color:#ddd}
#three-editor .te-rp[hidden]{display:none}
#three-editor .te-rph{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;font-size:12px;color:#fff}
#three-editor .te-rph button{width:30px;height:30px;border:0;border-radius:6px;background:transparent;color:#ddd;font-size:18px;cursor:pointer}
#three-editor .te-rph button:hover{background:#ffffff1f}
#three-editor .te-rpr{display:grid;grid-template-columns:minmax(0,1fr) 84px;align-items:center;gap:8px;min-height:34px;font-size:12px}
#three-editor .te-rpr input[type=number]{width:100%;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .te-rpr input[type=checkbox]{width:20px;height:20px;margin:0}
#three-editor .te-rpr input:focus{outline:none;border-color:var(--te-ac)}
/* ダイアログ(実装状況・操作一覧) */
#three-editor .te-ov{position:absolute;inset:0;z-index:9;display:flex;align-items:center;justify-content:center;padding:12px;background:#0009}
#three-editor .te-dlg{width:min(720px,100%);max-height:100%;display:flex;flex-direction:column;border-radius:10px;background:#363636;color:var(--te-tx);box-shadow:0 10px 40px #000a;-webkit-user-select:text;user-select:text}
#three-editor .te-dlg h2{margin:0;padding:14px 18px 8px;font-size:16px;color:#fff}
#three-editor .te-dlg h3{margin:14px 0 4px;font-size:13px;color:#fff}
#three-editor .te-dlg .te-db{padding:4px 18px 8px;overflow:auto;line-height:1.7}
#three-editor .te-dlg table{width:100%;border-collapse:collapse;font-size:13px}
#three-editor .te-dlg td,#three-editor .te-dlg th{padding:6px 8px;border-bottom:1px solid #ffffff1a;text-align:left;vertical-align:top}
#three-editor .te-dlg td:first-child{white-space:nowrap;color:#cfc3f0}
#three-editor .te-dlg .ok{color:#8fe3a0;white-space:nowrap}
#three-editor .te-dlg .no{color:#a0a0a0;white-space:nowrap}
#three-editor .te-dlg .te-da{display:flex;justify-content:flex-end;padding:10px 18px 14px}
#three-editor .te-dlg .te-da button{min-height:40px;padding:0 20px;border:0;border-radius:6px;background:var(--te-ac);color:#fff;font-weight:600;font-size:14px;cursor:pointer}
/* ワークスペース切り替え・マテリアル欄・UVエディター */
#three-editor .te-menubar .te-ws[aria-selected="false"]{border-bottom-color:transparent;color:var(--te-dim);font-weight:400;cursor:pointer}
#three-editor .te-menubar .te-ws[aria-selected="false"]:hover{background:#ffffff1a;color:#fff}
#three-editor .te-uv{grid-area:uv;display:none;flex-direction:column;min-width:0;min-height:0;background:#2b2b2b;border-right:1px solid var(--te-bd);overflow:hidden}
#three-editor[data-ws="uv"] .te-uv{display:flex}
#three-editor[data-ws="uv"] .te-body{grid-template-columns:48px minmax(0,1fr) minmax(0,1fr) 6px var(--rw);grid-template-areas:"tools uv view vs right" "tools hs hs vs right" "tools tl tl vs right"}
@media (max-width:820px){#three-editor[data-ws="uv"] .te-body{grid-template-columns:44px minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr) 6px var(--th);grid-template-areas:"tools uv" "tools view" "tools hs" "tools dock"}}
#three-editor .te-uvt{display:flex;flex-wrap:wrap;align-items:center;gap:4px;padding:4px 6px;border-bottom:1px solid var(--te-bd);background:var(--te-pn);flex:none}
#three-editor .te-uvt[hidden]{display:none}
#three-editor .te-uvt label{display:flex;align-items:center;gap:4px;font-size:12px;color:var(--te-dim)}
#three-editor .te-uvt input[type=number]{width:62px;min-height:32px;padding:0 4px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .te-uvsel{min-height:32px;max-width:180px;padding:0 4px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit}
#three-editor .te-uvs{width:1px;height:22px;margin:0 2px;background:#ffffff26}
#three-editor .te-uvc{position:relative;flex:1;min-height:0;min-width:0;touch-action:none}
#three-editor .te-uvcv{position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none;outline:none}
#three-editor .te-uvmsg{position:absolute;left:0;right:0;top:10px;text-align:center;font-size:12px;color:#ddd;pointer-events:none;padding:0 12px}
#three-editor .te-uvmsg[hidden]{display:none}
#three-editor .te-uvt .te-spk:disabled{opacity:.4;cursor:default}
#three-editor .te-slots{display:flex;flex-direction:column;gap:3px;margin-bottom:6px}
#three-editor .te-slot{display:flex;flex-direction:row;justify-content:flex-start;width:100%;align-items:center;gap:8px;min-height:34px;padding:0 8px;border:1px solid #ffffff2e;border-radius:6px;background:#ffffff0d;color:var(--te-tx);font-size:12px;text-align:left;cursor:pointer}
#three-editor .te-slot[aria-pressed="true"]{border-color:var(--te-ac);background:#855cd633}
#three-editor .te-sw{flex:none;width:16px;height:16px;border-radius:3px;border:1px solid #ffffff55}
#three-editor .te-btnrow{display:flex;flex-wrap:wrap;gap:4px;margin:4px 0}
#three-editor .te-btnrow[hidden]{display:none}
#three-editor .te-mat select,#three-editor .te-mat input[type=text]{width:100%;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .te-mat input[type=number]{width:100%;min-height:32px;padding:0 6px;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f;color:var(--te-tx);font:inherit;-webkit-user-select:text;user-select:text}
#three-editor .te-mat input[type=color]{width:100%;height:32px;padding:0;border:1px solid #4a4a4a;border-radius:4px;background:#1f1f1f}
#three-editor .te-mat input[type=range]{width:100%;min-width:0;height:28px;accent-color:#a98be8}
#three-editor .te-fold{flex:none;width:22px;height:30px;padding:0;border:0;background:transparent;color:var(--te-dim);font-size:12px;cursor:pointer}
#three-editor .te-fold:hover{color:#fff}
#three-editor .te-bdg{flex:none;display:inline-flex;align-items:center;margin-left:4px;color:var(--te-dim);font-size:11px}
#three-editor .te-xt{font-size:11px;font-weight:700}
#three-editor .te-xsec{border-top:1px solid var(--te-bd)}
#three-editor .te-xp{min-width:0;min-height:0;flex-direction:column;background:var(--te-pn);overflow:hidden}
#three-editor .te-dlg .te-da button.sec{background:#4a4a4a}
`;

  function injectCSS() {
    if (document.getElementById('three-editor-css')) return;
    const st = document.createElement('style');
    st.id = 'three-editor-css';
    st.textContent = CSS;
    document.head.append(st);
  }

  // アイコン(24x24 の線画)
  const ICONS = {
    select: '<rect x="4" y="4" width="16" height="16" stroke-dasharray="3 2.5"/><path d="M11 11l7 3-3 1.5-1.5 3z"/>',
    move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    rotate: '<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v4.5h-4.5"/>',
    scale: '<rect x="4" y="10" width="10" height="10"/><path d="M14 10l6-6M15 4h5v5"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    undo: '<path d="M9 6L4 11l5 5"/><path d="M4 11h10a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 6l5 5-5 5"/><path d="M20 11H10a5 5 0 0 0 0 10h3"/>',
    extend: '<rect x="4" y="4" width="16" height="16" stroke-dasharray="3 2.5"/><path d="M12 8v8M8 12h8"/>',
    orbit: '<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="8" ry="3.2"/><path d="M12 4v16"/>',
    pan: '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
    zoom: '<circle cx="11" cy="11" r="6"/><path d="M16 16l5 5M8.5 11h5M11 8.5v5"/>',
    focus: '<circle cx="12" cy="12" r="3"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/>',
    all: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
    views: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    mode: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/><circle cx="12" cy="12" r="1.6"/>',
    sv: '<path d="M5 18L12 5l7 13z"/><circle cx="12" cy="5" r="1.8" fill="currentColor"/><circle cx="5" cy="18" r="1.8" fill="currentColor"/><circle cx="19" cy="18" r="1.8" fill="currentColor"/>',
    se: '<path d="M5 18L12 5l7 13z" stroke-opacity=".45"/><path d="M5 18h14" stroke-width="3"/>',
    sf: '<path d="M5 18L12 5l7 13z" fill="currentColor" fill-opacity=".45"/>',
    circle: '<circle cx="12" cy="12" r="8" stroke-dasharray="3 2.5"/><circle cx="12" cy="12" r="1.5"/>',
    knife: '<path d="M5 20L19 6"/><path d="M13 5l6 6"/><path d="M4 21l2-5 3 3z"/>',
    mirror: '<path d="M12 3v18" stroke-dasharray="3 2"/><path d="M9 7L4 12l5 5zM15 7l5 5-5 5z"/>',
    bevel: '<path d="M4 20V9l5-5h11v16z"/><path d="M9 4v5H4"/>',
    bridge: '<ellipse cx="12" cy="6" rx="6" ry="2.5"/><ellipse cx="12" cy="18" rx="6" ry="2.5"/><path d="M6 6v12M18 6v12"/>',
    connect: '<rect x="4" y="4" width="16" height="16"/><path d="M4 4l16 16"/>',
    prop: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6" stroke-dasharray="2.5 2"/><circle cx="12" cy="12" r="9.5" stroke-dasharray="2.5 2" stroke-opacity=".6"/>',
    xray: '<rect x="4" y="6" width="16" height="12" stroke-dasharray="3 2.5"/><path d="M4 6l16 12M20 6L4 18" stroke-opacity=".6"/>',
    extrude: '<rect x="5" y="12" width="14" height="8"/><path d="M12 11V3M8.5 6.5L12 3l3.5 3.5"/>',
    inset: '<rect x="3.5" y="3.5" width="17" height="17"/><rect x="8" y="8" width="8" height="8"/>',
    loopcut: '<rect x="4" y="5" width="16" height="14"/><path d="M12 5v14M4 12h16" stroke-opacity=".5"/><path d="M8 5v14" stroke="#ffe066"/>',
    eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.2A9.6 9.6 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.5 7.6A17 17 0 0 0 2 12s4 7 10 7c1.6 0 3-.4 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    mods: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    sculpt: '<path d="M20.5 3.5a2.1 2.1 0 0 0-3 0L9 12l3 3 8.5-8.5a2.1 2.1 0 0 0 0-3z"/><path d="M9 12c-2.5 0-4 1.5-4 4 0 1.5-.8 2.5-2 3.5 3.5 1 8-.5 9-4.5"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[n]}</svg>`;

  // ツールバーの並び: [種類, id, ラベル]
  const TOOLBAR = [
    ['tool', 'select', '選択(ドラッグでボックス選択)'],
    ['tool', 'circle', '円選択(C): なぞった円の中を選びます。Shift・Ctrl で解除、ホイールで円の大きさ、Esc・右クリックで終了'],
    ['tool', 'move', '移動(ギズモ)'],
    ['tool', 'rotate', '回転(ギズモ)'],
    ['tool', 'scale', '拡大縮小(ギズモ)'],
    null,
    ['act', 'mode', '編集モード ⇔ オブジェクトモード(Tab)'],
    ['act', 'sculpt', 'スカルプトモード ⇔ オブジェクトモード(Shift+Tab): アクティブなオブジェクトをブラシで彫ります'],
    ['sm', 'v', '頂点選択(1)', 1],
    ['sm', 'e', '辺選択(2)', 1],
    ['sm', 'f', '面選択(3)', 1],
    ['tog', 'xray', '透過表示(Alt+Z): オンの間は、奥の頂点・辺・面も選べます', 1],
    null,
    ['op', 'extrude', '押し出し(E)', 1],
    ['op', 'inset', '差し込み(I)', 1],
    ['tool', 'loopcut', 'ループカット(Ctrl+R): 四角形の面をクリック(タップ)で、辺ループを追加', 1],
    ['tool', 'knife', 'ナイフ(K): クリックで切る点を順に打って、Enter で確定(辺・頂点に吸着)。ドラッグすると直線で切ります', 1],
    ['op', 'bevel', 'ベベル(Ctrl+B): 選んだ辺を面取りします。調整パネルで幅と分割数を変えられます', 1],
    ['op', 'bridge', 'ブリッジ: 選んだ2本の辺ループ(辺の列)のあいだに面を張ります', 1],
    ['op', 'connect', '頂点を接続(J): 同じ面の上で選んだ頂点を辺で結びます', 1],
    ['tog', 'mirror', 'ミラー編集(X軸): オンの間は、選んだ頂点と、X軸について鏡の位置にある頂点をいっしょに動かします(Y・Zはメッシュメニュー)', 1],
    ['tog', 'prop', '比例編集(O): オンの間は、移動・回転・拡大縮小が、まわりの頂点にもなだらかに及びます', 1],
    null,
    ['act', 'add', '追加(Shift+A)'],
    ['act', 'dup', '複製(Shift+D)'],
    ['act', 'del', '削除(X)'],
    null,
    ['act', 'undo', '元に戻す(Ctrl+Z)'],
    ['act', 'redo', 'やり直す(Ctrl+Shift+Z)'],
    null,
    ['tog', 'extend', '追加選択: オンの間は、タップ・ボックス選択・アウトライナーが「追加/解除」になります(Shiftなしで複数選択できます)'],
  ];

  function build() {
    if (root) return;
    injectCSS();
    root = document.createElement('section');
    root.id = 'three-editor';
    root.hidden = true;
    root.tabIndex = -1;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '3Dエディター');
    root.dataset.tab = S.tab;
    const tools = TOOLBAR.map((t) =>
      t
        ? `<button type="button" class="te-tb" data-${t[0]}="${t[1]}" aria-label="${esc(t[2])}" title="${esc(t[2])}" ${t[0] === 'act' || t[0] === 'op' ? '' : 'aria-pressed="false"'}${t[3] ? ' data-eo' : ''}>${svg(t[0] === 'sm' ? 's' + t[1] : t[1])}</button>`
        : '<div class="te-tsep"></div>',
    ).join('');
    const nb = (a, ic, label, extra) =>
      `<button type="button" class="te-nb" ${a} aria-label="${esc(label)}" title="${esc(label)}" ${extra || ''}>${ic}</button>`;
    root.innerHTML = `
      <header class="te-header"><h1>3Dエディター</h1></header>
      <div class="te-menubar" role="menubar" aria-label="3Dエディターのメニュー">
        <button type="button" class="te-ws" role="tab" data-ws="layout" aria-selected="true" title="ワークスペース: レイアウト(3Dビューポート中心)">レイアウト</button>
        <button type="button" class="te-ws" role="tab" data-ws="uv" aria-selected="false" title="ワークスペース: UV編集(左にUV、右に3Dビューポート。編集モードに入ります)">UV編集</button>
        <span class="te-sep"></span>
        <button type="button" data-menu="edit" aria-haspopup="menu">編集</button>
        <button type="button" data-menu="object" aria-haspopup="menu">オブジェクト</button>
        <button type="button" data-menu="add" aria-haspopup="menu">追加</button>
        <button type="button" data-menu="mod" aria-haspopup="menu">モディファイア</button>
        <button type="button" data-menu="sculpt" aria-haspopup="menu">スカルプト</button>
        <button type="button" data-menu="material" aria-haspopup="menu">マテリアル</button>
        <button type="button" data-menu="uv" aria-haspopup="menu">UV</button>
        <button type="button" data-menu="select" aria-haspopup="menu">選択</button>
        <button type="button" data-menu="mesh" aria-haspopup="menu">メッシュ</button>
        <button type="button" data-menu="view" aria-haspopup="menu">表示</button>
        <button type="button" data-menu="help" aria-haspopup="menu">ヘルプ</button>
        <span class="te-sp"></span>
      </div>
      <div class="te-body">
        <aside class="te-tools" aria-label="ツールバー">${tools}</aside>
        <section class="te-uv" aria-label="UVエディター"></section>
        <main class="te-view" aria-label="3Dビューポート">
          <canvas class="te-gl"></canvas>
          <canvas class="te-ov2d"></canvas>
          <div class="te-vtop">
            <div class="te-hud"></div>
            <div class="te-pills">
              <button type="button" class="te-pill" data-pill="frame" title="変形の向き(ギズモ・軸固定): グローバル / ローカル / 法線 / ビュー / 親。キー: ,">座標系: グローバル</button>
              <button type="button" class="te-pill" data-pill="pivot" title="ピボットポイント(回転・拡大縮小の中心): 中央値 / 境界ボックスの中心 / 3Dカーソル / 個別の原点 / アクティブ。キー: .">ピボット: 中央値</button>
              <button type="button" class="te-pill" data-pill="snapto" title="移動のスナップ先: 増分 / 頂点 / 辺 / 辺の中心 / 面。スナップがオンのときに効きます(ドラッグ中にCtrlで反転)">スナップ先: 増分</button>
              <button type="button" class="te-pill" data-pill="snap" aria-pressed="false" title="スナップ(移動0.5m・回転15°・拡大縮小0.1刻み)。ドラッグ中にCtrlで反転">スナップ</button>
              <button type="button" class="te-pill" data-pill="wire" aria-pressed="false" title="ワイヤーフレーム表示">ワイヤー</button>
              <button type="button" class="te-pill" data-pill="grid" aria-pressed="true" title="グリッド表示">グリッド</button>
            </div>
          </div>
          <div class="te-nav" aria-label="視点の操作">
            ${nb('data-nav="orbit" aria-pressed="false"', svg('orbit'), '回転モード: オンの間は、ドラッグで視点を回転します')}
            ${nb('data-nav="pan" aria-pressed="false"', svg('pan'), '平行移動モード: オンの間は、ドラッグで視点を平行移動します')}
            ${nb('data-nav="zoom" aria-pressed="false"', svg('zoom'), 'ズームモード: オンの間は、上下ドラッグでズームします')}
            ${nb('data-act="ortho"', '透視', '透視投影 / 平行投影の切り替え(テンキー5)')}
            ${nb('data-act="focus"', svg('focus'), '選択へ寄る(テンキー.)')}
            ${nb('data-act="all"', svg('all'), '全体表示(Home)')}
            ${nb('data-act="views"', svg('views'), '視点の切り替え(前・右・上など)')}
          </div>
          <div class="te-rp" hidden></div>
          <div class="te-scp" hidden aria-label="スカルプトの設定"></div>
          <div class="te-info" hidden></div>
          <div class="te-status" role="status"></div>
        </main>
        <div class="te-split te-hs" role="separator" aria-orientation="horizontal" tabindex="0" aria-label="ビューポートとタイムラインの境界(ドラッグまたは上下キーで変更)"></div>
        <div class="te-split te-vs" role="separator" aria-orientation="vertical" tabindex="0" aria-label="ビューポートと右パネルの境界(ドラッグまたは左右キーで変更)"></div>
        <div class="te-dock">
          <div class="te-tabs" role="tablist" aria-label="パネルの切り替え">
            <button type="button" role="tab" data-tab="outliner">アウトライナー</button>
            <button type="button" role="tab" data-tab="props">プロパティ</button>
            <button type="button" role="tab" data-tab="timeline">タイムライン</button>
          </div>
          <div class="te-right">
            <section class="te-panel te-outliner" aria-label="アウトライナー">
              <div class="te-ph">アウトライナー</div>
              <div class="te-pb te-ol" role="listbox" aria-multiselectable="true"></div>
            </section>
            <section class="te-panel te-props" aria-label="プロパティ">
              <div class="te-ph">プロパティ</div>
              <div class="te-pb te-pp"></div>
            </section>
          </div>
          <section class="te-timeline" aria-label="タイムライン">
            <div class="te-ph">タイムライン</div>
            <div class="te-pb"><p class="te-empty">まだ機能がありません(Phase 8 で実装予定)</p></div>
          </section>
        </div>
      </div>`;
    if (global.PaintNav) root.querySelector('.te-header h1').after(global.PaintNav.make('three', ''));
    document.body.append(root);
    V.view = q('.te-view');
    V.canvas = q('.te-gl');
    V.ov = q('.te-ov2d');
    V.ctx = V.ov.getContext('2d');
    V.status = q('.te-status');
    V.info = q('.te-info');
    V.hud = q('.te-hud');
    wireLayout();
    wireIsolation();
    wireUI();
    wireRP();
    wireSP();
    q('.te-uv').innerHTML = uvHtml();
    wireUVPanel();
    syncTabs();
    xBuild();
    updateUI();
  }

  /* ============================ 4. レイアウト ============================ */
  const body = () => q('.te-body');

  function wireLayout() {
    const b = body();
    const split = (el, axis) => {
      const apply = (v) => {
        const r = b.getBoundingClientRect();
        if (axis === 'x') b.style.setProperty('--rw', clamp(v, 200, Math.max(200, r.width * 0.55)) + 'px');
        else b.style.setProperty('--th', clamp(v, 90, Math.max(90, r.height * 0.7)) + 'px');
        invalidate();
      };
      const cur = () => parseFloat(getComputedStyle(b).getPropertyValue(axis === 'x' ? '--rw' : '--th')) || 0;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        el.classList.add('drag');
      });
      el.addEventListener('pointermove', (e) => {
        if (!el.classList.contains('drag')) return;
        const r = b.getBoundingClientRect();
        apply(axis === 'x' ? r.right - e.clientX : r.bottom - e.clientY);
      });
      const end = () => el.classList.remove('drag');
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', end);
      el.addEventListener('keydown', (e) => {
        const step = e.shiftKey ? 48 : 16;
        const d = axis === 'x' ? { ArrowLeft: step, ArrowRight: -step }[e.key] : { ArrowUp: step, ArrowDown: -step }[e.key];
        if (d === undefined) return;
        e.preventDefault();
        apply(cur() + d);
      });
    };
    split(q('.te-vs'), 'x');
    split(q('.te-hs'), 'y');
    q('.te-tabs').addEventListener('click', (e) => {
      const t = e.target.closest('button[data-tab]');
      if (!t) return;
      S.tab = t.dataset.tab;
      syncTabs();
    });
  }
  function syncTabs() {
    root.dataset.tab = S.tab;
    for (const t of root.querySelectorAll('.te-tabs [data-tab]')) t.setAttribute('aria-selected', String(t.dataset.tab === S.tab));
  }

  /* ============================ 5. オブジェクト ============================ */
  const entry = (id) => O.map.get(id) || null;
  const activeEntry = () => (O.active != null ? entry(O.active) : null);
  const selEntries = () => O.list.filter((e) => O.sel.has(e.id) && isVis(e));

  function uniqueName(base, exceptId) {
    const used = new Set(O.list.filter((e) => e.id !== exceptId).map((e) => e.name));
    if (!used.has(base)) return base;
    const root0 = base.replace(/\.\d{3,}$/, '');
    for (let i = 1; i < 100000; i++) {
      const n = root0 + '.' + String(i).padStart(3, '0');
      if (!used.has(n)) return n;
    }
    return base;
  }

  /* ============================ 5b. ポリゴンメッシュ(編集用データ) ============================ */
  // 形は「頂点の配列 v」「面(頂点番号の並び。三角形・四角形・多角形) f」「面ごとのスムーズ表示 sm」で持つ。
  // 描画用の三角形(BufferGeometry)は、ここから毎回作り直す。履歴に入れたあとのメッシュは書き換えない(書き換えるときは複製してから)。
  const EK = 4194304; // 辺のキー = 小さい頂点番号 * EK + 大きい頂点番号
  const ek = (a, b) => (a < b ? a * EK + b : b * EK + a);
  const ekA = (k) => Math.floor(k / EK);
  const ekB = (k) => k % EK;
  let EMID = 1;
  const mkEM = (v, f, sm) => ({ uid: EMID++, v, f, sm: sm || f.map(() => 0), frozen: false, _t: null, uv: null, seam: null });
  // uv・seam は履歴や複製と共有する(書き換えるときは uvOwn・seamOwn で複製してから)
  const cloneEM = (m) => {
    const r = mkEM(m.v.map((p) => p.slice()), m.f.map((a) => a.slice()), m.sm.slice());
    r.uv = m.uv;
    r.seam = m.seam;
    r.sharp = m.sharp || null; // シャープの辺(辺のキーの Set)
    r.crease = m.crease || null; // クリース(辺のキー → 0〜1 の Map)
    r.bw = m.bw || null; // ベベルの重み(辺のキー → 0〜1 の Map)
    return r;
  };
  const keepAttr = (r, m) => {
    r.uv = m.uv;
    r.seam = m.seam;
    r.sharp = m.sharp || null;
    r.crease = m.crease || null;
    r.bw = m.bw || null;
    return r;
  };
  const emptyES = () => ({ v: new Set(), e: new Set(), f: new Set() });
  const copyES = (s) => (s ? { v: new Set(s.v), e: new Set(s.e), f: new Set(s.f) } : emptyES());

  // 位相(辺・頂点の周りの面)。メッシュごとに1回だけ作る
  function topo(m) {
    if (m._t) return m._t;
    const edges = new Map();
    const vf = m.v.map(() => []);
    const ve = m.v.map(() => []);
    m.f.forEach((f, fi) => {
      const n = f.length;
      for (let i = 0; i < n; i++) {
        const a = f[i];
        const b = f[(i + 1) % n];
        vf[a].push(fi);
        const k = ek(a, b);
        let e = edges.get(k);
        if (!e) {
          e = { k, a: Math.min(a, b), b: Math.max(a, b), fs: [] };
          edges.set(k, e);
          ve[a].push(e);
          ve[b].push(e);
        }
        e.fs.push(fi);
      }
    });
    return (m._t = { edges, vf, ve });
  }
  const isOpenMesh = (m) => {
    for (const e of topo(m).edges.values()) if (e.fs.length === 1) return true;
    return false;
  };

  const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len3 = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm3 = (a) => {
    const l = len3(a);
    return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
  };
  // 面の法線(Newell 法。向きは頂点の並び順で決まる。長さは面積の2倍)
  function newell(m, f) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < f.length; i++) {
      const a = m.v[f[i]], b = m.v[f[(i + 1) % f.length]];
      x += (a[1] - b[1]) * (a[2] + b[2]);
      y += (a[2] - b[2]) * (a[0] + b[0]);
      z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return [x, y, z];
  }
  const faceNormal = (m, fi) => norm3(newell(m, m.f[fi]));
  function faceCenter(m, fi) {
    const f = m.f[fi];
    const c = [0, 0, 0];
    for (const i of f) {
      c[0] += m.v[i][0];
      c[1] += m.v[i][1];
      c[2] += m.v[i][2];
    }
    return [c[0] / f.length, c[1] / f.length, c[2] / f.length];
  }

  // 面を三角形に分ける(描画・三角化で使う)。凸なら扇状、凹の多角形は耳切り
  function triOf(m, f) {
    const n = f.length;
    if (n === 3) return [[f[0], f[1], f[2]]];
    const P = f.map((i) => m.v[i]);
    if (n === 4) {
      const d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
      return d(P[0], P[2]) <= d(P[1], P[3])
        ? [[f[0], f[1], f[2]], [f[0], f[2], f[3]]]
        : [[f[0], f[1], f[3]], [f[1], f[2], f[3]]];
    }
    const nrm = norm3(newell(m, f));
    let convex = true;
    for (let i = 0; i < n && convex; i++) {
      const a = P[i], b = P[(i + 1) % n], c = P[(i + 2) % n];
      if (dot3(cross3(sub3(b, a), sub3(c, b)), nrm) < -1e-9) convex = false;
    }
    const fan = () => {
      const r = [];
      for (let i = 1; i < n - 1; i++) r.push([f[0], f[i], f[i + 1]]);
      return r;
    };
    if (convex || len3(nrm) < 1e-9) return fan();
    try {
      const T = global.THREE;
      const u = norm3(Math.abs(nrm[1]) < 0.9 ? cross3(nrm, [0, 1, 0]) : cross3(nrm, [1, 0, 0]));
      const w = cross3(nrm, u);
      const pts = P.map((p) => new T.Vector2(dot3(p, u), dot3(p, w)));
      const tr = T.ShapeUtils.triangulateShape(pts, []);
      if (tr.length !== n - 2) return fan();
      return tr.map(([a, b, c]) => {
        const t = [f[a], f[b], f[c]];
        const tn = cross3(sub3(m.v[t[1]], m.v[t[0]]), sub3(m.v[t[2]], m.v[t[0]]));
        return dot3(tn, nrm) < 0 ? [t[0], t[2], t[1]] : t;
      });
    } catch (_) {
      return fan();
    }
  }

  // 閉じた形の向きを外向きにそろえる(符号つき体積が負なら全面を反転)
  function orientOutward(m) {
    let vol = 0;
    for (const f of m.f)
      for (let i = 1; i < f.length - 1; i++) vol += dot3(m.v[f[0]], cross3(m.v[f[i]], m.v[f[i + 1]]));
    if (vol < 0) m.f = m.f.map((f) => f.slice().reverse());
    return m;
  }

  // ---- 基本形のポリゴンメッシュ ----
  const GEN = {
    cube() {
      const v = [];
      for (let i = 0; i < 8; i++) v.push([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
      return orientOutward(mkEM(v, [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]], [0, 0, 0, 0, 0, 0]));
    },
    sphere() {
      const segs = 32, rings = 16;
      const v = [[0, 1, 0]];
      for (let r = 1; r < rings; r++) {
        const ph = (Math.PI * r) / rings;
        for (let s = 0; s < segs; s++) {
          const th = (Math.PI * 2 * s) / segs;
          v.push([Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)]);
        }
      }
      v.push([0, -1, 0]);
      const id = (r, s) => 1 + (r - 1) * segs + (((s % segs) + segs) % segs);
      const f = [];
      for (let s = 0; s < segs; s++) f.push([0, id(1, s), id(1, s + 1)]);
      for (let r = 1; r < rings - 1; r++) for (let s = 0; s < segs; s++) f.push([id(r, s), id(r + 1, s), id(r + 1, s + 1), id(r, s + 1)]);
      const bot = v.length - 1;
      for (let s = 0; s < segs; s++) f.push([bot, id(rings - 1, s + 1), id(rings - 1, s)]);
      return orientOutward(mkEM(v, f, f.map(() => 1)));
    },
    cylinder() {
      const n = 32;
      const v = [];
      for (let k = 0; k < 2; k++) for (let s = 0; s < n; s++) v.push([Math.cos((Math.PI * 2 * s) / n), k ? 1 : -1, Math.sin((Math.PI * 2 * s) / n)]);
      const f = [], sm = [];
      for (let s = 0; s < n; s++) {
        f.push([s, (s + 1) % n, n + ((s + 1) % n), n + s]);
        sm.push(1);
      }
      f.push([...Array(n).keys()].reverse(), [...Array(n).keys()].map((i) => n + i));
      sm.push(0, 0);
      return orientOutward(mkEM(v, f, sm));
    },
    cone() {
      const n = 32;
      const v = [];
      for (let s = 0; s < n; s++) v.push([Math.cos((Math.PI * 2 * s) / n), -1, Math.sin((Math.PI * 2 * s) / n)]);
      v.push([0, 1, 0]);
      const f = [], sm = [];
      for (let s = 0; s < n; s++) {
        f.push([s, (s + 1) % n, n]);
        sm.push(1);
      }
      f.push([...Array(n).keys()].reverse());
      sm.push(0);
      return orientOutward(mkEM(v, f, sm));
    },
    torus() {
      const A = 48, B = 16, R = 1, r = 0.25;
      const v = [];
      for (let i = 0; i < A; i++)
        for (let j = 0; j < B; j++) {
          const th = (Math.PI * 2 * i) / A, ph = (Math.PI * 2 * j) / B;
          v.push([(R + r * Math.cos(ph)) * Math.cos(th), r * Math.sin(ph), (R + r * Math.cos(ph)) * Math.sin(th)]);
        }
      const id = (i, j) => (i % A) * B + (j % B);
      const f = [];
      for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) f.push([id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)]);
      return orientOutward(mkEM(v, f, f.map(() => 1)));
    },
    plane() {
      return mkEM([[-1, 0, -1], [1, 0, -1], [1, 0, 1], [-1, 0, 1]], [[0, 3, 2, 1]], [0]);
    },
    // 円(n 角形の1枚の面。上向き)
    circle() {
      const n = 32;
      const v = [];
      for (let s = 0; s < n; s++) v.push([Math.cos((Math.PI * 2 * s) / n), 0, Math.sin((Math.PI * 2 * s) / n)]);
      return mkEM(v, [[...Array(n).keys()].reverse()], [0]);
    },
    // グリッド(10×10 に分けた平面)
    grid() {
      const N = 10;
      const v = [];
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) v.push([-1 + (2 * i) / N, 0, -1 + (2 * j) / N]);
      const id = (i, j) => j * (N + 1) + i;
      const f = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) f.push([id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j)]);
      return mkEM(v, f, f.map(() => 0));
    },
    // アイコスフィア(正二十面体を2回細分して球にそろえる。三角形のそろった球)
    icosphere() {
      const t = (1 + Math.sqrt(5)) / 2;
      let v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm3);
      let f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
      for (let lv = 0; lv < 2; lv++) {
        const mid = new Map();
        const mp = (a, b) => {
          const k = a < b ? a + '_' + b : b + '_' + a;
          if (!mid.has(k)) {
            v.push(norm3([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2]));
            mid.set(k, v.length - 1);
          }
          return mid.get(k);
        };
        const nf = [];
        for (const [a, b, c] of f) {
          const ab = mp(a, b), bc = mp(b, c), ca = mp(c, a);
          nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
        }
        f = nf;
      }
      return orientOutward(mkEM(v, f, f.map(() => 1)));
    },
  };

  // メッシュから描画用の三角形を作る(面ごとの法線・スムーズ法線・選択の輪郭用の法線)
  function rebuildGeo(e) {
    const T = global.THREE;
    // 画面に出す形: 編集中・スカルプト中は元のメッシュ、それ以外はモディファイアを通した結果(e.dm)
    let m = e.em;
    e.modWarn = [];
    if (!(EDIT && EDIT.id === e.id) && !(SCULPT && SCULPT.id === e.id) && hasActiveMods(e)) m = evalList(e.em, e.mods, e.modWarn, e);
    e.dm = m;
    e._dep = depSig(e);
    const nf = m.f.length;
    const fn = [];
    const vs = m.v.map(() => [0, 0, 0]);
    const vo = m.v.map(() => [0, 0, 0]);
    for (let i = 0; i < nf; i++) {
      const f = m.f[i];
      const n = faceNormal(m, i);
      fn.push(n);
      const k = f.length;
      for (let j = 0; j < k; j++) {
        const p = m.v[f[j]];
        const a = norm3(sub3(m.v[f[(j + 1) % k]], p));
        const b = norm3(sub3(m.v[f[(j + k - 1) % k]], p));
        const w = Math.acos(clamp(dot3(a, b), -1, 1)); // 角の大きさで重みづけ
        for (let c = 0; c < 3; c++) {
          vo[f[j]][c] += n[c] * w;
          if (isSm(m, i)) vs[f[j]][c] += n[c] * w;
        }
      }
    }
    const vsn = vs.map(norm3);
    const von = vo.map(norm3);
    let nt = 0;
    const hideOn = !!EDIT && EDIT.id === e.id; // 編集中だけ、隠した面を描かない
    const trs = m.f.map((f, fi) => {
      const t = hideOn && m.sm[fi] & HID ? [] : triOf(m, f);
      nt += t.length;
      return t;
    });
    // 複数のマテリアルスロットがあるときは、スロット順に面を並べて、スロットごとに1つの描画グループにする
    const nSlot = Math.max(1, e.slots.length);
    const order = [];
    if (nSlot > 1) {
      for (let s = 0; s < nSlot; s++) for (let i = 0; i < nf; i++) if (Math.min(slotOf(m, i), nSlot - 1) === s) order.push(i);
    } else for (let i = 0; i < nf; i++) order.push(i);
    const pos = new Float32Array(nt * 9);
    const nor = new Float32Array(nt * 9);
    const onr = new Float32Array(nt * 9);
    const uva = new Float32Array(nt * 6);
    const tri = new Int32Array(nt);
    const fstart = new Int32Array(nf);
    const useUV = !!m.uv && m.uv.length === nf;
    const groups = [];
    let o = 0, ti = 0, uo = 0;
    for (const i of order) {
      fstart[i] = ti;
      const f = m.f[i];
      let fb = null;
      const uf = useUV ? m.uv[i] : null;
      const sl = Math.min(slotOf(m, i), nSlot - 1);
      if (nSlot > 1) {
        const lg = groups[groups.length - 1];
        if (lg && lg.s === sl) lg.n += trs[i].length;
        else groups.push({ s: sl, start: ti, n: trs[i].length });
      }
      for (const t of trs[i]) {
        tri[ti++] = i;
        for (const vi of t) {
          const p = m.v[vi];
          const sn = isSm(m, i) && len3(vsn[vi]) > 0 ? vsn[vi] : fn[i];
          const on = len3(von[vi]) > 0 ? von[vi] : fn[i];
          pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2];
          nor[o] = sn[0]; nor[o + 1] = sn[1]; nor[o + 2] = sn[2];
          onr[o] = on[0]; onr[o + 1] = on[1]; onr[o + 2] = on[2];
          o += 3;
          const ci = f.indexOf(vi);
          let q2 = uf && uf[ci];
          if (!q2) {
            if (!fb) fb = uvBoxFallback(f.map((x) => m.v[x]), fn[i]);
            q2 = fb[ci];
          }
          uva[uo++] = q2[0];
          uva[uo++] = q2[1];
        }
      }
    }
    const g = e.mesh.geometry;
    g.dispose(); // 古いバッファを解放(次の描画で作り直される)
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('onormal', new T.BufferAttribute(onr, 3));
    g.setAttribute('uv', new T.BufferAttribute(uva, 2));
    g.clearGroups();
    for (const gr of groups) g.addGroup(gr.start * 3, gr.n * 3, gr.s);
    g.boundingBox = null;
    g.boundingSphere = null;
    e.tri = tri;
    e.fstart = fstart;
    e.ntri = nt;
    const open = isOpenMesh(m);
    if (open !== e.open) {
      e.open = open;
      if (e.outline) {
        e.mesh.remove(e.outline);
        e.outline = null;
        refreshOutlines();
      }
    }
  }
  // 編集用のメッシュが履歴と共有されていたら、書き換える前に複製する
  function ownEM(e) {
    if (e.em.frozen) e.em = cloneEM(e.em);
    return e.em;
  }

  /* ============================ 5g. マテリアル・テクスチャ・UV ============================ */
  // ・マテリアル(MAT)と画像(IMG)は、アプリ全体の置き場。オブジェクトは「マテリアルスロット e.slots(マテリアルの id の並び)」を持つ。
  //   スロットが空のオブジェクトは、標準のグレーで表示する(マテリアルなし)。
  // ・面ごとのスロット番号は、メッシュの sm(スムーズ)に一緒に入れる: sm = スムーズ(1ビット目) | スロット番号 << 1。
  //   こうすると、押し出し・細分化・分離など、面から面へ sm を引き継ぐ既存の操作が、スロット番号も引き継いでくれる。
  // ・UV はメッシュの uv に「面ごと・角ごとの [u, v]」で持つ(uv[面][角])。履歴・複製と共有するので、書き換えるときは必ず複製(uvOwn)してから。
  // ・シーム(UV展開で切る辺)は seam(辺のキーの Set)。UV が無い面は、表示のときだけ立方体投影で仮のUVを作る(保存はしない)。
  const isSm = (m, i) => m.sm[i] & 1;
  // 面の sm の 1<<30 ビットは「編集モードで隠している面」(一部非表示)。スロット番号はこのビットを除いて読む
  const HID = 1 << 30;
  const slotOf = (m, i) => (m.sm[i] & (HID - 1)) >> 1;
  const withSlot = (smv, s) => (smv & (1 | HID)) | (Math.max(0, s | 0) << 1);
  const MAT = { list: [], map: new Map(), next: 1 };
  const IMG = { list: [], map: new Map(), next: 1 };
  const TEX_KEYS = [['base', 'ベースカラー'], ['rough', '粗さ'], ['normal', 'ノーマル'], ['emit', '発光']];
  const BLENDS = [['opaque', '不透明'], ['blend', 'アルファブレンド'], ['clip', 'アルファクリップ']];
  const PROC_IMAGES = { checker: 'チェッカー', uvgrid: 'UVグリッド(位置が分かる)', gradient: 'グラデーション', noise: 'ノイズ' };
  const MAT_LIMIT = 200; // マテリアルと画像の上限(増えすぎて重くならないように)
  const IMG_LIMIT = 40;

  function matBase(o) {
    return Object.assign(
      { id: 0, name: 'マテリアル', color: '#b4b4b4', metal: 0, rough: 0.65, emit: '#000000', emitStr: 1, opacity: 1, blend: 'opaque', side: 'double', normalStr: 1, tex: { base: null, rough: null, normal: null, emit: null }, tile: [1, 1], off: [0, 0], rot: 0 },
      o || {}
    );
  }
  function uniqueMatName(base) {
    const names = new Set(MAT.list.map((m) => m.name));
    if (!names.has(base)) return base;
    const root = base.replace(/\.\d{3}$/, '');
    for (let i = 1; ; i++) {
      const n = root + '.' + String(i).padStart(3, '0');
      if (!names.has(n)) return n;
    }
  }
  function addMaterial(name, patch) {
    if (MAT.list.length >= MAT_LIMIT) return null;
    const m = matBase(patch);
    m.id = MAT.next++;
    m.name = uniqueMatName(String(name || m.name).slice(0, 60));
    MAT.list.push(m);
    MAT.map.set(m.id, m);
    return m;
  }
  const matsJSON = () => JSON.stringify(MAT.list);
  function setMatsFromJSON(js) {
    MAT.list = JSON.parse(js).map((m) => matBase(m));
    MAT.map = new Map(MAT.list.map((m) => [m.id, m]));
    for (const m of MAT.list) MAT.next = Math.max(MAT.next, m.id + 1);
  }

  // ---- 画像(読み込んだ画像と手続き画像) ----
  function drawProc(kind, cv) {
    const c = cv.getContext('2d');
    const W = cv.width;
    if (kind === 'checker') {
      const n = 8;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        c.fillStyle = (x + y) % 2 ? '#3c3c3c' : '#e6e6e6';
        c.fillRect((x * W) / n, (y * W) / n, W / n + 1, W / n + 1);
      }
    } else if (kind === 'uvgrid') {
      const n = 8;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `bold ${Math.round(W / n / 3)}px sans-serif`;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const hue = Math.round((x / n) * 300);
        c.fillStyle = `hsl(${hue},${55 + ((x + y) % 2) * 15}%,${45 + ((x + y) % 2) * 12}%)`;
        c.fillRect((x * W) / n, ((n - 1 - y) * W) / n, W / n + 1, W / n + 1);
        c.fillStyle = '#fff';
        c.fillText('ABCDEFGH'[x] + (y + 1), ((x + 0.5) * W) / n, ((n - 1 - y + 0.5) * W) / n); // 左下が A1(Uは右へ・Vは上へ増える)
      }
    } else if (kind === 'gradient') {
      const g = c.createLinearGradient(0, W, W, 0);
      g.addColorStop(0, '#101828');
      g.addColorStop(0.5, '#4f7fe0');
      g.addColorStop(1, '#fff3c4');
      c.fillStyle = g;
      c.fillRect(0, 0, W, W);
    } else {
      // 値ノイズ(格子の乱数をなめらかにつなぎ、大きさ違いを重ねる)。毎回同じ見た目になるよう乱数は固定
      const id = c.createImageData(W, W);
      let s = 12345;
      const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      const G = 64;
      const grid = Array.from({ length: G * G }, rnd);
      const at = (x, y) => grid[(((y % G) + G) % G) * G + (((x % G) + G) % G)];
      const sm = (t) => t * t * (3 - 2 * t);
      const noise = (x, y) => {
        const x0 = Math.floor(x), y0 = Math.floor(y), tx = sm(x - x0), ty = sm(y - y0);
        const a = at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx;
        const b = at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx;
        return a * (1 - ty) + b * ty;
      };
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        let v = 0, a = 0.5, f = 4 / W * 16;
        for (let o = 0; o < 4; o++) {
          v += a * noise(x * f * 0.25 * (1 << o), y * f * 0.25 * (1 << o));
          a *= 0.5;
        }
        const g = Math.round(clamp(v / 0.9375, 0, 1) * 255);
        const k = (y * W + x) * 4;
        id.data[k] = id.data[k + 1] = id.data[k + 2] = g;
        id.data[k + 3] = 255;
      }
      c.putImageData(id, 0, 0);
    }
  }
  function addProcImage(kind) {
    if (!PROC_IMAGES[kind] || IMG.list.length >= IMG_LIMIT) return null;
    const cv = document.createElement('canvas');
    cv.width = cv.height = 512;
    drawProc(kind, cv);
    const im = { id: IMG.next++, name: PROC_IMAGES[kind], kind, src: null, w: 512, h: 512, el: cv };
    IMG.list.push(im);
    IMG.map.set(im.id, im);
    return im;
  }
  // ファイルから画像を読み込む(失敗したら理由つきで reject)。大きすぎる画像は 4096px に縮める
  function loadImageFile(file) {
    return new Promise((resolve, reject) => {
      if (IMG.list.length >= IMG_LIMIT) return reject(Error(`画像は ${IMG_LIMIT} 枚までです`));
      if (!file || !/^image\//.test(file.type || '')) return reject(Error('画像ファイル(PNG・JPEG・WebPなど)を選んでください'));
      const rd = new FileReader();
      rd.onerror = () => reject(Error('画像を読み込めませんでした'));
      rd.onload = () => {
        const img = new Image();
        img.onerror = () => reject(Error('この画像は開けませんでした(壊れているか、未対応の形式です)'));
        img.onload = () => {
          let el = img;
          const sc = Math.min(1, 4096 / Math.max(img.naturalWidth, img.naturalHeight));
          if (sc < 1) {
            el = document.createElement('canvas');
            el.width = Math.round(img.naturalWidth * sc);
            el.height = Math.round(img.naturalHeight * sc);
            el.getContext('2d').drawImage(img, 0, 0, el.width, el.height);
          }
          const im = { id: IMG.next++, name: String(file.name || '画像').replace(/\.[^.]+$/, '').slice(0, 60), kind: 'file', src: rd.result, w: el.width || img.naturalWidth, h: el.height || img.naturalHeight, el };
          IMG.list.push(im);
          IMG.map.set(im.id, im);
          resolve(im);
        };
        img.src = rd.result;
      };
      rd.readAsDataURL(file);
    });
  }

  // ---- THREE のマテリアル ----
  function texOf(imgId, mat) {
    const im = IMG.map.get(imgId);
    if (!im) return null;
    const T = global.THREE;
    const t = new T.Texture(im.el);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    // 斜めから見たときの細かい模様のにじみを減らす(GPU が対応する上限まで。最大16)
    t.anisotropy = V && V.r && V.r.capabilities ? Math.min(16, V.r.capabilities.getMaxAnisotropy() || 4) : 4;
    t.repeat.set(+mat.tile[0] || 1, +mat.tile[1] || 1);
    t.offset.set(+mat.off[0] || 0, +mat.off[1] || 0);
    t.rotation = deg2rad(+mat.rot || 0);
    t.needsUpdate = true;
    return t;
  }
  function threeMatOf(mat) {
    const T = global.THREE;
    if (mat) {
      const pm = xMatFromProviders(mat);
      if (pm) return pm;
    }
    if (!mat) {
      const d = new T.MeshStandardMaterial({ color: 0xb4b4b4, roughness: 0.65, metalness: 0, side: T.DoubleSide });
      d.userData.base = { transparent: false, opacity: 1, depthWrite: true };
      return d;
    }
    const m = new T.MeshStandardMaterial({
      color: new T.Color(mat.color), roughness: clamp(+mat.rough, 0, 1), metalness: clamp(+mat.metal, 0, 1),
      emissive: new T.Color(mat.emit), emissiveIntensity: Math.max(0, +mat.emitStr || 0),
      side: mat.side === 'front' ? T.FrontSide : T.DoubleSide,
    });
    const t = mat.tex || {};
    if (t.base != null) m.map = texOf(t.base, mat);
    if (t.rough != null) m.roughnessMap = texOf(t.rough, mat);
    if (t.normal != null) {
      m.normalMap = texOf(t.normal, mat);
      m.normalScale.set(+mat.normalStr || 0, +mat.normalStr || 0);
    }
    if (t.emit != null) m.emissiveMap = texOf(t.emit, mat);
    const op = clamp(+mat.opacity, 0, 1);
    if (mat.blend === 'blend') {
      m.transparent = true;
      m.opacity = op;
      m.depthWrite = false;
    } else if (mat.blend === 'clip') {
      m.alphaTest = 0.5;
    }
    m.userData.base = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
    return m;
  }
  const meshMats = (e) => (Array.isArray(e.mesh.material) ? e.mesh.material : [e.mesh.material]);
  function disposeMat(m) {
    if (m.userData && typeof m.userData.onDispose === 'function') xtry('マテリアル破棄', m.userData.onDispose, m);
    for (const k of ['map', 'roughnessMap', 'normalMap', 'emissiveMap']) if (m[k]) m[k].dispose();
    m.dispose();
  }
  // スロットの内容から、このオブジェクトの THREE マテリアルを作り直す
  function applyMaterials(e) {
    const n = Math.max(1, e.slots.length);
    const arr = [];
    for (let i = 0; i < n; i++) arr.push(threeMatOf(MAT.map.get(e.slots[i]) || null));
    const old = e.mesh.material ? meshMats(e) : [];
    e.mesh.material = n === 1 ? arr[0] : arr;
    for (const o of old) disposeMat(o);
    for (const m of arr) m.wireframe = S.wire;
    applyEditMat(e);
    invalidate();
  }
  const slotsSig = (e) => JSON.stringify(e.slots);
  function usersOf(id) {
    return O.list.filter((e) => e.slots.includes(id));
  }
  // マテリアルの内容が変わった(画面だけ更新。履歴は呼び出し側の commit)
  function matTouched(id) {
    for (const e of usersOf(id)) applyMaterials(e);
    updateUI();
    invalidate();
  }
  // 履歴に入れる(マテリアル・スロットの変更)
  function matCommit(label, replace) {
    commit(label, replace);
    updateUI();
  }

  // ---- UV の基本 ----
  const uvDeep = (uv) => (uv ? uv.map((f) => (f ? f.map((p) => p.slice()) : null)) : null);
  // メッシュの uv を、書き換えてよい複製にする(元のメッシュは履歴と共有されているため)
  function uvOwn(m) {
    m.uv = uvDeep(m.uv) || m.f.map(() => null);
    if (m.uv.length < m.f.length) while (m.uv.length < m.f.length) m.uv.push(null);
    return m.uv;
  }
  const seamOwn = (m) => (m.seam = new Set(m.seam || []));
  const hasUV = (m) => !!m.uv && m.uv.length === m.f.length;

  // 面ごと・角ごとの計算で uv を作る。fn(面の番号, 角の位置の配列, 法線) → [[u,v], ...]
  function buildUV(m, fn, faces) {
    const uv = faces && m.uv && m.uv.length === m.f.length ? uvDeep(m.uv) : m.f.map(() => null);
    const each = faces ? [...faces] : m.f.map((_, i) => i);
    for (const fi of each) {
      const P = m.f[fi].map((i) => m.v[i]);
      uv[fi] = fn(fi, P, faceNormal(m, fi));
    }
    return uv;
  }
  // 角度(0〜1 をぐるっと一周)の継ぎ目をまたぐ面は、角の u をそろえる
  function wrapU(us) {
    let lo = Infinity, hi = -Infinity;
    for (const u of us) {
      lo = Math.min(lo, u);
      hi = Math.max(hi, u);
    }
    return hi - lo > 0.5 ? us.map((u) => (u < 0.5 ? u + 1 : u)) : us;
  }

  // ---- UV の投影・展開 ----
  // 島 = { faces: [面の番号], c: [[ [u,v] の角, ... ] 面ごと] }。パックして 0〜1 に収める
  function packIslands(isl, margin) {
    const pad = margin == null ? 0.01 : margin;
    const info = isl.map((it) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const f of it.c) for (const p of f) {
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
        y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      }
      return { it, x0, y0, w: Math.max(x1 - x0, 1e-6), h: Math.max(y1 - y0, 1e-6) };
    });
    const layout = (s) => {
      const order = info.map((_, i) => i).sort((a, b) => info[b].h - info[a].h);
      let x = 0, y = 0, rh = 0, ok = true;
      const pos = new Array(info.length);
      for (const i of order) {
        const w = info[i].w * s + 2 * pad, h = info[i].h * s + 2 * pad;
        if (w > 1 + 1e-9) return null;
        if (x + w > 1 + 1e-9) {
          x = 0;
          y += rh;
          rh = 0;
        }
        pos[i] = [x + pad, y + pad];
        x += w;
        rh = Math.max(rh, h);
        if (y + rh > 1 + 1e-9) ok = false;
      }
      return ok ? pos : null;
    };
    let lo = 0, hi = 1e6, best = null, bs = 0;
    const maxw = Math.max(...info.map((q2) => q2.w));
    hi = (1 - 2 * pad) / maxw;
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      const r = layout(mid);
      if (r) {
        best = r;
        bs = mid;
        lo = mid;
      } else hi = mid;
    }
    if (!best) {
      bs = lo || 1e-3;
      best = layout(bs) || info.map(() => [pad, pad]);
    }
    info.forEach((q2, i) => {
      q2.it.c = q2.it.c.map((f) => f.map((p) => [(p[0] - q2.x0) * bs + best[i][0], (p[1] - q2.y0) * bs + best[i][1]]));
    });
    return isl;
  }
  function islandsToUV(m, isl, base) {
    const uv = base || m.f.map(() => null);
    for (const it of isl) it.faces.forEach((fi, k) => (uv[fi] = it.c[k]));
    return uv;
  }
  const facesList = (m, faces) => (faces ? [...faces] : m.f.map((_, i) => i));
  const uvBase = (m, faces) => (faces && hasUV(m) ? uvDeep(m.uv) : m.f.map(() => null));

  // 法線の向きで面をまとめて(隣り合う面だけ)、それぞれを平らに投影した島を返す(パックはしない)
  function smartIslands(m, list, limitDeg) {
    const T = topo(m);
    const inSet = new Set(list);
    const cos = Math.cos(deg2rad(clamp(+limitDeg || 66, 1, 89)));
    const fn = new Map(list.map((fi) => [fi, faceNormal(m, fi)]));
    const seen = new Set();
    const isl = [];
    for (const s of list) {
      if (seen.has(s)) continue;
      const grp = [s];
      seen.add(s);
      const seed = fn.get(s);
      for (let k = 0; k < grp.length; k++) {
        const f = m.f[grp[k]];
        for (let i = 0; i < f.length; i++) {
          const ed = T.edges.get(ek(f[i], f[(i + 1) % f.length]));
          if (!ed) continue;
          for (const o of ed.fs) {
            if (seen.has(o) || !inSet.has(o)) continue;
            if (dot3(fn.get(o), seed) >= cos) {
              seen.add(o);
              grp.push(o);
            }
          }
        }
      }
      let n = [0, 0, 0];
      for (const fi of grp) {
        const nn = newell(m, m.f[fi]);
        n = [n[0] + nn[0], n[1] + nn[1], n[2] + nn[2]];
      }
      n = norm3(n);
      if (len3(n) < 1e-9) n = seed;
      const up = Math.abs(n[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
      const u = norm3(cross3(up, n));
      const w = cross3(n, u);
      isl.push({ faces: grp, c: grp.map((fi) => m.f[fi].map((vi) => [dot3(m.v[vi], u), dot3(m.v[vi], w)])) });
    }
    return isl;
  }
  const uvSmart = (m, faces, limitDeg) => islandsToUV(m, packIslands(smartIslands(m, facesList(m, faces), limitDeg)), uvBase(m, faces));
  // 立方体投影: 面を一番近い軸(±X ±Y ±Z)に振り分けて投影し、6つの島にして並べる
  function uvCube(m, faces) {
    const groups = new Map();
    for (const fi of facesList(m, faces)) {
      const n = faceNormal(m, fi);
      const a = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
      const k = a * 2 + (n[a] < 0 ? 1 : 0);
      if (!groups.has(k)) groups.set(k, { a, neg: n[a] < 0, faces: [] });
      groups.get(k).faces.push(fi);
    }
    const isl = [];
    for (const g of groups.values()) {
      const b = (g.a + 1) % 3, c = (g.a + 2) % 3;
      isl.push({ faces: g.faces, c: g.faces.map((fi) => m.f[fi].map((vi) => [g.neg ? -m.v[vi][b] : m.v[vi][b], m.v[vi][c]])) });
    }
    return islandsToUV(m, packIslands(isl), uvBase(m, faces));
  }
  function bboxOf(m, faces) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const fi of facesList(m, faces)) for (const vi of m.f[fi]) for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], m.v[vi][i]);
      hi[i] = Math.max(hi[i], m.v[vi][i]);
    }
    return { lo, hi, c: lo.map((x, i) => (x + hi[i]) / 2), s: hi.map((x, i) => Math.max(x - lo[i], 1e-9)) };
  }
  // 円柱投影(Y軸まわり。u = 角度、v = 高さ)
  function uvCylinder(m, faces) {
    const bb = bboxOf(m, faces);
    return buildUV(m, (fi, P) => {
      const us = wrapU(P.map((p) => Math.atan2(p[2] - bb.c[2], p[0] - bb.c[0]) / (Math.PI * 2) + 0.5));
      const r = P.map((p) => Math.hypot(p[0] - bb.c[0], p[2] - bb.c[2]));
      // 軸の上の頂点(角度が決まらない)は、同じ面のほかの角の u にそろえる
      const ok = us.filter((_, i) => r[i] > 1e-6);
      const avg = ok.length ? ok.reduce((a, b2) => a + b2, 0) / ok.length : 0.5;
      return P.map((p, i) => [r[i] > 1e-6 ? us[i] : avg, (p[1] - bb.lo[1]) / bb.s[1]]);
    }, faces);
  }
  // 球投影(Y軸が北極。u = 経度、v = 緯度)
  function uvSphere(m, faces) {
    const bb = bboxOf(m, faces);
    return buildUV(m, (fi, P) => {
      const q2 = P.map((p) => [p[0] - bb.c[0], p[1] - bb.c[1], p[2] - bb.c[2]]);
      const us = wrapU(q2.map((p) => Math.atan2(p[2], p[0]) / (Math.PI * 2) + 0.5));
      const ok = us.filter((_, i) => Math.hypot(q2[i][0], q2[i][2]) > 1e-6);
      const avg = ok.length ? ok.reduce((a, b2) => a + b2, 0) / ok.length : 0.5;
      return q2.map((p, i) => {
        const r = Math.hypot(p[0], p[1], p[2]) || 1;
        return [Math.hypot(p[0], p[2]) > 1e-6 ? us[i] : avg, 0.5 + Math.asin(clamp(p[1] / r, -1, 1)) / Math.PI];
      });
    }, faces);
  }
  // ビューから投影: 画面の右・上の向き(オブジェクトのローカル座標)に平行投影して、0〜1に収める
  function uvView(m, faces, right, up) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const fi of facesList(m, faces)) for (const vi of m.f[fi]) {
      const x = dot3(m.v[vi], right), y = dot3(m.v[vi], up);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const sc = 1 / Math.max(x1 - x0, y1 - y0, 1e-9);
    return buildUV(m, (fi, P) => P.map((p) => [(dot3(p, right) - x0) * sc, (dot3(p, up) - y0) * sc]), faces);
  }
  // 立方体投影を、その場の大きさ(1mが 0〜1)で。UVがない面を表示するときの仮のUV
  function uvBoxFallback(P, n) {
    const a = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
    const b = (a + 1) % 3, c = (a + 2) % 3;
    return P.map((p) => [p[b], p[c]]);
  }

  // シームで切って、島ごとに LSCM(角度を保つ最小二乗)で平らに展開する
  function uvUnwrap(m, faces, seam) {
    const T = topo(m);
    const list = facesList(m, faces);
    const inSet = new Set(list);
    const sm = seam || new Set();
    // 面の角ごとに番号を振り、シームをまたがない辺でつながる角を同じ頂点にまとめる(= 切り開いた頂点)
    const off = new Map();
    let nc = 0;
    for (const fi of list) {
      off.set(fi, nc);
      nc += m.f[fi].length;
    }
    const dsu = new Int32Array(nc).map((_, i) => i);
    const find = (x) => {
      while (dsu[x] !== x) x = dsu[x] = dsu[dsu[x]];
      return x;
    };
    const uni = (a, b2) => (dsu[find(a)] = find(b2));
    const fdsu = new Map(list.map((fi) => [fi, fi]));
    const ff = (x) => {
      while (fdsu.get(x) !== x) {
        fdsu.set(x, fdsu.get(fdsu.get(x)));
        x = fdsu.get(x);
      }
      return x;
    };
    for (const ed of T.edges.values()) {
      if (ed.fs.length !== 2 || sm.has(ed.k)) continue;
      const [f1, f2] = ed.fs;
      if (!inSet.has(f1) || !inSet.has(f2) || f1 === f2) continue;
      for (const vi of [ed.a, ed.b]) uni(off.get(f1) + m.f[f1].indexOf(vi), off.get(f2) + m.f[f2].indexOf(vi));
      fdsu.set(ff(f1), ff(f2));
    }
    const groups = new Map();
    for (const fi of list) {
      const r = ff(fi);
      if (!groups.has(r)) groups.set(r, []);
      groups.get(r).push(fi);
    }
    const isl = [];
    const failed = [];
    for (const gf of groups.values()) {
      const lid = new Map();
      const vpos = [];
      const loc = (fi, vi) => {
        const r = find(off.get(fi) + m.f[fi].indexOf(vi));
        if (!lid.has(r)) {
          lid.set(r, vpos.length);
          vpos.push(m.v[vi]);
        }
        return lid.get(r);
      };
      const tris = [];
      for (const fi of gf) for (const tr of triOf(m, m.f[fi])) tris.push(tr.map((vi) => loc(fi, vi)));
      const n = vpos.length;
      // 境界(切り口)の頂点 = 1つの三角形にしか属さない辺の両端
      const ec = new Map();
      for (const t of tris) for (let i = 0; i < 3; i++) {
        const a = t[i], b2 = t[(i + 1) % 3];
        const k = a < b2 ? a * n + b2 : b2 * n + a;
        ec.set(k, (ec.get(k) || 0) + 1);
      }
      const bnd = new Set();
      for (const [k, c] of ec) if (c === 1) {
        bnd.add(Math.floor(k / n));
        bnd.add(k % n);
      }
      const bl = [...bnd];
      if (tris.length < 1 || bl.length < 2) {
        failed.push(gf);
        continue;
      }
      const d3 = (a, b2) => Math.hypot(vpos[a][0] - vpos[b2][0], vpos[a][1] - vpos[b2][1], vpos[a][2] - vpos[b2][2]);
      let pa = bl[0];
      for (const v of bl) if (d3(bl[0], v) > d3(bl[0], pa)) pa = v;
      let pb = bl[0];
      for (const v of bl) if (d3(pa, v) > d3(pa, pb)) pb = v;
      const D = Math.max(d3(pa, pb), 1e-9);
      // 三角形ごとの局所2D座標から、LSCM の行を作る
      const rows = [];
      let area3 = 0;
      for (const t of tris) {
        const p1 = vpos[t[0]], p2 = vpos[t[1]], p3 = vpos[t[2]];
        const e1 = sub3(p2, p1), e2 = sub3(p3, p1);
        const l1 = len3(e1);
        if (l1 < 1e-12) continue;
        const ux = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
        const x3 = dot3(e2, ux);
        const y3 = len3(cross3(ux, e2));
        const A = (l1 * y3) / 2;
        if (A < 1e-14) continue;
        area3 += A;
        const q2 = [[0, 0], [l1, 0], [x3, y3]];
        const sc = 1 / Math.sqrt(2 * A);
        const ab = [0, 1, 2].map((j) => {
          const a = (j + 1) % 3, b2 = (j + 2) % 3;
          return [(q2[a][0] - q2[b2][0]) * sc, (q2[a][1] - q2[b2][1]) * sc]; // W_j = (x_{j+1}-x_{j+2}) + i(y_{j+1}-y_{j+2})
        });
        rows.push({ t, ab });
      }
      if (!rows.length) {
        failed.push(gf);
        continue;
      }
      // 変数: u_i = x[i]、v_i = x[n+i]。固定2点を除いて、共役勾配法で解く
      const fixed = new Float64Array(2 * n).fill(NaN);
      fixed[pa] = 0; fixed[n + pa] = 0;
      fixed[pb] = D; fixed[n + pb] = 0;
      const mulA = (x, out) => {
        // 2行ずつ: 実部 = Σ(a u - b v)、虚部 = Σ(b u + a v)
        let k = 0;
        for (const r of rows) {
          let re = 0, im = 0;
          for (let j = 0; j < 3; j++) {
            const vi = r.t[j];
            const [a, b2] = r.ab[j];
            re += a * x[vi] - b2 * x[n + vi];
            im += b2 * x[vi] + a * x[n + vi];
          }
          out[k++] = re;
          out[k++] = im;
        }
      };
      const mulAt = (y, out) => {
        out.fill(0);
        let k = 0;
        for (const r of rows) {
          const re = y[k++], im = y[k++];
          for (let j = 0; j < 3; j++) {
            const vi = r.t[j];
            const [a, b2] = r.ab[j];
            out[vi] += a * re + b2 * im;
            out[n + vi] += -b2 * re + a * im;
          }
        }
      };
      const free = (i) => Number.isNaN(fixed[i]);
      const R = rows.length * 2;
      const tmp = new Float64Array(R);
      const x = new Float64Array(2 * n);
      for (let i = 0; i < 2 * n; i++) if (!free(i)) x[i] = fixed[i];
      // 右辺 b = -Aᵀ A_fixed x_fixed(自由な変数を0にして計算)
      const xf = x.slice();
      for (let i = 0; i < 2 * n; i++) if (free(i)) xf[i] = 0;
      mulA(xf, tmp);
      const bvec = new Float64Array(2 * n);
      mulAt(tmp, bvec);
      for (let i = 0; i < 2 * n; i++) bvec[i] = free(i) ? -bvec[i] : 0;
      const diag = new Float64Array(2 * n);
      for (const r of rows) for (let j = 0; j < 3; j++) {
        const [a, b2] = r.ab[j];
        diag[r.t[j]] += a * a + b2 * b2;
        diag[n + r.t[j]] += a * a + b2 * b2;
      }
      const applyN = (p, out) => {
        const pf = p.slice();
        for (let i = 0; i < 2 * n; i++) if (!free(i)) pf[i] = 0;
        mulA(pf, tmp);
        mulAt(tmp, out);
        for (let i = 0; i < 2 * n; i++) if (!free(i)) out[i] = 0;
      };
      // 初期値: 固定点以外は 0 だと崩れやすいので、局所座標の平面投影で初期化
      {
        const nrm = norm3(rows.reduce((s2, r) => { const nn = cross3(sub3(vpos[r.t[1]], vpos[r.t[0]]), sub3(vpos[r.t[2]], vpos[r.t[0]])); return [s2[0] + nn[0], s2[1] + nn[1], s2[2] + nn[2]]; }, [0, 0, 0]));
        const ax = norm3(Math.abs(nrm[1]) < 0.9 ? cross3([0, 1, 0], nrm) : cross3([1, 0, 0], nrm));
        const ay = cross3(nrm, ax);
        for (let i = 0; i < n; i++) {
          if (free(i)) x[i] = dot3(vpos[i], ax) - dot3(vpos[pa], ax);
          if (free(n + i)) x[n + i] = dot3(vpos[i], ay) - dot3(vpos[pa], ay);
        }
      }
      const r0 = new Float64Array(2 * n);
      applyN(x, r0);
      for (let i = 0; i < 2 * n; i++) r0[i] = free(i) ? bvec[i] - r0[i] : 0;
      const z = new Float64Array(2 * n);
      const pvec = new Float64Array(2 * n);
      const Ap = new Float64Array(2 * n);
      for (let i = 0; i < 2 * n; i++) {
        z[i] = free(i) ? r0[i] / (diag[i] || 1) : 0;
        pvec[i] = z[i];
      }
      let rz = 0, bn = 0;
      for (let i = 0; i < 2 * n; i++) {
        rz += r0[i] * z[i];
        bn += bvec[i] * bvec[i];
      }
      const maxIt = Math.min(3000, 20 * Math.round(Math.sqrt(2 * n)) + 200);
      for (let it = 0; it < maxIt && rz > 1e-18 * Math.max(bn, 1e-12); it++) {
        applyN(pvec, Ap);
        let pAp = 0;
        for (let i = 0; i < 2 * n; i++) pAp += pvec[i] * Ap[i];
        if (pAp < 1e-30) break;
        const al = rz / pAp;
        let rz2 = 0;
        for (let i = 0; i < 2 * n; i++) {
          x[i] += al * pvec[i];
          r0[i] -= al * Ap[i];
          z[i] = free(i) ? r0[i] / (diag[i] || 1) : 0;
          rz2 += r0[i] * z[i];
        }
        const be = rz2 / rz;
        rz = rz2;
        for (let i = 0; i < 2 * n; i++) pvec[i] = z[i] + be * pvec[i];
      }
      // 向きがひっくり返っていたら、u を反転。島の大きさは、3D の面積に合わせる
      let sa = 0;
      for (const r of rows) {
        const a = r.t[0], b2 = r.t[1], c = r.t[2];
        sa += ((x[b2] - x[a]) * (x[n + c] - x[n + a]) - (x[c] - x[a]) * (x[n + b2] - x[n + a])) / 2;
      }
      if (!Number.isFinite(sa) || Math.abs(sa) < 1e-14) {
        failed.push(gf);
        continue;
      }
      const flip = sa < 0 ? -1 : 1;
      const s = Math.sqrt(area3 / Math.abs(sa));
      const U = (i) => [x[i] * flip * s, x[n + i] * s];
      const cornerLocal = (fi, vi) => lid.get(find(off.get(fi) + m.f[fi].indexOf(vi)));
      isl.push({ faces: gf, c: gf.map((fi) => m.f[fi].map((vi) => U(cornerLocal(fi, vi)))) });
    }
    return { isl, failed };
  }
  // シームで展開する。切り口のない島(閉じた形でシームなし)は展開できないので、スマートUV投影で代わりにする。戻り値 { uv, fallback(代わりにした面の数) }
  function uvUnwrapFull(m, faces, seam) {
    const r = uvUnwrap(m, faces, seam);
    const isl = r.isl.slice();
    let fb = 0;
    for (const gf of r.failed) {
      fb += gf.length;
      isl.push(...smartIslands(m, gf, 66));
    }
    return { uv: islandsToUV(m, packIslands(isl), uvBase(m, faces)), fallback: fb };
  }

  // ---- 形が変わったときの UV・シームの引き継ぎ(編集の操作の前後) ----
  // 変わらなかった面は、頂点の位置でそのまま写す。新しくできた面は、いちばん近い元の面の上へ投影して、その面のUVの伸び方で求める。
  const pkey = (p) => Math.round(p[0] * 1e5) + ',' + Math.round(p[1] * 1e5) + ',' + Math.round(p[2] * 1e5);
  // 辺の属性(シャープ・クリース・ベベルの重み)を、形が変わったあとのメッシュへ引き継ぐ。
  // 頂点番号が同じならそのまま、違えば「両端の位置が同じ辺」へ移す。分けられた辺(両端が元の辺の上にある)にも引き継ぐ
  const EDGE_ATTRS = ['sharp', 'crease', 'bw'];
  function edgeAttrTransfer(old, nw) {
    if (nw === old || nw._attrSet) return;
    const has = EDGE_ATTRS.filter((n) => old[n] && old[n].size);
    if (!has.length) {
      for (const n of EDGE_ATTRS) nw[n] = null;
      return;
    }
    if (nw.f.length === old.f.length && nw.v.length === old.v.length && nw.f.every((f, i) => f.length === old.f[i].length && f.every((v, k) => v === old.f[i][k]))) {
      for (const n of EDGE_ATTRS) nw[n] = old[n] || null;
      return;
    }
    const nt = topo(nw);
    const at = new Map();
    nw.v.forEach((P, i) => {
      const k = pkey(P);
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(i);
    });
    const nEdges = [...nt.edges.values()];
    for (const n of EDGE_ATTRS) {
      if (!has.includes(n)) {
        nw[n] = null;
        continue;
      }
      const isSet = old[n] instanceof Set;
      const out = isSet ? new Set() : new Map();
      const put = (k, val) => (isSet ? out.add(k) : out.set(k, val));
      const entries = isSet ? [...old[n]].map((k) => [k, 1]) : [...old[n]];
      const miss = [];
      for (const [k, val] of entries) {
        const la = at.get(pkey(old.v[ekA(k)])), lb = at.get(pkey(old.v[ekB(k)]));
        let ok = false;
        if (la && lb) for (const x of la) for (const y of lb) if (x !== y && nt.edges.has(ek(x, y))) { put(ek(x, y), val); ok = true; }
        if (!ok) miss.push([k, val]);
      }
      // 辺が分けられた場合: 新しい辺の両端が、元の辺の線分の上にあれば同じ値にする
      if (miss.length && miss.length * nEdges.length <= 4e6) {
        for (const [k, val] of miss) {
          const A = old.v[ekA(k)], B = old.v[ekB(k)];
          const d = sub3(B, A), L2 = dot3(d, d);
          if (L2 < 1e-20) continue;
          const tol = Math.sqrt(L2) * 1e-4;
          const on = (P) => {
            const t = dot3(sub3(P, A), d) / L2;
            if (t < -1e-4 || t > 1 + 1e-4) return false;
            const q2 = [A[0] + d[0] * t - P[0], A[1] + d[1] * t - P[1], A[2] + d[2] * t - P[2]];
            return len3(q2) <= tol;
          };
          for (const e of nEdges) if (!(isSet ? out.has(e.k) : out.has(e.k)) && on(nw.v[e.a]) && on(nw.v[e.b])) put(e.k, val);
        }
      }
      nw[n] = out.size ? out : null;
    }
  }
  function uvTransfer(old, nw) {
    const r = uvTransfer0(old, nw);
    edgeAttrTransfer(old, nw);
    return r;
  }
  function uvTransfer0(old, nw) {
    if (nw === old) return nw;
    const oldUV = old.uv && old.uv.length === old.f.length ? old.uv : null;
    const oldSeam = old.seam && old.seam.size ? old.seam : null;
    if (!oldUV && !oldSeam) {
      nw.uv = null;
      nw.seam = null;
      return nw;
    }
    // 面の頂点番号が全部同じなら、そのまま引き継ぐ(移動・シェード変更など)
    if (nw.f.length === old.f.length && nw.v.length === old.v.length && nw.f.every((f, i) => f.length === old.f[i].length && f.every((v, k) => v === old.f[i][k]))) {
      nw.uv = old.uv;
      nw.seam = old.seam;
      return nw;
    }
    // 古い頂点の位置 → 面の置き場
    const vAt = new Map();
    const ot = topo(old);
    old.v.forEach((p, i) => {
      const k = pkey(p);
      if (!vAt.has(k)) vAt.set(k, []);
      vAt.get(k).push(i);
    });
    const fKey = (m, f) => f.map((v) => pkey(m.v[v])).sort().join('|');
    const oldFace = new Map();
    old.f.forEach((f, fi) => oldFace.set(fKey(old, f), fi));
    // 近い面を探すための格子(面の中心)
    const cen = old.f.map((_, fi) => faceCenter(old, fi));
    let size = 0;
    for (const f of old.f) for (const v of f) for (const w of f) size = Math.max(size, Math.abs(old.v[v][0] - old.v[w][0]) + Math.abs(old.v[v][1] - old.v[w][1]) + Math.abs(old.v[v][2] - old.v[w][2]));
    const cell = Math.max(size, 1e-6);
    const grid = new Map();
    const gk = (c) => Math.floor(c[0] / cell) + ',' + Math.floor(c[1] / cell) + ',' + Math.floor(c[2] / cell);
    cen.forEach((c, fi) => {
      const k = gk(c);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(fi);
    });
    const near = (c) => {
      const cx = Math.floor(c[0] / cell), cy = Math.floor(c[1] / cell), cz = Math.floor(c[2] / cell);
      const r = [];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        const l = grid.get(cx + dx + ',' + (cy + dy) + ',' + (cz + dz));
        if (l) r.push(...l);
      }
      return r;
    };
    const uv = [];
    for (let fi = 0; fi < nw.f.length; fi++) {
      const f = nw.f[fi];
      if (!oldUV) {
        uv.push(null);
        continue;
      }
      // 1) 同じ位置の頂点でできた面があれば、角ごとにそのまま写す
      const same = oldFace.get(fKey(nw, f));
      if (same != null && oldUV[same]) {
        const of = old.f[same];
        const used = new Set();
        const c = f.map((v) => {
          const k = pkey(nw.v[v]);
          for (let j = 0; j < of.length; j++) if (!used.has(j) && pkey(old.v[of[j]]) === k) {
            used.add(j);
            return oldUV[same][j].slice();
          }
          return null;
        });
        if (c.every(Boolean)) {
          uv.push(c);
          continue;
        }
      }
      // 2) 新しい面: 法線が近くて一番近い元の面へ投影し、その面の三角形のUVの伸び方で求める
      const fc = faceCenter(nw, fi);
      const fnn = faceNormal(nw, fi);
      let cand = near(fc);
      if (!cand.length) cand = old.f.map((_, i) => i);
      let best = -1, bd = Infinity;
      for (const oi of cand) {
        if (!oldUV[oi]) continue;
        const d = Math.hypot(cen[oi][0] - fc[0], cen[oi][1] - fc[1], cen[oi][2] - fc[2]);
        const sc = d * (2 - Math.max(0, dot3(fnn, faceNormal(old, oi)))); // 向きが違う面は遠いものとして扱う
        if (sc < bd) {
          bd = sc;
          best = oi;
        }
      }
      if (best < 0) {
        uv.push(null);
        continue;
      }
      const of = old.f[best];
      const trs = triOf(old, of);
      const pick = (p) => {
        let bt = null, bdist = Infinity;
        for (const tr of trs) {
          const a = old.v[tr[0]], b2 = old.v[tr[1]], c2 = old.v[tr[2]];
          const nn = cross3(sub3(b2, a), sub3(c2, a));
          const A2 = dot3(nn, nn);
          if (A2 < 1e-24) continue;
          const w = sub3(p, a);
          const l2 = dot3(cross3(sub3(b2, a), w), nn) / A2; // 重心座標(平面への投影)
          const l1 = dot3(cross3(w, sub3(c2, a)), nn) / A2;
          const l0 = 1 - l1 - l2;
          const out = Math.max(0, -l0, -l1, -l2); // 三角形の外へどれだけ出ているか
          if (out < bdist) {
            bdist = out;
            bt = [tr, l0, l1, l2];
          }
        }
        if (!bt) return null;
        const [tr, l0, l1, l2] = bt;
        const cu = (vi) => oldUV[best][of.indexOf(vi)];
        const u0 = cu(tr[0]), u1 = cu(tr[1]), u2 = cu(tr[2]);
        return [u0[0] * l0 + u1[0] * l1 + u2[0] * l2, u0[1] * l0 + u1[1] * l1 + u2[1] * l2];
      };
      const c = f.map((v) => pick(nw.v[v]));
      uv.push(c.every(Boolean) ? c : null);
    }
    nw.uv = uv;
    // シーム: 両端が、元のシームの両端と同じ位置にある辺だけ引き継ぐ
    if (oldSeam) {
      const keys = new Set();
      for (const k of oldSeam) keys.add(pkey(old.v[ekA(k)]) + '>' + pkey(old.v[ekB(k)]));
      const s2 = new Set();
      for (const ed of topo(nw).edges.values()) {
        const a = pkey(nw.v[ed.a]), b2 = pkey(nw.v[ed.b]);
        if (keys.has(a + '>' + b2) || keys.has(b2 + '>' + a)) s2.add(ed.k);
      }
      nw.seam = s2;
    } else nw.seam = null;
    return nw;
  }

  // ---- 基本形の初期UV(位置と法線から決めるので、面の向きが変わっても同じ) ----
  function uvDefault(m, kind) {
    if (kind === 'plane') return buildUV(m, (fi, P) => P.map((p) => [(p[0] + 1) / 2, (p[2] + 1) / 2]));
    if (kind === 'sphere') return uvSphere(m);
    if (kind === 'torus') {
      const R = 1;
      return buildUV(m, (fi, P) => {
        const us = wrapU(P.map((p) => Math.atan2(p[2], p[0]) / (Math.PI * 2) + 0.5));
        const vs = wrapU(P.map((p) => Math.atan2(p[1], Math.hypot(p[0], p[2]) - R) / (Math.PI * 2) + 0.5));
        return P.map((_, i) => [us[i], vs[i]]);
      });
    }
    if (kind === 'cylinder' || kind === 'cone') {
      // 側面は下半分(v 0〜0.5)、ふたは上半分に丸く並べる
      const cap = kind === 'cylinder' ? [[0.25, 0.75, 0.24, -1], [0.75, 0.75, 0.24, 1]] : [[0.5, 0.75, 0.24, -1]];
      return buildUV(m, (fi, P, n) => {
        if (Math.abs(n[1]) > 0.99) {
          const c = cap.find((q2) => q2[3] === (n[1] < 0 ? -1 : 1)) || cap[0];
          return P.map((p) => [c[0] + p[0] * c[2], c[1] + (n[1] < 0 ? p[2] : -p[2]) * c[2]]);
        }
        const us = wrapU(P.map((p) => Math.atan2(p[2], p[0]) / (Math.PI * 2) + 0.5));
        const ok = us.filter((_, i) => Math.hypot(P[i][0], P[i][2]) > 1e-6);
        const avg = ok.length ? ok.reduce((a, b2) => a + b2, 0) / ok.length : 0.5;
        return P.map((p, i) => [Math.hypot(p[0], p[2]) > 1e-6 ? us[i] : avg, ((p[1] + 1) / 2) * 0.5]);
      });
    }
    return uvCube(m); // 立方体ほか
  }

  /* ============================ 5c. 編集の操作(メッシュ → 新しいメッシュ) ============================ */
  // どの操作も「元のメッシュと選択」を受け取り、元は書き換えずに { m: 新しいメッシュ, es: 新しい選択 } か { err: 理由 } を返す。
  // 選択 es は { v: 頂点の番号の集合, e: 辺のキーの集合, f: 面の番号の集合 }。
  const vkey = (a, b) => a * EK + b; // 向きつきの辺(a→b)

  // 選択の整合を取る。選択モードの「本体」の集合から、残り2つを求める
  function flushSel(m, es, mode) {
    const t = topo(m);
    const nv = m.v.length, nfc = m.f.length;
    if (mode === 'v') {
      es.v = new Set([...es.v].filter((i) => i < nv));
      es.e = new Set();
      es.f = new Set();
      for (const e of t.edges.values()) if (es.v.has(e.a) && es.v.has(e.b)) es.e.add(e.k);
      m.f.forEach((f, i) => {
        if (f.every((v) => es.v.has(v))) es.f.add(i);
      });
    } else if (mode === 'e') {
      es.e = new Set([...es.e].filter((k) => t.edges.has(k)));
      es.v = new Set();
      es.f = new Set();
      for (const k of es.e) {
        es.v.add(ekA(k));
        es.v.add(ekB(k));
      }
      m.f.forEach((f, i) => {
        if (f.every((v, j) => es.e.has(ek(v, f[(j + 1) % f.length])))) es.f.add(i);
      });
    } else {
      es.f = new Set([...es.f].filter((i) => i < nfc));
      es.v = new Set();
      es.e = new Set();
      for (const i of es.f) {
        const f = m.f[i];
        f.forEach((v, j) => {
          es.v.add(v);
          es.e.add(ek(v, f[(j + 1) % f.length]));
        });
      }
    }
    return es;
  }
  // 面の集合から、3つの集合をそろえて作る
  function selFromFaces(m, faces) {
    const es = emptyES();
    for (const i of faces) {
      const f = m.f[i];
      es.f.add(i);
      f.forEach((v, j) => {
        es.v.add(v);
        es.e.add(ek(v, f[(j + 1) % f.length]));
      });
    }
    return es;
  }
  function selFromEdges(keys) {
    const es = emptyES();
    for (const k of keys) {
      es.e.add(k);
      es.v.add(ekA(k));
      es.v.add(ekB(k));
    }
    return es;
  }

  // 後始末: 重なった頂点を消した面・3頂点未満の面・使われていない頂点をなくす。dedupe=同じ頂点の組の面も1つに
  function tidy(m, dedupe) {
    const nf = [], nsm = [];
    const fmap = new Int32Array(m.f.length).fill(-1);
    const seen = new Set();
    m.f.forEach((f, i) => {
      const g = [];
      for (const v of f) if (!g.length || g[g.length - 1] !== v) g.push(v);
      while (g.length > 1 && g[0] === g[g.length - 1]) g.pop();
      if (g.length < 3 || new Set(g).size !== g.length) return;
      if (dedupe) {
        const key = g.slice().sort((a, b) => a - b).join(',');
        if (seen.has(key)) return;
        seen.add(key);
      }
      fmap[i] = nf.length;
      nf.push(g);
      nsm.push(m.sm[i]);
    });
    const used = new Uint8Array(m.v.length);
    for (const f of nf) for (const v of f) used[v] = 1;
    const vmap = new Int32Array(m.v.length).fill(-1);
    const nv = [];
    m.v.forEach((p, i) => {
      if (used[i]) {
        vmap[i] = nv.length;
        nv.push(p);
      }
    });
    return { m: mkEM(nv, nf.map((f) => f.map((v) => vmap[v])), nsm), vmap, fmap };
  }
  function remapSel(es, vmap, fmap) {
    const o = emptyES();
    for (const v of es.v) if (vmap[v] >= 0) o.v.add(vmap[v]);
    for (const k of es.e) {
      const a = vmap[ekA(k)], b = vmap[ekB(k)];
      if (a >= 0 && b >= 0) o.e.add(ek(a, b));
    }
    for (const f of es.f) if (fmap[f] >= 0) o.f.add(fmap[f]);
    return o;
  }

  // ---- 選択の操作(mode = 'v' | 'e' | 'f') ----
  function selAll(m) {
    const es = emptyES();
    m.v.forEach((_, i) => es.v.add(i));
    for (const k of topo(m).edges.keys()) es.e.add(k);
    m.f.forEach((_, i) => es.f.add(i));
    return es;
  }
  function selInvert(m, es, mode) {
    const o = emptyES();
    if (mode === 'v') m.v.forEach((_, i) => !es.v.has(i) && o.v.add(i));
    else if (mode === 'e') for (const k of topo(m).edges.keys()) !es.e.has(k) && o.e.add(k);
    else m.f.forEach((_, i) => !es.f.has(i) && o.f.add(i));
    return flushSel(m, o, mode);
  }
  function selMore(m, es, mode) {
    const t = topo(m);
    const o = copyES(es);
    if (mode === 'v') {
      for (const e of t.edges.values()) {
        if (es.v.has(e.a)) o.v.add(e.b);
        if (es.v.has(e.b)) o.v.add(e.a);
      }
    } else if (mode === 'e') {
      for (const e of t.edges.values()) if (es.v.has(e.a) || es.v.has(e.b)) o.e.add(e.k);
    } else {
      m.f.forEach((f, i) => f.some((v) => es.v.has(v)) && o.f.add(i));
    }
    return flushSel(m, o, mode);
  }
  function selLess(m, es, mode) {
    const t = topo(m);
    const o = copyES(es);
    if (mode === 'v') {
      for (const e of t.edges.values()) {
        if (es.v.has(e.a) && !es.v.has(e.b)) o.v.delete(e.a);
        if (es.v.has(e.b) && !es.v.has(e.a)) o.v.delete(e.b);
      }
      // 面に囲まれていても、選択していない面に接する角を外す
      m.f.forEach((f, i) => {
        if (!es.f.has(i)) for (const v of f) if (es.v.has(v) && f.some((w) => !es.v.has(w))) o.v.delete(v);
      });
    } else if (mode === 'e') {
      for (const e of t.edges.values()) {
        if (!es.e.has(e.k)) {
          if (es.v.has(e.a)) for (const x of t.ve[e.a]) o.e.delete(x.k);
          if (es.v.has(e.b)) for (const x of t.ve[e.b]) o.e.delete(x.k);
        }
      }
    } else {
      m.f.forEach((f, i) => {
        if (!es.f.has(i)) for (const v of f) for (const j of t.vf[v]) o.f.delete(j);
      });
    }
    return flushSel(m, o, mode);
  }
  // つながっている部分を丸ごと選ぶ
  function selLinked(m, es, mode) {
    const t = topo(m);
    const seen = new Set();
    const st = [...es.v];
    for (const v of st) seen.add(v);
    while (st.length) {
      const v = st.pop();
      for (const e of t.ve[v]) {
        const w = e.a === v ? e.b : e.a;
        if (!seen.has(w)) {
          seen.add(w);
          st.push(w);
        }
      }
    }
    const o = emptyES();
    if (mode === 'v') o.v = seen;
    else if (mode === 'e') {
      for (const e of t.edges.values()) if (seen.has(e.a)) o.e.add(e.k);
    } else m.f.forEach((f, i) => seen.has(f[0]) && o.f.add(i));
    return flushSel(m, o, mode);
  }
  // 辺ループ: 四角形だけの交点(4本の辺が集まる頂点)は直進、境界の辺は境界に沿って進む
  function loopOf(m, startKey) {
    const t = topo(m);
    const out = new Set([startKey]);
    const e0 = t.edges.get(startKey);
    if (!e0) return out;
    const walk = (from, v) => {
      let cur = from;
      let at = v;
      for (let guard = 0; guard < 100000; guard++) {
        const ve = t.ve[at];
        let nx = null;
        if (cur.fs.length === 1) {
          const bs = ve.filter((x) => x !== cur && x.fs.length === 1);
          if (bs.length === 1) nx = bs[0];
        } else if (ve.length === 4 && ve.every((x) => x.fs.length === 2)) {
          const c = ve.filter((x) => x !== cur && !x.fs.some((f) => cur.fs.includes(f)));
          if (c.length === 1) nx = c[0];
        }
        if (!nx || out.has(nx.k)) return;
        out.add(nx.k);
        at = nx.a === at ? nx.b : nx.a;
        cur = nx;
      }
    };
    walk(e0, e0.a);
    walk(e0, e0.b);
    return out;
  }
  // 辺リング: 四角形をまたいで、向かい合う辺をたどる。戻り値 { quads: [{f, i(入る辺), o(出る辺), p(入る辺のA頂点)}], edges: キー集合, closed }
  function ringOf(m, startKey) {
    const t = topo(m);
    const e0 = t.edges.get(startKey);
    if (!e0) return null;
    const A = new Map([[startKey, e0.a]]);
    const quads = [];
    const used = new Set();
    let closed = false;
    for (const f0 of e0.fs.slice(0, 2)) {
      let f = f0;
      let inE = e0;
      const dirQuads = [];
      for (let guard = 0; guard < 100000; guard++) {
        const face = m.f[f];
        if (face.length !== 4 || used.has(f)) break;
        const p = A.get(inE.k);
        const q = inE.a === p ? inE.b : inE.a;
        const ip = face.indexOf(p);
        const iq = face.indexOf(q);
        if (ip < 0 || iq < 0) break;
        // 向かい側の辺
        const ni = (ip + 2) % 4 === iq || (ip + 1) % 4 === iq ? 0 : 0; // 未使用(形を保つため)
        void ni;
        const adj = (x) => (face[(x + 1) % 4] !== q && face[(x + 1) % 4] !== p ? x + 1 : x + 3) % 4; // x の隣のうち p,q でないほう
        const pa = face[adj(ip)];
        const qa = face[adj(iq)];
        if (pa === qa || pa === q || qa === p) break;
        const outK = ek(pa, qa);
        const outE = t.edges.get(outK);
        if (!outE) break;
        if (A.has(outK) && A.get(outK) !== pa) return { err: 'リングがねじれていて、切れません' };
        A.set(outK, pa);
        used.add(f);
        dirQuads.push({ f, i: inE.k, o: outK, p });
        const nf = outE.fs.length === 2 ? outE.fs.find((x) => x !== f) : -1;
        if (nf < 0) break;
        if (nf === f0 && dirQuads.length > 1 && outK === startKey) {
          closed = true;
          break;
        }
        f = nf;
        inE = outE;
        if (outK === startKey) {
          closed = true;
          break;
        }
      }
      quads.push(...dirQuads);
      if (closed) break;
    }
    const edges = new Set([startKey]);
    for (const q of quads) {
      edges.add(q.i);
      edges.add(q.o);
    }
    return { quads, edges, A, closed };
  }

  // ---- メッシュの操作 ----
  // 削除。kind: 'v' 頂点(その頂点を使う面も消える) / 'e' 辺(その辺を使う面も消える) / 'f' 面
  function opDelete(m0, es, kind) {
    const m = cloneEM(m0);
    const kill = new Set();
    m.f.forEach((f, i) => {
      if (kind === 'f') {
        if (es.f.has(i)) kill.add(i);
      } else if (kind === 'v') {
        if (f.some((v) => es.v.has(v))) kill.add(i);
      } else if (f.some((v, j) => es.e.has(ek(v, f[(j + 1) % f.length])))) kill.add(i);
    });
    if (!kill.size) return { err: '削除するものがありません(選択を確認してください)' };
    m.f = m.f.map((f, i) => (kill.has(i) ? [] : f));
    const r = tidy(m);
    return { m: r.m, es: emptyES() };
  }

  // 面の集まりを1つの多角形にまとめる。外周が1本の輪にならないとき null
  function mergeRegion(m, idx) {
    const has = new Set();
    for (const i of idx) {
      const f = m.f[i];
      for (let j = 0; j < f.length; j++) has.add(vkey(f[j], f[(j + 1) % f.length]));
    }
    const out = new Map();
    for (const i of idx) {
      const f = m.f[i];
      for (let j = 0; j < f.length; j++) {
        const a = f[j], b = f[(j + 1) % f.length];
        if (!has.has(vkey(b, a))) {
          if (out.has(a)) return null;
          out.set(a, b);
        }
      }
    }
    if (!out.size) return null;
    const start = out.keys().next().value;
    const poly = [start];
    let cur = out.get(start);
    while (cur !== start) {
      if (poly.length > out.size) return null;
      poly.push(cur);
      cur = out.get(cur);
      if (cur === undefined) return null;
    }
    return poly.length === out.size && poly.length >= 3 ? poly : null;
  }
  function applyMerge(m, groups) {
    // groups: 面の番号の配列の配列。各グループを最初の面の位置の1枚にする
    for (const g of groups) {
      const poly = mergeRegion(m, g);
      if (!poly) return false;
      m.f[g[0]] = poly;
      for (let i = 1; i < g.length; i++) m.f[g[i]] = [];
    }
    return true;
  }
  function facesGroups(m, faces) {
    // 辺でつながった面ごとにグループ分け
    const t = topo(m);
    const left = new Set(faces);
    const groups = [];
    while (left.size) {
      const s = left.values().next().value;
      left.delete(s);
      const g = [s];
      for (let k = 0; k < g.length; k++) {
        const f = m.f[g[k]];
        for (let j = 0; j < f.length; j++) {
          const e = t.edges.get(ek(f[j], f[(j + 1) % f.length]));
          for (const x of e.fs) if (left.has(x)) {
            left.delete(x);
            g.push(x);
          }
        }
      }
      groups.push(g);
    }
    return groups;
  }
  // 溶解。kind: 'v' 頂点 / 'e' 辺 / 'f' 面
  function opDissolve(m0, es, kind, straightOnly) {
    const m = cloneEM(m0);
    const t = topo(m);
    if (kind === 'f') {
      const faces = [...es.f];
      if (!faces.length) return { err: '溶解する面を選んでください' };
      const groups = facesGroups(m, faces).filter((g) => g.length > 1);
      if (!groups.length) return { err: '2枚以上のつながった面を選んでください(1枚だけでは溶解できません)' };
      if (!applyMerge(m, groups)) return { err: '外周が1つの輪にならない(穴ができる・全体が閉じている)ため、溶解できません' };
      const r = tidy(m);
      return { m: r.m, es: selFromFaces(r.m, groups.map((g) => r.fmap[g[0]]).filter((x) => x >= 0)) };
    }
    if (kind === 'e') {
      const pairs = [];
      const ends = new Set();
      for (const k of es.e) {
        const e = t.edges.get(k);
        if (e && e.fs.length === 2) {
          pairs.push(e.fs);
          ends.add(e.a);
          ends.add(e.b);
        }
      }
      if (!pairs.length) return { err: '溶解できる辺がありません(両側に面がある辺を選んでください)' };
      const par = new Map();
      const find = (x) => {
        while (par.get(x) !== x) x = par.get(x);
        return x;
      };
      for (const [a, b] of pairs) {
        if (!par.has(a)) par.set(a, a);
        if (!par.has(b)) par.set(b, b);
        par.set(find(a), find(b));
      }
      const gm = new Map();
      for (const x of par.keys()) {
        const r = find(x);
        if (!gm.has(r)) gm.set(r, []);
        gm.get(r).push(x);
      }
      const groups = [...gm.values()];
      if (!applyMerge(m, groups)) return { err: '外周が1つの輪にならないため、溶解できません' };
      cleanValence2(m, ends, groups.map((g) => g[0]), straightOnly);
      const r = tidy(m);
      return { m: r.m, es: selFromFaces(r.m, groups.map((g) => r.fmap[g[0]]).filter((x) => x >= 0)) };
    }
    // 頂点
    let done = 0;
    let cur = m;
    const verts = [...es.v].sort((a, b) => b - a);
    for (const v of verts) {
      const tt = topo(cur);
      const ve = tt.ve[v];
      if (!ve || !ve.length) continue;
      if (ve.every((e) => e.fs.length === 2) && ve.length >= 3) {
        const g = tt.vf[v].slice();
        const poly = mergeRegion(cur, g);
        if (!poly) continue;
        cur.f[g[0]] = poly;
        for (let i = 1; i < g.length; i++) cur.f[g[i]] = [];
        cur._t = null;
        done++;
      } else if (ve.length === 2) {
        const fs = tt.vf[v];
        if (fs.some((i) => cur.f[i].length <= 3)) continue;
        for (const i of fs) cur.f[i] = cur.f[i].filter((x) => x !== v);
        cur._t = null;
        done++;
      }
    }
    if (!done) return { err: '溶解できる頂点がありません' };
    const r = tidy(cur);
    return { m: r.m, es: emptyES() };
  }
  // 溶解のあとに残った「辺が2本だけの頂点」を、面の輪郭から外す(直線の途中に点が残らないように)
  function cleanValence2(m, cand, keepFaces, straightOnly) {
    m._t = null;
    const t = topo(m);
    for (const v of cand) {
      const ve = t.ve[v];
      if (!ve || ve.length !== 2) continue;
      const fs = t.vf[v];
      if (!fs.length || fs.some((i) => m.f[i].length <= 3)) continue;
      if (straightOnly) {
        // 限定溶解など: まっすぐな点だけ消す(角の点は残す)
        const o = ve.map((e) => m.v[e.a === v ? e.b : e.a]);
        const u = sub3(o[0], m.v[v]), w = sub3(o[1], m.v[v]);
        if (len3(cross3(u, w)) > 1e-6 * len3(u) * len3(w)) continue;
      }
      for (const i of fs) m.f[i] = m.f[i].filter((x) => x !== v);
    }
    m._t = null;
    void keepFaces;
  }

  // 結合。kind: 'center'(選択した頂点すべてを中心へ) / 'collapse'(辺でつながった塊ごとに中心へ) / 'dist'(距離がしきい値以下の頂点どうし)
  function opMerge(m0, es, kind, thr) {
    const m = cloneEM(m0);
    const sel = [...es.v];
    if (sel.length < 2) return { err: '2つ以上の頂点を選んでください' };
    const map = m.v.map((_, i) => i);
    const groups = [];
    if (kind === 'center') groups.push(sel);
    else if (kind === 'collapse') {
      const par = new Map(sel.map((v) => [v, v]));
      const find = (x) => {
        while (par.get(x) !== x) x = par.get(x);
        return x;
      };
      let any = false;
      for (const k of es.e) {
        const a = ekA(k), b = ekB(k);
        if (par.has(a) && par.has(b)) {
          par.set(find(a), find(b));
          any = true;
        }
      }
      if (!any) return { err: '辺でつながった頂点を選んでください' };
      const gm = new Map();
      for (const v of sel) {
        const r = find(v);
        if (!gm.has(r)) gm.set(r, []);
        gm.get(r).push(v);
      }
      for (const g of gm.values()) if (g.length > 1) groups.push(g);
    } else {
      const h = Math.max(thr, 1e-9);
      const cell = new Map();
      const par = new Map(sel.map((v) => [v, v]));
      const find = (x) => {
        while (par.get(x) !== x) x = par.get(x);
        return x;
      };
      const ck = (x, y, z) => x + ',' + y + ',' + z;
      for (const v of sel) {
        const p = m.v[v];
        const cx = Math.floor(p[0] / h), cy = Math.floor(p[1] / h), cz = Math.floor(p[2] / h);
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dz = -1; dz <= 1; dz++) {
              const l = cell.get(ck(cx + dx, cy + dy, cz + dz));
              if (l) for (const w of l) if (len3(sub3(p, m.v[w])) <= h) par.set(find(v), find(w));
            }
        const key = ck(cx, cy, cz);
        if (!cell.has(key)) cell.set(key, []);
        cell.get(key).push(v);
      }
      const gm = new Map();
      for (const v of sel) {
        const r = find(v);
        if (!gm.has(r)) gm.set(r, []);
        gm.get(r).push(v);
      }
      for (const g of gm.values()) if (g.length > 1) groups.push(g);
      if (!groups.length) return { err: 'しきい値以内に重なっている頂点はありません' };
    }
    const keep = [];
    for (const g of groups) {
      const c = [0, 0, 0];
      for (const v of g) for (let i = 0; i < 3; i++) c[i] += m.v[v][i] / g.length;
      const t = g[0];
      m.v[t] = c;
      for (const v of g) map[v] = t;
      keep.push(t);
    }
    m.f = m.f.map((f) => f.map((v) => map[v]));
    const r = tidy(m, true);
    const o = emptyES();
    for (const t of keep) if (r.vmap[t] >= 0) o.v.add(r.vmap[t]);
    return { m: r.m, es: o };
  }

  // 面を作る(F)。辺が1つの輪になっていればその輪、そうでなければ選択した頂点を角度順に並べて作る
  function opFill(m0, es, camDir) {
    const m = cloneEM(m0);
    const t = topo(m);
    const polys = [];
    // 輪として使える辺(選択した辺で、頂点ごとにちょうど2本)
    const adj = new Map();
    for (const k of es.e) {
      const a = ekA(k), b = ekB(k);
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push(b);
      adj.get(b).push(a);
    }
    const loopOk = adj.size >= 3 && [...adj.values()].every((x) => x.length === 2);
    if (loopOk) {
      const seen = new Set();
      for (const s of adj.keys()) {
        if (seen.has(s)) continue;
        const poly = [s];
        seen.add(s);
        let prev = -1, cur = s;
        for (;;) {
          const nx = adj.get(cur).find((x) => x !== prev) ?? adj.get(cur)[0];
          if (nx === s || seen.has(nx)) break;
          poly.push(nx);
          seen.add(nx);
          prev = cur;
          cur = nx;
        }
        if (poly.length >= 3) polys.push(poly);
      }
    }
    if (!polys.length) {
      const vs = [...es.v];
      if (vs.length < 3) return { err: '3つ以上の頂点(または閉じた辺の輪)を選んでください' };
      const c = [0, 0, 0];
      for (const v of vs) for (let i = 0; i < 3; i++) c[i] += m.v[v][i] / vs.length;
      let nrm = null;
      for (let i = 0; i < vs.length && !nrm; i++)
        for (let j = i + 1; j < vs.length && !nrm; j++)
          for (let k = j + 1; k < vs.length && !nrm; k++) {
            const n = cross3(sub3(m.v[vs[j]], m.v[vs[i]]), sub3(m.v[vs[k]], m.v[vs[i]]));
            if (len3(n) > 1e-9) nrm = norm3(n);
          }
      if (!nrm) return { err: '選んだ頂点が一直線上にあるため、面を作れません' };
      const sortBy = (n) => {
        const u = norm3(Math.abs(n[1]) < 0.9 ? cross3(n, [0, 1, 0]) : cross3(n, [1, 0, 0]));
        const w = cross3(n, u);
        return vs
          .map((v) => {
            const d = sub3(m.v[v], c);
            return { v, a: Math.atan2(dot3(d, w), dot3(d, u)) };
          })
          .sort((x, y) => x.a - y.a)
          .map((x) => x.v);
      };
      let poly = sortBy(nrm);
      nrm = norm3(newell({ v: m.v }, poly)); // 並べ替えた結果で法線を取り直す
      if (len3(nrm) > 0) poly = sortBy(nrm);
      polys.push(poly);
    }
    let added = 0;
    const nf = [];
    for (let poly of polys) {
      // 既存の面と辺を共有していれば、向きがそろうように
      let flip = null;
      for (let i = 0; i < poly.length && flip === null; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const e = t.edges.get(ek(a, b));
        if (e) {
          const g = m.f[e.fs[0]];
          const ia = g.indexOf(a);
          flip = g[(ia + 1) % g.length] === b; // 既存が a→b なら、こちらは b→a にする
        }
      }
      if (flip === null) {
        const n = norm3(newell({ v: m.v }, poly));
        flip = dot3(n, camDir) < 0;
      }
      if (flip) poly = poly.slice().reverse();
      const key = poly.slice().sort((x, y) => x - y).join(',');
      if (m.f.some((f) => f.length === poly.length && f.slice().sort((x, y) => x - y).join(',') === key)) continue;
      nf.push(m.f.length);
      m.f.push(poly);
      m.sm.push(0);
      added++;
    }
    if (!added) return { err: 'その頂点で作れる面は、すでにあります' };
    m._t = null;
    return { m, es: selFromFaces(m, nf) };
  }

  function opFlip(m0, es) {
    if (!es.f.size) return { err: '向きを反転する面を選んでください' };
    const m = cloneEM(m0);
    for (const i of es.f) m.f[i] = m.f[i].slice().reverse();
    return { m, es: copyES(es) };
  }
  // 法線を外向きに(選択した面。つながった面ごとに向きをそろえ、閉じていれば体積、開いていれば中心から見て外側に)
  function opRecalc(m0, es) {
    if (!es.f.size) return { err: '面を選んでください' };
    const m = cloneEM(m0);
    const t = topo(m);
    const groups = facesGroups(m, [...es.f]);
    for (const g of groups) {
      const inG = new Set(g);
      const seen = new Set([g[0]]);
      const st = [g[0]];
      while (st.length) {
        const fi = st.pop();
        const f = m.f[fi];
        for (let j = 0; j < f.length; j++) {
          const a = f[j], b = f[(j + 1) % f.length];
          const e = t.edges.get(ek(a, b));
          for (const x of e.fs) {
            if (x === fi || !inG.has(x) || seen.has(x)) continue;
            const h = m.f[x];
            const ia = h.indexOf(a);
            if (h[(ia + 1) % h.length] === b) m.f[x] = h.slice().reverse(); // 同じ向きなら反転(向かい合っているのが正しい)
            seen.add(x);
            st.push(x);
          }
        }
      }
      let closed = true;
      for (const i of g) {
        const f = m.f[i];
        for (let j = 0; j < f.length; j++) {
          const e = t.edges.get(ek(f[j], f[(j + 1) % f.length]));
          if (!e.fs.every((x) => inG.has(x)) || e.fs.length !== 2) closed = false;
        }
      }
      let score = 0;
      if (closed) {
        for (const i of g) {
          const f = m.f[i];
          for (let j = 1; j < f.length - 1; j++) score += dot3(m.v[f[0]], cross3(m.v[f[j]], m.v[f[j + 1]]));
        }
      } else {
        const c = [0, 0, 0];
        for (const i of g) {
          const fc = faceCenter(m, i);
          for (let q = 0; q < 3; q++) c[q] += fc[q] / g.length;
        }
        for (const i of g) score += dot3(newell(m, m.f[i]), sub3(faceCenter(m, i), c));
      }
      if (score < 0) for (const i of g) m.f[i] = m.f[i].slice().reverse();
    }
    return { m, es: copyES(es) };
  }
  function opShade(m0, es, smooth) {
    if (!es.f.size) return { err: '面を選んでください' };
    const m = cloneEM(m0);
    for (const i of es.f) m.sm[i] = (m.sm[i] & ~1) | (smooth ? 1 : 0);
    return { m, es: copyES(es) };
  }
  function opTriangulate(m0, es) {
    if (!es.f.size) return { err: '三角化する面を選んでください' };
    const m = cloneEM(m0);
    const nf = [], nsm = [], news = [];
    m.f.forEach((f, i) => {
      if (es.f.has(i) && f.length > 3) {
        for (const tr of triOf(m, f)) {
          news.push(nf.length);
          nf.push(tr);
          nsm.push(m.sm[i]);
        }
      } else {
        if (es.f.has(i)) news.push(nf.length);
        nf.push(f);
        nsm.push(m.sm[i]);
      }
    });
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    return { m, es: selFromFaces(m, news) };
  }
  // 頂点をなめらかに(まわりの頂点の平均へ寄せる)
  function opSmooth(m0, es, p) {
    const sel = [...es.v];
    if (!sel.length) return { err: '頂点を選んでください' };
    const m = cloneEM(m0);
    const t = topo(m);
    for (let it = 0; it < p.n; it++) {
      const np = {};
      for (const v of sel) {
        const ve = t.ve[v];
        if (!ve.length) continue;
        const c = [0, 0, 0];
        for (const e of ve) {
          const w = m.v[e.a === v ? e.b : e.a];
          c[0] += w[0] / ve.length;
          c[1] += w[1] / ve.length;
          c[2] += w[2] / ve.length;
        }
        np[v] = m.v[v].map((x, i) => x + (c[i] - x) * p.k);
      }
      for (const v in np) m.v[v] = np[v];
    }
    return { m, es: copyES(es) };
  }

  // 面の押し出し/辺の押し出し。戻り値 nrm: 面のときの平均法線(押し出しを動かす向き)
  function opExtrude(m0, es) {
    const m = cloneEM(m0);
    const t = topo(m);
    if (es.f.size) {
      const sel = es.f;
      const dup = new Map(); // 外周の頂点 → 複製
      const bnd = []; // 外周の辺(面の向きのまま a→b)
      sel.forEach((fi) => {
        const f = m.f[fi];
        for (let j = 0; j < f.length; j++) {
          const a = f[j], b = f[(j + 1) % f.length];
          const e = t.edges.get(ek(a, b));
          if (e.fs.filter((x) => !sel.has(x)).length || e.fs.length === 1) bnd.push([a, b, fi]);
        }
      });
      const nvOf = (v) => {
        if (!dup.has(v)) {
          dup.set(v, m.v.length);
          m.v.push(m.v[v].slice());
        }
        return dup.get(v);
      };
      for (const [a, b] of bnd) {
        nvOf(a);
        nvOf(b);
      }
      const nrm = [0, 0, 0];
      sel.forEach((fi) => {
        const n = newell(m, m.f[fi]);
        for (let i = 0; i < 3; i++) nrm[i] += n[i];
      });
      sel.forEach((fi) => {
        m.f[fi] = m.f[fi].map((v) => (dup.has(v) ? dup.get(v) : v));
      });
      for (const [a, b, fi] of bnd) {
        m.f.push([a, b, dup.get(b), dup.get(a)]);
        m.sm.push(m.sm[fi] & ~1); // 側面は、押し出した面のマテリアルを引き継ぐ
      }
      m._t = null;
      return { m, es: selFromFaces(m, [...sel]), nrm: norm3(nrm) };
    }
    const edges = [...es.e].filter((k) => t.edges.has(k));
    if (edges.length) {
      const dup = new Map();
      const nvOf = (v) => {
        if (!dup.has(v)) {
          dup.set(v, m.v.length);
          m.v.push(m.v[v].slice());
        }
        return dup.get(v);
      };
      const nk = [];
      for (const k of edges) {
        const e = t.edges.get(k);
        let a = e.a, b = e.b;
        // 隣の面が a→b で通っているなら、新しい面は b→a にする
        const g = m.f[e.fs[0]];
        const ia = g.indexOf(a);
        if (g[(ia + 1) % g.length] === b) [a, b] = [b, a];
        const a2 = nvOf(a), b2 = nvOf(b);
        m.f.push([a, b, b2, a2]);
        m.sm.push(m.sm[e.fs[0]] & ~1);
        nk.push(ek(a2, b2));
      }
      m._t = null;
      return { m, es: selFromEdges(nk), nrm: null };
    }
    return { err: '押し出す面または辺を選んでください(頂点だけの押し出しは未対応です)' };
  }

  // 複製(選択した面をコピーして、別の部分として作る)
  function opDuplicate(m0, es) {
    if (!es.f.size) return { err: '複製する面を選んでください(頂点・辺だけの複製は未対応です)' };
    const m = cloneEM(m0);
    const map = new Map();
    const nf = [];
    for (const fi of es.f) {
      const f = m.f[fi].map((v) => {
        if (!map.has(v)) {
          map.set(v, m.v.length);
          m.v.push(m.v[v].slice());
        }
        return map.get(v);
      });
      nf.push(m.f.length);
      m.f.push(f);
      m.sm.push(m0.sm[fi]);
    }
    m._t = null;
    return { m, es: selFromFaces(m, nf) };
  }
  // 分離: 選択した面を別メッシュにする。戻り値 { rest(残るメッシュ), part(取り出したメッシュ) }
  function opSeparate(m0, es) {
    if (!es.f.size) return { err: '分離する面を選んでください' };
    const rest = cloneEM(m0);
    const part = cloneEM(m0);
    rest.f = rest.f.map((f, i) => (es.f.has(i) ? [] : f));
    part.f = part.f.map((f, i) => (es.f.has(i) ? f : []));
    const a = tidy(rest);
    const b = tidy(part);
    if (!a.m.f.length) return { err: 'すべての面を分離すると、元のメッシュが空になります' };
    return { m: a.m, es: emptyES(), part: b.m };
  }

  // 差し込み(Inset)。p: { t: 厚み, d: 深さ, ind: 1=面ごとに個別 }
  function insetRegion(m, sel, t, depth) {
    const tp = topo(m);
    const bnd = []; // 外周の辺 [a, b, 面]
    const bAt = new Map(); // 頂点 → その頂点を通る外周の辺ごとの内向きベクトル
    const inw = (fi, a, b) => {
      const n = faceNormal(m, fi);
      return norm3(cross3(n, norm3(sub3(m.v[b], m.v[a]))));
    };
    let lim = Infinity;
    for (const fi of sel) {
      const f = m.f[fi];
      const c = faceCenter(m, fi);
      for (let j = 0; j < f.length; j++) {
        const a = f[j], b = f[(j + 1) % f.length];
        const e = tp.edges.get(ek(a, b));
        if (e.fs.length === 1 || e.fs.some((x) => !sel.has(x))) {
          bnd.push([a, b, fi]);
          const iv = inw(fi, a, b);
          for (const v of [a, b]) {
            if (!bAt.has(v)) bAt.set(v, []);
            bAt.get(v).push(iv);
          }
          lim = Math.min(lim, Math.abs(dot3(sub3(c, m.v[a]), iv)));
        }
      }
    }
    if (!bnd.length) return false;
    const tt = Math.min(t, lim * 0.98);
    const nv = new Map();
    for (const [v, ivs] of bAt) {
      let d = [0, 0, 0];
      if (ivs.length === 2) {
        const s = [ivs[0][0] + ivs[1][0], ivs[0][1] + ivs[1][1], ivs[0][2] + ivs[1][2]];
        const k = 1 + dot3(ivs[0], ivs[1]);
        d = k > 1e-3 ? [s[0] / k, s[1] / k, s[2] / k] : norm3(s);
      } else {
        for (const iv of ivs) for (let i = 0; i < 3; i++) d[i] += iv[i];
        d = norm3(d);
      }
      const p = m.v[v];
      nv.set(v, m.v.length);
      m.v.push([p[0] + d[0] * tt, p[1] + d[1] * tt, p[2] + d[2] * tt]);
    }
    if (depth) {
      const nn = new Set();
      for (const fi of sel) {
        const n = faceNormal(m, fi);
        for (const v of m.f[fi]) if (nv.has(v) && !nn.has(v)) {
          nn.add(v);
          const q = m.v[nv.get(v)];
          q[0] += n[0] * depth;
          q[1] += n[1] * depth;
          q[2] += n[2] * depth;
        }
      }
    }
    for (const fi of sel) m.f[fi] = m.f[fi].map((v) => (nv.has(v) ? nv.get(v) : v));
    for (const [a, b, bf] of bnd) {
      m.f.push([a, b, nv.get(b), nv.get(a)]);
      m.sm.push(bf != null ? m.sm[bf] & ~1 : 0);
    }
    m._t = null;
    return true;
  }
  function opInset(m0, es, p) {
    if (!es.f.size) return { err: '差し込む面を選んでください' };
    const m = cloneEM(m0);
    if (p.ind) {
      for (const fi of [...es.f]) {
        m._t = null;
        insetRegion(m, new Set([fi]), p.t, p.d);
      }
    } else if (!insetRegion(m, new Set(es.f), p.t, p.d)) return { err: '差し込める外周がありません' };
    return { m, es: selFromFaces(m, [...es.f]) };
  }

  // 分割(Subdivide): 選択した面を、辺ごとに p.n 個の点で区切って細かくする
  function opSubdivide(m0, es, p) {
    if (!es.f.size) return { err: '分割する面を選んでください(頂点・辺の選択では、面がすべて選ばれたものだけが対象です)' };
    const m = cloneEM(m0);
    const N = p.n + 1;
    const cuts = new Map(); // 辺のキー → [a(小さい番号)側から数えた切れ目の頂点]
    const cutOf = (a, b) => {
      const k = ek(a, b);
      if (!cuts.has(k)) {
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const arr = [];
        for (let i = 1; i < N; i++) {
          const t = i / N;
          arr.push(m.v.length);
          m.v.push(m.v[lo].map((x, c) => x + (m.v[hi][c] - x) * t));
        }
        cuts.set(k, arr);
      }
      const arr = cuts.get(k);
      return a < b ? arr : arr.slice().reverse(); // a から b へ向かう順
    };
    for (const fi of es.f) {
      const f = m.f[fi];
      for (let j = 0; j < f.length; j++) cutOf(f[j], f[(j + 1) % f.length]);
    }
    const nf = [], nsm = [], news = [];
    m.f.forEach((f, fi) => {
      const sm = m.sm[fi];
      const edgePts = (a, b) => cutOf(a, b); // 内部で作成済み
      if (!es.f.has(fi)) {
        // 選択していない面: 隣の分割で増えた点を輪郭に差し込む(隙間・T字をなくす)
        const g = [];
        for (let j = 0; j < f.length; j++) {
          const a = f[j], b = f[(j + 1) % f.length];
          g.push(a);
          if (cuts.has(ek(a, b))) g.push(...edgePts(a, b));
        }
        nf.push(g);
        nsm.push(sm);
        return;
      }
      const emit = (face) => {
        news.push(nf.length);
        nf.push(face);
        nsm.push(sm);
      };
      if (f.length === 3) {
        const [a, b, c] = f;
        const ab = edgePts(a, b), bc = edgePts(b, c), ca = edgePts(c, a);
        const P = (i, j) => {
          // 三角形の格子点 (i, j), i + j <= N
          if (i === 0 && j === 0) return a;
          if (i === N && j === 0) return b;
          if (i === 0 && j === N) return c;
          if (j === 0) return ab[i - 1];
          if (i === 0) return ca[N - j - 1]; // a→c の向きに並べる(ca は c→a)
          if (i + j === N) return bc[j - 1];
          const p0 = m.v[a], p1 = m.v[b], p2 = m.v[c];
          const key = 'x' + i + '_' + j;
          if (!P.cache) P.cache = {};
          if (P.cache[key] === undefined) {
            P.cache[key] = m.v.length;
            m.v.push(p0.map((x, q) => x + ((p1[q] - x) * i) / N + ((p2[q] - x) * j) / N));
          }
          return P.cache[key];
        };
        for (let i = 0; i < N; i++)
          for (let j = 0; i + j < N; j++) {
            emit([P(i, j), P(i + 1, j), P(i, j + 1)]);
            if (i + j + 1 < N) emit([P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
          }
      } else if (f.length === 4) {
        const [a, b, c, d] = f;
        const ab = edgePts(a, b), bc = edgePts(b, c), dc = edgePts(d, c), ad = edgePts(a, d);
        const cache = {};
        const P = (i, j) => {
          if (j === 0) return i === 0 ? a : i === N ? b : ab[i - 1];
          if (j === N) return i === 0 ? d : i === N ? c : dc[i - 1];
          if (i === 0) return ad[j - 1];
          if (i === N) return bc[j - 1];
          const key = i + '_' + j;
          if (cache[key] === undefined) {
            cache[key] = m.v.length;
            const u = i / N, w = j / N;
            m.v.push(m.v[a].map((x, q) => (1 - u) * (1 - w) * x + u * (1 - w) * m.v[b][q] + u * w * m.v[c][q] + (1 - u) * w * m.v[d][q]));
          }
          return cache[key];
        };
        for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) emit([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)]);
      } else {
        const g = [];
        for (let j = 0; j < f.length; j++) {
          const a = f[j], b = f[(j + 1) % f.length];
          g.push(a, ...edgePts(a, b));
        }
        const c = m.v.length;
        m.v.push(faceCenter(m, fi));
        for (let j = 0; j < g.length; j++) emit([c, g[j], g[(j + 1) % g.length]]);
      }
    });
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    return { m, es: selFromFaces(m, news) };
  }

  // ループカット: 辺 startKey をまたぐ四角形のリングに、p.n 本の辺ループを入れる(1本のときは位置 p.x)
  function opLoopCut(m0, startKey, p) {
    const m = cloneEM(m0);
    const t = topo(m);
    const ring = ringOf(m, startKey);
    if (!ring || ring.err) return { err: (ring && ring.err) || 'ここではループカットできません' };
    if (!ring.quads.length) return { err: 'ここではループカットできません(四角形の面をまたぐ辺を選んでください)' };
    const n = Math.max(1, Math.round(p.n));
    const ts = n === 1 ? [clamp(p.x, 0.02, 0.98)] : Array.from({ length: n }, (_, i) => (i + 1) / (n + 1));
    const cut = new Map(); // 辺のキー → [切れ目の頂点(A側から)]
    for (const k of ring.edges) {
      const e = t.edges.get(k);
      const A = ring.A.get(k);
      const B = e.a === A ? e.b : e.a;
      cut.set(
        k,
        ts.map((u) => {
          m.v.push(m.v[A].map((x, c) => x + (m.v[B][c] - x) * u));
          return m.v.length - 1;
        }),
      );
    }
    const inRing = new Set(ring.quads.map((q) => q.f));
    const nf = [], nsm = [];
    const newEdges = [];
    m.f.forEach((f, fi) => {
      if (!inRing.has(fi)) {
        const g = [];
        for (let j = 0; j < f.length; j++) {
          const a = f[j], b = f[(j + 1) % f.length];
          g.push(a);
          const k = ek(a, b);
          if (cut.has(k)) {
            const arr = cut.get(k);
            const A = ring.A.get(k);
            g.push(...(A === a ? arr : arr.slice().reverse()));
          }
        }
        nf.push(g);
        nsm.push(m.sm[fi]);
        return;
      }
      const q = ring.quads.find((x) => x.f === fi);
      const face = m.f[fi];
      const Ai = q.p;
      const ie = t.edges.get(q.i), oe = t.edges.get(q.o);
      const Bi = ie.a === Ai ? ie.b : ie.a;
      const Ao = ring.A.get(q.o);
      const Bo = oe.a === Ao ? oe.b : oe.a;
      const sI = [Ai, ...cut.get(q.i), Bi];
      const sO = [Ao, ...cut.get(q.o), Bo];
      const ia = face.indexOf(Ai);
      const forward = face[(ia + 1) % 4] === Bi; // 面が Ai → Bi の向きで通っているか
      for (let s = 0; s <= n; s++) {
        nf.push(forward ? [sI[s], sI[s + 1], sO[s + 1], sO[s]] : [sI[s + 1], sI[s], sO[s], sO[s + 1]]);
        nsm.push(m.sm[fi]);
        if (s >= 1) newEdges.push(ek(sI[s], sO[s]));
      }
    });
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    const es = selFromEdges(newEdges.filter((k, i, a) => a.indexOf(k) === i));
    return { m, es, mode: 'e' };
  }

  /* ============================ 5c-2. 編集の追加操作(ベベル・ブリッジ・頂点の接続・ポークなど) ============================ */
  // どれも opInset などと同じく、元のメッシュを書き換えずに { m, es } か { err } を返す。
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  // 頂点の法線(まわりの面の法線の合計。選択した面だけで求めたいときは faces に面の集合を渡す)
  function vNormal(m, t, v, faces) {
    let n = [0, 0, 0];
    for (const fi of t.vf[v]) if (!faces || faces.has(fi)) n = add3(n, newell(m, m.f[fi]));
    return norm3(n);
  }
  // 辺の集合を、つながった鎖に分ける。枝分かれがあれば null
  function edgeChains(keys) {
    const adj = new Map();
    const link = (a, b) => {
      if (!adj.has(a)) adj.set(a, []);
      adj.get(a).push(b);
    };
    for (const k of keys) {
      link(ekA(k), ekB(k));
      link(ekB(k), ekA(k));
    }
    for (const l of adj.values()) if (l.length > 2) return null;
    const seen = new Set();
    const chains = [];
    const walk = (s, closed) => {
      const vs = [s];
      seen.add(s);
      let prev = -1, cur = s;
      for (;;) {
        const nx = adj.get(cur).filter((x) => x !== prev);
        if (!nx.length) break;
        const n = nx[0];
        if (seen.has(n)) break;
        vs.push(n);
        seen.add(n);
        prev = cur;
        cur = n;
      }
      chains.push({ vs, closed });
    };
    for (const [v, l] of adj) if (l.length === 1 && !seen.has(v)) walk(v, false);
    for (const v of adj.keys()) if (!seen.has(v)) walk(v, true);
    return chains;
  }

  // 辺を細分化(選んだ辺を p.n 個の点で区切る。隣の面には点が増えるだけで、面は分けない)
  function opSubEdges(m0, es, p) {
    if (!es.e.size) return { err: '細分化する辺を選んでください' };
    const m = cloneEM(m0);
    const N = Math.max(1, Math.round(p.n)) + 1;
    const cuts = new Map();
    const cutOf = (a, b) => {
      const k = ek(a, b);
      if (!cuts.has(k)) {
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const arr = [];
        for (let i = 1; i < N; i++) {
          arr.push(m.v.length);
          m.v.push(lerp3(m.v[lo], m.v[hi], i / N));
        }
        cuts.set(k, arr);
      }
      const arr = cuts.get(k);
      return a < b ? arr : arr.slice().reverse();
    };
    for (const k of es.e) cutOf(ekA(k), ekB(k));
    m.f = m.f.map((f) => {
      const g = [];
      for (let j = 0; j < f.length; j++) {
        const a = f[j], b = f[(j + 1) % f.length];
        g.push(a);
        if (cuts.has(ek(a, b))) g.push(...cutOf(a, b));
      }
      return g;
    });
    m._t = null;
    const sel = emptyES();
    for (const k of es.e) {
      const arr = [ekA(k), ...cuts.get(k), ekB(k)];
      for (let i = 0; i < arr.length - 1; i++) sel.e.add(ek(arr[i], arr[i + 1]));
      for (const v of arr) sel.v.add(v);
    }
    return { m, es: sel };
  }

  // 頂点の接続(J): 同じ面の上にある選択頂点どうしを辺で結んで、面を分ける
  function opConnect(m0, es) {
    const m = cloneEM(m0);
    const nf = [], nsm = [];
    const chords = new Set();
    m.f.forEach((f, fi) => {
      const idx = [];
      f.forEach((v, j) => es.v.has(v) && idx.push(j));
      const n = f.length;
      if (idx.length < 2 || idx.length === n) {
        nf.push(f);
        nsm.push(m.sm[fi]);
        return;
      }
      if (idx.length === 2) {
        const [i, j] = idx;
        if (j - i === 1 || (i === 0 && j === n - 1)) {
          nf.push(f);
          nsm.push(m.sm[fi]);
          return;
        }
        nf.push(f.slice(i, j + 1), [...f.slice(j), ...f.slice(0, i + 1)]);
        nsm.push(m.sm[fi], m.sm[fi]);
        chords.add(ek(f[i], f[j]));
        return;
      }
      // 3つ以上: 隣り合う選択頂点の間を切り分け、選択頂点でできる多角形を残す
      const core = [];
      const k = idx.length;
      for (let a = 0; a < k; a++) {
        const i = idx[a], j = idx[(a + 1) % k];
        core.push(f[i]);
        const arc = [];
        for (let q = i; ; q = (q + 1) % n) {
          arc.push(f[q]);
          if (q === j) break;
        }
        if (arc.length > 2) {
          nf.push(arc);
          nsm.push(m.sm[fi]);
        }
        if (arc.length > 2 || k > 2) chords.add(ek(f[i], f[j]));
      }
      nf.push(core);
      nsm.push(m.sm[fi]);
    });
    if (!chords.size) return { err: '同じ面の上にある頂点を、隣り合わないように2つ以上選んでください' };
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    // 面の辺として残らない弦(ただの隣り合う辺)を除いて選ぶ
    const t = topo(m);
    return { m, es: selFromEdges([...chords].filter((k) => t.edges.has(k))) };
  }

  // ブリッジ: 選んだ2本の辺の鎖(ループ)のあいだに面を張る。p.n=間に入れる分割、p.tw=ねじり(輪のときだけ)
  function opBridge(m0, es, p) {
    if (!es.e.size) return { err: 'つなぐ2本の辺ループ(または辺の列)を選んでください' };
    const ch = edgeChains(es.e);
    if (!ch || ch.length !== 2) return { err: '離れた2本の鎖(枝分かれのない辺の列)を選んでください' };
    const [A, B0] = ch;
    if (A.vs.length !== B0.vs.length || A.closed !== B0.closed) return { err: '2本の鎖の頂点の数と(輪か線か)をそろえてください' };
    const m = cloneEM(m0);
    const n = A.vs.length;
    const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
    const pick = (rev, sh) => {
      const arr = rev ? B0.vs.slice().reverse() : B0.vs.slice();
      return sh ? arr.slice(sh).concat(arr.slice(0, sh)) : arr;
    };
    let best = null;
    for (const rev of [false, true])
      for (let sh = 0; sh < (A.closed ? n : 1); sh++) {
        const B = pick(rev, sh);
        let c = 0;
        for (let i = 0; i < n; i++) c += d2(m.v[A.vs[i]], m.v[B[i]]);
        if (!best || c < best.c - 1e-12) best = { c, rev, sh };
      }
    let B = pick(best.rev, best.sh);
    if (A.closed && p.tw) {
      const s = ((Math.round(p.tw) % n) + n) % n;
      B = B.slice(s).concat(B.slice(0, s));
    }
    // 間に入れる分割の頂点の列
    const rows = [A.vs];
    const S2 = Math.max(0, Math.round(p.n));
    for (let r = 1; r <= S2; r++) {
      const row = [];
      for (let i = 0; i < n; i++) {
        row.push(m.v.length);
        m.v.push(lerp3(m.v[A.vs[i]], m.v[B[i]], r / (S2 + 1)));
      }
      rows.push(row);
    }
    rows.push(B);
    // 向き: 既存の面が A の最初の辺を a→b と通るなら、新しい面は逆向きにする
    const t = topo(m0);
    let flip = false;
    const a0 = A.vs[0], a1 = A.vs[1];
    const ed = t.edges.get(ek(a0, a1));
    if (ed && ed.fs.length) {
      const f = m0.f[ed.fs[0]];
      const j = f.indexOf(a0);
      flip = f[(j + 1) % f.length] === a1;
    } else {
      const e2 = t.edges.get(ek(B[0], B[1]));
      if (e2 && e2.fs.length) {
        const f = m0.f[e2.fs[0]];
        const j = f.indexOf(B[0]);
        flip = f[(j + 1) % f.length] !== B[1];
      }
    }
    const news = [];
    const segs = A.closed ? n : n - 1;
    for (let r = 0; r < rows.length - 1; r++)
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % n;
        const q = [rows[r][i], rows[r][j], rows[r + 1][j], rows[r + 1][i]];
        if (flip) q.reverse();
        news.push(m.f.length);
        m.f.push(q);
        m.sm.push(0);
      }
    m._t = null;
    return { m, es: selFromFaces(m, news), mode: 'f' };
  }

  // ポーク: 選んだ面の中心に点を作り、三角形の扇にする(p.o=法線方向のずらし)
  function opPoke(m0, es, p) {
    if (!es.f.size) return { err: 'ポークする面を選んでください' };
    const m = cloneEM(m0);
    const nf = [], nsm = [], news = [];
    m.f.forEach((f, fi) => {
      if (!es.f.has(fi)) {
        nf.push(f);
        nsm.push(m.sm[fi]);
        return;
      }
      const c = add3(faceCenter(m0, fi), mul3(faceNormal(m0, fi), p.o));
      const ci = m.v.length;
      m.v.push(c);
      for (let j = 0; j < f.length; j++) {
        news.push(nf.length);
        nf.push([f[j], f[(j + 1) % f.length], ci]);
        nsm.push(m.sm[fi]);
      }
    });
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    return { m, es: selFromFaces(m, news) };
  }

  // 三角形を四角形に(Alt+J): 選んだ三角形のとなりあうペアを、ほぼ同じ平面にあるときだけ1つの四角形にする
  function opTrisToQuads(m0, es, p) {
    if (!es.f.size) return { err: '三角形の面を選んでください' };
    const t = topo(m0);
    const lim = Math.cos((p.a * Math.PI) / 180);
    const cand = [];
    for (const e of t.edges.values()) {
      if (e.fs.length !== 2) continue;
      const [f1, f2] = e.fs;
      if (!es.f.has(f1) || !es.f.has(f2) || m0.f[f1].length !== 3 || m0.f[f2].length !== 3) continue;
      const c = dot3(faceNormal(m0, f1), faceNormal(m0, f2));
      if (c < lim) continue;
      const T1 = m0.f[f1], T2 = m0.f[f2];
      let j = 0;
      while (ek(T1[j], T1[(j + 1) % 3]) !== e.k) j++;
      const x = T1[j], y = T1[(j + 1) % 3], o1 = T1[(j + 2) % 3];
      const o2 = T2.find((v) => v !== x && v !== y);
      const q = [o1, x, o2, y];
      const nrm = newell(m0, q);
      let ok = true;
      for (let i = 0; i < 4 && ok; i++) {
        const a = m0.v[q[i]], b = m0.v[q[(i + 1) % 4]], d = m0.v[q[(i + 2) % 4]];
        if (dot3(cross3(sub3(b, a), sub3(d, b)), nrm) <= 1e-12) ok = false;
      }
      if (ok) cand.push({ c, f1, f2, q });
    }
    if (!cand.length) return { err: '四角形にできる三角形のペアがありません(角度の上限を大きくしてみてください)' };
    cand.sort((a, b) => b.c - a.c);
    const used = new Set();
    const m = cloneEM(m0);
    const repl = new Map();
    for (const c of cand) {
      if (used.has(c.f1) || used.has(c.f2)) continue;
      used.add(c.f1);
      used.add(c.f2);
      repl.set(c.f1, c.q);
      repl.set(c.f2, null);
    }
    const nf = [], nsm = [], news = [];
    m.f.forEach((f, fi) => {
      if (repl.has(fi)) {
        const q = repl.get(fi);
        if (q) {
          news.push(nf.length);
          nf.push(q);
          nsm.push(m.sm[fi]);
        }
        return;
      }
      if (es.f.has(fi)) news.push(nf.length);
      nf.push(f);
      nsm.push(m.sm[fi]);
    });
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    return { m, es: selFromFaces(m, news) };
  }

  // 分割(Y): 選んだ面を、まわりの面から切り離す(共有している頂点を複製する)
  function opSplit(m0, es) {
    if (!es.f.size) return { err: '切り離す面を選んでください(面選択モードがおすすめです)' };
    const m = cloneEM(m0);
    const other = new Set();
    m0.f.forEach((f, i) => {
      if (!es.f.has(i)) for (const v of f) other.add(v);
    });
    const map = new Map();
    const get = (v) => {
      if (!other.has(v)) return v;
      if (!map.has(v)) {
        map.set(v, m.v.length);
        m.v.push(m.v[v].slice());
      }
      return map.get(v);
    };
    m.f = m.f.map((f, i) => (es.f.has(i) ? f.map(get) : f));
    if (!map.size) return { err: 'まわりの面と共有している頂点がありません' };
    m._t = null;
    return { m, es: selFromFaces(m, [...es.f]) };
  }

  // 面を個別に押し出し(p.d=押し出す量, p.k=先端の大きさ)
  function opExtrudeIndiv(m0, es, p) {
    if (!es.f.size) return { err: '押し出す面を選んでください' };
    const m = cloneEM(m0);
    const news = [];
    for (const fi of es.f) {
      const f = m0.f[fi];
      const nrm = faceNormal(m0, fi);
      const c = faceCenter(m0, fi);
      const top = f.map((v) => {
        const q = add3(add3(c, mul3(sub3(m0.v[v], c), p.k)), mul3(nrm, p.d));
        m.v.push(q);
        return m.v.length - 1;
      });
      m.f[fi] = top;
      news.push(fi);
      for (let j = 0; j < f.length; j++) {
        const j2 = (j + 1) % f.length;
        m.f.push([f[j], f[j2], top[j2], top[j]]);
        m.sm.push(0);
      }
    }
    m._t = null;
    return { m, es: selFromFaces(m, news), mode: 'f' };
  }

  // 面のソリッド化(選んだ面に厚みをつける。p.t=厚み(マイナスで外側))
  function opSolidify(m0, es, p) {
    if (!es.f.size) return { err: '厚みをつける面を選んでください' };
    const m = cloneEM(m0);
    const t = topo(m0);
    const back = new Map();
    for (const fi of es.f)
      for (const v of m0.f[fi])
        if (!back.has(v)) {
          back.set(v, m.v.length);
          m.v.push(sub3(m0.v[v], mul3(vNormal(m0, t, v, es.f), p.t)));
        }
    const news = [];
    for (const fi of es.f) {
      news.push(m.f.length);
      m.f.push(m0.f[fi].map((v) => back.get(v)).reverse());
      m.sm.push(m0.sm[fi]);
    }
    for (const e of t.edges.values()) {
      const inSel = e.fs.filter((f) => es.f.has(f));
      if (inSel.length !== 1) continue;
      if (e.fs.length > 1) return { err: 'ソリッド化は、まわりに面がつながっていない面(開いたメッシュの縁など)に使います。つながっている面には「押し出し」か「面を個別に押し出し」を使ってください' };
      const f = m0.f[inSel[0]];
      const j = f.findIndex((v, i) => ek(v, f[(i + 1) % f.length]) === e.k);
      const a = f[j], b = f[(j + 1) % f.length];
      news.push(m.f.length);
      m.f.push([b, a, back.get(a), back.get(b)]);
      m.sm.push(0);
    }
    m._t = null;
    return { m, es: selFromFaces(m, news), mode: 'f' };
  }

  // 回転押し出し(スピン): 選んだ辺を、選択の中心を通る軸のまわりに p.a 度まわして面を張る(p.s=分割数, p.x=軸 0=X 1=Y 2=Z)
  function opSpin(m0, es, p) {
    if (!es.e.size) return { err: '回転させる辺(輪郭)を選んでください' };
    const steps = Math.max(1, Math.round(p.s));
    const m = cloneEM(m0);
    const verts = [...es.v];
    const c = [0, 0, 0];
    for (const v of verts) {
      c[0] += m0.v[v][0] / verts.length;
      c[1] += m0.v[v][1] / verts.length;
      c[2] += m0.v[v][2] / verts.length;
    }
    const ax = [0, 0, 0];
    ax[Math.min(2, Math.max(0, Math.round(p.x)))] = 1;
    const full = Math.abs(Math.abs(p.a) - 360) < 1e-6;
    const rot = (q, ang) => {
      const r = sub3(q, c);
      const co = Math.cos(ang), si = Math.sin(ang);
      const cr = cross3(ax, r);
      const d = dot3(ax, r);
      return add3(c, [r[0] * co + cr[0] * si + ax[0] * d * (1 - co), r[1] * co + cr[1] * si + ax[1] * d * (1 - co), r[2] * co + cr[2] * si + ax[2] * d * (1 - co)]);
    };
    const rings = [new Map(verts.map((v) => [v, v]))];
    for (let s = 1; s <= steps; s++) {
      if (full && s === steps) {
        rings.push(rings[0]);
        break;
      }
      const ring = new Map();
      const ang = (((p.a * Math.PI) / 180) * s) / steps;
      for (const v of verts) {
        ring.set(v, m.v.length);
        m.v.push(rot(m0.v[v], ang));
      }
      rings.push(ring);
    }
    const ch = edgeChains(es.e);
    const pairs = [];
    if (ch)
      for (const c2 of ch) {
        for (let i = 0; i < c2.vs.length - 1; i++) pairs.push([c2.vs[i], c2.vs[i + 1]]);
        if (c2.closed && c2.vs.length > 2) pairs.push([c2.vs[c2.vs.length - 1], c2.vs[0]]);
      }
    else for (const k of es.e) pairs.push([ekA(k), ekB(k)]);
    // 向き: 輪郭の辺にすでに面がつながっていたら、その面と向きがそろうようにする
    let flip0 = false;
    if (pairs.length) {
      const [pa, pb] = pairs[0];
      const ed = topo(m0).edges.get(ek(pa, pb));
      if (ed && ed.fs.length) {
        const f = m0.f[ed.fs[0]];
        flip0 = f[(f.indexOf(pa) + 1) % f.length] === pb;
      }
    }
    const news = [];
    for (let s = 0; s < rings.length - 1; s++)
      for (const [a, b] of pairs) {
        const q = [rings[s].get(a), rings[s].get(b), rings[s + 1].get(b), rings[s + 1].get(a)];
        if (!!p.rv !== flip0) q.reverse();
        news.push(m.f.length);
        m.f.push(q);
        m.sm.push(0);
      }
    m._t = null;
    const r = tidy(m, false);
    const nfm = [];
    for (const i of news) if (r.fmap[i] >= 0) nfm.push(r.fmap[i]);
    return { m: r.m, es: selFromFaces(r.m, nfm), mode: 'f' };
  }

  // ---- 頂点を動かす操作(選んだ頂点だけ) ----
  function opShrinkFatten(m0, es, p) {
    if (!es.v.size) return { err: '頂点を選んでください' };
    const m = cloneEM(m0);
    const t = topo(m0);
    for (const v of es.v) m.v[v] = add3(m0.v[v], mul3(vNormal(m0, t, v), p.d));
    return { m, es: copyES(es) };
  }
  function centroidOf(m, set) {
    const c = [0, 0, 0];
    for (const v of set) {
      c[0] += m.v[v][0] / set.size;
      c[1] += m.v[v][1] / set.size;
      c[2] += m.v[v][2] / set.size;
    }
    return c;
  }
  function opFlatten(m0, es, p) {
    if (es.v.size < 3) return { err: '平らにする頂点を3つ以上選んでください' };
    const m = cloneEM(m0);
    const t = topo(m0);
    const c = centroidOf(m0, es.v);
    let n = [0, 0, 0];
    for (const v of es.v) n = add3(n, vNormal(m0, t, v));
    n = norm3(n);
    if (len3(n) < 1e-9) return { err: '平面の向きを決められませんでした' };
    for (const v of es.v) {
      const d = dot3(sub3(m0.v[v], c), n);
      m.v[v] = sub3(m0.v[v], mul3(n, d * p.k));
    }
    return { m, es: copyES(es) };
  }
  function opToSphere(m0, es, p) {
    if (es.v.size < 2) return { err: '頂点を2つ以上選んでください' };
    const m = cloneEM(m0);
    const c = centroidOf(m0, es.v);
    let r = 0;
    for (const v of es.v) r += len3(sub3(m0.v[v], c)) / es.v.size;
    for (const v of es.v) {
      const d = sub3(m0.v[v], c);
      const l = len3(d);
      if (l < 1e-12) continue;
      m.v[v] = lerp3(m0.v[v], add3(c, mul3(d, r / l)), p.k);
    }
    return { m, es: copyES(es) };
  }
  function opRandomize(m0, es, p) {
    if (!es.v.size) return { err: '頂点を選んでください' };
    const m = cloneEM(m0);
    let s = (Math.round(p.s) * 2654435761 + 12345) >>> 0;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296 - 0.5;
    };
    for (const v of [...es.v].sort((a, b) => a - b)) m.v[v] = add3(m0.v[v], [rnd() * 2 * p.a, rnd() * 2 * p.a, rnd() * 2 * p.a]);
    return { m, es: copyES(es) };
  }
  function opSnapGrid(m0, es, p) {
    if (!es.v.size) return { err: '頂点を選んでください' };
    const m = cloneEM(m0);
    const g = Math.max(1e-4, p.g);
    for (const v of es.v) m.v[v] = m0.v[v].map((x) => Math.round(x / g) * g);
    return { m, es: copyES(es) };
  }

  // 穴をふさぐ(Alt+F): 開いた縁の輪を、1枚の面でふさぐ。選択があればその範囲の縁だけ。p.sides: この辺数以下の穴だけ(0=すべて)
  function opFillHoles(m0, es, p) {
    const t = topo(m0);
    const useSel = es.e.size > 0;
    const nxt = new Map();
    const bad = new Set();
    for (const e of t.edges.values()) {
      if (e.fs.length !== 1 || (useSel && !es.e.has(e.k))) continue;
      const f = m0.f[e.fs[0]];
      const j = f.findIndex((v, i) => ek(v, f[(i + 1) % f.length]) === e.k);
      const a = f[j], b = f[(j + 1) % f.length];
      if (nxt.has(b)) bad.add(b);
      nxt.set(b, a); // ふさぐ面は、元の面と逆向き(b → a)に辺をたどる
    }
    const m = cloneEM(m0);
    const lim = Math.max(0, Math.round(+p.sides || 0));
    const used = new Set();
    let made = 0;
    const faces = [];
    for (const start of nxt.keys()) {
      if (used.has(start)) continue;
      const loop = [];
      let v = start;
      let ok = true;
      while (!used.has(v)) {
        if (bad.has(v) || !nxt.has(v)) { ok = false; break; }
        used.add(v);
        loop.push(v);
        v = nxt.get(v);
        if (v === start) break;
      }
      if (!ok || v !== start || loop.length < 3) continue;
      if (lim && loop.length > lim) continue;
      faces.push(loop);
    }
    for (const lp of faces) {
      m.f.push(lp);
      m.sm.push(0);
      made++;
    }
    if (!made) return { err: 'ふさげる穴がありません(開いた縁の輪が、頂点ごとに辺2本でつながっている必要があります)' };
    const out = emptyES();
    const base = m0.f.length;
    for (let i = 0; i < made; i++) out.f.add(base + i);
    return { m, es: out, mode: 'f' };
  }

  // 辺の属性を付ける・外す(シャープ・クリース・ベベルの重み)。形は変えない
  function opEdgeAttr(m0, es, which, p) {
    const t = topo(m0);
    const keys = [...es.e].filter((k) => t.edges.has(k));
    if (!keys.length) return { err: '辺を選んでください' };
    const m = cloneEM(m0);
    if (which === 'sharp') {
      const st = new Set(m0.sharp || []);
      for (const k of keys) (p.clear ? st.delete(k) : st.add(k));
      m.sharp = st.size ? st : null;
    } else {
      const mp = new Map(m0[which] || []);
      const w = clamp(+p.w, 0, 1);
      for (const k of keys) (p.clear || !(w > 0) ? mp.delete(k) : mp.set(k, w));
      m[which] = mp.size ? mp : null;
    }
    m._attrSet = true;
    return { m, es: copyES(es) };
  }

  // ベベル(Ctrl+B): 選んだ辺を面取りする。p.w=幅, p.n=分割数(丸め)
  // 頂点ごとに「辺の端の点」を作り直す: ベベルしない辺は、隣のベベルされる辺に押されて端が少しずれる(1辺につき1点)。
  // ベベルする辺は、両側の面それぞれに端の点を持つ(両側ともベベルなら2辺の間の二等分線上に1点)。辺には帯の面、3本以上のつながりが閉じる頂点には蓋の面を張る
  function opBevel(m0, es, p) {
    const t = topo(m0);
    const bev = new Set();
    for (const k of es.e) {
      const e = t.edges.get(k);
      if (e && e.fs.length === 2) bev.add(k);
    }
    if (!bev.size) return { err: 'ベベルする辺(両側に面がある辺)を選んでください' };
    const w = Math.max(1e-6, p.w);
    const N = Math.max(1, Math.round(p.n));
    const m = cloneEM(m0);
    const involved = new Set();
    for (const k of bev) {
      involved.add(ekA(k));
      involved.add(ekB(k));
    }
    // 面 fi の頂点 v での角: 前の辺と次の辺
    const cornerOf = (fi, v) => {
      const f = m0.f[fi];
      const n = f.length;
      const j = f.indexOf(v);
      const pr = f[(j + n - 1) % n], nx = f[(j + 1) % n];
      return { pr, nx, ein: ek(pr, v), eout: ek(v, nx) };
    };
    const angleAt = (v, a, b) => {
      const A = sub3(m0.v[a], m0.v[v]), B = sub3(m0.v[b], m0.v[v]);
      const la = len3(A), lb = len3(B);
      if (la < 1e-12 || lb < 1e-12) return { th: Math.PI / 2, ua: [0, 0, 0], ub: [0, 0, 0], la, lb };
      const ua = mul3(A, 1 / la), ub = mul3(B, 1 / lb);
      return { th: Math.acos(clamp(dot3(ua, ub), -1, 1)), ua, ub, la, lb };
    };
    // ベベルしない辺 e の v 側の端の点
    const owned = new Map(); // 頂点 → そこで作った新しい点の集合(穴ふさぎで使う)
    const own = (v, idx) => {
      if (!owned.has(v)) owned.set(v, new Set([v]));
      owned.get(v).add(idx);
      return idx;
    };
    const Xmap = new Map();
    const X = (v, e) => {
      const key = v + '_' + e.k;
      if (Xmap.has(key)) return Xmap.get(key);
      const other = e.a === v ? e.b : e.a;
      const len = len3(sub3(m0.v[other], m0.v[v]));
      const ds = [];
      for (const fi of e.fs) {
        const c = cornerOf(fi, v);
        const o = c.ein === e.k ? c.eout : c.ein;
        if (!bev.has(o)) continue;
        const oo = ekA(o) === v ? ekB(o) : ekA(o);
        const g = angleAt(v, other, oo);
        ds.push(Math.min(w / Math.max(Math.sin(g.th), 0.05), 0.49 * len));
      }
      let idx = v;
      if (ds.length) {
        const d = ds.reduce((x, y) => x + y, 0) / ds.length;
        const dir = norm3(sub3(m0.v[other], m0.v[v]));
        idx = own(v, m.v.length);
        m.v.push(add3(m0.v[v], mul3(dir, d)));
      } else own(v, v);
      Xmap.set(key, idx);
      return idx;
    };
    // 両側ともベベルされる角の点(二等分線上)
    const Cmap = new Map();
    const Cpt = (fi, v) => {
      const key = fi + '_' + v;
      if (Cmap.has(key)) return Cmap.get(key);
      const c = cornerOf(fi, v);
      const g = angleAt(v, c.pr, c.nx);
      const d = Math.min(w / Math.max(Math.sin(g.th / 2), 0.05), 0.9 * Math.min(g.la, g.lb));
      const idx = own(v, m.v.length);
      m.v.push(add3(m0.v[v], mul3(norm3(add3(g.ua, g.ub)), d)));
      Cmap.set(key, idx);
      return idx;
    };
    // 面 fi の頂点 v で、辺 ek の側の端の点
    const endOf = (fi, v, key) => {
      const c = cornerOf(fi, v);
      if (bev.has(key)) {
        const o = c.ein === key ? c.eout : c.ein;
        return bev.has(o) ? Cpt(fi, v) : X(v, t.edges.get(o));
      }
      return X(v, t.edges.get(key));
    };
    // 帯と蓋で頂点を共有するための表
    const mid = new Map();
    const arcPt = (v, A1, A2, j) => {
      const ctrl = m0.v[v];
      // A1 から A2 までを、ctrl(元の頂点)に向かってふくらむ円弧(有理ベジェ)で結んだ j/N 番目
      if (j === 0) return A1;
      if (j === N) return A2;
      const lo = Math.min(A1, A2), hi = Math.max(A1, A2);
      const jj = A1 < A2 ? j : N - j;
      const key = lo + '_' + hi + '_' + jj;
      if (mid.has(key)) return mid.get(key);
      const P1 = m.v[A1], P2 = m.v[A2];
      const u1 = norm3(sub3(ctrl, P1)), u2 = norm3(sub3(P2, ctrl));
      const turn = Math.acos(clamp(dot3(u1, u2), -1, 1));
      const wc = Math.cos(turn / 2);
      const s = j / N;
      const b0 = (1 - s) * (1 - s), b1 = 2 * (1 - s) * s * wc, b2 = s * s;
      const den = b0 + b1 + b2;
      const q = [0, 1, 2].map((i) => (b0 * P1[i] + b1 * ctrl[i] + b2 * P2[i]) / den);
      mid.set(key, own(v, m.v.length));
      m.v.push(q);
      return m.v.length - 1;
    };
    // 帯の端(A1-A2)になる頂点の組。面の角で同じ組が出てきたら、丸めの途中の点も面に入れる
    const endPair = new Map();
    for (const k of bev) {
      const e = t.edges.get(k);
      const [f1, f2] = e.fs;
      for (const v of [e.a, e.b]) {
        const P = endOf(f1, v, k), Q = endOf(f2, v, k);
        if (P !== Q) endPair.set(Math.min(P, Q) + '_' + Math.max(P, Q), v);
      }
    }
    m.f = m0.f.map((f, fi) => {
      const n = f.length;
      const g = [];
      for (let j = 0; j < n; j++) {
        const v = f[j];
        if (!involved.has(v)) {
          g.push(v);
          continue;
        }
        const c = cornerOf(fi, v);
        const a = endOf(fi, v, c.ein), b = endOf(fi, v, c.eout);
        g.push(a);
        if (b !== a) {
          const ov = endPair.get(Math.min(a, b) + '_' + Math.max(a, b));
          if (ov !== undefined && N > 1) for (let q = 1; q < N; q++) g.push(arcPt(ov, a, b, q));
          g.push(b);
        }
      }
      return g;
    });
    const news = [];
    const addF = (q, sm) => {
      news.push(m.f.length);
      m.f.push(q);
      m.sm.push(sm);
    };
    for (const k of bev) {
      const e = t.edges.get(k);
      const [f1, f2] = e.fs;
      const a = e.a, b = e.b;
      const F1 = m0.f[f1];
      const f1ab = F1[(F1.indexOf(a) + 1) % F1.length] === b;
      const A1 = endOf(f1, a, k), A2 = endOf(f2, a, k), B1 = endOf(f1, b, k), B2 = endOf(f2, b, k);
      for (let j = 0; j < N; j++) {
        const pa0 = arcPt(a, A1, A2, j), pa1 = arcPt(a, A1, A2, j + 1);
        const pb0 = arcPt(b, B1, B2, j), pb1 = arcPt(b, B1, B2, j + 1);
        addF(f1ab ? [pb0, pa0, pa1, pb1] : [pa0, pb0, pb1, pa1], N > 1 ? 1 : 0);
      }
    }
    // 穴ふさぎ: 頂点のまわりで、帯の端と面の新しい辺でできた開いた輪を、蓋の面でふさぐ
    const dset = new Set();
    for (const f of m.f) for (let i = 0; i < f.length; i++) dset.add(vkey(f[i], f[(i + 1) % f.length]));
    const bAdj = new Map();
    for (const f of m.f)
      for (let i = 0; i < f.length; i++) {
        const x = f[i], y = f[(i + 1) % f.length];
        if (dset.has(vkey(y, x))) continue;
        if (!bAdj.has(x)) bAdj.set(x, []);
        bAdj.get(x).push(y);
      }
    for (const [v, L] of owned) {
      const nxt = new Map();
      let okc = true;
      for (const x of L)
        for (const y of bAdj.get(x) || []) {
          if (!L.has(y)) continue;
          if (nxt.has(y)) okc = false;
          nxt.set(y, x); // 蓋は y → x の向き
        }
      if (!okc || nxt.size < 3) continue;
      const used = new Set();
      for (const s0 of nxt.keys()) {
        if (used.has(s0)) continue;
        const loop = [];
        let c0 = s0;
        while (nxt.has(c0) && !used.has(c0)) {
          used.add(c0);
          loop.push(c0);
          c0 = nxt.get(c0);
        }
        if (c0 === s0 && loop.length >= 3) addF(loop, 0);
      }
    }
    m._t = null;
    const r = tidy(m, false);
    const nfm = [];
    for (const i of news) if (r.fmap[i] >= 0) nfm.push(r.fmap[i]);
    return { m: r.m, es: selFromFaces(r.m, nfm), mode: 'f' };
  }

  // ---- 選択の追加操作 ----
  // ランダム選択(p.r=割合, p.s=乱数の種)。いまの選択モードの要素から選ぶ
  function selRandom(m, mode, r, seed) {
    let s = (Math.round(seed) * 2654435761 + 777) >>> 0;
    const rnd = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const es = emptyES();
    if (mode === 'v') m.v.forEach((_, i) => rnd() < r && es.v.add(i));
    else if (mode === 'e') for (const k of topo(m).edges.keys()) rnd() < r && es.e.add(k);
    else m.f.forEach((_, i) => rnd() < r && es.f.add(i));
    return es;
  }
  // 選択範囲の境界(選んだ面のまわりの辺)
  function selBoundary(m, es) {
    const t = topo(m);
    const keys = [];
    for (const e of t.edges.values()) {
      const n = e.fs.filter((f) => es.f.has(f)).length;
      if (n === 1) keys.push(e.k);
    }
    return keys.length ? selFromEdges(keys) : null;
  }
  // チェッカー選択解除: 選んだ要素のつながりをたどり、1つおきに選択を外す
  function selChecker(m, es, mode) {
    const t = topo(m);
    const set = mode === 'v' ? es.v : mode === 'e' ? es.e : es.f;
    const nb = (x) => {
      const r = [];
      if (mode === 'v') for (const e of t.ve[x]) r.push(e.a === x ? e.b : e.a);
      else if (mode === 'e') {
        for (const v of [ekA(x), ekB(x)]) for (const e of t.ve[v]) if (e.k !== x) r.push(e.k);
      } else for (const k of m.f[x].map((v, j, f) => ek(v, f[(j + 1) % f.length]))) for (const f of t.edges.get(k).fs) if (f !== x) r.push(f);
      return r.filter((y) => set.has(y));
    };
    const depth = new Map();
    for (const s0 of set) {
      if (depth.has(s0)) continue;
      depth.set(s0, 0);
      const q = [s0];
      while (q.length) {
        const x = q.shift();
        for (const y of nb(x)) if (!depth.has(y)) (depth.set(y, depth.get(x) + 1), q.push(y));
      }
    }
    const keep = new Set([...set].filter((x) => depth.get(x) % 2 === 0));
    const o = emptyES();
    if (mode === 'v') o.v = keep;
    else if (mode === 'e') o.e = keep;
    else o.f = keep;
    return o;
  }
  // 似たものを選ぶ(Shift+G): kind = 'normal'(面の向き) | 'area'(面の面積) | 'sides'(面の辺の数) | 'valence'(頂点の辺の数) | 'length'(辺の長さ)
  function selSimilar(m, es, kind) {
    const t = topo(m);
    const o = emptyES();
    const near = (x, refs, tol) => refs.some((r) => Math.abs(x - r) <= tol * Math.max(1e-9, Math.abs(r)));
    if (kind === 'normal' || kind === 'area' || kind === 'sides') {
      if (!es.f.size) return { err: '基準にする面を選んでください' };
      const refs = [...es.f];
      const area = (i) => len3(newell(m, m.f[i])) / 2;
      m.f.forEach((f, i) => {
        if (kind === 'normal') {
          const n = faceNormal(m, i);
          if (refs.some((r) => dot3(n, faceNormal(m, r)) > 0.995)) o.f.add(i);
        } else if (kind === 'area') {
          if (near(area(i), refs.map(area), 0.01)) o.f.add(i);
        } else if (refs.some((r) => m.f[r].length === f.length)) o.f.add(i);
      });
      return { es: o, mode: 'f' };
    }
    if (kind === 'valence') {
      if (!es.v.size) return { err: '基準にする頂点を選んでください' };
      const refs = [...es.v].map((v) => t.ve[v].length);
      m.v.forEach((_, i) => refs.includes(t.ve[i].length) && o.v.add(i));
      return { es: o, mode: 'v' };
    }
    if (!es.e.size) return { err: '基準にする辺を選んでください' };
    const L = (k) => len3(sub3(m.v[ekA(k)], m.v[ekB(k)]));
    const refs = [...es.e].map(L);
    for (const k of t.edges.keys()) if (near(L(k), refs, 0.01)) o.e.add(k);
    return { es: o, mode: 'e' };
  }

  /* ============================ 5c-3. さらに追加の編集操作(非表示・リップ・グリッドフィル・スライド・ナイフ・Symmetrize) ============================ */
  // ---- 一部非表示: 面ごとの sm の HID ビット(1<<30)で持つ。ほかの操作が面から面へ sm を引き継ぐので、非表示の状態も一緒に保たれる ----
  const isHid = (m, i) => (m.sm[i] & HID) !== 0;
  const hasHid = (m) => m.sm.some((v) => v & HID);
  // すべての面が非表示になっている頂点(面を持たない頂点は隠せない)
  function hidVerts(m) {
    if (m._hv && m._hv.sm === m.sm && m._hv.f === m.f) return m._hv.s;
    const tot = new Map(), hid = new Map();
    m.f.forEach((f, i) => {
      const h = (m.sm[i] & HID) !== 0;
      for (const v of f) {
        tot.set(v, (tot.get(v) || 0) + 1);
        if (h) hid.set(v, (hid.get(v) || 0) + 1);
      }
    });
    const s = new Set();
    for (const [v, n] of tot) if (hid.get(v) === n) s.add(v);
    m._hv = { sm: m.sm, f: m.f, s };
    return s;
  }
  const edgeHid = (m, ed) => ed.fs.length > 0 && ed.fs.every((f) => isHid(m, f));
  function stripHidden(m, es) {
    if (!hasHid(m)) return es;
    const hv = hidVerts(m);
    for (const v of [...es.v]) if (hv.has(v)) es.v.delete(v);
    for (const f of [...es.f]) if (isHid(m, f)) es.f.delete(f);
    const t = topo(m);
    for (const k of [...es.e]) {
      const ed = t.edges.get(k);
      if (ed && edgeHid(m, ed)) es.e.delete(k);
    }
    return es;
  }
  // 隠す(unsel=true なら選んでいないほうを隠す)。頂点・辺の選択では、選んだ頂点をひとつでも使う面が隠れる
  function opHide(m0, es, unsel) {
    if (!es.v.size && !es.f.size) return { err: '隠す要素を選んでください' };
    const m = cloneEM(m0);
    let n = 0;
    m.f.forEach((f, i) => {
      if (isHid(m, i)) return;
      let h;
      if (S.smode === 'f') h = unsel ? !es.f.has(i) : es.f.has(i);
      else h = unsel ? !f.every((v) => es.v.has(v)) : f.some((v) => es.v.has(v));
      if (h) {
        m.sm[i] |= HID;
        n++;
      }
    });
    if (!n) return { err: '隠せる面がありません' };
    m._t = null;
    return { m, es: emptyES() };
  }
  function opReveal(m0) {
    if (!hasHid(m0)) return { err: '隠れている要素はありません' };
    const m = cloneEM(m0);
    const shown = [];
    m.sm = m.sm.map((v, i) => {
      if (v & HID) shown.push(i);
      return v & ~HID;
    });
    m._t = null;
    return { m, es: selFromFaces(m, shown) };
  }

  // リップ(V): 選んだ辺(辺がなければ選んだ頂点のまわりの全部の辺)で、メッシュを引き裂く
  function opRip(m0, es) {
    const t = topo(m0);
    const R = new Set(es.e);
    if (!R.size) for (const v of es.v) for (const e of t.ve[v]) R.add(e.k);
    if (!R.size) return { err: '裂く辺か頂点を選んでください' };
    const m = cloneEM(m0);
    const involved = new Set();
    for (const k of R) {
      involved.add(ekA(k));
      involved.add(ekB(k));
    }
    const sel = emptyES();
    let did = 0;
    for (const v of involved) {
      const fl = t.vf[v];
      if (fl.length < 2) continue;
      const par = new Map(fl.map((f) => [f, f]));
      const find = (x) => (par.get(x) === x ? x : (par.set(x, find(par.get(x))), par.get(x)));
      for (const e of t.ve[v]) if (!R.has(e.k) && e.fs.length === 2 && par.has(e.fs[0]) && par.has(e.fs[1])) par.set(find(e.fs[0]), find(e.fs[1]));
      const groups = new Map();
      for (const f of fl) {
        const r = find(f);
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(f);
      }
      if (groups.size < 2) continue;
      let first = true;
      for (const g of groups.values()) {
        if (first) {
          first = false;
          sel.v.add(v);
          continue;
        }
        const nv = m.v.length;
        m.v.push(m0.v[v].slice());
        sel.v.add(nv);
        for (const f of g) m.f[f] = m.f[f].map((x) => (x === v ? nv : x));
        did++;
      }
    }
    if (!did) return { err: '裂けませんでした(辺が行き止まりのままか、すでに切れています)' };
    m._t = null;
    return { m, es: sel, mode: 'v' };
  }

  // グリッドフィル: 選んだ閉じた辺ループ(辺の数が偶数)を、四角形の格子でふさぐ
  function opGridFill(m0, es) {
    const ch = es.e.size ? edgeChains(es.e) : null;
    if (!ch || ch.length !== 1 || !ch[0].closed) return { err: '閉じた1本の辺ループを選んでください' };
    const vs = ch[0].vs;
    const n = vs.length;
    if (n < 4 || n % 2) return { err: '辺の数が偶数の閉じたループを選んでください(4本以上)' };
    const a = Math.max(1, Math.floor(n / 4)), b = n / 2 - a;
    const m = cloneEM(m0);
    const P = (i) => m0.v[vs[((i % n) + n) % n]];
    const grid = [];
    for (let i = 0; i <= a; i++) grid.push(new Array(b + 1));
    for (let i = 0; i <= a; i++) grid[i][0] = vs[i];
    for (let j = 0; j <= b; j++) grid[a][j] = vs[(a + j) % n];
    for (let i = 0; i <= a; i++) grid[i][b] = vs[(a + b + (a - i)) % n];
    for (let j = 0; j <= b; j++) grid[0][j] = vs[(2 * a + b + (b - j)) % n];
    const P00 = P(0), Pa0 = P(a), Pab = P(a + b), P0b = P(2 * a + b);
    for (let i = 1; i < a; i++)
      for (let j = 1; j < b; j++) {
        const u = i / a, v = j / b;
        const B0 = m0.v[grid[i][0]], B1 = m0.v[grid[i][b]], C0 = m0.v[grid[0][j]], C1 = m0.v[grid[a][j]];
        const q = [0, 1, 2].map((c) => (1 - v) * B0[c] + v * B1[c] + (1 - u) * C0[c] + u * C1[c] - ((1 - u) * (1 - v) * P00[c] + u * (1 - v) * Pa0[c] + (1 - u) * v * P0b[c] + u * v * Pab[c]));
        grid[i][j] = m.v.length;
        m.v.push(q);
      }
    const t = topo(m0);
    let flip = false;
    const ed = t.edges.get(ek(vs[0], vs[1]));
    if (ed && ed.fs.length) {
      const f = m0.f[ed.fs[0]];
      flip = f[(f.indexOf(vs[0]) + 1) % f.length] === vs[1];
    }
    const news = [];
    for (let i = 0; i < a; i++)
      for (let j = 0; j < b; j++) {
        const q = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]];
        if (flip) q.reverse();
        news.push(m.f.length);
        m.f.push(q);
        m.sm.push(0);
      }
    m._t = null;
    return { m, es: selFromFaces(m, news), mode: 'f' };
  }

  // 対称化(Symmetrize): p.x=軸(0=X 1=Y 2=Z)、p.d=0 なら + 側を残して − 側へ写す、1 なら逆。メッシュ全体が対象
  function opSymmetrize(m0, es, p) {
    const ax = Math.min(2, Math.max(0, Math.round(p.x)));
    const sg = Math.round(p.d) === 1 ? -1 : 1;
    let sz = 1e-9;
    for (const v of m0.v) sz = Math.max(sz, Math.abs(v[ax]));
    const eps = 1e-5 * Math.max(1, sz);
    const keep = [];
    m0.f.forEach((f, i) => {
      let c = 0;
      for (const v of f) c += m0.v[v][ax] / f.length;
      if (c * sg >= -eps) keep.push(i);
    });
    if (!keep.length) return { err: '残す側に面がありません' };
    const m = cloneEM(m0);
    m.f = keep.map((i) => m0.f[i].slice());
    m.sm = keep.map((i) => m0.sm[i]);
    const mir = new Map();
    const mv = (v) => {
      if (Math.abs(m0.v[v][ax]) <= eps) return v;
      if (!mir.has(v)) {
        const q = m0.v[v].slice();
        q[ax] = -q[ax];
        mir.set(v, m.v.length);
        m.v.push(q);
      }
      return mir.get(v);
    };
    for (const i of keep) {
      m.f.push(m0.f[i].map(mv).reverse());
      m.sm.push(m0.sm[i]);
    }
    m.uv = null;
    m.seam = null;
    m._t = null;
    const r = tidy(m, false);
    return { m: r.m, es: emptyES() };
  }

  // ナイフ(点から点): p.path の点を順に結んで面を切る。点は { v }(頂点)・{ a, b, t }(辺の上。a→b の向きで t=0〜1)・{ f, p }(面 f の中の点。p はローカル座標)。
  // 面の中の点は新しい頂点になり、切り口は折れ線になる。p.front(面)=こちら向きか(面があいまいなときに優先)
  function opKnifePath(m0, es, p) {
    const path = p.path || [];
    if (path.length < 2) return { err: '切る点を2つ以上、順に指定してください' };
    const t = topo(m0);
    const m = cloneEM(m0);
    const nv0 = m0.v.length;
    const onEdge = new Map(); // 新しい頂点 → その辺
    const inFace = new Map(); // 新しい頂点 → その面(面の中の点)
    const ekv = new Map(); // 辺 → [{ t(小さい番号の側から), i }]
    const idOf = (pt) => {
      if (pt.v != null) return pt.v;
      if (pt.f != null) {
        const i = m.v.length;
        m.v.push(pt.p.slice());
        inFace.set(i, pt.f);
        return i;
      }
      const lo = Math.min(pt.a, pt.b), hi = Math.max(pt.a, pt.b);
      const tt = pt.a === lo ? pt.t : 1 - pt.t;
      if (tt < 1e-4) return lo;
      if (tt > 1 - 1e-4) return hi;
      const k = ek(lo, hi);
      if (!ekv.has(k)) ekv.set(k, []);
      const arr = ekv.get(k);
      const f = arr.find((o) => Math.abs(o.t - tt) < 1e-4);
      if (f) return f.i;
      const i = m.v.length;
      m.v.push(lerp3(m0.v[lo], m0.v[hi], tt));
      arr.push({ t: tt, i });
      onEdge.set(i, k);
      return i;
    };
    const ids = path.map(idOf);
    const facesOf = (id) => (id < nv0 ? t.vf[id] : inFace.has(id) ? [inFace.get(id)] : t.edges.get(onEdge.get(id)).fs);
    const chords = new Map(); // 面 → [[a,b]]
    const used = new Set();
    for (let q = 0; q + 1 < ids.length; q++) {
      const a = ids[q], b = ids[q + 1];
      if (a === b) continue;
      const fa = facesOf(a), fb = new Set(facesOf(b));
      let cand = fa.filter((f) => fb.has(f));
      if (!cand.length) return { err: 'この2点は同じ面の上にありません(間の面をたどれませんでした)' };
      if (cand.length > 1 && p.front) {
        const fr = cand.filter((f) => p.front(f));
        if (fr.length) cand = fr;
      }
      const key = Math.min(a, b) + '_' + Math.max(a, b);
      if (used.has(key)) continue;
      used.add(key);
      const f = cand[0];
      if (!chords.has(f)) chords.set(f, []);
      chords.get(f).push([a, b]);
    }
    const nf = [], nsm = [];
    const sel = emptyES();
    let split = 0;
    m0.f.forEach((f, fi) => {
      const loop = [];
      for (let j = 0; j < f.length; j++) {
        const a = f[j], b = f[(j + 1) % f.length];
        loop.push(a);
        const arr = ekv.get(ek(a, b));
        if (arr) for (const o of arr.slice().sort((x, y) => (a < b ? x.t - y.t : y.t - x.t))) loop.push(o.i);
      }
      let faces = [loop];
      const cs = chords.get(fi);
      if (cs) {
        // 面の中の切り口を、辺や頂点から辺や頂点までの折れ線(間に面の中の点をはさむ)にまとめて、面を分ける
        const adj = new Map();
        for (const [a, b] of cs) {
          if (!adj.has(a)) adj.set(a, []);
          if (!adj.has(b)) adj.set(b, []);
          adj.get(a).push(b);
          adj.get(b).push(a);
        }
        const onLoop = new Set(loop);
        const usedE = new Set();
        const ek2 = (x, y) => Math.min(x, y) + '_' + Math.max(x, y);
        const chains = [];
        for (const u of loop) {
          for (const nb of adj.get(u) || []) {
            if (usedE.has(ek2(u, nb))) continue;
            usedE.add(ek2(u, nb));
            let chain = [], prev = u, cur = nb;
            while (!onLoop.has(cur)) {
              chain.push(cur);
              const nx = (adj.get(cur) || []).find((x) => x !== prev && !usedE.has(ek2(cur, x)));
              if (nx == null) {
                chain = null;
                break;
              }
              usedE.add(ek2(cur, nx));
              prev = cur;
              cur = nx;
            }
            if (chain) chains.push({ u, v: cur, chain });
          }
        }
        for (let { u, v, chain } of chains) {
          if (u === v) continue;
          const k = faces.findIndex((g) => g.includes(u) && g.includes(v));
          if (k < 0) continue;
          const g = faces[k];
          let i = g.indexOf(u), j = g.indexOf(v);
          if (i > j) {
            [i, j] = [j, i];
            chain = chain.slice().reverse();
          }
          if (!chain.length && (j - i === 1 || (i === 0 && j === g.length - 1))) continue;
          faces.splice(k, 1, [...g.slice(i, j + 1), ...chain.slice().reverse()], [...g.slice(j), ...g.slice(0, i + 1), ...chain]);
          const seq = [g[i], ...chain, g[j]];
          for (let q = 0; q + 1 < seq.length; q++) sel.e.add(ek(seq[q], seq[q + 1]));
          for (const c of chain) sel.v.add(c);
          split++;
        }
      }
      for (const g of faces) {
        nf.push(g);
        nsm.push(m0.sm[fi]);
      }
    });
    if (!split && !ekv.size) return { err: 'この点の並びでは切れませんでした' };
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    for (const arr of ekv.values()) for (const o of arr) sel.v.add(o.i);
    return { m, es: sel, mode: 'e' };
  }

  // エッジスライド(GG): 選んだ辺の列を、となりの辺に沿ってすべらせる。p.t=-1〜1(+で左側・−で右側)
  function opEdgeSlide(m0, es, p) {
    if (!es.e.size) return { err: 'すべらせる辺(辺ループ)を選んでください' };
    const ch = edgeChains(es.e);
    if (!ch) return { err: '枝分かれのない辺の列を選んでください' };
    const m = cloneEM(m0);
    const t = topo(m0);
    const tt = clamp(p.t, -1, 1);
    // 有向の辺 a→b の左右の面(面の中で a→b と通る面が「左」)
    const sides = (a, b) => {
      const e = t.edges.get(ek(a, b));
      const r = { L: null, R: null };
      for (const fi of e ? e.fs : []) {
        const f = m0.f[fi];
        const j = f.indexOf(a);
        (f[(j + 1) % f.length] === b ? (r.L = fi) : (r.R = fi));
      }
      return r;
    };
    // 面 fi の頂点 v で、辺 (v,w) とは別のもう1本の辺の先の頂点
    const otherEnd = (fi, v, w) => {
      if (fi == null) return null;
      const f = m0.f[fi];
      const j = f.indexOf(v);
      const pr = f[(j + f.length - 1) % f.length], nx = f[(j + 1) % f.length];
      const u = pr === w ? nx : nx === w ? pr : null;
      return u;
    };
    const inSel = new Set();
    for (const c of ch) for (const v of c.vs) inSel.add(v);
    let moved = 0;
    for (const c of ch) {
      const vs = c.vs;
      const n = vs.length;
      vs.forEach((v, i) => {
        let a, b; // 基準にする有向の辺 a→b(鎖の向き)
        if (i < n - 1) [a, b] = [v, vs[i + 1]];
        else if (c.closed) [a, b] = [v, vs[0]];
        else [a, b] = [vs[i - 1], v];
        const sd = sides(a, b);
        const w = a === v ? b : a;
        const target = tt >= 0 ? otherEnd(sd.L, v, w) : otherEnd(sd.R, v, w);
        if (target == null || inSel.has(target)) return;
        m.v[v] = lerp3(m0.v[v], m0.v[target], Math.abs(tt));
        moved++;
      });
    }
    if (!moved) return { err: 'この辺ではすべらせられません(となりに辺をたどれる面が必要です)' };
    return { m, es: copyES(es) };
  }
  // 頂点スライド(Shift+V): 選んだ頂点を、つながった辺の p.i 番目(番号順)に沿って p.t(0〜1)だけすべらせる
  function opVertSlide(m0, es, p) {
    if (!es.v.size) return { err: 'すべらせる頂点を選んでください' };
    const t = topo(m0);
    const m = cloneEM(m0);
    const tt = clamp(p.t, 0, 1);
    for (const v of es.v) {
      const nb = t.ve[v].map((e) => (e.a === v ? e.b : e.a)).sort((x, y) => x - y);
      if (!nb.length) continue;
      const u = nb[((Math.round(p.i) % nb.length) + nb.length) % nb.length];
      m.v[v] = lerp3(m0.v[v], m0.v[u], tt);
    }
    return { m, es: copyES(es) };
  }

  // ナイフ(K): 画面上の線(カメラから見た平面 p.pl=[nx,ny,nz,d]、ローカル座標)で面を切る。p.ok(点)=線の範囲内で見えているか
  function opKnife(m0, es, p) {
    const [nx, ny, nz, d] = p.pl;
    const side = (q) => nx * q[0] + ny * q[1] + nz * q[2] - d;
    const t = topo(m0);
    const m = cloneEM(m0);
    const EPS = 1e-9;
    const cutE = new Map(); // 辺 → 新しい頂点
    const cutV = new Set(); // 平面の上にある元の頂点
    m0.v.forEach((q, i) => {
      if (Math.abs(side(q)) <= EPS && p.ok(q)) cutV.add(i);
    });
    for (const e of t.edges.values()) {
      const sa = side(m0.v[e.a]), sb = side(m0.v[e.b]);
      if ((sa > EPS && sb < -EPS) || (sa < -EPS && sb > EPS)) {
        const q = lerp3(m0.v[e.a], m0.v[e.b], sa / (sa - sb));
        if (!p.ok(q)) continue;
        cutE.set(e.k, m.v.length);
        m.v.push(q);
      }
    }
    if (!cutE.size && cutV.size < 2) return { err: 'ナイフの線が、見えている面と交差しませんでした' };
    const nf = [], nsm = [];
    const chords = [];
    m0.f.forEach((f, fi) => {
      const loop = [];
      const isCut = [];
      for (let j = 0; j < f.length; j++) {
        const a = f[j], b = f[(j + 1) % f.length];
        loop.push(a);
        isCut.push(cutV.has(a));
        const c = cutE.get(ek(a, b));
        if (c != null) {
          loop.push(c);
          isCut.push(true);
        }
      }
      const idx = [];
      isCut.forEach((x, i) => x && idx.push(i));
      const L = loop.length;
      if (idx.length === 2 && !(idx[1] - idx[0] === 1 || (idx[0] === 0 && idx[1] === L - 1))) {
        const [i, j] = idx;
        nf.push(loop.slice(i, j + 1), [...loop.slice(j), ...loop.slice(0, i + 1)]);
        nsm.push(m0.sm[fi], m0.sm[fi]);
        chords.push([loop[i], loop[j]]);
      } else {
        nf.push(loop);
        nsm.push(m0.sm[fi]);
      }
    });
    m.f = nf;
    m.sm = nsm;
    m._t = null;
    const sel = emptyES();
    for (const [a, b] of chords) sel.e.add(ek(a, b));
    for (const v of cutE.values()) sel.v.add(v);
    return { m, es: sel, mode: 'e' };
  }

  /* ============================ 5e. モディファイア(非破壊のメッシュ加工) ============================ */
  // オブジェクトごとに「モディファイアの積み重ね e.mods」を持つ。元のメッシュ(e.em)は書き換えず、
  // 画面に出す形は「e.em → 上から順にモディファイア → e.dm(評価後のメッシュ)」で毎回作り直す(rebuildGeo)。
  // どのモディファイアも「メッシュと設定 → 新しいメッシュ」の純粋関数(元のメッシュは書き換えない)。
  // 「適用」すると、結果が元のメッシュに焼き込まれ、そのモディファイアは積み重ねから消える。
  const MOD_FACE_LIMIT = 300000; // 結果の面の数の上限(重くなりすぎて画面が固まるのを防ぐ)
  let MODID = 1;
  const cloneMods = (a) => (a || []).map((m) => ({ id: m.id, type: m.type, on: m.on, open: m.open, p: JSON.parse(JSON.stringify(m.p)) }));
  const modsSig = (a) => JSON.stringify((a || []).map((m) => [m.type, m.on, m.p])); // 見た目だけの open は含めない
  const deg2rad = (d) => (d * Math.PI) / 180;

  // 近い頂点をひとつにまとめる(距離 d 以内)。まとめたあとにつぶれた面は消す
  function weldEM(m, d) {
    const dist = Math.max(d, 1e-7);
    const grid = new Map();
    const map = new Int32Array(m.v.length);
    const nv = [];
    const key = (x, y, z) => x + ',' + y + ',' + z;
    m.v.forEach((p, i) => {
      const cx = Math.floor(p[0] / dist), cy = Math.floor(p[1] / dist), cz = Math.floor(p[2] / dist);
      let found = -1;
      for (let dx = -1; dx <= 1 && found < 0; dx++)
        for (let dy = -1; dy <= 1 && found < 0; dy++)
          for (let dz = -1; dz <= 1 && found < 0; dz++) {
            const l = grid.get(key(cx + dx, cy + dy, cz + dz));
            if (!l) continue;
            for (const j of l) {
              const q2 = nv[j];
              if ((p[0] - q2[0]) ** 2 + (p[1] - q2[1]) ** 2 + (p[2] - q2[2]) ** 2 <= dist * dist) {
                found = j;
                break;
              }
            }
          }
      if (found < 0) {
        found = nv.length;
        nv.push(p.slice());
        const k = key(cx, cy, cz);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(found);
      }
      map[i] = found;
    });
    const f = [], sm = [], uv = [];
    m.f.forEach((fa, fi) => {
      const mp = fa.map((i) => map[i]);
      const g = [...new Set(mp)];
      if (g.length >= 3) {
        f.push(g);
        sm.push(m.sm[fi]);
        uv.push(m.uv && m.uv[fi] ? g.map((v) => m.uv[fi][mp.indexOf(v)]) : null);
      }
    });
    const rw = mkEM(nv, f, sm);
    rw.uv = m.uv ? uv : null;
    rw.seam = null;
    return rw;
  }

  // ミラー: 選んだ軸ごとに、オブジェクトの原点を通る面で反対側へ複製する(向きは外向きのまま)
  function modMirror(m, p) {
    let cur = m;
    for (let a = 0; a < 3; a++) {
      if (!p.axes[a]) continue;
      const thr = p.merge ? Math.max(0, +p.dist || 0) : -1;
      const v = cur.v.map((x) => x.slice());
      const map = new Array(v.length);
      for (let i = 0, n = v.length; i < n; i++) {
        if (thr >= 0 && Math.abs(v[i][a]) <= thr) {
          v[i][a] = 0; // 中心に近い頂点は面の上にそろえて、反対側と共有する
          map[i] = i;
        } else {
          const c = v[i].slice();
          c[a] = -c[a];
          map[i] = v.length;
          v.push(c);
        }
      }
      const f = cur.f.map((x) => x.slice());
      const sm = cur.sm.slice();
      const uv = cur.uv ? cur.uv.map((x) => x) : null;
      cur.f.forEach((fa, fi) => {
        if (fa.every((i) => map[i] === i)) return; // 全部が中心面の上にある面は、重なってしまうので複製しない
        f.push(fa.map((i) => map[i]).reverse());
        sm.push(cur.sm[fi]);
        if (uv) uv.push(cur.uv[fi] ? cur.uv[fi].slice().reverse() : null); // 反対側は同じUV(向きだけそろえる)
      });
      const nx = mkEM(v, f, sm);
      nx.uv = uv;
      cur = nx;
    }
    return cur;
  }

  // 配列: 同じ形を count 個ならべる。ずらす量 = 形の大きさ × 相対 + 定数。「つなぐ」で接した頂点を結合
  function modArray(m, p, warn) {
    let count = clamp(Math.round(+p.count || 1), 1, 200);
    const maxc = Math.max(1, Math.floor(MOD_FACE_LIMIT / Math.max(1, m.f.length)));
    if (count > maxc) {
      count = maxc;
      warn.push(`配列: 面が多すぎるため、個数を ${count} に制限しました`);
    }
    if (count <= 1) return m;
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const q2 of m.v) for (let i = 0; i < 3; i++) {
      mn[i] = Math.min(mn[i], q2[i]);
      mx[i] = Math.max(mx[i], q2[i]);
    }
    const off = [0, 1, 2].map((i) => (+p.rel[i] || 0) * (mx[i] - mn[i]) + (+p.abs[i] || 0));
    const v = [], f = [], sm = [], uv = [];
    for (let c = 0; c < count; c++) {
      const base = v.length;
      for (const q2 of m.v) v.push([q2[0] + off[0] * c, q2[1] + off[1] * c, q2[2] + off[2] * c]);
      m.f.forEach((fa, fi) => {
        f.push(fa.map((i) => i + base));
        sm.push(m.sm[fi]);
        uv.push(m.uv ? m.uv[fi] : null);
      });
    }
    const r = mkEM(v, f, sm);
    r.uv = m.uv ? uv : null;
    return p.merge ? weldEM(r, Math.max(0, +p.dist || 0)) : r;
  }

  // サブディビジョンサーフェス(Catmull-Clark)1回分。開いた形の縁は、縁だけを使ってなめらかにする
  // crease: 辺のクリース(0〜1)。1 ならすべてのレベルでその辺は鋭いまま、途中の値は鋭さが部分的(Blender の近似)。simple: 形をなめらかにせず、分割だけする
  function ccOnce(m, simple) {
    const t = topo(m);
    const nv = m.v.length;
    const fp = m.f.map((_, fi) => faceCenter(m, fi));
    const eIdx = new Map();
    let n = nv;
    for (const e of t.edges.values()) eIdx.set(e.k, n++);
    const fIdx = m.f.map((_, i) => n + i);
    const out = new Array(n + m.f.length);
    const cr = m.crease && m.crease.size ? m.crease : null;
    const crOf = (k) => (cr ? clamp(cr.get(k) || 0, 0, 1) : 0);
    for (const e of t.edges.values()) {
      const a = m.v[e.a], b = m.v[e.b];
      const mid = [0, 1, 2].map((i) => (a[i] + b[i]) / 2);
      if (e.fs.length === 2 && !simple) {
        const c1 = fp[e.fs[0]], c2 = fp[e.fs[1]];
        const sm0 = [0, 1, 2].map((i) => (a[i] + b[i] + c1[i] + c2[i]) / 4);
        const c = crOf(e.k);
        out[eIdx.get(e.k)] = c ? [0, 1, 2].map((i) => sm0[i] + (mid[i] - sm0[i]) * c) : sm0;
      } else out[eIdx.get(e.k)] = mid;
    }
    for (let i = 0; i < nv; i++) {
      const P = m.v[i], es = t.ve[i], fs = t.vf[i];
      if (!es.length || !fs.length || simple) {
        out[i] = P.slice();
        continue;
      }
      const nonMan = es.some((e) => e.fs.length > 2);
      const bnd = es.filter((e) => e.fs.length === 1);
      if (nonMan || bnd.length) {
        if (!nonMan && bnd.length === 2) {
          const s = [0, 0, 0];
          for (const e of bnd) {
            const o = m.v[e.a === i ? e.b : e.a];
            for (let c = 0; c < 3; c++) s[c] += o[c];
          }
          out[i] = [0, 1, 2].map((c) => (s[c] + 6 * P[c]) / 8);
        } else out[i] = P.slice();
        continue;
      }
      const k = fs.length;
      const F = [0, 0, 0], R = [0, 0, 0];
      for (const fi of fs) for (let c = 0; c < 3; c++) F[c] += fp[fi][c] / k;
      for (const e of es) {
        const a = m.v[e.a], b = m.v[e.b];
        for (let c = 0; c < 3; c++) R[c] += (a[c] + b[c]) / 2 / es.length;
      }
      let vp = [0, 1, 2].map((c) => (F[c] + 2 * R[c] + (k - 3) * P[c]) / k);
      if (cr) {
        const ce = es.filter((e) => crOf(e.k) > 0);
        if (ce.length === 2) {
          // クリースが2本通る頂点: クリースの線に沿ってなめらかにする(辺の上の曲線)
          const cv = (crOf(ce[0].k) + crOf(ce[1].k)) / 2;
          const A0 = m.v[ce[0].a === i ? ce[0].b : ce[0].a], B0 = m.v[ce[1].a === i ? ce[1].b : ce[1].a];
          vp = [0, 1, 2].map((c) => vp[c] + ((6 * P[c] + A0[c] + B0[c]) / 8 - vp[c]) * cv);
        } else if (ce.length >= 3) {
          // 3本以上: 角として固定する
          const cv = ce.reduce((a2, e) => a2 + crOf(e.k), 0) / ce.length;
          vp = [0, 1, 2].map((c) => vp[c] + (P[c] - vp[c]) * cv);
        }
      }
      out[i] = vp;
    }
    m.f.forEach((_, fi) => (out[fIdx[fi]] = fp[fi]));
    const f = [], sm = [], uv = [];
    const hu = !!m.uv;
    m.f.forEach((fa, fi) => {
      const k = fa.length;
      const U = hu ? m.uv[fi] : null;
      let c = null;
      if (U) c = [U.reduce((s2, p) => s2 + p[0], 0) / k, U.reduce((s2, p) => s2 + p[1], 0) / k]; // 面の中心のUV = 角のUVの平均
      for (let i = 0; i < k; i++) {
        f.push([fa[i], eIdx.get(ek(fa[i], fa[(i + 1) % k])), fIdx[fi], eIdx.get(ek(fa[(i + k - 1) % k], fa[i]))]);
        sm.push((m.sm[fi] & ~1) | 1); // 細分したあとはなめらかに表示する(マテリアルは引き継ぐ)
        if (U) {
          const a = U[i], b = U[(i + 1) % k], z = U[(i + k - 1) % k];
          uv.push([a.slice(), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], c.slice(), [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2]]);
        } else uv.push(null);
      }
    });
    const rc = mkEM(out, f, sm);
    rc.uv = hu ? uv : null;
    if (cr) {
      // 分けた辺の両半分に、クリースを引き継ぐ
      const nc = new Map();
      for (const [k, c] of cr) {
        const ei = eIdx.get(k);
        if (ei == null || !(c > 0)) continue;
        nc.set(ek(ekA(k), ei), c);
        nc.set(ek(ekB(k), ei), c);
      }
      rc.crease = nc.size ? nc : null;
    }
    return rc;
  }
  function modSubsurf(m, p, warn) {
    let cur = m;
    const lv = clamp(Math.round(+p.levels || 0), 0, 4);
    for (let l = 0; l < lv; l++) {
      let est = 0;
      for (const fa of cur.f) est += fa.length;
      if (est > MOD_FACE_LIMIT) {
        warn.push(`サブディビジョン: 面が多すぎるため、レベルを ${l} に制限しました`);
        break;
      }
      cur = ccOnce(cur, p.simple === true || p.simple === 'simple');
    }
    return cur;
  }

  // ソリッド化: 面に厚みをつける。閉じた形は内側にもう1枚(中空)、開いた形は縁をふさぐ
  function modSolidify(m, p) {
    const t = topo(m);
    const nv = m.v.length;
    const fn = m.f.map((_, i) => faceNormal(m, i));
    const vn = m.v.map(() => [0, 0, 0]);
    m.f.forEach((f, i) => {
      const k = f.length;
      for (let j = 0; j < k; j++) {
        const q2 = m.v[f[j]];
        const a = norm3(sub3(m.v[f[(j + 1) % k]], q2)), b = norm3(sub3(m.v[f[(j + k - 1) % k]], q2));
        const w = Math.acos(clamp(dot3(a, b), -1, 1));
        for (let c = 0; c < 3; c++) vn[f[j]][c] += fn[i][c] * w;
      }
    });
    const th = +p.thick || 0;
    const off = clamp(+p.off || 0, -1, 1);
    const outer = [], inner = [];
    for (let i = 0; i < nv; i++) {
      const nrm = norm3(vn[i]);
      let k = 1;
      if (p.even) {
        let s = 0;
        for (const fi of t.vf[i]) s += dot3(nrm, fn[fi]);
        const avg = t.vf[i].length ? s / t.vf[i].length : 1;
        k = 1 / clamp(avg, 0.3, 1); // 角で薄くならないよう、斜めの分だけ厚みを足す
      }
      const o = (th * (off + 1) * k) / 2, n2 = (th * (off - 1) * k) / 2;
      outer.push([0, 1, 2].map((c) => m.v[i][c] + nrm[c] * o));
      inner.push([0, 1, 2].map((c) => m.v[i][c] + nrm[c] * n2));
    }
    const f = m.f.map((x) => x.slice());
    const sm = m.sm.slice();
    const uv = m.uv ? m.uv.map((x) => x) : null;
    m.f.forEach((fa, fi) => {
      f.push(fa.map((i) => i + nv).reverse());
      sm.push(m.sm[fi]);
      if (uv) uv.push(m.uv[fi] ? m.uv[fi].slice().reverse() : null);
    });
    for (const e of t.edges.values()) {
      if (e.fs.length !== 1) continue;
      const fa = m.f[e.fs[0]];
      const j = fa.findIndex((x, idx) => x === e.a && fa[(idx + 1) % fa.length] === e.b);
      const s = j >= 0 ? e.a : e.b;
      const tt = j >= 0 ? e.b : e.a;
      f.push([tt, s, s + nv, tt + nv]);
      sm.push(m.sm[e.fs[0]] & ~1);
      if (uv) {
        const U = m.uv[e.fs[0]];
        const ca = U && U[fa.indexOf(s)], cb = U && U[fa.indexOf(tt)];
        uv.push(ca && cb ? [cb.slice(), ca.slice(), ca.slice(), cb.slice()] : null); // 縁の側面は、縁のUVを引きのばす
      }
    }
    const rs = mkEM([...outer, ...inner], f, sm);
    rs.uv = uv;
    return rs;
  }

  // 変形: ねじり・曲げ・先細り(形の大きさに合わせて、選んだ軸にそって変形)
  function modDeform(m, p) {
    const ax = Math.max(0, ['x', 'y', 'z'].indexOf(p.axis));
    const b = (ax + 1) % 3, c = (ax + 2) % 3;
    let lo = Infinity, hi = -Infinity;
    for (const q2 of m.v) {
      lo = Math.min(lo, q2[ax]);
      hi = Math.max(hi, q2[ax]);
    }
    const L = Math.max(hi - lo, 1e-9);
    const mid = (lo + hi) / 2;
    const ang = deg2rad(+p.angle || 0);
    const v = m.v.map((q2) => {
      const r = q2.slice();
      const tt = (q2[ax] - lo) / L;
      if (p.mode === 'twist') {
        const a = ang * (tt - 0.5);
        const cs = Math.cos(a), sn = Math.sin(a);
        r[b] = q2[b] * cs - q2[c] * sn;
        r[c] = q2[b] * sn + q2[c] * cs;
      } else if (p.mode === 'taper') {
        const s = 1 + (+p.factor || 0) * tt;
        r[b] = q2[b] * s;
        r[c] = q2[c] * s;
      } else if (Math.abs(ang) > 1e-6) {
        const R = L / ang;
        const th = ang * (tt - 0.5);
        const rr = R - q2[b];
        r[ax] = mid + rr * Math.sin(th);
        r[b] = R - rr * Math.cos(th);
      }
      return r;
    });
    return keepAttr(mkEM(v, m.f.map((x) => x.slice()), m.sm.slice()), m);
  }

  // スムーズ: 頂点を、つながった頂点の平均へ近づける(開いた形の縁は縮みます)
  function modSmooth(m, p) {
    const t = topo(m);
    const it = clamp(Math.round(+p.iter || 0), 0, 50);
    const fac = clamp(+p.factor || 0, 0, 2);
    let v = m.v.map((q2) => q2.slice());
    for (let k = 0; k < it; k++) {
      v = v.map((P, i) => {
        const es = t.ve[i];
        if (!es.length) return P;
        const s = [0, 0, 0];
        for (const e of es) {
          const o = v[e.a === i ? e.b : e.a];
          for (let c = 0; c < 3; c++) s[c] += o[c] / es.length;
        }
        return [0, 1, 2].map((c) => P[c] + (s[c] - P[c]) * fac);
      });
    }
    return keepAttr(mkEM(v, m.f.map((x) => x.slice()), m.sm.slice()), m);
  }

  function modTriangulate(m) {
    const f = [], sm = [], uv = [];
    m.f.forEach((fa, fi) => {
      for (const tr of triOf(m, fa)) {
        f.push(tr);
        sm.push(m.sm[fi]);
        uv.push(m.uv && m.uv[fi] ? tr.map((vi) => m.uv[fi][fa.indexOf(vi)]) : null);
      }
    });
    const rt = mkEM(m.v.map((q2) => q2.slice()), f, sm);
    rt.uv = m.uv ? uv : null;
    return rt;
  }

  /* ---- 5e-2. 追加のモディファイア(ベベル・ブーリアン・デシメート・ディスプレイス・エッジ分割・シュリンクラップ・キャスト・ワイヤーフレーム) ---- */
  // 他のオブジェクトを参照するモディファイアは、参照先をこのオブジェクトのローカル座標へ移した「メッシュ」を使う
  function opndMesh(ent, id) {
    const T = global.THREE;
    const o = id !== '' && id != null ? entry(+id) : null;
    if (!o || !ent || o === ent || (o.type && o.type !== 'mesh') || !o.em) return null;
    ent.mesh.updateMatrixWorld(true);
    o.mesh.updateMatrixWorld(true);
    const M = new T.Matrix4().copy(ent.mesh.matrixWorld).invert().multiply(o.mesh.matrixWorld);
    const e = M.elements;
    const src = o.dm || o.em;
    const v = src.v.map((p) => [e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12], e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13], e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14]]);
    let f = src.f.map((a) => a.slice());
    if (M.determinant() < 0) f = f.map((a) => a.reverse());
    return mkEM(v, f, src.sm.slice());
  }
  const bboxDiag = (m) => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const p of m.v) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], p[i]); mx[i] = Math.max(mx[i], p[i]); }
    return m.v.length ? Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) : 0;
  };

  // ベベル(モディファイア): 角度の大きい辺・シャープの辺・全辺を面取り(編集のベベルと同じ計算)
  function modBevel(m, p, warn) {
    const t = topo(m);
    const es = emptyES();
    const lim = Math.cos(deg2rad(clamp(+p.angle || 0, 0, 180)));
    for (const e of t.edges.values()) {
      if (e.fs.length !== 2) continue;
      let ok = p.limit === 'all';
      if (p.limit === 'angle') ok = dot3(faceNormal(m, e.fs[0]), faceNormal(m, e.fs[1])) <= lim;
      else if (p.limit === 'sharp') ok = !!(m.sharp && m.sharp.has(e.k));
      else if (p.limit === 'weight') ok = !!(m.bw && m.bw.get(e.k) > 0);
      if (ok) es.e.add(e.k);
    }
    if (!es.e.size) return m;
    const r = opBevel(m, es, { w: Math.max(1e-5, +p.w || 0.1), n: clamp(Math.round(+p.n || 1), 1, 8) });
    if (r.err) {
      warn.push('ベベル: ' + r.err);
      return m;
    }
    if (r.m.uv && r.m.uv.length !== r.m.f.length) r.m.uv = null;
    r.m.sharp = null;
    return r.m;
  }

  // ---- ブーリアン: 三角形の BSP(csg.js と同じ考え方)。閉じた形どうしで使う ----
  const CSG_TRI_LIMIT = 24000;
  function csgPoly(vs, tag, plane) {
    if (!plane) {
      const n = norm3(newell({ v: vs }, vs.map((_, i) => i)));
      plane = { n, w: dot3(n, vs[0]) };
    }
    return { v: vs, plane, tag };
  }
  const csgFlip = (pl) => {
    pl.v.reverse();
    pl.plane = { n: [-pl.plane.n[0], -pl.plane.n[1], -pl.plane.n[2]], w: -pl.plane.w };
  };
  function csgSplit(pl, poly, cf, cb, front, back, eps) {
    let pt = 0;
    const ty = [];
    for (const v of poly.v) {
      const d = dot3(pl.n, v) - pl.w;
      const k = d < -eps ? 2 : d > eps ? 1 : 0;
      pt |= k;
      ty.push(k);
    }
    if (pt === 0) (dot3(pl.n, poly.plane.n) > 0 ? cf : cb).push(poly);
    else if (pt === 1) front.push(poly);
    else if (pt === 2) back.push(poly);
    else {
      const fv = [], bv = [];
      const n = poly.v.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const ti = ty[i], tj = ty[j], vi = poly.v[i], vj = poly.v[j];
        if (ti !== 2) fv.push(vi);
        if (ti !== 1) bv.push(ti !== 2 ? vi.slice() : vi);
        if ((ti | tj) === 3) {
          const t = (pl.w - dot3(pl.n, vi)) / dot3(pl.n, sub3(vj, vi));
          const v = [vi[0] + (vj[0] - vi[0]) * t, vi[1] + (vj[1] - vi[1]) * t, vi[2] + (vj[2] - vi[2]) * t];
          fv.push(v);
          bv.push(v.slice());
        }
      }
      if (fv.length >= 3) front.push(csgPoly(fv, poly.tag, poly.plane));
      if (bv.length >= 3) back.push(csgPoly(bv, poly.tag, poly.plane));
    }
  }
  function CsgNode(polys, eps) {
    this.eps = eps;
    this.plane = null;
    this.front = null;
    this.back = null;
    this.polys = [];
    if (polys && polys.length) this.build(polys);
  }
  CsgNode.prototype.invert = function () {
    for (const p of this.polys) csgFlip(p);
    if (this.plane) this.plane = { n: [-this.plane.n[0], -this.plane.n[1], -this.plane.n[2]], w: -this.plane.w };
    const t = this.front;
    this.front = this.back;
    this.back = t;
    if (this.front) this.front.invert();
    if (this.back) this.back.invert();
  };
  CsgNode.prototype.clipPolys = function (polys) {
    if (!this.plane) return polys.slice();
    let f = [], b = [];
    for (const p of polys) csgSplit(this.plane, p, f, b, f, b, this.eps);
    f = this.front ? this.front.clipPolys(f) : f;
    b = this.back ? this.back.clipPolys(b) : [];
    return f.concat(b);
  };
  CsgNode.prototype.clipTo = function (bsp) {
    this.polys = bsp.clipPolys(this.polys);
    if (this.front) this.front.clipTo(bsp);
    if (this.back) this.back.clipTo(bsp);
  };
  CsgNode.prototype.all = function () {
    let r = this.polys.slice();
    if (this.front) r = r.concat(this.front.all());
    if (this.back) r = r.concat(this.back.all());
    return r;
  };
  CsgNode.prototype.build = function (polys) {
    if (!polys.length) return;
    if (!this.plane) this.plane = { n: polys[0].plane.n.slice(), w: polys[0].plane.w };
    const f = [], b = [];
    for (const p of polys) csgSplit(this.plane, p, this.polys, this.polys, f, b, this.eps);
    if (f.length) (this.front || (this.front = new CsgNode(null, this.eps))).build(f);
    if (b.length) (this.back || (this.back = new CsgNode(null, this.eps))).build(b);
  };
  function csgPolysOf(m, tagFn) {
    const out = [];
    m.f.forEach((fa, fi) => {
      for (const tr of triOf(m, fa)) {
        const vs = tr.map((i) => m.v[i].slice());
        const pl = csgPoly(vs, tagFn(m.sm[fi]));
        if (len3(newell({ v: vs }, [0, 1, 2])) > 1e-14) out.push(pl);
      }
    });
    return out;
  }
  // T字の隙間をふさぐ: 辺の途中にある別の頂点を、その辺に挿入する(ブーリアンの切り口で生じる)
  function fixTJunctions(m, eps) {
    const diag = Math.max(bboxDiag(m), 1e-9);
    const cell = Math.max(eps * 8, diag / 48);
    const key = (x, y, z) => x + '_' + y + '_' + z;
    const grid = new Map();
    m.v.forEach((P, i) => {
      const k = key(Math.floor(P[0] / cell), Math.floor(P[1] / cell), Math.floor(P[2] / cell));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    const ins = new Map(); // 辺 → [{t, v}](小さい頂点番号側から)
    const seen = new Set();
    for (const fa of m.f) {
      for (let i = 0; i < fa.length; i++) {
        const a = fa[i], b = fa[(i + 1) % fa.length];
        const k = ek(a, b);
        if (seen.has(k)) continue;
        seen.add(k);
        const lo = Math.min(a, b), hi = Math.max(a, b);
        const A = m.v[lo], B = m.v[hi];
        const d = sub3(B, A), L2 = dot3(d, d);
        if (L2 < 1e-20) continue;
        const c0 = [0, 1, 2].map((c) => Math.floor((Math.min(A[c], B[c]) - eps * 2) / cell));
        const c1 = [0, 1, 2].map((c) => Math.floor((Math.max(A[c], B[c]) + eps * 2) / cell));
        if ((c1[0] - c0[0] + 1) * (c1[1] - c0[1] + 1) * (c1[2] - c0[2] + 1) > 4096) continue;
        const hits = [];
        for (let x = c0[0]; x <= c1[0]; x++) for (let y = c0[1]; y <= c1[1]; y++) for (let z = c0[2]; z <= c1[2]; z++) {
          const l = grid.get(key(x, y, z));
          if (!l) continue;
          for (const vi of l) {
            if (vi === lo || vi === hi) continue;
            const P = m.v[vi];
            const t = dot3(sub3(P, A), d) / L2;
            if (t <= 1e-6 || t >= 1 - 1e-6) continue;
            const q2 = [A[0] + d[0] * t - P[0], A[1] + d[1] * t - P[1], A[2] + d[2] * t - P[2]];
            if (len3(q2) <= eps * 2) hits.push({ t, v: vi });
          }
        }
        if (hits.length) ins.set(k, hits.sort((p2, q2) => p2.t - q2.t).map((h) => h.v));
      }
    }
    if (!ins.size) return m;
    const f = m.f.map((fa) => {
      const o = [];
      for (let i = 0; i < fa.length; i++) {
        const a = fa[i], b = fa[(i + 1) % fa.length];
        o.push(a);
        const l = ins.get(ek(a, b));
        if (l) for (const v of a < b ? l : l.slice().reverse()) o.push(v);
      }
      return o;
    });
    const r = mkEM(m.v, f, m.sm.slice());
    r.uv = null;
    return r;
  }

  function modBoolean(m, p, warn, ent) {
    const B = opndMesh(ent, p.obj);
    if (!B) {
      warn.push('ブーリアン: 相手のオブジェクトを選んでください');
      return m;
    }
    const pa = csgPolysOf(m, (s) => s);
    const pb = csgPolysOf(B, (s) => s & 1); // 相手の面は、スムーズだけ引き継ぐ(マテリアルは先頭のスロット)
    if (pa.length + pb.length > CSG_TRI_LIMIT) {
      warn.push('ブーリアン: 三角形が多すぎるため(上限 ' + CSG_TRI_LIMIT + ')、飛ばしました');
      return m;
    }
    const eps = Math.max(1e-7, Math.max(bboxDiag(m), bboxDiag(B)) * 1e-6);
    const a = new CsgNode(pa, eps), b = new CsgNode(pb, eps);
    if (p.op === 'union') {
      a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert();
      a.build(b.all());
    } else if (p.op === 'inter') {
      a.invert(); b.clipTo(a); b.invert(); a.clipTo(b); b.clipTo(a);
      a.build(b.all());
      a.invert();
    } else {
      a.invert(); a.clipTo(b); b.clipTo(a); b.invert(); b.clipTo(a); b.invert();
      a.build(b.all());
      a.invert();
    }
    const v = [], f = [], sm = [];
    for (const pl of a.all()) {
      const base = v.length;
      for (const q2 of pl.v) v.push(q2);
      for (let i = 1; i < pl.v.length - 1; i++) {
        f.push([base, base + i, base + i + 1]);
        sm.push(pl.tag);
      }
    }
    if (!f.length) return mkEM([], [], []);
    const r = fixTJunctions(weldEM(mkEM(v, f, sm), eps * 4), eps * 4);
    r.uv = null;
    r.seam = null;
    return r;
  }

  // ---- デシメート(崩壊): 二次誤差(QEM)で辺をつぶして面を減らす。開いた縁は崩さないよう重みをかける ----
  function modDecimate(m, p, warn) {
    const ratio = clamp(+p.ratio || 1, 0.01, 1);
    if (ratio >= 0.999) return m;
    const tm = modTriangulate(m);
    const V = tm.v.map((x) => x.slice());
    const F = tm.f.map((x) => x.slice());
    const UVs = tm.uv || null;
    const nF0 = F.length;
    const target = Math.max(4, Math.floor(nF0 * ratio));
    const alive = new Uint8Array(nF0).fill(1);
    let nAlive = nF0;
    const vf = V.map(() => new Set());
    F.forEach((f, i) => f.forEach((v) => vf[v].add(i)));
    const Q = V.map(() => new Float64Array(10));
    const addPlane = (q, a, b, c, d, w) => {
      q[0] += w * a * a; q[1] += w * a * b; q[2] += w * a * c; q[3] += w * a * d;
      q[4] += w * b * b; q[5] += w * b * c; q[6] += w * b * d;
      q[7] += w * c * c; q[8] += w * c * d; q[9] += w * d * d;
    };
    const ecount = new Map();
    F.forEach((f) => {
      const n = newell({ v: V }, f);
      const l = len3(n);
      for (let i = 0; i < 3; i++) {
        const k = ek(f[i], f[(i + 1) % 3]);
        ecount.set(k, (ecount.get(k) || 0) + 1);
      }
      if (l < 1e-14) return;
      const a = n[0] / l, b = n[1] / l, c = n[2] / l;
      const d = -(a * V[f[0]][0] + b * V[f[0]][1] + c * V[f[0]][2]);
      for (const v of f) addPlane(Q[v], a, b, c, d, l / 2);
    });
    F.forEach((f) => {
      const n = norm3(newell({ v: V }, f));
      for (let i = 0; i < 3; i++) {
        const a = f[i], b = f[(i + 1) % 3];
        if (ecount.get(ek(a, b)) !== 1) continue; // 縁の辺: 縁に垂直な面を足して、縁が内側へ動くのを防ぐ
        const e = sub3(V[b], V[a]);
        const pn = norm3(cross3(e, n));
        const d = -dot3(pn, V[a]);
        const w = 1000 * (dot3(e, e) + 1e-6);
        addPlane(Q[a], pn[0], pn[1], pn[2], d, w);
        addPlane(Q[b], pn[0], pn[1], pn[2], d, w);
      }
    });
    const evalQ = (q, x, y, z) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const bestPos = (a, b) => {
      const q = new Float64Array(10);
      for (let i = 0; i < 10; i++) q[i] = Q[a][i] + Q[b][i];
      const A = V[a], B = V[b];
      const cands = [A, B, [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2]];
      const det = q[0] * (q[4] * q[7] - q[5] * q[5]) - q[1] * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * q[5] - q[4] * q[2]);
      if (Math.abs(det) > 1e-10) {
        const r0 = -q[3], r1 = -q[6], r2 = -q[8];
        const x = (r0 * (q[4] * q[7] - q[5] * q[5]) - q[1] * (r1 * q[7] - q[5] * r2) + q[2] * (r1 * q[5] - q[4] * r2)) / det;
        const y = (q[0] * (r1 * q[7] - q[5] * r2) - r0 * (q[1] * q[7] - q[5] * q[2]) + q[2] * (q[1] * r2 - r1 * q[2])) / det;
        const z = (q[0] * (q[4] * r2 - r1 * q[5]) - q[1] * (q[1] * r2 - r1 * q[2]) + r0 * (q[1] * q[5] - q[4] * q[2])) / det;
        const L = len3(sub3(A, B)) + 1e-12;
        const mid = cands[2];
        if (Number.isFinite(x + y + z) && Math.hypot(x - mid[0], y - mid[1], z - mid[2]) < 2 * L) cands.push([x, y, z]);
      }
      let best = null, bc = Infinity;
      for (const c of cands) {
        const cc = evalQ(q, c[0], c[1], c[2]);
        if (cc < bc) { bc = cc; best = c; }
      }
      return { pos: best, cost: Math.max(0, bc), q };
    };
    // 二分ヒープ(コスト順)。ver で古い項目を捨てる
    const H2 = [];
    const hpush = (it) => {
      H2.push(it);
      let i = H2.length - 1;
      while (i > 0) {
        const pI = (i - 1) >> 1;
        if (H2[pI].c <= H2[i].c) break;
        [H2[pI], H2[i]] = [H2[i], H2[pI]];
        i = pI;
      }
    };
    const hpop = () => {
      const top = H2[0];
      const last = H2.pop();
      if (H2.length) {
        H2[0] = last;
        let i = 0;
        for (;;) {
          let l = 2 * i + 1, r = l + 1, s = i;
          if (l < H2.length && H2[l].c < H2[s].c) s = l;
          if (r < H2.length && H2[r].c < H2[s].c) s = r;
          if (s === i) break;
          [H2[s], H2[i]] = [H2[i], H2[s]];
          i = s;
        }
      }
      return top;
    };
    const ver = new Int32Array(V.length);
    const removed = new Uint8Array(V.length);
    const nbrs = (v) => {
      const s = new Set();
      for (const fi of vf[v]) for (const w of F[fi]) if (w !== v) s.add(w);
      return s;
    };
    const pushEdge = (a, b) => {
      const r = bestPos(a, b);
      hpush({ c: r.cost, a, b, va: ver[a], vb: ver[b] });
    };
    for (const k of ecount.keys()) pushEdge(ekA(k), ekB(k));
    let guard = 0;
    while (nAlive > target && H2.length && guard++ < 4e6) {
      const it = hpop();
      const { a, b } = it;
      if (removed[a] || removed[b] || ver[a] !== it.va || ver[b] !== it.vb) continue;
      const shared = [];
      for (const fi of vf[a]) if (vf[b].has(fi)) shared.push(fi);
      if (!shared.length) continue;
      const na = nbrs(a), nb = nbrs(b);
      let common = 0;
      for (const w of na) if (nb.has(w)) common++;
      if (common !== shared.length) continue; // 位相が壊れるのでやらない
      const { pos, q } = bestPos(a, b);
      let ok = true;
      const check = (v, fs) => {
        for (const fi of fs) {
          if (shared.includes(fi)) continue;
          const f = F[fi];
          const P0 = f.map((x) => V[x]);
          const P1 = f.map((x) => (x === a || x === b ? pos : V[x]));
          const n0 = newell({ v: P0 }, [0, 1, 2]), n1 = newell({ v: P1 }, [0, 1, 2]);
          const l0 = len3(n0), l1 = len3(n1);
          if (l1 < 1e-14 || (l0 > 1e-14 && dot3(n0, n1) / (l0 * l1) < 0.2)) { ok = false; return; }
        }
      };
      check(a, vf[a]);
      if (ok) check(b, vf[b]);
      if (!ok) continue;
      for (const fi of [...vf[b]]) {
        if (shared.includes(fi)) {
          alive[fi] = 0;
          nAlive--;
          for (const w of F[fi]) vf[w].delete(fi);
        } else {
          F[fi] = F[fi].map((x) => (x === b ? a : x));
          vf[b].delete(fi);
          vf[a].add(fi);
        }
      }
      V[a] = pos;
      Q[a] = q;
      removed[b] = 1;
      ver[a]++;
      ver[b]++;
      for (const w of nbrs(a)) {
        ver[w] += 0;
        pushEdge(a, w);
      }
    }
    const map = new Int32Array(V.length).fill(-1);
    const nv = [];
    const nf = [], nsm = [], nuv = [];
    F.forEach((f, i) => {
      if (!alive[i]) return;
      nf.push(f.map((x) => {
        if (map[x] < 0) { map[x] = nv.length; nv.push(V[x]); }
        return map[x];
      }));
      nsm.push(tm.sm[i]);
      nuv.push(UVs ? UVs[i] : null);
    });
    const r = mkEM(nv, nf, nsm);
    r.uv = UVs ? nuv : null;
    return r;
  }

  // ---- ディスプレイス: ノイズなどで頂点を法線方向(または軸)へ動かす ----
  const hash3 = (x, y, z, s) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483629) + Math.imul(s, 1274126177)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  };
  const vnoise = (x, y, z, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const sm = (t) => t * t * (3 - 2 * t);
    const fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
    const L = (a, b, t) => a + (b - a) * t;
    const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, s);
    return L(L(L(c(0, 0, 0), c(1, 0, 0), fx), L(c(0, 1, 0), c(1, 1, 0), fx), fy), L(L(c(0, 0, 1), c(1, 0, 1), fx), L(c(0, 1, 1), c(1, 1, 1), fx), fy), fz);
  };
  const cellNoise = (x, y, z, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    let d = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const px = xi + a + hash3(xi + a, yi + b, zi + c, s), py = yi + b + hash3(xi + a, yi + b, zi + c, s + 7), pz = zi + c + hash3(xi + a, yi + b, zi + c, s + 13);
      d = Math.min(d, Math.hypot(px - x, py - y, pz - z));
    }
    return clamp(d, 0, 1);
  };
  function texVal(p, x, y, z) {
    const sc = Math.max(1e-6, +p.scale || 1);
    x /= sc; y /= sc; z /= sc;
    const seed = Math.round(+p.seed || 0);
    const oc = clamp(Math.round(+p.oct || 1), 1, 8);
    if (p.tex === 'cell') return cellNoise(x, y, z, seed);
    if (p.tex === 'wave') return 0.5 + 0.5 * Math.sin((x + y + z) * Math.PI * 2);
    let sum = 0, amp = 1, tot = 0, fr = 1;
    for (let i = 0; i < oc; i++) {
      let n = vnoise(x * fr, y * fr, z * fr, seed + i);
      if (p.tex === 'ridged') n = 1 - Math.abs(2 * n - 1);
      sum += n * amp;
      tot += amp;
      amp *= 0.5;
      fr *= 2;
    }
    return sum / tot;
  }
  function vertNormals(m) {
    const vn = m.v.map(() => [0, 0, 0]);
    m.f.forEach((f, i) => {
      const n = faceNormal(m, i), k = f.length;
      for (let j = 0; j < k; j++) {
        const q2 = m.v[f[j]];
        const a = norm3(sub3(m.v[f[(j + 1) % k]], q2)), b = norm3(sub3(m.v[f[(j + k - 1) % k]], q2));
        const w = Math.acos(clamp(dot3(a, b), -1, 1));
        for (let c = 0; c < 3; c++) vn[f[j]][c] += n[c] * w;
      }
    });
    return vn.map(norm3);
  }
  function modDisplace(m, p) {
    const vn = p.dir === 'normal' ? vertNormals(m) : null;
    const ax = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[p.dir];
    const st = +p.strength || 0, mid = +p.mid;
    const off = p.off || [0, 0, 0];
    const v = m.v.map((q2, i) => {
      const t = texVal(p, q2[0] + (+off[0] || 0), q2[1] + (+off[1] || 0), q2[2] + (+off[2] || 0));
      const d = (t - (Number.isFinite(mid) ? mid : 0.5)) * st;
      const dir = vn ? vn[i] : ax;
      return [q2[0] + dir[0] * d, q2[1] + dir[1] * d, q2[2] + dir[2] * d];
    });
    return keepAttr(mkEM(v, m.f.map((x) => x.slice()), m.sm.slice()), m);
  }

  // ---- エッジ分割: 角度の大きい辺・シャープの辺で、頂点を分けて硬い陰影にする ----
  function modEdgeSplit(m, p) {
    const t = topo(m);
    const lim = Math.cos(deg2rad(clamp(+p.angle || 0, 0, 180)));
    const split = new Set();
    for (const e of t.edges.values()) {
      if (e.fs.length !== 2) continue;
      if (p.byAngle && dot3(faceNormal(m, e.fs[0]), faceNormal(m, e.fs[1])) <= lim) split.add(e.k);
      else if (p.bySharp && m.sharp && m.sharp.has(e.k)) split.add(e.k);
    }
    if (!split.size) return m;
    const nv = m.v.map((x) => x.slice());
    const f = m.f.map((x) => x.slice());
    for (let v = 0; v < m.v.length; v++) {
      const fs = t.vf[v];
      if (fs.length < 2) continue;
      const par = new Map(fs.map((x) => [x, x]));
      const fnd = (x) => {
        while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); }
        return x;
      };
      for (const e of t.ve[v]) if (e.fs.length === 2 && !split.has(e.k)) par.set(fnd(e.fs[0]), fnd(e.fs[1]));
      const idx = new Map();
      for (const fi of fs) {
        const r = fnd(fi);
        if (!idx.has(r)) idx.set(r, idx.size === 0 ? v : (nv.push(m.v[v].slice()), nv.length - 1));
        f[fi][m.f[fi].indexOf(v)] = idx.get(r);
      }
    }
    const r = mkEM(nv, f, m.sm.slice());
    r.uv = m.uv;
    return r;
  }

  // ---- シュリンクラップ: 他のオブジェクトの表面へ頂点を寄せる ----
  function closestOnTri(P, a, b, c) {
    const ab = sub3(b, a), ac = sub3(c, a), ap = sub3(P, a);
    const d1 = dot3(ab, ap), d2 = dot3(ac, ap);
    if (d1 <= 0 && d2 <= 0) return a;
    const bp = sub3(P, b), d3 = dot3(ab, bp), d4 = dot3(ac, bp);
    if (d3 >= 0 && d4 <= d3) return b;
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) { const t = d1 / (d1 - d3); return [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]; }
    const cp = sub3(P, c), d5 = dot3(ab, cp), d6 = dot3(ac, cp);
    if (d6 >= 0 && d5 <= d6) return c;
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) { const t = d2 / (d2 - d6); return [a[0] + ac[0] * t, a[1] + ac[1] * t, a[2] + ac[2] * t]; }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const t = (d4 - d3) / (d4 - d3 + d5 - d6); return [b[0] + (c[0] - b[0]) * t, b[1] + (c[1] - b[1]) * t, b[2] + (c[2] - b[2]) * t]; }
    const den = 1 / (va + vb + vc), vv = vb * den, ww = vc * den;
    return [a[0] + ab[0] * vv + ac[0] * ww, a[1] + ab[1] * vv + ac[1] * ww, a[2] + ab[2] * vv + ac[2] * ww];
  }
  function rayTri(o, d, a, b, c) {
    const e1 = sub3(b, a), e2 = sub3(c, a), pv = cross3(d, e2), det = dot3(e1, pv);
    if (Math.abs(det) < 1e-14) return null;
    const inv = 1 / det, tv = sub3(o, a), u = dot3(tv, pv) * inv;
    if (u < 0 || u > 1) return null;
    const qv = cross3(tv, e1), v = dot3(d, qv) * inv;
    if (v < 0 || u + v > 1) return null;
    return dot3(e2, qv) * inv;
  }
  function modShrinkwrap(m, p, warn, ent) {
    const B = opndMesh(ent, p.obj);
    if (!B) {
      warn.push('シュリンクラップ: 相手のオブジェクトを選んでください');
      return m;
    }
    const tris = [];
    B.f.forEach((f) => { for (const tr of triOf(B, f)) tris.push(tr.map((i) => B.v[i])); });
    if (m.v.length * tris.length > 8e7) {
      warn.push('シュリンクラップ: 計算が重すぎるため飛ばしました(頂点×三角形が多すぎます)');
      return m;
    }
    const off = +p.offset || 0;
    const vn = vertNormals(m);
    const v = m.v.map((P, i) => {
      let hit = null;
      if (p.mode === 'project') {
        let bt = Infinity;
        for (const d of [vn[i], [-vn[i][0], -vn[i][1], -vn[i][2]]]) {
          if (len3(d) < 1e-9) continue;
          for (const [a, b, c] of tris) {
            const t = rayTri(P, d, a, b, c);
            if (t != null && t >= 0 && t < bt) { bt = t; hit = [P[0] + d[0] * t, P[1] + d[1] * t, P[2] + d[2] * t]; }
          }
          if (hit && p.proj !== 'both') break;
        }
      } else {
        let bd = Infinity;
        for (const [a, b, c] of tris) {
          const C = closestOnTri(P, a, b, c);
          const d = (C[0] - P[0]) ** 2 + (C[1] - P[1]) ** 2 + (C[2] - P[2]) ** 2;
          if (d < bd) { bd = d; hit = C; }
        }
      }
      if (!hit) return P.slice();
      if (!off) return hit;
      const dir = norm3(sub3(P, hit));
      const use = len3(dir) > 1e-9 ? dir : vn[i];
      return [hit[0] + use[0] * off, hit[1] + use[1] * off, hit[2] + use[2] * off];
    });
    return keepAttr(mkEM(v, m.f.map((x) => x.slice()), m.sm.slice()), m);
  }

  // ---- キャスト: 球・円柱・直方体の形へ寄せる ----
  function modCast(m, p) {
    const fac = +p.factor || 0;
    let c = [0, 0, 0];
    if (m.v.length) {
      for (const q2 of m.v) for (let i = 0; i < 3; i++) c[i] += q2[i] / m.v.length;
    }
    const ax = p.axes || [true, true, true];
    const v = m.v.map((q2) => {
      const d = [ax[0] ? q2[0] - c[0] : 0, ax[1] ? q2[1] - c[1] : 0, ax[2] ? q2[2] - c[2] : 0];
      let r = +p.radius;
      let tg;
      if (p.shape === 'cuboid') {
        const mx = Math.max(Math.abs(d[0]), Math.abs(d[1]), Math.abs(d[2]), 1e-12);
        const R = r > 0 ? r : len3(d);
        tg = d.map((x) => (x / mx) * R);
        // 立方体: いちばん長い成分を半径にそろえる
        const k = R / mx;
        tg = d.map((x) => x * k);
      } else {
        const l = p.shape === 'cylinder' ? Math.hypot(d[0], d[2]) : len3(d);
        const R = r > 0 ? r : l;
        const k = l > 1e-12 ? R / l : 1;
        tg = p.shape === 'cylinder' ? [d[0] * k, d[1], d[2] * k] : d.map((x) => x * k);
      }
      return [0, 1, 2].map((i) => (ax[i] ? q2[i] + (c[i] + tg[i] - q2[i]) * fac : q2[i]));
    });
    return keepAttr(mkEM(v, m.f.map((x) => x.slice()), m.sm.slice()), m);
  }

  // ---- ワイヤーフレーム: 辺ごとに四角い角柱をつくる(辺の太さ) ----
  function modWireframe(m, p, warn) {
    const t = topo(m);
    if (t.edges.size * 6 > MOD_FACE_LIMIT) {
      warn.push('ワイヤーフレーム: 辺が多すぎるため飛ばしました');
      return m;
    }
    const h = Math.max(1e-5, +p.thick || 0.05) / 2;
    const v = [], f = [], sm = [];
    for (const e of t.edges.values()) {
      const A = m.v[e.a], B = m.v[e.b];
      const d = norm3(sub3(B, A));
      if (len3(d) < 1e-9) continue;
      const u = norm3(Math.abs(d[1]) < 0.9 ? cross3(d, [0, 1, 0]) : cross3(d, [1, 0, 0]));
      const w = cross3(d, u); // u × w = d になる向き
      const wv = [u[0] * 1, u[1], u[2]];
      const w2 = norm3(cross3(d, wv));
      const uu = norm3(cross3(w2, d));
      // 輪(反時計回り): +u+w, -u+w, -u-w, +u-w
      const sg = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      const ring = (P) => sg.map(([a, b]) => [P[0] + (uu[0] * a + w2[0] * b) * h, P[1] + (uu[1] * a + w2[1] * b) * h, P[2] + (uu[2] * a + w2[2] * b) * h]);
      const base = v.length;
      for (const q2 of ring(A)) v.push(q2);
      for (const q2 of ring(B)) v.push(q2);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        f.push([base + i, base + j, base + 4 + j, base + 4 + i]);
        sm.push(0);
      }
      f.push([base + 4, base + 5, base + 6, base + 7]);
      sm.push(0);
      f.push([base + 3, base + 2, base + 1, base]);
      sm.push(0);
    }
    if (!f.length) return m;
    const r = mkEM(v, f, sm);
    return r;
  }

  // モディファイアの種類。fields は、プロパティの設定欄を自動で作るための定義
  //   t: bool | num | int | enum | vec3 | axes   show(p): 条件つきで表示
  const AX_OPTS = [['x', 'X'], ['y', 'Y'], ['z', 'Z']];
  const MODS = {
    mirror: {
      label: 'ミラー',
      def: () => ({ axes: [true, false, false], merge: true, dist: 0.001 }),
      fields: [
        { k: 'axes', t: 'axes', label: '軸' },
        { k: 'merge', t: 'bool', label: '中心でつなぐ' },
        { k: 'dist', t: 'num', label: 'つなぐ距離', min: 0, max: 1, step: 0.001, show: (p) => p.merge },
      ],
      run: modMirror,
    },
    array: {
      label: '配列',
      def: () => ({ count: 3, rel: [1, 0, 0], abs: [0, 0, 0], merge: false, dist: 0.001 }),
      fields: [
        { k: 'count', t: 'int', label: '個数', min: 1, max: 200 },
        { k: 'rel', t: 'vec3', label: '相対(大きさ比)', step: 0.1 },
        { k: 'abs', t: 'vec3', label: '定数(m)', step: 0.1 },
        { k: 'merge', t: 'bool', label: '接した頂点をつなぐ' },
        { k: 'dist', t: 'num', label: 'つなぐ距離', min: 0, max: 1, step: 0.001, show: (p) => p.merge },
      ],
      run: modArray,
    },
    subsurf: {
      label: 'サブディビジョン',
      def: () => ({ levels: 1, simple: false }),
      fields: [
        { k: 'levels', t: 'int', label: 'レベル', min: 0, max: 4 },
        { k: 'simple', t: 'bool', label: 'シンプル(分割だけ・形を丸めない)' },
      ],
      hint: '編集モードで辺に付けたクリース(Shift+E)が反映されます。',
      run: modSubsurf,
    },
    solidify: {
      label: 'ソリッド化',
      def: () => ({ thick: 0.1, off: -1, even: true }),
      fields: [
        { k: 'thick', t: 'num', label: '厚み(m)', step: 0.01 },
        { k: 'off', t: 'num', label: 'オフセット', min: -1, max: 1, step: 0.1 },
        { k: 'even', t: 'bool', label: '均一な厚み' },
      ],
      run: modSolidify,
    },
    deform: {
      label: '変形(ねじり・曲げ・先細り)',
      hint: '変形は頂点をずらすだけなので、頂点が少ない(面が大きい)メッシュはきれいに変形しません。先にサブディビジョンなどで細かくするか、編集モードのループカットで分割してください。',
      def: () => ({ mode: 'twist', axis: 'y', angle: 90, factor: -0.5 }),
      fields: [
        { k: 'mode', t: 'enum', label: '種類', opts: [['twist', 'ねじり'], ['bend', '曲げ'], ['taper', '先細り']] },
        { k: 'axis', t: 'enum', label: '軸', opts: AX_OPTS },
        { k: 'angle', t: 'num', label: '角度(°)', step: 5, show: (p) => p.mode !== 'taper' },
        { k: 'factor', t: 'num', label: '先端の倍率-1', step: 0.1, show: (p) => p.mode === 'taper' },
      ],
      run: modDeform,
    },
    smooth: {
      label: 'スムーズ',
      def: () => ({ factor: 0.5, iter: 1 }),
      fields: [
        { k: 'factor', t: 'num', label: '係数', min: 0, max: 2, step: 0.1 },
        { k: 'iter', t: 'int', label: '回数', min: 0, max: 50 },
      ],
      run: modSmooth,
    },
    triangulate: { label: '三角化', def: () => ({}), fields: [], run: modTriangulate },
    weld: {
      label: '頂点の結合',
      def: () => ({ dist: 0.001 }),
      fields: [{ k: 'dist', t: 'num', label: '距離(m)', min: 0, max: 10, step: 0.001 }],
      run: (m, p) => weldEM(m, Math.max(0, +p.dist || 0)),
    },
  };
  // ミラーの基準オブジェクト: そのオブジェクトの原点を通る面で反転する
  function modMirrorObj(m, p, warn, ent) {
    const o = p.obj !== '' && p.obj != null ? entry(+p.obj) : null;
    if (!o || !ent || o === ent) return modMirror(m, p);
    const T = global.THREE;
    ent.mesh.updateMatrixWorld(true);
    o.mesh.updateMatrixWorld(true);
    const M = new T.Matrix4().copy(o.mesh.matrixWorld).invert().multiply(ent.mesh.matrixWorld);
    const Mi = M.clone().invert();
    const tf = (vs, mat) => {
      const e = mat.elements;
      return vs.map((q2) => [e[0] * q2[0] + e[4] * q2[1] + e[8] * q2[2] + e[12], e[1] * q2[0] + e[5] * q2[1] + e[9] * q2[2] + e[13], e[2] * q2[0] + e[6] * q2[1] + e[10] * q2[2] + e[14]]);
    };
    const a = mkEM(tf(m.v, M), m.f.map((x) => x.slice()), m.sm.slice());
    a.uv = m.uv;
    const r = modMirror(a, p);
    r.v = tf(r.v, Mi);
    return r;
  }
  MODS.mirror.def = () => ({ axes: [true, false, false], merge: true, dist: 0.001, obj: '' });
  MODS.mirror.fields.push({ k: 'obj', t: 'obj', label: '基準オブジェクト(なければ原点)' });
  MODS.mirror.run = modMirrorObj;
  const ANG_FIELD = { k: 'angle', t: 'num', label: '角度(度)', min: 0, max: 180, step: 1 };
  Object.assign(MODS, {
    bevel: {
      label: 'ベベル',
      def: () => ({ w: 0.1, n: 2, limit: 'angle', angle: 30 }),
      fields: [
        { k: 'w', t: 'num', label: '幅(m)', min: 0.0001, step: 0.01 },
        { k: 'n', t: 'int', label: '分割数(丸め)', min: 1, max: 8 },
        { k: 'limit', t: 'enum', label: '対象の辺', opts: [['angle', '角度で'], ['sharp', 'シャープの辺'], ['weight', 'ベベルの重みがある辺'], ['all', 'すべての辺']] },
        Object.assign({ show: (p) => p.limit === 'angle' }, ANG_FIELD),
      ],
      hint: '両側に面がある辺だけが対象です。幅が辺の長さの半分に近づくと自動で縮みます。',
      run: modBevel,
    },
    boolean: {
      label: 'ブーリアン',
      def: () => ({ op: 'diff', obj: '' }),
      fields: [
        { k: 'op', t: 'enum', label: '演算', opts: [['diff', '差分(引く)'], ['union', '和(合体)'], ['inter', '交差(重なり)']] },
        { k: 'obj', t: 'obj', label: '相手のオブジェクト' },
      ],
      hint: '閉じた形どうしで使います。相手を動かすと、決定(マウスを離す)のあとで結果が更新されます。結果は三角形になります。',
      run: modBoolean,
    },
    decimate: {
      label: 'デシメート',
      def: () => ({ ratio: 0.5 }),
      fields: [{ k: 'ratio', t: 'num', label: '残す割合', min: 0.01, max: 1, step: 0.05 }],
      hint: '面を三角形にして、形の変化が小さい辺からつぶして減らします。開いた縁はなるべく保ちます。',
      run: modDecimate,
    },
    displace: {
      label: 'ディスプレイス',
      def: () => ({ tex: 'fbm', dir: 'normal', strength: 0.3, mid: 0.5, scale: 1, oct: 3, seed: 0, off: [0, 0, 0] }),
      fields: [
        { k: 'tex', t: 'enum', label: 'パターン', opts: [['fbm', 'ノイズ(なめらか)'], ['ridged', 'ノイズ(尾根)'], ['cell', 'セル(ボロノイ)'], ['wave', '波']] },
        { k: 'dir', t: 'enum', label: '方向', opts: [['normal', '法線'], ['x', 'X'], ['y', 'Y'], ['z', 'Z']] },
        { k: 'strength', t: 'num', label: '強さ', step: 0.05 },
        { k: 'mid', t: 'num', label: '基準(中間値)', min: 0, max: 1, step: 0.05 },
        { k: 'scale', t: 'num', label: 'パターンの大きさ', min: 0.01, step: 0.1 },
        { k: 'oct', t: 'int', label: '細かさ(重ね数)', min: 1, max: 8, show: (p) => p.tex === 'fbm' || p.tex === 'ridged' },
        { k: 'seed', t: 'int', label: 'シード' },
        { k: 'off', t: 'vec3', label: '位置のずらし', step: 0.1 },
      ],
      hint: '頂点を動かすだけなので、頂点が少ないメッシュは細かく変形しません(先にサブディビジョンなどで細かくします)。',
      run: modDisplace,
    },
    edgesplit: {
      label: 'エッジ分割',
      def: () => ({ byAngle: true, angle: 30, bySharp: true }),
      fields: [
        { k: 'byAngle', t: 'bool', label: '角度で分ける' },
        Object.assign({ show: (p) => p.byAngle }, ANG_FIELD),
        { k: 'bySharp', t: 'bool', label: 'シャープの辺で分ける' },
      ],
      run: modEdgeSplit,
    },
    shrinkwrap: {
      label: 'シュリンクラップ',
      def: () => ({ mode: 'nearest', obj: '', offset: 0, proj: 'one' }),
      fields: [
        { k: 'mode', t: 'enum', label: '方式', opts: [['nearest', '最も近い表面'], ['project', '法線方向に投影']] },
        { k: 'obj', t: 'obj', label: '相手のオブジェクト' },
        { k: 'offset', t: 'num', label: 'オフセット(m)', step: 0.01 },
        { k: 'proj', t: 'enum', label: '投影の向き', opts: [['one', '法線の向き(なければ逆)'], ['both', '両方向の近い方']], show: (p) => p.mode === 'project' },
      ],
      run: modShrinkwrap,
    },
    cast: {
      label: 'キャスト',
      def: () => ({ shape: 'sphere', factor: 1, radius: 0, axes: [true, true, true] }),
      fields: [
        { k: 'shape', t: 'enum', label: '形', opts: [['sphere', '球'], ['cylinder', '円柱(Y軸)'], ['cuboid', '直方体']] },
        { k: 'factor', t: 'num', label: '係数', min: -2, max: 2, step: 0.1 },
        { k: 'radius', t: 'num', label: '半径(0=自動)', min: 0, step: 0.1 },
        { k: 'axes', t: 'axes', label: '軸' },
      ],
      run: modCast,
    },
    wireframe: {
      label: 'ワイヤーフレーム',
      def: () => ({ thick: 0.05 }),
      fields: [{ k: 'thick', t: 'num', label: '太さ(m)', min: 0.0001, step: 0.01 }],
      hint: '辺ごとに四角い角柱を置きます(つなぎ目は重なります)。',
      run: modWireframe,
    },
  });



  /* ---- 5e-3. 追加のモディファイア(第3弾): スクリュー・ウェーブ・ビルド・リメッシュ ---- */
  // 符号つき体積(閉じた形の向きの判定用)
  function signedVolume(m) {
    let s = 0;
    for (const f of m.f) for (const tr of triOf(m, f)) s += dot3(m.v[tr[0]], cross3(m.v[tr[1]], m.v[tr[2]])) / 6;
    return s;
  }
  // スクリュー(旋盤): 面の外周(開いた縁。なければ全辺)を軸のまわりにまわして面を張る
  function modScrew(m, p, warn) {
    const ax = clamp(Math.round(+p.axis || 0), 0, 2);
    const steps = clamp(Math.round(+p.steps || 16), 1, 256);
    const iters = clamp(Math.round(+p.iter || 1), 1, 16);
    const ang = deg2rad(+p.angle);
    const off = +p.offset || 0;
    const t = topo(m);
    let edges = [...t.edges.values()].filter((e) => e.fs.length === 1);
    if (!edges.length) edges = [...t.edges.values()];
    if (!edges.length) throw new Error('面がありません');
    const dirE = edges.map((e) => {
      const f = m.f[e.fs[0]];
      const i = f.indexOf(e.a);
      return f[(i + 1) % f.length] === e.b ? [e.a, e.b] : [e.b, e.a];
    });
    const idx = new Map();
    const prof = [];
    for (const [a, b] of dirE) for (const v of [a, b]) if (!idx.has(v)) { idx.set(v, prof.length); prof.push(v); }
    const total = steps * iters;
    const closed = Math.abs(Math.abs(ang) - Math.PI * 2) < 1e-6 && Math.abs(off) < 1e-9;
    const rings = closed ? total : total + 1;
    if (rings * prof.length > 400000) throw new Error('頂点が多すぎます(分割数を減らしてください)');
    const ia = (ax + 1) % 3, ib = (ax + 2) % 3;
    const v = [];
    for (let r = 0; r < rings; r++) {
      const th = ((ang * (p.flip ? -1 : 1)) / steps) * r;
      const c = Math.cos(th), s = Math.sin(th), dz = (off * r) / steps;
      for (const vi of prof) {
        const q = m.v[vi].slice();
        const a = q[ia], b = q[ib];
        q[ia] = a * c - b * s;
        q[ib] = a * s + b * c;
        q[ax] += dz;
        v.push(q);
      }
    }
    const f = [];
    const np = prof.length;
    for (let r = 0; r < (closed ? total : total); r++) {
      const r2 = (r + 1) % rings;
      for (const [a, b] of dirE) f.push([r * np + idx.get(a), r * np + idx.get(b), r2 * np + idx.get(b), r2 * np + idx.get(a)]);
    }
    let out = mkEM(v, f, f.map(() => (p.smooth ? 1 : 0)));
    if (closed && signedVolume(out) < 0) {
      out = mkEM(v, f.map((x) => x.slice().reverse()), out.sm);
    }
    return out;
  }
  // ウェーブ: 中心から広がる波(time を動かすとアニメーションできる)
  function modWave(m, p) {
    const dir = p.dir || 'z';
    const nrm = dir === 'normal' ? vertNormals(m) : null;
    const ax = dir === 'x' ? 0 : dir === 'y' ? 1 : 2;
    const ia = (ax + 1) % 3, ib = (ax + 2) % 3;
    const width = Math.max(1e-4, +p.width || 1), height = +p.height || 0, time = +p.time || 0, fall = Math.max(0, +p.falloff || 0);
    const cx = +p.cx || 0, cy = +p.cy || 0;
    const v = m.v.map((q, i) => {
      const d = Math.hypot(q[ia] - cx, q[ib] - cy);
      let amp = Math.sin((d / width - time) * Math.PI * 2) * height;
      if (fall > 0) amp *= Math.max(0, 1 - d / fall);
      const r = q.slice();
      if (nrm) for (let k = 0; k < 3; k++) r[k] += nrm[i][k] * amp;
      else r[ax] += amp;
      return r;
    });
    return keepAttr(mkEM(v, m.f.map((x) => x.slice()), m.sm.slice()), m);
  }
  // ビルド: 面を順に(または順番を乱して)出していく。t=0〜1(アニメーションで組み立てを見せられる)
  function modBuild(m, p) {
    const n = m.f.length;
    const k = Math.round(clamp(+p.t, 0, 1) * n);
    if (k >= n) return m;
    const order = m.f.map((_, i) => i);
    if (p.rand) {
      let seed = (Math.round(+p.seed || 0) * 2654435761 + 1) >>> 0;
      for (let i = n - 1; i > 0; i--) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const j = seed % (i + 1);
        [order[i], order[j]] = [order[j], order[i]];
      }
    }
    const keep = new Set(order.slice(0, k));
    const m2 = cloneEM(m);
    m2.f = m2.f.map((f, i) => (keep.has(i) ? f : []));
    const r = tidy(m2);
    const uv = m.uv ? r.m.f.map(() => null) : null;
    if (uv) m.f.forEach((f, i) => { if (r.fmap[i] >= 0) uv[r.fmap[i]] = m.uv[i]; });
    r.m.uv = uv;
    return r.m;
  }
  // リメッシュ: 形を格子(ボクセル)に置き換えて、きれいな四角形のメッシュにつくり直す。smooth=曲面(サーフェスネット) / blocks=箱の積み重ね
  function modRemesh(m, p, warn) {
    let size = Math.max(1e-3, +p.size || 0.1);
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const q of m.v) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], q[i]); mx[i] = Math.max(mx[i], q[i]); }
    const dimOf = (s) => [0, 1, 2].map((i) => Math.ceil((mx[i] - mn[i]) / s) + 5);
    let d = dimOf(size);
    while (d[0] * d[1] * d[2] > 1500000) {
      size *= 1.25;
      d = dimOf(size);
      warn.push(`リメッシュ: 格子が大きすぎるため、ボクセルの大きさを ${size.toFixed(3)} に広げました`);
    }
    const [nx, ny, nz] = d;
    const o = [mn[0] - 2 * size, mn[1] - 2 * size, mn[2] - 2 * size];
    const hits = new Array(ny * nz);
    for (const f of m.f) {
      for (const tr of triOf(m, f)) {
        const A = m.v[tr[0]], B = m.v[tr[1]], C = m.v[tr[2]];
        const y0 = Math.max(0, Math.ceil((Math.min(A[1], B[1], C[1]) - o[1]) / size)), y1 = Math.min(ny - 1, Math.floor((Math.max(A[1], B[1], C[1]) - o[1]) / size));
        const z0 = Math.max(0, Math.ceil((Math.min(A[2], B[2], C[2]) - o[2]) / size)), z1 = Math.min(nz - 1, Math.floor((Math.max(A[2], B[2], C[2]) - o[2]) / size));
        const den = (B[1] - A[1]) * (C[2] - A[2]) - (C[1] - A[1]) * (B[2] - A[2]);
        if (Math.abs(den) < 1e-14) continue;
        for (let j = y0; j <= y1; j++) for (let k = z0; k <= z1; k++) {
          const py = o[1] + j * size + 1e-7, pz = o[2] + k * size + 1.3e-7;
          const u = ((py - A[1]) * (C[2] - A[2]) - (C[1] - A[1]) * (pz - A[2])) / den;
          const w = ((B[1] - A[1]) * (pz - A[2]) - (py - A[1]) * (B[2] - A[2])) / den;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const x = A[0] + u * (B[0] - A[0]) + w * (C[0] - A[0]);
          (hits[j * nz + k] || (hits[j * nz + k] = [])).push(x);
        }
      }
    }
    const N = nx * ny * nz;
    const idxOf = (i, j, k) => (k * ny + j) * nx + i;
    let F = new Float32Array(N);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
      const h = hits[j * nz + k];
      if (!h || h.length < 2) continue;
      h.sort((a, b) => a - b);
      for (let q = 0; q + 1 < h.length; q += 2) {
        const i0 = Math.max(0, Math.ceil((h[q] - o[0]) / size)), i1 = Math.min(nx - 1, Math.floor((h[q + 1] - o[0]) / size));
        for (let i = i0; i <= i1; i++) F[idxOf(i, j, k)] = 1;
      }
    }
    if (p.mode === 'blocks') return remeshBlocks(F, nx, ny, nz, o, size);
    if (p.smooth !== false) {
      // 1回ぼかして、なめらかな境界にする
      const G = new Float32Array(N);
      for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
        let s = 0;
        for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) s += F[idxOf(i + a, j + b, k + c)];
        G[idxOf(i, j, k)] = s / 27;
      }
      F = G;
    }
    const iso = 0.5;
    const cellV = new Int32Array(N).fill(-1);
    const V = [];
    const corner = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
    const cedges = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const val = corner.map((c) => F[idxOf(i + c[0], j + c[1], k + c[2])]);
      let inside = 0;
      for (const x of val) if (x > iso) inside++;
      if (inside === 0 || inside === 8) continue;
      const pos = [0, 0, 0];
      let n = 0;
      for (const [a, b] of cedges) {
        const va = val[a], vb = val[b];
        if ((va > iso) === (vb > iso)) continue;
        const t = (iso - va) / (vb - va);
        for (let q = 0; q < 3; q++) pos[q] += corner[a][q] + t * (corner[b][q] - corner[a][q]);
        n++;
      }
      cellV[idxOf(i, j, k)] = V.length;
      V.push([o[0] + (i + pos[0] / n) * size, o[1] + (j + pos[1] / n) * size, o[2] + (k + pos[2] / n) * size]);
    }
    const f = [];
    const cv = (i, j, k) => cellV[idxOf(i, j, k)];
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const s0 = F[idxOf(i, j, k)] > iso;
      // x 方向の辺
      if (s0 !== (F[idxOf(i + 1, j, k)] > iso)) {
        const q = [cv(i, j - 1, k - 1), cv(i, j, k - 1), cv(i, j, k), cv(i, j - 1, k)];
        if (q.every((x) => x >= 0)) f.push(s0 ? q : q.slice().reverse());
      }
      if (s0 !== (F[idxOf(i, j + 1, k)] > iso)) {
        const q = [cv(i - 1, j, k - 1), cv(i - 1, j, k), cv(i, j, k), cv(i, j, k - 1)];
        if (q.every((x) => x >= 0)) f.push(s0 ? q : q.slice().reverse());
      }
      if (s0 !== (F[idxOf(i, j, k + 1)] > iso)) {
        const q = [cv(i - 1, j - 1, k), cv(i, j - 1, k), cv(i, j, k), cv(i - 1, j, k)];
        if (q.every((x) => x >= 0)) f.push(s0 ? q : q.slice().reverse());
      }
    }
    if (!f.length) throw new Error('形が小さすぎます(ボクセルを小さくしてください)');
    let out = mkEM(V, f, f.map(() => 1));
    if (signedVolume(out) < 0) out = mkEM(V, f.map((x) => x.slice().reverse()), out.sm);
    return tidy(out).m;
  }
  function remeshBlocks(F, nx, ny, nz, o, size) {
    const idxOf = (i, j, k) => (k * ny + j) * nx + i;
    const vmap = new Map();
    const V = [];
    const vid = (i, j, k) => {
      const key = (k * (ny + 1) + j) * (nx + 1) + i;
      let r = vmap.get(key);
      if (r == null) { r = V.length; vmap.set(key, r); V.push([o[0] + (i - 0.5) * size, o[1] + (j - 0.5) * size, o[2] + (k - 0.5) * size]); }
      return r;
    };
    const f = [];
    const occ = (i, j, k) => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && F[idxOf(i, j, k)] > 0.5;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (!occ(i, j, k)) continue;
      if (!occ(i + 1, j, k)) f.push([vid(i + 1, j, k), vid(i + 1, j + 1, k), vid(i + 1, j + 1, k + 1), vid(i + 1, j, k + 1)]);
      if (!occ(i - 1, j, k)) f.push([vid(i, j, k), vid(i, j, k + 1), vid(i, j + 1, k + 1), vid(i, j + 1, k)]);
      if (!occ(i, j + 1, k)) f.push([vid(i, j + 1, k), vid(i, j + 1, k + 1), vid(i + 1, j + 1, k + 1), vid(i + 1, j + 1, k)]);
      if (!occ(i, j - 1, k)) f.push([vid(i, j, k), vid(i + 1, j, k), vid(i + 1, j, k + 1), vid(i, j, k + 1)]);
      if (!occ(i, j, k + 1)) f.push([vid(i, j, k + 1), vid(i + 1, j, k + 1), vid(i + 1, j + 1, k + 1), vid(i, j + 1, k + 1)]);
      if (!occ(i, j, k - 1)) f.push([vid(i, j, k), vid(i, j + 1, k), vid(i + 1, j + 1, k), vid(i + 1, j, k)]);
    }
    if (!f.length) throw new Error('形が小さすぎます(ボクセルを小さくしてください)');
    let out = mkEM(V, f, f.map(() => 0));
    if (signedVolume(out) < 0) out = mkEM(V, f.map((x) => x.slice().reverse()), out.sm);
    return out;
  }

  Object.assign(MODS, {
    screw: {
      label: 'スクリュー(旋盤)',
      def: () => ({ axis: 1, angle: 360, steps: 16, iter: 1, offset: 0, flip: false, smooth: true }),
      fields: [
        { k: 'axis', t: 'enum', label: '軸', opts: [[0, 'X'], [1, 'Y'], [2, 'Z']] },
        { k: 'angle', t: 'num', label: '角度(°)', min: -3600, max: 3600, step: 15 },
        { k: 'steps', t: 'num', label: '分割数(1周あたり)', min: 1, max: 256, step: 1 },
        { k: 'iter', t: 'num', label: '繰り返し', min: 1, max: 16, step: 1 },
        { k: 'offset', t: 'num', label: 'スクリュー(1回の送り)', step: 0.1 },
        { k: 'flip', t: 'bool', label: '回転の向きを反転' },
        { k: 'smooth', t: 'bool', label: 'スムーズシェード' },
      ],
      hint: '面の外周(開いた縁)を軸のまわりにまわして面を張ります。軸は、オブジェクトの原点を通ります。',
      run: modScrew,
    },
    wave: {
      label: 'ウェーブ',
      def: () => ({ dir: 'z', height: 0.2, width: 1, time: 0, falloff: 0, cx: 0, cy: 0 }),
      fields: [
        { k: 'dir', t: 'enum', label: '動かす向き', opts: [['x', 'X'], ['y', 'Y'], ['z', 'Z'], ['normal', '法線']] },
        { k: 'height', t: 'num', label: '高さ', step: 0.05 },
        { k: 'width', t: 'num', label: '波長', min: 0.01, step: 0.1 },
        { k: 'time', t: 'num', label: '時間(動かすと波が進む)', step: 0.05 },
        { k: 'falloff', t: 'num', label: '減衰の距離(0=なし)', min: 0, step: 0.5 },
        { k: 'cx', t: 'num', label: '波の中心 1', step: 0.1 },
        { k: 'cy', t: 'num', label: '波の中心 2', step: 0.1 },
      ],
      run: modWave,
    },
    build: {
      label: 'ビルド',
      def: () => ({ t: 1, rand: false, seed: 0 }),
      fields: [
        { k: 't', t: 'num', label: '出す割合(0〜1)', min: 0, max: 1, step: 0.05 },
        { k: 'rand', t: 'bool', label: '順番をばらばらに' },
        { k: 'seed', t: 'num', label: '乱数の種', step: 1, show: (p) => p.rand },
      ],
      hint: '面を順に出していきます。割合をキーフレームで動かすと、組み上がるアニメーションになります。',
      run: modBuild,
    },
    remesh: {
      label: 'リメッシュ',
      def: () => ({ mode: 'smooth', size: 0.1, smooth: true }),
      fields: [
        { k: 'mode', t: 'enum', label: '方式', opts: [['smooth', 'なめらか(サーフェスネット)'], ['blocks', 'ブロック(箱の積み重ね)']] },
        { k: 'size', t: 'num', label: 'ボクセルの大きさ(m)', min: 0.001, step: 0.01 },
        { k: 'smooth', t: 'bool', label: '境界をぼかす', show: (p) => p.mode === 'smooth' },
      ],
      hint: '閉じた形(穴がない形)向けです。形を格子に置き換えるので、元のUV・マテリアルは引き継ぎません。',
      run: modRemesh,
    },
  });

  // 積み重ねを上から順に評価する。オフのものは飛ばす。途中で失敗しても、そのモディファイアだけ飛ばして続ける
  function evalList(m0, list, warn, ent) {
    let m = m0;
    for (const md of list) {
      if (!md.on || !MODS[md.type]) continue;
      try {
        const r = MODS[md.type].run(m, md.p, warn, ent);
        if (r && r.f.length) m = r;
        else warn.push(`${MODS[md.type].label}: 結果が空になったため、飛ばしました`);
      } catch (err) {
        warn.push(`${MODS[md.type].label}: 計算に失敗したため飛ばしました(${err.message})`);
      }
    }
    return m;
  }
  const hasActiveMods = (e) => !!(e.mods && e.mods.some((x) => x.on));

  // ---- 積み重ねの操作(履歴につながる) ----
  function modsChanged(e, label) {
    rebuildGeo(e);
    updateUI();
    invalidate();
    commit(label);
  }
  function addMod(e, type, params) {
    if (!e || !MODS[type]) return null;
    if (e.type && e.type !== 'mesh') return setStatusTemp('モディファイアはメッシュのオブジェクトにだけ付けられます'), null;
    const md = { id: MODID++, type, on: true, open: true, p: Object.assign(MODS[type].def(), params || {}) };
    if (MODS[type].pin === 'top') e.mods.unshift(md); // 先頭固定(アーマチュアなど)
    else e.mods.push(md);
    modsChanged(e, 'モディファイア追加: ' + MODS[type].label);
    return md;
  }
  function removeMod(e, id) {
    const i = e.mods.findIndex((m) => m.id === id);
    if (i < 0) return;
    const [md] = e.mods.splice(i, 1);
    modsChanged(e, 'モディファイア削除: ' + MODS[md.type].label);
  }
  function moveMod(e, id, d) {
    const i = e.mods.findIndex((m) => m.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= e.mods.length) return;
    if (MODS[e.mods[i].type].pin === 'top' || j < pinCount(e.mods)) return; // 先頭固定のものは動かさない・その上へも行けない
    [e.mods[i], e.mods[j]] = [e.mods[j], e.mods[i]];
    modsChanged(e, 'モディファイアの順序');
  }
  // 設定の変更。path は 'levels' や 'rel.1' のような名前
  function setModParam(e, id, path, val) {
    const md = e.mods.find((m) => m.id === id);
    if (!md) return;
    const [k, idx] = path.split('.');
    if (idx !== undefined) md.p[k][+idx] = val;
    else md.p[k] = val;
    modsChanged(e, 'モディファイア設定: ' + MODS[md.type].label);
  }
  function toggleMod(e, id) {
    const md = e.mods.find((m) => m.id === id);
    if (!md) return;
    md.on = !md.on;
    modsChanged(e, 'モディファイア' + (md.on ? 'オン' : 'オフ') + ': ' + MODS[md.type].label);
  }
  // 「ここまでを適用」: 上から id 番目まで(id=null なら全部)を元のメッシュへ焼き込み、積み重ねから外す。オフのものは焼き込まずに外す
  function applyMods(e, id) {
    if (!e || !e.mods.length) return false;
    const end = id == null ? e.mods.length - 1 : e.mods.findIndex((m) => m.id === id);
    if (end < 0) return false;
    const head = e.mods.slice(0, end + 1);
    const warn = [];
    const r = evalList(e.em, head, warn, e);
    if (r !== e.em) {
      extTopo(e, e.em, r);
      e.em = r;
    }
    e.mods = e.mods.slice(end + 1);
    e.es = emptyES();
    rebuildGeo(e);
    updateUI();
    invalidate();
    commit('モディファイア適用');
    if (warn.length) setStatusTemp(warn[0]);
    return true;
  }

  // 作成。opts: { id, name, from(複製元), em(メッシュ) }。履歴(commit)・選択は呼び出し側で行う
  function createEntry(kind, opts) {
    const T = global.THREE;
    opts = opts || {};
    const K = KINDS[kind];
    const em = opts.em || (opts.from ? cloneEM(opts.from.em) : K.gen());
    const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial()); // 仮。すぐ applyMaterials で作り直す
    const id = opts.id != null ? opts.id : O.next++;
    if (id >= O.next) O.next = id + 1;
    const e = { id, kind, name: uniqueName(opts.name || K.label), mesh, outline: null, em, es: emptyES(), open: null, tri: null, ov: null, slots: [], mods: cloneMods(opts.mods || (opts.from && opts.from.mods)), dm: em, modWarn: [],
      type: K.type || 'mesh', x: xclone(opts.x || (opts.from && opts.from.x) || {}), parent: null, parentInv: null, link: null };
    mesh.userData.eid = id;
    O.list.push(e);
    O.map.set(id, e);
    V.scene.add(mesh);
    e.slots = (opts.slots || (opts.from && opts.from.slots) || []).slice();
    applyMaterials(e);
    rebuildGeo(e);
    if (K.create) xtry('種別 ' + kind, K.create, e);
    xEmit('objectAdd', { id: e.id, kind, type: e.type, restore: X.restoring });
    return e;
  }

  function removeEntry(e) {
    xEmit('objectRemove', { id: e.id, kind: e.kind, type: e.type, restore: X.restoring });
    if (KINDS[e.kind] && KINDS[e.kind].dispose) xtry('種別 ' + e.kind, KINDS[e.kind].dispose, e);
    for (const [o, id] of [...X.picks]) if (id === e.id) X.picks.delete(o);
    for (const c of O.list.filter((c) => c.parent === e.id)) clearParentOf(c, !X.restoring); // 子は見た目の位置を保ったまま親から外れる
    clearOverlay(e);
    if (SCULPT && SCULPT.id === e.id) {
      STK = null;
      SCULPT = null;
      S.mode = 'object';
    }
    if (EDIT && EDIT.id === e.id) {
      EDIT = null;
      S.mode = 'object';
    }
    if (e.outline) {
      e.mesh.remove(e.outline);
      e.outline = null;
    }
    if (e.mesh.parent) e.mesh.parent.remove(e.mesh);
    if (e.link) {
      if (e.link.parent) e.link.parent.remove(e.link);
      e.link = null;
    }
    e.mesh.geometry.dispose();
    for (const mt of meshMats(e)) disposeMat(mt);
    O.map.delete(e.id);
    O.list.splice(O.list.indexOf(e), 1);
    O.sel.delete(e.id);
    if (O.active === e.id) O.active = null;
  }

  // 選択の輪郭(画面上で一定の太さ。アクティブは明るいオレンジ、ほかの選択は濃いオレンジ)
  function outlineMat(active, open) {
    const k = (active ? 'a' : 's') + (open ? 'o' : 'c');
    if (V.omat[k]) return V.omat[k];
    const T = global.THREE;
    const m = new T.ShaderMaterial({
      uniforms: { uColor: { value: new T.Color(active ? 0xffa631 : 0xe05a14) }, uRes: V.uRes, uPx: { value: CFG.outlinePx } },
      vertexShader: `attribute vec3 onormal; uniform vec2 uRes; uniform float uPx;
        void main(){
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          vec3 nv = normalize(normalMatrix * onormal);
          vec2 d = (projectionMatrix * vec4(nv, 0.0)).xy * uRes;
          float l = length(d);
          d = l > 1e-5 ? d / l : vec2(0.0);
          p.xy += d * (2.0 * uPx / uRes) * p.w;
          gl_Position = p;
        }`,
      fragmentShader: 'uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }',
      side: open ? T.DoubleSide : T.BackSide,
      polygonOffset: !!open,
      polygonOffsetFactor: open ? 2 : 0,
      polygonOffsetUnits: open ? 2 : 0,
      // 輪郭は、オブジェクト自身が描かれた場所(ステンシル=1)には描かない → 複雑な形でも、内側に線が染み出さない
      stencilWrite: true,
      stencilFunc: T.NotEqualStencilFunc,
      stencilRef: 1,
      stencilFail: T.KeepStencilOp,
      stencilZFail: T.KeepStencilOp,
      stencilZPass: T.KeepStencilOp,
    });
    V.omat[k] = m;
    return m;
  }
  // 輪郭より先に描いて、オブジェクトの形(画面上で見えている部分)をステンシルに記録するだけの材質(色も深度も書かない)
  function outlineMaskMat() {
    if (V.omat.mask) return V.omat.mask;
    const T = global.THREE;
    const m = new T.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: false,
      side: T.DoubleSide,
      stencilWrite: true,
      stencilFunc: T.AlwaysStencilFunc,
      stencilRef: 1,
      stencilFail: T.KeepStencilOp,
      stencilZFail: T.KeepStencilOp,
      stencilZPass: T.ReplaceStencilOp,
    });
    V.omat.mask = m;
    return m;
  }
  function refreshOutlines() {
    const T = global.THREE;
    for (const e of O.list) {
      if (O.sel.has(e.id) && isVis(e) && !(EDIT && EDIT.id === e.id) && !(SCULPT && SCULPT.id === e.id)) {
        const m = outlineMat(O.active === e.id, !!e.open);
        if (!e.outline) {
          e.outline = new T.Mesh(e.mesh.geometry, m);
          e.outline.raycast = () => {}; // 輪郭はクリックの対象にしない
          e.outline.frustumCulled = false;
          e.outline.renderOrder = 2; // ステンシルの記録(1)のあとに描く
          const mk = new T.Mesh(e.mesh.geometry, outlineMaskMat());
          mk.raycast = () => {};
          mk.frustumCulled = false;
          mk.renderOrder = 1;
          e.outline.add(mk); // 輪郭を外すときは、これも一緒に外れる
          e.mesh.add(e.outline);
        } else e.outline.material = m;
      } else if (e.outline) {
        e.mesh.remove(e.outline);
        e.outline = null;
      }
    }
  }

  function setSelection(ids, active) {
    if (SCULPT) return editBlocked();
    const vis = ids.filter((id) => entry(id) && isVis(entry(id)));
    O.sel = new Set(vis);
    O.active = active != null && O.sel.has(active) ? active : vis.length ? vis[vis.length - 1] : null;
    refreshOutlines();
    updateUI();
    invalidate();
    xEmit('selection', { ids: [...O.sel], active: O.active });
  }
  // クリックでの選択。extend=true のときは「追加/解除」
  function clickSelect(id, extend) {
    if (id == null) {
      if (!extend && O.sel.size) setSelection([], null);
      return;
    }
    if (!extend) return setSelection([id], id);
    if (O.sel.has(id)) {
      if (O.active === id) {
        const rest = [...O.sel].filter((x) => x !== id);
        setSelection(rest, rest.length ? rest[rest.length - 1] : null);
      } else setSelection([...O.sel], id);
    } else setSelection([...O.sel, id], id);
  }

  function addObject(kind) {
    if (!ready() || !KINDS[kind] || !KINDS[kind].gen) return null;
    if (EDIT || SCULPT) return editBlocked(), null;
    const e = createEntry(kind);
    if (S.cursor.some((v) => Math.abs(v) > 1e-9)) e.mesh.position.set(S.cursor[0], S.cursor[1], S.cursor[2]); // 3Dカーソルの位置に作る
    setSelection([e.id], e.id);
    commit('追加: ' + e.name);
    return e;
  }
  function duplicateSel() {
    if (EDIT) return EDIT_ACTIONS.duplicate(false), true;
    if (SCULPT) return editBlocked(), false;
    const src = selEntries();
    if (!ready() || !src.length) return false;
    const ids = [];
    const pairs = [];
    let act = null;
    for (const s of src) {
      const n = createEntry(s.kind, { name: s.name, from: s });
      n.mesh.position.copy(s.mesh.position);
      n.mesh.quaternion.copy(s.mesh.quaternion);
      n.mesh.scale.copy(s.mesh.scale);
      pairs.push([s, n]);
      ids.push(n.id);
      if (O.active === s.id) act = n.id;
    }
    dupParents(pairs);
    setSelection(ids, act);
    commit('複製');
    return true;
  }
  function deleteSel() {
    if (EDIT) return openItemsAtPointer(deleteItems()), true;
    if (SCULPT) return editBlocked(), false;
    const src = selEntries();
    if (!src.length) return false;
    for (const e of src) removeEntry(e);
    setSelection([...O.sel], null);
    commit('削除');
    return true;
  }
  function selectAll() {
    const ids = O.list.filter((e) => isVis(e)).map((e) => e.id);
    setSelection(ids, O.active != null && ids.includes(O.active) ? O.active : ids[ids.length - 1] ?? null);
  }
  function invertSel() {
    const ids = O.list.filter((e) => isVis(e) && !O.sel.has(e.id)).map((e) => e.id);
    setSelection(ids, ids[ids.length - 1] ?? null);
  }
  function hideSel(unselected) {
    if (EDIT || SCULPT) return editBlocked();
    let n = 0;
    for (const e of O.list) {
      if (!e.mesh.visible) continue;
      if (unselected ? !O.sel.has(e.id) : O.sel.has(e.id)) {
        e.mesh.visible = false;
        n++;
      }
    }
    if (!n) return;
    setSelection([...O.sel], O.active);
    commit(unselected ? '選択以外を非表示' : '非表示');
  }
  function showAll() {
    if (EDIT || SCULPT) return editBlocked();
    let n = 0;
    for (const e of O.list)
      if (!e.mesh.visible) {
        e.mesh.visible = true;
        n++;
      }
    if (!n) return;
    refreshOutlines();
    updateUI();
    invalidate();
    commit('すべて表示');
  }
  function toggleVisible(id) {
    const e = entry(id);
    if (!e) return;
    if (EDIT || SCULPT) return editBlocked();
    e.mesh.visible = !e.mesh.visible;
    if (!e.mesh.visible) {
      O.sel.delete(id);
      if (O.active === id) O.active = null;
    }
    refreshOutlines();
    updateUI();
    invalidate();
    commit(e.mesh.visible ? '表示' : '非表示');
  }
  function renameEntry(id, name) {
    const e = entry(id);
    name = String(name || '').trim().slice(0, 60);
    if (!e || !name || name === e.name) return;
    e.name = uniqueName(name, id);
    updateUI();
    commit('名前変更');
  }
  function setWire(on) {
    S.wire = !!on;
    for (const e of O.list) for (const mt of meshMats(e)) mt.wireframe = S.wire;
    updateUI();
    invalidate();
  }

  /* ---- 元に戻す / やり直す(スナップショット方式) ---- */
  const H = { stack: [], idx: -1 };
  function snapshot() {
    const prev = H.stack[H.idx];
    const pm = prev ? new Map(prev.objs.map((o) => [o.id, o])) : null;
    return {
      objs: O.list.map((e) => {
        e.em.frozen = true; // 履歴と共有するメッシュは、書き換えずに複製してから編集する
        return {
          id: e.id, name: e.name, kind: e.kind,
          p: e.mesh.position.toArray(), q: e.mesh.quaternion.toArray(), s: e.mesh.scale.toArray(), v: e.mesh.visible,
          m: e.em, es: copyES(e.es), md: cloneMods(e.mods), sl: e.slots.slice(),
          ty: e.type || 'mesh', par: e.parent, pinv: e.parentInv ? e.parentInv.slice() : null, ...xSnapX(e, pm),
        };
      }),
      mats: matsJSON(), sel: [...O.sel], active: O.active, next: O.next, ...xSnapExtra(prev),
    };
  }
  // オブジェクトごとの拡張データ e.x の履歴用の控え(前と同じ内容なら、前の控えを使い回す)
  function xSnapX(e, pm) {
    const xs = xsig(e.x);
    const po = pm && pm.get(e.id);
    return { xs, x: po && po.xs === xs ? po.x : xclone(e.x) };
  }
  const snapSig = (objs) => JSON.stringify(objs.map((o) => [o.id, o.name, o.kind, o.p, o.q, o.s, o.v, o.m.uid, modsSig(o.md), o.sl, o.ty, o.par, o.pinv, o.xs]));
  // replace=true のときは、新しい履歴を増やさず、直前の履歴を置き換える(操作のパラメーター調整用)
  function commit(label, replace) {
    if (!ready()) return;
    const s = snapshot();
    s.label = label;
    const prev = H.stack[H.idx];
    if (replace && prev) {
      H.stack[H.idx] = s;
      updateUI();
      xEmit('historyCommit', { label, replace: true, index: H.idx });
      return;
    }
    if (prev && snapSig(prev.objs) === snapSig(s.objs) && prev.mats === s.mats && prev.sds === s.sds && prev.cs === s.cs) {
      prev.sel = s.sel;
      prev.active = s.active;
      prev.objs.forEach((o, i) => (o.es = s.objs[i].es));
      return;
    }
    H.stack.length = H.idx + 1;
    H.stack.push(s);
    if (H.stack.length > CFG.historyMax) H.stack.shift();
    H.idx = H.stack.length - 1;
    updateUI();
    xEmit('historyCommit', { label, replace: false, index: H.idx });
  }
  function restore(s, keepSel) {
    X.restoring = true;
    try {
      restore0(s, keepSel);
    } finally {
      X.restoring = false;
    }
    xEmit('historyRestore', { label: s.label });
    xEmit('selection', { ids: [...O.sel], active: O.active });
  }
  function restore0(s, keepSel) {
    const cur = keepSel ? { sel: [...O.sel], active: O.active } : null;
    const keep = new Set(s.objs.map((o) => o.id));
    const matDiff = s.mats !== matsJSON();
    if (matDiff) setMatsFromJSON(s.mats);
    for (const e of [...O.list]) if (!keep.has(e.id)) removeEntry(e);
    for (const o of s.objs) {
      let e = entry(o.id);
      if (!e) e = createEntry(o.kind, { id: o.id, name: o.name, em: o.m, mods: o.md, slots: o.sl });
      e.name = o.name;
      e.mesh.position.fromArray(o.p);
      e.mesh.quaternion.fromArray(o.q);
      e.mesh.scale.fromArray(o.s);
      e.mesh.visible = o.v;
      const modsDiff = modsSig(e.mods) !== modsSig(o.md);
      if (modsDiff) e.mods = cloneMods(o.md);
      const slDiff = slotsSig(e) !== JSON.stringify(o.sl);
      if (slDiff) e.slots = o.sl.slice();
      if (matDiff || slDiff) applyMaterials(e);
      if (e.em !== o.m || modsDiff || slDiff) {
        e.em = o.m;
        rebuildGeo(e);
      }
      e.es = copyES(o.es);
      if (o.xs != null && xsig(e.x) !== o.xs) e.x = xclone(o.x);
    }
    O.list = s.objs.map((o) => entry(o.id));
    for (const o of s.objs) {
      const e = entry(o.id);
      const pe = o.par != null ? entry(o.par) : null;
      const same = (e.parent == null ? null : e.parent) === (pe ? pe.id : null) && JSON.stringify(e.parentInv) === JSON.stringify(o.pinv || null) && (pe ? e.mesh.parent === e.link : e.mesh.parent === V.scene);
      if (!same) attachLink(e, pe, o.pinv);
    }
    xRestoreExtra(s);
    O.sel = new Set(s.sel.filter((id) => entry(id) && isVis(entry(id))));
    O.active = O.sel.has(s.active) ? s.active : null;
    if (cur && !EDIT) {
      // モディファイアの取り消し/やり直しでは、いま選んでいるオブジェクトを選んだままにする(設定欄が消えないように)
      const ids = cur.sel.filter((id) => entry(id) && isVis(entry(id)));
      if (ids.length) {
        O.sel = new Set(ids);
        O.active = ids.includes(cur.active) ? cur.active : ids[ids.length - 1];
      }
    }
    O.next = Math.max(O.next, s.next);
    if (EDIT) {
      const E = editEntry();
      if (!E) {
        EDIT = null;
        S.mode = 'object';
      } else {
        O.sel.add(E.id); // 編集中のオブジェクトは常にアクティブ
        O.active = E.id;
        flushSel(E.em, E.es, S.smode);
        rebuildOverlay(E);
      }
    }
    if (SCULPT) {
      const E = scMesh();
      if (!E) {
        SCULPT = null;
        S.mode = 'object';
      } else {
        O.sel = new Set([E.id]); // スカルプト中のオブジェクトは常にアクティブ
        O.active = E.id;
        E.mesh.geometry.boundingSphere = null;
        E.mesh.geometry.boundingBox = null;
      }
    }
    LAST = null;
    refreshOutlines();
    updateUI();
    invalidate();
  }
  function undo() {
    if (SES) return endSession(false);
    if (STK) return;
    if (H.idx <= 0) return;
    const keep = H.stack[H.idx].label.startsWith('モディファイア');
    H.idx--;
    restore(H.stack[H.idx], keep);
  }
  function redo() {
    if (SES || STK || H.idx >= H.stack.length - 1) return;
    H.idx++;
    restore(H.stack[H.idx], H.stack[H.idx].label.startsWith('モディファイア'));
  }

  /* ============================ 5d. 編集モード(選択・表示・操作の呼び出し) ============================ */
  let EDIT = null; // 編集中のオブジェクト { id }。編集するのはアクティブな1つだけ
  let LAST = null; // 直前の操作(パラメーターを後から調整できる)
  let LASTID = 1;
  const editEntry = () => (EDIT ? entry(EDIT.id) : null);
  const SELC = [1, 0.65, 0.19];
  const UNSC = [0.2, 0.2, 0.2];
  const SEAMC = [0.9, 0.12, 0.12]; // シーム(UVを切る辺)は赤
  const SHARPC = [0.1, 0.85, 0.95]; // シャープの辺は水色
  const CREASEC = [0.95, 0.25, 0.85]; // クリースの辺はピンク
  const BWC = [0.35, 0.5, 1]; // ベベルの重みの辺は青
  const DEPTH_RANGE = 1000;

  function applyEditMat(e) {
    const xr = !!(EDIT && S.xray);
    for (const mt of meshMats(e)) {
      const b = mt.userData.base || { transparent: false, opacity: 1, depthWrite: true };
      mt.polygonOffset = !!EDIT;
      mt.polygonOffsetFactor = 1;
      mt.polygonOffsetUnits = 1;
      mt.transparent = xr || b.transparent;
      mt.opacity = xr ? 0.35 : b.opacity;
      mt.depthWrite = xr ? false : b.depthWrite;
      mt.needsUpdate = true;
    }
  }
  function clearOverlay(e) {
    if (!e || !e.ov) return;
    for (const k of ['lines', 'points', 'fill']) {
      const o = e.ov[k];
      if (!o) continue;
      e.mesh.remove(o);
      o.geometry.dispose();
      o.material.dispose();
    }
    e.ov = null;
  }
  // 編集中の見た目: 辺(線)・頂点(点)・面の中心(点)・選択した面の塗り。ビューポート(WebGL)の中に描くので、奥の要素は手前の面に隠れる
  function rebuildOverlay(e) {
    clearOverlay(e);
    if (!EDIT || EDIT.id !== e.id) return;
    const T = global.THREE;
    const m = e.em;
    const es = e.es;
    const t = topo(m);
    const xr = S.xray;
    const ov = {};
    const hv = hidVerts(m);
    const vis = hasHid(m) ? [...t.edges.values()].filter((ed) => !edgeHid(m, ed)) : [...t.edges.values()];
    const ne = vis.length;
    const lp = new Float32Array(ne * 6);
    const lc = new Float32Array(ne * 6);
    let i = 0;
    for (const ed of vis) {
      lp.set(m.v[ed.a], i * 6);
      lp.set(m.v[ed.b], i * 6 + 3);
      const c = es.e.has(ed.k) ? SELC : m.seam && m.seam.has(ed.k) ? SEAMC : m.sharp && m.sharp.has(ed.k) ? SHARPC : m.crease && m.crease.has(ed.k) ? CREASEC : m.bw && m.bw.has(ed.k) ? BWC : UNSC;
      lc.set(c, i * 6);
      lc.set(c, i * 6 + 3);
      i++;
    }
    const lg = new T.BufferGeometry();
    lg.setAttribute('position', new T.BufferAttribute(lp, 3));
    lg.setAttribute('color', new T.BufferAttribute(lc, 3));
    ov.lines = new T.LineSegments(lg, new T.LineBasicMaterial({ vertexColors: true, depthTest: !xr }));
    const pts = [];
    const cols = [];
    if (S.smode === 'v') {
      m.v.forEach((p, vi) => {
        if (hv.has(vi)) return;
        pts.push(p[0], p[1], p[2]);
        cols.push(...(es.v.has(vi) ? SELC : UNSC));
      });
    } else if (S.smode === 'f') {
      m.f.forEach((_, fi) => {
        if (isHid(m, fi)) return;
        const c = faceCenter(m, fi);
        pts.push(c[0], c[1], c[2]);
        cols.push(...(es.f.has(fi) ? SELC : UNSC));
      });
    }
    if (pts.length) {
      const pg = new T.BufferGeometry();
      pg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      pg.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
      ov.points = new T.Points(pg, new T.PointsMaterial({ size: isCoarse() ? 10 : 6, vertexColors: true, sizeAttenuation: false, depthTest: !xr }));
    }
    if (es.f.size) {
      const fp = [];
      for (const fi of es.f) for (const tr of triOf(m, m.f[fi])) for (const vi of tr) fp.push(m.v[vi][0], m.v[vi][1], m.v[vi][2]);
      const fg = new T.BufferGeometry();
      fg.setAttribute('position', new T.Float32BufferAttribute(fp, 3));
      ov.fill = new T.Mesh(
        fg,
        new T.MeshBasicMaterial({ color: 0xffa631, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false, depthTest: !xr, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
      );
    }
    for (const k of Object.keys(ov)) {
      ov[k].raycast = () => {};
      ov[k].frustumCulled = false;
      e.mesh.add(ov[k]);
    }
    e.ov = ov;
  }
  // 見た目だけ作り直す(メッシュの形が変わったとき)
  function refreshEdit(e) {
    rebuildGeo(e);
    rebuildOverlay(e);
    invalidate();
  }

  function enterEdit() {
    if (!ready() || EDIT) return;
    if (SCULPT) exitSculpt();
    const a = activeEntry();
    if (!a || !a.mesh.visible) return setStatusTemp('編集するオブジェクトを選んでください(アクティブなオブジェクト1つを編集します)');
    if (a.type && a.type !== 'mesh') return setStatusTemp('このオブジェクトはメッシュではないので、編集モードに入れません');
    if (SES) endSession(false);
    EDIT = { id: a.id };
    S.mode = 'edit';
    rebuildGeo(a); // 編集中は、モディファイアを通さない元のメッシュを表示する
    if (!a.es) a.es = emptyES();
    flushSel(a.em, a.es, S.smode);
    if (a.outline) {
      a.mesh.remove(a.outline);
      a.outline = null;
    }
    applyEditMat(a);
    rebuildOverlay(a);
    LAST = null;
    closeMenu();
    updateUI();
    invalidate();
  }
  function exitEdit() {
    if (!EDIT) return;
    if (SES) endSession(false);
    const a = editEntry();
    if (a) {
      clearOverlay(a);
      EDIT = null;
      applyEditMat(a);
      rebuildGeo(a); // オブジェクトモードへ戻ったので、モディファイアの結果を表示する
    }
    EDIT = null;
    S.mode = 'object';
    if (S.tool === 'loopcut' || S.tool === 'knife') S.tool = 'select';
    KN = null;
    V.ring = null;
    LAST = null;
    refreshOutlines();
    closeMenu();
    updateUI();
    invalidate();
  }
  function setSMode(mode) {
    if (!EDIT || S.smode === mode) return;
    const E = editEntry();
    S.smode = mode;
    flushSel(E.em, E.es, mode);
    LAST = null;
    rebuildOverlay(E);
    updateUI();
    invalidate();
  }
  function setXray(on) {
    S.xray = !!on;
    const E = editEntry();
    if (E) {
      applyEditMat(E);
      rebuildOverlay(E);
    }
    updateUI();
    invalidate();
  }
  // 選択を差し替える(履歴には「選択のみの変更」として入る)
  function setES(E, es) {
    E.es = stripHidden(E.em, flushSel(E.em, es, S.smode));
    LAST = null;
    rebuildOverlay(E);
    commit('選択');
    updateUI();
    invalidate();
  }
  let SELSEED = 0;
  function editSelOp(kind) {
    const E = editEntry();
    if (!E) return;
    const m = E.em;
    const es = E.es;
    const md = S.smode;
    if (kind === 'all') setES(E, selAll(m));
    else if (kind === 'none') setES(E, emptyES());
    else if (kind === 'invert') setES(E, selInvert(m, es, md));
    else if (kind === 'more') setES(E, selMore(m, es, md));
    else if (kind === 'less') setES(E, selLess(m, es, md));
    else if (kind === 'linked') {
      if (!es.v.size) return setStatusTemp('つなげて選ぶ元になる要素を選んでください');
      setES(E, selLinked(m, es, md));
    } else if (kind === 'random') {
      SELSEED = (SELSEED || 0) + 1;
      setES(E, selRandom(m, md, 0.5, SELSEED));
    } else if (kind === 'checker') {
      if (!primarySet(es).size) return setStatusTemp('選択した要素のうち、1つおきに外します。先に範囲を選んでください');
      setES(E, selChecker(m, es, md));
    } else if (kind === 'boundary') {
      const r = es.f.size ? selBoundary(m, es) : null;
      if (!r) return setStatusTemp('面を選んでください(選んだ面のまわりの辺を選びます)');
      S.smode = 'e';
      setES(E, r);
    } else if (kind === 'open' || kind === 'nonmanifold' || kind === 'sharp' || kind === 'crease' || kind === 'bw' || kind === 'seam') {
      // 辺の性質で選ぶ: 開いた縁(面が1枚だけの辺)・非多様体(面が2枚でない辺)・シャープ・クリース・ベベルの重み・シーム
      const t = topo(m);
      const keys = [];
      for (const e of t.edges.values()) {
        const ok =
          kind === 'open' ? e.fs.length === 1
          : kind === 'nonmanifold' ? e.fs.length !== 2
          : kind === 'sharp' ? !!(m.sharp && m.sharp.has(e.k))
          : kind === 'crease' ? !!(m.crease && m.crease.get(e.k) > 0)
          : kind === 'bw' ? !!(m.bw && m.bw.get(e.k) > 0)
          : !!(m.seam && m.seam.has(e.k));
        if (ok) keys.push(e.k);
      }
      if (!keys.length) return setStatusTemp('該当する辺はありません');
      S.smode = 'e';
      setES(E, selFromEdges(keys));
    } else if (kind === 'tris' || kind === 'quads' || kind === 'ngons') {
      const fs = [];
      m.f.forEach((f, i) => {
        if (kind === 'tris' ? f.length === 3 : kind === 'quads' ? f.length === 4 : f.length > 4) fs.push(i);
      });
      if (!fs.length) return setStatusTemp('該当する面はありません');
      S.smode = 'f';
      setES(E, selFromFaces(m, fs));
    } else if (kind === 'sharpangle') {
      const t = topo(m);
      const lim = Math.cos((30 * Math.PI) / 180);
      const keys = [];
      for (const e of t.edges.values()) if (e.fs.length === 2 && dot3(faceNormal(m, e.fs[0]), faceNormal(m, e.fs[1])) < lim) keys.push(e.k);
      if (!keys.length) return setStatusTemp('30度より大きく折れた辺はありません');
      S.smode = 'e';
      setES(E, selFromEdges(keys));
    } else if (kind === 'interior') {
      const t = topo(m);
      const fs = [];
      m.f.forEach((f, i) => {
        if (f.every((v, j) => t.edges.get(ek(v, f[(j + 1) % f.length])).fs.length > 2)) fs.push(i);
      });
      if (!fs.length) return setStatusTemp('内側の面(すべての辺に3枚以上の面が集まる面)はありません');
      S.smode = 'f';
      setES(E, selFromFaces(m, fs));
    } else if (kind === 'path') {
      // 選んだ2頂点(頂点選択)の間の最短経路(辺の長さの合計が最小)を選ぶ
      const vs = [...es.v];
      if (vs.length !== 2) return setStatusTemp('頂点を2つだけ選んでください(その間の最短経路を選びます)');
      const t = topo(m);
      const dist = new Map([[vs[0], 0]]);
      const prev = new Map();
      const open = [vs[0]];
      const done = new Set();
      while (open.length) {
        let bi = 0;
        for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[bi])) bi = i;
        const u = open.splice(bi, 1)[0];
        if (done.has(u)) continue;
        done.add(u);
        if (u === vs[1]) break;
        for (const e of t.ve[u]) {
          const w = e.a === u ? e.b : e.a;
          const d = dist.get(u) + len3(sub3(m.v[u], m.v[w]));
          if (!dist.has(w) || d < dist.get(w) - 1e-12) {
            dist.set(w, d);
            prev.set(w, u);
            open.push(w);
          }
        }
      }
      if (!prev.has(vs[1])) return setStatusTemp('2つの頂点はつながっていません');
      const keys = [];
      for (let v = vs[1]; v !== vs[0]; v = prev.get(v)) keys.push(ek(v, prev.get(v)));
      S.smode = 'v';
      const r = emptyES();
      for (const k of keys) {
        r.v.add(ekA(k));
        r.v.add(ekB(k));
      }
      setES(E, r);
    } else if (kind.startsWith('sim-')) {
      const r = selSimilar(m, es, kind.slice(4));
      if (r.err) return setStatusTemp(r.err);
      S.smode = r.mode;
      setES(E, r.es);
    } else if (kind === 'loop' || kind === 'ring') {
      if (!es.e.size) return setStatusTemp('辺を選んでください(辺選択モードがおすすめです)');
      const keys = new Set();
      for (const k of es.e) {
        if (kind === 'loop') for (const x of loopOf(m, k)) keys.add(x);
        else {
          const r = ringOf(m, k);
          if (r && !r.err) for (const x of r.edges) keys.add(x);
        }
      }
      if (S.smode === 'f') S.smode = 'e';
      setES(E, selFromEdges(keys));
      rebuildOverlay(E);
    }
  }


  /* ---- 5c-x. 追加の編集ツール(Blenderとの差の解消 第2弾): バイセクト・凸包・辺の回転・美しく・限定溶解・不要な頂点の掃除 ---- */
  // バイセクト: 軸に垂直な平面でメッシュ全体を切る(ナイフと同じ切り方)。clear: 片側の面を消す
  function opBisect(m0, es, p) {
    const ax = clamp(Math.round(+p.ax || 0), 0, 2);
    const n = [0, 0, 0];
    n[ax] = 1;
    const vs = es.v.size ? [...es.v] : m0.v.map((_, i) => i);
    let c = 0;
    for (const i of vs) c += m0.v[i][ax];
    const d = c / Math.max(1, vs.length) + (+p.off || 0);
    const r = opKnife(m0, es, { pl: [n[0], n[1], n[2], d], ok: () => true });
    if (r.err) return { err: '平面がメッシュと交差しませんでした(位置のずらしを変えてみてください)' };
    const clear = Math.round(+p.clear || 0);
    if (!clear) return r;
    const m = r.m;
    const del = emptyES();
    m.f.forEach((f, fi) => {
      let s = 0;
      for (const v of f) s += m.v[v][ax] - d;
      s /= f.length;
      if ((clear === 1 && s > 1e-9) || (clear === 2 && s < -1e-9)) del.f.add(fi);
    });
    if (!del.f.size) return r;
    const r2 = opDelete(m, del, 'f');
    if (r2.err) return r;
    const t = topo(r2.m);
    const keys = [];
    for (const e of t.edges.values()) if (Math.abs(r2.m.v[e.a][ax] - d) < 1e-6 && Math.abs(r2.m.v[e.b][ax] - d) < 1e-6) keys.push(e.k);
    return { m: r2.m, es: keys.length ? selFromEdges(keys) : emptyES() };
  }
  // 凸包(逐次追加法)。点の配列 → 外向きの三角形(点の番号の3つ組)の配列
  function convexHullTris(P) {
    const n = P.length;
    if (n < 4) return null;
    const i0 = 0;
    let i1 = -1, i2 = -1, i3 = -1;
    for (let i = 1; i < n && i1 < 0; i++) if (len3(sub3(P[i], P[i0])) > 1e-7) i1 = i;
    if (i1 < 0) return null;
    for (let i = 0; i < n && i2 < 0; i++) if (i !== i0 && i !== i1 && len3(cross3(sub3(P[i1], P[i0]), sub3(P[i], P[i0]))) > 1e-7) i2 = i;
    if (i2 < 0) return null;
    const nn = cross3(sub3(P[i1], P[i0]), sub3(P[i2], P[i0]));
    for (let i = 0; i < n && i3 < 0; i++) if (i !== i0 && i !== i1 && i !== i2 && Math.abs(dot3(nn, sub3(P[i], P[i0]))) > 1e-7) i3 = i;
    if (i3 < 0) return null;
    let faces = [];
    const cen = [0, 1, 2].map((k) => (P[i0][k] + P[i1][k] + P[i2][k] + P[i3][k]) / 4);
    const addF = (a, b, c) => {
      const nrm = cross3(sub3(P[b], P[a]), sub3(P[c], P[a]));
      faces.push(dot3(nrm, sub3(cen, P[a])) > 0 ? [a, c, b] : [a, b, c]);
    };
    addF(i0, i1, i2); addF(i0, i1, i3); addF(i0, i2, i3); addF(i1, i2, i3);
    for (let pi = 0; pi < n; pi++) {
      if (pi === i0 || pi === i1 || pi === i2 || pi === i3) continue;
      const vis = [];
      faces.forEach((f, fi) => {
        const nrm = cross3(sub3(P[f[1]], P[f[0]]), sub3(P[f[2]], P[f[0]]));
        if (dot3(nrm, sub3(P[pi], P[f[0]])) / (len3(nrm) || 1) > 1e-7) vis.push(fi);
      });
      if (!vis.length) continue;
      const visSet = new Set(vis);
      const dir = new Set();
      for (const fi of vis) for (let j = 0; j < 3; j++) dir.add(faces[fi][j] + ',' + faces[fi][(j + 1) % 3]);
      const horizon = [];
      for (const fi of vis) {
        const f = faces[fi];
        for (let j = 0; j < 3; j++) {
          const a = f[j], b = f[(j + 1) % 3];
          if (!dir.has(b + ',' + a)) horizon.push([a, b]);
        }
      }
      faces = faces.filter((_, fi) => !visSet.has(fi));
      for (const [a, b] of horizon) faces.push([a, b, pi]);
    }
    return faces;
  }
  function opConvexHull(m0, es, p) {
    const vs = es.v.size >= 4 ? [...es.v] : m0.v.map((_, i) => i);
    if (vs.length < 4) return { err: '凸包には、立体になる4点以上の頂点が必要です' };
    if (vs.length > 6000) return { err: '頂点が多すぎます(6000個まで)' };
    const hull = convexHullTris(vs.map((i) => m0.v[i]));
    if (!hull || !hull.length) return { err: '頂点が1つの平面に乗っているため、凸包を作れません' };
    const m = cloneEM(m0);
    const vset = new Set(vs);
    if (p.del) m.f = m.f.map((f) => (f.every((v) => vset.has(v)) ? [] : f));
    const base = m.f.length;
    const nf = hull.map((f) => f.map((k) => vs[k]));
    m.f = m.f.concat(nf);
    m.sm = m.sm.concat(nf.map(() => 0));
    const r = tidy(m);
    const newF = [];
    for (let i = base; i < m.f.length; i++) if (r.fmap[i] >= 0) newF.push(r.fmap[i]);
    let res = { m: r.m, es: selFromFaces(r.m, newF) };
    if (p.merge) {
      const d = opLimitedDissolve(res.m, res.es, { a: 1 });
      if (!d.err) res = d;
    }
    return res;
  }
  // 限定溶解: となりあう面の向きの差が a 度より小さい辺を溶解して面をまとめる(面を選んでいればその面どうしの間だけ)
  function opLimitedDissolve(m0, es, p) {
    const t = topo(m0);
    const lim = Math.cos((clamp(+p.a, 0, 180) * Math.PI) / 180);
    const useSel = es.f.size > 0;
    const keys = [];
    for (const e of t.edges.values()) {
      if (e.fs.length !== 2) continue;
      const [f1, f2] = e.fs;
      if (useSel && !(es.f.has(f1) && es.f.has(f2))) continue;
      if (dot3(faceNormal(m0, f1), faceNormal(m0, f2)) >= lim - 1e-12) keys.push(e.k);
    }
    if (!keys.length) return { err: '溶解できる辺がありません(角度の上限を大きくしてください)' };
    return opDissolve(m0, selFromEdges(keys), 'e', true);
  }
  // 辺の回転: となりあう2つの三角形の共有辺を、反対側の対角に付け替える
  function opRotateEdge(m0, es) {
    const t = topo(m0);
    const m = cloneEM(m0);
    let n = 0;
    const done = new Set();
    const nk = [];
    if (!es.e.size) return { err: '回転する辺を選んでください(両側が三角形の辺)' };
    for (const k of es.e) {
      const e = t.edges.get(k);
      if (!e || e.fs.length !== 2) continue;
      const [f1, f2] = e.fs;
      if (done.has(f1) || done.has(f2)) continue;
      const A = m.f[f1], B = m.f[f2];
      if (A.length !== 3 || B.length !== 3) continue;
      const c = A.find((v) => v !== e.a && v !== e.b), d = B.find((v) => v !== e.a && v !== e.b);
      if (c === d || t.edges.has(ek(c, d))) continue;
      const ia = A.indexOf(e.a);
      const [a, b] = A[(ia + 1) % 3] === e.b ? [e.a, e.b] : [e.b, e.a];
      m.f[f1] = [a, d, c];
      m.f[f2] = [d, b, c];
      done.add(f1); done.add(f2);
      nk.push(ek(c, d));
      n++;
    }
    if (!n) return { err: '回転できる辺がありません(両側が三角形で、対角が未接続の辺)' };
    m._t = null;
    return { m, es: selFromEdges(nk) };
  }
  // 美しく: 三角形ペアの対角を付け替えて細長い三角形を減らす(向かい合う角の和が180度を超える辺を回す)
  function opBeautify(m0, es) {
    const useSel = es.f.size > 0;
    let m = m0;
    let total = 0;
    for (let pass = 0; pass < 8; pass++) {
      const t = topo(m);
      const mm = cloneEM(m);
      const used = new Set();
      let n = 0;
      for (const e of t.edges.values()) {
        if (e.fs.length !== 2) continue;
        const [f1, f2] = e.fs;
        if (used.has(f1) || used.has(f2)) continue;
        if (useSel && !(es.f.has(f1) && es.f.has(f2))) continue;
        const A = mm.f[f1], B = mm.f[f2];
        if (A.length !== 3 || B.length !== 3) continue;
        const c = A.find((v) => v !== e.a && v !== e.b), d = B.find((v) => v !== e.a && v !== e.b);
        if (c === d || t.edges.has(ek(c, d))) continue;
        const ang = (o, p1, p2) => {
          const u = sub3(m.v[p1], m.v[o]), w = sub3(m.v[p2], m.v[o]);
          return Math.acos(clamp(dot3(u, w) / ((len3(u) * len3(w)) || 1), -1, 1));
        };
        if (ang(c, e.a, e.b) + ang(d, e.a, e.b) <= Math.PI + 1e-6) continue;
        if (dot3(faceNormal(m, f1), faceNormal(m, f2)) < 0.5) continue;
        const ia = A.indexOf(e.a);
        const [a, b] = A[(ia + 1) % 3] === e.b ? [e.a, e.b] : [e.b, e.a];
        mm.f[f1] = [a, d, c];
        mm.f[f2] = [d, b, c];
        used.add(f1); used.add(f2);
        n++;
      }
      if (!n) break;
      mm._t = null;
      m = mm;
      total += n;
    }
    if (!total) return { err: '付け替える辺がありません(三角形のペアが選ばれていないか、すでにきれいです)' };
    return { m, es: copyES(es) };
  }
  // 掃除: どの面にも使われていない頂点を消す
  function opCleanup(m0) {
    const used = new Uint8Array(m0.v.length);
    for (const f of m0.f) for (const v of f) used[v] = 1;
    if (!used.some((u) => !u)) return { err: '使われていない頂点はありません' };
    const r = tidy(cloneEM(m0));
    return { m: keepAttr(r.m, m0), es: emptyES() };
  }

  /* ---- 操作の登録(パラメーターつきの操作は、あとから数値を調整できる) ---- */
  const OPS = {
    inset: {
      label: '差し込み',
      params: [
        { k: 't', label: '厚み', v: 0.1, step: 0.01, min: 0 },
        { k: 'd', label: '深さ', v: 0, step: 0.01 },
        { k: 'ind', label: '個別', check: 1, v: 0 },
      ],
      run: (m, es, p) => opInset(m, es, p),
    },
    bisect: {
      label: 'バイセクト(平面で切る)',
      params: [
        { k: 'ax', label: '軸(0=X 1=Y 2=Z)', v: 0, step: 1, min: 0, max: 2 },
        { k: 'off', label: '位置のずらし(選択の中心から)', v: 0, step: 0.05 },
        { k: 'clear', label: '片側を消す(0なし 1=+側 2=−側)', v: 0, step: 1, min: 0, max: 2 },
      ],
      run: (m, es, p) => opBisect(m, es, p),
    },
    hull: {
      label: '凸包',
      params: [
        { k: 'del', label: '元の面を消す', check: 1, v: 1 },
        { k: 'merge', label: '同一平面をまとめる', check: 1, v: 1 },
      ],
      run: (m, es, p) => opConvexHull(m, es, p),
    },
    ldissolve: { label: '限定溶解', params: [{ k: 'a', label: '角度の上限(度)', v: 5, step: 1, min: 0, max: 180 }], run: (m, es, p) => opLimitedDissolve(m, es, p) },
    rotedge: { label: '辺の回転', params: [], run: (m, es) => opRotateEdge(m, es) },
    beautify: { label: '美しく(三角形の向き)', params: [], run: (m, es) => opBeautify(m, es) },
    cleanup: { label: '不要な頂点を削除', params: [], run: (m) => opCleanup(m) },
    subdivide: { label: '分割', params: [{ k: 'n', label: '分割数', v: 1, step: 1, min: 1, max: 8 }], run: (m, es, p) => opSubdivide(m, es, p) },
    loopcut: {
      label: 'ループカット',
      params: [
        { k: 'n', label: '分割数', v: 1, step: 1, min: 1, max: 12 },
        { k: 'x', label: '位置(分割数1のとき)', v: 0.5, step: 0.05, min: 0.02, max: 0.98 },
      ],
      run: (m, es, p) => opLoopCut(m, p.key, p),
    },
    mergedist: { label: '距離で結合', params: [{ k: 't', label: '距離', v: 0.0001, step: 0.0001, min: 0 }], run: (m, es, p) => opMerge(m, es, 'dist', p.t) },
    smooth: {
      label: '頂点をなめらかに',
      params: [
        { k: 'k', label: '係数', v: 0.5, step: 0.1, min: 0, max: 1 },
        { k: 'n', label: '回数', v: 1, step: 1, min: 1, max: 30 },
      ],
      run: (m, es, p) => opSmooth(m, es, p),
    },
    bevel: {
      label: 'ベベル',
      params: [
        { k: 'w', label: '幅', v: 0.1, step: 0.01, min: 0.0001 },
        { k: 'n', label: '分割数(丸め)', v: 1, step: 1, min: 1, max: 12 },
      ],
      run: (m, es, p) => opBevel(m, es, p),
    },
    bridge: {
      label: 'ブリッジ',
      params: [
        { k: 'n', label: '間の分割数', v: 0, step: 1, min: 0, max: 16 },
        { k: 'tw', label: 'ねじり(輪のとき)', v: 0, step: 1 },
      ],
      run: (m, es, p) => opBridge(m, es, p),
    },
    connect: { label: '頂点を接続', params: [], run: (m, es) => opConnect(m, es) },
    subedges: { label: '辺を細分化', params: [{ k: 'n', label: '切れ目の数', v: 1, step: 1, min: 1, max: 16 }], run: (m, es, p) => opSubEdges(m, es, p) },
    poke: { label: 'ポーク', params: [{ k: 'o', label: '高さ', v: 0, step: 0.05 }], run: (m, es, p) => opPoke(m, es, p) },
    quads: { label: '三角形を四角形に', params: [{ k: 'a', label: '角度の上限(度)', v: 40, step: 1, min: 0, max: 180 }], run: (m, es, p) => opTrisToQuads(m, es, p) },
    split: { label: '分割(切り離し)', params: [], run: (m, es) => opSplit(m, es) },
    extrudeIndiv: {
      label: '面を個別に押し出し',
      params: [
        { k: 'd', label: '量', v: 0.3, step: 0.05 },
        { k: 'k', label: '先端の大きさ', v: 1, step: 0.05, min: 0 },
      ],
      run: (m, es, p) => opExtrudeIndiv(m, es, p),
    },
    solidify: { label: 'ソリッド化', params: [{ k: 't', label: '厚み(負で外側)', v: 0.1, step: 0.01 }], run: (m, es, p) => opSolidify(m, es, p) },
    spin: {
      label: '回転押し出し',
      params: [
        { k: 'a', label: '角度(度)', v: 360, step: 15 },
        { k: 's', label: '分割数', v: 12, step: 1, min: 1, max: 96 },
        { k: 'x', label: '軸(0=X 1=Y 2=Z)', v: 2, step: 1, min: 0, max: 2 },
        { k: 'rv', label: '向きを反転', check: 1, v: 0 },
      ],
      run: (m, es, p) => opSpin(m, es, p),
    },
    shrink: { label: '縮小/拡大(法線方向)', params: [{ k: 'd', label: '距離', v: 0.1, step: 0.01 }], run: (m, es, p) => opShrinkFatten(m, es, p) },
    flatten: { label: '平坦化', params: [{ k: 'k', label: '強さ', v: 1, step: 0.1, min: 0, max: 1 }], run: (m, es, p) => opFlatten(m, es, p) },
    tosphere: { label: '球状にする', params: [{ k: 'k', label: '強さ', v: 1, step: 0.1, min: 0, max: 1 }], run: (m, es, p) => opToSphere(m, es, p) },
    randomize: {
      label: '頂点をランダムに動かす',
      params: [
        { k: 'a', label: '量', v: 0.1, step: 0.01, min: 0 },
        { k: 's', label: '乱数の種', v: 1, step: 1 },
      ],
      run: (m, es, p) => opRandomize(m, es, p),
    },
    hide: { label: '隠す', params: [], run: (m, es) => opHide(m, es, false) },
    hideUnsel: { label: '選択以外を隠す', params: [], run: (m, es) => opHide(m, es, true) },
    reveal: { label: 'すべて表示', params: [], run: (m) => opReveal(m) },
    rip: { label: 'リップ(裂く)', params: [], run: (m, es) => opRip(m, es) },
    gridfill: { label: 'グリッドフィル', params: [], run: (m, es) => opGridFill(m, es) },
    symmetrize: {
      label: 'Symmetrize',
      params: [
        { k: 'x', label: '軸(0=X 1=Y 2=Z)', v: 0, step: 1, min: 0, max: 2 },
        { k: 'd', label: '向き(0=+を残す 1=−を残す)', v: 0, step: 1, min: 0, max: 1 },
      ],
      run: (m, es, p) => opSymmetrize(m, es, p),
    },
    sharp: {
      label: 'シャープの辺',
      params: [{ k: 'clear', label: '解除', check: 1, v: 0 }],
      run: (m, es, p) => opEdgeAttr(m, es, 'sharp', p),
    },
    crease: {
      label: 'クリース',
      params: [
        { k: 'w', label: '値(0〜1)', v: 1, step: 0.05, min: 0, max: 1 },
        { k: 'clear', label: '解除', check: 1, v: 0 },
      ],
      run: (m, es, p) => opEdgeAttr(m, es, 'crease', p),
    },
    bweight: {
      label: 'ベベルの重み',
      params: [
        { k: 'w', label: '値(0〜1)', v: 1, step: 0.05, min: 0, max: 1 },
        { k: 'clear', label: '解除', check: 1, v: 0 },
      ],
      run: (m, es, p) => opEdgeAttr(m, es, 'bw', p),
    },
    fillholes: { label: '穴をふさぐ', params: [{ k: 'sides', label: '辺の数の上限(0=無制限)', v: 0, step: 1, min: 0 }], run: (m, es, p) => opFillHoles(m, es, p) },
    slide: { label: 'エッジスライド', params: [{ k: 't', label: 'すべらせる量(−1〜1)', v: 0.5, step: 0.05, min: -1, max: 1 }], run: (m, es, p) => opEdgeSlide(m, es, p) },
    vslide: {
      label: '頂点スライド',
      params: [
        { k: 'i', label: 'どの辺に沿うか(番号)', v: 0, step: 1, min: 0 },
        { k: 't', label: 'すべらせる量(0〜1)', v: 0.5, step: 0.05, min: 0, max: 1 },
      ],
      run: (m, es, p) => opVertSlide(m, es, p),
    },
    knife: { label: 'ナイフ', params: [], run: (m, es, p) => opKnife(m, es, p) },
    knifepath: { label: 'ナイフ(点から点)', params: [], run: (m, es, p) => opKnifePath(m, es, p) },
    tocursor: {
      label: '選択をカーソルへ',
      params: [],
      run: (m, es, p) => {
        if (!es.v.size) return { err: '頂点を選んでください' };
        const o = cloneEM(m);
        for (const v of es.v) o.v[v] = p.c.slice();
        return { m: o, es: copyES(es) };
      },
    },
    snapgrid: { label: 'グリッドにスナップ', params: [{ k: 'g', label: '間隔', v: 0.25, step: 0.05, min: 0.0001 }], run: (m, es, p) => opSnapGrid(m, es, p) },
  };
  function applyResult(E, r) {
    uvTransfer(E.em, r.m); // 形が変わっても、UV・シームを引き継ぐ
    extTopo(E, E.em, r.m);
    E.em = r.m;
    if (r.mode) S.smode = r.mode;
    E.es = stripHidden(r.m, flushSel(r.m, r.es || emptyES(), S.smode));
    refreshEdit(E);
  }
  // 調整できる操作を実行(params を省くと既定値)
  function doOp(name, params) {
    const E = editEntry();
    const def = OPS[name];
    if (!E || !def) return null;
    const p = {};
    for (const q of def.params) p[q.k] = q.v;
    Object.assign(p, params || {});
    const base = { em: E.em, es: copyES(E.es) };
    const r = def.run(base.em, copyES(base.es), p);
    if (r.err) return setStatusTemp(r.err), null;
    applyResult(E, r);
    commit(def.label);
    LAST = { id: LASTID++, name, base, params: p, idx: H.idx };
    updateUI();
    return r;
  }
  function tweakOp(k, v) {
    const E = editEntry();
    if (!E || !LAST) return;
    const def = OPS[LAST.name];
    const p = Object.assign({}, LAST.params, { [k]: v });
    const r = def.run(LAST.base.em, copyES(LAST.base.es), p);
    if (r.err) {
      setStatusTemp(r.err);
      return updateUI();
    }
    LAST.params = p;
    applyResult(E, r);
    commit(def.label, true);
    updateUI();
  }
  // パラメーターのない操作を実行
  function runSimple(label, fn) {
    const E = editEntry();
    if (!E) return null;
    const r = fn(E.em, copyES(E.es));
    if (r.err) return setStatusTemp(r.err), null;
    applyResult(E, r);
    commit(label);
    LAST = null;
    updateUI();
    return r;
  }
  const camDirLocal = (E) => {
    const T = global.THREE;
    const d = dirToCam(new T.Vector3(...VW.t)).transformDirection(new T.Matrix4().copy(E.mesh.matrixWorld).invert());
    return [d.x, d.y, d.z];
  };
  const EDIT_ACTIONS = {
    delV: () => runSimple('頂点を削除', (m, es) => opDelete(m, es, 'v')),
    delE: () => runSimple('辺を削除', (m, es) => opDelete(m, es, 'e')),
    delF: () => runSimple('面を削除', (m, es) => opDelete(m, es, 'f')),
    disV: () => runSimple('頂点を溶解', (m, es) => opDissolve(m, es, 'v')),
    disE: () => runSimple('辺を溶解', (m, es) => opDissolve(m, es, 'e')),
    disF: () => runSimple('面を溶解', (m, es) => opDissolve(m, es, 'f')),
    mergeC: () => runSimple('中心で結合', (m, es) => opMerge(m, es, 'center')),
    mergeK: () => runSimple('崩壊', (m, es) => opMerge(m, es, 'collapse')),
    mergeD: () => doOp('mergedist'),
    fill: () => runSimple('面を作成', (m, es) => opFill(m, es, camDirLocal(editEntry()))),
    flip: () => runSimple('面を反転', (m, es) => opFlip(m, es)),
    recalc: () => runSimple('法線を外向きに', (m, es) => opRecalc(m, es)),
    smoothShade: () => runSimple('スムーズシェード', (m, es) => opShade(m, es, true)),
    flatShade: () => runSimple('フラットシェード', (m, es) => opShade(m, es, false)),
    tri: () => runSimple('三角化', (m, es) => opTriangulate(m, es)),
    inset: () => doOp('inset'),
    subdivide: () => doOp('subdivide'),
    smooth: () => doOp('smooth'),
    hide: () => doOp('hide'),
    hideUnsel: () => doOp('hideUnsel'),
    reveal: () => doOp('reveal'),
    rip: () => doOp('rip'),
    gridfill: () => doOp('gridfill'),
    symmetrize: () => doOp('symmetrize'),
    slide: () => doOp('slide'),
    vslide: () => doOp('vslide'),
    bevel: () => doOp('bevel'),
    fillholes: () => doOp('fillholes'),
    sharp: () => doOp('sharp'),
    unsharp: () => doOp('sharp', { clear: 1 }),
    crease: () => doOp('crease'),
    uncrease: () => doOp('crease', { clear: 1 }),
    bweight: () => doOp('bweight'),
    unbweight: () => doOp('bweight', { clear: 1 }),
    bridge: () => doOp('bridge'),
    connect: () => doOp('connect'),
    subedges: () => doOp('subedges'),
    poke: () => doOp('poke'),
    bisect: () => doOp('bisect'),
    hull: () => doOp('hull'),
    ldissolve: () => doOp('ldissolve'),
    rotedge: () => doOp('rotedge'),
    beautify: () => doOp('beautify'),
    cleanup: () => doOp('cleanup'),
    quads: () => doOp('quads'),
    split: () => doOp('split'),
    extrudeIndiv: () => doOp('extrudeIndiv'),
    solidify: () => doOp('solidify'),
    spin: () => doOp('spin'),
    shrink: () => doOp('shrink'),
    flatten: () => doOp('flatten'),
    tosphere: () => doOp('tosphere'),
    randomize: () => doOp('randomize'),
    snapgrid: () => doOp('snapgrid'),
    separate: () => separateSel(),
    extrude: (viaKey) => extrudeSel(viaKey),
    duplicate: (viaKey) => duplicateEdit(viaKey),
  };
  // 押し出し/複製のあとは、そのまま動かして形を決める(キー操作なら続けて移動、画面のボタンなら移動ツールにして持ち手で動かす)
  function followMove(E, base, label, nrmLocal, viaKey) {
    if (viaKey && Number.isFinite(V.mx)) {
      let nrm = null;
      if (nrmLocal && len3(nrmLocal) > 0) nrm = new (global.THREE.Vector3)(...nrmLocal).applyQuaternion(wQuat(E)).normalize();
      const ok = beginSession('move', { src: 'key', x: V.mx, y: V.my, revert: base, label });
      if (ok) {
        SES.nrm = nrm;
        sesInit(); // 基準を法線方向で取り直す
        sesApply();
        return;
      }
    }
    commit(label);
    S.tool = 'move';
    setStatusTemp(label + ': 移動ツールの持ち手で動かしてください');
    updateUI();
  }
  function extrudeSel(viaKey) {
    const E = editEntry();
    if (!E) return;
    const base = { em: E.em, es: copyES(E.es) };
    const r = opExtrude(E.em, copyES(E.es));
    if (r.err) return setStatusTemp(r.err);
    applyResult(E, r);
    LAST = null;
    followMove(E, base, '押し出し', r.nrm, viaKey);
  }
  function duplicateEdit(viaKey) {
    const E = editEntry();
    if (!E) return;
    const base = { em: E.em, es: copyES(E.es) };
    const r = opDuplicate(E.em, copyES(E.es));
    if (r.err) return setStatusTemp(r.err);
    applyResult(E, r);
    LAST = null;
    followMove(E, base, '複製', null, viaKey);
  }
  function separateSel() {
    const E = editEntry();
    if (!E) return;
    const r = opSeparate(E.em, copyES(E.es));
    if (r.err) return setStatusTemp(r.err);
    uvTransfer(E.em, r.part);
    const n = createEntry('mesh', { em: r.part, name: E.name + ' 分離', slots: E.slots });
    n.mesh.position.copy(E.mesh.position);
    n.mesh.quaternion.copy(E.mesh.quaternion);
    n.mesh.scale.copy(E.mesh.scale);
    if (E.parent != null && entry(E.parent)) attachLink(n, entry(E.parent), E.parentInv);
    applyResult(E, { m: r.m, es: emptyES() });
    commit('分離');
    LAST = null;
    updateUI();
    setStatusTemp('分離しました: ' + n.name + '(オブジェクトモードで選べます)');
  }
  function loopKeyAt(x, y) {
    const E = editEntry();
    if (!E) return null;
    E.mesh.updateMatrixWorld(true);
    mouseRay(x, y);
    const hits = V.ray.intersectObject(E.mesh, false);
    if (!hits.length) return null;
    const fi = E.tri[hits[0].faceIndex];
    const f = E.em.f[fi];
    if (f.length !== 4) return null;
    const pj = projVerts(E);
    let best = null;
    let bd = Infinity;
    for (let j = 0; j < 4; j++) {
      const a = f[j], b = f[(j + 1) % 4];
      if (!pj.ok[a] || !pj.ok[b]) continue;
      const d = distSeg(x, y, { x: pj.sx[a], y: pj.sy[a] }, { x: pj.sx[b], y: pj.sy[b] });
      if (d < bd) {
        bd = d;
        best = ek(a, b);
      }
    }
    return best;
  }
  function loopCutAt(x, y) {
    const k = loopKeyAt(x, y);
    if (k == null) return setStatusTemp('四角形の面の上をクリック(タップ)してください');
    doOp('loopcut', { key: k });
  }
  function loopHover(x, y) {
    const k = loopKeyAt(x, y);
    let ring = null;
    if (k != null) {
      const E = editEntry();
      const r = ringOf(E.em, k);
      if (r && !r.err && r.quads.length) ring = { key: k, edges: [...r.edges] };
    }
    const old = V.ring ? V.ring.key : null;
    V.ring = ring;
    if ((ring ? ring.key : null) !== old) invalidate();
  }

  /* ---- 画面上の位置と選択(頂点・辺・面) ---- */
  function projVerts(E) {
    const T = global.THREE;
    E.mesh.updateMatrixWorld(true);
    const mv = new T.Matrix4().multiplyMatrices(V.cam.matrixWorldInverse, E.mesh.matrixWorld).elements;
    const pe = V.cam.projectionMatrix.elements;
    const n = E.em.v.length;
    const sx = new Float32Array(n), sy = new Float32Array(n), d = new Float32Array(n);
    const ok = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const [x, y, z] = E.em.v[i];
      const vx = mv[0] * x + mv[4] * y + mv[8] * z + mv[12];
      const vy = mv[1] * x + mv[5] * y + mv[9] * z + mv[13];
      const vz = mv[2] * x + mv[6] * y + mv[10] * z + mv[14];
      const cx = pe[0] * vx + pe[4] * vy + pe[8] * vz + pe[12];
      const cy = pe[1] * vx + pe[5] * vy + pe[9] * vz + pe[13];
      const w = pe[3] * vx + pe[7] * vy + pe[11] * vz + pe[15];
      if (w > 1e-6) {
        ok[i] = 1;
        sx[i] = ((cx / w + 1) / 2) * V.w;
        sy[i] = ((1 - cy / w) / 2) * V.h;
        d[i] = -vz;
      }
    }
    if (hasHid(E.em)) for (const v of hidVerts(E.em)) ok[v] = 0;
    return { sx, sy, d, ok };
  }
  // 画面に見えている深さの地図(奥の頂点・辺・面を選ばないため)。メッシュを「カメラからの距離」で描いて読み出す
  function depthMap(E) {
    const T = global.THREE;
    const r = V.r;
    const w = Math.max(2, Math.round(V.w));
    const h = Math.max(2, Math.round(V.h));
    if (!V.rt || V.rt.width !== w || V.rt.height !== h) {
      if (V.rt) V.rt.dispose();
      V.rt = new T.WebGLRenderTarget(w, h, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, format: T.RGBAFormat, type: T.UnsignedByteType, depthBuffer: true, stencilBuffer: false });
      V.buf = new Uint8Array(w * h * 4);
    }
    if (!V.dmat) {
      V.dmat = new T.ShaderMaterial({
        side: T.DoubleSide,
        blending: T.NoBlending,
        vertexShader: 'varying float vD; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
        fragmentShader: `varying float vD;
          void main(){
            float v = clamp(vD / ${DEPTH_RANGE.toFixed(1)}, 0.0, 0.99999);
            vec4 enc = fract(v * vec4(1.0, 255.0, 65025.0, 16581375.0));
            enc -= enc.yzww * vec4(1.0/255.0, 1.0/255.0, 1.0/255.0, 0.0);
            gl_FragColor = enc;
          }`,
      });
    }
    const sc = new T.Scene();
    const pm = new T.Mesh(E.mesh.geometry, V.dmat);
    pm.matrixAutoUpdate = false;
    E.mesh.updateMatrixWorld(true);
    pm.matrix.copy(E.mesh.matrixWorld);
    pm.frustumCulled = false;
    sc.add(pm);
    const oc = new T.Color();
    r.getClearColor(oc);
    const oa = r.getClearAlpha();
    r.setRenderTarget(V.rt);
    r.setClearColor(0xffffff, 1);
    r.clear();
    r.render(sc, V.cam);
    r.readRenderTargetPixels(V.rt, 0, 0, w, h, V.buf);
    r.setRenderTarget(null);
    r.setClearColor(oc, oa);
    return { w, h, buf: V.buf };
  }
  // 点(画面の位置 sx,sy・カメラからの距離 d)が、手前の面に隠れずに見えているか
  function seen(dm, sx, sy, d) {
    if (!dm) return true;
    const x = Math.floor(sx), y = Math.floor(sy);
    let best = -1;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const px = x + dx, py = y + dy;
        if (px < 0 || py < 0 || px >= dm.w || py >= dm.h) continue;
        const i = ((dm.h - 1 - py) * dm.w + px) * 4;
        const b = dm.buf;
        const v = (b[i] / 255 + b[i + 1] / 65025 + b[i + 2] / 16581375 + b[i + 3] / 4228250625) * DEPTH_RANGE;
        if (v > best) best = v;
      }
    if (best < 0) return true;
    return d <= best + 0.004 * d + 0.003;
  }
  const editTol = (type) => (type === 'touch' ? CFG.editPxTouch : type === 'pen' ? CFG.editPxPen : CFG.editPx);

  // 位置(x,y)にある要素を探す。{ k: 'v'|'e'|'f', id } か null
  function editPick(x, y, type) {
    const E = editEntry();
    const m = E.em;
    const tol = editTol(type);
    const pj = projVerts(E);
    const dm = S.xray ? null : depthMap(E);
    if (S.smode === 'v') {
      const c = [];
      for (let i = 0; i < m.v.length; i++) {
        if (!pj.ok[i]) continue;
        const dd = Math.hypot(pj.sx[i] - x, pj.sy[i] - y);
        if (dd <= tol) c.push([dd, i]);
      }
      c.sort((a, b) => a[0] - b[0]);
      for (const [, i] of c.slice(0, 16)) if (seen(dm, pj.sx[i], pj.sy[i], pj.d[i])) return { k: 'v', id: i };
      return null;
    }
    if (S.smode === 'e') {
      const c = [];
      for (const e of topo(m).edges.values()) {
        if (!pj.ok[e.a] || !pj.ok[e.b]) continue;
        const ax = pj.sx[e.a], ay = pj.sy[e.a], bx = pj.sx[e.b], by = pj.sy[e.b];
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        const u = l2 < 1e-9 ? 0 : clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
        const dd = Math.hypot(x - (ax + u * dx), y - (ay + u * dy));
        if (dd <= tol) c.push([dd, e, u]);
      }
      c.sort((a, b) => a[0] - b[0]);
      for (const [, e, u] of c.slice(0, 16)) {
        const da = pj.d[e.a], db = pj.d[e.b];
        const d = VW.ortho ? da + (db - da) * u : 1 / (1 / da + (1 / db - 1 / da) * u);
        const sx = pj.sx[e.a] + (pj.sx[e.b] - pj.sx[e.a]) * u, sy = pj.sy[e.a] + (pj.sy[e.b] - pj.sy[e.a]) * u;
        if (seen(dm, sx, sy, d)) return { k: 'e', id: e.k };
      }
      return null;
    }
    if (!S.xray) {
      mouseRay(x, y);
      const hits = V.ray.intersectObject(E.mesh, false);
      return hits.length ? { k: 'f', id: E.tri[hits[0].faceIndex] } : null;
    }
    let best = null;
    let bd = Math.max(tol, 20);
    m.f.forEach((f, fi) => {
      if (isHid(m, fi)) return;
      const c = faceCenter(m, fi);
      const p = toScreen(new (global.THREE.Vector3)(...c).applyMatrix4(E.mesh.matrixWorld));
      const dd = Math.hypot(p.x - x, p.y - y);
      if (!p.behind && dd < bd) {
        bd = dd;
        best = { k: 'f', id: fi };
      }
    });
    return best;
  }
  const primarySet = (es) => (S.smode === 'v' ? es.v : S.smode === 'e' ? es.e : es.f);
  function editClick(x, y, type, extend) {
    const E = editEntry();
    const hit = editPick(x, y, type);
    const es = copyES(E.es);
    const set = primarySet(es);
    if (!hit) {
      if (extend) return;
      set.clear();
    } else if (extend) {
      if (set.has(hit.id)) set.delete(hit.id);
      else set.add(hit.id);
    } else {
      set.clear();
      set.add(hit.id);
    }
    setES(E, es);
  }
  function editBox(d, x, y, extend) {
    const E = editEntry();
    const m = E.em;
    const x0 = Math.min(d.x0, x), x1 = Math.max(d.x0, x), y0 = Math.min(d.y0, y), y1 = Math.max(d.y0, y);
    const pj = projVerts(E);
    const dm = S.xray ? null : depthMap(E);
    const inside = (i) => pj.ok[i] && pj.sx[i] >= x0 && pj.sx[i] <= x1 && pj.sy[i] >= y0 && pj.sy[i] <= y1 && seen(dm, pj.sx[i], pj.sy[i], pj.d[i]);
    const es = extend ? copyES(E.es) : emptyES();
    const set = primarySet(es);
    if (S.smode === 'v') m.v.forEach((_, i) => inside(i) && set.add(i));
    else if (S.smode === 'e') {
      for (const e of topo(m).edges.values()) if (inside(e.a) && inside(e.b)) set.add(e.k);
    } else {
      const T = global.THREE;
      const mv = new T.Matrix4().multiplyMatrices(V.cam.matrixWorldInverse, E.mesh.matrixWorld);
      m.f.forEach((_, fi) => {
        if (isHid(m, fi)) return;
        const c = new T.Vector3(...faceCenter(m, fi));
        const vp = c.clone().applyMatrix4(mv);
        const s = toScreen(c.clone().applyMatrix4(E.mesh.matrixWorld));
        if (s.behind || s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1) return;
        if (seen(dm, s.x, s.y, -vp.z)) set.add(fi);
      });
    }
    setES(E, es);
  }

  // 編集中に選んだ頂点(移動・回転・拡大縮小の対象)
  function editPivot(E) {
    if (!E.es.v.size) return null;
    const T = global.THREE;
    E.mesh.updateMatrixWorld(true);
    const pts = [...E.es.v].map((i) => new T.Vector3(...E.em.v[i]).applyMatrix4(E.mesh.matrixWorld));
    return pivotFromPts(pts, null);
  }
  function editPoints(E) {
    const T = global.THREE;
    const vi = [...E.es.v];
    if (!vi.length) return null;
    E.mesh.updateMatrixWorld(true);
    const w0 = vi.map((i) => new T.Vector3(...E.em.v[i]).applyMatrix4(E.mesh.matrixWorld));
    const pivot = pivotFromPts(w0, null);
    const ed = { vi, w0, pivot, pv: [], mir: null };
    propCompute(E, ed);
    mirrorSetup(E, ed);
    return ed;
  }
  // 比例編集: 選んでいない頂点のうち、選択から半径 S.prop.r 以内のものに、距離に応じた重み(1→0)をつける
  function propCompute(E, ed) {
    ed.pv = [];
    if (!S.prop.on || !ed.w0.length) return;
    const T = global.THREE;
    const r = S.prop.r;
    const sel = new Set(ed.vi);
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of ed.w0) {
      lo[0] = Math.min(lo[0], p.x - r); lo[1] = Math.min(lo[1], p.y - r); lo[2] = Math.min(lo[2], p.z - r);
      hi[0] = Math.max(hi[0], p.x + r); hi[1] = Math.max(hi[1], p.y + r); hi[2] = Math.max(hi[2], p.z + r);
    }
    const f = S.prop.fall;
    const wt = (t) => (f === 'linear' ? 1 - t : f === 'sharp' ? (1 - t) * (1 - t) : f === 'sphere' ? Math.sqrt(Math.max(0, 1 - t * t)) : f === 'const' ? 1 : 1 - t * t * (3 - 2 * t));
    if (S.prop.conn) {
      // つながった部分のみ: 選択頂点から辺をたどった道のり(ワールド単位)で測る(ダイクストラ法)
      const wp = E.em.v.map((pp) => new T.Vector3(...pp).applyMatrix4(E.mesh.matrixWorld));
      const adj = new Map();
      for (const ed2 of topo(E.em).edges.values()) {
        const l = wp[ed2.a].distanceTo(wp[ed2.b]);
        if (!adj.has(ed2.a)) adj.set(ed2.a, []);
        if (!adj.has(ed2.b)) adj.set(ed2.b, []);
        adj.get(ed2.a).push([ed2.b, l]);
        adj.get(ed2.b).push([ed2.a, l]);
      }
      const dist = new Map();
      const heap = [];
      const push = (d, v) => {
        heap.push([d, v]);
        let i = heap.length - 1;
        while (i > 0) {
          const pa = (i - 1) >> 1;
          if (heap[pa][0] <= heap[i][0]) break;
          [heap[pa], heap[i]] = [heap[i], heap[pa]];
          i = pa;
        }
      };
      const pop = () => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let i = 0;
          for (;;) {
            const l = 2 * i + 1, rr = l + 1;
            let m2 = i;
            if (l < heap.length && heap[l][0] < heap[m2][0]) m2 = l;
            if (rr < heap.length && heap[rr][0] < heap[m2][0]) m2 = rr;
            if (m2 === i) break;
            [heap[m2], heap[i]] = [heap[i], heap[m2]];
            i = m2;
          }
        }
        return top;
      };
      for (const v of ed.vi) {
        dist.set(v, 0);
        push(0, v);
      }
      while (heap.length) {
        const [dd, v] = pop();
        if (dd > dist.get(v)) continue;
        for (const [u, l] of adj.get(v) || []) {
          const nd = dd + l;
          if (nd < r && nd < (dist.has(u) ? dist.get(u) : Infinity)) {
            dist.set(u, nd);
            push(nd, u);
          }
        }
      }
      for (const [v, dd] of dist) {
        if (sel.has(v)) continue;
        const w = wt(dd / r);
        if (w > 1e-4) ed.pv.push({ vi: v, w0: wp[v], wt: w });
      }
      return;
    }
    E.em.v.forEach((pp, i) => {
      if (sel.has(i)) return;
      const q = new T.Vector3(...pp).applyMatrix4(E.mesh.matrixWorld);
      if (q.x < lo[0] || q.x > hi[0] || q.y < lo[1] || q.y > hi[1] || q.z < lo[2] || q.z > hi[2]) return;
      let d2 = Infinity;
      for (const p of ed.w0) d2 = Math.min(d2, p.distanceToSquared(q));
      const d = Math.sqrt(d2);
      if (d >= r) return;
      const w = wt(d / r);
      if (w > 1e-4) ed.pv.push({ vi: i, w0: q, wt: w });
    });
  }
  // ミラー編集: 選んだ頂点と鏡の位置にある頂点(ローカル座標)を、いっしょに動かす。鏡の面の上にある頂点は面の上に留める
  function mirrorSetup(E, ed) {
    ed.mir = null;
    const axes = [0, 1, 2].filter((a) => S.mirror['xyz'[a]]);
    if (!axes.length) return;
    const m = E.em;
    let sz = 1e-9;
    for (const p of m.v) sz = Math.max(sz, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
    const eps = 1e-4 * Math.max(1, sz);
    const key = (p) => Math.round(p[0] / eps) + ',' + Math.round(p[1] / eps) + ',' + Math.round(p[2] / eps);
    const map = new Map();
    m.v.forEach((p, i) => {
      const k = key(p);
      if (!map.has(k)) map.set(k, i);
    });
    const sel = new Set(ed.vi);
    const subsets = [];
    for (let mask = 1; mask < 1 << axes.length; mask++) subsets.push(axes.filter((_, j) => (mask >> j) & 1));
    const pairs = [], onAxis = [];
    ed.vi.forEach((vi, i) => {
      const p = m.v[vi];
      for (const sub of subsets) {
        const q = p.slice();
        for (const a of sub) q[a] = -q[a];
        const pj = map.get(key(q));
        if (pj != null && pj !== vi && !sel.has(pj)) pairs.push({ i, pj, sub });
      }
      for (const a of axes) if (Math.abs(p[a]) <= eps) onAxis.push({ i, a });
    });
    ed.mir = { pairs, onAxis };
  }
  function setMirror(ax, on) {
    S.mirror[ax] = on === undefined ? !S.mirror[ax] : !!on;
    updateUI();
    const on2 = ['x', 'y', 'z'].filter((a) => S.mirror[a]).map((a) => a.toUpperCase());
    setStatusTemp(on2.length ? 'ミラー編集: ' + on2.join('+') + '(選んだ頂点と、鏡の位置にある頂点をいっしょに動かします)' : 'ミラー編集: オフ');
  }
  function setProp(on) {
    S.prop.on = !!on;
    if (SES && SES.edit) {
      propCompute(SES.E, SES.edit);
      sesApply();
    }
    updateUI();
    invalidate();
    setStatusTemp(S.prop.on ? `比例編集 オン(半径 ${fmt(S.prop.r)})。移動・回転・拡大縮小の途中でホイールまたは PageUp/PageDown で半径を変えられます` : '比例編集 オフ');
  }
  function setPropConn(on) {
    S.prop.conn = !!on;
    if (SES && SES.edit) {
      propCompute(SES.E, SES.edit);
      sesApply();
    }
    updateUI();
    setStatusTemp(S.prop.conn ? '比例編集: つながった部分のみ' : '比例編集: 距離で測る(つながっていなくても)');
  }
  function setPropRadius(r) {
    S.prop.r = clamp(r, 0.01, 1000);
    if (SES && SES.edit) {
      propCompute(SES.E, SES.edit);
      sesApply();
    } else setStatusTemp(`比例編集の半径: ${fmt(S.prop.r)}`);
    updateUI();
  }
  function writeEdit(fn) {
    const s = SES;
    const E = s.E;
    const inv = s.inv;
    const T = global.THREE;
    const q = new T.Vector3();
    s.edit.vi.forEach((vi, i) => {
      q.copy(fn(s.edit.w0[i], i)).applyMatrix4(inv);
      E.em.v[vi] = [q.x, q.y, q.z];
    });
    for (const o of s.edit.pv || []) {
      const tgt = fn(o.w0.clone());
      q.copy(o.w0).lerp(tgt, o.wt).applyMatrix4(inv);
      E.em.v[o.vi] = [q.x, q.y, q.z];
    }
    const mr = s.edit.mir;
    if (mr) {
      for (const o of mr.onAxis) E.em.v[s.edit.vi[o.i]][o.a] = 0;
      for (const o of mr.pairs) {
        const v = E.em.v[s.edit.vi[o.i]].slice();
        for (const a of o.sub) v[a] = -v[a];
        E.em.v[o.pj] = v;
      }
    }
    refreshEdit(E);
  }
  function frameEdit() {
    const E = editEntry();
    if (!E) return false;
    const T = global.THREE;
    const pts = E.es.v.size ? [...E.es.v] : E.em.v.map((_, i) => i);
    E.mesh.updateMatrixWorld(true);
    const box = new T.Box3();
    for (const i of pts) box.expandByPoint(new T.Vector3(...E.em.v[i]).applyMatrix4(E.mesh.matrixWorld));
    const c = box.getCenter(new T.Vector3());
    const rad = Math.max(box.getBoundingSphere(new T.Sphere()).radius, 0.25);
    VW.t = c.toArray();
    VW.dist = clamp((rad / Math.sin((CFG.fov * Math.PI) / 360)) * 1.1, 0.5, 500);
    applyCamera();
    invalidate();
    return true;
  }

  /* ---- 編集モードのキー・メニュー・調整パネル ---- */
  const deleteItems = () => [
    { label: '頂点', act: EDIT_ACTIONS.delV },
    { label: '辺', act: EDIT_ACTIONS.delE },
    { label: '面', act: EDIT_ACTIONS.delF },
  ];
  const dissolveItems = () => [
    { label: '頂点を溶解', act: EDIT_ACTIONS.disV },
    { label: '辺を溶解', act: EDIT_ACTIONS.disE },
    { label: '面を溶解', act: EDIT_ACTIONS.disF },
  ];
  const mergeItems = () => [
    { label: '中心で結合', act: EDIT_ACTIONS.mergeC },
    { label: '崩壊(辺でつながった塊ごとに中心へ)', act: EDIT_ACTIONS.mergeK },
    { label: '距離で結合', act: EDIT_ACTIONS.mergeD },
  ];
  function openItemsAtPointer(items) {
    const r = V.canvas.getBoundingClientRect();
    openMenu(items, r.left + (Number.isFinite(V.mx) ? V.mx : r.width / 2), r.top + (Number.isFinite(V.my) ? V.my : r.height / 2));
  }
  const editBlocked = () =>
    setStatusTemp(SCULPT ? 'スカルプトモード中はオブジェクト単位の操作はできません(Tab または Shift+Tab でオブジェクトモードへ)' : '編集モード中はオブジェクト単位の操作はできません(Tabでオブジェクトモードへ)');
  // 編集モード中のキー。使ったら true(オブジェクトモード用のキーは、ここで止めて誤操作を防ぐ)
  function editKey(e, c, ctrl) {
    const sh = e.shiftKey;
    if (ctrl) {
      if (c === 'KeyR') return (S.tool = S.tool === 'loopcut' ? 'select' : 'loopcut'), updateUI(), invalidate(), true;
      if (c === 'KeyX') return openItemsAtPointer(dissolveItems()), true;
      if (c === 'KeyL') return editSelOp('linked'), true;
      if (c === 'KeyI') return editSelOp('invert'), true;
      if (c === 'KeyB' && !sh) return EDIT_ACTIONS.bevel(), true;
      if (c === 'KeyV' && !sh) return openItemsAtPointer(editVertexItems()), true;
      if (c === 'KeyE' && !sh) return openItemsAtPointer(editEdgeItems()), true;
      if (c === 'KeyF' && !sh) return openItemsAtPointer(editFaceItems()), true;
      if (c === 'NumpadAdd') return editSelOp('more'), true;
      if (c === 'NumpadSubtract') return editSelOp('less'), true;
      return false;
    }
    if (e.altKey) {
      if (c === 'KeyZ') return setXray(!S.xray), true;
      if (c === 'KeyA') return editSelOp('none'), true;
      if (c === 'KeyH') return EDIT_ACTIONS.reveal(), true;
      if (c === 'KeyM') return openItemsAtPointer(mergeItems()), true;
      if (c === 'KeyO') return setPropConn(!S.prop.conn), true;
      if (c === 'KeyF') return EDIT_ACTIONS.fillholes(), true;
      if (c === 'KeyJ') return EDIT_ACTIONS.quads(), true;
      if (c === 'KeyS') return EDIT_ACTIONS.shrink(), true;
      if (c === 'KeyE') return openItemsAtPointer([{ label: '押し出し(領域)', key: 'E', act: () => EDIT_ACTIONS.extrude(false) }, { label: '面を個別に押し出し', act: EDIT_ACTIONS.extrudeIndiv }]), true;
      return false;
    }
    if (sh && c === 'KeyE') return EDIT_ACTIONS.crease(), true;
    if (sh && c === 'KeyG') return openItemsAtPointer(selectToolItems()), true;
    if (sh && c === 'KeyV') return EDIT_ACTIONS.vslide(), true;
    if (c === 'KeyJ') return EDIT_ACTIONS.connect(), true;
    if (c === 'KeyY') return EDIT_ACTIONS.split(), true;
    if (c === 'KeyO') return setProp(!S.prop.on), true;
    if (c === 'KeyK') return (S.tool = S.tool === 'knife' ? 'select' : 'knife'), updateUI(), invalidate(), setStatusTemp(S.tool === 'knife' ? 'ナイフ: クリックで切る点を順に打ち(辺・頂点に吸着)、Enter で確定。ドラッグすると、その直線で切ります(Esc・右クリックで終了)' : 'ナイフを終了しました'), true;
    if (c === 'KeyV' && !sh) return EDIT_ACTIONS.rip(), true;
    if (c === 'Digit1') return setSMode('v'), true;
    if (c === 'Digit2') return setSMode('e'), true;
    if (c === 'Digit3') return setSMode('f'), true;
    if (sh && c === 'KeyA') return editBlocked(), true;
    if (sh && c === 'KeyD') return EDIT_ACTIONS.duplicate(true), true;
    if (sh && c === 'KeyN') return EDIT_ACTIONS.recalc(), true;
    if (sh && c === 'KeyH') return EDIT_ACTIONS.hideUnsel(), true;
    if (c === 'KeyA') return editSelOp('all'), true;
    if (c === 'KeyH') return EDIT_ACTIONS.hide(), true;
    if (c === 'KeyE') return EDIT_ACTIONS.extrude(true), true;
    if (c === 'KeyI') return EDIT_ACTIONS.inset(), true;
    if (c === 'KeyX' || c === 'Delete') return openItemsAtPointer(deleteItems()), true;
    if (c === 'KeyM') return openItemsAtPointer(mergeItems()), true;
    if (c === 'KeyF') return EDIT_ACTIONS.fill(), true;
    if (c === 'KeyP') return openItemsAtPointer(separateItems()), true;
    if (c === 'KeyU') return openItemsAtPointer(uvItems()), true;
    return false;
  }
  const selectMenuItems = () => {
    if (!EDIT)
      return [
        { label: 'すべて選択', key: 'A', act: selectAll, disabled: !ready() },
        { label: '選択を解除', key: 'Alt+A', act: () => setSelection([], null), disabled: !selEntries().length },
        { label: '選択を反転', key: 'Ctrl+I', act: invertSel, disabled: !ready() },
        { sep: 1 },
        { label: '似たものを選ぶ', key: 'Shift+G', sub: similarObjItems(), disabled: !activeEntry() },
      ];
    const md = S.smode;
    return [
      { label: '頂点選択', key: '1', check: md === 'v', act: () => setSMode('v') },
      { label: '辺選択', key: '2', check: md === 'e', act: () => setSMode('e') },
      { label: '面選択', key: '3', check: md === 'f', act: () => setSMode('f') },
      { sep: 1 },
      { label: 'すべて選択', key: 'A', act: () => editSelOp('all') },
      { label: '選択を解除', key: 'Alt+A', act: () => editSelOp('none') },
      { label: '選択を反転', key: 'Ctrl+I', act: () => editSelOp('invert') },
      { sep: 1 },
      { label: '選択を広げる', key: 'Ctrl+テンキー +', act: () => editSelOp('more') },
      { label: '選択を狭める', key: 'Ctrl+テンキー -', act: () => editSelOp('less') },
      { label: 'つながった部分を選択', key: 'Ctrl+L', act: () => editSelOp('linked') },
      { label: '辺ループ(選んだ辺から)', act: () => editSelOp('loop') },
      { label: '辺リング(選んだ辺から)', act: () => editSelOp('ring') },
      { label: 'ランダム・チェッカー・似たもの', sub: selectToolItems() },
      { sep: 1 },
      { label: '透過表示(奥の要素も選ぶ)', key: 'Alt+Z', check: S.xray, act: () => setXray(!S.xray) },
    ];
  };
  // 追加のツールの項目(メッシュメニュー・右クリックで共通)
  const toolItemsVertex = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: '頂点を接続', key: 'J', act: A.connect },
      { label: '頂点スライド', key: 'Shift+V', act: A.vslide },
      { label: 'リップ(裂く)', key: 'V', act: A.rip },
      { label: '縮小/拡大(法線方向)', key: 'Alt+S', act: A.shrink },
      { label: '平坦化', act: A.flatten },
      { label: '球状にする', act: A.tosphere },
      { label: 'ランダムに動かす', act: A.randomize },
      { label: 'グリッドにスナップ', act: A.snapgrid },
      { label: 'なめらかにする', act: A.smooth },
    ];
  };
  const edgeAttrItems = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: 'シャープをマーク', act: A.sharp },
      { label: 'シャープを解除', act: A.unsharp },
      { label: 'クリース(サブディビジョンの鋭さ)', key: 'Shift+E', act: A.crease },
      { label: 'クリースを解除', act: A.uncrease },
      { label: 'ベベルの重みをマーク', act: A.bweight },
      { label: 'ベベルの重みを解除', act: A.unbweight },
    ];
  };
  const toolItemsEdge = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: 'ベベル', key: 'Ctrl+B', act: A.bevel },
      { label: 'ブリッジ(2本の辺ループ)', act: A.bridge },
      { label: '辺を細分化', act: A.subedges },
      { label: 'エッジスライド', key: 'G G', act: A.slide },
      { label: 'リップ(辺を裂く)', key: 'V', act: A.rip },
      { label: 'グリッドフィル(閉じた辺ループ)', act: A.gridfill },
      { label: '回転押し出し(スピン)', act: A.spin },
      { label: '辺の回転(三角形の対角)', act: A.rotedge },
      { label: '限定溶解(ほぼ平らな辺を溶かす)', act: A.ldissolve },
      { sep: 1 },
      ...edgeAttrItems(),
    ];
  };
  const toolItemsFace = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: '面を個別に押し出し', key: 'Alt+E', act: A.extrudeIndiv },
      { label: 'ソリッド化(厚み)', act: A.solidify },
      { label: 'ポーク(中心から三角形に)', act: A.poke },
      { label: '美しく(三角形の向きを整える)', act: A.beautify },
      { label: '凸包', act: A.hull },
      { label: 'バイセクト(平面で切る)', act: A.bisect },
      { label: '不要な頂点を削除', act: A.cleanup },
      { label: '三角形を四角形に', key: 'Alt+J', act: A.quads },
      { label: '分割(面を切り離す)', key: 'Y', act: A.split },
      { label: '穴をふさぐ(開いた縁を面で)', key: 'Alt+F', act: A.fillholes },
    ];
  };
  const mirrorItems = () => ['x', 'y', 'z'].map((a) => ({ label: a.toUpperCase() + ' 軸', check: S.mirror[a], act: () => setMirror(a) }));
  const propItems = () => [
    { label: '比例編集', key: 'O', check: S.prop.on, act: () => setProp(!S.prop.on) },
    { label: 'つながった部分のみ', key: 'Alt+O', check: S.prop.conn, act: () => setPropConn(!S.prop.conn) },
    { label: '減衰: スムーズ', check: S.prop.fall === 'smooth', act: () => ((S.prop.fall = 'smooth'), updateUI()) },
    { label: '減衰: リニア', check: S.prop.fall === 'linear', act: () => ((S.prop.fall = 'linear'), updateUI()) },
    { label: '減衰: シャープ', check: S.prop.fall === 'sharp', act: () => ((S.prop.fall = 'sharp'), updateUI()) },
    { label: '減衰: 球', check: S.prop.fall === 'sphere', act: () => ((S.prop.fall = 'sphere'), updateUI()) },
    { label: '減衰: 一定', check: S.prop.fall === 'const', act: () => ((S.prop.fall = 'const'), updateUI()) },
    { sep: 1 },
    { label: '半径を2倍(移動中はホイール / PageUp)', act: () => setPropRadius(S.prop.r * 2) },
    { label: '半径を半分(移動中はホイール / PageDown)', act: () => setPropRadius(S.prop.r / 2) },
    { label: '半径を1に戻す', act: () => setPropRadius(1) },
  ];
  const selectToolItems = () => [
    { label: 'ランダム選択', act: () => editSelOp('random') },
    { label: '三角形を選ぶ', act: () => editSelOp('tris') },
    { label: '四角形を選ぶ', act: () => editSelOp('quads') },
    { label: 'N角形(5辺以上)を選ぶ', act: () => editSelOp('ngons') },
    { label: '鋭い辺(30度より大きく折れた辺)', act: () => editSelOp('sharpangle') },
    { label: '内側の面(辺に3枚以上の面)', act: () => editSelOp('interior') },
    { label: 'チェッカー選択解除', act: () => editSelOp('checker') },
    { label: '選択範囲の境界(辺)', act: () => editSelOp('boundary') },
    { label: '2頂点の最短経路', act: () => editSelOp('path') },
    { sep: 1 },
    { label: '開いた縁(穴・端の辺)', act: () => editSelOp('open') },
    { label: '非多様体の辺(面が2枚でない辺)', act: () => editSelOp('nonmanifold') },
    { label: 'シャープの辺', act: () => editSelOp('sharp') },
    { label: 'クリースの辺', act: () => editSelOp('crease') },
    { label: 'ベベルの重みの辺', act: () => editSelOp('bw') },
    { label: 'シームの辺', act: () => editSelOp('seam') },
    { sep: 1 },
    { label: '似た面: 向き', key: 'Shift+G', act: () => editSelOp('sim-normal') },
    { label: '似た面: 面積', act: () => editSelOp('sim-area') },
    { label: '似た面: 辺の数', act: () => editSelOp('sim-sides') },
    { label: '似た頂点: 接続する辺の数', act: () => editSelOp('sim-valence') },
    { label: '似た辺: 長さ', act: () => editSelOp('sim-length') },
  ];
  const meshMenuItems = () => {
    if (!EDIT) return [{ label: '編集モードに入る(アクティブなオブジェクト)', key: 'Tab', act: enterEdit, disabled: !ready() || !activeEntry() }];
    const A = EDIT_ACTIONS;
    return [
      { label: '押し出し', key: 'E', act: () => A.extrude(false) },
      { label: '差し込み', key: 'I', act: A.inset },
      { label: 'ベベル', key: 'Ctrl+B', act: A.bevel },
      { label: 'ループカット', key: 'Ctrl+R', act: () => ((S.tool = 'loopcut'), updateUI(), invalidate()) },
      { label: '面を分割', act: A.subdivide },
      { sep: 1 },
      { label: 'ナイフ', key: 'K', act: () => ((S.tool = 'knife'), updateUI(), invalidate(), setStatusTemp('ナイフ: クリックで切る点を順に打ち(辺・頂点に吸着)、Enter で確定。ドラッグすると、その直線で切ります(Esc・右クリックで終了)')) },
      { label: '頂点のツール', sub: toolItemsVertex() },
      { label: '辺のツール', sub: toolItemsEdge() },
      { label: '面のツール', sub: toolItemsFace() },
      { sep: 1 },
      { label: '面を作成', key: 'F', act: A.fill },
      { label: '複製', key: 'Shift+D', act: () => A.duplicate(false) },
      { label: '分離', key: 'P', sub: separateItems() },
      { sep: 1 },
      { label: '頂点を削除', act: A.delV },
      { label: '辺を削除', act: A.delE },
      { label: '面を削除', act: A.delF },
      { label: '頂点を溶解', key: 'Ctrl+X', act: A.disV },
      { label: '辺を溶解', act: A.disE },
      { label: '面を溶解', act: A.disF },
      { sep: 1 },
      { label: '中心で結合', key: 'M', act: A.mergeC },
      { label: '崩壊', act: A.mergeK },
      { label: '距離で結合', act: A.mergeD },
      { sep: 1 },
      { label: '面を反転', act: A.flip },
      { label: '法線を外向きに', key: 'Shift+N', act: A.recalc },
      { label: 'スムーズシェード', act: A.smoothShade },
      { label: 'フラットシェード', act: A.flatShade },
      { label: '三角化', act: A.tri },
      { sep: 1 },
      { label: '隠す', key: 'H', act: A.hide },
      { label: '選択以外を隠す', key: 'Shift+H', act: A.hideUnsel },
      { label: 'すべて表示', key: 'Alt+H', act: A.reveal },
      { sep: 1 },
      { label: 'Symmetrize(対称化)', act: A.symmetrize },
      { label: 'ミラー編集', sub: mirrorItems() },
      { label: '比例編集', sub: propItems() },
    ];
  };

  // ループカット候補の表示(奥に隠れた部分も含めて描く簡易表示)
  function drawRing(c) {
    const E = editEntry();
    if (!E || !V.ring) return;
    const pj = projVerts(E);
    c.strokeStyle = '#ffe066';
    c.lineWidth = 2.5;
    c.beginPath();
    for (const k of V.ring.edges) {
      const a = ekA(k), b = ekB(k);
      if (!pj.ok[a] || !pj.ok[b]) continue;
      c.moveTo(pj.sx[a], pj.sy[a]);
      c.lineTo(pj.sx[b], pj.sy[b]);
    }
    c.stroke();
  }

  // 選択した頂点の中央値(グローバル/ローカル)
  function medianOf(E, local) {
    const T = global.THREE;
    const c = [0, 0, 0];
    const q = new T.Vector3();
    const n = E.es.v.size;
    for (const i of E.es.v) {
      const p = local ? E.em.v[i] : q.set(...E.em.v[i]).applyMatrix4(E.mesh.matrixWorld).toArray();
      c[0] += p[0] / n;
      c[1] += p[1] / n;
      c[2] += p[2] / n;
    }
    return c;
  }
  function setMedian(k, val, local) {
    const E = editEntry();
    if (!E || !E.es.v.size) return;
    const T = global.THREE;
    const cur = medianOf(E, local)[k];
    const delta = val - cur;
    if (!Number.isFinite(delta) || delta === 0) return;
    ownEM(E);
    E.mesh.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(E.mesh.matrixWorld).invert();
    const q = new T.Vector3();
    for (const i of E.es.v) {
      if (local) E.em.v[i][k] += delta;
      else {
        q.set(...E.em.v[i]).applyMatrix4(E.mesh.matrixWorld);
        q.setComponent(k, q.getComponent(k) + delta);
        q.applyMatrix4(inv);
        E.em.v[i] = [q.x, q.y, q.z];
      }
    }
    refreshEdit(E);
    commit('頂点の位置');
    LAST = null;
    updateUI();
  }

  // 直前の操作の調整パネル(ビューポートの右下)
  function renderRP() {
    const rp = q('.te-rp');
    if (!rp) return;
    const show = !!(EDIT && LAST && LAST.idx === H.idx && !SES);
    rp.hidden = !show;
    if (!show) {
      rp.dataset.sig = '';
      return;
    }
    if (rp.dataset.sig === String(LAST.id)) return;
    rp.dataset.sig = String(LAST.id);
    const def = OPS[LAST.name];
    rp.innerHTML = `<div class="te-rph"><b>${esc(def.label)}</b><button type="button" data-rpx aria-label="閉じる" title="閉じる">×</button></div>` +
      def.params
        .map((p) =>
          p.check
            ? `<label class="te-rpr"><span>${esc(p.label)}</span><input type="checkbox" data-p="${p.k}" ${LAST.params[p.k] ? 'checked' : ''}></label>`
            : `<label class="te-rpr"><span>${esc(p.label)}</span><input type="number" data-p="${p.k}" value="${fmt(LAST.params[p.k])}" step="${p.step}" ${p.min != null ? `min="${p.min}"` : ''} ${p.max != null ? `max="${p.max}"` : ''}></label>`,
        )
        .join('');
  }
  function wireRP() {
    const rp = q('.te-rp');
    rp.addEventListener('change', (e) => {
      const i = e.target.closest('[data-p]');
      if (!i || !LAST) return;
      const def = OPS[LAST.name].params.find((p) => p.k === i.dataset.p);
      let v = i.type === 'checkbox' ? (i.checked ? 1 : 0) : parseFloat(i.value);
      if (!Number.isFinite(v)) return updateUI();
      if (def.min != null) v = Math.max(def.min, v);
      if (def.max != null) v = Math.min(def.max, v);
      if (def.step === 1) v = Math.round(v);
      tweakOp(i.dataset.p, v);
      i.value = fmt(v);
    });
    rp.addEventListener('click', (e) => {
      if (e.target.closest('[data-rpx]')) {
        LAST = null;
        renderRP();
      }
    });
    rp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && !e.isComposing) e.target.blur();
    });
    rp.addEventListener('pointerdown', (e) => e.stopPropagation());
  }

  /* ============================ 5f. スカルプト(ブラシで形を直接動かす) ============================ */
  // スカルプトは、アクティブなオブジェクト1つの「元のメッシュ(e.em)」の頂点を、ブラシで直接動かす(モディファイアは通さない)。
  // ・1回のドラッグ(ストローク)の最初に、メッシュを複製して書き換える(履歴に入れたメッシュは書き換えない)。終わったら1回分の履歴(commit)にする。
  // ・ドラッグ中は、動いた頂点のまわりの面だけ法線・描画用の三角形を更新する(全体は作り直さない)。形のつながり(位相)は変わらない。
  // ・位置の計算はオブジェクトのローカル座標。半径は画面のpxで指定し、ブラシの位置の奥行きでmに直す(非一様な拡大縮小では近似)。
  const BRUSHES = {
    draw: { label: 'ドロー', tip: '法線方向に盛り上げます(反転: へこませる)' },
    clay: { label: 'クレイ', tip: '平らにならしながら盛り上げます(反転: 削る)' },
    inflate: { label: '膨張', tip: '頂点ごとの法線方向に膨らませます(反転: 縮める)' },
    smooth: { label: 'スムーズ', tip: 'でこぼこをなめらかにします(反転: 凹凸を強調)。Shiftを押しながら描くと、どのブラシでも一時的にスムーズ' },
    flatten: { label: '平ら', tip: 'ブラシの範囲を平らな面にならします' },
    pinch: { label: 'つまむ', tip: 'ブラシの中心へ寄せて、縁をシャープにします(反転: 広げる)' },
    crease: { label: 'クリース', tip: 'つまみながら溝を彫ります(反転: 尾根を立てる)' },
    grab: { label: 'グラブ', tip: '最初にふれた範囲を、そのままつかんで動かします(間隔・強さは関係しません)' },
    nudge: { label: 'ナッジ', tip: 'なぞった向きに、表面を押し流します' },
    snake: { label: 'スネークフック', tip: 'なぞった向きに、表面を引っぱって伸ばします(ひも状の形に)' },
    layer: { label: 'レイヤー', tip: '元の表面から決まった高さまで盛り上げます(何度なぞっても、それ以上は高くなりません。反転: 彫る)' },
    scrape: { label: 'スクレープ', tip: 'ブラシの範囲の平面より出っ張った部分だけを削ります' },
    fill: { label: 'フィル', tip: 'ブラシの範囲の平面よりへこんだ部分だけを埋めます' },
    mask: { label: 'マスク', tip: 'ぬった部分を保護して、ほかのブラシが効かないようにします(反転: マスクを消す)。マスクは暗い点で表示します' },
  };
  const BRUSH_ORDER = ['draw', 'clay', 'inflate', 'smooth', 'flatten', 'pinch', 'crease', 'grab', 'nudge', 'snake', 'layer', 'scrape', 'fill', 'mask'];
  // 減衰: t = 中心からの距離 / 半径(0〜1) → 効き具合(1〜0)
  const FALLOFFS = {
    smooth: ['スムーズ', (t) => 1 - (3 * t * t - 2 * t * t * t)],
    sphere: ['球', (t) => Math.sqrt(Math.max(0, 1 - t * t))],
    root: ['ルート', (t) => Math.sqrt(Math.max(0, 1 - t))],
    sharp: ['シャープ', (t) => (1 - t) * (1 - t)],
    linear: ['リニア', (t) => 1 - t],
    constant: ['一定', () => 1],
  };

  const scMesh = () => (SCULPT ? entry(SCULPT.id) : null);

  function enterSculpt() {
    if (!ready() || SCULPT) return;
    if (EDIT) exitEdit();
    const a = activeEntry();
    if (!a || !a.mesh.visible) return setStatusTemp('スカルプトするオブジェクトを選んでください(アクティブなオブジェクト1つが対象です)');
    if (a.type && a.type !== 'mesh') return setStatusTemp('このオブジェクトはメッシュではないので、スカルプトできません');
    if (SES) endSession(false);
    setSelection([a.id], a.id); // スカルプト中は、そのオブジェクトだけを選んだ状態にする
    SCULPT = { id: a.id };
    S.mode = 'sculpt';
    rebuildGeo(a); // スカルプト中は、モディファイアを通さない元のメッシュを表示する
    a.mesh.frustumCulled = false; // 形が動いても画面から消えないように
    refreshOutlines();
    LAST = null;
    closeMenu();
    updateUI();
    invalidate();
  }
  function exitSculpt() {
    if (!SCULPT) return;
    if (STK) sculptEnd(true);
    const a = scMesh();
    SCULPT = null;
    S.mode = 'object';
    if (a) {
      a.mesh.frustumCulled = true;
      a.mesh.geometry.boundingSphere = null;
      a.mesh.geometry.boundingBox = null;
      rebuildGeo(a); // オブジェクトモードへ戻ったので、モディファイアの結果を表示する
    }
    refreshOutlines();
    closeMenu();
    updateUI();
    invalidate();
  }

  // 頂点の法線(角の大きさで重みづけ)。[ 全面からの法線(ブラシ用), スムーズな面だけからの法線(表示用) ]
  function scVN(m, t, fn, vi) {
    const o = [0, 0, 0];
    const s = [0, 0, 0];
    const p = m.v[vi];
    for (const fi of t.vf[vi]) {
      const f = m.f[fi];
      const k = f.length;
      const j = f.indexOf(vi);
      const a = norm3(sub3(m.v[f[(j + 1) % k]], p));
      const b = norm3(sub3(m.v[f[(j + k - 1) % k]], p));
      const w = Math.acos(clamp(dot3(a, b), -1, 1));
      const n = fn[fi];
      for (let c = 0; c < 3; c++) {
        o[c] += n[c] * w;
        if (isSm(m, fi)) s[c] += n[c] * w;
      }
    }
    return [norm3(o), norm3(s)];
  }

  // 画面の点 → オブジェクト表面への光線。当たらなければ null
  function scRay(e, x, y) {
    mouseRay(x, y);
    const hs = V.ray.intersectObject(e.mesh, false);
    if (!hs.length) return null;
    const w = hs[0].point.clone();
    const l = w.clone().applyMatrix4(STK.inv);
    return { w, l: [l.x, l.y, l.z] };
  }

  // 対称(ローカル座標の X・Y・Z の面)で、同時に描く向きの組。[ [sx,sy,sz], ... ](先頭は等倍)
  function scSigns() {
    const en = (SC.sym[0] ? 1 : 0) | (SC.sym[1] ? 2 : 0) | (SC.sym[2] ? 4 : 0);
    const r = [];
    for (let k = 0; k < 8; k++) if ((k & ~en) === 0) r.push([k & 1 ? -1 : 1, k & 2 ? -1 : 1, k & 4 ? -1 : 1]);
    return r;
  }

  // 中心 c・半径 r の中にある頂点と、その効き具合。cam: 反転した向きでのカメラ(前面のみの判定用)
  function scGather(c, r, cam) {
    const m = STK.m;
    const r2 = r * r;
    const fall = FALLOFFS[SC.falloff][1];
    const idx = [];
    const w = [];
    for (let i = 0; i < m.v.length; i++) {
      const p = m.v[i];
      const dx = p[0] - c[0];
      if (dx > r || dx < -r) continue;
      const dy = p[1] - c[1];
      if (dy > r || dy < -r) continue;
      const dz = p[2] - c[2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > r2) continue;
      if (SC.front) {
        const n = STK.vo[i];
        const d = cam.persp ? [cam.pos[0] - p[0], cam.pos[1] - p[1], cam.pos[2] - p[2]] : cam.dir;
        if (dot3(n, d) <= 0) continue;
      }
      let wi = fall(Math.sqrt(d2) / r);
      if (STK.mask && STK.brush !== 'mask') {
        wi *= 1 - STK.mask[i];
        if (wi <= 1e-4) continue;
      }
      idx.push(i);
      w.push(wi);
    }
    return { idx, w };
  }
  const scCam = (sg) => ({
    persp: STK.persp,
    pos: [STK.camPos[0] * sg[0], STK.camPos[1] * sg[1], STK.camPos[2] * sg[2]],
    dir: [STK.camDir[0] * sg[0], STK.camDir[1] * sg[1], STK.camDir[2] * sg[2]],
  });

  // 1回分のブラシ(1か所)。頂点は動かさず、動かす量を acc(頂点番号 → [dx,dy,dz])に足していく。
  // 対称の分もすべて「同じ元の位置」から計算してから、まとめて動かす(先に動かした分で、あとの判定がずれないように)
  // str: 強さ(0〜1)、sign: 1 または -1(反転)
  function scApply(brush, c, r, str, sign, sg, acc) {
    const m = STK.m;
    const g = scGather(c, r, scCam(sg));
    const n0 = g.idx.length;
    if (!n0) return false;
    let nx = 0, ny = 0, nz = 0, cx = 0, cy = 0, cz = 0, sw = 0;
    for (let k = 0; k < n0; k++) {
      const i = g.idx[k];
      const w = g.w[k];
      const vo = STK.vo[i];
      const p = m.v[i];
      nx += vo[0] * w; ny += vo[1] * w; nz += vo[2] * w;
      cx += p[0] * w; cy += p[1] * w; cz += p[2] * w;
      sw += w;
    }
    if (sw < 1e-9) return false;
    const n = norm3([nx, ny, nz]);
    if (len3(n) < 0.5) return false; // 法線が打ち消し合って決まらない(細い板の両面など)
    const ac = [cx / sw, cy / sw, cz / sw];
    const T = STK.t;
    const add = (i, dx, dy, dz) => {
      const a = acc.get(i);
      if (a) {
        a[0] += dx; a[1] += dy; a[2] += dz;
      } else acc.set(i, [dx, dy, dz]);
    };
    const dl = STK.delta ? [STK.delta[0] * sg[0], STK.delta[1] * sg[1], STK.delta[2] * sg[2]] : [0, 0, 0];
    if (brush === 'mask') {
      const mk = STK.mask;
      for (let k = 0; k < n0; k++) mk[g.idx[k]] = clamp(mk[g.idx[k]] + g.w[k] * (0.15 + 0.5 * str) * sign, 0, 1);
      STK.maskDirty = true;
      STK.applied++;
      return true;
    }
    for (let k = 0; k < n0; k++) {
      const i = g.idx[k];
      const w = g.w[k];
      const p = m.v[i];
      if (brush === 'nudge') {
        add(i, dl[0] * w * str, dl[1] * w * str, dl[2] * w * str);
      } else if (brush === 'snake') {
        const f = w * (0.4 + 0.6 * str);
        add(i, dl[0] * f, dl[1] * f, dl[2] * f);
      } else if (brush === 'layer') {
        let L = STK.lay.get(i);
        if (!L) STK.lay.set(i, (L = { p0: p.slice(), n0: STK.vo[i].slice(), off: 0 }));
        const target = r * 0.2 * str * sign * w;
        const nx2 = sign > 0 ? Math.max(L.off, target) : Math.min(L.off, target);
        const q = [L.p0[0] + L.n0[0] * nx2, L.p0[1] + L.n0[1] * nx2, L.p0[2] + L.n0[2] * nx2];
        L.off = nx2;
        add(i, q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      } else if (brush === 'scrape' || brush === 'fill') {
        const dd = dot3(sub3(p, ac), n);
        if ((brush === 'scrape' && dd <= 0) || (brush === 'fill' && dd >= 0)) continue;
        const f = clamp(w * (0.2 + 0.6 * str), 0, 1);
        add(i, -n[0] * dd * f, -n[1] * dd * f, -n[2] * dd * f);
      } else if (brush === 'smooth') {
        const es = T.ve[i];
        if (!es.length) continue;
        let ax = 0, ay = 0, az = 0;
        for (const ed of es) {
          const q2 = m.v[ed.a === i ? ed.b : ed.a];
          ax += q2[0]; ay += q2[1]; az += q2[2];
        }
        const f = clamp(w * (0.2 + 0.6 * str), 0, 1) * (sign > 0 ? 1 : -0.5);
        add(i, (ax / es.length - p[0]) * f, (ay / es.length - p[1]) * f, (az / es.length - p[2]) * f);
      } else if (brush === 'draw') {
        const a = r * 0.1 * str * sign * w;
        add(i, n[0] * a, n[1] * a, n[2] * a);
      } else if (brush === 'inflate') {
        const vo = STK.vo[i];
        const a = r * 0.1 * str * sign * w;
        add(i, vo[0] * a, vo[1] * a, vo[2] * a);
      } else if (brush === 'clay' || brush === 'flatten') {
        const lift = brush === 'clay' ? r * 0.12 * str * sign : 0;
        const dd = dot3(sub3(p, ac), n) - lift;
        const f = clamp(w * (brush === 'clay' ? 0.2 + 0.6 * str : str), 0, 1);
        add(i, -n[0] * dd * f, -n[1] * dd * f, -n[2] * dd * f);
      } else if (brush === 'pinch' || brush === 'crease') {
        let d = sub3(c, p);
        const dn = dot3(d, n);
        d = [d[0] - n[0] * dn, d[1] - n[1] * dn, d[2] - n[2] * dn];
        const f = clamp(w * (brush === 'pinch' ? 0.3 : 0.5) * str * sign, -0.6, 0.6);
        let ex = d[0] * f, ey = d[1] * f, ez = d[2] * f;
        if (brush === 'crease') {
          const a = r * 0.1 * str * sign * w;
          ex -= n[0] * a; ey -= n[1] * a; ez -= n[2] * a;
        }
        add(i, ex, ey, ez);
      }
    }
    return true;
  }

  // 1回分のブラシを、対称の分だけ描く
  function scDab(e, x, y, pr) {
    const h = scRay(e, x, y);
    if (!h) return false;
    const pen = STK.pen;
    const pp = Math.max(0.05, pr);
    const rpx = SC.radius * (SC.pressSize && pen ? pp : 1);
    const rl = (rpx * wpp(h.w)) / STK.sc;
    const str = clamp(SC.strength * (SC.pressStr && pen ? pp : 1), 0, 1);
    const done = [];
    const acc = new Map();
    STK.delta = STK.prevL ? [h.l[0] - STK.prevL[0], h.l[1] - STK.prevL[1], h.l[2] - STK.prevL[2]] : null; // ナッジ・スネークフック用: 前の点からの動き
    STK.prevL = h.l.slice();
    for (const sg of scSigns()) {
      const c = [h.l[0] * sg[0], h.l[1] * sg[1], h.l[2] * sg[2]];
      if (done.some((d) => Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2]) < rl * 0.02)) continue; // 面の上にぴったり乗っているときは二重に描かない
      done.push(c);
      scApply(STK.brush, c, rl, str, STK.sign, sg, acc);
    }
    if (!acc.size) return true; // 当たってはいるが、動かすものがなかった
    for (const [i, d] of acc) {
      const p = STK.m.v[i];
      p[0] += d[0]; p[1] += d[1]; p[2] += d[2];
      STK.touched.add(i);
    }
    STK.applied++;
    return true;
  }

  // 動いた頂点のまわりの法線と描画用の三角形だけを更新する
  function scRefresh() {
    const S0 = STK;
    if (!S0 || !S0.touched.size) return;
    const m = S0.m;
    const T = S0.t;
    const faces = new Set();
    for (const v of S0.touched) for (const fi of T.vf[v]) faces.add(fi);
    for (const fi of faces) S0.fn[fi] = faceNormal(m, fi);
    const verts = new Set();
    for (const fi of faces) for (const vi of m.f[fi]) verts.add(vi);
    for (const vi of verts) {
      const [o, s] = scVN(m, T, S0.fn, vi);
      S0.vo[vi] = o;
      S0.vs[vi] = s;
    }
    const pos = S0.pos.array;
    const nor = S0.nor.array;
    for (const fi of faces) {
      let o = S0.fs[fi] * 9;
      for (const tr of triOf(m, m.f[fi])) {
        for (const vi of tr) {
          const p = m.v[vi];
          const sn = isSm(m, fi) && len3(S0.vs[vi]) > 0 ? S0.vs[vi] : S0.fn[fi];
          pos[o] = p[0]; pos[o + 1] = p[1]; pos[o + 2] = p[2];
          nor[o] = sn[0]; nor[o + 1] = sn[1]; nor[o + 2] = sn[2];
          o += 3;
        }
      }
    }
    S0.pos.needsUpdate = true;
    S0.nor.needsUpdate = true;
    S0.touched.clear();
    invalidate();
  }

  // ストローク開始(マウス・ペン・指のどれでも)。最初の1回分もここで描く。ブラシが当たらなければ false
  function sculptBegin(x, y, ev) {
    const T = global.THREE;
    const e = scMesh();
    if (!e || STK || !ready()) return false;
    e.mesh.updateMatrixWorld(true);
    const ws = wScale(e);
    const sc = (Math.abs(ws.x) + Math.abs(ws.y) + Math.abs(ws.z)) / 3 || 1;
    const cam = V.cam;
    const inv = new T.Matrix4().copy(e.mesh.matrixWorld).invert();
    const cp = cam.position.clone().applyMatrix4(inv);
    const cd = cam.getWorldDirection(new T.Vector3()).negate().transformDirection(inv); // 表面からカメラへ向かう向き(平行投影用)
    STK = { id: e.id, inv, sc, persp: !VW.ortho, camPos: [cp.x, cp.y, cp.z], camDir: [cd.x, cd.y, cd.z] };
    e.mesh.geometry.boundingSphere = null;
    const h0 = scRay(e, x, y);
    const brushEff = ev.shiftKey && SC.brush !== 'grab' ? 'smooth' : SC.brush;
    // 最初に何もないところを押したとき: ブラシがオブジェクトの上に入った時点から彫り始める(グラブと指は、最初に当たらなければ何もしない)
    if (!h0 && (brushEff === 'grab' || ev.pointerType === 'touch')) {
      STK = null;
      return false;
    }
    const base = e.em;
    const m = cloneEM(base);
    m._t = base._t; // 形のつながりは変わらないので、位相は使い回す
    e.em = m;
    e.dm = m;
    const t = topo(m);
    const F = m.f.length;
    let g = e.mesh.geometry;
    let nTri = 0;
    for (let i = 0; i < F; i++) nTri += m.f[i].length - 2;
    if (!g.attributes.position || g.attributes.position.count !== nTri * 3 || !e.fstart || e.fstart.length !== F) {
      rebuildGeo(e);
      g = e.mesh.geometry;
    }
    const fs = e.fstart; // 面ごとの、描画用の三角形の始まり(スロット順に並べていても合う)
    const fn = new Array(F);
    for (let i = 0; i < F; i++) fn[i] = faceNormal(m, i);
    const vo = new Array(m.v.length);
    const vs = new Array(m.v.length);
    for (let i = 0; i < m.v.length; i++) {
      const r2 = scVN(m, t, fn, i);
      vo[i] = r2[0];
      vs[i] = r2[1];
    }
    const pen = ev.pointerType === 'pen';
    const inv2 = !!SC.invert !== !!(ev.ctrlKey || ev.metaKey);
    Object.assign(STK, {
      base, m, t, fs, fn, vo, vs, pos: g.attributes.position, nor: g.attributes.normal,
      brush: brushEff,
      sign: inv2 ? -1 : 1, pen, applied: 0, touched: new Set(), lx: x, ly: y, grab: null,
    });
    const sm0 = e.x && e.x.smask && e.x.smask.length === m.v.length ? e.x.smask : null;
    Object.assign(STK, { mask: sm0 || STK.brush === 'mask' ? (sm0 ? sm0.slice() : new Array(m.v.length).fill(0)) : null, maskDirty: false, lay: new Map(), prevL: null, delta: null, fx: null, fy: null });
    const pr = pen ? ev.pressure || 0.5 : 1;
    if (STK.brush === 'grab') {
      const pp = Math.max(0.05, pr);
      const rpx = SC.radius * (SC.pressSize && pen ? pp : 1);
      const rl = (rpx * wpp(h0.w)) / sc;
      const sets = [];
      const done = [];
      for (const sg of scSigns()) {
        const c = [h0.l[0] * sg[0], h0.l[1] * sg[1], h0.l[2] * sg[2]];
        if (done.some((d) => Math.hypot(d[0] - c[0], d[1] - c[1], d[2] - c[2]) < rl * 0.02)) continue;
        done.push(c);
        const gt = scGather(c, rl, scCam(sg));
        sets.push({ sg, idx: gt.idx, w: gt.w, p0: gt.idx.map((i) => m.v[i].slice()) });
      }
      const fwd = cam.getWorldDirection(new T.Vector3());
      STK.grab = { sets, startL: h0.l, plane: new T.Plane().setFromNormalAndCoplanarPoint(fwd, h0.w) };
    } else scDab(e, x, y, pr);
    scRefresh();
    updateUI();
    return true;
  }

  function sculptMove(x, y, ev) {
    const S0 = STK;
    if (!S0) return;
    const e = entry(S0.id);
    if (!e) return;
    redrawOverlay();
    const pr = S0.pen ? ev.pressure || 0.5 : 1;
    e.mesh.geometry.boundingSphere = null; // 形が動いたあとの当たり判定の範囲を作り直す
    if (S0.brush === 'grab') {
      const G = S0.grab;
      mouseRay(x, y);
      const T = global.THREE;
      const pt = V.ray.ray.intersectPlane(G.plane, new T.Vector3());
      if (!pt) return;
      const l = pt.applyMatrix4(S0.inv);
      const d = [l.x - G.startL[0], l.y - G.startL[1], l.z - G.startL[2]];
      for (const s of G.sets) {
        for (let k = 0; k < s.idx.length; k++) {
          const p = S0.m.v[s.idx[k]];
          const p0 = s.p0[k];
          const w = s.w[k];
          p[0] = p0[0] + d[0] * s.sg[0] * w;
          p[1] = p0[1] + d[1] * s.sg[1] * w;
          p[2] = p0[2] + d[2] * s.sg[2] * w;
          S0.touched.add(s.idx[k]);
        }
      }
      S0.applied = Math.max(S0.applied, 1);
      scRefresh();
      return;
    }
    if (SC.stab > 0) {
      // 手ブレ補正: 入力の位置をなめらかに追いかける
      const kf = 1 - SC.stab * 0.92;
      S0.fx = S0.fx == null ? x : S0.fx + (x - S0.fx) * kf;
      S0.fy = S0.fy == null ? y : S0.fy + (y - S0.fy) * kf;
      x = S0.fx;
      y = S0.fy;
    }
    const dx = x - S0.lx;
    const dy = y - S0.ly;
    const dist = Math.hypot(dx, dy);
    const sp = Math.max(2, SC.spacing * 2 * SC.radius * (SC.pressSize && S0.pen ? Math.max(0.05, pr) : 1));
    const want = Math.floor(dist / sp);
    if (want < 1) return;
    const n = Math.min(want, 8); // 1回の動きで描く数の上限(重い形でも固まらないように)
    const step = want > n ? dist / n : sp;
    for (let i = 1; i <= n; i++) scDab(e, S0.lx + (dx / dist) * step * i, S0.ly + (dy / dist) * step * i, pr);
    if (want > n) {
      S0.lx = x;
      S0.ly = y;
    } else {
      S0.lx += (dx / dist) * sp * n;
      S0.ly += (dy / dist) * sp * n;
    }
    scRefresh();
  }

  // ストローク終了。ok=false なら、このストロークを取り消して元に戻す
  function sculptEnd(ok) {
    const S0 = STK;
    if (!S0) return;
    STK = null;
    const e = entry(S0.id);
    if (!e) return;
    const g = e.mesh.geometry;
    g.boundingSphere = null;
    g.boundingBox = null;
    if (ok && S0.applied) {
      e.dm = e.em;
      if (S0.maskDirty) e.x = Object.assign({}, e.x, { smask: S0.mask });
      commit('スカルプト: ' + BRUSHES[S0.brush].label);
    } else if (ok) {
      e.em = S0.base; // 何も動かなかった
      e.dm = e.em;
    } else {
      e.em = S0.base;
      rebuildGeo(e);
    }
    updateUI();
    invalidate();
  }

  // 細分化: 面を細かく割って、ブラシで彫れる頂点を増やす。smooth=true は Catmull-Clark(形が少し丸くなる)、false は形を変えずに割る
  function sculptSubdivide(smooth) {
    const e = scMesh();
    if (!e || STK) return;
    let est = 0;
    for (const f of e.em.f) est += f.length; // 割ったあとの面の数(三角形・四角形・多角形とも、頂点の数だけ四角形/三角形ができる)
    if (est > MOD_FACE_LIMIT) return setStatusTemp(`面が多すぎるため細分化できません(割ると約 ${est} 面。上限 ${MOD_FACE_LIMIT})`);
    let m;
    if (smooth) m = ccOnce(e.em);
    else {
      const es = emptyES();
      e.em.f.forEach((_, i) => es.f.add(i));
      const r = opSubdivide(e.em, es, { n: 1 });
      if (r.err) return setStatusTemp(r.err);
      m = r.m;
    }
    if (!smooth) uvTransfer(e.em, m);
    extTopo(e, e.em, m);
    e.em = m;
    e.es = emptyES();
    rebuildGeo(e);
    updateUI();
    invalidate();
    commit('スカルプト: 細分化');
    setStatusTemp(`細分化しました(頂点 ${m.v.length}・面 ${m.f.length})`);
  }
  // マスクの操作: clear 解除 / invert 反転 / blur ぼかす / sharpen くっきり
  function sculptMaskOp(kind) {
    const e = scMesh();
    if (!e || STK) return false;
    const n = e.em.v.length;
    let mk = e.x && e.x.smask && e.x.smask.length === n ? e.x.smask.slice() : null;
    if (kind === 'clear') {
      if (!mk) return setStatusTemp('マスクはありません'), false;
      mk = null;
    } else if (kind === 'invert') {
      mk = (mk || new Array(n).fill(0)).map((v) => 1 - v);
    } else {
      if (!mk) return setStatusTemp('マスクはありません。マスクブラシで先にぬってください'), false;
      if (kind === 'blur') {
        const t = topo(e.em);
        const out = mk.slice();
        for (let i = 0; i < n; i++) {
          const es = t.ve[i];
          if (!es.length) continue;
          let sum = mk[i];
          for (const ed of es) sum += mk[ed.a === i ? ed.b : ed.a];
          out[i] = sum / (1 + es.length);
        }
        mk = out;
      } else mk = mk.map((v) => (v < 0.5 ? 2 * v * v : 1 - 2 * (1 - v) * (1 - v)));
    }
    e.x = Object.assign({}, e.x);
    if (mk) e.x.smask = mk;
    else delete e.x.smask;
    updateUI();
    invalidate();
    redrawOverlay();
    commit('スカルプト: マスク');
    return true;
  }
  // ボクセルリメッシュ: 形を格子に置き換えて、均一な四角形のメッシュにつくり直す
  function sculptRemesh() {
    const e = scMesh();
    if (!e || STK) return false;
    const diag = bboxDiag(e.em);
    if (!diag) return false;
    const size = Math.max(diag / clamp(SC.vox, 16, 200), 1e-4);
    const warn = [];
    let m;
    try {
      m = modRemesh(e.em, { size, smooth: true, mode: 'smooth' }, warn);
    } catch (err) {
      return setStatusTemp('リメッシュできません: ' + err.message), false;
    }
    if (m.f.length > MOD_FACE_LIMIT) return setStatusTemp(`面が多すぎます(${m.f.length}面。上限 ${MOD_FACE_LIMIT})。ボクセル数を減らしてください`), false;
    extTopo(e, e.em, m);
    e.em = m;
    e.es = emptyES();
    rebuildGeo(e);
    updateUI();
    invalidate();
    commit('スカルプト: ボクセルリメッシュ');
    setStatusTemp(`リメッシュしました(頂点 ${m.v.length}・面 ${m.f.length})${warn.length ? '。' + warn[0] : ''}`);
    return true;
  }
  // マスクの表示: マスクされた頂点を暗い点で重ね描きする
  function drawMaskDots(c) {
    const e = scMesh();
    if (!e) return;
    const mk = STK && STK.mask ? STK.mask : e.x && e.x.smask && e.x.smask.length === e.em.v.length ? e.x.smask : null;
    if (!mk) return;
    const T = global.THREE;
    e.mesh.updateMatrixWorld(true);
    const v = new T.Vector3();
    const mw = e.mesh.matrixWorld;
    const src = e.em.v;
    c.save();
    let cnt = 0;
    for (let i = 0; i < mk.length; i++) {
      const w = mk[i];
      if (w < 0.05) continue;
      if (++cnt > 30000) break;
      v.set(src[i][0], src[i][1], src[i][2]).applyMatrix4(mw);
      const sp = toScreen(v);
      if (sp.behind) continue;
      c.fillStyle = `rgba(24,16,16,${(0.25 + 0.6 * w).toFixed(2)})`;
      c.beginPath();
      c.arc(sp.x, sp.y, 3.2, 0, 6.2832);
      c.fill();
    }
    c.restore();
  }
  // 全面をスムーズ/フラットシェードにする(彫るときの見やすさ)
  function sculptShade(smooth) {
    const e = scMesh();
    if (!e || STK) return;
    const val = smooth ? 1 : 0;
    if (e.em.sm.every((v) => (v & 1) === val)) return;
    const base = e.em;
    const m = cloneEM(base);
    m._t = base._t;
    m.sm = m.sm.map((v) => (v & ~1) | val);
    e.em = m;
    rebuildGeo(e);
    updateUI();
    invalidate();
    commit('スカルプト: ' + (smooth ? 'スムーズシェード' : 'フラットシェード'));
  }

  // 設定(半径・強さなど)の変更。範囲に収めて反映する
  function setSculpt(o) {
    if (!o) return SC;
    if (o.brush && BRUSHES[o.brush]) SC.brush = o.brush;
    if (Number.isFinite(+o.radius)) SC.radius = clamp(Math.round(+o.radius), 8, 300);
    if (Number.isFinite(+o.strength)) SC.strength = clamp(+o.strength, 0.01, 1);
    if (Number.isFinite(+o.spacing)) SC.spacing = clamp(+o.spacing, 0.05, 1);
    if (o.falloff && FALLOFFS[o.falloff]) SC.falloff = o.falloff;
    if (Number.isFinite(+o.stab)) SC.stab = clamp(+o.stab, 0, 1);
    if (Number.isFinite(+o.vox)) SC.vox = clamp(Math.round(+o.vox), 16, 200);
    for (const k of ['invert', 'front', 'pressStr', 'pressSize', 'finger']) if (k in o) SC[k] = !!o[k];
    if (Array.isArray(o.sym)) SC.sym = [!!o.sym[0], !!o.sym[1], !!o.sym[2]];
    updateUI();
    redrawOverlay();
    return SC;
  }

  // 画面内のブラシ設定パネル(ビューポートの左下)
  const spBtn = (a, label, tip) => `<button type="button" class="te-spk" data-sp="${a}" aria-pressed="false" title="${esc(tip)}">${esc(label)}</button>`;
  function spHtml() {
    const rng = (k, label, min, max, step) =>
      `<label class="te-spr"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" data-sp="${k}" aria-label="${label}"><output data-o="${k}"></output></label>`;
    return `<div class="te-rph"><b>スカルプト</b><button type="button" data-sp="fold" aria-label="パネルをたたむ・ひらく" title="たたむ・ひらく">▾</button></div>
    <div class="te-spb">
      <div class="te-spg">${BRUSH_ORDER.map((k) => `<button type="button" class="te-spk" data-brush="${k}" aria-pressed="false" title="${esc(BRUSHES[k].tip)}">${esc(BRUSHES[k].label)}</button>`).join('')}</div>
      ${rng('radius', '半径(px)', 8, 300, 1)}${rng('strength', '強さ', 0.01, 1, 0.01)}${rng('spacing', '間隔(%)', 5, 100, 1)}${rng('stab', '手ブレ補正', 0, 100, 1)}
      <label class="te-spr"><span>減衰</span><select data-sp="falloff" aria-label="減衰">${Object.keys(FALLOFFS).map((k) => `<option value="${k}">${esc(FALLOFFS[k][0])}</option>`).join('')}</select></label>
      <div class="te-spt">
        ${spBtn('invert', '反転(−)', '効果を逆にします(PCはCtrlを押しながら描いても反転)')}
        ${spBtn('front', '前面のみ', 'オンの間は、カメラ側を向いている面だけに効かせます(裏側に突き抜けません)')}
      </div>
      <div class="te-spt">
        ${spBtn('sym0', '対称 X', 'ローカルのX軸を境に、左右対称に描きます(原点を通る面)')}
        ${spBtn('sym1', '対称 Y', 'ローカルのY軸を境に、上下対称に描きます')}
        ${spBtn('sym2', '対称 Z', 'ローカルのZ軸を境に、前後対称に描きます')}
      </div>
      <div class="te-spt">
        ${spBtn('pressStr', '筆圧→強さ', 'ペンの筆圧で強さを変えます(マウス・指では無効)')}
        ${spBtn('pressSize', '筆圧→サイズ', 'ペンの筆圧で半径を変えます(マウス・指では無効)')}
        ${spBtn('finger', '指で描く', 'オンの間は、指1本のドラッグで彫ります(視点は指2本・右上のナビボタン。ペンは常に彫れます)')}
      </div>
      <div class="te-spt">
        ${spBtn('sub', '細分化(丸める)', 'Catmull-Clark で細分化します。頂点が増えて細かく彫れますが、形は少し丸くなります')}
        ${spBtn('subk', '細分化(形を保つ)', '形を変えずに、面を4分割します。細かく彫りたいときに')}
        ${spBtn('shs', 'スムーズシェード', '全面をなめらかな陰影にします')}
        ${spBtn('shf', 'フラットシェード', '全面を面ごとの陰影にします')}
      </div>
      <div class="te-spt">
        ${spBtn('maskclr', 'マスク解除', 'すべてのマスクを消します')}
        ${spBtn('maskinv', 'マスク反転', 'マスクした部分としていない部分を入れ替えます')}
        ${spBtn('maskblur', 'マスクぼかす', 'マスクの境目をなめらかにします')}
        ${spBtn('masksharp', 'マスクくっきり', 'マスクの境目をはっきりさせます')}
      </div>
      <div class="te-spt">
        ${rng('vox', 'ボクセル数(長辺)', 16, 200, 1)}
        ${spBtn('remesh', 'ボクセルリメッシュ', '形を格子に置き換えて、均一なメッシュにつくり直します(閉じた形向き。UVは失われます)')}
      </div>
      <p class="te-empty" data-spi></p>
    </div>`;
  }
  function renderSP() {
    const sp = q('.te-scp');
    if (!sp) return;
    sp.hidden = !SCULPT;
    if (!SCULPT) {
      sp.dataset.built = '';
      return;
    }
    if (!sp.dataset.built) {
      sp.dataset.built = '1';
      sp.innerHTML = spHtml();
    }
    const act = document.activeElement;
    const setv = (k, v) => {
      const el = sp.querySelector(`[data-sp="${k}"]`);
      if (el && el !== act) el.value = v;
      const o = sp.querySelector(`[data-o="${k}"]`);
      if (o) o.textContent = k === 'strength' ? fmt(v) : k === 'spacing' ? Math.round(v * 100) + '%' : String(v);
    };
    setv('radius', SC.radius);
    setv('strength', SC.strength);
    setv('spacing', SC.spacing * 100);
    setv('stab', Math.round(SC.stab * 100));
    setv('vox', SC.vox);
    const sp2 = sp.querySelector('[data-o="spacing"]');
    if (sp2) sp2.textContent = Math.round(SC.spacing * 100) + '%';
    const sel = sp.querySelector('[data-sp="falloff"]');
    if (sel && sel !== act) sel.value = SC.falloff;
    for (const b of sp.querySelectorAll('[data-brush]')) b.setAttribute('aria-pressed', String(SC.brush === b.dataset.brush));
    const on = { invert: SC.invert, front: SC.front, sym0: SC.sym[0], sym1: SC.sym[1], sym2: SC.sym[2], pressStr: SC.pressStr, pressSize: SC.pressSize, finger: SC.finger };
    for (const k of Object.keys(on)) {
      const b = sp.querySelector(`[data-sp="${k}"]`);
      if (b) b.setAttribute('aria-pressed', String(!!on[k]));
    }
    const body = sp.querySelector('.te-spb');
    body.hidden = SC.fold;
    sp.querySelector('[data-sp="fold"]').textContent = SC.fold ? '▸' : '▾';
    const e = scMesh();
    const info = sp.querySelector('[data-spi]');
    if (e && info) info.textContent = `頂点 ${e.em.v.length}  面 ${e.em.f.length}。スカルプト中は、モディファイアを通さない元のメッシュを彫ります。`;
  }
  function wireSP() {
    const sp = q('.te-scp');
    sp.addEventListener('pointerdown', (e) => e.stopPropagation());
    sp.addEventListener('keydown', (e) => e.stopPropagation());
    sp.addEventListener('input', (e) => {
      const k = e.target.dataset && e.target.dataset.sp;
      if (!k || e.target.type !== 'range') return;
      const v = parseFloat(e.target.value);
      if (k === 'radius') setSculpt({ radius: v });
      else if (k === 'strength') setSculpt({ strength: v });
      else if (k === 'spacing') setSculpt({ spacing: v / 100 });
      else if (k === 'stab') setSculpt({ stab: v / 100 });
      else if (k === 'vox') setSculpt({ vox: v });
    });
    sp.addEventListener('change', (e) => {
      if (e.target.dataset && e.target.dataset.sp === 'falloff') setSculpt({ falloff: e.target.value });
    });
    sp.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.brush) return setSculpt({ brush: b.dataset.brush });
      const k = b.dataset.sp;
      if (k === 'fold') {
        SC.fold = !SC.fold;
        return renderSP();
      }
      if (k === 'sub') return sculptSubdivide(true);
      if (k === 'subk') return sculptSubdivide(false);
      if (k === 'shs') return sculptShade(true);
      if (k === 'shf') return sculptShade(false);
      if (k === 'maskclr') return sculptMaskOp('clear');
      if (k === 'maskinv') return sculptMaskOp('invert');
      if (k === 'maskblur') return sculptMaskOp('blur');
      if (k === 'masksharp') return sculptMaskOp('sharpen');
      if (k === 'remesh') return sculptRemesh();
      if (k && k.startsWith('sym')) {
        const s = SC.sym.slice();
        s[+k[3]] = !s[+k[3]];
        return setSculpt({ sym: s });
      }
      if (k in SC) setSculpt({ [k]: !SC[k] });
    });
  }

  // 筆先の円(画面のpx)。マウス・ペンのとき、ブラシの大きさを見せる
  function drawBrushRing(c) {
    if (!Number.isFinite(V.mx) || !Number.isFinite(V.my)) return;
    const r = SC.radius;
    c.save();
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(0,0,0,0.45)';
    c.beginPath();
    c.arc(V.mx, V.my, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 1.5;
    c.strokeStyle = SC.invert ? '#ffb74d' : '#ffffff';
    c.beginPath();
    c.arc(V.mx, V.my, r, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 1;
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.beginPath();
    c.arc(V.mx, V.my, Math.max(2, r * (0.5 + 0.5 * SC.strength)) * 0.4, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  // 3Dを描き直さずに、上の重ね描き(筆先の円など)だけ描き直す
  function redrawOverlay() {
    if (V.ctx && V.r && S.open && !V.raf) drawOverlay();
  }

  // スカルプト中のキー。使ったら true を返す(オブジェクト単位のキーは、押してもなにも起きないようにここで止める)
  function sculptKey(e, c, ctrl) {
    const sh = e.shiftKey;
    if (c === 'BracketLeft' || c === 'BracketRight') {
      setSculpt({ radius: SC.radius + (c === 'BracketRight' ? 1 : -1) * (sh ? 20 : 5) });
      return true;
    }
    const dg = /^Digit([1-8])$/.exec(c);
    if (dg && !ctrl && !e.altKey && !sh) {
      setSculpt({ brush: BRUSH_ORDER[+dg[1] - 1] });
      return true;
    }
    if (sh && !ctrl && !e.altKey && (c === 'KeyX' || c === 'KeyY' || c === 'KeyZ')) {
      const s = SC.sym.slice();
      const i = 'XYZ'.indexOf(c[3]);
      s[i] = !s[i];
      setSculpt({ sym: s });
      return true;
    }
    const objKey =
      (!ctrl && !e.altKey && ['KeyG', 'KeyR', 'KeyS', 'KeyA', 'KeyH', 'KeyX', 'Delete'].includes(c)) ||
      (sh && (c === 'KeyA' || c === 'KeyD' || c === 'KeyH')) ||
      (e.altKey && (c === 'KeyA' || c === 'KeyH')) ||
      (ctrl && c === 'KeyI');
    if (objKey) {
      editBlocked();
      return true;
    }
    return false;
  }

  /* ============================ 5h. マテリアル・UV の操作と画面 ============================ */
  const aslot = (e) => (e.aslot = clamp(e.aslot | 0, 0, Math.max(0, e.slots.length - 1)));
  const slotMat = (e, i) => MAT.map.get(e.slots[i]) || null;
  const activeMat = (e) => (e ? slotMat(e, aslot(e)) : null);

  // ---- マテリアルの操作(どれも1回分の履歴になる。noCommit=true は、スライダーを動かしている最中など、履歴にしないとき) ----
  function matSet(id, patch, label, noCommit) {
    const m = MAT.map.get(id);
    if (!m) return false;
    for (const k of Object.keys(patch)) {
      const v = patch[k];
      if (k === 'tex') {
        for (const t of Object.keys(v)) m.tex[t] = v[t] != null && IMG.map.has(+v[t]) ? +v[t] : null;
      } else if (k === 'tile' || k === 'off') m[k] = [0, 1].map((i) => (Number.isFinite(+v[i]) ? clamp(+v[i], -1000, 1000) : m[k][i]));
      else if (k === 'name') {
        const nm = String(v).trim().slice(0, 60);
        if (nm && nm !== m.name) {
          m.name = '';
          m.name = uniqueMatName(nm);
        }
      } else if (k === 'color' || k === 'emit') {
        if (/^#[0-9a-f]{6}$/i.test(v)) m[k] = v.toLowerCase();
      } else if (k === 'blend') {
        if (BLENDS.some((b) => b[0] === v)) m.blend = v;
      } else if (k === 'side') m.side = v === 'front' ? 'front' : 'double';
      else if (['metal', 'rough', 'opacity'].includes(k)) m[k] = clamp(+v || 0, 0, 1);
      else if (k === 'emitStr') m.emitStr = clamp(+v || 0, 0, 100);
      else if (k === 'normalStr') m.normalStr = clamp(+v || 0, 0, 10);
      else if (k === 'rot') m.rot = clamp(+v || 0, -360, 360);
    }
    matTouched(id);
    if (!noCommit) matCommit(label || 'マテリアル: ' + m.name);
    return true;
  }
  // 新しいマテリアルを作って、アクティブなスロットに入れる(スロットがなければ作る)
  function matNewFor(e, name, patch) {
    if (!e) return null;
    const m = addMaterial(name || 'マテリアル', patch);
    if (!m) {
      setStatusTemp(`マテリアルは ${MAT_LIMIT} 個までです`);
      return null;
    }
    if (!e.slots.length) e.slots.push(null);
    e.slots[aslot(e)] = m.id;
    applyMaterials(e);
    rebuildGeo(e);
    matCommit('マテリアル追加: ' + m.name);
    return m;
  }
  function slotSetMat(e, i, matId) {
    if (!e || i < 0 || i >= e.slots.length) return false;
    const id = matId == null ? null : MAT.map.has(+matId) ? +matId : null;
    if (e.slots[i] === id) return true;
    e.slots[i] = id;
    applyMaterials(e);
    matCommit('マテリアル割り当て');
    return true;
  }
  function slotAdd(e) {
    if (!e || e.slots.length >= 32) return setStatusTemp('スロットは32個までです'), false;
    e.slots.push(null);
    e.aslot = e.slots.length - 1;
    applyMaterials(e);
    rebuildGeo(e);
    matCommit('スロット追加');
    return true;
  }
  // スロットを消す。そのスロットの面は1つ前のスロットへ、後ろのスロットの面は番号を1つ詰める
  function slotRemove(e, i) {
    if (!e || i < 0 || i >= e.slots.length) return false;
    const base = e.em;
    const m = cloneEM(base);
    m._t = base._t;
    m.sm = m.sm.map((v) => {
      const s = (v & (HID - 1)) >> 1;
      return withSlot(v, s === i ? Math.max(0, i - 1) : s > i ? s - 1 : s);
    });
    e.em = m;
    e.slots.splice(i, 1);
    e.aslot = Math.max(0, i - 1);
    applyMaterials(e);
    if (EDIT && EDIT.id === e.id) refreshEdit(e);
    else rebuildGeo(e);
    matCommit('スロット削除');
    return true;
  }
  function matDelete(id) {
    const m = MAT.map.get(id);
    if (!m) return false;
    MAT.list = MAT.list.filter((x) => x.id !== id);
    MAT.map.delete(id);
    for (const e of O.list) if (e.slots.includes(id)) {
      e.slots = e.slots.map((s) => (s === id ? null : s));
      applyMaterials(e);
    }
    matCommit('マテリアル削除: ' + m.name);
    return true;
  }
  // 編集モードで選んだ面を、アクティブなスロットに割り当てる / そのスロットの面を選ぶ
  function slotAssignFaces(E) {
    if (!EDIT || !E || EDIT.id !== E.id) return setStatusTemp('面への割り当ては、編集モードで面を選んで行います'), false;
    if (!E.slots.length) return setStatusTemp('マテリアルスロットがありません。先に「スロット追加」を押してください'), false;
    if (!E.es.f.size) return setStatusTemp('割り当てる面を選んでください(面モード 3 が分かりやすいです)'), false;
    const base = E.em;
    const m = cloneEM(base);
    m._t = base._t;
    for (const fi of E.es.f) m.sm[fi] = withSlot(m.sm[fi], aslot(E));
    E.em = m;
    refreshEdit(E);
    commit('面にマテリアルを割り当て');
    return true;
  }
  function slotSelectFaces(E, add) {
    if (!EDIT || !E || EDIT.id !== E.id) return false;
    const s = aslot(E);
    const fs = E.es.f.size && add ? [...E.es.f] : [];
    E.em.f.forEach((_, fi) => {
      if (Math.min(slotOf(E.em, fi), Math.max(0, E.slots.length - 1)) === s) fs.push(fi);
    });
    setES(E, selFromFaces(E.em, fs));
    return true;
  }

  // ---- 画像 ----
  function imgAdd(kind) {
    const im = addProcImage(kind);
    if (!im) {
      setStatusTemp(`画像は ${IMG_LIMIT} 枚までです`);
      return null;
    }
    updateUI();
    return im;
  }
  async function imgLoad(file) {
    try {
      const im = await loadImageFile(file);
      updateUI();
      setStatusTemp(`画像を読み込みました: ${im.name}(${im.w}×${im.h})`);
      return im;
    } catch (err) {
      setStatusTemp(err.message);
      return null;
    }
  }
  function imgDelete(id) {
    if (!IMG.map.has(id)) return false;
    IMG.list = IMG.list.filter((x) => x.id !== id);
    IMG.map.delete(id);
    for (const m of MAT.list) for (const k of Object.keys(m.tex)) if (m.tex[k] === id) m.tex[k] = null;
    for (const e of O.list) applyMaterials(e);
    matCommit('画像を削除');
    return true;
  }

  // ---- UV の操作 ----
  const uvTarget = () => editEntry() || activeEntry();
  function uvCommit(E, uv, seam, label) {
    const base = E.em;
    const m = cloneEM(base);
    m._t = base._t;
    m.uv = uv;
    if (seam !== undefined) m.seam = seam;
    E.em = m;
    if (EDIT && EDIT.id === E.id) refreshEdit(E);
    else rebuildGeo(E);
    commit(label);
    invalidate();
    uvInvalidate();
  }
  const UV_METHODS = {
    smart: 'スマートUV投影',
    cube: '立方体投影',
    cylinder: '円柱投影',
    sphere: '球投影',
    view: 'ビューから投影',
    unwrap: 'シームで展開',
    reset: '初期のUVに戻す',
  };
  // UVの展開・投影。編集モードで面を選んでいればその面だけ、なければ全体
  function uvRun(method, opts) {
    const E = uvTarget();
    if (!ready() || !E) return setStatusTemp('UVを作るオブジェクトを選んでください'), null;
    if (SCULPT) return editBlocked(), null;
    if (!UV_METHODS[method]) return null;
    const faces = EDIT && EDIT.id === E.id && E.es.f.size ? new Set(E.es.f) : null;
    const m = E.em;
    let uv, note = '';
    try {
      if (method === 'smart') uv = uvSmart(m, faces, opts && opts.angle);
      else if (method === 'cube') uv = uvCube(m, faces);
      else if (method === 'cylinder') uv = uvCylinder(m, faces);
      else if (method === 'sphere') uv = uvSphere(m, faces);
      else if (method === 'view') {
        const T = global.THREE;
        V.cam.updateMatrixWorld();
        const qi = wQuat(E).clone().invert();
        const r = new T.Vector3().setFromMatrixColumn(V.cam.matrixWorld, 0).applyQuaternion(qi);
        const u = new T.Vector3().setFromMatrixColumn(V.cam.matrixWorld, 1).applyQuaternion(qi);
        uv = uvView(m, faces, [r.x, r.y, r.z], [u.x, u.y, u.z]);
      } else if (method === 'unwrap') {
        const r = uvUnwrapFull(m, faces, m.seam);
        uv = r.uv;
        if (r.fallback) note = `(シームで切り開けない ${r.fallback} 面は、スマートUV投影で代わりにしました。閉じた形はシームが必要です)`;
      } else if (method === 'reset') {
        const full = uvDefault(m, KINDS[E.kind] && KINDS[E.kind].gen ? E.kind : 'cube');
        uv = faces ? m.f.map((_, i) => (faces.has(i) ? full[i] : (m.uv && m.uv[i]) || full[i])) : full;
      }
    } catch (err) {
      return setStatusTemp('UVを作れませんでした: ' + err.message), null;
    }
    uvCommit(E, uv, undefined, 'UV: ' + UV_METHODS[method]);
    setStatusTemp(`UV: ${UV_METHODS[method]}${faces ? '(選択した面)' : ''}${note}`);
    return uv;
  }
  function seamSet(on) {
    const E = editEntry();
    if (!E) return setStatusTemp('シームは、編集モードで辺を選んで付けます'), false;
    const keys = [...E.es.e].filter((k) => topo(E.em).edges.has(k));
    if (!keys.length) return setStatusTemp('シームを付ける辺を選んでください(辺モード 2 が分かりやすいです)'), false;
    const s = new Set(E.em.seam || []);
    for (const k of keys) on ? s.add(k) : s.delete(k);
    const base = E.em;
    const m = cloneEM(base);
    m._t = base._t;
    m.seam = s;
    E.em = m;
    refreshEdit(E);
    commit(on ? 'シームをマーク' : 'シームをクリア');
    uvInvalidate();
    return true;
  }
  function seamClearAll() {
    const E = uvTarget();
    if (!E || !E.em.seam || !E.em.seam.size) return false;
    const base = E.em;
    const m = cloneEM(base);
    m._t = base._t;
    m.seam = null;
    E.em = m;
    if (EDIT && EDIT.id === E.id) refreshEdit(E);
    commit('シームをすべてクリア');
    return true;
  }
  const uvItems = () => {
    const E = uvTarget();
    const ok = ready() && !!E && !SCULPT;
    const ed = !!EDIT && !!E && EDIT.id === E.id;
    return [
      { label: 'シームで展開', act: () => uvRun('unwrap'), disabled: !ok },
      { label: 'スマートUV投影', act: () => uvRun('smart'), disabled: !ok },
      { label: '立方体投影', act: () => uvRun('cube'), disabled: !ok },
      { label: '円柱投影', act: () => uvRun('cylinder'), disabled: !ok },
      { label: '球投影', act: () => uvRun('sphere'), disabled: !ok },
      { label: 'ビューから投影', act: () => uvRun('view'), disabled: !ok },
      { label: '初期のUVに戻す', act: () => uvRun('reset'), disabled: !ok },
      { sep: 1 },
      { label: 'シームをマーク(選んだ辺)', act: () => seamSet(true), disabled: !ed },
      { label: 'シームをクリア(選んだ辺)', act: () => seamSet(false), disabled: !ed },
      { label: 'シームをすべてクリア', act: seamClearAll, disabled: !ok },
      { sep: 1 },
      { label: UVE.ws === 'uv' ? 'レイアウトへ戻る' : 'UV編集ワークスペースへ', act: () => setWorkspace(UVE.ws === 'uv' ? 'layout' : 'uv'), disabled: !ready() },
    ];
  };
  const matItems = () => {
    const E = activeEntry();
    const ok = ready() && !!E && !SCULPT;
    const ed = !!EDIT && !!E && EDIT.id === E.id;
    return [
      { label: '新しいマテリアル(アクティブなスロット)', act: () => matNewFor(activeEntry()), disabled: !ok },
      { label: 'スロット追加', act: () => slotAdd(activeEntry()), disabled: !ok },
      { label: 'スロット削除(アクティブ)', act: () => slotRemove(activeEntry(), aslot(activeEntry())), disabled: !ok || !E.slots.length },
      { sep: 1 },
      { label: '選んだ面に割り当て', act: () => slotAssignFaces(editEntry()), disabled: !ed },
      { label: 'このスロットの面を選択', act: () => slotSelectFaces(editEntry(), false), disabled: !ed },
      { sep: 1 },
      ...PROC_KEYS().map((k) => ({ label: '画像を追加: ' + PROC_IMAGES[k], act: () => imgAdd(k) })),
    ];
  };
  const PROC_KEYS = () => Object.keys(PROC_IMAGES);

  /* ---- プロパティ: マテリアル欄 ---- */
  const fcolor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#b4b4b4');
  function matsSig(a) {
    const m = activeMat(a);
    return JSON.stringify([a.id, a.slots, aslot(a), !!EDIT, !!SCULPT, MAT.list.map((x) => [x.id, x.name]), IMG.list.map((x) => [x.id, x.name]), m ? [m.id, m.blend, m.tex.normal != null, m.tex.base != null] : 0, xImgSourcesSig()]);
  }
  function renderMats(a) {
    const box = q('[data-f="matsec"]');
    if (!box) return;
    const sig = matsSig(a);
    if (box._sig !== sig) {
      box._sig = sig;
      const m = activeMat(a);
      const ed = !!EDIT && EDIT.id === a.id;
      const opt = (v, label, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(label)}</option>`;
      const slots = a.slots.length
        ? a.slots.map((id, i) => {
            const mm = MAT.map.get(id);
            return `<button type="button" class="te-slot" data-mc="slot" data-i="${i}" aria-pressed="${i === aslot(a)}" title="スロット ${i + 1}"><span class="te-sw" style="background:${mm ? fcolor(mm.color) : '#b4b4b4'}"></span>${esc(mm ? mm.name : '(空)')}</button>`;
          }).join('')
        : '<p class="te-empty">マテリアルなし(標準のグレーで表示)。「スロット追加」か「新規」で作ります。</p>';
      const imgSel = (k) => `<select data-mc="tex" data-k="${k}" aria-label="${k}の画像">${opt('', 'なし', m.tex[k] == null)}${IMG.list.map((im) => opt(im.id, im.name, m.tex[k] === im.id)).join('')}</select>`;
      const num = (k, label, step, min, max) => `<div class="te-f1"><span>${label}</span><input type="number" step="${step}" min="${min}" max="${max}" data-mc="num" data-k="${k}" data-ap="mat:${m.id}/${k}" aria-label="${label}"></div>`;
      const rng = (k, label) => `<div class="te-f1"><span>${label}</span><input type="range" min="0" max="1" step="0.01" data-mc="rng" data-k="${k}" data-ap="mat:${m.id}/${k}" aria-label="${label}"></div>`;
      const sel = m ? `
        <div class="te-f1"><span>名前</span><input type="text" data-mc="name" maxlength="60" aria-label="マテリアルの名前"></div>
        <div class="te-f1"><span>ベースカラー</span><input type="color" data-mc="color" data-k="color" data-ap="mat:${m.id}/color" aria-label="ベースカラー"></div>
        ${rng('rough', '粗さ')}${rng('metal', 'メタリック')}
        <div class="te-f1"><span>発光の色</span><input type="color" data-mc="color" data-k="emit" data-ap="mat:${m.id}/emit" aria-label="発光の色"></div>
        ${num('emitStr', '発光の強さ', 0.1, 0, 100)}
        <div class="te-f1"><span>ブレンド</span><select data-mc="blend" aria-label="ブレンド">${BLENDS.map((b) => opt(b[0], b[1], m.blend === b[0])).join('')}</select></div>
        ${m.blend === 'blend' ? rng('opacity', '不透明度') : ''}
        <label class="te-nr"><input type="checkbox" data-mc="side"> 裏面を表示しない(片面表示)</label>
        <div class="te-sh" style="margin-top:8px">テクスチャ</div>
        ${TEX_KEYS.map(([k, label]) => `<div class="te-f1"><span>${label}</span>${imgSel(k)}</div>`).join('')}
        ${m.tex.normal != null ? num('normalStr', 'ノーマルの強さ', 0.1, 0, 10) : ''}
        <div class="te-btnrow">
          <button type="button" class="te-spk" data-mc="imgload" title="PNG・JPEG・WebPなどの画像を読み込みます">画像を読み込む</button>
          <select data-mc="imgproc" aria-label="手続き画像を追加"><option value="">手続き画像を追加…</option>${PROC_KEYS().map((k) => opt(k, PROC_IMAGES[k], false)).join('')}</select>
          <input type="file" accept="image/*" data-mc="file" hidden>
          ${xImgSourceButtons()}
        </div>
        <div class="te-sh" style="margin-top:8px">テクスチャの配置</div>
        <div class="te-fr"><span>タイル</span><input type="number" step="any" data-mc="tile" data-i="0" data-ap="mat:${m.id}/tile.0" aria-label="タイル U"><input type="number" step="any" data-mc="tile" data-i="1" data-ap="mat:${m.id}/tile.1" aria-label="タイル V"><span></span></div>
        <div class="te-fr"><span>ずらし</span><input type="number" step="any" data-mc="off" data-i="0" data-ap="mat:${m.id}/off.0" aria-label="ずらし U"><input type="number" step="any" data-mc="off" data-i="1" data-ap="mat:${m.id}/off.1" aria-label="ずらし V"><span></span></div>
        ${num('rot', '回転(°)', 1, -360, 360)}
        <button type="button" class="te-spk" data-mc="matdel" style="margin-top:6px" title="このマテリアルを削除します(使っているスロットは空になります)">このマテリアルを削除</button>` : '';
      box.innerHTML = `<div class="te-sh">マテリアル</div>
        <div class="te-slots">${slots}</div>
        <div class="te-btnrow">
          <button type="button" class="te-spk" data-mc="sladd" title="マテリアルスロットを増やします(1つのオブジェクトに、複数のマテリアルを使えます)">スロット追加</button>
          <button type="button" class="te-spk" data-mc="slrm" ${a.slots.length ? '' : 'disabled'} title="アクティブなスロットを消します">スロット削除</button>
        </div>
        <div class="te-btnrow" ${ed ? '' : 'hidden'}>
          <button type="button" class="te-spk" data-mc="asg" title="編集モードで選んだ面に、アクティブなスロットを割り当てます">割り当て</button>
          <button type="button" class="te-spk" data-mc="sel" title="アクティブなスロットの面を選びます">選択</button>
        </div>
        ${a.slots.length ? `<div class="te-f1"><span>マテリアル</span><select data-mc="pick" aria-label="アクティブなスロットのマテリアル">${opt('', '(なし)', !m)}${MAT.list.map((x) => opt(x.id, x.name, m && m.id === x.id)).join('')}<option value="new">＋ 新規マテリアル</option></select></div>` : '<div class="te-btnrow"><button type="button" class="te-spk" data-mc="new">＋ 新規マテリアル</button></div>'}
        ${sel}`;
    }
    syncMatVals(a);
    if (box._apSig !== box._sig) {
      box._apSig = box._sig;
      xPropsRendered('mat');
    }
  }
  function syncMatVals(a) {
    const box = q('[data-f="matsec"]');
    const m = activeMat(a);
    if (!box || !m) return;
    const act = document.activeElement;
    const set = (el, v) => {
      if (el && el !== act && el.value !== String(v)) el.value = v;
    };
    set(box.querySelector('[data-mc="name"]'), m.name);
    for (const el of box.querySelectorAll('[data-mc="color"]')) set(el, fcolor(m[el.dataset.k]));
    for (const el of box.querySelectorAll('[data-mc="rng"],[data-mc="num"]')) set(el, fmt(m[el.dataset.k]));
    for (const el of box.querySelectorAll('[data-mc="tile"]')) set(el, fmt(m.tile[+el.dataset.i]));
    for (const el of box.querySelectorAll('[data-mc="off"]')) set(el, fmt(m.off[+el.dataset.i]));
    const sd = box.querySelector('[data-mc="side"]');
    if (sd) sd.checked = m.side === 'front';
  }
  function wireMats() {
    const box = q('[data-f="matsec"]');
    if (!box || box._wired) return;
    box._wired = true;
    const cur = () => activeEntry();
    const live = (el) => {
      const a = cur(), m = activeMat(a);
      if (!a || !m || !el.dataset.mc) return null;
      const k = el.dataset.k;
      switch (el.dataset.mc) {
        case 'color': return [{ [k]: el.value }, false];
        case 'rng': return [{ [k]: parseFloat(el.value) }, false];
        case 'num': return [{ [k]: parseFloat(el.value) }, true];
        case 'name': return [{ name: el.value }, true];
        case 'blend': return [{ blend: el.value }, true];
        case 'side': return [{ side: el.checked ? 'front' : 'double' }, true];
        case 'tex': return [{ tex: { [k]: el.value === '' ? null : +el.value } }, true];
        case 'tile': case 'off': {
          const v = m[el.dataset.mc].slice();
          v[+el.dataset.i] = parseFloat(el.value);
          return [{ [el.dataset.mc]: v }, true];
        }
        default: return null;
      }
    };
    // スライダー・色は、動かしている間は画面だけ更新し(input)、手を離したときに履歴にする(change)
    box.addEventListener('input', (ev) => {
      const el = ev.target;
      if (el.dataset.mc !== 'rng' && el.dataset.mc !== 'color') return;
      const r = live(el);
      if (r) matSet(activeMat(cur()).id, r[0], null, true);
    });
    box.addEventListener('change', (ev) => {
      const el = ev.target;
      const a = cur();
      if (!a) return;
      const kind = el.dataset.mc;
      if (kind === 'pick') {
        if (el.value === 'new') {
          matNewFor(a);
        } else slotSetMat(a, aslot(a), el.value === '' ? null : +el.value);
        return;
      }
      if (kind === 'imgproc') {
        if (!el.value) return;
        const im = imgAdd(el.value);
        el.value = '';
        const m = activeMat(a);
        if (im && m && m.tex.base == null) matSet(m.id, { tex: { base: im.id } }, 'テクスチャ: ' + im.name);
        return;
      }
      if (kind === 'file') {
        const f = el.files && el.files[0];
        el.value = '';
        if (!f) return;
        imgLoad(f).then((im) => {
          const m = activeMat(cur());
          if (im && m && m.tex.base == null) matSet(m.id, { tex: { base: im.id } }, 'テクスチャ: ' + im.name);
        });
        return;
      }
      const r = live(el);
      const m = activeMat(a);
      if (r && m) matSet(m.id, r[0], 'マテリアル: ' + m.name);
    });
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      const a = cur();
      if (!b || b.disabled || !a) return;
      const k = b.dataset.mc;
      if (k === 'slot') {
        a.aslot = +b.dataset.i;
        updateUI();
      } else if (k === 'sladd') slotAdd(a);
      else if (k === 'slrm') slotRemove(a, aslot(a));
      else if (k === 'asg') slotAssignFaces(a);
      else if (k === 'sel') slotSelectFaces(a, ev.shiftKey);
      else if (k === 'new') matNewFor(a);
      else if (k === 'matdel') {
        const m = activeMat(a);
        if (m) matDelete(m.id);
      } else if (k === 'imgload') box.querySelector('[data-mc="file"]').click();
      else if (k === 'imgsrc') xImgSourcePick(b.dataset.src, a);
    });
  }

  /* ============================ 5i. UVエディター(ワークスペース「UV編集」) ============================ */
  // 左にUV、右に3Dビューポート。UV はアクティブなオブジェクトの元のメッシュ(編集モード)。
  // 編集モードで面を選んでいると、その面のUVだけを表示する(「選択面のみ」)。選んだ角(UVの頂点)を、移動・回転・拡大縮小できる。
  const UVE = { ws: 'layout', tool: 'select', mode: 'v', only: true, snap: false, img: 'auto', view: { u: 0.5, v: 0.5, z: 300 }, sel: new Set(), uid: 0, drag: null, W: 0, H: 0, dpr: 1, raf: 0, hover: null, num: { du: 0, dv: 0, rot: 0, sc: 100 } };
  const UK = 4096; // 角の鍵 = 面の番号 * UK + 角の番号
  const uvToS = (u, v) => [UVE.W / 2 + (u - UVE.view.u) * UVE.view.z, UVE.H / 2 - (v - UVE.view.v) * UVE.view.z];
  const uvFromS = (x, y) => [UVE.view.u + (x - UVE.W / 2) / UVE.view.z, UVE.view.v - (y - UVE.H / 2) / UVE.view.z];
  function uvFaces(E) {
    const m = E.em;
    if (!hasUV(m)) return [];
    const out = [];
    const only = UVE.only && EDIT && EDIT.id === E.id && E.es.f.size;
    const add = (fi) => {
      if (m.uv[fi]) out.push(fi);
    };
    if (only) for (const fi of E.es.f) add(fi);
    else m.f.forEach((_, fi) => add(fi));
    return out;
  }
  // UVの頂点(同じ頂点・同じUV位置の角)ごとに、角の鍵を集める
  function uvVerts(E, faces) {
    const m = E.em;
    const map = new Map();
    for (const fi of faces) m.f[fi].forEach((vi, ci) => {
      const p = m.uv[fi][ci];
      const k = vi + '@' + Math.round(p[0] * 1e4) + ',' + Math.round(p[1] * 1e4);
      if (!map.has(k)) map.set(k, { keys: [], p: p });
      map.get(k).keys.push(fi * UK + ci);
    });
    return [...map.values()];
  }
  // 島(UVでつながった面のまとまり): 同じ頂点・同じUV位置を共有する面どうし
  function uvIslandsOf(E, faces) {
    const m = E.em;
    const par = new Map(faces.map((f) => [f, f]));
    const find = (x) => {
      while (par.get(x) !== x) {
        par.set(x, par.get(par.get(x)));
        x = par.get(x);
      }
      return x;
    };
    const at = new Map();
    for (const fi of faces) m.f[fi].forEach((vi, ci) => {
      const p = m.uv[fi][ci];
      const k = vi + '@' + Math.round(p[0] * 1e4) + ',' + Math.round(p[1] * 1e4);
      if (at.has(k)) par.set(find(fi), find(at.get(k)));
      else at.set(k, fi);
    });
    const g = new Map();
    for (const fi of faces) {
      const r = find(fi);
      if (!g.has(r)) g.set(r, []);
      g.get(r).push(fi);
    }
    return [...g.values()];
  }
  function uvSyncSel(E) {
    if (UVE.uid !== E.em.uid) {
      // メッシュが作り直されたら、角の番号が変わるので選択を捨てる(UVを動かしただけのときは uid を引き継ぐ)
      UVE.sel = new Set();
      UVE.uid = E.em.uid;
    }
  }
  function uvSelCorners(E) {
    const m = E.em;
    const pts = [];
    for (const k of UVE.sel) {
      const fi = Math.floor(k / UK), ci = k % UK;
      if (m.uv && m.uv[fi] && m.uv[fi][ci]) pts.push(m.uv[fi][ci]);
    }
    return pts;
  }
  const uvPivot = (E) => {
    const p = uvSelCorners(E);
    if (!p.length) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const q2 of p) {
      x0 = Math.min(x0, q2[0]); x1 = Math.max(x1, q2[0]);
      y0 = Math.min(y0, q2[1]); y1 = Math.max(y1, q2[1]);
    }
    return [(x0 + x1) / 2, (y0 + y1) / 2];
  };
  function uvBgImage(E) {
    if (UVE.img === 'none') return null;
    if (UVE.img !== 'auto') return IMG.map.get(+UVE.img) || null;
    const m = activeMat(E);
    return m && m.tex.base != null ? IMG.map.get(m.tex.base) || null : null;
  }
  function uvInvalidate() {
    if (UVE.raf || UVE.ws !== 'uv' || !S.open) return;
    UVE.raf = requestAnimationFrame(() => {
      UVE.raf = 0;
      uvDraw();
    });
  }
  function uvDraw() {
    const cv = q('.te-uvcv');
    if (!cv || UVE.ws !== 'uv' || !UVE.W) return;
    const c = cv.getContext('2d');
    c.setTransform(UVE.dpr, 0, 0, UVE.dpr, 0, 0);
    c.clearRect(0, 0, UVE.W, UVE.H);
    c.fillStyle = '#262626';
    c.fillRect(0, 0, UVE.W, UVE.H);
    const E = uvTarget();
    const msg = q('.te-uvmsg');
    const [x0, y0] = uvToS(0, 1), [x1, y1] = uvToS(1, 0);
    // 背景: 画像があれば画像、なければ薄い市松
    const im = E ? uvBgImage(E) : null;
    if (im) {
      c.save();
      c.globalAlpha = 0.9;
      c.drawImage(im.el, x0, y0, x1 - x0, y1 - y0);
      c.restore();
    } else {
      c.fillStyle = '#343434';
      c.fillRect(x0, y0, x1 - x0, y1 - y0);
      const n = 8, sw = (x1 - x0) / n;
      c.fillStyle = '#3b3b3b';
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if ((i + j) % 2) c.fillRect(x0 + i * sw, y0 + j * sw, sw, sw);
    }
    c.strokeStyle = '#8a8a8a';
    c.lineWidth = 1;
    c.strokeRect(x0, y0, x1 - x0, y1 - y0);
    if (!E) {
      msg.textContent = 'オブジェクトを選ぶと、UVが表示されます';
      msg.hidden = false;
      return;
    }
    uvSyncSel(E);
    const m = E.em;
    const faces = uvFaces(E);
    const ed = !!EDIT && EDIT.id === E.id;
    msg.hidden = true;
    if (!hasUV(m) || !faces.length) {
      msg.textContent = !hasUV(m) ? 'このオブジェクトにはUVがありません。メニュー「UV」から展開してください' : '表示する面がありません';
      msg.hidden = false;
    } else if (!ed) {
      msg.textContent = '編集モード(Tab)に入ると、UVを編集できます';
      msg.hidden = false;
    }
    if (!faces.length) return;
    const selFace = new Set();
    for (const k of UVE.sel) selFace.add(Math.floor(k / UK));
    // 辺
    const path = new Path2D();
    const fill = new Path2D();
    const small = faces.length > 60000;
    for (const fi of faces) {
      const U = m.uv[fi];
      const p0 = uvToS(U[0][0], U[0][1]);
      path.moveTo(p0[0], p0[1]);
      if (UVE.mode === 'f' && selFace.has(fi)) fill.moveTo(p0[0], p0[1]);
      for (let i = 1; i < U.length; i++) {
        const p = uvToS(U[i][0], U[i][1]);
        path.lineTo(p[0], p[1]);
        if (UVE.mode === 'f' && selFace.has(fi)) fill.lineTo(p[0], p[1]);
      }
      path.closePath();
      if (UVE.mode === 'f' && selFace.has(fi)) fill.closePath();
    }
    if (UVE.mode === 'f') {
      c.fillStyle = 'rgba(255,166,49,0.35)';
      c.fill(fill);
    }
    c.strokeStyle = small ? '#9a9a9a' : '#bdbdbd';
    c.lineWidth = 1;
    c.stroke(path);
    // 頂点(頂点モードのときだけ。面が多いと見えにくいので省略)
    if (UVE.mode === 'v' && faces.length <= 20000) {
      const sel = UVE.sel;
      c.fillStyle = '#e8e8e8';
      const pts = [], spts = [];
      for (const fi of faces) m.uv[fi].forEach((p, ci) => (sel.has(fi * UK + ci) ? spts : pts).push(p));
      const r = isCoarse() ? 4 : 3;
      for (const p of pts) {
        const s = uvToS(p[0], p[1]);
        c.fillRect(s[0] - r / 2, s[1] - r / 2, r, r);
      }
      c.fillStyle = '#ffa631';
      for (const p of spts) {
        const s = uvToS(p[0], p[1]);
        c.fillRect(s[0] - r, s[1] - r, r * 2, r * 2);
      }
    } else if (UVE.mode === 'f') {
      c.fillStyle = '#ffa631';
      for (const fi of selFace) if (m.uv[fi]) for (const p of m.uv[fi]) {
        const s = uvToS(p[0], p[1]);
        c.fillRect(s[0] - 2, s[1] - 2, 4, 4);
      }
    }
    // 選択の中心とボックス選択
    const pv = uvPivot(E);
    if (pv && ed) {
      const s = uvToS(pv[0], pv[1]);
      c.strokeStyle = '#fff';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(s[0], s[1], 6, 0, Math.PI * 2);
      c.moveTo(s[0] - 10, s[1]);
      c.lineTo(s[0] + 10, s[1]);
      c.moveTo(s[0], s[1] - 10);
      c.lineTo(s[0], s[1] + 10);
      c.stroke();
    }
    if (UVE.drag && UVE.drag.kind === 'box') {
      const d = UVE.drag;
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.strokeStyle = '#fff';
      c.setLineDash([5, 4]);
      c.fillRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      c.strokeRect(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.abs(d.x1 - d.x0), Math.abs(d.y1 - d.y0));
      c.setLineDash([]);
    }
  }
  function uvFit() {
    const E = uvTarget();
    let x0 = 0, y0 = 0, x1 = 1, y1 = 1;
    if (E && hasUV(E.em)) {
      x0 = y0 = Infinity;
      x1 = y1 = -Infinity;
      for (const fi of uvFaces(E)) for (const p of E.em.uv[fi]) {
        x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
        y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
      }
      if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
      x0 = Math.min(x0, 0); y0 = Math.min(y0, 0); x1 = Math.max(x1, 1); y1 = Math.max(y1, 1);
    }
    const w = Math.max(x1 - x0, 1e-3), h = Math.max(y1 - y0, 1e-3);
    UVE.view.z = Math.max(8, Math.min(UVE.W / w, UVE.H / h) * 0.9);
    UVE.view.u = (x0 + x1) / 2;
    UVE.view.v = (y0 + y1) / 2;
    uvInvalidate();
  }
  function uvResize() {
    const c = q('.te-uvc');
    const cv = q('.te-uvcv');
    if (!c || !cv || UVE.ws !== 'uv') return;
    const w = c.clientWidth, h = c.clientHeight;
    if (w < 2 || h < 2) return;
    const first = !UVE.W;
    UVE.W = w;
    UVE.H = h;
    UVE.dpr = Math.min(global.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * UVE.dpr);
    cv.height = Math.round(h * UVE.dpr);
    if (first) uvFit();
    uvInvalidate();
  }

  // ---- 選択 ----
  function uvPickVert(E, x, y, tol) {
    const faces = uvFaces(E);
    let best = null, bd = tol * tol;
    for (const vtx of uvVerts(E, faces)) {
      const s = uvToS(vtx.p[0], vtx.p[1]);
      const d = (s[0] - x) ** 2 + (s[1] - y) ** 2;
      if (d <= bd) {
        bd = d;
        best = vtx;
      }
    }
    return best ? best.keys : null;
  }
  const inPoly2 = (px, py, P) => {
    let ins = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      if (P[i][1] > py !== P[j][1] > py && px < ((P[j][0] - P[i][0]) * (py - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) ins = !ins;
    }
    return ins;
  };
  function uvPickFace(E, x, y) {
    const [u, v] = uvFromS(x, y);
    let hit = -1;
    for (const fi of uvFaces(E)) if (inPoly2(u, v, E.em.uv[fi])) hit = fi;
    return hit >= 0 ? E.em.uv[hit].map((_, ci) => hit * UK + ci) : null;
  }
  function uvSelectAt(E, x, y, extend, tol) {
    const keys = UVE.mode === 'v' ? uvPickVert(E, x, y, tol) : uvPickFace(E, x, y);
    if (!extend) UVE.sel = new Set();
    if (keys) {
      const had = keys.every((k) => UVE.sel.has(k));
      for (const k of keys) extend && had ? UVE.sel.delete(k) : UVE.sel.add(k);
    }
    uvInvalidate();
  }
  function uvSelectBox(E, ax, ay, bx, by, extend) {
    const x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), y0 = Math.min(ay, by), y1 = Math.max(ay, by);
    if (!extend) UVE.sel = new Set();
    const inside = (p) => {
      const s = uvToS(p[0], p[1]);
      return s[0] >= x0 && s[0] <= x1 && s[1] >= y0 && s[1] <= y1;
    };
    const m = E.em;
    for (const fi of uvFaces(E)) {
      if (UVE.mode === 'v') m.uv[fi].forEach((p, ci) => inside(p) && UVE.sel.add(fi * UK + ci));
      else {
        const c = m.uv[fi].reduce((s, p) => [s[0] + p[0] / m.uv[fi].length, s[1] + p[1] / m.uv[fi].length], [0, 0]);
        if (inside(c)) m.uv[fi].forEach((_, ci) => UVE.sel.add(fi * UK + ci));
      }
    }
    uvInvalidate();
  }
  function uvSelectAll(on) {
    const E = uvTarget();
    if (!E) return;
    UVE.sel = new Set();
    if (on) for (const fi of uvFaces(E)) E.em.uv[fi].forEach((_, ci) => UVE.sel.add(fi * UK + ci));
    uvInvalidate();
  }
  function uvSelectLinked() {
    const E = uvTarget();
    if (!E || !UVE.sel.size) return setStatusTemp('つなげて選ぶ元になる頂点・面を、先に選んでください');
    const faces = uvFaces(E);
    const isl = uvIslandsOf(E, faces);
    const selF = new Set([...UVE.sel].map((k) => Math.floor(k / UK)));
    for (const g of isl) if (g.some((f) => selF.has(f))) for (const fi of g) E.em.uv[fi].forEach((_, ci) => UVE.sel.add(fi * UK + ci));
    uvInvalidate();
  }

  // ---- UVの変形(選んだ角)。mesh は uv を複製して書き換える。履歴は終わったときに1回 ----
  function uvBegin(E) {
    const base = E.em;
    const m = cloneEM(base);
    m._t = base._t;
    uvOwn(m);
    m.uv = m.uv.map((f) => f); // uvOwn で複製済み
    E.em = m;
    UVE.uid = m.uid; // 選択は引き継ぐ
    return { base, m };
  }
  // 画面に出す3Dのuv属性を、変えた面だけ書き換える
  function uvWriteAttr(E, faces) {
    const m = E.em;
    const g = E.mesh.geometry;
    const at = g.attributes.uv;
    if (!at || !E.fstart || E.fstart.length !== m.f.length || (E.dm !== m && E.dm.f.length !== m.f.length)) return rebuildGeo(E);
    const a = at.array;
    for (const fi of faces) {
      let o = E.fstart[fi] * 6;
      const f = m.f[fi];
      for (const tr of triOf(m, f)) for (const vi of tr) {
        const q2 = m.uv[fi][f.indexOf(vi)];
        a[o++] = q2[0];
        a[o++] = q2[1];
      }
    }
    at.needsUpdate = true;
  }
  const uvSnap = (v, st) => (UVE.snap ? Math.round(v / st) * st : v);
  function uvApplyXf(E, m, orig, fn) {
    const faces = new Set();
    for (const [k, p] of orig) {
      const fi = Math.floor(k / UK), ci = k % UK;
      const r = fn(p);
      m.uv[fi][ci][0] = r[0];
      m.uv[fi][ci][1] = r[1];
      faces.add(fi);
    }
    uvWriteAttr(E, faces);
    invalidate();
    uvInvalidate();
  }
  function uvOrig(E) {
    const orig = new Map();
    for (const k of UVE.sel) {
      const fi = Math.floor(k / UK), ci = k % UK;
      if (E.em.uv[fi] && E.em.uv[fi][ci]) orig.set(k, E.em.uv[fi][ci].slice());
    }
    return orig;
  }
  const uvXfFn = (tool, pv, a, b, du, dv) => {
    if (tool === 'move') return (p) => [p[0] + a, p[1] + b];
    if (tool === 'rotate') {
      const cs = Math.cos(a), sn = Math.sin(a);
      return (p) => [pv[0] + (p[0] - pv[0]) * cs - (p[1] - pv[1]) * sn, pv[1] + (p[0] - pv[0]) * sn + (p[1] - pv[1]) * cs];
    }
    return (p) => [pv[0] + (p[0] - pv[0]) * a, pv[1] + (p[1] - pv[1]) * (b == null ? a : b)];
  };
  // 数値・ボタンでの変形(1回の履歴)。kind: move | rotate | scale | flipU | flipV | rot90
  function uvTransformSel(kind, a, b) {
    const E = uvTarget();
    if (!E || !(EDIT && EDIT.id === E.id) || !hasUV(E.em)) return setStatusTemp('UVの編集は、編集モードで行います'), false;
    uvSyncSel(E);
    if (!UVE.sel.size) return setStatusTemp('動かすUVの頂点・面を選んでください'), false;
    const pv = uvPivot(E);
    const { base, m } = uvBegin(E);
    const orig = uvOrig(E);
    let fn;
    if (kind === 'flipU') fn = (p) => [2 * pv[0] - p[0], p[1]];
    else if (kind === 'flipV') fn = (p) => [p[0], 2 * pv[1] - p[1]];
    else if (kind === 'rot90') fn = uvXfFn('rotate', pv, Math.PI / 2);
    else fn = uvXfFn(kind, pv, a, b);
    uvApplyXf(E, m, orig, fn);
    commit('UV: ' + ({ move: '移動', rotate: '回転', scale: '拡大縮小', flipU: 'U反転', flipV: 'V反転', rot90: '90°回転' }[kind] || '変形'));
    void base;
    return true;
  }
  function uvPack() {
    const E = uvTarget();
    if (!E || !(EDIT && EDIT.id === E.id) || !hasUV(E.em)) return setStatusTemp('UVの編集は、編集モードで行います'), false;
    const faces = uvFaces(E);
    if (!faces.length) return false;
    const isl = uvIslandsOf(E, faces).map((g) => ({ faces: g, c: g.map((fi) => E.em.uv[fi].map((p) => p.slice())) }));
    packIslands(isl);
    const uv = uvDeep(E.em.uv);
    for (const it of isl) it.faces.forEach((fi, k) => (uv[fi] = it.c[k]));
    uvCommit(E, uv, undefined, 'UV: パック');
    uvFit();
    return true;
  }

  // ---- ポインター操作 ----
  const uvPt = (ev) => {
    const r = q('.te-uvcv').getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  function wireUV() {
    const cv = q('.te-uvcv');
    const pts = new Map();
    let pinch = null;
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [x, y] = uvPt(e);
      const [u, v] = uvFromS(x, y);
      UVE.view.z = clamp(UVE.view.z * Math.exp(-e.deltaY * 0.0015), 8, 20000);
      UVE.view.u = u - (x - UVE.W / 2) / UVE.view.z;
      UVE.view.v = v + (y - UVE.H / 2) / UVE.view.z;
      uvInvalidate();
    }, { passive: false });
    cv.addEventListener('pointerdown', (e) => {
      const [x, y] = uvPt(e);
      pts.set(e.pointerId, [x, y]);
      try {
        cv.setPointerCapture(e.pointerId);
      } catch (_) {
        /* 取り込めないポインター(合成イベントなど)は、そのまま続ける */
      }
      cv.focus();
      if (pts.size === 2) {
        // 2本指: 平行移動 + ピンチ。いまのドラッグ(変形)は取り消す
        if (UVE.drag && UVE.drag.kind === 'xf') uvEndDrag(false);
        UVE.drag = null;
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 };
        return;
      }
      if (pts.size > 2) return;
      if (e.button === 1 || e.button === 2) {
        UVE.drag = { kind: 'pan', id: e.pointerId, x, y };
        return;
      }
      const E = uvTarget();
      if (!E) return;
      uvSyncSel(E);
      const tol = editTol(e.pointerType);
      const ed = !!EDIT && EDIT.id === E.id && hasUV(E.em);
      const ext = e.shiftKey || e.ctrlKey || e.metaKey;
      if (UVE.tool === 'select' || !ed) {
        UVE.drag = { kind: 'box', id: e.pointerId, x0: x, y0: y, x1: x, y1: y, ext, moved: false };
        return;
      }
      // 変形ツール: 選択のないところ・選んでいないものを押したら、それを選んでから動かす
      if (UVE.sel.size === 0 || !ext) {
        const keys = UVE.mode === 'v' ? uvPickVert(E, x, y, tol) : uvPickFace(E, x, y);
        if (keys && !keys.every((k) => UVE.sel.has(k))) UVE.sel = new Set(keys);
      }
      if (!UVE.sel.size) return;
      const pv = uvPivot(E);
      const { base, m } = uvBegin(E);
      UVE.drag = { kind: 'xf', id: e.pointerId, tool: UVE.tool, x0: x, y0: y, start: uvFromS(x, y), pv, orig: uvOrig(E), base, m, E, did: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const [x, y] = uvPt(e);
      if (pts.has(e.pointerId)) pts.set(e.pointerId, [x, y]);
      if (pinch && pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
        UVE.view.u -= (cx - pinch.cx) / UVE.view.z;
        UVE.view.v += (cy - pinch.cy) / UVE.view.z;
        const [u, v] = uvFromS(cx, cy);
        UVE.view.z = clamp(UVE.view.z * (d / pinch.d), 8, 20000);
        UVE.view.u = u - (cx - UVE.W / 2) / UVE.view.z;
        UVE.view.v = v + (cy - UVE.H / 2) / UVE.view.z;
        pinch.d = d;
        pinch.cx = cx;
        pinch.cy = cy;
        uvInvalidate();
        return;
      }
      const d = UVE.drag;
      if (!d || d.id !== e.pointerId) return;
      if (d.kind === 'pan') {
        UVE.view.u -= (x - d.x) / UVE.view.z;
        UVE.view.v += (y - d.y) / UVE.view.z;
        d.x = x;
        d.y = y;
        uvInvalidate();
      } else if (d.kind === 'box') {
        d.x1 = x;
        d.y1 = y;
        if (Math.hypot(x - d.x0, y - d.y0) > 4) d.moved = true;
        uvInvalidate();
      } else if (d.kind === 'xf') {
        const cur = uvFromS(x, y);
        let fn;
        if (d.tool === 'move') {
          let du = cur[0] - d.start[0], dv = cur[1] - d.start[1];
          if (e.shiftKey) Math.abs(du) > Math.abs(dv) ? (dv = 0) : (du = 0); // Shift: 縦か横だけ
          fn = uvXfFn('move', d.pv, uvSnap(du, 1 / 32), uvSnap(dv, 1 / 32));
          d.label = '移動';
        } else if (d.tool === 'rotate') {
          let a = Math.atan2(cur[1] - d.pv[1], cur[0] - d.pv[0]) - Math.atan2(d.start[1] - d.pv[1], d.start[0] - d.pv[0]);
          if (UVE.snap) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
          fn = uvXfFn('rotate', d.pv, a);
          d.label = '回転';
        } else {
          const r0 = Math.hypot(d.start[0] - d.pv[0], d.start[1] - d.pv[1]) || 1e-6;
          let s = Math.hypot(cur[0] - d.pv[0], cur[1] - d.pv[1]) / r0;
          if (UVE.snap) s = Math.round(s / 0.05) * 0.05;
          fn = uvXfFn('scale', d.pv, Math.max(s, 1e-3));
          d.label = '拡大縮小';
        }
        d.did = true;
        uvApplyXf(d.E, d.m, d.orig, fn);
      }
    });
    const up = (e, cancel) => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      const d = UVE.drag;
      if (!d || d.id !== e.pointerId) return;
      if (d.kind === 'xf') return uvEndDrag(!cancel);
      UVE.drag = null;
      if (d.kind === 'box' && !cancel) {
        const E = uvTarget();
        if (!E) return;
        const tol = editTol(e.pointerType);
        if (d.moved) uvSelectBox(E, d.x0, d.y0, d.x1, d.y1, d.ext);
        else uvSelectAt(E, d.x0, d.y0, d.ext, tol);
      }
      uvInvalidate();
    };
    cv.addEventListener('pointerup', (e) => up(e, false));
    cv.addEventListener('pointercancel', (e) => up(e, true));
    cv.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const c = e.code;
      if (e.key === 'Escape' && UVE.drag && UVE.drag.kind === 'xf') return uvEndDrag(false), e.preventDefault();
      if (c === 'KeyA' && !e.altKey) return uvSelectAll(true), e.preventDefault();
      if (c === 'KeyA' && e.altKey) return uvSelectAll(false), e.preventDefault();
      if (c === 'KeyL') return uvSelectLinked(), e.preventDefault();
      if (c === 'KeyG') return setUVTool('move'), e.preventDefault();
      if (c === 'KeyR') return setUVTool('rotate'), e.preventDefault();
      if (c === 'KeyS') return setUVTool('scale'), e.preventDefault();
      if (c === 'KeyW' || c === 'KeyB') return setUVTool('select'), e.preventDefault();
      if (c === 'Digit1') return setUVMode('v'), e.preventDefault();
      if (c === 'Digit3') return setUVMode('f'), e.preventDefault();
      if (c === 'Home') return uvFit(), e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        if (c === 'KeyZ') return (e.shiftKey ? redo() : undo()), e.preventDefault();
        if (c === 'KeyY') return redo(), e.preventDefault();
      }
    });
  }
  function uvEndDrag(ok) {
    const d = UVE.drag;
    if (!d || d.kind !== 'xf') return;
    UVE.drag = null;
    const E = d.E;
    if (!ok || !d.did) {
      E.em = d.base;
      UVE.uid = E.em.uid;
      uvWriteAttr(E, new Set([...d.orig.keys()].map((k) => Math.floor(k / UK))));
    } else commit('UV: ' + d.label);
    invalidate();
    uvInvalidate();
    updateUI();
  }
  function setUVTool(t) {
    UVE.tool = t;
    updateUI();
    uvInvalidate();
  }
  function setUVMode(m) {
    UVE.mode = m;
    UVE.sel = new Set();
    updateUI();
    uvInvalidate();
  }

  // ---- ワークスペース ----
  function setWorkspace(ws) {
    if (!ready() || !wsOk(ws) || UVE.ws === ws) return;
    if (SCULPT) exitSculpt();
    const prevWs = UVE.ws;
    const pd = X.wsDefs.get(prevWs);
    if (pd && pd.leave) xtry('ワークスペース ' + prevWs, pd.leave, ws);
    UVE.ws = ws;
    root.dataset.ws = ws;
    if (ws === 'uv') {
      // UV編集では、アクティブなオブジェクトを編集モード・面選択にする
      if (!EDIT && activeEntry()) enterEdit();
      if (EDIT) setSMode('f');
      UVE.W = 0;
      requestAnimationFrame(() => {
        uvResize();
        resize();
      });
    } else {
      if (EDIT && (ws === 'layout' || prevWs === 'uv')) exitEdit();
      requestAnimationFrame(() => resize());
      const nd = X.wsDefs.get(ws);
      if (nd && nd.enter) xtry('ワークスペース ' + ws, nd.enter, prevWs);
    }
    updateUI();
  }
  const uvHtml = () => `
    <div class="te-uvt" role="toolbar" aria-label="UVエディターの道具">
      ${[['select', '選択', 'クリック・ドラッグ(ボックス)で選びます(W)'], ['move', '移動', '選んだUVをドラッグで動かします(G)。Shiftで縦横だけ'], ['rotate', '回転', 'ドラッグで、選択の中心まわりに回します(R)'], ['scale', '拡大縮小', 'ドラッグで、選択の中心から拡大縮小します(S)']]
        .map((t) => `<button type="button" class="te-spk" data-uv="tool" data-v="${t[0]}" aria-pressed="false" title="${t[2]}">${t[1]}</button>`).join('')}
      <span class="te-uvs"></span>
      <button type="button" class="te-spk" data-uv="mode" data-v="v" aria-pressed="true" title="UVの頂点を選ぶ(1)">頂点</button>
      <button type="button" class="te-spk" data-uv="mode" data-v="f" aria-pressed="false" title="UVの面を選ぶ(3)">面</button>
      <span class="te-uvs"></span>
      <button type="button" class="te-spk" data-uv="all" title="すべて選択(A)">全選択</button>
      <button type="button" class="te-spk" data-uv="none" title="選択を解除(Alt+A)">解除</button>
      <button type="button" class="te-spk" data-uv="linked" title="選んだものとつながった面をまとめて選ぶ(L)">つなげて選択</button>
    </div>
    <div class="te-uvt">
      <button type="button" class="te-spk" data-uv="flipU" title="選択を、中心を軸に左右反転">反転U</button>
      <button type="button" class="te-spk" data-uv="flipV" title="選択を、中心を軸に上下反転">反転V</button>
      <button type="button" class="te-spk" data-uv="rot90" title="選択を90°回転">90°回転</button>
      <button type="button" class="te-spk" data-uv="pack" title="表示している島を、0〜1 の中に重ならないように並べ直します">パック</button>
      <button type="button" class="te-spk" data-uv="unwrap" title="展開の方法を選びます(メニュー「UV」と同じ)">展開 ▾</button>
      <span class="te-uvs"></span>
      <button type="button" class="te-spk" data-uv="only" aria-pressed="true" title="編集モードで選んだ面のUVだけを表示します">選択面のみ</button>
      <button type="button" class="te-spk" data-uv="snap" aria-pressed="false" title="スナップ(移動 1/32・回転15°・拡大縮小0.05刻み)">スナップ</button>
      <button type="button" class="te-spk" data-uv="fit" title="全体表示(Home)">全体</button>
      <button type="button" class="te-spk" data-uv="numtoggle" aria-pressed="false" title="数値で移動・回転・拡大縮小する欄を出す・しまう">数値</button>
      <select class="te-uvsel" data-uv="img" aria-label="背景の画像"><option value="auto">背景: 自動</option><option value="none">背景: なし</option></select>
    </div>
    <div class="te-uvt te-uvn" aria-label="数値で変形" hidden>
      <label>移動 U<input type="number" step="any" data-uv="num" data-k="du" value="0"></label>
      <label>V<input type="number" step="any" data-uv="num" data-k="dv" value="0"></label>
      <button type="button" class="te-spk" data-uv="applymove" title="選択をこの量だけ動かします">動かす</button>
      <label>回転°<input type="number" step="any" data-uv="num" data-k="rot" value="0"></label>
      <button type="button" class="te-spk" data-uv="applyrot" title="選択の中心まわりに回します">回す</button>
      <label>拡大 %<input type="number" step="any" data-uv="num" data-k="sc" value="100"></label>
      <button type="button" class="te-spk" data-uv="applyscale" title="選択の中心から拡大縮小します(100で変化なし)">拡大縮小</button>
    </div>
    <div class="te-uvc"><canvas class="te-uvcv" tabindex="0" aria-label="UVの表示(クリックで操作)"></canvas><div class="te-uvmsg" role="status"></div></div>`;
  function syncUV() {
    const sec = q('.te-uv');
    if (!sec) return;
    for (const b of sec.querySelectorAll('[data-uv="tool"]')) b.setAttribute('aria-pressed', String(UVE.tool === b.dataset.v));
    for (const b of sec.querySelectorAll('[data-uv="mode"]')) b.setAttribute('aria-pressed', String(UVE.mode === b.dataset.v));
    const set = (k, v) => {
      const el = sec.querySelector(`[data-uv="${k}"]`);
      if (el) el.setAttribute('aria-pressed', String(v));
    };
    set('only', UVE.only);
    set('snap', UVE.snap);
    const sel = sec.querySelector('select[data-uv="img"]');
    if (sel) {
      const sig = IMG.list.map((i) => i.id + i.name).join('|');
      if (sel._sig !== sig) {
        sel._sig = sig;
        sel.innerHTML = '<option value="auto">背景: 自動(ベースカラー)</option><option value="none">背景: なし</option>' + IMG.list.map((im) => `<option value="${im.id}">背景: ${esc(im.name)}</option>`).join('');
      }
      if (document.activeElement !== sel) sel.value = UVE.img;
    }
    const ed = !!EDIT && !!uvTarget() && EDIT.id === uvTarget().id;
    for (const b of sec.querySelectorAll('button[data-uv]')) {
      const k = b.dataset.uv;
      if (['flipU', 'flipV', 'rot90', 'pack', 'applymove', 'applyrot', 'applyscale'].includes(k)) b.disabled = !ed;
    }
  }
  function wireUVPanel() {
    const sec = q('.te-uv');
    sec.addEventListener('keydown', (e) => e.stopPropagation());
    sec.addEventListener('change', (e) => {
      const el = e.target;
      if (el.dataset.uv === 'img') {
        UVE.img = el.value;
        uvInvalidate();
      } else if (el.dataset.uv === 'num') UVE.num[el.dataset.k] = parseFloat(el.value) || 0;
    });
    sec.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      const k = b.dataset.uv;
      if (k === 'tool') setUVTool(b.dataset.v);
      else if (k === 'mode') setUVMode(b.dataset.v);
      else if (k === 'all') uvSelectAll(true);
      else if (k === 'none') uvSelectAll(false);
      else if (k === 'linked') uvSelectLinked();
      else if (k === 'flipU' || k === 'flipV' || k === 'rot90') uvTransformSel(k);
      else if (k === 'pack') uvPack();
      else if (k === 'unwrap') {
        const r = b.getBoundingClientRect();
        openMenu(uvItems().slice(0, 7), r.left, r.bottom, '', b);
      } else if (k === 'only') {
        UVE.only = !UVE.only;
        updateUI();
        uvInvalidate();
      } else if (k === 'snap') {
        UVE.snap = !UVE.snap;
        updateUI();
      } else if (k === 'numtoggle') {
        const n = q('.te-uvn');
        n.hidden = !n.hidden;
        b.setAttribute('aria-pressed', String(!n.hidden));
        uvResize();
      } else if (k === 'fit') uvFit();
      else if (k === 'applymove') uvTransformSel('move', UVE.num.du, UVE.num.dv);
      else if (k === 'applyrot') uvTransformSel('rotate', deg2rad(UVE.num.rot));
      else if (k === 'applyscale') uvTransformSel('scale', Math.max(1e-3, UVE.num.sc / 100));
    });
    wireUV();
    if (global.ResizeObserver) new ResizeObserver(() => uvResize()).observe(q('.te-uvc'));
  }

  /* ============================ 6. ビューポート ============================ */
  function setStatus(text, opt) {
    const el = V.status;
    if (!text) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    el.classList.toggle('err', !!(opt && opt.err));
    el.innerHTML = `<div>${esc(text).replace(/\n/g, '<br>')}</div>`;
    if (opt && opt.retry) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = '再読み込み';
      b.onclick = () => initViewport();
      el.append(b);
    }
  }

  async function initViewport() {
    if (S.three === 'ready' || S.three === 'loading') return;
    S.three = 'loading';
    updateUI();
    setStatus('Three.js を読み込み中…');
    try {
      await loadThree();
    } catch (e) {
      S.three = 'missing';
      S.threeError = e.message;
      setStatus(e.message + '\n(3Dビューポートは Three.js が必要です。ほかのエディターには影響しません)', { err: true, retry: true });
      updateUI();
      return;
    }
    try {
      createRenderer();
      S.three = 'ready';
      setStatus('');
      xFlushScene();
      resize();
      if (H.idx < 0) commit('初期状態');
      updateUI();
      xFireReady();
    } catch (e) {
      S.three = 'nowebgl';
      S.threeError = e.message;
      setStatus('3D描画(WebGL)を始められませんでした: ' + e.message, { err: true, retry: true });
      updateUI();
    }
  }

  const sun0Vis = () => X.studio;
  function createRenderer() {
    const T = global.THREE;
    // stencil: 選択の輪郭を「そのオブジェクト自身の外側だけ」に描くために使う(内側に線が染み出さない)
    const glAttr = { antialias: true, stencil: true };
    const gl = V.canvas.getContext('webgl2', glAttr) || V.canvas.getContext('webgl', glAttr);
    if (!gl) throw Error('このブラウザ・端末では WebGL が使えません');
    const r = new T.WebGLRenderer({ canvas: V.canvas, context: gl, antialias: true, stencil: true });
    r.setClearColor(0x3d3d3d, 1);
    const scene = new T.Scene();
    V.camP = new T.PerspectiveCamera(CFG.fov, 1, 0.05, 2000);
    V.camO = new T.OrthographicCamera(-1, 1, 1, -1, -500, 2000);
    V.cam = V.camP;
    // 床のグリッド(Y-up)。X軸=赤・Z軸=青の線は Blender と同じ配色の目印
    const grid = new T.Group();
    grid.add(new T.GridHelper(20, 20, 0x6a6a6a, 0x4f4f4f));
    const axis = (a, b, color) => {
      const g = new T.BufferGeometry().setFromPoints([new T.Vector3(...a), new T.Vector3(...b)]);
      return new T.Line(g, new T.LineBasicMaterial({ color }));
    };
    grid.add(axis([-10, 0.001, 0], [10, 0.001, 0], 0xc0405a), axis([0, 0.001, -10], [0, 0.001, 10], 0x4a7fd0));
    grid.visible = S.grid;
    scene.add(grid);
    // 視点に付いて動く照明(ソリッド表示用)
    const hemi = new T.HemisphereLight(0xffffff, 0x4a4a4a, 0.85);
    scene.add(hemi);
    V.hemi = hemi;
    hemi.visible = sun0Vis();
    const sun = new T.DirectionalLight(0xffffff, 0.75);
    scene.add(sun, sun.target);
    V.r = r;
    V.scene = scene;
    V.grid = grid;
    V.sun = sun;
    sun.visible = sun0Vis();
    V.uRes = { value: new T.Vector2(1, 1) };
    V.ray = new T.Raycaster();
    V.canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      setStatus('3D描画が一時的に止まりました。しばらく待っても戻らない場合は、ページを再読み込みしてください', { err: true });
    });
    V.canvas.addEventListener('webglcontextrestored', () => {
      setStatus('');
      invalidate();
    });
    wireViewport();
    if (!V.ro && global.ResizeObserver) {
      V.ro = new ResizeObserver(() => resize());
      V.ro.observe(V.view);
    }
    applyCamera();
  }

  function resize() {
    if (!V.r || !S.open) return;
    const w = V.view.clientWidth,
      h = V.view.clientHeight;
    if (w < 2 || h < 2) return;
    V.w = w;
    V.h = h;
    V.dpr = Math.min(global.devicePixelRatio || 1, 2);
    V.r.setPixelRatio(V.dpr);
    V.r.setSize(w, h, false);
    V.ov.width = Math.round(w * V.dpr);
    V.ov.height = Math.round(h * V.dpr);
    V.uRes.value.set(w, h);
    applyCamera();
    invalidate();
  }

  // 必要なときだけ描き直す(動きがないのに毎フレーム描かない)
  // 他のオブジェクトを参照するモディファイア(ブーリアン・シュリンクラップ・ミラーの基準など)は、
  // 相手や自分が動いたら結果を作り直す(変形の最中は重いので、決定したあとに更新する)
  function depSig(e) {
    let sig = '';
    for (const md of e.mods || []) {
      const M = MODS[md.type];
      if (!md.on || !M) continue;
      for (const f of M.fields) {
        if (f.t !== 'obj' || md.p[f.k] === '' || md.p[f.k] == null) continue;
        const o = entry(+md.p[f.k]);
        if (!o) continue;
        e.mesh.updateMatrixWorld();
        o.mesh.updateMatrixWorld();
        sig += o.id + ':' + o.em.uid + ':' + (o.dm ? o.dm.uid : 0) + ':' + o.mesh.matrixWorld.elements.join(',') + '|' + e.mesh.matrixWorld.elements.join(',') + ';';
      }
    }
    return sig;
  }
  function refreshDeps() {
    if (SES) return;
    for (const e of O.list) {
      if (!e.mods || !e.mods.length || (EDIT && EDIT.id === e.id) || (SCULPT && SCULPT.id === e.id)) continue;
      const sig = depSig(e);
      if (sig !== (e._dep || '')) {
        rebuildGeo(e);
        invalidate();
      }
    }
  }
  function invalidate() {
    if (V.raf || !V.r || !S.open) return;
    V.raf = requestAnimationFrame(() => {
      V.raf = 0;
      if (!S.open || !V.r) return;
      refreshDeps();
      updateThud();
      xFrame();
      xRender();
      xAfterRender();
      drawOverlay();
    });
  }

  /* ---- カメラ ---- */
  const wrapPi = (a) => {
    a = (a + Math.PI) % (2 * Math.PI);
    if (a < 0) a += 2 * Math.PI;
    return a - Math.PI;
  };
  function applyCamera() {
    if (!V.camP) return;
    const T = global.THREE;
    const cp = Math.cos(VW.pitch);
    const off = new T.Vector3(cp * Math.sin(VW.yaw), Math.sin(VW.pitch), cp * Math.cos(VW.yaw)).multiplyScalar(VW.dist);
    const t = new T.Vector3(...VW.t);
    const asp = V.w / V.h || 1;
    V.camP.aspect = asp;
    V.camP.updateProjectionMatrix();
    const half = VW.dist * Math.tan((CFG.fov * Math.PI) / 360);
    V.camO.left = -half * asp;
    V.camO.right = half * asp;
    V.camO.top = half;
    V.camO.bottom = -half;
    V.camO.updateProjectionMatrix();
    const cam = VW.ortho ? V.camO : V.camP;
    V.cam = cam;
    cam.position.copy(t).add(off);
    cam.up.set(0, 1, 0);
    cam.lookAt(t);
    cam.updateMatrixWorld(true);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    if (X.camOv) {
      V.cam = X.camOv;
      X.camOv.updateMatrixWorld(true);
      X.camOv.matrixWorldInverse.copy(X.camOv.matrixWorld).invert();
    }
    V.sun.position.copy(cam.position);
    V.sun.target.position.copy(t);
    V.sun.target.updateMatrixWorld();
    updateHud();
  }
  const targetV = () => new (global.THREE.Vector3)(...VW.t);
  const wppAt = (dist) => (2 * dist * Math.tan((CFG.fov * Math.PI) / 360)) / V.h;
  // その点での「1pxが何mか」(ギズモの大きさ・平行移動に使う)
  function wpp(p) {
    if (VW.ortho) return wppAt(VW.dist);
    const d = -p.clone().applyMatrix4(V.cam.matrixWorldInverse).z;
    return wppAt(Math.max(d, 0.01));
  }
  function toScreen(p) {
    const v = p.clone().applyMatrix4(V.cam.matrixWorldInverse);
    const behind = !VW.ortho && v.z > -0.01;
    const n = p.clone().project(V.cam);
    return { x: ((n.x + 1) / 2) * V.w, y: ((1 - n.y) / 2) * V.h, behind };
  }
  function dirToCam(p) {
    const T = global.THREE;
    if (VW.ortho) return V.cam.getWorldDirection(new T.Vector3()).negate();
    return V.cam.position.clone().sub(p).normalize();
  }
  function setView(yaw, pitch) {
    VW.yaw = yaw;
    VW.pitch = pitch;
    VW.ortho = true; // テンキーの視点は Blender と同じく平行投影にする(回転すると透視に戻る)
    VW.userOrtho = false;
    applyCamera();
    invalidate();
  }
  const VIEWS = {
    front: ['前面', 0, 0], back: ['背面', Math.PI, 0], right: ['右面', Math.PI / 2, 0],
    left: ['左面', -Math.PI / 2, 0], top: ['上面', 0, Math.PI / 2 - 0.0005], bottom: ['下面', 0, -Math.PI / 2 + 0.0005],
  };
  function viewName() {
    const tol = 0.004;
    const y = wrapPi(VW.yaw);
    let n = 'ユーザー';
    if (Math.abs(VW.pitch) > Math.PI / 2 - 0.01) n = VW.pitch > 0 ? '上面' : '下面';
    else if (Math.abs(VW.pitch) < tol) {
      if (Math.abs(y) < tol) n = '前面';
      else if (Math.abs(Math.abs(y) - Math.PI) < tol) n = '背面';
      else if (Math.abs(y - Math.PI / 2) < tol) n = '右面';
      else if (Math.abs(y + Math.PI / 2) < tol) n = '左面';
    }
    return n + (VW.ortho ? ' 平行投影' : ' 透視投影');
  }
  function toggleOrtho() {
    VW.ortho = !VW.ortho;
    VW.userOrtho = VW.ortho;
    applyCamera();
    updateUI();
    invalidate();
  }
  function orbitBy(dyaw, dpitch) {
    VW.yaw = wrapPi(VW.yaw + dyaw);
    VW.pitch = clamp(VW.pitch + dpitch, -Math.PI / 2 + 0.001, Math.PI / 2 - 0.001);
    if (VW.ortho && !VW.userOrtho) VW.ortho = false;
    applyCamera();
    invalidate();
  }
  function panBy(dx, dy) {
    const T = global.THREE;
    const x = new T.Vector3();
    const y = new T.Vector3();
    const z = new T.Vector3();
    V.cam.matrixWorld.extractBasis(x, y, z);
    const k = wppAt(VW.dist);
    VW.t[0] += (-x.x * dx + y.x * dy) * k;
    VW.t[1] += (-x.y * dx + y.y * dy) * k;
    VW.t[2] += (-x.z * dx + y.z * dy) * k;
    applyCamera();
    invalidate();
  }
  function zoomBy(f) {
    VW.dist = clamp(VW.dist * f, 0.05, 500);
    applyCamera();
    invalidate();
  }
  // 選択(なければ全体)がちょうど入る位置へ
  function frameObjects(onlySel) {
    if (EDIT && onlySel) return frameEdit();
    const T = global.THREE;
    const ents = onlySel ? selEntries() : O.list.filter((e) => isVis(e));
    if (!ents.length) {
      if (onlySel) return setStatusTemp('選択しているオブジェクトがありません');
      VW.t = [0, 0, 0];
      VW.dist = 11.7;
    } else {
      const box = new T.Box3();
      for (const e of ents) {
        e.mesh.updateMatrixWorld(true);
        if (!e.mesh.geometry.boundingBox) e.mesh.geometry.computeBoundingBox();
        if (e.em.v.length) box.union(e.mesh.geometry.boundingBox.clone().applyMatrix4(e.mesh.matrixWorld));
        else box.expandByPoint(wPos(e));
      }
      const c = box.getCenter(new T.Vector3());
      const rad = Math.max(box.getBoundingSphere(new T.Sphere()).radius, 0.25);
      VW.t = c.toArray();
      VW.dist = clamp((rad / Math.sin((CFG.fov * Math.PI) / 360)) * 1.1, 0.5, 500);
    }
    applyCamera();
    invalidate();
  }
  let tempTimer = 0;
  function setStatusTemp(text, ms) {
    V.info.hidden = false;
    V.info.textContent = text;
    clearTimeout(tempTimer);
    tempTimer = setTimeout(() => {
      if (!SES) V.info.hidden = true;
    }, ms || 2200);
  }
  function updateHud() {
    if (!V.hud) return;
    const a = activeEntry();
    V.hud.textContent = `${viewName()}  ・  オブジェクト ${O.list.length}  ・  選択 ${selEntries().length}${a ? '  ・  ' + a.name : ''}${SCULPT ? '  ・  スカルプト: ' + BRUSHES[SC.brush].label : ''}`;
  }

  /* ============================ 7. 変形セッション ============================ */
  // 移動(move)・回転(rotate)・拡大縮小(scale)。キー操作(G/R/S)とギズモのドラッグで同じ仕組みを使う。
  // 開始時の状態を覚えておき、マウス位置から毎回「開始時 + 変化量」を計算するので、取り消し(Esc)は開始時へ戻すだけ。
  let SES = null;
  const UNIT = (i) => new (global.THREE.Vector3)(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0);
  const idxOf = (mask) => {
    const r = [];
    mask.forEach((m, i) => {
      if (m) r.push(i);
    });
    return r;
  };
  const axisVec = (i) => UNIT(i).applyQuaternion(SES.fq);
  const numVal = () => {
    const n = parseFloat(SES.num);
    return Number.isFinite(n) ? n : null;
  };

  const PIVOT_LABEL = { median: '中央値', bbox: '境界ボックスの中心', cursor: '3Dカーソル', individual: '個別の原点', active: 'アクティブ' };
  const FRAME_LABEL = { global: 'グローバル', local: 'ローカル', normal: '法線', view: 'ビュー', parent: '親' };
  const SNAP_LABEL = { increment: '増分', vertex: '頂点', edge: '辺', edgecenter: '辺の中心', face: '面' };
  const meanOf = (pts) => {
    const p = new (global.THREE).Vector3();
    for (const q of pts) p.add(q);
    return p.multiplyScalar(1 / Math.max(1, pts.length));
  };
  // 点の集まりから、いまのピボットポイントの設定に応じた基準点を返す(個別の原点のときは、ギズモ用に中央値)
  function pivotFromPts(pts, active) {
    const T = global.THREE;
    if (S.pivot === 'cursor') return new T.Vector3(...S.cursor);
    if (S.pivot === 'bbox' && pts.length) {
      const b = new T.Box3();
      for (const q of pts) b.expandByPoint(q);
      return b.getCenter(new T.Vector3());
    }
    if (S.pivot === 'active' && active) return active.clone();
    return meanOf(pts);
  }
  function pivotOf(ents) {
    const a = activeEntry();
    return pivotFromPts(ents.map((e) => wPos(e)), a && ents.includes(a) ? wPos(a) : null);
  }
  // 選んだ頂点の、面の向きの平均(法線の向き)。ワールドで Z=法線 の向きを返す。つくれなければ null
  function normalQuatOf(E, sel) {
    const T = global.THREE;
    const m = E.em;
    const n = new T.Vector3();
    let any = false;
    const acc = (strict) => {
      for (const f of m.f) {
        let c = 0;
        for (const v of f) if (sel.has(v)) c++;
        if (strict ? c !== f.length : c === 0) continue;
        let x = 0, y = 0, z = 0;
        for (let i = 0; i < f.length; i++) {
          const a = m.v[f[i]], b = m.v[f[(i + 1) % f.length]];
          x += (a[1] - b[1]) * (a[2] + b[2]);
          y += (a[2] - b[2]) * (a[0] + b[0]);
          z += (a[0] - b[0]) * (a[1] + b[1]);
        }
        n.x += x; n.y += y; n.z += z;
        any = true;
      }
    };
    acc(true);
    if (!any) acc(false);
    if (!any || n.lengthSq() < 1e-18) return null;
    E.mesh.updateMatrixWorld(true);
    n.applyMatrix3(new T.Matrix3().getNormalMatrix(E.mesh.matrixWorld)).normalize();
    const hint = Math.abs(n.y) > 0.99 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
    const x = hint.clone().cross(n).normalize();
    const y = n.clone().cross(x);
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, n));
  }
  // 変形の向き(ギズモ・軸固定)。fr = global | local | normal | view | parent
  function frameQuatLive(fr, E) {
    const T = global.THREE;
    const a = activeEntry();
    if (fr === 'view') return V.cam.getWorldQuaternion(new T.Quaternion());
    if (fr === 'normal') {
      if (E && EDIT) {
        const q = normalQuatOf(E, E.es.v);
        if (q) return q;
      }
      fr = 'local'; // オブジェクトモードの「法線」は、ローカルと同じ(Blender と同じ)
    }
    if (fr === 'local') return a && a.mesh.visible ? wQuat(a).clone() : new T.Quaternion();
    if (fr === 'parent') {
      const p = a && a.parent != null ? entry(a.parent) : null;
      return p ? wQuat(p).clone() : new T.Quaternion();
    }
    return new T.Quaternion();
  }
  // 編集モードで「個別の原点」: 選んだ頂点を、選んだ辺でつながった塊ごとに分ける
  function editGroups(E, ed) {
    const idx = new Map();
    ed.vi.forEach((v, i) => idx.set(v, i));
    const par = ed.vi.map((_, i) => i);
    const find = (a) => {
      while (par[a] !== a) {
        par[a] = par[par[a]];
        a = par[a];
      }
      return a;
    };
    // 選んだ辺でつながっている頂点どうしを同じ塊にする(選んでいない面を通る辺は数えない)
    for (const key of E.es.e) {
      const a = idx.get(ekA(key)), b = idx.get(ekB(key));
      if (a !== undefined && b !== undefined) par[find(a)] = find(b);
    }
    const T = global.THREE;
    const gi = ed.vi.map((_, i) => find(i));
    const sums = new Map();
    ed.w0.forEach((p, i) => {
      let s = sums.get(gi[i]);
      if (!s) sums.set(gi[i], (s = { p: new T.Vector3(), n: 0 }));
      s.p.add(p);
      s.n++;
    });
    ed.gi = gi;
    ed.gp = new Map([...sums].map(([r, s]) => [r, s.p.multiplyScalar(1 / s.n)]));
  }
  function mouseRay(x, y) {
    const T = global.THREE;
    V.ray.setFromCamera(new T.Vector2((x / V.w) * 2 - 1, -(y / V.h) * 2 + 1), V.cam);
    return V.ray.ray;
  }
  // 直線(p0 + t*u)上で、視線に最も近い点の t
  function axisParam(ray, p0, u) {
    const w0 = p0.clone().sub(ray.origin);
    const b = u.dot(ray.direction);
    const d = u.dot(w0);
    const e = ray.direction.dot(w0);
    const den = 1 - b * b;
    if (den < 1e-4) return null; // 軸が視線とほぼ平行(つかめない)
    return (b * e - d) / den;
  }
  function planePoint(ray, point, normal) {
    const T = global.THREE;
    const pl = new T.Plane().setFromNormalAndCoplanarPoint(normal, point);
    return ray.intersectPlane(pl, new T.Vector3());
  }

  function beginSession(kind, o) {
    if (!ready()) return false;
    const E = editEntry();
    let ents;
    let ed = null;
    let em0 = null;
    let es0 = null;
    if (E) {
      if (!E.es.v.size) return false;
      // 取り消し(Esc)で戻せるよう、開始時のメッシュを覚え、編集用に複製したものを動かす
      em0 = o.revert ? o.revert.em : E.em;
      es0 = o.revert ? o.revert.es : copyES(E.es);
      if (!o.revert) E.em = cloneEM(E.em);
      ed = editPoints(E);
      if (S.pivot === 'individual' && ed && kind !== 'move') editGroups(E, ed);
      ents = [E];
    } else {
      ents = selEntries();
      if (!ents.length) return false;
    }
    const T = global.THREE;
    SES = {
      kind, src: o.src, handle: o.handle || '', mask: (o.mask || [0, 0, 0]).slice(), ents,
      start: ents.map((e) => ({ p: e.mesh.position.clone(), q: e.mesh.quaternion.clone(), s: e.mesh.scale.clone(), w: wTRS(e) })),
      mv: topIdx(ents),
      pivot: ed ? ed.pivot : pivotOf(ents), local: S.frame !== 'global' && (S.frame === 'view' || !!activeEntry()), fr: S.frame, ind: S.pivot === 'individual' && kind !== 'move', nq: null, mid: null, sd: null, snapPt: null, snapKind: null, fq: null,
      edit: ed, E, em0, es0, label: o.label || '', nrm: null, inv: E ? new T.Matrix4().copy(E.mesh.matrixWorld).invert() : null,
      x0: o.x, y0: o.y, x: o.x, y: o.y, lx: o.x, ly: o.y, num: '', snapInv: false, Lw: o.Lw || 1,
      d: new T.Vector3(), f: 1, acc: 0, last: 0, ref: null, axis: null, pa: null, pb: null, sgn: 1, t0: null, d0: 0,
    };
    SES.nq = ed && S.frame === 'normal' ? normalQuatOf(E, new Set(ed.vi)) : null;
    SES.mid = meanOf(ed ? ed.w0 : ents.map((e) => wPos(e)));
    SES.fq = sesFrameQuat();
    sesInit();
    sesApply();
    lockMouse();
    return true;
  }
  // 選んだものの中で、親も選ばれているものは動かさない(親について動く)
  function topIdx(ents) {
    const ids = new Set(ents.map((e) => e.id));
    const r = [];
    ents.forEach((e, i) => {
      for (let c = e.parent != null ? entry(e.parent) : null; c; c = c.parent != null ? entry(c.parent) : null) if (ids.has(c.id)) return;
      r.push(i);
    });
    return r;
  }
  function sesFrameQuat() {
    const s = SES;
    if (!s.local) return new (global.THREE.Quaternion)();
    const fr = s.fr === 'global' ? 'local' : s.fr; // 設定が「グローバル」のとき、同じ軸をもう一度押すとローカル
    if (fr === 'normal' && s.nq) return s.nq.clone();
    if (fr === 'local' || fr === 'normal') {
      const a = activeEntry();
      const i = a ? s.ents.indexOf(a) : -1;
      return s.start[i >= 0 ? i : 0].w.q.clone();
    }
    return frameQuatLive(fr, s.E);
  }
  function moveRef(x, y) {
    const s = SES;
    const ray = mouseRay(x, y);
    const idx = idxOf(s.mask);
    if (s.nrm && !idx.length) return axisParam(ray, s.pivot, s.nrm);
    if (idx.length === 1) return axisParam(ray, s.pivot, axisVec(idx[0]));
    const n = idx.length === 2 ? axisVec([0, 1, 2].find((i) => !s.mask[i])) : dirToCam(s.pivot);
    return planePoint(ray, s.pivot, n);
  }
  function planeAngle(x, y) {
    const s = SES;
    const P = planePoint(mouseRay(x, y), s.pivot, s.axis);
    if (!P) return null;
    const v = P.sub(s.pivot);
    if (v.length() < 1e-6) return null;
    return Math.atan2(v.dot(s.pb), v.dot(s.pa));
  }
  function screenAngle(x, y) {
    const p = toScreen(SES.pivot);
    if (Math.hypot(x - p.x, y - p.y) < 3) return null;
    return Math.atan2(-(y - p.y), x - p.x);
  }
  // 開始時の基準を決める(軸固定を変えたときもここからやり直す)
  function sesInit() {
    const s = SES;
    const T = global.THREE;
    const idx = idxOf(s.mask);
    s.d = new T.Vector3();
    s.f = 1;
    s.acc = 0;
    if (s.kind === 'move') {
      s.ref = moveRef(s.x0, s.y0);
    } else if (s.kind === 'rotate') {
      s.axis = idx.length === 1 ? axisVec(idx[0]) : dirToCam(s.pivot);
      if (s.src === 'gizmo') {
        const h = Math.abs(s.axis.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
        s.pa = h.cross(s.axis).normalize();
        s.pb = s.axis.clone().cross(s.pa);
        s.last = planeAngle(s.x0, s.y0) ?? 0;
      } else {
        s.sgn = s.axis.dot(dirToCam(s.pivot)) >= 0 ? 1 : -1;
        s.last = screenAngle(s.x0, s.y0) ?? 0;
      }
    } else {
      if (s.src === 'gizmo' && idx.length === 1) {
        let t0 = axisParam(mouseRay(s.x0, s.y0), s.pivot, axisVec(idx[0]));
        if (t0 != null && Math.abs(t0) < 0.25 * s.Lw) t0 = (t0 < 0 ? -1 : 1) * 0.25 * s.Lw;
        s.t0 = t0;
      } else {
        const p = toScreen(s.pivot);
        s.d0 = Math.hypot(s.x0 - p.x, s.y0 - p.y);
      }
    }
  }
  const rs = (v) => Math.round(v / CFG.snapMove) * CFG.snapMove;

  /* ---- 移動のジオメトリスナップ(頂点・辺・辺の中心・面) ----
     動かさないほうのメッシュ(オブジェクトモードでは選んでいないもの、編集モードでは選んでいない頂点とほかのオブジェクト)を
     ワールド座標で覚え、マウスにいちばん近い頂点・辺・面へ吸着させる。奥に隠れた要素にも吸着する(Xレイ相当)。 */
  const SNAP_PX = 18; // 頂点・辺に吸着する距離(画面のpx)
  const SNAP_MAX = 600000; // 対象の頂点の合計の上限(超えた分のオブジェクトは対象外)
  function snapVP() {
    return new (global.THREE.Matrix4)().multiplyMatrices(V.cam.projectionMatrix, V.cam.matrixWorldInverse).elements;
  }
  function snapProj(VP, x, y, z, out) {
    const cw = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
    out[2] = cw;
    if (cw <= 1e-6) return false;
    out[0] = ((VP[0] * x + VP[4] * y + VP[8] * z + VP[12]) / cw * 0.5 + 0.5) * V.w;
    out[1] = (-(VP[1] * x + VP[5] * y + VP[9] * z + VP[13]) / cw * 0.5 + 0.5) * V.h;
    return true;
  }
  function snapData() {
    const s = SES;
    if (s.sd) return s.sd;
    const T = global.THREE;
    const mode = S.snapTo;
    const moving = new Set(s.ents.map((e) => e.id));
    const underMoving = (e) => {
      for (let c = e; c; c = c.parent != null ? entry(c.parent) : null) if (moving.has(c.id)) return true;
      return false;
    };
    const objs = [];
    let total = 0;
    let capped = false;
    for (const e of O.list) {
      if (!isVis(e) || !e.dm || !e.dm.v.length || (e.type && e.type !== 'mesh')) continue;
      const own = !!(s.edit && s.E && e.id === s.E.id);
      if (!own && underMoving(e)) continue;
      const m = own ? s.em0 : e.dm;
      const skip = own && s.es0 && s.es0.v && s.es0.v.size ? s.es0.v : null;
      const n = m.v.length;
      if (total + n > SNAP_MAX) {
        capped = true;
        continue;
      }
      total += n;
      e.mesh.updateWorldMatrix(true, false);
      const M = e.mesh.matrixWorld.elements;
      const P = new Float32Array(n * 3);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < n; i++) {
        const v = m.v[i];
        const x = M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12];
        const y = M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13];
        const z = M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14];
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
        if (x < lo[0]) lo[0] = x; if (y < lo[1]) lo[1] = y; if (z < lo[2]) lo[2] = z;
        if (x > hi[0]) hi[0] = x; if (y > hi[1]) hi[1] = y; if (z > hi[2]) hi[2] = z;
      }
      const ok = new Uint8Array(n).fill(1);
      if (skip) for (const i of skip) if (i < n) ok[i] = 0;
      const o = { P, ok, n, box: new T.Box3(new T.Vector3(...lo), new T.Vector3(...hi)), ea: null, eb: null, tri: null };
      if (mode === 'edge' || mode === 'edgecenter') {
        const seen = new Set();
        const A = [], B = [];
        for (const f of m.f) {
          for (let k = 0; k < f.length; k++) {
            const a = f[k], b = f[(k + 1) % f.length];
            if (!ok[a] || !ok[b]) continue;
            const lo2 = a < b ? a : b, hi2 = a < b ? b : a;
            const key = lo2 * n + hi2;
            if (seen.has(key)) continue;
            seen.add(key);
            A.push(lo2);
            B.push(hi2);
          }
        }
        o.ea = Int32Array.from(A);
        o.eb = Int32Array.from(B);
      }
      if (mode === 'face') {
        const tri = [];
        for (const f of m.f) {
          let bad = false;
          for (const v of f) if (!ok[v]) { bad = true; break; }
          if (bad) continue;
          for (let k = 1; k + 1 < f.length; k++) tri.push(f[0], f[k], f[k + 1]);
        }
        o.tri = Int32Array.from(tri);
      }
      objs.push(o);
    }
    // 「つかんだ位置にいちばん近い点」: 動かすものの頂点のうち、変形を始めたマウス位置にいちばん近いもの
    let from = s.mid;
    if (S.snapFrom === 'closest') {
      const VP = snapVP();
      const out = [0, 0, 0];
      let bd = Infinity, bp = null;
      const test = (x, y, z) => {
        if (!snapProj(VP, x, y, z, out)) return;
        const d = Math.hypot(out[0] - s.x0, out[1] - s.y0);
        if (d < bd) { bd = d; bp = [x, y, z]; }
      };
      if (s.edit) for (const w of s.edit.w0) test(w.x, w.y, w.z);
      else {
        for (const k of s.mv) {
          const e = s.ents[k], w = s.start[k].w;
          if (!e.dm) continue;
          const Me = new T.Matrix4().compose(w.p, w.q, w.s).elements;
          const step = Math.max(1, Math.ceil(e.dm.v.length / 50000));
          for (let i = 0; i < e.dm.v.length; i += step) {
            const v = e.dm.v[i];
            test(Me[0] * v[0] + Me[4] * v[1] + Me[8] * v[2] + Me[12], Me[1] * v[0] + Me[5] * v[1] + Me[9] * v[2] + Me[13], Me[2] * v[0] + Me[6] * v[1] + Me[10] * v[2] + Me[14]);
          }
        }
      }
      if (bp) from = new T.Vector3(...bp);
    }
    s.sd = { objs, from, capped };
    return s.sd;
  }
  // マウス位置(x, y)にいちばん近い吸着先 { p, kind } または null
  function snapFind(x, y) {
    const sd = snapData();
    const T = global.THREE;
    const mode = S.snapTo;
    const VP = snapVP();
    const out = [0, 0, 0], o2 = [0, 0, 0];
    let best = null;
    let bd = mode === 'face' ? Infinity : SNAP_PX;
    const ray = mouseRay(x, y);
    const ox = ray.origin.x, oy = ray.origin.y, oz = ray.origin.z;
    const dx = ray.direction.x, dy = ray.direction.y, dz = ray.direction.z;
    for (const o of sd.objs) {
      const { P, ok, n } = o;
      if (mode === 'vertex') {
        for (let i = 0; i < n; i++) {
          if (!ok[i] || !snapProj(VP, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], out)) continue;
          const d = Math.hypot(out[0] - x, out[1] - y);
          if (d < bd) { bd = d; best = { p: new T.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), kind: 'vertex' }; }
        }
      } else if (mode === 'edgecenter') {
        for (let k = 0; k < o.ea.length; k++) {
          const a = o.ea[k] * 3, b = o.eb[k] * 3;
          const mx = (P[a] + P[b]) / 2, my = (P[a + 1] + P[b + 1]) / 2, mz = (P[a + 2] + P[b + 2]) / 2;
          if (!snapProj(VP, mx, my, mz, out)) continue;
          const d = Math.hypot(out[0] - x, out[1] - y);
          if (d < bd) { bd = d; best = { p: new T.Vector3(mx, my, mz), kind: 'edgecenter' }; }
        }
      } else if (mode === 'edge') {
        const sx = new Float32Array(n), sy = new Float32Array(n), sw = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          if (snapProj(VP, P[i * 3], P[i * 3 + 1], P[i * 3 + 2], out)) { sx[i] = out[0]; sy[i] = out[1]; sw[i] = out[2]; }
          else sw[i] = 0;
        }
        for (let k = 0; k < o.ea.length; k++) {
          const a = o.ea[k], b = o.eb[k];
          if (!sw[a] || !sw[b]) continue;
          const ex = sx[b] - sx[a], ey = sy[b] - sy[a];
          const L2 = ex * ex + ey * ey;
          let tt = L2 > 1e-9 ? ((x - sx[a]) * ex + (y - sy[a]) * ey) / L2 : 0;
          tt = tt < 0 ? 0 : tt > 1 ? 1 : tt;
          const d = Math.hypot(sx[a] + ex * tt - x, sy[a] + ey * tt - y);
          if (d >= bd) continue;
          const u = (tt * sw[a]) / ((1 - tt) * sw[b] + tt * sw[a]); // 画面上の位置 → 辺の上の位置(遠近を補正)
          bd = d;
          best = { p: new T.Vector3(P[a * 3] + (P[b * 3] - P[a * 3]) * u, P[a * 3 + 1] + (P[b * 3 + 1] - P[a * 3 + 1]) * u, P[a * 3 + 2] + (P[b * 3 + 2] - P[a * 3 + 2]) * u), kind: 'edge' };
        }
      } else if (mode === 'face') {
        if (!ray.intersectsBox(o.box)) continue;
        const tri = o.tri;
        for (let k = 0; k < tri.length; k += 3) {
          const a = tri[k] * 3, b = tri[k + 1] * 3, c = tri[k + 2] * 3;
          const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
          const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz;
          if (Math.abs(det) < 1e-12) continue;
          const inv = 1 / det;
          const tx = ox - P[a], ty = oy - P[a + 1], tz = oz - P[a + 2];
          const u = (tx * px + ty * py + tz * pz) * inv;
          if (u < 0 || u > 1) continue;
          const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * inv;
          if (v < 0 || u + v > 1) continue;
          const tt = (e2x * qx + e2y * qy + e2z * qz) * inv;
          if (tt > 1e-6 && tt < bd) { bd = tt; best = { p: new T.Vector3(ox + dx * tt, oy + dy * tt, oz + dz * tt), kind: 'face' }; }
        }
      }
    }
    return best;
  }
  // 吸着先から、動かす量(ワールド)を求める。軸固定のときは、その軸・平面に射影する
  function geomSnap(s, idx) {
    const x = Number.isFinite(V.mx) ? V.mx : s.x;
    const y = Number.isFinite(V.my) ? V.my : s.y;
    const hit = snapFind(x, y);
    s.snapPt = hit ? hit.p : null;
    s.snapKind = hit ? hit.kind : null;
    if (!hit) return null;
    const from = snapData().from;
    let d = hit.p.clone().sub(from);
    if (idx.length === 1) {
      const u = axisVec(idx[0]);
      d = u.multiplyScalar(d.dot(u));
    } else if (idx.length === 2) {
      const nrm = axisVec([0, 1, 2].find((i) => !s.mask[i]));
      d.addScaledVector(nrm, -d.dot(nrm));
    }
    return d;
  }
  function drawSnapMark(c) {
    const s = SES;
    if (!s || !s.snapPt) return;
    const p = toScreen(s.snapPt);
    if (p.behind) return;
    c.strokeStyle = '#ffd21f';
    c.fillStyle = '#ffd21f';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(p.x, p.y, 9, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    c.fill();
    c.font = '11px sans-serif';
    c.fillText(SNAP_LABEL[s.snapKind] || '', p.x + 13, p.y - 9);
  }
  function conTag() {
    const s = SES;
    const idx = idxOf(s.mask);
    if (s.nrm && !idx.length) return '  [法線の方向]';
    const fr = s.local ? FRAME_LABEL[s.fr === 'global' ? 'local' : s.fr] : 'グローバル';
    if (idx.length === 1) return `  [${'XYZ'[idx[0]]}軸 ${fr}]`;
    if (idx.length === 2) return `  [${'XYZ'[[0, 1, 2].find((i) => !s.mask[i])]}軸以外 ${fr}]`;
    return '';
  }
  function sesApply() {
    const s = SES;
    if (!s) return;
    const T = global.THREE;
    const snapOn = S.snap !== s.snapInv;
    const incOn = snapOn && S.snapTo === 'increment'; // 移動の増分スナップ(頂点・辺・面へのスナップのときは使わない)
    const pvAt = (i) => (s.ind && s.edit && s.edit.gp && i != null ? s.edit.gp.get(s.edit.gi[i]) : s.pivot); // 個別の原点のときの、頂点ごとの基準点
    const idx = idxOf(s.mask);
    const val = numVal();
    const fqi = s.fq.clone().invert();
    let info = '';
    if (s.kind === 'move') {
      let d = s.d;
      s.snapPt = null;
      const useN = !!(s.nrm && !idx.length);
      if (val != null) {
        if (idx.length === 1) d = axisVec(idx[0]).multiplyScalar(val);
        else if (useN) d = s.nrm.clone().multiplyScalar(val);
      } else {
        const cur = moveRef(s.x, s.y);
        if (cur != null && s.ref != null) {
          if (idx.length === 1 || useN) {
            let t = cur - s.ref;
            if (incOn) t = Math.round(t / CFG.snapMove) * CFG.snapMove;
            d = (useN ? s.nrm.clone() : axisVec(idx[0])).multiplyScalar(t);
          } else {
            d = cur.clone().sub(s.ref);
            if (incOn) {
              const f = d.clone().applyQuaternion(fqi);
              d = f.set(rs(f.x), rs(f.y), rs(f.z)).applyQuaternion(s.fq);
            }
          }
        }
        if (snapOn && S.snapTo !== 'increment' && !useN) {
          const g = geomSnap(s, idx);
          if (g) d = g;
        }
      }
      s.d = d.clone();
      if (s.edit) writeEdit((w) => w.clone().add(d));
      else for (const i of s.mv) setWTRS(s.ents[i], s.start[i].w.p.clone().add(d), s.start[i].w.q, s.start[i].w.s);
      const f = d.clone().applyQuaternion(fqi);
      info = `移動  X ${fmt(f.x)}  Y ${fmt(f.y)}  Z ${fmt(f.z)} m${conTag()}`;
      if (snapOn && S.snapTo !== 'increment' && val == null) info += `\nスナップ: ${SNAP_LABEL[S.snapTo]}${s.snapPt ? '(吸着中)' : '(近くに対象なし)'}${s.sd && s.sd.capped ? ' ※頂点が多すぎるため一部のオブジェクトは対象外' : ''}`;
      if (val != null && idx.length !== 1) info += '\n数値で動かすには、先に軸(X/Y/Z)を指定してください';
    } else if (s.kind === 'rotate') {
      let ang;
      if (val != null) ang = (val * Math.PI) / 180;
      else {
        const a = s.src === 'gizmo' ? planeAngle(s.x, s.y) : screenAngle(s.x, s.y);
        if (a != null) {
          s.acc += wrapPi(a - s.last);
          s.last = a;
        }
        ang = s.acc * (s.src === 'gizmo' ? 1 : s.sgn);
        if (snapOn) {
          const st = (CFG.snapRotate * Math.PI) / 180;
          ang = Math.round(ang / st) * st;
        }
      }
      const qd = new T.Quaternion().setFromAxisAngle(s.axis, ang);
      if (s.edit)
        writeEdit((w, i) => {
          const P = pvAt(i);
          return w.clone().sub(P).applyQuaternion(qd).add(P);
        });
      else
        for (const i of s.mv) {
          const w = s.start[i].w;
          const P = s.ind ? w.p : s.pivot; // 個別の原点: 各オブジェクトの原点を中心に回る
          setWTRS(s.ents[i], w.p.clone().sub(P).applyQuaternion(qd).add(P), qd.clone().multiply(w.q), w.s);
        }
      info = `回転  ${fmt((ang * 180) / Math.PI)}°${idx.length === 1 ? conTag() : '  [視点の軸]'}`;
    } else {
      let f;
      if (val != null) f = val;
      else if (s.src === 'gizmo' && idx.length === 1) {
        const t = axisParam(mouseRay(s.x, s.y), s.pivot, axisVec(idx[0]));
        f = t == null || s.t0 == null ? s.f : t / s.t0;
      } else if (s.src === 'gizmo') f = Math.exp((s.y0 - s.y) / 150);
      else {
        const p = toScreen(s.pivot);
        const dd = Math.hypot(s.x - p.x, s.y - p.y);
        f = s.d0 >= 24 ? dd / s.d0 : 1 + (dd - s.d0) / 80;
      }
      if (val == null && snapOn) f = Math.round(f / CFG.snapScale) * CFG.snapScale;
      if (Math.abs(f) < 1e-3) f = f < 0 ? -1e-3 : 1e-3; // 0 にはしない(形がつぶれて戻せなくなる)
      s.f = f;
      const fv = [1, 1, 1];
      if (idx.length === 0 || idx.length === 3) fv.fill(f);
      else idx.forEach((i) => (fv[i] = f));
      const fax = [0, 1, 2].map((i) => UNIT(i).applyQuaternion(s.fq));
      if (s.edit)
        writeEdit((w, i) => {
          const P = pvAt(i);
          const off = w.clone().sub(P).applyQuaternion(fqi);
          off.set(off.x * fv[0], off.y * fv[1], off.z * fv[2]).applyQuaternion(s.fq);
          return off.add(P);
        });
      else
      for (const k of s.mv) {
        const e = s.ents[k];
        const st = { p: s.start[k].w.p, q: s.start[k].w.q, s: s.start[k].w.s };
        const P = s.ind ? st.p : s.pivot; // 個別の原点: 各オブジェクトの原点を中心に拡大縮小
        const off = st.p.clone().sub(P).applyQuaternion(fqi);
        off.set(off.x * fv[0], off.y * fv[1], off.z * fv[2]).applyQuaternion(s.fq);
        const np = P.clone().add(off);
        // オブジェクト自身の軸ごとの拡大率: 枠の軸との近さで重みづけ(軸がそろっていれば正確、斜めのときは近似)
        const sc = st.s.clone();
        for (let i = 0; i < 3; i++) {
          const ai = UNIT(i).applyQuaternion(st.q);
          let fo = 1;
          for (let j = 0; j < 3; j++) {
            const w = Math.pow(ai.dot(fax[j]), 2);
            fo *= Math.pow(Math.abs(fv[j]), w) * (fv[j] < 0 && w > 0.5 ? -1 : 1);
          }
          if (i === 0) sc.x *= fo;
          else if (i === 1) sc.y *= fo;
          else sc.z *= fo;
        }
        setWTRS(e, np, st.q, sc);
      }
      info = `拡大縮小  X ${fmt(fv[0])}  Y ${fmt(fv[1])}  Z ${fmt(fv[2])}${idx.length === 1 || idx.length === 2 ? conTag() : ''}`;
    }
    if (s.ind) info += '\nピボット: 個別の原点';
    else if (S.pivot !== 'median' && s.kind !== 'move') info += `\nピボット: ${PIVOT_LABEL[S.pivot]}`;
    if (s.num) info += `\n入力: ${s.num}`;
    if (s.edit && (S.mirror.x || S.mirror.y || S.mirror.z)) info += '\nミラー編集: ' + ['x', 'y', 'z'].filter((a) => S.mirror[a]).map((a) => a.toUpperCase()).join('+');
    if (s.edit && S.prop.on) info += `\n比例編集 半径 ${fmt(S.prop.r)}(ホイール / PageUp・PageDown で変更)`;
    if (s.src === 'key') info += '\nEnter/クリック: 確定   Esc/右クリック: 取り消し   Shift: 精密   Ctrl: スナップ切替';
    setInfo(info);
    syncProps();
    invalidate();
  }
  function sesMove(x, y, e) {
    const s = SES;
    if (!s) return;
    const slow = (e && e.shiftKey) || S.tm.prec ? 0.1 : 1; // Shift(タッチでは「精密」ボタン): 動きを10分の1に
    s.x += (x - s.lx) * slow;
    s.y += (y - s.ly) * slow;
    s.lx = x;
    s.ly = y;
    s.snapInv = !!(e && (e.ctrlKey || e.metaKey)) || S.tm.snap; // Ctrl(タッチでは「きざみ」ボタン)
    sesApply();
  }
  function sesRestore() {
    const s = SES;
    s.ents.forEach((e, i) => {
      e.mesh.position.copy(s.start[i].p);
      e.mesh.quaternion.copy(s.start[i].q);
      e.mesh.scale.copy(s.start[i].s);
    });
  }
  function sesReset() {
    sesRestore();
    sesInit();
    sesApply();
  }
  function endSession(ok) {
    const s = SES;
    if (!s) return;
    if (!ok) {
      if (s.edit) {
        s.E.em = s.em0;
        s.E.es = flushSel(s.em0, copyES(s.es0), S.smode);
        refreshEdit(s.E);
      } else sesRestore();
    }
    SES = null;
    unlockMouse();
    setInfo('');
    if (ok) {
      commit(s.label || { move: '移動', rotate: '回転', scale: '拡大縮小' }[s.kind]);
      xEmit('transformCommit', { kind: s.kind, ids: s.ents.map((e) => e.id), edit: !!s.edit, label: s.label || '' });
    }
    syncProps();
    updateUI();
    invalidate();
  }
  function setInfo(t) {
    S.infoText = t || '';
    clearTimeout(tempTimer);
    V.info.hidden = !t;
    V.info.textContent = t || '';
  }
  /* ---- タッチ用の操作バー ----
     キーボードがなくても、G/R/S の変形(軸の固定・数値入力・精密・きざみ・確定・取消)と、範囲選択ができるようにする。
     内容は「記述」を返す関数から作る: 変形中は { title, info, axis, plane, local, num, onKey(k, plane), onOk, onCancel }、
     変形していないときは { actions: [{ label, act, on }] }。拡張(ボーンなど)も ext.ui.touchHud(fn) で足せる */
  const touchUI = () => S.thud && (V.ptype === 'touch' || (V.ptype == null && window.matchMedia && matchMedia('(pointer: coarse)').matches));
  function meshHud() {
    if (SES && SES.src === 'key') {
      const s = SES;
      const idx = idxOf(s.mask);
      const ev = (k) => ({ key: k, code: /^[xyz]$/i.test(k) ? 'Key' + k.toUpperCase() : '', shiftKey: k.length === 1 && /^[xyz]$/i.test(k) && S.tm.plane, preventDefault() {} });
      return {
        key: 'ses', title: { move: '移動', rotate: '回転', scale: '拡大縮小' }[s.kind] || '変形', info: (S.infoText || '').split('\n').filter((l) => !/Enter\/クリック|数値で動かすには/.test(l)).join('\n'), // キーボード前提の説明の行は、タッチでは出さない
        axis: idx.length === 1 ? 'XYZ'[idx[0]] : null, plane: idx.length === 2, local: !!s.local, num: s.num,
        onKey: (k) => { sesKey(ev(k)); invalidate(); }, onOk: () => endSession(true), onCancel: () => endSession(false),
      };
    }
    if (SES || SCULPT || STK) return null;
    const has = EDIT ? editEntry() && editEntry().es.v.size > 0 : selEntries().length > 0;
    if (!has) return null;
    return {
      key: 'idle', actions: [
        { label: '移動', act: () => startKeyTransform('move') },
        { label: '回転', act: () => startKeyTransform('rotate') },
        { label: '拡大縮小', act: () => startKeyTransform('scale') },
        { label: '範囲選択', act: () => { BOXONCE = true; setStatusTemp('範囲選択: 囲みたい範囲を指でなぞってください'); }, on: BOXONCE },
        { label: S.extend ? '追加選択:入' : '追加選択', act: () => { S.extend = !S.extend; updateUI(); }, on: !!S.extend },
      ],
    };
  }
  let THUD = null, THUD_DESC = null, THUD_SIG = '';
  function updateThud() {
    if (!V.view) return;
    let d = null;
    if (touchUI()) {
      for (const fn of X.huds) {
        try {
          d = fn();
        } catch (_) {
          d = null;
        }
        if (d) break;
      }
      if (!d) d = meshHud();
    }
    if (!THUD) {
      THUD = document.createElement('div');
      THUD.className = 'te-thud';
      THUD.addEventListener('pointerdown', (e) => e.stopPropagation()); // バーの上の操作が、3D画面の操作にならないように
      THUD.addEventListener('click', thudClick);
      V.view.appendChild(THUD);
    }
    THUD_DESC = d;
    // ボタンの並びが変わるときだけ作り直す(値の文字だけが変わるときは、文字だけ差し替える。押している最中のボタンが入れ替わらないように)
    const sig = d ? JSON.stringify([d.key, !!(d.info || d.title), d.axis, d.plane, d.local, d.num, S.tm, (d.actions || []).map((a) => a.label + (a.on ? '*' : ''))]) : '';
    if (sig === THUD_SIG) {
      const ti = THUD.querySelector('.ti');
      const txt = d ? d.info || d.title : '';
      if (ti && ti.textContent !== txt) ti.textContent = txt;
      return;
    }
    THUD_SIG = sig;
    THUD.classList.toggle('on', !!d);
    if (!d) {
      THUD.innerHTML = '';
      return;
    }
    const b = (id, label, cls) => `<button type="button" data-h="${id}"${cls ? ' class="' + cls + '"' : ''}>${label}</button>`;
    let h = '';
    if (d.actions) h = `<div class="tr">${d.actions.map((a, i) => b('a' + i, a.label, a.on ? 'on' : '')).join('')}</div>`;
    else {
      const T = S.tm;
      if (d.info || d.title) h += `<div class="ti">${esc(d.info || d.title)}</div>`;
      h += '<div class="tr">' + b('ok', '✓ 確定', 'ok') + b('ng', '✕ 取消', 'ng');
      for (const k of ['x', 'y', 'z']) h += b('k:' + k, k.toUpperCase(), d.axis === k.toUpperCase() ? 'on' : '');
      h += b('plane', '平面除外', T.plane ? 'on' : '') + b('local', 'ローカル', d.local ? 'on' : '') + b('num', '数値', T.num || d.num ? 'on' : '') + b('prec', '精密', T.prec ? 'on' : '') + b('snap', 'きざみ', T.snap ? 'on' : '') + '</div>';
      if (T.num || d.num) h += '<div class="tr">' + [...'0123456789.-'].map((k) => b('k:' + k, k)).join('') + b('k:Backspace', '⌫') + '</div>';
    }
    THUD.innerHTML = h;
  }
  function thudClick(e) {
    const bt = e.target.closest('button[data-h]');
    const d = THUD_DESC;
    if (!bt || !d) return;
    const id = bt.dataset.h;
    e.stopPropagation();
    if (id[0] === 'a' && d.actions) d.actions[+id.slice(1)].act();
    else if (id === 'ok') d.onOk();
    else if (id === 'ng') d.onCancel();
    else if (id.startsWith('k:')) d.onKey(id.slice(2), S.tm.plane);
    else if (id === 'local') {
      if (d.axis) d.onKey(d.axis.toLowerCase(), false); // 同じ軸をもう一度 = ローカル ⇔ グローバル
      else setStatusTemp('先に X・Y・Z のどれかを押してください');
    } else if (id === 'plane') S.tm.plane = !S.tm.plane;
    else if (id === 'num') S.tm.num = !S.tm.num;
    else if (id === 'prec') S.tm.prec = !S.tm.prec;
    else if (id === 'snap') S.tm.snap = !S.tm.snap;
    THUD_SIG = '';
    updateThud();
    invalidate();
  }

  // ---- 変形中のマウス無限移動(ポインターロック) ----
  // ロック中はブラウザが「動いた量」だけを渡してくるので、画面の端で止まらずに動かし続けられる。
  // 変形の計算はマウス位置の差分で動いているので、そのまま動きの量を足していくだけで済む(Blender と同じ結果になる)。
  // Esc でブラウザがロックを解くと、変形も取り消す(Blender の Esc と同じ)
  function lockMouse() {
    const c = V.canvas;
    if (!S.infMouse || !c || !c.requestPointerLock || V.hp === 'touch' || V.hp === 'pen' || document.pointerLockElement === c) return;
    V.lockFrom = { x: V.mx, y: V.my };
    try {
      const r = c.requestPointerLock();
      if (r && r.catch) r.catch(() => {});
    } catch (_) {
      /* ロックできないブラウザでは、ふつうの動きのまま */
    }
  }
  function unlockMouse() {
    if (document.pointerLockElement === V.canvas) {
      V.lockOwn = true;
      try {
        document.exitPointerLock();
      } catch (_) {
        /* 解除できなくても続行 */
      }
    }
    if (V.lockFrom) {
      V.mx = V.lockFrom.x;
      V.my = V.lockFrom.y;
      V.lockFrom = null;
    }
  }
  const wrapN = (v, n) => (n > 0 ? ((v % n) + n) % n : v);
  function onLockChange() {
    const on = document.pointerLockElement === V.canvas;
    if (on && SES) {
      SES.locked = true;
      SES.lockSkip = true;
      V.vx = SES.lx;
      V.vy = SES.ly;
    } else if (!on) {
      const own = V.lockOwn;
      V.lockOwn = false;
      if (SES && SES.locked && !own) endSession(false); // Esc でロックが外れた = 取り消し
      if (SES) SES.locked = false;
    }
    invalidate();
  }
  // ロック中のカーソルの代わり(画面の端で反対側に回って見える)と、回転・拡大縮小の基準線
  function drawLockCursor(c) {
    if (!SES || !SES.locked) return;
    const x = wrapN(V.vx, V.w), y = wrapN(V.vy, V.h);
    V.mx = x;
    V.my = y;
    if (SES.kind === 'rotate' || SES.kind === 'scale') {
      const p = toScreen(SES.pivot);
      if (!p.behind) {
        c.strokeStyle = 'rgba(255,255,255,0.7)';
        c.lineWidth = 1;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.moveTo(p.x, p.y);
        c.lineTo(x, y);
        c.stroke();
        c.setLineDash([]);
      }
    }
    c.strokeStyle = '#fff';
    c.fillStyle = '#000';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(x - 9, y);
    c.lineTo(x + 9, y);
    c.moveTo(x, y - 9);
    c.lineTo(x, y + 9);
    c.stroke();
    c.beginPath();
    c.arc(x, y, 2.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  // キーボードでの変形(G/R/S)。マウスが画面内にあればその位置から、なければ中央から始める
  function startKeyTransform(kind) {
    if (EDIT ? !editEntry().es.v.size : !selEntries().length) return setStatusTemp(EDIT ? '頂点・辺・面を選んでから操作してください' : 'オブジェクトを選んでから操作してください');
    const x = Number.isFinite(V.mx) ? V.mx : V.w / 2;
    const y = Number.isFinite(V.my) ? V.my : V.h / 2;
    if (!beginSession(kind, { src: 'key', x, y })) return;
    if (V.ptype === 'touch' && SES && kind !== 'move') {
      // 指で操作するときは、回転・拡大縮小の「ダイヤル」の基準を、ピボットから少し離れた位置にする(指の動きの量で回る・大きくなる)
      const pv = toScreen(SES.pivot);
      SES.x0 = SES.x = SES.lx = pv.x + 110;
      SES.y0 = SES.y = SES.ly = pv.y;
      sesReset();
      sesApply();
    }
  }
  // 変形中のキー。処理したら true
  function sesKey(e) {
    const s = SES;
    const k = e.key;
    if (k === 'Escape') return endSession(false), true;
    if (k === 'Enter') return endSession(true), true;
    if (s.src !== 'key') return true;
    if (e.code === 'KeyG' && s.kind === 'move' && s.edit && s.E.es.e.size) {
      endSession(false);
      EDIT_ACTIONS.slide();
      return true;
    }
    if ((k === 'PageUp' || k === 'PageDown') && s.edit && S.prop.on) return setPropRadius(S.prop.r * (k === 'PageUp' ? 1.1 : 1 / 1.1)), true;
    if (e.code === 'KeyX' || e.code === 'KeyY' || e.code === 'KeyZ') {
      const i = 'XYZ'.indexOf(e.code[3]);
      const idx = idxOf(s.mask);
      s.nrm = null;
      if (s.kind === 'rotate' && e.shiftKey) return true;
      if (e.shiftKey) {
        s.mask = [1, 1, 1];
        s.mask[i] = 0;
      } else if (idx.length === 1 && idx[0] === i) {
        // 同じ軸をもう一度: グローバル ⇔ ローカル
        s.local = !s.local && !!activeEntry();
        s.fq = sesFrameQuat();
      } else {
        s.mask = [0, 0, 0];
        s.mask[i] = 1;
      }
      sesReset();
      return true;
    }
    if (/^[0-9.]$/.test(k)) {
      if (k === '.' && s.num.includes('.')) return true;
      s.num += k;
      sesApply();
    } else if (k === '-') {
      s.num = s.num.startsWith('-') ? s.num.slice(1) : '-' + s.num;
      sesApply();
    } else if (k === 'Backspace') {
      s.num = s.num.slice(0, -1);
      sesApply();
    }
    return true;
  }

  /* ============================ 8. ギズモ・入力 ============================ */
  // ギズモは WebGL ではなく、ビューポートの上に重ねた2D画面(.te-ov2d)に描く。
  // 描く位置と「つかめる範囲」を同じ計算で出すので、指でもペンでも見た目どおりにつかめる。
  const COLS = ['#e5484d', '#4cc760', '#4a86e8'];
  const HOT = '#ffe066';
  const distSeg = (px, py, a, b) => {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 < 1e-9 ? 0 : clamp(((px - a.x) * dx + (py - a.y) * dy) / l2, 0, 1);
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  };
  const inPoly = (px, py, pts) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i],
        b = pts[j];
      if (a.y > py !== b.y > py && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };

  // いまのツールに応じたギズモの形(画面上の座標)。出さないときは null
  function gizmoModel() {
    if (!ready() || SCULPT || !['move', 'rotate', 'scale'].includes(S.tool) || S.nav || (SES && SES.src === 'key')) return null;
    const T = global.THREE;
    let cw;
    if (EDIT) {
      cw = editPivot(editEntry());
      if (!cw) return null;
    } else {
      const ents = selEntries();
      if (!ents.length) return null;
      cw = pivotOf(ents);
    }
    const sc = toScreen(cw);
    if (sc.behind) return null;
    const Lpx = isCoarse() ? CFG.gizmoPxCoarse : CFG.gizmoPx;
    const Lw = Lpx * wpp(cw);
    const a = activeEntry();
    const fq = frameQuatLive(S.frame, EDIT ? editEntry() : null);
    const ax = [0, 1, 2].map((i) => UNIT(i).applyQuaternion(fq));
    const m = { c: sc, cw, Lw, tool: S.tool, ax, handles: [] };
    const P = (v) => toScreen(v);
    if (S.tool === 'move' || S.tool === 'scale') {
      for (let i = 0; i < 3; i++) {
        const se = P(cw.clone().addScaledVector(ax[i], Lw));
        if (Math.hypot(se.x - sc.x, se.y - sc.y) < 12) continue; // 軸が視線とほぼ平行: 出さない(つかめない)
        m.handles.push({ id: 'xyz'[i], type: 'line', i, a: sc, b: se, cap: S.tool === 'move' ? 'arrow' : 'box', pri: 2 });
      }
      if (S.tool === 'move') {
        for (const [i, j, id] of [[0, 1, 'xy'], [1, 2, 'yz'], [0, 2, 'xz']]) {
          const pts = [[0.28, 0.28], [0.58, 0.28], [0.58, 0.58], [0.28, 0.58]].map(([u, v]) =>
            P(cw.clone().addScaledVector(ax[i], Lw * u).addScaledVector(ax[j], Lw * v)),
          );
          m.handles.push({ id, type: 'quad', i, j, k: 3 - i - j, pts, pri: 1 });
        }
      }
      m.handles.push({ id: 'c', type: 'dot', p: sc, r: S.tool === 'move' ? 7 : 9, pri: 0 });
    } else {
      const toCam = dirToCam(cw);
      const ring = (axisIdx, id, u, v, R, pri) => {
        const pts = [];
        for (let k = 0; k < 48; k++) {
          const th = (k / 48) * Math.PI * 2;
          const w = cw.clone().addScaledVector(u, Math.cos(th) * R).addScaledVector(v, Math.sin(th) * R);
          const p = P(w);
          p.front = w.clone().sub(cw).dot(toCam) >= -1e-6;
          pts.push(p);
        }
        m.handles.push({ id, type: 'ring', i: axisIdx, pts, pri });
      };
      for (let i = 0; i < 3; i++) ring(i, 'xyz'[i], ax[(i + 1) % 3], ax[(i + 2) % 3], Lw * 0.9, 3);
      const xs = new T.Vector3(),
        ys = new T.Vector3(),
        zs = new T.Vector3();
      V.cam.matrixWorld.extractBasis(xs, ys, zs);
      ring(-1, 'v', xs, ys, Lw * 1.12, 4);
    }
    return m;
  }

  function pickHandle(m, x, y, tol) {
    let best = null;
    let bs = Infinity;
    for (const h of m.handles) {
      let d = Infinity;
      if (h.type === 'line') d = distSeg(x, y, h.a, h.b) - (h.cap === 'box' ? 5 : 0);
      else if (h.type === 'quad') {
        if (inPoly(x, y, h.pts)) d = 0;
        else {
          let md = Infinity;
          for (let k = 0; k < 4; k++) md = Math.min(md, distSeg(x, y, h.pts[k], h.pts[(k + 1) % 4]));
          d = md * 2.2; // 小さい四角は少しだけ外側もつかめる
        }
      } else if (h.type === 'dot') d = Math.hypot(x - h.p.x, y - h.p.y) - h.r;
      else if (h.type === 'ring') {
        for (let k = 0; k < h.pts.length; k++) {
          const a = h.pts[k],
            b = h.pts[(k + 1) % h.pts.length];
          d = Math.min(d, distSeg(x, y, a, b) + (a.front && b.front ? 0 : 8)); // 奥側の半分は選びにくくする
        }
      }
      if (d <= tol) {
        const sc = h.pri * 1000 + d;
        if (sc < bs) {
          bs = sc;
          best = h;
        }
      }
    }
    return best;
  }
  const tolFor = (type) => (type === 'touch' ? CFG.hitPxTouch : type === 'pen' ? CFG.hitPxPen : CFG.hitPx);

  function startGizmoDrag(h, m, x, y) {
    const mask = [0, 0, 0];
    if (h.type === 'line' || (h.type === 'ring' && h.i >= 0)) mask[h.i] = 1;
    else if (h.type === 'quad') {
      mask[h.i] = 1;
      mask[h.j] = 1;
    }
    return beginSession(m.tool, { src: 'gizmo', handle: h.id, mask, x, y, Lw: m.Lw });
  }

  function drawGizmo(c, m) {
    const act = SES && SES.src === 'gizmo' ? SES.handle : null;
    const hot = act || V.hover;
    const coarse = isCoarse();
    const lw = coarse ? 4 : 3;
    for (const h of m.handles) {
      const isHot = hot === h.id;
      c.globalAlpha = act && act !== h.id ? 0.28 : 1;
      const col = isHot ? HOT : h.type === 'quad' ? COLS[h.k] : h.id === 'v' ? '#d8d8d8' : h.id === 'c' ? '#f2f2f2' : COLS[h.i];
      c.strokeStyle = col;
      c.fillStyle = col;
      c.lineWidth = lw;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      if (h.type === 'line') {
        const dx = h.b.x - h.a.x,
          dy = h.b.y - h.a.y;
        const l = Math.hypot(dx, dy) || 1;
        const ux = dx / l,
          uy = dy / l;
        if (h.cap === 'arrow') {
          const bx = h.b.x - ux * 15,
            by = h.b.y - uy * 15;
          c.beginPath();
          c.moveTo(h.a.x, h.a.y);
          c.lineTo(bx, by);
          c.stroke();
          c.beginPath();
          c.moveTo(h.b.x, h.b.y);
          c.lineTo(bx - uy * 7, by + ux * 7);
          c.lineTo(bx + uy * 7, by - ux * 7);
          c.closePath();
          c.fill();
        } else {
          c.beginPath();
          c.moveTo(h.a.x, h.a.y);
          c.lineTo(h.b.x, h.b.y);
          c.stroke();
          c.fillRect(h.b.x - 5.5, h.b.y - 5.5, 11, 11);
        }
      } else if (h.type === 'quad') {
        c.globalAlpha *= isHot ? 0.85 : 0.4;
        c.beginPath();
        h.pts.forEach((p, k) => (k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
        c.closePath();
        c.fill();
        c.globalAlpha = act && act !== h.id ? 0.28 : 1;
        c.lineWidth = 1.5;
        c.stroke();
      } else if (h.type === 'dot') {
        c.beginPath();
        c.arc(h.p.x, h.p.y, h.r - 1, 0, Math.PI * 2);
        c.globalAlpha *= 0.9;
        c.fill();
        c.globalAlpha = 1;
        c.lineWidth = 1.5;
        c.strokeStyle = '#000a';
        c.stroke();
      } else if (h.type === 'ring') {
        for (const front of [false, true]) {
          c.globalAlpha = (act && act !== h.id ? 0.28 : 1) * (front ? 1 : 0.3);
          c.lineWidth = front ? lw : 1.5;
          for (let k = 0; k < h.pts.length; k++) {
            const a = h.pts[k],
              b = h.pts[(k + 1) % h.pts.length];
            if ((a.front && b.front) !== front) continue;
            c.beginPath();
            c.moveTo(a.x, a.y);
            c.lineTo(b.x, b.y);
            c.stroke();
          }
        }
      }
    }
    c.globalAlpha = 1;
  }

  // キー操作で軸を固定しているときの目印(その軸の向きの色つき直線)
  function drawConstraint(c) {
    const s = SES;
    const idx = idxOf(s.mask);
    if (idx.length !== 1) return;
    const u = axisVec(idx[0]);
    const k = VW.dist * 6;
    const a = toScreen(s.pivot.clone().addScaledVector(u, -k));
    const b = toScreen(s.pivot.clone().addScaledVector(u, k));
    if (a.behind || b.behind) return;
    c.strokeStyle = COLS[idx[0]];
    c.globalAlpha = 0.85;
    c.lineWidth = 1.5;
    c.setLineDash([6, 4]);
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
  }

  function drawOverlay() {
    const c = V.ctx;
    c.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
    c.clearRect(0, 0, V.w, V.h);
    if (V.box) {
      const b = V.box;
      const x = Math.min(b.x0, b.x1),
        y = Math.min(b.y0, b.y1),
        w = Math.abs(b.x1 - b.x0),
        h = Math.abs(b.y1 - b.y0);
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(x, y, w, h);
      c.strokeStyle = 'rgba(255,255,255,0.85)';
      c.lineWidth = 1;
      c.setLineDash([5, 4]);
      c.strokeRect(x + 0.5, y + 0.5, w, h);
      c.setLineDash([]);
    }
    drawCursor3D(c);
    drawSnapMark(c);
    if (S.tool === 'knife') drawKnifePath(c);
    if (V.knife) {
      c.strokeStyle = '#ffe066';
      c.lineWidth = 2;
      c.setLineDash([6, 4]);
      c.beginPath();
      c.moveTo(V.knife.x0, V.knife.y0);
      c.lineTo(V.knife.x1, V.knife.y1);
      c.stroke();
      c.setLineDash([]);
    }
    if (S.tool === 'circle' && V.inside && !SCULPT && (V.hp !== 'touch' || CIRC)) drawCircleCursor(c);
    if (V.ring && EDIT) drawRing(c);
    if (SCULPT && V.inside && (V.hp !== 'touch' || SC.finger || STK)) drawBrushRing(c);
    if (SCULPT) drawMaskDots(c);
    if (SES && SES.src === 'key') drawConstraint(c);
    drawLockCursor(c);
    xOverlays(c);
    const m = gizmoModel();
    if (m) drawGizmo(c, m);
  }

  /* ---- 選択(クリック・ボックス) ---- */
  function clickPick(x, y, extend) {
    if (SCULPT) return;
    if (EDIT) return S.tool === 'loopcut' ? loopCutAt(x, y) : editClick(x, y, V.ptype, extend);
    mouseRay(x, y);
    const hits = V.ray.intersectObjects(selectableMeshes(), false);
    if (X.picks.size) {
      const pk = [...X.picks].filter(([, id]) => entry(id) && isVis(entry(id))).map(([o]) => o);
      for (const h of V.ray.intersectObjects(pk, true)) {
        for (let o = h.object; o; o = o.parent) {
          if (X.picks.has(o)) {
            h.pickId = X.picks.get(o);
            break;
          }
        }
        if (h.pickId != null) hits.push(h);
      }
      hits.sort((a, b) => a.distance - b.distance);
    }
    clickSelect(hits.length ? (hits[0].pickId != null ? hits[0].pickId : hits[0].object.userData.eid) : null, extend);
  }
  const selectableMeshes = () => O.list.filter((e) => isVis(e)).map((e) => e.mesh);
  function entryRect(e) {
    const T = global.THREE;
    e.mesh.updateMatrixWorld(true);
    if (!e.em.v.length) {
      const c = toScreen(wPos(e));
      return c.behind ? null : { x0: c.x - 10, y0: c.y - 10, x1: c.x + 10, y1: c.y + 10 };
    }
    if (!e.mesh.geometry.boundingBox) e.mesh.geometry.computeBoundingBox();
    const b = e.mesh.geometry.boundingBox;
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    let any = false;
    for (let i = 0; i < 8; i++) {
      const p = new T.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(e.mesh.matrixWorld);
      const s = toScreen(p);
      if (s.behind) continue;
      any = true;
      x0 = Math.min(x0, s.x);
      y0 = Math.min(y0, s.y);
      x1 = Math.max(x1, s.x);
      y1 = Math.max(y1, s.y);
    }
    return any ? { x0, y0, x1, y1 } : null;
  }
  function boxSelect(d, x, y, extend) {
    if (SCULPT) return;
    if (EDIT) return S.tool === 'loopcut' ? undefined : editBox(d, x, y, extend);
    const rx0 = Math.min(d.x0, x),
      rx1 = Math.max(d.x0, x),
      ry0 = Math.min(d.y0, y),
      ry1 = Math.max(d.y0, y);
    const hit = [];
    for (const e of O.list) {
      if (!isVis(e)) continue;
      const r = entryRect(e);
      if (r && r.x0 <= rx1 && r.x1 >= rx0 && r.y0 <= ry1 && r.y1 >= ry0) hit.push(e.id);
    }
    if (extend) {
      const ids = [...O.sel];
      for (const id of hit) if (!ids.includes(id)) ids.push(id);
      setSelection(ids, hit.length ? hit[hit.length - 1] : O.active);
    } else setSelection(hit, hit.length ? hit[hit.length - 1] : null);
  }

  /* ---- ポインター入力(マウス・ペン・タッチ) ----
     マウス: 左=ツール(選択/ギズモ)、中ボタン=回転、Shift+中=平行移動、Ctrl+中=ズーム、Alt+左=回転(中ボタンなし用)
     ペン  : ツール操作(選択/ギズモ)。視点は画面内のナビ切り替え、または指で
     指    : 1本=回転、2本=ピンチでズーム+平行移動、タップ=選択、ギズモの持ち手は指でも直接つかめる */
  const PT = new Map();
  let DR = null;
  const pxy = (e) => {
    const r = V.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function navDrag(k, dx, dy) {
    if (k === 'orbit') orbitBy(-dx * CFG.orbitSpeed, dy * CFG.orbitSpeed);
    else if (k === 'pan') panBy(dx, dy);
    else zoomBy(Math.exp(dy * 0.005));
  }

  function wireViewport() {
    const cv = V.canvas;
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    cv.addEventListener('pointerup', onUp);
    cv.addEventListener('pointercancel', onUp);
    document.addEventListener('pointerlockchange', onLockChange);
    cv.addEventListener('pointerleave', () => {
      V.inside = false;
      if (SCULPT && !STK) redrawOverlay();
      if (V.hover) {
        V.hover = null;
        invalidate();
      }
    });
    cv.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!ready()) return;
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 16;
        if (SES) {
          if (SES.edit && S.prop.on) setPropRadius(S.prop.r * Math.exp(-dy * 0.002));
          return;
        }
        if (S.tool === 'circle' && !SCULPT) {
          S.cr = clamp(S.cr * Math.exp(-dy * 0.002), 6, 400);
          invalidate();
          return;
        }
        if (e.shiftKey) panBy(0, -dy * 0.5);
        else zoomBy(Math.exp(dy * (e.ctrlKey ? 0.01 : 0.0015)));
      },
      { passive: false },
    );
  }

  function onDown(e) {
    if (!ready()) return;
    closeMenu();
    const p = pxy(e);
    V.mx = p.x;
    V.my = p.y;
    V.ptype = e.pointerType;
    V.hp = e.pointerType; // ロックの判定(タッチ・ペンでは使わない)より先に、いま触れたものの種類を記録する
    if (SES && SES.src === 'key') {
      e.preventDefault();
      if (e.pointerType === 'touch') {
        // 指: 触れただけでは確定しない。指を動かすと変形が進む(確定・取消は操作バーのボタン)
        SES.lx = p.x;
        SES.ly = p.y;
        DR = { kind: 'sesdrag', id: e.pointerId };
        return;
      }
      endSession(e.button !== 2);
      return;
    }
    if (DR && DR.kind !== 'pinch' && e.pointerType !== 'touch') {
      // 前のドラッグの終わり(pointerup)を取りこぼしていたときの立て直し
      if (SES) endSession(false);
      if (STK) sculptEnd(true);
      DR = null;
      V.box = null;
    }
    try {
      V.canvas.setPointerCapture(e.pointerId);
    } catch (_) {}
    PT.set(e.pointerId, { x: p.x, y: p.y });
    root.focus({ preventScroll: true });
    if (X.ptrFns.length && !S.nav && !e.altKey && (e.pointerType === 'touch' ? PT.size === 1 : e.button === 0)) {
      const h = xPtrDown(e, p);
      if (h) {
        e.preventDefault();
        DR = { kind: 'ext', id: e.pointerId, h };
        return;
      }
    }
    if (e.pointerType === 'touch') return onTouchDown(e, p);
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.pointerType === 'mouse' && e.button === 1) {
      e.preventDefault();
      DR = { kind: 'nav', nav: ctrl ? 'zoom' : e.shiftKey ? 'pan' : 'orbit', id: e.pointerId, lx: p.x, ly: p.y };
      return;
    }
    if (e.button === 2) {
      // 右ボタン: 動かさずに離すとコンテキストメニュー(ボックス選択待ちのときは中止)。Shift+右クリックは3Dカーソルを置く
      e.preventDefault();
      DR = { kind: 'rclick', id: e.pointerId, x0: p.x, y0: p.y, sh: e.shiftKey };
      return;
    }
    if (e.button !== 0) return;
    if (S.nav || e.altKey) {
      e.preventDefault();
      DR = { kind: 'nav', nav: S.nav && !e.altKey ? S.nav : ctrl ? 'zoom' : e.shiftKey ? 'pan' : 'orbit', id: e.pointerId, lx: p.x, ly: p.y, ac: e.altKey && !S.nav ? { x0: p.x, y0: p.y, sh: e.shiftKey || ctrl } : null };
      return;
    }
    if (SCULPT) {
      // スカルプト: 左ボタン・ペン = ブラシ(ストローク開始)。ブラシが当たらないところでは何も起きない
      if (sculptBegin(p.x, p.y, e)) {
        e.preventDefault();
        DR = { kind: 'sculpt', id: e.pointerId };
      }
      return;
    }
    if (S.tool === 'circle') {
      e.preventDefault();
      circleStart(e.shiftKey || ctrl);
      DR = { kind: 'circle', id: e.pointerId };
      circleApply(p.x, p.y);
      return;
    }
    if (EDIT && S.tool === 'knife') {
      e.preventDefault();
      DR = { kind: 'knife', id: e.pointerId, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      return;
    }
    const m = gizmoModel();
    if (m) {
      const h = pickHandle(m, p.x, p.y, tolFor(e.pointerType));
      if (h && startGizmoDrag(h, m, p.x, p.y)) {
        e.preventDefault();
        DR = { kind: 'gizmo', id: e.pointerId };
        return;
      }
    }
    DR = { kind: 'click', id: e.pointerId, x0: p.x, y0: p.y, box: BOXONCE, extend: e.shiftKey || ctrl || S.extend };
    BOXONCE = false;
  }

  function onTouchDown(e, p) {
    if (PT.size === 1) {
      if (SCULPT && SC.finger && !S.nav && sculptBegin(p.x, p.y, e)) {
        DR = { kind: 'sculpt', id: e.pointerId };
        return;
      }
      if (!S.nav) {
        const m = gizmoModel();
        if (m) {
          const h = pickHandle(m, p.x, p.y, CFG.hitPxTouch);
          if (h && startGizmoDrag(h, m, p.x, p.y)) {
            DR = { kind: 'gizmo', id: e.pointerId };
            return;
          }
        }
      }
      if (!S.nav && S.tool === 'circle') {
        circleStart(false);
        DR = { kind: 'circle', id: e.pointerId };
        circleApply(p.x, p.y);
        return;
      }
      if (!S.nav && EDIT && S.tool === 'knife') {
        DR = { kind: 'knife', id: e.pointerId, x0: p.x, y0: p.y, x1: p.x, y1: p.y };
        return;
      }
      if (BOXONCE && !S.nav) {
        // 範囲選択(操作バーの「範囲選択」): 次のドラッグを1回だけボックス選択にする
        BOXONCE = false;
        DR = { kind: 'click', id: e.pointerId, x0: p.x, y0: p.y, box: true, extend: S.extend };
        return;
      }
      const d1 = { kind: 'touch1', id: e.pointerId, nav: S.nav || 'orbit', x0: p.x, y0: p.y, lx: p.x, ly: p.y, t: performance.now(), moved: false, extend: S.extend, lp: 0 };
      DR = d1;
      // 長押し(動かさずに約0.55秒)でコンテキストメニュー(右クリックの代わり)
      if (!SCULPT && !S.nav)
        d1.lp = setTimeout(() => {
          d1.lp = 0;
          if (DR === d1 && !d1.moved && PT.size === 1) {
            d1.moved = true;
            openContextAt(d1.x0, d1.y0);
          }
        }, 550);
    } else if (PT.size === 2) {
      if (DR && DR.lp) clearTimeout(DR.lp);
      if (DR && DR.kind === 'sculpt') {
        sculptEnd(false); // 2本目の指が触れたら、いまの1本目のストロークは取り消して、視点操作(ピンチ)にする
        DR = null;
      }
      if (DR && DR.kind === 'gizmo') return; // 変形中に2本目の指が触れても無視する
      const [a, b] = [...PT.values()];
      DR = { kind: 'pinch', ld: Math.hypot(a.x - b.x, a.y - b.y), lmx: (a.x + b.x) / 2, lmy: (a.y + b.y) / 2 };
    }
  }

  function onMove(e) {
    if (!ready()) return;
    if (SES && SES.locked && document.pointerLockElement === V.canvas) {
      // ポインターロック中: 動いた量を足して、画面の外にも動かし続けられるようにする
      if (SES.lockSkip) {
        SES.lockSkip = false; // ロックした直後の1回目は、ブラウザによって大きく飛ぶことがあるので捨てる
        return;
      }
      V.vx += clamp(e.movementX || 0, -1500, 1500);
      V.vy += clamp(e.movementY || 0, -1500, 1500);
      V.hp = e.pointerType;
      sesMove(V.vx, V.vy, e);
      invalidate();
      return;
    }
    const p = pxy(e);
    V.mx = p.x;
    V.my = p.y;
    V.inside = true;
    V.hp = e.pointerType;
    if (SES && SES.src === 'key') {
      sesMove(p.x, p.y, e);
      return;
    }
    const pt = PT.get(e.pointerId);
    if (pt) {
      pt.x = p.x;
      pt.y = p.y;
    }
    if (!DR) {
      if (SCULPT && e.pointerType !== 'touch') redrawOverlay();
      if (S.tool === 'circle' && e.pointerType !== 'touch') invalidate();
      if (EDIT && S.tool === 'knife' && e.pointerType !== 'touch') {
        if (!KN) KN = { pts: [], hover: null };
        KN.hover = knifeSnap(p.x, p.y, e.shiftKey);
        invalidate();
      }
      if (e.pointerType !== 'touch' && EDIT && S.tool === 'loopcut') loopHover(p.x, p.y);
      if (e.pointerType !== 'touch') {
        const m = gizmoModel();
        const h = m ? pickHandle(m, p.x, p.y, tolFor(e.pointerType)) : null;
        const id = h ? h.id : null;
        if (id !== V.hover) {
          V.hover = id;
          V.canvas.style.cursor = id ? 'pointer' : '';
          invalidate();
        }
      }
      return;
    }
    if (DR.kind === 'ext') {
      if (DR.id === e.pointerId && DR.h.move) xtry('ポインター', DR.h.move, e, p);
      return;
    }
    if (DR.kind === 'pinch') {
      if (PT.size < 2) return;
      const [a, b] = [...PT.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2,
        my = (a.y + b.y) / 2;
      if (d > 1 && DR.ld > 1) zoomBy(DR.ld / d);
      panBy(mx - DR.lmx, my - DR.lmy);
      DR.ld = d;
      DR.lmx = mx;
      DR.lmy = my;
      return;
    }
    if (DR.id !== e.pointerId) return;
    if (DR.kind === 'gizmo' || DR.kind === 'sesdrag') sesMove(p.x, p.y, e);
    else if (DR.kind === 'sculpt') sculptMove(p.x, p.y, e);
    else if (DR.kind === 'circle') circleApply(p.x, p.y);
    else if (DR.kind === 'knife') {
      DR.x1 = p.x;
      DR.y1 = p.y;
      if (Math.hypot(p.x - DR.x0, p.y - DR.y0) > CFG.dragPx * 2) {
        V.knife = { x0: DR.x0, y0: DR.y0, x1: p.x, y1: p.y };
        invalidate();
      }
    } else if (DR.kind === 'nav') {
      if (DR.ac && Math.hypot(p.x - DR.ac.x0, p.y - DR.ac.y0) > CFG.tapPx) DR.ac = null;
      navDrag(DR.nav, p.x - DR.lx, p.y - DR.ly);
      DR.lx = p.x;
      DR.ly = p.y;
    } else if (DR.kind === 'touch1') {
      if (!DR.moved && Math.hypot(p.x - DR.x0, p.y - DR.y0) > CFG.tapPx) {
        DR.moved = true;
        if (DR.lp) clearTimeout(DR.lp);
      }
      if (DR.moved) navDrag(DR.nav, p.x - DR.lx, p.y - DR.ly);
      DR.lx = p.x;
      DR.ly = p.y;
    } else if (DR.kind === 'click') {
      if (!DR.box && Math.hypot(p.x - DR.x0, p.y - DR.y0) > CFG.dragPx) DR.box = true;
      if (DR.box) {
        V.box = { x0: DR.x0, y0: DR.y0, x1: p.x, y1: p.y };
        invalidate();
      }
    }
  }

  function onUp(e) {
    const p = pxy(e);
    PT.delete(e.pointerId);
    if (!DR) return;
    if (DR.kind === 'pinch') {
      if (PT.size < 2) DR = null;
      return;
    }
    if (DR.id !== e.pointerId) return;
    const d = DR;
    DR = null;
    if (d.lp) clearTimeout(d.lp);
    const cancel = e.type === 'pointercancel';
    if (d.kind === 'rclick') {
      if (!cancel && Math.hypot(p.x - d.x0, p.y - d.y0) <= CFG.dragPx) {
        if (d.sh && !SCULPT) placeCursorAt(p.x, p.y);
        else if (BOXONCE) {
          BOXONCE = false;
          setStatusTemp('ボックス選択を中止しました');
        } else if (S.tool === 'knife' && knifeCancel()) {
          setStatusTemp('ナイフ: 切る点を取り消しました');
        } else if (S.tool === 'circle' || S.tool === 'knife') {
          KN = null;
          S.tool = 'select';
          updateUI();
          invalidate();
        } else openContextAt(p.x, p.y);
      }
    } else if (d.kind === 'circle') circleEnd();
    else if (d.kind === 'knife') {
      V.knife = null;
      invalidate();
      if (!cancel) {
        if (Math.hypot(p.x - d.x0, p.y - d.y0) > CFG.dragPx * 2) knifeCut(d.x0, d.y0, p.x, p.y);
        else knifeClick(p.x, p.y, e.shiftKey);
      }
    } else if (d.kind === 'nav') {
      if (d.ac && EDIT && !cancel) altLoopSelect(p.x, p.y, d.ac.sh);
    } else if (d.kind === 'ext') {
      if (d.h.up) xtry('ポインター', d.h.up, e, p, cancel);
    } else if (d.kind === 'gizmo') endSession(!cancel);
    else if (d.kind === 'sculpt') sculptEnd(!cancel);
    else if (d.kind === 'click') {
      V.box = null;
      if (!cancel) {
        if (d.box) boxSelect(d, p.x, p.y, d.extend);
        else clickPick(p.x, p.y, d.extend);
      }
    } else if (d.kind === 'touch1' && !cancel && !d.moved && performance.now() - d.t < CFG.tapMs) {
      if (!xPtrTap(e, p)) clickPick(p.x, p.y, d.extend);
    }
    invalidate();
  }

  /* ---- キーボード ---- */
  function onKey(e) {
    if (!S.open || !root) return;
    const t = e.target;
    const field = t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable);
    if (field) return; // 入力欄では普通に文字を打てる(ほかの画面へは root 側で止めている)
    if (q('.te-ov')) return; // ダイアログ表示中はダイアログに任せる
    e.stopPropagation(); // 背後のエディターのショートカットへ渡さない
    if (e.type === 'keyup' || !ready()) return;
    const c = e.code;
    const ctrl = e.ctrlKey || e.metaKey;
    if (STK && c === 'Escape') {
      sculptEnd(false); // 描いている途中の Esc は、そのストロークを取り消す
      DR = null;
      e.preventDefault();
      return;
    }
    if (SES) {
      if (sesKey(e)) e.preventDefault();
      return;
    }
    if (MENU && e.key === 'Escape') {
      closeMenu();
      e.preventDefault();
      return;
    }
    if (xKeyRun(e, 'pre')) {
      e.preventDefault();
      return;
    }
    let used = true;
    if (c === 'Tab' && e.shiftKey && !ctrl && !e.altKey) {
      e.preventDefault();
      return SCULPT ? exitSculpt() : enterSculpt();
    }
    if (c === 'Tab' && !ctrl && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      return EDIT ? exitEdit() : SCULPT ? exitSculpt() : enterEdit();
    }
    if (ctrl && c === 'KeyZ') (e.shiftKey ? redo : undo)();
    else if (ctrl && c === 'KeyY') redo();
    else if (SCULPT && sculptKey(e, c, ctrl)) used = true;
    else if (EDIT && editKey(e, c, ctrl)) used = true;
    else if (blenderKey(e, c, ctrl)) used = true;
    else if (ctrl && c === 'KeyI') invertSel();
    else if (ctrl && !c.startsWith('Numpad')) used = false; // Ctrl+C など、ブラウザの動きは邪魔しない
    else if (e.altKey && c === 'KeyA') setSelection([], null);
    else if (e.altKey && c === 'KeyH') showAll();
    else if (e.shiftKey && c === 'KeyA') openAddMenuAtPointer();
    else if (e.shiftKey && c === 'KeyD') {
      if (duplicateSel()) startKeyTransform('move');
    } else if (e.shiftKey && c === 'KeyH') hideSel(true);
    else if (c === 'KeyA') selectAll();
    else if (c === 'KeyH') hideSel(false);
    else if (c === 'KeyG') startKeyTransform('move');
    else if (c === 'KeyR') startKeyTransform('rotate');
    else if (c === 'KeyS') startKeyTransform('scale');
    else if (c === 'KeyX' || c === 'Delete') {
      if (!deleteSel()) setStatusTemp('削除するオブジェクトを選んでください');
    } else if (c === 'Numpad1') applyViewKey(ctrl ? 'back' : 'front');
    else if (c === 'Numpad3') applyViewKey(ctrl ? 'left' : 'right');
    else if (c === 'Numpad7') applyViewKey(ctrl ? 'bottom' : 'top');
    else if (c === 'Numpad5') toggleOrtho();
    else if (c === 'NumpadDecimal') frameObjects(true);
    else if (c === 'Home') frameObjects(false);
    else if (c === 'Numpad4') orbitBy(-Math.PI / 12, 0);
    else if (c === 'Numpad6') orbitBy(Math.PI / 12, 0);
    else if (c === 'Numpad8') orbitBy(0, Math.PI / 12);
    else if (c === 'Numpad2') orbitBy(0, -Math.PI / 12);
    else if (c === 'NumpadAdd') zoomBy(0.8);
    else if (c === 'NumpadSubtract') zoomBy(1.25);
    else used = xKeyRun(e, 'post');
    if (used) e.preventDefault();
  }

  /* ============================ 8b. Blender互換の操作(右クリックメニュー・追加キー) ============================ */
  // 右クリック(タッチは長押し)でコンテキストメニュー、F2 名前変更、Alt+G/R/S クリア、B ボックス選択、Z 表示メニュー、
  // Ctrl+Tab モードメニュー、N / T パネル、テンキー / ローカルビュー、Ctrl+テンキー 平行移動、Shift+C 全体表示。
  let LV = null; // ローカルビュー(元の表示状態)
  let BOXONCE = false; // B キー: 次のドラッグを1回だけボックス選択にする
  const hasObjSel = () => !EDIT && !SCULPT && selEntries().length > 0;
  function renameActive() {
    if (EDIT || SCULPT) return editBlocked();
    const a = activeEntry();
    if (!a) return setStatusTemp('名前を変えるオブジェクトを選んでください');
    const find = () => q(`.te-ol .te-row[data-id="${a.id}"]`);
    let row = find();
    if (!row || !row.offsetParent) {
      const tb = q('[data-tab="outliner"]');
      if (tb) tb.click();
      renderOutliner();
      row = find();
    }
    if (row) beginRename(row, a.id);
  }
  function clearTransform(k) {
    if (EDIT || SCULPT) return editBlocked();
    const ents = selEntries();
    if (!ents.length) return setStatusTemp('オブジェクトを選んでください');
    for (const e of ents) {
      if (k === 'p') e.mesh.position.set(0, 0, 0);
      else if (k === 'r') e.mesh.quaternion.set(0, 0, 0, 1);
      else e.mesh.scale.set(1, 1, 1);
    }
    updateUI();
    invalidate();
    commit({ p: '位置をクリア', r: '回転をクリア', s: '拡大縮小をクリア' }[k]);
  }
  function toggleLocalView() {
    if (EDIT || SCULPT) return editBlocked();
    if (LV && ![...LV.keys()].some((id) => entry(id))) LV = null;
    if (LV) {
      for (const [id, v] of LV) {
        const e = entry(id);
        if (e) e.mesh.visible = v;
      }
      LV = null;
      refreshOutlines();
      updateUI();
      invalidate();
      commit('ローカルビューを終了');
      frameObjects(false);
      return;
    }
    if (!selEntries().length) return setStatusTemp('ローカルビューにするオブジェクトを選んでください');
    LV = new Map(O.list.map((e) => [e.id, e.mesh.visible]));
    for (const e of O.list) if (!O.sel.has(e.id)) e.mesh.visible = false;
    setSelection([...O.sel], O.active);
    refreshOutlines();
    updateUI();
    invalidate();
    commit('ローカルビュー');
    frameObjects(true);
  }
  function togglePanel(which) {
    const cls = which === 'N' ? 'te-hideN' : 'te-hideT';
    root.classList.toggle(cls);
    setStatusTemp(which === 'N' ? (root.classList.contains(cls) ? 'サイドパネルを隠しました(N で戻る)' : 'サイドパネルを表示しました') : root.classList.contains(cls) ? 'ツールバーを隠しました(T で戻る)' : 'ツールバーを表示しました');
    invalidate();
  }
  const renderApi = () => (global.PaintThree && global.PaintThree.render && typeof global.PaintThree.render.mode === 'function' ? global.PaintThree.render : null);
  const shadeMenuItems = () => {
    const rd = renderApi();
    const cur = rd ? rd.mode() : 'solid';
    const items = [{ label: 'ワイヤーフレーム', key: '', check: S.wire, act: () => setWire(!S.wire) }];
    if (rd)
      items.push(
        { sep: 1 },
        { label: 'ソリッド', check: cur === 'solid', act: () => rd.mode('solid') },
        { label: 'マテリアルプレビュー', check: cur === 'material', act: () => rd.mode('material') },
        { label: 'レンダー', check: cur === 'render', act: () => rd.mode('render') },
      );
    items.push({ sep: 1 }, { label: 'X線(透過表示)', key: 'Alt+Z', check: S.xray, act: () => setXray(!S.xray) }, { label: 'グリッド', check: S.grid, act: () => setGrid(!S.grid) });
    return items;
  };
  const modeMenuItems = () => [
    { label: 'オブジェクトモード', key: 'Tab', check: !EDIT && !SCULPT, act: () => (EDIT ? exitEdit() : SCULPT ? exitSculpt() : 0) },
    { label: '編集モード', key: 'Tab', check: !!EDIT, act: () => (EDIT ? 0 : enterEdit()), disabled: !activeEntry() },
    { label: 'スカルプトモード', key: 'Shift+Tab', check: !!SCULPT, act: () => (SCULPT ? 0 : enterSculpt()), disabled: !activeEntry() },
  ];
  const objectContextItems = () => {
    const has = hasObjSel();
    const a = activeEntry();
    return [
      { label: '移動', key: 'G', act: () => startKeyTransform('move'), disabled: !has },
      { label: '回転', key: 'R', act: () => startKeyTransform('rotate'), disabled: !has },
      { label: '拡大縮小', key: 'S', act: () => startKeyTransform('scale'), disabled: !has },
      { sep: 1 },
      { label: '複製', key: 'Shift+D', act: () => duplicateSel() && startKeyTransform('move'), disabled: !has },
      { label: '削除', key: 'X', act: deleteSel, disabled: !has },
      { label: '名前を変更', key: 'F2', act: renameActive, disabled: !a },
      { sep: 1 },
      { label: '非表示', key: 'H', act: () => hideSel(false), disabled: !has },
      { label: '選択以外を非表示', key: 'Shift+H', act: () => hideSel(true), disabled: !has },
      { label: 'すべて表示', key: 'Alt+H', act: showAll },
      { label: 'ローカルビュー', key: 'テンキー /', check: !!LV, act: toggleLocalView },
      { sep: 1 },
      { label: '統合', key: 'Ctrl+J', act: joinSel, disabled: selEntries().filter(isMeshObj).length < 2 },
      { label: 'トランスフォームを適用', key: 'Ctrl+A', sub: applyItems(), disabled: !has },
      { label: '原点を設定', sub: originItems(), disabled: !has },
      { label: 'スナップ・3Dカーソル', key: 'Shift+S', sub: snapItems() },
      { sep: 1 },
      { label: '位置をクリア', key: 'Alt+G', act: () => clearTransform('p'), disabled: !has },
      { label: '回転をクリア', key: 'Alt+R', act: () => clearTransform('r'), disabled: !has },
      { label: '拡大縮小をクリア', key: 'Alt+S', act: () => clearTransform('s'), disabled: !has },
      { sep: 1 },
      { label: '追加', key: 'Shift+A', act: openAddMenuAtPointer },
      { label: '編集モードに入る', key: 'Tab', act: enterEdit, disabled: !a },
      { label: 'スカルプトモードに入る', key: 'Shift+Tab', act: enterSculpt, disabled: !a },
    ];
  };
  const editVertexItems = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: '中心で結合', key: 'M', act: A.mergeC },
      { label: '崩壊', act: A.mergeK },
      { label: '距離で結合', act: A.mergeD },
      { sep: 1 },
      { label: '面を作成', key: 'F', act: A.fill },
      { label: '頂点を溶解', key: 'Ctrl+X', act: A.disV },
      { label: '頂点を削除', act: A.delV },
      { label: '頂点をなめらかに', act: A.smooth },
      { label: '頂点を接続', key: 'J', act: A.connect },
      { label: '縮小/拡大(法線方向)', key: 'Alt+S', act: A.shrink },
      { label: '平坦化', act: A.flatten },
      { label: '球状にする', act: A.tosphere },
    ];
  };
  const editEdgeItems = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: '押し出し', key: 'E', act: () => A.extrude(false) },
      { label: 'ループカット', key: 'Ctrl+R', act: () => ((S.tool = 'loopcut'), updateUI(), invalidate()) },
      { label: 'ベベル', key: 'Ctrl+B', act: A.bevel },
      { label: 'ブリッジ', act: A.bridge },
      { label: '辺を細分化', act: A.subedges },
      { label: '回転押し出し(スピン)', act: A.spin },
      { label: '辺ループ(選んだ辺から)', act: () => editSelOp('loop') },
      { label: '辺リング(選んだ辺から)', act: () => editSelOp('ring') },
      { sep: 1 },
      ...edgeAttrItems(),
      { sep: 1 },
      { label: '面を作成', key: 'F', act: A.fill },
      { label: '辺を溶解', act: A.disE },
      { label: '辺を削除', act: A.delE },
    ];
  };
  const editFaceItems = () => {
    const A = EDIT_ACTIONS;
    return [
      { label: '押し出し', key: 'E', act: () => A.extrude(false) },
      { label: '差し込み', key: 'I', act: A.inset },
      { label: '面を分割', act: A.subdivide },
      { label: '三角化', act: A.tri },
      { sep: 1 },
      { label: '面を反転', act: A.flip },
      { label: '法線を外向きに', key: 'Shift+N', act: A.recalc },
      { label: 'スムーズシェード', act: A.smoothShade },
      { label: 'フラットシェード', act: A.flatShade },
      { sep: 1 },
      { label: '個別に押し出し', key: 'Alt+E', act: A.extrudeIndiv },
      { label: 'ソリッド化', act: A.solidify },
      { label: 'ポーク', act: A.poke },
      { label: '三角形を四角形に', key: 'Alt+J', act: A.quads },
      { label: '分割(切り離し)', key: 'Y', act: A.split },
      { label: '穴をふさぐ', key: 'Alt+F', act: A.fillholes },
      { label: '選択した面を分離', key: 'P', act: A.separate },
      { label: '面を溶解', act: A.disF },
      { label: '面を削除', act: A.delF },
    ];
  };
  const editContextItems = () => {
    const md = S.smode;
    const A = EDIT_ACTIONS;
    return [
      { label: '頂点選択', key: '1', check: md === 'v', act: () => setSMode('v') },
      { label: '辺選択', key: '2', check: md === 'e', act: () => setSMode('e') },
      { label: '面選択', key: '3', check: md === 'f', act: () => setSMode('f') },
      { sep: 1 },
      { label: '押し出し', key: 'E', act: () => A.extrude(false) },
      { label: '差し込み', key: 'I', act: A.inset },
      { label: 'ループカット', key: 'Ctrl+R', act: () => ((S.tool = 'loopcut'), updateUI(), invalidate()) },
      { label: 'ベベル', key: 'Ctrl+B', act: A.bevel },
      { label: 'ナイフ', key: 'K', act: () => ((S.tool = 'knife'), updateUI(), invalidate()) },
      { sep: 1 },
      { label: '複製', key: 'Shift+D', act: () => A.duplicate(true) },
      { label: '面を作成', key: 'F', act: A.fill },
      { label: '分離…', key: 'P', act: () => openItemsAtPointer(separateItems()) },
      { sep: 1 },
      { label: '削除…', key: 'X', act: () => openItemsAtPointer(deleteItems()) },
      { label: '溶解…', key: 'Ctrl+X', act: () => openItemsAtPointer(dissolveItems()) },
      { label: '結合…', key: 'M', act: () => openItemsAtPointer(mergeItems()) },
      { sep: 1 },
      { label: '隠す', key: 'H', act: A.hide },
      { label: 'すべて表示', key: 'Alt+H', act: A.reveal },
      { sep: 1 },
      { label: md === 'v' ? '頂点のメニュー…' : md === 'e' ? '辺のメニュー…' : '面のメニュー…', key: md === 'v' ? 'Ctrl+V' : md === 'e' ? 'Ctrl+E' : 'Ctrl+F', act: () => openItemsAtPointer(md === 'v' ? editVertexItems() : md === 'e' ? editEdgeItems() : editFaceItems()) },
    ];
  };
  // コンテキストメニュー(x, y はビューポート内の座標)。他のモジュールは ext.ui.menu.add('context', …) で項目を足せる
  function openContextAt(x, y) {
    if (!ready() || SES) return;
    const r = V.canvas.getBoundingClientRect();
    V.mx = x;
    V.my = y;
    const base = SCULPT ? menuItemsBase('sculpt') : EDIT ? editContextItems() : objectContextItems();
    openMenu(xMenuItems('context', base), r.left + x, r.top + y);
  }

  // ---- 円選択(C): 円の中の要素を、なぞって選ぶ(Shift / Ctrl を押しながらで選択解除) ----
  let CIRC = null;
  function circleStart(remove) {
    const E = EDIT ? editEntry() : null;
    CIRC = { remove, E, pj: E ? projVerts(E) : null, dm: E && !S.xray ? depthMap(E) : null, changed: false };
  }
  function circleApply(x, y) {
    if (!CIRC) return;
    const r = S.cr;
    const inC = (sx, sy) => Math.hypot(sx - x, sy - y) <= r;
    const E = CIRC.E;
    if (E) {
      const m = E.em, pj = CIRC.pj, dm = CIRC.dm;
      const es = copyES(E.es);
      const set = primarySet(es);
      const put = (id) => {
        if (CIRC.remove ? set.delete(id) : !set.has(id) && (set.add(id), true)) CIRC.changed = true;
      };
      if (S.smode === 'v') m.v.forEach((_, i) => pj.ok[i] && inC(pj.sx[i], pj.sy[i]) && seen(dm, pj.sx[i], pj.sy[i], pj.d[i]) && put(i));
      else if (S.smode === 'e') {
        for (const e of topo(m).edges.values()) {
          if (!pj.ok[e.a] || !pj.ok[e.b]) continue;
          const mx = (pj.sx[e.a] + pj.sx[e.b]) / 2, my = (pj.sy[e.a] + pj.sy[e.b]) / 2;
          if (inC(mx, my) && seen(dm, mx, my, (pj.d[e.a] + pj.d[e.b]) / 2)) put(e.k);
        }
      } else {
        const T = global.THREE;
        const mv = new T.Matrix4().multiplyMatrices(V.cam.matrixWorldInverse, E.mesh.matrixWorld);
        m.f.forEach((_, fi) => {
          if (isHid(m, fi)) return;
          const c = new T.Vector3(...faceCenter(m, fi));
          const vp = c.clone().applyMatrix4(mv);
          const sc = toScreen(c.clone().applyMatrix4(E.mesh.matrixWorld));
          if (!sc.behind && inC(sc.x, sc.y) && seen(dm, sc.x, sc.y, -vp.z)) put(fi);
        });
      }
      if (CIRC.changed) {
        E.es = stripHidden(m, flushSel(m, es, S.smode));
        LAST = null;
        rebuildOverlay(E);
        invalidate();
      }
      return;
    }
    const T = global.THREE;
    const ids = new Set(O.sel);
    let act = O.active;
    for (const e of O.list) {
      if (!isVis(e)) continue;
      const sc = toScreen(new T.Vector3().setFromMatrixPosition(e.mesh.matrixWorld));
      if (sc.behind || !inC(sc.x, sc.y)) continue;
      if (CIRC.remove ? ids.delete(e.id) : !ids.has(e.id) && (ids.add(e.id), true)) {
        CIRC.changed = true;
        if (!CIRC.remove) act = e.id;
      }
    }
    if (CIRC.changed) {
      if (!ids.has(act)) act = [...ids][0] ?? null;
      setSelection([...ids], act);
    }
  }
  function circleEnd() {
    if (CIRC && CIRC.changed) {
      updateUI();
      commit('円選択');
    }
    CIRC = null;
  }
  function drawCircleCursor(c) {
    c.strokeStyle = 'rgba(255,255,255,.9)';
    c.lineWidth = 1.5;
    c.setLineDash([4, 3]);
    c.beginPath();
    c.arc(V.mx, V.my, S.cr, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }

  // ---- ナイフ(点から点): クリックで切る点を順に打ち、Enter で確定する。点は辺・頂点に吸着する ----
  let KN = null; // { pts: [点], hover: 点 | null }。点 = { v } か { a, b, t }
  const knHit = (h) => {
    const E = editEntry();
    const T = global.THREE;
    const q = h.v != null ? E.em.v[h.v] : h.p ? h.p : lerp3(E.em.v[h.a], E.em.v[h.b], h.t);
    return new T.Vector3(q[0], q[1], q[2]).applyMatrix4(E.mesh.matrixWorld);
  };
  // 画面の (x, y) の近くで、いちばん近い頂点(近ければ)か辺の点を返す。面の上なら、その面の頂点と辺から選ぶ。
  // 面がなくても(輪郭の辺のすぐ外など)、見えている辺が近ければそこに吸着する
  function knifeSnap(x, y, free) {
    const E = editEntry();
    if (!E) return null;
    E.mesh.updateMatrixWorld(true);
    mouseRay(x, y);
    const hits = V.ray.intersectObject(E.mesh, false);
    const T = global.THREE;
    const touch = V.ptype === 'touch';
    const rv = touch ? 18 : 9, re = touch ? 30 : 16;
    const reSnap = touch ? 14 : 7; // 面の上では、辺にこれより近いときだけ辺に吸着する(Shift を押している間は吸着しない)
    const m = E.em;
    let verts, edges, fi = null;
    const pj = projVerts(E);
    const dm = S.xray ? null : depthMap(E);
    if (hits.length) {
      fi = E.tri[hits[0].faceIndex];
      const f = m.f[fi];
      verts = f.slice();
      edges = f.map((v, j) => [v, f[(j + 1) % f.length]]);
    } else {
      verts = [];
      m.v.forEach((_, i) => pj.ok[i] && Math.hypot(pj.sx[i] - x, pj.sy[i] - y) <= rv && seen(dm, pj.sx[i], pj.sy[i], pj.d[i]) && verts.push(i));
      edges = [];
      for (const ed of topo(m).edges.values()) {
        if (!pj.ok[ed.a] || !pj.ok[ed.b]) continue;
        const ax = pj.sx[ed.a], ay = pj.sy[ed.a], bx = pj.sx[ed.b], by = pj.sy[ed.b];
        const L2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const u = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L2, 0, 1);
        const sx = ax + (bx - ax) * u, sy = ay + (by - ay) * u;
        if (Math.hypot(sx - x, sy - y) <= re && seen(dm, sx, sy, pj.d[ed.a] + (pj.d[ed.b] - pj.d[ed.a]) * u)) edges.push([ed.a, ed.b]);
      }
    }
    let best = null;
    for (const v of verts) {
      const sc = toScreen(new T.Vector3(...m.v[v]).applyMatrix4(E.mesh.matrixWorld));
      const d = Math.hypot(sc.x - x, sc.y - y);
      if (d <= rv && (!best || d < best.d)) best = { d, h: { v, fi } };
    }
    if (best && !free) return best.h;
    for (const [a, b] of edges) {
      const Wa = new T.Vector3(...m.v[a]).applyMatrix4(E.mesh.matrixWorld), Wb = new T.Vector3(...m.v[b]).applyMatrix4(E.mesh.matrixWorld);
      const dist = (t2) => {
        const sc = toScreen(Wa.clone().lerp(Wb, t2));
        return Math.hypot(sc.x - x, sc.y - y);
      };
      let bt = 0, bd = Infinity;
      for (let k = 0; k <= 32; k++) {
        const d = dist(k / 32);
        if (d < bd) (bd = d), (bt = k / 32);
      }
      let lo = Math.max(0, bt - 1 / 32), hi = Math.min(1, bt + 1 / 32);
      for (let k = 0; k < 18; k++) {
        const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
        if (dist(m1) < dist(m2)) hi = m2;
        else lo = m1;
      }
      bt = (lo + hi) / 2;
      bd = dist(bt);
      if (fi == null && bd > re) continue;
      if (!best || bd < best.d) best = { d: bd, h: { a, b, t: bt, fi } };
    }
    if (fi != null && (free || !best || best.d > reSnap)) {
      // 面の中の点: クリックした場所そのもの(辺・頂点に近くなければ吸着しない)
      const lp = E.mesh.worldToLocal(hits[0].point.clone());
      return { f: fi, p: [lp.x, lp.y, lp.z] };
    }
    return best ? best.h : null;
  }
  const knSame = (p, q) => {
    const A = toScreen(knHit(p)), B = toScreen(knHit(q));
    return Math.hypot(A.x - B.x, A.y - B.y) < 6;
  };
  function knifeClick(x, y, free) {
    if (!EDIT) return;
    const h = knifeSnap(x, y, free);
    if (!h) return setStatusTemp('ナイフ: メッシュの上をクリックして、切る点を打ってください');
    if (!KN) KN = { pts: [], hover: null };
    const last = KN.pts[KN.pts.length - 1];
    if (last && knSame(last, h)) return knifeConfirm();
    KN.pts.push(h);
    invalidate();
    setStatusTemp(`ナイフ: 点 ${KN.pts.length} 個。続けてクリック / 最後の点をもう一度クリック・Enter で確定 / Backspace で1つ戻る / Esc・右クリックで取り消し`);
  }
  function knifeCancel() {
    const had = KN && KN.pts.length;
    KN = null;
    invalidate();
    return !!had;
  }
  // 点の並びを、間の面をたどって「切り口の点」のくり返しに直し、切る
  function knifeConfirm() {
    const E = editEntry();
    const pts = KN ? KN.pts : [];
    if (!E || pts.length < 2) return setStatusTemp('ナイフ: 点を2つ以上打ってから確定してください');
    const T = global.THREE;
    const t = topo(E.em);
    const facesOf = (h) => (h.v != null ? t.vf[h.v] : h.f != null ? [h.f] : t.edges.get(ek(h.a, h.b)).fs);
    const dm = S.xray ? null : depthMap(E);
    const mv = new T.Matrix4().multiplyMatrices(V.cam.matrixWorldInverse, E.mesh.matrixWorld);
    const inv = new T.Matrix4().copy(E.mesh.matrixWorld).invert();
    const sc = pts.map((h) => toScreen(knHit(h)));
    const path = [{ ...pts[0] }];
    for (let i = 1; i < pts.length; i++) {
      const A = pts[i - 1], B = pts[i];
      const fa = new Set(facesOf(A));
      if (!facesOf(B).some((f) => fa.has(f))) {
        // 同じ面にない: 画面で A と B を結ぶ線の平面で、間の辺(頂点)をたどる
        const [a0, b0] = [sc[i - 1], sc[i]];
        const L2 = (b0.x - a0.x) ** 2 + (b0.y - a0.y) ** 2;
        if (L2 < 4) return setStatusTemp('ナイフ: 点どうしが近すぎます');
        mouseRay(a0.x, a0.y);
        const o0 = V.ray.ray.origin.clone(), d0 = V.ray.ray.direction.clone();
        mouseRay(b0.x, b0.y);
        const o1 = V.ray.ray.origin.clone(), d1 = V.ray.ray.direction.clone();
        const P0 = o0.clone().add(d0).applyMatrix4(inv), P1 = o1.clone().add(d1).applyMatrix4(inv), P2 = o0.clone().add(d0.clone().multiplyScalar(2)).applyMatrix4(inv);
        const n = P1.clone().sub(P0).cross(P2.clone().sub(P0));
        if (n.length() < 1e-12) return;
        n.normalize();
        const dd = n.dot(P0);
        const side = (q) => n.x * q[0] + n.y * q[1] + n.z * q[2] - dd;
        const info = (q) => {
          const w = new T.Vector3(q[0], q[1], q[2]).applyMatrix4(E.mesh.matrixWorld);
          const s2 = toScreen(w);
          const u = ((s2.x - a0.x) * (b0.x - a0.x) + (s2.y - a0.y) * (b0.y - a0.y)) / L2;
          return { u, ok: !s2.behind && u > -0.001 && u < 1.001, near: false };
        };
        // 端の点そのもの(A・B が乗っている辺や頂点)は、途中の点に数えない
        const skipE = new Set([A, B].filter((h) => h.v == null && h.f == null).map((h) => ek(h.a, h.b)));
        const skipV = new Set([A, B].filter((h) => h.v != null).map((h) => h.v));
        // 平面と交わる辺(と平面の上にある頂点)を集め、A から面のつながりをたどって B までの順番に並べる
        const cands = [];
        for (const e of t.edges.values()) {
          const sa = side(E.em.v[e.a]), sb = side(E.em.v[e.b]);
          if (!((sa > 1e-9 && sb < -1e-9) || (sa < -1e-9 && sb > 1e-9))) continue;
          if (skipE.has(e.k)) continue;
          const tt = sa / (sa - sb);
          const inf = info(lerp3(E.em.v[e.a], E.em.v[e.b], tt));
          if (inf.ok) cands.push({ u: inf.u, pt: { a: e.a, b: e.b, t: tt }, faces: e.fs });
        }
        E.em.v.forEach((q, vi) => {
          if (Math.abs(side(q)) > 1e-9 || skipV.has(vi)) return;
          const inf = info(q);
          if (inf.ok) cands.push({ u: inf.u, pt: { v: vi }, faces: t.vf[vi] });
        });
        const fb = new Set(facesOf(B));
        let curF = new Set(fa), curU = 0;
        const used = new Set();
        for (let guard = 0; guard < 100000; guard++) {
          if ([...curF].some((f) => fb.has(f))) break;
          let nx = null;
          for (const c of cands) if (!used.has(c) && c.u > curU + 1e-9 && c.faces.some((f) => curF.has(f)) && (!nx || c.u < nx.u)) nx = c;
          if (!nx) return setStatusTemp('ナイフ: この2点の間の面をたどれませんでした。点を近づけて打ち直してください');
          used.add(nx);
          path.push(nx.pt);
          curF = new Set(nx.faces);
          curU = nx.u;
        }
      }
      path.push({ ...B });
    }
    // 端の点が面の中にあるときは、そこで行き止まりにせず、切り口の向きのまま面の縁まで延ばして面を分ける
    const posOf = (h) => (h.v != null ? E.em.v[h.v] : h.p ? h.p : lerp3(E.em.v[h.a], E.em.v[h.b], h.t));
    const extend = (P, from) => {
      const F = E.em.f[P.f];
      const nrm = faceNormal(E.em, P.f);
      const d3 = sub3(P.p, posOf(from));
      if (len3(d3) < 1e-12) return null;
      let ux = sub3(E.em.v[F[1]], E.em.v[F[0]]);
      ux = norm3(sub3(ux, mul3(nrm, dot3(ux, nrm))));
      const uy = cross3(nrm, ux);
      const to2 = (q) => {
        const r = sub3(q, P.p);
        return [dot3(r, ux), dot3(r, uy)];
      };
      const d = [dot3(d3, ux), dot3(d3, uy)];
      const cr = (a, b) => a[0] * b[1] - a[1] * b[0];
      let best = null;
      for (let j = 0; j < F.length; j++) {
        const a = F[j], b = F[(j + 1) % F.length];
        const A2 = to2(E.em.v[a]), B2 = to2(E.em.v[b]);
        const e2 = [B2[0] - A2[0], B2[1] - A2[1]];
        const den = cr(d, e2);
        if (Math.abs(den) < 1e-12) continue;
        const sS = cr(A2, e2) / den, tT = cr(A2, d) / den;
        if (sS > 1e-9 && tT >= -1e-9 && tT <= 1 + 1e-9 && (!best || sS < best.s)) best = { s: sS, a, b, t: clamp(tT, 0, 1) };
      }
      if (!best) return null;
      if (best.t < 1e-6) return { v: best.a };
      if (best.t > 1 - 1e-6) return { v: best.b };
      return { a: best.a, b: best.b, t: best.t };
    };
    if (path.length >= 2) {
      const first = path[0], last = path[path.length - 1];
      if (last.f != null) {
        const x = extend(last, path[path.length - 2]);
        if (x) path.push(x);
      }
      if (first.f != null) {
        const x = extend(first, path[1]);
        if (x) path.unshift(x);
      }
    }
    const front = (fi) => {
      const nl = faceNormal(E.em, fi);
      const nw = new T.Vector3(nl[0], nl[1], nl[2]).transformDirection(E.mesh.matrixWorld);
      const c = new T.Vector3(...faceCenter(E.em, fi)).applyMatrix4(E.mesh.matrixWorld);
      return nw.dot(dirToCam(c)) > 0;
    };
    KN = null;
    invalidate();
    doOp('knifepath', { path, front });
  }
  function drawKnifePath(c) {
    if (!KN || !EDIT) return;
    const P = KN.pts.map((h) => toScreen(knHit(h)));
    c.strokeStyle = '#ffe066';
    c.fillStyle = '#ffe066';
    c.lineWidth = 2;
    c.beginPath();
    P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)));
    c.stroke();
    for (const q of P) {
      c.beginPath();
      c.arc(q.x, q.y, 4.5, 0, Math.PI * 2);
      c.fill();
    }
    if (KN.hover && V.hp !== 'touch') {
      const hv = toScreen(knHit(KN.hover));
      c.strokeStyle = '#7CFC9A';
      c.setLineDash([5, 4]);
      if (P.length) {
        c.beginPath();
        c.moveTo(P[P.length - 1].x, P[P.length - 1].y);
        c.lineTo(hv.x, hv.y);
        c.stroke();
      }
      c.setLineDash([]);
      c.beginPath();
      c.arc(hv.x, hv.y, 6, 0, Math.PI * 2);
      c.stroke();
    }
  }
  // ---- ナイフ(K): 画面にドラッグした線で、見えている面を切る ----
  function knifeCut(x0, y0, x1, y1) {
    const E = EDIT ? editEntry() : null;
    if (!E || Math.hypot(x1 - x0, y1 - y0) < 8) return;
    const T = global.THREE;
    E.mesh.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(E.mesh.matrixWorld).invert();
    mouseRay(x0, y0);
    const o0 = V.ray.ray.origin.clone(), d0 = V.ray.ray.direction.clone();
    mouseRay(x1, y1);
    const o1 = V.ray.ray.origin.clone(), d1 = V.ray.ray.direction.clone();
    const P0 = o0.clone().add(d0).applyMatrix4(inv);
    const P1 = o1.clone().add(d1).applyMatrix4(inv);
    const P2 = o0.clone().add(d0.clone().multiplyScalar(2)).applyMatrix4(inv);
    const n = P1.clone().sub(P0).cross(P2.clone().sub(P0));
    if (n.length() < 1e-12) return;
    n.normalize();
    const dm = S.xray ? null : depthMap(E);
    const mv = new T.Matrix4().multiplyMatrices(V.cam.matrixWorldInverse, E.mesh.matrixWorld);
    const L2 = (x1 - x0) ** 2 + (y1 - y0) ** 2;
    const ok = (q) => {
      const w = new T.Vector3(q[0], q[1], q[2]).applyMatrix4(E.mesh.matrixWorld);
      const sc = toScreen(w);
      if (sc.behind) return false;
      const u = ((sc.x - x0) * (x1 - x0) + (sc.y - y0) * (y1 - y0)) / L2;
      if (u < -0.001 || u > 1.001) return false;
      const vp = new T.Vector3(q[0], q[1], q[2]).applyMatrix4(mv);
      return seen(dm, sc.x, sc.y, -vp.z);
    };
    doOp('knife', { pl: [n.x, n.y, n.z, n.dot(P0)], ok });
  }
  // Alt+クリック: 辺ループ選択(編集モード)
  function altLoopSelect(x, y, extend) {
    if (!EDIT) return;
    const prev = S.smode;
    if (prev !== 'e') setSMode('e');
    editClick(x, y, V.ptype, extend);
    editSelOp('loop');
    if (prev === 'v') setSMode('v');
  }
  /* ---- オブジェクトモードの追加機能: 統合(Ctrl+J)・トランスフォームの適用(Ctrl+A)・原点の設定・3Dカーソルとスナップ(Shift+S)・シェード・ミラー・揃える・似たものを選ぶ・パーツで分離 ---- */
  S.cursor = [0, 0, 0]; // 3Dカーソル(ワールド座標)
  const isMeshObj = (e) => !!e && (e.type || 'mesh') === 'mesh' && !!e.em && e.em.f.length > 0;
  const skinnedObj = (e) => {
    const r = global.PaintThree && global.PaintThree.rig;
    return !!(r && typeof r.skinned === 'function' && r.skinned(e.id));
  };
  // 物の行列が変わったあと、子が見た目の位置を保つように、子の親の逆行列を直す(Wold = 変える前のワールド行列)
  function keepChildren(e, Wold) {
    const T = global.THREE;
    e.mesh.updateWorldMatrix(true, false);
    const inv = new T.Matrix4().copy(e.mesh.matrixWorld).invert();
    for (const c of childrenOf(e.id)) {
      const np = inv.clone().multiply(Wold).multiply(new T.Matrix4().fromArray(c.parentInv || IDM));
      c.parentInv = np.toArray();
      if (c.link) {
        c.link.matrix.fromArray(c.parentInv);
        c.link.matrixWorldNeedsUpdate = true;
      }
    }
  }
  // メッシュを差し替える(履歴の commit は呼び出し側)
  function setObjMesh(e, em) {
    extTopo(e, e.em, em);
    e.em = em;
    e.es = emptyES();
    rebuildGeo(e);
  }
  const worldOfMesh = (e) => {
    e.mesh.updateWorldMatrix(true, false);
    return new (global.THREE.Matrix4)().copy(e.mesh.matrixWorld);
  };
  const mapVerts = (em, M) => {
    const T = global.THREE;
    em.v = em.v.map((pt) => {
      const v = new T.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(M);
      return [v.x, v.y, v.z];
    });
  };
  const reverseFaces = (em) => {
    em.f = em.f.map((f) => f.slice().reverse());
    if (em.uv) em.uv = em.uv.map((u) => (u ? u.slice().reverse() : u));
  };

  // 統合(Ctrl+J): 選んだメッシュを、アクティブなオブジェクトにまとめる(ほかは消える。ほかのモディファイアは捨てる)
  function joinSel() {
    if (EDIT || SCULPT) return editBlocked();
    const t = activeEntry();
    const srcs = selEntries().filter((e) => e !== t && isMeshObj(e));
    if (!t || !O.sel.has(t.id) || !isMeshObj(t)) return setStatusTemp('統合するメッシュを2つ以上選んでください(アクティブなオブジェクトにまとまります)');
    if (!srcs.length) return setStatusTemp('アクティブなオブジェクトのほかに、統合するメッシュを選んでください');
    if (skinnedObj(t) || srcs.some(skinnedObj)) return setStatusTemp('アーマチュアに結びつけたメッシュは統合できません。先に結びつけを外してください');
    const T = global.THREE;
    t.mesh.updateWorldMatrix(true, false);
    const inv = new T.Matrix4().copy(t.mesh.matrixWorld).invert();
    const m = cloneEM(t.em);
    let uv = t.em.uv && t.em.uv.length === t.em.f.length ? t.em.uv.slice() : null;
    let seam = t.em.seam && t.em.seam.size ? new Set(t.em.seam) : null;
    const slots = t.slots.length ? t.slots.slice() : [null];
    const slotIdx = (id) => {
      let i = slots.indexOf(id);
      if (i < 0) {
        if (slots.length >= 32) return 0;
        slots.push(id);
        i = slots.length - 1;
      }
      return i;
    };
    let nMods = 0;
    for (const s of srcs) {
      const M = inv.clone().multiply(worldOfMesh(s));
      const flip = M.determinant() < 0;
      const off = m.v.length;
      const f0 = m.f.length;
      const sv = s.em.v.map((pt) => {
        const v = new T.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(M);
        return [v.x, v.y, v.z];
      });
      m.v.push(...sv);
      const sslots = s.slots.length ? s.slots : [null];
      s.em.f.forEach((f, fi) => {
        const g = f.map((v) => v + off);
        const sm0 = s.em.sm[fi];
        const sl = slotIdx(sslots[Math.min(slotOf(s.em, fi), sslots.length - 1)] ?? null);
        m.f.push(flip ? g.reverse() : g);
        m.sm.push((sm0 & 1) | (sl << 1));
      });
      if (uv || (s.em.uv && s.em.uv.length === s.em.f.length)) {
        if (!uv) uv = new Array(f0).fill(null);
        const su = s.em.uv && s.em.uv.length === s.em.f.length ? s.em.uv : null;
        s.em.f.forEach((_, fi) => uv.push(su && su[fi] ? (flip ? su[fi].slice().reverse() : su[fi]) : null));
      }
      if (s.em.seam && s.em.seam.size) {
        if (!seam) seam = new Set();
        for (const k of s.em.seam) seam.add(ek(ekA(k) + off, ekB(k) + off));
      }
      nMods += s.mods.length;
    }
    if (uv && uv.length < m.f.length) while (uv.length < m.f.length) uv.push(null);
    m.uv = uv;
    m.seam = seam;
    m._t = null;
    const used = slots.some((x) => x != null);
    t.slots = used || t.slots.length ? slots : [];
    setObjMesh(t, m);
    for (const s of srcs) removeEntry(s);
    applyMaterials(t);
    rebuildGeo(t);
    setSelection([t.id], t.id);
    commit('統合');
    setStatusTemp(`${srcs.length + 1} 個のメッシュを「${t.name}」に統合しました` + (nMods ? `(ほかのオブジェクトのモディファイア ${nMods} 個は捨てました)` : ''));
  }

  // トランスフォームを適用(Ctrl+A): 位置・回転・拡大縮小を、メッシュの頂点に焼き込む。kind = 'p' | 'r' | 's' | 'rs' | 'all'
  function applyTransformSel(kind) {
    if (EDIT || SCULPT) return editBlocked();
    const T = global.THREE;
    const objs = selEntries().filter(isMeshObj);
    if (!objs.length) return setStatusTemp('適用するメッシュのオブジェクトを選んでください');
    let n = 0, skip = 0;
    const doP = kind === 'p' || kind === 'all', doR = kind === 'r' || kind === 'rs' || kind === 'all', doS = kind === 's' || kind === 'rs' || kind === 'all';
    for (const e of objs) {
      const mm = e.mesh;
      const s = mm.scale;
      const uni = Math.abs(Math.abs(s.x) - Math.abs(s.y)) < 1e-6 && Math.abs(Math.abs(s.y) - Math.abs(s.z)) < 1e-6;
      if (skinnedObj(e) || (doR && !doS && !uni)) {
        skip++;
        continue;
      }
      const Wold = worldOfMesh(e);
      const p = mm.position.clone(), q = mm.quaternion.clone(), sc = mm.scale.clone();
      const Mold = new T.Matrix4().compose(p, q, sc);
      const p2 = doP ? new T.Vector3() : p, q2 = doR ? new T.Quaternion() : q, s2 = doS ? new T.Vector3(1, 1, 1) : sc;
      const Mnew = new T.Matrix4().compose(p2, q2, s2);
      const D = Mnew.clone().invert().multiply(Mold);
      const em = cloneEM(e.em);
      mapVerts(em, D);
      if (D.determinant() < 0) reverseFaces(em);
      mm.position.copy(p2);
      mm.quaternion.copy(q2);
      mm.scale.copy(s2);
      setObjMesh(e, em);
      keepChildren(e, Wold);
      n++;
    }
    if (!n) return setStatusTemp(skip ? '適用できませんでした(回転だけを適用するときは、拡大縮小が縦横高さ同じである必要があります)' : '適用できませんでした');
    updateUI();
    invalidate();
    commit('トランスフォームを適用');
    setStatusTemp(`${n} 個に適用しました` + (skip ? `(${skip} 個は適用できず、飛ばしました)` : ''));
  }

  // 原点を設定: mode = 'bounds'(メッシュを囲む箱の中心) | 'median'(頂点の平均) | 'cursor'(3Dカーソル)
  function setOriginSel(mode) {
    if (EDIT || SCULPT) return editBlocked();
    const T = global.THREE;
    const objs = selEntries().filter(isMeshObj);
    if (!objs.length) return setStatusTemp('メッシュのオブジェクトを選んでください');
    let n = 0;
    for (const e of objs) {
      if (skinnedObj(e)) continue;
      const Wold = worldOfMesh(e);
      let c;
      if (mode === 'cursor') {
        const inv = new T.Matrix4().copy(Wold).invert();
        const v = new T.Vector3(...S.cursor).applyMatrix4(inv);
        c = [v.x, v.y, v.z];
      } else if (mode === 'median') {
        c = [0, 0, 0];
        for (const p of e.em.v) for (let i = 0; i < 3; i++) c[i] += p[i] / e.em.v.length;
      } else {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const p of e.em.v) for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], p[i])), (hi[i] = Math.max(hi[i], p[i]));
        c = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
      }
      const Lold = new T.Matrix4().compose(e.mesh.position, e.mesh.quaternion, e.mesh.scale);
      const np = new T.Vector3(...c).applyMatrix4(Lold);
      const em = cloneEM(e.em);
      em.v = em.v.map((p) => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]);
      e.mesh.position.copy(np);
      setObjMesh(e, em);
      keepChildren(e, Wold);
      n++;
    }
    if (!n) return setStatusTemp('原点を動かせませんでした');
    updateUI();
    invalidate();
    commit('原点を設定');
    setStatusTemp(`${n} 個の原点を動かしました(見た目は変わりません)`);
  }

  // シェード(オブジェクト全体を スムーズ / フラット に)
  function shadeObjSel(smooth) {
    if (EDIT || SCULPT) return editBlocked();
    const objs = selEntries().filter(isMeshObj);
    if (!objs.length) return setStatusTemp('メッシュのオブジェクトを選んでください');
    for (const e of objs) {
      const em = cloneEM(e.em);
      em.sm = em.sm.map((v) => (v & ~1) | (smooth ? 1 : 0));
      setObjMesh(e, em);
    }
    updateUI();
    invalidate();
    commit(smooth ? 'スムーズシェード' : 'フラットシェード');
  }
  // ミラー(Ctrl+M): オブジェクトの拡大縮小の符号を、そのオブジェクトの軸(ローカル)で反転する
  function mirrorObjSel(ax) {
    if (EDIT || SCULPT) return editBlocked();
    const objs = selEntries();
    if (!objs.length) return setStatusTemp('オブジェクトを選んでください');
    for (const e of objs) e.mesh.scale['xyz'[ax]] *= -1;
    updateUI();
    invalidate();
    commit('ミラー ' + 'XYZ'[ax]);
  }
  // 揃える: 選んだオブジェクトの位置を、アクティブなオブジェクトの位置(原点)に、軸ごとに揃える。ax = 0|1|2|'all'
  function alignObjSel(ax) {
    if (EDIT || SCULPT) return editBlocked();
    const a = activeEntry();
    const objs = selEntries().filter((e) => e !== a);
    if (!a || !objs.length) return setStatusTemp('アクティブなオブジェクトのほかに、揃えるオブジェクトを選んでください');
    const ap = wPos(a);
    for (const e of objs) {
      const p = wPos(e);
      for (const i of ax === 'all' ? [0, 1, 2] : [ax]) p['xyz'[i]] = ap['xyz'[i]];
      setWTRS(e, p, wQuat(e).clone(), wScale(e).clone());
    }
    updateUI();
    invalidate();
    commit('位置を揃える');
  }

  // ---- 3Dカーソルとスナップ(Shift+S) ----
  function cursorSet(p) {
    S.cursor = [p.x, p.y, p.z];
    invalidate();
    setStatusTemp(`3Dカーソル: ${S.cursor.map((v) => (+v.toFixed(3)).toString()).join(', ')}`);
  }
  function placeCursorAt(x, y) {
    const T = global.THREE;
    mouseRay(x, y);
    const meshes = O.list.filter((e) => isVis(e)).map((e) => e.mesh);
    const hits = V.ray.intersectObjects(meshes, false);
    let pt = hits.length ? hits[0].point.clone() : null;
    if (!pt) {
      const n = new T.Vector3();
      V.cam.getWorldDirection(n);
      pt = V.ray.ray.intersectPlane(new T.Plane().setFromNormalAndCoplanarPoint(n, new T.Vector3(...S.cursor)), new T.Vector3());
    }
    if (pt) cursorSet(pt);
  }
  function snapObj(kind) {
    if (EDIT || SCULPT) return editBlocked();
    const T = global.THREE;
    const objs = selEntries();
    if (kind === 'origin') {
      S.cursor = [0, 0, 0];
      invalidate();
      return setStatusTemp('3Dカーソルをワールド原点へ戻しました');
    }
    if (!objs.length) return setStatusTemp('オブジェクトを選んでください');
    if (kind === 'cursorToSel' || kind === 'cursorToActive') {
      const src = kind === 'cursorToActive' && activeEntry() ? [activeEntry()] : objs;
      const c = new T.Vector3();
      for (const e of src) c.add(wPos(e));
      return cursorSet(c.multiplyScalar(1 / src.length));
    }
    for (const e of objs) {
      const p = wPos(e);
      if (kind === 'selToCursor') p.set(...S.cursor);
      else if (kind === 'selToOrigin') p.set(0, 0, 0);
      else if (kind === 'selToGrid') p.set(Math.round(p.x), Math.round(p.y), Math.round(p.z));
      setWTRS(e, p, wQuat(e).clone(), wScale(e).clone());
    }
    updateUI();
    invalidate();
    commit('スナップ');
  }
  // 編集モード: 選択した頂点の重心へカーソル / 選択した頂点をカーソルへ
  function snapEdit(kind) {
    const E = editEntry();
    if (!E) return;
    const T = global.THREE;
    if (kind === 'origin') {
      S.cursor = [0, 0, 0];
      invalidate();
      return setStatusTemp('3Dカーソルをワールド原点へ戻しました');
    }
    if (!E.es.v.size) return setStatusTemp('頂点・辺・面を選んでください');
    E.mesh.updateMatrixWorld(true);
    if (kind === 'cursorToSel') {
      const c = new T.Vector3();
      for (const v of E.es.v) c.add(new T.Vector3(...E.em.v[v]).applyMatrix4(E.mesh.matrixWorld));
      return cursorSet(c.multiplyScalar(1 / E.es.v.size));
    }
    const lp = new T.Vector3(...S.cursor).applyMatrix4(new T.Matrix4().copy(E.mesh.matrixWorld).invert());
    doOp('tocursor', { c: [lp.x, lp.y, lp.z] });
  }
  // 似たものを選ぶ(オブジェクトモード Shift+G)
  function selectSimilarObj(kind) {
    if (EDIT || SCULPT) return editBlocked();
    const a = activeEntry();
    if (!a) return setStatusTemp('基準にするオブジェクトを選んでください');
    let ids = [];
    if (kind === 'type') ids = O.list.filter((e) => isVis(e) && e.kind === a.kind);
    else if (kind === 'material') ids = O.list.filter((e) => isVis(e) && e.slots.some((s) => s != null && a.slots.includes(s)));
    else if (kind === 'parent') ids = O.list.filter((e) => isVis(e) && e.parent === a.parent);
    else if (kind === 'children') {
      const walk = (id) => childrenOf(id).forEach((c) => (ids.push(c), walk(c.id)));
      selEntries().forEach((e) => walk(e.id));
      ids = ids.filter(isVis);
    } else if (kind === 'parentObj') ids = selEntries().map((e) => (e.parent != null ? entry(e.parent) : null)).filter((e) => e && isVis(e));
    if (!ids.length) return setStatusTemp('該当するオブジェクトがありません');
    setSelection([...new Set([...O.sel, ...ids.map((e) => e.id)])], a.id);
  }

  // ---- 編集モード: ばらばらのパーツ / マテリアルごとに別のオブジェクトへ分離 ----
  function separateBy(kind) {
    const E = editEntry();
    if (!E) return;
    const m = E.em;
    const groups = new Map();
    if (kind === 'loose') {
      const par = m.v.map((_, i) => i);
      const find = (x) => (par[x] === x ? x : (par[x] = find(par[x])));
      for (const f of m.f) for (let j = 1; j < f.length; j++) par[find(f[j])] = find(f[0]);
      m.f.forEach((f, fi) => {
        const r = find(f[0]);
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(fi);
      });
    } else
      m.f.forEach((_, fi) => {
        const r = slotOf(m, fi);
        if (!groups.has(r)) groups.set(r, []);
        groups.get(r).push(fi);
      });
    const gl = [...groups.values()].sort((a, b) => b.length - a.length);
    if (gl.length < 2) return setStatusTemp(kind === 'loose' ? 'ばらばらのパーツがありません(1つにつながっています)' : 'マテリアルが1種類だけなので、分けられません');
    if (gl.length > 64) return setStatusTemp('パーツが多すぎます(64個まで)');
    E.mesh.updateMatrixWorld(true);
    const made = [];
    gl.slice(1).forEach((fs, k) => {
      const keep = new Set(fs);
      const part = cloneEM(m);
      part.f = part.f.map((f, i) => (keep.has(i) ? f : []));
      part.sm = part.sm.map((v) => v & ~HID);
      const b = tidy(part);
      uvTransfer(m, b.m);
      const n = createEntry('mesh', { em: b.m, name: E.name + (kind === 'loose' ? ' パーツ' : ' 材質') + (k + 1), slots: E.slots });
      n.mesh.position.copy(E.mesh.position);
      n.mesh.quaternion.copy(E.mesh.quaternion);
      n.mesh.scale.copy(E.mesh.scale);
      if (E.parent != null && entry(E.parent)) attachLink(n, entry(E.parent), E.parentInv);
      made.push(n);
    });
    const rest = cloneEM(m);
    const keepSet = new Set(gl[0]);
    rest.f = rest.f.map((f, i) => (keepSet.has(i) ? f : []));
    const a = tidy(rest);
    applyResult(E, { m: a.m, es: emptyES() });
    commit(kind === 'loose' ? '分離(ばらばらのパーツ)' : '分離(マテリアル)');
    LAST = null;
    updateUI();
    setStatusTemp(`${made.length + 1} 個のオブジェクトに分けました(オブジェクトモードで選べます)`);
  }
  const separateItems = () => [
    { label: '選択した面', key: 'P', act: EDIT_ACTIONS.separate },
    { label: 'ばらばらのパーツ', act: () => separateBy('loose') },
    { label: 'マテリアル', act: () => separateBy('material') },
  ];

  // ---- メニュー ----
  const applyItems = () => [
    { label: 'すべてのトランスフォーム', act: () => applyTransformSel('all') },
    { label: '位置', act: () => applyTransformSel('p') },
    { label: '回転', act: () => applyTransformSel('r') },
    { label: '拡大縮小', act: () => applyTransformSel('s') },
    { label: '回転と拡大縮小', act: () => applyTransformSel('rs') },
  ];
  const originItems = () => [
    { label: 'メッシュを囲む箱の中心へ', act: () => setOriginSel('bounds') },
    { label: '頂点の重心へ', act: () => setOriginSel('median') },
    { label: '3Dカーソルへ', act: () => setOriginSel('cursor') },
  ];
  const snapItems = () => [
    { label: '選択物をカーソルへ', act: () => snapObj('selToCursor') },
    { label: 'カーソルを選択物へ', act: () => snapObj('cursorToSel') },
    { label: 'カーソルをアクティブへ', act: () => snapObj('cursorToActive') },
    { label: 'カーソルをワールド原点へ', key: 'Shift+C', act: () => snapObj('origin') },
    { sep: 1 },
    { label: '選択物をワールド原点へ', act: () => snapObj('selToOrigin') },
    { label: '選択物をグリッドへ(1 刻み)', act: () => snapObj('selToGrid') },
  ];
  const snapEditItems = () => [
    { label: '選択をカーソルへ', act: () => snapEdit('selToCursor') },
    { label: 'カーソルを選択へ', act: () => snapEdit('cursorToSel') },
    { label: 'カーソルをワールド原点へ', key: 'Shift+C', act: () => snapEdit('origin') },
    { label: '選択をグリッドへ', act: EDIT_ACTIONS.snapgrid },
  ];
  const alignItems = () => [
    { label: 'X に揃える', act: () => alignObjSel(0) },
    { label: 'Y に揃える', act: () => alignObjSel(1) },
    { label: 'Z に揃える', act: () => alignObjSel(2) },
    { label: 'XYZ すべて(重ねる)', act: () => alignObjSel('all') },
  ];
  const mirrorObjItems = () => [
    { label: 'X 軸(ローカル)', act: () => mirrorObjSel(0) },
    { label: 'Y 軸(ローカル)', act: () => mirrorObjSel(1) },
    { label: 'Z 軸(ローカル)', act: () => mirrorObjSel(2) },
  ];
  const similarObjItems = () => [
    { label: '同じ種類', act: () => selectSimilarObj('type') },
    { label: '同じマテリアル', act: () => selectSimilarObj('material') },
    { label: '同じ親', act: () => selectSimilarObj('parent') },
    { label: '子オブジェクト', act: () => selectSimilarObj('children') },
    { label: '親オブジェクト', act: () => selectSimilarObj('parentObj') },
  ];
  const objectMenuItems = () => {
    const has = hasObjSel();
    const many = selEntries().filter(isMeshObj).length > 1;
    return [
      { label: '統合(アクティブへまとめる)', key: 'Ctrl+J', act: joinSel, disabled: !many },
      { sep: 1 },
      { label: 'トランスフォームを適用', key: 'Ctrl+A', sub: applyItems(), disabled: !has },
      { label: '原点を設定', sub: originItems(), disabled: !has },
      { label: 'スナップ・3Dカーソル', key: 'Shift+S', sub: snapItems() },
      { label: '位置を揃える', sub: alignItems(), disabled: !has },
      { label: 'ミラー', key: 'Ctrl+M', sub: mirrorObjItems(), disabled: !has },
      { sep: 1 },
      { label: 'スムーズシェード', act: () => shadeObjSel(true), disabled: !has },
      { label: 'フラットシェード', act: () => shadeObjSel(false), disabled: !has },
      { sep: 1 },
      { label: '似たものを選ぶ', key: 'Shift+G', sub: similarObjItems(), disabled: !activeEntry() },
    ];
  };
  function drawCursor3D(c) {
    const T = global.THREE;
    const p = toScreen(new T.Vector3(...S.cursor));
    if (p.behind) return;
    c.lineWidth = 2;
    c.strokeStyle = '#ffffff';
    c.beginPath();
    c.arc(p.x, p.y, 8, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#e8412f';
    c.setLineDash([4, 4]);
    c.beginPath();
    c.arc(p.x, p.y, 8, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = '#ffffff';
    c.beginPath();
    c.moveTo(p.x - 14, p.y);
    c.lineTo(p.x - 5, p.y);
    c.moveTo(p.x + 5, p.y);
    c.lineTo(p.x + 14, p.y);
    c.moveTo(p.x, p.y - 14);
    c.lineTo(p.x, p.y - 5);
    c.moveTo(p.x, p.y + 5);
    c.lineTo(p.x, p.y + 14);
    c.stroke();
  }
  // Blender 風の追加キー。処理したら true
  function blenderKey(e, c, ctrl) {
    const plain = !ctrl && !e.altKey && !e.shiftKey;
    if (S.tool === 'knife' && EDIT && KN && KN.pts.length) {
      if (c === 'Enter' || c === 'NumpadEnter') return knifeConfirm(), true;
      if (c === 'Backspace') {
        KN.pts.pop();
        invalidate();
        return true;
      }
    }
    if (S.tool === 'knife' && EDIT && c === 'KeyC' && plain) return setXray(!S.xray), setStatusTemp(S.xray ? 'ナイフ: 貫通して切る(X線表示)' : 'ナイフ: 見えている面だけ切る'), true;
    if (c === 'Escape' && S.tool === 'knife' && knifeCancel()) return setStatusTemp('ナイフ: 切る点を取り消しました'), true;
    if (c === 'Escape' && (S.tool === 'circle' || S.tool === 'knife')) {
      KN = null;
      S.tool = 'select';
      updateUI();
      invalidate();
      return true;
    }
    if (c === 'KeyC' && plain && !SCULPT) {
      S.tool = S.tool === 'circle' ? 'select' : 'circle';
      updateUI();
      invalidate();
      setStatusTemp(S.tool === 'circle' ? '円選択: なぞって選択(Shift・Ctrl で解除、ホイールで円の大きさ、Esc・右クリックで終了)' : '円選択を終了しました');
      return true;
    }
    if (c === 'Escape' && BOXONCE) {
      BOXONCE = false;
      setStatusTemp('ボックス選択を中止しました');
      return true;
    }
    if (c === 'F2' && plain) return renameActive(), true;
    if (c === 'KeyJ' && ctrl && !e.altKey && !e.shiftKey && !EDIT && !SCULPT) return joinSel(), true;
    if (c === 'KeyA' && ctrl && !e.altKey && !e.shiftKey && !EDIT && !SCULPT) return openItemsAtPointer(applyItems()), true;
    if (c === 'KeyM' && ctrl && !e.altKey && !e.shiftKey && !EDIT && !SCULPT) return openItemsAtPointer(mirrorObjItems()), true;
    if (c === 'KeyS' && e.shiftKey && !ctrl && !e.altKey && !SCULPT) return openItemsAtPointer(EDIT ? snapEditItems() : snapItems()), true;
    if (c === 'KeyG' && e.shiftKey && !ctrl && !e.altKey && !EDIT && !SCULPT) return openItemsAtPointer(similarObjItems()), true;
    if (c === 'KeyN' && plain) return togglePanel('N'), true;
    if (c === 'KeyT' && plain) return togglePanel('T'), true;
    if (c === 'KeyZ' && plain) return openItemsAtPointer(shadeMenuItems()), true;
    if (c === 'Period' && plain && !SCULPT) return openItemsAtPointer(pivotItems()), true;
    if (c === 'Comma' && plain && !SCULPT) return openItemsAtPointer(frameItems()), true;
    if (c === 'Tab' && ctrl && !e.altKey && !e.shiftKey) return openItemsAtPointer(modeMenuItems()), true;
    if (c === 'KeyB' && plain && !SCULPT) {
      BOXONCE = true;
      setStatusTemp('ボックス選択: ドラッグで範囲を指定(Esc / 右クリックで中止)');
      return true;
    }
    if (c === 'KeyC' && e.shiftKey && !ctrl && !e.altKey) return (S.cursor = [0, 0, 0]), frameObjects(false), true;
    if (c === 'NumpadDivide' && plain) return toggleLocalView(), true;
    if (ctrl && !e.altKey && !e.shiftKey && (c === 'Numpad4' || c === 'Numpad6' || c === 'Numpad8' || c === 'Numpad2')) {
      const k = 60;
      if (c === 'Numpad4') panBy(k, 0);
      else if (c === 'Numpad6') panBy(-k, 0);
      else if (c === 'Numpad8') panBy(0, k);
      else panBy(0, -k);
      return true;
    }
    if (e.altKey && !ctrl && !e.shiftKey && !EDIT && !SCULPT) {
      if (c === 'KeyG') return clearTransform('p'), true;
      if (c === 'KeyR') return clearTransform('r'), true;
      if (c === 'KeyS') return clearTransform('s'), true;
    }
    return false;
  }
  function applyViewKey(name) {
    const v = VIEWS[name];
    setView(v[1], v[2]);
    updateUI();
  }

  /* ============================ 9. パネル・メニュー ============================ */
  let MENU = null;
  function closeMenu() {
    if (MENU) {
      MENU.remove();
      MENU = null;
      for (const b of root.querySelectorAll('.te-menubar .open')) b.classList.remove('open');
    }
  }
  // items: { label, key, act, disabled, check } または { sep:1 }。align='right' のときは x を右端にそろえる
  function openMenu(items, x, y, align, anchorBtn) {
    closeMenu();
    const m = document.createElement('div');
    m.className = 'te-menu';
    m.setAttribute('role', 'menu');
    for (const it of items) {
      if (it.sep) {
        m.insertAdjacentHTML('beforeend', '<div class="te-msep"></div>');
        continue;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.disabled = !!it.disabled;
      b.innerHTML = `<span class="te-mc">${it.check ? '✓' : ''}</span><span class="te-ml">${esc(it.label)}</span><kbd>${esc(it.sub ? '▸' : it.key || '')}</kbd>`;
      b.onclick = () => {
        if (it.sub) {
          // サブメニュー: 同じ場所に項目を入れ替えて開く(先頭の「◂ 戻る」で元のメニューへ)
          const r = m.getBoundingClientRect();
          const back = () => openMenu(items, r.left, r.top, align, anchorBtn);
          openMenu([{ label: '◂ ' + it.label, act: back }, { sep: 1 }, ...it.sub], r.left, r.top, align, anchorBtn);
          return;
        }
        closeMenu();
        root.focus({ preventScroll: true });
        it.act();
      };
      m.append(b);
    }
    root.append(m);
    const w = m.offsetWidth,
      h = m.offsetHeight;
    let left = align === 'right' ? x - w : x;
    left = clamp(left, 4, Math.max(4, global.innerWidth - w - 4));
    const top = clamp(y, 4, Math.max(4, global.innerHeight - h - 4));
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    MENU = m;
    if (anchorBtn) anchorBtn.classList.add('open');
    const first = m.querySelector('button:not(:disabled)');
    if (first && !isCoarse()) first.focus({ preventScroll: true });
  }

  const addItems = () => ADDABLE().map((k) => ({ label: KINDS[k].label, key: '', act: () => addObject(k), disabled: !ready() }));
  const viewItems = () => [
    ['front', 'テンキー 1'], ['back', 'Ctrl+テンキー 1'], ['right', 'テンキー 3'], ['left', 'Ctrl+テンキー 3'], ['top', 'テンキー 7'], ['bottom', 'Ctrl+テンキー 7'],
  ].map(([k, key]) => ({ label: VIEWS[k][0], key, act: () => applyViewKey(k), disabled: !ready() }));
  function menuItems(name) {
    return xMenuItems(name, menuItemsBase(name));
  }
  function menuItemsBase(name) {
    if (X.menuDefs.has(name)) return [];
    const rdy = ready();
    const has = !SCULPT && (EDIT ? editEntry().es.v.size > 0 : selEntries().length > 0);
    const canUndo = H.idx > 0;
    const canRedo = H.idx < H.stack.length - 1;
    if (name === 'edit')
      return [
        { label: '元に戻す' + (canUndo ? ': ' + H.stack[H.idx].label : ''), key: 'Ctrl+Z', act: undo, disabled: !canUndo },
        { label: 'やり直す' + (canRedo ? ': ' + H.stack[H.idx + 1].label : ''), key: 'Ctrl+Shift+Z', act: redo, disabled: !canRedo },
        { sep: 1 },
        { label: '複製', key: 'Shift+D', act: duplicateSel, disabled: !has },
        { label: '削除', key: 'X / Delete', act: deleteSel, disabled: !has },
        { sep: 1 },
        { label: 'すべて選択', key: 'A', act: selectAll, disabled: !rdy },
        { label: '選択を解除', key: 'Alt+A', act: () => setSelection([], null), disabled: !has },
        { label: '選択を反転', key: 'Ctrl+I', act: invertSel, disabled: !rdy },
        { sep: 1 },
        { label: '非表示', key: 'H', act: () => hideSel(false), disabled: !has },
        { label: '選択以外を非表示', key: 'Shift+H', act: () => hideSel(true), disabled: !has },
        { label: 'すべて表示', key: 'Alt+H', act: showAll, disabled: !rdy },
      ];
    if (name === 'object') return objectMenuItems();
    if (name === 'add') return addItems();
    if (name === 'material') return matItems();
    if (name === 'uv') return uvItems();
    if (name === 'sculpt') {
      const a = activeEntry();
      return [
        { label: SCULPT ? 'スカルプトモードを終わる' : 'スカルプトモードに入る(アクティブなオブジェクト)', key: 'Shift+Tab', act: () => (SCULPT ? exitSculpt() : enterSculpt()), disabled: !rdy || (!SCULPT && !a) },
        { sep: 1 },
        ...BRUSH_ORDER.map((k, i) => ({ label: BRUSHES[k].label, key: i < 8 ? String(i + 1) : undefined, check: SC.brush === k, act: () => setSculpt({ brush: k }), disabled: !SCULPT })),
        { sep: 1 },
        { label: '反転(−)', check: SC.invert, act: () => setSculpt({ invert: !SC.invert }), disabled: !SCULPT },
        { label: '前面のみ', check: SC.front, act: () => setSculpt({ front: !SC.front }), disabled: !SCULPT },
        { label: '対称 X', key: 'Shift+X', check: SC.sym[0], act: () => setSculpt({ sym: [!SC.sym[0], SC.sym[1], SC.sym[2]] }), disabled: !SCULPT },
        { label: '対称 Y', key: 'Shift+Y', check: SC.sym[1], act: () => setSculpt({ sym: [SC.sym[0], !SC.sym[1], SC.sym[2]] }), disabled: !SCULPT },
        { label: '対称 Z', key: 'Shift+Z', check: SC.sym[2], act: () => setSculpt({ sym: [SC.sym[0], SC.sym[1], !SC.sym[2]] }), disabled: !SCULPT },
        { sep: 1 },
        { label: '半径を小さく / 大きく', key: '[ / ]', act: () => setSculpt({ radius: SC.radius - 5 }), disabled: !SCULPT },
        { sep: 1 },
        { label: '細分化(形が少し丸くなる)', act: () => sculptSubdivide(true), disabled: !SCULPT },
        { label: '細分化(形を保つ)', act: () => sculptSubdivide(false), disabled: !SCULPT },
        { label: 'スムーズシェード', act: () => sculptShade(true), disabled: !SCULPT },
        { label: 'フラットシェード', act: () => sculptShade(false), disabled: !SCULPT },
      ];
    }
    if (name === 'mod') {
      const a = activeEntry();
      const ok = !!a && !EDIT && !SCULPT && a.mesh.visible;
      return [
        ...modAddItems(ok ? a : null),
        { sep: 1 },
        { label: 'すべて適用', key: '', act: () => applyMods(a, null), disabled: !ok || !a.mods.length },
        { label: 'すべて削除', key: '', act: () => clearMods(a), disabled: !ok || !a.mods.length },
      ];
    }
    if (name === 'select') return selectMenuItems();
    if (name === 'mesh') return meshMenuItems();
    if (name === 'view')
      return [
        ...viewItems(),
        { sep: 1 },
        { label: '透視投影 / 平行投影', key: 'テンキー 5', act: toggleOrtho, disabled: !rdy },
        { label: '選択へ寄る', key: 'テンキー .', act: () => frameObjects(true), disabled: !rdy },
        { label: '全体表示', key: 'Home', act: () => frameObjects(false), disabled: !rdy },
        { sep: 1 },
        { label: 'ワイヤーフレーム', check: S.wire, act: () => setWire(!S.wire), disabled: !rdy },
        { label: 'グリッド', check: S.grid, act: () => setGrid(!S.grid), disabled: !rdy },
        { label: 'スナップ', check: S.snap, act: () => setSnap(!S.snap) },
        { label: '変形中にマウスを無限に動かす(Blender風)', check: S.infMouse, act: () => ((S.infMouse = !S.infMouse), updateUI()) },
        { label: 'タッチ用の操作バー(変形の確定・軸・数値入力)', check: S.thud, act: () => ((S.thud = !S.thud), updateUI()) },
        { sep: 1 },
        ...frameItems(),
        { sep: 1 },
        ...pivotItems(),
        { sep: 1 },
        ...snapToItems(),
      ];
    return [
      { label: '操作一覧', key: '', act: showHelp },
      { label: '実装状況', key: '', act: showStatus },
    ];
  }
  function openAddMenuAtPointer() {
    const r = V.canvas.getBoundingClientRect();
    openMenu(addItems(), r.left + (Number.isFinite(V.mx) ? V.mx : r.width / 2), r.top + (Number.isFinite(V.my) ? V.my : r.height / 2));
  }
  const setSnap = (on) => {
    S.snap = !!on;
    updateUI();
  };
  const setGrid = (on) => {
    S.grid = !!on;
    if (V.grid) V.grid.visible = S.grid;
    updateUI();
    invalidate();
  };
  const setFrame = (f) => {
    S.frame = f;
    updateUI();
    invalidate();
  };
  const setPivot = (k) => {
    S.pivot = k;
    updateUI();
    invalidate();
    if (k === 'active') setStatusTemp('アクティブ: オブジェクトモードでは最後に選んだオブジェクトの原点。編集モードでは選択の中央値になります');
  };
  const setSnapTo = (k) => {
    S.snapTo = k;
    if (k !== 'increment' && !S.snap) S.snap = true; // 頂点などを選んだら、スナップもオンにする
    updateUI();
    invalidate();
    setStatusTemp(k === 'increment' ? 'スナップ: 増分(移動0.5m・回転15°・拡大縮小0.1刻み)' : `スナップ先: ${SNAP_LABEL[k]}(移動のときだけ。ドラッグ中に Ctrl でオン/オフ)`);
  };
  const frameItems = () => [
    ...Object.keys(FRAME_LABEL).map((k) => ({ label: '座標系: ' + FRAME_LABEL[k], key: k === 'global' ? ',' : '', check: S.frame === k, act: () => setFrame(k) })),
  ];
  const pivotItems = () => Object.keys(PIVOT_LABEL).map((k) => ({ label: 'ピボット: ' + PIVOT_LABEL[k], key: k === 'median' ? '.' : '', check: S.pivot === k, act: () => setPivot(k) }));
  const snapToItems = () => [
    ...Object.keys(SNAP_LABEL).map((k) => ({ label: 'スナップ先: ' + SNAP_LABEL[k], check: S.snapTo === k, act: () => setSnapTo(k) })),
    { label: 'スナップの基準: 選択の中心', check: S.snapFrom === 'center', act: () => ((S.snapFrom = 'center'), updateUI()) },
    { label: 'スナップの基準: つかんだ位置に近い点', check: S.snapFrom === 'closest', act: () => ((S.snapFrom = 'closest'), updateUI()) },
  ];

  const KIND_ICON = {
    cube: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    sphere: '<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="8" ry="3"/>',
    cylinder: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/>',
    cone: '<path d="M12 3L5 17c0 2 3 4 7 4s7-2 7-4z"/>',
    torus: '<ellipse cx="12" cy="12" rx="9" ry="5"/><ellipse cx="12" cy="12" rx="4" ry="1.8"/>',
    plane: '<path d="M3 15l5-9h13l-5 9z"/>',
    mesh: '<path d="M4 17l4-11h9l3 11z"/><path d="M8 6l3 11M17 6l-3 11"/>',
  };

  function renderOutliner() {
    const ol = q('.te-ol');
    if (!ol || ol.querySelector('input')) return; // 名前を編集中は作り直さない
    let html;
    if (!O.list.length) {
      html = '<p class="te-empty" style="padding:0 12px">オブジェクトがありません。ツールバーの「＋」または「追加」メニュー(Shift+A)で作れます</p>';
    } else
      html = treeRows()
      .map(({ e, depth, kids, folded }) => {
        const sel = O.sel.has(e.id);
        const act = O.active === e.id;
        const vis = e.mesh.visible;
        const fold = kids ? `<button type="button" class="te-fold" data-fold aria-label="${folded ? '子を開く' : '子をたたむ'}" aria-expanded="${!folded}">${folded ? '▸' : '▾'}</button>` : '';
        return `<div class="te-row${sel ? ' sel' : ''}${act ? ' act' : ''}${vis ? '' : ' hid'}" role="option" aria-selected="${sel}" data-id="${e.id}"${depth ? ` style="padding-left:${4 + depth * 14}px"` : ''}>
          ${fold}<svg class="te-ki" viewBox="0 0 24 24" aria-hidden="true">${KIND_ICON[e.kind] || ''}</svg>
          <span class="te-nm">${esc(e.name)}</span>${e.mods.length ? `<svg class="te-ki te-mi" viewBox="0 0 24 24" role="img" aria-label="モディファイア ${e.mods.length}個"><title>モディファイア ${e.mods.length}個</title>${ICONS.mods}</svg>` : ''}${xBadgesHtml(e)}${xRowBtnsHtml(e)}
          <button type="button" class="te-eye" data-eye aria-label="${vis ? '非表示にする' : '表示する'}" title="${vis ? '非表示にする' : '表示する'}">${svg(vis ? 'eye' : 'eyeoff')}</button></div>`;
      })
      .join('');
    if (ol.dataset.sig === html) return; // 内容が同じなら作り直さない(ダブルクリックなどを邪魔しないため)
    ol.dataset.sig = html;
    ol.innerHTML = html;
  }
  function beginRename(row, id) {
    const e = entry(id);
    const nm = row.querySelector('.te-nm');
    if (!e || !nm) return;
    const i = document.createElement('input');
    i.type = 'text';
    i.value = e.name;
    i.maxLength = 60;
    nm.replaceWith(i);
    i.focus();
    i.select();
    let done = false;
    const fin = (ok) => {
      if (done) return;
      done = true;
      const v = i.value;
      i.remove();
      if (ok) renameEntry(id, v);
      updateUI();
      root.focus({ preventScroll: true });
    };
    i.onblur = () => fin(true);
    i.onclick = (ev) => ev.stopPropagation();
    i.ondblclick = (ev) => ev.stopPropagation();
    i.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.isComposing) return;
      if (ev.key === 'Enter') {
        ev.preventDefault();
        fin(true);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        fin(false);
      }
    };
  }

  const P = { id: null };
  function renderProps() {
    const pp = q('.te-pp');
    if (!pp) return;
    const a = activeEntry();
    if (!a) {
      P.id = null;
      pp.innerHTML = `<p class="te-empty">${O.list.length ? 'オブジェクトを選ぶと、名前・位置・回転・拡大縮小を変更できます。' : 'オブジェクトがありません。'}</p>`;
      return;
    }
    if (P.id === a.id && pp.querySelector('[data-f]')) return syncProps();
    P.id = a.id;
    const row = (label, k) =>
      `<div class="te-fr"><span>${label}</span>${[0, 1, 2].map((i) => `<input type="number" step="any" data-f="${k}${i}" data-ap="obj:${a.id}/${{ p: 'pos', r: 'rot', s: 'scale' }[k]}.${i}" aria-label="${label} ${'XYZ'[i]}">`).join('')}</div>`;
    pp.innerHTML = `
      <div class="te-sec"><div class="te-sh">オブジェクト</div>
        <div class="te-fr" style="grid-template-columns:54px minmax(0,1fr)"><span>名前</span><input type="text" data-f="name" maxlength="60" aria-label="名前"></div>
        <label class="te-nr"><input type="checkbox" data-f="vis" data-ap="obj:${a.id}/visible"> ビューポートで表示</label></div>
      <div class="te-sec"><div class="te-sh">トランスフォーム</div>
        ${row('位置', 'p')}${row('回転(°)', 'r')}${row('拡大縮小', 's')}
        <p class="te-empty" data-f="hint" hidden>複数選択のときは、アクティブ(明るいオレンジ)の1つだけの値を表示・変更します。</p></div>
      <div class="te-sec te-mods" data-f="msec"></div>
      <div class="te-sec te-mat" data-f="matsec"></div>
      <div class="te-sec te-es" data-f="esec" hidden><div class="te-sh">メッシュ編集(選択した頂点)</div>
        <div class="te-kv"><span>選択</span><b data-f="ecount"></b></div>
        <div class="te-fr" style="margin-top:6px"><span>中央値</span>${[0, 1, 2].map((i) => `<input type="number" step="any" data-f="m${i}" aria-label="中央値 ${'XYZ'[i]}">`).join('')}</div>
        <label class="te-nr"><input type="checkbox" data-f="mloc"> ローカル座標で表示・変更</label></div>
      <div class="te-sec" data-f="minfo"><div class="te-sh">メッシュ情報</div><div class="te-kv"><span>種類</span><b data-f="kind"></b><span>頂点</span><b data-f="nv"></b><span>辺</span><b data-f="ne"></b><span>面</span><b data-f="nf"></b><span>UV</span><b data-f="uvi"></b><span>三角形</span><b data-f="tri"></b><span>評価後</span><b data-f="dm"></b></div></div>
      <div data-f="xsec"></div>`;
    pp.onchange = (ev) => onPropChange(ev.target);
    if (!pp._mods) {
      pp._mods = true;
      wireMods();
    }
    wireMats();
    pp.onkeydown = (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && !ev.isComposing) ev.target.blur();
    };
    syncProps(true);
    xPropsRendered('props');
  }
  function syncProps(force) {
    const pp = q('.te-pp');
    const a = activeEntry();
    if (!pp || !a || P.id !== a.id) return;
    const get = (f) => pp.querySelector(`[data-f="${f}"]`);
    const set = (f, v) => {
      const el = get(f);
      if (el && (force || document.activeElement !== el)) el.value = v;
    };
    set('name', a.name);
    const vis = get('vis');
    if (vis) vis.checked = a.mesh.visible;
    const m = a.mesh;
    for (let i = 0; i < 3; i++) {
      set('p' + i, fmt(m.position.getComponent(i)));
      set('r' + i, fmt(([m.rotation.x, m.rotation.y, m.rotation.z][i] * 180) / Math.PI));
      set('s' + i, fmt(m.scale.getComponent(i)));
    }
    const g = m.geometry;
    get('kind').textContent = KINDS[a.kind].label;
    get('nv').textContent = String(a.em.v.length);
    get('ne').textContent = String(topo(a.em).edges.size);
    get('nf').textContent = String(a.em.f.length);
    const sec = get('esec');
    sec.hidden = !(EDIT && EDIT.id === a.id);
    if (!sec.hidden) {
      const es = a.es;
      get('ecount').textContent = `頂点 ${es.v.size}/${a.em.v.length}  辺 ${es.e.size}/${topo(a.em).edges.size}  面 ${es.f.size}/${a.em.f.length}`;
      const loc = get('mloc').checked;
      const md = es.v.size ? medianOf(a, loc) : null;
      for (let i = 0; i < 3; i++) {
        const el = get('m' + i);
        el.disabled = !md;
        if (md) set('m' + i, fmt(md[i]));
        else el.value = '';
      }
    }
    get('tri').textContent = String(Math.round((g.index ? g.index.count : g.attributes.position.count) / 3));
    get('hint').hidden = selEntries().length < 2;
    get('dm').textContent = hasActiveMods(a) && !EDIT && !SCULPT ? `頂点 ${a.dm.v.length}  面 ${a.dm.f.length}(モディファイア後)` : '—';
    get('uvi').textContent = hasUV(a.em) ? 'あり' + (a.em.seam && a.em.seam.size ? `(シーム ${a.em.seam.size})` : '') : 'なし(表示は仮)';
    const isMesh = !a.type || a.type === 'mesh';
    for (const f of ['msec', 'matsec', 'minfo']) {
      const el = get(f);
      if (el) el.hidden = !isMesh;
    }
    renderMods(a);
    renderMats(a);
    xSyncSections(a);
  }
  function onPropChange(inp) {
    const a = activeEntry();
    if (!a || !inp.dataset.f) return;
    const f = inp.dataset.f;
    if (f === 'name') return renameEntry(a.id, inp.value);
    if (f === 'vis') return toggleVisible(a.id);
    if (f === 'mloc') return syncProps(true);
    const v = parseFloat(inp.value);
    if (!Number.isFinite(v)) return syncProps(true);
    if (f[0] === 'm') return setMedian(+f[1], v, !!q('[data-f="mloc"]').checked);
    const k = +f[1];
    if (f[0] === 'p') a.mesh.position.setComponent(k, v);
    else if (f[0] === 'r') {
      const r = [a.mesh.rotation.x, a.mesh.rotation.y, a.mesh.rotation.z];
      r[k] = (v * Math.PI) / 180;
      a.mesh.rotation.set(r[0], r[1], r[2]);
    } else a.mesh.scale.setComponent(k, Math.abs(v) < 1e-4 ? (v < 0 ? -1e-4 : 1e-4) : v);
    commit('値を変更');
    syncProps(true);
    invalidate();
    xEmit('transformCommit', { kind: 'prop', ids: [a.id], edit: false, label: '値を変更' });
  }


  /* ---- モディファイアの設定欄(プロパティの中) ---- */
  let modKeepDom = false; // 数値を打っている最中に欄を作り直さない(Tab で次の欄へ移れるように)
  const modLabel = (t) => (MODS[t] ? MODS[t].label : t);
  function modFieldHtml(md, f) {
    const p = md.p;
    const k = f.k;
    const lab = esc(f.label);
    if (f.show && !f.show(p)) return '';
    if (f.t === 'bool')
      return `<label class="te-nr"><input type="checkbox" data-mp="${k}" data-ap="obj:${P.id}/mod.${md.id}.${k}"${p[k] ? ' checked' : ''}> ${lab}</label>`;
    if (f.t === 'num' || f.t === 'int') {
      const st = f.t === 'int' ? 1 : f.step || 'any';
      return `<div class="te-f1"><span>${lab}</span><input type="number" data-mp="${k}" data-ap="obj:${P.id}/mod.${md.id}.${k}" step="${st}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''} value="${fmt(p[k])}" aria-label="${lab}"></div>`;
    }
    if (f.t === 'enum')
      return `<div class="te-f1"><span>${lab}</span><select data-mp="${k}" aria-label="${lab}">${f.opts.map(([v, l]) => `<option value="${v}"${p[k] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    if (f.t === 'obj') {
      const opts = O.list.filter((o) => o.id !== P.id && (!o.type || o.type === 'mesh'));
      return `<div class="te-f1"><span>${lab}</span><select data-mp="${k}" aria-label="${lab}"><option value=""${p[k] === '' || p[k] == null ? ' selected' : ''}>(未選択)</option>${opts.map((o) => `<option value="${o.id}"${String(p[k]) === String(o.id) ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></div>`;
    }
    if (f.t === 'vec3')
      return `<div class="te-fr"><span>${lab}</span>${[0, 1, 2].map((i) => `<input type="number" data-mp="${k}.${i}" data-ap="obj:${P.id}/mod.${md.id}.${k}.${i}" step="${f.step || 'any'}" value="${fmt(p[k][i])}" aria-label="${lab} ${'XYZ'[i]}">`).join('')}</div>`;
    if (f.t === 'axes')
      return `<div class="te-nr"><span class="te-ax">${lab}</span>${[0, 1, 2].map((i) => `<label><input type="checkbox" data-mp="${k}.${i}"${p[k][i] ? ' checked' : ''}> ${'XYZ'[i]}</label>`).join('')}</div>`;
    return '';
  }
  function modCardHtml(md, i, n) {
    const M = MODS[md.type];
    const a0 = (activeEntry() || { mods: [] }).mods;
    const btn = (a, label, text, extra) => `<button type="button" class="te-mbtn" data-m="${a}" title="${esc(label)}" aria-label="${esc(label)}"${extra || ''}>${text}</button>`;
    return `<div class="te-mod${md.on ? '' : ' off'}" data-mid="${md.id}">
      <div class="te-mh">
        ${btn('fold', md.open ? '設定をたたむ' : '設定をひらく', md.open ? '▾' : '▸', ` aria-expanded="${md.open}"`)}
        <span class="te-mn">${esc(M.label)}</span>
        ${btn('vis', md.on ? 'ビューポートに反映中(クリックでオフ)' : 'オフ(クリックでオン)', svg(md.on ? 'eye' : 'eyeoff'))}
        ${btn('up', '上へ(先に計算します)', '↑', i <= pinCount(a0) || M.pin === 'top' ? ' disabled' : '')}
        ${btn('down', '下へ', '↓', i === n - 1 || M.pin === 'top' ? ' disabled' : '')}
        ${btn('apply', 'ここまでを適用(上から、このモディファイアまでを元のメッシュへ焼き込みます。オフのものは焼き込まずに外れます)', '適用')}
        ${btn('del', '削除', '×')}
      </div>
      ${md.open ? `<div class="te-mb">${M.fields.map((f) => modFieldHtml(md, f)).join('') || '<p class="te-empty">設定はありません</p>'}${M.hint ? `<p class="te-empty">${esc(M.hint)}</p>` : ''}</div>` : ''}
    </div>`;
  }
  function renderMods(a) {
    const box = q('.te-mods');
    if (!box) return;
    const warn = (a.modWarn || []).join('\n');
    const needObj = a.mods.some((x) => MODS[x.type] && MODS[x.type].fields.some((f) => f.t === 'obj'));
    const sig = (EDIT ? 'E' : SCULPT ? 'S' : 'O') + a.id + '|' + JSON.stringify(a.mods) + (needObj ? '|' + O.list.map((o) => o.id + ':' + o.name).join(',') : '');
    const w = box.querySelector('[data-mw]');
    if (w && modKeepDom) {
      box.dataset.sig = sig;
      w.textContent = warn;
      w.hidden = !warn;
      return;
    }
    if (box.dataset.sig === sig) {
      if (w) {
        w.textContent = warn;
        w.hidden = !warn;
      }
      return;
    }
    box.dataset.sig = sig;
    if (SCULPT) {
      box.innerHTML = `<div class="te-sh">モディファイア${a.mods.length ? ` (${a.mods.length})` : ''}</div><p class="te-empty">スカルプト中は、モディファイアを適用していない元のメッシュを彫ります。モディファイアの追加・設定は、Tab でオブジェクトモードへ戻ってから行います。</p>`;
      return;
    }
    if (EDIT) {
      box.innerHTML = `<div class="te-sh">モディファイア${a.mods.length ? ` (${a.mods.length})` : ''}</div><p class="te-empty">編集モード中は、モディファイアを適用していない元のメッシュを表示します。モディファイアの追加・設定は、Tab でオブジェクトモードへ戻ってから行います。</p>`;
      return;
    }
    box.innerHTML = `<div class="te-sh">モディファイア${a.mods.length ? ` (${a.mods.length})` : ''}</div>
      ${a.mods.map((md, i) => modCardHtml(md, i, a.mods.length)).join('')}
      <button type="button" class="te-mbtn te-madd" data-m="add">＋ モディファイアを追加</button>
      ${a.mods.length ? '<button type="button" class="te-mbtn te-madd" data-m="applyall" title="オフのものを除く、すべてのモディファイアを元のメッシュへ焼き込みます">すべて適用</button>' : ''}
      <p class="te-empty" data-mw ${warn ? '' : 'hidden'}>${esc(warn)}</p>`;
    xPropsRendered('mods');
  }
  const modAddItems = (a) => Object.keys(MODS).filter((k) => !MODS[k].hidden).map((k) => ({ label: MODS[k].label, key: '', act: () => addMod(a, k), disabled: !a || !!EDIT || !!SCULPT }));
  function clearMods(e) {
    if (!e || !e.mods.length) return;
    e.mods = [];
    modsChanged(e, 'モディファイアをすべて削除');
  }
  function wireMods() {
    const pp = q('.te-pp');
    pp.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-m]');
      if (!b || !b.closest('.te-mods')) return;
      const a = activeEntry();
      if (!a || EDIT || SCULPT || b.disabled) return;
      const card = b.closest('.te-mod');
      const id = card ? +card.dataset.mid : null;
      const act = b.dataset.m;
      if (act === 'add') {
        const r = b.getBoundingClientRect();
        openMenu(modAddItems(a), r.left, r.bottom + 2);
      } else if (act === 'applyall') applyMods(a, null);
      else if (act === 'fold') {
        const md = a.mods.find((m) => m.id === id);
        if (md) {
          md.open = !md.open;
          renderMods(a);
        }
      } else if (act === 'vis') toggleMod(a, id);
      else if (act === 'up') moveMod(a, id, -1);
      else if (act === 'down') moveMod(a, id, 1);
      else if (act === 'apply') applyMods(a, id);
      else if (act === 'del') removeMod(a, id);
    });
    pp.addEventListener('change', (ev) => {
      const el = ev.target;
      if (!el.dataset || !el.dataset.mp || !el.closest('.te-mods')) return;
      const a = activeEntry();
      const card = el.closest('.te-mod');
      const md = a && !EDIT && !SCULPT && card ? a.mods.find((m) => m.id === +card.dataset.mid) : null;
      if (!md) return;
      const path = el.dataset.mp;
      const f = MODS[md.type].fields.find((x) => x.k === path.split('.')[0]);
      let val;
      if (el.type === 'checkbox') val = el.checked;
      else if (el.tagName === 'SELECT') val = el.value;
      else {
        val = parseFloat(el.value);
        if (!Number.isFinite(val)) {
          q('.te-mods').dataset.sig = '';
          return renderMods(a);
        }
        if (f.t === 'int') val = Math.round(val);
        if (f.min != null) val = Math.max(f.min, val);
        if (f.max != null) val = Math.min(f.max, val);
        el.value = fmt(val);
      }
      modKeepDom = !(el.type === 'checkbox' || el.tagName === 'SELECT');
      setModParam(a, md.id, path, val);
      modKeepDom = false;
    });
  }

  // ボタンの押下状態・無効状態をいまの状態に合わせる
  function syncControls() {
    const rdy = ready();
    const set = (sel, fn) => {
      const el = q(sel);
      if (el) fn(el);
    };
    const has = !SCULPT && (EDIT ? editEntry().es.v.size > 0 : selEntries().length > 0);
    const canUndo = H.idx > 0 && !SES && !STK;
    const canRedo = H.idx < H.stack.length - 1 && !SES && !STK;
    root.dataset.mode = S.mode;
    for (const b of root.querySelectorAll('[data-tool]')) {
      b.setAttribute('aria-pressed', String(S.tool === b.dataset.tool && !SCULPT));
      b.disabled = !!SCULPT; // スカルプト中は、選択・ギズモのツールは使わない
    }
    for (const b of root.querySelectorAll('[data-sm]')) b.setAttribute('aria-pressed', String(S.smode === b.dataset.sm));
    set('[data-tog="xray"]', (b) => b.setAttribute('aria-pressed', String(S.xray)));
    set('[data-act="mode"]', (b) => {
      b.disabled = !rdy;
      b.setAttribute('aria-pressed', String(S.mode === 'edit'));
    });
    for (const b of root.querySelectorAll('[data-op]')) b.disabled = !(EDIT && editEntry().es.v.size);
    set('[data-tog="extend"]', (b) => b.setAttribute('aria-pressed', String(S.extend)));
    set('[data-tog="prop"]', (b) => b.setAttribute('aria-pressed', String(S.prop.on)));
    set('[data-tog="mirror"]', (b) => b.setAttribute('aria-pressed', String(S.mirror.x)));
    set('[data-act="sculpt"]', (b) => {
      b.disabled = !rdy;
      b.setAttribute('aria-pressed', String(S.mode === 'sculpt'));
    });
    set('[data-act="add"]', (b) => (b.disabled = !rdy || !!EDIT || !!SCULPT));
    set('[data-act="dup"]', (b) => (b.disabled = !has));
    set('[data-act="del"]', (b) => (b.disabled = !has));
    set('.te-tools [data-act="undo"]', (b) => {
      b.disabled = !canUndo;
      b.title = b.ariaLabel = '元に戻す(Ctrl+Z)' + (canUndo ? ': ' + H.stack[H.idx].label : '');
    });
    set('.te-tools [data-act="redo"]', (b) => {
      b.disabled = !canRedo;
      b.title = b.ariaLabel = 'やり直す(Ctrl+Shift+Z)' + (canRedo ? ': ' + H.stack[H.idx + 1].label : '');
    });
    for (const b of root.querySelectorAll('[data-nav]')) {
      b.setAttribute('aria-pressed', String(S.nav === b.dataset.nav));
      b.disabled = !rdy;
    }
    for (const a of ['ortho', 'focus', 'all', 'views']) set(`.te-nav [data-act="${a}"]`, (b) => (b.disabled = !rdy));
    set('[data-act="ortho"]', (b) => (b.textContent = VW.ortho ? '平行' : '透視'));
    for (const p of root.querySelectorAll('[data-pill]')) {
      const k = p.dataset.pill;
      p.disabled = !rdy;
      if (k === 'frame') p.textContent = '座標系: ' + (FRAME_LABEL[S.frame] || 'グローバル');
      else if (k === 'pivot') p.textContent = 'ピボット: ' + (PIVOT_LABEL[S.pivot] || '中央値');
      else if (k === 'snapto') p.textContent = 'スナップ先: ' + (SNAP_LABEL[S.snapTo] || '増分');
      else p.setAttribute('aria-pressed', String({ snap: S.snap, wire: S.wire, grid: S.grid }[k]));
    }
  }
  function updateUI() {
    if (S.tool !== 'knife') KN = null;
    if (!root) return;
    renderOutliner();
    renderProps();
    syncControls();
    renderRP();
    renderSP();
    updateHud();
    for (const b of root.querySelectorAll('.te-ws[data-ws]')) b.setAttribute('aria-selected', String(b.dataset.ws === UVE.ws));
    syncUV();
    uvInvalidate();
    xSyncUI();
    syncModeTitle();
  }
  // 拡張モード中は、画面のモード表示(data-mode)に出る
  function syncModeTitle() {
    root.dataset.mode = S.mode;
  }

  function wireUI() {
    root.addEventListener(
      'pointerdown',
      (e) => {
        if (MENU && !MENU.contains(e.target) && !e.target.closest('[data-menu]')) closeMenu();
      },
      true,
    );
    q('.te-menubar').addEventListener('click', (e) => {
      // 作業画面のタブだけを対象にする(root 自身にも data-ws が付くので、'[data-ws]' だけだとメニューのクリックまで奪ってしまう)
      const w = e.target.closest('.te-ws[data-ws]');
      if (w) return setWorkspace(w.dataset.ws);
      const b = e.target.closest('[data-menu]');
      if (!b) return;
      if (MENU && b.classList.contains('open')) return closeMenu();
      const r = b.getBoundingClientRect();
      openMenu(menuItems(b.dataset.menu), r.left, r.bottom, '', b);
    });
    q('.te-tools').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.xt) return xToolbarClick(b.dataset.xt);
      if (b.dataset.tool) {
        S.tool = b.dataset.tool;
        updateUI();
        invalidate();
      } else if (b.dataset.tog === 'extend') {
        S.extend = !S.extend;
        updateUI();
      } else if (b.dataset.tog === 'xray') setXray(!S.xray);
      else if (b.dataset.tog === 'prop') setProp(!S.prop.on);
      else if (b.dataset.tog === 'mirror') setMirror('x');
      else if (b.dataset.sm) setSMode(b.dataset.sm);
      else if (b.dataset.op) EDIT_ACTIONS[b.dataset.op](false);
      else if (b.dataset.act === 'mode') EDIT ? exitEdit() : enterEdit();
      else if (b.dataset.act === 'sculpt') SCULPT ? exitSculpt() : enterSculpt();
      else if (b.dataset.act === 'add') {
        const r = b.getBoundingClientRect();
        openMenu(addItems(), r.right + 4, r.top);
      } else if (b.dataset.act === 'dup') duplicateSel();
      else if (b.dataset.act === 'del') {
        if (EDIT) {
          const r = b.getBoundingClientRect();
          openMenu(deleteItems(), r.right + 4, r.top);
        } else deleteSel();
      }
      else if (b.dataset.act === 'undo') undo();
      else if (b.dataset.act === 'redo') redo();
    });
    q('.te-nav').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.nav) {
        S.nav = S.nav === b.dataset.nav ? null : b.dataset.nav;
        updateUI();
        invalidate();
      } else if (b.dataset.act === 'ortho') toggleOrtho();
      else if (b.dataset.act === 'focus') frameObjects(true);
      else if (b.dataset.act === 'all') frameObjects(false);
      else if (b.dataset.act === 'views') {
        const r = b.getBoundingClientRect();
        openMenu(viewItems(), r.left - 6, r.top, 'right');
      }
    });
    q('.te-pills').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pill]');
      if (!b || b.disabled) return;
      const k = b.dataset.pill;
      const pillMenu = (items) => {
        const r = b.getBoundingClientRect();
        openMenu(items, r.left, r.bottom + 4);
      };
      if (k === 'frame') pillMenu(frameItems());
      else if (k === 'pivot') pillMenu(pivotItems());
      else if (k === 'snapto') pillMenu(snapToItems());
      else if (k === 'snap') setSnap(!S.snap);
      else if (k === 'wire') setWire(!S.wire);
      else if (k === 'grid') setGrid(!S.grid);
    });
    const ol = q('.te-ol');
    ol.addEventListener('click', (e) => {
      const row = e.target.closest('.te-row');
      if (!row || e.target.closest('input')) return;
      const id = +row.dataset.id;
      if (e.target.closest('[data-fold]')) {
        EXT.parent.fold(id, !X.fold.has(id));
        return;
      }
      const xb = e.target.closest('[data-xb]');
      if (xb) {
        const d = X.rowBtns.find((x) => x.id === xb.dataset.xb);
        if (d && d.act) xtry('行ボタン', d.act, pubEntry(entry(id)));
        return;
      }
      if (e.target.closest('[data-eye]')) return toggleVisible(id);
      if (EDIT || SCULPT) return editBlocked();
      clickSelect(id, e.shiftKey || e.ctrlKey || e.metaKey || S.extend);
    });
    ol.addEventListener('dblclick', (e) => {
      const row = e.target.closest('.te-row');
      if (row && !e.target.closest('[data-eye]') && !e.target.closest('input')) beginRename(row, +row.dataset.id);
    });
  }

  /* ============================ 10. ヘルプ ============================ */
  function openDialog(title, bodyHtml) {
    if (q('.te-ov')) return;
    closeMenu();
    const ov = document.createElement('div');
    ov.className = 'te-ov';
    ov.innerHTML = `<div class="te-dlg" role="dialog" aria-label="${esc(title)}">
      <h2>${esc(title)}</h2><div class="te-db">${bodyHtml}</div>
      <div class="te-da"><button type="button">閉じる</button></div></div>`;
    const close = () => {
      ov.remove();
      root.focus({ preventScroll: true });
    };
    ov.querySelector('button').onclick = close;
    ov.addEventListener('pointerdown', (e) => {
      if (e.target === ov) close();
    });
    ov.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    });
    root.append(ov);
    ov.querySelector('button').focus();
  }

  function showStatus() {
    const threeRow =
      S.three === 'ready'
        ? `<span class="ok">読み込み済み(Three.js r${esc(global.THREE.REVISION)})</span>`
        : S.three === 'idle' || S.three === 'loading'
          ? '<span class="no">読み込み中</span>'
          : `<span class="no">使えません: ${esc(S.threeError)}</span>`;
    const rows = FEATURES.map(
      (f) =>
        `<tr><td>Phase ${f.phase}</td><td>${esc(f.name)}${f.note ? `<br><span style="color:var(--te-dim);font-size:12px">${esc(f.note)}</span>` : ''}</td><td class="${f.done ? 'ok' : 'no'}">${f.done ? '実装済み' : '未実装'}</td></tr>`,
    ).join('');
    openDialog(
      '3Dエディターの実装状況',
      `<p>いまは <b>Phase ${curPhase()}(${PHASE_NAMES[curPhase()]})</b> までできています。下の「未実装」は、まだ使えません。<br>
      <b>Three.js:</b> ${threeRow}</p><table><tbody>${rows}</tbody></table>
      <p style="color:var(--te-dim);font-size:12px">いまできること: 形状の追加(立方体・UV球・円柱・円錐・トーラス・平面)、選択(クリック・ボックス・アウトライナー)、移動/回転/拡大縮小(ギズモ・G/R/Sキー・数値入力・スナップ・ローカル軸)、複製・削除・表示/非表示、名前と位置・回転・拡大縮小の数値編集、元に戻す/やり直す、視点の回転・平行移動・ズーム・前/右/上などの視点・透視/平行、選択へ寄る、ワイヤーフレーム。保存・読み込みはまだできません(Phase 10)。ページを閉じる・再読み込みすると、作ったオブジェクトは消えます。<br>編集モード(Tab): 頂点・辺・面の選択(クリック・ボックス・広げる/狭める・つながった部分・辺ループ/リング・透過表示)、移動/回転/拡大縮小(ギズモ・G/R/S)、押し出し、差し込み、ループカット、面の分割、削除、溶解、結合(中心・崩壊・距離)、面の作成、複製、分離、面の反転・法線を外向き、スムーズ/フラットシェード、三角化、頂点をなめらかに、選択した頂点の座標の数値入力。編集できるのはアクティブなオブジェクト1つです。ベベル・ブリッジ・ナイフ・辺スライド・複数オブジェクトの同時編集は未実装です。<br>モディファイア: ミラー・配列・サブディビジョン・ソリッド化・変形・スムーズ・三角化・頂点の結合(非破壊の積み重ね・適用)。<br>スカルプト(Shift+Tab): ドロー・クレイ・膨張・スムーズ・平ら・つまむ・クリース・グラブ、半径・強さ・減衰・間隔・反転・前面のみ・X/Y/Z対称・ペンの筆圧、細分化、シェード切り替え。マスク・ダイナミックトポロジー・リメッシュ・マルチレゾは未実装です。<br>マテリアル: 1つのオブジェクトに複数のスロット(面ごとに割り当て)、ベースカラー・粗さ・メタリック・発光・不透明度(ブレンド)・片面表示、画像テクスチャ(ベースカラー・粗さ・ノーマル・発光。ファイルの読み込み・手続き画像)、タイル・ずらし・回転。UV: スマート/立方体/円柱/球/ビューからの投影、シームで切って展開(LSCM)、島のパック、UV編集ワークスペース(選択・移動・回転・拡大縮小・反転・数値入力)。ノードでのマテリアル・テクスチャペイント・ベイク・複数UVマップ・UVの縫い合わせ・ピン留めは未実装です。</p>`,
    );
  }
  function showHelp() {
    const t = (rows) => `<table><tbody>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</tbody></table>`;
    openDialog(
      '3Dエディターの操作一覧',
      `<h3>視点(PC)</h3>${t([
        ['中ボタンドラッグ', '回転(Shift+中ボタン: 平行移動 / Ctrl+中ボタン: ズーム)'],
        ['Alt+左ドラッグ', '中ボタンがないとき用の回転(Shift: 平行移動 / Ctrl: ズーム)'],
        ['ホイール', 'ズーム(Shift+ホイール: 上下に平行移動)'],
        ['テンキー 1 / 3 / 7', '前面 / 右面 / 上面(Ctrl を押すと反対側。平行投影になります)'],
        ['テンキー 5 / 4 6 8 2 / . / + -', '透視⇔平行 / 15°回転 / 選択へ寄る / ズーム'],
        ['Home', '全体表示'],
      ])}
      <h3>選択・追加・編集(PC)</h3>${t([
        ['クリック / Shift+クリック', '選択 / 追加・解除(Ctrl も同じ)。何もないところをクリックで選択解除'],
        ['ドラッグ(選択ツール)', 'ボックス選択(枠に少しでもかかったオブジェクトを選びます)'],
        ['A / Alt+A / Ctrl+I', 'すべて選択 / 解除 / 反転'],
        ['Shift+A', '追加メニュー(マウスの位置に出ます)'],
        ['Shift+D / X・Delete', '複製して移動を始める / 削除'],
        ['H / Shift+H / Alt+H', '非表示 / 選択以外を非表示 / すべて表示'],
        ['Ctrl+Z / Ctrl+Shift+Z', '元に戻す / やり直す'],
      ])}
      <h3>Blender互換の操作(PC・タブレット)</h3>${t([
        ['右クリック / タブレットは長押し', 'コンテキストメニュー(オブジェクト・編集・スカルプトで内容が変わります)。ドラッグすると出ません'],
        ['Z / Ctrl+Tab', '表示切り替えメニュー(ワイヤー・ソリッド・マテリアル・レンダー・X線) / モード切り替えメニュー'],
        ['N / T', 'サイドパネル(アウトライナー・プロパティ) / ツールバーの表示・非表示(PCの横長画面)'],
        ['F2', 'アクティブなオブジェクトの名前を変更'],
        ['Ctrl+J', 'オブジェクトの統合(選んだメッシュを、アクティブなオブジェクトにまとめる)'],
        ['Ctrl+A', 'トランスフォームを適用(位置・回転・拡大縮小を頂点に焼き込む)'],
        ['. / ,', 'ピボットポイントのメニュー(中央値・境界ボックスの中心・3Dカーソル・個別の原点・アクティブ)/ 座標系のメニュー(グローバル・ローカル・法線・ビュー・親)'],
        ['スナップ先(上のボタン)', '移動のスナップ先: 増分・頂点・辺・辺の中心・面。ドラッグ中、近い対象に黄色い丸が出て吸着します(Ctrl でオン/オフ)'],
        ['Shift+S / Shift+右クリック', 'スナップ・3Dカーソルのメニュー / 3Dカーソルをクリックした場所に置く(Shift+C で原点へ)'],
        ['Ctrl+M / Shift+G', 'オブジェクトのミラー / 似たオブジェクトを選ぶ'],
        ['P(編集モード)', '分離メニュー(選んだ面・ばらばらのパーツ・マテリアルごとに別のオブジェクトへ)'],
        ['Alt+G / Alt+R / Alt+S', '位置 / 回転 / 拡大縮小をクリア(選択中のオブジェクト)'],
        ['B', '次のドラッグを1回だけボックス選択にする(Esc・右クリックで中止)'],
        ['テンキー / ・ Shift+C', 'ローカルビュー(選択だけ表示、もう一度で戻る) / 全体表示'],
        ['Ctrl+テンキー 4 6 8 2', '視点を平行移動'],
        ['Alt+クリック(編集モード)', '辺ループ選択(Shift で追加)。Alt+ドラッグは従来どおり回転'],
        ['Ctrl+V / Ctrl+E / Ctrl+F・Alt+M', '編集モード: 頂点 / 辺 / 面のメニュー・結合メニュー'],
        ['Ctrl+B', '編集モード: ベベル(辺の面取り。調整パネルで幅・分割数)'],
        ['J / Alt+J / Y', '編集モード: 頂点を接続 / 三角形を四角形に / 分割(切り離し)'],
        ['Alt+E / Alt+S', '編集モード: 押し出しメニュー(個別押し出し) / 縮小・拡大(法線方向)'],
        ['K', '編集モード: ナイフ(クリックで点を打ち、Enter で確定。面の中にも打てます。Shift+クリック=吸着なし / ドラッグは直線 / C=貫通 / Backspace=1つ戻る / Esc・右クリック=取り消し・終了)'],
        ['H / Shift+H / Alt+H', '編集モード: 隠す / 選択以外を隠す / すべて表示'],
        ['V / Shift+V / G G', '編集モード: リップ(裂く) / 頂点スライド / エッジスライド(Gをもう一度)'],
        ['C', '円選択(Shift・Ctrl で解除、ホイールで円の大きさ。オブジェクトモードでも使えます)'],
        ['Alt+O', '編集モード: 比例編集を「つながった部分のみ」に切り替え'],
        ['O', '編集モード: 比例編集(移動・回転・拡大縮小の途中でホイール/PageUpDown=半径)'],
        ['Shift+G', '編集モード: 似たものを選ぶ(向き・面積・辺の数など)'],
      ])}
      <h3>変形(PC)</h3>${t([
        ['G / R / S', '移動 / 回転 / 拡大縮小を始める(マウスを動かす)'],
        ['X / Y / Z', '軸を固定。もう一度押すとグローバル⇔ローカル。Shift+X/Y/Z はその軸以外(移動・拡大縮小)'],
        ['数字キー', '数値で指定(移動はm・回転は度・拡大縮小は倍率)。- で符号反転、Backspace で消す'],
        ['Enter / クリック', '確定'],
        ['Esc / 右クリック', '取り消し'],
        ['Shift / Ctrl', '精密(動きが10分の1) / スナップのオン・オフを反転'],
      ])}
      <h3>編集モード(Tab で出入り)</h3>${t([
        ['1 / 2 / 3', '頂点 / 辺 / 面の選択モード(左のボタンでも切り替え)'],
        ['クリック / Shift+クリック / ドラッグ', '選択 / 追加・解除 / ボックス選択。奥に隠れた要素は選びません(Alt+Z の透過表示で選べます)'],
        ['A / Alt+A / Ctrl+I', 'すべて選択 / 解除 / 反転'],
        ['Ctrl+テンキー + / -', '選択を広げる / 狭める。Ctrl+L: つながった部分を選択。「選択」メニュー: 辺ループ・辺リング'],
        ['G / R / S', '選んだ頂点を移動 / 回転 / 拡大縮小(軸固定・数値入力はオブジェクトモードと同じ)'],
        ['E', '押し出し(面は法線方向に動く。辺も可)。Esc で押し出しごと取り消し'],
        ['I', '差し込み。右下の調整パネルで、厚み・深さ・個別を変えられます'],
        ['Ctrl+R', 'ループカット: 四角形の面にマウスを合わせると黄色の候補が出ます。クリックで確定、右下のパネルで分割数・位置'],
        ['X / Delete', '削除(頂点・辺・面)。Ctrl+X: 溶解。M: 結合。F: 面を作成。Shift+D: 複製。P: 選択した面を分離。Shift+N: 法線を外向きに'],
        ['メッシュメニュー', '上のほかに、面の分割・面の反転・スムーズ/フラットシェード・三角化・頂点をなめらかに'],
        ['プロパティ', '選んだ頂点の中央値(X・Y・Z)を数値で変更できます'],
      ])}
      <h3>モディファイア(オブジェクトモード)</h3>${t([
        ['追加', '「モディファイア」メニュー、またはプロパティの「＋ モディファイアを追加」。ミラー・配列・サブディビジョン・ソリッド化・変形・スムーズ・三角化・頂点の結合'],
        ['積み重ね', '上から順に計算します(↑↓で入れ替え)。目のボタンでオン/オフ、×で削除。元のメッシュは書き換わりません'],
        ['適用', '「適用」で、そのモディファイアまで(上から)の結果を元のメッシュへ焼き込みます。「すべて適用」も可。元に戻すで戻せます'],
        ['編集モード', '編集モード中は元のメッシュを表示します(モディファイアの追加・設定はオブジェクトモードで)'],
        ['タブレット', 'PCと同じボタンで操作できます(キー操作は不要です)'],
      ])}
      <h3>スカルプト(Shift+Tab で出入り。メニュー「スカルプト」・左のブラシのボタンでも)</h3>${t([
        ['ドラッグ', 'ブラシで彫る(アクティブなオブジェクト1つ)。最初にオブジェクトのないところを押しても、ブラシが上に入った時点から彫り始めます'],
        ['1〜8', 'ブラシの切り替え: ドロー・クレイ・膨張・スムーズ・平ら・つまむ・クリース・グラブ'],
        ['[ / ] (Shiftで大きく)', '半径を小さく / 大きく(画面内パネルのスライダーでも変更)'],
        ['Ctrl+ドラッグ / Shift+ドラッグ', '効果を反転 / 一時的にスムーズ(グラブを除く)'],
        ['Shift+X / Y / Z', 'ローカル軸での対称のオン・オフ(原点を通る面)'],
        ['Esc', '描いている途中のストロークを取り消す'],
        ['細分化', '頂点が足りないと細かく彫れません。パネルの「細分化(形を保つ)」で面を4分割(「丸める」は Catmull-Clark)。元に戻すで戻せます'],
        ['Ctrl+Z', '1ストロークごとに元に戻す・やり直す'],
        ['スカルプト中にできないこと', 'オブジェクトの追加・複製・削除・非表示・選択の変更・モディファイアの追加(Tab でオブジェクトモードへ戻ってから)。スカルプト中は、モディファイアを通さない元のメッシュを彫ります'],
        ['タブレット', 'ペン: そのまま彫れます(筆圧→強さ/サイズ)。指: 既定は視点操作。パネルの「指で描く」をオンにすると、指1本で彫れます(2本目の指が触れると、そのストロークは取り消して視点操作に切り替わります)。設定はすべて画面内パネルから'],
      ])}
      <h3>マテリアル・テクスチャ(プロパティの「マテリアル」/メニュー「マテリアル」)</h3>${t([
        ['スロット', '1つのオブジェクトに複数のマテリアルを使えます。「スロット追加」で増やし、編集モードで面を選んで「割り当て」。「選択」でそのスロットの面を選べます'],
        ['新規マテリアル', 'スロットにマテリアルを作ります。色・粗さ・メタリック・発光・ブレンド(不透明・アルファブレンド・アルファクリップ)・片面表示を設定できます'],
        ['テクスチャ', 'ベースカラー・粗さ・ノーマル・発光に画像を選びます。「画像を読み込む」でPNG・JPEG・WebPなど、「手続き画像を追加」でチェッカー・UVグリッド・グラデーション・ノイズ。タイル・ずらし・回転で配置します'],
        ['履歴', '色などを変えたあと元に戻す・やり直すで戻せます。マテリアルは、複製したオブジェクトで共有されます(片方を変えると両方が変わります)'],
      ])}
      <h3>UV(メニュー「UV」。編集モードで U キーでも)</h3>${t([
        ['展開・投影', 'シームで展開 / スマートUV投影 / 立方体・円柱・球 / ビューから投影 / 初期のUVに戻す。編集モードで面を選んでいると、その面だけに行います'],
        ['シーム', '編集モードで辺を選び、メニュー「UV」→「シームをマーク」。シーム(赤い辺)で切り開いて展開します。閉じた形は、シームがないと展開できないのでスマートUV投影で代わりにします'],
        ['UV編集ワークスペース', '上のタブ「UV編集」。左にUV、右に3D。選択・移動・回転・拡大縮小(G/R/S)、頂点/面(1/3)、A 全選択、Alt+A 解除、L つなげて選択、反転U/V、90°回転、パック、スナップ、数値入力。ホイール/ピンチで拡大、右・中ボタン/2本指で移動、Home で全体表示'],
        ['編集のあとのUV', '押し出し・分割・分離などで形が変わっても、UVとシームは引き継がれます(新しくできた面は、近い面のUVから求めます)'],
      ])}
      <h3>タブレット(指・ペン)</h3>${t([
        ['指1本ドラッグ', '視点を回転(右上のナビボタンで平行移動・ズームに切り替え)'],
        ['指2本', 'ピンチでズーム、同時に動かして平行移動'],
        ['タップ', '選択(何もないところで選択解除)。複数選択は左の「追加選択」をオンに'],
        ['ペン', '選択・ボックス選択・ギズモ操作。視点はナビボタンをオンにするか、指で操作'],
        ['ギズモ', '移動/回転/拡大縮小ツールで出る持ち手を、指やペンで直接ドラッグ'],
        ['右上のボタン', '回転・平行移動・ズームのモード、透視/平行、選択へ寄る、全体表示、視点'],
        ['画面内ボタン', 'スナップ・座標系・ワイヤー・グリッドは、ビューポート左上のボタンで切り替え'],
      ])}${xHelpHtml(t)}`,
    );
  }

  /* ============================ 11. 開閉・ナビ連携 ============================ */
  // この画面が開いている間は、背後(コスチュームエディターなど)へキー・貼り付け・ドロップが届かないようにする
  function wireIsolation() {
    for (const t of ['keydown', 'keyup', 'paste', 'copy', 'cut']) root.addEventListener(t, (e) => e.stopPropagation());
    for (const t of ['dragover', 'drop']) {
      root.addEventListener(t, (e) => {
        e.preventDefault();
        e.stopPropagation();
      });
    }
    // キーボード: 3Dエディターのショートカットを処理し、背後のショートカットへは渡さない(最初に受け取るため capture)
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('keyup', onKey, true);
    root.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('input,select,textarea,button,[tabindex="0"]')) root.focus({ preventScroll: true });
    });
    root.addEventListener('gesturestart', (e) => e.preventDefault()); // iOS Safari のピンチ拡大でページが動かないように
    V.view.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function open() {
    build();
    // 音エディターなど、ほかの画面で鳴っている音は止める
    try {
      global.PaintAudio?.stop();
    } catch (_) {}
    S.open = true;
    root.hidden = false;
    root.focus({ preventScroll: true });
    initViewport();
    resize();
    updateUI();
    return Promise.resolve();
  }

  function close() {
    if (!S.open) return;
    if (SES) endSession(false);
    if (UVE.ws !== 'layout') setWorkspace('layout');
    if (EDIT) exitEdit();
    if (SCULPT) exitSculpt();
    DR = null;
    PT.clear();
    V.box = null;
    closeMenu();
    S.open = false;
    root.hidden = true;
    if (V.raf) cancelAnimationFrame(V.raf);
    V.raf = 0;
  }

  // 切り替えボタン(PaintNav)に「3D」を足す。animation.js 側のコードは変更せず、外側から包む
  (function hookNav() {
    const N = global.PaintNav;
    if (!N || N._three) return;
    N._three = true;
    try {
      if (typeof IC !== 'undefined') IC.nv_3d = '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>';
    } catch (_) {}
    N.list.push(['three', 'nv_3d', '3D', '3Dエディター: Blender風の3D制作画面へ']);
    const orig = N.go;
    N.go = function (t) {
      if (t === 'three') {
        if (S.open) return;
        orig.call(N, 'costume'); // 開いているほかのエディターを閉じて、土台のコスチューム画面へ戻す
        return open();
      }
      if (S.open) close();
      return orig.apply(N, arguments);
    };
  })();

  // メニューバーに「3D」ボタンを追加(エディターのボタンの並びの最後)
  (function addMenuButton() {
    const M = document.querySelector('#mbar');
    if (!M) return;
    const b = document.createElement('button');
    b.id = 'three_open';
    b.type = 'button';
    b.className = 'mbtn';
    b.innerHTML = (typeof ic === 'function' ? ic('nv_3d', 20) : '') + '<span>3D</span>';
    b.setAttribute('aria-label', '3Dエディター');
    b.title = '3Dエディター: Blender風の3D制作画面';
    b.onclick = () => (global.PaintNav ? global.PaintNav.go('three') : open());
    const a = document.querySelector('#ae_open') || document.querySelector('#composer_open');
    if (a) a.after(b);
    else M.append(b);
  })();

  /* ============================ 5j. 拡張API(PaintThree.ext)= G0 共通基盤 ============================ */
  // Phase 6〜10 を「別ファイル」で作れるようにするための入口。ここに何も登録しなければ、Phase 1〜5 の動きは変わらない。
  //   ・登録口(register / add / use / on)はどれも、画面を作る前(open 前)に呼んでよい。画面ができたときにまとめて反映する。
  //   ・登録した関数の中でエラーが出ても、3Dエディター本体は止めない(console.error に出す)。
  //   ・データは JSON 互換(+ Float32Array などのタイプ配列)。オブジェクトごとの拡張データは e.x.<モジュールのキー>、シーン全体は ext.sceneData.<キー>
  const X = {
    ev: new Map(), readyFns: [], readyDone: false,
    contrib: new Map(), sceneData: {}, restoring: false,
    stages: ['animate', 'constraint', 'rig', 'geometry', 'render'],
    evalFns: { animate: [], constraint: [], rig: [], geometry: [], render: [] },
    picks: new Map(), topoFns: [], matProviders: [], imgSources: new Map(),
    menus: new Map(), menuDefs: new Map(), toolbar: new Map(), wsDefs: new Map(), wsPanels: new Map(),
    modes: new Map(), keyFns: [], ptrFns: [], sections: new Map(), propCbs: [],
    badges: [], rowBtns: [], serial: new Map(), animProv: new Map(), helpSections: [],
    huds: [], // タッチ用の操作バーの内容を返す関数(拡張から追加できる)
    before: [], after: [], overlays: [], pendingScene: [], sceneObjs: new Set(),
    camOv: null, renderFn: null, studio: true, fold: new Set(), tlTouched: false,
  };
  const BASE_MENU_ORDER = { edit: 100, object: 150, add: 200, mod: 300, sculpt: 400, material: 500, uv: 600, select: 700, mesh: 800, view: 900, help: 1000 };
  const PHASE_NAMES = ['土台', 'オブジェクト管理・基本操作', '編集モード', 'モディファイア', 'スカルプト', 'マテリアル・テクスチャ・UV', 'ノードエディター', 'カメラ・ライト・レンダリング', 'タイムライン・キーフレーム', 'ボーン・IK', '保存・読み込み・書き出し'];
  const IDM = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const xfn = (v) => (typeof v === 'function' ? v() : v);
  const xtry = (label, fn, a, b, c) => {
    try {
      return fn(a, b, c);
    } catch (err) {
      console.error('[PaintThree.ext] ' + label + ':', err);
      return undefined;
    }
  };
  function xOn(name, fn) {
    if (typeof fn !== 'function') return () => {};
    if (!X.ev.has(name)) X.ev.set(name, new Set());
    X.ev.get(name).add(fn);
    return () => xOff(name, fn);
  }
  const xOff = (name, fn) => {
    const s = X.ev.get(name);
    if (s) s.delete(fn);
  };
  function xEmit(name, payload) {
    const s = X.ev.get(name);
    if (!s || !s.size) return;
    for (const f of [...s]) xtry('イベント ' + name, f, payload);
  }

  /* ---- JSON互換データの複製・署名(履歴・保存で使う) ---- */
  function xclone(v) {
    if (v == null || typeof v !== 'object') return v;
    if (ArrayBuffer.isView(v)) return typeof v.slice === 'function' ? v.slice() : v;
    if (Array.isArray(v)) return v.map(xclone);
    const r = {};
    for (const k of Object.keys(v)) r[k] = xclone(v[k]);
    return r;
  }
  function xsig(v) {
    return JSON.stringify(v, (k, x) => {
      if (x && ArrayBuffer.isView(x) && !(x instanceof DataView)) {
        let h = 2166136261;
        const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
        for (let i = 0; i < u.length; i++) {
          h ^= u[i];
          h = Math.imul(h, 16777619);
        }
        return '#' + x.constructor.name + x.length + ':' + (h >>> 0);
      }
      return x;
    });
  }
  function xreplace(dst, src) {
    for (const k of Object.keys(dst)) delete dst[k];
    for (const k of Object.keys(src)) dst[k] = src[k];
    return dst;
  }
  const emptyEM = () => mkEM([], [], []);

  /* ---- 親子関係の土台(G0-4) ----
     e.parent = 親の id(なければ null)、e.parentInv = 親の逆行列(16個の数値。Blender の「親の逆行列」と同じ。なければ null)。
     シーングラフ: 親あり → 親.mesh の子の「リンク(行列 = parentInv)」の子に e.mesh を置く。
     よって 子のワールド = 親のワールド × parentInv × 子のローカル(e.mesh.position/quaternion/scale)。UI に出る位置・回転・拡大縮小はローカルの値。
     親を非表示にすると、子も見えなくなる(Three.js の仕様)。 */
  function isVis(e) {
    for (let c = e; c; c = c.parent != null ? entry(c.parent) : null) if (!c.mesh.visible) return false;
    return true;
  }
  const parented = (e) => !!e.mesh.parent && e.mesh.parent !== V.scene;
  function wTRS(e) {
    const T = global.THREE;
    if (!parented(e)) return { p: e.mesh.position.clone(), q: e.mesh.quaternion.clone(), s: e.mesh.scale.clone() };
    e.mesh.updateWorldMatrix(true, false);
    const p = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
    e.mesh.matrixWorld.decompose(p, q, s);
    return { p, q, s };
  }
  const wPos = (e) => (parented(e) ? wTRS(e).p : e.mesh.position.clone());
  const wQuat = (e) => (parented(e) ? wTRS(e).q : e.mesh.quaternion);
  const wScale = (e) => (parented(e) ? wTRS(e).s : e.mesh.scale);
  function setWTRS(e, p, q, s) {
    const m = e.mesh;
    if (!parented(e)) {
      m.position.copy(p);
      m.quaternion.copy(q);
      m.scale.copy(s);
      return;
    }
    const T = global.THREE;
    m.parent.updateWorldMatrix(true, false);
    const loc = new T.Matrix4().copy(m.parent.matrixWorld).invert().multiply(new T.Matrix4().compose(p, q, s));
    loc.decompose(m.position, m.quaternion, m.scale);
  }
  function attachLink(e, pe, pinv) {
    const T = global.THREE;
    const m = e.mesh;
    if (m.parent) m.parent.remove(m);
    if (e.link) {
      if (e.link.parent) e.link.parent.remove(e.link);
      e.link = null;
    }
    e.parent = pe ? pe.id : null;
    e.parentInv = pe && pinv ? pinv.slice() : null;
    if (!pe) {
      V.scene.add(m);
      return;
    }
    const lk = new T.Object3D();
    lk.matrixAutoUpdate = false;
    lk.matrix.fromArray(e.parentInv || IDM);
    lk.matrixWorldNeedsUpdate = true;
    pe.mesh.add(lk);
    lk.add(m);
    e.link = lk;
  }
  const isAncestor = (a, e) => {
    for (let c = e; c; c = c.parent != null ? entry(c.parent) : null) if (c === a) return true;
    return false;
  };
  // keep=true(既定): 見た目の位置を変えない(親の逆行列を入れる)。keep=false: 逆行列なし(子は親の中の同じローカル値へ移る)
  function setParentOf(e, pe, keep) {
    if (!e) return false;
    if (pe && (pe === e || isAncestor(e, pe))) return false; // 自分自身・子孫を親にはできない(循環)
    const w = wTRS(e);
    attachLink(e, null, null);
    setWTRS(e, w.p, w.q, w.s);
    if (pe) {
      let pinv = null;
      if (keep !== false) {
        pe.mesh.updateWorldMatrix(true, false);
        pinv = new (global.THREE.Matrix4)().copy(pe.mesh.matrixWorld).invert().toArray();
      }
      attachLink(e, pe, pinv);
    }
    return true;
  }
  function clearParentOf(e, keep) {
    if (!e || e.parent == null) return false;
    const w = wTRS(e);
    attachLink(e, null, null);
    if (keep !== false) setWTRS(e, w.p, w.q, w.s);
    return true;
  }
  const childrenOf = (id) => O.list.filter((c) => c.parent === id);
  // アウトライナーの並び(親 → 子の深さ優先。子は O.list の順)。折りたたまれた親の子孫は出さない
  function treeRows() {
    const rows = [];
    const seen = new Set();
    const walk = (e, depth) => {
      if (seen.has(e.id)) return;
      seen.add(e.id);
      const kids = childrenOf(e.id);
      rows.push({ e, depth, kids: kids.length, folded: X.fold.has(e.id) });
      if (!X.fold.has(e.id)) for (const k of kids) walk(k, depth + 1);
    };
    for (const e of O.list) if (e.parent == null || !entry(e.parent)) walk(e, 0);
    return rows;
  }
  // 複製: 親も一緒に複製したときは、新しい親へつなぎ替える
  function dupParents(pairs) {
    const map = new Map(pairs.map(([s, n]) => [s.id, n]));
    for (const [s, n] of pairs) {
      if (s.parent == null) continue;
      const pe = map.get(s.parent) || entry(s.parent);
      if (pe) attachLink(n, pe, s.parentInv);
    }
  }

  /* ---- 履歴の拡張(G0-2) ---- */
  function xSnapExtra(prev) {
    const sds = xsig(X.sceneData);
    const out = { sd: prev && prev.sds === sds ? prev.sd : xclone(X.sceneData), sds, cx: {}, cso: {} };
    for (const [k, c] of X.contrib) {
      const sg = c.sig ? String(xtry('履歴 sig ' + k, c.sig)) : null;
      if (sg != null && prev && prev.cso && prev.cso[k] === sg && prev.cx && k in prev.cx) {
        out.cx[k] = prev.cx[k];
        out.cso[k] = sg;
        continue;
      }
      const v = xclone(xtry('履歴 capture ' + k, c.capture));
      out.cx[k] = v;
      out.cso[k] = sg != null ? sg : xsig(v);
    }
    out.cs = JSON.stringify(out.cso);
    return out;
  }
  function xRestoreExtra(s) {
    if (s.sds != null && xsig(X.sceneData) !== s.sds) xreplace(X.sceneData, xclone(s.sd || {}));
    for (const [k, c] of X.contrib) {
      if (!s.cx || !(k in s.cx)) continue;
      const cur = c.sig ? String(xtry('履歴 sig ' + k, c.sig)) : xsig(xtry('履歴 capture ' + k, c.capture));
      if (cur !== s.cso[k]) xtry('履歴 apply ' + k, c.apply, xclone(s.cx[k]));
    }
  }

  /* ---- 表示用のオブジェクト情報(モジュールへ渡す) ---- */
  const pubEntry = (e) =>
    e && {
      id: e.id, name: e.name, kind: e.kind, type: e.type || 'mesh', parent: e.parent, visible: e.mesh.visible,
      selected: O.sel.has(e.id), active: O.active === e.id, x: e.x, object3d: e.mesh,
    };
  function xAddEntry(kind, o) {
    o = o || {};
    if (!ready() || !KINDS[kind]) return null;
    if (EDIT || SCULPT) return editBlocked(), null;
    const e = createEntry(kind, { name: o.name, em: o.em, x: o.x, slots: o.slots, mods: o.mods });
    if (o.t) e.mesh.position.fromArray(o.t);
    if (o.q) e.mesh.quaternion.fromArray(o.q);
    if (o.s) e.mesh.scale.fromArray(o.s);
    if (o.parent != null && entry(o.parent)) setParentOf(e, entry(o.parent), o.keepTransform);
    if (o.select !== false) setSelection([e.id], e.id);
    if (o.commit !== false) commit('追加: ' + e.name);
    return pubEntry(e);
  }

  /* ---- メニュー(G0-5) ---- */
  function xMenuItems(name, base) {
    const defs = X.menus.get(name);
    if (!defs || !defs.length) return base;
    const norm = (it) => (it.sep ? it : Object.assign({}, it, { label: xfn(it.label), key: xfn(it.key), disabled: !!xfn(it.disabled), check: xfn(it.check) }));
    const start = [];
    const end = [];
    for (const d of defs.slice().sort((a, b) => a.order - b.order)) {
      const items = (xtry('メニュー ' + name, () => xfn(d.items)) || []).map(norm).filter((it) => it.sep || it.label);
      if (!items.length) continue;
      (d.at === 'start' ? start : end).push(...items);
    }
    const out = base.slice();
    if (start.length) out.unshift(...start, ...(out.length ? [{ sep: 1 }] : []));
    if (end.length) {
      if (out.length && !out[out.length - 1].sep) out.push({ sep: 1 });
      out.push(...end);
    }
    return out;
  }
  function xSyncMenubar() {
    if (!root) return;
    const bar = q('.te-menubar');
    const sp = bar.querySelector('.te-sp');
    // 追加のワークスペース(タブ)
    for (const [id, d] of X.wsDefs) {
      if (bar.querySelector(`.te-ws[data-ws="${id}"]`)) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'te-ws';
      b.setAttribute('role', 'tab');
      b.dataset.ws = id;
      b.setAttribute('aria-selected', 'false');
      b.title = d.title || 'ワークスペース: ' + d.label;
      b.textContent = d.label;
      const after = [...bar.querySelectorAll('.te-ws')].pop();
      after.after(b);
    }
    // 追加のメニュー
    const list = [...X.menuDefs].sort((a, b) => a[1].order - b[1].order);
    for (const [id, d] of list) {
      let b = bar.querySelector(`[data-menu="${id}"]`);
      if (b) {
        b.textContent = d.label;
        continue;
      }
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'te-xmenu';
      b.dataset.menu = id;
      b.setAttribute('aria-haspopup', 'menu');
      b.textContent = d.label;
      const ord = (el) => (el.classList.contains('te-xmenu') ? X.menuDefs.get(el.dataset.menu).order : BASE_MENU_ORDER[el.dataset.menu] || 0);
      const peers = [...bar.querySelectorAll('[data-menu]')].filter((el) => el !== b);
      const nxt = peers.find((el) => ord(el) > d.order);
      if (nxt) nxt.before(b);
      else sp.before(b);
    }
  }

  /* ---- 左のツールバー ---- */
  function xSyncToolbar() {
    if (!root) return;
    const box = q('.te-tools');
    const list = [...X.toolbar.values()].sort((a, b) => a.order - b.order);
    for (const d of list) {
      let b = box.querySelector(`[data-xt="${d.id}"]`);
      if (!b) {
        if (!box.querySelector('.te-xsep')) box.insertAdjacentHTML('beforeend', '<div class="te-tsep te-xsep"></div>');
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'te-tb';
        b.dataset.xt = d.id;
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', d.label);
        b.title = d.label;
        b.innerHTML = String(d.icon || '').trim().startsWith('<') ? `<svg viewBox="0 0 24 24" aria-hidden="true">${d.icon}</svg>` : `<span class="te-xt">${esc(d.icon || d.label.slice(0, 2))}</span>`;
        box.append(b);
      }
      b.hidden = d.show ? !xfn(d.show) : false;
      b.disabled = !ready() || !!xfn(d.disabled);
      if (d.pressed) b.setAttribute('aria-pressed', String(!!xfn(d.pressed)));
      else b.removeAttribute('aria-pressed');
    }
    for (const b of box.querySelectorAll('[data-xt]')) if (!X.toolbar.has(b.dataset.xt)) b.remove();
  }
  function xToolbarClick(id) {
    const d = X.toolbar.get(id);
    if (d && d.act) xtry('ツール ' + id, d.act);
    updateUI();
  }

  /* ---- ワークスペース(G0-5) ---- */
  const wsOk = (ws) => ws === 'layout' || ws === 'uv' || X.wsDefs.has(ws);
  function xWsCss() {
    let st = document.getElementById('three-editor-ext-css');
    if (!st) {
      st = document.createElement('style');
      st.id = 'three-editor-ext-css';
      document.head.append(st);
    }
    let css = '';
    for (const [id, d] of X.wsDefs) {
      const L = d.layout;
      const grid = (g) => `grid-template-columns:${g.columns};grid-template-rows:${g.rows};grid-template-areas:${g.areas.map((r) => `"${r}"`).join(' ')}`;
      css += `#three-editor[data-ws="${id}"] .te-body{${grid(L)}}\n`;
      css += `@media (max-width:820px){#three-editor[data-ws="${id}"] .te-body{${grid(L.narrow)}}}\n`;
      css += `#three-editor .te-xp[data-xws="${id}"]{display:none}\n#three-editor[data-ws="${id}"] .te-xp[data-xws="${id}"]{display:flex}\n`;
    }
    st.textContent = css;
  }
  function xSyncWorkspacePanels() {
    if (!root) return;
    const b = body();
    for (const [id, d] of X.wsDefs) {
      for (const name of d.panels) {
        const key = id + ':' + name;
        if (X.wsPanels.has(key)) continue;
        const el = document.createElement('section');
        el.className = 'te-xp';
        el.dataset.xws = id;
        el.dataset.xp = name;
        el.style.gridArea = name;
        el.setAttribute('aria-label', d.label + ': ' + name);
        b.append(el);
        X.wsPanels.set(key, el);
        if (d.onPanel) xtry('ワークスペース ' + id, d.onPanel, name, el);
      }
    }
  }

  /* ---- プロパティの追加欄(G0-5) ---- */
  function xSyncSections(a) {
    const host = q('[data-f="xsec"]');
    if (!host || !a) return;
    const defs = [...X.sections.values()].sort((m, n) => m.order - n.order);
    const keep = new Set();
    for (const d of defs) {
      const show = !d.when || !!xtry('プロパティ ' + d.id, d.when, pubEntry(a));
      let box = host.querySelector(`[data-xs="${d.id}"]`);
      if (!show) {
        if (box) box.remove();
        continue;
      }
      keep.add(d.id);
      let first = false;
      if (!box || box._eid !== a.id) {
        if (box) box.remove();
        box = document.createElement('div');
        box.className = 'te-sec te-xsec';
        box.dataset.xs = d.id;
        box._eid = a.id;
        box.innerHTML = `<div class="te-sh">${esc(d.title)}</div><div class="te-xbody"></div>`;
        first = true;
      }
      if (box.parentNode !== host) host.append(box);
      xtry('プロパティ ' + d.id, d.render, box.querySelector('.te-xbody'), pubEntry(a), first);
      if (first) xPropsRendered('section');
    }
    for (const box of [...host.children]) if (!keep.has(box.dataset.xs)) box.remove();
    // 順序をそろえる
    let prev = null;
    for (const d of defs) {
      const box = host.querySelector(`[data-xs="${d.id}"]`);
      if (!box) continue;
      if (prev ? prev.nextElementSibling !== box : host.firstElementChild !== box) (prev ? prev.after(box) : host.prepend(box));
      prev = box;
    }
  }
  function xPropsRendered(scope) {
    const pp = q('.te-pp');
    for (const f of X.propCbs) xtry('プロパティ描画後', f, { root: pp, scope });
  }

  /* ---- アウトライナー・ダイアログ・通知 ---- */
  function xBadgesHtml(e) {
    let h = '';
    for (const f of X.badges) {
      const b = xtry('バッジ', f, pubEntry(e));
      if (!b) continue;
      h += typeof b === 'string' ? `<span class="te-bdg">${b}</span>` : `<span class="te-bdg" title="${esc(b.title || '')}">${b.html || ''}</span>`;
    }
    return h;
  }
  function xRowBtnsHtml(e) {
    let h = '';
    for (const d of X.rowBtns) {
      if (d.show && !xtry('行ボタン', d.show, pubEntry(e))) continue;
      h += `<button type="button" class="te-eye te-xrb" data-xb="${esc(d.id)}" aria-label="${esc(d.title || d.id)}" title="${esc(d.title || d.id)}">${d.html || ''}</button>`;
    }
    return h;
  }
  function xDialog(o) {
    if (!root) return null;
    o = o || {};
    const old = q('.te-ov');
    if (old) old.remove();
    closeMenu();
    const ov = document.createElement('div');
    ov.className = 'te-ov';
    ov.innerHTML = `<div class="te-dlg" role="dialog" aria-label="${esc(o.title || '')}"><h2>${esc(o.title || '')}</h2><div class="te-db"></div><div class="te-da"></div></div>`;
    const bodyEl = ov.querySelector('.te-db');
    if (o.body instanceof Node) bodyEl.append(o.body);
    else bodyEl.innerHTML = String(o.body == null ? '' : o.body);
    if (o.width) ov.querySelector('.te-dlg').style.width = typeof o.width === 'number' ? o.width + 'px' : o.width;
    let closed = false;
    const close = (why) => {
      if (closed) return;
      closed = true;
      ov.remove();
      root.focus({ preventScroll: true });
      if (o.onClose) xtry('ダイアログ', o.onClose, why);
    };
    const btns = o.buttons && o.buttons.length ? o.buttons : [{ label: '閉じる', primary: true }];
    const da = ov.querySelector('.te-da');
    for (const b of btns) {
      const el = document.createElement('button');
      el.type = 'button';
      el.textContent = b.label;
      if (!b.primary && btns.length > 1) el.classList.add('sec');
      el.onclick = () => {
        const r = b.act ? xtry('ダイアログのボタン', b.act, { close, body: bodyEl }) : undefined;
        if (r !== false) close(b.label);
      };
      da.append(el);
    }
    ov.addEventListener('pointerdown', (e) => {
      if (e.target === ov && o.dismiss !== false) close('outside');
    });
    ov.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && o.dismiss !== false) {
        e.preventDefault();
        close('escape');
      }
    });
    root.append(ov);
    const first = ov.querySelector('input,select,textarea') || da.querySelector('button.te-prim,button:not(.sec)') || da.querySelector('button');
    if (first) first.focus({ preventScroll: true });
    return { el: ov, body: bodyEl, close };
  }
  function xToast(text, ms) {
    if (!V.info) return;
    setStatusTemp(String(text == null ? '' : text), ms);
  }

  /* ---- ビューポート(G0-6) ---- */
  function xFrame() {
    for (const st of X.stages) for (const f of X.evalFns[st]) xtry('評価 ' + st, f, { stage: st, reason: 'frame' });
    xEmit('frame', { camera: V.cam });
    const ctx = { renderer: V.r, scene: V.scene, camera: V.cam, THREE: global.THREE };
    for (const f of X.before) xtry('描画前', f, ctx);
  }
  function xAfterRender() {
    const ctx = { renderer: V.r, scene: V.scene, camera: V.cam, THREE: global.THREE };
    for (const f of X.after) xtry('描画後', f, ctx);
  }
  function xRender() {
    if (X.renderFn) {
      const ok = xtry('描画', () => {
        X.renderFn(V.r, V.scene, V.cam, () => V.r.render(V.scene, V.cam));
        return true;
      });
      if (ok) return;
    }
    V.r.render(V.scene, V.cam);
  }
  function xOverlays(c) {
    if (!X.overlays.length) return;
    const info = { w: V.w, h: V.h, dpr: V.dpr, project: (p) => toScreen(p.isVector3 ? p : new (global.THREE.Vector3)(...p)), camera: V.cam };
    for (const f of X.overlays) {
      c.save();
      xtry('オーバーレイ', f, c, info);
      c.restore();
    }
  }
  function xSetStudio(on) {
    X.studio = !!on;
    if (V.hemi) V.hemi.visible = X.studio;
    if (V.sun) V.sun.visible = X.studio;
    invalidate();
  }
  function xSetCamOv(cam) {
    X.camOv = cam || null;
    applyCamera();
    invalidate();
  }
  function xFlushScene() {
    for (const o of X.pendingScene) V.scene.add(o);
    X.pendingScene = [];
  }

  /* ---- 素材(G0-7) ---- */
  function xMatFromProviders(mat) {
    for (const pv of X.matProviders) {
      const m = xtry('マテリアルの提供元', pv, mat, { THREE: global.THREE, texture: texOf, images: IMG });
      if (m && m.isMaterial) {
        m.userData = m.userData || {};
        if (!m.userData.base) m.userData.base = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite };
        return m;
      }
    }
    return null;
  }
  function xImageAdd(el, name, link, kind) {
    if (!el || !(el.width || el.naturalWidth)) return null;
    if (IMG.list.length >= IMG_LIMIT) {
      setStatusTemp(`画像は ${IMG_LIMIT} 枚までです`);
      return null;
    }
    const im = { id: IMG.next++, name: String(name || '画像').slice(0, 60), kind: kind || 'ext', src: null, w: el.width || el.naturalWidth, h: el.height || el.naturalHeight, el, link: link || null };
    IMG.list.push(im);
    IMG.map.set(im.id, im);
    updateUI();
    return im;
  }
  function xImageUpdate(id, el) {
    const im = IMG.map.get(id);
    if (!im || !el) return false;
    im.el = el;
    im.w = el.width || el.naturalWidth;
    im.h = el.height || el.naturalHeight;
    for (const m of MAT.list) if (Object.values(m.tex || {}).includes(id)) matTouched(m.id);
    updateUI();
    return true;
  }
  function xImgSourcesSig() {
    return [...X.imgSources.keys()].join(',');
  }
  function xImgSourceButtons() {
    return [...X.imgSources.values()]
      .map((d) => `<button type="button" class="te-spk" data-mc="imgsrc" data-src="${esc(d.id)}" title="${esc(d.title || d.label)}">${esc(d.label)}</button>`)
      .join('');
  }
  async function xImgSourcePick(srcId, a) {
    const d = X.imgSources.get(srcId);
    if (!d) return;
    let r = null;
    try {
      r = await d.pick({ entry: a ? pubEntry(a) : null, material: activeMat(a) });
    } catch (err) {
      setStatusTemp('画像を取り込めませんでした: ' + err.message);
      return;
    }
    if (!r) return;
    const el = r.canvas || r.el || r.image;
    const im = xImageAdd(el, r.name || d.label, r.link, d.id);
    const m = activeMat(activeEntry());
    if (im && m && m.tex.base == null) matSet(m.id, { tex: { base: im.id } }, 'テクスチャ: ' + im.name);
  }

  /* ---- モディファイア(G0-8) ---- */
  const pinCount = (list) => {
    let n = 0;
    while (n < list.length && MODS[list[n].type] && MODS[list[n].type].pin === 'top') n++;
    return n;
  };
  function extTopo(e, oldEm, newEm) {
    if (!e || oldEm === newEm) return;
    for (const f of X.topoFns) xtry('形の変化', f, pubEntry(e), oldEm, newEm);
    xEmit('topologyChange', { id: e.id, old: oldEm, nw: newEm });
  }

  /* ---- アニメーション可能なプロパティ(G0-10) ---- */
  const apOwner = (path) => String(path).split('/')[0];
  const apRel = (path) => String(path).split('/').slice(1).join('/');
  function apProvider(owner) {
    for (const p of X.animProv.values()) if (p.match ? p.match(owner) : owner.split(':')[0] === p.id) return p;
    return null;
  }
  function liveMat(id) {
    const m = MAT.map.get(id);
    if (!m) return;
    const T = global.THREE;
    let fallback = false;
    for (const e of usersOf(id)) {
      const arr = meshMats(e);
      e.slots.forEach((sid, i) => {
        if (sid !== id) return;
        const mt = arr[Math.min(i, arr.length - 1)];
        if (!mt || !mt.isMeshStandardMaterial || mt.type !== 'MeshStandardMaterial') {
          fallback = true;
          return;
        }
        mt.color.set(m.color);
        mt.roughness = clamp(+m.rough, 0, 1);
        mt.metalness = clamp(+m.metal, 0, 1);
        mt.emissive.set(m.emit);
        mt.emissiveIntensity = Math.max(0, +m.emitStr || 0);
        if (m.blend === 'blend') {
          mt.opacity = clamp(+m.opacity, 0, 1);
          mt.userData.base = Object.assign({}, mt.userData.base, { opacity: mt.opacity });
        }
        for (const k of ['map', 'roughnessMap', 'normalMap', 'emissiveMap']) {
          const t = mt[k];
          if (!t) continue;
          t.repeat.set(+m.tile[0] || 1, +m.tile[1] || 1);
          t.offset.set(+m.off[0] || 0, +m.off[1] || 0);
          t.rotation = deg2rad(+m.rot || 0);
        }
        if (mt.normalMap) mt.normalScale.set(+m.normalStr || 0, +m.normalStr || 0);
      });
    }
    if (fallback) matTouched(id);
    invalidate();
  }
  const MAT_AP = {
    color: ['ベースカラー', 'color'], emit: ['発光の色', 'color'], rough: ['粗さ', 'float', 0, 1], metal: ['メタリック', 'float', 0, 1],
    emitStr: ['発光の強さ', 'float', 0, 100], opacity: ['不透明度', 'float', 0, 1], normalStr: ['ノーマルの強さ', 'float', 0, 10], rot: ['テクスチャの回転(°)', 'float', -360, 360],
    'tile.0': ['タイル U', 'float'], 'tile.1': ['タイル V', 'float'], 'off.0': ['ずらし U', 'float'], 'off.1': ['ずらし V', 'float'],
  };
  const OBJ_AP = {
    'pos.0': ['位置 X', 'float'], 'pos.1': ['位置 Y', 'float'], 'pos.2': ['位置 Z', 'float'],
    'rot.0': ['回転 X(°)', 'float'], 'rot.1': ['回転 Y(°)', 'float'], 'rot.2': ['回転 Z(°)', 'float'],
    'scale.0': ['拡大縮小 X', 'float'], 'scale.1': ['拡大縮小 Y', 'float'], 'scale.2': ['拡大縮小 Z', 'float'],
    'rotq.0': ['回転(クォータニオン) X', 'float'], 'rotq.1': ['回転(クォータニオン) Y', 'float'], 'rotq.2': ['回転(クォータニオン) Z', 'float'], 'rotq.3': ['回転(クォータニオン) W', 'float'],
    visible: ['表示', 'bool'],
  };
  const modPathOf = (rel) => {
    const m = /^mod\.(\d+)\.([A-Za-z0-9_]+)(?:\.(\d+))?$/.exec(rel);
    return m ? { id: +m[1], k: m[2], i: m[3] != null ? +m[3] : null } : null;
  };
  const BUILTIN_AP = {
    obj: {
      id: 'obj',
      owners: () => O.list.map((e) => ({ key: 'obj:' + e.id, label: e.name })),
      list(owner) {
        const e = entry(+owner.split(':')[1]);
        if (!e) return [];
        const r = Object.keys(OBJ_AP).map((p) => ({ path: owner + '/' + p, rel: p, label: OBJ_AP[p][0], type: OBJ_AP[p][1], group: p === 'visible' ? '表示' : 'トランスフォーム' }));
        for (const md of e.mods) {
          const M = MODS[md.type];
          if (!M) continue;
          for (const f of M.fields) {
            if (f.t === 'num' || f.t === 'int') r.push({ path: `${owner}/mod.${md.id}.${f.k}`, rel: `mod.${md.id}.${f.k}`, label: f.label, type: f.t === 'int' ? 'int' : 'float', group: 'モディファイア: ' + M.label, min: f.min, max: f.max });
            else if (f.t === 'bool') r.push({ path: `${owner}/mod.${md.id}.${f.k}`, rel: `mod.${md.id}.${f.k}`, label: f.label, type: 'bool', group: 'モディファイア: ' + M.label });
            else if (f.t === 'vec3') for (let i = 0; i < 3; i++) r.push({ path: `${owner}/mod.${md.id}.${f.k}.${i}`, rel: `mod.${md.id}.${f.k}.${i}`, label: `${f.label} ${'XYZ'[i]}`, type: 'float', group: 'モディファイア: ' + M.label });
          }
        }
        return r;
      },
      get(path) {
        const e = entry(+apOwner(path).split(':')[1]);
        const rel = apRel(path);
        if (!e) return undefined;
        const m = e.mesh;
        if (rel === 'visible') return m.visible;
        let r = /^(pos|rot|scale|rotq)\.(\d)$/.exec(rel);
        if (r) {
          const i = +r[2];
          if (r[1] === 'pos') return m.position.getComponent(i);
          if (r[1] === 'scale') return m.scale.getComponent(i);
          if (r[1] === 'rotq') return m.quaternion.toArray()[i];
          return (([m.rotation.x, m.rotation.y, m.rotation.z][i] * 180) / Math.PI);
        }
        r = modPathOf(rel);
        if (r) {
          const md = e.mods.find((x) => x.id === r.id);
          if (!md) return undefined;
          return r.i != null ? md.p[r.k][r.i] : md.p[r.k];
        }
        return undefined;
      },
      set(path, v) {
        const e = entry(+apOwner(path).split(':')[1]);
        const rel = apRel(path);
        if (!e) return false;
        const m = e.mesh;
        if (rel === 'visible') {
          m.visible = !!v;
          refreshOutlines();
        } else {
          let r = /^(pos|rot|scale|rotq)\.(\d)$/.exec(rel);
          if (r) {
            const i = +r[2];
            if (r[1] === 'pos') m.position.setComponent(i, +v);
            else if (r[1] === 'scale') m.scale.setComponent(i, Math.abs(+v) < 1e-4 ? 1e-4 : +v);
            else if (r[1] === 'rotq') {
              const a = m.quaternion.toArray();
              a[i] = +v;
              m.quaternion.fromArray(a).normalize();
            } else {
              const a = [m.rotation.x, m.rotation.y, m.rotation.z];
              a[i] = (+v * Math.PI) / 180;
              m.rotation.set(a[0], a[1], a[2]);
            }
          } else {
            r = modPathOf(rel);
            const md = r && e.mods.find((x) => x.id === r.id);
            if (!md) return false;
            if (r.i != null) md.p[r.k][r.i] = v;
            else md.p[r.k] = v;
            rebuildGeo(e); // 形が変わるのは、モディファイアの値を動かしたときだけ
          }
        }
        syncProps();
        invalidate();
        return true;
      },
    },
    mat: {
      id: 'mat',
      owners: () => MAT.list.map((m) => ({ key: 'mat:' + m.id, label: m.name })),
      list(owner) {
        const m = MAT.map.get(+owner.split(':')[1]);
        if (!m) return [];
        return Object.keys(MAT_AP).map((k) => ({ path: owner + '/' + k, rel: k, label: MAT_AP[k][0], type: MAT_AP[k][1], group: 'マテリアル', min: MAT_AP[k][2], max: MAT_AP[k][3] }));
      },
      get(path) {
        const m = MAT.map.get(+apOwner(path).split(':')[1]);
        const k = apRel(path);
        if (!m || !MAT_AP[k]) return undefined;
        const r = /^(tile|off)\.(\d)$/.exec(k);
        return r ? m[r[1]][+r[2]] : m[k];
      },
      set(path, v) {
        const m = MAT.map.get(+apOwner(path).split(':')[1]);
        const k = apRel(path);
        if (!m || !MAT_AP[k]) return false;
        const r = /^(tile|off)\.(\d)$/.exec(k);
        if (r) m[r[1]][+r[2]] = +v;
        else if (MAT_AP[k][1] === 'color') m[k] = String(v);
        else m[k] = +v;
        liveMat(m.id);
        syncProps();
        return true;
      },
    },
  };
  X.animProv.set('obj', BUILTIN_AP.obj);
  X.animProv.set('mat', BUILTIN_AP.mat);

  /* ---- 保存の登録口(G0-11)・データの出し入れ(P10 用) ---- */
  const imgToPlain = (im) => ({ id: im.id, kind: im.kind, name: im.name, w: im.w, h: im.h, src: im.src || null, link: im.link ? xclone(im.link) : null, el: im.el });
  function exportScene() {
    return {
      format: 'EditorS-3D', version: 1, units: 'm', up: 'Y',
      objects: O.list.map((e) => ({
        id: e.id, name: e.name, type: e.type || 'mesh', kind: e.kind, parent: e.parent, parentInv: e.parentInv ? e.parentInv.slice() : null,
        t: e.mesh.position.toArray(), q: e.mesh.quaternion.toArray(), s: e.mesh.scale.toArray(), visible: e.mesh.visible,
        slots: e.slots.slice(), mods: e.mods.map((m) => ({ id: m.id, type: m.type, on: m.on, p: xclone(m.p) })),
        mesh: e.em.v.length ? { v: e.em.v.map((p) => p.slice()), f: e.em.f.map((f) => f.slice()), sm: e.em.sm.slice(), uv: e.em.uv ? uvDeep(e.em.uv) : null, seam: e.em.seam ? [...e.em.seam] : [],
          sharp: e.em.sharp ? [...e.em.sharp] : [], crease: e.em.crease ? [...e.em.crease] : [], bw: e.em.bw ? [...e.em.bw] : [] } : null,
        x: xclone(e.x),
      })),
      materials: JSON.parse(matsJSON()),
      images: IMG.list.map(imgToPlain),
      selection: { sel: [...O.sel], active: O.active },
      scene: { view: { t: VW.t.slice(), dist: VW.dist, yaw: VW.yaw, pitch: VW.pitch, ortho: VW.ortho }, data: xclone(X.sceneData) },
    };
  }
  function clearScene() {
    if (EDIT) exitEdit();
    if (SCULPT) exitSculpt();
    if (SES) endSession(false);
    for (const e of [...O.list]) removeEntry(e);
    O.sel = new Set();
    O.active = null;
    setMatsFromJSON('[]');
    MAT.next = 1;
    IMG.list = [];
    IMG.map = new Map();
    IMG.next = 1;
    xreplace(X.sceneData, {});
    for (const d of X.serial.values()) if (d.clear) xtry('保存 clear', d.clear);
    updateUI();
    invalidate();
  }
  function loadImagePlain(d) {
    return new Promise((resolve) => {
      const done = (el) => resolve(el);
      if (d.el) return done(d.el);
      if (d.src) {
        const img = new Image();
        img.onload = () => done(img);
        img.onerror = () => done(null);
        img.src = d.src;
        return;
      }
      if (PROC_IMAGES[d.kind]) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = d.w || 512;
        drawProc(d.kind, cv);
        return done(cv);
      }
      done(null);
    });
  }
  // 読み込み(append=false: 全部置き換え / true: 追記して id を振り直す)。Promise(画像のデコードが非同期のため)
  async function importScene(data, opt) {
    opt = opt || {};
    if (!ready() || !data || !Array.isArray(data.objects)) throw Error('3Dシーンのデータではありません');
    const append = !!opt.append;
    if (!append) clearScene();
    const imap = new Map();
    for (const d of data.images || []) {
      const el = await loadImagePlain(d);
      if (!el) continue;
      const im = xImageAdd(el, d.name, d.link, d.kind || 'file');
      if (im) {
        if (d.src) im.src = d.src;
        imap.set(d.id, im.id);
      }
    }
    const mmap = new Map();
    for (const d of data.materials || []) {
      const patch = xclone(d);
      delete patch.id;
      for (const k of Object.keys(patch.tex || {})) patch.tex[k] = patch.tex[k] != null && imap.has(patch.tex[k]) ? imap.get(patch.tex[k]) : null;
      const m = addMaterial(d.name, patch);
      if (m) mmap.set(d.id, m.id);
    }
    const omap = new Map();
    const made = [];
    for (const d of data.objects) {
      let em = null;
      if (d.mesh && d.mesh.v && d.mesh.v.length) {
        em = mkEM(d.mesh.v.map((p) => p.slice()), d.mesh.f.map((f) => f.slice()), d.mesh.sm ? d.mesh.sm.slice() : null);
        em.uv = d.mesh.uv ? uvDeep(d.mesh.uv) : null;
        em.seam = d.mesh.seam && d.mesh.seam.length ? new Set(d.mesh.seam) : null;
        em.sharp = d.mesh.sharp && d.mesh.sharp.length ? new Set(d.mesh.sharp) : null;
        em.crease = d.mesh.crease && d.mesh.crease.length ? new Map(d.mesh.crease) : null;
        em.bw = d.mesh.bw && d.mesh.bw.length ? new Map(d.mesh.bw) : null;
      }
      const kind = KINDS[d.kind] ? d.kind : 'mesh';
      const e = createEntry(kind, {
        id: append ? undefined : d.id, name: d.name, em: em || emptyEM(),
        mods: (d.mods || []).map((m) => ({ id: MODID++, type: m.type, on: m.on !== false, open: false, p: xclone(m.p) })),
        slots: (d.slots || []).map((id) => mmap.get(id)).filter((id) => id != null), x: d.x || {},
      });
      e.mesh.position.fromArray(d.t || [0, 0, 0]);
      e.mesh.quaternion.fromArray(d.q || [0, 0, 0, 1]);
      e.mesh.scale.fromArray(d.s || [1, 1, 1]);
      e.mesh.visible = d.visible !== false;
      omap.set(d.id, e);
      made.push([d, e]);
    }
    // 他のオブジェクトを指すモディファイアの参照(アーマチュアなど)を、新しいIDに付け替える
    for (const [, e] of made) {
      for (const md of e.mods) {
        const M = MODS[md.type];
        const keys = md.type === 'armature' ? ['arm'] : M ? M.fields.filter((f) => f.t === 'obj').map((f) => f.k) : [];
        for (const k of keys) if (md.p[k] !== '' && md.p[k] != null && omap.has(+md.p[k])) md.p[k] = md.type === 'armature' ? omap.get(+md.p[k]).id : String(omap.get(+md.p[k]).id);
      }
    }
    for (const [d, e] of made) {
      if (d.parent != null && omap.has(d.parent)) attachLink(e, omap.get(d.parent), d.parentInv);
      applyMaterials(e);
      rebuildGeo(e);
    }
    if (data.scene && data.scene.data) {
      const sd = xclone(data.scene.data);
      for (const k of Object.keys(sd)) X.sceneData[k] = sd[k];
    }
    const ids = made.map(([, e]) => e.id);
    if (!append && data.scene && data.scene.view) {
      const v = data.scene.view;
      if (v.t) VW.t = v.t.slice();
      if (v.dist) VW.dist = v.dist;
      if (v.yaw != null) VW.yaw = v.yaw;
      if (v.pitch != null) VW.pitch = v.pitch;
      VW.ortho = !!v.ortho;
      applyCamera();
    }
    setSelection(append ? ids : (data.selection && data.selection.sel ? data.selection.sel.filter((id) => omap.has(id)).map((id) => omap.get(id).id) : []), append ? ids[ids.length - 1] ?? null : data.selection && omap.has(data.selection.active) ? omap.get(data.selection.active).id : null);
    if (!append) {
      H.stack.length = 0;
      H.idx = -1;
    }
    commit(opt.label || (append ? '追記して読み込み' : '読み込み'));
    xEmit('sceneImport', { append, ids });
    return { ids, idMap: new Map([...omap].map(([k, e]) => [k, e.id])), materialMap: mmap, imageMap: imap };
  }

  /* ---- 入力(G0-5) ---- */
  function xKeyRun(e, phase) {
    if (!X.keyFns.length) return false;
    const ctx = { code: e.code, key: e.key, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, shift: e.shiftKey, mode: S.mode, event: e };
    for (const h of X.keyFns) {
      if ((phase === 'pre') !== h.priority >= 0) continue;
      if (h.mode && !(Array.isArray(h.mode) ? h.mode : [h.mode]).includes(S.mode)) continue;
      if (xtry('キー入力', h.fn, e, ctx)) return true;
    }
    return false;
  }
  // 指でちょんと触れた(動かさずに離した)とき、モードの処理が先に受け取れる(true を返すと、オブジェクトの選択はしない)
  function xPtrTap(e, p) {
    for (const h of X.ptrFns) {
      if (h.mode && !(Array.isArray(h.mode) ? h.mode : [h.mode]).includes(S.mode)) continue;
      if (h.h.tap && xtry('ポインター', h.h.tap, e, p)) return true;
    }
    return false;
  }
  function xPtrDown(e, p) {
    for (const h of X.ptrFns) {
      if (h.mode && !(Array.isArray(h.mode) ? h.mode : [h.mode]).includes(S.mode)) continue;
      if (h.h.down && xtry('ポインター', h.h.down, e, p)) return h.h;
    }
    return null;
  }

  /* ---- モード(G0-5) ---- */
  function xModeEnter(id) {
    const d = X.modes.get(id);
    if (!d || !ready()) return false;
    if (S.mode === id) return true;
    if (d.when && !xfn(d.when)) {
      xToast(d.whenMsg || d.label + 'モードに入れません(対象を選んでください)');
      return false;
    }
    if (SES) endSession(false);
    if (EDIT) exitEdit();
    if (SCULPT) exitSculpt();
    S.mode = id;
    xtry('モード ' + id, d.enter);
    updateUI();
    invalidate();
    return true;
  }
  function xModeExit() {
    if (X.modes.has(S.mode)) {
      S.mode = 'object';
      updateUI();
      invalidate();
    }
  }
  function xOnMode(prev, next) {
    const d = X.modes.get(prev);
    if (d && d.exit) xtry('モード ' + prev, d.exit, next);
    xEmit('modeChange', { mode: next, prev });
  }

  /* ---- ヘルプ ---- */
  function xHelpHtml(t) {
    return X.helpSections.map((s) => `<h3>${esc(s.title)}</h3>${t(s.rows.map((r) => [esc(r[0]), esc(r[1])]))}`).join('');
  }

  /* ---- 画面ができたときの反映 ---- */
  function xBuild() {
    xWsCss();
    xSyncMenubar();
    xSyncWorkspacePanels();
    xSyncToolbar();
  }
  function xSyncUI() {
    xSyncToolbar();
    for (const [id, d] of X.modes) {
      const b = root.querySelector(`[data-xt="mode:${id}"]`);
      if (b) b.setAttribute('aria-pressed', String(S.mode === id));
    }
  }
  function xFireReady() {
    if (X.readyDone) return;
    X.readyDone = true;
    xFlushScene();
    for (const f of X.readyFns.splice(0)) xtry('onReady', f, global.THREE);
  }
  function curPhase() {
    let n = 0;
    for (let i = 0; i <= 10; i++) {
      const f = FEATURES.find((x) => x.phase === i);
      if (!f || !f.done) break;
      n = i;
    }
    return Math.max(n, PHASE);
  }

  const EXT = {
    version: 1,
    get THREE() {
      return global.THREE || null;
    },
    isReady: ready,
    // G0-1
    onReady(fn) {
      if (typeof fn !== 'function') return;
      if (X.readyDone) xtry('onReady', fn, global.THREE);
      else X.readyFns.push(fn);
    },
    feature(phase, def) {
      def = def || {};
      let f = FEATURES.find((x) => x.phase === phase);
      if (!f) {
        f = { phase, name: def.name || PHASE_NAMES[phase] || String(phase), done: false };
        FEATURES.push(f);
        FEATURES.sort((a, b) => a.phase - b.phase);
      }
      if (def.name != null) f.name = def.name;
      if (def.done != null) f.done = !!def.done;
      if (def.note != null) f.note = def.note;
      return f;
    },
    help: {
      section(title, rows) {
        X.helpSections = X.helpSections.filter((s) => s.title !== title);
        X.helpSections.push({ title: String(title), rows: (rows || []).map((r) => [String(r[0]), String(r[1])]) });
      },
    },
    on: xOn,
    off: xOff,
    emit: xEmit,
    events: ['selection', 'objectAdd', 'objectRemove', 'transformCommit', 'frame', 'modeChange', 'topologyChange', 'historyCommit', 'historyRestore', 'sceneImport'],
    // G0-2
    get sceneData() {
      return X.sceneData;
    },
    history: {
      contribute(key, def) {
        if (!key || !def || typeof def.capture !== 'function' || typeof def.apply !== 'function') throw Error('history.contribute: key と { capture, apply } が必要です');
        X.contrib.set(String(key), def);
      },
      remove: (key) => X.contrib.delete(String(key)),
      commit: (label, replace) => commit(String(label || '変更'), !!replace),
      undo: () => undo(),
      redo: () => redo(),
      state: () => ({ index: H.idx, length: H.stack.length, label: H.stack[H.idx] ? H.stack[H.idx].label : null }),
    },
    clone: xclone,
    signature: xsig,
    // G0-3
    kinds: {
      register(kind, def) {
        def = def || {};
        if (KINDS[kind] && !KINDS[kind].ext) throw Error('既存の種別は上書きできません: ' + kind);
        KINDS[kind] = { label: def.label || kind, type: def.type || 'empty', gen: def.gen || emptyEM, noMenu: def.addable !== true, ext: true, create: def.create || null, dispose: def.dispose || null };
        if (def.icon) KIND_ICON[kind] = def.icon;
        updateUI();
        return kind;
      },
      list: () => Object.keys(KINDS),
      add: (kind, o) => xAddEntry(kind, o),
    },
    pick: {
      register(obj3d, entryId) {
        X.picks.set(obj3d, entryId);
        return () => X.picks.delete(obj3d);
      },
    },
    objects: {
      get: (id) => pubEntry(entry(id)),
      list: () => O.list.map(pubEntry),
      add: xAddEntry,
      remove(id, o) {
        const e = entry(id);
        if (!e || EDIT || SCULPT) return false;
        removeEntry(e);
        setSelection([...O.sel], O.active);
        if (!o || o.commit !== false) commit('削除');
        return true;
      },
      select: (ids, active) => setSelection(ids || [], active == null ? null : active),
      selection: () => ({ ids: [...O.sel], active: O.active }),
      setTransform(id, o) {
        const e = entry(id);
        if (!e) return false;
        if (o.t) e.mesh.position.fromArray(o.t);
        if (o.q) e.mesh.quaternion.fromArray(o.q);
        if (o.s) e.mesh.scale.fromArray(o.s);
        syncProps();
        invalidate();
        return true;
      },
      rename: renameEntry,
    },
    // G0-4
    parent: {
      set(childId, parentId, o) {
        o = o || {};
        const e = entry(childId);
        const pe = parentId == null ? null : entry(parentId);
        if (!e || (parentId != null && !pe) || EDIT || SCULPT) return false;
        if (!setParentOf(e, pe, o.keepTransform)) return false;
        updateUI();
        invalidate();
        if (o.commit !== false) commit(pe ? 'ペアレント設定' : 'ペアレント解除');
        return true;
      },
      clear(id, o) {
        o = o || {};
        const e = entry(id);
        if (!e || EDIT || SCULPT || !clearParentOf(e, o.keepTransform)) return false;
        updateUI();
        invalidate();
        if (o.commit !== false) commit('ペアレント解除');
        return true;
      },
      of: (id) => (entry(id) ? entry(id).parent : null),
      children: (id) => childrenOf(id).map((e) => e.id),
      descendants(id) {
        const r = [];
        const walk = (i) => {
          for (const c of childrenOf(i)) {
            r.push(c.id);
            walk(c.id);
          }
        };
        walk(id);
        return r;
      },
      world(id) {
        const e = entry(id);
        if (!e) return null;
        const w = wTRS(e);
        return { t: w.p.toArray(), q: w.q.toArray(), s: w.s.toArray() };
      },
      setWorld(id, w) {
        const e = entry(id);
        if (!e) return false;
        const T = global.THREE;
        const cur = wTRS(e);
        setWTRS(e, w.t ? new T.Vector3(...w.t) : cur.p, w.q ? new T.Quaternion(...w.q) : cur.q, w.s ? new T.Vector3(...w.s) : cur.s);
        syncProps();
        invalidate();
        return true;
      },
      matrixWorld(id) {
        const e = entry(id);
        if (!e) return null;
        e.mesh.updateWorldMatrix(true, false);
        return e.mesh.matrixWorld.toArray();
      },
      fold(id, on) {
        if (on) X.fold.add(id);
        else X.fold.delete(id);
        updateUI();
      },
      isFolded: (id) => X.fold.has(id),
    },
    // G0-5
    ui: {
      // タッチ用の操作バーの内容を返す関数を足す(返す記述は、変形中 / 変形していないとき の2通り。three-editor.js の meshHud を参照)
      touchHud(fn) {
        X.huds.push(fn);
        invalidate();
        return () => X.huds.splice(X.huds.indexOf(fn), 1);
      },
      menu: {
        add(menu, items, o) {
          o = o || {};
          if (!X.menus.has(menu)) X.menus.set(menu, []);
          const d = { items, order: o.order == null ? 100 : o.order, at: o.at === 'start' ? 'start' : 'end' };
          X.menus.get(menu).push(d);
          return () => {
            const a = X.menus.get(menu);
            if (a) a.splice(a.indexOf(d), 1);
          };
        },
        // 新しいメニュー。id が 'file' のときは、いちばん左(編集の前)に出す
        create(id, o) {
          o = o || {};
          const order = id === 'file' ? -1000 : o.order == null ? 950 : o.order;
          X.menuDefs.set(id, { label: o.label || id, order });
          if (o.items) EXT.ui.menu.add(id, o.items, { order: 0 });
          xSyncMenubar();
        },
      },
      propsSection(def) {
        if (!def || !def.id || typeof def.render !== 'function') throw Error('propsSection: id と render が必要です');
        X.sections.set(def.id, { id: def.id, title: def.title || def.id, order: def.order == null ? 100 : def.order, when: def.when, render: def.render });
        if (root) syncProps(true);
      },
      onPropsRendered(cb) {
        if (typeof cb === 'function') X.propCbs.push(cb);
        return () => X.propCbs.splice(X.propCbs.indexOf(cb), 1);
      },
      outliner: {
        badge(fn) {
          X.badges.push(fn);
          if (root) updateUI();
        },
        button(def) {
          X.rowBtns.push(def);
          if (root) updateUI();
        },
      },
      toolbar: {
        add(def) {
          if (!def || !def.id || typeof def.act !== 'function') throw Error('toolbar.add: id と act が必要です');
          X.toolbar.set(def.id, { id: def.id, label: def.label || def.id, icon: def.icon, act: def.act, pressed: def.pressed, disabled: def.disabled, show: def.show, order: def.order == null ? 100 : def.order });
          xSyncToolbar();
        },
        remove(id) {
          X.toolbar.delete(id);
          xSyncToolbar();
        },
      },
      // 既存のタイムライン枠(下のパネル)。最初に取得したときに「未実装」の仮の文を消す
      timelineBody(o) {
        if (!root) return null;
        const b = q('.te-timeline .te-pb');
        if (!X.tlTouched) {
          X.tlTouched = true;
          const ph = b.querySelector('p.te-empty');
          if (ph) ph.remove();
        }
        if (o && o.flush) b.style.padding = '0';
        return b;
      },
      timelineHeader: () => (root ? q('.te-timeline .te-ph') : null),
      dialog: xDialog,
      toast: xToast,
      status: xToast,
      update: () => updateUI(),
    },
    workspace: {
      register(id, def) {
        def = def || {};
        if (id === 'layout' || id === 'uv' || !/^[a-z][a-z0-9-]*$/.test(id)) throw Error('workspace.register: id が使えません: ' + id);
        const panels = (def.panels || []).map(String);
        for (const p of panels) if (!/^[a-z][a-z0-9-]*$/.test(p) || ['tools', 'view', 'vs', 'right', 'hs', 'tl', 'dock', 'uv'].includes(p)) throw Error('workspace.register: パネル名が使えません: ' + p);
        const dflt = {
          columns: '48px minmax(0,1fr) 6px var(--rw)', rows: 'minmax(0,1fr) 6px var(--th)',
          areas: ['tools view vs right', 'tools hs vs right', 'tools tl vs right'],
        };
        const L = Object.assign({}, dflt, def.layout || {});
        if (!L.narrow) {
          L.narrow = {
            columns: '44px minmax(0,1fr)', rows: `minmax(0,1fr)${panels.length ? ' minmax(0,1fr)' : ''} 6px var(--th)`,
            areas: ['tools view', ...(panels.length ? [`tools ${panels[0]}`] : []), 'tools hs', 'tools dock'],
          };
        }
        X.wsDefs.set(id, { id, label: def.label || id, title: def.title, layout: L, panels, enter: def.enter, leave: def.leave, onPanel: def.onPanel });
        if (root) xBuild();
      },
      panel: (id, name) => X.wsPanels.get(id + ':' + name) || null,
      list: () => ['layout', 'uv', ...X.wsDefs.keys()],
      current: () => UVE.ws,
      set: (id) => setWorkspace(id),
    },
    mode: {
      register(id, def) {
        def = def || {};
        if (['object', 'edit', 'sculpt'].includes(id)) throw Error('mode.register: 既存のモードは登録できません: ' + id);
        X.modes.set(id, { id, label: def.label || id, enter: def.enter, exit: def.exit, when: def.when, whenMsg: def.whenMsg, key: def.key });
        X.toolbar.set('mode:' + id, { id: 'mode:' + id, label: (def.label || id) + 'モード', icon: def.icon || def.label || id, act: () => (S.mode === id ? xModeExit() : xModeEnter(id)), pressed: () => S.mode === id, order: def.order == null ? 300 : def.order });
        EXT.ui.menu.add('edit', () => [{ label: (def.label || id) + 'モード', key: def.key || '', check: S.mode === id, act: () => (S.mode === id ? xModeExit() : xModeEnter(id)), disabled: !ready() }], { order: 900 });
        xSyncToolbar();
      },
      enter: xModeEnter,
      exit: xModeExit,
      current: () => S.mode,
      list: () => ['object', 'edit', 'sculpt', ...X.modes.keys()],
    },
    input: {
      // fn(event, { code, key, ctrl, alt, shift, mode }) が true を返すと「処理した」(既定の動きは止まる)。priority が 0 以上は本体より先、負は本体が処理しなかったときだけ
      key(fn, o) {
        o = o || {};
        const h = { fn, priority: o.priority == null ? 0 : o.priority, mode: o.mode || null };
        X.keyFns.push(h);
        X.keyFns.sort((a, b) => b.priority - a.priority);
        return () => X.keyFns.splice(X.keyFns.indexOf(h), 1);
      },
      // handler = { down(e, p) → true で「つかんだ」, move(e, p), up(e, p, cancelled) }。つかんだあとの move/up はそのハンドラーにだけ届く
      pointer(handler, o) {
        o = o || {};
        const h = { h: handler, priority: o.priority == null ? 0 : o.priority, mode: o.mode || null };
        X.ptrFns.push(h);
        X.ptrFns.sort((a, b) => b.priority - a.priority);
        return () => X.ptrFns.splice(X.ptrFns.indexOf(h), 1);
      },
    },
    // G0-6
    viewport: {
      onBeforeRender(fn) {
        X.before.push(fn);
        return () => X.before.splice(X.before.indexOf(fn), 1);
      },
      onAfterRender(fn) {
        X.after.push(fn);
        return () => X.after.splice(X.after.indexOf(fn), 1);
      },
      overlay(fn) {
        X.overlays.push(fn);
        invalidate();
        return () => X.overlays.splice(X.overlays.indexOf(fn), 1);
      },
      addSceneObject(obj) {
        if (V.scene) V.scene.add(obj);
        else X.pendingScene.push(obj);
        invalidate();
        return () => {
          if (obj.parent) obj.parent.remove(obj);
          const i = X.pendingScene.indexOf(obj);
          if (i >= 0) X.pendingScene.splice(i, 1);
          invalidate();
        };
      },
      setCameraOverride: xSetCamOv,
      renderFn(fn) {
        X.renderFn = typeof fn === 'function' ? fn : null;
        invalidate();
      },
      studioLights: xSetStudio,
      invalidate: () => invalidate(),
      project: (p) => toScreen(p.isVector3 ? p : new (global.THREE.Vector3)(...p)),
      renderer: () => V.r,
      scene: () => V.scene,
      camera: () => V.cam,
      size: () => ({ w: V.w, h: V.h, dpr: V.dpr }),
      infMouse: () => !!S.infMouse, // 変形中にマウスを無限に動かす設定(ポインターロック)
      touchMods: () => S.tm, // タッチ用の操作バーの「精密・きざみ」の状態
      // ワールド座標 [x,y,z] を、ビューポート上の画面座標(CSSピクセル)にする
      project: (w) => { const q = toScreen(new THREE.Vector3(w[0], w[1], w[2])); return { x: q.x, y: q.y, behind: !!q.behind }; },
      view: () => ({ t: VW.t.slice(), dist: VW.dist, yaw: VW.yaw, pitch: VW.pitch, ortho: VW.ortho }),
      // 視点を指定する(注視点 t・距離 dist・向き yaw/pitch(ラジアン))
      setView(o) {
        o = o || {};
        if (o.t) VW.t = o.t.slice();
        if (o.dist) VW.dist = o.dist;
        if (o.yaw != null) VW.yaw = o.yaw;
        if (o.pitch != null) VW.pitch = o.pitch;
        if (o.ortho != null) VW.ortho = !!o.ortho;
        applyCamera();
        invalidate();
      },
    },
    // G0-7
    material: {
      provider(fn) {
        if (typeof fn !== 'function') return () => {};
        X.matProviders.push(fn);
        for (const e of O.list) applyMaterials(e);
        return () => {
          X.matProviders.splice(X.matProviders.indexOf(fn), 1);
          for (const e of O.list) applyMaterials(e);
        };
      },
      invalidate(matId) {
        if (matId == null) for (const e of O.list) applyMaterials(e);
        else matTouched(matId);
      },
      texture: texOf,
      get: (id) => MAT.map.get(id) || null,
      list: () => MAT.list,
    },
    image: {
      sources: {
        register(def) {
          if (!def || !def.id || typeof def.pick !== 'function') throw Error('image.sources.register: id と pick が必要です');
          X.imgSources.set(def.id, { id: def.id, label: def.label || def.id, title: def.title, pick: def.pick });
          updateUI();
        },
      },
      add: (el, name, link) => {
        const im = xImageAdd(el, name, link);
        return im ? im.id : null;
      },
      update: xImageUpdate,
      get: (id) => IMG.map.get(id) || null,
      list: () => IMG.list,
    },
    // G0-8
    modifiers: {
      register(type, def, o) {
        o = o || {};
        if (MODS[type] && !MODS[type].ext) throw Error('既存のモディファイアは上書きできません: ' + type);
        if (!def || typeof def.run !== 'function' || typeof def.def !== 'function') throw Error('modifiers.register: def と run が必要です');
        MODS[type] = Object.assign({ fields: [], label: type }, def, { ext: true, pin: o.pin || null, hidden: !!o.hidden });
        updateUI();
      },
      types: () => Object.keys(MODS),
    },
    mesh: {
      onTopologyChange(fn) {
        X.topoFns.push(fn);
        return () => X.topoFns.splice(X.topoFns.indexOf(fn), 1);
      },
    },
    // G0-9
    evaluate: {
      stages: X.stages.slice(),
      use(stage, fn) {
        if (!X.evalFns[stage]) throw Error('evaluate.use: stage は ' + X.stages.join(' → ') + ' のどれか');
        X.evalFns[stage].push(fn);
        invalidate();
        return () => X.evalFns[stage].splice(X.evalFns[stage].indexOf(fn), 1);
      },
      run(reason) {
        for (const st of X.stages) for (const f of X.evalFns[st]) xtry('評価 ' + st, f, { stage: st, reason: reason || 'manual' });
      },
    },
    // G0-10
    animatable: {
      register(provider) {
        if (!provider || !provider.id || typeof provider.get !== 'function' || typeof provider.set !== 'function') throw Error('animatable.register: id・get・set が必要です');
        X.animProv.set(provider.id, provider);
      },
      owners: () => [].concat(...[...X.animProv.values()].map((p) => (p.owners ? xtry('owners', () => p.owners()) || [] : []))),
      list(owner) {
        const p = apProvider(owner);
        return p && p.list ? xtry('list', () => p.list(owner)) || [] : [];
      },
      get(path) {
        const p = apProvider(apOwner(path));
        return p ? xtry('get', () => p.get(path)) : undefined;
      },
      set(path, v) {
        const p = apProvider(apOwner(path));
        return p ? !!xtry('set', () => p.set(path, v)) : false;
      },
      describe(path) {
        const owner = apOwner(path);
        const p = apProvider(owner);
        if (!p) return null;
        if (p.describe) return xtry('describe', () => p.describe(path));
        return (this.list(owner).find((d) => d.path === path)) || null;
      },
    },
    // G0-11
    serial: {
      register(key, def) {
        if (!key || !def || typeof def.toJSON !== 'function' || typeof def.fromJSON !== 'function') throw Error('serial.register: key・toJSON・fromJSON が必要です');
        X.serial.set(String(key), { key: String(key), version: def.version == null ? 1 : def.version, toJSON: def.toJSON, fromJSON: def.fromJSON, clear: def.clear || null });
      },
      keys: () => [...X.serial.keys()],
      save() {
        const out = {};
        for (const [k, d] of X.serial) out[k] = { version: d.version, data: xtry('保存 toJSON ' + k, d.toJSON) };
        return out;
      },
      load(obj) {
        const unknown = {};
        for (const k of Object.keys(obj || {})) {
          const d = X.serial.get(k);
          if (!d) unknown[k] = obj[k];
          else xtry('読み込み fromJSON ' + k, d.fromJSON, obj[k] && obj[k].data, obj[k] && obj[k].version);
        }
        invalidate();
        return unknown;
      },
      clear() {
        for (const d of X.serial.values()) if (d.clear) xtry('保存 clear', d.clear);
      },
    },
    // P10 用: シーン全体の出し入れ(オブジェクト・メッシュ・UV・マテリアル・画像・シーンデータ)。不明な x / sceneData のキーは中身を見ずに通す
    core: {
      exportScene,
      importScene,
      clearScene,
      entry: (id) => entry(id) || null,
      entries: () => O.list,
      rebuild(id) {
        const e = entry(id);
        if (e) {
          rebuildGeo(e);
          invalidate();
        }
      },
      mesh: (id) => (entry(id) ? { em: entry(id).em, dm: entry(id).dm } : null),
      history: H,
    },
  };

  /* ============================ 12. 公開API ============================ */
  // 将来、アニメーション・コスチューム・PRG・作曲/音声エディターと連携するための入口。
  // 連携するときは、ここに「読み取り用」の関数を足していく(3Dエディター内部のデータには直接触らせない)
  global.PaintThree = {
    open,
    close,
    get phase() {
      return curPhase();
    },
    features: FEATURES,
    ext: EXT,
    nodes: {},
    render: {},
    anim: {},
    rig: {},
    io: {},
    get state() {
      return S;
    },
    kinds: () => ADDABLE(),
    add: (kind) => {
      const e = addObject(kind);
      return e ? e.id : null;
    },
    objects: () =>
      O.list.map((e) => ({
        id: e.id, name: e.name, kind: e.kind, visible: e.mesh.visible, selected: O.sel.has(e.id), active: O.active === e.id,
        position: e.mesh.position.toArray(), rotation: [e.mesh.rotation.x, e.mesh.rotation.y, e.mesh.rotation.z], scale: e.mesh.scale.toArray(),
        modifiers: e.mods.map((m) => ({ id: m.id, type: m.type, enabled: m.on, params: JSON.parse(JSON.stringify(m.p)) })),
      })),
    modifierTypes: () => Object.keys(MODS),
    addModifier: (objId, type, params) => {
      const e = entry(objId);
      if (!e || EDIT || SCULPT) return null;
      const md = addMod(e, type, params);
      return md ? md.id : null;
    },
    applyModifiers: (objId) => {
      const e = entry(objId);
      return !!e && !EDIT && !SCULPT && applyMods(e, null);
    },
    // 表示中(モディファイア後)のメッシュの大きさ。将来ほかのエディターと連携するときの読み取り用
    stats: (objId) => {
      const e = entry(objId);
      return e ? { vertices: e.dm.v.length, faces: e.dm.f.length, baseVertices: e.em.v.length, baseFaces: e.em.f.length } : null;
    },
    // 元のメッシュ(モディファイアを通す前)の頂点と面のコピー。将来ほかのエディターと連携するときの読み取り用(書き換えは反映されません)
    meshData: (objId) => {
      const e = entry(objId);
      return e ? { vertices: e.em.v.map((p) => p.slice()), faces: e.em.f.map((f) => f.slice()), smooth: e.em.sm.slice(), sharp: e.em.sharp ? [...e.em.sharp] : [], crease: e.em.crease ? [...e.em.crease] : [], bevelWeight: e.em.bw ? [...e.em.bw] : [] } : null;
    },
    // 編集モードの選択操作を名前で実行(例: 'path'・'open'・'nonmanifold'・'sharp'・'crease'・'loop'・'linked')。画面のメニューと同じ
    selectOp: (name) => { if (!editEntry()) return false; editSelOp(name); return true; },
    // 編集中の選択(頂点・辺・面の番号)
    editSelection: () => { const E = editEntry(); return E ? { vertices: [...E.es.v], edges: [...E.es.e].map((k) => [ekA(k), ekB(k)]), faces: [...E.es.f], mode: S.smode } : null; },
    // モディファイアを通した表示中のメッシュの頂点と面のコピー(読み取り用)
    evalMesh: (objId) => {
      const e = entry(objId);
      return e ? { vertices: e.dm.v.map((p) => p.slice()), faces: e.dm.f.map((f) => f.slice()), smooth: e.dm.sm.slice(), warnings: (e.modWarn || []).slice() } : null;
    },
    undo,
    redo,
    mode: () => S.mode,
    enterEdit,
    exitEdit,
    enterSculpt,
    exitSculpt,
    // 編集モードの操作を名前で実行(例: 'subdivide'・'inset'・'triangulate')。画面のボタンと同じ。失敗したら null
    editOp: (name, params) => {
      if (!OPS[name] && EDIT_ACTIONS[name]) {
        const E0 = editEntry();
        if (!E0) return null;
        EDIT_ACTIONS[name](false);
        return { vertices: E0.em.v.length, faces: E0.em.f.length };
      }
      const r = doOp(name, params);
      return r ? { vertices: r.m.v.length, faces: r.m.f.length } : null;
    },
    // ---- マテリアル・画像・UV(画面のボタンと同じ操作。履歴にも入ります) ----
    materials: () => JSON.parse(matsJSON()),
    images: () => IMG.list.map((i) => ({ id: i.id, name: i.name, kind: i.kind, w: i.w, h: i.h })),
    objectSlots: (id) => {
      const e = entry(id);
      return e ? { slots: e.slots.slice(), active: aslot(e) } : null;
    },
    newMaterial: (id, name, patch) => {
      const m = matNewFor(entry(id), name, patch);
      return m ? m.id : null;
    },
    setMaterial: (matId, patch) => matSet(matId, patch || {}),
    deleteMaterial: matDelete,
    addSlot: (id) => slotAdd(entry(id)),
    removeSlot: (id, i) => slotRemove(entry(id), i),
    setSlotMaterial: (id, i, matId) => slotSetMat(entry(id), i, matId),
    setActiveSlot: (id, i) => {
      const e = entry(id);
      if (e) {
        e.aslot = i;
        updateUI();
      }
    },
    assignFaces: () => slotAssignFaces(editEntry()),
    selectSlotFaces: (add) => slotSelectFaces(editEntry(), !!add),
    faceSlots: (id) => {
      const e = entry(id);
      return e ? e.em.f.map((_, i) => slotOf(e.em, i)) : null;
    },
    addImage: (kind) => {
      const im = imgAdd(kind);
      return im ? im.id : null;
    },
    loadImage: async (file) => {
      const im = await imgLoad(file);
      return im ? im.id : null;
    },
    deleteImage: imgDelete,
    unwrap: (method, opts) => !!uvRun(method, opts),
    uvMethods: () => Object.keys(UV_METHODS),
    markSeam: (on) => seamSet(on !== false),
    clearSeams: seamClearAll,
    uvData: (id) => {
      const e = entry(id);
      return e ? { uv: uvDeep(e.em.uv), seam: e.em.seam ? [...e.em.seam] : [] } : null;
    },
    // 編集モードの選択(テスト・連携用): 面・辺(辺は [頂点a, 頂点b] の組)・頂点で選ぶ
    editSelect: (o) => {
      const E = editEntry();
      if (!E || !o) return false;
      const m = E.em;
      if (o.faces) {
        S.smode = 'f';
        setES(E, selFromFaces(m, o.faces));
      } else if (o.edges) {
        S.smode = 'e';
        setES(E, selFromEdges(o.edges.map(([a, b]) => ek(a, b))));
      } else if (o.verts) {
        S.smode = 'v';
        const es = emptyES();
        for (const v of o.verts) es.v.add(v);
        setES(E, flushSel(m, es, 'v'));
      }
      updateUI();
      return true;
    },
    workspace: (ws) => {
      if (ws) setWorkspace(ws);
      return UVE.ws;
    },
    uvEditor: {
      selectAll: uvSelectAll,
      transform: uvTransformSel,
      pack: uvPack,
      selection: () => [...UVE.sel],
    },
    // ブラシの設定の読み書き(set に渡した項目だけ変わる)。画面のパネルと同じ値
    sculpt: (set) => JSON.parse(JSON.stringify(setSculpt(set))),
    sculptBrushes: () => [...BRUSH_ORDER],
    sculptSubdivide,
    sculptMask: (k) => sculptMaskOp(k),
    sculptRemesh: () => sculptRemesh(),
    sculptShade,
  };
})(window);
