/* ボーカルエディター: フォルマント合成の歌声 + 歌詞中心の編集画面 */
let VN=null; // いま発音する音符(歌詞 ly / 直前の音程 gl)
(()=>{
const ROW=['あかさたなはまやらわがざだばぱ','いきしちにひみ り ぎじぢびぴ','うくすつぬふむゆる ぐずづぶぷ','えけせてねへめ れ げぜでべぺ','おこそとのほもよろをごぞどぼぽ'];
const CON=['','k','s','t','n','h','m','y','r','w','g','z','d','b','p'];
const F={a:[800,1200,2800],i:[300,2300,3000],u:[350,1300,2400],e:[500,1900,2600],o:[500,850,2600],n:[250,1100,2400]};
const hira=s=>s.replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
function parse(k){k=hira(k||'ら').replace(/ぢ/g,'じ').replace(/づ/g,'ず').replace(/ゔ/g,'ぶ');const c0=k[0],c=k[k.length-1];if(c0==='ん')return['','n'];
 const sm='ぁぃぅぇぉ'.indexOf(c),ya='ゃゅょ'.indexOf(c);
 for(let v=0;v<5;v++){const i=ROW[v].indexOf(c0);if(i<0)continue;let cn=CON[i],vw='aiueo'[v];
  if(c0==='し')cn='sh';if(c0==='ち')cn='ch';if(c0==='つ')cn='ts';if(c0==='ふ')cn='f';if(c0==='じ')cn='j';
  if(k.length>1&&sm>=0)vw='aiueo'[sm];if(k.length>1&&ya>=0){vw='auo'[ya];if(!['sh','ch','j'].includes(cn))cn+='y'}
  return[cn,vw]}
 return['','a']}
let lastV='a';
/* 声の種類: f=フォルマント倍率 tilt=倍音の減り方(大きいほど柔らかい) lp=高域の上限 oct=選んだ時の初期オクターブ */
const VT={std:{n:'標準',f:1,tilt:1.12,lp:8500,rate:5.6,vib:1,br:0,oct:0,h1:.1,q:1,f4:3600,jit:1},
 male:{n:'男性',f:.88,tilt:.95,lp:4200,rate:5.2,vib:1,br:0,oct:-1,h1:-.1,q:1.1,f4:3300,jit:1.1},
 female:{n:'女性',f:1.15,tilt:1.25,lp:7500,rate:5.8,vib:1.1,br:.015,oct:0,h1:.35,q:.92,f4:4100,jit:.9},
 child:{n:'子供',f:1.34,tilt:1.1,lp:9500,rate:6.3,vib:.5,br:.008,oct:0,h1:.2,q:.8,f4:4500,jit:1.25}};
const HUMAN=1; // 人間らしい揺れの強さ(0で無し、2で2倍)
const CSTEP=1/16; // 曲線の1点ぶんの拍数
const waves=new WeakMap(); // 書き出し用の別AudioContextでも使えるようにctxごとに作る
function srcWave(tilt,h1){let m=waves.get(ctx);if(!m)waves.set(ctx,m={});const key=tilt+'/'+h1;if(!m[key]){const im=new Float32Array(128);for(let i=1;i<128;i++)im[i]=1/Math.pow(i,tilt)*(i>40?40/i:1);im[1]*=1+h1;im[2]*=1-h1*.3;m[key]=ctx.createPeriodicWave(new Float32Array(128),im)}return m[key]}
window.vocalVoice=function(t,p,v,when,dur){
 const k=(VN&&VN.ly)||'ら';if(k==='っ')return;
 let[c,vw]=k==='ー'?['',(VN&&VN.hv)||lastV]:VN&&VN.lv?['',VN.lv]/* おう・えい は長音 */:parse(k);lastV=vw;
 const mn=!c&&vw==='n'; // 「ん」は鼻音。口の閉じ方は次の子音で決まる(VN.nx)
 const nx=(VN&&VN.nx)||'',mF=/^[mpb]/.test(nx)?[1000,.07]:/^(n|t|d|ts|ch|z|j|r)/.test(nx)?[1400,.09]:/^[kg]/.test(nx)?[1900,.11]:[1100,.22],FV=mn?[270,mF[0],2300]:F[vw];
 const o=Object.assign({type:'std',oct:0,size:1,vib:20,breath:.04,clear:.6},t.voc),vt=VT[o.type]||VT.std,shift=12*o.oct,hz=m=>440*Math.pow(2,(m+shift-69)/12);
 o.size*=vt.f;o.vib*=vt.vib;o.breath+=vt.br;
 const cv=(VN&&VN.cv)||{},step=CSTEP*spb(),lim=(a)=>Math.max(-1,Math.min(1,a));
 // 曲線(1/16拍ごとの値)をAudioParamへ予約する
 const auto=(par,a,fn)=>{par.setValueAtTime(fn(a[0]||0),when);for(let i=1;i<a.length;i++)par.linearRampToValueAtTime(fn(a[i]||0),when+i*step)};
 const end=when+Math.max(.08,dur),devo=VN&&VN.fin&&c==='s'&&vw==='u'&&dur<=.3 /* 「です・ます」の語尾は声を弱める */,amp=v/127*.55*({a:1,i:.86,u:.84,e:.94,o:.95}[vw]||.9),va=amp*(devo?.3:1) /* va=声の大きさ */,src=ctx.createOscillator(),env=ctx.createGain();
 if(vt.tilt)src.setPeriodicWave(srcWave(vt.tilt,vt.h1));else src.type='sawtooth';src.frequency.setValueAtTime(hz(VN&&VN.gl!=null?VN.gl:p-.4*HUMAN),when) /* 歌い出しは少し下からしゃくる */;const po=o.porta==null?.06:o.porta,jump=VN&&VN.gl!=null?p-VN.gl:0,over=Math.sign(jump)*Math.min(.25,Math.abs(jump)*.05)*HUMAN;src.frequency.exponentialRampToValueAtTime(hz(p+over),when+po);if(over)src.frequency.exponentialRampToValueAtTime(hz(p),when+po+.09);
 if(VN&&VN.fin&&dur<=.45){src.frequency.setValueAtTime(hz(p),when+Math.max(po+.1,dur*.6));src.frequency.linearRampToValueAtTime(hz(p-.35*HUMAN),end)} // 短い言い終わりは少し下げる
 bindPb(t,src.detune,src);if(PC)applyDet(src.detune,when,PC);
 const lfo=ctx.createOscillator(),ld=ctx.createGain();lfo.frequency.value=vt.rate;ld.gain.setValueAtTime(0,when);const vd=k==='ー'?.08:.25;ld.gain.setValueAtTime(0,when+vd);ld.gain.linearRampToValueAtTime(o.vib*Math.max(.35,Math.min(1,dur/.6)),when+vd+.3);lfo.connect(ld);const vm=ctx.createGain();ld.connect(vm);vm.connect(src.detune);if(cv.vib)auto(vm.gain,cv.vib,v=>v>0?1+3*lim(v):1+lim(v));
 // ゆっくりした不規則な揺れ: 音程・ビブラートの速さ・声量・口の形
 const wob=(hzv,amt,par)=>{const n=ctx.createBufferSource(),f=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=whiteNoise();n.loop=true;f.type='lowpass';f.frequency.value=hzv;g.gain.value=amt*HUMAN;n.connect(f);f.connect(g);g.connect(par);n.start(when,Math.random()*2);n.stop(Math.max(end,when+.3)+.3);return g};
 wob(7,550*vt.jit*Math.max(.7,Math.min(1.2,1.3-(p+shift-48)/80)),src.detune);wob(3,40,lfo.frequency);const shim=ctx.createGain();wob(18,2.2,shim.gain);const form=ctx.createGain();form.gain.value=1;wob(5,1500,form);
 if(dur>.6){shim.gain.setValueAtTime(.93,when);shim.gain.linearRampToValueAtTime(1.05,when+dur*.55);shim.gain.linearRampToValueAtTime(.92,when+dur)}
 let pit=null;if(cv.pit){pit=ctx.createConstantSource();auto(pit.offset,cv.pit,v=>v*100);pit.connect(src.detune)}
 const cl=o.clear,cb=/.y$/.test(c)?c[0]:c,pal=cb!==c,vg=/^[gdb]$/.test(cb);
 const LOC={r:[350,1600,2600,3500],n:[280,1700,2700,3600],m:[250,1000,2200,3000],p:[300,750,2000,3200],b:[300,750,2000,3200],t:[350,1850,2900,3700],d:[350,1850,2900,3700],k:[300,vw==='i'||vw==='e'?2500:1500,2200,3500],g:[300,vw==='i'||vw==='e'?2500:1500,2200,3500]};
 /* か行・が行: か行の無声音は声が出る時点で口の形がほぼ母音。低いF1から声を動かすと「クヮ」のように w が混じる。が行も短く移し、きゃ行・ぎゃ行は「い」の形から始める */
 /* 拗音(きゃ・しゃ等)専用: 「い」を挟まず、口の上側に寄せた形からすぐ母音へ滑らせる */
 const sib=/^(sh|ch|j)$/.test(c)&&vw!=='i',yo=pal||sib,PF=[F.i[0]*1.15,F[vw][1]+(2250-F[vw][1])*(sib?.45:.8),2900,3500];
 const kk=cb==='k',gg=cb==='g' /* きゃ行・ぎゃ行も含む */,py=pal&&!/^[nmr]$/.test(cb) /* 子音のあと短く「い」の形を聞かせてから母音へ */,tt=c==='t',from=yo?PF:kk?[0,F[vw][1]*1.1]:gg?[F[vw][0]*.75,F[vw][1]*1.15]:tt?[0,F[vw][1]*1.08]:LOC[cb]||(c.endsWith('y')?F.i:c==='w'?F.u:null),on=when+(kk?.032+.01*cl:/^(s|sh|t|ch|ts|h|f|p)/.test(c)?.06+.02*cl:(c==='z'||c==='j')?.07:(cb==='n'||cb==='m')?(VN&&VN.an?0:.03*cl):vg?.045:0)+(c==='ts'||c==='ch'?.02:0);
 const legIn=!c&&VN&&VN.pv,legOut=VN&&VN.lg,art=cv.art?lim(cv.art[0]||0):0,pf=legIn?F[VN.pv]:null;
 const nas=cb==='n'||cb==='m',hold=pal&&!nas&&cb!=='r'?0:sib?0:pal&&nas?.075:kk||gg||tt?0:cb==='r'?.028:VN&&VN.an?.035:cb==='m'?.06:nas?.065:.025,glide=yo?hold+(sib?.05:.07):kk?.02:gg?.025:tt?.015:(cb==='r'?.065:cb==='m'?.09:nas?.125:.08-.03*cl); // yo: 拗音の移り時間
 // 高い声はF1が基本周波数より下にならないようにして、音がやせるのを防ぐ
 const out=ctx.createGain();if(cv.dyn)auto(out.gain,cv.dyn,v=>1+lim(v));let tail=out;
 const eq=(type,f,a,db)=>{const n=ctx.createBiquadFilter();n.type=type;n.frequency.value=f;if(type==='peaking')n.Q.value=1;auto(n.gain,a,v=>db*lim(v));tail.connect(n);tail=n};
 if(cv.ten){eq('peaking',2900*o.size,cv.ten,11);eq('peaking',hz(p),cv.ten,-5)}
 if(cv.thk)eq('lowshelf',500,cv.thk,9);
 if(cv.rou){const r=(par,amt)=>{const g=wob(90,0,par);auto(g.gain,cv.rou,v=>amt*Math.max(0,lim(v)))};r(src.detune,800);r(shim.gain,4)}
 if(cv.bri){const h=ctx.createBiquadFilter();h.type='highshelf';h.frequency.value=1800;auto(h.gain,cv.bri,v=>14*lim(v));tail.connect(h);tail=h}
 if(mn){const z=ctx.createBiquadFilter();z.type='peaking';z.frequency.value=800*o.size;z.Q.value=1.4;z.gain.value=-10;tail.connect(z);tail=z} // 鼻音の谷
 if(vt.lp){const l=ctx.createBiquadFilter();l.type='lowpass';l.frequency.value=vt.lp;tail.connect(l);tail=l}tail.connect(chIn(t));
 [...FV,vt.f4].forEach((f,i)=>{if(!i&&vt.tilt)f=Math.max(f,hz(p)*1.05/o.size);const b=ctx.createBiquadFilter(),g=ctx.createGain();b.type='bandpass';b.Q.value=[7,11,13,12][i]*(1+.25*cl)*vt.q;
  b.frequency.setValueAtTime(((from||pf||FV)[i]||f)*o.size,when);if(pal&&cb==='m'&&from[i]){const m=LOC.m[i]*o.size;b.frequency.setValueAtTime(m,when);b.frequency.setValueAtTime(m,on+hold-.022);b.frequency.linearRampToValueAtTime(from[i]*o.size,on+hold)} /* みゃ: 唇を閉じた響きから始める */ b.frequency.setValueAtTime(((from||pf||FV)[i]||f)*o.size,on+hold);if(yo&&from[i]){const a=from[i];b.frequency.linearRampToValueAtTime((a+(f-a)*(i?.3:.6))*o.size,on+hold+(glide-hold)*.45)} b.frequency.linearRampToValueAtTime(f*o.size,on+(pf?.09:glide));
  const gv=[3,2*(1+.6*cl),1+1.4*cl,1.2*cl][i];g.gain.setValueAtTime(gv*(nas&&(cb==='n'||i)?.12:1),when);if(mn){const m=[1.2,mF[1],.25,.15][i];g.gain.setValueAtTime(pf?gv:gv*m,when);if(pf)g.gain.linearRampToValueAtTime(gv*m,when+.07)}if(nas){g.gain.setValueAtTime(gv*(cb==='n'||i?.12:1),on+hold);g.gain.linearRampToValueAtTime(gv,on+hold+.015)}src.connect(b);b.connect(g);g.connect(env);form.connect(b.detune);if(cv.gen)auto(b.detune,cv.gen,v=>-500*lim(v))});
 env.gain.setValueAtTime(0,when);env.gain.setValueAtTime(0,on);env.gain.linearRampToValueAtTime(va*(nas||cb==='r'?.5:1),on+(legIn?.045:kk||yo?.012:.025-.012*cl));
 if(nas)env.gain.setValueAtTime(va*.5,on+hold);env.gain.linearRampToValueAtTime(va,on+(nas?hold+.02:legIn?.046:kk||yo?.035:.09-.04*cl));if(cb==='r'){const G=env.gain;G.cancelScheduledValues(on+.001);G.linearRampToValueAtTime(va*.55,on+.012);G.linearRampToValueAtTime(va*((yo?.15:.3)-(yo?.1:.2)*art),on+.022);G.setValueAtTime(va*((yo?.15:.3)-(yo?.1:.2)*art),on+.03);G.linearRampToValueAtTime(va,on+.05)}
 const rl=legOut?Math.max(on+.1,end-.01):Math.max(on+.14,end-.03-.02*cl);env.gain.setValueAtTime(va,rl);env.gain.linearRampToValueAtTime(0,rl+(legOut?.045:.06-.025*cl));if(mn){const lp=ctx.createBiquadFilter(),h=ctx.createGain();lp.type='lowpass';lp.frequency.value=380*o.size;h.gain.setValueAtTime(pf?0:.5,when);h.gain.linearRampToValueAtTime(.5,when+.07);src.connect(lp);lp.connect(h);h.connect(env)}env.connect(shim);shim.connect(out);
 const stopAt=Math.max(end,on+.14)+.08;for(const n of[src,lfo,pit])if(n){n.start(when);n.stop(stopAt)}liveVoice(src,env);
 const noise=(f,q,lv,at,len)=>{const n=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain();n.buffer=whiteNoise();b.type='bandpass';b.frequency.value=f;b.Q.value=q;
  g.gain.setValueAtTime(0,when);g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(amp*lv,at+(kk||yo?.0015:.008));g.gain.linearRampToValueAtTime(0,at+len);n.connect(b);b.connect(g);g.connect(chIn(t));n.start(at);n.stop(at+len+.02);liveVoice(n,g)};
 const N={k:[pal?3000:{a:1600,i:3200,u:1400,e:2300,o:1000}[vw]||1600,1.8,1.3,.024],g:[1500,3,.8,.03],s:[6500,3,.7,.09],z:[5500,1.2,1.5,.09],sh:[3200,2,.8,.09],j:[3000,1.5,1.2,.09],t:[5200,1,.55,.013],d:[2500,1,.6,.02],ch:[3300,2,.8,.07],ts:[5500,2,.72,.07],h:[pal?2800:F[vw][1],pal?2.5:1,pal?1.3:.6,.07],f:[1400,.7,.5,.07],p:[900,1,1.2,.025],b:[600,1,.9,.02]};
 /* さ行の s: 低い成分が漏れて急に鳴ると th に聞こえるので、低域を削り、ゆるく立ち上げて母音の直前で切る */
 // ひゃ・しゃ・ちゃ・じゃ は、続く息の音が子音の手がかり。[低域を削る位置, 中心, 大きさ, 始まり]
 const fr=c==='s'?[4300,6500,.16,0]:yo&&{sh:[2000,3200,.2,0],ch:[2200,3400,.2,.022],j:[2000,3100,.13,.014],hy:[1900,2900,.11,0]}[c];
 if(fr){const t0=when+fr[3],n=ctx.createBufferSource(),h1=ctx.createBiquadFilter(),h2=ctx.createBiquadFilter(),pk=ctx.createBiquadFilter(),g=ctx.createGain(),lv=amp*fr[2]*(1+.4*cl)*(1+.7*art);
  n.buffer=whiteNoise();n.loop=true;for(const h of[h1,h2]){h.type='highpass';h.frequency.value=fr[0]*Math.sqrt(o.size);h.Q.value=0}pk.type='peaking';pk.frequency.value=fr[1]*o.size;pk.Q.value=1.4;pk.gain.value=8;
  g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(lv*.55,t0+(c==='s'?.025:.015));g.gain.linearRampToValueAtTime(lv,t0+(c==='s'?.05:.035));g.gain.setValueAtTime(lv,on-.012);g.gain.linearRampToValueAtTime(0,on+.014);
  n.connect(h1);h1.connect(h2);h2.connect(pk);pk.connect(g);g.connect(chIn(t));n.start(t0);n.stop(on+.03);liveVoice(n,g)}
 // 拗音の破裂: ぎゃ・びゃ・ぴゃ・ちゃ・じゃ は短く鋭い音を先頭に置く
 const YB={gy:[2800,1.8,1.4,.024],by:[900,1,1.7,.022],py:[1300,1,2,.026],ch:[3800,1.5,1.3,.016],j:[3200,1.5,1,.016]};
 const x=(yo&&YB[c])||(fr?null:N[c]||N[cb]);if(x)noise(x[0]*o.size,x[1],x[2]*(1+1.2*cl)*(kk?.7:1)*(1+.7*art),when+(c==='ts'||(c==='ch'&&!yo)?.025:0),x[3]*(1+.3*cl));
  // か行: 短く鋭い破裂音を主役にし、声が出るまでは弱い息だけでつなぐ(息が強いとは行、完全な無音だと「ク・ア」に聞こえる)
 if(kk){noise((pal?PF:F[vw])[1]*o.size,5,.55,when+.016,on-when);noise((pal?PF:F[vw])[2]*o.size,7,.3,when+.016,on-when-.004)}
 if(nas){const lp=ctx.createBiquadFilter(),h=ctx.createGain();lp.type='lowpass';lp.frequency.value=cb==='m'?350:450;h.gain.setValueAtTime(0,when);h.gain.linearRampToValueAtTime(amp*(yo?.85:.55),on+.015);h.gain.setValueAtTime(amp*(yo?.85:.55),on+hold);h.gain.linearRampToValueAtTime(0,on+hold+.025);src.connect(lp);lp.connect(h);h.connect(chIn(t))}
 if(c==='z'||c==='j'||vg){const lp=ctx.createBiquadFilter(),h=ctx.createGain();lp.type='lowpass';lp.frequency.value=400;h.gain.setValueAtTime(0,when);h.gain.linearRampToValueAtTime(amp*.35,when+.012);h.gain.setValueAtTime(amp*.35,on);h.gain.linearRampToValueAtTime(0,on+.02);src.connect(lp);lp.connect(h);h.connect(chIn(t))}
 if(cv.bre){const n=ctx.createBufferSource(),b=ctx.createBiquadFilter(),g=ctx.createGain(),m=ctx.createGain(),len=Math.max(.1,end-on);n.buffer=whiteNoise();n.loop=true;b.type='bandpass';b.frequency.value=3000;b.Q.value=.6;
  auto(m.gain,cv.bre,v=>amp*Math.max(0,o.breath+.3*lim(v)));g.gain.setValueAtTime(0,when);g.gain.setValueAtTime(0,on);g.gain.linearRampToValueAtTime(1,on+.02);g.gain.setValueAtTime(1,on+len-.02);g.gain.linearRampToValueAtTime(0,on+len);n.connect(b);b.connect(m);m.connect(g);g.connect(out);n.start(on);n.stop(on+len+.02);liveVoice(n,g)}
 else if(o.breath>0){const n=ctx.createBufferSource(),g=ctx.createGain(),len=Math.max(.1,end-on);n.buffer=whiteNoise();n.loop=true;
  for(const f of[F[vw][1],F[vw][2]]){const b=ctx.createBiquadFilter();b.type='bandpass';b.frequency.value=f*o.size;b.Q.value=1.5;n.connect(b);b.connect(g)}
  const a=amp*o.breath;g.gain.setValueAtTime(0,when);g.gain.setValueAtTime(0,on);g.gain.linearRampToValueAtTime(a*(legIn?.6:1.3),on+.02);g.gain.linearRampToValueAtTime(a*.6,on+len*.6);g.gain.linearRampToValueAtTime(0,on+len);g.connect(out);n.start(on);n.stop(on+len+.02);liveVoice(n,g)}
};
/* ---- 読み解析 ---- */
const DIC={今日:'きょう',学校:'がっこう',行く:'いく',明日:'あした',昨日:'きのう',私:'わたし',僕:'ぼく',君:'きみ',空:'そら',夢:'ゆめ',愛:'あい',恋:'こい',心:'こころ',声:'こえ',歌:'うた',花:'はな',風:'かぜ',雨:'あめ',星:'ほし',月:'つき',海:'うみ',光:'ひかり',未来:'みらい',世界:'せかい',言葉:'ことば',涙:'なみだ',笑顔:'えがお',季節:'きせつ'};
let tok=null,loading=null;
function loadTok(){return loading||(loading=new Promise(res=>{const base='https://cdn.jsdelivr.net/npm/kuromoji@0.1.2/',s=document.createElement('script');
 s.src=base+'build/kuromoji.js';s.onerror=()=>{loading=null;res()};s.onload=()=>{const op=XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open=function(m,u,...a){return op.call(this,m,String(u).replace(/^https:\/(?!\/)/,'https://'),...a)}; // kuromojiがURLの//を潰すのを直す
  kuromoji.builder({dicPath:base+'dict/'}).build((e,t)=>{XMLHttpRequest.prototype.open=op;if(!e)tok=t;else loading=null;res()})};document.head.appendChild(s)}))}
async function analyze(text){ // 「漢字(よみ)」の指定が最優先
 const out=[],re=/([一-龠々]+)[(（]([ぁ-ゖァ-ヶー]+)[)）]/g;let last=0,m;
 if(/[一-龠々]/.test(text.replace(re,'')))await loadTok();
 const plain=s=>{if(!s)return;if(tok){for(const t of tok.tokenize(s))out.push({w:t.surface_form,r:hira(t.pronunciation&&t.pronunciation!=='*'?t.pronunciation:t.surface_form)});return}
  const keys=Object.keys(DIC).join('|');for(const w of s.match(new RegExp(keys+'|[一-龠々]|[ぁ-ゖァ-ヶー]+|[^一-龠々ぁ-ゖァ-ヶー]+','g'))||[])out.push({w,r:DIC[w]||hira(w)})};
 while((m=re.exec(text))){plain(text.slice(last,m.index));out.push({w:m[1],r:hira(m[2])});last=re.lastIndex}plain(text.slice(last));
 out.forEach(x=>x.r=x.r.replace(/^(こんにち|こんばん)は/,'$1わ')); // 挨拶の「は」は「わ」と読む
 return out.filter(x=>/[ぁ-ゖー一-龠々]/.test(x.r))}
const mora=r=>r.match(/[ぁ-ゖ][ぁぃぅぇぉゃゅょ]?|ー/g)||[];
/* ---- 画面(ボーカル専用ピアノロール + 調整曲線) ---- */
const PR={ // key:[名前, 上限(±), 表示単位]
 pit:['ピッチ',3,'半音'],dyn:['音量',1,''],vib:['ビブラート',1,''],bre:['息',1,''],gen:['ジェンダー',1,''],bri:['明るさ',1,''],
 ten:['張り',1,''],rou:['かすれ',1,''],thk:['太さ',1,''],art:['発音の強さ',1,'']};
const LO=36,HI=96,RH=18,KW=40,HH=18,SNP=.25;
let P,T,sel=-1,tool='edit',par='pit',ppb=72,drag=null,playT=null,raf=0,lastTap=0,cv,lc,sc;
const el=document.createElement('div');el.id='vocalEd';el.hidden=true;
const btns=(at,list,cur)=>list.map(([k,n])=>`<button data-${at}="${k}" class="${k===cur?'act':''}">${n}</button>`).join('');
el.innerHTML=`<style>#vocalEd{position:fixed;inset:0;z-index:9000;background:var(--bg,#f6f4fb);color:var(--fg,#333);overflow:auto;padding:8px}#vocalEd[hidden]{display:none}
#vocalEd button,#vocalEd textarea{font:inherit;min-height:36px;border:1px solid var(--line,#ccc);border-radius:8px;background:var(--panel,#fff);color:inherit;padding:2px 9px}
#vocalEd button.act{background:#855cd6;color:#fff;border-color:#855cd6}
#vocalEd textarea{width:100%;box-sizing:border-box;min-height:60px}#vocalEd .r{display:flex;gap:5px;flex-wrap:wrap;margin:5px 0;align-items:center}
#vocalEd summary{cursor:pointer;padding:6px 0;font-weight:bold}
#vocalEd .sc{overflow:auto;height:max(260px,46vh);border:1px solid var(--line,#ccc);background:#2b3035}
#vocalEd canvas{display:block;touch-action:none}#vocalEd .sc canvas{position:sticky;left:0;top:0}
#vocalEd .sc.hand canvas{touch-action:pan-x pan-y;cursor:grab}
#vocalEd .lane{height:130px;width:100%!important;box-sizing:border-box;border:1px solid var(--line,#ccc);border-top:0;background:#2b3035}</style>
<div class="r"><b>ボーカルエディター</b><select data-id="sel"></select><label>声 <select data-v="type">${Object.entries(VT).map(([k,v])=>`<option value="${k}">${v.n}</option>`).join('')}</select></label><label>オクターブ <select data-v="oct"><option value="-1">1つ下</option><option value="0">そのまま</option><option value="1">1つ上</option></select></label><button data-a="new">＋歌声トラック</button><button data-a="close">閉じる</button></div>
<details><summary>歌詞から音符を作る</summary><textarea data-id="text" placeholder="歌詞（例: 今日は学校に行く）。読みの指定は 宇宙(そら) のように書きます"></textarea>
<div class="r"><button data-a="an">読みを解析</button><button data-a="make">この読みで音符を作る</button><span data-id="msg"></span></div><div class="r" data-id="words"></div></details>
<div class="r"><button data-a="play">▶ 試聴</button><button data-a="stop">■ 停止</button><button data-a="undo">元に戻す</button><button data-a="redo">やり直す</button><button data-a="zo">－</button><button data-a="zi">＋</button></div>
<div class="r">${btns('t',[['hand','移動'],['edit','↖選択'],['add','♪追加'],['draw','✏描く'],['smooth','〰ならす'],['erase','⌫消す']],tool)}</div>
<div class="sc" data-id="sc"><div data-id="sp"><canvas data-id="roll"></canvas></div></div>
<canvas class="lane" data-id="lane"></canvas>
<div class="r">曲線: ${btns('p',Object.entries(PR).map(([k,v])=>[k,v[0]]),par)}<button data-a="clr">この曲線をリセット</button></div>
<div class="r">選択中の音符: <button data-a="ly">文字</button><button data-a="del">削除</button><button data-a="vibato">ビブラートをかける</button><button data-a="scoop">しゃくり</button><button data-a="fall">フォール</button></div>
<details><summary>声の調整</summary><div class="r">はっきり度<input type="range" data-v="clear" min="0" max="1" step=".05">声の太さ<input type="range" data-v="size" min=".8" max="1.35" step=".05">ビブラート<input type="range" data-v="vib" min="0" max="60">息<input type="range" data-v="breath" min="0" max=".2" step=".01">音のつなぎ<input type="range" data-v="porta" min=".01" max=".3" step=".01"></div></details>`;
const Q=id=>el.querySelector(`[data-id=${id}]`),name=p=>['ド','ド#','レ','レ#','ミ','ファ','ファ#','ソ','ソ#','ラ','ラ#','シ'][p%12]+(Math.floor(p/12)-1);
const voiced=()=>S.patterns.filter(p=>p.vocal);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),snp=v=>Math.round(v/SNP)*SNP,byS=()=>P.notes.sort((a,b)=>a.s-b.s);
const curve=(k,make)=>{const c=P.vocal.cur||(make?P.vocal.cur={}:{});return c[k]||(make?c[k]=[]:[])};
const val=(k,beat)=>curve(k)[Math.round(beat/CSTEP)]||0;
function setVal(k,i,v){const a=curve(k,true);while(a.length<i)a.push(0);a[i]=Math.round(v*1000)/1000}
const end=()=>Math.max(P.len,...P.notes.map(n=>n.s+n.d));
// 各音符へ、前の音・母音・その区間の曲線を持たせる(曲の再生や書き出しでもそのまま使える)
function bake(){let prev=null,hv='a';for(const n of byS()){const k=n.ly||'ら';if(k!=='ー'&&k!=='っ')hv=parse(k)[1];n.gl=prev&&n.s-prev.s-prev.d<.01?prev.p:null;n.hv=hv;delete n.pv;delete n.lg;delete n.lv;delete n.an;delete n.nx;n.fin=1;
 const join=prev&&n.gl!=null&&k!=='っ'&&prev.ly!=='っ';
 if(join){const nc=parse(k)[0],pl=prev.lv||parse(prev.ly||'ら')[1];delete prev.fin;
  if(nc)prev.nx=nc;if(!nc||/^(n|m|r|w|y)/.test(nc))prev.lg=1;
  if(prev.ly==='ん'&&/^[nm]/.test(nc))n.an=1;
  if(prev.p===n.p&&((k==='う'&&prev.hv==='o')||(k==='い'&&prev.hv==='e'))){n.lv=hv=prev.hv;n.hv=hv}}if(n.gl!=null&&k!=='っ'&&prev.ly!=='っ'&&(k==='ー'||n.lv||!parse(k)[0])){n.pv=prev.hv;prev.lg=1}prev=n;
 const i0=Math.round(n.s/CSTEP),len=Math.ceil(n.d/CSTEP)+1,c={};for(const key in PR){const a=curve(key).slice(i0,i0+len);if(a.some(v=>v))c[key]=a}if(Object.keys(c).length)n.cv=c;else delete n.cv}}
function commit(){bake();P.len=Math.max(4,Math.ceil(Math.max(0,...P.notes.map(n=>n.s+n.d))/4)*4);
 for(const q of S.place)if(q.pid===P.id){q.l=q.w=P.len;S.len=Math.max(S.len,Math.ceil((q.s+q.l)/4)*4)}dirty();draw();paint()}
function begin(){pushUndo();syncBuf();bufObj=null}
function done(){commit();syncBuf()}
function edit(f){begin();f();done()}
// 選んだ音符と重なる他の音符は縮める(歌声は1度に1音)
function solo(m){P.notes=P.notes.filter(n=>{if(n===m)return true;const a=n.s,b=n.s+n.d;if(b<=m.s||a>=m.s+m.d)return true;if(a<m.s){n.d=m.s-a;return n.d>=.125}if(b>m.s+m.d){n.s=m.s+m.d;n.d=b-n.s;return n.d>=.125}return false});byS();sel=P.notes.indexOf(m)}
/* 描画 */
function size(c,w,h){const d=window.devicePixelRatio||1;if(c.width!==Math.round(w*d)||c.height!==Math.round(h*d)){c.width=Math.round(w*d);c.height=Math.round(h*d);if(c!==lc){c.style.width=w+'px';c.style.height=h+'px'}}const g=c.getContext('2d');g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);return g}
function grid(g,w,h){const x0=sc.scrollLeft;for(let b=Math.floor(x0/ppb*4)/4;;b+=.25){const x=KW+b*ppb-x0;if(x>w)break;if(x<KW||(ppb<60&&b%1))continue;g.fillStyle=b%4===0?'#14171a':b%1===0?'#262b31':'#333a42';g.fillRect(x,0,1,h)}}
function paint(){if(el.hidden||!P)return;const w=sc.clientWidth,h=sc.clientHeight;if(!w)return;
 Q('sp').style.width=KW+(end()+8)*ppb+'px';Q('sp').style.height=HH+(HI-LO+1)*RH+'px';
 let g=size(cv,w,h);const x0=sc.scrollLeft,y0=sc.scrollTop,X=b=>KW+b*ppb-x0,Y=p=>HH+(HI-p)*RH-y0;
 for(let p=LO;p<=HI;p++){const y=Y(p);if(y>h||y<-RH)continue;g.fillStyle=[1,3,6,8,10].includes(p%12)?'#282d32':'#3c434b';g.fillRect(0,y,w,RH);g.fillStyle='#23272b';g.fillRect(0,y+RH-1,w,1)}
 grid(g,w,h);g.font='13px sans-serif';g.textBaseline='middle';
 P.notes.forEach((n,i)=>{const x=X(n.s),nw=n.d*ppb,y=Y(n.p);g.fillStyle=i===sel?'#e0902d':'#1f9a4d';g.fillRect(x+1,y+1,nw-2,RH-2);g.fillStyle='#fff';g.fillText(n.ly||'ら',x+4,y+RH/2+1,Math.max(8,nw-10));g.fillRect(x+nw-5,y+4,2,RH-8)});
 // 実際の音程の線(ピッチ曲線を反映)
 g.strokeStyle='#e0245e';g.lineWidth=par==='pit'?2:1.2;g.globalAlpha=par==='pit'?1:.45;
 for(const n of P.notes){g.beginPath();for(let b=n.s,i=0;b<=n.s+n.d+1e-6;b+=CSTEP,i++){const y=Y(n.p+val('pit',b))+RH/2;i?g.lineTo(X(b),y):g.moveTo(X(b),y)}g.stroke()}
 g.globalAlpha=1;g.fillStyle='#d3d9e1';g.fillRect(0,0,KW,h);for(let p=LO;p<=HI;p++){const y=Y(p);if(y>h||y<-RH)continue;const bk=[1,3,6,8,10].includes(p%12);g.fillStyle=bk?'#1b1f22':'#d3d9e1';g.fillRect(0,y,KW-2,RH-1);g.fillStyle=bk?'#d3d9e1':'#262b30';g.font='10px sans-serif';g.fillText(name(p),3,y+RH/2)}
 g.fillStyle='#3b424a';g.fillRect(0,0,w,HH);g.fillStyle='#d1d8e4';for(let b=0;b<=end()+8;b+=4){const x=X(b);if(x>=KW&&x<w)g.fillText(b/4+1,x+3,HH/2)}
 head(g,X,h);
 const lw=lc.clientWidth,lh=130;g=size(lc,lw,lh);const max=PR[par][1],LY=v=>lh/2-v/max*(lh/2-8);
 grid(g,lw,lh);g.fillStyle='#5b6573';g.fillRect(KW,lh/2,lw,1);
 g.strokeStyle='#e0245e';g.fillStyle='rgba(224,36,94,.18)';g.lineWidth=2;g.beginPath();g.moveTo(KW,lh/2);const a=curve(par);let last=KW;
 for(let x=KW;x<=lw;x+=2){const v=a[Math.round((x-KW+x0)/ppb/CSTEP)]||0;g.lineTo(x,LY(clamp(v,-max,max)));last=x}g.lineTo(last,lh/2);g.fill();g.stroke();
 g.fillStyle='#3b424a';g.fillRect(0,0,KW,lh);g.fillStyle='#d1d8e4';g.font='10px sans-serif';g.fillText('+'+max+PR[par][2],2,9);g.fillText('0',2,lh/2);g.fillText('-'+max,2,lh-9);g.fillText(PR[par][0],KW+4,10);head(g,X,lh)}
