import * as T from 'three'

const V = T.Vector3, tau = Math.PI * 2
const plus = (p,x,y,z) => new V(p.x+x,p.y+y,p.z+z)

function canvasMap(width,height,draw) {
  const canvas = document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  draw(canvas.getContext('2d'),width,height)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

// Equirectangular sky doubles as a reflection probe for metal and glass.
function panorama(kart,rnd) {
  const tex=canvasMap(2048,1024,(c,w,h)=>{
    const sky=c.createLinearGradient(0,0,0,h)
    const palette=kart?
      ['#1351d7','#168efa','#4cc6ff','#b5f7ff','#f4feff','#7ebdc8','#59c68b']:
      ['#0a1040','#33277f','#9362ad','#ff908b','#ffcd9b','#583f76','#1b162f']
    ;[0,.3,.4,.472,.50,.524,1].forEach((y,i)=>sky.addColorStop(y,palette[i]))
    c.fillStyle=sky
    c.fillRect(0,0,w,h)
    for(let i=0;i<(kart?52:160);i++){
      const x=rnd()*w, y=495-rnd()**1.8*205, size=8+rnd()*25
      c.fillStyle=kart?'rgba(255,255,255,.87)':rnd()<.5?'rgba(145,67,153,.13)':'rgba(255,187,150,.32)'
      c.beginPath()
      for(let j=0;j<7;j++){
        const r=size*(.2+rnd()*.8)
        const X=x+(j-3)*size*(kart?.6:1.2)
        c.moveTo(X,y)
        c.ellipse(X,y-r*(kart?.62:.1),kart?r:r*2,r*(kart?.9:.085),0,0,tau)
      }
      c.fill()
    }
    const sun=(x,y,r)=>{
      const grad=c.createRadialGradient(x,y,0,x,y,r*6)
      grad.addColorStop(0,'#ffffff')
      grad.addColorStop(.18,kart?'#fffedb':'#ffc456')
      grad.addColorStop(.45,kart?'#ffffff55':'#ff8a305a')
      grad.addColorStop(1,'#ffab6200')
      c.fillStyle=grad
      c.fillRect(0,0,w,h/2)
      c.fillStyle='#ffffe1'
      c.beginPath()
      c.arc(x,y,r,0,tau)
      c.fill()
    }
    sun(w*5/6,473,24)
    // Bright horizon strips give clear edges in bodywork.
    c.fillStyle='#ffefda'
    for(const x of [128,680,1300]) c.fillRect(x,535,320,24)
  })
  tex.mapping=T.EquirectangularReflectionMapping
  return tex
}

function ribbon(at,start,end,width,left,height,material,repeat=20) {
  const pos=[],uv=[],idx=[]
  const rows=Math.ceil((end-start)/2)
  for(let i=0;i<=rows;i++){
    const d=start+(end-start)*i/rows
    for(let j=0;j<2;j++){
      const p=at(d,left+width*j)
      pos.push(p.x,p.y+(typeof height==='function'?height(d):height),p.z)
      uv.push(j,(d-start)/repeat)
    }
    const a=i*2
    if(i) idx.push(a-2,a-1,a,a,a-1,a+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,material)
  mesh.receiveShadow=true
  return mesh
}

function asphalt(kart,rnd) {
  const map=canvasMap(1024,1024,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0)
    ;(kart?['#ac6574','#fcaf76','#fff1a2','#fcaf76','#ac6574']:
      ['#222039','#4c4760','#615268','#4c4760','#222039']).forEach((color,i)=>g.addColorStop(i/4,color))
    c.fillStyle=g
    c.fillRect(0,0,w,h)
    for(let i=0;i<140000;i++){
      c.fillStyle=i%2?'#ffebd415':kart?'#1509230e':'#1509231b'
      c.fillRect(rnd()*w,rnd()*h,rnd()*3+1,rnd()*3+1)
    }
    for(let i=0;i<480;i++){
      c.fillStyle='#2818320b'
      c.fillRect(rnd()*w,rnd()*h,1+rnd()*12,20+rnd()*300)
    }
    for(let s of [0,1]){
      c.save()
      if(s){ c.translate(w,0);c.scale(-1,1) }
      if(!kart){
        const rail=c.createLinearGradient(0,0,220,0)
        rail.addColorStop(0,s?'#33dcff9c':'#ff227399')
        rail.addColorStop(1,'#00000000')
        c.fillStyle=rail
        c.fillRect(0,0,220,h)
      }
      for(let j=0;j<8;j++){
        c.fillStyle=kart?['#ff5275','#fffbdb','#06b9eb','#fffbdb'][j%4]:j%2?'#ffecc7':'#ec4068'
        c.fillRect(0,j*128,41,128)
      }
      c.fillStyle='#fffbe3'
      c.fillRect(48,0,9,h)
      for(let j=0;j<2;j++) c.fillRect(283,j*512,10,160)
      c.fillStyle=kart?'#ff6b57':'#ffbf50'
      c.fillRect(504,0,5,h)
      c.restore()
    }
  })
  map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  return new T.MeshPhongMaterial({map,specular:kart?0x774533:0xc498af,shininess:28})
}

