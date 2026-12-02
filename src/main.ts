import '@fontsource/fredoka/latin-400.css'
import '@fontsource/fredoka/latin-600.css'
import '@fontsource/fredoka/latin-700.css'
import './style.css'
import { Sfx } from './game/audio'
import { botAct } from './game/bot'
import {
  ABILITIES,
  CUTSCENES,
  ENEMIES,
  TOWER_ORDER,
  TOWERS,
  getLevel,
  getLevels,
  targetClass,
  useSkirmish,
  waveGroups,
} from './game/content'
import { makeSkirmish } from './game/skirmish'
import { spriteIcon, spritesReady } from './game/sprites'
import type { SpriteName } from './game/sprite-frames'
import {
  STEP,
  bossAlive,
  callPreview,
  callWave,
  createMatch,
  nextWaveIndex,
  sellRefund,
  starCount,
  stageBattle,
  step,
  towerStats,
  tryBuild,
  trySell,
  tryUpgrade,
  upgradeCost,
  useAbility,
} from './game/engine'
import { dist2, WORLD, type Vec } from './game/geom'
import { enemyLabel, mapCanvas, renderBackdrop, renderPlay, renderScene, renderTitle, screenToWorld } from './game/render'
import { bindArmory, GLOBAL_COPY, nextCost, PERK_MAX, specialBlurb, STAT_COPY, type ArmoryState, type StatKey, type TowerPerks } from './game/armory'
import type { AbilityId, Cue, Match, TowerId } from './game/types'

const params = new URLSearchParams(location.search)
const botOn = params.get('bot') === '1'
const skipStory = params.get('skip') === '1'

const sfx = new Sfx()
const app = must('app')
const frame = must('frame')
const canvas = mustCanvas('view')
const ctx: CanvasRenderingContext2D =
  canvas.getContext('2d') ??
  (() => {
    throw new Error('Canvas is unavailable')
  })()

type Screen = 'title' | 'levels' | 'cutscene' | 'play' | 'result' | 'armory'
let screen: Screen = 'title'
let match: Match | null = null
let speed: 1 | 2 = 1
let paused = false
let placing: TowerId | null = null
let selected: number | null = null
let arming: AbilityId | null = null
let hover: Vec | null = null
let outcomeLock = false
let pausedByModal = false
let resultWin = false
let modalOpen = false
let previewSig = ''
let toastUntil = 0
let restartArmed = false

const HOLDS = 6

interface Save {
  seenIntro: boolean
  unlocked: number
  stars: number[]
  bank: number
  first: boolean[]
  perfect: boolean[]
  armory: ArmoryState
  muted: boolean
}

const SAVE_KEY = 'whiskerhold-v1'
let save = loadSave()
sfx.muted = save.muted || params.get('mute') === '1'

let cues: Cue[] = []
let cueIndex = 0
let shown = 0
let cueFrom = 0
let afterCue: () => void = () => showTitle()

const goldEl = must('gold')
const livesEl = must('lives')
const levelNameEl = must('level-name')
const waveLabelEl = must('wave-label')
const previewEl = must('preview')
const callBtn = mustButton('call-wave')
const infoPanel = must('dock-info')
const infoTitle = must('info-title')
const infoStats = must('info-stats')
const infoActions = must('info-actions')
const btnUp = mustButton('btn-up')
const btnSell = mustButton('btn-sell')
const toastEl = must('toast')
const bannerEl = must('banner')
const bossBar = must('bossbar')
const bossName = must('boss-name')
const bossFill = must('boss-fill') as HTMLElement

function must(id: string): HTMLElement {
  const node = document.getElementById(id)
  if (!node) throw new Error(`Missing #${id}`)
  return node
}
function mustButton(id: string): HTMLButtonElement {
  const node = must(id)
  if (!(node instanceof HTMLButtonElement)) throw new Error(`#${id} is not a button`)
  return node
}
function mustCanvas(id: string): HTMLCanvasElement {
  const node = must(id)
  if (!(node instanceof HTMLCanvasElement)) throw new Error(`#${id} is not a canvas`)
  return node
}

function blankPerks(): TowerPerks {
  return { dmg: 0, range: 0, rate: 0, special: 0 }
}
function freshSave(): Save {
  return {
    seenIntro: false,
    unlocked: 1,
    stars: Array(HOLDS).fill(0),
    bank: 0,
    first: Array(HOLDS).fill(false),
    perfect: Array(HOLDS).fill(false),
    armory: { gold: 0, lives: 0, towers: {} },
    muted: false,
  }
}
function loadSave(): Save {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return freshSave()
    const parsed = JSON.parse(raw) as Partial<Save> & { stars?: number[] }
    const stars = Array(HOLDS).fill(0)
    for (let i = 0; i < HOLDS; i++) stars[i] = clampStar(parsed.stars?.[i])
    const first = Array(HOLDS).fill(false)
    const perfect = Array(HOLDS).fill(false)
    let bank = Number(parsed.bank)
    const migrated = !Number.isFinite(bank)
    if (migrated) {
      bank = 0
      for (let i = 0; i < HOLDS; i++) {
        bank += stars[i] ?? 0
        if ((stars[i] ?? 0) > 0) {
          bank += 2
          first[i] = true
        }
        if ((stars[i] ?? 0) >= 3) {
          bank += 1
          perfect[i] = true
        }
      }
    } else {
      for (let i = 0; i < HOLDS; i++) {
        first[i] = Boolean(parsed.first?.[i])
        perfect[i] = Boolean(parsed.perfect?.[i])
      }
    }
    const armory: ArmoryState = {
      gold: clampRank(parsed.armory?.gold),
      lives: clampRank(parsed.armory?.lives),
      towers: {},
    }
    const towers = parsed.armory?.towers ?? {}
    for (const id of Object.keys(towers) as TowerId[]) {
      const row = towers[id]
      if (!row) continue
      armory.towers[id] = {
        dmg: clampRank(row.dmg),
        range: clampRank(row.range),
        rate: clampRank(row.rate),
        special: clampRank(row.special),
      }
    }
    return {
      seenIntro: Boolean(parsed.seenIntro),
      unlocked: Math.min(HOLDS, Math.max(1, Number(parsed.unlocked) || 1)),
      stars,
      bank,
      first,
      perfect,
      armory,
      muted: Boolean(parsed.muted),
    }
  } catch {
    return freshSave()
  }
}
function clampRank(value: unknown): number {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(PERK_MAX, Math.floor(n)))
}
function clampStar(value: unknown): number {
  const n = typeof value === 'number' ? value : 0
  return Math.max(0, Math.min(3, Math.round(n)))
}
function writeSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save))
  } catch {
    /* private mode */
  }
}

let backing = 0
let frameEma = 16
let backingHold = 0
let playFrames = 0