function head(g,X,h){if(playT==null)return;const b=(ctx.currentTime-playT)/spb(),x=X(b);if(b>=0&&x>=KW){g.fillStyle='#0a7';g.fillRect(x,0,2,h)}}
function halt(){playT=null;cancelAnimationFrame(raf);stop(false);paint()}
function play(){halt();initAudio();bake();const at=ctx.currentTime+.1;for(const n of P.notes){VN=n;PC=null;vocalVoice(T,n.p,n.v==null?100:n.v,at+n.s*spb(),n.d*spb())}VN=null;playT=at;
 const stopAt=at+end()*spb();const tick=()=>{if(playT==null||ctx.currentTime>stopAt){playT=null;paint();return}paint();raf=requestAnimationFrame(tick)};tick()}
function load(p){P=p;const q=S.place.find(q=>q.pid===p.id);T=S.tracks[q?q.ti:0];for(const n of P.notes)n.ly=n.ly||'ら';byS();sel=-1;
 Q('text').value=p.vocal.text||'';Q('words').innerHTML='';Q('sel').innerHTML=voiced().map(x=>`<option value="${x.id}"${x===p?' selected':''}>${x.name.replace(/</g,'&lt;')}</option>`).join('');
 el.querySelectorAll('[data-v]').forEach(i=>i.value=Object.assign({type:'std',oct:0,size:1,vib:20,breath:.04,clear:.6,porta:.06},T.voc)[i.dataset.v]);
 paint();const ps=P.notes.map(n=>n.p),mid=ps.length?(Math.max(...ps)+Math.min(...ps))/2:64;sc.scrollTop=(HI-mid)*RH-sc.clientHeight/2;sc.scrollLeft=0;paint()}
