// Write the URP Shader Graph of the Unity package. Its Custom Functions share their code with
// Foliage.shader, so both shaders stay the same. Use --check to compare without writing.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const folder = 'plugins/unity/Runtime/'
const path = folder + 'FoliageGraph.shadergraph'
const library = /guid: (\w+)/.exec(readFileSync(folder + 'TreeGenGraph.hlsl.meta', 'utf8'))[1]
const id = (name) =>
  createHash('md5')
    .update('treegen/' + name)
    .digest('hex')
const ref = (name) => ({ m_Id: id(name) })
const guid = (name) => id(name).replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5')
const objects = [],
  nodes = [],
  edges = [],
  properties = []
const add = (type, name, data, version = 0) => {
  objects.push({
    m_SGVersion: version,
    m_Type: (type.includes('.') ? '' : 'UnityEditor.ShaderGraph.') + type,
    m_ObjectId: id(name),
    ...data,
  })
  return name
}

// Slots ----------------------------------------------------------------------------
const xyzw = (n, v = 0) => Object.fromEntries(['x', 'y', 'z', 'w'].slice(0, n).map((k) => [k, v]))
const kinds = {
  1: ['Vector1MaterialSlot', () => ({ m_Value: 0, m_DefaultValue: 0, m_Labels: [] })],
  2: [
    'UVMaterialSlot',
    () => ({ m_Value: xyzw(2), m_DefaultValue: xyzw(2), m_Labels: [], m_Channel: 0 }),
  ],
  3: ['Vector3MaterialSlot', () => ({ m_Value: xyzw(3), m_DefaultValue: xyzw(3), m_Labels: [] })],
  4: ['Vector4MaterialSlot', () => ({ m_Value: xyzw(4), m_DefaultValue: xyzw(4), m_Labels: [] })],
  bool: ['BooleanMaterialSlot', () => ({ m_Value: false, m_DefaultValue: false })],
  texture: ['Texture2DMaterialSlot', () => ({ m_BareResource: false })],
  textureIn: [
    'Texture2DInputMaterialSlot',
    () => ({
      m_BareResource: false,
      m_Texture: { m_SerializedTexture: '', m_Guid: '' },
      m_DefaultType: 0,
    }),
  ],
  sampler: ['SamplerStateMaterialSlot', () => ({ m_BareResource: false })],
  position: [
    'PositionMaterialSlot',
    () => ({ m_Value: xyzw(3), m_DefaultValue: xyzw(3), m_Labels: [], m_Space: 0 }),
  ],
  normal: [
    'NormalMaterialSlot',
    () => ({ m_Value: xyzw(3), m_DefaultValue: xyzw(3), m_Labels: [], m_Space: 0 }),
  ],
  tangent: [
    'TangentMaterialSlot',
    () => ({ m_Value: xyzw(3), m_DefaultValue: xyzw(3), m_Labels: [], m_Space: 0 }),
  ],
  normalTS: [
    'NormalMaterialSlot',
    () => ({ m_Value: xyzw(3), m_DefaultValue: xyzw(3), m_Labels: [], m_Space: 3 }),
  ],
  colour: [
    'ColorRGBMaterialSlot',
    () => ({
      m_Value: xyzw(3),
      m_DefaultValue: xyzw(3),
      m_Labels: [],
      m_ColorMode: 0,
      m_DefaultColor: { r: 0, g: 0, b: 0, a: 1 },
    }),
  ],
}
// A slot is [id, name, kind, output?, shader name?]. Stages: 1 vertex, 2 fragment, 3 both.
function node(
  type,
  name,
  title,
  [x, y, width = 208, height = 120],
  slots,
  data = {},
  stage = 3,
  version = 0,
) {
  add(
    type,
    name,
    {
      m_Group: { m_Id: '' },
      m_Name: title,
      m_DrawState: { m_Expanded: true, m_Position: { serializedVersion: '2', x, y, width, height } },
      m_Slots: slots.map(([slot]) => ref(name + '#' + slot)),
      synonyms: [],
      m_Precision: 0,
      m_PreviewExpanded: false,
      m_DismissedVersion: 0,
      m_PreviewMode: 0,
      m_CustomColors: { m_SerializableColors: [] },
      ...data,
    },
    version,
  )
  nodes.push(name)
  for (const [slot, label, kind, out = false, code = label] of slots) {
    const [slotType, value] = kinds[kind]
    add(slotType, name + '#' + slot, {
      m_Id: slot,
      m_DisplayName: label,
      m_SlotType: out ? 1 : 0,
      m_Hidden: false,
      m_ShaderOutputName: code,
      m_StageCapability: stage,
      ...value(),
    })
  }
  return name
}
const link = (from, output, to, input) =>
  edges.push({
    m_OutputSlot: { m_Node: ref(from), m_SlotId: output },
    m_InputSlot: { m_Node: ref(to), m_SlotId: input },
  })

