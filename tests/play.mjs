import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:18279}})
const url=String((await once(server.stdout,'data'))[0]).split(' ')[2]
const browser=await chromium.launch({channel:'chrome'})
const errors=[],metrics=[],pads=[]
try{
const screen=await browser.newPage({viewport:{width:1440,height:840}})
screen.setDefaultTimeout(9000)
const listen=p=>p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
listen(screen)
await screen.goto(url)
const sleep=ms=>screen.waitForTimeout(ms)
const shot=async name=>screen.screenshot({path:'evidence/'+name+'.jpg',quality:92})
const state=()=>screen.evaluate(()=>JSON.parse(sessionStorage.run).r)
async function join(n){
  const pad=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390}})
  listen(pad)
  pad.setDefaultTimeout(7000)
  await pad.goto(url+'/pad')
  await pad.waitForFunction(n=>document.querySelector('#identity').textContent==='P'+n,n)
  pads.push(pad)
  return pad
}
async function measure(n){
  const perf=await screen.evaluate(()=>new Promise(resolve=>{
    const start=performance.now(),mem=performance.memory.usedJSHeapSize
    let prev=start,intervals=[]
    function frame(now){
      intervals.push(now-prev);prev=now
      if(now-start<8000)return requestAnimationFrame(frame)
      resolve({fps:intervals.length*1000/(now-start),memStart:mem,memEnd:performance.memory.usedJSHeapSize,p95:intervals.sort((a,b)=>a-b)[Math.floor(intervals.length*.95)],width:document.querySelector('#world').width})
    }
    requestAnimationFrame(frame)
  }))
  console.log(n,perf)
  metrics.push({n,...perf})
}
const host=await join(1)
await host.tap('#ready')
await host.tap('#action')
await host.waitForFunction(()=>document.querySelector('#phase').textContent==='比赛中')
await host.tap('#auto')
await sleep(1700)
assert((await state()).cars[0].v>9)
await host.screenshot({path:'evidence/controller.jpg',quality:95})
await host.tap('#action')
await screen.waitForSelector('#menu')
const paused=await state()
await sleep(600)
assert.equal((await state()).elapsed,paused.elapsed)
await screen.reload()
await screen.waitForSelector('#menu')
assert.equal((await state()).elapsed,paused.elapsed)
await host.tap('#action')
await screen.waitForSelector('#pause')
const second=await join(2)
await second.getByText('等待下一局').waitFor()
assert.equal((await state()).cars.length,1)
await screen.click('#pause')
await screen.click('#back')
console.log('single, host, pause, reload, late join OK')
for(const n of [2,3,4,5,6,7,8,9,10]){
 while(pads.length<n)await join(pads.length+1)
 for(const pad of pads)if(!await pad.locator('#ready.on').count())await pad.tap('#ready')
 await screen.click(n===4||n===7?'#kart':'#super')
 await sleep(500)
 if(n===4)await shot('room')
 await host.tap('#action')
 await host.waitForFunction(()=>document.querySelector('#phase').textContent==='比赛中')
 if(n===2){
   await sleep(1300)
   let r=await state()
   assert(r.cars[0].v>6&&r.cars[1].v===0&&r.cars[0].rank===1)
   await second.tap('#auto')
   await sleep(1500)
   await second.context().setOffline(true)
   await second.reload({timeout:2000}).catch(()=>{})
   await sleep(1700)
   const stopped=await state()
   await second.context().setOffline(false)
   await second.goto(url+'/pad')
   await second.getByText('P2',{exact:true}).waitFor()
   await sleep(1800)
   r=await state()
   console.log('reconnect',stopped.cars[1].v,r.cars[1].v)
   assert(r.cars[1].v>stopped.cars[1].v&&r.cars[1].d>=stopped.cars[1].d&&r.cars[0].d>stopped.cars[0].d)
 }else{
   await Promise.all([pads[n-1]].map(p=>p.tap('#auto')))
 }
 await sleep(2400)
 await shot('split-'+n)
 if([2,4,10].includes(n))await measure(n)
 const r=await state()
 assert.equal(r.cars.length,n)
 assert(r.cars.every(c=>c.d>0))
 assert.deepEqual([...r.cars].sort((a,b)=>b.d-a.d).map(c=>c.rank),pads.map((_,i)=>i+1))
 if(n===10){
   const extra=await browser.newPage()
   await extra.goto(url+'/pad')
   await extra.locator('#phase').filter({hasText:'房间已满'}).waitFor({timeout:4000})
   await extra.close()
   await host.close()
   await second.waitForSelector('#action')
   await second.tap('#action')
   await screen.waitForSelector('#menu')
   console.log('capacity and new host OK')
 }else await screen.click('#pause')
 await screen.click('#back')
}
assert.deepEqual(errors,[])
console.log('all passed')
}finally{
fs.writeFileSync('evidence/splits.json',JSON.stringify({metrics,errors},null,2))
await browser.close();server.kill()
}
