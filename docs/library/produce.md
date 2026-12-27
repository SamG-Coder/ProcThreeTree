# Fruit and vegetables

[Open the collection](https://samg-coder.github.io/ProcThreeTree/?collection=produce) · [Compare all 40](https://samg-coder.github.io/ProcThreeTree/?collection=produce&library=details&sort=height-desc) · [Nature collections](nature.md)

![Forty fruit and vegetables rendered in Three.js](../images/produce.webp)

Single pieces for market stalls, kitchen tables and garden beds. Choose **Asset type → Fruit and vegetables**, or pick one of the three groups from the category menu.

Every model is a closed mesh at real size, lying the way it would settle on a table. The crops and fruit trees they grow on are separate models in the library.

## Working with produce

- **Seed** changes the outline, ribs, lean, stalk and every mark on the skin. Use a few seeds in a crate so no two pieces match.
- **Condition** offers natural, young and aged. Young fruit is paler or greener. Aged fruit is darker, with bruises and spots.
- **Ageing** takes any piece from fresh to spoilt in small steps: spots spread, the skin wrinkles and dulls, and cut flesh turns brown.
- **Dirt** leaves dust first and then crusts of soil in the hollows.
- **Colour variation** sets how uneven the colouring is and how irregular the shape grows.
- **Material** changes the skin and accent colours. The accent colours the blush on an apple, the stripes on a watermelon and the husk on a maize cob.
- **LODs** keep the outline and the painted skin down to Mobile, where most pieces use 250 to 750 triangles. Bunches and hairy pieces need more, up to 2,700.

## Shape settings

**Shape → Dimensions and form** has sliders for each piece:

| Slider | Recipe field | Effect |
| --- | --- | --- |
| Length, Thickness | `length`, `girth` | Stretch one direction and leave the other. The rest keeps its real size. |
| Taper | `taper` | Moves the weight towards the foot or the stalk. |
| Shoulders | `shoulder` | Rounds or widens the end at the stalk, such as the head of a carrot. |
| Bend | `bow` | Curves the piece along its length. |
| Unevenness | `bumps` | From perfectly even to knobbly. |
| Stalk length | `stem` | 0 removes the stalk. |
| Hair amount, Fine roots | `hairs` | Coconut fibres, or roots on carrots, beetroots, onions and leeks. |
| Main root length | `tail` | The thin end of carrots and beetroots. |

Bunches, broccoli and cabbage only offer the sliders that make sense for them.

## Cut open

![Cut fruit and vegetables, an aged bunch of bananas and a dirty potato](../images/produce-cut.webp)

**Shape → Cut open** cuts a single piece: **Half, end to end**, **Half, across**, **Wedge** or **Slice**. **Cut position** moves the knife along the fruit and **Cut size** sets the width of a wedge or slice.

Every kind has its own flesh, painted for the direction of the cut: segments in citrus, a core with pips in apples, rings in onions, chambers in tomatoes. Stones stand out of the flesh, and coconuts, peppers and pumpkins are hollow. The result is still one closed mesh with one material, so it exports like a whole fruit.

```js
const half = createTree({ species: 'Avocado Fruit', produceCut: 'half' })
const slice = createTree({ species: 'Orange Fruit', produceCut: 'slice', cutAt: 0.5, cutSize: 0.08 })
const old = createTree({ species: 'Banana Hand', ageing: 0.8, dirt: 0.2 })
```

Banana hands, grape bunches and broccoli cannot be cut. Use **Banana Finger** for a single banana.

The skin is painted at 1024 × 1024 with its own colour, normal and roughness maps. Choose 512 for pieces that stay small on screen.

```js
import { createTree, findProduce } from 'threejs-tree-gen'

for (const [i, { name }] of findProduce({ tags: ['citrus'] }).entries()) {
  const fruit = createTree({ species: name, seed: i })
  fruit.position.x = i * 0.12
  scene.add(fruit)
}
```

## Fruit

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=fruits)

