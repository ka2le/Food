import {key,section,family,items,normalize} from './library.js'
import {looks} from './vocabulary.js'
import {firstMealsVisit} from './defaults.js'
import {index,distinct,matches,toggle,lines,ratings,score,duration,efforts,difficulty,shuffle,ingredientGroup,groups,rate} from './dinner.js'
import {ui,book,page,save,render,go,back,el,box,row,flex,small,label,h,button,action,chip,selector,fmt,header,dishIcon,facts,field,focus,check,tip,colored,portrait,appearance,icon,swipe,menu} from './ui.js'

const facetNames=['Sections','Cuisine','Ingredients','Time','Tags','Complexity','Health']
const ordered=['Time','Effort','Health','Ingredients','Avoid','At home','Cuisine','Tags','Rating','Sections','Complexity']
const edit=()=>{save();render()}
const toggleSet=(set,id)=>set.has(id)?set.delete(id):set.add(id)
const sectionLabel=s=>s.text||'Untitled section'
export function quick(s,type='meals'){
  const person=type==='person',shopping=type==='shopping'
  const hint=person?'New person':shopping?'Add an item':type==='pantry'?'Add ingredient':'Add to '+sectionLabel(s)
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
  const add=button(person?'Add person':'Add',submit)
  const fieldNode=field(hint,book.drafts.get(id),(value)=>{
    add.hidden=!value.trim()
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
  if(!removed)return null
  return box('row undo',flex(small('Removed '+removed.item.text)),button('Undo',()=>{
    removed.list.splice(removed.at,0,removed.item)
    if(removed.installation)book.defaultMeals.owned.set(removed.item.id,removed.installation)
    ui.removed=null;edit()
  }),button('Dismiss',()=>{ui.removed=null;render()}))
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
  return box('picker stack',box('row wrap',check('Pick several',p.several,v=>p.several=v),
    choices.length>0&&button('Reset',()=>{appearance(s).avatars=[];edit()}),button('Done',done)),
    box('chips',['Men','Women','Kids','Animals & fun'].map((name,i)=>chip(name,i===p.tab,()=>{p.tab=i;render()}))),
    box('picker-grid',Array.from({length:10},(_,i)=>{
      const id=p.tab*10+i
      const b=button(icon('avatar'+id),()=>{
        if(p.several)appearance(s).avatars=choices.includes(id)?choices.filter(x=>x!==id):[...choices,id]
        else {appearance(s).avatars=[id];p.picker=null}
        edit()
      },'face')
      b.setAttribute('aria-pressed',choices.includes(id))
      return tip(b,looks[id])
    })))
}
function summary(m,facet,archive=false){
  const {s,row:item,r}=m
  const detail=facts(duration(r.minutes),facet!=='Complexity'&&(r.complexity?'Complexity '+r.complexity+'/5':efforts[difficulty(r)]&&difficulty(r)&&efforts[difficulty(r)]),
    score(r)>0&&score(r)<4&&ratings[score(r)],facet!=='Health'&&r.health&&'Health '+r.health+'/5',
    facet!=='Sections'&&s.text,facet!=='Cuisine'&&r.cuisine,r.autoGenerated&&(r.reviewed?'Reviewed':'Auto-generated'))
  const entry=colored(button([flex(h(item.text),small(facts(detail,facet!=='Tags'&&detail.split('·').length<3&&r.tags))),r.favourite&&icon('heart'),dishIcon(item)],
    ()=>go('recipe',{item}),'entry row tear flex'),s)
  if(facet==='Sections')draggable(entry,item)
  return archive?row(entry,button('Restore',()=>{item.meta.disabled=false;edit()})):entry
}

function sectionBlock(s,rows,open,flip,adding,pantry,p){
  const title=sectionLabel(s),editing=open&&!!s.id
  function enter(){
    p.target=s.id
    if(!open)flip()
    else render()
  }
  const toggleButton=button(el('span',open?'arrow open':'arrow'),flip,'fold',(open?'Collapse ':'Expand ')+title)
  toggleButton.setAttribute('aria-expanded',open)
  const image=editing&&!pantry?tip(button([portrait(s),el('span','pen','✎')],()=>{
    p.picker=p.picker===s?null:s;p.tab=p.several=null;render()
  },'edit-face'),'Choose avatar for '+title):button(portrait(s),flip,'edit-face',(open?'Collapse ':'Expand ')+title)
  const name=editing?field('Section name',s.text,v=>{if(v.trim()){s.text=v;save()}},{cls:'transparent section-name'}):
    button(h(title),flip,'title')
  const description=flex(name,small(fmt(rows.length,pantry?'ingredient':'meal')),pantry&&label(s.role==='usually'?'Starts unchecked':'Starts checked'))
  const head=box('section row',toggleButton,image,description,adding&&tip(button('+',enter,'plus'),'Add to '+title))
  if(!editing)head.onclick=e=>{if(!e.target.closest('button'))flip()}
  if(!pantry)draggable(head,s,image)
  const entries=rows.map(item=>{
    if(!pantry)return summary(item,'Sections')
    const text=field('Ingredient',item.text,v=>{if(v.trim()){item.text=v;save()}},{cls:'transparent flex'})
    const del=button('Remove',()=>{remove(s.items,item);render()},'muted')
    return box('row tear ingredient',text,del)
  })
  return colored(box('section-group'+(open?' expanded':''),head,open&&[
    p.picker===s&&picker(s,p),entries,adding&&quick(s,pantry?'pantry':'meals')]),s)
}

function pantry(p){
  const sections=book.pantry.sections
  ui.pantry??={}
  const expanded=ui.pantry.expanded??=new Set(sections.filter(s=>!s.items.length).map(s=>s.id))
  const fold=expanded.size>0&&button('Fold all',()=>{expanded.clear();render()})
  return [header('Pantry',[fold],true),small('These groups set what starts checked when shopping from a recipe.'),
    undoRemoval(),box('sections',sections.map(s=>sectionBlock(s,s.items,expanded.has(s.id),()=>{toggleSet(expanded,s.id);render()},true,true,p)))]
}
const narrow=(state,choices,query)=>{state.choices=choices;state.query=query;state.manual.clear();render()}
function meals(p){
  const state=ui.meals??={}
  state.facet??='Sections';state.choices??=[];state.query??='';state.expanded??=new Map();state.manual??=new Set()
  const {facet,choices,query}=state
  const data=index(book.meals)
  const results=matches(data.meals,choices,query)
  const filtered=!!query||!!choices.length
  const adding=facet==='Sections'&&!filtered
  const archived=items(book.meals).filter(r=>r.meta?.disabled)
  const browsing=filtered||!adding||!!data.meals.length||!!archived.length
  const groups=[...data.named[facet]].map(([id,name])=>({id,name,rows:results.filter(m=>m.values[facet].includes(id))})).filter(g=>adding||g.rows.length)
  if(['Tags','Ingredients'].includes(facet)&&query)groups.sort((a,b)=>Number(b.id.includes(normalize(query)))-Number(a.id.includes(normalize(query))))
  if(!state.expanded.has(facet))state.expanded.set(facet,new Set())
  const expanded=state.expanded.get(facet)
  if(!state.manual.has(facet)&&(groups.length===1||!browsing||filtered&&results.length<=5&&!['Ingredients','Tags'].includes(facet)))groups.forEach(g=>expanded.add(g.id))
  if(state.target!=null){p.target=state.target;delete state.target}
  if(p.target!=null)expanded.add(p.target)
  const options=facetNames.map(name=>[name,facet===name])
  if(expanded.size)options.push(['Collapse all',false])
  const menu=selector(facet,options,i=>{
    if(i===facetNames.length){expanded.clear();state.manual.add(facet)}
    else state.facet=facetNames[i]
    p.picker=null;render({top:true})
  })
  function update(q,values=choices){p.picker=null;state.expanded.clear();narrow(state,values,q)}
  const filters=choices.map(c=>chip(facts(c.name,c.label)+' ×',true,()=>update(query,toggle(choices,c))))
  const {shortcut,message}=firstMealsVisit(p)
  return [header('Meals',[shortcut,browsing&&[label(results.length),button('Filter',()=>go('filters',{dinner:false}))]],true),message,
    browsing&&box('browse',row(field('Search meals',query,value=>update(value),{cls:'flex',type:'search'}),menu),
      box('row between',results.length>0&&button('Rate meals',()=>go('rating',{queue:shuffle(results).sort((a,b)=>Number(!!score(a.r))-Number(!!score(b.r))),cursor:0})),
        archived.length>0&&button('Archived · '+archived.length,()=>go('archived'))),
      choices.length>0&&box('chips',filters,button('Clear all',()=>update('',[])))),
    undoRemoval(),groups.length===0&&box('stack',h('No matching meals'),button('Show all meals',()=>update('',[]))),
    box('sections',groups.map(group=>{
      const open=expanded.has(group.id)
      function flip(){
        toggleSet(expanded,group.id);state.manual.add(facet);p.picker=null;render()
      }
      if(facet==='Sections'){
        const s=book.meals.sections.find(s=>s.id===group.id)
        return sectionBlock(s,group.rows,open,flip,adding,false,p)
      }
      return box('plain-group',button([el('span',open?'arrow open':'arrow'),flex(h(group.name)),label(group.rows.length)],flip,'row entry'),
        open&&group.rows.map(m=>summary(m,facet)))
    }),adding&&quick(null,'person'))]
}
function archived(){
  const rows=book.meals.sections.flatMap(s=>s.items.filter(r=>r.meta?.disabled).map(row=>({row,s,r:row.recipe||{}})))
  return [header('Archived'),box('list',!rows.length&&small('No archived meals'),rows.map(m=>summary(m,'Cuisine',true)))]
}
function filters(p){
  p.expanded??=new Set();p.search??={};p.sub??=new Set()
  const dinner=p.dinner
  const data=index(book.meals,dinner?book.omitted:[])
  const query=dinner?'':ui.meals.query
  const choices=dinner?book.filters:ui.meals.choices
  const results=matches(data.meals,choices,query)
  const count=dinner?distinct(results.map(m=>normalize(m.row.text))).length:results.length
  function change(values){
    if(dinner){book.filters=values;ui.picks=null;save(false);render()}
    else {ui.meals.expanded.clear();narrow(ui.meals,values,query)}
  }
  function optionList(name,chosen){
    const search=p.search[name]||''
    const base=matches(data.meals,choices.filter(c=>c.name!==name||name==='Ingredients'),query)
    const ingredient=['Ingredients','Avoid','At home'].includes(name)
    const options=[...data.options[name]].map(([id,text])=>{
      const on=chosen.some(c=>c.id===id)
      const opposite=choices.filter(c=>c.id===id&&(name==='Avoid'?c.name==='Ingredients':c.name==='Avoid'))
      const candidates=ingredient&&opposite.length?matches(data.meals,choices.filter(c=>!opposite.includes(c)&&(name!=='Avoid'||c.name!=='Avoid')),query):base
      const n=matches(candidates,[{name:ingredient?'Ingredients':name,id}]).length
      return {id,label:text,name,on,n}
    })
    const visible=options.filter(c=>normalize(c.label).includes(normalize(search)))
    const rows=opts=>box('option-list',opts.map(({id,on,label:text,n})=>{
      const click=()=>change(toggle(choices,{id,name,label:text}))
      const control=check(row(flex(text),label(n)),on,click,'',text)
      if(name==='Time')control.querySelector('input').type='radio'
      return control
    }))
    const groupsShown=name==='Ingredients'&&!search
    const hint={Ingredients:'Require every selected ingredient.',Avoid:'Hide meals listing any of these. Incomplete recipes can still appear.',
      'At home':'Prefer meals using these ingredients.',Time:'Choose a maximum total time or find missing times.'}[name]||'Match any selection.'
    return box('stack',chosen.length>0&&name!=='Time'&&box('chips',chosen.map(c=>chip(c.label+' ×',true,()=>change(toggle(choices,c))))),
      small(hint),options.length>10&&field('Find '+(ingredient?'ingredients':name.toLowerCase()),search,v=>{p.search[name]=v;render()},{type:'search'}),
      name==='Time'&&field('Maximum minutes',chosen[0]?.id,v=>{
        const next=choices.filter(c=>c.name!==name)
        if(+v>0)next.push({name,id:v,label:'≤'+duration(+v)})
        change(next)
      },{numeric:true}),
      !visible.length?small('No matches'):groupsShown?[groups.map(group=>{
        const subset=visible.filter(c=>c.id&&ingredientGroup(c.id)===group)
        if(!subset.length)return null
        const open=p.sub.has(group)
        return box('',button([el('span',open?'arrow open':'arrow'),group],()=>{toggleSet(p.sub,group);render()},'row green'),open&&rows(subset))
      }),rows(visible.filter(c=>!c.id))]:rows(visible))
  }
  return [header(dinner?'Dinner filters':'Filter meals',dinner?[tip(button(icon('burger'),menu,'icon-btn'),'Menu')]:[]),
    box('row wrap results',flex(label(count===0?'No matches':count===1?'1 match':count+' matches')),
      choices.length>0&&button('Clear all',()=>change([])),button(dinner?'Show dinner':'Show meals',back)),
    query&&small('Within search for “'+query+'”'),
    box('filter-list',ordered.filter(name=>dinner?!['Sections','Complexity'].includes(name):name!=='At home').map(name=>{
      const open=p.expanded.has(name),chosen=choices.filter(c=>c.name===name)
      return box('plain-group',button([el('span',open?'arrow open':'arrow'),flex(h(name),!open&&chosen.length>0&&label(chosen.map(c=>c.label).join(', ')))],
        ()=>{toggleSet(p.expanded,name);render()},'entry row'),open&&optionList(name,chosen))
    }),dinner&&ui.motion?.())]
}
function rating(p){
  const active=new Set(items(book.meals).filter(r=>!r.meta?.disabled))
  while(p.cursor<p.queue.length&&!active.has(p.queue[p.cursor].row))p.cursor++
  const current=p.queue[p.cursor]
  function decide(n){
    if(n){p.undo={index:p.cursor,item:current.row,prior:score(current.row.recipe||{}),after:n};rate(current.row,n);save()}
    p.cursor++;render()
  }
  const choice=n=>button(ratings[n],()=>decide(n),'flex choice')
  const undo=p.undo
  const show=undo&&active.has(undo.item)&&score(undo.item.recipe)===undo.after
  const card=current&&colored(button([dishIcon(current.row),label(facts(current.s.text,duration(current.r.minutes),ratings[score(current.row.recipe||{})])),h(current.row.text)],
    ()=>go('recipe',{item:current.row}),'rating-card'),current.s)
  return [header('Rate meals',current?[label((p.cursor+1)+' / '+p.queue.length)]:[]),show&&row(flex(small(facts(undo.item.text,ratings[undo.after]))),
    button('Undo',()=>{rate(undo.item,undo.prior);p.cursor=undo.index;p.undo=null;edit()})),
    current?box('rating-table',row(choice(3),choice(4)),small('Drag to a corner or tap a rating'),swipe(card,(right,up)=>decide((up?3:1)+(right?1:0)),true),
      button('Skip',()=>decide(0)),row(choice(1),choice(2))):box('stack',h('No more meals to rate'),button('Back to Meals',back))]
}
Object.assign(ui.pages,{meals,pantry,filters,rating,archived})
