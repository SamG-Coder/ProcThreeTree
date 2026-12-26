import { Matrix4, Vector3 as V, MathUtils } from 'three'
import { svg } from '../icons.js'
import { cleanReference, sides } from './reference-data.js'

const $ = (id) => document.getElementById(id)
const { clamp } = MathUtils
// Local axes of each picture. A side picture is the tree seen from its right.
const planes = {
  front: { right: new V(1, 0, 0), normal: new V(0, 0, 1) },
  side: { right: new V(0, 0, -1), normal: new V(1, 0, 0) },
}
const flatView = 3
const longest = 1600
const sizeLimit = 900000

// Photos of trees are taken from far away. A long lens gives the same nearly
// parallel view, and keeps every tool that expects a perspective camera.
export function longLens(camera, controls) {
  let normal
  const span = () => Math.tan(MathUtils.degToRad(camera.fov / 2))
  return {
    get on() {
      return normal !== undefined
    },
    set(on) {
      if (on === this.on) return
      const before = span()
      if (on) {
        normal = camera.fov
        camera.fov = flatView
      } else {
        camera.fov = normal
        normal = undefined
      }
      const scale = before / span()
      controls.minDistance *= scale
      controls.maxDistance *= scale
      camera.near *= scale
      camera.far *= scale
      camera.position.sub(controls.target).multiplyScalar(scale).add(controls.target)
      camera.updateProjectionMatrix()
      controls.update()
    },
    // Keep the depth range tight. The camera is up to forty trees away.
    clip(height) {
      if (!this.on) return
      const distance = controls.getDistance()
      camera.near = Math.max(distance * 0.02, distance - height * 8)
      camera.far = distance + height * 40
      camera.updateProjectionMatrix()
    },
  }
}

