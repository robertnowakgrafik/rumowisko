// Materiały z tablicy tekstur, niebo, odbicie w kałużach, okluzja, bloom, gradacja.
import * as THREE from '../lib/three.module.js';
import { L } from './util.js';
import { GRID } from './sim.js';
export const SUN = new THREE.Vector3(-.24, .743, .625).normalize();
export const SUNCOL = new THREE.Color(1, .89, .74);
const NAMES = ['stone', 'brick', 'concrete', 'broken', 'parquet', 'plaster', 'blocks', 'rubble', 'asphalt', 'pavers', 'cobble', 'worn'];
const SCALE = [.36, .42, .33, .8, .75, .5, .5, .42, .26, .42, .5, .33, 1, 1, 1];

const img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Nie wczytano ' + u)); i.src = u; });
export async function loadTextures(size, sign, prog) {
  const n = 15, D = new Uint8Array(size * size * 4 * n), N = new Uint8Array(size * size * 4 * n), cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d', { willReadFrequently: true }); let done = 0;
  const put = (im, A, l) => { c.save(); c.translate(0, size); c.scale(1, -1); c.drawImage(im, 0, 0, size, size); c.restore(); A.set(c.getImageData(0, 0, size, size).data, l * size * size * 4); };
  await Promise.all(NAMES.map(async (k, i) => { const [d, m] = await Promise.all([img(`tex/${k}_d.jpg`), img(`tex/${k}_n.jpg`)]); put(d, D, i); put(m, N, i); prog && prog(++done / 13); }));
  D.fill(255, L.flat * size * size * 4, (L.flat + 1) * size * size * 4);
  for (const l of [L.flat, L.sign, L.sign2]) for (let i = l * size * size * 4; i < (l + 1) * size * size * 4; i += 4) { N[i] = 128; N[i + 1] = 128; N[i + 2] = 255; N[i + 3] = 255; }
  put(sign[0], D, L.sign); put(sign[1], D, L.sign2);
  const mk = (A, srgb) => { const t = new THREE.DataArrayTexture(A, size, size, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; };
  const sky = await img('tex/sky.jpg'); const st = new THREE.Texture(sky); st.wrapS = THREE.RepeatWrapping; st.minFilter = THREE.LinearFilter; st.generateMipmaps = false; st.needsUpdate = true; prog && prog(1);
  return { diff: mk(D, true), norm: mk(N, false), sky: st };
}

const QROT = `vec3 qr(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`;
const PIECE_V = `
attribute float aPiece; uniform highp sampler2D tPiece;
${QROT}
void pieceGet(out vec4 a, out vec4 b, out vec4 c){ int i=int(aPiece+.5); ivec2 p=ivec2((i%256)*3, i/256); a=texelFetch(tPiece,p,0); b=texelFetch(tPiece,p+ivec2(1,0),0); c=texelFetch(tPiece,p+ivec2(2,0),0); }`;
const NOISE = `float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y);} float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);} float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+7.)*.3+vn(p*4.3+3.)*.2; }`;

export function makeMaterials(tex, sim, quality) {
  const T = new THREE.DataTexture(sim.tex, 768, sim.tex.length / 4 / 768, THREE.RGBAFormat, THREE.FloatType); T.minFilter = T.magFilter = THREE.NearestFilter; T.needsUpdate = true;
  const G = quality.scorch || 128, scorch = new Uint8Array(G * G * 4), SC = new THREE.DataTexture(scorch, G, G, THREE.RGBAFormat); SC.minFilter = SC.magFilter = THREE.LinearFilter; SC.needsUpdate = true;
  const crT = new Uint8Array(GRID.n * GRID.n * 4), CR = new THREE.DataTexture(crT, GRID.n, GRID.n, THREE.RGBAFormat); CR.minFilter = CR.magFilter = THREE.LinearFilter; CR.needsUpdate = true;
  const U = { tCr: { value: CR }, uLA: { value: new THREE.Vector4(0, 0, 0, 0) }, uLB: { value: new THREE.Vector3() }, tPiece: { value: T }, tD: { value: tex.diff }, tN: { value: tex.norm }, tSc: { value: SC }, tMask: { value: null }, tRef: { value: null }, uRefM: { value: new THREE.Matrix4() }, uRefOn: { value: 0 }, uScale: { value: SCALE }, uT: { value: 0 } };
  const patch = (mat, ground) => {
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${PIECE_V}
attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aUv;
varying vec4 vCol; varying vec4 vMat; varying vec2 vUvS; varying vec3 vRest; varying vec3 vNr; varying vec3 vSt; varying vec3 vWp; varying vec3 vNw; varying vec3 vTv; varying vec3 vBv; varying vec4 vRefC; uniform mat4 uRefM;`)
        .replace('#include <beginnormal_vertex>', `vec4 pa,pb,pc; pieceGet(pa,pb,pc); vec3 objectNormal=qr(pb,normal); vNr=normal; vec3 an=abs(normal); vec3 tt=an.y>max(an.x,an.z)?vec3(1,0,0):(an.x>an.z?vec3(0,0,1):vec3(1,0,0)); vec3 bb=an.y>max(an.x,an.z)?vec3(0,0,1):vec3(0,1,0); vTv=normalize((modelViewMatrix*vec4(qr(pb,tt),0.)).xyz); vBv=normalize((modelViewMatrix*vec4(qr(pb,bb),0.)).xyz);`)
        .replace('#include <begin_vertex>', `vec3 transformed=pa.xyz+qr(pb,position-pc.xyz); vRest=position; vCol=aCol; vMat=vec4(aMat.x,aMat.y/200.,aMat.z/255.,aMat.w); vUvS=aUv; { float sw=max(pa.w,0.); vSt=vec3(floor(sw+.002),pc.w,max(0.,sw-floor(sw+.002))); } vWp=(modelMatrix*vec4(transformed,1.)).xyz; vNw=normalize(mat3(modelMatrix)*objectNormal); vRefC=uRefM*vec4(vWp,1.);`)
        .replace('#include <project_vertex>', `#include <project_vertex>\n if(pa.w<-.5) gl_Position=vec4(2.,2.,2.,0.);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
precision highp sampler2DArray; uniform sampler2DArray tD; uniform sampler2DArray tN; uniform sampler2D tSc; uniform sampler2D tCr; uniform vec4 uLA; uniform vec3 uLB; uniform float uScale[15]; ${ground ? 'uniform sampler2D tMask; uniform sampler2D tRef; uniform float uRefOn;' : ''}
varying vec4 vCol; varying vec4 vMat; varying vec2 vUvS; varying vec3 vRest; varying vec3 vNr; varying vec3 vSt; varying vec3 vWp; varying vec3 vNw; varying vec3 vTv; varying vec3 vBv; varying vec4 vRefC;
${NOISE}
vec3 hotc(float h){ return vec3(1.,.16,.02)*h*h*5.+vec3(1.,.55,.16)*pow(h,5.)*9.; }
vec4 voro(vec2 p){ vec2 n=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),q=n+g,o=vec2(h21(q+.17),h21(q+7.31)),r=g+o-f; float d=dot(r,r); if(d<a){ b=a; a=d; id=q; } else if(d<b) b=d; } return vec4(sqrt(b)-sqrt(a),h21(id+3.3),h21(id+9.1),sqrt(a)); }
float gAo, gWet, gInside; vec3 gN; float gR; vec3 gEm;`)
        .replace('#include <map_fragment>', `
int ly=int(vMat.x+.5); vec3 an=abs(vNr); vec2 pl=an.y>max(an.x,an.z)?vRest.xz:(an.x>an.z?vRest.zy:vRest.xy); if(ly==7) pl=vRest.xz; vec2 uvq=ly>=13?vUvS:pl*uScale[ly];
vec4 dx=texture(tD,vec3(uvq,float(ly))); vec3 nx=texture(tN,vec3(uvq,float(ly))).xyz; vec3 alb=dx.rgb*vCol.rgb; gWet=0.; gEm=vec3(0.);
float mac=fb(pl*.35+float(ly)*3.7); if(ly<12){ alb*=mix(.8,1.16,mac); alb*=mix(1.,.86,smoothstep(.55,.9,fb(pl*vec2(2.2,.35)+11.))*step(an.y,.5)); }
if(ly<12&&an.y<.5&&vWp.y>.1){ float gd=(1.-smoothstep(.1,2.2,vRest.y))*(.5+.7*fb(pl*1.3+2.)); alb*=1.-.42*gd*(1.-vSt.x); }
gR=clamp(vMat.y*mix(nx.z,1.,ly==4?0.:.25),.04,1.); if(ly==4) gR=.42; if(ly>=12) gR=vMat.y;
nx.xy=(nx.xy*2.-1.)*(ly==0?.8:1.1);
if(vMat.w>254.){ float jv=abs(fract(vRest.y/.46)-.5)*.46; float j=1.-smoothstep(.008,.02,.23-jv); alb*=1.-.55*j; nx.y+=(fract(vRest.y/.46)>.5?-1.:1.)*(1.-smoothstep(.012,.035,.23-jv))*.8; }
float dm=vSt.y; if(dm>.01&&ly<12){ float k=smoothstep(1.12-dm*.95,1.2-dm*.95,fb(pl*1.6)*.75+vn(pl*7.)*.3); if(k>.01&&ly!=3&&ly!=4){ vec2 u2=pl*uScale[1]; vec3 b=ly==5||ly==0?texture(tD,vec3(u2,1.)).rgb*vec3(.72,.6,.55):texture(tD,vec3(pl*.8,3.)).rgb*.62; alb=mix(alb,b,k*step(an.y,.5)); } float so=dm*(.55+.6*fb(pl*.9+4.)); alb*=mix(vec3(1.),vec3(.2,.18,.17),clamp(so,0.,.86)); }
gAo=mix(vCol.a,1.,vSt.x*.75); gInside=(1.-smoothstep(.36,.62,vCol.a))*(1.-vSt.x);
vec2 su=vWp.xz/${(GRID.n * GRID.cell).toFixed(2)}+.5; vec4 sc=texture2D(tSc,su); vec4 crt=texture2D(tCr,su); float dep=crt.r*2.6-.4; float upn=smoothstep(.4,.9,vNw.y);
${ground ? `if(dep>.045+.1*vn(vWp.xz*4.6)) discard; float ck=smoothstep(.06,.5,crt.g); vec2 vtilt=vec2(0.); if(ck>.01){ vec4 vo=voro(vWp.xz*(ly==9?1.7:1.35)+fb(vWp.xz*2.)*.5); vec4 v2=voro(vWp.xz*3.9+4.); float e=(1.-smoothstep(.0,.035+.05*ck,vo.x))*ck; e=max(e,(1.-smoothstep(0.,.07,v2.x))*smoothstep(.45,.95,crt.g)); alb*=1.-.86*e; alb*=mix(1.,.72+.5*vo.y,ck); vtilt=(vo.yz-.5)*ck*.55; gR=mix(gR,1.,ck*.7); }` : ''}
${ground ? `
vec4 mk=texture2D(tMask,vWp.xz/96.+.5); float road=step(vWp.y,.07); 
if(ly==8){ float cr=mk.b; alb*=mix(1.,.62,cr); float wear=fb(vWp.xz*3.1); float pt=mk.r*smoothstep(.25,.5,wear+.18); alb=mix(alb,vec3(.50,.49,.455)*mix(.7,1.,mac),pt*.86); gR=mix(gR,.72,pt); }
float pud=mk.g; float pw=smoothstep(.46,.62,pud+(fb(vWp.xz*1.7)-.5)*.35)*(1.-sc.g*.9); float damp=smoothstep(.2,.55,pud+(mac-.5)*.3);
alb*=mix(1.,.62,damp); gR=mix(gR,gR*.62,damp); gWet=pw*road*(1.-ck); alb*=mix(1.,.5,gWet); gR=mix(gR,.035,gWet); nx.xy*=1.-.96*gWet; nx.xy+=vtilt;` : ''}
alb=mix(alb,alb*vec3(.16,.15,.145),sc.r*upn*.92); alb=mix(alb,vec3(.36,.325,.28)*(.7+.55*mac),clamp(sc.g*upn*.8+sc.g*.12,0.,.8)*(ly==7?0.:1.)); if(ly==7){ float hp=smoothstep(.015,.12,crt.b); vec2 ep=vWp.xz+vec2(vWp.y*.9,vWp.y*-.7); float n1=fb(ep*1.9); vec3 er=mix(vec3(.050,.032,.020),vec3(.098,.068,.043),n1)*(.6+.8*vn(ep*9.)); vec3 gv=vec3(.085,.080,.072)*(.45+1.1*vn(ep*13.)); vec3 asf=vec3(.034,.034,.037)*(.6+.8*vn(ep*8.)); float dn=dep+(n1-.5)*.12; vec3 lay=mix(asf,mix(gv,er,smoothstep(.22,.36,dn)),smoothstep(.10,.15,dn)); lay=mix(lay,mix(er*1.15,asf*1.4,step(.62,vn(vWp.xz*3.7))),(1.-smoothstep(-.05,-.005,dep))); vec3 ea=lay*(.75+.5*dot(dx.rgb,vec3(.5))); gAo*=1.-.45*smoothstep(.1,1.4,dep); vec3 rb=alb*mix(vec3(.62,.6,.58),vec3(.95,.72,.62),smoothstep(.45,.75,fb(vWp.xz*.8+vWp.y))); alb=mix(ea,rb,hp); gAo*=mix(1.,.55+.6*fb(vWp.xz*2.3),hp); } gR=mix(gR,1.,max(sc.r,sc.g)*upn*.8);
if(vMat.w>.5&&vMat.w<254.) gEm=(ly>=13?alb*alb*2.2:vec3(1.,.55,.22)*.55)*vMat.w/60.;
gEm+=alb*vec3(1.,.55,.27)*.42*gInside;
if(vSt.z>.01){ float hn=clamp(vSt.z*1.2-.12-1.05*fb(pl*2.3+1.7),0.,1.); gEm+=hotc(hn)*(ly>=12?.3:.75); alb*=1.-.7*vSt.z; }
if(uLA.w>.01){ vec3 ab=uLB-uLA.xyz; float tt=clamp(dot(vWp-uLA.xyz,ab)/dot(ab,ab),0.,1.); float ld=length(vWp-uLA.xyz-ab*tt); float gl=exp(-ld*ld*22.)*(.7+.6*vn(pl*14.+uLA.w*3.)); gEm+=hotc(clamp(gl,0.,1.))*1.3*smoothstep(1.5,3.,tt*length(ab))+vec3(1.,.06,.02)*exp(-ld*2.6)*.35; }
diffuseColor.rgb=alb;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vMat.z;')
        .replace('#include <normal_fragment_maps>', `if(ly<12||vMat.w>254.) normal=normalize(normal+faceDirection*(normalize(vTv)*nx.x+normalize(vBv)*nx.y));`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=gEm;')
        .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse*=gAo; reflectedLight.indirectSpecular*=gAo*mix(1.,.35,gInside);
${ground ? `if(gWet>.01){ vec3 vv=normalize(vViewPosition); float fr=.02+.98*pow(clamp(1.-dot(vv,normal),0.,1.),5.); if(uRefOn>.5){ vec2 ru=vRefC.xy/vRefC.w; vec2 wob=(vec2(vn(vWp.xz*6.),vn(vWp.xz*6.+9.))-.5)*.004; vec3 rf=texture2D(tRef,ru+wob).rgb; reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,rf*min(1.,fr*1.5+.05),gWet);} }` : ''}`);
    };
    mat.customProgramCacheKey = () => 'arr' + (ground ? 'G' : 'P'); return mat;
  };
  const std = () => new THREE.MeshStandardMaterial({ color: 0xffffff, envMapIntensity: 1 });
  const piece = patch(std(), false), ground = patch(std(), true);
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); depth.onBeforeCompile = s => { s.uniforms.tPiece = U.tPiece; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + PIECE_V).replace('#include <begin_vertex>', 'vec4 pa,pb,pc; pieceGet(pa,pb,pc); vec3 transformed=pa.xyz+qr(pb,position-pc.xyz);').replace('#include <project_vertex>', '#include <project_vertex>\n if(pa.w<-.5) gl_Position=vec4(2.,2.,2.,0.);'); };
  return { U, T, SC, scorch, G, piece, ground, depth, CR, crT };
}
export function geoMesh(geo, mats, ground) {
  const g = new THREE.BufferGeometry(), n = geo.v; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(geo.p), 3));
  const N = new Int8Array(n * 4), C = new Uint8Array(n * 4), M = new Uint8Array(geo.m);
  const CF = new Float32Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) N[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, geo.n[i * 3 + k])) * 127); for (let k = 0; k < 4; k++) CF[i * 4 + k] = geo.c[i * 4 + k]; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(CF, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 4)); g.setAttribute('aUv', new THREE.BufferAttribute(new Float32Array(geo.uv), 2)); g.setAttribute('aPiece', new THREE.BufferAttribute(new Uint16Array(geo.id), 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(geo.idx), 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); const m = new THREE.Mesh(g, ground ? mats.ground : mats.piece); m.customDepthMaterial = mats.depth; m.castShadow = !ground; m.receiveShadow = true; m.frustumCulled = false; return m;
}

// Niebo ze zdjęcia HDRI (zakodowane 8-bitowo) obrócone tak, by słońce zgadzało się ze światłem
const SKYF = `uniform sampler2D tSky; uniform float uRot; uniform float uMaxL; vec3 skyc(vec3 d){ float u=atan(d.z,d.x)/6.2831853+.5+uRot; float v=1.-(1.5707963-asin(clamp(d.y,-1.,1.)))/3.1415927; float y=(1.-v)*2048./1088.; vec3 c=pow(textureLod(tSky,vec2(u,1.-min(y,.995)),0.).rgb,vec3(2.2)); c=c/max(vec3(.04),1.-c); return min(c,vec3(uMaxL)); }`;
export function makeSky(tex) {
  const su = .59497, want = Math.atan2(SUN.z, SUN.x) / (2 * Math.PI) + .5, rot = su - want, u = { tSky: { value: tex.sky }, uRot: { value: rot }, uMaxL: { value: 14 }, uEnv: { value: 0 } };
  const m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, depthTest: false, toneMapped: false, vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`, fragmentShader: `varying vec3 vD; uniform float uEnv; ${SKYF} void main(){ vec3 d=normalize(vD); vec3 c=skyc(d); c=mix(vec3(dot(c,vec3(.3,.55,.15))),c,.82)*1.12; if(uEnv>.5){ if(d.y<.0) c=mix(vec3(.42,.39,.36)*.62,vec3(.5,.5,.52),smoothstep(-.25,0.,d.y)); float b=1.-smoothstep(.12,.30,d.y+.05*sin(atan(d.z,d.x)*9.)+.04*sin(atan(d.z,d.x)*23.)); c=mix(c,vec3(.40,.36,.32)*.8,b*.75); } gl_FragColor=vec4(c,1.); }` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), m); mesh.frustumCulled = false; mesh.renderOrder = -10; return { mesh, u };
}
export function makeEnv(renderer, sky) { const s = new THREE.Scene(); s.add(sky.mesh); sky.u.uEnv.value = 1; sky.u.uMaxL.value = 5; const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, 0, .1, 100); sky.u.uEnv.value = 0; sky.u.uMaxL.value = 14; s.remove(sky.mesh); p.dispose(); return rt.texture; }

