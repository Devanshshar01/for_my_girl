import { useEffect, useMemo, useRef } from 'react'
import { useLoader } from '@react-three/fiber'
import * as THREE from 'three'
import atlas from '../garden-atlas.json'
import { windUniforms, windGLSL } from '../shaders/wind'
import { FOG, SUN } from '../world/Landscape'
import { setHeads, useValley } from '../store'

const MAX_FLOWERS = 200
const SPRITES = Object.fromEntries(atlas.sprites.map((sprite) => [sprite.name, sprite]))
const PLANTABLE = new Set([
  'poppy_coral', 'poppy_red', 'poppy_crimson_gold',
  'cosmos_pink', 'cosmos_magenta', 'cosmos_white', 'cosmos_lavender',
])
const rectOf = (sprite) => [
  sprite.x / atlas.width,
  1 - (sprite.y + sprite.h) / atlas.height,
  sprite.w / atlas.width,
  sprite.h / atlas.height,
]
const fogNear = FOG.near.toFixed(1), fogFar = FOG.far.toFixed(1)

const cardVert = /* glsl */ `
  ${windGLSL}
  attribute vec3 iPos;
  attribute vec4 iRect;
  attribute vec4 iSize;
  attribute vec4 iStem;
  attribute vec4 iMisc;
  uniform vec3 uSun;
  varying vec2 vUv;
  varying float vFog;
  varying float vShade;
  varying float vBack;
  void main() {
    vec2 c = uv;
    vec2 local = vec2((c.x - iSize.z) * iSize.x, (c.y - iSize.w) * iSize.y);
    vec3 toCam = cameraPosition - iPos;
    float yaw = atan(toCam.x, toCam.z) + iMisc.y;
    vec3 fwd = vec3(sin(yaw), 0.0, cos(yaw));
    vec3 right = vec3(fwd.z, 0.0, -fwd.x);
    vec2 off = windAt(iPos.xz, 1.0, iStem.w, uTime) + pointerPush(iPos.xz, 1.0, iStem.w * 2.2);
    vec3 tip = iPos + vec3(iStem.y, iStem.x, iStem.z) + vec3(off.x, -dot(off, off) * 0.6, off.y);
    float cr = cos(iMisc.z), sr = sin(iMisc.z);
    vec2 l = vec2(cr * local.x - sr * local.y, sr * local.x + cr * local.y);
    vec3 wp = tip + right * l.x + vec3(0.0, l.y, 0.0) + fwd * 0.018;
    vec4 mv = viewMatrix * vec4(wp, 1.0);
    gl_Position = projectionMatrix * mv;
    vUv = iRect.xy + c * iRect.zw;
    vFog = smoothstep(${fogNear}, ${fogFar}, -mv.z);
    vBack = pow(max(dot(normalize(wp - cameraPosition), uSun), 0.0), 5.0);
    vShade = iMisc.x;
  }
`

const cardFrag = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uFog;
  uniform vec3 uLight;
  uniform vec3 uGlow;
  varying vec2 vUv;
  varying float vFog;
  varying float vShade;
  varying float vBack;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    if (t.a < 0.12) discard;
    float a = clamp((t.a - 0.5) / max(fwidth(t.a), 1e-4) + 0.5, 0.0, 1.0);
    vec3 c = t.rgb * uLight * vShade + t.rgb * uGlow * vBack;
    gl_FragColor = vec4(mix(c, uFog, vFog), a);
  }
`

const stemVert = /* glsl */ `
  ${windGLSL}
  attribute vec3 iPos;
  attribute vec4 iStem;
  attribute vec2 iLook;
  uniform vec3 uSun;
  varying float vSide;
  varying float vK;
  varying float vFog;
  varying float vBack;
  varying float vTint;
  void main() {
    float k = uv.y;
    vec2 off = windAt(iPos.xz, k, iStem.w, uTime) + pointerPush(iPos.xz, k, iStem.w * 2.2);
    vec3 p = iPos + vec3(iStem.y * k * k, iStem.x * k, iStem.z * k * k) + vec3(off.x, -dot(off, off) * 0.6, off.y);
    vec3 tang = normalize(vec3(2.0 * iStem.y * k, iStem.x, 2.0 * iStem.z * k));
    vec3 side = normalize(cross(tang, normalize(cameraPosition - p)) + 1e-5);
    p += side * (uv.x - 0.5) * iLook.x * mix(1.15, 0.75, k);
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vSide = uv.x; vK = k; vTint = iLook.y;
    vFog = smoothstep(${fogNear}, ${fogFar}, -mv.z);
    vBack = pow(max(dot(normalize(p - cameraPosition), uSun), 0.0), 5.0);
  }
