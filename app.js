import {items,normalize,sectionFor} from './library.js'
import {choose,eligible,guide,questions,efforts,difficulty,duration,record} from './dinner.js'
import {ui,book,page,save,render,go,back,el,box,row,flex,small,label,h,button,action,header,field,check,colored,portrait,icon,iconButton,dishIcon,mealImage,plate,swipe,ratingText,facts,notice} from './ui.js'
import {quick,draggable,undoRemoval} from './lists.js'
import './recipe.js'
import './matcher.js'
import {boot,net} from './link.js'

const open=item=>go('recipe',{item})
const narrow=()=>go('filters',{dinner:true})
const effort=r=>difficulty(r)?efforts[difficulty(r)]:''
function draw(){
  ui.picks=choose(book,eligible(book))
  if(ui.picks.length)save(false)
}
function shake(){
  ui.canPick=true
  draw();render({top:true})
  const wok=document.querySelector('.wok img')
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)wok?.animate([
    {transform:'rotate(0)'},{transform:'translateY(-13px) rotate(24deg)'},{transform:'rotate(-15deg)'},{transform:'rotate(0)'}],{duration:570})
}
function replace(item){
  const next=choose(book,eligible(book),ui.picks.map(p=>p.row),item)[0]
  if(!next){notice('No other meals fit right now.');return}
  ui.skipped.add(normalize(item.text));ui.skipped.add(item.id)
  if(++ui.replacements>=3)ui.canPick=true
  ui.picks[ui.picks.findIndex(p=>p.row===item)]=next
  save(false);render()
}
// Measure the actual titles, illustrations and controls. Like Compose's FloatingTrio,
// keep the staggered triangle until real text requires a taller table.
let layoutObserver
function arrange(table){
  if(!table.isConnected)return
  const width=table.clientWidth
  const main=table.parentElement
  const landscape=matchMedia('(min-width:590px) and (max-height:580px)').matches
  const controls=[...main.children].filter(n=>n!==table)
  const height=Math.max(200,document.documentElement.clientHeight-12-
    (landscape?0:controls.reduce((sum,n)=>sum+n.offsetHeight,0)))
  const spots=[...table.children]
  const wide=width>=760&&spots.length===3
  const places=wide?[[.18,.45,.34],[.5,.57,.32],[.82,.4,.34]]:
    spots.length===1?[[.5,.45,.86]]:spots.length===2?[[.37,.32,.64],[.63,.68,.64]]:
    [[.48,.2,.8],[.25,.60,.5],[.75,.74,.5]]
  table.classList.remove('compact-plates')
  for(const [i,spot] of spots.entries()){
    const text=spot.querySelector('.dish').textContent
    const longest=text.split(/\s/).reduce((n,word)=>Math.max(n,word.length),1)
    const fraction=Math.max(places[i][2],!wide&&text.length>40 ? .76 : 0)
    const slot=Math.max(width*fraction,Math.min(width-12,54+longest*10))
    spot.style.width=(wide?width*fraction:slot)+'px'
  }
  const cluster=Math.min(height,width*1.03)
  for(const limit of [54,36,28,23,21]){
    // Three tall illustrated dishes can crowd a small phone. Let the text sit
    // beside each drawing before asking the user to scroll past the controls.
    const compact=limit===21&&!wide
    if(compact){
      table.classList.add('compact-plates')
      for(const spot of spots)spot.style.width='96%'
    }
    table.style.setProperty('--limit',limit/16+'rem')
    const used=[]
    for(const [i,spot] of spots.entries()){
      const plate=spot.firstElementChild
      const w=plate.offsetWidth,h=plate.offsetHeight
      const x=Math.max(7,Math.min(width-w-7,places[i][0]*width-w/2))
      const vertical=compact?(i+.5)/spots.length:places[i][1]
      let y=Math.max(9,(height-cluster)/2+vertical*cluster-h/2)
      for(const prev of used){
        if(x<prev.x+prev.w-20&&prev.x<x+w-20)y=Math.max(y,prev.y+prev.h+(compact?3:-6))
      }
      used.push({x,y,w,h,spot})
    }
    const min=Math.min(...used.map(p=>p.y)),max=Math.max(...used.map(p=>p.y+p.h))
    if(max-min+18>height&&limit>21)continue
    const shift=Math.min(min-9,Math.max(0,max+9-height))
    table.style.height=Math.ceil(Math.max(height,max+9-shift))+'px'
    for(const {x,y,w,spot} of used){
      spot.style.left=(x-(spot.offsetWidth-w)/2)+'px'
      spot.style.top=(y-shift)+'px'
    }
    break
  }
}
function layoutTable(table){
  if(!table.isConnected)return
  layoutObserver?.disconnect()
  layoutObserver=new ResizeObserver(()=>arrange(table))
  for(const node of table.parentElement.children)if(node!==table)layoutObserver.observe(node)
  arrange(table)
  document.fonts.ready.then(()=>arrange(table))
}
window.addEventListener('resize',()=>{
  const table=document.querySelector('.dinner .table')
  if(table)arrange(table)
})
function dinner(){
  layoutObserver?.disconnect()
  const all=items(book.meals)
  const people=book.meals.sections
  const head=header('Tonight',[
    (book.draws.length>0||Object.keys(book.meals.history.shown).length>0)&&iconButton('history','Suggestion history',()=>go('recent')),
    all.length>0&&iconButton('sieve','Dinner filters',narrow)],true)
  const matcher=net.hasAccess&&button([icon('heart'),'Dinner Matcher'],()=>go('matcher'),'row matcher-button')
  if(!all.length)return [head,undoRemoval(),box('intro stack',icon('bowl','large'),el('h2','question','What do you like to eat?'),
    'Enter a name or paste one meal per line.',quick(people[0]),button('Browse sections',()=>go('meals')),matcher)]
  const pool=eligible(book)
  if(!ui.picks||!ui.picks.length&&pool.length||ui.picks.some(p=>!pool.some(m=>m.row===p.row)))draw()
  const sources=box('sources',label('Suggest from'),box('people',people.map(s=>{
    const yes=!book.omitted.includes(s.id)
    const b=colored(button([portrait(s),el('span','person-name',s.text||'Untitled section')],()=>{
      book.omitted=yes?[...book.omitted,s.id]:book.omitted.filter(id=>id!==s.id)
      draw();save(false);render()
    },'person'),s)
    b.setAttribute('aria-pressed',yes)
    return draggable(b,s)
  })),book.filters.length>0&&button(book.filters.map(c=>facts(c.name,c.label)).join('  /  '),narrow,'summary'))
  const count=ui.picks.length
  const wildcard=ui.picks.filter(p=>p.reason==='Wildcard').length>1
  const table=count?box('table stars count'+count,
    ui.picks.map(({row:item,reason},i)=>{
      const r=item.recipe||{},s=sectionFor(book.meals,item.id)
      const details=facts(s?.text,duration(r.minutes),effort(r))
      const plateButton=plate(item,details,i,()=>open(item),wildcard&&reason==='Wildcard'?'':reason)
      plateButton.dataset.tip='Swipe left or right to replace this meal'
      plateButton.onkeydown=e=>{
        if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();replace(item)}
      }
      return box('spot pos'+i+(item.text.length>40?' long':''),swipe(plateButton,()=>replace(item)))
    })):
    box('center stack',h(all.every(r=>r.meta?.disabled)?'All meals are archived':people.every(s=>book.omitted.includes(s.id))?'Choose who’s eating':'No meals fit yet'),
      book.filters.length>0&&button('Clear filters',()=>{book.filters=[];draw();save(false);render()}),
      book.omitted.length>0&&button('Include everyone',()=>{book.omitted=[];draw();save(false);render()}),
      button('Browse meals',()=>go('meals')))
  if(count)requestAnimationFrame(()=>layoutTable(table))
  return [head,sources,table,box('dinner-actions bottom',box('row wrap',
    !!count&&ui.canPick&&button([icon('cloche'),'Pick for me'],()=>go('pick',{step:1,answers:[],prompts:[]}), 'tab cloche'),matcher),
    !!count&&button([icon('wok'),count===3?'Shake':'Draw again'],shake,'tab wok'))]
}
function recent(){
  let last
  const map=new Map(items(book.meals).map(row=>[row.id,row]))
  const ids=new Set(book.draws.flatMap(batch=>batch.ids))
  const earlier=Object.entries(book.meals.history.shown).filter(([id])=>!ids.has(id)).sort((a,b)=>b[1]-a[1]).map(([id])=>id)
  const batches=[...book.draws,{ids:earlier}].map(batch=>({...batch,ids:batch.ids.filter(id=>map.has(id))})).filter(batch=>batch.ids.length)
  return [header('History'),box('stack',!batches.length&&small('No previous suggestions here.'),batches.map(batch=>{
    const date=new Date(batch.time),day=batch.time?date.toLocaleDateString(undefined,{dateStyle:'medium'}):'Earlier suggestions'
    const title=day!==last&&h(day)
    last=day
    return [title,batch.time&&label(date.toLocaleTimeString(undefined,{timeStyle:'short'})),
      box('batch',batch.ids.map(id=>{
        const item=map.get(id)
        return colored(button([dishIcon(item),flex(h(item.text)),small(duration(item.recipe?.minutes))],()=>open(item),'row entry'),sectionFor(book.meals,id))
      }))]
  }))]
}

