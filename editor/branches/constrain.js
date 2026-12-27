import { Vector3 as V } from 'three'

export const axisNames = ['X', 'Y', 'Z']
const unit = (axis) => new V().setComponent(axis, 1)

// A lock keeps one axis, or with `plane` the two others. The same key again frees it.
export function toggleLock(lock, axis, plane) {
  return lock?.axis === axis && lock.plane === plane ? null : { axis, plane }
}
export const openAxes = (lock) => [0, 1, 2].filter((i) => !lock || (i === lock.axis) !== lock.plane)

// Digits as in Blender: minus flips the sign wherever it is pressed.
// Returns the text unchanged for any other key.
export function typeDistance(text, key) {
  if (key === 'Backspace') return text.slice(0, -1)
  if (key === '-') return text.startsWith('-') ? text.slice(1) : '-' + text
  if (key === ',') key = '.'
  if (!/^[\d.]$/.test(key) || text.length > 7 || (key === '.' && text.includes('.'))) return text
  return text + key
}
// A number runs along the locked axis, or along the first axis that is free.
export const typedMove = (text, lock) => unit(openAxes(lock)[0]).multiplyScalar(parseFloat(text) || 0)

export function hold(move, lock) {
  if (lock) for (const i of [0, 1, 2]) if (!openAxes(lock).includes(i)) move.setComponent(i, 0)
  return move
}

// Where a line of sight comes closest to the axis through the anchor.
function onAxis({ origin, direction }, anchor, axis) {
  const w = origin.clone().sub(anchor),
    b = direction.getComponent(axis)
  return (w.getComponent(axis) - b * w.dot(direction)) / (1 - b * b)
}

// The move between two lines of sight, in world units. `free` is the same move in
// the plane of the screen and `rise` its upward part. They take over where the
// exact answer would run off to infinity.
export function slide(from, to, { anchor, free, rise, lock }) {
  const { axis, plane } = lock
  const steepest = (test) =>
    Math[test](...[from, to].map((r) => Math.abs(r.direction.getComponent(axis))))
  if (plane) {
    // The locked plane is seen from its edge.
    if (steepest('min') < 0.08) return hold(free.clone(), lock)
    const [start, end] = [from, to].map(({ origin, direction }) => {
      const reach =
        (anchor.getComponent(axis) - origin.getComponent(axis)) / direction.getComponent(axis)
      return reach > 0 && origin.clone().addScaledVector(direction, reach)
    })
    return hold(start && end ? end.sub(start) : free.clone(), lock)
  }
  // Looking along the axis itself, up on the screen means away from the viewer.
  if (steepest('max') > 0.985)
    return unit(axis).multiplyScalar(rise * Math.sign(from.direction.getComponent(axis)))
  return unit(axis).multiplyScalar(onAxis(to, anchor, axis) - onAxis(from, anchor, axis))
}