// Pack nearby props into one opaque mesh per road sector, with vertex colours
// and baked directional shading. Keep curved road geometry separate for specular light.
function sector(scene){
  const positions=[],colors=[]
  let tint=new T.Color()
  function face(a,b,c,d,color,light=1){
    tint.set(color).multiplyScalar(light)
    const n=d?6:3
    for(let i=0;i<n;i++){
      const p=i===0||i===3?a:i===1?b:i===5?d:c
      positions.push(p.x,p.y,p.z)
      colors.push(tint.r,tint.g,tint.b)
    }
  }
  function bar(a,b,width,color,depth=width){
    const axis=b.clone().sub(a).normalize()
    const u=new V().crossVectors(axis,Math.abs(axis.y)>.99?new V(0,0,1):new V(0,1,0)).normalize().multiplyScalar(width*.5)
    const v=new V().crossVectors(u,axis).normalize().multiplyScalar(depth*.5)
    const ring=p=>[p.clone().sub(u).sub(v),p.clone().add(u).sub(v),p.clone().add(u).add(v),p.clone().sub(u).add(v)]
    const P=ring(a),Q=ring(b)
    face(...P,color,.7)
    face(...Q,color,1.16)
    for(let j=0;j<4;j++){
      const k=(j+1)%4
      face(P[j],Q[j],Q[k],P[k],color,[.48,.82,1.14,.64][j])
    }
  }
  function pillar(p,h,w,color,depth=w){bar(p,plus(p,0,h,0),w,color,depth)}
  function ball(p,r,h,color,n=7){
    let prev
    for(let i=0;i<=4;i++){
      const a=Math.PI*(i/4-.5),ring=[]
      for(let j=0;j<n;j++){
        const b=tau*j/n
        ring.push(plus(p,r*Math.cos(a)*Math.cos(b),h*Math.sin(a),r*Math.cos(a)*Math.sin(b)))
      }
      if(prev)for(let j=0;j<n;j++){
        const k=(j+1)%n
        face(prev[j],ring[j],ring[k],prev[k],color,.31+i*.18+Math.cos(tau*j/n)*.16)
      }
      prev=ring
    }
  }
  function flush(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
    scene.add(mesh)
    return mesh
  }
  return {face,bar,pillar,ball,flush}
}

function water(kart){
  const material=new T.ShaderMaterial({
    uniforms:{t:{value:0},base:{value:new T.Color(kart?0x11bce8:0x534389)},haze:{value:new T.Color(kart?0xc5faff:0xffb393)}},
    vertexShader:`varying vec3 pos;
    void main(){
      pos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`,
    fragmentShader:`varying vec3 pos;
    uniform float t;
    uniform vec3 base, haze;
    void main(){
      vec3 dir=normalize(pos-cameraPosition);
      vec2 p=pos.xz;
      float waves=sin(1.3*p.x+sin(3.4*p.y)+t)*sin(4.2*p.y+sin(2.*p.x)+1.6*t);
      float glow=pow(max(dot(normalize(dir.xz),vec2(-.5,.866))+.046*waves,0.),95.);
      vec3 sea=mix(base,haze,.25+.19*waves)+glow*haze;
      gl_FragColor=vec4(mix(sea,haze,smoothstep(120.,760.,distance(pos,cameraPosition))),1.);
      #include <colorspace_fragment>
    }`
  })
  const mesh=new T.Mesh(new T.PlaneGeometry(2000,2000),material)
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=-10
  return mesh
}

