// A treemap in three dimensions. Each finished cuboid has one volume unit per 50 kB.
// The top five bisections separate outcrops so that the camera can stand between them.
function layout(bank) {
  const parts = new Map(
    bank.groups.flatMap((g, bundle) => g.members.map(([id, size]) => [id, { id, size, bundle }])),
  );
  const packs = bank.order.map((id) => parts.get(id)),
    prefix = [0];
  for (const p of packs) prefix.push(prefix.at(-1) + p.size);
  function half(l, r) {
    const target = (prefix[r] + prefix[l]) / 2;
    let i = l + 1;
    while (i < r - 1 && Math.abs(prefix[i + 1] - target) < Math.abs(prefix[i] - target)) i++;
    return i;
  }
  function cut(l, r, a, b, offset) {
    const d = b.map((v, k) => v - a[k]);
    if (r - l === 1) {
      Object.assign(packs[l], { pos: a.map((v, k) => v + offset[k]), dim: d });
      return;
    }
    const m = half(l, r),
      k = d.indexOf(Math.max(...d)),
      hi = b.slice(),
      lo = a.slice();
    hi[k] = lo[k] = a[k] + (d[k] * (prefix[m] - prefix[l])) / (prefix[r] - prefix[l]);
    const step = offset.slice();
    step[k] += Math.min(0.15, d[k] * 0.016); // separate, don't shrink, the stone on the far side
    if (k === 1 && d[k] > 4) {
      step[0] += (noise(l + r) - 0.46) * 1.8;
      step[2] += noise(m) * 0.95;
    }
    cut(l, m, a, hi, offset);
    cut(m, r, lo, b, step);
  }
  const clusters = [];
  function divide(l, r, depth) {
    if (r - l === 1 || depth === 5) {
      clusters.push([l, r]);
      return;
    }
    const m = half(l, r);
    divide(l, m, depth + 1);
    divide(m, r, depth + 1);
  }
  divide(0, packs.length, 0);
  // Interleave the source-ordered outcrops on the two sides of the aisle. Never relayout on arrival.
  const slots = clusters.map((_, i) => i).sort((a, b) => noise(a + 34) - noise(b + 34));
  clusters.forEach(([l, r], i) => {
    const slot = slots[i],
      side = slot % 2 ? 1 : -1,
      row = Math.floor(slot / 2);
    const width = 3.5 + noise(slot + 81) * 3.3,
      depth = 4.3 + noise(slot + 21) * 2.2;
    const height = (prefix[r] - prefix[l]) / (50000 * width * depth);
    const aisle = 2.5 + noise(slot + 52) * 4.3;
    const x = side < 0 ? -aisle - width : aisle,
      z = row * 7.6 + (side > 0 ? 1.8 : 0);
    const lift = [4, 11, 17, 26].includes(slot) ? 2.8 : 0;
    cut(l, r, [0, 0, 0], [width, height, depth], [x, lift, z]);
  });
  return packs;
}

function noise(i) {
  const n = Math.sin(i * 78.233 + 12.9898) * 43758.5453;
  return n - Math.floor(n);
}

// A plate made once, not screen-space noise every frame. Short, interrupted parallel
// strokes, double-cut margins and contour islands stay attached to each stone face.
function pencilPlate() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 512;
  const c = tile.getContext('2d');
  let seed = 48512;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const line = (x, y, X, Y, ink, width) => {
    c.strokeStyle = `rgb(${ink} ${ink} ${ink})`;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo((x + X) / 2 + rand() - 0.5, (y + Y) / 2 + rand() - 0.5);
    c.lineTo(X, Y);
    c.stroke();
  };
  const paper = c.createImageData(512, 512);
  for (let i = 0; i < paper.data.length; i += 4) {
    const ink = 72 + rand() * 44;
    paper.data[i] = paper.data[i + 1] = paper.data[i + 2] = ink;
    paper.data[i + 3] = 255;
  }
  c.putImageData(paper, 0, 0);
  for (let j = 0; j < 170; j++) {
    const x = rand() * 512,
      y = rand() * 512,
      length = 5 + rand() ** 2 * 105,
      n = 3 + rand() * 12;
    const dx = rand() < 0.55 ? 1 : 0.12 + rand() * 0.42,
      dy = dx === 1 ? -0.015 : -1;
    for (let t = 0; t < n; t++) {
      const a = rand() * length * 0.4,
        b = length * (0.55 + rand() * 0.45),
        g = t * 1.6;
      line(
        x + a * dx - g * dy,
        y + a * dy + g * dx,
        x + b * dx - g * dy,
        y + b * dy + g * dx,
        rand() < 0.7 ? 125 + rand() * 65 : 36,
        0.45 + rand() * 0.6,
      );
    }
  }
  for (let j = 0; j < 12; j++) {
    const x = rand() * 520,
      y = rand() * 512,
      rad = 12 + rand() * 56,
      phase = rand() * 6,
      tilt = rand() * 2;
    for (let r = rad * 0.34; r < rad; r += 3 + rand() * 1.5) {
      c.strokeStyle = `rgba(217,218,211,${0.26 + rand() * 0.25})`;
      c.lineWidth = 0.8;
      c.beginPath();
      for (let a = 0.3; a < 5.9; a += 0.14) {
        const h = r * (1 + 0.14 * Math.sin(3 * a + phase) + 0.09 * Math.sin(5 * a + tilt));
        c.lineTo(x + h * Math.cos(a) + 0.35 * h * Math.sin(a), y + 0.48 * h * Math.sin(a));
      }
      c.stroke();
    }
  }
  return tile;
}