function create(){pushUndo();syncBuf();const i=S.tracks.length,t=newTrack(i);t.name='ボーカル '+(voiced().length+1);t.wave='vocal';S.tracks.push(t);
 const p=newPattern(t.color);p.name=t.name;p.vocal={text:''};S.patterns.push(p);S.place.push({id:uid(),pid:p.id,ti:i,s:0,l:p.len,w:p.len});renderTracks();dirty();draw();load(p)}
/* 選択した音符に形を書き込む */
function shape(kind){const n=P.notes[sel];if(!n)return;const i0=Math.round(n.s/CSTEP),len=Math.round(n.d/CSTEP);
 edit(()=>{for(let i=0;i<=len;i++){const x=len?i/len:0,bt=i*CSTEP;
  if(kind==='vibato'){if(x>=.35)setVal('vib',i0+i,Math.min(1,(x-.35)*4)*.8)}
  else if(kind==='scoop'){if(bt<=.375)setVal('pit',i0+i,-2*Math.pow(1-bt/.375,2))}
  else{const rest=(len-i)*CSTEP;if(rest<=.5)setVal('pit',i0+i,-2.5*Math.pow(1-rest/.5,2))}}})}
el.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b||b.closest('.dd'))return;const a=b.dataset.a,n=P.notes[sel];
 if(b.dataset.t){tool=b.dataset.t;sc.classList.toggle('hand',tool==='hand');el.querySelectorAll('[data-t]').forEach(x=>x.classList.toggle('act',x===b));return}
 if(b.dataset.p){par=b.dataset.p;el.querySelectorAll('[data-p]').forEach(x=>x.classList.toggle('act',x===b));paint();return}
 if(b.dataset.w!=null){const w=P.vocal.words[b.dataset.w],r=prompt(w.w+' の読み',w.r);if(r){w.r=hira(r);b.textContent=w.w+'｜'+w.r;dirty()}return}
 if(a==='close'){halt();el.hidden=true}else if(a==='new')create();else if(a==='stop')halt();else if(a==='play')play();
 else if(a==='undo'||a==='redo'){halt();const id=P.id;document.getElementById(a).click();const p=voiced().find(x=>x.id===id)||voiced()[0];if(p){const x=sc.scrollLeft,y=sc.scrollTop;load(p);sc.scrollLeft=x;sc.scrollTop=y}else el.hidden=true}
 else if(a==='zi'||a==='zo'){const at=sc.scrollLeft/ppb;ppb=clamp(ppb*(a==='zi'?1.4:1/1.4),28,240);paint();sc.scrollLeft=at*ppb;paint()}
 else if(a==='an'){Q('msg').textContent='解析中…（漢字は初回に辞書約17MBを読み込みます）';P.vocal.text=Q('text').value;P.vocal.words=await analyze(P.vocal.text);
  Q('msg').textContent=tok||!/[一-龠々]/.test(P.vocal.text)?'読みはタップで修正できます':'辞書を読めないため簡易解析です。漢字の読みはタップで直してください';
  Q('words').innerHTML=P.vocal.words.map((w,i)=>`<button data-w="${i}">${w.w}｜${w.r}</button>`.replace(/<(?!\/?button)/g,'&lt;')).join('');dirty()}
 else if(a==='make'){const w=P.vocal.words;if(!w)return Q('msg').textContent='先に「読みを解析」を押してください';
  const bad=w.filter(x=>/[一-龠々]/.test(x.r));if(bad.length)return Q('msg').textContent='読みが未入力: '+bad.map(x=>x.w).join('、');
  if(P.notes.length&&!confirm('今の音符と曲線を置き換えます。よろしいですか？'))return;edit(()=>{P.vocal.cur={};P.notes=w.flatMap(x=>mora(x.r)).map((k,i)=>({ly:k,p:64,s:i*.5,d:.5,v:100}));sel=-1})}
 else if(a==='clr'){if(confirm(PR[par][0]+'の曲線をすべて消しますか？'))edit(()=>{if(P.vocal.cur)delete P.vocal.cur[par]})}
 else if(!n)return;
 else if(a==='ly'){const r=prompt('文字（ひらがな1音。ー=伸ばす、っ=つまる）',n.ly);if(r)edit(()=>n.ly=hira(r))}
 else if(a==='del')edit(()=>{P.notes.splice(sel,1);sel=-1});
 else shape(a)});
