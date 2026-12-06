// Checks the atlas the map reads (apps/site/public/atlas/atlas.json): every item
// has names in both languages, a year, a place on the map, and links that lead
// somewhere. Exits with 1 when something is wrong.
//
// Run: npm run atlas:check

import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const KINDS = ['work', 'person', 'war', 'battle', 'treaty', 'monument']
const ROLES = ['writer', 'thinker', 'scientist', 'artist', 'composer', 'explorer']
const NOW = new Date().getFullYear()

const { items } = JSON.parse(await readFile(join(ROOT, 'apps', 'site', 'public', 'atlas', 'atlas.json'), 'utf8'))
const problems = []
const fail = (item, message) => problems.push(`${item.kind} ${item.id} (${item.name?.en ?? '?'}): ${message}`)
const ids = new Set()

const isPoint = (at) => Array.isArray(at) && at.length === 2
  && Math.abs(at[0]) <= 180 && Math.abs(at[1]) <= 90 && at.every(Number.isFinite)
const isYear = (year) => Number.isInteger(year) && year !== 0 && year >= -10000 && year <= NOW
const named = (name) => name && typeof name.en === 'string' && name.en.trim()
  && typeof name.ru === 'string' && /[а-яё0-9]/i.test(name.ru)

for (const item of items) {
  if (ids.has(item.id)) fail(item, 'id used twice')
  ids.add(item.id)
  if (!KINDS.includes(item.kind)) fail(item, `unknown kind "${item.kind}"`)
  if (!named(item.name)) fail(item, `name needs English and Russian: ${JSON.stringify(item.name)}`)
  else if (!/[а-яё]/i.test(item.name.ru) && !/^[«"]?\d+[»"]?$/.test(item.name.ru)) fail(item, `Russian name "${item.name.ru}" isn't in Russian`)
  if (!isYear(item.year)) fail(item, `bad year ${item.year}`)
  if (!isPoint(item.at)) fail(item, `no place on the map: ${JSON.stringify(item.at)}`)
  if (item.place && !named(item.place)) fail(item, `place needs English and Russian: ${JSON.stringify(item.place)}`)
  if (!item.wiki?.en && !item.wiki?.ru) fail(item, 'no article to open')
  if (!(item.importance >= 0 && item.importance <= 100)) fail(item, `importance ${item.importance}`)
  if (item.end !== undefined && item.end !== null) {
    if (!isYear(item.end)) fail(item, `bad end ${item.end}`)
    else if (item.end < item.year) fail(item, `ends (${item.end}) before it begins (${item.year})`)
  }
  if (item.kind === 'person') {
    if (!ROLES.includes(item.role)) fail(item, `unknown role "${item.role}"`)
    if (item.end !== undefined) {
      if (item.endAt && !isPoint(item.endAt)) fail(item, `bad place of death ${JSON.stringify(item.endAt)}`)
      if (item.endPlace && !named(item.endPlace)) fail(item, `place of death needs English and Russian: ${JSON.stringify(item.endPlace)}`)
      if (item.end - item.year > 110) fail(item, `lived ${item.end - item.year} years`)
    } else if (!item.floruit && NOW - item.year > 105) fail(item, 'no death given, and too old to be alive')
  }
  if (item.kind === 'work' && item.people) {
    for (const person of item.people) if (!items.some((other) => other.id === person && other.kind === 'person')) fail(item, `author ${person} isn't in the atlas`)
  }
}

const count = (kind) => items.filter((item) => item.kind === kind).length
console.log(`${items.length} items: ${KINDS.map((kind) => `${count(kind)} ${kind}`).join(', ')}`)
if (problems.length) {
  for (const problem of problems) console.error(problem)
  console.error(`${problems.length} problem(s)`)
  process.exit(1)
}
console.log('ok')
