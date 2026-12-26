import {tr,language,pageLanguage,chooseLanguage,mealName,cuisine} from './language.js'
import {artId} from './dish-art.js'
import {family,ideas,illustrations,notebook,photoURL,sectionDishes} from './library.js'
import {duration,visibleFilters} from './dinner.js'

const main=document.querySelector('main'),dialog=document.querySelector('dialog')
const live=document.querySelector('#notice')
export const ui={pages:{},path:[],skipped:new Set(),picks:null,canPick:false,replacements:0}
export let book
export const page=()=>ui.path.at(-1)
const storage=document.querySelector('#storage')
let db
const read=request=>new Promise((resolve,reject)=>{
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})
export async function load(){
  const req=indexedDB.open('food.notebook',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('local')
  db=await read(req)
  const saved=await read(db.transaction('local').objectStore('local').get('book'))
  ui.newNotebook=!saved
  book=saved??notebook()
  book.filters=visibleFilters(book.filters)
}
let saving=false,dirty=false
const receipts=[]
export function save(edit=true,committed){
  if(edit){
    ui.undoPaste=null;ui.undoDefaults=null
    if(ui.removed?.section){ui.removed.receipt?.remove();ui.removed=null}
  }
  if(committed)receipts.push(committed)
  dirty=true
  if(saving)return
  saving=true
  const fail=(message,conflict=false)=>{
    receipts.length=0
    storage.replaceChildren(message,button(conflict?tr('Reload'):tr('Retry'),()=>conflict?location.reload():save(false)))
    saving=false
  }
  function commit(){
    dirty=false
    const tx=db.transaction('local','readwrite')
    const store=tx.objectStore('local')
    const version=store.get('version')
    let conflict=false
    version.onsuccess=()=>{
      if((version.result??0)!==book.version){
        conflict=true
        return tx.abort()
      }
      store.put({...book,version:book.version+1},'book')
      store.put(book.version+1,'version')
    }
    tx.onabort=()=>fail(conflict?tr('Another tab changed your notebook. Reload to see it. Edits here are unsaved.'):
      tr('Changes are unsaved. Check browser storage. ')+(tx.error?.message||''),conflict)
    tx.oncomplete=()=>{
      book.version++
      storage.replaceChildren()
      if(dirty)commit()
      else {
        saving=false
        for(const done of receipts.splice(0))done()
      }
    }
  }
  commit()
}

export function el(tag,cls,...contents){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  node.append(...contents.flat(Infinity).filter(n=>n!=null&&n!==false&&n!==''))
  return node
}
export const box=(cls,...content)=>el('div',cls,...content)
export const row=(...content)=>box('row',...content)
export const flex=(...content)=>box('flex',...content)
export const small=text=>el('small','',text)
export const label=text=>el('span','label',text)
export const h=text=>el('h2','',text)
export const sectionTitle=(name,text)=>el('h2','row',icon(name),text)
export function button(text,click,cls='',name){
  const b=el('button',cls,text)
  b.type='button'
  if(name)b.setAttribute('aria-label',name)
  b.onclick=e=>{
    if(b.dataset.held){delete b.dataset.held;return}
    const result=click(e)
    if(result instanceof Promise){
      b.disabled=true
      result.catch(e=>notice(e.message,true)).finally(()=>b.disabled=false)
    }
  }
  return b
}
export const action=(text,click)=>button(text,click,'primary')
export const chip=(text,on,click)=>{
  const b=button(text,click,'chip')
  b.setAttribute('aria-pressed',!!on)
  return b
}
export function flagIcon(code,cls){
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
  svg.setAttribute('class',cls)
  svg.setAttribute('viewBox','0 0 24 16')
  svg.setAttribute('aria-hidden','true')
  use.setAttribute('href','art/flags.svg#'+code)
  svg.append(use)
  return svg
}
export function icon(name,cls=''){
  const img=el('img','icon '+cls)
  img.src='art/'+name+'.svg'
  img.alt=''
  img.draggable=false
  return img
}
export function tip(b,text){
  b.dataset.tip=text
  b.setAttribute('aria-label',text)
  let timer
  b.addEventListener('pointerdown',()=>{
    delete b.dataset.held
    timer=setTimeout(()=>{b.dataset.held='1';notice(b.dataset.tip)},550)
  })
  for(const name of ['pointermove','pointerup','pointercancel','pointerleave'])b.addEventListener(name,()=>clearTimeout(timer))
  return b
}
export const iconButton=(name,text,click)=>tip(button(icon(name),click,'icon-btn'),text)
export const dishIcon=item=>dishImage(artId(item))
export const mealImage=(item,cls)=>dishImage(artId(item),photoURL(item.recipe?.photo),cls)
export function dishImage(id,url=null,cls=''){
  const art=illustrations.has(id)&&'art/dishes/'+id+'.webp'
  if(!url&&!art)return null
  const img=el('img','photo '+cls)
  img.alt=''; img.draggable=false
  if(!url)img.classList.add('illustration')
  if(url&&art)img.addEventListener('error',event=>{
    event.stopImmediatePropagation()
    img.classList.add('illustration')
    img.src=art
  },{once:true})
  img.onerror=()=>img.remove()
  img.src=url||art
  return img
}
export function field(hint,value,change,{multi=false,submit=null,cls='',numeric=false,type='text'}={}){
  const node=el(multi?'textarea':'input',cls)
  if(multi)node.rows=1
  else node.type=type
  if(numeric){node.inputMode='numeric';node.maxLength=6}
  node.placeholder=hint;node.value=value??''
  node.setAttribute('aria-label',hint)
  node.autocomplete='off'
  node.oninput=()=>{
    if(numeric)node.value=node.value.replace(/\D/g,'').slice(0,6)
    if(multi)autosize(node)
    change(node.value,node)
  }
  if(submit){
    node.enterKeyHint='next'
    node.onkeydown=e=>{
      if(!e.isComposing&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit()}
    }
  }
  return node
}
function autosize(node){
  node.style.height='auto'
  node.style.height=node.scrollHeight+2+'px'
}
export function check(text,on,click,hint='',name=''){
  const input=el('input')
  input.type='checkbox';input.checked=on
  if(name)input.setAttribute('aria-label',name)
  input.onchange=()=>click(input.checked)
  return el('label','check',input,flex(text,hint&&small(hint)))
}
export function selector(caption,entries,select){
  const selectBox=el('select')
  selectBox.setAttribute('aria-label',caption)
  entries.forEach(([text,on],i)=>selectBox.append(new Option(text,String(i),!!on,!!on)))
  selectBox.onchange=()=>select(+selectBox.value)
  return el('label','selector',caption+' ▾',selectBox)
}
export const fmt=(n,unit)=>n+' '+tr(unit+(n===1?'':'s'))
export const facts=(...values)=>values.filter(Boolean).join('  ·  ')
let hide
export function notice(text,alert=false){
  clearTimeout(hide)
  live.replaceChildren(text)
  if(alert)live.append(button(tr('Dismiss'),()=>live.replaceChildren()))
  else hide=setTimeout(()=>live.replaceChildren(),3400)
}
export function focus(node){
  requestAnimationFrame(()=>{
    if(!node?.isConnected)return
    node.focus({preventScroll:true})
    node.scrollIntoView({block:'nearest'})
  })
}

export function render({top=false,restore=false,refocus}={}){
  const p=page()
  pageLanguage(p)
  if(ui.removed?.section&&ui.removed.page!==p)ui.removed=null
  const old=restore?p.scroll||0:top?0:window.scrollY
  const active=document.activeElement
  const focusKey=refocus||(main.contains(active)&&active.dataset.focusKey)
  const wasFocused=main.contains(active)&&active.matches('input:not([type=checkbox]),textarea')
  const name=wasFocused&&active.getAttribute('aria-label')
  const position=wasFocused&&[active.selectionStart,active.selectionEnd]
  const html=ui.pages[p.name](p)
  main.className=p.name
  main.replaceChildren(...[html].flat().filter(Boolean))
  document.title=(main.querySelector('h1')?.textContent||tr('Suggestions'))+' · Äta?'
  main.querySelectorAll('textarea').forEach(autosize)
  if(!top&&name){
    const next=[...main.querySelectorAll('input,textarea')].find(n=>n.getAttribute('aria-label')===name)
    if(next){
      next.focus({preventScroll:true})
      if(position[0]!=null)next.setSelectionRange(...position)
    }
  }
  window.scrollTo(0,old)
  const same=focusKey&&[...main.querySelectorAll('[data-focus-key]')].find(n=>n.dataset.focusKey===focusKey)
  if(same)same.focus({preventScroll:true})
  else if(top||restore)main.querySelector('h1')?.focus({preventScroll:true})
}
history.scrollRestoration='manual'
export function start(name,data={}){
  ui.path=[{...data,name}]
  history.replaceState({food:0},'',location.pathname)
  render({top:true})
}
export function go(name,data={}){
  dialog.close()
  page().scroll=window.scrollY
  history.pushState({food:ui.path.length},'',location.pathname)
  ui.path.push({...data,name})
  render({top:true})
}
export function back(){
  if(ui.path.length>1)history.back()
  else start('dinner')
}
window.addEventListener('popstate',event=>{
  if(location.hash||!page())return
  const n=event.state?.food
  if(n==null||n>=ui.path.length)return
  dialog.close()
  ui.path.length=n+1
  render({restore:true})
})
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!dialog.open&&!document.querySelector(':popover-open')&&ui.path.length>1)back()
})
export function menu(){
  const places=[
    ['dinner',tr('Suggestions'),'bowl'],['pick',tr('Pick for me'),'cloche'],[ui.hasAccess()?'matcher':'matcherAccess','Dinnr','heart'],
    ['meals',tr('Meals'),'recipe_book',fmt(book.meals.sections.reduce((n,s)=>n+s.items.length,0),'meal')],
    ['pantry',tr('Pantry'),'jar',fmt(book.pantry.sections.reduce((n,s)=>n+s.items.length,0),'ingredient')],
    ['shopping',tr('Shopping list'),'basket']
  ]
  const settings=[
    ['share',ui.hasAccess()?tr('Share & invite'):tr('Share meals'),'recipe_book'],
    ['transfer',tr('Import Export'),'copy',tr('Meals and Pantry')]
  ]
  function entry([name,title,art,note],primary){
    const active=page().name===name
    return button([icon(art),flex(primary?h(title):title,note&&small(note))],()=>{
      dialog.close()
      if(active)return
      if(name==='dinner')return start('dinner')
      if(['meals','pantry'].includes(name))ui[name]??={}
      go(name,name==='pick'?{step:1,answers:[],prompts:[]}:{})
    },'menu-row row'+(active?' selected':''))
  }
  const toEnglish=language==='sv'
  const flag=button(flagIcon(toEnglish?'GB':'SE','language-flag'),()=>{
    try{chooseLanguage(toEnglish?'en':'sv')}catch{
      dialog.querySelector('.language-error')?.remove()
      dialog.append(box('error language-error',tr('Language could not be saved. Allow site storage and try again.')))
      return
    }
    const offset=dialog.scrollTop
    render()
    menu()
    dialog.scrollTop=offset
    dialog.querySelector('.language').focus({preventScroll:true})
  },'menu-row language',toEnglish?tr('Switch to English'):tr('Switch to Swedish'))
  dialog.setAttribute('aria-label',tr('Menu'))
  dialog.replaceChildren(...places.map(item=>entry(item,true)),el('hr'),label(tr('Settings')),...settings.map(item=>entry(item,false)),flag)
  if(!dialog.open)dialog.showModal()
}
dialog.onclick=e=>{if(e.target===dialog&&e.clientX<dialog.getBoundingClientRect().left)dialog.close()}
export function header(title,actions=[],root=false,returnLabel=tr('Back'),leave=back){
  const titleNode=el('h1','flex',title)
  titleNode.tabIndex=-1
  return el('header','row'+(root?' root':''),!root&&button('‹ '+tr(returnLabel),leave),titleNode,actions,root&&iconButton('burger',tr('Menu'),menu))
}

