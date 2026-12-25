import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'

const folder = 'plugins/unity/Runtime/'
const text = readFileSync(folder + 'FoliageGraph.shadergraph', 'utf8').replaceAll('\r\n', '\n')
const objects = text
  .trim()
  .split(/\n\n(?=\{)/)
  .map((part) => JSON.parse(part))

test('the Unity Shader Graph matches its generator and every link resolves', () => {
  execFileSync(process.execPath, ['scripts/unity-graph.js', '--check'])
  const byId = new Map(objects.map((o) => [o.m_ObjectId, o]))
  assert.equal(byId.size, objects.length)
  JSON.stringify(objects, (key, value) => {
    if (value?.m_Id && typeof value.m_Id === 'string')
      assert.ok(byId.has(value.m_Id), 'Missing ' + value.m_Id)
    return value
  })
  const [graph] = objects
  for (const { m_OutputSlot, m_InputSlot } of graph.m_Edges)
    for (const [end, type] of [
      [m_OutputSlot, 1],
      [m_InputSlot, 0],
    ]) {
      const slots = byId.get(end.m_Node.m_Id).m_Slots.map((s) => byId.get(s.m_Id))
      assert.equal(slots.find((s) => s.m_Id === end.m_SlotId)?.m_SlotType, type)
    }
})

test('the Shader Graph has every property of the standard Unity shader', () => {
  const shader = readFileSync(folder + 'Foliage.shader', 'utf8')
  const names = [...shader.split('SubShader')[0].matchAll(/^\s*(?:\[\w+\]\s*)?(_\w+) \(/gm)].map(
    (m) => m[1],
  )
  const graph = objects.filter((o) => o.m_OverrideReferenceName).map((o) => o.m_OverrideReferenceName)
  assert.deepEqual(graph.sort(), names.sort())
  const importer = readFileSync('plugins/unity/Editor/TreeGenImporter.cs', 'utf8')
  for (const [, name] of importer.matchAll(/mat\.Set\w+\("(_\w+)"/g))
    assert.ok(names.includes(name), name)
})

test('every file of the Unity package has its own id, and the graph finds its functions', () => {
  const ids = new Map()
  for (const file of readdirSync(folder).filter((f) => f.endsWith('.meta')))
    ids.set(/guid: (\w{32})/.exec(readFileSync(folder + file, 'utf8'))[1], file)
  assert.equal(ids.size, readdirSync(folder).filter((f) => !f.endsWith('.meta')).length)
  const code = readFileSync(folder + 'TreeGenGraph.hlsl', 'utf8')
  for (const node of objects.filter((o) => o.m_FunctionName)) {
    assert.equal(ids.get(node.m_FunctionSource), 'TreeGenGraph.hlsl.meta')
    assert.match(code, new RegExp(`void ${node.m_FunctionName}_float\\(`))
  }
  const importer = readFileSync('plugins/unity/Editor/TreeGenImporter.cs', 'utf8')
  for (const [, id] of importer.matchAll(/GUIDToAssetPath\("(\w+)"\)/g)) assert.ok(ids.has(id))
})
