# Import a tree into Unity

Tested with Unity 6000.6.7f1 in the Built-in, URP and HDRP pipelines. [Watch the recording (0:40)](https://youtu.be/30V00_FTOcY)

1. In Package Manager, choose **Install package from disk**. Select `plugins/unity/package.json` from the [engine kit](https://github.com/SamG-Coder/ProcThreeTree/releases/download/v2.27.0/TreeGen-Engines.zip) and keep that folder in place.
2. Copy `Oak.treegen` into Assets. Drag the imported root into the scene. Inspect its **LODGroup**, or add it as a Terrain tree prototype.
3. Select a Wind Zone and choose **Tools → TreeGen → Bind Wind Zone**. Bind one per scene. Try Main at 0, then 2. For spherical wind, place the tree inside the zone radius.

![Two oak instances on Unity Terrain](../images/screens/terrain.webp)

## Choose a shader

| Shader | Pipelines | Use it when |
| --- | --- | --- |
| Standard | Built-in, URP, HDRP | You want it to work everywhere. This is the default. |
| Shader Graph | URP | You want to change the material in Unity's graph editor. |

Set the default in Studio under **Export → Settings → Unity shader**. To change one tree in Unity, select the `.treegen` file, set **Shader** in the Inspector and click **Apply**. You can switch back at any time.

Both use the same code for wind, cutouts and colour, so a tree looks the same with either. To make your own version, copy `FoliageGraph.shadergraph` from the package's Runtime folder into Assets. Package updates replace the original. Then assign your copy to a duplicate of the tree's material.

In a project without URP, a tree set to Shader Graph uses the standard shader and shows a warning. It switches by itself when you change the pipeline.

## Surface Cache GI

Both shaders support Unity's real-time bounce light in URP. Tested with Unity 6000.6.7f1.

1. In **Project Settings → Player → Scripting Define Symbols**, add `SURFACE_CACHE`.
2. In the same window, turn off **Static Batching**.
3. Select your URP Renderer asset and add **Surface Cache Global Illumination** under **Add Renderer Feature**.

Trees then receive light that bounces off the ground and walls, and pass their own colour on. The shaders also write normals and motion vectors for effects such as temporal anti-aliasing.

## Check your import

The sample has three LODs and 22 collision capsules. The trunk stays rooted while the canopy moves.

- **Grey or washed-out leaves:** use Linear colour space. Only albedo is sRGB.
- **Change when levels switch:** select the imported `.treegen` file, tick **Custom switches** in the Inspector, move the sliders and choose **Apply**. The LODGroup of an imported model is read-only, so this is the place to edit it. Your values stay when you export the tree again.
- **Change the triangles of a level:** in Studio, set **Detail** under **LODs**, then export again. [Read about levels](../guides/levels.md#build-a-set-of-levels).
- **No colliders:** in Studio set **LODs → Collision** to **Trunk** or **Trunk + limbs**, then export the `.treegen` file again. The importer adds a CapsuleCollider for each capsule.
- **No wind:** bind a Wind Zone, then check its Main value.

[More fixes](../reference/troubleshooting.md) · [Material settings and tests](plugins.md#unity) · [Export a whole scene](scene-projects.md)
