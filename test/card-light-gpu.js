import { foliageMeter } from './card-light.js'

// Branch cards must show the same tone as the leaves that they replace.
const post = (body) => fetch('/result', { method: 'POST', body })
const light = ({ colour: [r, g, b] }) => 0.2126 * r + 0.7152 * g + 0.0722 * b
async function run() {
  const meter = foliageMeter(), lines = [], wrong = []
  for (const [species, low, high] of [
    ['Golden Ash', 0.85, 1.2],
    ['Black Spruce', 0.75, 1.2],
    ['Blue Blossom', 0.8, 1.2],
    ['Fever Tree', 0.85, 1.45],
    ['Queen Palm', 0.8, 1.2],
  ]) {
    const full = meter.measure({ species }), cards = meter.measure({ species, branchCards: 'crossed' })
    const ratio = light(cards) / light(full)
    lines.push(`${species} ${ratio.toFixed(2)}`)
    if (!(ratio > low && ratio < high)) wrong.push(`${species} cards are ${ratio.toFixed(2)} times as bright as its leaves`)
    if (!(cards.triangles < full.triangles)) wrong.push(species + ' cards save no triangles')
  }
  meter.dispose()
  await post(wrong.length ? 'FAIL ' + wrong.join('; ') : 'PASS card light ' + lines.join(', '))
}
run()
