import {clock} from './race.js'

const lime = '#c2ff30', white = '#ffffff', ice = '#6deaff'
const ink = '#090d18', panel = '#090d18cc', muted = '#d6dfef'
const clamp = n => Math.min(1, Math.max(0,n))
const maps = new WeakMap()

// Only the cars and the highlighted upcoming stretch move. Share one map path
// across all viewports and derive it from the same centreline as physics.
function courseMap(t) {
  if (maps.has(t)) return maps.get(t)
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
  for (let d = 0; d < t.length; d += 12) {
    const {x,z} = t.at(d)
    left = Math.min(left,x)
    top = Math.min(top,z)
    right = Math.max(right,x)
    bottom = Math.max(bottom,z)
  }
  const scale = 99 / Math.max(right-left,bottom-top)
  function xy(d,lane=0) {
    const {x,z} = t.at(d,lane)
    return [(x-(right+left)*.5)*scale, (z-(bottom+top)*.5)*scale]
  }
  const path = new Path2D()
  for (let d = 0; d < t.length; d += 12) path.lineTo(...xy(d))
  path.closePath()
  const map = {path,xy,pads:t.pads.map(p=>xy(p.d)),start:xy(0)}
  maps.set(t,map)
  return map
}

function minimap(ctx,t,r,c,x,y,size) {
  const {path,xy,pads,start} = courseMap(t)
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size/128,size/128)
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.fillStyle = '#090d1899'
  ctx.beginPath()
  ctx.moveTo(-64,-64)
  ctx.lineTo(64,-64)
  ctx.lineTo(64,49)
  ctx.lineTo(49,64)
  ctx.lineTo(-64,64)
  ctx.closePath()
  ctx.fill()
  ctx.lineWidth = 8
  ctx.strokeStyle = ink
  ctx.stroke(path)
  ctx.lineWidth = 4
  ctx.strokeStyle = muted
  ctx.stroke(path)
  ctx.strokeStyle = lime
  ctx.beginPath()
  for (let j=0;j<=10;j++) ctx.lineTo(...xy(Math.min(t.length,c.d+t.length*j*.008)))
  ctx.stroke()
  ctx.fillStyle = ice
  for (const [u,v] of pads) ctx.fillRect(u-3,v-3,6,6)
  for (let i=0;i<8;i++) {
    const col = i%4, row = i>>2
    ctx.fillStyle = (row+col)%2 ? white : ink
    ctx.fillRect(start[0]-6+3*col,start[1]-3+3*row,3,3)
  }
  ctx.lineWidth = 1.8
  ctx.strokeStyle = ink
  for (const car of r.cars) {
    if (car===c) continue
    ctx.fillStyle = car.color
    ctx.beginPath()
    ctx.arc(...xy(car.d,car.x),4.8,0,Math.PI*2)
    ctx.fill()
    ctx.stroke()
  }
  const [u,v] = xy(c.d,c.x), [aheadX,aheadY] = xy(c.d+4,c.x)
  ctx.translate(u,v)
  ctx.rotate(Math.atan2(aheadX-u,v-aheadY)+Math.atan2(c.vx,Math.max(5,c.v)))
  ctx.fillStyle = lime
  ctx.beginPath()
  ctx.moveTo(0,-10)
  ctx.lineTo(7,7)
  ctx.lineTo(0,4)
  ctx.lineTo(-7,7)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

function streaks(ctx,w,h,time,power,nitro) {
  if (power<=0) return
  const count = power>.75 ? 38 : 22
  ctx.save()
  ctx.translate(w*.5,h*.48)
  ctx.scale(w,h)
  ctx.fillStyle = nitro ? ice : white
  for(let i=0;i<count;i++) {
    const phase = (time*(1.4+power)+i*.618)%1
    const y = (i*17%37-18)/16
    const side = i%2===0 ? -1 : 1
    const tip = side*(.37 + phase*.12)
    const end = tip+side*.12*power
    ctx.globalAlpha = power*(1-phase)*.48
    ctx.beginPath()
    ctx.moveTo(tip,tip*y)
    ctx.lineTo(end,end*y-.0028)
    ctx.lineTo(end,end*y+.0028)
    ctx.fill()
  }
  ctx.restore()
}

function slash(ctx,x,y,w,h,fill,lean=6) {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.moveTo(x+lean,y)
  ctx.lineTo(x+w+lean,y)
  ctx.lineTo(x+w,y+h)
  ctx.lineTo(x,y+h)
  ctx.closePath()
  ctx.fill()
}

