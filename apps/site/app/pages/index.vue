<!--
  The map of time. ?lang=ru switches the language; ?year=1453 (or -3000 for
  3000 BCE) opens it at that year and ?view=globe as a globe; the address
  follows the map, so the link can be shared.
-->
<template>
    <div class="page">
        <header class="page__header">
            <div>
                <p class="page__brand">{{ copy.brand }}</p>
                <h1 class="page__title">{{ copy.title }}</h1>
                <p class="page__lead">{{ copy.lead }}</p>
            </div>
            <nav class="page__lang" :aria-label="copy.language">
                <NuxtLink v-for="option in languages" :key="option" :to="{ query: { ...route.query, lang: option } }"
                    :class="['page__lang-link', { 'page__lang-link--current': option === locale }]"
                    :aria-current="option === locale ? 'true' : undefined">{{ option }}</NuxtLink>
            </nav>
        </header>

        <main class="page__map">
            <TimeMap :data="ancientMap" :locale="locale" :year="mapYear" :mode="mapMode" @update:year="onMapYear"
                @update:mode="onMapMode" />
        </main>
    </div>
</template>

<script setup lang="ts">
import type { Locale } from '@art-widgets/core'
import { asTimeMapData, TimeMap, type TimeMapMode } from '@art-widgets/time-map'
import ancientMapJson from '~/data/map-ancient.json'

// JSON imports lose literal types (kinds, [lon, lat] pairs); this checks them at runtime.
const ancientMap = asTimeMapData(ancientMapJson)

const languages: Locale[] = ['en', 'ru']

const route = useRoute()
const router = useRouter()
const locale = computed<Locale>(() => (route.query.lang === 'ru' ? 'ru' : 'en'))

/** The map's year from ?year=, if it is a whole number. */
const mapYear = computed(() => {
    const value = Number(route.query.year)
    return route.query.year && Number.isInteger(value) ? value : undefined
})

// The address follows the slider once it settles, without adding history entries.
let yearTimer: ReturnType<typeof setTimeout> | undefined
function onMapYear(year: number) {
    clearTimeout(yearTimer)
    yearTimer = setTimeout(() => {
        if (mapYear.value !== year) router.replace({ query: { ...route.query, year: String(year) } })
    }, 400)
}
onBeforeUnmount(() => clearTimeout(yearTimer))

/** Flat map or globe, from ?view=globe. */
const mapMode = computed<TimeMapMode>(() => (route.query.view === 'globe' ? 'globe' : 'flat'))
function onMapMode(mode: TimeMapMode) {
    if (mode === mapMode.value) return
    const { view: _view, ...query } = route.query
    router.replace({ query: mode === 'globe' ? { ...query, view: 'globe' } : query })
}

const copies = {
    en: {
        brand: 'Time Map',
        title: 'Map of time',
        lead: 'Twelve thousand years of the world: coastlines and ice sheets, cultures and civilizations, states and their borders under international law — on a flat map or a globe.',
        language: 'Language',
    },
    ru: {
        brand: 'Time Map',
        title: 'Карта времени',
        lead: 'Двенадцать тысяч лет мира: береговые линии и ледники, культуры и цивилизации, государства и их границы по международному праву — на плоской карте или глобусе.',
        language: 'Язык',
    },
}

const copy = computed(() => copies[locale.value])

useHead({ htmlAttrs: { lang: locale } })
</script>

<style scoped>
.page {
    max-width: 1120px;
    margin: 0 auto;
    padding: 64px 24px 96px;
}

.page__header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 24px;
}

.page__brand {
    margin: 0;
    color: var(--aw-color-text-muted);
    font-family: var(--aw-font-mono);
    font-size: var(--aw-label-size);
}

.page__title {
    max-width: 13ch;
    margin: 20px 0 0;
    font-family: var(--aw-font-display);
    font-size: clamp(44px, 7.5vw, 92px);
    font-weight: 600;
    line-height: 0.95;
    letter-spacing: var(--aw-tracking-display);
    text-wrap: balance;
}

.page__lead {
    max-width: 52ch;
    margin: 28px 0 0;
    color: var(--aw-color-text-muted);
    font-size: 18px;
    line-height: 1.6;
}

.page__lang {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: var(--aw-radius-pill);
    box-shadow: 0 0 0 1px var(--aw-color-line);
}

.page__lang-link {
    padding: 6px 12px;
    border-radius: var(--aw-radius-pill);
    color: var(--aw-color-text-subtle);
    font-family: var(--aw-font-mono);
    font-size: var(--aw-label-size);
    text-decoration: none;
    text-transform: uppercase;
    transition: color var(--aw-duration-fast) var(--aw-ease), background-color var(--aw-duration-fast) var(--aw-ease);
}

.page__lang-link:hover {
    color: var(--aw-color-text);
}

.page__lang-link--current {
    background-color: var(--aw-color-gold);
    color: var(--aw-color-ink);
}

.page__lang-link--current:hover {
    color: var(--aw-color-ink);
}

.page__lang-link:focus-visible {
    outline: none;
    box-shadow: var(--aw-focus-ring);
}

.page__map {
    margin-top: 56px;
}

@media (max-width: 640px) {
    .page {
        padding: 32px 16px 64px;
    }

    .page__header {
        flex-direction: column-reverse;
    }

    .page__map {
        margin-top: 40px;
    }
}
</style>
