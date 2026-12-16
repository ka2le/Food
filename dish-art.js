import catalog from './art/dishes/catalog.json' with {type:'json'}

export const illustrations=new Map(catalog.map(({id,name})=>[id,name]))
const words=value=>value.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const terms=new Map(),titles=new Map()
let longest=1
for(const {id,name,aliases=[]} of catalog){
  const names=[name,...aliases].map(words)
  terms.set(id,names)
  for(const name of names){
    titles.set(name,id)
    longest=Math.max(longest,name.split(' ').length)
  }
}

export function matchesArt(id,search){
  const query=words(search)
  return terms.get(id).some(name=>name.includes(query))
}

// Prefer complete dish names, then serving forms over ingredients ("salmon tacos").
const ingredients=new Set(['chicken','fish','salmon','roast_plate','rice_bowl','potatoes','eggs','cauliflower','fruit','chili'])
export function suggestedArt(text){
  const parts=words(text).split(' ')
  let ingredient
  for(let n=Math.min(longest,parts.length);n>0;n--){
    for(let i=0;i+n<=parts.length;i++){
      const id=titles.get(parts.slice(i,i+n).join(' '))
      if(!id)continue
      if(n>1||!ingredients.has(id))return id
      ingredient??=id
    }
  }
  return ingredient||'cloche'
}

// Inferred choices stay out of saved recipes and follow edits to the meal name.
// An empty ID is a deliberate opt-out, including for meals that have photos.
export const artId=item=>item.recipe?.illustration??suggestedArt(item.text)