// Blackboard: the names that the importer and Foliage.shader use -----------------------
function property(type, reference, label, value, data = {}) {
  const generated = '_' + label.replace(/\W+/g, '_')
  properties.push(
    add(
      'UnityEditor.ShaderGraph.Internal.' + type,
      reference,
      {
        m_Guid: { m_GuidSerialized: guid(reference) },
        m_Name: label,
        m_DefaultRefNameVersion: 1,
        m_RefNameGeneratedByDisplayName: label,
        m_DefaultReferenceName: generated,
        m_OverrideReferenceName: reference,
        m_GeneratePropertyBlock: true,
        m_UseCustomSlotLabel: false,
        m_CustomSlotLabel: '',
        m_DismissedVersion: 0,
        m_Precision: 0,
        overrideHLSLDeclaration: false,
        hlslDeclarationOverride: 0,
        m_Hidden: false,
        m_Value: value,
        ...data,
      },
      type.startsWith('Vector') ? 1 : 0,
    ),
  )
}
const texture = (reference, label, kind, main = false) =>
  property(
    'Texture2DShaderProperty',
    reference,
    label,
    { m_SerializedTexture: '', m_Guid: '' },
    {
      isMainTexture: main,
      useTilingAndOffset: false,
      m_Modifiable: true,
      m_DefaultType: kind,
    },
  )
const vector = (reference, label, [x, y, z, w]) =>
  property('Vector4ShaderProperty', reference, label, { x, y, z, w })
const float = (reference, label, value, range = null) =>
  property('Vector1ShaderProperty', reference, label, value, {
    m_FloatType: range ? 1 : 0,
    m_RangeValues: { x: range?.[0] ?? 0, y: range?.[1] ?? 1 },
  })
texture('_MainTex', 'Albedo', 0, true)
texture('_NormalMap', 'Tangent normals', 3)
texture('_ORM', 'Occlusion, roughness, metallic', 0)
vector('_Motion', 'Strength, speed, flutter, Hz', [0.78, 1, 1, 0])
vector('_Shape', 'Height, direction XZ', [10, 1, 0, 0])
float('_Leaf', 'Leaf cutout', 0)
float('_Opacity', 'Coverage', 1, [0, 1])
vector('_Underside', 'Linear underside RGB and mix', [1, 1, 1, 0])
float('_Transmission', 'Leaf transmission', 1)
float('_GraphUnlit', 'Use baked lighting', 0)
float('_Cutoff', 'Alpha cutoff', 0.43, [0, 1])

// Nodes ----------------------------------------------------------------------------
const custom = (name, at, slots) =>
  node(
    'CustomFunctionNode',
    name,
    name + ' (Custom Function)',
    at,
    slots,
    {
      m_SourceType: 0,
      m_FunctionName: name,
      m_FunctionSource: library,
      m_FunctionSourceUsePragmas: true,
      m_FunctionBody: 'Enter function body here...',
    },
    3,
    1,
  )
const block = (name, stage, slot, kind, label) =>
  node(
    'BlockNode',
    name,
    name,
    [0, 0, 0, 0],
    [[0, label, kind, false, slot]],
    { m_SerializedDescriptor: name },
    stage,
  )

