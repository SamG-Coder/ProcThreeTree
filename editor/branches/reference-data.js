// Pictures traced in the Draw tool. They travel with a saved project, next to
// the recipe, and never reach the generator or a share link.
export const sides = ['front', 'side']
const picture = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/
const within = (v, min, max) => Number.isFinite(v) && v >= min && v <= max

export function cleanReference(input) {
  if (input === undefined) return undefined
  const fail = () => {
    throw Error('Invalid reference image.')
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail()
  const { opacity = 0.6, above = false } = input
  if (!within(opacity, 0, 1) || typeof above !== 'boolean') fail()
  const result = { opacity, above }
  for (const side of sides) {
    const item = input[side]
    if (item === undefined) continue
    const { image, aspect, x, y, size, flip = false } = item ?? {}
    if (
      typeof image !== 'string' ||
      image.length > 1500000 ||
      !picture.test(image) ||
      !within(aspect, 0.01, 100) ||
      !within(x, -100, 100) ||
      !within(y, -100, 100) ||
      !within(size, 0.05, 20) ||
      typeof flip !== 'boolean'
    )
      fail()
    result[side] = { image, aspect, x, y, size, flip }
  }
  return sides.some((side) => result[side]) ? result : undefined
}
