import type { I18n } from '@art-widgets/core'
import type { Box } from './labels'
import { layerOf, type AtlasEventType, type AtlasKind, type NearEvent } from './atlas'

/** An atlas event as a view draws it. */
export interface AtlasDot {
  event: NearEvent
  /** Screen position, px (in the zoomed map for the flat view). */
  x: number
  y: number
  /** Its name is shown next to it (otherwise on hover and focus). */
  labeled: boolean
  side: 'right' | 'left'
  /** Its item is open in the panel. */
  active: boolean
  /** Named only on hover and focus, even when open: the birth of a pair, named beside its death. */
  quiet?: boolean
}

/** The open person's birth and death closer than this (px) are drawn as a pair this far apart. */
export const LIFE_PAIR = 28

type Point = { x: number; y: number }

/** Birth and death set apart as a pair: where their signs stand and where they really are. */
export interface LifePair {
  from: Point
  to: Point
  /** The real places: one when born and dead at the same place. */
  places: Point[]
}

/** Dots closer than this (px) are spread around their place. */
const CROWD = 7
const SPREAD = 10
const LABEL_HEIGHT = 14

/**
 * Places atlas events on screen: the best scored first, at most `max` of them
 * (and always the open item's); events at one place are spread in a small
 * spiral, so each can be clicked; the best of them are named where a name fits
 * beside its dot without covering another name or a point. Returns the dots
 * and the boxes they and their names take, for the names placed after them.
 */
export function layoutAtlas(
  events: NearEvent[],
  project: (event: NearEvent) => { x: number; y: number } | null,
  options: {
    taken: Box[]
    view: { left: number; top: number; right: number; bottom: number }
    max: number
    labels: number
    activeId: string | null
    text: (event: NearEvent) => string
  },
): { dots: AtlasDot[]; boxes: Box[]; pair: LifePair | null } {
  const chosen = events.filter((event, index) => index < options.max || event.item.id === options.activeId)
  const cellOf = (point: Point) => `${Math.round(point.x / CROWD)}:${Math.round(point.y / CROWD)}`
  const crowd = new Map<string, number>()
  // The open person born and dead nearly at one place: both signs stay, set
  // apart along the way from one to the other (or birth left, death right),
  // joined by a small arc; tiny points under it keep the real places.
  const born = chosen.find((event) => event.item.id === options.activeId && event.type === 'born')
  const died = chosen.find((event) => event.item.id === options.activeId && event.type === 'died')
  const fixed = new Map<NearEvent, Point>()
  let pair: LifePair | null = null
  if (born && died) {
    const a = project(born)
    const b = project(died)
    const length = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : Infinity
    if (a && b && length < LIFE_PAIR) {
      const ux = length > 1 ? (b.x - a.x) / length : 1
      const uy = length > 1 ? (b.y - a.y) / length : 0
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      const from = { x: mid.x - (ux * LIFE_PAIR) / 2, y: mid.y - (uy * LIFE_PAIR) / 2 }
      const to = { x: mid.x + (ux * LIFE_PAIR) / 2, y: mid.y + (uy * LIFE_PAIR) / 2 }
      fixed.set(born, from).set(died, to)
      pair = { from, to, places: length > 1 ? [a, b] : [a] }
      // Other events there spiral around the pair, not onto it.
      for (const point of [a, b]) crowd.set(cellOf(point), 2)
    }
  }

  const dots: AtlasDot[] = []
  for (const event of chosen) {
    const at = fixed.get(event)
    if (at) {
      const outward = event === died ? pair!.to.x >= pair!.from.x : pair!.from.x > pair!.to.x
      dots.push({ event, x: at.x, y: at.y, labeled: false, side: outward ? 'right' : 'left', active: true, quiet: event === born })
      continue
    }
    const point = project(event)
    if (!point) continue
    const cell = cellOf(point)
    const index = crowd.get(cell) ?? 0
    crowd.set(cell, index + 1)
    // The golden angle keeps a spiral of dots even.
    const angle = index * 2.39996
    const radius = index ? SPREAD * Math.sqrt(index) : 0
    dots.push({
      event,
      x: point.x + Math.cos(angle) * radius,
      y: point.y + Math.sin(angle) * radius,
      labeled: false,
      side: 'right',
      active: event.item.id === options.activeId,
    })
  }

  // Standing monuments are faint and unnamed: they don't push names aside.
  const boxes: Box[] = dots.filter((dot) => !dot.event.standing).map((dot) => ({ x: dot.x, y: dot.y, width: 13, height: 13 }))
  const taken = [...options.taken, ...boxes]
  const { view } = options
  const inView = (box: Box) => box.x - box.width / 2 >= view.left && box.x + box.width / 2 <= view.right
    && box.y - box.height / 2 >= view.top && box.y + box.height / 2 <= view.bottom
  const overlaps = (a: Box, b: Box) =>
    Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height

  let named = 0
  // The open item's name first, then by score (the order of `dots`).
  const order = [...dots].sort((a, b) => Number(b.active) - Number(a.active))
  for (const dot of order) {
    if (dot.event.standing && !dot.active) continue
    // A pair is named once, beside its death.
    if (pair && dot.event === born) continue
    if (named >= options.labels && !dot.active) break
    const width = options.text(dot.event).length * 6.6 + 6
    const sides = pair && dot.event === died && pair.to.x < pair.from.x ? ['left', 'right'] as const : ['right', 'left'] as const
    for (const side of sides) {
      const shift = width / 2 + 9
      const box = { x: dot.x + (side === 'right' ? shift : -shift), y: dot.y, width, height: LABEL_HEIGHT }
      if (!inView(box) || taken.some((other) => overlaps(box, other))) continue
      dot.labeled = true
      dot.side = side
      taken.push(box)
      boxes.push(box)
      named++
      break
    }
  }
  return { dots, boxes, pair }
}

