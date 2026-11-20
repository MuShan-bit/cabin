import { context2D } from './dom'

const title = '木杉的数字小屋'
const storageKey = 'mushan-cabin:seen-title'

function firstVisit() {
  try {
    return localStorage.getItem(storageKey) !== '1'
  } catch {
    return true
  }
}

/** Sample the glyphs themselves so the same particles form and leave each character. */
async function playTitle(layer: HTMLElement) {
  const width = Math.min(window.innerWidth, 1060)
  const size = Math.min(88, Math.floor(width / 8.4))
  const height = size * 3
  const mask = document.createElement('canvas')
  mask.width = width
  mask.height = height
  const ink = context2D(mask)
  ink.font = `700 ${size}px "PingFang SC", system-ui, sans-serif`
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.fillText(title, width / 2, height / 2)
  const { data } = ink.getImageData(0, 0, width, height)
  const points: { x: number; y: number; dx: number; dy: number }[] = []
  const step = Math.max(2, Math.round(size / 29))
  for (let y = 0; y < height; y += step)
    for (let x = 0; x < width; x += step) {
      if (data[(y * width + x) * 4 + 3] < 105) continue
      const direction = Math.random() * Math.PI * 2,
        distance = size * (0.18 + Math.random() * 0.93)
      points.push({
        x,
        y,
        dx: Math.cos(direction) * distance,
        dy: Math.sin(direction) * distance,
      })
    }
  const canvas = document.createElement('canvas'),
    ratio = Math.min(devicePixelRatio, 2)
  canvas.width = width * ratio
  canvas.height = height * ratio
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  layer.classList.add('title')
  layer.setAttribute('aria-label', title)
  layer.replaceChildren(canvas)
  const context = context2D(canvas)
  context.scale(ratio, ratio)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  await new Promise<void>((resolve) => {
    const start = performance.now()
    function frame(now: number) {
      const progress = Math.min((now - start) / 1000, 1)
      const dispersion =
        progress < 0.28
          ? (1 - progress / 0.28) ** 2
          : Math.max(0, (progress - 0.72) / 0.28) ** 2
      context.clearRect(0, 0, width, height)
      context.globalAlpha = 1 - dispersion
      if (reduced) {
        context.drawImage(mask, 0, 0)
        context.globalCompositeOperation = 'source-in'
        context.fillStyle = '#ffe0b8'
        context.fillRect(0, 0, width, height)
        context.globalCompositeOperation = 'source-over'
      } else {
        context.fillStyle = '#ffdbac'
        for (const p of points)
          context.fillRect(
            p.x + p.dx * dispersion,
            p.y + p.dy * dispersion,
            step - 0.35,
            step - 0.35,
          )
      }
      if (progress < 1) requestAnimationFrame(frame)
      else resolve()
    }
    requestAnimationFrame(frame)
  })
}

export async function finishArrival(layer: HTMLElement) {
  if (firstVisit()) {
    await playTitle(layer)
    try {
      localStorage.setItem(storageKey, '1')
    } catch {
      /* Storage can be unavailable in private browsing. */
    }
  }
  layer.classList.add('done')
  window.setTimeout(() => layer.remove(), 300)
}
