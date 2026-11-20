import { prepareArrivalSound } from './audio/arrival'
import { currentTrack, type Track, toggleTrack } from './audio/soundscape'
import type { LightMode, RoomController, Subject } from './scene/types'
import { localTime, watchLocalTime } from './time'
import { finishArrival } from './ui/arrival'
import { content } from './ui/content'
import { drawIcons } from './ui/controls'
import { getElement, getElements } from './ui/dom'

const stage = getElement('#stage'),
  detail = getElement('#detail'),
  panel = getElement('#panel-content')
const ambient = getElement<HTMLButtonElement>('#ambient')
let room: RoomController | undefined
let previousFocus: HTMLElement | null = null
let mode: LightMode = 'dusk'
drawIcons()
function setMode(value: LightMode) {
  mode = value
  document.body.dataset.light = value
  for (const button of getElements('[data-mode]'))
    button.setAttribute('aria-pressed', String(button.dataset.mode === value))
  for (const button of getElements('[data-test-light]'))
    button.classList.toggle('on', button.dataset.testLight === value)
  room?.changeLight(value)
}
function syncSound() {
  const track = currentTrack()
  ambient.setAttribute('aria-pressed', String(!!track))
  ambient.setAttribute('aria-label', track ? '关闭环境音' : '开启环境音')
  for (const button of getElements('[data-track]')) {
    const on = track === button.dataset.track
    button.textContent = on ? '暂停' : '播放'
    button.classList.toggle('on', on)
    button.setAttribute('aria-pressed', String(on))
  }
}
async function play(track: Track) {
  try {
    await toggleTrack(track)
  } catch {
    getElement('#status').textContent = '当前浏览器无法播放环境音'
  }
  syncSound()
}
function openPanel(subject: Subject) {
  const item = content[subject]
  if (detail.inert)
    previousFocus =
      document.activeElement instanceof HTMLElement ? document.activeElement : null
  const art = item.art ? `<img class="panel-art" src="/art/${item.art}.png" alt="">` : ''
  panel.innerHTML = `${art}<h2 id="panel-title">${item.title}</h2>${item.intro ? `<p>${item.intro}</p>` : ''}${item.body()}`
  if (subject === 'clock') updateClockPanel(new Date())
  if (!detail.inert && !matchMedia('(prefers-reduced-motion: reduce)').matches)
    panel.animate([{ opacity: 0.1 }, { opacity: 1 }], { duration: 250 })
  stage.classList.add('inspecting')
  getElement('#pins').inert = true
  detail.inert = false
  detail.setAttribute('aria-hidden', 'false')
  detail.dataset.open = subject
  getElement('#close-detail').focus({ preventScroll: true })
  syncSound()
}
const calendar = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full' })
function updateClockPanel(now: Date) {
  const readout = panel.querySelector('time')
  if (!readout) return
  readout.dateTime = now.toISOString()
  readout.textContent = localTime(now)
  getElement('.clock-date').textContent = calendar.format(now)
}
const stopClock = watchLocalTime((now) => {
  room?.setTime(now)
  updateClockPanel(now)
})
import.meta.hot?.dispose(stopClock)
function closePanel() {
  if (detail.inert) return
  room?.releaseFocus()
  stage.classList.remove('inspecting')
  getElement('#pins').inert = false
  delete detail.dataset.open
  detail.inert = true
  detail.setAttribute('aria-hidden', 'true')
  previousFocus?.focus({ preventScroll: true })
}
detail.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest('button')
  if (button?.dataset.track) void play(button.dataset.track as Track)
  if (button?.dataset.testLight) setMode(button.dataset.testLight as LightMode)
})
getElement('#close-detail').onclick = closePanel
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closePanel()
})
for (const button of getElements('[data-mode]'))
  button.onclick = () => setMode(button.dataset.mode as LightMode)
ambient.onclick = () => void play(currentTrack() ?? 'breeze')
for (const button of getElements('#home,#reset'))
  button.onclick = () => {
    closePanel()
    room?.reset()
  }

const pins = [
  { id: 'window', label: '关闭窗帘', x: 38, y: 32 },
  { id: 'lamp', label: '关闭台灯', x: 56, y: 42 },
  { id: 'clock', label: '电子闹钟', x: 33, y: 47 },
  { id: 'desk', label: '工作台', x: 66, y: 48 },
  { id: 'books', label: '灵感书架', x: 50, y: 31 },
  { id: 'music', label: '房间电台', x: 81, y: 33 },
] as const
const markers = pins.map(({ id, label, x, y }) => {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pin'
  button.dataset.object = id
  button.setAttribute('aria-label', label)
  button.innerHTML = `<span>${label}</span>`
  button.style.left = `${x}%`
  button.style.top = `${y}%`
  if (id === 'window' || id === 'lamp') {
    button.classList.add('fixture-pin')
    button.onclick = () => room?.toggleFixture(id)
  } else
    button.onclick = () => {
      if (room) room.inspect(id)
      else openPanel(id)
    }
  getElement('#pins').append(button)
  return button
})
async function start() {
  const arrivalSound = prepareArrivalSound()
  try {
    const { mountRoom } = await import('./scene/room')
    room = await mountRoom(
      getElement('#canvas-slot'),
      markers,
      openPanel,
      () => {
        closePanel()
        room?.reset()
      },
      (fixture, active) => {
        const label =
          fixture === 'window'
            ? active
              ? '打开窗帘'
              : '关闭窗帘'
            : active
              ? '关闭台灯'
              : '打开台灯'
        const button = getElement(`[data-object="${fixture}"]`)
        button.setAttribute('aria-label', label)
        button.setAttribute('aria-pressed', String(active))
        const caption = button.querySelector('span')
        if (caption) caption.textContent = label
      },
    )
    room.changeLight(mode)
    stage.classList.add('ready')
  } catch (error) {
    console.warn('小屋使用静态预览', error)
    stage.classList.add('fallback')
    for (const pin of getElements<HTMLButtonElement>('.fixture-pin')) pin.hidden = true
    getElement('#status').textContent = '当前为静态预览'
  }
  await finishArrival(getElement('#arrival'), arrivalSound)
  stage.inert = false
}
void start()
