// Render the two appearance passes on the original projection paths.
// Run beside the four SVGs with playwright-core and Chrome installed.
const {chromium}=require('playwright-core'), fs=require('node:fs')
const views=JSON.parse(fs.readFileSync('design.json')).views
const sources=Object.fromEntries(['top','front','side','rear'].map(k=>[k,fs.readFileSync(k+'.svg','utf8')]))
async function render({sources,views,studio}){
 const c=document.createElement('canvas'), ctx=c.getContext('2d')
 c.width=1837;c.height=290;ctx.fillStyle='#F5DADA';ctx.fillRect(0,0,c.width,c.height)
 let left=16
 for(const [key,src] of Object.entries(sources)){
  const [,,width,height]=views[key],top=(c.height-height)>>1
  const svg=new DOMParser().parseFromString(src,'image/svg+xml').documentElement
  const el=(name,attrs,parent)=>{const a=document.createElementNS(svg.namespaceURI,name);for(const [k,v] of Object.entries(attrs))a.setAttribute(k,v);parent.appendChild(a);return a}
  const defs=el('defs',{},svg)
  function grad(id,colors,params={},radial=false){
   const g=el(radial?'radialGradient':'linearGradient',{...(!radial?{x2:'0%',y2:'100%'}:{}),...params,id},defs)
   for(const pair of colors.split(' ')){const [i,v]=pair.split(':');el('stop',{offset:i+'%','stop-color':'#'+v},g)}
  }
  grad('silver','0:85888b 4:f9f9f8 9:c5c7ca 24:a3a5a9 36:e5e6e5 42:ffffff 45:bcbdbe 53:e4e4e6 63:bfc0c3 78:8c8d90 86:74767a 90:d1d2d3 93:a5a7a9 98:5c5d5e 100:343539',{x1:'0%',x2:'3%'})
  grad('plan','0:e8e9eb 22:d6d7da 47:bec0c3 62:ffffff 70:d8d9dc 84:98999d 93:efefef 100:54565b',{gradientUnits:'userSpaceOnUse',x1:0,y1:0,x2:0,y2:103})
  grad('nose',key==='front'?'0:999b9b 4:efefef 28:85878b 37:b3b4b6 41:ffffff 52:d6d6d7 59:aaabad 63:73767a 66:dcdde0 71:bfc0c1 84:88898b 93:57595b 97:c7c8ca 100:535659':'0:85878a 3:f5f7f9 29:acafaf 33:ffffff 38:919297 55:777a7e 61:dadddf 65:ffffff 73:b1b3b7 84:86888c 94:46474a 100:28292d')
  grad('glassPaint','0:21252b 34:363b41 59:565b60 78:474c52 100:2c3036',{x1:'0%',x2:'27%'})
  grad('lip','0:ffffff 23:dadbdd 52:a5a7ab 76:7d8084 100:686a6d',{x1:'0%',x2:'28%'})
  grad('metal','0:7a7c7f 35:fafafa 55:bbbbbe 92:6a6b71 100:34363b')
  grad('tread','0:0a0a0b 66:121214 76:242427 85:38383a 95:18181a 100:0c0d0e',{},true)
  grad('arch','0:5a5b5e 77:56575a 81:77797d 88:aeb0b6 93:d9dadc 100:898b8e',{cx:'50%',cy:'100%',r:'100%',gradientTransform:'translate(.25 0) scale(.5 1)'},true)
  for(const [id,bg,fg] of [['mesh','080b11','39404b'],['lens','c30718','ed2731'],['prism','dde0da','9da6ac']]){
   const pattern=el('pattern',{id,patternUnits:'userSpaceOnUse',width:4,height:3},defs)
   el('rect',{width:4,height:3,fill:'#'+bg},pattern)
   el('path',{d:'M0 0L1 1.5L0 3M1 1.5H3L4 0M3 1.5L4 3',fill:'none',stroke:'#'+fg,'stroke-width':.62},pattern)
  }
  function fill(node,color){node.setAttribute('fill',color[0]==='#'?color:'url(#'+color+')')}
  for(const node of svg.querySelectorAll('[data-material]')){
   const m=node.dataset.material
   if(key==='top'&&!studio&&m==='line'&&['#c5c1bf','#d1cdca','#828080','#747271','#626161'].includes(node.getAttribute('stroke')))node.setAttribute('stroke','#0a206e')
   if(m==='body'){
    let base=key==='side'?'silver':key==='top'?'plan':'nose'
    if(node.closest('[id*="mirror"],[id*="handle"],#hood-scoop,#scoop,#intake'))base='metal'
    fill(node,studio?base:'#112c9a')
   }
   if(m==='glass')fill(node,studio?'glassPaint':'#24303e')
   if(m==='rim'||m==='steel')fill(node,studio?'metal':'#c3c6cc')
   if(m==='red')fill(node,studio?'#66686d':'lens')
   if(m==='white')fill(node,studio?'metal':'prism')
   if(m==='tire'&&node.tagName==='circle')fill(node,studio?'tread':'#1b1b1e')
   if(node.closest('#grille,#side-duct')||m==='tire'&&node.closest('[id^="bumper"]')||m==='black'&&node.closest('#scoop,#intake'))fill(node,studio?'#151619':'mesh')
   if(m==='line'&&node.getAttribute('fill')==='none'&&!studio&&node.closest('#doors,#beltline,#sill,#arch-creases,#trunk,[id^="bumper"]'))node.setAttribute('stroke','#091952')
  }
  if(key==='side'&&studio){
   const group=svg.querySelector('#arch-creases')
   for(const d of ['M72 175 C74 138 101 103 137 108 C177 112 198 139 202 179L188 179V171 A52 52 0 0 0 84 171V175Z','M417 177 C420 141 444 110 480 108 C518 106 545 134 548 179L535 179V171 A52 52 0 0 0 431 171V177Z']){
    el('path',{d,fill:'url(#arch)',stroke:'none',opacity:.8},group)
   }
   el('path',{d:'M204 177Q302 166 403 172L204 180Z',fill:'url(#lip)',stroke:'none'},group)
   el('path',{d:'M188 182L431 179V194H188Z',fill:'url(#metal)',stroke:'none'},group)
  }
  if(key==='side'&&!studio){
   el('path',{d:'M569 110L584 110V113L573 113Z',fill:'url(#prism)',stroke:'none'},svg.querySelector('#tail-lamp'))
  }
  if(studio&&['front','rear'].includes(key)){
   grad('endShade','0:ffffff 49:cccccc 78:989898 90:585858 96:343434 100:222222',{x2:'100%',y2:'0%'})
   for(const n of svg.querySelectorAll('[id^="body-half"] path')){
    const shade=n.cloneNode(true);fill(shade,'endShade');shade.setAttribute('opacity','.23');n.after(shade)
   }
  }
  const img=new Image()
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg))
  await img.decode()
  ctx.imageSmoothingQuality='high';ctx.drawImage(img,left,top,width,height);left+=width+16
 }
 return c.toDataURL().split(',')[1]
}
;(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--disable-gpu']})
 try{const p=await b.newPage()
 for(const studio of [true,false]){
  const buf=await p.evaluate(render,{sources,views,studio})
  fs.writeFileSync(studio?'studio.png':'textures.png',Buffer.from(buf,'base64'))
 }}finally{await b.close()}
})()
