<!--
  The map drawing: sea, land of the current epoch, lakes, rivers, ice and
  hand-drawn areas, in whatever projection the view gives (flat or a globe).
-->
<template>
    <svg class="geo" :viewBox="'0 0 ' + (width ?? MAP_WIDTH) + ' ' + (height ?? MAP_HEIGHT)" :style="{ '--zoom': zoom }"
        role="img" :aria-label="label">
        <defs>
            <clipPath :id="clipId">
                <path :d="landPath" />
            </clipPath>
            <!-- Hatching keeps its spacing on screen at any zoom. -->
            <pattern :id="hatchId" patternUnits="userSpaceOnUse" :width="5 / zoom" :height="5 / zoom"
                patternTransform="rotate(45)">
                <line class="geo__hatch-line" x1="0" y1="0" x2="0" :y2="5 / zoom" />
            </pattern>
        </defs>

        <path class="geo__sea" :d="spherePath" />
        <path class="geo__grid" :d="gridPath" />

        <Transition name="geo-fade">
            <path v-if="landPath" :key="landUrl" class="geo__land" :d="landPath" />
        </Transition>
        <path v-if="!moving && lakesPath" class="geo__sea" :d="lakesPath" />

        <!-- Areas are clipped to the land of the epoch, so they can be drawn loosely along coasts. -->
        <g :clip-path="'url(#' + clipId + ')'">
            <path v-for="shape in shapes.water" :key="shape.id" :class="classes(shape, 'geo__sea')" :d="shape.d" />
        </g>
        <template v-if="!moving">
            <path v-if="riversPath.major" class="geo__river" :d="riversPath.major" />
            <path v-if="riversPath.minor" class="geo__river geo__river--minor" :d="riversPath.minor" />
        </template>
        <path v-for="shape in shapes.river" :key="shape.id" :class="classes(shape, 'geo__river geo__river--old')"
            :d="shape.d" />
        <path v-for="shape in shapes.ice" :key="shape.id" :class="classes(shape, 'geo__ice')" :d="shape.d" />
        <g :clip-path="'url(#' + clipId + ')'">
            <path v-for="shape in shapes.culture" :key="shape.id" :class="classes(shape, 'geo__culture')"
                :d="shape.d" />
            <path v-for="shape in shapes.state" :key="shape.id" :class="classes(shape, 'geo__state')"
                :d="shape.d" />
            <path v-for="shape in polityShapes" :key="shape.key" :class="shape.realm ? 'geo__realm' : 'geo__state'"
                :d="shape.d" />
            <!-- On top of the rest, so neighbours don't hide its edge. Keyed by
                 place in the list: a new span of years redraws the path in place
                 instead of fading it in again. -->
            <path v-for="(shape, i) in highlightShapes" :key="i" class="geo__highlight" :d="shape.d" />
            <path v-for="shape in occupationShapes" :key="shape.key" class="geo__occupation" :d="shape.d"
                :fill="'url(#' + hatchId + ')'" />
        </g>

        <template v-if="!moving">
            <path v-if="bordersPath" :class="['geo__borders', 'geo__feature', { 'geo__feature--visible': showBorders }]"
                :d="bordersPath" />
            <path v-if="coastPath" class="geo__coast" :d="coastPath" />
        </template>
        <path v-if="globe" class="geo__edge" :d="spherePath" />
    </svg>
</template>

<script setup lang="ts">
import { computed, useId } from 'vue'
import type { GeoProjection } from 'd3-geo'
import type { FeatureCollection } from 'geojson'
import { createPath, featureGeometry, graticule, MAP_HEIGHT, MAP_WIDTH, type GeoJson } from './geo'
import { useGeoJson } from './useGeoJson'
import type { Polity } from './usePolities'
import type { TimeMapFeature, TimeMapFeatureKind, TimeMapGeography } from './types'

const props = defineProps<{
    geography: TimeMapGeography
    features: TimeMapFeature[]
    projection: GeoProjection
    /** URL of the land outline to show. */
    landUrl?: string
    year: number
    zoom: number
    label: string
    polities?: Polity[]
    /** Keys of states drawn brighter: what the panel is about. */
    highlight?: string[]
    /** Land held in war while it stayed another state's: drawn hatched. */
    occupations?: Polity[]
    /** Size of the drawing's coordinate space; default the flat map's. */
    width?: number
    height?: number
    /** Drawn as a globe: the sphere gets an edge. */
    globe?: boolean
    /** The view is moving: fine detail (rivers, lakes, coasts) waits until it stops. */
    moving?: boolean
}>()

const clipId = 'time-map-land-' + useId()
const hatchId = 'time-map-hatch-' + useId()

const path = computed(() => createPath(props.projection))
const draw = (layer: GeoJson | null | undefined) => (layer ? path.value(layer) ?? '' : '')

const spherePath = computed(() => draw({ type: 'Sphere' } as unknown as GeoJson))
const gridPath = computed(() => draw(graticule))

// Every epoch's land is loaded up front (once per file) so moving the slider is instant.
const lands = new Map([...new Set(props.geography.epochs.map((epoch) => epoch.land))]
    .map((url) => [url, useGeoJson(() => url)]))
const landPath = computed(() => draw(props.landUrl ? lands.get(props.landUrl)?.value : null))

const lakes = useGeoJson(() => props.geography.lakes)
const rivers = useGeoJson(() => props.geography.rivers)
const coast = useGeoJson(() => props.geography.modernCoast)
const borders = useGeoJson(() => props.geography.borders?.url)
const bordersPath = computed(() => draw(borders.value))
const showBorders = computed(() => props.year >= (props.geography.borders?.from ?? Infinity))
const lakesPath = computed(() => draw(lakes.value))
const coastPath = computed(() => draw(coast.value))

