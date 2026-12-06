<!--
  The globe view of the time map: the same states, names and points on an
  orthographic sphere. Dragging turns it (two fingers on touch screens, so one
  still scrolls the page), Ctrl/⌘ + wheel or a pinch zooms. While it turns,
  names and fine detail wait until it stops.
-->
<template>
    <div ref="viewportRef" :class="['time-map-globe', { 'time-map-globe--turning': turning }]"
        @pointerdown="onPointerDown" @pointermove="onPointerMove" @pointerup="onPointerUp" @pointercancel="onPointerUp"
        @wheel="onWheel" @click="onClick">
        <TimeMapGeography v-if="width" :geography="data.geography" :features="features" :polities="polities"
            :highlight="highlighted" :occupations="occupations" :projection="projection" :land-url="landUrl"
            :year="currentYear" :zoom="1" :width="width" :height="height" globe :moving="moving"
            :label="l(data.title) || t('worldMap')" />
        <div class="time-map-globe__layer">
            <svg v-if="lifePath" class="time-map-globe__path" aria-hidden="true">
                <path :d="lifePath.arc" />
                <path v-if="lifePath.places" class="time-map-globe__places" :d="lifePath.places" />
            </svg>
            <TimeMapLabels :labels="labels" @select="onLabelClick" />
            <TimeMapAtlas :dots="atlasLayout.dots" :zoom="1" @select="onAtlasClick" />
            <TimeMapMarker v-for="marker in markerPositions" :key="marker.point.id" :point="marker.point"
                :name="marker.name" :x="marker.x" :y="marker.y" :visible="marker.visible"
                :class="{ 'time-map-globe__behind': marker.onMap && !marker.visible }"
                :active="marker.point.id === story?.id" :zoom="1" @select="selectPoint(marker.point)" />
        </div>
        <TimeMapControls ref="controlsRef" :can-reset="moved" :hint="hint" @zoom-in="zoomBy(ZOOM_STEP)"
            @zoom-out="zoomBy(-ZOOM_STEP)" @reset="reset" />
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import { useElementSize } from '@vueuse/core'
import { geoContains, geoDistance, geoOrthographic, geoPath } from 'd3-geo'
import gsap from 'gsap'
import TimeMapAtlas from './TimeMapAtlas.vue'
import TimeMapControls from './TimeMapControls.vue'
import TimeMapGeography from './TimeMapGeography.vue'
import TimeMapLabels from './TimeMapLabels.vue'
import TimeMapMarker from './TimeMapMarker.vue'
import { isWanted, markerBoxes, placeLabels, type Box, type PlacedLabel } from './labels'
import { drawDot, layoutAtlas, pairPaths, type DrawnDot, type LifePair } from './atlasLayout'
import { useTimeMapCore } from './useTimeMap'
import type { LonLat } from './types'

const core = useTimeMapCore()
const {
    t, l, data, features, polities, occupations, highlighted, landUrl, currentYear, markers, labelCandidates,
    story, selectPoint, selectState, polityAt, atlasEvents, atlasOpen, selectAtlas, focusRequest,
} = core

const MIN_ZOOM = 1
const MAX_ZOOM = 6
const ZOOM_STEP = 0.5
/** The sphere's share of the frame's shorter side at zoom 1. */
const FILL = 0.92
/** Names keep this far from the edges of the view, px. */
const EDGE = 4

const viewportRef = ref<HTMLElement | null>(null)
const { width, height } = useElementSize(viewportRef)

// The point of the globe facing us ([lon, lat]) and the zoom; it opens on the
// flat map's opening place.
const home = data.value.view?.center ?? [20, 30]
const view = reactive({ lon: home[0], lat: home[1], zoom: 1 })
const moved = computed(() => view.lon !== home[0] || view.lat !== home[1] || view.zoom !== 1)

/** True while the globe moves and shortly after: names and detail wait. */
const moving = ref(false)

