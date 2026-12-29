import { BufferAttribute, BufferGeometry, DataTexture, Mesh, SkinnedMesh } from 'three'
import { linear, srgb } from '../src/foliage-mips.js'
import { isEndGrain } from '../src/wood-parts.js'

// Most plants keep their colours in the vertices, above a nearly white texture.
// FBX, MTL and USDZ readers and several renderers ignore those colours. This
// writes them into the texture: surfaces with similar colours share a copy of
// their part of the source texture, and their UVs move to that copy.
const cols = 3,
  rows = 5,
  size = cols * rows * 3,
  tint = 128,
  pad = 4
const most = 48
const toByte = (c) => srgb[Math.min(4096, Math.max(0, Math.round(4096 * c)))]

// Surfaces are the connected pieces of the mesh: a blade, a petal, a stem.
function surfaces(uv, index) {
  const parent = Uint32Array.from({ length: uv.count }, (_, i) => i)
  function root(i) {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]]
    return i
  }
  for (let j = 0; j < index.length; j += 3) {
    const r = root(index[j])
    parent[root(index[j + 1])] = r
    parent[root(index[j + 2])] = r
  }
  const ids = new Int32Array(uv.count).fill(-1),
    list = []
  for (let j = 0; j < index.length; j++) {
    const i = index[j]
    if (ids[i] >= 0) continue
    const r = root(i)
    let id = ids[r]
    if (id < 0) {
      id = ids[r] = list.length
      list.push({ box: [Infinity, Infinity, -Infinity, -Infinity], faces: 0 })
    }
    ids[i] = id
  }
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] < 0) continue
    const { box } = list[ids[i]]
    const u = uv.getX(i),
      v = uv.getY(i)
    box[0] = Math.min(box[0], u)
    box[1] = Math.min(box[1], v)
    box[2] = Math.max(box[2], u)
    box[3] = Math.max(box[3], v)
  }
  for (let j = 0; j < index.length; j += 3) list[ids[index[j]]].faces++
  return { ids, list }
}

// The skin of a tall cactus repeats its texture along the stem. Cut it where a
// new repeat starts, so every length fits in the image, and copy the vertices there.
function segments(source) {
  const g = recoloured(source, source.attributes.color)
  const { uv } = source.attributes,
    { ids, list } = surfaces(uv, source.index.array)
  const long = list.map(({ box: b }) => b[2] - b[0] > 1.3 || b[3] - b[1] > 1.3)
  if (!long.includes(true)) return g
  const index = source.index.array.slice(),
    copies = new Map(),
    from = []
  const tiles = new Int32Array(uv.count).fill(-1),
    seen = new Map()
  for (let j = 0; j < index.length; j += 3) {
    if (!long[ids[index[j]]]) continue
    const lowest = (k) =>
      Math.floor(Math.min(...[0, 1, 2].map((c) => uv.getComponent(index[j + c], k))) + 1e-4)
    const key = lowest(0) + ',' + lowest(1)
    if (!seen.has(key)) seen.set(key, seen.size)
    const tile = seen.get(key)
    for (let c = j; c < j + 3; c++) {
      const i = index[c]
      if (tiles[i] < 0) tiles[i] = tile
      if (tiles[i] === tile) continue
      const copy = i + ':' + tile
      if (!copies.has(copy)) copies.set(copy, uv.count + from.push(i) - 1)
      index[c] = copies.get(copy)
    }
  }
  for (const [key, a] of Object.entries(g.attributes)) {
    const n = a.itemSize,
      array = new a.array.constructor((a.count + from.length) * n)
    array.set(a.array)
    for (const [i, id] of from.entries())
      array.set(a.array.subarray(id * n, (id + 1) * n), (a.count + i) * n)
    g.setAttribute(key, new BufferAttribute(array, n, a.normalized))
  }
  const Index = uv.count + from.length > 65535 ? Uint32Array : Uint16Array
  return g.setIndex(new BufferAttribute(Index.from(index), 1))
}

