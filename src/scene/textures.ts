import * as THREE from 'three'
import { context2D } from '../ui/dom'
export function displayTexture() {
  const c = document.createElement('canvas')
  c.width = 240
  c.height = 134
  const g = context2D(c),
    grad = g.createLinearGradient(0, 0, 0, 134)
  grad.addColorStop(0, '#285167')
  grad.addColorStop(0.65, '#76d5c7')
  grad.addColorStop(1, '#b4e7c6')
  g.fillStyle = grad
  g.fillRect(0, 0, 240, 134)
  g.fillStyle = '#d3f4d8'
  g.beginPath()
  g.arc(168, 48, 16, 0, Math.PI * 2)
  g.fill()
  for (const [y, color, offset] of [
    [85, '#5496a0', 14],
    [100, '#346f7e', 45],
    [116, '#244f68', 90],
  ] as const) {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, 134)
    for (let x = 0; x <= 243; x += 3)
      g.lineTo(
        x,
        y + Math.sin((x + offset) * 0.041) * 9 + Math.sin((x + offset) * 0.098) * 3,
      )
    g.lineTo(243, 134)
    g.fill()
  }
  g.fillStyle = '#c6e6d9'
  for (let i = 0; i < 5; i++) {
    g.fillRect(8, 8 + i * 17, 7, 7)
    g.fillRect(7, 17 + i * 17, 10, 1)
  }
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  return texture
}
export function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = context2D(c)
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(0,0,0,.65)')
  gradient.addColorStop(0.5, 'rgba(0,0,0,.45)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
