import type { CharacterCommand } from './scene/character'
import { daylightAt } from './scene/sun'
import type { CharacterAvailability, RoomController, Subject } from './scene/types'
import { localTime, watchLocalTime } from './time'
import { finishArrival, loadArrivalArt } from './ui/arrival'
import { content } from './ui/content'
import { drawIcons } from './ui/controls'
import { getElement, getElements } from './ui/dom'
import { mountExterior } from './ui/exterior'

const stage = getElement('#stage'),
  detail = getElement('#detail'),
  panel = getElement('#panel-content')
const lifecycle = new AbortController()
const { signal } = lifecycle
let room: RoomController | undefined
let previousFocus: HTMLElement | null = null
const arrivalArt = loadArrivalArt(daylightAt(new Date()).mode)
const stopExterior = mountExterior(getElement('#exterior'))
import.meta.hot?.dispose(stopExterior)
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
  if (detail.inert) return
  room?.releaseFocus()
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
const characterActions = getElement('#character-actions')
const characterStatus = getElement('#character-status')
const characterButtons = getElements<HTMLButtonElement>('#character-actions button')
let noticeTimer = 0
function showCharacterNotice(message: string, duration?: number) {
  window.clearTimeout(noticeTimer)
  characterStatus.textContent = message
  if (duration) noticeTimer = window.setTimeout(() => showCharacterNotice(''), duration)
}
function setCharacterState(state: CharacterAvailability) {
  const focusedButton = characterButtons.find(
    (button) => button === document.activeElement,
  )
  const unavailable = state === 'unavailable'
  const loading = state === 'loading'
  characterActions.dataset.state = state
  characterActions.hidden = unavailable || loading
  showCharacterNotice(unavailable ? '角色暂不可用' : loading ? '正在加载角色' : '')
  for (const button of characterButtons) {
    const command = button.dataset.command
    button.disabled =
      unavailable ||
      loading ||
      (command === 'chair' && state === 'seated') ||
      (command === 'bed' && state === 'lying') ||
      (command === 'stand' && (state === 'standing' || state === 'walking'))
  }
  if (focusedButton?.disabled && !characterActions.hidden) {
    const next =
      characterButtons.find(
        (button) => button.dataset.command === 'stand' && !button.disabled,
      ) ?? characterButtons.find((button) => !button.disabled)
    next?.focus({ preventScroll: true })
  }
}
for (const button of characterButtons) {
  button.addEventListener(
    'click',
    () => {
      if (!room?.commandCharacter(button.dataset.command as CharacterCommand)) {
        showCharacterNotice('当前无法执行此操作', 2200)
      }
    },
    { signal },
  )
}
signal.addEventListener(
  'abort',
  () => {
    for (const marker of markers) marker.remove()
    setCharacterState('loading')
  },
  { once: true },
)
async function start() {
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
      {
        onState: setCharacterState,
        onBlocked: () => showCharacterNotice('无法到达该位置', 2200),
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
    getElement('#status').textContent = '当前为静态预览'
    setCharacterState('unavailable')
  }
  stage.inert = false
  const art = await arrivalArt
  const arrival = document.querySelector<HTMLElement>('#arrival')
  if (arrival && !signal.aborted) await finishArrival(arrival, art)
}
void start()
