import {circuit,render,adapt} from './render.js'
import {step,createRace,order,tick,clock} from './race.js'
import {unlock,mix} from './audio.js'

const $=id=>document.getElementById(id)
const output=document.querySelector('output')
let socket,players=[],online=[],multi=false,kart=false,phase='lobby',host,r=null,track
let inputs={},timer,addresses=[],addr=0
const keys=new Set()
const settings=['vol','music','bots','limit','quality','stats']
for(const key of settings){
  const el=$(key),attr=key==='stats'?'checked':'value'
  const v=localStorage.getItem('run.'+key)
  if(v!==null)el[attr]=JSON.parse(v)
  el.onchange=()=>localStorage.setItem('run.'+key,JSON.stringify(el[attr]))
}
function toast(msg){
  clearTimeout(timer);output.hidden=false;output.textContent=msg
  timer=setTimeout(()=>output.hidden=true,3800)
}
async function network(){
  try{
    const list=await (await fetch('/info')).json()
    if(String(list)!==String(addresses)){addresses=list;addr=0;showAddress()}
  }catch{}
}
function showAddress(){
  const url=new URL(addresses[addr])
  $('address').textContent=url.host+url.pathname+(addresses.length>1?' ↻':'')
  $('qr').src='/qr?ip='+url.hostname
}
$('address').onclick=()=>{addr=(addr+1)%addresses.length;showAddress()}
network();setInterval(network,5000)
function send(m){if(socket?.readyState===1)socket.send(JSON.stringify(m))}
function sync(){
  send({type:'state',kart,phase,grid:r?.cars.filter(c=>c.id&&!c.bot).map(c=>c.id)||[]})
}
function connect(){
  socket=new WebSocket('ws://'+location.host+'/screen')
  socket.onopen=()=>{$('link').innerHTML='<i></i> 局域网在线';sync()}
  socket.onmessage=e=>{
    const m=JSON.parse(e.data)
    if(m.type==='room'){
      const before=online.length
      players=m.players;online=players.filter(p=>p.online);host=m.host
      if(!r&&online.length>before)multi=true
      if(!r&&!online.length&&before)multi=false
      for(const p of players)if(!p.online)delete inputs[p.id]
      lobby()
    }
    if(m.type==='input')inputs[m.id]={...m,at:performance.now()}
    if(m.type==='action'&&(m.action==='camera'||m.id===host))action(m.action,m.id)
    if(m.type==='error')toast(m.message)
  }
  socket.onclose=e=>{
    inputs={};$('link').textContent='大屏未连接'
    if(e.code!==4002)setTimeout(connect,1000)
    else $('link').textContent='已有大屏，请关闭后刷新'
  }
}
function lobby(){
  $('solo').classList.toggle('active',!multi)
  $('multi').classList.toggle('active',multi)
  $('online').textContent=online.length+' / 10'
  $('tip').textContent=!multi?'键盘驾驶　·　也可扫码连接手机':!online.length?'请用手机扫码加入房间':online.filter(p=>p.ready).length+' / '+online.length+' 位车手已准备'
  $('roster').replaceChildren(...players.map(p=>{
    const div=document.createElement('div'),id=document.createElement('strong'),state=document.createElement('b')
    div.className='player'
    id.textContent='P'+p.id;id.style.color=p.color
    state.textContent=!p.online?'离线':p.ready?'已准备':'等待准备'
    state.style.color=p.ready&&p.online?'#c2ff30':'#aaa'
    div.append(id,p.name+(p.id===host?' · 房主':''),state)
    return div
  }))
}
function select(mode){
  kart=mode;track=circuit(kart)
  $('super').classList.toggle('selected',!kart);$('kart').classList.toggle('selected',kart)
  $('title').textContent=kart?'彩虹果园':'落日海岸'
  $('circuit').textContent=kart?'RAINBOW ORCHARD':'SUNSET COAST'
  $('distance').textContent=kart?'2.4 KM':'5.2 KM'
  document.querySelector('#model span').textContent=kart?'COMET 07':'VELA 9'
  sync()
}
function save(){
  if(!r)sessionStorage.removeItem('run')
  else sessionStorage.setItem('run',JSON.stringify({r,multi,phase}))
}
function show(next){
  phase=next
  $('lobby').hidden=!!r
  $('hud').hidden=!r
  $('pause').hidden=!['race','countdown'].includes(phase)
  $('results').hidden=phase!=='results'
  $('menu').hidden=phase!=='paused'
  $('heading').textContent=r?'比赛暂停':'比赛设置'
  $('close').textContent=r?'继续比赛':'完成'
  $('back').hidden=!r
  $('bots').disabled=$('limit').disabled=!!r
  if(phase==='results')results()
  inputs={};sync();save()
}
function start(replay=false,fromPad=false){
  if(fromPad&&!replay)multi=true
  let drivers=[{id:0,name:'键盘车手',color:kart?'#963bff':'#ff4714'}]
  if(multi){
    drivers=online.filter(p=>p.ready)
    if(!drivers.length||drivers.length!==online.length){
      if(replay)action('lobby')
      return toast('请先让所有在线车手在手机上点击准备')
    }
  }
  r=createRace(drivers,kart,+$('limit').value,multi?0:+$('bots').value)
  show('countdown')
}
function action(cmd,id){
  if(cmd==='start'&&phase==='lobby')start(false,!!id)
  if(cmd==='again'&&phase==='results')start(true,!!id)
  if(cmd==='pause'&&['countdown','race'].includes(phase))show('paused')
  if(cmd==='resume'&&phase==='paused')show(r.count?'countdown':'race')
  if(cmd==='camera'&&r){
    const c=r.cars.find(p=>p.id===(id??r.cars[0].id))
    if(c)c.near=!c.near
  }
  if(cmd==='lobby'){r=null;show('lobby');lobby()}
}
const keyFor=c=>'best.'+kart+'.'+(c.bot?c.name:c.id?c.name+'-'+c.id:'local')
const best=c=>+localStorage.getItem(keyFor(c))||null
function results(){
  const body=document.querySelector('tbody'),podium=$('podium')
  body.replaceChildren();podium.replaceChildren()
  for(const c of order(r)){
    if(c.finished!==null&&c.finished<(best(c)||Infinity))localStorage.setItem(keyFor(c),c.finished)
    const name=(c.bot?'电脑':('P'+(c.id||1)))+' '+c.name
    if(c.rank<=3){
      const item=document.createElement('span')
      item.style.color=c.color;item.textContent=['冠军','亚军','季军'][c.rank-1]+'　'+name
      podium.append(item)
    }
    const row=body.insertRow()
    for(const v of [c.rank,name,c.finished===null?'未完赛 '+Math.floor(c.d/track.length*100)+'%':clock(c.finished),Math.round(c.top*3.6)+' km/h',c.passes,c.hit,c.uses,clock(best(c))])row.insertCell().textContent=v
  }
}
$('settings').onclick=()=>{$('menu').hidden=false}
$('audio').onclick=()=>{
  const mute=+$('vol').value||+$('music').value
  $('vol').value=mute?0:55;$('music').value=mute?0:18
  $('vol').onchange();$('music').onchange()
  $('audio').style.opacity=mute?.45:1;toast(mute?'已静音':'已开启声音')
}
$('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{toast('请使用浏览器菜单切换全屏')}
}
$('solo').onclick=()=>{multi=false;lobby()}
$('multi').onclick=()=>{multi=true;lobby()}
$('super').onclick=()=>select(false)
$('kart').onclick=()=>select(true)
$('switch').onclick=()=>{action('lobby');select(!kart)}
$('close').onclick=()=>r?action('resume'):$('menu').hidden=true
for(const [id,cmd] of Object.entries({start:'start',home:'lobby',back:'lobby',again:'again',pause:'pause'}))$(id).onclick=()=>action(cmd)
addEventListener('pointerdown',unlock)
addEventListener('keydown',e=>{
  unlock()
  if(e.repeat)return
  keys.add(e.code)
  if(e.code==='Space')e.preventDefault()
  if(e.code==='KeyC')action('camera')
  if(e.code==='KeyF')$('full').click()
  if(e.code==='Escape'){
    if(!$('menu').hidden)$('close').click()
    else action('pause')
  }
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>keys.clear())
addEventListener('pagehide',()=>{save();socket.close()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)action('pause')})
function keyboard(){
  const has=(a,b)=>keys.has(a)||keys.has(b)
  return {steer:Number(has('KeyD','ArrowRight'))-Number(has('KeyA','ArrowLeft')),gas:has('KeyW','ArrowUp'),brake:has('KeyS','ArrowDown'),drift:keys.has('Space'),nitro:has('ShiftLeft','ShiftRight')}
}
function dash(){
  const data={}
  for(const c of r.cars)if(!c.bot&&c.id)data[c.id]={count:Math.ceil(r.count),speed:Math.round(c.v*3.6),rank:c.rank,total:r.cars.length,energy:Math.round(c.energy),hit:c.hit,pads:c.pads,finished:!!c.finished,nitro:c.nitro}
  send({type:'dash',data})
}
let prev=0,lag=0,frames=0,sample=0,report=0,saveTime=0,fps=0
function frame(now){
  const delta=prev?Math.min(.25,(now-prev)/1000):0
  prev=now
  if(phase==='race'||phase==='countdown'){
    inputs[0]=keyboard()
    // Even a half-open TCP connection cannot keep a previous throttle alive.
    for(const id in inputs)if(+id&&now-inputs[id].at>240)delete inputs[id]
    lag+=delta
    while(lag>=step){
      tick(r,track,inputs);lag-=step
      if(!r.count&&phase==='countdown')show('race')
      if(r.done){show('results');dash();break}
    }
    if(now-report>=50){dash();report=now}
    if(now-saveTime>=500){save();saveTime=now}
  }else lag=0
  if(!['results','paused'].includes(phase)||frames===0)render(r,now/1000,$('quality').value,best,online)
  mix(r,phase,+$('vol').value,+$('music').value)
  frames++
  if(now-sample>=1000){
    fps=Math.round(frames*1000/(now-sample));sample=now;frames=0
    if(phase==='race'||!r)adapt(fps,r?.cars.length||1)
    $('meter').textContent=$('stats').checked?fps+' FPS · '+Math.round(performance.memory?.usedJSHeapSize/1048576||0)+' MB':''
  }
  requestAnimationFrame(frame)
}
const saved=JSON.parse(sessionStorage.getItem('run')||'null')
if(saved){r=saved.r;multi=saved.multi}
select(!!r?.kart)
show(!r?'lobby':r.done?'results':'paused')
connect()
requestAnimationFrame(frame)
