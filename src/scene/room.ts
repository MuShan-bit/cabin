import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { rigBlinds } from './blinds'
import { createCameraDirector } from './camera'
import { type CharacterController, loadCharacter } from './character'
import { arrangeCharacterChair, createCharacterNavigation } from './character-navigation'
import { bindClockFace } from './clock'
import { lighting } from './lighting'
import { createSurfaceEffects } from './materials'
import { assetId, interactionFor } from './objects'
import { installStripLights } from './strip-lights'
import { daylightAt } from './sun'
import { displayTexture, shadowTexture } from './textures'
import type { CharacterEvents, Interaction, RoomController, Subject } from './types'
import { bindWindowView } from './window-view'

const anchorPoints = {
  clock: [-2.49, 1.38, -0.65],
  window: [-2.72, 2.45, 0.26],
  lamp: [-1.63, 1.4, -2.41],
  desk: [-0.334, 1.42, -2.38],
  books: [-2.22, 1.86, -2.02],
  music: [1.11, 2.61, -2.57],
}
const colorTarget = new THREE.Color()
export async function mountRoom(
  host: HTMLElement,
  pins: HTMLElement[],
  onInspect: (subject: Subject | null) => void,
  onReset: () => void,
  onFixture: (fixture: 'window' | 'lamp', active: boolean) => void,
  characterEvents: CharacterEvents,
  signal: AbortSignal,
): Promise<RoomController> {
  signal.throwIfAborted()
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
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
  const environmentTarget = pmrem.fromScene(environment, 0.04)
  scene.environment = environmentTarget.texture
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
  RectAreaLightUniformsLib.init()
  const windowFill = new THREE.RectAreaLight(0xffbc86, 7.8, 2.45, 1.7)
  windowFill.position.set(-2.73, 1.96, -0.42)
  windowFill.rotation.y = -Math.PI / 2
  scene.add(windowFill)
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
    lightMoving = true,
    dirty = true
  const roomTextures = new Set<THREE.Texture>()
  function disposeRoom() {
    controls.dispose()
    const resources = new Set<{ dispose(): void }>()
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return
      resources.add(node.geometry)
      for (const material of [node.material].flat()) {
        resources.add(material)
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) roomTextures.add(value)
        }
      }
    })
    for (const resource of resources) resource.dispose()
    const images = new Set<ImageBitmap>()
    for (const texture of roomTextures) {
      const data = texture.source.data
      if (typeof ImageBitmap !== 'undefined' && data instanceof ImageBitmap)
        images.add(data)
      texture.dispose()
    }
    for (const image of images) image.close()
    key.shadow.dispose()
    sun.shadow.dispose()
    environmentTarget.dispose()
    renderer.dispose()
    canvas.remove()
  }
  const [roomResult, windowResult] = await Promise.allSettled([
    new GLTFLoader().loadAsync('/models/room.glb'),
    new THREE.TextureLoader().loadAsync('/art/window-rooflines.png'),
  ])
  if (roomResult.status === 'fulfilled') scene.add(roomResult.value.scene)
  if (
    roomResult.status === 'rejected' ||
    windowResult.status === 'rejected' ||
    signal.aborted
  ) {
    if (windowResult.status === 'fulfilled') windowResult.value.dispose()
    disposeRoom()
    if (roomResult.status === 'rejected') throw roomResult.reason
    if (windowResult.status === 'rejected') throw windowResult.reason
    throw signal.reason
  }
  const gltf = roomResult.value,
    rooflines = windowResult.value
  rooflines.flipY = false
  const initialTime = new Date()
  const daylight = daylightAt(initialTime)
  const solarDirection = new THREE.Vector3(...daylight.direction)
  let mode = daylight.mode
  const cloudTime = { value: 0 }
  gltf.scene.updateMatrixWorld(true)
  let setClosure: ReturnType<typeof rigBlinds>,
    setStripLights: ReturnType<typeof installStripLights>
  try {
    setClosure = rigBlinds(gltf.scene)
    setStripLights = installStripLights(gltf.scene)
  } catch (error) {
    rooflines.dispose()
    disposeRoom()
    throw error
  }
  let lampOn = true,
    closed = false,
    closure = 0
  let paintTime: ((date: Date) => void) | undefined
  let diffuser: THREE.MeshStandardMaterial | undefined
  const { solarVector, sunWash, nightSky, daySky, windowLight, wallFalloff } =
    createSurfaceEffects()
  nightSky.value = Number(mode === 'night')
  daySky.value = Number(mode === 'day')
  solarVector.value.copy(solarDirection)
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
    const mat = obj.material
    obj.castShadow = !mat.transparent && !/E011|E007|E008/.test(mat.name)
    obj.receiveShadow = true
    if (mat.name === 'E026_Display_LiveTexture') {
      if (mat.map) roomTextures.add(mat.map)
      if (mat.emissiveMap) roomTextures.add(mat.emissiveMap)
      paintTime = bindClockFace(mat)
      paintTime(initialTime)
    }
    if (mat.name === 'E028_AmberOpalDiffuser') diffuser = mat
    if (mat.name === 'E029_Display_LiveTexture') {
      if (mat.emissiveMap) roomTextures.add(mat.emissiveMap)
      mat.color.set(0x30484d)
      mat.emissive.set(0xffffff)
      mat.emissiveMap = displayTexture()
      mat.emissiveIntensity = 0.94
      mat.roughness = 0.72
      mat.needsUpdate = true
    }
    if (mat.name.includes('Sunset city panorama')) {
      windowMat = mat
      bindWindowView(mat, rooflines, solarVector, daySky, nightSky, cloudTime)
    }
    if (mat.name.startsWith('E002 | Mineral')) wallFalloff(mat, false)
    if (mat.name.startsWith('E003 | Mineral')) wallFalloff(mat, true)
    if (/^E0(15|17|18|19|20|21|22)/.test(mat.name)) windowLight(mat)
    if (mat.name.startsWith('E015') && mat.map) mat.color.multiplyScalar(1.6)
    if (mat.name.includes('Brushed midnight cotton')) mat.color.multiplyScalar(1.7)
    if (mat.transparent) mat.depthWrite = false
    const object = interactionFor(assetId(obj))
    obj.userData.corner = object
    pickables.push(obj)
    if (object && object !== 'window') {
      if (mat.emissive.getHex() === 0 && !hoverMaterials.has(mat)) {
        hoverMaterials.set(mat, {
          object,
          base: mat.emissive.clone(),
          amount: 0,
        })
      }
    }
  })
  gltf.scene.updateMatrixWorld(true)
  const anchorEntries = Object.entries(anchorPoints).flatMap(([id, p]) => {
    const pin = pins.find((el) => el.dataset.object === id)
    return pin ? [[pin, new THREE.Vector3(...p)] as const] : []
  })
  const projected = new THREE.Vector3(),
    hoverColor = new THREE.Color(0.042, 0.022, 0.009)
  const director = createCameraDirector(camera, controls, home, startVector)
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    director.resize(w, h)
    dirty = true
  }
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(host)
  resize()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const foliage = gltf.scene.getObjectByName('E041_Root')
  const foliageRest = foliage?.rotation.z ?? 0
  const swayDuration = 1.2
  let swayTime = swayDuration
  let character: CharacterController | undefined
  const characterMaterials = new Set<THREE.MeshStandardMaterial>()
  function updateCharacterFill() {
    const fill = 0.02 * closure + nightSky.value * (0.045 + 0.135 * closure)
    for (const material of characterMaterials) material.emissiveIntensity = fill
  }
  async function mountCharacter() {
    let restoreChair: (() => void) | undefined
    try {
      restoreChair = arrangeCharacterChair(gltf.scene)
      const navigation = createCharacterNavigation(gltf.scene)
      const loaded = await loadCharacter(
        navigation,
        (state) => {
          if (character && !signal.aborted) characterEvents.onState(state)
        },
        reduced,
      )
      if (signal.aborted) {
        loaded.dispose()
        return
      }
      character = loaded
      scene.add(character.object)
      character.object.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return
        for (const material of [node.material].flat()) {
          if (
            !(material instanceof THREE.MeshStandardMaterial) ||
            material.emissive.getHex()
          )
            continue
          material.emissive.copy(material.color)
          characterMaterials.add(material)
        }
      })
      updateCharacterFill()
      canvas.setAttribute(
        'aria-label',
        '三维小屋，点击地面行走，点击椅子坐下，点击床躺下，方向键旋转，加减键缩放，零键复位',
      )
      renderer.shadowMap.needsUpdate = true
      dirty = true
      characterEvents.onState(character.state)
    } catch (error) {
      if (signal.aborted) return
      restoreChair?.()
      renderer.shadowMap.needsUpdate = true
      dirty = true
      console.warn('角色加载失败', error)
      characterEvents.onState('unavailable')
    }
  }
  const pointer = new THREE.Vector2(),
    ray = new THREE.Raycaster()
  let pressed: { x: number; y: number; id: number } | null = null,
    hover: Interaction | null = null,
    hoverMoving = false
  const pointers = new Set<number>()
  function hitAt(event: PointerEvent) {
    const box = canvas.getBoundingClientRect()
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      (-(event.clientY - box.top) / box.height) * 2 + 1,
    )
    ray.setFromCamera(pointer, camera)
    return ray.intersectObjects(pickables, false)[0]
  }
  const surfaceNormal = new THREE.Vector3(),
    normalMatrix = new THREE.Matrix3()
  function isGround(hit: THREE.Intersection) {
    const id = assetId(hit.object)
    const normal = hit.face?.normal
    if ((id !== 15 && id !== 22) || !normal) return false
    normalMatrix.getNormalMatrix(hit.object.matrixWorld)
    return surfaceNormal.copy(normal).applyNormalMatrix(normalMatrix).y > 0.8
  }
  function highlight(id: Interaction | null, ground = false) {
    if (id !== hover) hoverMoving = true
    hover = id
    for (const pin of pins) pin.classList.toggle('hovered', pin.dataset.object === id)
    canvas.style.cursor = id ? 'pointer' : ground ? 'crosshair' : 'grab'
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      pointers.add(e.pointerId)
      pressed =
        pointers.size === 1 && e.button === 0
          ? { x: e.clientX, y: e.clientY, id: e.pointerId }
          : null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (pointers.size) {
        if (!pressed || Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 4) {
          pressed = null
          director.interrupt()
          canvas.style.cursor = 'grabbing'
        }
        return
      }
      if (e.pointerType === 'mouse') {
        const hit = hitAt(e)
        highlight(
          hit?.object.userData.corner ?? null,
          !!(character && hit && isGround(hit)),
        )
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      pointers.delete(e.pointerId)
      if (
        e.button === 0 &&
        pressed?.id === e.pointerId &&
        Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) <= 4
      ) {
        const hit = hitAt(e)
        const object = hit?.object
        const id: Interaction | undefined = object?.userData.corner
        if (id === 'window' || id === 'lamp') toggleFixture(id)
        else if (id === 'chair' || id === 'bed') {
          const rest = id === 'chair' ? 'seated' : 'lying'
          if (character && character.state !== rest && !character.command(id)) {
            characterEvents.onBlocked()
          }
        } else if (id === 'painting') {
          onInspect(null)
          director.focusPainting()
        } else if (id === 'plant') {
          if (!reduced && swayTime >= swayDuration) swayTime = 0
        } else if (id) {
          const book =
            id === 'books' && object && assetId(object) >= 53
              ? new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3())
              : undefined
          inspect(id, book)
        } else if (character && hit && isGround(hit) && !character.walkTo(hit.point)) {
          characterEvents.onBlocked()
        }
      }
      pressed = null
      highlight(null)
    },
    { signal },
  )
  canvas.addEventListener(
    'pointercancel',
    (e) => {
      pointers.delete(e.pointerId)
      pressed = null
      highlight(null)
    },
    { signal },
  )
  canvas.addEventListener('pointerleave', () => highlight(null), { signal })
  controls.addEventListener('change', () => {
    dirty = true
  })
  function toggleFixture(fixture: 'window' | 'lamp') {
    if (fixture === 'window') closed = !closed
    else lampOn = !lampOn
    onFixture(fixture, fixture === 'window' ? closed : lampOn)
    transitionTime = 0
    lightMoving = true
  }
  function inspect(subject: Subject, point?: THREE.Vector3) {
    director.inspect(subject, point)
    onInspect(subject)
  }
  canvas.addEventListener('wheel', () => director.interrupt(), { passive: true, signal })
  canvas.addEventListener(
    'keydown',
    (event) => {
      if (event.key === '0') {
        event.preventDefault()
        onReset()
        return
      }
      if (director.key(event)) dirty = true
    },
    { signal },
  )
  let lastWindowFrame = 0
  let last = performance.now(),
    transitionTime = 0,
    visible = true,
    frame = 0
  function resetFrameTime() {
    last = performance.now()
    dirty = true
  }
  document.addEventListener('visibilitychange', resetFrameTime, { signal })
  const visibilityObserver = new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting
    resetFrameTime()
  })
  visibilityObserver.observe(host)
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      visibilityObserver.disconnect()
      character?.dispose()
      rooflines.dispose()
      disposeRoom()
    },
    { once: true },
  )
  function render(now: number) {
    frame = requestAnimationFrame(render)
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.08))
    last = now
    if (document.hidden || !visible) return
    const characterMoving = character?.update(dt)
    if (foliage && swayTime < swayDuration) {
      swayTime = Math.min(swayTime + dt, swayDuration)
      const amplitude = 0.1 * (1 - swayTime / swayDuration) ** 2
      foliage.rotation.z = foliageRest + amplitude * Math.sin(swayTime * 12)
      dirty = true
      renderer.shadowMap.needsUpdate = true
    }
    if (characterMoving) renderer.shadowMap.needsUpdate = true
    const t = reduced ? 1 : 1 - Math.exp(-dt * 6)
    if (director.tick(now)) dirty = true
    controls.update()
    if (lightMoving) {
      const desiredClosure = closed ? 1 : 0
      closure += (desiredClosure - closure) * t
      if (Math.abs(desiredClosure - closure) < 0.002) closure = desiredClosure
      setClosure(closure)
      const transmission = 1 - 0.97 * closure
      const indirectTransmission = 0.095 + 0.905 * (1 - closure)
      solarVector.value.lerp(solarDirection, t).normalize()
      sun.position.copy(sun.target.position).addScaledVector(solarVector.value, 8)
      const incidence =
        THREE.MathUtils.smoothstep(-solarVector.value.x, 0, 0.18) *
        THREE.MathUtils.smoothstep(solarVector.value.y, 0, 0.1)

      const l = lighting[mode]
      transitionTime += dt
      for (const [light, intensity, color] of [
        [hemi, 0.055 + l.sky * indirectTransmission, l.skyColor],
        [key, l.key * indirectTransmission, l.keyColor],
        [sun, l.sun * transmission * incidence, l.sunColor],
        [windowFill, l.windowFill * indirectTransmission, l.sunColor],
        [lamp, lampOn ? l.lamp : 0],
        [screen, l.screen],
      ] as const) {
        light.intensity += (intensity - light.intensity) * t
        if (color) light.color.lerp(colorTarget.setHex(color), t)
      }
      nightSky.value += ((mode === 'night' ? 1 : 0) - nightSky.value) * t
      updateCharacterFill()
      setStripLights(nightSky.value)
      if (diffuser)
        diffuser.emissiveIntensity +=
          ((lampOn ? 1.85 : 0) - diffuser.emissiveIntensity) * t
      daySky.value += ((mode === 'day' ? 1 : 0) - daySky.value) * t
      sunWash.value +=
        ((mode === 'dusk' ? 0.94 : mode === 'day' ? 0.45 : 0) * transmission * incidence -
          sunWash.value) *
        t
      scene.environmentIntensity +=
        (0.012 + l.reflection * indirectTransmission - scene.environmentIntensity) * t
      if (windowMat) {
        windowMat.emissiveIntensity += (l.window - windowMat.emissiveIntensity) * t
        windowMat.emissive.lerp(colorTarget.setHex(l.tint), t)
      }
      renderer.shadowMap.needsUpdate = true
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
    const animateWindow = !reduced && closure < 1 && now - lastWindowFrame >= 100
    if (!dirty && !animateWindow && !characterMoving) return
    if (animateWindow) {
      cloudTime.value = now / 1000
      lastWindowFrame = now
    }
    renderer.render(scene, camera)
    if (!dirty) return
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
  frame = requestAnimationFrame(render)
  await mountCharacter()
  return {
    reset: director.reset,
    inspect,
    releaseFocus: director.release,
    toggleFixture,
    setTime(date, daylight) {
      paintTime?.(date)
      solarDirection.fromArray(daylight.direction)
      mode = daylight.mode
      transitionTime = 0
      lightMoving = true
      dirty = true
    },
  }
}
