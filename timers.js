import {tr} from './language.js'
import {el,box,row,flex,small,button,field,notice,sectionTitle,focus} from './ui.js'

const amount=String.raw`\d{1,7}(?:[.,]\d{1,3}|\s*½)?|½`
const phrase=new RegExp(String.raw`(?<![\p{L}\d.,:/\-–])(${amount}|en halv|half an?|half|halv|ett par|a couple of|one|en|an?)(?:\s*(?:[-–—]|to|till)\s*(${amount}))?\s*(hours?|hrs?|h|timm(?:e|ar|arna)|tim|minuter(?:na)?|minut(?:en)?|minutes?|mins?|sekunder(?:na)?|sekund(?:en)?|sek|seconds?|secs?|s)\b`,'giu')
function quantity(text){
  if(/half|halv/.test(text))return .5
  if(/par|couple/.test(text))return 2
  if(/^[a-z]/.test(text))return 1
  return text.endsWith('½')?Number(text.slice(0,-1))+.5:Number(text.replace(',','.'))
}
export function durations(line){
  let end=0,previous=0
  const result=[]
  for(const match of line.toLowerCase().matchAll(phrase)){
    const [,low,high,unit]=match
    const scale=/^[ht]/.test(unit)?3600:unit.startsWith('m')?60:1
    if(scale===1&&low==='a')continue
    const seconds=[...new Set([low,high].filter(Boolean).map(n=>quantity(n)*scale))]
    if(seconds.some(n=>!Number.isInteger(n)||n<1||n>3599999))continue
    if(previous>scale&&seconds.length===1&&result.at(-1)?.length===1&&/^(and|och)?$/i.test(line.slice(end,match.index).trim())){
      seconds[0]+=result.pop()[0]
      if(seconds[0]>3599999){previous=0;continue}
    }
    result.push(seconds)
    previous=scale
    end=match.index+match[0].length
  }
  return result
}
const storeKey='ata.recipeTimers.v1'
let timers={}
try{timers=JSON.parse(sessionStorage.getItem(storeKey)||'{}')||{}}catch{}
function save(){
  try{sessionStorage.setItem(storeKey,JSON.stringify(timers))}catch{}
  tick()
}
let audio,interval
function unlock(){
  try{audio??=new AudioContext();audio.resume().catch(()=>{})}catch{}
}
function chime(){
  if(audio?.state!=='running')return
  for(const [offset,hz] of [[0,660],[.26,880],[.52,660]]){
    const tone=audio.createOscillator(),gain=audio.createGain(),at=audio.currentTime+offset
    tone.frequency.value=hz
    tone.connect(gain).connect(audio.destination)
    gain.gain.setValueAtTime(.12,at)
    gain.gain.exponentialRampToValueAtTime(.001,at+.32)
    tone.start(at);tone.stop(at+.32)
  }
}
function clock(seconds){
  return [Math.floor(seconds/3600)||null,Math.floor(seconds/60)%60,seconds%60].filter(n=>n!=null).map((n,i)=>i?String(n).padStart(2,'0'):n).join(':')
}
const left=t=>t.until?Math.max(0,Math.ceil((t.until-Date.now())/1000)):t.remaining
function tick(){
  let active=false,finished=false
  for(const t of Object.values(timers)){
    if(t.until&&left(t)===0){t.until=0;t.remaining=0;finished=true}
    if(t.until)active=true
  }
  if(finished){chime();notice(tr('Finished'));try{sessionStorage.setItem(storeKey,JSON.stringify(timers))}catch{}}
  for(const node of document.querySelectorAll('[data-recipe-timer]')){
    const t=timers[node.dataset.recipeTimer]
    if(!t)continue
    const value=left(t)
    const text=value?tr(t.until?'Pause':'Resume')+' '+clock(value):tr('Finished')+' · '+tr('Restart')+' '+clock(t.duration)
    if(node.textContent!==text)node.textContent=text
  }
  if(active&&!interval)interval=setInterval(tick,400)
  if(!active&&interval){clearInterval(interval);interval=null}
}
window.addEventListener('pageshow',tick)
document.addEventListener('visibilitychange',tick)
export function method(p,input,source){
  const root=box('recipe-method stack')
  const prefix=JSON.stringify(p.item.id)+':',manual=prefix+'custom'
  const draft=p.timerDraft??={minutes:'',seconds:''}
  function draw(target){
    const used=new Set()
    function controls(key,times){
      used.add(key)
      const t=timers[key]
      const start=seconds=>{
        unlock()
        timers[key]={duration:seconds,until:Date.now()+seconds*1000}
        if(key===manual){p.custom=false;draft.minutes=draft.seconds=''}
        save();draw(key)
      }
      if(!t)return box('row wrap',times.map(n=>button(tr('Start')+' '+clock(n),()=>start(n),'step-start')))
      const toggle=button('',()=>{
        unlock()
        const value=left(t)
        if(!value)return start(t.duration)
        if(t.until){t.remaining=value;t.until=0}
        else t.until=Date.now()+value*1000
        save()
      },'step-start')
      toggle.dataset.recipeTimer=key
      return box('row wrap',toggle,button(tr('Cancel'),()=>{delete timers[key];save();draw('toggle')}))
    }
    const add=button(p.custom?tr('Cancel'):tr('+ Timer'),()=>{p.custom=!p.custom;draw(p.custom?'minutes':'toggle')})
    const parts=[row(flex(sectionTitle('recipe_book',tr('Method'))),!timers[manual]&&add)]
    let minutes,first
    if(timers[manual])parts.push(controls(manual))
    else if(p.custom){
      const seconds=field(tr('Seconds'),draft.seconds,v=>{draft.seconds=v;validate()},{numeric:true})
      minutes=field(tr('Minutes'),draft.minutes,v=>{draft.minutes=v;validate()},{numeric:true})
      const start=box('timer-action')
      function validate(){
        const m=+draft.minutes,s=+draft.seconds
        start.replaceChildren(m<=59999&&s<60&&m+s>0?controls(manual,[m*60+s]):small(tr('Use 0–59999 minutes and 0–59 seconds, at least one second.')))
      }
      validate()
      parts.push(row(flex(minutes),flex(seconds)),start)
    }
    const lines=input.value.split('\n'),canonical=source().split('\n'),seen=new Map()
    const parsed=canonical.map(line=>durations(line))
    if(p.editingMethod||!parsed.some(a=>a.length)){
      parts.push(input)
    }else{
      let offset=0
      lines.forEach((text,i)=>{
        const start=offset,line=(canonical[i]??text).trim(),count=seen.get(line)||0
        offset+=text.length+1;seen.set(line,count+1)
        const edit=button(text||' ',event=>{
          const point=document.caretPositionFromPoint?.(event.clientX,event.clientY)
          const cursor=start+(point?.offsetNode===edit.firstChild?point.offset:0)
          p.editingMethod=true;draw()
          input.focus({preventScroll:true});input.setSelectionRange(cursor,cursor)
          input.style.height='auto';input.style.height=input.scrollHeight+'px'
        },'method-line',tr('Edit method')+' · '+text)
        first??=edit
        parts.push(edit)
        parsed[i]?.forEach((times,j)=>parts.push(controls(prefix+JSON.stringify([line,count,j]),times)))
      })
    }
    const ids=Object.keys(timers).filter(k=>k.startsWith(prefix))
    for(const key of ids)if(!used.has(key))parts.push(controls(key))
    if(ids.length)parts.push(small(tr('Keep this tab open for timer alerts.')))
    root.replaceChildren(...parts)
    tick()
    if(target==='minutes')focus(minutes)
    else if(target==='toggle')focus(add.isConnected?add:first||input)
    else if(target)focus([...root.querySelectorAll('[data-recipe-timer]')].find(n=>n.dataset.recipeTimer===target))
  }
  // Keep the intended timer control mounted through Tab and pointer-up.
  root.addEventListener('focusout',()=>requestAnimationFrame(()=>{
    if(input.isConnected&&!root.contains(document.activeElement)){
      p.editingMethod=false
      draw()
    }
  }))
  draw()
  return root
}
