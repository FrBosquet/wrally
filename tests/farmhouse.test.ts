import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DoubleSide,Group, MeshLambertMaterial, NearestFilter, SRGBColorSpace} from 'three'
import {buildings,farmProps} from '../src/valley-scenery.ts'
import data from '../src/valley-scenery.json' with {type:'json'}

test('Valley farmhouses share the cutout atlas and preserve triangle corner UVs',()=>{
  const png = readFileSync(new URL('../public/models/farmhouse.png',import.meta.url))
  assert.equal(png.readUInt32BE(16),512)
  assert.equal(png.readUInt32BE(20),512)
  assert.equal(png[25],6) // RGBA
  const group = new Group()
  const materials = new Set()
  const atlases = new Set()
  const innMaterials = new Set()
  const barnMaterials = new Set()
  for(const house of buildings){
    const instance = data.houses.find(h=>h.name===house.name)!
    const model = data.models[instance.model]
    house.place(group,0)
    const {geometry,material} = house.mesh!
    assert.ok(material instanceof MeshLambertMaterial)
    if(house.name==='Service Tent') continue
    const inn=house.name.startsWith('Inn')
    const barn=house.name.startsWith('Barn')
    if(!inn && !barn && !house.name.startsWith('Farmhouse')){
      assert.equal(material.map,null)
      continue
    }
    assert.equal(model.atlas,'farmhouse')
    const uv = geometry.getAttribute('uv')
    assert.equal(uv.count,geometry.getAttribute('position').count)
    assert.ok(model.uv?.every(v=>v>0 && v<1))
    assert.ok(model.faces.length<=(inn ? 3200 : barn ? 2500 : 600))
    assert.equal(material.map?.magFilter,NearestFilter)
    assert.equal(material.map?.colorSpace,SRGBColorSpace)
    assert.ok(material.bumpMap && material.bumpScale>0)
    assert.equal(material.side,DoubleSide)
    assert.equal(material.alphaTest,.5)
    atlases.add(material.map)
    if(inn || barn){
      const pool=inn ? innMaterials : barnMaterials
      pool.add(material)
      assert.equal(model.aoMap,inn ? 'inn' : 'barn')
      assert.equal(material.aoMap?.channel,1)
      assert.equal(material.aoMap.magFilter,NearestFilter)
      const occlusion=geometry.getAttribute('uv1')
      assert.equal(occlusion.count,uv.count)
      assert.ok(model.porchAO?.length)
      for(const [triangle,...coords] of model.porchAO){
        assert.equal(coords.length,6)
        assert.ok(coords.every(v=>v>0 && v<1))
        if(inn) assert.ok(model.faces[triangle].slice(0,3).every(i=>model.points[i][1]<=4.13))
        assert.equal(occlusion.getX(3*triangle),Math.fround(coords[0]))
      }
    }else{
      assert.equal(material.aoMap,null)
      assert.equal(geometry.hasAttribute('uv1'),false)
      materials.add(material)
    }
  }
  assert.equal(materials.size,1)
  assert.equal(innMaterials.size,1)
  assert.equal(barnMaterials.size,1)
  assert.equal(new Set([...innMaterials,...barnMaterials]).size,2)
  assert.equal(atlases.size,1)
  const ao = readFileSync(new URL('../public/models/inn-ao.png',import.meta.url))
  assert.equal(ao.readUInt32BE(16),512)
  assert.equal(ao.readUInt32BE(20),512)
  assert.equal(ao[25],0) // Grayscale
})

test('the exported roof has a soffit and the same grain as the stone on each wing',()=>{
  const models=data.models.filter(m=>m.atlas==='farmhouse')
  let roofs=0
  for(const {points,faces,uv} of models){
    if(!uv) continue
    let upper=0, lower=0
    faces.forEach(([a,b,c],i)=>{
      const [u,v,s,t,q,r]=uv.slice(i*6,i*6+6)
      if(v>.5) return
      const [x,y,z]=points[a], [ex,ey,ez]=points[b]
      const metres=Math.hypot(x-ex,y-ey,z-ez)
      assert.ok(Math.abs(30*Math.hypot(s-u,t-v)-metres)<.0001)
      if(u>.5 && Math.abs(y-ey)>.05) upper++
      if(u<.5 && points[c][1]>2 && Math.abs(y-ey)>.05 && (s-u)*(r-v)!==(q-u)*(t-v)){
        const normalY=(ez-z)*(points[c][0]-x)-(ex-x)*(points[c][2]-z)
        if(normalY<-.1) lower++
      }
    })
    if(upper){
      assert.ok(lower>0)
      roofs++
    }
  }
  assert.ok(roofs>0)
})

