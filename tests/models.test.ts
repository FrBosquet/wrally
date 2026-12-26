import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {brands, familyOf, defaultModel, modelById, modelForEngine, models, parseModel, parseModels} from '../src/models.ts'
import {engines} from '../src/engines.ts'
import {Group} from 'three'
import {outfit} from '../src/car-assets.ts'

test('the catalogue covers every model folder and every version exactly once',()=>{
  const files:string[] = []
  for(const brand of brands) for(const family of brand.cars) {
    const specs = new URL(`../cars/${brand.name.toLowerCase()}/${family.year} ${family.name}/specs/`, import.meta.url)
    for(const file of readdirSync(specs).filter(name=>name.startsWith(family.body+'-') && name.endsWith('.json'))) {
      const raw:unknown = JSON.parse(readFileSync(new URL(file,specs),'utf8'))
      const model = parseModel(raw,file)
      assert.equal(model.id+'.json',file)
      assert.deepEqual(modelById(model.id),model)
      files.push(file)
    }
    assert.ok(family.versions.length)
    for(const version of family.versions) assert.equal(familyOf(version),family)
  }
  assert.deepEqual(models.map(model=>model.id+'.json').sort(),files.sort())
  assert.deepEqual(brands.flatMap(b=>b.cars.flatMap(f=>f.versions)),models)
})

test('the garage lists makes and the cars of each make alphabetically',()=>{
  const sorted = (names:readonly string[]) => assert.deepEqual(names,[...names].sort((a,b)=>a.localeCompare(b,'es')))
  sorted(brands.map(brand=>brand.name))
  for(const brand of brands) sorted(brand.cars.map(car=>car.name))
})

test('each version uses its engine and the 2.0 is the default',()=>{
  assert.deepEqual(models.map(model => [model.name,model.engine]),[
    ['Shrike 5.0',engines.v8],
    ['Scola 1.4T',engines.turbo14],
    ['Bled V12',engines.v12],
    ['Toscana GT',engines.v10],
    ['Toscana GTS',engines.v10s],
    ['Toscana GTR',engines.v10r],
    ['77',engines.v6tt],
    ['77S',engines.v6tts],
    ['Predator',engines.v8tt],
    ['Silberfuchs 20T',engines.b4t],
    ['Silberfuchs 26T',engines.b6t],
    ['Silberfuchs 26R',engines.b6ts],
    ['Crusader RPV',engines.v6],
    ['Impero 2.0',engines.i4],
    ['Impero 2.8',engines.i6],
    ['Impero RS',engines.turbo],
    ['158',engines.st1812n],
    ['158 Tour des Alpes',engines.st1812r]
  ])
  assert.equal(defaultModel.id,'impero-2.0')
  for(const model of models) assert.ok(model.description.length>20,model.id+' has a garage description')
})

test('only the Crusader has white analog dials, the 2.0, the 2.8, the Toscana GT and GTS, the Bled, the Silberfuchs 20T and 26T and both 158s have dark ones and the rest are digital',()=>{
  assert.deepEqual(models.map(model => [model.id,model.dashboard]),[
    ['shrike-5.0','digital'],
    ['scola-1.4t','digital'],
    ['bled-v12','analog'],
    ['toscana-gt','analog'],
    ['toscana-gts','analog'],
    ['toscana-gtr','digital'],
    ['fjordal-77','digital'],
    ['fjordal-77s','digital'],
    ['predator-v8','digital'],
    ['silberfuchs-20t','analog'],
    ['silberfuchs-26t','analog'],
    ['silberfuchs-26r','digital'],
    ['crusader-rpv','analog-white'],
    ['impero-2.0','analog'],
    ['impero-2.8','analog'],
    ['impero-rs','digital'],
    ['st158-n58','analog'],
    ['alpes-r59','analog']
  ])
})

test('only the Crusader RPV opts into the wheel torque meter',()=>{
  assert.deepEqual(models.filter(model=>model.torqueMeter).map(model=>model.id),['crusader-rpv'])
  assert.deepEqual(models.filter(model=>model.gearbox==='automatic').map(model=>model.id),['bled-v12','fjordal-77','fjordal-77s','crusader-rpv'])
  assert.deepEqual(models.filter(model=>model.gearbox==='sequential').map(model=>model.id),['shrike-5.0','toscana-gtr','predator-v8','silberfuchs-20t','silberfuchs-26t','silberfuchs-26r'])
})

