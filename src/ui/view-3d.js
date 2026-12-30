// The 3D view: every part of every piece is a box, drawn in one instanced WebGL2 call, lit by up to
// six spotlights with a shadow map each. Also the camera, and picking which piece is under the
// pointer. Sizes come from parts(piece), the single source of truth; nothing here is a copy.
import { vec3 } from '../engine/exchange.js';
import { parts } from '../engine/parts.js';
import { makeLight } from '../engine/sample.js';
import { linearRgb, DEGREE, feetAndInches } from '../engine/units.js';
import { byId } from './dom.js';
import { cameraAxes, lookAt, multiplyMatrices, perspective } from './matrix.js';
import {
  DEPTH_ONLY_SHADER,
  FLOATS_PER_BOX,
  FRAGMENT_SHADER,
  SELECTED,
  SURFACE,
  VERTEX_SHADER,
} from './shaders.js';
import { app, currentScene, selectedPiece, scriptLineOf } from './state.js';

export const canvas = byId('cv');
export const gl = canvas.getContext('webgl2', { antialias: true });

const SHADOW_MAP_SIZE = 1536; // pixels, per light
const FIELD_OF_VIEW = 38 * DEGREE;
const NARROW_ASPECT = 1.15; // below this width / height, widen the view to keep the stage in it
const RAW_WOOD = '#cda878';
const WORK_LIGHT = () => makeLight('w', '#ffffff', 0.5, 80, -120, 260, 260, 0, -30);

let boxCount = 0;
let boxData = new Float32Array(0);
// Boxes that belong to a piece, for picking: center, size, turn and the piece's id.
let pickable = [];
let frameRequest = 0;
let shadowsDirty = true; // the boxes changed, so the shadow maps must be drawn again
const gpu = gl ? setUpGpu() : null;
if (!gl) byId('nogl').style.display = 'grid';

// ---------- graphics card setup ----------

function setUpGpu() {
  const program = fragmentSource => {
    const linked = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        console.error(gl.getShaderInfoLog(shader));
      gl.attachShader(linked, shader);
    }
    gl.linkProgram(linked);
    return linked;
  };
  const main = program(FRAGMENT_SHADER);
  const depthOnly = program(DEPTH_ONLY_SHADER);

  gl.bindVertexArray(gl.createVertexArray());
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(unitCube()), gl.STATIC_DRAW);
  // Attributes 0 and 1: corner and face normal, 3 floats each, 6 floats per vertex.
  for (const location of [0, 1]) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, location * 12);
  }
  // Attributes 2 to 5, one set per box: center, size, turn, color with surface type.
  const instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  const perBox = [
    [2, 3, 0],
    [3, 3, 12],
    [4, 1, 24],
    [5, 4, 28],
  ];
  for (const [location, floats, offset] of perBox) {
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, floats, gl.FLOAT, false, FLOATS_PER_BOX * 4, offset);
    gl.vertexAttribDivisor(location, 1);
  }

  // One depth texture layer per light, compared in the shader for soft shadows.
  const shadowMaps = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, shadowMaps);
  gl.texStorage3D(
    gl.TEXTURE_2D_ARRAY,
    1,
    gl.DEPTH_COMPONENT24,
    SHADOW_MAP_SIZE,
    SHADOW_MAP_SIZE,
    6,
  );
  for (const [parameter, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
  ])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, parameter, value);

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  return {
    main,
    depthOnly,
    instances,
    shadowMaps,
    shadowFrame: gl.createFramebuffer(),
    uniform: (prog, name) => gl.getUniformLocation(prog, name),
  };
}

// The 36 corners (12 triangles) of a cube 1 in on each side, centered on 0, each followed by its
// face's normal. Triangles wind counterclockwise seen from outside, so back faces can be culled.
function unitCube() {
  const corners = [];
  for (let axis = 0; axis < 3; axis++)
    for (const side of [-1, 1]) {
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      const square = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, -1],
        [1, 1],
        [-1, 1],
      ];
      if (side < 0) square.reverse();
      for (const [a, b] of square) {
        const corner = [0, 0, 0];
        const normal = [0, 0, 0];
        corner[axis] = side / 2;
        corner[u] = a / 2;
        corner[v] = b / 2;
        normal[axis] = side;
        corners.push(...corner, ...normal);
      }
    }
  return corners;
}

