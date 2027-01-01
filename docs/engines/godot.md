# Import a tree into Godot

Tested with Godot 4.8 in Forward+. [Watch the recording (0:40)](https://youtu.be/A_GRCrj6N7k)

1. Copy `plugins/godot/addons/treegen` from the [engine kit](https://github.com/SamG-Coder/ProcThreeTree/releases/latest/download/TreeGen-Engines.zip) into `res://addons/treegen`. Enable **TreeGen Studio** under **Project Settings → Plugins**.
2. Drop `Oak.treegen` into the project and instantiate the imported **PackedScene**. Add a camera and a light. Move the camera away to check the LOD switch.
3. Add an **Area3D** and assign it to **Wind Area** on the tree root. Set the wind force magnitude to 2. Rotate the area or its wind source to turn the wind.

![Mobile oak in Godot Forward+](../images/screens/godot.webp)

## Use an impostor far away

An impostor shows the whole tree on one card of two triangles.

1. In Studio, choose a method under **LODs → Final impostor** and click **Export → Impostor atlas**. Keep the ZIP.
2. In Godot, choose **Project → Tools → Create TreeGen impostor from atlas** and select the ZIP. The add-on saves a scene with the card and its textures.
3. Instantiate the scene where you need a distant tree. It receives light and casts shadows.
4. To switch from a tree to its impostor, place both at the same spot. Assign the impostor to **Impostor** on the tree root and set **Impostor Below**. 0.06 means 6% of the view height.

![A mesh and three impostors of an oak in Godot from the side, at an angle and from above](../images/godot-impostors.webp)

**Depth blend**, **Full sphere** and **Latitude rows** work from above. A ring or a billboard only suits cameras at its own height. [Compare the methods](../guides/impostors.md)

## Check your import

The foliage responds to the area. Without the assignment the tree uses the wind settings from Studio.

[More fixes](../reference/troubleshooting.md) · [Material settings and tests](plugins.md#godot) · [Export a whole scene](scene-projects.md)
