import defaults from './recipes-v1.json' with {type:'json'}
import {items,roomMeals,shareMeals} from './library.js'

// Keep v1 immutable. A normal default collection needs just the ordered IDs.
// Edits, custom dishes and photos travel in the fragment, never to the server.
const maxLength=1000000
const maxBytes=4000000
const tooLarge='This collection is too large for a link. Use Copy & paste to save a file.'
const invalid='This meal link is incomplete. Ask for the full link.'
let originals
async function index(){
  if(!originals){
    const base=roomMeals(defaults)
    const snapshot=await shareMeals(base,items(base),true)
    originals=new Map(items(snapshot).map(row=>[row.id,row]))
  }
  return originals
}

export async function mealLink(site,meals){
  const base=await index()
  const sections=meals.sections.map(({id,text,items})=>[id,text,items.map(row=>
    JSON.stringify(row)===JSON.stringify(base.get(row.id))?row.id:row)])
  const raw=new Blob([JSON.stringify(sections)])
  if(raw.size>maxBytes)throw Error(tooLarge)
  const stream=raw.stream().pipeThrough(new CompressionStream('gzip'))
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer())
  let binary=''
  for(let i=0;i<compressed.length;i+=8192)binary+=String.fromCharCode(...compressed.subarray(i,i+8192))
  const url=site+'#meals=1.'+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  if(url.length>maxLength)throw Error(tooLarge)
  return url
}

export async function unpackMeals(fragment){
  if(fragment.length>maxLength||!/^#meals=1\.[A-Za-z0-9_-]+$/.test(fragment))throw Error(invalid)
  try {
    const encoded=fragment.slice('#meals=1.'.length).replaceAll('-','+').replaceAll('_','/')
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
    const base=await index()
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