// A trace byte is sqrt(group energy / layer energy), encoded on 0–255. Interpolate
// sampled quantiles of the contour field so increasing energy widens the bands.
// A little square-root shading keeps small shares visible; width is not a percentage.
const quantiles = [
  0.0137, 0.1229, 0.1575, 0.1874, 0.2167, 0.2462, 0.2756, 0.304, 0.3333, 0.3634, 0.3929, 0.4228,
  0.4524, 0.4824, 0.5122, 0.5414, 0.5701,
];
const levels = Float32Array.from({ length: 256 }, (_, byte) => {
  if (!byte) return -0.12; // Below the field's minimum, including its antialiased edge.
  const shade = byte / 255,
    x = (0.25 * shade + 0.75 * shade * shade) * 16;
  const k = Math.min(15, Math.floor(x));
  return quantiles[k] + (quantiles[k + 1] - quantiles[k]) * (x - k);
});

const vertex = `#version 300 es
precision highp float;
in vec2 patchUV; in vec3 origin, extent, survey; in float birth, tint;
uniform mat3 projection; uniform vec3 eye; uniform float now;
out vec2 local, uv; out float pigment, tone, distanceInk;
flat out vec3 marks;
void main(){
  marks=survey;
  float t=smoothstep(0.,1.,now-birth);
  vec3 base=origin; base.y-=(1.-t)*(origin.y+extent.y+.12);
  // At most one face per axis is visible from the fixed eye, even while a stone rises past it.
  int axis=gl_VertexID/6; local=patchUV;
  float side=step(base[axis]+extent[axis]*.5,eye[axis]);
  vec3 corner=axis==0?vec3(side,local.y,local.x):axis==1?vec3(local.x,side,local.y):vec3(local,side);
  vec3 p=base+extent*corner;
  p.y=max(0.,p.y); vec3 material=vec3(p.x,origin.y+p.y-base.y,p.z);
  if(axis!=1)local.y=(p.y-base.y)/extent.y;
  uv=axis==0?material.zy:axis==1?material.xz:material.xy;
  tone=axis==1?mix(.014,.105,side):axis==0?mix(.047,.067,side):.027;
  distanceInk=1./(1.+.017*max(0.,p.z)); pigment=tint;
  vec3 clip=projection*(p-eye);
  gl_Position=vec4(clip.xy,clip.z*1.0008-.12,clip.z);
  if(base.y+extent.y<=0. || (eye[axis]>=base[axis] && eye[axis]<=base[axis]+extent[axis]))
    gl_Position=vec4(2.,2.,2.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 local,uv; in float pigment,tone,distanceInk;
flat in vec3 marks;
uniform bool cutaway;
uniform sampler2D plate; uniform float nib,pass; uniform vec4 calm[2],stroke; out vec4 color;
float hash(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);return fract((v.x+v.y)*v.z);
}
float tooth(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float away(vec4 box){
  return length(max(max(box.xy-gl_FragCoord.xy,gl_FragCoord.xy-box.zw),0.));
}
void main(){
  float grain=texture(plate,uv*.139+pigment).r;
  vec2 edge=min(local,1.-local)/max(fwidth(local),vec2(.00001));
  float lip=1.-smoothstep(.08*nib,nib,min(edge.x,edge.y));
  if(cutaway){
    float ink=.19+tone+.26*grain+.44*lip;
    color=vec4(ink,ink*.996,ink*.965,.76);return;
  }
  float cut=max(0.,grain-.41);
  float s=tone*(.50+1.22*grain)*(.76+.38*pigment)+cut*.70;
  // Up to six gray levels of reflected light on the near faces, beneath the survey ink.
  s+=(6./255.)*smoothstep(.42,1.,distanceInk)*(1.-lip);
  float rim=mix(.65,1.,smoothstep(.12,.84,max(local.y,1.-local.x)));
  if(max(marks.x,marks.y)>0.){
    vec2 p=uv*.78+vec2(pigment*19.7,pigment*31.3);
    float h=.70*tooth(p*.83)+.24*tooth(p*1.72+.67)+.06*tooth(p*4.1+2.9);
    // One whole contour interval travels uphill on a gain, downhill on a loss.
    // Settled bands always register to the same surface, including on replay.
    float wave=pass*sign(marks.y-marks.x);
    float f=.80*abs(fract(h*14.+.23+wave)-.5)*2.+.16*tooth(p*3.4)+.035*tooth(p*18.);
    float spread=clamp(fwidth(f)*.48,.012,.09), level=mix(marks.x,marks.y,pass);
    float silver=1.-smoothstep(level-spread,level+spread,f);
    // Bands give way to the page's text; the stone and its edges stay.
    silver*=smoothstep(4.*nib,72.*nib,min(away(calm[0]),away(calm[1])));
    s=mix(s,.59+.24*grain+tone,silver*smoothstep(.8,2.,min(edge.x,edge.y)));
  }
  s+=lip*rim*(.30+.78*grain+.27*pigment);
  s*=distanceInk;
  if(marks.z==stroke.w)s=max(s,lip*rim*(.58+.27*distanceInk));
  // A fresh piece of writing crosses this question's mask, never a later cached degree.
  // During a recording, register only stones with energy in the incoming frame.
  if(marks.z<=stroke.z && (stroke.w<0. || marks.y>0.)){
    float dy=abs((gl_FragCoord.y-stroke.x)/nib+(grain-.45)*1.6);
    float line=1.-smoothstep(.32,1.55,dy);
    s=max(s,(.32+.48*smoothstep(.32,.54,grain))*stroke.y*line);
  }
  color=vec4(s,s*.996,s*.965,1.);
}`;

