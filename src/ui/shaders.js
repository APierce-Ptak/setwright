// The 3D view's programs for the graphics card, in GLSL. Every part of every piece is a box: one
// unit cube, scaled, turned and moved per box. The fragment program paints each box by its
// surface type, lights it with up to MAX_LIGHTS spotlights and their shadow maps, darkens its
// edges a little so boxes read apart, and tints the selected piece.

// Surface types, sent with each box's color. SELECTED is added for the selected piece's boxes.
export const SURFACE = {
  painted: 0,
  leaf: 0.3, // foliage: no edge darkening
  rawWood: 1, // unpainted lumber, with grain
  stageFloor: 2, // floorboards, and the 1 ft grid when it is on
  glowing: 3, // lamp shades and light markers: lit from inside, no shading
};
export const SELECTED = 10;
export const MAX_LIGHTS = 6;
// Floats per box in the instance buffer: center (3), size (3), turn (1), color (3), surface (1).
export const FLOATS_PER_BOX = 11;

export const VERTEX_SHADER = `#version 300 es
// One corner of the unit cube, and the normal of its face.
layout(location = 0) in vec3 corner;
layout(location = 1) in vec3 faceNormal;
// Per box: center, size, turn about the vertical axis in radians, color and surface type.
layout(location = 2) in vec3 boxCenter;
layout(location = 3) in vec3 boxSize;
layout(location = 4) in float boxTurn;
layout(location = 5) in vec4 boxColor;

uniform mat4 uViewProjection;

out vec3 vWorld, vNormal, vLocal, vFaceNormal;
flat out vec3 vSize;
flat out vec4 vColor;

vec3 turn(vec3 v) {
  float c = cos(boxTurn), s = sin(boxTurn);
  return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
}

void main() {
  vLocal = corner * boxSize;
  vWorld = turn(vLocal) + boxCenter;
  vNormal = turn(faceNormal);
  vFaceNormal = faceNormal;
  vSize = boxSize;
  vColor = boxColor;
  gl_Position = uViewProjection * vec4(vWorld, 1);
}`;

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp sampler2DArrayShadow;

in vec3 vWorld, vNormal, vLocal, vFaceNormal;
flat in vec3 vSize;
flat in vec4 vColor;
out vec4 outColor;

// Spotlights: position, beam direction, color times brightness, cosine of half the beam angle,
// and the matrix into each one's shadow map.
uniform vec3 uLightPosition[${MAX_LIGHTS}], uLightDirection[${MAX_LIGHTS}];
uniform vec3 uLightColor[${MAX_LIGHTS}];
uniform float uLightCone[${MAX_LIGHTS}];
uniform mat4 uLightMatrix[${MAX_LIGHTS}];
uniform int uLightCount;
uniform vec3 uAmbient;
uniform float uGrid;
uniform sampler2DArrayShadow uShadowMaps;

const vec3 SELECTION_TINT = vec3(1, .25, .35);

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 43758.5); }

// Smooth value noise, for wood grain and paint texture.
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
    f.y);
}

void main() {
  float surface = mod(vColor.a, 10.);
  bool selected = vColor.a > 9.5;
  vec3 color = vColor.rgb;
  vec3 facing = abs(vFaceNormal);
  // Position on this face (faceAt) and the face's size (faceSize), in inches.
  vec2 faceAt, faceSize;
  if (facing.x > .5) { faceAt = vLocal.zy; faceSize = vSize.zy; }
  else if (facing.y > .5) { faceAt = vLocal.xz; faceSize = vSize.xz; }
  else { faceAt = vLocal.xy; faceSize = vSize.xy; }

  if (surface > 2.5) {
    outColor = vec4(pow(color, vec3(1. / 2.2)), 1);
    if (selected) outColor.rgb = mix(outColor.rgb, SELECTION_TINT, .3);
    return;
  }

  // Along the face's long side first, so grain runs the length of a board.
  vec2 grainAt = faceSize.x > faceSize.y ? faceAt : faceAt.yx;
  if (surface > .5 && surface < 1.5) {
    color *= .82 + .3 * noise(vec2(grainAt.x * .06, grainAt.y * 2.4) + floor(vWorld.x * .02));
  } else if (surface > 1.5) {
    // Floorboards 5.5 in wide, each a slightly different shade, with dark joints.
    float board = floor(vWorld.x / 5.5);
    color *= .8 + .35 * hash(vec2(board, 3.)) + .18 * noise(vec2(vWorld.x * 1.3, vWorld.z * .05));
    float acrossBoard = abs(fract(vWorld.x / 5.5) - .5);
    color *= 1. - .5 * smoothstep(.47, .5, acrossBoard)
      * (1. - smoothstep(.1, .5, fwidth(vWorld.x / 5.5)));
    if (uGrid > .5 && facing.y > .5) {
      // Lines every foot, and stronger ones every 4 ft.
      vec2 feet = vWorld.xz / 12.;
      vec2 toFoot = abs(fract(feet - .5) - .5) / fwidth(feet);
      vec2 toFour = abs(fract(feet / 4. - .5) - .5) / fwidth(feet / 4.);
      color = mix(color, vec3(.55), .35 * (1. - min(min(toFoot.x, toFoot.y), 1.)));
      color = mix(color, vec3(.9), .6 * (1. - min(min(toFour.x, toFour.y), 1.)));
    }
  } else {
    color *= .96 + .08 * noise(faceAt * .35);
  }

  vec3 normal = normalize(vNormal);
  vec3 light = uAmbient * (.72 + .28 * normal.y + .1 * normal.z);
  for (int i = 0; i < uLightCount; i++) {
    vec3 toLight = normalize(uLightPosition[i] - vWorld);
    float facingLight = dot(normal, toLight);
    if (facingLight <= 0.) continue;
    float inBeam = smoothstep(
      uLightCone[i], mix(uLightCone[i], 1., .3), dot(-toLight, uLightDirection[i]));
    if (inBeam <= 0.) continue;
    // Shadow: nine samples around this point in the light's shadow map, softened.
    vec4 inLight = uLightMatrix[i] * vec4(vWorld + normal * .9, 1);
    vec3 mapAt = inLight.xyz / inLight.w * .5 + .5;
    float unshadowed = 0.;
    for (int x = -1; x <= 1; x++)
      for (int y = -1; y <= 1; y++)
        unshadowed += texture(
          uShadowMaps, vec4(mapAt.xy + vec2(x, y) / 1100., float(i), mapAt.z - .0004));
    light += uLightColor[i] * facingLight * inBeam * unshadowed / 9.;
  }
  color *= light;

  // How near this point is to the face's edge, in screen pixels: 1 at the edge, 0 inside.
  vec2 toEdge = (faceSize * .5 - abs(faceAt)) / max(fwidth(faceAt), vec2(1e-4));
  float edge = 1. - smoothstep(0., 1.4, min(toEdge.x, toEdge.y));
  if (surface < .2 || (surface > .5 && surface < 1.5)) color *= 1. - .28 * edge;

  vec3 shown = pow(min(color, vec3(1)), vec3(1. / 2.2));
  if (selected)
    shown = mix(shown, SELECTION_TINT, surface > .2 && surface < .5 ? .22 : max(.1, edge * .9));
  outColor = vec4(shown, 1);
}`;

// The shadow pass writes depth only, so its fragment program does nothing.
export const DEPTH_ONLY_SHADER = '#version 300 es\nprecision lowp float;void main(){}';
