import type { Year } from '@art-widgets/core'
import type { LonLat, WikiTitles } from './types'

/** What the atlas holds: books and texts, people, wars, battles, treaties, monuments. */
export type AtlasKind = 'work' | 'person' | 'war' | 'battle' | 'treaty' | 'monument'

/** What a person is in the atlas for. */
export type AtlasRole = 'writer' | 'thinker' | 'scientist' | 'artist' | 'composer' | 'explorer'

/** A name in both languages of the map. */
export interface Bilingual {
  en: string
  ru: string
}

/**
 * An item of the atlas, as tools/atlas/build.mjs writes it. A person's
 * `year`/`at`/`place` are the birth and `end`/`endAt`/`endPlace` the death; a
 * war's `end` is the year it ended. `floruit` marks someone known only by when
 * they worked.
 */
export interface AtlasItem {
  id: string
  kind: AtlasKind
  role?: AtlasRole
  name: Bilingual
  desc?: { en?: string | null; ru?: string | null } | null
  year: Year
  approx?: boolean
  at: LonLat | null
  place?: Bilingual | null
  end?: Year | null
  endApprox?: boolean
  endAt?: LonLat | null
  endPlace?: Bilingual | null
  floruit?: boolean
  /** Authors, by id. */
  people?: string[]
  wiki: WikiTitles
  /** 0–100, from how many Wikipedias have an article on it. */
  importance: number
}

export interface AtlasData {
  source?: string
  items: AtlasItem[]
}

/** Layers the reader switches on and off. */
export const ATLAS_LAYERS: AtlasKind[] = ['monument', 'work', 'person', 'war', 'battle', 'treaty']

/** What happens at a place in a year: a text written, a birth, a death, a war going on, a battle, a treaty, a building raised. */
export type AtlasEventType = 'work' | 'born' | 'died' | 'floruit' | 'war' | 'battle' | 'treaty' | 'monument'

export interface AtlasEvent {
  /** Unique among events: the item's id and the event type. */
  key: string
  type: AtlasEventType
  item: AtlasItem
  year: Year
  /** A war's last year; the year a monument was destroyed. */
  end?: Year
  approx: boolean
  at: LonLat
  place: Bilingual | null
}

/** An event near the year shown, with how near it is. */
export interface NearEvent extends AtlasEvent {
  /** Years from the year shown; 0 for a war going on. */
  distance: number
  /** 1 in the year itself, falling towards the edge of the window. */
  nearness: number
  /** Importance weighed by nearness: what wins room on a crowded map. */
  score: number
  /** A monument built long before the year shown and still standing: faint, unnamed. */
  standing?: boolean
}

/** The events of an item, each at its own year and place. */
export function eventsOf(item: AtlasItem): AtlasEvent[] {
  const event = (type: AtlasEventType, year: Year, at: LonLat | null | undefined, place: Bilingual | null | undefined, approx = false, end?: Year): AtlasEvent[] =>
    at ? [{ key: `${item.id}:${type}`, type, item, year, end, approx, at, place: place ?? null }] : []
  switch (item.kind) {
    case 'person':
      if (item.floruit) return event('floruit', item.year, item.at, item.place, !!item.approx)
      return [
        ...event('born', item.year, item.at, item.place, !!item.approx),
        ...(item.end != null ? event('died', item.end, item.endAt, item.endPlace, !!item.endApprox) : []),
      ]
    case 'war':
      return event('war', item.year, item.at, item.place, !!item.approx, item.end ?? item.year)
    case 'monument':
      return event('monument', item.year, item.at, item.place, !!item.approx, item.end ?? undefined)
    default:
      return event(item.kind, item.year, item.at, item.place, !!item.approx)
  }
}

/** The layer an event belongs to. */
export const layerOf = (type: AtlasEventType): AtlasKind =>
  (type === 'born' || type === 'died' || type === 'floruit' ? 'person' : type)

/**
 * Half the window of years the map shows around the year, following the
 * slider's steps: centuries in deep antiquity, a few years in modern times.
 */
export function windowAt(year: Year, max: Year): number {
  const before = max - year
  return before > 4000 ? 100 : before > 1000 ? 20 : before > 200 ? 10 : 3
}

/** Years between two years, with no year 0 between 1 BCE and 1 CE. */
export const yearsBetween = (a: Year, b: Year) => Math.abs(a - b) - (Math.sign(a) * Math.sign(b) < 0 ? 1 : 0)

/**
 * Events within `half` years of `year`, a war while it goes on, and every
 * monument standing then (faint once its building is past); the highest score first.
 */
export function eventsNear(events: AtlasEvent[], year: Year, half: number): NearEvent[] {
  const near: NearEvent[] = []
  for (const event of events) {
    // An approximate date may be off by the window's width either way.
    const reach = event.approx ? half * 2 : half
    let distance: number
    let standing = false
    if (event.type === 'monument') {
      distance = yearsBetween(year, event.year)
      standing = distance > reach && year > event.year && (event.end === undefined || year <= event.end)
    } else if (event.type === 'war' && event.end !== undefined && event.year <= year && year <= event.end) {
      distance = 0
    } else {
      distance = Math.min(yearsBetween(year, event.year), event.end !== undefined ? yearsBetween(year, event.end) : Infinity)
    }
    if (distance > reach && !standing) continue
    const nearness = standing ? 0.2 : 1 - distance / (reach + 1)
    const score = event.item.importance * (standing ? 0.4 : 0.55 + 0.45 * nearness)
    near.push({ ...event, distance, nearness, score, ...(standing ? { standing } : {}) })
  }
  return near.sort((a, b) => b.score - a.score)
}

/** Wikipedia article of an item in a language, with English as the fallback. */
export function articleOf(item: AtlasItem, locale: 'en' | 'ru'): { lang: 'en' | 'ru'; title: string } | null {
  const title = item.wiki[locale]
  if (title) return { lang: locale, title }
  return item.wiki.en ? { lang: 'en', title: item.wiki.en } : item.wiki.ru ? { lang: 'ru', title: item.wiki.ru } : null
}

export const wikipediaUrl = (lang: string, title: string) =>
  `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
