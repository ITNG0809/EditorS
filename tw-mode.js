/* TurboWarp実行モード(試作・段階3)。通常の実行エンジンには手を加えない。
   tw-scaffolding.js = @turbowarp/scaffolding 0.4.0 min版 (MPL-2.0, LICENSE-scaffolding)。開くまで読み込まない。 */
(()=>{
const BUILTIN=['pen','music'];
const el=(t,css,text)=>{const e=document.createElement(t);if(css)e.style.cssText=css;if(text)e.textContent=text;return e};
const btn=(text,f)=>{const b=el('button','min-height:44px;min-width:44px;padding:0 14px;font-size:15px;border:0;border-radius:8px;background:#4c5a70;color:#fff;touch-action:none;user-select:none',text);b.type='button';if(f)b.onclick=f;return b};
/* 既存の .sb3 書き出し(CEIO.sb3out)をそのまま使い、ダウンロードの代わりに中身を受け取る */
async function makeSb3(){const real=window.dl,dlgReal=window.uiDlg;let out=null;const notes=[];window.dl=data=>{out=data};/* 「OK」だけのお知らせは画面に出さず控える(選択肢のある確認はそのまま) */
  window.uiDlg=(m,b,o)=>b.some(x=>x.v==='cur')?Promise.resolve('cur'):b.length==1&&b[0].t=='OK'?(notes.push(String(m)),Promise.resolve(true)):dlgReal(m,b,o);
  try{await window.CEIO.sb3out()}finally{window.dl=real;window.uiDlg=dlgReal}
  if(!out&&notes.length)throw Error(notes.join(' / '));
  return out?new Blob([out]).arrayBuffer():null}
/* 拡張機能の橋渡し(段階4)。EditorSで登録できない拡張は、定義だけの代役を登録し、本体は代役のコメントに入れて保存する */
const STUB=/^\/\*TWSTUB:([A-Za-z0-9+\/=]+)\*\//;
const original=code=>{const m=STUB.exec(code);return m?decodeURIComponent(escape(atob(m[1]))):code};
async function loadExt(vm,w,code){w.__twLast=null;
  const pre='(()=>{const E=Scratch.extensions,r=E.register;E.register=o=>{window.__twLast=o;return r.call(E,o)}})();\n';
  await Promise.race([vm.extensionManager.loadExtensionURL('data:text/javascript;charset=utf-8,'+encodeURIComponent(pre+code)),new Promise((_,no)=>setTimeout(()=>no(Error('拡張機能の読み込みが時間切れです')),60000))]);
  if(!w.__twLast)throw Error('拡張機能が登録されませんでした');return w.__twLast}
async function addExt(w,code,name){
  const o=await loadExt(S.vm,w,code),i=o.getInfo(),H=window.SCN.H.extensions;
  if(H.sources().some(x=>x.exts.some(e=>e.id===i.id)))throw Error('同じIDの拡張機能は追加済みです: '+i.id);
  const menus={};for(const[k,m]of Object.entries(i.menus||{})){let items=Array.isArray(m)||typeof m=='string'?m:m.items;if(typeof items=='string')try{items=o[items]()}catch(e){items=['']}menus[k]={acceptReporters:!!m.acceptReporters,items}}
  const info={id:i.id,name:String(i.name||i.id)+'(TW専用)',color1:i.color1,menus,blocks:(i.blocks||[]).filter(b=>b&&b.opcode).map(b=>({opcode:b.opcode,blockType:b.blockType,text:Array.isArray(b.text)?b.text.join(' '):String(b.text),arguments:b.arguments,branchCount:b.branchCount}))};
  const stub='/*TWSTUB:'+btoa(unescape(encodeURIComponent(code)))+'*/\nconst I='+JSON.stringify(info)+';const o={getInfo:()=>I};for(const b of I.blocks)o[b.opcode]=()=>"";Scratch.extensions.register(o)';
  const src=H.load(stub,{name});if(!src.exts.length){H.unload(src,false);throw Error('パレットに登録できませんでした')}
  loaded.add(i.id);window.SCN.touch();window.SCN.refreshAll();return info.name}
/* ここから:いつものステージに重ねて表示し、いつもの旗・一時停止・停止で操作する */
const on=true;let fr=null,S=null,loaded=new Set(),running=false,paused=false,busy=false,panel,state,log,pad;
const canvas=()=>document.getElementById('scs');
const say=m=>{log.textContent=String(m);state.textContent=state.textContent||'TW'};
const send=(key,isDown)=>S&&S.vm.postIOData('keyboard',{key,isDown});
function onKey(e){if(!running||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;e.stopPropagation();e.preventDefault();send(e.key,e.type=='keydown')}
function place(){const c=canvas();if(!fr||!c)return;const w=c.offsetWidth,h=c.offsetHeight,css=`position:absolute;border:0;background:#fff;left:${c.offsetLeft}px;top:${c.offsetTop}px;width:${w}px;height:${h}px;visibility:${running?'visible':'hidden'}`;
  if(fr.style.cssText!==css){fr.style.cssText=css;S&&S.relayout()}}
function show(v){running=v;paused=false;pad.style.display=v?'flex':'none';enablePause();place()}
function enablePause(){if(running)document.querySelectorAll('.sc-b.pause,.sc-b.stop').forEach(b=>b.disabled=false)}
async function ensureVM(){
  if(S&&fr.isConnected)return;destroy();
  const box=canvas().parentElement;fr=el('iframe');
  const url=new URL('./tw-scaffolding.js',document.baseURI).href;
  await new Promise((ok,no)=>{const t=setTimeout(()=>no(Error('読み込みが時間切れです')),30000);
    fr.onload=()=>{clearTimeout(t);fr.contentWindow.Scaffolding?ok():no(Error('tw-scaffolding.js を読み込めません'))};
    fr.srcdoc='<!doctype html><meta charset=utf-8><body style="margin:0;overflow:hidden"><div id=s style="width:100vw;height:100vh"></div><script src="'+url+'"><\/script>';fr.style.visibility='hidden';box.append(fr)});
  const w=fr.contentWindow;S=new w.Scaffolding.Scaffolding();S.setup();S.appendTo(w.document.getElementById('s'));
  S.vm.securityManager.getSandboxMode=()=>'unsandboxed';
}
function destroy(){try{if(S){S.stopAll();S.vm.quit&&S.vm.quit();const a=S.vm.runtime.audioEngine;a&&a.audioContext.close()}}catch(e){console.warn('[TW]',e)}S=null;if(fr)fr.remove();fr=null;loaded=new Set()}
/* 読み込み中の表示: ステージの上に重ねる(進み具合が分かる時は % も出す) */
let cover=null,coverText=null,coverTimer=0;
function loading(msg){
  if(msg===null){clearInterval(coverTimer);if(cover)cover.remove();cover=null;return}
  if(!cover){cover=el('div','position:fixed;z-index:8999;display:flex;align-items:center;justify-content:center;text-align:center;white-space:pre-wrap;background:rgba(22,26,34,.88);color:#fff;font:bold 18px sans-serif');cover.id='tw-loading';cover.setAttribute('role','status');coverText=el('div');cover.append(coverText);document.body.append(cover);
    const fit=()=>{const c=canvas();if(!c||!c.clientWidth){cover.style.display='none';return}const r=c.getBoundingClientRect();Object.assign(cover.style,{display:'flex',left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'})};fit();coverTimer=setInterval(fit,200)}
  coverText.textContent=msg}
const painted=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
async function run(){
  if(busy||!on)return;busy=true;
  try{window.SCN.stopAll();show(false);state.textContent='読み込み中…';log.textContent='';loading('読み込み中…');await painted();
    const plan=window.SCN.H.scratchPlan({mode:'cur'})||{warnings:[],extensions:[]};
    const data=await makeSb3();if(!data){state.textContent='';return}
    if(plan.warnings.length)throw Error([...new Set(plan.warnings)].join(' / '));
    await ensureVM();const w=fr.contentWindow;S.stopAll();
    for(const id of plan.extensions.filter(x=>!BUILTIN.includes(x)&&!loaded.has(x))){
      const src=window.SCN.H.extensions.sources().find(x=>x.exts.some(e=>e.id===id));if(!src)throw Error('コードが見つからない拡張機能: '+id);
      await loadExt(S.vm,w,original(src.code));loaded.add(id)}
    loading('読み込み中…\nもう少し待ってください');await painted();
    const progress=(done,total)=>{if(total&&cover)loading('読み込み中… '+Math.floor(done/total*100)+'%')},vm=S.vm;vm.runtime.on('ASSET_PROGRESS',progress);
    try{await S.loadProject(new w.Uint8Array(data))}finally{vm.runtime.off('ASSET_PROGRESS',progress)}if(!on)return;
    S.start();show(true);S.greenFlag();state.textContent='実行中';log.textContent='';panel.style.display=touch||extra.style.display!='none'?'flex':'none';
  }catch(e){show(false);state.textContent='今までの方式で実行中';log.textContent='TurboWarpでは実行できないため、今までの方式で実行しました。理由: '+(e&&e.message||e);console.warn('[TW]',log.textContent);window.SCN.flag()}finally{loading(null);busy=false}
}
function halt(){if(S)S.stopAll();show(false);state.textContent=''}
const touch=matchMedia('(pointer:coarse)').matches;
/* いつものボタンを、TWがONの間だけ横取りする */
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.sc-b.flag,.sc-b.pause,.sc-b.stop');if(!b)return;
  if(b.classList.contains('stop'))return halt();
  if(b.classList.contains('pause')&&!running)return;
  e.stopImmediatePropagation();e.preventDefault();
  if(b.classList.contains('flag'))run();else if(running){paused=!paused;const loop=S.vm.runtime.frameLoop;paused?loop.stop():loop.start();state.textContent=paused?'一時停止':'実行中'}},true);
addEventListener('keydown',onKey,true);addEventListener('keyup',onKey,true);
/* 切り替えボタン(停止ボタンの隣)と、状態・矢印・拡張追加の小さなパネル */
panel=el('div','position:fixed;left:6px;bottom:6px;z-index:9000;display:none;flex-wrap:wrap;gap:6px;align-items:center;max-width:96vw;max-height:40vh;overflow:auto;padding:6px;border-radius:10px;background:#161a22;color:#fff;font:12px sans-serif');panel.id='tw-panel';
state=el('b');state.id='tw-state';log=el('div','white-space:pre-wrap;width:100%');log.id='tw-log';pad=el('div','display:none;gap:4px');
for(const[t,k]of[['←','ArrowLeft'],['↑','ArrowUp'],['↓','ArrowDown'],['→','ArrowRight'],['␣',' ']]){const b=btn(t);b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);send(k,true)};b.onpointerup=b.onpointercancel=()=>send(k,false);pad.append(b)}
const file=el('input','display:none');file.type='file';file.accept='.js,text/javascript';
async function add(get,name){try{if(busy)return;const code=await get();if(!confirm('この拡張機能は、EditorSのデータを読み書きできます。信頼できるコードだけ追加してください。追加しますか?'))return;
  busy=true;await ensureVM();say('追加しました: '+await addExt(fr.contentWindow,code,name))}catch(e){say('追加できません: '+(e&&e.message||e))}finally{busy=false}}
file.onchange=()=>{const f=file.files[0];if(f)add(()=>f.text(),f.name);file.value=''};
const extra=el('div','display:none;flex-wrap:wrap;gap:6px;align-items:center;width:100%');
extra.append(state,btn('拡張ファイル',()=>file.click()),btn('拡張URL',()=>{const u=prompt('拡張機能のURL');if(u)add(async()=>{const r=await fetch(u);if(!r.ok)throw Error('取得に失敗 '+r.status);return r.text()},u.split('/').pop())}),file,log);panel.append(pad,extra);
document.body.append(panel);
/* 停止ボタンの隣の「拡張＋」で追加用パネルを開閉 */
const more=btn('拡張＋',()=>{const o=extra.style.display=='none';extra.style.display=o?'flex':'none';panel.style.display=o||(running&&touch)?'flex':'none'});more.id='tw-ext';
setInterval(()=>{const stop=document.querySelector('.sc-b.stop');if(stop&&!more.isConnected)stop.after(more);
  const c=canvas(),visible=c&&c.clientWidth;if(!visible)panel.style.display='none';if(running){if(!visible)halt();else{enablePause();place()}}},300);
/* EditorSの拡張機能画面で読み込めない物は、TurboWarp側で読み込んで登録する */
async function addFromEditor(code,name){await ensureVM();return addExt(fr.contentWindow,code,name)}
window.TWMode={add:addFromEditor,run,halt,get vm(){return S&&S.vm}};
})();
