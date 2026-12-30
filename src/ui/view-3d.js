// The 3D view: every part is a box, drawn in one instanced WebGL2 call with a shadow map per light.
// Also the camera, and picking which piece is under the pointer.

import { V } from '../engine/exchange.js';
import { parts } from '../engine/parts.js';
import { L } from '../engine/sample.js';
import { lin, D, ft } from '../engine/units.js';
import { byId } from './dom.js';
import { app, currentScene, selectedPiece, scriptLineOf } from './state.js';

// ---------- 3D: every part is a box, drawn in one instanced call, with a shadow map per light
// ----------
export const canvas = byId('cv'),
  gl = canvas.getContext('webgl2', { antialias: true });
let boxCount = 0,
  boxData = new Float32Array(0),
  boxes = [],
  frameRequest = 0,
  gpu = null;
const multiplyMatrices = (a, b) => {
  const o = [];
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      o.push(
        a[r] * b[c * 4] +
          a[4 + r] * b[c * 4 + 1] +
          a[8 + r] * b[c * 4 + 2] +
          a[12 + r] * b[c * 4 + 3],
      );
  return o;
};
const perspective = (f, a, n, r) => {
  const t = 1 / Math.tan(f / 2);
  return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, (2 * r * n) / (n - r), 0];
};
const cameraAxes = (e, t, up = [0, 1, 0]) => {
  const z = V.norm(V.sub(e, t)),
    x = V.norm(V.cross(up, z));
  return { x, y: V.cross(z, x), z };
};
const lookAt = (e, b) => [
  b.x[0],
  b.y[0],
  b.z[0],
  0,
  b.x[1],
  b.y[1],
  b.z[1],
  0,
  b.x[2],
  b.y[2],
  b.z[2],
  0,
  -V.dot(b.x, e),
  -V.dot(b.y, e),
  -V.dot(b.z, e),
  1,
];
const VERTEX_SHADER = `#version 300 es
layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec3 c;layout(location=3)in vec3 s;layout(location=4)in float r;layout(location=5)in vec4 k;
uniform mat4 M;out vec3 W,Nn,Q,Ln;flat out vec3 Sz;flat out vec4 K;
vec3 ro(vec3 v){float a=cos(r),b=sin(r);return vec3(a*v.x+b*v.z,v.y,-b*v.x+a*v.z);}
void main(){Q=p*s;W=ro(Q)+c;Nn=ro(n);Ln=n;Sz=s;K=k;gl_Position=M*vec4(W,1);}`;
const FRAGMENT_SHADER = `#version 300 es
precision highp float;precision highp sampler2DArrayShadow;
in vec3 W,Nn,Q,Ln;flat in vec3 Sz;flat in vec4 K;out vec4 o;
uniform vec3 lp[6],ld[6],lc[6];uniform float lb[6];uniform mat4 lm[6];uniform int ln;uniform vec3 amb;uniform float grid;uniform sampler2DArrayShadow sh;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}
float no(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float fl=mod(K.a,10.);bool on=K.a>9.5;vec3 a=K.rgb;vec3 an=abs(Ln);vec2 u,s;
 if(an.x>.5){u=Q.zy;s=Sz.zy;}else if(an.y>.5){u=Q.xz;s=Sz.xz;}else{u=Q.xy;s=Sz.xy;}
 if(fl>2.5){o=vec4(pow(a,vec3(1./2.2)),1);if(on)o.rgb=mix(o.rgb,vec3(1,.25,.35),.3);return;}
 vec2 g=s.x>s.y?u:u.yx;
 if(fl>.5&&fl<1.5)a*=.82+.3*no(vec2(g.x*.06,g.y*2.4)+floor(W.x*.02));
 else if(fl>1.5){float b=floor(W.x/5.5);a*=.8+.35*h(vec2(b,3.))+.18*no(vec2(W.x*1.3,W.z*.05));float e=abs(fract(W.x/5.5)-.5);a*=1.-.5*smoothstep(.47,.5,e)*(1.-smoothstep(.1,.5,fwidth(W.x/5.5)));
  if(grid>.5&&an.y>.5){vec2 q=W.xz/12.;vec2 d=abs(fract(q-.5)-.5)/fwidth(q),d4=abs(fract(q/4.-.5)-.5)/fwidth(q/4.);a=mix(a,vec3(.55),.35*(1.-min(min(d.x,d.y),1.)));a=mix(a,vec3(.9),.6*(1.-min(min(d4.x,d4.y),1.)));}}
 else a*=.96+.08*no(u*.35);
 vec3 N=normalize(Nn);vec3 L=amb*(.72+.28*N.y+.1*N.z);
 for(int i=0;i<ln;i++){vec3 d=lp[i]-W;vec3 l=normalize(d);float nl=dot(N,l);if(nl<=0.)continue;float ca=dot(-l,ld[i]);float co=smoothstep(lb[i],mix(lb[i],1.,.3),ca);if(co<=0.)continue;
  vec4 q=lm[i]*vec4(W+N*.9,1);vec3 c=q.xyz/q.w*.5+.5;float v=0.;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)v+=texture(sh,vec4(c.xy+vec2(x,y)/1100.,float(i),c.z-.0004));
  L+=lc[i]*nl*co*v/9.;}
 a*=L;vec2 e2=(s*.5-abs(u))/max(fwidth(u),vec2(1e-4));float e=1.-smoothstep(0.,1.4,min(e2.x,e2.y));if(fl<.2||(fl>.5&&fl<1.5))a*=1.-.28*e;
 vec3 r=pow(min(a,vec3(1)),vec3(1./2.2));if(on)r=mix(r,vec3(1,.25,.35),fl>.2&&fl<.5?.22:max(.1,e*.9));o=vec4(r,1);}`;
