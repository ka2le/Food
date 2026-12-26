import {tr} from './language.js'
import {items,roomMeals} from './library.js'
import {defaults,upgradeRecipes,upgradeRestaurants,addDefaults,clearDefaults,defaultCounts,fillIllustrations} from './default-meals.js'
import {ui,book,page,save,render,sectionTitle,row,box,button,action,small,label,fmt,flex} from './ui.js'

let catalog
async function recipes(){
  catalog??=roomMeals(defaults)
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
    const catalog=await recipes()
    const mealsUpdated=upgradeRecipes(book,catalog)
    const updated=upgradeRestaurants(book,catalog)
    if(await upgradeIllustrations(book)||updated||mealsUpdated)save(false)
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
  p.message=null;p.manual=null
  const receipt=count?(operation==='clear'?tr('Cleared '):tr('Loaded '))+fmt(count,'default meal'):tr('All default meals are already here.')
  ui.undoPaste=null
  ui.removed=null
  ui.picks=null
  p.defaultsResult=null
  save(false,()=>{
    p.defaultsResult=receipt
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
  p.defaultsResult=''
  save()
  render()
}
async function load(p){
  p.busy=true;p.defaultsError='';render()
  try{
    const defaults=await recipes()
    if(page()===p)apply(p,'load',defaults)
  }catch(e){p.defaultsError=tr('Couldn’t load default recipes. ')+e.message}
  finally{p.busy=false;if(page()===p)render()}
}
function feedback(p){
  if(p.defaultsError)return box('error',p.defaultsError)
  if(!p.defaultsResult)return null
  return row(flex(label(p.defaultsResult)),ui.undoDefaults?.after===book.meals.sections&&button(tr('Undo'),()=>undo(p)))
}
export function defaultRecipes(p){
  if(!catalog&&!p.requested){
    p.requested=true
    recipes().then(()=>{if(page()===p)render()}).catch(e=>{
      p.defaultsError=e.message
      if(page()===p)render()
    })
  }
  const {total,missing,clear}=defaultCounts(book,catalog)
  return box('panel stack',sectionTitle('recipe_book',tr('Default recipes')),
    total!=null&&label((total-missing)+tr(' of ')+total+tr(' meals in your collection')),
    clear>0&&small(tr('Clearing removes ')+fmt(clear,'unchanged default meal')+tr('. Your additions and edits stay.')),
    missing>0&&small(tr('Loading adds missing meals and keeps your changes.')),
    missing===0&&!clear&&small(tr('All of these meals are yours or have been edited.')),
    p.busy?label(tr('Loading…')):box('row wrap',
      (missing>0||missing==null)&&action(tr('Load defaults'),()=>load(p)),
      clear>0&&button(tr('Clear defaults'),()=>apply(p,'clear'))),
    feedback(p))
}
