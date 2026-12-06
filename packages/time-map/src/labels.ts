import type { GeoPermissibleObjects } from 'd3-geo'
import type { LonLat, TimeMapFeatureKind } from './types'

/** A name a view may place on the map. */
export interface LabelCandidate {
  id: string
  kind: 'state' | TimeMapFeatureKind
  text: string
  /** Where it belongs, [lon, lat]. */
  at: LonLat
  /** The area it names; a nudged name must stay inside it. */
  geometry: GeoPermissibleObjects | null
  /** Its year is now (always true for states, which come per year). */
  active: boolean
  /** A state big enough to be named on the whole-world view. */
  big: boolean
}

/** A label as a view draws it. */
export interface PlacedLabel {
  id: string
  kind: LabelCandidate['kind']
  text: string
  visible: boolean
  style: Record<string, string>
}

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

// Names of areas show once the map is zoomed in enough to tell them apart;
// names of places (land bridges, lakes) show at any zoom.
export const AREA_LABEL_ZOOM = 1.6
const PRIORITY: Record<string, number> = { state: 0, culture: 1, water: 1, river: 1, ice: 1, place: 2 }

/** Whether a name is wanted at this zoom at all. */
export function isWanted(label: LabelCandidate, zoom: number): boolean {
  if (!label.active) return false
  if (label.kind === 'state') return zoom >= AREA_LABEL_ZOOM || label.big
  return label.kind === 'place' || zoom >= AREA_LABEL_ZOOM
}

const overlaps = (a: Box, b: Box) =>
  Math.abs(a.x - b.x) * 2 < a.width + b.width && Math.abs(a.y - b.y) * 2 < a.height + b.height

/**
 * Greedy placement, in screen pixels: states first, then areas, then places;
 * a name that would overlap one already placed (or the boxes in `taken`, such
 * as points and buttons) tries a few nearby spots, and a spot outside its own
 * area (`inside`) would name a neighbour, so it doesn't count. Sizes are
 * estimates for 11–12 px text. Returns each placed name's nudge from its centre.
 */
export function placeLabels(
  labels: { label: LabelCandidate; x: number; y: number }[],
  taken: Box[],
  view: { left: number; top: number; right: number; bottom: number },
  inside: (label: LabelCandidate, x: number, y: number) => boolean,
): Map<string, { x: number; y: number }> {
  const placed = [...taken]
  const shown = new Map<string, { x: number; y: number }>()
  const inView = (box: Box) => box.x - box.width / 2 >= view.left && box.x + box.width / 2 <= view.right
    && box.y - box.height / 2 >= view.top && box.y + box.height / 2 <= view.bottom
  const order = [...labels].sort((a, b) => (PRIORITY[a.label.kind] ?? 9) - (PRIORITY[b.label.kind] ?? 9))
  for (const { label, x, y } of order) {
    const width = label.text.length * 6.2 + 8
    const nudges = [[0, 0], [0, 16], [0, -16], [width / 2 + 8, 0], [-width / 2 - 8, 0]] as const
    for (const [dx, dy] of nudges) {
      const box = { x: x + dx, y: y + dy, width, height: 15 }
      if (!inView(box) || placed.some((other) => overlaps(box, other))) continue
      if ((dx || dy) && !inside(label, box.x, box.y)) continue
      placed.push(box)
      shown.set(label.id, { x: dx, y: dy })
      break
    }
  }
  return shown
}

/** The boxes a point takes: its dot and its name above. */
export function markerBoxes(x: number, y: number, name: string): Box[] {
  return [{ x, y, width: 22, height: 22 }, { x, y: y - 19, width: name.length * 6.8 + 8, height: 16 }]
}
