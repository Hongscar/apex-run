import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:18299}})
const url=String((await once(server.stdout,'data'))[0]).split(' ')[2]
const browser=await chromium.launch({channel:'chrome'})
try{
const p=await browser.newPage({viewport:{width:1440,height:840}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
await p.goto(url)
await p.click('#kart')
const pads=[]
for(const i of [1,2]){
 const pad=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:844,height:390}})
 await pad.goto(url+'/pad')
 await pad.tap('#ready')
 await pad.tap('#auto')
 pads.push(pad)
}
await pads[0].tap('#action')
await p.waitForFunction(()=>JSON.parse(sessionStorage.run)?.r.elapsed>1)
const map=()=>p.evaluate(()=>document.querySelector('#hud').getContext('2d').getImageData(33,90,200,200).data.reduce((sum,val,i)=>sum+val*(i%701),0))
const first=await map()
await p.waitForTimeout(5800)
assert.notEqual(first,await map())
await p.waitForSelector('#results',{timeout:160000})
const race=await p.evaluate(()=>JSON.parse(sessionStorage.run).r)
assert(race.cars.length===2&&race.cars.every(c=>c.finished))
await p.screenshot({path:'evidence/rematch.jpg',quality:92})
await pads[0].tap('#action')
await p.waitForFunction(()=>JSON.parse(sessionStorage.run)?.phase==='race')
await p.waitForTimeout(1800)
assert(await p.evaluate(()=>JSON.parse(sessionStorage.run).r.cars.every(c=>c.v>0)))
await p.click('#pause')
await p.click('#back')
await p.click('#super')
await pads[0].tap('#action')
await p.waitForFunction(()=>JSON.parse(sessionStorage.run)?.phase==='race')
await p.waitForTimeout(1800)
assert(await p.evaluate(()=>!JSON.parse(sessionStorage.run).r.kart&&JSON.parse(sessionStorage.run).r.cars.every(c=>c.v>0)))
assert.deepEqual(errors,[])
fs.writeFileSync('evidence/rematch.json',JSON.stringify(race,null,2))
console.log('map, two players complete, rematch and swap OK',race.cars.map(c=>c.finished))
}finally{await browser.close();server.kill()}
