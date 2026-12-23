import test from 'node:test'
import assert from 'node:assert/strict'
import { scenarioFrom, scenarios, setScenario } from '../src/scenarios.ts'

test('Costa is the default and existing Valley links preselect the right mode',()=>{
  const read = (search:string)=>scenarioFrom(new URLSearchParams(search)).id
  assert.equal(read(''),'coast')
  assert.equal(read('world=unknown'),'coast')
  assert.equal(read('world=valley'),'valley')
  assert.equal(read('world=valley&mode=lap'),'valley-lap')
})

test('changing scenario replaces the old mode and keeps unrelated settings',()=>{
  const params = new URLSearchParams('world=valley&mode=lap&interpolate=0')
  for(const entry of scenarios) {
    setScenario(params,entry)
    assert.equal(scenarioFrom(params),entry)
    assert.equal(params.has('mode'),entry.id==='valley-lap')
    assert.equal(params.get('interpolate'),'0')
  }
})