const occasions=[
  ['Weeknight','Quick and easy with what’s on hand','bowl'],
  ['Healthy','Meals rated 4 or 5 for health','basket'],
  ['Exploration','Try new ideas and meals I haven’t seen yet','ideas'],
  ['Weekend treat','Time to cook and room for a shopping trip','recipe_book'],
  ['Use what I have','Start with pantry staples and recent groceries','jar'],
  ['A safe bet','Lean on my favourites','heart']
]
function pick(p){
  const top=()=>render({top:true})
  if(p.result){
    const item=p.result,r=item.recipe||{}
    const image=mealImage(item,'hero')
    if(image)image.onerror=()=>image.parentElement?.remove()
    return [header('Tonight'),el('h2','large-name center-title','We’re having'),
      box('stars decision',
        image&&button(image,()=>open(item),'open-photo','Open '+item.text),
        plate(item,facts(ratingText(r),effort(r),r.health&&'Health '+r.health+'/5'),0,()=>open(item),r.favourite?'Favourite':'',false)),
      box('bottom',action('Open recipe',()=>open(item)))]
  }
  const leave=()=>{if(p.step===1)back();else{p.step--;top()}}
  const head=header('Pick for me',label(p.step+' of 3'),false,'Back',leave)
  const g=guide(book,ui.skipped,p.occasion,p.answers.slice(0,p.step-2))
  const begin=occasion=>{
    if(p.occasion!==occasion){p.answers=[];p.prompts=[]}
    p.occasion=occasion;p.step=2;top()
  }
  if(p.step===1)return [head,box('stack',el('h2','question','What kind of night is it?'),
    !g.regular.length&&small('No meals left in this selection.'),
    occasions.filter(([title])=>g.regular.length||title==='Exploration'&&g.all.length).map(([title,hint,art])=>
      button([icon(art),flex(h(title),small(hint))],()=>begin(title),'row occasion'+(p.occasion===title?' selected':'')))),
    box('bottom row',g.regular.length?button('Skip',()=>begin(null)):button('Return to Dinner',back))]
  if(!g.pool.length)return [head,box('stack',h('No meals in this selection have a health score of 4 or 5.'),
    button('Choose another night',()=>{p.step=1;top()}),button('Return to Dinner',back))]
  const i=p.step-2
  const prompt=p.prompts[i]??=g.prompt()
  const {topic,options}=prompt
  const answer=p.answers[i]??={topic,selected:[],typed:''}
  const single=['Health','Time','Effort'].includes(topic)
  const selected=()=>[...answer.selected,...answer.typed.split(',').map(s=>s.trim()).filter(Boolean)]
  function advance(skip){
    const response={topic,selected:skip?[]:selected()}
    if(i===0){
      p.answers[0]={...response,typed:''};p.answers.length=1;p.prompts.length=1;p.step=3
    }else{
      p.result=g.decide([p.answers[0],response])
      if(p.result){record(book,[p.result]);save(false)}
    }
    top()
  }
  const next=action(i?'Pick for me':'Next',()=>advance(false))
  next.hidden=!selected().length
  return [head,box('stack',el('h2','question',questions[topic]),!single&&options.length>0&&small('Pick one or more.'),
    options.map(text=>{
      const c=check(h(text),answer.selected.includes(text),on=>{
        answer.selected=single?[text]:on?[...answer.selected,text]:answer.selected.filter(v=>v!==text)
        if(single)render();else next.hidden=!selected().length
      })
      c.classList.add('option')
      if(single)c.querySelector('input').type='radio'
      return c
    }),
    (topic==='Ingredients'||!options.length)&&[field('Ingredient or keyword',answer.typed,v=>{answer.typed=v;next.hidden=!selected().length}),
      small('I’ll look in meal names and ingredients.')]),
    box('bottom row between',button('Skip',()=>advance(true)),next)]
}