// The parts of the source texture in use. A repeating texture counts from its first tile.
function regions(list) {
  const found = []
  for (const s of list) {
    s.shift = [Math.floor(s.box[0] + 1e-4), Math.floor(s.box[1] + 1e-4)]
    const b = s.box.map((x, k) => x - s.shift[k % 2])
    s.region = found.find(({ box: r }) => b[0] >= r[0] && b[1] >= r[1] && b[2] <= r[2] && b[3] <= r[3])
    if (!s.region) found.push((s.region = { box: b }))
  }
  // Join parts that overlap, or a seam could run between two copies of one leaf.
  for (let i = 0; i < found.length; i++)
    for (let j = 0; j < found.length; j++) {
      if (i === j || found[i].into || found[j].into) continue
      const a = found[i].box,
        b = found[j].box
      const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]),
        h = Math.min(a[3], b[3]) - Math.max(a[1], b[1])
      if (w <= 1e-4 || h <= 1e-4) continue
      found[i].box = [
        Math.min(a[0], b[0]),
        Math.min(a[1], b[1]),
        Math.max(a[2], b[2]),
        Math.max(a[3], b[3]),
      ]
      found[j].into = found[i]
      j = -1
    }
  for (const s of list) while (s.region.into) s.region = s.region.into
  return found.filter((r) => !r.into)
}

// A coarse picture of the colours on each surface, for comparing them.
function describe(uv, color, { ids, list }) {
  const data = new Float32Array(list.length * size),
    weight = new Float32Array(list.length * cols * rows)
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] < 0) continue
    const s = list[ids[i]],
      [x0, y0, x1, y1] = s.region.box
    const x = Math.min(1, Math.max(0, (uv.getX(i) - s.shift[0] - x0) / (x1 - x0 || 1))) * (cols - 1)
    const y = Math.min(1, Math.max(0, (uv.getY(i) - s.shift[1] - y0) / (y1 - y0 || 1))) * (rows - 1)
    for (let cy = Math.floor(y); cy <= Math.min(rows - 1, Math.floor(y) + 1); cy++)
      for (let cx = Math.floor(x); cx <= Math.min(cols - 1, Math.floor(x) + 1); cx++) {
        const w = (1 - Math.abs(x - cx)) * (1 - Math.abs(y - cy)) + 1e-4
        const cell = ids[i] * cols * rows + cy * cols + cx
        weight[cell] += w
        for (let k = 0; k < 3; k++)
          data[cell * 3 + k] += w * Math.cbrt(Math.max(0, color.getComponent(i, k)))
      }
  }
  for (let id = 0; id < list.length; id++) {
    const first = id * cols * rows,
      mean = [0, 0, 0]
    let n = 0
    for (let c = first; c < first + cols * rows; c++)
      if (weight[c]) {
        n++
        for (let k = 0; k < 3; k++) mean[k] += data[c * 3 + k] /= weight[c]
      }
    for (let c = first; c < first + cols * rows; c++)
      if (!weight[c]) for (let k = 0; k < 3; k++) data[c * 3 + k] = mean[k] / n
  }
  return data
}

