import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createMeshLOD, createTree } from '../src/index.js'
import { bakeColours } from '../editor/colour-bake.js'
import { visibleGeometry } from '../editor/model-export.js'
import { colourError, surfaceColours } from './surface-colours.js'

const hash = (a) =>
  createHash('sha256')
    .update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
    .digest('hex')
const mesh = (tree, name) => tree.children.find((m) => m.name === name)
function errors(tree, part = 'leaf') {
  const baked = bakeColours(tree)
  const { geometry } = mesh(tree, part),
    { image } = tree.maps[part].albedo
  const want = surfaceColours(geometry, image, true)
  const after = mesh(baked, part).geometry
  assert.equal(after.index.count, geometry.index.count)
  assert.ok(after.attributes.uv.array.every(Number.isFinite))
  return {
    baked,
    before: colourError(want, surfaceColours(geometry, image)),
    after: colourError(want, surfaceColours(after, baked.maps[part].albedo.image)),
  }
}

// One of each kind that reads as white without its vertex colours, among them
// a skin that repeats along the stem and a leaf pattern drawn in the vertices.
for (const [species, limit] of [
  ['Blanket Grass', 6],
  ['Yellow Flag Iris', 6],
  ['Bell Pepper', 6],
  ['Sensitive Fern', 6],
  ['Mexican Snowball', 6],
  ['Nerve Plant', 6],
  ['Red Sea Fan', 8],
  ['Kuma Bamboo', 9],
  ['Prickly Pear', 9],
  ['Peruvian Apple Cactus', 12],
])
  test(`${species} keeps its colours in the texture alone, at every level`, () => {
    const tree = createTree({ species, detail: 'closeup', resolution: 256 })
    const { attributes } = mesh(tree, 'leaf').geometry
    const source = [attributes.uv, attributes.color, tree.maps.leaf.albedo.image.data].map((a) =>
      hash(a.array ?? a),
    )
    const { baked, before, after } = errors(tree)
    assert.ok(after < limit && after < before / 2, `${species}: ${before} to ${after}`)
    for (const map of Object.values(baked.maps.leaf))
      assert.equal(map.image.width, baked.maps.leaf.albedo.image.width)
    assert.ok(mesh(baked, 'leaf').geometry.attributes.color.array.every((x) => x === 1))
    assert.equal(bakeColours(baked), baked)
    const lod = createMeshLOD(tree, 0.3)
    const far = errors(lod)
    assert.ok(far.after < limit * 1.5, `${species} level: ${far.before} to ${far.after}`)
    assert.deepEqual(
      [attributes.uv, attributes.color, tree.maps.leaf.albedo.image.data].map((a) => hash(a.array ?? a)),
      source,
      'The bake changed the plant',
    )
    lod.dispose()
    tree.dispose()
  })

test('bark takes the average colour and keeps its repeating UVs', () => {
  for (const species of ['English Oak', 'Red Sandstone']) {
    const tree = createTree({ species, resolution: 128 })
    const { baked, before, after } = errors(tree, 'bark')
    // Sandstone is hardly tinted, so its average can only stay close.
    assert.ok(after < Math.max(before, 6), `${species}: ${before} to ${after}`)
    assert.equal(mesh(baked, 'bark').geometry.attributes.uv, mesh(tree, 'bark').geometry.attributes.uv)
    assert.equal(baked.maps.bark.albedo.wrapS, tree.maps.bark.albedo.wrapS)
    tree.dispose()
  }
})

test('a cut repeating skin keeps its shape', () => {
  const tree = createTree({ species: 'Saguaro', detail: 'closeup', resolution: 128 })
  const a = visibleGeometry(mesh(tree, 'leaf').geometry),
    b = visibleGeometry(mesh(bakeColours(tree), 'leaf').geometry)
  for (let i = 0; i < a.index.count; i += 7)
    for (const key of ['position', 'normal'])
      for (let k = 0; k < 3; k++)
        assert.equal(
          b.attributes[key].getComponent(b.index.getX(i), k),
          a.attributes[key].getComponent(a.index.getX(i), k),
        )
  tree.dispose()
})
