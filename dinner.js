import {tr,englishOption,sectionName,searchTerms,foodLabel,originalLine} from './language.js'
import {normalize as norm, family, ideas, items,sectionFor,includedInDinner} from './library.js'
import {proteins,bases,categories,families} from './vocabulary.js'
import cuisines from './data/cuisines.json' with {type:'json'}
import plan from './data/dinner-sections.json' with {type:'json'}
import {variation} from './variations.js'

export const cuisineRegions=Object.keys(cuisines.groups)
const cuisineInfo=new Map()
for(const [region,entries] of Object.entries(cuisines.groups)){
  for(const [flag,name,...aliases] of entries){
    for(const alias of [name,...aliases])cuisineInfo.set(norm(alias),{region,name,flag})
  }
}
export const cuisineRegion=id=>cuisineInfo.get(id)?.region||'Fusion & other'
export const cuisineFlag=id=>cuisineInfo.get(id)?.flag||''
const cuisineName=name=>cuisineInfo.get(norm(name))?.name==='Scandinavian'?'Scandinavian':name
// Explicit blanks are edits. Only supply defaults for the corresponding original
// dish, without modifying notebook data, shared snapshots or Clear ownership.
export function cuisineOf(row){
  if(row.recipe?.cuisine!=null)return row.recipe.cuisine
  const pair=cuisines.defaults[row.id]
  return row.recipe&&pair&&(pair[0]===row.text||plan.titles[row.id]===row.text)?pair[1]:''
}
export function healthRange(choices){
  const choice=choices.find(c=>c.name==='Health')
  if(!choice)return [1,5]
  const [low,high=low]=choice.id.split('-').map(Number)
  return [low,high]
}
export function withHealth(choices,low,high){
  const next=choices.filter(c=>c.name!=='Health')
  if(low!==1||high!==5)next.push({name:'Health',id:low+'-'+high,label:low===high?low+'/5':low+'–'+high})
  return next
}
// Old notebooks may have separate, even non-contiguous health scores.
// Retain the selected span and remove retired constraints before the first draw.
export function visibleFilters(saved=[]){
  let choices=[]
  const scores=[]
  for(let c of saved){
    if(['At home','Tags'].includes(c.name))continue
    if(c.name==='Health'){
      if(c.id)scores.push(...healthRange([c]))
      continue
    }
    if(c.name==='Cuisine'&&cuisineName(c.id)==='Scandinavian')c={name:c.name,id:'scandinavian',label:'Scandinavian'}
    if(!choices.some(v=>v.name===c.name&&v.id===c.id))choices.push(c)
  }
  return scores.length?withHealth(choices,Math.min(...scores),Math.max(...scores)):choices
}
export const filterSummary=choices=>distinct(choices.map(c=>c.name)).map(name=>{
  const picks=choices.filter(c=>c.name===name)
  const labels=name==='Cuisine'?distinct(picks.map(c=>cuisineRegion(c.id))).map(region=>{
    const members=picks.filter(c=>cuisineRegion(c.id)===region)
    return members.length===1?foodLabel(members[0].label):tr(region)+' · '+members.length+tr(' cuisines')
  }):picks.map(c=>foodLabel(c.label))
  return (name==='Cuisine'&&picks.length>1?'':tr(name)+' · ')+labels.join(', ')
}).join('  /  ')

