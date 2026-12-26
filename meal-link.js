import {tr} from './language.js'
import recipes from './data/recipes-v2.json' with {type:'json'}
import restaurants from './data/restaurants.json' with {type:'json'}
import {items,roomMeals,shareMeals} from './library.js'
import {version4} from './default-meals.js'

// Each version resolves IDs against its own immutable snapshot.
// Edits, custom dishes and photos travel in the fragment, never to the server.
const maxLength=1000000
const maxBytes=4000000
const tooLarge='This collection is too large for a link. Use Import Export to save a file.'
const invalid='This meal link is incomplete. Ask for the full link.'
const originals=new Map()
async function index(version){
  if(!originals.has(version)){
    const data=version===1?(await import('./recipes-v1.json',{with:{type:'json'}})).default:
      version===2?recipes:version===3?{...recipes,sections:[...recipes.sections,...restaurants.sections]}:version4
    const base=roomMeals(data)
    const snapshot=await shareMeals(base,items(base),true)
    originals.set(version,new Map(items(snapshot).map(row=>[row.id,row])))
  }
  return originals.get(version)
}

export async function mealLink(site,meals){
  const version=4
  const base=await index(version)
  const sections=meals.sections.map(({id,text,items})=>[id,text,items.map(row=>
    JSON.stringify(row)===JSON.stringify(base.get(row.id))?row.id:row)])
  const raw=new Blob([JSON.stringify(sections)])
  if(raw.size>maxBytes)throw Error(tr(tooLarge))
  const stream=raw.stream().pipeThrough(new CompressionStream('gzip'))
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer())
  let binary=''
  for(let i=0;i<compressed.length;i+=8192)binary+=String.fromCharCode(...compressed.subarray(i,i+8192))
  const url=site+'#meals='+version+'.'+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  if(url.length>maxLength)throw Error(tr(tooLarge))
  return url
}

export async function unpackMeals(fragment){
  const match=fragment.match(/^#meals=([1234])\./)
  if(fragment.length>maxLength||!match)throw Error(tr(invalid))
  try {
    const body=fragment.slice(match[0].length)
    if(!/^[A-Za-z0-9_-]+$/.test(body))throw Error(tr(invalid))
    const encoded=body.replaceAll('-','+').replaceAll('_','/')
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    let size=0
    const chunks=[]
    for await(const chunk of stream){
      size+=chunk.length
      if(size>maxBytes)throw Error(tr(tooLarge))
      chunks.push(chunk)
    }
    const data=JSON.parse(await new Blob(chunks).text())
    const base=await index(Number(match[1]))
    let count=0
    if(!Array.isArray(data)||data.length>500)throw Error(tr(invalid))
    const sections=data.map(([id,text,rows])=>({id,text,items:rows.map(row=>{
      if(++count>3000)throw Error(tr(invalid))
      if(typeof row!=='string')return row
      if(!base.has(row))throw Error(tr(invalid))
      return base.get(row)
    })}))
    return {food:1,kind:'meals',title:'Meals',sections}
  } catch(e) {throw Error(tr(e.message===tr(tooLarge)?tooLarge:invalid))}
}
