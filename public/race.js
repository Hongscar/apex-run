export const step=1/120
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
export function createRace(people,kart,limit,bots=0){
  const drivers=[...people]
  for(let i=0;i<bots;i++)drivers.push({id:11+i,name:['NOVA','LYNX','RIFT'][i],bot:true,color:['#64cfff','#ffe542','#ff5abd'][i]})
  return {kart,limit,elapsed:0,count:3,end:null,done:false,cars:drivers.map((driver,i)=>({
    ...driver,d:-Math.floor(i/2)*6,x:drivers.length===1?0:(i%2?2:-2),v:0,vx:0,steer:0,energy:100,
    z:0,vz:0,top:0,passes:0,hit:0,uses:0,pads:0,rank:i+1,finished:null,
    impact:0,boost:0,charge:0,passTime:-5,near:false
  }))}
}
export function order(r){
  return [...r.cars].sort((a,b)=>(a.finished??Infinity)-(b.finished??Infinity)||b.d-a.d||a.id-b.id)
}
function bump(c){
  if(c.impact<=0){c.hit++;c.impact=.5}
}
function bot(c,r){
  const lane=Math.sin(c.id*17+r.elapsed*.67)*3.8
  // Finish a burst before recharging. A single threshold would toggle every few ticks.
  const nitro=c.nitro?c.energy>16:c.energy>62&&Math.cos(c.id+r.elapsed*.8)>.4
  return {gas:true,steer:clamp((lane-c.x)*.18-c.vx*.06,-1,1),nitro}
}
function drive(c,t,r,input,h){
  if(c.finished!==null)return
  if(!Number.isFinite(c.d+c.x+c.z+c.v+c.vx+c.vz+c.steer)){
    Object.assign(c,{d:Number.isFinite(c.d)?c.d:0,x:0,v:0,vx:0,z:0,vz:0,steer:0})
  }
  const k=r.kart
  const u=c.bot?bot(c,r):input||{}
  const vMax=(k?48:83)*(c.bot?.86+(c.id-11)*.045:1)
  c.impact=Math.max(0,c.impact-h)
  c.boost=Math.max(0,c.boost-h)
  c.brake=!!u.brake
  const nitro=!!u.nitro&&!c.brake&&c.energy>0&&!c.empty
  if(nitro&&!c.nitro)c.uses++
  c.nitro=nitro
  c.energy=clamp(c.energy+(nitro?-26:5)*h,0,100)
  if(c.energy===0)c.empty=true
  if(!u.nitro||c.energy>=25)c.empty=false
  c.steer+=((u.steer||0)-c.steer)*(k?12:9)*h
  const drifting=c.v>(k?11:24)&&Math.abs(c.steer)>(k?.4:.58)&&(c.brake||u.drift||k&&Math.abs(c.steer)>.8)
  if(drifting)c.charge+=h
  else{
    if(k&&c.charge>.28)c.boost=Math.max(c.boost,Math.min(1.8,c.charge*1.5))
    c.charge=0
  }
  c.drift=drifting
  const powered=nitro||c.boost>0
  const throttle=u.gas||powered
  const thrust=k?17:13
  const accel=c.brake?(drifting?-9:-29):throttle?thrust*(1-.91*(c.v/vMax)**2)+(powered?12:0):-3-c.v*.071
  c.v=clamp(c.v+accel*h,0,vMax*(powered?1.32:1.12))
  c.top=Math.max(c.top,c.v)
  // Signed curvature, measured over a short section to avoid noise from the mesh.
  const a=t.at(c.d-5),b=t.at(c.d),e=t.at(c.d+5)
  const curve=((b.x-a.x)*(e.z-b.z)-(b.z-a.z)*(e.x-b.x))/125
  const slip=clamp(-curve*c.v*c.v*(k?.112:.075),-11,11)
  const steering=c.steer*Math.min(c.v*.58,k?14:17)/(1+c.v/vMax*.32)
  const grip=drifting?3.5:k?10:7
  c.vx+=(steering+slip-c.vx)*grip*h
  c.x+=c.vx*h
  const edge=t.half-1.1
  if(Math.abs(c.x)>edge){
    c.x=Math.sign(c.x)*(edge-.12)
    c.vx*=-.55
    if(c.impact<=0){c.v*=k?.78:.7;bump(c)}
  }
  const last=c.d
  c.d+=c.v*h*clamp(1+c.x*curve-.08*Math.abs(c.steer),.75,1.18)
  const across=o=>last<o.d&&c.d>=o.d&&Math.abs(c.x-o.x)<=o.w/2
  if(c.z>0||c.vz>0){
    c.vz-=16*h
    c.z=Math.max(0,c.z+c.vz*h)
    if(!c.z)c.vz=0
  }
  if(t.pads.some(across)&&!c.z){c.boost=1.6;c.pads++}
  if(t.obstacles.some(across)&&c.z<.7){bump(c);c.v*=.6;c.vx+=c.x>0?8:-8}
  for(const ramp of t.jumps){
    if(c.d>=ramp.d-9&&c.d<ramp.d&&Math.abs(c.x-ramp.x)<=ramp.w/2)c.z=(c.d-ramp.d+9)*1.2/9
    if(across(ramp)){c.z=1.2;c.vz=c.v*.155}
  }
  if(!Number.isFinite(c.d+c.x+c.z+c.v+c.vx)){
    Object.assign(c,{d:Number.isFinite(last)?last:0,x:0,v:0,vx:0,z:0,vz:0,steer:0})
  }
  if(c.d>=t.length){
    c.finished=r.elapsed+h*(t.length-last)/(c.d-last)
    c.d=t.length;c.v=0;c.nitro=false;c.drift=false
  }
}
function collision(a,b,t,kart){
  if(a.finished!==null||b.finished!==null||Math.abs(a.z-b.z)>1.2)return
  const dx=b.x-a.x,dz=b.d-a.d,wide=2.05,long=kart?2.65:4.55
  if(Math.abs(dx)>=wide||Math.abs(dz)>=long)return
  if(a.impact===0&&b.impact===0){bump(a);bump(b)}
  const edge=t.half-1.09
  if(Math.abs(dx)/wide>Math.abs(dz)/long){
    const side=Math.sign(dx)||1, push=(wide-Math.abs(dx))*.51
    a.x=clamp(a.x-push*side,-edge,edge)
    b.x=clamp(b.x+push*side,-edge,edge)
    a.vx=-side*(kart?6:4);b.vx=-a.vx
  }else{
    const [front,back]=dz>0?[b,a]:[a,b]
    back.d=front.d-long
    const dv=Math.max(0,back.v-front.v)
    front.v+=dv*.48;back.v=Math.max(0,back.v-dv*.85)
  }
}
export function tick(r,t,inputs){
  if(r.done)return
  if(r.count>0){r.count=r.count-step>1e-9?r.count-step:0;return}
  const h=r.end===null?step:Math.min(step,r.end-r.elapsed)
  const cars=r.cars
  for(const c of cars)drive(c,t,r,inputs[c.id],h)
  for(let i=0;i<cars.length;i++)for(let j=i+1;j<cars.length;j++)collision(cars[i],cars[j],t,r.kart)
  r.elapsed+=h
  const sorted=order(r)
  sorted.forEach((c,i)=>{
    if(r.elapsed>1&&c.rank>i+1){c.passes+=c.rank-i-1;c.passTime=r.elapsed}
    c.rank=i+1
  })
  if(r.end===null&&sorted[0].finished!==null)r.end=sorted[0].finished+r.limit
  r.done=sorted.every(c=>c.finished!==null)||r.end!==null&&r.elapsed>=r.end
}
export const clock=s=>s==null?'—':String(Math.floor(s/60)).padStart(2,'0')+':'+(Math.floor(s*1000)%60000/1000).toFixed(3).padStart(6,'0')