const distance = (data, i, centre) => {
  let sum = 0
  for (let k = 0; k < size; k++) sum += (data[i * size + k] - centre[k]) ** 2
  return sum
}
function group(data, list, members, region) {
  const centre = new Float64Array(size)
  let total = 0
  for (const i of members) {
    total += list[i].faces
    for (let k = 0; k < size; k++) centre[k] += data[i * size + k] * list[i].faces
  }
  for (let k = 0; k < size; k++) centre[k] /= total
  let error = 0
  for (const i of members) error += distance(data, i, centre) * list[i].faces
  return { members, region, centre, error }
}
// Split the group with the widest spread of colours in two until they are alike
// or the texture is full.
function groups(data, list, found, room) {
  const all = found.map((region) => [region, []])
  const byRegion = new Map(all)
  for (const [i, s] of list.entries()) byRegion.get(s.region).push(i)
  const area = ({ box }) => (box[2] - box[0]) * (box[3] - box[1])
  const out = all.map(([region, members]) => group(data, list, members, region))
  const faces = list.reduce((sum, s) => sum + s.faces, 0)
  let used = found.reduce((sum, r) => sum + area(r), 0)
  while (out.length < most) {
    const next = out
      .filter((g) => !g.whole && g.members.length > 1 && used + area(g.region) <= room)
      .sort((a, b) => b.error - a.error)[0]
    // About one step of an 8-bit colour, averaged over the whole model.
    if (!next || next.error / faces / size < 1e-6) break
    let a = next.members[0],
      far = -1
    for (const i of next.members) {
      const d = distance(data, i, next.centre)
      if (d > far) [far, a] = [d, i]
    }
    let left = data.slice(a * size, (a + 1) * size),
      right = next.centre.map((c, k) => 2 * c - left[k])
    let halves
    for (let turn = 0; turn < 8; turn++) {
      const sides = [[], []]
      for (const i of next.members)
        sides[Number(distance(data, i, right) < distance(data, i, left))].push(i)
      if (!sides[0].length || !sides[1].length) break
      halves = sides.map((m) => group(data, list, m, next.region))
      left = halves[0].centre
      right = halves[1].centre
    }
    if (!halves) {
      next.whole = true
      continue
    }
    out.splice(out.indexOf(next), 1, ...halves)
    used += area(next.region)
  }
  return out
}

function pack(cells, n, limit) {
  cells.sort((a, b) => b.region.box[3] - b.region.box[1] - (a.region.box[3] - a.region.box[1]))
  for (let scale = 1; scale > 0.02; scale *= 0.97) {
    let x = 0,
      y = 0,
      height = 0,
      width = 0
    for (const cell of cells) {
      const { box } = cell.region
      cell.w = Math.max(1, Math.ceil((box[2] - box[0]) * n * scale))
      cell.h = Math.max(1, Math.ceil((box[3] - box[1]) * n * scale))
      if (x + cell.w + 2 * pad > limit) {
        x = 0
        y += height
        height = 0
      }
      cell.x = x + pad
      cell.y = y + pad
      x += cell.w + 2 * pad
      width = Math.max(width, x)
      height = Math.max(height, cell.h + 2 * pad)
    }
    if (width <= limit && y + height <= limit) return
  }
}

