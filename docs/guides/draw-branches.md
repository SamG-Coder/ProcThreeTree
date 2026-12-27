# Draw branches

Choose an upright tree or woody shrub. Press **B**, use the pencil in the viewport, or choose **Workspace → Draw branches**. The editor pauses wind and turntable motion while you work.

![A hand-drawn English Oak with the selected branch and its three handles](../images/screens/draw-branches.webp)

[Download the editable oak](../files/drawn-english-oak.json). In Studio, choose **Open**, select the JSON, press **B** and select **Branch 1**. Drag its white base higher up the trunk. **Branch 7** moves with it.

## From the ground up

1. Choose **Start from ground**. Begin at the ground marker or place the base anywhere in the view and drag upwards. The first completed stroke replaces the tree. **Undo** restores it. Press **Esc** before finishing to cancel a stroke.
2. Choose a brush under **Next stroke**. **Leafy** grows side shoots, **Twig** creates a thinner branch with fewer shoots and **Bare** draws the wood alone. Hover over wood to see the snap point and a dashed preview. Click to sprout, or hold and draw a different curve. New branches can begin on earlier strokes or generated twigs.
3. Scroll during the stroke to move its end closer or farther away. For a different drawing plane, drag empty space to orbit first. Scrolling between strokes zooms. **F** frames the result.
4. Select the trunk in **Drawn branches** and choose **Grow crown** to add procedural side branches. Use **Remove crown** to return to your own strokes. A bare branch also has **Grow foliage**.
5. Choose **Done**. In the regular Shape inspector, **Edit drawing** reopens the tool and **Scale height** resizes the drawn tree. **Save** writes an editable JSON project. Open it and press **B** to continue. Exported meshes include the generated bark and foliage. The drawing guides stay in Studio.

## Trace a reference image

Recreate a tree you know from a photo or a drawing. A picture taken from far away, straight from the side, works best.

1. Choose **Add image** under **Reference image**. You can also drop a file on the view or paste one. PNG, JPEG and WebP work.
2. Studio looks straight at the picture through a flat, **Orthographic** view. If the background is plain or transparent, it also stands the tree in the picture on the ground marker and scales it.
3. To line it up yourself, choose **Move image**, then drag the picture and scroll to resize it. **Height** sets how tall the picture is in metres.
4. Choose **Start from ground** and trace the trunk, then the branches.
5. Orbit at any time to give branches depth. The picture stays in place, and **Match view** returns to it.

| Control | Result |
| --- | --- |
| **Front**, **Side** | Use two pictures, one from the front and one from the right. |
| **Behind tree**, **In front** | Put the picture behind your strokes, or over them to compare. |
| **Opacity** | Fade the picture. |
| Mirror button | Flip the picture left to right. |

The picture stays on your computer. **Save** stores a copy in the project file. Share links and exported models leave it out.

## Move a point along an axis

1. Choose **Shape** and click a point on a drawn branch or trunk. A ring marks it. Without a click, the ring is on the tip.
2. Press **G** and move the mouse. No button needs to be held.
3. Press **X**, **Y** or **Z** to follow one axis. A coloured line shows it. **Y** points up. Press the same key again to move freely.
4. Press **Shift** with **X**, **Y** or **Z** to leave that axis out and move on the other two.
5. Type a distance in metres for an exact move, such as `1.5` or `-0.25`. The number runs along the locked axis. With two or three free axes it runs along the first one. **Backspace** removes a digit. With no digits left, the mouse takes over again.
6. Press **Enter** or click to confirm. Press **Esc** or right-click to put everything back.

The top of the view shows the axes and the distance. A move is one step in **Undo**. In **Draw** mode, **G** moves the tip of the selected stroke.

The white base always stays on wood. With an axis or a typed distance, it goes to the closest place on a stem.

To look straight along an axis, click its end on the axes in the top right corner. Click it again to see the opposite side. Narrow windows hide the axes.

## Edit a fork

| Control | Result |
| --- | --- |
| **G** | Move the ringed point with the mouse, along an axis or by an exact distance. |
| **Shape** or **V** | Select a drawn branch on the tree or in the list. Drag the curve to bend it. Pull the green tip to extend or shorten it. |
| White base handle | Drop the selected branch onto another stem to move it and its descendants. Dropping in empty space cancels the move. |
| **Thickness**, **Tip width**, **Side shoots**, **Shoot length**, **Foliage** | Adjust the selected stroke. Choose **New stroke** to set the brush for future strokes. |
| **Fan out** | Add two copies of the selected fork and its descendants at ±120° around the parent stem. |
| **Vary** | Regenerate the selected stroke’s side shoots with another seed while keeping its path. |
| Eye button or **X** | Toggle wood-only inspection. The exported model keeps its leaves. |
| **Delete** | Cut a drawn branch and its descendants. **Ctrl/Cmd+Z** undoes the operation. Add **Shift** to redo. |
| **B** | Return to drawing. Choose another woody preset while drawing a custom trunk to apply its species and scale to the same strokes. |

You can add branches to a generated tree without starting over. The original procedural branches serve as attachment points. **Shape** and **Delete** operate on your strokes. When a procedural fork disappears after a settings change, the attached stroke moves to the closest surviving ancestor. The saved attachment stays available if the fork returns.

Each project supports a trunk plus up to 96 drawn branches. Studio resamples each stroke to at most 32 points and stores attachments relative to their parent. A dense drawing can reach the geometry budget sooner. Reduce **Side shoots** or **Foliage** on long branches if prompted. For large drawings, use a JSON file instead of a share link.
