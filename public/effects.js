import * as T from 'three'

// Reuse one buffer per track. Marks follow road height and expire as the pool wraps.
export function driftEffects(track){
  const count=320,marks=new Float32Array(count*18),dots=new Float32Array(count*3)
  const geo=new T.BufferGeometry(),cloud=new T.BufferGeometry()
  const lines=new T.BufferAttribute(marks,3),points=new T.BufferAttribute(dots,3)
  geo.setAttribute('position',lines);cloud.setAttribute('position',points)
  const rubber=new T.Mesh(geo,new T.MeshBasicMaterial({color:0x201928,side:T.DoubleSide,transparent:true,opacity:.43,depthWrite:false}))
  const texture=document.createElement('canvas')
  texture.width=texture.height=48
  const ctx=texture.getContext('2d'),grad=ctx.createRadialGradient(24,24,2,24,24,24)
  grad.addColorStop(0,'#ffffffba');grad.addColorStop(1,'#ffffff00')
  ctx.fillStyle=grad;ctx.fillRect(0,0,48,48)
  const smoke=new T.Points(cloud,new T.PointsMaterial({map:new T.CanvasTexture(texture),size:1.15,transparent:true,opacity:.57,depthWrite:false}))
  smoke.frustumCulled=rubber.frustumCulled=false
  const slots=Array.from({length:count},()=>({life:0})),previous=new Map()
  let cursor=0,elapsed=0,last
  track.scene.add(rubber,smoke)
  return race=>{
    if(last!==race){
      previous.clear();marks.fill(0);dots.fill(-1000);cursor=0;elapsed=0
      for(const slot of slots)slot.life=0
      lines.needsUpdate=points.needsUpdate=true
      last=race
    }
    smoke.visible=rubber.visible=!!race
    if(!race)return
    const dt=race.elapsed-elapsed
    elapsed=race.elapsed
    if(!dt)return
    for(let i=0;i<count;i++){
      const slot=slots[i]
      if(slot.life<=0)continue
      slot.life-=dt
      dots[3*i+1]=slot.life>0?dots[3*i+1]+dt*1.3:-1000
    }
    for(const c of race.cars){
      if(!c.drift||c.z||c.finished){previous.delete(c);continue}
      const d=c.d-(race.kart?.85:1.44)
      const old=previous.get(c)
      if(old&&d-old.d<.23)continue
      previous.set(c,{d,x:c.x})
      if(!old)continue
      for(const offset of [-.82,.82]){
        const edge=(s,x,dx)=>track.at(s,x+offset+dx)
        const a=edge(d,c.x,-.11),b=edge(d,c.x,.11),l=edge(old.d,old.x,-.11),m=edge(old.d,old.x,.11)
        ;[a,b,l,m].forEach(p=>p.y+=.054)
        ;[a,b,l,b,l,m].forEach((p,i)=>p.toArray(marks,cursor*18+i*3))
        a.y+=.12;a.toArray(dots,cursor*3);slots[cursor].life=.55
        cursor=(cursor+1)%count
        lines.needsUpdate=true
      }
    }
    points.needsUpdate=true
  }
}
