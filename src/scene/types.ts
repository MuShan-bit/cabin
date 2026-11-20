export type LightMode = 'day' | 'dusk' | 'night'
export type Subject = 'desk' | 'books' | 'music' | 'clock' | 'about'
export type Interaction = Subject | 'window' | 'lamp'
export interface RoomController {
  toggleFixture(fixture: 'window' | 'lamp'): void
  setTime(date: Date): void
  inspect(subject: Subject): void
  releaseFocus(): void
  reset(): void
  changeLight(mode: LightMode): void
}
