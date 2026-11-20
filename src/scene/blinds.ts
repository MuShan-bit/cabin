import {
  BufferGeometry,
  Float32BufferAttribute,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
} from 'three'

/** The optimized GLB batches the headrail and the five raised slats by material. */
function woodSection(source: BufferGeometry, inside: (y: number) => boolean) {
  const input = source.index ? source.toNonIndexed() : source
  const geometry = new BufferGeometry(),
    pos = input.getAttribute('position')
  const vertices: number[] = []
  for (let i = 0; i < pos.count; i += 3) {
    if (inside((pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3))
      vertices.push(i, i + 1, i + 2)
  }
  for (const key of ['position', 'normal', 'uv']) {
    const attr = input.getAttribute(key)
    if (!attr) continue
    const values: number[] = []
    for (const i of vertices) {
      values.push(attr.getX(i), attr.getY(i))
      if (attr.itemSize === 3) values.push(attr.getZ(i))
    }
    geometry.setAttribute(key, new Float32BufferAttribute(values, attr.itemSize))
  }
  if (input !== source) input.dispose()
  geometry.computeBoundingBox()
  return geometry
}

export function rigBlinds(root: Object3D) {
  let wood: Mesh<BufferGeometry, MeshStandardMaterial> | undefined,
    cord: Mesh | undefined,
    bead: Mesh | undefined
  root.traverse((obj) => {
    if (!(obj instanceof Mesh) || !(obj.material instanceof MeshStandardMaterial)) return
    if (obj.material.name === 'E009 | Smoked walnut') wood = obj
    if (obj.material.name.includes('E009 | Waxed flax')) cord = obj
    if (obj.material.name.includes('E009 | Dark walnut control bead')) bead = obj
  })
  if (!wood) throw new Error('模型缺少百叶窗叶片')
  const slat = woodSection(wood.geometry, (y) => y < 0.15)
  slat.translate(0, -0.118, -0.012)
  wood.geometry = woodSection(wood.geometry, (y) => y > 0.455)
  const count = 28,
    slats = new InstancedMesh(slat, wood.material, count)
  slats.name = 'WindowSlats'
  slats.userData.asset_id = 'E009'
  slats.castShadow = true
  slats.receiveShadow = true
  wood.add(slats)
  const transform = new Object3D()
  function setClosure(closure: number) {
    const separation = 0.012 + 0.049 * closure
    for (let i = 0; i < count; i++) {
      transform.position.set(0, 0.435 - i * separation, 0.013)
      transform.rotation.x = -0.44 + closure * 1.4
      transform.updateMatrix()
      slats.setMatrixAt(i, transform.matrix)
    }
    slats.instanceMatrix.needsUpdate = true
    slats.computeBoundingSphere()
    if (cord) {
      cord.scale.y = 1 + closure * 3
      cord.position.y = 0.477 * (1 - cord.scale.y)
    }
    if (bead) bead.position.y = -closure * 1.34
  }
  setClosure(0)
  return setClosure
}