// ---------- the boxes ----------

// Rebuild the boxes from the scene: the stage, every piece's parts, the actor figure, and on the
// Lights tab a marker for each light. Then draw.
export function scene3d() {
  const data = [];
  pickable = [];
  const box = (x, y, z, width, height, depth, turn, color, surface, pieceId) => {
    data.push(x, y, z, width, height, depth, turn, ...color, surface);
    if (pieceId) pickable.push({ x, y, z, width, height, depth, turn, id: pieceId });
  };
  const [stageWidth, stageDepth] = app.project.stage;
  box(0, -4, 0, stageWidth, 8, stageDepth, 0, linearRgb('#5a4a3c'), SURFACE.stageFloor);
  box(0, -14, 0, 2400, 8, 2400, 0, linearRgb('#2b2a2a'), SURFACE.painted); // the house floor
  for (const piece of currentScene().pieces) addPieceBoxes(piece, box);
  if (app.viewOptions.man) addActorFigure(stageWidth, stageDepth, box);
  // Light markers go last: the shadow pass leaves them out by drawing fewer boxes.
  if (app.tab === 'light')
    currentScene().l.forEach((light, i) =>
      box(
        light.x,
        light.y,
        light.z,
        9,
        9,
        9,
        0.6,
        light.on ? linearRgb(light.c) : [0.1, 0.1, 0.1],
        SURFACE.glowing + (i === app.lightIndex ? SELECTED : 0),
      ),
    );
  boxData = new Float32Array(data);
  boxCount = data.length / FLOATS_PER_BOX;
  shadowsDirty = true;
  showPieceTag();
  requestRender();
}

// Each visible part of a piece, turned with the piece. A part with a split height (a wall's
// wainscot) is drawn as two boxes: trim paint below the split, main paint above.
function addPieceBoxes(piece, box) {
  const turn = piece.rot * DEGREE;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const selected = piece.id === app.selectedPieceId ? SELECTED : 0;
  for (const part of parts(piece)) {
    if (part.hide) continue;
    const raw = part.c === 0;
    const paint = raw ? RAW_WOOD : part.c === 1 ? piece.c1 : part.c === 2 ? piece.c2 : part.c;
    const surface = part.glow
      ? SURFACE.glowing
      : part.leaf
        ? SURFACE.leaf
        : raw
          ? SURFACE.rawWood
          : SURFACE.painted;
    const at = (y, height, color) =>
      box(
        piece.x + cos * part.x + sin * part.z,
        piece.y + y,
        piece.z - sin * part.x + cos * part.z,
        part.sx,
        height,
        part.sz,
        turn,
        linearRgb(color),
        surface + selected,
        piece.id,
      );
    const bottom = part.y - part.sy / 2;
    const top = bottom + part.sy;
    if (part.split && bottom < part.split && top > part.split) {
      at((bottom + part.split) / 2, part.split - bottom, piece.c2);
      // Added in this order on purpose: the same rounding as before, the same pixels.
      at((part.split + bottom + part.sy) / 2, top - part.split, paint);
    } else at(part.y, part.sy, part.split && bottom < part.split ? piece.c2 : paint);
  }
}

// A plain 5 ft 8 in figure at the downstage right corner, for scale.
function addActorFigure(stageWidth, stageDepth, box) {
  const x = stageWidth / 2 - 34;
  const z = stageDepth / 2 - 34;
  const gray = linearRgb('#9a9a9a');
  for (const side of [-1, 1]) {
    box(x + side * 4, 16, z, 6, 32, 6, 0, gray, SURFACE.painted); // leg
    box(x + side * 10.5, 42, z, 3.5, 24, 4, 0, gray, SURFACE.painted); // arm
  }
  box(x, 44, z, 17, 24, 8, 0, gray, SURFACE.painted); // body
  box(x, 58, z, 4, 4, 4, 0, gray, SURFACE.painted); // neck
  box(x, 64, z, 6.5, 8.5, 7, 0, gray, SURFACE.painted); // head
}

