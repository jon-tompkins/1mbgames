import { getLevels } from '../src/game/content'
import { simulate, type BotOptions } from '../src/game/bot'
import { STEP, callPreview, callWave, createMatch, step } from '../src/game/engine'
import { distToPath } from '../src/game/geom'

function checkMaps() {
  let problems = 0
  for (const level of getLevels()) {
    const waves = level.waves.length
    console.log(
      `map  ${level.name.padEnd(16)} waves ${String(waves).padStart(2)}  path ${String(Math.round(level.path.total)).padStart(5)}  slots ${level.slots.length}`,
    )
    if (waves < 8 || waves > 15) {
      console.error(`  wave count out of range`)
      problems++
    }
    if (level.slots.length < 6) {
      console.error(`  too few slots`)
      problems++
    }
    for (const slot of level.slots) {
      const d = distToPath(level.path, slot).d
      if (d < 56) {
        console.error(`  slot ${slot.x},${slot.y} is ${d.toFixed(0)}px from the road`)
        problems++
      }
    }
    const seen = new Set<string>()
    for (const slot of level.slots) {
      const key = `${slot.x},${slot.y}`
      if (seen.has(key)) {
        console.error(`  duplicate slot ${key}`)
        problems++
      }
      seen.add(key)
    }
  }
  return problems
}

function checkFlow() {
  const match = createMatch('meadow')
  if (!callWave(match, false)) throw new Error('could not start wave 1')
  if (match.phase !== 'wave') throw new Error('phase did not become wave')
  if (callPreview(match).enabled) throw new Error('early call opened before the spawn finished')
  for (let i = 0; i < 60 * 30 && match.spawnCursor < match.schedule.length; i++) step(match, STEP)
  if (match.spawnCursor < match.schedule.length) throw new Error('wave 1 never finished spawning')
  const preview = callPreview(match)
  if (!preview.enabled) throw new Error('expected to be allowed to send the next wave')
  if (preview.bonus <= 0) throw new Error('expected an early-call bonus')
  const before = match.gold
  if (!callWave(match, false)) throw new Error('send next failed')
  if (match.gold < before) throw new Error('bonus did not pay')
  if (match.waveIndex !== 1) throw new Error('did not advance to wave 2')
  console.log('flow  wave state machine ok')
}

function runSet(title: string, options: BotOptions) {
  console.log(`\n${title}`)
  const results = []
  for (const level of getLevels()) {
    const result = simulate(level.id, options)
    const again = simulate(level.id, options)
    const stable = again.lives === result.lives && again.win === result.win && again.gold === result.gold
    const mark = result.win ? 'WIN ' : 'LOSE'
    console.log(
      `  ${mark} ${result.name.padEnd(16)} ${result.lives}/${result.maxLives} lives  ${result.stars}★  ${result.gold}g  ${result.seconds}s  leak ${result.leaked}  ${result.towers}${stable ? '' : '  UNSTABLE'}`,
    )
    if (!result.win) {
      const tail = result.history.slice(-4).map((h) => `w${h.wave + 1}:${h.lives}hp/${h.gold}g`).join('  ')
      console.log(`       phase ${result.phase}  ${tail}`)
    }
    results.push(result)
  }
  return results
}

const mapProblems = checkMaps()
checkFlow()
const steady = runSet('Steady defender, with abilities', { abilities: true })
const plain = runSet('Steady defender, towers only', { abilities: false })
const naive = runSet('Crumb cannons only', { naive: true })

let failed = mapProblems > 0
if (steady.some((r) => !r.win)) {
  console.error('\nSteady bot could not clear every hold.')
  failed = true
}
if (plain.some((r) => !r.win)) {
  console.error('\nTowers-only bot could not clear every hold.')
  failed = true
}
const meadow = naive.find((r) => r.id === 'meadow')
const siege = naive.find((r) => r.id === 'siege')
if (!meadow?.win) {
  console.error('\nOpening hold should fall to a simple cannon line.')
  failed = true
}
if (siege?.win) {
  console.error('\nThe last hold should not fall to cannons alone.')
  failed = true
}
const rich = steady.filter((r) => r.win && r.lives === r.maxLives && r.id !== 'meadow')
if (rich.length) {
  console.log(`\nNote: full-lives clears on ${rich.map((r) => r.name).join(', ')}.`)
}
if (!failed) console.log('\nAll playtest checks passed.')
if (failed) throw new Error('Playtest failed')
