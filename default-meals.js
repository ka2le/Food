import {family,ideas,items,normalize,notebook,sectionDishes} from './library.js'
import plan from './data/dinner-sections.json' with {type:'json'}
import recipes from './data/recipes-v2.json' with {type:'json'}
import restaurants from './data/restaurants.json' with {type:'json'}
import replacements from './data/restaurant-replacements.json' with {type:'json'}
import classics from './data/classics.json' with {type:'json'}
import {groups,merged,variation} from './variations.js'

const [places]=restaurants.sections
// Keep the original text for compact v4 links, which encode only a dish ID.
const originalSections=recipes.sections.map(section=>{
  const rows=section.items.filter(row=>!merged.has(row.id)).map(row=>{
    const group=groups.get(row.id)
    return group?{id:row.id,text:group.text,recipe:group.recipe}:row
  })
  return {...section,items:section.id==='mat-ideas'?[...rows,...classics]:rows}
})
const restaurantsSection={...places,items:places.items.map(row=>replacements[row.id]??row)}
export const version4={...recipes,sections:[...originalSections,restaurantsSection]}
const dishes=new Map(items(version4).map(row=>[row.id,row]))
const dinners=plan.sections.map(section=>({...section,items:section.items.map(id=>{
  const row=dishes.get(id)
  return plan.titles[id]?{...row,text:plan.titles[id]}:row
})}))
export const recipePack={...recipes,sections:[...dinners,...originalSections.filter(s=>sectionDishes.has(s.id))]}
export const defaults={...recipes,sections:[...recipePack.sections,restaurantsSection]}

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

// Run before the restaurant upgrade, which also refreshes the installed ID list.
export function upgradeRecipes(book,catalog){
  const state=book.defaultMeals
  if(!state?.ids||state.ids.includes(classics[0].id))return false
  const next=new Map(items(catalog).map(row=>[row.id,row]))
  const present=new Set([...book.meals.sections,...items(book.meals)].map(row=>row.id))
  const locations=new Map(book.meals.sections.flatMap(s=>s.items.map(row=>[row.id,{s,row}])))
  const unchanged=id=>locations.has(id)&&state.owned.get(id)?.signature===fingerprint(locations.get(id).row)
  const moved=id=>locations.get(id).s.id!==state.owned.get(id).section
  const changes=new Map()
  const originalIdeas=new Set(recipes.sections.find(s=>s.id==='mat-ideas').items.map(row=>row.id))
  for(const [id,group] of groups){
    if(!unchanged(id))continue
    const replacement=structuredClone(next.get(id))
    const siblings=group.merged.filter(unchanged)
    const preferred=siblings.filter(moved)
    const slot=!moved(id)&&preferred.length===1?preferred[0]:id
    // Keep the original ownership section so Clear leaves moved meals alone.
    state.owned.get(id).signature=fingerprint(replacement)
    if(slot!==id){
      Object.assign(replacement.recipe,variation(replacement).swap(group.options[group.merged.indexOf(slot)+1]))
      changes.set(id,[])
    }
    changes.set(slot,[replacement])
    for(const sibling of siblings){
      if(sibling!==slot&&moved(sibling))continue
      if(sibling!==slot)changes.set(sibling,[])
      state.owned.delete(sibling)
    }
  }
  for(const s of book.meals.sections){
    s.items=s.items.flatMap(row=>changes.get(row.id)??[row])
    if(!ideas(s)||!s.items.some(row=>state.owned.get(row.id)?.section===s.id&&originalIdeas.has(row.id)))continue
    for(const {id} of classics){
      if(present.has(id))continue
      const row=next.get(id)
      s.items.push(structuredClone(row))
      state.owned.set(id,{section:s.id,signature:fingerprint(row)})
      present.add(id)
    }
  }
  state.ids=state.ids.filter(id=>!merged.has(id)).concat(classics.map(row=>row.id))
  return true
}

// The installed ID list survives Clear and individual deletions. Only extend
// notebooks that still have earlier defaults, without reloading any missing dishes.
export function upgradeRestaurants(book,catalog){
  const state=book.defaultMeals
  const source=catalog.sections.find(s=>s.id==='mat-restaurants')
  if(!state?.ids)return false
  // Exchange only installed, unchanged places in their original positions.
  // A new ID keeps the old place's history and shared links separate.
  if(state.ids.some(id=>Object.hasOwn(replacements,id))){
    const present=new Set([...book.meals.sections,...items(book.meals)].map(row=>row.id))
    const next=new Map(source.items.map(row=>[row.id,row]))
    for(const section of book.meals.sections){
      section.items=section.items.map(row=>{
        const replacement=next.get(replacements[row.id]?.id)
        if(!replacement||present.has(replacement.id)||!untouched(state,section,row))return row
        state.owned.delete(row.id)
        state.owned.set(replacement.id,{section:section.id,signature:fingerprint(replacement)})
        return structuredClone(replacement)
      })
    }
    state.ids=items(catalog).map(row=>row.id)
    return true
  }
  if(state.ids.includes(source.items[0].id))return false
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
