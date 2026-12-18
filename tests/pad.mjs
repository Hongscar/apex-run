import { chromium } from 'playwright'
import { WebSocket } from 'ws'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const project = fileURLToPath(new URL('..',import.meta.url))
const server = spawn(process.execPath,['server.js'], {
  cwd: project, stdio: ['ignore','pipe','inherit'], env:{...process.env, PORT:'18381'}
})
let browser, display
try {
  const [line] = await once(server.stdout,'data',{signal:AbortSignal.timeout(8000)})
  const base = String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0]
  // This client supplies a known dashboard sample and checks the exact inputs the simulator receives.
  display = new WebSocket(base.replace('http:', 'ws:') + '/screen')
  let lastInput
  display.on('message',raw => {
    const data = JSON.parse(raw)
    if (data.type === 'input') lastInput = data
  })
  await once(display,'open')
  browser = await chromium.launch({channel:'chrome'}).catch(() => chromium.launch())
  const page = await browser.newPage({
    viewport:{width:844,height:390},isMobile:true,hasTouch:true,deviceScaleFactor:2
  })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(base + '/pad')
  await page.locator('#ready').tap()
  await page.locator('#ready.on').waitFor()
  assert.equal(await page.textContent('#identity'),'P1')
  display.send(JSON.stringify({type:'state',phase:'race',grid:[1],kart:false}))
  display.send(JSON.stringify({type:'dash',data:{
    1:{rank:2,total:4,energy:78,speed:238,count:0,hit:0,pads:0,nitro:false,finished:false}
  }}))
  await page.getByText('238',{exact:true}).waitFor()
  assert.equal(await page.textContent('#rank'),'2/4')
  assert.equal(await page.textContent('#energy'),'78%')
  const cdp = await page.context().newCDPSession(page)
  const touch = async (type,touchPoints) => {
    lastInput = null
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await page.waitForTimeout(160)
    assert.equal(lastInput?.id,1)
  }
  const verify = (gas,brake,nitro,steer) => {
    assert.deepEqual([lastInput.gas,lastInput.brake,lastInput.nitro],[gas,brake,nitro])
    assert.ok(Math.abs(lastInput.steer - steer) < .025, JSON.stringify(lastInput))
  }
  const layouts = [[844,390],[390,844],[640,360],[667,375],[569,320],[768,540],[1024,768],[650,254]]
  for (const [width,height] of layouts) {
    await page.setViewportSize({width,height})
    await page.waitForTimeout(120)
    const controls = ['#wheel','#gas','#brake','#nitro','#auto','#settings','#action','#camera','#fullscreen']
    for (const selector of controls) {
      const rect = await page.locator(selector).boundingBox()
      const visible = rect && rect.x >= 0 && rect.y >= 0 &&
        rect.x + rect.width <= width + 1 && rect.y + rect.height <= height + 1
      assert.ok(visible, [width,height,selector,JSON.stringify(rect)].join(' '))
      assert.ok(await page.locator(selector).evaluate(el => {
        const b = el.getBoundingClientRect()
        return el.contains(document.elementFromPoint(b.x + b.width/2,b.y + b.height/2))
      }),selector + ' is covered')
    }
    const point = async (selector,id,dx=0) => {
      const {x,y,width:w,height:h} = await page.locator(selector).boundingBox()
      return {id,x:x+w*(width>height ? .5+dx : .5),y:y+h*(width>height ? .5 : .5+dx)}
    }
    const wheel = await point('#wheel',0,.23)
    const gas = await point('#gas',1)
    const nitro = await point('#nitro',1)
    const brake = await point('#brake',2)
    await touch('touchStart',[wheel,gas])
    verify(true,false,false,.546)
    if (width === 844) {
      await mkdir(project + 'evidence',{recursive:true})
      await page.screenshot({path:project + 'evidence/pad.png'})
    }
    await touch('touchMove',[wheel,nitro])
    verify(true,false,true,.546)
    await touch('touchStart',[wheel,nitro,brake])
    verify(false,true,false,.546)
    await touch('touchEnd',[])
    verify(false,false,false,0)
    await touch('touchStart',[wheel,gas,await point('#nitro',2)])
    verify(true,false,true,.546)
    await touch('touchCancel',[])
    verify(false,false,false,0)
    console.log(width + '×' + height, '多指、滑动、刹车优先、松开、系统取消通过')
  }
  await page.setViewportSize({width:844,height:390})
  await page.tap('#settings')
  await page.fill('#name','飞鸟')
  await page.tap('#flip')
  await page.tap('#done')
  await page.reload()
  await page.getByText('飞鸟',{exact:true}).waitFor()
  assert.equal(await page.textContent('#identity'),'P1')
  assert.ok(await page.locator('#deck.flip').isVisible())
  assert.deepEqual(errors,[])
  console.log('刷新后恢复玩家编号、昵称、左右手偏好通过')
} finally {
  display?.close()
  server.kill()
  await browser?.close()
}
