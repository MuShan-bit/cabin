import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const lighting = {
  day: {
    sky: 2.1,
    key: 3.1,
    sun: 1.5,
    lamp: 1.1,
    screen: 0.65,
    window: 1.22,
    keyColor: 0xffeee0,
    skyColor: 0xe2f4ff,
    sunColor: 0xffdfb0,
    tint: 0xfff7e4,
  },
  dusk: {
    sky: 1.28,
    key: 2.05,
    sun: 3.1,
    lamp: 4,
    screen: 2.2,
    window: 1.25,
    keyColor: 0xffdfc4,
    skyColor: 0xf4e8e0,
    sunColor: 0xffb36b,
    tint: 0xffe3cc,
  },
  night: {
    sky: 0.76,
    key: 1.05,
    sun: 1.1,
    lamp: 5.2,
    screen: 4.6,
    window: 0.95,
    keyColor: 0xafbbf6,
    skyColor: 0x98a8ec,
    sunColor: 0x809aea,
    tint: 0xdde8ff,
  },
}
const anchorPoints = {
  desk: [0.09, 1.76, -2.2],
  books: [-2.22, 1.86, -2.02],
  music: [1.11, 2.61, -2.57],
}
const colorTarget = new THREE.Color()
function displayTexture() {
  const c = document.createElement('canvas')
  c.width = 240
  c.height = 134
  const g = c.getContext('2d'),
    grad = g.createLinearGradient(0, 0, 0, 134)
  grad.addColorStop(0, '#285167')
  grad.addColorStop(0.65, '#76d5c7')
  grad.addColorStop(1, '#b4e7c6')
  g.fillStyle = grad
  g.fillRect(0, 0, 240, 134)
  g.fillStyle = '#d3f4d8'
  g.beginPath()
  g.arc(168, 48, 16, 0, Math.PI * 2)
  g.fill()
  for (const [y, color, offset] of [
    [85, '#5496a0', 14],
    [100, '#346f7e', 45],
    [116, '#244f68', 90],
  ]) {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, 134)
    for (let x = 0; x <= 243; x += 3)
      g.lineTo(
        x,
        y +
          Math.sin((x + offset) * 0.041) * 9 +
          Math.sin((x + offset) * 0.098) * 3,
      )
    g.lineTo(243, 134)
    g.fill()
  }
  g.fillStyle = '#c6e6d9'
  for (let i = 0; i < 5; i++) {
    g.fillRect(8, 8 + i * 17, 7, 7)
    g.fillRect(7, 17 + i * 17, 10, 1)
  }
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  return texture
}
function shadowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(0,0,0,.65)')
  gradient.addColorStop(0.5, 'rgba(0,0,0,.45)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

export async function mountRoom(host, pins, onOpen, onCycle) {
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
  canvas.setAttribute(
    'aria-label',
    '三维小屋，方向键旋转，加减键缩放，零键复位',
  )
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
  let windowMat,
    mode = document.body.dataset.light,
    lightMoving = true,
    resetting = false,
    dirty = true
  const gltf = await new GLTFLoader().loadAsync('/models/room.glb')
  const sunWash = { value: 1 },
    nightSky = { value: 0 },
    daySky = { value: 0 }
  function gradeSky(material) {
    // Keep the source skyline and its lit windows through each time of day.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.nightSky = nightSky
      shader.uniforms.daySky = daySky
      shader.fragmentShader =
        'uniform float nightSky; uniform float daySky;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          `
        vec3 city = texture2D(emissiveMap,vEmissiveMapUv).rgb;
        float lightness = dot(city,vec3(.28,.57,.15));
        float windows = smoothstep(.32,.62,city.g) * smoothstep(.15,.38,city.r-city.b) * smoothstep(.57,.71,vEmissiveMapUv.y);
        vec3 midnight = vec3(.006,.012,.038) + sqrt(lightness)*vec3(.035,.092,.19);
        midnight = mix(midnight,vec3(1.0,.55,.15),windows);
        float moon = (1.0-smoothstep(.018,.023,length((vEmissiveMapUv-vec2(.58,.59))*vec2(.91,1.0))));
        midnight = mix(midnight,vec3(.66,.85,1.0),moon);
        vec3 morning = vec3(.055,.11,.18) + sqrt(lightness)*vec3(.56,.77,.84) + .18*city;
        totalEmissiveRadiance *= mix(mix(city,morning,daySky),midnight,nightSky);`,
        )
    }
  }
  // Project the window aperture and blind slats onto nearby fabric and wood.
  // This soft penumbra follows the surfaces at any viewing angle.
  function windowLight(material) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.sunWash = sunWash
      shader.vertexShader =
        'varying vec3 roomPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nroomPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        )
      shader.fragmentShader =
        'varying vec3 roomPosition; uniform float sunWash;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float travel = roomPosition.x + 2.78;
        vec2 aperture = vec2(roomPosition.z - travel * .71, roomPosition.y + travel * .65);
        float widthMask = smoothstep(-1.78,-1.47,aperture.x) * (1.0-smoothstep(.65,1.04,aperture.x));
        float heightMask = smoothstep(.98,1.30,aperture.y) * (1.0-smoothstep(2.55,2.77,aperture.y));
        float mullion = mix(.62, 1.0, smoothstep(.015,.11,abs(aperture.x+.41)));
        float slats = 1.0 - .42 * smoothstep(.42,.93,cos(aperture.y*38.0)) * smoothstep(1.45,2.45,aperture.y);
        outgoingLight += (diffuseColor.rgb * vec3(2.7,.99,.26) + vec3(.034,.011,.004)) * widthMask * heightMask * mullion * slats * sunWash;
        #include <opaque_fragment>`,
        )
    }
  }
  function wallFalloff(material, teal) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 wallPosition;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nwallPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        )
      shader.fragmentShader =
        'varying vec3 wallPosition;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
        float corner = smoothstep(-2.9,-1.52,${teal ? 'wallPosition.x' : 'wallPosition.z'});
        float height = smoothstep(0.0,3.12,wallPosition.y);
        outgoingLight *= (0.60 + 0.40 * corner) * (0.63 + .37 * height);
        #include <opaque_fragment>`,
        )
    }
    material.customProgramCacheKey = () => (teal ? 'coolWall' : 'warmWall')
  }
  const pickables = [],
    hoverMaterials = new Map()
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return
    const materials = Array.isArray(obj.material)
      ? obj.material
      : [obj.material]
    obj.castShadow = !materials.every(
      (m) => m.transparent || /E011|E007|E008/.test(m.name),
    )
    obj.receiveShadow = true
    for (const mat of materials) {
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
      if (mat.name.includes('Brushed midnight cotton'))
        mat.color.multiplyScalar(1.7)
      if (mat.transparent) mat.depthWrite = false
    }
    let ancestor = obj,
      id = 0
    while (ancestor && !id) {
      const m = ancestor.name.match(/^E(\d{3})/)
      if (m) id = Number(m[1])
      ancestor = ancestor.parent
    }
    const object =
      id >= 24 && id <= 33
        ? 'desk'
        : id === 23 ||
            id >= 53 ||
            [16, 37, 38, 39, 40, 43, 44, 45, 46].includes(id)
          ? 'books'
          : id === 35 || id === 36
            ? 'music'
            : id >= 17 && id <= 21
              ? 'about'
              : id >= 6 && id <= 11
                ? 'window'
                : null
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
  const anchorEntries = Object.entries(anchorPoints).map(([id, p]) => [
    pins.find((el) => el.dataset.object === id),
    new THREE.Vector3(...p),
  ])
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
  let pressed,
    hover = null,
    hoverMoving = false
  const pointers = new Set()
  function objectAt(event) {
    const box = canvas.getBoundingClientRect()
    pointer.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      (-(event.clientY - box.top) / box.height) * 2 + 1,
    )
    ray.setFromCamera(pointer, camera)
    return ray.intersectObjects(pickables, false)[0]?.object.userData.corner
  }
  function highlight(id) {
    if (id !== hover) hoverMoving = true
    hover = id
    for (const pin of pins)
      pin.classList.toggle('hovered', pin.dataset.object === id)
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
    if (
      pressed &&
      Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 5
    ) {
      const id = objectAt(e)
      if (id === 'window') onCycle()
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
    else if (e.key === '-')
      camera.zoom = Math.max(controls.minZoom, camera.zoom / 1.12)
    else if (e.key === '0') reset()
    else return
    e.preventDefault()
    camera.position
      .copy(controls.target)
      .add(new THREE.Vector3().setFromSpherical(s))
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
  function render(now) {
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
      if (
        camera.position.distanceTo(goal) < 0.006 &&
        Math.abs(camera.zoom - 1) < 0.002
      ) {
        camera.position.copy(goal)
        controls.target.copy(home)
        camera.zoom = 1
        camera.updateProjectionMatrix()
        resetting = false
      }
    }
    controls.update()
    if (lightMoving) {
      const l = lighting[mode]
      transitionTime += dt
      for (const [light, intensity, color] of [
        [hemi, l.sky, l.skyColor],
        [key, l.key, l.keyColor],
        [sun, l.sun, l.sunColor],
        [lamp, l.lamp],
        [screen, l.screen],
      ]) {
        light.intensity += (intensity - light.intensity) * t
        if (color) light.color.lerp(colorTarget.setHex(color), t)
      }
      nightSky.value += ((mode === 'night' ? 1 : 0) - nightSky.value) * t
      daySky.value += ((mode === 'day' ? 1 : 0) - daySky.value) * t
      sunWash.value +=
        ((mode === 'dusk' ? 0.94 : mode === 'day' ? 0.45 : 0) - sunWash.value) *
        t
      windowBounce.intensity +=
        ((mode === 'dusk' ? 4.5 : mode === 'day' ? 2.2 : 0.25) -
          windowBounce.intensity) *
        t
      scene.environmentIntensity +=
        ((mode === 'night' ? 0.09 : mode === 'day' ? 0.45 : 0.25) -
          scene.environmentIntensity) *
        t
      if (windowMat) {
        windowMat.emissiveIntensity +=
          (l.window - windowMat.emissiveIntensity) * t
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
      pin.style.left = (projected.x + 1) * 50 + '%'
      pin.style.top = (1 - projected.y) * 50 + '%'
      pin.style.visibility =
        Math.abs(projected.x) > 0.96 || Math.abs(projected.y) > 0.94
          ? 'hidden'
          : 'visible'
    }
    dirty = false
  }
  mode = document.body.dataset.light
  render(performance.now())
  return {
    reset,
    changeLight(value) {
      mode = value
      transitionTime = 0
      lightMoving = true
    },
  }
}
