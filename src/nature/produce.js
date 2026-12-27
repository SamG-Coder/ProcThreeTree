import { Vector3, Quaternion } from 'three'
import { colour, mix, shade, v, up } from './brush.js'
import { figure, skinPoint } from './produce-shape.js'
import { random as randomSource } from '../rules.js'
const { sin, cos, abs, max, min, PI, hypot, exp, sqrt, floor } = Math
const tau = PI * 2,
  turn = PI * (3 - sqrt(5))

// The skin has the full width of the texture. Two cells above it hold the grain of
// stalks and the veins of leaves. A margin round each part repeats its edge for the mips.
const margin = 1 / 128
export const layout = (form) => (['cabbage', 'broccoli'].includes(form) ? 0.5 : 0.75)
export function cells(form) {
  const split = layout(form)
  return {
    skin: [margin, margin, 1 - 2 * margin, split - 2 * margin],
    stalk: [margin, split + margin, 0.5 - 2 * margin, 1 - split - 2 * margin],
    leaf: [0.5 + margin, split + margin, 0.5 - 2 * margin, 1 - split - 2 * margin],
  }
}

const white = colour('#ffffff')
const tones = Object.fromEntries(
  Object.entries({
    wood: '#6b4f33',
    pale: '#c9b98a',
    dry: '#8a6f4b',
    dark: '#33261a',
    green: '#5f7f35',
    fresh: '#86a354',
    cream: '#e6dcb4',
  }).map(([k, c]) => [k, colour(c)]),
)

export function produce(b, batch) {
  const f = figure(b.p),
    { form, shape } = f,
    rng = randomSource(b.p.seed + 402)
  const random = () => rng() * 2 - 1
  const area = cells(form),
    // Vertex ranges of leaves and hairs that give way instead of carrying the fruit.
    loose = [],
    fine = b.close ? 1.4 : 1
  const pick = (n) => max(3, Math.round(n * fine))
  const V = ([x, y, z]) => v(x, y, z)
  // Curve the axis: a bend towards X and one towards Z.
  function curve(pt) {
    for (const [k, key] of [
      [f.bend, 'x'],
      [f.side, 'z'],
    ]) {
      if (abs(k) < 1e-5) continue
      const a = k * (pt.y - f.top / 2),
        r = 1 / k - pt[key]
      pt.y = f.top / 2 + r * sin(a)
      pt[key] = 1 / k - r * cos(a)
    }
    return pt
  }
  const on = (u, t) => curve(V(skinPoint(f, u, t)))

  function body(place = (pt) => pt, { grid = shape.grid, turned = 0, tint = () => white } = {}) {
    const cols = form === 'pumpkin' || form === 'pepper' ? grid[1] : pick(grid[1])
    b.patch(
      pick(grid[0]),
      cols,
      0,
      (u, t) => [place(on(u + turned, t)), tint(u, t)],
      {
        wrap: true,
        capped: true,
        area: area.skin,
        minRows: Math.round(grid[0] * 0.36),
        minCols: form === 'pumpkin' ? 27 : Math.round(grid[1] * 0.44),
      },
    )
  }
  // One closed solid serves stalks, sepals, husks and roots: a cross section carried along a
  // path, with both ends drawn together. A flat section makes a leaf with two faces.
  function solid(path, size, tint, options = {}) {
    const {
      rows = 7,
      cols = 9,
      cell = 'stalk',
      flat = 1,
      cup = 0,
      flute,
      facing,
      minRows = rows,
      minCols = min(cols, 6),
      ripple = 0,
      thick,
      limp = false,
    } = options
    const n = pick(rows),
      first = batch.count
    let centre, axis, side, other, w, h
    b.patch(
      n + 2,
      pick(cols),
      0,
      (u, _, j, i) => {
        const t = min(1, max(0, (j - 1) / n))
        if (!i) {
          centre = path(t)
          axis = path(min(1, t + 0.01)).sub(path(max(0, t - 0.01))).normalize()
          if (facing) other = facing(t).clone()
          else if (!other) other = abs(axis.y) > 0.9 ? v(1, 0, 0) : up.clone()
          other.addScaledVector(axis, -axis.dot(other)).normalize()
          side = other.clone().cross(axis)
          w = j && j < n + 2 ? size(t) : 0
          h = thick ? min(thick, w) * (j && j < n + 2 ? 1 : 0) : w * flat
        }
        const a = u * tau,
          x = cos(a),
          k = flute ? flute(a, t) : 1
        const pt = centre
          .clone()
          .addScaledVector(side, x * w * k)
          .addScaledVector(other, sin(a) * h * k + w * (cup * x * x + ripple * abs(x) * sin(13 * t + 4 * x)))
        return [pt, tint(t, u)]
      },
      { wrap: true, capped: true, area: area[cell], minRows, minCols },
    )
    if (limp) loose.push([first, batch.count])
  }
  const line = (from, to, sag = v()) => (t) =>
    from.clone().lerp(to, t).addScaledVector(sag, 4 * t * (1 - t))
  // A pointed blade that starts at a point and curls: sepals, bracts and crowns.
  function sepal(at, out, length, width, tint, o = {}) {
    const { rise = 0, curl = 0, sway = 0, power = 0.7, rows = 7, cols = 8, lean = up } = o
    const across = out.clone().cross(lean).normalize()
    solid(
      (t) =>
        at
          .clone()
          .addScaledVector(out, length * t)
          .addScaledVector(lean, length * (rise * t + curl * t * t))
          .addScaledVector(across, length * sway * t * t),
      (t) => width * max(0.04, sin(PI * min(1, 0.16 + 0.84 * t) ** (o.wide ?? 1)) ** power) * (t === 1 ? 0.2 : 1),
      tint,
      {
        cell: 'leaf',
        rows,
        cols,
        thick: o.thick ?? 0.07,
        cup: o.cup ?? 0.15,
        ripple: o.ripple ?? 0,
        facing: () => lean,
        minRows: o.minRows ?? 4,
        minCols: 5,
        limp: o.limp,
      },
    )
  }
  const ring = (a, r = 1, y = 0) => v(cos(a) * r, y, -sin(a) * r)
  const parts = { area, f, b, body, solid, sepal, line, on, ring, random, curve, rng, V }
  ;(makers[form] ?? plain)(parts)
  settle(batch, f, loose)
}

