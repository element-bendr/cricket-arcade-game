// The ground in 3D. It answers to the same calls as scene.js, and the ball, pitch and players
// project to the same places on screen, so the timing of the game is exactly the same.

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import { makeFigures } from "./figures.js";
import { makeSurfaces } from "./surfaces.js";

// The flat game's camera, turned into a real one: 600 units tall, horizon at 190, batter at 505.
const U = 0.0115;             // metres in one of the flat game's units
const PITCH = 20;             // metres from bowler to batter
const DEPTH = PITCH / 2.1;    // camera to batter
const EYE = (505 - 190) * U;  // camera height
const FOCAL = DEPTH / U;
const BULBS = ["#ffc845", "#ff4a3d", "#46e08c", "#5aa2ff"];
const CENTRE = -6, BOUNDARY = 58, STAND = 68;

/** On-off switches for the six effects, shared with the buttons on the page. */
export const effects = { instancing: true, pbr: true, bloom: true, volumetric: true, reflections: true, grading: true };
export const stats = { fps: 0, calls: 0, copies: 0, people: 0, scale: 1 };

const steady = (n) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const small = () => matchMedia("(pointer: coarse)").matches;

// Where the ground is wet or icy. The grass and the mirror both use it, so blades never grow through ice.
const wet = (x, z) => smooth(0.12, 0.5, Math.sin(x * 0.42 + 1.3) * Math.sin(z * 0.27 + 0.7) + 0.5 * Math.sin(x * 0.17 - z * 0.21));
const WET = `float wet(vec2 p){return smoothstep(.12,.5,sin(p.x*.42+1.3)*sin(p.y*.27+.7)+.5*sin(p.x*.17-p.y*.21));}`;

// Red, green and blue tint in the shadows and highlights for each bowler, then contrast and saturation.
const GRADES = {
  elf: [[0, 0.02, 0.012], [0.98, 1.05, 0.97], 1.07, 1.14], spinner: [[0.014, 0.008, -0.006], [1.06, 1.01, 0.9], 1.05, 0.98],
  reindeer: [[-0.006, 0.006, 0.03], [0.92, 1, 1.12], 1.13, 0.94], quick: [[-0.004, 0.004, 0.026], [1.02, 1, 1.05], 1.14, 1.16],
  santa: [[0.026, 0, 0.006], [1.09, 0.99, 0.93], 1.12, 1.14], fox: [[0.018, -0.004, 0.03], [1.05, 0.96, 1.07], 1.13, 1.12],
};

/** Light scattering in the air. For each pixel it walks from the eye to whatever is there, adding up the beams it crosses. */
class BeamPass extends Pass {
  constructor(camera, beams, colour, steps) {
    super();
    this.camera = camera;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const vertexShader = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
    this.walk = new FullScreenQuad(new THREE.ShaderMaterial({
      defines: { STEPS: steps, BEAMS: beams.length },
      uniforms: { tDepth: { value: null }, unproject: { value: new THREE.Matrix4() }, world: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, time: { value: 0 }, power: { value: 1 },
        from: { value: beams.map((b) => b.from) }, way: { value: beams.map((b) => b.to.clone().sub(b.from).normalize()) }, colour: { value: new THREE.Color(colour) } },
      vertexShader,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tDepth;uniform mat4 unproject,world;uniform vec3 eye,colour;uniform float time,power;uniform vec3 from[BEAMS],way[BEAMS];
        float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 a=vec4(0,57,113,170)+dot(i,vec3(1,57,113));vec4 k=fract(sin(a)*43758.5),l=fract(sin(a+1.)*43758.5);vec4 m=mix(k,l,f.x);return mix(mix(m.x,m.y,f.y),mix(m.z,m.w,f.y),f.z);}
        void main(){
          vec4 v=unproject*vec4(vUv*2.-1.,texture2D(tDepth,vUv).r*2.-1.,1.);vec3 hit=(world*vec4(v.xyz/v.w,1.)).xyz;
          vec3 ray=hit-eye;float far=min(length(ray),105.);ray=normalize(ray);
          float s=far/float(STEPS),t=s*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),sum=0.;
          for(int i=0;i<STEPS;i++,t+=s){vec3 p=eye+ray*t;float d=0.;
            for(int j=0;j<BEAMS;j++){vec3 q=p-from[j];float a=dot(q,way[j]);if(a<.4)continue;float r=length(q-way[j]*a)/(a*.05+1.1);d+=smoothstep(1.,.15,r)*24./(a+12.);}
            sum+=d*(.45+.9*n(p*.22+vec3(time*.35,-time*.1,time*.2)));}
          gl_FragColor=vec4(colour*sum*s*.05*power,1.);}`,
      depthTest: false, depthWrite: false,
    }));
    this.join = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tBeam: { value: this.target.texture } }, vertexShader,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse,tBeam;void main(){gl_FragColor=vec4(texture2D(tDiffuse,vUv).rgb+texture2D(tBeam,vUv).rgb,1.);}`, depthTest: false, depthWrite: false }));
  }
  setSize(w, h) { this.target.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  render(renderer, write, read) {
    const u = this.walk.material.uniforms;
    u.tDepth.value = read.depthTexture;
    u.unproject.value.copy(this.camera.projectionMatrixInverse); u.world.value.copy(this.camera.matrixWorld); u.eye.value.setFromMatrixPosition(this.camera.matrixWorld);
    renderer.setRenderTarget(this.target); this.walk.render(renderer);
    this.join.material.uniforms.tDiffuse.value = read.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : write); this.join.render(renderer);
  }
  dispose() { this.target.dispose(); this.walk.material.dispose(); this.join.material.dispose(); this.walk.dispose(); this.join.dispose(); }
}

