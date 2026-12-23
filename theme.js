/* ライト/ダークを端末の設定に合わせる共通部品。
   各CSSの色を読み取り、反対の配色を作って足す。元のCSSは書き換えない。
   style.css を直したら `python3 make-theme.py` を実行(file:// ではCSSを直接読めないため)。 */
(()=>{'use strict'
const DARKBASE=/#ae\b|#ae-|\.ae-|#three-editor|\.te-|\.tn-|\.tr-|\.tg-|\.ta-|\.tio-/ // もともと暗い画面
const KEEP=/\.se-header|\.cp-header|\.te-header|\.ve-header|\.pe-nav|#mbar|\.sc-top|\.cp-sw|#cp_|\.chip|\.ck|\.te-v|\.te-pill|\.te-nav|\.te-info/ // 紫のバー・色見本・3D画面上の表示は変えない
function hsl(c){let r,g,b,a=1
 if(c[0]==='#'){let h=c.slice(1);if(h.length<5)h=[...h].map(x=>x+x).join('');[r,g,b]=[0,2,4].map(i=>parseInt(h.substr(i,2),16));if(h.length===8)a=parseInt(h.slice(6),16)/255}
 else if(c==='white')r=g=b=255;else if(c==='black')r=g=b=0
 else{const n=c.match(/[\d.]+/g).map(Number);[r,g,b]=n;if(n.length>3)a=n[3]}
 r/=255;g/=255;b/=255;const M=Math.max(r,g,b),m=Math.min(r,g,b),d=M-m,l=(M+m)/2,s=d?d/(1-Math.abs(2*l-1)):0
 const h=!d?0:M===r?((g-b)/d+6)%6:M===g?(b-r)/d+2:(r-g)/d+4
 return[h*60,s,l,a]}
const out=(h,s,l,a)=>`hsla(${h|0},${s*100|0}%,${l*100|0}%,${a})`
function flip(value,isText,toDark,accent){return value.replace(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(white|black)\b(?!-)/gi,c=>{
 const[h,s,l,a]=hsl(c.toLowerCase()),vivid=s>.45&&l>.3&&l<.75
 if(vivid||a<.05)return c
 if(toDark){if(isText)return l<.55?out(h,Math.min(s,.4),.92-l*.4,a):c
  return l>.7?out(h,Math.min(s,.25),.11+(1-l)*.7,a):c}
 if(isText)return l>.55&&!accent?out(h,Math.min(s,.4),(1-l)*.6+.1,a):c
 return l<.45?out(h,Math.min(s,.3),.98-l*.45,a):c})}
function convert(rules,dark){let res=''
 for(const r of rules){
  if(r.type===4){if(!/prefers-color-scheme/.test(r.media.mediaText)){const x=convert(r.cssRules,dark);if(x)res+=`@media ${r.media.mediaText}{${x}}`}continue}
  if(!r.selectorText||/data-theme|#fontstudio|#composer/.test(r.selectorText)||KEEP.test(r.selectorText))continue
  const db=dark||DARKBASE.test(r.selectorText),css=r.style.cssText,accent=/background[^;]*(#855cd6|rgb\(133, 92, 214\)|var\(--ac)/i.test(css);let d=''
  for(const m of css.matchAll(/([-\w]+):\s*((?:[^;(]|\([^)]*(?:\([^)]*\))?[^)]*\))+)/g)){
   const[,p,v]=m;if(!/color|background|border|outline|shadow|fill|stroke|^--/.test(p))continue
   const text=/^(color|fill|stroke|caret-color)$/.test(p)||/^--.*(tx|text|fg|ink)/.test(p)
   d+=`${p}:${/shadow/.test(p)?v:flip(v,text,!db,accent)};`}
  if(d)res+=`@media (prefers-color-scheme:${db?'light':'dark'}){${r.selectorText}{${d}}}`
 }
 return res}
const done=new WeakSet
function add(node,darkFile){
 if(done.has(node)||node.dataset.theme||node.id==='su-css')return
 let rules
 try{rules=node.sheet.cssRules;if(!rules.length)return}catch(e){
  const t=(window.ES_SHEETS||{})[(node.getAttribute('href')||'').replace('./','')];if(!t)return
  const s=new CSSStyleSheet;s.replaceSync(t);rules=s.cssRules}
 done.add(node);const el=document.createElement('style');el.dataset.theme='1';el.textContent=convert(rules,darkFile);node.after(el)}
const scan=()=>document.querySelectorAll('style,link[rel=stylesheet]').forEach(n=>{if(!/fontstudio/.test(n.getAttribute('href')||''))add(n)})
const mq=matchMedia('(prefers-color-scheme: dark)'),sync=()=>document.documentElement.setAttribute('data-theme',mq.matches?'dark':'light')
sync();mq.addEventListener('change',sync)
function start(){const base=document.createElement('style');base.dataset.theme='1'
 base.textContent=`:root{color-scheme:light dark}
#btnTheme{display:none!important}
@media(prefers-color-scheme:dark){body{background:#1b1c22;color:#e6e6ee}input,select,textarea{background-color:#272933;color:#e6e6ee}.su-menu,button.su-more{background:#262833!important;color:#e6e6ee!important}.su-menu button{color:#e6e6ee}.su-menu button:hover{background:#383a4a}}
@media(prefers-color-scheme:light){#ae,#three-editor{color:#22232b}}`
 document.head.prepend(base);scan();addEventListener('load',scan)
 new MutationObserver(scan).observe(document.head,{childList:true})}
document.readyState==='loading'?addEventListener('DOMContentLoaded',start):start()
})()
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>dispatchEvent(new Event('resize')))
