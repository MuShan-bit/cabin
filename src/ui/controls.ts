import type { LightMode } from '../scene/types'
import { getElements } from './dom'
export const modes: LightMode[] = ['day', 'dusk', 'night']
export const labels: Record<LightMode, string> = {
  day: '白昼',
  dusk: '黄昏',
  night: '夜晚',
}
const paths: Record<string, string> = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  sunset: '<path d="M3 16h18M5 20h14M7 15a5 5 0 1 1 10 0M12 3v3M3 8l2 2m14 0 2-2"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
  audio: '<path d="M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1.1 7M4 4v6h6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
}
export function drawIcons() {
  for (const el of getElements('[data-icon]'))
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[el.dataset.icon ?? '']}</svg>`
}
