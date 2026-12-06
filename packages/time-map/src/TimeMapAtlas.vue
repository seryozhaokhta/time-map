<!--
  Atlas events on the map: a sign for each (a book, a birth, a battle…), named
  beside it when there is room and on hover or focus otherwise. Events further
  from the year shown are fainter. A click opens the item in the panel.
-->
<template>
    <TransitionGroup name="atlas-dot">
        <button v-for="dot in dots" :key="dot.key" type="button"
            :class="['atlas-dot', 'atlas-dot--' + dot.side, { 'atlas-dot--labeled': dot.labeled, 'atlas-dot--active': dot.active, 'atlas-dot--hidden': dot.hidden, 'atlas-dot--standing': dot.standing, 'atlas-dot--quiet': dot.quiet }]"
            :style="{ left: dot.left, top: dot.top, '--zoom': zoom, '--nearness': dot.nearness }"
            :aria-label="dot.aria" :tabindex="dot.hidden ? -1 : 0" @click.stop="emit('select', dot.key, $event)"
            @mousedown.stop @touchstart.stop>
            <span class="atlas-dot__body">
                <AtlasGlyph :type="dot.type" :size="dot.active ? 16 : 13" />
                <span :class="['atlas-dot__label', 'atlas-dot__label--' + dot.layer]">{{ dot.name }}</span>
            </span>
        </button>
    </TransitionGroup>
</template>

<script setup lang="ts">
import AtlasGlyph from './AtlasGlyph.vue'
import type { DrawnDot } from './atlasLayout'

defineProps<{
    dots: DrawnDot[]
    /** Map zoom; the dots are counter-scaled to keep their size. */
    zoom: number
}>()

const emit = defineEmits<{ select: [key: string, event: MouseEvent] }>()
</script>

<style scoped>
.atlas-dot {
    position: absolute;
    width: 18px;
    height: 18px;
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    transform: translate(-50%, -50%) scale(calc(1 / var(--zoom)));
    transform-origin: center;
    opacity: calc(0.5 + 0.5 * var(--nearness));
    transition: opacity var(--aw-duration) var(--aw-ease);
}

.atlas-dot:hover,
.atlas-dot:focus-visible,
.atlas-dot--active {
    z-index: 2;
    opacity: 1;
}

.atlas-dot:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.atlas-dot--standing .atlas-dot__body {
    transform: scale(0.72);
}

.atlas-dot--standing:hover .atlas-dot__body {
    transform: scale(1);
}

.atlas-dot--hidden {
    visibility: hidden;
}

.atlas-dot__body {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: transform var(--aw-duration) var(--aw-ease-spring);
}

.atlas-dot:hover .atlas-dot__body {
    transform: scale(1.25);
}

.atlas-dot--active .atlas-dot__body::before {
    content: '';
    position: absolute;
    inset: -3px;
    border-radius: 50%;
    box-shadow: 0 0 0 1.5px var(--aw-color-gold-bright), 0 0 14px rgba(228, 199, 146, 0.55);
}

.atlas-dot__label {
    position: absolute;
    top: 50%;
    color: var(--aw-color-text-muted);
    font-size: 11px;
    font-weight: 500;
    line-height: 1;
    letter-spacing: 0.01em;
    white-space: nowrap;
    text-shadow: 0 1px 2px #000, 0 0 6px #000, 0 0 10px #000;
    opacity: 0;
    pointer-events: none;
    transform: translateY(-50%);
    transition: opacity var(--aw-duration) var(--aw-ease);
}

.atlas-dot--right .atlas-dot__label {
    left: calc(100% - 1px);
}

.atlas-dot--left .atlas-dot__label {
    right: calc(100% - 1px);
}

/* The label is outside the scaled-up body on hover: keep it its size. */
.atlas-dot:hover .atlas-dot__label {
    transform: translateY(-50%) scale(0.8);
    transform-origin: left center;
}

.atlas-dot--left:hover .atlas-dot__label {
    transform-origin: right center;
}

.atlas-dot--labeled .atlas-dot__label,
.atlas-dot:hover .atlas-dot__label,
.atlas-dot:focus-visible .atlas-dot__label,
.atlas-dot--active:not(.atlas-dot--quiet) .atlas-dot__label {
    opacity: 1;
}

.atlas-dot__label--work {
    color: color-mix(in srgb, var(--aw-atlas-work) 70%, var(--aw-color-text));
}

.atlas-dot__label--person {
    color: color-mix(in srgb, var(--aw-atlas-person) 70%, var(--aw-color-text));
}

.atlas-dot__label--war,
.atlas-dot__label--battle {
    color: color-mix(in srgb, var(--aw-atlas-war) 65%, var(--aw-color-text));
}

.atlas-dot__label--monument {
    color: color-mix(in srgb, var(--aw-atlas-monument) 70%, var(--aw-color-text));
}

.atlas-dot__label--treaty {
    color: color-mix(in srgb, var(--aw-atlas-treaty) 70%, var(--aw-color-text));
}

.atlas-dot--active .atlas-dot__label {
    color: var(--aw-color-text);
    font-weight: 600;
}

/* In and out: a short pop, so a year's events arrive together. */
.atlas-dot-enter-from,
.atlas-dot-leave-to {
    opacity: 0;
}

.atlas-dot-enter-from .atlas-dot__body,
.atlas-dot-leave-to .atlas-dot__body {
    transform: scale(0.2);
}

.atlas-dot-leave-active {
    pointer-events: none;
}
</style>
