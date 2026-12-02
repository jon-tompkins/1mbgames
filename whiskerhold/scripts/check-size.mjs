import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const root = path.resolve('dist')
const limit = 1_000_000

function walk(dir) {
  let raw = 0
  const files = []
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) {
      const nested = walk(full)
      raw += nested.raw
      files.push(...nested.files)
    } else {
      raw += stat.size
      files.push(full)
    }
  }
  return { raw, files }
}

if (!fs.existsSync(root)) {
  console.error('dist/ is missing. Run the Vite build first.')
  process.exit(1)
}

const { raw, files } = walk(root)
let gzip = 0
for (const file of files) gzip += zlib.gzipSync(fs.readFileSync(file)).length
const kb = (n) => `${(n / 1024).toFixed(1)} kB`
console.log(`dist raw ${raw} bytes (${kb(raw)}) across ${files.length} file(s)`)
console.log(`dist gzip ${gzip} bytes (${kb(gzip)})`)
if (raw > limit) {
  console.error(`dist is ${raw} bytes, over the 1,000,000 byte limit`)
  process.exit(1)
}
