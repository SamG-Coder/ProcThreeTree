import { shaderFiles } from './shader/files.js'
import { bakeCollars } from './bark-bake.js'
import { flatten } from './paint/wrap.js'
import { mapNames, unpackAtlasMap } from './atlas-maps.js'
import { bakeColours } from './colour-bake.js'
import { gltfGeometry, skinGeometry, visibleGeometry } from './model-export.js'
import { plantProject } from './projects.js'
import { exportCutout } from './preferences.js'
import { setLeafOpacity } from '../src/leaf-opacity.js'
import { createTreeColliders, createMeshLOD, lodSource, planTreeLODs } from '../src/index.js'
import { woodParts } from '../src/wood-parts.js'
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { FBXExporter } from '@comfyorg/fbx-exporter-three'
import { PLYExporter } from 'three/addons/exporters/PLYExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'
import { USDZExporter } from 'three/addons/exporters/USDZExporter.js'
import * as T from 'three'
import { zipSync, strToU8, strFromU8 } from 'fflate'

export function canvasFrom({ data, width, height }, flip = false, channel = '', invertY = false) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  const image = ctx.createImageData(width, height)
  if (flip) {
    for (let y = 0; y < height; y++)
      image.data.set(data.subarray(y * width * 4, (y + 1) * width * 4), (height - 1 - y) * width * 4)
  } else image.data.set(data)
  // Separate the packed height before the canvas premultiplies its pixels.
  const plane = ['ao', 'roughness', 'metallic', 'height'].indexOf(channel)
  if (channel === 'orm' || plane >= 0 || channel === 'rgb') {
    const bytes = image.data
    for (let i = 0; i < bytes.length; i += 4) {
      if (plane >= 0) bytes[i] = bytes[i + 1] = bytes[i + 2] = bytes[i + plane]
      bytes[i + 3] = 255
    }
  }
  if (invertY) for (let i = 1; i < image.data.length; i += 4) image.data[i] = 255 - image.data[i]
  ctx.putImageData(image, 0, 0)
  return canvas
}
export const png = (canvas) =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error('Image encoding failed')))),
  )
export function download(data, file) {
  const a = document.createElement('a')
  a.download = file
  a.href = URL.createObjectURL(new Blob([data]))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
// Three's glTF channel packing and normal conversion both use drawImage.
export function canvasMaterial(material) {
  const mat = material.clone()
  for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap', 'emissiveMap']) {
    // The packed channels share a texture in both tree and site exports.
    if (k === 'aoMap' && material.aoMap === material.roughnessMap) {
      mat.aoMap = mat.roughnessMap
      continue
    }
    const src = mat[k]
    if (!src) continue
    const map = new T.CanvasTexture(
      canvasFrom(src.image, false, k === 'aoMap' || k === 'roughnessMap' ? 'orm' : ''),
    )
    map.flipY = false
    map.wrapS = src.wrapS
    map.wrapT = src.wrapT
    map.colorSpace = src.colorSpace
    mat[k] = map
  }
  if (mat.metalnessMap) mat.metalnessMap = mat.roughnessMap
  mat.wireframe = false
  return mat
}

export function exportGroup(
  tree,
  collision,
  canvasTextures = true,
  cutout = false,
  converted = new Map(),
) {
  // Use ordinary canvas textures for the exporter's channel repacking.
  // A scene keeps skinned meshes and their root bone as siblings.
  const group = tree.skeleton ? new T.Scene() : new T.Group()
  group.name = tree.name
  if (tree.recipe?.shader) group.userData.treegenShader = tree.recipe.shader
  if (tree.skeleton) {
    const root = tree.skeleton.bones[0]
    group.children.push(root)
  }
  if (collision) group.userData.treegenCollision = collision
  // All pieces of a split mesh share the same textures in the GLB.
  function convert(material) {
    if (!canvasTextures) return material
    if (converted.has(material)) return converted.get(material)
    const mat = canvasMaterial(material)
    if (cutout && mat.name === 'leaf') setLeafOpacity(mat, 1)
    if (tree.recipe?.shader?.output?.unlit) {
      mat.userData.gltfExtensions = { KHR_materials_unlit: {} }
    }
    converted.set(material, mat)
    return mat
  }
  for (const mesh of woodParts(tree)) {
    if (!mesh.isMesh || !mesh.geometry.index.count) continue
    const mat = convert(mesh.material)
    const geometry = mesh.isSkinnedMesh ? skinGeometry(mesh.geometry) : gltfGeometry(mesh.geometry)
    if (tree.coloursBaked) geometry.deleteAttribute('color')
    const copy = mesh.isSkinnedMesh ? new T.SkinnedMesh(geometry, mat) : new T.Mesh(geometry, mat)
    if (mesh.isSkinnedMesh) copy.bind(tree.skeleton, mesh.bindMatrix)
    copy.name = tree.recipe.asset === 'rock' && mesh.name === 'bark' ? 'stone' : mesh.name
    group.add(copy)
  }
  return group
}

