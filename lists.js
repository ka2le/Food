import {tr,language,sectionName,mealName,ingredientLabel,foodLabel,detail,cuisine} from './language.js'
import {key,section,sectionRemoval,applySectionRemoval,family,items,normalize,includedInDinner,setDinnerSection,archiveMeal} from './library.js'
import {dinnerIndex} from './dinner.js'
import {looks} from './vocabulary.js'
import {cuisineRegions,cuisineFlag,cuisineRegion,healthRange,withHealth} from './dinner.js'
import {filterSummary,cuisineOf,index,distinct,matches,toggle,lines,ratings,score,duration,efforts,ingredientGroup,groups} from './dinner.js'
import {mealRound,restaurant,sectionKey} from './meal-round.js'
import {ui,book,page,save,render,go,back,el,box,row,flex,small,label,h,button,action,chip,iconButton,fmt,header,dishIcon,facts,field,focus,check,tip,colored,portrait,appearance,icon,menu,selector} from './ui.js'

const mealViews={Sections:'recipe_book',Alphabetical:'alphabetical',Cuisine:'cuisine',Effort:'effort',Health:'health'}
const ordered=['Rating','Ingredients','Avoid','Time','Sections','Complexity']
const edit=()=>{save();render()}
const toggleSet=(set,id)=>set.has(id)?set.delete(id):set.add(id)
const sectionLabel=s=>sectionName(s)
export function quick(s,type='meals'){
  const person=type==='person',shopping=type==='shopping'
  const hint=person?tr('New person/section'):shopping?tr('Add an item'):type==='pantry'?tr('Add ingredient'):tr('Add to ')+sectionLabel(s)
  const id=type+'/'+(s?.id||'')
  function submit(){
    const names=lines(fieldNode.value)
    if(!names.length)return
    let next=s
    if(person){
      next=section(names.join(' '))
      book.meals.sections.push(next)
    }else{
      const list=shopping?book.shopping:s.items
      for(const text of names)list.push({id:key(),text,checked:false,...(type==='meals'&&{meta:{disabled:false}})})
    }
    book.drafts.delete(id)
    save()
    if(page().name==='dinner'){
      ui.meals={target:s.id}
      go('meals')
    }else{
      page().target=shopping?'shopping':next.id
      render()
    }
  }
  const add=button(tr('Add'),submit)
  const fieldNode=field(hint,book.drafts.get(id),(value)=>{
    add.hidden=!value.trim()
    // Undo must not hide a draft in a newly created Unfiled group.
    if(id==='meals/'&&value.trim()&&ui.removed?.section&&!ui.removed.section.before.some(s=>!s.id)){
      ui.removed.receipt?.remove()
      ui.removed=null
    }
    book.drafts.set(id,value);save(false)
  },{multi:!person,submit,cls:'flex'})
  add.hidden=!fieldNode.value.trim()
  const target=shopping?'shopping':s?.id
  if(target!=null&&page().target===target){
    delete page().target
    focus(fieldNode)
  }
  return box('row quick',fieldNode,add)
}
export function remove(list,item){
  const at=list.indexOf(item)
  list.splice(at,1)
  const installation=book.defaultMeals?.owned.get(item.id)
  if(installation)book.defaultMeals.owned.delete(item.id)
  ui.removed={list,at,item,installation}
  save()
}
export function undoRemoval(){
  const removed=ui.removed
  if(!removed||removed.section)return null
  return box('row undo',flex(small(tr('Removed ')+mealName(removed.item))),button(tr('Undo'),()=>{
    removed.list.splice(removed.at,0,removed.item)
    if(removed.installation)book.defaultMeals.owned.set(removed.item.id,removed.installation)
    ui.removed=null;edit()
  }),iconButton('close',tr('Dismiss'),()=>{ui.removed=null;render()}))
}

