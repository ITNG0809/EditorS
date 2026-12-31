/* 画面を追加: エディターを2つ並べて開く(タブレットでブラウザを左右に2個開くのと同じ仕組み)。
   左右は index.html をそれぞれ iframe で読み込む。分割画面そのものは split.html。
   このファイルは (1) 各エディターの切り替え欄に「画面を追加」ボタンを置く (2) 分割中の枠内では指定のエディターを開く。 */
(()=>{'use strict'
const inPane=window.parent!==window&&/^es-pane/.test(window.name)
const N=window.PaintNav
if(inPane){
  const go=k=>{ if(window.PaintNav) PaintNav.go(k) }
  addEventListener('message',e=>{if(e.source===window.parent&&e.data&&e.data.esSplit)go(e.data.esSplit)})
  addEventListener('load',()=>{const k=location.hash.slice(1);if(k&&k!=='costume')setTimeout(()=>go(k),300)})
  /* ---------- 左右のリアルタイム反映 ----------
     対象はエディター同士で共有するデータ: スプライト・コスチューム・音(a)と、プログラミングのシーン(b)。
     編集を見つけたら親(split.html)経由で相手へ送り、相手は静かに読み込み直す。 */
  let lastA=null,lastB=null,down=0,busy=false,pending=null,timer
  const read=()=>{const o=JSON.parse(window.ser());delete o.scn
    const view={spi:o.spi,ci:o.sp.map(s=>s.ci)};delete o.spi;delete o.ci;delete o.cur;o.sp.forEach(s=>delete s.ci)
    return{a:JSON.stringify(o),b:window.SCN?JSON.stringify(SCN.pack()):'',view}}
  const send=all=>{if(busy||pending||(down&&!all)||!window.ser)return
    let d;try{d=read()}catch(e){return}
    const m={}
    if(all||d.a!==lastA)m.a=d.a
    if(all||d.b!==lastB)m.b=d.b
    lastA=d.a;lastB=d.b
    if('a' in m||'b' in m)parent.postMessage({esData:m},'*')}
  const typing=()=>{const e=document.activeElement;return e&&/^(INPUT|TEXTAREA)$/.test(e.tagName)&&!/^(checkbox|radio|range|button|file)$/.test(e.type)}
  const apply=async()=>{if(busy||!pending)return
    if(down||typing()){setTimeout(apply,300);return}
    const m=pending;pending=null;busy=true
    try{
      const now=read(),newA='a' in m&&m.a!==now.a,newB='b' in m&&m.b&&m.b!==now.b
      if(newA){const o=JSON.parse(m.a)
        o.spi=now.view.spi;o.sp.forEach((s,i)=>s.ci=now.view.ci[i]||0)
        const SE=window.PaintSoundEditor,se=SE&&SE.state&&SE.state.open
        if(se)SE.close()
        window.ES_QUIET=1
        try{await window.loadAsync(JSON.stringify(o))}finally{window.ES_QUIET=0}
        if(se)await SE.open()}
      /* コスチュームが入れ替わったときも、シーン側の参照を結び直すために読み込み直す */
      if(window.SCN&&(newB||(newA&&now.b))){const sc=JSON.parse(newB?m.b:now.b);if(sc.scenes&&sc.scenes.length){SCN.unpack(sc,{trust:true});SCN.touch()}}
      const after=read();lastA=after.a;lastB=after.b
    }catch(e){console.error('左右の反映に失敗',e)}
    busy=false;if(pending)apply()}
  const soon=()=>{clearTimeout(timer);timer=setTimeout(()=>send(),350)}
  addEventListener('pointerdown',()=>down=1,true)
  for(const t of ['pointerup','pointercancel'])addEventListener(t,()=>{down=0;soon()},true)
  for(const t of ['keyup','change','drop','paste','click'])addEventListener(t,soon,true)
  addEventListener('message',e=>{if(e.source!==parent||!e.data)return
    if(e.data.esPull)send(true)
    if(e.data.esApply){pending=Object.assign(pending||{},e.data.esApply);apply()}})
  addEventListener('load',()=>setTimeout(()=>{try{const d=read();lastA=d.a;lastB=d.b}catch(e){}
    parent.postMessage({esReady:1},'*')
    setInterval(()=>send(),2000)},800))
  return
}
if(!N||window.parent!==window)return
/* 画面の右端に「画面を追加」のつまみを置く。今開いているエディターを左側に引き継ぐ */
let cur='costume'
const orig=N.go
N.go=function(t){cur=t;return orig.apply(N,arguments)}
const b=document.createElement('button');b.type='button';b.id='split_btn';b.textContent='画面を追加'
b.title='右・上・下・小窓でもう1つエディターを出す'
b.style.cssText='position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:2147482000;writing-mode:vertical-rl;padding:12px 5px;border:0;border-radius:10px 0 0 10px;background:#855cd6;color:#fff;font:700 13px system-ui,sans-serif;box-shadow:0 2px 8px #0004;cursor:pointer'
/* どこから出すかを選んでから split.html へ移る */
const dlg=document.createElement('dialog')
dlg.style.cssText='max-width:min(320px,86vw);border:0;border-radius:14px;padding:16px;font:13px system-ui,sans-serif;background:#fff;color:#333;box-shadow:0 8px 30px #0006'
dlg.innerHTML='<p style="margin:0 0 12px">画面をどこから追加しますか？<br>いったん読み込み直すので、保存していない作業がある場合はキャンセルして先に保存してください。</p>'
for(const [side,label] of [['right','右から'],['top','上から'],['bottom','下から'],['pop','小窓(ポップアップ)'],['','キャンセル']]){
  const x=document.createElement('button');x.type='button';x.textContent=label
  x.style.cssText='display:block;width:100%;min-height:40px;margin-top:6px;border:0;border-radius:8px;font:700 14px system-ui,sans-serif;cursor:pointer;'+(side?'background:#855cd6;color:#fff':'background:#eee;color:#444')
  x.onclick=()=>{dlg.close();if(side)location.href='split.html#'+cur+':'+side}
  dlg.append(x)}
b.onclick=()=>dlg.showModal()
document.body.append(dlg)
document.body.append(b)
/* 細い画面のプログラミングエディターでは、右端のつまみではなく上のバーに置く */
const narrow=matchMedia('(max-width:900px)')
let scn=null
function place(){
  const top=narrow.matches&&scn&&!scn.hidden&&scn.querySelector('.sc-top')
  b.classList.toggle('in-bar',!!top)
  if(top){if(b.parentNode!==top)top.insertBefore(b,top.querySelector('.sc-grp'))}
  else if(b.parentNode!==document.body)document.body.append(b)}
function watch(){
  const el=document.getElementById('scn');if(!el||scn)return
  scn=el;new MutationObserver(place).observe(scn,{attributes:true,attributeFilter:['hidden']});place()}
new MutationObserver(watch).observe(document.body,{childList:true})
narrow.addEventListener('change',place);watch()
})()
