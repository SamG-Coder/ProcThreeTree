import test from 'node:test'
import assert from 'node:assert/strict'
import {
  assetCatalog,
  createRock,
  findAssets,
  findMinerals,
  findRocks,
  mineralCatalog,
  mineralPresets,
  mineralTypes,
  planTreeLODs,
  rules,
  grow,
} from '../src/index.js'
import { crystal, habits } from '../src/rocks/minerals/crystal.js'
import { random } from '../src/rules.js'
import { collections } from '../editor/catalog.js'
import { plantProject, readProject } from '../editor/projects.js'

test('minerals have their own sub-categories beside the rocks', () => {
  assert.equal(mineralCatalog.length, 100)
  assert.equal(new Set(mineralCatalog.map((m) => m.name)).size, 100)
  assert.deepEqual(
    mineralTypes.map((type) => mineralCatalog.filter((m) => m.type === type).length),
    [16, 12, 44, 22, 6],
  )
  const groups = ['quartz', 'geodes', 'crystals', 'ores', 'nativeMetals'].map((k) =>
    Object.keys(collections[k]),
  )
  assert.deepEqual(groups.flat(), Object.keys(collections.minerals))
  assert.equal(groups.flat().length, 100)
  // Rock queries keep their earlier results. Large formations join the rock collection.
  assert.equal(findRocks({}).length, 25)
  assert.equal(Object.keys(collections.rocks).length, 38)
  assert.equal(findAssets({ kind: 'rock' }).length, 138)
  assert.equal(findMinerals({ tags: ['geode'] }).length, 12)
  assert.equal(assetCatalog[mineralCatalog.at(-1).id].name, mineralCatalog.at(-1).name)
})

test('every crystal habit is a closed convex solid with outward faces', () => {
  for (const form of habits) {
    const faces = crystal(form, random(4), 2.4, false)
    // Newell areas of a closed surface cancel out.
    const sum = [0, 0, 0]
    let total = 0
    for (const { points, normal } of faces) {
      const area = [0, 0, 0]
      for (const [i, a] of points.entries()) {
        const b = points[(i + 1) % points.length]
        area[0] += (a[1] * b[2] - a[2] * b[1]) / 2
        area[1] += (a[2] * b[0] - a[0] * b[2]) / 2
        area[2] += (a[0] * b[1] - a[1] * b[0]) / 2
      }
      const along = area.reduce((s, v, i) => s + v * normal[i], 0)
      assert.ok(along > 0, form + ' faces inward')
      total += along
      for (let i = 0; i < 3; i++) sum[i] += area[i]
      const plane = Math.max(...points.map((p) => p.reduce((s, v, i) => s + v * normal[i], 0)))
      for (const other of faces)
        for (const p of other.points)
          assert.ok(p.reduce((s, v, i) => s + v * normal[i], 0) <= plane + 1e-5, form + ' is not convex')
    }
    assert.ok(Math.hypot(...sum) < 1e-5 * total, form + ' is open')
  }
})

test('all minerals build finite grounded meshes with reduced levels', () => {
  for (const { name, height } of mineralCatalog) {
    const recipe = rules({ species: name })
    assert.deepEqual(rules(readProject(plantProject(recipe))), recipe)
    const { wood, foliage } = grow(recipe)
    for (const a of Object.values(wood.attributes)) assert.ok(a.array.every(Number.isFinite), name)
    wood.computeBoundingBox()
    const { min, max } = wood.boundingBox
    assert.ok(Math.abs(min.y) < 1e-6 && Math.abs(max.y - height) < 1e-5, name)
    // The default width and depth leave the crystal angles undistorted.
    assert.ok(Math.abs((max.x - min.x) / height / recipe.width - 1) < 0.01, name)
    assert.ok(Math.abs((max.z - min.z) / height / recipe.depth - 1) < 0.01, name)
    const triangles = wood.index.count / 3
    assert.ok(triangles < 50000, name + ' ' + triangles)
    const { array } = wood.attributes.uv
    assert.ok(
      array.every((v) => v >= 0 && v <= 1),
      name,
    )
    const model = {
      recipe,
      stats: { triangles, leaves: 0 },
      children: [{ geometry: wood }, { geometry: foliage }],
    }
    const mobile = planTreeLODs(model, { profile: 'mobile' }).levels
    assert.ok(mobile[0].triangles <= triangles, name)
    assert.ok(mobile.at(-1).triangles > 0, name)
  }
})

test('mineral settings change the specimen and metals are metallic', () => {
  const few = grow(rules({ species: 'Amethyst Cluster', crystalCount: 0.3 })).wood
  const many = grow(rules({ species: 'Amethyst Cluster', crystalCount: 1.5 })).wood
  assert.ok(many.index.count > few.index.count * 1.5)
  assert.equal(rules({ species: 'Amethyst Cluster', crystalSize: 9 }).crystalSize, 2)
  const mean = (species) => {
    const rock = createRock({ species, resolution: 128 })
    const { data } = rock.maps.bark.orm.image
    let sum = 0
    for (let i = 2; i < data.length; i += 4) sum += data[i]
    rock.dispose()
    return (sum * 4) / data.length
  }
  assert.ok(mean('Gold Nugget') > 200)
  assert.ok(mean('Rose Quartz') < 5)
  const colours = new Set()
  for (const { name } of mineralCatalog) {
    const rock = createRock({ species: name, resolution: 128 })
    colours.add(rock.maps.bark.albedo.image.data.slice(0, 256).join())
    rock.dispose()
  }
  assert.equal(colours.size, 100)
  assert.equal(Object.keys(mineralPresets).length, 100)
})

test('every seed grows another specimen of the same mineral', () => {
  for (const { name } of mineralCatalog) {
    const build = (seed) =>
      Buffer.from(grow(rules({ species: name, seed })).wood.attributes.position.array.buffer)
    const shapes = [1, 2, 3, 4].map(build)
    assert.equal(new Set(shapes.map((s) => s.toString('base64'))).size, 4, name)
    assert.ok(build(1).equals(shapes[0]), name)
  }
})

test('a kept material follows edits and changes of mineral', () => {
  const rock = createRock({ species: 'Granite Boulder', resolution: 128 })
  const { material } = rock.children[0]
  const shader = {
    uniforms: {},
    vertexShader: '',
    fragmentShader: '#include <lights_pars_begin>\n#include <aomap_fragment>',
  }
  material.onBeforeCompile(shader)
  const values = () =>
    ['mineralClarity', 'mineralPages', 'mineralFacets'].map((k) => shader.uniforms[k].value)
  assert.deepEqual(values(), [0, 0, 0])
  const { version } = material
  const stone = material.customProgramCacheKey()
  rock.syncRecipe(rules({ species: 'Emerald', clarity: 0.9 }))
  assert.ok(material.version > version, 'The rock shader stays on a mineral')
  assert.notEqual(material.customProgramCacheKey(), stone)
  assert.deepEqual(values(), [0.9, 1, 1])
  rock.syncRecipe(rules({ species: 'Emerald', clarity: 0.2 }))
  assert.deepEqual(values(), [0.2, 1, 1])
  rock.syncRecipe(rules({ species: 'Rose Quartz' }))
  assert.deepEqual(values().slice(1), [0, 0])
  rock.dispose()
})