// Standalone trees can afford a second bark primitive. Instanced scenes,
// skinned batches and unpainted shared LODs keep their original draw budget.
export function standaloneGroup(tree, collision, converted) {
  const group = exportGroup(tree, collision, true, exportCutout(), converted)
  if (tree.skeleton || tree.recipe?.asset) return group
  const overrides = tree.recipe?.paint ? flatten(tree) : []
  for (const { target, original, painted, collars, albedo } of overrides) {
    const source = group.children.find((m) => m.name === target)
    source.geometry = original
    if (tree.coloursBaked) original.deleteAttribute('color')
    if (collars) collarMaterial(source, collars)
    const map = new T.CanvasTexture(canvasFrom(albedo))
    map.flipY = false
    map.colorSpace = T.SRGBColorSpace
    if (target === 'leaf') map.minFilter = T.LinearFilter
    map.channel = collars ? 2 : 1
    const override = (material) => {
      const copy = material.clone()
      copy.name += ' paint'
      copy.map = map
      copy.vertexColors = false
      return copy
    }
    const mat = source.material
    const patch = new T.Mesh(painted, Array.isArray(mat) ? mat.map(override) : override(mat))
    patch.name = target + ' paint'
    group.add(patch)
    if (!original.index.count) group.remove(source)
  }
  if (overrides.some((result) => result.target === 'bark')) return group
  const bark = group.children.find((m) => m.name === 'bark')
  if (!bark) return group
  const images = bakeCollars(bark.geometry, tree.children.find((m) => m.name === 'bark').material)
  if (images) collarMaterial(bark, images)
  return group
}

function collarMaterial(bark, images) {
  const collar = bark.material.clone()
  collar.name = 'Bark collars'
  const [colour, normal, orm] = images.map((image) => {
    const map = new T.CanvasTexture(canvasFrom(image))
    map.flipY = false
    map.channel = 1
    return map
  })
  colour.colorSpace = bark.material.map.colorSpace
  collar.map = colour
  collar.normalMap = normal
  collar.aoMap = collar.roughnessMap = collar.metalnessMap = orm
  bark.material = [bark.material, collar]
}

export async function glb(tree, binary = true, collision = null, animations = []) {
  const group = standaloneGroup(tree, collision)
  const data = await new GLTFExporter().parseAsync(group, {
    binary,
    animations,
    includeCustomExtensions: true,
  })
  return binary ? data : JSON.stringify(data)
}

// Custom foliage stays instanced in the GLB. Convert only the original
// bark textures, keeping the caller's unit leaf and material untouched.
export async function customLeafGLB(source, leaves) {
  const group = standaloneGroup({
    name: source.name,
    recipe: source.recipe,
    maps: source.maps,
    children: [source.children[0]],
  })
  const copy = leaves.clone()
  copy.count = leaves.leafIds.length
  group.add(copy)
  try {
    return await new GLTFExporter().parseAsync(group, { binary: true, includeCustomExtensions: true })
  } finally {
    copy.dispose()
  }
}

// A rigged tree with its wind loop, for engines that prefer FBX to glTF.
export function rigFBX(rig, animations = []) {
  // The exporter leaves out a scene, and bones without a parent in the file are
  // lost in Blender. A plain group is written and holds them.
  const group = new T.Group()
  group.name = rig.name
  group.children.push(...exportGroup(bakeColours(rig), null, false, exportCutout()).children)
  for (const child of group.children) child.parent = group
  group.updateMatrixWorld(true)
  return new FBXExporter().parseSync(group, { unitScale: 100, fps: 30, animations })
}

