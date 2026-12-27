import { Vector3 as V, Vector2, Plane, Line3, Raycaster, MathUtils, CatmullRomCurve3 } from 'three'
import { branchHierarchy, pointLimit, branchLimit } from '../../src/branch-sketch.js'

const clamp = MathUtils.clamp
export const round = (x) => Math.round(x * 1e5) / 1e5
const xyz = (p) => p.toArray().map(round)

// Use the actual bark rings, even for shaded models. Skip the duplicated seam,
// collar, root grids and peeling bark. The projection is cached until the view
// changes. Pointer moves only need a 2D segment test, even inside dense foliage.
export function scaffold(wood) {
  const { branchLayout: layout, lodGrids, rigLinks } = wood
  const { nodes } = branchHierarchy(rigLinks, layout)
  const pos = wood.attributes.position
  const limbs = [],
    handles = new Map()
  let start = 0
  for (let grid = 0; grid < layout.end; grid++) {
    const [rows, sides] = lodGrids.subarray(grid * 3, grid * 3 + 2)
    const node = nodes[grid]
    if (node) {
      const line = [],
        radii = []
      for (let i = rigLinks[grid * 3 + 2]; i <= rows; i++) {
        const v = start + i * (sides + 1),
          mid = new V(),
          q = new V()
        for (let s = 0; s < sides; s++) mid.add(q.fromBufferAttribute(pos, v + s))
        mid.divideScalar(sides)
        line.push(mid)
        radii.push(mid.distanceTo(q.fromBufferAttribute(pos, v)))
      }
      // The ring at a graft can have been moved out to the surface of the
      // bark. Use the actual parent axis for the editable centre of the joint.
      const parent = grid ? nodes[rigLinks[grid * 3]] : null
      if (parent?.line) line[0] = along(parent.line, rigLinks[grid * 3 + 1])
      Object.assign(node, {
        line,
        radii,
        parent,
        primary: !node.path.length,
        screen: line.map(() => new V()),
        widths: [],
      })
      limbs.push(node)
      if (node.primary) handles.set(node.owner, node)
    }
    start += (rows + 1) * (sides + 1)
  }
  return { limbs, handles }
}

export function along(line, t) {
  const f = t * (line.length - 1),
    i = Math.min(line.length - 2, Math.floor(f))
  return line[i].clone().lerp(line[i + 1], f - i)
}

