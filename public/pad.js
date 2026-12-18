const el = id => document.getElementById(id)
const panel = document.querySelector('aside')
const notice = document.querySelector('output')
let timeout
function toast(message) {
  clearTimeout(timeout)
  notice.hidden = false
  notice.textContent = message
  timeout = setTimeout(() => notice.hidden = true, 3200)
}

const defaults = {
  auto: false, sensitivity: '1', haptics: true, flip: false, size: 100, horizontal: 0, vertical: 0
}
const prefs = { ...defaults, name: '' }
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem('apex.pad')))
} catch {}
prefs.token ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('')

function applyPreferences() {
  try { localStorage.setItem('apex.pad', JSON.stringify(prefs)) } catch {}
  el('auto').setAttribute('aria-pressed', prefs.auto)
  el('deck').classList.toggle('flip', prefs.flip)
  el('pedals').style.setProperty('--x', prefs.horizontal + '%')
  el('pedals').style.setProperty('--y', prefs.vertical + '%')
  el('pedals').style.setProperty('--size', prefs.size / 100)
  for (const field of panel.querySelectorAll('input,select')) {
    field[field.type === 'checkbox' ? 'checked' : 'value'] = prefs[field.id]
  }
}
applyPreferences()
function buzz(duration) {
  if (prefs.haptics && !document.hidden) navigator.vibrate?.(duration)
}

let socket, room, player, dash, reconnectTimer, stopped = false, online = false
function send(data) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(data))
}
function connection(message, connected = false) {
  online = connected
  el('status').textContent = message
  el('status').classList.toggle('live',connected)
  if (!connected) {
    el('phase').textContent = message
    for (const id of ['action','ready','camera','lobby']) el(id).hidden = true
  }
}
function connect() {
  if (stopped || socket?.readyState < 2) return
  clearTimeout(reconnectTimer)
  const link = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/pad')
  socket = link
  link.onopen = () => send({ type:'join', token:prefs.token, name:prefs.name })
  link.onmessage = e => {
    if (link !== socket || stopped) return
    const data = JSON.parse(e.data)
    if (data.type === 'room') updateRoom(data)
    if (data.type === 'dash' && online) updateDash(data)
    if (data.type === 'error') {
      toast(data.message)
      if (!online) {
        connection('暂未加入')
        el('phase').textContent = data.message
        reconnectTimer = setTimeout(() => {
          if (!online && !stopped && socket === link) send({ type:'join', token:prefs.token, name:prefs.name })
        }, 4000)
      }
    }
  }
  link.onclose = e => {
    if (socket !== link || stopped) return
    clearControls()
    // A newer tab has taken control. Rejoining automatically would evict it in turn.
    if (e.code === 4001) {
      stopped = true
      connection('已断开')
      toast('请刷新页面重新加入')
      return
    }
    connection('正在重连')
    reconnectTimer = setTimeout(connect, 1050)
  }
}

const commands = {
  lobby:['start','开始比赛'], race:['pause','暂停'], paused:['resume','继续'], results:['again','再来一局']
}
function onGrid() { return room?.grid.includes(room.me) }
function updateRoom(data) {
  const self = data.players.find(p => p.id === data.me)
  if (!self) return
  const changed = room?.phase !== data.phase
  if (changed && data.phase === 'race' && !suspended && !document.hidden) requestAnimationFrame(() => input(true))
  room = data
  player = self
  if (changed && !['countdown','race'].includes(data.phase)) clearControls()
  const host = data.host === data.me
  connection(host ? '房主' : '在线', true)
  document.documentElement.style.setProperty('--player', self.color)
  el('identity').textContent = 'P' + self.id
  el('nickname').textContent = self.name
  el('model').textContent = data.kart ? 'COMET 07' : 'VELA 9'
  el('ready').hidden = data.phase !== 'lobby'
  el('ready').classList.toggle('on', self.ready)
  el('ready').textContent = self.ready ? '已准备' : '准备'
  el('camera').hidden = !onGrid() || data.phase !== 'race'
  el('lobby').hidden = !host || data.phase === 'lobby'
  const command = commands[data.phase]
  el('action').hidden = !host || !command
  if (command) el('action').textContent = command[1]
  if (changed && ['lobby','countdown'].includes(data.phase)) {
    dash = undefined
    el('speed').textContent = '0'
    el('energy').textContent = '100%'
    el('charge').style.width = '100%'
    el('rank').textContent = '–'
  }
  showPhase()
}
function showPhase() {
  const phases = {
    lobby: player.ready ? '已准备' : '等待准备',
    race: dash?.finished ? '已冲线' : '比赛中',
    paused:'已暂停', countdown:dash?.count || '准备发车', results:'比赛结束'
  }
  el('phase').textContent = room.phase !== 'lobby' && !onGrid() ? '等待下一局' : phases[room.phase]
}
function updateDash(data) {
  if (!onGrid() || room.phase === 'lobby') return
  if (data.finished && !dash?.finished) {
    clearControls()
    buzz([60,40,100])
  } else if (data.hit > (dash?.hit || 0)) buzz(90)
  else if (data.pads > (dash?.pads || 0) || (data.nitro && !dash?.nitro)) buzz([15,10,30])
  else if (data.count !== dash?.count && (data.count || dash?.count)) buzz(38)
  dash = data
  el('speed').textContent = data.speed
  el('rank').textContent = data.rank + '/' + data.total
  el('energy').textContent = data.energy + '%'
  el('charge').style.width = data.energy + '%'
  showPhase()
}