const rainbow=['#ff4075','#ff8631','#ffea28','#5ee64a','#11cdef','#6279ff','#b044fa']
function tree(batch,p,kart,rnd,fruit) {
  const {pillar,bar,ball,face}=batch
  const h=(kart?4:7)+rnd()*4
  const top=plus(p,0,h,0)
  if(kart){
    pillar(plus(p,0,-3,0),h+3,1,'#a34c37')
    ball(top,3.6,3.4,rnd()<.5?'#6ed928':'#29bd62')
    for(let j=0;j<6;j++)fruit.push(plus(top,3.3*Math.sin(j),-.6+rnd()*2,3.3*Math.cos(j)))
    return
  }
  bar(plus(p,rnd()*2,-1.1,0),top,.42,'#472741')
  for(let j=0;j<11;j++){
    const a=j*2.4,s=Math.sin(a),c=Math.cos(a),r=3+rnd()*2,l=rnd()*4-2
    let last=top
    for(let k=1;k<=5;k++){
      const u=k/5,next=plus(top,u*s*r,6.4*u*(1-u)+u*l,u*c*r)
      const w=.47*Math.sin(u*3)
      for(let sign of [-1,1]){
        const edge=plus(next,w*c*sign,-.32,-w*s*sign)
        const prior=plus(last,w*c*sign*.85,-.33,-w*s*sign*.85)
        face(last,next,edge,prior,j%2?'#1d3550':'#352540',sign===1?1.1:.75)
      }
      last=next
    }
  }
}

function orchard(scene,fruit) {
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(.76,0),
    new T.MeshLambertMaterial({flatShading:true}),fruit.length)
  const transform=new T.Matrix4()
  fruit.forEach((p,i)=>{
    mesh.setMatrixAt(i,transform.makeTranslation(p.x,p.y,p.z))
    mesh.setColorAt(i,new T.Color(i%2?'#ff4055':'#ffab27'))
  })
  scene.add(mesh)
  return mesh
}

function cornerSigns(batch,at,d,half,kart){
  // Place the signs on the outside shoulder before a sharp bend.
  const a=at(d-24),b=at(d),c=at(d+24)
  const bend=((b.x-a.x)*(c.z-b.z)-(b.z-a.z)*(c.x-b.x))/24**2
  if(Math.abs(bend)<(kart?.28:.135))return
  const s=Math.sign(bend)
  const base=at(d,-s*(half+1.5))
  const normal=at(d+1).sub(at(d-1)).normalize()
  const tangent=new V(-normal.z,0,normal.x).multiplyScalar(s)
  const point=(x,y,front=.0)=>base.clone().addScaledVector(tangent,x).addScaledVector(normal,-front).add(new V(0,y,0))
  batch.pillar(base,1.9,.17,'#364474')
  batch.face(point(-1,1.6),point(-1,3.6),point(1,3.6),point(1,1.6),kart?'#963ceb':'#252042')
  for(const dy of [-1,1]){
    batch.face(point(-.78,2.6+dy*.82,.03),point(.03,2.6+dy*.82,.03),
      point(.84,2.6,.03),point(.05,2.6,.03),kart?'#fffe70':'#ffac4c')
  }
}

