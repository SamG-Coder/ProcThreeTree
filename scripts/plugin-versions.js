// Every engine plugin shows the version of TreeGen. Run this after changing it in package.json.
// `--check` only compares.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')

export function pluginVersions(version = JSON.parse(read('package.json')).version) {
  const [major, minor, patch] = version.split('.').map(Number)
  const tuple = `(${major}, ${minor}, ${patch})`
  return [
    ['plugins/unity/package.json', /(?<=^ {2}"version": ")[^"]+/m, version],
    ['plugins/godot/addons/treegen/plugin.cfg', /(?<=^version=")[^"]+/m, version],
    // Unreal compares the whole number and shows the name.
    [
      'plugins/unreal/TreeGen/TreeGen.uplugin',
      /(?<="Version": )\d+/,
      major * 10000 + minor * 100 + patch,
    ],
    ['plugins/unreal/TreeGen/TreeGen.uplugin', /(?<="VersionName": ")[^"]+/, version],
    ['plugins/blender/treegen.py', /(?<="version": )\([^)]+\)/, tuple],
    ['plugins/giants/treegen_giants.py', /(?<="version": )\([^)]+\)/, tuple],
    ['plugins/giants/treegen_giants.py', /(?<=^VERSION = ")[^"]+/m, version],
  ].map(([file, pattern, wanted]) => ({
    file,
    pattern,
    wanted: `${wanted}`,
    found: read(file).match(pattern)?.[0],
  }))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const old = pluginVersions().filter(({ found, wanted }) => found !== wanted)
  for (const { file, pattern, wanted, found } of old) {
    if (found === undefined) throw Error('No version in ' + file)
    if (!process.argv.includes('--check'))
      writeFileSync(new URL(file, root), read(file).replace(pattern, wanted))
    console.log(`${file}: ${found} → ${wanted}`)
  }
  if (old.length && process.argv.includes('--check')) {
    console.error('Run npm run plugins:version')
    process.exitCode = 1
  }
}
