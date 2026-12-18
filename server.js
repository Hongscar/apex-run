import http from 'node:http'
import os from 'node:os'
import {readFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import QRCode from 'qrcode'
import {WebSocketServer} from 'ws'

const root=fileURLToPath(new URL('.',import.meta.url))
const colors=['#ff5636','#00dbff','#d0ff32','#b58aff','#ffbf16','#fb4ca8','#25f7ae','#5584ff','#f9f9ff','#cf85ff']
function addresses(){
  const entries=Object.entries(os.networkInterfaces()).sort(([a],[b])=>Number(b==='en0')-Number(a==='en0'))
  const ips=entries.flatMap(([name,list])=>list.filter(a=>a.family==='IPv4'&&!a.internal&&!a.address.startsWith('169.254.')).map(a=>({ip:a.address,name})))
  const sorted=ips.sort((a,b)=>Number(/^en/.test(b.name))-Number(/^en/.test(a.name)))
  return sorted.length?sorted.map(a=>a.ip):['127.0.0.1']
}
let port=Number(process.env.PORT)||8277
const mime={js:'text/javascript',html:'text/html',css:'text/css',woff2:'font/woff2'}
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost')
  let file=url.pathname.slice(1)||'index.html'
  if(file==='info') return res.end(JSON.stringify(addresses().map(ip=>'http://'+ip+':'+port+'/pad')))
  if(file==='qr'){
    const addr=addresses().find(ip=>ip===url.searchParams.get('ip'))||addresses()[0]
    res.setHeader('Content-Type','image/svg+xml')
    return res.end(await QRCode.toString('http://'+addr+':'+port+'/pad',{type:'svg',margin:2}))
  }
  if(file==='pad') file='pad.html'
  let path='public/'+file
  if(/^three\/(build|examples\/jsm)\/[a-zA-Z0-9_./-]+\.js$/.test(file)) path='node_modules/'+file
  else if(/^fonts\/[a-z-]+\/[a-z0-9-]+\.woff2$/.test(file)){
    const [,family,font]=file.split('/')
    path='node_modules/@fontsource/'+family+'/files/'+font
  } else if(!/^[\w-]+\.(html|js|css)$/.test(file)) return res.writeHead(404).end()
  try{
    const buf=await readFile(root+path)
    res.writeHead(200,{'Content-Type':mime[file.split('.').pop()],'Cache-Control':'no-cache'}).end(buf)
  }catch{res.writeHead(404).end()}
})
const wss=new WebSocketServer({server,maxPayload:16384})
// ws forwards the HTTP listen error too. Only the HTTP listener retries a port.
wss.on('error',e=>{if(e.code!=='EADDRINUSE')console.error('WebSocket',e.code)})
const clients=new Map()
let display,host,phase='lobby',grid=[],kart=false
const send=(ws,obj)=>{if(ws?.readyState===1)ws.send(JSON.stringify(obj))}
const error=(ws,message)=>send(ws,{type:'error',message})
function room(){
  const players=[...clients.values()].map(({name,id,color,ready,ws})=>({name,id,color,ready,online:!!ws}))
  if(!players.some(p=>p.online&&p.id===host)) host=players.find(p=>p.online&&grid.includes(p.id))?.id??players.find(p=>p.online)?.id
  const data={type:'room',host,players,phase,grid,kart}
  send(display,data)
  for(const p of clients.values())send(p.ws,{...data,me:p.id})
}
function removeOffline(){
  const now=Date.now()
  for(const [key,p] of clients)if(!p.ws&&!grid.includes(p.id)&&now-p.last>60000)clients.delete(key)
}
const nickname=(n)=>typeof n==='string'?Array.from(n.trim()).slice(0,10).join(''):''
wss.on('connection',(ws,req)=>{
  if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return ws.close(1008)
  ws.live=true
  ws.on('pong',()=>ws.live=true)
  ws.on('error',()=>ws.terminate())
  const screen=req.url==='/screen'
  if(screen){
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||display?.readyState===1){
      error(ws,'请在本机使用唯一的大屏窗口，再试一次');return ws.close(4002)
    }
    display=ws
    room()
  }else if(req.url!=='/pad')return ws.close(1008)
  let p,key
  ws.on('message',raw=>{
    let m
    try{m=JSON.parse(raw)}catch{return}
    if(!m||typeof m!=='object')return
    if(screen){
      if(display!==ws)return
      if(m.type==='state'){
        phase=m.phase;grid=m.grid;kart=m.kart
        removeOffline()
        room()
      }
      if(m.type==='dash')for(const player of clients.values()){
        const data=m.data[player.id]
        if(data&&player.ws?.bufferedAmount<4096)send(player.ws,{...data,type:'dash'})
      }
      return
    }
    if(m.type==='join'&&!p){
      if(!/^[a-f0-9]{32}$/.test(m.token))return error(ws,'身份信息错误，请重新扫码')
      key=m.token
      removeOffline()
      p=clients.get(key)
      if(!p){
        if(clients.size>=10)return error(ws,'房间已满，请稍后再试')
        const id=colors.findIndex((_,i)=>![...clients.values()].some(c=>c.id===i+1))+1
        p={id,color:colors[id-1],name:nickname(m.name)||'车手 '+id,ready:false}
        clients.set(key,p)
      }else if(p.ws){error(p.ws,'已在另一个页面连接');p.ws.close(4001)}
      p.ws=ws
      room()
      return
    }
    if(!p||p.ws!==ws)return
    if(m.type==='input'){
      if(grid.includes(p.id)&&phase==='race')send(display,{type:'input',id:p.id,gas:!!m.gas,brake:!!m.brake,nitro:!!m.nitro,steer:Math.min(1,Math.max(-1,+m.steer||0))})
    }else if(m.type==='action'){
      if(m.action==='camera'||host===p.id)send(display,{type:'action',action:m.action,id:p.id})
    }else if(m.type==='name'){p.name=nickname(m.name)||p.name;room()}
    else if(m.type==='ready'){p.ready=!!m.ready;room()}
    else if(m.type==='leave'){p.ready=false;ws.close(1000);if(!grid.includes(p.id))clients.delete(key)}
  })
  ws.on('close',()=>{
    if(ws===display){display=null;return}
    if(p&&p.ws===ws){
      p.ws=null;p.last=Date.now()
      send(display,{type:'input',id:p.id})
      room()
    }
  })
})
setInterval(()=>{
  for(const ws of wss.clients){
    if(!ws.live)ws.terminate()
    else if(ws.readyState===1){ws.live=false;ws.ping()}
  }
  const size=clients.size
  removeOffline()
  if(size!==clients.size)room()
},3000).unref()
server.on('error',e=>{
  if(e.code==='EADDRINUSE'&&port<65535)server.listen(++port,'0.0.0.0')
  else throw e
})
server.on('listening',()=>{
  const url='http://127.0.0.1:'+port
  console.log('APEX RUN '+url+'   手机 '+addresses().map(ip=>'http://'+ip+':'+port+'/pad').join(' '))
  if(process.argv.includes('--open'))spawn('open',[url])
})
server.listen(port,'0.0.0.0')
