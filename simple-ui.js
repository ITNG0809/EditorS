/* 画面をすっきりさせる共通部品。使用頻度の低いボタンを「⋯ その他」へまとめる。
   元のボタンは消さずに隠し、メニューから元のボタンを click() するので機能はそのまま。
   常に表示するボタンを変えたいときは RULES を編集する。 */
(()=>{'use strict'
const RULES=[ // [対象のバー, {keep:残すもの} または {hide:しまうもの}, 狭い画面でさらにしまうもの]
 ['#top',{keep:'#dockb,#addv,#addb,#pmb,#impb,#undo,#redo,#bdel,#nl,#nu,#nd,#nr,#zi,#zo,#zf,#dp,#dl,#sv,#pvw,#tp,#bcp,#bct,#bps,#mu'}],
 ['#prop',{hide:'#gs,#gh,#gv,#gr,#c2,#sjm,#sjr,#skb,#bclean,#bout,#addf,#sysf,#t2p,#p2t,#pth,#ptm'}]
]
const TOP='#mbar,.se-header,.ve-header,.cp-header,.ae-top,.te-header,.sc-top,.esx-head'
const NAV='.pe-nav-b:not(.on),.pe-nav button:not(.on),#mbar [id$=_open]'
RULES.push([TOP,{hide:NAV}],['.te-vtop',{hide:':not(*)'},'.te-pills button'])
const narrow=matchMedia('(max-width:700px)')
const css=document.createElement('style');css.textContent=`
.su-off{display:none!important}
button.su-more{flex:0 0 auto!important;min-height:40px;min-width:64px;padding:0 10px;border:1px solid #855cd6!important;border-radius:8px;background:#fff!important;color:#4a2fa0!important;font:700 13px/1 system-ui,sans-serif;white-space:nowrap;cursor:pointer}
.su-end{position:sticky;right:0;z-index:3}
.su-bg{position:fixed;inset:0;z-index:2147483000}
.su-menu{position:fixed;width:min(230px,calc(100% - 16px));overflow:auto;background:#fff;color:#222;border:1px solid #d5d0ea;border-radius:10px;box-shadow:0 4px 16px #0003;padding:4px;box-sizing:border-box;font:13px/1.3 system-ui,sans-serif;text-align:left}
.su-menu h2{margin:2px 8px;font-size:11px;color:#666}
.su-menu button{display:flex;flex-direction:row;justify-content:flex-start;align-items:center;gap:8px;width:100%;min-height:36px;padding:4px 8px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.su-menu button:hover,.su-menu button:focus-visible{background:#eee9fb}
.su-menu button:disabled{opacity:.4}
.su-menu svg{flex:none;width:18px;height:18px}
.su-menu small{display:none}
@media(max-width:700px){.su-has{-webkit-mask-image:none!important;mask-image:none!important;padding-right:4px!important}}
@media(max-width:700px){#mbar>b,#mbar>strong,#mbar>h1,#mbar>span:not(:has(button)){display:none!important}
 .esx-head,.esx-bar,#ae-tools,#ae-tlh{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important;align-items:center;overflow-x:auto!important;overflow-y:hidden!important;height:auto!important;min-height:48px;flex-shrink:0;scrollbar-width:none}
 .esx-head>*,.esx-bar>*,#ae-tools>*,#ae-tlh>*{flex:0 0 auto!important;flex-wrap:nowrap!important;white-space:nowrap}}
@media(max-width:380px){#top button,#prop button{min-width:40px!important}#mbar .mbtn{padding:0 8px!important}button.su-more{min-width:54px;padding:0 6px}#cname{width:90px!important}}
`
document.head.append(css)
const clean=s=>(s||'').replace(/\s+/g,' ').trim()
function label(b){
 const full=clean(b.dataset.t||b.dataset.tip||b.title||b.getAttribute('aria-label'))
 const name=(full.startsWith('塗り:グラデ')&&full.slice(3))||clean(b.dataset.l||b.textContent.replace(/[▾]/g,''))||full.replace(/^塗り[:：]/,'').split(/[(（:：]/)[0]||b.id
 return[name,full&&full!==name?full:'']
}
function secondary(b,rule,few){
 if(narrow.matches&&few&&b.matches(few))return true
 if(rule.hide)return b.matches(rule.hide)
 if(b.matches(rule.keep))return false
 if(b.matches('.on,.active,[aria-selected=true],[aria-current]')&&!b.matches('#top *'))return false
 return!(rule.text&&rule.text.test(label(b).join(' ')))
}
/* 下のツールバーは似た機能ごとのボタンに分ける。どれにも当てはまらないものは「⋯ その他」 */
const CATS=[['並べ方','#fr,#bkb,#gp,#ug,#arr,#snapb'],['図形の合成','#bmg,#bsb,#bmk,#bft,#ofb,#s2s'],
 ['表示','#zi,#zo,#z1,#mre'],['ファイル','#impb,#sv'],['グラデ','#gs,#gh,#gv,#gr,#c2'],['線の形','#sjm,#sjr,#skb'],['文字','#addf,#sysf,#t2p,#p2t'],['点の編集','#pth,#ptm'],['仕上げ','#bclean,#bout']]
const catOf=(bar,b)=>bar.matches(TOP)?'他のエディター':(bar.matches('#top,#prop')&&CATS.find(c=>b.matches(c[1]))||['⋯ その他'])[0]
function apply(){
 for(const[sel,rule,few]of RULES)for(const bar of document.querySelectorAll(sel)){
  const first=new Map
  for(const b of bar.querySelectorAll('button:not(.su-more)')){
   if(b.closest('.mpop,[role=menu],[role=listbox],[role=dialog]:not(#ae):not(#sound-editor):not(#composer):not(#video-extract):not(#fontstudio):not(#three-editor):not(#scn):not(.esx-root)'))continue
   const off=secondary(b,rule,few);b.classList.toggle('su-off',off)
   if(off&&usable(b)){const c=catOf(bar,b);if(!first.has(c))first.set(c,b)}
  }
  for(const m of bar.querySelectorAll('.su-more'))if(!first.has(m.dataset.cat))m.remove()
  const sticky=!bar.matches('#top,#prop')
  for(const[c,b]of first){
   let m=bar.querySelector(`.su-more[data-cat="${c}"]`)
   if(!m){m=document.createElement('button');m.type='button';m.className='su-more'+(sticky?' su-end':'');m.dataset.cat=c;m.textContent=c+(c[0]==='⋯'||sticky?'':' ▾');m.setAttribute('aria-haspopup','menu')
    m.onclick=e=>{e.stopPropagation();open(bar,m)}}
   if(sticky){if(bar.lastElementChild!==m)bar.append(m)}
   else if(!m.isConnected)b.before(m) // まとめた機能があった場所にボタンを置く
  }
  bar.classList.toggle('su-has',sticky&&first.size>0)
 }
 mo&&mo.takeRecords() // 自分の変更では再実行しない
}
/* 今の状態で使えるボタンかどうか(ツールに応じて隠れているものは出さない) */
function usable(b){b.classList.remove('su-off');const v=b.getClientRects().length>0;b.classList.add('su-off');return v}
function open(bar,anchor){
 const bg=document.createElement('div'),m=document.createElement('div');bg.className='su-bg';m.className='su-menu';m.setAttribute('role','menu')
 const close=()=>{bg.remove();removeEventListener('keydown',esc,true)},esc=e=>{if(e.key==='Escape'){e.stopPropagation();close()}}
 const item=(name,desc,icon,fn)=>{const x=document.createElement('button');x.type='button';x.setAttribute('role','menuitem')
  if(icon)x.append(icon.cloneNode(true))
  const s=document.createElement('span');s.textContent=name;if(desc){const d=document.createElement('small');d.textContent=desc;s.append(d)}
  x.append(s);x.title=desc;x.onclick=e=>{e.stopPropagation();close();fn()};m.append(x);return x}
 const h=document.createElement('h2');h.textContent=anchor.dataset.cat.replace('⋯ ','');m.append(h)
 for(const b of bar.querySelectorAll('button.su-off:not(.su-more)')){
  if(catOf(bar,b)!==anchor.dataset.cat||!usable(b))continue
  const[name,desc]=label(b)
  const x=item((b.classList.contains('on')?'✓ ':'')+name,desc,b.querySelector('svg'),()=>{
   b.classList.remove('su-off');b.click() // 位置を基準に開くパネルのため、一瞬表示してから押す
   requestAnimationFrame(apply)})
  x.disabled=b.disabled
 }
 item('閉じる','',null,()=>{})
 bg.onclick=e=>{e.stopPropagation();if(e.target===bg)close()}
 bg.onpointerdown=e=>e.stopPropagation()
 bg.append(m);(document.fullscreenElement||document.body).append(bg);addEventListener('keydown',esc,true)
 // 押したボタンのすぐ下(下に入らなければ上)に開く
 const r=anchor.getBoundingClientRect(),W=innerWidth,H=innerHeight,w=m.offsetWidth,below=H-r.bottom-12,up=m.scrollHeight>below&&r.top-12>below
 m.style.left=Math.max(8,Math.min(r.left,W-w-8))+'px'
 m.style[up?'bottom':'top']=(up?H-r.top+4:r.bottom+4)+'px'
 m.style.maxHeight=(up?r.top-12:below)+'px'
}
let queued=false,mo
const later=()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;apply()})}}
/* マウスのホイールでも上下のバーを横に送れるようにする */
addEventListener('wheel',e=>{const bar=e.target.closest&&e.target.closest('#top,#prop')
 if(!bar||e.ctrlKey||Math.abs(e.deltaX)>Math.abs(e.deltaY)||bar.scrollWidth<=bar.clientWidth||e.target.matches('input[type=number],input[type=range],select'))return
 bar.scrollLeft+=e.deltaY*(e.deltaMode?30:1);e.preventDefault()},{passive:false})
function start(){apply();narrow.addEventListener('change',later)
 ;(mo=new MutationObserver(later)).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden']})}
document.readyState==='loading'?addEventListener('DOMContentLoaded',start):start()
})()
