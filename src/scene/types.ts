import type { Daylight } from './sun'

export type Subject = 'desk' | 'books' | 'music' | 'clock'
export type Interaction = Subject | 'window' | 'lamp' | 'painting' | 'plant'

export interface RoomController {
  toggleFixture(fixture: 'window' | 'lamp'): void
  setTime(date: Date, daylight: Daylight): void
  inspect(subject: Subject): void
  releaseFocus(): void
  reset(): void
}
