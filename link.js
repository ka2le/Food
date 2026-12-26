import {tr,language,sectionName,mealName} from './language.js'
import {FoodConnection,RELAY,SITE,serverLink} from './connection.js'
import {mealLink,unpackMeals} from './meal-link.js'
import {initializeMeals,upgradeIllustrations,defaultRecipes} from './defaults.js'
import {items,preview,parseBackup,backup,shareMeals} from './library.js'
import {ui,book,page,save,load,render,go,start,back,el,box,row,flex,small,label,h,header,sectionTitle,button,action,icon,field,fmt,focus,dishIcon,facts,ratingText} from './ui.js'

export const net=new FoodConnection()
ui.hasAccess=()=>net.hasAccess
function error(text){return text&&box('error',tr(text))}
function ownServer(){
  const guide=el('a','android',tr('Cloudflare setup guide'))
  guide.href=language==='sv'?'cloudflare-sv.html':'cloudflare.html'
  return el('details','',el('summary','',tr('Use my own Cloudflare')),box('stack',
    small(tr('Deploy the Äta? web app, then paste your private setup link above. Each server has its own meals and room history in this browser. Never paste an API token.')),guide))
}
function pasteLink(p,matcherOnly=false){
  let input
  const report=box('error')
  function change(){
    p.draft=input.value
    report.replaceChildren()
    paste.hidden=!!p.draft.trim()
    submit.hidden=!paste.hidden
  }
  function open(){
    const text=input.value.trim()
    if(!matcherOnly&&text.startsWith(net.site+'#meals=')){
      location.hash=text.slice(net.site.length)
      return
    }
    const code=net.parseLink(text)
    const other=!code&&serverLink(text)
    if(other&&other.origin!==net.origin&&(!matcherOnly||!other.hash.startsWith('#food=l_'))){
      const visit=el('a','android',tr('Open ')+other.hostname)
      visit.href=other.href
      visit.rel='noreferrer'
      report.replaceChildren(box('stack',small(tr('Only open a server you trust. Your current notebook stays here.')),visit))
      return
    }
    if(matcherOnly&&(!code||code.startsWith('l_'))){
      report.textContent=tr('Paste an Äta? invitation or a Dinnr link.')
      focus(input)
      return
    }
    if(!code){report.textContent=tr('Paste the full Äta? link.');focus(input);return}
    location.hash='food='+code
  }
  input=field(matcherOnly?tr('Invitation or Dinnr link'):tr('Äta? link'),p.draft||'',change,{submit:open,cls:'flex'})
  const submit=button(tr('Open'),open)
  const paste=button(tr('Paste link'),async()=>{
    try{input.value=await navigator.clipboard.readText();change();open()}
    catch{focus(input);report.textContent=tr('Paste into the Äta? link field, then open it.')}
  })
  change()
  return box('stack',row(input,paste,submit),report)
}
function matcherAccess(p){
  return [header('Dinnr'),box('stack',
    sectionTitle('heart',tr('Match with someone')),
    tr('You’ll need an invitation to match together. Ask someone with access to send you an Äta? invitation or a Dinnr link.'),
    pasteLink(p,true),ownServer(),el('hr'),h(tr('Pick on your own')),
    small(tr('Swipe now and invite someone later. Your choices stay in this browser.')),
    action(tr('Start solo'),()=>go('matcher')))]
}
function join(p){
  const info=p.info
  const title={invite:tr('Äta? invitation'),library:tr('Shared meals'),room:'Dinnr'}[info?.kind]
  let android
  if(/Android/i.test(navigator.userAgent)&&p.code){
    android=el('a','android',tr('Open in Äta?'))
    const fallback=encodeURIComponent(net.link(p.code))
    android.href='intent://join/'+net.androidRoute+'#food='+p.code+'#Intent;scheme=foodapp;package=dev.kalle.food;S.browser_fallback_url='+fallback+';end'
  }
  return box('gate stack',icon(info?.kind==='room'?'heart':'bowl','large'),
    el('h1','',title||tr('Open Äta?')),info?.mealCount&&info.mealCount>0?label(fmt(info.mealCount,'meal')):null,
    info&&small(info.kind==='room'?tr('Everyone in the room must like a meal to match.'):
      info.kind==='library'?tr('Review the meals and recipes before adding them to your collection.'):
      tr('Keep recipes, pick dinner and invite others.')),
    info&&small(info.kind==='room'?tr('Joining lets you host rooms later. Anyone with this link can join.'):
      tr('Accepting enables shared Dinnr in this browser. Each setup link invites one device.')),
    p.pending&&label(tr('Opening…')),error(p.error),!p.pending&&info&&action(({invite:tr('Accept invitation'),library:tr('Review meals'),room:tr('Join Dinnr')})[info.kind],()=>claim(p)),
    !p.pending&&p.code&&!info&&action(tr('Retry'),boot),android,
    !p.pending&&button(tr('Back to Äta?'),()=>start('dinner')))
}
async function claim(p){
  if(p.pending)return
  p.error='';p.pending=true;render()
  try{
    const reply=await net.accept(p.code)
    await initializeMeals()
    if(page()!==p)return
    if(reply.kind==='room'){
      ui.enterRoom(reply)
      start('dinner')
      go('matcher')
    }else if(reply.kind==='library'){
      const plans=preview(book,reply.meals,true)
      if(plans.length)await upgradeIllustrations({meals:plans[0].next})
      if(page()!==p)return
      start('transfer',{plans,linked:true})
    }else {
      start('dinner')
      if(p.fromMatcher)go('matcher')
    }
  }catch(e){p.error=e.message;p.pending=false;render()}
}