// The note over the 3D view: the selected piece's size and script line, or how to move around.
export function showPieceTag() {
  const piece = selectedPiece();
  const line = piece?.word && scriptLineOf(piece);
  byId('tag').textContent = piece
    ? `${piece.name}: ${feetAndInches(piece.w)} wide, ${feetAndInches(piece.h)} high` +
      (line ? `. Script: “${line.t}”` : '')
    : 'Drag to orbit. Scroll or pinch to zoom. Shift-drag or two fingers to pan.';
}

// ---------- camera ----------

// Where the camera is: app.camera holds its angles around the point it looks at, and distance.
function cameraEye() {
  const { az, el, dist, t: target } = app.camera;
  const azimuth = az * DEGREE;
  const elevation = el * DEGREE;
  const level = Math.cos(elevation);
  return [
    target[0] + dist * Math.sin(azimuth) * level,
    target[1] + dist * Math.sin(elevation),
    target[2] + dist * Math.cos(azimuth) * level,
  ];
}

// The camera's position (e) and axes (b). Looking straight down, "up" on screen is upstage.
export function cameraBasis() {
  const eye = cameraEye();
  const azimuth = app.camera.az * DEGREE;
  const up = app.camera.el > 89 ? [-Math.sin(azimuth), 0, -Math.cos(azimuth)] : [0, 1, 0];
  return { e: eye, b: cameraAxes(eye, app.camera.t, up) };
}

// The vertical field of view. On a narrow screen it widens so the full width stays in view.
export function fieldOfView() {
  const aspect = canvas.clientWidth / canvas.clientHeight;
  return aspect > NARROW_ASPECT
    ? FIELD_OF_VIEW
    : 2 * Math.atan((Math.tan(FIELD_OF_VIEW / 2) * NARROW_ASPECT) / aspect);
}

// ---------- drawing ----------

export const requestRender = () => {
  frameRequest ||= requestAnimationFrame(render);
};

// Draw now instead of at the next frame, for a screenshot. Cancels a frame already asked for.
export function renderNow() {
  cancelAnimationFrame(frameRequest);
  render();
}

function render() {
  frameRequest = 0;
  if (!gl) return;
  const scale = Math.min(devicePixelRatio, 2);
  const width = Math.round(canvas.clientWidth * scale);
  const height = Math.round(canvas.clientHeight * scale);
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const workLights = app.viewOptions.work;
  const lights = workLights ? [WORK_LIGHT()] : currentScene().l.filter(light => light.on);
  const views = lights.map(lightView);
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.instances);
  if (shadowsDirty) {
    gl.bufferData(gl.ARRAY_BUFFER, boxData, gl.DYNAMIC_DRAW);
    drawShadowMaps(views);
    shadowsDirty = false;
  }
  drawView(width, height, lights, views, workLights);
}

// What a spotlight sees: its position, beam direction, and the matrix into its shadow map.
function lightView(light) {
  const position = [light.x, light.y, light.z];
  const axes = cameraAxes(position, [light.tx, light.ty, light.tz + 0.01]);
  const lens = perspective(Math.min(light.b * 1.08 + 2, 120) * DEGREE, 1, 20, 900);
  return {
    position,
    direction: axes.z.map(v => -v),
    matrix: multiplyMatrices(lens, lookAt(position, axes)),
  };
}

// Depth from each light's point of view, into its layer of the shadow map texture.
function drawShadowMaps(views) {
  gl.useProgram(gpu.depthOnly);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.shadowFrame);
  gl.viewport(0, 0, SHADOW_MAP_SIZE, SHADOW_MAP_SIZE);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  gl.polygonOffset(1.5, 3);
  // Light markers are the last boxes and cast no shadow.
  const casting = boxCount - (app.tab === 'light' ? currentScene().l.length : 0);
  views.forEach((view, layer) => {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gpu.shadowMaps, 0, layer);
    gl.drawBuffers([gl.NONE]);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(gpu.uniform(gpu.depthOnly, 'uViewProjection'), false, view.matrix);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, casting);
  });
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

