<!-- The map's buttons (zoom, whole view, flat map or globe) and its gesture hint. -->
<template>
    <div ref="root" class="time-map-controls" @mousedown.stop @touchstart.stop @pointerdown.stop>
        <IconButton icon="plus" variant="glass" size="sm" :label="t('zoomIn')" @click="emit('zoomIn')" />
        <IconButton icon="minus" variant="glass" size="sm" :label="t('zoomOut')" @click="emit('zoomOut')" />
        <IconButton icon="fit" variant="glass" size="sm" :label="t('resetView')" :disabled="!canReset"
            @click="emit('reset')" />
        <IconButton :icon="mode === 'flat' ? 'globe' : 'map'" variant="glass" size="sm"
            :label="t(mode === 'flat' ? 'showGlobe' : 'showFlat')"
            @click="mode = mode === 'flat' ? 'globe' : 'flat'" />
    </div>
    <Transition name="time-map-hint">
        <p v-if="hint" class="time-map-controls__hint">{{ t(hint === 'touch' ? 'touchHint' : 'wheelHint') }}</p>
    </Transition>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { IconButton } from '@art-widgets/ui'
import { useTimeMapCore } from './useTimeMap'

defineProps<{
    canReset: boolean
    /** Which gesture hint to show, if any. */
    hint: 'wheel' | 'touch' | null
}>()

const emit = defineEmits<{ zoomIn: []; zoomOut: []; reset: [] }>()

const { t, mode } = useTimeMapCore()

/** The buttons' box: names on the map keep clear of it. */
const root = ref<HTMLElement | null>(null)
defineExpose({ root })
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
