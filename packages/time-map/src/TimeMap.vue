<!--
  Historical world map with a year slider: coastlines change with sea level,
  areas and points appear and disappear with their dates. The shell around two
  views of one state (useTimeMap): the flat map and the globe.
-->
<template>
    <div class="time-map" :lang="locale" @keydown.esc="close">
        <header class="time-map__header">
            <div class="time-map__heading">
                <p v-if="data.title" class="time-map__eyebrow">{{ l(data.title) }}</p>
                <p v-if="seaLevelText" class="time-map__eyebrow time-map__sea-level">{{ seaLevelText }}</p>
            </div>
            <p ref="yearRef" class="time-map__year">{{ year(displayYear) }}</p>
        </header>

        <div class="time-map__stage">
            <TimeMapGlobe v-if="mode === 'globe'" />
            <TimeMapFlat v-else />

            <TimeMapAtlasCard v-if="subject?.kind === 'atlas'" :key="subject.item.id" ref="panelRef"
                class="time-map__panel" :item="subject.item" @closed="onPanelClosed" />
            <TimeMapPanel v-else-if="subject" ref="panelRef" v-model:period-index="periodIndex" class="time-map__panel" :point="story"
                :state="subject.kind === 'state' ? { name: subject.polity.name, info: subject.info } : null"
                :kind="chapterKind" :note="occupiedNote" :links="panelLinks" @select-period="onPeriodSelected"
                @closed="onPanelClosed" />
        </div>

        <YearSlider v-model="currentYear" class="time-map__slider" :min="minYear" :max="maxYear" :step="yearStep"
            :scale="data.timeScale" :ticks="data.ticks" :eras="data.eras" :ideas="data.ideas" />
        <TimeMapYearDigest class="time-map__digest" />
        <TimeMapLegend class="time-map__legend" :kinds="featureKinds" :show-coast="!!data.geography.modernCoast"
            :show-borders="!!data.geography.borders" :show-occupation="occupations.length > 0" :credits="l(data.credits)"
            :sources="data.sources" />
    </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import gsap from 'gsap'
import type { Locale, Year } from '@art-widgets/core'
import TimeMapAtlasCard from './TimeMapAtlasCard.vue'
import TimeMapFlat from './TimeMapFlat.vue'
import TimeMapGlobe from './TimeMapGlobe.vue'
import TimeMapLegend from './TimeMapLegend.vue'
import TimeMapPanel from './TimeMapPanel.vue'
import TimeMapYearDigest from './TimeMapYearDigest.vue'
import YearSlider from './YearSlider.vue'
import { useTimeMap, type TimeMapMode } from './useTimeMap'
import type { TimeMapData } from './types'

const props = defineProps<{
    data: TimeMapData
    locale?: Locale
    /** Year to open at (e.g. from the page's URL); the slider reports changes with update:year. */
    year?: Year
    /** Flat map or globe to open with; changes are reported with update:mode. */
    mode?: TimeMapMode
}>()

const emit = defineEmits<{ 'update:year': [year: Year]; 'update:mode': [mode: TimeMapMode] }>()

const {
    l, year, locale, data, featureKinds, seaLevelText, minYear, maxYear, yearStep, currentYear, displayYear,
    occupations, mode, panelRef, subject, story, periodIndex, chapterKind, occupiedNote, panelLinks,
    close, onPanelClosed, onPeriodSelected,
} = useTimeMap(props, (next) => emit('update:year', next))

if (props.mode) mode.value = props.mode
watch(() => props.mode, (next) => {
    if (next) mode.value = next
})
watch(mode, (next) => emit('update:mode', next))

const yearRef = ref<HTMLElement | null>(null)
watch(displayYear, () => {
    if (yearRef.value) gsap.fromTo(yearRef.value, { opacity: 0, y: -8 }, { opacity: 1, y: 0, duration: 0.3 })
})
</script>

<style scoped>
.time-map {
    container-type: inline-size;
    display: flex;
    flex-direction: column;
    width: 100%;
    color: var(--aw-color-text);
    font-family: var(--aw-font-sans);
}

.time-map__header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 14px;
}

.time-map__heading {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.time-map__eyebrow {
    margin: 0;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: var(--aw-label-size);
    font-weight: 400;
}

.time-map__sea-level {
    color: var(--aw-color-text-muted);
}

.time-map__year {
    margin: 0 0 0 auto;
    font-family: var(--aw-font-display);
    font-size: 40px;
    font-weight: 600;
    letter-spacing: var(--aw-tracking-heading);
    line-height: 1;
    font-variant-numeric: lining-nums tabular-nums;
}

.time-map__stage {
    position: relative;
}

.time-map__slider {
    margin-top: 16px;
}

.time-map__digest {
    margin-top: 14px;
}

.time-map__legend {
    margin-top: 14px;
}

/* Narrow: the panel moves under the slider instead of covering the map, ahead
   of the legend and the credits, so it opens next to where it was asked for. */
@container (max-width: 760px) {
    .time-map__stage {
        display: contents;
    }

    .time-map__slider,
    .time-map__digest {
        order: 1;
    }

    .time-map__panel {
        order: 2;
    }

    .time-map__legend {
        order: 3;
    }
}

@container (max-width: 560px) {
    .time-map__year {
        font-size: 30px;
    }
}
</style>