test('each model has its own fixed exhaust',()=>{
  assert.deepEqual(models.map(({exhaust:{layout,diameter}}) => ({layout,diameter})),[
    {layout:'dual',diameter:110},
    {layout:'left',diameter:90},
    {layout:'dual',diameter:100},
    {layout:'dual',diameter:105},{layout:'dual',diameter:112},{layout:'dual',diameter:120},
    {layout:'dual',diameter:100},{layout:'dual',diameter:100},
    {layout:'dual',diameter:125},
    {layout:'dual',diameter:90},{layout:'dual',diameter:100},{layout:'dual',diameter:115},
    {layout:'dual',diameter:124},
    {layout:'left',diameter:114},{layout:'dual',diameter:100},{layout:'left',diameter:130},
    {layout:'dual',diameter:80},
    {layout:'dual',diameter:95}
  ])
})

test('the Scola vents only on the left behind the bumper and the other cars keep both tips',()=>{
  const body = new Group()
  const tips = outfit('scola',body).tips()
  assert.equal(tips.length,1)
  assert.ok(tips[0].x<0 && tips[0].z>0)
  for(const car of ['crusader','fjordal','shrike','toscana','bled','silberfuchs','predator','st158','alpes'] as const) {
    const [left,right] = outfit(car,body).tips()
    assert.ok(left.x<0 && right.x===-left.x)
  }
})

test('only the RS and the 158 Tour des Alpes have dirt tyres',()=>{
  assert.deepEqual(models.map(model => model.tyres),['sport','road','sport','sport','sport','sport','sport','sport','sport','sport','sport','sport','sport','road','road','dirt','road','dirt'])
})