function moveItem(source,target,after){
  if(source===target)return
  const heading='items' in source
  const groups=book.meals.sections
  const from=heading?groups:groups.find(g=>g.items.includes(source))?.items
  const into=heading?groups:'items' in target?target.items:groups.find(g=>g.items.includes(target))?.items
  if(!from||!into||heading&&!('items' in target)||heading&&(!target.id||!source.id))return
  groups.forEach(appearance)
  const at=from.indexOf(source)
  if(!heading)book.defaultMeals?.owned.delete(source.id)
  from.splice(at,1)
  if(heading)into.splice(into.indexOf(target)+(at<=into.indexOf(target)?1:0),0,source)
  else if('items' in target)into.push(source)
  else into.splice(into.indexOf(target)+(after?1:0),0,source)
  edit()
}
// Long press keeps vertical scrolling available until a drag starts.
export function draggable(node,item,handle=node){
  node.dropTarget=item
  let active=false,over,after,timer,frame,speed=0,origin
  const clear=()=>{
    clearTimeout(timer);cancelAnimationFrame(frame)
    over?.classList.remove('before','after')
    handle.classList.remove('dragging')
    over=null;origin=null;active=false
  }
  function scroll(){
    if(!active)return
    if(speed)window.scrollBy(0,speed)
    frame=requestAnimationFrame(scroll)
  }
  handle.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary||e.target.matches('input,textarea'))return
    clear()
    origin={x:e.clientX,y:e.clientY}
    timer=setTimeout(()=>{
      if(!handle.isConnected)return
      active=true;speed=0
      handle.setPointerCapture(e.pointerId)
      handle.classList.add('dragging')
      scroll()
    },e.pointerType==='mouse'?150:380)
  })
  handle.addEventListener('pointermove',e=>{
    if(!origin)return
    if(!active){
      if(Math.hypot(e.clientX-origin.x,e.clientY-origin.y)>9)clear()
      return
    }
    speed=e.clientY<90?-9:e.clientY>innerHeight-65?9:0
    over?.classList.remove('before','after')
    over=document.elementFromPoint(e.clientX,e.clientY)
    while(over&&!over.dropTarget)over=over.parentElement
    if(over&&over!==node){
      const rect=over.getBoundingClientRect()
      after=e.clientY>rect.y+rect.height/2||'items'in over.dropTarget
      over.classList.add(after?'after':'before')
    }
  })
  handle.addEventListener('touchmove',e=>{if(active&&e.cancelable)e.preventDefault()},{passive:false})
  handle.addEventListener('pointerup',()=>{
    const target=over?.dropTarget
    if(active&&target&&target!==item){clear();moveItem(item,target,after)}
    else clear()
  })
  handle.addEventListener('pointercancel',clear)
  handle.addEventListener('contextmenu',e=>e.preventDefault())
  handle.addEventListener('keydown',e=>{
    if(!e.altKey||!['ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    const rows='items'in item?book.meals.sections:items(book.meals)
    const forward=e.key==='ArrowDown'||e.key==='ArrowRight',to=rows[rows.indexOf(item)+(forward?1:-1)]
    if(to)moveItem(item,to,forward)
  })
  return node
}
function picker(s,p){
  const choices=appearance(s).avatars
  p.tab??=Math.floor((choices[0]||0)/10)
  p.several??=family(s)||choices.length>1
  const done=()=>{p.picker=null;render()}
  return box('picker stack',box('row wrap',check(tr('Pick several'),p.several,v=>p.several=v),
    choices.length>0&&button(tr('Reset'),()=>{appearance(s).avatars=[];edit()}),button(tr('Done'),done)),
    box('chips',[tr('Men'),tr('Women'),tr('Kids'),tr('Animals & fun')].map((name,i)=>chip(name,i===p.tab,()=>{p.tab=i;render()}))),
    box('picker-grid',Array.from({length:10},(_,i)=>{
      const id=p.tab*10+i
      const b=button(icon('avatar'+id),()=>{
        if(p.several)appearance(s).avatars=choices.includes(id)?choices.filter(x=>x!==id):[...choices,id]
        else {appearance(s).avatars=[id];p.picker=null}
        edit()
      },'face')
      b.setAttribute('aria-pressed',choices.includes(id))
      return tip(b,tr(looks[id]))
    })))
}
function summary(m,facet,archive=false){
  const {s,row:item,r}=m
  const detail=facts(duration(r.minutes),facet!=='Sections'&&sectionLabel(s),facet!=='Cuisine'&&cuisine(cuisineOf(item)),
    score(r)>0&&score(r)<4&&tr(ratings[score(r)]))
  const entry=colored(button([flex(h(mealName(item)),detail&&small(detail)),r.favourite&&icon('heart'),dishIcon(item)],
    ()=>go('recipe',{item}),'entry row tear flex'),s)
  if(facet==='Sections')draggable(entry,item)
  return archive?row(entry,iconButton('restore',tr('Restore ')+mealName(item),()=>{archiveMeal(item,false);edit()})):entry
}

function deleteControl(s,p,enter,prompt){
  function apply(plan){
    if(plan.destination!==sectionRemoval(book,s)?.destination)return render()
    book.meals.sections.forEach(appearance)
    if(!applySectionRemoval(book,plan))return render()
    p.picker=null
    ui.meals.expanded.get('Sections').delete(s.id)
    ui.picks=null
    save()
    const deletion=ui.removed={section:plan,page:p,focus:true,until:Date.now()+60_000}
    setTimeout(()=>{
      if(ui.removed!==deletion)return
      deletion.receipt?.remove()
      ui.removed=null
    },60_000)
    render()
  }
  const trigger=iconButton('trash',tr('Delete section ')+sectionLabel(s),()=>{
    const plan=sectionRemoval(book,s)
    if(plan&&!s.items.length)return apply(plan)
    const cancel=button(tr('Cancel'),()=>{
      prompt.replaceChildren()
      trigger.disabled=false
      trigger.focus()
    },'muted')
    const message=plan?tr('Move ')+fmt(s.items.length,'meal')+tr(' to ')+tr(plan.destination)+'?'+
      (s.items.some(r=>r.meta?.disabled)?tr(' Archived meals stay archived.'):''):tr('Add or clear the unfinished meal first.')
    trigger.disabled=true
    const question=el('p','',message)
    question.setAttribute('role','status')
    prompt.replaceChildren(question,box('row wrap',cancel,
      plan?button(tr('Move and delete section'),()=>apply(plan)):button(tr('Edit draft'),enter)))
    prompt.onkeydown=e=>{
      if(e.key==='Escape'){e.stopPropagation();cancel.click()}
    }
    focus(cancel)
  })
  trigger.dataset.focusKey='delete/'+s.id
  return trigger
}

function undoSection(plan){
  const undo=button(tr('Undo'),()=>{
    if(ui.removed?.section!==plan||Date.now()>=ui.removed.until||!applySectionRemoval(book,plan,true))return
    ui.meals.expanded.get('Sections').add(plan.source.id)
    ui.picks=null
    save()
    render({refocus:'delete/'+plan.source.id})
  })
  if(ui.removed.focus){ui.removed.focus=false;focus(undo)}
  const receipt=box('row undo',flex(small(tr('Deleted ')+sectionLabel(plan.source))),undo,
    iconButton('close',tr('Dismiss'),()=>{ui.removed=null;render()}))
  ui.removed.receipt=receipt
  return receipt
}

function sectionBlock(s,rows,open,flip,adding,pantry,p){
  const title=sectionLabel(s),editing=open&&!!s.id
  function enter(){
    p.target=s.id
    if(!open)flip()
    else render()
  }
  const toggleButton=button(el('span',open?'arrow open':'arrow'),flip,'fold',(open?tr('Collapse '):tr('Expand '))+title)
  toggleButton.setAttribute('aria-expanded',open)
  const image=editing&&!pantry?tip(button([portrait(s),el('span','pen','✎')],()=>{
    p.picker=p.picker===s?null:s;p.tab=p.several=null;render()
  },'edit-face'),tr('Choose avatar for ')+title):button(portrait(s),flip,'edit-face',(open?tr('Collapse '):tr('Expand '))+title)
  const name=editing?field(tr('Section name'),title,v=>{
    if(!v.trim())return
    s.text=v;save()
    if(trash){
      trash.dataset.tip=tr('Delete section ')+sectionLabel(s)
      trash.setAttribute('aria-label',trash.dataset.tip)
    }
  },{cls:'transparent section-name'}):
    button(h(title),flip,'title')
  const prompt=editing&&adding&&!pantry&&box('delete-prompt')
  const count=small(fmt(rows.length,pantry?'ingredient':'meal'))
  const trash=prompt&&deleteControl(s,p,enter,prompt)
  const description=flex(name,count,
    pantry&&label(s.role==='usually'?tr('Starts unchecked'):tr('Starts checked')))
  const head=box('section row',toggleButton,image,description,trash,adding&&tip(button('+',enter,'plus'),tr('Add to ')+title))
  if(!editing)head.onclick=e=>{if(!e.target.closest('button'))flip()}
  if(!pantry)draggable(head,s,image)
  const entries=rows.map(item=>{
    if(!pantry)return summary(item,'Sections')
    const text=field(tr('Ingredient'),item.text,v=>{if(v.trim()){item.text=v;save()}},{cls:'transparent flex'})
    const del=iconButton('trash',tr('Remove ')+item.text,()=>{remove(s.items,item);render()})
    return box('row tear ingredient',text,del)
  })
  return colored(box('section-group'+(open?' expanded':''),head,open&&[
    prompt,!pantry&&box('dinner-choice',check(tr('Used in suggestions'),includedInDinner(book,s),on=>{
      setDinnerSection(book,s,on)
      save()
    })),
    p.picker===s&&picker(s,p),entries,adding&&quick(s,pantry?'pantry':'meals')]),s)
}

function pantry(p){
  const sections=book.pantry.sections
  ui.pantry??={}
  const expanded=ui.pantry.expanded??=new Set(sections.filter(s=>!s.items.length).map(s=>s.id))
  const fold=expanded.size>0&&iconButton('collapse',tr('Fold all'),()=>{expanded.clear();render()})
  return [header(tr('Pantry'),[fold],true),small(tr('These groups set what starts checked when shopping from a recipe.')),
    undoRemoval(),box('sections',sections.map(s=>sectionBlock(s,s.items,expanded.has(s.id),()=>{toggleSet(expanded,s.id);render()},true,true,p)))]
}
const narrow=(state,choices,query)=>{state.choices=choices;state.query=query;state.manual.clear();state.positions?.clear();render()}
function meals(p){
  const state=ui.meals??={}
  state.positions??=new Map()
  state.facet??='Sections';state.choices??=[];state.query??='';state.expanded??=new Map();state.manual??=new Set()
  const {facet,choices,query}=state
  const data=index(book.meals)
  const results=matches(data.meals,choices,query)
  const filtered=!!query||!!choices.length
  const openDeck=name=>go(name,{query,choices})
  const adding=facet==='Sections'&&!filtered
  const archived=items(book.meals).filter(r=>r.meta?.disabled)
  const browsing=filtered||!adding||!!data.meals.length||!!archived.length
  const flat=facet==='Alphabetical'
  const leaves=flat?[]:[...data.named[facet]].map(([id,name])=>({id,name,rows:results.filter(m=>m.values[facet].includes(id))})).filter(g=>adding||g.rows.length)
  const groups=facet!=='Cuisine'?leaves:cuisineRegions.flatMap(name=>{
    const children=leaves.filter(g=>cuisineRegion(g.id)===name)
    return children.length?[{id:'region/'+name,name,children,rows:children.flatMap(g=>g.rows)}]:[]
  })
  if(flat)results.sort((a,b)=>mealName(a.row).trim().localeCompare(mealName(b.row).trim(),language))
  if(!state.expanded.has(facet))state.expanded.set(facet,new Set())
  const expanded=state.expanded.get(facet)
  const fewMatches=filtered&&results.length<=5
  if(!state.manual.has(facet)&&(groups.length===1||!browsing||fewMatches)){
    for(const g of groups){
      expanded.add(g.id)
      if(g.children&&(fewMatches||g.children.length===1))g.children.forEach(child=>expanded.add(child.id))
    }
  }
  if(state.target!=null){p.target=state.target;delete state.target}
  if(p.target!=null)expanded.add(p.target)
  const views=Object.entries(mealViews).map(([name,art])=>{
    const active=facet===name,collapse=active&&groups.some(g=>expanded.has(g.id))
    const b=iconButton(art,tr(name),()=>{
      if(active&&!collapse)return
      if(collapse){expanded.clear();state.manual.add(facet)}
      else state.positions.set(facet,window.scrollY)
      state.facet=name
      p.picker=null
      render({top:true,refocus:'view/'+name})
      if(!collapse)window.scrollTo(0,state.positions.get(name)||0)
    })
    b.dataset.focusKey='view/'+name
    b.setAttribute('aria-pressed',active)
    if(collapse){
      b.dataset.tip=tr(name)+tr(' · Collapse all')
      b.setAttribute('aria-description',tr('Collapse all'))
    }
    return b
  })
  function update(q,values=choices){p.picker=null;state.expanded.clear();narrow(state,values,q)}
  const chips=new Map()
  for(const c of choices){
    const key=c.name==='Cuisine'?cuisineRegion(c.id):c
    if(!chips.has(key))chips.set(key,[])
    chips.get(key).push(c)
  }
  const filters=[...chips.values()].map(group=>chip(filterSummary(group)+' ×',true,
    ()=>update(query,choices.filter(c=>!group.includes(c)))))
  if(ui.removed?.section&&(!adding||Date.now()>=ui.removed.until))ui.removed=null
  const removed=ui.removed?.section
  if(removed)groups.splice(removed.at,0,null)
  function groupBlock(group){
    if(!group)return undoSection(removed)
    const open=expanded.has(group.id)
    function flip(){
      toggleSet(expanded,group.id);state.manual.add(facet);p.picker=null;render()
    }
    if(facet==='Sections'){
      const s=book.meals.sections.find(s=>s.id===group.id)
      return sectionBlock(s,group.rows,open,flip,adding,false,p)
    }
    const nested=facet==='Cuisine'&&!group.children
    const title=nested?cuisineTitle(group.id,foodLabel(group.name)):h(detail(group.name))
    const heading=button([el('span',open?'arrow open':'arrow'),flex(title),label(group.rows.length)],flip,'row entry')
    heading.setAttribute('aria-expanded',open)
    heading.dataset.focusKey='group/'+facet+'/'+group.id
    return box(nested?'cuisine-subgroup':'plain-group',heading,
      open&&(group.children?group.children.map(groupBlock):group.rows.map(m=>summary(m,facet))))
  }
  return [header(tr('Meals'),browsing?[label(results.length),
    archived.length>0&&iconButton('archive',tr('Archived meals · ')+archived.length,()=>go('archived')),
    data.meals.length>0&&book.meals.sections.length>1&&iconButton('sort_meals',tr('Sort meals'),()=>openDeck('sorting')),
    data.meals.length>0&&iconButton('rate',tr('Rate meals'),()=>openDeck('rating')),
    iconButton('sieve',tr('Filter meals'),()=>go('filters',{dinner:false}))]:[],true),
    browsing&&box('browse',field(tr('Search meals'),query,value=>update(value),{type:'search'}),
      box('meal-views',views),
      choices.length>0&&box('chips',filters,button(tr('Clear all'),()=>update('',[])))),
    undoRemoval(),!results.length&&!groups.length&&box('stack',h(tr('No matching meals')),button(filtered?tr('Show all meals'):tr('Browse sections'),()=>{
      if(!filtered)state.facet='Sections'
      update('',[])
    })),
    flat?box('list alphabetical',results.map(m=>summary(m,facet))):
    box('sections',groups.map(groupBlock),adding&&quick(null,'person'))]
}
function archived(){
  const rows=book.meals.sections.flatMap(s=>s.items.filter(r=>r.meta?.disabled).map(row=>({row,s,r:row.recipe||{}})))
  return [header(tr('Archived')),box('list',!rows.length&&small(tr('No archived meals')),rows.map(m=>summary(m,null,true)))]
}
function cuisineTitle(id,text){
  const flag=cuisineFlag(id)
  const pairs=flag.match(/\p{Regional_Indicator}{2}/gu)
  if(!pairs)return (flag+' '+text).trim()
  const icons=pairs.map(pair=>{
    const code=Array.from(pair,c=>String.fromCharCode(c.codePointAt(0)-0x1f1e6+65)).join('')
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg'),use=document.createElementNS(ns,'use')
    svg.setAttribute('class','cuisine-flag')
    svg.setAttribute('viewBox','0 0 24 16')
    svg.setAttribute('aria-hidden','true')
    use.setAttribute('href','art/flags.svg#'+code)
    svg.append(use)
    return svg
  })
  return el('span','cuisine-title',icons,' '+text)
}

// Two keyboard-accessible native ranges share a track. A single pointer surface
// also lets either thumb move away from a collapsed range without blocking it.
function healthSlider(choices,change,preview){
  const [low,high]=healthRange(choices)
  const value=label(''),track=box('health-track'),control=box('health-slider',track)
  const thumbs=[tr('Minimum health'),tr('Maximum health')].map((name,i)=>{
    const input=el('input')
    input.type='range';input.min=1;input.max=5;input.step=1;input.value=i?high:low
    input.setAttribute('aria-label',name)
    input.oninput=()=>{update(i,+input.value);commit()}
    control.append(input)
    return input
  })
  const bounds=[low,high]
  function paint(){
    value.textContent=bounds[0]===bounds[1]?bounds[0]+'/5':bounds.join('–')
    track.style.setProperty('--low',(bounds[0]-1)*25+'%')
    track.style.setProperty('--high',(bounds[1]-1)*25+'%')
  }
  function update(i,n){
    const next=i?Math.max(bounds[0],n):Math.min(bounds[1],n)
    thumbs[i].value=next
    if(next===bounds[i])return
    bounds[i]=next
    paint()
    preview(withHealth(choices,...bounds))
  }
  function commit(){
    if(bounds[0]!==low||bounds[1]!==high)change(withHealth(choices,...bounds))
  }
  let active
  function move(e){
    if(!control.hasPointerCapture(e.pointerId))return
    const rect=track.getBoundingClientRect()
    const n=Math.max(1,Math.min(5,Math.round(1+4*(e.clientX-rect.left)/rect.width)))
    if(active==null){
      if(bounds[0]===bounds[1]&&n===bounds[0])return
      active=n<=(bounds[0]+bounds[1])/2?0:1
      thumbs[active].focus({preventScroll:true})
    }
    update(active,n)
  }
  control.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary)return
    active=null;control.setPointerCapture(e.pointerId);move(e)
  }
  control.onpointermove=move
  control.onpointerup=commit
  control.onpointercancel=()=>{
    bounds[0]=thumbs[0].value=low;bounds[1]=thumbs[1].value=high
    paint();preview(choices)
  }
  paint()
  return box('health-filter',row(flex(h(tr('Health'))),value),control)
}

