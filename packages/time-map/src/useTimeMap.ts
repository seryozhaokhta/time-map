import { computed, inject, nextTick, provide, ref, shallowRef, watch, type InjectionKey } from 'vue'
import { refDebounced } from '@vueuse/core'
import { geoCentroid, geoContains, type GeoPermissibleObjects } from 'd3-geo'
import { provideI18n, type Locale, type Year } from '@art-widgets/core'
import { usePolities, type Polity, type PolityInfo } from './usePolities'
import { featureGeometry } from './geo'
import { useAtlas } from './useAtlas'
import { eventsOf, type AtlasItem, type NearEvent } from './atlas'
import type { LabelCandidate } from './labels'
import type { LonLat, TimeMapData, TimeMapPeriod, TimeMapPoint } from './types'

/**
 * What the panel shows: a civilization, its story open at the chapter of the
 * year (a click on its point or on one of its states), a state that is no
 * civilization's chapter, or an item of the atlas (a book, a person, a battle).
 */
export type Subject =
    | { kind: 'civilization'; point: TimeMapPoint }
    | { kind: 'state'; polity: Polity; info: PolityInfo | null }
    | { kind: 'atlas'; item: AtlasItem }

/** A place the view is asked to fly to; a new object each time, so the same place can be asked twice. */
export interface FocusRequest {
    at: LonLat
    zoom: number
}

/** How the map is drawn: flat, or as a globe. */
export type TimeMapMode = 'flat' | 'globe'

/** States this large (km²) are named even on the whole-world view. */
const BIG_STATE = 1_500_000

interface TimeMapProps {
    data: TimeMapData
    locale?: Locale
    year?: Year
}

/**
 * Everything the time map knows that doesn't depend on how it is drawn: the
 * year, the states and occupations of that year, the civilizations and their
 * chapters, and what the panel shows. The flat map and the globe are views of
 * it (injected with useTimeMapCore), the shell around them owns it.
 */