`

const stemFrag = /* glsl */ `
  uniform vec3 uFog;
  uniform vec3 uLight;
  uniform vec3 uGlow;
  uniform vec3 uStemA;
  uniform vec3 uStemB;
  varying float vSide;
  varying float vK;
  varying float vFog;
  varying float vBack;
  varying float vTint;
  void main() {
    float r = vSide * 2.0 - 1.0;
    float round_ = 0.55 + 0.45 * sqrt(max(1.0 - r * r, 0.0));
    vec3 c = mix(uStemA, uStemB, vK) * vTint * round_ * uLight * mix(0.55, 1.0, smoothstep(0.0, 0.5, vK));
    c += uStemB * uGlow * vBack * (1.0 - abs(r)) * 1.4;
    gl_FragColor = vec4(mix(c, uFog, vFog), 1.0);
  }
`

function makeGeometry(rows, arrays) {
  const base = new THREE.PlaneGeometry(1, 1, 2, rows)
  base.translate(0.5, 0.5, 0)
  const geometry = new THREE.InstancedBufferGeometry()
  geometry.index = base.index
  geometry.setAttribute('position', base.attributes.position)
  geometry.setAttribute('uv', base.attributes.uv)
  for (const [name, array, size] of arrays) {
    geometry.setAttribute(name, new THREE.InstancedBufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage))
  }
  geometry.instanceCount = 0
  return geometry
}

function createMeshes(texture) {
  const cardArrays = [
    ['iPos', new Float32Array(MAX_FLOWERS * 3), 3],
    ['iRect', new Float32Array(MAX_FLOWERS * 4), 4],
    ['iSize', new Float32Array(MAX_FLOWERS * 4), 4],
    ['iStem', new Float32Array(MAX_FLOWERS * 4), 4],
    ['iMisc', new Float32Array(MAX_FLOWERS * 4), 4],
  ]
  const stemArrays = [
    ['iPos', new Float32Array(MAX_FLOWERS * 3), 3],
    ['iStem', new Float32Array(MAX_FLOWERS * 4), 4],
    ['iLook', new Float32Array(MAX_FLOWERS * 2), 2],
  ]
  const uniforms = {
    uMap: { value: texture },
    uSun: { value: SUN },
    uFog: { value: FOG.color },
    uLight: { value: new THREE.Color('#ffe7c4').multiplyScalar(1.02) },
    uGlow: { value: new THREE.Color('#ffb060').multiplyScalar(0.9) },
  }
  const stemUniforms = {
    uSun: uniforms.uSun,
    uFog: uniforms.uFog,
    uLight: uniforms.uLight,
    uGlow: uniforms.uGlow,
    uStemA: { value: new THREE.Color('#3d5e1c') },
    uStemB: { value: new THREE.Color('#7fa040') },
  }
  const cards = makeGeometry(6, cardArrays)
  const stems = makeGeometry(10, stemArrays)
  const cardMaterial = new THREE.ShaderMaterial({
    vertexShader: cardVert,
    fragmentShader: cardFrag,
    side: THREE.DoubleSide,
    uniforms: { ...windUniforms, ...uniforms },
  })
  cardMaterial.alphaToCoverage = true
  const stemMaterial = new THREE.ShaderMaterial({
    vertexShader: stemVert,
    fragmentShader: stemFrag,
    side: THREE.DoubleSide,
    uniforms: { ...windUniforms, ...stemUniforms },
  })
  const cardMesh = new THREE.Mesh(cards, cardMaterial)
  const stemMesh = new THREE.Mesh(stems, stemMaterial)
  cardMesh.frustumCulled = false
  stemMesh.frustumCulled = false
  return { cards, stems, cardMesh, stemMesh }
}

function writeFlower(meshes, flower, slot) {
  const sprite = SPRITES[flower.species]
  if (!PLANTABLE.has(flower.species) || !sprite) return false
  const isPoppy = flower.species.startsWith('poppy_')
  const stemHeight = isPoppy ? 0.78 : 0.84
  const diameter = isPoppy ? 0.25 : 0.27
  const width = sprite.w >= sprite.h ? diameter : diameter * sprite.w / sprite.h
  const height = sprite.w >= sprite.h ? diameter * sprite.h / sprite.w : diameter
  const leanX = Math.sin(flower.x * 2.13 + flower.z * 0.71) * 0.045
  const leanZ = Math.cos(flower.x * 0.63 - flower.z * 1.81) * 0.045
  const flex = 0.16 * (stemHeight / 0.8)
  const cardIndex = slot * 4
  const stemIndex = slot * 4
  const posIndex = slot * 3
  const lookIndex = slot * 2
  const cardPosition = meshes.cards.attributes.iPos.array
  const cardRect = meshes.cards.attributes.iRect.array
  const cardSize = meshes.cards.attributes.iSize.array
  const cardStem = meshes.cards.attributes.iStem.array
  const cardMisc = meshes.cards.attributes.iMisc.array
  const stemPosition = meshes.stems.attributes.iPos.array
  const stemData = meshes.stems.attributes.iStem.array
  const stemLook = meshes.stems.attributes.iLook.array

  cardPosition.set([flower.x, flower.y - 0.01, flower.z], posIndex)
  cardRect.set(rectOf(sprite), cardIndex)
  cardSize.set([width, height, sprite.ax, sprite.ay], cardIndex)
  cardStem.set([stemHeight, leanX, leanZ, flex], stemIndex)
  cardMisc.set([1, 0, Math.sin(flower.x + flower.z) * 0.12, 0], cardIndex)
  stemPosition.set([flower.x, flower.y - 0.02, flower.z], posIndex)
  stemData.set([stemHeight, leanX, leanZ, flex], stemIndex)
  stemLook.set([isPoppy ? 0.0075 : 0.0055, 1], lookIndex)
  return true
}

export default function UserFlowers() {
  const texture = useLoader(THREE.TextureLoader, '/garden/atlas.webp')
  const herFlowers = useValley((state) => state.herFlowers)
  const meshes = useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    return createMeshes(texture)
  }, [texture])
  const previous = useRef(null)
  const ringOffset = useRef(0)

  useEffect(() => {
    const oldFlowers = previous.current
    let start = 0
    if (oldFlowers?.length === MAX_FLOWERS && herFlowers.length === MAX_FLOWERS && oldFlowers.at(-1)?.id !== herFlowers.at(-1)?.id) {
      ringOffset.current = (ringOffset.current + 1) % MAX_FLOWERS
      start = MAX_FLOWERS - 1
    } else if (oldFlowers && herFlowers.length === oldFlowers.length + 1 && herFlowers.at(-2)?.id === oldFlowers.at(-1)?.id) {
      start = oldFlowers.length
    } else if (oldFlowers && herFlowers.length === oldFlowers.length && herFlowers.at(-1)?.id === oldFlowers.at(-1)?.id) {
      start = herFlowers.length
    } else {
      ringOffset.current = 0
    }

    for (let i = start; i < herFlowers.length; i++) {
      writeFlower(meshes, herFlowers[i], (ringOffset.current + i) % MAX_FLOWERS)
    }
    const cardAttrs = ['iPos', 'iRect', 'iSize', 'iStem', 'iMisc']
    const stemAttrs = ['iPos', 'iStem', 'iLook']
    for (const name of cardAttrs) meshes.cards.attributes[name].needsUpdate = herFlowers.length > start
    for (const name of stemAttrs) meshes.stems.attributes[name].needsUpdate = herFlowers.length > start
    meshes.cards.instanceCount = herFlowers.length
    meshes.stems.instanceCount = herFlowers.length
    const heads = herFlowers.flatMap((flower) => {
      if (!PLANTABLE.has(flower.species)) return []
      const stemHeight = flower.species.startsWith('poppy_') ? 0.78 : 0.84
      return [{
        x: flower.x + Math.sin(flower.x * 2.13 + flower.z * 0.71) * 0.045,
        y: flower.y + stemHeight,
        z: flower.z + Math.cos(flower.x * 0.63 - flower.z * 1.81) * 0.045,
        type: flower.species.startsWith('poppy_') ? 'poppy' : 'cosmos',
        s: 1.2,
        note: flower.note,
      }]
    })
    setHeads('user', heads)
    previous.current = herFlowers
  }, [herFlowers, meshes])

  useEffect(() => () => setHeads('user', []), [])

  return (
    <group>
      <primitive object={meshes.stemMesh} />
      <primitive object={meshes.cardMesh} />
    </group>
  )
}