function backingCap() {
  const dpr = window.devicePixelRatio || 1
  const compact = document.documentElement.classList.contains('compact')
  return compact ? Math.min(1.5, dpr) : Math.min(2, dpr)
}

function fitCanvas() {
  const cap = backingCap()
  const floor = Math.min(1.25, cap)
  if (backing <= 0) backing = cap
  backing = Math.min(cap, Math.max(floor, backing))
  const viewW = Math.max(1, canvas.clientWidth)
  const viewH = Math.max(1, canvas.clientHeight)
  const w = Math.max(1, Math.round(viewW * backing))
  const h = Math.max(1, Math.round(viewH * backing))
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
}

function considerBacking(rawMs: number) {
  if (screen !== 'play') {
    playFrames = 0
    return
  }
  playFrames += 1
  if (rawMs <= 0 || rawMs > 80 || playFrames < 10) return
  if (backingHold > 0) {
    backingHold -= 1
    return
  }
  frameEma = frameEma * 0.8 + rawMs * 0.2
  const cap = backingCap()
  const floor = Math.min(1.25, cap)
  let next = backing
  if (frameEma > 20 && backing > floor + 0.02) next = Math.max(floor, Math.round((backing - 0.125) * 8) / 8)
  else if (frameEma < 12 && backing < cap - 0.02) next = Math.min(cap, Math.round((backing + 0.125) * 8) / 8)
  if (Math.abs(next - backing) < 0.02) return
  backing = next
  frameEma = 16
  backingHold = 12
  fitCanvas()
}

const FIELD: Record<string, string> = {
  meadow: '#5f9a3c',
  barley: '#c2a44a',
  creek: '#4c8a3e',
  yarn: '#7c7a56',
  night: '#163238',
}

const LOADOUT: { id: TowerId; need: number; short: string; role: string }[] = [
  { id: 'crumb', need: 1, short: 'Cannon', role: 'Ground. Shells along the road' },
  { id: 'gatling', need: 1, short: 'Gun', role: 'Both. Fast tracers, softer on aircraft' },
  { id: 'frost', need: 1, short: 'Cryo', role: 'Ground. Slows a clump on the road' },
  { id: 'mortar', need: 2, short: 'Mortar', role: 'Ground. Arcing splash' },
  { id: 'flak', need: 2, short: 'Flak', role: 'Air only. Bursts among aircraft' },
  { id: 'sniper', need: 3, short: 'Rifle', role: 'Both. Long range, softer on aircraft' },
  { id: 'sam', need: 3, short: 'SAM', role: 'Air only. Homing missiles' },
  { id: 'press', need: 4, short: 'Supply', role: 'Pays gold on a timer' },
  { id: 'banner', need: 5, short: 'Banner', role: 'Camp. Buffs nearby towers' },
]

const ABILITY_NEED: Record<AbilityId, number> = { bomb: 1, glue: 2, drum: 3 }

const UNIT_SPRITE: Record<string, SpriteName> = {
  scout: 'scout', runner: 'scout', swarm: 'scout', armor: 'armor', healer: 'healer',
  shield: 'shield', walker: 'walker', heavy: 'heavy', flyer: 'flyer', jet: 'jet',
  bomber: 'bomber', gyro: 'gyro', balloon: 'balloon', boss1: 'boss1', boss2: 'boss2',
  boss3: 'boss3', boss4: 'heavy', boss5: 'boss1',
}

function unitSprite(kind: string): SpriteName {
  return UNIT_SPRITE[kind] ?? 'scout'
}

function fieldColor(): string {
  if (match?.level.id === 'kite') return '#6eae52'
  return FIELD[match?.level.biome ?? 'meadow'] ?? '#5f9a3c'
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean }
  return (
    nav.standalone === true ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches
  )
}

