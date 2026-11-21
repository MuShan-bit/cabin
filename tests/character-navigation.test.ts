import { beforeAll, expect, test } from 'bun:test'
import { Box3, type Group, Raycaster, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import {
  arrangeCharacterChair,
  type CharacterNavigation,
  createCharacterNavigation,
  type FurnitureAnchor,
} from '../src/scene/character-navigation'

let room: Group
let navigation: CharacterNavigation

function roomPart(name: string) {
  const object = room.getObjectByName(name)
  if (!object) throw new Error(`Room fixture is missing ${name}`)
  return object
}

beforeAll(async () => {
  // Navigation uses the production geometry. Skip decoding room textures in Bun.
  const loader = new GLTFLoader().register(() => ({
    name: 'geometry-only-fixture',
    loadTexture: () => Promise.resolve(new Texture()),
  }))
  const bytes = await Bun.file(
    new URL('../public/models/room.glb', import.meta.url),
  ).arrayBuffer()
  const gltf = await loader.parseAsync(bytes, '')
  room = gltf.scene
  arrangeCharacterChair(room)
  navigation = createCharacterNavigation(room)
})

test('accepts direct routes and rejects furniture and exterior destinations', () => {
  const destination = new Vector3(2.1, 0, 1.35)
  expect(navigation.findPath(navigation.spawn, destination)).toEqual([destination])
  expect(navigation.findPath(destination, destination.clone())).toEqual([])

  for (const point of [
    new Vector3(0.5, 0, -2.1), // Desk
    new Vector3(-0.45, 0, -1.1), // Chair
    new Vector3(-1, 0, 1.2), // Bed
    new Vector3(-2.38, 0, -2.1), // Bookcase
    new Vector3(2.64, 0, 1.2), // Floor edge without body clearance
    new Vector3(3.1, 0, 1.2), // Exterior
  ]) {
    expect(navigation.findPath(navigation.spawn, point)).toBeNull()
    expect(navigation.findPath(point, navigation.spawn)).toBeNull()
  }
})

test('routes around the bed with clearance along every segment and supports replanning', () => {
  const start = new Vector3(-2, 0, 0.28)
  const destination = new Vector3(0.7, 0, 2.3)
  const occupied = new Box3()
    .setFromObject(roomPart('Bed_Assembly'), true)
    .expandByScalar(0.339)

  const path = navigation.findPath(start, destination) ?? []
  expect(path.length).toBeGreaterThan(1)
  expect(path.at(-1)).toEqual(destination)
  expect(occupied.containsPoint(start.clone().lerp(destination, 0.5))).toBe(true)

  let from = start
  for (const point of path) {
    const sample = new Vector3()
    const steps = Math.ceil(from.distanceTo(point) / 0.015)
    for (let step = 0; step <= steps; step++) {
      sample.copy(from).lerp(point, step / steps)
      expect(occupied.containsPoint(sample)).toBe(false)
    }
    from = point
  }

  const halfway = start.clone().lerp(path[0], 0.5)
  expect(navigation.findPath(halfway, navigation.anchors.chair.approach)?.at(-1)).toEqual(
    navigation.anchors.chair.approach,
  )
})

test('goes around the chair between otherwise clear floor points', () => {
  const start = new Vector3(-1.58, 0, -0.92)
  const destination = new Vector3(0.85, 0, -0.95)
  const path = navigation.findPath(start, destination)
  expect(path?.length).toBeGreaterThan(1)
  expect(path?.at(-1)).toEqual(destination)
  expect(path?.some((point) => point.z > -0.25)).toBe(true)
})

test('furniture anchors are reachable and place the clips over raycast contact surfaces', () => {
  const { chair, bed } = navigation.anchors
  for (const start of [
    navigation.spawn,
    new Vector3(-1.73, 0, 0.15),
    new Vector3(2, 0, -2),
  ]) {
    for (const destination of [chair, bed]) {
      expect(navigation.findPath(start, destination.approach)?.at(-1)).toEqual(
        destination.approach,
      )
      expect(destination.approach).toEqual(destination.position)
      expect(destination.approach).toEqual(destination.exit)
    }
  }
  expect(navigation.findPath(chair.exit, bed.approach)?.at(-1)).toEqual(bed.approach)
  expect(navigation.findPath(bed.exit, chair.approach)?.at(-1)).toEqual(chair.approach)

  function contact(anchor: FurnitureAnchor, offset: number, furnitureName: string) {
    const direction = new Vector3(Math.sin(anchor.yaw), 0, Math.cos(anchor.yaw))
    const start = anchor.position.clone().addScaledVector(direction, offset).setY(3)
    const ray = new Raycaster(start, new Vector3(0, -1, 0))
    return ray.intersectObject(roomPart(furnitureName), true)[0]?.point.y
  }
  expect(contact(chair, -0.54, 'E025_Gaming_Chair')).toBeCloseTo(0.522, 3)
  expect(contact(bed, 0.84, 'Bed_Assembly')).toBeCloseTo(0.571, 3)

  const chairBack = new Box3().setFromObject(roomPart('E025_Gaming_Chair'), true).min.z
  const deskFront = new Box3().setFromObject(roomPart('E024_Four_leg_writing_desk'), true)
    .max.z
  expect(chairBack - deskFront).toBeCloseTo(0.025, 4)
})

test('derives anchors and floor height from the transformed room', () => {
  const shiftedRoom = room.clone()
  shiftedRoom.position.set(3, 0.2, -2)
  shiftedRoom.rotation.y = 0.6
  arrangeCharacterChair(shiftedRoom)
  const shifted = createCharacterNavigation(shiftedRoom)

  for (const name of ['chair', 'bed'] as const) {
    const before = navigation.anchors[name]
    const after = shifted.anchors[name]
    const expected = shiftedRoom.localToWorld(before.approach.clone())
    expect(after.approach.distanceTo(expected)).toBeLessThan(1e-7)
    expect(after.yaw).toBeCloseTo(before.yaw + shiftedRoom.rotation.y, 6)
    expect(shifted.findPath(shifted.spawn, after.approach)?.at(-1)).toEqual(
      after.approach,
    )
  }
})
