<!--
  The flat view of the time map: the world in one projection, panned and zoomed.
  The map keeps its proportions; in a frame taller than the map (a phone's), it
  covers the frame and its sides pan.
-->
<template>
    <div ref="viewportRef" class="time-map-flat" v-on="panZoomHandlers" @pointerdown="onPointerDown"
        @click="onMapClick">
        <div class="time-map-flat__content" :style="[panZoomStyle, contentStyle]">
            <TimeMapGeography :geography="data.geography" :features="features" :polities="polities"
                :highlight="highlighted" :occupations="occupations" :projection="projection" :land-url="landUrl"
                :year="currentYear" :zoom="scale" :label="l(data.title) || t('worldMap')" />
            <svg v-if="lifePath" class="time-map-flat__path" :viewBox="`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`"
                preserveAspectRatio="none" aria-hidden="true">
                <path :d="lifePath.arc" />
                <path v-if="lifePath.places" class="time-map-flat__places" :d="lifePath.places" />
            </svg>
            <TimeMapLabels :labels="layout.labels" @select="onLabelClick" />
            <TimeMapAtlas :dots="layout.dots" :zoom="scale" @select="onAtlasClick" />
            <TimeMapMarker v-for="marker in markerPositions" :key="marker.point.id" :point="marker.point"
                :name="marker.name" :x="marker.x" :y="marker.y" :visible="marker.onMap"
                :active="marker.point.id === story?.id" :zoom="scale" @select="selectPoint(marker.point)" />
        </div>
        <TimeMapControls ref="controlsRef" :can-reset="isZoomed" :hint="showWheelHint ? hintKind : null"
            @zoom-in="zoomIn" @zoom-out="zoomOut" @reset="resetView" />
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { refDebounced, useElementSize } from '@vueuse/core'
import { geoContains, geoPath } from 'd3-geo'
import gsap from 'gsap'
import { usePanZoom } from '@art-widgets/core'
import TimeMapAtlas from './TimeMapAtlas.vue'
import TimeMapControls from './TimeMapControls.vue'
import TimeMapGeography from './TimeMapGeography.vue'
import TimeMapLabels from './TimeMapLabels.vue'
import TimeMapMarker from './TimeMapMarker.vue'
import { createProjection, MAP_HEIGHT, MAP_WIDTH } from './geo'
import { isWanted, markerBoxes, placeLabels, type PlacedLabel } from './labels'
import { drawDot, layoutAtlas, pairPaths, type DrawnDot, type LifePair } from './atlasLayout'
import { useTimeMapCore } from './useTimeMap'
import type { LonLat } from './types'

const core = useTimeMapCore()
const {
    t, l, data, features, polities, occupations, highlighted, landUrl, currentYear, markers, labelCandidates,
    story, selectPoint, selectState, polityAt: stateAt, atlasEvents, atlasOpen, selectAtlas, focusRequest,
} = core

const projection = createProjection()

// Rounded so that the server (Node) and the browser, whose trigonometry can
// differ in the last digits, render the same styles and hydrate cleanly.
const round = (value: number) => Math.round(value * 1e4) / 1e4

/** Map position of a place, in percent of the map's width and height. */
function toPercent(at: LonLat): { x: number; y: number } | null {
    const projected = projection(at)
    return projected ? { x: round((projected[0] / MAP_WIDTH) * 100), y: round((projected[1] / MAP_HEIGHT) * 100) } : null
}

const viewportRef = ref<HTMLElement | null>(null)
const {
    scale,
    offset,
    style: panZoomStyle,
    handlers: panZoomHandlers,
    showWheelHint,
    hintKind,
    isZoomed,
    zoomIn,
    zoomOut,
    reset: resetView,
    centerOn,
} = usePanZoom(viewportRef, { minZoom: 1, maxZoom: 8, step: 0.5, content: () => (contentSize.value.width ? contentSize.value : null) })

const { width: mapWidth, height: mapHeight } = useElementSize(viewportRef)
const contentSize = computed(() => {
    const width = Math.max(mapWidth.value, mapHeight.value * (MAP_WIDTH / MAP_HEIGHT))
    return { width, height: width * (MAP_HEIGHT / MAP_WIDTH) }
})
const contentStyle = computed(() => (contentSize.value.width
    ? { width: contentSize.value.width + 'px', height: contentSize.value.height + 'px' }
    : {}))

// The opening view waits for the frame's size, which the map's depends on.
let viewShown = false
watch(mapWidth, (width) => {
    if (!width || viewShown) return
    viewShown = true
    const view = data.value.view
    const center = view && toPercent(view.center)
    if (view && center) centerOn(center.x / 100, center.y / 100, view.zoom)
    else resetView()
}, { immediate: true })

// ---------------------------------------------------------------- clicks on states

/** A click on a state opens it in the panel; a drag that pans the map doesn't. */
let pressedAt: { x: number; y: number } | null = null

function onPointerDown(event: PointerEvent) {
    pressedAt = { x: event.clientX, y: event.clientY }
}

/** A drag that pans the map ends with a click too; it opens nothing. */
const dragged = (event: MouseEvent) =>
    !!pressedAt && event.detail > 0 && Math.hypot(event.clientX - pressedAt.x, event.clientY - pressedAt.y) > 5

/** The place under a point of the viewport. */
function placeAt(clientX: number, clientY: number): LonLat | null {
    const rect = viewportRef.value?.getBoundingClientRect()
    if (!rect?.width) return null
    const x = ((clientX - rect.left - offset.value.x) / scale.value / contentSize.value.width) * MAP_WIDTH
    const y = ((clientY - rect.top - offset.value.y) / scale.value / contentSize.value.height) * MAP_HEIGHT
    return (projection.invert?.([x, y]) as LonLat | null) ?? null
}

function onMapClick(event: MouseEvent) {
    if ((event.target as Element).closest('button, a') || dragged(event)) return
    const at = placeAt(event.clientX, event.clientY)
    const polity = at && stateAt(at)
    if (polity) selectState(polity)
}

function onLabelClick(key: string, event: MouseEvent) {
    const polity = polities.value.find((item) => item.key === key)
    if (polity && !dragged(event)) selectState(polity)
}

function onAtlasClick(key: string, event: MouseEvent) {
    const found = atlasEvents.value.find((item) => item.key === key)
    if (found && !dragged(event)) selectAtlas(found.item)
}

// ---------------------------------------------------------------- flying to a place

/** Room the panel takes on the right of a wide map, px: a place flown to is centred left of it. */
const PANEL_ROOM = 324

const flight = { x: 0.5, y: 0.5, zoom: 1 }
watch(focusRequest, (request) => {
    const target = request && toPercent(request.at)
    const width = contentSize.value.width
    if (!target || !width) return
    // Where the view is now, as the fraction of the map at its centre.
    flight.x = (mapWidth.value / 2 - offset.value.x) / (width * scale.value)
    flight.y = (mapHeight.value / 2 - offset.value.y) / (contentSize.value.height * scale.value)
    flight.zoom = scale.value
    const zoom = Math.max(scale.value, request.zoom)
    const shift = mapWidth.value > 760 ? PANEL_ROOM / 2 / (width * zoom) : 0
    gsap.killTweensOf(flight)
    gsap.to(flight, {
        x: target.x / 100 + shift,
        y: target.y / 100,
        zoom,
        duration: 0.9,
        ease: 'power2.inOut',
        onUpdate: () => centerOn(flight.x, flight.y, flight.zoom),
    })
})
onBeforeUnmount(() => gsap.killTweensOf(flight))

/** From birth to death, for the open person: a great-circle arc, or the small arc of a pair set apart. */
const lifePath = computed(() => {
    const item = atlasOpen.value
    if (item?.kind !== 'person' || !item.at || !item.endAt) return null
    const pair: LifePair | null = layout.value.pair
    if (pair) {
        // Pixels of the zoomed map to the map's own units.
        const zoomedWidth = Math.max(1, contentSize.value.width * scale.value)
        const factor = MAP_WIDTH / zoomedWidth
        return pairPaths(pair, (point) => ({ x: point.x * factor, y: point.y * factor }))
    }
    const arc = geoPath(projection)({ type: 'LineString', coordinates: [item.at, item.endAt] })
    return arc ? { arc, places: '' } : null
})

// ---------------------------------------------------------------- points and names

const markerPositions = computed(() => markers.value.flatMap((marker) => {
    const position = toPercent(marker.at)
    return position ? [{ ...marker, ...position }] : []
}))

const controlsRef = ref<InstanceType<typeof TimeMapControls> | null>(null)
const { width: controlsWidth, height: controlsHeight } = useElementSize(() => controlsRef.value?.root ?? null)
// Names are placed for the part of the map in view, once a drag settles.
const settledOffset = refDebounced(offset, 120)
/** Names keep this far from the edges of the view, px. */
const EDGE = 4

const layout = computed<{ labels: PlacedLabel[]; dots: DrawnDot[]; pair: LifePair | null }>(() => {
    // Pixels of the zoomed map: positions are in percent of it, nudges in pixels.
    const zoomedWidth = Math.max(1, contentSize.value.width * scale.value)
    const zoomedHeight = zoomedWidth * (MAP_HEIGHT / MAP_WIDTH)
    const onScreen = (position: { x: number; y: number }) => ({ x: (position.x / 100) * zoomedWidth, y: (position.y / 100) * zoomedHeight })

    const candidates = labelCandidates.value.flatMap((label) => {
        const position = toPercent(label.at)
        return position ? [{ label, position }] : []
    })
    const taken = markerPositions.value.filter((marker) => marker.onMap).flatMap((marker) => {
        const { x, y } = onScreen(marker)
        return markerBoxes(x, y, l(marker.name))
    })
    // The part of the zoomed map in view; the buttons in its corner count as taken.
    const left = -settledOffset.value.x
    const top = -settledOffset.value.y
    taken.push({
        x: left + 12 + controlsWidth.value / 2,
        y: top + 12 + controlsHeight.value / 2,
        width: controlsWidth.value + 8,
        height: controlsHeight.value + 8,
    })
    const view = { left: left + EDGE, top: top + EDGE, right: left + mapWidth.value - EDGE, bottom: top + mapHeight.value - EDGE }

    // Atlas events go before the names of states: they are what the year is about.
    const atlas = layoutAtlas(atlasEvents.value, (event) => {
        const position = toPercent(event.at)
        return position && onScreen(position)
    }, {
        taken,
        view,
        max: Math.round(24 + 16 * scale.value),
        labels: Math.round(3 + 3 * scale.value),
        activeId: atlasOpen.value?.id ?? null,
        text: (event) => l(event.item.name),
    })
    taken.push(...atlas.boxes)
    const dots = atlas.dots.map((dot) => drawDot(dot,
        round((dot.x / zoomedWidth) * 100) + '%', round((dot.y / zoomedHeight) * 100) + '%', core))

    const shown = placeLabels(
        candidates.filter(({ label }) => isWanted(label, scale.value)).map(({ label, position }) => ({ label, ...onScreen(position) })),
        taken,
        view,
        (label, x, y) => {
            if (!label.geometry) return true
            const at = projection.invert?.([(x / zoomedWidth) * MAP_WIDTH, (y / zoomedHeight) * MAP_HEIGHT])
            return !!at && geoContains(label.geometry, at)
        },
    )

    const labels = candidates.map(({ label, position }) => {
        const nudge = shown.get(label.id) ?? { x: 0, y: 0 }
        return {
            id: label.id,
            kind: label.kind,
            text: label.text,
            visible: shown.has(label.id),
            style: {
                left: position.x + (nudge.x / zoomedWidth) * 100 + '%',
                top: position.y + (nudge.y / zoomedHeight) * 100 + '%',
                transform: 'translate(-50%, -50%) scale(' + 1 / scale.value + ')',
            },
        }
    })
    return { labels, dots, pair: atlas.pair }
})
</script>

<style scoped>
.time-map-flat {
    position: relative;
    overflow: hidden;
    aspect-ratio: 16 / 9;
    border-radius: var(--aw-radius-md);
    background-color: var(--aw-color-bg);
    box-shadow: 0 0 0 1px var(--aw-color-line);
    cursor: grab;
    /* One finger scrolls the page; the two-finger pinch is the map's (usePanZoom). */
    touch-action: pan-x pan-y;
}

.time-map-flat:active {
    cursor: grabbing;
}

.time-map-flat__content {
    position: absolute;
    inset: 0;
    transform-origin: top left;
}

.time-map-flat__path {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
}

.time-map-flat__path .time-map-flat__places {
    stroke-width: 3;
    stroke-dasharray: none;
    opacity: 0.9;
}

.time-map-flat__path path {
    fill: none;
    stroke: var(--aw-atlas-person);
    stroke-width: 1;
    stroke-dasharray: 0.1 4;
    stroke-linecap: round;
    vector-effect: non-scaling-stroke;
    opacity: 0.75;
    animation: time-map-flat-path 0.6s var(--aw-ease) both;
}

@keyframes time-map-flat-path {
    from {
        opacity: 0;
    }
}

/* A phone's frame is taller than the map's 16:9; the map's sides pan. */
@container (max-width: 520px) {
    .time-map-flat {
        aspect-ratio: 4 / 3;
    }
}
</style>