// Draw the vertex colours of a few typical surfaces into a small picture and
// carry them over the parts without a surface.
function paintTint(cell, uv, color, facesOf, index, data, list) {
  const near = [...cell.members]
    .map((i) => [distance(data, i, cell.centre), i])
    .sort((a, b) => a[0] - b[0])
    .slice(0, 6)
  const out = new Float32Array(tint * tint * 4)
  const [x0, y0, x1, y1] = cell.region.box
  for (const [, id] of near) {
    const { shift } = list[id]
    for (const j of facesOf[id]) {
      const v = [index[j], index[j + 1], index[j + 2]]
      const px = v.map((i) => ((uv.getX(i) - shift[0] - x0) / (x1 - x0 || 1)) * tint),
        py = v.map((i) => ((uv.getY(i) - shift[1] - y0) / (y1 - y0 || 1)) * tint)
      const add = (x, y, a, b, c, w) => {
        const p = (Math.min(tint - 1, Math.max(0, y)) * tint + Math.min(tint - 1, Math.max(0, x))) * 4
        out[p + 3] += w
        for (let k = 0; k < 3; k++)
          out[p + k] +=
            w *
            (a * color.getComponent(v[0], k) +
              b * color.getComponent(v[1], k) +
              c * color.getComponent(v[2], k))
      }
      // Corners count a little, so a surface narrower than a pixel is not lost.
      for (let k = 0; k < 3; k++)
        add(Math.floor(px[k]), Math.floor(py[k]), +(k === 0), +(k === 1), +(k === 2), 0.01)
      const det = (px[1] - px[0]) * (py[2] - py[0]) - (py[1] - py[0]) * (px[2] - px[0])
      if (!det) continue
      for (let y = Math.max(0, Math.floor(Math.min(...py))); y < Math.min(tint, Math.max(...py)); y++)
        for (
          let x = Math.max(0, Math.floor(Math.min(...px)));
          x < Math.min(tint, Math.max(...px));
          x++
        ) {
          const dx = x + 0.5 - px[0],
            dy = y + 0.5 - py[0]
          const b = (dx * (py[2] - py[0]) - dy * (px[2] - px[0])) / det,
            c = (dy * (px[1] - px[0]) - dx * (py[1] - py[0])) / det
          if (b >= -1e-6 && c >= -1e-6 && b + c <= 1 + 1e-6) add(x, y, 1 - b - c, b, c, 1)
        }
    }
  }
  fill(out, tint)
  return out
}
// Average ever larger squares, then take gaps from the next larger size.
function fill(data, n) {
  for (let i = 0; i < n * n; i++) {
    const w = data[i * 4 + 3]
    if (w) for (let k = 0; k < 3; k++) data[i * 4 + k] /= w
    data[i * 4 + 3] = w ? 1 : 0
  }
  if (n === 1) return
  const m = n / 2,
    small = new Float32Array(m * m * 4)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        j = ((y >> 1) * m + (x >> 1)) * 4
      if (data[i + 3]) for (let k = 0; k < 4; k++) small[j + k] += data[i + k]
    }
  fill(small, m)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4
      if (!data[i + 3]) read(small, m, (x + 0.5) / 2, (y + 0.5) / 2, data, i)
    }
}
function read(data, n, x, y, out, at) {
  x = Math.min(n - 1, Math.max(0, x - 0.5))
  y = Math.min(n - 1, Math.max(0, y - 0.5))
  const left = Math.floor(x),
    top = Math.floor(y),
    fx = x - left,
    fy = y - top
  const a = (top * n + left) * 4,
    b = left < n - 1 ? 4 : 0,
    c = top < n - 1 ? n * 4 : 0
  for (let k = 0; k < 3; k++)
    out[at + k] =
      (data[a + k] * (1 - fx) + data[a + b + k] * fx) * (1 - fy) +
      (data[a + c + k] * (1 - fx) + data[a + b + c + k] * fx) * fy
}

function draw(image, cells, side, tints) {
  const { data, width: n, height: m } = image
  const out = new Uint8ClampedArray(side * side * 4),
    c = [0, 0, 0]
  if (tints) background(out, cells, tints)
  for (const [id, cell] of cells.entries()) {
    const [x0, y0, x1, y1] = cell.region.box
    const sx = (x1 - x0) / cell.w,
      sy = (y1 - y0) / cell.h
    for (let y = -pad; y < cell.h + pad; y++) {
      const ty = Math.min(cell.h, Math.max(0, y + 0.5)) / cell.h
      // The border repeats the edge, so a neighbour cannot show in a smaller mip level.
      const v = (y0 + Math.min(cell.h - 0.5, Math.max(0.5, y + 0.5)) * sy) * m - 0.5
      const v0 = Math.floor(v),
        fy = v - v0
      const r0 = (((v0 % m) + m) % m) * n,
        r1 = ((((v0 + 1) % m) + m) % m) * n
      for (let x = -pad; x < cell.w + pad; x++) {
        const u = (x0 + Math.min(cell.w - 0.5, Math.max(0.5, x + 0.5)) * sx) * n - 0.5
        const u0 = Math.floor(u),
          fx = u - u0
        const c0 = ((u0 % n) + n) % n,
          c1 = (c0 + 1) % n
        const p = (r0 + c0) * 4,
          q = (r0 + c1) * 4,
          r = (r1 + c0) * 4,
          s = (r1 + c1) * 4
        const at = ((cell.y + y) * side + cell.x + x) * 4
        const wp = (1 - fx) * (1 - fy),
          wq = fx * (1 - fy),
          wr = (1 - fx) * fy,
          ws = fx * fy
        if (tints) {
          read(
            tints[id],
            tint,
            (Math.min(cell.w, Math.max(0, x + 0.5)) / cell.w) * tint,
            ty * tint,
            c,
            0,
          )
          for (let k = 0; k < 3; k++)
            out[at + k] = toByte(
              c[k] *
                (linear[data[p + k]] * wp +
                  linear[data[q + k]] * wq +
                  linear[data[r + k]] * wr +
                  linear[data[s + k]] * ws),
            )
          out[at + 3] = data[p + 3] * wp + data[q + 3] * wq + data[r + 3] * wr + data[s + 3] * ws
        } else
          for (let k = 0; k < 4; k++)
            out[at + k] = data[p + k] * wp + data[q + k] * wq + data[r + k] * wr + data[s + k] * ws
      }
    }
  }
  return { data: out, width: side, height: side }
}