function isIPhoneSafari(): boolean {
  const ua = navigator.userAgent
  return /iPhone|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

function availableTowers(): TowerId[] {
  return LOADOUT.filter((item) => item.need <= save.unlocked).map((item) => item.id)
}

function readSafe() {
  const cs = getComputedStyle(document.documentElement)
  const n = (name: string) => {
    const raw = cs.getPropertyValue(name).trim()
    const value = parseFloat(raw)
    return Number.isFinite(value) ? value : 0
  }
  return { top: n('--safe-t'), right: n('--safe-r'), bottom: n('--safe-b'), left: n('--safe-l') }
}

function layout() {
  const vv = window.visualViewport
  const w = vv?.width ?? window.innerWidth
  const h = vv?.height ?? window.innerHeight
  const ox = vv?.offsetLeft ?? 0
  const oy = vv?.offsetTop ?? 0
  app.style.position = 'fixed'
  app.style.left = '0'
  app.style.top = '0'
  app.style.transform = `translate(${ox}px, ${oy}px)`
  app.style.width = `${w}px`
  app.style.height = `${h}px`
  const root = document.documentElement
  root.style.setProperty('--vvw', `${w}px`)
  root.style.setProperty('--vvh', `${h}px`)

  const standalone = isStandalone()
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const portrait = coarse && h > w && Math.min(w, h) <= 540
  const frameH = Math.min(w, h * (16 / 9)) * (9 / 16)
  const compact = !portrait && (standalone || (h <= 540 && w > h) || frameH < 320)
  root.classList.toggle('portrait-phone', portrait)
  root.classList.toggle('compact', compact)
  root.classList.toggle('standalone', standalone)
  root.classList.toggle('touch', coarse)
  const advance = document.querySelector('.advance')
  if (advance) advance.textContent = coarse ? 'Tap to continue' : 'Click or space'

  const safe = readSafe()
  if (!compact) {
    const frameW = Math.min(w, h * (16 / 9))
    const frameH = frameW * (9 / 16)
    frame.style.width = `${frameW}px`
    frame.style.height = `${frameH}px`
    frame.style.borderRadius = ''
    canvas.style.left = '0'
    canvas.style.top = '0'
    canvas.style.width = '100%'
    canvas.style.height = '100%'
    fitCanvas()
    placeInfo()
    return
  }

  root.style.setProperty('--hud-h', 'auto')
  root.style.setProperty('--hud-top', `${safe.top}px`)
  root.style.setProperty('--rail', '52px')
  root.style.setProperty('--field', fieldColor())
  frame.style.width = '100%'
  frame.style.height = '100%'
  frame.style.borderRadius = '0'
  canvas.style.left = '0'
  canvas.style.top = '0'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  fitCanvas()
  placeInfo()
}

function show(id: string, on: boolean) {
  must(id).classList.toggle('hidden', !on)
}

function setScreen(next: Screen) {
  screen = next
  show('title', next === 'title')
  show('levels', next === 'levels')
  show('armory', next === 'armory')
  show('cutscene', next === 'cutscene')
  show('result', next === 'result')
  show('hud', next === 'play')
  layout()
  if (next !== 'play') {
    paused = false
    show('pause-layer', false)
  }
  if (next !== 'title') show('fs-nudge', false)
}

function paintTitleStars() {
  const stars = document.getElementById('title-stars')
  if (stars) stars.textContent = `${save.bank} stars in the armory`
}

function showTitle() {
  closeModal()
  paintTitleStars()
  setScreen('title')
}

function showLevels() {
  closeModal()
  buildLevelGrid()
  const open = save.unlocked > 1
  must('skirmish').classList.toggle('hidden', !open)
  setScreen('levels')
}

function playSkirmish() {
  const field = document.getElementById('seed')
  const seed = (field instanceof HTMLInputElement ? field.value : '').trim() || 'line'
  if (field instanceof HTMLInputElement) field.value = seed
  useSkirmish(makeSkirmish(seed))
  beginLevel('skirmish')
}

function perkRow(id: TowerId): TowerPerks {
  return save.armory.towers[id] ?? blankPerks()
}

function showArmory() {
  closeModal()
  paintArmory()
  setScreen('armory')
}

function paintArmory() {
  must('armory-bank').textContent = `${save.bank} stars`
  const root = must('armory-body')
  root.innerHTML = ''
  const globals = document.createElement('div')
  globals.className = 'armory-block'
  globals.innerHTML = '<h3>The road</h3>'
  for (const key of ['gold', 'lives'] as const) {
    const level = save.armory[key]
    const cost = nextCost(level)
    const copy = GLOBAL_COPY[key]
    const row = document.createElement('div')
    row.className = 'perk'
    const gain = copy[2][Math.min(level, 2)] ?? copy[2][0]
    row.innerHTML = `<div><b>${copy[0]}</b><span>${copy[1]} ${level ? `Rank ${level}: +${gain}.` : ''}</span></div>`
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'btn'
    button.textContent = cost == null ? 'Max' : `${cost} ★`
    button.disabled = cost == null || save.bank < cost
    button.addEventListener('click', () => {
      if (cost == null || save.bank < cost) return
      save.bank -= cost
      save.armory[key] = level + 1
      writeSave()
      paintArmory()
    })
    row.append(button)
    globals.append(row)
  }
  root.append(globals)
  for (const item of LOADOUT) {
    const block = document.createElement('div')
    block.className = 'armory-block'
    const perk = perkRow(item.id)
    const icon = document.createElement('canvas')
    icon.width = 72
    icon.height = 56
    spriteIcon(icon, item.id)
    block.append(icon)
    const title = document.createElement('h3')
    title.innerHTML = `${TOWERS[item.id].name} <em>${targetClass(item.id)}</em>`
    block.append(title)
    for (const stat of ['dmg', 'range', 'rate', 'special'] as StatKey[]) {
      const level = perk[stat]
      const cost = nextCost(level)
      const row = document.createElement('div')
      row.className = 'perk'
      const blurb = stat === 'special' ? specialBlurb(item.id) : STAT_COPY[stat].blurb
      row.innerHTML = `<div><b>${stat === 'special' ? 'Special' : STAT_COPY[stat].name}</b><span>${blurb}${level ? ` · rank ${level}` : ''}</span></div>`
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'btn'
      button.textContent = cost == null ? 'Max' : `${cost} ★`
      button.disabled = cost == null || save.bank < cost
      button.addEventListener('click', () => {
        if (cost == null || save.bank < cost) return
        save.bank -= cost
        const next = perkRow(item.id)
        next[stat] = level + 1
        save.armory.towers[item.id] = next
        writeSave()
        paintArmory()
      })
      row.append(button)
      block.append(row)
    }
    root.append(block)
  }
}

function playCutscene(id: string, next: () => void) {
  cues = CUTSCENES[id] ?? []
  if (cues.length === 0 || skipStory) {
    next()
    return
  }
  cueIndex = 0
  shown = 0
  cueFrom = performance.now()
  afterCue = next
  setScreen('cutscene')
  paintCue()
}

function currentCue(): Cue | undefined {
  return cues[cueIndex]
}

function paintCue() {
  const cue = currentCue()
  if (!cue) return
  const who = must('who')
  who.textContent = cue.speaker
  who.className = cue.side === 'narrator' ? 'narrator' : ''
  const full = cue.text
  must('line').textContent = full.slice(0, Math.floor(shown))
}

function advanceCue() {
  const cue = currentCue()
  if (!cue) return
  if (shown < cue.text.length) {
    shown = cue.text.length
    paintCue()
    return
  }
  if (cueIndex + 1 < cues.length) {
    cueIndex += 1
    shown = 0
    cueFrom = performance.now()
    paintCue()
    return
  }
  afterCue()
}

function setDrawer(open: boolean) {
  must('drawer').classList.toggle('open', open)
  must('build-tab').classList.toggle('hidden', open)
  if (open) {
    must('drawer').scrollTop = 0
    must('cards').scrollTop = 0
  }
}

function startLevel(id: string) {
  bindArmory(save.armory)
  match = createMatch(id)
  speed = 1
  paused = false
  placing = null
  selected = null
  arming = null
  hover = null
  outcomeLock = false
  previewSig = ''
  restartArmed = false
  setScreen('play')
  if (params.get('shot') === 'battle') {
    stageBattle(match)
    for (let i = 0; i < 100; i++) step(match, STEP)
    match.notice = ''
    match.noticeUntil = 0
    toastEl.classList.add('hidden')
  }
  setDrawer(!document.documentElement.classList.contains('compact'))
  if (params.get('shot') !== 'battle' && document.documentElement.classList.contains('compact') && match.level.index === 0) {
    toast('Drag a tower onto a pad, or tap then tap', 3200)
  }
  show('pause-layer', false)
  updateHud()
}

function beginLevel(id: string) {
  const level = getLevel(id)
  playCutscene(level.pre, () => startLevel(id))
}

interface UnlockNote {
  title: string
  text: string
  kind: 'tower' | 'ability'
}

function unlocksBetween(before: number, after: number): UnlockNote[] {
  const notes: UnlockNote[] = []
  for (const item of LOADOUT) {
    if (item.need > before && item.need <= after) {
      notes.push({ title: TOWERS[item.id].name, text: item.role, kind: 'tower' })
    }
  }
  for (const id of ['glue', 'drum'] as const) {
    if (ABILITY_NEED[id] > before && ABILITY_NEED[id] <= after) {
      notes.push({ title: ABILITIES[id].name, text: ABILITIES[id].blurb, kind: 'ability' })
    }
  }
  return notes
}

let lastGain = 0

function saveWin(index: number, stars: number): UnlockNote[] {
  if (match?.level.id === 'skirmish') {
    lastGain = stars
    save.bank += stars
    writeSave()
    return []
  }
  const before = save.unlocked
  save.stars[index] = Math.max(save.stars[index] ?? 0, stars)
  let gain = stars
  if (!save.first[index]) {
    gain += 2
    save.first[index] = true
  }
  if (stars >= 3 && !save.perfect[index]) {
    gain += 1
    save.perfect[index] = true
  }
  lastGain = gain
  save.bank += gain
  save.unlocked = Math.max(save.unlocked, Math.min(HOLDS, index + 2))
  writeSave()
  buildCards()
  return unlocksBetween(before, save.unlocked)
}

function showUnlocks(notes: UnlockNote[], done: () => void) {
  if (!notes.length) {
    done()
    return
  }
  const note = notes[0]!
  must('unlock-kicker').textContent = note.kind === 'ability' ? 'New ability unlocked' : 'New tower unlocked'
  must('unlock-title').textContent = note.title
  must('unlock-text').textContent = note.text
  show('unlock', true)
  const next = mustButton('unlock-next')
  next.textContent = notes.length > 1 ? 'Next' : 'Onward'
  const go = () => {
    next.removeEventListener('click', go)
    show('unlock', false)
    showUnlocks(notes.slice(1), done)
  }
  next.addEventListener('click', go)
}

function showResult(win: boolean, stars: number, levelIndex: number) {
  resultWin = win
  const level = getLevels()[levelIndex]
  must('result-kicker').textContent = level?.name ?? 'Hold'
  must('result-title').textContent = win ? 'Road held' : 'The line broke'
  const quips = [
    'They reached the base.',
    'Road held.',
    'Held, with lives to spare.',
    'Clean hold.',
  ]
  must('result-quip').textContent = quips[win ? stars : 0] ?? quips[1]!
  must('result-next').classList.toggle('hidden', match?.level.id === 'skirmish')
  const starsEl = must('result-stars')
  starsEl.innerHTML = ''
  for (let i = 1; i <= 3; i++) {
    const span = document.createElement('span')
    span.textContent = '★'
    if (win && i <= stars) {
      span.className = 'on'
      span.style.animationDelay = `${i * 0.12}s`
    }
    starsEl.appendChild(span)
  }
  const stats = must('result-stats')
  stats.innerHTML = ''
  if (match) {
    for (const [label, value] of [
      ['Lives', `${match.lives}/${match.maxLives}`],
      ['Stars earned', win ? `+${lastGain}  (bank ${save.bank})` : '0'],
      ['Sent home', String(match.kills)],
      ['Crumbs', String(Math.round(match.earned))],
    ] as const) {
      const li = document.createElement('li')
      li.textContent = `${label}: ${value}`
      stats.appendChild(li)
    }
  }
  const next = mustButton('result-next')
  const more = win && levelIndex < 4
  next.classList.toggle('hidden', !more)
  setScreen('result')
}

function worldPoint(event: PointerEvent): Vec {
  return screenToWorld(canvas, event.clientX, event.clientY)
}

function hitWorld(cssRadius: number, floor: number): number {
  const rect = canvas.getBoundingClientRect()
  const scale = Math.min(rect.width / WORLD.w, rect.height / WORLD.h) || 1
  return Math.max(floor, cssRadius / scale)
}

function slotAt(p: Vec): number | null {
  if (!match) return null
  const reach = Math.max(56, hitWorld(28, 56))
  let best = -1
  let bestD = reach * reach
  match.level.slots.forEach((slot, index) => {
    const d = dist2(p, slot)
    if (d < bestD) {
      bestD = d
      best = index
    }
  })
  return best >= 0 ? best : null
}

function towerAt(p: Vec): number | null {
  if (!match) return null
  const reach = hitWorld(22, 34)
  let best: number | null = null
  let bestD = reach * reach
  for (const tower of match.towers) {
    const d = dist2(p, tower)
    if (d < bestD) {
      bestD = d
      best = tower.id
    }
  }
  return best
}

function toast(text: string, ms = 2400) {
  toastEl.textContent = text
  toastEl.classList.remove('hidden')
  toastUntil = performance.now() + ms
}

function clearToast() {
  toastEl.classList.add('hidden')
  toastUntil = 0
}

function showBanner(text: string, boss = false) {
  bannerEl.textContent = text
  bannerEl.classList.toggle('boss', boss)
  bannerEl.classList.remove('hidden')
  bannerEl.style.animation = 'none'
  void bannerEl.offsetWidth
  bannerEl.style.animation = ''
  window.setTimeout(() => bannerEl.classList.add('hidden'), 900)
}

function onMap(p: Vec) {
  if (!match || screen !== 'play' || paused || modalOpen) return
  if (match.phase === 'won' || match.phase === 'lost') return
  sfx.unlock()
  if (arming) {
    const res = useAbility(match, arming, p.x, p.y)
    if (!res.ok && res.reason) toast(res.reason)
    if (res.ok || arming === 'drum') arming = null
    if (res.ok) sfx.ui()
    frame.classList.toggle('cross', arming != null)
    return
  }
  const slot = slotAt(p)
  if (placing) {
    if (slot != null && !match.towers.some((t) => t.slot === slot)) {
      const res = tryBuild(match, slot, placing)
      if (!res.ok && res.reason) toast(res.reason)
      else {
        selected = match.towers[match.towers.length - 1]?.id ?? null
        clearToast()
      }
      return
    }
    const hit = towerAt(p)
    if (hit != null) {
      selected = hit
      placing = null
      return
    }
    toast('Still holding that tower. Tap a pad, or the tower again to cancel.')
    return
  }
  const tower = towerAt(p)
  if (tower != null) {
    selected = tower
    return
  }
  if (slot != null) toast('Pick a tower first.')
  selected = null
}

function togglePause(force?: boolean) {
  if (screen !== 'play') return
  paused = force ?? !paused
  show('pause-layer', paused && !modalOpen)
  mustButton('pause').setAttribute('aria-pressed', paused ? 'true' : 'false')
}

function toggleSpeed() {
  speed = speed === 1 ? 2 : 1
  mustButton('speed').textContent = speed === 1 ? '1×' : '2×'
  mustButton('speed').classList.toggle('on', speed === 2)
}

function toggleMute() {
  sfx.muted = !sfx.muted
  save.muted = sfx.muted
  writeSave()
  mustButton('mute').textContent = sfx.muted ? '🔇' : '🔊'
  mustButton('mute').setAttribute('aria-pressed', sfx.muted ? 'true' : 'false')
}

function openModal(title: string, body: string) {
  modalOpen = true
  must('modal-title').textContent = title
  must('modal-body').innerHTML = body
  show('modal', true)
  show('fs-nudge', false)
  requestAnimationFrame(() => {
    const body = must('modal-body')
    body.classList.toggle('can-scroll', body.scrollHeight > body.clientHeight + 8)
  })
  if (screen === 'play') show('pause-layer', false)
}
function closeModal() {
  modalOpen = false
  restartArmed = false
  show('modal', false)
  if (pausedByModal) {
    pausedByModal = false
    paused = false
    show('pause-layer', false)
    return
  }
  if (paused && screen === 'play') show('pause-layer', true)
}

function howHtml(): string {
  return `
    <div class="help-grid">
      <div>
        <h3>The road</h3>
        <p>Units follow the road to the base. Each one that arrives costs a life. At zero lives, the road is lost.</p>
        <h3>Building</h3>
        <p>Open Build. Drag a tower onto a pad, or tap it, then tap a pad. The ring is its range. Upgrade twice, or sell for 60%.</p>
        <h3>Sky</h3>
        <p>Cannon, mortar, and cryo only hit the road. Flak and missiles only hit aircraft. Gatling and the rifle hit both, softer in the sky.</p>
      </div>
      <div>
        <h3>Waves</h3>
        <p>Start when you are ready. Call the next wave early for extra gold. Wait too long and it starts itself.</p>
        <h3>Abilities</h3>
        <p>Bomb splashes ground and air. Glue slows the road. Drum speeds every tower for a moment.</p>
        <h3>Stars</h3>
        <p>A clear is 1 star. 40% lives left is 2. 75% is 3. First clear of a road pays 2 extra. First perfect clear pays 1 more. Spend them in the Armory. They stay on this device.</p>
      </div>
    </div>
    <div class="keys">
    <h3>Keys</h3>
      <span><kbd>1</kbd>–<kbd>7</kbd> towers</span>
      <span><kbd>U</kbd> upgrade</span>
      <span><kbd>Enter</kbd> call wave</span>
      <span><kbd>Space</kbd> pause</span>
      <span><kbd>F</kbd> speed</span>
      <span><kbd>M</kbd> mute</span>
      <span><kbd>Esc</kbd> cancel</span>
    </div>`
}

function settingsHtml(): string {
  return `
    <p>The hold is paused.</p>
    <div class="result-actions">
      <button id="set-full" type="button" class="btn">Full screen</button>
      <button id="set-restart" type="button" class="btn">Restart hold</button>
      <button id="set-map" type="button" class="btn ghost">Abandon to map</button>
      <button id="set-how" type="button" class="btn ghost">How to play</button>
    </div>`
}

function wireSettings() {
  const restart = document.getElementById('set-restart')
  const map = document.getElementById('set-map')
  const how = document.getElementById('set-how')
  restart?.addEventListener('click', () => {
    if (!restartArmed) {
      restartArmed = true
      restart.textContent = 'Really restart?'
      return
    }
    if (match) {
      closeModal()
      startLevel(match.level.id)
    }
  })
  map?.addEventListener('click', () => {
    closeModal()
    showLevels()
  })
  how?.addEventListener('click', () => openModal('How to play', howHtml()))
  document.getElementById('set-full')?.addEventListener('click', () => {
    closeModal()
    void toggleFullscreen()
  })
}

function buildCards() {
  const row = must('cards')
  row.innerHTML = ''
  for (const item of LOADOUT) {
    if (item.need > save.unlocked) continue
    const id = item.id
    const def = TOWERS[id]
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'card'
    button.dataset.tower = id
    button.title = def.name
    const icon = document.createElement('canvas')
    icon.width = 120
    icon.height = 72
    const ictx = icon.getContext('2d')
    if (ictx) spriteIcon(icon, id)
    const name = document.createElement('div')
    name.className = 'nm'
    name.innerHTML = `<span class="full">${def.name}</span><span class="short">${item.short}</span>`
    const price = document.createElement('div')
    price.className = 'pr'
    price.innerHTML = `<i></i>${def.cost}`
    const badge = document.createElement('span')
    badge.className = `badge ${targetClass(id)}`
    badge.textContent = targetClass(id) === 'both' ? 'both' : targetClass(id) === 'air' ? 'air' : targetClass(id) === 'ground' ? 'ground' : 'camp'
    button.append(badge, icon, name, price)
    button.addEventListener('pointerdown', (event) => beginDrag(event, id, button))
    row.appendChild(button)
  }
}

let drag: { id: TowerId; pid: number; x: number; y: number; moved: boolean } | null = null

function beginDrag(event: PointerEvent, id: TowerId, button: HTMLButtonElement) {
  if (event.button !== 0) return
  event.preventDefault()
  drag = { id, pid: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  button.setPointerCapture(event.pointerId)
  const move = (ev: PointerEvent) => {
    if (!drag || ev.pointerId !== drag.pid) return
    if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) > 8) {
      drag.moved = true
      placing = drag.id
      selected = null
      arming = null
      hover = screenToWorld(canvas, ev.clientX, ev.clientY)
    }
  }
  const up = (ev: PointerEvent) => {
    if (!drag || ev.pointerId !== drag.pid) return
    button.removeEventListener('pointermove', move)
    button.removeEventListener('pointerup', up)
    button.removeEventListener('pointercancel', up)
    const moved = drag.moved
    const kind = drag.id
    drag = null
    if (!moved) {
      placing = placing === kind ? null : kind
      selected = null
      return
    }
    const p = screenToWorld(canvas, ev.clientX, ev.clientY)
    const overMenu = document.getElementById('drawer')?.contains(document.elementFromPoint(ev.clientX, ev.clientY))
    const slot = overMenu ? null : slotAt(p)
    if (match && slot != null && !match.towers.some((t) => t.slot === slot)) {
      const res = tryBuild(match, slot, kind)
      if (!res.ok && res.reason) toast(res.reason)
      else {
        selected = match.towers[match.towers.length - 1]?.id ?? null
        clearToast()
      }
    }
    placing = null
    hover = null
  }
  button.addEventListener('pointermove', move)
  button.addEventListener('pointerup', up)
  button.addEventListener('pointercancel', up)
}