test('farmyard objects have independent anchors, with no solid obstacle for herbs',()=>{
  const group=new Group()
  for(const p of farmProps){
    p.place(group,2.4)
    const mesh=group.children.at(-1)!
    assert.equal(mesh.position.y,2.4)
    if(/Lavanda|Romero|Hierba seca/.test(mesh.name)) assert.equal(p.obstacle,undefined)
    if(/Banco|Murete/.test(mesh.name)) assert.ok(p.obstacle?.length)
  }
  assert.equal(group.children.length,data.props.length)
})

test('farm paths follow terrain triangles, reproduce a seed and release their maps',async()=>{
  const {farmPath}=await import('../src/farm-path.ts')
  const {createNetwork}=await import('../src/road-network.ts')
  const {Mesh,PlaneGeometry}=await import('three')
  const ground=new Mesh(new PlaneGeometry(30,40,12,16).rotateX(-Math.PI/2))
  const network=createNetwork({nodes:{a:[-5,15],b:[5,15]},roads:[
    {id:'lane',from:'a',to:'b',width:5,surface:'gravel',via:[]}
  ]})
  function draw(seed:number){
    const group=new Group()
    const release=farmPath({x:0,z:0,angle:0,width:6,seed},network)(group,[ground])
    const mesh=group.children[0]
    assert.ok(mesh instanceof Mesh)
    const map=mesh.material.map
    let disposed=false
    map.addEventListener('dispose',()=>{disposed=true})
    release?.()
    assert.ok(disposed)
    return map.image.data as Uint8Array
  }
  assert.deepEqual(draw(54),draw(54))
  assert.notDeepEqual(draw(54),draw(17))
})

test('a rotated farm path reaches the verge without painting a curved road',async()=>{
  const {farmPath}=await import('../src/farm-path.ts')
  const {createNetwork}=await import('../src/road-network.ts')
  const {speck}=await import('../src/surfaces.ts')
  const {Mesh,PlaneGeometry}=await import('three')
  const network=createNetwork({nodes:{a:[19,-10],b:[19,10]},roads:[
    {id:'bend',from:'a',to:'b',width:6,surface:'asphalt',via:[[11,-4],[11,4]]}
  ]})
  const group=new Group(), ground=new Mesh(new PlaneGeometry(40,40).rotateX(-Math.PI/2))
  const path=farmPath({x:0,z:0,angle:Math.PI/2,width:6,seed:54},network), release=path(group,[ground])
  const mesh=group.children[0]
  assert.ok(mesh instanceof Mesh)
  const {data,width,height}=mesh.material.map.image
  let reachesVerge=false
  for(let j=0;j<height;j++) for(let i=0;i<width;i++){
    if(!data[4*(j*width+i)+3]) continue
    // Grass leaves the painted track free, except for its ragged edge.
    if(data[4*(j*width+i)+3]>150) assert.ok(path.room((j+.5)*speck-1,6-(i+.5)*speck)<.75)
    const {road}=network.at((j+.5)*speck-1,6-(i+.5)*speck)
    assert.ok(road>0)
    if(road<.3) reachesVerge=true
  }
  assert.ok(reachesVerge)
  release?.()
  ground.geometry.dispose()
})

