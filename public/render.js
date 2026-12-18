import * as T from 'three'
import {vehicle} from './vehicles.js'
import {makeTrack} from './track.js'
import {drawHUD} from './hud.js'
import {driftEffects} from './effects.js'
const renderer=new T.WebGLRenderer({canvas:document.querySelector('#world'),antialias:true,powerPreference:'high-performance'})
const ctx=document.querySelector('#hud').getContext('2d')
renderer.setScissorTest(true)
renderer.shadowMap.type=T.PCFShadowMap
const tracks=[],cameras=[],cars=new Map()
let t,current,ratio=0,W,H,auto=1
export function circuit(kart){
  if(t&&current!==kart)for(const {group} of cars.values())group.removeFromParent()
  current=kart
  t=tracks[+kart]??=makeTrack(kart)
  t.effects??=driftEffects(t)
  return t
}
export function adapt(fps,num){
  auto=Math.max(.54,Math.min(1.45,auto+(fps<(num>4?30:52)?-.13:fps>58?.05:0)))
}
function shadowTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const b=c.getContext('2d'),grad=b.createRadialGradient(64,64,8,64,64,64)
  grad.addColorStop(0,'#000c');grad.addColorStop(.62,'#0009');grad.addColorStop(1,'#0000')
  b.fillStyle=grad;b.fillRect(0,0,128,128)
  return new T.CanvasTexture(c)
}
const shadowMap=shadowTexture()
function getCar(color,id){
  const key=current+color+id
  if(!cars.has(key)){
    const group=new T.Group(),detail=vehicle(current,color),low=vehicle(current,color,true)
    const shadow=new T.Mesh(new T.PlaneGeometry(3.7,current?4.8:7.3),new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}))
    shadow.rotation.x=-Math.PI/2;shadow.position.y=.045
    group.add(shadow,detail,low)
    cars.set(key,{group,detail,low})
  }
  const obj=cars.get(key)
  if(!obj.group.parent)t.scene.add(obj.group)
  return obj
}
function place(c,time){
  const obj=getCar(c.color,c.id),p=t.at(c.d,c.x),dir=t.at(c.d+1,c.x).sub(t.at(c.d-1,c.x)).normalize()
  obj.group.visible=true
  obj.group.position.copy(p)
  obj.group.rotation.set(Math.asin(dir.y),Math.atan2(-dir.x,-dir.z),0,'YXZ')
  for(const model of [obj.detail,obj.low]){
    model.position.y=c.z+.025
    model.rotation.y=-Math.atan2(c.vx,Math.max(14,c.v))*(c.drift?1.35:.74)
    model.userData.animate({...c,speed:c.v,time,nitro:c.nitro||c.boost>0})
  }
  return obj
}
export function layout(n,w,h){
  const cols=n===1?1:n<=4?2:n<=9?3:5,rows=Math.ceil(n/cols)
  return Array.from({length:n},(_,i)=>{
    const col=i%cols,row=Math.floor(i/cols)
    if(n===3)return i===0?{x:0,y:0,w:w/2,h}:{x:w/2,y:(i-1)*h/2,w:w/2,h:h/2}
    return {x:col*w/cols,y:row*h/rows,w:w/cols,h:h/rows}
  })
}
function chase(camera,c,r,aspect){
  const zoom=aspect<1?1.65:aspect<1.4?1.18:1
  const behind=(c.near?5.1:7.6)*zoom*(current?.88:1)
  const shake=Math.max(0,c.impact-.27)
  const trailing=t.at(c.d-behind,c.x-c.vx*.086)
  trailing.y+=(c.near?2:3.18)+c.z*.64+Math.random()*shake*.44-(c.brake?.17:0)
  const ahead=t.at(c.d+10,c.x+c.vx*.14)
  ahead.y+=1.35+c.z*.38
  // Smooth only lateral movement so the camera stays close through fast bends.
  const previous=camera.userData
  if(previous.car===c&&previous.near===c.near){
    const gain=1-Math.exp(-10*Math.max(0,r.elapsed-previous.at))
    previous.lateral+=(c.vx-previous.lateral)*gain
    const smooth=t.at(c.d-behind,c.x-previous.lateral*.086)
    trailing.x=smooth.x;trailing.z=smooth.z
  }else previous.lateral=c.vx
  Object.assign(previous,{at:r.elapsed,car:c,near:c.near})
  camera.position.copy(trailing)
  camera.fov=(aspect<1?61:53)+Math.min(12,c.v/7)+(c.nitro?6:0)
  if(c.finished!==null){
    const angle=Math.min(2.55,(r.elapsed-c.finished)*.72)
    camera.position.copy(t.at(c.d-6*Math.cos(angle),c.x+Math.sin(angle)*5))
    camera.position.y+=2
    ahead.copy(t.at(c.d,c.x));ahead.y+=.79
    camera.fov=42
  }
  camera.lookAt(ahead)
}
export function render(r,time,quality,best,online){
  const humans=r?.cars.filter(c=>!c.bot)||[null],n=humans.length
  const pr=quality==='auto'?Math.min(devicePixelRatio,auto,n>4?.87:1.45):quality==='low'?.68:Math.min(2,devicePixelRatio)
  if(W!==innerWidth||H!==innerHeight||ratio!==pr){
    W=innerWidth;H=innerHeight;ratio=pr
    renderer.setPixelRatio(pr);renderer.setSize(W,H,false)
    const hd=Math.min(1.75,devicePixelRatio)
    ctx.canvas.width=W*hd;ctx.canvas.height=H*hd
    ctx.setTransform(hd,0,0,hd,0,0)
  }
  renderer.shadowMap.enabled=n<=2&&quality!=='low'&&ratio>.8
  ctx.clearRect(0,0,W,H)
  t.effects(r)
  if([5,7,8].includes(n)){
    // Incomplete grids share a compact leaderboard in the unused cells.
    const row=n===5?2:3,free=row*3-n
    const x=W-free*W/3,y=H-H/row
    ctx.fillStyle='#0a0b1a';ctx.fillRect(x,y,W-x,H-y)
    const size=Math.min((H-y)/(n+2)*.76,W/54)
    ctx.font=size+'px Race';ctx.fillStyle='#c2ff30'
    ctx.fillText('APEX RUN    /    LIVE',x+20,y+size*1.45)
    for(const car of humans){
      const line=y+size*(1.47+car.rank*1.26)
      ctx.fillStyle=car.color
      ctx.fillText(car.rank+'    P'+car.id+'   '+car.name,x+20,line,(W-x)*.63)
      ctx.fillText(Math.max(0,Math.floor(car.d/t.length*100))+'%',W-4*size,line)
    }
  }
  for(const {group} of cars.values())group.visible=false
  const d=current?2330:5110
  const models=(r?.cars||[{color:current?'#963bff':'#ff4714',d,x:0,z:0,v:0,vx:0}]).map(c=>place(c,time))
  const screens=layout(n,W,H)
  for(let i=0;i<n;i++){
    const c=humans[i],view=screens[i],{x,y,w,h}=view
    const cam=cameras[i]??=new T.PerspectiveCamera(50,w/h,.12,1600)
    cam.aspect=w/h
    cam.clearViewOffset()
    if(r){
      chase(cam,c,r,w/h)
      if(n>1){ctx.strokeStyle="#080716";ctx.lineWidth=3;ctx.strokeRect(x,y,w,h)}
      drawHUD(ctx,view,c,r,t,time,best(c),!c.id||online.some(p=>p.id===c.id))
    }else{
      const turn=Math.sin(time*.27)*.52
      cam.position.copy(t.at(d+(current?4:5)-turn,(current?3.35:4)+turn))
      cam.position.y+=(current?1.28:1.45)+Math.cos(time*.42)*.19
      const target=t.at(d)
      target.y+=current?.78:.8
      cam.lookAt(target)
      cam.fov=Math.max(37,66/cam.aspect)
      cam.setViewOffset(w,h,-w*.093,h*.012,w,h)
    }
    cam.updateProjectionMatrix()
    models.forEach(({detail,low,group},j)=>{
      const other=r&&j!==i
      group.visible=!other||!r.cars[j].finished&&r.cars[j].d>=c.d-2.3&&group.position.distanceToSquared(cam.position)<40000
      low.visible=other&&(n>2||group.position.distanceToSquared(cam.position)>28**2)
      detail.visible=!low.visible
    })
    t.update(time,cam)
    renderer.setViewport(x,H-y-h,w,h)
    renderer.setScissor(x,H-y-h,w,h)
    renderer.render(t.scene,cam)
  }
}
