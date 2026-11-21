import { expect, test } from 'bun:test'
import {
  AnimationClip,
  Bone,
  BoxGeometry,
  Group,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Uint16BufferAttribute,
  Vector3,
  VectorKeyframeTrack,
} from 'three'
import { CharacterController, type CharacterState } from '../src/scene/character'
import type { CharacterNavigation } from '../src/scene/character-navigation'

const frame = 1 / 60
const ground = (x: number, z: number) => new Vector3(x, 0, z)
const spawn = ground(0, 0)
const chair = ground(0, 0.75)
const bed = ground(1.7, 1.2)

function anchor(point: Vector3, yaw: number) {
  return { approach: point, position: point.clone(), exit: point.clone(), yaw }
}

const navigation: CharacterNavigation = {
  spawn,
  spawnYaw: 0,
  anchors: { chair: anchor(chair, -0.8), bed: anchor(bed, 0.4) },
  findPath(from, target) {
    if (target.length() > 4) return null
    if (from.distanceToSquared(target) < 1e-8) return []
    return [target.clone()]
  },
}

function fixture() {
  const group = new Group()
  const joint = new Bone()
  joint.name = 'hip'
  const geometry = new BoxGeometry()
  const count = geometry.getAttribute('position').count
  const indices = new Uint16Array(4 * count)
  const weights = new Float32Array(4 * count)
  for (let i = 0; i < weights.length; i += 4) weights[i] = 1
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new Uint16BufferAttribute(weights, 4))
  const mesh = new SkinnedMesh(geometry, new MeshStandardMaterial())
  mesh.add(joint)
  group.add(mesh)
  mesh.bind(new Skeleton([joint]))
  const makeClip = (name: string, from: number, mid: number, to: number) =>
    new AnimationClip(name, 0.4, [
      new VectorKeyframeTrack(
        `${joint.name}.position`,
        [0, 0.2, 0.4],
        [0, from, 0, 0, mid, 0, 0, to, 0],
      ),
    ])
  const clips = [
    makeClip('idle', 0, 0.01, 0),
    makeClip('walk', 0, 0.04, 0),
    makeClip('sit_down', 0, 0.2, 0.4),
    makeClip('sit_idle', 0.4, 0.41, 0.4),
    makeClip('stand_up', 0.4, 0.2, 0),
    makeClip('lie_down', 0, 0.3, 0.6),
    makeClip('lie_idle', 0.6, 0.61, 0.6),
    makeClip('get_up', 0.6, 0.3, 0),
  ]
  return { group, clips, joint, geometry }
}

function controller(
  reduced = false,
  routes = navigation,
  initialPose: 'standing' | 'seated' = 'standing',
) {
  const { group, clips, joint, geometry } = fixture()
  const states: CharacterState[] = []
  const character = new CharacterController(
    group,
    clips,
    routes,
    (s) => states.push(s),
    reduced,
    initialPose,
  )
  const step = (frames: number) => {
    for (let i = 0; i < frames; i++) character.update(frame)
  }
  const until = (target: CharacterState) => {
    for (let i = 0; i < 480 && character.state !== target; i++) character.update(frame)
    expect(character.state).toBe(target)
  }
  return { character, states, step, until, joint, geometry }
}

test('starts in the seated pose at the chair and can move to the bed and back', () => {
  const { character, joint, states, until } = controller(false, navigation, 'seated')
  expect(states).toEqual(['seated'])
  expect(character.object.position).toEqual(chair)
  expect(character.object.rotation.y).toBe(navigation.anchors.chair.yaw)
  expect(joint.position.y).toBeCloseTo(0.4)

  expect(character.command('bed')).toBe(true)
  until('lying')
  expect(character.object.position).toEqual(bed)
  expect(character.command('chair')).toBe(true)
  until('seated')
  expect(character.object.position).toEqual(chair)
  character.dispose()
})

test('replaces a live walking route and rejects an unreachable replacement', () => {
  const { character, step, until } = controller()
  expect(character.walkTo(ground(0, 2))).toBe(true)
  step(20)
  const position = character.object.position.clone()
  expect(position.z).toBeGreaterThan(0.25)
  const next = ground(-0.8, 0.95)
  expect(character.walkTo(next)).toBe(true)
  expect(character.object.position).toEqual(position)
  expect(character.walkTo(ground(0, 10))).toBe(false)
  const angle = character.object.rotation.y
  step(1)
  expect(Math.abs(character.object.rotation.y - angle)).toBeLessThan(0.13)
  until('standing')
  expect(character.object.position).toEqual(next)
  character.dispose()
})

