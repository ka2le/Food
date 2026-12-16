import {roomMeals,shareMeals} from './library.js'
import {index,eligible} from './dinner.js'
import {ui,book,page,save,render,go,back,el,box,row,flex,small,label,h,button,action,chip,selector,fmt,header,mealImage,plate,swipe,ratingText,facts} from './ui.js'
import {net,copy,copied} from './link.js'
import {recipeText,sharedRecipe} from './recipe.js'

const active=()=>book.rooms.find(room=>room.code===book.active)
const status=room=>room.expiresAt<=Date.now()?'Round ended':room.joined?'Paired':'Waiting for partner'
const voteFor=(round,id)=>Object.hasOwn(round.votes,id)?round.votes[id]:null

// A poll may complete after a second, different choice. Only retire a pending
// vote when the server confirms the latest value for the same dish.
function receive(round,remote,sent){
  const before=JSON.stringify([round.votes,round.matches,round.joined,round.pending,round.error])
  if(sent&&remote.votes[sent]===round.votes[sent])round.pending=round.pending.filter(id=>id!==sent)
  for(const id of round.pending)remote.votes[id]=round.votes[id]
  const matches=remote.matches.filter(id=>!round.pending.includes(id)&&remote.votes[id]==='like')
  if(!matches.includes(round.suggestion))round.suggestion=matches.find(id=>!round.matches.includes(id))
  Object.assign(round,{matches,joined:remote.joined,votes:remote.votes,expiresAt:remote.expiresAt,error:''})
  return before!==JSON.stringify([round.votes,matches,round.joined,round.pending,round.error])
}

