import { computed, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import type { Year } from '@art-widgets/core'
import { ATLAS_LAYERS, eventsNear, eventsOf, layerOf, windowAt, type AtlasData, type AtlasItem, type AtlasKind } from './atlas'

/** The layers switched off: a layer added later comes on. */
const HIDDEN_KEY = 'time-map:atlas-hidden'

/**
 * The atlas of culture on the map: loads it (in the browser), keeps the layers
 * the reader has on, and gives the events near the year shown and the people
 * alive in it.
 */
export function useAtlas(url: () => string | undefined, year: Ref<Year>, maxYear: Ref<Year>) {
  const items = shallowRef<AtlasItem[]>([])

  async function load(target: string | undefined) {
    items.value = []
    if (!target) return
    try {
      const response = await fetch(target)
      if (!response.ok) throw new Error(response.status + ' ' + target)
      items.value = ((await response.json()) as AtlasData).items
    } catch (error) {
      console.warn('[time-map] atlas not loaded:', error)
    }
  }

  const layers = ref<AtlasKind[]>([...ATLAS_LAYERS])

  onMounted(() => {
    load(url())
    watch(url, load)
    // The layers the reader left on come back on the next visit.
    try {
      const hidden = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? 'null')
      if (Array.isArray(hidden)) layers.value = ATLAS_LAYERS.filter((layer) => !hidden.includes(layer))
    } catch {
      // A broken or blocked storage keeps every layer on.
    }
    watch(layers, (now) => {
      try {
        localStorage.setItem(HIDDEN_KEY, JSON.stringify(ATLAS_LAYERS.filter((layer) => !now.includes(layer))))
      } catch {
        // Private mode: the layers just aren't remembered.
      }
    })
  })

  function toggleLayer(layer: AtlasKind) {
    layers.value = layers.value.includes(layer)
      ? layers.value.filter((item) => item !== layer)
      : ATLAS_LAYERS.filter((item) => item === layer || layers.value.includes(item))
  }

  const byId = computed(() => new Map(items.value.map((item) => [item.id, item])))
  const allEvents = computed(() => items.value.flatMap(eventsOf))

  /** Half the window of years shown around the year. */
  const half = computed(() => windowAt(year.value, maxYear.value))

  /** Events near the year on every layer, the most important and nearest first. */
  const near = computed(() => eventsNear(allEvents.value, year.value, half.value))
  /** The same, on the layers that are on. */
  const events = computed(() => near.value.filter((event) => layers.value.includes(layerOf(event.type))))

  /** People alive in the year (known birth and death, or still alive), the best known first. */
  const alive = computed(() => items.value
    .filter((item) => item.kind === 'person' && !item.floruit && item.year <= year.value
      && (item.end == null ? year.value - item.year < 100 : year.value <= item.end))
    .sort((a, b) => b.importance - a.importance))

  /** Texts written by a person. */
  const worksOf = (person: AtlasItem) => items.value.filter((item) => item.people?.includes(person.id))

  return { items, byId, layers, toggleLayer, half, near, events, alive, worksOf }
}

export type Atlas = ReturnType<typeof useAtlas>