function filters(p){
  p.expanded??=new Set();p.search??={};p.sub??=new Set()
  const dinner=p.dinner
  const room=p.room
  const data=room?room.data:dinner?dinnerIndex(book):index(book.meals)
  const query=room||dinner?'':ui.meals.query
  const choices=room?room.choices:dinner?book.filters:ui.meals.choices
  const result=label('')
  result.setAttribute('role','status')
  function preview(values){
    const results=matches(data.meals,values,query)
    const count=dinner?distinct(results.map(m=>normalize(m.row.text))).length:results.length
    result.textContent=room?fmt(count,'meal'):count===0?tr('No matches'):count===1?tr('1 match'):count+tr(' matches')
  }
  preview(choices)
  function change(values){
    if(room){room.choices=values;p.error='';render()}
    else if(dinner){book.filters=values;save(false);render()}
    else {ui.meals.expanded.clear();narrow(ui.meals,values,query)}
  }
  function quickChoice(name,id,text){
    const on=choices.some(c=>c.name===name&&c.id===id)
    const click=()=>change(toggle(choices,{name,id,label:text}))
    const node=name==='Effort'?chip(tr(text),on,click):check(tr(text),on,click)
    const target=node.querySelector('input')||node
    target.dataset.focusKey=name+'/'+id
    return node
  }
  const chosen=choices.filter(c=>c.name==='Cuisine')
  const cuisines=new Map([...data.options.Cuisine,...chosen.map(c=>[c.id,c.label])])
  const cuisineCounts=new Map()
  for(const meal of matches(data.meals,choices.filter(c=>c.name!=='Cuisine'),query)){
    const [id]=meal.values.Cuisine
    cuisineCounts.set(id,(cuisineCounts.get(id)||0)+1)
  }
  p.regions??=new Set(chosen.map(c=>cuisineRegion(c.id)))
  function cuisineGroup(region){
    const members=[...cuisines].filter(([id])=>cuisineRegion(id)===region)
    if(!members.length)return
    const active=chosen.filter(c=>cuisineRegion(c.id)===region)
    const all=active.length===members.length,open=p.regions.has(region)
    const recipes=members.reduce((sum,[id])=>sum+(cuisineCounts.get(id)||0),0)
    const group=check(row(flex(tr(region)),label(recipes)),all,()=>{
      const rest=choices.filter(c=>!active.includes(c))
      if(all)p.regions.delete(region)
      else p.regions.add(region)
      change(all?rest:rest.concat(members.map(([id,label])=>({name:'Cuisine',id,label}))))
    },'',region)
    const input=group.querySelector('input')
    input.setAttribute('aria-description',fmt(recipes,'recipe')+', '+active.length+tr(' of ')+members.length+tr(' cuisines selected'))
    input.indeterminate=!all&&active.length>0;input.dataset.focusKey='group/'+region
    const fold=button(el('span',open?'arrow open':'arrow'),()=>{toggleSet(p.regions,region);render()},
      'fold',tr('Show cuisines in ')+tr(region))
    fold.setAttribute('aria-expanded',open);fold.dataset.focusKey='show/'+region
    if(!open)return row(group,fold)
    return box('',row(group,fold),box('cuisine-options',members.map(([id,text])=>{
      const n=cuisineCounts.get(id)||0
      const option=check(row(flex(cuisineTitle(id,cuisine(text))),label(n)),active.some(c=>c.id===id),
        ()=>change(toggle(choices,{name:'Cuisine',id,label:text})),'',cuisine(text))
      option.querySelector('input').dataset.focusKey='cuisine/'+id
      return option
    })))
  }
  function optionList(name,chosen){
    const search=p.search[name]||''
    const base=matches(data.meals,choices.filter(c=>c.name!==name||name==='Ingredients'),query)
    const ingredient=['Ingredients','Avoid'].includes(name)
    const options=[...data.options[name]].map(([id,text])=>{
      const on=chosen.some(c=>c.id===id)
      const opposite=choices.filter(c=>c.id===id&&(name==='Avoid'?c.name==='Ingredients':c.name==='Avoid'))
      const candidates=ingredient&&opposite.length?matches(data.meals,choices.filter(c=>!opposite.includes(c)&&(name!=='Avoid'||c.name!=='Avoid')),query):base
      const n=matches(candidates,[{name:ingredient?'Ingredients':name,id}]).length
      return {id,label:text,name,on,n}
    })
    const localLabel=ingredient?ingredientLabel:foodLabel
    const visible=options.filter(c=>normalize(localLabel(c.label)).includes(normalize(search)))
    const rows=opts=>box('option-list',opts.map(({id,on,label:text,n})=>{
      const click=()=>change(toggle(choices,{id,name,label:text}))
      const display=name==='Rating'&&+id?'★'.repeat(+id)+'  '+tr(text):localLabel(text)
      const control=check(row(flex(display),label(n)),on,click,'',localLabel(text))
      control.querySelector('input').dataset.focusKey=name+'/'+id
      if(name==='Time')control.querySelector('input').type='radio'
      return control
    }))
    if(name==='Rating')return rows(visible)
    const groupsShown=name==='Ingredients'&&!search
    const hint={Ingredients:tr('Require every selected ingredient.'),Avoid:tr('Hide meals listing any of these. Incomplete recipes can still appear.'),
      Time:tr('Choose a maximum total time or find missing times.')}[name]||tr('Match any selection.')
    return box('stack',chosen.length>0&&name!=='Time'&&box('chips',chosen.map(c=>chip(localLabel(c.label)+' ×',true,()=>change(toggle(choices,c))))),
      small(hint),options.length>10&&field(tr('Find ')+(name==='Avoid'?tr('ingredients to avoid'):tr(name).toLowerCase()),search,v=>{p.search[name]=v;render()},{type:'search'}),
      name==='Time'&&field(tr('Maximum minutes'),chosen[0]?.id,v=>{
        const next=choices.filter(c=>c.name!==name)
        if(+v>0)next.push({name,id:v,label:'≤'+duration(+v)})
        change(next)
      },{numeric:true}),
      !visible.length?small(tr('No matches')):groupsShown?[groups.map(group=>{
        const subset=visible.filter(c=>c.id&&ingredientGroup(c.id)===group)
        if(!subset.length)return null
        const open=p.sub.has(group)
        return box('',button([el('span',open?'arrow open':'arrow'),tr(group)],()=>{toggleSet(p.sub,group);render()},'row green'),open&&rows(subset))
      }),rows(visible.filter(c=>!c.id))]:rows(visible))
  }
  async function apply(){
    if(!room)return back()
    const selected=matches(data.meals,choices)
    if(!selected.length){p.error='Choose a filter with at least one meal.';render();return}
    p.saving=true;render()
    try{
      await room.apply(choices,selected)
      if(page()===p)back()
    }catch(error){p.saving=false;p.error=error.message;render()}
  }
  function facet(name){
    const open=p.expanded.has(name),chosen=choices.filter(c=>c.name===name)
    const fold=button([el('span',open?'arrow open':'arrow'),flex(h(tr(name)),!open&&chosen.length>0&&label(chosen.map(c=>foodLabel(c.label)).join(', ')))],
      ()=>{toggleSet(p.expanded,name);render()},'entry row')
    fold.setAttribute('aria-expanded',open);fold.dataset.focusKey='filter/'+name
    return box('plain-group',fold,open&&optionList(name,chosen))
  }
  if(p.saving)return label(tr('Applying room filters…'))
  const healthy=choices.some(c=>c.name==='Health'&&c.id==='4-5')
  return [header(room?tr('Room filters'):dinner?tr('Suggestion filters'):tr('Filter meals'),dinner?[tip(button(icon('burger'),menu,'icon-btn'),tr('Menu'))]:[]),
    box('row wrap results',flex(result),
      choices.length>0&&button(tr('Clear all'),()=>change([])),button(room?tr('Apply'):dinner?tr('Show suggestions'):tr('Show meals'),apply)),
    p.error&&box('error',tr(p.error)),
    room&&box('chips',chip(tr('Quick · ≤20 min'),choices.some(c=>c.name==='Time'&&c.id==='20'),
      ()=>change(toggle(choices,{name:'Time',id:'20',label:'≤20 min'}))),
      chip(tr('Healthy · 4–5'),healthy,()=>change(withHealth(choices,healthy?1:4,5)))),
    room&&box('filter-list',facet('Sections'),facet('Time')),
    query&&small(tr('Within search for “')+query+'”'),
    h(tr('Effort')),box('effort-filter',efforts.slice(1).map((text,i)=>quickChoice('Effort',String(i+1),text))),
    healthSlider(choices,change,preview),
    box('food-groups',['Protein','Carb'].map(name=>box('',h(tr(name)),[...data.options[name]].map(([id,text])=>quickChoice(name,id,text))))),
    cuisines.size>0&&box('plain-group cuisine-filter',h(tr('Cuisine')),cuisineRegions.map(cuisineGroup)),
    box('filter-list',ordered.filter(name=>room?!['Sections','Time','Rating'].includes(name):
      !dinner||!['Sections','Complexity'].includes(name)).map(facet),dinner&&ui.motion?.())]
}
function deckCard(item,s){
  const r=item.recipe||{}
  const open=()=>go('recipe',{item})
  const eye=iconButton('eye',tr('Open recipe'),open)
  const body=button([dishIcon(item),label(facts(sectionLabel(s),duration(r.minutes),tr(ratings[score(r)]))),h(mealName(item))],open,'deck-body')
  return colored(box('rating-card',body,eye),s)
}