function label(ctx,text,x,y,size,color=white,align='left',sans=false) {
  ctx.font = sans ? 'bold '+size+'px Arial, sans-serif' : size+'px Race, Arial, sans-serif'
  ctx.textAlign = align
  ctx.fillStyle = color
  ctx.fillText(text,x,y)
}

function speedometer(ctx,c,kart,w,h,gap,small) {
  const speed = Math.round(c.v*3.6)
  const gears = kart ? 5 : 7
  const range = c.v/(kart ? 48 : 83)*gears
  const gear = Math.min(gears,Math.floor(range)+1)
  const rev = clamp((gear===1 ? 0 : .42)+(range-gear+1)*(gear===1 ? 1 : .58))
  const width = small ? 146 : 214
  ctx.save()
  ctx.translate(w-gap-width-3,h-gap)
  const height = small ? 81 : 119
  slash(ctx,0,-height,width-10,height,panel,14)
  const bars = small ? 16 : 24
  const pitch = (width-19)/bars
  for (let i=0;i<bars;i++) {
    const x = 16+i*pitch
    slash(ctx,x,5-height,pitch-1.6,small?5:8,
      i>=rev*bars ? '#ffffff38' : i<bars*.8 ? lime : '#ff4d5f',2)
  }
  const x = width-15
  label(ctx,speed,x,-(small?45:66),small?52:79,white,'right')
  label(ctx,'KM/H',x,-(small?21:31),small?11:14,muted,'right',true)
  slash(ctx,15,small?-62:-89,small?26:36,small?31:43,lime,5)
  label(ctx,gear,small?30:35,small?-48:-69,small?28:39,ink,'center')
  label(ctx,'N₂O',10,small?-21:-31,small?11:14,ice,'left',true)
  label(ctx,Math.ceil(c.energy)+'%',small?38:47,small?-22:-32,small?15:19)
  const unit = (width-22)/bars
  for (let i=0;i<bars;i++) {
    const fraction = clamp(c.energy*bars/100-i)
    const x = 6+unit*i
    const y = small ? -13 : -20
    slash(ctx,x,y,unit-1.2,small?8:12,'#c9e3ff38',2)
    if (fraction>0) slash(ctx,x,y,(unit-1.2)*fraction,small?8:12,c.nitro?white:ice,2)
  }
  ctx.restore()
}

function alert(ctx,text,y,width,color=lime) {
  slash(ctx,-width/2-3,y-16,width,32,color)
  label(ctx,text,0,y,16,ink,'center',true)
}

function messages(ctx,c,r,online,w,h,small) {
  ctx.save()
  ctx.translate(w/2,0)
  if (r.end!==null) {
    const seconds = Math.max(0,Math.ceil(r.end-r.elapsed))
    alert(ctx,'剩余 '+seconds+' 秒',small?75:94,120,seconds<=5?'#ff916f':white)
  }
  if (c.finished!==null) {
    const y = h*.45
    slash(ctx,-113,y-41,210,85,panel,16)
    label(ctx,'第 '+c.rank+' 名  ·  已完赛',0,y-18,19,lime,'center',true)
    label(ctx,clock(c.finished),0,y+14,37,white,'center')
  } else if (r.count>0 || r.elapsed<.85) {
    const go = r.count<=0
    const number = go ? 'GO!' : Math.ceil(r.count)
    const phase = go ? 0 : Math.ceil(r.count)-r.count
    const size = Math.min(w*.28,h*.31,186)*(1-.14*phase)
    const y = h*.435
    ctx.font = size+'px Race, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.strokeStyle = '#0d1023b0'
    ctx.lineJoin = 'round'
    ctx.lineWidth = size*.067
    ctx.strokeText(number,0,y)
    ctx.fillStyle = go ? lime : white
    ctx.fillText(number,0,y)
    const pitch = size*.22
    for (let i=0;i<3;i++) {
      slash(ctx,pitch*(i-1.5),y+size*.44,pitch*.84,size*.046,
        go ? lime : i<=3-number ? '#ff4646' : '#131724b3',size*.012)
    }
  } else {
    const y = r.end!==null ? Math.max(h*.33,133) : Math.max(h*.23,small?77:97)
    if (!online && c.id!==0) alert(ctx,'手柄已断开',y,130,'#ff916f')
    else if (r.elapsed-c.passTime<1.2) alert(ctx,'超车成功',y,108)
    else if (c.drift) alert(ctx,r.kart && c.charge>.28?'漂移蓄力':'漂移',y,104)
    else if (c.nitro || c.boost>0) alert(ctx,c.nitro?'氮气加速':'加速',y,108,ice)
  }
  ctx.restore()
}

