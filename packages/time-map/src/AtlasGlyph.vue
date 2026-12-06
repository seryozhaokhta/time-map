<!--
  The sign of an atlas event, the same on the map, in the year's digest and in
  the layers menu: a book for a text, a dot for a birth, a ring for a death,
  crossed strokes for a battle, a hatched ring for a war, a diamond for a treaty,
  a temple front for a monument.
-->
<template>
    <svg :class="['atlas-glyph', 'atlas-glyph--' + layer]" viewBox="0 0 16 16" :width="size" :height="size"
        aria-hidden="true">
        <template v-if="type === 'work'">
            <path d="M3.5 3.2h6.8a2 2 0 0 1 2 2v7.6H5.5a2 2 0 0 1-2-2z" class="atlas-glyph__fill" />
            <path d="M5.5 12.8a2 2 0 0 1 0-4h6.8" class="atlas-glyph__line" />
        </template>
        <circle v-else-if="type === 'born'" cx="8" cy="8" r="4.2" class="atlas-glyph__fill" />
        <template v-else-if="type === 'died'">
            <circle cx="8" cy="8" r="4.2" class="atlas-glyph__ring" />
            <path d="M8 5.6v4.8M6.2 7.2h3.6" class="atlas-glyph__line" />
        </template>
        <template v-else-if="type === 'floruit'">
            <circle cx="8" cy="8" r="5.6" class="atlas-glyph__ring atlas-glyph__ring--faint" />
            <circle cx="8" cy="8" r="2.8" class="atlas-glyph__fill" />
        </template>
        <template v-else-if="type === 'war'">
            <circle cx="8" cy="8" r="5.4" class="atlas-glyph__ring" />
            <path d="M4.9 9.9 9.9 4.9M6.1 11.1l5-5" class="atlas-glyph__line" />
        </template>
        <template v-else-if="type === 'monument'">
            <path d="M8 2.6 13.2 5.6H2.8z" class="atlas-glyph__fill" />
            <path d="M4.6 7.2v4.4M8 7.2v4.4M11.4 7.2v4.4" class="atlas-glyph__line" />
            <path d="M2.8 13h10.4" class="atlas-glyph__line atlas-glyph__line--base" />
        </template>
        <path v-else-if="type === 'battle'" d="M4 4l8 8M12 4l-8 8" class="atlas-glyph__line atlas-glyph__line--bold" />
        <path v-else d="M8 3.2 12.8 8 8 12.8 3.2 8z" class="atlas-glyph__fill" />
    </svg>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { layerOf, type AtlasEventType } from './atlas'

const props = withDefaults(defineProps<{ type: AtlasEventType; size?: number }>(), { size: 14 })

const layer = computed(() => layerOf(props.type))
</script>

<style scoped>
.atlas-glyph {
    flex: none;
    overflow: visible;
    color: var(--aw-color-text-muted);
}

.atlas-glyph--work {
    color: var(--aw-atlas-work);
}

.atlas-glyph--person {
    color: var(--aw-atlas-person);
}

.atlas-glyph--war,
.atlas-glyph--battle {
    color: var(--aw-atlas-war);
}

.atlas-glyph--treaty {
    color: var(--aw-atlas-treaty);
}

.atlas-glyph--monument {
    color: var(--aw-atlas-monument);
}

.atlas-glyph__fill {
    fill: currentColor;
    stroke: rgba(0, 0, 0, 0.55);
    stroke-width: 1;
}

.atlas-glyph__ring {
    fill: rgba(0, 0, 0, 0.45);
    stroke: currentColor;
    stroke-width: 1.6;
}

.atlas-glyph__ring--faint {
    fill: none;
    stroke-width: 1;
    opacity: 0.6;
}

.atlas-glyph__line {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
}

.atlas-glyph__line--base {
    stroke-width: 1.8;
}

.atlas-glyph__line--bold {
    stroke-width: 2.4;
    filter: drop-shadow(0 0 1px rgba(0, 0, 0, 0.9));
}
</style>