node(
  'PositionNode',
  'position',
  'Position',
  [-1100, -360],
  [[0, 'Out', 3, true]],
  { m_Space: 0, m_PositionSource: 0 },
  3,
  1,
)
node('NormalVectorNode', 'normal', 'Normal Vector', [-1100, -220], [[0, 'Out', 3, true]], { m_Space: 0 })
node('UVNode', 'weights', 'UV', [-1100, -80, 145], [[0, 'Out', 4, true]], { m_OutputChannel: 2 })
node(
  'TimeNode',
  'time',
  'Time',
  [-1100, 60, 80],
  [
    [0, 'Time', 1, true],
    [1, 'Sine Time', 1, true],
    [2, 'Cosine Time', 1, true],
    [3, 'Delta Time', 1, true],
    [4, 'Smooth Delta', 1, true],
  ],
)
custom(
  'TreeGenSway',
  [-700, -260],
  [
    [0, 'Position', 3],
    [1, 'Normal', 3],
    [2, 'Weights', 4],
    [3, 'Time', 1],
    [4, 'Out', 3, true],
  ],
)
link('position', 0, 'TreeGenSway', 0)
link('normal', 0, 'TreeGenSway', 1)
link('weights', 0, 'TreeGenSway', 2)
link('time', 0, 'TreeGenSway', 3)

const samples = [
  ['_MainTex', 'Albedo', 260],
  ['_NormalMap', 'Tangent normals', 520],
  ['_ORM', 'Occlusion, roughness, metallic', 780],
]
for (const [map, label, y] of samples) {
  node(
    'PropertyNode',
    map + ' property',
    'Property',
    [-1460, y, 200, 36],
    [[0, label, 'texture', true, 'Out']],
    {
      m_Property: ref(map),
    },
  )
  const sample = map + ' sample'
  node(
    'SampleTexture2DNode',
    sample,
    'Sample Texture 2D',
    [-1100, y, 160, 180],
    [
      [0, 'RGBA', 4, true],
      [4, 'R', 1, true],
      [5, 'G', 1, true],
      [6, 'B', 1, true],
      [7, 'A', 1, true],
      [1, 'Texture', 'textureIn'],
      [2, 'UV', 2],
      [3, 'Sampler', 'sampler'],
    ],
    { m_TextureType: 0, m_NormalMapSpace: 0, m_EnableGlobalMipBias: true, m_MipSamplingMode: 0 },
    2,
  )
  link(map + ' property', 0, sample, 1)
}
node('VertexColorNode', 'tint', 'Vertex Color', [-1100, 160, 120, 96], [[0, 'Out', 4, true]])
node(
  'IsFrontFaceNode',
  'front',
  'Is Front Face',
  [-880, 440, 120, 77],
  [[0, 'Out', 'bool', true]],
  {},
  2,
)
node('ScreenPositionNode', 'pixel', 'Screen Position', [-1100, 1040, 148, 130], [[0, 'Out', 4, true]], {
  m_ScreenSpaceType: 4,
})
custom(
  'TreeGenColour',
  [-700, 200],
  [
    [0, 'Texture', 3],
    [1, 'Tint', 3],
    [2, 'Front', 'bool'],
    [3, 'Out', 3, true],
  ],
)
link('_MainTex sample', 0, 'TreeGenColour', 0)
link('tint', 0, 'TreeGenColour', 1)
link('front', 0, 'TreeGenColour', 2)
custom(
  'TreeGenNormal',
  [-700, 480],
  [
    [0, 'Texture', 3],
    [1, 'Front', 'bool'],
    [2, 'Out', 3, true],
  ],
)
link('_NormalMap sample', 0, 'TreeGenNormal', 0)
link('front', 0, 'TreeGenNormal', 1)
custom(
  'TreeGenShading',
  [-380, 640],
  [
    [0, 'Colour', 3],
    [1, 'ORM', 3],
    [2, 'Base', 3, true],
    [3, 'Metallic', 1, true],
    [4, 'Smoothness', 1, true],
    [5, 'Occlusion', 1, true],
    [6, 'Emission', 3, true],
  ],
)
link('TreeGenColour', 3, 'TreeGenShading', 0)
link('_ORM sample', 0, 'TreeGenShading', 1)
custom(
  'TreeGenOpacity',
  [-700, 960],
  [
    [0, 'Alpha', 1],
    [1, 'Pixel', 4],
    [2, 'Out', 1, true],
  ],
)
link('_MainTex sample', 7, 'TreeGenOpacity', 0)
link('pixel', 0, 'TreeGenOpacity', 1)
node('PropertyNode', 'cutoff', 'Property', [-380, 960, 140, 36], [[0, 'Alpha cutoff', 1, true, 'Out']], {
  m_Property: ref('_Cutoff'),
})

