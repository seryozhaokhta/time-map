// Builds the atlas of culture: books, people, wars, battles and treaties on the
// map of time. The canon (tools/atlas/canon) says what is on it; Wikidata gives
// the facts: names in English and Russian, descriptions, people's births and
// deaths and their places, coordinates, and how widely each is known (the
// number of Wikipedias with an article on it), which sets its importance.
//
// Output: OUT_DIR/atlas/atlas.json. Downloads are cached in .cache/atlas.
//
// Run: npm run atlas:build

import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LITERATURE } from './canon/literature.mjs'
import { PEOPLE } from './canon/people.mjs'
import { BATTLES, TREATIES, WARS } from './canon/events.mjs'
import { MONUMENTS } from './canon/monuments.mjs'
import { PLACES, RUSSIAN } from './canon/russian.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CACHE = join(ROOT, '.cache', 'atlas')
const OUT = join(ROOT, 'apps', 'site', 'public', 'atlas')
/** Statements the atlas reads. */
const PROPERTIES = ['P569', 'P570', 'P19', 'P20', 'P625', 'P585', 'P580', 'P582', 'P276', 'P50', 'P131']
const CIRCA = 'Q5727902'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const exists = (path) => access(path).then(() => true, () => false)

async function politeFetch(url) {
  for (let attempt = 0; attempt < 6; attempt++) {
    await sleep(700)
    const response = await fetch(url, { headers: { 'User-Agent': 'time-map-atlas-build/0.1 (study map data build script)' } })
    if (response.ok) return response.json()
    if (response.status !== 429 && response.status < 500) throw new Error(`${url}: ${response.status}`)
    const wait = Number(response.headers.get('retry-after')) || 2 ** attempt * 5
    console.log(`${response.status}, waiting ${wait}s`)
    await sleep(wait * 1000)
  }
  throw new Error('too many retries: ' + url)
}

async function cached(name, compute) {
  const path = join(CACHE, name)
  const cache = (await exists(path)) ? JSON.parse(await readFile(path, 'utf8')) : {}
  const save = () => writeFile(path, JSON.stringify(cache))
  await compute(cache, save)
  return cache
}

/** English Wikipedia titles to Wikidata ids, through redirects. */
async function itemsOf(titles) {
  return cached('titles.json', async (cache, save) => {
    const missing = [...new Set(titles)].filter((title) => !(title in cache))
    for (let i = 0; i < missing.length; i += 50) {
      const batch = missing.slice(i, i + 50)
      const json = await politeFetch('https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageprops'
        + '&ppprop=wikibase_item&titles=' + batch.map(encodeURIComponent).join('%7C'))
      const target = new Map(batch.map((title) => [title, title]))
      for (const step of [...(json.query?.normalized ?? []), ...(json.query?.redirects ?? [])]) {
        for (const [title, current] of target) if (current === step.from) target.set(title, step.to)
      }
      const ids = new Map(Object.values(json.query?.pages ?? {}).map((page) => [page.title, page.pageprops?.wikibase_item ?? null]))
      for (const title of batch) cache[title] = ids.get(target.get(title)) ?? null
      await save()
      console.log(`titles ${Math.min(i + 50, missing.length)}/${missing.length}`)
    }
  })
}

/** Wikidata items, trimmed to what the atlas reads. */
async function entities(ids) {
  return cached('entities.json', async (cache, save) => {
    const missing = [...new Set(ids)].filter((id) => id && !(id in cache))
    for (let i = 0; i < missing.length; i += 50) {
      const batch = missing.slice(i, i + 50)
      const { entities: found } = await politeFetch('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json'
        + '&props=labels%7Cdescriptions%7Cclaims%7Csitelinks&languages=en%7Cru&ids=' + batch.join('%7C'))
      for (const [id, entity] of Object.entries(found ?? {})) {
        cache[id] = {
          labels: { en: entity.labels?.en?.value ?? null, ru: entity.labels?.ru?.value ?? null },
          descriptions: { en: entity.descriptions?.en?.value ?? null, ru: entity.descriptions?.ru?.value ?? null },
          sitelinks: Object.keys(entity.sitelinks ?? {}).filter((site) => site.endsWith('wiki') && site !== 'commonswiki').length,
          enwiki: entity.sitelinks?.enwiki?.title ?? null,
          ruwiki: entity.sitelinks?.ruwiki?.title ?? null,
          claims: Object.fromEntries(PROPERTIES.filter((p) => entity.claims?.[p]).map((p) => [p, entity.claims[p]
            .filter((claim) => claim.rank !== 'deprecated' && claim.mainsnak?.datavalue)
            .sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred'))
            .map((claim) => ({
              value: claim.mainsnak.datavalue.value,
              circa: (claim.qualifiers?.P1480 ?? []).some((q) => q.datavalue?.value?.id === CIRCA),
            }))])),
        }
      }
      await save()
      console.log(`items ${Math.min(i + 50, missing.length)}/${missing.length}`)
    }
  })
}

// ---------------------------------------------------------------- reading items