function mealDeck(p){
  const rating=p.name==='rating'
  const verb=rating?'rate':'sort'
  const sections=book.meals.sections
  const hidden=book.hiddenSortTargets??new Set(sections.filter(restaurant).map(s=>s.id))
  const targets=sections.filter(s=>!hidden.has(s.id))
  const missing=rating?[]:sections.filter(s=>hidden.has(s.id))
  const deck=mealRound(book,p.name,p.query,p.choices)
  const {round,history,rows,reviewing}=deck
  if(deck.dirty)save(false)
  const {item,s:source}=deck.current||{}
  const refresh=(edited=false)=>{
    save(edited)
    render({top:true})
  }
  function choose(target){
    if(!rating&&typeof target==='object'&&source!==target)sections.forEach(appearance)
    deck.choose(target)
    refresh(target!=='skip'&&target!==source)
  }
  function receipt(){
    const u=round.undo
    if(!u)return
    const {item,s}=rows.get(u.id)
    const result={archive:tr('Archived'),skip:tr('Skipped'),rate:tr(ratings[u.after]),
      move:'→ '+sectionLabel(s),keep:tr('Kept in ')+sectionLabel(s)}[u.kind]
    return row(flex(small(facts(mealName(item),result))),button(tr('Undo'),()=>{
      deck.undo()
      refresh(!['skip','keep'].includes(u.kind))
    }))
  }
  function review(ids){
    p.fromHistory=p.browsing
    p.browsing=false
    round.review=ids
    refresh()
  }
  function leave(){
    if(p.browsing){p.browsing=false;render({top:true})}
    else if(reviewing){
      p.browsing=p.fromHistory
      round.review=[]
      refresh()
      if(p.browsing)window.scrollTo(0,p.skippedScroll||0)
    }else back()
  }
  const unrated=id=>!score(rows.get(id).item.recipe||{})
  if(p.browsing){
    function group(name,ids){
      if(!ids.length)return
      return box('list',h(facts(name,ids.length)),ids.map(id=>{
        const {item,s}=rows.get(id)
        return button([dishIcon(item),flex(h(mealName(item)),small(facts(sectionLabel(s),rating&&tr(ratings[score(item.recipe||{})])))),'›'],
          ()=>{p.skippedScroll=window.scrollY;review([id])},'entry row tear',tr('Revisit ')+mealName(item))
      }))
    }
    return [header(tr('Skipped meals'),[],false,tr('Back'),leave),box('stack',
      !history.length&&small(tr('No skipped meals here')),
      rating?[group(tr('Unrated'),history.filter(unrated)),group(tr('Already rated'),history.filter(id=>!unrated(id)))]:group(tr('To sort'),history))]
  }
  function toggleTarget(s){
    toggleSet(hidden,s.id)
    book.hiddenSortTargets=hidden
    save(false)
    render()
  }
  const add=missing.length>0&&iconButton('add_suggestion',tr('Add sections back'),()=>{p.adding=!p.adding;render()})
  if(add)add.setAttribute('aria-expanded',!!p.adding)
  const scopes=new Map([['all',sections.some(restaurant)?tr('Non-restaurant meals'):tr('All meals')]])
  if(deck.context)scopes.set('filtered',tr('Filtered meals'))
  for(const s of sections)scopes.set(sectionKey(s),sectionLabel(s))
  const restart=()=>{deck.restart();refresh()}
  const options=[...scopes].map(([key,title])=>[title,deck.scope===key])
  if(deck.eligible.size&&(round.seen.length||history.length))options.push([tr('New round'),false])
  const scope=selector(scopes.get(deck.scope),options,i=>{
    if(i===scopes.size)return restart()
    p.targetScroll=0
    deck.switchTo([...scopes.keys()][i])
    refresh()
  })
  scope.querySelector('select').dataset.focusKey='deck-source'
  const top=[header(rating?tr('Rate meals'):tr('Sort meals'),[add],false,tr('Back'),leave),
    p.adding&&missing.length>0&&box('chips',missing.map(s=>button(sectionLabel(s),()=>{
      p.adding=false;toggleTarget(s)
    },'chip',tr('Restore ')+sectionLabel(s)))),
    row(flex(scope),reviewing?button(tr('Back to round'),()=>review([])):
      history.length>0&&button(tr('Skipped ')+history.length,()=>{p.browsing=true;render({top:true})}),
      item&&!reviewing&&label((round.seen.length+1)+' / '+(round.seen.length+round.pending.length)))]
  if(!item){
    const waiting=rating?history.filter(unrated):history
    const empty=!round.seen.length&&!history.length
    return [...top,receipt(),box('stack',h(empty?tr('No meals to ')+tr(verb):tr('End of this round')),
      waiting.length>0&&button((rating?tr('Review unrated'):tr('Review skipped'))+' ('+waiting.length+')',()=>review(waiting)),
      waiting.length<history.length&&small((history.length-waiting.length)+tr(' skipped with a rating')),
      deck.eligible.size>0&&button(tr('New round'),restart),button(tr('Back to Meals'),back))]
  }
  function tile(target,content,name){
    const node=button(content,()=>choose(target),'sort-target',name)
    node.dropTarget=target
    node.dataset.focusKey=typeof target==='object'?'sort/'+target.id:'deck/'+target
    return node
  }
  function slot(s){
    const name=sectionLabel(s)
    const node=colored(tile(s,[portrait(s),el('span','',name)],tr('Sort into ')+name),s)
    node.classList.add('sort-section')
    node.setAttribute('aria-description',tr('Hold or press Delete to hide from sorting'))
    node.onkeydown=e=>{if(e.key==='Delete')toggleTarget(s)}
    let timer
    node.oncontextmenu=e=>e.preventDefault()
    node.onpointerdown=e=>{
      if(e.button||!e.isPrimary)return
      const {clientX:x,clientY:y}=e
      node.onpointermove=event=>{
        if(Math.hypot(event.clientX-x,event.clientY-y)>9)clearTimeout(timer)
      }
      timer=setTimeout(()=>{if(node.isConnected)toggleTarget(s)},550)
    }
    node.onpointerup=node.onpointerleave=node.onpointercancel=()=>clearTimeout(timer)
    return node
  }
  const hint=rating?tr('Drag or tap to rate'):targets.length?tr('Drag or tap to sort · Hold a section to hide it'):tr('Tap + to add sections')
  const choices=rating?ratings.slice(1).map((text,i)=>tile(i+1,tr(text))):targets.map(slot)
  const last=receipt()
  const grid=box('sort-grid',choices)
  grid.onscroll=()=>{if(grid.isConnected)p.targetScroll=grid.scrollTop}
  if(p.targetScroll)requestAnimationFrame(()=>{if(grid.isConnected)grid.scrollTop=p.targetScroll})
  return [...top,box('sort-table',
    box('deck-actions',tile('archive',tr('Archive')),tile('skip',tr('Skip'))),
    deckDrag(deckCard(item,source),choose),
    box('sort-destinations',box('sort-feedback',last||small(hint)),
      last&&!choices.length&&small(hint),grid))]
}