export const meshFormats = ['fbx', 'usdz', 'stl', 'ply']
// FBX and USD materials cannot ask for vertex colours, so the textures carry them.
export async function meshFile(source, format) {
  const tree = format === 'fbx' || format === 'usdz' ? bakeColours(source) : source
  const group = exportGroup(tree, null, format === 'usdz')
  group.updateMatrixWorld(true)
  switch (format) {
    case 'fbx':
      // FBX base unit is a centimetre. One source unit is a metre.
      return new FBXExporter().parseSync(group, { unitScale: 100 })
    case 'usdz':
      return new USDZExporter().parseAsync(group, { maxTextureSize: 4096 })
    case 'ply':
      return new PLYExporter().parse(group, null, { binary: true, littleEndian: true })
    case 'stl':
      return new STLExporter().parse(group, { binary: true }).buffer
    default:
      throw Error('Unsupported model format')
  }
}
// OBJ counts V from the bottom of an image. GLB, glTF and the FBX file count it from
// the top, so their images are the other way up. A normal map's green channel
// points along V and has to turn round with the image.
function textureLayout({ maps = 'obj', normals = 'opengl' } = {}) {
  const flip = maps === 'obj'
  return { flip, invertY: flip === (normals === 'directx') }
}
async function textureEntries(tree, separateOpacity = false, layout = textureLayout()) {
  const { flip, invertY } = layout
  const files = {
    'recipe.json': strToU8(JSON.stringify(plantProject(tree.recipe), null, 2)),
    ...shaderFiles(tree.recipe.shader),
  }
  for (const [part, maps] of Object.entries(tree.maps)) {
    if (tree.recipe.asset === 'rock' && part === 'leaf') continue
    if ((tree.recipe.planes || tree.recipe.asset === 'nature') && part === 'bark') continue
    for (const [name, texture] of Object.entries(maps)) {
      // MTL readers multiply map_Kd alpha by map_d, cutting away thin blades twice.
      const rgbOnly = separateOpacity && part === 'leaf' && name === 'albedo'
      const blob = await png(
        canvasFrom(texture.image, flip, rgbOnly ? 'rgb' : name, name === 'normal' && invertY),
      )
      files[(tree.recipe.asset === 'rock' ? 'stone' : part) + '-' + name + '.png'] = new Uint8Array(
        await blob.arrayBuffer(),
      )
    }
    if (tree.recipe.shader || tree.recipe.paint?.textures?.some((l) => l.target === part)) {
      const prefix = tree.recipe.asset === 'rock' ? 'stone' : part
      for (const channel of ['ao', 'roughness', 'metallic', 'height']) {
        const canvas = canvasFrom(maps.orm.image, flip, channel)
        const blob = await png(canvas)
        canvas.width = canvas.height = 1
        files[prefix + '-' + channel + '.png'] = new Uint8Array(await blob.arrayBuffer())
      }
    }
  }
  if (
    tree.recipe.shader ||
    tree.recipe.planes ||
    tree.recipe.asset === 'nature' ||
    files['bark-height.png']
  )
    return files
  const height = await png(canvasFrom(tree.maps.bark.orm.image, flip, 'height'))
  files[tree.recipe.asset === 'rock' ? 'stone-height.png' : 'bark-height.png'] = new Uint8Array(
    await height.arrayBuffer(),
  )
  return files
}
async function atlasEntries(renderer, atlas, recipe) {
  const { grid, tile, size, radius, center, target } = atlas
  const files = {
    'atlas.json': strToU8(
      JSON.stringify(
        {
          version: 1,
          system: atlas.system,
          settings: atlas.settings,
          ...(atlas.settings?.channels === 'separate' && {
            maps: {
              albedo: 'sRGB',
              normal: 'object-space XYZ',
              coverage: 'linear',
              roughness: 'linear',
              depth: 'linear near 0 far 1',
            },
          }),
          grid,
          tile,
          size,
          radius,
          center: center.toArray(),
          origin: 'bottom-left',
          recipe,
        },
        null,
        2,
      ),
    ),
  }
  for (let i = 0; i < 2; i++) {
    // Raw bytes allow exact reuse without browser alpha premultiplication.
    const data = new Uint8Array(size * size * 4)
    renderer.readRenderTargetPixels(target, 0, 0, size, size, data, 0, i)
    const name = i ? 'surface' : 'colour'
    files[name + '.rgba'] = data
    const view = data.slice()
    for (let j = 3; j < view.length; j += 4) view[j] = 255
    const blob = await png(canvasFrom({ data: view, width: size, height: size }, true))
    files[name + '-preview.png'] = new Uint8Array(await blob.arrayBuffer())
  }
  if (atlas.settings?.channels === 'separate') {
    const data = new Uint8ClampedArray(size * size * 4)
    for (const name of mapNames) {
      unpackAtlasMap(name, files['colour.rgba'], files['surface.rgba'], data)
      const canvas = canvasFrom({ width: size, height: size, data }, true)
      const blob = await png(canvas)
      files[name + '.png'] = new Uint8Array(await blob.arrayBuffer())
      canvas.width = canvas.height = 1
    }
  }
  return files
}

