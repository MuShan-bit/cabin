import { CanvasTexture, type MeshStandardMaterial, SRGBColorSpace } from 'three'
import { localTime } from '../time'
import { context2D } from '../ui/dom'

const digits = [
  'abcdef',
  'bc',
  'abdeg',
  'abcdg',
  'bcfg',
  'acdfg',
  'acdefg',
  'abc',
  'abcdefg',
  'abcdfg',
]
const segments: Record<string, readonly [number, number, number, number]> = {
  a: [13, 7, 67, 7],
  b: [72, 13, 72, 67],
  c: [72, 77, 72, 131],
  d: [13, 137, 67, 137],
  e: [8, 77, 8, 131],
  f: [8, 13, 8, 67],
  g: [13, 72, 67, 72],
}

export function bindClockFace(material: MeshStandardMaterial) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 262
  const ink = context2D(canvas),
    texture = new CanvasTexture(canvas)
  texture.flipY = false
  texture.colorSpace = SRGBColorSpace
  material.map = texture
  material.emissiveMap = texture
  material.color.setHex(0xffffff)
  material.emissive.setHex(0xffebcf)
  material.emissiveIntensity = 1.32
  material.needsUpdate = true
  return (date: Date) => {
    const time = localTime(date)
    ink.fillStyle = '#111519'
    ink.fillRect(0, 0, canvas.width, canvas.height)
    ink.lineCap = 'square'
    ink.lineWidth = 7
    ink.save()
    ink.translate(39, 58)
    const positions = [0, 101, 235, 336]
    for (const [i, digit] of [...time.replace(':', '')].entries()) {
      for (const [name, [x1, y1, x2, y2]] of Object.entries(segments)) {
        ink.strokeStyle = digits[Number(digit)].includes(name) ? '#fff0d6' : '#1c2021'
        ink.beginPath()
        ink.moveTo(positions[i] + x1, y1)
        ink.lineTo(positions[i] + x2, y2)
        ink.stroke()
      }
    }
    ink.fillStyle = '#fff0d6'
    ink.fillRect(204, 44, 8, 8)
    ink.fillRect(204, 95, 8, 8)
    ink.restore()
    texture.needsUpdate = true
  }
}