const FS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.sc.add(this.tri);
    const M = (u, f, d = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FS, fragmentShader: `varying vec2 vUv; ${f}`, depthTest: false, depthWrite: false, toneMapped: false, defines: d }); const v = x => ({ value: x });
    const VP = `uniform highp sampler2D tDep; uniform mat4 uIP; uniform vec2 uNF; float lin(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); } vec3 vp(vec2 u){ float d=texture2D(tDep,u).r; float z=lin(d); vec4 p=uIP*vec4(u*2.-1.,1.,1.); return p.xyz/p.z*-z; }`;
    this.base = { tDep: v(null), uIP: v(new THREE.Matrix4()), uNF: v(new THREE.Vector2(.08, 600)) };
    this.ao = M({ ...this.base, uPx: v(new THREE.Vector2()), uP: v(1), uF: v(0) }, `${VP} uniform vec2 uPx; uniform float uP; uniform float uF; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ vec3 p=vp(vUv); if(-p.z>90.){ gl_FragColor=vec4(1.); return; } vec3 a=vp(vUv+vec2(uPx.x,0.))-p,b=p-vp(vUv-vec2(uPx.x,0.)),c=vp(vUv+vec2(0.,uPx.y))-p,d=p-vp(vUv-vec2(0.,uPx.y)); vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d));
float R=1.25, o=0., rot=ign(gl_FragCoord.xy)*6.2832; float rp=min(uP*R/-p.z,.16); for(int i=0;i<NS;i++){ float k=(float(i)+.5)/float(NS); float an=rot+float(i)*2.39996; vec2 u=vUv+vec2(cos(an),sin(an)*uPx.y/uPx.x)*rp*k; vec3 s=vp(u)-p; float l=length(s); o+=max(0.,dot(n,s/max(l,.001))-.09)*(1.-smoothstep(R*.25,R*1.6,l)); } gl_FragColor=vec4(vec3(clamp(1.-o/float(NS)*2.1,0.,1.)),1.); }`, { NS: q.ao || 6 });
    this.blur = M({ ...this.base, tA: v(null), uD: v(new THREE.Vector2()) }, `${VP} uniform sampler2D tA; uniform vec2 uD; void main(){ float z=lin(texture2D(tDep,vUv).r),s=0.,w=0.; for(int i=-3;i<=3;i++){ vec2 u=vUv+uD*float(i); float zz=lin(texture2D(tDep,u).r); float k=exp(-abs(z-zz)*6./max(1.,z*.15))*(1.-abs(float(i))*.18); s+=texture2D(tA,u).r*k; w+=k; } gl_FragColor=vec4(vec3(s/w),1.); }`);
    this.comp = M({ ...this.base, tC: v(null), tA: v(null), tP: v(null), uAo: v(1), uInv: v(new THREE.Matrix4()), uSun: v(SUN), uCam: v(new THREE.Vector3()), uHaze: v(0) }, `${VP} uniform sampler2D tC,tA,tP; uniform float uAo,uHaze; uniform mat4 uInv; uniform vec3 uSun,uCam;
void main(){ vec3 c=texture2D(tC,vUv).rgb; float d=texture2D(tDep,vUv).r; vec3 p=vp(vUv); if(d<.99999){ float a=mix(1.,texture2D(tA,vUv).r,uAo); float l=dot(c,vec3(.3,.6,.1)); c*=mix(a,1.,smoothstep(1.2,5.,l)*.6); }
vec3 wd=normalize((uInv*vec4(normalize(p),0.)).xyz); float z=d<.99999?length(p):0.; float hy=uCam.y+wd.y*z*.5; float f=1.-exp(-max(0.,z-6.)*(.0042+uHaze*.012)*exp(-max(hy,0.)*.016)); float sg=pow(max(dot(wd,uSun),0.),6.); vec3 fc=mix(vec3(.50,.56,.66),vec3(.95,.82,.64),sg*.7+uHaze*.35)*.95; c=mix(c,fc,f);
vec4 P=texture2D(tP,vUv); c=c*(1.-P.a)+P.rgb; if(!(c.x<1e4)) c=vec3(0.); gl_FragColor=vec4(max(c,0.),1.); }`);
    this.down = M({ tC: v(null), uPx: v(new THREE.Vector2()), uTh: v(0) }, `uniform sampler2D tC; uniform vec2 uPx; uniform float uTh; vec3 s(vec2 o){ vec3 c=min(texture2D(tC,vUv+o*uPx).rgb,vec3(40.)); if(uTh>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-uTh)/max(l,.001);} return c; } void main(){ vec3 c=s(vec2(0))*.25+(s(vec2(1,1))+s(vec2(-1,1))+s(vec2(1,-1))+s(vec2(-1,-1)))*.125+(s(vec2(2,0))+s(vec2(-2,0))+s(vec2(0,2))+s(vec2(0,-2)))*.0625; gl_FragColor=vec4(c,1.); }`);
    this.up = M({ tC: v(null), tB: v(null), uPx: v(new THREE.Vector2()) }, `uniform sampler2D tC,tB; uniform vec2 uPx; void main(){ vec3 c=vec3(0.); for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) c+=texture2D(tC,vUv+vec2(x,y)*uPx).rgb*(x==0?2.:1.)*(y==0?2.:1.); gl_FragColor=vec4(c/16.*.85+texture2D(tB,vUv).rgb,1.); }`);
    this.fin = M({ tC: v(null), tB: v(null), uT: v(0), uExp: v(1), uFlash: v(0), uShake: v(0), uHurt: v(0), uRep: v(0) }, `uniform sampler2D tC,tB; uniform float uT,uExp,uFlash,uShake,uRep; 
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 q=vUv-.5; float ab=uShake*.004; vec3 c=vec3(texture2D(tC,vUv+q*ab).r,texture2D(tC,vUv).g,texture2D(tC,vUv-q*ab).b); vec3 b=texture2D(tB,vUv).rgb; c+=b*.09; c+=vec3(1.,.78,.5)*uFlash; c*=uExp; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.97); c=aces(c*.72); l=dot(c,vec3(.2126,.7152,.0722)); c+=mix(vec3(-.004,.002,.014),vec3(.016,.006,-.012),smoothstep(.1,.7,l)); c=mix(c,c*c*(3.-2.*c),.22); c*=1.-dot(q,q)*.42; if(uRep>.5){ c*=.94+.06*sin(vUv.y*900.); } c=pow(clamp(c,0.,1.),vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*91.,vec2(12.9898,78.233)))*43758.5453)-.5)*.022; gl_FragColor=vec4(c,1.); }`);
    this.fxaa = M({ tC: v(null), uPx: v(new THREE.Vector2()) }, `uniform sampler2D tC; uniform vec2 uPx; float l(vec3 c){ return dot(c,vec3(.299,.587,.114)); } void main(){ vec3 m=texture2D(tC,vUv).rgb; float a=l(texture2D(tC,vUv+vec2(-1,-1)*uPx).rgb),b=l(texture2D(tC,vUv+vec2(1,-1)*uPx).rgb),c=l(texture2D(tC,vUv+vec2(-1,1)*uPx).rgb),d=l(texture2D(tC,vUv+vec2(1,1)*uPx).rgb),e=l(m); float mn=min(e,min(min(a,b),min(c,d))),mx=max(e,max(max(a,b),max(c,d))); vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float rd=max((a+b+c+d)*.03125,.0078125),rc=1./(min(abs(D.x),abs(D.y))+rd); D=clamp(D*rc,-8.,8.)*uPx; vec3 A=.5*(texture2D(tC,vUv+D*(1./3.-.5)).rgb+texture2D(tC,vUv+D*(2./3.-.5)).rgb),B=A*.5+.25*(texture2D(tC,vUv-D*.5).rgb+texture2D(tC,vUv+D*.5).rgb); float lb=l(B); vec3 o=(lb<mn||lb>mx)?A:B; vec3 n=texture2D(tC,vUv+vec2(uPx.x,0.)).rgb+texture2D(tC,vUv-vec2(uPx.x,0.)).rgb+texture2D(tC,vUv+vec2(0.,uPx.y)).rgb+texture2D(tC,vUv-vec2(0.,uPx.y)).rgb; o+=(o-n*.25)*.22; gl_FragColor=vec4(o,1.); }`);
  }
  size(w, h) {
    for (const k of ['A', 'B', 'P', 'C', 'S', 'L', 'R'] ) this[k] && this[k].dispose(); (this.mip || []).forEach(m => { m.d.dispose(); m.u.dispose(); });
    const H = THREE.HalfFloatType, rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w | 0), Math.max(2, h | 0), { type: H, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
    this.w = w; this.h = h; const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.S = rt(w, h, { depthBuffer: true, depthTexture: dt, samples: this.q.msaa }); this.A = rt(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.B = this.A.clone(); this.P = rt(w * this.q.pscale, h * this.q.pscale); this.C = rt(w, h, { depthBuffer: true }); this.L = rt(w, h, { type: THREE.UnsignedByteType }); if (this.q.refl) this.R = rt(w * this.q.refl, h * this.q.refl, { depthBuffer: true });
    this.mip = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 6 && b > 6; i++) { this.mip.push({ d: rt(a, b), u: rt(a, b) }); a >>= 1; b >>= 1; }
  }
  pass(m, t, clear) { this.tri.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  mirror(scene, cam, hide, mats, sun) { // odbicie lustrzane jezdni
    if (!this.R || !this.q.refl) return; const v = this.vc || (this.vc = new THREE.PerspectiveCamera()), wp = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld); if (wp.y < .1) return; const dir = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld), up = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld);
    v.position.set(wp.x, -wp.y, wp.z); v.up.set(up.x, -up.y, up.z); v.lookAt(wp.x + dir.x, -wp.y - dir.y, wp.z + dir.z); v.near = cam.near; v.far = cam.far; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    // tekstura w układzie kamery lustrzanej
    const m = mats.U.uRefM.value; m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    const pl = new THREE.Plane(new THREE.Vector3(0, 1, 0), .02).applyMatrix4(v.matrixWorldInverse), cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), P = v.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cp.multiplyScalar(2 / cp.dot(q)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1; P[14] = cp.w;
    for (const h of hide) h.visible = false; const au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false; mats.U.uRefOn.value = 0; this.r.setRenderTarget(this.R); this.r.clear(); this.r.render(scene, v); this.r.shadowMap.autoUpdate = au; for (const h of hide) h.visible = true; mats.U.tRef.value = this.R.texture; mats.U.uRefOn.value = 1;
  }
  frame(scene, cam, fx, vm, vcam, o) {
    const r = this.r, b = this.base; r.setRenderTarget(this.S); r.clear(); r.render(scene, cam);
    b.tDep.value = this.S.depthTexture; b.uIP.value.copy(cam.projectionMatrixInverse); b.uNF.value.set(cam.near, cam.far);
    if (this.q.ao) { this.ao.uniforms.uPx.value.set(2 / this.w, 2 / this.h); this.ao.uniforms.uP.value = cam.projectionMatrix.elements[0] * .5; this.pass(this.ao, this.A); this.blur.uniforms.tA.value = this.A.texture; this.blur.uniforms.uD.value.set(2 / this.w, 0); this.pass(this.blur, this.B); this.blur.uniforms.tA.value = this.B.texture; this.blur.uniforms.uD.value.set(0, 2 / this.h); this.pass(this.blur, this.A); }
    r.setRenderTarget(this.P); r.setClearColor(0, 0); r.clear(); fx.draw(r, cam, this);
    const c = this.comp.uniforms; c.tC.value = this.S.texture; c.tA.value = this.A.texture; c.tP.value = this.P.texture; c.uAo.value = this.q.ao ? 1 : 0; c.uInv.value.copy(cam.matrixWorld); c.uCam.value.setFromMatrixPosition(cam.matrixWorld); c.uHaze.value = o.haze || 0; r.setRenderTarget(this.C); r.clear(); this.pass(this.comp, this.C);
    if (vm) { r.setRenderTarget(this.C); r.clearDepth(); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(vm, vcam); r.shadowMap.autoUpdate = au; }
    let src = this.C; const M = this.mip; for (let i = 0; i < M.length; i++) { this.down.uniforms.tC.value = src.texture; this.down.uniforms.uTh.value = i ? 0 : .9; this.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); this.pass(this.down, M[i].d); src = M[i].d; }
    let u = M[M.length - 1].d; for (let i = M.length - 2; i >= 0; i--) { this.up.uniforms.tC.value = u.texture; this.up.uniforms.tB.value = M[i].d.texture; this.up.uniforms.uPx.value.set(1 / u.width, 1 / u.height); this.pass(this.up, M[i].u); u = M[i].u; }
    const f = this.fin.uniforms; f.tC.value = this.C.texture; f.tB.value = u.texture; f.uT.value = o.t; f.uExp.value = o.exp; f.uFlash.value = o.flash || 0; f.uShake.value = o.shake || 0; f.uRep.value = o.rep ? 1 : 0; this.pass(this.fin, this.L); this.fxaa.uniforms.tC.value = this.L.texture; this.fxaa.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.pass(this.fxaa, null);
  }
}