const pedals = new Map()
let wheelPointer, steering = 0, previous
function input(force = false, release = false) {
  const pressed = new Set(pedals.values())
  const brake = pressed.has('brake')
  const nitro = !brake && pressed.has('nitro')
  const gas = !brake && (pressed.has('gas') || nitro || (prefs.auto && !release && room?.phase === 'race'))
  const packet = {type:'input', gas, brake, nitro, steer:steering}
  const next = JSON.stringify(packet)
  if (next === previous && !force) return
  previous = next
  for (const id of ['gas','brake','nitro']) el(id).classList.toggle('on',packet[id])
  el('wheel').classList.toggle('on',wheelPointer !== undefined)
  el('rotor').style.transform = 'rotate(' + steering * 115 + 'deg) scale(' + (wheelPointer === undefined ? 1 : .975) + ')'
  if (online && onGrid() && (release || (panel.hidden && !document.hidden && !dash?.finished &&
      ['race','countdown'].includes(room.phase)))) send(packet)
}
function clearControls() {
  pedals.clear()
  wheelPointer = undefined
  steering = 0
  input(true,true)
}
function steer(e) {
  // Locked portrait screens use a clockwise-rotated deck, so horizontal motion follows screen Y.
  const portrait = matchMedia('(orientation: portrait)').matches
  const wheel = el('wheel').getBoundingClientRect()
  const delta = portrait ? e.clientY - wheel.y - wheel.height/2 : e.clientX - wheel.x - wheel.width/2
  const normalized = Math.max(0, Math.abs(delta) / wheel.width - .028) / .37
  steering = Math.sign(delta) * Math.min(1, Math.round(normalized * prefs.sensitivity * 1000)/1000)
  input()
}
el('steering').onpointerdown = e => {
  if (e.button !== 0 || wheelPointer !== undefined) return
  e.currentTarget.setPointerCapture(e.pointerId)
  wheelPointer = e.pointerId
  buzz(8)
  steer(e)
}
function press(e) {
  // Capture preserves release events, hit-testing separately permits sliding between pedals.
  const target = document.elementFromPoint(e.clientX,e.clientY)?.closest('#pedals button')
  if (target && pedals.get(e.pointerId) !== target.id) buzz(14)
  pedals.set(e.pointerId, target?.id)
  input()
}
el('drive').onpointerdown = e => {
  if (e.button !== 0) return
  e.currentTarget.setPointerCapture(e.pointerId)
  press(e)
}
window.addEventListener('pointermove', e => {
  if (wheelPointer === e.pointerId) steer(e)
  else if (pedals.has(e.pointerId)) press(e)
})
for (const event of ['pointerup','pointercancel','lostpointercapture']) {
  window.addEventListener(event, e => {
    if (e.pointerId === wheelPointer) {
      wheelPointer = undefined
      steering = 0
    } else if (!pedals.delete(e.pointerId)) return
    input(true)
  })
}
window.addEventListener('contextmenu', e => e.preventDefault())
let suspended = false
for (const event of ['blur','pagehide']) window.addEventListener(event, () => {
  suspended = true
  clearControls()
})
for (const event of ['focus','pageshow','pointerdown']) window.addEventListener(event, () => suspended = false)
window.addEventListener('orientationchange',clearControls)
setInterval(() => {
  if (online && onGrid() && room.phase === 'race' && !suspended && !document.hidden && panel.hidden && !dash?.finished) input(true)
},80)

let lock
async function wake() {
  if (lock && !lock.released) return
  try { lock = await navigator.wakeLock?.request('screen') } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearControls()
  else { connect(); wake() }
})
window.addEventListener('online',connect)
el('fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) return await document.exitFullscreen()
    await document.documentElement.requestFullscreen()
    await screen.orientation?.lock?.('landscape').catch(()=>{})
  } catch { toast('浏览器不支持全屏，请横握手机') }
}
el('auto').onclick = () => { prefs.auto = !prefs.auto; applyPreferences(); input(true); buzz(18) }
el('ready').onclick = () => { send({type:'ready', ready:!player.ready}); buzz(20); wake() }
el('action').onclick = () => send({type:'action', action:commands[room.phase][0]})
el('camera').onclick = () => send({type:'action', action:'camera'})
el('settings').onclick = () => {
  clearControls()
  panel.hidden = false
  panel.scrollTop = 0
  el('name').value = prefs.name || player?.name || ''
}
function done() {
  const name = el('name').value.trim()
  if (name && name !== player?.name) {
    prefs.name = name
    send({type:'name', name})
  }
  applyPreferences()
  panel.hidden = true
  input(true)
}
panel.onsubmit = e => { e.preventDefault(); done() }
el('done').onclick = done
panel.onclick = e => { if (e.target === panel) done() }
panel.oninput = e => {
  const field = e.target
  if (field.id === 'name') return
  const name = el('name').value
  prefs[field.id] = field.type === 'checkbox' ? field.checked : field.value
  applyPreferences()
  el('name').value = name
}
el('reset').onclick = () => { Object.assign(prefs,defaults); applyPreferences() }
el('leave').onclick = () => {
  stopped = true
  clearControls()
  send({type:'leave'})
  socket?.close()
  panel.hidden = true
  connection('已退出')
  toast('刷新页面可重新加入')
}
el('lobby').onclick = () => { done(); send({type:'action',action:'lobby'}) }
connect()
wake()
