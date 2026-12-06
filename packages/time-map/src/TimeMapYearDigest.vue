<!--
  "The whole year": everything the atlas holds around the year shown, under
  the slider. Folded, one line counts it by kind; unfolded, it lists texts,
  births, deaths, wars going on, battles and treaties, and the people alive
  then. A name opens its card and flies the map to it.
-->
<template>
    <section v-if="atlas.items.value.length" :class="['year-digest', { 'year-digest--open': isOpen }]">
        <button type="button" class="year-digest__bar" :aria-expanded="isOpen" @click="isOpen = !isOpen">
            <span class="year-digest__title">{{ t('wholeYear') }}</span>
            <span class="year-digest__range">{{ t('yearsAround', { from: year(range.from), to: year(range.to) }) }}</span>
            <span class="year-digest__counts" aria-hidden="true">
                <span v-for="group in groups" :key="group.type" class="year-digest__count">
                    <AtlasGlyph :type="group.type" :size="12" />{{ group.events.length }}
                </span>
            </span>
            <Icon name="chevron-down" class="year-digest__chevron" />
        </button>

        <div class="year-digest__fold">
            <div class="year-digest__inner">
                <p v-if="!groups.length && !alive.length" class="year-digest__empty">{{ t('nothingNear') }}</p>
                <div class="year-digest__grid">
                    <section v-for="group in groups" :key="group.type" class="year-digest__group">
                        <h3 class="year-digest__heading">
                            <AtlasGlyph :type="group.type" :size="12" />{{ group.title }}
                        </h3>
                        <ul class="year-digest__list">
                            <li v-for="event in group.events" :key="event.key">
                                <button type="button"
                                    :class="['year-digest__item', { 'year-digest__item--open': event.item.id === atlasOpen?.id }]"
                                    @click="selectAtlas(event.item, { fly: true })">
                                    <span class="year-digest__name">{{ l(event.item.name) }}</span>
                                    <span class="year-digest__meta">{{ metaOf(event) }}</span>
                                </button>
                            </li>
                        </ul>
                    </section>
                </div>
                <section v-if="alive.length" class="year-digest__alive">
                    <h3 class="year-digest__heading">{{ t('alive') }}</h3>
                    <ul class="year-digest__chips">
                        <li v-for="person in alive" :key="person.id">
                            <button type="button"
                                :class="['year-digest__chip', { 'year-digest__item--open': person.id === atlasOpen?.id }]"
                                :title="lifeOf(person)" @click="selectAtlas(person, { fly: true })">{{ l(person.name) }}</button>
                        </li>
                    </ul>
                </section>
            </div>
        </div>
    </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { refDebounced } from '@vueuse/core'
import { Icon } from '@art-widgets/ui'
import AtlasGlyph from './AtlasGlyph.vue'
import { eventsNear, eventsOf, type AtlasEventType, type AtlasItem, type NearEvent } from './atlas'
import { eventYears } from './atlasLayout'
import { useTimeMapCore } from './useTimeMap'

const core = useTimeMapCore()
const { t, l, year, yearRange, atlas, atlasOpen, selectAtlas, displayYear } = core

const OPEN_KEY = 'time-map:digest-open'
const isOpen = ref(false)
onMounted(() => {
    try {
        isOpen.value = localStorage.getItem(OPEN_KEY) === '1'
    } catch {
        // Storage blocked: it starts folded.
    }
    watch(isOpen, (open) => {
        try {
            localStorage.setItem(OPEN_KEY, open ? '1' : '0')
        } catch {
            // Not remembered, then.
        }
    })
})

// The list follows the slider once it pauses, not on every step of a drag.
const shownYear = refDebounced(displayYear, 150)

const range = computed(() => ({ from: shownYear.value - atlas.half.value, to: shownYear.value + atlas.half.value }))

const ORDER: { type: AtlasEventType; key: Parameters<typeof t>[0] }[] = [
    { type: 'monument', key: 'layerMonument' },
    { type: 'work', key: 'layerWork' },
    { type: 'born', key: 'bornIn' },
    { type: 'died', key: 'diedIn' },
    { type: 'floruit', key: 'eventFloruit' },
    { type: 'war', key: 'layerWar' },
    { type: 'battle', key: 'layerBattle' },
    { type: 'treaty', key: 'layerTreaty' },
]

const allEvents = computed(() => atlas.items.value.flatMap(eventsOf))
/** Every layer, on the map or not: the year whole. */
const near = computed(() => eventsNear(allEvents.value, shownYear.value, atlas.half.value))

const groups = computed(() => ORDER.flatMap(({ type, key }) => {
    const events = near.value.filter((event) => event.type === type && !event.standing).sort((a, b) => a.year - b.year || b.score - a.score)
    if (!events.length) return []
    const title = t(key)
    return [{ type, title: title.charAt(0).toUpperCase() + title.slice(1), events }]
}))