const white = (count) => new BufferAttribute(new Float32Array(count * 3).fill(1), 3)
function recoloured(source, color = white(source.attributes.position.count)) {
  const g = new BufferGeometry()
  for (const [key, attribute] of Object.entries(source.attributes)) g.setAttribute(key, attribute)
  g.setAttribute('color', color)
  g.setIndex(source.index)
  g.userData = source.userData
  g.partial = source.partial
  g.boundingBox = source.boundingBox
  g.boundingSphere = source.boundingSphere
  return g
}

// Returns new UVs and images, or nothing when the texture repeats too often to unroll.
function atlas(source, images) {
  const { uv, color } = source.attributes,
    index = source.index.array
  const found = surfaces(uv, index),
    { list, ids } = found
  const parts = regions(list)
  if (parts.some(({ box: b }) => b[2] - b[0] > 4 || b[3] - b[1] > 4)) return
  const n = images.albedo.width
  const limit = Math.min(Math.max(n, 4096), 2 * n)
  const data = describe(uv, color, found)
  // A copy may shrink to about three quarters of its size to make room for more colours.
  const cells = groups(data, list, parts, 1.6 * (limit / n) ** 2)
  pack(cells, n, limit)
  const wanted = new Map(),
    facesOf = {}
  for (const cell of cells) {
    for (const i of cell.members) wanted.set(i, cell)
  }
  for (let j = 0; j < index.length; j += 3) (facesOf[ids[index[j]]] ??= []).push(j)
  const tints = cells.map((cell) => paintTint(cell, uv, color, facesOf, index, data, list))
  const maps = {}
  for (const [name, image] of Object.entries(images))
    maps[name] = draw(image, cells, limit, name === 'albedo' && tints)
  const moved = new Float32Array(uv.count * 2)
  for (let i = 0; i < ids.length; i++) {
    if (ids[i] < 0) continue
    const cell = wanted.get(ids[i]),
      { shift } = list[ids[i]],
      [x0, y0, x1, y1] = cell.region.box
    moved[i * 2] = (cell.x + ((uv.getX(i) - shift[0] - x0) / (x1 - x0 || 1)) * cell.w) / limit
    moved[i * 2 + 1] = (cell.y + ((uv.getY(i) - shift[1] - y0) / (y1 - y0 || 1)) * cell.h) / limit
  }
  return { uv: new BufferAttribute(moved, 2), maps }
}
// Unused space takes the average colour. White there would brighten thin blades from afar.
function background(data, cells, tints) {
  const sum = [0, 0, 0]
  let total = 0
  for (const [i, cell] of cells.entries()) {
    const w = cell.members.length / tints.length
    total += w
    for (let j = 0; j < tints[i].length; j += 4)
      for (let k = 0; k < 3; k++) sum[k] += (w * tints[i][j + k]) / (tint * tint)
  }
  const mean = sum.map((c) => toByte(c / total))
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) data[i + k] = mean[k]
}