const stalkTint = (from, to, cut) => (t) =>
  t > 0.985 && cut ? cut : shade(mix(from, to, t), 0.86 + 0.2 * sin(9 * t) ** 2 * 0.6)

const plain = ({ body }) => body()
const makers = {
  apple(kit) {
    const { f, body, solid, random, line } = kit
    body()
    const foot = f.Y[f.Y.length - 1] - 0.25,
      long = 2.55 + 0.35 * random(),
      to = v(0.75 * random(), foot + long, 0.75 * random())
    solid(
      line(v(0, foot, 0), to, v(0.2 * random(), 0, 0.2 * random())),
      (t) => 0.13 + 0.1 * exp(-14 * t) + 0.11 * t ** 7,
      stalkTint(tones.green, tones.wood, tones.dark),
      { rows: 8, cols: 8 },
    )
    remnants(kit, 5, 0.2, 0.42, tones.dark)
  },
  pear(kit) {
    const { f, body, solid, random, line } = kit
    body()
    const y = f.top - 0.3
    solid(
      line(v(-0.2, y, 0), v(-0.9 - 0.5 * random(), y + 2.7 + 0.5 * random(), 0.6 * random()), v(0.3, 0.1, 0)),
      (t) => 0.15 + 0.22 * exp(-9 * t) + 0.13 * t ** 6,
      stalkTint(tones.dry, tones.wood, tones.dark),
      { rows: 9, cols: 8 },
    )
    remnants(kit, 5, 0.25, 0.55, tones.dark)
  },
  peach({ f, body, solid, random, line }) {
    body()
    const y = f.Y.at(-1)
    solid(line(v(0, y - 0.2, 0), v(0.12 * random(), y + 0.5, 0.1)), () => 0.22, stalkTint(tones.dry, tones.wood, tones.dark), { rows: 3, cols: 8 })
  },
  orange({ f, body, solid, ring, random }) {
    body()
    button({ solid, ring, random }, f, 0.42)
  },
  lemon({ f, body, solid, ring, random }) {
    body()
    button({ solid, ring, random }, f, 0.36)
  },
  lime({ f, body, solid, ring, random }) {
    body()
    button({ solid, ring, random }, f, 0.27)
  },
  banana({ f, body, solid, random, rng }) {
    const n = 5 + floor(rng() * 1.6)
    // Fingers fan out from the cut crown and arch down to their tips.
    const spread = 0.215
    for (let i = 0; i < n; i++) {
      const x = i - (n - 1) / 2,
        fan = x * spread * (1 + 0.06 * random()),
        k = 0.084 + 0.007 * random() - 0.0016 * abs(x),
        length = 1 - 0.018 * x * x + 0.03 * random(),
        roll = 0.12 * random(),
        dip = 0.1 + 0.05 * random()
      const along = v(cos(fan), 0, sin(fan)),
        across = v(-sin(fan), 0, cos(fan)).applyAxisAngle(along, roll),
        raise = across.clone().cross(along)
      const start = v(-0.4, 0, x * 1.12)
      body(
        (pt) => {
          // Y counts back from the crown. The neck is straight and the finger bends evenly.
          const s = (f.top - pt.y) * length,
            a = dip + k * max(0, s - 2.4) ** 1.0,
            a0 = dip,
            r = 1 / k
          const out = s < 2.4 ? s * cos(a0) : 2.4 * cos(a0) + r * (sin(a) - sin(a0)),
            fall = s < 2.4 ? s * sin(a0) : 2.4 * sin(a0) + r * (cos(a0) - cos(a))
          return start
            .clone()
            .addScaledVector(along, out + pt.x * sin(a))
            .addScaledVector(raise, -fall + pt.x * cos(a))
            .addScaledVector(across, pt.z)
        },
        { turned: ((i * 2) % 5) / 5 },
      )
    }
    const wide = (n - 1) * 0.56 + 0.75
    solid(
      (t) => v(1.1 - 3.1 * t, 0.25 * t * t, 0),
      (t) => wide * (1 - 0.32 * t) * (t < 0.05 ? 0.9 : 1),
      (t) => (t > 0.97 ? tones.dark : shade(mix(colour('#a8963c'), colour('#5d4a28'), t ** 1.2), 1)),
      { rows: 6, cols: 20, minCols: 12, flat: 0.27, facing: () => up, flute: (a) => 1 + 0.035 * cos(2 * n * a) },
    )
  },
  pineapple({ f, body, solid, sepal, ring, random, rng, b }) {
    body()
    solid((t) => v(0, 0.75 - 0.75 * t, 0), () => 1.35, (t) => (t > 0.9 ? tones.pale : tones.dry), { rows: 3, cols: 14 })
    // The crown: long stiff leaves outside, short upright ones at the heart.
    const n = b.close ? 58 : 46,
      y = f.top - 0.7
    for (let i = 0; i < n; i++) {
      const k = 1 - i / n,
        a = i * turn + f.phase,
        out = ring(a),
        at = ring(a, 0.35 + 1.45 * k, y + 2.6 * (1 - k)),
        long = (7.5 + 5.5 * sin(PI * min(1, k * 1.05)) - 2.5 * k * k) * (1 + 0.14 * random()),
        flare = 0.12 + 0.72 * k ** 1.25
      const lift = sqrt(1 - min(0.95, flare) ** 2)
      const green = mix(colour('#7d9a72'), b.accent, 0.35 + 0.5 * rng())
      const lean = up.clone().addScaledVector(out, -0.25).normalize()
      const across = out.clone().cross(up)
      solid(
        (t) =>
          at
            .clone()
            .addScaledVector(out, long * (flare * t + 0.42 * k * t * t))
            .addScaledVector(up, long * (lift * t - 0.34 * k * k * t ** 2.4))
            .addScaledVector(across, long * 0.08 * sin(i * 5) * t * t),
        (t) => 0.86 * (0.7 + 0.45 * k) * (1 - t) ** 0.62 * (0.8 + 0.6 * t * (1 - t)) + 0.015,
        (t) => shade(mix(mix(tones.cream, green, min(1, t * 5 + 0.25)), colour('#9a6a45'), 0.75 * max(0, t - 0.86) * 7), 0.72 + 0.4 * t),
        { cell: 'leaf', rows: 7, cols: 6, thick: 0.09, cup: 0.42, facing: () => lean.clone().addScaledVector(out, -0.8 * k - 0.2), minRows: 4, minCols: 5 },
      )
    }
  },
  mango({ f, body, solid, line, random }) {
    body()
    const y = f.Y.at(-1)
    solid(line(v(0, y - 0.2, 0), v(0.1 * random(), y + 0.45, 0.1 * random())), (t) => 0.27 - 0.05 * t, stalkTint(tones.dry, tones.wood, tones.dark), { rows: 3, cols: 9 })
  },
  avocado({ f, body, solid, line, random }) {
    body()
    const y = f.Y.at(-1)
    solid(line(v(0, y - 0.2, 0), v(0.1 * random(), y + 0.4, 0)), (t) => 0.36 - 0.07 * t, stalkTint(tones.dry, tones.pale, tones.dry), { rows: 3, cols: 9 })
  },
  coconut({ f, body, solid, ring, random, rng, b }) {
    body()
    // Loose strands of husk left near the eyes.
    for (let i = 0; i < 16; i++) {
      const a = f.phase + i * turn,
        r = 0.9 + 1.7 * rng(),
        at = ring(a, r, f.top - 0.25 - 0.12 * r * r),
        way = ring(a + 1.4 * random(), 1.2 + 1.3 * rng(), 0.5 + 0.7 * rng())
      solid(
        (t) => at.clone().addScaledVector(way, t).add(v(0.25 * sin(5 * t + i), -0.5 * t * t, 0.2 * cos(4 * t))),
        (t) => 0.07 * (1 - 0.8 * t),
        () => shade(b.accent, 0.75 + 0.4 * rng()),
        { rows: 5, cols: 4, minCols: 3, minRows: 2, limp: true },
      )
    }
  },
  pomegranate({ f, body, solid, sepal, ring, random, b }) {
    body()
    // The dried calyx stands on the fruit as a tube with six pointed lobes.
    const y = f.top - 0.35,
      skin = mix(b.accent, b.base, 0.35)
    solid((t) => v(0, y + 1.1 * t, 0), (t) => 1.12 - 0.28 * sin(PI * t) + 0.12 * t, (t) => (t > 0.98 ? shade(tones.dry, 0.55) : shade(skin, 1 - 0.1 * t)), { rows: 5, cols: 18, minCols: 10 })
    for (let i = 0; i < 6; i++) {
      const a = f.phase + (i / 6) * tau + 0.1 * random()
      sepal(ring(a, 0.98, y + 0.7), ring(a), 1.2 + 0.2 * random(), 0.6, (t) => shade(mix(skin, tones.dry, 0.25 + 0.75 * t), 0.95), {
        rise: 1.15 + 0.2 * random(),
        curl: -0.35 * random(),
        thick: 0.14,
        cup: 0.35,
        wide: 0.5,
      })
    }
    for (let i = 0; i < 12; i++) {
      const a = i * turn,
        r = 0.6 * sqrt(i / 12)
      solid((t) => ring(a, r + 0.15 * t, y + 1 + 0.65 * t), (t) => 0.035 + 0.05 * t ** 4, () => tones.dry, { rows: 2, cols: 4, minRows: 2, minCols: 3 })
    }
  },
  strawberry({ f, body, solid, sepal, ring, random, line, rng }) {
    body()
    const y = f.Y.at(-1) - 0.02,
      n = 11
    for (let i = 0; i < n; i++) {
      const a = f.phase + (i / n) * tau + 0.16 * random(),
        inner = i % 2
      sepal(ring(a, 0.12, y + 0.05 * inner), ring(a), (inner ? 0.95 : 1.25) * (1 + 0.25 * random()), inner ? 0.17 : 0.23, (t) => shade(mix(colour('#5d8a2e'), colour('#83ab46'), t), 0.95), {
        rise: 0.22 + 0.3 * rng(),
        curl: -0.35 + 1.25 * rng(),
        sway: 0.4 * random(),
        wide: 0.75,
        thick: 0.028,
        limp: true,
      })
    }
    solid(line(v(0, y - 0.1, 0), v(0.4 * random(), y + 1.25 + 0.3 * random(), 0.4 * random()), v(0.1, 0, 0.1)), (t) => 0.07 + 0.09 * exp(-12 * t), stalkTint(tones.fresh, tones.green, tones.fresh), { rows: 5, cols: 7 })
  },
  watermelon({ f, body, solid, random }) {
    body()
    const y = f.Y.at(-1)
    const wild = 0.5 * random()
    solid(
      (t) => v(1.5 * t * t + 0.3 * sin(5 * t), y - 0.3 + 3.4 * t - 0.8 * t * t, 1.4 * wild * sin(4 * t)),
      (t) => 0.32 + 0.55 * exp(-9 * t) + 0.09 * t ** 5,
      stalkTint(colour('#7f8a4a'), colour('#8d7a4c'), tones.pale),
      { rows: 11, cols: 10, flute: (a, t) => 1 + 0.09 * cos(5 * a + 3 * t) },
    )
  },
  pumpkin({ f, body, solid, random }) {
    body()
    // A crooked, five-angled stalk whose foot spreads over the skin in short claws.
    const y = f.Y.at(-1),
      lean = v(2.6 * random(), 0, 2.6 * random()),
      twist = 1.6 * random()
    solid(
      (t) =>
        v(0, y - 0.5 + 8.6 * t, 0)
          .addScaledVector(lean, t * t * 1.25)
          .add(v(0.35 * sin(5 * t + f.phase), 0, 0.35 * cos(4 * t))),
      (t) => 1.05 + 2.1 * exp(-7.5 * t) + 0.42 * t ** 3,
      (t, u) =>
        t > 0.985
          ? tones.pale
          : shade(mix(mix(colour('#a58a4c'), colour('#7c8a55'), min(1, 1.6 * t)), tones.dry, 0.5 * max(0, t - 0.55)), 0.92 + 0.14 * cos(5 * u * tau + twist * t)),
      {
        rows: 14,
        cols: 30,
        minRows: 7,
        minCols: 10,
        flute: (a, t) => 1 + (0.13 + 0.12 * exp(-6 * t)) * cos(5 * (a + twist * t)) + 0.05 * exp(-5 * t) * cos(10 * a + 1),
      },
    )
  },
  butternut({ f, body, solid, line, random, curve }) {
    body()
    const y = f.Y.at(-1)
    const path = line(v(0, y - 0.3, 0), v(0.6 * random(), y + 2.3 + 0.4 * random(), 0.6 * random()))
    solid((t) => curve(path(t)), (t) => 0.72 + 0.55 * exp(-6 * t) + 0.16 * t ** 4, stalkTint(colour('#a08a58'), tones.dry, tones.pale), {
      rows: 7,
      cols: 20,
      minCols: 9,
      flute: (a, t) => 1 + 0.12 * cos(5 * a + t),
    })
  },
  tomato({ f, body, solid, sepal, ring, random, line, rng }) {
    body()
    const y = f.Y.at(-1) + 0.12,
      n = 5 + floor(rng() * 1.4)
    for (let i = 0; i < n; i++) {
      const a = f.phase + (i / n) * tau + 0.2 * random()
      sepal(ring(a, 0.1, y), ring(a), 2.5 * (1 + 0.16 * random()), 0.31, (t) => shade(mix(colour('#4f7429'), colour('#6f9440'), t), 0.95), {
        rise: 0.5 + 0.1 * random(),
        curl: -0.42 + 0.7 * rng(),
        sway: 0.35 * random(),
        wide: 0.62,
        thick: 0.045,
        cup: 0.3,
        rows: 9,
      })
    }
    solid(line(v(0, y - 0.35, 0), v(0.45 * random(), y + 1.75, 0.45 * random()), v(0.15, 0, 0)), (t) => 0.17 + 0.2 * exp(-9 * t) + 0.08 * exp(-(((t - 0.72) / 0.1) ** 2)), stalkTint(colour('#5d8232'), colour('#6d8a3f'), tones.fresh), { rows: 10, cols: 9 })
  },
  aubergine({ area, f, body, solid, random, curve, on, b }) {
    body()
    // A thick calyx hugs the shoulder and splits into five points.
    const y = f.Y.at(-1),
      green = b.accent
    const n = 5
    const cap = (u, t) => {
      // T from the stalk out to the points, U round the fruit.
      const x = (u * n) % 1,
        tooth = 1 - abs(2 * x - 1),
        reach = 0.085 + 0.2 * tooth ** 1.25 * (0.8 + 0.35 * sin(5.3 * floor(u * n) + f.phase))
      return 1 - reach * t
    }
    const cols = b.close ? 60 : 40,
      rows = b.close ? 14 : 9
    b.patch(
      rows,
      cols,
      0,
      (u, t) => {
        // Out along the top face, under the rim and closed inside the fruit.
        if (t === 1) return [curve(v(0, f.top * 0.9, 0)), green]
        const k = min(1, t * 1.25),
          under = max(0, t * 1.25 - 1) * 4
        const at = on(u, cap(u, k)),
          axis = curve(v(0, read2(f, cap(u, k)), 0))
        const out = at.clone().sub(axis)
        if (out.lengthSq() < 1e-6) out.copy(up)
        out.normalize()
        const lift = k < 1 ? 0.2 * (1 - 0.35 * k) : 0.13 * (1 - under * 1.6)
        const pt = at.addScaledVector(out, lift).add(v(0, 0.16 * (1 - k), 0))
        return [pt, shade(mix(green, colour('#7b6a4a'), 0.35 * k ** 6), 0.95)]
      },
      { wrap: true, capped: true, area: area.leaf, minRows: 6, minCols: 20 },
    )
    solid((t) => curve(v(0.7 * t * t * random(), y - 0.4 + 4.6 * t, 0.9 * sin(1.7 * t) * (f.seed % 2 ? 1 : -1))), (t) => 0.55 + 0.75 * exp(-7 * t) + 0.2 * t ** 4, stalkTint(green, shade(green, 0.8), tones.pale), {
      rows: 9,
      cols: 12,
      flute: (a) => 1 + 0.07 * cos(5 * a),
    })
  },
  pepper({ f, body, solid, ring, rng, b }) {
    body()
    const y = f.Y.at(-1),
      green = b.accent
    // The calyx fills the hollow and the stalk hooks over.
    solid((t) => v(0, y - 0.25 + 0.75 * t, 0), (t) => 1.3 * sqrt(max(0.02, 1 - t * t * 0.86)), (t) => shade(green, 1.02 - 0.12 * t), { rows: 5, cols: 24, minCols: 12, flute: (a, t) => 1 + 0.1 * cos(5 * a) * (1 - t) })
    const lean = ring(f.phase, 0.7 + 1.1 * rng())
    solid((t) => v(0, y + 0.3 + 3.2 * t, 0).addScaledVector(lean, t ** 1.8), (t) => 0.46 + 0.35 * exp(-7 * t) + 0.2 * t ** 5, stalkTint(green, shade(green, 1.12), colour('#a9b878')), {
      rows: 9,
      cols: 12,
      flute: (a) => 1 + 0.08 * cos(5 * a + 1),
    })
  },
  cucumber({ f, body, solid, curve, random }) {
    body()
    const y = f.Y.at(-1)
    solid((t) => curve(v(0.3 * t * random(), y - 0.25 + 1.35 * t, 0.2 * t)), (t) => 0.3 + 0.2 * exp(-7 * t) + 0.05 * t, stalkTint(colour('#5f7d38'), tones.green, tones.pale), { rows: 5, cols: 10, flute: (a) => 1 + 0.08 * cos(5 * a) })
  },
  courgette({ f, body, solid, curve, random, b }) {
    body()
    const y = f.Y.at(-1)
    solid((t) => curve(v(0.25 * t * random(), y - 0.3 + 2.5 * t, 0.2 * t)), (t) => 0.92 + 0.5 * exp(-6 * t) + 0.12 * t ** 3, stalkTint(colour('#6d8f42'), colour('#7f9c50'), colour('#b9c48a')), {
      rows: 7,
      cols: 25,
      minCols: 11,
      flute: (a) => 1 + 0.13 * cos(5 * a),
    })
    solid((t) => curve(v(0, 0.3 - 0.42 * t, 0)), (t) => 0.55 - 0.1 * t, () => colour('#8c7a4e'), { rows: 2, cols: 9 })
  },
  maize({ f, body, solid, ring, random, rng, curve }) {
    body()
    // The husk is stripped back from the ear and hangs behind it.
    const husk = colour('#b9c47c'),
      pale = colour('#dfe0ae')
    solid((t) => v(0.15 * sin(3 * t), f.top - 0.5 + 4.6 * t, 0), (t) => 1.25 - 0.4 * sqrt(t), stalkTint(colour('#a5b36a'), colour('#93a35c'), tones.cream), { rows: 5, cols: 12 })
    const n = 7
    for (let i = 0; i < n; i++) {
      const a = f.phase + (i / n) * tau + 0.25 * random(),
        out = ring(a),
        long = 9.5 + 3 * rng(),
        flare = 0.14 + 0.14 * rng()
      const at = ring(a, 1.25, f.top - 0.3 + 0.12 * i)
      const across = out.clone().cross(up),
        sway = 0.3 * random()
      solid(
        (t) =>
          at
            .clone()
            .addScaledVector(out, long * flare * sin(2.1 * t) * 1.1)
            .addScaledVector(up, long * (t - 0.12 * t * t))
            .addScaledVector(across, long * sway * t * t),
        (t) => (1.35 + 0.5 * sin(PI * t ** 0.7)) * (1 - t ** 3) ** 0.8 + 0.02,
        (t) => shade(mix(pale, husk, min(1, 0.25 + t)), 0.92 + 0.08 * random()),
        { cell: 'leaf', rows: 10, cols: 10, thick: 0.05, cup: -0.5 + 0.35 * rng(), ripple: 0.07, facing: () => out, minRows: 5, minCols: 6, limp: true },
      )
    }
    // Drying silk clings to the tip.
    for (let i = 0; i < 14; i++) {
      const a = i * turn,
        way = ring(a, 0.7 + 1.1 * rng(), -1.3 - 1.6 * rng())
      solid((t) => ring(a, 0.3, 0.4).addScaledVector(way, t).add(v(0.4 * sin(4 * t + i), 0, 0.35 * cos(5 * t + i))), (t) => 0.035 * (1 - 0.6 * t), (t) => mix(colour('#d8b76a'), colour('#7a4424'), t), { rows: 5, cols: 4, minRows: 2, minCols: 3, limp: true })
    }
  },
  carrot(kit) {
    const { f, body, solid, ring, random, rng, curve, b } = kit
    body()
    // Leaf stalks are cut short above the crown.
    const y = f.Y.at(-1) - 0.25
    for (let i = 0; i < 9; i++) {
      const a = f.phase + i * turn,
        r = 0.62 * sqrt((i + 0.3) / 9),
        long = 1.2 + 1.1 * rng()
      const from = ring(a, r, y),
        to = ring(a, r * 1.7 + 0.12, y + long)
      solid((t) => curve(from.clone().lerp(to, t)), (t) => 0.21 - 0.05 * t, stalkTint(mix(colour('#b7a05a'), b.accent, 0.4), b.accent, colour('#a9b276')), { rows: 4, cols: 7, minCols: 5 })
    }
    for (let i = 0; i < 9; i++) {
      const t0 = 0.12 + 0.72 * rng(),
        a = rng()
      hair(kit, a, t0, 0.5 + 0.9 * rng(), 0.024, colour('#b8803f'))
    }
  },
  beetroot(kit) {
    const { f, body, solid, ring, random, rng, b } = kit
    body()
    const y = f.Y.at(-1) - 0.35
    for (let i = 0; i < 11; i++) {
      const a = f.phase + i * turn,
        r = 0.95 * sqrt((i + 0.3) / 11),
        long = 1.6 + 1.5 * rng()
      const from = ring(a, r, y),
        to = ring(a, r * 1.55 + 0.1, y + long)
      solid(
        (t) => from.clone().lerp(to, t),
        (t) => 0.3 - 0.06 * t,
        (t) => (t > 0.97 ? colour('#a04a58') : shade(mix(b.accent, i % 3 ? colour('#a5243f') : colour('#7a5a3a'), t), 0.95)),
        { rows: 4, cols: 8, minCols: 5, flat: 0.75 },
      )
    }
    for (let i = 0; i < 12; i++) hair(kit, rng(), 0.12 + 0.2 * rng(), 0.8 + 1.6 * rng(), 0.025, colour('#5a3a33'))
  },
  onion({ f, body, solid, ring, rng, random }) {
    body()
    // A tuft of dry roots under the base plate, and frayed ends of the neck.
    for (let i = 0; i < 26; i++) {
      const a = i * turn,
        r = 0.62 * sqrt(i / 26),
        way = ring(a, 0.45 + 0.75 * rng(), -0.12 - 0.12 * rng())
      solid((t) => ring(a, r, 0.38 - 0.06 * r).addScaledVector(way, t).add(v(0, -0.18 * sin(PI * t), 0)), (t) => 0.036 * (1 - 0.7 * t), () => shade(tones.pale, 0.7 + 0.4 * rng()), { rows: 4, cols: 4, minRows: 2, minCols: 3, limp: true })
    }
    for (let i = 0; i < 7; i++) {
      const a = i * turn + f.phase,
        long = 0.75 + 0.7 * rng()
      solid((t) => ring(a, 0.36 - 0.06 * t, f.top - 0.6 + long * t).add(v(0.1 * sin(6 * t + i), 0, 0.08 * cos(5 * t + i))), (t) => 0.24 * (1 - 0.8 * t), () => shade(colour('#b98a4e'), 0.8 + 0.3 * rng()), { rows: 5, cols: 6, cell: 'leaf', thick: 0.035, facing: () => ring(a), minCols: 4, minRows: 3 })
    }
  },
  garlic({ f, body, solid, ring, rng }) {
    body()
    for (let i = 0; i < 24; i++) {
      const a = i * turn,
        r = 0.75 * sqrt(i / 24)
      solid((t) => ring(a, r + 0.22 * t, 0.42 - 0.32 * t), (t) => 0.045 * (1 - 0.4 * t), () => shade(tones.dry, 0.8 + 0.5 * rng()), { rows: 2, cols: 4, minRows: 2, minCols: 3, limp: true })
    }
  },
  cabbage(o) {
    cabbage(o)
  },
  broccoli(o) {
    broccoli(o)
  },
  potato({ body }) {
    body()
  },
}
const read2 = (f, t) => f.Y[Math.round(min(1, max(0, t)) * (f.Y.length - 1))]

