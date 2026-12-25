import {archiveMeal,normalize} from './library.js'
import {index,matches,rate,score,shuffle} from './dinner.js'

export const restaurant=s=>s.id==='mat-restaurants'||['restaurants','restauranger'].includes(normalize(s.text))
export const sectionKey=s=>'section/'+s.id
const stars=item=>score(item.recipe||{})
const fresh=()=>({seen:[],pending:[],review:[],undo:null,previous:new Set()})

// Store IDs in IndexedDB. Recipe edits, moves and imports can replace row objects.
// Only the latest filtered search needs a checkpoint, alongside each section.
export function mealRound(book,mode,query='',choices=[]){
  const rating=mode==='rating'
  const context=normalize(query)||choices.length?
    JSON.stringify([normalize(query),choices.map(c=>[c.name,c.id]).sort()]):''
  const scopes=new Map(book.meals.sections.map(s=>[sectionKey(s),s]))
  const rows=new Map()
  for(const s of scopes.values())for(const item of s.items){
    if(item.text.trim())rows.set(item.id,{item,s})
  }
  const decks=book.mealRounds??={}
  const saved=decks[mode]??={pools:new Map(),skips:new Map()}
  const {pools,skips}=saved
  let dirty=false
  for(const key of pools.keys()){
    if(key.startsWith('section/')&&!scopes.has(key)){pools.delete(key);dirty=true}
  }
  if(context!==saved.context||saved.scope?.startsWith('section/')&&!scopes.has(saved.scope)){
    if(context&&context!==saved.filteredContext){
      pools.delete('filtered')
      saved.filteredContext=context
    }
    saved.context=context
    saved.scope=context?'filtered':'all'
    dirty=true
  }
  const scope=saved.scope
  if(!pools.has(scope)){
    const round=fresh()
    const legacy=rating?'skippedRatingMeals':'skippedSortMeals'
    if(book[legacy]){
      round.previous=book[legacy]
      delete book[legacy]
    }
    pools.set(scope,round)
    dirty=true
  }
  const round=pools.get(scope)
  for(const [id,skip] of skips){
    const row=rows.get(id)
    if(!row||row.item.meta?.disabled||row.s.id!==skip.section||rating&&stars(row.item)!==skip.score){
      skips.delete(id);dirty=true
    }
  }
  const filtered=scope==='filtered'&&new Set(matches(index(book.meals).meals,choices,query).map(m=>m.row.id))
  const eligible=new Set()
  for(const [id,{item,s}] of rows){
    if(!item.meta?.disabled&&(filtered?filtered.has(id):scope==='all'?!restaurant(s):scopes.get(scope)===s))eligible.add(id)
  }
  function retain(key,test){
    const ids=round[key].filter(test)
    if(ids.length!==round[key].length){round[key]=ids;dirty=true}
  }
  retain('pending',id=>eligible.has(id)&&!skips.has(id))
  retain('review',id=>eligible.has(id)&&skips.has(id))
  const known=new Set([...round.seen,...round.pending,...skips.keys()])
  const added=shuffle([...eligible].filter(id=>!known.has(id)))
  if(added.length){
    const priority=id=>2*Number(round.previous.has(id))+Number(rating&&!!stars(rows.get(id).item))
    round.pending.push(...added.sort((a,b)=>priority(a)-priority(b)))
    dirty=true
  }
  function valid(u){
    const row=rows.get(u.id)
    if(!row||!!row.item.meta?.disabled!==(u.kind==='archive'))return false
    if(u.kind==='move')return row.s.id===u.to&&scopes.has('section/'+u.section)
    if(row.s.id!==u.section)return false
    if(u.kind==='rate')return stars(row.item)===u.after
    return u.kind!=='skip'||skips.has(u.id)&&eligible.has(u.id)
  }
  if(round.undo&&!valid(round.undo)){round.undo=null;dirty=true}
  const history=[...skips.keys()].reverse().filter(id=>eligible.has(id))
  const reviewing=round.review.length>0
  const id=round.review[0]??round.pending[0]
  function restart(){
    const next=fresh()
    next.previous=new Set(history)
    for(const key of history)skips.delete(key)
    pools.set(scope,next)
  }
  function choose(target){
    const {item,s}=rows.get(id)
    const change={id,section:s.id,before:stars(item),reviewing,prior:skips.get(id)}
    skips.delete(id)
    if(target==='skip'){
      change.kind='skip'
      skips.set(id,{section:s.id,score:change.before})
    }else if(target==='archive'){
      change.kind='archive'
      archiveMeal(item,true)
    }else if(rating){
      change.kind='rate'
      change.after=target
      rate(item,target)
    }else if(s===target)change.kind='keep'
    else{
      const at=s.items.indexOf(item)
      Object.assign(change,{kind:'move',to:target.id,next:s.items[at+1]?.id,owned:book.defaultMeals?.owned.get(id)})
      book.defaultMeals?.owned.delete(id)
      s.items.splice(at,1)
      target.items.push(item)
    }
    if(reviewing)round.review.shift()
    else round.seen.push(round.pending.shift())
    for(const pool of pools.values())if(pool.undo?.id===id)pool.undo=null
    round.undo=change
  }
  function undo(){
    const u=round.undo
    if(!u||!valid(u))return
    const {item,s}=rows.get(u.id)
    if(u.kind==='archive')archiveMeal(item,false)
    if(u.kind==='rate')rate(item,u.before)
    if(u.kind==='move'){
      const source=scopes.get('section/'+u.section)
      s.items.splice(s.items.indexOf(item),1)
      const next=source.items.findIndex(r=>r.id===u.next)
      source.items.splice(next<0?source.items.length:next,0,item)
      if(u.owned!==undefined)book.defaultMeals?.owned.set(u.id,u.owned)
    }
    skips.delete(u.id)
    if(u.reviewing){
      skips.set(u.id,u.prior)
      round.review.unshift(u.id)
    }else{
      round.seen.pop()
      round.pending.unshift(u.id)
      round.review=[]
    }
    round.undo=null
  }
  return {dirty,context,scope,rows,eligible,history,round,reviewing,current:rows.get(id),
    switchTo:key=>{saved.scope=key},restart,choose,undo}
}