test('keeps the root on exact safe segments while turning at corners', () => {
  const corner = ground(0, 0.55)
  const end = ground(1.2, corner.z)
  const { character } = controller(false, {
    ...navigation,
    findPath: () => [corner, end],
  })
  expect(character.walkTo(end)).toBe(true)
  for (let i = 0; i < 240 && character.state !== 'standing'; i++) {
    const before = character.object.position.clone()
    character.update(frame)
    const point = character.object.position
    expect(point.distanceTo(before)).toBeLessThan(0.016)
    if (point.z < corner.z) expect(point.x).toBe(0)
    if (point.x > 0) expect(point.z).toBe(corner.z)
  }
  expect(character.state).toBe('standing')
  expect(character.object.position).toEqual(end)
  character.dispose()
})

test('rest poses loop after contact and standing up keeps its ground anchor', () => {
  const { character, step, until, states, joint } = controller()
  expect(character.command('chair')).toBe(true)
  until('sittingDown')
  expect(character.object.position).toEqual(chair)
  expect(character.object.rotation.y).toBe(navigation.anchors.chair.yaw)
  until('seated')
  step(90)
  expect(joint.position.y).toBeGreaterThanOrEqual(0.399)
  expect(character.command('chair')).toBe(false)
  expect(character.command('stand')).toBe(true)
  until('standingUp')
  until('standing')
  expect(states).toEqual([
    'standing',
    'walking',
    'aligning',
    'sittingDown',
    'seated',
    'standingUp',
    'standing',
  ])
  expect(character.object.position).toEqual(chair)
  step(25)
  expect(joint.position.y).toBeLessThan(0.011)
  character.dispose()
})

test('finishes contact transitions and executes just the newest valid pending intent', () => {
  const { character, step, until, states } = controller()
  expect(character.command('chair')).toBe(true)
  until('sittingDown')
  expect(character.command('stand')).toBe(true)
  expect(character.walkTo(ground(-1, 0))).toBe(true)
  expect(character.command('bed')).toBe(true)
  expect(character.walkTo(ground(8, 0))).toBe(false)
  step(8)
  expect(character.state).toBe('sittingDown')
  expect(character.object.position).toEqual(chair)
  until('standingUp')
  expect(character.object.position).toEqual(chair)
  until('lyingDown')
  expect(character.object.position).toEqual(bed)
  until('lying')
  expect(states).toEqual([
    'standing',
    'walking',
    'aligning',
    'sittingDown',
    'seated',
    'standingUp',
    'standing',
    'walking',
    'aligning',
    'lyingDown',
    'lying',
  ])

  expect(character.walkTo(ground(-8, 0))).toBe(false)
  expect(character.state).toBe('lying')
  expect(character.walkTo(ground(-0.8, 1.1))).toBe(true)
  expect(character.state).toBe('gettingUp')
  expect(character.command('reset')).toBe(true)
  step(12)
  expect(character.object.position).toEqual(bed)
  until('aligning')
  until('standing')
  expect(character.object.position).toEqual(spawn)
  expect(character.object.rotation.y).toBe(navigation.spawnYaw)
  character.dispose()
})

test('reduced motion freezes ornament while keeping navigation and transitions usable', () => {
  const { character, joint, until, step } = controller(true)
  expect(character.update(frame)).toBe(false)
  expect(joint.position.y).toBe(0)
  expect(character.command('bed')).toBe(true)
  until('lying')
  step(15)
  const pose = joint.position.y
  expect(pose).toBeCloseTo(0.6)
  expect(character.update(frame)).toBe(false)
  expect(joint.position.y).toBe(pose)
  character.dispose()
})

test('disposing clears scene attachment and stops future commands, updates, and disposal events', () => {
  const { character, states, geometry } = controller()
  const room = new Group()
  room.add(character.object)
  let released = 0
  geometry.addEventListener('dispose', () => released++)
  expect(character.command('chair')).toBe(true)
  character.dispose()
  character.dispose()
  expect(room.children).toHaveLength(0)
  expect(released).toBe(1)
  expect(character.update(frame)).toBe(false)
  expect(character.command('reset')).toBe(false)
  expect(states).toEqual(['standing', 'walking'])
})