// The green or dried star on which a citrus fruit hung.
function button({ solid, ring, random }, f, size) {
  const y = f.Y.at(-1)
  solid(
    (t) => v(0, y - 0.12 + (0.28 * t * size) / 0.4, 0),
    (t) => size * (1.02 - 0.42 * t),
    (t) => (t > 0.97 ? colour('#a08a5a') : mix(colour('#8a9a4c'), colour('#75703c'), t)),
    { rows: 3, cols: 20, minCols: 10, flute: (a, t) => 1 + 0.2 * (1 - t) * cos(5 * a) },
  )
}
// Withered sepals and stamens in the eye of an apple or pear.
function remnants({ f, sepal, ring, random }, n, r, long, tint) {
  const y = f.Y[0]
  for (let i = 0; i < n; i++) {
    const a = f.phase + (i / n) * tau
    sepal(ring(a, r, y + 0.12), ring(a), long * (1 + 0.2 * random()), 0.17, () => tint, { rise: -1.1, curl: 0.5 * random(), lean: up, rows: 4, cols: 5, thick: 0.03, minRows: 2 })
  }
}
// A fine side root that lies along the skin.
function hair({ solid, on, curve, random }, u, t, long, r, tint) {
  const at = on(u, t),
    out = at.clone().sub(curve(v(0, at.y, 0)))
  out.normalize()
  const way = out.clone().add(v(0.7 * random(), -0.9 + 0.4 * random(), 0.7 * random())).normalize()
  solid((s) => at.clone().addScaledVector(way, long * (s - 0.08)).add(v(0.12 * sin(5 * s), 0, 0.12 * cos(4 * s) - 0.12)), (s) => r * (1.5 - 1.2 * s), () => tint, { rows: 4, cols: 4, minRows: 2, minCols: 3, limp: true })
}

