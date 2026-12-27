import * as T from 'three'
import { createTree } from '../src/tree.js'
import { studioLights } from '../editor/studio.js'

// Mean linear colour of the foliage in the light of the Studio, seen from two
// sides. Branch cards should look like the leaves that they replace.
const size = 192
export function foliageMeter() {
  const renderer = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
  renderer.setSize(size, size)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const target = new T.WebGLRenderTarget(size, size, { type: T.FloatType, samples: 4 })
  function measure(recipe) {
    const scene = new T.Scene()
    const tree = createTree({ ...recipe, resolution: 512 })
    const lights = studioLights(scene)
    lights.update({ power: 3.55, sky: 1.59, angle: 0, rimPower: 1, bounce: 1 }, 'neutral')
    scene.add(tree)
    const [bark, leaf] = tree.children
    const ball = tree.bounds.getBoundingSphere(new T.Sphere()), r = ball.radius
    const { sun } = lights
    sun.position.copy(ball.center).add(new T.Vector3(-6, 10, 5).normalize().multiplyScalar(2 * r))
    sun.target.position.copy(ball.center)
    sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: 4 * r })
    sun.shadow.bias = -0.0005
    scene.add(sun.target)
    const camera = new T.OrthographicCamera(-r, r, r, -r, 0.01, 6 * r)
    const total = [0, 0, 0]
    let pixels = 0
    const read = () => {
      const data = new Float32Array(4 * size * size)
      renderer.readRenderTargetPixels(target, 0, 0, size, size, data)
      return data
    }
    renderer.setRenderTarget(target)
    renderer.setClearColor(0, 0)
    const black = new T.MeshBasicMaterial({ color: 0 })
    for (const angle of [0.32, 2.1, 4.2]) {
      camera.position.set(Math.sin(angle), 0.16, Math.cos(angle)).multiplyScalar(3 * r).add(ball.center)
      camera.lookAt(ball.center)
      const wood = bark.material
      bark.material = black
      renderer.clear()
      renderer.render(scene, camera)
      bark.material = wood
      const image = read()
      for (let i = 0; i < image.length; i += 4) {
        if (image[i + 3] < 0.99 || image[i + 1] <= 0.0005) continue
        for (let c = 0; c < 3; c++) total[c] += image[i + c]
        pixels++
      }
    }
    renderer.setRenderTarget(null)
    tree.dispose()
    leaf.geometry.dispose()
    sun.shadow.map?.dispose()
    return { colour: total.map((v) => v / pixels), cover: pixels / (3 * size * size), triangles: tree.stats.triangles }
  }
  return { measure, dispose: () => { target.dispose(); renderer.dispose() } }
}