/* ポインター操作(マウス・タッチ・ペン) */
function at(e,c){const r=c.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;return{x,y,b:Math.max(0,(x-KW+sc.scrollLeft)/ppb),p:HI-Math.floor((y-HH+sc.scrollTop)/RH),pf:HI+.5-(y-HH+sc.scrollTop)/RH}}
function stroke(q){const i=Math.round(q.b/CSTEP),max=drag.lane?PR[par][1]:12;let v;
 if(drag.lane)v=clamp((65-q.y)/57,-1,1)*max;else{const n=P.notes.find(n=>q.b>=n.s-.05&&q.b<=n.s+n.d+.05);v=n?clamp(q.pf-n.p,-max,max):null}
 const l=drag.last||{i,v},a=Math.min(l.i,i),z=Math.max(l.i,i);
 for(let k=a;k<=z;k++){if(tool==='erase')setVal(par,k,0);else if(tool==='smooth'){const c=curve(par,true),m=[-3,-2,-1,0,1,2,3].reduce((s,d)=>s+(c[k+d]||0),0)/7;setVal(par,k,m)}
  else if(v!=null){const t=z===a?1:(k-l.i)/(i-l.i);setVal(par,k,l.v==null?v:l.v+(v-l.v)*t)}}
 drag.last={i,v}}
