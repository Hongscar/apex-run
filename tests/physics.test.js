import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clock, createRace, order, step, tick } from '../public/race.js'

// Isolate longitudinal dynamics from curvature on a deterministic straight.
const straight = {
  length: 1000, half: 10, pads: [], jumps: [], obstacles: [],
  at(d) {
    assert.ok(Number.isFinite(d), '赛道采样前必须复位非法里程')
    return {x:0, z:-d}
  }
}
const gas = {1:{gas:true}}
function start(players=1, kart=false, bots=0) {
  const race = createRace(Array.from({length:players},(_,i) => ({id:i+1})),kart,5,bots)
  race.count = 0
  return race
}
function run(race, frames, inputs={}, track=straight) {
  for (let i=0;i<frames;i++) tick(race,track,inputs)
}
function close(actual,expected) {
  assert.ok(Math.abs(actual-expected)<1e-8, String(actual) + ' ≠ ' + expected)
}

test('所有车手在发车倒计时内保持静止，三秒后同时响应油门', () => {
  const r = createRace([{id:1},{id:2}],false,5)
  const throttle = {1:{gas:true},2:{gas:true}}
  run(r,Math.round(3/step),throttle)
  assert.equal(r.elapsed,0)
  assert.deepEqual(r.cars.map(c => c.v),[0,0])
  run(r,1,throttle)
  assert.equal(r.elapsed,step)
  assert.ok(r.cars[0].v>0)
  close(r.cars[0].v,r.cars[1].v)
})

test('十人同场输入互不干扰，按里程排序，静止车手无虚假超车', () => {
  const r = start(10)
  run(r,240,{1:{gas:true,steer:-.1},2:{gas:true,nitro:true}})
  assert.equal(r.cars[1].rank,1)
  assert.ok(r.cars[0].x < -2)
  assert.equal(r.cars[1].x,2)
  assert.equal(r.cars[0].energy,100)
  assert.ok(r.cars[1].energy<100)
  assert.ok(r.cars.slice(2).every(c=>c.v===0 && c.passes===0 && c.nitro===false))
})

test('超车按名次变化计数，持续领先不重复计算', () => {
  const r = start(2)
  r.cars[0].d = 10
  run(r,240,{2:{gas:true}})
  assert.deepEqual(order(r).map(c=>c.id),[2,1])
  assert.equal(r.cars[1].passes,1)
  run(r,240,{2:{gas:true}})
  assert.equal(r.cars[1].passes,1)
})

test('同一步内后编号车先完赛，按实际冲线时刻插值，全部完赛立即封榜', () => {
  const r = start(2)
  r.elapsed = 42
  const [first,second] = r.cars
  Object.assign(first,{d:999.75,v:40})
  Object.assign(second,{d:999.95,v:30})
  run(r,1)
  assert.ok(r.done)
  close(first.finished,42+.25/first.top)
  close(second.finished,42+.05/second.top)
  assert.deepEqual(order(r).map(c=>c.id),[2,1])
  assert.deepEqual(r.cars.map(c=>c.rank),[2,1])
  close(r.end,second.finished+5)
  const result = structuredClone(r)
  run(r,2,gas)
  assert.deepEqual(r,result)
  assert.equal(clock(first.finished),'00:42.006')
  assert.equal(clock(null),'—')
})

test('首名冲线后其他车继续，倒计时归零时未完赛者按进度排列', () => {
  const r = start(3)
  Object.assign(r.cars[0],{d:999.9,v:45})
  r.cars[2].d = 45
  run(r,1)
  assert.ok(!r.done)
  close(r.end,r.cars[0].finished+r.limit)
  run(r,599,{2:{gas:true}})
  assert.ok(!r.done)
  assert.ok(r.cars[1].d>45)
  run(r,1)
  assert.ok(r.done)
  assert.equal(r.cars[1].finished,null)
  assert.equal(r.cars[2].finished,null)
  assert.deepEqual(order(r).map(c=>c.id),[1,2,3])
})

test('最后一个物理步中截止时间后冲线的车手不得记为完赛', () => {
  const r = start(2)
  r.elapsed = 7
  r.end = 7.001
  Object.assign(r.cars[0],{d:1000,finished:r.end-r.limit})
  Object.assign(r.cars[1],{d:999.8,v:30})
  run(r,1)
  assert.ok(r.done)
  assert.equal(r.cars[1].finished,null)
  assert.ok(r.cars[1].d<1000)
})

test('刹车优先于油门和氮气，松开油门自然减速，停车后不倒退', () => {
  const r = start()
  const c = r.cars[0]
  run(r,120,gas)
  const peak = c.v
  run(r,30)
  const coast = c.v
  const brakes = {1:{gas:true,brake:true,nitro:true}}
  run(r,30,brakes)
  assert.ok(coast<peak && coast-c.v>peak-coast)
  assert.equal(c.uses,0)
  assert.equal(c.energy,100)
  run(r,180,brakes)
  assert.equal(c.v,0)
  assert.equal(c.top,peak)
})

