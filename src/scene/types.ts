import type { CharacterState } from './character'
import type { Daylight } from './sun'

export type Subject = 'desk' | 'books' | 'music' | 'clock'
export type Interaction =
  | Subject
  | 'window'
  | 'lamp'
  | 'chair'
  | 'bed'
  | 'painting'
  | 'plant'
export type CharacterAvailability = CharacterState | 'unavailable'
export interface CharacterEvents {
  onState(state: CharacterAvailability): void
  onBlocked(): void
}

export interface RoomController {
  toggleFixture(fixture: 'window' | 'lamp'): void
  setTime(date: Date, daylight: Daylight): void
  inspect(subject: Subject): void
  releaseFocus(): void
  reset(): void
}
