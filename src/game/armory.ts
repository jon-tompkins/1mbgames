import type { TowerId } from './types'

export type StatKey = 'dmg' | 'range' | 'rate' | 'special'

export interface TowerPerks {
  dmg: number
  range: number
  rate: number
  special: number
}

export interface ArmoryState {
  gold: number
  lives: number
  towers: Partial<Record<TowerId, TowerPerks>>
}

export const PERK_MAX = 3

const emptyPerk = (): TowerPerks => ({ dmg: 0, range: 0, rate: 0, special: 0 })

let current: ArmoryState = { gold: 0, lives: 0, towers: {} }

export function bindArmory(state: ArmoryState) {
  current = state
}

export function towerPerk(kind: TowerId): TowerPerks {
  return current.towers[kind] ?? emptyPerk()
}

export function bonusGold(): number {
  return [0, 40, 90, 150][current.gold] ?? 0
}

export function bonusLives(): number {
  return [0, 2, 5, 8][current.lives] ?? 0
}

export function nextCost(level: number): number | null {
  if (level >= PERK_MAX) return null
  return level + 1
}

export function specialBlurb(kind: TowerId): string {
  switch (kind) {
    case 'crumb':
      return 'Shells splash a little wider'
    case 'gatling':
      return 'Tracers bite aircraft harder'
    case 'mortar':
      return 'Bigger cheddar splash'
    case 'frost':
      return 'Deeper chill, longer slow'
    case 'sniper':
      return 'More of the shot ignores armor'
    case 'press':
      return 'The press pays more crumbs'
    case 'banner':
      return 'The rally hits harder'
    case 'flak':
      return 'Wider airburst'
    case 'sam':
      return 'Missiles punch armor in the sky'
  }
}

export const STAT_COPY: Record<StatKey, { name: string; blurb: string }> = {
  dmg: { name: 'Damage', blurb: '+12% damage per rank' },
  range: { name: 'Range', blurb: '+8% range per rank' },
  rate: { name: 'Fire rate', blurb: '+10% shots per rank' },
  special: { name: 'Special', blurb: '' },
}

export const GLOBAL_COPY = {
  gold: ['Starting crumbs', 'Begin each hold with more cheese.', [40, 90, 150]],
  lives: ['Spare lives', 'The door holds a little longer.', [2, 5, 8]],
} as const