| Open model | Botanical name | Default height | Triangles: Full / Game / Mobile |
| --- | --- | ---: | ---: |
| [Apple Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Apple%20Fruit) | *Malus domestica* | 7.5 cm | 7,116 / 988 / 416 |
| [Pear Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Pear%20Fruit) | *Pyrus communis* | 12.4 cm | 4,700 / 854 / 420 |
| [Peach Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Peach%20Fruit) | *Prunus persica* | 6.3 cm | 6,480 / 784 / 324 |
| [Orange Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Orange%20Fruit) | *Citrus × sinensis* | 7.3 cm | 7,272 / 924 / 262 |
| [Lemon Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Lemon%20Fruit) | *Citrus × limon* | 6 cm | 6,920 / 858 / 292 |
| [Lime Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Lime%20Fruit) | *Citrus × aurantiifolia* | 4.8 cm | 6,000 / 740 / 268 |
| [Banana Hand](https://samg-coder.github.io/ProcThreeTree/?species=Banana%20Hand) | *Musa acuminata* | 6.6 cm | 7,772 / 1,308 / 640 |
| [Pineapple Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Pineapple%20Fruit) | *Ananas comosus* | 32 cm | 12,020 / 2,940 / 1,338 |
| [Mango Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Mango%20Fruit) | *Mangifera indica* | 6.9 cm | 4,138 / 682 / 328 |
| [Avocado Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Avocado%20Fruit) | *Persea americana* | 6.7 cm | 4,138 / 682 / 328 |
| [Coconut Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Coconut%20Fruit) | *Cocos nucifera* | 10.4 cm | 9,864 / 2,082 / 1,676 |
| [Pomegranate Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Pomegranate%20Fruit) | *Punica granatum* | 10 cm | 5,628 / 1,114 / 616 |
| [Strawberry Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Strawberry%20Fruit) | *Fragaria × ananassa* | 3.5 cm | 4,722 / 1,004 / 470 |
| [Watermelon Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Watermelon%20Fruit) | *Citrullus lanatus* | 23.4 cm | 5,044 / 914 / 448 |
| [Banana Finger](https://samg-coder.github.io/ProcThreeTree/?species=Banana%20Finger) | *Musa acuminata* | 3.6 cm | 2,880 / 478 / 232 |
| [Kiwi Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Kiwi%20Fruit) | *Actinidia deliciosa* | 5 cm | 4,280 / 760 / 468 |
| [Dragon Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Dragon%20Fruit) | *Selenicereus undatus* | 8.8 cm | 10,196 / 1,654 / 760 |
| [Lychee Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Lychee%20Fruit) | *Litchi chinensis* | 3.4 cm | 6,320 / 1,024 / 484 |
| [Fig Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Fig%20Fruit) | *Ficus carica* | 5 cm | 4,536 / 754 / 354 |
| [Green Grape Bunch](https://samg-coder.github.io/ProcThreeTree/?species=Green%20Grape%20Bunch) | *Vitis vinifera* | 8.2 cm | 22,396 / 4,480 / 2,688 |
| [Purple Grape Bunch](https://samg-coder.github.io/ProcThreeTree/?species=Purple%20Grape%20Bunch) | *Vitis vinifera* | 8.2 cm | 22,396 / 4,480 / 2,688 |

## Fruiting vegetables

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=vegetableFruits)

| Open model | Botanical name | Default height | Triangles: Full / Game / Mobile |
| --- | --- | ---: | ---: |
| [Pumpkin Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Pumpkin%20Fruit) | *Cucurbita maxima* | 23.8 cm | 7,584 / 1,058 / 502 |
| [Butternut Squash](https://samg-coder.github.io/ProcThreeTree/?species=Butternut%20Squash) | *Cucurbita moschata* | 10.7 cm | 5,512 / 926 / 452 |
| [Tomato Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Tomato%20Fruit) | *Solanum lycopersicum* | 6.8 cm | 6,136 / 1,100 / 542 |
| [Aubergine Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Aubergine%20Fruit) | *Solanum melongena* | 8.3 cm | 5,736 / 1,070 / 498 |
| [Bell Pepper Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Bell%20Pepper%20Fruit) | *Capsicum annuum* | 11.8 cm | 7,000 / 1,236 / 606 |
| [Cucumber Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Cucumber%20Fruit) | *Cucumis sativus* | 4.4 cm | 4,172 / 700 / 340 |
| [Courgette Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Courgette%20Fruit) | *Cucurbita pepo* | 4.3 cm | 4,540 / 826 / 398 |
| [Maize Cob](https://samg-coder.github.io/ProcThreeTree/?species=Maize%20Cob) | *Zea mays* | 7 cm | 14,840 / 3,208 / 1,676 |
| [Chilli Fruit](https://samg-coder.github.io/ProcThreeTree/?species=Chilli%20Fruit) | *Capsicum annuum* | 1.8 cm | 4,004 / 732 / 346 |
| [Green Bean Pod](https://samg-coder.github.io/ProcThreeTree/?species=Green%20Bean%20Pod) | *Phaseolus vulgaris* | 1.1 cm | 3,690 / 662 / 300 |

## Roots, bulbs and heads

[Open this group](https://samg-coder.github.io/ProcThreeTree/?collection=rootsHeads)

| Open model | Botanical name | Default height | Triangles: Full / Game / Mobile |
| --- | --- | ---: | ---: |
| [Potato Tuber](https://samg-coder.github.io/ProcThreeTree/?species=Potato%20Tuber) | *Solanum tuberosum* | 6.7 cm | 3,872 / 608 / 286 |
| [Carrot Root](https://samg-coder.github.io/ProcThreeTree/?species=Carrot%20Root) | *Daucus carota* | 3.9 cm | 7,488 / 1,136 / 564 |
| [Beetroot Root](https://samg-coder.github.io/ProcThreeTree/?species=Beetroot%20Root) | *Beta vulgaris* | 7.6 cm | 6,784 / 1,384 / 734 |
| [Onion Bulb](https://samg-coder.github.io/ProcThreeTree/?species=Onion%20Bulb) | *Allium cepa* | 10.7 cm | 6,804 / 1,240 / 760 |
| [Garlic Bulb](https://samg-coder.github.io/ProcThreeTree/?species=Garlic%20Bulb) | *Allium sativum* | 7.3 cm | 8,240 / 1,466 / 834 |
| [Cabbage Head](https://samg-coder.github.io/ProcThreeTree/?species=Cabbage%20Head) | *Brassica oleracea var. capitata* | 15 cm | 10,140 / 3,056 / 1,468 |
| [Broccoli Head](https://samg-coder.github.io/ProcThreeTree/?species=Broccoli%20Head) | *Brassica oleracea var. italica* | 16.9 cm | 16,022 / 2,830 / 1,484 |
| [Leek Stem](https://samg-coder.github.io/ProcThreeTree/?species=Leek%20Stem) | *Allium ampeloprasum* | 5 cm | 10,848 / 1,896 / 1,112 |
| [Champignon Mushroom](https://samg-coder.github.io/ProcThreeTree/?species=Champignon%20Mushroom) | *Agaricus bisporus* | 4.6 cm | 5,456 / 836 / 390 |