test('the olive uses pine bark and crown shading and the bench back meets its uprights',async()=>{
  const {foliageAssets}=await import('../src/foliage.ts')
  const {Mesh}=await import('three')
  const group=new Group(), assets=foliageAssets()
  for(const p of farmProps) p.place(group,0,assets)
  for(const child of group.children){
    assert.ok(child instanceof Mesh)
    const position=child.geometry.getAttribute('position')
    if(child.name.endsWith('Olivo')){
      assert.equal(child.material,assets.bark)
      const wood=child.geometry.getAttribute('woodUV')
      const flags=new Set(Array.from({length:position.count},(_,i)=>wood.getZ(i)))
      assert.deepEqual(flags,new Set([0,1]))
    }
    if(child.name.endsWith('Banco')){
      const sides=new Set()
      for(let i=0;i<position.count;i+=3){
        const y=[0,1,2].map(j=>position.getY(i+j))
        if(Math.min(...y)<.44 && Math.max(...y)>.94) sides.add(Math.sign(position.getX(i)))
      }
      assert.deepEqual(sides,new Set([-1,1]))
    }
  }
})

test('the recessed doorway has one continuous surface on each jamb',()=>{
  for(const h of data.houses.filter(h=>h.name.startsWith('Farmhouse'))){
    const {points,faces,uv}=data.models[h.model]
    assert.ok(uv)
    const door=faces.flatMap(([a,b,c],i)=>{
      const u=uv[6*i]*512, v=(1-uv[6*i+1])*512
      return u>=7.99 && u<=39.01 && v>=7.99 && v<=55.01 ? [points[a],points[b],points[c]] : []
    })
    assert.ok(door.length>0)
    const z=door[0][2]
    assert.ok(door.every(p=>Math.abs(p[2]-z)<.001))
    assert.ok(points.some(p=>p[1]>2.9 && p[1]<3.4 && p[2]-z>.6))
    const xs=door.map(p=>p[0]), back=z
    faces.forEach(([a,b,c],i)=>{
      const u=uv[6*i]*512, v=(1-uv[6*i+1])*512
      if(u<7.99 || u>184.01 || v<127.99 || v>248.01) return
      for(const j of [a,b,c]) assert.ok(points[j][0]<Math.min(...xs),h.name+' vine in doorway')
    })
    // No second layer of geometry on the textured leaves or their ironwork.
    const inset=points.filter(([x,y,z])=>x>Math.min(...xs)+.001 && x<Math.max(...xs)-.001
      && y>.35 && y<1.85 && Math.abs(z-back)<.1)
    assert.equal(inset.length,0,h.name+' has extra door layers')
    for(const x of [Math.min(...xs),Math.max(...xs)]){
      const triangles=faces.map(([a,b,c])=>[points[a],points[b],points[c]])
        .filter(t=>t.every(p=>p[0]===x) && t.some(p=>p[2]>back))
      // At both plinth and eye level, a horizontal cut must be continuous
      // without overlapping intervals, regardless of the triangulation.
      for(const y of [.29,1.4]){
        const cuts=triangles.flatMap(t=>{
          const hits=t.flatMap((p,i)=>{
            const q=t[(i+1)%3]
            if((p[1]>y)===(q[1]>y)) return []
            return [p[2]+(q[2]-p[2])*(y-p[1])/(q[1]-p[1])]
          })
          return hits.length ? [[Math.min(...hits),Math.max(...hits)]] : []
        }).sort((a,b)=>a[0]-b[0])
        let end=back
        for(const [start,next] of cuts){
          assert.ok(Math.abs(start-end)<.0001,h.name+' jamb at '+x+', height '+y)
          end=next
        }
        assert.ok(end>back+.4)
      }
    }
  }
})

test('the service tent uses its own canvas atlas without moving the parking boundary',()=>{
  const service = buildings.find(b=>b.name==='Service Tent')!
  const model = data.models[data.houses.find(h=>h.name===service.name)!.model]
  assert.equal(model.atlas,'service-tent')
  assert.ok(model.uv?.every(v=>v>0 && v<1))
  assert.equal(model.uv.length,model.faces.length*6)
  for(const suffix of ['','-height']){
    const png = readFileSync(new URL(`../public/models/service-tent${suffix}.png`,import.meta.url))
    assert.equal(png.readUInt32BE(16),256)
    assert.equal(png.readUInt32BE(20),256)
  }
  service.place(new Group(),0)
  const {geometry,material} = service.mesh!
  assert.ok(material instanceof MeshLambertMaterial)
  assert.equal(material.map?.magFilter,NearestFilter)
  assert.ok(material.bumpMap && material.bumpScale>0)
  assert.equal(material.side,DoubleSide)
  const {min,max} = geometry.boundingBox!
  assert.deepEqual([min.x,max.x,min.z,max.z].map(v=>+v.toFixed(3)),[-2.8,2.8,-2.32,3.102])
})