const palette=['#f3c653','#a9c78d','#f3a77a','#de96ac','#7ad6d2','#c5a8f5','#8fbff7']
export function appearance(s){
  if(!book.appearance.has(s.id)){
    const index=Math.max(0,book.meals.sections.indexOf(s))
    const slot=book.meals.sections.slice(0,index).filter(g=>g.id&&!ideas(g)).length
    book.appearance.set(s.id,{index,slot,avatars:[]})
  }
  return book.appearance.get(s.id)
}
export const tint=s=>({usually:palette[1],often:palette[2],extras:palette[0]})[s.role]||
  (ideas(s)?palette[3]:palette[appearance(s).index%palette.length])
export function colored(node,s){
  node.style.setProperty('--color',tint(s))
  return node
}
export function portrait(s){
  const {slot,avatars}=appearance(s)
  if(!s.role&&avatars.length){
    const columns=Math.ceil(Math.sqrt(avatars.length))
    const group=box('portrait',avatars.map(id=>icon('avatar'+id)))
    group.style.setProperty('--columns',columns)
    return group
  }
  if(!s.role&&sectionDishes.has(s.id))return dishImage(sectionDishes.get(s.id),null,'portrait')
  const name=s.role||(!s.id?'usually':ideas(s)?'ideas':family(s)?'family':'face'+slot%4)
  return icon(name,'portrait')
}
export function plate(row,detail,slot,open,reason='',image=true){
  const title=mealName(row)
  let seed=17
  for(let i=0;i<row.id.length;i++)seed=(seed*31+row.id.charCodeAt(i))&0x7fffffff
  const node=button([image&&dishIcon(row),el('span','dish',title),detail&&small(detail),reason&&label(reason)],open,'plate slot'+slot)
  const size=title.length<=9?54:title.length<=16?46:title.length<=28?38:31
  const word=title.split(/\s/).reduce((n,x)=>Math.max(n,x.length),1)
  node.style.setProperty('--title',size/16+'rem')
  node.style.setProperty('--word',Math.max(1,word*.56))
  node.style.setProperty('--tilt',(slot%2?1:-1)*(1.4+(seed%17)/8)+'deg')
  node.style.setProperty('--delay',(-slot*3)+'s')
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 100 100')
  svg.setAttribute('preserveAspectRatio','none')
  svg.setAttribute('aria-hidden','true')
  const arc=n=>Math.sign(n)*Math.abs(n)**.75
  for(const scale of [1,.90]){
    const path=document.createElementNS(svg.namespaceURI,'polygon')
    const points=Array.from({length:48},(_,i)=>{
      const a=i*Math.PI/24,w=50*scale*(1+.035*Math.sin(a*3+seed%7)+.02*Math.cos(a*5+seed%11))
      return [50+w*arc(Math.cos(a)),50+w*arc(Math.sin(a))].join(',')
    })
    path.setAttribute('points',points.join(' '))
    path.setAttribute('vector-effect','non-scaling-stroke')
    svg.append(path)
  }
  node.prepend(svg)
  return node
}
export function swipe(node,perform,diagonal=false,hold=null){
  node.classList.add('swipe')
  if(diagonal)node.classList.add('corners')
  let start,timer
  if(hold)node.oncontextmenu=e=>e.preventDefault()
  node.onpointerdown=e=>{
    if(e.button||!e.isPrimary)return
    start={x:e.clientX,y:e.clientY}
    delete node.dataset.held
    if(node.tagName==='BUTTON')node.setPointerCapture(e.pointerId)
    if(hold)timer=setTimeout(()=>{
      if(!start||!node.isConnected)return
      start=null
      node.dataset.held='1'
      hold()
    },550)
  }
  node.onpointermove=e=>{
    if(!start)return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    if(Math.max(Math.abs(dx),Math.abs(dy))>6)clearTimeout(timer)
    if(!diagonal&&!node.dataset.held&&Math.abs(dy)>Math.max(6,Math.abs(dx))){start=null;return}
    if(Math.abs(dx)>6||diagonal&&Math.abs(dy)>6){
      if(node.hasPointerCapture(e.pointerId)===false&&e.buttons)node.setPointerCapture(e.pointerId)
      node.dataset.held='1'
      node.style.transform=`translate(${dx}px,${diagonal?dy:0}px) rotate(${dx/17}deg)`
    }
  }
  const clear=()=>{clearTimeout(timer);start=null;node.style.transform=''}
  node.onpointercancel=clear
  node.onpointerup=e=>{
    if(!start)return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    clear()
    const horizontal=Math.abs(dx)>=Math.max(46,node.clientWidth*.28)&&Math.abs(dx)>Math.abs(dy)
    if(diagonal?Math.abs(dx)>=46&&Math.abs(dy)>=32:horizontal)perform(dx>0,dy<0)
  }
  return node
}
export function ratingText(r){
  return facts(duration(r.minutes),cuisine(r.cuisine))
}
