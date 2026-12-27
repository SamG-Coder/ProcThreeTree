import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import {
  createTree,
  createMeshLOD,
  grow,
  planForest,
  findSpecies,
  findAssets,
  rules,
} from '../src/index.js'
import { collections } from '../editor/catalog.js'
import { specimenDetail } from '../editor/detail.js'
import { isFarmCrop, hasPatchCards } from '../src/plants/catalog.js'
import { Box3, Vector3 } from 'three'

const crops = findSpecies({ kind: 'crop' })
const digest = (a) => createHash('sha256').update(a).digest('hex')
test('crops have four disjoint collections and edible is independent of type', () => {
  const names = crops.map((s) => s.name)
  assert.deepEqual(Object.keys(collections.crops), names)
  assert.deepEqual(
    ['grains', 'pulses', 'fruiting', 'vegetables'].flatMap((key) => Object.keys(collections[key])),
    names,
  )
  const foods = findAssets('edible').map((s) => s.name)
  for (const name of [...names.filter((n) => n !== 'Fibre Flax'), 'Apple Tree', 'Highbush Blueberry', 'Lingonberry'])
    assert.ok(foods.includes(name))
  for (const name of ['Fibre Flax', 'Mountain Snowberry', 'English Oak', 'River Basalt'])
    assert.ok(!foods.includes(name))
  const query = { kind: 'crop', tags: ['grain', 'edible'], variant: 'ripe' }
  assert.equal(findSpecies(query).length, 8)
  const plan = planForest(query, { count: 35, seed: 2, planes: 'cross' })
  for (const p of plan.models) {
    assert.ok(Object.hasOwn(collections.grains, p.species))
    assert.equal(p.variant, 'ripe')
    assert.equal(p.planes, 'cross')
  }
})
test('crop models have distinct repeatable 3D structures and populated distant cards', () => {
  const structures = new Set(),
    tiles = new Set()
  for (const { name: species, height } of crops) {
    const detail = specimenDetail(species)
    assert.equal(detail, 'closeup')
    const recipe = rules({ species, detail, seed: 132, resolution: 128 })
    const tree = createTree(recipe)
    const mesh = tree.children[1].geometry
    const { position, normal, uv } = mesh.attributes
    assert.ok(tree.bounds.max.y > height * 0.5, species)
    assert.ok(position.array.every(Number.isFinite) && normal.array.every(Number.isFinite))
    assert.ok(uv.array.every((v) => v > 0.5 && v < 1))
    assert.ok(mesh.index.array.every((i) => i < position.count))
    const hash = digest(position.array)
    structures.add(hash)
    assert.equal(hash, digest(grow(recipe).foliage.attributes.position.array))
    const { data, width } = tree.maps.leaf.albedo.image
    for (const quadrant of [0, 1, 2]) {
      let coverage = 0
      for (let j = 0; j < width / 2; j++)
        for (let i = 0; i < width / 2; i++) {
          const k = (j + ((quadrant >> 1) * width) / 2) * width + i + ((quadrant % 2) * width) / 2
          coverage += data[k * 4 + 3] >= 110
        }
      assert.ok(coverage > 35, species + ' tile ' + quadrant)
    }
    tiles.add(digest(data))
    if (isFarmCrop(species)) {
      // Near levels keep solid stems and fruit. Only the last ones are crossed pictures.
      let last = tree.stats.triangles
      for (const factor of [0.3, 0.12, 0.028]) {
        const reduced = createMeshLOD(tree, factor), { triangles, solid } = reduced.stats
        const { position: p, uv: st } = reduced.children[1].geometry.attributes
        assert.ok(solid && triangles > 100 && triangles <= last && triangles < 0.5 * tree.stats.triangles, species + ' ' + triangles)
        assert.equal(reduced.children[1].geometry.index.count, 3 * triangles)
        assert.ok(p.array.every(Number.isFinite) && st.array.every((v) => v > 0.5 && v < 1))
        assert.equal(reduced.children[1].material, tree.children[1].material)
        // The light mesh fills the same space as the full plant.
        const box = new Box3().setFromBufferAttribute(p), size = tree.bounds.getSize(new Vector3())
        for (const side of ['min', 'max'])
          for (const axis of ['x', 'y', 'z'])
            assert.ok(Math.abs(box[side][axis] - tree.bounds[side][axis]) < 0.12 * Math.max(size.x, size.y, size.z), species + ' ' + factor + ' ' + side + axis)
        last = triangles
        reduced.dispose()
      }
    }
    const far = createMeshLOD(tree, isFarmCrop(species) ? 0.01 : 0.12)
    assert.ok(far.stats.triangles <= 6 && !far.stats.solid, species)
    assert.equal(far.children[1].material, tree.children[1].material)
    far.dispose()
    assert.equal(grow({ ...recipe, density: 0 }).foliage.index.count, 0)
    tree.dispose()
  }
  assert.equal(structures.size, crops.length)
  assert.equal(tiles.size, crops.length)
})

