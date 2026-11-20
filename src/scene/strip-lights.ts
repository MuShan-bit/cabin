import {
  AdditiveBlending,
  Box3,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  RectAreaLight,
  ShaderMaterial,
  Vector3,
} from 'three'

/** Extend each diffuser's light to the surface it illuminates, including the floor beneath the bed. */
export function installStripLights(model: Object3D) {
  const intensity = { value: 0.16 }
  const fixtures: RectAreaLight[] = []
  const diffusers: MeshStandardMaterial[] = []
  const fixturesByName: Object3D[] = []
  model.traverse((obj) => {
    if (/^E0(47|48|49|50|51)_LED$/.test(obj.name)) fixturesByName.push(obj)
    if (
      obj instanceof Mesh &&
      obj.material instanceof MeshStandardMaterial &&
      /E0(4[7-9]|5[01])_Opal|E052_.*diffuser/i.test(obj.material.name)
    ) {
      diffusers.push(obj.material)
    }
  })
  const stripMaterial = new MeshBasicMaterial({ color: 0xffb950, toneMapped: false })
  for (const fixture of fixturesByName) {
    const span = fixture.name === 'E047_LED' ? 1.5 : 0.77
    const strip = new Mesh(new PlaneGeometry(span, 0.011), stripMaterial)
    strip.position.set(0, -0.002, 0.017)
    fixture.add(strip)
    const bounce = new RectAreaLight(
      0xffaf55,
      6,
      span * fixture.getWorldScale(new Vector3()).x,
      0.035,
    )
    bounce.position.set(0, -0.016, 0.012)
    bounce.rotation.x = -Math.PI * 0.42
    fixture.add(bounce)
    fixtures.push(bounce)
  }
  const bed = model.getObjectByName('E018_bed_frame')
  if (bed) {
    const bounds = new Box3().setFromObject(bed),
      size = bounds.getSize(new Vector3()),
      center = bounds.getCenter(new Vector3())
    const pad = 0.38
    const material = new ShaderMaterial({
      uniforms: {
        intensity,
        warmth: { value: new Color('#ff9b38') },
        halfSize: { value: [size.x / 2, size.z / 2] },
        extent: { value: [size.x + 2 * pad, size.z + 2 * pad] },
      },
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader:
        'varying vec2 floorUv; void main(){floorUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `varying vec2 floorUv;uniform float intensity;uniform vec3 warmth;uniform vec2 halfSize,extent;
        void main(){vec2 edge=abs((floorUv-.5)*extent)-halfSize;float distance=length(max(edge,0.));
        float glow=exp(-distance*15.)*(1.-smoothstep(.25,.37,distance));
        gl_FragColor=vec4(warmth,glow*intensity*.82);
        #include <colorspace_fragment>
        }`,
    })
    const halo = new Mesh(new PlaneGeometry(size.x + 2 * pad, size.z + 2 * pad), material)
    halo.rotation.x = -Math.PI / 2
    halo.position.set(center.x, 0.009, center.z)
    model.add(halo)
    // Mount the visible lens on the front edge of the plinth as well as its foot.
    const edgeMaterial = stripMaterial.clone()
    edgeMaterial.side = DoubleSide
    const side = new Mesh(new PlaneGeometry(size.x - 0.05, 0.012), edgeMaterial)
    side.position.set(center.x, 0.044, bounds.max.z + 0.002)
    model.add(side)
    const foot = new Mesh(new PlaneGeometry(size.z - 0.04, 0.012), edgeMaterial)
    foot.rotation.y = Math.PI / 2
    foot.position.set(bounds.max.x + 0.002, 0.044, center.z)
    model.add(foot)
  }
  return (night: number) => {
    intensity.value = 0.12 + 0.88 * night
    stripMaterial.color.setRGB(1, 0.49 + 0.12 * night, 0.14)
    for (const light of fixtures) light.intensity = 6 + night * 28
    for (const mat of diffusers) {
      mat.emissive.setHex(0xffad48)
      mat.emissiveIntensity = 2.2 + 7 * night
    }
  }
}
