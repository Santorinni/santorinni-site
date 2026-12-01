// Molten glass sculpture: a noise-displaced glass body refracting the page's own 12-column grid.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.querySelector('.gl');
const hero = document.querySelector('.hero');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 900px)').matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.add('no-gl'); // CSS still image takes over
}
if (!renderer) await new Promise(() => {}); // stop here quietly, no console error
renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = document.documentElement.dataset.theme === 'dark' ? 1.35 : 1.05;

const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let PAPER = css('--paper'), INK = css('--ink');
const scene = new THREE.Scene();
scene.background = new THREE.Color(PAPER);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
camera.position.set(0, 0, 6);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// --- the grid plane: drawn to match the CSS grid so glass bends the layout itself
const gridCanvas = document.createElement('canvas');
const gridTex = new THREE.CanvasTexture(gridCanvas);
gridTex.colorSpace = THREE.SRGBColorSpace;
const plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: gridTex, toneMapped: false }));
scene.add(plane);

function drawGrid(w, h) {
  const dpr = Math.min(devicePixelRatio, 2);
  gridCanvas.width = w * dpr; gridCanvas.height = h * dpr;
  const g = gridCanvas.getContext('2d');
  g.scale(dpr, dpr);
  g.fillStyle = PAPER; g.fillRect(0, 0, w, h);
  const m = Math.min(28, Math.max(16, w * 0.02)); // = CSS --m
  const cols = mobile ? 4 : 12, gap = 16, cw = (w - 2 * m - gap * (cols - 1)) / cols;
  g.fillStyle = INK; g.globalAlpha = .07;
  for (let i = 0; i < cols; i++) g.fillRect(m + i * (cw + gap), 0, cw, h);
  g.globalAlpha = .28;
  for (let i = 0; i <= cols; i++) { g.fillRect(m + i * (cw + gap) - (i ? gap : 0), 0, 1, h); }
  // baseline rows + a burgundy band and orange bars: what the glass refracts
  for (let y = 0; y < h; y += 48) g.fillRect(0, y, w, 0.5);
  g.globalAlpha = 1; g.fillRect(0, h * 0.62, w, 2);
  gridTex.needsUpdate = true;
}

// --- molten glass body
const uniforms = {
  uTime: { value: 0 }, uAmp: { value: 0.16 }, uFreq: { value: 1.25 },
  uPointer: { value: new THREE.Vector3(0, 0, 1) }, uPull: { value: 0 },
};
const material = new THREE.MeshPhysicalMaterial({
  color: '#ffd2b0', metalness: 0, roughness: 0.06,
  transmission: 1, thickness: 1.6, ior: 1.45,
  attenuationColor: '#ED4610', attenuationDistance: 0.9,
  clearcoat: 1, clearcoatRoughness: 0.08,
  iridescence: 0.35, iridescenceIOR: 1.3,
  specularColor: '#ffe2b8', envMapIntensity: 1.1,
});
// night: the glass carries its own heat so it reads molten on the wine ground
function tuneGlass() {
  const dark = document.documentElement.dataset.theme === 'dark';
  material.emissive.set(dark ? '#ED4610' : '#000000');
  material.emissiveIntensity = dark ? 0.55 : 0;
  material.color.set(dark ? '#ffb070' : '#ffd2b0');
  material.attenuationDistance = dark ? 1.6 : 0.9;
  renderer.toneMappingExposure = dark ? 1.25 : 1.05;
}
tuneGlass();
const NOISE = /* glsl */`
uniform float uTime, uAmp, uFreq, uPull; uniform vec3 uPointer;
vec3 m289(vec3 x){return x-floor(x*(1./289.))*289.;} vec4 m289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 perm(vec4 x){return m289(((x*34.)+1.)*x);} vec4 tis(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;
vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
i=m289(i);vec4 p=perm(perm(perm(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 nr=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=nr.x;p1*=nr.y;p2*=nr.z;p3*=nr.w;
vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}
vec3 melt(vec3 p){
  vec3 d=normalize(p);
  float n=snoise(p*uFreq+vec3(0.,uTime*.25,uTime*.12))*uAmp + snoise(p*uFreq*2.4-uTime*.18)*uAmp*.32;
  float pull=smoothstep(.55,1.,dot(d,uPointer))*uPull;   // glass leans toward the cursor
  return p+d*(n+pull);
}
`;
material.onBeforeCompile = shader => {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = NOISE + shader.vertexShader
    .replace('#include <beginnormal_vertex>', `
      vec3 tng=normalize(abs(normal.y)<.99?cross(normal,vec3(0.,1.,0.)):cross(normal,vec3(1.,0.,0.)));
      vec3 btn=cross(normal,tng); float e=.012;
      vec3 q0=melt(position), q1=melt(position+tng*e), q2=melt(position+btn*e);
      vec3 objectNormal=normalize(cross(q1-q0,q2-q0));`)
    .replace('#include <begin_vertex>', 'vec3 transformed=melt(position);');
};
const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(1, mobile ? 40 : 96), material);
scene.add(blob);

