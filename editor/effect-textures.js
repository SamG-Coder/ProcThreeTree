import * as T from 'three'
import noise from './effect-noise.glsl?raw'
import paint from './effect-surface.glsl?raw'
import { effectLayer } from './effects.js'

// The viewport paints effects from positions on the tree. A texture repeats
// over many leaves or a whole trunk, so it stands for a typical part of the tree
// instead. Each quarter of the leaf atlas is one kind of leaf with its own rank.
const fragmentShader = `
precision highp float;
precision highp sampler2D;
in vec2 at;
uniform sampler2D albedo, orm;
uniform vec3 tint;
uniform float leaf, tiles, roughScale;
layout(location=0) out vec4 outAlbedo;
layout(location=1) out vec4 outOrm;
layout(location=2) out vec4 outGlow;
float fxCut=0.;
${noise}
${paint.replaceAll('discard;', 'fxCut=1.;')}
vec3 encode(vec3 c) {
  c=clamp(c,0.,1.);
  return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,vec3(lessThanEqual(c,vec3(.0031308))));
}
void main() {
  ivec2 texel=ivec2(gl_FragCoord.xy);
  vec4 colour=texelFetch(albedo,texel,0);
  vec4 surface=texelFetch(orm,texel,0);
  vec3 p, middle;
  float rank=-1., up=.35;
  if(leaf>.5) {
    vec2 tile=floor(at*2.)*tiles;
    float id=tile.x+2.*tile.y;
    // The last tile keeps its leaves until the crown is nearly bare.
    if(tiles>.5) rank=.23*(id+1.);
    middle=vec3(tiles>.5 ? tile.x*.2-.1 : 0.,tiles>.5 ? .45+.25*tile.y : .5,.37*id);
    p=middle+vec3(at-.5,0.)*vec3(.5,.3,1.);
    up=.3;
  } else {
    // A ring has no edge, so bark still repeats without a seam.
    vec2 a=at*6.2831853;
    float r=.2+.08*cos(a.y);
    p=middle=vec3(r*cos(a.x),.35+.08*sin(a.y),r*sin(a.x));
  }
  vec4 wear=fxWear(p,rank);
  if(leaf>.5) {
    if(fxHarm.y>0.) wear.z=max(wear.z,fxBites(at,max(rank,0.)));
    vec4 whole=wear;
    if(rank>=0.) {
      vec4 centre=fxWear(middle,rank);
      whole.x=centre.x;
      whole.w=centre.w;
    }
    fxCull(rank>=0. ? middle : p,1.,whole);
  }
  // Paint the colour seen on the tree, then take out the vertex tint again.
  vec3 c=colour.rgb*tint, glow;
  float rough=surface.g*roughScale;
  fxPaint(c,rough,glow,p,up,leaf,wear);
  outAlbedo=vec4(encode(c/max(tint,vec3(.02))),fxCut>.5 ? 0. : colour.a);
  outOrm=vec4(surface.r,clamp(rough/max(roughScale,.01),0.,1.),surface.ba);
  outGlow=vec4(encode(glow*.4),1.);
}`

function averageTint(mesh) {
  const tint = new T.Color(1, 1, 1)
  const colour = mesh.material.vertexColors && mesh.geometry.attributes.color
  if (colour?.count) {
    const sum = [0, 0, 0]
    for (let i = 0; i < colour.count; i++)
      for (let k = 0; k < 3; k++) sum[k] += colour.getComponent(i, k)
    tint.fromArray(sum.map((v) => v / colour.count))
  }
  return tint.multiply(mesh.material.color)
}

function bakeMaps(renderer, uniforms, maps, { leaf, tiles, tint, roughness, glows }) {
  const { width, height } = maps.albedo.image
  const target = new T.WebGLRenderTarget(width, height, {
    count: 3,
    depthBuffer: false,
    magFilter: T.NearestFilter,
    minFilter: T.NearestFilter,
  })
  const material = new T.ShaderMaterial({
    glslVersion: T.GLSL3,
    depthTest: false,
    depthWrite: false,
    blending: T.NoBlending,
    vertexShader: 'out vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader,
    uniforms: {
      ...uniforms,
      albedo: { value: maps.albedo },
      orm: { value: maps.orm },
      tint: { value: tint },
      leaf: { value: Number(leaf) },
      tiles: { value: Number(tiles) },
      roughScale: { value: roughness },
    },
  })
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material)
  quad.frustumCulled = false
  const before = renderer.getRenderTarget()
  const read = (index, source) => {
    const data = new Uint8Array(width * height * 4)
    renderer.readRenderTargetPixels(target, 0, 0, width, height, data, 0, index)
    const map = new T.DataTexture(data, width, height)
    map.name = source.name
    map.wrapS = source.wrapS
    map.wrapT = source.wrapT
    map.colorSpace = source.colorSpace
    map.needsUpdate = true
    return map
  }
  try {
    renderer.setRenderTarget(target)
    renderer.render(quad, new T.Camera())
    return {
      albedo: read(0, maps.albedo),
      normal: maps.normal,
      orm: read(1, maps.orm),
      ...(glows && { emissive: read(2, maps.albedo) }),
    }
  } finally {
    renderer.setRenderTarget(before)
    quad.geometry.dispose()
    material.dispose()
    target.dispose()
  }
}

// Gives exporters a view of the model with the viewport effects in its maps.
// The model, its materials and its recipe stay as they are.
export function bakeEffects(renderer, tree, values) {
  const layer = effectLayer()
  const maps = {}
  try {
    values.forEach((value, i) => layer.groups[i].value.fromArray(value))
    layer.bind(tree, tree)
    const { uniforms } = layer
    const glows = uniforms.fxHarm.value.w > 0
    for (const [part, source] of Object.entries(tree.maps)) {
      const mesh = tree.children[part === 'leaf' ? 1 : 0]
      const leaf = part === 'leaf' && uniforms.fxPlant.value.w > 0
      maps[part] = bakeMaps(renderer, uniforms, source, {
        leaf,
        tiles: leaf && uniforms.fxStride.value > 0,
        tint: part === 'cut' ? new T.Color(1, 1, 1) : averageTint(mesh),
        roughness: mesh.material.roughness,
        glows,
      })
    }
  } finally {
    layer.dispose()
  }
  const materials = new Map()
  function paint(material, part) {
    if (!materials.has(material)) {
      const copy = material.clone()
      const { albedo, orm, emissive } = maps[part]
      copy.map = albedo
      copy.roughnessMap = copy.metalnessMap = copy.aoMap = orm
      if (emissive) {
        copy.emissiveMap = emissive
        copy.emissive.setScalar(1)
      }
      materials.set(material, copy)
    }
    return materials.get(material)
  }
  return {
    maps,
    dress(model) {
      const children = model.children.map((mesh, i) => {
        const copy = mesh.clone(false)
        copy.material = paint(mesh.material, i === 1 ? 'leaf' : 'bark')
        return copy
      })
      return Object.create(model, { maps: { value: maps }, children: { value: children } })
    },
    dispose() {
      for (const { albedo, orm, emissive } of Object.values(maps))
        for (const map of [albedo, orm, emissive]) map?.dispose()
      for (const material of materials.values()) material.dispose()
    },
  }
}
