const KEY = 'her-garden:visits'

export function getVisitCount() {
  try {
    const today = new Date().toDateString()
    const raw = JSON.parse(localStorage.getItem(KEY)) || { count: 0, lastVisit: null }
    if (raw.lastVisit !== today) {
      raw.count += 1
      raw.lastVisit = today
      localStorage.setItem(KEY, JSON.stringify(raw))
    }
    return raw.count
  } catch {
    return 1
  }
}