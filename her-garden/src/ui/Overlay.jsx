import { useState } from 'react'
import { useValley } from '../store'
import { setAmbience } from '../audio/ambience'

const PLANTABLE = [
  ['poppy_coral', '#f0643c'],
  ['poppy_red', '#b5141c'],
  ['poppy_crimson_gold', '#d8a52a'],
  ['cosmos_pink', '#e2557e'],
  ['cosmos_magenta', '#c8175e'],
  ['cosmos_white', '#f1eee5'],
  ['cosmos_lavender', '#8a6ad2'],
]

const Icon = {
  soundOn: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" /></svg>,
  soundOff: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9.5l5 5M22 9.5l-5 5" fill="none" /></svg>,
  full: <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" /></svg>,
}

export default function Overlay() {
  const { started, scrolled, focus, sound, plantSpecies, pendingPlant, set } = useValley()
  const [note, setNote] = useState('')
  const toggleSound = () => { setAmbience(!sound); set({ sound: !sound }) }
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())
  const finishPlant = (value) => {
    const state = useValley.getState()
    if (!state.pendingPlant || !state.plantSpecies) return
    state.plantFlower({
      id: crypto.randomUUID(),
      ...state.pendingPlant,
      species: state.plantSpecies,
      note: value?.trim() || null,
      plantedAt: Date.now(),
    })
    state.set({ plantSpecies: null })
    setNote('')
  }

  return (
    <div className="ui">
      <header className="bar">
        <span className="brand">Where flowers dream<small>Step into a world that blooms with life</small></span>
        <nav>
          <button className="pill" onClick={toggleSound} aria-pressed={sound} title="Nature sounds">
            {sound ? Icon.soundOn : Icon.soundOff}<span>{sound ? 'Sound on' : 'Sound off'}</span>
          </button>
          <button className="pill icon" onClick={toggleFull} aria-label="Fullscreen" title="Fullscreen">{Icon.full}</button>
        </nav>
      </header>

      <div className={`scroll-hint ${started && scrolled < 0.02 && !focus || plantSpecies && !pendingPlant && !focus ? 'on' : ''}`}>
        {plantSpecies && !pendingPlant && !focus ? (
          <span className="plant-hint pill">Tap the ground to plant</span>
        ) : (
          <><span className="track"><span className="dot" /></span><span>Scroll to wander · tap a flower</span></>
        )}
      </div>

      <div className="journey" aria-hidden="true"><span style={{ transform: `scaleY(${scrolled})` }} /></div>

      {!focus && !pendingPlant && (
        <div className="plant-palette" role="group" aria-label="Choose a flower to plant">
          {PLANTABLE.map(([species, color]) => (
            <button
              key={species}
              className={`plant-swatch ${plantSpecies === species ? 'selected' : ''}`}
              style={{ '--swatch': color }}
              type="button"
              aria-label={`Plant ${species.replaceAll('_', ' ')}`}
              aria-pressed={plantSpecies === species}
              onClick={() => set({ plantSpecies: plantSpecies === species ? null : species })}
            />
          ))}
        </div>
      )}

      {pendingPlant && (
        <div className="note-backdrop">
          <form
            className="note-sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="note-title"
            onSubmit={(event) => { event.preventDefault(); finishPlant(note) }}
          >
            <strong id="note-title">A little note for your flower</strong>
            <input
              autoComplete="off"
              maxLength={140}
              placeholder="leave a note for this flower (optional)"
              value={note}
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="note-actions">
              <button className="pill" type="submit">Plant 🌱</button>
              <button className="pill" type="button" onClick={() => finishPlant('')}>Skip</button>
            </div>
          </form>
        </div>
      )}

      <div className={`focus-card ${focus ? 'on' : ''}`}>
        {focus && (
          <>
            <strong>{focus.name}</strong>
            <em>{focus.note || focus.latin}</em>
            <button className="pill" onClick={() => set({ focus: null })}>Return to the path</button>
          </>
        )}
      </div>
    </div>
  )
}