const running=new Set()
async function sync(round){
  if(!round||running.has(round)||round.expiresAt<=Date.now())return
  running.add(round)
  try {
    do {
      const id=round.pending[0]
      const snapshot=id?await net.vote(round.code,id,round.votes[id]):await net.poll(round.code)
      if(receive(round,snapshot,id)){
        save(false)
        if(page().name==='matcher'&&round===active())render()
      }
    }while(round.pending.length)
  }catch(e){
    if(round.error!==e.message){
      round.error=e.message
      if(page().name==='matcher'&&round===active())render()
    }
  }finally{running.delete(round)}
}
function poll(){
  if(!book||document.hidden||!net.hasAccess)return
  for(const room of book.rooms){
    if(room===active()&&page().name==='matcher'&&room.expiresAt<=Date.now()&&!page().ended)render()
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
      votes:{},matches:[],pending:[],expiresAt:remote.expiresAt}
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

function matcher(p){
  const round=(net.hasAccess&&active())||book.solo,paired=!!round.code
  if(p.last!==round){
    p.last=round;p.positions=new Map();p.moved=null
    if(paired)sync(round)
  }
  const restricted=!paired&&!!(book.omitted.length||book.filters.length)
  const deck=paired?index(round.meals).meals:p.all?index(book.meals).meals:eligible(book)
  const expired=paired&&round.expiresAt<=Date.now()
  p.ended=expired
  const meal=deck.find(m=>!voteFor(round,m.row.id))
  const suggestion=deck.find(m=>m.row.id===round.suggestion)
  const lists={
    Discards:deck.filter(m=>voteFor(round,m.row.id)==='pass'),
    Likes:deck.filter(m=>voteFor(round,m.row.id)==='like')
  }
  if(paired)lists.Matches=deck.filter(m=>round.matches.includes(m.row.id))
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
  function choose(code){
    book.active=code;p.link=null;p.confirm=null;p.detail=null;p.review=null;p.moved=null
    save(false);fresh()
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
    if(paired)navigate({detail:m})
    else go('recipe',{item:m.row})
  }
  function vote(m,choice,undo=false){
    if(expired)return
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
    render({top:!p.review,refocus:p.review&&(undo?'change-'+id:'undo')})
  }
  const name=paired?status(round):restricted?p.all?'Solo · All meals':'Solo · Dinner selection':'Solo'
  const caption=expired?name:name+' · '+left+' left'
  const options=[[caption,null]]
  if(paired)options.push(['Solo',()=>choose(null)])
  if(restricted)options.push([p.all?'Use Dinner selection':'Use all meals',()=>{p.all=!p.all;close()}])
  if(!paired&&Object.keys(round.votes).length)options.push(['New solo round',()=>navigate({confirm:'reset'})])
  if(net.hasAccess)for(const room of book.rooms)if(room!==round)options.push([facts(status(room),new Date(room.created).toLocaleString()),()=>choose(room.code)])
  async function invite(){
    if(p.wait)return
    p.wait=true;p.error='';render()
    try{
      const payload=await shareMeals(book.meals,deck.map(m=>m.row))
      const votes=Object.fromEntries(deck.filter(m=>voteFor(round,m.row.id)).map(m=>[m.row.id,round.votes[m.row.id]]))
      const reply=await net.createRoom(payload,votes)
      ui.enterRoom({...reply,meals:payload})
      p.confirm=null;p.detail=null;p.review=null
      await copy(p,net.link(reply.code))
    }catch(e){p.error=e.message}
    finally{p.wait=false;render()}
  }
  function confirmation(){
    const reset=p.confirm==='reset'
    return box('panel stack',h(reset?'New solo round?':'Invite one person?'),
      reset?'Clear all solo likes and discards. Paired rounds stay as they are.':
        'Share '+fmt(deck.length,'meal')+', their sections, recipes and available photos for 30 days. Your partner sees only mutual likes.',
      p.error&&box('error',p.error),p.wait?label('Preparing…'):row(
        reset?action('Start again',()=>{round.votes={};choose(null)}):action('Copy link',invite),
        button('Cancel',leave)))
  }
  const canShare=net.hasAccess&&!expired&&deck.length>0&&(!paired||round.host&&!round.joined)
  const moved=!p.detail&&!p.confirm&&!expired&&p.moved?.list===p.review?p.moved:null
  const undo=moved&&voteFor(round,moved.meal.row.id)===moved.choice&&box('row undo',
    flex(small(moved.meal.row.text+' → '+(moved.choice==='like'?'Likes':'Discards'))),
    keyed(button('Undo',()=>vote(moved.meal,moved.previous,true)),'undo'))
  const controls=box('controls',header(p.detail?'Recipe':'Dinner Matcher',[],false,'Back',leave),
    !p.confirm&&box('row wrap',
      options.length===1?label(caption):selector(caption,options.map(([k],i)=>[k,i===0]),i=>options[i][1]?.()),
      flex(),!net.hasAccess&&button('Add invite',()=>ui.path.at(-2)?.name==='matcherAccess'?back():go('matcherAccess')),
      canShare&&!p.link&&button('Copy link',async()=>{
        if(!paired)return navigate({confirm:'invite'})
        await copy(p,net.link(round.code));render()
      })),
    !p.confirm&&box('chips',Object.entries(lists).map(([name,group])=>{
      const selected=p.review===name&&!p.detail
      return keyed(chip(name+' '+group.length,selected,()=>selected?close():review(name)),name)
    })),
    expired?small('This round has ended. Your choices are saved here.'):round.error?
      row(small('Saved here. '+round.error),button('Retry',()=>sync(round))):round.pending?.length?small('Sending choices…'):null,
    canShare&&copied(p),undo)
  const details=m=>facts(m.s.text||'Unfiled',ratingText(m.r))
  function content(){
    if(p.confirm)return confirmation()
    if(p.detail)return sharedRecipe(p.detail.s,p.detail.row)
    if(p.review){
      const group=lists[p.review],liked=p.review!=='Discards'
      return box('list',!group.length&&h('No '+p.review.toLowerCase()+' yet'),group.map(m=>{
        const change=keyed(button(liked?'Discard':'Like',()=>vote(m,liked?'pass':'like'),liked?'':'green'),'change-'+m.row.id)
        change.setAttribute('aria-description',m.row.text)
        return box('row tear',
          button([mealImage(m.row),flex(h(m.row.text),small(details(m)),p.review==='Likes'&&round.matches?.includes(m.row.id)&&label('You both liked this'))],()=>show(m),'flex row entry'),
          !expired&&change)
      }),box('bottom',button(!left||expired?'Back to round':'Back to swiping',close)))
    }
    const current=suggestion||meal
    if(!current||expired){
      const matches=lists.Matches?.length
      return box('center stack',h(expired?'Round ended':!deck.length?'No meals to swipe':matches?'You’ve found dinner':
        paired&&round.joined?'No matches yet':'You’ve seen every meal'),
        !deck.length?restricted&&!p.all?button('Use all meals',()=>{p.all=true;fresh()}):button('Back to Dinner',back):
        matches?action('See matches',()=>review('Matches')):
        button(lists.Likes.length?'Review likes':'Review discards',()=>review(lists.Likes.length?'Likes':'Discards')))
    }
    const {row:item,r}=current
    const image=mealImage(item,'hero')
    const card=box('match-card'+(suggestion?' stars':'')+(!image&&!r.ingredients&&!r.steps?' middle':''),
      suggestion&&el('h2','large-name','You both liked'),
      image&&button(image,()=>show(current),'open-photo','Open '+item.text),
      plate(item,details(current),0,()=>show(current),'',false),
      !suggestion&&recipeText(r))
    if(image)image.onerror=()=>{
      image.parentElement?.remove()
      if(!r.ingredients&&!r.steps)card.classList.add('middle')
    }
    if(suggestion)card.setAttribute('aria-live','polite')
    if(!suggestion)swipe(card,right=>vote(current,right?'like':'pass'))
    return box('deck',card,box('bottom row wrap',suggestion?
      [button(left?'Keep swiping':'Done',keep),action(r.ingredients||r.steps?'Open recipe':'Meal details',()=>show(current))]:
      [keyed(button('← Discard',()=>vote(current,'pass'),'pass flex'),'pass'),keyed(button('Like →',()=>vote(current,'like'),'like flex'),'like')]))
  }
  return [controls,box('matcher-main',content())]
}
ui.pages.matcher=matcher
