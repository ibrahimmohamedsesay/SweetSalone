// Renderer, sky, sun and moon light, environment reflections, fog and post-processing.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { clamp, lerp, sstep } from './util.js';

export const QUALITY = {
  low: { pr: 1, shadow: 0, post: false, chunkRes: 22, chunkR: 640, view: 1700, fogD: 1 / 1300, npc: 16, traffic: 24, parked: .85, trees: .4, grass: 0, bloom: 0, envEvery: 2 },
  std: { pr: Math.min(devicePixelRatio, 1.5), shadow: 1024, post: true, chunkRes: 36, chunkR: 900, view: 2600, fogD: 1 / 2300, npc: 32, traffic: 48, parked: 1.3, trees: .75, grass: .5, bloom: .22, envEvery: .5 },
  high: { pr: Math.min(devicePixelRatio, 2), shadow: 2048, post: true, chunkRes: 48, chunkR: 1150, view: 3600, fogD: 1 / 3000, npc: 52, traffic: 68, parked: 1.5, trees: 1, grass: 1, bloom: .25, envEvery: .25 },
};

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uSat: { value: 1.12 }, uContrast: { value: 1.06 }, uVig: { value: .28 }, uWarm: { value: .03 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uSat,uContrast,uVig,uWarm; varying vec2 vUv;
    void main(){ vec4 c=texture2D(tDiffuse,vUv); float l=dot(c.rgb,vec3(.2126,.7152,.0722)); c.rgb=mix(vec3(l),c.rgb,uSat); c.rgb=(c.rgb-.18)*uContrast+.18; c.rgb+=vec3(uWarm,uWarm*.4,-uWarm*.6)*l; float d=distance(vUv,vec2(.5)); c.rgb*=1.-uVig*smoothstep(.35,.85,d); gl_FragColor=c; }`,
};

export class Renderer {
  constructor(canvas, qname) {
    this.canvas = canvas; this.qname = qname; this.Q = QUALITY[qname];
    this.r = new THREE.WebGLRenderer({ canvas, antialias: qname !== 'low' && !this.Q.post, powerPreference: 'high-performance' });
    this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = .9; this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .3, this.Q.view + 400);
    this.scene.fog = new THREE.FogExp2(0xbcd3e3, this.Q.fogD);
    // sky dome with sun glow and drifting clouds, plus a small copy for reflections
    this.skyU = { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, time: { value: 0 }, cover: { value: .45 } };
    const skyMat = new THREE.ShaderMaterial({ uniforms: this.skyU, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * .99999; }',
      fragmentShader: `uniform vec3 top, hor, low, sunCol, cloud; uniform vec3 sunDir; uniform float time, cover; varying vec3 vD;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
        void main(){ vec3 d = normalize(vD); float y = d.y;
          vec3 col = y > 0. ? mix(hor, top, pow(clamp(y, 0., 1.), .55)) : mix(hor, low, clamp(-y * 6., 0., 1.));
          float sd = max(dot(d, normalize(sunDir)), 0.);
          col += sunCol * (pow(sd, 900.) * 40. + pow(sd, 18.) * .35 + pow(sd, 3.) * .12);
          if (y > 0.) { vec2 uv = d.xz / (y + .12) * 1.6 + vec2(time * .004, time * .0015); float c = fbm(uv); c = smoothstep(1. - cover, 1.02 - cover * .3, c) * smoothstep(0., .18, y);
            vec3 cc = cloud * (.75 + .35 * fbm(uv * 2. + 3.)) + sunCol * pow(sd, 6.) * .4; col = mix(col, cc, c * .9); }
          gl_FragColor = vec4(col, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat); this.sky.scale.setScalar(this.Q.view * .9); this.sky.frustumCulled = false; this.sky.renderOrder = -1; this.scene.add(this.sky);
    this.envScene = new THREE.Scene(); this.envSky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), skyMat); this.envSky.scale.setScalar(50); this.envScene.add(this.envSky);
    this.pmrem = new THREE.PMREMGenerator(this.r); this.envRT = null; this.envAt = -99; this.envDay = -1; this.envDusk = -1;
    // lights
    this.sun = new THREE.DirectionalLight(0xfff1dc, 3); this.scene.add(this.sun, this.sun.target);
    this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .12;
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x6b5a40, .8); this.scene.add(this.hemi);
    // stars
    const sp = new Float32Array(2400 * 3); for (let i = 0; i < 2400; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u); sp[i * 3] = s * Math.cos(a); sp[i * 3 + 1] = Math.abs(u); sp[i * 3 + 2] = s * Math.sin(a); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.scale.setScalar(this.Q.view * .8); this.scene.add(this.stars);
    this.nightDome = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), new THREE.MeshBasicMaterial({ color: 0x07101f, transparent: true, opacity: 0, side: THREE.BackSide, fog: false, depthWrite: false })); this.nightDome.scale.setScalar(this.Q.view * .85); this.nightDome.renderOrder = 0; this.scene.add(this.nightDome); this.stars.renderOrder = 1;
    this.sunDir = new THREE.Vector3(); this.dayK = 1; this.nightK = 0;
    this.fill = new THREE.PointLight(0xffd9a8, 0, 18, 1.6); this.scene.add(this.fill);
    this.apply(qname);
    addEventListener('resize', () => this.resize());
  }
  apply(qname) {
    this.qname = qname; const Q = this.Q = QUALITY[qname];
    this.r.setPixelRatio(Q.pr); this.r.setSize(innerWidth, innerHeight);
    this.r.shadowMap.enabled = !!Q.shadow; this.sun.castShadow = !!Q.shadow;
    if (Q.shadow) { this.sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; } const s = Q.shadow > 1500 ? 85 : 60; Object.assign(this.sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 900 }); this.sun.shadow.camera.updateProjectionMatrix(); this.shadowExt = s; this.sun.shadow.normalBias = s * 2 / Q.shadow * 2.6; this.sun.shadow.bias = -.0008; }
    this.scene.fog.density = Q.fogD; this.camera.far = Q.view + 400; this.camera.updateProjectionMatrix(); this.sky.scale.setScalar(Q.view * .9); this.stars.scale.setScalar(Q.view * .8);
    if (Q.post) {
      if (!this.composer) {
        this.composer = new EffectComposer(this.r, new THREE.WebGLRenderTarget(innerWidth * Q.pr, innerHeight * Q.pr, { type: THREE.HalfFloatType, samples: 4 }));
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), Q.bloom, .55, .92); this.composer.addPass(this.bloom);
        this.grade = new ShaderPass(GradeShader); this.composer.addPass(this.grade);
        this.composer.addPass(new OutputPass());
      }
      this.composer.setPixelRatio(Q.pr); this.composer.setSize(innerWidth, innerHeight); this.bloom.strength = Q.bloom;
    }
    this.scene.traverse(o => { if (o.material && o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } });
  }
  resize() { this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.r.setSize(innerWidth, innerHeight); if (this.composer) this.composer.setSize(innerWidth, innerHeight); }
  // hours 0..24; focus = player position
  updateSky(hours, focus, gameT) {
    const a = (hours - 6.9) / 12 * Math.PI; // Freetown: sunrise ~6:55, sunset ~18:55
    this.sunDir.set(Math.cos(a), Math.sin(a) * 1.15 - .04, .38).normalize();
    const day = sstep(-.12, .3, this.sunDir.y), dusk = clamp(1 - Math.abs(this.sunDir.y - .05) / .22, 0, 1) * sstep(-.2, 0, this.sunDir.y);
    this.dayK = day; this.nightK = 1 - day;
    const sunUp = this.sunDir.y > -.05;
    const ld = sunUp ? this.sunDir : this.moonDir || (this.moonDir = new THREE.Vector3(-.35, .8, .3).normalize());
    this.sun.position.copy(focus).addScaledVector(ld, 400); this.sun.target.position.copy(focus);
    if (this.shadowExt) { const t = this.shadowExt * 2 / this.Q.shadow; this.sun.target.position.x = Math.round(focus.x / t) * t; this.sun.target.position.z = Math.round(focus.z / t) * t; this.sun.position.copy(this.sun.target.position).addScaledVector(ld, 400); }
    this.sun.intensity = sunUp ? lerp(.4, 3.1, day) : .3;
    this.sun.color.setRGB(1, lerp(.62, .95, day), lerp(.42, .86, day)); if (!sunUp) this.sun.color.setRGB(.55, .65, 1);
    this.hemi.intensity = lerp(.14, .62, day); this.hemi.color.setRGB(lerp(.35, .75, day), lerp(.42, .85, day), lerp(.7, 1, day)); this.hemi.groundColor.setRGB(lerp(.1, .42, day), lerp(.09, .36, day), lerp(.08, .26, day));
    const U = this.skyU; U.sunDir.value.copy(this.sunDir); U.time.value = gameT;
    const C = (h) => new THREE.Color(h);
    U.top.value.copy(C(0x050b1a)).lerp(C(0x2a6fc0), day).lerp(C(0x3b4f8c), dusk * .6);
    U.hor.value.copy(C(0x16223a)).lerp(C(0x9cc3e4), day).lerp(C(0xf0a35a), dusk * .8);
    U.low.value.copy(C(0x0b1220)).lerp(C(0x6d8aa3), day);
    U.sunCol.value.copy(C(0x000000)).lerp(C(0xfff0d0), sstep(-.1, .1, this.sunDir.y)).lerp(C(0xff8a3a), dusk * .7);
    U.cloud.value.copy(C(0x1a2233)).lerp(C(0xf4f6f8), day).lerp(C(0xf4b58a), dusk * .6);
    const fc = U.hor.value.clone().lerp(C(0x8aa6bd), day * .25); this.scene.fog.color.copy(fc); this.r.setClearColor(fc);
    { const cx = this.camera.position.x - focus.x, cz = this.camera.position.z - focus.z, l = Math.hypot(cx, cz) || 1; this.fill.position.set(focus.x + cx / l * 1.8, focus.y + 2.6, focus.z + cz / l * 1.8); } this.fill.intensity = (1 - day) * 9;   // a soft light on the side of you the camera sees
    this.stars.material.opacity = sstep(.05, .24, -this.sunDir.y) * .9; this.stars.position.copy(this.camera.position); this.sky.position.copy(this.camera.position); this.nightDome.position.copy(this.camera.position); this.nightDome.material.opacity = 0; this.nightDome.scale.setScalar(this.Q.view * .85);
    this.r.toneMappingExposure = lerp(1.15, .6, day);
    if (gameT - this.envAt > this.Q.envEvery || !this.envRT || Math.abs(day - this.envDay) > .04 || Math.abs(dusk - this.envDusk) > .06) { this.envAt = gameT; this.envDay = day; this.envDusk = dusk; const rt = this.pmrem.fromScene(this.envScene, 0, .1, 100); if (this.envRT) this.envRT.dispose(); this.envRT = rt; this.scene.environment = rt.texture; }
    if (this.grade) { this.grade.uniforms.uWarm.value = .02 + dusk * .05; }
    // inside a building: lamps instead of the sun
    if (this.indoor) { this.sun.intensity *= .12; this.hemi.intensity = Math.max(this.hemi.intensity, .38); this.r.toneMappingExposure = lerp(1.05, .9, day); this.fill.intensity = Math.max(this.fill.intensity, 3); }
  }
  render() { if (this.Q.post && this.composer) this.composer.render(); else this.r.render(this.scene, this.camera); }
}
