import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { rigBlinds } from './blinds'
import { bindClockFace } from './clock'
import { lighting } from './lighting'
import { createSurfaceEffects } from './materials'
import { assetId, interactionFor } from './objects'
import { installStripLights } from './strip-lights'
import { displayTexture, shadowTexture } from './textures'
import type { Interaction, LightMode, RoomController, Subject } from './types'

const anchorPoints = {
  clock: [-2.49, 1.38, -0.65],
  window: [-2.72, 2.45, 0.26],
  lamp: [-1.63, 1.4, -2.41],
  desk: [0.09, 1.76, -2.2],
  books: [-2.22, 1.86, -2.02],
  music: [1.11, 2.61, -2.57],
}
const colorTarget = new THREE.Color()
export async function mountRoom(
  host: HTMLElement,
  pins: HTMLElement[],
  onOpen: (subject: Subject) => void,
  onFixture: (fixture: 'window' | 'lamp', active: boolean) => void,
): Promise<RoomController> {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  renderer.setClearColor(0, 0)
  host.append(renderer.domElement)
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute('aria-label', '三维小屋，方向键旋转，加减键缩放，零键复位')
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-5, 5, 4, -4, 0.05, 100)
  const home = new THREE.Vector3(0, 1.51, 0),
    startVector = new THREE.Vector3(9, 5.1, 9.8)
  const environment = new RoomEnvironment(),
    pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(environment, 0.04).texture
  environment.dispose()
  pmrem.dispose()
  scene.environmentIntensity = 0.25
  camera.position.copy(home).add(startVector)
  const controls = new OrbitControls(camera, canvas)
  controls.target.copy(home)
  controls.enableDamping = true
  controls.dampingFactor = 0.085
  controls.enablePan = false
  controls.rotateSpeed = 0.6
  controls.zoomSpeed = 0.75
  controls.minAzimuthAngle = 0.2
  controls.maxAzimuthAngle = 1.32
  controls.minPolarAngle = 0.69
  controls.maxPolarAngle = 1.29
  controls.minZoom = 0.78
  controls.maxZoom = 2.2
  controls.update()
  const hemi = new THREE.HemisphereLight(0xf4e8e0, 0x896958, 1.48)
  scene.add(hemi)
  const key = new THREE.DirectionalLight(0xffdfc4, 2.55)
  key.position.set(3.25, 7.6, 4.1)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  Object.assign(key.shadow.camera, {
    left: -4.9,
    right: 4.9,
    top: 5,
    bottom: -5,
    near: 0.2,
    far: 19,
  })
  key.shadow.normalBias = 0.012
  key.shadow.bias = -0.00016
  scene.add(key)
  const sun = new THREE.DirectionalLight(0xffb36b, 3.5)
  sun.position.set(-5.85, 4.15, -1.28)
  sun.target.position.set(1.1, 0.25, 0.74)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, {
    left: -4,
    right: 4,
    top: 4,
    bottom: -4,
    near: 0.25,
    far: 15,
  })
  sun.shadow.normalBias = 0.01
  scene.add(sun, sun.target)
  const lamp = new THREE.PointLight(0xffa64c, 4, 3.2, 2)
  lamp.position.set(-1.64, 1.39, -2.32)
  const screen = new THREE.PointLight(0x5ee7f0, 2.2, 2.8, 2)
  screen.position.set(-0.32, 1.39, -2.15)
  scene.add(lamp, screen)
  const shelfGlow = new THREE.PointLight(0xffa340, 1.4, 2.5, 2)
  shelfGlow.position.set(-2.48, 2.0, 1.95)
  const windowBounce = new THREE.PointLight(0xffb369, 4.5, 4.8, 2)
  windowBounce.position.set(-2.32, 1.7, -0.21)
  scene.add(shelfGlow, windowBounce)
  const underbed = new THREE.PointLight(0xff8e33, 0.9, 1.35, 2)
  underbed.position.set(-1.33, 0.09, 2.55)
  scene.add(underbed)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(9.5, 9.5),
    new THREE.MeshBasicMaterial({
      map: shadowTexture(),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -0.17
  scene.add(shadow)
  let windowMat: THREE.MeshStandardMaterial | undefined,
    mode = (document.body.dataset.light ?? 'dusk') as LightMode,
    lightMoving = true,
    resetting = false,
    dirty = true
  const gltf = await new GLTFLoader().loadAsync('/models/room.glb')
  gltf.scene.updateMatrixWorld(true)
  const setClosure = rigBlinds(gltf.scene)
  const setStripLights = installStripLights(gltf.scene)
  let lampOn = true,
    closed = false,
    closure = 0
  let paintTime: ((date: Date) => void) | undefined
  let diffuser: THREE.MeshStandardMaterial | undefined
  const { sunWash, nightSky, daySky, gradeSky, windowLight, wallFalloff } =
    createSurfaceEffects()
  const pickables: THREE.Mesh[] = [],
    hoverMaterials = new Map<
      THREE.MeshStandardMaterial,
      { object: Interaction; base: THREE.Color; amount: number }
    >()
  gltf.scene.traverse((obj) => {
    if (
      !(obj instanceof THREE.Mesh) ||
      !(obj.material instanceof THREE.MeshStandardMaterial)
    )
      return
    const materials: THREE.MeshStandardMaterial[] = Array.isArray(obj.material)
      ? obj.material
      : [obj.material]
    obj.castShadow = !materials.every(
      (m) => m.transparent || /E011|E007|E008/.test(m.name),
    )
    obj.receiveShadow = true
    for (const mat of materials) {
      if (mat.name === 'E026_Display_LiveTexture') {
        paintTime = bindClockFace(mat)
        paintTime(new Date())
      }
      if (mat.name === 'E028_AmberOpalDiffuser') diffuser = mat
      if (mat.name === 'E029_Display_LiveTexture') {
        mat.color.set(0x30484d)
        mat.emissive.set(0xffffff)
        mat.emissiveMap = displayTexture()
        mat.emissiveIntensity = 0.94
        mat.roughness = 0.72
        mat.needsUpdate = true
      }
      if (mat.name.includes('Sunset city panorama')) {
        windowMat = mat
        gradeSky(mat)
      }
      if (mat.name.startsWith('E002 | Mineral')) wallFalloff(mat, false)
      if (mat.name.startsWith('E003 | Mineral')) wallFalloff(mat, true)
      if (/^E0(15|17|18|19|20|21|22)/.test(mat.name)) windowLight(mat)
      if (mat.name.startsWith('E015') && mat.map) mat.color.multiplyScalar(1.6)
      if (mat.name.includes('Brushed midnight cotton')) mat.color.multiplyScalar(1.7)
      if (mat.transparent) mat.depthWrite = false
    }
    const object = interactionFor(assetId(obj))
    obj.userData.corner = object
    pickables.push(obj)
    if (object && object !== 'window') {
      for (const material of materials) {
        if (
          material.emissive &&
          material.emissive.getHex() === 0 &&
          !hoverMaterials.has(material)
        ) {
          hoverMaterials.set(material, {
            object,
            base: material.emissive.clone(),
            amount: 0,
          })
        }
      }
    }
  })
  scene.add(gltf.scene)
  gltf.scene.updateMatrixWorld(true)
  const anchorEntries = Object.entries(anchorPoints).flatMap(([id, p]) => {
    const pin = pins.find((el) => el.dataset.object === id)
    return pin ? [[pin, new THREE.Vector3(...p)] as const] : []
  })
  const projected = new THREE.Vector3(),
    hoverColor = new THREE.Color(0.042, 0.022, 0.009)
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    const aspect = w / h,
      verticalSize = Math.max(6.14, 8.55 / aspect)
    camera.left = (-verticalSize * aspect) / 2
    camera.right = -camera.left
    camera.top = verticalSize / 2
    camera.bottom = -camera.top
    camera.updateProjectionMatrix()
    dirty = true
  }
  new ResizeObserver(resize).observe(host)
  resize()
  const pointer = new THREE.Vector2(),
    ray = new THREE.Raycaster()
  let pressed: { x: number; y: number } | null = null,
    hover: Interaction | null = null,
    hoverMoving = false
  const pointers = new Set()
  function objectAt(event: PointerEvent): Interaction | null {
    const box = canvas.getBoundingClientRect()
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      (-(event.clientY - box.top) / box.height) * 2 + 1,
    )
    ray.setFromCamera(pointer, camera)
    return ray.intersectObjects(pickables, false)[0]?.object.userData.corner ?? null
  }
  function highlight(id: Interaction | null) {
    if (id !== hover) hoverMoving = true
    hover = id
    for (const pin of pins) pin.classList.toggle('hovered', pin.dataset.object === id)
    canvas.style.cursor = id ? 'pointer' : 'grab'
  }
  canvas.addEventListener('pointerdown', (e) => {
    pointers.add(e.pointerId)
    pressed = pointers.size === 1 ? { x: e.clientX, y: e.clientY } : null
    resetting = false
  })
  canvas.addEventListener('pointermove', (e) => {
    if (pressed) {
      canvas.style.cursor = 'grabbing'
      return
    }
    if (e.pointerType === 'mouse') highlight(objectAt(e))
  })
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId)
    if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 5) {
      const id = objectAt(e)
      if (id === 'window' || id === 'lamp') toggleFixture(id)
      else if (id) onOpen(id)
    }
    pressed = null
    highlight(null)
  })
  canvas.addEventListener('pointercancel', (e) => {
    pointers.delete(e.pointerId)
    pressed = null
    highlight(null)
  })
  canvas.addEventListener('pointerleave', () => {
    if (hover) highlight(null)
  })
  controls.addEventListener('change', () => {
    dirty = true
  })
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  function toggleFixture(fixture: 'window' | 'lamp') {
    if (fixture === 'window') closed = !closed
    else lampOn = !lampOn
    onFixture(fixture, fixture === 'window' ? closed : lampOn)
    transitionTime = 0
    lightMoving = true
  }
  function reset() {
    resetting = true
    controls.update()
  }
  canvas.addEventListener('keydown', (e) => {
    const s = new THREE.Spherical().setFromVector3(
      camera.position.clone().sub(controls.target),
    )
    if (e.key === 'ArrowLeft') s.theta -= 0.09
    else if (e.key === 'ArrowRight') s.theta += 0.09
    else if (e.key === 'ArrowUp') s.phi -= 0.06
    else if (e.key === 'ArrowDown') s.phi += 0.06
    else if (e.key === '+' || e.key === '=')
      camera.zoom = Math.min(controls.maxZoom, camera.zoom * 1.12)
    else if (e.key === '-') camera.zoom = Math.max(controls.minZoom, camera.zoom / 1.12)
    else if (e.key === '0') reset()
    else return
    e.preventDefault()
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(s))
    camera.updateProjectionMatrix()
    controls.update()
    dirty = true
  })
  const goal = home.clone().add(startVector)
  let last = performance.now(),
    transitionTime = 0,
    visible = true
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting
    if (visible) dirty = true
  }).observe(host)
  function render(now: number) {
    requestAnimationFrame(render)
    const dt = Math.min((now - last) / 1000, 0.08)
    last = now
    if (document.hidden || !visible) return
    const t = reduced ? 1 : 1 - Math.exp(-dt * 6)
    if (resetting) {
      camera.position.lerp(goal, t)
      controls.target.lerp(home, t)
      camera.zoom += (1 - camera.zoom) * t
      camera.updateProjectionMatrix()
      dirty = true
      if (camera.position.distanceTo(goal) < 0.006 && Math.abs(camera.zoom - 1) < 0.002) {
        camera.position.copy(goal)
        controls.target.copy(home)
        camera.zoom = 1
        camera.updateProjectionMatrix()
        resetting = false
      }
    }
    controls.update()
    if (lightMoving) {
      const desiredClosure = closed ? 1 : 0
      closure += (desiredClosure - closure) * t
      if (Math.abs(desiredClosure - closure) < 0.002) closure = desiredClosure
      setClosure(closure)
      const transmission = 1 - 0.93 * closure
      const l = lighting[mode]
      transitionTime += dt
      for (const [light, intensity, color] of [
        [hemi, l.sky, l.skyColor],
        [key, l.key, l.keyColor],
        [sun, l.sun * transmission, l.sunColor],
        [lamp, lampOn ? l.lamp : 0],
        [screen, l.screen],
      ] as const) {
        light.intensity += (intensity - light.intensity) * t
        if (color) light.color.lerp(colorTarget.setHex(color), t)
      }
      nightSky.value += ((mode === 'night' ? 1 : 0) - nightSky.value) * t
      setStripLights(nightSky.value)
      underbed.intensity = 0.8 + 2.4 * nightSky.value
      if (diffuser)
        diffuser.emissiveIntensity +=
          ((lampOn ? 1.85 : 0) - diffuser.emissiveIntensity) * t
      daySky.value += ((mode === 'day' ? 1 : 0) - daySky.value) * t
      sunWash.value +=
        ((mode === 'dusk' ? 0.94 : mode === 'day' ? 0.45 : 0) * transmission -
          sunWash.value) *
        t
      windowBounce.intensity +=
        ((mode === 'dusk' ? 4.5 : mode === 'day' ? 2.2 : 0.25) * transmission -
          windowBounce.intensity) *
        t
      scene.environmentIntensity +=
        ((mode === 'night' ? 0.09 : mode === 'day' ? 0.45 : 0.25) -
          scene.environmentIntensity) *
        t
      if (windowMat) {
        windowMat.emissiveIntensity += (l.window - windowMat.emissiveIntensity) * t
        windowMat.emissive.lerp(colorTarget.setHex(l.tint), t)
      }
      lightMoving = transitionTime < 1.5
      dirty = true
    }
    if (hoverMoving) {
      hoverMoving = false
      for (const [mat, h] of hoverMaterials) {
        const target = hover === h.object ? 1 : 0
        h.amount += (target - h.amount) * (reduced ? 1 : 1 - Math.exp(-dt * 14))
        if (Math.abs(target - h.amount) > 0.01) hoverMoving = true
        mat.emissive.copy(hoverColor).multiplyScalar(h.amount).add(h.base)
      }
      dirty = true
    }
    if (!dirty) return
    renderer.render(scene, camera)
    for (const [pin, point] of anchorEntries) {
      projected.copy(point).project(camera)
      pin.style.left = `${(projected.x + 1) * 50}%`
      pin.style.top = `${(1 - projected.y) * 50}%`
      pin.style.visibility =
        Math.abs(projected.x) > 0.96 || Math.abs(projected.y) > 0.94
          ? 'hidden'
          : 'visible'
    }
    dirty = false
  }
  mode = (document.body.dataset.light ?? 'dusk') as LightMode
  render(performance.now())
  return {
    reset,
    toggleFixture,
    setTime(date) {
      paintTime?.(date)
      dirty = true
    },
    changeLight(value) {
      mode = value
      transitionTime = 0
      lightMoving = true
    },
  }
}