function buildLevelGrid() {
  const grid = must('level-grid')
  grid.innerHTML = ''
  for (const level of getLevels()) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'level'
    const open = level.index < save.unlocked
    if (!open) button.classList.add('locked')
    const thumb = document.createElement('canvas')
    thumb.width = 320
    thumb.height = 180
    const src = mapCanvas(createMatch(level.id))
    const tctx = thumb.getContext('2d')
    tctx?.drawImage(src, 0, 0, 320, 180)
    const name = document.createElement('div')
    name.className = 'ln'
    name.textContent = level.name
    const sub = document.createElement('div')
    sub.className = 'ls'
    sub.textContent = open ? `${level.waves.length} waves` : 'Locked'
    const stars = document.createElement('div')
    stars.className = 'st'
    const got = save.stars[level.index] ?? 0
    stars.textContent = open ? `${'★'.repeat(got)}${'☆'.repeat(3 - got)}` : ''
    button.append(thumb, name, sub, stars)
    button.addEventListener('click', () => {
      if (open) beginLevel(level.id)
    })
    grid.appendChild(button)
  }
}

function selectedTower() {
  return match?.towers.find((tower) => tower.id === selected) ?? null
}

function updateHud() {
  if (!match || screen !== 'play') return
  goldEl.textContent = String(Math.floor(match.gold))
  livesEl.textContent = String(match.lives)
  levelNameEl.textContent = match.level.name
  const shownWave = match.phase === 'prep' ? 1 : Math.min(match.level.waves.length, Math.max(1, match.waveIndex + 1))
  waveLabelEl.textContent = `${shownWave}/${match.level.waves.length}`

  const compact = document.documentElement.classList.contains('compact')
  const preview = callPreview(match)
  callBtn.disabled = !preview.enabled
  if (compact) {
    if (!preview.enabled) callBtn.textContent = 'Wait'
    else if (match.phase === 'prep') callBtn.textContent = 'Start'
    else callBtn.textContent = preview.bonus ? `+${preview.bonus}` : 'Next'
    callBtn.title = preview.label
  } else {
    callBtn.textContent = preview.label
    callBtn.title = preview.label
  }

  const next = nextWaveIndex(match)
  const wave = match.level.waves[next]
  const sig = `${compact}:${match.phase}:${next}:${wave ? waveGroups(wave).map((g) => g.kind + g.count).join('.') : ''}`
  if (sig !== previewSig && wave) {
    previewSig = sig
    previewEl.innerHTML = ''
    if (match.phase === 'wave' && match.started.some((started) => !started)) {
      const label = document.createElement('div')
      label.className = 'pip'
      label.textContent = 'Next'
      previewEl.appendChild(label)
    }
    for (const group of waveGroups(wave)) {
      const pip = document.createElement('div')
      pip.className = 'pip'
      pip.title = ENEMIES[group.kind].name
      const icon = document.createElement('canvas')
      icon.width = 42
      icon.height = 32
      const ictx = icon.getContext('2d')
      if (ictx) spriteIcon(icon, unitSprite(group.kind))
      const count = document.createElement('span')
      count.textContent = compact ? String(group.count) : `${group.count} ${enemyLabel(group.kind)}`
      pip.append(icon, count)
      previewEl.appendChild(pip)
    }
  }

  for (const card of document.querySelectorAll<HTMLButtonElement>('.card')) {
    const id = card.dataset.tower as TowerId
    card.classList.toggle('on', placing === id)
    card.classList.toggle('poor', match.gold < TOWERS[id].cost)
  }

  const tower = selectedTower()
  if (tower) {
    const def = TOWERS[tower.kind]
    const stats = towerStats(match, tower)
    const cost = upgradeCost(tower)
    infoTitle.textContent = `${def.name}  ·  ${['I', 'II', 'III'][tower.tier]}`
    if (tower.kind === 'press') infoStats.textContent = `${stats.gold} gold every ${stats.goldEvery}s`
    else if (tower.kind === 'banner') infoStats.textContent = `+${Math.round(stats.buffDmg * 100)}% damage in the ring`
    else {
      const notes = compact
        ? [`${Math.round(stats.damage)} dmg`, `${stats.rate.toFixed(1)}/s`]
        : [`${Math.round(stats.damage)} dmg`, `${stats.rate.toFixed(1)}/s`, `range ${Math.round(stats.range)}`]
      if (!compact && !def.air) notes.push('ground only')
      if (!compact && stats.splash > 0) notes.push('splash')
      if (!compact && stats.slow > 0) notes.push('slows')
      if (!compact && stats.pierce > 0) notes.push('punches armor')
      infoStats.textContent = notes.join(' · ')
    }
    infoActions.classList.remove('hidden')
    btnUp.textContent = cost == null ? 'Maxed' : `Upgrade ${cost}`
    btnUp.disabled = cost == null || match.gold < cost
    btnSell.textContent = `Sell +${sellRefund(tower)}`
  } else if (placing) {
    const def = TOWERS[placing]
    const role = LOADOUT.find((item) => item.id === placing)?.role ?? def.blurb
    const tier = def.tiers[0]
    infoTitle.textContent = `${def.name} · ${targetClass(placing)}`
    infoStats.textContent = `${role} · ${tier.damage} dmg · range ${tier.range}`
    infoActions.classList.add('hidden')
  } else if (match.level.index === 0 && match.phase === 'prep' && match.towers.length === 0) {
    infoTitle.textContent = compact ? 'Tap a tower, then a pad' : 'Stone pads only'
    infoStats.textContent = compact ? '' : 'Pick a tower below, then tap a pad on the grass.'
    infoActions.classList.add('hidden')
  } else if (match.level.index === 0 && match.phase === 'prep') {
    infoTitle.textContent = compact ? 'Tap Start when ready' : 'Ready when you are'
    infoStats.textContent = compact ? '' : 'Call the wave. Calling later waves early pays extra gold.'
    infoActions.classList.add('hidden')
  } else if (arming) {
    infoTitle.textContent = ABILITIES[arming].name
    infoStats.textContent = ABILITIES[arming].blurb
    infoActions.classList.add('hidden')
  } else {
    infoTitle.textContent = 'Hold the road'
    infoStats.textContent = 'Select a tower to upgrade it, or call the next march.'
    infoActions.classList.add('hidden')
  }

  const boss = bossAlive(match)
  bossBar.classList.toggle('hidden', !boss)
  if (boss) {
    bossName.textContent = ENEMIES[boss.kind].name
    const total = boss.maxHp + boss.maxShield
    const left = Math.max(0, boss.hp) + Math.max(0, boss.shield)
    bossFill.style.width = `${(left / total) * 100}%`
  }

  for (const button of document.querySelectorAll<HTMLButtonElement>('.ab')) {
    const id = button.dataset.ab as AbilityId
    button.classList.toggle('hidden', ABILITY_NEED[id] > save.unlocked)
    const cd = match.cooldowns[id]
    const max = ABILITIES[id].cooldown
    const label = button.querySelector('i')
    if (label instanceof HTMLElement) label.style.height = cd > 0 ? `${(cd / max) * 100}%` : '0%'
    button.classList.toggle('armed', arming === id)
    button.classList.toggle('cooling', cd > 0)
    const small = button.querySelector('small')
    if (small) {
      if (id === 'drum' && match.drumLeft > 0) small.textContent = `${Math.ceil(match.drumLeft)}s`
      else if (cd > 0) small.textContent = `${Math.ceil(cd)}s`
      else small.textContent = id === 'bomb' ? 'Splash' : id === 'glue' ? 'Slow' : 'Haste'
    }
  }

  if (match.notice && match.time < match.noticeUntil) {
    toastEl.textContent = match.notice
    toastEl.classList.remove('hidden')
  } else if (performance.now() > toastUntil) {
    toastEl.classList.add('hidden')
  }

  const showInfo = Boolean(tower) || Boolean(placing)
  infoPanel.classList.toggle('hidden', !showInfo)
  must('dock').classList.toggle('hidden', !showInfo)
  placeInfo()
}