function cabbage({ area, f, b, body, solid, random, rng }) {
  // Leaves wrap a core that is never seen. Each covers a good third of the head,
  // and the last ones out are larger, darker and open at the rim.
  const core = colour('#dbe3b4')
  body((pt) => pt.multiplyScalar(0.9).add(v(0, 0.8, 0)), { tint: () => core })
  const R = f.wide,
    centre = v(0, f.top / 2 + 0.2, 0)
  const layers = b.close ? 15 : 13
  for (let i = 0; i < layers; i++) {
    const k = i / (layers - 1),
      a = f.phase + i * turn,
      open = (max(0, k - 0.6) / 0.4) * (0.7 + 0.4 * rng())
    const tip = 2.62 - 0.95 * k + 0.12 * random(),
      half = 1.02 + 0.06 * k + 0.1 * rng(),
      r = R * (0.93 + 0.16 * k),
      phase = rng() * 9
    const tint = mix(colour('#eef0cf'), b.base, min(1, 0.15 + 1.1 * k))
    const deep = mix(tint, b.accent, 0.75 * open)
    const cols = b.close ? 34 : 24,
      rows = b.close ? 22 : 15
    const at = (x, s) => {
      // S climbs from the stalk over the head, X crosses the leaf.
      const wide = half * max(0, 1 - abs(2 * s - 1) ** 2.5) ** 0.5 * (1.04 - 0.12 * s + 0.05 * sin(7 * s + 3 * Math.sign(x) + phase))
      const lat = -1.42 + tip * s,
        lon = x * wide
      // Points on the ball at the head's own latitude, turned from the midrib.
      const p = v(cos(lon) * cos(lat), sin(lat), sin(lon))
      const q = v(p.x, p.y, p.z).normalize()
      const edge = min(1, hypot(x * x * abs(x) * sin(PI * s) ** 0.5, s ** 5))
      const lift =
        r *
        (1 +
          edge * min(1, 3 * s) * (0.008 * sin(9 * s + 7 * x + phase) + open * (0.04 * sin(15 * s + 3 * x + phase) + 0.018 * sin(31 * s - 9 * x + 2 * phase))) +
          open ** 1.3 * 0.32 * edge * (0.85 + 0.1 * sin(6 * s + 5 * x + phase)) +
          0.012 * exp(-((x / 0.05) ** 2)) * (1 - s) +
          0.05 * k * max(0, 1 - 2.5 * s))
      return q.multiplyScalar(lift).applyAxisAngle(up, a).add(centre)
    }
    const h = 0.14
    b.patch(
      rows,
      cols,
      0,
      (u, t) => {
        // One face from edge to edge, then back along the other.
        const face = u < 0.5 ? 1 : -1,
          x = face > 0 ? u * 4 - 1 : 3 - u * 4,
          // Rows gather at both ends, where the outline turns.
          s = 0.5 - 0.5 * cos(PI * t)
        const X = t === 0 || t === 1 ? 0 : x
        const p = at(X, s),
          n = p.clone().sub(centre).normalize()
        const rim = 1 - max(abs(x), 0) ** 8
        if (t > 0 && t < 1) p.addScaledVector(n, face * h * 0.5 * rim + (face > 0 ? 0.3 * exp(-((x / 0.09) ** 2)) * (1 - s) ** 1.5 : 0))
        return [p, shade(mix(deep, tones.cream, 0.45 * exp(-((x / 0.12) ** 2)) * (1 - s)), (0.8 + 0.24 * min(1, s * 2)) * (face > 0 ? 1 : 0.86))]
      },
      { wrap: true, capped: true, area: area.skin, minRows: 8, minCols: 14 },
    )
  }
  solid((t) => v(0, 1.5 - 1.7 * t, 0), () => 1.55, (t) => (t > 0.95 ? tones.cream : colour('#cdd6a4')), { rows: 3, cols: 14 })
}

