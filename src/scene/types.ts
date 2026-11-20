export type LightMode = 'day' | 'dusk' | 'night'
export type Subject = 'desk' | 'books' | 'music' | 'about'
export type Interaction = Subject | 'window'
export interface RoomController {
  reset(): void
  changeLight(mode: LightMode): void
}