export async function textures(source, options) {
  const tree = options?.colours ? bakeColours(source) : source
  const layout = textureLayout(options)
  const files = await textureEntries(tree, false, layout)
  if (tree.recipe.paint) {
    for (const { target, overlay, albedo } of flatten(tree)) {
      for (const [key, image] of Object.entries({ overlay, albedo })) {
        const blob = await png(canvasFrom(image, layout.flip))
        files[`${target}-paint-${key}.png`] = new Uint8Array(await blob.arrayBuffer())
      }
    }
  }
  return zipSync(files, { level: 0 })
}
export async function atlasFiles(renderer, atlas, recipe) {
  return zipSync(await atlasEntries(renderer, atlas, recipe), { level: 1 })
}

async function objMaterials(tree) {
  const files = await textureEntries(tree, true)
  if (tree.recipe.asset !== 'rock') {
    const alpha = await png(canvasFrom(tree.maps.leaf.albedo.image, true, 'height'))
    files['leaf-opacity.png'] = new Uint8Array(await alpha.arrayBuffer())
  }
  files['tree.mtl'] = strToU8(
    (tree.recipe.asset === 'rock'
      ? ['stone']
      : tree.recipe.planes || tree.recipe.asset === 'nature'
        ? ['leaf']
        : ['bark', ...(tree.maps.cut ? ['cut'] : []), 'leaf']
    )
      .map(
        (part) =>
          `newmtl ${part}
Kd 1 1 1
map_Kd ${part}-albedo.png
norm ${part}-normal.png
${files[part + '-roughness.png'] ? 'map_Pr ' + part + '-roughness.png\nmap_Pm ' + part + '-metallic.png\nmap_Ka ' + part + '-ao.png\ndisp ' + part + '-height.png\n' : ''}${files[part + '-emissive.png'] ? 'Ke 1 1 1\nmap_Ke ' + part + '-emissive.png\n' : ''}${part === 'leaf' ? 'd ' + (tree.recipe.leafOpacity ?? 1) + '\nmap_d leaf-opacity.png' : ''}
`,
      )
      .join('\n'),
  )
  return files
}
export function objMesh(tree, materials = false) {
  const group = new T.Group()
  for (const mesh of woodParts(tree)) {
    if (!mesh.geometry.index.count) continue
    // Preserve vertex tints in the single file. Only the archive has textures to bake them into.
    const copy = new T.Mesh(visibleGeometry(mesh.geometry), materials ? mesh.material : null)
    copy.name = mesh.name
    group.add(copy)
  }
  return strToU8((materials ? 'mtllib tree.mtl\n' : '') + new OBJExporter().parse(group))
}
function collisionFiles(collision) {
  return collision ? { 'collision.json': strToU8(JSON.stringify(collision, null, 2)) } : {}
}
export async function obj(model, collision = null) {
  const tree = bakeColours(model)
  const files = { ...collisionFiles(collision), ...(await objMaterials(tree)) }
  files['tree.obj'] = await objLevel(tree, files)
  return zipSync(files, { level: 1 })
}

// OBJ has one UV set. Give each painted patch its own diffuse material;
// the remaining faces keep their baked maps.
async function objLevel(tree, files) {
  if (!tree.recipe.paint) return objMesh(tree, true)
  const children = woodParts(tree)
  let mtl = strFromU8(files['tree.mtl'])
  for (const { target, original, painted, collars, albedo } of flatten(tree)) {
    const i = children.findIndex((m) => m.name === target)
    const mesh = children[i]
    const rest = visibleGeometry(mesh.geometry)
    rest.setIndex(original.index)
    children[i] = { name: target, geometry: rest, material: mesh.material }
    const name = `${target}-paint`
    const geometry = visibleGeometry(painted)
    geometry.setAttribute('uv', painted.attributes[collars ? 'uv2' : 'uv1'])
    children.push({ name, geometry, material: { name } })
    const blob = await png(canvasFrom(albedo, true, 'rgb'))
    files[`${name}.png`] = new Uint8Array(await blob.arrayBuffer())
    mtl += `\nnewmtl ${name}\nKd 1 1 1\nmap_Kd ${name}.png\n`
    if (target === 'leaf') {
      const alpha = await png(canvasFrom(albedo, true, 'height'))
      files[`${name}-opacity.png`] = new Uint8Array(await alpha.arrayBuffer())
      mtl += `d ${tree.recipe.leafOpacity ?? 1}\nmap_d ${name}-opacity.png\n`
    }
  }
  files['tree.mtl'] = strToU8(mtl)
  return objMesh({ children }, true)
}

