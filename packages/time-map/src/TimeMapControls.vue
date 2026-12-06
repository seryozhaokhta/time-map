<!-- The map's buttons (zoom, whole view, flat map or globe, atlas layers) and its gesture hint. -->
<template>
    <div ref="root" class="time-map-controls" @mousedown.stop @touchstart.stop @pointerdown.stop>
        <IconButton icon="plus" variant="glass" size="sm" :label="t('zoomIn')" @click="emit('zoomIn')" />
        <IconButton icon="minus" variant="glass" size="sm" :label="t('zoomOut')" @click="emit('zoomOut')" />
        <IconButton icon="fit" variant="glass" size="sm" :label="t('resetView')" :disabled="!canReset"
            @click="emit('reset')" />
        <IconButton :icon="mode === 'flat' ? 'globe' : 'map'" variant="glass" size="sm"
            :label="t(mode === 'flat' ? 'showGlobe' : 'showFlat')"
            @click="mode = mode === 'flat' ? 'globe' : 'flat'" />
        <IconButton v-if="atlas.items.value.length" ref="layersButton" icon="layers" variant="glass" size="sm"
            :label="t('layers')" :aria-expanded="layersOpen" aria-haspopup="true"
            :class="{ 'time-map-controls__on': layersOpen }" @click="layersOpen = !layersOpen" />
    </div>
    <Transition name="time-map-hint">
        <div v-if="layersOpen" ref="layersMenu" class="time-map-controls__layers" role="group" :aria-label="t('layers')"
            @mousedown.stop @touchstart.stop @pointerdown.stop @click.stop @keydown.esc.stop="closeLayers">
            <p class="time-map-controls__layers-title">{{ t('layers') }}</p>
            <label v-for="layer in ATLAS_LAYERS" :key="layer" class="time-map-controls__layer">
                <input type="checkbox" :checked="atlas.layers.value.includes(layer)" @change="atlas.toggleLayer(layer)" />
                <AtlasGlyph :type="GLYPHS[layer]" :size="14" />
                <span class="time-map-controls__layer-name">{{ t(NAMES[layer]) }}</span>
                <span class="time-map-controls__layer-count">{{ counts[layer] || '' }}</span>
            </label>
        </div>
    </Transition>
    <Transition name="time-map-hint">
        <p v-if="hint" class="time-map-controls__hint">{{ t(hint === 'touch' ? 'touchHint' : 'wheelHint') }}</p>
    </Transition>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { IconButton } from '@art-widgets/ui'
import AtlasGlyph from './AtlasGlyph.vue'
import { ATLAS_LAYERS, layerOf, type AtlasEventType, type AtlasKind } from './atlas'
import { useTimeMapCore } from './useTimeMap'

defineProps<{
    canReset: boolean
    /** Which gesture hint to show, if any. */
    hint: 'wheel' | 'touch' | null
}>()

const emit = defineEmits<{ zoomIn: []; zoomOut: []; reset: [] }>()

const { t, mode, atlas } = useTimeMapCore()

/** The buttons' box: names on the map keep clear of it. */
const root = ref<HTMLElement | null>(null)
defineExpose({ root })

// ---------------------------------------------------------------- atlas layers

const GLYPHS: Record<AtlasKind, AtlasEventType> = { monument: 'monument', work: 'work', person: 'born', war: 'war', battle: 'battle', treaty: 'treaty' }
const NAMES = { monument: 'layerMonument', work: 'layerWork', person: 'layerPerson', war: 'layerWar', battle: 'layerBattle', treaty: 'layerTreaty' } as const

/** Events near the year on each layer, on or off: what a layer would add. */
const counts = computed(() => {
    const result: Partial<Record<AtlasKind, number>> = {}
    for (const event of atlas.near.value) {
        if (event.standing) continue
        const layer = layerOf(event.type)
        result[layer] = (result[layer] ?? 0) + 1
    }
    return result
})

const layersOpen = ref(false)
const layersMenu = ref<HTMLElement | null>(null)
const layersButton = ref<{ $el: HTMLElement } | null>(null)

function closeLayers() {
    layersOpen.value = false
    layersButton.value?.$el.focus()
}

// A press anywhere else closes the menu.
function onDocumentPointer(event: PointerEvent) {
    const target = event.target as Node
    if (layersMenu.value?.contains(target) || layersButton.value?.$el.contains(target)) return
    layersOpen.value = false
}
watch(layersOpen, (open) => {
    if (open) document.addEventListener('pointerdown', onDocumentPointer, true)
    else document.removeEventListener('pointerdown', onDocumentPointer, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onDocumentPointer, true))
</script>

<style scoped>
.time-map-controls {
    position: absolute;
    top: 12px;
    left: 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    cursor: default;
}

.time-map-controls__on {
    box-shadow: 0 0 0 1px var(--aw-color-gold);
}

.time-map-controls__layers {
    position: absolute;
    top: 12px;
    left: 54px;
    z-index: 3;
    min-width: 210px;
    padding: 10px 6px 6px;
    border-radius: var(--aw-radius-sm);
    background-color: rgba(10, 10, 10, 0.8);
    backdrop-filter: blur(var(--aw-blur));
    -webkit-backdrop-filter: blur(var(--aw-blur));
    box-shadow: 0 0 0 1px var(--aw-color-line), 0 18px 36px -12px rgba(0, 0, 0, 0.9);
    cursor: default;
}

.time-map-controls__layers-title {
    margin: 0 10px 6px;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: var(--aw-label-size);
}

.time-map-controls__layer {
    position: relative;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 7px 10px;
    border-radius: var(--aw-radius-xs);
    color: var(--aw-color-text);
    font-size: 13px;
    cursor: pointer;
    transition: background-color var(--aw-duration-fast) var(--aw-ease), opacity var(--aw-duration-fast) var(--aw-ease);
}

.time-map-controls__layer:hover {
    background-color: rgba(242, 238, 230, 0.07);
}

/* The sign is the checkbox: a switched-off layer fades. */
.time-map-controls__layer:has(input:not(:checked)) {
    opacity: 0.4;
}

.time-map-controls__layer:has(input:focus-visible) {
    box-shadow: var(--aw-focus-ring);
}

.time-map-controls__layer input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
}

.time-map-controls__layer-name {
    flex: 1;
}

.time-map-controls__layer-count {
    min-width: 2ch;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: 11px;
    text-align: right;
}

.time-map-controls__hint {
    position: absolute;
    left: 50%;
    bottom: 16px;
    margin: 0;
    padding: 8px 14px;
    transform: translateX(-50%);
    border-radius: var(--aw-radius-pill);
    background-color: var(--aw-color-scrim);
    backdrop-filter: blur(var(--aw-blur));
    -webkit-backdrop-filter: blur(var(--aw-blur));
    box-shadow: 0 0 0 1px var(--aw-color-line);
    color: var(--aw-color-text);
    font-size: var(--aw-text-sm);
    white-space: nowrap;
    pointer-events: none;
}

.time-map-hint-enter-active,
.time-map-hint-leave-active {
    transition: opacity var(--aw-duration) var(--aw-ease);
}

.time-map-hint-enter-from,
.time-map-hint-leave-to {
    opacity: 0;
}

@container (max-width: 560px) {
    .time-map-controls__hint {
        width: max-content;
        max-width: calc(100% - 32px);
        white-space: normal;
        text-align: center;
    }
}
</style>
