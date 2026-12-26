import {tr,language,sectionName,mealName,ingredientLabel,foodLabel,detail} from './language.js'
import {items,normalize,sectionFor,includedInDinner} from './library.js'
import {activePicks,drawDinner,discardSuggestion,dinnerSections,dinnerIndex,matches,filterSummary,guide,questions,efforts,difficulty,duration,record} from './dinner.js'
import {ui,book,page,save,render,go,back,el,box,flex,small,label,h,button,action,header,field,check,colored,portrait,icon,iconButton,dishIcon,mealImage,plate,swipe,ratingText,facts,notice,focus} from './ui.js'
import {quick,draggable,undoRemoval} from './lists.js'
import './recipe.js'
import './matcher.js'
import {boot} from './link.js'

const open=item=>go('recipe',{item})
const narrow=()=>go('filters',{dinner:true})
const effort=r=>difficulty(r)?tr(efforts[difficulty(r)]):''
let appliedFilters=[]
function draw(fillOnly=false){
  const before=book.draws
  ui.picks=drawDinner(book,ui.picks,fillOnly)
  appliedFilters=book.filters
  if(book.draws!==before)save(false)
}
function shake(){
  ui.canPick=true
  draw();render({top:true})
  const wok=document.querySelector('.wok img')
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)wok?.animate([
    {transform:'rotate(0)'},{transform:'translateY(-13px) rotate(24deg)'},{transform:'rotate(-15deg)'},{transform:'rotate(0)'}],{duration:570})
}
function replace(item){
  const next=discardSuggestion(book,ui.picks,item)
  if(!next){notice(tr('No other meals fit right now.'));return}
  ui.skipped.add(normalize(item.text));ui.skipped.add(item.id)
  if(++ui.replacements>=3)ui.canPick=true
  if(next.length===ui.picks.length)save(false)
  ui.picks=next
  render()
}
function addSuggestion(item){
  ui.picks=activePicks(book,[...(ui.picks||[]),{row:item,reason:''}])
  ui.revealSuggestion=normalize(item.text)
  back()
}
function add(){
  const meals=dinnerIndex(book,true).meals
  const present=new Set(ui.picks.map(p=>normalize(p.row.text)))
  const list=box('batch')
  function search(query){
    const results=matches(meals,[],query)
    list.replaceChildren(...results.map(({row:item,s})=>{
      const added=present.has(normalize(item.text))
      const b=button([dishIcon(item),flex(h(mealName(item)),small(sectionName(s))),added&&label(tr('Added'))],
        ()=>addSuggestion(item),'row entry')
      b.disabled=added
      return colored(b,s)
    }))
    if(!results.length)list.append(small(tr('No matching meals.')))
    window.scrollTo(0,0)
  }
  const input=field(tr('Search meals'),'',search)
  search('')
  focus(input)
  return [box('search-suggestions',header(tr('Add suggestion')),input),list]
}
function plateActions(node,pick,i){
  const discard=ui.picks.length>3?'remove':'replace'
  node.dataset.focusKey='plate-'+i
  node.setAttribute('aria-keyshortcuts','P ArrowLeft ArrowRight')
  function update(){
    node.querySelector('.pin')?.remove()
    if(pick.pinned)node.append(icon('dinner_pin','pin'))
    const pin=pick.pinned?'unpin':'pin'
    node.dataset.tip=tr('Hold or press P to ')+tr(pin)+tr('. Swipe or use arrow keys to ')+tr(discard)+'.'
    node.setAttribute('aria-description',(pick.pinned?tr('Pinned. '):'')+node.dataset.tip)
  }
  function toggle(){
    if(!pick.pinned&&ui.picks.filter(p=>p.pinned).length>=3)return notice(tr('Unpin a meal first. You can pin up to three.'))
    pick.pinned=!pick.pinned
    update()
  }
  update()
  node.onkeydown=e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
    if(e.key.toLowerCase()==='p'){e.preventDefault();toggle()}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();replace(pick.row)}
  }
  return swipe(node,()=>replace(pick.row),false,toggle)
}
// Measure the actual titles, illustrations and controls. Like Compose's FloatingTrio,
// keep the staggered triangle when it fits above the actions.
let layoutObserver
function arrange(table){
  if(!table.isConnected||table.classList.contains('expanded-plates'))return
  const width=table.clientWidth
  const main=table.parentElement
  const landscape=matchMedia('(min-width:590px) and (max-height:580px)').matches
  const controls=[...main.children].filter(n=>n!==table)
  const height=Math.max(1,Math.floor(document.documentElement.clientHeight-parseFloat(getComputedStyle(main).paddingTop)-
    (landscape?0:controls.reduce((sum,n)=>sum+n.getBoundingClientRect().height,0))))
  const spots=[...table.children]
  const wide=width>=760&&spots.length===3
  const places=wide?[[.18,.45,.34],[.5,.57,.32],[.82,.4,.34]]:
    spots.length===1?[[.5,.45,.86]]:spots.length===2?[[.37,.32,.64],[.63,.68,.64]]:
    [[.48,.2,.8],[.25,.60,.5],[.75,.74,.5]]
  table.classList.remove('compact-plates','dense-plates')
  table.style.height=height+'px'
  for(const [i,spot] of spots.entries()){
    spot.style.scale=''
    const text=spot.querySelector('.dish').textContent
    const longest=text.split(/\s/).reduce((n,word)=>Math.max(n,word.length),1)
    const fraction=Math.max(places[i][2],!wide&&text.length>40 ? .76 : 0)
    const slot=Math.max(width*fraction,Math.min(width-12,54+longest*10))
    spot.style.width=(wide?width*fraction:slot)+'px'
  }
  // Leave room for the corners of a tilted plate and the 3px vertical drift.
  const edge=Math.ceil(width*.035)+4
  const cluster=Math.min(height,width*1.03)
  for(const limit of [54,36,28,23,21]){
    const compact=limit===21
    if(compact){
      table.classList.add('compact-plates')
      for(const spot of spots)spot.style.width='96%'
    }
    table.style.setProperty('--limit',limit/16+'rem')
    if(compact){
      // Pack the measured rows together before reducing type or artwork.
      const total=()=>spots.reduce((sum,spot)=>sum+spot.offsetHeight,0)
      if(total()+2*edge>height)table.classList.add('dense-plates')
      const content=total()
      const scale=Math.min(1,height/(content+2*edge))
      const gap=Math.min(38,Math.max(0,(height-(content+2*edge)*scale)/(spots.length+1)))
      let y=(height-content*scale-gap*(spots.length-1))/2
      for(const [i,spot] of spots.entries()){
        const plate=spot.firstElementChild
        const w=plate.offsetWidth,h=spot.offsetHeight
        const x=Math.max(7,Math.min(width-w-7,places[i][0]*width-w/2))
        spot.style.left=(x-(spot.offsetWidth-w)/2)+'px'
        spot.style.top=(y-h*(1-scale)/2)+'px'
        spot.style.scale=scale
        y+=h*scale+gap
      }
      return
    }
    const used=[]
    for(const [i,spot] of spots.entries()){
      const plate=spot.firstElementChild
      const w=plate.offsetWidth,h=plate.offsetHeight
      const x=Math.max(7,Math.min(width-w-7,places[i][0]*width-w/2))
      const vertical=places[i][1]
      let y=Math.max(edge,(height-cluster)/2+vertical*cluster-h/2)
      for(const prev of used){
        if(x<prev.x+prev.w-20&&prev.x<x+w-20)y=Math.max(y,prev.y+prev.h)
      }
      used.push({x,y,w,h,spot})
    }
    const min=Math.min(...used.map(p=>p.y)),max=Math.max(...used.map(p=>p.y+p.h))
    if(max-min+2*edge>height)continue
    const shift=Math.min(min-edge,Math.max(0,max+edge-height))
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
  if(table.classList.contains('expanded-plates'))return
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
  const people=dinnerSections(book)
  // Only record draws when Suggestions is shown. Undoing edits, even in a
  // different order, must leave a hand-picked table and its history intact.
  const unchanged=appliedFilters.length===book.filters.length&&appliedFilters.every(previous=>
    book.filters.some(next=>next.name===previous.name&&next.id===previous.id))
  if(all.length)draw(unchanged)
  const head=header(tr('Suggestions'),[
    (book.draws.length>0||Object.keys(book.meals.history.shown).length>0)&&iconButton('history',tr('Suggestion history'),()=>go('recent')),
    all.length>0&&iconButton('sieve',tr('Suggestion filters'),narrow),
    people.some(s=>s.items.some(r=>!r.meta?.disabled))&&iconButton('add_suggestion',tr('Add suggestion'),()=>go('add'))],true)
  if(!all.length)return [head,undoRemoval(),box('intro stack',icon('bowl','large'),el('h2','question',tr('What do you like to eat?')),
    tr('Enter a name or paste one meal per line.'),people.length>0&&quick(people[0]),button(tr('Browse sections'),()=>go('meals')))]
  const sources=box('sources',box('people'+(people.length>6?' multi':' single'),people.map(s=>{
    const yes=!book.omitted.includes(s.id)
    const b=colored(button([portrait(s),el('span','person-name',sectionName(s))],()=>{
      book.omitted=yes?[...book.omitted,s.id]:book.omitted.filter(id=>id!==s.id)
      draw();save(false);render()
    },'person'),s)
    b.setAttribute('aria-pressed',yes)
    return draggable(b,s)
  })),book.filters.length>0&&button(filterSummary(book.filters),narrow,'summary'))
  const count=ui.picks.length
  const matching=new Set(matches(dinnerIndex(book).meals,book.filters).map(m=>m.row.id))
  const wildcard=ui.picks.filter(p=>p.reason==='Wildcard').length>1
  const table=count?box('table stars count'+count+(count>3?' expanded-plates compact-plates':''),
    ui.picks.map((pick,i)=>{
      const {row:item,reason}=pick
      const r=item.recipe||{},s=sectionFor(book.meals,item.id)
      const details=facts(s&&sectionName(s),duration(r.minutes),effort(r))
      const flag=!matching.has(item.id)?pick.fallback?tr('No more matching'):tr('Outside filters'):wildcard&&reason==='Wildcard'?'':reason
      const plateButton=plate(item,details,i%3,()=>open(item),detail(flag))
      return box('spot pos'+i+(mealName(item).length>40?' long':''),plateActions(plateButton,pick,i))
    })):
    box('center stack',h(!people.length?tr('No sections included for dinner'):all.every(r=>r.meta?.disabled)?tr('All meals are archived'):people.every(s=>book.omitted.includes(s.id))?tr('Choose a person or section'):tr('No meals fit yet')),
      book.filters.length>0&&button(tr('Clear filters'),()=>{book.filters=[];draw();save(false);render()}),
      book.omitted.length>0&&button(tr('Select all'),()=>{book.omitted=[];draw();save(false);render()}),
      button(tr('Browse meals'),()=>go('meals')))
  if(count)requestAnimationFrame(()=>{
    if(!table.isConnected)return
    layoutTable(table)
    if(ui.revealSuggestion){
      const i=ui.picks.findIndex(p=>normalize(p.row.text)===ui.revealSuggestion)
      focus(table.children[i]?.firstElementChild)
      delete ui.revealSuggestion
    }
  })
  return [head,sources,table,box('dinner-actions bottom',box('row wrap',
    !!count&&ui.canPick&&button([icon('cloche'),tr('Pick for me')],()=>go('pick',{step:1,answers:[],prompts:[]}), 'tab cloche')),
    !!count&&button([icon('wok'),count>=3?tr('Shake'):tr('Draw again')],shake,'tab wok'))]
}
function recent(){
  let last
  const present=new Set((ui.picks||[]).map(p=>normalize(p.row.text)))
  const map=new Map(items(book.meals).map(row=>[row.id,row]))
  const ids=new Set(book.draws.flatMap(batch=>batch.ids))
  const earlier=Object.entries(book.meals.history.shown).filter(([id])=>!ids.has(id)).sort((a,b)=>b[1]-a[1]).map(([id])=>id)
  const batches=[...book.draws,{ids:earlier}].map(batch=>({...batch,ids:batch.ids.filter(id=>map.has(id))})).filter(batch=>batch.ids.length)
  return [header(tr('History')),box('stack',!batches.length&&small(tr('No previous suggestions here.')),batches.map(batch=>{
    const date=new Date(batch.time),day=batch.time?date.toLocaleDateString(language,{dateStyle:'medium'}):tr('Earlier suggestions')
    const title=day!==last&&h(day)
    last=day
    return [title,batch.time&&label(date.toLocaleTimeString(language,{timeStyle:'short'})),
      box('batch',batch.ids.map(id=>{
        const item=map.get(id)
        return colored(box('row history-suggestion',
          button([dishIcon(item),flex(h(mealName(item)),small(duration(item.recipe?.minutes)))],()=>open(item),'row entry flex'),
          item.meta?.disabled?small(tr('Archived')):!includedInDinner(book,sectionFor(book.meals,id))?small(tr('Meals only')):present.has(normalize(item.text))?
            label(tr('Added')):button(tr('Restore'),()=>addSuggestion(item))),sectionFor(book.meals,id))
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
    return [header(tr('Pick for me')),el('h2','large-name center-title',tr('We’re having')),
      box('stars decision',
        image&&button(image,()=>open(item),'open-photo',tr('Open ')+mealName(item)),
        plate(item,facts(ratingText(r),effort(r),r.health&&tr('Health ')+r.health+'/5'),0,()=>open(item),r.favourite?tr('Favourite'):'',false)),
      box('bottom',action(tr('Open recipe'),()=>open(item)))]
  }
  const leave=()=>{if(p.step===1)back();else{p.step--;top()}}
  const head=header(tr('Pick for me'),label(p.step+tr(' of 3')),false,tr('Back'),leave)
  const g=guide(book,ui.skipped,p.occasion,p.answers.slice(0,p.step-2))
  const begin=occasion=>{
    if(p.occasion!==occasion){p.answers=[];p.prompts=[]}
    p.occasion=occasion;p.step=2;top()
  }
  if(p.step===1)return [head,box('stack',el('h2','question',tr('What kind of night is it?')),
    !g.regular.length&&small(tr('No meals left in this selection.')),
    occasions.filter(([title])=>g.regular.length||title==='Exploration'&&g.all.length).map(([title,hint,art])=>
      button([icon(art),flex(h(tr(title)),small(tr(hint)))],()=>begin(title),'row occasion'+(p.occasion===title?' selected':'')))),
    box('bottom row',g.regular.length?button(tr('Skip'),()=>begin(null)):button(tr('Return to Suggestions'),back))]
  if(!g.pool.length)return [head,box('stack',h(tr('No meals in this selection have a health score of 4 or 5.')),
    button(tr('Choose another night'),()=>{p.step=1;top()}),button(tr('Return to Suggestions'),back))]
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
  const next=action(i?tr('Pick for me'):tr('Next'),()=>advance(false))
  next.hidden=!selected().length
  return [head,box('stack',el('h2','question',tr(questions[topic])),!single&&options.length>0&&small(tr('Pick one or more.')),
    options.map(text=>{
      const c=check(h(topic==='Ingredients'?ingredientLabel(text):foodLabel(text)),answer.selected.includes(text),on=>{
        answer.selected=single?[text]:on?[...answer.selected,text]:answer.selected.filter(v=>v!==text)
        if(single)render();else next.hidden=!selected().length
      })
      c.classList.add('option')
      if(single)c.querySelector('input').type='radio'
      return c
    }),
    (topic==='Ingredients'||!options.length)&&[field(tr('Ingredient or keyword'),answer.typed,v=>{answer.typed=v;next.hidden=!selected().length}),
      small(tr('I’ll look in meal names and ingredients.'))]),
    box('bottom row between',button(tr('Skip'),()=>advance(true)),next)]
}

// The same three alternating strokes, duration and impulse thresholds as DinnerShake.
if(window.DeviceMotionEvent&&matchMedia('(pointer:coarse)').matches){
  const motion=window.DeviceMotionEvent,permission=motion.requestPermission
  let enabled=!permission,axes=[],last=0,cooldown=0
  ui.motion=()=>check(tr('Shake to draw'),enabled&&book.motion!==false,async on=>{
    if(on&&permission){
      try{enabled=await motion.requestPermission()==='granted'}catch{enabled=false}
      if(!enabled)notice(tr('Allow motion access in your browser to shake for dinner.'),true)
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
Object.assign(ui.pages,{dinner,recent,pick,add})
boot()