test('持续氮气计一次，能量耗尽停止喷射，松开后回充并可再次使用', () => {
  const r = start()
  const c = r.cars[0]
  const boost = {1:{nitro:true,gas:true}}
  run(r,120,boost)
  assert.ok(c.nitro && c.v>20)
  assert.equal(c.uses,1)
  run(r,360,boost)
  assert.equal(c.nitro,false)
  assert.ok(c.energy>=0 && c.energy<2)
  run(r,120)
  assert.ok(c.energy>=5)
  run(r,1,boost)
  assert.equal(c.uses,2)
})

test('卡丁车起步更快，持续转向漂移蓄力，出弯自动获得加速', () => {
  const kart = start(1,true)
  const car = start()
  run(kart,120,gas)
  run(car,120,gas)
  const c = kart.cars[0]
  assert.ok(c.v>car.cars[0].v)
  run(kart,60,{1:{steer:1,gas:true}})
  assert.ok(c.drift && c.charge>.28)
  run(kart,12,gas)
  assert.ok(!c.drift && c.charge===0 && c.boost>0)
})

test('超级赛车制动转向产生漂移，结束后无卡丁车专属加速', () => {
  const r = start()
  const c = r.cars[0]
  c.v = 48
  run(r,50,{1:{brake:true,steer:1}})
  assert.ok(c.drift)
  run(r,20)
  assert.ok(!c.drift && !c.boost)
})

test('护栏碰撞使车辆回弹减速，同一冲击窗口不重复计数', () => {
  const r = start()
  const c = r.cars[0]
  Object.assign(c,{v:40,vx:10,x:8.89})
  run(r,1)
  assert.ok(c.vx<0 && c.v<30 && c.x<8.9)
  assert.equal(c.hit,1)
  c.x = 9
  run(r,1)
  assert.equal(c.hit,1)
})

test('玩家追尾电脑车手，双方计入碰撞，前车加速后车减速', () => {
  const r = start(1,false,1)
  const [back,front] = r.cars
  Object.assign(back,{x:0,v:40})
  Object.assign(front,{x:0,v:15,d:4})
  run(r,1)
  assert.ok(front.bot && front.v>15 && back.v<40)
  assert.ok(front.d-back.d>4)
  assert.deepEqual([front.hit,back.hit],[1,1])
})

test('并排擦碰后两车向相反方向分离，高低错开的车辆互不碰撞', () => {
  const r = start(2,true)
  const [a,b] = r.cars
  a.x = 0
  b.x = 1.9
  b.z = 2
  run(r,1)
  assert.deepEqual([a.hit,b.hit],[0,0])
  b.z = 0
  run(r,1)
  assert.ok(a.vx<0 && b.vx>0 && b.x-a.x>2)
  assert.deepEqual([a.hit,b.hit],[1,1])
})

test('经过加速带中心只触发一次，偏离有效宽度不会触发', () => {
  const r = start(2,true)
  const track = {...straight,pads:[{x:-2,d:1,w:4}]}
  r.cars.forEach(c=>c.v=25)
  run(r,30,{},track)
  assert.deepEqual(r.cars.map(c=>c.pads),[1,0])
  assert.ok(r.cars[0].boost>0 && r.cars[0].v>r.cars[1].v)
})

test('跳台起飞可越过障碍，随后回落至地面，地面车撞障碍减速', () => {
  const track = {...straight,jumps:[{x:-2,d:10,w:3}],obstacles:[{x:0,d:12,w:8}]}
  const r = start(2,true)
  const [air,ground] = r.cars
  air.v = ground.v = 30
  run(r,58,gas,track)
  assert.ok(air.z>1.2 && air.vz>0)
  assert.deepEqual([air.hit,ground.hit],[0,1])
  assert.ok(ground.v<air.v)
  run(r,120,gas,track)
  assert.equal(air.z,0)
  assert.equal(air.vz,0)
})

test('异常横向位置复位，保留最后有效里程并可继续驾驶', () => {
  const r = start()
  const c = r.cars[0]
  Object.assign(c,{x:NaN,d:20})
  run(r,1)
  assert.equal(c.x,0)
  assert.equal(c.d,20)
  run(r,120,gas)
  assert.ok(c.d>20)
})

test('异常里程在采样赛道前复位', () => {
  const r = start()
  r.cars[0].d = NaN
  run(r,1)
  assert.equal(r.cars[0].d,0)
  assert.ok(!r.done)
})

test('电脑车手的氮气分次使用，不在阈值附近每帧反复开启', () => {
  const r=start(1,false,1)
  run(r,120*60,gas,{...straight,length:10000})
  const uses=r.cars[1].uses
  assert.ok(uses>=2 && uses<=10)
})
