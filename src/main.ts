import { daylightAt } from './scene/sun'
import type { CharacterAvailability, RoomController, Subject } from './scene/types'
import { localTime, watchLocalTime } from './time'
import { finishArrival } from './ui/arrival'
import { content } from './ui/content'
import { drawIcons } from './ui/controls'
import { getElement, getElements } from './ui/dom'

const stage = getElement('#stage'),
  detail = getElement('#detail'),
  panel = getElement('#panel-content'),
  status = getElement('#status')
const lifecycle = new AbortController()
const { signal } = lifecycle
let room: RoomController | undefined
let previousFocus: HTMLElement | null = null
import.meta.hot?.dispose(() => lifecycle.abort())
drawIcons()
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
}
const calendar = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'full' })
function updateClockPanel(now: Date) {
  const readout = panel.querySelector('time')
  if (!readout) return
  readout.dateTime = now.toISOString()
  readout.textContent = localTime(now)
  getElement('.clock-date').textContent = calendar.format(now)
}
function syncTime(now: Date) {
  const daylight = daylightAt(now)
  document.body.dataset.light = daylight.mode
  room?.setTime(now, daylight)
  updateClockPanel(now)
}
const stopClock = watchLocalTime(syncTime)
import.meta.hot?.dispose(stopClock)
function closePanel() {
  room?.releaseFocus()
  hidePanel()
}
function hidePanel() {
  if (detail.inert) return
  stage.classList.remove('inspecting')
  getElement('#pins').inert = false
  delete detail.dataset.open
  detail.inert = true
  detail.setAttribute('aria-hidden', 'true')
  previousFocus?.focus({ preventScroll: true })
}
getElement('#close-detail').onclick = closePanel
document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape') closePanel()
  },
  { signal },
)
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
const characterNotices: Partial<Record<CharacterAvailability, string>> = {
  seated: '角色已坐下',
  lying: '角色已躺下',
  unavailable: '角色暂不可用',
}
function setCharacterState(state: CharacterAvailability) {
  status.textContent = characterNotices[state] ?? ''
}
signal.addEventListener(
  'abort',
  () => {
    for (const marker of markers) marker.remove()
  },
  { once: true },
)
async function start() {
  try {
    const { mountRoom } = await import('./scene/room')
    room = await mountRoom(
      getElement('#canvas-slot'),
      markers,
      (subject) => (subject ? openPanel(subject) : hidePanel()),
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
      {
        onState: setCharacterState,
        onBlocked: () => {
          status.textContent = '无法到达该位置'
        },
      },
      signal,
    )
    if (signal.aborted) return
    syncTime(new Date())
  } catch (error) {
    if (signal.aborted) return
    console.warn('小屋使用静态预览', error)
    stage.classList.add('fallback')
    for (const pin of getElements<HTMLButtonElement>('.fixture-pin')) pin.hidden = true
    status.textContent = '当前为静态预览'
  }
  const arrival = document.querySelector<HTMLElement>('#arrival')
  if (arrival) await finishArrival(arrival)
  if (!signal.aborted) stage.inert = false
}
void start()
