import type { Daylight } from '../scene/sun'
import { context2D } from './dom'

const holdMs = 2000
const scatterMs = 950

export async function loadArrivalArt(mode: Daylight['mode']) {
  const image = new Image()
  image.src = `/art/arrival/title-${mode}.png`
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

async function titleMask(image: HTMLImageElement | null) {
  const mask = document.createElement('canvas')
  const ink = context2D(mask, { willReadFrequently: true })
  if (image) {
    // Trim transparent margins for consistent placement across the three generated assets.
    mask.width = image.naturalWidth
    mask.height = image.naturalHeight
    ink.drawImage(image, 0, 0)
    const { data } = ink.getImageData(0, 0, mask.width, mask.height)
    let left = mask.width,
      top = mask.height,
      right = 0,
      bottom = 0
    for (let y = 0; y < mask.height; y += 2)
      for (let x = 0; x < mask.width; x += 2) {
        if (data[(y * mask.width + x) * 4 + 3] < 60) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    left = Math.max(0, left - 40)
    top = Math.max(0, top - 40)
    const width = Math.min(mask.width - left, right - left + 40)
    const height = Math.min(mask.height - top, bottom - top + 40)
    mask.width = 960
    mask.height = Math.round((960 * height) / width)
    ink.drawImage(image, left, top, width, height, 0, 0, mask.width, mask.height)
  } else {
    await document.fonts
      .load('400 110px "Cabin Arrival"', '木杉的数字小屋')
      .catch(() => {})
    mask.width = 960
    mask.height = 440
    ink.textAlign = 'center'
    ink.font = '400 100px "Cabin Arrival",serif'
    ink.fillStyle = '#f6eee3'
    ink.fillText('木杉的', 480, 140)
    ink.font = '400 160px "Cabin Arrival",serif'
    ink.fillStyle = '#f6b178'
    ink.fillText('数字小屋', 480, 330)
  }
  return mask
}

export async function finishArrival(layer: HTMLElement, image: HTMLImageElement | null) {
  const mask = await titleMask(image)
  const { width, height } = mask
  const { data } = context2D(mask).getImageData(0, 0, width, height)
  const step = 5
  const particles: {
    x: number
    y: number
    alpha: number
    color: string
    travel: number
    rise: number
    delay: number
  }[] = []
  for (let y = 0; y < height; y += step)
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4
      if (data[i + 3] < 45) continue
      particles.push({
        x,
        y,
        alpha: data[i + 3] / 255,
        color: `rgb(${data[i]} ${data[i + 1]} ${data[i + 2]})`,
        travel: 35 + Math.random() * 190,
        rise: -25 - Math.random() * 110,
        delay: 0.24 * (1 - x / width) + 0.08 * Math.random(),
      })
    }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.className = 'arrival-type'
  const ink = context2D(canvas)
  layer.setAttribute('aria-label', '木杉的数字小屋')
  layer.classList.add('title')
  layer.replaceChildren(canvas)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  await new Promise<void>((resolve) => {
    let start: number | undefined
    function frame(now: number) {
      start ??= now
      const elapsed = now - start
      const scatter = Math.max(0, Math.min(1, (elapsed - holdMs) / scatterMs))
      ink.clearRect(0, 0, width, height)
      if (scatter === 0 || reduced) {
        ink.globalAlpha = Math.min(1, elapsed / 260) * (1 - scatter)
        ink.drawImage(mask, 0, 0)
      } else {
        const blend = Math.min(1, scatter / 0.3)
        if (blend < 1) {
          ink.globalAlpha = 1 - blend
          ink.drawImage(mask, 0, 0)
        }
        for (const p of particles) {
          const t = Math.max(0, (scatter - p.delay) / (1 - p.delay))
          ink.globalAlpha = p.alpha * blend * (1 - t) ** 1.6
          ink.fillStyle = p.color
          ink.fillRect(
            p.x + p.travel * t * t,
            p.y + p.rise * t,
            step * (1 - t * 0.7),
            step * (1 - t * 0.7),
          )
        }
      }
      if (scatter < 1) requestAnimationFrame(frame)
      else resolve()
    }
    requestAnimationFrame(frame)
  })
  layer.classList.add('done')
  window.setTimeout(() => layer.remove(), 300)
}
