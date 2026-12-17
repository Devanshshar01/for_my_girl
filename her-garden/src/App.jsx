import { Suspense, useState, useCallback } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import World from './World'
import Overlay from './ui/Overlay'
import { REEL, CODE, SCENE_H } from './night/tod'
import { CodeEditor } from './night/CodeEditor'
import { ReelOverlay } from './night/Reel'
import { getVisitCount } from './utils/visits'

const TIERS = ['potato', 'low', 'medium', 'high']

function detectTier() {
  const ua = navigator.userAgent
  const isMobile = /Android|iPhone|iPad|iPod/i.test(ua)
  if (!isMobile) return 'high'
  const mem = navigator.deviceMemory || 4
  const cores = navigator.hardwareConcurrency || 4
  if (mem <= 3 || cores <= 4) return 'potato'
  if (mem <= 6 || cores <= 6) return 'low'
  return 'medium'
}

const DPR = { potato: 1, low: 1, medium: 1.5, high: 1.75 }

export default function App() {
  const forced = new URLSearchParams(window.location.search).get('q')
  const [quality, setQuality] = useState(() => (REEL ? 'high' : forced || detectTier()))
  const [visitCount] = useState(() => (REEL ? 0 : getVisitCount()))

  const downgrade = useCallback(() => {
    if (REEL || forced) return
    setQuality((q) => {
      const i = TIERS.indexOf(q)
      return i > 0 ? TIERS[i - 1] : q
    })
  }, [forced])

  return (
    <>
      <div style={CODE ? { position: 'fixed', left: 0, top: 0, width: '100%', height: SCENE_H } : { position: 'fixed', inset: 0 }}>
      <Canvas
        frameloop={REEL ? 'never' : 'always'}
        shadows
        dpr={[1, DPR[quality]]}
        gl={{ preserveDrawingBuffer: REEL, antialias: false, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05 }}
        camera={{ fov: CODE ? 48 : 55, near: 0.05, far: 2000, position: [26, 46, 118] }}
      >
        <Suspense fallback={null}>
          <World key={quality} quality={quality} visitCount={visitCount} onBad={downgrade} />
        </Suspense>
      </Canvas>
      </div>
      {CODE && <><style>{'html,body,#root{background:#000 !important}'}</style><CodeEditor /></>}
      {REEL ? <ReelOverlay /> : <Overlay />}
    </>
  )
}