const vertex = [
  block('VertexDescription.Position', 1, 'Position', 'position', 'Position'),
  block('VertexDescription.Normal', 1, 'Normal', 'normal', 'Normal'),
  block('VertexDescription.Tangent', 1, 'Tangent', 'tangent', 'Tangent'),
]
link('TreeGenSway', 4, vertex[0], 0)
const fragment = [
  ['BaseColor', 'colour', 'Base Color', 'TreeGenShading', 2],
  ['NormalTS', 'normalTS', 'Normal (Tangent Space)', 'TreeGenNormal', 2],
  ['Metallic', 1, 'Metallic', 'TreeGenShading', 3],
  ['Smoothness', 1, 'Smoothness', 'TreeGenShading', 4],
  ['Emission', 'colour', 'Emission', 'TreeGenShading', 6],
  ['Occlusion', 1, 'Ambient Occlusion', 'TreeGenShading', 5],
  ['Alpha', 1, 'Alpha', 'TreeGenOpacity', 2],
  ['AlphaClipThreshold', 1, 'Alpha Clip Threshold', 'cutoff', 0],
].map(([slot, kind, label, from, output]) => {
  const name = block('SurfaceDescription.' + slot, 2, slot, kind, label)
  link(from, output, name, 0)
  return name
})

// URP Lit: opaque with cutouts, both faces, and motion vectors for the wind.
add(
  'UnityEditor.Rendering.Universal.ShaderGraph.UniversalLitSubTarget',
  'lit',
  {
    m_WorkflowMode: 1,
    m_NormalDropOffSpace: 0,
    m_ClearCoat: false,
    m_BlendModePreserveSpecular: true,
  },
  2,
)
add(
  'UnityEditor.Rendering.Universal.ShaderGraph.UniversalTarget',
  'urp',
  {
    m_Datas: [],
    m_ActiveSubTarget: ref('lit'),
    m_AllowMaterialOverride: false,
    m_SurfaceType: 0,
    m_ZTestMode: 4,
    m_ZWriteControl: 0,
    m_AlphaMode: 0,
    m_RenderFace: 0,
    m_AlphaClip: true,
    m_CastShadows: true,
    m_ReceiveShadows: true,
    m_DisableTint: false,
    m_AdditionalMotionVectorMode: 1,
    m_AlembicMotionVectors: false,
    m_SupportsLODCrossFade: false,
    m_CustomEditorGUI: '',
    m_SupportVFX: false,
  },
  1,
)
add('CategoryData', 'category', { m_Name: '', m_ChildObjectList: properties.map(ref) })

const graph = {
  m_SGVersion: 3,
  m_Type: 'UnityEditor.ShaderGraph.GraphData',
  m_ObjectId: id('graph'),
  m_Properties: properties.map(ref),
  m_Keywords: [],
  m_Dropdowns: [],
  m_CategoryData: [ref('category')],
  m_Nodes: nodes.map(ref),
  m_GroupDatas: [],
  m_StickyNoteDatas: [],
  m_Edges: edges,
  m_VertexContext: { m_Position: { x: 0, y: -260 }, m_Blocks: vertex.map(ref) },
  m_FragmentContext: { m_Position: { x: 0, y: 200 }, m_Blocks: fragment.map(ref) },
  m_PreviewData: {
    serializedMesh: { m_SerializedMesh: '{"mesh":{"instanceID":0}}', m_Guid: '' },
    preventRotation: false,
  },
  m_Path: 'TreeGen',
  m_GraphPrecision: 0,
  m_PreviewMode: 2,
  m_OutputNode: { m_Id: '' },
  m_SubDatas: [],
  m_ActiveTargets: [ref('urp')],
}
const text = [graph, ...objects].map((o) => JSON.stringify(o, null, 4)).join('\n\n') + '\n\n'
if (process.argv.includes('--check')) {
  if (readFileSync(path, 'utf8').replaceAll('\r\n', '\n') !== text)
    throw Error('Write the Unity Shader Graph again with node scripts/unity-graph.js')
} else writeFileSync(path, text)
