import type { prepareArrivalSound } from '../audio/arrival'
import { context2D } from './dom'

const fadeMs = 420
const holdMs = 2000
const scatterMs = 840
const colors = ['#f6eee3', '#f6b178'] as const

function drawTitle() {
  const fontSize = Math.min(86, Math.max(34, Math.round(window.innerWidth * 0.064)))
  const width = Math.min(window.innerWidth * 0.92, fontSize * 7.6),
    height = fontSize * 3.6
  const ratio = Math.min(window.devicePixelRatio, 2)
  const mask = document.createElement('canvas')
  mask.width = Math.ceil(width * ratio)
  mask.height = Math.ceil(height * ratio)
  const ink = context2D(mask)
  ink.scale(ratio, ratio)
  ink.font = `850 ${fontSize}px "PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif`
  ink.textBaseline = 'middle'
  ink.fillStyle = colors[0]
  ink.fillText('木杉的', 2, fontSize * 1.22)
  ink.fillStyle = colors[1]
  ink.fillText('数字小屋', 2, fontSize * 2.37)

  const data = ink.getImageData(0, 0, mask.width, mask.height).data
  const step = Math.max(2, Math.floor(fontSize / 25))
  const particles = []
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const alpha =
        data[(Math.floor(y * ratio) * mask.width + Math.floor(x * ratio)) * 4 + 3] / 255
      if (alpha < 0.16) continue
      particles.push({
        x,
        y,
        alpha,
        color: y < fontSize * 1.8 ? colors[0] : colors[1],
        travel: fontSize * (0.18 + Math.random() * 1.35),
        rise: fontSize * (Math.random() - 0.78),
        delay: 0.22 * (1 - x / (fontSize * 4.2)) + 0.1 * Math.random(),
      })
    }
  }
  return { mask, width, height, ratio, step, particles }
}

export async function finishArrival(
  layer: HTMLElement,
  sound: ReturnType<typeof prepareArrivalSound>,
) {
  const { mask, width, height, ratio, step, particles } = drawTitle()
  const canvas = document.createElement('canvas')
  canvas.width = mask.width
  canvas.height = mask.height
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  canvas.className = 'arrival-type'
  const ink = context2D(canvas)
  ink.scale(ratio, ratio)
  layer.setAttribute('aria-label', '木杉的数字小屋')
  layer.classList.add('title')
  layer.replaceChildren(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let playedExit = false
  await new Promise<void>((resolve) => {
    const start = performance.now()
    sound.cue('appear')
    function frame(now: number) {
      const elapsed = now - start
      const scatter = Math.max(0, Math.min(1, (elapsed - fadeMs - holdMs) / scatterMs))
      ink.clearRect(0, 0, width, height)
      if (scatter === 0 || reduced) {
        ink.globalAlpha = Math.min(1, elapsed / fadeMs) * (1 - scatter)
        ink.drawImage(mask, 0, 0, width, height)
      } else {
        const blend = Math.min(1, scatter / 0.14)
        if (blend < 1) {
          ink.globalAlpha = 1 - blend
          ink.drawImage(mask, 0, 0, width, height)
        }
        for (const p of particles) {
          const t = Math.max(0, (scatter - p.delay) / (1 - p.delay))
          ink.globalAlpha = p.alpha * blend * (1 - t) ** 1.45
          ink.fillStyle = p.color
          ink.fillRect(
            p.x + p.travel * t * t,
            p.y + p.rise * t,
            step * (1 - t * 0.55),
            step * (1 - t * 0.55),
          )
        }
      }
      if (scatter > 0 && !playedExit) {
        playedExit = true
        if (scatter < 0.5) sound.cue('disperse')
      }
      if (scatter < 1) requestAnimationFrame(frame)
      else resolve()
    }
    requestAnimationFrame(frame)
  })
  sound.dispose()
  layer.classList.add('done')
  window.setTimeout(() => layer.remove(), 300)
}
