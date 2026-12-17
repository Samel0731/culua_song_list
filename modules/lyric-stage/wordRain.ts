import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { PlaybackSample } from '@/modules/player/PlayerContext';
import { videoId } from '@/modules/content/featuredWorks';
import { disposeObject } from '@/modules/lyric-stage/dispose';
import { clamp, ease, motifBuilders, random, smooth } from './motifs';
import { rainCharacters, type LyricScene } from './scenes';
import { beatAt, bulletTimeAt, chapterAt, chapterStarts, entranceFor, keyLines, laserPatternAt, litWindowsAt, lyricAt, lyricBlock, lyricFit, titleLineSeconds, type Entrance } from './timeline';

export interface StageCallbacks {
  onTime: (seconds: number) => void; onChapter: (index: number) => void;
  onPlaying: (playing: boolean) => void; onFollow: (following: boolean) => void; onError: () => void;
}
export interface StageOptions { reducedMotion: boolean; fontFamily: string; readPlayback: () => PlaybackSample | null }
export interface StageRuntime {
  play: () => void; pause: () => void; seek: (seconds: number) => void; seconds: () => number; dispose: () => void;
}

interface Glyph { texture: THREE.CanvasTexture; paint: (family: string) => void }
function glyph(char: string, size: number, color: string, halo: string): Glyph {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const paint = (family: string) => {
    if (!g) return;
    const px = size * .62, x = size / 2, y = size / 2 + px * .04;
    g.clearRect(0, 0, size, size); g.font = `900 ${px}px ${family}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = color; g.shadowColor = halo;
    g.shadowBlur = px * .16; g.fillText(char, x, y); g.shadowBlur = 0; g.fillText(char, x, y);
    texture.needsUpdate = true;
  };
  return { texture, paint };
}

// Lyrics fall as rain and form the current line at its supplied MV time. The official player supplies the clock.
export function mountWordRain(host: HTMLElement, data: LyricScene, callbacks: StageCallbacks, options: StageOptions): StageRuntime {
  const { reducedMotion, fontFamily, readPlayback } = options;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const cleanup: (() => void)[] = [];
  let cleaned = false;
  const dispose = () => {
    if (cleaned) return;
    cleaned = true;
    for (const release of cleanup.reverse()) { try { release(); } catch { /* Release the remaining resources even after context loss. */ } }
  };
  const fail = () => { dispose(); callbacks.onError(); };
  cleanup.push(() => { renderer.setAnimationLoop(null); renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove(); });

  const duration = data.durationSeconds, starts = chapterStarts(data), count = data.zones.length, last = count - 1, official = videoId(data.officialVideoUrl);
  let seconds = 0, playing = false, following = false, previous = -1, shownSecond = -1, shownChapter = -1, fall = 0;
  let slamAge = 99, impactAge = 99, cueAge = 99, lastBeat = -1, kick = 0, warp = 0, before = 0, lag = 0;
  const slamAt = new THREE.Vector3();
  const setPlaying = (next: boolean) => { if (playing !== next) { playing = next; callbacks.onPlaying(next); } };
  const motion = reducedMotion ? .25 : 1;

  try {
    const narrow = window.innerWidth < 700;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, narrow ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    // The sunrise logo is clipped at the waterline.
    renderer.localClippingEnabled = true;
    const canvas = renderer.domElement;
    const lost = (event: Event) => { event.preventDefault(); fail(); };
    canvas.addEventListener('webglcontextlost', lost);
    cleanup.push(() => canvas.removeEventListener('webglcontextlost', lost));
    host.appendChild(canvas);

    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, .1, 800);
    cleanup.push(() => disposeObject(scene));
    const nightColor = new THREE.Color(data.sky.night[0]), dawnColor = new THREE.Color(data.sky.dawn[0]).lerp(new THREE.Color(data.sky.dawn[1]), .5).multiplyScalar(.5), background = new THREE.Color();
    scene.background = background;
    const fog = new THREE.FogExp2(nightColor, .018); scene.fog = fog;
    // Words stay below the bloom threshold; only lasers, rings and the sun bloom.
    const composer = new EffectComposer(renderer), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 1.2, .55, .7);
    // A final pass splits the colours, zoom-blurs and tears the picture on every hit.
    const fx = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uSplit: { value: 0 }, uZoom: { value: 0 }, uGlitch: { value: 0 }, uTime: { value: 0 }, uFreeze: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uSplit; uniform float uZoom; uniform float uGlitch; uniform float uTime; uniform float uFreeze; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main() {
          vec2 uv = vUv; float tick = floor(uTime * 14.), band = floor(uv.y * 22.);
          uv.x += (hash(vec2(band, tick)) - .5) * step(.8, hash(vec2(band * 1.7, tick + 3.))) * uGlitch * .14;
          vec2 centre = uv - .5; vec3 colour = vec3(0.);
          for (int i = 0; i < 8; i++) {
            vec2 at = .5 + centre * (1. - uZoom * float(i) * .016), split = centre * uSplit;
            colour += vec3(texture2D(tDiffuse, at + split).r, texture2D(tDiffuse, at).g, texture2D(tDiffuse, at - split).b);
          }
          colour = colour / 8. + (hash(vUv * 917. + fract(uTime)) - .5) * .014;
          // Frozen time drains the colour towards a cold silver and deepens the vignette.
          float grey = dot(colour, vec3(.299, .587, .114));
          colour = mix(colour, grey * vec3(.82, .92, 1.12), uFreeze * .6);
          colour *= smoothstep(1.05 - uFreeze * .15, .35 - uFreeze * .1, length(vUv - .5));
          gl_FragColor = vec4(max(colour, 0.), 1.);
        }`,
    });
    composer.addPass(new RenderPass(scene, camera)); composer.addPass(bloom); composer.addPass(fx); composer.addPass(new OutputPass());
    cleanup.push(() => { bloom.dispose(); fx.dispose(); composer.dispose(); });

    const zStation = (k: number) => -26 - k * 44, sunZ = zStation(last) - 54, xPath = (z: number) => Math.sin(z * .018) * 5;
    const additive = (color: THREE.ColorRepresentation, opacity = 0) => new THREE.MeshBasicMaterial({
      color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });

    // Still night water that mirrors the same sky the words fall from. Slow swells break up the reflection,
    // a road of glitter runs towards the moon (towards the sun at dawn), and key lines send a ripple across it.
    const ripples = Array.from({ length: 6 }, () => ({ x: 0, z: 0, age: 99, power: 0 }));
    let nextRipple = 0;
    const ripple = (at: THREE.Vector3, power: number) => { const r = ripples[nextRipple++ % ripples.length]; r.x = at.x; r.z = at.z; r.age = 0; r.power = power; };
    const waterShader = {
      name: 'NightWater',
      uniforms: {
        color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uTime: { value: 0 },
        uRipples: { value: ripples.map(() => new THREE.Vector4()) }, uGlitterDir: { value: new THREE.Vector3(0, .2, -1) },
        uGlitterColor: { value: new THREE.Color() }, uTint: { value: new THREE.Color() },
      },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vWorld;
        #include <common>
        #include <logdepthbuf_pars_vertex>
        void main() {
          vUv = textureMatrix * vec4(position, 1.); vec4 world = modelMatrix * vec4(position, 1.); vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; uniform float uTime; uniform vec4 uRipples[6];
        uniform vec3 uGlitterDir; uniform vec3 uGlitterColor; uniform vec3 uTint; varying vec4 vUv; varying vec3 vWorld;
        #include <logdepthbuf_pars_fragment>
        float overlay(float base, float blend) { return base < .5 ? 2. * base * blend : 1. - 2. * (1. - base) * (1. - blend); }
        void main() {
          #include <logdepthbuf_fragment>
          vec2 p = vWorld.xz, g = vec2(0.); float crest = 0.;
          // Slow swells from four directions, as slopes of summed waves.
          g += vec2(.8, .6) * cos(dot(p, vec2(.8, .6)) * 1.3 + uTime * 1.1) * .05;
          g += vec2(-.5, .86) * cos(dot(p, vec2(-.5, .86)) * 2.1 + uTime * 1.5) * .035;
          g += vec2(.3, -.95) * cos(dot(p, vec2(.3, -.95)) * 3.7 + uTime * 2.2) * .02;
          g += vec2(-.9, -.4) * cos(dot(p, vec2(-.9, -.4)) * 6.3 + uTime * 2.9) * .012;
          // Ripples: each a ring of waves running outwards and dying away.
          for (int i = 0; i < 6; i++) {
            vec4 r = uRipples[i]; if (r.w <= 0.) continue;
            vec2 d = p - r.xy; float dist = length(d) + .001, k = dist - r.z * 7., env = exp(-k * k * .35) * r.w;
            g += d / dist * cos(k * 2.6) * env * .35; crest += max(sin(k * 2.6), 0.) * env;
          }
          vec3 n = normalize(vec3(-g.x, 1., -g.y));
          vec4 coord = vUv; coord.xy += g * .25 * coord.w;
          vec3 base = texture2DProj(tDiffuse, coord).rgb;
          vec3 colour = vec3(overlay(base.r, color.r), overlay(base.g, color.g), overlay(base.b, color.b));
          vec3 ray = reflect(-normalize(cameraPosition - vWorld), n);
          float glitter = exp((clamp(dot(ray, uGlitterDir), -1., 1.) - 1.) * 700.);
          gl_FragColor = vec4(colour + uGlitterColor * glitter * 1.6 + uTint * crest * .35, 1.);
        }`,
    };
    const mirrorSize = narrow ? 512 : 1024;
    const floor = new Reflector(new THREE.PlaneGeometry(1400, 1400), { clipBias: .003, textureWidth: mirrorSize, textureHeight: mirrorSize, color: 0x6a6478, shader: waterShader });
    floor.rotation.x = -Math.PI / 2; floor.position.z = -150; scene.add(floor);
    cleanup.push(() => floor.dispose());
    const waterUniforms = (floor.material as THREE.ShaderMaterial).uniforms;
    const veilMaterial = new THREE.MeshBasicMaterial({ color: nightColor, transparent: true, opacity: .3, depthWrite: false });
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), veilMaterial); veil.rotation.x = -Math.PI / 2; veil.position.set(0, .02, -150); scene.add(veil);

    const glyphs = new Set<Glyph>();

    // Kana rain: one glyph atlas, every drop a point sprite that can be blown outwards by a burst.
    const atlasCanvas = document.createElement('canvas'); atlasCanvas.width = atlasCanvas.height = 1024;
    const atlasContext = atlasCanvas.getContext('2d');
    const atlas = new THREE.CanvasTexture(atlasCanvas);
    const paintAtlas = (family: string) => {
      if (!atlasContext) return;
      atlasContext.clearRect(0, 0, 1024, 1024); atlasContext.font = `900 96px ${family}`;
      atlasContext.textAlign = 'center'; atlasContext.textBaseline = 'middle'; atlasContext.fillStyle = '#fff';
      rainChars.forEach((char, i) => atlasContext.fillText(char, (i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 68));
      atlas.needsUpdate = true;
    };
    // The rain is made only of characters from the owner's lyric lines; with no lines there is no rain.
    const rainChars = rainCharacters(data);
    const rnd = random(12345), drops = rainChars.length ? narrow ? 2800 : 4600 : 0;
    const positions = new Float32Array(drops * 3), glyphIndex = new Float32Array(drops), speeds = new Float32Array(drops), phases = new Float32Array(drops);
    for (let i = 0; i < drops; i++) {
      const z = 30 - rnd() * (30 - sunZ + 30);
      positions.set([xPath(z) + (rnd() - .5) * 60, rnd() * 30, z], i * 3); glyphIndex[i] = Math.floor(rnd() * rainChars.length); speeds[i] = .6 + rnd() * 1.6; phases[i] = rnd() * 30;
    }
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    rainGeometry.setAttribute('aGlyph', new THREE.BufferAttribute(glyphIndex, 1));
    rainGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    rainGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    const rainUniforms = {
      uFall: { value: 0 }, uTime: { value: 0 }, uScale: { value: 400 }, uPulse: { value: 0 }, uAtlas: { value: atlas },
      uColor: { value: new THREE.Color('#9f8ccc') }, uBurst: { value: new THREE.Vector3() }, uBurstPower: { value: 0 },
    };
    const rain = new THREE.Points(rainGeometry, new THREE.ShaderMaterial({
      uniforms: rainUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aGlyph; attribute float aSpeed; attribute float aPhase;
        uniform float uFall; uniform float uScale; uniform float uTime; uniform float uPulse; uniform vec3 uBurst; uniform float uBurstPower;
        varying float vGlyph; varying float vAlpha;
        void main() {
          vec3 p = position; float h = 30.; p.y = mod(p.y - uFall * aSpeed + aPhase, h);
          p.x += sin(uTime * .3 + aPhase) * .9 + sin(uTime * 1.1 + aPhase * 3.) * .15; p.z += cos(uTime * .23 + aPhase * 1.3) * .5;
          vec3 away = p - uBurst; float d = length(away);
          p += normalize(away + vec3(0., .001, 0.)) * uBurstPower * 14. * smoothstep(28., 0., d);
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          gl_PointSize = uScale * (.32 + aSpeed * .12) * (1. + uPulse * .5) / -mv.z; gl_Position = projectionMatrix * mv; vGlyph = aGlyph;
          vAlpha = smoothstep(0., 2.5, p.y) * smoothstep(h, h - 5., p.y) * smoothstep(90., 30., -mv.z);
        }`,
      fragmentShader: `uniform sampler2D uAtlas; uniform vec3 uColor; varying float vGlyph; varying float vAlpha;
        void main() {
          vec2 cell = vec2(mod(vGlyph, 8.), floor(vGlyph / 8.));
          float a = texture2D(uAtlas, vec2((cell.x + gl_PointCoord.x) / 8., 1. - (cell.y + gl_PointCoord.y) / 8.)).a * vAlpha;
          if (a < .02) discard;
          gl_FragColor = vec4(uColor * a, a);
        }`,
    }));
    rain.frustumCulled = false; scene.add(rain);

    // A soft dark pool behind each sung line, like a subtitle shadow, so the words stay readable over city lights and lasers.
    const shadeCanvas = document.createElement('canvas'); shadeCanvas.width = shadeCanvas.height = 128;
    const shadeContext = shadeCanvas.getContext('2d');
    if (shadeContext) {
      const fade = shadeContext.createRadialGradient(64, 64, 0, 64, 64, 64);
      fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(.55, 'rgba(0,0,0,.75)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      shadeContext.fillStyle = fade; shadeContext.fillRect(0, 0, 128, 128);
    }

    // Words slam together out of the rain one character at a time and blow apart when their part ends.
    const word = (text: string, z: number, y: number, color: string, entrance: Entrance) => {
      const block = lyricBlock(text), { rows, step, size: height } = block, group = new THREE.Group(), total = [...rows.join('')].length;
      // Where each character starts: scattered in front, dropped from above, straight ahead, from one side, or from below.
      const side = rnd() < .5 ? -1 : 1;
      const start = (home: THREE.Vector3) => entrance === 'burst' ? new THREE.Vector3((rnd() - .5) * 30, (rnd() - .3) * 16, 8 + rnd() * 14)
        : entrance === 'drop' ? home.clone().add(new THREE.Vector3(0, 9 + rnd() * 4, 0))
          : entrance === 'zoom' ? home.clone().add(new THREE.Vector3(0, 0, 10))
            : entrance === 'sweep' ? home.clone().add(new THREE.Vector3(side * (18 + rnd() * 4), 0, 0))
              : home.clone().add(new THREE.Vector3(0, -5, 2));
      const lag = entrance === 'zoom' ? .03 : entrance === 'sweep' ? .05 : .08;
      const shadeMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadeCanvas), color: '#05040a', transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 });
      const shade = new THREE.Mesh(new THREE.PlaneGeometry(block.width + height * 2.2, block.height + height * 1.6), shadeMaterial);
      shade.renderOrder = 9; group.add(shade);
      const items = rows.flatMap((row, r) => [...row].map((char, i, chars) => {
        const made = glyph(char, 256, '#d6cce3', color); made.paint(fontFamily); glyphs.add(made);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(height, height), new THREE.MeshBasicMaterial({ map: made.texture, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: 0 }));
        // Lyrics draw over every prop, so nothing on stage can hide a character.
        mesh.renderOrder = 10;
        group.add(mesh);
        const home = new THREE.Vector3((i - (chars.length - 1) / 2) * step, ((rows.length - 1) / 2 - r) * height * 1.05, 0);
        return { mesh, made, home, from: start(home), to: new THREE.Vector3(home.x * 3 + (rnd() - .5) * 14, 8 + rnd() * 14, -8 - rnd() * 14), spin: (rnd() - .5) * 8 };
      }));
      group.position.set(xPath(z), y, z); scene.add(group);
      let landed = 0;
      // Returns the characters that reached their place this frame.
      return { group, width: block.width, height: block.height, entrance, dispose() {
        group.removeFromParent(); disposeObject(group);
        for (const item of items) glyphs.delete(item.made);
      }, set(gather: number, scatter: number): THREE.Mesh[] {
        group.visible = gather > 0 && scatter < 1;
        shadeMaterial.opacity = .55 * clamp(gather * 1.5) * (1 - scatter);
        const fresh: THREE.Mesh[] = [];
        let count = 0;
        items.forEach(({ mesh, home, from, to, spin }, i) => {
          const a = ease(clamp(gather * (1 + total * lag) - i * lag)), b = ease(clamp(scatter * 1.2 - (items.length - i) * .03)), rest = 1 - a;
          if (a >= 1) { count++; if (count > landed) fresh.push(mesh); }
          if (!group.visible) return;
          mesh.position.copy(from).lerp(home, a).lerp(to, b);
          if (entrance === 'burst') mesh.rotation.set(0, spin * .3 * rest, spin * rest + spin * b);
          else if (entrance === 'drop') mesh.rotation.set(0, 0, spin * .06 * rest + spin * b);
          else if (entrance === 'sweep') mesh.rotation.set(0, -side * 1.2 * rest, spin * b);
          else if (entrance === 'flip') mesh.rotation.set(Math.PI * rest, 0, spin * b);
          else mesh.rotation.set(0, 0, spin * b);
          mesh.scale.setScalar((entrance === 'burst' ? 1 + rest * 2.2 : entrance === 'zoom' ? 1 + rest * 4 : 1) + b);
          (mesh.material as THREE.MeshBasicMaterial).opacity = .9 * a * (1 - b);
        });
        landed = count;
        return fresh;
      } };
    };
    const anchors = data.zones.map((_, k) => new THREE.Vector3(xPath(zStation(k) - 4), 5.2, zStation(k) - 4));
    // Keep only the current line's GPU resources, rather than allocating the entire song's glyphs.
    let title: ReturnType<typeof word> | null = null, titleSeconds = -1, titleKey = false;
    const keys = keyLines(data);

    // Motifs beside each part, drawn as glowing outlines; the sunrise stays solid.
    const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const motifs = data.zones.map((zone, k) => {
      const piece = motifBuilders[zone.motif](zone.color), z = zStation(k) - 2, across = k % 2 ? 1 : -1;
      // The sun comes up in the middle of the frame but far away on the horizon, behind the city skyline, huge as through a long lens,
      // rather than out of the near water.
      if (piece.sun) { piece.group.position.set(xPath(sunZ), 0, sunZ - 200); piece.group.scale.setScalar(8); scene.add(piece.group); return { piece, outline: null, level: 0 }; }
      const outline = new THREE.LineBasicMaterial({ color: new THREE.Color(zone.color).multiplyScalar(1.6), transparent: true, opacity: 0 });
      const meshes: THREE.Mesh[] = [];
      piece.group.traverse(object => { if (object instanceof THREE.Mesh && !object.userData.keep) meshes.push(object); });
      for (const mesh of meshes) { mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), outline)); mesh.material = hidden; }
      piece.group.position.set(xPath(z) + across * 5.2, 0, z); piece.group.rotation.y = -across * .5; piece.group.scale.setScalar(.95);
      scene.add(piece.group);
      return { piece, outline, level: 0 };
    });

    // Lasers fanned out from the floor on both sides, and searchlights from above, travelling with the camera.
    const rig = new THREE.Group(); scene.add(rig);
    const laserMaterial = additive('#ffffff'), lasers: THREE.Mesh[] = [];
    const laserGeometry = new THREE.BoxGeometry(.05, .05, 90); laserGeometry.translate(0, 0, -45);
    for (let i = 0; i < 12; i++) {
      const laser = new THREE.Mesh(laserGeometry, laserMaterial);
      laser.position.set((i % 2 ? 1 : -1) * (7 + (i >> 1) * 1.6), .1, -6 - (i >> 1) * 3);
      laser.userData.seed = i; rig.add(laser); lasers.push(laser);
    }
    // Searchlight cones fade out towards their base and towards their silhouette, so they read as light, not as solids.
    const beamUniforms = { uColor: { value: new THREE.Color() }, uOpacity: { value: 0 } };
    const beamMaterial = new THREE.ShaderMaterial({
      uniforms: beamUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
        void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.); vNormal = normalMatrix * normal; vView = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; varying vec3 vNormal; varying vec3 vView;
        void main() { float facing = clamp(abs(dot(normalize(vNormal), normalize(vView))), 1e-4, 1.), along = clamp(vUv.y, 1e-4, 1.);
          float a = clamp(uOpacity * pow(facing, 2.5) * pow(along, 2.2), 0., 1.); gl_FragColor = vec4(uColor * a, a); }`,
    });
    const beams: THREE.Mesh[] = [];
    const beamGeometry = new THREE.ConeGeometry(2.4, 26, 40, 1, true); beamGeometry.translate(0, -13, 0);
    for (let i = 0; i < 4; i++) { const beam = new THREE.Mesh(beamGeometry, beamMaterial); beam.position.set((i - 1.5) * 6, 24, -14); beam.userData.seed = i; rig.add(beam); beams.push(beam); }

    // A fan of lasers fired from the horizon behind the words.
    const fan = new THREE.Group(), fanLasers: THREE.Mesh[] = []; fan.position.set(0, 3, -70); rig.add(fan);
    for (let i = 0; i < 16; i++) { const laser = new THREE.Mesh(laserGeometry, laserMaterial); laser.userData.seed = i; fan.add(laser); fanLasers.push(laser); }

    // Across the water, a city of other people awake on the same night. Its windows light up as the night goes on,
    // flood outwards from the middle when the title is sung, and go dark at dawn. It travels with the camera like a far horizon.
    const cityCount = narrow ? 170 : 260, citySeeds = new Float32Array(cityCount);
    const cityGeometry = new THREE.BoxGeometry(1, 1, 1); cityGeometry.translate(0, .5, 0);
    cityGeometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(citySeeds, 1));
    const cityUniforms = {
      uLit: { value: 0 }, uFront: { value: -1 }, uTime: { value: 0 }, uBody: { value: new THREE.Color() },
      uWarm: { value: new THREE.Color('#ffc98a') }, uSoft: { value: new THREE.Color('#ffe6c2') }, uCool: { value: new THREE.Color('#dde8ff') }, uScreen: { value: new THREE.Color('#7f9fff') },
    };
    const city = new THREE.InstancedMesh(cityGeometry, new THREE.ShaderMaterial({
      uniforms: cityUniforms,
      vertexShader: `attribute float aSeed; varying vec3 vLocal; varying vec3 vFacing; varying float vSeed;
        void main() { vec4 local = instanceMatrix * vec4(position, 1.); vLocal = local.xyz; vFacing = normal; vSeed = aSeed;
          gl_Position = projectionMatrix * modelViewMatrix * local; }`,
      fragmentShader: `uniform float uLit; uniform float uFront; uniform float uTime; uniform vec3 uBody; uniform vec3 uWarm; uniform vec3 uSoft; uniform vec3 uCool; uniform vec3 uScreen;
        varying vec3 vLocal; varying vec3 vFacing; varying float vSeed;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          vec3 colour = uBody * (.75 + .25 * clamp(vLocal.y / 30., 0., 1.));
          if (abs(vFacing.y) < .5) {
            vec2 w = vec2((abs(vFacing.x) > .5 ? vLocal.z : vLocal.x) * .55, vLocal.y * .42), cell = floor(w), f = fract(w);
            float pane = step(.18, f.x) * step(f.x, .82) * step(.3, f.y) * step(f.y, .78) * step(1., w.y);
            // An office tower lights whole floors in one cold white; elsewhere the three windows of a flat share one lamp.
            float office = step(.8, vSeed);
            vec2 room = office > .5 ? vec2(0., cell.y) : vec2(floor(cell.x / 3.), cell.y);
            float h = hash(room + vSeed * 91.7 + vFacing.xz * 13.), d = clamp(abs(vLocal.x) / 170., 0., 1.);
            float lit = step(h * .75 + d * .25, uLit + .015 * sin(uTime * .3 + h * 60.));
            float k = hash(room * 1.3 + vSeed * 7.);
            vec3 lamp = office > .5 ? uCool : k < .55 ? uWarm : k < .85 ? uSoft : k < .95 ? uCool : uScreen;
            float q = (d - uFront) * 7., front = uFront < 0. ? 0. : exp(-q * q);
            // Curtains dim the top of each pane a little; the distance haze takes some of the light.
            colour += mix(lamp, uBody, .2) * pane * lit * (.5 + .08 * hash(cell + 3.1)) * (.85 + .15 * f.y) * (1. + front * 1.2);
          }
          gl_FragColor = vec4(colour, 1.);
        }`,
    }), cityCount);
    const placing = new THREE.Object3D();
    for (let i = 0; i < cityCount; i++) {
      const x = (rnd() * 2 - 1) * 190, low = .3 + .7 * smooth(8, 60, Math.abs(x));
      placing.position.set(x, 0, -100 - rnd() * 45);
      placing.scale.set(4 + rnd() * 9, (4 + rnd() * rnd() * 28) * low, 4 + rnd() * 8); placing.updateMatrix();
      city.setMatrixAt(i, placing.matrix); citySeeds[i] = rnd();
    }
    city.frustumCulled = false; rig.add(city);

    // Stars over the same sky, mirrored in the water, fading at dawn.
    const starCount = narrow ? 700 : 1200, starPositions = new Float32Array(starCount * 3), starSeeds = new Float32Array(starCount);
    for (let i = 0; i < starCount; i++) {
      const across = (rnd() - .5) * Math.PI * 1.4, up = .03 + rnd() * rnd() * 1.1, r = 330;
      starPositions.set([Math.sin(across) * Math.cos(up) * r, Math.sin(up) * r, -Math.cos(across) * Math.cos(up) * r], i * 3); starSeeds[i] = rnd();
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeometry.setAttribute('aSeed', new THREE.BufferAttribute(starSeeds, 1));
    const starUniforms = { uTime: { value: 0 }, uScale: { value: renderer.getPixelRatio() * 1.5 }, uOpacity: { value: 1 }, uColor: { value: new THREE.Color('#d8d0ff') } };
    const stars = new THREE.Points(starGeometry, new THREE.ShaderMaterial({
      uniforms: starUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uScale; varying float vTwinkle;
        void main() { vTwinkle = .55 + .45 * sin(uTime * (.6 + aSeed * 2.) + aSeed * 40.);
          gl_PointSize = uScale * (.8 + aSeed * 1.6); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying float vTwinkle;
        void main() { float a = smoothstep(1., 0., length(gl_PointCoord - .5) * 2.) * vTwinkle * uOpacity * .8; if (a < .01) discard; gl_FragColor = vec4(uColor * a, a); }`,
    }));
    stars.frustumCulled = false; rig.add(stars);

    // A large low moon to the left of the words; it sinks and fades as the sun comes up.
    const moonUniforms = { uColor: { value: new THREE.Color('#f4ecff') }, uOpacity: { value: 1 } };
    const moon = new THREE.Mesh(new THREE.PlaneGeometry(58, 58), new THREE.ShaderMaterial({
      uniforms: moonUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
        void main() { vec2 c = (vUv - .5) * 2.; float r = length(c), disk = smoothstep(.34, .31, r);
          float shade = .82 + .18 * sin(c.x * 9. + 1.3) * sin(c.y * 7. - .4), halo = exp(-r * 3.5) * .45 * (1. - disk) * smoothstep(1., .7, r);
          float a = (disk * shade + halo) * uOpacity; gl_FragColor = vec4(uColor * a, a); }`,
    }));
    moon.position.set(-58, 40, -250); rig.add(moon);

    // Water columns: like the CO2 cannons of a live stage, spray blasts up from the water on key lines and at each new part.
    // Built from a standard material and a fade texture (no custom shader), so no GPU can turn them into invalid pixels.
    const jetCanvas = document.createElement('canvas'); jetCanvas.width = 4; jetCanvas.height = 128;
    const jetContext = jetCanvas.getContext('2d');
    if (jetContext) {
      for (let y = 0; y < 128; y++) {
        const up = 1 - y / 127, puff = .75 + .25 * Math.sin(y * .45) * Math.sin(y * .13);
        const level = Math.round(255 * Math.pow(up, 1.3) * puff);
        jetContext.fillStyle = `rgb(${level},${level},${level})`; jetContext.fillRect(0, 127 - y, 4, 1);
      }
    }
    const jetTexture = new THREE.CanvasTexture(jetCanvas);
    cleanup.push(() => jetTexture.dispose());
    const jetGeometry = new THREE.CylinderGeometry(1.8, .3, 16, 28, 1, true); jetGeometry.translate(0, 8, 0);
    const jets = [-11, -7, 7, 11].map((x, i) => {
      const material = new THREE.MeshBasicMaterial({
        color: '#dce8ff', alphaMap: jetTexture, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const mesh = new THREE.Mesh(jetGeometry, material);
      mesh.position.set(x, 0, -2 - (i % 2) * 3); mesh.visible = false; rig.add(mesh);
      return { mesh, material, age: 99, delay: Math.abs(x) < 9 ? 0 : .09, seed: i };
    });
    const blast = () => { for (const jet of jets) jet.age = -jet.delay; };

    // Sparks: rings that burst towards the camera where a character lands.
    const sparks = Array.from({ length: 12 }, () => {
      const material = additive('#ffffff'), mesh = new THREE.Mesh(new THREE.RingGeometry(.8, 1, 48), material);
      scene.add(mesh); return { mesh, material, age: 99 };
    });
    let nextSpark = 0;
    const spark = (at: THREE.Vector3) => { const s = sparks[nextSpark++ % sparks.length]; s.mesh.position.copy(at); s.age = 0; };

    // Warp streaks rushing past between parts.
    const streaks = narrow ? 260 : 420, streakBase = new Float32Array(streaks * 6), streakTail = new Float32Array(streaks * 2);
    for (let i = 0; i < streaks; i++) {
      const angle = rnd() * Math.PI * 2, radius = 3 + rnd() * 16, x = Math.cos(angle) * radius, y = 4 + Math.sin(angle) * radius * .7, z = rnd() * 80;
      streakBase.set([x, y, z, x, y, z], i * 6); streakTail[i * 2 + 1] = 1;
    }
    const streakGeometry = new THREE.BufferGeometry();
    streakGeometry.setAttribute('position', new THREE.BufferAttribute(streakBase, 3));
    streakGeometry.setAttribute('aTail', new THREE.BufferAttribute(streakTail, 1));
    const streakUniforms = { uOffset: { value: 0 }, uLength: { value: 6 }, uColor: { value: new THREE.Color() }, uOpacity: { value: 0 } };
    const warpLines = new THREE.LineSegments(streakGeometry, new THREE.ShaderMaterial({
      uniforms: streakUniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute float aTail; uniform float uOffset; uniform float uLength; varying float vFade;
        void main() { vec3 p = position; p.z = mod(p.z + uOffset, 80.) - 80. - aTail * uLength; vFade = (1. - aTail) * smoothstep(-80., -50., p.z);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
      fragmentShader: 'uniform vec3 uColor; uniform float uOpacity; varying float vFade; void main() { float a = uOpacity * vFade; gl_FragColor = vec4(uColor * a, a); }',
    }));
    warpLines.frustumCulled = false; scene.add(warpLines);

    // Shock rings on the water where a key line lands or a part begins, each with a ripple.
    const rings = Array.from({ length: 6 }, () => {
      const material = additive('#ffffff'), mesh = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 96), material);
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = .06; scene.add(mesh);
      return { mesh, material, age: 99, power: 0 };
    });
    let nextRing = 0;
    const ring = (at: THREE.Vector3, power: number) => { const r = rings[nextRing++ % rings.length]; r.mesh.position.set(at.x, .06, at.z); r.age = 0; r.power = power; ripple(at, power); };

    const sunTarget = new THREE.Vector3(xPath(sunZ), 10, sunZ);
    const paintAll = (family: string) => { paintAtlas(family); for (const made of glyphs) made.paint(family); };
    paintAll(fontFamily);
    // Repaint once the Japanese web font has arrived; until then the system serif stands in.
    const allText = data.lyrics.map(line => line.text).join('');
    document.fonts?.load(`900 64px ${fontFamily}`, allText).then(() => { if (!cleaned) paintAll(fontFamily); }).catch(() => { /* keep the fallback glyphs */ });

    const sunPiece = motifs[last].piece.sun, liftDir = new THREE.Vector3();
    const titleTimes = titleLineSeconds(data), glitterAt = new THREE.Vector3(), glitterDir = new THREE.Vector3(), sunDir = new THREE.Vector3();
    const orbitDir = new THREE.Vector3(), orbitPivot = new THREE.Vector3(), orbitOffset = new THREE.Vector3(), worldUp = new THREE.Vector3(0, 1, 0);
    const look = new THREE.Vector3(), landing = new THREE.Vector3(), tint = new THREE.Color(), part = new THREE.Color(), warm = new THREE.Color('#fff1dc'), lilac = new THREE.Color('#cfc2ee'), flash = new THREE.Color();
    const draw = (time: number, delta: number) => {
      const { index, progress } = chapterAt(starts, duration, seconds), isFinal = index === last;
      sunPiece?.getWorldPosition(sunTarget);
      const daylight = smooth(duration * .7, duration * .98, seconds);
      // Frozen time on the title lines: everything that drifts slows almost to a stop.
      const bullet = bulletTimeAt(data, seconds), still = bullet.amount * motion;
      if (playing) lag += delta * .95 * still;
      const flow = seconds - lag, flowTime = time - lag, pace = 1 - .95 * still;
      if (index !== shownChapter) {
        // A new part: slam its words in where they stand.
        if (playing && seconds > before && seconds - before < .5) { slamAge = 0; slamAt.copy(anchors[index]); ring(slamAt, 1); blast(); }
        shownChapter = index; callbacks.onChapter(index);
      }
      slamAge += delta; impactAge += delta;
      const slam = Math.exp(-slamAge * 2.4) * motion, impact = Math.exp(-impactAge * 9) * motion, glitch = Math.exp(-slamAge * 5) * motion;
      const beat = beatAt(data, seconds);
      if (beat && playing && beat.beat !== lastBeat) lastBeat = beat.beat;
      // A pulse whenever a sung line starts, unless the time jumped (a seek) rather than played through it; only key lines send a floor ring.
      cueAge += delta;
      const started = playing && seconds > before && seconds - before < .5 ? data.lyrics.findIndex(line => line.seconds > before && line.seconds <= seconds) : -1;
      if (started >= 0) { cueAge = 0; if (keys.has(started)) { ring(anchors[index], .7); blast(); } }
      before = seconds;
      const cue = Math.exp(-cueAge * 3.5) * motion;
      // The beat is a soft pulse, strongest on each bar, so the light does not strobe on every beat.
      kick = Math.max(beat ? Math.exp(-beat.phase * 3) * (beat.beat % 4 === 0 ? .5 : .12) * motion : 0, cue * .7);
      const energy = clamp(.4 + .45 * smooth(0, .9, progress) + (isFinal ? .3 * smooth(.2, .6, progress) : 0) + .4 * slam);

      part.set(data.zones[index].color);
      flash.copy(part).multiplyScalar(.18 * slam);
      // Dawn stays a dusky mauve so the sun, the words and the lasers keep their contrast.
      background.copy(nightColor).lerp(dawnColor, daylight).add(flash);
      fog.color.copy(background); fog.density = .018 - daylight * .009; veilMaterial.color.copy(background);
      // The city's windows: more as the night goes on, a wave outwards from the middle as each title line is sung.
      const titleAt = titleTimes.find(at => seconds >= at && seconds < at + 4);
      cityUniforms.uLit.value = litWindowsAt(data, seconds); cityUniforms.uFront.value = titleAt === undefined ? -1 : (seconds - titleAt) / 2.5;
      cityUniforms.uTime.value = time; cityUniforms.uBody.value.copy(background).multiplyScalar(.55);
      bloom.strength = (1.1 + slam * 1.1 + kick * .25 + impact * .12) * (1 - .4 * daylight); bloom.threshold = .7 + .1 * daylight;

      // The rain speeds up with the energy and rises as light at dawn; in the upside-down part the turned camera makes it rise.
      const flipIndex = data.zones.findIndex(zone => zone.motif === 'inverted');
      const flip = index === flipIndex ? ease(smooth(.15, .4, progress)) - ease(smooth(.7, .92, progress)) : 0;
      const direction = isFinal ? 1 - 1.5 * smooth(.2, .6, progress) : reducedMotion ? 1 - 2 * flip : 1;
      fall += direction * delta * (2 + energy * 5) * motion * pace;
      rainUniforms.uFall.value = fall; rainUniforms.uTime.value = flowTime * motion; rainUniforms.uPulse.value = kick + slam;
      rainUniforms.uBurst.value.copy(slamAt); rainUniforms.uBurstPower.value = Math.exp(-slamAge * 1.6) * motion;
      tint.copy(part).lerp(lilac, .5).lerp(warm, daylight).multiplyScalar(.7 + energy * .5); rainUniforms.uColor.value.lerp(tint, .05);

      motifs.forEach((motif, k) => {
        const [target, reached] = k < index ? [.22, 1] : k > index ? [0, 0] : [1, progress];
        motif.level += (target - motif.level) * .08;
        motif.piece.animate(time, motif.level, reached);
        if (motif.outline) motif.outline.opacity = .15 + motif.level * .85 * (.75 + kick * .25);
      });
      const active = lyricAt(data.lyrics, duration, seconds);
      if ((active?.line.seconds ?? -1) !== titleSeconds) {
        title?.dispose(); title = null; titleSeconds = active?.line.seconds ?? -1; titleKey = !!active && keys.has(data.lyrics.indexOf(active.line));
        canvas.setAttribute('aria-label', active?.line.text ?? '');
        if (active) {
          title = word(active.line.text, 0, 5.2, data.zones[index].color, entranceFor(data.lyrics.indexOf(active.line)));
        }
      }
      if (title && active) {
        // Even a one-second line has time to settle. Seeking into a line shows it immediately.
        const gatherSeconds = reducedMotion || !playing ? 0 : Math.min(.65, (active.end - active.line.seconds) * .2);
        const gather = gatherSeconds ? .1 + .9 * smooth(active.line.seconds, active.line.seconds + gatherSeconds, seconds) : 1;
        const fresh = title.set(gather, 0);
        // Characters that fall or flip in hit as they land, unless a seek dropped the whole line in at once; the gentler entrances only glide.
        // Only key lines throw a spark ring from each landing character.
        if (playing && fresh.length && fresh.length <= 2 && title.entrance !== 'zoom' && title.entrance !== 'sweep') {
          impactAge = 0;
          if (titleKey) for (const mesh of fresh) { mesh.getWorldPosition(landing); spark(landing); }
        }
      }

      // The camera dollies part to part, swings round the words with the energy, and is kicked by each slam.
      const z0 = index === 0 ? 6 : zStation(index) + 20, z1 = zStation(index) + 9;
      const z = isFinal ? z0 + (zStation(index) - 2 - z0) * ease(progress)
        : progress < .85 ? z0 + (z1 - z0) * ease(progress / .85) : z1 + (zStation(index + 1) + 20 - z1) * ease((progress - .85) / .15);
      const swing = Math.sin(seconds * .23 + index) * (1.5 + energy * 3) * motion, shake = slam * .7 + impact * .22;
      camera.position.set(xPath(z) + swing + (Math.random() - .5) * shake, 3 + Math.sin(time * .6) * .2 * motion + energy * .8 + (Math.random() - .5) * shake, z);
      look.set(xPath(z - 20), 4.4, z - 20);
      // At the end the camera turns towards the sunrise and tilts up a little, dropping the horizon below the middle,
      // and the words lift (see below), so the sun and the logo come up under the words instead of behind them.
      // Blend directions, not points: the sun is far away, so mixing positions would swing the camera straight at it.
      let lift = 0;
      if (isFinal) {
        const toward = smooth(.1, .6, progress); lift = toward;
        orbitDir.copy(look).sub(camera.position).normalize(); sunDir.copy(sunTarget).sub(camera.position).normalize();
        orbitDir.lerp(sunDir, toward).normalize(); orbitDir.y += toward * .17;
        look.copy(camera.position).addScaledVector(orbitDir.normalize(), 20);
      }
      camera.lookAt(look);
      // In frozen time the camera swings round the words and back, the way a bullet-time shot circles its subject.
      if (still > 0 && !reducedMotion) {
        camera.getWorldDirection(orbitDir); orbitPivot.copy(camera.position).addScaledVector(orbitDir, 20);
        orbitOffset.copy(camera.position).sub(orbitPivot).applyAxisAngle(worldUp, bullet.turn * 1.15); orbitOffset.y += bullet.turn * 3;
        camera.position.copy(orbitPivot).add(orbitOffset); camera.lookAt(orbitPivot);
      }
      camera.rotateZ((Math.sin(seconds * .31) * .06 * energy + slam * .12 * Math.sin(index * 2.1) + (Math.random() - .5) * impact * .03) * motion);
      // The upside-down part turns the whole world over.
      if (!reducedMotion) camera.rotateZ(Math.PI * flip);
      const baseFov = camera.aspect < .8 ? 68 : 50;
      camera.fov = baseFov + slam * 14 + impact * 3 - kick * 2.5; camera.updateProjectionMatrix();

      // Lasers and searchlights follow the camera and the colour of the part.
      rig.position.set(xPath(z - 18), 0, z - 18);
      // The main lasers take a different formation for each half of a part: from the floor, from the ceiling, rising across from the sides, or as a tunnel.
      const formation = laserPatternAt(index, progress);
      laserMaterial.color.copy(part).multiplyScalar(3.5);
      laserMaterial.opacity = clamp((energy - .35) * 1.4 + kick * .25 + slam * .7) * .7 * (1 - daylight * .4) * (.15 + .85 * formation.fade);
      lasers.forEach(laser => {
        const s = laser.userData.seed as number, sideSign = s % 2 ? 1 : -1, row = s >> 1, sway = Math.sin(flow * (.5 + s * .06) + s * 1.7);
        if (formation.pattern === 'floor') {
          laser.position.set(sideSign * (7 + row * 1.6), .1, -6 - row * 3);
          laser.rotation.set(.25 + Math.sin(flow * (.7 + s * .05) + s) * .35 + energy * .2, -sideSign * (.35 + sway * .45), 0);
        } else if (formation.pattern === 'ceiling') {
          laser.position.set((s / 11 - .5) * 22, 17, -8 - (s % 3) * 4);
          laser.rotation.set(-.35 - .2 * Math.sin(flow * .6 + s), sway * .5, 0);
        } else if (formation.pattern === 'cross') {
          laser.position.set(sideSign * 13, 1 + row * .6, -4);
          laser.rotation.set(.6 + row * .06 + Math.sin(flow * .8 + s) * .1, sideSign * (.45 + sway * .2), 0);
        } else {
          const angle = s / lasers.length * Math.PI * 2 + flow * .25 * motion;
          laser.position.set(Math.cos(angle) * 10, 6 + Math.sin(angle) * 6, 0);
          laser.rotation.set(-Math.sin(angle) * .1, Math.cos(angle) * .1, 0);
        }
      });
      beamUniforms.uColor.value.copy(part).lerp(warm, .3); beamUniforms.uOpacity.value = (.12 + energy * .3 + kick * .08 + slam * .4) * (1 - daylight * .6);
      beams.forEach(beam => { const s = beam.userData.seed as number; beam.rotation.set(Math.sin(flow * .4 + s) * .35, 0, Math.sin(flow * .33 + s * 2) * .45); });
      fan.rotation.z = flow * .35 * motion;
      fanLasers.forEach(laser => {
        const s = laser.userData.seed as number, angle = s / fanLasers.length * Math.PI * 2;
        laser.rotation.set(Math.sin(angle) * (.25 + energy * .25), Math.PI + Math.cos(angle) * (.35 + energy * .3), 0);
        laser.visible = laserMaterial.opacity > .01 && (s % 4 === 0 || (s % 2 === 0 && energy > .7) || slam > .3);
      });
      sparks.forEach(s => {
        s.age += delta; s.mesh.visible = s.age < .5; if (!s.mesh.visible) return;
        s.mesh.quaternion.copy(camera.quaternion); s.mesh.scale.setScalar(.4 + s.age * 9);
        s.material.color.copy(part).multiplyScalar(1.5); s.material.opacity = (1 - s.age / .5) * .55;
      });
      // Streaks rush past while the camera flies to the next part, and burst out on every slam.
      const flying = (isFinal ? 0 : smooth(.84, .9, progress) - smooth(.97, 1, progress)) * (1 - still), rush = Math.max(flying, slam);
      warp += delta * (25 + 160 * rush) * motion * pace;
      warpLines.position.set(camera.position.x, 0, camera.position.z);
      streakUniforms.uOffset.value = warp; streakUniforms.uLength.value = 2 + 18 * rush;
      streakUniforms.uColor.value.copy(part).lerp(warm, .2); streakUniforms.uOpacity.value = (.12 + .9 * rush) * (1 - daylight * .5);
      fx.uniforms.uTime.value = time;
      fx.uniforms.uSplit.value = (.0015 + energy * .002 + slam * .03 + impact * .005 + kick * .003 + flying * .012) * (reducedMotion ? .3 : 1);
      // The radial blur stays light while a lyric is on screen so the words never smear away.
      fx.uniforms.uZoom.value = (slam * .9 + impact * .3 + flying * .8) * motion * (title ? .35 : 1);
      fx.uniforms.uGlitch.value = glitch; fx.uniforms.uFreeze.value = bullet.amount;
      // Sky and water: stars and moon fade into the dawn, and the glitter road turns from the moon to the sun.
      starUniforms.uTime.value = flowTime; starUniforms.uOpacity.value = 1 - smooth(0, .6, daylight);
      moon.position.y = 40 - 34 * daylight; moon.quaternion.copy(camera.quaternion); moonUniforms.uOpacity.value = 1 - smooth(.3, .9, daylight);
      moon.getWorldPosition(glitterAt); glitterDir.copy(glitterAt).sub(camera.position).normalize();
      sunDir.copy(sunTarget).sub(camera.position).normalize(); glitterDir.lerp(sunDir, daylight).normalize();
      waterUniforms.uTime.value = flowTime * motion; waterUniforms.uGlitterDir.value.copy(glitterDir);
      waterUniforms.uGlitterColor.value.copy(lilac).lerp(warm, daylight).multiplyScalar(.9); waterUniforms.uTint.value.copy(part).multiplyScalar(.6);
      ripples.forEach((r, i) => {
        r.age += delta * pace;
        waterUniforms.uRipples.value[i].set(r.x, r.z, r.age, r.age < 5 ? r.power * Math.exp(-r.age * .7) * (1 - r.age / 5) : 0);
      });
      for (const jet of jets) {
        jet.age += delta * pace;
        const age = jet.age, on = age >= 0 && age < 1.8;
        jet.mesh.visible = on; if (!on) continue;
        const reach = smooth(0, .35, age), fade = 1 - smooth(.35, 1.8, age);
        jet.mesh.scale.set(1 + age * .35, .04 + .96 * reach, 1 + age * .35);
        jet.material.color.set('#dce8ff').lerp(part, .25);
        jet.material.opacity = .5 * fade * (.85 + .15 * Math.sin(flowTime * 28 + jet.seed * 2.3));
      }
      rings.forEach(r => {
        r.age += delta; const k = r.age;
        r.mesh.visible = k < 1.6; if (!r.mesh.visible) return;
        r.mesh.scale.setScalar(1 + k * 26 * (.6 + r.power * .4)); r.material.color.copy(part).multiplyScalar(2.5); r.material.opacity = (1 - k / 1.6) * r.power;
      });

      // Keep the current lyric ahead of the camera, square to the screen through every roll and flip,
      // and inside the safe area at the narrowest field of view the beat can reach.
      if (title) {
        camera.getWorldDirection(look);
        title.group.position.copy(camera.position).addScaledVector(look, 20);
        // At sunrise the words rise by an eighth of the view, still inside the safe area, to leave the sun clear.
        if (lift > 0) title.group.position.addScaledVector(liftDir.set(0, 1, 0).applyQuaternion(camera.quaternion), lift * .12 * 40 * Math.tan(camera.fov * Math.PI / 360));
        title.group.quaternion.copy(camera.quaternion);
        title.group.scale.setScalar(lyricFit(title, { fovDeg: baseFov - 3, aspect: camera.aspect, distance: 20 }));
      }
      composer.render(delta);
    };

    const resize = () => {
      const width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
      renderer.setSize(width, height); composer.setSize(width, height); composer.setPixelRatio(renderer.getPixelRatio());
      camera.aspect = width / height; camera.updateProjectionMatrix();
      rainUniforms.uScale.value = height * renderer.getPixelRatio() * .55;
    };
    resize();
    // Compile the shaders of effects that start hidden (the water columns) now, so they do not stall a frame when they first appear.
    const hiddenAtStart = jets.map(jet => jet.mesh);
    for (const object of hiddenAtStart) object.visible = true;
    renderer.compile(scene, camera);
    for (const object of hiddenAtStart) object.visible = false;
    const observer = new ResizeObserver(resize); observer.observe(host);
    cleanup.push(() => observer.disconnect());

    renderer.setAnimationLoop(now => {
      try {
        const delta = previous < 0 ? 0 : Math.min(.1, (now - previous) / 1000); previous = now;
        // Follow the site player whenever it is on this song's official MV.
        const sample = readPlayback(), follow = !!sample && videoId(sample.videoUrl) === official;
        // When the site player moves to another video the stage stops where it was, rather than running on over other audio.
        if (follow !== following) { following = follow; callbacks.onFollow(follow); if (!follow) setPlaying(false); }
        if (following && sample) {
          setPlaying(sample.playing);
          const target = Math.min(duration, sample.seconds);
          seconds = Math.max(0, target);
        } else if (playing) {
          seconds = Math.min(duration, seconds + delta); if (seconds >= duration) setPlaying(false);
        }
        draw(now / 1000, delta);
        const whole = Math.floor(seconds);
        if (whole !== shownSecond) { shownSecond = whole; callbacks.onTime(whole); }
      } catch { fail(); }
    });
  } catch (error) {
    dispose();
    throw error;
  }

  return {
    play: () => { if (seconds >= duration) seconds = 0; setPlaying(true); },
    pause: () => setPlaying(false),
    seek: next => { seconds = clamp(next, 0, duration); shownSecond = -1; },
    seconds: () => seconds,
    dispose,
  };
}