export function useTimeMap(props: TimeMapProps, onYear: (year: Year) => void) {
    const i18n = provideI18n(() => props.locale)
    const { t, l } = i18n

    const data = computed(() => props.data)
    const points = computed(() => [...props.data.points].sort((a, b) => a.founded - b.founded))
    const features = computed(() => props.data.features ?? [])
    const featureKinds = computed(() => new Set([
        ...features.value.map((feature) => feature.kind),
        ...(props.data.geography.polities ? (['state'] as const) : []),
    ]))
    const epochs = computed(() => [...props.data.geography.epochs].sort((a, b) => a.from - b.from))
    const yearStep = computed(() => props.data.yearStep ?? 50)

    // Default range: from the earliest founding to the latest date in the data,
    // rounded up to the slider's step.
    const minYear = computed(() =>
        props.data.range?.start ?? Math.min(...props.data.points.map((point) => point.founded)))
    const maxYear = computed(() => {
        if (props.data.range?.end !== undefined) return props.data.range.end
        const latest = Math.max(...props.data.points.flatMap((point) =>
            [point.founded, ...(point.periods ?? []).map((period) => period.end)]))
        return minYear.value + Math.ceil((latest - minYear.value) / yearStep.value) * yearStep.value
    })

    /** A year inside the slider's range; there is no year 0. */
    function clampYear(value: number): Year {
        const clamped = Math.round(Math.min(maxYear.value, Math.max(minYear.value, value)))
        return clamped === 0 ? 1 : clamped
    }

    const currentYear = ref(props.year === undefined ? minYear.value : clampYear(props.year))
    const displayYear = refDebounced(currentYear, 100)

    watch(() => props.year, (next) => {
        if (next !== undefined && clampYear(next) !== currentYear.value) currentYear.value = clampYear(next)
    })
    watch(currentYear, onYear)

    /** The latest epoch that has begun; before the first one, the first. */
    const epochIndex = computed(() =>
        epochs.value.reduce((found, epoch, index) => (epoch.from <= currentYear.value ? index : found), 0))
    const landUrl = computed(() => epochs.value[epochIndex.value]?.land)

    const seaLevelText = computed(() => {
        const level = epochs.value[epochIndex.value]?.seaLevel
        if (level === undefined) return ''
        return level >= 0 ? t('seaLevelToday') : t('seaLevel', { value: '−' + Math.abs(level) })
    })

    const { polities, occupations, polityInfo } = usePolities(() => props.data.geography.polities, currentYear)

    const mode = ref<TimeMapMode>('flat')

    // The atlas follows the year once the slider pauses for a moment: a drag doesn't rebuild it on every step.
    const atlas = useAtlas(() => props.data.atlas, displayYear, maxYear)

    // ------------------------------------------------------------ points

    function periodIndexAt(point: TimeMapPoint, at: Year): number {
        return point.periods?.findIndex((period) => at >= period.start && at <= period.end) ?? -1
    }

    /** A point shows from its founding until `until` or the end of its last period. */
    function isOnMap(point: TimeMapPoint): boolean {
        const ends = (point.periods ?? []).map((period) => period.end)
        const until = point.until ?? (ends.length ? Math.max(...ends) : Infinity)
        return point.founded <= currentYear.value && currentYear.value <= until
    }

    // A period may move a point and rename it (Rome's empire goes on in Constantinople).
    const markers = computed(() => points.value.map((point) => {
        const period = point.periods?.[periodIndexAt(point, currentYear.value)]
        return { point, name: period?.name ?? point.name, at: period?.at ?? point.at, onMap: isOnMap(point) }
    }))

    // ------------------------------------------------------------ names on the map

    /**
     * Names the views may place: states (one per name, on its largest record;
     * none that a civilization's point already names, like Byzantium) and the
     * hand-drawn areas and places.
     */
    const labelCandidates = computed<LabelCandidate[]>(() => {
        const named = new Set<string>(markers.value.filter((marker) => marker.onMap).map((marker) => l(marker.name)))
        const states = polities.value
            .filter((polity) => !polity.realm)
            .sort((a, b) => b.area - a.area)
            .flatMap((polity) => {
                const text = l(polity.name)
                if (named.has(text)) return []
                named.add(text)
                return [{
                    id: polity.key,
                    kind: 'state' as const,
                    text,
                    at: polity.label,
                    geometry: polity.geometry as GeoPermissibleObjects,
                    active: true,
                    big: polity.area >= BIG_STATE,
                }]
            })
        const areas = features.value.flatMap((feature) => {
            if (!feature.name || feature.hideLabel) return []
            const geometry = featureGeometry(feature)
            const at = feature.label ?? (geometry ? (geoCentroid(geometry) as LonLat) : null)
            if (!at) return []
            return [{
                id: feature.id,
                kind: feature.kind,
                text: l(feature.name),
                at,
                geometry: (feature.kind === 'river' ? null : geometry) as GeoPermissibleObjects | null,
                active: feature.from <= currentYear.value && currentYear.value <= feature.to,
                big: false,
            }]
        })
        return [...states, ...areas]
    })

    // ------------------------------------------------------------ panel

    // Opening something else while the panel is open closes it first and reopens
    // it with the new subject.
    const panelRef = ref<{ open: () => void; close: () => void } | null>(null)
    const subject = ref<Subject | null>(null)
    const periodIndex = ref(0)
    let pending: Subject | null = null

    function show(next: Subject) {
        subject.value = next
        if (next.kind === 'civilization') periodIndex.value = Math.max(0, periodIndexAt(next.point, currentYear.value))
        else if (next.kind === 'state' && !next.info) loadInfo(next.polity)
    }

    function open(next: Subject) {
        if (subject.value) {
            pending = next
            panelRef.value?.close()
        } else {
            show(next)
        }
    }

    function close() {
        panelRef.value?.close()
    }

    function onPanelClosed() {
        if (pending) {
            show(pending)
            pending = null
            nextTick(() => panelRef.value?.open())
        } else {
            subject.value = null
        }
    }

    async function loadInfo(polity: Polity) {
        const info = await polityInfo(polity)
        const current = subject.value
        if (current?.kind === 'state' && current.polity.entity === polity.entity) subject.value = { ...current, info }
    }

    /** A state's English name, the one chapters list. */
    const englishName = (polity: Polity) => (typeof polity.name === 'string' ? polity.name : polity.name.en) ?? ''

    /** The civilization on the map now that has this state among its chapters. */
    function civilizationOf(polity: Polity): TimeMapPoint | null {
        const name = englishName(polity)
        return points.value.find((point) =>
            isOnMap(point) && point.periods?.some((period) => period.states?.includes(name))) ?? null
    }

    function selectPoint(point: TimeMapPoint) {
        const current = subject.value
        if (current?.kind === 'civilization' && current.point.id === point.id) return
        open({ kind: 'civilization', point })
    }

    function selectState(polity: Polity) {
        const civilization = civilizationOf(polity)
        if (civilization) return selectPoint(civilization)
        const current = subject.value
        if (current?.kind === 'state' && current.polity.entity === polity.entity) return
        open({ kind: 'state', polity, info: null })
    }

    /** The topmost (so the smallest) filled state at a place. */
    function polityAt(at: LonLat): Polity | null {
        return [...polities.value].reverse().find((polity) => !polity.realm && geoContains(polity.geometry, at)) ?? null
    }

    // What is no longer on the map leaves the panel: a state that has gone, a
    // civilization past its last chapter.
    function onMapNow(item: Subject): boolean {
        if (item.kind === 'atlas') return true
        if (item.kind === 'civilization') return isOnMap(item.point)
        return polities.value.some((polity) => polity.entity === item.polity.entity)
    }

    watch([polities, currentYear], () => {
        // While the panel closes to open something else, only that something counts.
        if (pending) {
            if (!onMapNow(pending)) pending = null
            return
        }
        if (subject.value && !onMapNow(subject.value)) panelRef.value?.close()
    })

    // ------------------------------------------------------------ chapter

    const story = computed(() => (subject.value?.kind === 'civilization' ? subject.value.point : null))
    const chapter = computed(() => story.value?.periods?.[periodIndex.value] ?? null)

    /** States on the map now with one of these names; the largest first. */
    const shownNamed = (names: string[] | undefined) => (names?.length
        ? polities.value.filter((polity) => names.includes(englishName(polity)))
        : [])

    /** The one standing where the point does (the capital's), else the largest. */
    function atPoint(list: Polity[]): Polity | null {
        const at = chapter.value?.at ?? story.value?.at
        return (at && list.find((polity) => !polity.realm && geoContains(polity.geometry, at))) || list[0] || null
    }

    const chapterStates = computed(() => shownNamed(chapter.value?.states).filter((polity) => !polity.realm))
    const chapterState = computed(() => atPoint(chapterStates.value))

    /** State, culture, or whose land it was ("part of the Abbasid Caliphate"). */
    const chapterKind = computed(() => {
        const period = chapter.value
        if (!period) return ''
        if (chapterStates.value.length) return t('stateKind')
        const ruler = atPoint(shownNamed(period.under))
        if (ruler) return t('partOf', { name: l(ruler.name) })
        if (period.states?.length) return t('stateKind')
        return period.under?.length ? '' : t('cultureKind')
    })

    const chapterInfo = ref<PolityInfo | null>(null)
    watch(() => chapterState.value?.entity, async (entity) => {
        chapterInfo.value = null
        const polity = chapterState.value
        if (entity === undefined || !polity) return
        const info = await polityInfo(polity)
        if (chapterState.value?.entity === entity) chapterInfo.value = info
    }, { immediate: true })

    /** Wikipedia articles: the civilization's and its chapter's, or the state's. */
    const panelLinks = computed(() => {
        const current = subject.value
        if (!current || current.kind === 'atlas') return []
        if (current.kind === 'state') return current.info?.wiki ? [{ text: l(current.polity.name), wiki: current.info.wiki }] : []
        const links = current.point.wiki ? [{ text: l(current.point.name), wiki: current.point.wiki }] : []
        const wiki = chapterInfo.value?.wiki
        if (chapterState.value && wiki?.en && !links.some((link) => link.wiki.en === wiki.en)) {
            links.push({ text: l(chapterState.value.name), wiki })
        }
        return links
    })

    /** Who held the open state's (or chapter's) land while it stayed its own: occupiers, unrecognised authorities. */
    const occupiedNote = computed(() => {
        const current = subject.value
        const owners = new Set(current?.kind === 'state' ? [current.polity.entity] : chapterStates.value.map((polity) => polity.entity))
        const held = occupations.value.filter((polity) => polity.occupying !== undefined && owners.has(polity.occupying))
        const names = (controlled: boolean) => [...new Set(held.filter((polity) => !!polity.controlled === controlled).map((polity) => l(polity.name)))].join(', ')
        return [
            names(false) && t('occupiedBy', { names: names(false) }),
            names(true) && t('controlledBy', { names: names(true) }),
        ].filter(Boolean).join('. ')
    })

    /** Drawn brighter on the map: the open state, or the open chapter's states. */
    const highlighted = computed(() => {
        const current = subject.value
        if (current?.kind === 'state') return polities.value.filter((polity) => polity.entity === current.polity.entity).map((polity) => polity.key)
        return chapterStates.value.map((polity) => polity.key)
    })

    // Year and period follow each other: picking a period moves the slider to its
    // middle; moving the slider out of the shown period switches to the matching one.
    function onPeriodSelected(period: TimeMapPeriod) {
        const middle = Math.floor((period.start + period.end) / 2)
        currentYear.value = Math.min(Math.max(middle, minYear.value), maxYear.value)
    }

    watch(currentYear, (now) => {
        const point = story.value
        if (!point) return
        const shown = point.periods?.[periodIndex.value]
        if (shown && now >= shown.start && now <= shown.end) return
        const index = periodIndexAt(point, now)
        if (index !== -1) periodIndex.value = index
    })

    // ------------------------------------------------------------ atlas

    const focusRequest = shallowRef<FocusRequest | null>(null)

    /** Asks the view to fly to a place. */
    function focusOn(at: LonLat, zoom = 4) {
        focusRequest.value = { at, zoom }
    }

    function goToYear(next: Year) {
        currentYear.value = clampYear(next)
    }

    /**
     * Opens an atlas item in the panel; from a list (the year's digest, search)
     * it also moves the map there and, if asked, the slider to its year.
     */
    function selectAtlas(item: AtlasItem, options: { fly?: boolean; toYear?: boolean } = {}) {
        if (options.toYear) goToYear(item.year)
        const at = item.at ?? item.endAt
        if (options.fly && at) focusOn(at)
        const current = subject.value
        if (current?.kind === 'atlas' && current.item.id === item.id) return
        open({ kind: 'atlas', item })
    }

    /** The atlas item open in the panel. */
    const atlasOpen = computed(() => (subject.value?.kind === 'atlas' ? subject.value.item : null))

    /** Events the views draw: those near the year, and the open item's wherever its years are. */
    const atlasEvents = computed<NearEvent[]>(() => {
        const near = atlas.events.value
        const item = atlasOpen.value
        if (!item) return near
        const extra = eventsOf(item)
            .filter((event) => !near.some((other) => other.key === event.key))
            .map((event) => ({ ...event, distance: 0, nearness: 1, score: 0 }))
        return [...near, ...extra]
    })

    const core = {
        ...i18n,
        data, points, features, featureKinds, epochs, epochIndex, landUrl, seaLevelText,
        minYear, maxYear, yearStep, currentYear, displayYear,
        polities, occupations, mode,
        isOnMap, markers, labelCandidates,
        panelRef, subject, story, periodIndex, chapterKind, occupiedNote, panelLinks, highlighted,
        open, close, onPanelClosed, onPeriodSelected, selectPoint, selectState, polityAt,
        atlas, atlasOpen, atlasEvents, selectAtlas, focusRequest, focusOn, goToYear,
    }
    provide(CORE_KEY, core)
    return core
}

export type TimeMapCore = ReturnType<typeof useTimeMap>

const CORE_KEY: InjectionKey<TimeMapCore> = Symbol('time-map:core')

/** The map's state, in a view (the flat map, the globe) inside TimeMap. */
export function useTimeMapCore(): TimeMapCore {
    const core = inject(CORE_KEY)
    if (!core) throw new Error('time-map: a view must sit inside TimeMap')
    return core
}
