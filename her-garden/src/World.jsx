import { useFrame } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, DepthOfField } from '@react-three/postprocessing'
import { useRef } from 'react'
import { Terrain, Grass, SpriteFlowers, LeafSprites, SpriteScale, Sky, Clouds, SUN, FOG } from './world/Landscape'
import { Pollen, DriftingPetals, LightRays } from './world/Atmosphere'
import Flowers from './flowers/Flowers'
import PhotoFlowers from './garden/PhotoFlowers'
import UserFlowers from './garden/UserFlowers'
import Butterflies from './creatures/Butterflies'
import Rabbits from './creatures/Rabbits'
import CameraDirector from './camera/CameraDirector'
import { windUniforms } from './shaders/wind'
import { live } from './store'
import { REEL, reel, tod } from './night/tod'
import { NightGrade } from './night/NightGrade'
import Fireflies from './night/Fireflies'
import NightFlowers from './night/NightFlowers'
import FireflyHearts from './night/FireflyHearts'
import DayNightFlowers from './night/DayNightFlowers'
import RealGrass from './night/RealGrass'
import { ReelDriver, ReelCamera, updateOverlay } from './night/Reel'
import * as THREE from 'three'

const QUALITY = {
  potato: { flowers: 0.25, grass: 10000, sprites: 25000, leaves: 12000, butterflies: 6, shadows: 0, dof: false, fx: false, photo: 'potato', reelScale: 0.25 },
  low:    { flowers: 0.4,  grass: 30000, sprites: 60000, leaves: 30000, butterflies: 10, shadows: 1024, dof: false, fx: true, photo: 'low', reelScale: 0.25 },
  medium: { flowers: 0.7,  grass: 100000, sprites: 260000, leaves: 160000, butterflies: 18, shadows: 2048, dof: false, fx: true, photo: 'medium', reelScale: 0.55 },
  high:   { flowers: 1,    grass: 140000, sprites: 380000, leaves: 240000, butterflies: 24, shadows: 2048, dof: true, fx: true, photo: 'high', reelScale: 1 },
}

function Clock() {
  useFrame((_, dt) => {
    live.time = REEL ? 40 + reel.t : live.time + Math.min(dt, 0.05)   // reel mode: time comes from the frame number
    windUniforms.uTime.value = live.time
    if (REEL) updateOverlay(reel.t)
  }, -10)
  return null
}

const SUNSET_C = new THREE.Color('#ff7a4a'), MOON_C = new THREE.Color('#bcd0ff')
/** warm sun whose shadow frustum follows the camera (rabbits and butterflies cast soft shadows) */
function Sun({ mapSize, castShadow = true }) {
  const light = useRef()
  useFrame(({ camera }) => {
    const l = light.current
    if (!l) return
    l.target.position.set(camera.position.x, camera.position.y - 1, camera.position.z - 6)
    l.position.copy(l.target.position).addScaledVector(SUN, 40)
    l.target.updateMatrixWorld()
    const n = tod.uNight.value, d = tod.uDusk.value
    l.intensity = 2.3 * (1 - 0.35 * d) * (1 - 0.25 * n)
    l.color.set('#ffb877').lerp(SUNSET_C, d).lerp(MOON_C, n)
  })
  return castShadow ? (
    <directionalLight
      ref={light} intensity={2.3} color="#ffb877" castShadow
      shadow-mapSize={[mapSize, mapSize]} shadow-bias={-0.0004} shadow-normalBias={0.02}
      shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={14} shadow-camera-bottom={-14} shadow-camera-near={1} shadow-camera-far={90}
    />
  ) : (
    <directionalLight ref={light} intensity={2.3} color="#ffb877" />
  )
}

function Watchdog({ onBad }) {
  const buf = useRef([])
  useFrame((_, dt) => {
    buf.current.push(dt)
    if (buf.current.length > 90) {
      const avg = buf.current.reduce((a, b) => a + b, 0) / buf.current.length
      if (avg > 1 / 22) onBad()
      buf.current = []
    }
  })
  return null
}

const FX = new URLSearchParams(window.location.search).get('fx') !== '0' // ?fx=0 turns off post effects (debugging)

export default function World({ quality = 'high', onBad, visitCount = 0 }) {
  const q = QUALITY[quality] || QUALITY.high
  const visitBoost = REEL ? 1 : 1 + Math.min(visitCount, 20) * 0.01
  return (
    <>
      {!REEL && onBad && <Watchdog onBad={onBad} />}
      <Clock />
      <SpriteScale />
      <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />
      <hemisphereLight args={['#ffd9b4', '#4f6a2a', 1.05]} />
      <Sun mapSize={q.shadows} castShadow={q.shadows > 0} />
      <Sky />
      <Clouds />
      <Terrain />
      <Grass count={REEL ? Math.round(q.grass * q.reelScale * 0.35) : q.grass} />
      {REEL && quality !== 'low' && !location.search.includes('nog') && <RealGrass blades={Math.round(200000 * q.reelScale)} />}
      <LeafSprites count={REEL ? Math.round(q.leaves * q.reelScale) : Math.round(q.leaves * visitBoost)} />
      <SpriteFlowers count={REEL ? Math.round(q.sprites * q.reelScale) : q.sprites} />
      {/* hand-built 3D species are now a supporting cast; the photo library leads */}
      {!REEL && <Flowers density={Math.round(q.flowers * 100 * visitBoost) / 200} />}
      <PhotoFlowers quality={q.photo} visitBoost={visitBoost} />
      {!REEL && <UserFlowers />}
      {!REEL && <Rabbits shadowsOn={q.shadows > 0} />}
      {!location.search.includes('nob') && <Butterflies count={q.butterflies} shadowsOn={q.shadows > 0} />}
      <Pollen count={quality === 'low' ? 250 : 800} />
      {quality !== 'low' && <><DriftingPetals count={80} /><LightRays /></>}
      {REEL ? <><ReelDriver /><ReelCamera /></> : <CameraDirector />}
      {REEL && <DayNightFlowers count={quality === 'low' ? 240 : quality === 'medium' ? 520 : 986} />}
      <NightFlowers count={quality === 'low' ? 120 : quality === 'medium' ? 280 : 520} />
      <Fireflies count={quality === 'low' ? 300 : quality === 'medium' ? 700 : 1400} />
      {REEL && <FireflyHearts />}
      {!REEL && visitCount >= 5 && <FireflyHearts text="welcome back" interactive />}
      {FX && q.fx && <EffectComposer multisampling={quality === 'low' ? 0 : 4}>
        {q.dof ? <DepthOfField worldFocusDistance={4.5} worldFocusRange={9} bokehScale={2.2} /> : <></>}
        <NightGrade />
        <Bloom mipmapBlur luminanceThreshold={0.82} luminanceSmoothing={0.25} intensity={0.45} radius={0.65} />
        <Vignette eskil={false} offset={0.35} darkness={0.42} />
      </EffectComposer>}
    </>
  )
}