test('a spec with a missing, unknown or misspelt field is rejected',()=>{
  const good = {id:'impero-x',name:'Impero X',description:'Prueba.',engine:'i4',exhaust:{layout:'left',diameter:114},dashboard:'analog',tyres:'road',
    chassis:{mass:1050,frontWeight:.54,cgHeight:.49,stiffness:1,damping:1},look:{paint:'rojo-lacre',rims:'#b9bcc0',kit:['flares']}}
  assert.throws(()=>parseModel({...good,drive:'4wd'},'x.json'),/"drive"/)
  assert.throws(()=>parseModel({...good,handling:{wheelbase:20}},'x.json'),/"handling.wheelbase"/)
  assert.equal(parseModel({...good,drive:'rstd',torqueMeter:undefined},'x.json').torqueMeter,false)
  assert.throws(()=>parseModel({...good,torqueMeter:'true'},'x.json'),/"torqueMeter"/)
  assert.equal(parseModel({...good,gearbox:undefined},'x.json').gearbox,'manual')
  assert.throws(()=>parseModel({...good,gearbox:'cvt'},'x.json'),/"gearbox"/)
  const tune = {frontGrip:1.1,rearGrip:1.05,yawDamping:.7}
  assert.deepEqual(parseModel({...good,balance:{gravel:tune,asphalt:tune}},'x.json').balance,{gravel:tune,asphalt:tune})
  assert.deepEqual(parseModel({...good,gears:[3,2,1]},'x.json').gears,[3,2,1])
  const six = [3,2.5,2,1.6,1.3,1.1]
  assert.equal(parseModel({...good,gears:six},'x.json').gears?.length,6)
  assert.throws(()=>parseModel({...good,gears:[...six,1]},'x.json'),/at most 6 gears/)
  assert.equal(parseModel({...good,gearbox:'sequential',gears:[...six,1]},'x.json').gears?.length,7)
  for(const gears of [[3,2],[3,2,2],[1,2,3],[3,2,'1'],[9,2,1],4]) {
    assert.throws(()=>parseModel({...good,gears},'x.json'),/"gears"/)
  }
  assert.deepEqual(parseModel({...good,dials:{rpm:10000,speed:280}},'x.json').dials,{rpm:10000,speed:280})
  for(const dials of [{rpm:9500},{rpm:20000},{redline:9000},{speed:260},{speed:'200'},{torque:1},[],4]) {
    assert.throws(()=>parseModel({...good,dials},'x.json'),/dials/)
  }
  assert.throws(()=>parseModel({...good,dashboard:'digital',dials:{rpm:9000}},'x.json'),/needs an analog/)
  const aero = {downforce:.3,frontShare:.34}
  assert.deepEqual(parseModel({...good,aero},'x.json').aero,aero)
  for(const patch of [{aero:{downforce:.3}},{aero:{...aero,downforce:3}},{aero:{...aero,wing:1}}]) {
    assert.throws(()=>parseModel({...good,...patch},'x.json'),/aero/)
  }
  for(const patch of [{brakeForce:13},{balance:{asphalt:tune}},{balance:{gravel:tune,asphalt:tune,snow:tune}},
    {balance:{gravel:tune,asphalt:{...tune,frontGrip:11}}}]) {
    assert.throws(()=>parseModel({...good,...patch},'x.json'),/brakeForce|balance/)
  }
  for(const patch of [{brakeBias:.9},{shiftTime:150},{assists:{abs:1}},{assists:{tractionControl:1.2}},
    {assists:{stabilityControl:-1}},{assists:{brakeAssist:'false'}},{assists:{autopilot:true}}]) {
    assert.throws(()=>parseModel({...good,...patch},'x.json'),/brakeBias|shiftTime|assists/)
  }
  assert.equal(parseModel(good,'x.json').engine,engines.i4)
  assert.throws(() => parseModel({...good,engine:'w16'},'x.json'),/"engine" must be one of i4, i6, turbo/)
  assert.throws(() => parseModel({...good,dashboard:'dials'},'x.json'),/"dashboard" must be one of analog, digital/)
  assert.throws(() => parseModel({...good,exhaust:undefined},'x.json'),/"exhaust" must be an object/)
  assert.throws(() => parseModel({...good,exhaust:{layout:'center',diameter:100}},'x.json'),/"exhaust.layout" must be one of left, right, dual/)
  assert.throws(() => parseModel({...good,exhaust:{layout:'left',diameter:400}},'x.json'),/"exhaust.diameter" must be a number from 80 to 140/)
  assert.throws(() => parseModel({...good,exhaust:{...good.exhaust,bore:1}},'x.json'),/unknown field "exhaust.bore"/)
  for(const afterfire of [-.1,1.1,'1']) {
    assert.throws(() => parseModel({...good,exhaust:{...good.exhaust,afterfire}},'x.json'),/exhaust.afterfire/)
  }
  assert.throws(() => parseModel({...good,tyres:'snow'},'x.json'),/"tyres" must be one of road, dirt/)
  assert.throws(() => parseModel({...good,chassis:undefined},'x.json'),/"chassis" must be an object/)
  assert.throws(() => parseModel({...good,chassis:{...good.chassis,mass:'1050'}},'x.json'),/"chassis.mass" must be a number from 600 to 2000/)
  assert.throws(() => parseModel({...good,chassis:{...good.chassis,frontWeight:54}},'x.json'),/"chassis.frontWeight"/)
  assert.throws(() => parseModel({...good,chassis:{...good.chassis,height:1}},'x.json'),/unknown field "chassis.height"/)
  assert.throws(() => parseModel({...good,look:undefined},'x.json'),/"look" must be an object/)
  assert.throws(() => parseModel({...good,look:{...good.look,paint:undefined}},'x.json'),/"look.paint" must be a paint id/)
  assert.throws(() => parseModel({...good,look:{...good.look,paints:['azul-cobalto']}},'x.json'),/"look.paints" must be a list/)
  assert.throws(() => parseModel({...good,look:{...good.look,rims:'red'}},'x.json'),/"look.rims" must be a #rrggbb colour/)
  assert.throws(() => parseModel({...good,look:{...good.look,kit:['wing']}},'x.json'),/"look.kit" must be a list of/)
  assert.equal(parseModel({...good,look:{...good.look,bodykit:'gts'}},'x.json').look.bodykit,'gts')
  for(const bodykit of ['GTS','',3]) assert.throws(() => parseModel({...good,look:{...good.look,bodykit}},'x.json'),/"look.bodykit"/)
  assert.throws(() => parseModel({...good,look:{...good.look,wing:true}},'x.json'),/unknown field "look.wing"/)
  assert.throws(() => parseModel({...good,name:' '},'x.json'),/"name"/)
  assert.throws(() => parseModel({...good,wieght:1050},'x.json'),/unknown field "wieght"/)
  const {description:_, ...missing} = good
  assert.throws(() => parseModel(missing,'x.json'),/"description"/)
  assert.throws(() => parseModel([],'x.json'),/expected an object/)
  assert.throws(() => parseModels([['a.json',good],['b.json',good]]),/duplicate id/)
  assert.throws(() => parseModels([]),/No car models/)
})

test('engine ids from older saves map to the matching model',()=>{
  assert.equal(modelForEngine('i4')?.id,'impero-2.0')
  assert.equal(modelForEngine('i6')?.id,'impero-2.8')
  assert.equal(modelForEngine('turbo')?.id,'impero-rs')
  assert.equal(modelForEngine('w16'),undefined)
})
