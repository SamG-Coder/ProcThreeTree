import * as T from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { unzipSync } from 'fflate'
import { createTree, createTreeRig, createWindClip } from '../src/index.js'
import { glb, meshFile, obj, rigFBX, textures } from '../editor/export.js'
import { bakeEffects } from '../editor/effect-textures.js'
import { effectRows } from '../editor/effect-controls.js'
import { bakeColours } from '../editor/colour-bake.js'
import { colourError, surfaceColours } from './surface-colours.js'

const post = (file, body) => fetch('/' + file, { method: 'POST', body })
const check = (value, message) => {
  if (!value) throw Error(message)
}
async function pixels(source) {
  const image =
    source instanceof Uint8Array
      ? await createImageBitmap(new Blob([source]), { premultiplyAlpha: 'none' })
      : source
  const canvas = new OffscreenCanvas(image.width, image.height)
  const ctx = canvas.getContext('2d')
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, image.width, image.height)
}
const error = (a, b) => {
  check(a.width === b.width && a.height === b.height, 'Texture sizes differ')
  let sum = 0
  for (let i = 0; i < a.data.length; i += 4)
    if (a.data[i + 3] > 250 && b.data[i + 3] > 250)
      for (let k = 0; k < 3; k++) sum += Math.abs(a.data[i + k] - b.data[i + k])
  return sum / (a.width * a.height)
}
// Name the layers like the menu does.
const effects = (...names) =>
  effectRows.map(([, options]) => options.map((name) => (names.includes(name) ? 0.85 : 0)))
const mean = ({ data }, first = 0) => {
  const sum = [0, 0, 0]
  let n = 0
  for (let i = first; i < data.length; i += 4)
    if (data[i + 3] > 128) {
      n++
      for (let k = 0; k < 3; k++) sum[k] += data[i + k]
    }
  return sum.map((v) => v / Math.max(1, n))
}
const coverage = ({ data }) => {
  let n = 0
  for (let i = 3; i < data.length; i += 4) n += data[i] > 110
  return n / (data.length / 4)
}

async function orientation(tree) {
  const sets = {}
  for (const maps of ['obj', 'gltf'])
    for (const normals of ['opengl', 'directx'])
      sets[maps + normals] = unzipSync(await textures(tree, { maps, normals }))
  const usual = unzipSync(await textures(tree))
  for (const [name, bytes] of Object.entries(usual))
    check(
      bytes.every((v, i) => v === sets.objopengl[name][i]),
      'The default textures changed: ' + name,
    )

  // Every image has to be the one inside the GLB, which no longer needs a flip by hand.
  const { scene } = await new GLTFLoader().parseAsync(await glb(tree), '')
  for (const part of ['bark', 'leaf']) {
    let material
    scene.traverse((m) => {
      if (m.isMesh && m.material.name === part) material = m.material
    })
    check(material, 'Missing GLB material ' + part)
    const pairs = { albedo: material.map, normal: material.normalMap, orm: material.roughnessMap }
    for (const [name, map] of Object.entries(pairs)) {
      const inside = await pixels(map.image)
      const file = `${part}-${name}.png`
      const same = error(await pixels(sets.gltfopengl[file]), inside)
      const old = error(await pixels(sets.objopengl[file]), inside)
      check(same < 1.5, `${file} differs from the GLB by ${same}`)
      check(old > same + 2, `${file} cannot tell the orientations apart: ${old}`)
    }
  }
  // The four normal maps are the same surface: rows and the green channel only.
  const [glUp, dxUp, glDown, dxDown] = await Promise.all(
    ['objopengl', 'objdirectx', 'gltfopengl', 'gltfdirectx'].map((k) =>
      pixels(sets[k]['bark-normal.png']),
    ),
  )
  const { width: w, height: h } = glUp
  for (let y = 0; y < h; y += 7)
    for (let x = 0; x < w; x += 5) {
      const i = (y * w + x) * 4,
        j = ((h - 1 - y) * w + x) * 4
      check(glUp.data[i + 1] === 255 - dxUp.data[i + 1], 'DirectX normals of OBJ')
      check(glDown.data[i + 1] === 255 - dxDown.data[i + 1], 'DirectX normals of glTF')
      check(glUp.data[i] === dxDown.data[j] && glUp.data[i + 1] === dxDown.data[j + 1], 'Normal rows')
    }
  // An FBX keeps its own images in the glTF orientation, so one choice serves both.
  const fbx = new FBXLoader().parse((await meshFile(tree, 'fbx')).buffer, '')
  const uv = fbx.getObjectByName('bark').geometry.attributes.uv
  const raw = tree.children[0].geometry
  check(Math.abs(uv.getY(0) - (1 - raw.attributes.uv.getY(raw.index.getX(0)))) < 1e-4, 'FBX V direction')
}

