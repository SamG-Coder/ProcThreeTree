import assert from 'node:assert/strict'
import test from 'node:test'
import { createMeshLOD, createTree, generateMaps, getLeafTransforms, grow, rules } from '../src/index.js'
import { partKey } from '../editor/parts.js'

const oak = { species: 'English Oak', seed: 21, branches: 6, forks: 3, resolution: 128 }
const tileAt = (uv, i) => Math.floor(2 * uv.getX(i)) + 2 * Math.floor(2 * uv.getY(i))

test('shallow Araucaria crowns replace second-order terminal forks, not the main arms', () => {
  for (const species of ['Monkey Puzzle', 'Norfolk Island Pine']) {
    const full = grow({ ...oak, species })
    const cards = grow({ ...oak, species, branchCards: 'single' })
    assert.ok(cards.wood.index.count < full.wood.index.count, species)
    assert.ok(cards.leaves >= oak.branches, species)
  }
})

function checkOrganCards(recipe, matches) {
  const { data, width } = generateMaps({ branchCards: 'single', resolution: 256, ...recipe }, 'leaf').albedo.image
  const counts = [0, 0]
  for (let y = 0; y < width; y++)
    for (let x = width / 2; x < width; x++) {
      const i = 4 * (y * width + x)
      if (data[i + 3] > 128 && matches(data[i], data[i + 1], data[i + 2])) counts[y < width / 2 ? 0 : 1]++
    }
  assert.ok(counts.every((n) => n > 10), recipe.species)
}

test('summer branch cards include ripe fruit after flowering', () => {
  for (const [species, day] of [['Pagoda Dogwood', 200], ['Serviceberry', 183]])
    checkOrganCards({ species, phenology: { day } }, (r, g, b) => b > g * 1.4)
})

test('close-up Sassafras keeps custom flowers on both branch layouts', () => {
  checkOrganCards({
    species: 'Sassafras', detail: 'closeup', branchCards: 'crossed', seed: 334,
    organ: 'flower', organDensity: 0.8, organColour: '#ff0011',
  }, (r, g) => r > g * 2)
})

test('branch cards replace wood and foliage, retaining the cutout on recipe reload', () => {
  const original = createTree(oak)
  const tree = createTree({ ...oak, branchCards: 'single' })
  const copy = createTree(JSON.parse(JSON.stringify(tree.recipe)))
  assert.ok(tree.children[0].geometry.index.count < original.children[0].geometry.index.count)
  assert.ok(tree.stats.triangles < original.stats.triangles / 2)
  assert.deepEqual(getLeafTransforms(tree), getLeafTransforms(copy))
  const { uv } = tree.children[1].geometry.attributes
  assert.deepEqual(uv.array, copy.children[1].geometry.attributes.uv.array)
  assert.deepEqual(new Set(Array.from({ length: uv.count }, (_, i) => tileAt(uv, i))), new Set([1, 2, 3]))
  const image = tree.maps.leaf.albedo.image
  assert.deepEqual(image.data, copy.maps.leaf.albedo.image.data)
  const alpha = (x, y) => image.data[4 * (y * image.width + x) + 3]
  const side = image.width / 2
  const masks = new Set()
  for (const [x, y] of [[side, 0], [0, side], [side, side]]) {
    assert.ok(alpha(x + side / 2, y) > 109)
    assert.equal(alpha(x + 1, y), 0)
    let mask = ''
    for (let v = 0; v < side; v++)
      for (let u = 0; u < side; u++) mask += alpha(x + u, y + v) > 109 ? '1' : '0'
    masks.add(mask)
  }
  assert.equal(masks.size, 3)
  const edit = rules({ ...tree.recipe, cardLeaves: 9 })
  assert.notEqual(partKey('leaf', edit), partKey('leaf', tree.recipe))
  assert.throws(() => tree.rebuildGeometry(edit), /Material/)
  for (const t of [original, tree, copy]) t.dispose()
})

test('crossed shoots stay paired at the wind pivot and survive LOD thinning', () => {
  for (const species of ['River Red Gum', 'Blue Spruce', 'Staghorn Sumac']) {
    const tree = createTree({ ...oak, species, branchCards: 'crossed', detail: 'closeup' })
    const crown = tree.children[1].geometry
    const { leafFocus, leafRange } = crown.userData
    assert.ok(leafFocus.every(Number.isFinite) && leafFocus[3] > 0)
    assert.equal(leafRange[1], 2 * crown.index.count / tree.stats.leaves)
    assert.ok(leafRange[0] + leafRange[1] <= crown.index.count)
    const lod = createMeshLOD(tree, 0.035)
    for (const model of [tree, lod]) {
      const frames = getLeafTransforms(model)
      const { position, wind, uv } = model.children[1].geometry.attributes
      const stride = position.count / frames.length
      assert.ok(frames.length > 0, species)
      for (let i = 0; i < frames.length; i += 2) {
        const base = stride * i
        assert.equal(frames[i].kind, 'shoot')
        assert.deepEqual(frames[i].position, frames[i + 1].position)
        assert.equal(wind.getX(base), 0)
        assert.equal(wind.getY(base), wind.getY(base + stride))
        assert.notEqual(tileAt(uv, base), tileAt(uv, base + stride))
        for (const [axis, x] of frames[i].position.entries()) {
          const a = position.getComponent(base, axis)
          const b = position.getComponent(base + (model === tree ? 2 : 1), axis)
          assert.ok(Math.abs((a + b) / 2 - x) < 1e-5, species)
        }
      }
    }
    lod.dispose()
    tree.dispose()
  }
})
