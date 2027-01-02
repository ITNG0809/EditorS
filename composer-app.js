/* 作曲エディター(BGM-notpc / otamesi版)のスクリプト一式。以下のファイルを、otamesi の index.html の読み込み順のまま1つにまとめたもの。
   script.js / song-editor.js / sf2-extract.js / sf2-extract-ui.js / piano-keys.js / lmms-ui.js / instrument.js */

/* ================================================================
   ここから composer-script.js（統合前のファイル名）
   ================================================================ */
let BW=48,RH=16;const LO=0,HI=128,ROWS=HI-LO,SNAP=0.25,LEN=16;
let S,sel=0,selNote=null,undo=[],redo=[],lastDur=1,playing=false,playBeat=0,loop=true;
let PA=null;
let MCH=null;
let ctx=null,master=null,nextBeat=0,nextTime=0,startT=0,timer=null;
const $=id=>document.getElementById(id);
/* ---- オートメーション専用iframe(autoEmbed=1)との連携 ---- */
const EMBED_AUTO=new URLSearchParams(location.search).get('autoEmbed')==='1';
const AUTO_NS='bgm-auto',AUTO_OPEN=location.protocol==='file:'||location.origin==='null'; // file://では送信先originが不透明("null")になるため '*' + source検証
const autoPostParent=(type,extra)=>{try{if(window.parent&&window.parent!==window)window.parent.postMessage(Object.assign({ns:AUTO_NS,v:1,type},extra||{}),AUTO_OPEN?'*':location.origin)}catch(_){}};
const TCOL=['#2f6fed','#e5484d','#2da44e','#d4a017','#8957e5','#0aa5a5','#e0702d','#d6409f'];
const newTrack=(i)=>({name:'Track '+(i+1),wave:'sawtooth',vol:.7,mute:false,solo:false,cut:6000,sf:null,pan:0,fx:[],color:TCOL[i%TCOL.length],id:uid(),notes:[]});
const fresh=()=>{const P={id:uid(),name:'Pattern 1',color:TCOL[0],len:16,notes:[]};return{v:1,projectName:'BGM',bpm:120,len:LEN,tracks:[newTrack(0)],patterns:[P],place:[{id:uid(),pid:P.id,ti:0,s:0,l:16,w:4}],edit:P.id,master:.8,autos:[],autotr:[],aplace:[]}};
S=fresh();

/* ---------- audio ---------- */
/* マスター出力の仕上げ。ナチュラル=音量差をつぶさず、ピークだけ抑える(DAWの標準に近い) / 旧=従来の強いコンプ(threshold -24dB, ratio 12) */
function mkMasterChain(c,m){const pre=c.createGain(),cm=c.createDynamicsCompressor();m.connect(pre);pre.connect(cm);cm.connect(c.destination);return{pre,cm}}
function setMasterMode(ch,mode){const o=mode==='old',cm=ch.cm;cm.threshold.value=o?-24:-2;cm.knee.value=o?30:0;cm.ratio.value=o?12:20;cm.attack.value=o?.003:.001;cm.release.value=o?.25:.1;ch.pre.gain.value=o?1:1.4}
function initAudio(){
  if(ctx){if(ctx.state!=='running')ctx.resume();return}
  ctx=new (window.AudioContext||window.webkitAudioContext)();
  master=ctx.createGain();master.gain.value=S.master==null?.8:S.master;MCH=mkMasterChain(ctx,master);setMasterMode(MCH,S.mcmp);an=ctx.createAnalyser();MCH.cm.connect(an);meter();ensureWL(ctx).then(rebuildAll).catch(()=>{});
  ctx.resume();
}
function bindPb(t,par,node,bus){try{const pb=getCh(t)[bus||'pb'];pb.connect(par);node.addEventListener('ended',()=>{try{pb.disconnect(par)}catch(_){}})}catch(_){}}
/* ベロシティ正規化: 未設定(旧形式)は100、0〜127に丸める(0は無音) */
function normVel(v){if(v==null||v==='')return 100;const x=Math.round(+v);return isFinite(x)?Math.max(0,Math.min(127,x)):100}
function voice(t,p,v,when,dur){if(!(v>0)){PA=null;PC=null;return}PC=(VB==null||!(PA&&PA.p))?null:pitchCurve(t,VB,dur/spb());if(PA&&PA.p){const av=patAutoVal(PA.p,PA.b,'vol');v=Math.max(0,Math.min(127,v*av));const ev=patAutoVal(PA.p,PA.b,'echo');try{const ch=getCh(t);ch.eg.gain.setValueAtTime(Math.max(0,Math.min(1,ev)),when)}catch(_){}}if(t.sf&&sfRes(t))sfVoice(t,p,v,when,dur);else synthVoice(t,p,v,when,dur);PC=null;PA=null}
/* ---- トラックの音源モデル(音源の種類は t.sf の有無で決まる。旧プロジェクトと同じ形式) ----
   ・内蔵シンセ: t.wave / t.cut / t.atk(秒) / t.rel(秒)   ・SF2: t.sf={f,b,p,n,fn}
   ・SF2→シンセへ切り替えたときだけ、元のSF2指定を t.sfStash に退避(戻すと復元)。音符・パターンには一切触れない */
const SYN_ENV={atk:[.001,2,.01],rel:[.005,3,.12]};
function synEnv(t,k){const d=SYN_ENV[k],v=t&&t[k]!=null?+t[k]:d[2];return isFinite(v)?Math.max(d[0],Math.min(d[1],v)):d[2]}
/* SF2用の上乗せ設定(任意項目。未設定=SF2の元の設定のまま鳴らす=従来と同じ音)
   t.sfCut: ローパスのカットオフ(Hz) / t.sfAtk: アタック(秒・SF2の値を置き換え) / t.sfRel: リリース(秒・SF2の値を置き換え) */
const SF_ENV={cut:[200,12000],atk:[.001,2],rel:[.005,3]};
function sfFx(t){const r={cut:null,atk:null,rel:null};if(!t)return r;
  const g=(v,d)=>{if(v==null||v==='')return null;v=+v;return isFinite(v)?Math.max(d[0],Math.min(d[1],v)):null};
  r.cut=g(t.sfCut,SF_ENV.cut);if(r.cut!=null&&r.cut>=SF_ENV.cut[1])r.cut=null;
  r.atk=g(t.sfAtk,SF_ENV.atk);r.rel=g(t.sfRel,SF_ENV.rel);return r}
const WAVE_JA={sine:'サイン波',triangle:'三角波',square:'矩形波',sawtooth:'ノコギリ波',drum:'ドラム(8bit)',piano:'ピアノ',rdrum:'ドラム(リアル)',vocal:'ボーカル(歌声合成)'};
const isDrum=w=>w==='drum'||w==='rdrum';
const instType=t=>t&&t.sf?'sf2':'synth';
function instLabel(t){if(t.sf){const R=sfRes(t);return 'SF2 · '+(t.sf.n||('Bank'+t.sf.b+':'+t.sf.p))+(R?'':'(未読込)')}return 'シンセ · '+(WAVE_JA[t.wave]||t.wave)}
function instDesc(t){if(t.sf)return (t.sf.fn||'SF2')+' / '+(t.sf.n||('Bank'+t.sf.b+':'+t.sf.p));return 'シンセ(内蔵) / '+(WAVE_JA[t.wave]||t.wave)+' / LPF '+Math.round(t.cut==null?6000:t.cut)+'Hz'}
function instIconTxt(t){return t.icon&&t.icon!=='auto'?t.icon:(t.sf?'SF2':'SYN')}
/* ---- 内蔵ドラム(8bit風): t.wave==='drum'。音の高さで打楽器が決まる(どのオクターブも同じ並び。MIDIのドラム配置に合わせた) ---- */
const DRUM_PC=['kick','rim','snare','clap','snare2','ltom','chat','mtom','phat','htom','ohat','cowbell'];
const DRUM_EX={35:'kick',47:'crash',49:'crash',51:'ride',57:'crash',59:'crash'};
const DRUM_JA={kick:'キック',rim:'リム',snare:'スネア',clap:'クラップ',snare2:'スネア2',ltom:'ロータム',chat:'ハット閉',mtom:'ミドルタム',phat:'ペダル',htom:'ハイタム',ohat:'ハット開',cowbell:'カウベル',crash:'クラッシュ',ride:'ライド'};
const drumOf=p=>DRUM_EX[p]||DRUM_PC[p%12];
const DRUM_NZ=new WeakMap(); // AudioContextごとの雑音(±1の2値 = ゲーム機風)
function drumNoise(hold){let m=DRUM_NZ.get(ctx);if(!m)DRUM_NZ.set(ctx,m={});if(m[hold])return m[hold];
  const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*1.5),ctx.sampleRate),d=b.getChannelData(0);let x=1,seed=12345;
  for(let i=0;i<d.length;i++){if(i%hold===0){seed=(seed*16807)%2147483647;x=seed&1?1:-1}d[i]=x}return m[hold]=b}
function drumVoice(t,p,v,when){
  const k=drumOf(p),amp=(v/127)*.4;
  const out=(src,level,len,flt,at)=>{const g=ctx.createGain(),w=when+(at||0);let n=src;
    for(const [type,hz] of [flt,t.cut<6000?['lowpass',t.cut]:null].filter(Boolean)){const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;n.connect(f);n=f}
    g.gain.setValueAtTime(0,when);g.gain.setValueAtTime(amp*level,w);g.gain.exponentialRampToValueAtTime(.0001,w+len);
    n.connect(g);g.connect(chIn(t));src.start(w);src.stop(w+len+.02);liveVoice(src,g)};
  const tone=(type,from,to,level,len)=>{const o=ctx.createOscillator();o.type=type;o.frequency.setValueAtTime(from,when);o.frequency.exponentialRampToValueAtTime(to,when+len);out(o,level,len)};
  const noise=(level,len,hold,flt,at)=>{const n=ctx.createBufferSource();n.buffer=drumNoise(hold);out(n,level,len,flt,at)};
  if(k==='kick'){tone('triangle',170,40,2.2,.22);tone('square',120,40,.5,.06)}
  else if(k==='snare'||k==='snare2'){noise(.9,k==='snare'?.18:.12,4,['highpass',900]);tone('triangle',k==='snare'?200:260,110,.9,.1)}
  else if(k==='rim')tone('square',900,500,.7,.04);
  else if(k==='clap'){for(const at of [0,.012,.024])noise(.7,at<.02?.012:.14,3,['bandpass',1400],at)}
  else if(k==='chat'||k==='phat')noise(.6,k==='chat'?.05:.08,1,['highpass',7000]);
  else if(k==='ohat')noise(.55,.35,1,['highpass',6500]);
  else if(k==='crash')noise(.7,1.2,2,['highpass',3000]);
  else if(k==='ride'){noise(.3,.5,1,['highpass',8000]);tone('square',3200,3100,.12,.4)}
  else if(k==='cowbell'){tone('square',540,540,.5,.25);tone('square',800,800,.4,.2)}
  else{const hz={ltom:130,mtom:180,htom:250}[k];tone('square',hz,hz*.55,.6,.22);tone('triangle',hz,hz*.55,1,.25)}
}
/* ---- 内蔵ピアノ: t.wave==='piano'。倍音を重ね、高い倍音ほど早く消える。高い音ほど減衰が速い ---- */
function pianoVoice(t,p,v,when,dur){
  const hz=440*Math.pow(2,(p-69)/12),A=Math.min(synEnv(t,'atk'),.01+synEnv(t,'atk')*.5),R=synEnv(t,'rel'),end=when+Math.max(dur,.05);
  const life=Math.max(.5,Math.min(7,3.5*Math.pow(2,(60-p)/24))),vel=v/127;
  const f=ctx.createBiquadFilter(),g=ctx.createGain(); // g: 鍵を離したときの消音
  f.type='lowpass';f.frequency.value=Math.min(t.cut,hz*(3+9*vel)+500);
  g.gain.setValueAtTime(1,when);g.gain.setValueAtTime(1,end);g.gain.linearRampToValueAtTime(0,end+R);
  f.connect(g);g.connect(chIn(t));
  // [倍音, 音量, 減衰の長さ(基音比), ずれ(cent)]
  for(const [n,lv,dk,ct] of [[1,1,1,0],[1,.5,.9,3],[2,.45,.6,1],[3,.22,.4,2],[4,.12,.28,4],[5,.07,.2,6],[6,.04,.14,9]]){
    if(hz*n>ctx.sampleRate*.45)continue;
    const o=ctx.createOscillator(),e=ctx.createGain(),pk=vel*.22*lv;
    o.type='sine';o.frequency.value=hz*n;o.detune.value=ct;bindPb(t,o.detune,o);if(PC)applyDet(o.detune,when,PC);
    e.gain.setValueAtTime(0,when);e.gain.linearRampToValueAtTime(pk,when+A);
    e.gain.setTargetAtTime(pk*.35,when+A,life*dk*.08); // 打った直後の速い減衰
    e.gain.setTargetAtTime(0,when+A+life*dk*.2,life*dk*.35);
    o.connect(e);e.connect(f);o.start(when);o.stop(end+R+.02);liveVoice(o,e);
  }
}
/* ---- 内蔵楽器(すべて合成): t.wave が INST のキー。[名前, GMプログラム番号, アイコン, 設定]
   設定: h=倍音ごとの音量 / w=基本波形 / pl=弦をはじく[減衰秒,明るさ] / a=立ち上がり秒 / d=減衰秒(指定なしは伸びる音)
         lp=フィルター(基音の倍率) / vib=ビブラート(cent) / uni=重ねるずれ(cent) / n=息の音量 / drive=歪み ---- */
const IC={key:'M1 4H33V16H1ZM9 4V16M17 4V16M25 4V16',str:'M2 16L32 4M2 12L26 3M8 17L32 8',wind:'M1 10H33M8 7V10M15 7V10M22 7V10',bell:'M8 16Q8 3 17 3T26 16ZM17 16V19',syn:'M1 16L9 4V16L17 4V16L25 4V16L33 4'};
const INST={
 epiano:['エレピ',4,IC.key,{h:[1,.35,0,.12],d:2.2,a:.005}],
 organ:['オルガン',16,IC.key,{h:[1,.7,.5,.4,0,.25,0,.2],a:.01,vib:5}],
 harpsi:['チェンバロ',6,IC.key,{pl:[1.6,.95]}],
 aguitar:['アコースティックギター',25,IC.str,{pl:[2.4,.55]}],
 cguitar:['エレキギター(クリーン)',27,IC.str,{pl:[3,.75],uni:6}],
 dguitar:['エレキギター(歪み)',30,IC.str,{pl:[4,.85],drive:6,lp:12}],
 ebass:['エレキベース',33,IC.str,{pl:[2.5,.35]}],
 sbass:['シンセベース',38,IC.syn,{w:'sawtooth',lp:4,d:1.5,a:.005}],
 harp:['ハープ',46,IC.str,{pl:[3,.3]}],
 violin:['バイオリン',40,IC.str,{w:'sawtooth',a:.08,lp:7,vib:14}],
 cello:['チェロ',42,IC.str,{w:'sawtooth',a:.12,lp:5,vib:10}],
 strings:['ストリングス',48,IC.str,{w:'sawtooth',a:.25,lp:5,uni:12,vib:6}],
 choir:['コーラス',52,IC.wind,{h:[1,.5,.35,.1,.08],a:.2,uni:10,vib:12}],
 trumpet:['トランペット',56,IC.wind,{w:'sawtooth',a:.04,lp:8,vib:8}],
 brass:['ブラス',61,IC.wind,{w:'sawtooth',a:.07,lp:5,uni:9}],
 sax:['サックス',65,IC.wind,{h:[1,.6,.55,.35,.25,.15,.1],a:.04,vib:12,n:.03}],
 clarinet:['クラリネット',71,IC.wind,{h:[1,0,.5,0,.28,0,.14],a:.04}],
 flute:['フルート',73,IC.wind,{h:[1,.18,.05],a:.07,vib:10,n:.06}],
 glock:['鉄琴',9,IC.bell,{h:[[1,1],[2.76,.4],[5.4,.15]],d:1.5,a:.002}],
 xylo:['木琴',13,IC.bell,{h:[[1,1],[3,.35],[6.2,.08]],d:.4,a:.002}],
 musicbox:['オルゴール',10,IC.bell,{h:[[1,1],[3.01,.18],[6.1,.06]],d:1.8,a:.002}],
 bell:['チューブラーベル',14,IC.bell,{h:[[1,.8],[2.4,.5],[3,.3],[4.5,.2]],d:3.5,a:.003}],
 lead:['シンセリード',80,IC.syn,{w:'square',a:.01,lp:10,uni:8,vib:8}],
 pad:['シンセパッド',89,IC.syn,{w:'sawtooth',a:.5,lp:3,uni:16}]
};
for(const k in INST)WAVE_JA[k]=INST[k][0];
const PL_BUF=new WeakMap();
function pluckBuffer(p,dec,br){let m=PL_BUF.get(ctx);if(!m)PL_BUF.set(ctx,m={});const key=p+':'+dec+':'+br;if(m[key])return m[key];
  const sr=ctx.sampleRate,hz=440*Math.pow(2,(p-69)/12),P=sr/hz,N=Math.ceil(sr*dec),buf=ctx.createBuffer(1,N,sr),d=buf.getChannelData(0);
  const size=Math.max(2,Math.floor(P-.5)),frac=Math.max(0,P-.5-size),C=(1-frac)/(1+frac),line=new Float32Array(size),loss=Math.pow(.001,1/(hz*dec));
  let seed=777+p,prev=0,dc=0;for(let i=0;i<size;i++){seed=(seed*16807)%2147483647;prev+=br*(seed/1073741823.5-1-prev);line[i]=prev;dc+=prev/size}
  let peak=1e-6;for(let i=0;i<size;i++){line[i]-=dc;peak=Math.max(peak,Math.abs(line[i]))}for(let i=0;i<size;i++)line[i]/=peak;
  let last=0,x1=0,y1=0;for(let i=0,j=0;i<N;i++,j=(j+1)%size){const x=line[j],avg=(x+last)*.5*loss;last=x;const y=C*(avg-y1)+x1;x1=avg;y1=y;line[j]=y;d[i]=x}
  const fade=Math.floor(sr*.02);for(let i=0;i<fade;i++)d[N-1-i]*=i/fade;return m[key]=buf}
function instVoice(t,p,v,when,dur){
  const s=INST[t.wave][3],hz=440*Math.pow(2,(p-69)/12),vel=v/127,A=synEnv(t,'atk')>.01?synEnv(t,'atk'):(s.a||.002),R=synEnv(t,'rel'),end=when+Math.max(dur,.05),stop=end+R+.02;
  const f=ctx.createBiquadFilter(),g=ctx.createGain(),pk=vel*(s.pl?.4:s.w?.22:.25);
  f.type='lowpass';f.frequency.value=Math.min(t.cut==null?6000:t.cut,s.lp?hz*s.lp*(.6+.6*vel):20000);bindPb(t,f.detune,f,'cb');
  g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(pk,when+A);
  if(s.d){const tau=s.d/4,at=Math.max(end,when+A);g.gain.setTargetAtTime(0,when+A,tau);g.gain.setValueAtTime(pk*Math.exp(-(at-when-A)/tau),at)}
  else g.gain.setValueAtTime(pk,Math.max(end,when+A));
  g.gain.linearRampToValueAtTime(0,Math.max(end,when+A)+R);
  let input=f;
  if(s.drive){const ws=ctx.createWaveShaper(),c=new Float32Array(1024);for(let i=0;i<1024;i++)c[i]=Math.tanh((i/511.5-1)*s.drive)*.6;ws.curve=c;ws.connect(f);input=ws}
  f.connect(g);g.connect(chIn(t));
  let lfo=null;if(s.vib){lfo=ctx.createOscillator();const lg=ctx.createGain();lfo.frequency.value=5.2;lg.gain.setValueAtTime(0,when);lg.gain.linearRampToValueAtTime(s.vib,when+.4);lfo.connect(lg);lfo.start(when);lfo.stop(stop+A);lfo.mod=lg}
  const play=(src,level,ct)=>{const e=ctx.createGain();e.gain.value=level;src.detune.value=ct;bindPb(t,src.detune,src);if(PC)applyDet(src.detune,when,PC);if(lfo)lfo.mod.connect(src.detune);src.connect(e);e.connect(input);src.start(when);src.stop(Math.max(stop,when+A+R+.02));liveVoice(src,e)};
  for(const ct of s.uni?[-s.uni,s.uni]:[0]){const lv=s.uni?.6:1;
    if(s.pl){const n=ctx.createBufferSource();n.buffer=pluckBuffer(p,s.pl[0],s.pl[1]);play(n,lv,ct)}
    else if(s.w){const o=ctx.createOscillator();o.type=s.w;o.frequency.value=hz;play(o,lv,ct)}
    else s.h.forEach((x,i)=>{const [r,l]=Array.isArray(x)?x:[i+1,x];if(!l||hz*r>ctx.sampleRate*.45)return;const o=ctx.createOscillator();o.frequency.value=hz*r;play(o,l*lv*.8,ct)})}
  if(s.n){const n=ctx.createBufferSource();n.buffer=whiteNoise();n.loop=true;play(n,s.n,0)}
}
/* ---- 内蔵ドラム(生ドラム寄り): t.wave==='rdrum'。打楽器の並びは8bitドラムと同じ。すべて合成(録音素材なし) ---- */
function whiteNoise(){let m=DRUM_NZ.get(ctx);if(!m)DRUM_NZ.set(ctx,m={});if(m.white)return m.white;
  const b=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*3),ctx.sampleRate),d=b.getChannelData(0);let seed=54321;
  for(let i=0;i<d.length;i++){seed=(seed*16807)%2147483647;d[i]=seed/1073741823.5-1}return m.white=b}
/* 生ドラムの波形生成。帯域ごとの音量と減衰、胴鳴りの周波数は実録ドラム音源の測定値が元(録音そのものは含まない)。
   kit の行: [帯域別の音量(9帯域) × 時刻(30,105,250,575,1300ms)], 胴鳴り[周波数,帯域,強さ], 音量, 長さ(秒) */
const RD_FB=[20,90,180,360,720,1500,3000,6000,10000,18000],RD_T=[0,.03,.105,.25,.575,1.3];
const RD_KIT={
 kick:{e:['150 72 18 9 8 9 16 4 2','30 16 3 3 3 3 3 1 0','6 4 1 1 1 1 1 0 0','0 0 0 0 0 0 0 0 0','0 0 0 0 0 0 0 0 0'],m:[[54,0,1.15],[84,0,.6],[145,1,.6]],g:3.8,len:.55},
 snare:{e:['5 8 72 45 30 22 20 14 7','2 5 22 20 16 15 15 8 3','1 3 12 12 8 9 11 3 1','0 1 4 4 3 3 3 1 0','0 0 1 1 1 0 0 0 0'],m:[[201,2,1],[400,3,.55],[440,3,.4]],g:2.1,len:1},
 htom:{e:['2 48 59 33 40 34 30 17 5','0 35 10 14 9 10 7 3 1','0 13 3 4 3 2 1 1 0','0 3 1 1 0 0 0 0 0','0 1 0 0 0 0 0 0 0'],m:[[153,1,1],[271,2,.6],[401,3,.5]],g:2.4,len:.9},
 mtom:{e:['3 34 55 43 61 40 28 16 6','0 42 21 22 24 18 12 4 1','0 26 10 7 7 4 3 1 0','0 8 2 1 1 0 0 0 0','0 1 0 0 0 0 0 0 0'],m:[[102,1,1],[188,2,.6],[263,2,.3]],g:2.4,len:1},
 ltom:{e:['21 62 27 17 21 19 17 6 1','24 21 17 11 16 11 9 2 0','14 7 8 6 5 3 2 1 0','13 2 3 2 1 0 0 0 0','5 2 1 0 0 0 0 0 0'],m:[[78,0,1],[166,1,.8],[236,2,.7]],g:2.4,len:1.3},
 chat:{e:['0 0 2 4 4 4 9 14 18','0 0 1 1 2 2 4 5 6','0 0 0 1 1 1 2 2 2','0 0 0 0 0 0 0 0 0','0 0 0 0 0 0 0 0 0'],m:[],g:4.5,len:.35},
 phat:{e:['0 0 1 3 2 4 9 10 14','0 0 0 1 1 2 5 5 5','0 0 0 0 0 1 1 1 1','0 0 0 0 0 0 0 0 0','0 0 0 0 0 0 0 0 0'],m:[],g:4.5,len:.3},
 ohat:{e:['0 0 0 6 8 8 17 20 31','0 0 0 4 5 7 14 19 27','0 0 0 2 4 5 10 10 12','0 0 0 2 2 3 5 4 3','0 0 0 1 1 1 1 1 1'],m:[],g:3.2,len:1.8},
 crash:{e:['1 1 2 21 15 17 49 36 15','1 0 2 12 8 18 61 57 29','0 0 0 5 4 9 35 37 23','0 0 0 3 2 6 15 15 8','0 0 0 1 1 2 4 3 1'],m:[],g:2.8,len:2.6}
};
RD_KIT.snare2=RD_KIT.snare;
const RD_BUF=new WeakMap();
function realDrumBuffer(k,take){let m=RD_BUF.get(ctx);if(!m)RD_BUF.set(ctx,m={});const key=k+take;if(m[key])return m[key];
  const K=RD_KIT[k],sr=ctx.sampleRate,N=Math.ceil(sr*K.len),buf=ctx.createBuffer(1,N,sr),d=buf.getChannelData(0),E=K.e.map(r=>r.split(' ').map(x=>x/1000));
  let seed=1000+take*7919+k.length*131;const rnd=()=>(seed=(seed*16807)%2147483647)/1073741823.5-1;
  const envOf=b=>{const v=[E[0][b]*1.4,...E.map(r=>r[b])];return x=>{let i=0;while(i<4&&x>RD_T[i+1])i++;const a=v[i]+1e-5,z=v[i+1]+1e-5;return a*Math.pow(z/a,(x-RD_T[i])/(RD_T[i+1]-RD_T[i]))}};
  for(let b=0;b<9;b++){
    if(E[0][b]<=0||((k==='kick'||/tom/.test(k))&&b<2))continue;
    const lo=RD_FB[b],hi=Math.min(RD_FB[b+1],sr*.45);if(hi<=lo)continue;
    const fc=Math.sqrt(lo*hi),w=2*Math.PI*fc/sr,al=Math.sin(w)/(2*fc/(hi-lo)),a0=1+al,n=new Float32Array(N);
    let x1=0,x2=0,y1=0,y2=0,sum=0;
    for(let i=0;i<N;i++){const x=rnd(),y=(al*(x-x2)+2*Math.cos(w)*y1-(1-al)*y2)/a0;x2=x1;x1=x;y2=y1;y1=y;n[i]=y;sum+=y*y}
    const env=envOf(b),sc=(k==='snare'||k==='snare2')&&b===2?.5:1,g=sc/Math.sqrt(sum/N);
    for(let i=0;i<N;i++)d[i]+=n[i]*g*env(i/sr);
  }
  for(const [hz,b,level] of K.m){const env=envOf(b);let ph=0;const f=hz*(k==='snare2'?1.15:1)*(1+(take?.004:0));
    for(let i=0;i<N;i++){const x=i/sr;ph+=2*Math.PI*f*(1+(k==='kick'?1.8*Math.exp(-x/.012):.25*Math.exp(-x/.03)))/sr;d[i]+=Math.sin(ph)*env(x)*level*1.41}}
  if(k==='snare'||k==='snare2'){ // アタック: 叩いた瞬間の「パチッ」と胴の押し出し(最初の約20ms)
    let prev=0;const M=Math.floor(sr*.03);
    for(let i=0;i<M;i++){const x=i/sr,r=rnd(),on=Math.min(1,x/.0004);
      d[i]*=1+.6*Math.exp(-x/.012);
      d[i]+=on*((r-prev)*.18*Math.exp(-x/.004)+Math.sin(2*Math.PI*190*x)*.35*Math.exp(-x/.01));prev=r}}
  if(k==='snare'||k==='snare2')for(let i=0;i<N;i++)d[i]=1.1*Math.tanh(d[i]/1.1); // 音割れ防止
  const fade=Math.floor(sr*.04);for(let i=0;i<fade;i++)d[N-1-i]*=i/fade;
  return m[key]=buf}
function realDrumVoice(t,p,v,when){
  const k=drumOf(p),vel=v/127,amp=vel*.4;
  const out=(src,level,len,flts,at,off)=>{const g=ctx.createGain(),w=when+(at||0);let n=src;
    for(const [type,hz,q] of t.cut<6000?[...flts,['lowpass',t.cut]]:flts){const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=hz;if(q!=null)f.Q.value=q;n.connect(f);n=f}
    g.gain.setValueAtTime(0,when);g.gain.setValueAtTime(0,w);g.gain.linearRampToValueAtTime(amp*level*(/hat|ride/.test(k)?1.8:1),w+.001);g.gain.exponentialRampToValueAtTime(.0001,w+len);
    n.connect(g);g.connect(chIn(t));src.start(w,off||0);src.stop(w+len+.02);liveVoice(src,g)};
  const tone=(from,to,sweep,level,len,type)=>{const o=ctx.createOscillator();o.type=type||'sine';o.frequency.setValueAtTime(from,when);o.frequency.exponentialRampToValueAtTime(to,when+sweep);out(o,level,len,[])};
  const noise=(level,len,flts,at,off)=>{const n=ctx.createBufferSource();n.buffer=whiteNoise();out(n,level,len,flts,at,off)};
  // 金属音: 整数倍でない矩形波を重ねて高域だけ残す
  const metal=(base,level,len,hp)=>{for(const r of [2,3,4.16,5.43,6.79,8.21]){const o=ctx.createOscillator();o.type='square';o.frequency.value=base*r;out(o,level,len,[['bandpass',10000,.7],['highpass',hp]])}};
  if(RD_KIT[k]){ // 強く叩くほど明るく。2種類の波形を交互に使って連打の機械っぽさを減らす
    const n=ctx.createBufferSource(),take=Math.round(when*8)&1;n.buffer=realDrumBuffer(k,take);
    const len=n.buffer.duration,g=ctx.createGain(),lp=ctx.createBiquadFilter();lp.type='lowpass';lp.Q.value=0;
    lp.frequency.value=Math.min(t.cut<6000?t.cut:20000,2500+17500*vel*vel);
    g.gain.value=amp*RD_KIT[k].g;n.connect(lp);lp.connect(g);g.connect(chIn(t));n.start(when);n.stop(when+len);liveVoice(n,g);return}
  if(k==='rim'){tone(1750,1650,.02,.8,.035,'triangle');tone(460,430,.02,.7,.05);noise(.5,.012,[['bandpass',3000,2]])}
  else if(k==='clap'){[0,.011,.022].forEach((at,i)=>noise(2.8,.018,[['bandpass',1200,1.2]],at,i*.3));noise(2,.2,[['bandpass',1200,.9]],.033,1)}
  else if(k==='ride'){metal(62,.12,1.2,6000);tone(3150,3140,.5,.14,.7);tone(5220,5200,.5,.07,.5);noise(.12,.6,[['highpass',9000]])}
  else if(k==='cowbell'){for(const hz of [562,845]){const o=ctx.createOscillator();o.type='square';o.frequency.value=hz;out(o,.55,.3,[['bandpass',800,1.4]])}}
}
function synthVoice(t,p,v,when,dur){
  if(t.wave==='vocal'){vocalVoice(t,p,v,when,dur);return}
  if(t.wave==='rdrum'){realDrumVoice(t,p,v,when);return}
  if(t.wave==='piano'){pianoVoice(t,p,v,when,dur);return}
  if(INST[t.wave]){instVoice(t,p,v,when,dur);return}
  if(t.wave==='drum'){drumVoice(t,p,v,when);return}
  const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  o.type=t.wave;o.frequency.value=440*Math.pow(2,(p-69)/12);bindPb(t,o.detune,o);if(PC)applyDet(o.detune,when,PC);
  f.type='lowpass';f.frequency.value=t.cut;bindPb(t,f.detune,o,'cb');
  const pk=(v/127)*.35,A=synEnv(t,'atk'),R=synEnv(t,'rel'),end=when+Math.max(dur,.05); // atk/rel はトラックの音源設定(未設定は従来の0.01秒/0.12秒)
  g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(pk,when+A);
  g.gain.setValueAtTime(pk*.8,Math.max(end,when+A));g.gain.linearRampToValueAtTime(0,end+R);
  o.connect(f);f.connect(g);g.connect(chIn(t));o.start(when);o.stop(end+R+.02);liveVoice(o,g);
}
const anySolo=()=>S.tracks.some(t=>t.solo)||AT().some(t=>t.solo);
const audible=t=>!t.mute&&(!anySolo()||t.solo);
const spb=()=>60/S.bpm;
function schedule(){
  const ahead=ctx.currentTime+.15;
  while(nextTime<ahead){
    const b0=nextBeat, end=S.len;
    for(const e of songNotes())if(e.s>=b0-1e-6&&e.s<b0+SNAP-1e-6&&audible(e.t)){
      VN=e;VB=e.s;PA={p:e.pat,b:e.localS};voice(e.t,e.p,e.v,nextTime+(e.s-b0)*spb(),Math.min(e.d,Math.max(0,end-e.s))*spb());VB=null;PA=null;VN=null
    }
    for(const tr of AT())for(const c of tr.clips)if(c.s>=b0-1e-6&&c.s<b0+SNAP-1e-6)startClip(c,tr,nextTime+(c.s-b0)*spb(),c.o,Math.min(c.d,(S.len-c.s)*spb()),true);
    try{schedAuto(b0,nextTime,spb());schedFxAuto(b0,nextTime,spb())}catch(err){console.warn('automation',err)}
    nextTime+=SNAP*spb();nextBeat+=SNAP;
    if(nextBeat>=end-1e-6){
      if(loop){nextBeat=0}
      else{const stopAt=end;setTimeout(()=>{if(playing&&playBeat>=stopAt-.1)stop(false,true)},Math.max(0,(nextTime-ctx.currentTime)*1000));nextBeat=1e9;}
    }
  }
}
function play(){
  if(playing)return;if(sfWaitStart(play))return;try{libSyncProject().catch(()=>{})}catch(_){}initAudio();playing=true;
  nextBeat=Math.floor(playBeat/SNAP)*SNAP;nextTime=ctx.currentTime+.06;startT=nextTime-nextBeat*spb();
  startRef={t:nextTime,b:nextBeat};startPartial();
  timer=setInterval(schedule,25);schedule();setPlayUI(true);requestAnimationFrame(frame);
}
let startRef={t:0,b:0};
function pause(hard,soft){if(SFPW){clearInterval(SFPW);SFPW=null}playing=false;clearInterval(timer);ASRC.forEach(x=>{try{x.stop()}catch(e){}});ASRC.clear();resetAuto();setPlayUI(false);if(!soft){if(hard)cutAll();else cutVoices()}}
/* ---------- 即時停止: 鳴っている音・予約済みの音・エフェクトの余韻をすべて止める ----------
   発音ノードは liveVoice() で登録しておき、停止時に約8msのフェードで確実に止める(クリック音防止)。
   cutAll() はさらにマスターを一瞬ミュートし、リバーブ/ディレイ等の余韻(エフェクトの内部バッファ)も作り直して捨てる。 */
const LIVEV=new Set();let FLT=0;
function liveVoice(src,g){const e={src,g};LIVEV.add(e);src.addEventListener('ended',()=>LIVEV.delete(e))}
function cutVoices(){
  if(!ctx||!LIVEV.size)return;const now=ctx.currentTime;
  for(const e of LIVEV){try{const gp=e.g.gain;gp.cancelScheduledValues(now);gp.setValueAtTime(gp.value,now);gp.linearRampToValueAtTime(0,now+.008)}catch(_){}try{e.src.stop(now+.012)}catch(_){}}
  LIVEV.clear()}
function flushFx(){
  if(!ctx)return;
  for(const t of S.tracks){const c=CH.get(t);if(!c)continue;
    for(const e of (t.fx||[]))FXN.delete(e); // rebuild() が古いノードを破棄(ds)して新しく作り直す=内部の余韻が消える
    try{rebuild(t)}catch(_){}
    try{c.eg.disconnect();c.ec.O.disconnect();if(c.ec.ds)c.ec.ds();c.ec=mkFx('delay',{mix:1,time:.3,fb:.35});c.eg.connect(c.ec.I);c.ec.O.connect(master)}catch(_){}}}
function cutAll(){
  cutVoices();if(!ctx||!master)return;const now=ctx.currentTime,mg=master.gain;
  try{mg.cancelScheduledValues(now);mg.setValueAtTime(mg.value,now);mg.linearRampToValueAtTime(0,now+.006)}catch(_){}
  clearTimeout(FLT);FLT=setTimeout(()=>{FLT=0;if(!ctx)return;try{if(!playing&&!RP.playing)flushFx()}catch(e){console.warn('flushFx',e)}
    try{const t=ctx.currentTime;mg.cancelScheduledValues(t);mg.setValueAtTime(AUTOLIVE.has('master:vol')?mg.value:(S.master==null?.8:S.master),t)}catch(_){}},45)}

/* ---------- ピアノロール専用の再生(再生 / 停止 / 再生ヘッド) ----------
   Piano Roll 窓の中だけで、編集中のパターン(EP)を選択中トラックの音源で鳴らす。ソング全体の再生(play())とは別。
   再生位置 RP.pos は「パターン内の拍」。ルーラーをタップ/ドラッグして動かせる。 */
const RP_EMBED=new URLSearchParams(location.search).get('pianoEmbed')==='1';
const RP={pos:0,playing:false,loop:true,nextBeat:0,nextTime:0,ref:{t:0,b:0},timer:null,from:-1,bpm:0};
const rollLen=()=>EP?Math.max(SNAP,+EP.len||S.len):S.len;
function rollSchedule(){
  if(!RP.playing||!ctx)return;if(!EP){rollHalt(true);return}
  const t=S.tracks[sel],len=rollLen(),ahead=ctx.currentTime+.15;
  while(RP.nextTime<ahead){
    const b0=RP.nextBeat;
    if(t)for(const n of EP.notes){if(n.s>=len-1e-6||n.s<b0-1e-6||n.s>=b0+SNAP-1e-6||n.s<RP.from-1e-6)continue;
      VN=n;VB=n.s;PA={p:EP,b:n.s};voice(t,n.p,n.v,RP.nextTime+(n.s-b0)*spb(),Math.min(n.d,Math.max(0,len-n.s))*spb());VB=null;PA=null;VN=null}
    RP.from=-1;RP.nextTime+=SNAP*spb();RP.nextBeat+=SNAP;
    if(RP.nextBeat>=len-1e-6){if(RP.loop)RP.nextBeat=0;else{RP.nextBeat=1e9;break}}
  }
}
function rollUI(){const b=$('rPlay');if(!b)return;b.innerHTML=ico(RP.playing?'pause':'play');b.classList.toggle('on',RP.playing);
  b.setAttribute('aria-label',RP.playing?'一時停止':'再生');b.dataset.tip=RP.playing?'一時停止(その場で音を止めます)':'このピアノロールを再生(Space)';
  const l=$('rLoop');if(l)l.classList.toggle('on',RP.loop)}
let rpPrev=0;
function rollFollow(){const px=RP.pos*BW,v=x=>x>=roll.scrollLeft&&x<=roll.scrollLeft+roll.clientWidth-24;if(v(rpPrev)&&!v(px))roll.scrollLeft=Math.max(0,px-60);rpPrev=px}
function rollFrame(){
  if(!RP.playing)return;
  if(RP.bpm!==S.bpm){const p=RP.pos;rollHalt(false);RP.pos=p;rollPlay();return} // テンポが変わったら現在位置から取り直す
  const len=rollLen(),e=RP.ref.b+(ctx.currentTime-RP.ref.t)/spb();
  if(!RP.loop&&e>=len){rollHalt(false,true);RP.pos=0;roll.scrollLeft=0;draw();return} // 最後まで鳴らし終わった(余韻は自然に消える)
  RP.pos=RP.loop?e%len:Math.min(e,len);rollFollow();draw();requestAnimationFrame(rollFrame)}
function rollPlay(){
  if(!RP_EMBED||RP.playing||!EP)return;
  if(playing)pause(true);
  if(sfWaitStart(rollPlay))return;try{libSyncProject().catch(()=>{})}catch(_){}
  syncBuf();initAudio();const len=rollLen();if(RP.pos>=len-1e-6)RP.pos=0;
  const b0=RP.pos,now=ctx.currentTime+.06;
  RP.playing=true;RP.bpm=S.bpm;RP.nextBeat=Math.floor(b0/SNAP)*SNAP;RP.from=b0;RP.nextTime=now-(b0-RP.nextBeat)*spb();RP.ref={t:now,b:b0};
  clearInterval(RP.timer);RP.timer=setInterval(rollSchedule,25);rollSchedule();rollUI();requestAnimationFrame(rollFrame)}
function rollHalt(hard,soft){ // 再生を止める(位置はそのまま)。hard=発音もエフェクトの余韻もその場で完全に止める
  if(SFPW){clearInterval(SFPW);SFPW=null}
  RP.playing=false;clearInterval(RP.timer);RP.timer=null;
  if(!soft){if(hard)cutAll();else cutVoices()}rollUI()}
function rollStop(){rollHalt(true);RP.pos=0;roll.scrollLeft=0;draw()} // ストップ: 押した瞬間に完全停止し、先頭へ戻る
function rollSeek(beat){const b=Math.max(0,Math.min(rollLen(),Math.round(beat/SNAP)*SNAP)),was=RP.playing;
  if(was)rollHalt(false);RP.pos=b;draw();if(was)rollPlay()}
function rollDragTo(e){const x=pt(e).x;RP.pos=Math.max(0,Math.min(rollLen(),Math.round(x/BW/SNAP)*SNAP));edgeScroll(e);draw()}
let prevPx=0;
function followPlayhead(){const px=playBeat*BW,v=x=>x>=roll.scrollLeft&&x<=roll.scrollLeft+roll.clientWidth-24;if(v(prevPx)&&!v(px))roll.scrollLeft=Math.max(0,px-60);prevPx=px}
function stop(rewind,soft){pause(!soft,soft);if(rewind){playBeat=0;roll.scrollLeft=0}draw();upPos()} // 停止ボタン: 押した瞬間に、鳴っている音も予約済みの音も(余韻のエフェクトまで)完全に止める。soft=曲の終端で自然に止まるときだけ余韻を残す
function frame(){
  if(!playing)return;
  let b=startRef.b+(ctx.currentTime-startRef.t)/spb();
  const lo=0,hi=S.len;
  if(loop&&nextBeat<1e8){if(b>=hi)b=lo+((b-lo)%(hi-lo));}
  else if(b>=hi)b=hi;
  playBeat=Math.max(lo,b);followPlayhead();draw();upPos();requestAnimationFrame(frame);
}
function upPos(){const bar=Math.floor(playBeat/4)+1,bt=Math.floor(playBeat%4)+1;$('pos').textContent=bar+':'+bt}

/* ---------- project name / browser tab title ---------- */
function currentProjectName(){const v=String(S&&S.projectName||'').trim();return v||'BGM'}
function updateTabTitle(){const name=currentProjectName();document.title='作曲エディター '+name;const el=$('projectName');if(el&&document.activeElement!==el&&el.value!==name)el.value=name}
$('projectName').addEventListener('input',e=>{S.projectName=String(e.target.value||'').slice(0,100);updateTabTitle();dirty()});
$('projectName').addEventListener('change',()=>{S.projectName=String($('projectName').value||'').trim()||'BGM';$('projectName').value=S.projectName;updateTabTitle();dirty()});

/* ---------- state / undo / save ---------- */
const snap=()=>JSON.stringify(S,function(k,v){return(k==='notes'&&this&&this.wave!==undefined)?undefined:v});
function pushUndoSnap(s){if(EMBED_AUTO){autoPostParent('undo-push',{snap:s});return}undo.push(s);if(undo.length>100)undo.shift();redo=[]}
function pushUndo(){pushUndoSnap(snap())}
function restore(j){S=JSON.parse(j);normS();if(!S.projectName)S.projectName='BGM';sel=Math.min(sel,S.tracks.length-1);selNote=null;selSet.clear();$('bpm').value=S.bpm;updateTabTitle();window.jkSync&&window.jkSync();renderTracks();draw();dirty();try{libSyncProject().catch(()=>{})}catch(_){}}
let PROJ_UNSAVED=false,__bootDone=false; // 未保存の変更あり。ブラウザ内への自動保存は廃止(デバイスへの保存でクリア)
function dirty(){NC=null;try{warmSoon()}catch(_){}AC=null;ADC=new Map();if(typeof autoResyncSoon==='function')autoResyncSoon();try{refreshAutoMarks()}catch(_){}$('st').textContent='未保存の変更あり';PROJ_UNSAVED=true;window.__BGMQueueSharedSync?.()}
const dbp=new Promise((res,rej)=>{
  if(!window.indexedDB)return rej(new Error('IndexedDB非対応'));
  const r=indexedDB.open('browser-daw',3);r.onupgradeneeded=()=>{const d=r.result;for(const n of ['p','a','sfl','sfb'])if(!d.objectStoreNames.contains(n))d.createObjectStore(n)};
  r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
});
dbp.catch(()=>{}); // IndexedDB非対応・失敗時の「未処理のPromise拒否」を防ぐ(利用側は各自try/catchする)
/* ブラウザ内プロジェクト保存(IndexedDB 'p' ストアへの自動保存と、起動時の自動復元)は撤去した。
   ・IndexedDBのデータベースと各ストア('p' 'a' 'sfl' 'sfb')は削除しない(SF2ライブラリ・音声・過去のデータはそのまま)
   ・保存は、デバイスへの直接保存(File System Access API。非対応なら従来のダウンロード)を使う */
function startFresh(){$('st').textContent='新規プロジェクト';$('bpm').value=S.bpm;updateTabTitle();renderTracks();draw()}

/* ---------- tracks UI ---------- */
function renderTracks(){
  /* LMMS風トラック一覧: 1トラック=1行(アイコン/名前/M/S/メニュー + 音源名 + 音量/パン)。
     波形・フィルター・SF2の選択は、アイコンまたは音源名を押して開く「音源設定ウィンドウ」(instrument.js)で行う */
  const tl=$('tl');tl.innerHTML='';
  S.tracks.forEach((t,i)=>{
    t.id=t.id||uid();
    const d=document.createElement('div');d.className='trk lt'+(i===sel?' sel':'')+(t.mute?' muted':'');d.dataset.i=i;d.dataset.tid=t.id;
    const ic=instIconTxt(t),icc=ic==='SF2'?'ic-sf':ic==='SYN'?'ic-syn':'ic-em';
    d.innerHTML=`<div class="lt-top"><span class="lt-grip" style="background:${fsEsc(t.color||'#2f6fed')}"></span><button type="button" class="lt-ic ${icc}" data-a="inst" title="音源設定を開く" aria-label="音源設定を開く">${fsEsc(ic)}</button><input class="lt-name" data-k="name" value="${fsEsc(t.name)}" aria-label="トラック名" maxlength="40"><button type="button" class="lt-m${t.mute?' on':''}" data-a="mute" aria-pressed="${!!t.mute}" title="ミュート">M</button><button type="button" class="lt-s${t.solo?' on':''}" data-a="solo" aria-pressed="${!!t.solo}" title="ソロ">S</button><button type="button" class="lt-more" data-a="menu" aria-haspopup="menu" title="トラックのメニュー(複製・並べ替え・削除など)" aria-label="トラックのメニュー">⋯</button></div>
    <button type="button" class="lt-inst" data-a="inst" title="${fsEsc(instDesc(t))}(押すと音源設定を開く)">${fsEsc(instLabel(t))}</button>
    <div class="lt-mix"><label>音量</label><input type="range" data-k="vol" min="0" max="1" step=".01" value="${t.vol}" aria-label="音量" title="音量"><label>パン</label><input type="range" data-k="pan" min="-1" max="1" step=".05" value="${t.pan||0}" aria-label="パン" title="パン(ダブルクリックで中央)"></div>`;
    d.onclick=e=>{if(e.target.closest('[data-a],input,select,.dd'))return;sel=i;selNote=null;selSet.clear();renderTracks();draw()};
    markAuto(d.querySelector('[data-k="vol"]'),'trk:'+t.id+':vol');markAuto(d.querySelector('[data-k="pan"]'),'trk:'+t.id+':pan');
    d.querySelectorAll('[data-k]').forEach(el=>{
      el.onfocus=()=>{sel=i;draw()};
      el.oninput=()=>{const k=el.dataset.k;t[k]=el.type==='range'?+el.value:el.value;
        if(k==='vol'&&ctx&&!AUTOLIVE.has('trk:'+t.id+':vol'))getCh(t).in.gain.value=t.vol;
        if(k==='pan'&&ctx&&!AUTOLIVE.has('trk:'+t.id+':pan'))getCh(t).pan.pan.value=t.pan;
        dirty();if(k==='name')draw()};
      el.onchange=()=>{if(el.dataset.k==='pan'&&sel===i)renderMx();try{window.BGMInst&&window.BGMInst.sync()}catch(_){}};
    });
    const pn=d.querySelector('[data-k="pan"]');pn.ondblclick=()=>{pn.value=0;pn.dispatchEvent(new Event('input'));pn.dispatchEvent(new Event('change'))};
    d.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>{
      const a=b.dataset.a;
      if(a==='mute'){t.mute=!t.mute}
      else if(a==='solo'){t.solo=!t.solo}
      else if(a==='inst'){if(window.BGMInst)window.BGMInst.open(t.id);return}
      else if(a==='menu'){const r=b.getBoundingClientRect();if(window.SongEditorExt&&window.SongEditorExt.trackMenu)window.SongEditorExt.trackMenu(r.left,r.bottom,i);return}
      dirty();renderTracks();draw();
    });
    tl.appendChild(d);
  });
}

/* ---------- piano roll ---------- */
const cv=$('cv'),g2=cv.getContext('2d');
function css(n){return getComputedStyle(document.documentElement).getPropertyValue(n).trim()}
/* Scratch風の見た目用(描画だけ): 角丸の長方形と、同じ色相の少し暗い縁取り */
function rrPath(g,x,y,w,h,r){r=Math.max(0,Math.min(r,w/2,h/2));g.beginPath();if(g.roundRect)g.roundRect(x,y,w,h,r);else g.rect(x,y,w,h)}
function shade(c,f){const m=/^#?([0-9a-f]{6})$/i.exec(String(c||'').trim());if(!m)return 'rgba(0,0,0,.35)';const v=parseInt(m[1],16);return 'rgb('+[v>>16,(v>>8)&255,v&255].map(k=>Math.round(k*f)).join(',')+')'}
const RULER=24,MAXBARS=256,roll=$('roll'),sz=$('sz');
const isBlack=p=>[1,3,6,8,10].includes(p%12);
const NN=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
function normS(){
  if(!S||!Array.isArray(S.tracks)||!S.tracks.length)S=fresh();
  fixPatterns();seClean();let mx=0;for(const pl of S.place)mx=Math.max(mx,pl.s+pl.l);for(const pl of S.aplace||[])mx=Math.max(mx,pl.s+pl.l);for(const t of S.tracks){t.notes=Array.isArray(t.notes)?t.notes:[];for(const n of t.notes){mx=Math.max(mx,n.s+n.d);n.v=normVel(n.v)}}
  S.atracks=Array.isArray(S.atracks)?S.atracks:[];for(const tr of S.atracks){tr.clips=Array.isArray(tr.clips)?tr.clips:[];for(const c of tr.clips)mx=Math.max(mx,c.s+c.d*(S.bpm||120)/60)}
  let L=Number(S.len);if(!isFinite(L)||L<4)L=16;L=Math.max(L,mx);
  S.len=Math.min(MAXBARS*4,Math.ceil(L/4)*4);
}
function drawRoll(){
  const r=devicePixelRatio||1,vw=Math.max(1,roll.clientWidth),vh=Math.max(1,roll.clientHeight);
  const W=S.len*BW,H=ROWS*RH,sx=roll.scrollLeft,sy=roll.scrollTop;
  sz.style.width=W+'px';sz.style.height=(H+RULER)+'px';
  const cw=Math.round(vw*r),chh=Math.round(vh*r);
  if(cv.width!==cw||cv.height!==chh){cv.width=cw;cv.height=chh;cv.style.width=vw+'px';cv.style.height=vh+'px'}
  const C={bg:css('--bg'),panel:css('--panel'),fg:css('--fg'),mut:css('--mut'),line:css('--line'),beat:css('--beat'),bar:css('--bar'),black:css('--black'),note:css('--note')};
  g2.setTransform(r,0,0,r,0,0);g2.globalAlpha=1;g2.lineWidth=1;
  g2.fillStyle=C.bg;g2.fillRect(0,0,vw,vh);
  const nb=S.len/4,b0=Math.max(0,Math.floor(sx/BW/4)),b1=Math.min(nb,Math.ceil((sx+vw)/BW/4));
  const x0=sx,x1=Math.min(W,sx+vw);
  g2.save();g2.beginPath();g2.rect(0,RULER,vw,vh-RULER);g2.clip();g2.translate(-sx,RULER-sy);
  g2.fillStyle=C.panel;g2.fillRect(x0,0,x1-x0,H);
  for(let p=LO;p<HI;p++){const y=(HI-1-p)*RH;
    if(isBlack(p)){g2.fillStyle=C.black;g2.fillRect(x0,y,x1-x0,RH)}
    if(p%12===0){g2.fillStyle=C.mut;g2.font='10px system-ui';g2.fillText('C'+(p/12-1),x0+3,y+RH-4)}}
  for(let bar=b0;bar<b1;bar++)if(bar%2){g2.globalAlpha=.05;g2.fillStyle=C.fg;g2.fillRect(bar*4*BW,0,4*BW,H)}
  g2.globalAlpha=1;
  const s0=Math.max(0,Math.floor(sx/(BW/4))),s1=Math.min(S.len*4,Math.ceil((sx+vw)/(BW/4)));
  for(let b=s0;b<=s1;b++){const x=b*BW/4,isBar=b%16===0;
    g2.strokeStyle=isBar?C.bar:b%4===0?C.beat:C.line;g2.globalAlpha=(isBar||b%4===0)?1:.5;g2.lineWidth=isBar?2:1;
    g2.beginPath();g2.moveTo(x+.5,0);g2.lineTo(x+.5,H);g2.stroke()}
  g2.globalAlpha=1;g2.lineWidth=1;
  if(GRID<.25-1e-9&&GRID*BW>=6){g2.strokeStyle=C.line;g2.globalAlpha=.3;for(let k=Math.floor(sx/BW/GRID);k<=Math.ceil((sx+vw)/BW/GRID);k++){const bt=k*GRID;if(Math.abs(bt*4-Math.round(bt*4))<1e-6)continue;const x=bt*BW;g2.beginPath();g2.moveTo(x+.5,0);g2.lineTo(x+.5,H);g2.stroke()}g2.globalAlpha=1}
  if(EP&&EP.len*BW<W){g2.globalAlpha=.2;g2.fillStyle=C.mut;g2.fillRect(EP.len*BW,0,W-EP.len*BW,H);g2.globalAlpha=1;g2.strokeStyle='#e5484d';g2.lineWidth=2;g2.beginPath();g2.moveTo(EP.len*BW,0);g2.lineTo(EP.len*BW,H);g2.stroke();g2.lineWidth=1}
  const vis=n=>(n.s+n.d)*BW>=sx&&n.s*BW<=sx+vw;
  S.tracks.forEach((t,i)=>{if(i===sel)return;g2.globalAlpha=.18;g2.fillStyle=C.mut;
    t.notes.forEach(n=>{if(vis(n))g2.fillRect(n.s*BW,(HI-1-n.p)*RH+1,n.d*BW,RH-2)})});
  g2.globalAlpha=1;
  const t=S.tracks[sel];
  t.notes.forEach(n=>{if(!vis(n))return;const x=n.s*BW,y=(HI-1-n.p)*RH+1;
    g2.globalAlpha=.4+.6*n.v/127;g2.fillStyle=C.note;g2.fillRect(x,y,Math.max(4,n.d*BW-1),RH-2);g2.globalAlpha=1;
    if(n===selNote||selSet.has(n)){g2.strokeStyle=C.fg;g2.lineWidth=2;g2.strokeRect(x,y,Math.max(4,n.d*BW-1),RH-2);g2.lineWidth=1}});
  // 選択範囲: 薄い青の外周と右端の一括伸縮ハンドル
  {const picked=S.tracks[sel].notes.filter(n=>selSet.has(n));if(picked.length){const bx0=Math.min(...picked.map(n=>n.s))*BW,bx1=Math.max(...picked.map(n=>n.s+n.d))*BW,by0=Math.min(...picked.map(n=>(HI-1-n.p)*RH)),by1=Math.max(...picked.map(n=>(HI-n.p)*RH));g2.strokeStyle='#72baff';g2.lineWidth=1.25;g2.setLineDash([]);g2.strokeRect(bx0-2,by0-2,bx1-bx0+4,by1-by0+4);g2.fillStyle='#72baff';g2.fillRect(bx1-2,(by0+by1)/2-5,5,10)}}
  {const rp=relPB();if(rp>=0){g2.strokeStyle='#e5484d';g2.lineWidth=2;g2.beginPath();g2.moveTo(rp*BW,0);g2.lineTo(rp*BW,H);g2.stroke();g2.lineWidth=1}}
  if(drag&&drag.mode==='box'){const xa=Math.min(drag.x0,drag.x1),ya=Math.min(drag.y0,drag.y1),bw=Math.abs(drag.x1-drag.x0),bh=Math.abs(drag.y1-drag.y0);g2.globalAlpha=.15;g2.fillStyle=C.note;g2.fillRect(xa,ya,bw,bh);g2.globalAlpha=1;g2.strokeStyle=C.note;g2.setLineDash([4,3]);g2.strokeRect(xa+.5,ya+.5,bw,bh);g2.setLineDash([])}
  g2.restore();
  // ルーラー(小節番号)
  g2.fillStyle=C.panel;g2.fillRect(0,0,vw,RULER);
  g2.strokeStyle=C.line;g2.beginPath();g2.moveTo(0,RULER-.5);g2.lineTo(vw,RULER-.5);g2.stroke();
  for(let bt=Math.max(0,Math.floor(sx/BW));bt<=Math.min(S.len,Math.ceil((sx+vw)/BW));bt++){
    if(bt%4===0)continue;const x=bt*BW-sx;g2.strokeStyle=C.beat;g2.beginPath();g2.moveTo(x+.5,RULER-7);g2.lineTo(x+.5,RULER);g2.stroke()}
  for(let bar=b0;bar<=b1;bar++){const x=bar*4*BW-sx;
    g2.strokeStyle=C.bar;g2.lineWidth=2;g2.beginPath();g2.moveTo(x+.5,0);g2.lineTo(x+.5,RULER);g2.stroke();g2.lineWidth=1;
    if(bar<nb){g2.fillStyle=C.fg;g2.font='bold 11px system-ui';g2.fillText(String(bar+1),x+5,15)}}
  const rp2=relPB(),px=rp2*BW-sx;if(rp2>=0&&px>=0&&px<=vw){g2.fillStyle='#e5484d';g2.beginPath();g2.moveTo(px-5,0);g2.lineTo(px+5,0);g2.lineTo(px,8);g2.fill()}
  if(W-sx<vw-40){g2.fillStyle=C.mut;g2.font='12px system-ui';g2.fillText('タップで小節を追加 →',W-sx+10,RULER+22)}
  
  if(document.activeElement!==$('bars'))$('bars').value=S.len/4;
  updateHS();updateVS();drawVL();drawAL();
}
let drag=null,MODE='draw',CLIP=null;const selSet=new Set();
const TAPDEL=true;const TP=new Map();let pinch=null;
function pt(e){const r=cv.getBoundingClientRect();return{x:e.clientX-r.left+roll.scrollLeft,y:e.clientY-r.top-RULER+roll.scrollTop}}
function edgeScroll(e){const b=roll.getBoundingClientRect();if(e.clientX>b.right-48)roll.scrollLeft+=28;else if(e.clientX<b.left+48)roll.scrollLeft-=28}
function autoExtend(e,x){if(x>S.len*BW-BW&&S.len<MAXBARS*4)S.len=Math.min(MAXBARS*4,S.len+4);edgeScroll(e)}
function hit(x,y){const t=S.tracks[sel];const p=HI-1-Math.floor(y/RH);
  for(let i=t.notes.length-1;i>=0;i--){const n=t.notes[i];if(n.p===p&&x>=n.s*BW&&x<=(n.s+n.d)*BW)return n}return null}
const selList=()=>S.tracks[sel].notes.filter(n=>selSet.has(n));
function seekTo(beat){const b=Math.max(0,Math.min(S.len,Math.round(beat/SNAP)*SNAP)),w=playing;if(w)pause();playBeat=b;if(w)play();else{draw();upPos()}}
function boxSelect(){const d=drag,xa=Math.min(d.x0,d.x1),xb=Math.max(d.x0,d.x1),ya=Math.min(d.y0,d.y1),yb=Math.max(d.y0,d.y1);
  selSet.clear();d.base.forEach(n=>selSet.add(n));
  for(const n of S.tracks[sel].notes){const nx0=n.s*BW,nx1=(n.s+n.d)*BW,ny0=(HI-1-n.p)*RH,ny1=ny0+RH;if(nx1>=xa&&nx0<=xb&&ny1>=ya&&ny0<=yb)selSet.add(n)}}
cv.addEventListener('pointerdown',e=>{
  const rc=cv.getBoundingClientRect();
  if(VIEW!=='roll')return;syncBuf();if(e.clientY-rc.top<RULER){if(RP_EMBED){e.preventDefault();cv.setPointerCapture(e.pointerId);const was=RP.playing;if(was)rollHalt(false);drag={mode:'rhead',was};rollDragTo(e);return}const localBeat=(e.clientX-rc.left+roll.scrollLeft)/BW;const targetBeat=(EP&&sSel&&sSel.pid===EP.id)?sSel.s+localBeat:localBeat;seekTo(targetBeat);return}
  initAudio();const{x,y}=pt(e),t=S.tracks[sel];let n=hit(x,y);
  const mod=e.shiftKey||e.ctrlKey||e.metaKey;const was=!!n;
  if(e.pointerType==='touch'){ // タッチ: 2本指=ズーム / 空き領域のドラッグ=スクロール / タップ(指を離したとき)=追加
    TP.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(TP.size>=2){if(!drag||drag.mode==='tapadd'||drag.mode==='pan')startPinch();return}
    if(!n&&MODE==='draw'&&!mod){cv.setPointerCapture(e.pointerId);drag={mode:'tapadd',x,y,cx:e.clientX,cy:e.clientY,t0:performance.now(),sl:roll.scrollLeft,st:roll.scrollTop,moved:false};return}}
  cv.setPointerCapture(e.pointerId);
  // 選択枠の内側なら、音符そのものがない場所でも選択グループを移動できる。
  // 範囲選択モードの空白クリック判定より先に行い、内側ドラッグが箱選択に奪われないようにする。
  let picked=S.tracks[sel].notes.filter(m=>selSet.has(m));
  const bounds=()=>({left:Math.min(...picked.map(m=>m.s))*BW,right:Math.max(...picked.map(m=>m.s+m.d))*BW,
    top:Math.min(...picked.map(m=>(HI-1-m.p)*RH)),bottom:Math.max(...picked.map(m=>(HI-m.p)*RH))});
  let insideSelection=false,selectionBounds=null;
  if(!n&&!mod&&picked.length){selectionBounds=bounds();insideSelection=x>=selectionBounds.left-2&&x<=selectionBounds.right+3&&y>=selectionBounds.top-2&&y<=selectionBounds.bottom+2;}
  if(!n&&!insideSelection&&(MODE==='select'||mod)){drag={mode:'box',x0:x,y0:y,x1:x,y1:y,base:new Set(mod?selSet:[])};selNote=null;boxSelect();draw();return}
  if(n&&mod){if(selSet.has(n)){selSet.delete(n);selNote=null;draw();return}selSet.add(n);picked=S.tracks[sel].notes.filter(m=>selSet.has(m))}
  else if(n&&!selSet.has(n)){selSet.clear();selSet.add(n);picked=[n]}
  pushUndo();let mode='move';
  if(!n&&x>=S.len*BW&&!insideSelection)S.len=Math.min(MAXBARS*4,Math.ceil(x/BW/4)*4);
  if(insideSelection){n=picked[0];selectionBounds=bounds();}
  if(n){
    picked=S.tracks[sel].notes.filter(m=>selSet.has(m));
    const left=Math.min(...picked.map(m=>m.s)),right=Math.max(...picked.map(m=>m.s+m.d));
    const rightPx=right*BW-x;
    const withinY=y>=Math.min(...picked.map(m=>(HI-1-m.p)*RH))-5&&y<=Math.max(...picked.map(m=>(HI-m.p)*RH))+5;
    mode=(picked.length>1&&rightPx>=-2&&rightPx<10&&withinY)?'groupResize':((rightPx>=0&&rightPx<10&&selSet.size===1)?'resize':'move');
  }
  else{const p=HI-1-Math.floor(y/RH);if(p<LO||p>=HI){undo.pop();return}
    const s=Math.max(0,Math.min(S.len-lastDur,Math.floor(x/BW/GRID+1e-9)*GRID));
    n={p,s,d:lastDur,v:defVel};t.notes.push(n);selSet.clear();selSet.add(n);picked=[n]}
  selNote=n;sfPreview(t,n.p,n.v,.25);
  const snap=[...selSet].map(m=>({m,s:m.s,p:m.p,d:m.d}));
  drag={mode,n,ox:x/BW-n.s,moved:false,n0s:n.s,n0p:n.p,was,mod,cx:e.clientX,cy:e.clientY,snap,
    groupStart:snap.length?Math.min(...snap.map(o=>o.s)):n.s,
    groupEnd:snap.length?Math.max(...snap.map(o=>o.s+o.d)):n.s+n.d};draw();
});
cv.addEventListener('pointermove',e=>{
  if(TP.has(e.pointerId))TP.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pinch){pinchMove();return}
  if(!drag)return;if(drag.mode==='rhead'){rollDragTo(e);return}const{x,y}=pt(e);if(drag.mode==='tapadd'||drag.mode==='pan'){tapPan(e);return}
  if(drag.mode==='box'){edgeScroll(e);drag.x1=x;drag.y1=y;boxSelect();draw();return}
  const n=drag.n;if(!drag.moved&&Math.hypot(e.clientX-drag.cx,e.clientY-drag.cy)<8)return;autoExtend(e,x);
  if(drag.mode==='resize'){n.d=Math.max(GRID,Math.min(S.len-n.s,Math.round((x/BW-n.s)/GRID)*GRID));lastDur=n.d}
  else if(drag.mode==='groupResize'){
    const oldSpan=Math.max(GRID,drag.groupEnd-drag.groupStart);
    // 右端を左へ動かせば縮小、右へ動かせば拡大。
    // 選択グループは最小1グリッドまで縮小可能。縮小時に音符の開始位置が
    // グループ幅をはみ出さないよう、開始位置と長さをそれぞれ目標幅内に制限する。
    const minSpan=GRID;
    const target=Math.max(minSpan,Math.min(S.len-drag.groupStart,Math.round((x/BW-drag.groupStart)/GRID)*GRID));
    const ratio=target/oldSpan;
    const movePositions=$('rangeResizeMove')?.checked===true;
    for(const o of drag.snap){
      if(movePositions){
        // ON: 音符の開始位置もグループの左端を基準に比例移動する（従来の動作）
        const rel=o.s-drag.groupStart;
        const scaledRel=Math.round(rel*ratio/GRID)*GRID;
        const safeRel=Math.max(0,Math.min(Math.max(0,target-GRID),scaledRel));
        o.m.s=drag.groupStart+safeRel;
        o.m.d=Math.max(GRID,Math.min(target-safeRel,Math.round(o.d*ratio/GRID)*GRID));
      }else{
        // OFF（初期設定）: 開始位置は固定し、各音符の長さだけを比例変更する
        o.m.s=o.s;
        o.m.d=Math.max(GRID,Math.min(S.len-o.s,Math.round(o.d*ratio/GRID)*GRID));
      }
      if(o.m.s+o.m.d>S.len)o.m.d=Math.max(GRID,Math.floor((S.len-o.m.s)/GRID)*GRID);
    }
  }
  else{
    let ds=Math.round((x/BW-drag.ox)/GRID)*GRID-drag.n0s;
    let mnS=1e9,mxE=-1e9,mnP=1e9,mxP=-1e9;
    for(const o of drag.snap){mnS=Math.min(mnS,o.s);mxE=Math.max(mxE,o.s+o.m.d);mnP=Math.min(mnP,o.p);mxP=Math.max(mxP,o.p)}
    ds=Math.max(-mnS,Math.min(S.len-mxE,ds));
    let dp=Math.max(LO,Math.min(HI-1,HI-1-Math.floor(y/RH)))-drag.n0p;
    dp=Math.max(LO-mnP,Math.min(HI-1-mxP,dp));
    if(n.p!==drag.n0p+dp)sfPreview(S.tracks[sel],drag.n0p+dp,n.v,.15);
    for(const o of drag.snap){o.m.s=o.s+ds;o.m.p=o.p+dp}}
  drag.moved=true;draw();
});
const endDrag=e=>{if(e&&TP.has(e.pointerId))TP.delete(e.pointerId);if(pinch){if(TP.size<2)pinch=null;return}
  if(!drag)return;const d=drag;drag=null;
  if(d.mode==='rhead'){if(d.was)rollPlay();else draw();return}
  if(d.mode==='tapadd'){if(!d.moved&&e&&e.type==='pointerup'&&performance.now()-d.t0<700)tapAdd(d.x,d.y);return}
  if(d.mode==='pan')return;
  if(d.mode==='box'){selNote=selSet.size===1?[...selSet][0]:null;draw();return}
  if(d.was&&!d.moved&&!d.mod&&TAPDEL&&MODE==='draw'&&e&&e.type==='pointerup'){tapErase(d.n);return} // 動かさずにもう一度タップ → 削除(pointerdownで取った Undo を1回分そのまま使う)
  dirty()};
function tapErase(n){const t=S.tracks[sel];t.notes=t.notes.filter(x=>x!==n);selSet.delete(n);if(selNote===n)selNote=null;draw();dirty();$('st').textContent='音符を削除しました(空いた場所をタップで追加 / ↶で元に戻せます)'}
function tapAdd(x,y){const t=S.tracks[sel];pushUndo();if(x>=S.len*BW)S.len=Math.min(MAXBARS*4,Math.ceil(x/BW/4)*4);
  const p=HI-1-Math.floor(y/RH);if(p<LO||p>=HI){undo.pop();return}
  const s2=Math.max(0,Math.min(S.len-lastDur,Math.floor(x/BW/GRID+1e-9)*GRID)),n={p,s:s2,d:lastDur,v:defVel};t.notes.push(n);selSet.clear();selSet.add(n);selNote=n;sfPreview(t,n.p,n.v,.25);draw();dirty()}
function tapPan(e){const d=drag;if(!d.moved&&Math.hypot(e.clientX-d.cx,e.clientY-d.cy)<8)return;d.moved=true;d.mode='pan';roll.scrollLeft=d.sl-(e.clientX-d.cx);roll.scrollTop=d.st-(e.clientY-d.cy)}
function startPinch(){const[a,b]=[...TP.values()];drag=null;pinch={dx:Math.max(20,Math.abs(a.x-b.x)),dy:Math.max(20,Math.abs(a.y-b.y)),zh,zv}}
function pinchMove(){const v=[...TP.values()];if(v.length<2)return;const dx=Math.abs(v[0].x-v[1].x),dy=Math.abs(v[0].y-v[1].y);if(dx>=20)zoomH(pinch.zh*dx/pinch.dx);if(dy>=20)zoomV(pinch.zv*dy/pinch.dy)}
cv.addEventListener('pointerup',endDrag);cv.addEventListener('pointercancel',endDrag);
function deleteNotes(arr){if(!arr.length)return;pushUndo();const t=S.tracks[sel],ds=new Set(arr);t.notes=t.notes.filter(n=>!ds.has(n));selSet.clear();selNote=null;draw();dirty()}
cv.addEventListener('contextmenu',e=>{e.preventDefault();if(VIEW!=='roll')return;const{x,y}=pt(e),n=hit(x,y);if(n)deleteNotes(selSet.has(n)?selList():[n])});
function delSel(){const a=selList();if(selNote&&!a.includes(selNote)&&S.tracks[sel].notes.includes(selNote))a.push(selNote);deleteNotes(a)}
function copySel(cut){const a=selList();
  if(!a.length){$('st').textContent='音符が選択されていません(「選択モード」で範囲選択できます)';return}
  const b0=Math.min(...a.map(n=>n.s)),b1=Math.max(...a.map(n=>n.s+n.d));
  CLIP={notes:a.map(n=>({p:n.p,s:n.s-b0,d:n.d,v:n.v,ly:n.ly,gl:n.gl,hv:n.hv})),span:b1-b0};
  if(cut)deleteNotes(a);$('st').textContent=a.length+'音符を'+(cut?'切り取り':'コピー')+'しました'}
function pasteSel(){
  if(!CLIP){$('st').textContent='貼り付ける音符がありません(先にコピーしてください)';return}
  const rp0=relPB(),at=Math.max(0,Math.round((rp0>=0?rp0:0)/GRID)*GRID),end=at+CLIP.span;
  if(end>MAXBARS*4){alert('最大小節数を超えるため貼り付けできません');return}
  pushUndo();if(end>S.len)S.len=Math.ceil(end/4)*4;
  const t=S.tracks[sel];selSet.clear();selNote=null;
  for(const c of CLIP.notes){const n={p:c.p,s:at+c.s,d:c.d,v:c.v,ly:c.ly,gl:c.gl,hv:c.hv};t.notes.push(n);selSet.add(n)}
  if(at*BW<roll.scrollLeft||at*BW>roll.scrollLeft+roll.clientWidth-40)roll.scrollLeft=Math.max(0,at*BW-40);
  draw();dirty();$('st').textContent=CLIP.notes.length+'音符を再生位置に貼り付けました(位置はルーラーをタップして変更)'}
function selectAll(){selSet.clear();S.tracks[sel].notes.forEach(n=>selSet.add(n));selNote=null;draw()}
$('mdsel').onclick=()=>{MODE=MODE==='select'?'draw':'select';$('mdsel').classList.toggle('on',MODE==='select');$('mdsel').dataset.tip=MODE==='select'?'選択モード: ON(クリックでOFF)':'選択モード(ドラッグで範囲選択)'};
$('cp').onclick=()=>copySel(false);$('ct').onclick=()=>copySel(true);$('pst').onclick=pasteSel;$('sall').onclick=selectAll;
addEventListener('keydown',e=>{
  if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  if(e.key==='Escape'){selSet.clear();selNote=null;draw();return}
  if(!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase();
  if(k==='c'){e.preventDefault();copySel(false)}else if(k==='x'){e.preventDefault();copySel(true)}
  else if(k==='d'){e.preventDefault();dupSel()}else if(k==='v'){e.preventDefault();pasteSel()}else if(k==='a'){e.preventDefault();selectAll()}});
/* ---------- 下部の横スクロールバー ---------- */
(function(){const hs=$('hs'),T=$('hsT');let st=null;
  const geo=()=>{const tw=hs.clientWidth,W=S.len*BW,vw=roll.clientWidth,w=Math.max(36,tw*Math.min(1,vw/W));return{tw,w,maxL:Math.max(0,W-vw)}};
  T.addEventListener('pointerdown',e=>{e.stopPropagation();T.setPointerCapture(e.pointerId);st={x:e.clientX,l:roll.scrollLeft}});
  T.addEventListener('pointermove',e=>{if(!st)return;const g=geo();if(g.tw-g.w<=0)return;roll.scrollLeft=st.l+(e.clientX-st.x)*g.maxL/(g.tw-g.w)});
  const up=()=>{st=null};T.addEventListener('pointerup',up);T.addEventListener('pointercancel',up);
  hs.addEventListener('pointerdown',e=>{if(e.target!==hs)return;const g=geo(),r=hs.getBoundingClientRect();if(g.tw-g.w<=0)return;
    roll.scrollLeft=((e.clientX-r.left-g.w/2)/(g.tw-g.w))*g.maxL});
})();
/* ---------- 右側の縦スクロールバー ---------- */
(function(){const vs=$('vs'),T=$('vsT');let st=null;
  const geo=()=>{const th=vs.clientHeight,Hh=contentH(),vh=roll.clientHeight,h=Math.max(36,th*Math.min(1,vh/Hh));return{th,h,maxT:Math.max(0,Hh-vh)}};
  T.addEventListener('pointerdown',e=>{e.stopPropagation();T.setPointerCapture(e.pointerId);st={y:e.clientY,t:roll.scrollTop}});
  T.addEventListener('pointermove',e=>{if(!st)return;const g=geo();if(g.th-g.h<=0)return;roll.scrollTop=st.t+(e.clientY-st.y)*g.maxT/(g.th-g.h)});
  const up=()=>{st=null};T.addEventListener('pointerup',up);T.addEventListener('pointercancel',up);
  vs.addEventListener('pointerdown',e=>{if(e.target!==vs)return;const g=geo(),r=vs.getBoundingClientRect();if(g.th-g.h<=0)return;
    roll.scrollTop=((e.clientY-r.top-g.h/2)/(g.th-g.h))*g.maxT});
})();
function updateVS(){const vs=$('vs'),T=$('vsT'),th=vs.clientHeight,Hh=contentH(),vh=roll.clientHeight,ratio=Math.min(1,vh/Hh),h=Math.max(36,th*ratio),maxT=Math.max(0,Hh-vh);
  T.style.display=ratio>=1?'none':'block';T.style.height=h+'px';T.style.top=(maxT>0?roll.scrollTop/maxT*(th-h):0)+'px'}
function updateHS(){const hs=$('hs'),T=$('hsT'),tw=hs.clientWidth,W=S.len*BW,vw=roll.clientWidth,ratio=Math.min(1,vw/W);
  const w=Math.max(36,tw*ratio),maxL=Math.max(0,W-vw);
  T.style.display=ratio>=1?'none':'block';T.style.width=w+'px';T.style.left=(maxL>0?roll.scrollLeft/maxL*(tw-w):0)+'px';
  $('hsP').style.left=Math.min(tw-2,playBeat/S.len*tw)+'px'}

/* ---------- controls ---------- */
$('play').onclick=()=>playing?pause(true):play();
$('stop').onclick=()=>stop(true);
if($('rPlay')){$('rPlay').onclick=()=>{if(RP.playing){rollHalt(true)}else rollPlay()};$('rStop').onclick=rollStop;$('rLoop').onclick=()=>{RP.loop=!RP.loop;rollUI()}}
$('rew').onclick=()=>{const w=playing;if(w)pause();playBeat=0;if(w)play();else{draw();upPos()}};
$('bpm').onchange=e=>{const v=Math.max(40,Math.min(240,+e.target.value||120));e.target.value=v;
  if(playing){const b=playBeat;pause();S.bpm=v;playBeat=b;play()}else S.bpm=v;updSyncFx();dirty()};
$('loop').onclick=e=>{loop=!loop;e.target.classList.toggle('on',loop)};
$('add').onclick=()=>{pushUndo();S.tracks.push(newTrack(S.tracks.length));sel=S.tracks.length-1;renderTracks();draw();dirty()};
$('del').onclick=delSel;
$('undo').onclick=()=>{if(!undo.length)return;redo.push(snap());restore(undo.pop())};
$('redo').onclick=()=>{if(!redo.length)return;undo.push(snap());restore(redo.pop())};
// Piano-roll-local undo/redo controls share the same project history as the main toolbar.
$('rollUndo').onclick=()=>$('undo').click();
$('rollRedo').onclick=()=>$('redo').click();
// LMMS風のプロジェクトファイル入出力。拡張子はBGM-notpc専用の .bgmnp (中身はJSON)。
function bgmProjectFilename(name){return (String(name||'BGM').trim().replace(/[\\/:*?"<>|]/g,'_').slice(0,100)||'BGM')+'.bgmnp'}
/* ---------- デバイスへの直接保存 (File System Access API) ----------
   ・開く: showOpenFilePicker / 上書き保存: 開いた(保存した)ファイルのハンドルへ書き込み / 名前を付けて保存: showSaveFilePicker
   ・権限が失われていたら再許可を求め、拒否・失敗したら保存先を選び直す(それも不可なら従来のダウンロード)
   ・非対応ブラウザ(iOS/Android など)や埋め込み環境では、従来どおりダウンロード/ファイル選択で保存・読み込み
   ・形式は従来のJSONプロジェクト(.bgmnp / .json)のまま。プロジェクトの内容はブラウザ内には保存しない(ハンドルだけ記憶) */
const FSA_OPEN=typeof window.showOpenFilePicker==='function',FSA_SAVE=typeof window.showSaveFilePicker==='function';
const BGM_PICKER_TYPES=[{description:'BGM-notpc プロジェクト',accept:{'application/json':['.bgmnp','.json']}}];
let bgmProjectHandle=null;
async function bgmHandleStore(h){try{await idbS('p','put','projectHandle',h)}catch(_){}} // 直近のファイルハンドルだけを記憶(内容は保存しない)
async function bgmHandleLoad(){try{return (await idbS('p','get','projectHandle'))||null}catch(_){return null}}
async function bgmEnsurePerm(h,write){
  if(!h||typeof h.queryPermission!=='function')return true;
  const o={mode:write?'readwrite':'read'};
  if(await h.queryPermission(o)==='granted')return true;
  return (await h.requestPermission(o))==='granted'}
async function bgmWriteHandle(h,text){
  const w=await h.createWritable();
  try{await w.write(text);await w.close()}catch(e){try{await w.abort()}catch(_){}throw e}}
async function bgmProjectSave(name,saveAs=false){
  S.projectName=String(name||currentProjectName()).trim().slice(0,100)||'BGM';$('projectName').value=S.projectName;updateTabTitle();
  const filename=bgmProjectFilename(S.projectName),text=(window.__SC?window.__SC.saveText():snap()),st=$('st');
  if(FSA_SAVE){
    try{
      let h=saveAs?null:bgmProjectHandle;
      if(h){let ok=false;try{ok=await bgmEnsurePerm(h,true)}catch(_){ok=false}
        if(!ok){st.textContent='保存先への書き込み許可がありません。保存先を選び直してください';h=null}}
      if(!h)h=await window.showSaveFilePicker({suggestedName:filename,types:BGM_PICKER_TYPES});
      await bgmWriteHandle(h,text);
      bgmProjectHandle=h;bgmHandleStore(h);PROJ_UNSAVED=false;
      st.textContent='デバイスに保存しました: '+(h.name||filename)+' '+new Date().toLocaleTimeString();return true
    }catch(e){
      if(e&&e.name==='AbortError')return false; // 保存先の選択をキャンセル
      console.warn('File System Access save failed',e);bgmProjectHandle=null;
      st.textContent='直接保存できませんでした('+((e&&e.name)||'エラー')+')。ダウンロードで保存します'}
  }
  dl(filename,new Blob([text],{type:'application/json'}),'application/json');PROJ_UNSAVED=false;
  if(!FSA_SAVE)st.textContent='ダウンロードで保存しました: '+filename+'(このブラウザは上書き保存に未対応です)';
  return true}
async function bgmProjectOpen(file,handle){
  if(!file)return;
  try{const o=JSON.parse(await file.text());
    if(!o||o.v!==1||!Array.isArray(o.tracks)||!o.tracks.length)throw new Error('BGM-notpcのプロジェクトファイルではありません');
    pushUndo();restore(window.__SC?window.__SC.fromFile(o):JSON.stringify(o));bgmProjectHandle=handle||null;if(handle)bgmHandleStore(handle);
    $('projectName').value=S.projectName||'BGM';loadAudioFiles();await libEnsureForProject();PROJ_UNSAVED=false;
    if(!document.querySelector('#st').textContent.includes('SF2'))$('st').textContent='プロジェクトを開きました: '+file.name;
  }catch(err){alert('読み込めませんでした: '+err.message)}
}
async function bgmProjectOpenDialog(){
  if(FSA_OPEN){
    try{const [h]=await window.showOpenFilePicker({types:BGM_PICKER_TYPES,multiple:false});await bgmProjectOpen(await h.getFile(),h);return}
    catch(e){if(e&&e.name==='AbortError')return;console.warn('showOpenFilePicker failed',e)} // 失敗時はファイル選択ダイアログへ切り替え
  }
  $('projectFile').click()}
async function bgmProjectOpenRecent(){ // 直近に開いた/保存したファイルを、権限を確認(必要なら再許可)して開く
  const st=$('st'),h=FSA_OPEN?await bgmHandleLoad():null;
  if(!h){st.textContent='最近使ったプロジェクトはありません';return}
  try{if(!await bgmEnsurePerm(h,false)){st.textContent='ファイルへのアクセスが許可されませんでした';return}
    await bgmProjectOpen(await h.getFile(),h)}
  catch(e){st.textContent='最近使ったプロジェクトを開けませんでした: '+((e&&e.message)||e)}}
$('projectFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';await bgmProjectOpen(f,null)};
addEventListener('keydown',e=>{
  if(['INPUT','SELECT'].includes(e.target.tagName))return;
  if(e.code==='Space'){e.preventDefault();(RP_EMBED&&$('rPlay')?$('rPlay'):$('play')).click()}
  else if(e.key==='Delete'||e.key==='Backspace'){delSel()}
  else if((e.ctrlKey||e.metaKey)&&['z','y'].includes((e.key||'').toLowerCase())){e.preventDefault();((e.shiftKey||(e.key||'').toLowerCase()==='y')?$('redo'):$('undo')).click()}
});
addEventListener('beforeunload',e=>{if(PROJ_UNSAVED&&!EMBED_AUTO&&!PIANO_EMBED){e.preventDefault();e.returnValue=''}}); // 自動保存を廃止したため、未保存のまま閉じるときだけ確認する
/* ---------- SF2 (自前パーサー+サンプラー。SF3は未対応) ---------- */
let SF=null;
function srcOpts(t){let h='<option value="">シンセ(内蔵)</option>',found=false;const R=t.sf?sfRes(t):null;
  for(const f of libSorted()){if(!f.sf)continue;const fo=LIB.folders.find(x=>x.id===f.folder);h+='<optgroup label="'+fsEsc((fo?fo.name+' / ':'')+(f.dn||f.name))+'">';
    for(const r of f.sf.presets){const on=!!R&&R.file===f&&R.pr===r;if(on)found=true;
      h+='<option value="'+f.id+'|'+r.b+'|'+r.p+'"'+(on?' selected':'')+'>'+String(r.b).padStart(3,'0')+':'+String(r.p).padStart(3,'0')+' '+fsEsc(r.name)+'</option>'}h+='</optgroup>'}
  if(t.sf&&!found)h+='<option value="x" selected>(未読込) '+fsEsc((t.sf.fn||'SF2')+' / '+(t.sf.n||('Bank'+t.sf.b+':'+t.sf.p)))+'</option>';return h}
async function parseSF2(src,onProg){
  // ファイル全体は読まない: 先頭の見出しと、曲データ(pdta)・INFOだけを読む。サンプル本体(smpl)は位置だけ覚えて、必要なときに1個ずつ読む
  const blob=src instanceof Blob?src:new Blob([src]),L=blob.size;
  const rd=async(o,n)=>{const e=Math.min(L,o+n);return o>=e?new ArrayBuffer(0):blob.slice(o,e).arrayBuffer()};
  const s4=(u,o)=>String.fromCharCode(u[o],u[o+1],u[o+2],u[o+3]);
  const head=new Uint8Array(await rd(0,12));
  if(L<12||s4(head,0)!=='RIFF'||s4(head,8)!=='sfbk')throw new Error('SoundFontファイルではありません');
  const ch={};let smpl=-1,sm24=-1,sm24L=0,ifilMajor=0,dv=null,u8=null,o=12;
  while(o+12<=L){const h=new Uint8Array(await rd(o,12)),id=s4(h,0),sz=new DataView(h.buffer).getUint32(4,true);
    if(id==='LIST'){const ty=s4(h,8);
      if(ty==='sdta'){const e=Math.min(L,o+8+sz);let p=o+12;
        while(p+8<=e){const hh=new Uint8Array(await rd(p,8)),cs=new DataView(hh.buffer).getUint32(4,true);if(s4(hh,0)==='smpl')smpl=p+8;else if(s4(hh,0)==='sm24'){sm24=p+8;sm24L=cs}p+=8+cs+(cs&1)}}
      else if(ty==='INFO'||ty==='pdta'){const buf=await rd(o+12,Math.max(0,sz-4)),d=new DataView(buf),u=new Uint8Array(buf);let p=0;
        while(p+8<=buf.byteLength){const cid=s4(u,p),cs=d.getUint32(p+4,true);
          if(ty==='pdta')ch[cid]=[p+8,cs];else if(cid==='ifil'&&cs>=2)ifilMajor=d.getUint16(p+8,true);p+=8+cs+(cs&1)}
        if(ty==='pdta'){dv=d;u8=u}}}
    o+=8+sz+(sz&1)}
  const str=(o,n)=>{let s='';for(let i=0;i<n;i++){const c=u8[o+i];if(!c)break;s+=String.fromCharCode(c)}return s};
  if(ifilMajor>=3)throw new Error('SF3(圧縮形式)は未対応です。現在はSF2のみ読み込めます');
  if(smpl<0)throw new Error('サンプルデータが見つかりません');
  for(const k of ['phdr','pbag','pgen','inst','ibag','igen','shdr'])if(!ch[k])throw new Error('必要なデータ('+k+')がありません');
  let rc=0;const rec=async(n,sz,fn)=>{const[p,l]=ch[n],c=Math.floor(l/sz),a=[];for(let i=0;i<c;i++){a.push(fn(p+i*sz));if(i%16384===16383)await yieldUI()}rc++;if(onProg)onProg(rc/7);await yieldUI();return a};
  const gen=p=>({o:dv.getUint16(p,true),lo:u8[p+2],hi:u8[p+3],s:dv.getInt16(p+2,true),u:dv.getUint16(p+2,true)});
  const phdr=await rec('phdr',38,p=>({name:str(p,20),p:dv.getUint16(p+20,true),b:dv.getUint16(p+22,true),bag:dv.getUint16(p+24,true)}));
  const pbag=await rec('pbag',4,p=>dv.getUint16(p,true)),pgen=await rec('pgen',4,gen);
  const inst=await rec('inst',22,p=>({bag:dv.getUint16(p+20,true)}));
  const ibag=await rec('ibag',4,p=>dv.getUint16(p,true)),igen=await rec('igen',4,gen);
  const samples=(await rec('shdr',46,p=>({start:dv.getUint32(p+20,true),end:dv.getUint32(p+24,true),sl:dv.getUint32(p+28,true),el:dv.getUint32(p+32,true),rate:dv.getUint32(p+36,true),pitch:u8[p+40],corr:dv.getInt8(p+41),type:dv.getUint16(p+44,true)}))).slice(0,-1);
  if(samples.some(s=>s.type&0x10))throw new Error('圧縮サンプル(SF3)は未対応です');
  const zl=(bags,gens,i0,i1)=>{const z=[];for(let b=i0;b<i1;b++){const m={};for(let k=bags[b];k<bags[b+1];k++)m[gens[k].o]=gens[k];z.push(m)}return z};
  const presets=phdr.slice(0,-1).map((h,i)=>({name:h.name,b:h.b,p:h.p,i0:h.bag,i1:phdr[i+1].bag})).sort((a,b)=>a.b-b.b||a.p-b.p);
  const tc=x=>Math.pow(2,x/1200);
  function zones(pr){if(pr.z)return pr.z;const out=[];let pg=null;
    for(const m of zl(pbag,pgen,pr.i0,pr.i1)){if(!m[41]){pg=pg||m;continue}
      const ii=m[41].u;if(!inst[ii+1])continue;let ig=null;
      for(const im of zl(ibag,igen,inst[ii].bag,inst[ii+1].bag)){if(!im[53]){ig=ig||im;continue}
        const s=samples[im[53].u];if(!s||(s.type&0x8000))continue;
        const v=(q,k,d)=>{const a=im[q]||(ig&&ig[q]);return a?a[k]:d};
        const pv=(q,k)=>{const a=m[q]||(pg&&pg[q]);return a?a[k]:0};
        const kr=[v(43,'lo',0),v(43,'hi',127)],vr=[v(44,'lo',0),v(44,'hi',127)];
        const pk=[pv(43,'lo')||0,(m[43]||(pg&&pg[43]))?pv(43,'hi'):127],pvl=[pv(44,'lo')||0,(m[44]||(pg&&pg[44]))?pv(44,'hi'):127];
        const ro=v(58,'s',-1),gs=(q,d)=>v(q,'s',d)+pv(q,'s'),cc=(x,a,b)=>Math.max(a,Math.min(b,x)),tcc=q=>tc(cc(gs(q,-12000),-12000,8000)),hz=q=>8.176*tc(cc(gs(q,-12000),-16000,4500));
        out.push({si:im[53].u,klo:Math.max(kr[0],pk[0]),khi:Math.min(kr[1],pk[1]),vlo:Math.max(vr[0],pvl[0]),vhi:Math.min(vr[1],pvl[1]),
          root:ro>=0?ro:(s.pitch===255?60:s.pitch),tune:(v(51,'s',0)+pv(51,'s'))*100+v(52,'s',0)+pv(52,'s')+s.corr,
          att:Math.max(0,v(48,'s',0)+pv(48,'s')),atk:tcc(34),dec:tcc(36),
          sus:cc(gs(37,0),0,1440),rel:Math.max(.06,tcc(38)),loop:(v(54,'u',0)&1)===1,pan:gs(17,0),panSet:!!(im[17]||(ig&&ig[17])||m[17]||(pg&&pg[17])),st:s.type,
          scale:gs(56,100),dly:tcc(33),hold:cc(gs(35,-12000),-12000,8000),decC:cc(gs(36,-12000),-12000,8000),khold:gs(39,0),kdec:gs(40,0),
          fc:cc(gs(8,13500),1500,13500),q:cc(gs(9,0),0,960),mp:gs(7,0),mf:gs(11,0),
          me:{dly:tcc(25),atk:tcc(26),hold:tcc(27),dec:tcc(28),sus:cc(gs(29,0),0,1000),rel:tcc(30)},
          lp:gs(5,0),lfc:gs(10,0),lv:gs(13,0),ld:tcc(21),lq:hz(22),vp:gs(6,0),vd:tcc(23),vq:hz(24)})}}
    return pr.z=out}
  const api={presets,zones,samples,blob,size:L,smplOff:smpl,sm24Off:sm24,sm24Len:sm24L,alive:true,meta:u8.length,
    // 鳴らす時に呼ばれる: 変換済みなら返す。まだなら読み込みを依頼して(最優先)今回は鳴らさない
    sBuf(i){const s=samples[i];if(!s)return null;if(s.buf!==undefined){if(s.buf)s.lu=++SFTICK;return s.buf}sfEnqueue(api,i,true);return null},
    free(){api.alive=false;sfDrop(api)},dropCache(){sfDrop(api)},setBlob(b){api.blob=b}};
  return api}
function sfVoice(t,p,v,when,dur){
  const SFO=sfRes(t);if(!SFO)return;const pr=SFO.pr,tc=x=>Math.pow(2,Math.max(-12000,Math.min(8000,x))/1200);
  for(const z of SFO.sf.zones(pr)){if(p<z.klo||p>z.khi||v<z.vlo||v>z.vhi)continue;
    const ab=SFO.sf.sBuf(z.si);if(!ab)continue;const s=SFO.sf.samples[z.si];
    const src=ctx.createBufferSource();src.buffer=ab;
    const rate=Math.pow(2,((p-z.root)*z.scale+z.tune)/1200);src.playbackRate.value=rate;bindPb(t,src.detune,src);if(PC)applyDet(src.detune,when,PC);
    if(z.loop&&s.el>s.sl+8){src.loop=true;src.loopStart=(s.sl-s.start)/ab.sampleRate;src.loopEnd=(s.el-s.start)/ab.sampleRate}
    const FX=sfFx(t),kd=60-p,zAtk=Math.max(FX.atk!=null?FX.atk:z.atk,.003),zRel=FX.rel!=null?FX.rel:z.rel;
    const hold=tc(z.hold+z.khold*kd),dec=tc(z.decC+z.kdec*kd),sus=z.sus; // 上乗せ設定があればSF2の値を置き換える
    const g=ctx.createGain(),pn=ctx.createStereoPanner(),G=g.gain;
    let pv=z.pan;if(!z.panSet){if(z.st&4)pv=-500;else if(z.st&2)pv=500} // 左右ペアのサンプルは、パン指定がなければ左右に振る
    pn.pan.value=Math.max(-1,Math.min(1,pv/500));
    const peak=Math.pow(v/127,2)*Math.pow(10,-z.att/200)*.6;
    let end=when+Math.max(dur,.05);if(!z.loop)end=Math.max(end,when+Math.min(ab.duration/rate,1.5));
    /* 音量エンベロープ: SF2の仕様どおり delay→attack(直線)→hold→decay→sustain→release。decayとreleaseはdB方向に直線(=指数カーブ)で、decay/releaseの時間は「100dB下がるまで」 */
    const td=when+z.dly,ta=td+zAtk,th=ta+hold,dT=dec*Math.min(sus,1440)/1000,te=th+dT;
    const envR=x=>x<=td?0:x<ta?(x-td)/(ta-td):x<=th?1:x<te?Math.pow(10,-(sus/200)*(x-th)/dT):Math.pow(10,-sus/200);
    G.setValueAtTime(0,when);
    if(end>td){G.setValueAtTime(0,td);
      if(end<=ta)G.linearRampToValueAtTime(peak*envR(end),end);
      else{G.linearRampToValueAtTime(peak,ta);
        if(end>th){G.setValueAtTime(peak,th);if(dT>0){const e1=Math.min(te,end);G.exponentialRampToValueAtTime(Math.max(peak*envR(e1),1e-6),e1)}}}}
    const er=envR(end),ve=peak*er,rt=Math.max(.01,zRel*(100+20*Math.log10(Math.max(er,1e-5)))/100);
    G.setValueAtTime(ve,end);if(ve>1e-6)G.exponentialRampToValueAtTime(Math.max(peak*1e-5,1e-7),end+rt);G.setValueAtTime(0,end+rt);
    const stopT=end+rt+.05;
    /* フィルター(initialFilterFc / Q)。モジュレーションエンベロープとLFOでも動かせる */
    let lf=null,node=src;
    if(FX.cut!=null||z.fc<13000||z.mf!==0||z.lfc!==0){lf=ctx.createBiquadFilter();lf.type='lowpass';
      lf.frequency.value=Math.max(20,Math.min(20000,FX.cut!=null?FX.cut:8.176*Math.pow(2,z.fc/1200)));lf.Q.value=z.q/10-3.01;src.connect(lf);node=lf}
    const mod=FX.cut==null;
    const lg=(o,amt,par)=>{const k=ctx.createGain();k.gain.value=amt;o.connect(k);k.connect(par)};
    if((mod&&lf&&z.mf!==0)||z.mp!==0){ // モジュレーションエンベロープ(直線): 0→1→サスティン→0
      const m=z.me,cs=ctx.createConstantSource(),P=cs.offset,md=when+m.dly,ma=md+Math.max(m.atk,.001),mh=ma+m.hold,f=m.sus/1000,mdT=m.dec*f,mt=mh+mdT;
      const mv=x=>x<=md?0:x<ma?(x-md)/(ma-md):x<=mh?1:x<mt?1-f*(x-mh)/mdT:1-f;
      P.setValueAtTime(0,when);
      if(end>md){P.setValueAtTime(0,md);
        if(end<=ma)P.linearRampToValueAtTime(mv(end),end);
        else{P.linearRampToValueAtTime(1,ma);if(end>mh){P.setValueAtTime(1,mh);if(mdT>0){const e1=Math.min(mt,end);P.linearRampToValueAtTime(mv(e1),e1)}}}}
      const mc=mv(end);P.setValueAtTime(mc,end);P.linearRampToValueAtTime(0,end+Math.max(.01,m.rel*mc));
      if(mod&&lf&&z.mf!==0)lg(cs,z.mf,lf.detune);if(z.mp!==0)lg(cs,z.mp,src.detune);
      cs.start(when);cs.stop(Math.max(stopT,end+m.rel+.05))}
    let tm=null;
    if(z.lp!==0||(mod&&lf&&z.lfc!==0)||Math.abs(z.lv)>=1){ // モジュレーションLFO(三角波): ピッチ/フィルター/音量
      if(when+z.ld<stopT){const o=ctx.createOscillator();o.type='triangle';o.frequency.value=z.lq;
        if(z.lp!==0)lg(o,z.lp,src.detune);if(mod&&lf&&z.lfc!==0)lg(o,z.lfc,lf.detune);
        if(Math.abs(z.lv)>=1){tm=ctx.createGain();tm.gain.value=1;lg(o,z.lv*Math.LN10/200,tm.gain)}
        o.start(when+z.ld);o.stop(stopT)}}
    if(z.vp!==0&&when+z.vd<stopT){const o=ctx.createOscillator();o.type='triangle';o.frequency.value=z.vq;lg(o,z.vp,src.detune);o.start(when+z.vd);o.stop(stopT)} // ビブラートLFO
    if(tm){node.connect(tm);node=tm}
    node.connect(g);
    g.connect(pn);pn.connect(chIn(t));src.start(when);src.stop(stopT);liveVoice(src,g)}}
$('sf2b').onclick=()=>$('sf2f').click();
$('sf2f').onchange=e=>{const fl=[...e.target.files];e.target.value='';libAddFiles(fl)};
/* ---------- ミキサー / エフェクト ---------- */
let an=null;const mb=new Float32Array(2048);
function meter(){if(an){an.getFloatTimeDomainData(mb);let m=0;for(let i=0;i<mb.length;i++){const a=Math.abs(mb[i]);if(a>m)m=a}
  $('mt').style.width=Math.min(100,m*100)+'%';$('mt').style.background=m>=.95?'#e5484d':'var(--acc)';if(m>=.98)$('clip').textContent='CLIP!'}requestAnimationFrame(meter)}
$('clip').onclick=()=>{$('clip').textContent=''};
const FXD={
reverb:['リバーブ',{mix:[0,1,.3,.01,'ミックス'],time:[.3,5,1.8,.1,'長さ']}],
delay:['ディレイ',{mix:[0,1,.3,.01,'ミックス'],time:[.05,1,.3,.01,'時間'],fb:[0,.9,.35,.01,'反復']}],
eq:['イコライザー',{low:[-15,15,0,1,'低音'],mid:[-15,15,0,1,'中音'],high:[-15,15,0,1,'高音']}],
chorus:['コーラス',{mix:[0,1,.5,.01,'ミックス'],rate:[.1,5,1,.1,'速さ'],depth:[.001,.01,.004,.001,'深さ']}],
dist:['ディストーション',{drive:[0,100,50,1,'歪み'],mix:[0,1,1,.01,'ミックス']}],
comp:['コンプレッサー',{thr:[-60,0,-20,1,'閾値'],ratio:[1,20,4,.5,'比率']}]};
const defP=k=>Object.fromEntries(Object.entries(FXD[k][1]).map(([n,v])=>[n,v[2]]));
function mkFx(type,p){
 const c=ctx,I=c.createGain(),O=c.createGain(),d=c.createGain(),w=c.createGain(),mx=m=>{lm=m;ap()};
 let byp=false,lm=1;const ap=()=>{d.gain.value=byp?1:1-lm;w.gain.value=byp?0:lm};
 I.connect(d);d.connect(O);w.connect(O);let h,sy=null,cu=null;const dsp=[];
 if(type==='reverb'){const cv=c.createConvolver();I.connect(cv);cv.connect(w);let tt=0;
  h=q=>{mx(q.mix);if(q.time!==tt){tt=q.time;const n=c.sampleRate*tt|0,b=c.createBuffer(2,n,c.sampleRate);for(let k=0;k<2;k++){const a=b.getChannelData(k);for(let j=0;j<n;j++)a[j]=(Math.random()*2-1)*Math.pow(1-j/n,3)}cv.buffer=b}}}
 else if(type==='delay'){const dl=c.createDelay(1),fb=c.createGain();I.connect(dl);dl.connect(w);dl.connect(fb);fb.connect(dl);h=q=>{mx(q.mix);dl.delayTime.value=q.time;fb.gain.value=q.fb}}
 else if(type==='eq'){const f=['lowshelf','peaking','highshelf'].map((ty,i)=>{const b=c.createBiquadFilter();b.type=ty;b.frequency.value=[200,1000,4000][i];return b});
  I.connect(f[0]);f[0].connect(f[1]);f[1].connect(f[2]);f[2].connect(w);h=q=>{mx(1);f[0].gain.value=q.low;f[1].gain.value=q.mid;f[2].gain.value=q.high}}
 else if(type==='chorus'){const dl=c.createDelay(.1),l=c.createOscillator(),lg=c.createGain();dl.delayTime.value=.02;l.connect(lg);lg.connect(dl.delayTime);l.start();I.connect(dl);dl.connect(w);h=q=>{mx(q.mix);l.frequency.value=q.rate;lg.gain.value=q.depth}}
 else if(type==='dist'){
  // 入力→プリゲイン(歪みの量)→ウェーブシェイパー(クリッピング)→DC除去→高域カット→出力補正
  // 以前はカーブ内で軽くゲインをかけていただけで、小さい信号では歪まず「大きくなるだけ」だった。
  const pre=c.createGain(),ws=c.createWaveShaper(),hp=c.createBiquadFilter(),lp=c.createBiquadFilter(),post=c.createGain(),N=4096,K=1.5,cv=new Float32Array(N);
  for(let i=0;i<N;i++)cv[i]=Math.tanh(K*(i*2/(N-1)-1));
  ws.curve=cv;ws.oversample='4x';
  hp.type='highpass';hp.frequency.value=30;hp.Q.value=.5;
  lp.type='lowpass';lp.frequency.value=7000;lp.Q.value=.5;
  I.connect(pre);pre.connect(ws);ws.connect(hp);hp.connect(lp);lp.connect(post);post.connect(w);
  h=q=>{mx(q.mix);const g=Math.pow(10,q.drive/40); // 歪み0〜100 → 約1〜316倍(0〜50dB)
    pre.gain.value=g;post.gain.value=.35+.3/(1+g*.2)}} // 歪ませるほど出力を絞り、音量だけ上がらないようにする
 else if(type==='comp'){const cm=c.createDynamicsCompressor();I.connect(cm);cm.connect(w);h=q=>{mx(1);cm.threshold.value=q.thr;cm.ratio.value=q.ratio}}
 else if(type==='tremolo'||type==='autopan'){const lfo=c.createOscillator(),lg=c.createGain();let q0=p,tg;
  if(type==='tremolo'){tg=c.createGain();I.connect(tg);tg.connect(w);lg.connect(tg.gain)}else{tg=c.createStereoPanner();I.connect(tg);tg.connect(w);lg.connect(tg.pan)}
  lfo.connect(lg);lfo.start();dsp.push(()=>lfo.stop());
  const fr=()=>{lfo.frequency.value=q0.sync>=.5?Math.max(.01,Math.min(40,S.bpm/60/Math.max(.125,q0.beats))):q0.rate};
  h=q=>{q0=q;mx(q.mix);lfo.type=['sine','triangle','square'][Math.round(q.shape)]||'sine';
    if(type==='tremolo'){lg.gain.value=q.depth*.5;tg.gain.value=1-q.depth*.5}else{lg.gain.value=q.depth;tg.pan.value=0}fr()};sy=fr}
 else if(type==='ring'){const o=c.createOscillator(),rg=c.createGain();rg.gain.value=0;I.connect(rg);rg.connect(w);o.connect(rg.gain);o.start();dsp.push(()=>o.stop());
  h=q=>{mx(q.mix);o.type=q.shape>=.5?'square':'sine';o.frequency.value=Math.max(1,Math.min(8000,q.freq))}}
 else if(type==='widener'){const sp=c.createChannelSplitter(2),mg=c.createChannelMerger(2),mM=c.createGain(),mS=c.createGain(),inv=c.createGain(),lm2=c.createGain(),rm2=c.createGain(),ls=c.createGain(),rs=c.createGain();
  inv.gain.value=-1;lm2.gain.value=.5;rm2.gain.value=.5;ls.gain.value=.5;rs.gain.value=-.5;
  I.connect(sp);sp.connect(lm2,0);sp.connect(rm2,1);sp.connect(ls,0);sp.connect(rs,1);lm2.connect(mM);rm2.connect(mM);ls.connect(mS);rs.connect(mS);
  mM.connect(mg,0,0);mM.connect(mg,0,1);mS.connect(mg,0,0);mS.connect(inv);inv.connect(mg,0,1);mg.connect(w);
  h=q=>{mx(q.mix);mS.gain.value=q.mono>=.5?0:Math.max(0,Math.min(2,q.width))}}
 else if(type==='custom'){const cf=cfxBuild(c,p.cid,mx,I,w);h=cf.h;cu=cf.cu;dsp.push(cf.ds)}
 else if(WLT.has(type)){const wn=new AudioWorkletNode(c,'dfx',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers',processorOptions:{type,p:Object.assign({},p)}});
  I.connect(wn);wn.connect(w);dsp.push(()=>{try{wn.port.close()}catch(e){}wn.disconnect()});h=q=>{mx(q.mix);wn.port.postMessage(Object.assign({},q))}}
 else{h=q=>{mx(0)}}
 {const h0=h;h=q=>h0(type==='custom'?q:clampP(type,q))}
 h(p);return{I,O,h,sy,cu,bp:v=>{byp=v;ap()},ds:()=>{dsp.forEach(g=>{try{g()}catch(e){}});try{I.disconnect();O.disconnect()}catch(e){}}}}
let CH=new WeakMap(),FXN=new WeakMap();
function getCh(t){let c=CH.get(t);if(!c){c={in:ctx.createGain(),pan:ctx.createStereoPanner(),f:[],vg:ctx.createGain(),eg:ctx.createGain()};c.in.gain.value=t.vol==null||!isFinite(+t.vol)?.7:+t.vol;c.pb=ctx.createConstantSource();c.pb.offset.value=0;c.pb.start();c.cb=ctx.createConstantSource();c.cb.offset.value=0;c.cb.start();c.pan.connect(c.vg);c.vg.connect(master);c.eg.gain.value=0;c.ec=mkFx('delay',{mix:1,time:.3,fb:.35});c.vg.connect(c.eg);c.eg.connect(c.ec.I);c.ec.O.connect(master);CH.set(t,c);rebuild(t)}return c}
const chIn=t=>getCh(t).in;
const MIXP=[0,1,1,.01,'ミックス'],SYN=[0,1,0,1,'テンポ同期',['OFF','ON']],SHP=[0,2,0,1,'波形',['サイン','三角','矩形']];
Object.assign(FXD,{
crush:['ビットクラッシャー',{bits:[1,16,8,1,'ビット深度'],down:[1,50,4,.5,'ダウンサンプル(1/n)'],mix:MIXP}],
phaser:['フェイザー',{rate:[.05,10,.5,.05,'レート(Hz)'],depth:[0,1,.7,.01,'デプス'],freq:[200,3000,800,10,'中心(Hz)'],fb:[0,.85,.4,.01,'フィードバック'],mix:[0,1,.5,.01,'ミックス']}],
flanger:['フランジャー',{rate:[.05,10,.3,.05,'レート(Hz)'],depth:[0,1,.7,.01,'デプス'],delay:[.5,10,2.5,.1,'ディレイ(ms)'],fb:[-.85,.85,.5,.01,'フィードバック'],mix:[0,1,.5,.01,'ミックス']}],
tremolo:['トレモロ',{sync:SYN,rate:[.1,20,5,.1,'レート(Hz)'],beats:[.25,8,1,.25,'周期(拍)'],depth:[0,1,.7,.01,'デプス'],shape:SHP,mix:MIXP}],
autopan:['オートパン',{sync:SYN,rate:[.05,10,1,.05,'レート(Hz)'],beats:[.25,8,2,.25,'周期(拍)'],depth:[0,1,1,.01,'デプス'],shape:SHP,mix:MIXP}],
widener:['ステレオワイダー',{width:[0,2,1.5,.01,'ステレオ幅'],mono:[0,1,0,1,'モノ確認',['OFF','ON']],mix:MIXP}],
limiter:['リミッター',{ceil:[-30,0,-1,.5,'上限(dB)'],rel:[1,1000,100,1,'リリース(ms)'],mix:MIXP}],
gate:['ノイズゲート',{thr:[-80,0,-45,1,'しきい値(dB)'],att:[.1,100,2,.1,'アタック(ms)'],hold:[0,500,50,1,'ホールド(ms)'],rel:[5,1000,120,1,'リリース(ms)'],mix:MIXP}],
trans:['トランジェントシェイパー',{att:[-100,100,0,1,'アタック(%)'],sus:[-100,100,0,1,'サステイン(%)'],mix:MIXP}],
pitch:['ピッチシフター',{semi:[-24,24,0,1,'半音'],fine:[-100,100,0,1,'セント'],win:[20,120,50,1,'ウィンドウ(ms)'],mix:MIXP}],
ring:['リングモジュレーター',{freq:[1,5000,300,1,'周波数(Hz)'],shape:[0,1,0,1,'波形',['サイン','矩形']],mix:[0,1,.8,.01,'ミックス']}],
wah:['オートワウ',{sens:[0,10,3,.1,'感度'],freq:[100,2000,300,10,'基準(Hz)'],range:[0,4,2.5,.1,'幅(oct)'],q:[.5,12,4,.1,'Q'],att:[1,50,5,1,'アタック(ms)'],rel:[10,500,120,1,'リリース(ms)'],mix:MIXP}]});
const fmtP=(v,d)=>d[5]?(d[5][Math.round(v)]??v):(d[3]>=1?String(Math.round(v)):Number(v).toFixed(d[3]<.01?3:2));
function clampP(type,q){const D=FXD[type];if(!D)return q;const o={};for(const k in D[1]){const d=D[1][k];let v=+q[k];if(!isFinite(v))v=d[2];o[k]=Math.max(d[0],Math.min(d[1],v))}return o}
/* AudioWorklet(サンプル単位のDSP): Bitcrusher/Phaser/Flanger/Limiter/Gate/Transient/Pitch/Wah */
const WLT=new Set(['crush','phaser','flanger','limiter','gate','trans','pitch','wah']),WLOK=new WeakSet(),WLP=new WeakMap();let WLURL=null;
const WLCODE=`
const fin=x=>(x===x&&x!==Infinity&&x!==-Infinity)?x:0;
const cl=(x,a,b)=>x<a?a:x>b?b:x;
const TP=6.283185307179586;
class DFX extends AudioWorkletProcessor{
constructor(o){super();const op=o.processorOptions||{};this.t=op.type;this.p=op.p||{};const sr=sampleRate;this.sr=sr;const s=this.s={};
 switch(this.t){
  case 'crush':s.ph=0;s.hl=0;s.hr=0;break;
  case 'gate':s.det=0;s.hc=0;s.g=0;break;
  case 'trans':s.ef=0;s.es=0;s.g=1;break;
  case 'limiter':s.N=Math.max(8,Math.round(sr*.005));s.bl=new Float32Array(s.N);s.br=new Float32Array(s.N);s.gw=new Float32Array(s.N).fill(1);s.pos=0;s.gs=1;break;
  case 'pitch':s.BS=Math.ceil(sr*.5)+8;s.bl=new Float32Array(s.BS);s.br=new Float32Array(s.BS);s.wp=0;s.ph=0;break;
  case 'wah':s.env=0;s.a1=[0,0];s.a2=[0,0];break;
  case 'phaser':s.ph=0;s.z=[new Float32Array(6),new Float32Array(6)];s.fb=[0,0];break;
  case 'flanger':s.BS=Math.ceil(sr*.03)+8;s.bl=new Float32Array(s.BS);s.br=new Float32Array(s.BS);s.wp=0;s.ph=0;break;
 }
 this.port.onmessage=e=>{if(e.data)this.p=e.data}}
rd(b,pos){const BS=b.length;let i=Math.floor(pos);const f=pos-i;i=((i%BS)+BS)%BS;const j=(i+1)%BS;return b[i]+(b[j]-b[i])*f}
process(ins,outs){const out=outs[0],inp=ins[0];if(!out||!out[0])return true;
 const oL=out[0],oR=out[1]||out[0],n=oL.length;
 if(!inp||!inp[0]||inp[0].length===0){oL.fill(0);if(out[1])out[1].fill(0);return true}
 const L=inp[0],R=inp[1]||inp[0];
 try{this['r_'+this.t](L,R,oL,oR,n)}catch(e){oL.fill(0);if(out[1])out[1].fill(0)}
 return true}
r_crush(L,R,oL,oR,n){const p=this.p,s=this.s,lv=Math.pow(2,cl(p.bits,1,16)-1),dn=Math.max(1,p.down);
 for(let i=0;i<n;i++){s.ph+=1;if(s.ph>=dn){s.ph-=dn;s.hl=fin(L[i]);s.hr=fin(R[i])}
  oL[i]=cl(Math.round(s.hl*lv)/lv,-1,1);oR[i]=cl(Math.round(s.hr*lv)/lv,-1,1)}}
r_gate(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,thr=Math.pow(10,cl(p.thr,-80,0)/20),ca=1-Math.exp(-1/(Math.max(.1,p.att)*.001*sr)),cr=1-Math.exp(-1/(Math.max(1,p.rel)*.001*sr)),hold=Math.max(0,p.hold||0)*.001*sr;
 for(let i=0;i<n;i++){const l=fin(L[i]),r=fin(R[i]),x=Math.max(Math.abs(l),Math.abs(r));s.det=x>s.det?x:s.det*.999;
  let tg;if(s.det>thr){s.hc=hold;tg=1}else if(s.hc>0){s.hc--;tg=1}else tg=0;
  s.g+=(tg-s.g)*(tg>s.g?ca:cr);oL[i]=l*s.g;oR[i]=r*s.g}}
r_trans(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,aF=1-Math.exp(-1/(.001*sr)),rF=1-Math.exp(-1/(.02*sr)),aS=1-Math.exp(-1/(.02*sr)),rS=1-Math.exp(-1/(.15*sr)),gc=1-Math.exp(-1/(.0005*sr)),at=cl(p.att,-100,100)/100,su=cl(p.sus,-100,100)/100;
 for(let i=0;i<n;i++){const l=fin(L[i]),r=fin(R[i]),x=Math.max(Math.abs(l),Math.abs(r));
  s.ef+=(x-s.ef)*(x>s.ef?aF:rF);s.es+=(x-s.es)*(x>s.es?aS:rS);
  const t=cl(Math.log((s.ef+1e-5)/(s.es+1e-5)),0,2),gdb=cl(at*t*6+su*(1-Math.min(1,t))*6,-12,12),tgt=Math.pow(10,gdb/20);
  s.g+=(tgt-s.g)*gc;oL[i]=cl(fin(l*s.g),-4,4);oR[i]=cl(fin(r*s.g),-4,4)}}
r_limiter(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,N=s.N,ceil=Math.pow(10,cl(p.ceil,-30,0)/20),rc=1-Math.exp(-1/(Math.max(1,p.rel)*.001*sr)),ac=1-Math.exp(-3/N);
 for(let i=0;i<n;i++){const xl=fin(L[i]),xr=fin(R[i]),pk=Math.max(Math.abs(xl),Math.abs(xr)),need=pk>ceil?ceil/pk:1;
  let m=need;for(let k=0;k<N;k++){const v=s.gw[k];if(v<m)m=v}
  s.gw[s.pos]=need;
  s.gs+=(m-s.gs)*(m<s.gs?ac:rc);
  const dl=s.bl[s.pos],dr=s.br[s.pos];s.bl[s.pos]=xl;s.br[s.pos]=xr;s.pos=(s.pos+1)%N;
  oL[i]=cl(dl*s.gs,-ceil,ceil);oR[i]=cl(dr*s.gs,-ceil,ceil)}}
r_pitch(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,ratio=Math.pow(2,(cl(p.semi||0,-24,24)+cl(p.fine||0,-100,100)/100)/12),W=cl(p.win||50,20,120)*.001*sr,BS=s.BS;
 for(let i=0;i<n;i++){s.bl[s.wp]=fin(L[i]);s.br[s.wp]=fin(R[i]);let yl,yr;
  if(Math.abs(ratio-1)<1e-4){const d=W*.5;yl=this.rd(s.bl,s.wp-d);yr=this.rd(s.br,s.wp-d)}
  else{s.ph+=(1-ratio)/W;s.ph-=Math.floor(s.ph);const p1=s.ph,p2=(s.ph+.5)%1,d1=p1*W+1,d2=p2*W+1,w1=.5-.5*Math.cos(TP*p1),w2=.5-.5*Math.cos(TP*p2);
   yl=w1*this.rd(s.bl,s.wp-d1)+w2*this.rd(s.bl,s.wp-d2);yr=w1*this.rd(s.br,s.wp-d1)+w2*this.rd(s.br,s.wp-d2)}
  oL[i]=cl(fin(yl),-4,4);oR[i]=cl(fin(yr),-4,4);s.wp=(s.wp+1)%BS}}
r_wah(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,ca=1-Math.exp(-1/(cl(p.att||5,1,50)*.001*sr)),cr=1-Math.exp(-1/(cl(p.rel||120,10,500)*.001*sr)),k=1/cl(p.q||4,.5,12),sens=cl(p.sens==null?3:p.sens,0,10),base=cl(p.freq||300,100,2000),rg=cl(p.range==null?2.5:p.range,0,4);
 for(let i=0;i<n;i++){const xl=fin(L[i]),xr=fin(R[i]),x=Math.max(Math.abs(xl),Math.abs(xr));s.env+=(x-s.env)*(x>s.env?ca:cr);
  const e=cl(s.env*sens,0,1),fc=cl(base*Math.pow(2,rg*e),20,sr*.45),g=Math.tan(Math.PI*fc/sr),a1=1/(1+g*(g+k)),a2=g*a1,a3=g*a2;
  for(let c=0;c<2;c++){const x0=c?xr:xl,v3=x0-s.a2[c],v1=a1*s.a1[c]+a2*v3,v2=s.a2[c]+a2*s.a1[c]+a3*v3;s.a1[c]=2*v1-s.a1[c];s.a2[c]=2*v2-s.a2[c];
   let y=cl(fin(k*v1*2),-4,4);if(!isFinite(s.a1[c])||!isFinite(s.a2[c])){s.a1[c]=0;s.a2[c]=0;y=0}(c?oR:oL)[i]=y}}}
r_phaser(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,rate=cl(p.rate==null?.5:p.rate,.05,10)/sr,depth=cl(p.depth==null?.7:p.depth,0,1),ctr=cl(p.freq||800,200,3000),fb=cl(p.fb==null?.4:p.fb,0,.85);
 for(let i=0;i<n;i++){s.ph+=rate;if(s.ph>=1)s.ph-=1;const fc=cl(ctr*Math.pow(2,Math.sin(TP*s.ph)*depth*2),30,sr*.45),t=Math.tan(Math.PI*fc/sr),a=(t-1)/(t+1);
  for(let c=0;c<2;c++){let x=fin(c?R[i]:L[i])+fb*s.fb[c];const z=s.z[c];for(let k=0;k<6;k++){const y=a*x+z[k];z[k]=x-a*y;x=y}x=cl(fin(x),-4,4);s.fb[c]=x;(c?oR:oL)[i]=x}}}
r_flanger(L,R,oL,oR,n){const p=this.p,s=this.s,sr=this.sr,rate=cl(p.rate==null?.3:p.rate,.05,10)/sr,depth=cl(p.depth==null?.7:p.depth,0,1),base=cl(p.delay||2.5,.5,10)*.001*sr,fb=cl(p.fb==null?.5:p.fb,-.85,.85),BS=s.BS;
 for(let i=0;i<n;i++){s.ph+=rate;if(s.ph>=1)s.ph-=1;
  const dl=Math.max(1,base*(1+.9*depth*Math.sin(TP*s.ph))),dr=Math.max(1,base*(1+.9*depth*Math.sin(TP*s.ph+1.5707963))),yl=this.rd(s.bl,s.wp-dl),yr=this.rd(s.br,s.wp-dr);
  s.bl[s.wp]=cl(fin(L[i])+fb*yl,-4,4);s.br[s.wp]=cl(fin(R[i])+fb*yr,-4,4);oL[i]=cl(fin(yl),-4,4);oR[i]=cl(fin(yr),-4,4);s.wp=(s.wp+1)%BS}}
}
registerProcessor('dfx',DFX);`;
async function ensureWL(c){if(WLOK.has(c))return;if(WLP.has(c))return WLP.get(c);
  const pr=(async()=>{if(!c.audioWorklet)throw new Error('このブラウザはAudioWorkletに対応していません');
    if(!WLURL)WLURL=URL.createObjectURL(new Blob([WLCODE],{type:'text/javascript'}));await c.audioWorklet.addModule(WLURL);WLOK.add(c)})();
  WLP.set(c,pr);try{await pr}catch(e){WLP.delete(c);throw e}}
const usesWL=()=>S.tracks.some(t=>(t.fx||[]).some(e=>needWL(e)));
function rebuildAll(){for(const t of S.tracks)if(CH.get(t))rebuild(t)}
function updSyncFx(){for(const t of S.tracks){const c=CH.get(t);if(c)c.f.forEach(n=>{if(n.sy)n.sy()})}}
function fxNode(e){let n=FXN.get(e);if(!n){
  if(needWL(e)&&!WLOK.has(ctx)){ensureWL(ctx).then(rebuildAll).catch(er=>{$('st').textContent='AudioWorkletを使えないため「'+FXD[e.type][0]+'」は無効です: '+er.message});const g=ctx.createGain();return{I:g,O:g,h(){},bp(){}}}
  n=mkFx(e.type,Object.assign(defP(e.type),e.p));if(e.on===false)n.bp(true);FXN.set(e,n)}return n}
function rebuild(t){if(!ctx)return;const c=getCh(t);c.in.disconnect();c.f.forEach(n=>n.O.disconnect());
 const fx=(t.fx||[]).map(fxNode);let prev=c.in;fx.forEach(n=>{prev.connect(n.I);prev=n.O});prev.connect(c.pan);c.f.forEach(n=>{if(!fx.includes(n)&&n.ds)n.ds()});c.f=fx;c.pan.pan.value=t.pan||0}
function renderMx(){const m=$('mx'),t=S.tracks[sel];m.innerHTML='';t.fx=t.fx||[];
 const h=document.createElement('div');h.className='fx';
 h.innerHTML='<div class="h"><b>'+t.name.replace(/[<>&"]/g,'')+' のミキサー</b></div><label>パン <input type="range" min="-1" max="1" step=".05" value="'+(t.pan||0)+'"></label><select><option value="">＋エフェクト追加</option>'+Object.keys(FXD).filter(k=>k!=='custom').map(k=>'<option value="'+k+'">'+FXD[k][0]+'</option>').join('')+cfxOptions()+'</select><button data-st="1">★ 自作エフェクト作成</button><span style="color:var(--mut)">上から順に処理されます</span>';
 t.id=t.id||uid();markAuto(h.querySelector('input'),'trk:'+t.id+':pan');
 h.querySelector('input').oninput=e=>{t.pan=+e.target.value;if(ctx&&!AUTOLIVE.has('trk:'+t.id+':pan'))getCh(t).pan.pan.value=t.pan;dirty()};
 h.querySelector('select').onchange=async e=>{const k=e.target.value;if(!k)return;
  if(k.startsWith('custom:')){const cid=k.slice(7),cf=S.cfx.find(x=>x.id===cid);
    if(cf&&cfxUsesWL(cf)){try{initAudio();await ensureWL(ctx)}catch(er){alert('AudioWorkletを使えないため、このエフェクトは追加できません: '+er.message);renderMx();return}}
    pushUndo();t.fx.push({id:uid(),type:'custom',p:{mix:cf?cf.mix:1,cid},on:true});rebuild(t);renderMx();dirty();return}
  if(WLT.has(k)){try{initAudio();await ensureWL(ctx)}catch(er){alert('このブラウザではAudioWorkletを使えないため、このエフェクトは追加できません: '+er.message);renderMx();return}}
  pushUndo();t.fx.push({id:uid(),type:k,p:defP(k),on:true});rebuild(t);renderMx();dirty()};
 h.querySelector('[data-st]').onclick=()=>openStudio();m.appendChild(h);
 t.fx.forEach((e,i)=>{const d=document.createElement('div');d.className='fx';e.id=e.id||uid();
  d.innerHTML='<div class="h"><b>'+(i+1)+'. '+fxName(e)+'</b>'+(e.type==='custom'?'<button data-o="3" title="スタジオで編集">✎</button>':'')+'<button data-o="1" title="ON/OFF" class="'+(e.on===false?'':'on')+'">ON</button><button data-o="2" title="初期値に戻す">↺</button><button data-m="-1">◀</button><button data-m="1">▶</button><button data-m="0">✕</button></div>'+
   Object.entries(fxParams(e)).map(([k,v])=>'<label>'+v[4]+' <span class="fv">'+fmtP(e.p[k]??v[2],v)+'</span><input type="range" data-k="'+k+'" min="'+v[0]+'" max="'+v[1]+'" step="'+v[3]+'" value="'+(e.p[k]??v[2])+'"></label>').join('');
  d.querySelectorAll('[data-k]').forEach(r=>markAuto(r,'fx:'+t.id+':'+e.id+':'+r.dataset.k));markAuto(d.querySelector('[data-o="1"]'),'fx:'+t.id+':'+e.id+':on');
  d.querySelectorAll('[data-k]').forEach(r=>r.oninput=()=>{e.p[r.dataset.k]=+r.value;const sp=r.parentNode.querySelector('.fv');if(sp)sp.textContent=fmtP(+r.value,fxParams(e)[r.dataset.k]);if(ctx)fxNode(e).h(Object.assign(defP(e.type),e.p));dirty()});
  d.querySelectorAll('[data-m]').forEach(b=>b.onclick=()=>{const mv=+b.dataset.m;pushUndo();
   if(mv===0){const dn=FXN.get(t.fx[i]);if(dn&&dn.ds)dn.ds();FXN.delete(t.fx[i]);t.fx.splice(i,1)}else{const j=i+mv;if(j<0||j>=t.fx.length)return;[t.fx[i],t.fx[j]]=[t.fx[j],t.fx[i]]}
   rebuild(t);renderMx();dirty()});
  d.querySelectorAll('[data-o]').forEach(b=>b.onclick=()=>{pushUndo();
   if(b.dataset.o==='3'){undo.pop();openStudio(e.p.cid);return}if(b.dataset.o==='1'){e.on=e.on===false;if(ctx)fxNode(e).bp(e.on===false)}else{e.p=Object.assign(defP(e.type),e.type==='custom'?{cid:e.p.cid}:{});if(ctx)fxNode(e).h(Object.assign({},e.p))}
   renderMx();dirty()});
  m.appendChild(d)})}
const _rt=renderTracks;renderTracks=function(){_rt();renderMx()};
/* ---------- 書き出し (WAV/MIDI/JSON) ---------- */
function dl(name,data,mime){
  try{const b=data instanceof Blob?data:new Blob([data],{type:mime||'application/octet-stream'});
    const u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download=name;a.style.display='none';
    document.body.appendChild(a);a.click();setTimeout(()=>{a.remove();URL.revokeObjectURL(u)},4000);
    $('st').textContent='ファイルを書き出しました: '+name}
  catch(e){$('st').textContent='書き出し失敗: '+e.message;alert('ファイルを保存できませんでした: '+e.message)}}
const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=u=>{let c=-1;for(let i=0;i<u.length;i++)c=crcT[(c^u[i])&255]^(c>>>8);return(c^-1)>>>0};
const cat=a=>{const r=new Uint8Array(a.reduce((s,x)=>s+x.length,0));let o=0;for(const x of a){r.set(x,o);o+=x.length}return r};
function zip(name,u8){
  const nb=new TextEncoder().encode(name),crc=crc32(u8),n=u8.length,l=new DataView(new ArrayBuffer(30+nb.length));
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,crc,true);l.setUint32(18,n,true);l.setUint32(22,n,true);l.setUint16(26,nb.length,true);new Uint8Array(l.buffer).set(nb,30);
  const c=new DataView(new ArrayBuffer(46+nb.length));
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint32(16,crc,true);c.setUint32(20,n,true);c.setUint32(24,n,true);c.setUint16(28,nb.length,true);new Uint8Array(c.buffer).set(nb,46);
  const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,1,true);e.setUint16(10,1,true);e.setUint32(12,c.byteLength,true);e.setUint32(16,30+nb.length+n,true);
  return new Blob([l.buffer,u8,c.buffer,e.buffer],{type:'application/zip'})}
async function renderMix(sr,opts){ // 既存のオフライン描画(再生と同じ voice / チャンネル / エフェクト / オートメーション)を AudioBuffer として返す
  const sp=60/S.bpm,dur=S.len*sp+3;
  if(!songNotes().some(e=>audible(e.t))&&!AT().some(tr=>tr.clips.length&&audA(tr)))throw Object.assign(new Error('書き出す音符がありません'),{cancel:true});
  const missSF=S.tracks.filter(t=>t.sf&&!sfRes(t)&&songNotes().some(e=>e.t===t));
  if(missSF.length){ // 音エディターへ渡すとき(silent)は、画面が隠れていて確認画面を出せないので、確認せずに続けて、あとで知らせる
    if(opts&&opts.silent){if(opts.warn)opts.warn.push('音源(SF2)が未読込のトラックは内蔵シンセの音になりました: '+missSF.map(t=>t.name).join(', '))}
    else if(!confirm('音源(SF2)が読み込まれていないトラックがあります: '+missSF.map(t=>t.name).join(', ')+'\nこのまま書き出すと、そのトラックは内蔵シンセの音になります。続けますか?'))throw Object.assign(new Error('書き出しを中止しました'),{cancel:true})}
  await sfEnsureAll();
  const sv={ctx,master,an,CH,FXN,AG};let p;
  try{
    const oc=new OfflineAudioContext(2,Math.ceil(dur*sr),sr);if(usesWL())await ensureWL(oc);
    ctx=oc;an=null;CH=new WeakMap();FXN=new WeakMap();AG=new WeakMap();
    master=oc.createGain();master.gain.value=S.master==null?.8:S.master;setMasterMode(mkMasterChain(oc,master),S.mcmp);
    for(const e of songNotes())if(audible(e.t)){VN=e;VB=e.s;voice(e.t,e.p,e.v,.05+e.s*sp,e.d*sp);VB=null}
    for(const tr of AT()){if(!audA(tr))continue;for(const c of tr.clips)startClip(c,tr,.05+c.s*sp,c.o,Math.min(c.d,Math.max(0,(S.len-c.s)*sp)),false)}
    const svL=AUTOLIVE,svF=FXLIVE;AUTOLIVE=new Set();FXLIVE=new Set();
    try{for(let b=0;b<S.len-1e-9;b+=SNAP)schedAuto(b,.05+b*sp,sp)}finally{AUTOLIVE=svL}
    if([...autoIdx().keys()].some(k=>k[0]==='f')){ // エフェクトのオートメーション: 一定間隔で処理を止めて値を更新
      const OCH=CH,OFX=FXN,OM=master,OL=FXLIVE,qn=128/sr,used=new Set(),step=Math.max(SNAP/2,S.len/480); // 長い曲でも一時停止の回数が増えすぎないようにする(約480回まで)
      const at=bb=>{const k={ctx,master,an,CH,FXN,FL:FXLIVE};ctx=oc;master=OM;an=null;CH=OCH;FXN=OFX;FXLIVE=OL;try{applyFxAuto(bb)}catch(er){console.warn(er)}finally{ctx=k.ctx;master=k.master;an=k.an;CH=k.CH;FXN=k.FXN;FXLIVE=k.FL}};
      at(0);for(let b=step;b<S.len-1e-9;b+=step){const qi=Math.ceil((.05+b*sp)/qn);if(used.has(qi))continue;used.add(qi);const bb=b;oc.suspend(qi*qn).then(()=>{at(bb);oc.resume()}).catch(()=>{})}}
    FXLIVE=svF;
    p=oc.startRendering();
  }finally{ctx=sv.ctx;master=sv.master;an=sv.an;CH=sv.CH;FXN=sv.FXN;AG=sv.AG}
  return await p}
function encodeWav(b,g){g=g==null?1:g;const n=b.length,sr=b.sampleRate,L=b.getChannelData(0),R=b.numberOfChannels>1?b.getChannelData(1):L,ch=[L,R],o=new DataView(new ArrayBuffer(44+n*4));
  const w=(i,t)=>{for(let k=0;k<t.length;k++)o.setUint8(i+k,t.charCodeAt(k))};
  w(0,'RIFF');o.setUint32(4,36+n*4,true);w(8,'WAVEfmt ');o.setUint32(16,16,true);o.setUint16(20,1,true);o.setUint16(22,2,true);o.setUint32(24,sr,true);o.setUint32(28,sr*4,true);o.setUint16(32,4,true);o.setUint16(34,16,true);w(36,'data');o.setUint32(40,n*4,true);
  let pk=0;for(let i=0;i<n;i++)for(let c=0;c<2;c++){let v=ch[c][i]*g;if(!isFinite(v))v=0;const a=v<0?-v:v;if(a>pk)pk=a;const x=v>1?1:v<-1?-1:v;o.setInt16(44+i*4+c*2,x<0?x*32768:x*32767,true)}
  return{blob:new Blob([o.buffer],{type:'audio/wav'}),peak:pk}}
async function exportWav(){ // 従来の「そのままWAV書き出し」(mix.wav)。モーダルを使わない呼び出し用に残してある
  const sr=+$('sr').value;$('st').textContent='WAVを書き出し中…(長い曲は数秒かかります)';
  try{const b=await renderMix(sr),r=encodeWav(b,1);$('st').textContent='WAV生成完了'+(r.peak>1?' (クリッピングあり)':'');dl((xDefName()+'.wav'),r.blob)}
  catch(e){if(e&&e.cancel){$('st').textContent=e.message;if(e.message==='書き出す音符がありません')alert(e.message);return}$('st').textContent='WAV書き出し失敗: '+e.message;alert('WAVを生成できませんでした: '+e.message)}}
/* ---------- ジャケット付きの音声ファイル(ID3v2.3 の APIC) ---------- */
function jkId3(title){
  const m=/^data:(image\/(?:png|jpeg));base64,(.+)$/.exec(S.cover||'');if(!m)return null;
  const img=Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0)),enc=t=>Array.from(t,c=>c.charCodeAt(0));
  const frame=(id,d)=>{const h=new Uint8Array(10+d.length);h.set(enc(id));new DataView(h.buffer).setUint32(4,d.length);h.set(d,10);return h};
  const name=[1,0xFF,0xFE];for(let i=0;i<title.length;i++){const c=title.charCodeAt(i);name.push(c&255,c>>8)}
  const head=[0,...enc(m[1]),0,3,0],apic=new Uint8Array(head.length+img.length);apic.set(head);apic.set(img,head.length);
  const body=[frame('TIT2',Uint8Array.from(name)),frame('APIC',apic)],n=body[0].length+body[1].length;
  return new Uint8Array([73,68,51,3,0,0,n>>21&127,n>>14&127,n>>7&127,n&127,...body[0],...body[1]]);
}
async function jkWav(blob,tag){
  const wav=new Uint8Array(await blob.arrayBuffer()),pad=tag.length&1,out=new Uint8Array(wav.length+8+tag.length+pad),v=new DataView(out.buffer);
  out.set(wav);out.set([105,100,51,32],wav.length);v.setUint32(wav.length+4,tag.length,true);out.set(tag,wav.length+8);v.setUint32(4,out.length-8,true);
  return new Blob([out],{type:'audio/wav'});
}
async function jkMp3(buf,g,title,onProg,ab){
  const sr=buf.sampleRate;if(![32000,44100,48000].includes(sr))throw new Error('MP3はサンプルレート 44.1kHz か 48kHz で書き出してください');
  const enc=new lamejs.Mp3Encoder(2,sr,192),L=buf.getChannelData(0),R=buf.numberOfChannels>1?buf.getChannelData(1):L,tag=jkId3(title),out=tag?[tag]:[],N=1152;
  const pcm=(d,i)=>{const a=new Int16Array(Math.min(N,d.length-i));for(let k=0;k<a.length;k++){const x=Math.max(-1,Math.min(1,d[i+k]*g));a[k]=x<0?x*32768:x*32767}return a};
  for(let i=0,c=0;i<L.length;i+=N){
    const b=enc.encodeBuffer(pcm(L,i),pcm(R,i));if(b.length)out.push(new Uint8Array(b));
    if(++c%200===0){onProg(i/L.length);await new Promise(r=>setTimeout(r));if(ab.abort)throw Object.assign(new Error('中止しました'),{cancel:true})}
  }
  const end=enc.flush();if(end.length)out.push(new Uint8Array(end));
  return new Blob(out,{type:'audio/mpeg'});
}
/* ---------- ダウンロード用モーダル(形式・音量・プレビュー) ---------- */
const xo=$('xpo'),xs={buf:null,key:'',p:null,peak:0,prev:null,busy:false,abort:null,ret:null,fmts:[]};
const XEXT=['wav','webm','ogg','m4a','mp3','mp4','opus','aac'];
function xClean(n){n=String(n==null?'':n).replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim().replace(/^\.+/,'');const m=n.match(/\.([A-Za-z0-9]{2,4})$/);if(m&&XEXT.includes(m[1].toLowerCase()))n=n.slice(0,-m[0].length);return n.replace(/[. ]+$/,'').slice(0,100)}
function xDefName(){return xClean(currentProjectName())||'BGM'}
function xFormats(){const L=[{id:'wav',label:'WAV (16bit PCM・非圧縮)',ext:'wav'}];
  const ok=t=>{try{return MediaRecorder.isTypeSupported(t)}catch(e){return false}};
  const can=typeof MediaRecorder!=='undefined'&&typeof AudioContext!=='undefined'&&typeof AudioContext.prototype.createMediaStreamDestination==='function';
  if(can)for(const [id,label,ext,types] of [['webm','WebM / Opus','webm',['audio/webm;codecs=opus']],['ogg','Ogg / Opus','ogg',['audio/ogg;codecs=opus']],['m4a','M4A / AAC','m4a',['audio/mp4;codecs=mp4a.40.2','audio/mp4']]]){const t=types.find(ok);if(t)L.push({id,label,ext,rec:t})}
  if(window.lamejs)L.splice(1,0,{id:'mp3',label:'MP3 (ジャケット対応)',ext:'mp3'});
  return L}
const xFmt=()=>xs.fmts.find(f=>f.id===$('xFmt').value)||xs.fmts[0];
const xVolVal=()=>{const v=+$('xVolN').value;return isFinite(v)?Math.max(0,Math.min(200,v)):100};
function xMsg(t,c){const e=$('xMsg');e.textContent=t||'';e.className=c||''}
function xProg(p){$('xBar').classList.remove('ind');$('xBar').firstChild.style.width=Math.round(Math.max(0,Math.min(1,p))*100)+'%'}
function xBusy(on,msg){xs.busy=on;$('xGo').disabled=on;$('xPrev').disabled=on;$('xFmt').disabled=on;$('xSr').disabled=on;$('xName').disabled=on;const b=$('xBar');if(on){b.classList.add('ind');xMsg(msg||'処理中…')}else{b.classList.remove('ind');b.firstChild.style.width='0'}}
function xInfo(){if(!xs.buf||!xs.peak)return;const g=xVolVal()/100,pk=xs.peak*g,db=pk>0?20*Math.log10(pk):-Infinity;
  xMsg('ピーク '+(isFinite(db)?db.toFixed(1):'-∞')+' dBFS(音量適用後)'+(pk>1?' — 音が大きすぎて一部がクリップします。全体音量を下げてください':''),pk>1?'warn':'')}
async function xGetMix(){const sr=+$('xSr').value,key=sr+'|'+LIBVER+'|'+snap();if(xs.key===key){if(xs.buf)return xs.buf;if(xs.p)return xs.p}
  xs.key=key;xs.buf=null;xs.peak=0;
  xs.p=renderMix(sr).then(b=>{if(xs.key===key){xs.buf=b;let pk=0;for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<d.length;i++){const a=d[i]<0?-d[i]:d[i];if(a>pk)pk=a}}xs.peak=pk}return b}).finally(()=>{if(xs.key===key)xs.p=null});return xs.p}
function recordBuf(buf,g,fmt,onProg,ab){return new Promise(async(res,rej)=>{
  try{initAudio();await ctx.resume();const dst=ctx.createMediaStreamDestination(),src=ctx.createBufferSource(),gn=ctx.createGain();gn.gain.value=g;src.buffer=buf;src.connect(gn);gn.connect(dst);
    const mr=new MediaRecorder(dst.stream,{mimeType:fmt.rec,audioBitsPerSecond:192000}),ch=[];
    mr.ondataavailable=e=>{if(e.data&&e.data.size)ch.push(e.data)};mr.onerror=e=>rej(new Error('エンコードに失敗しました: '+((e.error&&e.error.message)||'不明なエラー')));
    mr.onstop=()=>{try{src.disconnect();gn.disconnect()}catch(_){}if(ab.abort){rej(Object.assign(new Error('中止しました'),{cancel:true}));return}const blob=new Blob(ch,{type:mr.mimeType||fmt.rec});blob.size?res(blob):rej(new Error('出力が空でした'))};
    const t0=ctx.currentTime+.05;src.onended=()=>setTimeout(()=>{if(mr.state!=='inactive')mr.stop()},200);
    ab.stop=()=>{ab.abort=true;try{src.stop()}catch(_){}if(mr.state!=='inactive')mr.stop()};
    mr.start(250);src.start(t0);const tick=()=>{if(mr.state==='inactive')return;onProg((ctx.currentTime-t0)/buf.duration);requestAnimationFrame(tick)};tick()}
  catch(e){rej(new Error('エンコーダーを開始できません: '+e.message))}})}
function xStopPrev(){const p=xs.prev;xs.prev=null;if(p){try{p.src.onended=null;p.src.stop()}catch(_){}try{p.gn.disconnect()}catch(_){}}$('xPrev').textContent='▶ プレビュー';if(!xs.busy)xProg(0)}
function xTick(){const p=xs.prev;if(!p)return;xProg((ctx.currentTime-p.t0)/p.dur);requestAnimationFrame(xTick)}
async function xPreview(){if(xs.prev){xStopPrev();return}if(xs.busy)return;xBusy(true,'プレビュー用のミックスを生成中…');
  try{const buf=await xGetMix();if(xo.hidden){xBusy(false);return}initAudio();await ctx.resume();const src=ctx.createBufferSource(),gn=ctx.createGain();gn.gain.value=xVolVal()/100;src.buffer=buf;src.connect(gn);gn.connect(ctx.destination);
    const t0=ctx.currentTime+.03;xs.prev={src,gn,t0,dur:buf.duration};src.onended=()=>{if(xs.prev&&xs.prev.src===src)xStopPrev()};src.start(t0);
    xBusy(false);$('xPrev').disabled=false;$('xPrev').textContent='■ 停止';xInfo();xTick()}
  catch(e){xBusy(false);if(e&&e.cancel)xMsg(e.message);else xMsg('プレビューに失敗しました: '+(e&&e.message||e),'err')}}
async function xDownload(){if(xs.busy)return;const base=xClean($('xName').value);if(!base){xMsg('ファイル名を入力してください','err');$('xName').focus();return}
  xStopPrev();const fmt=xFmt(),g=xVolVal()/100,ab={};xs.abort=ab;xBusy(true,'ミックスを生成中…(長い曲は数秒かかります)');
  try{const buf=await xGetMix();if(ab.abort)throw Object.assign(new Error('中止しました'),{cancel:true});let blob,pk=xs.peak*g;
    if(fmt.id==='wav'){const r=encodeWav(buf,g);blob=r.blob;pk=r.peak;const tag=jkId3(base);if(tag)blob=await jkWav(blob,tag)}
    else if(fmt.id==='mp3'){xBusy(true,'MP3 に変換中…');blob=await jkMp3(buf,g,base,xProg,ab)}
    else{xBusy(true,fmt.label+' に変換中…(曲の長さと同じ時間がかかります)');blob=await recordBuf(buf,g,fmt,xProg,ab)}
    if(ab.abort)throw Object.assign(new Error('中止しました'),{cancel:true});
    dl(base+'.'+fmt.ext,blob,blob.type||'application/octet-stream');
    const m=base+'.'+fmt.ext+' を書き出しました('+(blob.size/1048576).toFixed(1)+'MB)'+(pk>1?' ※一部がクリップしています':'');xBusy(false);xMsg(m,pk>1?'warn':'ok');$('st').textContent=m}
  catch(e){xBusy(false);if(e&&e.cancel)xMsg(e.message);else{xMsg('書き出しに失敗しました: '+(e&&e.message||e),'err');$('st').textContent='書き出し失敗: '+(e&&e.message||e)}}
  finally{xs.abort=null}}
function xFill(){const sel=$('xFmt'),cur=sel.value;xs.fmts=xFormats();sel.innerHTML=xs.fmts.map(f=>'<option value="'+f.id+'">'+f.label+'</option>').join('');sel.value=S.cover&&xs.fmts.some(f=>f.id==='mp3')?'mp3':xs.fmts.some(f=>f.id===cur)?cur:'wav'; // ジャケットがあるときはMP3を最初に選ぶ
  
  $('xExt').textContent='.'+xFmt().ext;$('xFmtNote').textContent=(S.cover?'ジャケットが一番表示されやすいのはMP3です。WAVは対応していないアプリが多く、他の形式には入りません。':'')+xs.fmts.length>1?'このブラウザで書き出せる形式だけを表示しています。圧縮形式は曲の長さと同じ時間をかけて変換します。':'このブラウザではWAV以外の形式を書き出せないため、WAVのみ表示しています。'}
function openExport(){xs.ret=document.activeElement;xFill();$('xName').value=xDefName();$('xSr').value=$('sr').value;xMsg('');xProg(0);xo.hidden=false;document.body.classList.add('fxopen');$('xName').focus();$('xName').select()}
function xClose(){if(xs.abort){xs.abort.abort=true;if(xs.abort.stop)xs.abort.stop()}xStopPrev();xBusy(false);xo.hidden=true;document.body.classList.remove('fxopen');xs.buf=null;xs.key='';xs.p=null;xs.peak=0;if(xs.ret&&xs.ret.isConnected)xs.ret.focus()}
$('xCancel').onclick=xClose;$('xGo').onclick=xDownload;$('xPrev').onclick=xPreview;
$('xFmt').onchange=()=>{$('xExt').textContent='.'+xFmt().ext};$('xSr').onchange=()=>{xStopPrev();xMsg('')};
$('xVol').oninput=e=>{$('xVolN').value=e.target.value;if(xs.prev)xs.prev.gn.gain.value=xVolVal()/100;xInfo()};
$('xVolN').oninput=e=>{const v=Math.max(0,Math.min(200,+e.target.value||0));$('xVol').value=v;if(xs.prev)xs.prev.gn.gain.value=v/100;xInfo()};
$('xVolN').onchange=e=>{const v=Math.max(0,Math.min(200,Math.round(+e.target.value)));e.target.value=isFinite(v)?v:100;$('xVol').value=e.target.value;xInfo()};
$('xName').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();xDownload()}};
xo.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Tab'){const f=[...xo.querySelectorAll('button:not([disabled]),input:not([disabled]),.dd>button:not([disabled])')].filter(x=>x.offsetParent!==null);if(f.length){const i=f.indexOf(document.activeElement);if(e.shiftKey&&(i<=0)){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}}});
addEventListener('keydown',e=>{if(xo.hidden||e.key!=='Escape'||(typeof DD!=='undefined'&&DD.openNow()))return;e.stopImmediatePropagation();xClose()},true);

function exportMidi(){
  const PPQ=480,vl=v=>{const a=[v&127];while(v>>=7)a.unshift((v&127)|128);return a};
  const chunk=(id,d)=>{const h=new Uint8Array(8+d.length);for(let i=0;i<4;i++)h[i]=id.charCodeAt(i);new DataView(h.buffer).setUint32(4,d.length);h.set(d,8);return h};
  const mk=ev=>{ev.sort((a,b)=>a.t-b.t||a.o-b.o);let last=0,d=[];for(const e of ev){d.push(...vl(e.t-last),...e.b);last=e.t}d.push(0,0xFF,0x2F,0);return chunk('MTrk',Uint8Array.from(d))};
  const us=Math.round(6e7/S.bpm),head=new Uint8Array(14),hv=new DataView(head.buffer);
  head.set([77,84,104,100,0,0,0,6,0,1]);hv.setUint16(10,S.tracks.length+1);hv.setUint16(12,PPQ);
  const parts=[head,mk([{t:0,o:0,b:[0xFF,0x51,3,us>>16&255,us>>8&255,us&255]},{t:0,o:0,b:[0xFF,0x58,4,4,2,24,8]}])];
  const CHS=[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15];
  S.tracks.forEach((t,i)=>{const c=!t.sf&&isDrum(t.wave)?9:CHS[i%15],ev=[];if(t.sf)ev.push({t:0,o:-1,b:[0xC0|c,t.sf.p&127]});else if(INST[t.wave])ev.push({t:0,o:-1,b:[0xC0|c,INST[t.wave][1]]});
    for(const n of songNotes().filter(e=>e.t===t&&e.v>0)){const a=Math.round(n.s*PPQ),z=Math.max(a+1,Math.round((n.s+n.d)*PPQ));ev.push({t:a,o:1,b:[0x90|c,n.p&127,n.v&127]},{t:z,o:0,b:[0x80|c,n.p&127,0]})}
    parts.push(mk(ev))});
  dl((xDefName()+'.mid'),new Blob([cat(parts)],{type:'audio/midi'}));
}
function importMidi(buf){
  const u=new Uint8Array(buf),dv=new DataView(buf);
  const s4=p=>String.fromCharCode(u[p],u[p+1],u[p+2],u[p+3]);
  if(u.length<14||s4(0)!=='MThd')throw new Error('標準MIDIファイルではありません');
  const nt=dv.getUint16(10),div=dv.getUint16(12);
  if(!div||(div&0x8000))throw new Error('この時間形式(SMPTE)のMIDIは未対応です');
  let p=8+dv.getUint32(4),bpm=null,maxEnd=0;const tr=[];
  for(let k=0;k<nt&&p+8<=u.length;k++){
    const len=dv.getUint32(p+4),end=Math.min(u.length,p+8+len);let q=p+8,tick=0,rs=0;const on={},notes=[];
    while(q<end){
      let d=0,b;do{b=u[q++];d=d*128+(b&127)}while((b&128)&&q<end);tick+=d;
      const st=u[q];
      if(st===0xFF){const ty=u[q+1];let l=0,r=q+2,c;do{c=u[r++];l=l*128+(c&127)}while((c&128)&&r<end);
        if(ty===0x51&&bpm===null&&l===3)bpm=Math.round(6e7/(u[r]*65536+u[r+1]*256+u[r+2]));
        q=r+l;if(ty===0x2F)break;continue}
      if(st===0xF0||st===0xF7){let l=0,r=q+1,c;do{c=u[r++];l=l*128+(c&127)}while((c&128)&&r<end);q=r+l;continue}
      let s=st;if(st&128){rs=st;q++}else s=rs;
      const hi=s>>4,ch=s&15;
      if(hi===0xC||hi===0xD){q++;continue}
      const a=u[q++],v=u[q++],key=ch*128+a;
      if(hi===9&&v>0){on[key]=[tick,v]}
      else if(hi===8||hi===9){const x=on[key];if(x){delete on[key];const n={p:a,s:x[0]/div,d:Math.max(.0625,(tick-x[0])/div),v:x[1]};notes.push(n);if(ch===9)notes.drum=true;maxEnd=Math.max(maxEnd,n.s+n.d)}}
    }
    if(notes.length)tr.push(notes);
    p+=8+len;
  }
  if(!tr.length)throw new Error('音符が見つかりませんでした');
  pushUndo();
  const len=Math.min(MAXBARS*4,Math.max(16,Math.ceil(maxEnd/4)*4));
  S.len=len;if(bpm)S.bpm=Math.max(40,Math.min(240,bpm));fitLen();
  S.tracks=tr.slice(0,16).map((ns,i)=>Object.assign(newTrack(i),{name:'MIDI '+(i+1),notes:ns.filter(n=>n.s<len)},ns.drum?{wave:'drum',name:'ドラム'}:null));
  sel=0;selNote=null;playBeat=0;$('bpm').value=S.bpm;S.patterns=null;normS();renderTracks();draw();dirty();
  return 'トラック'+S.tracks.length+' / 音符'+(NC=null,songNotes().length)+(tr.length>16?' (17トラック目以降は省略)':'')}
$('mexp').onclick=exportMidi;$('mimp').onclick=()=>$('midf').click();
$('midf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{if(playing)stop(true);const m=importMidi(await f.arrayBuffer());$('st').textContent='MIDI読込完了: '+m+' (拍子は4/4固定)'}
  catch(err){$('st').textContent='MIDI読込失敗: '+err.message;alert('MIDIを読み込めませんでした: '+err.message)}};
/* ---------- ベロシティレーン ---------- */
const vl=$('vl'),vg=vl.getContext('2d'),vlw=$('vlw'),VLH_MIN=56,VLH_MAX=300;let VLH=96,vdrag=null,defVel=100; // defVel: 直近に編集したベロシティ(新規音符の初期値。LMMSと同じ挙動)
try{const q=+localStorage.getItem('daw-vlh');if(q>=VLH_MIN&&q<=VLH_MAX)VLH=Math.round(q)}catch(_){}
function setVLH(h,save){VLH=Math.max(VLH_MIN,Math.min(VLH_MAX,Math.round(h)));vlw.style.height=(VLH+2)+'px';if(save){try{localStorage.setItem('daw-vlh',String(VLH))}catch(_){}}draw()}
vlw.style.height=(VLH+2)+'px';
function drawVL(){const r=devicePixelRatio||1,w=Math.max(1,roll.clientWidth),h=VLH,sx=roll.scrollLeft;
  const cw=Math.round(w*r),chh=Math.round(h*r);if(vl.width!==cw||vl.height!==chh){vl.width=cw;vl.height=chh;vl.style.width=w+'px';vl.style.height=h+'px'}
  const C={panel:css('--panel'),line:css('--line'),bar:css('--bar'),mut:css('--mut'),note:css('--note'),fg:css('--fg')},top=14,bh=h-top-4;
  vg.setTransform(r,0,0,r,0,0);vg.globalAlpha=1;vg.fillStyle=C.panel;vg.fillRect(0,0,w,h);
  vg.strokeStyle=C.line;for(const q of [.25,.5,.75,1]){const y=Math.round(top+bh*(1-q))+.5;vg.beginPath();vg.moveTo(0,y);vg.lineTo(w,y);vg.stroke()}
  for(let bar=Math.max(0,Math.floor(sx/BW/4));bar<=Math.min(S.len/4,Math.ceil((sx+w)/BW/4));bar++){const x=bar*4*BW-sx;vg.strokeStyle=C.bar;vg.beginPath();vg.moveTo(x+.5,top);vg.lineTo(x+.5,h);vg.stroke()}
  vg.fillStyle=C.mut;vg.font='10px system-ui';vg.fillText('ベロシティ (0-127)'+(vdrag?'   '+vdrag.n.v:(selNote&&S.tracks[sel].notes.includes(selNote)?'   選択: '+selNote.v:'')),6,10);
  for(const n of S.tracks[sel].notes){const x=n.s*BW-sx;if(x<-8||x>w+8)continue;const on=n===selNote||selSet.has(n),bhh=Math.max(2,n.v/127*bh),y=top+bh-bhh;
    vg.globalAlpha=on?1:.55;vg.fillStyle=on?C.fg:C.note;vg.fillRect(x,y,6,bhh);if(on){vg.fillStyle=C.note;vg.fillRect(x-1,y,8,3)}}
  vg.globalAlpha=1;{const rp=relPB();if(rp>=0){vg.fillStyle='#e5484d';vg.fillRect(rp*BW-sx,top,2,bh)}}}
const vOf=y=>Math.max(0,Math.min(127,Math.round((1-(y-14)/(VLH-18))*127)));
const vXY=e=>{const r=vl.getBoundingClientRect();return{x:e.clientX-r.left+roll.scrollLeft,y:e.clientY-r.top}};
function vApply(e){const nv=vOf(vXY(e).y),d=nv-vdrag.v0;
  // 最初に値が変わる瞬間にだけUndo履歴を積む(クリックだけで何も変わらないときは履歴を汚さない)
  if(!vdrag.pu&&vdrag.group.some(g=>Math.max(0,Math.min(127,g.v+d))!==g.n.v)){pushUndo();vdrag.pu=true}
  for(const g of vdrag.group)g.n.v=Math.max(0,Math.min(127,g.v+d));defVel=vdrag.n.v;draw()}
vl.addEventListener('pointerdown',e=>{const{x,y}=vXY(e),tv=vOf(y);let best=null,bs=1e9;
  for(const n of S.tracks[sel].notes){const dx=Math.abs(x-(n.s*BW+3));if(dx>(e.pointerType==='touch'?20:10))continue;const sc=Math.abs(n.v-tv)+dx*.5;if(sc<bs){bs=sc;best=n}}
  if(!best)return;initAudio();vl.setPointerCapture(e.pointerId);
  if(!selSet.has(best)){selSet.clear();selSet.add(best)}selNote=best;
  vdrag={n:best,v0:best.v,group:[...selSet].map(n=>({n,v:n.v}))};vApply(e)});
vl.addEventListener('pointermove',e=>{if(vdrag)vApply(e)});
const vEnd=()=>{if(!vdrag)return;const n=vdrag.n,ch=vdrag.pu;vdrag=null;if(n.v>0)sfPreview(S.tracks[sel],n.p,n.v,.3);draw();if(ch)dirty()};
vl.addEventListener('pointerup',vEnd);vl.addEventListener('pointercancel',vEnd);
/* レーンの高さ: 上端のハンドルをドラッグ(マウス/タッチ)。キーボードでも調整可。ダブルクリックで既定に戻す */
{const hd=document.createElement('div');hd.id='vlh';hd.setAttribute('role','separator');hd.setAttribute('aria-orientation','horizontal');hd.setAttribute('aria-label','ベロシティレーンの高さ(ドラッグで調整)');hd.tabIndex=0;hd.dataset.tip='ドラッグでベロシティレーンの高さを調整(ダブルクリックで戻す)';vlw.insertBefore(hd,vl);
 let st=null;hd.addEventListener('pointerdown',e=>{e.preventDefault();hd.setPointerCapture(e.pointerId);st={y:e.clientY,h:VLH}});
 hd.addEventListener('pointermove',e=>{if(st)setVLH(st.h+(st.y-e.clientY),false)});
 const en=()=>{if(st){st=null;setVLH(VLH,true)}};hd.addEventListener('pointerup',en);hd.addEventListener('pointercancel',en);
 hd.addEventListener('dblclick',()=>setVLH(96,true));
 hd.addEventListener('keydown',e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();setVLH(VLH+(e.key==='ArrowUp'?12:-12),true)}})}
/* ---------- 複製 ---------- */
function dupSel(){const a=selList();if(!a.length){$('st').textContent='複製する音符を選択してください(選択モードで範囲選択)';return}
  const b0=Math.min(...a.map(n=>n.s)),b1=Math.max(...a.map(n=>n.s+n.d)),off=Math.ceil((b1-b0)/GRID-1e-9)*GRID;
  if(b1+off>MAXBARS*4){alert('最大小節数を超えるため複製できません');return}
  pushUndo();if(b1+off>S.len)S.len=Math.ceil((b1+off)/4)*4;
  const t=S.tracks[sel],ns=a.map(n=>({p:n.p,s:n.s+off,d:n.d,v:n.v,ly:n.ly,gl:n.gl,hv:n.hv}));t.notes.push(...ns);
  selSet.clear();ns.forEach(n=>selSet.add(n));selNote=null;
  const x=(b0+off)*BW;if(x<roll.scrollLeft||x>roll.scrollLeft+roll.clientWidth-40)roll.scrollLeft=Math.max(0,x-40);
  draw();dirty();$('st').textContent=ns.length+'音符を直後に複製しました'}
$('dup').onclick=dupSel;
/* ---------- ズーム ---------- */
const BW0=48,RH0=16;let zh=1,zv=1;const ZHV={};
function zoomH(z){const c=(roll.scrollLeft+roll.clientWidth/2)/BW;zh=Math.max(.33,Math.min(4,z));BW=BW0*zh;draw();roll.scrollLeft=Math.max(0,c*BW-roll.clientWidth/2);$('zhl').textContent=Math.round(zh*100)+'%';draw()}
function zoomV(z){const c=(roll.scrollTop+roll.clientHeight/2)/RH;zv=Math.max(.6,Math.min(3,z));RH=RH0*zv;draw();roll.scrollTop=Math.max(0,c*RH-roll.clientHeight/2);$('zvl').textContent=Math.round(zv*100)+'%';draw()}
$('zhm').onclick=()=>zoomH(zh/1.25);$('zhp').onclick=()=>zoomH(zh*1.25);$('zhr').onclick=()=>zoomH(1);
$('zvm').onclick=()=>zoomV(zv/1.25);$('zvp').onclick=()=>zoomV(zv*1.25);
roll.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey))return;e.preventDefault();zoomH(zh*(e.deltaY<0?1.15:1/1.15))},{passive:false});
/* ---------- オーディオトラック ---------- */
const AFILES=new Map(),ASRC=new Set();let AG=new WeakMap();
function AT(){return S.atracks||(S.atracks=[])}
const cbt=c=>c.d/spb(),audA=tr=>!tr.mute&&(!anySolo()||tr.solo);
function aGain(tr){let g=AG.get(tr);if(!g){g=ctx.createGain();g.connect(master);AG.set(tr,g);g.gain.value=audA(tr)?tr.vol:0}return g}
function updateAllAGains(){if(!ctx)return;for(const tr of AT())aGain(tr).gain.value=audA(tr)?tr.vol:0}
async function decodeBytes(ab,own){const oc=new (window.OfflineAudioContext||window.webkitOfflineAudioContext)(2,1,44100);return await oc.decodeAudioData(own?ab:ab.slice(0))} // own=true: 呼び出し側が不要なバッファなので複製しない
function mkPeaks(b){const BL=256,n=Math.ceil(b.length/BL),pk=new Float32Array(n*2),chs=[];for(let c=0;c<b.numberOfChannels;c++)chs.push(b.getChannelData(c));
  for(let i=0;i<n;i++){let mn=1,mx=-1;const e=Math.min(b.length,(i+1)*BL);for(const d of chs)for(let j=i*BL;j<e;j++){const v=d[j];if(v<mn)mn=v;if(v>mx)mx=v}pk[i*2]=mn;pk[i*2+1]=mx}return pk}
async function idbA(op,key,val){const db=await dbp;return new Promise((res,rej)=>{const st=db.transaction('a',op==='get'?'readonly':'readwrite').objectStore('a'),r=op==='get'?st.get(key):st.put(val,key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
function fitLen(){let mx=0;for(const tr of AT())for(const c of tr.clips)mx=Math.max(mx,c.s+cbt(c));if(mx>S.len)S.len=Math.min(MAXBARS*4,Math.ceil(mx/4)*4)}
const aSnap=b=>{const g=+$('asn').value;return g>0?Math.round(b/g)*g:b};
function startClip(c,tr,when,off,dur,live){const f=AFILES.get(c.f);if(!f||!f.buf||dur<=.001)return;
  const se=seOf(c.f,f.buf.duration);if(se){const a=Math.max(off,se.start),b2=Math.min(off+dur,se.end);if(b2-a<=.001)return;when+=a-off;dur=b2-a;off=a}
  const src=ctx.createBufferSource(),g=ctx.createGain(),lv=(c.g==null?1:c.g)*(se?se.vol:1);src.buffer=f.buf;
  g.gain.setValueAtTime(0,when);g.gain.linearRampToValueAtTime(lv,when+.004);g.gain.setValueAtTime(lv,Math.max(when+.004,when+dur-.006));g.gain.linearRampToValueAtTime(0,when+dur);
  src.connect(g);g.connect(aGain(tr));src.start(when,Math.max(0,off),dur);
  if(live){src._tr=tr;ASRC.add(src);src.onended=()=>ASRC.delete(src)}}
function startPartial(){for(const tr of AT())for(const c of tr.clips){const cb=cbt(c);
  if(c.s<nextBeat-1e-6&&c.s+cb>nextBeat+1e-6){const sk=(nextBeat-c.s)*spb();startClip(c,tr,nextTime,c.o+sk,Math.min(c.d-sk,(S.len-nextBeat)*spb()),true)}}}
async function addAudio(file){
  if(file.size>150*1048576){alert('ファイルが大きすぎます(150MB超)。短く書き出してから読み込んでください');return}
  $('st').textContent='音声を読み込み中…';
  try{const ab=await file.arrayBuffer(),buf=await decodeBytes(ab),id='a'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    AFILES.set(id,{name:file.name,buf,peaks:mkPeaks(buf)});
    let kept=true;try{await idbA('put',id,{name:file.name,data:ab})}catch(e){kept=false}
    pushUndo();AT().push({name:file.name.replace(/\.[^.]+$/,'').slice(0,24),vol:.9,mute:false,solo:false,clips:[{f:id,s:Math.max(0,aSnap(playBeat)),o:0,d:buf.duration,g:1}]});
    fitLen();renderATracks();draw();dirty();
    $('st').textContent='音声を読み込みました: '+file.name+' ('+buf.duration.toFixed(1)+'秒 / メモリ約'+(buf.length*buf.numberOfChannels*4/1048576).toFixed(0)+'MB)'+(kept?'':' ※この端末には保存できませんでした')}
  catch(e){const m=(e&&e.name==='EncodingError')?'対応していない形式か、壊れたファイルです':((e&&e.message)||String(e));$('st').textContent='音声の読み込み失敗: '+m;alert('音声を読み込めませんでした: '+m)}}
const LAFB=new Set();
async function loadAudioFiles(){if(EMBED_AUTO)return; // オートメーション窓は音を出さないので音声を展開しない
  const ids=new Set();for(const tr of AT())for(const c of tr.clips)ids.add(c.f);let miss=0;
  for(const id of ids){if(AFILES.has(id)||LAFB.has(id))continue;LAFB.add(id);try{const v=await idbA('get',id);if(!v)throw 0;const buf=await decodeBytes(v.data,true);AFILES.set(id,{name:v.name,buf,peaks:mkPeaks(buf)})}catch(e){miss++}finally{LAFB.delete(id)}}
  if(ids.size){draw();if(miss)$('st').textContent='音声データ'+miss+'件が見つかりません(JSON読込や保存失敗の可能性。音声を再読込してください)'}}
function renderATracks(){const el=$('atl');el.innerHTML='';
  AT().forEach((tr,i)=>{const d=document.createElement('div');d.className='trk'+(seEd.tr===tr&&!seo.hidden?' sel':'');
    d.innerHTML='<div class="r"><input value="'+tr.name.replace(/[<>&"]/g,'')+'"><button data-a="e" title="SEの長さ・音量を編集">編集</button><button data-a="x" title="SEを削除">削除</button></div><div class="r"><label>音量</label><input type="range" min="0" max="1.5" step=".01" value="'+tr.vol+'"></div><div class="r"><button data-a="m" class="'+(tr.mute?'on':'')+'">M</button><button data-a="s" class="'+(tr.solo?'on':'')+'">S</button>'+seLabel(tr)+'</div>';
    d.querySelector('input').oninput=e=>{tr.name=e.target.value;drawAL();dirty()};
    d.querySelector('[type=range]').oninput=e=>{tr.vol=+e.target.value;updateAllAGains();dirty()};
    d.querySelector('[data-a=m]').onclick=()=>{tr.mute=!tr.mute;renderATracks();drawAL();dirty()};
    d.querySelector('[data-a=s]').onclick=()=>{tr.solo=!tr.solo;renderATracks();drawAL();dirty()};
    d.querySelector('[data-a=x]').onclick=()=>seDelete(tr);d.querySelector('[data-a=e]').onclick=()=>seOpen(tr);
    el.appendChild(d)});updateAllAGains()}
const _rt2=renderTracks;renderTracks=function(){_rt2();renderATracks()};
/* タイムライン(波形付きクリップ) */
const al=$('al'),ag=al.getContext('2d'),ROWH=56;let aSel=null,adrag=null;
function drawAL(){const T=AT(),w=$('alw');if(!T.length){w.style.display='none';return}
  w.style.display='block';const r=devicePixelRatio||1,cw=Math.max(1,roll.clientWidth),H=T.length*ROWH,sx=roll.scrollLeft;
  w.style.height=Math.min(H,3*ROWH)+'px';
  const pw=Math.round(cw*r),ph=Math.round(H*r);if(al.width!==pw||al.height!==ph){al.width=pw;al.height=ph;al.style.width=cw+'px';al.style.height=H+'px'}
  if(aSel&&!(T.includes(aSel.tr)&&aSel.tr.clips.includes(aSel.c)))aSel=null;
  const C={panel:css('--panel'),black:css('--black'),line:css('--line'),bar:css('--bar'),mut:css('--mut'),fg:css('--fg'),acc:css('--acc')};
  ag.setTransform(r,0,0,r,0,0);ag.globalAlpha=1;
  T.forEach((tr,i)=>{const y=i*ROWH;ag.fillStyle=i%2?C.black:C.panel;ag.fillRect(0,y,cw,ROWH)});
  for(let b=Math.max(0,Math.floor(sx/BW));b<=Math.min(S.len,Math.ceil((sx+cw)/BW));b++){const x=b*BW-sx;ag.strokeStyle=b%4===0?C.bar:C.line;ag.globalAlpha=b%4===0?1:.4;ag.beginPath();ag.moveTo(x+.5,0);ag.lineTo(x+.5,H);ag.stroke()}
  ag.globalAlpha=1;
  T.forEach((tr,i)=>{const y=i*ROWH,mt=!audA(tr);
    for(const c of tr.clips){const x0=c.s*BW-sx,wp=cbt(c)*BW;if(x0>cw||x0+wp<0)continue;
      const f=AFILES.get(c.f),sel=aSel&&aSel.c===c;
      ag.globalAlpha=mt?.35:1;ag.fillStyle=C.acc;ag.globalAlpha*=.22;ag.fillRect(x0,y+3,wp,ROWH-6);ag.globalAlpha=mt?.35:1;
      if(f&&f.peaks){const mid=y+ROWH/2+5,amp=(ROWH-22)/2,sr=f.buf.sampleRate,pk=f.peaks,nb=pk.length/2;ag.fillStyle=C.acc;
        for(let px=Math.max(0,Math.floor(-x0));px<Math.min(wp,cw-x0);px++){
          const t0=c.o+px/BW*spb(),t1=Math.min(c.o+c.d,c.o+(px+1)/BW*spb());
          let b0=Math.floor(t0*sr/256),b1=Math.max(b0,Math.floor(t1*sr/256)),mn=1,mx=-1;
          for(let b=Math.max(0,b0);b<=Math.min(nb-1,b1);b++){if(pk[b*2]<mn)mn=pk[b*2];if(pk[b*2+1]>mx)mx=pk[b*2+1]}
          if(mx>=mn){const y1=mid-mx*amp,hh=Math.max(1,(mx-mn)*amp);ag.fillRect(x0+px,y1,1,hh)}}}
      else{ag.fillStyle=C.mut;ag.font='11px system-ui';ag.fillText('音声データなし(再読込してください)',x0+6,y+ROWH/2+4)}
      {const se=seOf(c.f,f&&f.buf?f.buf.duration:0);if(se&&f&&f.buf){const px=t=>x0+(t-c.o)/spb()*BW,e0=c.o+c.d;ag.globalAlpha=.55;ag.fillStyle=C.panel;
          if(se.start>c.o){const xa=px(c.o),xb=px(Math.min(se.start,e0));ag.fillRect(xa,y+3,Math.max(0,xb-xa),ROWH-6)}
          if(se.end<e0){const xa=px(Math.max(se.end,c.o)),xb=px(e0);ag.fillRect(xa,y+3,Math.max(0,xb-xa),ROWH-6)}}}
      ag.globalAlpha=1;ag.strokeStyle=sel?C.fg:C.acc;ag.lineWidth=sel?2:1;ag.strokeRect(x0+.5,y+3.5,wp,ROWH-7);ag.lineWidth=1;
      ag.fillStyle=C.fg;ag.font='10px system-ui';ag.save();ag.beginPath();ag.rect(x0,y+3,wp,14);ag.clip();ag.fillText((f?f.name:'?'),Math.max(x0,0)+4,y+13);ag.restore()}
    ag.fillStyle=C.mut;ag.font='bold 10px system-ui';ag.fillText(tr.name+(mt?' (無音)':''),6,y+ROWH-5)});
  ag.fillStyle='#e5484d';ag.fillRect(playBeat*BW-sx,0,2,H)}
const aXY=e=>{const r=al.getBoundingClientRect();return{x:e.clientX-r.left+roll.scrollLeft,y:e.clientY-r.top}};
function aHit(x,y){const ri=Math.floor(y/ROWH),tr=AT()[ri];if(!tr)return null;
  for(let i=tr.clips.length-1;i>=0;i--){const c=tr.clips[i],x0=c.s*BW,x1=x0+cbt(c)*BW;if(x>=x0&&x<=x1)return{tr,c,x0,x1}}return null}
al.addEventListener('pointerdown',e=>{const{x,y}=aXY(e),h=aHit(x,y);
  if(!h){aSel=null;seekTo(x/BW);draw();return}
  al.setPointerCapture(e.pointerId);selSet.clear();selNote=null;aSel={tr:h.tr,c:h.c};
  const mode=x-h.x0<8&&h.x1-h.x0>24?'l':h.x1-x<8&&h.x1-h.x0>24?'r':'move';
  adrag={mode,tr:h.tr,c:h.c,ox:x/BW-h.c.s,s0:h.c.s,o0:h.c.o,d0:h.c.d,before:snap(),moved:false};draw()});
al.addEventListener('pointermove',e=>{if(!adrag)return;const{x,y}=aXY(e),c=adrag.c,T=AT(),f=AFILES.get(c.f);
  if(!adrag.moved){adrag.moved=true;undo.push(adrag.before);if(undo.length>100)undo.shift();redo=[]}
  edgeScroll(e);
  if(adrag.mode==='move'){c.s=Math.max(0,Math.min(MAXBARS*4-cbt(c),aSnap(x/BW-adrag.ox)));
    const ri=Math.max(0,Math.min(T.length-1,Math.floor(y/ROWH)));
    if(T[ri]!==adrag.tr){adrag.tr.clips.splice(adrag.tr.clips.indexOf(c),1);T[ri].clips.push(c);adrag.tr=T[ri];aSel.tr=T[ri]}}
  else if(adrag.mode==='r'){const mx=f?f.buf.duration-c.o:c.d;c.d=Math.max(.05,Math.min(mx,(aSnap(x/BW)-c.s)*spb()))}
  else{let ds=(aSnap(x/BW)-adrag.s0)*spb();ds=Math.max(-adrag.o0,Math.min(adrag.d0-.05,ds));c.s=adrag.s0+ds/spb();c.o=adrag.o0+ds;c.d=adrag.d0-ds}
  fitLen();draw()});
const aEnd=()=>{if(!adrag)return;const m=adrag.moved;adrag=null;if(m)dirty();draw()};
al.addEventListener('pointerup',aEnd);al.addEventListener('pointercancel',aEnd);
cv.addEventListener('pointerdown',()=>{if(aSel){aSel=null;drawAL()}},true);
function delAClip(){if(!aSel)return;pushUndo();aSel.tr.clips.splice(aSel.tr.clips.indexOf(aSel.c),1);aSel=null;draw();dirty()}
function dupAClip(){if(!aSel)return;const c=aSel.c,g=+$('asn').value,end=c.s+cbt(c),ns=g>0?Math.ceil(end/g-1e-9)*g:end;
  if(ns+cbt(c)>MAXBARS*4){alert('最大小節数を超えるため複製できません');return}
  pushUndo();const n={f:c.f,s:ns,o:c.o,d:c.d,g:c.g};aSel.tr.clips.push(n);aSel={tr:aSel.tr,c:n};fitLen();
  const x=n.s*BW;if(x<roll.scrollLeft||x>roll.scrollLeft+roll.clientWidth-40)roll.scrollLeft=Math.max(0,x-40);
  draw();dirty();$('st').textContent='クリップを複製しました'}
const _delSel=delSel;delSel=function(){if(aSel)delAClip();else _delSel()};
const _dupSel=dupSel;dupSel=function(){if(aSel)dupAClip();else _dupSel()};
$('del').onclick=delSel;$('dup').onclick=dupSel;
$('addA').onclick=()=>$('audf').click();
$('audf').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(f){initAudio();await addAudio(f)}};

/* ---------- ブロック内オートメーション ---------- */
function patAutoVal(p,b,kind){const a=p&&p.automation,pts=a&&a.curves&&a.curves[kind];if(!pts||!pts.length)return kind==='vol'?1:0;if(b<=pts[0].t)return patAutoMap(kind,pts[0].v);if(b>=pts[pts.length-1].t)return patAutoMap(kind,pts[pts.length-1].v);let i=0;while(i<pts.length-2&&b>pts[i+1].t)i++;const x=pts[i],y=pts[i+1],u=(b-x.t)/Math.max(1e-9,y.t-x.t);return patAutoMap(kind,x.v+(y.v-x.v)*u)}
function patAutoMap(kind,v){return kind==='vol'?Math.max(0,1+v):kind==='pitch'?v*12:Math.max(0,v)}
function patAutoPitch(p,b){return patAutoVal(p,b,'pitch')*100}
/* 旧「ブロック内オートメーション」の編集UI(patAuto / patAutoKind)は撤去。独立した Automation Editor に一本化。
   ただし既存プロジェクトの pattern.automation(vol/pitch/echo曲線)は保存データに残っており、上の patAutoVal / voice() が
   再生に反映し続けるので、データと再生側の処理はそのまま維持している(音が変わらないようにするため)。 */

/* ---------- パターン / ソングエディター ---------- */
let EP=null,bufObj=null,NC=null,VIEW='roll',sSel=null,sdrag=null,lastTap={pl:null,t:0};const SRH=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)?34:24,svTop={roll:(HI-1-76)*RH,song:0},svLeft={roll:0,song:0};
function uid(){return Math.random().toString(36).slice(2,9)+Date.now().toString(36).slice(-3)}
/* ---- ソングエディターの行レイアウト(トラックごとの高さ: 折りたたみ・縦ズーム対応) ----
   行番号 i: 0..tracks.length-1 = 通常トラック / 以降 = オートメーショントラック */
let SZV=1,sSels=new Set(),sband=null;try{const v=+localStorage.getItem('daw-szv');if(v>=.6&&v<=2)SZV=v}catch(_){}
const COARSE=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
const rowBase=()=>Math.round((COARSE?46:34)*SZV);
const rowCount=()=>S.tracks.length+S.autotr.length;
const rowH=i=>{const t=S.tracks[i];return t&&t.collapsed?Math.max(20,Math.round(rowBase()*.62)):rowBase()};
const rowTop=n=>{let y=0;const m=Math.min(n,rowCount());for(let i=0;i<m;i++)y+=rowH(i);return y};
const rowAt=y=>{if(y<0)return -1;let a=0;const n=rowCount();for(let i=0;i<n;i++){const h=rowH(i);if(y<a+h)return i;a+=h}return n};
const contentH=()=>VIEW==='song'?rowTop(rowCount())+RULER:VIEW==='auto'?roll.clientHeight:ROWS*RH+RULER;
function newPattern(color){return{id:uid(),name:'Pattern '+(S.patterns.length+1),color:color||TCOL[0],len:16,notes:[],automation:{kind:'vol',curves:{vol:[],pitch:[],echo:[]}}}}
function fixPatterns(){try{
  S.tracks.forEach((t,i)=>{t.color=t.color||TCOL[i%TCOL.length];t.id=t.id||uid()});
  if(!Array.isArray(S.patterns)||!Array.isArray(S.place)){ // 旧形式 → パターンへ移行(元の音符は破棄せず移し替える)
    const ps=[],pl=[];
    S.tracks.forEach((t,i)=>{if(Array.isArray(t.notes)&&t.notes.length){let m=0;for(const n of t.notes)m=Math.max(m,n.s+n.d);
      const P={id:uid(),name:(t.name||'Track')+' pattern',color:t.color,len:Math.max(4,Math.ceil(Math.max(Number(S.len)||16,m)/4)*4),notes:t.notes};ps.push(P);pl.push({id:uid(),pid:P.id,ti:i,s:0,l:P.len})}});
    if(!ps.length){const P={id:uid(),name:'Pattern 1',color:S.tracks[0].color,len:16,notes:[]};ps.push(P);pl.push({id:uid(),pid:P.id,ti:0,s:0,l:16,w:4})}
    S.patterns=ps;S.place=pl;S.edit=ps[0].id;S.tracks.forEach(t=>{t.notes=[]})}
  const ids=new Set(S.patterns.map(p=>p.id));
  for(const p of S.patterns){p.notes=Array.isArray(p.notes)?p.notes:[];p.len=Math.max(1,Number(p.len)||16);for(const n of p.notes)n.v=normVel(n.v);if(!p.automation||typeof p.automation!=='object')p.automation={kind:'vol',curves:{}};p.automation.kind=['vol','pitch','echo'].includes(p.automation.kind)?p.automation.kind:'vol';if(!p.automation.curves||typeof p.automation.curves!=='object')p.automation.curves={};if(Array.isArray(p.automation.points)&&!p.automation.curves[p.automation.kind])p.automation.curves[p.automation.kind]=p.automation.points;p.automation.curves=p.automation.curves||{};for(const k of ['vol','pitch','echo'])p.automation.curves[k]=(Array.isArray(p.automation.curves[k])?p.automation.curves[k]:[]).map(a=>({t:Math.max(0,Math.min(p.len,+a.t||0)),v:Math.max(-1,Math.min(1,+a.v||0))})).sort((a,b)=>a.t-b.t);delete p.automation.points}
  S.place=S.place.filter(q=>ids.has(q.pid)&&S.tracks[q.ti]&&q.l>0&&q.s>=0);
  for(const q of S.place){const w=+q.w;q.w=(isFinite(w)&&w>0)?Math.max(.5,w):q.l} // 旧データ(表示幅なし)は再生範囲と同じ幅=従来と同じ見た目
  EP=S.patterns.find(p=>p.id===S.edit)||S.patterns[0]||null;
  if(!EP){EP=newPattern(S.tracks[0].color);S.patterns.push(EP)}
  S.edit=EP.id;bufObj=null;NC=null;fixAuto()}
 catch(e){alert('パターンへのデータ移行に失敗しました: '+e.message+'\n元のデータは変更していません。')}}
function syncBuf(){if(EP&&bufObj)EP.notes=bufObj.notes;S.tracks.forEach((t,i)=>{t.notes=(EP&&i===sel)?EP.notes:[]});bufObj=EP?S.tracks[sel]:null}
function songNotes(){if(NC)return NC;NC=[];const P=new Map(S.patterns.map(p=>[p.id,p]));
  for(const pl of S.place){const p=P.get(pl.pid),t=S.tracks[pl.ti];if(!p||!t)continue;
    for(let k=0;k*p.len<pl.l-1e-9;k++){const o=pl.s+k*p.len,lim=Math.min(pl.s+pl.l,o+p.len);
      for(const n of p.notes){const st=o+n.s;if(n.s>=p.len||st>=lim)continue;NC.push({t,p:n.p,s:st,d:Math.min(n.d,lim-st),v:n.v,ly:n.ly,gl:n.gl,hv:n.hv,cv:n.cv,ti:pl.ti,pat:p,localS:n.s})}}}
  return NC}
function relPB(){if(RP_EMBED)return RP.pos;if(!EP)return -1;for(const q of S.place)if(q.pid===EP.id&&playBeat>=q.s&&playBeat<q.s+q.l)return(playBeat-q.s)%EP.len;return -1}
function updInfo(){if(EP){const n=S.place.filter(q=>q.pid===EP.id).length;$('pinfo').textContent='編集中: '+EP.name+' (配置'+n+'箇所)';if(document.activeElement!==$('plen'))$('plen').value=EP.len/4}}
function draw(){if(VIEW==='auto'&&!EA){if(EMBED_AUTO){autoEmptyShow(true);return}setView('song');return}syncBuf();updInfo();if(VIEW==='song'){drawSong();updateHS();updateVS();drawAL()}else if(VIEW==='auto'){autoEmptyShow(false);updAbar();drawAuto();updateHS();updateVS();drawAL()}else drawRoll();window.__lmmsRefreshPreviews?.();window.__BGMAutoSelWatch?.()}
window.__BGMGetView=()=>VIEW;
window.__BGMRenderForView=function(v){
  const prev=VIEW,top=roll.scrollTop,left=roll.scrollLeft;
  try{syncBuf();VIEW=v;roll.scrollTop=svTop[v]||0;roll.scrollLeft=svLeft[v]||0;if(v==='song')drawSong();else if(v==='roll')drawRoll()}
  finally{VIEW=prev;roll.scrollTop=top;roll.scrollLeft=left}
};
function drawSong(){
  const r=devicePixelRatio||1,vw=Math.max(1,roll.clientWidth),vh=Math.max(1,roll.clientHeight),W=S.len*BW,H=rowTop(rowCount()),sx=roll.scrollLeft,sy=roll.scrollTop;
  sz.style.width=W+'px';sz.style.height=(H+RULER)+'px';
  const cw=Math.round(vw*r),chh=Math.round(vh*r);if(cv.width!==cw||cv.height!==chh){cv.width=cw;cv.height=chh;cv.style.width=vw+'px';cv.style.height=vh+'px'}
  const C={bg:css('--bg'),panel:css('--panel'),fg:css('--fg'),mut:css('--mut'),line:css('--line'),beat:css('--beat'),bar:css('--bar'),black:css('--black')};
  g2.setTransform(r,0,0,r,0,0);g2.globalAlpha=1;g2.lineWidth=1;g2.fillStyle=C.bg;g2.fillRect(0,0,vw,vh);
  const nb=S.len/4,b0=Math.max(0,Math.floor(sx/BW/4)),b1=Math.min(nb,Math.ceil((sx+vw)/BW/4)),x1=Math.min(W,sx+vw);
  g2.save();g2.beginPath();g2.rect(0,RULER,vw,vh-RULER);g2.clip();g2.translate(-sx,RULER-sy);
  for(let i=0;i<rowCount();i++){g2.fillStyle=i>=S.tracks.length?C.black:(i%2?C.black:C.panel);g2.globalAlpha=i>=S.tracks.length?.6:1;g2.fillRect(sx,rowTop(i),x1-sx,rowH(i));g2.globalAlpha=1}
  for(let b=Math.max(0,Math.floor(sx/BW));b<=Math.min(S.len,Math.ceil((sx+vw)/BW));b++){const x=b*BW,isBar=b%4===0;g2.strokeStyle=isBar?C.bar:C.line;g2.globalAlpha=isBar?1:.4;g2.lineWidth=isBar?1.5:1;g2.beginPath();g2.moveTo(x+.5,0);g2.lineTo(x+.5,H);g2.stroke()}
  g2.globalAlpha=1;g2.lineWidth=1;g2.strokeStyle=C.line;for(let i=0;i<rowCount();i++){const yb=rowTop(i+1)-.5;g2.beginPath();g2.moveTo(sx,yb);g2.lineTo(x1,yb);g2.stroke()}
  const P=new Map(S.patterns.map(p=>[p.id,p]));
  for(const q of S.place){const p=P.get(q.pid);if(!p)continue;const x=q.s*BW,w=qpx(q),rw=q.l*BW,y=rowTop(q.ti)+3,h=rowH(q.ti)-6;if(x>sx+vw||x+Math.max(w,rw)<sx)continue;
    // LMMS風パターンブロック：軽いグラデーション、上端ハイライト、暗い外枠。
    g2.globalAlpha=.96;
    const patGrad=g2.createLinearGradient(0,y,0,y+h);patGrad.addColorStop(0,p.color);patGrad.addColorStop(1,'#1b1f22');
    g2.fillStyle=patGrad;g2.fillRect(x,y,w,h);g2.globalAlpha=1;
    g2.fillStyle=p.color;g2.globalAlpha=.88;g2.fillRect(x+1,y+1,Math.max(0,w-2),Math.max(1,Math.min(4,h-2)));g2.globalAlpha=1;
    g2.save();g2.beginPath();g2.rect(x,y,w,h);g2.clip();
    if(p.notes.length){let lo=127,hi=0;for(const n of p.notes){lo=Math.min(lo,n.p);hi=Math.max(hi,n.p)}const rg=Math.max(8,hi-lo+1),nh=Math.max(1,(h-4)/rg);g2.fillStyle='rgba(255,255,255,.85)';
      for(let k=0;k*p.len<q.l-1e-9;k++){const o=q.s+k*p.len,lim=Math.min(q.s+q.l,o+p.len);for(const n of p.notes){const st=o+n.s;if(n.p<lo||st>=lim)continue;const nx=st*BW;if(nx>sx+vw||nx+n.d*BW<sx)continue;g2.fillRect(nx,y+2+(hi-n.p)*nh,Math.max(2,Math.min(n.d,lim-st)*BW),nh)}
        if(k>0){g2.fillStyle='rgba(0,0,0,.35)';g2.fillRect(o*BW,y,1.5,h);g2.fillStyle='rgba(255,255,255,.85)'}}}
    if(rw<w-1){g2.fillStyle='rgba(0,0,0,.5)';g2.fillRect(x+rw,y,w-rw,h);g2.fillStyle='rgba(255,255,255,.7)';g2.fillRect(x+rw-1,y,2,h)} // 表示幅より短い再生範囲: 範囲外(再生されない部分)を暗く
    g2.restore();
    if(rw>w+1){g2.strokeStyle=p.color;g2.lineWidth=2;g2.setLineDash([5,3]);g2.beginPath();g2.moveTo(x+w,y+h/2);g2.lineTo(x+rw,y+h/2);g2.stroke();g2.setLineDash([]);g2.lineWidth=1;g2.fillStyle=p.color;g2.fillRect(x+rw-2,y+2,3,h-4)} // 表示幅より長い再生範囲: 破線で再生される範囲を示す
    const sel=sSel===q||(sSels.has(q)&&sSels.has(sSel)),ed=EP===p;g2.strokeStyle=sel?'#f0f3f5':'rgba(0,0,0,.72)';g2.lineWidth=sel?2:1;g2.strokeRect(x+.5,y+.5,w-1,h-1);g2.lineWidth=1;
    if(w>8&&h>8){g2.strokeStyle='rgba(255,255,255,.28)';g2.beginPath();g2.moveTo(x+1,y+1.5);g2.lineTo(x+w-2,y+1.5);g2.stroke()}
    g2.save();g2.beginPath();g2.rect(x,y,w,h);g2.clip();g2.fillStyle='#fff';g2.font='bold 11px system-ui';g2.shadowColor='rgba(0,0,0,.6)';g2.shadowBlur=2;g2.fillText(fitText(g2,(ed?'✎ ':'')+p.name,Math.max(8,w-18)),Math.max(x,sx)+5,y+11);g2.restore();
    if(RANGEMODE){g2.fillStyle='#e0902d';g2.fillRect(x+rw-3,y-2,6,h+4);g2.fillStyle='#fff';g2.fillRect(x+rw-1,y+4,2,h-8)} // 再生範囲の取っ手(オレンジ)
    else if(sel){g2.fillStyle='rgba(255,255,255,.85)';g2.fillRect(x+w-6,y+4,2,h-8);g2.fillRect(x+w-10,y+4,2,h-8)}} // 表示幅の取っ手(右端)
  drawAutoBlocks(g2,C,sx,vw);
  g2.fillStyle='#e5484d';g2.fillRect(playBeat*BW,0,2,H);
  if(sband){const bx=Math.min(sband.x0,sband.x1),by=Math.min(sband.y0,sband.y1),bw=Math.abs(sband.x1-sband.x0),bh=Math.abs(sband.y1-sband.y0);g2.fillStyle='rgba(23,121,59,.22)';g2.fillRect(bx,by,bw,bh);g2.strokeStyle='#0bd556';g2.lineWidth=1;g2.setLineDash([4,3]);g2.strokeRect(bx+.5,by+.5,bw,bh);g2.setLineDash([])}
  g2.restore();
  g2.fillStyle=C.panel;g2.fillRect(0,0,vw,RULER);g2.strokeStyle=C.line;g2.beginPath();g2.moveTo(0,RULER-.5);g2.lineTo(vw,RULER-.5);g2.stroke();
  // 拍の目盛り(短い線)と小節線・小節番号。ズームアウト時は番号を間引く
  g2.lineWidth=1;if(BW>=10){g2.strokeStyle=C.mut;g2.globalAlpha=.55;for(let b=Math.max(0,Math.floor(sx/BW));b<=Math.min(S.len,Math.ceil((sx+vw)/BW));b++){if(b%4===0)continue;const x=Math.round(b*BW-sx)+.5;g2.beginPath();g2.moveTo(x,RULER-(BW>=24?7:4));g2.lineTo(x,RULER-1);g2.stroke()}g2.globalAlpha=1}
  const kEvery=Math.max(1,Math.ceil(30/(BW*4)));
  for(let bar=b0;bar<=b1;bar++){const x=bar*4*BW-sx;g2.strokeStyle=C.bar;g2.lineWidth=2;g2.beginPath();g2.moveTo(x+.5,0);g2.lineTo(x+.5,RULER);g2.stroke();g2.lineWidth=1;if(bar<nb&&bar%kEvery===0){g2.fillStyle=C.fg;g2.font='bold 11px system-ui';g2.fillText(String(bar+1),x+5,15)}}
  const px=playBeat*BW-sx;if(px>=0&&px<=vw){g2.fillStyle='#e5484d';g2.beginPath();g2.moveTo(px-5,0);g2.lineTo(px+5,0);g2.lineTo(px,8);g2.fill()}
  $('sgbar').querySelector('#pn').disabled=!(sSel||selA);
}
function setView(v){if(EMBED_AUTO&&v!=='auto')return;if(v===VIEW)return;syncBuf();svTop[VIEW]=roll.scrollTop;svLeft[VIEW]=roll.scrollLeft;ZHV[VIEW]=zh;VIEW=v;{zh=ZHV[v]!=null?ZHV[v]:1;BW=BW0*zh;const _l=$('zhl');if(_l)_l.textContent=Math.round(zh*100)+'%'}selSet.clear();selNote=null;drag=null;
  $('vlw').style.display=v==='roll'?'':'none';$('sgbar').style.display=v==='song'?'flex':'none';$('abar').style.display=v==='auto'?'flex':'none';{const _pt=$('pianoTools');if(_pt)_pt.style.display=v==='roll'?'':'none'}
  {const _vs=$('vSong'),_vr=$('vRoll');if(_vs)_vs.classList.toggle('on',v==='song');if(_vr)_vr.classList.toggle('on',v==='roll')}draw();roll.scrollTop=svTop[v];roll.scrollLeft=svLeft[v]||0;draw();syncSongBar();window.__BGMQueueSharedSync?.();window.__BGMOnViewChanged?.(v)}
function showSongView(){setView('song')}
window.__BGMShowSong=showSongView; // 上部の切り替えボタンは廃止。ソング画面へ戻す処理は関数として残す
{const _vs=$('vSong'),_vr=$('vRoll');if(_vs)_vs.onclick=showSongView;if(_vr)_vr.onclick=()=>setView('roll')}
function openPattern(q){const P=S.patterns.find(p=>p.id===q.pid);if(!P)return;syncBuf();bufObj=null;EP=P;S.edit=P.id;sel=q.ti;selSet.clear();selNote=null;sSel=q;
  setView('roll');renderTracks();draw();roll.scrollLeft=0;$('st').textContent='パターン「'+P.name+'」を編集中(ソング画面に戻るとブロックに反映されます)'}
function fitSong(){let mx=0;for(const q of S.place)mx=Math.max(mx,q.s+q.l);for(const q of S.aplace)mx=Math.max(mx,q.s+q.l);if(mx>S.len)S.len=Math.min(MAXBARS*4,Math.ceil(mx/4)*4);fitLen()}
const patOf=q=>q&&S.patterns.find(p=>p.id===q.pid);
function syncSongBar(){const P=patOf(sSel),A=selA&&S.autos.find(x=>x.id===selA.aid);$('pn').value=P?P.name:A?A.name:'';$('pn').disabled=!(P||A);if(P)$('pc').value=P.color;else if(A)$('pc').value=A.color;if(typeof fillAkind==='function')fillAkind()}
cv.addEventListener('pointerdown',e=>{if(VIEW!=='song')return;
  const rc=cv.getBoundingClientRect();if(e.clientY-rc.top<RULER){seekTo((e.clientX-rc.left+roll.scrollLeft)/BW);return}
  const{x,y}=pt(e),ri=rowAt(y);if(ri<0||ri>=S.tracks.length)return;cv.setPointerCapture(e.pointerId);
  let h=null,hm=null;const hz=e.pointerType==='touch'?24:12;
  if(RANGEMODE){for(let i=S.place.length-1;i>=0;i--){const q=S.place[i];if(q.ti===ri&&Math.abs(x-(q.s+q.l)*BW)<=hz){h=q;hm='range';break}}}
  if(!h)h=sgHit(x,ri);
  if(h){const now=Date.now();if(lastTap.pl===h&&now-lastTap.t<400){lastTap={pl:null,t:0};sdrag=null;openPattern(h);return}
    lastTap={pl:h,t:now};sSel=h;selA=null;sdrag={pl:h,mode:hm||((!RANGEMODE&&h.s*BW+qpx(h)-x<=Math.min(hz,qpx(h)*.45)&&qpx(h)>=28)?'r':'move'),ox:x/BW-h.s,before:snap(),moved:false,cx:e.clientX,cy:e.clientY,lp:null}}
  else{const s=Math.max(0,Math.floor(x/BW/4)*4);if(s>=MAXBARS*4)return;pushUndo();const P=newPattern(S.tracks[ri].color);S.patterns.push(P);
    const q={id:uid(),pid:P.id,ti:ri,s,l:P.len,w:Math.min(P.len,DEFW)};S.place.push(q);sSel=q;selA=null;fitSong();dirty();lastTap={pl:q,t:Date.now()}}
  if(sdrag&&e.pointerType==='touch'){const d0=sdrag;d0.lp=setTimeout(()=>{if(sdrag===d0&&!d0.moved){sdrag=null;openBlockMenu(e.clientX,e.clientY,d0.pl)}},550)} // 長押し=メニュー
  syncSongBar();draw()});
cv.addEventListener('contextmenu',e=>{if(VIEW!=='song')return;e.preventDefault();const rc=cv.getBoundingClientRect();if(e.clientY-rc.top<RULER)return;const{x,y}=pt(e),q=sgHit(x,rowAt(y));if(q)openBlockMenu(e.clientX,e.clientY,q)});
cv.addEventListener('pointermove',e=>{if(VIEW!=='song'||!sdrag)return;const{x,y}=pt(e),q=sdrag.pl;
  if(!sdrag.moved&&Math.hypot(e.clientX-sdrag.cx,e.clientY-sdrag.cy)<8)return;clearTimeout(sdrag.lp);
  if(!sdrag.moved){sdrag.moved=true;undo.push(sdrag.before);if(undo.length>100)undo.shift();redo=[]}edgeScroll(e);
  if(sdrag.mode==='move'){q.s=Math.max(0,Math.min(MAXBARS*4-q.l,sgSnap(x/BW-sdrag.ox)));q.ti=Math.max(0,Math.min(S.tracks.length-1,rowAt(y)))}   // 配置位置だけ
  else if(sdrag.mode==='range'){q.l=Math.max(Math.max(.25,sgG()),Math.min(MAXBARS*4-q.s,sgSnap(x/BW-q.s)));NC=null}                                  // 再生範囲だけ
  else{const width=Math.max(Math.max(.5,sgG()),Math.min(Math.max(.5,S.len-q.s),sgSnap(x/BW-q.s)));q.w=width;q.l=Math.max(.25,Math.min(MAXBARS*4-q.s,width));NC=null} // 右端ドラッグでブロック幅と実際の再生範囲を同時に変更
  fitSong();draw()});
const sEnd=()=>{if(!sdrag)return;clearTimeout(sdrag.lp);const m=sdrag.moved;sdrag=null;if(m)dirty();draw()};
cv.addEventListener('pointerup',sEnd);cv.addEventListener('pointercancel',sEnd);
function delPl(){if(!sSel)return;pushUndo();const P=patOf(sSel);S.place=S.place.filter(q=>q!==sSel);sSel=null;
  if(P&&P!==EP&&!S.place.some(q=>q.pid===P.id))S.patterns=S.patterns.filter(p=>p!==P);dirty();draw();syncSongBar()}
function delPat(){const P=patOf(sSel);if(!P)return;if(!confirm('パターン「'+P.name+'」と、その配置すべてを削除しますか?'))return;pushUndo();
  S.place=S.place.filter(q=>q.pid!==P.id);S.patterns=S.patterns.filter(p=>p!==P);sSel=null;
  if(EP===P){syncBuf();bufObj=null;EP=S.patterns[0]||newPattern(S.tracks[0].color);if(!S.patterns.includes(EP))S.patterns.push(EP);S.edit=EP.id}
  dirty();draw();syncSongBar()}
function dupPl(indep){if(!sSel)return;const q0=sSel,P=patOf(q0);if(!P)return;if(q0.s+q0.l*2>MAXBARS*4){alert('最大小節数を超えるため複製できません');return}
  pushUndo();let pid=P.id;
  if(indep){const P2={id:uid(),name:P.name+' (コピー)',color:P.color,len:P.len,notes:P.notes.map(n=>({p:n.p,s:n.s,d:n.d,v:n.v,ly:n.ly,gl:n.gl,hv:n.hv})),automation:JSON.parse(JSON.stringify(P.automation||{kind:'vol',points:[]}))};S.patterns.push(P2);pid=P2.id}
  const q={id:uid(),pid,ti:q0.ti,s:q0.s+q0.l,l:q0.l,w:qw(q0)};S.place.push(q);sSel=q;selA=null;fitSong();dirty();draw();syncSongBar();
  $('st').textContent=indep?'独立したパターンとしてコピーしました':'同じパターンを参照する配置を追加しました'}
function moveTrack(i,d){const j=i+d;if(j<0||j>=S.tracks.length)return;syncBuf();bufObj=null;[S.tracks[i],S.tracks[j]]=[S.tracks[j],S.tracks[i]];
  S.place.forEach(q=>{if(q.ti===i)q.ti=j;else if(q.ti===j)q.ti=i});if(sel===i)sel=j;else if(sel===j)sel=i;renderTracks();draw();dirty()}
$('sgOpen').onclick=()=>{if(sSel)openPattern(sSel)};$('sgDup').onclick=()=>dupPl(false);$('sgCopy').onclick=()=>dupPl(true);$('sgDel').onclick=delPl;$('sgDelP').onclick=delPat;
$('pn').oninput=e=>{const P=patOf(sSel),A=!P&&selA&&S.autos.find(x=>x.id===selA.aid);if(P){P.name=e.target.value||'Pattern';dirty();draw()}else if(A){A.name=e.target.value||'Automation';dirty();draw()}};
$('pc').oninput=e=>{const P=patOf(sSel),A=!P&&selA&&S.autos.find(x=>x.id===selA.aid);if(P){P.color=e.target.value;dirty();draw()}else if(A){A.color=e.target.value;dirty();draw()}};
$('plen').onchange=e=>{const n=Math.max(1,Math.min(64,Math.round(+e.target.value)||1));if(EP&&n*4!==EP.len){pushUndo();EP.len=n*4;dirty();draw()}};
const _d2=delSel;delSel=function(){if(VIEW==='song'){delPl();return}_d2()};
const _u2=dupSel;dupSel=function(){if(VIEW==='song'){dupPl(false);return}_u2()};
$('del').onclick=delSel;$('dup').onclick=dupSel;
/* ---------- オートメーション (LMMS方式) ----------
   オートメーショントラック(S.autotr) … クリップを並べるだけの行。接続先は持たない。
   オートメーションクリップ(S.autos)  … 制御点(クリップ先頭からの相対拍) + 補間方式 + 接続先パラメータID(target)。
   配置(S.aplace)                      … クリップをソング上の時間(拍=4分音符単位)に置く。
   制御点の値 v は「接続先パラメータの範囲(min〜max)を0〜1に正規化した値」。実値への変換は autoReal() が行う。
   接続先ID: master:vol / trk:<トラックID>:vol|pan|echo|pitch / fx:<トラックID>:<エフェクトID>:on|<パラメータ名> */
const ADEF={vol:1,echo:0,pitch:0},KN={vol:'音量',pitch:'ピッチ',echo:'エコー'},KC={vol:'#2f6fed',pitch:'#2da44e',echo:'#d4a017'};
const APCOL=['#2f6fed','#e5484d','#2da44e','#d4a017','#8957e5','#0aa5a5','#e0702d','#d6409f'];
let ATOOL='add',AGRID=.25,AFOLLOW=true,AM=null,selAs=new Set(),ACBUF=null,OPENEV=null,GRID=.25,AC=null,ADC=new Map(),EA=null,EQ=null,eaId=null,eqId=null,selA=null,asel=new Set(),ad=null,adr=null,ACLIP=null,lastTapA={q:null,t:0},VB=null,PC=null,AGON=true,AUTOGEN=0,AUTOLIVE=new Set(),FXLIVE=new Set(),AVZ={lo:0,hi:1},ATSIG='';
try{const sv=localStorage.getItem('daw-grid');if(sv&&[...$('grid').options].some(o=>o.value===sv)){$('grid').value=sv;GRID=+sv}}catch(_){}
try{const sv=localStorage.getItem('daw-agrid');if(sv!=null&&isFinite(+sv)&&+sv>=0)AGRID=+sv}catch(_){}
$('grid').onchange=e=>{GRID=+e.target.value;try{localStorage.setItem('daw-grid',e.target.value)}catch(_){}draw()};
const aClamp=(v,a,b)=>v<a?a:v>b?b:v;
const fmtGain=r=>Math.round(r*100)+'% ('+(r>0?(20*Math.log10(r)).toFixed(1):'-∞')+'dB)';
const fmtPan=r=>Math.abs(r)<.005?'中央':(r<0?'L ':'R ')+Math.round(Math.abs(r)*100);
const FXNOAUTO={reverb:{time:1}}; // 再生成が重いのでリアルタイム変更しない
/* ---- パラメータ登録: 接続先IDから「現在値・最小/最大・単位・反映処理」を引く ---- */
function buildDesc(pid){const p=String(pid||'').split(':');
  if(p[0]==='master'&&p[1]==='vol')return{id:pid,label:'マスターボリューム',min:0,max:1.5,def:.8,unit:'%',man:()=>S.master==null?.8:S.master,ap:()=>master?master.gain:null,fmt:fmtGain};
  const t=S.tracks.find(x=>x.id===p[1]);if(!t)return null;const tn=t.name||'トラック';
  if(p[0]==='trk'){
    if(p[2]==='vol')return{id:pid,label:tn+' / 音量',min:0,max:1,def:.7,unit:'%',man:()=>t.vol==null?.7:t.vol,ap:()=>ctx?getCh(t).in.gain:null,fmt:fmtGain};
    if(p[2]==='pan')return{id:pid,label:tn+' / パン',min:-1,max:1,def:0,unit:'',man:()=>t.pan||0,ap:()=>ctx?getCh(t).pan.pan:null,fmt:fmtPan};
    if(p[2]==='cut'){if(t.sf)return null;return{id:pid,label:tn+' / フィルターカットオフ',min:200,max:12000,def:6000,unit:'Hz',log:true,man:()=>t.cut==null?6000:t.cut,ap:()=>ctx?getCh(t).cb.offset:null,xf:r=>1200*Math.log2(Math.max(1,r)/Math.max(1,t.cut==null?6000:t.cut)),fmt:r=>Math.round(r)+'Hz'}}
    if(p[2]==='echo')return{id:pid,label:tn+' / エコー量',min:0,max:1,def:0,unit:'%',man:()=>0,ap:()=>ctx?getCh(t).eg.gain:null,fmt:r=>Math.round(r*100)+'%',echo:t};
    if(p[2]==='pitch')return{id:pid,label:tn+' / ピッチベンド',note:'再生中リアルタイム',min:-48,max:48,def:0,unit:'半音',semi:true,k:100,man:()=>0,ap:()=>ctx?getCh(t).pb.offset:null,fmt:r=>(r>0?'+':'')+r.toFixed(2)+'半音'};
    return null}
  if(p[0]==='fx'){const e=(t.fx||[]).find(x=>x.id===p[2]);if(!e||e.type==='custom'||!FXD[e.type])return null;const fi=t.fx.indexOf(e)+1,en=fi+'.'+((FXD[e.type][0])||e.type);
    if(p[3]==='on')return{id:pid,label:tn+' / '+en+' / ON-OFF',min:0,max:1,def:1,unit:'',disc:true,man:()=>e.on===false?0:1,ap:null,fmt:r=>r>=.5?'ON':'OFF',fx:{t,e,name:'on'}};
    const df=FXD[e.type][1][p[3]];if(!df||(FXNOAUTO[e.type]&&FXNOAUTO[e.type][p[3]]))return null;
    return{id:pid,label:tn+' / '+en+' / '+(df[4]||p[3]),min:df[0],max:df[1],def:df[2],unit:'',disc:!!df[5],man:()=>e.p&&e.p[p[3]]!=null?+e.p[p[3]]:df[2],ap:null,fmt:r=>(Math.abs(r)>=100?Math.round(r):+r.toFixed(3))+'',fx:{t,e,name:p[3]}}}
  return null}
function autoDesc(pid,fresh){autoIdx();if(!fresh&&ADC.has(pid))return ADC.get(pid);const d=buildDesc(pid);if(!fresh)ADC.set(pid,d);return d}
function autoParamList(){const L=[{id:'master:vol',label:'マスターボリューム'}];
  for(const t of S.tracks){for(const k of ['vol','pan','cut','echo','pitch']){const id='trk:'+t.id+':'+k,d=autoDesc(id,true);if(d)L.push({id,label:d.label+(d.note?'('+d.note+')':'')})}
    (t.fx||[]).forEach(e=>{e.id=e.id||uid();if(e.type==='custom'||!FXD[e.type])return;for(const k of ['on',...Object.keys(FXD[e.type][1])]){const id='fx:'+t.id+':'+e.id+':'+k,d=autoDesc(id,true);if(d)L.push({id,label:d.label})}})}
  return L}
const aNorm=(d,r)=>d?(d.log?aClamp(Math.log(Math.max(r,d.min)/d.min)/Math.log(d.max/d.min),0,1):aClamp((r-d.min)/((d.max-d.min)||1),0,1)):.5;
const autoNormR=aNorm,autoOut=(d,r)=>d.xf?d.xf(r):r*(d.k||1);
function autoReal(pid,a,n){const d=autoDesc(pid);if(!d)return n;if(d.semi)return(n-.5)*2*(a.range||12);let r=d.log?d.min*Math.pow(d.max/d.min,n):d.min+n*(d.max-d.min);if(d.disc&&d.fx&&d.fx.name!=='on')r=Math.round(r);return r}
function autoNorm(pid,a,r){const d=autoDesc(pid);if(!d)return aClamp(r,0,1);if(d.semi)return aClamp(r/(2*(a.range||12))+.5,0,1);return aNorm(d,r)}
const aDef=a=>{const d=a.target?autoDesc(a.target):null;if(d)return d.semi?.5:aNorm(d,d.man());return a.kind==='vol'?1:a.kind==='pitch'?.5:0};
/* ---- 補間 (描画と再生で共通) ---- */
function lfoPeriod(a){const L=a.lfo;return L.mode==='hz'?1/(Math.max(.01,L.hz)*spb()):Math.max(.0625,L.period)}
function lfoVal(a,x){const L=a.lfo,f0=x/lfoPeriod(a)+L.phase,f=f0-Math.floor(f0);let w;
  switch(L.shape){case 'tri':w=f<.5?4*f-1:3-4*f;break;case 'square':w=f<.5?1:-1;break;case 'saw':w=2*f-1;break;default:w=Math.sin(2*Math.PI*f)}
  return aClamp(L.off+L.amp*w,0,1)}
function autoVal(a,x){if(a.type==='lfo'&&a.lfo)return lfoVal(a,x);const P=a.pts,n=P.length;if(!n)return aDef(a);if(x<=P[0].t)return P[0].v;if(x>=P[n-1].t)return P[n-1].v;
  let lo=0,hi=n-2;while(lo<hi){const m=(lo+hi+1)>>1;if(P[m].t<=x)lo=m;else hi=m-1}const i=lo,p0=P[i],p1=P[i+1],dx=p1.t-p0.t;if(dx<=1e-9)return p1.v; // 同時刻の点は後の点が優先(値が飛ぶ)
  const mode=p0.i||a.interp;if(mode==='step')return p0.v;const u=(x-p0.t)/dx;
  if(mode!=='smooth')return p0.v+(p1.v-p0.v)*u;
  const sl=j=>{const d=P[j+1].t-P[j].t;return d>1e-9?(P[j+1].v-P[j].v)/d:0};
  const tn=j=>{if(j===0)return sl(0);if(j===n-1)return sl(n-2);const A=sl(j-1),B=sl(j);return A*B<=0?0:2*A*B/(A+B)};
  const k=a.smooth==null?1:a.smooth,m0=tn(i)*k,m1=tn(i+1)*k,u2=u*u,u3=u2*u;
  return Math.max(0,Math.min(1,(2*u3-3*u2+1)*p0.v+(u3-2*u2+u)*dx*m0+(-2*u3+3*u2)*p1.v+(u3-u2)*dx*m1))}
function autoIdx(){if(AC)return AC;AC=new Map();ADC=new Map();const A=new Map(S.autos.map(a=>[a.id,a])),R=new Set(S.autotr.map(a=>a.id));
  for(const q of S.aplace){const a=A.get(q.aid);if(!a||!R.has(q.tr)||!a.target||!Array.isArray(a.pts))continue;if(!AC.has(a.target))AC.set(a.target,[]);AC.get(a.target).push({s:q.s,l:q.l,a,q})}return AC}
/* 同一パラメータに複数クリップがある場合の規則:
   1) 位置 b を含むクリップが複数 → 開始位置が最も遅いクリップが優先(同じ開始なら配置順で後のもの)
   2) どのクリップにも含まれない → 直前に終わったクリップの終端値を保持(クリップの end==='reset' なら手動値へ戻る)
   3) まだ1つも始まっていない → null(=手動値) */
function pickClip(pid,b){const L=autoIdx().get(pid);if(!L)return null;let cov=null,en=null;
  for(const e of L){const ee=e.s+e.l;if(b>=e.s&&b<ee){if(!cov||e.s>=cov.s)cov=e}else if(ee<=b){if(!en||ee>en.s+en.l||(ee===en.s+en.l&&e.s>=en.s))en=e}}
  if(cov)return{e:cov,rel:b-cov.s};if(en&&en.a.end!=='reset')return{e:en,rel:en.l};return null}
function evalPid(pid,b){const k=pickClip(pid,b);if(!k)return null;const a=k.e.a;return autoReal(pid,a,autoVal(a,Math.min(k.rel,a.len)))}
/* ---- 再生: AudioParamへ(サンプル精度) ---- */
function autoBreaks(L,b0,b1){let K=4;
  for(const e of L)if(e.a.type==='lfo'&&e.a.lfo){const pr=lfoPeriod(e.a);K=Math.max(K,Math.min(64,Math.ceil((b1-b0)/(pr/16))))}
  const B=[b0];for(let k=1;k<K;k++)B.push(b0+(b1-b0)*k/K);
  for(const e of L){const xs=[e.s,e.s+e.l,e.s+e.a.len];for(const p of e.a.pts)xs.push(e.s+p.t);
    if(e.a.type==='lfo'&&e.a.lfo&&e.a.lfo.shape==='square'){const pr=lfoPeriod(e.a),ph=e.a.lfo.phase;for(let k=Math.floor((b0-e.s)/pr*2-ph*2)-1;k<=Math.ceil((b1-e.s)/pr*2-ph*2)+1;k++)xs.push(e.s+(k/2-ph)*pr)}
    for(const x of xs)if(x>b0+1e-7&&x<b1-1e-7)B.push(x)}
  B.push(b1);B.sort((x,y)=>x-y);const o=[];for(const x of B)if(!o.length||x-o[o.length-1]>1e-7)o.push(x);return o}
function schedAuto(b0,when,sp){const idx=autoIdx(),b1=b0+SNAP,T=b=>when+(b-b0)*sp;
  for(const pid of [...AUTOLIVE])if(!idx.has(pid)){AUTOLIVE.delete(pid);const d=autoDesc(pid),p=d&&d.ap&&d.ap();if(p){p.cancelScheduledValues(when);p.setValueAtTime(autoOut(d,d.man()),when)}}
  for(const[pid,L]of idx){if(!Array.isArray(L)||!L.length)continue;const d=autoDesc(pid);if(!d||!d.ap)continue;const par=d.ap();if(!par)continue;AUTOLIVE.add(pid);
    const val=(b,left)=>{const v=evalPid(pid,left?b-1e-7:b);return autoOut(d,aClamp(v==null?d.man():v,d.min,d.max))},B=autoBreaks(L,b0,b1);
    par.setValueAtTime(val(B[0]),T(B[0]));
    for(let i=1;i<B.length;i++){par.linearRampToValueAtTime(val(B[i],true),T(B[i]));par.setValueAtTime(val(B[i]),T(B[i]))}
    if(d.echo){const k=pickClip(pid,b0),a=k&&k.e&&k.e.a;if(a)getCh(d.echo).ec.h({mix:1,time:aClamp(a.tm??.25,.02,1),fb:aClamp(a.fb??.25,0,.85)})}}}
/* ---- 再生: エフェクトのパラメータ(コントロールレート) ---- */
function applyFxAuto(b){const idx=autoIdx(),by=new Map();
  for(const pid of idx.keys()){if(typeof pid!=='string'||pid[0]!=='f')continue;const d=autoDesc(pid);if(!d||!d.fx)continue;let g=by.get(d.fx.e);if(!g)by.set(d.fx.e,g={o:{},on:null});const v=evalPid(pid,b);
    if(d.fx.name==='on')g.on=v==null?d.fx.e.on!==false:v>=.5;else if(v!=null)g.o[d.fx.name]=v}
  for(const[e,g]of by){FXLIVE.add(e);const n=fxNode(e);n.h(Object.assign(defP(e.type),e.p,g.o));if(g.on!=null)n.bp(!g.on)}
  for(const e of [...FXLIVE])if(!by.has(e)){FXLIVE.delete(e);const n=fxNode(e);n.h(Object.assign(defP(e.type),e.p));n.bp(e.on===false)}}
function schedFxAuto(b0,when,sp){const idx=autoIdx();if(!FXLIVE.size&&![...idx.keys()].some(k=>k[0]==='f'))return;const g=AUTOGEN,c=ctx;
  for(let k=0;k<4;k++){const b=b0+k*SNAP/4,dl=Math.max(0,(when+(b-b0)*sp-ctx.currentTime)*1000);setTimeout(()=>{if(g===AUTOGEN&&playing&&c===ctx)try{applyFxAuto(b)}catch(err){console.warn(err)}},dl)}}
/* 停止・シーク時: 自動制御していた値を手動値へ戻す */
/* 再生中にオートメーションを編集したとき、先読み済みの予約を破棄して今の曲線で予約し直す(約40ms以内に反映) */
let RSYT=null;
function autoResync(){if(!playing||!ctx||nextBeat>1e8)return;const sp=spb(),now=ctx.currentTime,W=[];
  for(let w=1;w<=12;w++){const b=nextBeat-w*SNAP,t=nextTime-w*SNAP*sp;if(b<-1e-9||t<now-SNAP*sp)break;W.unshift([b,t])}
  if(!W.length)return;const from=W[0][1];
  for(const pid of AUTOLIVE){const d=autoDesc(pid),p=d&&d.ap&&d.ap();if(p)p.cancelScheduledValues(Math.max(now,from))}
  for(const[b,t]of W){try{schedAuto(b,t,sp)}catch(e){console.warn(e)}}}
function autoResyncSoon(){if(!playing||RSYT)return;RSYT=setTimeout(()=>{RSYT=null;try{autoResync()}catch(e){console.warn(e)}},40)}
function resetAuto(){AUTOGEN++;if(!ctx)return;
  for(const pid of AUTOLIVE){const d=autoDesc(pid),p=d&&d.ap&&d.ap();if(p){p.cancelScheduledValues(0);p.value=autoOut(d,d.man())}}AUTOLIVE.clear();
  for(const t of S.tracks){const c=CH.get(t);if(c&&c.vg){c.vg.gain.cancelScheduledValues(0);c.vg.gain.value=1;c.eg.gain.cancelScheduledValues(0);c.eg.gain.value=0}}
  if(FXLIVE.size){try{applyFxAuto(-1e9)}catch(_){}}}
/* パターン内ピッチオートメーション(従来機能)はノート発音時に曲線を焼き込む。トラック単位のピッチオートメーションはチャンネルのピッチバス(c.pb)でリアルタイムに適用 */
function pitchCurve(t,beat,db){const sp=spb(),n=Math.min(48,Math.max(2,Math.ceil((db+.5)/.125))),pts=[];let any=false;
  for(let i=0;i<=n;i++){const off=Math.min(db+.5,i*.125),c=patAutoPitch(PA.p,PA.b+off);pts.push([off*sp,c]);if(Math.abs(c)>.01)any=true}return any?pts:null}
function applyDet(par,when,pc){par.setValueAtTime(pc[0][1],when);for(let i=1;i<pc.length;i++)par.linearRampToValueAtTime(pc[i][1],when+pc[i][0])}
const colorFor=pid=>{const m=/:(vol|pitch|echo)$/.exec(pid||'');if(m&&pid[0]==='t')return KC[m[1]];let h=0;for(const ch of String(pid||''))h=(h*31+ch.charCodeAt(0))|0;return APCOL[Math.abs(h)%APCOL.length]};
function fixAuto(){S.autos=Array.isArray(S.autos)?S.autos:[];S.autotr=Array.isArray(S.autotr)?S.autotr:[];S.aplace=Array.isArray(S.aplace)?S.aplace:[];
  S.master=S.master==null||!isFinite(+S.master)?.8:aClamp(+S.master,0,1.5);S.mcmp=S.mcmp==='old'?'old':'nat';
  for(const t of S.tracks){t.id=t.id||uid();t.fx=Array.isArray(t.fx)?t.fx:[];for(const e of t.fx)e.id=e.id||uid()}
  S.autotr=S.autotr.filter(r=>{r.id=r.id||uid();return !r.tid||S.tracks.some(t=>t.id===r.tid)});
  const rid=new Set(S.autotr.map(r=>r.id)),aid0=new Set(S.autos.map(a=>a.id));S.aplace=S.aplace.filter(q=>rid.has(q.tr)&&aid0.has(q.aid)&&q.l>0&&q.s>=0);
  for(const a of S.autos){a.id=a.id||uid();if(!(a.kind in ADEF))a.kind='vol';
    a.interp=['step','linear','smooth'].includes(a.interp)?a.interp:(a.mode==='curve'?'smooth':'linear');a.mode=a.interp==='smooth'?'curve':'line';
    a.end=a.end==='hold'?'hold':'reset';a.smooth=aClamp(a.smooth==null?1:+a.smooth,0,1);a.range=aClamp(+a.range||12,1,48);
    a.len=Math.max(1,+a.len||16);a.tm=aClamp(+a.tm||.3,.02,1);a.fb=aClamp(a.fb==null?.35:+a.fb,0,.85);
    a.pts=(Array.isArray(a.pts)?a.pts:[]).map(p=>{const o={t:aClamp(+p.t||0,0,a.len),v:aClamp(+p.v,0,1)};if(p.i==='step'||p.i==='linear'||p.i==='smooth')o.i=p.i;return o}).filter(p=>isFinite(p.v)).sort((x,y)=>x.t-y.t);
    if(a.type==='lfo')fixLfo(a);else delete a.type;
    if(typeof a.target!=='string'||!a.target){ // 旧形式(トラックに紐づいた kind) → 接続先IDへ移行
      const q=S.aplace.find(o=>o.aid===a.id),r=q&&S.autotr.find(x=>x.id===q.tr),t=r&&r.tid&&S.tracks.find(x=>x.id===r.tid);
      if(t){a.target='trk:'+t.id+':'+a.kind;if(a.kind==='vol'){const V=t.vol==null?.7:t.vol;for(const p of a.pts)p.v=aClamp(p.v*V,0,1)}} // 旧: トラック音量×倍率 → 新: 絶対音量(同じ音量になるよう換算)
      else a.target=''}
    a.color=a.color||colorFor(a.target);a.name=a.name||(KN[a.kind]||'Automation')}
  S.autotr.forEach(r=>{delete r.tid});
  const keep=new Set(S.aplace.map(q=>q.aid));S.autos=S.autos.filter(a=>keep.has(a.id)||a.id===eaId);
  const _oEA=EA,_ai=_oEA?[...asel].map(p=>_oEA.pts.indexOf(p)).filter(i=>i>=0):[],_sq=new Set(selA?[...selAs].map(q=>q.id):[]),_sp=selA&&selA.id;
  EA=S.autos.find(a=>a.id===eaId)||null;EQ=S.aplace.find(q=>q.id===eqId)||null;asel=new Set();if(EA)for(const i of _ai)if(EA.pts[i])asel.add(EA.pts[i]);
  selAs=new Set(S.aplace.filter(q=>_sq.has(q.id)));selA=_sp?(S.aplace.find(q=>q.id===_sp)||null):null;
  if(EMBED_AUTO&&!EQ){EA=null;eaId=null;eqId=null}
  AC=null;ADC=new Map();NC=null;fixCfx()}
function fixLfo(a){const L=a.lfo=a.lfo||{};L.shape=['sine','tri','square','saw'].includes(L.shape)?L.shape:'sine';L.mode=L.mode==='hz'?'hz':'beat';L.period=aClamp(+L.period||4,.0625,64);L.hz=aClamp(+L.hz||1,.05,20);L.amp=aClamp(L.amp==null?.25:+L.amp,0,.5);L.off=aClamp(L.off==null?.5:+L.off,0,1);L.phase=aClamp(+L.phase||0,0,1)}
const newLfo=target=>{const a=newAuto(target);a.type='lfo';a.interp='linear';a.pts=[];a.lfo={shape:'sine',mode:'beat',period:4,hz:1,amp:.25,off:a.pts.length?.5:aDefN(target),phase:0};fixLfo(a);a.name=a.name+' LFO';return a};
const aDefN=t=>{const d=autoDesc(t,true);return d?(d.semi?.5:aNorm(d,d.man())):.5};
const newAuto=target=>{const d=autoDesc(target,true),n0=d?(d.semi?.5:aNorm(d,d.man())):.5;
  return{id:uid(),name:d?d.label:'Automation',color:colorFor(target),kind:/:pitch$/.test(target)?'pitch':/:echo$/.test(target)?'echo':'vol',target,interp:d&&d.disc?'step':'linear',mode:'line',end:'hold',smooth:1,range:12,len:16,tm:.3,fb:.35,pts:[{t:0,v:n0},{t:16,v:n0}]}};
/* つまみの右クリック等から: 接続先を指定してクリップを作る(空いているオートメーショントラックへ。無ければ追加) */
function autoCreateFor(pid,s,type){const d=autoDesc(pid,true);if(!d)return null;pushUndo();const a=type==='lfo'?newLfo(pid):newAuto(pid);S.autos.push(a);s=s==null?Math.floor(playBeat/4)*4:s;
  let row=S.autotr.find(r=>!S.aplace.some(o=>o.tr===r.id&&o.s<s+a.len&&s<o.s+o.l));if(!row){row={id:uid(),name:'Auto '+(S.autotr.length+1)};S.autotr.push(row)}
  const q={id:uid(),aid:a.id,tr:row.id,s,l:a.len};S.aplace.push(q);selOne(q);fitSong();dirty();return q}
function autoMenu(ev,pid){const d=autoDesc(pid,true);if(!d)return;ev.preventDefault();ev.stopPropagation();ctxClose();
  const ex=autoIdx().get(pid),items=[];if(ex&&ex.length)items.push(['open','既存のオートメーションクリップを編集(重複を作らない)']);
  items.push(['new',ex&&ex.length?'別のオートメーションクリップを追加作成':'オートメーションクリップを作成'],['lfo','LFOクリップを作成']);
  const el=document.createElement('div');el.className='ddp ctxm';el.innerHTML='<div class="ddl">'+items.map((it,i)=>'<div class="ddi" data-i="'+i+'"><span class="dt">'+it[1]+'</span></div>').join('')+'</div>';document.body.appendChild(el);
  el.style.left=Math.min(ev.clientX,innerWidth-el.offsetWidth-8)+'px';el.style.top=Math.min(ev.clientY,innerHeight-el.offsetHeight-8)+'px';ctxM={el,act:0,q:null};requestAnimationFrame(()=>el.classList.add('open'));
  el.addEventListener('click',e=>{const r=e.target.closest('.ddi');if(!r)return;ctxClose();const k=items[+r.dataset.i][0];
    if(k==='open'){openAuto(ex[ex.length-1].q)}else{const q=autoCreateFor(pid,null,k==='lfo'?'lfo':'curve');if(q){sSel=null;openAuto(q);$('st').textContent=(k==='lfo'?'LFO':'オートメーション')+'クリップを作成しました。'+d.label+' に接続されています'}}})}
function markAuto(el,pid){if(!el)return;el.dataset.apid=pid;el.addEventListener('contextmenu',e=>autoMenu(e,pid))}
function refreshAutoMarks(){const idx=autoIdx();document.querySelectorAll('[data-apid]').forEach(el=>{const on=idx.has(el.dataset.apid);el.classList.toggle('autoed',on);el.title=on?'オートメーション接続中(再生中は曲の値が優先されます)  右クリックで編集':'右クリックでオートメーションを作成'})}
/* ---- ソング上のオートメーション行/クリップ ---- */

const selOne=q=>{selA=q;selAs=q?new Set([q]):new Set()};
const rowIdx=q=>S.autotr.findIndex(r=>r.id===q.tr);
function openAuto(q){const a=S.autos.find(x=>x.id===q.aid);if(!a)return;if(window.__BGMAutoWindowed&&!EMBED_AUTO){ // 独立ウィンドウ: 親は選択を保持し、編集は専用iframeが担当する
    sSel=null;selOne(q);if(a.target&&!autoDesc(a.target))$('st').textContent='⚠ このクリップの接続先が見つかりません(トラック/エフェクトが削除された可能性)。接続先を選び直してください';
    syncSongBar();draw();window.__BGMOnViewChanged?.('auto');return}
  EA=a;EQ=q;eaId=a.id;eqId=q.id;asel=new Set();AVZ={lo:0,hi:1};svTop.auto=0;if(a.target&&!autoDesc(a.target))$('st').textContent='⚠ このクリップの接続先が見つかりません(トラック/エフェクトが削除された可能性)。接続先を選び直してください';
  if(VIEW==='auto'){roll.scrollLeft=0;draw()}else{setView('auto');roll.scrollLeft=0;draw()}}
function drawAutoBlocks(g2,C,sx,vw){const P0=S.tracks.length;
  for(const q of S.aplace){const a=S.autos.find(x=>x.id===q.aid),ri=rowIdx(q);if(!a||ri<0)continue;const x=q.s*BW,w=Math.max(3,q.l*BW),y=rowTop(P0+ri)+3,h=rowH(P0+ri)-6;if(x>sx+vw||x+w<sx)continue;
    const ok=!a.target||!!autoDesc(a.target),sl=selAs.has(q);g2.globalAlpha=.9;g2.fillStyle='#262b30';g2.fillRect(x,y,w,h);g2.globalAlpha=sl?.4:.28;g2.fillStyle=a.color;g2.fillRect(x,y,w,h);g2.globalAlpha=1;
    g2.save();g2.beginPath();g2.rect(x,y,w,h);g2.clip();g2.strokeStyle=a.color;g2.lineWidth=1.5;g2.beginPath();let f=true;const x0=Math.max(x,sx),x1=Math.min(x+w,sx+vw);
    for(let px=x0;px<=x1+2;px+=2){const v=autoVal(a,Math.min(a.len,(px-x)/BW)),yy=y+h-2-v*(h-4);if(f){g2.moveTo(px,yy);f=false}else g2.lineTo(px,yy)}g2.stroke();
    if(q.l>a.len+1e-9){g2.fillStyle='rgba(0,0,0,.18)';g2.fillRect(x+a.len*BW,y,w-a.len*BW,h)}
    g2.fillStyle='#fff';g2.font='bold 10px system-ui';g2.shadowColor='rgba(0,0,0,.7)';g2.shadowBlur=2;g2.fillText(fitText(g2,(ok?'':'⚠ ')+(a.type==='lfo'?'∿ ':'')+a.name,Math.max(8,w-6)),Math.max(x,sx)+4,y+10);
    if(w>96||sl){g2.font='9px system-ui';g2.fillStyle='rgba(255,255,255,.8)';g2.fillText(fmtBarPos(q.s)+' → '+fmtBarPos(q.s+q.l),Math.max(x,sx)+4,y+h-4)}g2.restore();
    g2.lineWidth=sl?2:1;g2.strokeStyle=!ok?'#e5484d':sl?'#f0f3f5':'rgba(0,0,0,.7)';if(!ok)g2.setLineDash([4,3]);g2.strokeRect(x+.5,y+.5,w-1,h-1);g2.setLineDash([]);g2.lineWidth=1;
    if(sl){g2.fillStyle='rgba(255,255,255,.85)';g2.fillRect(x+w-6,y+4,2,h-8)}}}
cv.addEventListener('pointerdown',e=>{if(VIEW!=='song')return;const rc=cv.getBoundingClientRect();if(e.clientY-rc.top<RULER)return;
  const{x,y}=pt(e),ri=rowAt(y)-S.tracks.length;if(ri<0||ri>=S.autotr.length)return;cv.setPointerCapture(e.pointerId);const row=S.autotr[ri];let h=null;
  for(let i=S.aplace.length-1;i>=0;i--){const q=S.aplace[i];if(q.tr===row.id&&x>=q.s*BW&&x<=(q.s+q.l)*BW){h=q;break}}
  if(h){const now=Date.now(),mod=e.shiftKey||e.ctrlKey||e.metaKey;
    if(!mod&&lastTapA.q===h&&now-lastTapA.t<400){lastTapA={q:null,t:0};ad=null;OPENEV=e;openAuto(h);return}
    lastTapA={q:h,t:now};sSel=null;
    if(mod){if(selAs.has(h)){selAs.delete(h);if(selA===h)selA=[...selAs][0]||null}else{selAs.add(h);selA=h}ad=null}
    else{if(!selAs.has(h))selOne(h);selA=h;ad={q:h,mode:(h.s*BW+h.l*BW-x<10&&h.l*BW>24)?'r':'move',ox:x/BW-h.s,ri0:ri,before:snap(),moved:false,g:[...selAs].map(o=>({q:o,s:o.s,ri:rowIdx(o)}))}}}
  else{fillAkind();const tg=$('akind').value;if(!tg||!autoDesc(tg)){$('st').textContent='接続先パラメータを選んでからクリップを追加してください';return}pushUndo();const s=Math.max(0,Math.floor(x/BW/4)*4);if(s>=MAXBARS*4)return;
    const a=$('aktype').value==='lfo'?newLfo(tg):newAuto(tg),q={id:uid(),aid:a.id,tr:row.id,s,l:a.len};S.autos.push(a);S.aplace.push(q);selOne(q);sSel=null;fitSong();dirty();lastTapA={q,t:Date.now()}}
  syncSongBar();draw()});
cv.addEventListener('pointermove',e=>{if(VIEW!=='song'||!ad)return;const{x,y}=pt(e),q=ad.q;
  if(!ad.moved){ad.moved=true;undo.push(ad.before);if(undo.length>100)undo.shift();redo=[]}edgeScroll(e);
  if(ad.mode==='move'){const g0=ad.g.find(o=>o.q===q);let ds=sgSnap(x/BW-ad.ox)-g0.s;
    ds=Math.max(ds,-Math.min(...ad.g.map(o=>o.s)));ds=Math.min(ds,Math.min(...ad.g.map(o=>MAXBARS*4-o.q.l-o.s)));
    let dr=rowAt(y)-S.tracks.length-ad.ri0;dr=Math.max(dr,-Math.min(...ad.g.map(o=>o.ri)));dr=Math.min(dr,Math.min(...ad.g.map(o=>S.autotr.length-1-o.ri)));
    for(const o of ad.g){o.q.s=o.s+ds;o.q.tr=S.autotr[o.ri+dr].id}}
  else q.l=Math.max(Math.max(.25,sgG()),Math.min(MAXBARS*4-q.s,sgSnap(x/BW-q.s)));
  dirty();fitSong();draw()});
const adEnd=()=>{if(!ad)return;const m=ad.moved;ad=null;if(m)dirty();draw()};cv.addEventListener('pointerup',adEnd);cv.addEventListener('pointercancel',adEnd);
cv.addEventListener('contextmenu',e=>{if(VIEW!=='song')return;const rc=cv.getBoundingClientRect();if(e.clientY-rc.top<RULER)return;const{x,y}=pt(e),ri=rowAt(y)-S.tracks.length;if(ri<0||ri>=S.autotr.length)return;e.preventDefault();
  for(let i=S.aplace.length-1;i>=0;i--){const q=S.aplace[i];if(q.tr===S.autotr[ri].id&&x>=q.s*BW&&x<=(q.s+q.l)*BW){if(!selAs.has(q))selOne(q);selA=q;sSel=null;syncSongBar();draw();return}}});
const selQ=()=>S.aplace.filter(q=>selAs.has(q));
function delAblk(){const L=selQ();if(!L.length)return;pushUndo();const aids=new Set(L.map(q=>q.aid));S.aplace=S.aplace.filter(q=>!selAs.has(q));if(EQ&&L.includes(EQ)){EQ=null;eqId=null}selOne(null);
  S.autos=S.autos.filter(a=>!aids.has(a.id)||a===EA||S.aplace.some(q=>q.aid===a.id));dirty();syncSongBar();draw()}
function dupAblk(indep){const L=selQ();if(!L.length)return;const s0=Math.min(...L.map(q=>q.s)),e0=Math.max(...L.map(q=>q.s+q.l)),span=e0-s0;if(e0+span>MAXBARS*4){alert('最大小節数を超えるため複製できません');return}
  pushUndo();const nn=[];for(const q0 of L){const a=S.autos.find(x=>x.id===q0.aid);if(!a)continue;let aid=a.id;if(indep){const b=JSON.parse(JSON.stringify(a));b.id=uid();b.name=a.name+' (コピー)';S.autos.push(b);aid=b.id}
    const q={id:uid(),aid,tr:q0.tr,s:q0.s+span,l:q0.l};S.aplace.push(q);nn.push(q)}selAs=new Set(nn);selA=nn[0]||null;fitSong();dirty();draw()}
/* クリップのコピー/切り取り/貼り付け(貼り付けは独立コピー。既存クリップと重なる場合は空いている行へ置き、上書きしない) */
function aClipCopy(cut){const L=selQ();if(!L.length)return;const s0=Math.min(...L.map(q=>q.s));
  ACBUF={items:L.map(q=>({a:JSON.parse(JSON.stringify(S.autos.find(x=>x.id===q.aid))),ds:q.s-s0,l:q.l,ri:rowIdx(q)}))};$('st').textContent=L.length+'個のクリップを'+(cut?'切り取り':'コピー')+'しました';if(cut)delAblk()}
function aClipPaste(){if(!ACBUF||!ACBUF.items.length)return;pushUndo();const s0=Math.max(0,Math.round(playBeat*4)/4),nn=[];
  for(const it of ACBUF.items){const a=JSON.parse(JSON.stringify(it.a));a.id=uid();S.autos.push(a);const s=s0+it.ds;if(s+it.l>MAXBARS*4)continue;
    const free=r=>!S.aplace.some(o=>o.tr===r.id&&o.s<s+it.l&&s<o.s+o.l);let row=S.autotr[Math.min(it.ri,S.autotr.length-1)];if(!row||!free(row))row=S.autotr.find(free);if(!row){row={id:uid(),name:'Auto '+(S.autotr.length+1)};S.autotr.push(row)}
    const q={id:uid(),aid:a.id,tr:row.id,s,l:it.l};S.aplace.push(q);nn.push(q)}
  selAs=new Set(nn);selA=nn[0]||null;fitSong();dirty();syncSongBar();draw();$('st').textContent=nn.length+'個のクリップを貼り付けました'}
$('sgOpen').onclick=()=>{if(selA)openAuto(selA);else if(sSel)openPattern(sSel)};
$('sgDup').onclick=()=>selA?dupAblk(false):dupPl(false);$('sgCopy').onclick=()=>selA?dupAblk(true):dupPl(true);$('sgDel').onclick=()=>selA?delAblk():delPl();
$('sgAT').onclick=()=>{pushUndo();S.autotr.push({id:uid(),name:'Auto '+(S.autotr.length+1)});dirty();fitSong();draw();$('st').textContent='オートメーショントラックを追加しました。接続先を選び、トラックの空き部分をクリックしてクリップを置きます'};
$('sgDelAT').onclick=()=>{if(!selA){alert('削除するオートメーショントラックのクリップを選択してください');return}if(!confirm('このオートメーショントラックと、その上のクリップをすべて削除しますか?'))return;
  pushUndo();const id=selA.tr;S.autotr=S.autotr.filter(r=>r.id!==id);S.aplace=S.aplace.filter(q=>q.tr!==id);selOne(null);fixAuto();dirty();draw()};
function fillAkind(){const L=autoParamList(),sig=L.map(o=>o.id+o.label).join('|'),el=$('akind');if(sig===el.dataset.sig)return;const cur=el.value;el.dataset.sig=sig;el.innerHTML=L.map(o=>'<option value="'+o.id+'">'+o.label.replace(/&/g,'&amp;').replace(/</g,'&lt;')+'</option>').join('');
  el.value=L.some(o=>o.id===cur)?cur:(S.tracks[sel]?'trk:'+S.tracks[sel].id+':vol':'master:vol')}
/* ---- オートメーションエディター ---- */
const PY0=RULER+12,ph=()=>Math.max(20,roll.clientHeight-PY0-14),clampV=v=>Math.max(0,Math.min(1,v)),sortPts=()=>EA.pts.sort((a,b)=>a.t-b.t);
const yOfV=v=>PY0+(1-(v-AVZ.lo)/(AVZ.hi-AVZ.lo))*ph(),vOfY=y=>AVZ.lo+(1-(y-PY0)/ph())*(AVZ.hi-AVZ.lo);
const agrid=()=>AGON&&AGRID>0?AGRID:0;
const snapT=t=>{const g=agrid();t=g?Math.round(t/g)*g:Math.round(t*1000)/1000;return Math.max(0,Math.min(EA.len,t))};
function aLbl(a,v){const d=a.target?autoDesc(a.target):null;if(!d)return Math.round(v*100)+'%';return d.fmt(autoReal(a.target,a,v))}
const fmtBarPos=b=>(Math.floor(b/4+1e-9)+1)+':'+(Math.floor((b%4+4)%4+1e-9)+1);
const fmtT=b=>{const bar=Math.floor(b/4+1e-9),bt=Math.floor((b-bar*4)+1e-9),tk=Math.round((b-bar*4-bt)*480);return (bar+1)+'小節 '+(bt+1)+'拍 +'+tk+'tick'};
const TOOLN={sel:'選択ツール: ドラッグで範囲選択 / 点をドラッグで移動',add:'制御点追加ツール: クリックで追加 / ドラッグで移動',del:'制御点削除ツール: 点をクリック、または横切って削除',line:'直線描画ツール: 始点から終点へドラッグすると間に制御点を生成',free:'自由描画ツール: ドラッグした軌跡を間引いて制御点に変換'};
function boxA(){const d=adr,xa=Math.min(d.x0,d.x1),xb=Math.max(d.x0,d.x1),ya=Math.min(d.y0,d.y1),yb=Math.max(d.y0,d.y1);asel=new Set(d.base);
  for(const p of EA.pts){const x=p.t*BW,y=yOfV(p.v);if(x>=xa&&x<=xb&&y>=ya&&y<=yb)asel.add(p)}}
/* 直線/自由描画: 範囲内の既存点を置き換える */
function aReplaceRange(n){if(!n.length)return;const t0=n[0].t,t1=n[n.length-1].t;EA.pts=EA.pts.filter(p=>p.t<t0-1e-9||p.t>t1+1e-9).concat(n.map(p=>({t:p.t,v:clampV(p.v)})));sortPts();asel=new Set(EA.pts.filter(p=>p.t>=t0-1e-9&&p.t<=t1+1e-9));dirty()}
function aLinePts(t0,v0,t1,v1){if(t1<t0){[t0,t1]=[t1,t0];[v0,v1]=[v1,v0]}if(t1-t0<1e-6)return[{t:t0,v:v1}];let st=agrid()||.25;if((t1-t0)/st>128)st=(t1-t0)/128;const o=[];
  for(let t=t0;t<t1-st*.01;t+=st)o.push({t:Math.round(t*1e5)/1e5,v:v0+(v1-v0)*(t-t0)/(t1-t0)});o.push({t:t1,v:v1});return o}
function rdp(P,eps){if(P.length<3)return P;const keep=new Uint8Array(P.length);keep[0]=keep[P.length-1]=1;const st=[[0,P.length-1]];
  while(st.length){const[a,b]=st.pop();let m=-1,id=-1;const ax=P[a].x,ay=P[a].y,bx=P[b].x,by=P[b].y,dx=bx-ax,dy=by-ay,L=Math.hypot(dx,dy)||1e-9;
    for(let i=a+1;i<b;i++){const d=Math.abs(dy*(P[i].x-ax)-dx*(P[i].y-ay))/L;if(d>m){m=d;id=i}}
    if(m>eps){keep[id]=1;st.push([a,id],[id,b])}}
  return P.filter((_,i)=>keep[i])}
function aFreePts(raw){const g=agrid(),M=new Map();for(const r of raw){const t=g?snapT(r.x/BW):Math.max(0,Math.min(EA.len,Math.round(r.x/BW*1000)/1000));M.set(t,clampV(vOfY(r.y)))}
  let P=[...M.entries()].sort((a,b)=>a[0]-b[0]).map(([t,v])=>({t,v,x:t*BW,y:v*ph()}));P=rdp(P,1.5);return P.map(p=>({t:p.t,v:p.v}))}
/* ---- LMMS 1.2.2 オートメーションエディターの配色(参考スクリーンショットから採取) ---- */
const APAL={bg:'#222423',bgOut:'#151714',ruler:'#262b2f',rulerSel:'#3b424a',rulerTxt:'#d1d8e4',rulerTick:'#8e99ab',line:'#14171a',
  fill:'rgba(76,43,175,.6)',edge:'#8f74f2',bar:'rgba(190,182,240,.8)',beat:'rgba(106,84,206,.85)',sub:'rgba(125,128,150,.3)',hline:'rgba(205,205,225,.17)',
  pt:'#6a4bd4',ptLine:'#ece8ff',ptSelFill:'#ffffff',ptSelLine:'#6a4bd4',head:'#dcd6ff',txt:'#d1d8e4',mut:'#8e99ab'};
/* 曲線(と塗りつぶし)を描くための時刻列(拍)。1pxごと + 制御点の左右極限(ステップの段差を垂直に描くため)。描画と再生は同じ autoVal を使う */
function autoCurveTimes(a,sx,vw){
  const P=a.pts,lfo=a.type==='lfo',end=Math.min(a.len,(sx+vw)/BW);let st=Math.max(0,sx/BW);
  if(!lfo){if(!P.length)return[];st=Math.max(st,P[0].t)}
  if(end<st-1e-9)return[];
  const T=[st];for(let px=Math.floor(st*BW-sx)+1;;px++){const t=(px+sx)/BW;if(t>=end)break;if(t>st)T.push(t)}
  if(end>st+1e-9)T.push(end);
  if(!lfo)for(const p of P)if(p.t>st+1e-7&&p.t<end-1e-7)T.push(p.t-1e-6,p.t);
  T.sort((x,y)=>x-y);return T}
/* 描画は requestAnimationFrame で1フレームに1回へまとめる(ドラッグ中の過剰な再描画とちらつきを防止) */
let __aQ=0;
function drawAuto(){if(!EMBED_AUTO){drawAutoNow();return}if(__aQ)return;__aQ=requestAnimationFrame(()=>{__aQ=0;if(VIEW==='auto'&&EA)drawAutoNow()})}
function drawAutoNow(){const a=EA;if(!a)return;const r=devicePixelRatio||1,vw=Math.max(1,roll.clientWidth),vh=Math.max(1,roll.clientHeight),W=S.len*BW,sx=roll.scrollLeft,d=a.target?autoDesc(a.target):null,lfo=a.type==='lfo',K=APAL,G=agrid(),P=a.pts,X=t=>t*BW-sx;
  sz.style.width=W+'px';sz.style.height=vh+'px';const cw=Math.round(vw*r),chh=Math.round(vh*r);if(cv.width!==cw||cv.height!==chh){cv.width=cw;cv.height=chh;cv.style.width=vw+'px';cv.style.height=vh+'px'}
  g2.setTransform(r,0,0,r,0,0);g2.globalAlpha=1;g2.lineWidth=1;g2.setLineDash([]);g2.lineJoin='round';
  g2.fillStyle=K.bg;g2.fillRect(0,0,vw,vh);
  const LX=a.len*BW-sx;if(LX<vw){g2.fillStyle=K.bgOut;g2.fillRect(Math.max(0,LX),RULER,vw,vh-RULER)}
  g2.save();g2.beginPath();g2.rect(0,RULER,vw,vh-RULER);g2.clip();
  /* 曲線の下側を塗りつぶす(実際のオートメーション値 autoVal から生成。ステップ/線形/Hermite/LFOすべて共通) */
  const T=autoCurveTimes(a,sx,vw),ys=T.map(t=>yOfV(autoVal(a,t)));
  if(T.length){g2.beginPath();g2.moveTo(X(T[0]),vh);for(let i=0;i<T.length;i++)g2.lineTo(X(T[i]),ys[i]);g2.lineTo(X(T[T.length-1]),vh);g2.closePath();g2.fillStyle=K.fill;g2.fill()}
  /* 縦グリッド: 量子化(灰) < 拍(紫) < 小節(明るい紫) */
  const b0=Math.max(0,Math.floor(sx/BW)),b1=Math.min(S.len,Math.ceil((sx+vw)/BW));
  if(G>0&&G<1-1e-9&&G*BW>=6){g2.strokeStyle=K.sub;g2.beginPath();for(let k=Math.floor(sx/BW/G);k<=Math.ceil((sx+vw)/BW/G);k++){const bt=k*G;if(bt<0||Math.abs(bt-Math.round(bt))<1e-6)continue;const x=Math.round(X(bt))+.5;g2.moveTo(x,RULER);g2.lineTo(x,vh)}g2.stroke()}
  g2.strokeStyle=K.beat;g2.beginPath();for(let b=b0;b<=b1;b++){if(b%4===0)continue;const x=Math.round(X(b))+.5;g2.moveTo(x,RULER);g2.lineTo(x,vh)}g2.stroke();
  g2.strokeStyle=K.bar;g2.beginPath();for(let b=b0;b<=b1;b++){if(b%4!==0)continue;const x=Math.round(X(b))+.5;g2.moveTo(x,RULER);g2.lineTo(x,vh)}g2.stroke();
  /* 横グリッド(点線)と値の目盛り */
  g2.font='10px system-ui';
  for(let q=0;q<=4;q++){const v=AVZ.lo+(AVZ.hi-AVZ.lo)*q/4,y=Math.round(yOfV(v))+.5,mid=d&&d.semi&&Math.abs(v-.5)<1e-6;g2.strokeStyle=mid?K.bar:K.hline;g2.setLineDash(mid?[]:[2,3]);g2.beginPath();g2.moveTo(0,y);g2.lineTo(vw,y);g2.stroke();g2.setLineDash([]);g2.fillStyle=K.txt;g2.fillText(aLbl(a,v),4,y-3)}
  if(d&&!d.semi&&!d.xf){const y=yOfV(aNorm(d,d.man()));if(y>=RULER&&y<=vh){g2.strokeStyle=K.mut;g2.globalAlpha=.7;g2.setLineDash([2,4]);g2.beginPath();g2.moveTo(0,y+.5);g2.lineTo(vw,y+.5);g2.stroke();g2.setLineDash([]);g2.globalAlpha=1;g2.fillStyle=K.mut;g2.fillText('手動値',vw-44,y-2)}}
  /* 曲線 */
  if(T.length){g2.beginPath();g2.moveTo(X(T[0]),ys[0]);for(let i=1;i<T.length;i++)g2.lineTo(X(T[i]),ys[i]);g2.strokeStyle=K.edge;g2.lineWidth=1.6;g2.stroke();g2.lineWidth=1}
  /* 制御点(LMMS: 紫の塗り+明るい縁 / 選択中は白) */
  if(!lfo){const hv=AM&&!adr?aNear(AM.x,AM.y,sx):null;
    for(const p of P){const x=X(p.t),y=yOfV(p.v);if(x<-10||x>vw+10)continue;const sl=asel.has(p);
      g2.beginPath();g2.arc(x,y,sl?6:5,0,7);g2.fillStyle=sl?K.ptSelFill:K.pt;g2.fill();g2.strokeStyle=sl?K.ptSelLine:K.ptLine;g2.lineWidth=sl?2.5:1.5;g2.stroke();g2.lineWidth=1;
      if(p===hv&&!sl){g2.beginPath();g2.arc(x,y,8,0,7);g2.strokeStyle=K.ptLine;g2.globalAlpha=.5;g2.stroke();g2.globalAlpha=1}
      if(p.i){g2.fillStyle=K.ptLine;g2.fillRect(x-2,y+9,4,3)}}}
  if(asel.size===1){const p=[...asel][0];g2.fillStyle=K.txt;g2.font='bold 11px system-ui';g2.fillText((EQ?fmtT(EQ.s+p.t)+' ':'')+'t='+p.t.toFixed(3)+'拍  '+aLbl(a,p.v),Math.max(4,Math.min(vw-300,X(p.t)+8)),Math.max(RULER+12,yOfV(p.v)-10))}
  else if(asel.size>1){g2.fillStyle=K.txt;g2.font='bold 11px system-ui';g2.fillText(asel.size+'点を選択中',vw-110,RULER+14)}
  if(adr&&adr.mode==='box'){const xa=Math.min(adr.x0,adr.x1)-sx,ya=Math.min(adr.y0,adr.y1),bw=Math.abs(adr.x1-adr.x0),bh=Math.abs(adr.y1-adr.y0);g2.globalAlpha=.18;g2.fillStyle=K.edge;g2.fillRect(xa,ya,bw,bh);g2.globalAlpha=1;g2.strokeStyle=K.edge;g2.setLineDash([4,3]);g2.strokeRect(xa+.5,ya+.5,bw,bh);g2.setLineDash([])}
  if(adr&&adr.mode==='line'){g2.strokeStyle=K.head;g2.setLineDash([5,4]);g2.lineWidth=2;g2.beginPath();g2.moveTo(X(adr.t0),yOfV(adr.v0));g2.lineTo(X(adr.t1),yOfV(adr.v1));g2.stroke();g2.setLineDash([]);g2.lineWidth=1}
  if(adr&&adr.mode==='free'){g2.strokeStyle=K.head;g2.lineWidth=2;g2.beginPath();adr.raw.forEach((p,i)=>i?g2.lineTo(p.x-sx,p.y):g2.moveTo(p.x-sx,p.y));g2.stroke();g2.lineWidth=1}
  /* 再生位置(LMMS: 細い明るい縦線) */
  if(EQ){const rel=playBeat-EQ.s;if(rel>=0&&rel<=EQ.l){const px=X(rel),v=autoVal(a,Math.min(rel,a.len));g2.fillStyle=K.head;g2.fillRect(Math.round(px),RULER,1,vh-RULER);g2.beginPath();g2.arc(px+.5,yOfV(v),3.5,0,7);g2.fill();g2.font='bold 10px system-ui';g2.fillText(aLbl(a,v),Math.min(vw-150,px+8),Math.max(RULER+12,yOfV(v)-8))}}
  if(AM&&AM.y>RULER){const t=(AM.x+sx)/BW,v=vOfY(AM.y);g2.strokeStyle=K.mut;g2.globalAlpha=.5;g2.setLineDash([2,3]);g2.beginPath();g2.moveTo(AM.x+.5,RULER);g2.lineTo(AM.x+.5,vh);g2.moveTo(0,AM.y+.5);g2.lineTo(vw,AM.y+.5);g2.stroke();g2.setLineDash([]);g2.globalAlpha=1;
    const txt=(EQ?fmtT(EQ.s+t)+' / ':'')+'クリップ内 '+t.toFixed(3)+'拍 / '+aLbl(a,clampV(v)),tw=g2.measureText(txt).width+12,bx=Math.min(vw-tw-4,AM.x+12),by=Math.min(vh-24,AM.y+14);g2.fillStyle='rgba(0,0,0,.75)';g2.fillRect(bx,by,tw,18);g2.fillStyle='#fff';g2.font='11px system-ui';g2.fillText(txt,bx+6,by+13)}
  g2.restore();
  /* 時間軸(ルーラー): クリップ範囲を明るい帯で表示 */
  g2.fillStyle=K.ruler;g2.fillRect(0,0,vw,RULER);const rl=Math.min(vw,LX);if(rl>0){g2.fillStyle=K.rulerSel;g2.fillRect(0,0,rl,RULER)}
  g2.strokeStyle=K.line;g2.beginPath();g2.moveTo(0,RULER-.5);g2.lineTo(vw,RULER-.5);g2.stroke();
  g2.strokeStyle=K.rulerTick;g2.beginPath();for(let b=b0;b<=b1;b++){if(b%4===0)continue;const x=Math.round(X(b))+.5;g2.moveTo(x,RULER-5);g2.lineTo(x,RULER-1)}g2.stroke();
  for(let bar=Math.max(0,Math.floor(sx/BW/4));bar<=Math.min(S.len/4,Math.ceil((sx+vw)/BW/4));bar++){const x=Math.round(bar*4*BW-sx)+.5;g2.strokeStyle=K.rulerTxt;g2.beginPath();g2.moveTo(x,3);g2.lineTo(x,RULER);g2.stroke();g2.fillStyle=K.rulerTxt;g2.font='11px system-ui';g2.fillText(String(bar+1),x+4,13);
    if(EQ&&BW*4>=60){g2.fillStyle=K.mut;g2.font='9px system-ui';g2.fillText('曲 '+fmtBarPos(EQ.s+bar*4),x+4,RULER-3)}}
  if(EQ){const rel=playBeat-EQ.s;if(rel>=0&&rel<=EQ.l){g2.fillStyle='#c6c9d2';const px=X(rel);g2.beginPath();g2.moveTo(px-5,0);g2.lineTo(px+5,0);g2.lineTo(px,8);g2.fill()}}
  g2.fillStyle=K.mut;g2.font='10px system-ui';const rt=(d?'範囲 '+d.fmt(autoReal(a.target,a,0))+' 〜 '+d.fmt(autoReal(a.target,a,1)):'接続先なし')+'  |  '+(lfo?'LFO':'ツール: '+({sel:'選択',add:'追加',del:'削除',line:'直線',free:'自由描画'}[ATOOL]))+'  |  スナップ '+(G?(G>=1?G+'拍':'1/'+Math.round(1/G*100)/100+'拍'):'なし');g2.fillText(rt,Math.max(4,vw-g2.measureText(rt).width-8),RULER-3)}
/* ---- LMMS風 Tension つまみ(実体は既存の a.smooth = Hermite接線の係数。#asm は互換のため非表示で残す) ---- */
let TN_DRAG=null;
function tnDraw(v){const K=$('tnKnob');if(!K)return;v=aClamp(+v||0,0,1);const key=v.toFixed(3);if(K.dataset.k===key)return;K.dataset.k=key;
  const c=14,R=10,a0=135,pt=g=>{const t=g*Math.PI/180;return[c+R*Math.cos(t),c+R*Math.sin(t)]},arc=(g0,g1)=>{const[x0,y0]=pt(g0),[x1,y1]=pt(g1);return'M'+x0.toFixed(2)+' '+y0.toFixed(2)+'A'+R+' '+R+' 0 '+(g1-g0>180?1:0)+' 1 '+x1.toFixed(2)+' '+y1.toFixed(2)};
  const e=a0+270*v,[px,py]=pt(e);
  K.querySelector('svg').innerHTML='<circle cx="14" cy="14" r="13" class="tn-bg"/><path d="'+arc(a0,a0+269.9)+'" class="tn-tr"/>'+(v>.002?'<path d="'+arc(a0,e)+'" class="tn-va"/>':'')+'<line x1="14" y1="14" x2="'+px.toFixed(2)+'" y2="'+py.toFixed(2)+'" class="tn-pt"/>';
  K.setAttribute('aria-valuenow',v.toFixed(2));const tv=$('tnVal');if(tv)tv.textContent=v.toFixed(2)}
const tnCur=()=>EA&&EA.smooth!=null?EA.smooth:1;
function tnSet(v){if(!EA||EA.type==='lfo')return;v=Math.round(aClamp(v,0,1)*100)/100;if(Math.abs(tnCur()-v)<1e-9)return;
  if(!TN_DRAG||!TN_DRAG.pushed){pushUndo();if(TN_DRAG)TN_DRAG.pushed=true}
  EA.smooth=v;$('asm').value=v;tnDraw(v);dirty();draw()}
(()=>{const K=$('tnKnob');if(!K)return;
  K.addEventListener('pointerdown',e=>{if(K.classList.contains('off')||!EA)return;e.preventDefault();K.setPointerCapture(e.pointerId);TN_DRAG={y0:e.clientY,v0:tnCur(),pushed:false}});
  K.addEventListener('pointermove',e=>{if(!TN_DRAG)return;tnSet(TN_DRAG.v0+(TN_DRAG.y0-e.clientY)/(e.shiftKey?600:150))});
  const up=()=>{TN_DRAG=null};K.addEventListener('pointerup',up);K.addEventListener('pointercancel',up);
  K.addEventListener('dblclick',()=>{if(!K.classList.contains('off'))tnSet(1)});
  K.addEventListener('wheel',e=>{if(K.classList.contains('off')||!EA)return;e.preventDefault();tnSet(tnCur()+(e.deltaY<0?1:-1)*(e.shiftKey?.01:.05))},{passive:false});
  K.addEventListener('keydown',e=>{if(K.classList.contains('off')||!EA)return;const k=e.key;if(k==='ArrowUp'||k==='ArrowRight'){e.preventDefault();tnSet(tnCur()+.05)}else if(k==='ArrowDown'||k==='ArrowLeft'){e.preventDefault();tnSet(tnCur()-.05)}else if(k==='Home'){e.preventDefault();tnSet(1)}});
  /* 補間方式ボタン(LMMS: Discrete / Linear / Cubic Hermite)。実体は既存の #aint */
  document.querySelectorAll('#aiBtns .ai').forEach(b=>b.addEventListener('click',()=>{const s=$('aint');if(s.value===b.dataset.i)return;s.value=b.dataset.i;s.dispatchEvent(new Event('change'))}));
  /* ツールをアイコン表示に(data-t/title/既存のクリック処理はそのまま) */
  const I=p=>'<svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p+'</svg>',
    ICO={sel:I('<rect x="3" y="3" width="14" height="14" stroke-dasharray="3 2.5"/>'),add:I('<path d="M3 17l1-4L14 3l3 3L7 16z"/><path d="M12 5l3 3"/>'),del:I('<path d="M4 13l7-8 5 4-6 7H6z"/><path d="M8 17h9"/>'),line:I('<path d="M3 16L17 4"/><circle cx="3" cy="16" r="1.6"/><circle cx="17" cy="4" r="1.6"/>'),free:I('<path d="M2 14c3-8 5-8 7-3s4 3 9-6"/>')};
  document.querySelectorAll('#atools .atl').forEach(b=>{const k=b.dataset.t;if(ICO[k]){b.innerHTML=ICO[k];b.setAttribute('aria-label',b.title||k)}})})();
function updAbar(){const a=EA;if(!a)return;fillAkind();const d=a.target?autoDesc(a.target):null;
  $('ainfo').textContent=d?d.label:(a.target?'⚠ 接続先が見つかりません':'接続先なし');
  const set=(id,v)=>{const el=$(id);if(document.activeElement!==el)el.value=v};
  const sg=$('atg'),sig=$('akind').dataset.sig+'|'+a.target;if(sg.dataset.sig!==sig){sg.dataset.sig=sig;let h=$('akind').innerHTML;if(a.target&&![...$('akind').options].some(o=>o.value===a.target))h='<option value="'+a.target+'">⚠ (見つかりません) '+a.target+'</option>'+h;if(!a.target)h='<option value="">(未接続)</option>'+h;sg.innerHTML=h}
  if(document.activeElement!==sg)sg.value=a.target||'';
  const L=a.lfo||{};
  set('an',a.name);set('asm',a.smooth);set('arng',a.range);set('atm',a.tm);set('afb',a.fb);set('alen',a.len/4);set('aint',a.interp);set('aend',a.end);set('asg',AGRID>0?AGRID:0);$('asnOn').checked=AGON;$('aFollow').checked=AFOLLOW;
  set('alsh',L.shape||'sine');set('almd',L.mode||'beat');set('alpd',L.period);set('alhz',L.hz);set('alam',L.amp);set('alof',L.off);set('alph',L.phase);
  const lfo=a.type==='lfo';
  document.querySelectorAll('#abar .aeo').forEach(el=>el.style.display=d&&d.echo?'':'none');
  document.querySelectorAll('#abar .apt').forEach(el=>el.style.display=d&&d.semi?'':'none');
  document.querySelectorAll('#abar .acv').forEach(el=>el.style.display=lfo?'none':'');
  {const K=$('tnKnob');if(K)K.classList.toggle('off',!(a.interp==='smooth'||a.pts.some(p=>p.i==='smooth')));tnDraw(a.smooth==null?1:a.smooth)}
  document.querySelectorAll('#aiBtns .ai').forEach(el=>el.classList.toggle('on',el.dataset.i===a.interp));
  document.querySelectorAll('#abar .alf').forEach(el=>el.style.display=lfo?'':'none');
  document.querySelectorAll('#abar .anl').forEach(el=>el.style.display=lfo?'none':'');
  document.querySelectorAll('#abar .alb').forEach(el=>el.style.display=lfo&&(L.mode||'beat')==='beat'?'':'none');
  document.querySelectorAll('#abar .alz').forEach(el=>el.style.display=lfo&&L.mode==='hz'?'':'none');
  document.querySelectorAll('#abar .atl').forEach(el=>el.classList.toggle('on',el.dataset.t===ATOOL));
  $('atoolName').textContent=lfo?'LFOクリップ(波形は下の設定で編集)':TOOLN[ATOOL]}
let AMQ=0;const aHover=()=>{if(AMQ)return;AMQ=1;requestAnimationFrame(()=>{AMQ=0;if(VIEW==='auto')draw()})};
const aNear=(mx,my,sx)=>{let h=null,bd=121;for(const p of EA.pts){const dx=p.t*BW-sx-mx,dy=yOfV(p.v)-my,dd=dx*dx+dy*dy;if(dd<bd){bd=dd;h=p}}return h};
cv.addEventListener('pointerdown',e=>{if(VIEW!=='auto'||!EA||e===OPENEV)return;const rc=cv.getBoundingClientRect();
  if(e.clientY-rc.top<RULER){if(EQ)seekTo(EQ.s+(e.clientX-rc.left+roll.scrollLeft)/BW);return}
  if(EA.type==='lfo'){$('st').textContent='LFOクリップは制御点を持ちません。上部のLFO設定(波形・周期・振幅・オフセット・位相)で編集します';return}
  const sx=roll.scrollLeft,mx=e.clientX-rc.left,my=e.clientY-rc.top;cv.setPointerCapture(e.pointerId);const h=aNear(mx,my,sx),mod=e.shiftKey||e.ctrlKey||e.metaKey,tm=snapT((mx+sx)/BW),vm=clampV(vOfY(my));AM={x:mx,y:my};
  if(ATOOL==='del'){adr={mode:'erase',pushed:false};if(h){pushUndo();adr.pushed=true;EA.pts=EA.pts.filter(p=>p!==h);asel.delete(h);dirty()}draw();return}
  if(ATOOL==='line'){adr={mode:'line',t0:tm,v0:vm,t1:tm,v1:vm};draw();return}
  if(ATOOL==='free'){adr={mode:'free',raw:[{x:mx+sx,y:my}]};draw();return}
  if(!h&&(ATOOL==='sel'||mod)){adr={mode:'box',x0:mx+sx,y0:my,x1:mx+sx,y1:my,base:new Set(mod?asel:[])};boxA();draw();return}
  let pushed=false,hh=h;
  if(hh&&mod){if(asel.has(hh)){asel.delete(hh);draw();return}asel.add(hh)}
  else if(hh&&!asel.has(hh)){asel=new Set([hh])}
  else if(!hh){pushUndo();pushed=true;hh={t:tm,v:vm};EA.pts.push(hh);sortPts();asel=new Set([hh]);dirty()}
  adr={mode:'move',before:snap(),pushed,moved:false,t0:hh.t,v0:hh.v,ox:(mx+sx)/BW-hh.t,oy:vOfY(my)-hh.v,snap:[...asel].map(p=>({p,t:p.t,v:p.v}))};draw()});
cv.addEventListener('pointermove',e=>{if(VIEW!=='auto'||!EA)return;const rc=cv.getBoundingClientRect(),sx=roll.scrollLeft,mx=e.clientX-rc.left+sx,my=e.clientY-rc.top;AM={x:e.clientX-rc.left,y:my};
  if(!adr){aHover();return}
  if(adr.mode==='box'){edgeScroll(e);adr.x1=mx;adr.y1=my;boxA();draw();return}
  if(adr.mode==='line'){adr.t1=snapT(mx/BW);adr.v1=clampV(vOfY(my));draw();return}
  if(adr.mode==='free'){const l=adr.raw[adr.raw.length-1];if(Math.hypot(l.x-mx,l.y-my)>=2){adr.raw.push({x:mx,y:my});draw()}return}
  if(adr.mode==='erase'){const h=aNear(AM.x,my,sx);if(h){if(!adr.pushed){pushUndo();adr.pushed=true}EA.pts=EA.pts.filter(p=>p!==h);asel.delete(h);AC=null;autoResyncSoon();draw()}return}
  if(!adr.moved){adr.moved=true;if(!adr.pushed)pushUndoSnap(adr.before)}edgeScroll(e);
  let dt=snapT(mx/BW-adr.ox)-adr.t0,dv=clampV(vOfY(my)-adr.oy)-adr.v0,mnT=1e9,mxT=-1e9,mnV=1e9,mxV=-1e9;
  for(const o of adr.snap){mnT=Math.min(mnT,o.t);mxT=Math.max(mxT,o.t);mnV=Math.min(mnV,o.v);mxV=Math.max(mxV,o.v)}
  dt=Math.max(-mnT,Math.min(EA.len-mxT,dt));dv=Math.max(-mnV,Math.min(1-mxV,dv));
  for(const o of adr.snap){o.p.t=o.t+dt;o.p.v=o.v+dv}sortPts();AC=null;autoResyncSoon();window.__BGMQueueSharedSync?.();draw()});
const aUp=()=>{if(VIEW!=='auto'||!adr)return;const m=adr.mode;
  if(m==='line'&&Math.abs(adr.t1-adr.t0)+Math.abs(adr.v1-adr.v0)>1e-6){pushUndo();aReplaceRange(aLinePts(adr.t0,adr.v0,adr.t1,adr.v1))}
  else if(m==='free'&&adr.raw.length>1){const n=aFreePts(adr.raw);if(n.length>1){pushUndo();aReplaceRange(n);$('st').textContent='自由描画: '+adr.raw.length+'サンプルを'+n.length+'個の制御点に間引きました'}}
  else if(m==='move'&&(adr.moved||adr.pushed))dirty();else if(m==='erase'&&adr.pushed)dirty();
  adr=null;if(__pendingShared){const d=__pendingShared;__pendingShared=null;__applyShared(d)}else draw()};cv.addEventListener('pointerup',aUp);cv.addEventListener('pointercancel',aUp);
cv.addEventListener('pointerleave',()=>{if(VIEW==='auto'&&!adr){AM=null;aHover()}});
cv.addEventListener('contextmenu',e=>{if(VIEW!=='auto'||!EA)return;e.preventDefault();const rc=cv.getBoundingClientRect(),h=aNear(e.clientX-rc.left,e.clientY-rc.top,roll.scrollLeft);
  if(h){const del=asel.has(h)?new Set(asel):new Set([h]);pushUndo();EA.pts=EA.pts.filter(p=>!del.has(p));asel=new Set();dirty();draw()}});
roll.addEventListener('wheel',e=>{if(VIEW!=='auto')return;if(e.ctrlKey||e.metaKey){e.preventDefault();zoomH(zh*(e.deltaY<0?1.15:1/1.15));return}
  if(AVZ.hi-AVZ.lo<1-1e-9&&!e.shiftKey){e.preventDefault();const sp=AVZ.hi-AVZ.lo,dv=(e.deltaY>0?-1:1)*sp*.15,lo=aClamp(AVZ.lo+dv,0,1-sp);AVZ={lo,hi:lo+sp};draw()}},{passive:false});
function aZoomV(k){const sp=AVZ.hi-AVZ.lo;let c=(AVZ.lo+AVZ.hi)/2;if(asel.size)c=[...asel].reduce((s,p)=>s+p.v,0)/asel.size;const ns=aClamp(sp*k,.04,1);let lo=aClamp(c-ns/2,0,1-ns);AVZ={lo,hi:lo+ns};draw()}
$('avIn').onclick=()=>aZoomV(1/1.5);$('avOut').onclick=()=>aZoomV(1.5);$('avAll').onclick=()=>{AVZ={lo:0,hi:1};draw()};
$('ahIn').onclick=()=>zoomH(zh*1.25);$('ahOut').onclick=()=>zoomH(zh/1.25);
$('aFit').onclick=()=>{if(!EA)return;zoomH(Math.max(.33,Math.min(4,roll.clientWidth*.94/(EA.len*BW0))));roll.scrollLeft=0;draw()};
$('aJp').onclick=()=>{if(!EQ)return;const px=(playBeat-EQ.s)*BW;roll.scrollLeft=Math.max(0,px-roll.clientWidth/2);draw()};
$('aJs').onclick=()=>{if(!EA)return;const L=asel.size?[...asel]:EA.pts;if(!L.length)return;const t0=Math.min(...L.map(p=>p.t)),t1=Math.max(...L.map(p=>p.t)),v0=Math.min(...L.map(p=>p.v)),v1=Math.max(...L.map(p=>p.v));
  roll.scrollLeft=Math.max(0,(t0+t1)/2*BW-roll.clientWidth/2);if(asel.size){const sp=aClamp((v1-v0)*1.6+.1,.1,1),c=(v0+v1)/2,lo=aClamp(c-sp/2,0,1-sp);AVZ={lo,hi:lo+sp}}draw()};
$('aFollow').onchange=e=>{AFOLLOW=e.target.checked};
document.querySelectorAll('#abar .atl').forEach(b=>b.onclick=()=>{ATOOL=b.dataset.t;asel=ATOOL==='sel'?asel:asel;updAbar();draw()});
function delAPts(){if(!asel.size)return;pushUndo();EA.pts=EA.pts.filter(p=>!asel.has(p));asel=new Set();dirty();draw()}
function aCopy(cut){if(!asel.size){$('st').textContent='制御点が選択されていません';return}const a=[...asel].sort((x,y)=>x.t-y.t),t0=a[0].t;ACLIP={pts:a.map(p=>({t:p.t-t0,v:p.v,i:p.i})),span:a[a.length-1].t-t0};
  if(cut)delAPts();$('st').textContent=a.length+'点を'+(cut?'切り取り':'コピー')+'しました'}
function aPaste(){if(!ACLIP){$('st').textContent='貼り付ける制御点がありません';return}const rel=EQ?playBeat-EQ.s:-1,at=snapT(rel>=0&&rel<=EA.len?rel:0);pushUndo();
  const n=ACLIP.pts.filter(c=>at+c.t<=EA.len+1e-9).map(c=>({t:at+c.t,v:c.v,...(c.i?{i:c.i}:{})}));if(!n.length)return;aReplaceRange(n.slice().sort((x,y)=>x.t-y.t));draw();$('st').textContent=n.length+'点を再生位置に貼り付けました(範囲内の既存点は置き換え)'}
function aDup(){if(!asel.size)return;const a=[...asel],t0=Math.min(...a.map(p=>p.t)),t1=Math.max(...a.map(p=>p.t)),off=Math.max(t1-t0,agrid()||.25);
  if(t1+off>EA.len){$('st').textContent='クリップの長さを超えるため複製できません(長さを延ばしてください)';return}pushUndo();const n=a.map(p=>({t:p.t+off,v:p.v,...(p.i?{i:p.i}:{})}));EA.pts.push(...n);sortPts();asel=new Set(n);dirty();draw()}
$('an').oninput=e=>{EA.name=e.target.value||'Automation';dirty();draw()};
$('atg').onchange=e=>{const nt=e.target.value;if(nt===EA.target||!nt)return;pushUndo();const old=EA.target,nd=autoDesc(nt,true);
  for(const p of EA.pts){const r=autoReal(old,EA,p.v);p.v=nd?(nd.semi?aClamp(r/(2*(EA.range||12))+.5,0,1):autoNormR(nd,r)):p.v} // 実値を保ったまま新しい範囲へ換算
  if(EA.lfo&&nd){const o=autoDesc(old);if(o&&!o.semi&&!nd.semi){const r0=autoReal(old,EA,EA.lfo.off);EA.lfo.off=autoNormR(nd,r0)}}
  EA.target=nt;EA.kind=/:pitch$/.test(nt)?'pitch':/:echo$/.test(nt)?'echo':'vol';AC=null;ADC=new Map();if(nd&&nd.disc&&EA.type!=='lfo')EA.interp='step',EA.mode='line';dirty();draw()};
$('atUn').onclick=()=>{if(!EA||!EA.target)return;pushUndo();EA.target='';AC=null;ADC=new Map();dirty();draw();$('st').textContent='接続を解除しました(クリップは残り、接続先を選び直せます)。再生中はパラメータが手動値へ戻ります'};
$('aint').onchange=e=>{pushUndo();EA.interp=e.target.value;EA.mode=EA.interp==='smooth'?'curve':'line';dirty();draw()};
$('aseg').onchange=e=>{if(!asel.size){$('st').textContent='区間の補間を変える制御点を選択してください(その点から次の点までの区間に適用)';e.target.value='';return}pushUndo();for(const p of asel){if(e.target.value)p.i=e.target.value;else delete p.i}e.target.value='';dirty();draw()};
$('aend').onchange=e=>{pushUndo();EA.end=e.target.value==='reset'?'reset':'hold';dirty();draw()};
$('asg').onchange=e=>{AGRID=+e.target.value;try{localStorage.setItem('daw-agrid',String(AGRID))}catch(_){}draw()};
$('asm').oninput=e=>{EA.smooth=+e.target.value;dirty();draw()};
$('arng').onchange=e=>{pushUndo();EA.range=Math.max(1,Math.min(48,Math.round(+e.target.value)||12));dirty();draw()};
$('atm').onchange=e=>{pushUndo();EA.tm=Math.max(.02,Math.min(1,+e.target.value||.3));dirty();draw()};
$('afb').onchange=e=>{pushUndo();EA.fb=Math.max(0,Math.min(.85,+e.target.value||0));dirty();draw()};
$('alen').onchange=e=>{const n=Math.max(1,Math.min(64,Math.round(+e.target.value)||1));pushUndo();EA.len=n*4;for(const p of EA.pts)p.t=Math.min(p.t,EA.len);if(EQ)EQ.l=Math.max(.25,Math.min(MAXBARS*4-EQ.s,EA.len));fitSong();dirty();draw()};
$('asnOn').onchange=e=>{AGON=e.target.checked;draw()};
/* LFO設定 */
const lfoSet=(k,v)=>{if(!EA||EA.type!=='lfo')return;pushUndo();EA.lfo[k]=v;fixLfo(EA);AC=null;dirty();draw()};
$('alsh').onchange=e=>lfoSet('shape',e.target.value);$('almd').onchange=e=>{lfoSet('mode',e.target.value);updAbar()};
$('alpd').onchange=e=>lfoSet('period',+e.target.value);$('alhz').onchange=e=>lfoSet('hz',+e.target.value);
$('alam').oninput=e=>{if(EA&&EA.lfo){EA.lfo.amp=+e.target.value;AC=null;dirty();draw()}};$('alof').oninput=e=>{if(EA&&EA.lfo){EA.lfo.off=+e.target.value;AC=null;dirty();draw()}};
$('alph').oninput=e=>{if(EA&&EA.lfo){EA.lfo.phase=+e.target.value;AC=null;dirty();draw()}};
['alam','alof','alph'].forEach(id=>$(id).addEventListener('pointerdown',()=>pushUndo()));
const _fpo=followPlayhead;followPlayhead=function(){if(VIEW==='auto'){if(AFOLLOW&&EQ){const px=(playBeat-EQ.s)*BW;if(px<roll.scrollLeft||px>roll.scrollLeft+roll.clientWidth-24)roll.scrollLeft=Math.max(0,px-60)}return}_fpo()};
addEventListener('keydown',e=>{if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.key!=='Escape')return;if(VIEW==='auto'){asel=new Set();adr=null;draw()}else if(VIEW==='song'){selOne(null);syncSongBar();draw()}});
const _d3=delSel;delSel=function(){if(VIEW==='auto'){delAPts();return}if(VIEW==='song'&&selA){delAblk();return}_d3()};
const _u3=dupSel;dupSel=function(){if(VIEW==='auto'){aDup();return}if(VIEW==='song'&&selA){dupAblk(false);return}_u3()};
const _ps=pasteSel;pasteSel=function(){if(VIEW==='auto'){aPaste();return}if(VIEW==='song'&&selA&&ACBUF){aClipPaste();return}_ps()};
const _sa=selectAll;selectAll=function(){if(VIEW==='auto'){asel=new Set(EA.pts);draw();return}if(VIEW==='song'&&selA){selAs=new Set(S.aplace);draw();return}_sa()};
const _cs=copySel;copySel=function(cut){if(VIEW==='auto'){aCopy(cut);return}if(VIEW==='song'&&selA){aClipCopy(cut);return}_cs(cut)};
$('del').onclick=delSel;$('dup').onclick=dupSel;$('pst').onclick=pasteSel;$('sall').onclick=selectAll;
/* ---------- マスターボリューム(オートメーション対応) ---------- */
markAuto($('mvol'),'master:vol');
{const mc=$('mcmp');if(mc)mc.onchange=e=>{S.mcmp=e.target.value==='old'?'old':'nat';if(MCH)setMasterMode(MCH,S.mcmp);dirty()}}
$('mvol').oninput=e=>{S.master=+e.target.value;if(master&&!AUTOLIVE.has('master:vol'))master.gain.value=S.master;dirty()};
let ORPH=0;function syncMasterUI(){const o=S.autos.filter(a=>a.target&&!autoDesc(a.target)).length;if(o&&o!==ORPH)$('st').textContent='⚠ 接続先が見つからないオートメーションクリップが'+o+'個あります(接続先のトラック/エフェクトが削除された可能性)。エディターで接続先を選び直すか削除してください';ORPH=o;{const mc=$('mcmp');if(mc)mc.value=S.mcmp==='old'?'old':'nat';if(MCH)setMasterMode(MCH,S.mcmp)}$('mvol').value=S.master==null?.8:S.master;if(master&&!AUTOLIVE.has('master:vol'))master.gain.value=S.master==null?.8:S.master;refreshAutoMarks()}
const _rtm=renderTracks;renderTracks=function(){_rtm();syncMasterUI()};
/* ---------- 自作エフェクト制作スタジオ ---------- */
// [min,max,既定,step,表示名,変調スケール(LFO/制御の深さ1での振れ幅。無ければ変調不可)]
const CN={
 in:{n:'音声入力',cat:'入出力',ins:[],outs:['out'],p:{}},
 out:{n:'音声出力',cat:'入出力',ins:['in'],outs:[],p:{}},
 vol:{n:'音量',cat:'音声処理',ins:['in'],outs:['out'],p:{gain:[0,2,1,.01,'ゲイン',1]}},
 pan:{n:'パン',cat:'音声処理',ins:['in'],outs:['out'],p:{pan:[-1,1,0,.01,'パン',1]}},
 lpf:{n:'ローパスフィルター',cat:'音声処理',ins:['in'],outs:['out'],p:{freq:[20,20000,2000,1,'周波数(Hz)',2400],q:[.1,20,.7,.1,'Q',10]}},
 hpf:{n:'ハイパスフィルター',cat:'音声処理',ins:['in'],outs:['out'],p:{freq:[20,20000,200,1,'周波数(Hz)',2400],q:[.1,20,.7,.1,'Q',10]}},
 eq:{n:'EQ',cat:'音声処理',ins:['in'],outs:['out'],p:{low:[-15,15,0,.5,'低域(dB)'],mid:[-15,15,0,.5,'中域(dB)'],high:[-15,15,0,.5,'高域(dB)']}},
 dist:{n:'ディストーション',cat:'音声処理',ins:['in'],outs:['out'],p:{drive:[1,50,8,.5,'ドライブ',20],level:[0,1.5,.6,.01,'出力']}},
 crush:{n:'Bitcrusher',cat:'音声処理',ins:['in'],outs:['out'],p:{bits:[1,16,8,1,'ビット深度'],down:[1,50,4,.5,'ダウンサンプル(1/n)']}},
 ring:{n:'Ring Modulator',cat:'音声処理',ins:['in'],outs:['out'],p:{freq:[1,5000,300,1,'周波数(Hz)',2400],shape:[0,1,0,1,'波形(0サイン/1矩形)']}},
 delay:{n:'ディレイ',cat:'音声処理',ins:['in'],outs:['out'],p:{time:[.01,1,.3,.01,'時間(秒)',.01],fb:[0,.85,.35,.01,'フィードバック'],mix:[0,1,.5,.01,'ミックス']}},
 reverb:{n:'リバーブ',cat:'音声処理',ins:['in'],outs:['out'],p:{decay:[.3,5,1.8,.1,'長さ(秒)'],mix:[0,1,.3,.01,'ミックス']}},
 mix:{n:'Mix',cat:'音声処理',ins:['a','b'],outs:['out'],p:{mix:[0,1,.5,.01,'B側の割合']}},
 split:{n:'分岐',cat:'音声処理',ins:['in'],outs:['out'],p:{gain:[0,2,1,.01,'ゲイン']}},
 merge:{n:'合流',cat:'音声処理',ins:['in'],outs:['out'],p:{gain:[0,2,1,.01,'ゲイン']}},
 lfo:{n:'LFO',cat:'制御',ins:[],outs:[],cv:1,p:{freq:[.05,30,2,.05,'周波数(Hz)'],depth:[0,1,.5,.01,'深さ'],shape:[0,3,0,1,'波形(0サイン/1三角/2矩形/3ノコギリ)']}},
 ctl:{n:'パラメータ制御入力',cat:'制御',ins:[],outs:[],cv:1,p:{def:[0,1,.5,.01,'初期値(0.5=変化なし)']}}};
FXD.custom=['自作エフェクト',{mix:[0,1,1,.01,'ミックス']}];
const cl01=(v,d)=>{v=+v;return isFinite(v)?Math.max(0,Math.min(1,v)):d};
function edgeKind(ta,fp,tb,tp){const A=CN[ta],B=CN[tb];if(!A||!B)return null;
  if(fp==='cv')return(A.cv&&B.p[tp]&&B.p[tp][5]!=null)?'c':null;
  return(A.outs.includes(fp)&&B.ins.includes(tp))?'a':null}
function pathA(edges,from,to){const st=[from],seen=new Set();while(st.length){const x=st.pop();if(x===to)return true;if(seen.has(x))continue;seen.add(x);for(const e of edges)if(e.from===x&&e.fp!=='cv')st.push(e.to)}return false}
function cfxClean(d){if(!d||typeof d!=='object')return null;
  const e={id:typeof d.id==='string'&&d.id?d.id:uid(),name:String(d.name||'マイエフェクト').slice(0,40),ver:1,mix:cl01(d.mix,1),on:d.on!==false,nodes:[],edges:[]};
  const ids=new Set();let hi=false,ho=false;
  for(const n of (Array.isArray(d.nodes)?d.nodes:[]).slice(0,60)){if(!n||!CN[n.type])continue;if(n.type==='in'){if(hi)continue;hi=true}if(n.type==='out'){if(ho)continue;ho=true}
    const id=(typeof n.id==='string'&&n.id&&!ids.has(n.id))?n.id:uid();ids.add(id);const p={};
    for(const k in CN[n.type].p){const sp=CN[n.type].p[k];let v=n.p?+n.p[k]:NaN;if(!isFinite(v))v=sp[2];p[k]=Math.max(sp[0],Math.min(sp[1],v))}
    const o={id,type:n.type,x:isFinite(+n.x)?+n.x:40,y:isFinite(+n.y)?+n.y:40,p};if(n.type==='ctl')o.lbl=String(n.lbl||'マクロ').slice(0,20);e.nodes.push(o)}
  const by=new Map(e.nodes.map(n=>[n.id,n])),seen=new Set(),eids=new Set();
  for(const x of (Array.isArray(d.edges)?d.edges:[]).slice(0,200)){if(!x)continue;const a=by.get(x.from),b=by.get(x.to);if(!a||!b||a===b)continue;
    const k=edgeKind(a.type,x.fp,b.type,x.tp);if(!k)continue;const key=x.from+'|'+x.fp+'|'+x.to+'|'+x.tp;if(seen.has(key))continue;
    if(k==='a'&&pathA(e.edges,b.id,a.id))continue;seen.add(key);const id=(typeof x.id==='string'&&x.id&&!eids.has(x.id))?x.id:uid();eids.add(id);e.edges.push({id,from:a.id,fp:x.fp,to:b.id,tp:x.tp})}
  return e}
function fixCfx(){S.cfx=(Array.isArray(S.cfx)?S.cfx:[]).map(cfxClean).filter(Boolean)}
function cfxAnalyze(d){const fw=new Set(),bw=new Set(),inN=d.nodes.find(n=>n.type==='in'),outN=d.nodes.find(n=>n.type==='out');
  if(inN){const st=[inN.id];while(st.length){const x=st.pop();if(fw.has(x))continue;fw.add(x);for(const e of d.edges)if(e.from===x&&e.fp!=='cv')st.push(e.to)}}
  if(outN){const st=[outN.id];while(st.length){const x=st.pop();if(bw.has(x))continue;bw.add(x);for(const e of d.edges)if(e.to===x&&e.fp!=='cv')st.push(e.from)}}
  const act=new Set([...fw].filter(x=>bw.has(x)));
  for(const e of d.edges)if(e.fp==='cv'&&act.has(e.to))act.add(e.from);
  return{ok:!!(inN&&outN&&fw.has(outN.id)),act}}
const cfxUsesWL=d=>!!d&&d.nodes.some(n=>n.type==='crush');
function needWL(e){return WLT.has(e.type)||(e.type==='custom'&&e.p&&cfxUsesWL(S.cfx.find(x=>x.id===e.p.cid)))}
function fxName(e){return e.type==='custom'?'★ '+((S.cfx.find(x=>x.id===(e.p&&e.p.cid))||{}).name||'(見つかりません)'):FXD[e.type][0]}
function fxParams(e){if(e.type!=='custom')return FXD[e.type][1];const o={mix:FXD.custom[1].mix},d=S.cfx.find(x=>x.id===e.p.cid);
  if(d)for(const n of d.nodes)if(n.type==='ctl')o['m_'+n.id]=[0,1,n.p.def,.01,'◆'+(n.lbl||'マクロ')];return o}
function cfxOptions(){return S.cfx.map(x=>'<option value="custom:'+x.id+'">★ '+x.name.replace(/[<>&"]/g,'')+'</option>').join('')}
function mkIR(c,sec){const n=Math.max(1,Math.floor(c.sampleRate*sec)),b=c.createBuffer(2,n,c.sampleRate);for(let k=0;k<2;k++){const a=b.getChannelData(k);for(let j=0;j<n;j++)a[j]=(Math.random()*2-1)*Math.pow(1-j/n,3)}return b}
function mkCN(c,nd,dsp){const p=nd.p,R={in:{},out:{},pm:{},upd(){}},G=v=>{const g=c.createGain();g.gain.value=v;return g};
  switch(nd.type){
   case 'vol':{const g=G(p.gain);R.in.in=g;R.out.out=g;R.pm.gain=g.gain;R.upd=()=>{g.gain.value=p.gain};break}
   case 'split':case 'merge':{const g=G(p.gain);R.in.in=g;R.out.out=g;R.upd=()=>{g.gain.value=p.gain};break}
   case 'pan':{const n=c.createStereoPanner();n.pan.value=p.pan;R.in.in=n;R.out.out=n;R.pm.pan=n.pan;R.upd=()=>{n.pan.value=p.pan};break}
   case 'lpf':case 'hpf':{const n=c.createBiquadFilter();n.type=nd.type==='lpf'?'lowpass':'highpass';R.in.in=n;R.out.out=n;R.pm.freq=n.detune;R.pm.q=n.Q;R.upd=()=>{n.frequency.value=p.freq;n.Q.value=p.q};R.upd();break}
   case 'eq':{const f=['lowshelf','peaking','highshelf'].map((ty,i)=>{const b=c.createBiquadFilter();b.type=ty;b.frequency.value=[200,1000,4000][i];return b});f[0].connect(f[1]);f[1].connect(f[2]);R.in.in=f[0];R.out.out=f[2];R.upd=()=>{f[0].gain.value=p.low;f[1].gain.value=p.mid;f[2].gain.value=p.high};R.upd();break}
   case 'dist':{const pre=G(p.drive),ws=c.createWaveShaper(),post=G(p.level),cu=new Float32Array(1024);for(let i=0;i<1024;i++)cu[i]=Math.tanh((i*2/1023-1)*4);ws.curve=cu;ws.oversample='4x';pre.connect(ws);ws.connect(post);R.in.in=pre;R.out.out=post;R.pm.drive=pre.gain;R.upd=()=>{pre.gain.value=p.drive;post.gain.value=p.level};break}
   case 'crush':{if(WLOK.has(c)){const wn=new AudioWorkletNode(c,'dfx',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers',processorOptions:{type:'crush',p:{bits:p.bits,down:p.down}}});
      R.in.in=wn;R.out.out=wn;R.upd=()=>wn.port.postMessage({bits:p.bits,down:p.down});dsp.push(()=>{try{wn.port.close()}catch(e){}wn.disconnect()})}else{const g=G(1);R.in.in=g;R.out.out=g}break}
   case 'ring':{const o=c.createOscillator(),rg=G(0);o.connect(rg.gain);o.start();dsp.push(()=>o.stop());R.in.in=rg;R.out.out=rg;R.pm.freq=o.detune;R.upd=()=>{o.frequency.value=p.freq;o.type=p.shape>=.5?'square':'sine'};R.upd();break}
   case 'delay':{const i=G(1),dry=G(1),o=G(1),dl=c.createDelay(1),wet=G(1),fb=G(0);i.connect(dry);dry.connect(o);i.connect(dl);dl.connect(wet);wet.connect(o);dl.connect(fb);fb.connect(dl);
      R.in.in=i;R.out.out=o;R.pm.time=dl.delayTime;R.upd=()=>{dry.gain.value=1-p.mix;wet.gain.value=p.mix;fb.gain.value=p.fb;dl.delayTime.value=p.time};R.upd();break}
   case 'reverb':{const i=G(1),dry=G(1),o=G(1),cv=c.createConvolver(),wet=G(1);i.connect(dry);dry.connect(o);i.connect(cv);cv.connect(wet);wet.connect(o);let dc=-1;
      R.in.in=i;R.out.out=o;R.upd=()=>{dry.gain.value=1-p.mix;wet.gain.value=p.mix;if(p.decay!==dc){dc=p.decay;cv.buffer=mkIR(c,p.decay)}};R.upd();break}
   case 'mix':{const ga=G(1),gb=G(1),o=G(1);ga.connect(o);gb.connect(o);R.in.a=ga;R.in.b=gb;R.out.out=o;R.upd=()=>{ga.gain.value=1-p.mix;gb.gain.value=p.mix};R.upd();break}
   case 'lfo':{const o=c.createOscillator(),dg=G(1);o.connect(dg);o.start();dsp.push(()=>o.stop());R.out.cv=dg;R.upd=()=>{o.frequency.value=p.freq;o.type=['sine','triangle','square','sawtooth'][Math.round(p.shape)]||'sine';dg.gain.value=p.depth};R.upd();break}
   case 'ctl':{const k=c.createConstantSource();k.start();dsp.push(()=>k.stop());R.out.cv=k;R.setMacro=v=>{k.offset.value=(v-.5)*2};R.setMacro(p.def);break}
  }return R}
function cfxBuild(c,cid,mx,I,w){const def=(S.cfx||[]).find(x=>x.id===cid),dsp=[];
  const pass=()=>{I.connect(w);return{h:q=>mx(1),cu:()=>{},ds:()=>{}}};
  if(!def)return pass();const an=cfxAnalyze(def);if(!an.ok)return pass();
  const N=new Map();for(const nd of def.nodes){if(!an.act.has(nd.id)||nd.type==='in'||nd.type==='out')continue;N.set(nd.id,mkCN(c,nd,dsp))}
  const inN=def.nodes.find(n=>n.type==='in'),outN=def.nodes.find(n=>n.type==='out');
  N.set(inN.id,{out:{out:I},in:{},pm:{},upd(){}});N.set(outN.id,{in:{in:w},out:{},pm:{},upd(){}});
  const T=new Map(def.nodes.map(n=>[n.id,n.type]));
  for(const e of def.edges){const a=N.get(e.from),b=N.get(e.to);if(!a||!b)continue;
    if(e.fp==='cv'){const tp=b.pm[e.tp],sc=CN[T.get(e.to)].p[e.tp][5];if(!tp||!a.out.cv)continue;const g=c.createGain();g.gain.value=sc;a.out.cv.connect(g);g.connect(tp)}
    else{const src=a.out[e.fp],dst=b.in[e.tp];if(src&&dst)src.connect(dst)}}
  const h=q=>{mx(cl01(q.mix,1));for(const nd of def.nodes){if(nd.type!=='ctl')continue;const n=N.get(nd.id);if(n&&n.setMacro)n.setMacro(cl01(q['m_'+nd.id],nd.p.def))}};
  const cu=nid=>{if(nid){const n=N.get(nid);if(n&&n.upd)n.upd();return}N.forEach(n=>n.upd&&n.upd())};
  return{h,cu,ds:()=>dsp.forEach(g=>{try{g()}catch(e){}})}}
// ---- 編集画面 ----
const fs={cur:null,selN:null,selE:null,v:{x:30,y:30,k:1},ust:[],rst:[],pend:null,aud:null,tmsg:0},$f=id=>document.getElementById(id),fsEsc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fsWs=$f('fsWs'),fsWorld=$f('fsWorld'),ptrs=new Map();let gest=null;
function fsMsg(t){fs.tmsg=Date.now();$f('fsMsg').textContent=t}
function newCfx(){const a={id:uid(),name:'マイエフェクト '+(S.cfx.length+1),ver:1,mix:1,on:true,nodes:[{id:uid(),type:'in',x:40,y:140,p:{}},{id:uid(),type:'out',x:560,y:140,p:{}}],edges:[]};
  a.edges.push({id:uid(),from:a.nodes[0].id,fp:'out',to:a.nodes[1].id,tp:'in'});S.cfx.push(a);dirty();return a}
function openStudio(cid){let e=S.cfx.find(x=>x.id===cid)||S.cfx[0]||newCfx();fs.cur=e;fs.selN=fs.selE=null;fs.ust=[];fs.rst=[];fs.pend=null;
  $f('fxs').hidden=false;document.body.classList.add('fxopen');fsPal();fsList();fsRender();fsFit();window.BGMNotpcLMMSUI?.restoreEffects()}
function fsClose(){fsStopAud();$f('fxs').hidden=true;document.body.classList.remove('fxopen');renderMx();window.BGMNotpcLMMSUI?.syncWindowButtons?.()}
window.BGMNotpcCloseEffects=fsClose
function fsList(){const sl=$f('fsSel');sl.innerHTML=S.cfx.map(x=>'<option value="'+x.id+'"'+(x===fs.cur?' selected':'')+'>'+fsEsc(x.name)+'</option>').join('');$f('fsName').value=fs.cur.name}
function fsPal(){const cats={};for(const k in CN)(cats[CN[k].cat]=cats[CN[k].cat]||[]).push(k);
  $f('fsPal').innerHTML=Object.keys(cats).map(c=>'<b>'+c+'</b>'+cats[c].map(k=>'<button data-add="'+k+'">'+CN[k].n+'</button>').join('')).join('');
  $f('fsPal').querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>fsAddNode(b.dataset.add))}
function applyV(){fsWorld.style.transform='translate('+fs.v.x+'px,'+fs.v.y+'px) scale('+fs.v.k+')';$f('fsZl').textContent=Math.round(fs.v.k*100)+'%';fsWs.style.backgroundSize=(24*fs.v.k)+'px '+(24*fs.v.k)+'px';fsWs.style.backgroundPosition=fs.v.x+'px '+fs.v.y+'px'}
const wsR=()=>fsWs.getBoundingClientRect();
function zoomAt(cx,cy,nk){nk=Math.max(.3,Math.min(2.5,nk));const r=wsR(),px=cx-r.left,py=cy-r.top;fs.v.x=px-(px-fs.v.x)*nk/fs.v.k;fs.v.y=py-(py-fs.v.y)*nk/fs.v.k;fs.v.k=nk;applyV();fsEdges()}
function fsFit(){const ns=fs.cur.nodes,r=wsR();if(!ns.length||!r.width){applyV();return}let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const n of ns){x0=Math.min(x0,n.x);y0=Math.min(y0,n.y);x1=Math.max(x1,n.x+170);y1=Math.max(y1,n.y+120)}
  const k=Math.max(.3,Math.min(1.2,Math.min((r.width-40)/(x1-x0),(r.height-40)/(y1-y0))));fs.v.k=k;fs.v.x=(r.width-(x1-x0)*k)/2-x0*k;fs.v.y=(r.height-(y1-y0)*k)/2-y0*k;applyV();fsEdges()}
function fsRender(){const e=fs.cur,an=cfxAnalyze(e);
  $f('fsNodes').innerHTML=e.nodes.map(n=>{const C=CN[n.type],ins=C.ins.map(k=>'<div class="pt a in" data-pt="'+k+'" data-k="a" data-d="in"><i></i><span>'+k+'</span></div>').join(''),
    ctl=Object.keys(C.p).filter(k=>C.p[k][5]!=null).map(k=>'<div class="pt c in" data-pt="'+k+'" data-k="c" data-d="in"><i></i><span>'+fsEsc(C.p[k][4].replace(/\(.*\)/,''))+'</span></div>').join(''),
    outs=C.outs.map(k=>'<div class="pt a out" data-pt="'+k+'" data-k="a" data-d="out"><i></i><span>'+k+'</span></div>').join('')+(C.cv?'<div class="pt c out" data-pt="cv" data-k="c" data-d="out"><i></i><span>制御</span></div>':'');
    const sm=Object.keys(C.p).slice(0,2).map(k=>fsEsc(C.p[k][4].replace(/\(.*\)/,''))+' '+(+n.p[k].toFixed(2))).join('<br>')+(n.type==='ctl'?'<br>'+fsEsc(n.lbl):'');
    return '<div class="fn'+(fs.selN===n.id?' sel':'')+((!an.act.has(n.id)&&n.type!=='in'&&n.type!=='out')?' dim':'')+'" id="fn_'+n.id+'" data-id="'+n.id+'" style="left:'+n.x+'px;top:'+n.y+'px"><div class="fh"><span>'+C.n+'</span><button class="fdel" title="削除">✕</button></div><div class="fb"><div class="fcol">'+ins+ctl+'</div><div class="fcol" style="font-size:11px;color:var(--mut);justify-content:center;text-align:center">'+sm+'</div><div class="fcol">'+outs+'</div></div></div>'}).join('');
  applyV();fsEdges();fsInsp();
  if(Date.now()-fs.tmsg>3500)$f('fsMsg').textContent=an.ok?'入力→出力の経路があります。'+(e.nodes.some(n=>!an.act.has(n.id)&&n.type!=='in'&&n.type!=='out')?'(出力に繋がっていないノードは薄く表示され、音には影響しません)':''):'警告: 音声入力→音声出力の経路がないため、この状態では原音がそのまま通ります。'}
function pPos(id,pt,d){const el=document.querySelector('#fn_'+id+' .pt[data-pt="'+pt+'"][data-d="'+d+'"] i');if(!el)return null;const r=el.getBoundingClientRect(),w=wsR();return{x:(r.left+r.width/2-w.left-fs.v.x)/fs.v.k,y:(r.top+r.height/2-w.top-fs.v.y)/fs.v.k}}
const bez=(a,b)=>'M'+a.x+' '+a.y+' C'+(a.x+70)+' '+a.y+','+(b.x-70)+' '+b.y+','+b.x+' '+b.y;
function fsEdges(){const e=fs.cur;let h='';
  for(const x of e.edges){const a=pPos(x.from,x.fp,'out'),b=pPos(x.to,x.tp,'in');if(!a||!b)continue;const d=bez(a,b);
    h+='<path class="eh" data-e="'+x.id+'" d="'+d+'" stroke="transparent" stroke-width="22" fill="none"/><path class="ev '+(x.fp==='cv'?'c':'a')+(fs.selE===x.id?' sel':'')+'" d="'+d+'"/>'}
  if(gest&&gest.mode==='wire'&&gest.moved){const f=gest.from,p=pPos(f.id,f.pt,f.d),q=toW(gest.x,gest.y);if(p)h+='<path class="ev '+(f.k==='c'?'c':'a')+'" d="'+(f.d==='out'?bez(p,q):bez(q,p))+'" opacity=".6"/>'}
  $f('fsSvg').innerHTML=h}
function toW(cx,cy){const r=wsR();return{x:(cx-r.left-fs.v.x)/fs.v.k,y:(cy-r.top-fs.v.y)/fs.v.k}}
function fsSelect(n,e){fs.selN=n;fs.selE=e;document.querySelectorAll('.fn').forEach(el=>el.classList.toggle('sel',el.dataset.id===n));fsEdges();fsInsp()}
function fsInsp(){const box=$f('fsIns'),E=fs.cur;let h='';
  const rowFor=(k,s,v)=>'<label>'+s[4]+' <span class="fv"></span><input type="range" data-k="'+k+'" min="'+s[0]+'" max="'+s[1]+'" step="'+s[3]+'" value="'+v+'"><input type="number" data-n="'+k+'" min="'+s[0]+'" max="'+s[1]+'" step="'+s[3]+'" value="'+v+'"></label>';
  const n=fs.selN&&E.nodes.find(x=>x.id===fs.selN);
  if(n){const C=CN[n.type];h+='<b>'+C.n+'</b>';if(n.type==='ctl')h+='<label>マクロ名(トラックのエフェクト欄に表示)<input id="fsLbl" value="'+fsEsc(n.lbl)+'"></label>';
    for(const k in C.p)h+=rowFor(k,C.p[k],n.p[k]);
    if(n.type==='lfo'||n.type==='ctl')h+='<span class="fv">出力の「制御」端子を、変調したいパラメーター端子(オレンジの四角)へ繋ぎます。</span>';
    h+='<button id="fsDelN">このノードを削除</button>'}
  else if(fs.selE&&E.edges.some(x=>x.id===fs.selE))h+='<b>接続線</b><button id="fsDelE">この接続を削除</button>';
  else{h+='<b>エフェクト全体</b>'+rowFor('mix',[0,1,1,.01,'全体ミックス(新規追加時の初期値)'],E.mix)+'<label><span><input type="checkbox" id="fsOn" '+(E.on?'checked':'')+'> 試聴時ON</span></label><span class="fv">ノードをタップすると、パラメーターを編集できます。端子をタップ→別の端子をタップでも接続できます。</span>'}
  box.innerHTML=h;let pushed=false;
  box.querySelectorAll('[data-k],[data-n]').forEach(inp=>{const k=inp.dataset.k||inp.dataset.n,tgt=n?n.p:null;
    const set=v=>{v=+v;if(!isFinite(v))return;const sp=n?CN[n.type].p[k]:[0,1];v=Math.max(sp[0],Math.min(sp[1],v));if(!pushed){fsPush();pushed=true}
      if(n)n.p[k]=v;else E.mix=v;box.querySelectorAll('[data-k="'+k+'"],[data-n="'+k+'"]').forEach(o=>{if(o!==inp)o.value=v});
      const nd=document.querySelector('#fn_'+(n?n.id:'')+' .fb .fcol:nth-child(2)');cfxChanged(E.id,false,n?n.id:null)};
    inp.oninput=()=>set(inp.value);inp.onchange=()=>{pushed=false;if(n)fsRenderLite()}});
  const lb=$f('fsLbl');if(lb)lb.oninput=()=>{n.lbl=lb.value.slice(0,20);dirty();renderMx()};
  const dn=$f('fsDelN');if(dn)dn.onclick=()=>fsDelNode(n.id);const de=$f('fsDelE');if(de)de.onclick=()=>fsDelEdge(fs.selE);
  const on=$f('fsOn');if(on)on.onchange=()=>{E.on=on.checked;dirty();cfxRestartAud()}}
function fsRenderLite(){const keepN=fs.selN;fsRender();fs.selN=keepN}
function fsPush(){fs.ust.push(JSON.stringify(fs.cur));if(fs.ust.length>80)fs.ust.shift();fs.rst=[]}
function fsLoad(j){const o=JSON.parse(j),c=fs.cur;c.name=o.name;c.mix=o.mix;c.on=o.on;c.nodes=o.nodes;c.edges=o.edges;fs.selN=fs.selE=null;fsList();fsStruct()}
function fsUndo(){if(!fs.ust.length)return;fs.rst.push(JSON.stringify(fs.cur));fsLoad(fs.ust.pop())}
function fsRedo(){if(!fs.rst.length)return;fs.ust.push(JSON.stringify(fs.cur));fsLoad(fs.rst.pop())}
function fsStruct(){fsRender();cfxChanged(fs.cur.id,true)}
function cfxChanged(cid,struct,nid){dirty();if(struct)cfxRestartAud();
  for(const t of S.tracks)for(const e of (t.fx||[]))if(e.type==='custom'&&e.p&&e.p.cid===cid){const n=FXN.get(e);if(!n)continue;if(struct){if(n.ds)n.ds();FXN.delete(e)}else if(n.cu)n.cu(nid)}
  if(struct&&ctx)rebuildAll()}
async function fsAddNode(type){const E=fs.cur;if((type==='in'||type==='out')&&E.nodes.some(n=>n.type===type)){fsMsg(CN[type].n+'は1つだけ配置できます');return}
  if(E.nodes.length>=60){fsMsg('ノード数の上限(60)です');return}
  if(type==='crush'){try{initAudio();await ensureWL(ctx)}catch(er){fsMsg('AudioWorkletを使えないため Bitcrusher は追加できません: '+er.message);return}}
  fsPush();const r=wsR(),c=toW(r.left+r.width/2,r.top+r.height/2),p={};for(const k in CN[type].p)p[k]=CN[type].p[k][2];
  const n={id:uid(),type,x:Math.round(c.x-70+(Math.random()-.5)*60),y:Math.round(c.y-30+(Math.random()-.5)*60),p};if(type==='ctl')n.lbl='マクロ';E.nodes.push(n);fs.selN=n.id;fsStruct()}
function fsDelNode(id){fsPush();const E=fs.cur;E.nodes=E.nodes.filter(n=>n.id!==id);E.edges=E.edges.filter(e=>e.from!==id&&e.to!==id);fs.selN=null;fsStruct()}
function fsDelEdge(id){fsPush();fs.cur.edges=fs.cur.edges.filter(e=>e.id!==id);fs.selE=null;fsStruct()}
function fsConnect(a,b){if(a.d===b.d){fsMsg('出力端子と入力端子を接続してください');return}
  const o=a.d==='out'?a:b,i=a.d==='out'?b:a;if(o.id===i.id){fsMsg('同じノード同士は接続できません');return}
  if(o.k!==i.k){fsMsg('音声端子と制御端子は接続できません');return}
  const E=fs.cur,A=E.nodes.find(n=>n.id===o.id),B=E.nodes.find(n=>n.id===i.id),kind=A&&B&&edgeKind(A.type,o.pt,B.type,i.pt);
  if(!kind){fsMsg('この端子同士は接続できません');return}
  if(E.edges.some(x=>x.from===o.id&&x.fp===o.pt&&x.to===i.id&&x.tp===i.pt)){fsMsg('すでに接続されています');return}
  if(kind==='a'&&pathA(E.edges,i.id,o.id)){fsMsg('循環接続になるため接続できません');return}
  fsPush();E.edges.push({id:uid(),from:o.id,fp:o.pt,to:i.id,tp:i.pt});fsStruct()}
const ptInfo=el=>({id:el.closest('.fn').dataset.id,pt:el.dataset.pt,k:el.dataset.k,d:el.dataset.d});
function fsPend(info){document.querySelectorAll('.pt.pend').forEach(e=>e.classList.remove('pend'));fs.pend=info;
  if(info){const el=document.querySelector('#fn_'+info.id+' .pt[data-pt="'+info.pt+'"][data-d="'+info.d+'"]');if(el)el.classList.add('pend');fsMsg('接続先の端子をタップしてください')}}
fsWs.addEventListener('pointerdown',e=>{
  if(e.target.closest('.fdel')){const n=e.target.closest('.fn');if(n)fsDelNode(n.dataset.id);return}
  fsWs.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(ptrs.size===2){const[a,b]=[...ptrs.values()];gest={mode:'pinch',d:Math.hypot(a.x-b.x,a.y-b.y)||1,k:fs.v.k,cx:(a.x+b.x)/2,cy:(a.y+b.y)/2,vx:fs.v.x,vy:fs.v.y};return}
  if(ptrs.size>2)return;
  const pt=e.target.closest('.pt'),nd=e.target.closest('.fn'),eh=e.target.closest('.eh');
  if(pt){gest={mode:'wire',from:ptInfo(pt),sx:e.clientX,sy:e.clientY,x:e.clientX,y:e.clientY,moved:false};return}
  if(nd&&e.target.closest('.fh')){fsSelect(nd.dataset.id,null);const n=fs.cur.nodes.find(x=>x.id===nd.dataset.id);gest={mode:'move',n,sx:e.clientX,sy:e.clientY,ox:n.x,oy:n.y,moved:false,snap:JSON.stringify(fs.cur)};return}
  if(nd){fsSelect(nd.dataset.id,null);return}
  if(eh){fsSelect(null,eh.dataset.e);return}
  fsSelect(null,null);fsPend(null);gest={mode:'pan',sx:e.clientX,sy:e.clientY,vx:fs.v.x,vy:fs.v.y}});
fsWs.addEventListener('pointermove',e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});if(!gest)return;
  if(gest.mode==='pinch'){if(ptrs.size<2)return;const[a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1,cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,r=wsR(),nk=Math.max(.3,Math.min(2.5,gest.k*d/gest.d));
    fs.v.x=(cx-r.left)-(gest.cx-r.left-gest.vx)*nk/gest.k;fs.v.y=(cy-r.top)-(gest.cy-r.top-gest.vy)*nk/gest.k;fs.v.k=nk;applyV();fsEdges();return}
  if(gest.mode==='pan'){fs.v.x=gest.vx+e.clientX-gest.sx;fs.v.y=gest.vy+e.clientY-gest.sy;applyV();return}
  if(gest.mode==='move'){const dx=(e.clientX-gest.sx)/fs.v.k,dy=(e.clientY-gest.sy)/fs.v.k;if(!gest.moved){if(Math.hypot(dx,dy)*fs.v.k<3)return;gest.moved=true;fs.ust.push(gest.snap);fs.rst=[]}
    gest.n.x=Math.round(gest.ox+dx);gest.n.y=Math.round(gest.oy+dy);const el=$f('fn_'+gest.n.id);el.style.left=gest.n.x+'px';el.style.top=gest.n.y+'px';fsEdges();return}
  if(gest.mode==='wire'){gest.x=e.clientX;gest.y=e.clientY;if(Math.hypot(e.clientX-gest.sx,e.clientY-gest.sy)>6)gest.moved=true;fsEdges()}});
const fsUp=e=>{ptrs.delete(e.pointerId);if(!gest)return;const g=gest;if(g.mode==='pinch'){if(ptrs.size<2)gest=null;return}gest=null;
  if(g.mode==='move'&&g.moved)dirty();
  if(g.mode==='wire'){if(g.moved){const el=document.elementFromPoint(e.clientX,e.clientY),pt=el&&el.closest&&el.closest('.pt');if(pt)fsConnect(g.from,ptInfo(pt));else fsMsg('端子の上で指を離すと接続されます');fsPend(null);fsEdges()}
    else{if(fs.pend){const a=fs.pend;fsPend(null);if(a.id===g.from.id&&a.pt===g.from.pt&&a.d===g.from.d)return;fsConnect(a,g.from)}else fsPend(g.from)}}};
fsWs.addEventListener('pointerup',fsUp);fsWs.addEventListener('pointercancel',fsUp);
fsWs.addEventListener('wheel',e=>{e.preventDefault();zoomAt(e.clientX,e.clientY,fs.v.k*(e.deltaY<0?1.1:1/1.1))},{passive:false});
fsWs.addEventListener('contextmenu',e=>e.preventDefault());
$f('fsZm').onclick=()=>{const r=wsR();zoomAt(r.left+r.width/2,r.top+r.height/2,fs.v.k/1.2)};$f('fsZp').onclick=()=>{const r=wsR();zoomAt(r.left+r.width/2,r.top+r.height/2,fs.v.k*1.2)};$f('fsFit').onclick=fsFit;
$f('fsClose').onclick=fsClose;$f('fsUndo').onclick=fsUndo;$f('fsRedo').onclick=fsRedo;
$f('fsSel').onchange=e=>{fs.cur=S.cfx.find(x=>x.id===e.target.value)||fs.cur;fs.selN=fs.selE=null;fs.ust=[];fs.rst=[];fsList();fsRender();fsFit();cfxRestartAud()};
$f('fsName').oninput=e=>{fs.cur.name=(e.target.value||'マイエフェクト').slice(0,40);const o=$f('fsSel').selectedOptions[0];if(o)o.textContent=fs.cur.name;dirty()};
$f('fsNew').onclick=()=>{fs.cur=newCfx();fs.selN=fs.selE=null;fs.ust=[];fs.rst=[];fsList();fsRender();fsFit()};
$f('fsDup').onclick=()=>{const c=JSON.parse(JSON.stringify(fs.cur));c.id=uid();c.name=fs.cur.name+' (コピー)';const idm=new Map();c.nodes.forEach(n=>{const o=n.id;n.id=uid();idm.set(o,n.id)});c.edges.forEach(e=>{e.id=uid();e.from=idm.get(e.from);e.to=idm.get(e.to)});
  const cc=cfxClean(c);S.cfx.push(cc);dirty();fs.cur=cc;fs.ust=[];fs.rst=[];fsList();fsRender();fsFit()};
$f('fsDel').onclick=()=>{const E=fs.cur;if(!confirm('「'+E.name+'」を削除しますか?(トラックに追加済みの分も取り除かれます)'))return;
  for(const t of S.tracks){const had=(t.fx||[]).some(e=>e.type==='custom'&&e.p&&e.p.cid===E.id);if(had){for(const e of t.fx)if(e.type==='custom'&&e.p.cid===E.id){const n=FXN.get(e);if(n&&n.ds)n.ds();FXN.delete(e)}t.fx=t.fx.filter(e=>!(e.type==='custom'&&e.p&&e.p.cid===E.id));if(ctx&&CH.get(t))rebuild(t)}}
  S.cfx=S.cfx.filter(x=>x!==E);dirty();fsStopAud();fs.cur=S.cfx[0]||newCfx();fs.selN=fs.selE=null;fs.ust=[];fs.rst=[];fsList();fsRender();fsFit()};
$f('fsAdd').onclick=async()=>{const t=S.tracks[sel],E=fs.cur;if(cfxUsesWL(E)){try{initAudio();await ensureWL(ctx)}catch(er){fsMsg('AudioWorkletを使えないため追加できません: '+er.message);return}}
  pushUndo();t.fx=t.fx||[];t.fx.push({id:uid(),type:'custom',p:{mix:E.mix,cid:E.id},on:true});if(ctx)rebuild(t);dirty();fsMsg('トラック「'+t.name+'」のエフェクト欄に追加しました')};
$f('fsExp').onclick=()=>dl((fs.cur.name.replace(/[^\w\-ぁ-んァ-ヶ一-龠]/g,'_')||'effect')+'.json',JSON.stringify({kind:'daw-custom-effect',ver:1,effect:fs.cur},null,1),'application/json');
$f('fsImp').onclick=()=>$f('fsF').click();
$f('fsF').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const o=JSON.parse(await f.text()),raw=o&&o.kind==='daw-custom-effect'?o.effect:o;if(!raw||!Array.isArray(raw.nodes))throw new Error('自作エフェクトのJSONではありません');
    raw.id=uid();const c=cfxClean(raw);if(!c||!c.nodes.length)throw new Error('有効なノードがありません');S.cfx.push(c);dirty();fs.cur=c;fs.selN=fs.selE=null;fs.ust=[];fs.rst=[];fsList();fsRender();fsFit();
    fsMsg('読み込みました: '+c.name+(c.nodes.length!==(Array.isArray(raw.nodes)?raw.nodes.length:0)||c.edges.length!==(Array.isArray(raw.edges)?raw.edges.length:0)?'(無効なノード・接続は取り除きました)':''))}
  catch(er){fsMsg('読み込み失敗: '+er.message);alert('自作エフェクトを読み込めませんでした: '+er.message)}};
// ---- 試聴(通常再生と同じ mkFx 経路で処理) ----
function fsStopAud(){const a=fs.aud;fs.aud=null;if(!a)return;try{a.src.stop()}catch(e){}try{a.n.ds()}catch(e){}try{a.g.disconnect()}catch(e){}}
async function fsAud(kind){fsStopAud();try{initAudio();if(cfxUsesWL(fs.cur))await ensureWL(ctx)}catch(er){fsMsg('AudioWorkletを使えません: '+er.message);return}
  const sr=ctx.sampleRate,len=sr*2,buf=ctx.createBuffer(1,len,sr),d=buf.getChannelData(0);
  if(kind==='n'){for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*.35}
  else{const nt=[130.8,164.8,196,261.6,196,164.8,130.8,98];for(let k=0;k<8;k++){const f=nt[k],s0=Math.floor(k*len/8),n=Math.floor(len/8);for(let i=0;i<n;i++){const t=i/sr;d[s0+i]+=((((f*t)%1)*2-1)*.5)*Math.exp(-t*5);if(i<sr*.03)d[s0+i]+=(Math.random()*2-1)*.3*(1-i/(sr*.03))}}}
  const src=ctx.createBufferSource();src.buffer=buf;src.loop=true;const n=mkFx('custom',{mix:fs.cur.mix,cid:fs.cur.id}),g=ctx.createGain();g.gain.value=.5;if(!fs.cur.on)n.bp(true);
  src.connect(n.I);n.O.connect(g);g.connect(master);src.start();fs.aud={src,n,g,kind}}
function cfxRestartAud(){if(fs.aud){const k=fs.aud.kind;fsAud(k)}}
$f('fsAudA').onclick=()=>fsAud('a');$f('fsAudN').onclick=()=>fsAud('n');$f('fsStop').onclick=fsStopAud;
addEventListener('keydown',e=>{const o=$f('fxs');if(!o||o.hidden)return;const tg=e.target.tagName;
  if(e.key==='Escape'){if(DD.openNow())return;fsClose();e.stopImmediatePropagation();return}
  if(tg==='INPUT'||tg==='SELECT'||tg==='TEXTAREA')return;const k=(e.key||'').toLowerCase();
  if((e.ctrlKey||e.metaKey)&&(k==='z'||k==='y')){e.preventDefault();e.stopImmediatePropagation();(k==='y'||e.shiftKey)?fsRedo():fsUndo();return}
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.stopImmediatePropagation();if(fs.selN)fsDelNode(fs.selN);else if(fs.selE)fsDelEdge(fs.selE);return}
  if(e.code==='Space')e.stopImmediatePropagation()},true);
/* ---------- パネルの出し入れ(編集エリアを広く使う) ---------- */
const PN={tr:['トラック欄','aside'],tb:['ツールバー','.bar2'],mx:['ミキサー','#mx'],vl:['ベロシティ','#vlw'],al:['音声レーン','#alw']};
let pnState={tr:true,tb:true,mx:true,vl:true,al:true},pnPrev=null;
try{const sv=JSON.parse(localStorage.getItem('daw-panels')||'null');if(sv&&typeof sv==='object')for(const k in pnState)if(typeof sv[k]==='boolean')pnState[k]=sv[k]}catch(_){}
try{if(!localStorage.getItem('daw-panels')&&matchMedia('(max-width:700px)').matches){pnState.tr=false;pnState.mx=false;pnState.vl=false;pnState.al=false}}catch(_){} // 初回かつ狭い画面: 編集エリアを広く(ドックから出せる)
function applyPanels(){for(const k in PN){const show=pnState[k];document.querySelectorAll(PN[k][1]).forEach(el=>el.classList.toggle('hid',!show));
    const b=document.querySelector('#dock [data-pn="'+k+'"]');if(b){b.classList.toggle('on',show);b.dataset.tip=PN[k][0]+(show?'をしまう':'を出す');b.setAttribute('aria-label',b.dataset.tip)}}
  const all=Object.values(pnState).every(v=>!v);const fb=$('pnFocus');if(fb){fb.classList.toggle('on',all);fb.querySelector('.lb').textContent=all?'戻す':'集中';fb.dataset.tip=all?'パネルを元に戻す':'すべてのパネルをしまう(集中)';fb.setAttribute('aria-label',fb.dataset.tip)}
  try{localStorage.setItem('daw-panels',JSON.stringify(pnState))}catch(_){}
  draw()}
document.querySelectorAll('#dock [data-pn]').forEach(b=>b.onclick=()=>{pnState[b.dataset.pn]=!pnState[b.dataset.pn];pnPrev=null;applyPanels()});
$('pnFocus').onclick=()=>{const all=Object.values(pnState).every(v=>!v);
  if(all){pnState=Object.assign({tr:true,tb:true,mx:true,vl:true,al:true},pnPrev||{});pnPrev=null}
  else{pnPrev=Object.assign({},pnState);for(const k in pnState)pnState[k]=false}applyPanels()};
/* ---------- SoundFontライブラリ ---------- */
const LIB={folders:[],files:new Map(),pfav:new Set(),order:'name',selFile:null,selFolder:null,q:'',favOnly:false,autoStore:true,limit:200,log:[],open:new Set(),tgt:-1};
let LIBVER=0,libT=null;const SFRC=new WeakMap();
const MB=n=>(n/1048576).toFixed(n>=10485760?0:1)+'MB';
/* ================= SF2エンジン(巨大SF2でも弱い端末で落ちないための仕組み) =================
   ・ファイル全体はメモリに載せない。Blob(ディスク上)のまま、曲データ(pdta)だけ読む
   ・音のサンプルは「曲で実際に使う分だけ」1個ずつ読み込み・変換する(順番に、UIに処理を返しながら)
   ・変換済みサンプルの合計に上限(端末のメモリに合わせて自動)を設け、古い/使っていないものから自動で解放
   ・曲が使うサンプルは「固定」して解放されない。読み込み中は再生開始を待つ(書き出しも同様)          */
const yieldUI=()=>new Promise(r=>setTimeout(r,0));
let libRT=0;function libRenderSoon(){if(libRT)return;libRT=setTimeout(()=>{libRT=0;try{libRender()}catch(_){}},150)}
const PIANO_EMBED=new URLSearchParams(location.search).get('pianoEmbed')==='1';
const SF_LAZY=PIANO_EMBED; // ピアノロール窓は、再生/書き出し/試し聴きのときだけ読む(本体と二重にメモリを使わない)
const SFBUD=(()=>{let dm=+navigator.deviceMemory||0;if(!dm)dm=(window.matchMedia&&matchMedia('(pointer:coarse)').matches)?2:4;return Math.max(96,Math.min(320,dm*64))*1048576})();
const SFHARD=SFBUD*1.5; // 絶対上限: 固定(pin)された音色でもこれを超えて展開しない(超えるとメモリ不足でデバイスごと落ちるため)
let SFWARN2=0;
const SFQ=[],SFLIVE=[];let SFBUSY=0,SFTICK=0,SFMEM=0,SFWARN=0,SFLY=0,SFSHOW=0,SFPW=null,SFSKIP=false,WT=null,WLAST=0,WDIRTY=false;
const sfPending=()=>SFQ.length+SFBUSY;
// Blobから、内容で同一性を判定(ファイル名に依存しない)。従来の sfFp と同じ結果になる(既存の登録とIDが一致): サイズ+先頭/末尾/等間隔サンプルのハッシュ
async function sfFpBlob(blob){const n=blob.size;let h1=2166136261>>>0,h2=5381>>>0;const mx=b=>{h1^=b;h1=Math.imul(h1,16777619)>>>0;h2=(Math.imul(h2,33)+b)>>>0};
  const rd=async(o,e)=>new Uint8Array(await blob.slice(o,e).arrayBuffer());
  for(let k=0;k<4;k++)mx((n>>>(k*8))&255);const A=Math.min(n,65536);
  for(const x of await rd(0,A))mx(x);
  for(const x of await rd(Math.max(A,n-65536),n))mx(x);
  const st=Math.max(1,Math.floor(n/4096)),pos=[];for(let i=A;i<n-65536;i+=st)pos.push(i);
  for(let k=0;k<pos.length;k+=256){const part=await Promise.all(pos.slice(k,k+256).map(o=>blob.slice(o,o+1).arrayBuffer()));for(const x of part)mx(new Uint8Array(x)[0]);await yieldUI()}
  return h1.toString(16).padStart(8,'0')+h2.toString(16).padStart(8,'0')+n.toString(16)}
// 保存は File/Blob のまま(ブラウザがディスクへ直接書く)。ArrayBufferの複製でメモリが倍になるのを避ける。小さいファイルだけ旧方式で再挑戦
async function idbPutSrc(id,blob){try{await idbS('sfb','put',id,blob)}catch(e){if(blob.size<64*1048576)await idbS('sfb','put',id,await blob.arrayBuffer());else throw e}}
function sfEnqueue(sf,i,hi){const s=sf.samples[i];if(!s||s.buf!==undefined||s.q)return;s.q=1;if(hi)SFQ.unshift({sf,i});else SFQ.push({sf,i});sfPump()}
// 変換済みが上限を超えるときは、固定されていないもののうち一番古いものから解放
function sfEvict(need){let g=0;while(SFMEM+need>SFBUD&&g++<5000){let bk=-1,bl=Infinity;
  for(let k=0;k<SFLIVE.length;k++){const e=SFLIVE[k],s=e.sf.samples[e.i];if(s.pin||!s.buf)continue;if(s.lu<bl){bl=s.lu;bk=k}}
  if(bk<0)break;const e=SFLIVE[bk],s=e.sf.samples[e.i];SFMEM-=s.buf.length*4;s.buf=undefined;SFLIVE.splice(bk,1)}}
function sfDrop(sf){for(let k=SFLIVE.length-1;k>=0;k--){const e=SFLIVE[k];if(e.sf!==sf)continue;const s=sf.samples[e.i];if(s.buf)SFMEM-=s.buf.length*4;s.buf=undefined;SFLIVE.splice(k,1)}}
async function sfDecode(sf,i,s){const n=s.end-s.start;
  if(n<8||sf.smplOff+s.end*2>sf.size){s.buf=null;return}
  sfEvict(n*4);if(SFMEM+n*4>SFHARD){s.buf=null;if(!SFWARN2){SFWARN2=1;libLog('音色データがメモリの上限('+MB(SFHARD)+')に達したため、一部の音色を読み込みませんでした。使う音色を減らすか、使っていないSF2を解放してください','warn')}return}
  const raw=await sf.blob.slice(sf.smplOff+s.start*2,sf.smplOff+s.end*2).arrayBuffer(); // このサンプル分だけをディスクから読む
  if(!sf.alive)return;if(raw.byteLength<n*2){s.buf=null;return}
  sfEvict(n*4);
  const rate=Math.max(8000,Math.min(96000,s.rate||44100));let ab;
  try{ab=new AudioBuffer({numberOfChannels:1,length:n,sampleRate:rate})}catch(e){if(!ctx)throw e;ab=ctx.createBuffer(1,n,rate)}
  let l8=null; // 24bit SF2(sm24)の下位8bit。あれば16bitより細かい精度で読む
  if(sf.sm24Off>=0&&sf.sm24Len>=s.end){try{const r8=await sf.blob.slice(sf.sm24Off+s.start,sf.sm24Off+s.end).arrayBuffer();if(r8.byteLength>=n)l8=new Uint8Array(r8)}catch(e){}if(!sf.alive)return}
  const d=ab.getChannelData(0),i16=new Int16Array(raw,0,n);
  for(let j0=0;j0<n;j0+=1048576){const j1=Math.min(n,j0+1048576);for(let j=j0;j<j1;j++)d[j]=l8?(i16[j]*256+l8[j])/8388608:i16[j]/32768;if(j1<n)await yieldUI()}
  if(!sf.alive)return;
  s.buf=ab;s.lu=++SFTICK;SFMEM+=n*4;SFLIVE.push({sf,i});
  if(SFMEM>SFBUD&&!SFWARN){SFWARN=1;libLog('この曲で使う音色データが約'+MB(SFMEM)+'あり、この端末の目安('+MB(SFBUD)+')を超えています。動作が重い場合は、使う音色を減らしてください','warn')}}
function sfProg(done){const st=$('st');if(!st)return;if(done){if(SFSHOW){SFSHOW=0;st.textContent='音源の準備ができました'}return}if(SFQ.length>=6||SFSHOW){SFSHOW=1;st.textContent='音源を準備中… 残り'+SFQ.length+'個'}}
async function sfPump(){if(SFBUSY)return;SFBUSY=1;
  try{while(SFQ.length){const q=SFQ.shift(),s=q.sf.samples[q.i];if(!s)continue;
      if(!q.sf.alive||s.buf!==undefined){s.q=0;continue}
      try{await sfDecode(q.sf,q.i,s)}catch(e){s.buf=null;if(!s.err){s.err=1;console.warn('SF2 sample',e)}}
      s.q=0;sfProg();if(performance.now()-SFLY>12){await yieldUI();SFLY=performance.now()}}}
  finally{SFBUSY=0}
  if(SFQ.length)return sfPump();sfProg(true)}
// 曲の中で実際に鳴るキー/強さに合うサンプルだけを割り出す
function sfUsedSamples(t,R){const used=new Set(),seen=new Set(),zs=R.sf.zones(R.pr);
  for(const e of songNotes()){if(e.t!==t)continue;const k=e.p*128+e.v;if(seen.has(k))continue;seen.add(k);
    for(const z of zs){if(e.p<z.klo||e.p>z.khi||e.v<z.vlo||e.v>z.vhi)continue;used.add(z.si)}}
  return used}
function warmTracks(force){try{if(EMBED_AUTO)return;if(SF_LAZY&&!force)return;if(force&&!WDIRTY&&Date.now()-WLAST<1500)return;WLAST=Date.now();WDIRTY=false;
  const need=new Map();
  for(const t of S.tracks){if(!t.sf)continue;const R=sfRes(t);if(!R)continue;let st=need.get(R.sf);if(!st)need.set(R.sf,st=new Set());for(const i of sfUsedSamples(t,R))st.add(i)}
  for(const f of LIB.files.values())if(f.sf)for(const s of f.sf.samples)s.pin=0;
  for(const [sf,st] of need)for(const i of st){sf.samples[i].pin=1;sfEnqueue(sf,i,false)}
  sfProg()}catch(e){console.warn('warm',e)}}
function warmSoon(){WDIRTY=true;clearTimeout(WT);WT=setTimeout(()=>warmTracks(),300)}
function sfWaitFor(list){return new Promise(res=>{const t0=Date.now(),iv=setInterval(()=>{if(list.every(s=>s.buf!==undefined)||Date.now()-t0>8000){clearInterval(iv);res()}},40)})}
// 試し聴き: 必要なサンプルがまだなら、先に読み込んでから鳴らす(最初の1回が無音になるのを防ぐ)
function sfPreview(t,p,v,d){initAudio();const R=t.sf?sfRes(t):null;
  if(!R){voice(t,p,v,ctx.currentTime,d);return}
  const miss=[];for(const z of R.sf.zones(R.pr)){if(p<z.klo||p>z.khi||v<z.vlo||v>z.vhi)continue;const s=R.sf.samples[z.si];if(s&&s.buf===undefined){miss.push(s);sfEnqueue(R.sf,z.si,true)}}
  if(!miss.length){voice(t,p,v,ctx.currentTime,d);return}
  sfWaitFor(miss).then(()=>voice(t,p,v,ctx.currentTime,d))}
// 再生開始: 必要な音色データがまだ読み込み中なら、終わるまで待ってから始める(もう一度押すと取り消し)
function sfWaitStart(go){if(SFSKIP){SFSKIP=false;return false}
  if(SFPW){clearInterval(SFPW);SFPW=null;const st=$('st');if(st)st.textContent='';return true}
  warmTracks(true);if(!sfPending())return false;
  const t0=Date.now();SFPW=setInterval(()=>{const st=$('st');
    if(!sfPending()||Date.now()-t0>30000){clearInterval(SFPW);SFPW=null;SFSKIP=true;try{go()}finally{SFSKIP=false}}
    else if(st)st.textContent='音源を準備中… 残り'+(SFQ.length+SFBUSY)+'個(もう一度押すと取り消し)'},150);
  return true}
async function sfEnsureAll(){WDIRTY=true;warmTracks(true);const t0=Date.now();while(sfPending()&&Date.now()-t0<180000)await new Promise(r=>setTimeout(r,80))}
async function idbS(store,op,key,val){const db=await dbp;return new Promise((res,rej)=>{const st=db.transaction(store,op==='get'?'readonly':'readwrite').objectStore(store),r=op==='get'?st.get(key):op==='del'?st.delete(key):st.put(val,key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
const libEntry=o=>Object.assign({id:'',name:'',dn:'',size:0,folder:null,fav:false,stored:false,added:Date.now(),sf:null,state:'unloaded',err:''},o);
function libAttach(f,sf){sf.pmap=new Map(sf.presets.map(p=>[p.b+':'+p.p,p]));f.sf=sf;f.state='loaded';f.err='';LIBVER++}
function libMem(f){if(!f.sf)return 0;let d=0;for(const s of f.sf.samples)if(s.buf)d+=s.buf.length*4;return (f.sf.meta||0)+d}
function sfRes(t){const q=t.sf;if(!q)return null;const c=SFRC.get(t);if(c&&c.v===LIBVER&&c.k===q)return c.r;
  let f=null;if(q.f)f=LIB.files.get(q.f)||null;else{const all=[...LIB.files.values()];f=all.find(x=>x.sf&&x.name===S.sf2)||all.find(x=>x.sf)||null}
  let r=null;if(f&&f.sf){const pr=f.sf.pmap.get(q.b+':'+q.p);if(pr)r={sf:f.sf,pr,file:f}}SFRC.set(t,{v:LIBVER,k:q,r});return r}
function sfParse(v){const a=v.split('|'),fl=LIB.files.get(a[0]),pr=fl&&fl.sf&&fl.sf.pmap.get(a[1]+':'+a[2]);return{f:a[0],b:+a[1],p:+a[2],n:pr?pr.name:'',fn:fl?(fl.dn||fl.name):''}}
function libBindLegacy(){let ch=false;for(const t of S.tracks){const q=t.sf;if(!q||q.f)continue;const all=[...LIB.files.values()],f=all.find(x=>x.sf&&x.name===S.sf2)||all.find(x=>x.sf);if(!f)continue;
    const pr=f.sf.pmap.get(q.b+':'+q.p);if(!pr)continue;t.sf={f:f.id,b:q.b,p:q.p,n:pr.name,fn:f.dn||f.name};ch=true}if(ch)dirty()}
const libFolderList=()=>LIB.order==='name'?[...LIB.folders].sort((a,b)=>a.name.localeCompare(b.name,'ja')):LIB.folders.slice();
const libFilesIn=fid=>[...LIB.files.values()].filter(f=>(f.folder||null)===fid).sort(LIB.order==='name'?(a,b)=>(a.dn||a.name).localeCompare(b.dn||b.name,'ja'):(a,b)=>a.added-b.added);
function libSorted(){const o=[];for(const fo of libFolderList())o.push(...libFilesIn(fo.id));o.push(...libFilesIn(null));return o}
function libRows(q,fileId,favOnly){const toks=String(q||'').trim().toLowerCase().split(/\s+/).filter(Boolean),rows=[];
  const add=F=>{if(!F||!F.sf)return;const FO=LIB.folders.find(x=>x.id===F.folder);
    for(const p of F.sf.presets){const key=F.id+'|'+p.b+'|'+p.p;if(favOnly&&!LIB.pfav.has(key))continue;
      if(toks.length){const hay=(p.name+' '+F.name+' '+(F.dn||'')+' '+(FO?FO.name:'')+' '+p.b+':'+p.p).toLowerCase();if(!toks.every(x=>hay.includes(x)))continue}rows.push({F,FO,p,key})}};
  if(toks.length)for(const F of libSorted())add(F);else add(LIB.files.get(fileId));return rows}
function libFolderName(n,ex){n=String(n||'').trim();if(!n)return'フォルダー名を入力してください';if(n.length>30)return'フォルダー名は30文字以内にしてください';
  if(LIB.folders.some(x=>x.id!==ex&&x.name.toLowerCase()===n.toLowerCase()))return'同じ名前のフォルダーがあります';return null}
function libMeta(){return{v:1,folders:LIB.folders,files:[...LIB.files.values()].map(f=>({id:f.id,name:f.name,dn:f.dn,size:f.size,folder:f.folder,fav:f.fav,stored:f.stored,added:f.added})),pfav:[...LIB.pfav],order:LIB.order,autoStore:LIB.autoStore,open:[...LIB.open]}}
function libApplyMeta(o){if(!o||typeof o!=='object')return;LIB.folders=(Array.isArray(o.folders)?o.folders:[]).filter(x=>x&&x.id&&x.name).map(x=>({id:String(x.id),name:String(x.name).slice(0,30)}));
  const fids=new Set(LIB.folders.map(x=>x.id));LIB.files=new Map();
  for(const x of (Array.isArray(o.files)?o.files:[])){if(!x||!x.id)continue;LIB.files.set(String(x.id),libEntry({id:String(x.id),name:String(x.name||''),dn:String(x.dn||x.name||''),size:+x.size||0,folder:fids.has(x.folder)?x.folder:null,fav:!!x.fav,stored:!!x.stored,added:+x.added||0}))}
  LIB.pfav=new Set(Array.isArray(o.pfav)?o.pfav.map(String):[]);if(o.order==='folder'||o.order==='name')LIB.order=o.order;LIB.autoStore=o.autoStore!==false;LIB.open=new Set(Array.isArray(o.open)?o.open:[])}
function libSave(){clearTimeout(libT);libT=setTimeout(async()=>{try{await idbS('sfl','put','meta',JSON.stringify(libMeta()))}catch(e){libLog('ライブラリ情報を保存できませんでした: '+e.message,'err')}},300)}
function libLog(m,c){const L={msg:m,cls:c||''};LIB.log.unshift(L);if(LIB.log.length>40)LIB.log.length=40;if(!$f('sfl').hidden)libRenderLog();return L}
async function libAddFiles(files){
  for(const file of files){const L=libLog(file.name+': 読み込み中…');
    try{if(!/\.(sf2|sf3)$/i.test(file.name))throw new Error('SF2ファイルではありません(拡張子)');if(file.size>2*1073741824)throw new Error('ファイルが大きすぎます(2GB超)');
      L.msg=file.name+': 確認中…';libRenderSoon();const id=await sfFpBlob(file);let ent=LIB.files.get(id);
      if(ent&&ent.sf){L.msg=file.name+': 重複 — すでに「'+(ent.dn||ent.name)+'」として登録済みです(追加しませんでした)';L.cls='warn';libRenderLog();continue}
      const sf=await parseSF2(file,x=>{L.msg=file.name+': 解析中 '+Math.round(x*100)+'%';libRenderSoon()});if(!sf.presets.length)throw new Error('プリセットがありません');
      const re=!!ent;if(!ent){ent=libEntry({id,name:file.name,dn:file.name,size:file.size,folder:LIB.selFolder});LIB.files.set(id,ent)}else ent.name=file.name;
      libAttach(ent,sf);ent.src=file;let note='';
      if(LIB.autoStore&&!ent.stored){try{L.msg=file.name+': ブラウザに保存中…(大きいファイルは時間がかかります)';libRenderSoon();await idbPutSrc(id,file);ent.stored=true;try{const sb=await idbS('sfb','get',id);if(sb instanceof Blob&&sb.size===file.size){sf.setBlob(sb);ent.src=sb}}catch(_){}if(navigator.storage&&navigator.storage.persist)navigator.storage.persist()}catch(e){note=' ※ブラウザへの保存に失敗('+(e.name||e.message)+')。次回は再選択が必要です'}}
      L.msg=file.name+': '+(re?'再接続しました':'追加しました')+' — '+sf.presets.length+'プリセット / '+MB(file.size)+(ent.stored?' / ブラウザに保存済み':' / 保存なし(再起動後は再選択が必要)')+note;L.cls=note?'warn':'ok';
      if(!S.sf2)S.sf2=file.name;LIB.selFile=ent.id;
      const t=S.tracks[sel];if(t&&!t.sf){const pr=sf.pmap.get('0:0')||sf.presets[0];t.sf={f:id,b:pr.b,p:pr.p,n:pr.name,fn:ent.dn||ent.name};dirty()}
      libBindLegacy();renderTracks();warmTracks();libSave();setTimeout(()=>libAnnounce(ent),800)}
    catch(e){L.msg=file.name+': 失敗 — '+e.message;L.cls='err'}
    libRender();await yieldUI()}
  libSave()}
const LOADP=new Map();
function libLoadStored(f){if(f.sf)return Promise.resolve();let p=LOADP.get(f.id);if(p)return p;
  p=(async()=>{f.state='loading';f.prog=0;if(f.size>256*1048576)libLog((f.dn||f.name)+': 大きいSF2('+MB(f.size)+')を読み込みます。解析のみで、音色データは必要な分だけ後から展開します','warn');libRender();
    try{let raw=await idbS('sfb','get',f.id);if(!raw){f.stored=false;throw new Error('ブラウザ内に保存データがありません。SF2を再選択してください')}
      if(!(raw instanceof Blob)){ // 旧形式(ArrayBuffer)で保存されたもの: Blobにして保存し直す(以後はディスク上のまま扱える)
        const b=new Blob([raw]);raw=b;idbPutSrc(f.id,b).then(()=>idbS('sfb','get',f.id)).then(sb=>{if(sb instanceof Blob&&f.sf&&sb.size===b.size)f.sf.setBlob(sb)}).catch(()=>{})}
      const sf=await parseSF2(raw,x=>{f.prog=x;libRenderSoon()});raw=null;libAttach(f,sf);f.prog=1;f.errT=0;libAnnounce(f)}
    catch(e){f.state='unloaded';f.err=e.message;f.errT=Date.now();libLog((f.dn||f.name)+': '+e.message,'err')}
    finally{LOADP.delete(f.id)}libRender()})();
  LOADP.set(f.id,p);return p}
function libNeedIds(){const ids=new Set(S.tracks.filter(t=>t.sf&&t.sf.f).map(t=>t.sf.f));
  if(S.tracks.some(t=>t.sf&&!t.sf.f)){const f=[...LIB.files.values()].find(x=>x.name===S.sf2&&x.stored);if(f)ids.add(f.id)}return ids}
// 他のウィンドウ/タブで追加・保存されたSF2の登録情報を、必要なものだけ取り込む
async function libMergeMeta(ids){try{const m=await idbS('sfl','get','meta');if(!m)return false;const o=JSON.parse(m),arr=Array.isArray(o.files)?o.files:[];let ch=false;
    for(const x of arr){if(!x||!x.id)continue;const id=String(x.id),cur=LIB.files.get(id);
      if(!cur){if(!ids.has(id))continue;const fo=LIB.folders.some(y=>y.id===x.folder)?x.folder:null;
        LIB.files.set(id,libEntry({id,name:String(x.name||''),dn:String(x.dn||x.name||''),size:+x.size||0,folder:fo,fav:!!x.fav,stored:!!x.stored,added:+x.added||0}));ch=true}
      else if(!cur.stored&&x.stored){cur.stored=true;ch=true}}
    return ch}catch(e){return false}}
/* SF2の「登録情報」と「音源本体の読み込み」は別。
   ・起動時・プロジェクトを開いたとき・タブ切替時に、SF2本体は自動で読み込まない(約500MBのSF2でもクラッシュさせないため)
   ・本体の読み込みは、ユーザーが「読み込む」「使用中のSF2を読み込む」を押したときだけ行う
   ・未読み込みのSF2をトラックが指していてもプロジェクトは開ける(読み込むまでは内蔵シンセで鳴る) */
let METAT=0;
async function libSyncProject(){ // 登録情報だけを同期する軽い処理(SF2本体は読み込まない)
  if(typeof EMBED_AUTO!=='undefined'&&EMBED_AUTO)return;
  try{const ids=libNeedIds();
    if(Date.now()-METAT>1200&&[...ids].some(id=>{const f=LIB.files.get(id);return !f||(!f.sf&&!f.stored)})){METAT=Date.now();await libMergeMeta(ids)}
    libBindLegacy()}
  catch(e){console.warn('SF2 sync',e)}}
function libReportUnloaded(){ // プロジェクトが使うSF2のうち未読み込みのものを状態表示で知らせる(読み込みはしない)
  try{const ids=[...libNeedIds()],u=ids.filter(id=>{const f=LIB.files.get(id);return !f||!f.sf}).length;
    if(u>0&&!playing)$('st').textContent='このプロジェクトのSF2('+u+'件)は未読み込みです。SF2ライブラリの「使用中のSF2を読み込む」で読み込めます(それまでは内蔵シンセで鳴ります)'}catch(_){}}
async function libLoadUsed(){ // ユーザー操作: プロジェクトで使うSF2を1ファイルずつ読み込む
  await libSyncProject();let ok=0,ng=0,miss=0;
  for(const id of libNeedIds()){const f=LIB.files.get(id);if(!f){miss++;continue}if(f.sf)continue;
    if(!f.stored){ng++;libLog((f.dn||f.name)+': ブラウザに保存されていません。「SF2追加」で同じファイルを選び直してください','warn');continue}
    await libLoadStored(f);if(f.sf)ok++;else ng++}
  libBindLegacy();LIBVER++;renderTracks();warmTracks();libRender();libSave();
  libLog('使用中のSF2を読み込みました: 成功'+ok+'件'+(ng?' / 失敗'+ng+'件':'')+(miss?' / 未登録'+miss+'件':''),ng||miss?'warn':'ok')}
async function libEnsureForProject(){await libSyncProject();libBindLegacy();LIBVER++;renderTracks();libRender();warmTracks();libReportUnloaded()}
addEventListener('focus',()=>{libSyncProject().catch(()=>{})});
/* ---- ピアノロール窓(別インスタンス)との読み込み状態の共有 ----
   ユーザーが親画面でSF2を読み込んだ後にだけ、ピアノロール窓も同じSF2を読み込む(起動時の自動読み込みはしない) */
let SFCH=null;
try{if(!EMBED_AUTO&&typeof BroadcastChannel!=='undefined')SFCH=new BroadcastChannel('bgm-notpc-sf-state-v1')}catch(_){SFCH=null}
function libAnnounce(f){try{if(SFCH&&!PIANO_EMBED&&f&&f.sf)SFCH.postMessage({t:'loaded',id:f.id})}catch(_){}}
function libAnnounceUnload(id){try{if(SFCH&&!PIANO_EMBED)SFCH.postMessage({t:'unloaded',id})}catch(_){}}
function libSfFollowInit(){
  if(!SFCH)return;
  SFCH.onmessage=async e=>{const m=e.data;if(!m||(m.t!=='hello'&&typeof m.id!=='string'))return;
    if(!PIANO_EMBED){if(m.t==='hello')for(const f of LIB.files.values())libAnnounce(f);return}
    if(m.t==='loaded'){let f=LIB.files.get(m.id);if(!f||!f.stored){await libMergeMeta(new Set([m.id]));f=LIB.files.get(m.id)}
      if(f&&!f.sf&&f.stored){await libLoadStored(f);renderTracks()}}
    else if(m.t==='unloaded'){const f=LIB.files.get(m.id);if(f&&f.sf){f.sf.free();f.sf=null;f.state='unloaded';LIBVER++;renderTracks()}}};
  if(PIANO_EMBED){try{SFCH.postMessage({t:'hello'})}catch(_){}}}
async function libInit(){try{const m=await idbS('sfl','get','meta');if(m)libApplyMeta(JSON.parse(m))}catch(e){libLog('ライブラリ情報を読み込めませんでした: '+e.message,'err')}await libEnsureForProject();libSfFollowInit()}
function libUnload(f){const used=S.tracks.filter(t=>t.sf&&t.sf.f===f.id).map(t=>t.name);
  if(used.length&&!confirm('トラック('+used.join(', ')+')がこのSF2を使っています。解放すると、読み込み直すまで内蔵シンセで鳴ります。続けますか?'))return;
  if(f.sf)f.sf.free();f.sf=null;f.state='unloaded';LIBVER++;libAnnounceUnload(f.id);renderTracks();libRender()}
async function libUnreg(f){if(!confirm('「'+(f.dn||f.name)+'」をライブラリから登録解除します。\n(元のSF2ファイルは削除されません)'))return;
  let del=false;if(f.stored)del=confirm('このブラウザ内に保存したSF2のコピーも削除しますか?\nOK=コピーも削除 / キャンセル=コピーは残して登録だけ解除');
  if(del){try{await idbS('sfb','del',f.id)}catch(e){libLog('保存データを削除できませんでした: '+e.message,'err')}}
  const used=S.tracks.filter(t=>t.sf&&t.sf.f===f.id).map(t=>t.name);if(f.sf)f.sf.free();libAnnounceUnload(f.id);LIB.files.delete(f.id);if(LIB.selFile===f.id)LIB.selFile=null;LIBVER++;
  if(used.length)libLog('注意: トラック('+used.join(', ')+')がこのSF2を参照しています。再追加するまで内蔵シンセで鳴ります','warn');libLog('登録解除しました: '+(f.dn||f.name)+(f.stored&&!del?'(保存データは残してあります)':''),'ok');libSave();renderTracks();libRender()}
async function libStore(f,on){try{if(on){if(!f.sf||!f.sf.blob)throw new Error('先にSF2を読み込んでください');await idbPutSrc(f.id,f.src||f.sf.blob);f.stored=true;libLog('ブラウザに保存しました: '+(f.dn||f.name),'ok')}
    else{if(!confirm('ブラウザ内に保存したコピーを削除します(登録と、元のファイルは残ります)。よろしいですか?'))return;await idbS('sfb','del',f.id);f.stored=false;libLog('保存データを削除しました: '+(f.dn||f.name),'ok')}}
  catch(e){libLog('保存操作に失敗: '+(e.name||'')+' '+e.message,'err')}libSave();libRender()}
function libMove(fid,folder){const f=LIB.files.get(fid);if(!f)return;f.folder=folder||null;if(folder)LIB.open.add(folder);libSave();renderTracks();libRender()}
function libAssign(fid,b,p){const f=LIB.files.get(fid),pr=f&&f.sf&&f.sf.pmap.get(b+':'+p);if(!pr)return;const ti=(LIB.tgt>=0&&S.tracks[LIB.tgt])?LIB.tgt:sel,t=S.tracks[ti];if(!t)return;
  pushUndo();t.sf={f:fid,b,p,n:pr.name,fn:f.dn||f.name};if(!S.sf2)S.sf2=f.name;dirty();renderTracks();warmTracks();libLog('トラック「'+t.name+'」に設定: '+(f.dn||f.name)+' / '+pr.name,'ok');libRender()}
const AUDT={sf:null,vol:.85,mute:false,solo:false,wave:'sine',cut:6000,pan:0,fx:[],id:'__aud'};
function libAud(fid,b,p){const f=LIB.files.get(fid);if(!f||!f.sf)return;initAudio();AUDT.sf={f:fid,b,p};sfPreview(AUDT,b===128?38:60,100,.9)}
const libBadge=f=>(f.sf?'読込済 '+MB(libMem(f)):f.state==='loading'?'読込中 '+Math.round((f.prog||0)*100)+'%':f.stored?'未読込(保存済)':'要再選択')+(f.err&&!f.sf?' ⚠':'');
function libTree(){const fileRow=f=>'<div class="sff'+(LIB.selFile===f.id?' sel':'')+'" data-f="'+f.id+'" draggable="true"><span title="'+fsEsc(f.name)+'">♪ '+fsEsc(f.dn||f.name)+'</span><small>'+libBadge(f)+'</small><button data-fav="'+f.id+'" title="お気に入り">'+(f.fav?'★':'☆')+'</button></div>';
  const favs=[...LIB.files.values()].filter(f=>f.fav);let h='';if(favs.length)h+='<div class="sfd"><span>★ お気に入り ('+favs.length+')</span></div>'+favs.map(fileRow).join('');
  for(const fo of libFolderList()){const fl=libFilesIn(fo.id),op=LIB.open.has(fo.id);
    h+='<div class="sfd" data-drop="'+fo.id+'"><span data-tg="'+fo.id+'">'+(op?'▾':'▸')+' 📁 '+fsEsc(fo.name)+' ('+fl.length+')'+(LIB.selFolder===fo.id?' ←追加先':'')+'</span><button data-fr="'+fo.id+'" title="名前変更">✎</button><button data-fd="'+fo.id+'" title="削除">🗑</button></div>'+(op?fl.map(fileRow).join(''):'')}
  const un=libFilesIn(null);h+='<div class="sfd" data-drop="" ><span data-tg="">▾ 未分類 ('+un.length+')'+(!LIB.selFolder?' ←追加先':'')+'</span></div>'+un.map(fileRow).join('');
  if(!LIB.files.size)h+='<div style="color:var(--mut);padding:8px;font-size:12px">SF2が登録されていません。「SF2追加」から、複数ファイルをまとめて選べます。</div>';return h}
function libFileHead(f){const fo=LIB.folders.find(x=>x.id===f.folder);
  return '<div class="sfh"><b>'+fsEsc(f.dn||f.name)+'</b><span style="color:var(--mut);font-size:12px">'+fsEsc(f.name)+' · '+MB(f.size)+(f.sf?' · '+f.sf.presets.length+'プリセット · メモリ約'+MB(libMem(f)):'')+' · '+(fo?'📁'+fsEsc(fo.name):'未分類')+'</span></div>'
  +'<div class="sfh"><button data-a="fav">'+(f.fav?'★ お気に入り解除':'☆ お気に入り')+'</button><button data-a="ren">表示名を変更</button><select data-a="mv"><option value="">移動: 未分類</option>'+LIB.folders.map(x=>'<option value="'+x.id+'"'+(x.id===f.folder?' selected':'')+'>移動: '+fsEsc(x.name)+'</option>').join('')+'</select>'
  +(f.sf?'<button data-a="unload">解放(メモリから外す)</button><button data-a="cache">キャッシュ解放</button><button data-a="extract" title="このSF2から必要な音色だけを選んで、新しいSF2として書き出します">音色を抽出してSF2書き出し</button>':(f.stored?'<button data-a="load">読み込む</button>':''))
  +(f.stored?'<button data-a="unstore">保存データを削除</button>':(f.sf?'<button data-a="store">ブラウザに保存</button>':''))+'<button data-a="unreg">登録解除</button></div>'
  +(f.sf?'':'<div class="sfh" style="color:var(--mut)">'+(f.err?fsEsc(f.err)+'<br>':'')+(f.stored?'ブラウザに保存済みです。「読み込む」で使えます。':'このSF2はブラウザに保存されていません。「SF2追加」で同じファイルを再選択すると、この登録に接続されます。')+'</div>')}
function libRight(){const f=LIB.files.get(LIB.selFile),searching=!!LIB.q.trim(),rows=libRows(LIB.q,LIB.selFile,LIB.favOnly);let h='';
  if(searching)h+='<div class="sfh"><b>検索結果: '+rows.length+'件</b><span style="color:var(--mut);font-size:12px">(読み込み済みの全SF2が対象)</span></div>';
  else if(f)h+=libFileHead(f);else h+='<div class="sfh" style="color:var(--mut)">左の一覧からSF2を選んでください。</div>';
  const shown=rows.slice(0,LIB.limit);
  h+=shown.map(r=>'<div class="plr" data-k="'+r.key+'"><button class="pa" title="試聴">▶</button><span class="pn"><b>'+fsEsc(r.p.name)+'</b><br><span class="pm">'+String(r.p.b).padStart(3,'0')+':'+String(r.p.p).padStart(3,'0')+' · '+fsEsc(r.F.dn||r.F.name)+(r.FO?' · 📁'+fsEsc(r.FO.name):'')+'</span></span><button class="pf" title="お気に入り">'+(LIB.pfav.has(r.key)?'★':'☆')+'</button><button class="ps" title="設定先トラックに設定">設定</button></div>').join('');
  if(rows.length>shown.length)h+='<button data-more="1" style="width:100%;min-height:42px;margin-top:6px">さらに表示 (残り'+(rows.length-shown.length)+'件)</button>';
  if(!rows.length&&(searching||LIB.favOnly)&&(f&&f.sf||searching))h+='<div class="sfh" style="color:var(--mut)">該当するプリセットがありません。</div>';return h}
function libRenderLog(){$f('sflLog').innerHTML=LIB.log.map(l=>'<div class="'+l.cls+'">'+fsEsc(l.msg)+'</div>').join('')}
function libRender(){if($f('sfl').hidden)return;const sl=sflL.scrollTop,sr=sflR.scrollTop;sflL.innerHTML=libTree();sflR.innerHTML=libRight();sflL.scrollTop=sl;sflR.scrollTop=sr;libRenderLog();
  const set=(id,k,v)=>{const el=$f(id);if(document.activeElement!==el)el[k]=v};set('sflOrd','value',LIB.order);set('sflFav','checked',LIB.favOnly);set('sflAuto','checked',LIB.autoStore);
  const tg=$f('sflTgt');if(document.activeElement!==tg){tg.innerHTML=S.tracks.map((t,i)=>'<option value="'+i+'">'+(i+1)+'. '+fsEsc(t.name)+'</option>').join('');tg.value=String((LIB.tgt>=0&&S.tracks[LIB.tgt])?LIB.tgt:sel)}
  let mem=0,n=0;for(const x of LIB.files.values())if(x.sf){mem+=libMem(x);n++}const fo=LIB.folders.find(x=>x.id===LIB.selFolder),el=$f('sflInfo'),base='登録 '+LIB.files.size+'件 / 読込中 '+n+'件 / メモリ約'+MB(mem)+' / 追加先: '+(fo?'📁'+fo.name:'未分類');
  el.textContent=base;if(navigator.storage&&navigator.storage.estimate)navigator.storage.estimate().then(e=>{el.textContent=base+' / ブラウザ保存領域 '+MB(e.usage||0)+' / '+MB(e.quota||0)}).catch(()=>{})}
const sflL=$f('sflL'),sflR=$f('sflR');
function openLib(){LIB.tgt=sel;$f('sfl').hidden=false;document.body.classList.add('fxopen');libRender();window.BGMNotpcLMMSUI?.restoreSF2Library()}
function closeLib(){$f('sfl').hidden=true;document.body.classList.remove('fxopen');renderTracks();window.BGMNotpcLMMSUI?.syncWindowButtons?.()}
$('sflB').onclick=openLib;$f('sflClose').onclick=closeLib;$f('sflAdd').onclick=()=>$('sf2f').click();$f('sflUsed').onclick=()=>libLoadUsed();
$f('sflQ').oninput=e=>{LIB.q=e.target.value;LIB.limit=200;libRender()};
$f('sflOrd').onchange=e=>{LIB.order=e.target.value;libSave();renderTracks();libRender()};
$f('sflFav').onchange=e=>{LIB.favOnly=e.target.checked;libRender()};$f('sflAuto').onchange=e=>{LIB.autoStore=e.target.checked;libSave()};
$f('sflTgt').onchange=e=>{LIB.tgt=+e.target.value};
$f('sflNewF').onclick=()=>{const n=prompt('新しいフォルダー名');if(n===null)return;const er=libFolderName(n);if(er){alert(er);return}const fo={id:uid(),name:n.trim()};LIB.folders.push(fo);LIB.open.add(fo.id);LIB.selFolder=fo.id;libSave();libRender()};
sflL.addEventListener('click',e=>{const t=e.target;
  if(t.dataset.fav){const f=LIB.files.get(t.dataset.fav);if(f){f.fav=!f.fav;libSave();libRender()}return}
  if(t.dataset.fr){const fo=LIB.folders.find(x=>x.id===t.dataset.fr);if(!fo)return;const n=prompt('フォルダー名を変更',fo.name);if(n===null)return;const er=libFolderName(n,fo.id);if(er){alert(er);return}fo.name=n.trim();libSave();renderTracks();libRender();return}
  if(t.dataset.fd){const fo=LIB.folders.find(x=>x.id===t.dataset.fd);if(!fo)return;const c=libFilesIn(fo.id).length;
    if(!confirm('フォルダー「'+fo.name+'」を削除します。\n中のSF2('+c+'件)は削除されず、「未分類」へ移動します(音源データは消えません)。よろしいですか?'))return;
    for(const f of LIB.files.values())if(f.folder===fo.id)f.folder=null;LIB.folders=LIB.folders.filter(x=>x!==fo);LIB.open.delete(fo.id);if(LIB.selFolder===fo.id)LIB.selFolder=null;libSave();renderTracks();libRender();return}
  const sp=t.closest('[data-tg]'),dr=t.closest('[data-drop]');
  if(sp&&dr){const id=sp.dataset.tg;if(id){LIB.open.has(id)&&LIB.selFolder===id?LIB.open.delete(id):LIB.open.add(id);LIB.selFolder=id}else LIB.selFolder=null;libSave();libRender();return}
  const r=t.closest('.sff');if(r){LIB.selFile=r.dataset.f;LIB.q='';$f('sflQ').value='';LIB.limit=200;libRender()}});
sflL.addEventListener('dragstart',e=>{const r=e.target.closest&&e.target.closest('.sff');if(r){e.dataTransfer.setData('text/plain',r.dataset.f);e.dataTransfer.effectAllowed='move'}});
sflL.addEventListener('dragover',e=>{const d=e.target.closest&&e.target.closest('[data-drop]');if(d){e.preventDefault();document.querySelectorAll('.sfd.drop').forEach(x=>x.classList.remove('drop'));d.classList.add('drop')}});
sflL.addEventListener('dragleave',e=>{const d=e.target.closest&&e.target.closest('[data-drop]');if(d)d.classList.remove('drop')});
sflL.addEventListener('drop',e=>{const d=e.target.closest&&e.target.closest('[data-drop]');if(!d)return;e.preventDefault();d.classList.remove('drop');const id=e.dataTransfer.getData('text/plain');if(id)libMove(id,d.dataset.drop||null)});
sflR.addEventListener('click',async e=>{const t=e.target,f=LIB.files.get(LIB.selFile);if(t.dataset.more){LIB.limit+=200;libRender();return}
  const row=t.closest('.plr');if(row&&!t.dataset.a){const k=row.dataset.k.split('|');
    if(t.classList.contains('pf')){LIB.pfav.has(row.dataset.k)?LIB.pfav.delete(row.dataset.k):LIB.pfav.add(row.dataset.k);libSave();libRender();return}
    if(t.classList.contains('ps')){libAssign(k[0],+k[1],+k[2]);return}libAud(k[0],+k[1],+k[2]);return}
  const a=t.dataset.a;if(!a||!f)return;
  if(a==='fav'){f.fav=!f.fav;libSave();libRender()}
  else if(a==='ren'){const n=prompt('表示名を変更(元のファイル名: '+f.name+')',f.dn||f.name);if(n===null)return;f.dn=n.trim().slice(0,60)||f.name;libSave();renderTracks();libRender()}
  else if(a==='unload')libUnload(f);else if(a==='load')libLoadStored(f).then(()=>{renderTracks();libSave()});
  else if(a==='cache'){if(f.sf){f.sf.dropCache();warmTracks(true)}libLog('キャッシュを解放しました: '+(f.dn||f.name),'ok');libRender()}
  else if(a==='extract'){if(window.SF2XUI)window.SF2XUI.open(f.id)}
  else if(a==='store')libStore(f,true);else if(a==='unstore')libStore(f,false);else if(a==='unreg')libUnreg(f)});
sflR.addEventListener('change',e=>{if(e.target.dataset.a==='mv')libMove(LIB.selFile,e.target.value||null)});
addEventListener('keydown',e=>{const o=$f('sfl');if(o&&!o.hidden&&e.key==='Escape'&&!DD.openNow()&&!(window.SF2XUI&&window.SF2XUI.isOpen())){closeLib();e.stopImmediatePropagation()}},true);
/* ---------- カスタムプルダウン(共通コンポーネント DD) ----------
   既存の<select>を「データの置き場」として残し(value / onchange / 動的な選択肢更新はそのまま動く)、見た目と操作だけを自作に置き換える。
   機能: 開閉アニメ / 選択中のチェック・ハイライト / 検索 / アイコン(data-icon) / 説明文(data-desc) / optgroup の階層開閉(" / " 区切りで入れ子) / キーボード / ARIA / 画面端の補正
   新規に使うときは DD.create({items:[{value,label,group,icon,desc,disabled}],value,search,onChange}) */
const DD=(()=>{
const SEP='\u0001',st={open:null,pop:null,rows:[],act:-1,q:'',items:[],state:new Map(),input:null,list:null,uid:0,key:'',ta:'',tat:0};
const HS=typeof HTMLSelectElement!=='undefined'?HTMLSelectElement.prototype:null,vd=HS&&Object.getOwnPropertyDescriptor(HS,'value'),sd=HS&&Object.getOwnPropertyDescriptor(HS,'selectedIndex');
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// ---- 純粋ロジック ----
function model(sel){const out=[];let idx=0;const grp=n=>String(n||'').split(' / ').map(x=>x.trim()).filter(Boolean);
  const add=(o,path)=>{if(o.hidden)return;const ds=o.dataset||{};out.push({t:'o',i:idx,v:o.value,label:String(o.textContent||'').trim(),desc:ds.desc||'',icon:ds.icon||'',dis:!!o.disabled,path,selected:!!o.selected})};
  for(const c of Array.from(sel.children)){if(c.tagName==='OPTGROUP'){const p=grp(c.label);for(const o of Array.from(c.children)){add(o,p);idx++}}else{add(c,[]);idx++}}return out}
function rows(items,isOpen,q,cap){cap=cap||400;const toks=String(q||'').toLowerCase().split(/\s+/).filter(Boolean),S_=toks.length>0,out=[];
  const ok=it=>!S_||toks.every(t=>(it.label+' '+it.desc+' '+it.path.join(' ')).toLowerCase().includes(t));
  const keys=it=>it.path.map((_,l)=>it.path.slice(0,l+1).join(SEP)),cnt=new Map();
  for(const it of items)if(ok(it))for(const k of keys(it))cnt.set(k,(cnt.get(k)||0)+1);
  let prev=[],shown=0,cut=0;
  for(const it of items){if(!ok(it))continue;const ks=keys(it),op=ks.map(k=>S_||!!isOpen(k));
    for(let l=0;l<ks.length;l++)if(prev[l]!==ks[l]&&op.slice(0,l).every(Boolean))out.push({t:'g',key:ks[l],name:it.path[l],level:l,n:cnt.get(ks[l]),open:op[l]});
    prev=ks;if(op.every(Boolean)){if(shown<cap){shown++;out.push(Object.assign({},it,{level:ks.length}))}else cut++}}
  return{rows:out,cut}}
function nav(R,cur,key){const n=R.length;if(!n)return -1;const ok=i=>!(R[i].t==='o'&&R[i].dis);
  const first=()=>{for(let i=0;i<n;i++)if(ok(i))return i;return -1},last=()=>{for(let i=n-1;i>=0;i--)if(ok(i))return i;return -1};
  const step=(i,d)=>{let j=i;while(true){j+=d;if(j<0||j>=n)return i;if(ok(j))return j}};
  if(key==='Home')return first();if(key==='End')return last();
  if(cur<0||cur>=n)return key==='ArrowUp'||key==='PageUp'?last():first();
  if(key==='ArrowDown')return step(cur,1);if(key==='ArrowUp')return step(cur,-1);
  if(key==='PageDown'){let j=cur;for(let c=0;c<8;c++)j=step(j,1);return j}if(key==='PageUp'){let j=cur;for(let c=0;c<8;c++)j=step(j,-1);return j}return cur}
function place(r,vw,vh,pw,ph,m){m=m==null?8:m;const below=vh-r.bottom-m,above=r.top-m,want=Math.min(ph,380),up=below<Math.min(want,220)&&above>below;
  const avail=Math.max(120,up?above:below),h=Math.min(want,avail);pw=Math.min(pw,vw-2*m);
  const left=Math.min(Math.max(m,r.left),Math.max(m,vw-pw-m));let top=up?r.top-h-4:r.bottom+4;top=Math.max(m,Math.min(top,vh-h-m));return{left,top,h,up}}
function defOpen(items){const s=new Set();for(const it of items)if(it.selected)for(let l=0;l<it.path.length;l++)s.add(it.path.slice(0,l+1).join(SEP));return s}
const keyOf=s=>s.dataset.ddKey||s.id||(s.hasAttribute('data-src')?'src':(s.dataset.k?'k:'+s.dataset.k:'sel'));
// ---- DOM ----
function sync(d){const sel=d.sel,o=sel.options[sel.selectedIndex],lab=o?String(o.textContent||'').trim():'';d.b.querySelector('.dl').textContent=lab||'—';
  const ic=d.b.querySelector('.ddic');ic.textContent=(o&&o.dataset.icon)||'';ic.style.display=ic.textContent?'':'none';d.b.disabled=sel.disabled;
  const al=sel.getAttribute('aria-label');if(al)d.b.setAttribute('aria-label',al+': '+lab);if(sel.title)d.b.title=sel.title}
function enhance(sel){if(!sel||sel._dd||sel.multiple||sel.size>1||sel.dataset.native==='1'||!sel.parentNode)return null;
  const w=document.createElement('span');w.className='dd';const b=document.createElement('button');b.type='button';b.setAttribute('aria-haspopup','listbox');b.setAttribute('aria-expanded','false');
  b.innerHTML='<span class="ddic"></span><span class="dl"></span><span class="dc" aria-hidden="true">▾</span>';w.appendChild(b);sel.parentNode.insertBefore(w,sel.nextSibling);
  sel.classList.add('dd-native');sel.tabIndex=-1;const d={sel,w,b,def:new Set()};sel._dd=d;
  Object.defineProperty(sel,'value',{configurable:true,get(){return vd.get.call(sel)},set(v){vd.set.call(sel,v);sync(d)}});
  Object.defineProperty(sel,'selectedIndex',{configurable:true,get(){return sd.get.call(sel)},set(v){sd.set.call(sel,v);sync(d)}});
  new MutationObserver(()=>{sync(d);if(st.open===d)renderPop()}).observe(sel,{childList:true,subtree:true,attributes:true,characterData:true});
  b.addEventListener('click',()=>st.open===d?close(true):open(d));
  b.addEventListener('keydown',e=>{e.stopPropagation();if(['ArrowDown','ArrowUp','Enter',' '].includes(e.key)){e.preventDefault();if(st.open!==d)open(d)}else if(e.key==='Escape'&&st.open===d){e.preventDefault();close(true)}});
  b.addEventListener('focus',()=>{try{sel.dispatchEvent(new FocusEvent('focus'))}catch(_){}});sync(d);return d}
function open(d){close(false);const sel=d.sel;if(sel.disabled)return;st.items=model(sel);st.key=keyOf(sel);st.q='';
  const p=document.createElement('div');p.className='ddp';const hasS=sel.dataset.ddSearch==='1'||(sel.dataset.ddSearch!=='0'&&st.items.length>=12);
  p.innerHTML=(hasS?'<div class="dds"><input type="search" class="ddsi" autocomplete="off" spellcheck="false" placeholder="検索…" aria-label="項目を検索" role="combobox" aria-expanded="true" aria-autocomplete="list"></div>':'')+'<div class="ddl" role="listbox" tabindex="0"></div>';
  document.body.appendChild(p);st.open=d;st.pop=p;st.input=p.querySelector('.ddsi');st.list=p.querySelector('.ddl');d.b.setAttribute('aria-expanded','true');
  const lid='ddl'+(++st.uid);st.list.id=lid;st.list.setAttribute('aria-label',sel.getAttribute('aria-label')||sel.title||'選択肢');if(st.input)st.input.setAttribute('aria-controls',lid);
  d.def=defOpen(st.items);renderPop(true);
  p.addEventListener('keydown',e=>onKey(d,e));
  st.list.addEventListener('click',e=>{const r=e.target.closest('[data-r]');if(!r)return;const row=st.rows[+r.dataset.r];if(!row)return;row.t==='g'?toggle(row.key):choose(d,row)});
  st.list.addEventListener('mousemove',e=>{const r=e.target.closest('[data-r]');if(r&&+r.dataset.r!==st.act){st.act=+r.dataset.r;paint(false)}});
  if(st.input)st.input.addEventListener('input',()=>{st.q=st.input.value;renderPop(false,true)});
  requestAnimationFrame(()=>{if(st.pop===p)p.classList.add('open')});(st.input||st.list).focus({preventScroll:true})}
function close(focus){const d=st.open,p=st.pop;if(!d)return;st.open=null;st.pop=null;st.input=null;st.list=null;d.b.setAttribute('aria-expanded','false');
  p.classList.remove('open');setTimeout(()=>p.remove(),150);if(focus&&d.b.isConnected)d.b.focus({preventScroll:true})}
const isOpenKey=k=>{const sk=st.key+'|'+k;return st.state.has(sk)?st.state.get(sk):(st.open&&st.open.def.has(k))};
function toggle(k){st.state.set(st.key+'|'+k,!isOpenKey(k));renderPop();const i=st.rows.findIndex(r=>r.t==='g'&&r.key===k);if(i>=0){st.act=i;paint(false)}}
function renderPop(first,resetAct){const d=st.open;if(!d)return;if(!first)st.items=model(d.sel);const R=rows(st.items,isOpenKey,st.q,400);st.rows=R.rows;let h='';
  R.rows.forEach((r,i)=>{const pad=8+r.level*14;
    if(r.t==='g')h+='<div class="ddg" role="button" aria-expanded="'+r.open+'" id="ddr'+i+'" data-r="'+i+'" style="padding-left:'+pad+'px"><span class="dtg">'+(r.open?'▾':'▸')+'</span><span class="dt">'+esc(r.name)+'</span><small>'+r.n+'</small></div>';
    else h+='<div class="ddi'+(r.selected?' sel':'')+'" role="option" id="ddr'+i+'" data-r="'+i+'" aria-selected="'+r.selected+'"'+(r.dis?' aria-disabled="true"':'')+' style="padding-left:'+pad+'px"><span class="dk">'+(r.selected?'✓':'')+'</span>'+(r.icon?'<span class="dic">'+esc(r.icon)+'</span>':'')+'<span class="dt">'+esc(r.label)+(r.desc?'<small>'+esc(r.desc)+'</small>':'')+'</span></div>'});
  if(R.cut)h+='<div class="ddg" style="cursor:default">他に'+R.cut+'件あります。検索で絞り込んでください</div>';if(!R.rows.length)h='<div class="ddg" style="cursor:default">該当する項目がありません</div>';
  const top=st.list.scrollTop;st.list.innerHTML=h;st.list.scrollTop=top;
  const si=R.rows.findIndex(r=>r.t==='o'&&r.selected),fo=R.rows.findIndex(r=>r.t==='o'&&!r.dis);
  if(first||resetAct||st.act<0||st.act>=R.rows.length)st.act=(!resetAct&&si>=0)?si:(fo>=0?fo:-1);
  paint(!!first);reposition()}
function paint(scroll){if(!st.list)return;st.list.querySelectorAll('.act').forEach(e=>e.classList.remove('act'));const el=st.act>=0?st.list.querySelector('[data-r="'+st.act+'"]'):null;
  if(el){el.classList.add('act');if(scroll)el.scrollIntoView({block:'nearest'})}const f=st.input||st.list;if(el)f.setAttribute('aria-activedescendant',el.id);else f.removeAttribute('aria-activedescendant')}
function reposition(){const d=st.open,p=st.pop;if(!d||!p)return;if(!d.b.isConnected){close(false);return}const r=d.b.getBoundingClientRect(),vw=innerWidth,vh=innerHeight;
  p.style.maxHeight='';p.style.minWidth=Math.max(r.width,170)+'px';p.style.maxWidth=Math.min(vw-16,440)+'px';
  const q=place(r,vw,vh,p.offsetWidth,p.offsetHeight+2,8);p.style.left=q.left+'px';p.style.top=q.top+'px';p.style.maxHeight=q.h+'px';p.classList.toggle('up',q.up)}
function choose(d,row){if(row.dis)return;const sel=d.sel;if(sel.selectedIndex!==row.i){sel.selectedIndex=row.i;sel.dispatchEvent(new Event('input',{bubbles:true}));sel.dispatchEvent(new Event('change',{bubbles:true}))}close(true)}
function onKey(d,e){e.stopPropagation();const k=e.key,R=st.rows,inInput=e.target===st.input;
  if(k==='Escape'){e.preventDefault();close(true);return}
  if(k==='Tab'){close(true);return}
  if(['ArrowDown','ArrowUp','Home','End','PageDown','PageUp'].includes(k)){if(inInput&&(k==='Home'||k==='End'))return;e.preventDefault();st.act=nav(R,st.act,k);paint(true);return}
  if(k==='Enter'||(k===' '&&!inInput)){e.preventDefault();const r=R[st.act];if(r)r.t==='g'?toggle(r.key):choose(d,r);return}
  if(!inInput&&(k==='ArrowRight'||k==='ArrowLeft')){const r=R[st.act];e.preventDefault();if(r&&r.t==='g'){if((k==='ArrowRight')!==r.open)toggle(r.key)}else if(r&&k==='ArrowLeft'){for(let i=st.act-1;i>=0;i--)if(R[i].t==='g'&&R[i].level<r.level){st.act=i;paint(true);break}}return}
  if(!inInput&&k.length===1&&!e.ctrlKey&&!e.metaKey){const now=Date.now();st.ta=(now-st.tat>700?'':st.ta)+k.toLowerCase();st.tat=now;const i=R.findIndex((r,j)=>r.t==='o'&&!r.dis&&j>=(st.ta.length>1?st.act:st.act+1)&&r.label.toLowerCase().startsWith(st.ta))
    ,j=i>=0?i:R.findIndex(r=>r.t==='o'&&!r.dis&&r.label.toLowerCase().startsWith(st.ta));if(j>=0){st.act=j;paint(true)}}}
function create(o){o=o||{};const s=document.createElement('select');if(o.label)s.setAttribute('aria-label',o.label);if(o.search!=null)s.dataset.ddSearch=o.search?'1':'0';if(o.key)s.dataset.ddKey=o.key;
  const gs=new Map();for(const it of (o.items||[])){let par=s;if(it.group){if(!gs.has(it.group)){const g=document.createElement('optgroup');g.label=it.group;s.appendChild(g);gs.set(it.group,g)}par=gs.get(it.group)}
    const op=document.createElement('option');op.value=it.value;op.textContent=it.label;if(it.desc)op.dataset.desc=it.desc;if(it.icon)op.dataset.icon=it.icon;if(it.disabled)op.disabled=true;par.appendChild(op)}
  if(o.value!=null)s.value=o.value;const host=document.createElement('span');host.appendChild(s);enhance(s);if(o.onChange)s.addEventListener('change',()=>o.onChange(s.value));
  return{el:host,select:s,get value(){return s.value},set value(v){s.value=v},open:()=>s._dd&&open(s._dd),close:()=>close(true)}}
function init(){document.querySelectorAll('select').forEach(enhance);
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes){if(n.nodeType!==1)continue;if(n.tagName==='SELECT')enhance(n);else if(n.querySelectorAll)n.querySelectorAll('select').forEach(enhance)}}).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('pointerdown',e=>{if(!st.open)return;if(st.pop.contains(e.target)||st.open.w.contains(e.target))return;close(false)},true);
  addEventListener('resize',reposition);addEventListener('scroll',e=>{if(st.pop&&!st.pop.contains(e.target))reposition()},true);
  addEventListener('blur',()=>close(false))}
return{model,rows,nav,place,defOpen,enhance,create,close:()=>close(true),openNow:()=>!!st.open,init}})();
DD.init();
/* ---------- SE(取り込んだ音声)の編集・削除 / プロジェクトのリセット ----------
   元の音声データ(AFILES)は変更せず、編集設定だけを S.se[ファイルID]={vol,start,end} に分離して保持する(何度編集しても劣化しない) */
const seo=$('sepo'),seEd={tr:null,fid:null,dur:0,prev:null,pushed:false,ret:null,rt:0};
function seOf(fid,dur){const e=S.se&&S.se[fid];if(!e)return null;return{vol:e.vol==null?1:e.vol,start:Math.max(0,+e.start||0),end:e.end==null?dur:Math.min(dur,+e.end)}}
function seClean(){const src=(S.se&&typeof S.se==='object')?S.se:{},used=new Set(),o={};for(const tr of (Array.isArray(S.atracks)?S.atracks:[]))for(const c of (tr&&Array.isArray(tr.clips)?tr.clips:[]))if(c)used.add(c.f);
  for(const k of used){const e=src[k];if(!e||typeof e!=='object')continue;let v=+e.vol,a=+e.start,b=e.end==null?null:+e.end;v=isFinite(v)?Math.max(0,Math.min(1,v)):1;a=isFinite(a)&&a>0?a:0;if(b!=null&&(!isFinite(b)||b<=a+.01))b=null;o[k]={vol:v,start:a,end:b}}S.se=o}
const seLabel=tr=>(seEd.tr===tr&&!seo.hidden)?'<label style="color:var(--acc);font-weight:bold">● 編集中</label>':'<label>♪ 音声</label>';
function seEff(){const f=AFILES.get(seEd.fid),d=f.buf.duration,e=(S.se&&S.se[seEd.fid])||{};return{vol:e.vol==null?1:e.vol,start:Math.max(0,e.start||0),end:e.end==null?d:Math.min(d,e.end),dur:d,f}}
function seMsg(t,c){const e=$('seMsg');e.textContent=t||'';e.className=c||''}
function seOpen(tr){const c=tr.clips[0];if(!c){alert('このSEにはクリップがありません');return}const f=AFILES.get(c.f);
  if(!f||!f.buf){alert('このSEの音声データが読み込まれていません。音声ファイルを読み込み直してください');return}
  seEd.tr=tr;seEd.fid=c.f;seEd.dur=f.buf.duration;seEd.pushed=false;seEd.ret=document.activeElement;
  const used=AT().reduce((n,t)=>n+t.clips.filter(x=>x.f===c.f).length,0);
  $('seName').textContent=tr.name;$('seFile').textContent='元ファイル: '+f.name+' / 全体 '+seEd.dur.toFixed(2)+'秒 / 使用中のクリップ '+used+'個(この設定はすべてのクリップに適用されます)';
  for(const id of ['seS','seE','seSN','seEN']){const el=$(id);el.min=0;el.max=seEd.dur.toFixed(3)}
  seSync();seMsg('');seo.hidden=false;document.body.classList.add('fxopen');renderATracks();$('sePrev').focus()}
function seSync(){const e=seEff();$('seVol').value=Math.round(e.vol*100);$('seVolN').value=Math.round(e.vol*100);$('seS').value=e.start;$('seSN').value=e.start.toFixed(2);$('seE').value=e.end;$('seEN').value=e.end.toFixed(2);
  $('seInfo').textContent='再生範囲 '+e.start.toFixed(2)+' – '+e.end.toFixed(2)+' 秒(長さ '+(e.end-e.start).toFixed(2)+' 秒 / 全体 '+e.dur.toFixed(2)+' 秒)・音量 '+Math.round(e.vol*100)+'%';seDraw()}
function seSet(patch){if(!seEd.tr)return;if(!seEd.pushed){pushUndo();seEd.pushed=true}
  S.se=S.se||{};const e=S.se[seEd.fid]||(S.se[seEd.fid]={vol:1,start:0,end:null}),d=seEd.dur,cur=seEff();
  if('vol' in patch){const v=+patch.vol;if(isFinite(v))e.vol=Math.max(0,Math.min(1,v/100))}
  const rng=('start' in patch)||('end' in patch);
  if(rng){let a='start' in patch?+patch.start:cur.start,b='end' in patch?+patch.end:cur.end;if(!isFinite(a))a=cur.start;if(!isFinite(b))b=cur.end;
    a=Math.max(0,Math.min(a,d-.02));b=Math.min(d,Math.max(b,.02));
    if('start' in patch&&a>b-.02)a=Math.max(0,b-.02);if('end' in patch&&b<a+.02)b=Math.min(d,a+.02);
    e.start=Math.round(a*1000)/1000;e.end=b>=d-.0005?null:Math.round(b*1000)/1000}
  dirty();seSync();drawAL();
  if(rng){if(seEd.prev){clearTimeout(seEd.rt);seEd.rt=setTimeout(sePlay,150)}}else if(seEd.prev)seEd.prev.vg.gain.value=seEff().vol}
function seStop(){const p=seEd.prev;seEd.prev=null;clearTimeout(seEd.rt);if(p){try{p.src.onended=null;p.src.stop()}catch(_){}try{p.vg.disconnect()}catch(_){}}$('sePrev').textContent='▶ 試聴';$('seBar').firstChild.style.width='0'}
async function sePlay(){seStop();if(!seEd.tr)return;const f=AFILES.get(seEd.fid);if(!f||!f.buf){seMsg('音声データがありません','err');return}
  try{initAudio();await ctx.resume();const e=seEff(),src=ctx.createBufferSource(),env=ctx.createGain(),vg=ctx.createGain(),len=e.end-e.start,t0=ctx.currentTime+.03;
    src.buffer=f.buf;env.gain.setValueAtTime(0,t0);env.gain.linearRampToValueAtTime(1,t0+Math.min(.004,len/2));env.gain.setValueAtTime(1,t0+Math.max(.004,len-.006));env.gain.linearRampToValueAtTime(0,t0+len);
    vg.gain.value=e.vol;src.connect(env);env.connect(vg);vg.connect(ctx.destination);src.start(t0,e.start,len);
    seEd.prev={src,vg,t0,len};src.onended=()=>{if(seEd.prev&&seEd.prev.src===src)seStop()};$('sePrev').textContent='■ 停止';seTick();seMsg('')}
  catch(er){seMsg('試聴できません: '+er.message,'err')}}
function seTick(){const p=seEd.prev;if(!p)return;$('seBar').firstChild.style.width=Math.round(Math.max(0,Math.min(1,(ctx.currentTime-p.t0)/p.len))*100)+'%';requestAnimationFrame(seTick)}
function seDraw(){const cv2=$('seCv'),f=AFILES.get(seEd.fid);if(!f||!cv2)return;const r=devicePixelRatio||1,w=Math.max(100,cv2.clientWidth),h=70;
  if(cv2.width!==Math.round(w*r)||cv2.height!==Math.round(h*r)){cv2.width=Math.round(w*r);cv2.height=Math.round(h*r)}
  const g=cv2.getContext('2d');g.setTransform(r,0,0,r,0,0);const C={bg:css('--bg'),acc:css('--acc'),fg:css('--fg')};g.fillStyle=C.bg;g.fillRect(0,0,w,h);
  const pk=f.peaks,nb=pk.length/2,e=seEff(),mid=h/2;g.fillStyle=C.acc;
  for(let x=0;x<w;x++){const b0=Math.floor(x/w*nb),b1=Math.max(b0,Math.floor((x+1)/w*nb)-1);let mn=1,mx=-1;for(let b=b0;b<=Math.min(nb-1,b1);b++){if(pk[b*2]<mn)mn=pk[b*2];if(pk[b*2+1]>mx)mx=pk[b*2+1]}if(mx>=mn)g.fillRect(x,mid-mx*(mid-4),1,Math.max(1,(mx-mn)*(mid-4)))}
  const xa=e.start/e.dur*w,xb=e.end/e.dur*w;g.globalAlpha=.65;g.fillStyle=C.bg;g.fillRect(0,0,xa,h);g.fillRect(xb,0,w-xb,h);g.globalAlpha=1;g.fillStyle=C.fg;g.fillRect(Math.max(0,xa-1),0,2,h);g.fillRect(Math.min(w-2,xb-1),0,2,h)}
function seClose(){seStop();seo.hidden=true;document.body.classList.remove('fxopen');seEd.tr=null;seEd.fid=null;renderATracks();if(seEd.ret&&seEd.ret.isConnected)seEd.ret.focus()}
function seDelete(tr){const i=AT().indexOf(tr);if(i<0)return;
  if(!confirm('SE「'+tr.name+'」を一覧から削除します。\n(このSEのクリップもタイムラインから取り除かれます。元の音声ファイルは変更されません。「元に戻す(↶)」で取り消せます)\n\nよろしいですか?'))return;
  if(seEd.tr===tr){seStop();seo.hidden=true;document.body.classList.remove('fxopen');seEd.tr=null;seEd.fid=null}
  ASRC.forEach(x=>{if(x._tr===tr){try{x.stop()}catch(_){}ASRC.delete(x)}});const g=AG.get(tr);if(g){try{g.disconnect()}catch(_){}AG.delete(tr)}
  pushUndo();AT().splice(i,1);if(aSel&&aSel.tr===tr)aSel=null;seClean();renderATracks();draw();dirty();$('st').textContent='SE「'+tr.name+'」を削除しました'}
$('seVol').oninput=e=>seSet({vol:e.target.value});$('seVolN').onchange=e=>{seSet({vol:Math.max(0,Math.min(100,+e.target.value||0))});seEd.pushed=false};
$('seS').oninput=e=>seSet({start:e.target.value});$('seE').oninput=e=>seSet({end:e.target.value});
$('seSN').onchange=e=>{seSet({start:e.target.value});seEd.pushed=false};$('seEN').onchange=e=>{seSet({end:e.target.value});seEd.pushed=false};
['seVol','seS','seE'].forEach(id=>$(id).onchange=()=>{seEd.pushed=false});
$('sePrev').onclick=()=>seEd.prev?seStop():sePlay();$('seClose').onclick=seClose;
$('seRst').onclick=()=>{if(!seEd.tr)return;pushUndo();S.se=S.se||{};S.se[seEd.fid]={vol:1,start:0,end:null};seEd.pushed=false;dirty();seSync();drawAL();if(seEd.prev)sePlay();seMsg('初期値(音量100%・全体を再生)に戻しました')};
seo.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Tab'){const f=[...seo.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(x=>x.offsetParent!==null);if(f.length){const i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}}});
addEventListener('keydown',e=>{if(seo.hidden||e.key!=='Escape'||(typeof DD!=='undefined'&&DD.openNow()))return;e.stopImmediatePropagation();seClose()},true);
function resetProject(){
  if(!confirm('プロジェクトをリセットします。\n\n【初期状態に戻るもの】\n・トラック、音符、パターン、ソングの配置\n・追加したSE(音声)と、その編集内容\n・オートメーション、自作エフェクト\n・ミキサー、エフェクト、BPM、小節数の設定\n\n【残るもの】SF2ライブラリ、画面の表示設定\n\n実行後も「元に戻す(↶)」で取り消せます。実行しますか?'))return;
  stop(true);seStop();if(!seo.hidden){seo.hidden=true;document.body.classList.remove('fxopen')}seEd.tr=null;seEd.fid=null;
  pushUndo();
  for(const t of S.tracks){for(const e of (t.fx||[])){const n=FXN.get(e);if(n&&n.ds){try{n.ds()}catch(_){}}}const c=CH.get(t);if(c){for(const k of ['pan','vg','eg']){try{c[k]&&c[k].disconnect()}catch(_){}}}}
  for(const tr of AT()){const g=AG.get(tr);if(g){try{g.disconnect()}catch(_){}}}
  bgmProjectHandle=null;S=fresh();updateTabTitle();sel=0;selNote=null;selSet.clear();sSel=null;selA=null;aSel=null;asel=new Set();EA=null;EQ=null;eaId=null;eqId=null;drag=null;playBeat=0;lastDur=1;bufObj=null;
  normS();LIBVER++;$('bpm').value=S.bpm;window.jkSync&&window.jkSync();roll.scrollLeft=0;renderTracks();draw();dirty();upPos();$('st').textContent='プロジェクトをリセットしました(↶ で元に戻せます)'}
$('reset').onclick=resetProject;
/* ---------- アイコンボタン: 状態表示 / ツールチップ / アクセシビリティ ---------- */
const ico=n=>'<svg class="ic" aria-hidden="true"><use href="#i-'+n+'"/></svg>';
function setPlayUI(on){const b=$('play');if(!b)return;b.innerHTML=ico(on?'pause':'play');b.classList.toggle('on',!!on);const t=on?'一時停止':'再生';b.setAttribute('aria-label',t);b.dataset.tip=on?'一時停止(再生中)':'再生 / 一時停止'}
function tipPos(r,tw,th,vw,vh,m){m=m==null?6:m;let top=r.bottom+8,up=false;if(top+th>vh-m){top=r.top-th-8;up=true}top=Math.max(m,Math.min(top,vh-th-m));const left=Math.max(m,Math.min(r.left+r.width/2-tw/2,vw-tw-m));return{left,top,up}}
(function(){const tip=document.createElement('div');tip.id='tip';tip.setAttribute('role','tooltip');document.body.appendChild(tip);let T=null,cur=null;
  const ea=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function hide(){clearTimeout(T);tip.classList.remove('show');if(cur){cur.removeAttribute('aria-describedby');cur=null}}
  function show(el){const t=el.dataset.tip;if(!t||!el.isConnected)return;cur=el;tip.innerHTML=ea(t)+(el.dataset.key?'<kbd>'+ea(el.dataset.key)+'</kbd>':'');el.setAttribute('aria-describedby','tip');
    tip.style.left='0px';tip.style.top='0px';const p=tipPos(el.getBoundingClientRect(),tip.offsetWidth,tip.offsetHeight,innerWidth,innerHeight);tip.style.left=p.left+'px';tip.style.top=p.top+'px';tip.classList.add('show')}
  document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const el=e.target.closest&&e.target.closest('[data-tip]');if(!el||el===cur)return;hide();T=setTimeout(()=>show(el),350)});
  document.addEventListener('pointerout',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');if(el&&!el.contains(e.relatedTarget))hide()});
  document.addEventListener('focusin',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');if(el&&el.matches&&el.matches(':focus-visible')){hide();show(el)}});
  document.addEventListener('focusout',hide);document.addEventListener('pointerdown',hide,true);addEventListener('scroll',hide,true);addEventListener('resize',hide);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')hide()},true)})();
// トグル状態(.on)を aria-pressed に反映(既存コードが classList で切り替える処理はそのまま)
(function(){const els=[...document.querySelectorAll('[data-toggle]')],sync=el=>el.setAttribute('aria-pressed',el.classList.contains('on')?'true':'false');
  els.forEach(sync);const mo=new MutationObserver(ms=>{for(const m of ms)sync(m.target)});els.forEach(el=>mo.observe(el,{attributes:true,attributeFilter:['class']}));
  const seg=[$('vSong'),$('vRoll')].filter(Boolean);const sy=()=>seg.forEach(b=>b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false'));sy();const m2=new MutationObserver(sy);seg.forEach(b=>m2.observe(b,{attributes:true,attributeFilter:['class']}))})();
/* ---------- ソングブロック: 配置位置(s) / 表示幅(w) / 再生範囲(l) の分離 ----------
   s = 配置位置(拍)   … 移動でのみ変更
   l = 再生範囲(拍)   … 再生エンジン(songNotes)が参照する唯一の長さ。パターンより長ければ繰り返し、短ければ範囲外は鳴らさない(音符データは消さない)
   w = 表示幅(拍)     … 見た目だけ。再生・書き出しには一切使わない。拍単位なので、ズームしても位置・再生範囲との関係は変わらない */
const DEFW=4;let RANGEMODE=false;
const qw=q=>(q.w>0?q.w:q.l),qpx=q=>Math.max(qw(q)*BW,12),defW=q=>Math.min(q.l,DEFW);
const sgG=()=>{const g=+$('sgSnap').value;return g>0?g:0};
function sgSnap(v){const g=sgG();return g>0?Math.round(v/g)*g:Math.round(v*1000)/1000}
function sgHit(x,ri){for(let i=S.place.length-1;i>=0;i--){const q=S.place[i];if(q.ti===ri&&x>=q.s*BW&&x<=q.s*BW+qpx(q))return q}return null}
function fitText(g,t,mw){if(g.measureText(t).width<=mw)return t;let a=t;while(a.length>1&&g.measureText(a+'…').width>mw)a=a.slice(0,-1);return a.length>1?a+'…':''}
function setRangeMode(on){RANGEMODE=!!on;const b=$('sgRange');b.classList.toggle('on',RANGEMODE);b.dataset.tip=RANGEMODE?'再生範囲編集モード: ON(オレンジの取っ手で再生範囲だけを変更)':'再生範囲編集モード: OFF(右端ドラッグでブロック長と再生範囲を同時に変更)';draw()}
$('sgRange').onclick=()=>setRangeMode(!RANGEMODE);
function sbDo(q,kind){if(!q)return;pushUndo();const width=kind==='fit'?Math.max(.5,q.l):Math.max(.5,defW(q));q.w=width;if(kind==='reset'){q.l=Math.max(.25,Math.min(MAXBARS*4-q.s,width));NC=null}dirty();draw();if(sbEd.q===q)sbSync()}
// ---- コンテキストメニュー(右クリック / 長押し)。位置決めとキー操作は共通プルダウン(DD)の関数を再利用 ----
let ctxM=null;function ctxClose(){if(ctxM){ctxM.el.remove();ctxM=null}}
function menuAction(k,q){if(!S.place.includes(q))return;sSel=q;selA=null;
  if(k==='w')sbOpen(q,'w');else if(k==='r'){setRangeMode(true);sbOpen(q,'r')}else if(k==='fit'||k==='reset')sbDo(q,k);else if(k==='open')openPattern(q);else if(k==='dup')dupPl(false);else if(k==='del')delPl()}
function openBlockMenu(cx,cy,q){ctxClose();sSel=q;selA=null;syncSongBar();draw();
  const items=[['w','ブロック長を変更…'],['r','再生範囲を編集…'],['fit','表示幅を再生範囲に合わせる'],['reset','表示幅を初期値に戻す'],['open','ピアノロールで開く'],['dup','複製(同じパターンを参照)'],['del','ブロックを削除']];
  const el=document.createElement('div');el.className='ddp ctxm';el.setAttribute('role','menu');el.setAttribute('aria-label','ブロックのメニュー');
  el.innerHTML='<div class="ddl" tabindex="-1">'+items.map((it,i)=>'<div class="ddi" role="menuitem" tabindex="-1" data-i="'+i+'"><span class="dt">'+it[1]+'</span></div>').join('')+'</div>';document.body.appendChild(el);
  const pw=Math.max(el.offsetWidth,200),pos=DD.place({left:cx,top:cy,right:cx,bottom:cy,width:0},innerWidth,innerHeight,pw,el.offsetHeight,8);el.style.left=pos.left+'px';el.style.top=pos.top+'px';el.style.maxHeight=pos.h+'px';el.style.minWidth=pw+'px';
  const st={el,act:0,q},rows=[...el.querySelectorAll('.ddi')],paint=()=>rows.forEach((r,i)=>r.classList.toggle('act',i===st.act));ctxM=st;paint();requestAnimationFrame(()=>el.classList.add('open'));
  const run=i=>{ctxClose();menuAction(items[i][0],q)},R=items.map(()=>({t:'o'}));
  el.addEventListener('click',e=>{const r=e.target.closest('.ddi');if(r)run(+r.dataset.i)});el.addEventListener('mousemove',e=>{const r=e.target.closest('.ddi');if(r){st.act=+r.dataset.i;paint()}});
  el.addEventListener('keydown',e=>{e.stopPropagation();const k=e.key;if(k==='Escape'||k==='Tab'){e.preventDefault();ctxClose();return}
    if(['ArrowDown','ArrowUp','Home','End'].includes(k)){e.preventDefault();st.act=DD.nav(R,st.act,k);paint()}else if(k==='Enter'||k===' '){e.preventDefault();run(st.act)}});
  el.querySelector('.ddl').focus({preventScroll:true})}
document.addEventListener('pointerdown',e=>{if(ctxM&&!ctxM.el.contains(e.target))ctxClose()},true);
addEventListener('keydown',e=>{if(ctxM&&e.key==='Escape'){e.stopImmediatePropagation();ctxClose()}},true);
// ---- 数値で編集するパネル ----
const sbo=$('sbpo'),sbEd={q:null,pushed:false,ret:null};
function sbOpen(q,focus){sbEd.q=q;sbEd.pushed=false;sbEd.ret=document.activeElement;const p=patOf(q),t=S.tracks[q.ti];$('sbName').textContent=(p?p.name:'?')+(t?' ／ '+t.name:'');sbMsg('');sbSync();sbo.hidden=false;document.body.classList.add('fxopen');$(focus==='r'?'sbR':'sbW').focus()}
function sbMsg(t){$('sbMsg').textContent=t||''}
function sbSync(){const q=sbEd.q;if(!q)return;const p=patOf(q),w=qw(q),mxw=Math.max(.5,S.len-q.s);$('sbWs').max=mxw;$('sbWs').value=Math.min(w,mxw);$('sbW').value=+w.toFixed(3);$('sbR').value=+q.l.toFixed(3);
  $('sbRb').textContent='= '+(q.l/4).toFixed(2)+' 小節(ブロック長 '+(w/4).toFixed(2)+' 小節)';
  let t='';if(p){if(q.l>p.len+1e-9)t='再生範囲がパターン('+p.len+'拍)より長いため、パターンを '+(q.l/p.len).toFixed(2)+' 回繰り返して再生します(音符は複製されません)。';
    else if(q.l<p.len-1e-9)t='パターン先頭の '+(+q.l.toFixed(3))+' 拍だけ再生します。後ろの '+(+(p.len-q.l).toFixed(3))+' 拍の音符は再生されませんが、削除もされません。';else t='パターンを1回、そのまま再生します。'}
  if(qw(q)<q.l-1e-9)t+=' 表示幅が再生範囲より短いので、ブロックの外(破線)まで再生されます。';else if(qw(q)>q.l+1e-9)t+=' 表示幅が再生範囲より長いので、右側の暗い部分は再生されません。';$('sbInfo').textContent=t}
function sbSet(k,v){const q=sbEd.q;if(!q||!S.place.includes(q))return;v=+v;if(!isFinite(v))return;if(!sbEd.pushed){pushUndo();sbEd.pushed=true}
  if(k==='w'){const width=Math.round(Math.max(.5,Math.min(Math.max(.5,S.len-q.s),v))*1000)/1000;q.w=width;q.l=Math.max(.25,Math.min(MAXBARS*4-q.s,width));NC=null;fitSong()}else{q.l=Math.round(Math.max(.25,Math.min(MAXBARS*4-q.s,v))*1000)/1000;NC=null;fitSong()}
  dirty();draw();sbSync()}
$('sbWs').oninput=e=>sbSet('w',e.target.value);$('sbW').onchange=e=>{sbSet('w',e.target.value);sbEd.pushed=false};$('sbR').onchange=e=>{sbSet('l',e.target.value);sbEd.pushed=false};$('sbWs').onchange=()=>{sbEd.pushed=false};
$('sbFit').onclick=()=>{sbDo(sbEd.q,'fit');sbMsg('ブロック長を再生範囲に合わせました')};$('sbReset').onclick=()=>{sbDo(sbEd.q,'reset');sbMsg('ブロック長を初期値に戻しました')};
function sbClose(){sbo.hidden=true;document.body.classList.remove('fxopen');sbEd.q=null;if(sbEd.ret&&sbEd.ret.isConnected)sbEd.ret.focus()}
$('sbClose').onclick=sbClose;
$('sgSizes').onclick=()=>{if(!sSel){$('st').textContent='ブロック長・再生範囲を編集するブロックを選んでください';return}sbOpen(sSel,'w')};
sbo.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Tab'){const f=[...sbo.querySelectorAll('button:not([disabled]),input:not([disabled])')].filter(x=>x.offsetParent!==null);if(f.length){const i=f.indexOf(document.activeElement);if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus()}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus()}}}});
addEventListener('keydown',e=>{if(sbo.hidden||e.key!=='Escape'||(typeof DD!=='undefined'&&DD.openNow()))return;e.stopImmediatePropagation();sbClose()},true);

/* ---------- 固定タップ操作 / 携帯(タッチ端末)の初期設定 ---------- */
// 音符のない場所を1回タップで追加、既存音符を再度タップで削除。切り替え機能は設けない。
try{if(matchMedia('(pointer:coarse)').matches)zoomV(1.5)}catch(_){}   // タッチ端末は音符の行を大きく(押し間違い防止)
normS();
updateTabTitle();
applyPanels();
/* ---------- 小節数の変更 ---------- */
const minBars=()=>{let mx=0;for(const pl of S.place)mx=Math.max(mx,pl.s+pl.l);for(const pl of S.aplace||[])mx=Math.max(mx,pl.s+pl.l);for(const tr of AT())for(const c of tr.clips)mx=Math.max(mx,c.s+cbt(c));return Math.max(1,Math.ceil(mx/4-1e-9))};
function setBars(n,toEnd){n=Math.round(n);if(!isFinite(n))return;const mn=minBars();
  if(n<mn){n=mn;$('st').textContent='音符があるため'+mn+'小節より短くできません'}
  n=Math.min(MAXBARS,n);if(n*4===S.len){draw();return}
  pushUndo();S.len=n*4;draw();dirty();if(toEnd)roll.scrollLeft=roll.scrollWidth}
$('bars').onchange=e=>setBars(+e.target.value);
$('bm').onclick=()=>setBars(S.len/4-1);$('bp').onclick=()=>setBars(S.len/4+1,true);$('bp4').onclick=()=>setBars(S.len/4+4,true);
roll.addEventListener('scroll',()=>draw());
addEventListener('resize',()=>draw());
if(window.ResizeObserver)new ResizeObserver(()=>draw()).observe(roll);
window.BGMProjectIO={
  save:()=>bgmProjectSave(currentProjectName(),!bgmProjectHandle),
  saveAs:()=>bgmProjectSave(currentProjectName(),true),
  open:()=>bgmProjectOpenDialog(),
  openRecent:()=>bgmProjectOpenRecent(),
  exportAudio:()=>openExport(),
  reset:()=>$('reset').click()
};
// Keep Song Editor and the independent Piano Roll instance on the same project data.
const __bgmSyncId=Math.random().toString(36).slice(2);
let __bgmApplyingShared=false,__bgmSyncTimer=null,__gotShared=false;
let __bgmChannel=null;
try{if('BroadcastChannel' in window)__bgmChannel=new BroadcastChannel('bgm-notpc-project-sync-v1')}catch(_){__bgmChannel=null}
window.__BGMGetProjectSnapshot=()=>snap();
let __bgmSeqN=0;const __seenSeq=new Map();
const __fresh=(sender,seq)=>{if(typeof sender!=='string'||typeof seq!=='number')return true;if((__seenSeq.get(sender)||0)>=seq)return false;__seenSeq.set(sender,seq);return true};
const __bgmPost=()=>{const data=snap(),seq=++__bgmSeqN;
  try{__bgmChannel&&__bgmChannel.postMessage({type:'project',sender:__bgmSyncId,seq,data})}catch(_){}
  // file:// などBroadcastChannelが使えない環境でも専用ウィンドウと同期できるよう、postMessageでも送る
  if(EMBED_AUTO)autoPostParent('project',{data,seq,sender:__bgmSyncId});else window.__BGMOnProjectPost?.(data,seq,__bgmSyncId)};
window.__BGMQueueSharedSync=()=>{
  if(__bgmApplyingShared||!__bgmChannel||__bgmSyncTimer)return; // 40msスロットル(ドラッグ中も途中経過を送る)
  __bgmSyncTimer=setTimeout(()=>{__bgmSyncTimer=null;__bgmPost()},40);
};
window.__BGMFlushSharedSync=()=>{clearTimeout(__bgmSyncTimer);__bgmSyncTimer=null;__bgmPost()};
let __pendingShared=null;
function __applyShared(data){
  try{
    __bgmApplyingShared=true;__gotShared=true;S=JSON.parse(data);normS();if(!S.projectName)S.projectName='BGM';
    sel=Math.max(0,Math.min(sel,S.tracks.length-1));selNote=null;selSet.clear();
    EP=S.patterns.find(p=>p.id===S.edit)||S.patterns[0]||null;bufObj=null;NC=null;AC=null;autoResyncSoon();
    $('bpm').value=S.bpm;updateTabTitle();renderTracks();
    if(EMBED_AUTO&&typeof autoReapplySel==='function')autoReapplySel();
    draw();
    try{libSyncProject().catch(()=>{});warmSoon()}catch(_){}
    if(PIANO_EMBED)loadAudioFiles(); // ピアノロール窓で再生するときのため(読み込み済みは再展開しない)
    else if(!EMBED_AUTO&&__bootDone)PROJ_UNSAVED=true; // 他の窓での編集もメイン画面の未保存として扱う
  }catch(err){console.warn('Shared project sync failed',err)}finally{__bgmApplyingShared=false}
}
if(__bgmChannel)__bgmChannel.addEventListener('message',e=>{
  const m=e.data;if(m&&m.type==='request-project'&&m.sender!==__bgmSyncId){if(!EMBED_AUTO&&!PIANO_EMBED)window.__BGMFlushSharedSync();return} // ピアノロール窓の初期同期要求
  if(!m||m.type!=='project'||m.sender===__bgmSyncId||typeof m.data!=='string')return;
  if(!__fresh(m.sender,m.seq))return;
  if(EMBED_AUTO&&adr){__pendingShared=m.data;return} // 制御点のドラッグ中は終了後に反映
  __applyShared(m.data);
});
window.__BGMGetAutoSelection=()=>selA&&S&&S.aplace.includes(selA)?{qid:selA.id,aid:selA.aid}:null;
let __lastAutoSel='';
window.__BGMAutoSelWatch=()=>{if(EMBED_AUTO)return;const s=window.__BGMGetAutoSelection(),k=s?s.qid+'|'+s.aid:'';if(k===__lastAutoSel)return;__lastAutoSel=k;window.__BGMOnAutoSelection?.(s)};
/* 親(lmms-ui.js)が専用iframeからの要求を処理するためのAPI */
window.__BGMAutoApi={
  undoPush:snapStr=>{if(typeof snapStr!=='string'||snapStr.length>2e8)return false;try{JSON.parse(snapStr)}catch(_){return false}undo.push(snapStr);if(undo.length>100)undo.shift();redo=[];return true},
  getTransport:()=>({playing:!!playing,beat:playBeat}),
  seek:b=>{if(typeof b==='number'&&isFinite(b))seekTo(Math.max(0,Math.min(S.len,b)))},
  command:c=>{const m={undo:'undo',redo:'redo','toggle-play':'play',stop:'stop',rewind:'rew'}[c];if(m)$(m).click()},
  flush:()=>window.__BGMFlushSharedSync(),
  applyShared:(data,sender,seq)=>{if(typeof data!=='string'||data.length>2e8||sender===__bgmSyncId||!__fresh(sender,seq))return;__applyShared(data)},
  pickClip:qid=>{const q=typeof qid==='string'&&S.aplace.find(x=>x.id===qid);if(q){sSel=null;selOne(q);syncSongBar();draw()}}
};
/* ================= オートメーション専用ウィンドウ(iframe側) ================= */
let __pendingSel=null,__needSyncAt=0,__tPlaying=false,__tRaf=0;
function autoEmptyShow(on){
  let el=document.getElementById('autoEmpty');
  if(!on){if(el)el.hidden=true;return}
  if(!el){el=document.createElement('div');el.id='autoEmpty';el.setAttribute('role','status');
    el.innerHTML='<svg viewBox="0 0 64 64" width="72" height="72" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="10" width="52" height="44" rx="4" opacity=".55"/><path d="M6 24h52M6 38h52M22 10v44M38 10v44" opacity=".25" stroke-width="2"/><path d="M12 46c8 0 8-22 16-22s8 18 16 18 6-14 12-14"/><circle cx="12" cy="46" r="3" fill="currentColor"/><circle cx="28" cy="24" r="3" fill="currentColor"/><circle cx="44" cy="42" r="3" fill="currentColor"/></svg><div class="ae-t">オートメーションが選択されていません</div><div class="ae-s">ソングエディターでオートメーションクリップを選択・作成すると、ここで編集できます。</div><div class="ae-h">つまみやフェーダーを右クリック →「オートメーションクリップを作成」</div><div class="ae-l" id="autoEmptyList"></div>';
    document.body.appendChild(el);
    el.addEventListener('click',e=>{const b=e.target.closest('button[data-qid]');if(b)autoPostParent('pick',{qid:b.dataset.qid})})}
  el.hidden=false;
  const L=el.querySelector('#autoEmptyList'),items=(S&&S.aplace||[]).slice(0,40).map(q=>{const a=S.autos.find(x=>x.id===q.aid);return a?[q.id,a.name,q.s]:null}).filter(Boolean),sig=items.map(i=>i.join('|')).join(';');
  if(L&&L.dataset.sig!==sig){L.dataset.sig=sig;L.textContent='';if(items.length){const h=document.createElement('div');h.className='ae-lh';h.textContent='既存のクリップから選ぶ';L.appendChild(h);
    for(const[id,name,st]of items){const b=document.createElement('button');b.type='button';b.dataset.qid=id;b.textContent=name+'(小節 '+(Math.floor(st/4)+1)+')';L.appendChild(b)}}}
}
/* 親から渡された選択 {qid,aid} を反映。null なら未選択(案内画面) */
function autoApplySel(sel){
  if(!sel){__pendingSel=null;EA=null;EQ=null;eaId=null;eqId=null;asel=new Set();adr=null;AM=null;draw();return}
  const q=S.aplace.find(x=>x.id===sel.qid),a=q&&S.autos.find(x=>x.id===q.aid);
  if(!q||!a){ // プロジェクト同期が未着: 到着後に再適用する
    __pendingSel=sel;EA=null;EQ=null;eaId=null;eqId=null;asel=new Set();adr=null;draw();
    const n=Date.now();if(n-__needSyncAt>300){__needSyncAt=n;autoPostParent('need-sync')}return}
  __pendingSel=null;const same=!!EQ&&EQ.id===q.id;
  EA=a;EQ=q;eaId=a.id;eqId=q.id;
  if(!same){asel=new Set();adr=null;AM=null;AVZ={lo:0,hi:1};roll.scrollLeft=0;svTop.auto=0;
    if(a.target&&!autoDesc(a.target))$('st').textContent='⚠ このクリップの接続先が見つかりません(トラック/エフェクトが削除された可能性)。接続先を選び直してください'}
  draw();
}
function autoReapplySel(){if(__pendingSel)autoApplySel(__pendingSel)}
function autoUpdTransportUI(){const b=$('aPlay');if(b){b.textContent=__tPlaying?'❚❚':'▶';b.classList.toggle('on',__tPlaying)}}
function autoEmbedInit(){
  autoEmptyShow(!EA);
  // 再生・停止・Undo/Redo・シークは親(本体)の単一の再生エンジン/履歴に委譲する
  const cmd=c=>autoPostParent('cmd',{cmd:c});
  $('play').onclick=()=>cmd('toggle-play');$('stop').onclick=()=>cmd('stop');$('rew').onclick=()=>cmd('rewind');
  $('undo').onclick=()=>cmd('undo');$('redo').onclick=()=>cmd('redo');
  seekTo=function(beat){if(typeof beat==='number'&&isFinite(beat))autoPostParent('seek',{beat})};
  $('aPlay').onclick=()=>cmd('toggle-play');$('aStop').onclick=()=>cmd('stop');$('aUndo').onclick=()=>cmd('undo');$('aRedo').onclick=()=>cmd('redo');
  // ツールバーの高さに合わせて編集領域を調整
  const ab=$('abar'),fit=()=>{document.documentElement.style.setProperty('--abar-h',ab.offsetHeight+'px');draw()};
  try{new ResizeObserver(fit).observe(ab);new ResizeObserver(()=>draw()).observe(roll)}catch(_){}
  autoPostParent('ready');
}
if(EMBED_AUTO){
  addEventListener('message',e=>{
    if(e.source!==window.parent)return;
    if(!AUTO_OPEN&&e.origin!==location.origin)return;
    const m=e.data;if(!m||typeof m!=='object'||m.ns!==AUTO_NS||m.v!==1||typeof m.type!=='string')return;
    if(m.type==='select'){
      if(m.qid===null)autoApplySel(null);
      else if(typeof m.qid==='string'&&typeof m.aid==='string'&&m.qid.length<=64&&m.aid.length<=64)autoApplySel({qid:m.qid,aid:m.aid});
    }else if(m.type==='project'){
      if(typeof m.data!=='string'||m.data.length>2e8||m.sender===__bgmSyncId||!__fresh(m.sender,m.seq))return;
      if(adr){__pendingShared=m.data;return}__applyShared(m.data);
    }else if(m.type==='transport'){
      if(typeof m.beat!=='number'||!isFinite(m.beat))return;
      playBeat=Math.max(0,Math.min(1e6,m.beat));__tPlaying=!!m.playing;autoUpdTransportUI();
      if(!__tRaf)__tRaf=requestAnimationFrame(()=>{__tRaf=0;if(VIEW==='auto'&&EA){followPlayhead();draw()}});
    }
  });
  // ショートカット(LMMS風): S 選択 / D 追加(描画) / E 削除(消しゴム) / L 直線 / F 自由描画、矢印キーで選択点を移動
  addEventListener('keydown',e=>{
    if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey||!EA||EA.type==='lfo')return;
    const k=e.key,tl={s:'sel',d:'add',e:'del',l:'line',f:'free'}[k.toLowerCase()];
    if(tl&&k.length===1){ATOOL=tl;updAbar();draw();e.preventDefault();return}
    if(asel.size&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
      e.preventDefault();const g=agrid()||.25,dv=e.shiftKey?.05:.01,L=[...asel];
      let dt=k==='ArrowRight'?g:k==='ArrowLeft'?-g:0,dV=k==='ArrowUp'?dv:k==='ArrowDown'?-dv:0;
      dt=Math.max(-Math.min(...L.map(p=>p.t)),Math.min(EA.len-Math.max(...L.map(p=>p.t)),dt));
      dV=Math.max(-Math.min(...L.map(p=>p.v)),Math.min(1-Math.max(...L.map(p=>p.v)),dV));
      if(!dt&&!dV)return;pushUndo();for(const p of L){p.t=Math.round((p.t+dt)*1e5)/1e5;p.v=clampV(p.v+dV)}sortPts();dirty();draw()}
  });
}
function __bootApp(){
  startFresh(); // 起動時にブラウザ内のプロジェクトは復元しない(新規プロジェクトで開始)
  $('roll').scrollTop=(HI-1-76)*RH;loadAudioFiles();libInit(); // libInit: SF2の「登録情報」だけを読む(本体は読み込まない)
  if(EMBED_AUTO){setView('auto');$('abar').style.display='flex';autoEmbedInit()}
  if(PIANO_EMBED&&__bgmChannel){ // ピアノロール窓: メイン画面に現在のプロジェクトを要求する(空の初期状態をメイン画面へ送らない)
    const ask=()=>{if(__gotShared)return;try{__bgmChannel.postMessage({type:'request-project',sender:__bgmSyncId})}catch(_){}};
    ask();setTimeout(ask,500);setTimeout(ask,2000)}
  else if(__bgmChannel&&!EMBED_AUTO){setTimeout(()=>{try{__bgmChannel.postMessage({type:'project',sender:__bgmSyncId,data:snap()})}catch(_){}},120)}
  PROJ_UNSAVED=false;__bootDone=true;
}
// song-editor.js / lmms-ui.js が読み込まれた後(DOMContentLoaded)に開始する
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',__bootApp);else setTimeout(__bootApp,0);

/* ===== 選択トラックの共有 (親画面 / Piano Roll / 他ウィンドウ) =====
   Piano Roll は別インスタンスで `sel` を個別に持つため、Browser で選んだトラックと
   打ち込み(試聴音・音符の追加先)のトラックが食い違っていた。変更をBroadcastChannelで共有する。 */
(function(){
  if(typeof BroadcastChannel==='undefined'||EMBED_AUTO)return; // オートメーション専用窓はトラック選択を使わない
  const ID=Math.random().toString(36).slice(2)+Date.now().toString(36),CH=new BroadcastChannel('bgm-track-select');
  let last=sel,pending=null;
  const apply=i=>{
    if(!Number.isInteger(i)||i<0)return;
    if(!S||!S.tracks||i>=S.tracks.length){pending=i;return} // トラック追加の同期が先に届かない場合は待つ
    pending=null;if(i===sel){last=i;return}
    sel=i;last=i;selNote=null;selSet.clear();
    try{renderTracks()}catch(_){}
    draw();
  };
  CH.onmessage=e=>{const m=e.data;if(!m||m.t!=='sel'||m.id===ID||!Number.isInteger(m.i)||m.i<0||m.i>9999)return;apply(m.i)};
  const origDraw=draw;
  draw=function(){
    const r=origDraw.apply(this,arguments);
    if(pending!==null&&S&&S.tracks&&pending<S.tracks.length){const i=pending;pending=null;apply(i)}
    else if(sel!==last){last=sel;try{CH.postMessage({t:'sel',id:ID,i:sel})}catch(_){}}
    return r;
  };
  setTimeout(()=>{try{CH.postMessage({t:'sel',id:ID,i:sel})}catch(_){}},400);
})();
;
;

/* ================================================================
   ここから composer-song-editor.js（統合前のファイル名）
   ================================================================ */
/* song-editor.js — Song Editor の LMMS 風拡張
   既存の再生エンジン/データ構造(S.tracks / S.patterns / S.place / S.autotr / S.aplace)はそのまま使い、
   次の UI を追加する(script.js の後に読み込む):
   ・トラックヘッダー(左側のDOM列): 名前/アイコン/折りたたみ/ミュート/ソロ/音量/パン/メニュー/並べ替え
   ・ブロック・オートメーションクリップの複数選択(Shift/Ctrl+クリック、範囲選択)とグループ移動
   ・ブロックのコピー/切り取り/貼り付け、右クリック(長押し)メニューの拡充、矢印キー移動
   ・タイムライン操作(横/縦ズーム、小節の追加/削除) */
(function(){

if(typeof S==='undefined'||typeof EMBED_AUTO==='undefined'||EMBED_AUTO)return; // オートメーション専用窓では使わない
const rt=document.getElementById('rt'),rc=document.getElementById('rc');
if(!rt||!rc)return;
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const st=m=>{try{$('st').textContent=m}catch(_){}};
const tags=['INPUT','SELECT','TEXTAREA'];

/* ================= 共通: メニュー / 入力ポップアップ ================= */
function menu(cx,cy,label,items){
  ctxClose();
  const el=document.createElement('div');el.className='ddp ctxm';el.setAttribute('role','menu');el.setAttribute('aria-label',label);
  el.innerHTML='<div class="ddl" tabindex="-1">'+items.map((it,i)=>it.sep?'<div class="sgm-sep" role="separator"></div>':'<div class="ddi'+(it.off?' sgm-off':'')+'" role="menuitem" tabindex="-1" data-i="'+i+'"'+(it.off?' aria-disabled="true"':'')+'><span class="dt">'+esc(it.t)+'</span></div>').join('')+'</div>';
  document.body.appendChild(el);
  const pw=Math.max(el.offsetWidth,210),pos=DD.place({left:cx,top:cy,right:cx,bottom:cy,width:0},innerWidth,innerHeight,pw,el.offsetHeight,8);
  el.style.left=pos.left+'px';el.style.top=pos.top+'px';el.style.maxHeight=pos.h+'px';el.style.minWidth=pw+'px';
  const rows=[...el.querySelectorAll('.ddi')],R=rows.map(()=>({t:'o'})),state={el,act:Math.max(0,rows.findIndex(r=>!r.classList.contains('sgm-off')))};
  const paint=()=>rows.forEach((r,i)=>r.classList.toggle('act',i===state.act));ctxM=state;paint();requestAnimationFrame(()=>el.classList.add('open'));
  const run=i=>{const it=items[i];if(!it||it.off||!it.run)return;ctxClose();it.run()};
  el.addEventListener('click',e=>{const r=e.target.closest('.ddi');if(r)run(+r.dataset.i)});
  el.addEventListener('mousemove',e=>{const r=e.target.closest('.ddi');if(r){state.act=rows.indexOf(r);paint()}});
  el.addEventListener('keydown',e=>{e.stopPropagation();const k=e.key;if(k==='Escape'||k==='Tab'){e.preventDefault();ctxClose();return}
    if(['ArrowDown','ArrowUp','Home','End'].includes(k)){e.preventDefault();state.act=DD.nav(R,state.act,k);paint()}
    else if(k==='Enter'||k===' '){e.preventDefault();const r=rows[state.act];if(r)run(+r.dataset.i)}});
  el.querySelector('.ddl').focus({preventScroll:true});
}
function popInput(cx,cy,label,val,cb){
  const el=document.createElement('div');el.className='sg-pop';el.setAttribute('role','dialog');el.setAttribute('aria-label',label);
  el.innerHTML='<label>'+esc(label)+'</label><input type="text" maxlength="60"><button type="button">OK</button>';
  document.body.appendChild(el);
  const w=el.offsetWidth,h=el.offsetHeight;el.style.left=Math.max(4,Math.min(innerWidth-w-4,cx))+'px';el.style.top=Math.max(4,Math.min(innerHeight-h-4,cy))+'px';
  const inp=el.querySelector('input'),btn=el.querySelector('button');inp.value=val||'';inp.focus();inp.select();
  let done=false;const fin=ok=>{if(done)return;done=true;document.removeEventListener('pointerdown',away,true);const v=inp.value.trim();el.remove();if(ok&&v)cb(v)};
  const away=e=>{if(!el.contains(e.target))fin(false)};
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();fin(true)}else if(e.key==='Escape'){e.preventDefault();fin(false)}});
  btn.onclick=()=>fin(true);setTimeout(()=>document.addEventListener('pointerdown',away,true),0);
}
function pickColor(cur,cb){
  /* 標準の色選択ダイアログではなく、コスチュームエディターと同じ独自カラーピッカーを開く */
  const v=/^#[0-9a-f]{6}$/i.test(cur||'')?cur:'#2f6fed';
  if(window.CedColor){CedColor.open({value:v,title:'色を変更',onInput:cb,onChange:cb});return}
  const ci=document.createElement('input');ci.type='color';ci.value=v;ci.className='sg-colorpick';
  document.body.appendChild(ci);ci.oninput=()=>cb(ci.value);ci.onchange=()=>{cb(ci.value);ci.remove()};ci.addEventListener('blur',()=>setTimeout(()=>ci.remove(),300));ci.click();
}

/* ================= トラック操作 ================= */
function dupTrack(i){
  const t=S.tracks[i];if(!t)return;syncBuf();bufObj=null;pushUndo();
  const c=JSON.parse(JSON.stringify(Object.assign({},t,{notes:[]})));c.id=uid();c.name=t.name+' (コピー)';
  const src=S.place.filter(q=>q.ti===i);
  S.place.forEach(q=>{if(q.ti>i)q.ti++});
  S.tracks.splice(i+1,0,c);
  const map=new Map();
  for(const q of src){const P0=S.patterns.find(p=>p.id===q.pid);if(!P0)continue;let pid=map.get(P0.id);
    if(!pid){const P=JSON.parse(JSON.stringify(P0));P.id=uid();S.patterns.push(P);pid=P.id;map.set(P0.id,pid)}
    S.place.push({id:uid(),pid,ti:i+1,s:q.s,l:q.l,w:qw(q)})}
  sel=i+1;selNote=null;selSet.clear();fixAuto();dirty();renderTracks();draw();st('トラック「'+t.name+'」を複製しました(ブロックは独立したパターンとして複製)');
}
function delTrack(i){
  const t=S.tracks[i];if(!t)return;if(S.tracks.length<2){alert('最後のトラックは削除できません');return}
  if(!confirm(t.name+' を削除しますか？'))return;pushUndo();syncBuf();S.tracks.splice(i,1);S.place=S.place.filter(p=>p.ti!==i);S.place.forEach(p=>{if(p.ti>i)p.ti--});
  fixAuto();sel=Math.max(0,Math.min(sel,S.tracks.length-1));sSel=null;sSels=new Set();dirty();renderTracks();draw();
}
const ICONS=[['auto','自動(音源で判定)'],['SF2','SF2'],['SYN','シンセ'],['🎹','ピアノ'],['🎸','ギター'],['🔊','ベース'],['🥁','ドラム'],['🎻','ストリングス'],['🎺','ブラス'],['🎤','ボーカル'],['♪','メロディ']];
function iconOf(t){const v=t.icon&&t.icon!=='auto'?t.icon:(t.sf?'SF2':'SYN');return{txt:v,cls:v==='SF2'?'ic-sf':v==='SYN'?'ic-syn':'ic-em'}}
function iconMenu(cx,cy,t){menu(cx,cy,'アイコンの選択',ICONS.map(([v,l])=>({t:(v==='auto'?'':v+'  ')+l+((t.icon||'auto')===v?'  ✓':''),run:()=>{t.icon=v;dirty();draw()}})))}
function foldTrack(t){t.collapsed=!t.collapsed;dirty();draw()}
function trackMenu(cx,cy,i){
  const t=S.tracks[i];if(!t)return;const T=S.tracks.length;
  menu(cx,cy,'トラックのメニュー',[
    {t:'音源設定…',off:!window.BGMInst,run:()=>window.BGMInst&&window.BGMInst.open(t.id)},
    {t:'名前を変更…',run:()=>{const inp=inner.querySelector('.sgh-row[data-i="'+i+'"] .sgh-name');if(inp){inp.focus();inp.select()}}},
    {t:'色を変更…',run:()=>pickColor(t.color,v=>{t.color=v;dirty();renderTracks();draw()})},
    {t:'アイコンを変更…',run:()=>iconMenu(cx,cy,t)},
    {t:t.collapsed?'展開する':'折りたたむ',run:()=>foldTrack(t)},
    {sep:1},
    {t:'トラックを複製',run:()=>dupTrack(i)},
    {t:'上へ移動',off:i===0,run:()=>{pushUndo();moveTrack(i,-1)}},
    {t:'下へ移動',off:i===T-1,run:()=>{pushUndo();moveTrack(i,1)}},
    {sep:1},
    {t:'トラックを追加',run:()=>$('add').click()},
    {t:'トラックを削除…',off:T<2,run:()=>delTrack(i)}]);
}
function autoRowMenu(cx,cy,i){
  const r=S.autotr[i];if(!r)return;
  menu(cx,cy,'オートメーショントラックのメニュー',[
    {t:'名前を変更…',run:()=>{const inp=inner.querySelector('.sgh-row[data-ai="'+i+'"] .sgh-name');if(inp){inp.focus();inp.select()}}},
    {t:'オートメーショントラックを追加',run:()=>$('sgAT').click()},
    {sep:1},
    {t:'このトラックを削除…',run:()=>{const n=S.aplace.filter(q=>q.tr===r.id).length;if(!confirm('オートメーショントラック「'+(r.name||'Auto')+'」'+(n?'と、その上の'+n+'個のクリップ':'')+'を削除しますか?'))return;
      pushUndo();const id=r.id;S.autotr=S.autotr.filter(x=>x.id!==id);S.aplace=S.aplace.filter(q=>q.tr!==id);selOne(null);fixAuto();dirty();draw()}}]);
}

/* ================= トラックヘッダー(DOM) ================= */
const hd=document.createElement('div');hd.id='sgh';hd.setAttribute('role','group');hd.setAttribute('aria-label','トラックヘッダー');
hd.innerHTML='<div class="sgh-corner"><button type="button" id="sghAdd" title="トラックを追加" aria-label="トラックを追加">＋ トラック</button></div><div class="sgh-in" id="sghIn"></div>';
rt.insertBefore(hd,document.getElementById('roll'));
const inner=hd.querySelector('#sghIn');
$('sghAdd').onclick=()=>$('add').click();
hd.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();roll.scrollTop+=e.deltaY},{passive:false});
let Hsig='',Hsrc=null;
const sigNow=()=>S.tracks.map(t=>[t.id,t.name,t.color,t.mute?1:0,t.solo?1:0,t.collapsed?1:0,t.icon||'',t.sf?1:0,instDesc(t)].join('~')).join('|')+'#'+S.autotr.map(r=>r.id+'~'+(r.name||'')).join('|')+'#'+rowBase();

function rowEl(t0,i){
  const tid=t0.id,T=()=>S.tracks.find(x=>x.id===tid)||S.tracks[i]||t0,t=t0;
  const el=document.createElement('div');el.className='sgh-row'+(t.collapsed?' col':'')+(t.mute?' muted':'');el.dataset.i=i;
  el.style.top=rowTop(i)+'px';el.style.height=rowH(i)+'px';
  const ic=iconOf(t);
  el.innerHTML='<span class="sgh-grip" title="ドラッグでトラックを並べ替え" style="background:'+esc(t.color||'#17793b')+'"></span>'+
   '<button type="button" class="sgh-ic '+ic.cls+'" data-a="inst" title="音源設定を開く: '+esc(instDesc(t))+'(アイコンの変更はメニューから)" aria-label="音源設定を開く">'+esc(ic.txt)+'</button>'+
   '<button type="button" class="sgh-fold" data-a="fold" aria-expanded="'+(!t.collapsed)+'" title="'+(t.collapsed?'展開する':'折りたたむ')+'" aria-label="'+(t.collapsed?'展開する':'折りたたむ')+'">'+(t.collapsed?'▸':'▾')+'</button>'+
   '<input class="sgh-name" data-k="name" value="'+esc(t.name)+'" aria-label="トラック名" maxlength="40">'+
   '<button type="button" class="sgh-m'+(t.mute?' on':'')+'" data-a="mute" aria-pressed="'+!!t.mute+'" title="ミュート">M</button>'+
   '<button type="button" class="sgh-s'+(t.solo?' on':'')+'" data-a="solo" aria-pressed="'+!!t.solo+'" title="ソロ">S</button>'+
   '<input class="sgh-vol" data-k="vol" type="range" min="0" max="1" step=".01" title="音量" aria-label="音量">'+
   '<input class="sgh-pan" data-k="pan" type="range" min="-1" max="1" step=".05" title="パン" aria-label="パン">'+
   '<button type="button" class="sgh-menu" data-a="menu" aria-haspopup="menu" title="トラックのメニュー" aria-label="トラックのメニュー">⋯</button>';
  el.querySelector('.sgh-vol').value=t.vol;el.querySelector('.sgh-pan').value=t.pan||0;
  const pick=()=>{if(sel!==S.tracks.indexOf(T())&&S.tracks.indexOf(T())>=0){sel=S.tracks.indexOf(T());selNote=null;selSet.clear();renderTracks();draw()}else if(false){sel=i;selNote=null;selSet.clear();renderTracks();draw()}};
  el.addEventListener('pointerdown',e=>{if(e.target.closest('.sgh-grip'))return;pick()});
  const nm=el.querySelector('.sgh-name');
  nm.addEventListener('input',()=>{T().name=nm.value||'Track';Hsig=sigNow();dirty()});
  nm.addEventListener('change',()=>{if(!nm.value.trim()){nm.value='Track';T().name='Track'}renderTracks();draw()});
  nm.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'||e.key==='Escape')nm.blur()});
  const vol=el.querySelector('.sgh-vol'),pan=el.querySelector('.sgh-pan');
  vol.addEventListener('input',()=>{const t=T();t.vol=+vol.value;if(ctx&&!AUTOLIVE.has('trk:'+t.id+':vol'))getCh(t).in.gain.value=t.vol;dirty()});
  vol.addEventListener('change',()=>renderTracks());
  pan.addEventListener('input',()=>{const t=T();t.pan=+pan.value;if(ctx&&!AUTOLIVE.has('trk:'+t.id+':pan'))getCh(t).pan.pan.value=t.pan;dirty()});
  pan.addEventListener('change',()=>{renderTracks();if(sel===i&&typeof renderMx==='function')renderMx()});
  pan.addEventListener('dblclick',()=>{pan.value=0;pan.dispatchEvent(new Event('input'));pan.dispatchEvent(new Event('change'))});
  el.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
    if(a==='mute'){T().mute=!T().mute;dirty();renderTracks();draw()}
    else if(a==='solo'){T().solo=!T().solo;dirty();renderTracks();draw()}
    else if(a==='fold')foldTrack(T());
    else if(a==='inst'){if(window.BGMInst)window.BGMInst.open(T().id);else{const r=b.getBoundingClientRect();iconMenu(r.left,r.bottom,T())}}
    else if(a==='icon'){const r=b.getBoundingClientRect();iconMenu(r.left,r.bottom,T())}
    else if(a==='menu'){const r=b.getBoundingClientRect();trackMenu(r.left,r.bottom,i)}});
  el.addEventListener('contextmenu',e=>{if(e.target.closest('input[type=text]'))return;e.preventDefault();trackMenu(e.clientX,e.clientY,i)});
  el.querySelector('.sgh-grip').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();startReorder(e,i)});
  return el;
}
function autoRowEl(r0,k){
  const rid=r0.id,R=()=>S.autotr.find(x=>x.id===rid)||S.autotr[k]||r0,r=r0;
  const i=S.tracks.length+k,el=document.createElement('div');el.className='sgh-row auto';el.dataset.ai=k;el.style.top=rowTop(i)+'px';el.style.height=rowH(i)+'px';
  el.innerHTML='<span class="sgh-grip nogrip"></span><span class="sgh-ic ic-auto" title="オートメーショントラック">⟲</span><input class="sgh-name" value="'+esc(r.name||'Auto')+'" aria-label="オートメーショントラック名" maxlength="40"><button type="button" class="sgh-menu" data-a="menu" aria-haspopup="menu" title="メニュー" aria-label="オートメーショントラックのメニュー">⋯</button>';
  const nm=el.querySelector('.sgh-name');
  nm.addEventListener('input',()=>{R().name=nm.value;Hsig=sigNow();dirty()});
  nm.addEventListener('change',()=>{if(!nm.value.trim()){nm.value='Auto';R().name='Auto'}draw()});
  nm.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'||e.key==='Escape')nm.blur()});
  el.querySelector('[data-a="menu"]').addEventListener('click',e=>{const b=e.currentTarget.getBoundingClientRect();autoRowMenu(b.left,b.bottom,k)});
  el.addEventListener('contextmenu',e=>{if(e.target.closest('input[type=text]'))return;e.preventDefault();autoRowMenu(e.clientX,e.clientY,k)});
  return el;
}
function rebuild(){
  const keep=document.activeElement&&hd.contains(document.activeElement)?document.activeElement:null;
  if(keep&&keep.classList.contains('sgh-name'))return false;           // 入力中は作り直さない
  inner.textContent='';inner.style.height=rowTop(rowCount())+'px';
  S.tracks.forEach((t,i)=>inner.appendChild(rowEl(t,i)));S.autotr.forEach((r,k)=>inner.appendChild(autoRowEl(r,k)));
  return true;
}
function syncHeader(){
  const on=VIEW==='song';rc.classList.toggle('sg-hdr-on',on);if(!on)return;
  const sg=sigNow();if((sg!==Hsig||Hsrc!==S)&&rebuild()){Hsig=sg;Hsrc=S}
  inner.style.transform='translateY('+(-roll.scrollTop)+'px)';
  const act=document.activeElement;
  inner.querySelectorAll('.sgh-row[data-i]').forEach(el=>{const i=+el.dataset.i,t=S.tracks[i];if(!t)return;el.classList.toggle('sel',i===sel);
    const v=el.querySelector('.sgh-vol'),p=el.querySelector('.sgh-pan');if(v&&v!==act&&+v.value!==t.vol)v.value=t.vol;if(p&&p!==act&&+p.value!==(t.pan||0))p.value=t.pan||0});
}
roll.addEventListener('scroll',()=>{if(VIEW==='song')inner.style.transform='translateY('+(-roll.scrollTop)+'px)'},{passive:true});
/* Undo/Redo・同期でSが差し替わっても、選択中のブロックをIDで引き継ぐ */
function remapSel(){
  if(sSel&&!S.place.includes(sSel)){const n=S.place.find(q=>q.id===sSel.id);sSel=n||null}
  if(sSels.size){const ids=new Set([...sSels].map(q=>q.id));sSels=new Set(S.place.filter(q=>ids.has(q.id)));if(!sSels.size)sSels=new Set()}
  if(selA&&!S.aplace.includes(selA)){const n=S.aplace.find(q=>q.id===selA.id);selA=n||null}
  if(selAs.size&&[...selAs].some(q=>!S.aplace.includes(q))){const ids=new Set([...selAs].map(q=>q.id));selAs=new Set(S.aplace.filter(q=>ids.has(q.id)))}
}
const _draw=draw;draw=function(){try{remapSel()}catch(_){}const r=_draw.apply(this,arguments);try{syncHeader()}catch(e){console.warn('song header',e)}return r};

/* トラックの並べ替え(グリップのドラッグ) */
function startReorder(e0,i0){
  let cur=i0,moved=false;const rect=()=>hd.getBoundingClientRect();
  const mv=e=>{const y=e.clientY-rect().top-RULER+roll.scrollTop;let tgt=Math.max(0,Math.min(S.tracks.length-1,rowAt(y)));
    while(cur!==tgt){if(!moved){pushUndo();moved=true}const d=tgt>cur?1:-1;moveTrack(cur,d);cur+=d}};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up)};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}

/* ================= 選択(ブロック + オートメーションクリップ) ================= */
const selBlocks=()=>{const set=(sSels.size&&sSels.has(sSel))?sSels:new Set(sSel?[sSel]:[]);return S.place.filter(q=>set.has(q))};
const selClips=()=>selA?S.aplace.filter(q=>selAs.has(q)):[];
const hasSel=()=>selBlocks().length+selClips().length>0;
function clearSel(){sSel=null;sSels=new Set();selOne(null)}
function hitAt(e){
  const r=cv.getBoundingClientRect();if(e.clientY-r.top<RULER)return null;
  const{x,y}=pt(e),ri=rowAt(y);if(ri<0)return null;
  if(ri<S.tracks.length){const q=sgHit(x,ri);return{k:q?'p':null,q,x,y,ri}}
  const ai=ri-S.tracks.length;if(ai>=S.autotr.length)return{k:null,x,y,ri};
  const row=S.autotr[ai];for(let i=S.aplace.length-1;i>=0;i--){const q=S.aplace[i];if(q.tr===row.id&&x>=q.s*BW&&x<=(q.s+q.l)*BW)return{k:'a',q,x,y,ri}}
  return{k:null,x,y,ri};
}
let SELMODE=false,gdrag=null,gLast={q:null,t:0},band=null,alp=null;
function applyBand(){
  const xa=Math.min(band.x0,band.x1),xb=Math.max(band.x0,band.x1),ya=Math.min(band.y0,band.y1),yb=Math.max(band.y0,band.y1);
  const P=new Set(band.addP),A=new Set(band.addA);
  S.place.forEach(q=>{const x0=q.s*BW,x1=x0+qpx(q),y0=rowTop(q.ti),y1=y0+rowH(q.ti);if(x1>=xa&&x0<=xb&&y1>=ya&&y0<=yb)P.add(q)});
  S.aplace.forEach(q=>{const k=S.autotr.findIndex(r=>r.id===q.tr);if(k<0)return;const x0=q.s*BW,x1=(q.s+q.l)*BW,y0=rowTop(S.tracks.length+k),y1=y0+rowH(S.tracks.length+k);if(x1>=xa&&x0<=xb&&y1>=ya&&y0<=yb)A.add(q)});
  const pl=S.place.filter(q=>P.has(q)),al=S.aplace.filter(q=>A.has(q));
  sSels=new Set(pl);sSel=pl[0]||null;selAs=new Set(al);selA=al[0]||null;
}
cv.addEventListener('pointerdown',e=>{
  if(VIEW!=='song'||e.button>0)return;
  const h=hitAt(e);if(!h)return;
  const mod=e.shiftKey||e.ctrlKey||e.metaKey;
  // 1) Shift/Ctrl+クリック: 選択の追加・解除
  if(mod&&h.k){e.stopImmediatePropagation();e.preventDefault();
    if(h.k==='p'){const cur=selBlocks();const set=new Set(cur);if(set.has(h.q))set.delete(h.q);else set.add(h.q);sSels=set;sSel=set.has(h.q)?h.q:([...set][0]||null)}
    else{const cur=selClips();const set=new Set(cur);if(set.has(h.q))set.delete(h.q);else set.add(h.q);selAs=set;selA=set.has(h.q)?h.q:([...set][0]||null)}
    syncSongBar();draw();return}
  // 2) 範囲選択(モードON、または Shift+空き領域)
  if(!h.k&&(SELMODE||e.shiftKey)){e.stopImmediatePropagation();e.preventDefault();cv.setPointerCapture(e.pointerId);
    band={x0:h.x,y0:h.y,x1:h.x,y1:h.y,addP:mod?selBlocks():[],addA:mod?selClips():[]};sband={x0:h.x,y0:h.y,x1:h.x,y1:h.y};
    if(!mod){sSel=null;sSels=new Set();selOne(null)}syncSongBar();draw();return}
  // 3) 複数選択された項目のドラッグ=グループ移動
  const B=selBlocks(),C=selClips();
  if(h.k&&B.length+C.length>1&&(h.k==='p'?B.includes(h.q):C.includes(h.q))){
    e.stopImmediatePropagation();e.preventDefault();cv.setPointerCapture(e.pointerId);
    const now=Date.now();
    if(gLast.q===h.q&&now-gLast.t<400){gLast={q:null,t:0};if(h.k==='p')openPattern(h.q);else openAuto(h.q);return}
    gLast={q:h.q,t:now};
    const items=[...B.map(q=>({k:'p',q,s:q.s,ti:q.ti})),...C.map(q=>({k:'a',q,s:q.s,ri:S.autotr.findIndex(r=>r.id===q.tr)}))];
    const ref=items.find(o=>o.q===h.q);
    gdrag={items,ref,ox:h.x/BW-ref.s,row0:rowAt(h.y),before:snap(),moved:false,cx:e.clientX,cy:e.clientY};return}
  // 通常のクリック: 以前の複数選択を持ち越さない(元の単一選択処理に任せる)
  if(h.k==='a')sSels=new Set();else{sSels=new Set();selAs=new Set()}
  // タッチ: オートメーションクリップの長押しでメニュー
  if(h.k==='a'&&e.pointerType==='touch'){const q=h.q,cx=e.clientX,cy=e.clientY;clearTimeout(alp);alp=setTimeout(()=>{alp=null;autoClipMenu(cx,cy,q)},560)}
},true);
cv.addEventListener('pointermove',e=>{
  if(alp&&e.pointerType==='touch'){/* 少しでも動いたら長押し扱いにしない(ドラッグ優先) */clearTimeout(alp);alp=null}
  if(VIEW!=='song')return;
  if(band){const{x,y}=pt(e);band.x1=x;band.y1=y;sband.x1=x;sband.y1=y;edgeScroll(e);applyBand();draw();return}
  if(gdrag){
    if(!gdrag.moved&&Math.hypot(e.clientX-gdrag.cx,e.clientY-gdrag.cy)<8)return;
    if(!gdrag.moved){gdrag.moved=true;pushUndoSnap(gdrag.before)}
    edgeScroll(e);const{x,y}=pt(e),G=gdrag,T=S.tracks.length,A=S.autotr.length;
    let ds=sgSnap(x/BW-G.ox)-G.ref.s;
    ds=Math.max(ds,-Math.min(...G.items.map(o=>o.s)));ds=Math.min(ds,Math.min(...G.items.map(o=>MAXBARS*4-o.q.l-o.s)));
    let dr=rowAt(y)-G.row0;
    for(const o of G.items){const base=o.k==='p'?o.ti:o.ri;const lo=0,hi=(o.k==='p'?T:A)-1;dr=Math.max(dr,lo-base);dr=Math.min(dr,hi-base)}
    for(const o of G.items){o.q.s=o.s+ds;if(o.k==='p')o.q.ti=o.ti+dr;else o.q.tr=S.autotr[o.ri+dr].id}
    NC=null;fitSong();draw()}
});
const gEnd=()=>{
  clearTimeout(alp);alp=null;
  if(band){band=null;sband=null;syncSongBar();draw();const n=selBlocks().length+selClips().length;if(n)st(n+'個を選択しました(Ctrl+C/X でコピー・切り取り、Delete で削除、ドラッグで移動)')}
  if(gdrag){const m=gdrag.moved;gdrag=null;if(m)dirty();draw()}
};
cv.addEventListener('pointerup',gEnd);cv.addEventListener('pointercancel',gEnd);

/* ================= コピー / 切り取り / 貼り付け / 削除 / 複製 ================= */
let BLK=null;
function songCopy(cut){
  const B=selBlocks(),C=selClips();if(!B.length&&!C.length){st('コピーするブロックまたはクリップを選択してください');return}
  syncBuf();
  if(B.length){const s0=Math.min(...B.map(q=>q.s)),pats=new Map();
    for(const q of B){const P=patOf(q);if(P&&!pats.has(P.id))pats.set(P.id,JSON.parse(JSON.stringify(P)))}
    BLK={cut:!!cut,items:B.map(q=>({pid:q.pid,ti:q.ti,ds:q.s-s0,l:q.l,w:qw(q)})),pats}}else BLK=null;
  if(C.length)aClipCopy(false);else ACBUF=null;
  const n=B.length+C.length;
  if(cut)songDelete();
  st(n+'個を'+(cut?'切り取り':'コピー')+'しました(Ctrl+V で再生位置に貼り付け)');
}
function songPaste(){
  if(!BLK&&!ACBUF){st('貼り付けるものがありません');return}
  let pushed=false;
  if(ACBUF&&ACBUF.items&&ACBUF.items.length){aClipPaste();pushed=true}
  if(BLK){
    if(!pushed)pushUndo();
    const base=Math.max(0,sgSnap(playBeat)),idMap=new Map(),nq=[];
    for(const it of BLK.items){const P0=BLK.pats.get(it.pid);if(!P0)continue;
      let pid=idMap.get(it.pid);
      if(!pid){const P=JSON.parse(JSON.stringify(P0));P.id=uid();if(!BLK.cut)P.name=P0.name+' (コピー)';S.patterns.push(P);pid=P.id;idMap.set(it.pid,pid)}
      const s=base+it.ds;if(s+it.l>MAXBARS*4)continue;
      const q={id:uid(),pid,ti:Math.max(0,Math.min(it.ti,S.tracks.length-1)),s,l:it.l,w:it.w};S.place.push(q);nq.push(q)}
    if(nq.length){sSels=new Set(nq);sSel=nq[0];selA=null;selAs=new Set()}
    fitSong();dirty();syncSongBar();draw();st(nq.length+'個のブロックを貼り付けました')}
}
function songDelete(){
  const B=selBlocks(),C=selClips();if(!B.length&&!C.length)return;pushUndo();
  if(B.length){const pats=[...new Set(B.map(q=>patOf(q)).filter(Boolean))];S.place=S.place.filter(q=>!B.includes(q));
    for(const P of pats)if(P!==EP&&!S.place.some(q=>q.pid===P.id))S.patterns=S.patterns.filter(p=>p!==P);sSel=null;sSels=new Set()}
  if(C.length){const aids=new Set(C.map(q=>q.aid));S.aplace=S.aplace.filter(q=>!C.includes(q));if(EQ&&C.includes(EQ)){EQ=null;eqId=null}selOne(null);
    S.autos=S.autos.filter(a=>!aids.has(a.id)||a===EA||S.aplace.some(q=>q.aid===a.id))}
  dirty();syncSongBar();draw();
}
function groupDup(){
  const B=selBlocks(),C=selClips(),all=[...B,...C];if(!all.length)return;
  const s0=Math.min(...all.map(q=>q.s)),e0=Math.max(...all.map(q=>q.s+q.l)),span=e0-s0;
  if(e0+span>MAXBARS*4){alert('最大小節数を超えるため複製できません');return}
  pushUndo();const nb=[],nc=[];
  for(const q of B){const n={id:uid(),pid:q.pid,ti:q.ti,s:q.s+span,l:q.l,w:qw(q)};S.place.push(n);nb.push(n)}
  for(const q of C){const n={id:uid(),aid:q.aid,tr:q.tr,s:q.s+span,l:q.l};S.aplace.push(n);nc.push(n)}
  sSels=new Set(nb);sSel=nb[0]||null;selAs=new Set(nc);selA=nc[0]||null;fitSong();dirty();syncSongBar();draw();st(all.length+'個を複製しました');
}
function selectAllSong(){
  sSels=new Set(S.place);sSel=S.place[0]||null;selAs=new Set(S.aplace);selA=S.aplace[0]||null;syncSongBar();draw();
  st((S.place.length+S.aplace.length)+'個を選択しました');
}
function moveSel(dx,dy){
  const B=selBlocks(),C=selClips(),all=[...B,...C];if(!all.length)return;
  let ds=dx;ds=Math.max(ds,-Math.min(...all.map(q=>q.s)));ds=Math.min(ds,Math.min(...all.map(q=>MAXBARS*4-q.l-q.s)));
  let dr=dy;if(B.length){dr=Math.max(dr,-Math.min(...B.map(q=>q.ti)));dr=Math.min(dr,S.tracks.length-1-Math.max(...B.map(q=>q.ti)))}
  if(C.length){const ri=C.map(q=>S.autotr.findIndex(r=>r.id===q.tr));if(!B.length){dr=Math.max(dr,-Math.min(...ri));dr=Math.min(dr,S.autotr.length-1-Math.max(...ri))}else dr=0}
  if(!ds&&!dr)return;pushUndo();
  for(const q of B){q.s+=ds;q.ti+=dr}
  for(const q of C){q.s+=ds;if(dr&&!B.length){const k=S.autotr.findIndex(r=>r.id===q.tr);q.tr=S.autotr[k+dr].id}}
  NC=null;fitSong();dirty();draw();
}
addEventListener('keydown',e=>{
  if(VIEW!=='song'||tags.includes(e.target.tagName)||e.isComposing)return;
  if(ctxM||(typeof sbo!=='undefined'&&!sbo.hidden))return;
  const mod=e.ctrlKey||e.metaKey,k=e.key,stop=()=>{e.preventDefault();e.stopImmediatePropagation()};
  if(mod&&!e.altKey&&!e.shiftKey){
    const l=k.toLowerCase();
    if(l==='c'&&hasSel()){stop();songCopy(false)}
    else if(l==='x'&&hasSel()){stop();songCopy(true)}
    else if(l==='v'&&(BLK||ACBUF)){stop();songPaste()}
    else if(l==='a'){stop();selectAllSong()}
    else if(l==='d'&&selBlocks().length+selClips().length>1){stop();groupDup()}
    return}
  if((k==='Delete'||k==='Backspace')&&hasSel()){stop();songDelete();return}
  if(k==='Escape'&&hasSel()){clearSel();syncSongBar();draw();return}
  if(!mod&&!e.altKey&&hasSel()&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k)){
    stop();const g=sgG()||.25;moveSel(k==='ArrowLeft'?-g:k==='ArrowRight'?g:0,k==='ArrowUp'?-1:k==='ArrowDown'?1:0)}
},true);

/* ================= 右クリック / 長押しメニュー ================= */
function renameBlock(cx,cy,q){const P=patOf(q);if(!P)return;popInput(cx,cy,'パターン名',P.name,v=>{pushUndo();P.name=v;dirty();syncSongBar();draw()})}
function recolorBlock(q){const P=patOf(q);if(!P)return;let first=true;pickColor(P.color,v=>{if(first){pushUndo();first=false}P.color=v;dirty();syncSongBar();draw()})}
openBlockMenu=function(cx,cy,q){
  ctxClose();if(!selBlocks().includes(q)){sSels=new Set();sSel=q}selA=null;syncSongBar();draw();
  const multi=selBlocks().length+selClips().length>1;
  menu(cx,cy,'ブロックのメニュー',[
    {t:'ピアノロールで開く',run:()=>openPattern(q)},
    {t:'名前を変更…',off:multi,run:()=>renameBlock(cx,cy,q)},
    {t:'色を変更…',off:multi,run:()=>recolorBlock(q)},
    {sep:1},
    {t:'コピー (Ctrl+C)',run:()=>songCopy(false)},
    {t:'切り取り (Ctrl+X)',run:()=>songCopy(true)},
    {t:'貼り付け (Ctrl+V)',off:!(BLK||ACBUF),run:songPaste},
    {sep:1},
    {t:'複製(同じパターンを参照)',run:()=>{if(multi)groupDup();else{sSel=q;dupPl(false)}}},
    {t:'独立コピーを作成',off:multi,run:()=>{sSel=q;dupPl(true)}},
    {sep:1},
    {t:'ブロック長を変更…',off:multi,run:()=>menuAction('w',q)},
    {t:'再生範囲を編集…',off:multi,run:()=>menuAction('r',q)},
    {t:'表示幅を再生範囲に合わせる',off:multi,run:()=>menuAction('fit',q)},
    {t:'表示幅を初期値に戻す',off:multi,run:()=>menuAction('reset',q)},
    {sep:1},
    {t:multi?'選択した項目を削除':'ブロックを削除',run:songDelete},
    {t:'パターンを削除…',off:multi,run:()=>{sSel=q;delPat()}}]);
};
function autoClipMenu(cx,cy,q){
  const a=S.autos.find(x=>x.id===q.aid);if(!a)return;
  if(!selClips().includes(q)){selOne(q)}selA=q;sSel=null;sSels=new Set();syncSongBar();draw();
  const multi=selBlocks().length+selClips().length>1;
  menu(cx,cy,'オートメーションクリップのメニュー',[
    {t:'オートメーションエディターで開く',run:()=>openAuto(q)},
    {t:'名前を変更…',off:multi,run:()=>popInput(cx,cy,'クリップ名',a.name,v=>{pushUndo();a.name=v;dirty();syncSongBar();draw()})},
    {t:'色を変更…',off:multi,run:()=>{let f=true;pickColor(a.color,v=>{if(f){pushUndo();f=false}a.color=v;dirty();syncSongBar();draw()})}},
    {sep:1},
    {t:'コピー (Ctrl+C)',run:()=>songCopy(false)},
    {t:'切り取り (Ctrl+X)',run:()=>songCopy(true)},
    {t:'貼り付け (Ctrl+V)',off:!(BLK||ACBUF),run:songPaste},
    {sep:1},
    {t:'複製(同じクリップを参照)',run:()=>{if(multi)groupDup();else dupAblk(false)}},
    {t:'独立コピーを作成',off:multi,run:()=>dupAblk(true)},
    {sep:1},
    {t:multi?'選択した項目を削除':'クリップを削除',run:songDelete}]);
}
cv.addEventListener('contextmenu',e=>{
  if(VIEW!=='song')return;const h=hitAt(e);
  if(h&&h.k==='a'){e.preventDefault();autoClipMenu(e.clientX,e.clientY,h.q)}
  else if(h&&!h.k&&h.ri>=0&&h.ri<S.tracks.length){e.preventDefault();
    menu(e.clientX,e.clientY,'ソングエディターのメニュー',[
      {t:'ここに貼り付け(再生位置)',off:!(BLK||ACBUF),run:songPaste},
      {t:'すべて選択 (Ctrl+A)',run:selectAllSong},
      {sep:1},
      {t:'トラックを追加',run:()=>$('add').click()},
      {t:'オートメーショントラックを追加',run:()=>$('sgAT').click()}])}
});

/* ================= タイムライン / 表示の操作 ================= */
function addBars(n){
  let end=0;for(const q of S.place)end=Math.max(end,q.s+q.l);for(const q of S.aplace)end=Math.max(end,q.s+q.l);
  const lo=Math.max(16,Math.ceil(end/4)*4),want=Math.max(lo,Math.min(MAXBARS*4,S.len+n*4));
  if(want===S.len){st(n>0?'これ以上小節を追加できません':'ブロック・クリップのある位置より前には縮められません');return}
  pushUndo();S.len=want;fitLen();dirty();draw();st('曲の長さ: '+(S.len/4)+' 小節');
}
function zoomTrackH(f){SZV=Math.max(.6,Math.min(2,SZV*f));try{localStorage.setItem('daw-szv',String(SZV))}catch(_){}draw()}
const sgbar=document.getElementById('sgbar');
if(sgbar){
  const bar2=document.createElement('div');bar2.className='sgbar2';
  bar2.innerHTML='<button type="button" id="sgSelMode" aria-pressed="false" title="範囲選択モード: 空き領域のドラッグでブロック・クリップを範囲選択(ONの間は空きをタップしてもブロックを作りません)。Shift+ドラッグでも可">範囲選択</button><span class="sep"></span>'+
   '<span class="sl">時間</span><button type="button" id="sgZhm" title="横ズームアウト (Ctrl+ホイール)" aria-label="横ズームアウト">−</button><button type="button" id="sgZhp" title="横ズームイン (Ctrl+ホイール)" aria-label="横ズームイン">＋</button>'+
   '<span class="sl">高さ</span><button type="button" id="sgZvm" title="トラックを低く" aria-label="トラックの高さを小さく">−</button><button type="button" id="sgZvp" title="トラックを高く" aria-label="トラックの高さを大きく">＋</button>'+
   '<span class="sl">小節</span><button type="button" id="sgBm" title="曲の終わりを1小節短くする(使用中の範囲まで)" aria-label="小節を減らす">−</button><button type="button" id="sgBp" title="曲の終わりを1小節延ばす" aria-label="小節を増やす">＋</button>'+
   '<span class="sl hintline">Shift/Ctrl+クリック:複数選択 / Ctrl+C・X・V・A・D / Delete / 矢印:移動 / Ctrl+ホイール:ズーム / Shift+ホイール:横スクロール</span>';
  bar2.title='Shift/Ctrl+クリック:複数選択 / Ctrl+C・X・V・A・D / Delete / 矢印キー:移動 / Ctrl+ホイール:ズーム / Shift+ホイール:横スクロール';
  sgbar.appendChild(bar2);
  const selBtn=$('sgSelMode');
  selBtn.onclick=()=>{SELMODE=!SELMODE;selBtn.classList.toggle('on',SELMODE);selBtn.setAttribute('aria-pressed',SELMODE);st(SELMODE?'範囲選択モード ON: 空き領域をドラッグして選択':'範囲選択モード OFF')};
  $('sgZhm').onclick=()=>zoomH(zh/1.25);$('sgZhp').onclick=()=>zoomH(zh*1.25);
  $('sgZvm').onclick=()=>zoomTrackH(1/1.2);$('sgZvp').onclick=()=>zoomTrackH(1.2);
  $('sgBm').onclick=()=>addBars(-1);$('sgBp').onclick=()=>addBars(1);
}
roll.addEventListener('wheel',e=>{if(VIEW==='song'&&e.shiftKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();roll.scrollLeft+=(e.deltaY||e.deltaX)}},{passive:false});

window.SongEditorExt={trackMenu,dupTrack,delTrack,songCopy,songPaste,songDelete,groupDup,selectAllSong,selBlocks,selClips,addBars,zoomTrackH};
draw();
})();
;
;

/* ================================================================
   ここから composer-sf2-extract.js（統合前のファイル名）
   ================================================================ */

/* ================= SF2 音色抽出・書き出し(コア) =================
   読み込み済みSF2から、選んだプリセットだけを含む新しい SoundFont 2 (RIFF 'sfbk') を生成する。
   ・元のSF2は読み取るだけ(Blob.slice)。書き換えない
   ・サンプル本体はメモリに載せない: 元Blobのスライスを、そのまま新しいBlobの部品として連結(ブラウザがディスクから直接コピー)
   ・メモリを使うのは「曲データ(pdta)」だけ(選んだ分のレコードを作り直す)
   ・Preset → Instrument → Sample の参照番号(pbag/pgen/ibag/igen/shdr/sampleLink)はすべて作り直す
   ・Generator / Modulator は1バイトも変えずにコピー(参照番号 41=instrument, 53=sampleID だけ付け替え)
   ・サンプルは元の長さ+ループ位置(sample先頭からの相対位置)を保ち、各サンプルの後ろに仕様どおり46点のゼロを置く
   ・24bit拡張(sm24)がある元ファイルは、同じ範囲を sm24 にもコピーする
   このファイルは DOM に依存しない(Node.js でもテストできる)。 */
(function(root){
const U32MAX=4294967295;
const ZERO92=new Uint8Array(92); // 46点(16bit) = 92バイトのゼロ
const te=new TextEncoder();
const s4=(u,o)=>String.fromCharCode(u[o],u[o+1],u[o+2],u[o+3]);
const cstr=(u,o,n)=>{let s='';for(let i=0;i<n;i++){const c=u[o+i];if(!c)break;s+=String.fromCharCode(c)}return s};
const rdSlice=async(blob,o,n)=>{const e=Math.min(blob.size,o+n);return o>=e?new Uint8Array(0):new Uint8Array(await blob.slice(o,e).arrayBuffer())};

/* ---------- 1. 元SF2の「生の」構造を読む(サンプル本体は読まない) ---------- */
async function readStructure(blob){
  const L=blob.size;
  const head=await rdSlice(blob,0,12);
  if(L<12||s4(head,0)!=='RIFF'||s4(head,8)!=='sfbk')throw new Error('SoundFontファイルではありません');
  const st={blob,size:L,info:[],ifil:{major:2,minor:1},smplOff:-1,smplLen:0,sm24Off:-1,sm24Len:0,pd:null,dv:null,ch:{},warnings:[]};
  let o=12,havePdta=false;
  while(o+8<=L){
    const h=await rdSlice(blob,o,12),id=s4(h,0),sz=new DataView(h.buffer).getUint32(4,true);
    if(id==='LIST'&&o+12<=L){
      const ty=s4(h,8),end=Math.min(L,o+8+sz);
      if(ty==='INFO'){
        const u=await rdSlice(blob,o+12,Math.max(0,end-(o+12)));let p=0;const dv=new DataView(u.buffer);
        while(p+8<=u.length){const cid=s4(u,p),cs=dv.getUint32(p+4,true),d=u.slice(p+8,Math.min(u.length,p+8+cs));
          st.info.push({id:cid,data:d});if(cid==='ifil'&&d.length>=4){st.ifil={major:d[0]|(d[1]<<8),minor:d[2]|(d[3]<<8)}}
          p+=8+cs+(cs&1)}}
      else if(ty==='sdta'){let p=o+12;
        while(p+8<=end){const hh=await rdSlice(blob,p,8),cid=s4(hh,0),cs=new DataView(hh.buffer).getUint32(4,true),len=Math.max(0,Math.min(cs,end-(p+8)));
          if(cid==='smpl'){st.smplOff=p+8;st.smplLen=len}else if(cid==='sm24'){st.sm24Off=p+8;st.sm24Len=len}
          p+=8+cs+(cs&1)}}
      else if(ty==='pdta'){
        const u=await rdSlice(blob,o+12,Math.max(0,end-(o+12))),dv=new DataView(u.buffer);let p=0;
        while(p+8<=u.length){const cid=s4(u,p),cs=dv.getUint32(p+4,true);st.ch[cid]=[p+8,Math.min(cs,Math.max(0,u.length-(p+8)))];p+=8+cs+(cs&1)}
        st.pd=u;st.dv=dv;havePdta=true}}
    o+=8+sz+(sz&1)}
  if(st.ifil.major>=3)throw new Error('SF3(圧縮形式)は未対応です。SF2のみ抽出できます');
  if(st.smplOff<0)throw new Error('サンプルデータ(smpl)が見つかりません');
  if(!havePdta)throw new Error('プリセットデータ(pdta)が見つかりません');
  const sizes={phdr:38,pbag:4,pmod:10,pgen:4,inst:22,ibag:4,imod:10,igen:4,shdr:46};
  for(const k of ['phdr','pbag','pgen','inst','ibag','igen','shdr'])if(!st.ch[k])throw new Error('必要なデータ('+k+')がありません');
  st.n={};for(const k in sizes){const c=st.ch[k];st.n[k]=c?Math.floor(c[1]/sizes[k]):0}
  if(st.n.phdr<1||st.n.inst<1||st.n.shdr<1||st.n.pbag<1||st.n.ibag<1)throw new Error('SoundFontの構造が不正です(終端レコードがありません)');
  // 圧縮サンプル(SF3)の検出
  for(let i=0;i<st.n.shdr-1;i++)if(shType(st,i)&0x10)throw new Error('圧縮サンプル(SF3)は未対応です');
  return st}
/* レコードの読み取り(pdtaの生バイトから直接) */
const R16=(st,k,i,sz,off)=>st.dv.getUint16(st.ch[k][0]+i*sz+off,true);
const R32=(st,k,i,sz,off)=>st.dv.getUint32(st.ch[k][0]+i*sz+off,true);
const phBag=(st,i)=>R16(st,'phdr',i,38,24), phName=(st,i)=>cstr(st.pd,st.ch.phdr[0]+i*38,20);
const phPreset=(st,i)=>R16(st,'phdr',i,38,20), phBank=(st,i)=>R16(st,'phdr',i,38,22);
const pbGen=(st,i)=>R16(st,'pbag',i,4,0), pbMod=(st,i)=>R16(st,'pbag',i,4,2);
const ibGen=(st,i)=>R16(st,'ibag',i,4,0), ibMod=(st,i)=>R16(st,'ibag',i,4,2);
const inBag=(st,i)=>R16(st,'inst',i,22,20), inName=(st,i)=>cstr(st.pd,st.ch.inst[0]+i*22,20);
const pgOp=(st,i)=>R16(st,'pgen',i,4,0), pgAmt=(st,i)=>R16(st,'pgen',i,4,2);
const igOp=(st,i)=>R16(st,'igen',i,4,0), igAmt=(st,i)=>R16(st,'igen',i,4,2);
const shStart=(st,i)=>R32(st,'shdr',i,46,20), shEnd=(st,i)=>R32(st,'shdr',i,46,24), shSL=(st,i)=>R32(st,'shdr',i,46,28), shEL=(st,i)=>R32(st,'shdr',i,46,32);
const shLink=(st,i)=>R16(st,'shdr',i,46,42), shType=(st,i)=>R16(st,'shdr',i,46,44), shName=(st,i)=>cstr(st.pd,st.ch.shdr[0]+i*46,20);

/* プリセット一覧(phdrの並び順の番号 idx つき)。終端(EOP)は含まない */
function listPresets(st){const out=[];for(let i=0;i<st.n.phdr-1;i++)out.push({idx:i,name:phName(st,i),bank:phBank(st,i),preset:phPreset(st,i)});return out}

/* ---------- 2. 選んだプリセットから「何を収録するか」を決める ---------- */
function plan(st,idxs){
  const W=[],nPre=st.n.phdr-1,nInst=st.n.inst-1,nSamp=st.n.shdr-1;
  const sel=[...new Set(idxs)].filter(i=>Number.isInteger(i)&&i>=0&&i<nPre).sort((a,b)=>a-b);
  const nPgen=st.n.pgen,nIgen=st.n.igen,nPmod=st.n.pmod,nImod=st.n.imod;
  const sampleOK=new Map(); // 元サンプル番号 → 使えるか(結果をキャッシュ)
  const badSamp=new Set();
  const usable=i=>{let r=sampleOK.get(i);if(r!==undefined)return r;
    const t=shType(st,i),a=shStart(st,i),e=shEnd(st,i);r=true;
    if(t&0x8000){r=false;W.push('ROMサンプル「'+shName(st,i)+'」は収録できないため、それを使うゾーンを除外しました')}
    else if(e<a||e*2>st.smplLen||st.smplOff+e*2>st.size){r=false;W.push('サンプル「'+shName(st,i)+'」のデータが範囲外(破損)のため、それを使うゾーンを除外しました')}
    sampleOK.set(i,r);return r};
  // --- プリセットのゾーン ---
  const presets=[],instUsed=new Set();let linkedMods=0;
  for(const p of sel){
    const b0=phBag(st,p),b1=phBag(st,p+1),zones=[];
    if(b1<b0||b1>st.n.pbag-1){W.push('プリセット「'+phName(st,p)+'」のゾーン範囲が不正なため、空にしました');presets.push({p,zones});continue}
    for(let b=b0;b<b1;b++){
      const g0=pbGen(st,b),g1=pbGen(st,b+1),m0=pbMod(st,b),m1=pbMod(st,b+1);
      if(g1<g0||g1>nPgen||m1<m0||m1>nPmod){W.push('プリセット「'+phName(st,p)+'」のゾーン'+(b-b0)+'が不正なため除外しました');continue}
      let ok=true,has=false;const refs=[];
      for(let g=g0;g<g1;g++)if(pgOp(st,g)===41){has=true;const v=pgAmt(st,g);if(v>=nInst){ok=false;break}refs.push(v)}
      if(!ok){W.push('プリセット「'+phName(st,p)+'」のゾーン'+(b-b0)+'は存在しないInstrumentを指すため除外しました');continue}
      for(const v of refs)instUsed.add(v);
      for(let m=m0;m<m1;m++)if(st.dv.getUint16(st.ch.pmod[0]+m*10+2,true)&0x8000)linkedMods++;
      zones.push({g0,g1,m0,m1})}
    presets.push({p,zones})}
  // --- Instrument のゾーン ---
  const insts=[...instUsed].sort((a,b)=>a-b),instPlans=[],sampUsed=new Set();
  for(const i of insts){
    const b0=inBag(st,i),b1=inBag(st,i+1),zones=[];
    if(b1<b0||b1>st.n.ibag-1){W.push('Instrument「'+inName(st,i)+'」のゾーン範囲が不正なため、空にしました');instPlans.push({i,zones});continue}
    for(let b=b0;b<b1;b++){
      const g0=ibGen(st,b),g1=ibGen(st,b+1),m0=ibMod(st,b),m1=ibMod(st,b+1);
      if(g1<g0||g1>nIgen||m1<m0||m1>nImod){W.push('Instrument「'+inName(st,i)+'」のゾーン'+(b-b0)+'が不正なため除外しました');continue}
      let ok=true;const refs=[];
      for(let g=g0;g<g1;g++)if(igOp(st,g)===53){const v=igAmt(st,g);if(v>=nSamp||!usable(v)){ok=false;break}refs.push(v)}
      if(!ok){continue}
      for(const v of refs)sampUsed.add(v);
      for(let m=m0;m<m1;m++)if(st.dv.getUint16(st.ch.imod[0]+m*10+2,true)&0x8000)linkedMods++;
      zones.push({g0,g1,m0,m1})}
    instPlans.push({i,zones})}
  // --- ステレオ等の関連(sampleLink)の相手も収録する(参照番号を壊さないため) ---
  const stack=[...sampUsed];let linkAdded=0;
  while(stack.length){const s=stack.pop(),t=shType(st,s)&0x7fff;
    if(t===2||t===4||t===8){const l=shLink(st,s);
      if(l<nSamp&&!sampUsed.has(l)&&l!==s){if(usable(l)){sampUsed.add(l);stack.push(l);linkAdded++}else W.push('ステレオの相手サンプルを収録できないため「'+shName(st,s)+'」はモノラル扱いにしました')}}}
  const samps=[...sampUsed].sort((a,b)=>a-b);
  // --- 新しい番号 ---
  const instMap=new Map(insts.map((v,k)=>[v,k])),sampMap=new Map(samps.map((v,k)=>[v,k]));
  // --- 寸法 ---
  const cnt=(arr,f)=>arr.reduce((s,x)=>s+x.zones.reduce((a,z)=>a+f(z),0),0);
  const nPZ=cnt(presets,z=>1),nPG=cnt(presets,z=>z.g1-z.g0),nPM=cnt(presets,z=>z.m1-z.m0);
  const nIZ=cnt(instPlans,z=>1),nIG=cnt(instPlans,z=>z.g1-z.g0),nIM=cnt(instPlans,z=>z.m1-z.m0);
  let pts=0;const sampLay=[];
  for(const s of samps){const n=shEnd(st,s)-shStart(st,s);sampLay.push({s,n,at:pts});pts+=n+46}
  const use24=st.sm24Off>=0&&st.ifil.major===2;
  const smplBytes=pts*2,sm24Bytes=use24?pts+(pts&1):0;
  const pdtaChunks=[['phdr',(presets.length+1)*38],['pbag',(nPZ+1)*4],['pmod',(nPM+1)*10],['pgen',(nPG+1)*4],['inst',(insts.length+1)*22],['ibag',(nIZ+1)*4],['imod',(nIM+1)*10],['igen',(nIG+1)*4],['shdr',(samps.length+1)*46]];
  const pdtaBytes=4+pdtaChunks.reduce((s,c)=>s+8+c[1],0);
  const sdtaBytes=4+8+smplBytes+(use24?8+sm24Bytes:0);
  // 共有サンプル(2つ以上のInstrumentが参照)の数
  const refCount=new Map();for(const ip of instPlans){const seen=new Set();for(const z of ip.zones)for(let g=z.g0;g<z.g1;g++)if(igOp(st,g)===53){const v=igAmt(st,g);if(!seen.has(v)){seen.add(v);refCount.set(v,(refCount.get(v)||0)+1)}}}
  let shared=0;for(const c of refCount.values())if(c>1)shared++;
  if(linkedMods)W.push('リンク型Modulatorが'+linkedMods+'件あります(参照先は元のゾーン内の相対位置のまま保持します)');
  return {sel,presets,insts:instPlans,samps,sampLay,instMap,sampMap,nPZ,nPG,nPM,nIZ,nIG,nIM,pts,use24,smplBytes,sm24Bytes,pdtaChunks,pdtaBytes,sdtaBytes,
    presetCount:presets.length,instCount:insts.length,sampleCount:samps.length,sharedSamples:shared,linkAdded,warnings:W,
    srcPresets:nPre,srcInsts:nInst,srcSamples:nSamp}}

/* ---------- 3. INFO(メタ情報) ---------- */
const zs=(str,max)=>{let b=te.encode(String(str)).slice(0,max-1);const n=b.length+1,len=n+(n&1),u=new Uint8Array(len);u.set(b);return u}; // 0終端+偶数長
function buildInfo(st,pl,o){
  const keep=id=>st.info.find(x=>x.id===id);
  const chunks=[];const put=(id,data)=>chunks.push([id,data]);
  const minor=pl.use24?4:(st.ifil.major===2&&st.ifil.minor>=1?st.ifil.minor:1);
  put('ifil',new Uint8Array([2,0,minor&255,minor>>8]));
  const isng=keep('isng');put('isng',isng&&isng.data.length?pad2(isng.data):zs('EMU8000',256));
  put('INAM',zs(o.name||'Extracted',256));
  for(const x of st.info){ // 元の著作権・作者情報などは残す(ROM参照 irom/iver は無効なので捨てる)
    if(['ifil','isng','INAM','irom','iver','ISFT','ICMT'].includes(x.id))continue;put(x.id,pad2(x.data))}
  const old=keep('ICMT'),oc=old?cstr(old.data,0,old.data.length):'';
  put('ICMT',zs((oc?oc+' | ':'')+(o.comment||''),65536));
  put('ISFT',zs('BGM-notpc SF2 Extractor',256));
  let size=4;for(const[,d]of chunks)size+=8+d.length;
  return {chunks,size}}
const pad2=d=>{if(!(d.length&1))return d;const r=new Uint8Array(d.length+1);r.set(d);return r};
/* 実際のファイルサイズ(推定ではなく構造から正確に計算) */
function totalSize(st,pl,o){const inf=buildInfo(st,pl,o||{});
  // 'RIFF'(4)+size(4)+'sfbk'(4) + LIST(INFO) + LIST(sdta) + LIST(pdta)
  return 12+(8+inf.size)+(8+pl.sdtaBytes)+(8+pl.pdtaBytes)}

/* ---------- 4. 組み立て ---------- */
function build(st,pl,o){
  o=o||{};
  if(!pl.presetCount)throw new Error('音色が選択されていません');
  const inf=buildInfo(st,pl,o),total=totalSize(st,pl,o);
  if(total>U32MAX)throw new Error('書き出すSF2が4GBを超えるため、音色を減らしてください');
  const parts=[];
  // ---- 先頭: RIFF + INFO + sdta見出し + smpl見出し ----
  const hb=new Uint8Array(12+(8+inf.size)+12+8),hv=new DataView(hb.buffer);let q=0;
  const w4=s=>{for(let i=0;i<4;i++)hb[q+i]=s.charCodeAt(i);q+=4},wu32=v=>{hv.setUint32(q,v,true);q+=4};
  w4('RIFF');wu32(total-8);w4('sfbk');
  w4('LIST');wu32(inf.size);w4('INFO');for(const[id,d]of inf.chunks){w4(id);wu32(d.length);hb.set(d,q);q+=d.length}
  w4('LIST');wu32(pl.sdtaBytes);w4('sdta');w4('smpl');wu32(pl.smplBytes);
  parts.push(hb);
  // ---- smpl: サンプル本体(元Blobのスライスを連結。メモリには載せない) ----
  for(const L of pl.sampLay){const a=shStart(st,L.s);
    if(L.n>0)parts.push(st.blob.slice(st.smplOff+a*2,st.smplOff+(a+L.n)*2));
    parts.push(ZERO92)}
  // ---- sm24(24bit拡張の下位バイト): 元にある場合だけ ----
  if(pl.use24){const h2=new Uint8Array(8),v2=new DataView(h2.buffer);for(let i=0;i<4;i++)h2[i]='sm24'.charCodeAt(i);v2.setUint32(4,pl.sm24Bytes,true);parts.push(h2);
    const Z46=new Uint8Array(46);
    for(const L of pl.sampLay){const a=shStart(st,L.s),avail=Math.max(0,Math.min(L.n,st.sm24Len-a));
      if(avail>0)parts.push(st.blob.slice(st.sm24Off+a,st.sm24Off+a+avail));
      if(avail<L.n)parts.push(new Uint8Array(L.n-avail));
      parts.push(Z46)}
    if(pl.sm24Bytes&1)parts.push(new Uint8Array(1))}
  // ---- pdta ----
  const pd=new Uint8Array(8+pl.pdtaBytes),pv=new DataView(pd.buffer);let p=0;
  const pw4=s=>{for(let i=0;i<4;i++)pd[p+i]=s.charCodeAt(i);p+=4},pu32=v=>{pv.setUint32(p,v,true);p+=4},pu16=v=>{pv.setUint16(p,v,true);p+=2};
  pw4('LIST');pu32(pl.pdtaBytes);pw4('pdta');
  const sizeOf=Object.fromEntries(pl.pdtaChunks);
  const ch=id=>{pw4(id);pu32(sizeOf[id])};
  const rawName=(srcOff)=>{pd.set(st.pd.subarray(srcOff,srcOff+20),p);p+=20};
  const termName=n=>{for(let i=0;i<n.length;i++)pd[p+i]=n.charCodeAt(i);p+=20};
  // phdr
  ch('phdr');{let bag=0;for(const pr of pl.presets){const so=st.ch.phdr[0]+pr.p*38;rawName(so);
      pu16(phPreset(st,pr.p));pu16(phBank(st,pr.p));pu16(bag);pu32(R32(st,'phdr',pr.p,38,26));pu32(R32(st,'phdr',pr.p,38,30));pu32(R32(st,'phdr',pr.p,38,34));bag+=pr.zones.length}
    termName('EOP');pu16(0);pu16(0);pu16(bag);pu32(0);pu32(0);pu32(0)}
  // pbag
  ch('pbag');{let g=0,m=0;for(const pr of pl.presets)for(const z of pr.zones){pu16(g);pu16(m);g+=z.g1-z.g0;m+=z.m1-z.m0}pu16(g);pu16(m)}
  // pmod (10バイトを元のまま)
  ch('pmod');for(const pr of pl.presets)for(const z of pr.zones)for(let m=z.m0;m<z.m1;m++){const so=st.ch.pmod[0]+m*10;pd.set(st.pd.subarray(so,so+10),p);p+=10}
  p+=10; // 終端レコード(ゼロ)
  // pgen (instrument番号 41 だけ付け替え)
  ch('pgen');for(const pr of pl.presets)for(const z of pr.zones)for(let g=z.g0;g<z.g1;g++){const op=pgOp(st,g);pu16(op);pu16(op===41?pl.instMap.get(pgAmt(st,g)):pgAmt(st,g))}
  p+=4;
  // inst
  ch('inst');{let bag=0;for(const ip of pl.insts){rawName(st.ch.inst[0]+ip.i*22);pu16(bag);bag+=ip.zones.length}termName('EOI');pu16(bag)}
  // ibag
  ch('ibag');{let g=0,m=0;for(const ip of pl.insts)for(const z of ip.zones){pu16(g);pu16(m);g+=z.g1-z.g0;m+=z.m1-z.m0}pu16(g);pu16(m)}
  // imod
  ch('imod');for(const ip of pl.insts)for(const z of ip.zones)for(let m=z.m0;m<z.m1;m++){const so=st.ch.imod[0]+m*10;pd.set(st.pd.subarray(so,so+10),p);p+=10}
  p+=10;
  // igen (sampleID 53 だけ付け替え)
  ch('igen');for(const ip of pl.insts)for(const z of ip.zones)for(let g=z.g0;g<z.g1;g++){const op=igOp(st,g);pu16(op);pu16(op===53?pl.sampMap.get(igAmt(st,g)):igAmt(st,g))}
  p+=4;
  // shdr (サンプル位置・ループ位置・関連サンプル番号を再計算)
  ch('shdr');for(const L of pl.sampLay){const s=L.s,a=shStart(st,s),n=L.n,so=st.ch.shdr[0]+s*46;
    rawName(so);
    const rel=v=>Math.max(0,Math.min(n,v-a)); // サンプル先頭からの相対位置(範囲外は端に丸める)
    const sl=rel(shSL(st,s)),el=Math.max(sl,rel(shEL(st,s)));
    pu32(L.at);pu32(L.at+n);pu32(L.at+sl);pu32(L.at+el);
    pd.set(st.pd.subarray(so+36,so+42),p);p+=6; // sampleRate(4) + originalPitch(1) + pitchCorrection(1) はそのまま
    let t=shType(st,s),lk=shLink(st,s);const tt=t&0x7fff;
    if(tt===2||tt===4||tt===8){if(pl.sampMap.has(lk)&&lk!==s)lk=pl.sampMap.get(lk);else{lk=0;t=1}}else lk=0; // モノラルのlinkは使われない値なので0にする
    pu16(lk);pu16(t)}
  termName('EOS');p+=26;
  parts.push(pd);
  const blob=new Blob(parts,{type:'application/octet-stream'});
  if(blob.size!==total)throw new Error('内部エラー: 生成サイズが計算と一致しません ('+blob.size+' ≠ '+total+')');
  return {blob,size:total}}

/* ---------- 5. 補助 ---------- */
function safeName(n,fallback){n=String(n||'').replace(/\.(sf2)$/i,'').replace(/[\\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/^[\s.]+|[\s.]+$/g,'').slice(0,100);return n||fallback||'extracted'}
const api={readStructure,listPresets,plan,build,totalSize,safeName,
  names:{phName,inName,shName},
  _x:{shStart,shEnd,shSL,shEL,shLink,shType,phBag,pbGen,pbMod,ibGen,ibMod,inBag,pgOp,pgAmt,igOp,igAmt}};
root.SF2X=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
;

/* ================================================================
   ここから composer-sf2-extract-ui.js（統合前のファイル名）
   ================================================================ */

/* ================= SF2 音色抽出・書き出し(画面) =================
   コアは sf2-extract.js(SF2X)。ここは「SF2を選ぶ → 音色にチェック → 名前を付けて書き出す」画面だけ。
   既存の仕組みを再利用: LIB(SF2ライブラリ) / libAud(試聴) / dl(ダウンロード) / libAddFiles(再読み込み) / libLog(ログ)
   ・元のSF2は読み取り専用(Blob.slice)。ここでも書き換えない
   ・書き出しは File System Access API(対応ブラウザ)で、ディスクへ直接ストリーム書き込み(大きくてもメモリを使わない)。非対応ならダウンロード */
(function(){
if(typeof SF2X==='undefined'||typeof LIB==='undefined'||typeof EMBED_AUTO==='undefined')return;
if(EMBED_AUTO||PIANO_EMBED)return; // オートメーション窓・ピアノロール窓では使わない(本体だけ)
const X={open:false,fid:null,st:null,pres:[],sel:new Set(),q:'',limit:300,plan:null,busy:false,ac:null,pT:0,tok:0,nameEdited:false,lastFile:null,lastName:''};
const STC=new WeakMap(); // sf(解析済みSF2) → 生構造(pdta)のキャッシュ
let root=null;const g=id=>document.getElementById(id),esc=t=>fsEsc(t);
const MBs=n=>n<1048576?Math.max(1,Math.round(n/1024))+'KB':MB(n);
const pad3=n=>String(n).padStart(3,'0');

function build(){
  root=document.createElement('div');root.id='sfxo';root.hidden=true;
  root.innerHTML=`<div class="xdlg" role="dialog" aria-modal="true" aria-labelledby="sfxTtl">
 <h2 id="sfxTtl">♪ SF2 音色の抽出・書き出し</h2>
 <label>元のSF2(読み込み済みのもの)<select id="sfxSrc" data-dd-search="0" aria-label="元のSF2"></select></label>
 <div class="sfx-tools"><input id="sfxQ" placeholder="音色名・番号で絞り込み(例: piano / 000:024)" autocomplete="off" spellcheck="false">
  <button id="sfxAll" title="絞り込み結果をすべて選択">表示中を全選択</button><button id="sfxNone" title="絞り込み結果の選択を解除">表示中を解除</button><button id="sfxClr">すべて解除</button></div>
 <div id="sfxList" class="sfx-list" role="group" aria-label="音色一覧"></div>
 <div id="sfxCnt" class="sfx-note"></div>
 <label>出力ファイル名<span class="xr"><input id="sfxName" maxlength="100" autocomplete="off" spellcheck="false"><span class="xext">.sf2</span></span></label>
 <div id="sfxInfo" class="sfx-info" role="status" aria-live="polite"></div>
 <label class="sfx-chk"><input type="checkbox" id="sfxReload" checked>書き出した後、SF2ライブラリへ読み込む(元のSF2とは別の項目として追加されます)</label>
 <div class="xbar" id="sfxBar" hidden><i></i></div>
 <div id="sfxMsg" class="sfx-msg" role="status" aria-live="polite"></div>
 <div class="xb"><button id="sfxLoad" hidden>書き出したSF2をライブラリへ読み込む</button><button id="sfxCancel">キャンセル</button><button id="sfxGo" class="pri">SF2形式で書き出す</button></div></div>`;
  document.body.appendChild(root);
  g('sfxSrc').onchange=e=>selectSource(e.target.value);
  g('sfxQ').oninput=e=>{X.q=e.target.value;X.limit=300;renderList()};
  g('sfxAll').onclick=()=>{for(const p of filtered())X.sel.add(p.idx);renderList();planSoon()};
  g('sfxNone').onclick=()=>{for(const p of filtered())X.sel.delete(p.idx);renderList();planSoon()};
  g('sfxClr').onclick=()=>{X.sel.clear();renderList();planSoon()};
  g('sfxName').oninput=()=>{X.nameEdited=true;planSoon()};
  g('sfxGo').onclick=doExport;g('sfxCancel').onclick=()=>{if(X.busy){X.ac&&X.ac.abort();setMsg('書き出しを中止しています…')}else close()};
  g('sfxLoad').onclick=()=>reloadLast();
  const L=g('sfxList');
  L.addEventListener('change',e=>{const t=e.target;if(t.dataset.i===undefined)return;const i=+t.dataset.i;t.checked?X.sel.add(i):X.sel.delete(i);planSoon()});
  L.addEventListener('click',e=>{const t=e.target;
    if(t.dataset.more){X.limit+=300;renderList();return}
    if(t.dataset.aud!==undefined){e.preventDefault();const p=X.pres.find(x=>x.idx===+t.dataset.aud);if(p&&typeof libAud==='function')libAud(X.fid,p.bank,p.preset)}});
  addEventListener('keydown',e=>{if(!X.open||e.key!=='Escape')return;if(typeof DD!=='undefined'&&DD.openNow&&DD.openNow())return;
    e.stopImmediatePropagation();e.preventDefault();if(X.busy){X.ac&&X.ac.abort()}else close()},true);
}
const setMsg=(m,cls)=>{const el=g('sfxMsg');el.textContent=m||'';el.className='sfx-msg'+(cls?' '+cls:'')};
function loadedFiles(){return libSorted().filter(f=>f.sf&&f.sf.alive!==false)}
function open(fid){
  if(!root)build();
  const fl=loadedFiles();
  if(!fl.length){alert('音色を抽出するには、先にSF2ライブラリでSF2を読み込んでください。\n(未読み込みのSF2は「読み込む」を押すと使えます)');return}
  X.open=true;X.lastFile=null;g('sfxLoad').hidden=true;setMsg('');g('sfxBar').hidden=true;
  const sel=fid&&fl.find(f=>f.id===fid)?fid:(fl.find(f=>f.id===LIB.selFile)||fl[0]).id;
  g('sfxSrc').innerHTML=fl.map(f=>'<option value="'+f.id+'">'+esc((f.dn||f.name)+' ('+MBs(f.size)+')')+'</option>').join('');
  g('sfxSrc').value=sel;root.hidden=false;document.body.classList.add('sfx-open');selectSource(sel,true)}
function close(){if(!root)return;X.open=false;root.hidden=true;document.body.classList.remove('sfx-open');X.st=null;X.pres=[];X.sel.clear();X.plan=null;X.tok++}
async function getStruct(f){let p=STC.get(f.sf);if(!p){p=SF2X.readStructure(f.sf.blob);STC.set(f.sf,p);p.catch(()=>STC.delete(f.sf))}return p}
async function selectSource(fid,keepName){
  const f=LIB.files.get(fid);if(!f||!f.sf)return;const tok=++X.tok;
  X.fid=fid;X.st=null;X.pres=[];X.sel.clear();X.plan=null;X.q='';g('sfxQ').value='';X.limit=300;
  if(!keepName||!X.nameEdited){X.nameEdited=false;g('sfxName').value=SF2X.safeName((f.dn||f.name).replace(/\.(sf2|sf3)$/i,'')+'_extract')}
  g('sfxList').innerHTML='<div class="sfx-empty">音色一覧を読み込み中…</div>';g('sfxInfo').textContent='';setMsg('');updGo();
  try{const st=await getStruct(f);if(tok!==X.tok)return;X.st=st;
    X.pres=SF2X.listPresets(st).sort((a,b)=>a.bank-b.bank||a.preset-b.preset||a.idx-b.idx);
    for(const w of st.warnings||[])setMsg(w,'warn')}
  catch(e){if(tok!==X.tok)return;g('sfxList').innerHTML='<div class="sfx-empty">このSF2の音色一覧を読み取れませんでした: '+esc(e.message||e)+'</div>';return}
  renderList();planNow()}
function filtered(){const toks=X.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!toks.length)return X.pres;return X.pres.filter(p=>{const h=(pad3(p.bank)+':'+pad3(p.preset)+' '+p.name+' '+p.bank+':'+p.preset).toLowerCase();return toks.every(t=>h.includes(t))})}
function renderList(){
  const L=g('sfxList');if(!X.st){return}
  const fl=filtered(),shown=fl.slice(0,X.limit);
  L.innerHTML=shown.map(p=>'<label class="sfx-row"><input type="checkbox" data-i="'+p.idx+'"'+(X.sel.has(p.idx)?' checked':'')+'><span class="sfx-n"><b>'+esc(p.name||'(名前なし)')+'</b><small>'+pad3(p.bank)+':'+pad3(p.preset)+(p.bank===128?' · ドラム':'')+'</small></span><button type="button" data-aud="'+p.idx+'" title="試聴">▶</button></label>').join('')
    +(fl.length>shown.length?'<button type="button" class="sfx-more" data-more="1">さらに表示 (残り'+(fl.length-shown.length)+'件)</button>':'')
    +(!fl.length?'<div class="sfx-empty">該当する音色がありません。</div>':'');
  g('sfxCnt').textContent='全'+X.pres.length+'音色'+(X.q.trim()?' / 絞り込み '+fl.length+'件':'')+' / 選択中 '+X.sel.size+'件'}
const infoOpts=()=>{const f=LIB.files.get(X.fid),nm=SF2X.safeName(g('sfxName').value,'extracted');return{name:nm,comment:'Extracted by BGM-notpc from '+(f?(f.dn||f.name):'SF2')}};
function planSoon(){clearTimeout(X.pT);X.pT=setTimeout(planNow,90);g('sfxCnt').textContent=g('sfxCnt').textContent.replace(/選択中 \d+件/,'選択中 '+X.sel.size+'件')}
function planNow(){clearTimeout(X.pT);const info=g('sfxInfo');
  if(!X.st){info.textContent='';updGo();return}
  if(!X.sel.size){X.plan=null;info.innerHTML='選択した音色: <b>0</b> 音色 — 書き出す音色にチェックを入れてください';updGo();renderCnt();return}
  try{const pl=SF2X.plan(X.st,[...X.sel]);X.plan=pl;const f=LIB.files.get(X.fid),size=pl.presetCount?SF2X.totalSize(X.st,pl,infoOpts()):0,src=f?f.size:X.st.size;
    info.innerHTML='選択した音色: <b>'+pl.presetCount+'</b> 音色 ／ 収録Instrument <b>'+pl.instCount+'</b> ／ 収録サンプル <b>'+pl.sampleCount+'</b>(複数で共有 '+pl.sharedSamples+')'
      +'<br>推定ファイルサイズ: <b>'+MBs(size)+'</b>'+(src?'(元のSF2 '+MBs(src)+' の '+Math.max(0.01,size/src*100).toFixed(size/src>=.1?0:1)+'%)':'')
      +'<br><span class="sfx-sub">使わないInstrument・サンプルは収録しません。共有サンプルは1つだけ収録します。</span>'
      +(pl.warnings.length?'<br><span class="sfx-warn">⚠ '+pl.warnings.slice(0,4).map(esc).join('<br>⚠ ')+(pl.warnings.length>4?'<br>…ほか'+(pl.warnings.length-4)+'件':'')+'</span>':'')}
  catch(e){X.plan=null;info.innerHTML='<span class="sfx-warn">選択内容を解析できませんでした: '+esc(e.message||e)+'</span>'}
  updGo();renderCnt()}
function renderCnt(){const el=g('sfxCnt');if(el&&X.st)el.textContent=el.textContent.replace(/選択中 \d+件/,'選択中 '+X.sel.size+'件')}
function updGo(){const b=g('sfxGo');b.disabled=X.busy||!X.plan||!X.plan.presetCount||!SF2X.safeName(g('sfxName').value,'')}
function lock(on){X.busy=on;for(const id of['sfxSrc','sfxQ','sfxAll','sfxNone','sfxClr','sfxName','sfxReload','sfxLoad'])g(id).disabled=on;g('sfxList').classList.toggle('lock',on);g('sfxCancel').textContent=on?'書き出しを中止':'キャンセル';updGo()}
const bar=v=>{const b=g('sfxBar');b.hidden=v==null;if(v!=null)b.firstElementChild.style.width=Math.round(v*100)+'%'};

/* ---- 書き出し ---- */
async function doExport(){
  if(X.busy||!X.plan||!X.st)return;
  const f=LIB.files.get(X.fid);if(!f||!f.sf){setMsg('元のSF2が解放されています。もう一度読み込んでから実行してください','err');return}
  const o=infoOpts(),fname=o.name+'.sf2',pl=X.plan,st=X.st;
  // ※保存先ダイアログは、ボタンを押した直後(ユーザー操作の有効期間内)に出す
  let handle=null;
  if(typeof window.showSaveFilePicker==='function'){
    try{handle=await window.showSaveFilePicker({suggestedName:fname,types:[{description:'SoundFont 2',accept:{'application/octet-stream':['.sf2']}}]})}
    catch(e){if(e&&e.name==='AbortError'){setMsg('保存先の選択をキャンセルしました');return}handle=null}}
  X.ac=new AbortController();lock(true);setMsg('SF2を組み立てています…');bar(0);X.lastFile=null;g('sfxLoad').hidden=true;
  try{
    await new Promise(r=>setTimeout(r,0));
    const out=SF2X.build(st,pl,o);
    let file=null,saved='';
    if(handle){
      const w=await handle.createWritable();let n=0,t0=performance.now(),last=0;
      try{
        const counter=new TransformStream({transform(c,ctl){n+=c.byteLength;const now=performance.now();if(now-last>120){last=now;bar(n/out.size);setMsg('書き込み中… '+MBs(n)+' / '+MBs(out.size))}ctl.enqueue(c)}});
        await out.blob.stream().pipeThrough(counter).pipeTo(w,{signal:X.ac.signal})}
      catch(e){try{await w.abort()}catch(_){}throw e}
      file=await handle.getFile();saved=handle.name||fname}
    else{dl(fname,out.blob,'application/octet-stream');file=new File([out.blob],fname,{type:'application/octet-stream'});saved=fname}
    bar(1);
    // 書き出した内容の検査: サイズ + 再解析(構造が読めて、数が一致するか)
    if(file.size!==out.size)throw new Error('書き込まれたサイズが一致しません('+file.size+' ≠ '+out.size+')');
    const chk=await SF2X.readStructure(file);
    if(chk.n.phdr-1!==pl.presetCount||chk.n.inst-1!==pl.instCount||chk.n.shdr-1!==pl.sampleCount)throw new Error('書き出したSF2の再解析結果が一致しません');
    X.lastFile=file;X.lastName=saved;
    setMsg('書き出しました: '+saved+' — '+pl.presetCount+'音色 / '+pl.instCount+'Instrument / '+pl.sampleCount+'サンプル / '+MBs(out.size)+'(再解析で構造を確認済み)'+(handle?'':' ※ダウンロードフォルダに保存されます'),'ok');
    libLog('SF2を書き出しました: '+saved+' ('+pl.presetCount+'音色 / '+MBs(out.size)+')','ok');
    g('sfxLoad').hidden=false;
    if(g('sfxReload').checked){lock(false);await reloadLast(true)}
  }catch(e){
    if(e&&(e.name==='AbortError'||X.ac&&X.ac.signal.aborted)){setMsg('書き出しを中止しました(ファイルは作られていません)','warn')}
    else{console.warn('SF2 export',e);setMsg('書き出しに失敗しました: '+(e&&e.message||e),'err')}
    bar(null)}
  finally{X.ac=null;lock(false)}}
async function reloadLast(auto){
  const file=X.lastFile;if(!file)return;
  try{lock(true);setMsg((auto?'書き出し完了。':'')+'ライブラリへ読み込み中…');
    // 内容で同一性を判定(ライブラリ本体と同じ方式)。同じ内容がすでに読み込み済みなら追加しない
    const id=await sfFpBlob(file),had=LIB.files.get(id);
    if(had&&had.sf){setMsg('同じ内容のSF2「'+(had.dn||had.name)+'」がすでにライブラリに読み込まれているため、追加はしませんでした','warn');g('sfxLoad').hidden=true;return}
    await libAddFiles([file]);
    const ent=LIB.files.get(id);
    if(ent&&ent.sf){setMsg('書き出して「'+(ent.dn||ent.name)+'」をSF2ライブラリへ読み込みました('+ent.sf.presets.length+'プリセット)。ライブラリの音色一覧から試聴・設定できます','ok');g('sfxLoad').hidden=true}
    else setMsg('ライブラリへの読み込みに失敗しました。ライブラリのログを確認してください','err')}
  catch(e){setMsg('ライブラリへの読み込みに失敗しました: '+(e&&e.message||e),'err')}
  finally{lock(false)}}
window.SF2XUI={open,close,isOpen:()=>X.open};
const tb=g('sflExtract');if(tb)tb.onclick=()=>open(LIB.selFile);
})();
;

/* ================================================================
   ここから composer-piano-keys.js（統合前のファイル名）
   ================================================================ */
/* piano-keys.js — Piano Roll の左側に縦型ピアノ鍵盤を追加する (script.js / song-editor.js の後に読み込む)
   ・既存のグリッド定数(RH / HI / LO / RULER)と roll のスクロール位置をそのまま使うので、鍵盤と音符の行は常に一致する
   ・試聴は既存の sfPreview(選択中トラックの SF2 / シンセ)を使用
   ・再生中の音符は、本体の再生エンジンが親ウィンドウ側にあるため、親から届く transport(位置/再生中)と
     この窓自身の再生状態(playing / playBeat)から求める
   ・表示 / 非表示、鍵盤の幅、音名表示は Piano Roll のツールバーから変更でき、localStorage に保存する */
(function(){

if(typeof S==='undefined'||typeof EMBED_AUTO==='undefined'||EMBED_AUTO)return;
const rt=document.getElementById('rt'),rc=document.getElementById('rc'),rollEl=document.getElementById('roll');
if(!rt||!rc||!rollEl)return;

/* ---------- 設定 ---------- */
const KEY='daw-pk-cfg',W_MIN=40,W_MAX=160,W_STEP=12;
let cfg={show:true,w:76,labels:'all'};
try{const o=JSON.parse(localStorage.getItem(KEY)||'null');if(o&&typeof o==='object'){
  if(typeof o.show==='boolean')cfg.show=o.show;
  if(+o.w>=W_MIN&&+o.w<=W_MAX)cfg.w=Math.round(+o.w);
  if(['all','c','off'].includes(o.labels))cfg.labels=o.labels}}catch(_){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg))}catch(_){}};

/* ---------- 鍵盤キャンバス ---------- */
const pk=document.createElement('canvas');
pk.id='pk';pk.setAttribute('role','group');pk.setAttribute('aria-label','ピアノ鍵盤(クリック/タッチで試聴)');
rt.insertBefore(pk,rollEl);
const g=pk.getContext('2d');
const ACT_W='#0bd556',ACT_B='#0a9b43'; // 鍵盤の色は composer.html の --pk-*(テーマに追従)

const pressed=new Map();   // pointerId -> pitch(押している間)
const lit=new Map();       // pitch -> 消灯する時刻(試聴で一瞬光らせる)
let tr={playing:false,beat:0}; // 親ウィンドウの再生状態
let raf=0;

function activePitches(){
  const A=new Set();
  for(const p of pressed.values())A.add(p);
  const now=performance.now();
  for(const[p,t]of lit){if(t>now)A.add(p);else lit.delete(p)}
  let beat=null;
  if(typeof playing!=='undefined'&&playing)beat=playBeat;else if(tr.playing)beat=tr.beat;
  if(beat!=null&&S&&S.tracks){
    const t=S.tracks[sel];
    if(t){try{for(const e of songNotes()){if(e.t===t&&beat>=e.s-1e-6&&beat<e.s+e.d-1e-6)A.add(e.p)}}catch(_){}}}
  return A;
}

function drawKeys(){
  if(!rc.classList.contains('pk-on'))return;
  const dpr=devicePixelRatio||1,w=cfg.w,h=Math.max(1,rollEl.clientHeight);
  const cw=Math.round(w*dpr),ch=Math.round(h*dpr);
  if(pk.width!==cw||pk.height!==ch){pk.width=cw;pk.height=ch}
  pk.style.width=w+'px';pk.style.height=h+'px';
  g.setTransform(dpr,0,0,dpr,0,0);
  const sy=rollEl.scrollTop,A=activePitches(),bw=Math.round(w*.62);
  const WHITE=css('--pk-white'),WHITE_LINE=css('--pk-line'),BLACK=css('--pk-blk'),LBL=css('--pk-lbl'),SUB=css('--pk-sub');
  g.fillStyle=css('--panel');g.fillRect(0,0,w,h);
  g.save();g.beginPath();g.rect(0,RULER,w,h-RULER);g.clip();
  g.textBaseline='alphabetic';
  const showTxt=RH>=9&&cfg.labels!=='off';
  g.font='bold '+Math.max(8,Math.min(11,RH-4))+'px system-ui,sans-serif';
  for(let p=LO;p<HI;p++){
    const y=RULER+(HI-1-p)*RH-sy;
    if(y>h||y+RH<RULER)continue;
    const black=isBlack(p),act=A.has(p);
    // 白鍵(黒鍵の行も、背面に白鍵が通っている)
    // 黒鍵の行も、背面には白鍵色を敷く(黒鍵は左側に重ねる)
    g.fillStyle=(!black&&act)?ACT_W:WHITE;g.fillRect(0,y,w,RH);
    if(black){
      g.fillStyle=act?ACT_B:BLACK;g.fillRect(0,y+.5,bw,RH-1);
      // 黒鍵の右側に、上下の白鍵の境目を引く
      g.fillStyle=WHITE_LINE;g.fillRect(bw,Math.round(y+RH/2),w-bw,1);
    }else{
      // E-F / B-C は黒鍵がないので、行の境目に線
      const pc=p%12;if(pc===0||pc===5){g.fillStyle=WHITE_LINE;g.fillRect(0,Math.round(y+RH)-1,w,1)}
    }
    const tk=S.tracks[sel];
    if(showTxt&&tk&&!tk.sf&&isDrum(tk.wave)){g.fillStyle=black&&!act?'#fff':LBL;g.textAlign='left';g.fillText(DRUM_JA[drumOf(p)],4,y+RH-4)}
    else if(showTxt&&!black){
      const pc=p%12;
      if(pc===0){g.fillStyle=LBL;g.textAlign='right';g.fillText('C'+(p/12-1),w-4,y+RH-4)}
      else if(cfg.labels==='all'){g.fillStyle=SUB;g.textAlign='right';g.fillText(NN[pc],w-4,y+RH-4)}
    }
  }
  g.restore();
  // 左上(ルーラー部分)
  g.fillStyle=css('--panel')||'#3b424a';g.fillRect(0,0,w,RULER);
  g.strokeStyle=css('--line')||'#14171a';g.beginPath();g.moveTo(0,RULER-.5);g.lineTo(w,RULER-.5);g.moveTo(w-.5,0);g.lineTo(w-.5,h);g.stroke();
  g.fillStyle=css('--mut')||'#8e99ab';g.font='10px system-ui,sans-serif';g.textAlign='left';g.fillText('KEYS',5,RULER-8);
  // 再生・試聴の光りが消える時刻に再描画
  if(lit.size&&!raf){let nx=Infinity;for(const t of lit.values())nx=Math.min(nx,t);if(isFinite(nx))setTimeout(()=>drawKeys(),Math.max(16,nx-performance.now()+16))}
}
const redrawSoon=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;drawKeys()})};

/* ---------- 表示の切り替え(VIEW が 'roll' のときだけ) ---------- */
function applyVisibility(){
  const on=VIEW==='roll'&&cfg.show;
  if(rc.classList.contains('pk-on')!==on)rc.classList.toggle('pk-on',on);
  rc.style.setProperty('--pk-w',cfg.w+'px'); // 下のベロシティ/音声レーンを鍵盤幅だけ右へ寄せるための値
}

/* ---------- draw() に連動(スクロール・縦ズーム・トラック切替・再生で毎回更新) ---------- */
const _draw=draw;
draw=function(){const r=_draw.apply(this,arguments);try{applyVisibility();drawKeys()}catch(e){console.warn('piano keys',e)}return r};
if(window.ResizeObserver)new ResizeObserver(()=>redrawSoon()).observe(rollEl);
addEventListener('resize',redrawSoon);
rollEl.addEventListener('scroll',redrawSoon,{passive:true});

/* ---------- クリック / タッチで試聴 ---------- */
function pitchAt(e){
  const r=pk.getBoundingClientRect(),y=e.clientY-r.top;
  if(y<RULER)return -1;
  const p=HI-1-Math.floor((y-RULER+rollEl.scrollTop)/RH);
  return p>=LO&&p<HI?p:-1;
}
function press(p){
  const t=S.tracks[sel];if(!t)return;
  try{sfPreview(t,p,100,.6)}catch(e){console.warn('preview',e)}
  lit.set(p,performance.now()+450);drawKeys();
}
pk.addEventListener('pointerdown',e=>{
  if(e.button>0)return;const p=pitchAt(e);if(p<0)return;
  e.preventDefault();try{pk.setPointerCapture(e.pointerId)}catch(_){}
  pressed.set(e.pointerId,p);press(p);
});
pk.addEventListener('pointermove',e=>{
  if(!pressed.has(e.pointerId))return;const p=pitchAt(e);
  if(p>=0&&p!==pressed.get(e.pointerId)){pressed.set(e.pointerId,p);press(p)}
});
const rel=e=>{if(pressed.delete(e.pointerId))drawKeys()};
pk.addEventListener('pointerup',rel);pk.addEventListener('pointercancel',rel);pk.addEventListener('lostpointercapture',rel);
pk.addEventListener('contextmenu',e=>e.preventDefault());
pk.addEventListener('wheel',e=>{if(e.ctrlKey||e.metaKey)return;e.preventDefault();rollEl.scrollTop+=e.deltaY},{passive:false});

/* ---------- 親ウィンドウの再生状態(位置・再生中) ---------- */
if(typeof PIANO_EMBED!=='undefined'&&PIANO_EMBED){
  const OPEN=location.protocol==='file:'||location.origin==='null';
  addEventListener('message',e=>{
    if(e.source!==window.parent)return;
    if(!OPEN&&e.origin!==location.origin)return;
    const m=e.data;
    if(!m||typeof m!=='object'||m.ns!=='bgm-piano'||m.v!==1||m.type!=='transport')return;
    if(typeof m.beat!=='number'||!isFinite(m.beat))return;
    tr={playing:!!m.playing,beat:Math.max(0,Math.min(1e6,m.beat))};redrawSoon();
  });
}

/* ---------- Piano Roll ツールバーに操作を追加 ---------- */
const bar=document.getElementById('pianoTools');
if(bar){
  const box=document.createElement('span');box.className='pk-ctl';
  box.innerHTML='<span class="sep"></span>'+
   '<button type="button" id="pkToggle" class="ib lbl" aria-pressed="true" data-tip="ピアノ鍵盤の表示 / 非表示" aria-label="ピアノ鍵盤の表示 / 非表示"><span class="lb">鍵盤</span></button>'+
   '<button type="button" id="vlToggle" class="ib lbl" aria-pressed="true" data-tip="ベロシティレーンの表示 / 非表示" aria-label="ベロシティレーンの表示 / 非表示"><span class="lb">ベロシティ</span></button>'+
   '<span class="sl pk-opt">鍵盤幅</span><button type="button" id="pkWm" class="ib sq pk-opt" data-tip="鍵盤を細く" aria-label="鍵盤を細く"><svg class="ic" aria-hidden="true"><use href="#i-minus"/></svg></button>'+
   '<b id="pkWl" class="zv pk-opt"></b><button type="button" id="pkWp" class="ib sq pk-opt" data-tip="鍵盤を太く" aria-label="鍵盤を太く"><svg class="ic" aria-hidden="true"><use href="#i-plus"/></svg></button>'+
   '<select id="pkLb" class="pk-opt" aria-label="鍵盤の音名表示" data-tip="鍵盤の音名表示" data-dd-search="0"><option value="all">音名: すべて</option><option value="c">音名: Cのみ</option><option value="off">音名: なし</option></select>';
  const plen=document.getElementById('plen'),grp=plen&&plen.closest('.ptg'),anchor=grp||(plen&&plen.previousElementSibling); // 「パターン長」グループの手前に置く
  if(anchor&&anchor.parentNode===bar)bar.insertBefore(box,anchor);else bar.appendChild(box);
  const $$=id=>document.getElementById(id);
  const sync=()=>{
    $$('pkToggle').classList.toggle('on',cfg.show);$$('pkToggle').setAttribute('aria-pressed',String(cfg.show));
    {const on=typeof pnState!=='undefined'?!!pnState.vl:true;$$('vlToggle').classList.toggle('on',on);$$('vlToggle').setAttribute('aria-pressed',String(on))}
    $$('pkWl').textContent=cfg.w+'px';$$('pkLb').value=cfg.labels;
    box.querySelectorAll('.pk-opt').forEach(el=>{el.style.display=cfg.show?'':'none'});
    $$('pkWm').disabled=cfg.w<=W_MIN;$$('pkWp').disabled=cfg.w>=W_MAX;
    applyVisibility();drawKeys();
  };
  $$('vlToggle').onclick=()=>{if(typeof pnState==='undefined')return;pnState.vl=!pnState.vl;pnPrev=null;applyPanels();sync()};
  $$('pkToggle').onclick=()=>{cfg.show=!cfg.show;save();sync();draw()};
  $$('pkWm').onclick=()=>{cfg.w=Math.max(W_MIN,cfg.w-W_STEP);save();sync();draw()};
  $$('pkWp').onclick=()=>{cfg.w=Math.min(W_MAX,cfg.w+W_STEP);save();sync();draw()};
  $$('pkLb').onchange=e=>{cfg.labels=e.target.value;save();sync()};
  sync();
}
applyVisibility();
window.PianoKeys={get cfg(){return Object.assign({},cfg)},redraw:drawKeys,press};
})();
;
;

/* ================================================================
   ここから composer-lmms-ui.js（統合前のファイル名）
   ================================================================ */
/* LMMS-inspired desktop/window layer. Existing DAW engine and editor controls remain intact. */
(()=>{
  const __params=new URLSearchParams(location.search);
  if(__params.get('pianoEmbed')==='1'){document.documentElement.dataset.lmms='1';document.body.classList.add('piano-embed');return;}
  if(__params.get('autoEmbed')==='1'){document.documentElement.dataset.lmms='1';document.body.classList.add('automation-embed');return;}
  const $=s=>document.querySelector(s);
  const main=$('main'), browser=$('aside'), editor=$('#rc'), header=$('header');
  if(!main||!browser||!editor||!header)return;
  document.documentElement.dataset.lmms='1';
  window.__BGMAutoWindowed=true; // オートメーションは専用iframeで編集(親の表示は切り替えない)

  const menu=document.createElement('nav');
  menu.id='lmmsMenu';
  menu.innerHTML=`<div class="lmms-brand"><span class="lmms-logo">♫</span><span>BGM-notpc</span><small>STUDIO</small></div>
    <div class="lmms-menus"><button data-menu="project">ファイル</button><button data-menu="edit">編集</button><button data-menu="view">表示</button><button data-menu="tools">ツール</button><button data-menu="help">ヘルプ</button></div>
    <div class="lmms-menuright"><span class="lmms-led"></span><span>PROJECT</span><b id="lmmsProjectLabel">BGM</b></div>`;
  // EditorS内では親の紫バーにメニューが出るので、ここには表示しない(ドロップダウンの操作には使う)
  if(window.parent===window)document.body.insertBefore(menu,header);
  const dropdown=document.createElement('div');dropdown.id='lmmsDropdown';dropdown.hidden=true;document.body.appendChild(dropdown);
  const menus={
    project:[['新規プロジェクト','lmms-new'],['プロジェクトを開く…','lmms-open'],['最近使ったプロジェクトを開く','lmms-open-recent'],['プロジェクトを保存','lmms-save'],['名前を付けて保存…','lmms-saveas'],['ジャケット…','jkBtn'],['区切り','separator'],['音声を書き出す…','lmms-export-audio'],['MIDIを書き出す','mexp'],['MIDIを読み込む…','mimp']],
    edit:[['元に戻す','undo'],['やり直す','redo'],['全選択','sall'],['選択項目を削除','del']],
    view:[['Song Editor を開く','lmms-song-window'],['Piano Roll を開く','lmms-roll-window'],['選択トラックの音源設定','lmms-inst-window'],['Browser を表示 / 非表示','lmms-browser'],['Mixer を表示 / 非表示','lmms-mixer'],['編集ツールバー','lmms-toolbar'],['ベロシティレーン','lmms-velocity']],
    tools:[['SoundFont ライブラリ','sflB'],['自作エフェクト','fxs'],['MIDI 読み込み','mimp'],['MIDI 書き出し','mexp']],
    help:[['BGM-notpcについて','lmms-about']]
  };
  function runAction(id){
    if(id==='lmms-song-window'){openEditorView('song');return}
    if(id==='lmms-roll-window'){openEditorView('roll');return}
    if(id==='lmms-new'){document.getElementById('reset')?.click();return}
    if(id==='lmms-open'){window.BGMProjectIO?.open();return}
    if(id==='lmms-save'){window.BGMProjectIO?.save();return}
    if(id==='lmms-saveas'){window.BGMProjectIO?.saveAs();return}
    if(id==='lmms-open-recent'){window.BGMProjectIO?.openRecent();return}
    if(id==='lmms-export-audio'){window.BGMProjectIO?.exportAudio();return}
    if(id==='lmms-inst-window'){try{const tr=S.tracks[sel];if(tr&&window.BGMInst)window.BGMInst.open(tr.id)}catch(_){}return}
    if(id==='lmms-browser'){browser.classList.remove('hid');browser.classList.toggle('lmms-hidden');syncWindowButtons();return}
    if(id==='lmms-mixer'){const el=$('#mx');if(el)el.classList.toggle('hid');return}
    if(id==='lmms-toolbar'){document.querySelectorAll('.bar2').forEach(e=>e.classList.toggle('hid'));return}
    if(id==='lmms-velocity'){const el=$('#vlw');if(el)el.classList.toggle('hid');return}
    if(id==='lmms-about'){alert('BGM-notpc Studio\nブラウザで動く音楽制作ツール');return}
    if(id==='fxs'){window.BGMNotpcLMMSUI?.restoreEffects();return}
    if(id==='sflB'){window.BGMNotpcLMMSUI?.restoreSF2Library();return}
    const el=document.getElementById(id);if(el)el.click();
  }
  menu.querySelectorAll('[data-menu]').forEach(btn=>btn.addEventListener('click',()=>{
    const key=btn.dataset.menu,items=menus[key]||[];
    if(!dropdown.hidden&&dropdown.dataset.open===key){dropdown.hidden=true;return}
    dropdown.innerHTML='';dropdown.dataset.open=key;
    items.forEach(([label,id])=>{if(id==='separator'){const hr=document.createElement('div');hr.className='lmms-menu-separator';dropdown.appendChild(hr);return}const b=document.createElement('button');b.textContent=label;b.addEventListener('click',()=>{dropdown.hidden=true;runAction(id)});dropdown.appendChild(b)});
    const r=btn.getBoundingClientRect();dropdown.style.left=Math.max(8,Math.min(r.left,innerWidth-220))+'px';dropdown.style.top=(r.bottom+3)+'px';dropdown.hidden=false;
  }));
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!dropdown.contains(e.target))dropdown.hidden=true});

  /* EditorSに組み込んだとき: メニューと作品名は親ページの紫バーに出し、このページのメニューバーは消す(ドロップダウンはここで開く) */
  if(window.parent!==window){
    const tell=(type,extra)=>window.parent.postMessage(Object.assign({ns:'editors-composer',v:1,type},extra||{}),'*');
    const sendName=()=>tell('project-name',{name:($('#projectName')?.value||'BGM').slice(0,28)});
    addEventListener('message',e=>{
      if(e.source!==window.parent)return;
      const m=e.data;if(!m||m.ns!=='editors-composer'||m.v!==1)return;
      if(m.type==='chrome'){
        if(menu.isConnected){menu.remove();dispatchEvent(new Event('resize'))}
        tell('chrome-ready');sendName();
      }else if(m.type==='menu-close')dropdown.hidden=true;
      else if(m.type==='menu'){
        const btn=menu.querySelector('[data-menu="'+CSS.escape(String(m.key))+'"]');if(!btn)return;
        btn.click();
        dropdown.style.left=Math.max(8,Math.min(+m.x||0,innerWidth-220))+'px';dropdown.style.top='3px';
      }
    });
    $('#projectName')?.addEventListener('input',sendName);
    const title=document.querySelector('title');if(title)new MutationObserver(sendName).observe(title,{childList:true});
  }

  function makeWindow(el,{id,title,subtitle,initial,closeAction}={}){
    el.classList.add('lmms-window');el.dataset.window=id;
    const bar=document.createElement('div');bar.className='lmms-titlebar';
    bar.innerHTML=`<span class="lmms-window-icon">${id==='browser'?'▤':'♫'}</span><strong>${title}</strong><small>${subtitle||''}</small><span class="lmms-window-spacer"></span><button class="lmms-winbtn lmms-min" title="最小化" aria-label="最小化">−</button><button class="lmms-winbtn lmms-max" title="最大化 / 元に戻す" aria-label="最大化 / 元に戻す">□</button><button class="lmms-winbtn lmms-close" title="閉じる" aria-label="閉じる">×</button>`;
    el.insertBefore(bar,el.firstChild);
    if(initial){el.style.left=initial.left;el.style.top=initial.top;el.style.width=initial.width;el.style.height=initial.height}
    let z=20,restore=null;
    const front=()=>{document.querySelectorAll('.lmms-window').forEach(w=>w.classList.remove('lmms-active'));el.classList.add('lmms-active');el.style.zIndex=String(++window.__lmmsZ||((window.__lmmsZ=30),30))};
    el.addEventListener('pointerdown',front);
    bar.addEventListener('pointerdown',e=>{
      if(e.target.closest('button'))return;
      if(el.classList.contains('lmms-maximized'))return;
      front();const sx=e.clientX,sy=e.clientY,rect=el.getBoundingClientRect();
      const parent=main.getBoundingClientRect();const ox=rect.left-parent.left,oy=rect.top-parent.top;
      bar.setPointerCapture(e.pointerId);bar.classList.add('dragging');
      const move=ev=>{el.style.left=Math.max(-el.offsetWidth+90,Math.min(parent.width-90,ox+ev.clientX-sx))+'px';el.style.top=Math.max(0,Math.min(parent.height-36,oy+ev.clientY-sy))+'px'};
      const end=()=>{bar.classList.remove('dragging');bar.removeEventListener('pointermove',move);bar.removeEventListener('pointerup',end);bar.removeEventListener('pointercancel',end)};
      bar.addEventListener('pointermove',move);bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);e.preventDefault();
    });
    bar.querySelector('.lmms-min').onclick=()=>{el.classList.add('lmms-minimized');el.dataset.minimized='1';syncWindowButtons()};
    bar.querySelector('.lmms-max').onclick=()=>{
      if(el.classList.contains('lmms-maximized')){el.classList.remove('lmms-maximized');if(restore){el.style.left=restore.left;el.style.top=restore.top;el.style.width=restore.width;el.style.height=restore.height}}
      else{restore={left:el.style.left,top:el.style.top,width:el.style.width,height:el.style.height};el.classList.add('lmms-maximized');el.classList.remove('lmms-minimized')}
    };
    bar.querySelector('.lmms-close').onclick=()=>{if(closeAction)closeAction();else el.classList.add('lmms-hidden');syncWindowButtons()};
    return {el,bar,restore:()=>{el.classList.remove('lmms-hidden','lmms-minimized','hid');front();syncWindowButtons()}};
  }
  const browserWin=makeWindow(browser,{id:'browser',title:'Browser',subtitle:'MY SAMPLES / TRACKS',initial:{left:'8px',top:'8px',width:'246px',height:'calc(100% - 46px)'},closeAction:()=>browser.classList.add('lmms-hidden')});


  // Browser redesign: retain the original track/audio containers and their handlers.
  // Only add presentation controls around them; never replace the engine-owned DOM.
  const browserTitle=browser.querySelector('.lmms-titlebar');
  const browserActions=browser.querySelector('.aact');
  const trackList=browser.querySelector('#tl');
  const audioList=browser.querySelector('#atl');
  if(browserTitle&&browserActions&&trackList&&audioList){
    const browserTools=document.createElement('div');
    browserTools.className='lmms-browser-tools';
    browserTools.innerHTML=`
      <div class="lmms-browser-search"><span aria-hidden="true">⌕</span><input id="lmmsBrowserSearch" type="search" placeholder="Search tracks and audio…" aria-label="トラックと音声を検索"><button type="button" id="lmmsBrowserClear" title="検索をクリア">×</button></div>
      <div class="lmms-browser-tabs" role="tablist" aria-label="Browser category">
        <button type="button" class="active" data-browser-tab="all" role="tab" aria-selected="true">All</button>
        <button type="button" data-browser-tab="tracks" role="tab" aria-selected="false">Tracks</button>
        <button type="button" data-browser-tab="inst" role="tab" aria-selected="false">Inst</button>
        <button type="button" data-browser-tab="audio" role="tab" aria-selected="false">Audio</button>
      </div>`;
    browserActions.insertAdjacentElement('afterend',browserTools);
    const trackCaption=document.createElement('div');
    trackCaption.className='lmms-browser-section-title';
    trackCaption.innerHTML='<span class="lmms-browser-section-icon">♫</span><span>INSTRUMENT TRACKS</span><span class="lmms-browser-count" id="lmmsTrackCount">0</span>';
    trackList.insertAdjacentElement('beforebegin',trackCaption);
    const instList=browser.querySelector('#ibr');
    const instCaption=document.createElement('div');
    instCaption.className='lmms-browser-section-title lmms-inst-section-title';
    instCaption.innerHTML='<span class="lmms-browser-section-icon">♪</span><span>INSTRUMENTS</span>';
    if(instList)instList.insertAdjacentElement('beforebegin',instCaption);
    const audioCaption=document.createElement('div');
    audioCaption.className='lmms-browser-section-title lmms-audio-section-title';
    audioCaption.innerHTML='<span class="lmms-browser-section-icon">▧</span><span>AUDIO CLIPS</span><span class="lmms-browser-count" id="lmmsAudioCount">0</span>';
    audioList.insertAdjacentElement('beforebegin',audioCaption);
    let browserTab='all';
    const search=browserTools.querySelector('#lmmsBrowserSearch');
    const clear=browserTools.querySelector('#lmmsBrowserClear');
    function refreshBrowser(){
      const q=(search.value||'').trim().toLocaleLowerCase();
      const rows=(root)=>[...root.querySelectorAll('.trk')];
      const tracks=rows(trackList),audio=rows(audioList);
      tracks.forEach(row=>row.hidden=!!q&&!row.textContent.toLocaleLowerCase().includes(q));
      audio.forEach(row=>row.hidden=!!q&&!row.textContent.toLocaleLowerCase().includes(q));
      trackCaption.hidden=browserTab==='audio'||browserTab==='inst';
      trackList.hidden=browserTab==='audio'||browserTab==='inst';
      audioCaption.hidden=browserTab==='tracks'||browserTab==='inst';
      audioList.hidden=browserTab==='tracks'||browserTab==='inst';
      instCaption.hidden=browserTab==='audio'||browserTab==='tracks';
      if(instList){instList.hidden=browserTab==='audio'||browserTab==='tracks';instList.style.maxHeight=browserTab==='inst'?'none':'';instList.style.flex=browserTab==='inst'?'1 1 auto':''}
      if(browserTab==='tracks')trackList.style.flex='1 1 auto';
      else if(browserTab==='audio')audioList.style.flex='1 1 auto';
      else {trackList.style.flex='1 1 auto';audioList.style.flex='0 1 auto'}
      const tc=browser.querySelector('#lmmsTrackCount'),ac=browser.querySelector('#lmmsAudioCount');
      if(tc)tc.textContent=String(tracks.filter(x=>!x.hidden).length);
      if(ac)ac.textContent=String(audio.filter(x=>!x.hidden).length);
    }
    search.addEventListener('input',refreshBrowser);
    clear.addEventListener('click',()=>{search.value='';search.focus();refreshBrowser();search.dispatchEvent(new Event('input'))});
    browserTools.querySelectorAll('[data-browser-tab]').forEach(btn=>btn.addEventListener('click',()=>{
      browserTab=btn.dataset.browserTab;
      browserTools.querySelectorAll('[data-browser-tab]').forEach(b=>{const on=b===btn;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
      refreshBrowser();
    }));
    // The original engine rebuilds rows after add/delete/rename. Observe only for counts/filtering.
    const browserObserver=new MutationObserver(refreshBrowser);
    browserObserver.observe(trackList,{childList:true,subtree:true});
    browserObserver.observe(audioList,{childList:true,subtree:true});
    refreshBrowser();
  }

  // Two real editor instances: the original editor engine stays live in Song Editor,
  // while a second full app instance runs the original Piano Roll input handlers in an iframe.
  const songWinEl=document.createElement('section');songWinEl.id='lmms-song-window';songWinEl.className='lmms-editor-host';main.appendChild(songWinEl);
  const rollWinEl=document.createElement('section');rollWinEl.id='lmms-roll-window';rollWinEl.className='lmms-editor-host';main.appendChild(rollWinEl);
  songWinEl.appendChild(editor);
  // 横スクロールバー(#hs)はソングエディターのウィンドウ内(下端)へ移す。ドラッグ/追従のロジックは script.js のまま共通
  {const hsEl=document.getElementById('hs');if(hsEl)editor.appendChild(hsEl);try{if(window.ResizeObserver&&hsEl)new ResizeObserver(()=>window.dispatchEvent(new Event('resize'))).observe(songWinEl)}catch(_){}}
  const rollFrame=document.createElement('iframe');rollFrame.id='lmms-piano-frame';rollFrame.title='Piano Roll editor';const rollUrl=new URL(location.href);rollUrl.searchParams.set('pianoEmbed','1');rollFrame.src=rollUrl.href;
  rollWinEl.appendChild(rollFrame);
  const autoWinEl=document.createElement('section');autoWinEl.id='lmms-auto-window';autoWinEl.className='lmms-editor-host';main.appendChild(autoWinEl);
  const autoFrame=document.createElement('iframe');autoFrame.id='lmms-auto-frame';autoFrame.title='Automation editor';const autoUrl=new URL(location.href);autoUrl.searchParams.set('autoEmbed','1');autoFrame.src=autoUrl.href;autoWinEl.appendChild(autoFrame);
  const songWin=makeWindow(songWinEl,{id:'song-editor',title:'Song Editor',subtitle:'ARRANGEMENT',initial:{left:'264px',top:'8px',width:'min(900px, calc(100% - 280px))',height:'calc(100% - 46px)'},closeAction:()=>songWinEl.classList.add('lmms-hidden')});
  const songBar=$('#sgbar'),autoBar=$('#abar');if(songBar){const openAutoBtn=document.createElement('button');openAutoBtn.id='sgOpenAutomation';openAutoBtn.textContent='オートメーションを開く ↗';openAutoBtn.title='オートメーションを独立ウィンドウで開く';openAutoBtn.addEventListener('click',()=>openAutomationWindow());songBar.appendChild(openAutoBtn);songWinEl.insertBefore(songBar,editor)}
  const rollWin=makeWindow(rollWinEl,{id:'piano-roll',title:'Piano Roll',subtitle:'NOTE EDITOR',initial:{left:'310px',top:'42px',width:'min(1000px, calc(100% - 330px))',height:'min(760px, calc(100% - 80px))'},closeAction:()=>rollWinEl.classList.add('lmms-hidden')});
  const autoWin=makeWindow(autoWinEl,{id:'automation-editor',title:'Automation Editor',subtitle:'CONTROL CURVES',initial:{left:'340px',top:'70px',width:'min(1050px, calc(100% - 360px))',height:'min(700px, calc(100% - 110px))'},closeAction:()=>autoWinEl.classList.add('lmms-hidden')});
  // Keep the existing SF2 library and custom-effect DOM/handlers intact; only host them in movable windows.
  const sf2WinEl=$('#sfl'),fxWinEl=$('#fxs');
  if(sf2WinEl)main.appendChild(sf2WinEl);
  if(fxWinEl)main.appendChild(fxWinEl);
  const sf2Win=sf2WinEl?makeWindow(sf2WinEl,{id:'sf2-library',title:'SF2 Library',subtitle:'SOUNDFONTS',initial:{left:innerWidth<=760?'8px':'180px',top:innerWidth<=760?'8px':'70px',width:'min(980px, calc(100% - 200px))',height:'min(720px, calc(100% - 100px))'},closeAction:()=>{sf2WinEl.hidden=true;document.body.classList.remove('fxopen');syncWindowButtons()}}):null;
  const fxWin=fxWinEl?makeWindow(fxWinEl,{id:'custom-effects',title:'Custom Effects',subtitle:'NODE WORKSPACE',initial:{left:innerWidth<=760?'8px':'220px',top:innerWidth<=760?'8px':'44px',width:'min(1100px, calc(100% - 240px))',height:'min(780px, calc(100% - 80px))'},closeAction:()=>{window.BGMNotpcCloseEffects?.();fxWinEl.hidden=true;document.body.classList.remove('fxopen');syncWindowButtons()}}):null;
  /* ---- オートメーション専用ウィンドウ ⇄ 親画面のメッセージ連携(送信側・受信側とも検証) ---- */
  const AUTO_NS='bgm-auto',AUTO_OPEN=location.protocol==='file:'||location.origin==='null',AUTO_TARGET=AUTO_OPEN?'*':location.origin;
  let autoReady=false,lastTransport='';
  const postAuto=(type,extra)=>{try{autoFrame.contentWindow&&autoFrame.contentWindow.postMessage(Object.assign({ns:AUTO_NS,v:1,type},extra||{}),AUTO_TARGET)}catch(_){}};
  const pushAutoSelection=()=>{const s=window.__BGMGetAutoSelection?.();postAuto('select',s?{qid:s.qid,aid:s.aid}:{qid:null,aid:null})};
  window.__BGMOnAutoSelection=()=>pushAutoSelection();
  window.__BGMOnProjectPost=(data,seq,sender)=>{if(autoReady)postAuto('project',{data,seq,sender})};
  const AUTO_CMDS=new Set(['undo','redo','toggle-play','stop','rewind']);
  addEventListener('message',e=>{
    if(e.source!==autoFrame.contentWindow)return;
    if(!AUTO_OPEN&&e.origin!==location.origin)return;
    const m=e.data,api=window.__BGMAutoApi;
    if(!m||typeof m!=='object'||m.ns!==AUTO_NS||m.v!==1||typeof m.type!=='string'||!api)return;
    switch(m.type){
      case 'ready':autoReady=true;lastTransport='';api.flush();pushAutoSelection();break;
      case 'need-sync':api.flush();pushAutoSelection();break;
      case 'project':api.applyShared(m.data,m.sender,m.seq);break;
      case 'pick':api.pickClip(m.qid);break;
      case 'undo-push':api.undoPush(m.snap);break;
      case 'seek':if(typeof m.beat==='number'&&isFinite(m.beat))api.seek(m.beat);break;
      case 'cmd':if(typeof m.cmd==='string'&&AUTO_CMDS.has(m.cmd))api.command(m.cmd);break;
    }
  });
  // 再生位置・再生状態をiframeへ配信(ウィンドウが見えている間だけ、変化があったときのみ)
  (function tick(){requestAnimationFrame(tick);
    if(!autoReady||autoWinEl.classList.contains('lmms-hidden')||autoWinEl.classList.contains('lmms-minimized'))return;
    const t=window.__BGMAutoApi?.getTransport();if(!t)return;const k=(t.playing?1:0)+'|'+t.beat.toFixed(4);
    if(k===lastTransport)return;lastTransport=k;postAuto('transport',{playing:t.playing,beat:t.beat})})();
  // Piano Roll 窓へ再生状態(位置・再生中)を配信: 鍵盤の「再生中の音符を光らせる」用。窓が見えている間だけ、変化があったときのみ
  let lastPianoTr='';
  (function tickPiano(){requestAnimationFrame(tickPiano);
    if(rollWinEl.classList.contains('lmms-hidden')||rollWinEl.classList.contains('lmms-minimized'))return;
    const t=window.__BGMAutoApi?.getTransport();if(!t)return;const k=(t.playing?1:0)+'|'+t.beat.toFixed(4);
    if(k===lastPianoTr)return;lastPianoTr=k;
    try{rollFrame.contentWindow&&rollFrame.contentWindow.postMessage({ns:'bgm-piano',v:1,type:'transport',playing:t.playing,beat:t.beat},AUTO_TARGET)}catch(_){}})();
  function openAutomationWindow(){autoWin.restore();lastTransport='';pushAutoSelection();syncWindowButtons()}
  function openEditorView(view){
    if(view==='song'){
      ensureSong();
      songWin.restore();
    }else{
      rollWin.restore();
      try{rollFrame.contentWindow?.postMessage({type:'bgm-focus-roll'},location.origin)}catch(_){}
    }
    syncWindowButtons();
  }
  const task=document.createElement('div');task.id='lmmsTaskbar';task.innerHTML=`<button data-restore="browser">▤ My Samples</button><button data-restore="song">♫ Song Editor</button><button data-restore="roll">♫ Piano Roll</button><button data-restore="automation">⌁ Automation</button><button data-restore="sf2">♫ SF2 Library</button><button data-restore="effects">◇ Custom FX</button><button data-restore="mixer">▥ FX Mixer</button><span class="lmms-task-spacer"></span>`;main.appendChild(task);
  task.querySelector('[data-restore="browser"]').onclick=()=>browserWin.restore();
  task.querySelector('[data-restore="song"]').onclick=()=>openEditorView('song');
  task.querySelector('[data-restore="roll"]').onclick=()=>openEditorView('roll');
  task.querySelector('[data-restore="automation"]').onclick=()=>openAutomationWindow();
  task.querySelector('[data-restore="sf2"]').onclick=()=>sf2Win?.restore();
  task.querySelector('[data-restore="effects"]').onclick=()=>fxWin?.restore();
  task.querySelector('[data-restore="mixer"]').onclick=()=>{const mx=$('#mx');if(mx){mx.classList.remove('hid');mx.scrollIntoView({block:'nearest'})}};
  function syncWindowButtons(){
    task.querySelector('[data-restore="automation"]')?.classList.toggle('active',!autoWinEl.classList.contains('lmms-hidden')&&!autoWinEl.classList.contains('lmms-minimized'));
    task.querySelector('[data-restore="browser"]')?.classList.toggle('active',!browser.classList.contains('lmms-hidden')&&!browser.classList.contains('lmms-minimized'));
    task.querySelector('[data-restore="song"]')?.classList.toggle('active',!songWinEl.classList.contains('lmms-hidden')&&!songWinEl.classList.contains('lmms-minimized'));
    task.querySelector('[data-restore="roll"]')?.classList.toggle('active',!rollWinEl.classList.contains('lmms-hidden')&&!rollWinEl.classList.contains('lmms-minimized'));
    task.querySelector('[data-restore="sf2"]')?.classList.toggle('active',!!sf2WinEl&&!sf2WinEl.hidden&&!sf2WinEl.classList.contains('lmms-minimized'));
    task.querySelector('[data-restore="effects"]')?.classList.toggle('active',!!fxWinEl&&!fxWinEl.hidden&&!fxWinEl.classList.contains('lmms-minimized'));
  }
  // Keep the parent instance on the arrangement view; the Piano Roll iframe owns its own live canvas.
  const ensureSong=()=>{if(window.__BGMGetView?.()!=='song')window.__BGMShowSong?.()};
  ensureSong();
  window.__BGMOnViewChanged=v=>{if(v==='roll'){setTimeout(()=>{openEditorView('roll');ensureSong()},0)}else if(v==='auto'){setTimeout(()=>{openAutomationWindow(window.__BGMGetAutoSelection?.());ensureSong()},0)}};
  const trBtn=document.querySelector('#dock [data-pn="tr"]');if(trBtn)trBtn.addEventListener('click',()=>{browser.classList.toggle('lmms-hidden',browser.classList.contains('hid'));syncWindowButtons()});
  addEventListener('resize',()=>{const r=main.getBoundingClientRect();[browser,songWinEl,rollWinEl,autoWinEl,sf2WinEl,fxWinEl].filter(Boolean).forEach(el=>{if(el.classList.contains('lmms-maximized'))return;const left=parseFloat(el.style.left)||0,top=parseFloat(el.style.top)||0;if(left>r.width-90)el.style.left=Math.max(0,r.width-220)+'px';if(top>r.height-40)el.style.top=Math.max(0,r.height-120)+'px'});});
  window.BGMNotpcLMMSUI={makeWindow,restoreBrowser:browserWin.restore,restoreSongEditor:()=>openEditorView('song'),restorePianoRoll:()=>openEditorView('roll'),restoreAutomation:()=>openAutomationWindow(),restoreSF2Library:()=>{if(sf2Win){sf2Win.restore();sf2WinEl.hidden=false;syncWindowButtons()}},restoreEffects:()=>{if(fxWin){fxWin.restore();fxWinEl.hidden=false;syncWindowButtons()}},syncWindowButtons,openSongEditor:()=>openEditorView('song'),openPianoRoll:()=>openEditorView('roll')};
  const name=$('#projectName');const label=$('#lmmsProjectLabel');const syncName=()=>{if(label)label.textContent=(name?.value||'BGM').slice(0,28)};name?.addEventListener('input',syncName);syncName();
})();

/* 親ページ(EditorS)に組み込んだとき: 画面を離れたら再生を止める(Piano Roll / Automation の枠にも伝える) */
addEventListener('message',e=>{
  if(e.source!==window.parent||window.parent===window)return;
  const m=e.data;if(!m||typeof m!=='object'||m.ns!=='editors-composer'||m.v!==1||(m.type!=='hide'&&m.type!=='show'))return;
  try{
    if(m.type==='hide'){if(playing)pause(true);if(RP&&RP.playing)rollHalt(true)}else if(ctx&&window.resetAudio)window.resetAudio(); // 別のエディターから戻ったら音声を作り直す
  }catch(_){}
  document.querySelectorAll('iframe').forEach(f=>{try{f.contentWindow.postMessage(m,'*')}catch(_){}});
});

/* 小さい画面では、起動時はピアノロールを前面にする(オートメーションはタスクバーから開く) */
if(matchMedia('(max-width:700px)').matches)setTimeout(()=>{
  document.getElementById('lmms-auto-window')?.classList.add('lmms-hidden');
  document.querySelector('#lmmsTaskbar [data-restore="automation"]')?.classList.remove('active');
  document.querySelector('#lmmsTaskbar [data-restore="roll"]')?.click();
},0);

/* ツールバーは1段で横スクロール。マウスのホイールでも左右に動かせるようにする */
addEventListener('wheel',e=>{
  const bar=e.target.closest&&e.target.closest('#sgbar,#abar,#pianoTools');
  if(!bar||e.ctrlKey||e.target.closest('input,select,.dd')||bar.scrollWidth<=bar.clientWidth||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
  bar.scrollLeft+=e.deltaY;e.preventDefault();
},{passive:false});
;

/* ================================================================
   ここから composer-instrument.js（統合前のファイル名）
   ================================================================ */
/* instrument.js — トラックごとの音源設定ウィンドウ / Browser の「音源」セクション (LMMS方式)
   ・既存の再生エンジンとデータ構造(S.tracks[i].wave / cut / sf …)をそのまま使う。新しいデータは任意項目だけ:
       t.atk / t.rel : 内蔵シンセのアタック/リリース(秒)。未設定なら従来値(0.01 / 0.12)
       t.sfStash     : SF2 → 内蔵シンセへ切り替えたときだけ、元のSF2指定を退避(SF2へ戻すと復元)
       t.sfCut / t.sfAtk / t.sfRel : SF2音源へ上乗せするカットオフ(Hz)/アタック(秒)/リリース(秒)。未設定=SF2の元の設定のまま(従来と同じ音)
   ・音源を変えても、パターン・音符・ソングの配置(S.patterns / S.place)には一切触れない。
   ・SF2は既存ライブラリ(LIB / sfRes / warmTracks)の遅延読み込みをそのまま使う。このファイルはSF2本体を読まない。
   ・読み込み順: script.js → song-editor.js → … → lmms-ui.js → instrument.js */
(function(){

if(typeof S==='undefined'||typeof EMBED_AUTO==='undefined'||EMBED_AUTO||(typeof PIANO_EMBED!=='undefined'&&PIANO_EMBED))return;
const UI=window.BGMNotpcLMMSUI,mainEl=document.querySelector('main');
if(!UI||!UI.makeWindow||!mainEl)return;
const esc=fsEsc;
const trackById=id=>S.tracks.find(t=>t.id===id)||null;
const note=m=>{try{$('st').textContent=m}catch(_){}};

/* ================= 音源の変更(すべてUndo対象。音符には触れない) ================= */
function audition(t,p){try{sfPreview(t,p||60,100,.5)}catch(e){console.warn('audition',e)}}
function refreshAll(){renderTracks();draw()}
function setWave(t,w){
  if(!WAVE_JA[w])return;
  if(t.sf){pushUndo();t.sfStash=t.sf;t.sf=null}else if(t.wave!==w)pushUndo();else{audition(t);return}
  t.wave=w;dirty();refreshAll();audition(t)}
function useSynth(t){ // SF2 → 内蔵シンセ(SF2の指定は t.sfStash に残す)
  if(!t.sf)return;pushUndo();t.sfStash=t.sf;t.sf=null;dirty();refreshAll();audition(t)}
function useSF2(t){ // 内蔵シンセ → SF2(退避してあった指定を復元。なければ何もしない=プリセット選択待ち)
  if(t.sf||!t.sfStash)return false;pushUndo();t.sf=t.sfStash;delete t.sfStash;dirty();refreshAll();warmTracks();try{libSyncProject().catch(()=>{})}catch(_){}audition(t);return true}
function assignSF(t,fid,b,p){
  const f=LIB.files.get(fid),pr=f&&f.sf&&f.sf.pmap.get(b+':'+p);
  if(!pr){note('このSF2はまだ読み込まれていません。先に「読み込む」を押してください');return false}
  const c=t.sf;if(c&&c.f===fid&&c.b===b&&c.p===p){audition(t);return true}
  pushUndo();t.sf={f:fid,b,p,n:pr.name,fn:f.dn||f.name};delete t.sfStash;if(!S.sf2)S.sf2=f.name;
  dirty();refreshAll();warmTracks();try{libSyncProject().catch(()=>{})}catch(_){}
  try{libLog('トラック「'+t.name+'」に設定: '+(f.dn||f.name)+' / '+pr.name,'ok')}catch(_){}
  audition(t);return true}

/* ================= 音源設定ウィンドウ ================= */
const W=new Map(); // trackId -> window state
const WAVES=[['sine','サイン波','M1 10C6 -2 11 -2 17 10S28 22 33 10'],['triangle','三角波','M1 10L9 3L25 17L33 10'],['square','矩形波','M1 16V4H12V16H23V4H33'],['sawtooth','ノコギリ波','M1 16L13 4V16L25 4V16L33 8'],['rdrum','ドラム(リアル)','M1 10H5L7 3L9 18L11 2L13 16L15 6L18 13L21 8L24 11H33'],['piano','ピアノ','M1 10L4 2L7 16L10 5L13 14L16 6L19 13L22 8L25 12L28 9L33 10'],['drum','ドラム(8bit)','M1 10H6L8 2L11 18L14 5L17 14L20 8L23 12L26 10H33']];
for(const k in INST)WAVES.push([k,INST[k][0],INST[k][2]]);
/* スライダー位置(0..1000)⇔値の対数マッピング */
const LOGP={cut:[200,12000],atk:[.001,2],rel:[.005,3],sfCut:[200,12000],sfAtk:[.001,2],sfRel:[.005,3]};
const SFK={sfCut:'cut',sfAtk:'atk',sfRel:'rel'}; // SF2用つまみ(未設定=SF2のまま)
const toPos=(k,v)=>{const [a,b]=LOGP[k];v=Math.max(a,Math.min(b,v));return Math.round(1000*Math.log(v/a)/Math.log(b/a))};
const fromPos=(k,x)=>{const [a,b]=LOGP[k];return a*Math.pow(b/a,x/1000)};
const fmtV={cut:v=>Math.round(v)+' Hz',atk:v=>v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s',rel:v=>v<1?Math.round(v*1000)+' ms':v.toFixed(2)+' s'};
fmtV.sfCut=v=>v==null?'オフ(SF2のまま)':fmtV.cut(v);fmtV.sfAtk=v=>v==null?'SF2のまま':fmtV.atk(v);fmtV.sfRel=v=>v==null?'SF2のまま':fmtV.rel(v);
const curVal=(t,k)=>{if(SFK[k]){const f=sfFx(t)[SFK[k]];return f==null?null:f}return k==='cut'?(t.cut==null?6000:+t.cut):synEnv(t,k)};
const sfDefPos={sfCut:1000,sfAtk:0,sfRel:0}; // 未設定のときのつまみ位置(カットオフは右端=フィルターなし)
const posOf=(t,k)=>{const v=curVal(t,k);return v==null?sfDefPos[k]:toPos(k,v)};
const taskbar=document.getElementById('lmmsTaskbar');

function keysHTML(){ // C4(60)〜B5(83)
  const wn=[0,2,4,5,7,9,11],blk={1:0,3:1,6:3,8:4,10:5};let h='',wi=0;const N=14,w=100/N;
  for(let o=0;o<2;o++)for(const s of wn){h+='<div class="k" data-p="'+(60+o*12+s)+'" style="left:'+(wi*w)+'%;width:'+w+'%"></div>';wi++}
  for(let o=0;o<2;o++)for(const [s,idx] of Object.entries(blk)){const x=(o*7+idx+1)*w-w*.3;h+='<div class="k b" data-p="'+(60+o*12+ +s)+'" style="left:'+x+'%;width:'+(w*.6)+'%"></div>'}
  return h}

function createWindow(t){
  const el=document.createElement('section');el.className='inst-window';el.dataset.tid=t.id;
  el.innerHTML='<div class="iw">'+
   '<div class="iw-head"><span class="iw-badge" data-r="badge">SYN</span><input class="iw-name" data-r="name" maxlength="40" aria-label="トラック名"></div>'+
   '<div class="iw-tabs" role="tablist" aria-label="音源の種類"><button type="button" role="tab" data-tab="synth">内蔵シンセ</button><button type="button" role="tab" data-tab="sf2">SoundFont (SF2)</button></div>'+
   '<div class="iw-body">'+
    '<div class="iw-pane" data-pane="synth">'+
     '<div class="iw-sec"><h4>波形</h4><div class="iw-waves">'+WAVES.map(([k,l,d])=>'<button type="button" data-wave="'+k+'" title="'+l+'" aria-label="'+l+'"><svg viewBox="0 0 34 20" aria-hidden="true"><path d="'+d+'"/></svg><span>'+l+'</span></button>').join('')+'</div></div>'+
     '<div class="iw-sec"><h4>フィルター / エンベロープ</h4>'+
      [['cut','カットオフ'],['atk','アタック'],['rel','リリース']].map(([k,l])=>'<div class="iw-prm"><label for="iw'+t.id+k+'">'+l+'</label><input id="iw'+t.id+k+'" type="range" min="0" max="1000" step="1" data-p="'+k+'" aria-label="'+l+'"><output data-o="'+k+'"></output></div>').join('')+
      '<div class="iw-act"><button type="button" data-act="reset">初期値に戻す</button></div>'+
      '<div class="iw-note">カットオフはローパスフィルターです。つまみを右クリックすると、オートメーションクリップを作成できます。</div></div>'+
    '</div>'+
    '<div class="iw-pane" data-pane="sf2" hidden>'+
     '<div class="iw-cur" data-r="cur"></div>'+
     '<div class="iw-files" data-r="files" role="listbox" aria-label="SoundFont"></div>'+
     '<input class="iw-q" data-r="q" type="search" placeholder="プリセットを検索(名前 / バンク:番号)" aria-label="プリセットを検索">'+
     '<div class="iw-presets" data-r="presets" role="listbox" aria-label="プリセット"></div>'+
     '<div class="iw-sec"><h4>フィルター / エンベロープ(SF2に上乗せ)</h4>'+
      [['sfCut','カットオフ'],['sfAtk','アタック'],['sfRel','リリース']].map(([k,l])=>'<div class="iw-prm"><label for="iw'+t.id+k+'">'+l+'</label><input id="iw'+t.id+k+'" type="range" min="0" max="1000" step="1" data-p="'+k+'" aria-label="'+l+'(SF2)"><output data-o="'+k+'"></output></div>').join('')+
      '<div class="iw-act"><button type="button" data-act="sfreset">SF2のままに戻す</button></div>'+
      '<div class="iw-note">未操作のときはSF2が持つ元の音のままです。カットオフは右端でオフ(ローパスなし)。アタック・リリースは動かすとSF2の値を置き換えます。つまみのダブルクリックで、その項目だけSF2のままに戻せます。</div></div>'+
     '<div class="iw-note" data-r="sfnote"></div>'+
     '<div class="iw-act"><button type="button" data-act="addsf">SF2を追加…</button><button type="button" data-act="lib">SF2ライブラリを開く</button></div>'+
    '</div>'+
    '<div class="iw-sec"><h4>トラック</h4>'+
     '<div class="iw-prm"><label for="iw'+t.id+'v">音量</label><input id="iw'+t.id+'v" type="range" min="0" max="1" step=".01" data-tk="vol" aria-label="音量"><output data-o="vol"></output></div>'+
     '<div class="iw-prm"><label for="iw'+t.id+'p">パン</label><input id="iw'+t.id+'p" type="range" min="-1" max="1" step=".05" data-tk="pan" aria-label="パン"><output data-o="pan"></output></div></div>'+
   '</div>'+
   '<div class="iw-kb"><small>試し弾き(タップ / クリック。2オクターブ)</small><div class="iw-keys" data-r="keys">'+keysHTML()+'</div></div>'+
  '</div>';
  mainEl.appendChild(el);
  const n=W.size,win=UI.makeWindow(el,{id:'inst-'+t.id,title:'Instrument',subtitle:'',
    initial:{left:(300+n*26)+'px',top:(34+n*26)+'px',width:'min(470px, calc(100% - 24px))',height:'min(620px, calc(100vh - 260px))'},
    closeAction:()=>closeWin(t.id)});
  const w={tid:t.id,el,win,r:{},tabBtn:null,fileId:null,q:'',limit:150,pending:false,sig:'',scrollCur:true,gest:false};
  el.querySelectorAll('[data-r]').forEach(x=>w.r[x.dataset.r]=x);
  w.title=win.bar.querySelector('strong');w.sub=win.bar.querySelector('small');
  W.set(t.id,w);wire(w);
  if(taskbar){const b=document.createElement('button');b.type='button';b.title='音源設定ウィンドウを開く';b.onclick=()=>{open(w.tid)};
    const sp=taskbar.querySelector('.lmms-task-spacer');taskbar.insertBefore(b,sp||null);w.tbtn=b}
  return w}

function closeWin(tid){
  const w=W.get(tid);if(!w)return;W.delete(tid);try{w.el.remove()}catch(_){}try{w.tbtn&&w.tbtn.remove()}catch(_){}
  try{UI.syncWindowButtons()}catch(_){}}

function wire(w){
  const el=w.el,T=()=>trackById(w.tid);
  /* タブ: 内蔵シンセ / SF2(実際に音源を切り替える。SF2はプリセット未選択なら選択待ち) */
  el.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{const t=T();if(!t)return;
    if(b.dataset.tab==='synth'){w.pending=false;useSynth(t);syncWin(w)}
    else{if(!t.sf&&!useSF2(t)){w.pending=true}syncWin(w)}});
  el.querySelectorAll('[data-wave]').forEach(b=>b.onclick=()=>{const t=T();if(t)setWave(t,b.dataset.wave)});
  /* 内蔵シンセのつまみ: 1回の操作につきUndoは1つ */
  el.querySelectorAll('[data-p]').forEach(inp=>{const k=inp.dataset.p;
    if(!SFK[k])markAuto(inp,'trk:'+w.tid+':'+k);
    inp.addEventListener('input',()=>{const t=T();if(!t)return;if(!w.gest){pushUndo();w.gest=true}
      if(SFK[k]){ // SF2用: カットオフは右端=オフ(項目を消す)。他は値を保存
        if(k==='sfCut'&&+inp.value>=1000)delete t[k];else{const v=fromPos(k,+inp.value);t[k]=k==='sfCut'?Math.round(v):+v.toFixed(4)}
      }else{const v=fromPos(k,+inp.value);t[k]=k==='cut'?Math.round(v):+v.toFixed(4)}
      const o=el.querySelector('[data-o="'+k+'"]');if(o)o.textContent=fmtV[k](curVal(t,k));dirty()});
    if(SFK[k])inp.addEventListener('dblclick',()=>{const t=T();if(!t||t[k]==null)return;pushUndo();delete t[k];dirty();inp.value=sfDefPos[k];const o=el.querySelector('[data-o="'+k+'"]');if(o)o.textContent=fmtV[k](null);audition(t)});
    inp.addEventListener('change',()=>{w.gest=false;const t=T();if(t)audition(t)})});
  el.querySelector('[data-act="sfreset"]').onclick=()=>{const t=T();if(!t)return;pushUndo();delete t.sfCut;delete t.sfAtk;delete t.sfRel;dirty();syncWin(w);audition(t)};
  el.querySelector('[data-act="reset"]').onclick=()=>{const t=T();if(!t)return;pushUndo();t.cut=6000;delete t.atk;delete t.rel;dirty();syncWin(w)};
  /* 音量 / パン(トラック一覧・ミキサーと同じ値) */
  el.querySelectorAll('[data-tk]').forEach(inp=>{const k=inp.dataset.tk;markAuto(inp,'trk:'+w.tid+':'+k);
    inp.addEventListener('input',()=>{const t=T();if(!t)return;t[k]=+inp.value;
      if(ctx&&!AUTOLIVE.has('trk:'+t.id+':'+k)){const c=getCh(t);if(k==='vol')c.in.gain.value=t.vol;else c.pan.pan.value=t.pan}
      dirty();const o=el.querySelector('[data-o="'+k+'"]');if(o)o.textContent=fmtTk(k,t);syncRows(t)});
    inp.addEventListener('change',()=>{const t=T();if(t&&k==='pan'&&S.tracks[sel]===t)renderMx()});
    if(k==='pan')inp.addEventListener('dblclick',()=>{inp.value=0;inp.dispatchEvent(new Event('input'));inp.dispatchEvent(new Event('change'))})});
  /* トラック名 */
  w.r.name.addEventListener('input',()=>{const t=T();if(!t)return;t.name=w.r.name.value||'Track';dirty();draw();syncRows(t);titleOf(w,t)});
  w.r.name.addEventListener('change',()=>{const t=T();if(!t)return;if(!w.r.name.value.trim()){w.r.name.value='Track';t.name='Track'}renderTracks();draw()});
  w.r.name.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'||e.key==='Escape')w.r.name.blur()});
  /* SF2 */
  w.r.q.addEventListener('input',()=>{w.q=w.r.q.value;w.limit=150;w.sig='';syncWin(w)});
  w.r.q.addEventListener('keydown',e=>e.stopPropagation());
  w.r.files.addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(!b)return;w.fileId=b.dataset.f;w.limit=150;w.scrollCur=true;w.sig='';syncWin(w)});
  w.r.presets.addEventListener('click',e=>{const t=T();if(!t)return;
    if(e.target.closest('[data-more]')){w.limit+=200;w.sig='';syncWin(w);return}
    if(e.target.closest('[data-load]')){const f=LIB.files.get(w.fileId);if(f)libLoadStored(f).then(()=>{refreshAll();try{libSave()}catch(_){}}).catch(()=>{});w.sig='';return}
    const b=e.target.closest('[data-b]');if(!b||!w.fileId)return;w.pending=false;assignSF(t,w.fileId,+b.dataset.b,+b.dataset.p)});
  el.querySelector('[data-act="addsf"]').onclick=()=>$('sf2f').click();
  el.querySelector('[data-act="lib"]').onclick=()=>{try{openLib()}catch(_){UI.restoreSF2Library&&UI.restoreSF2Library()}};
  /* 試し弾きキーボード(マウス/タッチ/ペン。複数指OK) */
  const keys=w.r.keys,down=new Map();
  const off=pid=>{const k=down.get(pid);if(k){k.classList.remove('on');down.delete(pid)}};
  keys.addEventListener('pointerdown',e=>{const k=e.target.closest('.k');if(!k)return;e.preventDefault();const t=T();if(!t)return;
    try{keys.setPointerCapture(e.pointerId)}catch(_){}
    k.classList.add('on');down.set(e.pointerId,k);audition(t,+k.dataset.p)});
  keys.addEventListener('pointermove',e=>{if(!down.has(e.pointerId))return;const o=document.elementFromPoint(e.clientX,e.clientY),k=o&&o.closest&&o.closest('.iw-keys .k');
    if(k&&k!==down.get(e.pointerId)){off(e.pointerId);const t=T();if(!t)return;k.classList.add('on');down.set(e.pointerId,k);audition(t,+k.dataset.p)}});
  ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>keys.addEventListener(ev,e=>off(e.pointerId)));
  el.addEventListener('keydown',e=>{if(e.key==='Escape'&&!['INPUT'].includes(e.target.tagName)){closeWin(w.tid)}},false);
}
const fmtTk=(k,t)=>k==='vol'?Math.round((t.vol==null?.7:t.vol)*100)+'%':(()=>{const p=t.pan||0;return p===0?'C':(p<0?'L':'R')+Math.round(Math.abs(p)*100)})();
function titleOf(w,t){w.title.textContent='Instrument — '+t.name;w.sub.textContent=instType(t)==='sf2'?'SOUNDFONT':'SYNTH';
  if(w.tbtn)w.tbtn.textContent='⚙ '+t.name}
/* トラック一覧(左)・ミキサーの表示を、再構築せずに値だけ更新 */
function syncRows(t){
  const row=document.querySelector('#tl .trk[data-tid="'+t.id+'"]');if(!row)return;
  const act=document.activeElement,nm=row.querySelector('[data-k="name"]');if(nm&&nm!==act&&nm.value!==t.name)nm.value=t.name;
  const v=row.querySelector('[data-k="vol"]'),p=row.querySelector('[data-k="pan"]');
  if(v&&v!==act&&+v.value!==t.vol)v.value=t.vol;if(p&&p!==act&&+p.value!==(t.pan||0))p.value=t.pan||0}

function setRange(inp,val){if(!inp)return;const a=document.activeElement;if(a===inp)return;if(Math.abs(+inp.value-val)>1e-9)inp.value=val}
function syncWin(w){
  const t=trackById(w.tid);if(!t){closeWin(w.tid);return}
  const type=instType(t);if(type==='sf2')w.pending=false;
  const tab=type==='sf2'||w.pending?'sf2':'synth';
  titleOf(w,t);
  const ic=instIconTxt(t),bd=w.r.badge;bd.textContent=ic;bd.className='iw-badge'+(ic==='SF2'?' sf2':ic==='SYN'?'':' em');
  if(document.activeElement!==w.r.name&&w.r.name.value!==t.name)w.r.name.value=t.name;
  w.el.querySelectorAll('[data-tab]').forEach(b=>{const on=b.dataset.tab===tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  w.el.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab);
  const cw=WAVE_JA[t.wave]?t.wave:'sawtooth';
  w.el.querySelectorAll('[data-wave]').forEach(b=>{const on=b.dataset.wave===cw&&type==='synth';b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  for(const k of ['cut','atk','rel','sfCut','sfAtk','sfRel']){const inp=w.el.querySelector('[data-p="'+k+'"]'),pos=posOf(t,k);
    if(inp&&document.activeElement!==inp&&Math.abs(+inp.value-pos)>1)inp.value=pos;
    const o=w.el.querySelector('[data-o="'+k+'"]');if(o)o.textContent=fmtV[k](curVal(t,k))}
  for(const k of ['vol','pan']){setRange(w.el.querySelector('[data-tk="'+k+'"]'),k==='vol'?(t.vol==null?.7:t.vol):(t.pan||0));
    const o=w.el.querySelector('[data-o="'+k+'"]');if(o)o.textContent=fmtTk(k,t)}
  if(w.tbtn)w.tbtn.classList.toggle('active',!w.el.classList.contains('lmms-minimized')&&!w.el.classList.contains('lmms-hidden'));
  if(tab==='sf2')renderSF(w,t)}

function fileMatchesDefault(w,t){
  if(w.fileId&&LIB.files.has(w.fileId))return;
  const c=t.sf&&LIB.files.has(t.sf.f)?t.sf.f:null;
  w.fileId=c||((libSorted().find(f=>f.sf)||libSorted()[0]||{}).id)||null;w.scrollCur=true}
function renderSF(w,t){
  fileMatchesDefault(w,t);
  const sig=[LIBVER,t.sf?t.sf.f+':'+t.sf.b+':'+t.sf.p:'-',w.fileId,w.q,w.limit,[...LIB.files.values()].map(f=>f.id+(f.sf?'L':f.state)+(f.dn||f.name)+(f.prog||'')).join(',')].join('|');
  if(sig===w.sig)return;w.sig=sig;
  const cur=t.sf,R=cur?sfRes(t):null,r=w.r;
  r.cur.innerHTML=cur?'<b>'+esc(cur.n||('Bank'+cur.b+':'+cur.p))+'</b><small>'+esc(cur.fn||'SF2')+' · '+String(cur.b).padStart(3,'0')+':'+String(cur.p).padStart(3,'0')+(R?'':' · ⚠ 未読込(読み込むまで内蔵シンセで鳴ります)')+'</small>'
    :'<b>(プリセット未選択)</b><small>下のリストからプリセットを選ぶと、このトラックはSF2で鳴ります</small>';
  const files=libSorted();
  r.files.innerHTML=files.length?files.map(f=>'<button type="button" class="iw-file'+(f.id===w.fileId?' sel':'')+(cur&&cur.f===f.id?' cur':'')+'" data-f="'+esc(f.id)+'" role="option" aria-selected="'+(f.id===w.fileId)+'"><span class="iw-fn" title="'+esc(f.name)+'">♪ '+esc(f.dn||f.name)+'</span><small>'+esc(libBadge(f))+'</small></button>').join(''):'<div class="iw-empty">SF2がライブラリに登録されていません。「SF2を追加…」から読み込んでください(ファイルはこのアプリに埋め込まず、必要な音色だけ後から展開します)。</div>';
  const f=w.fileId?LIB.files.get(w.fileId):null,sp=r.presets,top=sp.scrollTop;let h='';
  if(!f)h='<div class="iw-empty">SoundFontを選んでください。</div>';
  else if(!f.sf){
    h='<div class="iw-empty">'+(f.state==='loading'?'読み込み中… '+Math.round((f.prog||0)*100)+'%':f.stored?'このSF2はまだ読み込んでいません。':'このSF2はブラウザに保存されていません。「SF2を追加…」で同じファイルを選び直してください。')+'</div>'+(f.stored&&f.state!=='loading'?'<div style="padding:0 10px 10px"><button type="button" class="iw-btn" data-load="1">このSF2を読み込む</button></div>':'')}
  else{
    const q=w.q.trim().toLowerCase(),all=f.sf.presets.filter(p=>!q||p.name.toLowerCase().includes(q)||(String(p.b).padStart(3,'0')+':'+String(p.p).padStart(3,'0')).includes(q));
    let lim=w.limit;if(cur&&cur.f===f.id&&!q&&w.scrollCur){const i=all.findIndex(p=>p.b===cur.b&&p.p===cur.p);if(i>=lim)lim=w.limit=i+60}
    h=all.slice(0,lim).map(p=>{const on=!!cur&&cur.f===f.id&&cur.b===p.b&&cur.p===p.p;return '<button type="button" class="iw-pre'+(on?' cur':'')+'" data-b="'+p.b+'" data-p="'+p.p+'" role="option" aria-selected="'+on+'"><small>'+String(p.b).padStart(3,'0')+':'+String(p.p).padStart(3,'0')+'</small><span>'+esc(p.name)+'</span></button>'}).join('');
    if(!all.length)h='<div class="iw-empty">該当するプリセットがありません。</div>';
    if(all.length>lim)h+='<button type="button" class="iw-more" data-more="1">さらに表示(残り'+(all.length-lim)+'件)</button>'}
  sp.innerHTML=h;sp.scrollTop=top;
  if(w.scrollCur){w.scrollCur=false;const c=sp.querySelector('.iw-pre.cur');if(c&&sp.scrollTo)sp.scrollTop=Math.max(0,c.offsetTop-sp.clientHeight/2+16)}
  r.sfnote.textContent=f&&f.sf?'メモリ: このSF2 約'+MB(libMem(f))+'(サンプルは鳴らす音色だけ遅延読み込み・キャッシュ管理)':'';
}

function open(tid){
  const t=trackById(tid);if(!t)return null;
  const i=S.tracks.indexOf(t);if(sel!==i){sel=i;selNote=null;selSet.clear();refreshAll()}
  let w=W.get(tid);if(!w)w=createWindow(t);
  w.win.restore();w.sig='';syncWin(w);try{UI.syncWindowButtons()}catch(_){}return w}
function syncAll(){for(const w of [...W.values()])syncWin(w)}

/* ================= Browser: 音源(内蔵シンセ / SoundFont)を探して選択トラックに割り当てる ================= */
const ibr=document.getElementById('ibr');
const BR={open:new Set(),limit:new Map(),pick:null,sig:''};
const tmpSyn={name:'__ibsyn',wave:'sine',vol:.8,mute:false,solo:false,cut:6000,sf:null,pan:0,fx:[],id:'__ibsyn'};
function brQuery(){const s=document.getElementById('lmmsBrowserSearch');return (s&&s.value||'').trim().toLowerCase()}
function renderBrowser(force){
  if(!ibr)return;
  const t=S.tracks[sel],q=brQuery(),cur=t&&t.sf?t.sf:null;
  const sig=[LIBVER,sel,t?t.name+'|'+instType(t)+'|'+(t.wave)+'|'+(cur?cur.f+':'+cur.b+':'+cur.p:''):'',q,[...BR.open].join(),[...BR.limit].join(),BR.pick||'',[...LIB.files.values()].map(f=>f.id+(f.sf?'L':f.state)+(f.dn||f.name)).join(',')].join('#');
  if(!force&&sig===BR.sig)return;BR.sig=sig;
  const top=ibr.scrollTop;let h='<div class="ib-target">割り当て先: <b>'+(t?(sel+1)+'. '+esc(t.name):'-')+'</b><br>音源を選んで「→」(ダブルクリック / ドラッグでも可)</div><div class="ib-grp">内蔵シンセ</div>';
  for(const [k,l] of WAVES){if(q&&!(l.toLowerCase().includes(q)||'シンセ synth'.includes(q)))continue;
    const on=t&&!t.sf&&t.wave===k;
    h+='<div class="ib-row syn'+(on?' cur':'')+'" draggable="true" data-syn="'+k+'"><span class="ib-badge">SYN</span><span class="ib-n">'+l+'</span><button type="button" data-ibp title="試聴" aria-label="試聴">▶</button><button type="button" data-iba title="選択トラックに割り当て" aria-label="選択トラックに割り当て">→</button></div>'}
  h+='<div class="ib-grp">SoundFont</div>';
  const files=libSorted();let any=false;
  for(const f of files){
    const nameHit=!q||(f.dn||f.name).toLowerCase().includes(q);
    let pres=[];
    if(f.sf){const open=BR.open.has(f.id)||!!q;if(open){pres=f.sf.presets.filter(p=>!q||nameHit||p.name.toLowerCase().includes(q))}}
    if(q&&!nameHit&&!pres.length)continue;any=true;
    const isOpen=BR.open.has(f.id)||(!!q&&pres.length>0),lim=BR.limit.get(f.id)||40;
    h+='<div class="ib-row file" data-f="'+esc(f.id)+'" title="'+esc(f.name)+'"><span class="ib-tw">'+(isOpen?'▾':'▸')+'</span><span class="ib-n">♪ '+esc(f.dn||f.name)+'</span><small>'+esc(libBadge(f))+'</small></div>';
    if(isOpen){
      if(!f.sf)h+='<div class="ib-empty">'+(f.state==='loading'?'読み込み中…':f.stored?'<button type="button" class="ib-btn" data-ibload="'+esc(f.id)+'">このSF2を読み込む</button>':'未読込。「SF2を追加」で選び直してください')+'</div>';
      for(const p of pres.slice(0,lim)){const on=!!cur&&cur.f===f.id&&cur.b===p.b&&cur.p===p.p,pk=f.id+'|'+p.b+'|'+p.p;
        h+='<div class="ib-row ib-pre sf2'+(on?' cur':'')+(BR.pick===pk?' cur':'')+'" draggable="true" data-f="'+esc(f.id)+'" data-b="'+p.b+'" data-p="'+p.p+'"><span class="ib-n" title="'+esc(p.name)+'">'+esc(p.name)+'</span><small>'+String(p.b).padStart(3,'0')+':'+String(p.p).padStart(3,'0')+'</small><button type="button" data-ibp title="試聴" aria-label="試聴">▶</button><button type="button" data-iba title="選択トラックに割り当て" aria-label="選択トラックに割り当て">→</button></div>'}
      if(pres.length>lim)h+='<button type="button" class="ib-more" data-ibmore="'+esc(f.id)+'">さらに表示(残り'+(pres.length-lim)+'件)</button>'}
  }
  if(!files.length)h+='<div class="ib-empty">SF2が未登録です。下のボタンから追加できます。</div>';
  else if(q&&!any)h+='<div class="ib-empty">該当する音源がありません。</div>';
  h+='<div class="ib-foot"><button type="button" class="ib-btn" data-ibfoot="add">SF2を追加</button><button type="button" class="ib-btn" data-ibfoot="lib">ライブラリ</button></div>';
  ibr.innerHTML=h;ibr.scrollTop=top}
function assignFromRow(row,toTrack){
  const t=toTrack||S.tracks[sel];if(!t)return;
  if(row.dataset.syn){setWave(t,row.dataset.syn);note('「'+t.name+'」の音源: '+WAVE_JA[row.dataset.syn])}
  else if(row.dataset.b!=null&&row.dataset.f){if(assignSF(t,row.dataset.f,+row.dataset.b,+row.dataset.p))note('「'+t.name+'」の音源: '+(LIB.files.get(row.dataset.f)?.dn||'SF2'))}}
if(ibr){
  ibr.addEventListener('click',e=>{
    const ld=e.target.closest('[data-ibload]');if(ld){const f=LIB.files.get(ld.dataset.ibload);if(f)libLoadStored(f).then(()=>{refreshAll();try{libSave()}catch(_){}}).catch(()=>{});return}
    const mo=e.target.closest('[data-ibmore]');if(mo){BR.limit.set(mo.dataset.ibmore,(BR.limit.get(mo.dataset.ibmore)||40)+80);renderBrowser(true);return}
    const ft=e.target.closest('[data-ibfoot]');if(ft){if(ft.dataset.ibfoot==='add')$('sf2f').click();else{try{openLib()}catch(_){UI.restoreSF2Library&&UI.restoreSF2Library()}}return}
    const row=e.target.closest('.ib-row');if(!row)return;
    if(row.classList.contains('file')){const id=row.dataset.f;BR.open.has(id)?BR.open.delete(id):BR.open.add(id);renderBrowser(true);return}
    const add=e.target.closest('[data-iba]');
    if(add){assignFromRow(row);return}
    if(row.dataset.syn){tmpSyn.wave=row.dataset.syn;audition(tmpSyn);BR.pick='syn|'+row.dataset.syn;return}
    if(row.dataset.b!=null){BR.pick=row.dataset.f+'|'+row.dataset.b+'|'+row.dataset.p;try{libAud(row.dataset.f,+row.dataset.b,+row.dataset.p)}catch(_){}renderBrowser(true)}});
  ibr.addEventListener('dblclick',e=>{const row=e.target.closest('.ib-row');if(row&&!row.classList.contains('file')&&!e.target.closest('button'))assignFromRow(row)});
  ibr.addEventListener('dragstart',e=>{const row=e.target.closest&&e.target.closest('.ib-row[draggable]');if(!row)return;
    const d=row.dataset.syn?{k:'syn',w:row.dataset.syn}:{k:'sf2',f:row.dataset.f,b:+row.dataset.b,p:+row.dataset.p};
    e.dataTransfer.setData('application/x-bgm-inst',JSON.stringify(d));e.dataTransfer.setData('text/plain',row.textContent.trim());e.dataTransfer.effectAllowed='copy';row.classList.add('dragging')});
  ibr.addEventListener('dragend',e=>{const row=e.target.closest&&e.target.closest('.ib-row');if(row)row.classList.remove('dragging');document.querySelectorAll('.trk.drop-target').forEach(x=>x.classList.remove('drop-target'))});
  const tl=document.getElementById('tl');
  if(tl){
    const has=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('application/x-bgm-inst');
    tl.addEventListener('dragover',e=>{if(!has(e))return;const r=e.target.closest('.trk');if(!r)return;e.preventDefault();e.dataTransfer.dropEffect='copy';
      tl.querySelectorAll('.drop-target').forEach(x=>x!==r&&x.classList.remove('drop-target'));r.classList.add('drop-target')});
    tl.addEventListener('dragleave',e=>{const r=e.target.closest&&e.target.closest('.trk');if(r&&!r.contains(e.relatedTarget))r.classList.remove('drop-target')});
    tl.addEventListener('drop',e=>{if(!has(e))return;const r=e.target.closest('.trk');if(!r)return;e.preventDefault();r.classList.remove('drop-target');
      let d=null;try{d=JSON.parse(e.dataTransfer.getData('application/x-bgm-inst'))}catch(_){}const t=trackById(r.dataset.tid);if(!d||!t)return;
      const i=S.tracks.indexOf(t);if(sel!==i){sel=i;selNote=null;selSet.clear()}
      if(d.k==='syn')setWave(t,d.w);else if(d.k==='sf2')assignSF(t,d.f,d.b,d.p)})}
  const bs=document.getElementById('lmmsBrowserSearch');if(bs)bs.addEventListener('input',()=>renderBrowser(true));
}

/* renderTracks の後に、開いている音源ウィンドウとBrowserの表示を同期する(UIの再構築はしない) */
const _rt=renderTracks;
renderTracks=function(){const r=_rt.apply(this,arguments);try{syncAll();renderBrowser(false)}catch(e){console.warn('instrument sync',e)}return r};
window.BGMInst={open,close:closeWin,sync:syncAll,assignSF,useSynth,useSF2,setWave,refreshBrowser:()=>renderBrowser(true),windows:W};
renderBrowser(true);
})();
;

/* ================================================================
   ここから composer-scenes（作曲エディターのシーン機能。統合後に追加）
   ・アニメーションのシーンのように、曲(プロジェクトの中身)を複数作って、名前を付けて切り替えられる
   ・1つのシーン = 今までの1曲ぶんのデータ(S)。トラック・パターン・ソング・音源・エフェクトはシーンごとに独立
   ・作品名・保存ファイル(.bgmnp)は全シーン共通。.bgmnp には全シーンが入る(古い1曲だけのファイルもそのまま開ける)
   ・親ページ(EditorS)の音エディターへ、曲を「音」として渡せる(postMessage の RPC。file:// でも動く)
   ================================================================ */
(function(){
"use strict";
const NS='editors-composer';
const SC={list:[],cur:null};
let SC_BUSY=false;
const find=id=>SC.list.find(s=>s.id===id)||null;
const curSc=()=>find(SC.cur);
const cleanName=v=>String(v==null?'':v).replace(/[\u0000-\u001f]/g,'').trim().slice(0,40);
const nextName=()=>{const used=new Set(SC.list.map(s=>s.name));for(let n=1;n<1000;n++){const t='曲 '+n;if(!used.has(t))return t}return '曲'};
const newId=()=>'sc'+uid();
const hash=s=>{let h=0x811c9dc5;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)}return (h>>>0).toString(36)+s.length.toString(36)};
/* 「音として同じか」を見分ける印。表示だけの項目(編集中のパターン・作品名・折りたたみ)は含めない */
const sigRep=function(k,v){if(k==='notes'&&this&&this.wave!==undefined)return undefined;return(k==='cover'||k==='edit'||k==='projectName'||k==='collapsed')?undefined:v};
const sigOfLive=()=>{syncBuf();return hash(JSON.stringify(S,sigRep))};
const sigOfJson=j=>{try{return hash(JSON.stringify(JSON.parse(j),sigRep))}catch(_){return ''}};
const sigOf=sc=>{if(sc.id===SC.cur)return sigOfLive();if(!sc.sig)sc.sig=sigOfJson(sc.json);return sc.sig};

/* ---- 曲の見た目用の小さな要約(音エディターの特殊表示で使う): 音符を [開始, 音の高さ, 長さ, トラック] にして最大500個 ---- */
function thumbOf(o){
  const P=new Map((o.patterns||[]).map(p=>[p.id,p])),T=o.tracks||[],solo=T.some(t=>t&&t.solo),out=[];
  for(const pl of o.place||[]){const p=P.get(pl.pid),t=T[pl.ti];if(!p||!t||t.mute||(solo&&!t.solo))continue;
    for(let k=0;k*p.len<pl.l-1e-9;k++){const base=pl.s+k*p.len,lim=Math.min(pl.s+pl.l,base+p.len);
      for(const n of p.notes||[]){const st=base+n.s;if(n.s>=p.len||st>=lim)continue;out.push([Math.round(st*16),Math.round(n.p),Math.max(1,Math.round(Math.min(n.d,lim-st)*16)),pl.ti%8])}}}
  if(out.length>500){const step=out.length/500,r=[];for(let i=0;i<500;i++)r.push(out[Math.floor(i*step)]);return{b:o.bpm||120,l:o.len||16,n:r}}
  return{b:o.bpm||120,l:o.len||16,n:out}}

/* ---- シーンの切り替え ---- */
function park(){const sc=curSc();if(!sc)return;syncBuf();sc.json=snap();sc.sig=null;sc.undo=undo;sc.redo=redo}
function applyScene(json,keepName){
  try{stop(true)}catch(_){}
  try{seStop()}catch(_){}
  try{if(!seo.hidden){seo.hidden=true;document.body.classList.remove('fxopen')}seEd.tr=null;seEd.fid=null}catch(_){}
  try{for(const t of S.tracks){for(const e of (t.fx||[])){const n=FXN.get(e);if(n&&n.ds){try{n.ds()}catch(_){}}}const c=CH.get(t);if(c){for(const k of ['pan','vg','eg']){try{c[k]&&c[k].disconnect()}catch(_){}}}}
    for(const tr of AT()){const g=AG.get(tr);if(g){try{g.disconnect()}catch(_){}}}}catch(_){}
  sSel=null;selA=null;aSel=null;asel=new Set();EA=null;EQ=null;eaId=null;eqId=null;drag=null;playBeat=0;lastDur=1;bufObj=null;sel=0;selNote=null;selSet.clear();
  const cover=S.cover; // ジャケットは曲ファイル全体で1つ(シーンを切り替えても同じ)
  restore(json);
  if(cover)S.cover=cover;else delete S.cover;window.jkSync&&window.jkSync();
  if(keepName){S.projectName=keepName;$('projectName').value=keepName;updateTabTitle()}
  EP=S.patterns.find(p=>p.id===S.edit)||S.patterns[0]||null;bufObj=null;NC=null;AC=null;ADC=new Map();
  try{LIBVER++}catch(_){}
  roll.scrollLeft=0;roll.scrollTop=0;
  try{renderTracks();draw();upPos()}catch(e){console.warn(e)}
  try{loadAudioFiles()}catch(_){}
  try{libEnsureForProject().catch(()=>{})}catch(_){}}
function go(id){
  if(SC_BUSY)return false;
  const to=find(id);if(!to||id===SC.cur)return false;
  const name=currentProjectName();
  park();SC.cur=id;undo=to.undo||[];redo=to.redo||[];
  applyScene(to.json,name);
  $('st').textContent='シーン「'+to.name+'」に切り替えました';
  bar();return true}
function add(){
  if(SC_BUSY)return;
  park();const S0=fresh();S0.projectName=currentProjectName();
  const sc={id:newId(),name:nextName(),json:JSON.stringify(S0),sig:null,undo:[],redo:[]};
  SC.list.splice(SC.list.findIndex(s=>s.id===SC.cur)+1,0,sc);
  // park() で今のシーンは保存済みなので、ここでは新しいシーンを開くだけ
  SC.cur=sc.id;undo=sc.undo;redo=sc.redo;applyScene(sc.json,currentProjectName());
  $('st').textContent='シーン「'+sc.name+'」を追加しました';bar();dirty()}
function dup(){
  if(SC_BUSY)return;const from=curSc();if(!from)return;
  park();const name=cleanName(from.name+' コピー');
  const sc={id:newId(),name,json:from.json,sig:null,undo:[],redo:[]};
  SC.list.splice(SC.list.indexOf(from)+1,0,sc);
  SC.cur=sc.id;undo=sc.undo;redo=sc.redo;applyScene(sc.json,currentProjectName());
  $('st').textContent='シーン「'+from.name+'」を複製しました';bar();dirty()}
function del(id){
  if(SC_BUSY)return;const sc=find(id||SC.cur);if(!sc)return;
  if(SC.list.length<=1){alert('シーンは最低1つ必要です。');return}
  if(!confirm('シーン「'+sc.name+'」を削除しますか?\nこのシーンの曲データは消えます(元に戻せません)。\n音エディターに渡した音は、音としてそのまま残ります。'))return;
  const i=SC.list.indexOf(sc);
  if(sc.id===SC.cur){const next=SC.list[i+1]||SC.list[i-1],name=currentProjectName();SC.list.splice(i,1);SC.cur=next.id;undo=next.undo||[];redo=next.redo||[];applyScene(next.json,name)}
  else SC.list.splice(i,1);
  $('st').textContent='シーン「'+sc.name+'」を削除しました';bar();dirty()}
function move(d){
  const i=SC.list.findIndex(s=>s.id===SC.cur),j=i+d;if(i<0||j<0||j>=SC.list.length)return;
  const t=SC.list[i];SC.list[i]=SC.list[j];SC.list[j]=t;bar();dirty()}
function rename(id){
  const sc=find(id||SC.cur),T=$('scTabs');if(!sc||!T)return;
  const b=[...T.children].find(x=>x.dataset.id===sc.id);if(!b)return;
  const inp=document.createElement('input');inp.className='sc-edit';inp.value=sc.name;inp.maxLength=40;inp.setAttribute('aria-label','シーン名');
  b.replaceChildren(inp);inp.focus();inp.select();
  let done=false;const fin=ok=>{if(done)return;done=true;if(ok){const v=cleanName(inp.value);if(v&&v!==sc.name){sc.name=v;dirty()}}bar()};
  inp.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();fin(true)}else if(e.key==='Escape'){e.preventDefault();fin(false)}};
  inp.onkeyup=e=>e.stopPropagation();inp.onclick=e=>e.stopPropagation();inp.ondblclick=e=>e.stopPropagation();inp.onblur=()=>fin(true)}

/* ---- シーンバー ---- */
function bar(){
  const T=$('scTabs');if(!T)return;
  T.textContent='';
  for(const sc of SC.list){
    const b=document.createElement('button');b.type='button';b.className='sc-tab'+(sc.id===SC.cur?' on':'');b.dataset.id=sc.id;
    b.setAttribute('role','tab');b.setAttribute('aria-selected',String(sc.id===SC.cur));
    b.title='シーン「'+sc.name+'」(ダブルクリックで名前を変更)';
    const n=document.createElement('span');n.className='sc-n';n.textContent=sc.name;
    b.innerHTML='<svg class="ic" aria-hidden="true"><use href="#i-music"/></svg>';b.append(n);
    b.onclick=()=>{if(sc.id!==SC.cur)go(sc.id)};
    b.ondblclick=()=>{if(sc.id!==SC.cur)go(sc.id);rename(sc.id)};
    T.append(b)}
  const on=T.querySelector('.sc-tab.on');if(on&&on.scrollIntoView)try{on.scrollIntoView({block:'nearest',inline:'nearest'})}catch(_){}
  const i=SC.list.findIndex(s=>s.id===SC.cur);
  const dis=(id,v)=>{const e=$(id);if(e)e.disabled=!!v};
  dis('scDel',SC.list.length<=1);dis('scL',i<=0);dis('scR',i<0||i>=SC.list.length-1);
  const c=$('scCount');if(c)c.textContent=SC.list.length+'曲'}

/* ---- 保存(.bgmnp / JSON): 今のシーンが従来どおりの本体、全シーンの一覧を "scenes" に入れる(古い版は無視して1曲として開く) ---- */
function saveText(){
  park();SC.list.forEach(s=>{if(s.id===SC.cur){s.undo=undo;s.redo=redo}});
  const cur=curSc(),base=cur?cur.json:snap();
  const ent=SC.list.map(s=>s.id===SC.cur?'{"id":'+JSON.stringify(s.id)+',"name":'+JSON.stringify(s.name)+',"cur":1}':'{"id":'+JSON.stringify(s.id)+',"name":'+JSON.stringify(s.name)+',"data":'+s.json+'}');
  return base.slice(0,-1)+',"scenes":['+ent.join(',')+']}'}
function fromFile(o){
  const had=SC.list.length>1,top=Object.assign({},o);delete top.scenes;
  const topStr=JSON.stringify(top),sc=Array.isArray(o.scenes)?o.scenes:null,list=[],used=new Set();
  const mk=(e,json)=>{let id=String(e&&e.id||'').replace(/[^\w-]/g,'').slice(0,24)||newId();while(used.has(id))id+='x';used.add(id);return{id,name:cleanName(e&&e.name)||('曲 '+(list.length+1)),json,sig:null,undo:[],redo:[]}};
  let curI=-1;
  if(sc)for(const e of sc.slice(0,50)){
    if(!e||typeof e!=='object')continue;
    if(e.cur&&curI<0){curI=list.length;list.push(mk(e,topStr))}
    else if(e.data&&e.data.v===1&&Array.isArray(e.data.tracks)&&e.data.tracks.length)list.push(mk(e,JSON.stringify(e.data)))}
  if(curI<0){list.unshift(mk({name:'曲 1'},topStr));curI=0}
  SC.list=list;SC.cur=list[curI].id;
  if(had||sc||list.length>1){undo=[];redo=[]}
  const cur=list[curI];cur.undo=undo;cur.redo=redo;
  bar();return topStr}

/* ---- 音エディターへ渡す: 曲を音(PCM)にする ---- */
function toPcm(buf,spBeat,lenBeats,bpm){
  const ch=[];for(let i=0;i<buf.numberOfChannels;i++)ch.push(buf.getChannelData(i).slice());
  const sr=buf.sampleRate,minLen=Math.min(buf.length,Math.ceil(lenBeats*60/bpm*sr));
  let last=0;for(const c of ch){for(let i=c.length-1;i>=last;i--){if(Math.abs(c[i])>1e-4){last=i;break}}}
  const n=Math.max(1,Math.min(buf.length,Math.max(minLen,last+Math.round(sr*.05))));
  return{sampleRate:sr,channels:ch.map(c=>n===c.length?c:c.slice(0,n))}}
async function waitBoot(){const t0=Date.now();while(!__bootDone&&Date.now()-t0<20000)await new Promise(r=>setTimeout(r,80))}
async function render(id,sr){
  await waitBoot();
  const fatal=m=>Object.assign(new Error(m),{fatal:true}); // 作り直しても同じ結果になる(曲側の問題)エラー。音を軽くして再挑戦しても意味がない
  const sc=find(id);if(!sc)throw fatal('その曲(シーン)が見つかりません');
  sr=+sr||44100;
  const finish=async()=>{
    const bpm=S.bpm||120,len=S.len;
    if(len*60/bpm>590)throw fatal('曲が長すぎます。音エディターは10分までの音しか扱えません');
    const warn=[];let buf;try{buf=await renderMix(sr,{silent:true,warn})}catch(e){if(e&&e.cancel)throw fatal(e.message==='書き出す音符がありません'?'この曲には音符がありません。先に作曲エディターで音符を置いてください':e.message);throw e}
    const th=thumbOf(JSON.parse(snap()));
    return{id:sc.id,name:sc.name,sig:sigOfLive(),th,pcm:toPcm(buf,0,len,bpm),warn:warn.join(' / ')}};
  if(id===SC.cur){syncBuf();return await finish()}
  if(SC_BUSY)throw fatal('別の曲を変換中です。終わってからもう一度お試しください');
  // 表示していないシーンは、いったん差し替えて書き出し、終わったら必ず元に戻す(変換中は画面を操作できないようにする)
  SC_BUSY=true;const ov=$('scBusy');if(ov)ov.hidden=false;
  const keep={S,sel,EP,bufObj,NC,AC,ADC,selNote,sSel,EA,EQ,eaId,eqId};
  try{
    try{stop(true)}catch(_){}
    syncBuf();
    S=JSON.parse(sc.json);normS();sel=Math.max(0,Math.min(sel,S.tracks.length-1));NC=null;AC=null;ADC=new Map();
    try{await loadAudioFiles()}catch(_){}
    return await finish()
  }finally{
    S=keep.S;sel=keep.sel;EP=keep.EP;bufObj=keep.bufObj;NC=null;AC=null;ADC=new Map();selNote=keep.selNote;sSel=keep.sSel;EA=keep.EA;EQ=keep.EQ;eaId=keep.eaId;eqId=keep.eqId;
    SC_BUSY=false;if(ov)ov.hidden=true;try{draw()}catch(_){}}}
function info(){
  return SC.list.map(s=>{
    let bpm=0,len=0;
    if(s.id===SC.cur){bpm=S.bpm;len=S.len}else{try{const o=JSON.parse(s.json);bpm=o.bpm;len=o.len}catch(_){}}
    return{id:s.id,name:s.name,sig:sigOf(s),bpm,bars:Math.round((len||0)/4),cur:s.id===SC.cur}})}

/* ---- 親ページ(EditorS)との通信 ---- */
const post=(type,extra,transfer)=>{try{if(window.parent&&window.parent!==window)window.parent.postMessage(Object.assign({ns:NS,v:1,type},extra||{}),'*',transfer||[])}catch(_){}};
const RPC={
  list:()=>info(),
  go:a=>{if(!find(a.id))throw Error('その曲(シーン)が見つかりません');if(a.id!==SC.cur)go(a.id);return true},
  // 変換中は1秒ごとに「動いています」と親へ知らせる(長い曲でも、止まったと誤判定されて途中で打ち切られないように)
  render:async(a,m)=>{const t0=Date.now(),hb=setInterval(()=>post('rpc-progress',{id:m.id,sec:Math.round((Date.now()-t0)/1000)}),1000);
    try{const r=await render(a.id,a.sr);return{value:r,transfer:r.pcm.channels.map(c=>c.buffer)}}finally{clearInterval(hb)}},
  // サイト内の保存スペース用: 作曲エディターの曲(全シーン)を文字にして渡す / 文字から復元する
  saveText:()=>window.__SC.saveText(),
  loadText:async a=>{await waitBoot();const o=JSON.parse(a.text);pushUndo();bgmProjectHandle=null;restore(window.__SC.fromFile(o));try{await loadAudioFiles()}catch(_){}try{await libEnsureForProject()}catch(_){}return true},
  ping:()=>true};
addEventListener('message',async e=>{
  if(e.source!==window.parent||window.parent===window)return;
  const m=e.data;if(!m||typeof m!=='object'||m.ns!==NS||m.v!==1||m.type!=='rpc')return;
  const reply=(ok,value,transfer)=>post('rpc-result',{id:m.id,ok,value:ok?value:undefined,error:ok?undefined:String(value&&value.message||value),fatal:ok?undefined:!!(value&&value.fatal)},transfer);
  try{const f=RPC[m.method];if(!f)throw Error('未対応の呼び出しです');const r=await f(m.args||{},m);
    if(r&&r.transfer)reply(true,r.value,r.transfer);else reply(true,r)}
  catch(err){reply(false,err)}});

/* ---- 初期化 ---- */
function init(){
  const first={id:newId(),name:'曲 1',json:null,sig:null,undo:undo,redo:redo};
  SC.list=[first];SC.cur=first.id;first.json=snap();
  const nav=$('scbar');
  if(EMBED_AUTO||RP_EMBED){if(nav)nav.hidden=true;return}
  const on=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  on('scAdd',add);on('scDup',dup);on('scDel',()=>del());on('scRen',()=>rename());on('scL',()=>move(-1));on('scR',()=>move(1));
  on('scSend',()=>{const sc=curSc();if(sc)post('send-song',{id:sc.id})});
  bar()}
window.__SC={list:()=>SC.list.map(s=>({id:s.id,name:s.name,cur:s.id===SC.cur})),info,add,dup,del,go,rename,move,saveText,fromFile,render,sig:()=>sigOfLive(),get state(){return SC}};
init();
})();
;
;

/* ソングエディターのトラック名の欄は、右端をドラッグして幅を変えられる(ダブルクリックで元の幅) */
(()=>{
  const sgh=document.getElementById('sgh'),rc=document.getElementById('rc');if(!sgh||!rc)return;
  const KEY='bgm_sgh_w',grip=document.createElement('div');grip.id='sghGrip';grip.title='ドラッグでトラック欄の幅を変更';sgh.appendChild(grip);
  const set=w=>{if(w)rc.style.setProperty('--sgh-user',w+'px');else rc.style.removeProperty('--sgh-user');dispatchEvent(new Event('resize'))};
  try{const w=+localStorage.getItem(KEY);if(w>=120&&w<=420)set(w)}catch(_){}
  let st=null;
  grip.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();grip.setPointerCapture(e.pointerId);st={x:e.clientX,w:sgh.offsetWidth,now:0}});
  grip.addEventListener('pointermove',e=>{if(!st)return;st.now=Math.round(Math.max(120,Math.min(420,st.w+e.clientX-st.x)));set(st.now)});
  const end=()=>{if(st&&st.now){try{localStorage.setItem(KEY,st.now)}catch(_){}}st=null};
  grip.addEventListener('pointerup',end);grip.addEventListener('pointercancel',end);
  grip.addEventListener('dblclick',()=>{set(0);try{localStorage.removeItem(KEY)}catch(_){}});
})();

/* ================================================================
   曲ファイルのジャケット。S.cover に画像(data URL)を持つので、.bgmnp / JSON の保存と読み込みにそのまま含まれる。
   取得元は「画像ファイル」と「コスチュームエディター」(親ページに postMessage で頼む)。
   ================================================================ */
(()=>{
  const btn=document.getElementById('jkBtn');if(!btn)return;
  const MAX=512,embedded=window.parent!==window;
  const ok=v=>typeof v==='string'&&v.startsWith('data:image/');
  const el=(tag,props,...kids)=>{const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e};
  const dlg=el('dialog',{id:'jkDlg'}),view=el('div',{className:'jk-view'}),msg=el('p',{className:'jk-msg'}),list=el('div',{className:'jk-list'});
  const file=el('input',{type:'file',accept:'image/*',hidden:true});
  const b=(text,fn)=>el('button',{type:'button',className:'ib lbl',textContent:text,onclick:fn});
  const fromCostume=b('コスチュームから選ぶ',()=>{list.textContent='';msg.textContent='一覧を取得中…';ask('jk-list')});
  fromCostume.hidden=!embedded;
  const remove=b('外す',()=>set(null));
  dlg.append(el('h3',{textContent:'ジャケット'}),view,el('div',{className:'jk-row'},b('画像を読み込む',()=>file.click()),fromCostume,remove,b('閉じる',()=>dlg.close())),msg,list,file);
  document.body.append(dlg);
  for(const t of ['keydown','keyup'])dlg.addEventListener(t,e=>e.stopPropagation());
  window.jkSync=()=>{
    const src=ok(S.cover)?S.cover:null;
    for(const [box,empty] of [[btn,'♪'],[view,'ジャケットなし']])box.replaceChildren(src?el('img',{src,alt:'ジャケット'}):el('span',{textContent:empty}));
    remove.disabled=!src;
  };
  function set(url){
    if((S.cover||null)===url)return;
    pushUndo();if(url)S.cover=url;else delete S.cover;
    window.jkSync();dirty();msg.textContent=url?'設定しました。プロジェクトを保存するとファイルに入ります':'外しました';
  }
  async function use(blob){
    const u=URL.createObjectURL(blob);
    try{
      const img=new Image();img.src=u;await img.decode();
      const w=img.naturalWidth||MAX,h=img.naturalHeight||MAX;
      let k=MAX/Math.max(w,h);const pixel=k>=2;if(k>1)k=pixel?Math.floor(k):1; // 小さいドット絵は整数倍でくっきり拡大
      const c=el('canvas',{width:Math.max(1,Math.round(w*k)),height:Math.max(1,Math.round(h*k))}),x=c.getContext('2d');
      x.imageSmoothingEnabled=!pixel;x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);
      let url=c.toDataURL('image/png');
      if(url.length>400000){x.globalCompositeOperation='destination-over';x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);url=c.toDataURL('image/jpeg',.88)} // 大きい写真は軽くする
      set(url);
    }catch(_){msg.textContent='画像を読み込めませんでした'}
    finally{URL.revokeObjectURL(u)}
  }
  file.onchange=()=>{const f=file.files[0];file.value='';if(f)use(f)};
  const ask=(type,extra)=>window.parent.postMessage({ns:'editors-composer',v:1,type,...extra},'*');
  addEventListener('message',e=>{
    const m=e.data;if(!embedded||e.source!==window.parent||!m||m.ns!=='editors-composer'||m.v!==1)return;
    if(m.type==='jk-list'){
      list.textContent='';msg.textContent=m.error||(m.list.length?'使うコスチュームを押してください':'コスチュームがありません');
      for(const s of m.list||[]){
        list.append(el('h4',{textContent:s.name}));
        for(const c of s.costumes)list.append(b(c.name,()=>{msg.textContent='取り込み中…';ask('jk-get',{i:s.i,j:c.j})}));
      }
    }else if(m.type==='jk-asset'){
      if(m.error){msg.textContent=m.error;return}
      list.textContent='';use(new Blob([m.data],{type:m.ext==='svg'?'image/svg+xml':'image/png'}));
    }
  });
  btn.onclick=()=>{msg.textContent='';list.textContent='';window.jkSync();dlg.showModal()};
  window.jkSync();
})();

/* ================================================================
   「たまに音が鳴らなくなる」対策(自動で復帰する)
   ================================================================ */
(()=>{
  const live=()=>ctx&&!(window.OfflineAudioContext&&ctx instanceof OfflineAudioContext); // 書き出し中は触らない
  // 1) ブラウザや端末が音声を止めたままのとき: 次の操作で再開する
  const wake=()=>{if(live()&&ctx.state!=='running')ctx.resume().catch(()=>{})};
  for(const t of ['pointerdown','touchend','keydown'])addEventListener(t,wake,true);
  addEventListener('focus',wake);document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake()});
  // 音声の土台(AudioContext)ごと作り直す。再読み込みと同じ効果で、曲のデータはそのまま
  window.resetAudio=()=>{
    if(!live())return;
    if(playing)pause(false,true);if(RP.playing)rollHalt(false,true);
    const old=ctx;clearTimeout(FLT);FLT=0;LIVEV.clear();ASRC.clear();
    ctx=new (window.AudioContext||window.webkitAudioContext)();CH=new WeakMap();FXN=new WeakMap();AG=new WeakMap();
    master=ctx.createGain();master.gain.value=S.master==null?.8:S.master;MCH=mkMasterChain(ctx,master);setMasterMode(MCH,S.mcmp);an=ctx.createAnalyser();MCH.cm.connect(an);
    ctx.resume().catch(()=>{});ensureWL(ctx).then(rebuildAll).catch(()=>{});
    old.close().catch(()=>{});
  };
  const fix=document.getElementById('fixSound');
  if(fix)fix.onclick=()=>{if(ctx)resetAudio();else initAudio();$('st').textContent='音声を作り直しました'};
  const buf=new Float32Array(256);let last=-1,lastCtx=null,bad=0;
  setInterval(async()=>{
    if(!live()||document.hidden||ctx.state!=='running'||!an){last=-1;return}
    // 2) 「再生中」扱いなのに時計が進まない(出力機器の切り替え後など): 一度止めて開き直す
    const now=ctx.currentTime;
    if(lastCtx===ctx&&now===last){resetAudio();last=-1;return}
    last=now;lastCtx=ctx;
    // 3) エフェクト等が壊れた値(NaN)を出すと、出力全体がずっと無音になる: 仕上げ段とエフェクトを作り直す
    an.getFloatTimeDomainData(buf);
    if(buf.some(v=>!Number.isFinite(v))){
      try{master.disconnect();MCH.pre.disconnect();MCH.cm.disconnect();MCH=mkMasterChain(ctx,master);setMasterMode(MCH,S.mcmp);MCH.cm.connect(an);flushFx()}catch(e){console.warn('audio recover',e)}
      if(++bad>1){bad=0;resetAudio();return}
      console.warn('audio: 壊れた出力を作り直しました');
    }
  },1000);
})();
