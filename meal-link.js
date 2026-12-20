import recipes from './data/recipes-v2.json' with {type:'json'}
import {defaults} from './default-meals.js'
import {items,roomMeals,shareMeals} from './library.js'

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
      version===2?recipes:defaults
    const base=roomMeals(data)
    const snapshot=await shareMeals(base,items(base),true)
    originals.set(version,new Map(items(snapshot).map(row=>[row.id,row])))
  }
  return originals.get(version)
}

export async function mealLink(site,meals){
  const version=items(meals).some(row=>row.id.startsWith('mat-chain-')||row.id.startsWith('mat-local-'))?3:2
  const base=await index(version)
  const sections=meals.sections.map(({id,text,items})=>[id,text,items.map(row=>
    JSON.stringify(row)===JSON.stringify(base.get(row.id))?row.id:row)])
  const raw=new Blob([JSON.stringify(sections)])
  if(raw.size>maxBytes)throw Error(tooLarge)
  const stream=raw.stream().pipeThrough(new CompressionStream('gzip'))
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer())
  let binary=''
  for(let i=0;i<compressed.length;i+=8192)binary+=String.fromCharCode(...compressed.subarray(i,i+8192))
  const url=site+'#meals='+version+'.'+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  if(url.length>maxLength)throw Error(tooLarge)
  return url
}

export async function unpackMeals(fragment){
  const match=fragment.match(/^#meals=([123])\./)
  if(fragment.length>maxLength||!match)throw Error(invalid)
  try {
    const body=fragment.slice(match[0].length)
    if(!/^[A-Za-z0-9_-]+$/.test(body))throw Error(invalid)
    const encoded=body.replaceAll('-','+').replaceAll('_','/')
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    let size=0
    const chunks=[]
    for await(const chunk of stream){
      size+=chunk.length
      if(size>maxBytes)throw Error(tooLarge)
      chunks.push(chunk)
    }
    const data=JSON.parse(await new Blob(chunks).text())
    const base=await index(Number(match[1]))
    let count=0
    if(!Array.isArray(data)||data.length>500)throw Error(invalid)
    const sections=data.map(([id,text,rows])=>({id,text,items:rows.map(row=>{
      if(++count>3000)throw Error(invalid)
      if(typeof row!=='string')return row
      if(!base.has(row))throw Error(invalid)
      return base.get(row)
    })}))
    return {food:1,kind:'meals',title:'Meals',sections}
  } catch(e) {throw Error(e.message===tooLarge?tooLarge:invalid)}
}
