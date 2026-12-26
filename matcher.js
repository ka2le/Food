import {tr,language,sectionName,mealName} from './language.js'
import {roomMeals,shareMeals} from './library.js'
import {index,eligible,dinnerIndex,matches,shuffle,cuisineOf} from './dinner.js'
import {ui,book,page,save,render,go,back,el,box,row,flex,small,label,h,button,action,chip,header,iconButton,mealImage,ratingText,facts} from './ui.js'
import {dinnrDeck,dinnrPlate} from './dinnr.js'
import {net,copy,copied} from './link.js'
import {sharedRecipe} from './recipe.js'

const active=()=>book.rooms.find(room=>room.code===book.active)
const status=room=>!room.code?tr('Solo'):room.joined?(room.participants||2)+tr(' people'):tr('Waiting for others')
const voteFor=(round,id)=>Object.hasOwn(round.votes,id)?round.votes[id]:null

// Each device keeps its own queue. Filters and history never reorder the notebook.
function nextCards(round,source,deck){
  const known=new Set(round.order)
  const added=source.filter(m=>!known.has(m.row.id)).map(m=>m.row.id)
  if(added.length){
    round.order=[...known,...shuffle(added)]
    save(false)
  }
  const remaining=new Map(deck.filter(m=>!voteFor(round,m.row.id)).map(m=>[m.row.id,m]))
  return (round.order||[]).map(id=>remaining.get(id)).filter(Boolean).slice(0,2)
}

// A poll may complete after a second, different choice. Only retire a pending
// vote when the server confirms the latest value for the same dish.
function receive(round,remote,sent){
  const before=JSON.stringify([round.votes,round.matches,round.joined,round.participants,round.visible,round.pending,round.error])
  if(sent&&remote.votes[sent]===round.votes[sent])round.pending=round.pending.filter(id=>id!==sent)
  for(const id of round.pending)remote.votes[id]=round.votes[id]
  const matches=remote.matches.filter(id=>!round.pending.includes(id)&&remote.votes[id]==='like')
  if(!matches.includes(round.suggestion))round.suggestion=matches.find(id=>!round.matches.includes(id))
  Object.assign(round,{matches,joined:remote.joined,votes:remote.votes,error:'',
    participants:remote.participants??(remote.joined?2:1),visible:remote.visible??null})
  return before!==JSON.stringify([round.votes,matches,round.joined,round.participants,round.visible,round.pending,round.error])
}

const running=new Set()
async function sync(round){
  if(!round||running.has(round))return
  running.add(round)
  try {
    do {
      const version=round.filters
      const id=round.pending[0]
      const snapshot=id?await net.vote(round.code,id,round.votes[id]):await net.poll(round.code)
      if(version!==round.filters)continue
      if(receive(round,snapshot,id)){
        save(false)
        if(page().name==='matcher'&&round===active()&&!page().leaving)render()
      }
    }while(round.pending.length)
  }catch(e){
    if(round.error!==e.message){
      round.error=e.message
      if(page().name==='matcher'&&round===active()&&!page().leaving)render()
    }
  }finally{running.delete(round)}
}
function poll(){
  if(!book||document.hidden||!net.hasAccess)return
  for(const room of book.rooms){
    if(room.pending.length||room===active()&&page().name==='matcher')sync(room)
  }
}
setInterval(poll,7000)
window.addEventListener('online',poll)
document.addEventListener('visibilitychange',poll)

ui.enterRoom=remote=>{
  let round=book.rooms.find(room=>room.code===remote.code)
  if(!round){
    round={code:remote.code,meals:roomMeals(remote.meals),created:Date.now(),host:remote.host,
      votes:{},matches:[],pending:[]}
    book.rooms.unshift(round)
  }
  receive(round,remote)
  book.active=round.code
  save(false)
}

function keyed(node,key){
  node.dataset.focusKey=key
  return node
}

function results(round,deck){
  const lists={
    Discards:deck.filter(m=>voteFor(round,m.row.id)==='pass'),
    Likes:deck.filter(m=>voteFor(round,m.row.id)==='like')
  }
  if(round.code)lists.Matches=deck.filter(m=>round.matches.includes(m.row.id))
  return lists
}

function visibleDeck(round,base){
  if(!round.code)return round.filters?.length?matches(base,round.filters):base
  if(!round.visible)return base
  const allowed=new Set(round.visible)
  return base.filter(m=>allowed.has(m.row.id))
}

