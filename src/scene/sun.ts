export interface Daylight {
  direction: [number, number, number]
  mode: 'day' | 'dusk' | 'night'
}

const radians = Math.PI / 180

// The window faces south (-X), with east along +Z. Keep the cabin's Shanghai latitude.
const latitude = 31.23 * radians
const longitudeOffset = 121.47 - 120
const dayMs = 86_400_000

/** NOAA's fractional-year approximation, using the same local civil time as the clock face.
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 */
export function daylightAt(date: Date): Daylight {
  const year = date.getFullYear()
  const jan1 = Date.UTC(year, 0, 1)
  const daysInYear = (Date.UTC(year + 1, 0, 1) - jan1) / dayMs
  const minutes = date.getHours() * 60 + date.getMinutes()
  const day = (Date.UTC(year, date.getMonth(), date.getDate()) - jan1) / dayMs
  const gamma = (2 * Math.PI * (day + minutes / 1440 - 0.5)) / daysInYear
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma))
  const dec =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma)
  const hourAngle = ((minutes + eqTime + 4 * longitudeOffset) / 4 - 180) * radians
  const meridian = Math.cos(dec) * Math.cos(hourAngle)
  const direction: Daylight['direction'] = [
    Math.cos(latitude) * Math.sin(dec) - Math.sin(latitude) * meridian,
    Math.sin(latitude) * Math.sin(dec) + Math.cos(latitude) * meridian,
    -Math.cos(dec) * Math.sin(hourAngle),
  ]
  // Civil twilight below the horizon, warm low-angle light just above it.
  const elevation = Math.asin(direction[1]) / radians
  return { direction, mode: elevation < -6 ? 'night' : elevation < 6 ? 'dusk' : 'day' }
}
