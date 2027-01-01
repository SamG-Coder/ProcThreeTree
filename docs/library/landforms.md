# Big rock formations

[Open the collection](https://samg-coder.github.io/ProcThreeTree/?collection=landforms) · [Rocks, stones and pebbles](rocks.md) · [Place rocks in a scene](../guides/forest.md)

![Thirteen large rock formations, from arches to sea stacks, in the order of the table](../images/landforms.webp)

## Build a formation

1. Choose **Asset library → All categories → Big rock formations** and open a model.
2. In **Shape → Formation**, set **Base shape**, **Rock type** and **Stone**. Every shape works with every rock type and stone.
3. Set the height under **Dimensions**, from 1 to 60 m. **Width / height** and **Depth / height** keep the blocks in proportion.
4. Change the seed for another rock with the same settings.

| Setting | Effect |
| --- | --- |
| Base shape | Arch, spire, hoodoo, butte, table rock, leaning boulder, cliff wall, alcove, sea stack, fins, stepped outcrop or hanging crag |
| Rock type | Sandstone beds, slate plates, basalt columns, granite blocks or limestone karst. Decides how the rock breaks. |
| Stone | Texture, colours and roughness: red or pale sandstone, alpine or rose granite, basalt, limestone, chalk or slate |
| Opening | Size of the hole, for arches |
| Taper | How much the shape narrows towards the top |
| Block size | Size of blocks, plates and columns |
| Ledges | How far they stand out or break off |
| Rubble | Broken pieces around the foot |
| Erosion → Roundness, Fractures, Layering, Porosity | Worn edges, open cracks, thin beds and hollows |

## Seamless stone textures

The stone repeats without a seam in both directions. One repeat covers the height divided by 2.6, at most 4 m, so a taller rock repeats the texture instead of stretching it. **Export → PBR textures** saves the square images. You can use them on other models with box or triplanar mapping.

## Levels and export

- Each level of detail is a new closed mesh of the same rock with fewer triangles. Balanced has about 20,000 to 70,000 triangles.
- All exports work as for other rocks. Ledges, cracks and overhangs are geometry, so Nanite and collision meshes can use them.
- The rock is darker in its cracks through vertex colours. FBX, USDZ and OBJ take one average colour instead. See [White plants](../engines/formats.md#white-plants).

## All formations

| Open model | Base shape | Rock type | Stone | Height |
| --- | --- | --- | --- | ---: |
| [Natural Arch](https://samg-coder.github.io/ProcThreeTree/?species=Natural%20Arch) | Arch | Sandstone beds | Red sandstone | 9 m |
| [Sandstone Spire](https://samg-coder.github.io/ProcThreeTree/?species=Sandstone%20Spire) | Spire | Sandstone beds | Red sandstone | 11 m |
| [Hoodoo](https://samg-coder.github.io/ProcThreeTree/?species=Hoodoo) | Hoodoo | Sandstone beds | Red sandstone | 6 m |
| [Sandstone Butte](https://samg-coder.github.io/ProcThreeTree/?species=Sandstone%20Butte) | Butte | Sandstone beds | Red sandstone | 8 m |
| [Table Rock](https://samg-coder.github.io/ProcThreeTree/?species=Table%20Rock) | Table rock | Sandstone beds | Pale sandstone | 3 m |
| [Leaning Boulder](https://samg-coder.github.io/ProcThreeTree/?species=Leaning%20Boulder) | Leaning boulder | Sandstone beds | Red sandstone | 4.5 m |
| [Canyon Wall](https://samg-coder.github.io/ProcThreeTree/?species=Canyon%20Wall) | Cliff wall | Sandstone beds | Red sandstone | 12 m |
| [Canyon Alcove](https://samg-coder.github.io/ProcThreeTree/?species=Canyon%20Alcove) | Alcove | Sandstone beds | Red sandstone | 10 m |
| [Basalt Column Cliff](https://samg-coder.github.io/ProcThreeTree/?species=Basalt%20Column%20Cliff) | Cliff wall | Basalt columns | Basalt | 9 m |
| [Slate Fins](https://samg-coder.github.io/ProcThreeTree/?species=Slate%20Fins) | Fins | Slate plates | Slate | 7 m |
| [Slate Crag](https://samg-coder.github.io/ProcThreeTree/?species=Slate%20Crag) | Hanging crag | Slate plates | Slate | 8 m |
| [Granite Outcrop](https://samg-coder.github.io/ProcThreeTree/?species=Granite%20Outcrop) | Stepped outcrop | Granite blocks | Alpine granite | 5 m |
| [Limestone Sea Stack](https://samg-coder.github.io/ProcThreeTree/?species=Limestone%20Sea%20Stack) | Sea stack | Limestone karst | Limestone | 13 m |

## Three.js

```js
import { createRock, landformShapes, landformStones, landformStructures } from 'threejs-tree-gen'

const arch = createRock({
  species: 'Natural Arch',
  formation: 'arch', // one of landformShapes
  structure: 'columns', // one of landformStructures
  stone: 'basalt', // one of landformStones
  height: 24,
  opening: 0.8,
  seed: 7,
})
scene.add(arch)
```
