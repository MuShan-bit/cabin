import { Box3, Matrix4, Mesh, type Object3D, Vector3 } from 'three'

export interface FurnitureAnchor {
  approach: Vector3
  position: Vector3
  yaw: number
  exit: Vector3
}

export interface CharacterNavigation {
  spawn: Vector3
  spawnYaw: number
  anchors: Record<'chair' | 'bed', FurnitureAnchor>
  findPath(from: Vector3, to: Vector3): Vector3[] | null
}

interface Frame {
  toWorld: Matrix4
  fromWorld: Matrix4
}

interface Footprint extends Frame {
  bounds: Box3
}

const clearance = 0.34
const cornerMargin = 0.006
const chairName = 'E025_Gaming_Chair'
const deskName = 'E024_Four_leg_writing_desk'

function part(room: Object3D, name: string) {
  const object = room.getObjectByName(name)
  if (!object) throw new Error(`角色导航缺少房间节点 ${name}`)
  return object
}

function frame(object: Object3D): Frame {
  const forward = new Vector3(0, 0, 1).transformDirection(object.matrixWorld)
  const toWorld = new Matrix4()
    .makeRotationY(Math.atan2(forward.x, forward.z))
    .setPosition(new Vector3().setFromMatrixPosition(object.matrixWorld))
  return { toWorld, fromWorld: toWorld.clone().invert() }
}

function measure(
  object: Object3D,
  fromWorld: Matrix4,
  minY = -Infinity,
  maxY = Infinity,
) {
  const box = new Box3()
  const transform = new Matrix4()
  const point = new Vector3()
  object.traverse((node) => {
    if (!(node instanceof Mesh)) return
    transform.multiplyMatrices(fromWorld, node.matrixWorld)
    const positions = node.geometry.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      point.fromBufferAttribute(positions, i).applyMatrix4(transform)
      if (point.y >= minY && point.y <= maxY) box.expandByPoint(point)
    }
  })
  return box
}

function footprint(object: Object3D, padding: number, minY?: number, maxY?: number) {
  const axes = frame(object)
  const bounds = measure(object, axes.fromWorld, minY, maxY)
  bounds.expandByVector(new Vector3(padding, 0, padding))
  return { ...axes, bounds }
}

export function arrangeCharacterChair(room: Object3D) {
  const chair = part(room, chairName)
  const desk = part(room, deskName)
  const parent = chair.parent ?? room
  const originalPosition = chair.position.clone()
  const originalRotation = chair.quaternion.clone()
  const originalHeightScale = chair.scale.y
  room.updateWorldMatrix(true, true)
  const { toWorld, fromWorld } = frame(desk)
  const chairPosition = chair.getWorldPosition(new Vector3()).applyMatrix4(fromWorld)
  const facing = new Vector3(Math.sin(0.48), 0, Math.cos(0.48))
    .transformDirection(toWorld)
    .transformDirection(parent.matrixWorld.clone().invert())
  chair.rotation.set(0, Math.atan2(facing.x, facing.z), 0)
  // The room asset exports this chair at uniform scale. Lower it for the short rig.
  chair.scale.y = chair.scale.x * 0.88
  chair.updateWorldMatrix(true, true)

  // Keep the entire chair clear of the desk with the original lateral placement.
  const deskFront = measure(desk, fromWorld).max.z
  const chairBack = measure(chair, fromWorld).min.z
  chairPosition.z += Math.max(0, deskFront - chairBack + 0.025)
  chair.position.copy(parent.worldToLocal(chairPosition.applyMatrix4(toWorld)))
  chair.updateWorldMatrix(true, true)
  return () => {
    chair.position.copy(originalPosition)
    chair.quaternion.copy(originalRotation)
    chair.scale.y = originalHeightScale
    chair.updateWorldMatrix(true, true)
  }
}

function groundPoint(axes: Frame, x: number, z: number, floorY: number) {
  const point = new Vector3(x, 0, z).applyMatrix4(axes.toWorld)
  point.y = floorY
  return point
}

function anchor(ground: Vector3, direction: Vector3): FurnitureAnchor {
  return {
    approach: ground,
    position: ground.clone(),
    yaw: Math.atan2(direction.x, direction.z),
    exit: ground.clone(),
  }
}

function contains(point: Vector3, space: Footprint) {
  const { min, max } = space.bounds
  return point.x >= min.x && point.x <= max.x && point.z >= min.z && point.z <= max.z
}