export const efforts=['Any effort','Easy','Medium','Involved']
export const ratings=['Unrated','Rarely','Okay','Like','Favourite']
export const health=['Very processed, few nutrients','Less balanced','Fine','Mostly whole foods and vegetables','Plenty of vegetables and protein']
export const score=r=>r.favourite?4:Math.min(3,r.rating||0)
export const rate=(row,value)=>Object.assign(row.recipe??={},{rating:value,favourite:value===4})
export const minimum=r=>Math.max(Number(r.minutes)>20?2:0,[0,1,1,2,3,3][r.complexity||0])
export const difficulty=r=>{
  const n=Math.max(minimum(r),r.effort||0)
  return n===1&&!(Number(r.minutes)>0)?0:n
}
export const duration=n=>n>0?[n>=60&&Math.floor(n/60)+' h',n%60>0&&n%60+' min'].filter(Boolean).join(' '):''
export const lines=value=>(value||'').split(/\r\n?|\n/).map(x=>x.trim()).filter(Boolean)
export const distinct=a=>[...new Set(a)]
export const shuffle=values=>{
  const a=[...values]
  for(let i=a.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    ;[a[i],a[j]]=[a[j],a[i]]
  }
  return a
}
const amount=/^(?:[-•*]\s*)?[\d¼½¾⅓⅔⅛⅜⅝⅞][\d.,/¼½¾⅓⅔⅛⅜⅝⅞–-]*(?:\s+\d+\/\d+)?\s*(?:(?:kg|g|mg|oz|lbs?|ml|cl|dl|l|tsp|tbsp|cups?|tablespoons?|teaspoons?|cans?|packs?|bunch(?:es)?|cloves?|st|msk|tsk|krm|klyfta|klyftor|skiva|skivor|blad|ark|kruka|krukor|tärning|tärningar)\.?\s+)?(?:of\s+)?(?:(?:liten|litet|små|stor|stort|stora)\s+)?/i
const aliases=new Map(Object.entries({baguetter:'Baguette',morot:'Morötter','gula lökar':'Gul lök',paprikor:'Paprika',auberginer:'Aubergine',schalottenlökar:'Schalottenlök'}))
const productName=text=>{
  const name=text.trim().replace(amount,'')||text.trim()
  return aliases.get(norm(name))||name
}
const product=text=>norm(productName(originalLine(text)))
const words=text=>norm(text).split(/[^\p{L}\p{N}]+/u)
const contains=(text,term)=>(' '+words(product(text)).join(' ')+' ').includes(' '+words(product(term)).join(' ')+' ')
const terms=categories.map((extra,i)=>new Set((Object.values([bases,proteins,{}][i]).join(' ')+' '+extra).split(' ')))
export const groups=['Carbs','Protein','Vegetables','Other']
export function ingredientGroup(name){
  const parts=words(name)
  if(name==='beyond burger')return 'Protein'
  if(['pak choi','bok choy','green beans','bell pepper'].includes(name))return 'Vegetables'
  if(['oil','sauce','powder','broth','stock','vinegar','paste'].includes(parts.at(-1)))return 'Other'
  return groups[terms.findIndex(set=>parts.some(w=>set.has(w)))]||'Other'
}

