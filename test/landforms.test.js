import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createMeshLOD,
  createRock,
  findAssets,
  generateMaps,
  grow,
  landformPresets,
  landformShapes,
  landformStones,
  landformStructures,
  plantLimits,
  planTreeLODs,
  rules,
} from '../src/index.js'
import { landformCatalog } from '../src/catalog.js'

// Every edge of a solid belongs to exactly two triangles that run along it in opposite directions.
function openEdges(g) {
  const p = g.attributes.position.array,
    ids = new Map(),
    corner = new Int32Array(p.length / 3)
  for (let i = 0; i < corner.length; i++) {
    const key = p[i * 3] + ',' + p[i * 3 + 1] + ',' + p[i * 3 + 2]
    if (!ids.has(key)) ids.set(key, ids.size)
    corner[i] = ids.get(key)
  }
  const edges = new Map(),
    index = g.index.array
  for (let j = 0; j < index.length; j += 3)
    for (let k = 0; k < 3; k++) {
      const a = corner[index[j + k]],
        b = corner[index[j + ((k + 1) % 3)]]
      // Two corners can share a place where the surface passes exactly through the grid.
      if (a === b) continue
      const key = Math.min(a, b) + ':' + Math.max(a, b)
      edges.set(key, (edges.get(key) ?? 0) + (a < b ? 1 : -1))
    }
  return [...edges.values()].filter(Boolean).length
}
const solid = (input) => grow({ ...input }).wood

test('all formations are closed solids of the right size that stand on the ground', () => {
  assert.equal(landformCatalog.length, 13)
  for (const { name, id } of landformCatalog) {
    const g = solid({ species: name }),
      { height } = landformPresets[name]
    g.computeBoundingBox()
    assert.equal(openEdges(g), 0, name)
    assert.ok(Math.abs(g.boundingBox.max.y - height) < 1e-3, name + ' ' + g.boundingBox.max.y)
    assert.ok(g.boundingBox.min.y > -1e-6 && g.boundingBox.min.y < height * 0.03, name)
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), name)
    for (let i = 0; i < g.attributes.normal.count; i += 11)
      assert.ok(
        Math.abs(Math.hypot(...[0, 1, 2].map((k) => g.attributes.normal.getComponent(i, k))) - 1) < 1e-3,
      )
    assert.ok(id >= 2277)
  }
  assert.equal(findAssets({ tags: ['landform'] }).length, 13)
})

test('every base shape accepts every rock type and stone', () => {
  for (const [i, formation] of landformShapes.entries())
    for (const structure of landformStructures) {
      const g = solid({
        species: 'Natural Arch',
        formation,
        structure,
        stone: landformStones[i % landformStones.length],
        rubble: 0.2,
      })
      assert.ok(g.index.count / 3 > 2000, formation + ' ' + structure)
      assert.equal(openEdges(g), 0, formation + ' ' + structure)
    }
})

test('the texture keeps its size in metres and repeats without a seam', () => {
  const scale = (height) => {
    const g = solid({ species: 'Sandstone Butte', height }),
      { position: p, uv } = g.attributes,
      i = g.index.array
    let metres = 0,
      turns = 0
    for (let j = 0; j < 3000; j += 3) {
      metres += Math.hypot(
        p.getX(i[j]) - p.getX(i[j + 1]),
        p.getY(i[j]) - p.getY(i[j + 1]),
        p.getZ(i[j]) - p.getZ(i[j + 1]),
      )
      turns += Math.hypot(uv.getX(i[j]) - uv.getX(i[j + 1]), uv.getY(i[j]) - uv.getY(i[j + 1]))
    }
    return metres / turns
  }
  assert.ok(
    Math.abs(scale(20) / scale(40) - 1) < 0.02,
    'A taller rock repeats the texture instead of stretching it',
  )
  for (const stone of landformStones) {
    const { image } = generateMaps({ species: 'Natural Arch', stone, resolution: 128 }, 'bark').albedo,
      n = 128
    const step = (a, b) =>
      [0, 1, 2].reduce((s, k) => s + Math.abs(image.data[a * 4 + k] - image.data[b * 4 + k]), 0)
    let inside = 0,
      across = 0
    for (let y = 0; y < n; y++) {
      across += step(y * n, y * n + n - 1) + step(y, (n - 1) * n + y)
      inside += step(y * n + 60, y * n + 61) + step(60 * n + y, 61 * n + y)
    }
    assert.ok(across < inside * 1.7 + 200, stone + ' has a seam: ' + across + ' ' + inside)
  }
})

test('levels match their plan, stay closed and keep the outline', () => {
  const rock = createRock({ species: 'Natural Arch', resolution: 128 })
  const plan = planTreeLODs(rock, { system: 'none', count: 4, profile: 'game' })
  for (const level of plan.levels) {
    const model = createMeshLOD(rock, level.factor)
    assert.equal(model.stats.triangles, level.triangles)
    assert.equal(openEdges(model.children[0].geometry), 0)
    const box = model.children[0].geometry
    box.computeBoundingBox()
    assert.ok(Math.abs(box.boundingBox.max.y - 9) < 1e-3)
    assert.ok(Math.abs(box.boundingBox.max.x / rock.bounds.max.x - 1) < 0.12)
    model.dispose()
  }
  rock.dispose()
})

test('recipes check their values and a stone brings its colours', () => {
  const basalt = rules({ species: 'Natural Arch', stone: 'basalt' })
  assert.equal(basalt.matrix, '#45484d')
  assert.equal(rules({ species: 'Natural Arch', stone: 'basalt', matrix: '#123456' }).matrix, '#123456')
  assert.deepEqual(rules(basalt), basalt)
  assert.throws(() => rules({ species: 'Natural Arch', formation: 'pyramid' }))
  assert.throws(() => rules({ species: 'Natural Arch', stone: 'cheese' }))
  assert.equal(rules({ species: 'Natural Arch', height: 500 }).height, 60)
  assert.deepEqual(plantLimits('Natural Arch', 'height'), [1, 60])
  assert.deepEqual(plantLimits('Granite Boulder', 'height'), [0.005, 12])
  const same = (seed) => [
    ...solid({ species: 'Slate Crag', seed }).attributes.position.array.slice(0, 300),
  ]
  assert.deepEqual(same(5), same(5))
  assert.notDeepEqual(same(5), same(6))
})