const radius = computed(() => (Math.min(width.value, height.value) / 2) * FILL * view.zoom)
// While the globe moves, outlines are resampled coarser (in pixels): it turns smoother.
const projection = computed(() => geoOrthographic()
    .rotate([-view.lon, -view.lat])
    .scale(radius.value)
    .translate([width.value / 2, height.value / 2])
    .precision(moving.value ? 3 : 0.5))

/** Whether a place faces us. */
const facing = (at: LonLat) => geoDistance(at, [view.lon, view.lat]) < Math.PI / 2 - 0.03

// ---------------------------------------------------------------- turning and zooming

let settle: ReturnType<typeof setTimeout> | undefined
function stir() {
    moving.value = true
    clearTimeout(settle)
    settle = setTimeout(() => {
        moving.value = false
    }, 180)
}

function zoomTo(zoom: number) {
    gsap.to(view, { zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)), duration: 0.35, ease: 'power2.out', onUpdate: stir })
}
const zoomBy = (delta: number) => zoomTo(view.zoom + delta)

function reset() {
    gsap.to(view, { lon: home[0], lat: home[1], zoom: 1, duration: 0.7, ease: 'power2.inOut', onUpdate: stir })
}

const pointers = new Map<number, { x: number; y: number }>()
const turning = ref(false)
let last: { x: number; y: number; distance: number } | null = null
let pressedAt: { x: number; y: number } | null = null
let travelled = 0

/** Centre of the pointers that turn the globe, and their spread (for a pinch). */
function grip() {
    const all = [...pointers.values()]
    const x = all.reduce((sum, p) => sum + p.x, 0) / all.length
    const y = all.reduce((sum, p) => sum + p.y, 0) / all.length
    const [a, b] = all
    return { x, y, distance: a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }
}

function onPointerDown(event: PointerEvent) {
    if ((event.target as Element).closest('button, a')) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    pressedAt = { x: event.clientX, y: event.clientY }
    travelled = 0
    // One finger on a touch screen scrolls the page; two turn and zoom the globe.
    if (event.pointerType === 'touch' && pointers.size < 2) return
    turning.value = true
    last = grip()
    viewportRef.value?.setPointerCapture(event.pointerId)
}

function onPointerMove(event: PointerEvent) {
    if (!pointers.has(event.pointerId)) return
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pressedAt) travelled = Math.max(travelled, Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y))
    if (!turning.value || !last) {
        if (event.pointerType === 'touch' && travelled > 12) flashHint('touch')
        return
    }
    const now = grip()
    // A drag moves the surface under the pointer: degrees per pixel at the sphere's radius.
    const degrees = 180 / Math.PI / radius.value
    view.lon -= (now.x - last.x) * degrees
    view.lat = Math.min(85, Math.max(-85, view.lat + (now.y - last.y) * degrees))
    if (last.distance && now.distance) view.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * (now.distance / last.distance)))
    last = now
    stir()
}

function onPointerUp(event: PointerEvent) {
    pointers.delete(event.pointerId)
    if (pointers.size === 0 || (event.pointerType === 'touch' && pointers.size < 2)) {
        turning.value = false
        last = null
    } else {
        last = grip()
    }
}

const hint = ref<'wheel' | 'touch' | null>(null)
let hintTimer: ReturnType<typeof setTimeout> | undefined
function flashHint(kind: 'wheel' | 'touch') {
    hint.value = kind
    clearTimeout(hintTimer)
    hintTimer = setTimeout(() => {
        hint.value = null
    }, 1600)
}

// The wheel zooms with Ctrl/⌘ held (a trackpad pinch sends Ctrl too), so plain scrolling still scrolls the page.
function onWheel(event: WheelEvent) {
    if (!event.ctrlKey && !event.metaKey) {
        flashHint('wheel')
        return
    }
    event.preventDefault()
    view.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, view.zoom * Math.exp(-event.deltaY * 0.002)))
    stir()
}

onBeforeUnmount(() => {
    clearTimeout(settle)
    clearTimeout(hintTimer)
    gsap.killTweensOf(view)
})

// ---------------------------------------------------------------- clicks on states

