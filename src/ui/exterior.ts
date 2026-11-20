import type { Daylight } from '../scene/sun'
import { context2D } from './dom'

// A fixed seed keeps the landscape still when the lighting changes.
function randomSource() {
  let seed = 73
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

function paintFoliage(canvas: HTMLCanvasElement, mode: Daylight['mode']) {
  canvas.width = 680
  canvas.height = 500
  const ink = context2D(canvas)
  const random = randomSource()
  const palette = {
    day: ['#172f2b', '#46664a', '#91a565'],
    dusk: ['#252b26', '#70532b', '#d29a48'],
    night: ['#0b171d', '#293a2c', '#8c7137'],
  }[mode]
  function branch(x: number, y: number, length: number, angle: number, depth: number) {
    ink.save()
    ink.translate(x, y)
    ink.rotate(angle)
    ink.lineWidth = depth * 1.7 + 1
    ink.strokeStyle = palette[0]
    ink.beginPath()
    ink.moveTo(0, 0)
    ink.quadraticCurveTo(length * 0.4, -length * 0.12, length, 0)
    ink.stroke()
    for (let i = 1; i < 7; i++) {
      const position = (length * i) / 7
      for (const side of [-1, 1]) {
        ink.save()
        ink.translate(position, -Math.sin((i / 7) * Math.PI) * length * 0.05)
        ink.rotate(side * (0.4 + random() * 0.7))
        const size = 24 + random() * 38
        const color = ink.createLinearGradient(0, 0, size, size * 0.25)
        color.addColorStop(0, palette[0])
        color.addColorStop(0.55, palette[1])
        color.addColorStop(1, palette[2])
        ink.fillStyle = color
        ink.beginPath()
        ink.moveTo(0, 0)
        ink.bezierCurveTo(size * 0.15, -size * 0.38, size * 0.7, -size * 0.28, size, 0)
        ink.bezierCurveTo(size * 0.6, size * 0.28, size * 0.2, size * 0.38, 0, 0)
        ink.fill()
        ink.strokeStyle = `${palette[2]}55`
        ink.lineWidth = 0.65
        ink.beginPath()
        ink.moveTo(0, 0)
        ink.lineTo(size * 0.86, 0)
        ink.stroke()
        ink.restore()
      }
    }
    if (depth > 0) {
      branch(length * 0.5, 0, length * 0.65, 0.6, depth - 1)
      branch(length * 0.77, 0, length * 0.57, -0.46, depth - 1)
    }
    ink.restore()
  }
  branch(-45, 68, 330, 0.12, 2)
  branch(20, -40, 260, 1.22, 1)
}

function paintClouds(canvas: HTMLCanvasElement, mode: Daylight['mode']) {
  const width = 1600,
    height = 1000
  canvas.width = width
  canvas.height = height
  const ink = context2D(canvas)
  const random = randomSource()
  const color = {
    day: ['243, 242, 225', '153, 180, 181'],
    dusk: ['255, 186, 151', '115, 109, 142'],
    night: ['109, 134, 176', '40, 60, 99'],
  }[mode]
  for (const [cx, cy, size] of [
    [230, 205, 110],
    [1260, 260, 140],
    [80, 650, 180],
    [1510, 720, 175],
  ]) {
    for (let i = 0; i < 40; i++) {
      const x = cx + (random() - 0.5) * size * 4
      const y = cy + (random() - 0.5) * size * 0.75
      const radius = size * (0.25 + random() * 0.7)
      const glow = ink.createRadialGradient(x, y, 0, x, y, radius)
      glow.addColorStop(0, `rgba(${i % 3 === 0 ? color[0] : color[1]}, 0.12)`)
      glow.addColorStop(0.6, `rgba(${color[1]}, 0.05)`)
      glow.addColorStop(1, `rgba(${color[1]}, 0)`)
      ink.fillStyle = glow
      ink.save()
      ink.translate(x, y)
      ink.scale(1, 0.52)
      ink.translate(-x, -y)
      ink.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      ink.restore()
    }
  }
}

export function mountExterior(host: HTMLElement) {
  host.innerHTML = `<div class="exterior-stars"></div>
    <div class="exterior-orb"></div>
    <canvas class="exterior-clouds"></canvas>
    <div class="exterior-haze"></div>
    <div class="exterior-reflection"></div>
    <canvas class="exterior-foliage foliage-near"></canvas>
    <canvas class="exterior-foliage foliage-far"></canvas>
    <div class="exterior-leaves">${'<i></i>'.repeat(5)}</div>`
  const stars = host.querySelector('.exterior-stars')
  const random = randomSource()
  for (let i = 0; i < 65; i++) {
    const star = document.createElement('i')
    star.style.cssText = `left:${random() * 100}%;top:${random() * 55}%;--size:${1 + random() * 1.5}px;--delay:${-random() * 8}s`
    stars?.append(star)
  }
  let mode: Daylight['mode'] | undefined
  function update() {
    const next = document.body.dataset.light
    if ((next !== 'day' && next !== 'dusk' && next !== 'night') || next === mode) return
    mode = next
    const clouds = host.querySelector<HTMLCanvasElement>('.exterior-clouds')
    if (clouds) paintClouds(clouds, mode)
    for (const canvas of host.querySelectorAll<HTMLCanvasElement>('.exterior-foliage'))
      paintFoliage(canvas, mode)
  }
  const observer = new MutationObserver(update)
  observer.observe(document.body, { attributes: true, attributeFilter: ['data-light'] })
  update()
  return () => observer.disconnect()
}
