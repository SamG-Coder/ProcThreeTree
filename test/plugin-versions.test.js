import test from 'node:test'
import assert from 'node:assert/strict'
import { pluginVersions } from '../scripts/plugin-versions.js'

test('every engine plugin shows the version of TreeGen', () => {
  const versions = pluginVersions()
  assert.equal(new Set(versions.map(({ file }) => file)).size, 5)
  for (const { file, found, wanted } of versions)
    assert.equal(found, wanted, `${file}: run npm run plugins:version`)
})