const times=['Quick · ≤20 min','Weeknight · 21–45 min','Longer · 46 min to under 3 h','All day / plan ahead · 3 h+','Time unknown']
const band=n=>n>0?n<=20?0:n<=45?1:n<180?2:3:4
const codes=['1','2','3','4','5']
export function index(list,omitted=[]){
  const named={
    Sections:new Map(),Cuisine:new Map(),Ingredients:new Map(),Tags:new Map(),
    Complexity:new Map([...codes.map(k=>[k,'Complexity '+k+'/5']),['','Complexity unknown']]),
    Health:new Map([...codes.toReversed().map(k=>[k,k+'/5 · '+health[k-1]]),['','Health not rated']]),
    Time:new Map(times.map((v,i)=>[String(i),v])), Rating:new Map(ratings.map((v,i)=>[String(i),v])),
    Effort:new Map([['1','Easy · ≤20 min'],['2','Medium'],['3','Involved'],['0','Effort unknown']]),
    Protein:new Map(Object.keys(proteins).map(k=>[k,k])),
    Carb:new Map(Object.keys(bases).map(k=>[k,({'Potatoes':'Potato','Bread & wraps':'Bread'})[k]||k]))
  }
  function names(group,values){
    const labels=values.map(v=>v.trim()).filter(Boolean)
    if(!labels.length)named[group].set('','No '+group.toLowerCase()+' yet')
    for(const text of labels)if(!named[group].has(norm(text)))named[group].set(norm(text),text)
    return labels.length?distinct(labels.map(norm)):['']
  }
  const meals=[]
  for(const s of list.sections){
    if(omitted.includes(s.id))continue
    named.Sections.set(s.id,s.text||'Untitled section')
    for(const row of s.items){
      if(!row.text.trim()||row.meta?.disabled)continue
      const r=row.recipe||{}
      const products=lines(r.ingredients).map(productName)
      const cuisine=cuisineOf(row),grouped=cuisineName(cuisine)
      const terms=new Set(words(norm([row.text,r.ingredients,r.tags].join(' ')).replaceAll('vegetariska fiskpinnar','')))
      const values={
        Sections:[s.id],Cuisine:names('Cuisine',[grouped]),Ingredients:names('Ingredients',products),
        Protein:labels(proteins,terms),Carb:labels(bases,terms),
        Tags:names('Tags',(r.tags||'').split(/[,\n]/)),Complexity:[String(r.complexity||'')],
        Health:[String(r.health||'')],Time:[String(band(+r.minutes))],Rating:[String(score(r))],Effort:[String(difficulty(r))]
      }
      const alternatives=variation(row)?.group.options.map(o=>o.label+' '+englishOption(o.label)).join(' ')
      meals.push({row,s,r,values,search:norm([row.text,searchTerms(row),s.text,sectionName(s),r.ingredients,r.tags,cuisine,grouped,alternatives,...products].join(' '))})
    }
  }
  for(const name of ['Ingredients','Cuisine','Tags'])named[name]=new Map([...named[name]].sort(([a],[b])=>a&&b?a.localeCompare(b,'sv'):a?-1:1))
  const options={...named, Time:new Map([10,15,20,30,45,60,120,0].map(n=>[String(n||''),n?'≤'+duration(n):'Time unknown'])),
    Avoid:new Map([...named.Ingredients].filter(([id])=>id))}
  options['At home']=options.Avoid
  return {named,meals,options}
}
export function toggle(choices,choice){
  const {name,id}=choice
  if(choices.some(c=>c.name===name&&c.id===id))return choices.filter(c=>c.name!==name||c.id!==id)
  return [...choices.filter(c=>{
    if(name==='Time')return c.name!==name
    if(id!==c.id)return true
    if(name==='Avoid')return !['At home','Ingredients'].includes(c.name)
    return !['At home','Ingredients'].includes(name)||c.name!=='Avoid'
  }),choice]
}
export function matches(meals,choices,query=''){
  const parts=norm(query).split(' ')
  const facets=distinct(choices.map(c=>c.name)).map(name=>[name,choices.filter(c=>c.name===name).map(c=>c.id)])
  return meals.filter(m=>parts.every(word=>m.search.includes(word))&&facets.every(([name,ids])=>{
    if(name==='At home')return true
    if(name==='Avoid')return ids.every(id=>!m.values.Ingredients.includes(id))
    if(name==='Ingredients')return ids.every(id=>m.values.Ingredients.includes(id))
    if(name==='Health')return ids.some(id=>{
      if(!id.includes('-'))return m.values.Health.includes(id)
      const [low,high]=id.split('-').map(Number)
      return m.r.health>=low&&m.r.health<=high
    })
    if(name==='Time')return ids.some(id=>id?+m.r.minutes>0&&+m.r.minutes<=+id:!(+m.r.minutes>0))
    return ids.some(id=>m.values[name].includes(id))
  }))
}
export const dinnerSections=book=>book.meals.sections.filter(s=>includedInDinner(book,s))
export const dinnerIndex=(book,all=false)=>index({sections:dinnerSections(book)},all?[]:book.omitted)
export const eligible=book=>matches(dinnerIndex(book).meals,book.filters)
const intersects=(a,b)=>a.some(x=>b.includes(x))
const safe=(array,test)=>array.some(test)?array.filter(test):array
const recent=row=>row.checked&&Date.now()-row.checkedAt<7*86400000
const bonus=r=>[0,-6,0,3,6][score(r)]
const labels=(map,tokens)=>Object.keys(map).filter(k=>map[k].split(' ').some(t=>tokens.has(t)))
const filterProducts=(m,values)=>m.values.Ingredients.filter(v=>v&&values.has(v))
const home=book=>new Set(book.filters.filter(c=>c.name==='At home').map(c=>c.id))
export function record(book,rows,pool=[]){
  if(!rows.length)return
  const history=book.meals.history,ids=rows.map(row=>row.id)
  const repeated=pool.filter(m=>ids.includes(m.row.id)&&history.round.includes(m.row.id)).map(m=>m.s.id)
  const restarted=new Set(pool.filter(m=>repeated.includes(m.s.id)).map(m=>m.row.id))
  history.round=distinct([...history.round.filter(id=>!restarted.has(id)),...ids])
  const stamp=1+Math.max(0,...Object.values(history.shown))
  for(const id of ids)history.shown[id]=stamp
  book.draws=[{ids,time:Date.now()},...book.draws.slice(0,59)]
}
function dishTypes(row){
  const name=norm(row.text)
  const parts=words([name,row.recipe?.ingredients,row.recipe?.tags].join(' ')).filter(w=>!['currypasta','tomatpasta','chilipasta','misopasta','buljongpasta'].includes(w))
  return ['dish/'+name,'dish/'+name.split(/ (?:med|på|with|och|and|de) |[,(:]/)[0],
    ...families.filter(([,re])=>parts.some(w=>re.test(w))).map(([k])=>k),
    ...['arepas','stroganoff','schnitzel','baozi','gyros','fiskpinnar','bánh mì'].filter(t=>name.includes(t))]
}
function planDraw(pool){
  const related=pool.filter(m=>family(m.s))
  const sections=shuffle(distinct(pool.map(m=>m.s))).filter(s=>!family(s))
    .map(s=>pool.filter(m=>m.s===s)).sort((a,b)=>Math.max(...a.map(m=>m.seen))-Math.max(...b.map(m=>m.seen)))
  if(related.length)return [related,related,...sections]
  return sections
}
function compatible(candidate,others){
  return others.every(other=>!intersects(candidate.types,other.types))
}
export function choose(book,pool,current=[],replace=null,fallback=[]){
  const {shown,round}=book.meals.history
  const latest=Math.max(0,...Object.values(shown))
  const last=items(book.meals).filter(r=>shown[r.id]===latest||current.includes(r)).flatMap(dishTypes)
  const bought=new Set(book.shopping.filter(recent).map(r=>product(r.text)))
  const listed=new Set(book.shopping.filter(r=>!r.checked).map(r=>product(r.text)))
  const pantry=home(book)
  const sides=row=>labels(bases,new Set(words(row.text+' '+(row.recipe?.ingredients||''))))
  const matching=new Set(pool.map(m=>m.row.id))
  const source=[...pool,...fallback.filter(m=>!matching.has(m.row.id))]
  const candidates=shuffle(source).map(m=>{
    const seen=Object.hasOwn(shown,m.row.id)?shown[m.row.id]:0
    return {...m,matching:matching.has(m.row.id),seen,priority:!seen?0:!round.includes(m.row.id)?1:seen!==latest?2:3,
      types:dishTypes(m.row),sides:sides(m.row),
      bought:filterProducts(m,bought),listed:filterProducts(m,listed),home:filterProducts(m,pantry).length}
  })
  // A pin or manual addition might be outside the automatic draw pool.
  const picked=current.filter(row=>row!==replace).map(row=>({
    s:sectionFor(book.meals,row.id),types:dishTypes(row),sides:sides(row)
  }))
  const limit=replace?1:3-picked.length
  let available=candidates.filter(m=>!current.some(r=>norm(r.text)===norm(m.row.text)))
  const plan=planDraw(available),result=[]
  let hit=true,shop=true
  while(available.length&&result.length<limit){
    // Filters outrank variety, section mixing and history. Related dishes are
    // still valid choices when there are not enough unrelated matches.
    let options=safe(available,m=>m.matching)
    options=safe(options,m=>compatible(m,picked))
    if(replace){
      if(!picked.some(m=>family(m.s)))options=safe(options,m=>family(m.s))
      if(picked.length&&distinct(picked.map(m=>m.s)).length===1)options=safe(options,m=>m.s!==picked[0].s)
    }else{
      const group=plan[result.length]
      if(group)options=safe(options,m=>group.includes(m))
      const nextGroups=plan.slice(result.length+1,limit)
      if(nextGroups.length)options=safe(options,m=>{
        const next=nextGroups[0].filter(n=>compatible(n,[m,...picked]))
        if(nextGroups.length===1)return !!next.length
        return next.some(n=>nextGroups[1].some(p=>compatible(p,[m,n,...picked])))
      })
    }
    const priority=Math.min(...options.map(m=>m.priority))
    options=safe(options.filter(m=>m.priority===priority),m=>!intersects(m.types,last))
    options=safe(options,m=>picked.every(p=>!intersects(m.sides,p.sides)))
    const fav=hit&&options.some(m=>m.r.favourite)
    const shopping=!fav&&shop&&options.some(m=>m.listed.length||m.bought.length)
    if(fav){options=options.filter(m=>m.r.favourite);hit=false}
    else if(shopping){
      options=safe(options.filter(m=>m.bought.length||m.listed.length),m=>m.bought.length);shop=false
    } else {
      const oldest=Math.min(...options.map(m=>m.seen))
      options=options.filter(m=>m.seen===oldest)
    }
    const weight=m=>8+bonus(m.r)+32*m.home+12*m.bought.length+6*m.listed.length
    let ticket=Math.random()*options.reduce((sum,m)=>sum+weight(m),0)
    const m=options.find(m=>(ticket-=weight(m))<0)||options[0]
    const reason=fav?'Usually a hit':shopping?(m.bought.length?'Checked this week · '+m.bought[0]:'On your list · '+m.listed[0]):m.home?'Have at home match':'Wildcard'
    picked.push(m); result.push({row:m.row,reason,...(!m.matching&&{fallback:true})})
    available=available.filter(n=>norm(n.row.text)!==norm(m.row.text))
  }
  record(book,result.map(m=>m.row),source)
  return result
}

export function activePicks(book,picks){
  const active=new Map(dinnerSections(book).flatMap(s=>s.items).filter(row=>!row.meta?.disabled&&row.text.trim()).map(row=>[row.id,row]))
  const seen=new Set(),result=[]
  for(const pick of picks||[]){
    const row=active.get(pick.row.id)
    if(!row||seen.has(norm(row.text)))continue
    seen.add(norm(row.text))
    result.push({...pick,row})
  }
  return result
}

export function drawDinner(book,picks,fillOnly=false){
  const kept=activePicks(book,picks).filter(p=>fillOnly||p.pinned)
  return kept.length>=3?kept:kept.concat(choose(book,eligible(book),kept.map(p=>p.row),null,suggestionFallback(book)))
}

// Only Suggestions relaxes positive filters. Explicit ingredient exclusions,
// selected sections and archived status continue to limit automatic choices.
const suggestionFallback=book=>matches(dinnerIndex(book).meals,book.filters.filter(c=>c.name==='Avoid'))

export function discardSuggestion(book,picks,item){
  if(!picks.some(p=>p.row===item))return null
  if(picks.length>3)return picks.filter(p=>p.row!==item)
  const next=choose(book,eligible(book),picks.map(p=>p.row),item,suggestionFallback(book))[0]
  return next?picks.map(p=>p.row===item?next:p):null
}

export function review(book,recipe){
  const open=book.shopping.filter(row=>!row.checked)
  const seen=new Set()
  return lines(recipe.ingredients).map(text=>{
    const id=product(text)
    const groups=book.pantry.sections.filter(s=>s.items.some(row=>product(row.text)===id))
    const exists=open.some(r=>norm(originalLine(r.text))===norm(originalLine(text)))
    const similar=open.filter(r=>product(r.text)===id||contains(r.text,id)||contains(text,r.text))
    const repeat=seen.has(id)
    seen.add(id)
    const hint=exists?'Already on the list':similar.length?'Also listed · '+similar.map(r=>r.text).join(', '):repeat?'Repeated ingredient':
      groups.length>1?'Several pantry sections':groups[0]?.text
    return {text,hint,exists,selected:!exists&&!repeat&&!similar.length&&groups.length<=1&&groups[0]?.role!=='usually'}
  })
}

export const questions={
  Health:'Go for something healthy?', Protein:'Any protein in mind?', Base:'What should it go with?',
  Cuisine:'Which cuisines sound good?', Tags:'What are you craving?', Effort:'How involved can it be?',
  Time:'How much time sounds right?', Person:'Whose meals sound good?', Ingredients:'What should I cook with?'
}
const guideTimes=['Up to 20 min','21–60 min','Over an hour']
function guided(m){
  const time=+m.r.minutes
  const answers={Protein:m.values.Protein,Base:m.values.Carb,Cuisine:[cuisineOf(m.row)],Tags:(m.r.tags||'').split(/[,\n]/).map(t=>t.trim()),
    Effort:difficulty(m.r)?[efforts[difficulty(m.r)]]:[],Time:time>0?[guideTimes[time<=20?0:time<=60?1:2]]:[],
    Person:[m.s.text],Ingredients:lines(m.r.ingredients).map(productName)}
  return {...m,answers}
}
const fits=(m,{topic,selected})=>topic==='Health'?true:selected.some(value=>m.answers[topic].some(x=>norm(x)===norm(value))||
  (['Ingredients','Base'].includes(topic)&&[m.row.text,searchTerms(m.row),...m.answers.Ingredients].some(v=>contains(v,value))))
export function guide(book,skipped,occasion,answers=[]){
  const familyOnly=dinnerSections(book).some(s=>family(s)&&!book.omitted.includes(s.id))
  const all=eligible(book).filter(m=>!skipped.has(m.row.id)&&!skipped.has(norm(m.row.text)))
  const regular=all.filter(m=>!familyOnly||family(m.s))
  const healthy=regular.filter(m=>m.r.health>=4)
  const pool=(occasion==='Exploration'?all:occasion==='Healthy'||answers.some(a=>a.topic==='Health'&&a.selected[0]?.startsWith('Yes'))?healthy:regular).map(guided)
  function prompt(){
    if(!answers.length&&occasion==='Weeknight')return {topic:'Health',options:['Yes · Health 4–5','No preference']}
    const previous=answers[0],choices=previous?safe(pool,m=>fits(m,previous)):pool
    const skip=['Ingredients','Health',previous?.topic]
    for(const key of ['Time','Effort'])if(occasion==='Weeknight'||book.filters.some(c=>c.name===key))skip.push(key)
    const preferred=occasion==='Weeknight'?['Protein','Base']:occasion==='Weekend treat'?['Cuisine','Effort','Protein']:[]
    for(const topic of distinct([...shuffle(preferred),...shuffle(Object.keys(questions))])){
      if(skip.includes(topic))continue
      const values=distinct(choices.flatMap(m=>m.answers[topic]).filter(Boolean))
      if(values.length>=2)return {topic,options:topic==='Time'?guideTimes.filter(t=>values.includes(t)):topic==='Effort'?efforts.filter(t=>values.includes(t)):shuffle(values).slice(0,5)}
    }
    return previous?.topic==='Ingredients'?{topic:'Base',options:[]}:
      {topic:'Ingredients',options:shuffle(distinct(choices.flatMap(m=>m.answers.Ingredients))).slice(0,5)}
  }
  function decide(finalAnswers=answers){
    const pantry=home(book),shown=book.meals.history.shown,latest=Math.max(0,...Object.values(shown))
    const supply=new Set([...pantry,...book.shopping.filter(recent).map(row=>product(row.text)),...book.pantry.sections.filter(s=>s.role==='usually').flatMap(s=>s.items.map(r=>product(r.text)))])
    const ranked=pool.map(m=>{
      const age=shown[m.row.id]?Math.min(6,latest-shown[m.row.id]):7
      const count=filterProducts(m,supply).length, stocked=Math.floor(10*count/m.values.Ingredients.length)
      const speed=[7,3,-6,-6,0][band(+m.r.minutes)]
      const fit={Weeknight:speed+[0,6,1,-6][difficulty(m.r)]+stocked,Healthy:m.r.health===5?7:0,
        Exploration:(ideas(m.s)?22:0)+(age===7?34:age*2)+(score(m.r)===0?8:0),
        'Weekend treat':[0,0,5,8][difficulty(m.r)],'Use what I have':3*stocked+Math.min(count,5),'A safe bet':m.r.favourite?18:0}
      return {row:m.row,rank:100*finalAnswers.filter(a=>fits(m,a)).length+(fit[occasion]||0)+bonus(m.r)+3*Math.min(4,filterProducts(m,pantry).length)+age}
    })
    const seen=new Set()
    return ranked.sort((a,b)=>b.rank-a.rank).filter(({row})=>{
      const name=norm(row.text)
      if(seen.has(name))return false
      seen.add(name);return true
    }).map(x=>({...x,rank:x.rank+Math.random()*5})).sort((a,b)=>b.rank-a.rank)[0]?.row
  }
  return {prompt,decide,all,regular,healthy,pool}
}
