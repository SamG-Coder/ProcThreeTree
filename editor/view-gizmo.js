import { MathUtils, Quaternion, Spherical, Vector3 } from 'three'
import { axisColors } from './studio.js'

const duration = 320
const names = ['X', 'Y', 'Z', '−X', '−Y', '−Z']
const directions = names.map((_, i) => new Vector3().setComponent(i % 3, i < 3 ? 1 : -1))

// Six ends of the scene axes. A click swings the camera around the orbit target.
// The buttons are made once and only moved, so a redraw never swallows a click.
export function viewGizmo(host, camera, controls, { ready, turned, invalidate }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const lastRotation = new Quaternion(0, 0, 0, 0),
    inverse = new Quaternion(),
    v = new Vector3(),
    angles = new Spherical()
  let turn, polarLimit
  host.innerHTML =
    '<svg viewBox="-50 -50 100 100" aria-hidden="true">' +
    axisColors.map((c) => `<line stroke="${c}" />`).join('') +
    '</svg>'
  const lines = [...host.querySelectorAll('line')]
  const buttons = names.map((name, i) => {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = name
    button.title = `View from ${name}`
    button.setAttribute('aria-label', button.title)
    button.className = i < 3 ? 'positive' : ''
    button.style.setProperty('--axis', axisColors[i % 3])
    button.onclick = () => look(i)
    host.append(button)
    return button
  })

  function look(end) {
    if (!ready()) return
    v.copy(camera.position).sub(controls.target).normalize()
    // The end that already faces the viewer leads to the opposite side. During
    // a turn, that is the end it is heading for.
    if (turn ? turn.end === end : v.dot(directions[end]) > 0.999) end = (end + 3) % 6
    // Use up the remaining orbit damping. It would push the camera off the axis.
    const damping = controls.enableDamping
    controls.enableDamping = false
    controls.update(0)
    controls.enableDamping = damping
    const from = angles.setFromVector3(v.copy(camera.position).sub(controls.target)).clone()
    const to = new Spherical().setFromVector3(directions[end])
    // Swing the short way round. From above and below, X points right.
    const swing = MathUtils.euclideanModulo(to.theta - from.theta + Math.PI, 2 * Math.PI) - Math.PI
    // The orbit stops at the ground. Lift that limit until the camera is above it again.
    if (to.phi > controls.maxPolarAngle) {
      polarLimit = controls.maxPolarAngle
      controls.maxPolarAngle = Math.PI
    }
    turn = { end, from, swing, phi: to.phi }
    turned(end)
    if (reduced.matches) step(1)
    invalidate()
  }
  function step(k) {
    const { from, swing, phi } = turn
    angles.set(from.radius, MathUtils.lerp(from.phi, phi, k), from.theta + swing * k).makeSafe()
    camera.position.setFromSpherical(angles).add(controls.target)
    controls.update(0)
    if (k === 1) turn = null
    else turn.position = camera.position.clone()
  }
  return {
    // Advances a turn. Returns false when the camera belongs to someone else.
    update(time) {
      if (!turn) {
        if (polarLimit && controls.getPolarAngle() <= polarLimit) this.release()
        return false
      }
      // A drag, a zoom or a new framing during the turn takes over.
      if (!controls.enabled || (turn.position && !turn.position.equals(camera.position))) {
        turn = null
        return false
      }
      turn.start ??= time
      step(MathUtils.smoothstep(time - turn.start, 0, duration))
      return true
    },
    release() {
      if (polarLimit) controls.maxPolarAngle = polarLimit
      polarLimit = undefined
    },
    // Forest sets a polar limit of its own.
    forget() {
      polarLimit = undefined
    },
    draw() {
      if (lastRotation.equals(camera.quaternion)) return
      lastRotation.copy(camera.quaternion)
      inverse.copy(camera.quaternion).invert()
      buttons.forEach((button, i) => {
        const { x, y, z } = v.copy(directions[i]).applyQuaternion(inverse).multiplyScalar(36)
        Object.assign(button.style, {
          left: 50 + x + '%',
          top: 50 - y + '%',
          zIndex: Math.round(z) + 40,
        })
        button.classList.toggle('back', z < -4)
        if (i > 2) return
        lines[i].setAttribute('x2', x)
        lines[i].setAttribute('y2', -y)
      })
    },
  }
}