function placeInfo() {
  const compact = document.documentElement.classList.contains('compact')
  if (!compact || screen !== 'play' || infoPanel.classList.contains('hidden')) {
    infoPanel.style.left = ''
    infoPanel.style.top = ''
    infoPanel.style.width = ''
    infoPanel.style.maxWidth = ''
    infoPanel.style.transform = ''
    return
  }
  const crect = canvas.getBoundingClientRect()
  const frect = frame.getBoundingClientRect()
  infoPanel.style.width = 'max-content'
  infoPanel.style.maxWidth = `${Math.min(crect.width - 160, 360)}px`
  infoPanel.style.left = `${crect.left - frect.left + crect.width / 2}px`
  infoPanel.style.top = 'auto'
  infoPanel.style.bottom = '8px'
  infoPanel.style.transform = 'translateX(-50%)'
}

function watchOutcome() {
  if (!match || outcomeLock || screen !== 'play') return
  if (match.phase !== 'won' && match.phase !== 'lost') return
  outcomeLock = true
  const won = match.phase === 'won'
  const stars = starCount(match.lives, match.maxLives)
  const index = match.level.index
  const notes = won ? saveWin(index, stars) : []
  window.setTimeout(() => {
    if (!match) return
    if (won) playCutscene(match.level.post, () => showUnlocks(notes, () => showResult(true, stars, index)))
    else showResult(false, 0, index)
  }, won ? 700 : 450)
}