// Most saved rounds need only the voted rows. Avoid building a full search
// index per room when scrolling through a long history.
function savedResults(round,live){
  if(round===book.solo)return results(round,visibleDeck(round,live))
  if(!round.code&&round.filters?.length)return results(round,visibleDeck(round,index(round.meals).meals))
  const rows=[]
  const matched=new Set(round.matches)
  for(const s of round.meals.sections)for(const row of s.items){
    if(!row.meta?.disabled&&(voteFor(round,row.id)||matched.has(row.id)))rows.push({s,row,r:row.recipe||{}})
  }
  return results(round,visibleDeck(round,rows))
}

const details=m=>facts(sectionName(m.s),ratingText({...m.r,cuisine:cuisineOf(m.row)}))
function resultRow(m,matched,open,change){
  return box('row tear',
    button([mealImage(m.row),flex(h(mealName(m.row)),small(details(m)),matched&&label(tr('Everyone liked this')))],open,'flex row entry'),
    change)
}

// Reading a saved ballot must not activate it, change its order or sync its room.
ui.pages.roundPreview=p=>{
  const {round,lists,tab}=p
  function select(name){
    p.positions.set(tab,window.scrollY)
    p.tab=name
    render({top:true})
    window.scrollTo(0,p.positions.get(name)||0)
  }
  return [header(status(round),[button(tr('Resume'),p.resume)]),
    box('chips',Object.entries(lists).map(([name,group])=>chip(tr(name)+' '+group.length,tab===name,()=>select(name)))),
    box('list',!lists[tab].length&&h(tr('No '+tab.toLowerCase()+' yet')),
      lists[tab].map(m=>resultRow(m,tab==='Likes'&&round.matches?.includes(m.row.id),
        ()=>go('previewRecipe',{s:m.s,item:m.row}))))]
}

