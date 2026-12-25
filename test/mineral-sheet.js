// Contact sheets of the mineral collection for visual review. ENTRY=test/mineral-sheet.js THUMBS=first-last node test/gpu.js
import * as T from 'three'
import { createRock, mineralCatalog } from '../src/index.js'
import { lights, frame } from '../editor/studio.js'
const post = (name, body) => fetch('/' + name, { method: 'POST', body })
// A third number sets the picture size, such as 0-3-800.
const [first, last, size = 320] = (process.env.THUMBS || '0-39').split('-').map(Number)
async function run() {
  const cols = Math.floor(1600 / size)
  const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
  renderer.setSize(size, size)
  renderer.shadowMap.enabled = true
  const scene = new T.Scene()
  scene.background = new T.Color('#d9dcdd')
  const { sun } = lights(scene)
  sun.castShadow = true
  const camera = new T.PerspectiveCamera(28, 1, 0.001, 100)
  const items = mineralCatalog.slice(first, last + 1)
  const sheet = document.createElement('canvas')
  sheet.width = size * cols
  sheet.height = (size + 22) * Math.ceil(items.length / cols)
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  ctx.fillStyle = '#111'
  ctx.font = '16px sans-serif'
  for (const [i, item] of items.entries()) {
    const rock = createRock({ species: item.name })
    scene.add(rock)
    const h = Math.max(...rock.bounds.getSize(new T.Vector3()).toArray())
    sun.position.set(-6, 10, 5).setLength(h * 3)
    Object.assign(sun.shadow.camera, { left: -h, right: h, top: h, bottom: -h, near: h, far: h * 5 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.normalBias = h * 0.004
    frame(rock, camera)
    renderer.render(scene, camera)
    const x = (i % cols) * size,
      y = Math.floor(i / cols) * (size + 22)
    ctx.drawImage(renderer.domElement, x, y)
    ctx.fillText(item.name + ' · ' + rock.stats.triangles, x + 6, y + size + 16)
    scene.remove(rock)
    rock.dispose()
  }
  await post('minerals-' + first, sheet.toDataURL())
  await post('result', 'PASS mineral sheet ' + first)
}
run().catch((e) => post('result', 'FAIL ' + e.stack))