test('inn instances share one mesh and retain the original parking footprint',()=>{
  const inns=data.houses.filter(h=>h.name.startsWith('Inn'))
  assert.ok(inns.length>=3)
  assert.equal(new Set(inns.map(h=>h.model)).size,1)
  for(const instance of inns){
    const inn=buildings.find(b=>b.name===instance.name)!
    inn.place(new Group(),2)
    const {position,geometry}=inn.mesh!
    assert.equal(position.y,2+(instance.lift ?? 0))
    const {min,max}=geometry.boundingBox!
    assert.deepEqual([min.x,max.x,min.z,max.z].map(v=>+v.toFixed(4)),[-6.48,6.48,-4.4998,5.51])
  }
})

test('Valley barn variants keep the original collision footprint and hayloft',()=>{
  const barns=data.houses.filter(h=>h.name.startsWith('Barn'))
  assert.equal(barns.length,4)
  const hay=barns.map(h=>{
    const {points,faces,uv}=data.models[h.model]
    for(const [axis,extent] of [[0,7.98],[2,4.9998]]){
      const coords=points.map(p=>p[axis])
      assert.deepEqual([Math.min(...coords),Math.max(...coords)],[-extent,extent])
    }
    assert.ok(uv)
    return faces.some(([a],i)=>points[a][1]>3.9 && uv[i*6]*512>=288 && uv[i*6]*512<=376 && uv[i*6+1]*512>400)
  })
  assert.ok(hay.includes(true) && hay.includes(false))
  assert.ok(readFileSync(new URL('../public/models/barn-ao.png',import.meta.url)).length>0)
})

test('all four barn tracks reach the verge from the gate without painting the road',async()=>{
  const {createNetwork}=await import('../src/road-network.ts')
  const {farmPath}=await import('../src/farm-path.ts')
  const {Mesh,PlaneGeometry}=await import('three')
  const network=createNetwork()
  const barns=buildings.filter(b=>b.name.startsWith('Barn'))
  assert.equal(barns.length,4)
  for(const barn of barns){
    const gate=barn.entrance
    assert.ok(gate?.barn)
    const group=new Group()
    const ground=new Mesh(new PlaneGeometry(120,120,12,12).rotateX(-Math.PI/2))
    ground.position.set(gate.x,0,gate.z)
    const release=farmPath(gate,network)(group,[ground])
    const path=group.children[0]
    assert.ok(path instanceof Mesh)
    const {width,height,data}=path.material.map.image
    const uv=path.geometry.getAttribute('uv'), p=path.geometry.getAttribute('position')
    // Recover the world position of each texel from the exported mesh UVs.
    const a=uv.getX(1)-uv.getX(0), b=uv.getX(2)-uv.getX(0)
    const c=uv.getY(1)-uv.getY(0), d=uv.getY(2)-uv.getY(0)
    let door=false, verge=false
    for(let i=0;i<width*height;i++){
      if(data[4*i+3]<32) continue
      const u=(i%width+.5)/width-uv.getX(0),v=(Math.floor(i/width)+.5)/height-uv.getY(0)
      const s=(u*d-v*b)/(a*d-b*c),t=(v*a-u*c)/(a*d-b*c)
      const x=p.getX(0)*(1-s-t)+p.getX(1)*s+p.getX(2)*t
      const z=p.getZ(0)*(1-s-t)+p.getZ(1)*s+p.getZ(2)*t
      const {road}=network.at(x,z,true)
      assert.ok(road>0,barn.name)
      if(road<.3) verge=true
      if(Math.hypot(x-gate.x,z-gate.z)<1.2) door=true
    }
    assert.ok(door && verge,barn.name)
    release?.()
    ground.geometry.dispose()
  }
})