function crosses(start: Vector3, end: Vector3, obstacle: Footprint) {
  let enter = 0
  let exit = 1
  // Slab test for the entire segment, including contacts with corners and edges.
  for (const axis of ['x', 'z'] as const) {
    const low = obstacle.bounds.min[axis]
    const high = obstacle.bounds.max[axis]
    const delta = end[axis] - start[axis]
    if (Math.abs(delta) < 1e-10) {
      if (start[axis] < low || start[axis] > high) return false
      continue
    }
    const first = (low - start[axis]) / delta
    const last = (high - start[axis]) / delta
    enter = Math.max(enter, Math.min(first, last))
    exit = Math.min(exit, Math.max(first, last))
    if (enter > exit) return false
  }
  return true
}

export function createCharacterNavigation(room: Object3D): CharacterNavigation {
  room.updateWorldMatrix(true, true)
  const floor = part(room, 'E015_floor_albedo')
  const chair = part(room, chairName)
  const bed = part(room, 'Bed_Assembly')
  const floorFrame = footprint(floor, -clearance)
  const floorY =
    floorFrame.bounds.max.y + new Vector3().setFromMatrixPosition(floor.matrixWorld).y
  const obstacles = [
    footprint(bed, clearance),
    footprint(part(room, deskName), clearance),
    footprint(part(room, 'E023_Open_walnut_bookcase'), clearance),
    footprint(part(room, 'E010_window_sill'), clearance),
    footprint(part(room, 'E039_Bookcase_trailing_pothos'), clearance),
    // The seat and armrests need shoulder clearance. The lower casters only
    // share space with the shoes and have a smaller clearance radius.
    footprint(chair, clearance, 0.18),
    footprint(chair, 0.25, undefined, 0.18),
  ]

  const localStart = new Vector3()
  const localEnd = new Vector3()
  const safe = (point: Vector3) =>
    contains(localStart.copy(point).applyMatrix4(floorFrame.fromWorld), floorFrame) &&
    !obstacles.some((obstacle) =>
      contains(localStart.copy(point).applyMatrix4(obstacle.fromWorld), obstacle),
    )
  const clearSegment = (start: Vector3, end: Vector3) =>
    !obstacles.some((obstacle) =>
      crosses(
        localStart.copy(start).applyMatrix4(obstacle.fromWorld),
        localEnd.copy(end).applyMatrix4(obstacle.fromWorld),
        obstacle,
      ),
    )
  const corners = obstacles
    .flatMap((obstacle) => {
      const { min, max } = obstacle.bounds
      return [min.x - cornerMargin, max.x + cornerMargin].flatMap((x) =>
        [min.z - cornerMargin, max.z + cornerMargin].map((z) =>
          groundPoint(obstacle, x, z, floorY),
        ),
      )
    })
    .filter(safe)

  const chairFrame = frame(chair)
  const mattressFrame = frame(part(room, 'E019_mattress_sheet'))
  const anchors = {
    chair: anchor(
      groundPoint(chairFrame, 0, 0.72, floorY),
      new Vector3(0, 0, 1).transformDirection(chairFrame.toWorld),
    ),
    // Start beside the long edge, .84 m out from the lying lane. The lane
    // sits forward of the raised pillow and the clip turns along the bed.
    bed: anchor(
      groundPoint(mattressFrame, 1.34, 0.27, floorY),
      new Vector3(-1, 0, 0).transformDirection(mattressFrame.toWorld),
    ),
  }

  function findPath(from: Vector3, to: Vector3): Vector3[] | null {
    if (!safe(from) || !safe(to)) return null
    const start = new Vector3(from.x, floorY, from.z)
    const goal = new Vector3(to.x, floorY, to.z)
    if (start.distanceToSquared(goal) < 1e-10) return []
    if (clearSegment(start, goal)) return [goal]

    // Find the shortest route over the visible corners of the expanded footprints.
    const points = [start, goal, ...corners]
    const distance = points.map((_, i) => (i === 0 ? 0 : Infinity))
    const previous = points.map(() => -1)
    const visited = new Set<number>()
    while (visited.size < points.length) {
      let closest = -1
      let cost = Infinity
      for (let i = 0; i < points.length; i++) {
        if (distance[i] < cost && !visited.has(i)) {
          closest = i
          cost = distance[i]
        }
      }
      if (closest < 0) return null
      if (closest === 1) {
        const path = []
        for (let i = closest; i > 0; i = previous[i]) path.push(points[i].clone())
        return path.reverse()
      }
      visited.add(closest)
      for (let i = 1; i < points.length; i++) {
        if (visited.has(i)) continue
        const nextCost = cost + points[closest].distanceTo(points[i])
        if (nextCost < distance[i] && clearSegment(points[closest], points[i])) {
          distance[i] = nextCost
          previous[i] = closest
        }
      }
    }
    return null
  }

  return {
    spawn: groundPoint(floorFrame, 1, 1.05, floorY),
    spawnYaw: 0.74,
    anchors,
    findPath,
  }
}
