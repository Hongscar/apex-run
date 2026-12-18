import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:18284}})
const url=String((await once(server.stdout,'data'))[0]).split(' ')[2]
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({viewport:{width:1440,height:840}}),pad=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390}})
await p.addInitScript(()=>{
  window.probes=[]
  const Native=WebSocket
  window.WebSocket=class extends Native{
    constructor(...args){
      super(...args)
      let last=false
      this.addEventListener('message',e=>{
        const m=JSON.parse(e.data)
        if(m.type==='input'&&last!==m.gas&&m.gas!==undefined){
          last=m.gas
          const arrival=performance.timeOrigin+performance.now()
          requestAnimationFrame(()=>window.probes.push([arrival,performance.timeOrigin+performance.now()]))
        }
      })
    }
  }
})
await p.goto(url)
await pad.goto((await (await fetch(url+'/info')).json())[0])
await pad.tap('#ready')
await pad.tap('#action')
await pad.waitForFunction(()=>document.querySelector('#phase').textContent==='比赛中')
await pad.evaluate(()=>{
 window.probes=[]
 for(const name of ['pointerdown','pointerup'])addEventListener(name,()=>window.probes.push(performance.timeOrigin+performance.now()),true)
})
const client=await pad.context().newCDPSession(pad)
const {x,y,width,height}=await pad.locator('#gas').boundingBox()
for(let i=0;i<40;i++){
 await client.send('Input.dispatchTouchEvent',{type:i%2?'touchEnd':'touchStart',touchPoints:i%2?[]:[{x:x+width/2,y:y+height/2}]})
 await pad.waitForTimeout(65+i%7)
}
const events=await pad.evaluate(()=>window.probes),records=await p.evaluate(()=>window.probes)
assert.equal(events.length,40)
assert.equal(records.length,40)
const samples=events.map((ts,i)=>records[i].map(val=>val-ts))
const stats=[0,1].map(k=>{
 const v=samples.map(s=>s[k]).sort((a,b)=>a-b)
 return {median:v[19],p95:v[37],max:v[39]}
})
console.log(browser.version(),stats)
fs.writeFileSync('evidence/latency.json',JSON.stringify({version:browser.version(),stats,samples},null,2))
}finally{await browser.close();server.kill()}
