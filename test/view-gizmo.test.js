import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { viewGizmo } from '../editor/view-gizmo.js'

const element = () => ({
  style: { setProperty() {} },
  attributes: {},
  setAttribute(key, value) {
    this.attributes[key] = value
  },
  classList: { toggle() {} },
})
function setup(reduce) {
  globalThis.document = { createElement: element }
  globalThis.matchMedia = () => ({ matches: reduce })
  const buttons = [],
    lines = [element(), element(), element()]
  const host = { querySelectorAll: () => lines, append: (b) => buttons.push(b) }
  const camera = new PerspectiveCamera(28, 1, 0.01, 100)
  const controls = new OrbitControls(camera)
  controls.enableDamping = true
  controls.maxPolarAngle = Math.PI * 0.504
  controls.target.set(1, 4, -2)
  camera.position.set(4, 9, 14)
  controls.update()
  const gizmo = viewGizmo(host, camera, controls, { ready: () => true, turned() {}, invalidate() {} })
  const eye = () => camera.position.clone().sub(controls.target)
  return { buttons, camera, controls, gizmo, eye }
}

test('every end looks along its axis, keeps target and distance, and flips on a second click', () => {
  const { buttons, controls, eye } = setup(true)
  const distance = eye().length(),
    target = controls.target.clone()
  for (const [i, button] of buttons.entries()) {
    const axis = new Vector3().setComponent(i % 3, i < 3 ? 1 : -1)
    for (const sign of [1, -1]) {
      button.onclick()
      assert.ok(eye().normalize().dot(axis) * sign > 0.99999, button.textContent + ' ' + sign)
      assert.ok(Math.abs(eye().length() - distance) < 1e-9)
      assert.ok(controls.target.equals(target))
    }
  }
})

test('the ground limit is lifted only while the camera is below it', () => {
  const { buttons, controls, gizmo } = setup(true)
  const limit = controls.maxPolarAngle
  buttons[4].onclick()
  gizmo.update(0)
  assert.equal(controls.maxPolarAngle, Math.PI)
  buttons[2].onclick()
  gizmo.update(16)
  assert.equal(controls.maxPolarAngle, limit)
})

test('a turn is smooth and gives way to the user', () => {
  const { buttons, camera, gizmo, eye } = setup(false)
  const start = eye().normalize()
  buttons[0].onclick()
  assert.ok(eye().normalize().dot(start) > 0.99999)
  assert.ok(gizmo.update(1000) && gizmo.update(1160))
  const half = eye().normalize()
  assert.ok(half.x > start.x && half.x < 0.999)
  assert.ok(gizmo.update(1400))
  assert.ok(eye().normalize().x > 0.99999)
  assert.ok(!gizmo.update(1416))
  buttons[2].onclick()
  gizmo.update(2000)
  gizmo.update(2100)
  camera.position.y += 1
  const moved = camera.position.clone()
  assert.ok(!gizmo.update(2116))
  assert.ok(camera.position.equals(moved))
})
