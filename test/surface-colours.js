import { linear, srgb } from '../src/foliage-mips.js'

// The colour in the middle of every opaque triangle, with its area. Without
// `vertex` this is what a program shows that ignores vertex colours.
export function surfaceColours(geometry, image, vertex = false, fromBottom = false) {
  const { data, width: n, height: m } = image
  const { uv, color, position: p } = geometry.attributes
  const count = geometry.index?.count ?? p.count
  const id = geometry.index ? (i) => geometry.index.getX(i) : (i) => i
  const mean = (a, k, i) =>
    (a.getComponent(i[0], k) + a.getComponent(i[1], k) + a.getComponent(i[2], k)) / 3
  const wrap = (x) => x - Math.floor(x)
  const out = []
  for (let j = 0; j < count; j += 3) {
    const i = [id(j), id(j + 1), id(j + 2)]
    const x = Math.floor(wrap(mean(uv, 0, i)) * n),
      v = mean(uv, 1, i)
    const at = (Math.floor(wrap(fromBottom ? 1 - v : v) * m) * n + x) * 4
    const e = (q, k) => p.getComponent(q, k) - p.getComponent(i[0], k)
    const area = Math.hypot(
      e(i[1], 1) * e(i[2], 2) - e(i[1], 2) * e(i[2], 1),
      e(i[1], 2) * e(i[2], 0) - e(i[1], 0) * e(i[2], 2),
      e(i[1], 0) * e(i[2], 1) - e(i[1], 1) * e(i[2], 0),
    )
    const rgb = [0, 1, 2].map((k) => {
      const tint = vertex && color ? Math.max(0, mean(color, k, i)) : 1
      return srgb[Math.min(4096, Math.round(4096 * linear[data[at + k]] * tint))]
    })
    out.push({ rgb, area: data[at + 3] > 110 ? area : 0 })
  }
  return out
}
// Average difference per channel, from 0 to 255.
export function colourError(want, got) {
  let sum = 0,
    total = 0
  for (const [i, { rgb, area }] of want.entries()) {
    total += area
    for (let k = 0; k < 3; k++) sum += (area * Math.abs(rgb[k] - got[i].rgb[k])) / 3
  }
  return sum / total
}
