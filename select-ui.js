/* プルダウン(select)を独自デザインの一覧にする。全ページ共通。
   select 要素はそのまま値の入れ物として使い、開く一覧だけを差し替える。選ぶと input / change を発火するので、
   各エディター側のコードは変更不要。あとから作られる select にも効く。
   独自UIにしたくない select には data-native を付ける。 */
(()=>{'use strict'
const css=document.createElement('style')
css.textContent=`.es-dd{position:fixed;inset:auto;margin:0;z-index:2147483600;box-sizing:border-box;overflow:auto;overscroll-behavior:contain;padding:5px;border:2px solid #855cd6;border-radius:12px;box-shadow:0 10px 30px #0006;font:600 14px system-ui,sans-serif;text-align:left;-webkit-user-select:none;user-select:none;touch-action:pan-y}
.es-dd button{display:block;width:100%;min-height:36px;margin:0;padding:6px 12px;border:0;border-radius:8px;background:none;color:inherit;font:inherit;text-align:left;white-space:nowrap;cursor:pointer;box-shadow:none}
.es-dd button:hover,.es-dd button:focus-visible{background:#855cd633;outline:0}
.es-dd button[aria-selected=true]{background:#855cd6;color:#fff}
.es-dd button:disabled{opacity:.4;cursor:default}
.es-dd small{display:block;padding:6px 8px 2px;opacity:.7;font-size:12px}`
/* 作曲エディター以外は一覧を少し小さくする */
if(!/composer\.html$/.test(location.pathname))css.textContent+=`
.es-dd{padding:3px;border-radius:10px;font-size:12.5px}
.es-dd button{min-height:28px;padding:3px 9px;border-radius:6px}
.es-dd small{padding:4px 6px 1px;font-size:11px}`
;(document.head||document.documentElement).append(css)

let box=null,cur=null,start=null,reclose=false
const target=t=>{const s=t&&t.closest&&t.closest('select');return s&&!s.disabled&&!s.multiple&&s.size<=1&&!s.hasAttribute('data-native')?s:null}
const close=()=>{if(!box)return;box.remove();box=null;cur=null}
/* 一覧の色は元の select に合わせる(暗い画面では暗く)。透明なら白 */
const colors=s=>{const c=getComputedStyle(s),m=c.backgroundColor.match(/[\d.]+/g)
  return m&&(m.length<4||+m[3]>.6)?[c.backgroundColor,c.color]:['#fff','#333']}

function open(s){
  close();cur=s
  box=document.createElement('div');box.className='es-dd';box.setAttribute('role','listbox')
  ;[box.style.background,box.style.color]=colors(s)
  let group=null,sel=null
  ;[...s.options].forEach((o,i)=>{
    if(o.hidden)return
    const g=o.parentElement.tagName==='OPTGROUP'?o.parentElement:null
    if(g&&g!==group){const h=document.createElement('small');h.textContent=g.label;box.append(h)}
    group=g
    const b=document.createElement('button');b.type='button';b.setAttribute('role','option')
    b.textContent=o.label||o.text;b.disabled=o.disabled||!!(g&&g.disabled)
    if(i===s.selectedIndex){b.setAttribute('aria-selected','true');sel=b}
    b.onclick=e=>{e.preventDefault();const changed=s.selectedIndex!==i;close();s.focus({preventScroll:true})
      if(changed){s.selectedIndex=i;s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new Event('change',{bubbles:true}))}}
    box.append(b)})
  /* 一覧の中の操作は、下にあるエディターへ伝えない */
  for(const t of ['pointerdown','pointerup','mousedown','mouseup','click','dblclick','touchstart','touchend','wheel','contextmenu'])
    box.addEventListener(t,e=>e.stopPropagation(),{passive:true})
  /* dialog の中の select は dialog の中に置かないと押せない */
  ;(s.closest('dialog')||document.fullscreenElement||document.body).append(box)
  if(box.showPopover){box.popover='manual';box.showPopover()}
  const r=s.getBoundingClientRect(),W=innerWidth,H=innerHeight,below=H-r.bottom-8,above=r.top-8
  box.style.minWidth=Math.min(r.width,W-8)+'px';box.style.maxWidth=(W-8)+'px'
  const up=below<Math.min(box.scrollHeight+4,240)&&above>below
  box.style.maxHeight=Math.max(80,Math.min(360,up?above:below))+'px'
  box.style.left=Math.max(4,Math.min(r.left,W-box.offsetWidth-4))+'px'
  box.style.top=Math.max(4,up?r.top-box.offsetHeight-3:r.bottom+3)+'px'
  if(sel){box.scrollTop=sel.offsetTop-box.clientHeight/2;sel.focus({preventScroll:true})}
}
const toggle=s=>{if(reclose){reclose=false;return}open(s)}

addEventListener('pointerdown',e=>{if(!box||box.contains(e.target))return
  reclose=target(e.target)===cur;close()},true)
addEventListener('mousedown',e=>{if(target(e.target))e.preventDefault()},true)
addEventListener('click',e=>{const s=target(e.target);if(s){e.preventDefault();toggle(s)}},true)
/* タッチは端末標準の一覧が出る前に止める。指を動かした場合(スクロール)は開かない */
addEventListener('touchstart',e=>{const s=target(e.target),t=e.touches[0];start=s?{s,x:t.clientX,y:t.clientY}:null},{capture:true,passive:true})
addEventListener('touchend',e=>{const a=start,t=e.changedTouches[0];start=null
  if(!a||Math.hypot(t.clientX-a.x,t.clientY-a.y)>10)return
  e.preventDefault();toggle(a.s)},{capture:true,passive:false})
addEventListener('keydown',e=>{
  if(box){
    const list=[...box.querySelectorAll('button:not(:disabled)')],i=list.indexOf(document.activeElement)
    const to={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:list.length-1}[e.key]
    if(to!==undefined){e.preventDefault();const b=list[Math.max(0,Math.min(list.length-1,to))];if(b)b.focus()}
    else if(e.key==='Escape'||e.key==='Tab'){const s=cur;close();s.focus();if(e.key==='Escape')e.preventDefault()}
    else if((e.key==='Enter'||e.key===' ')&&i>=0){e.preventDefault();list[i].click()}
    e.stopImmediatePropagation();return}
  const s=target(e.target)
  if(s&&['Enter',' ','ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();e.stopImmediatePropagation();open(s)}
},true)
addEventListener('scroll',e=>{if(box&&e.target!==box)close()},true)
addEventListener('resize',close)
addEventListener('blur',close)
})()
