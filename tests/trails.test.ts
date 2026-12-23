import test from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,Points,Scene,type BufferGeometry} from 'three'
import {createTrails, dustColors, dustTint} from '../src/trails.ts'
import {coast,start, wheelGrass} from '../src/drive.ts'
import {grade} from '../src/terrain.ts'
import {defined} from './helpers.ts'

type Attribute = ReturnType<BufferGeometry['getAttribute']>
type Puff = {width:number,alpha:number,tint:number[]}

// createTrails adds the skid-mark mesh first and the dust points second.
function drawn(scene:Scene):[Mesh,Points] {
  const [tracks,plume] = scene.children
  assert.ok(tracks instanceof Mesh && plume instanceof Points)
  return [tracks,plume]
}

function assertTint(tints:Attribute,i:number,colour:readonly number[]) {
  for(let c=0;c<3;c++) assert.ok(Math.abs(tints.getComponent(i,c)-colour[c])<1e-6)
}

test('dust follows loose surfaces, paired skid marks follow the grade and clear on reset',()=>{
  const scene = new Scene()
  const trails = createTrails(scene,coast)
  const [tracks,plume] = drawn(scene)
  const car = start(144)
  car.vz = -18
  function move(paved:boolean) {
    for(let i=0;i<8;i++) {
      car.z -= .15
      trails.tick(car,paved)
    }
    trails.update(1/15,720)
  }
  move(false)
  assert.ok(plume.visible)
  assertTint(plume.geometry.getAttribute('tint'),0,dustColors.gravel)
  assert.equal(tracks.geometry.drawRange.count,0)
  trails.update(2,720)
  assert.equal(plume.visible,false)
  car.rearSlip = .4
  move(true)
  assert.ok(plume.visible)
  const count = tracks.geometry.drawRange.count
  assert.ok(count>=12 && count%12===0)
  const pos = tracks.geometry.getAttribute('position')
  for(let i=0;i<count/6*4;i++) {
    const above = pos.getY(i)-grade(pos.getX(i),pos.getZ(i))
    assert.ok(above>0 && above<.04)
  }
  trails.reset(true)
  assert.equal(tracks.geometry.drawRange.count,0)
  move(false)
  assert.ok(tracks.geometry.drawRange.count>0)
  assert.ok(tracks.geometry.getAttribute('color').getW(0)>0)
})

for(const key of ['frontLeftSlip','frontRightSlip','leftSlip','rightSlip'] as const) {
  test(key+' alone produces one track and smoke on asphalt',()=>{
    const scene = new Scene()
    const trails = createTrails(scene,coast)
    const [tracks,plume] = drawn(scene)
    const car = start(144)
    car.vz = -18
    car[key] = .9
    for(let i=0;i<8;i++) {
      car.z -= .15
      trails.tick(car,true)
    }
    trails.update(1/15,720)
    assert.equal(tracks.geometry.drawRange.count,18)
    assert.ok(plume.visible)
    assertTint(plume.geometry.getAttribute('tint'),0,dustColors.smoke)
  })
}

test('a spinning wheel can emit smoke without drawing a stationary streak',()=>{
  const scene = new Scene()
  const trails = createTrails(scene,coast)
  const car = start()
  car.frontRightSlip = 4
  for(let i=0;i<12;i++) trails.tick(car,true)
  trails.update(.1,720)
  const [tracks,plume] = drawn(scene)
  assert.ok(plume.visible)
  assert.equal(tracks.geometry.drawRange.count,0)
})

// Eight steps (by default) at 18 m/s, moved sideways from the centreline of point 144.
// With a zero stride the car keeps its place, and the grass under it.
function drive(offset:number,paved:boolean,slip=0,stride=.15,budget=1,steps=8) {
  const scene = new Scene()
  const trails = createTrails(scene,coast)
  trails.setBudget(budget)
  const plume = drawn(scene)[1]
  const car = start(144)
  car.x += offset*Math.cos(car.yaw)
  car.z += offset*Math.sin(car.yaw)
  car.vz = -18
  car.leftSlip = car.rightSlip = car.frontLeftSlip = car.frontRightSlip = slip
  for(let i=0;i<steps;i++) {
    car.z -= stride
    trails.tick(car,paved)
  }
  trails.update(0,720)
  const tints = plume.geometry.getAttribute('tint')
  const sizes = plume.geometry.getAttribute('sizeOpacity')
  const puffs:Puff[] = []
  for(let i=0;i<sizes.count;i++) {
    if(!sizes.getX(i) || tints.getW(i)) continue
    puffs.push({width:sizes.getX(i),alpha:sizes.getY(i),tint:[0,1,2].map(c=>tints.getComponent(i,c))})
  }
  return {puffs,grass:wheelGrass(car),trails,plume,car}
}
const mean = (list:Puff[],key:'width'|'alpha') => list.reduce((sum,item)=>sum+item[key],0)/list.length

