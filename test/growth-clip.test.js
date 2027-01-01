import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {
  createGrowthClip,
  createSkinnedInstances,
  createTree,
  createTreeRig,
  createWindClip,
} from '../src/index.js'

const rigOf = (props, bones = 48) =>
  createTreeRig(createTree({ resolution: 128, ...props }), { maxBones: bones, profile: 'mobile' })
function pose(rig, clip, time) {
  const mixer = new T.AnimationMixer(rig),
    action = mixer.clipAction(clip).setLoop(T.LoopOnce, 1)
  action.clampWhenFinished = true
  action.play()
  mixer.setTime(time)
  rig.updateMatrixWorld(true)
  const sizes = rig.skeleton.bones.map((b) => b.getWorldScale(new T.Vector3()).x)
  const box = new T.Box3(),
    v = new T.Vector3()
  for (const mesh of rig.children)
    if (mesh.isSkinnedMesh) {
      mesh.skeleton.update()
      for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
        box.expandByPoint(
          mesh.applyBoneTransform(i, v.fromBufferAttribute(mesh.geometry.attributes.position, i)),
        )
    }
  mixer.stopAllAction()
  return { sizes, box, height: box.max.y - Math.min(0, box.min.y) }
}

test('growth starts as a seedling, never shrinks and ends on the finished tree', () => {
  for (const props of [
    { species: 'English Oak' },
    { species: 'Coconut Palm' },
    { species: 'Blanket Grass' },
  ]) {
    const rig = rigOf(props),
      full = rig.bounds.max.y - rig.bounds.min.y
    for (const options of [
      {},
      { variation: 1, trunkFirst: 1, branchTime: 0.2, hold: 0 },
      { easing: 'early', hold: 0.5 },
    ]) {
      const clip = createGrowthClip(rig, { duration: 4, fps: 12, ...options })
      assert.equal(clip.name, 'Growth')
      assert.equal(clip.tracks.length, rig.skeleton.bones.length)
      let last = null
      for (let f = 0; f <= 8; f++) {
        const now = pose(rig, clip, f / 2)
        for (const [i, s] of now.sizes.entries()) {
          assert.ok(s > 0 && s <= 1.0001)
          if (last) assert.ok(s >= last.sizes[i] - 1e-3, 'A branch shrank')
          const parent = rig.skeleton.bones.indexOf(rig.skeleton.bones[i].parent)
          if (parent >= 0) assert.ok(s <= now.sizes[parent] + 1e-3, 'A branch outgrew its parent')
        }
        if (!f)
          assert.ok(now.height < 0.06 * full, `${props.species} starts at ${now.height} of ${full}`)
        last = now
      }
      for (const s of last.sizes) assert.ok(Math.abs(s - 1) < 1e-4)
      assert.ok(Math.abs(last.height / full - 1) < 0.02)
    }
    rig.dispose()
  }
})

test('the wind fades in and hands over to the wind loop', () => {
  const rig = rigOf({ species: 'English Oak' }),
    wind = { strength: 1.2, speed: 1.5, direction: 60 }
  const grow = createGrowthClip(rig, { duration: 5, wind }),
    loop = createWindClip(rig, wind)
  for (const track of loop.tracks) {
    const mine = grow.tracks.find((t) => t.name === track.name)
    for (let k = 0; k < 4; k++)
      assert.ok(Math.abs(mine.values.at(k - 4) - track.values[k]) < 1e-6, 'Jump between the clips')
    assert.ok(Math.abs(mine.values[3] - 1) < 1e-6, 'The seedling starts at rest')
    // Nor is there a jump between two frames of the clip itself.
    for (let i = 4; i < mine.values.length; i += 4) {
      let dot = 0
      for (let k = 0; k < 4; k++) dot += mine.values[i + k] * mine.values[i + k - 4]
      assert.ok(dot > 0.999)
    }
  }
  rig.dispose()
})

test('a clip can shrink back, stay young and repeat from its seed', () => {
  const rig = rigOf({ species: 'English Oak' })
  const back = createGrowthClip(rig, { back: true, duration: 4 }),
    { values } = back.tracks[0]
  assert.ok(Math.abs(values[0] - values.at(-1)) < 1e-5)
  assert.ok(Math.abs(Math.max(...values) - 1) < 1e-5)
  const young = pose(rig, createGrowthClip(rig, { end: 0.7, duration: 2 }), 2)
  for (const s of young.sizes) assert.ok(Math.abs(s - 0.7) < 1e-4)
  const clip = (seed) => createGrowthClip(rig, { seed, duration: 1 }).tracks.map((t) => [...t.values])
  assert.deepEqual(clip(3), clip(3))
  assert.notDeepEqual(clip(3), clip(4))
  for (const bad of [
    { duration: 0 },
    { fps: 1000 },
    { start: 0.8, end: 0.5 },
    { easing: 'x' },
    { branchTime: NaN },
  ])
    assert.throws(() => createGrowthClip(rig, bad), RangeError)
  rig.dispose()
})

test('the preview shows the same sizes as the clip', () => {
  const rig = rigOf({ species: 'English Oak' }),
    options = { duration: 4, fps: 30 },
    clip = createGrowthClip(rig, options)
  const batch = createSkinnedInstances(rig, [new T.Matrix4()]),
    { data } = batch.boneTexture.image
  for (const time of [0, 0.25, 0.5, 1]) {
    batch.setGrowth(time, options)
    batch.updateWind(0, 0)
    const { sizes } = pose(rig, clip, time * 4)
    for (const [i, s] of sizes.entries())
      assert.ok(Math.abs(Math.hypot(data[i * 16], data[i * 16 + 1], data[i * 16 + 2]) - s) < 0.02)
  }
  batch.setGrowth(null)
  batch.updateWind(0, 0)
  assert.ok(Math.abs(data[0] - 1) < 1e-6)
  batch.dispose()
  rig.dispose()
})