test('root crowns stay at the soil line and the same seed produces matching atlas views at both quality settings', () => {
  for (const species of ['Beetroot', 'Onion', 'Carrot', 'Radish']) {
    const p = rules({ species, detail: 'closeup' })
    const { foliage } = grow(p)
    foliage.computeBoundingBox()
    assert.ok(foliage.boundingBox.min.y >= -p.height * 0.02, species)
    assert.ok(foliage.boundingBox.min.y <= 0.001, species)
  }
  for (const species of ['Garden Strawberry', 'Barley', 'Cabbage', 'Pumpkin']) {
    const tiles = ['closeup', 'balanced'].map((detail) => {
      const tree = createTree({ species, seed: 28, resolution: 256, detail })
      const { data, width } = tree.maps.leaf.albedo.image
      const hashes = [0, 1, 2].map((n) => {
        const hash = createHash('sha256')
        for (let y = 3; y < width / 2 - 3; y++) {
          const offset = 4 * ((y + ((n >> 1) * width) / 2) * width + ((n % 2) * width) / 2 + 3)
          hash.update(data.subarray(offset, offset + 4 * (width / 2 - 6)))
        }
        return hash.digest('hex')
      })
      tree.dispose()
      return hashes
    })
    assert.deepEqual(tiles[0], tiles[1], species)
    assert.equal(new Set(tiles[0]).size, 3, species)
  }
})

test('all crop stages meet the soil without hanging blades buried in the ground', () => {
  for (const { name: species, variants } of crops) {
    for (const [i, variant] of variants.entries()) {
      const recipe = rules({
        species,
        detail: 'closeup',
        variant,
        seed: 41 + i,
        density: i === 2 ? 1.35 : 1,
      })
      const { foliage } = grow(recipe)
      foliage.computeBoundingBox()
      const y = foliage.boundingBox.min.y / recipe.height
      // The lower rim of the runner and shaft may overlap the soil slightly.
      assert.ok(y >= -0.03 && y <= 0.005, species + ' ' + variant + ' ' + y)
      foliage.dispose()
    }
  }
})

test('leaf cards keep the crop and its fruit but save triangles', () => {
  for (const species of ['Common Sunflower', 'Watermelon', 'Tomato', 'Carrot', 'Garden Strawberry']) {
    assert.ok(hasPatchCards(species))
    const base = { species, detail: 'closeup', resolution: 256, seed: 7 }
    const full = createTree(base), cards = createTree({ ...base, patchCards: 'on' })
    assert.ok(cards.stats.triangles < 0.6 * full.stats.triangles, species + ' ' + cards.stats.triangles)
    assert.ok(cards.bounds.max.distanceTo(full.bounds.max) < 0.1 * full.bounds.getSize(new Vector3()).length(), species)
    // The leaf picture is a real cutout: clear around the outside, solid inside.
    const { data, width: n } = cards.maps.leaf.albedo.image
    let clear = 0, solid = 0
    for (let y = (3 * n) / 4; y < n; y++)
      for (let x = n / 2; x < (3 * n) / 4; x++) data[4 * (y * n + x) + 3] > 127 ? solid++ : clear++
    assert.ok(clear > 0.1 * (n / 4) ** 2 && solid > 0.05 * (n / 4) ** 2, species + ' ' + clear + ' ' + solid)
    full.dispose()
    cards.dispose()
  }
  // Seedlings and empty beds still work.
  for (const extra of [{ variant: 'young' }, { density: 0 }]) createTree({ species: 'Tomato', detail: 'closeup', patchCards: 'on', resolution: 128, ...extra }).dispose()
})