for(const slip of [0,.4]) {
  test('a wheel on the grass kicks up more, bigger dust than gravel at slip '+slip,()=>{
    const gravel = drive(0,false,slip), grass = drive(8,false,slip)
    assert.ok(Object.values(gravel.grass).every(g=>g===0))
    assert.ok(Object.values(grass.grass).every(g=>g===1))
    assert.ok(grass.puffs.length>gravel.puffs.length*1.5)
    assert.ok(mean(grass.puffs,'width')>mean(gravel.puffs,'width'))
    assert.ok(mean(grass.puffs,'alpha')>mean(gravel.puffs,'alpha'))
    for(const puff of grass.puffs) assert.deepEqual(puff.tint.map(c=>+c.toFixed(5)),
      dustColors.grass.map(c=>+c.toFixed(5)))
  })
}

test('the verge throws grass dust in asphalt mode without any slip',()=>{
  const {puffs} = drive(-8,true)
  assert.ok(puffs.length>0)
  for(const puff of puffs) assert.deepEqual(puff.tint.map(c=>+c.toFixed(5)),
    dustColors.grass.map(c=>+c.toFixed(5)))
  assert.equal(drive(0,true).puffs.length,0)
})

test('dust tint follows the grass fraction across the shoulder',()=>{
  const fractions = new Set<number>()
  for(let offset=4.6;offset<6.4;offset+=.05) {
    const {puffs,grass} = drive(offset,false,0,0)
    const wheels = [grass.frontLeft,grass.frontRight,grass.rearLeft,grass.rearRight]
    const expected = wheels.map(g=>dustTint(1,g))
    for(const puff of puffs) {
      assert.ok(expected.some(colour=>colour.every((c,i)=>Math.abs(c-puff.tint[i])<1e-5)))
      const g = defined(wheels.find((g,i)=>expected[i].every((c,j)=>Math.abs(c-puff.tint[j])<1e-5)))
      fractions.add(+g.toFixed(2))
    }
  }
  assert.ok([...fractions].some(g=>g>0 && g<1))
  // Halfway across, the colour sits between gravel dust and grass earth.
  const half = dustTint(1,.5)
  for(let c=0;c<3;c++) assert.ok(Math.abs(half[c]-(dustColors.gravel[c]+dustColors.grass[c])/2)<1e-9)
  assert.deepEqual(dustTint(0,0),[...dustColors.smoke])
})

test('the dust pool stays bounded and clods fall back to the ground',()=>{
  const {trails,plume,car} = drive(8,false,1.2)
  const sizes = plume.geometry.getAttribute('sizeOpacity')
  const tints = plume.geometry.getAttribute('tint')
  const capacity = sizes.count
  for(let i=0;i<2400;i++) {
    car.z -= .3
    trails.tick(car,false)
    if(i%4===0) trails.update(1/30,720)
  }
  assert.equal(sizes.count,capacity)
  assert.equal(sizes.array.length,capacity*2)
  assert.equal(plume.geometry.getAttribute('position').array.length,capacity*3)
  let clods = 0
  for(let i=0;i<capacity;i++) if(tints.getW(i) && sizes.getX(i)) clods++
  assert.ok(clods>0)
  trails.update(1.2,720)
  for(let i=0;i<capacity;i++) if(tints.getW(i)) assert.equal(sizes.getX(i),0)
})

test('a lower dust budget emits fewer, denser puffs over the same distance',()=>{
  const base = drive(8,false,.4,.15,1,40), reduced = drive(8,false,.4,.15,.4,40)
  assert.ok(reduced.puffs.length>0)
  assert.ok(reduced.puffs.length<.6*base.puffs.length,`${reduced.puffs.length} of ${base.puffs.length} puffs`)
  assert.ok(mean(reduced.puffs,'alpha')>1.3*mean(base.puffs,'alpha'))
})
