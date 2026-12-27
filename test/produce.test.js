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
import { produceGroups } from '../src/nature/produce-catalog.js'
import { nature } from '../src/nature/catalog.js'
import { collections } from '../editor/catalog.js'
import { plantProject, readProject } from '../editor/projects.js'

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
  assert.equal(produceCatalog.length, 29)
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
  assert.deepEqual(groups.flat(), Object.keys(collections.produce))
  assert.deepEqual(groups.flat(), produceCatalog.map((s) => s.name))
  assert.equal(findAssets({ kind: 'produce' }).length, 29)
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
    assert.ok(triangles >= 2000 && triangles <= 12100, name + ' ' + triangles)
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