// warm rim lights: ochre and signal
const l1 = new THREE.PointLight('#ED4610', 18, 12); l1.position.set(-2.5, 1.5, 2.5); scene.add(l1);
const l2 = new THREE.PointLight('#B07D11', 14, 12); l2.position.set(2.8, -1.8, 1.8); scene.add(l2);

// --- layout
const home = new THREE.Vector3();
let baseScale = 1;
function resize() {
  const w = hero.clientWidth, h = hero.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  const vh = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  plane.scale.set(vh * camera.aspect, vh, 1);
  drawGrid(w, h);
  const portrait = w / h < 1;
  home.set(portrait ? 0 : vh * camera.aspect * 0.22, portrait ? vh * 0.13 : -vh * 0.02, 1.4);
  baseScale = portrait ? Math.min(0.62, vh * camera.aspect * 0.21) : Math.min(0.92, vh * 0.27);
}
addEventListener('resize', resize); resize();
addEventListener('themechange', () => {
  PAPER = css('--paper'); INK = css('--ink');
  scene.background.set(PAPER); drawGrid(hero.clientWidth, hero.clientHeight);
  tuneGlass();
  if (reduced) kick();
});

// --- input
const ptr = new THREE.Vector2(), ptrS = new THREE.Vector2();
let energy = 0, last = new THREE.Vector2();
addEventListener('pointermove', e => {
  ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  energy = Math.min(1, energy + last.distanceTo(ptr) * 1.6);
  last.copy(ptr);
}, { passive: true });

// --- loop (paused off-screen)
let visible = true, t = 0, prev = performance.now(), intro = 0, queued = false;
const kick = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { prev = performance.now(); kick(); } }).observe(hero);
const inv = new THREE.Quaternion(), dir = new THREE.Vector3();

function frame(now) {
  queued = false;
  const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  t += dt; intro = Math.min(1, intro + dt / 2.2);
  const ease = 1 - Math.pow(1 - intro, 4);
  const s = Math.min(1.2, scrollY / innerHeight); // scroll through the hero

  ptrS.lerp(ptr, 0.06); energy *= 0.95;
  uniforms.uTime.value = t;
  // born molten (high amp), cools into shape; scroll melts it again
  uniforms.uAmp.value = 0.15 + (1 - ease) * 0.5 + energy * 0.14 + s * 0.35;
  uniforms.uFreq.value = 1.25 + s * 0.6;
  uniforms.uPull.value = THREE.MathUtils.lerp(uniforms.uPull.value, mobile ? 0 : 0.22, 0.05);

  blob.rotation.set(ptrS.y * -0.35 + s * 0.8, t * 0.12 + ptrS.x * 0.5 + s * 1.6, s * 0.3);
  blob.scale.setScalar(baseScale * (0.2 + 0.8 * ease) * (1 - s * 0.25));
  blob.position.set(home.x + ptrS.x * 0.12 - s * home.x * 0.6, home.y + ptrS.y * 0.08 + s * 0.6, home.z);

  dir.set(ptrS.x, ptrS.y, 0.8).normalize();
  uniforms.uPointer.value.copy(dir.applyQuaternion(inv.copy(blob.quaternion).invert()));

  renderer.render(scene, camera);
  if (!window.__gl) { window.__gl = true; document.documentElement.classList.remove("no-gl"); }
  if (visible && !reduced) kick();
}
if (reduced) { intro = 1; t = 4; }
kick();
addEventListener('scroll', () => reduced && kick(), { passive: true });
addEventListener('resize', () => reduced && kick());