function broccoli({ f, b, body, solid, random, rng, ring }) {
  const stem = colour('#a9c07c'),
    pale = colour('#bccb92')
  const high = 8.2
  solid(
    (t) => v(0.35 * sin(2 * t), high * t, 0.2 * t),
    (t) => 1.55 + 0.12 * cos(5 * t) + 1.5 * max(0, t - 0.55) ** 1.4,
    (t) => (t < 0.02 ? tones.cream : shade(mix(pale, stem, t), 0.98)),
    { rows: 9, cols: 20, minCols: 10, minRows: 5, flute: (a, t) => 1 + 0.05 * cos(4 * a + 1) + 0.1 * t * cos(7 * a + 2) },
  )
  // Heads of buds crowd into one dome, each on a branch from the stalk.
  const n = 19
  for (let i = 0; i < n; i++) {
    const k = sqrt((i + 0.35) / n),
      a = f.phase + i * turn
    const lat = 1.5 * k,
      out = ring(a, sin(lat), cos(lat)),
      reach = 5.6 + 0.5 * random()
    const at = v(0, high + 0.6, 0).addScaledVector(out, reach).add(v(0, 0.55 * (1 - k) - 0.3 * k * k, 0))
    const size = (0.86 + 0.2 * rng()) * (1 - 0.12 * k)
    const from = v(0, 4.6 + 2.6 * (1 - k), 0).addScaledVector(ring(a), 0.9)
    solid(
      (t) => from.clone().lerp(at, t).add(v(0, -0.7 * k * sin(PI * t), 0)),
      (t) => 0.62 + 0.25 * exp(-5 * t) + 0.75 * t ** 4,
      (t) => shade(mix(stem, colour('#7f9d57'), t), 0.8 + 0.2 * (1 - t)),
      { rows: 5, cols: 9, minRows: 3, minCols: 5 },
    )
    const q = new Quaternion().setFromUnitVectors(up, out.clone().addScaledVector(up, 0.25).normalize())
    const roll = new Quaternion().setFromAxisAngle(up, rng() * tau)
    const id = i * 3.7
    body(
      (pt) => {
        // Smaller lumps on each head.
        const x = pt.x / 3,
          z = pt.z / 3
        const lump = 1 + 0.13 * f.solid(x * 3.1 + id, pt.y * 0.9, z * 3.1) + 0.07 * f.solid(x * 7 + id, pt.y * 2, z * 7)
        pt.y = (pt.y - 1.5) * (pt.y > 1.5 ? 1 : 0.55)
        return pt.multiplyScalar(size * lump * 0.98).applyQuaternion(roll).applyQuaternion(q).add(at)
      },
      { grid: [13, 18], tint: (u, t) => shade(white, 0.42 + 0.62 * min(1, t * 1.7)) },
    )
  }
}

