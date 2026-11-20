import type { Track } from './audio/soundscape'
import { currentTrack, toggleTrack } from './audio/soundscape'
import type { LightMode, RoomController, Subject } from './scene/types'
import { getElements as all, getElement as qs } from './ui/dom'

const paths: Record<string, string> = {
  compass:
    '<circle cx="12" cy="12" r="9"/><path d="m15.7 8.3-2.2 5.2-5.2 2.2 2.2-5.2z"/>',
  sun: '<circle cx="12" cy="12" r="3.7"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  sunset: '<path d="M3 16h18M5 20h14M7 15a5 5 0 1 1 10 0M12 3v3M3 8l2 2m14 0 2-2"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1.1 7M4 4v6h6"/>',
  mouse: '<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
}
for (const el of all('[data-icon]'))
  el.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths[el.dataset.icon ?? ''] +
    '</svg>'
const detail = qs<HTMLDialogElement>('#detail'),
  panel = qs('#panel-content'),
  stage = qs('#stage'),
  pins = all('.pin'),
  modeButtons = all('[data-mode]')
let room: RoomController | undefined
const modes: LightMode[] = ['day', 'dusk', 'night'],
  labels = { day: '白昼', dusk: '黄昏', night: '夜晚' }
function setMode(mode: LightMode) {
  document.body.dataset.light = mode
  modeButtons.forEach((b) => {
    const on = b.dataset.mode === mode
    b.classList.toggle('selected', on)
    b.setAttribute('aria-pressed', String(on))
  })
  for (const b of all('[data-test-light]'))
    b.classList.toggle('on', b.dataset.testLight === mode)
  room?.changeLight(mode)
}
for (const b of modeButtons) b.onclick = () => setMode(b.dataset.mode as LightMode)
setMode('dusk')
function focusRoom(state: boolean) {
  const from = stage.getBoundingClientRect()
  document.body.classList.toggle('focus', state)
  qs('.header').inert = state
  qs('.hero-copy').inert = state
  qs('#collection').inert = state
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const to = stage.getBoundingClientRect()
    stage.animate(
      [
        {
          transformOrigin: 'top left',
          transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.width / to.width},${from.height / to.height})`,
        },
        { transformOrigin: 'top left', transform: 'none' },
      ],
      { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' },
    )
  }
  requestAnimationFrame(() => {
    if (state) qs('#exit-focus').focus({ preventScroll: true })
    else qs('#explore').focus({ preventScroll: true })
  })
}
qs('#explore').onclick = () => focusRoom(true)
qs('#exit-focus').onclick = () => focusRoom(false)
qs('#reset').onclick = () => room?.reset()
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !detail.open && document.body.classList.contains('focus'))
    focusRoom(false)
})
function syncSound() {
  const active = currentTrack(),
    button = qs('#ambient')
  button.setAttribute('aria-pressed', String(!!active))
  button.setAttribute('aria-label', active ? '关闭环境音' : '开启环境音')
  for (const el of all('[data-track]')) {
    const on = el.dataset.track === active
    el.classList.toggle('on', on)
    el.textContent = on ? '暂停' : '播放'
    el.setAttribute('aria-pressed', String(on))
    el.setAttribute(
      'aria-label',
      (on ? '暂停' : '播放') + (el.dataset.track === 'rain' ? '夜雨' : '窗边晚风'),
    )
  }
}
async function play(name: Track) {
  try {
    await toggleTrack(name)
  } catch {
    qs('#hint').textContent = '当前浏览器无法播放环境音'
  }
  syncSound()
}
qs('#ambient').onclick = () => play(currentTrack() || 'breeze')
const notes = [
  [
    '把日落留在窗边',
    '我喜欢傍晚的房间。窗框把天空裁成两幅画，一边是还没褪去的橙色，一边是刚刚亮起的城市。每次调这间小屋的颜色，我都会先回到这扇窗前。',
  ],
  [
    '一个角落的配色手记',
    '先给木头留一层蜂蜜色，再让蓝绿色墙面把暖色托起来。最后只给屏幕一点亮青色。颜色少一点，房间里的每盏灯就更有自己的位置。',
  ],
  [
    '从平面走进三维',
    '等距视角让我想起小时候玩的像素游戏。一眼能看到整个房间，也能把注意力停在一盆绿植、一本书，或床边那条不起眼的灯带上。',
  ],
]
const content = {
  desk: {
    art: 'computer',
    title: '工作台',
    intro: '这里放着小屋里的两个交互实验。',
    body: () =>
      '<details open><summary>等距小屋</summary><p>用 Three.js 把独立模型组合成一个实时房间。转动视角，观察木纹、书脊与窗沿之间的细小阴影。</p><div class="mode-actions"><button data-tour>漫游场景</button></div></details><details><summary>一间房的三种光线</summary><p>切换时刻，看看屏幕的冷青色和床沿的暖光怎样改变房间。</p><div class="mode-actions">' +
      modes
        .map(
          (m) =>
            '<button data-test-light="' +
            m +
            '" class="' +
            (document.body.dataset.light === m ? 'on' : '') +
            '">' +
            labels[m] +
            '</button>',
        )
        .join('') +
      '</div></details>',
  },
  books: {
    art: 'books',
    title: '灵感书架',
    intro: '收在书架上的几篇小屋手记。',
    body: () =>
      notes
        .map(
          ([t, p], i) =>
            '<details ' +
            (i === 0 ? 'open' : '') +
            '><summary>' +
            t +
            '</summary><p>' +
            p +
            '</p></details>',
        )
        .join(''),
  },
  music: {
    art: 'headphones',
    title: '房间电台',
    intro: '挑一段声音，陪你在小屋里待一会儿。',
    body: () =>
      '<div class="track"><div><strong>窗边晚风</strong><small>微风与缓慢的和弦</small></div><button class="play-track" data-track="breeze">播放</button></div><div class="track"><div><strong>夜雨</strong><small>雨声与低音旋律</small></div><button class="play-track" data-track="rain">播放</button></div>',
  },
  about: {
    art: 'cabin',
    title: '你好，我是暮山。',
    intro:
      '我喜欢代码、细小的物件，还有一天快要结束时的光。把这些喜欢的东西放进同一个房间，就有了这间数字小屋。',
    body: () =>
      '<p>工作台上放作品，书架上收灵感，耳机里留着写代码时的环境音。希望你在这里，也能找到一个喜欢的角落。</p><div class="about-tags"><span>创意编程</span><span>三维设计</span><span>声音收藏</span></div>',
  },
}
function openPanel(id: Subject) {
  const item = content[id]
  if (!item) return
  panel.innerHTML =
    '<img class="panel-art" src="/art/' +
    item.art +
    '.png" alt=""><h2 id="panel-title">' +
    item.title +
    '</h2><p>' +
    item.intro +
    '</p>' +
    item.body()
  if (!detail.open) detail.showModal()
  syncSound()
  for (const b of all('[data-track]')) b.onclick = () => play(b.dataset.track as Track)
  for (const b of all('[data-test-light]'))
    b.onclick = () => setMode(b.dataset.testLight as LightMode)
  const tour = document.querySelector<HTMLButtonElement>('[data-tour]')
  if (tour)
    tour.onclick = () => {
      detail.close()
      focusRoom(true)
    }
}
for (const el of all('[data-open]'))
  el.onclick = () => openPanel(el.dataset.open as Subject)
for (const el of pins) el.onclick = () => openPanel(el.dataset.object as Subject)
qs('.panel-close').onclick = () => detail.close()
detail.addEventListener('click', (e) => {
  if (e.target === detail) {
    const r = detail.getBoundingClientRect()
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      detail.close()
  }
})
for (const link of all('[data-nav]'))
  link.onclick = (e) => {
    e.preventDefault()
    for (const a of all('[data-nav]')) a.classList.toggle('active', a === link)
    const id = link.dataset.nav
    if (id === 'room') window.scrollTo({ top: 0, behavior: 'smooth' })
    else {
      qs('#collection').scrollIntoView({ block: 'center', behavior: 'smooth' })
      all('.object-card')[0].focus({ preventScroll: true })
    }
  }
qs('.brand').onclick = (e) => {
  e.preventDefault()
  qs('[data-nav=room]').click()
  room?.reset()
}
const fallback = () => {
  stage.classList.remove('ready')
  qs('#hint').textContent = '点击光点，探索房间物件'
  qs('#reset').hidden = true
}
qs('#canvas-slot').addEventListener(
  'webglcontextlost',
  (e) => {
    e.preventDefault()
    fallback()
  },
  true,
)
import('./scene/room')
  .then(async ({ mountRoom }) => {
    room = await mountRoom(qs('#canvas-slot'), pins, openPanel, () =>
      setMode(modes[(modes.indexOf(document.body.dataset.light as LightMode) + 1) % 3]),
    )
    stage.classList.add('ready')
  })
  .catch((error) => {
    console.warn('房间使用静态预览', error)
    fallback()
  })