async function seasons(renderer, tree) {
  const sheet = []
  const recipe = JSON.stringify(tree.recipe)
  const before = tree.maps.leaf.albedo.image.data.slice()
  const plain = unzipSync(await textures(tree))
  const plainLeaf = await pixels(plain['leaf-albedo.png'])
  const looks = {}
  for (const names of [
    ['Spring'],
    ['Autumn'],
    ['Winter'],
    ['Snow'],
    ['Rain'],
    ['Moss'],
    ['Drought'],
    ['Insects'],
    ['Storm'],
    ['Fire'],
    ['Autumn', 'Snow'],
  ]) {
    const key = names.join('+')
    const baked = bakeEffects(renderer, tree, effects(...names))
    const model = baked.dress(tree)
    const files = unzipSync(await textures(model))
    const leaf = await pixels(files['leaf-albedo.png'])
    const bark = await pixels(files['bark-albedo.png'])
    looks[key] = { leaf: mean(leaf), bark: mean(bark), coverage: coverage(leaf), files }
    check(!!files['leaf-emissive.png'] === names.includes('Fire'), 'Emissive maps of ' + key)
    check(
      files['leaf-normal.png'].every((v, i) => v === plain['leaf-normal.png'][i]),
      key + ' changed normals',
    )
    // Bark must still repeat: opposite edges differ no more than neighbours inside.
    const seam = (a, b) => {
      let sum = 0
      for (let x = 0; x < bark.width; x++)
        for (let k = 0; k < 3; k++)
          sum += Math.abs(
            bark.data[(a * bark.width + x) * 4 + k] - bark.data[(b * bark.width + x) * 4 + k],
          )
      return sum / bark.width / 3
    }
    const inside = Math.max(...[40, 90, 150, 200].map((y) => seam(y, y + 1)))
    check(seam(0, bark.height - 1) < inside * 1.8 + 3, `${key} breaks the bark at its edge`)
    if (key === 'Fire' || key === 'Autumn') {
      const { scene } = await new GLTFLoader().parseAsync(await glb(model), '')
      let material
      scene.traverse((m) => {
        if (m.isMesh && m.material.name === 'leaf') material = m.material
      })
      check(
        error(
          await pixels(material.map.image),
          await pixels(unzipSync(await textures(model, { maps: 'gltf' }))['leaf-albedo.png']),
        ) < 1.5,
        key + ' is not in the GLB',
      )
      check(!!material.emissiveMap === (key === 'Fire'), 'GLB glow of ' + key)
      const text = new TextDecoder().decode(unzipSync(await obj(model))['tree.mtl'])
      check(text.includes('map_Ke') === (key === 'Fire'), 'OBJ glow of ' + key)
      check((await meshFile(model, 'fbx')).length > 1000, 'FBX with ' + key)
    }
    baked.dispose()
    sheet.push(files['leaf-albedo.png'], files['bark-albedo.png'])
  }
  const canvas = document.createElement('canvas')
  canvas.width = 6 * 256
  canvas.height = 4 * 256
  const ctx = canvas.getContext('2d')
  for (const [i, png] of [plain['leaf-albedo.png'], plain['bark-albedo.png'], ...sheet].entries())
    ctx.drawImage(await createImageBitmap(new Blob([png])), (i % 6) * 256, Math.floor(i / 6) * 256)
  await post('effect-textures', canvas.toDataURL())
  const base = {
    leaf: mean(plainLeaf),
    bark: mean(await pixels(plain['bark-albedo.png'])),
    coverage: coverage(plainLeaf),
  }
  const [r, g] = looks.Autumn.leaf
  check(r > g * 1.2 && base.leaf[1] > base.leaf[0], 'Autumn leaves did not turn')
  check(looks.Snow.leaf[2] > base.leaf[2] + 25 && looks.Snow.bark[2] > base.bark[2] + 15, 'No snow')
  check(looks.Winter.coverage < 0.02, 'A deciduous tree kept its leaves in winter')
  check(looks.Autumn.coverage > base.coverage * 0.7, 'Autumn lost the crown')
  check(
    looks.Insects.coverage < base.coverage * 0.99 && looks.Insects.coverage > base.coverage * 0.5,
    'Bite holes ' + looks.Insects.coverage,
  )
  check(looks.Fire.bark[0] < base.bark[0] * 0.7, 'Fire did not char the bark')
  check(looks.Moss.bark[1] / looks.Moss.bark[0] > base.bark[1] / base.bark[0], 'No moss')
  check(JSON.stringify(tree.recipe) === recipe, 'Baking changed the recipe')
  check(
    tree.maps.leaf.albedo.image.data.every((v, i) => v === before[i]),
    'Baking changed the tree',
  )
}