export function drawHUD(ctx,view,c,r,t,time,best,online) {
  ctx.save()
  ctx.translate(view.x,view.y)
  ctx.beginPath()
  ctx.rect(0,0,view.w,view.h)
  ctx.clip()
  const small = view.w<540 || view.h<355
  // Use the shorter constraint so even a narrow five-column split has enough
  // horizontal space for both instruments and a clear centreline.
  const scale = Math.min(1.5,view.w/(small?390:725),view.h/(small?270:488))
  if (!(scale>0)) {
    ctx.restore()
    return
  }
  ctx.scale(scale,scale)
  ctx.textBaseline = 'middle'
  const w = view.w/scale, h = view.h/scale
  const gap = small ? 12 : 22
  const distance = Math.max(c.d,0)
  const progress = clamp(distance/t.length)
  const power = c.nitro || c.boost>0 ? 1 : clamp(c.v/(r.kart?48:83)-.63)*1.1
  streaks(ctx,w,h,time,power,c.nitro)
  if (c.impact>.3) {
    ctx.strokeStyle = '#ff463caa'
    ctx.lineWidth = (c.impact-.3)*67
    ctx.strokeRect(0,0,w,h)
  }

  const size = small ? 88 : 134
  const tagH = small ? 31 : 37
  minimap(ctx,t,r,c,gap+size/2,gap+tagH+size/2,size)
  ctx.fillStyle = panel
  ctx.fillRect(gap,gap,size,tagH)
  ctx.fillStyle = c.color
  ctx.fillRect(gap,gap,6,tagH)
  label(ctx,'P'+(c.id||1),gap+12,gap+tagH/2-1,small?23:28)
  const connected = online || c.id===0
  if (!small) {
    label(ctx,c.id===0?'键盘':connected?'在线':'离线',gap+size-34,gap+tagH/2,13,muted,'right',true)
  }
  for (let i=0;i<3;i++) {
    ctx.fillStyle = connected ? lime : '#ff6750'
    ctx.fillRect(gap+size-25+i*6,gap+tagH/2+3-i*5,4,5+i*5)
  }

  const margin = view.x+view.w>=ctx.canvas.clientWidth-1 && view.y<2 ? 53/scale : 0
  const right = w-Math.max(gap,margin)
  const posW = small ? 94 : 138
  const posH = small ? 43 : 64
  slash(ctx,right-posW,gap,posW-9,posH,panel,9)
  label(ctx,c.rank,right-posW*.49,gap+posH*.45,small?37:57,lime,'right')
  label(ctx,'/ '+r.cars.length,right-posW*.43,gap+posH*.59,small?20:31)
  const barW = Math.min(356,(right-posW-gap-size-36)*.84)
  const left = (right-posW+gap+size-barW)/2
  if (barW>36) {
    slash(ctx,left,gap+2,barW,small?7:9,panel,3)
    if (progress>0) slash(ctx,left,gap+2,barW*progress,small?7:9,lime,3)
    for(const o of r.cars) {
      if (o===c) continue
      ctx.fillStyle = o.color
      ctx.fillRect(left+barW*clamp(o.d/t.length),gap,3,small?11:13)
    }
    ctx.fillStyle = white
    ctx.fillRect(left+barW*progress-1,gap,3,small?11:13)
    const mid = left+barW/2
    slash(ctx,mid-29,gap+13,54,24,panel,4)
    label(ctx,Math.floor(progress*100)+'%',mid,gap+24,19,white,'center')
  }

  const infoH = small ? 59 : 100
  const infoW = small ? 128 : 192
  const base = h-gap-infoH
  ctx.fillStyle = panel
  ctx.fillRect(gap,base,infoW,infoH)
  ctx.fillStyle = c.color
  ctx.fillRect(gap,base,4,infoH)
  const x = gap+13
  label(ctx,clock(c.finished??r.elapsed),x,base+(small?16:23),small?25:36)
  const dist = (distance/1000).toFixed(2)+' / '+(t.length/1000).toFixed(1)+' KM'
  label(ctx,dist,x,base+(small?42:57),small?17:23,lime)
  if (!small) {
    label(ctx,'最佳',x,base+83,13,muted,'left',true)
    label(ctx,clock(best),x+39,base+82,19,muted)
  }
  speedometer(ctx,c,r.kart,w,h,gap,small)
  messages(ctx,c,r,online,w,h,small)
  if (view.x>0 || view.y>0) {
    ctx.fillStyle = '#080d19'
    if (view.x>0) ctx.fillRect(0,0,2/scale,h)
    if (view.y>0) ctx.fillRect(0,0,w,2/scale)
  }
  ctx.restore()
}
