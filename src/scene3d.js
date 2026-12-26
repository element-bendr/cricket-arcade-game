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
const CENTRE = -6, BOUNDARY = 56, STAND = 64;

/** On-off switches for the six effects, shared with the buttons on the page. */
export const effects = { instancing: true, pbr: true, bloom: true, volumetric: true, reflections: true, grading: true };
export const stats = { fps: 0, calls: 0, copies: 0, people: 0, scale: 1 };

const steady = (n) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
const smooth = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
const small = () => matchMedia("(pointer: coarse)").matches;

const NOISE = `float hash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5);}
  float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}`;
// Mown squares, light and dark, 5 metres across. The turf and the blades standing on it share the pattern.
const mown = (x, z) => (smooth(-0.12, 0.12, Math.sin(x * Math.PI / 5)) * 2 - 1) * (smooth(-0.12, 0.12, Math.sin(z * Math.PI / 5)) * 2 - 1);
const MOWN = `float mown(vec2 p){return (smoothstep(-.12,.12,sin(p.x*.62832))*2.-1.)*(smoothstep(-.12,.12,sin(p.y*.62832))*2.-1.);}`;

// Red, green and blue tint in the shadows and highlights for each bowler, then contrast and saturation.
const GRADES = {
  elf: [[0, 0.01, 0.008], [1, 1.03, 0.98], 1.08, 1.08], spinner: [[0.014, 0.008, -0.006], [1.06, 1.01, 0.9], 1.05, 0.98],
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
          vec3 ray=hit-eye;float far=min(length(ray),125.);ray=normalize(ray);
          float s=far/float(STEPS),t=s*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),sum=0.;
          for(int i=0;i<STEPS;i++,t+=s){vec3 p=eye+ray*t;float d=0.;
            for(int j=0;j<BEAMS;j++){vec3 q=p-from[j];float a=dot(q,way[j]);if(a<.4)continue;float r=length(q-way[j]*a)/(a*.05+1.1);d+=smoothstep(1.,.15,r)*24./(a+12.);}
            sum+=d*(.45+.9*n(p*.22+vec3(time*.35,-time*.1,time*.2)));}
          gl_FragColor=vec4(colour*sum*s*.017*power,1.);}`,
      depthTest: false, depthWrite: false,
    }));
    this.join = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tBeam: { value: this.target.texture } }, vertexShader,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse,tBeam;void main(){vec2 t=1.5/vec2(textureSize(tBeam,0));vec3 b=vec3(0.);for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)b+=texture2D(tBeam,vUv+vec2(i,j)*t).rgb*float((3-abs(i))*(3-abs(j)));gl_FragColor=vec4(texture2D(tDiffuse,vUv).rgb+b/81.,1.);}`, depthTest: false, depthWrite: false }));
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
    cloth: (c) => standard({ color: c, roughness: 1 }, "cloth", [8, 8], 0.55), fur: (c) => standard({ color: c, roughness: 1 }, "cloth", [5, 5], 1.6),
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
  const turf = standard({ roughness: 1, flat: "#2c6b41", color: "#ffffff" }, "grass", [70, 70], 0.22), winter = christmas ? 1 : 0;
  turf.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec2 ground;\n${shader.vertexShader}`.replace("#include <project_vertex>", "#include <project_vertex>\nground=(modelMatrix*vec4(transformed,1.)).xz;");
    shader.fragmentShader = `varying vec2 ground;${NOISE}${MOWN}\n${shader.fragmentShader}`.replace("#include <map_fragment>", `#include <map_fragment>
      diffuseColor.rgb*=1.12+.3*mown(ground);
      diffuseColor.rgb*=.94+.12*noise(ground*.23);
      // The square: strips used for other matches, bleached and worn.
      float strip=floor((ground.x+1.6)/3.2),square=smoothstep(11.6,11.,abs(ground.x))*smoothstep(-22.5,-21.8,ground.y)*smoothstep(3.2,2.5,ground.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.23,.06)*(.85+.3*hash(vec2(strip,3.)))*(.8+.4*noise(ground*3.)),square*(.3+.35*hash(vec2(strip,8.))));
      float scuff=smoothstep(2.5,1.2,abs(ground.x)+noise(ground*2.6)*.9)*smoothstep(-24.,-21.,ground.y)*smoothstep(4.2,2.,ground.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.27,.15),scuff*.75);
      float away=length(ground-vec2(0.,${CENTRE.toFixed(1)}));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.76,.84),${winter.toFixed(1)}*smoothstep(38.,56.,away+noise(ground*.3)*13.)*(.45+.4*noise(ground*1.7)));`);
  };
  const grass = flat(new THREE.CircleGeometry(STAND + 2, 96), turf); grass.position.z = CENTRE;
  flat(new THREE.PlaneGeometry(2.7, PITCH + 4.4), standard({ roughness: 1, flat: "#c4ad79", color: "#ffffff" }, "clay", [1, 8.5], 0.7), 0.012).position.z = -PITCH / 2 + 0.5;
  const chalk = new THREE.MeshStandardMaterial({ color: "#f6f8fb", roughness: 0.9 });
  for (const [w, d, x, z] of [[3.4, 0.06, 0, -0.5], [3.4, 0.06, 0, -PITCH + 1], [2.64, 0.05, 0, 1.15], [2.64, 0.05, 0, -PITCH + 0.35], [0.05, 2.4, -1.32, 1.2], [0.05, 2.4, 1.32, 1.2], [0.05, 2.4, -1.32, -PITCH - 0.4], [0.05, 2.4, 1.32, -PITCH - 0.4]]) flat(new THREE.PlaneGeometry(w, d), chalk, 0.02).position.set(x, 0.02, z);
  const around = (geometry, material, y) => { const m = new THREE.Mesh(geometry, material); m.position.set(0, y, CENTRE); scene.add(m); return m; };
  // The boundary: a padded rope, glowing boards behind it, then the walkway.
  around(new THREE.TorusGeometry(BOUNDARY, 0.24, 8, 200), new THREE.MeshStandardMaterial({ color: "#eef2f8", roughness: 0.6 }), 0.14).rotation.x = Math.PI / 2;
  around(new THREE.RingGeometry(BOUNDARY + 1.4, STAND + 1, 140, 1), new THREE.MeshStandardMaterial({ color: christmas ? "#cfdcec" : "#3a4256", roughness: 0.8 }), 0.05).rotation.x = -Math.PI / 2;
  const sign = (width, height, draw) => { const e = document.createElement("canvas"); e.width = width; e.height = height; const pen = e.getContext("2d"); draw(pen); const t = new THREE.CanvasTexture(e); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return { t, pen, e }; };
  const panels = christmas ? [["#8f1022", "#fff3d6", "HAPPY CHRISTMAS"], ["#f1f5fb", "#8f1022", "CRICKET ARCADE"], ["#0d5a35", "#fff3d6", "FLOODLIT NIGHT"], ["#122a5c", "#ffd36b", "MIND THE ELF"]] : [["#0d3f96", "#ffffff", "CRICKET ARCADE"], ["#f1f5fb", "#0d3f96", "FLOODLIT NIGHT"], ["#d9541e", "#ffffff", "HIT IT HERE"], ["#122a5c", "#ffd36b", "MIND THE FOX"]];
  const boards = sign(2048, 64, (pen) => panels.forEach(([back, front, text], i) => { pen.fillStyle = back; pen.fillRect(i * 512, 0, 508, 64); pen.fillStyle = front; pen.font = "800 42px 'Trebuchet MS', Arial, sans-serif"; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillText(text, i * 512 + 254, 34, 470); }));
  boards.t.repeat.set(-9, 1);
  around(new THREE.CylinderGeometry(BOUNDARY + 2.2, BOUNDARY + 2.2, 1.15, 160, 1, true), new THREE.MeshBasicMaterial({ map: boards.t, side: THREE.BackSide, color: new THREE.Color(1.15, 1.15, 1.15) }), 0.62);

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

  // The stand. Behind the bowler there is one open tier and a dark screen, so the ball is easy to see.
  // Either side of that gap it rises to two tiers under a roof.
  const GAP = 0.13, ARC = light ? 0.75 : 1.4, LOWER = 13, UPPER = 9;
  const low = (i) => [STAND + 1.2 + i * 0.95, 1.7 + i * 0.5], high = (i) => [STAND + 9 + i * 0.95, 9.4 + i * 0.68];
  const seat = new THREE.MeshStandardMaterial({ color: christmas ? "#3b2230" : "#1d3a72", roughness: 0.75, side: THREE.DoubleSide }), stone = new THREE.MeshStandardMaterial({ color: "#66718a", roughness: 0.9, side: THREE.DoubleSide }), steel = new THREE.MeshStandardMaterial({ color: "#dfe6f0", roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), gloom = new THREE.MeshStandardMaterial({ color: "#10182b", roughness: 1, side: THREE.DoubleSide });
  /** Sweeps an outline (distance out, height) round the ground, from angle `a` to `b`. Zero is straight behind the bowler. */
  const sweep = (outline, a, b, material) => around(new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), Math.max(Math.round((b - a) * 44), 4), Math.PI - b, b - a), material, 0);
  const treads = (row, n) => Array.from({ length: n }, (_, i) => { const [x, y] = row(i); return [[x - 0.475, y], [x + 0.475, y]]; }).flat();
  const wings = [[-ARC, -GAP], [GAP, ARC]], topLow = low(LOWER - 1), topHigh = high(UPPER - 1), ROOF = 17.6;
  sweep([[STAND, 0], [STAND, 2.1], [STAND + 0.25, 2.1], [STAND + 0.25, 1.7]], -ARC, ARC, stone);
  sweep(treads(low, LOWER), -ARC, ARC, seat);
  sweep([[topLow[0] + 0.5, topLow[1]], [topLow[0] + 0.5, topLow[1] + 1.1], [topLow[0] + 0.8, topLow[1] + 1.1], [topLow[0] + 0.8, 0]], -GAP, GAP, stone);
  const ribbon = sign(1024, 32, (pen) => { pen.fillStyle = christmas ? "#4d0713" : "#071d4d"; pen.fillRect(0, 0, 1024, 32); for (let i = 0; i < 16; i++) { pen.fillStyle = christmas ? ["#ffcf5a", "#ff4b3e", "#55e39a", "#f4f7fb"][i % 4] : ["#ffcf5a", "#5aa2ff"][i % 2]; pen.beginPath(); pen.moveTo(i * 64 + 8, 6); pen.lineTo(i * 64 + 44, 6); pen.lineTo(i * 64 + 56, 16); pen.lineTo(i * 64 + 44, 26); pen.lineTo(i * 64 + 8, 26); pen.lineTo(i * 64 + 20, 16); pen.fill(); } });
  ribbon.t.repeat.set(8, 1);
  for (const [a, b] of wings) {
    const [x0, y0] = high(0);
    sweep([[topLow[0] + 0.6, topLow[1]], [topLow[0] + 0.6, y0 - 1.2]], a, b, gloom);                                              // the shade at the back of the lower tier
    sweep([[topLow[0] + 0.6, y0 - 1.25], [x0 - 0.9, y0 - 1.25], [x0 - 0.9, y0 + 0.7], [x0 - 0.65, y0 + 0.7], [x0 - 0.65, y0]], a, b, stone); // the balcony
    sweep([[x0 - 0.94, y0 - 0.75], [x0 - 0.94, y0 + 0.35]], a, b, new THREE.MeshBasicMaterial({ map: ribbon.t, side: THREE.DoubleSide, color: new THREE.Color(1.3, 1.3, 1.3) }));
    sweep(treads(high, UPPER), a, b, seat);
    sweep([[topHigh[0] + 0.5, topHigh[1]], [topHigh[0] + 0.5, ROOF - 0.9]], a, b, gloom);
    sweep([[topHigh[0] + 3, ROOF - 0.9], [x0 - 3.4, ROOF - 0.15], [x0 - 3.4, ROOF + 0.35], [topHigh[0] + 3, ROOF - 0.2]], a, b, steel);  // the roof
    sweep([[x0 - 2.2, ROOF - 0.32], [x0 - 1.8, ROOF - 0.36]], a, b, new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffeccb").multiplyScalar(2.4), side: THREE.DoubleSide }));
    for (const end of [a, b]) { // end walls, cut to the shape of the stand
      const wall = new THREE.Shape([[STAND + 0.2, 0], [STAND + 0.2, 2.1], ...treads(low, LOWER).filter(([x]) => x < x0 - 1), [x0 - 0.9, y0 - 1.2], [x0 - 0.9, y0 + 0.7], ...treads(high, UPPER), [topHigh[0] + 0.5, ROOF - 0.5], [topHigh[0] + 1.4, ROOF - 0.5], [topHigh[0] + 1.4, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
      around(new THREE.ShapeGeometry(wall), stone, 0).rotation.y = Math.PI / 2 - end;
    }
  }
  const place = (d, a, out, y) => { d.position.set(Math.sin(a) * out, y, CENTRE - Math.cos(a) * out); d.rotation.y = -a; };
  { // roof beams and the posts behind them
    const spans = wings.flatMap(([a, b]) => { const n = Math.round((b - a) / 0.105); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); }), from = STAND + 5.8, to = topHigh[0] + 2.4;
    many(new THREE.BoxGeometry(0.22, 0.42, to - from), steel, spans.length, (d, i) => { place(d, spans[i], (from + to) / 2, ROOF - 0.78); d.rotation.order = "YXZ"; d.rotation.x = 0.045; }).userData.fixed = true;
    many(new THREE.CylinderGeometry(0.16, 0.2, ROOF - topHigh[1], 8), steel, spans.length, (d, i) => place(d, spans[i], topHigh[0] - 0.1, (ROOF + topHigh[1]) / 2 - 0.4)).userData.fixed = true;
  }
  const screenAt = 0.4, screenWide = 0.105;
  const aisle = (a) => Math.abs(((a / 0.142) % 1 + 1) % 1 - 0.5) > 0.462;
  const seats = [], doors = [];
  for (const [row, n, upper] of [[low, LOWER, false], [high, UPPER, true]]) for (let i = 0; i < n; i++) {
    const [x, y] = row(i), count = Math.floor(ARC * 2 * x / 0.6);
    for (let k = 0; k < count; k++) {
      const a = (k / count * 2 - 1) * ARC, id = seats.length + k * 3 + i * 811 + (upper ? 90000 : 0);
      if (upper && (Math.abs(a) < GAP + 0.012 || Math.abs(a - screenAt) < screenWide + 0.01) || aisle(a) || !upper && i < 9 && Math.abs(a) < 0.1) continue;
      if (steady(id) > 0.07) seats.push([x, a + (steady(id + 5) - 0.5) * 0.002, y]);
    }
  }
  for (let a = Math.ceil(-ARC / 0.142) * 0.142 + 0.071; a < ARC; a += 0.142) for (const [row, n, upper] of [[low, LOWER, false], [high, UPPER, true]]) if (!upper && Math.abs(a) > 0.11 || upper && Math.abs(a) > GAP + 0.02) for (let i = 0; i < n; i++) doors.push([row(i)[0], a, row(i)[1]]);
  many(new THREE.BoxGeometry(0.95, 0.5, 0.96), new THREE.MeshStandardMaterial({ color: "#9aa5ba", roughness: 0.9 }), doors.length, (d, i) => place(d, doors[i][1], doors[i][0], doors[i][2] - 0.22)).userData.fixed = true; // stairs

  // One person: shirt, arms, face and hair. The number on each corner says which, so everyone gets their own colours.
  const KIND = { shirt: [1, 0, 0], arm: [0, 1, 0], skin: [0, 0, 1], hair: [0, 0, 0.5] };
  const fan = join([new THREE.CylinderGeometry(0.235, 0.17, 0.56, 7).translate(0, 0.62, 0), KIND.shirt], [new THREE.BoxGeometry(0.36, 0.18, 0.42).translate(0, 0.32, 0.12), KIND.hair],
    ...[-1, 1].map((i) => [new THREE.BoxGeometry(0.1, 0.46, 0.11).translate(i * 0.27, 0.62, 0.04), KIND.arm]), [new THREE.SphereGeometry(0.145, 8, 6).translate(0, 1.07, 0.01), KIND.skin], [new THREE.SphereGeometry(0.16, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.09, -0.025), KIND.hair]);
  /** Reads those numbers: shirts take the copy's colour, and skin and hair come from its place in the row. */
  const people = (options, move) => { const m = moving(new THREE.MeshStandardMaterial({ vertexColors: true, ...options }), move), before = m.onBeforeCompile;
    m.onBeforeCompile = (shader) => { before(shader); shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", `
      float who=fract(sin(instanceMatrix[3].x*12.9898+instanceMatrix[3].z*78.233)*43758.5),other=fract(who*57.31);
      vec3 skin=other<.4?vec3(.36,.18,.09):other<.75?vec3(.52,.29,.16):vec3(.74,.47,.32),hair=who<.7?vec3(.012,.01,.012):who<.86?vec3(.09,.045,.02):instanceColor*.9;
      vColor=vec4(color.b>.75?skin:color.b>.25?hair:color.g>.5&&position.y<.5&&who>.45?skin:instanceColor,1.);`); }; return m; };
  const shirts = (christmas ? ["#c0182a", "#d02035", "#eef3fa", "#14703c", "#e2a83a", "#33507f", "#6d1f4a"] : ["#1f5fd0", "#2a6fe0", "#eef3fa", "#e8751f", "#e2a83a", "#1c2f5c", "#2f8f5b"]).map((c) => new THREE.Color(c));
  stats.people = seats.length;
  const crowd = many(fan, people({ roughness: 0.85 }), seats.length, (d, i) => { place(d, seats[i][1], seats[i][0], seats[i][2]); d.scale.setScalar(0.95 + steady(i) * 0.2); d.rotation.y += (steady(i + 4) - 0.5) * 0.5; }, (i) => tint.copy(shirts[Math.floor(steady(i + 9) * shirts.length)]).multiplyScalar(0.7 + steady(i + 77) * 0.45));
  // Arms go up for a boundary, and a slow wave runs round the ground the rest of the time.
  crowd.material = people({ roughness: 0.85 }, `float seat=fract(instanceMatrix[3].x*3.17+instanceMatrix[3].y*7.3);float wave=pow(max(sin(time*.7-atan(instanceMatrix[3].x,-instanceMatrix[3].z)*2.2),0.),18.);
    float up=clamp(max(party*1.6-seat*.5,wave)+step(.965,seat),0.,1.)*max(sway,step(.965,seat));if(color.g>.5)transformed.y=mix(transformed.y,1.62-transformed.y+.12,up);
    transformed.y+=(abs(sin(time*(7.+seat*3.)+seat*6.))*.32*party+wave*.22)*sway;`);

  // The dark screen behind the bowler, and a big screen with the score.
  const slab = (w, h, a, out, y, material) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material); place(m, a, out, y); scene.add(m); return m; };
  const frame = (w, h, a, out, y, material) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.5), material); place(m, a, out, y); scene.add(m); };
  frame(11.6, 5.6, 0, STAND + 0.9, 3.1, stone); slab(11, 5, 0, STAND + 0.6, 3.1, new THREE.MeshStandardMaterial({ color: "#0c1322", roughness: 1 }));
  const tv = sign(512, 256, () => {}), tvOut = STAND + 9.2;
  frame(15.2, 7.9, screenAt, tvOut + 0.35, 13.5, gloom); slab(14.6, 7.3, screenAt, tvOut, 13.5, new THREE.MeshBasicMaterial({ map: tv.t, color: new THREE.Color(1.25, 1.25, 1.25) }));
  let shown = "";
  function showBoard(board = { score: "0/0", need: "", name: "" }) {
    const text = `${board.score}|${board.need}|${board.name}`; if (text === shown) return; shown = text;
    const { pen } = tv, sky2 = pen.createLinearGradient(0, 0, 0, 256); sky2.addColorStop(0, christmas ? "#6e0f1f" : "#0d3f96"); sky2.addColorStop(1, "#070d1c"); pen.fillStyle = sky2; pen.fillRect(0, 0, 512, 256);
    pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillStyle = "#ffffff"; pen.font = "800 118px 'Trebuchet MS', Arial, sans-serif"; pen.fillText(board.score, 256, 88, 480);
    pen.fillStyle = "#ffd36b"; pen.font = "700 46px 'Trebuchet MS', Arial, sans-serif"; pen.fillText(board.need, 256, 172, 480); pen.fillStyle = "#c9d6ee"; pen.font = "600 34px 'Trebuchet MS', Arial, sans-serif"; pen.fillText(board.name && `Bowling: ${board.name}`, 256, 224, 480);
    tv.t.needsUpdate = true;
  }

  // Fielders, and an umpire in a white coat. Everyone faces the batter.
  const player = join([new THREE.CapsuleGeometry(0.23, 0.42, 4, 10).translate(0, 1.16, 0), KIND.shirt], ...[-1, 1].flatMap((i) => [[new THREE.CapsuleGeometry(0.1, 0.62, 4, 8).translate(i * 0.13, 0.42, 0), KIND.shirt], [new THREE.CapsuleGeometry(0.07, 0.46, 4, 8).rotateX(-0.75).rotateZ(i * 0.2).translate(i * 0.3, 1.14, 0.2), KIND.shirt], [new THREE.SphereGeometry(0.085, 8, 6).translate(i * 0.35, 0.95, 0.42), KIND.skin], [new THREE.SphereGeometry(0.12, 8, 6).scale(1, 0.6, 1.6).translate(i * 0.13, 0.07, 0.05), KIND.hair]]),
    [new THREE.SphereGeometry(0.165, 12, 10).translate(0, 1.72, 0.02), KIND.skin], [new THREE.SphereGeometry(0.185, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.5).translate(0, 1.75, 0), KIND.shirt], [new THREE.BoxGeometry(0.24, 0.025, 0.2).translate(0, 1.76, 0.22), KIND.shirt]);
  const spots = [[-15, -27], [14, -30], [-24, -12], [25, -10], [-9, -47], [17, -50], [-34, -38], [36, -34], [3.5, -PITCH - 1.8]];
  const field = many(player, people({ roughness: 0.8 }, `transformed.y+=sin(time*1.7+instanceMatrix[3].x)*.012*sway*position.y;`), spots.length, (d, i) => { d.position.set(spots[i][0], 0, spots[i][1]); d.rotation.y = Math.atan2(-spots[i][0], 0 - spots[i][1]); }, (i) => tint.set(i === spots.length - 1 ? "#eef2f8" : christmas ? "#a51326" : "#1b4fae"));
  field.castShadow = true; field.userData.fixed = true;
  many(new THREE.CircleGeometry(0.12, 12).rotateX(-Math.PI / 2), chalk, 60, (d, i) => { const a = i / 60 * Math.PI * 2; d.position.set(Math.sin(a) * 23, 0.025, -10 + Math.cos(a) * 26); }).userData.fixed = true; // the fielding circle

  // Strings of bulbs, and phones held up in the crowd. Brighter than white, which is what makes them bloom.
  const bulbs = christmas ? 260 : 150, phones = 220, rim2 = STAND + 5.5;
  const lamps = many(new THREE.IcosahedronGeometry(1, 1), moving(new THREE.MeshBasicMaterial(), christmas ? `transformed*=.55+.45*mix(1.,step(-.35,sin(time*2.6+instanceMatrix[3].x*3.7)),sway);` : ``), bulbs + phones, (d, i) => {
    if (i < bulbs) { const side = i % 2 ? 1 : -1, t = Math.floor(i / 2) / (bulbs / 2); place(d, side * (GAP + 0.006 + t * (ARC - GAP)), rim2, ROOF - 0.35 - Math.abs(Math.sin(i * 0.31)) * (christmas ? 0.5 : 0)); d.scale.setScalar(christmas ? 0.19 : 0.13); }
    else { const [x, a, y] = seats[Math.floor(steady(i) * seats.length)]; place(d, a, x - 0.35, y + 1.2); d.scale.setScalar(0.065); }
  }, (i) => i < bulbs ? tint.set(christmas ? BULBS[(i >> 1) % 4] : "#ffe3ad").multiplyScalar(christmas ? 4 : 3) : tint.set("#dce9ff").multiplyScalar(4));

  // Grass that is really there, near the pitch.
  const blade = new THREE.BufferGeometry();
  { const p = [], n = []; for (let i = 0; i < 4; i++) { const a = i * 1.7, x = Math.cos(a), z = Math.sin(a), ox = Math.sin(i * 5) * 0.045, oz = Math.cos(i * 3) * 0.045; p.push(ox - x * 0.006, 0, oz - z * 0.006, ox + x * 0.006, 0, oz + z * 0.006, ox + z * 0.012, 0.026 + i * 0.004, oz + x * 0.012); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); } blade.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); blade.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); }
  const blades = light ? 16000 : 60000, straw = new THREE.Color(christmas ? "#8fb0a4" : "#8bab45"), lawnAt = new THREE.Vector2();
  const spotOf = (i) => { const near = steady(i * 7) ** 1.7, z = 6 - 24 * near; return [(steady(i * 7 + 1.3) * 2 - 1) * (4 + (6 - z) * 0.75), z]; };
  // Lit as if it faced the sky, like the turf below it. Otherwise half the blades would be black.
  const upright = (m) => { const before = m.onBeforeCompile; m.onBeforeCompile = (shader) => { before(shader); shader.fragmentShader = shader.fragmentShader.replace("#include <normal_fragment_maps>", "normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);"); }; return m; };
  const lawnBlades = many(blade, upright(moving(new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide }), `transformed.x+=sin(time*1.7+instanceMatrix[3].x*.8+instanceMatrix[3].z*.5)*position.y*.25*sway;`)), blades, (d, i) => {
    const near = steady(i * 7) ** 1.7, z = 6 - 24 * near, x = (steady(i * 7 + 1.3) * 2 - 1) * (4 + (6 - z) * 0.75);
    d.position.set(Math.abs(x) < 1.55 ? Math.sign(x || 1) * (1.55 + steady(i) * 3) : x, 0, z); d.rotation.y = steady(i + 8) * 6.3;
    d.scale.setScalar((0.6 + steady(i + 3) * 0.8) * (1 - near ** 4)); // shorter and shorter with distance, so there is no edge
  }, (i) => { lawnAt.fromArray(spotOf(i)); return tint.set("#2f7a34").lerp(straw, steady(i + 21) ** 3 * 0.45).multiplyScalar(1.05 + 0.28 * mown(lawnAt.x, lawnAt.y)); });
  lawnBlades.receiveShadow = true;

  let snowfall;
  if (christmas) {
    const firs = [0.155, 0.27, 0.43, 0.6, 0.8, 1.02].flatMap((a, i) => [[-a, BOUNDARY + 5, 0.62 + steady(i) * 0.14], [a, BOUNDARY + 5, 0.62 + steady(i + 9) * 0.14]]);
    const pine = join(...[0, 1, 2, 3].map((k) => [new THREE.ConeGeometry(2.1 - k * 0.45, 2.5, 9).translate(0, 1.9 + k * 1.25, 0), [0.1, 0.42 - k * 0.02, 0.22]]), ...[0, 1, 2, 3].map((k) => [new THREE.ConeGeometry(1.35 - k * 0.3, 1.5, 9).translate(0, 2.45 + k * 1.25, 0), [0.88, 0.94, 1]]), [new THREE.CylinderGeometry(0.3, 0.36, 1.2, 7).translate(0, 0.4, 0), [0.3, 0.18, 0.1]]);
    const stand = (d, [a, r, s]) => { d.position.set(Math.sin(a) * r, 0, CENTRE - Math.cos(a) * r); d.scale.setScalar(s); };
    many(pine, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }), firs.length, (d, i) => stand(d, firs[i]));
    const each = 16;
    many(new THREE.IcosahedronGeometry(0.15, 1), moving(new THREE.MeshBasicMaterial(), `transformed*=.6+.4*mix(1.,step(-.2,sin(time*3.+instanceMatrix[3].y*9.+instanceMatrix[3].x)),sway);`), firs.length * each, (d, i) => {
      const [a, r, s] = firs[Math.floor(i / each)], k = i % each, up = k / each, w = 2 * (1 - up) * s, t = k * 2.4;
      d.position.set(Math.sin(a) * r + Math.sin(t) * w, (1.3 + up * 5.4) * s, CENTRE - Math.cos(a) * r + Math.abs(Math.cos(t)) * w); if (k === each - 1) d.scale.setScalar(2.1);
    }, (i) => tint.set(BULBS[i % each === each - 1 ? 0 : i % 4]).multiplyScalar(5));
    many(new THREE.IcosahedronGeometry(1, 0), moving(new THREE.MeshBasicMaterial({ color: "#eef4ff", transparent: true, opacity: 0.85 }), ``), light ? 700 : 1700, (d, i) => { d.position.set((steady(i) * 2 - 1) * 26, steady(i + 40) * 16, 7 - steady(i + 90) * 46 - 5); d.scale.setScalar(0.012 + steady(i + 7) * 0.018); });
    snowfall = copies.at(-1); const flakes = snowfall.material; flakes.onBeforeCompile = (s) => { s.uniforms.time = clock; s.uniforms.sway = sway; s.vertexShader = `uniform float time,sway;\n${s.vertexShader}`.replace("#include <project_vertex>", `vec4 w=instanceMatrix*vec4(transformed,1.);float q=instanceMatrix[3].x*9.;float drop=mod(instanceMatrix[3].y-time*(.9+fract(q)*.9)*sway,16.);w.y+=drop-instanceMatrix[3].y;w.x+=sin(time*.8*sway+q)*.5;vec4 mvPosition=viewMatrix*w;gl_Position=mvPosition.z>-3.5?vec4(9.,9.,9.,1.):projectionMatrix*mvPosition;`); };
  }
  stats.copies = copies.reduce((n, m) => n + m.count, 0);

  // ---- Floodlight towers, and 4. the beams they throw ----
  const towers = [-1, 1].map((side) => { const g = new THREE.Group(); figures.add(g, figures.box, "#3b4a68", [0, 11, 0], [0.7, 22, 0.7], undefined, "metal"); figures.add(g, figures.box, "#222e47", [0, 23.4, 0], [8.4, 4.6, 0.6], undefined, "metal"); for (let i = 0; i < 18; i++) { const m = new THREE.Mesh(figures.ball, lampGlow()); m.position.set((i % 6 - 2.5) * 1.3, 23.4 + (Math.floor(i / 6) - 1) * 1.35, 0.35); m.scale.set(0.5, 0.5, 0.2); g.add(m); } scene.add(g); return g; });
  function lampGlow() { return lampGlow.m ??= new THREE.MeshBasicMaterial({ color: new THREE.Color("#fff3d6").multiplyScalar(7), fog: false }); }
  const beams = [-1, 1].flatMap((side) => [[side * -9, 0, -34], [side * 30, 0, -40]].map(([x, y, z]) => ({ from: new THREE.Vector3(side * 20, 23.4, -88), to: new THREE.Vector3(x, y, z) })));

  // ---- 5. Planar reflections: the scene drawn again, upside down, as a faint sheen on the far grass, the way floodlit turf looks from low down ----
  const mirror = new Reflector(new THREE.PlaneGeometry(150, 120), { textureWidth: 512, textureHeight: 512, multisample: 0, clipBias: 0.002, shader: {
    uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, winter: { value: winter } },
    vertexShader: `uniform mat4 textureMatrix;varying vec4 at;varying vec3 p;void main(){at=textureMatrix*vec4(position,1.);p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform sampler2D tDiffuse;uniform float time,winter;varying vec4 at;varying vec3 p;${NOISE}${MOWN}
      void main(){float away=length(p.xz-vec2(0.,${CENTRE.toFixed(1)}));if(away>${(BOUNDARY - 0.2).toFixed(1)})discard;
        vec2 uv=at.xy/at.w;float grain=noise(p.xz*vec2(16.,5.));vec3 r=vec3(0.);float all=0.;
        // Grass smears a reflection up and down, so take a tall, thin set of samples.
        for(int i=0;i<9;i++){float k=(float(i)-4.+hash(gl_FragCoord.xy+float(i))-.5)/4.;float w=1.-abs(k)*.75;r+=min(texture2D(tDiffuse,uv+vec2((grain-.5)*.012,k*.09)).rgb,vec3(1.8))*w;all+=w;}
        float slope=normalize(cameraPosition-p).y,f=pow(1.-slope,5.);
        float strength=.1*f*smoothstep(12.,34.,distance(cameraPosition,p))*(1.+.4*mown(p.xz))*smoothstep(1.35,2.4,abs(p.x));
        gl_FragColor=vec4(r/all,clamp(strength,0.,.6));}`,
  } });
  mirror.material.transparent = true; mirror.material.depthWrite = false;
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, 0.035, -20); scene.add(mirror);
  mirror.renderOrder = 1; const reflect = mirror.onBeforeRender, hidden = [lawnBlades, snowfall].filter(Boolean);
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
    copies.forEach((m) => { m.visible = effects.instancing || !!m.userData.fixed; });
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
    const x = Math.min(half - 30, 330) / FOCAL * 98;
    towers.forEach((t, i) => t.position.set((i ? 1 : -1) * x, 0, -88.5));
    const room = Math.min(half / 400, 1) ** 1.5; // on a narrow screen the lamps are close to the pitch, so turn the glare down
    beamPass.walk.material.uniforms.power.value = room; bloomPass.strength = 0.08 + 0.12 * room;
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
    showBoard(state.board); if (!still) { boards.t.offset.x = (now / 1000 * 0.004) % 1; ribbon.t.offset.x = (now / 1000 * 0.12) % 1; }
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
    for (const { t } of [boards, ribbon, tv]) t.dispose(); surroundings.dispose(); mirror.dispose(); target.dispose(); composer.dispose(); beamPass.dispose(); bloomPass.dispose();
  }
  resize(); apply();
  return { draw, resize, ballAt, flight, sparksAt, apply, dispose };
}