function matcher(p){
  const soloHistory=book.soloHistory||[]
  const round=soloHistory.find(r=>r.id===book.active)||active()||book.solo,paired=!!round.code
  p.leaving=false
  const snapshot=round!==book.solo
  if(p.last!==round){
    p.last=round;p.positions=new Map();p.moved=null
    if(paired&&net.hasAccess)sync(round)
  }
  const restricted=!snapshot&&!!(book.omitted.length||book.filters.length)
  const live=book.solo.all?dinnerIndex(book,true).meals:eligible(book)
  const source=snapshot?index(round.meals):dinnerIndex(book,book.solo.all)
  const base=snapshot?source.meals:live
  const deck=visibleDeck(round,base)
  function filters(){
    go('filters',{room:{data:{...source,meals:base},choices:round.filters||[],apply:async(choices,results)=>{
      if(paired){
        const reply=await net.filter(round.code,choices.length?results.map(m=>m.row.id):null)
        receive(round,reply)
      }
      round.filters=[...choices]
      p.review=null;p.detail=null;p.link=null
      save(false)
    }},expanded:new Set(['Sections'])})
  }
  const [meal,next]=nextCards(round,source.meals,deck)
  const suggestion=deck.find(m=>m.row.id===round.suggestion)
  const lists=results(round,deck)
  const left=deck.length-lists.Discards.length-lists.Likes.length
  const fresh=()=>render({top:true})
  // Keep the card and each list at their own reading position, including after inspecting a recipe.
  const view=()=>p.confirm||p.detail||p.review||suggestion?.row||meal?.row
  function navigate(changes){
    if(!p.detail)p.positions.set(view(),window.scrollY)
    Object.assign(p,changes)
    if(!p.detail&&p.review!==p.moved?.list)p.moved=null
    fresh()
    window.scrollTo(0,p.positions.get(view())||0)
  }
  const close=()=>navigate({review:null,detail:null})
  const review=name=>navigate({review:name,detail:null})
  function choose(code,fromPreview=false){
    book.active=code;p.link=null;p.confirm=null;p.detail=null;p.review=null;p.moved=null
    save(false)
    if(fromPreview){p.scroll=0;back()}
    else fresh()
  }
  function keep(){round.suggestion=null;save(false);fresh()}
  function leave(){
    if(p.wait)return
    if(p.confirm)navigate({confirm:null,error:''})
    else if(p.detail)navigate({detail:null})
    else if(p.review)close()
    else if(suggestion)keep()
    else back()
  }
  function show(m){
    if(snapshot)navigate({detail:m})
    else go('recipe',{item:m.row})
  }
  function vote(m,choice,undo=false){
    round.created??=Date.now()
    const id=m.row.id
    p.moved=p.review&&!undo?{list:p.review,meal:m,choice,previous:voteFor(round,id)}:null
    round.votes[id]=choice
    if(paired){
      if(!round.pending.includes(id))round.pending.push(id)
      round.matches=round.matches.filter(other=>other!==id)
      if(round.suggestion===id)round.suggestion=null
      sync(round)
    }
    save(false)
    render({top:!p.review,refocus:p.review?(undo?'change-'+id:'undo'):'dinnr-card'})
  }
  const caption=status(round)+' · '+left+tr(' left')
  function newSolo(){
    if(Object.keys(book.solo.votes).length){
      const ids=new Set(live.map(m=>m.row.id))
      const sections=book.meals.sections.map(s=>({id:s.id,text:s.text,items:s.items.filter(m=>ids.has(m.id))}))
      const old={...book.solo,id:'s_'+crypto.randomUUID(),meals:structuredClone({sections})}
      book.soloHistory=[old,...soloHistory]
    }
    book.solo={votes:{},order:[],all:book.solo.all}
    choose(null)
  }
  function rooms(){
    const saved=[book.solo,...soloHistory,...book.rooms].filter(r=>r!==round&&(r.code||Object.keys(r.votes).length))
      .sort((a,b)=>(b.created||0)-(a.created||0))
    const date=r=>r.created?new Date(r.created).toLocaleString(language):''
    return box('list',h(status(round)+tr(' · Current')),round.created&&small(date(round)),
      box('chips',Object.entries(lists).map(([name,group])=>chip(tr(name)+' '+group.length,false,
        ()=>navigate({confirm:null,review:name,detail:null})))),
      box('row wrap',button(left?tr('Back to swiping'):tr('Back to round'),()=>choose(book.active)),
        (snapshot||Object.keys(round.votes).length>0)&&button(tr('New solo round'),newSolo)),
      saved.map(r=>{
        const code=r.code||r.id||null
        const lists=savedResults(r,live)
        const preview=tab=>go('roundPreview',{round:r,lists,tab,positions:new Map(),resume:()=>choose(code,true)})
        return box('saved-round tear',
          button([flex(h(status(r)),small(date(r))),label(tr('Resume ›'))],()=>choose(code),'row entry'),
          box('chips',Object.entries(lists).map(([name,group])=>{
            const count=tr(name)+' '+group.length
            return button(count,()=>preview(name),'chip',facts(tr('Preview ')+count,status(r),date(r)))
          })))
      }))
  }
  async function invite(freshRoom){
    if(p.wait)return
    p.wait=true;p.error='';render()
    try{
      const reuse=!freshRoom&&paired
      let code=round.code
      if(!reuse){
        const selection=freshRoom&&snapshot?live:deck
        const source=freshRoom?book.meals:round.meals||book.meals
        const payload=await shareMeals(source,selection.map(m=>m.row))
        const votes=freshRoom?{}:Object.fromEntries(deck.filter(m=>voteFor(round,m.row.id)).map(m=>[m.row.id,round.votes[m.row.id]]))
        const reply=await net.createRoom(payload,votes)
        ui.enterRoom(reply)
        code=reply.code
      }
      p.confirm=null;p.detail=null;p.review=null
      await copy(p,net.link(code))
    }catch(e){p.error=e.message}
    finally{p.wait=false;render()}
  }
  function confirmation(){
    return box('stack room-invite',
      tr('Anyone with the link can join and host rooms. Everyone must like a meal to match.'),
      p.error&&box('error',tr(p.error)),p.wait?label(tr('Preparing…')):[
        deck.length>0&&[action(tr('Invite to current match'),()=>invite(false)),
          small(paired?tr('Copy this room’s link for more people.'):tr('Keep your likes and discards.'))],
        (snapshot?live:deck).length?[action(tr('Invite to a fresh room'),()=>invite(true)),small(tr('Start with your dinner selection and no votes.'))]:
          small(tr('No meals in your dinner selection. Adjust filters in Suggestions.')),
        button(tr('Cancel'),leave)])
  }
  const canShare=net.hasAccess&&(deck.length>0||snapshot&&live.length>0)
  const moved=!p.detail&&!p.confirm&&p.moved?.list===p.review?p.moved:null
  const undo=moved&&voteFor(round,moved.meal.row.id)===moved.choice&&box('row undo',
    flex(small(mealName(moved.meal.row)+' → '+tr(moved.choice==='like'?'Likes':'Discards'))),
    keyed(button(tr('Undo'),()=>vote(moved.meal,moved.previous,true)),'undo'))
  const history=!p.detail&&['Discards','Likes'].includes(p.review)
  const title=p.confirm==='rooms'?tr('Room history'):p.confirm==='invite'?tr('Invite to Dinnr'):p.detail?tr('Recipe'):'Dinnr'
  const controls=box('controls',header(title,[],false,p.detail?'Dinnr':tr('Back'),leave),
    !p.confirm&&!p.detail&&box('row wrap',
      label(caption),restricted&&button(book.solo.all?tr('Use suggestion filters'):tr('Use all dinner meals'),()=>{
        book.solo.all=!book.solo.all;save(false);close()
      }),
      paired&&round.visible&&!round.host&&small(tr('Filtered by host')),
      flex(),row((!paired||round.host)&&iconButton('sieve',tr('Room filters'),filters),
      !net.hasAccess&&iconButton('invite',tr('Add invite'),()=>ui.path.at(-2)?.name==='matcherAccess'?back():go('matcherAccess')),
      canShare&&iconButton('invite',tr('Invite a partner'),()=>navigate({confirm:'invite',link:null})),
      iconButton('history',tr('Dinnr history'),()=>navigate({confirm:'rooms',link:null})))),
    !p.confirm&&!p.detail&&(history||paired)&&box('chips',Object.entries(lists).map(([name,group])=>{
      if(!history&&name!=='Matches')return null
      const selected=p.review===name&&!p.detail
      return keyed(chip(tr(name)+' '+group.length,selected,()=>selected&&name==='Matches'?close():review(name)),name)
    })),
    round.error?
      row(small(tr('Saved here. ')+tr(round.error)),button(tr('Retry'),()=>sync(round))):round.pending?.length?small(tr('Sending choices…')):null,
    canShare&&copied(p),undo)

  function content(){
    if(p.confirm==='rooms')return rooms()
    if(p.confirm)return confirmation()
    if(p.detail)return sharedRecipe(p.detail.s,p.detail.row)
    if(p.review){
      const group=lists[p.review],liked=p.review!=='Discards'
      return box('list',!group.length&&h(tr('No '+p.review.toLowerCase()+' yet')),group.map(m=>{
        const change=keyed(button(liked?tr('Discard'):tr('Like'),()=>vote(m,liked?'pass':'like'),liked?'':'green'),'change-'+m.row.id)
        change.setAttribute('aria-description',mealName(m.row))
        return resultRow(m,p.review==='Likes'&&round.matches?.includes(m.row.id),()=>show(m),change)
      }),box('bottom',button(!left?tr('Back to round'):tr('Back to swiping'),close)))
    }
    const current=suggestion||meal
    if(!current){
      const matches=lists.Matches?.length
      return box('center stack',h(!deck.length?tr('No meals to swipe'):matches?tr('You’ve found dinner'):
        paired&&round.joined?tr('No matches yet'):tr('You’ve seen every meal')),
        !deck.length?round.filters?.length?button(tr('Adjust filters'),filters):restricted&&!book.solo.all?button(tr('Use all dinner meals'),()=>{book.solo.all=true;save(false);fresh()}):button(tr('Back to Suggestions'),back):
        matches?action(tr('See matches'),()=>review('Matches')):
        button(lists.Likes.length?tr('Review likes'):tr('Review discards'),()=>review(lists.Likes.length?'Likes':'Discards')))
    }
    if(!suggestion)return dinnrDeck(meal,next,details,()=>show(meal),choice=>vote(meal,choice),()=>{
      p.leaving=true
      controls.inert=true
    })
    const card=box('match-card stars',el('h2','large-name',tr('Everyone liked')),
      dinnrPlate(suggestion,details(suggestion),()=>show(suggestion)))
    card.setAttribute('aria-live','polite')
    return box('deck',card,box('bottom row wrap',button(left?tr('Keep swiping'):tr('Done'),keep),
      action(suggestion.r.ingredients||suggestion.r.steps?tr('Open recipe'):tr('Meal details'),()=>show(suggestion))))
  }
  return [controls,box('matcher-main',content())]
}
ui.pages.matcher=matcher