/**
 * The small arc joining a pair, bowed upwards and stopping short of the signs,
 * and a dot at each real place, as SVG path data in the coordinates `map` gives.
 */
export function pairPaths(pair: LifePair, map: (point: Point) => Point = (point) => point): { arc: string; places: string } {
  const { from, to } = pair
  const length = Math.hypot(to.x - from.x, to.y - from.y)
  const ux = (to.x - from.x) / length
  const uy = (to.y - from.y) / length
  // The normal pointing up the screen.
  const [nx, ny] = -ux <= 0 ? [uy, -ux] : [-uy, ux]
  const control = { x: (from.x + to.x) / 2 + nx * length * 0.55, y: (from.y + to.y) / 2 + ny * length * 0.55 }
  const trim = (point: Point) => {
    const dx = control.x - point.x
    const dy = control.y - point.y
    const d = Math.hypot(dx, dy) || 1
    return { x: point.x + (dx / d) * 7, y: point.y + (dy / d) * 7 }
  }
  const f = (point: Point) => {
    const p = map(point)
    return `${Math.round(p.x * 100) / 100} ${Math.round(p.y * 100) / 100}`
  }
  return {
    arc: `M${f(trim(from))}Q${f(control)} ${f(trim(to))}`,
    places: pair.places.map((point) => `M${f(point)}h0`).join(''),
  }
}

/** An atlas dot as TimeMapAtlas renders it. */
export interface DrawnDot {
  key: string
  type: AtlasEventType
  layer: AtlasKind
  left: string
  top: string
  name: string
  aria: string
  labeled: boolean
  side: 'right' | 'left'
  active: boolean
  /** 0–1: how near its year is to the year shown. */
  nearness: number
  /** A monument long built: smaller and fainter. */
  standing: boolean
  quiet: boolean
  /** Behind the globe. */
  hidden?: boolean
}

const EVENT_KEYS = {
  work: 'eventWork', born: 'eventBorn', died: 'eventDied', floruit: 'eventFloruit',
  war: 'eventWar', battle: 'eventBattle', treaty: 'eventTreaty', monument: 'eventMonument',
} as const

/** What an event is, in words: "battle", "birth". */
export const eventWord = (type: AtlasEventType, i18n: Pick<I18n, 't'>) => i18n.t(EVENT_KEYS[type])

/** When an event is, in words: a year, a war's years. */
export function eventYears(event: NearEvent | { year: number; end?: number; approx: boolean }, i18n: Pick<I18n, 'year' | 'yearRange'>): string {
  return event.end !== undefined && event.end !== event.year
    ? i18n.yearRange(event.year, event.end, { approx: event.approx })
    : i18n.year(event.year, { approx: event.approx })
}

export function drawDot(dot: AtlasDot, left: string, top: string, i18n: Pick<I18n, 'l' | 't' | 'year' | 'yearRange'>, hidden = false): DrawnDot {
  const name = i18n.l(dot.event.item.name)
  return {
    key: dot.event.key,
    type: dot.event.type,
    layer: layerOf(dot.event.type),
    left,
    top,
    name,
    aria: `${name}: ${eventWord(dot.event.type, i18n)}, ${eventYears(dot.event, i18n)}`,
    labeled: dot.labeled,
    side: dot.side,
    active: dot.active,
    nearness: dot.event.nearness,
    standing: !!dot.event.standing && !dot.active,
    quiet: !!dot.quiet,
    hidden,
  }
}
