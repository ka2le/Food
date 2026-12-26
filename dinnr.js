import {tr,mealName,recipeField} from './language.js'
import {box,button,mealImage,plate} from './ui.js'
import {recipeText} from './recipe.js'

export function dinnrPlate(meal,details,open){
  const {row}=meal
  let seed=0
  for(let i=0;i<row.id.length;i++)seed=(31*seed+row.id.charCodeAt(i))&0x7fffffff
  const face=plate(row,details,seed%3,open,'',false)
  face.style.setProperty('--tilt',seed%3===1?'1.8deg':'-1.6deg')
  const caption=box('plate-caption',face.querySelector('.dish'),face.querySelector('small'))
  const image=mealImage(row,'hero')
  if(image)face.append(image)
  face.append(caption)
  face.setAttribute('aria-label',tr('Open ')+mealName(row))
  face.setAttribute('aria-description',details)
  return box('dinnr-plate',face)
}

function arrow(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 33 18')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d','M2 6.5 Q15 15.5 31 7 M23 2.5 L31 7 26 15')
  svg.append(path)
  return svg
}

export function dinnrDeck(meal,next,details,open,vote,lock){
  const paper=dinnrPlate(meal,details(meal),open)
  const face=paper.firstChild
  face.dataset.focusKey='dinnr-card'
  face.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight')
  const mark=box('vote-mark')
  const backing=box('plate vote-paper',face.querySelector('svg').cloneNode(true),mark)
  backing.style.setProperty('--tilt',face.style.getPropertyValue('--tilt'))
  backing.setAttribute('aria-hidden','true')
  backing.hidden=true
  paper.prepend(backing)
  const reading=recipeText({...meal.r,ingredients:recipeField(meal.row,'ingredients'),steps:recipeField(meal.row,'steps')})
  const preview=next&&dinnrPlate(next,details(next),()=>{})
  if(preview){
    preview.classList.add('incoming')
    preview.inert=true
    preview.setAttribute('aria-hidden','true')
  }
  const stage=box('dinnr-stage',preview,paper)
  const card=box('match-card swipe'+(!reading?' middle':''),stage,reading)
  const pass=button([arrow(),tr('Pass')],()=>settle(-1),'pass flex')
  const like=button([tr('Like'),arrow()],()=>settle(1),'like flex')
  for(const b of [pass,like])b.setAttribute('aria-description',mealName(meal.row))
  const deck=box('deck',card,box('bottom row votes',pass,like))

  let start,leaving=false,distance=0,frame
  const threshold=()=>card.clientWidth*.28
  function move(x,advance=0){
    distance=x
    const width=face.offsetWidth||1,height=face.offsetHeight,limit=threshold(),amount=Math.abs(x)
    const right=x>0
    face.style.translate=x+'px'
    face.style.rotate='calc(var(--tilt) + '+(5*Math.atan(4.5*x/width))+'deg)'
    backing.hidden=!x
    backing.classList.toggle('positive',right)
    const span=Math.min(width,Math.max(width*.3,amount))
    const inset=span/2+(width-span)*.025
    mark.style.left=(right?inset:width-inset)+'px'
    mark.style.width=Math.min(span*.66,width*.46,height*.56)+'px'
    pass.classList.toggle('ready',x<=-limit)
    like.classList.toggle('ready',x>=limit)
    if(preview){
      mark.style.opacity=Math.max(0,1-advance*5)
      backing.style.opacity=Math.max(0,1-advance*1.7)
      preview.style.opacity=Math.max(0,(advance-.2)*2.5)
      preview.style.scale=.94+.06*advance
    }
    if(reading){
      reading.style.translate=x+'px'
      reading.style.opacity=window.scrollY?1-advance:Math.max(0,1-amount/(width*.25))
    }
  }

  // Commit only after the outgoing plate clears. A poll cannot replace it mid-exit.
  function settle(direction){
    if(leaving)return
    start=null
    cancelAnimationFrame(frame)
    if(direction){
      leaving=true
      lock()
      pass.disabled=like.disabled=true
      card.inert=true
    }
    const from=distance,to=direction*card.clientWidth*1.24
    const tap=direction&&Math.abs(from)<threshold()
    const duration=tap?285:205
    const begin=performance.now()
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    function step(now){
      if(!deck.isConnected)return
      const t=reduced?1:Math.min(1,Math.max(0,(now-begin)/duration))
      const progress=tap?t*t*(3-2*t):1-(1-t)**3
      const advance=tap?Math.max(0,(progress-.38)/.62):progress
      move(from+(to-from)*progress,direction?advance:0)
      if(t<1)frame=requestAnimationFrame(step)
      else if(direction)vote(direction>0?'like':'pass')
    }
    frame=requestAnimationFrame(step)
  }

  face.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return
    e.preventDefault()
    if(!e.repeat)settle(e.key==='ArrowRight'?1:-1)
  }
  card.onpointerdown=e=>{
    if(leaving||e.button||!e.isPrimary)return
    start={id:e.pointerId,x:e.clientX,y:e.clientY,width:card.clientWidth}
  }
  card.onpointermove=e=>{
    if(start?.id!==e.pointerId)return
    const x=e.clientX-start.x,y=e.clientY-start.y
    if(!start.dragging){
      if(Math.max(Math.abs(x),Math.abs(y))<6)return
      if(Math.abs(y)>=Math.abs(x)){start=null;return}
      start.dragging=true
      cancelAnimationFrame(frame)
      card.setPointerCapture(e.pointerId)
    }
    move(Math.min(start.width,Math.max(-start.width,x)))
  }
  card.onpointerup=e=>{
    if(start?.id!==e.pointerId)return
    if(!start.dragging){start=null;return}
    const x=e.clientX-start.x
    settle(start.width===card.clientWidth&&Math.abs(x)>=threshold()?Math.sign(x):0)
  }
  card.onpointercancel=card.onlostpointercapture=e=>{
    if(start?.id===e.pointerId)settle(0)
  }
  return deck
}