let initialized=false
export async function boot(){
  const p={name:'join',pending:true,code:net.parseLink(),fromMatcher:page()?.name==='matcherAccess'}
  ui.path=[p]
  try{
    if(!initialized){await load();initialized=true}
    // Keep an existing notebook on its original origin. Older phone links
    // and new visitors to the former address open the GitHub Pages app.
    if(location.origin===RELAY&&ui.newNotebook&&!net.hasAccess){
      location.replace(SITE+location.hash)
      return
    }
    await initializeMeals()
    if(page()!==p)return
    if(location.hash.startsWith('#meals=')){
      const plans=preview(book,await unpackMeals(location.hash),true)
      if(page()===p)start('transfer',{plans,linked:true})
      return
    }
    if(location.hash){
      render()
      if(!p.code)throw Error(tr('This Äta? link is incomplete.'))
      p.info=await net.preview(p.code)
      if(page()===p){p.pending=false;render()}
    }else start('dinner')
  }catch(e){
    if(page()===p){p.pending=false;p.error=e.message;render()}
  }
}
window.addEventListener('hashchange',()=>{if(location.hash)boot()})

export async function copy(p,link){
  p.link=link
  try{await navigator.clipboard.writeText(link);p.copied=true}
  catch{p.copied=false}
}
export function copied(p){
  if(!p.link)return null
  const link=field(p.target==='meals'?tr('Meal link'):tr('Invitation link'),p.link,()=>{})
  link.readOnly=true
  link.onfocus=()=>link.select()
  const done=button(tr('Done'),()=>{p.link=null;render()})
  if(!p.copied)return box('stack',label(tr('Select and copy the link')),row(flex(link),done))
  return row(el('details','copied flex',el('summary','',tr('Link copied')),
    row(flex(link),button(tr('Copy again'),async()=>{await copy(p,p.link);render()}))),done)
}
function undoTransfer(p,linked=false){
  return ui.undoPaste&&button(linked?tr('Undo import'):tr('Undo paste'),()=>{
    Object.assign(book,ui.undoPaste)
    ui.picks=null;ui.meals=null;ui.pantry=null
    p.message=linked?tr('Import undone.'):tr('Paste undone.')
    if(linked)p.link=null
    save();render()
  })
}
function share(p){
  const member=net.hasAccess
  const meals=items(book.meals).filter(r=>r.text.trim())
  async function create(type){
    if(p.pending)return
    p.pending=type;p.error='';p.link=null;render()
    try{
      const payload=type!=='invite'&&await shareMeals(book.meals,meals,true)
      const url=type==='invite'?await net.invite():type==='combined'?
        await net.shareLibrary(payload):await mealLink(net.site,payload)
      await copy(p,url)
      p.target=type
    }catch(e){p.error=e.message}
    finally{p.pending=null;render()}
  }
  return [header(member?tr('Share & invite'):tr('Share meals')),box('stack',
    p.message&&row(flex(label(p.message)),undoTransfer(p,true)),
    meals.length>0&&[sectionTitle('recipe_book',tr('Share all meals')),
      small(tr('Includes sections, archived meals, recipes, illustrations and available photos. Your ratings, favourites and history stay here.')),
      small(tr('Anyone with the link can read this copy. The meals are stored in the link itself.')),
      p.target==='meals'&&p.link?copied(p):action(p.pending==='meals'?tr('Preparing…'):tr('Copy meal link'),()=>create('meals')),el('hr')],
    member&&[sectionTitle('heart',tr('Give access to Äta?')),
      small(tr('Give one device access to create rooms. To match together, invite from Dinnr.')),
      meals.length>0&&(p.target==='combined'&&p.link?copied(p):button(p.pending==='combined'?tr('Preparing…'):tr('Copy invite with meals'),()=>create('combined')))],
    member&&(p.target==='invite'&&p.link?copied(p):button(p.pending==='invite'?tr('Preparing…'):tr('Copy setup link'),()=>create('invite'))),
    error(p.error),el('hr'),pasteLink(p),ownServer())]
}