function canvasOf(source, width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

// Find a tree on a transparent or plain background. Returns its height and the
// foot of its trunk as fractions of the picture, or nothing for a real photo.
export function findSubject({ data, width, height }) {
  const at = (x, y) => (y * width + x) * 4
  const edge = []
  for (let i = 0; i < 16; i++) {
    const x = Math.round((i / 15) * (width - 1)),
      y = Math.round((i / 15) * (height - 1))
    edge.push(at(x, 0), at(0, y), at(width - 1, y))
  }
  const clear = edge.filter((i) => data[i + 3] < 16).length > edge.length * 0.6
  const mean = [0, 1, 2].map((k) => edge.reduce((sum, i) => sum + data[i + k], 0) / edge.length)
  const far = (i) => Math.max(...mean.map((v, k) => Math.abs(data[i + k] - v)))
  if (!clear && edge.filter((i) => far(i) > 16).length > edge.length * 0.12) return
  const solid = (i) => (clear ? data[i + 3] > 40 : far(i) > 34)
  const rows = new Array(height).fill(0)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (solid(at(x, y))) rows[y]++
  const top = rows.findIndex((n) => n > 1),
    bottom = rows.findLastIndex((n) => n > 1)
  if (top < 0 || bottom - top < height * 0.2) return
  let sum = 0,
    count = 0
  for (let y = Math.max(top, bottom - Math.ceil(height * 0.02)); y <= bottom; y++)
    for (let x = 0; x < width; x++)
      if (solid(at(x, y))) {
        sum += x + 0.5
        count++
      }
  return { height: (bottom - top + 1) / height, foot: 1 - (bottom + 1) / height, centre: sum / count / width }
}

export async function readPicture(file) {
  if (!/^image\/(png|jpeg|webp|avif|gif|bmp)$/.test(file.type)) throw Error('Choose a PNG, JPEG or WebP picture.')
  let source
  try {
    source = await createImageBitmap(file)
  } catch {
    throw Error('This picture could not be read. Try a PNG or JPEG copy.')
  }
  try {
    const { width, height } = source
    if (width < 16 || height < 16) throw Error('Choose a larger picture.')
    let scale = Math.min(1, longest / Math.max(width, height)),
      quality = 0.86,
      image
    // Every saved project carries its pictures, so keep them small.
    do {
      const canvas = canvasOf(source, width * scale, height * scale)
      image = canvas.toDataURL('image/webp', quality)
      // Safari cannot write WebP and returns a PNG.
      if (!image.startsWith('data:image/webp') && image.length > sizeLimit && file.type === 'image/jpeg')
        image = canvas.toDataURL('image/jpeg', quality)
      scale *= 0.84
      quality = Math.max(0.6, quality - 0.06)
    } while (image.length > sizeLimit)
    const aspect = width / height
    const k = Math.min(1, 240 / Math.max(width, height))
    const small = canvasOf(source, width * k, height * k)
    const found = findSubject(small.getContext('2d').getImageData(0, 0, small.width, small.height))
    const size = found ? clamp(1 / found.height, 0.2, 5) : 1
    return {
      image,
      aspect,
      size,
      x: found ? (0.5 - found.centre) * size * aspect : 0,
      y: found ? -found.foot * size : 0,
      flip: false,
    }
  } finally {
    source.close()
  }
}

// Pictures sit on planes through the trunk. They are page elements under or
// over the transparent canvas, so no export, capture or trace can include them.
export function referenceImages({ camera, controls, canvas, space, lens, redraw, height, busy, notify, changed, hint }) {
  const layer = document.createElement('div')
  layer.id = 'referenceLayer'
  layer.setAttribute('aria-hidden', 'true')
  const pictures = {}
  let state = {},
    slot = 'front',
    active = false,
    moving = false,
    drag,
    request = 0
  const current = () => state[slot]
  const any = () => sides.some((side) => state[side])

  function draw() {
    if (!active) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      tall = height()
    camera.updateMatrixWorld()
    const eye = new V().subVectors(camera.position, controls.target).normalize()
    const screen = new Matrix4()
      .set(w / 2, 0, 0, w / 2, 0, -h / 2, 0, h / 2, 0, 0, 0, 0, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
    for (const side of sides) {
      const item = state[side],
        img = pictures[side]
      if (!item) {
        img?.remove()
        delete pictures[side]
        continue
      }
      const { right, normal } = planes[side]
      // Fade a picture out before it turns into a sliver.
      const facing = clamp((Math.abs(eye.dot(normal)) - 0.45) / 0.3, 0, 1)
      img.style.opacity = state.opacity * facing
      const high = item.size * tall,
        wide = high * item.aspect,
        sign = item.flip ? -1 : 1
      const pixels = img.clientWidth || 1,
        lines = img.clientHeight || 1
      const corner = right
        .clone()
        .multiplyScalar(item.x * tall - (sign * wide) / 2)
        .add(new V(0, item.y * tall + high, 0))
      const m = new Matrix4()
        .makeBasis(
          right.clone().multiplyScalar((sign * wide) / pixels),
          new V(0, -high / lines, 0),
          normal,
        )
        .setPosition(corner)
        .premultiply(screen)
      // A picture has no thickness, but browsers skip a matrix without a depth axis.
      m.elements.splice(8, 4, 0, 0, 1, 0)
      img.style.transform = 'matrix3d(' + m.elements.map((v) => +v.toPrecision(9)).join() + ')'
    }
  }
  function place() {
    if (!active || !any()) return layer.remove()
    if (state.above) canvas.after(layer)
    else canvas.before(layer)
  }
  function mount() {
    for (const side of sides) {
      const item = state[side]
      if (!item) continue
      const img = (pictures[side] ??= layer.appendChild(new Image()))
      if (img.src !== item.image) {
        img.alt = ''
        img.draggable = false
        img.src = item.image
      }
      // A fixed layout size keeps the transform independent of image loading.
      img.style.width = Math.round(1000 * Math.min(1, item.aspect)) + 'px'
      img.style.height = Math.round(1000 * Math.min(1, 1 / item.aspect)) + 'px'
    }
    place()
    draw()
  }
  function sync() {
    const item = current()
    $('referenceTabs').hidden = !any()
    for (const side of sides) $('reference-' + side).setAttribute('aria-pressed', side === slot)
    $('referenceControls').hidden = !item
    $('referenceHint').hidden = any()
    $('referenceAdd').innerHTML = svg('ImagePlus') + (item ? ' Replace' : ' Add image')
    $('referenceMove').setAttribute('aria-pressed', moving)
    $('referenceMoveHint').hidden = !moving
    $('referenceFlat').setAttribute('aria-pressed', lens.on)
    $('referenceFlip').setAttribute('aria-pressed', !!item?.flip)
    $('referenceBehind').setAttribute('aria-pressed', !state.above)
    $('referenceAbove').setAttribute('aria-pressed', !!state.above)
    canvas.classList.toggle('referenceMove', moving)
    for (const [id, value, text] of [
      ['referenceOpacity', state.opacity ?? 0.6, (v) => Math.round(v * 100) + '%'],
      ['referenceSize', item?.size ?? 1, (v) => +(v * height()).toPrecision(3) + ' m'],
    ]) {
      const input = $(id)
      input.value = value
      input.style.setProperty('--pct', (100 * (value - input.min)) / (input.max - input.min) + '%')
      input.nextElementSibling.textContent = text(value)
    }
  }
  function update(next, done = true) {
    state = next
    mount()
    sync()
    redraw()
    if (done) changed()
  }
  const edit = (patch, done) => current() && update({ ...state, [slot]: { ...current(), ...patch } }, done)
  function move(on) {
    if (moving === (on && !!current())) return
    moving = on && !!current()
    drag = null
    if (moving) {
      const eye = new V().subVectors(camera.position, controls.target).normalize()
      if (Math.abs(eye.dot(planes[slot].normal)) < 0.95) match()
    }
    sync()
    hint()
  }
  // Look straight at the picture with level, nearly parallel lines of sight.
  function match() {
    const item = current()
    if (!item) return false
    lens.set(true)
    const tall = height()
    const bottom = Math.min(0, item.y),
      top = Math.max(1, item.y + item.size)
    const half = Math.max(((top - bottom) * 1.24) / 2, ((Math.abs(item.x) + (item.size * item.aspect) / 2) * 1.1) / camera.aspect)
    const distance = (half * tall) / Math.tan(MathUtils.degToRad(camera.fov / 2))
    controls.minDistance = Math.min(controls.minDistance, distance * 0.1)
    controls.maxDistance = Math.max(controls.maxDistance, distance * 6)
    // Leave room for the toolbar under the roots.
    controls.target.set(0, ((bottom + top) / 2 - half * 0.05) * tall, 0)
    camera.position.copy(controls.target).addScaledVector(planes[slot].normal, distance)
    controls.update()
    lens.clip(tall)
    sync()
    redraw()
    return true
  }
  async function load(file) {
    if (!file) return
    const target = slot,
      id = ++request
    try {
      const picture = await readPicture(file)
      if (id !== request || !active) return
      update({ opacity: 0.6, above: false, ...state, [target]: picture })
      if (!busy()) match()
    } catch (error) {
      notify(error.message)
    }
  }

  $('referenceAdd').onclick = () => $('referenceFile').click()
  $('referenceFile').onchange = (e) => {
    load(e.target.files[0])
    e.target.value = ''
  }
  for (const side of sides)
    $('reference-' + side).onclick = () => {
      slot = side
      move(false)
      sync()
      if (!busy()) match()
    }
  $('referenceView').onclick = match
  $('referenceMove').onclick = () => move(!moving)
  $('referenceFlat').onclick = () => {
    lens.set(!lens.on)
    lens.clip(height())
    sync()
    redraw()
  }
  // Mirror about the trunk, so an aligned picture stays aligned.
  $('referenceFlip').onclick = () => edit({ flip: !current().flip, x: -current().x })
  $('referenceRemove').onclick = () => {
    const { [slot]: gone, ...rest } = state
    moving = false
    slot = sides.find((side) => rest[side]) ?? 'front'
    update(sides.some((side) => rest[side]) ? rest : {})
  }
  $('referenceBehind').onclick = () => update({ ...state, above: false })
  $('referenceAbove').onclick = () => update({ ...state, above: true })
  for (const [id, apply] of [
    ['referenceOpacity', (v, done) => update({ ...state, opacity: v }, done)],
    ['referenceSize', (size, done) => edit({ size, y: (current().y / current().size) * size, x: (current().x / current().size) * size }, done)],
  ]) {
    $(id).oninput = (e) => apply(+e.target.value, false)
    $(id).onchange = (e) => apply(+e.target.value)
  }

  // Drop or paste a picture anywhere in the drawing view.
  const stage = $('stage')
  const carriesFile = (e) => active && [...(e.dataTransfer?.types ?? [])].includes('Files')
  stage.addEventListener('dragover', (e) => {
    if (!carriesFile(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
  })
  stage.addEventListener('drop', (e) => {
    if (!carriesFile(e)) return
    e.preventDefault()
    load(e.dataTransfer.files[0])
  })
  document.addEventListener('paste', (e) => {
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
    if (!active || !file || e.target.matches?.('input:not([type="range"]),textarea')) return
    e.preventDefault()
    load(file)
  })

  // Registered before the branch tools, which share the same canvas.
  const onPlane = (e) => {
    const rect = canvas.getBoundingClientRect()
    const point = space.unproject(new V(e.clientX - rect.left, e.clientY - rect.top, 0), new V())
    return point && [point.dot(planes[slot].right) / height(), point.y / height()]
  }
  const own = (e) => {
    e.stopImmediatePropagation()
    e.preventDefault()
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!moving || e.button !== 0 || !e.isPrimary) return
      own(e)
      const start = onPlane(e)
      if (!start) return
      canvas.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, start, x: current().x, y: current().y }
    },
    true,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (!moving) return
      if (!drag) return e.buttons ? undefined : e.stopImmediatePropagation()
      if (e.pointerId !== drag.id) return
      own(e)
      const p = onPlane(e)
      if (p)
        edit(
          { x: clamp(drag.x + p[0] - drag.start[0], -20, 20), y: clamp(drag.y + p[1] - drag.start[1], -20, 20) },
          false,
        )
    },
    true,
  )
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(
      type,
      (e) => {
        if (!drag || e.pointerId !== drag.id) return
        e.stopImmediatePropagation()
        drag = null
        changed()
      },
      true,
    )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!moving) return
      own(e)
      const p = onPlane(e),
        item = current()
      if (!p) return
      const size = clamp(item.size * Math.exp(-Math.sign(e.deltaY) * 0.03), 0.2, 5),
        k = size / item.size
      edit({ size, x: p[0] + (item.x - p[0]) * k, y: p[1] + (item.y - p[1]) * k })
    },
    { capture: true, passive: false },
  )
  return {
    draw,
    match,
    sync,
    get moving() {
      return moving
    },
    get ready() {
      return !!current()
    },
    stop: () => move(false),
    show(on) {
      active = on
      if (!on) {
        moving = false
        drag = null
        request++
        canvas.classList.remove('referenceMove')
      }
      mount()
      if (on) sync()
    },
    // The first click picks the foot of the trunk. Move the pictures with the
    // view, so that point of the picture becomes the ground origin.
    shift(offset) {
      if (!any()) return
      const next = { ...state }
      for (const side of sides)
        if (next[side])
          next[side] = {
            ...next[side],
            x: next[side].x - offset.dot(planes[side].right) / height(),
            y: next[side].y - offset.y / height(),
          }
      update(next)
    },
    get value() {
      return any() ? state : undefined
    },
    set value(next) {
      state = cleanReference(next) ?? {}
      slot = sides.find((side) => state[side]) ?? 'front'
      moving = false
      mount()
      if (active) sync()
    },
  }
}