function features(scene,at,kart,length,half,pads,jumps,obstacles,rnd) {
  const batch=sector(scene), {bar,pillar,face,ball}=batch
  const up=(d,x,h)=>at(d,x).add(new V(0,h,0))
  for(let i=-half;i<half;i++)for(let j=0;j<3;j++){
    face(up(j,i,.04),up(j,i+1,.04),up(j+1,i+1,.04),up(j+1,i,.04),(i+j)%2?'#181631':'#ffffff')
  }
  for(const s of [-1,1]){
    pillar(at(3,s*half),8,.85,kart?'#fc426e':'#242340')
    pillar(up(3,s*(half-.46),.1),7,.13,kart?'#ffe74c':'#ff4889')
  }
  const banner=canvasMap(1024,128,(c,w,h)=>{
    c.fillStyle=kart?'#f7386e':'#151329'
    c.fillRect(0,0,w,h)
    c.font='italic 900 91px sans-serif'
    c.textAlign='center'
    c.fillStyle='#fff'
    c.fillText('APEX  RUN',512,96)
    for(let i=0;i<6;i++) for(let j=0;j<4;j++) if((i+j)%2){
      c.fillRect(i*32,j*32,32,32)
      c.fillRect(w-i*32-32,j*32,32,32)
    }
  })
  const sign=new T.Mesh(new T.BoxGeometry(half*2+1,2.4,.68),new T.MeshBasicMaterial({map:banner}))
  sign.position.copy(up(3,0,8.3))
  scene.add(sign)
  if(kart){
    for(const {d,x,w} of pads){
      const a=w/2
      face(up(d-4,x-a,.04),up(d+4,x-a,.04),up(d+4,x+a,.04),up(d-4,x+a,.04),'#08ddfc')
      for(let i=-3;i<=2;i+=2)for(const s of [-1,1]){
        face(up(d+i,x+s*a,.07),up(d+i+1,x,.07),up(d+i+2,x,.07),up(d+i+1,x+s*a,.07),'#fffdee')
      }
    }
    for(const {d,x,w} of jumps){
      scene.add(ribbon(at,d-9,d,w,x-w/2,t=>.025+1.2*(1+(t-d)/9),new T.MeshBasicMaterial({color:'#f54b67'})))
      for(let i=0;i<9;i++) bar(up(d-i,x-w/2,1.25-i*1.2/9),up(d-i,x+w/2,1.25-i*1.2/9),.14,'#fffb4b')
    }
    for(const {d,x,w} of obstacles){
      for(let i=0;i<6;i++) {
        const cone=(j,y)=>up(d+.5*w*(1-y)*Math.sin(j*tau/6),x+.5*w*(1-y)*Math.cos(j*tau/6),y*1.9)
        for(const [a,b,col] of [[0,.36,'#ff462a'],[.36,.63,'#ffffff'],[.63,1,'#ff462a']])
          face(cone(i,a),cone(i+1,a),cone(i+1,b),cone(i,b),col,.83+.17*Math.sin(i))
      }
    }
    for(const d of [102,655,1300,1840,length-146]){
      const point=(a,r)=>up(d,r*Math.cos(a),r*Math.sin(a))
      rainbow.forEach((col,j)=>{
        const r=40-j*1.45
        for(let i=0;i<48;i++){
          const a=i*Math.PI/48,b=(i+1)*Math.PI/48
          face(point(a,r),point(b,r),point(b,r-1.48),point(a,r-1.48),col)
        }
      })
    }
    for(let i=0;i<19;i++){
      const p=at(i*119, (i%2?1:-1)*(32+50*rnd()))
      p.y+=26+rnd()*36
      ball(p,7,9,rainbow[i%7],10)
      pillar(plus(p,0,-13,0),2,3,'#ad5342')
      for(let s of [-1,1])bar(plus(p,s*1.45,-11,0),plus(p,s*3,-7,0),.16,'#603042')
      ball(plus(p,0,-2,0),7.3,3,'#fffddc',10)
    }
    for(const d of [352,855,2113]){
      const p=at(d,58)
      ball(p,37,24,'#158487',13)
      ball(plus(p,0,18,0),28,10,'#7fdf3c',12)
      for(let j=-6;j<=6;j++){
        const end=at(d+j*2.5,21)
        end.y=-9
        bar(plus(end,0,31,0),end,3,j%2?'#bbf9ff':'#65e4ff',3)
        ball(end,4,3,'#ffffff')
        ball(plus(end,0,31,0),3,1.5,'#baf7ff')
      }
    }
  }else{
    // Clusters to the east keep the western ocean horizon open.
    for(let j=0;j<108;j++){
      const d=j%2?rnd()*560:length-rnd()*440
      const p=at(d,85+rnd()*300)
      p.y=-12
      const h=30+rnd()**2*148,w=10+rnd()*22
      pillar(p,h,w,'#342653')
      if(j%3===0)pillar(plus(p,0,h,0),14,.84,'#ffae88')
      pillar(plus(p,0,h,0),.7,w+.2,j%2?'#fa66bb':'#ffbd6c')
      for(let k=13;k<h-2;k+=5){
        const color=rnd()<.35?'#ff9260':'#5d5995'
        bar(plus(p,-w/2,k,w/2),plus(p,-w/2,k,-w/2),1,color)
        bar(plus(p,-w/2,k,w/2),plus(p,w/2,k,w/2),1,color)
      }
    }
    for(const d of [192,376,3150,3280]){
      bar(up(d,-half-1,27),up(d,half+1,27),2.4,'#9d375c')
      for(const s of [-1,1]){
        const x=s*(half+1)
        pillar(up(d,x,-22),60,1.9,'#a33b5c')
        pillar(up(d,x-s,1),37,.19,'#ffae72')
        for(let i=-5;i<=5;i++)if(i)
          bar(up(d,x,39-Math.abs(i)*2),up(d+i*16,x,0),.17,'#ffc7aa')
      }
    }
  }
  batch.flush()
}