function down(e){const lane=e.target===lc,q=at(e,e.target);if(e.button>0)return;
 if(tool==='hand'){if(e.pointerType==='mouse'){drag={hand:1,x:e.clientX+sc.scrollLeft,y:e.clientY+sc.scrollTop};e.target.setPointerCapture(e.pointerId)}return}
 if(q.x<KW)return;
 if(tool==='draw'||tool==='erase'||tool==='smooth'){if(!lane&&par!=='pit'){par='pit';el.querySelectorAll('[data-p]').forEach(x=>x.classList.toggle('act',x.dataset.p==='pit'))}
  begin();drag={curve:1,lane};stroke(q)}
 else{if(lane)return;const i=P.notes.findIndex(n=>n.p===q.p&&q.b>=n.s&&q.b<n.s+n.d);
  if(i>=0){const n=P.notes[i],now=Date.now();if(sel===i&&now-lastTap<350){lastTap=0;const r=prompt('文字（ひらがな1音。ー=伸ばす、っ=つまる）',n.ly);if(r)edit(()=>n.ly=hira(r));return}lastTap=now;sel=i;
   const size=(n.s+n.d-q.b)*ppb<Math.min(14,n.d*ppb/3);drag={note:n,size,off:q.b-n.s,old:[n.s,n.d,n.p].join()}}
  else if(tool==='add'&&q.p>=LO&&q.p<=HI){begin();const n={ly:'ら',p:q.p,s:Math.floor(q.b/SNP)*SNP,d:.5,v:100};P.notes.push(n);sel=P.notes.length-1;drag={note:n,size:1,made:1,begun:1}}
  else sel=-1}
 if(drag)e.target.setPointerCapture(e.pointerId);paint()}
