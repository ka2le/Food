import {family,ideas,items,normalize,notebook} from './library.js'
import recipes from './data/recipes-v2.json' with {type:'json'}
import restaurants from './data/restaurants.json' with {type:'json'}

// Keep the original snapshot intact for old shared links.
export const defaults={...recipes,sections:[...recipes.sections,...restaurants.sections]}

// Only local installation records confer ownership. A matching ID in someone's
// existing notebook or a shared snapshot must never become removable on its own.
const fingerprint=row=>JSON.stringify(row,(_,value)=>{
  if(value instanceof Blob)return '[photo]'
  if(!value||typeof value!=='object'||Array.isArray(value))return value
  return Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]]))
})
function untouched(state,section,item){
  const original=state?.owned.get(item.id)
  return original?.section===section.id&&original.signature===fingerprint(item)
}
const inUse=(book,s)=>s.items.length||book.appearance.get(s.id)?.avatars.length||book.drafts.get('meals/'+s.id)?.trim()
const equivalent=(a,b)=>normalize(a.text)===normalize(b.text)||family(a)&&family(b)||ideas(a)&&ideas(b)

// Backfill by stable meal ID. Keep the prior ownership of untouched installed
// defaults so this one-time upgrade does not turn them into personal edits.
export function fillIllustrations(book,catalog){
  const byId=new Map(items(catalog).map(row=>[row.id,row.recipe?.illustration]))
  let count=0
  for(const s of book.meals.sections){
    for(const row of s.items){
      const illustration=byId.get(row.id)
      const current=row.recipe?.illustration
      if(!illustration||current===illustration||current==='')continue
      const installed=untouched(book.defaultMeals,s,row)
      if(current!==undefined&&!installed)continue
      row.recipe={...row.recipe,illustration}
      if(installed)book.defaultMeals.owned.get(row.id).signature=fingerprint(row)
      count++
    }
  }
  return count
}

export function defaultCounts(book,catalog){
  const state=book.defaultMeals
  const ids=catalog?items(catalog).map(r=>r.id):state?.ids
  const present=new Set(items(book.meals).map(row=>row.id))
  const clear=book.meals.sections.reduce((n,s)=>n+s.items.filter(item=>untouched(state,s,item)).length,0)
  return {total:ids?.length,missing:ids?.filter(id=>!present.has(id)).length,clear}
}

// The installed ID list survives Clear and individual deletions. Only extend
// notebooks that still have earlier defaults, without reloading any missing dishes.
export function upgradeRestaurants(book,catalog){
  const state=book.defaultMeals
  const source=catalog.sections.find(s=>s.id==='mat-restaurants')
  if(!state?.ids||state.ids.includes(source.items[0].id))return false
  const prior=new Set(state.ids)
  if(items(book.meals).some(row=>prior.has(row.id))&&
      !book.meals.sections.some(s=>s.id===source.id||equivalent(s,source))){
    addDefaults(book,catalog,source.id)
  }else state.ids=items(catalog).map(row=>row.id)
  return true
}

export function addDefaults(book,catalog,onlySection){
  const state=book.defaultMeals??={owned:new Map(),groups:new Map()}
  state.ids=items(catalog).map(row=>row.id)
  const sections=book.meals.sections
  const existing=new Set([...sections,...items(book.meals)].map(row=>row.id))
  const template=notebook().meals.sections
  let added=0
  for(const [index,source] of catalog.sections.entries()){
    if(onlySection&&source.id!==onlySection)continue
    const rows=source.items.filter(row=>!existing.has(row.id))
    if(!rows.length)continue
    let dest=sections.find(s=>s.id===source.id)
    if(!dest){
      const same=sections.filter(s=>equivalent(s,source))
      if(same.length===1)dest=same[0]
    }
    // Adopt only the ordinary, unused starter slot. A renamed or populated
    // person stays in place. Keep their draft, avatar and source identity.
    if(!dest){
      const starter=template[index]
      const unused=sections.filter(s=>s.text===starter?.text&&!inUse(book,s))
      if(unused.length===1){
        dest=unused[0]
        state.groups.set(dest.id,{text:source.text,prior:dest.text})
        dest.text=source.text
      }
    }
    if(!dest){
      dest={id:existing.has(source.id)?crypto.randomUUID():source.id,text:source.text,items:[]}
      state.groups.set(dest.id,{text:dest.text,prior:null})
      sections.push(dest)
      existing.add(dest.id)
    }
    for(const row of rows){
      dest.items.push(structuredClone(row))
      state.owned.set(row.id,{section:dest.id,signature:fingerprint(row)})
      existing.add(row.id)
      added++
    }
  }
  return added
}

export function clearDefaults(book){
  const state=book.defaultMeals
  if(!state)return 0
  let removed=0
  for(const s of book.meals.sections){
    s.items=s.items.filter(row=>{
      if(!untouched(state,s,row))return true
      removed++
      return false
    })
  }
  book.meals.sections=book.meals.sections.filter(s=>{
    const group=state.groups.get(s.id)
    if(!group||group.text!==s.text||inUse(book,s))return true
    if(group.prior==null)return false
    s.text=group.prior
    return true
  })
  if(!book.meals.sections.length)book.meals.sections=notebook().meals.sections
  state.owned.clear()
  state.groups.clear()
  return removed
}