function rigs(tree) {
  const rig = createTreeRig(tree, { profile: 'game', maxBones: 32 })
  const clip = createWindClip(rig, { strength: 0.6, speed: 1, direction: 45, radius: 0.5 })
  const bytes = rigFBX(rig, [clip])
  const file = new FBXLoader().parse(bytes.buffer, '')
  const skins = []
  // Two meshes share the skeleton, and FBXLoader repeats its bones for the second one.
  const bones = new Set()
  file.traverse((m) => {
    if (m.isSkinnedMesh) skins.push(m)
    if (m.isBone) bones.add(m.name)
  })
  check(skins.length === rig.children.filter((m) => m.isSkinnedMesh).length, 'FBX lost a skinned mesh')
  check(bones.size === rig.skeleton.bones.length, `FBX has ${bones.size} bones`)
  const loop = file.animations[0]
  check(loop && Math.abs(loop.duration - clip.duration) < 0.05, 'FBX wind loop')
  // Compare the bent tree itself, a quarter and a half of the way through the loop.
  const pose = (root, mixer, time) => {
    mixer.setTime(time)
    root.updateMatrixWorld(true)
    return new Map(
      (() => {
        const list = []
        root.traverse((b) => b.isBone && list.push([b.name, b.getWorldPosition(new T.Vector3())]))
        return list
      })(),
    )
  }
  const a = new T.AnimationMixer(rig),
    b = new T.AnimationMixer(file)
  a.clipAction(clip).play()
  b.clipAction(loop).play()
  const height = rig.bounds.max.y
  let moved = 0
  const rest = pose(rig, a, 0)
  for (const part of [0.25, 0.5]) {
    const want = pose(rig, a, clip.duration * part),
      got = pose(file, b, clip.duration * part)
    // The loader keeps the unit of the file, where 100 make a metre.
    const scale = got.get('Branch_010')?.length() / want.get('Branch_010')?.length() || 1
    for (const [name, position] of want) {
      check(got.has(name), 'FBX lost bone ' + name)
      const off = got.get(name).divideScalar(scale).distanceTo(position)
      check(off < height * 0.01, `${name} is ${off} m away in the FBX`)
      moved = Math.max(moved, rest.get(name).distanceTo(position))
    }
  }
  check(moved > height * 0.002, 'The wind loop does not move')
  rig.dispose()
}

// Lumion and many others show the texture alone. Reopen the files and do the same.
async function plantColours() {
  for (const species of ['Blanket Grass', 'Saguaro', 'Prickly Pear', 'Bell Pepper', 'Inaka']) {
    const tree = createTree({ species, detail: 'closeup', resolution: 256 })
    const leaf = tree.children.find((m) => m.name === 'leaf').geometry
    const want = surfaceColours(leaf, tree.maps.leaf.albedo.image, true)
    const white = colourError(want, surfaceColours(leaf, tree.maps.leaf.albedo.image))
    const compare = async (root, kind, fromBottom) => {
      let mesh
      root.traverse((m) => {
        if (m.isMesh && m.name.startsWith('leaf')) mesh = m
      })
      check(mesh && !mesh.geometry.attributes.color, `${species} ${kind} still has vertex colours`)
      const map = mesh.material.map
      if (map.image?.decode && !map.image.complete) await map.image.decode()
      const off = colourError(
        want,
        surfaceColours(mesh.geometry, await pixels(map.image), false, fromBottom),
      )
      check(
        off < 12 && off < white / 2,
        `${species} ${kind} colours are off by ${off}, before by ${white}`,
      )
      return map
    }
    const manager = new T.LoadingManager()
    const loaded = new Promise((resolve) => (manager.onLoad = resolve))
    const fbx = new FBXLoader(manager).parse((await meshFile(tree, 'fbx')).buffer, '')
    await loaded
    await compare(fbx, 'FBX', true)
    const { scene } = await new GLTFLoader().parseAsync(await glb(bakeColours(tree)), '')
    const map = await compare(scene, 'GLB', false)
    // The separate textures belong to the same UVs.
    const files = unzipSync(await textures(tree, { maps: 'gltf', colours: true }))
    check(
      error(await pixels(files['leaf-albedo.png']), await pixels(map.image)) < 1.5,
      species + ' textures',
    )
    check((await meshFile(tree, 'usdz')).byteLength > 1000, species + ' USDZ')
    tree.dispose()
  }
}

async function run() {
  const renderer = new T.WebGLRenderer()
  const oak = createTree({ species: 'English Oak', resolution: 256, branches: 9, forks: 3 })
  await orientation(oak)
  await seasons(renderer, oak)
  rigs(oak)
  await plantColours()
  // One of each other kind of model has to bake without a tree's leaves.
  for (const species of ['Scots Pine', 'Red Sandstone', 'Yellow Flag Iris', 'Hollow Log']) {
    const tree = createTree({ species, resolution: 128 })
    const baked = bakeEffects(renderer, tree, effects('Winter', 'Snow'))
    const files = unzipSync(await textures(baked.dress(tree)))
    check(
      Object.keys(files).some((f) => f.endsWith('-albedo.png')),
      'No textures for ' + species,
    )
    if (species === 'Scots Pine')
      check(coverage(await pixels(files['leaf-albedo.png'])) > 0.05, 'An evergreen lost its needles')
    baked.dispose()
    tree.dispose()
  }
  oak.dispose()
  await post(
    'result',
    'PASS texture orientation, normals, effect textures, plant colours and rigged FBX',
  )
}
run().catch((error) => post('result', 'FAIL ' + error.stack))