const first = (entity, property) => entity?.claims?.[property]?.[0]
/**
 * A Wikidata date as a year (negative: BCE, no year 0), and whether it is
 * approximate. Of several claims the most precise wins; a date known to the
 * century stands at its middle.
 */
function yearOf(entity, ...properties) {
  for (const property of properties) {
    const claims = (entity?.claims?.[property] ?? []).filter((claim) => claim.value?.time)
    if (!claims.length) continue
    const claim = claims.reduce((best, claim) => (claim.value.precision > best.value.precision ? claim : best))
    let year = Number(claim.value.time.match(/^([+-]\d+)/)[1])
    if (!year) continue
    if (claim.value.precision === 7) year += year > 0 ? -50 : 50
    return { year, approx: claim.circa || claim.value.precision < 9 }
  }
  return null
}
const coordsOf = (entity) => {
  const value = first(entity, 'P625')?.value
  return value ? [Math.round(value.longitude * 100) / 100, Math.round(value.latitude * 100) / 100] : null
}
/** An article title without its qualifier: «Medea (play)» → «Medea»; a year stays: «Treaty of Paris (1763)». */
const bare = (title) => title?.replace(/\s*\((?!\d+\))[^)]*\)$/, '') ?? null
const capital = (text) => text && text[0].toUpperCase() + text.slice(1)

const itemsAt = (entity, property) => (entity?.claims?.[property] ?? []).map((claim) => claim.value?.id).filter(Boolean)
const cyrillic = (text) => /[а-яё]/i.test(text ?? '')
/** «Александр Сергеевич Пушкин» → «Александр Пушкин»: the map has no room for patronymics. */
const short = (name) => name?.replace(/^(\S+) \S+(?:ович|евич|ьич|ич|овна|евна|ична|инична) (\S+)$/, '$1 $2') ?? null

