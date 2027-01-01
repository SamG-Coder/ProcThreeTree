import test from 'node:test'
import assert from 'node:assert/strict'
import {
  canCluster,
  createMeshLOD,
  createTree,
  createTreeLODChain,
  createTreeRig,
  lodSource,
  planTreeLODs,
  withLeafClusters,
} from '../src/index.js'
import { enginePack } from '../editor/engine-pack.js'
import { bakeColours } from '../editor/colour-bake.js'

const options = { foliage: 'clusters', system: 'none', count: 4 }
const size = (g) => {
  // Longest side of every leaf quad, in metres.
  const p = g.attributes.position,
    sides = []
  for (let i = 0; i < p.count; i += 4)
    sides.push(
      Math.hypot(p.getX(i) - p.getX(i + 2), p.getY(i) - p.getY(i + 2), p.getZ(i) - p.getZ(i + 2)),
    )
  return sides
}

test('clusters keep the planned triangles and show leaves in their real size', () => {
  const tree = createTree({ species: 'English Oak', seed: 42, resolution: 256 })
  const plain = planTreeLODs(tree, { ...options, foliage: 'leaves' }),
    plan = planTreeLODs(tree, options)
  assert.equal(plain.foliage, undefined)
  assert.equal(plan.foliage, 'clusters')
  assert.equal(plan.levels[0].clusters, undefined)
  const source = lodSource(tree, plan)
  assert.equal(lodSource(tree, plain), tree)
  assert.equal(lodSource(tree, plan), source, 'Baked once')
  for (const [i, level] of plan.levels.entries()) {
    assert.ok(Math.abs(level.triangles / plain.levels[i].triangles - 1) < 0.01)
    if (!level.clusters) continue
    const model = createMeshLOD(source, level.factor),
      g = model.children[1].geometry
    assert.equal(model.stats.triangles, level.triangles)
    assert.equal(g.index.count, 6 * level.clusters)
    for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite))
    assert.ok(Math.max(...g.index.array.subarray(0, 60000)) < g.attributes.position.count)
    // Cards only use the pictures, in the right half of the texture.
    for (let k = 0; k < g.attributes.uv.count; k++)
      assert.ok(g.attributes.uv.getX(k) >= 0.5 && g.attributes.uv.getX(k) <= 1)
    // No card is far larger than its picture, so no leaf is far larger than on the tree.
    const largest = Math.max(...source.leafClusters.pictures.map((p) => Math.hypot(...p.size)))
    assert.ok(Math.max(...size(g)) <= largest * 1.91)
    model.dispose()
  }
  assert.ok(plan.levels.some((l) => l.clusters))
  tree.dispose()
})

test('the pictures lie beside the unchanged leaf texture with complete mip levels', () => {
  const tree = createTree({ species: 'Silver Birch', resolution: 256 }),
    { maps } = withLeafClusters(tree)
  const before = tree.maps.leaf.albedo.image,
    { image, mipmaps } = maps.leaf.albedo
  assert.deepEqual([image.width, image.height], [2 * before.width, before.height])
  for (let y = 0; y < before.height; y += 17)
    assert.deepEqual(
      image.data.slice(y * image.width * 4, y * image.width * 4 + before.width * 4),
      before.data.slice(y * before.width * 4, (y + 1) * before.width * 4),
    )
  for (const [i, m] of mipmaps.entries()) {
    assert.deepEqual(
      [m.width, m.height],
      [Math.max(1, image.width >> i), Math.max(1, image.height >> i)],
    )
    assert.equal(m.data.length, m.width * m.height * 4)
  }
  assert.deepEqual([mipmaps.at(-1).width, mipmaps.at(-1).height], [1, 1])
  // Each picture is partly leaves and partly open.
  const n = before.width
  for (let tile = 0; tile < 4; tile++) {
    let open = 0
    for (let y = 0; y < n / 2; y++)
      for (let x = 0; x < n / 2; x++)
        if (
          image.data[((((tile >> 1) * n) / 2 + y) * 2 * n + n + ((tile & 1) * n) / 2 + x) * 4 + 3] < 110
        )
          open++
    assert.ok(open > 0.3 * (n / 2) ** 2 && open < 0.95 * (n / 2) ** 2, `Picture ${tile}`)
  }
  tree.dispose()
})

test('conifers, palms, willows, grasses and bare trees keep their own reduction', () => {
  for (const props of [
    { species: 'Scots Pine' },
    { species: 'Coconut Palm' },
    { species: 'Weeping Willow' },
    { species: 'Blanket Grass' },
    { species: 'English Oak', density: 0 },
    { species: 'English Oak', branchCards: 'crossed' },
  ]) {
    const tree = createTree({ ...props, resolution: 128 })
    assert.equal(canCluster(tree), false, props.species)
    assert.equal(withLeafClusters(tree), tree)
    assert.deepEqual(planTreeLODs(tree, options), planTreeLODs(tree, { ...options, foliage: 'leaves' }))
    tree.dispose()
  }
  assert.throws(() => planTreeLODs({}, { foliage: 'twigs' }), /leaves or clusters/)
})

test('flowers among leaves stay flowers', () => {
  const tree = createTree({ species: 'Southern Magnolia', resolution: 128 })
  const plan = planTreeLODs(tree, options),
    level = plan.levels.at(-1)
  const model = createMeshLOD(lodSource(tree, plan), level.factor),
    { uv } = model.children[1].geometry.attributes
  let single = 0
  for (let i = 0; i < uv.count; i++) if (uv.getX(i) < 0.5) single++
  assert.ok(single > 0 && single < uv.count / 2)
  model.dispose()
  tree.dispose()
})

test('engine files, skeletons, chains and baked colours accept clusters', () => {
  const tree = createTree({ species: 'English Oak', resolution: 128 })
  const plan = planTreeLODs(tree, { ...options, profile: 'game', count: 2 }),
    source = lodSource(tree, plan)
  const pack = enginePack(tree, { ...options, profile: 'game', count: 2, unityShader: 'standard' })
  const header = JSON.parse(
    new TextDecoder().decode(
      pack.subarray(8, 8 + new DataView(pack.buffer, pack.byteOffset).getUint32(4, true)),
    ),
  )
  const leaf = header.materials.find((m) => m.name === 'leaf')
  assert.ok(leaf.maps.every((m) => m.width === 2 * m.height))
  assert.equal(header.levels.length, 2)
  const rig = createTreeRig(tree, { profile: 'mobile', foliage: 'clusters', maxBones: 16 })
  const skin = rig.children.find((m) => m.name === 'leaf').geometry.attributes
  for (let i = 0; i < skin.skinWeight.count; i++) {
    const sum = [0, 1, 2, 3].reduce((s, k) => s + skin.skinWeight.getComponent(i, k), 0)
    assert.ok(Math.abs(sum - 1) < 0.02)
  }
  rig.dispose()
  const chain = createTreeLODChain(tree, null, options)
  assert.equal(chain.children[0], tree)
  assert.notEqual(chain.children.at(-1).children[1].material, tree.children[1].material)
  chain.dispose()
  const model = createMeshLOD(source, plan.levels[1].factor),
    baked = bakeColours(model)
  assert.ok(baked.children[1].geometry.attributes.uv.array.every((v) => v >= 0 && v <= 1))
  model.dispose()
  tree.dispose()
})
