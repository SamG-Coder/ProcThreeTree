import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3, RepeatWrapping } from 'three'
import { createTree, createMeshLOD, generateMaps, grow, rules } from '../src/index.js'
import { nature } from '../src/nature/catalog.js'
import { cactusCoat } from '../src/nature/cactus-skin.js'
import { hydrate, partKey, prepare } from '../editor/parts.js'

const cacti = Object.values(nature).filter((m) => m.kind === 'cactus')
const model = (species, options) => grow(rules({ species, ...options })).foliage
const triangles = (g) => g.index.count / 3
// Largest models before the areoles, relief and warping were added (#107).
const before = {
  Saguaro: 15204,
  'Golden Barrel Cactus': 9204,
  'Fishhook Barrel': 12280,
  'Prickly Pear': 37872,
  'Old Man Cactus': 30048,
  'Mammillaria Cushion': 58752,
  'Silver Torch': 37152,
}
const inSkin = (v) => v < 0.875

test('the spines option is off by default, checked and kept for cacti only', () => {
  for (const { name } of cacti) {
    const p = rules({ species: name })
    assert.equal(p.spines, 'mesh', name)
    assert.equal(rules(JSON.parse(JSON.stringify({ ...p, spines: 'texture' }))).spines, 'texture', name)
    assert.throws(() => rules({ species: name, spines: 'none' }), /Invalid spines/)
  }
  for (const species of ['Century Plant', 'English Oak']) {
    const p = rules({ species, spines: 'texture' })
    assert.equal(p.spines, undefined)
  }
  assert.equal(rules({ species: 'Century Plant', weathering: 1 }).weathering, undefined)
  assert.equal(rules({ species: 'Saguaro', weathering: 7 }).weathering, 1)
})

test('spines in the texture save triangles and keep the shape of every cactus', () => {
  for (const { name } of cacti)
    for (const detail of before[name] ? ['balanced', 'closeup'] : ['balanced']) {
      const full = model(name, { detail }),
        plain = model(name, { detail, spines: 'texture' })
      assert.ok(triangles(plain) < triangles(full) * 0.8, `${name} ${detail}: ${triangles(plain)} of ${triangles(full)}`)
      if (detail === 'balanced' && before[name]) assert.ok(triangles(full) <= before[name] * 1.1, name)
      for (const g of [full, plain])
        for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), name)
      // All grids that are left are the same stems, pads and flowers.
      const skin = (g) => {
        const { uv, color } = g.attributes
        const list = []
        for (let i = 0; i < uv.count; i++)
          if (inSkin(uv.getY(i))) list.push(uv.getX(i).toFixed(4), uv.getY(i).toFixed(4), color.getX(i).toFixed(4))
        return list.join()
      }
      assert.equal(skin(plain), skin(full), name)
      full.dispose()
      plain.dispose()
    }
})

// The first grid of a column or barrel is its skin. Return the point on the
// crests nearest to a position, with its texture coordinates.
function crests(g, coat) {
  const [rows, cols] = g.lodGrids
  const { position: p, uv } = g.attributes
  const a = new Vector3(),
    b = new Vector3(),
    near = new Vector3()
  return (point) => {
    let best = { distance: Infinity }
    for (let k = 0; k < coat.ribs; k++)
      for (let j = 0; j < rows; j++) {
        const i = j * (cols + 1) + (k * cols) / coat.ribs,
          n = i + cols + 1
        a.fromBufferAttribute(p, i)
        b.fromBufferAttribute(p, n).sub(a)
        const t = Math.max(0, Math.min(1, near.copy(point).sub(a).dot(b) / b.lengthSq()))
        const distance = near.copy(a).addScaledVector(b, t).distanceTo(point)
        if (distance < best.distance)
          best = { distance, k, u: uv.getX(i) + t * (uv.getX(n) - uv.getX(i)), v: uv.getY(i) }
      }
    return best
  }
}

test('every cluster of 3D spines grows on an areole of the texture', () => {
  for (const species of ['Fishhook Barrel', 'Golden Barrel Cactus', 'Melocactus zehntneri'])
    for (const detail of ['balanced', 'closeup']) {
      const coat = cactusCoat(nature[species])
      const g = model(species, { detail, seed: 77 })
      const { image } = generateMaps({ species, seed: 77, resolution: 512 }, 'leaf').orm
      const n = image.width
      const relief = (u, v) => {
        const x = Math.floor((u - Math.floor(u)) * n),
          y = Math.floor(v * n)
        return image.data[4 * (y * n + x) + 3]
      }
      const nearest = crests(g, coat),
        p = g.attributes.position
      let start = 0,
        spines = 0,
        bump = 0,
        between = 0
      const seen = new Set()
      for (let i = 0; i < g.lodGrids.length; i += 3) {
        const rows = g.lodGrids[i],
          cols = g.lodGrids[i + 1]
        if (rows === 1 && cols === 1) {
          const root = new Vector3().fromBufferAttribute(p, start).add(new Vector3().fromBufferAttribute(p, start + 1)).multiplyScalar(0.5)
          const at = nearest(root)
          // Felt and bristles of the crown do not stand on the ribs.
          if (at.distance < 1e-5) {
            const tier = at.u * coat.period - 0.5 * (at.k % 2)
            assert.ok(Math.abs(tier - Math.round(tier)) < 2e-3, `${species}: ${tier}`)
            spines++
            const key = at.k + ':' + Math.round(tier)
            if (!seen.has(key)) {
              seen.add(key)
              bump += relief(at.u, at.v)
              between += relief(at.u + 0.5 / coat.period, at.v)
            }
          }
        }
        start += (rows + 1) * (cols + 1)
      }
      assert.ok(spines > 500, `${species}: ${spines}`)
      assert.ok(bump / seen.size > between / seen.size + 15, `${species}: ${bump / seen.size} ${between / seen.size}`)
      g.dispose()
    }
})