/** The place under a point of the viewport; null off the sphere. */
function placeAt(clientX: number, clientY: number): LonLat | null {
    const rect = viewportRef.value?.getBoundingClientRect()
    if (!rect) return null
    const x = clientX - rect.left
    const y = clientY - rect.top
    if (Math.hypot(x - width.value / 2, y - height.value / 2) > radius.value) return null
    return (projection.value.invert?.([x, y]) as LonLat | null) ?? null
}

function onClick(event: MouseEvent) {
    if ((event.target as Element).closest('button, a') || (event.detail > 0 && travelled > 5)) return
    const at = placeAt(event.clientX, event.clientY)
    const polity = at && polityAt(at)
    if (polity) selectState(polity)
}

function onLabelClick(key: string, event: MouseEvent) {
    const polity = polities.value.find((item) => item.key === key)
    if (polity && !(event.detail > 0 && travelled > 5)) selectState(polity)
}

function onAtlasClick(key: string, event: MouseEvent) {
    const found = atlasEvents.value.find((item) => item.key === key)
    if (found && !(event.detail > 0 && travelled > 5)) selectAtlas(found.item)
}

// The globe turns the shorter way round to a place asked for.
watch(focusRequest, (request) => {
    if (!request) return
    const [lon, lat] = request.at
    gsap.killTweensOf(view)
    gsap.to(view, {
        lon: view.lon + ((((lon - view.lon) % 360) + 540) % 360) - 180,
        lat: Math.min(85, Math.max(-85, lat)),
        zoom: Math.min(MAX_ZOOM, Math.max(view.zoom, request.zoom * 0.6)),
        duration: 1,
        ease: 'power2.inOut',
        onUpdate: stir,
    })
})

/** From birth to death, for the open person: a great-circle arc clipped to the side facing us, or the small arc of a pair set apart. */
const lifePath = computed(() => {
    const item = atlasOpen.value
    if (item?.kind !== 'person' || !item.at || !item.endAt) return null
    if (atlasLayout.value.pair) return pairPaths(atlasLayout.value.pair)
    const arc = geoPath(projection.value)({ type: 'LineString', coordinates: [item.at, item.endAt] })
    return arc ? { arc, places: '' } : null
})

// ---------------------------------------------------------------- points and names

/** Screen position of a place, px, when it faces us. */
function onScreen(at: LonLat): { x: number; y: number } | null {
    if (!facing(at)) return null
    const point = projection.value(at)
    return point ? { x: point[0], y: point[1] } : null
}

const markerPositions = computed(() => markers.value.map((marker) => {
    const point = onScreen(marker.at)
    // Where it projects even behind the globe, so a point going round the edge
    // fades there instead of flying across the sphere.
    const [x, y] = projection.value(marker.at) ?? [width.value / 2, height.value / 2]
    return {
        ...marker,
        visible: marker.onMap && !!point,
        // Percent of the frame, as the marker expects.
        x: width.value ? (x / width.value) * 100 : 50,
        y: height.value ? (y / height.value) * 100 : 50,
        px: point,
    }
}))

const controlsRef = ref<InstanceType<typeof TimeMapControls> | null>(null)
const { width: controlsWidth, height: controlsHeight } = useElementSize(() => controlsRef.value?.root ?? null)

/** Boxes of the points and the buttons: names keep clear of them. */
function takenBoxes(): Box[] {
    const taken = markerPositions.value.flatMap((marker) => (marker.visible && marker.px ? markerBoxes(marker.px.x, marker.px.y, l(marker.name)) : []))
    taken.push({ x: 12 + controlsWidth.value / 2, y: 12 + controlsHeight.value / 2, width: controlsWidth.value + 8, height: controlsHeight.value + 8 })
    return taken
}