mustButton('play').addEventListener('click', () => {
  sfx.unlock()
  if (!save.seenIntro) {
    save.seenIntro = true
    writeSave()
    playCutscene('intro', showLevels)
  } else showLevels()
})
mustButton('story').addEventListener('click', () => {
  sfx.unlock()
  playCutscene('intro', showTitle)
})
mustButton('how').addEventListener('click', () => openModal('How to play', howHtml()))
mustButton('title-armory').addEventListener('click', showArmory)
mustButton('map-armory').addEventListener('click', showArmory)
mustButton('armory-back').addEventListener('click', showLevels)
mustButton('back-title').addEventListener('click', showTitle)
mustButton('build-tab').addEventListener('click', () => setDrawer(true))
mustButton('drawer-close').addEventListener('click', () => setDrawer(false))
mustButton('air-close').addEventListener('click', () => show('aircard', false))
mustButton('skip').addEventListener('click', (event) => {
  event.stopPropagation()
  afterCue()
})
must('cutscene').addEventListener('click', (event) => {
  if ((event.target as HTMLElement).id === 'skip') return
  advanceCue()
})
callBtn.addEventListener('click', () => {
  if (!match) return
  sfx.unlock()
  callWave(match, false)
})
mustButton('pause').addEventListener('click', () => togglePause())
mustButton('resume').addEventListener('click', () => togglePause(false))
mustButton('speed').addEventListener('click', toggleSpeed)
mustButton('mute').addEventListener('click', toggleMute)
mustButton('gear').addEventListener('click', () => {
  if (!paused) pausedByModal = true
  paused = true
  restartArmed = false
  openModal('Settings', settingsHtml())
  wireSettings()
})
mustButton('modal-close').addEventListener('click', closeModal)
btnUp.addEventListener('click', () => {
  if (!match || selected == null) return
  const res = tryUpgrade(match, selected)
  if (!res.ok && res.reason) toast(res.reason)
})
btnSell.addEventListener('click', () => {
  if (!match || selected == null) return
  trySell(match, selected)
  selected = null
})
mustButton('result-retry').addEventListener('click', () => {
  if (match) startLevel(match.level.id)
})
mustButton('result-map').addEventListener('click', showLevels)
mustButton('result-next').addEventListener('click', () => {
  if (!match || match.level.id === 'skirmish') return
  const next = getLevels()[match.level.index + 1]
  if (next) beginLevel(next.id)
})
mustButton('seed-play').addEventListener('click', playSkirmish)
mustButton('seed-random').addEventListener('click', () => {
  const field = must('seed')
  if (field instanceof HTMLInputElement) field.value = Math.random().toString(36).slice(2, 8)
})

