<!--
  The panel for an atlas item: a book, a person, a war, a battle, a treaty.
  Years and kind, name, where; then the opening of its Wikipedia article with a
  picture (fetched when the card opens), the texts of a person or the author of
  a text, and buttons to move the slider to its year or the map to its place.
-->
<template>
    <div ref="panelRef" class="atlas-card" tabindex="-1" role="dialog" :aria-label="title">
        <div class="atlas-card__top">
            <p class="atlas-card__eyebrow">
                <AtlasGlyph :type="glyph" :size="12" />
                <span>{{ eyebrow }}</span>
            </p>
            <IconButton class="atlas-card__close" icon="close" size="sm" :label="t('close')" @click="close" />
        </div>
        <h2 class="atlas-card__title">{{ title }}</h2>
        <p v-if="subtitle" class="atlas-card__subtitle">{{ subtitle }}</p>

        <ul v-if="places.length" class="atlas-card__places">
            <li v-for="place in places" :key="place.label">
                <button type="button" class="atlas-card__place" @click="focusOn(place.at)">
                    <Icon name="pin" class="atlas-card__place-icon" />
                    <span class="atlas-card__place-label">{{ place.label }}</span>
                    <span class="atlas-card__place-name">{{ place.name }}</span>
                    <span v-if="place.year" class="atlas-card__place-year">{{ place.year }}</span>
                </button>
            </li>
        </ul>

        <figure v-if="summary?.image" class="atlas-card__figure">
            <img :src="summary.image" :alt="''" loading="lazy" decoding="async" @error="summary.image = null" />
        </figure>
        <p v-if="summary?.text" class="atlas-card__text">{{ summary.text }}</p>
        <div v-else-if="loading" class="atlas-card__skeleton" aria-hidden="true">
            <span /><span /><span />
        </div>

        <section v-if="related.length" class="atlas-card__related">
            <h3 class="atlas-card__heading">{{ relatedTitle }}</h3>
            <ul class="atlas-card__chips">
                <li v-for="other in related" :key="other.id">
                    <button type="button" class="atlas-card__chip" @click="selectAtlas(other, { fly: true, toYear: true })">
                        <AtlasGlyph :type="other.kind === 'person' ? 'born' : 'work'" :size="11" />
                        <span>{{ l(other.name) }}</span>
                        <span class="atlas-card__chip-year">{{ yearOf(other) }}</span>
                    </button>
                </li>
            </ul>
        </section>

        <div class="atlas-card__actions">
            <button type="button" class="atlas-card__action" :disabled="item.year === currentYear"
                @click="goToYear(item.year)">{{ t('goToYear', { year: year(item.year) }) }}</button>
            <button v-if="item.at || item.endAt" type="button" class="atlas-card__action"
                @click="focusOn((item.at ?? item.endAt)!)">{{ t('showOnMap') }}</button>
        </div>

        <p v-if="article" class="atlas-card__wiki">
            <a class="atlas-card__wiki-link" :href="article.href" target="_blank" rel="noopener noreferrer">
                {{ t('readOn') }}
                <Icon name="arrow-up-right" class="atlas-card__wiki-icon" />
            </a>
        </p>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import gsap from 'gsap'
import { Icon, IconButton } from '@art-widgets/ui'
import type { MessageKey } from '@art-widgets/core'
import AtlasGlyph from './AtlasGlyph.vue'
import { articleOf, wikipediaUrl, type AtlasEventType, type AtlasItem } from './atlas'
import { eventWord } from './atlasLayout'
import { useTimeMapCore } from './useTimeMap'
import type { LonLat } from './types'

const props = defineProps<{ item: AtlasItem }>()

const emit = defineEmits<{
    /** The close animation has finished. */
    closed: []
}>()

const core = useTimeMapCore()
const { t, l, year, yearRange, locale, atlas, currentYear, selectAtlas, goToYear, focusOn } = core

const title = computed(() => l(props.item.name))

const ROLES: Record<string, MessageKey> = {
    writer: 'roleWriter', thinker: 'roleThinker', scientist: 'roleScientist',
    artist: 'roleArtist', composer: 'roleComposer', explorer: 'roleExplorer',
}

const glyph = computed<AtlasEventType>(() => {
    const item = props.item
    if (item.kind === 'person') return item.floruit ? 'floruit' : 'born'
    return item.kind
})

/** Years of an item: a life, a war's span, or the one year. */
function yearOf(item: AtlasItem): string {
    if (item.floruit) return t('floruit', { year: year(item.year, { approx: item.approx }) })
    if (item.end != null && item.end !== item.year) {
        const approx = !!item.approx || !!item.endApprox
        return yearRange(item.year, item.end, { approx })
    }
    if (item.kind === 'person') return year(item.year, { approx: item.approx }) + ' –'
    return year(item.year, { approx: item.approx })
}