export function makeTrack(kart){
  const scene=new T.Scene(), length=kart?2400:5200, half=kart?8:10
  let seed=1949
  const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  const pads=kart?[60,308,506,741,1076,1270,1580,1940,2190].map((d,i)=>({d,x:[0,-4,4][i%3],w:6})):[]
  const jumps=kart?[151,790,1674,2220].map((d,i)=>({d,x:[0,-3,3,0][i],w:9})):[]
  const obstacles=kart?[241,399,683,968,1140,1345,1530,1815,2042].map((d,i)=>({d,x:i%2?-2.5:2.5,w:1.8})):[]
  const controls=kart?
    [[0,0],[0,-170],[120,-300],[248,-241],[334,-329],[430,-478],[590,-450],
      [640,-323],[541,-220],[480,-137],[610,-37],[830,13],[879,206],[761,276],
      [668,430],[472,483],[375,390],[368,209],[255,159],[100,282],[0,216],[0,110]]:
    [[0,0],[0,-180],[38,-350],[210,-413],[355,-380],[492,-463],[698,-472],
    [813,-315],[761,-152],[503,-60],[412,66],[488,185],[750,195],[813,353],[688,532],
    [492,535],[328,358],[199,378],[50,478],[0,309],[0,129]]
  const path=new T.CatmullRomCurve3(controls.map(([x,z])=>new V(x,0,z)),true)
  path.arcLengthDivisions=4096
  const scale=length/path.getLength()
  const samples=[]
  for(let i=0;i<length;i++){
    const u=i/length,p=path.getPointAt(u).multiplyScalar(scale)
    p.y=(kart?2.2:4.2)*(Math.sin(tau*3*u)+Math.sin(tau*5*u))
    samples.push(p)
  }
  function at(d,x=0){
    const t=((d%length)+length)%length,i=Math.floor(t)
    const p=samples[i].clone().lerp(samples[(i+1)%length],t-i)
    if(x){
      const a=samples[(i+length-1)%length],b=samples[(i+2)%length]
      const k=x/Math.hypot(b.x-a.x,b.z-a.z)
      p.x-=k*(b.z-a.z)
      p.z+=k*(b.x-a.x)
    }
    return p
  }
  scene.background=scene.environment=panorama(kart,rnd)
  scene.environmentIntensity=1.32
  scene.fog=new T.Fog(kart?0xbde8fa:0xd98e9f,55,kart?370:600)
  scene.add(new T.HemisphereLight(kart?0xf2ffff:0xffe0fc,kart?0xffc190:0xa586ba,1.72))
  const sun=new T.DirectionalLight(kart?0xfff6d6:0xffc58c,2.6)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  sun.shadow.normalBias=.015
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.2,far:100})
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun,sun.target)
  const sea=water(kart)
  scene.add(sea)
  scene.add(ribbon(at,0,length,2*half,-half,0,asphalt(kart,rnd)))
  const sectors=[]
  for(let start=0;start<length;start+=200){
    const batch=sector(scene),{bar,pillar,face,ball}=batch, fruit=[]
    const p=(d,x,y)=>at(d,x).add(new V(0,y,0))
    for(let d=start;d<start+200;d+=10){
      const tunnel=!kart&&d>=1950&&d<2250
      const bridge=!kart&&(d>=110&&d<470||d>=3060&&d<3370)
      if(tunnel){
        face(p(d,-half,10),p(d+10,-half,10),p(d+10,half,10),p(d,half,10),'#202043')
        bar(p(d,-half,9.8),p(d,half,9.8),.33,'#b4edff')
      }
      for(let s of [-1,1]){
        const x=half*s
        face(p(d,x,-2),p(d+10,x,-2),p(d+10,x,.83),p(d,x,.83),kart?rainbow[(d/10)%7]:'#292342')
        bar(p(d,x,.85),p(d+10,x,.85),.21,kart?'#fffce0':s>0?'#54f4ff':'#ff478a')
        if(d%40===0)pillar(p(d,x,-23),23,1.45,kart?'#b14a5b':'#473357')
        if(tunnel){
          face(p(d,x,0),p(d+10,x,0),p(d+10,x,10),p(d,x,10),'#262355')
          bar(p(d,x,4),p(d+10,x,4),.26,s>0?'#59e0ff':'#ff5081')
        }else if(kart||!bridge&&d%20===0){
          if(kart&&s===1&&[352,855,2113].some(f=>d>=f-65&&d<=f+25))continue
          if(kart||s===1||rnd()<.33){
            const anchor=p(d,x+s*((kart?8.6:6.5)+rnd()*3),-1.5)
            ball(anchor,kart?8:6,kart?4:2,kart?'#8dda37':'#874c68')
            tree(batch,anchor,kart,rnd,fruit)
          }
        }
        if(!kart&&!tunnel&&d%40===0){
          pillar(p(d,x,.6),7,.19,'#281c3b')
          bar(p(d,x,7.6),p(d,x-2.6*s,7.6),.24,'#ffe5ab')
        }
      }
      if(!tunnel&&d%20===10)cornerSigns(batch,at,d,half,kart)
      if(kart&&d%130===0){
        for(let s of [-1,1])pillar(p(d,s*half,0),10,.25,'#ff6040')
        const flag=x=>p(d,x,8+2*(x/half)**2)
        for(let x=-half;x<half;x++){
          bar(flag(x),flag(x+1),.06,'#fffad9')
          face(flag(x),flag(x+1),flag(x+.5).add(new V(0,-1.2,0)),null,rainbow[(x+half)%7])
        }
      }
    }
    sectors.push({mesh:batch.flush(),center:at(start+100),fruit:kart?orchard(scene,fruit):null})
  }
  features(scene,at,kart,length,half,pads,jumps,obstacles,rnd)
  function update(time,camera){
    const p=camera.position
    scene.backgroundRotation.y=.033*Math.sin(time*.032)
    scene.environmentRotation.y=scene.backgroundRotation.y
    sea.material.uniforms.t.value=time
    sea.position.x=p.x
    sea.position.z=p.z
    sun.position.copy(p).add(new V(-25,35,21))
    sun.target.position.copy(p)
    for(const sector of sectors){
      const dist=sector.center.distanceToSquared(p)
      sector.mesh.visible=dist<(scene.fog.far+125)**2
      if(sector.fruit)sector.fruit.visible=dist<300**2
    }
  }
  return {scene,length,half,at,pads,jumps,obstacles,update}
}