/** Year and place, in a muted line after the name. */
function metaOf(event: NearEvent): string {
    const when = event.type === 'war' && event.distance === 0 ? eventYears(event, core) : year(event.year, { approx: event.approx })
    return event.place ? `${when} · ${l(event.place)}` : when
}

const alive = computed(() => atlas.items.value
    .filter((item) => item.kind === 'person' && !item.floruit && item.year <= shownYear.value
        && (item.end == null ? shownYear.value - item.year < 100 : shownYear.value <= item.end))
    .sort((a, b) => b.importance - a.importance)
    .slice(0, 24))

function lifeOf(person: AtlasItem): string {
    return person.end != null ? yearRange(person.year, person.end, { approx: person.approx || person.endApprox }) : year(person.year)
}
</script>

<style scoped>
.year-digest {
    border-radius: var(--aw-radius-md);
    box-shadow: 0 0 0 1px var(--aw-color-line);
    transition: background-color var(--aw-duration) var(--aw-ease);
}

.year-digest--open {
    background-color: var(--aw-color-surface);
}

.year-digest__bar {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 10px 14px;
    border: 0;
    border-radius: var(--aw-radius-md);
    background: none;
    color: var(--aw-color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
}

.year-digest__bar:hover .year-digest__title {
    color: var(--aw-color-gold-bright);
}

.year-digest__bar:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.year-digest__title {
    font-size: 13px;
    font-weight: 600;
    transition: color var(--aw-duration-fast) var(--aw-ease);
}

.year-digest__range {
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: 11px;
    white-space: nowrap;
}

.year-digest__counts {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    margin-left: auto;
    color: var(--aw-color-text-muted);
    font-family: var(--aw-font-mono);
    font-size: 11px;
}

.year-digest__count {
    display: inline-flex;
    align-items: center;
    gap: 4px;
}

.year-digest__chevron {
    flex: none;
    width: 16px;
    height: 16px;
    color: var(--aw-color-text-subtle);
    transition: transform var(--aw-duration) var(--aw-ease);
}

.year-digest--open .year-digest__chevron {
    transform: rotate(180deg);
}

/* Unfolds to its height: a grid row from 0fr to 1fr. */
.year-digest__fold {
    display: grid;
    grid-template-rows: 0fr;
    transition: grid-template-rows var(--aw-duration-slow) var(--aw-ease);
}

.year-digest--open .year-digest__fold {
    grid-template-rows: 1fr;
}

.year-digest__inner {
    min-height: 0;
    overflow: hidden;
    padding: 0 14px;
    visibility: hidden;
    transition: visibility 0s linear var(--aw-duration-slow);
}

.year-digest--open .year-digest__inner {
    padding-bottom: 14px;
    visibility: visible;
    transition-delay: 0s;
}

.year-digest__empty {
    margin: 4px 0 0;
    color: var(--aw-color-text-subtle);
    font-size: 13px;
}

.year-digest__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
    gap: 14px 22px;
    padding-top: 4px;
}

.year-digest__heading {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0 0 4px;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: 11px;
    font-weight: 400;
    letter-spacing: 0.02em;
}

.year-digest__list {
    margin: 0;
    padding: 0;
    list-style: none;
}

.year-digest__item {
    display: flex;
    flex-direction: column;
    gap: 1px;
    width: calc(100% + 12px);
    margin: 0 -6px;
    padding: 5px 6px;
    border: 0;
    border-radius: var(--aw-radius-xs);
    background: none;
    color: var(--aw-color-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--aw-duration-fast) var(--aw-ease);
}

.year-digest__item:hover {
    background-color: rgba(242, 238, 230, 0.06);
}

.year-digest__item:focus-visible,
.year-digest__chip:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.year-digest__item--open .year-digest__name,
.year-digest__chip.year-digest__item--open {
    color: var(--aw-color-gold-bright);
}

.year-digest__name {
    font-size: 13.5px;
    line-height: 1.3;
}

.year-digest__meta {
    overflow: hidden;
    color: var(--aw-color-text-subtle);
    font-size: 11.5px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.year-digest__alive {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid var(--aw-color-line);
}

.year-digest__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 6px 0 0;
    padding: 0;
    list-style: none;
}

.year-digest__chip {
    padding: 4px 10px;
    border: 0;
    border-radius: var(--aw-radius-pill);
    background-color: rgba(219, 168, 140, 0.08);
    box-shadow: inset 0 0 0 1px rgba(219, 168, 140, 0.22);
    color: var(--aw-color-text-muted);
    font: inherit;
    font-size: 12.5px;
    cursor: pointer;
    transition: background-color var(--aw-duration-fast) var(--aw-ease), color var(--aw-duration-fast) var(--aw-ease);
}

.year-digest__chip:hover {
    background-color: rgba(219, 168, 140, 0.16);
    color: var(--aw-color-text);
}

@container (max-width: 560px) {
    .year-digest__range {
        display: none;
    }

    .year-digest__counts {
        gap: 8px;
    }
}
</style>
