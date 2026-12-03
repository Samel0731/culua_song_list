import * as THREE from 'three';
import type { Motif } from './scenes';

export interface MotifPiece {
  group: THREE.Object3D;
  // The sun, which the camera turns to at the end; other motifs are looked at through their group.
  sun?: THREE.Object3D;
  animate: (time: number, active: number, progress: number) => void;
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (x: number) => x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
export const smooth = (a: number, b: number, x: number) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
// Deterministic so every visit lays the scene out the same way.
export function random(seed: number) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

const PI = Math.PI;
// Fan logo supplied by the site owner, cut out of its background; width over height of the PNG (261 × 101).
export const fanLogo = { src: '/stage/culua-fan-logo.png', aspect: 261 / 101 } as const;
const solid = () => new THREE.MeshBasicMaterial();
const box = (w: number, h: number, d: number, material: THREE.Material = solid()) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
const glow = (color: THREE.ColorRepresentation, opacity: number) => new THREE.MeshBasicMaterial({
  color, opacity, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
// Meshes marked `keep` stay solid; every other mesh is drawn as glowing outlines by the stage.
const keep = <T extends THREE.Object3D>(object: T) => { object.userData.keep = true; return object; };

function boxes(): MotifPiece {
  const group = new THREE.Group();
  const spec = [[0, 0, 0, 1.6, 1, 1.2], [1.6, 0, .2, 1.2, 1.1, 1], [.6, 1.02, 0, 1.3, .9, 1], [-.1, 1.92, .1, 1, .8, .9], [1.5, 1.12, -.1, .9, .7, .8]];
  const items = spec.map(([x, y, z, w, h, d], i) => {
    const item = box(w, h, d); item.position.set(x - .8, y + h / 2, z); item.rotation.y = i % 2 ? .15 : -.1; group.add(item);
    const tag = box(w * .5, h * .3, .02); tag.position.z = d / 2 + .011; item.add(tag);
    return { item, rest: y + h / 2 };
  });
  return { group, animate(time, active, progress) {
    const settle = 1 - ease(progress);
    items.forEach(({ item, rest }, i) => { item.position.y = rest + settle * .6 * (i + 1); item.rotation.z = Math.sin(time * 1.3 + i) * .03 * active; });
  } };
}

function thermometer(): MotifPiece {
  const group = new THREE.Group();
  const glass = box(.64, 5, .64); glass.position.y = 3.6; group.add(glass);
  const bulb = new THREE.Mesh(new THREE.IcosahedronGeometry(.62, 1), solid()); bulb.position.y = .9; group.add(bulb);
  const liquidGeometry = new THREE.BoxGeometry(.3, 1, .3); liquidGeometry.translate(0, .5, 0);
  const liquid = new THREE.Mesh(liquidGeometry, solid()); liquid.position.y = 1.2; group.add(liquid);
  for (let i = 0; i < 10; i++) { const tick = box(i % 5 ? .25 : .45, .05, .05); tick.position.set(.5 + (i % 5 ? 0 : .1), 1.7 + i * .45, 0); group.add(tick); }
  const base = box(1.6, .3, 1.6); base.position.y = .15; group.add(base);
  return { group, animate(time, active, progress) {
    const swing = Math.sin(time * 2.1) * (1 - progress) * 1.6 + Math.sin(time * 5.3) * .2;
    liquid.scale.y = clamp(2.2 + active * swing, .4, 4.6);
  } };
}

function invertedLamp(color: string): MotifPiece {
  const group = new THREE.Group(), lamp = new THREE.Group(); group.add(lamp);
  const post = box(.18, 6, .18); post.position.y = 3; lamp.add(post);
  const arm = box(1.4, .12, .12); arm.position.set(.6, 5.95, 0); lamp.add(arm);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(.45, .5, 8, 1, true), solid()); shade.position.set(1.2, 5.7, 0); lamp.add(shade);
  const beamMaterial = glow(color, .06);
  const beam = keep(new THREE.Mesh(new THREE.ConeGeometry(1.7, 5.5, 24, 1, true), beamMaterial)); beam.position.set(1.2, 2.8, 0); lamp.add(beam);
  // Planted in the sky: the post hangs down and the light shines upwards.
  lamp.rotation.z = PI; lamp.position.y = 9.5;
  return { group, animate(time, active) {
    beamMaterial.opacity = .03 + active * .14 + Math.sin(time * 9) * .01 * active;
    lamp.rotation.x = Math.sin(time * .8) * .05 * active;
  } };
}

function puzzle(): MotifPiece {
  const group = new THREE.Group(), missing = new Set([2, 6, 9]), rnd = random(7);
  const pieces: { mesh: THREE.Mesh; home: THREE.Vector3; scatter: THREE.Vector3; spin: number }[] = [];
  for (let i = 0; i < 12; i++) {
    if (missing.has(i)) continue;
    const x = i % 4, y = Math.floor(i / 4), mesh = box(.94, .94, .18); group.add(mesh);
    pieces.push({ mesh, home: new THREE.Vector3(x - 1.5, y + 1.2, 0), scatter: new THREE.Vector3((rnd() - .5) * 6, rnd() * 3.5 + .8, rnd() * 3 + .5), spin: rnd() * 4 });
  }
  return { group, animate(time, _active, progress) {
    const k = ease(smooth(.1, .8, progress));
    pieces.forEach(({ mesh, home, scatter, spin }, i) => {
      mesh.position.lerpVectors(scatter, home, k); mesh.position.y += Math.sin(time + i) * .1 * (1 - k);
      mesh.rotation.set((1 - k) * spin, (1 - k) * spin * .7, 0);
    });
  } };
}

function door(color: string): MotifPiece {
  const group = new THREE.Group();
  for (const [w, h, x, y] of [[.25, 4.3, -1.25, 2.15], [.25, 4.3, 1.25, 2.15], [2.75, .25, 0, 4.3]]) { const part = box(w, h, .4); part.position.set(x, y, 0); group.add(part); }
  const beyondMaterial = glow(color, 0);
  const beyond = keep(new THREE.Mesh(new THREE.PlaneGeometry(2.25, 4.15), beyondMaterial)); beyond.position.set(0, 2.08, -.12); group.add(beyond);
  const hinge = new THREE.Group(); hinge.position.set(-1.12, 0, .02); group.add(hinge);
  const leaf = box(2.22, 4.12, .12); leaf.position.set(1.11, 2.08, 0); hinge.add(leaf);
  const spillMaterial = glow(color, 0);
  const spill = keep(new THREE.Mesh(new THREE.PlaneGeometry(2.3, 5), spillMaterial)); spill.rotation.x = -PI / 2; spill.position.set(0, .03, 2.5); group.add(spill);
  return { group, animate(_time, active, progress) {
    const open = ease(smooth(.15, .7, progress));
    hinge.rotation.y = -open * 1.9; spillMaterial.opacity = open * .35; beyondMaterial.opacity = active * (.1 + open * .6);
  } };
}

function sunrise(color: string): MotifPiece {
  const group = new THREE.Group();
  const sunMaterial = new THREE.MeshBasicMaterial({ color: '#ff9a52', fog: false }), low = new THREE.Color('#ff6a2c'), high = new THREE.Color('#ffd49a');
  const sun = keep(new THREE.Mesh(new THREE.SphereGeometry(2.4, 32, 16), sunMaterial)); group.add(sun);
  const haloMaterial = glow(color, .3);
  // The glow spreads along the horizon, as a low sun's does through the haze.
  const haloCanvas = document.createElement('canvas'); haloCanvas.width = haloCanvas.height = 128;
  const haloContext = haloCanvas.getContext('2d');
  if (haloContext) {
    const fade = haloContext.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(.3, 'rgba(255,255,255,.45)'); fade.addColorStop(1, 'rgba(255,255,255,0)');
    haloContext.fillStyle = fade; haloContext.fillRect(0, 0, 128, 128);
  }
  haloMaterial.map = new THREE.CanvasTexture(haloCanvas);
  const halo = keep(new THREE.Mesh(new THREE.PlaneGeometry(16, 16), haloMaterial)); halo.position.z = -.6; halo.scale.set(1.9, 1, 1); group.add(halo);
  // The fan logo rises in front of the sun as a dark silhouette and half-covers it. It draws over the far city
  // but is cut at the waterline, so it still comes up from the horizon.
  const logoTexture = new THREE.TextureLoader().load(fanLogo.src); logoTexture.colorSpace = THREE.SRGBColorSpace;
  const logo = keep(new THREE.Mesh(new THREE.PlaneGeometry(7, 7 / fanLogo.aspect),
    new THREE.MeshBasicMaterial({ color: '#120d1e', map: logoTexture, transparent: true, alphaTest: .05, depthWrite: false, depthTest: false, fog: false,
      clippingPlanes: [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)] })));
  logo.renderOrder = 5; group.add(logo);
  return { group, sun, animate(_time, _active, progress) {
    group.visible = progress > 0;
    const rise = ease(progress);
    // A low sun is deep orange and whitens as it climbs.
    // It climbs from behind the far skyline until it clears it.
    sun.position.y = -3 + rise * 7; sunMaterial.color.copy(low).lerp(high, rise).multiplyScalar(1.25); halo.position.y = Math.max(sun.position.y, 0); haloMaterial.opacity = .2 + rise * .3;
    logo.position.set(0, -5 + ease(smooth(.25, .75, progress)) * 7.4, 3);
  } };
}

export const motifBuilders: Record<Motif, (color: string) => MotifPiece> = {
  labels: boxes, thermometer, inverted: invertedLamp, puzzle, unknown: door, 'dawn-sun': sunrise,
};