// Atlas events move with the globe; their names wait until it rests. Events
// behind the globe stay where they project, hidden, so one coming round the
// edge appears there instead of flying in.
const atlasLayout = computed<{ dots: DrawnDot[]; boxes: Box[]; pair: LifePair | null }>(() => {
    const settled = !moving.value && !turning.value
    const max = Math.round(24 + 16 * view.zoom)
    const front = atlasEvents.value.filter((event) => facing(event.at))
    const result = layoutAtlas(front, (event) => onScreen(event.at), {
        taken: settled ? takenBoxes() : [],
        view: { left: EDGE, top: EDGE, right: width.value - EDGE, bottom: height.value - EDGE },
        max,
        labels: settled ? Math.round(3 + 4 * view.zoom) : 0,
        activeId: atlasOpen.value?.id ?? null,
        text: (event) => l(event.item.name),
    })
    const dots = result.dots.map((dot) => drawDot(dot, dot.x + 'px', dot.y + 'px', core))
    for (const event of atlasEvents.value.filter((item) => !facing(item.at)).slice(0, max)) {
        const [x, y] = projection.value(event.at) ?? [width.value / 2, height.value / 2]
        dots.push(drawDot({ event, x, y, labeled: false, side: 'right', active: false }, x + 'px', y + 'px', core, true))
    }
    return { dots, boxes: result.boxes, pair: result.pair }
})

// Names are placed when the globe rests; while it turns they fade out.
const placed = shallowRef<PlacedLabel[]>([])
const labels = computed<PlacedLabel[]>(() => {
    if (moving.value || turning.value) return placed.value.map((label) => ({ ...label, visible: false }))
    const zoom = view.zoom * 1.6
    const candidates = labelCandidates.value.flatMap((label) => {
        const point = onScreen(label.at)
        return point ? [{ label, ...point }] : []
    })
    const taken = [...takenBoxes(), ...atlasLayout.value.boxes]
    const shown = placeLabels(
        candidates.filter(({ label }) => isWanted(label, zoom)),
        taken,
        { left: EDGE, top: EDGE, right: width.value - EDGE, bottom: height.value - EDGE },
        (label, x, y) => {
            if (!label.geometry) return true
            const at = projection.value.invert?.([x, y])
            return !!at && geoContains(label.geometry, at)
        },
    )
    const result = candidates.map(({ label, x, y }) => {
        const nudge = shown.get(label.id) ?? { x: 0, y: 0 }
        return {
            id: label.id,
            kind: label.kind,
            text: label.text,
            visible: shown.has(label.id),
            style: { left: x + nudge.x + 'px', top: y + nudge.y + 'px', transform: 'translate(-50%, -50%)' },
        }
    })
    placed.value = result
    return result
})
</script>

<style scoped>
.time-map-globe {
    position: relative;
    overflow: hidden;
    aspect-ratio: 16 / 9;
    border-radius: var(--aw-radius-md);
    background:
        radial-gradient(circle at 50% 50%, rgba(201, 164, 106, 0.07), transparent 62%),
        var(--aw-color-bg);
    box-shadow: 0 0 0 1px var(--aw-color-line);
    cursor: grab;
    /* One finger scrolls the page; two turn and zoom the globe. */
    touch-action: pan-x pan-y;
    user-select: none;
}

.time-map-globe--turning {
    cursor: grabbing;
}

.time-map-globe :deep(.geo) {
    position: absolute;
    inset: 0;
}

.time-map-globe__layer {
    position: absolute;
    inset: 0;
}

.time-map-globe__path {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
}

.time-map-globe__path .time-map-globe__places {
    stroke-width: 3;
    stroke-dasharray: none;
    opacity: 0.9;
}

.time-map-globe__path path {
    fill: none;
    stroke: var(--aw-atlas-person);
    stroke-width: 1;
    stroke-dasharray: 0.1 4;
    stroke-linecap: round;
    opacity: 0.75;
    animation: time-map-globe-path 0.6s var(--aw-ease) both;
}

@keyframes time-map-globe-path {
    from {
        opacity: 0;
    }
}

/* A point behind the globe is gone at once, not fading through the sphere. */
.time-map-globe__behind {
    visibility: hidden;
}

@container (max-width: 520px) {
    .time-map-globe {
        aspect-ratio: 4 / 3;
    }
}
</style>
