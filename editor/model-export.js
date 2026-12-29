import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

// Card anchors are retained for LOD generation, even when the base draw
// replaces them with 3D surfaces. Exclude loose vertices from model files.
// The rest keep their order, so rows of a branch still follow each other.
export function visibleGeometry(source, faces = source.index.array) {
  const g = new BufferGeometry()
  const attrs = Object.entries(source.attributes)
  if (!source.userData.refinedCards && !source.partial && faces === source.index.array) {
    for (const [key, a] of attrs) g.setAttribute(key, a)
    return g.setIndex(source.index)
  }
  const ids = new Uint32Array(source.attributes.position.count)
  const index = faces
  let count = 0
  for (const i of index) ids[i] = 1
  for (let i = 0; i < ids.length; i++) if (ids[i]) ids[i] = ++count
  for (const [key, a] of attrs) {
    const n = a.itemSize
    const out = new a.array.constructor(count * n)
    for (let i = 0; i < ids.length; i++)
      if (ids[i]) for (let k = 0; k < n; k++) out[(ids[i] - 1) * n + k] = a.array[i * n + k]
    g.setAttribute(key, new BufferAttribute(out, n, a.normalized))
  }
  const Index = count < 65535 ? Uint16Array : Uint32Array
  return g.setIndex(
    new BufferAttribute(
      Index.from(index, (i) => ids[i] - 1),
      1,
    ),
  )
}

// Grids can converge to a point at a tip or pole. Drop collapsed faces
// before budgeting so they can't introduce zero-length normals in Studio.
export function surfaceIndices(geometry) {
  const p = geometry.attributes.position
  const input = geometry.index.array
  const a = new Vector3(),
    b = new Vector3(),
    c = new Vector3()
  let out,
    used = 0
  for (let i = 0; i < input.length; i += 3) {
    a.fromBufferAttribute(p, input[i])
    b.fromBufferAttribute(p, input[i + 1]).sub(a)
    c.fromBufferAttribute(p, input[i + 2]).sub(a)
    if (b.cross(c).lengthSq() === 0) {
      out ??= input.slice()
      continue
    }
    if (out) {
      out[used] = input[i]
      out[used + 1] = input[i + 1]
      out[used + 2] = input[i + 2]
    }
    used += 3
  }
  return out ? out.subarray(0, used) : input
}

// Normal maps need a tangent basis even on the narrow UV strips at leaf tips.
export function tangentSpace(geometry) {
  geometry.normalizeNormals()
  geometry.computeTangents()
  const { normal, tangent } = geometry.attributes
  const n = new Vector3(),
    t = new Vector3()
  for (let i = 0; i < normal.count; i++) {
    n.fromBufferAttribute(normal, i)
    t.fromBufferAttribute(tangent, i)
    if (t.lengthSq() < 0.99 || Math.abs(t.dot(n)) > 0.0001) {
      if (Math.abs(n.x) < 0.9) t.set(1, 0, 0)
      else t.set(0, 1, 0)
      t.addScaledVector(n, -t.dot(n)).normalize()
      tangent.setXYZ(i, t.x, t.y, t.z)
    }
  }
}

// glTF COLOR_0 has a [0, 1] range. TreeGen uses brighter tints for new growth.
// Compact meshes already own a copy. Clone shared colours only if needed.
export function gltfGeometry(source, faces) {
  const g = visibleGeometry(source, faces)
  let color = g.attributes.color
  if (!color || color.normalized) return g
  for (let i = 0; i < color.array.length; i++) {
    const value = color.array[i]
    if (value >= 0 && value <= 1) continue
    if (color === source.attributes.color) {
      color = color.clone()
      g.setAttribute('color', color)
    }
    color.array[i] = Math.min(1, Math.max(0, value))
  }
  return g
}

export function skinGeometry(source) {
  const g = gltfGeometry(source, surfaceIndices(source))
  if (g.attributes.normal === source.attributes.normal)
    g.setAttribute('normal', source.attributes.normal.clone())
  tangentSpace(g)
  return g
}
