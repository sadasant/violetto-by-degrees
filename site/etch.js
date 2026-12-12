// A plate of individual incisions, attached to world coordinates. The other
// channels hold smoothly sampled and high-frequency grain for the atmosphere.
function printBlock() {
  const n = 1024,
    tile = document.createElement('canvas');
  tile.width = tile.height = n;
  const g = tile.getContext('2d');
  g.fillStyle = 'black';
  g.fillRect(0, 0, n, n);
  let seed = 23897;
  const r = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  g.lineCap = 'round';
  g.globalCompositeOperation = 'lighter';
  function scratch(x, y, w, h, weight, alpha, bend) {
    g.lineWidth = weight;
    g.strokeStyle = `rgba(255,255,255,${alpha})`;
    const steps = 3 + Math.floor(Math.hypot(w, h) / 8),
      fx = r() * 7;
    const line = new Path2D();
    line.moveTo(x, y);
    for (let j = 1; j <= steps; j++) {
      const t = j / steps,
        d = bend * (Math.sin(t * 8 + fx) * 0.5 + Math.sin(t * 19) * 0.28 + (r() - 0.5) * 0.7);
      line.lineTo(x + t * w + d, y + t * h + d * 0.67);
    }
    const copies = (x, w) => (Math.max(x, x + w) > n - 3 ? -1 : Math.min(x, x + w) < 3 ? 1 : 0);
    const a = copies(x, w),
      b = copies(y, h);
    g.stroke(line);
    if (a || b) {
      g.save();
      g.translate(a * n, b * n);
      g.stroke(line);
      g.restore();
    }
  }
  for (let j = 0; j < 1300; j++) {
    let x = r() * n,
      y = r() * n,
      d = r(),
      h = 8 + Math.pow(r(), 3) * 195,
      tilt = d < 0.16 ? -0.4 : d > 0.91 ? 0.66 : 0.025 * (r() - 0.5);
    for (let i = 0; i < 1 + Math.floor(r() * 6); i++) {
      scratch(x, y, h * tilt, h * (0.6 + r() * 0.4), 0.3 + r() * 0.9, 0.04 + 0.45 * Math.pow(r(), 3), r() * 2);
      x += r() * 3;
      y += (r() - 0.5) * 15;
    }
  }
  for (let j = 0; j < 270; j++) {
    let x = r() * n,
      y = r() * n,
      dx = r() - 0.5,
      dy = r() - 0.5;
    for (let i = 0; i < 6; i++) {
      const w = dx * 48,
        h = dy * 75;
      scratch(x, y, w, h, 0.55 + r() * 0.74, 0.13 + r() * 0.4, 3);
      if (r() > 0.7) scratch(x, y, w * 1.7, -h * 0.53, 0.61, 0.24, 2);
      x += w;
      y += h;
      dx += r() - 0.5;
      dy += r() - 0.5;
    }
  }
  for (let j = 0; j < 440; j++) {
    const x = r() * n,
      y = r() * n;
    for (let i = 0; i < 4; i++) scratch(x + r() * 37, y + r() * 6, 7 + r() * 100, 0, 0.7, 0.06 + r() * 0.25, 0.78);
  }
  const raw = g.getImageData(0, 0, n, n),
    p = raw.data;
  for (let i = 0; i < p.length; i += 4) {
    p[i + 1] = 255 * r();
    p[i + 2] = 255 * r();
    p[i + 3] = 255;
  }
  return raw;
}

