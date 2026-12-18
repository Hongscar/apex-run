import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const srv=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:18277}})
const url=String((await once(srv.stdout,'data'))[0]).split(' ')[2]
const browser=await chromium.launch({channel:'chrome'})
const errors=[],data=[]
try{
const p=await browser.newPage({viewport:{width:1440,height:840}})
p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
await p.goto(url)
await p.waitForTimeout(1200)
const shot=name=>p.screenshot({path:'evidence/'+name+'.jpg',quality:92})
await shot('lobby')
for(const mode of ['super','kart']){
 await p.click('#'+mode)
 await p.waitForTimeout(800)
 await shot(mode+'-preview')
 await p.click('#start')
 await p.keyboard.down('w')
 // Follow the road with actual key transitions based on the latest saved lane offset.
 await p.evaluate(()=>{
   let key=''
   window.driver=setInterval(()=>{
     const c=JSON.parse(sessionStorage.run)?.r.cars[0]
     if(!c)return
     const aim=c.x+c.vx*.18
     const next=aim>1.9?'KeyA':aim< -1.9?'KeyD':''
     if(key===next)return
     if(key)window.dispatchEvent(new KeyboardEvent('keyup',{code:key}))
     key=next
     if(key)window.dispatchEvent(new KeyboardEvent('keydown',{code:key}))
     if(key)setTimeout(()=>{if(key)window.dispatchEvent(new KeyboardEvent('keyup',{code:key}));key=''},125)
   },500)
 })
 await p.waitForFunction(()=>JSON.parse(sessionStorage.run)?.phase==='race')
 await p.keyboard.down('Shift')
 await p.waitForTimeout(3400)
 await shot(mode)
 await p.keyboard.up('Shift')
 await p.waitForTimeout(2500)
 const record=await p.evaluate(()=>new Promise(resolve=>{
    const start=performance.now(),mem=performance.memory.usedJSHeapSize
    let frames=0,prev=start,intervals=[]
    const collect=now=>{
      frames++
      intervals.push(now-prev);prev=now
      if(now-start<10000)return requestAnimationFrame(collect)
      resolve({fps:frames*1000/(now-start),memStart:mem,memEnd:performance.memory.usedJSHeapSize,p95:intervals.sort((a,b)=>a-b)[Math.floor(frames*.95)]})
    }
    requestAnimationFrame(collect)
 }))
 console.log(mode,record)
 await p.locator('#results').waitFor({timeout:190000})
 await p.keyboard.up('w')
 await p.evaluate(()=>clearInterval(window.driver))
 await shot(mode+'-finish')
 const race=await p.evaluate(()=>JSON.parse(sessionStorage.run).r)
 data.push({mode,record,race})
 console.log(mode,race.cars.map(c=>[c.finished,c.d,c.rank]))
 assert(race.done&&race.cars[0].finished)
 await p.click('#again')
 await p.locator('#pause').waitFor()
 await p.keyboard.press('Escape')
 await p.click('#back')
}
assert.deepEqual(errors,[])
}finally{
fs.writeFileSync('evidence/laps.json',JSON.stringify(data,null,2))
await browser.close();srv.kill()
}