function drawView(width, height, lights, views, workLights) {
  gl.viewport(0, 0, width, height);
  gl.clearColor(0.1, 0.098, 0.098, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(gpu.main);
  const uniform = name => gpu.uniform(gpu.main, name);
  const { e: eye, b: axes } = cameraBasis();
  const lens = perspective(fieldOfView(), width / height, 8, 4000);
  gl.uniformMatrix4fv(uniform('uViewProjection'), false, multiplyMatrices(lens, lookAt(eye, axes)));
  gl.uniform1i(uniform('uLightCount'), lights.length);
  gl.uniform1f(uniform('uGrid'), app.viewOptions.grid ? 1 : 0);
  const ambient = workLights ? 0.62 : currentScene().amb;
  gl.uniform3f(uniform('uAmbient'), ambient, ambient, ambient);
  if (lights.length) {
    gl.uniform3fv(
      uniform('uLightPosition'),
      views.flatMap(view => view.position),
    );
    gl.uniform3fv(
      uniform('uLightDirection'),
      views.flatMap(view => view.direction),
    );
    gl.uniform3fv(
      uniform('uLightColor'),
      lights.flatMap(light => linearRgb(light.c).map(v => v * light.i * 1.5)),
    );
    gl.uniform1fv(
      uniform('uLightCone'),
      lights.map(light => Math.cos((light.b / 2) * DEGREE)),
    );
    gl.uniformMatrix4fv(
      uniform('uLightMatrix'),
      false,
      views.flatMap(view => view.matrix),
    );
  }
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, boxCount);
}

new ResizeObserver(requestRender).observe(canvas);
canvas.addEventListener('webglcontextlost', () => {
  byId('nogl').style.display = 'grid';
});

// ---------- picking ----------

// The ray from the camera through the pointer: start (e) and direction (d), in world space.
export function pointerRay(event) {
  const rect = canvas.getBoundingClientRect();
  const { e: eye, b: axes } = cameraBasis();
  const spread = Math.tan(fieldOfView() / 2);
  const x =
    ((((event.clientX - rect.left) / rect.width) * 2 - 1) * spread * rect.width) / rect.height;
  const y = (1 - ((event.clientY - rect.top) / rect.height) * 2) * spread;
  return { e: eye, d: vec3.norm([0, 1, 2].map(i => axes.x[i] * x + axes.y[i] * y - axes.z[i])) };
}

// The nearest piece box under the pointer: { distance, id, y } (y: the height hit), or null.
export function pick(event) {
  const { e: eye, d: direction } = pointerRay(event);
  let nearest = null;
  for (const box of pickable) {
    const distance = rayHitsBox(eye, direction, box);
    if (distance !== null && (!nearest || distance < nearest.distance))
      nearest = { distance, id: box.id, y: eye[1] + direction[1] * distance };
  }
  return nearest;
}

// How far along the ray it enters the box, or null if it misses. The ray is turned into the box's
// own axes, then clipped against the box's three pairs of faces.
function rayHitsBox(eye, direction, box) {
  const cos = Math.cos(box.turn);
  const sin = Math.sin(box.turn);
  const dx = eye[0] - box.x;
  const dz = eye[2] - box.z;
  const start = [cos * dx - sin * dz, eye[1] - box.y, sin * dx + cos * dz];
  const along = [
    cos * direction[0] - sin * direction[2],
    direction[1],
    sin * direction[0] + cos * direction[2],
  ];
  const half = [box.width / 2, box.height / 2, box.depth / 2];
  let enter = 0;
  let exit = 1e9;
  for (let i = 0; i < 3; i++) {
    const near = (-half[i] - start[i]) / (along[i] || 1e-9);
    const far = (half[i] - start[i]) / (along[i] || 1e-9);
    enter = Math.max(enter, Math.min(near, far));
    exit = Math.min(exit, Math.max(near, far));
  }
  return enter <= exit ? enter : null;
}

// Where the pointer's ray meets the level plane at height y: [x, z], or null if it does not
// (pointing away, or too far off).
export function pointerOnPlane(event, y) {
  const { e: eye, d: direction } = pointerRay(event);
  const distance = (y - eye[1]) / direction[1];
  return distance > 0 && distance < 3000
    ? [eye[0] + direction[0] * distance, eye[2] + direction[2] * distance]
    : null;
}
