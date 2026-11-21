import { MathUtils, type OrthographicCamera, Spherical, Vector2, Vector3 } from 'three'
import type { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Subject } from './types'

type FocusTarget = Subject | 'painting'

const views = {
  desk: { center: [-0.334, 1.42, -2.37], direction: [2.7, 2.9, 11], height: 2.25 },
  books: { center: [-2.41, 1.72, -2.2], direction: [9, 3.4, 5.5], height: 1.7 },
  music: { center: [0.85, 2.35, -2.67], direction: [1.85, 2, 11], height: 1.18 },
  clock: { center: [-2.52, 1.18, -0.64], direction: [12, 2.3, 2.1], height: 1.04 },
  painting: { center: [-1.09, 2.31, -2.77], direction: [1.65, 1.35, 11], height: 1.45 },
} satisfies Record<
  FocusTarget,
  {
    center: [number, number, number]
    direction: [number, number, number]
    height: number
  }
>

interface Pose {
  position: Vector3
  target: Vector3
  zoom: number
  offset: Vector2
}
interface Selection {
  subject: FocusTarget
  point?: Vector3
}

export function createCameraDirector(
  camera: OrthographicCamera,
  controls: OrbitControls,
  home: Vector3,
  initialDirection: Vector3,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const offset = new Vector2()
  let width = 1,
    height = 1,
    verticalSize = 6.14
  let saved: Pose | null = null,
    selection: Selection | null = null
  let flight: { from: Pose; to: Pose; start: number; duration: number } | null = null
  function snapshot(): Pose {
    return {
      position: camera.position.clone(),
      target: controls.target.clone(),
      zoom: camera.zoom,
      offset: offset.clone(),
    }
  }
  function move(to: Pose) {
    // Flush residual orbit damping before a scripted move takes control.
    controls.enableDamping = false
    controls.update()
    controls.enableDamping = true
    flight = {
      from: snapshot(),
      to,
      start: performance.now(),
      duration: reduced ? 0 : 820,
    }
  }
  function applyProjection() {
    const halfHeight = verticalSize / 2,
      halfWidth = (halfHeight * width) / height
    camera.left = -halfWidth
    camera.right = halfWidth
    camera.top = halfHeight
    camera.bottom = -halfHeight
    camera.setViewOffset(
      width,
      height,
      offset.x * width,
      offset.y * height,
      width,
      height,
    )
  }
  function frame({ subject, point }: Selection) {
    const view = views[subject],
      target = point?.clone() ?? new Vector3(...view.center)
    const compact = window.innerWidth <= 650
    const hasPanel = subject !== 'painting'
    // Reserve the panel's column on desktop and the upper part of a portrait screen.
    const panelWidth = Math.min(310, window.innerWidth * 0.32)
    const inset = new Vector2()
    if (hasPanel) {
      if (compact) inset.y = -0.13
      else inset.x = (panelWidth + 28) / (2 * width)
    }
    const heightToShow = point && subject === 'books' ? 1.18 : view.height
    const desiredZoom = Math.min(
      verticalSize / heightToShow,
      (verticalSize * (width / height) * (compact || !hasPanel ? 0.86 : 0.6)) /
        (heightToShow * 0.85),
    )
    move({
      target,
      position: target
        .clone()
        .add(
          new Vector3(...view.direction)
            .normalize()
            .multiplyScalar(initialDirection.length()),
        ),
      zoom: desiredZoom,
      offset: inset,
    })
  }
  function focus(subject: FocusTarget, point?: Vector3) {
    saved ??= snapshot()
    selection = { subject, point }
    controls.minAzimuthAngle = 0.04
    controls.maxAzimuthAngle = 1.53
    controls.maxPolarAngle = 1.47
    controls.maxZoom = 15
    frame(selection)
  }
  function release() {
    if (!saved || !selection) return
    selection = null
    move(saved)
  }
  return {
    resize(w: number, h: number) {
      width = w
      height = h
      verticalSize = Math.max(7.18, 9.1 / (w / h))
      applyProjection()
      if (selection) frame(selection)
    },
    inspect: focus,
    focusPainting() {
      if (selection?.subject === 'painting') release()
      else focus('painting')
    },
    release,
    reset() {
      selection = null
      move({
        target: home.clone(),
        position: home.clone().add(initialDirection),
        zoom: 1,
        offset: new Vector2(),
      })
    },
    interrupt() {
      flight = null
    },
    tick(now: number) {
      if (!flight) return false
      const progress = flight.duration
        ? MathUtils.clamp((now - flight.start) / flight.duration, 0, 1)
        : 1
      const t = progress * progress * (3 - 2 * progress),
        { from, to } = flight
      camera.position.lerpVectors(from.position, to.position, t)
      controls.target.lerpVectors(from.target, to.target, t)
      camera.zoom = MathUtils.lerp(from.zoom, to.zoom, t)
      offset.lerpVectors(from.offset, to.offset, t)
      applyProjection()
      if (progress === 1) {
        flight = null
        if (!selection) {
          saved = null
          controls.minAzimuthAngle = 0.2
          controls.maxAzimuthAngle = 1.32
          controls.maxPolarAngle = 1.29
          controls.maxZoom = 2.2
        }
      }
      return true
    },
    key(event: KeyboardEvent) {
      const spherical = new Spherical().setFromVector3(
        camera.position.clone().sub(controls.target),
      )
      switch (event.key) {
        case 'ArrowLeft':
          spherical.theta -= 0.09
          break
        case 'ArrowRight':
          spherical.theta += 0.09
          break
        case 'ArrowUp':
          spherical.phi -= 0.06
          break
        case 'ArrowDown':
          spherical.phi += 0.06
          break
        case '+':
        case '=':
          camera.zoom = Math.min(controls.maxZoom, camera.zoom * 1.12)
          break
        case '-':
          camera.zoom = Math.max(controls.minZoom, camera.zoom / 1.12)
          break
        default:
          return false
      }
      flight = null
      event.preventDefault()
      camera.position.copy(controls.target).add(new Vector3().setFromSpherical(spherical))
      applyProjection()
      controls.update()
      return true
    },
  }
}