test('the skin repeats without a seam and is the same every time', () => {
  for (const [species, spines] of [
    ['Saguaro', 'mesh'],
    ['Saguaro', 'texture'],
    ['Prickly Pear', 'texture'],
  ]) {
    const recipe = { species, spines, resolution: 512 }
    const a = generateMaps(recipe, 'leaf'),
      b = generateMaps(recipe, 'leaf')
    for (const key of ['albedo', 'normal', 'orm']) {
      assert.equal(a[key].wrapS, RepeatWrapping)
      assert.deepEqual(a[key].image.data, b[key].image.data)
    }
    const { data, width: n } = a.albedo.image
    const step = (i, j) => Math.abs(data[4 * i] - data[4 * j]) + Math.abs(data[4 * i + 1] - data[4 * j + 1])
    // The last column meets the first across a row of areoles. Every other row
    // of areoles changes as much from one column to the next.
    const rows = n * 0.875,
      { period } = cactusCoat(nature[species])
    let seam = 0,
      inside = 0
    for (let y = 0; y < rows; y++) {
      seam += step(y * n, y * n + n - 1)
      for (let j = 1; j < period; j++) {
        const x = Math.round((j * n) / period)
        inside += step(y * n + x, y * n + x - 1) / (period - 1)
      }
    }
    assert.ok(seam < inside * 1.25, `${species} along: ${seam} ${inside}`)
    // Around it the texture continues past both edges of the stem. Compare the
    // same angle at the two ends, 0.96 of the skin apart.
    let round = 0,
      other = 0
    for (let x = 0; x < n; x++) {
      const y = Math.round(0.02 * rows)
      const far = Math.round(0.98 * rows)
      round += step(y * n + x, far * n + x)
      other += step(y * n + x, Math.round(0.4 * rows) * n + x)
    }
    assert.ok(round < other * 0.75, `${species} around: ${round} ${other}`)
  }
  const one = generateMaps({ species: 'Saguaro', seed: 5, resolution: 128 }, 'leaf').albedo.image.data
  const two = generateMaps({ species: 'Saguaro', seed: 6, resolution: 128 }, 'leaf').albedo.image.data
  assert.notDeepEqual(one, two)
})

test('weathering turns the foot to cork and the option reaches the maps', () => {
  const foot = (weathering) => {
    const g = model('Saguaro', { weathering })
    const { color } = g.attributes
    // The first ring of the trunk: green held against red.
    let ratio = 0
    for (let i = 0; i < g.lodGrids[1]; i++) ratio += color.getY(i) / color.getX(i) / g.lodGrids[1]
    g.dispose()
    return ratio
  }
  assert.ok(foot(0) > 1.3)
  assert.ok(foot(0.4) < foot(0) * 0.6)
  const recipe = rules({ species: 'Saguaro', resolution: 128 })
  for (const change of [{ spines: 'texture' }, { weathering: 0.9 }, { leaf: '#446633' }])
    for (const part of ['geometry', 'leaf'])
      assert.notEqual(partKey(part, { ...recipe, ...change }), partKey(part, recipe), JSON.stringify(change))
  const tree = createTree(recipe)
  assert.throws(() => tree.rebuildGeometry({ spines: 'texture' }), /new tree/)
  tree.dispose()
  // Maps made in a worker still repeat along the stem.
  const { data } = prepare('leaf', recipe)
  assert.equal(hydrate('leaf', recipe, data).albedo.wrapS, RepeatWrapping)
  const oak = rules({ species: 'English Oak', resolution: 128 })
  assert.notEqual(hydrate('leaf', oak, prepare('leaf', oak).data).albedo.wrapS, RepeatWrapping)
})

test('lower mesh levels keep whole, valid stems with either kind of spines', () => {
  for (const species of ['Saguaro', 'Golden Barrel Cactus', 'Bunny Ears Cactus', 'Lava Cactus'])
    for (const spines of ['mesh', 'texture']) {
      const tree = createTree({ species, spines, resolution: 128 })
      let last = tree.stats.triangles
      for (const factor of [0.5, 0.12, 0.03]) {
        const level = createMeshLOD(tree, factor)
        const g = level.children[1].geometry
        const count = triangles(g)
        assert.ok(count > 0 && count <= last, `${species} ${spines} ${factor}: ${count}`)
        last = count
        for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), species)
        for (const i of g.index.array) assert.ok(i < g.attributes.position.count)
        g.computeBoundingBox()
        const high = g.boundingBox.max.y - g.boundingBox.min.y
        assert.ok(high > tree.recipe.height * 0.75 && high < tree.recipe.height * 1.05, `${species}: ${high}`)
      }
      tree.dispose()
    }
})

test('every language names the control', () => {
  const read = (l) => JSON.parse(readFileSync(new URL(`../editor/locales/${l}.json`, import.meta.url)))
  assert.equal(read('en-US')['ui.spines'], 'Spines')
  for (const l of ['de-DE', 'fr-FR', 'ja-JP', 'zh-CN', 'uk-UA']) assert.notEqual(read(l)['ui.spines'], 'Spines')
})
