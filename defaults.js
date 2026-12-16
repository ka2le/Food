import {items,roomMeals} from './library.js'
import defaults from './recipes-v1.json' with {type:'json'}
import updatedArt from './default-art.json' with {type:'json'}
import {addDefaults,clearDefaults,defaultCounts,fillIllustrations} from './default-meals.js'
import {ui,book,page,save,render,header,row,box,button,action,small,label,fmt,flex} from './ui.js'

let catalog
async function recipes(){
  // Keep the original v1 snapshot immutable for existing shared links.
  if(!catalog){
    catalog=roomMeals(defaults)
    for(const row of items(catalog)){
      if(updatedArt[row.id])row.recipe.illustration=updatedArt[row.id]
    }
  }
  return catalog
}

export async function upgradeIllustrations(notebook){
  if(!items(notebook.meals).some(r=>r.id.startsWith('mat-')))return
  // A temporary defaults outage should not block an existing notebook or file.
  const defaults=await recipes().catch(()=>null)
  return defaults&&fillIllustrations(notebook,defaults)
}

// The static site needs no access to the matching service to start.
// The existence of a saved notebook, even an empty one, takes precedence.
export async function initializeMeals(){
  if(!ui.newNotebook){
    if(await upgradeIllustrations(book))save(false)
    return
  }
  const defaults=await recipes()
  if(!ui.newNotebook)return
  addDefaults(book,defaults)
  ui.newNotebook=false
  save(false)
}

function apply(p,operation,data){
  const before=structuredClone({sections:book.meals.sections,state:book.defaultMeals})
  const count=operation==='clear'?clearDefaults(book):addDefaults(book,data)
  ui.undoDefaults=count?{before,after:book.meals.sections}:null
  const receipt=count?(operation==='clear'?'Cleared ':'Loaded ')+fmt(count,'default meal'):'All default meals are already here.'
  ui.undoPaste=null
  ui.removed=null
  ui.picks=null
  p.result=null
  save(false,()=>{
    p.result=receipt
    if(page()===p)render()
  })
  render()
}
function undo(p){
  const latest=ui.undoDefaults
  if(latest?.after!==book.meals.sections)return
  book.meals.sections=latest.before.sections
  book.defaultMeals=latest.before.state
  ui.picks=null
  p.result=''
  save()
  render()
}
async function load(p){
  p.busy=true;p.error='';render()
  try{
    const defaults=await recipes()
    if(page()===p)apply(p,'load',defaults)
  }catch(e){p.error='Couldn’t load default recipes. '+e.message}
  finally{p.busy=false;if(page()===p)render()}
}
function feedback(p){
  if(p.error)return box('error',p.error)
  if(!p.result)return null
  return row(flex(label(p.result)),ui.undoDefaults?.after===book.meals.sections&&button('Undo',()=>undo(p)))
}
function settings(p){
  if(!catalog&&!p.requested){
    p.requested=true
    recipes().then(()=>{if(page()===p)render()}).catch(e=>{
      p.error=e.message
      if(page()===p)render()
    })
  }
  const {total,missing,clear}=defaultCounts(book,catalog)
  return [header('Default recipes'),box('stack',
    total!=null&&label((total-missing)+' of '+total+' meals in your collection'),
    clear>0&&small('Clearing removes '+fmt(clear,'unchanged default meal')+'. Your additions and edits stay.'),
    missing>0&&small('Loading adds missing meals and keeps your changes.'),
    missing===0&&!clear&&small('All of these meals are yours or have been edited.'),
    p.busy?label('Loading…'):box('row wrap',
      (missing>0||missing==null)&&action('Load defaults',()=>load(p)),
      clear>0&&button('Clear defaults',()=>apply(p,'clear'))),
    feedback(p))]
}
ui.pages.defaults=settings

export function firstMealsVisit(p){
  if(p.firstVisit==null){
    p.firstVisit=!book.managedMeals
    if(p.firstVisit){book.managedMeals=true;save(false)}
  }
  if(!p.firstVisit)return {}
  if(p.result)return {message:feedback(p)}
  const {clear,missing}=defaultCounts(book,catalog)
  const shortcut=p.busy?label('Loading…'):clear?button('Clear defaults',()=>apply(p,'clear')):
    missing!==0&&button('Load defaults',()=>load(p))
  if(shortcut instanceof HTMLButtonElement)shortcut.classList.add('defaults-action')
  return {shortcut,message:feedback(p)}
}