function move(e){if(!drag)return;if(drag.hand){sc.scrollLeft=drag.x-e.clientX;sc.scrollTop=drag.y-e.clientY;return}
 const q=at(e,e.target);if(drag.curve){stroke(q);paint();return}
 const n=drag.note;let s=n.s,d=n.d,p=n.p;
 if(drag.size){if(drag.made&&q.b<=n.s+.5&&!drag.grown)return;drag.grown=1;d=Math.max(SNP,snp(q.b-n.s))}else{s=Math.max(0,snp(q.b-drag.off));p=clamp(q.p,LO,HI)}
 if(s===n.s&&d===n.d&&p===n.p)return;if(!drag.begun){begin();drag.begun=1}Object.assign(n,{s,d,p});paint()}
function up(){const d=drag;drag=null;if(!d||d.hand)return;if(d.curve)done();else if(d.begun){solo(d.note);done()}else paint()}
el.addEventListener('input',e=>{const k=e.target.dataset.v;if(!k)return;const v=e.target.value,set={[k]:k==='type'?v:+v};
 if(k==='type'){set.oct=VT[v].oct;el.querySelector('[data-v=oct]').value=set.oct}
 T.voc=Object.assign({},T.voc,set);dirty()});
el.addEventListener('change',e=>{if(e.target===Q('sel')){halt();load(voiced().find(p=>p.id===e.target.value))}});
el.addEventListener('keydown',e=>{e.stopPropagation();if(e.target.matches('textarea,input'))return;const k=e.key.toLowerCase();
 if((k==='delete'||k==='backspace')&&P.notes[sel]){e.preventDefault();edit(()=>{P.notes.splice(sel,1);sel=-1})}
 else if((e.ctrlKey||e.metaKey)&&(k==='z'||k==='y')){e.preventDefault();el.querySelector(`[data-a=${e.shiftKey||k==='y'?'redo':'undo'}]`).click()}});