function renderer(canvas, packs, touch, bank) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: !touch,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  function program(v, f) {
    const p = gl.createProgram();
    for (const [type, src] of [
      [gl.VERTEX_SHADER, v],
      [gl.FRAGMENT_SHADER, f],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    return p;
  }
  const stone = program(vertex, fragment);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pencilPlate());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const quad = [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0];
  const uv = gl.getAttribLocation(stone, 'patchUV');
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...quad, ...quad, ...quad]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
  const stride = 11,
    instances = new Float32Array(stride * packs.length),
    frontToBack = packs
      .map((p, i) => {
        const group = /^f(\d+)-(\d+)$/.exec(p.id);
        return {
          ...p,
          i,
          tint: noise(i),
          stage: bank.groups[p.bundle].stage,
          cell: group ? Number(group[1]) * 26 + Number(group[2]) : -1,
        };
      })
      .sort((a, b) => a.pos[2] - b.pos[2]);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, instances.byteLength, gl.DYNAMIC_DRAW);
  for (const [name, n, offset] of [
    ['origin', 3, 0],
    ['extent', 3, 3],
    ['tint', 1, 6],
    ['birth', 1, 7],
    ['survey', 3, 8],
  ]) {
    const a = gl.getAttribLocation(stone, name);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, n, gl.FLOAT, false, stride * 4, offset * 4);
    gl.vertexAttribDivisor(a, 1);
  }
  const projection = gl.getUniformLocation(stone, 'projection'),
    eye = gl.getUniformLocation(stone, 'eye'),
    stroke = gl.getUniformLocation(stone, 'stroke'),
    cutaway = gl.getUniformLocation(stone, 'cutaway'),
    nib = gl.getUniformLocation(stone, 'nib'),
    pass = gl.getUniformLocation(stone, 'pass'),
    quiet = gl.getUniformLocation(stone, 'calm'),
    time = gl.getUniformLocation(stone, 'now');
  gl.useProgram(stone);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
  const layers = []; // Matching formats let WebGL copy depth as well as ink, even on tiled GPUs.
  let count = 0,
    reuse = false;
  function prepareLayer(index, w, h) {
    const layer = (layers[index] ??= {
      fb: gl.createFramebuffer(),
      color: gl.createRenderbuffer(),
      depth: gl.createRenderbuffer(),
    });
    if (layer.w === w && layer.h === h) return layer.ready;
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.fb);
    for (const [buffer, format, attachment] of [
      [layer.color, gl.RGBA8, gl.COLOR_ATTACHMENT0],
      [layer.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT],
    ]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
    }
    layer.w = w;
    layer.h = h;
    layer.ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    return layer.ready;
  }
  function upload(list, births, ink) {
    for (let j = 0; j < list.length; j++) {
      const p = list[j],
        offset = j * stride;
      instances.set(p.pos, offset);
      instances.set(p.dim, offset + 3);
      instances[offset + 6] = p.tint;
      instances[offset + 7] = births[p.i];
      const measured = ink && p.cell >= 0 && p.stage <= ink.stage;
      instances[offset + 8] = levels[measured ? (ink.before?.[p.cell] ?? 0) : 0];
      instances[offset + 9] = levels[measured ? ink.after[p.cell] : 0];
      instances[offset + 10] = p.stage;
    }
    if (list.length) gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, list.length * stride);
    return list.length;
  }
  function copy(from, to, mask, w, h) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, mask, gl.NEAREST);
  }
  return (births, dirty, now, dpr, ink, calm, mark) => {
    const { width: w, height: h } = canvas;
    const inkAndDepth = gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT;
    gl.viewport(0, 0, w, h);
    // Widen the field instead of bending the faces: a pack still looks like a cuboid.
    const aspect = w / h, narrow = Math.max(0, Math.min(1, (1 - aspect) / .5));
    const focal = Math.min(1.55, 1.72 * aspect);
    const X = focal / aspect, Y = focal + .12 * .032, skew = -.023 * X, tilt = .12 - .032 * focal;
    const eyeY = 3.35 + 5.2 * narrow, eyeZ = -8.4 - 7.6 * narrow;
    gl.uniformMatrix3fv(projection, false, [X, 0, 0, 0, Y, .032, skew, tilt, 1]);
    gl.uniform3f(eye, -.45, eyeY, eyeZ);
    const age = mark ? Math.min(1, Math.max(0, (now - mark.start) / .64)) : 1;
    let baseline = 0;
    if (mark && !mark.line.hidden) {
      const field = canvas.getBoundingClientRect(), box = mark.line.getBoundingClientRect();
      baseline = (field.bottom - box.bottom) * h / field.height;
      if (mark.target) {
        // Project the real pack center with exactly the same eye and matrix as its faces.
        const [x, y, z] = mark.target, dy = y - eyeY, dz = z - eyeZ, depth = .032 * dy + dz;
        const dx = field.left + (1 + (X * (x + .45) + skew * dz) / depth) * field.width / 2 - (box.left + box.right) / 2;
        const down = field.top + (1 - (Y * dy + tilt * dz) / depth) * field.height / 2 - box.bottom;
        mark.leader.style.width = `${Math.hypot(dx, down)}px`;
        mark.leader.style.transform = `rotate(${Math.atan2(down, dx)}rad)`;
      }
    }
    gl.uniform4f(stroke, baseline, 1 - age * age, age < 1 ? mark.stage : -1, ink?.stage ?? -1);
    gl.uniform1f(nib, 1.24 * dpr);
    gl.uniform1f(time, now);
    gl.uniform4fv(quiet, calm);
    const t = ink ? Math.max(0, Math.min(1, (now - ink.start) / ink.duration)) : 1;
    gl.uniform1f(pass, t * t * (3 - 2 * t));
    const lookup = mark && Number.isFinite(births[mark.index]);
    if (dirty || (reuse && mark)) {
      const present = frontToBack.filter((p) => Number.isFinite(births[p.i]));
      if (lookup) {
        const i = present.findIndex((p) => p.i === mark.index);
        [present[0], present[i]] = [present[i], present[0]];
      }
      const settled = touch && !ink && !mark ? present.filter((p) => now >= births[p.i] + 1) : [];
      // A single small burst is cheaper to draw directly. Beyond it the same hundreds of
      // stones would be redrawn every frame until the last new stone clears the ground.
      reuse =
        settled.length >= 300 &&
        settled.length < present.length &&
        prepareLayer(0, w, h) &&
        prepareLayer(1, w, h);
      if (reuse) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, layers[0].fb);
        gl.clear(inkAndDepth);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, upload(settled, births));
      }
      count = upload(reuse ? present.filter((p) => now < births[p.i] + 1) : present, births, ink);
    }
    if (reuse) copy(layers[0].fb, layers[1].fb, inkAndDepth, w, h);
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(inkAndDepth);
    }
    if (count) gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, count);
    if (lookup && !mark.line.hidden) {
      // Only the hidden part of the lookup (instance zero).
      gl.depthFunc(gl.GREATER);
      gl.enable(gl.BLEND);
      gl.uniform1i(cutaway, 1);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, 1);
      gl.uniform1i(cutaway, 0);
      gl.disable(gl.BLEND);
      gl.depthFunc(gl.LESS);
    }
    if (reuse) copy(layers[1].fb, null, gl.COLOR_BUFFER_BIT, w, h);
  };
}