// The same three alternating strokes, duration and impulse thresholds as DinnerShake.
if(window.DeviceMotionEvent&&matchMedia('(pointer:coarse)').matches){
  const motion=window.DeviceMotionEvent,permission=motion.requestPermission
  let enabled=!permission,axes=[],last=0,cooldown=0
  ui.motion=()=>check('Shake to draw',enabled&&book.motion!==false,async on=>{
    if(on&&permission){
      try{enabled=await motion.requestPermission()==='granted'}catch{enabled=false}
      if(!enabled)notice('Allow motion access in your browser to shake for dinner.',true)
    }
    book.motion=on&&enabled;save(false);render()
  })
  window.addEventListener('devicemotion',e=>{
    if(!enabled||book?.motion===false||page()?.name!=='dinner'||!ui.picks?.length||document.hidden||document.querySelector('dialog').open)return
    const ms=e.timeStamp
    if(ms-last>250)axes=[]
    last=ms
    if(ms<cooldown)return
    for(const k of ['x','y','z']){
      const a=e.acceleration?.[k]
      if(!(Math.abs(a)>=4))continue
      const axis=axes[k]??={strokes:0}
      const gap=ms-axis.time
      if(axis.dir!==Math.sign(a)||gap>200){
        if(!axis.hit||axis.dir===Math.sign(a)||gap>400||ms-axis.start>1800)axis.strokes=0
        if(!axis.strokes)axis.start=ms
        Object.assign(axis,{dir:Math.sign(a),hit:false,duration:0,impulse:0})
      }else if(gap>0&&gap<=80){axis.duration+=gap;axis.impulse+=Math.abs(a)*gap/1000}
      axis.time=ms
      if(!axis.hit&&axis.duration>=60&&axis.impulse>=.35){
        axis.hit=true
        if(++axis.strokes>=3){cooldown=ms+1500;axes=[];shake();break}
      }
    }
  })
}
Object.assign(ui.pages,{dinner,recent,pick})
boot()
