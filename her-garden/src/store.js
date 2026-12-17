import { create } from 'zustand'

const FLOWERS_KEY = 'her-garden:flowers'
function loadFlowers() {
  try { return JSON.parse(localStorage.getItem(FLOWERS_KEY)) || [] } catch { return [] }
}
function saveFlowers(list) {
  try { localStorage.setItem(FLOWERS_KEY, JSON.stringify(list)) } catch {}
}

// tiny shared state for UI <-> 3D. Per-frame values live in refs/uniforms, never here.
export const useValley = create((set, get) => ({
  started: false,      // intro flight finished
  scrolled: 0,         // 0..1 journey progress (coarse, for the UI)
  focus: null,         // { name, latin, position } while exploring a flower
  sound: false,
  plantSpecies: null,
  pendingPlant: null,
  herFlowers: loadFlowers(),
  plantFlower: (f) => {
    const next = [...get().herFlowers, f].slice(-200)
    saveFlowers(next)
    set({ herFlowers: next, pendingPlant: null })
  },
  set: (p) => set(p),
}))

// per-frame shared values (no React re-renders)
export const live = {
  time: 0,
  pointer: { x: 0, y: -100, z: 0, active: 0 },
  callPoint: { x: 0, y: -100, z: 0 },
  callActive: 0,
  flowerHeads: [],     // [{ x, y, z, type, scale }] — butterflies land on these, clicks pick them
  headSets: {},        // flowerHeads is the union of these (3D flowers + photo flowers)
}
export function setHeads(key, list) {
  live.headSets[key] = list
  live.flowerHeads = Object.values(live.headSets).flat()
}