export function pencilSpace(camera, canvas) {
  const ray = new Raycaster(),
    plane = new Plane(),
    v = new V()
  let w, h
  function project(world, result = new V()) {
    result.copy(world).project(camera)
    result.x = ((result.x + 1) * w) / 2
    result.y = ((1 - result.y) * h) / 2
    return result
  }
  function update(limbs) {
    w = canvas.clientWidth
    h = canvas.clientHeight
    camera.updateMatrixWorld()
    const pixels = h / (2 * Math.tan((camera.fov * Math.PI) / 360))
    for (const axis of limbs) {
      for (let i = 0; i < axis.line.length; i++) {
        project(axis.line[i], axis.screen[i])
        const depth = -v.copy(axis.line[i]).applyMatrix4(camera.matrixWorldInverse).z
        axis.widths[i] = clamp((axis.radii[i] * pixels) / depth, 1, Math.max(w, h) * 0.25)
      }
    }
  }
  function aim(pt) {
    ray.setFromCamera(new Vector2((pt.x * 2) / w - 1, 1 - (pt.y * 2) / h), camera)
    return ray.ray
  }
  function unproject(pt, anchor) {
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(v), anchor)
    return aim(pt).intersectPlane(plane, new V())
  }
  // Both ends of a long line through a point, cut off in front of the camera.
  function guide(anchor, axis, reach) {
    const ends = [-reach, reach].map((d) => {
      const p = anchor.clone()
      return p.setComponent(axis, p.getComponent(axis) + d).applyMatrix4(camera.matrixWorldInverse)
    })
    const near = -camera.near * 1.01
    const [a, b] = ends
    if (a.z > near && b.z > near) return
    for (const [p, q] of [
      [a, b],
      [b, a],
    ])
      if (p.z > near) p.lerp(q, (p.z - near) / (p.z - q.z))
    return ends.map((p) => project(p.applyMatrix4(camera.matrixWorld)))
  }
  // The wood closest to a point in space. Shoots start inside their parent, so
  // the present parent wins until the point has clearly left it.
  function nearest(limbs, p, parent) {
    let hit,
      score = Infinity
    const line = new Line3(),
      q = new V()
    for (const axis of limbs) {
      let distance = Infinity,
        t = 0,
        radius = 0
      for (let i = 1; i < axis.line.length; i++) {
        const u = line.set(axis.line[i - 1], axis.line[i]).closestPointToPointParameter(p, true)
        const d = line.at(u, q).distanceTo(p)
        if (d >= distance) continue
        distance = d
        radius = axis.radii[i]
        t = (i - 1 + u) / (axis.line.length - 1)
      }
      const rank = axis === parent ? Math.max(0, distance - 2 * radius) - 1e-9 : Math.max(0, distance - radius)
      if (rank >= score) continue
      score = rank
      hit = { axis, t, base: along(axis.line, t) }
    }
    return hit
  }
  // At crossings prefer the closest visible stem. In shape mode, only the
  // authored skeleton is selectable, regardless of twigs in front of it.
  function pick(limbs, pt, reach, shape = false) {
    let hit,
      score = Infinity
    for (const axis of limbs) {
      if (shape && !axis.primary) continue
      const { screen, widths } = axis
      for (let i = 1; i < screen.length; i++) {
        const a = screen[i - 1],
          b = screen[i]
        if (a.z >= 1 || a.z < -1 || b.z >= 1 || b.z < -1) continue
        const dx = b.x - a.x,
          dy = b.y - a.y
        const u = clamp(((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1)
        const x = a.x + u * dx,
          y = a.y + u * dy
        const d = Math.hypot(x - pt.x, y - pt.y)
        const width = widths[i - 1] * (1 - u) + widths[i] * u
        if (d > width + reach) continue
        const z = a.z + (b.z - a.z) * u
        const rank =
          Math.max(0, d - width) * 2 + (d / (width + 1)) * 0.42 + z * 300 + (axis.primary ? 0 : 0.8)
        if (rank >= score) continue
        score = rank
        const t = (i - 1 + u) / (screen.length - 1)
        hit = { axis, t, base: along(axis.line, t), x, y }
      }
    }
    return hit
  }
  return { project, unproject, aim, guide, nearest, update, pick }
}

// Distance-based sampling discards pointer jitter and keeps editing, worker
// transfer and JSON storage independent of the pointer's reporting rate.
export function simplify(samples, height) {
  const points = [samples[0]]
  for (const p of samples.slice(1)) {
    if (p.distanceToSquared(points.at(-1)) > height * height * 1e-8) points.push(p)
  }
  if (points.length < 2) return []
  const path = new CatmullRomCurve3(points)
  const n = clamp(Math.ceil((path.getLength() / height) * 32), 5, pointLimit)
  const smooth = path.getSpacedPoints(n)
  return smooth.slice(1).map((p, i) => {
    p = p.clone()
    if (i < n - 1)
      p.multiplyScalar(0.48)
        .addScaledVector(smooth[i], 0.26)
        .addScaledVector(smooth[i + 2], 0.26)
    return xyz(p.sub(points[0]).divideScalar(height))
  })
}

export function bend(stroke, t, delta) {
  // Keep the parent joint fixed. A pull near the end moves the tip, a pull
  // inside the stroke bows a local section and leaves both ends in place.
  const points = stroke.points.map((coords, i) => {
    const u = (i + 1) / stroke.points.length
    const w =
      t > 0.9
        ? u * u * (3 - 2 * u)
        : Math.max(0, 1 - Math.abs(u - t) / (u < t ? Math.min(0.46, t) : Math.min(0.46, 1 - t)))
    return xyz(new V(...coords).addScaledVector(delta, t > 0.9 ? w : w * w * (3 - 2 * w)))
  })
  return { ...stroke, points }
}

// The control point next to a place on the stroke. A pull there moves it by the
// full distance, so a typed number is exact.
export function knot({ points: { length } }, t) {
  const k = clamp(Math.round(t * length), Math.ceil(0.15 * length), length) / length
  return k > 0.9 ? 1 : k
}

export const nextId = (sketch) => Math.max(0, ...sketch.branches.map((b) => b.id)) + 1

// A single compound edit clones all the selected limb's descendants, including
// their local attachments. Rotate around the host tangent, not the world's Y.
export function whorl(sketch, id, axis) {
  const owners = new Set([id])
  const family = sketch.branches.filter((b) => {
    if (owners.has(b.parent)) owners.add(b.id)
    return owners.has(b.id)
  })
  const branches = [...sketch.branches]
  if (branches.length + family.length * 2 > branchLimit)
    throw Error('Not enough room for two more copies of this branch.')
  let newId = nextId(sketch)
  for (const sign of [-1, 1]) {
    const remap = new Map()
    for (const b of family) {
      const copy = {
        ...b,
        id: newId++,
        parent: remap.get(b.parent) ?? b.parent,
        points: b.points.map((v) => xyz(new V(...v).applyAxisAngle(axis, (sign * 2 * Math.PI) / 3))),
      }
      remap.set(b.id, copy.id)
      branches.push(copy)
    }
  }
  return { ...sketch, branches }
}
