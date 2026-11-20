import { MathUtils, Vector3 } from 'three'

// The model's window faces south (-X); east is +Z. Locate the cabin in Shanghai.
const latitude = MathUtils.degToRad(31.23)
const longitude = 121.47
const dayMs = 86_400_000

/** NOAA's fractional-year approximation, evaluated from UTC to avoid client timezone offsets.
 * https://gml.noaa.gov/grad/solcalc/solareqns.PDF
 */
export function sunDirectionAt(date: Date): Vector3 {
  const year = date.getUTCFullYear()
  const jan1 = Date.UTC(year, 0, 1)
  const daysInYear = (Date.UTC(year + 1, 0, 1) - jan1) / dayMs
  const gamma = (2 * Math.PI * ((date.getTime() - jan1) / dayMs - 0.5)) / daysInYear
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
  const utcMinutes =
    date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60
  const hourAngle = MathUtils.degToRad((utcMinutes + eqTime + 4 * longitude) / 4 - 180)
  const meridian = Math.cos(dec) * Math.cos(hourAngle)
  return new Vector3(
    Math.cos(latitude) * Math.sin(dec) - Math.sin(latitude) * meridian,
    Math.sin(latitude) * Math.sin(dec) + Math.cos(latitude) * meridian,
    -Math.cos(dec) * Math.sin(hourAngle),
  ).normalize()
}
