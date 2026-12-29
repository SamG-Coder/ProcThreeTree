import { pinePreset } from '../src/rules.js'
import { closeExportMenu } from './export-menu.js'
import { languages, setLanguage } from './locales/index.js'
import { syncPicker } from './picker.js'

const key = 'treegen-foliage-v1'
const defaults = {
  pine: 100,
  tree: 100,
  cutout: false,
  language: 'auto',
  unity: 'standard',
  maps: 'obj',
  normals: 'opengl',
  colours: false,
}
const percent = (n) => (Number.isInteger(n) && n >= 0 && n <= 100 ? n : 100)
export function readPreferences() {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    if (value)
      return {
        pine: percent(value.pine),
        tree: percent(value.tree),
        cutout: value.cutout === true,
        unity: value.unity === 'graph' ? 'graph' : 'standard',
        maps: value.maps === 'gltf' ? 'gltf' : 'obj',
        normals: value.normals === 'directx' ? 'directx' : 'opengl',
        colours: value.colours === true,
        language: languages.includes(value.language) ? value.language : 'auto',
      }
  } catch {
    // Browser storage may be disabled for an offline file or embedded editor.
  }
  return { ...defaults }
}
const current = readPreferences()
export const exportCutout = () => current.cutout
// Which shader the Unity plugin gives an exported tree: standard or graph.
export const unityShader = () => current.unity
// Which way up the PNGs of Export → PBR textures are, and where their normals point.
export const textureOptions = () => ({
  maps: current.maps,
  normals: current.normals,
  colours: current.colours,
})
// Whether GLB and glTF carry the plant's colours in the textures instead of the vertices.
export const colourTextures = () => current.colours

// Called only when starting a fresh specimen. Projects, undo, edits and
// the package API stay independent of this browser's preferences.
export function presetOpacity(species) {
  if (!species) return {}
  return { leafOpacity: (pinePreset(species) ? current.pine : current.tree) / 100 }
}

export function setupPreferences(notify) {
  setLanguage(current.language)
  window.addEventListener('languagechange', () => {
    if (current.language === 'auto') setLanguage('auto')
  })
  const el = (id) => document.getElementById(id)
  const dialog = el('preferences')
  el('colourTextures').checked = current.colours
  el('colourTextures').onchange = (event) => {
    current.colours = event.target.checked
    try {
      localStorage.setItem(key, JSON.stringify(current))
    } catch {
      // The choice still applies to this session.
    }
  }
  const types = ['pine', 'tree']
  function fill(values) {
    for (const type of types) {
      const input = el(type + 'Opacity')
      input.value = values[type]
      input.oninput()
    }
    el('forceCutout').checked = values.cutout
    el('unityShader').value = values.unity
    syncPicker(el('unityShader'))
    el('mapLayout').value = values.maps
    syncPicker(el('mapLayout'))
    el('mapNormals').value = values.normals
    syncPicker(el('mapNormals'))
    el('studioLanguage').value = values.language
    syncPicker(el('studioLanguage'))
  }
  for (const type of types) {
    const input = el(type + 'Opacity')
    const range = el(type + 'Range')
    range.oninput = () => {
      input.value = range.value
      input.oninput()
    }
    input.oninput = () => {
      if (input.validity.valid) {
        range.value = input.value
        range.style.setProperty('--pct', range.value + '%')
      }
      el(type + 'Mode').value = !input.validity.valid
        ? '0–100'
        : input.valueAsNumber === 100
          ? 'MASK'
          : 'BLEND'
    }
  }
  function openSettings() {
    closeExportMenu()
    fill(current)
    dialog.showModal()
    dialog.querySelector('.preferencesBody').scrollTop = 0
  }
  for (const id of ['openSettings', 'exportSettings', 'settingsShortcut']) el(id).onclick = openSettings
  el('cancelPreferences').onclick = () => dialog.close()
  el('restorePreferences').onclick = () => fill(defaults)
  el('preferencesForm').onsubmit = (event) => {
    event.preventDefault()
    for (const type of types) current[type] = el(type + 'Opacity').valueAsNumber
    current.cutout = el('forceCutout').checked
    current.unity = el('unityShader').value
    current.maps = el('mapLayout').value
    current.normals = el('mapNormals').value
    const changed = current.language !== el('studioLanguage').value
    current.language = el('studioLanguage').value
    if (changed) setLanguage(current.language)
    dialog.close()
    try {
      localStorage.setItem(key, JSON.stringify(current))
      notify(
        changed ? 'Settings saved.' : 'Settings saved. Select or reset a tree to use its new opacity.',
      )
    } catch {
      notify('Browser storage unavailable. Settings apply to this session only.')
    }
  }
}
