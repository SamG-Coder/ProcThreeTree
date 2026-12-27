import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera, Vector3 as V } from 'three'
import { bend, knot, pencilSpace } from '../editor/branches/space.js'
import {
  hold,
  openAxes,
  slide,
  toggleLock,
  typeDistance,
  typedMove,
} from '../editor/branches/constrain.js'

const near = (a, b, tolerance = 1e-6) =>
  assert.ok(a.distanceTo(new V(...b)) < tolerance, a.toArray() + ' is not ' + b)

test('axis keys lock, switch and free a move', () => {
  const x = toggleLock(null, 0, false)
  assert.deepEqual(openAxes(null), [0, 1, 2])
  assert.deepEqual(openAxes(x), [0])
  assert.equal(toggleLock(x, 0, false), null)
  const plane = toggleLock(x, 0, true)
  assert.deepEqual(openAxes(plane), [1, 2])
  assert.deepEqual(openAxes(toggleLock(plane, 1, false)), [1])
  near(hold(new V(1, 2, 3), x), [1, 0, 0])
  near(hold(new V(1, 2, 3), plane), [0, 2, 3])
})

test('a typed distance runs along the first free axis', () => {
  const type = (keys) => keys.reduce(typeDistance, '')
  assert.equal(type(['1', '.', '2', '.', '5']), '1.25')
  assert.equal(type(['3', '-']), '-3')
  assert.equal(type(['-', '3', '-']), '3')
  assert.equal(type(['1', ',', '5', 'Backspace', 'q']), '1.')
  assert.equal(type(['Backspace']), '')
  near(typedMove('-1.5', { axis: 2, plane: false }), [0, 0, -1.5])
  near(typedMove('2', { axis: 0, plane: true }), [0, 2, 0])
  near(typedMove('.5', null), [0.5, 0, 0])
  near(typedMove('-', null), [0, 0, 0])
})

test('the held point follows the mouse along an axis or a plane from any side', () => {
  const camera = new PerspectiveCamera(28, 1.5, 0.01, 200)
  const space = pencilSpace(camera, { clientWidth: 900, clientHeight: 600 })
  const anchor = new V(0.4, 3, -0.2)
  function drag(eye, goal, lock) {
    camera.position.set(...eye)
    camera.lookAt(0, 3, 0)
    space.update([])
    const from = space.project(anchor),
      to = space.project(goal)
    const free = space.unproject(to, anchor).sub(space.unproject(from, anchor))
    const rise = free.dot(new V(0, 1, 0).applyQuaternion(camera.quaternion))
    return slide(space.aim(from).clone(), space.aim(to), { anchor, free, rise, lock })
  }
  for (const eye of [
    [6, 7, 18],
    [-15, 8, -9],
  ])
    for (const axis of [0, 1, 2]) {
      const line = new V().setComponent(axis, 1.3)
      near(drag(eye, anchor.clone().add(line), { axis, plane: false }), line.toArray(), 1e-4)
      const flat = hold(new V(0.8, -0.6, 0.7), { axis, plane: true })
      near(drag(eye, anchor.clone().add(flat), { axis, plane: true }), flat.toArray(), 1e-4)
    }
  // Straight along the axis or across the plane the answer stays finite.
  const up = drag([0, 3, 18], anchor.clone().add(new V(0, 1, 0)), { axis: 2, plane: false })
  assert.ok(up.z < -0.5 && up.z > -2 && !up.x && !up.y, up.toArray().join())
  const edge = drag([0, 3, 18], anchor.clone().add(new V(1, 1, 0)), { axis: 1, plane: true })
  near(edge, [1, 0, 0], 0.05)
})

test('a grabbed control point moves by the full distance', () => {
  for (const n of [1, 5, 12, 32]) {
    const stroke = { points: Array.from({ length: n }, (_, i) => [0, (i + 1) / n, 0]) }
    for (const t of [0.02, 0.3, 0.5, 0.88, 0.95, 1]) {
      const k = knot(stroke, t)
      const i = Math.round(k * n) - 1
      assert.deepEqual(bend(stroke, k, new V(0.1, 0, 0)).points[i][0], 0.1, n + ' points at ' + t)
    }
  }
})

test('a base snaps to the wood nearest to a point in space', () => {
  const space = pencilSpace(new PerspectiveCamera(), { clientWidth: 1, clientHeight: 1 })
  const trunk = { line: [new V(), new V(0, 1, 0), new V(0, 2, 0)], radii: [0.1, 0.1, 0.1] }
  const twig = { line: [new V(0, 1, 0), new V(1, 1, 0)], radii: [0.02, 0.02] }
  const joint = space.nearest([twig, trunk], new V(0.01, 1, 0), trunk)
  assert.equal(joint.axis, trunk)
  assert.equal(joint.t, 0.5)
  const out = space.nearest([trunk, twig], new V(0.75, 1.2, 0), trunk)
  assert.equal(out.axis, twig)
  assert.equal(out.t, 0.75)
})
