// The fitted strips may only leave out pixels that the square card discards.
import * as T from 'three'
import { createTree, bakeImpostor, createImpostor } from '../src/index.js'
import { outlineCover } from '../src/impostor-outline.js'
import { lights } from '../editor/studio.js'

const [shard, shards] = process.env.EXPORT_SHARD.split('/').map(Number)
const size = 256
const cases = [
  ['English Oak', 'depth', 5],
  ['Norway Spruce', 'depth', 5],
  ['Coconut Palm', 'depth', 5],
  ['Coconut Palm', 'nearest', 5],
  ['English Oak', 'sphere', 7],
  ['Norway Spruce', 'latitude', 7],
  ['English Oak', 'ringBlend', 5],
  ['Coconut Palm', 'billboard', 5],
]
const degrees = [-60, -20, 0, 8, 25, 50, 85]
const distances = [4, 7, 14, 40, 160]
async function run() {
  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
  renderer.setSize(size, size)
  const gl = renderer.getContext()
  const scene = new T.Scene()
  scene.background = new T.Color(0xff00ff)
  lights(scene)
  const read = (camera) => {
    renderer.render(scene, camera)
    const pixels = new Uint8Array(size * size * 4)
    gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    return pixels
  }
  const solid = (pixels) =>
    Uint8Array.from({ length: size * size }, (_, i) =>
      +(pixels[4 * i] !== 255 || pixels[4 * i + 1] !== 0 || pixels[4 * i + 2] !== 255),
    )
  const report = []
  let worst = 0
  for (const [species, system, grid] of cases.filter((_, i) => i % shards === shard - 1)) {
    const tree = createTree({ species, resolution: 128, profile: 'mobile' })
    const atlas = bakeImpostor(renderer, tree, { system, grid, tile: 96, supersample: 1 })
    const start = performance.now()
    const square = createImpostor(atlas, { strips: 0 })
    for (const strips of [8, 1]) {
    const fitted = createImpostor(atlas, { strips })
    const took = Math.round(performance.now() - start) + ' ms'
    if (fitted.material.defines.TG_OUTLINE !== strips || square.material.defines.TG_OUTLINE) throw Error('Wrong card')
    let missing = 0,
      total = 0,
      at = ''
    for (const adaptive of [false, true]) for (const [k, distance] of distances.entries())
      for (const [i, degree] of degrees.entries()) {
        const e = (degree * Math.PI) / 180,
          a = i * 0.9 + k * 0.37
        // Keep the tree large in the picture at every distance.
        const orthographic = adaptive && k === 2
        const r = atlas.radius * 1.1
        const camera = orthographic
          ? new T.OrthographicCamera(-r, r, r, -r, 0.1, 1e4)
          : new T.PerspectiveCamera(distance < 100 ? (Math.atan(1.1 / distance) * 360) / Math.PI : 30, 1, 0.1, 1e4)
        camera.position
          .set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
          .multiplyScalar(atlas.radius * distance)
          .add(atlas.center)
        camera.lookAt(atlas.center)
        // A rolled camera would show cracks between the strips.
        camera.rotateZ(0.3 * i)
        for (const mesh of [square, fitted])
          mesh.updateImpostor(adaptive ? { blend: 'adaptive', parallax: 'iterative' } : {})
        scene.add(square)
        const before = read(camera)
        scene.remove(square)
        scene.add(fitted)
        const after = read(camera)
        scene.remove(fitted)
        // Other triangles round differently, which moves single pixels of a cutout edge.
        // A strip that cuts too deep removes neighbouring pixels together.
        const was = solid(before),
          is = solid(after)
        let lost = 0,
          drawn = 0
        for (let y = 1; y < size - 1; y++)
          for (let x = 1; x < size - 1; x++) {
            const p = y * size + x
            drawn += was[p]
            let had = 0,
              has = 0
            for (let v = -1; v < 2; v++)
              for (let u = -1; u < 2; u++) {
                had += was[p + v * size + u]
                has += is[p + v * size + u]
              }
            if (was[p] && !has && had > 2) lost++
          }
        missing += lost
        total += drawn
        if (drawn > 200 && lost / drawn > worst) worst = lost / drawn
        if (lost > 2) at += ` ${degree}°/${distance}r:${lost}/${drawn}`
      }
    report.push(`${species} ${system} ${strips}: ${missing} of ${total}, covers ${[0, 20, 45, 70].map((d) => Math.round(100 * outlineCover(atlas.outlines[strips], (d * Math.PI) / 180))).join('/')}% ${took}${at}`)
    fitted.dispose()
    }
    square.dispose()
    atlas.dispose()
    tree.dispose()
  }
  if (gl.getError()) throw Error('GL error')
  await fetch('/progress', { method: 'POST', body: report.join('\n') })
  await fetch('/result', {
    method: 'POST',
    body: `${worst < 0.002 ? 'PASS' : 'FAIL'} fitted strips, largest difference ${(100 * worst).toFixed(3)}%`,
  })
}
run()