// Turn the finished piece until its weight rests over the points that carry it, then
// press the underside a little flat. A round fruit comes to lie on its heavier side.
function settle(batch, f, loose) {
  const { pos, idx, count, triangles } = batch,
    { shape } = f
  const centre = new Vector3(),
    [a, b, c, n] = [v(), v(), v(), v()]
  let volume = 0
  for (let i = 0; i < triangles * 3; i += 3) {
    a.fromArray(pos, idx[i] * 3)
    b.fromArray(pos, idx[i + 1] * 3)
    c.fromArray(pos, idx[i + 2] * 3)
    const part = a.dot(n.copy(b).cross(c))
    volume += part
    centre.addScaledVector(a.add(b).add(c), part / 4)
  }
  centre.divideScalar(volume)
  const limp = new Uint8Array(count)
  for (const [from, to] of loose) limp.fill(1, from, to)
  const pose = new Quaternion(),
    step = new Quaternion(),
    axis = new Vector3()
  // Laid down, the side at U = 0.5 faces the ground.
  if (shape.lie) pose.set(Math.SQRT1_2, Math.SQRT1_2, 0, 0)
  else if (shape.tip) pose.setFromAxisAngle(axis.set(1, 0, 0.7 * sin(f.phase)).normalize(), shape.tip * (0.35 + 0.65 * abs(sin(7 * f.phase))))
  const point = v()
  const lowest = () => {
    // The world's down seen from the fruit.
    const d = v(0, -1, 0).applyQuaternion(pose.clone().invert())
    let best = -Infinity,
      at = 0
    for (let i = 0; i < count * 3; i += 3) {
      if (limp[i / 3]) continue
      const k = d.x * pos[i] + d.y * pos[i + 1] + d.z * pos[i + 2]
      if (k > best) {
        best = k
        at = i
      }
    }
    return point.fromArray(pos, at).sub(centre).applyQuaternion(pose)
  }
  if (!shape.upright)
    for (let i = 0; i < 90; i++) {
      const p = lowest(),
        off = hypot(p.x, p.z)
      if (off < 1e-4) break
      axis.set(-p.z / off, 0, p.x / off)
      pose.premultiply(step.setFromAxisAngle(axis, min((0.6 * off) / f.wide, 0.16 * 0.95 ** i)))
    }
  const ground = lowest().y,
    soft = (0.014 * f.wide) / (shape.firm ?? 1)
  for (let i = 0; i < count * 3; i += 3) {
    point.fromArray(pos, i).sub(centre).applyQuaternion(pose)
    const h = point.y - ground - soft
    pos[i] = point.x
    pos[i + 1] = (h + sqrt(h * h + (soft * 0.35) ** 2)) / 2
    pos[i + 2] = point.z
  }
}
