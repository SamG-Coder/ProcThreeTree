# Model effects

Open [**Effects**](https://samg-coder.github.io/ProcThreeTree/?view=effects) beside **Compare** in the model viewport. On narrow screens, tap the sparkles icon. Try **Autumn**, **Rain** and **Storm** together, then press **Split view** and drag the handle across the crown. The original stays on the left and the test stays on the right. Orbit and zoom to check both sides at the same scale.

![Twelve previews of a single English oak in the order shown in the Effects dropdown](../images/model-effects.webp)

| Layer | Choices | What to look for |
| --- | --- | --- |
| Season | Spring, Summer, Autumn, Winter | New growth and petals, summer greens and pollen, turning and falling leaves, then frost and leaf loss on deciduous trees. Evergreens retain their needles. |
| Environment | Rain, Snow, Mist, Moss | Wet highlights and puddles, powder on upward surfaces, fog close to the ground and moss on sheltered bark or stone. |
| Damage | Drought, Insects, Storm, Fire | Drying leaves, bite holes, windward foliage loss and soot with glowing cracks. Use **Inspect foliage** for a closer look at insect damage. |

Choose one tile per row. Move its slider to adjust strength. Select the same tile again to remove that layer. The eye button shows the original without clearing the test. Use the arrow keys on the split handle to move it or press **Escape** there to return to a single view. **Clear** removes all three layers.

**Play** and **Pause** control model effects, seasonal snowfall and twinkling lights, even without a selected layer. Motion starts paused if your device requests reduced motion. Wind and turntable rotation have their own toolbar buttons.

## Export the effects

[Export → Sprite & sheet](sprites.md) can bake the selected layers into the sprite. For textures, open **Export** and tick **Include current effects in textures**. It works with GLB, glTF, FBX, USDZ, OBJ ZIP, the meshes of an LOD bundle and **PBR textures**. The file name lists the effects, such as `english-oak-42-autumn-snow-maps.zip`.

To change seasons on one tree in a game, export the model once, then export **PBR textures** for each season. The mesh, UVs and normal maps stay the same, so you can switch or blend the albedo and ORM textures. Choose the format of your model under **Settings → PBR textures match**. **Fire** adds an emissive map for the glowing cracks.

A texture repeats over all leaves and the whole trunk, so it shows a typical part of the tree. Snow does not collect only on top and moss does not stop above the roots. Each quarter of the leaf atlas changes on its own, which keeps mixed colours in autumn. Lost leaves become transparent. Particles, mist, bending and motion stay in the preview. Engine plugins, skeletal meshes and the impostor atlas export without effects.

Without the tick, effects leave every export as it was. They never change the recipe, project link, undo history, mesh, viewport PNG or impostor atlas. Reloading clears the test. For a condition stored in the recipe, choose **Shape → Growth form**.

Effects run on real-time meshes, LOD previews and lit impostors. Forest, Compare, Path trace and impostor diagnostic views suspend them. An impostor uses its captured colours, normals and depth to estimate leaf coverage. It cannot reveal branches hidden by the foliage when it was baked. Use Mesh to inspect individual leaves and branches.
