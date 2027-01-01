import { createGrowthClip, createTreeRig, createWindClip, createTreeColliders } from '../src/index.js'
import { glb, rigFBX, download } from './export.js'
import { bakeColours } from './colour-bake.js'
import { svg } from './icons.js'
import { colourTextures } from './preferences.js'
import { rigView } from './rig-view.js'
import './rig.css'

const el = (id) => document.getElementById('rig' + id)

export function rigPanel(notify) {
  const dialog = el('Dialog'),
    save = el('Download'),
    label = save.querySelector('span')
  let tree,
    rig,
    file,
    view,
    collision,
    effects,
    foliage,
    saving = false
  const motion = { showBones: true, paused: matchMedia('(prefers-reduced-motion: reduce)').matches }
  function fail(error) {
    el('Error').textContent = error.message
    el('Error').hidden = false
  }
  function preview() {
    if (!rig) return
    const count = +el('Count').value
    const draws = rig.children.filter((m) => m.isSkinnedMesh).length
    el('Stats').textContent =
      rig.skeleton.bones.length +
      ' bones · ' +
      rig.stats.triangles.toLocaleString('en-US') +
      (count === 1 ? ' tris · ' : ' tris each · ') +
      draws +
      ' mesh draw' +
      (draws === 1 ? '' : 's')
    view?.show(rig, count)
  }
  const build = (model) =>
    createTreeRig(model, { profile: el('Detail').value, maxBones: +el('Budget').value, foliage })
  const share = (id) => +el(id).value / 100
  const growth = () => ({
    duration: +el('GrowthDuration').value,
    fps: +el('GrowthFps').value,
    hold: share('GrowthHold'),
    start: share('GrowthStart'),
    end: share('GrowthEnd'),
    branchTime: share('GrowthBranch'),
    trunkFirst: share('GrowthTrunk'),
    variation: share('GrowthVariation'),
    easing: el('GrowthEasing').value,
    back: el('GrowthBack').checked,
    seed: tree?.recipe.seed ?? 1,
  })
  function rebuild() {
    el('Error').hidden = true
    save.disabled = true
    rig?.dispose()
    rig = null
    el('Stats').textContent = ''
    try {
      rig = build(tree)
      save.disabled = false
      preview()
    } catch (error) {
      view?.clear()
      fail(error)
    }
  }
  function settings() {
    motion.strength = +el('Strength').value / 100
    motion.speed = +el('Speed').value
    motion.direction = +el('Direction').value
    motion.radius = +el('Radius').value / 100
    const growing = el('Growth').checked
    motion.growth = growing ? growth() : null
    motion.growthAt = +el('GrowthAt').value / 100
    for (const input of el('GrowthPanel').querySelectorAll('input, select'))
      if (input !== el('Growth')) input.disabled = !growing
    el('GrowthTime').textContent = growing ? motion.growth.duration + ' s' : ''
    for (const input of dialog.querySelectorAll('input[type=range]')) {
      input.style.setProperty('--pct', (100 * (input.value - input.min)) / (input.max - input.min) + '%')
      input.nextElementSibling.value =
        (input.step === 'any' ? Math.round(input.value) : input.value) +
        (input.dataset.unit ?? (input === el('Speed') ? '×' : input === el('Direction') ? '°' : '%'))
    }
    el('Duration').textContent = el('Clip').checked ? +(6 / motion.speed).toFixed(2) + ' s' : 'Bind pose'
    el('Bones').setAttribute('aria-pressed', motion.showBones)
    el('Pause').setAttribute('aria-label', motion.paused ? 'Play motion' : 'Pause motion')
    el('Pause').innerHTML = svg(motion.paused ? 'Play' : 'Pause')
    label.textContent = 'Download ' + el('Format').selectedOptions[0].textContent
    view?.invalidate()
  }
  el('Budget').onchange = el('Detail').onchange = rebuild
  el('Count').onchange = preview
  for (const input of dialog.querySelectorAll('input')) input.oninput = settings
  el('Format').onchange = el('GrowthEasing').onchange = el('GrowthFps').onchange = settings
  el('Growth').oninput = () => {
    if (el('Growth').checked) el('GrowthAt').value = motion.paused ? 50 : 0
    settings()
  }
  // Dragging the slider stops the clip at that moment.
  el('GrowthAt').oninput = () => {
    motion.paused = true
    settings()
  }
  motion.onGrowth = (time) => {
    el('GrowthAt').value = 100 * time
    el('GrowthAt').style.setProperty('--pct', 100 * time + '%')
    el('GrowthAt').nextElementSibling.value = Math.round(100 * time) + '%'
  }
  el('Bones').onclick = () => {
    motion.showBones = !motion.showBones
    settings()
  }
  el('Pause').onclick = () => {
    motion.paused = !motion.paused
    settings()
  }
  el('Push').onclick = () => view?.push()
  el('Close').onclick = () => dialog.close()
  dialog.oncancel = (e) => {
    if (saving) e.preventDefault()
  }
  dialog.onclose = () => {
    view?.dispose()
    rig?.dispose()
    view = rig = tree = null
    document.getElementById('export').focus()
  }
  save.onclick = async () => {
    if (!rig || saving) return
    dialog.inert = saving = true
    label.textContent = 'Preparing…'
    let baked, painted
    try {
      const format = el('Format').value
      const clips = el('Clip').checked ? [createWindClip(rig, motion)] : []
      if (el('Growth').checked)
        clips.push(
          createGrowthClip(rig, { ...growth(), ...(el('GrowthWind').checked && { wind: motion }) }),
        )
      if (effects && el('Effects').checked) {
        baked = effects()
        painted = build(baked.dress(tree))
      }
      const model = painted ?? rig
      const data =
        format === 'fbx'
          ? rigFBX(model, clips)
          : await glb(
              colourTextures() ? bakeColours(model) : model,
              format === 'glb',
              createTreeColliders(tree, collision),
              clips,
            )
      download(data, file + '-rig.' + format)
      dialog.close()
      notify('Skeletal mesh exported')
    } catch (error) {
      fail(error)
    } finally {
      painted?.dispose()
      baked?.dispose()
      dialog.inert = saving = false
      settings()
    }
  }
  return (model, lod, filename, bake) => {
    if (dialog.open) return
    tree = model
    file = filename
    collision = lod.collision
    foliage = lod.foliage
    effects = bake
    el('EffectsRow').hidden = !bake
    el('Name').textContent = tree.name
    el('Detail').options[0].textContent = tree.recipe.detail === 'closeup' ? 'Close-up' : 'Balanced'
    el('Detail').value = lod.profile
    const stem = !!(tree.recipe.asset || tree.recipe.planes)
    el('BudgetRow').hidden = stem
    el('Stem').hidden = !stem
    settings()
    dialog.showModal()
    try {
      view = rigView(el('View'), motion)
    } catch {
      el('View').textContent = 'WebGL preview unavailable'
    }
    rebuild()
  }
}
