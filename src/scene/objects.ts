import type { Object3D } from 'three'
import type { Interaction } from './types'

export function assetId(object: Object3D): number {
  let node: Object3D | null = object
  while (node) {
    const match = String(node.userData.asset_id ?? node.name).match(/^E(\d{3})/)
    if (match) return Number(match[1])
    node = node.parent
  }
  return 0
}
export function interactionFor(id: number): Interaction | null {
  if (id === 26) return 'clock'
  if (id === 28) return 'lamp'
  if (id >= 6 && id <= 11) return 'window'
  if (id === 23 || id >= 53 || [16, 37, 38, 39, 40, 43, 44, 45, 46].includes(id))
    return 'books'
  if (id === 35 || id === 36) return 'music'
  if ((id >= 17 && id <= 21) || id === 52) return 'bed'
  if (id === 25) return 'chair'
  if (id === 29 || id === 33) return 'desk'
  if (id === 34) return 'painting'
  if (id === 41 || id === 42) return 'plant'
  return null
}
