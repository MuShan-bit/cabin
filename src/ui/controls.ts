import { getElements } from './dom'

const paths: Record<string, string> = {
  audio: '<path d="M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4"/>',
  reset: '<path d="M4 10a8 8 0 1 1 1.1 7M4 4v6h6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
}
export function drawIcons() {
  for (const el of getElements('[data-icon]'))
    el.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[el.dataset.icon ?? '']}</svg>`
}
