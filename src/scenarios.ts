export const scenarios = [
  {id:'coast', name:'Costa', label:'Costa · Circuito', world:'coast', mode:'lap'},
  {id:'valley', name:'Valle', label:'Valle · Exploración libre', world:'valley', mode:'free'},
  {id:'valley-lap', name:'Valle', label:'Valle · Circuito', world:'valley', mode:'lap'}
] as const
export type Scenario = typeof scenarios[number]

export function scenarioFrom(params:URLSearchParams):Scenario {
  const world = params.get('world')
  if(world==='coast') return scenarios[0]
  return world==='valley' && params.get('mode')==='lap' ? scenarios[2] : scenarios[1]
}

export function setScenario(params:URLSearchParams,scenario:Scenario) {
  params.set('world',scenario.world)
  if(scenario.id==='valley-lap') params.set('mode','lap')
  else params.delete('mode')
}
