const report = (body) => fetch('/result', { method: 'POST', body })
const el = (id) => document.getElementById(id)
const check = (ok, message) => { if (!ok) throw Error([message, el('hangingStatus')?.textContent, el('toast').textContent].join(' · ')) }
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const until = async (fn, message) => {
  const end = performance.now() + 40000
  while (!(await fn())) {
    check(performance.now() < end, message)
    await wait(50)
  }
}
const save = async () => {
  let downloaded
  const original = URL.createObjectURL
  URL.createObjectURL = (blob) => { downloaded = blob; return original(blob) }
  try { el('save').click() } finally { URL.createObjectURL = original }
  return JSON.parse(await downloaded.text())
}
const planted = async () => (await save()).prefabs.filter((p) => p.hanging)
window.addEventListener('load', async () => {
  try {
    await until(() => el('busy').hidden, 'Initial tree not ready')
    await el('sceneDesigner').onclick()
    // Brushes aim with the camera of the last drawn frame.
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
    const canvas = el('viewport').querySelector('canvas')
    canvas.setPointerCapture = canvas.releasePointerCapture = () => {}
    canvas.hasPointerCapture = () => true
    const { left, top, width, height } = canvas.getBoundingClientRect()
    const x = left + width * 0.6, y = top + height * 0.6
    const pointer = (type, px, py) => canvas.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, clientX: px, clientY: py, pointerId: 1, isPrimary: true,
      pointerType: 'mouse', button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1,
    }))
    const stroke = (from, to) => {
      pointer('pointerdown', from, y)
      for (let i = 1; i <= 8; i++) pointer('pointermove', from + ((to - from) * i) / 8, y)
      pointer('pointerup', to, y)
    }
    const key = (name) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }))
    const plant = (name) => document.querySelector(`#hangingPlants [data-plant="${name}"]`)

    key('5')
    check(!el('hangingPanel').hidden && el('hangingPanel').offsetHeight && plant('English Ivy').ariaPressed === 'true',
      'Key 5 did not open the hanging plants')
    check(document.querySelectorAll('#hangingPlants button').length === 10, 'Plants missing')
    plant('English Ivy').click()
    check(plant('English Ivy').ariaPressed === 'true', 'The last plant was removed')

    stroke(x, x + 60)
    await until(async () => (await planted()).length === 1, 'Stroke grew nothing')
    const [first] = await planted()
    check(first.hanging.area.length > 1 && first.hanging.plants[0].name === 'English Ivy', 'Area not stored')

    plant('Bougainvillea').click()
    await until(async () => (await planted())[0]?.hanging.plants.length === 2, 'Second plant not grown')
    check((await planted()).length === 1, 'Editing made a second group')
    el('undo').click()
    await until(async () => (await planted())[0]?.hanging.plants.length === 1, 'Undo kept the second plant')
    el('redo').click()
    await until(async () => (await planted())[0]?.hanging.plants.length === 2, 'Redo lost the second plant')

    document.querySelector('[data-brush="trim"]').click()
    const before = (await planted())[0].hanging.area.length
    pointer('pointerdown', x, y)
    pointer('pointerup', x, y)
    await until(async () => ((await planted())[0]?.hanging.area.length ?? 0) < before, 'Erase removed nothing')

    // Flat ground offers nothing to climb.
    const climb = () => document.querySelector('[data-brush="climb"]').click()
    const click = (px, py) => {
      pointer('pointerdown', px, py)
      pointer('pointerup', px, py)
    }
    climb()
    check(document.querySelector('[name="hanging-climb"]').parentElement.offsetHeight && !document.querySelector('[name="hanging-brush"]').parentElement.offsetHeight,
      'Climb shows the wrong settings')
    check(/foot of a wall/.test(el('terrainHint').textContent), 'Climb shows the wrong hint')
    const groups = (await planted()).length
    click(x + 120, y + 60)
    await until(() => /Nothing to climb/.test(el('toast').textContent), 'No message on flat ground')
    check((await planted()).length === groups, 'A vine grew on flat ground')

    // A vine climbs a baobab, a second one grows beside it, and Erase takes one whole vine away.
    key('Escape')
    el('sceneAssetSearch').value = 'African Baobab'
    el('sceneAssetSearch').oninput()
    const card = () => el('scenePrefabs').querySelector('[data-species="African Baobab"]')
    await until(card, 'No baobab in the library')
    card().click()
    canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y - 60 }))
    click(x, y - 60)
    await until(async () => (await save()).entities.length === groups + 1, 'No baobab placed')
    key('Escape')
    const tree = (await save()).entities.at(-1)
    el('sceneEntities').querySelector(`[data-entity="${tree.id}"]`).click()
    key('f')
    for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
    key('5')
    climb()
    const cx = left + width / 2
    const vines = async () => {
      const { entities, prefabs } = await save()
      return entities.reduce((sum, e) => sum + (prefabs.find((p) => p.id === e.prefab)?.hanging?.roots?.length ?? 0), 0)
    }
    // Growing takes seconds on a slow computer. A click before it ends plants another vine.
    const grown = () => until(() => el('hangingStatus').textContent !== 'Growing…', 'Still growing')
    // The thick trunk stands in the middle of the framed view, below the crown.
    // The tree and the view may still settle, so the search starts again until a click lands.
    let cy
    for (const end = performance.now() + 30000; !(await vines()) && performance.now() < end; )
      for (cy = top + height * 0.5; cy < top + height * 0.8; cy += 12) {
        click(cx, cy)
        await grown()
        if (await vines()) break
      }
    check((await vines()) === 1, 'No vine on the trunk')
    click(cx + 3, cy)
    await until(async () => (await vines()) === 2, 'The second vine did not grow')
    await grown()
    el('toast').textContent = ''
    click(cx + 60, top + height * 0.9)
    await until(() => /Nothing to climb/.test(el('toast').textContent), 'No message beside the vines')
    await grown()
    check((await vines()) === 2, 'A click on open ground was kept as a root')
    document.querySelector('[data-brush="trim"]').click()
    click(cx, cy)
    await until(async () => (await vines()) === 1, 'Erase did not take one vine')
    el('undo').click()
    await until(async () => (await vines()) === 2, 'Undo did not bring the vine back')

    key('Escape')
    check(el('hangingPanel').offsetHeight === 0, 'Escape did not close the tool')
    const project = await save()
    const files = new DataTransfer()
    files.items.add(new File([JSON.stringify(project)], 'scene.json', { type: 'application/json' }))
    el('file').files = files.files
    await el('file').onchange({ target: el('file') })
    const again = await save()
    check(JSON.stringify(again.prefabs) === JSON.stringify(project.prefabs) && again.models.length === project.models.length,
      'Reopening changed the plants')

    const entity = again.entities.find((e) => again.prefabs.find((p) => p.id === e.prefab)?.hanging)
    el('sceneEntities').querySelector(`[data-entity="${entity.id}"]`).click()
    check(el('editHanging').offsetHeight, 'No edit button for selected plants')
    el('editHanging').click()
    check(el('hangingPanel').offsetHeight && plant('Bougainvillea').ariaPressed === 'true', 'Edit did not load the plants')
    const seed = entity && (await planted())[0].hanging.seed
    el('hangingShuffle').click()
    await until(async () => (await planted())[0].hanging.seed !== seed, 'New shape did not regrow')
    await report('PASS Hanging plants: paint, mix, climb, undo, erase, reopen and edit')
  } catch (error) {
    await report('FAIL ' + error.stack)
  }
})