function deckDrag(card,choose){
  const handle=card.querySelector('.deck-body')
  const origin=box('sort-origin',card)
  let start,over,frame,pointer,bounds,wide
  handle.oncontextmenu=e=>e.preventDefault()
  handle.onpointerdown=e=>{
    if(e.button||!e.isPrimary)return
    delete handle.dataset.held
    start=e
    bounds=origin.getBoundingClientRect()
    wide=matchMedia('(min-width:580px) and (orientation:landscape)').matches
    handle.setPointerCapture(e.pointerId)
  }
  function hit({clientX:x,clientY:y}){
    return document.elementFromPoint(x,y)?.closest('.sort-target')
  }
  function moveCard(){
    const dx=pointer.clientX-start.clientX,dy=pointer.clientY-start.clientY
    // Lift above downward drops and below upward drops so the target stays visible.
    const progress=(distance,remaining)=>Math.max(0,Math.min(1,(distance-10)/Math.max(64,remaining+12)))
    const up=progress(-dy,start.clientY-bounds.top)
    const forward=wide?progress(dx,bounds.right-start.clientX):progress(dy,bounds.bottom-start.clientY)
    const shrink=Math.max(up,forward)
    const small=.45
    const base=origin.getBoundingClientRect()
    const x=dx+bounds.left-base.left+(start.clientX-bounds.left-bounds.width/2)*shrink
    const y=dy+bounds.top-base.top+(start.clientY-bounds.top-bounds.height/2)*shrink+(bounds.height*small/2+10)*(up-forward)
    card.style.transform='translate('+x+'px,'+y+'px) scale('+(1-(1-small)*shrink)+')'
    const next=hit(pointer)
    if(next!==over){
      over?.classList.remove('over')
      over=next
      over?.classList.add('over')
    }
  }
  function preview(){
    if(!card.isConnected)return
    const y=pointer.clientY
    const grid=origin.parentNode.querySelector('.sort-grid')
    const area=grid.getBoundingClientRect()
    if(grid.scrollHeight>grid.clientHeight&&pointer.clientX>=area.left&&pointer.clientX<=area.right&&
        y>=area.top-6&&y<=area.bottom+12&&(y<area.top+20||y>area.bottom-20)){
      grid.scrollTop+=y<area.top+20?-5:5
      moveCard()
    }else if(y<90||y>innerHeight-42){
      window.scrollBy(0,y<90?-8:8)
      moveCard()
    }
    frame=requestAnimationFrame(preview)
  }
  handle.onpointermove=e=>{
    if(!start||e.pointerId!==start.pointerId)return
    const dx=e.clientX-start.clientX,dy=e.clientY-start.clientY
    if(!handle.dataset.held&&Math.hypot(dx,dy)<7)return
    pointer=e
    if(!handle.dataset.held){
      handle.dataset.held='1'
      card.classList.add('is-dragging')
      preview()
    }
    moveCard()
  }
  function clear(){
    start=null
    cancelAnimationFrame(frame)
    over?.classList.remove('over')
    over=null
    card.classList.remove('is-dragging')
    card.style.transform=''
  }
  handle.onpointercancel=handle.onlostpointercapture=()=>{
    if(start)delete handle.dataset.held
    clear()
  }
  handle.onpointerup=e=>{
    if(!start||start.pointerId!==e.pointerId)return
    const dragging=handle.dataset.held
    const target=dragging&&hit(e)?.dropTarget
    clear()
    if(target)choose(target)
    else if(dragging&&(e.clientX<=6||e.clientX>=innerWidth-6))choose('skip')
  }
  return origin
}
Object.assign(ui.pages,{meals,pantry,filters,rating:mealDeck,sorting:mealDeck,archived})
