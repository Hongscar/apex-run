import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:net'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

test('端口已占用时，大厅、手柄与二维码均跟随新的端口',async()=>{
  const busy=createServer().listen(0,'0.0.0.0')
  await once(busy,'listening')
  const port=busy.address().port
  const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:port},stdio:['ignore','pipe','inherit']})
  try{
    const base=String((await once(child.stdout,'data',{signal:AbortSignal.timeout(4000)}))[0]).split(' ')[2]
    assert(+new URL(base).port>port)
    const [pad]=await (await fetch(base+'/info')).json()
    assert.equal(new URL(pad).port,new URL(base).port)
    assert.match(await (await fetch(base+'/qr')).text(),/<svg/)
    assert.match(await (await fetch(pad)).text(),/无线手柄/)
  }finally{busy.close();child.kill()}
})