document.body.appendChild(el);el.tabIndex=-1;
sc=Q('sc');cv=Q('roll');lc=Q('lane');
for(const c of[cv,lc]){c.addEventListener('pointerdown',e=>{el.focus({preventScroll:true});down(e)});c.addEventListener('pointermove',move);c.addEventListener('pointerup',up);c.addEventListener('pointercancel',up)}
sc.addEventListener('scroll',paint);window.addEventListener('resize',paint);
const open=document.createElement('button');open.className='ib';open.textContent='🎤 ボーカル';open.onclick=()=>{el.hidden=false;showWin();const v=voiced();v.length?load(v.find(x=>P&&x.id===P.id)||v[0]):create()};
open.className='ib';open.innerHTML='<svg class="ic"><use href="#i-music"/></svg>ボーカル';document.getElementById('rew').after(open);
/* ---- LMMS画面では、ほかのエディターと同じ移動・拡大できるウィンドウにする ---- */
let showWin=()=>{};
const ui=window.BGMNotpcLMMSUI,host=document.querySelector('main');
if(document.documentElement.dataset.lmms==='1'&&ui&&ui.makeWindow&&host){
  const box=document.createElement('section');box.id='lmms-vocal-window';box.className='lmms-editor-host lmms-hidden';host.appendChild(box);box.appendChild(el);
  const shut=()=>{halt();el.hidden=true;box.classList.add('lmms-hidden')};
  const win=ui.makeWindow(box,{id:'vocal-editor',title:'Vocal Editor',subtitle:'ボーカル',initial:{left:'min(290px, 8%)',top:'24px',width:'min(980px, 92%)',height:'calc(100% - 66px)'},closeAction:shut});
  const tb=document.createElement('button');tb.textContent='♪ Vocal';tb.onclick=()=>open.onclick();
  document.querySelector('#lmmsTaskbar [data-restore="automation"]')?.after(tb);
  showWin=()=>win.restore();
  new MutationObserver(()=>{if(el.hidden)box.classList.add('lmms-hidden')}).observe(el,{attributes:true,attributeFilter:['hidden']});
  new MutationObserver(()=>tb.classList.toggle('active',!box.classList.contains('lmms-hidden')&&!box.classList.contains('lmms-minimized'))).observe(box,{attributes:true,attributeFilter:['class']});
  if(window.ResizeObserver)new ResizeObserver(()=>paint()).observe(el);
}
})();
