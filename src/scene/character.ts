import {
  type AnimationAction,
  AnimationClip,
  AnimationMixer,
  type BufferGeometry,
  Group,
  LoopOnce,
  LoopRepeat,
  type Material,
  MathUtils,
  Mesh,
  type Object3D,
  PropertyBinding,
  type Skeleton,
  SkinnedMesh,
  Texture,
  type Vector3,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import type { CharacterNavigation } from './character-navigation'

const contactClips = {
  sittingDown: 'sit_down',
  standingUp: 'stand_up',
  lyingDown: 'lie_down',
  gettingUp: 'get_up',
} as const
const restClips = { standing: 'idle', seated: 'sit_idle', lying: 'lie_idle' } as const
const contactEnd = {
  sittingDown: 'seated',
  standingUp: 'standing',
  lyingDown: 'lying',
  gettingUp: 'standing',
} as const
const clipNames = [
  'walk',
  ...Object.values(restClips),
  ...Object.values(contactClips),
] as const

type Contact = keyof typeof contactClips
type Rest = keyof typeof restClips
type ClipName = (typeof clipNames)[number]
type Furniture = 'chair' | 'bed'
type Arrival = Furniture | 'reset'
type Intent = { kind: CharacterCommand } | { kind: 'walk'; point: Vector3 }
type Phase =
  | { kind: Contact | Rest }
  | { kind: 'walking'; path: Vector3[]; waypoint: number; arrival?: Arrival }
  | { kind: 'aligning'; arrival: Arrival }

export type CharacterState = Phase['kind']
type CharacterCommand = Furniture | 'stand' | 'reset'

const walkSpeed = 0.95
const turnSpeed = 7.5
const restInterval = 1 / 15
const stopBlendDistance = 0.19
const moveTolerance = 0.0001
const turnTolerance = 0.015

function isContact(kind: CharacterState): kind is Contact {
  return Object.hasOwn(contactClips, kind)
}

function prepareSkin(model: Object3D) {
  const joints = new Set<string>()
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    node.castShadow = true
    node.receiveShadow = true
    if (
      node instanceof SkinnedMesh &&
      node.geometry.hasAttribute('skinIndex') &&
      node.geometry.hasAttribute('skinWeight')
    ) {
      // The character moves off its bind-pose bounds while entering furniture.
      node.frustumCulled = false
      for (const bone of node.skeleton.bones) {
        joints.add(bone.name)
        joints.add(bone.uuid)
      }
    }
  })
  if (!joints.size) throw new Error('角色缺少蒙皮骨骼')
  return joints
}

function createActions(model: Object3D, mixer: AnimationMixer, clips: AnimationClip[]) {
  const joints = prepareSkin(model)
  const actions = new Map<ClipName, AnimationAction>()
  for (const name of clipNames) {
    const clip = AnimationClip.findByName(clips, name)
    if (
      !clip ||
      !(clip.duration > 0) ||
      !clip.tracks.some((track) => {
        const binding = PropertyBinding.parseTrackName(track.name)
        return joints.has(binding.nodeName) || joints.has(binding.objectIndex)
      })
    )
      throw new Error(`角色缺少骨骼动画 ${name}`)
    const action = mixer.clipAction(clip)
    const once = Object.values(contactClips).some((clipName) => clipName === name)
    action.setLoop(once ? LoopOnce : LoopRepeat, once ? 1 : Infinity)
    action.clampWhenFinished = once
    actions.set(name, action)
  }
  return actions
}