for (const button of document.querySelectorAll<HTMLButtonElement>('.ab')) {
  button.addEventListener('click', () => {
    if (!match || match.phase === 'prep') {
      toast('Abilities wake up with the first wave.')
      return
    }
    const id = button.dataset.ab as AbilityId
    if (match.cooldowns[id] > 0) return
    if (id === 'drum') {
      const res = useAbility(match, 'drum')
      if (!res.ok && res.reason) toast(res.reason)
      arming = null
      return
    }
    arming = arming === id ? null : id
    placing = null
    frame.classList.toggle('cross', arming != null)
  })
}

canvas.addEventListener('pointerdown', (event) => {
  if (screen !== 'play' || event.button !== 0) return
  try {
    canvas.setPointerCapture(event.pointerId)
  } catch {
    /* pointer already gone */
  }
  onMap(worldPoint(event))
})
canvas.addEventListener('pointerup', (event) => {
  if (canvas.hasPointerCapture(event.pointerId)) {
    try {
      canvas.releasePointerCapture(event.pointerId)
    } catch {
      /* already released */
    }
  }
})
canvas.addEventListener('pointercancel', (event) => {
  if (canvas.hasPointerCapture(event.pointerId)) {
    try {
      canvas.releasePointerCapture(event.pointerId)
    } catch {
      /* already released */
    }
  }
})
canvas.addEventListener('pointermove', (event) => {
  hover = worldPoint(event)
})
canvas.addEventListener('pointerleave', () => {
  hover = null
})
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  placing = null
  arming = null
  frame.classList.remove('cross')
})

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    event.preventDefault()
    if (modalOpen) {
      closeModal()
      return
    }
    if (screen === 'cutscene') {
      afterCue()
      return
    }
    if (arming || placing) {
      arming = null
      placing = null
      frame.classList.remove('cross')
      return
    }
    if (screen === 'play') togglePause()
    return
  }
  if (screen === 'cutscene' && (event.key === ' ' || event.key === 'Enter')) {
    event.preventDefault()
    advanceCue()
    return
  }
  if (modalOpen) return
  if (event.key === ' ' && screen === 'play') {
    event.preventDefault()
    togglePause()
  } else if (event.key === 'Enter' && screen === 'play' && match) {
    event.preventDefault()
    callWave(match, false)
  } else if (event.key.toLowerCase() === 'f' && screen === 'play') toggleSpeed()
  else if (event.key.toLowerCase() === 'm') toggleMute()
  else if (event.key.toLowerCase() === 'u' && match && selected != null) tryUpgrade(match, selected)
  else if (/^[1-7]$/.test(event.key) && screen === 'play') {
    const id = availableTowers()[Number(event.key) - 1]
    if (id) {
      placing = id
      selected = null
      arming = null
    }
  }
})