let renderer;
export function createScene(canvas, christmas) {
  renderer ??= new THREE.WebGLRenderer({ canvas, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.info.autoReset = false;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, light = small();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(2 * Math.atan(300 / FOCAL) * 180 / Math.PI, 1, 0.1, 400);
  scene.fog = new THREE.FogExp2(christmas ? "#16264a" : "#101c36", 0.0042);
  const clock = { value: 0 }, party = { value: 0 }, sway = { value: still ? 0 : 1 };
  const dummy = new THREE.Object3D(), tint = new THREE.Color();
  let half = 400;

  // ---- 2. PBR textures ----
  const surfaces = makeSurfaces(christmas), textured = [];
  function standard({ flat: plain, ...options }, surface, repeat, bump = 1) {
    const material = new THREE.MeshStandardMaterial(options);
    if (surface) {
      const maps = {};
      for (const [k, t] of Object.entries(surfaces[surface])) { maps[k] = repeat ? t.clone() : t; if (repeat) { maps[k].repeat.set(...repeat); maps[k].needsUpdate = true; } }
      Object.assign(material, maps);
      material.normalScale.setScalar(bump);
      textured.push({ material, maps, plain: plain ?? options.color ?? "#ffffff", colour: options.color ?? "#ffffff", metalness: options.metalness ?? 0 });
    }
    return material;
  }
  const FINISH = {
    cloth: (c) => standard({ color: c, roughness: 1 }, "cloth", [3, 3], 1.1), fur: (c) => standard({ color: c, roughness: 1 }, "cloth", [5, 5], 1.6),
    leather: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.35 }),
    skin: (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.58 }), hair: (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }),
    gloss: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.16, clearcoat: 1 }), glass: (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.04, metalness: 0.5, clearcoat: 1 }),
    metal: (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.3, metalness: 0.65 }), wood: (c) => standard({ color: c, flat: "#dcb77f", roughness: 1 }, "wood", undefined, 1),
  };
  const paints = new Map();
  const paint = (colour, finish) => { const k = colour + finish; if (!paints.has(k)) paints.set(k, FINISH[finish](colour)); return paints.get(k); };
  const figures = makeFigures(paint);

  // What shiny things see: a night sky and banks of floodlights.
  const studio = new THREE.Scene(), glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
  studio.add(new THREE.Mesh(new THREE.SphereGeometry(30), glow("#27406b", 0.75)));
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(30), glow("#1d4a30", 0.5)); lawn.rotation.x = -Math.PI / 2; lawn.position.y = -3; studio.add(lawn);
  for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) { const lamp = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), glow("#fff1cf", 14)); lamp.position.set(x, 10, z); lamp.lookAt(0, 0, 0); studio.add(lamp); }
  const pmrem = new THREE.PMREMGenerator(renderer), surroundings = pmrem.fromScene(studio, 0.03);
  scene.environment = surroundings.texture; scene.environmentIntensity = 0.62;
  pmrem.dispose();

  // ---- Lights ----
  scene.add(new THREE.HemisphereLight("#9db8ea", "#24482f", 0.4));
  const key = new THREE.DirectionalLight("#fff0d2", 2.5);
  key.position.set(9, 20, 14); key.target.position.set(0, 0, -9); key.castShadow = true;
  key.shadow.mapSize.setScalar(light ? 1024 : 2048);
  Object.assign(key.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
  key.shadow.normalBias = 0.03; key.shadow.radius = 4;
  const rim = new THREE.DirectionalLight("#bcd4ff", 2.2); rim.position.set(-14, 13, -40);
  scene.add(key, key.target, rim);

  // ---- Sky ----
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { time: clock, sway, winter: { value: christmas ? 1 : 0 } },
    vertexShader: `varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 d;uniform float time,sway,winter;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.03,.06,.15),vec3(.004,.008,.03),smoothstep(0.,.45,y));
        vec2 s=vec2(atan(v.x,-v.z),v.y)*90.;vec2 g=floor(s);float r=h(g);if(r>.965){float q=length(fract(s)-.5);c+=smoothstep(.22,0.,q)*(r-.965)*26.*(.7+.3*sin(time*2.*sway+r*900.));}
        vec3 m=normalize(vec3(.11,.215,-1.));float a=distance(v,m);float b=distance(v,normalize(vec3(.119,.219,-1.)));c+=vec3(1.7,1.6,1.3)*smoothstep(.0205,.019,a)*smoothstep(.0165,.0185,b)+vec3(.12,.13,.17)*exp(-a*14.);
        float x=atan(v.x,-v.z);float w=n(vec2(x*3.+time*.04*sway,time*.05*sway));float k=smoothstep(.0,.05,y-.12-.1*w)*smoothstep(.3,.0,y-.14-.1*w);k*=.35+.65*n(vec2(x*34.+w*6.,time*.18*sway));
        c+=winter*k*mix(vec3(.02,.22,.13),vec3(.12,.05,.25),smoothstep(.14,.36,y));gl_FragColor=vec4(c,1.);}` }));
  scene.add(sky);

  // ---- Ground ----
  const flat = (geometry, material, y = 0) => { const m = new THREE.Mesh(geometry, material); m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m); return m; };
  const grass = flat(new THREE.CircleGeometry(STAND + 4, 72), standard({ roughness: 1, flat: "#2c6b41", color: "#ffffff" }, "grass", [30, 30], 0.8)); grass.position.z = CENTRE;
  flat(new THREE.PlaneGeometry(2.7, PITCH + 5), standard({ roughness: 1, flat: "#c4ad79", color: "#ffffff" }, "clay", [1, 8.5], 0.9), 0.012).position.z = -PITCH / 2 + 0.8;
  const chalk = new THREE.MeshStandardMaterial({ color: "#f6f8fb", roughness: 0.9 });
  for (const [w, d, x, z] of [[3.4, 0.06, 0, -0.5], [3.4, 0.06, 0, -PITCH + 1], [2.7, 0.05, 0, 1.15], [2.7, 0.05, 0, -PITCH - 0.4]]) flat(new THREE.PlaneGeometry(w, d), chalk, 0.02).position.set(x, 0.02, z);
  const around = (geometry, material, y) => { const m = new THREE.Mesh(geometry, material); m.position.set(0, y, CENTRE); scene.add(m); return m; };
  around(new THREE.TorusGeometry(BOUNDARY, 0.22, 8, 160), chalk, 0.2).rotation.x = Math.PI / 2;
  if (christmas) { const snow = around(new THREE.RingGeometry(BOUNDARY + 1.2, STAND + 1, 120, 1), new THREE.MeshStandardMaterial({ color: "#dfe9f6", roughness: 0.85 }), 0.05); snow.rotation.x = -Math.PI / 2; }

  // Glowing boards round the rope.
  const board = document.createElement("canvas"); board.width = 1024; board.height = 64;
  const ink = board.getContext("2d");
  ink.fillStyle = christmas ? "#5c0d18" : "#0c2c66"; ink.fillRect(0, 0, 1024, 64);
  ink.fillStyle = "#ffe2a0"; ink.font = "700 40px 'Trebuchet MS', sans-serif"; ink.textBaseline = "middle"; ink.textAlign = "center";
  ink.fillText(christmas ? "CRICKET ARCADE    ★    HAPPY CHRISTMAS    ★" : "CRICKET ARCADE    ★    HIT IT HERE    ★", 512, 34);
  const words = new THREE.CanvasTexture(board); words.colorSpace = THREE.SRGBColorSpace; words.wrapS = THREE.RepeatWrapping; words.repeat.set(-18, 1); words.anisotropy = 8;
  around(new THREE.CylinderGeometry(BOUNDARY + 2.4, BOUNDARY + 2.4, 1.25, 120, 1, true), new THREE.MeshBasicMaterial({ map: words, side: THREE.BackSide, color: new THREE.Color(1.5, 1.5, 1.5) }), 0.7);

  // ---- 1. Instancing: one shape sent once, drawn thousands of times ----
  const copies = [];
  function many(geometry, material, count, place, colour) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    for (let i = 0; i < count; i++) { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); place(dummy, i); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); if (colour) mesh.setColorAt(i, colour(i)); }
    mesh.frustumCulled = false; scene.add(mesh); copies.push(mesh);
    return mesh;
  }
  /** Moves the points of an instanced shape on the graphics card, so thousands of moving things cost nothing here. */
  const moving = (material, code, own = {}) => { material.onBeforeCompile = (s) => { Object.assign(s.uniforms, { time: clock, party, sway }, own); s.vertexShader = `uniform float time,party,sway;\n${s.vertexShader}`.replace("#include <begin_vertex>", `#include <begin_vertex>\n${code}`); }; return material; };
  const join = (...parts) => { // several shapes in one, without the add-on
    const position = [], normal = [], index = [], shade = [];
    for (const [g, s] of parts) { const base = position.length / 3; position.push(...g.attributes.position.array); normal.push(...g.attributes.normal.array); const n = g.attributes.position.count; for (let i = 0; i < n; i++) shade.push(...s); for (const k of g.index ? g.index.array : Array.from({ length: n }, (_, i) => i)) index.push(k + base); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(shade, 3)); g.setIndex(index); return g;
  };

  // The stand, and everyone in it.
  const concrete = new THREE.MeshStandardMaterial({ color: "#24324f", roughness: 0.9 }), ROWS = 11, ARC = 1.45;
  const steps = []; for (let i = 0; i < ROWS; i++) steps.push(new THREE.Vector2(STAND + i * 1.15, 1.7 + i * 0.62), new THREE.Vector2(STAND + (i + 1) * 1.15, 1.7 + i * 0.62));
  concrete.side = THREE.DoubleSide;
  around(new THREE.LatheGeometry([new THREE.Vector2(STAND, 0), ...steps, new THREE.Vector2(STAND + ROWS * 1.15, 13)], 120), concrete, 0);
  around(new THREE.RingGeometry(STAND + 6, STAND + 16, 120, 1), new THREE.MeshStandardMaterial({ color: "#0e1830", roughness: 0.6, metalness: 0.4, side: THREE.DoubleSide }), 11.4).rotation.x = Math.PI / 2;
  const seats = [];
  for (let row = 0; row < ROWS; row++) { const r = STAND + 0.55 + row * 1.15, n = Math.floor(ARC * 2 * r / 0.78); for (let i = 0; i < n; i++) if (steady(row * 997 + i) > 0.1) seats.push([r, (i / n * 2 - 1) * ARC, 1.7 + row * 0.62]); }
  const person = join([new THREE.CapsuleGeometry(0.27, 0.42, 3, 7).translate(0, 0.45, 0), [1, 1, 1]], [new THREE.IcosahedronGeometry(0.2, 1).translate(0, 1.08, 0), [1.15, 0.86, 0.7]]);
  const shirts = (christmas ? ["#c0182a", "#eef3fa", "#1f8a4c", "#e2a83a", "#7f97c4"] : ["#2464cc", "#eef3fa", "#e98434", "#e2a83a", "#7f97c4"]).map((c) => new THREE.Color(c));
  stats.people = seats.length;
  many(person, moving(new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true }), `float seat=instanceMatrix[3].x*3.1+instanceMatrix[3].y*7.;transformed.y+=(abs(sin(time*9.+seat))*.75*party+max(sin(time*1.6+instanceMatrix[3].x*.12),0.)*.07)*sway;`), seats.length, (d, i) => {
    const [r, a, y] = seats[i]; d.position.set(Math.sin(a) * r, y, CENTRE - Math.cos(a) * r); d.rotation.y = -a; d.scale.setScalar(0.92 + steady(i) * 0.25);
  }, (i) => tint.copy(shirts[Math.floor(steady(i + 9) * shirts.length)]).multiplyScalar(0.75 + steady(i + 77) * 0.4));

  // Strings of bulbs, and phones held up in the crowd. Brighter than white, which is what makes them bloom.
  const bulbs = 230, phones = 170;
  many(new THREE.IcosahedronGeometry(1, 1), moving(new THREE.MeshBasicMaterial(), `transformed*=.55+.45*mix(1.,step(-.35,sin(time*2.6+instanceMatrix[3].x*3.7)),sway);`), bulbs + phones, (d, i) => {
    if (i < bulbs) { const a = (i / bulbs * 2 - 1) * 1.1, r = STAND + 5.7; d.position.set(Math.sin(a) * r, 11 - Math.abs(Math.sin(i * 0.4)) * 0.6, CENTRE - Math.cos(a) * r); d.scale.setScalar(0.24); }
    else { const [r, a, y] = seats[Math.floor(steady(i) * seats.length)]; d.position.set(Math.sin(a) * (r - 0.4), y + 1.25, CENTRE - Math.cos(a) * (r - 0.4)); d.scale.setScalar(0.09); }
  }, (i) => i < bulbs ? tint.set(christmas ? BULBS[i % 4] : BULBS[0]).multiplyScalar(4.2) : tint.set("#dce9ff").multiplyScalar(5));

  // Grass that is really there, near the pitch.
  const blade = new THREE.BufferGeometry();
  { const p = [], n = []; for (let i = 0; i < 4; i++) { const a = i * 1.7, x = Math.cos(a), z = Math.sin(a), ox = Math.sin(i * 5) * 0.045, oz = Math.cos(i * 3) * 0.045; p.push(ox - x * 0.006, 0, oz - z * 0.006, ox + x * 0.006, 0, oz + z * 0.006, ox + z * 0.03, 0.06 + i * 0.01, oz + x * 0.035); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } blade.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); blade.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); }
  const blades = light ? 18000 : 60000;
  many(blade, moving(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), `transformed.x+=sin(time*1.7+instanceMatrix[3].x*.8+instanceMatrix[3].z*.5)*position.y*.35*sway;`), blades, (d, i) => {
    let x, z, tries = 0;
    do { const k = i * 7 + tries++ * 3.1; z = 5 - 34 * steady(k) ** 1.5; x = (steady(k + 1.3) * 2 - 1) * (4 + (5 - z) * 0.42); } while ((Math.abs(x) < 1.4 || wet(x, z) > 0.35) && tries < 12);
    if (tries >= 12) d.scale.setScalar(0.001); else d.scale.setScalar(0.65 + steady(i + 3) * 0.7);
    d.position.set(x, 0, z); d.rotation.y = steady(i + 8) * 6.3;
  }, (i) => tint.set(christmas ? "#2f7347" : "#3c8a40").lerp(new THREE.Color(christmas ? "#a9c9c4" : "#8bab45"), steady(i + 21) ** 3 * 0.7)).receiveShadow = true;

  if (christmas) {
    const spots = Array.from({ length: 26 }, (_, i) => [(i - 12.5) * 0.105, BOUNDARY + 5 + steady(i + 4) * 2, 0.8 + steady(i) * 0.45]).filter(([a]) => Math.abs(a) > 0.12);
    const pine = join(...[0, 1, 2, 3].map((k) => [new THREE.ConeGeometry(2.1 - k * 0.45, 2.5, 9).translate(0, 1.9 + k * 1.25, 0), [0.1, 0.42 - k * 0.02, 0.22]]), ...[0, 1, 2, 3].map((k) => [new THREE.ConeGeometry(1.35 - k * 0.3, 1.5, 9).translate(0, 2.45 + k * 1.25, 0), [0.88, 0.94, 1]]), [new THREE.CylinderGeometry(0.3, 0.36, 1.2, 7).translate(0, 0.4, 0), [0.3, 0.18, 0.1]]);
    const stand = (d, [a, r, s]) => { d.position.set(Math.sin(a) * r, 0, CENTRE - Math.cos(a) * r); d.scale.setScalar(s); };
    many(pine, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), spots.length, (d, i) => stand(d, spots[i]));
    const each = 16;
    many(new THREE.IcosahedronGeometry(0.15, 1), moving(new THREE.MeshBasicMaterial(), `transformed*=.6+.4*mix(1.,step(-.2,sin(time*3.+instanceMatrix[3].y*9.+instanceMatrix[3].x)),sway);`), spots.length * each, (d, i) => {
      const [a, r, s] = spots[Math.floor(i / each)], k = i % each, up = k / each, w = 2 * (1 - up) * s, t = k * 2.4;
      d.position.set(Math.sin(a) * r + Math.sin(t) * w, (1.3 + up * 5.4) * s, CENTRE - Math.cos(a) * r + Math.abs(Math.cos(t)) * w); if (k === each - 1) d.scale.setScalar(2.1);
    }, (i) => tint.set(BULBS[i % each === each - 1 ? 0 : i % 4]).multiplyScalar(5));
    many(new THREE.IcosahedronGeometry(1, 0), moving(new THREE.MeshBasicMaterial({ color: "#eef4ff", transparent: true, opacity: 0.85 }), ``), light ? 700 : 1700, (d, i) => { d.position.set((steady(i) * 2 - 1) * 26, steady(i + 40) * 16, 7 - steady(i + 90) * 46); d.scale.setScalar(0.013 + steady(i + 7) * 0.026); });
    const flakes = copies.at(-1).material; flakes.onBeforeCompile = (s) => { s.uniforms.time = clock; s.uniforms.sway = sway; s.vertexShader = `uniform float time,sway;\n${s.vertexShader}`.replace("#include <project_vertex>", `vec4 w=instanceMatrix*vec4(transformed,1.);float q=instanceMatrix[3].x*9.;float drop=mod(instanceMatrix[3].y-time*(.9+fract(q)*.9)*sway,16.);w.y+=drop-instanceMatrix[3].y;w.x+=sin(time*.8*sway+q)*.5;vec4 mvPosition=viewMatrix*w;gl_Position=projectionMatrix*mvPosition;`); };
  }
  stats.copies = copies.reduce((n, m) => n + m.count, 0);

  // ---- Floodlight towers, and 4. the beams they throw ----
  const towers = [-1, 1].map((side) => { const g = new THREE.Group(); figures.add(g, figures.box, "#3b4a68", [0, 7.4, 0], [0.55, 14.8, 0.55], undefined, "metal"); figures.add(g, figures.box, "#222e47", [0, 15.6, 0], [6.2, 3.6, 0.5], undefined, "metal"); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(figures.ball, lampGlow()); m.position.set((i % 4 - 1.5) * 1.4, 15.6 + (Math.floor(i / 4) - 1) * 1.05, 0.35); m.scale.set(0.46, 0.46, 0.2); g.add(m); } scene.add(g); return g; });
  function lampGlow() { return lampGlow.m ??= new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3d6").multiplyScalar(7), fog: false }); }
  const beams = [-1, 1].flatMap((side) => [[side * -13, 0, -36], [side * -6, 46, -88]].map(([x, y, z]) => ({ from: new THREE.Vector3(side * 20, 15.6, -66), to: new THREE.Vector3(x, y, z) })));

  // ---- 5. Planar reflections: the scene drawn again, upside down, and shown on the ice ----
  const mirror = new Reflector(new THREE.PlaneGeometry(90, 70), { textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.002, shader: {
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, winter: { value: christmas ? 1 : 0 } },
    vertexShader: `uniform mat4 textureMatrix;varying vec4 at;varying vec3 p;void main(){at=textureMatrix*vec4(position,1.);p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D tDiffuse;uniform float time,winter;varying vec4 at;varying vec3 p;${WET}
      float h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){float m=wet(p.xz+vec2(n(p.xz*1.7),n(p.zx*1.7+9.))*.7)*smoothstep(1.35,1.75,abs(p.x));if(m<.01)discard;
        vec2 rip=winter>.5?vec2(n(p.xz*5.)-.5,n(p.xz*5.+7.)-.5)*.018:vec2(sin(p.x*9.+time*1.6),sin(p.z*7.-time*1.3))*.0045;
        vec3 r=min(texture2DProj(tDiffuse,at+vec4(rip*at.w,0.,0.)).rgb,vec3(2.6));float f=pow(1.-max(normalize(cameraPosition-p).y,0.),3.);
        float scratch=winter*smoothstep(.72,.95,n(p.xz*vec2(3.,14.)))*.1;vec3 base=mix(vec3(.012,.03,.028),vec3(.16,.26,.34),winter);
        gl_FragColor=vec4(mix(base,r,.38+.6*f)+scratch,m*mix(.86,.9,winter));}`,
  } });
  mirror.material.transparent = true; mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, 0.03, -28); scene.add(mirror);
  const reflect = mirror.onBeforeRender, hidden = copies.slice(2, 3).concat(christmas ? copies.at(-1) : []);
  mirror.onBeforeRender = function (...args) { // blades and flakes are too fine to see in a reflection, so save the work
    const shown = hidden.map((m) => m.visible); hidden.forEach((m) => { m.visible = false; });
    reflect.apply(this, args); hidden.forEach((m, i) => { m.visible = shown[i]; });
  };

  // ---- Players, stumps and ball ----
  const team = {}, batter = figures.batter(christmas);
  batter.root.scale.setScalar(U); batter.root.position.set(-0.64, 0, 0.95); scene.add(batter.root);
  let bowler;
  const ledStump = new THREE.MeshStandardMaterial({ color: christmas ? "#f2f5fa" : "#e3c48a", emissive: "#ff2a1c", emissiveIntensity: 0, roughness: 0.4 }), ledBail = new THREE.MeshStandardMaterial({ color: "#dfe6ef", emissive: "#ff3a20", emissiveIntensity: 0.15, roughness: 0.4 });
  const wicket = (z) => { const g = new THREE.Group(); g.position.z = z; const stumps = [-1, 0, 1].map((i) => { const s = new THREE.Group(); s.position.x = i * 0.115; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 14), ledStump); m.position.y = 0.36; m.castShadow = true; s.add(m); if (christmas) for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0305, 0.012, 6, 14), paint("#c0182a", "gloss")); r.position.y = 0.12 + k * 0.17; r.rotation.set(Math.PI / 2 + 0.5, 0, 0); s.add(r); } g.add(s); return s; }); const bails = [-1, 1].map((i) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.085, 4, 8), ledBail); m.rotation.z = Math.PI / 2; m.position.set(i * 0.058, 0.735, 0); m.castShadow = true; g.add(m); return m; }); scene.add(g); return { stumps, bails }; };
  const near = wicket(1.14); wicket(-PITCH + 0.35);
  const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), standard({ color: "#ffffff", flat: "#c8202f", roughness: 1, emissive: "#ff2a1a", emissiveIntensity: 0.16 }, "leather", undefined, 1)); ballMesh.castShadow = true; scene.add(ballMesh);
  const spot = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.4, depthWrite: false })); spot.rotation.x = -Math.PI / 2; scene.add(spot);
  const TRAIL = 16, tail = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), TRAIL); tail.frustumCulled = false; scene.add(tail);
  const sparkMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), 160); sparkMesh.frustumCulled = false; sparkMesh.setColorAt(0, tint.set("#ffffff")); scene.add(sparkMesh);
  let past = [];

  // ---- The chain: draw, 4. beams, 3. bloom, tone mapping, 6. colour grading ----
  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: light ? 2 : 4 }); target.depthTexture = new THREE.DepthTexture(4, 4);
  const composer = new EffectComposer(renderer, target), beamPass = new BeamPass(camera, beams, christmas ? "#d5e4ff" : "#ffe9c4", light ? 16 : 26), bloomPass = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.2, 0.3, 1.25);
  const gradePass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, contrast: { value: 1 }, saturation: { value: 1 }, edge: { value: 0.34 }, time: clock },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec3 lift,gain;uniform float contrast,saturation,edge,time;
      void main(){vec3 c=texture2D(tDiffuse,vUv).rgb;c=(c-.42)*contrast+.42;c=c*gain+lift*(1.-c);c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,saturation);
        vec2 q=vUv-.5;c*=1.-edge*smoothstep(.16,.62,dot(q,q)*1.5);c+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5)-.5)*.016;gl_FragColor=vec4(clamp(c,0.,1.),1.);}` });
  for (const pass of [new RenderPass(scene, camera), beamPass, bloomPass, new OutputPass(), gradePass]) composer.addPass(pass);

  function apply() {
    copies.forEach((m) => { m.visible = effects.instancing; });
    for (const { material, maps, plain, colour } of textured) { for (const k in maps) material[k] = effects.pbr ? maps[k] : null; material.color.set(effects.pbr ? colour : plain); material.needsUpdate = true; }
    scene.environment = effects.pbr ? surroundings.texture : null;
    scene.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial) o.material.needsUpdate = true; });
    beamPass.enabled = effects.volumetric; bloomPass.enabled = effects.bloom; mirror.visible = effects.reflections; gradePass.enabled = effects.grading;
  }

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, light ? 1.5 : 1.75) * stats.scale;
    half = innerWidth / innerHeight * 300;
    renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
    composer.setPixelRatio(ratio); composer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.setViewOffset(half * 2, 600, 0, 110, half * 2, 600); // puts the horizon where the flat game has it
    camera.updateProjectionMatrix();
    const x = Math.min(half - 30, 330) / FOCAL * 76;
    towers.forEach((t, i) => t.position.set((i ? 1 : -1) * x, 0, -66));
    beams.forEach((b, i) => { b.from.x = i < 2 ? -x : x; });
    beamPass.walk.material.uniforms.way.value.forEach((w, i) => w.copy(beams[i].to).sub(beams[i].from).normalize());
  }

  /** The flat game's path for the ball, measured in metres. */
  function ballAt(ball, t) {
    const z = Math.max(1 - t, -0.12), bounce = 0.62, turn = Math.max(t - bounce, 0) / (1 - bounce);
    const line = (ball.side === "left" ? -1 : 1) * (ball.wide ? 125 : ball.turns ? -44 + 86 * Math.min(turn, 1.1) : 52 - 34 * Math.min(turn, 1.2) ** 2);
    const height = t < bounce ? ball.loop * (1 - (t / bounce) ** 2) : 128 * Math.sin(Math.min((t - bounce) / (1 - bounce), 1.2) * 1.15) * 0.52;
    return { x: (-8 + (line + 8) * Math.min(t / bounce, 1)) * U, y: height * U + 0.09, z: -z * PITCH };
  }
  function flight(hit, t) {
    const p = Math.min(t / hit.time, 1), reach = { 6: 74, 4: BOUNDARY + 1, 2: 34, 1: 20, 0: 36 }[hit.runs], out = p ** 0.82 * reach, side = hit.side === "left" ? -1 : 1;
    const lift = { 6: 15, 4: 2.2, 2: 1.6, 1: 0.9, 0: 13 }[hit.runs] * Math.sin(p * Math.PI), end = hit.runs === 6 ? 6.5 : 0.1;
    return { x: side * (0.25 + Math.min(half * 0.72, 260) / FOCAL * (DEPTH + out) * p), y: 0.75 + (end - 0.75) * p + lift, z: -out };
  }
  const sparksAt = (at, count) => Array.from({ length: count }, (_, i) => { const a = i * 2.4, up = 1 - 2 * (i + 0.5) / count, r = Math.sqrt(1 - up * up), v = 7 + Math.random() * 9; return { x: at.x, y: at.y, z: at.z, dx: Math.cos(a) * r * v, dy: up * v + 4, dz: Math.sin(a) * r * v, age: 0, life: 0.9 + Math.random() * 0.7, colour: BULBS[i % 4] }; });

  const hand = new THREE.Vector3(), goal = { lift: new THREE.Vector3(), gain: new THREE.Vector3() };
  let last = 0, close = 0, frames = 0, spent = 0, slow = 0, spin = 0, gone = 0, cheer = 0;
  function draw(state, now) {
    const dt = Math.min((now - last) / 1000, 0.1) || 0; last = now;
    frames++; spent += dt;
    if (spent > 0.6) { // a slow machine gets fewer pixels, never a slower ball
      stats.fps = Math.round(frames / spent); frames = spent = 0;
      slow = stats.fps < 38 ? slow + 1 : 0;
      if (slow > 2 && stats.scale > 0.5) { slow = 0; stats.scale = Math.max(stats.scale * 0.8, 0.5); resize(); }
    }
    clock.value = now / 1000 % 1000; party.value = state.party; mirror.material.uniforms.time.value = beamPass.walk.material.uniforms.time.value = still ? 0 : clock.value;

    // The camera flies down the pitch to meet each new bowler, and is back before the ball is bowled.
    const want = state.intro > 0.02 ? 1 : 0;
    close = still ? want : close + (want - close) * (1 - Math.exp(-dt * (want ? 5 : 8)));
    if (Math.abs(want - close) < 0.0008) close = want;
    const wobble = still ? 0 : state.shake * 0.012;
    const meet = -17, away = DEPTH / 1.68;
    camera.position.set(Math.sin(now / 1400) * 0.35 * close * (still ? 0 : 1) + Math.sin(now / 18) * wobble, EYE + (1.61 - EYE) * close + Math.cos(now / 23) * wobble, DEPTH + (meet + away - DEPTH) * close);
    camera.rotation.set(0, Math.sin(now / 1400) * 0.06 * close * (still ? 0 : 1), 0);

    if (bowler?.name !== state.look) { if (bowler) bowler.root.visible = false; bowler = team[state.look] ??= Object.assign(figures.bowler(state.look), { name: state.look }); if (!bowler.root.parent) { scene.add(bowler.root); bowler.size = bowler.root.scale.x; bowler.root.scale.multiplyScalar(U * 1.25); } bowler.root.visible = true; }
    const arm = state.arm, run = arm > 0 && arm < 1, stride = run && !still ? Math.sin(arm * (state.look === "reindeer" || state.look === "quick" ? 26 : 15)) : 0;
    const start = { reindeer: 8, quick: 8, elf: 2.4, spinner: 2 }[state.look] ?? 3.5, mark = -PITCH - 0.5 - (1 - arm) * start;
    bowler.root.position.set(-0.34 * (1 - close), Math.abs(stride) * 0.09 + (still ? 0 : Math.abs(Math.sin(now / 230)) * 0.05 * close), mark + (meet - mark) * close);
    bowler.legs.forEach((l, i) => { l.rotation.x = stride * (i ? 0.85 : -0.85); });
    bowler.body.rotation.x = run ? 0.12 : 0; bowler.head.rotation.y = still ? 0 : Math.sin(now / 700) * 0.16 * close; bowler.head.rotation.z = still ? 0 : Math.sin(now / 520) * 0.07 * close;
    const whirl = arm < 0.55 ? stride * 0.7 : -0.5 + smooth(0.55, 1, arm) * 4;
    bowler.arms[1].rotation.set(whirl * (1 - close) - 2.2 * close, 0, 0.12 + 0.4 * close); bowler.arms[0].rotation.set(-stride * 0.7 * (arm < 0.55 ? 1 : 0) - (arm >= 0.55 && arm < 1 ? 1.6 : 0), 0, -0.2 - 0.25 * close);

    batter.pose(state.swing, still ? 0 : Math.sin(now / 520) * 0.8);

    const b = state.broken;
    near.stumps.forEach((s, i) => s.rotation.set(b * (0.35 + i * 0.12), 0, -b * (i - 1) * 0.5));
    near.bails.forEach((m, i) => { m.position.set((i * 2 - 1) * (0.058 + b * 0.4), 0.735 + b * 0.55, b * 0.7); m.rotation.set(b * 5, b * 3, Math.PI / 2 + b * 4); });
    ledStump.emissiveIntensity = b * 2.6; ledBail.emissiveIntensity = 0.15 + b * 7;

    let at = state.ball;
    if (!at && (arm < 1 || close > 0.02)) { scene.updateMatrixWorld(); bowler.arms[1].hand.getWorldPosition(hand); at = { x: hand.x, y: hand.y + 0.06, z: hand.z + 0.05 }; past = []; }
    ballMesh.visible = !!at; spot.visible = !!state.ball;
    if (at) {
      const far = camera.position.z - at.z, r = state.ball ? Math.max(0.1, 2.9 * far / FOCAL) : 0.095;
      ballMesh.position.copy(at); ballMesh.scale.setScalar(r);
      spin += still ? 0 : dt * (state.ball ? 16 : 2.2); ballMesh.rotation.set(spin, 0.5, 0.35);
      spot.position.set(at.x, 0.028, at.z); spot.scale.setScalar(r * 1.25); spot.material.opacity = 0.45 / (1 + at.y * 0.35);
    }
    if (state.ball) past.unshift({ ...at, r: ballMesh.scale.x }); else if (past.length) past.pop();
    past.length = Math.min(past.length, TRAIL);
    for (let i = 0; i < TRAIL; i++) { const p = i && past[i]; dummy.position.set(p?.x ?? 0, p?.y ?? -9, p?.z ?? 0); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(p ? p.r * 0.8 * (1 - i / TRAIL) : 0.0001); dummy.updateMatrix(); tail.setMatrixAt(i, dummy.matrix); tail.setColorAt(i, tint.set("#ff7a3c").multiplyScalar(1.5 * (1 - i / TRAIL))); }
    tail.instanceMatrix.needsUpdate = tail.instanceColor.needsUpdate = true;

    sparkMesh.count = Math.min(state.sparks.length, 160);
    for (let i = 0; i < sparkMesh.count; i++) { const s = state.sparks[i], fade = 1 - s.age / s.life; dummy.position.set(s.x + s.dx * s.age, s.y + s.dy * s.age - 5 * s.age ** 2, s.z + s.dz * s.age); dummy.scale.setScalar(0.24 * fade + 0.02); dummy.updateMatrix(); sparkMesh.setMatrixAt(i, dummy.matrix); sparkMesh.setColorAt(i, tint.set(s.colour).multiplyScalar(6 * fade)); }
    sparkMesh.instanceMatrix.needsUpdate = sparkMesh.instanceColor.needsUpdate = true;

    // Each bowler brings a mood. A wicket drains the colour, a boundary warms it.
    const [lift, gain, contrast, saturation] = GRADES[state.look], k = 1 - Math.exp(-dt * 3), g = gradePass.uniforms;
    gone += (b - gone) * (1 - Math.exp(-dt * 9)); cheer = state.party;
    g.lift.value.lerp(goal.lift.set(...lift), k); g.gain.value.lerp(goal.gain.set(gain[0] + cheer * 0.07, gain[1] + cheer * 0.01, gain[2] - cheer * 0.03), k);
    g.contrast.value += (contrast - g.contrast.value) * k; g.saturation.value += (saturation + cheer * 0.18 - gone * 0.85 - g.saturation.value) * (1 - Math.exp(-dt * 7));

    renderer.info.reset();
    composer.render(dt);
    stats.calls = renderer.info.render.calls;
  }
  function dispose() {
    scene.traverse((o) => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material) o.material.dispose(); });
    for (const { maps } of textured) Object.values(maps).forEach((t) => t.dispose());
    words.dispose(); surroundings.dispose(); mirror.dispose(); target.dispose(); composer.dispose(); beamPass.dispose(); bloomPass.dispose();
  }
  resize(); apply();
  return { draw, resize, ballAt, flight, sparksAt, apply, dispose };
}
