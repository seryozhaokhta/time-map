<!-- Names on the map, placed by a view. A state's name opens it, by click or from the keyboard. -->
<template>
    <template v-for="label in labels" :key="label.id">
        <!-- It may stand a little off its state's centre to make room for others. -->
        <button v-if="label.kind === 'state'" type="button"
            :class="['time-map-label', 'time-map-label--state', { 'time-map-label--visible': label.visible }]"
            :style="label.style" :tabindex="label.visible ? 0 : -1" :aria-hidden="label.visible ? undefined : 'true'"
            @click.stop="emit('select', label.id, $event)">{{ label.text }}</button>
        <span v-else :class="['time-map-label', 'time-map-label--' + label.kind, { 'time-map-label--visible': label.visible }]"
            :style="label.style" aria-hidden="true">{{ label.text }}</span>
    </template>
</template>

<script setup lang="ts">
import type { PlacedLabel } from './labels'

defineProps<{ labels: PlacedLabel[] }>()

const emit = defineEmits<{ select: [id: string, event: MouseEvent] }>()
</script>

<style scoped>
.time-map-label {
    position: absolute;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--aw-color-text-muted);
    font-family: inherit;
    font-size: 11px;
    line-height: 1;
    white-space: nowrap;
    text-shadow: 0 1px 2px #000, 0 0 6px #000;
    opacity: 0;
    pointer-events: none;
    transform-origin: center;
    transition: opacity 0.4s var(--aw-ease);
}

.time-map-label--visible {
    opacity: 1;
}

.time-map-label--state {
    color: var(--aw-color-gold-bright);
    font-weight: 600;
    letter-spacing: 0.01em;
}

.time-map-label--state.time-map-label--visible {
    pointer-events: auto;
    cursor: pointer;
}

.time-map-label--state:focus-visible {
    border-radius: 2px;
    box-shadow: var(--aw-focus-ring);
    outline: none;
}

.time-map-label--culture,
.time-map-label--ice,
.time-map-label--water,
.time-map-label--river {
    font-style: italic;
}

.time-map-label--place {
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: 10px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
}
</style>
