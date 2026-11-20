export function getElement<T extends HTMLElement = HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector)
  if (!element) throw new Error(`缺少界面元素 ${selector}`)
  return element
}
export function getElements<T extends HTMLElement = HTMLElement>(selector: string): T[] {
  return Array.from(document.querySelectorAll<T>(selector))
}

export function context2D(
  canvas: HTMLCanvasElement,
  options?: CanvasRenderingContext2DSettings,
) {
  const context = canvas.getContext('2d', options)
  if (!context) throw new Error('浏览器无法创建二维画布')
  return context
}