export function workshop(canvas, blocks) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  function shader(mode, src) {
    const s = gl.createShader(mode);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  shader(
    gl.VERTEX_SHADER,
    `
 in vec3 base,dim; in vec2 spin; in vec3 pigment; in vec4 marks; in vec2 measures;
 uniform vec3 eye; uniform vec4 lens; uniform vec2 turn;
 flat out vec3 imprint;flat out vec4 core; out float row;
 out vec3 world; out vec2 uv,local; flat out vec4 style;
 const vec2 corners[6]=vec2[](vec2(0,0),vec2(1,0),vec2(1,1),vec2(1,1),vec2(0,1),vec2(0,0));
 void main(){
  // One closed solid, including the downward face revealed during a lift.
  local=corners[gl_VertexID%6];
  int side=gl_VertexID/6;
  vec2 st=local-.5;
  vec3 p=side==0?vec3(st,-.5):side==1?vec3(-st.x,st.y,.5):
    side==2?vec3(-.5,st.y,-st.x):side==3?vec3(.5,st.y,st.x):
    side==4?vec3(st.x,.5,st.y):vec3(st.x,-.5,-st.y);
  row=p.y+.5;
  vec3 center=base+vec3(0.,.5*dim.y+marks.y,0.);
  p*=dim;
  world=center+vec3(dot(p.xz,spin*vec2(1.,-1.)),p.y,dot(p.xz,spin.yx));
  float key=float(gl_InstanceID+1);
  uv=local*(side<2?dim.xy:side<4?dim.zy:dim.xz);
  style=vec4(pigment.x,pigment.y*(side==5?3.3:side==2?1.56:1.),fract(key*.673+float(side)*.21),pigment.z);
  style.w=style.w*marks.z+marks.w;
  style.y+=marks.w*.061;
  if(marks.x<.5)style.y*=.65;
  imprint=vec3(measures,key);
  float scale=clamp(max(dim.x,dim.z)/3.,.64,2.);
  core=vec4(center.x,min(center.y,base.y+marks.y+10.*scale),center.z,scale);
  vec3 a=world-eye;
  vec2 v=vec2(dot(a.xz,vec2(turn.x,-turn.y)),dot(a.xz,turn.yx));
  float d=v.y*lens.z+a.y*sqrt(1.-lens.z*lens.z);
  gl_Position=vec4(lens.x*v.x,d*lens.w+lens.y*a.y/lens.z,d*1.00004-.095,d);
  if(style.x<0.)gl_Position=vec4(2.*st,.999995,1.);
  if(marks.z<0.||(style.x<0.&&side!=0))gl_Position=vec4(0.,0.,2.,1.);
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
 in vec3 world; in vec2 uv,local; flat in vec4 style;
 uniform vec3 eye; uniform vec4 lens; uniform vec2 screen;uniform float paper,realm;
 flat in vec3 imprint;flat in vec4 core;uniform vec2 phases;
 uniform sampler2D plate,pages; uniform float frontier; in float row;
 uniform float rows[64],latest; uniform int rowCount;
 out vec4 color;
 float noise(vec2 p){return textureLod(plate,p/1024.,0.).g;}
 float veil(vec2 p){return .50*noise(p)+.25*noise(p*2.7)+.15*noise(p*6.2)+.1*noise(p*14.);}
 float sq(float t){return t*t;}
 float hash(vec2 p){
  vec3 v=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  v+=dot(v,v.yzx+19.19);return fract((v.x+v.y)*v.z);
 }
 float tooth(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
 }
 float tide(float t){return smoothstep(.0,.30,t)*(1.-smoothstep(.33,.81,t));}
 float strata(vec2 p,float phase,float beat){
  float h=.70*tooth(p*.83)+.24*tooth(p*1.72+.67)+.06*tooth(p*4.1+2.9);
  return h*15.+.23+phase+.21*beat*sin(p.x*2.+p.y*1.3+phase*3.)+.07*tooth(p*11.);
 }
 float relief(float px,float grain,float face){
  float key=imprint.z;
  float far=smoothstep(9.,39.,core.z-eye.z);
  float height=world.y-eye.y;
  float delay=.045*sin(key*3.8)+.105*(1.-far)+.22*(1.-smoothstep(-3.,12.,height));
  vec2 t=phases-delay;
  vec2 amp=vec2(tide(t.x),tide(t.y));
  float power=dot(amp,imprint.xy);
  float beat=amp.x+amp.y;
  // All faces of a column share one pressure front, expanding from inside the stone.
  vec3 offset=(world-core.xyz)/core.w;
  float radius=length(offset);
  vec2 roll=(radius-17.*(phases-.20-.045*sin(key*3.8)))/1.45;
  float wave=imprint.y==0.||abs(roll.x)<abs(roll.y)?roll.x:roll.y;
  float band=exp(-sq(wave))+.55*exp(-sq((wave+1.62)*2.8));
  float row=offset.y*26.,field=floor(phases.x*40.+key*19.);
  float slip=hash(vec2(floor(row/3.),field))-.5;
  float staticRow=hash(vec2(floor(row),field+147.))-.5;
  float ring=sin(wave*7.+key*.64)+.42*sin(wave*15.);
  float shift=(.3+.7*sqrt(power))*(.006*sin(phases.x*74.+row*.25)+.01*staticRow+
     band*(.087*ring+.143*slip+.051*staticRow));

  // Bend the field before tracing its contours. Screen derivatives only size the nib.
  vec2 p=vec2(offset.x+.73*offset.z,offset.y+.24*offset.z)*vec2(.69,.54)+mod(key,31.)*vec2(5.13,8.71);
  float phase=phases.x*1.37;
  p.y+=.115*beat;
  float land=strata(p,phase,beat);
  float spread=max(.0001,length(vec2(dFdx(land),dFdy(land))));
  float scan=strata(p+vec2(shift,.028*ring*band),phase,beat);
  float fold=abs(fract(scan)-.5);
  float nib=min(.13,spread*paper*(.28+.38*power+.21*grain));
  float silver=1.-smoothstep(nib-.59*spread,nib+.59*spread,fold);
  float echo=abs(fract(land)-.5);
  silver+=.34*band*(1.-smoothstep(0.,nib+spread,echo));
  silver*=.93+.17*cos(row*2.4)+(.22+.61*band)*staticRow;
  silver*=1.-smoothstep(.20,.51,spread);
  float dust=.47+.27*face+.59*grain+.21*noise(p*103.);
  return sqrt(power)*(silver*dust*1.23*smoothstep(.3,1.4,px)+.025+.092*exp(-19.*fold));
 }
 void main(){
  vec2 s=gl_FragCoord.xy/screen;
  vec2 pos=vec2((s.x-.5)*screen.x/screen.y,s.y-.5-.5*lens.w);
  float D=style.x<0.?900.:length(eye-world);
  float v=pos.y;float u=pos.x;
  float dust=noise(gl_FragCoord.xy)-.5;
  float sky,depth,wind=0.;
  vec2 drift=vec2(u+.013*eye.x,v);
  float mist=veil(drift*vec2(9.,18.)+51.34);
  float strands=noise(drift*vec2(494.,2.8)+71.);
  float vlt=clamp(realm,0.,1.),ridge=max(0.,realm-1.);
   sky=.024+.24*exp(-sq((v-.07)*3.1))+.34*exp(-sq((u-.12)*4.2)-sq((v-.53)*2.5));
   sky+=.43*exp(-sq((abs(u)-.17)*8.)-sq((v+.013)*9.));
   depth=.019;
  if(vlt>0.){
   float ray=(u-.38*v)*9.;
   float inner=.027+.36*exp(-sq(u*6.)-sq((v-.14)*3.))+.26*exp(-sq(v*5.6));
   sky=mix(sky,inner+.14*exp(-sq(ray))+.42*exp(-sq((v-.59)*3.)),vlt);depth=mix(depth,.025,vlt);
   wind=.101*exp(-sq(ray))+.078*exp(-sq(ray+1.64));
   wind*=vlt*(1.-ridge)*(.37+.25*noise(vec2(ray*8.,4.))+.74*noise(vec2(ray*3.,1.)));
  }
  if(ridge>0.){
   sky=mix(sky,.021+.64*exp(-sq((v-.23+u*.38)*4.2))+.1*exp(-sq((u+.19)*5.)),ridge);depth=mix(depth,.009,ridge);
  }
  sky*=.87+.19*mist+.055*strands;
  float a=sky;
  if(style.x>=0.){
   float kind=style.x;float lit=style.y;float salt=style.z;float ink=style.w;
   vec2 units=max(fwidth(local),vec2(.0000001));
   vec2 near=min(local,1.-local)/units;
   float px=min(near.x,near.y)/paper;
   float worn=texture(plate,uv*vec2(.157,.078)+salt).r;
   float grain=texture(plate,(uv+salt)*.061).r;
   float cut=texture(plate,uv*vec2(.024,.0062)+salt).r;
   float flake=noise(uv*vec2(8.,.55)+salt*31.5);
   float face=noise(uv*vec2(2.,.17)+salt*11.);
   float chips=pow(max(0.,worn*1.56+grain*.54+cut*.33-.17),1.5);
   float rim=1.-smoothstep(.0,.7+.71*flake,px);
   float glow=exp(-px*.32)*.3+exp(-px*.05)*.12;
   float etch=(.33*grain+.71*worn+.22*cut+.28*chips);
   float pencil=(.17+etch*1.8+.59*flake+face*.25);
   float falloff=.29+.71*exp(-D*.016);
   float streak=pow(noise(vec2(uv.x*51.,uv.y*1.3)+salt*43.),3.);
   a=lit*(.22+face*.31+.16*flake+etch)+etch*min(.34,.105+lit)*falloff;
   a+=ink*falloff*(rim*pencil+.77*glow*(.21+4.3*etch+.26*flake+1.18*streak));
   if(kind==0.||kind==2.)a+=lit*(.92*streak+.24*face)*smoothstep(.09,2.,uv.y);
   if(kind==1.){
    // Striations catch light on the tread, and vanish under the step above it.
    a+=max(0.,.072+lit*.8)*(.21*flake+grain*.4+etch)*falloff;
    a*=.65+.35*smoothstep(.0,.12,local.y);
   }else if(kind==2.){
    float width=max(fwidth(row),.000001);
    a*=.7+.3*texture(pages,vec2(row*151680./151808.,.5)).r;
    float seam=abs(fract(row*151680./32768.+.48)-.5);
    a+=.36*(1.-smoothstep(.0,5.*width,seam))*pencil;
    for(int i=0;i<rowCount;i++){
      float delta=abs(row-rows[i])/width;
      if(delta<3.)a+=.52*exp(-sq(delta));
    }
    if(latest>=0.)a+=.94*exp(-sq((row-latest)/(width*1.65)));
   }
   float fog=1.-exp(-depth*max(D-6.,0.));
   fog*=.86+.1*mist;
   fog*=smoothstep(3.,30.,D);
   a=mix(a,sky,fog)+wind*smoothstep(6.,29.,D);
   a*=1.-ridge*.69*smoothstep(8.,112.,-world.y);
   if(frontier>1.&&frontier<49.&&world.y<6.4)a+=.57*exp(-sq((world.z-frontier)*1.33))*(rim+.27);
   if(max(imprint.x,imprint.y)>0.)a+=relief(px,grain,face)*(1.-fog*.52)*smoothstep(.20,.39,s.y)*(1.-smoothstep(.84,.96,s.y));
  }
  float vignette=1.-.68*pow(length((s-.5)*vec2(1.07,1.18)),2.);
  a*=vignette;
  a*=.34+.66*smoothstep(0.,.15,s.y);
  if(style.x>=0.&&style.w<.13)a*=.55;
  if(style.x>=0.&&style.w>2.)a+=.24;
  a+=.054*dust*min(1.,a*12.+.1);
  color=vec4(vec3(clamp(a,0.,1.)),1.);
 }`,
  );
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = (k) => gl.getUniformLocation(program, k);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, printBlock());
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.uniform1i(loc('pages'), 1);
  function attributes(items, stride) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    let i = 0;
    for (const [key, n] of Object.entries(items)) {
      const a = gl.getAttribLocation(program, key);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, n, gl.FLOAT, false, 4 * stride, 4 * i);
      gl.vertexAttribDivisor(a, 1);
      i += n;
    }
  }
  attributes({ base: 3, dim: 3, spin: 2, pigment: 3 }, 11);
  const geometry = blocks.flatMap(({ x, y, z, w, h, d, c, s, kind, tone, ink }) => [
    x,
    y,
    z,
    w,
    h,
    d,
    c,
    s,
    kind,
    tone,
    ink,
  ]);
  geometry.push(0, 0, 0, 1, 1, 1, 1, 0, -1, 0, 0); // sky, behind all six faces
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geometry), gl.STATIC_DRAW);
  attributes({ marks: 4, measures: 2 }, 6);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  return {
    shelve(pages) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, pages.length, 1, 0, gl.RED, gl.UNSIGNED_BYTE, pages);
    },
    draw(cam, frontier, marks, rows, latest, times) {
      const { width: w, height: h } = canvas;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(loc('screen'), w, h);
      gl.uniform1f(loc('paper'), w / canvas.clientWidth);
      gl.bufferData(gl.ARRAY_BUFFER, marks, gl.DYNAMIC_DRAW);
      gl.uniform1i(loc('rowCount'), rows.length);
      gl.uniform1f(loc('latest'), latest);
      if (rows.length) gl.uniform1fv(loc('rows[0]'), rows);
      gl.uniform2fv(loc('phases'), times);
      gl.uniform1f(loc('realm'), cam.realm);
      gl.uniform3fv(loc('eye'), cam.at);
      gl.uniform1f(loc('frontier'), frontier);
      gl.uniform2f(loc('turn'), Math.cos(cam.turn), Math.sin(cam.turn));
      gl.uniform4f(loc('lens'), (cam.f * 2 * h) / w, cam.f * 2, Math.cos(cam.pitch), 1 - cam.h * 2);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, blocks.length + 1);
    },
  };
}