/** Big rivers (Natural Earth rank 0–2) are drawn heavier than the rest. */
const riversPath = computed(() => {
    const collection = rivers.value as FeatureCollection | null
    if (!collection?.features) return { major: '', minor: '' }
    const pick = (major: boolean) => draw({
        type: 'FeatureCollection',
        features: collection.features.filter((feature) => (Number(feature.properties?.rank ?? 9) <= 2) === major),
    })
    return { major: pick(true), minor: pick(false) }
})

// A state keeps its outline for a span of years; its path is drawn once per projection.
const polityCache = new Map<string, string>()
let cachedFor: unknown = null
const polityShapes = computed(() => (props.polities ?? []).map((polity) => {
    if (cachedFor !== path.value) {
        polityCache.clear()
        cachedFor = path.value
    }
    let d = polityCache.get(polity.key)
    if (d === undefined) {
        if (polityCache.size > 4000) polityCache.clear()
        d = draw(polity.geometry)
        polityCache.set(polity.key, d)
    }
    return { key: polity.key, d, realm: polity.realm }
}))
const occupationShapes = computed(() => (props.occupations ?? []).map((polity) => ({ key: polity.key, d: draw(polity.geometry) })))
const highlightShapes = computed(() => {
    const keys = new Set(props.highlight)
    return keys.size ? polityShapes.value.filter((shape) => keys.has(shape.key)) : []
})

interface Shape {
    id: string
    d: string
    from: number
    to: number
}

const shapes = computed(() => {
    const groups: Record<Exclude<TimeMapFeatureKind, 'place'>, Shape[]> = {
        water: [], river: [], ice: [], culture: [], state: [],
    }
    for (const feature of props.features) {
        if (feature.kind === 'place') continue
        const geometry = featureGeometry(feature)
        if (!geometry) continue
        groups[feature.kind].push({ id: feature.id, d: draw(geometry), from: feature.from, to: feature.to })
    }
    return groups
})

function classes(shape: Shape, base: string) {
    const visible = shape.from <= props.year && props.year <= shape.to
    return [base, 'geo__feature', { 'geo__feature--visible': visible }]
}
</script>

<style scoped>
.geo {
    display: block;
    width: 100%;
    height: 100%;
    pointer-events: none;
}

.geo__sea {
    fill: var(--aw-map-sea);
}

.geo__grid {
    fill: none;
    stroke: var(--aw-map-grid);
    stroke-width: calc(0.6px / var(--zoom));
}

.geo__land {
    fill: var(--aw-map-land);
}

.geo__river {
    fill: none;
    stroke: var(--aw-map-river);
    stroke-width: calc(0.9px / var(--zoom));
    stroke-linecap: round;
    stroke-linejoin: round;
}

.geo__river--minor {
    stroke-width: calc(0.5px / var(--zoom));
    opacity: 0.7;
}

.geo__river--old {
    stroke-width: calc(1px / var(--zoom));
    stroke-dasharray: calc(3px / var(--zoom)) calc(2px / var(--zoom));
}

.geo__ice {
    fill: var(--aw-map-ice);
    stroke: var(--aw-map-ice-edge);
    stroke-width: calc(0.6px / var(--zoom));
}

.geo__culture {
    fill: var(--aw-map-culture);
    stroke: var(--aw-map-culture-edge);
    stroke-width: calc(0.7px / var(--zoom));
    stroke-dasharray: calc(2.5px / var(--zoom)) calc(2px / var(--zoom));
}

.geo__state {
    fill: var(--aw-map-state);
    stroke: var(--aw-map-state-edge);
    stroke-width: calc(0.9px / var(--zoom));
}

.geo__highlight {
    fill: var(--aw-color-gold-soft);
    stroke: var(--aw-color-gold-bright);
    stroke-width: calc(1.4px / var(--zoom));
    stroke-linejoin: round;
    animation: geo-highlight 0.4s var(--aw-ease);
}

@keyframes geo-highlight {
    from {
        opacity: 0;
    }
}

.geo__occupation {
    stroke: var(--aw-map-occupation);
    stroke-width: calc(0.8px / var(--zoom));
    stroke-dasharray: calc(3px / var(--zoom)) calc(2px / var(--zoom));
}

.geo__hatch-line {
    stroke: var(--aw-map-occupation);
    stroke-width: calc(1px / var(--zoom));
}

.geo__edge {
    fill: none;
    stroke: var(--aw-map-state-edge);
    stroke-width: 1px;
    opacity: 0.5;
}

.geo__borders {
    fill: none;
    stroke: var(--aw-map-border);
    stroke-width: calc(0.6px / var(--zoom));
    stroke-linejoin: round;
}

.geo__realm {
    fill: none;
    stroke: var(--aw-map-state-edge);
    stroke-width: calc(0.8px / var(--zoom));
    stroke-dasharray: calc(4px / var(--zoom)) calc(3px / var(--zoom));
    opacity: 0.7;
}

.geo__coast {
    fill: none;
    stroke: var(--aw-map-coast);
    stroke-width: calc(0.5px / var(--zoom));
    stroke-dasharray: calc(1.5px / var(--zoom)) calc(1.5px / var(--zoom));
}

.geo__feature {
    opacity: 0;
    transition: opacity 0.5s var(--aw-ease);
}

.geo__feature--visible {
    opacity: 1;
}

.geo-fade-enter-active,
.geo-fade-leave-active {
    transition: opacity 0.7s var(--aw-ease);
}

.geo-fade-enter-from,
.geo-fade-leave-to {
    opacity: 0;
}
</style>
