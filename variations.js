import variants from './data/variations.json' with {type:'json'}

export const groups=new Map(Object.entries(variants))
export const merged=new Set([...groups.values()].flatMap(group=>group.merged))

// The active recipe itself is the persisted selection, including in files and
// shared snapshots. Only replace known text, never an edited ingredient or step.
export function variation(row){
  const group=groups.get(row.id),r=row.recipe
  if(!group||!r)return
  const ingredients='\n'+r.ingredients+'\n'
  const choices=group.options.filter(o=>ingredients.includes('\n'+o.ingredient+'\n')&&r.steps?.includes(o.step))
  if(choices.length!==1)return
  const [active]=choices
  return {group,active,swap:next=>({
    ingredients:ingredients.replace('\n'+active.ingredient+'\n','\n'+next.ingredient+'\n').slice(1,-1),
    steps:r.steps.replace(active.step,next.step),
    minutes:r.minutes===active.minutes?next.minutes:r.minutes
  })}
}