function fileFrom(text){
  const link=el('a')
  link.download='Food.json'
  link.href=URL.createObjectURL(new Blob([text],{type:'application/json'}))
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
function reviewTransfer(p){
  const plans=p.plans
  function cancel(){
    if(p.linked)start('dinner')
    else {p.plans=null;p.expanded=null;render({top:true})}
  }
  function apply(){
    ui.undoDefaults=null;p.defaultsResult=null
    ui.undoPaste=Object.fromEntries(plans.map(({kind})=>[kind,book[kind]]))
    for(const {kind,next} of plans)book[kind]=next
    ui.removed=null;save(false)
    ui.picks=null;ui.meals=null;ui.pantry=null
    if(p.linked)return start('share',{message:tr('Meals updated.')})
    p.plans=null;p.expanded=null;p.message=tr('Changes applied.')
    render({top:true})
  }
  // Preserve the expanded sections and the selected meal when returning from a recipe.
  const expanded=p.expanded??=new Set()
  function disclosure(key,title,content){
    const node=el('details',key.items?'preview':'',el('summary','',title),content)
    node.open=expanded.has(key)
    node.ontoggle=()=>node.open?expanded.add(key):expanded.delete(key)
    return node
  }
  function summary(plan){
    const meals=plan.kind==='meals',allNew=plan.added===plan.previewSections.reduce((n,s)=>n+s.items.length,0)
    const counts=facts(plan.added&&fmt(plan.added,meals?'new meal':'new ingredient'),
      plan.changes.length&&fmt(plan.changes.length,'update'))
    function entry(s,item){
      if(!meals)return box('tear',item.text)
      const detail=facts(!allNew&&tr(plan.rowChanges.get(item.id)),item.meta?.disabled&&tr('Archived'),ratingText(item.recipe||{}))
      const node=button([dishIcon(item),flex(h(mealName(item)),detail&&small(detail)),el('span','arrow')],()=>{
        p.inspected=item
        go('previewRecipe',{s,item})
      },'row entry tear')
      if(p.inspected===item){
        p.inspected=null
        requestAnimationFrame(()=>node.focus({preventScroll:true}))
      }
      return node
    }
    return box('stack',sectionTitle(meals?'recipe_book':'jar',tr(plan.next.title)),counts&&label(counts),
      plan.changes.length>0&&disclosure(plan,tr('Changes'),plan.changes.map(small)),
      plan.previewSections.map(s=>s.items.length?
        disclosure(s,(sectionName(s))+' · '+s.items.length,s.items.map(item=>entry(s,item))):
        small((sectionName(s))+' · 0')))
  }
  const which=plans.length===2?'both':plans[0]?.next.title
  return [header(tr('Review changes'),[],false,tr('Back'),cancel),
    !plans.length?box('stack',h(tr('Already up to date')),button(tr('Done'),cancel)):
    box('stack',plans.some(plan=>plan.changes.length)&&small(tr('Matching entries may change. Other entries stay.')),
      plans.map(summary),box('bottom row wrap',action(tr('Apply ')+tr(which),apply),button(tr('Cancel'),cancel)))]
}
function transfer(p){
  if(p.plans)return reviewTransfer(p)
  async function parse(text){
    p.error='';p.message=''
    try{
      const plans=await parseBackup(book,text)
      const meals=plans.find(plan=>plan.kind==='meals')?.next
      if(meals)await upgradeIllustrations({meals})
      p.plans=plans
      p.raw=null
    }catch(e){p.error=e.message}
    render({top:true})
  }
  const file=el('input')
  file.type='file';file.accept='.json,.txt,application/json,text/plain';file.hidden=true
  file.onchange=async()=>{
    if(!file.files[0])return
    try{await parse(await file.files[0].text())}
    catch(e){p.error=e.message;render()}
  }
  const input=field(tr('Paste Äta? JSON'),p.raw||'',value=>p.raw=value,{multi:true,cls:'raw'})
  return [header(tr('Import Export')),box('stack',p.message&&label(p.message),
    undoTransfer(p),
    small(tr('Files include your illustration choices. Photos stay on this device. Use a meal link to share them.')),
    box('panel',sectionTitle('copy',tr('Export')),small(tr('Meals and Pantry together')),
      row(button(tr('Copy'),async()=>{
        const text=backup(book)
        try{await navigator.clipboard.writeText(text);p.message=tr('Copied Meals and Pantry.')}
        catch{p.manual=text}
        render()
      }),button(tr('Save file'),()=>fileFrom(backup(book)))),
      p.manual&&field(tr('Copy Äta? JSON'),p.manual,(_,node)=>node.select(),{multi:true,cls:'raw'})),
    box('panel paper',sectionTitle('notebook',tr('Import')),small(tr('Review either list or both')),file,
      row(button(tr('Paste'),async()=>{
        try{await parse(await navigator.clipboard.readText())}
        catch{p.raw='';render();focus(document.querySelector('.raw:last-of-type'))}
      }),button(tr('Open file'),()=>file.click())),
      p.raw!=null&&box('',input,button(tr('Review changes'),()=>parse(input.value))),error(p.error)),
    defaultRecipes(p),
    ...[book.meals,book.pantry].map(list=>sectionTitle(list.kind==='meals'?'recipe_book':'jar',tr(list.title)+' · '+items(list).length)))]
}
Object.assign(ui.pages,{share,join,matcherAccess,transfer})
