import labels from './data/ui-sv.json' with {type:'json'}
import recipes from './data/recipe-language.json' with {type:'json'}

// Keep the notebook, shared link snapshots and filter keys in their original
// form. Only the presentation and explicit shopping additions use this locale.
const key='ata.language'
export let language='sv'
try{if(globalThis.localStorage?.getItem(key)==='en')language='en'}catch{}
export function pageLanguage(){
  document.documentElement.lang=language
  document.querySelector('dialog')?.setAttribute('aria-label',tr('Menu'))
}
export function chooseLanguage(next){
  if(next!=='sv'&&next!=='en')return
  localStorage.setItem(key,next)
  language=next
}
const lookup=(map,value)=>Object.hasOwn(map,value)?map[value]:value
export const tr=value=>language==='en'?value:lookup(labels,value)
const sections=new Set(['Family friendly','Family','Ideas to try','Adventurous','Baking','Feasts','Restaurants','Unfiled','Untitled section','Usually at home','Often bought','Recipe extras'])
export function sectionName(s){
  const name=s?.text||(s?'Untitled section':'Unfiled')
  return sections.has(name)?tr(name):name
}
export function mealName(row,lang=language){
  const pair=recipes.titles[row.id]
  return pair?.[0]===row.text?pair[lang==='sv'?1:2]:row.text
}
export const englishOption=value=>lookup(recipes.options,value)
export const option=value=>language==='en'?englishOption(value):value
const cuisineMap=lang=>lang==='sv'?recipes.swedish:recipes.tags
export const cuisine=value=>lookup(cuisineMap(language),value)
const artEnglish=new Map(Object.values(recipes.titles).map(([name,,en])=>[name,en]))
export const illustration=value=>language==='sv'?lookup(recipes.swedish,value):artEnglish.get(value)??value

// Match complete source lines, including amounts. Personal lines stay verbatim.
// On edit, restore only translations already present in this field, so adding
// a note does not convert an entire recipe into a permanent English copy.
function mapField(name,value,translate){
  if(!value)return value
  const separator=name==='tags'?', ':'\n'
  return value.split(separator).map(translate).join(separator)
}
export function recipeField(row,name,lang=language){
  const value=row.recipe?.[name]
  if(!Object.hasOwn(recipes.titles,row.id)||!value)return value
  if(name==='cuisine')return lookup(cuisineMap(lang),value)
  if(lang==='sv')return name==='ingredients'?mapField(name,value,line=>lookup(recipes.swedish,line)):value
  if(!['ingredients','steps','tags'].includes(name))return value
  return mapField(name,value,line=>lookup(recipes[name],line))
}
export function recipeEdit(row,name,value){
  if((language==='sv'&&name!=='ingredients')||!Object.hasOwn(recipes.titles,row.id)||!['ingredients','steps','tags'].includes(name))return value
  const original=new Map()
  mapField(name,row.recipe?.[name],line=>original.set(lookup(language==='sv'?recipes.swedish:recipes[name],line),line))
  return mapField(name,value,line=>original.get(line)??line)
}
export function searchTerms(row){
  if(!Object.hasOwn(recipes.titles,row.id))return ''
  return [mealName(row,'en'),mealName(row,'sv'),recipeField(row,'ingredients','en'),recipeField(row,'tags','en'),recipeField(row,'cuisine','en')].join(' ')
}
export function foodLabel(value){
  if(!value)return value
  if(language==='sv')return tr(lookup(recipes.swedish,value))
  return lookup(recipes.products,lookup(recipes.tags,value))
}
export function detail(value){
  const whole=foodLabel(value)
  if(whole!==value)return whole
  return value?.split(' · ').map(s=>foodLabel(s)).join(' · ')
}
export const ingredientLabel=value=>language==='sv'?foodLabel(value):lookup(recipes.products,value)
const originals=new Map(Object.entries(recipes.ingredients).flatMap(([sv,en])=>[[en,sv],[lookup(recipes.swedish,sv),sv]]))
export const originalLine=line=>originals.get(line)??line
