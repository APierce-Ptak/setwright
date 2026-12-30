// 4 x 4 matrix math for the 3D view, in WebGL's column-major order (each run of four numbers is one
// column). Angles are in radians, distances in inches.
import { vec3 } from '../engine/exchange.js';

// a × b: apply b first, then a.
export function multiplyMatrices(a, b) {
  const out = [];
  for (let column = 0; column < 4; column++)
    for (let row = 0; row < 4; row++)
      out.push(
        a[row] * b[column * 4] +
          a[4 + row] * b[column * 4 + 1] +
          a[8 + row] * b[column * 4 + 2] +
          a[12 + row] * b[column * 4 + 3],
      );
  return out;
}

// A camera lens: vertical field of view, width / height, and the nearest and farthest distances
// it draws.
export function perspective(fieldOfView, aspect, near, far) {
  const f = 1 / Math.tan(fieldOfView / 2);
  return [
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) / (near - far), -1,
    0, 0, (2 * far * near) / (near - far), 0,
  ]; // prettier-ignore
}

// The right (x), up (y) and backward (z) directions of a camera at eye looking at target.
export function cameraAxes(eye, target, up = [0, 1, 0]) {
  const z = vec3.norm(vec3.sub(eye, target));
  const x = vec3.norm(vec3.cross(up, z));
  return { x, y: vec3.cross(z, x), z };
}

// The view matrix for a camera at eye with the given axes: world to camera space.
export function lookAt(eye, axes) {
  const { x, y, z } = axes;
  return [
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -vec3.dot(x, eye), -vec3.dot(y, eye), -vec3.dot(z, eye), 1,
  ]; // prettier-ignore
}