const eyebrow = computed(() => {
    const item = props.item
    const kind = item.kind === 'person' ? t(ROLES[item.role ?? 'writer'] ?? 'roleWriter') : eventWord(glyph.value, core)
    return yearOf(item) + ' · ' + kind
})

/** Wikidata's one-line description ("Italian poet"), when it says more than the eyebrow. */
const subtitle = computed(() => {
    const desc = props.item.desc
    const text = desc ? (locale.value === 'ru' ? desc.ru : desc.en) ?? '' : ''
    return text.charAt(0).toUpperCase() + text.slice(1)
})

/** Where: born and died for a person, otherwise the one place. */
const places = computed(() => {
    const item = props.item
    const list: { label: string; name: string; year: string; at: LonLat }[] = []
    if (item.kind === 'person' && !item.floruit) {
        if (item.at && item.place) list.push({ label: t('bornIn'), name: l(item.place), year: year(item.year, { approx: item.approx }), at: item.at })
        if (item.endAt && item.endPlace && item.end != null) list.push({ label: t('diedIn'), name: l(item.endPlace), year: year(item.end, { approx: item.endApprox }), at: item.endAt })
    } else if (item.at && item.place) {
        list.push({ label: '', name: l(item.place), year: '', at: item.at })
    }
    return list
})

/** A person's texts, or a text's authors. */
const related = computed<AtlasItem[]>(() => {
    const item = props.item
    if (item.kind === 'person') return atlas.worksOf(item).sort((a, b) => a.year - b.year)
    return (item.people ?? []).flatMap((id) => atlas.byId.value.get(id) ?? [])
})
const relatedTitle = computed(() => (props.item.kind === 'person' ? t('texts') : t('author')))

const article = computed(() => {
    const found = articleOf(props.item, locale.value)
    return found ? { ...found, href: wikipediaUrl(found.lang, found.title) } : null
})

// ---------------------------------------------------------------- Wikipedia

interface Summary {
    text: string
    image: string | null
}

const cache = new Map<string, Promise<Summary | null>>()