frame.addEventListener('click', (event) => {
  const target = event.target
  if (target instanceof HTMLElement && target.closest('button')) sfx.ui()
})

let last = performance.now()
let acc = 0
let botStamp = -1

function frameLoop(now: number) {
  const rawMs = now - last
  considerBacking(rawMs)
  const dt = Math.min(0.05, rawMs / 1000)
  last = now
  const time = now / 1000
  let simDt = 0
  if (screen === 'play' && match && !paused && !modalOpen && match.phase !== 'won' && match.phase !== 'lost') {
    if (botOn) {
      const stamp = Math.floor(match.time * 3)
      if (stamp !== botStamp) {
        botStamp = stamp
        botAct(match, { abilities: true })
      }
    }
    acc += dt * speed
    let steps = 0
    while (acc >= STEP && steps < 8) {
      step(match, STEP)
      acc -= STEP
      steps++
      simDt += STEP
    }
  } else {
    acc = 0
  }

  if (screen === 'title') renderTitle(ctx, time)
  else if (screen === 'levels') renderBackdrop(ctx, 'meadow', time)
  else if (screen === 'cutscene') {
    const cue = currentCue()
    if (cue) {
      const full = cue.text.length
      shown = Math.min(full, (now - cueFrom) / 16)
      paintCue()
      renderScene(ctx, cue.scene, time, cue)
    }
  } else if (screen === 'play' && match) {
    renderPlay(ctx, { match, hover, placing, selected, arming, paused, time, simDt })
  } else if (screen === 'result') {
    if (resultWin) renderBackdrop(ctx, 'dawn', time)
    else if (match) renderPlay(ctx, { match, hover: null, placing: null, selected: null, arming: null, paused: true, time, simDt: 0 })
  }

  if (match && screen === 'play') {
    for (const event of match.events) {
      if (event.t === 'wave') showBanner(event.boss ?? `Wave ${event.n}`, Boolean(event.boss))
      if (event.t === 'air' && params.get('shot') !== 'battle') show('aircard', true)
    }
    sfx.consume(match.events)
    match.events.length = 0
    updateHud()
    watchOutcome()
  }
  requestAnimationFrame(frameLoop)
}

const fullBtn = mustButton('full')
const titleFull = mustButton('title-full')
const NUDGE_KEY = 'whiskerhold-fs-nudge'

type FsElement = HTMLElement & { webkitRequestFullscreen?: () => void }
type FsDocument = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => void }

function fullscreenElement(): Element | null {
  const doc = document as FsDocument
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null
}

function canNativeFullscreen(): boolean {
  const el = document.documentElement as FsElement
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'
}

function openInstall() {
  show('install', true)
}

async function toggleFullscreen() {
  if (isStandalone()) return
  if (isIPhoneSafari() || !canNativeFullscreen()) {
    openInstall()
    return
  }
  const active = fullscreenElement()
  const doc = document as FsDocument
  try {
    if (active) {
      if (document.exitFullscreen) await document.exitFullscreen()
      else doc.webkitExitFullscreen?.()
      return
    }
    const root = document.documentElement as FsElement
    if (root.requestFullscreen) await root.requestFullscreen()
    else root.webkitRequestFullscreen?.()
    const orientation = window.screen.orientation as ScreenOrientation & { lock?: (mode: string) => Promise<void> }
    await orientation.lock?.('landscape')
  } catch {
    if (!fullscreenElement()) openInstall()
  }
}

function syncFullscreen() {
  const alone = isStandalone()
  document.documentElement.classList.toggle('standalone', alone)
  fullBtn.classList.toggle('hidden', alone)
  titleFull.classList.toggle('hidden', alone)
  fullBtn.textContent = fullscreenElement() ? 'Exit' : 'Full'
  if (alone) show('fs-nudge', false)
}

let nudgeSeen = false

function nudgeDismissed(): boolean {
  if (nudgeSeen) return true
  try {
    nudgeSeen = localStorage.getItem(NUDGE_KEY) === '1'
  } catch {
    nudgeSeen = false
  }
  return nudgeSeen
}

function dismissNudge() {
  nudgeSeen = true
  try {
    localStorage.setItem(NUDGE_KEY, '1')
  } catch {
    /* in-memory flag already set */
  }
}

function maybeNudge() {
  const blocked = screen !== 'title' || modalOpen || document.getElementById('cutscene')?.classList.contains('hidden') === false
  if (blocked || aloneNow() || !isIPhoneSafari()) {
    show('fs-nudge', false)
    return
  }
  if (nudgeDismissed()) return
  show('fs-nudge', true)
}

function aloneNow(): boolean {
  return isStandalone()
}

fullBtn.addEventListener('click', () => void toggleFullscreen())
titleFull.addEventListener('click', () => void toggleFullscreen())
mustButton('install-close').addEventListener('click', () => show('install', false))
mustButton('fs-nudge-open').addEventListener('click', () => {
  dismissNudge()
  show('fs-nudge', false)
  openInstall()
})
mustButton('fs-nudge-x').addEventListener('click', () => {
  dismissNudge()
  show('fs-nudge', false)
})
document.addEventListener('fullscreenchange', () => {
  syncFullscreen()
  layout()
})
window.matchMedia('(display-mode: standalone)').addEventListener('change', () => {
  syncFullscreen()
  layout()
})
document.addEventListener('gesturestart', (event) => {
  event.preventDefault()
})

buildCards()
void spritesReady.then(() => buildCards())
layout()
fitCanvas()
syncFullscreen()
maybeNudge()
window.addEventListener('resize', () => {
  layout()
  fitCanvas()
  syncFullscreen()
})
window.visualViewport?.addEventListener('resize', () => {
  layout()
  fitCanvas()
  syncFullscreen()
})
window.visualViewport?.addEventListener('scroll', layout)
window.addEventListener('orientationchange', () => {
  window.setTimeout(() => {
    layout()
    fitCanvas()
  }, 60)
})
mustButton('mute').textContent = sfx.muted ? '🔇' : '🔊'
paintTitleStars()
mustButton('mute').setAttribute('aria-pressed', sfx.muted ? 'true' : 'false')
const jump = params.get('level')
if (jump && getLevels().some((level) => level.id === jump)) beginLevel(jump)
else setScreen('title')
requestAnimationFrame(frameLoop)
