import type { CharacterCommand, CharacterState } from './character'
import type { Daylight } from './sun'

export type Subject = 'desk' | 'books' | 'music' | 'clock' | 'about'
export type Interaction = Subject | 'window' | 'lamp'
export type CharacterAvailability = CharacterState | 'loading' | 'unavailable'
export interface CharacterEvents {
  onState(state: CharacterAvailability): void
  onBlocked(): void
}

export interface RoomController {
  commandCharacter(command: CharacterCommand): boolean
  toggleFixture(fixture: 'window' | 'lamp'): void
  setTime(date: Date, daylight: Daylight): void
  inspect(subject: Subject): void
  releaseFocus(): void
  reset(): void
}
