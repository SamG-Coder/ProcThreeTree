import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assetCatalog,
  findAssets,
  findProduce,
  generateMaps,
  grow,
  planTreeLODs,
  produceCatalog,
  rules,
  sceneryCatalog,
} from '../src/index.js'
import { cells } from '../src/nature/produce.js'
import { figure, kernel, kernelPlace, kernelRows } from '../src/nature/produce-shape.js'
import { produceCuts, produceGroups, produceLimits, produceSettings } from '../src/nature/produce-catalog.js'
import { nature } from '../src/nature/catalog.js'
import { collections } from '../editor/catalog.js'
import { plantProject, readProject } from '../editor/projects.js'
import { partKey } from '../editor/parts.js'

const build = (species, input) => grow(rules({ species, ...input })).foliage

// Joins the vertices that share a place, then counts edges walked in one direction only.
function shell(g) {
  const p = g.attributes.position.array
  const grid = new Map(),
    ids = []
  const cell = (i, shift) =>
    [0, 1, 2].map((c) => Math.floor(p[i * 3 + c] / 2e-6 + ((shift >> c) & 1 ? 0.5 : -0.5))).join()
  for (let i = 0; i < p.length / 3; i++) {
    const near = Array.from({ length: 8 }, (_, s) => cell(i, s))
    ids[i] = near.map((k) => grid.get(k)).find((id) => id !== undefined) ?? i
    for (const k of near) if (!grid.has(k)) grid.set(k, ids[i])
  }
  const edges = new Map()
  let volume = 0
  for (let i = 0; i < g.index.count; i += 3) {
    const v = [0, 1, 2].map((c) => g.index.array[i + c])
    const [a, b, c] = v.map((k) => p.subarray(k * 3, k * 3 + 3))
    volume +=
      (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
    const t = v.map((k) => ids[k])
    if (new Set(t).size < 3) continue
    for (let c = 0; c < 3; c++) {
      const from = t[c],
        to = t[(c + 1) % 3],
        way = from < to ? 1 : -1
      const key = Math.min(from, to) + ':' + Math.max(from, to)
      edges.set(key, (edges.get(key) ?? 0) + way)
    }
  }
  return { open: [...edges.values()].filter(Boolean).length, volume }
}

test('produce has its own kind, groups and stable IDs', () => {
  assert.equal(produceCatalog.length, 40)
  assert.deepEqual(
    produceCatalog.map((s) => s.id),
    produceCatalog.map((_, i) => 2237 + i),
  )
  for (const s of produceCatalog) {
    assert.equal(assetCatalog[s.id].name, s.name)
    assert.equal(s.kind, 'produce')
    assert.ok(s.botanicalName && s.regions.length && s.tags.includes('edible'), s.name)
    assert.deepEqual(s.variants, ['natural', 'young', 'aged'])
  }
  const groups = Object.keys(produceGroups).map((k) => Object.keys(collections[k]))
  assert.deepEqual(Object.keys(collections.produce).sort(), groups.flat().sort())
  // Later additions follow the first 29 in the catalogue and join their groups.
  assert.deepEqual(groups.flat().sort(), produceCatalog.map((s) => s.name).sort())
  assert.equal(produceCatalog[28].name, 'Broccoli Head')
  assert.equal(findAssets({ kind: 'produce' }).length, 40)
  assert.equal(findProduce({ tags: ['citrus'] }).length, 3)
  assert.equal(sceneryCatalog.length, 54)
})

test('every piece is a closed grounded mesh of real size with reduced levels', () => {
  for (const { name, height } of produceCatalog) {
    const recipe = rules({ species: name })
    assert.deepEqual(rules(readProject(plantProject(recipe))), recipe)
    const { wood, foliage } = grow(recipe)
    const { position, normal } = foliage.attributes
    for (const a of Object.values(foliage.attributes)) assert.ok(a.array.every(Number.isFinite), name)
    for (let i = 0; i < normal.array.length; i += 3)
      assert.ok(Math.abs(Math.hypot(...normal.array.subarray(i, i + 3)) - 1) < 0.01, name + ' normal')
    foliage.computeBoundingBox()
    const { min, max } = foliage.boundingBox
    assert.ok(Math.abs(min.y) < 1e-6 && Math.abs(max.y - height) < 1e-5, name)
    const span = Math.max(max.x - min.x, max.z - min.z)
    assert.ok(span > 0.03 && span < 0.4, name + ' ' + span)
    // It lies on more than one point, spread around its middle.
    let left = Infinity,
      right = -Infinity
    for (let i = 0; i < position.count; i++)
      if (position.getY(i) < height * 0.03) {
        left = Math.min(left, position.getX(i))
        right = Math.max(right, position.getX(i))
      }
    assert.ok(right - left > span * 0.05, name + ' balances on a point')
    const { open, volume } = shell(foliage)
    assert.equal(open, 0, name + ' is open')
    assert.ok(volume > 0, name + ' faces inward')
    const triangles = foliage.index.count / 3
    assert.ok(triangles >= 2000 && triangles <= (name.endsWith('Bunch') ? 24000 : 16100), name + ' ' + triangles)
    const model = { recipe, stats: { triangles, leaves: 1 }, children: [{ geometry: wood }, { geometry: foliage }] }
    const [game, mobile] = ['game', 'mobile'].map((profile) => planTreeLODs(model, { profile }).levels)
    assert.ok(game[0].triangles < triangles / 2, name)
    assert.ok(mobile[0].triangles < game[0].triangles && mobile[0].triangles >= 200, name)
    assert.ok(mobile.at(-1).triangles > 0, name)
  }
})

test('a seed repeats a piece and another seed changes it', () => {
  for (const { name } of produceCatalog) {
    const [a, again, b] = [3, 3, 4].map((seed) => Buffer.from(build(name, { seed }).attributes.position.array.buffer))
    assert.ok(a.equals(again), name)
    assert.ok(!a.equals(b), name)
  }
})

test('skins close around the fruit and follow seed and condition', () => {
  const n = 256
  for (const { name } of produceCatalog) {
    const paint = (input) => generateMaps(rules({ species: name, resolution: n, ...input }), 'leaf')
    const maps = paint()
    const { data } = maps.albedo.image
    const [u, v, wide, tall] = cells(nature[name].form).skin.map((k) => Math.round(k * n))
    // The margin beside the skin holds the texels from its far side.
    for (let y = v; y < v + tall; y += 5)
      for (const [x, twin] of [
        [u - 1, u + wide - 1],
        [u + wide, u],
      ])
        for (let c = 0; c < 3; c++)
          assert.ok(Math.abs(data[(y * n + x) * 4 + c] - data[(y * n + twin) * 4 + c]) <= 2, name + ' has a seam')
    const same = (other) => Buffer.from(data).equals(Buffer.from(other.albedo.image.data))
    assert.ok(same(paint()), name)
    for (const input of [{ seed: 9 }, { variant: 'young' }, { variant: 'aged' }])
      assert.ok(!same(paint(input)), name + ' ' + JSON.stringify(input))
  }
})

// Every setting of a piece at both ends of its range.
const ends = (name) =>
  Object.keys(produceSettings(nature[name].form))
    .filter((k) => produceLimits[k] && !k.startsWith('cut'))
    .flatMap((k) => produceLimits[k].map((v) => ({ [k]: v })))

test('stalks run smoothly from the fruit to their end', () => {
  // A new number for every ring once folded the stalks of these three.
  for (const name of ['Aubergine Fruit', 'Cucumber Fruit', 'Courgette Fruit'])
    for (const seed of [1, 2, 3, 4, 5]) {
      const g = build(name, { seed }),
        { array } = g.attributes.position
      // The stalk is the last piece of all three.
      const [rows, cols] = g.lodGrids.slice(-3),
        start = array.length / 3 - (rows + 1) * (cols + 1)
      const rings = Array.from({ length: rows + 1 }, (_, j) => {
        const c = [0, 0, 0]
        for (let i = 0; i < cols; i++) for (let k = 0; k < 3; k++) c[k] += array[(start + j * (cols + 1) + i) * 3 + k] / cols
        return c
      })
      for (let j = 2; j < rows; j++) {
        const [a, b, c] = [rings[j - 2], rings[j - 1], rings[j]]
        const p = b.map((x, k) => x - a[k]),
          q = c.map((x, k) => x - b[k])
        const l = Math.hypot(...p) * Math.hypot(...q)
        if (l < 1e-7) continue
        assert.ok(p.reduce((s, x, k) => s + x * q[k], 0) / l > 0.8, `${name} ${seed} turns at ring ${j}`)
      }
    }
})

test('every setting keeps the mesh closed and on the ground', () => {
  for (const { name } of produceCatalog)
    for (const input of ends(name)) {
      const g = build(name, input),
        label = name + JSON.stringify(input)
      assert.ok(g.attributes.position.array.every(Number.isFinite), label)
      g.computeBoundingBox()
      assert.ok(Math.abs(g.boundingBox.min.y) < 1e-6, label)
      const { open, volume } = shell(g)
      assert.equal(open, 0, label + ' is open')
      assert.ok(volume > 0, label)
    }
})

test('length and thickness change one side and leave the other', () => {
  const size = (input) => {
    const g = build('Cucumber Fruit', { stem: 0, bow: 0, ...input })
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    return [Math.max(max.x - min.x, max.z - min.z), max.y - min.y]
  }
  const [long, high] = size({}),
    [longer, same] = size({ length: 1.5 }),
    [steady, thick] = size({ girth: 1.5 })
  assert.ok(longer / long > 1.4 && Math.abs(same / high - 1) < 0.08, `${longer / long} ${same / high}`)
  assert.ok(thick / high > 1.4 && Math.abs(steady / long - 1) < 0.08, `${thick / high} ${steady / long}`)
})

test('a knife leaves closed pieces with flesh of their own', () => {
  for (const { name } of produceCatalog) {
    if (!('produceCut' in produceSettings(nature[name].form))) continue
    const whole = shell(build(name)).volume
    for (const produceCut of produceCuts.slice(1)) {
      const input = { produceCut },
        label = name + ' ' + produceCut
      const recipe = rules({ species: name, ...input })
      assert.deepEqual(rules(readProject(plantProject(recipe))), recipe)
      const g = build(name, input)
      assert.ok(g.attributes.position.array.every(Number.isFinite), label)
      const { open, volume } = shell(g)
      assert.equal(open, 0, label + ' is open')
      assert.ok(volume > 0 && volume < whole * 0.92, `${label} ${volume / whole}`)
      // The flesh has a cell in the texture, and some of the mesh uses it.
      const [u, v, w, h] = cells(nature[name].form, true).flesh,
        uv = g.attributes.uv.array
      let used = 0
      for (let i = 0; i < uv.length; i += 2)
        if (uv[i] >= u - 1e-6 && uv[i] <= u + w + 1e-6 && uv[i + 1] >= v - 1e-6 && uv[i + 1] <= v + h + 1e-6) used++
      assert.ok(used > 50, label + ' has no flesh')
      const { data } = generateMaps(rules({ species: name, resolution: 128, ...input }), 'leaf').albedo.image
      for (let i = 3; i < data.length; i += 4) assert.equal(data[i], 255, label)
    }
  }
})

test('ageing and dirt change the skin step by step', () => {
  const mean = (name, input) => {
    const { data } = generateMaps(rules({ species: name, resolution: 128, ...input }), 'leaf').albedo.image
    let sum = 0
    for (let i = 0; i < data.length / 2; i += 4) sum += data[i] + data[i + 1] + data[i + 2]
    return (sum / data.length) * 2
  }
  for (const name of ['Apple Fruit', 'Banana Hand', 'Pear Fruit']) {
    const steps = [0, 0.5, 1].map((ageing) => mean(name, { ageing }))
    assert.ok(steps[0] > steps[1] && steps[1] > steps[2], name + ' ' + steps)
  }
  for (const name of ['Potato Tuber', 'Carrot Root']) {
    const steps = [0, 0.5, 1].map((dirt) => mean(name, { dirt }))
    assert.ok(steps[0] > steps[1] && steps[1] > steps[2], name + ' ' + steps)
  }
  // Each setting rebuilds the parts that show it, and dirt leaves the mesh alone.
  const plain = rules({ species: 'Carrot Root' })
  for (const [key, value] of Object.entries({ ageing: 1, dirt: 1, length: 1.4, hairs: 2, produceCut: 'half' })) {
    const other = { ...plain, [key]: value }
    assert.equal(partKey('geometry', plain) !== partKey('geometry', other), key !== 'dirt', key)
    assert.equal(partKey('leaf', plain) !== partKey('leaf', other), key !== 'hairs', key)
  }
})

test('raised kernels of maize sit on their own picture', () => {
  for (const seed of [1, 7]) {
    const f = figure(rules({ species: 'Maize Cob', seed }))
    for (let i = 0; i < kernelRows; i++)
      for (let j = 6; j < 30; j += 3)
        for (const [x, y] of [
          [0, 0],
          [0.6, -0.4],
          [-0.5, 0.5],
        ]) {
          const [u, t] = kernelPlace(f, i, j, x, y)
          if (t < 0.12 || t > 0.88) continue
          const at = kernel(f, u, t)
          assert.ok(Math.hypot(at.x - x, at.y - y) < 0.06, `${i} ${j} ${x} ${y}: ${at.x} ${at.y}`)
        }
  }
})
