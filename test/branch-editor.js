// Run after npm run build, with CHROME pointing to a Chromium executable.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { delimiter, isAbsolute, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const chrome = process.env.CHROME || 'chromium'
const executablePath = isAbsolute(chrome)
  ? chrome
  : process.env.PATH.split(delimiter)
      .map((dir) => join(dir, chrome))
      .find(existsSync)
if (!executablePath) throw Error('Set CHROME to a Chromium executable')
const browser = await chromium.launch({
  executablePath,
  args: ['--enable-unsafe-swiftshader', '--use-angle=' + (process.env.BRANCH_ANGLE || 'swiftshader')],
})
const errors = []
try {
  const p = await browser.newPage({
    viewport: { width: 1512, height: 932 },
    offline: true,
    reducedMotion: 'reduce',
  })
  p.setDefaultTimeout(30000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|INVALID_OPERATION/.test(m.text()))
      errors.push(m.text().slice(0, 500))
  })
  const wait = () =>
    p.waitForFunction(() => document.getElementById('busy').hidden && !document.body.inert)
  const call = (name, args = {}) =>
    p.evaluate(([name, arg]) => window.treeGenStudio.call('treegen_' + name, arg), [name, args])
  const click = (selector) => p.locator(selector).click()
  const out = 'dist/test/branches'
  mkdirSync(out, { recursive: true })
  const download = async (id) => {
    const [d] = await Promise.all([
      p.waitForEvent('download'),
      p.evaluate((id) => document.getElementById(id).click(), id),
    ])
    const path = out + '/' + d.suggestedFilename()
    await d.saveAs(path)
    await wait()
    return readFileSync(path)
  }

  const state = async () => (await call('state')).model
  const sketch = async () => (await state()).branchSketch
  const press = async (key) => {
    await p.keyboard.press(key)
    await wait()
  }
  const button = async (selector) => {
    await click(selector)
    await wait()
  }
  const shot = async (name) => p.screenshot({ path: out + '/' + name + '.png' })
  const area = async () => p.locator('#viewport canvas:not(#branchInk)').boundingBox()
  const move = async ([x, y], steps = 1) => {
    const rect = await area()
    await p.mouse.move(rect.x + x * rect.width, rect.y + y * rect.height, { steps })
  }
  async function stroke(start, ...points) {
    await move(start)
    await p.mouse.down()
    for (const pt of points) {
      if (typeof pt === 'number') await p.mouse.wheel(0, pt)
      else await move(pt, 4)
    }
    await p.mouse.up()
    await wait()
  }
  const slider = async (key, value) => {
    await p.locator('#pencil-' + key).evaluate((el, value) => {
      el.value = value
      el.dispatchEvent(new Event('input'))
      el.dispatchEvent(new Event('change'))
    }, value)
    await wait()
  }
  const base = pathToFileURL(resolve('dist/TreeGen.html')).href + '?species=English+Oak&seed=42'
  await p.goto(base)
  await wait()
  const original = await state()
  assert.ok((await call('controls')).deadStubs)
  await button('#scaleFigure')
  await button('#deadStubs')
  assert.equal((await state()).deadStubs.amount, 0.5)
  await button('#deadStubs')
  await button('#scaleFigure')
  assert.deepEqual(await state(), original)
  await button('#wind')
  await press('b')
  await p.locator('#pencilBar').waitFor()
  assert.equal((await call('state')).wind.enabled, false)
  await press('x')
  await stroke([0.5, 0.76])
  assert.equal((await sketch()).branches.length, 1)
  assert.ok(!(await sketch()).trunk)
  await button('#pencilUndo')
  assert.deepEqual(await state(), original)
  await button('#pencilGround')
  await press('Escape')
  assert.deepEqual(await state(), original)
  await button('#pencilGround')
  await stroke([0.5, 0.82], [0.5, 0.58], [0.5, 0.42], [0.5, 0.21])
  const initial = await sketch()
  assert.ok(initial.trunk.points.length >= 5)
  assert.equal(initial.branches.length, 0)
  assert.equal(initial.trunk.shoots, 0)
  const bare = await download('glb')
  const gltf = (data) => JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)))
  assert.ok(gltf(bare).meshes.length >= 1)
  await button('#pencilUndo')
  assert.equal(await sketch(), undefined)
  await button('#pencilRedo')
  assert.deepEqual(await sketch(), initial)

  // Snap to a drawn parent, move a whole fork, then cut and restore it.
  await button('[data-brush="bare"]')
  await stroke([0.5, 0.56], [0.39, 0.52], [0.265, 0.42])
  await stroke([0.5, 0.445], [0.615, 0.38], [0.75, 0.35])
  await stroke([0.39, 0.52], [0.38, 0.435], [0.35, 0.33])
  const originalFork = await sketch()
  assert.deepEqual(
    originalFork.branches.map((b) => b.parent),
    [0, 0, 1],
  )
  await button('[data-branch="1"]')
  await stroke([0.5, 0.56], [0.615, 0.38])
  const grafted = await sketch()
  assert.deepEqual(
    grafted.branches.map((b) => [b.id, b.parent]),
    [
      [2, 0],
      [1, 2],
      [3, 1],
    ],
  )
  await button('#pencilWhorl')
  assert.equal((await sketch()).branches.length, 7)
  await button('#pencilUndo')
  assert.deepEqual(await sketch(), grafted)
  await press('Delete')
  assert.deepEqual(
    (await sketch()).branches.map((b) => b.id),
    [2],
  )
  await press('Control+z')
  assert.deepEqual(await sketch(), grafted)
  await button('#pencilUndo')
  assert.deepEqual(await sketch(), originalFork)
  await button('[data-branch="2"]')
  await stroke([0.75, 0.35], [0.84, 0.26], -120)
  const pulled = (await sketch()).branches[1]
  assert.ok(pulled.points.at(-1)[0] > originalFork.branches[1].points.at(-1)[0] + 0.05)
  assert.ok(pulled.points.at(-1)[2] > originalFork.branches[1].points.at(-1)[2] + 0.008)
  await button('#pencilCrown')
  await slider('reach', 0.8)
  await button('#pencilVary')
  const edited = await sketch()
  assert.equal(edited.branches[1].reach, 0.8)
  assert.equal(edited.branches[1].variation, 1)
  await button('[data-brush="leafy"]')
  await stroke([0.5, 0.68], [0.6, 0.6], 120, [0.704, 0.572])
  const drawn = await sketch()
  assert.equal(drawn.branches.length, 4)
  // A cancelled pointer gesture must not record or leave OrbitControls locked.
  await move([0.5, 0.7])
  await p.mouse.down()
  await move([0.25, 0.68], 3)
  await press('Escape')
  await p.mouse.up()
  assert.deepEqual(await sketch(), drawn)
  await button('[data-branch="0"]')
  await button('#pencilCrown')
  assert.ok((await sketch()).trunk.shoots > 0)
  await shot('shape')
  await press('x')
  const json = await download('save')
  const saved = JSON.parse(json)
  assert.deepEqual(saved.branchSketch, await sketch())
  const model = gltf(await download('glb'))
  assert.ok(model.meshes.length >= 2, 'Wood-only is a view option. Both meshes must export.')
  const obj = await download('objFile')
  assert.match(obj.toString('utf8'), /^f /m)
  await press('x')
  await click('#trees button[title^="Silver Birch ·"]')
  await wait()
  assert.equal((await state()).species, 'Silver Birch')
  assert.deepEqual(await sketch(), saved.branchSketch)
  await button('#pencilDone')
  assert.equal((await call('state')).wind.enabled, true)
  await p
    .locator('#file')
    .setInputFiles({ name: 'drawing.json', mimeType: 'application/json', buffer: json })
  await p.locator('#trees .selected[title^="English Oak ·"]').waitFor()
  await wait()
  assert.deepEqual(await sketch(), saved.branchSketch)
  assert.equal((await state()).species, 'English Oak')
  assert.equal(await p.locator('#branchInk').count(), 0)
  await button('#wind')
  await button('#drawBranches')
  await button('#pencilShape')
  assert.equal(await p.locator('#pencilList button').count(), 5)
  await slider('width', 1.25)
  await button('#pencilDone')
  assert.equal(await p.locator('#panel input[aria-label="Bend"]').count(), 0)
  assert.equal(await p.locator('#deadStubs').count(), 0)
  assert.equal((await call('controls')).deadStubs, undefined)
  const scale = p.locator('#panel input[aria-label="Scale height"]')
  await scale.evaluate((el) => {
    el.value = '12'
    el.dispatchEvent(new Event('input'))
    el.dispatchEvent(new Event('change'))
  })
  await wait()
  assert.equal((await state()).height, 12)
  await button('#editDrawing')
  assert.equal((await sketch()).branches.at(-1).width, 1.25)
  await button('#pencilDone')

  // Trace a reference picture: a tall red bar on white, off centre.
  await p.goto(base + '&view=draw&ground')
  await p.locator('#pencilBar').waitFor()
  await wait()
  const picture = Buffer.from(
    await p.evaluate(() => {
      const c = Object.assign(document.createElement('canvas'), { width: 300, height: 400 })
      const g = c.getContext('2d')
      g.fillStyle = '#fff'
      g.fillRect(0, 0, 300, 400)
      g.fillStyle = '#c00'
      g.fillRect(190, 40, 20, 320)
      return c.toDataURL().split(',')[1]
    }),
    'base64',
  )
  await p
    .locator('#referenceFile')
    .setInputFiles({ name: 'bar.png', mimeType: 'image/png', buffer: picture })
  const image = p.locator('#referenceLayer img')
  await image.first().waitFor()
  await p.waitForTimeout(500)
  const bar = await image.first().boundingBox()
  const canvas = await p.locator('#viewport').boundingBox()
  // The foot of the drawn subject, not the middle of the file, stands on the ground marker.
  const foot = [
    (bar.x + (bar.width * 200) / 300 - canvas.x) / canvas.width,
    (bar.y + (bar.height * 360) / 400 - canvas.y) / canvas.height,
  ]
  assert.ok(Math.abs(foot[0] - 0.5) < 0.02, 'Reference is off centre: ' + foot)
  await stroke(foot, [foot[0], foot[1] - 0.25], [foot[0], foot[1] - 0.5])
  assert.ok((await sketch()).trunk)
  await shot('reference')
  const referenced = await download('save')
  assert.match(JSON.parse(referenced).reference.front.image, /^data:image\/webp;base64,/)
  assert.ok(!JSON.stringify(await call('project')).includes('data:image'))
  await click('#referenceMove')
  await press('Escape')
  assert.equal(await p.locator('#referenceMove').getAttribute('aria-pressed'), 'false')
  assert.ok(await p.locator('#pencilBar').isVisible())
  await click('#referenceRemove')
  assert.equal(await image.count(), 0)
  await button('#pencilDone')
  await p
    .locator('#file')
    .setInputFiles({ name: 'traced.json', mimeType: 'application/json', buffer: referenced })
  await p.waitForTimeout(500)
  await wait()
  await button('#editDrawing')
  assert.equal(await image.count(), 1)
  await button('#pencilDone')
  assert.ok(!(await p.locator('#referenceLayer').isVisible()))

  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto(base + '&view=draw&ground')
  await p.locator('#pencilBar').waitFor()
  await wait()
  await stroke([0.5, 0.79], [0.5, 0.57], [0.5, 0.22])
  await stroke([0.5, 0.56], [0.34, 0.49], [0.17, 0.35])
  assert.equal((await sketch()).branches.length, 1)
  await shot('mobile')
  const box = await p.locator('#pencilBar').boundingBox()
  assert.ok(box.x >= 0 && box.x + box.width <= 390)
  await button('#showControls')
  await p.locator('#pencilFields').waitFor()
  await shot('mobile-inspector')
  assert.deepEqual(errors, [])
  console.log('Branch drawing, connections, edits, project reload, GLB, OBJ and mobile layout passed.')
} finally {
  await browser.close()
}