function releaseModel(model: Object3D) {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  const skeletons = new Set<Skeleton>()
  const textures = new Set<Texture>()
  const images = new Set<ImageBitmap>()
  model.traverse((node) => {
    if (!(node instanceof Mesh)) return
    geometries.add(node.geometry)
    for (const material of [node.material].flat()) materials.add(material)
    if (node instanceof SkinnedMesh) skeletons.add(node.skeleton)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const texture of textures) {
    const data = texture.source.data
    if (typeof ImageBitmap !== 'undefined' && data instanceof ImageBitmap)
      images.add(data)
    texture.dispose()
  }
  for (const geometry of geometries) geometry.dispose()
  for (const skeleton of skeletons) skeleton.dispose()
  for (const image of images) image.close()
}

export class CharacterController {
  readonly object = new Group()
  private readonly mixer: AnimationMixer
  private readonly actions: Map<ClipName, AnimationAction>
  private phase: Phase
  private pending?: Intent
  private active?: AnimationAction
  private fade?: { from: Map<AnimationAction, number>; time: number; duration: number }
  private finished = false
  private disposed = false
  private restTime = 0

  constructor(
    private readonly model: Object3D,
    clips: AnimationClip[],
    private readonly navigation: CharacterNavigation,
    private readonly onState: (state: CharacterState) => void,
    private readonly reduced: boolean,
    initialPose: 'standing' | 'seated' = 'standing',
  ) {
    this.mixer = new AnimationMixer(model)
    this.actions = createActions(model, this.mixer, clips)
    this.object.name = 'Character'
    this.object.add(model)
    const chair = initialPose === 'seated' ? navigation.anchors.chair : undefined
    this.object.position.copy(chair?.position ?? navigation.spawn)
    this.object.rotation.y = chair?.yaw ?? navigation.spawnYaw
    this.phase = { kind: initialPose }
    this.mixer.addEventListener('finished', this.onFinished)
    this.play(restClips[initialPose])
    this.mixer.update(0)
    this.onState(this.state)
  }

  get state(): CharacterState {
    return this.phase.kind
  }

  walkTo(point: Vector3): boolean {
    return this.dispatch({ kind: 'walk', point: point.clone() })
  }

  command(command: CharacterCommand): boolean {
    return this.dispatch({ kind: command })
  }

  update(dt: number): boolean {
    if (this.disposed || !Number.isFinite(dt) || dt <= 0) return false
    const phase = this.phase
    if (phase.kind === 'walking') this.followPath(phase, dt)
    else if (phase.kind === 'aligning') this.align(phase.arrival, dt)
    else if (!isContact(phase.kind) && !this.fade) {
      if (this.reduced) return false
      this.restTime += dt
      if (this.restTime < restInterval) return false
      dt = this.restTime
      this.restTime = 0
    }
    this.advanceAnimation(dt)
    if (this.finished && isContact(this.state)) {
      this.finished = false
      const next = this.pending
      this.pending = undefined
      this.rest(contactEnd[this.state])
      if (next) this.dispatch(next)
    }
    return true
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.pending = undefined
    this.mixer.removeEventListener('finished', this.onFinished)
    this.mixer.stopAllAction()
    this.mixer.uncacheRoot(this.model)
    this.object.removeFromParent()
    this.object.remove(this.model)
    releaseModel(this.model)
  }

  private readonly onFinished = (event: { action: AnimationAction }) => {
    if (event.action === this.active) this.finished = true
  }

  private setPhase(phase: Phase) {
    const changed = this.state !== phase.kind
    this.phase = phase
    if (changed) this.onState(phase.kind)
  }

  private rest(kind: Rest) {
    this.play(restClips[kind])
    this.setPhase({ kind })
  }

  private contact(kind: Contact) {
    this.play(contactClips[kind], 0.08)
    this.setPhase({ kind })
  }

  private dispatch(intent: Intent): boolean {
    if (this.disposed) return false
    const { anchors, spawn } = this.navigation
    const present = this.state
    const chair = present === 'seated'
    const bed = present === 'lying'
    if ((chair && intent.kind === 'chair') || (bed && intent.kind === 'bed')) return false

    let path: Vector3[] = []
    if (intent.kind !== 'stand') {
      const from =
        chair || present === 'sittingDown' || present === 'standingUp'
          ? anchors.chair.exit
          : bed || present === 'lyingDown' || present === 'gettingUp'
            ? anchors.bed.exit
            : this.object.position
      const to =
        intent.kind === 'walk'
          ? intent.point
          : intent.kind === 'reset'
            ? spawn
            : anchors[intent.kind].approach
      const route = this.navigation.findPath(from, to)
      if (!route) return false
      path = route
    }

    if (isContact(present)) this.pending = intent
    else if (chair || bed) {
      this.pending = intent
      this.contact(chair ? 'standingUp' : 'gettingUp')
    } else if (intent.kind === 'stand') {
      if (present === 'standing') return false
      this.rest('standing')
    } else {
      const arrival = intent.kind === 'walk' ? undefined : intent.kind
      if (path.length) this.setPhase({ kind: 'walking', path, waypoint: 0, arrival })
      else this.arrive(arrival)
    }
    return true
  }

  private arrive(arrival?: Arrival) {
    if (!arrival) {
      this.rest('standing')
      return
    }
    this.play('idle')
    this.setPhase({ kind: 'aligning', arrival })
  }

  private turn(yaw: number, dt: number) {
    const delta = yaw - this.object.rotation.y
    const angle = Math.atan2(Math.sin(delta), Math.cos(delta))
    this.object.rotation.y += MathUtils.clamp(angle, -turnSpeed * dt, turnSpeed * dt)
    return Math.max(Math.abs(angle) - turnSpeed * dt, 0)
  }

  private align(arrival: Arrival, dt: number) {
    const anchor = arrival === 'reset' ? undefined : this.navigation.anchors[arrival]
    const yaw = anchor?.yaw ?? this.navigation.spawnYaw
    if (this.turn(yaw, dt) > turnTolerance) return
    this.object.rotation.y = yaw
    // The authored furniture clips start and end at the ground approach anchor.
    if (anchor) this.object.position.copy(anchor.position)
    if (arrival === 'chair') this.contact('sittingDown')
    else if (arrival === 'bed') this.contact('lyingDown')
    else this.rest('standing')
  }

  private followPath(phase: Extract<Phase, { kind: 'walking' }>, dt: number) {
    const goal = phase.path[phase.waypoint]
    const position = this.object.position
    const dx = goal.x - position.x
    const dz = goal.z - position.z
    const distance = Math.hypot(dx, dz)
    if (distance > moveTolerance) {
      if (this.turn(Math.atan2(dx, dz), dt) > 0.5) {
        this.play('idle')
        return
      }
      const speed = Math.min(walkSpeed, Math.sqrt(4.8 * distance))
      const stride = Math.min(speed * dt, distance)
      position.lerp(goal, stride / distance)
      // Bring the stride under the body as it brakes at a stop or corner.
      if (distance <= stopBlendDistance) this.play('idle', 0.16)
      else this.play('walk')
      this.actions.get('walk')?.setEffectiveTimeScale(stride / (walkSpeed * dt))
      if (stride < distance) return
    }
    position.copy(goal)
    phase.waypoint += 1
    if (phase.waypoint === phase.path.length) this.arrive(phase.arrival)
  }

  private play(name: ClipName, duration = 0.14) {
    const next = this.actions.get(name)
    if (!next || next === this.active) return
    const from = new Map<AnimationAction, number>()
    for (const action of this.actions.values()) {
      const weight = action.getEffectiveWeight()
      if (action.isScheduled() && weight > 0) from.set(action, weight)
      else action.stop()
    }
    // Use the weights from this frame, including any fade that was interrupted.
    if (!from.has(next)) next.reset()
    next.paused = this.reduced && Object.values(restClips).some((clip) => clip === name)
    next.setEffectiveWeight(from.size ? (from.get(next) ?? 0) : 1).play()
    this.active = next
    this.fade = from.size ? { from, time: 0, duration } : undefined
    this.finished = false
    this.restTime = 0
  }

  private advanceAnimation(dt: number) {
    if (this.fade && this.active) {
      const { from, duration } = this.fade
      this.fade.time += dt
      const progress = MathUtils.smoothstep(this.fade.time, 0, duration)
      for (const [action, weight] of from) {
        if (action === this.active) continue
        if (progress === 1) action.stop()
        else action.setEffectiveWeight(weight * (1 - progress))
      }
      this.active.setEffectiveWeight(
        MathUtils.lerp(from.get(this.active) ?? 0, 1, progress),
      )
      if (progress === 1) this.fade = undefined
    }
    this.mixer.update(dt)
  }
}

export async function loadCharacter(
  navigation: CharacterNavigation,
  onState: (state: CharacterState) => void,
  reduced: boolean,
): Promise<CharacterController> {
  const { scene, animations } = await new GLTFLoader().loadAsync('/models/character.glb')
  try {
    return new CharacterController(
      scene,
      animations,
      navigation,
      onState,
      reduced,
      'seated',
    )
  } catch (error) {
    releaseModel(scene)
    throw error
  }
}