if (!gl) byId('nogl').style.display = 'grid';
else {
  const pr = f => {
    const p = gl.createProgram();
    for (const [t, s] of [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const h = gl.createShader(t);
      gl.shaderSource(h, s);
      gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    }
    gl.linkProgram(p);
    return p;
  };
  const main = pr(FRAGMENT_SHADER),
    dep = pr('#version 300 es\nprecision lowp float;void main(){}'),
    va = gl.createVertexArray(),
    cube = [];
  for (let a = 0; a < 3; a++)
    for (const s of [-1, 1]) {
      const u = (a + 1) % 3,
        v = (a + 2) % 3,
        q = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ];
      if (s < 0) q.reverse();
      for (const [x, y] of q) {
        const p = [0, 0, 0],
          n = [0, 0, 0];
        p[a] = s / 2;
        p[u] = x / 2;
        p[v] = y / 2;
        n[a] = s;
        cube.push(...p, ...n);
      }
    }
  gl.bindVertexArray(va);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(cube), gl.STATIC_DRAW);
  for (const i of [0, 1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
  }
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, ib);
  [
    [2, 3, 0],
    [3, 3, 12],
    [4, 1, 24],
    [5, 4, 28],
  ].forEach(([i, n, o]) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 44, o);
    gl.vertexAttribDivisor(i, 1);
  });
  const SZ = 1536,
    tx = gl.createTexture(),
    fb = gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tx);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, SZ, SZ, 6);
  for (const [k, v] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
    [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL],
  ])
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
  gpu = { main, dep, ib, tx, fb, SZ, u: (p, n) => gl.getUniformLocation(p, n) };
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
}
let sceneDirty = true;
export function scene3d() {
  // rebuild the boxes
  const o = [];
  boxes = [];
  const put = (x, y, z, a, b, c, r, col, fl, id) => {
    o.push(x, y, z, a, b, c, r, ...col, fl);
    if (id) boxes.push({ x, y, z, a, b, c, r, id });
  };
  const [W, Dp] = app.project.stage;
  put(0, -4, 0, W, 8, Dp, 0, lin('#5a4a3c'), 2);
  put(0, -14, 0, 2400, 8, 2400, 0, lin('#2b2a2a'), 0);
  for (const p of currentScene().pieces) {
    const r = p.rot * D,
      c = Math.cos(r),
      s = Math.sin(r),
      f = p.id === app.selectedPieceId ? 10 : 0;
    for (const q of parts(p)) {
      if (q.hide) continue;
      const raw = q.c === 0,
        col = raw ? '#cda878' : q.c === 1 ? p.c1 : q.c === 2 ? p.c2 : q.c;
      const at = (y, sy, cl) =>
        put(
          p.x + c * q.x + s * q.z,
          p.y + y,
          p.z - s * q.x + c * q.z,
          q.sx,
          sy,
          q.sz,
          r,
          lin(cl),
          (q.glow ? 3 : q.leaf ? 0.3 : raw ? 1 : 0) + f,
          p.id,
        );
      const lo = q.y - q.sy / 2;
      if (q.split && lo < q.split && lo + q.sy > q.split) {
        at((lo + q.split) / 2, q.split - lo, p.c2);
        at((q.split + lo + q.sy) / 2, lo + q.sy - q.split, col);
      } else at(q.y, q.sy, q.split && lo < q.split ? p.c2 : col);
    }
  }
  if (app.viewOptions.man) {
    const x = W / 2 - 34,
      z = Dp / 2 - 34,
      k = lin('#9a9a9a');
    for (const s of [-1, 1]) {
      put(x + s * 4, 16, z, 6, 32, 6, 0, k, 0);
      put(x + s * 10.5, 42, z, 3.5, 24, 4, 0, k, 0);
    }
    put(x, 44, z, 17, 24, 8, 0, k, 0);
    put(x, 58, z, 4, 4, 4, 0, k, 0);
    put(x, 64, z, 6.5, 8.5, 7, 0, k, 0);
  }
  if (app.tab === 'light')
    currentScene().l.forEach((l, i) =>
      put(
        l.x,
        l.y,
        l.z,
        9,
        9,
        9,
        0.6,
        l.on ? lin(l.c) : [0.1, 0.1, 0.1],
        i === app.lightIndex ? 13 : 3,
      ),
    );
  boxData = new Float32Array(o);
  boxCount = o.length / 11;
  sceneDirty = true;
  showPieceTag();
  requestRender();
}
export function showPieceTag() {
  const p = selectedPiece();
  byId('tag').textContent = p
    ? `${p.name}: ${ft(p.w)} wide, ${ft(p.h)} high${p.word && scriptLineOf(p) ? `. Script: “${scriptLineOf(p).t}”` : ''}`
    : 'Drag to orbit. Scroll or pinch to zoom. Shift-drag or two fingers to pan.';
}
const cameraEye = () => {
  const a = app.camera.az * D,
    e = app.camera.el * D,
    c = Math.cos(e);
  return [
    app.camera.t[0] + app.camera.dist * Math.sin(a) * c,
    app.camera.t[1] + app.camera.dist * Math.sin(e),
    app.camera.t[2] + app.camera.dist * Math.cos(a) * c,
  ];
};
export const cameraBasis = () => {
    const e = cameraEye(),
      a = app.camera.az * D;
    return {
      e,
      b: cameraAxes(
        e,
        app.camera.t,
        app.camera.el > 89 ? [-Math.sin(a), 0, -Math.cos(a)] : [0, 1, 0],
      ),
    };
  },
  FOV = 38 * D;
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
  const w = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2)),
    h = Math.round(canvas.clientHeight * Math.min(devicePixelRatio, 2));
  if (!w || !h) return;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const work = app.viewOptions.work,
    ls = work
      ? [L('w', '#ffffff', 0.5, 80, -120, 260, 260, 0, -30)]
      : currentScene().l.filter(l => l.on);
  const mats = ls.map(l => {
    const e = [l.x, l.y, l.z],
      b = cameraAxes(e, [l.tx, l.ty, l.tz + 0.01]);
    return {
      e,
      d: b.z.map(v => -v),
      m: multiplyMatrices(perspective(Math.min(l.b * 1.08 + 2, 120) * D, 1, 20, 900), lookAt(e, b)),
    };
  });
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.ib);
  if (sceneDirty) {
    gl.bufferData(gl.ARRAY_BUFFER, boxData, gl.DYNAMIC_DRAW);
    gl.useProgram(gpu.dep);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gpu.fb);
    gl.viewport(0, 0, gpu.SZ, gpu.SZ);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    mats.forEach((q, i) => {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gpu.tx, 0, i);
      gl.drawBuffers([gl.NONE]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(gpu.u(gpu.dep, 'M'), false, q.m);
      const n = boxCount - (app.tab === 'light' ? currentScene().l.length : 0);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, n);
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    sceneDirty = false;
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.1, 0.098, 0.098, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.useProgram(gpu.main);
  const { e, b } = cameraBasis(),
    u = n => gpu.u(gpu.main, n);
  gl.uniformMatrix4fv(
    u('M'),
    false,
    multiplyMatrices(perspective(fieldOfView(), w / h, 8, 4000), lookAt(e, b)),
  );
  gl.uniform1i(u('ln'), ls.length);
  gl.uniform1f(u('grid'), app.viewOptions.grid ? 1 : 0);
  const am = work ? 0.62 : currentScene().amb;
  gl.uniform3f(u('amb'), am, am, am);
  if (ls.length) {
    gl.uniform3fv(
      u('lp'),
      mats.flatMap(m => m.e),
    );
    gl.uniform3fv(
      u('ld'),
      mats.flatMap(m => m.d),
    );
    gl.uniform3fv(
      u('lc'),
      ls.flatMap(l => lin(l.c).map(v => v * l.i * 1.5)),
    );
    gl.uniform1fv(
      u('lb'),
      ls.map(l => Math.cos((l.b / 2) * D)),
    );
    gl.uniformMatrix4fv(
      u('lm'),
      false,
      mats.flatMap(m => m.m),
    );
  }
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, boxCount);
}
export const fieldOfView = () => {
  const a = canvas.clientWidth / canvas.clientHeight;
  return a > 1.15 ? FOV : 2 * Math.atan((Math.tan(FOV / 2) * 1.15) / a);
}; // keep the full width in view on narrow screens
new ResizeObserver(requestRender).observe(canvas);
canvas.addEventListener('webglcontextlost', () => {
  byId('nogl').style.display = 'grid';
});
// ---------- 3D controls ----------
export function pointerRay(ev) {
  const r = canvas.getBoundingClientRect(),
    { e, b } = cameraBasis(),
    t = Math.tan(fieldOfView() / 2),
    x = ((((ev.clientX - r.left) / r.width) * 2 - 1) * t * r.width) / r.height,
    y = (1 - ((ev.clientY - r.top) / r.height) * 2) * t;
  return { e, d: V.norm([0, 1, 2].map(i => b.x[i] * x + b.y[i] * y - b.z[i])) };
}
export function pick(ev) {
  const { e, d } = pointerRay(ev);
  let best = null;
  for (const q of boxes) {
    const c = Math.cos(q.r),
      s = Math.sin(q.r),
      X = e[0] - q.x,
      Z = e[2] - q.z,
      o = [c * X - s * Z, e[1] - q.y, s * X + c * Z],
      v = [c * d[0] - s * d[2], d[1], s * d[0] + c * d[2]],
      k = [q.a / 2, q.b / 2, q.c / 2];
    let a = 0,
      b = 1e9;
    for (let i = 0; i < 3; i++) {
      const p = (-k[i] - o[i]) / (v[i] || 1e-9),
        r = (k[i] - o[i]) / (v[i] || 1e-9);
      a = Math.max(a, Math.min(p, r));
      b = Math.min(b, Math.max(p, r));
    }
    if (a <= b && (!best || a < best.t)) best = { t: a, id: q.id, y: e[1] + d[1] * a };
  }
  return best;
}
export const pointerOnPlane = (ev, y) => {
  const { e, d } = pointerRay(ev),
    t = (y - e[1]) / d[1];
  return t > 0 && t < 3000 ? [e[0] + d[0] * t, e[2] + d[2] * t] : null;
};
