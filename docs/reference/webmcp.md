# WebMCP in TreeGen Studio

The [editor bridges](../engines/plugins.md#local-calls) expose the same registry on loopback. For `treegen_export`, use `objFile` for one OBJ or `obj` for a ZIP with materials. In Forest view, use `forestGLB` for the instanced stand and terrain or `forestBuffers` for the meshlet archive. Other model formats include `fbx`, `engine` and `nanite`. The tool opens **Export → Misc** automatically for `shaderGraph`, `leafTransforms`, `usdz`, `ply`, `stl` and `ptt`. [Leaf transforms](../guides/custom-leaves.md) is available for trees and shrubs with procedural foliage. Use `treegen_pack` or `treegen_nanite` through the bridge for direct binary transfers.

Open the [tool panel](https://samg-coder.github.io/ProcThreeTree/?view=webmcp&v=2.33.1) directly or choose **Workspace → WebMCP tools**. On a phone use **Projects → WebMCP**. The panel shows registration status and lets you search tool names, descriptions and input schemas. Close the panel before asking an agent to edit a model.

A browser with WebMCP and a compatible agent can call these tools while the editor tab is open. Try asking the agent to “Find Bearberry, grow a vase-shaped bush 0.8 metres high with seed 42, then bake an eight-view ring impostor and prepare the GLB.”

Studio registers with [the browser's WebMCP API](https://developer.chrome.com/docs/ai/webmcp/updates). It detects `document.modelContext` and supports older implementations with `navigator.modelContext`. The enable switch unregisters this page's tools and remembers the choice on this device where storage permits. A browser without the API still runs the editor and its local JavaScript interface. TreeGen does not run a remote MCP server, listen on a port or install a ChatGPT connector.

## Using the tools

| Tool | What it does |
| --- | --- |
| `treegen_search` | Find common names, botanical names and tags. Filter by kind and paginate with offset and limit. Each asset includes its reference status. |
| `treegen_select` | Open a result by its stable numeric ID with an optional seed. |
| `treegen_state` | Inspect the current model, view, wind, LOD, forest or grass settings and busy state. Pass `study: true` for measurements and a same-seed preset comparison. |
| `treegen_controls` | Read the available parameters and bounds for the active species. |
| `treegen_edit` | Change a group of recipe fields as one undoable edit. Use metres and hex colours. |
| `treegen_shader` | Inspect the current graph, list nodes and styles, validate a graph or compile its GLSL. |
| `treegen_set_shader` | Apply a preset or graph, patch node inputs and parameters, change output settings or clear the style. |
| `treegen_sketch` | Read the drawn trunk and branches with their ids, the crown shapes and the steps for `treegen_draw`. |
| `treegen_draw` | Draw or change a tree by hand: trunk, branches, mirrored and fanned copies, crowns, sprayed leaves and twigs, placed branches and cards. One call is one undo step. |
| `treegen_reference` | Set a front and a side picture to trace or to grow a crown in. Split them by colour, take over their colours or measure the match. |
| `treegen_card` | Make a branch card from one drawn branch. |
| `treegen_growth` | Simulate age, water, soil, sunlight, terrain, fertility and prevailing wind. |
| `treegen_wind` | Preview sway and leaf flutter on a flexible mesh. Optional `flutterHz` sets a primary rate from 0 to 12 Hz. |
| `treegen_lod` | Set the LOD profile, level count, triangles per level, collision type and bundle format. |
| `treegen_impostor` | Choose a capture method, grid, tile size, sampling, parallax and lighting. Waits for the bake. |
| `treegen_preview` | Show the mesh or impostor. Return to the mesh before starting a new design. |
| `treegen_history` | Undo or redo one model change. |
| `treegen_forest` | Start a seeded stand using a catalogue search or the current species. Check the busy state before exporting. |
| `treegen_grass` | Design a grass tile, inspect dirt and grass settings or apply them to a loaded forest with `applyToForest`. |
| `treegen_project` | Read an editable recipe and a shareable project URL. An open grass tile returns its ground settings. |
| `treegen_export` | Focus the requested export in the editor for the user to confirm. |
| `treegen_themes` | List the theme IDs and current preference. |
| `treegen_set_theme` | Set the editor appearance. |

With **Shader graph** open, the two shader tools work on the draft. Use **Apply style** to save the result to the model. Outside the graph window, each change is a model history entry. Request `treegen_export` with `format: 'shaderGraph'` for the JSON and GLSL ZIP. See [editing a graph with WebMCP](../guides/shader-graph.md#webmcp-and-local-javascript).

Only use a trusted browser agent. A connected agent can read the current recipe and change the visible editor. A project URL embeds the recipe in its fragment. Treat the link like the recipe when sharing it. The tools have no arbitrary script, filesystem, network request or message-sending command. File downloads require the user's final click. Normal editor recovery and storage still apply.

## Local integration

The hosted and offline builds expose the same validated operations to scripts running in the page. Try this in the editor's developer console.

```js
const { list, call } = window.treeGenStudio
console.table(list().map(({ name, description }) => ({ name, description })))
const { assets } = await call('treegen_search', { kind: 'shrub', search: 'Bearberry' })
await call('treegen_select', { id: assets[0].id, seed: 42 })
await call('treegen_edit', { height: 0.8, variant: 'vase' })
await call('treegen_impostor', { system: 'ring', grid: 8, tile: 128 })
const { project, url } = await call('treegen_project')
await call('treegen_export', { format: 'glb' })
```

Call operations sequentially. Unknown tools and invalid parameters reject the promise. Native tool executions return JSON text. Local calls return structured values. The local interface is independent of browser registration.

### Draw a tree

`treegen_sketch` returns the current drawing, the limits and a short help text for each step. Points, lengths and widths are shares of the tree height, with +Y up. `t` runs from 0 at the start of a stem to 1 at its tip.

```js
const { call } = window.treeGenStudio
await call('treegen_draw', { steps: [
  { do: 'trunk', points: [[0, 0, 0], [0.05, 0.3, 0], [-0.03, 0.62, 0]] },
  { do: 'crown', shape: 'layers', layers: 4, width: 0.9, foliage: 0 },
  { do: 'branch', t: 0.35, points: [[0, 0, 0], [0.1, 0.02, 0], [0.18, 0.08, 0]], mode: 'mirror' },
  { do: 'spray', branch: 0, from: 0.7, to: 1, count: 24, length: 0.05 },
] })
```

To grow a crown from pictures, send them first as data URLs. The side picture is the tree seen from its right.

```js
await call('treegen_reference', { front: frontDataUrl, side: sideDataUrl })
await call('treegen_draw', { steps: [{ do: 'crown', shape: 'picture', branches: 60 }] })
```

Compare the result with the pictures and take over their colours. `compare` returns values from 0 to 1 for the outline, the wood and the leaves of each picture.

```js
await call('treegen_reference', { colours: true })
await call('treegen_reference', { compare: true })
```

`place` copies a branch with everything on it. `card` puts a branch card on the wood. Make its picture first.

```js
await call('treegen_card', { branch: 3, view: 'front' })
await call('treegen_draw', { steps: [
  { do: 'place', branch: 3, t: 0.7, to: [-0.3, 0.2, 0.1], turn: 60, size: 0.6 },
  { do: 'card', t: 0.8, to: [0.2, 0.1, 0], card: 1 },
] })
```

With `treegen_edit`, set `cords` such as `{ depth: 0.8, twist: 1.4, count: 6 }` and `barkColours` such as `{ foot: '#6a6058', footHeight: 0.12 }`.

If a step is wrong, the error names it, such as `Step 2: No branch 40`, and the tree stays as it was. See [Draw branches](../guides/draw-branches.md).

### Change tree height

With a tree or shrub selected, set the height in metres. The default `natural` mode grows the crown while keeping foliage close to its preset size. The independent `leafSize` and `radius` controls keep their saved values.

```js
await window.treeGenStudio.call('treegen_edit', { height: 20, heightMode: 'natural' })
```

To reproduce the earlier scaling, set `heightMode` to `'legacy'`. See [height and mesh dimensions](../guides/shape.md#adjust-the-trunk-and-mesh).

### Fit roots to a site

With a tree or shrub selected, use `treegen_edit` to [fit its roots](../guides/roots.md#root-sites). Dimensions and offsets are in metres, rotations in degrees. Heading is the uphill direction from +X towards +Z.

```js
await window.treeGenStudio.call('treegen_edit', {
  rootSite: {
    slope: 18,
    heading: 120,
    reach: 1.2,
    branching: 0.82,
    props: [
      { kind: 'rock', stone: 'Granite Boulder', width: 2.3, height: 1.1, depth: 2.1,
        x: 0.38, lift: -0.29, seed: 42 },
    ],
  },
})
```

A patch such as `{ rootSite: { exposure: 0.6 } }` keeps the other site settings. Supplying `props` replaces the list. Set `rootSite` to `{ enabled: false }` in an edit to remove the site. Use the editor’s file picker to supply a local mesh. If the encoded project exceeds 64 KiB, `treegen_project` returns the project with `url: null`. Use **Save** for a JSON project instead.

### Inspect field references

```js
const { study } = await window.treeGenStudio.call('treegen_state', { study: true })
console.table(study.metrics)
console.log(study.reference.sources, study.current, study.baseline)
```

The call measures the individual base model, including when another view is open. It leaves the editor untouched. The [field reference guide](../library/field-references.md) explains source matching and measurement limits.

## Register a tool in your own Three.js application

The npm module exports a reusable registry. It validates flat objects of strings, booleans, integers and finite numbers. Supported constraints include required fields, enumerations, numeric bounds, string length limits and patterns. Unknown fields are rejected. Pass a signal to cancel before dispatch or forward it from a handler to cancellable work.

```js
import { createToolRegistry, findAssets } from 'threejs-tree-gen'

const tools = createToolRegistry([{
  name: 'find_plants',
  description: 'Find up to ten plants by name or habitat.',
  properties: { search: { type: 'string', maxLength: 100 } },
  required: ['search'],
  readOnly: true,
  run: ({ search }) => findAssets({ search }).slice(0, 10).map(a => a.name)
}])
const unregister = await tools.register()
const names = await tools.call('find_plants', { search: 'alpine' })
// When your application unmounts
unregister?.()
```
