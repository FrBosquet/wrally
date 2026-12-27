import test from 'node:test'
import assert from 'node:assert/strict'
import { scenarioFrom, scenarios, setScenario } from '../src/scenarios.ts'

test('Valley is the default, and links preselect the scenario and its mode',()=>{
  const read = (search:string)=>scenarioFrom(new URLSearchParams(search)).id
  assert.equal(read(''),'valley')
  assert.equal(read('world=unknown'),'valley')
  assert.equal(read('world=coast'),'coast')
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
