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
      scratch(
        x,
        y,
        h * tilt,
        h * (0.6 + r() * 0.4),
        0.3 + r() * 0.9,
        0.04 + 0.45 * Math.pow(r(), 3),
        r() * 2,
      );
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
    for (let i = 0; i < 4; i++)
      scratch(x + r() * 37, y + r() * 6, 7 + r() * 100, 0, 0.7, 0.06 + r() * 0.25, 0.78);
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
    gl.shaderSource(s, `#version 300 es\nprecision highp float;\n` + src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program, s);
  }
  shader(
    gl.VERTEX_SHADER,
    `
 in vec3 base,dim; in vec2 spin,inscription; in vec3 pigment; in vec4 marks; in vec2 measures,carve;
 flat out float memory; flat out vec3 record;
 uniform float water;uniform bool mirror;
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
  memory=carve.y;
  record=vec3(inscription,carve.x);
  vec3 center=base+vec3(0.,.5*dim.y+marks.y,0.);
  vec2 period=vec2(352.,228.);
  center.xz-=period*floor((center.xz-eye.xz)/period+.5);
  if(pigment.x==7.)center.y=water-.01;
  p*=dim;
  world=center+vec3(dot(p.xz,spin*vec2(1.,-1.)),p.y,dot(p.xz,spin.yx));
  float key=pigment.x==0.?mod(inscription.x,251.):float(gl_InstanceID+1);
  uv=local*(side<2?dim.xy:side<4?dim.zy:dim.xz);
  style=vec4(pigment.x,pigment.y*(side==5?3.3:side==2?1.56:1.),fract(key*.673+float(side)*.21),pigment.z);
  style.w=style.w*marks.z+marks.w;
  style.y+=marks.w*.061;
  if(marks.x<.5)style.y*=.65;
  imprint=vec3(measures,key);
  float scale=clamp(max(dim.x,dim.z)/3.,.64,2.);
  core=vec4(center.x,base.y+marks.y+min(dim.y*.65,7.),center.z,scale);
  vec3 a=world-eye;
  if(mirror)a.y=2.*water-world.y-eye.y;
  vec2 v=vec2(dot(a.xz,vec2(turn.x,-turn.y)),dot(a.xz,turn.yx));
  float d=v.y*lens.z+a.y*sqrt(1.-lens.z*lens.z);
  gl_Position=vec4(lens.x*v.x,d*lens.w+lens.y*a.y/lens.z,d*1.00004-.095,d);
  if(style.x<0.){
    gl_Position=vec4(2.*st,.999995,1.);
    // Continue each sight line through gaps in the masonry to the same mist bank.
    float up=(2.*st.y-lens.w)*lens.z/lens.y;
    float ahead=(1.-up*sqrt(1.-lens.z*lens.z))/lens.z;
    world=eye+100.*(vec3(turn.x,0.,-turn.y)*(2.*st.x/lens.x)+vec3(turn.y,0.,turn.x)*ahead+vec3(0.,up,0.));
  }
  if(marks.z<0.||(style.x<0.&&side!=0)||(style.x==7.&&(side!=4||mirror)))gl_Position=vec4(0.,0.,2.,1.);
 }`,
  );
  shader(
    gl.FRAGMENT_SHADER,
    `
 in vec3 world; in vec2 uv,local; flat in vec4 style;
 uniform vec3 eye; uniform vec4 lens; uniform vec2 screen;uniform float paper,realm;
 flat in vec3 imprint;flat in vec4 core;uniform vec2 phases;
 uniform sampler2D plate,pool,profiles; uniform float water,clock;uniform bool mirror;
 uniform vec3 basin;
 uniform vec4 lights[6];
 flat in float memory; flat in vec3 record; in float row;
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
 // The bank follows the water or vault floor. Keep the nearest packs in clear air.
 float haze(float d){
  if(basin.z<=0.||d<5.||mirror)return 0.;
  vec3 p=mix(eye,world,min(.8,17./length(world-eye)));
  float h=p.y-mix(eye.y-1.68,water,basin.x);
  vec2 q=vec2((p.x+.63*p.z)*.105+.024*clock,(h+.09*p.z)*.32);
  float drift=.75*tooth(q)+.25*tooth(2.2*q+3.5);
  float fog=exp(-sq((h-.38-1.25*drift)/(1.52+1.4*basin.y+.65*drift)));
  float depth=style.x==0.?smoothstep(19.,38.,d):smoothstep(5.,24.,d);
  return basin.z*depth*(.42+.45*drift)*fog;
 }
 float tide(float t){return smoothstep(.0,.30,t)*(1.-smoothstep(.33,.81,t));}
 float strata(vec2 p,float phase,float beat){
  float h=.70*tooth(p*.83)+.24*tooth(p*1.72+.67)+.06*tooth(p*4.1+2.9);
  return h*15.+.23+phase+.21*beat*sin(p.x*2.+p.y*1.3+phase*3.)+.07*tooth(p*11.);
 }
 float relief(float px,float grain,float face){
  float key=imprint.z;
  float far=smoothstep(9.,39.,length(core.xz-eye.xz));
  float height=world.y-eye.y;
  float delay=.105*(1.-far)+.22*(1.-smoothstep(-3.,12.,height));
  vec2 t=phases-delay;
  vec2 amp=vec2(tide(t.x),tide(t.y));
  float power=dot(amp,imprint.xy);
  float beat=amp.x+amp.y;
  // All faces of a column share one pressure front, expanding from inside the stone.
  vec3 offset=(world-core.xyz)/core.w;
  float radius=length(offset);
  vec2 roll=(radius-17.*(phases-.20))/1.45;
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
  if(mirror&&world.y<water)discard;
  if(style.x==7.){
    float z=length(world.xz-eye.xz);
    vec2 q=world.xz;
    float lap=noise(q*vec2(1.7,12.)+clock*.63)+.58*noise(q*vec2(6.,41.)-clock*1.3);
    float slope=(lap-.79)*min(.065,.023+z*.003);
    float refl=texture(pool,clamp(s+vec2(.19*slope,slope),vec2(.001),vec2(.999))).r;
    float white=pow(max(0.,lap-.91),3.);
    float silver=.018+refl*.82+white*(.56+refl)+.09*noise(q*vec2(4.,128.))+.033*sin(q.y*22.+lap*3.);
    color=vec4(vec3(mix(silver,.26,haze(z))*smoothstep(.01,.34,s.y)),1.);return;
  }
  vec2 pos=vec2((s.x-.5)*screen.x/screen.y,s.y-.5-.5*lens.w);
  float D=style.x<0.?900.:length(eye-world);
  float v=pos.y;float u=pos.x;
  float dust=noise(gl_FragCoord.xy)-.5;
  vec2 drift=vec2(u+.17*sin(eye.x*.0356999165),v);
  float mist=veil(drift*vec2(9.,18.)+51.34);
  float ridge=max(0.,realm-1.),depth=.029-.009*ridge;
  float a=0.,light=0.;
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
   // Bedding runs through adjacent cuts in world space. Saw marks follow the face.
   float seam=world.y+.27*sin(world.x*.55+world.z*.21)+sin(.34*world.z-.47*world.x)*.11;
   seam+=.025*grain+.033*noise(world.xz*5.2+world.y*.7);
   float bound=max(.004,fwidth(seam));
   float bed=1.-smoothstep(.0,bound*1.28+.003,abs(fract(seam*.8)-.5));
   bed*=1.-smoothstep(.04,.5,bound);
   if(kind==3.||kind==4.){
     a+=falloff*(.24*bed+.055*noise(vec2(.1,seam*48.))+.32*etch)*(.66*flake+.39*face+.26);
   }
    if(kind==6.){
      vec2 crystal=vec2(world.x+.86*world.z,world.y-.23*world.z);
      float branch=veil(crystal*vec2(.83,.35)+.3*noise(crystal*6.));
      float twist=crystal.x*.86+.47*crystal.y+3.*branch+.53*sin(crystal.y*.93);
      float line=abs(fract(twist*.19)-.5);
      float fissure=abs(fract((twist+1.9*branch-1.25*crystal.y)*.28)-.5);
      float width=clamp(fwidth(twist)*.17,.003,.036);
      float split=exp(-sq(line/(width+.003)))+exp(-line*33.)*.24;
      split+=.64*exp(-sq(fissure/width))*(1.-smoothstep(.02,.27,line));
      a+=(.55+.76*flake+.32*grain)*split*falloff;
    }
   if(kind==0.)a+=lit*(.92*streak+.24*face)*smoothstep(.09,2.,uv.y);
   if(kind==1.){
    // Striations catch light on the tread, and vanish under the step above it.
    a+=max(0.,.072+lit*.8)*(.21*flake+grain*.4+etch)*falloff;
    a*=.65+.35*smoothstep(.0,.12,local.y);
   }
   float fog=1.-exp(-depth*max(D-6.,0.));
   fog*=.86+.1*mist;
   fog*=smoothstep(3.,30.,D);
   a*=1.-fog;
   if(kind==1.&&ink>1.)a+=smoothstep(1.,1.5,ink)*(.4+.55*rim)*exp(-.5*sq((local.x-.5)*42.));
   a*=1.-ridge*.69*smoothstep(8.,112.,-world.y);
   for(int i=0;i<6;i++){
     vec3 reach=(world-lights[i].xyz)*vec3(1.,.56,1.);
     float d=dot(reach,reach);
     light+=lights[i].w/(1.+d*.047);
   }
   if(kind!=0.){
     a*=kind==1.?.96:kind==6.?.57:.73;
     a+=(.03*rim+light*(.46+etch+.36*bed+.49*rim))*falloff;
   }
   if(kind==8.){
     float lip=1.-smoothstep(.0,1.3,(1.-local.y)/(units.y*paper));
     float trace=1.-smoothstep(.0,.006+.4*bound,abs(fract(seam*.42)-.5));
     a+=(.61*lip+.26*bed+.35*trace+.12*noise(vec2(seam*41.,.5)))*(.44+etch+.58*flake)*falloff*(1.-fog);
   }
   if(kind==0.){
     float level=row+.016*(face-.5)+.006*(grain-.25);
     if(memory<1.&&level>memory){
       if(px>.85||D>33.||fract((uv.y+uv.x)*1.7)<.28)discard;
       a=(.17+.73*min(1.,ink)+.22*grain)*falloff*(1.-.65*fog);
     }else{
       // A face has 17 positions, one per weight set in catalog order.
       float slot=local.x*17.;
       float present=mod(floor(record.x/exp2(floor(slot))),2.);
       float line=abs(fract(slot)-.5+.07*(face-.5)+.03*grain);
       float selected=float(floor(slot)==record.z);
       float nib=max(.032,units.x*10.);
       float vein=present*(1.-smoothstep(.0,nib*1.9,line))*(1.-smoothstep(.21,.6,nib));
       a+=falloff*(.034+.068*bed+.085*streak+vein*(.13+.28*selected)*(.48+face+etch)+light*(.42+etch));
       // Only the two individually surveyed faces carry a signed, 24-point seam.
       if(record.y>=0.&&row>0.&&row<1.){
         float sampleX=clamp(local.x,.5/24.,23.5/24.);
         float sy=record.y/float(textureSize(profiles,0).y);
         float shift=(textureLod(profiles,vec2(sampleX,sy),0.).r*255.-128.)/127.;
         float seamY=uv.y-5.6-1.55*shift-.026*grain;
         float width=clamp(fwidth(seamY),.015,.24);
         float silver=1.-smoothstep(.0,width*1.38+.008,abs(seamY));
         a+=falloff*(.68*silver+.33*exp(-abs(seamY)*6.))*(.75+.6*face+.25*grain);
       }
       if(memory<1.)a+=exp(-abs(level-memory)*70.);
     }
   }
   if(max(imprint.x,imprint.y)>0.)a+=relief(px,grain,face)*(1.-fog*.52)*smoothstep(.20,.39,s.y)*(1.-smoothstep(.84,.96,s.y));
  }
  float vignette=1.-.68*pow(length((s-.5)*vec2(1.07,1.18)),2.);
  a*=vignette;
  a*=.34+.66*smoothstep(0.,.15,s.y);
  if(style.x>=0.&&style.w<.13)a*=.55;
  if(style.x>=0.&&style.w>2.)a+=.24;
  if(style.x>=0.)a*=1.-smoothstep(58.,84.,D);
  a=mix(a,.31*vignette,haze(D));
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
  const profiles = [];
  attributes({ base: 3, dim: 3, spin: 2, pigment: 3, inscription: 2 }, 13);
  const geometry = blocks.flatMap(({ x, y, z, w, h, d, c, s, kind, tone, ink, veins, probe }) => [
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
    veins || 0,
    probe ? profiles.push(probe.change) - 0.5 : -1,
  ]);
  geometry.push(0, 0, 0, 1, 1, 1, 1, 0, -1, 0, 0, 0, -1); // sky, behind all six faces
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geometry), gl.STATIC_DRAW);
  attributes({ marks: 4, measures: 2, carve: 2 }, 8);
  gl.enable(gl.CULL_FACE);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  const samples = Uint8Array.from(profiles.flat(), (v) => Math.round(128 + 127 * Math.sign(v) * Math.sqrt(Math.abs(v))));
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 24, profiles.length, 0, gl.RED, gl.UNSIGNED_BYTE, samples);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.uniform1i(loc('profiles'), 2);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.uniform1i(loc('pool'), 1);
  return {
    draw(cam, fraction, marks, clock, times) {
      const { width: w, height: h } = canvas;
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(loc('screen'), w, h);
      gl.uniform1f(loc('paper'), w / canvas.clientWidth);
      gl.bufferData(gl.ARRAY_BUFFER, marks, gl.DYNAMIC_DRAW);
      gl.uniform2fv(loc('phases'), times);
      gl.uniform1f(loc('realm'), cam.realm);
      gl.uniform3f(loc('basin'), cam.water, cam.vault, cam.mist);
      gl.uniform3fv(loc('eye'), cam.at);
      gl.uniform4fv(loc('lights[0]'), cam.lights);
      gl.uniform1f(loc('water'), -0.08 - fraction * 1.6);
      gl.uniform1f(loc('clock'), clock);
      gl.uniform2f(loc('turn'), Math.cos(cam.turn), Math.sin(cam.turn));
      gl.uniform4f(loc('lens'), (cam.f * 2 * h) / w, cam.f * 2, Math.cos(cam.pitch), 1 - cam.h * 2);
      if (cam.reflect) {
        const a = Math.ceil(w * 0.44),
          b = Math.ceil(h * 0.44);
        gl.viewport(0, 0, a, b);
        gl.uniform2f(loc('screen'), a, b);
        gl.uniform1i(loc('mirror'), 1);
        gl.cullFace(gl.FRONT);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, blocks.length + 1);
        gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, a, b, 0);
        gl.viewport(0, 0, w, h);
        gl.uniform2f(loc('screen'), w, h);
        gl.uniform1i(loc('mirror'), 0);
        gl.cullFace(gl.BACK);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      }
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, blocks.length + 1);
    },
  };
}
