// A treemap in three dimensions. Each finished cuboid has one volume unit per 50 kB.
// The top five bisections separate outcrops so that the camera can stand between them.
function layout(bank) {
  const parts = new Map(
    bank.groups.flatMap((g, bundle) => g.members.map(([id, size]) => [id, { id, size, bundle }])),
  );
  // A vocabulary slab arrives a page of rows at a time, so no bundle holds one whole. The five
  // slabs share the pages' bytes.
  const paged = [...parts.values()].reduce((n, p) => n + (/^t\d+$/.test(p.id) ? p.size : 0), 0);
  const packs = bank.order.map((id) => parts.get(id) ?? { id, size: paged / 5, bundle: -1 }),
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
      c.strokeStyle = `rgba(217,217,217,${0.26 + rand() * 0.25})`;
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
in vec2 patchUV; in vec3 origin, extent, survey; in float birth, tint, kind, lit, way;
uniform mat3 projection; uniform vec3 eye; uniform float now, shift, lap, tile, veil;
out vec2 local, uv; out float pigment, tone, distanceInk, haze;
flat out vec3 marks, role; flat out float routed;
void main(){
  marks=survey;
  // The quarry again, shift further down the aisle: the same stones seen by an eye that far back.
  // Each copy carries one bit of way: whether the stone is on the route that copy shows.
  // The vocabulary, the value pages and the core are read on every route: they carry 32, and keep their ink.
  vec3 e=eye; e.z-=shift; routed=way>=32.?-1.:mod(floor(way/exp2(tile)),2.);
  // A pack that is not on this device was never born: it stands at full size, in outline.
  bool absent=birth>1e8;
  float t=absent?1.:smoothstep(0.,1.,now-birth);
  vec3 base=origin; base.y-=(1.-t)*(origin.y+extent.y+.12);
  // At most one face per axis is visible from the fixed eye, even while a stone rises past it.
  int axis=gl_VertexID/6; local=patchUV;
  role=vec3(absent?9.:kind,axis==1?0.:1.,lit);
  float side=step(base[axis]+extent[axis]*.5,e[axis]);
  vec3 corner=axis==0?vec3(side,local.y,local.x):axis==1?vec3(local.x,side,local.y):vec3(local,side);
  vec3 p=base+extent*corner;
  p.y=max(0.,p.y); vec3 material=vec3(p.x,origin.y+p.y-base.y,p.z);
  if(axis!=1)local.y=(p.y-base.y)/extent.y;
  uv=axis==0?material.zy:axis==1?material.xz:material.xy;
  tone=axis==1?mix(.014,.105,side):axis==0?mix(.047,.067,side):.027;
  float z=p.z+shift;
  distanceInk=1./(1.+.017*max(0.,z)); pigment=tint;
  // Past the second copy the stone leaves the page. A copy that is not the near one arrives through veil.
  haze=(1.-smoothstep(1.2*lap,2.*lap,z))*(shift>0.?veil:1.);
  vec3 clip=projection*(p-e);
  // Copies never share a depth of ground, so each keeps the depth it has at home: far ones stay inside the range.
  gl_Position=vec4(clip.xy,clip.z*1.0008-.12*(shift>0.?clip.z/(clip.z-shift):1.),clip.z);
  if(base.y+extent.y<=0. || (e[axis]>=base[axis] && e[axis]<=base[axis]+extent[axis]))
    gl_Position=vec4(2.,2.,2.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 local,uv; in float pigment,tone,distanceInk,haze;
flat in vec3 marks,role; flat in float routed;
uniform sampler2D plate,strata; uniform float nib,pass,degree,hush,picking,routing; uniform vec2 rows[72]; uniform int rowCount;
uniform vec2 ground;
uniform vec4 calm; out vec4 color;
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
  if(role.x>8.){
    // Not on this device yet: construction lines, and a little dark over what stands behind.
    float e=.73*lip*(.36+.82*grain)*distanceInk*distanceInk;
    e=role.z>1.?1.6-1.6*smoothstep(.3*nib,2.4*nib,min(edge.x,edge.y)):role.z>0.?lip*.7:e*(1.-.6*picking);
    // A route is shown: its stones that are not here keep a firmer line, the rest a fainter one.
    bool on=routing>0.&&picking==0.&&routed>0.;
    if(routing>0.&&picking==0.&&routed>=0.)e=mix(e,on?max(e,(1.-smoothstep(.3*nib,1.9*nib,min(edge.x,edge.y)))*.95*distanceInk):e*.3,routing);
    e*=haze*mix(1.,smoothstep(ground.x-6.*nib,ground.x+40.*nib,gl_FragCoord.y),ground.y);
    float a=clamp(e,.2,1.);
    vec3 chalk=vec3(on?1.:.71);
    color=vec4(chalk*e/a,a*smoothstep(0.,.3,haze));return;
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
    silver*=smoothstep(4.*nib,72.*nib,away(calm));
    s=mix(s,.59+.24*grain+tone,silver*smoothstep(.8,2.,min(edge.x,edge.y)));
  }
  s+=lip*rim*(.30+.78*grain+.27*pigment);
  s*=distanceInk;
  // A value_embd page read in this answer: up to 1 as it is taken up, on to 2 while it is the newest.
  float page=max(0.,role.x-2.);
  // While an answer's marks show, the stones that carry none stand back.
  if(picking==0.&&role.x!=1.&&max(marks.x,marks.y)<=0.&&marks.z!=degree)s*=1.-.5*hush*(1.-min(page,1.));
  if(marks.z==degree)s=max(s,lip*rim*(.58+.27*distanceInk));
  if(role.xy==vec2(1.)){
    // A slab is solid only at the heights of the pages of rows that are here.
    if(texture(strata,vec2(local.y*592.5/593.,.5)).r<.5)s=s*.2+lip*.05*distanceInk;
    // A token's row lies at one height in each vocabulary slab and shows as hair fissures in the
    // stone, dead level and unbroken from one end of a face to the other: a faint one for a row
    // this answer has used, now and then with a second beside it; a bright one with one above and
    // one below for the token just written. A fissure takes its ink gradually: up to 1 the faint
    // one comes, from there to 2 it brightens and gains its company.
    float w=max(fwidth(local.y),.000001);
    for(int i=0;i<rowCount;i++){
      float dy=(local.y-rows[i].x)/w, ink=min(rows[i].y,1.), heavy=max(0.,rows[i].y-1.);
      if(abs(dy)>6.*nib)continue;
      for(float k=0.;k<3.;k++){
        float h=hash(vec2(rows[i].x*4096.,k)), off=k>0.?(k*2.-3.)*(1.5+2.5*h)*nib:0.;
        s=max(s,(1.-smoothstep(.2*nib,.7*nib,abs(dy-off)))*ink
          *(k>0.?mix(.3*step(.6,h),.6,heavy):.5+.46*heavy)*(.62+.38*grain));
      }
    }
  }
  // The value_embd page read for the newest input, and those read earlier in this answer.
  s=max(s,min(page,1.)*mix(lip*rim*.66,.16+.2*grain+lip*rim*.9,max(0.,page-1.)));
  // One stone is chosen: it and its family keep their tone and gain an edge, the rest stand back.
  if(picking>0.)s=role.z>1.?max(s,.1+.18*grain+1.-smoothstep(.3*nib,2.4*nib,min(edge.x,edge.y)))
    :role.z>0.?max(s,lip*.42):s*.38;
  // A route is shown: its stones keep their tone and gain a heavier edge, the rest stand back.
  bool on=routing>0.&&picking==0.&&routed>0.;
  if(routing>0.&&picking==0.&&routed>=0.)
    s=mix(s,on?max(s*1.25+.035*distanceInk,(1.-smoothstep(.3*nib,2.2*nib,min(edge.x,edge.y)))*(.62+.33*distanceInk)):s*.2,routing);
  // On a walk the stones pass closer than they ever stand: they give way where the writing begins.
  s*=haze*mix(1.,smoothstep(ground.x-6.*nib,ground.x+40.*nib,gl_FragCoord.y),ground.y);
  color=vec4(vec3(role.z==3.?max(.25,s+lip):s),1.);
}`;

// Rows in token_embd and in value_embd. tools/data-check.py holds the published ranges to it.
const vocabulary = 151680;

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
  const stride = 14,
    instances = new Float32Array(stride * packs.length),
    frontToBack = packs
      .map((p, i) => {
        const group = /^f(\d+)-(\d+)$/.exec(p.id);
        return {
          ...p,
          i,
          tint: noise(i),
          slab: /^e\d+$/.test(p.id),
          stage: bank.groups[p.bundle]?.stage ?? 0,
          cell: group ? Number(group[1]) * 26 + Number(group[2]) : -1,
        };
      })
      .sort((a, b) => a.pos[2] - b.pos[2]);
  const quad = [0, 0, 0, 1, 1, 1, 1, 1, 1, 0, 0, 0],
    corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...quad, ...quad, ...quad]), gl.STATIC_DRAW);
  // Two sets of instances: the stones on this device, then the outlines of the rest.
  function batch() {
    const vao = gl.createVertexArray(),
      buffer = gl.createBuffer(),
      uv = gl.getAttribLocation(stone, 'patchUV');
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.enableVertexAttribArray(uv);
    gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, instances.byteLength, gl.DYNAMIC_DRAW);
    for (const [name, n, offset] of [
      ['origin', 3, 0],
      ['extent', 3, 3],
      ['tint', 1, 6],
      ['birth', 1, 7],
      ['survey', 3, 8],
      ['kind', 1, 11],
      ['lit', 1, 12],
      ['way', 1, 13],
    ]) {
      const a = gl.getAttribLocation(stone, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, n, gl.FLOAT, false, stride * 4, offset * 4);
      gl.vertexAttribDivisor(a, 1);
    }
    return { vao, buffer, count: 0 };
  }
  const solid = batch(),
    outline = batch();
  const projection = gl.getUniformLocation(stone, 'projection'),
    eye = gl.getUniformLocation(stone, 'eye'),
    degree = gl.getUniformLocation(stone, 'degree'),
    rowsAt = gl.getUniformLocation(stone, 'rows'),
    rowCount = gl.getUniformLocation(stone, 'rowCount'),
    hush = gl.getUniformLocation(stone, 'hush'),
    picking = gl.getUniformLocation(stone, 'picking'),
    routing = gl.getUniformLocation(stone, 'routing'),
    shift = gl.getUniformLocation(stone, 'shift'),
    lap = gl.getUniformLocation(stone, 'lap'),
    tile = gl.getUniformLocation(stone, 'tile'),
    veil = gl.getUniformLocation(stone, 'veil'),
    ground = gl.getUniformLocation(stone, 'ground'),
    nib = gl.getUniformLocation(stone, 'nib'),
    pass = gl.getUniformLocation(stone, 'pass'),
    quiet = gl.getUniformLocation(stone, 'calm'),
    time = gl.getUniformLocation(stone, 'now');
  gl.useProgram(stone);
  // Which of the 593 pages of vocabulary rows are here, one texel each. All of them until told.
  const strata = gl.createTexture();
  function shelve(pages) {
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, strata);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, pages.length, 1, 0, gl.RED, gl.UNSIGNED_BYTE, pages);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.activeTexture(gl.TEXTURE0);
  }
  shelve(new Uint8Array(593).fill(255));
  gl.uniform1i(gl.getUniformLocation(stone, 'strata'), 1);
  gl.enable(gl.DEPTH_TEST);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const layers = []; // Matching formats let WebGL copy depth as well as ink, even on tiled GPUs.
  let reuse = false;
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
  function upload(to, list, births, ink, pages, kin, ways) {
    for (let j = 0; j < list.length; j++) {
      const p = list[j],
        offset = j * stride;
      instances.set(p.pos, offset);
      instances.set(p.dim, offset + 3);
      instances[offset + 6] = p.tint;
      instances[offset + 7] = to === outline ? 1e9 : births[p.i]; // An outline is never born.
      const measured = ink && p.cell >= 0 && p.stage <= ink.stage;
      instances[offset + 8] = levels[measured ? (ink.before?.[p.cell] ?? 0) : 0];
      instances[offset + 9] = levels[measured ? ink.after[p.cell] : 0];
      instances[offset + 10] = p.stage;
      instances[offset + 11] = p.slab ? 1 : pages?.has(p.i) ? 2 + pages.get(p.i) : 0;
      instances[offset + 12] = kin?.[p.i] ?? (p.pinned ? 3 : 0);
      instances[offset + 13] = ways?.[p.i] ?? 0;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, to.buffer);
    if (list.length) gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, list.length * stride);
    to.count = list.length;
  }
  function draw(from) {
    if (!from.count) return;
    gl.bindVertexArray(from.vao);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, from.count);
  }
  function copy(from, to, mask, w, h) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, to);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, mask, gl.NEAREST);
  }
  // `tour`, while a route is shown: the quarry repeats every `lap` down the aisle, the eye has
  // walked `travel` of one, and `copies` lists the repeats in view, the farthest first, each with
  // `veil`, how far it has arrived, and `routing`, how firmly it shows its route.
  const alone = [{ k: 0, veil: 1, routing: 0 }]; // The quarry by itself.
  // `marks` are this answer's, each as far along as it has come: `count` lines in `rows`, a height
  // and its ink apiece, the value pages in `pages` with theirs, how far the other stones stand back
  // in `hush`, and whether any of it is still `easing`.
  const frame = (births, dirty, now, dpr, ink, calm, view, marks, moving, kin, tour) => {
    const { width: w, height: h } = canvas;
    const inkAndDepth = gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT;
    gl.viewport(0, 0, w, h);
    gl.uniformMatrix3fv(projection, false, [view.X, 0, 0, 0, view.Y, 0.032, view.skew, view.tilt, 1]);
    gl.uniform3fv(eye, view.eye);
    gl.uniform1f(degree, ink?.stage ?? -1);
    gl.uniform1i(rowCount, marks.count);
    if (marks.count) gl.uniform2fv(rowsAt, marks.rows, 0, marks.count * 2);
    gl.uniform1f(hush, marks.hush);
    gl.uniform1f(picking, kin ? 1 : 0);
    gl.uniform1f(lap, tour?.lap ?? 1e9);
    gl.uniform2fv(ground, tour?.ground ?? [0, 0]);
    gl.uniform1f(nib, 1.24 * dpr);
    gl.uniform1f(time, now);
    gl.uniform4fv(quiet, calm);
    const t = ink ? Math.max(0, Math.min(1, (now - ink.start) / ink.duration)) : 1;
    gl.uniform1f(pass, t * t * (3 - 2 * t));
    if (dirty || marks.easing || (reuse && moving)) {
      const risen = (p) => now >= births[p.i] + 1;
      const present = frontToBack.filter((p) => Number.isFinite(births[p.i]));
      const settled = touch && !ink && !moving ? present.filter(risen) : [];
      // A single small burst is cheaper to draw directly. Beyond it the same hundreds of
      // stones would be redrawn every frame until the last new stone clears the ground.
      reuse =
        !tour &&
        settled.length >= 300 &&
        settled.length < present.length &&
        prepareLayer(0, w, h) &&
        prepareLayer(1, w, h);
      if (reuse) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, layers[0].fb);
        gl.clear(inkAndDepth);
        upload(solid, settled, births, null, marks.pages, kin, null);
        gl.disable(gl.BLEND);
        draw(solid);
      }
      upload(solid, reuse ? present.filter((p) => !risen(p)) : present, births, ink, marks.pages, kin, tour?.ways);
      // A stone rises into its own outline, which stays until the stone stands.
      upload(outline, frontToBack.filter((p) => !risen(p)), births, null, null, kin, tour?.ways);
    }
    if (reuse) copy(layers[0].fb, layers[1].fb, inkAndDepth, w, h);
    else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(inkAndDepth);
    }
    for (const [n, { k, veil: arrived, routing: marked }] of (tour?.copies ?? alone).entries()) {
      if (n) gl.clear(gl.DEPTH_BUFFER_BIT); // A nearer copy stands in front of all of the one behind.
      gl.uniform1f(shift, tour ? k * tour.lap - tour.travel : 0);
      gl.uniform1f(tile, k + 1);
      gl.uniform1f(veil, arrived);
      gl.uniform1f(routing, marked);
      gl.disable(gl.BLEND);
      draw(solid);
      // Outlines hide one another like solid stone, but only pencil over the stones behind them.
      gl.enable(gl.BLEND);
      draw(outline);
    }
    if (reuse) copy(layers[1].fb, null, gl.COLOR_BUFFER_BIT, w, h);
  };
  return Object.assign(frame, { shelve });
}

// `text` holds the page's two blocks of writing; the camera keeps the stones above them. `over`
// is the one label that stands over the stones: survey contours fade out behind it. `map` is a
// small canvas for the plan of the quarry.
export function quarry(canvas, bank, text = [], leader = null, over = null, map = null) {
  const packs = layout(bank),
    births = new Float32Array(packs.length).fill(Infinity),
    calm = new Float32Array(4),
    touch = matchMedia('(pointer: coarse)').matches,
    quiet = { rows: new Float32Array(0), fresh: -1, pages: null, from: null };
  // No mark is suddenly there. Each is at `v` on its way to `to`, in ink: a line in a vocabulary
  // slab, by its height, fine at 1 and heavy at 2; a value page, by its stone, read earlier at 1
  // and the newest at 2; and how far the unmarked stones stand back. The leader's end is a height
  // in the nearest slab and travels the same way. `marks` is what the stones are drawn with.
  const lines = new Map(),
    opened = new Map(),
    hush = { v: 0, to: 0 },
    pencil = { v: -1, to: -1 },
    marks = { rows: new Float32Array(144), count: 0, pages: new Map(), hush: 0, easing: false };
  // Send a mark toward `to` from wherever it is, after `wait` seconds.
  const head = (mark, to, wait = 0) =>
    mark.to === to || Object.assign(mark, { from: mark.v, to, wait, t0: undefined });
  const send = (book, key, to, wait) => {
    if (!book.has(key)) book.set(key, { v: 0, to: 0 });
    head(book.get(key), to, wait);
  };
  // The stones' own curve: a third of a second to come, a little longer to go. Returns whether
  // the mark was still on its way.
  function ease(mark, now) {
    if (mark.v === mark.to) return false;
    mark.t0 ??= now + mark.wait;
    const t = Math.max(0, Math.min(1, (now - mark.t0) / (mark.to > mark.from ? 0.34 : 0.6)));
    mark.v = t < 1 ? mark.from + (mark.to - mark.from) * t * t * (3 - 2 * t) : mark.to;
    return true;
  }
  function inkMarks(now) {
    head(hush, live !== quiet || ink ? 1 : 0);
    // The leader appears at its row and, from then on, travels to each newer one.
    if (live.fresh < 0 || pencil.v < 0) pencil.v = pencil.to = live.fresh;
    else head(pencil, live.fresh);
    let easing = ease(hush, now) | ease(pencil, now);
    for (const book of [lines, opened])
      for (const [key, mark] of book) {
        if (ease(mark, now)) easing = 1;
        else if (!mark.to) book.delete(key);
      }
    // The lines this answer wants come first; of those on their way out, the firmest that fit.
    const drawn = [...lines].sort(([, a], [, b]) => !a.to - !b.to || b.v - a.v).slice(0, 72);
    drawn.forEach(([at, mark], i) => marks.rows.set([at, mark.v], i * 2));
    marks.count = drawn.length;
    marks.pages = new Map([...opened].map(([i, mark]) => [i, mark.v]));
    marks.hush = hush.v;
    marks.easing = !!easing;
  }
  // The nearest of the five vocabulary slabs carries the leader.
  const slab = packs.reduce(
    (near, p, i) => (/^e\d+$/.test(p.id) && !(packs[near]?.pos[2] <= p.pos[2]) ? i : near),
    -1,
  );
  let gpu,
    ink,
    view,
    cam,
    kin,
    watch,
    // A route is shown: { list, at, since }, and { to, dir, t0 } while the eye walks to another.
    // Or the eye walks one length past, with or without a route ahead: { route, dir, to, t0 }.
    tour = null,
    chosen = -1,
    pinned = -1,
    live = quiet,
    top = 0,
    seen = 0,
    frame = 0,
    until = 0,
    settling = false,
    dirty = true;
  try {
    gpu = renderer(canvas, packs, touch, bank);
  } catch (e) {
    console.warn('Using the quarry ledger:', e);
  }
  function fallback() {
    gpu = null;
    canvas.hidden = true;
    leader?.toggleAttribute('hidden', true);
    document.querySelector('#render-note').hidden = false;
  }
  if (!gpu) fallback();
  canvas.addEventListener('webglcontextlost', fallback);
  // Without WebGL the plan is the only drawing, and it is cheap enough to draw at once.
  function request() {
    if (!gpu) chart();
    else if (!frame && !document.hidden) frame = requestAnimationFrame(draw);
  }
  // The same quarry from straight above, the deep end to the right. Packs that are not here are
  // dim, stones are lighter the higher their top face stands, and whatever this answer has read
  // is white. While one stone is chosen its family is light instead, the rest stand back and a
  // ring finds the stone. The dot is the eye of the large view; its two lines are the edges of
  // what it sees.
  const end = (k) => Math.max(...packs.map((p) => p.pos[k] + p.dim[k])),
    crest = (i) => packs[i].pos[1] + packs[i].dim[1];
  const west = Math.min(...packs.map((p) => p.pos[0])) - 1,
    wide = end(0) + 1 - west,
    near = -12, // A little behind the eye.
    deep = end(2) + 1 - near,
    tall = end(1),
    byTop = packs.map((_, i) => i).sort((a, b) => crest(a) - crest(b)),
    // The quarry repeats in step with its rows of outcrops. A repeat ends behind the eye of the one
    // after it, so the near one looks exactly as the quarry does alone.
    last = end(2),
    lap = Math.ceil((last + 8.9) / 7.6) * 7.6;
  if (map) map.style.aspectRatio = `${deep}/${wide}`;
  function chart() {
    const c = map?.clientWidth && map.getContext('2d');
    if (!c) return;
    const w = (map.width = Math.round(map.clientWidth * Math.min(2, devicePixelRatio))),
      s = w / deep;
    map.height = Math.round(wide * s);
    const route = tour?.list?.[tour.to ?? tour.at].on; // A walk past leaves the plan as it is.
    const mark = (i, ink) => {
      const { pos, dim } = packs[i];
      c.fillStyle = ink;
      c.fillRect((pos[2] - near) * s, (pos[0] - west) * s, Math.max(1, dim[2] * s - 0.5), Math.max(1, dim[0] * s - 0.5));
    };
    for (const here of [false, true])
      for (const i of byTop)
        if (Number.isFinite(births[i]) === here) {
          const v = (here ? 70 + (150 * crest(i)) / tall : 42) * (kin || route ? 0.5 : 1);
          mark(i, `rgb(${v} ${v} ${v})`);
        }
    if (route && !kin) route.forEach((on, i) => on && mark(i, Number.isFinite(births[i]) ? '#fff' : '#999'));
    else if (kin) {
      kin.forEach((lit, i) => lit && mark(i, lit > 1 ? '#fff' : '#bbb'));
      const { pos, dim } = packs[chosen];
      c.strokeStyle = '#fff';
      c.lineWidth = w / map.clientWidth;
      c.beginPath();
      c.arc((pos[2] + dim[2] / 2 - near) * s, (pos[0] + dim[0] / 2 - west) * s, Math.hypot(dim[0], dim[2]) * s / 2 + 4 * c.lineWidth, 0, 7);
      c.stroke();
    } else {
      if (live.rows.length) packs.forEach((p, i) => /^e\d+$/.test(p.id) && Number.isFinite(births[i]) && mark(i, '#fff'));
      for (const i of live.pages?.keys() ?? []) mark(i, '#fff');
    }
    // The experiment's stone may be occluded in the aisle. Always locate it on the plan.
    if (pinned >= 0 && !kin) {
      const { pos, dim } = packs[pinned];
      c.strokeStyle = '#fff';
      c.lineWidth = 1.5 * w / map.clientWidth;
      c.beginPath();
      c.arc((pos[2] + dim[2] / 2 - near) * s, (pos[0] + dim[0] / 2 - west) * s, 4 * c.lineWidth, 0, 7);
      c.stroke();
    }
    const x = (-8.4 - near) * s,
      y = (-0.45 - west) * s,
      reach = map.height; // Far enough to leave the plan on both sides.
    c.strokeStyle = c.fillStyle = '#ddd';
    c.lineWidth = Math.max(1, s / 2);
    c.beginPath();
    c.arc(x, y, Math.max(1.5, s), 0, 7);
    c.fill();
    if (view) {
      c.beginPath();
      for (const side of [-1, 1]) {
        c.moveTo(x, y);
        c.lineTo(x + reach * view.X, y + (side - view.skew) * reach);
      }
      c.stroke();
    }
  }
  // The label's box in canvas pixels, y up, and the top of the highest block of writing in CSS
  // pixels. A label that is not laid out calms nothing.
  function measure(field) {
    const x = canvas.width / field.width,
      y = canvas.height / field.height,
      box = over?.getBoundingClientRect();
    calm.fill(-1e6);
    if (box?.width)
      calm.set([
        (box.left - field.left) * x,
        (field.bottom - box.bottom) * y,
        (box.right - field.left) * x,
        (field.bottom - box.top) * y,
      ]);
    top = field.height;
    for (const block of text) {
      const box = block.getBoundingClientRect();
      // On a phone the column scrolls under the stones; the ground stays where the column begins.
      if (box.width) top = Math.min(top, box.top + block.parentElement.scrollTop - field.top);
    }
  }
  // Words stand on open ground. A shifted lens keeps every stone upright while the line where
  // the nearest stones meet the floor sits at the top of the text, whatever the window's shape.
  // Widen the field instead of bending the faces.
  function aim(field, now) {
    const aspect = field.width / field.height,
      narrow = Math.max(0, Math.min(1, (1 - aspect) / 0.5)),
      focal = Math.min(1.55, 1.72 * aspect),
      X = focal / aspect,
      Y = focal + 0.12 * 0.032;
    const floor = 1 - (2 * Math.max(0, top - 18)) / field.height,
      stone = packs[slab],
      far = stone.pos[2] + 8.4;
    // Where a tall window leaves room above the stones, a higher eye lifts the far rows until the
    // nearest slab's top comes close to the top of the window.
    const usual = 0.62 - 0.22 * narrow,
      fill = (0.84 - floor - (Y * (stone.pos[1] + stone.dim[1])) / far) / (1 - 8.4 / far),
      horizon = Math.min(floor + Math.max(usual, Math.min(fill, 0.72)), 0.8),
      rise = Math.max(horizon - floor, 0.16);
    const to = [horizon, (8.4 * rise) / (Y - 0.032 * (horizon - rise))];
    const k = cam ? 1 - Math.exp(-Math.min(0.1, now - seen) / 0.14) : 1;
    cam = to.map((v, i) => (cam ? cam[i] + (v - cam[i]) * k : v));
    seen = now;
    const moving = Math.abs(cam[0] - to[0]) + Math.abs(cam[1] - to[1]) > 0.002;
    if (!moving) cam = to;
    view = { X, Y, skew: -0.023 * X, tilt: cam[0], eye: [-0.45, cam[1], -8.4] };
    return moving;
  }
  // Exactly the eye and matrix of the stone faces, in CSS pixels.
  function project(field, [x, y, z]) {
    const dx = x - view.eye[0],
      dy = y - view.eye[1],
      dz = z - view.eye[2],
      depth = 0.032 * dy + dz;
    return [
      field.left + ((1 + (view.X * dx + view.skew * dz) / depth) * field.width) / 2,
      field.top + ((1 - (view.Y * dy + view.tilt * dz) / depth) * field.height) / 2,
    ];
  }
  const extent = (node) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return [...range.getClientRects()];
  };
  // A pencil leader from the end of the writing to the newest token's row in the nearest slab:
  // out past whatever is written above the line, up to open ground, then across to the stone.
  function lead(field, now) {
    if (!leader) return;
    const letters = live.from?.lastChild,
      stone = packs[slab],
      box = letters?.length ? extent(letters).at(-1) : null;
    // A sheet covers the writing, and on a walk the slab is not where it stands.
    const shown = live.fresh >= 0 && box && now >= births[slab] + 1 && chosen < 0 && tour?.to === undefined;
    leader.toggleAttribute('hidden', !shown);
    if (!shown) return;
    let line = live.from;
    while (line.parentElement && ![...text].includes(line.parentElement)) line = line.parentElement;
    const y0 = box.top + box.height * 0.56;
    let riser = box.right + 20;
    for (let above = line.previousElementSibling; above; above = above.previousElementSibling)
      for (const r of extent(above)) riser = Math.max(riser, r.right + 14);
    riser = Math.min(riser, field.right - 9);
    const arris = (f) =>
      project(field, [
        stone.pos[0] + (view.eye[0] > stone.pos[0] ? stone.dim[0] : 0),
        stone.pos[1] + stone.dim[1] * f,
        stone.pos[2],
      ]);
    let [x, y] = arris(pencil.v);
    const above = y < field.top + 10;
    if (above) {
      // The row is past the top of the window: point up the slab's edge toward it.
      const [bx, by] = arris(0),
        k = (field.top + 10 - by) / (y - by);
      [x, y] = [bx + (x - bx) * k, field.top + 10];
    }
    const [path, ring] = leader.children;
    path.setAttribute(
      'points',
      [box.right + 8, y0, riser, y0, riser, top - 8, x, y].map((v) => v.toFixed(1)).join(' '),
    );
    ring.setAttribute('cx', x.toFixed(1));
    ring.setAttribute('cy', y.toFixed(1));
    ring.toggleAttribute('hidden', above);
  }
  function draw(ms) {
    frame = 0;
    if (!gpu) return;
    const now = ms / 1000,
      area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    // A phone gets a sharper canvas than a tablet; both stay within a pixel budget.
    const dpr = Math.min(
      devicePixelRatio,
      touch ? Math.max(1, Math.min(2, Math.sqrt(1.2e6 / area))) : 1.65,
      1600 / Math.max(1, canvas.clientWidth),
    );
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)),
      h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      dirty = true;
    }
    if (settling && now >= until) {
      settling = false;
      dirty = true; // The last stone stands: its outline can go.
    }
    const field = canvas.getBoundingClientRect();
    measure(field);
    const moving = aim(field, now);
    let tiles = null,
      travel = 0,
      stride = 0, // How far into a walk the eye is: 0 at rest, 1 at full pace.
      u = 0;
    if (tour?.to !== undefined) {
      tour.t0 ??= now;
      u = Math.max(0, (now - tour.t0) / 2.4);
      if (u < 1) {
        travel = tour.dir * lap * u * u * u * (u * (6 * u - 15) + 10); // Off gently, and gently down.
        stride = Math.min(1, u / 0.1, (1 - u) / 0.1);
      } else {
        if (tour.list) {
          tour.at = tour.to;
          tour.to = tour.t0 = undefined;
          paint();
        } else tour = null; // A walk past ends where it began, and the quarry is alone again.
        dirty = true;
      }
    }
    if (tour) {
      tour.since ??= now;
      const shifted = (k) => k * lap - travel,
        ramp = (from, to, x) => Math.max(0, Math.min(1, (x - from) / (to - from))),
        arrived = ramp(0, 0.9, now - tour.since),
        // On a walk past, the stretch ahead arrives early. Whatever lies further off, and the stretch
        // left behind on a walk back, is gone again before the eye stands.
        coming = ramp(0, 0.15, u),
        going = 1 - ramp(0.55, 0.95, u);
      tiles = {
        lap,
        travel,
        ways: tour.ways,
        // The top of the writing in canvas pixels, y up, and how firmly the stones give way to it.
        ground: [canvas.height * (1 - top / field.height), stride],
        moving: tour.to !== undefined || arrived < 1,
        // From the farthest that still shows to the one the eye is leaving.
        copies: [2, 1, 0, -1]
          .filter((k) => shifted(k) < 2 * lap && shifted(k) + last > -8.4)
          .map((k) =>
            tour.list
              ? { k, veil: arrived, routing: arrived }
              : {
                  k,
                  veil: k === tour.dir ? coming : k ? coming * going : going,
                  // The stretch ahead shows its route for most of the way, and is plain stone on arrival.
                  routing: k === tour.dir && tour.route ? ramp(0.05, 0.3, u) * (1 - ramp(0.8, 0.98, u)) : 0,
                },
          ),
      };
    }
    inkMarks(now);
    gpu(births, dirty, now, dpr, ink, calm, view, marks, moving, kin, tiles);
    lead(field, now);
    if (dirty) chart();
    dirty = false;
    if (moving || settling || (ink && now < ink.start + ink.duration) || tiles?.moving || marks.easing) request();
  }
  new ResizeObserver(request).observe(canvas);
  document.addEventListener('visibilitychange', request);
  // The ground follows the text if its blocks move, and the plan follows its own size.
  const moved = new ResizeObserver(request);
  for (const block of text) moved.observe(block);
  if (map) new ResizeObserver(chart).observe(map);
  // The pages of vocabulary rows, where the bank ships them apart from the slabs.
  const leaves = bank.groups.flatMap((g) => g.members.map(([id]) => id).filter((id) => /^t\d+$/.test(id)));
  let shelved = leaves.length ? 0 : 593;
  function reveal(saved, instant = false) {
    const now = performance.now() / 1000;
    if (leaves.length) {
      const pages = new Uint8Array(593);
      for (const id of leaves) if (saved.has(id)) pages[+id.slice(1)] = 255;
      const count = pages.reduce((n, v) => n + (v > 0), 0);
      if (count !== shelved) {
        shelved = count;
        gpu?.shelve(pages);
        dirty = true;
      }
    }
    packs.forEach((p, i) => {
      if (p.bundle < 0 ? shelved > 0 : saved.has(p.id)) {
        if (births[i] === Infinity) {
          births[i] = instant ? -2 : now + noise(i) * 0.32;
          until = Math.max(until, births[i] + 1.02);
          settling = dirty = true;
        }
      } else if (births[i] !== Infinity) {
        births[i] = Infinity;
        dirty = true;
      }
    });
    request();
    tell();
  }
  function contour(before, after, stage, duration) {
    if (!ink && !after) return;
    const start = performance.now() / 1000;
    ink = after ? { before, after, stage, start, duration } : null;
    dirty = true;
    request();
    tell();
  }
  // `ids` are the tokens of this answer so far, oldest first: the prompt, then each token
  // Violetto has written. Every one has a row at one height in the five vocabulary slabs.
  // With `picked`, the last ID has just been chosen from those rows and not yet read back in;
  // `from` is then the writing that the leader leaves. Each ID read also opens one page of
  // value_embd, v⌊ID/256⌋, when that pack belongs to the question's degree. No ids clears the marks.
  function read(ids, stage, picked = false, from = null) {
    if (!ids?.length) live = quiet;
    else {
      const rows = new Set();
      for (let i = ids.length - 1; i >= 0 && rows.size < 64; i--)
        rows.add(Math.round((ids[i] / vocabulary) * 4096) / 4096);
      const pages = new Map(),
        inputs = picked ? ids.slice(0, -1) : ids;
      inputs.forEach((id, k) => {
        const i = packs.findIndex((p) => p.id === `v${Math.floor(id / 256)}`);
        if (i >= 0 && Number.isFinite(births[i]) && bank.groups[packs[i].bundle].stage <= stage)
          pages.set(i, k === inputs.length - 1 ? 2 : Math.max(3, pages.get(i) ?? 0));
      });
      live = {
        rows: Float32Array.from(rows),
        fresh: picked ? ids.at(-1) / vocabulary : -1,
        pages,
        from,
      };
    }
    // Marks this answer no longer makes go; the others come, a question's rows one after another
    // in the order it was read.
    const newest = picked ? Math.round(live.fresh * 4096) / 4096 : -1,
      coming = live.rows.filter((at) => !lines.has(at)).length;
    for (const [at, mark] of lines) if (!live.rows.includes(at)) head(mark, 0);
    for (const [i, mark] of opened) if (!live.pages?.has(i)) head(mark, 0);
    live.rows.forEach((at, k) =>
      send(lines, at, at === newest ? 2 : 1, coming > 1 ? ((live.rows.length - 1 - k) * 0.4) / live.rows.length : 0),
    );
    for (const [i, page] of live.pages ?? []) send(opened, i, page === 2 ? 2 : 1);
    dirty = true;
    request();
    tell();
  }
  // The stone a ray from the eye through a point of the window meets first, or -1. The rays are
  // those of the stone faces, so the stone found is the one drawn there, on this device or not.
  function pick(x, y) {
    if (!gpu || !view || tour?.to !== undefined) return -1; // Nothing is chosen in mid-stride.
    const field = canvas.getBoundingClientRect(),
      ny = 1 - ((y - field.top) / field.height) * 2,
      dy = (ny - view.tilt) / (view.Y - 0.032 * ny),
      ray = [((((x - field.left) / field.width) * 2 - 1) * (0.032 * dy + 1) - view.skew) / view.X, dy, 1];
    let found = -1,
      nearest = Infinity;
    packs.forEach(({ pos, dim }, i) => {
      let enter = 0,
        leave = nearest;
      for (let k = 0; k < 3; k++) {
        const a = (pos[k] - view.eye[k]) / ray[k],
          b = (pos[k] + dim[k] - view.eye[k]) / ray[k];
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      }
      if (enter <= leave) [found, nearest] = [i, enter];
    });
    return found;
  }
  // A layer's feed-forward packs are one family, its channel groups with the part they share.
  // So are all attention packs, the vocabulary slabs and the value-embedding pages.
  const family = (id) => id.replace(/-\d+$/, '').replace(/^([eva])\d+$/, '$1').replace(/^d/, 'f');
  // What the chosen stone is and shows now, told again whenever its marks or its arrival change.
  function tell() {
    if (chosen < 0) return;
    const { id, size, bundle } = packs[chosen],
      group = bank.groups[bundle] ?? null, // A slab belongs to no single bundle.
      cell = /^f(\d+)-(\d+)$/.exec(id),
      count = [0, 0, 0];
    kin.forEach((lit, i) => {
      if (!lit) return;
      count[0]++;
      count[1] += packs[i].size;
      count[2] += Number.isFinite(births[i]);
    });
    watch({
      id,
      size,
      group,
      here: Number.isFinite(births[chosen]),
      kin: count, // Stones in the family, their bytes, and how many are here.
      marked: live !== quiet || !!ink,
      // The share of its layer's squared activation in the frame the contours show.
      share: cell && ink && group.stage <= ink.stage ? (ink.after[cell[1] * 26 + +cell[2]] / 255) ** 2 : null,
      shelved, // Pages of vocabulary rows on this device, of 593.
      rows: /^e/.test(id) ? live.rows.length : 0,
      page: !!live.pages?.has(chosen),
    });
  }
  // Choose one stone, or none with -1. `sheet` receives what tell() reports.
  function select(i, sheet) {
    chosen = i;
    watch = sheet;
    kin = i < 0 ? null : Uint8Array.from(packs, (p, j) => (j === i ? 2 : +(family(p.id) === family(packs[i].id))));
    dirty = true;
    request();
    tell();
  }
  function pin(id) {
    if (pinned >= 0) packs[pinned].pinned = false;
    pinned = bank.order.indexOf(id);
    if (pinned >= 0) packs[pinned].pinned = true;
    dirty = true;
    request();
  }
  // Which route each copy of the quarry shows. At rest the copies ahead show the kinds that follow.
  // On a walk, the copy the eye is heading for shows where it will stop, and those past it what follows that.
  function paint() {
    const { list, at, to, dir } = tour,
      n = list.length,
      route = (k) => list[((((to === undefined || k * dir <= 0 ? at + k : to + k - dir) % n) + n) % n)].on;
    tour.ways = Float32Array.from(packs, (p, i) =>
      /^[afd]/.test(p.id) ? [-1, 0, 1, 2].reduce((bits, k) => bits + route(k)[i] * 2 ** (k + 1), 0) : 32,
    );
  }
  // Show route `i` of `list`, each a mark per stone in `on`, or none with -1. From another route the
  // eye walks one length of the quarry, forward or back by `dir`, and stands where it stood.
  // Returns the route's stones that are weights of the network, their bytes, and how many are here.
  function walk(list, i, dir = 1) {
    // An unfinished question can change its suggested route on each keystroke. Keep the eye still.
    if (!dir && i === (tour?.to ?? tour?.at ?? -1)) return;
    if (i < 0) tour = null;
    else if (!dir || !tour || tour.list !== list) tour = { list, at: i };
    else if (i !== (tour.to ?? tour.at)) {
      if (tour.to !== undefined) tour.at = tour.to; // Asked again in mid-stride: set off from where it was heading.
      if (!gpu) Object.assign(tour, { at: i, to: undefined, t0: undefined });
      else Object.assign(tour, { to: i, dir: dir < 0 ? -1 : 1, t0: undefined });
    }
    if (tour) paint();
    dirty = true;
    request();
    const count = [0, 0, 0];
    if (i >= 0)
      list[i].on.forEach((on, j) => {
        if (!on) return;
        count[0]++;
        count[1] += packs[j].size;
        count[2] += Number.isFinite(births[j]);
      });
    return count;
  }
  // Walk one length of the quarry, forward or back by `dir`, and stand where the eye stood. On the
  // way the stretch ahead shows `route`, a mark per stone, when there is one. Returns whether it walks.
  function pass(route, dir = 1) {
    if (!gpu || tour) return false;
    dir = dir < 0 ? -1 : 1;
    const ways = Float32Array.from(packs, (p, i) => (/^[afd]/.test(p.id) ? (route?.[i] ?? 0) * 2 ** (dir + 1) : 32));
    tour = { route: route ?? null, dir, to: 0, ways };
    dirty = true;
    request();
    return true;
  }
  return { reveal, contour, read, pick, select, pin, walk, pass };
}