// Every level has its own leaf texture, because its surfaces carry other colours.
// Maps that match an earlier level stay a single file.
async function objFiles(model, files, name) {
  const own = await objMaterials(model)
  const mesh = strFromU8(await objLevel(model, own))
  let mtl = strFromU8(own['tree.mtl'])
  for (const [file, bytes] of Object.entries(own)) {
    if (!file.endsWith('.png')) continue
    const same = Object.keys(files).find(
      (other) =>
        other.endsWith('-' + file) &&
        files[other].length === bytes.length &&
        files[other].every((byte, i) => byte === bytes[i]),
    )
    const path = same ?? `${name}-${file}`
    files[path] = bytes
    mtl = mtl.replaceAll(' ' + file, ' ' + path)
  }
  files[name + '.mtl'] = strToU8(mtl)
  files[name + '.obj'] = strToU8(mesh.replace('mtllib tree.mtl', `mtllib ${name}.mtl`))
}

// Serialize one level at a time. The editor retains the original tree, and
// each temporary mesh is released before creating the next one.
export async function lodBundle(
  renderer,
  tree,
  atlas,
  options = {},
  progress = () => {},
  dress = (m) => m,
) {
  const { colours, ...lod } = options
  const plan = planTreeLODs(tree, lod)
  const format = options.format ?? 'glb'
  const shared = format === 'glb-scenes'
  if (!shared && !['glb', 'gltf', 'obj'].includes(format)) throw Error('Unsupported mesh format')
  // Clusters are pictures of the leaves, so they take on the effects that the leaves have.
  const clustered = plan.levels.some((level) => level.clusters)
  const source = lodSource(dress(tree), plan)
  const bake = format === 'obj' || colours ? bakeColours : (model) => model
  const base = plan.levels[0].factor === 1 ? bake(source) : source
  const collision = createTreeColliders(tree, options.collision ?? 'none')
  const files = collisionFiles(collision)
  files['recipe.json'] = strToU8(JSON.stringify(plantProject(tree.recipe, lod), null, 2))
  const scenes = []
  const materials = new Map()
  for (const level of plan.levels) {
    if (level.impostor) {
      if (!atlas || atlas.system !== level.impostor) throw Error('Missing matching atlas')
      Object.assign(files, await atlasEntries(renderer, atlas, tree.recipe))
      level.file = 'atlas.json'
      continue
    }
    progress(level.level + 1, plan.count)
    const reduced = level.factor === 1 ? null : createMeshLOD(clustered ? source : tree, level.factor)
    const model = reduced ? bake(clustered ? reduced : dress(reduced)) : base
    try {
      if (shared) {
        const group = tree.recipe.paint?.layers.some((l) => l.visible && l.data)
          ? standaloneGroup(model, collision, materials)
          : exportGroup(model, collision, true, exportCutout(), materials)
        const scene = new T.Scene()
        scene.name = 'LOD' + level.level
        scene.add(group)
        level.file = 'model.glb'
        level.scene = scenes.length
        scenes.push(scene)
        continue
      }
      level.file = 'LOD' + level.level + '.' + format
      if (format === 'obj') await objFiles(model, files, 'LOD' + level.level)
      else
        files[level.file] =
          format === 'glb'
            ? new Uint8Array(await glb(model, true, collision))
            : strToU8(await glb(model, false, collision))
    } finally {
      reduced?.dispose()
    }
  }
  if (shared) {
    // Separate glTF scenes let viewers show a single default mesh. Other
    // levels reuse exactly the same material, sampler and image resources.
    const binary = await new GLTFExporter().parseAsync(scenes, {
      binary: true,
      includeCustomExtensions: true,
    })
    files['model.glb'] = new Uint8Array(binary)
  }
  files['lod.json'] = strToU8(
    JSON.stringify(
      {
        version: 1,
        units: 'percent-screen-height',
        ...(collision && { collision: 'collision.json' }),
        format,
        bounds: [...tree.bounds.min, ...tree.bounds.max],
        ...plan,
      },
      null,
      2,
    ),
  )
  return zipSync(files, { level: format === 'glb' || shared ? 0 : 1 })
}