// Bark repeats along the trunk, so it takes the average colour instead. The cube
// root is close to how bright a colour looks.
function average(g, faces) {
  const sum = [0, 0, 0],
    { position: p, color } = g.attributes,
    index = g.index.array
  let total = 0
  const e = (a, b, k) => p.getComponent(b, k) - p.getComponent(a, k)
  for (let j = 0; j < index.length; j += 3) {
    const [a, b, c] = [index[j], index[j + 1], index[j + 2]]
    if (!faces(a)) continue
    const area = Math.hypot(
      e(a, b, 1) * e(a, c, 2) - e(a, b, 2) * e(a, c, 1),
      e(a, b, 2) * e(a, c, 0) - e(a, b, 0) * e(a, c, 2),
      e(a, b, 0) * e(a, c, 1) - e(a, b, 1) * e(a, c, 0),
    )
    total += area
    for (let k = 0; k < 3; k++)
      sum[k] +=
        area *
        Math.cbrt(
          Math.max(
            0,
            (color.getComponent(a, k) + color.getComponent(b, k) + color.getComponent(c, k)) / 3,
          ),
        )
  }
  return total ? sum.map((c) => (c / total) ** 3) : [1, 1, 1]
}
function multiplied(image, by) {
  const data = image.data.slice()
  const tables = by.map((c) => Uint8Array.from(linear, (x) => toByte(x * c)))
  for (let i = 0; i < data.length; i += 4)
    for (let k = 0; k < 3; k++) data[i + k] = tables[k][data[i + k]]
  return { ...image, data }
}

function texture(image, like, repeat) {
  const map = new DataTexture(image.data, image.width, image.height)
  for (const key of ['colorSpace', 'magFilter', 'minFilter', 'generateMipmaps', 'anisotropy', 'flipY'])
    if (like[key] !== undefined) map[key] = like[key]
  if (repeat) {
    map.wrapS = like.wrapS
    map.wrapT = like.wrapT
  }
  return map
}
function dressed(material, maps) {
  const copy = material.clone()
  copy.map = maps.albedo
  if (material.normalMap) copy.normalMap = maps.normal
  for (const key of ['roughnessMap', 'metalnessMap', 'aoMap']) if (material[key]) copy[key] = maps.orm
  if (material.emissiveMap && maps.emissive) copy.emissiveMap = maps.emissive
  return copy
}

// The same model with its vertex colours in the textures. The source stays as it is.
export function bakeColours(tree) {
  if (tree.coloursBaked) return tree
  const maps = { ...tree.maps }
  const children = tree.children.map((mesh) => {
    const part = mesh.name === 'leaf' ? 'leaf' : mesh.name === 'bark' ? 'bark' : null
    const g = mesh.geometry
    if (!part || !g?.index?.count || !g.attributes.color || !tree.maps?.[part]?.albedo) return mesh
    const source = tree.maps[part]
    const images = Object.fromEntries(Object.entries(source).map(([name, map]) => [name, map.image]))
    const cut = part === 'leaf' ? segments(g) : g
    const baked = part === 'leaf' && atlas(cut, images)
    const geometry = recoloured(cut)
    if (baked) {
      geometry.setAttribute('uv', baked.uv)
      maps[part] = Object.fromEntries(
        Object.entries(baked.maps).map(([name, image]) => [name, texture(image, source[name])]),
      )
    } else {
      const ends = (i) => part === 'bark' && !!tree.maps.cut && isEndGrain(g, i)
      maps[part] = {
        ...source,
        albedo: texture(
          multiplied(
            images.albedo,
            average(g, (i) => !ends(i)),
          ),
          source.albedo,
          true,
        ),
      }
      if (part === 'bark' && tree.maps.cut)
        maps.cut = {
          ...tree.maps.cut,
          albedo: texture(
            multiplied(tree.maps.cut.albedo.image, average(g, ends)),
            tree.maps.cut.albedo,
            true,
          ),
        }
    }
    const material = mesh.material.map ? dressed(mesh.material, maps[part]) : mesh.material
    const copy = mesh.isSkinnedMesh ? new SkinnedMesh(geometry, material) : new Mesh(geometry, material)
    if (mesh.isSkinnedMesh) copy.bind(mesh.skeleton, mesh.bindMatrix)
    copy.name = mesh.name
    return copy
  })
  return Object.create(tree, {
    maps: { value: maps },
    children: { value: children },
    coloursBaked: { value: true },
  })
}