/** The opening of an article and its picture, from Wikipedia's page summaries. */
function fetchSummary(lang: string, title: string): Promise<Summary | null> {
    const key = lang + ':' + title
    let task = cache.get(key)
    if (!task) {
        task = fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, '_'))}`)
            .then((response) => (response.ok ? response.json() : null))
            .then((json) => {
                if (!json?.extract) return null
                // A sharper picture for screens with dense pixels, where the original is large enough.
                const thumb: string | undefined = json.thumbnail?.source
                const image = thumb && (json.originalimage?.width ?? 0) >= 640 ? thumb.replace(/\/\d+px-/, '/640px-') : thumb ?? null
                return { text: json.extract as string, image }
            })
            .catch(() => null)
        cache.set(key, task)
    }
    return task
}

const summary = ref<Summary | null>(null)
const loading = ref(false)

watch(article, async (found) => {
    summary.value = null
    if (!found) return
    loading.value = true
    const result = await fetchSummary(found.lang, found.title)
    if (article.value?.title !== found.title) return
    summary.value = result && { ...result }
    loading.value = false
}, { immediate: true })

// ---------------------------------------------------------------- open and close

const panelRef = ref<HTMLElement | null>(null)
let closing = false

function open() {
    if (!panelRef.value) return
    closing = false
    gsap.killTweensOf(panelRef.value)
    gsap.fromTo(panelRef.value, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out' })
    panelRef.value.focus({ preventScroll: true })
}

function close() {
    if (!panelRef.value || closing) return
    closing = true
    gsap.killTweensOf(panelRef.value)
    gsap.to(panelRef.value, { opacity: 0, y: 12, duration: 0.25, ease: 'power2.in', onComplete: () => emit('closed') })
}

onMounted(open)

defineExpose({ open, close })
</script>

<style scoped>
.atlas-card {
    position: absolute;
    top: 12px;
    right: 12px;
    max-height: calc(100% - 24px);
    width: 300px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    padding: 18px 20px 16px;
    overflow-y: auto;
    border-radius: var(--aw-radius-md);
    background-color: var(--aw-color-ink);
    box-shadow: 0 0 0 1px var(--aw-color-line), 0 24px 48px -16px rgba(0, 0, 0, 0.9);
    color: var(--aw-color-text);
    cursor: default;
    scrollbar-width: thin;
    scrollbar-color: var(--aw-color-line-strong) transparent;
}

.atlas-card:focus {
    outline: none;
}

.atlas-card__top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.atlas-card__close {
    margin: -6px -8px -6px 0;
}

.atlas-card__eyebrow {
    display: flex;
    align-items: center;
    gap: 7px;
    margin: 0;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: var(--aw-label-size);
}

.atlas-card__title {
    margin: 8px 0 0;
    font-family: var(--aw-font-display);
    font-size: 26px;
    font-weight: 600;
    letter-spacing: var(--aw-tracking-heading);
    line-height: 1.08;
    overflow-wrap: anywhere;
}

.atlas-card__subtitle {
    margin: 6px 0 0;
    color: var(--aw-color-text-muted);
    font-size: 13px;
    line-height: 1.45;
}

.atlas-card__places {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
}

.atlas-card__place {
    display: flex;
    align-items: baseline;
    gap: 6px;
    width: 100%;
    margin: 0 -6px;
    padding: 4px 6px;
    border: 0;
    border-radius: var(--aw-radius-xs);
    background: none;
    color: var(--aw-color-text);
    font: inherit;
    font-size: 13px;
    text-align: left;
    cursor: pointer;
    transition: background-color var(--aw-duration-fast) var(--aw-ease);
}

.atlas-card__place:hover {
    background-color: rgba(242, 238, 230, 0.06);
}

.atlas-card__place:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.atlas-card__place-icon {
    flex: none;
    align-self: center;
    width: 13px;
    height: 13px;
    color: var(--aw-color-text-subtle);
}

.atlas-card__place-label {
    color: var(--aw-color-text-subtle);
}

.atlas-card__place-label:empty {
    display: none;
}

.atlas-card__place-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.atlas-card__place-year {
    margin-left: auto;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: 11px;
    white-space: nowrap;
}

.atlas-card__figure {
    margin: 14px 0 0;
    overflow: hidden;
    border-radius: var(--aw-radius-sm);
    background-color: var(--aw-color-surface);
}

.atlas-card__figure img {
    display: block;
    width: 100%;
    max-height: 200px;
    object-fit: cover;
    object-position: center 25%;
}

.atlas-card__text {
    margin: 12px 0 0;
    color: var(--aw-color-text-muted);
    font-size: 14px;
    line-height: 1.6;
}

.atlas-card__skeleton {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 14px;
}

.atlas-card__skeleton span {
    height: 10px;
    border-radius: 5px;
    background: linear-gradient(90deg, rgba(242, 238, 230, 0.05), rgba(242, 238, 230, 0.12), rgba(242, 238, 230, 0.05)) 0 0 / 200% 100%;
    animation: atlas-card-shimmer 1.4s linear infinite;
}

.atlas-card__skeleton span:last-child {
    width: 60%;
}

@keyframes atlas-card-shimmer {
    to {
        background-position: -200% 0;
    }
}

.atlas-card__related {
    margin-top: 16px;
    padding-top: 14px;
    border-top: 1px solid var(--aw-color-line);
}

.atlas-card__heading {
    margin: 0;
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: var(--aw-label-size);
    font-weight: 400;
}

.atlas-card__chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 8px 0 0;
    padding: 0;
    list-style: none;
}

.atlas-card__chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    padding: 5px 10px 5px 8px;
    border: 0;
    border-radius: var(--aw-radius-pill);
    background-color: rgba(242, 238, 230, 0.06);
    box-shadow: inset 0 0 0 1px var(--aw-color-line);
    color: var(--aw-color-text);
    font: inherit;
    font-size: 12.5px;
    cursor: pointer;
    transition: background-color var(--aw-duration-fast) var(--aw-ease);
}

.atlas-card__chip:hover {
    background-color: rgba(242, 238, 230, 0.12);
}

.atlas-card__chip:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.atlas-card__chip-year {
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: 10.5px;
}

.atlas-card__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 16px;
}

.atlas-card__action {
    padding: 7px 12px;
    border: 0;
    border-radius: var(--aw-radius-pill);
    background-color: transparent;
    box-shadow: inset 0 0 0 1px var(--aw-color-line-strong);
    color: var(--aw-color-text);
    font: inherit;
    font-size: 12.5px;
    cursor: pointer;
    transition: background-color var(--aw-duration-fast) var(--aw-ease), color var(--aw-duration-fast) var(--aw-ease);
}

.atlas-card__action:hover:not(:disabled) {
    background-color: var(--aw-color-gold-soft);
    color: var(--aw-color-gold-bright);
}

.atlas-card__action:disabled {
    color: var(--aw-color-text-subtle);
    cursor: default;
}

.atlas-card__action:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.atlas-card__wiki {
    margin: 14px 0 0;
    font-size: 13px;
}

.atlas-card__wiki-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--aw-color-text-muted);
    text-decoration: underline;
    text-decoration-color: var(--aw-color-line-strong);
    text-underline-offset: 3px;
}

.atlas-card__wiki-link:hover {
    color: var(--aw-color-gold-bright);
}

.atlas-card__wiki-link:focus-visible {
    border-radius: 2px;
    box-shadow: var(--aw-focus-ring);
    outline: none;
}

.atlas-card__wiki-icon {
    width: 12px;
    height: 12px;
}

@container (max-width: 760px) {
    .atlas-card {
        position: static;
        width: auto;
        max-height: none;
        margin-top: 12px;
        padding: 14px 16px 12px;
        overflow: visible;
    }

    .atlas-card__title {
        font-size: 23px;
    }
}
</style>
