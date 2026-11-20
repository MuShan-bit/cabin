export type LightMode = 'day' | 'dusk' | 'night'
export type Subject = 'desk' | 'books' | 'music' | 'about'
export type Interaction = Subject | 'window' | 'lamp'
export interface RoomController {
  toggleFixture(fixture: 'window' | 'lamp'): void
  reset(): void
  changeLight(mode: LightMode): void
}