async function main() {
  await mkdir(CACHE, { recursive: true })
  await mkdir(OUT, { recursive: true })

  const placed = (entry) => entry ? [entry, entry.born, entry.died, entry.fl].filter(Boolean) : []
  const placeTitles = [...LITERATURE, ...PEOPLE, ...WARS, ...BATTLES, ...TREATIES, ...MONUMENTS].flatMap(placed).map((entry) => entry.place).filter(Boolean)
  const entryTitles = [...LITERATURE, ...PEOPLE, ...WARS, ...BATTLES, ...TREATIES, ...MONUMENTS].map((entry) => entry.wiki ?? entry.link?.en).filter(Boolean)
  const ids = await itemsOf([...entryTitles, ...placeTitles])
  const items = await entities(Object.values(ids))
  // Every place Wikidata gives for births, deaths and battles: the first of them may have no coordinates.
  await entities(Object.values(items).flatMap((entity) => ['P19', 'P20', 'P276', 'P131'].flatMap((p) => itemsAt(entity, p))))
  const all = JSON.parse(await readFile(join(CACHE, 'entities.json'), 'utf8'))

  const problems = []
  /**
   * Names of an item: the canon's, then Russian by hand; then English from the
   * article's title (labels are sometimes vandalised: «Peace of Westph»), and
   * Russian from Wikidata's label or the Russian article's title.
   */
  const namesOf = (title, entity, given) => ({
    en: given?.en ?? bare(entity?.enwiki) ?? entity?.labels.en ?? bare(title) ?? null,
    ru: capital(given?.ru ?? RUSSIAN[title] ?? entity?.labels.ru ?? bare(entity?.ruwiki) ?? null),
  })
  const placeName = (id) => {
    const entity = all[id]
    if (!entity) return null
    const en = entity.labels.en ?? bare(entity.enwiki)
    return { en, ru: PLACES[en] ?? entity.labels.ru ?? bare(entity.ruwiki) }
  }
  /** A place of the canon: a Wikipedia title (or coordinates), and the name it bore then; `place: null` is unknown. */
  function where(entry) {
    if (entry.place === null) return { at: null, place: null }
    const id = entry.place ? ids[entry.place] : null
    if (entry.place && !id) problems.push(`place: no Wikipedia article "${entry.place}"`)
    const at = entry.at ?? coordsOf(all[id])
    if (!at) problems.push(`place: "${entry.place}" has no coordinates`)
    return { at, place: entry.placeName ?? (id ? placeName(id) : null) }
  }
  /** Of the places Wikidata gives, the first with coordinates, best one with a Russian name too. */
  function bestPlace(entity, property) {
    const candidates = itemsAt(entity, property).filter((id) => coordsOf(all[id]))
    const id = candidates.find((id) => cyrillic(placeName(id)?.ru)) ?? candidates[0]
    return id ? { at: coordsOf(all[id]), place: placeName(id) } : { at: null, place: null }
  }
  /** The administrative unit something lies in, preferring one with a Russian name. */
  function townOf(entity) {
    const found = itemsAt(entity, 'P131').map(placeName).filter((name) => name?.en)
    return found.find((name) => cyrillic(name.ru)) ?? found[0] ?? null
  }
  const importance = (entity) => Math.min(100, Math.round(30 + 25 * Math.log10(1 + (entity?.sitelinks ?? 0))))
  const wikiOf = (entity, link) => ({ en: entity?.enwiki ?? link?.en ?? null, ru: entity?.ruwiki ?? link?.ru ?? null })
  const describe = (entity, note) => note ?? (entity ? { en: entity.descriptions.en, ru: entity.descriptions.ru } : null)
  const entityOf = (title, kind) => {
    const id = title && ids[title]
    if (title && !all[id]) problems.push(`${kind}: no Wikidata item for "${title}"`)
    return { id, entity: id ? all[id] : null }
  }

  const people = PEOPLE.map((entry) => {
    const { id, entity } = entityOf(entry.wiki, 'person')
    const name = namesOf(entry.wiki, entity, entry.name)
    const base = {
      id: id ?? entry.wiki,
      kind: 'person',
      role: entry.role,
      name: { en: name.en, ru: short(name.ru) },
      desc: describe(entity),
    }
    const rest = { wiki: wikiOf(entity), importance: importance(entity) }
    // Known only by when they worked: one point, no birth or death.
    if (entry.fl) return { ...base, year: entry.fl.year, approx: !!entry.fl.approx, floruit: true, ...where(entry.fl), ...rest }
    const born = entry.born?.year !== undefined ? entry.born : yearOf(entity, 'P569')
    const died = entry.died?.year !== undefined ? entry.died : yearOf(entity, 'P570')
    const birthplace = entry.born && ('place' in entry.born || entry.born.at) ? where(entry.born) : bestPlace(entity, 'P19')
    const deathplace = entry.died && ('place' in entry.died || entry.died.at) ? where(entry.died) : bestPlace(entity, 'P20')
    return {
      ...base,
      year: born?.year ?? null,
      ...(born?.approx ? { approx: true } : {}),
      ...birthplace,
      ...(died ? { end: died.year, ...(died.approx ? { endApprox: true } : {}), endAt: deathplace.at, endPlace: deathplace.place } : {}),
      ...rest,
    }
  })
  const personByTitle = new Map(PEOPLE.map((entry, i) => [entry.wiki, people[i]]))

  const works = LITERATURE.map((entry) => {
    const { id, entity } = entityOf(entry.wiki, 'work')
    const author = entry.author && personByTitle.get(entry.author)
    if (entry.author && !author) problems.push(`work: "${entry.wiki ?? entry.id}" names "${entry.author}", who isn't in people.mjs`)
    const linked = !entity && entry.link?.en ? all[ids[entry.link.en]] : null
    return {
      id: id ?? entry.id,
      kind: 'work',
      name: namesOf(entry.wiki, entity, entry.name),
      desc: describe(entity, entry.note),
      year: entry.year,
      ...(entry.approx ? { approx: true } : {}),
      ...where(entry),
      ...(author ? { people: [author.id] } : {}),
      wiki: wikiOf(entity, entry.link),
      importance: importance(entity ?? linked),
    }
  })

  const events = [
    ...WARS.map((entry) => ({ entry, kind: 'war' })),
    ...BATTLES.map((entry) => ({ entry, kind: 'battle' })),
    ...TREATIES.map((entry) => ({ entry, kind: 'treaty' })),
    ...MONUMENTS.map((entry) => ({ entry, kind: 'monument' })),
  ].map(({ entry, kind }) => {
    const { id, entity } = entityOf(entry.wiki, kind)
    const date = entry.year !== undefined ? entry : yearOf(entity, 'P585', 'P580')
    const end = kind === 'monument' ? entry.end : entry.end ?? yearOf(entity, 'P582')?.year
    // A battle stands where Wikidata puts it; the canon may only rename the place.
    // So does a monument, named by the town or land it stands in.
    const own = kind === 'battle' || kind === 'monument' ? coordsOf(entity) : null
    const around = kind === 'monument' ? townOf(entity) : bestPlace(entity, 'P276').place
    const place = entry.place || entry.at
      ? { ...where(entry), ...(own && !entry.at ? { at: own } : {}) }
      : own ? { at: own, place: entry.placeName ?? around } : bestPlace(entity, 'P276')
    if (!place.at) problems.push(`${kind}: "${entry.wiki}" has no place`)
    return {
      id: id ?? entry.wiki,
      kind,
      name: namesOf(entry.wiki, entity, entry.name),
      desc: describe(entity),
      year: date?.year ?? null,
      ...(date?.approx ? { approx: true } : {}),
      ...((kind === 'war' || kind === 'monument') && end && end !== date?.year ? { end } : {}),
      ...place,
      wiki: wikiOf(entity),
      importance: importance(entity),
    }
  })

  const atlas = [...works, ...people, ...events]
  await writeFile(join(OUT, 'atlas.json'), JSON.stringify({
    source: 'Wikidata (CC0) and Wikipedia; the selection, places of writing and Russian names by Time Map',
    items: atlas,
  }))
  for (const problem of problems) console.warn(problem)
  console.log(`${works.length} works, ${people.length} people, ${events.length} events; ${problems.length} problem(s)`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