// Survey contours fade out behind the first two `text` blocks, wherever the page puts them.
export function quarry(canvas, bank, text = []) {
  const packs = layout(bank),
    births = new Float32Array(packs.length).fill(Infinity),
    calm = new Float32Array(8),
    touch = matchMedia('(pointer: coarse)').matches;
  let gpu,
    ink,
    mark,
    frame = 0,
    until = 0,
    dirty = true;
  try {
    gpu = renderer(canvas, packs, touch, bank);
  } catch (e) {
    console.warn('Using the quarry ledger:', e);
  }
  function fallback() {
    gpu = null;
    canvas.hidden = true;
    document.querySelector('#render-note').hidden = false;
  }
  if (!gpu) fallback();
  canvas.addEventListener('webglcontextlost', fallback);
  function request() {
    if (!frame && gpu && !document.hidden) frame = requestAnimationFrame(draw);
  }
  // Text boxes in canvas pixels, y up. A block that is not laid out calms nothing.
  function measure() {
    const field = canvas.getBoundingClientRect(),
      x = canvas.width / field.width,
      y = canvas.height / field.height;
    calm.fill(-1e6);
    [...text].slice(0, 2).forEach((block, i) => {
      const box = block.getBoundingClientRect();
      if (box.width)
        calm.set(
          [
            (box.left - field.left) * x,
            (field.bottom - box.bottom) * y,
            (box.right - field.left) * x,
            (field.bottom - box.top) * y,
          ],
          i * 4,
        );
    });
  }
  function draw(ms) {
    frame = 0;
    if (!gpu) return;
    const dpr = Math.min(
      devicePixelRatio,
      touch ? 1 : 1.65,
      1600 / Math.max(1, canvas.clientWidth),
    );
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)),
      h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      dirty = true;
    }
    if (ink) measure();
    gpu(births, dirty, ms / 1000, dpr, ink, calm, mark);
    dirty = false;
    if (ms / 1000 < until || (ink && ms / 1000 < ink.start + ink.duration)) request();
  }
  new ResizeObserver(request).observe(canvas);
  document.addEventListener('visibilitychange', request);
  // The contours follow the text when it grows, moves or scrolls over them.
  const follow = () => (ink || mark) && request();
  const moved = new ResizeObserver(follow);
  for (const block of text) moved.observe(block);
  addEventListener('scroll', follow, { passive: true });
  function reveal(saved, instant = false) {
    const now = performance.now() / 1000;
    packs.forEach((p, i) => {
      if (saved.has(bank.groups[p.bundle].hash)) {
        if (births[i] === Infinity) {
          births[i] = instant ? -2 : now + noise(i) * 0.32;
          until = Math.max(until, births[i] + 1.02);
          dirty = true;
        }
      } else if (births[i] !== Infinity) {
        births[i] = Infinity;
        dirty = true;
      }
    });
    request();
  }
  function contour(before, after, stage, duration) {
    if (!ink && !after) return;
    const start = performance.now() / 1000;
    ink = after ? { before, after, stage, start, duration } : null;
    dirty = true;
    request();
  }
  function strike(stage, line, input) {
    const id = Number.isInteger(input) ? `v${Math.floor(input / 256)}` : null;
    const index = id && gpu ? packs.findIndex((p, i) => p.id === id && Number.isFinite(births[i]) && bank.groups[p.bundle].stage <= stage) : -1;
    const pack = packs[index], target = pack?.pos.map((v, i) => v + pack.dim[i] / 2);
    const leader = line?.querySelector('.leader');
    if (leader) leader.hidden = !target;
    if (pack && mark?.index !== index) dirty = true;
    mark = line ? { stage, line, leader, target, index, start: performance.now() / 1000 } : null;
    if (mark) until = Math.max(until, mark.start + .64);
    request();
    return pack?.id;
  }
  return { reveal, contour, strike };
}
