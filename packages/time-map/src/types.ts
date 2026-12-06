import type { Localized, Year } from '@art-widgets/core'

/** [longitude, latitude] in degrees. */
export type LonLat = [number, number]

export interface TimeMapPeriod {
  title: Localized
  start: Year
  end: Year
  approx?: boolean
  description?: Localized
  /** Where the point stands in this period, when it moves (a new capital). */
  at?: LonLat
  /** The point's name on the map in this period, when it changes. */
  name?: Localized
  /**
   * The states that are this chapter on the map (English names, as in the
   * states layer). Without them, and without `under`, the period is a culture.
   */
  states?: string[]
  /** Whose land it was in this period, when not its own (Roman Egypt). */
  under?: string[]
}

/** Wikipedia article titles, by language. */
export interface WikiTitles {
  en?: string
  ru?: string
}

/**
 * A civilization: a clickable place with its own story, told in periods that
 * follow one another. A period's `states` are its chapters on the map: a click
 * on one of them opens this story.
 */
export interface TimeMapPoint {
  id: string | number
  name: Localized
  description?: Localized
  at: LonLat
  /** The point appears on the map from this year on. */
  founded: Year
  /** The point leaves the map after this year. Default: the end of its last period. */
  until?: Year
  approx?: boolean
  periods?: TimeMapPeriod[]
  wiki?: WikiTitles
}

export type TimeMapFeatureKind =
  | 'state' // a polity with borders
  | 'culture' // an archaeological culture or civilisation without one state
  | 'ice' // an ice sheet
  | 'water' // a former sea or lake shore
  | 'river' // a former river course (line)
  | 'place' // a name only, e.g. a vanished land bridge

/** A hand-drawn area, line or name that exists between two years. */
export interface TimeMapFeature {
  id: string
  kind: TimeMapFeatureKind
  name?: Localized
  from: Year
  to: Year
  /** Polygon rings (areas) or a single line (rivers). Omit for "place". */
  shape?: LonLat[][]
  /** Where the name goes; defaults to the shape's centre. */
  label?: LonLat
  /** Draw the shape without a name (e.g. when a point already names it). */
  hideLabel?: boolean
}

/** Land outline in effect from `from` until the next epoch. */
export interface TimeMapEpoch {
  from: Year
  /** URL of a GeoJSON land outline. */
  land: string
  /** Global sea level relative to today, in metres. */
  seaLevel?: number
}

export interface TimeMapGeography {
  epochs: TimeMapEpoch[]
  /** URLs of GeoJSON layers drawn for every epoch. */
  rivers?: string
  lakes?: string
  /** Today's coastline, drawn faintly for comparison. */
  modernCoast?: string
  /** Today's borders between countries, shown from `from` on. */
  borders?: { from: Year; url: string }
  /** URL of a states layer index built by tools/geo/polities.mjs. */
  polities?: string
}

/** An era of the slider track; it runs until the next era starts. */
export interface TimeMapEra {
  name: Localized
  start: Year
}

/** An age of ideas, shown above the slider while the year is inside it. */
export interface TimeMapIdea {
  name: Localized
  start: Year
  end: Year
}

export interface TimeMapData {
  title?: Localized
  geography: TimeMapGeography
  features?: TimeMapFeature[]
  points: TimeMapPoint[]
  /** Slider range. Default: earliest founding year to the latest date in the data. */
  range?: { start?: Year; end?: Year }
  /** Slider step in years (linear scale). Default: 50. */
  yearStep?: number
  /**
   * "sqrt" gives recent centuries more room than deep prehistory: the slider
   * position follows the square root of the time left until the range end.
   */
  timeScale?: 'linear' | 'sqrt'
  /** Years labelled under the slider. */
  ticks?: Year[]
  /** Eras the slider track is cut into; the current one is named under it. */
  eras?: TimeMapEra[]
  /** Ages of ideas drawn as a thin line above the slider (the Axial Age, the Enlightenment). */
  ideas?: TimeMapIdea[]
  /** Opening view; the map starts showing the whole world. */
  view?: { center: LonLat; zoom: number }
  /** Data credits shown under the map. */
  credits?: Localized
  /** Linked sources: one short line under the map, with the credits behind "More". */
  sources?: TimeMapSource[]
  /** URL of the atlas of culture (books, people, wars, battles, treaties) built by tools/atlas/build.mjs. */
  atlas?: string
}

export interface TimeMapSource {
  name: string
  url: string
  /** Shown after the name in brackets, e.g. that the data was changed (as CC BY asks). */
  note?: Localized
}
