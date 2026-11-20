export function localTime(date: Date) {
  return [date.getHours(), date.getMinutes()]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}

/** Align every update to the device's next minute, including after a suspended tab resumes. */
export function watchLocalTime(update: (now: Date) => void) {
  let timer: number | undefined
  function refresh() {
    window.clearTimeout(timer)
    if (document.hidden) return
    const now = new Date()
    update(now)
    timer = window.setTimeout(refresh, 60_000 - (now.getTime() % 60_000))
  }
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pageshow', refresh)
  refresh()
  return () => {
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange', refresh)
    window.removeEventListener('pageshow', refresh)
  }
}
