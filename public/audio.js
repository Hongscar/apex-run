// A single mix for the common display. Oscillators and filtered noise are synthesized locally.
let ctx,fx,music,engine,motor,noise,prev={},note=0,next=0
export function unlock(){
  if(!window.AudioContext)return
  if(ctx){ctx.resume();return}
  ctx=new AudioContext()
  fx=ctx.createGain();music=ctx.createGain()
  fx.connect(ctx.destination);music.connect(ctx.destination)
  engine=ctx.createOscillator();engine.type='sawtooth'
  const filter=ctx.createBiquadFilter();filter.frequency.value=450
  motor=ctx.createGain();motor.gain.value=0
  engine.connect(filter).connect(motor).connect(fx);engine.start()
  noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate)
  const channel=noise.getChannelData(0)
  for(let i=0;i<channel.length;i++)channel[i]=Math.random()*2-1
}
function sound(f,d,amp,target=fx,end=f,delay=0){
  const start=ctx.currentTime+delay,osc=f?ctx.createOscillator():ctx.createBufferSource(),gain=ctx.createGain()
  if(f){osc.type='triangle';osc.frequency.setValueAtTime(f,start);osc.frequency.exponentialRampToValueAtTime(end,start+d)}
  else osc.buffer=noise
  gain.gain.setValueAtTime(amp,start)
  gain.gain.exponentialRampToValueAtTime(.0001,start+d)
  osc.connect(gain).connect(target);osc.start(start);osc.stop(start+d)
}
export function mix(r,phase,vol,bgm){
  if(!ctx)return
  fx.gain.value=vol/100;music.gain.value=bgm/100
  const now=ctx.currentTime,c=r?.cars[0],live=phase==='race'&&!c.finished
  const gear=Math.floor((c?.v||0)/15)
  motor.gain.setTargetAtTime(live?.11:0,now,.08)
  if(live)engine.frequency.setTargetAtTime(43+(c.v%15)*5+gear*7,now,.06)
  const count=Math.ceil(r?.count||0)
  if(prev.phase!==phase&&count)sound(65,1,.32,fx,200)
  if(count!==prev.count&&(live||phase==='countdown'))sound(count?554:1108,.47,.38)
  if(live){
    if(c.nitro&&!prev.nitro)sound(0,1,.23)
    if(c.hit>prev.hit){sound(0,.37,.4);sound(88,.35,.6,fx,24)}
    if(c.passes>prev.passes)sound(620,.38,.24,fx,1240)
    if(gear!==prev.gear)sound(120,.12,.25,fx,50)
    if((c.drift||c.brake)&&now>(prev.skid||0)){sound(0,.21,c.drift?.15:.06);prev.skid=now+.11}
  }
  if(c?.finished&&!prev.finished||phase==='results'&&prev.phase!=='results'){
    ;[440,554,659,880].forEach((n,i)=>sound(n,.9,.25,fx,n,i*.13))
    for(let i=0;i<9;i++){sound(0,1.8,.045,fx,0,i*.12);sound(360+i*43,.85,.04,fx,660+i*43,i*.11)}
  }
  if(phase!=='paused'&&now>=next){
    const n=[110,110,165,220,98,147,196,147,87,131,174,261,98,147,196,294][note%16]
    sound(n,.26,.24,music)
    if(note%2===0)sound(155,.23,.6,music,34)
    else sound(0,.09,.053,music)
    if(note%4===2)sound(n*4,.48,.11,music)
    note++;next=now+(live?.129:.18)
  }
  prev={...c,count,gear,phase,skid:prev.skid}
}
