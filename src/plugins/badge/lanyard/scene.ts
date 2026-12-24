import * as THREE from "three";
import {
  buildCard,
  cardLayout,
  createCard,
  isDrawn,
  type CardLayout,
  type CardParts,
} from "./card.ts";
import { siteFont } from "./face.ts";
import { HARDWARE, type Hardware } from "./hardware.ts";
import { createStudio } from "./light.ts";
import type { LanyardCard, LanyardSettings } from "./looks.ts";
import { createLanyard, turned, type Body, type Lanyard, type Shape } from "./physics.ts";
import { CASTS, createWallShadow } from "./shadow.ts";
import { merged } from "./shapes.ts";
import {
  ROWS,
  TEXTILES,
  createRibbon,
  paintStrap,
  traceLoop,
  tracePath,
  weave,
  type Ribbon,
} from "./strap.ts";
import { brushed, createSurface, dressMetal, type Shared } from "./surface.ts";

/*
 * The lanyard on screen: builds the parts the settings ask for, moves them
 * with the simulation, draws them and passes the visitor's hand on to it.
 * Nothing is drawn while everything rests or the view is off screen, and a
 * slow device gets fewer pixels rather than fewer frames.
 */

export type LanyardScene = {
  /** Read the settings again and apply what changed. */
  apply: () => void;
  /** Turn the cards over, as a tap does (for the keyboard). */
  flip: () => void;
  /** Push the cards sideways, -1 to 1 (for the keyboard). */
  nudge: (way: number) => void;
  /** Bring the next card to the front, or the last one with -1. */
  next: (way: 1 | -1) => void;
  dispose: () => void;
};

const ANCHORS = { left: 0.27, center: 0.5, right: 0.73 } as const;
const FOV = 24;
/** Width of a strap whose `strapWidth` is 1. */
const STRAP = 0.36;
/** The surface behind the lanyard, where its shadow falls. */
const WALL = -0.17;
/** How far a card comes towards the viewer in the hand. */
const LIFT = 0.32;
const BEADS = 110;
/** Seconds a frame may take, on average, before pixels go. */
const SLOW_FRAME = 1 / 42;
/** Below this hardly anything is seen to move (see `stir`). */
const QUIET = 0.03;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const OUTLINE_VERTEX = /* glsl */ `
uniform float grow;
uniform float ahead;
void main() {
  vec4 at = vec4(position, 1.0);
  vec3 out3 = normal;
  #ifdef USE_INSTANCING
  at = instanceMatrix * at;
  out3 = mat3(instanceMatrix) * out3;
  #endif
  at.xyz += normalize(out3) * grow;
  at = modelViewMatrix * at;
  at.z += ahead;
  gl_Position = projectionMatrix * at;
}`;
const OUTLINE_FRAGMENT = /* glsl */ `
uniform vec3 ink;
void main() {
  gl_FragColor = vec4(ink, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * Mount the scene in `container` (which it fills). `read` returns the
 * current settings; call `apply` after they change. `onMiss` hears taps
 * beside the cards. Returns null where WebGL is unavailable.
 */
export function mountLanyard(
  container: HTMLElement,
  read: () => LanyardSettings,
  canvasClass: string,
  onMiss?: () => void,
): LanyardScene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  // Asking for errors waits for the graphics card at every first use.
  renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.className = canvasClass;
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  const studio = createStudio();
  scene.add(studio.key, studio.key.target);
  const wall = createWallShadow();
  scene.add(wall.mesh);
  const common: Shared = { ...studio.uniforms, drawn: { value: 0 } };
  const direction = studio.uniforms.keyDirection.value;
  const gleam = studio.uniforms.gleam.value;

  const lines = brushed();
  const bandMetal = createSurface(common, { normalMap: lines });
  const claspMetal = createSurface(common);
  const strapMap = document.createElement("canvas");
  const strapTexture = new THREE.CanvasTexture(strapMap);
  strapTexture.colorSpace = THREE.SRGBColorSpace;
  strapTexture.wrapT = THREE.RepeatWrapping;
  strapTexture.anisotropy = anisotropy;
  const cloth = createSurface(common, { map: strapTexture, toneMapped: false });
  const outline = (ahead: number) =>
    new THREE.ShaderMaterial({
      uniforms: { grow: { value: 0 }, ahead: { value: ahead }, ink: { value: new THREE.Color() } },
      vertexShader: OUTLINE_VERTEX,
      fragmentShader: OUTLINE_FRAGMENT,
      side: THREE.BackSide,
      toneMapped: false,
    });
  const ink = outline(0);
  /** Small parts take a finer line, which stays above the card they lie on. */
  const fine = outline(0.016);

  /** A part that throws and takes shadows, with its outline. */
  const part = (
    material: THREE.Material,
    parent: THREE.Object3D,
    pen: THREE.Material,
    mesh = new THREE.Mesh(),
  ) => {
    mesh.material = material;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.layers.enable(CASTS);
    const line = mesh instanceof THREE.InstancedMesh ? null : new THREE.Mesh(mesh.geometry, pen);
    if (line) {
      line.frustumCulled = false;
      mesh.add(line);
    }
    parent.add(mesh);
    return {
      mesh,
      set(geometry: THREE.BufferGeometry | null) {
        mesh.visible = Boolean(geometry);
        if (!geometry) return;
        if (mesh.geometry !== geometry) mesh.geometry.dispose();
        mesh.geometry = geometry;
        if (line) line.geometry = geometry;
      },
    };
  };

  const sleeve = new THREE.Group();
  const clasp = new THREE.Group();
  scene.add(sleeve, clasp);
  const sleeveBand = part(bandMetal, sleeve, ink);
  const sleeveClasp = part(claspMetal, sleeve, fine);
  const sleeveLoop = part(cloth, sleeve, ink);
  const claspPart = part(claspMetal, clasp, fine);
  const straps = [part(cloth, scene, ink), part(cloth, scene, ink)];
  let ribbons: Ribbon[] = [];
  let loop: Ribbon | null = null;
  const beadShape = new THREE.SphereGeometry(1, 18, 12);
  const beads = part(claspMetal, scene, fine, new THREE.InstancedMesh(beadShape, claspMetal, BEADS * 2));
  const beadMesh = beads.mesh as THREE.InstancedMesh;
  const path = new Float32Array(ROWS * 3);
  const faces = new Float32Array(ROWS * 3);

  type Card = CardParts & {
    lines: THREE.Mesh[];
    pictures: { front: HTMLImageElement | null; back: HTMLImageElement | null; logo: HTMLImageElement | null };
    imageKey: string;
    faceKey: string;
  };
  const cards: Card[] = [];
  let cardShape: ReturnType<typeof buildCard> | null = null;

  const loading = new Map<string, Promise<HTMLImageElement | null>>();
  const load = (url?: string) => {
    if (!url) return Promise.resolve(null);
    const known = loading.get(url);
    if (known) return known;
    const picture = new Promise<HTMLImageElement | null>((resolve) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });
    loading.set(url, picture);
    return picture;
  };

  let sim: Lanyard | null = null;
  let layout: CardLayout | null = null;
  let hardware: Hardware | null = null;
  let strapPicture: HTMLImageElement | null = null;
  let knit: ReturnType<typeof weave> = null;
  const applied: Record<string, string> = {};
  let strapWidth = STRAP;
  let alive = true;
  let ready = false;
  let visible = true;
  let raf = 0;
  let last = 0;
  let skipped = false;
  const view = { width: 1, height: 1, units: 1 };

  /** Whether `key` differs from the last time, remembering it. */
  const changed = (name: string, key: string) => {
    if (applied[name] === key) return false;
    applied[name] = key;
    return true;
  };

  const start = () => {
    if (raf || !visible || !alive || !ready) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  };

  const printStrap = () => {
    const s = read();
    const color = new THREE.Color(s.strapColor);
    const pale = color.r * 0.2126 + color.g * 0.7152 + color.b * 0.0722 > 0.32;
    strapTexture.dispose();
    const tiles = paintStrap(strapMap, s.strapMaterial, knit?.shadeCanvas, {
      color: s.strapColor,
      ink: TEXTILES[s.strapMaterial].stitched && !s.strapText ? "#d8b98a" : pale ? "#1b1c20" : "#f4f1ea",
      image: strapPicture,
      text: s.strapText,
      font: siteFont(),
    });
    strapTexture.repeat.set(1, 1 / tiles);
    strapTexture.needsUpdate = true;
    start();
  };

  const printCard = (card: Card, face: LanyardCard) => {
    if (!layout) return;
    card.paint(face, layout, card.pictures);
    start();
  };

  const syncCards = (s: LanyardSettings, reshaped: boolean) => {
    if (!layout) return;
    if (reshaped || !cardShape) {
      if (cardShape) Object.values(cardShape).forEach((geometry) => geometry.dispose());
      cardShape = buildCard(layout);
    }
    while (cards.length > s.cards.length) {
      const card = cards.pop()!;
      scene.remove(card.group);
      card.dispose();
    }
    while (cards.length < s.cards.length) {
      const parts = createCard(common, anisotropy);
      // Seen from the wall a card is its outline: one side will do.
      parts.meshes[0].layers.enable(CASTS);
      const lines = parts.meshes.map((mesh) => {
        const line = new THREE.Mesh(mesh.geometry, ink);
        mesh.add(line);
        return line;
      });
      scene.add(parts.group);
      cards.push({
        ...parts,
        lines,
        pictures: { front: null, back: null, logo: null },
        imageKey: "",
        faceKey: "",
      });
      reshaped = true;
    }
    if (reshaped)
      for (const card of cards) {
        card.shape(cardShape);
        card.lines.forEach((line, index) => {
          line.geometry = card.meshes[index].geometry;
        });
      }
    cards.forEach((card, index) => {
      const face = s.cards[index];
      card.dress(face, s);
      const imageKey = [face.frontImage, face.backImage, face.logo].join("|");
      const faceKey = JSON.stringify([face, layout!.width, layout!.height]);
      if (imageKey !== card.imageKey) {
        card.imageKey = imageKey;
        void Promise.all([load(face.frontImage), load(face.backImage), load(face.logo)]).then(
          ([front, back, logo]) => {
            if (!alive || card.imageKey !== imageKey) return;
            card.pictures = { front, back, logo };
            const now = read().cards[index];
            if (now) printCard(card, now);
          },
        );
      }
      if (faceKey !== card.faceKey) {
        card.faceKey = faceKey;
        printCard(card, face);
      }
    });
  };

  /** Everything that depends on the size of the view. */
  const frame = (s: LanyardSettings, entrance?: "none" | "top" | "left" | "right") => {
    if (!layout || !hardware) return;
    const aspect = view.width / view.height;
    let height = layout.height / clamp(s.size, 0.15, 0.9);
    const least = layout.width / 0.72;
    if (height * aspect < least) height = least / aspect;
    const width = height * aspect;
    view.units = height / view.height;
    camera.aspect = aspect;
    camera.position.set(0, 0, height / 2 / Math.tan((FOV * Math.PI) / 360));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    // A tall card hangs higher, so its foot stays in view.
    const foot = layout.height + height * 0.05;
    const top = Math.max(height / 2 - height * mix(0.12, 0.42, clamp(s.strapLength, 0, 1)), foot - height / 2);
    const swivel = top - layout.hole.drop + hardware.hook;
    // High enough that the strap's cut ends stay out of sight.
    const end = Math.max(height / 2 + Math.max(0.24, strapWidth / 2 + 0.12), swivel + hardware.mouth + 0.3);
    const drop = end - swivel - hardware.mouth;
    const textile = TEXTILES[s.strapMaterial];
    const pitch = layout.thickness + 0.012;
    const shape: Shape = {
      bands: s.strapStyle === "v" ? 2 : 1,
      anchor: [((ANCHORS[s.anchor] ?? 0.5) - 0.5) * width, end, 0],
      spread: clamp(s.strapSpread, 0, 1) * drop,
      drop,
      mouth: hardware.mouth,
      hook: hardware.hook,
      play: Math.max(0.002, layout.hole.height / 2 - hardware.wire),
      width: strapWidth,
      ply: strapWidth * textile.ply,
      card: {
        width: layout.width,
        height: layout.height,
        thickness: layout.thickness,
        hole: layout.hole.drop,
      },
      cards: s.cards.length,
      pitch,
      fan: s.cards.length > 1 ? 0.1 : 0,
    };
    const feel = {
      gravity: clamp(s.gravity, 0, 3),
      stretch: mix(0.03, 0.34, clamp(s.elasticity, 0, 1)),
      damping: clamp(s.damping, 0, 1),
      breeze: still ? 0 : clamp(s.breeze, 0, 1),
    };
    if (sim) {
      sim.feel = feel;
      sim.reshape(shape, entrance);
    } else {
      sim = createLanyard(shape, feel, entrance);
      // Without an entrance everything hangs at rest from the first picture.
      const most = entrance !== "none" ? 0 : feel.breeze ? 120 : 480;
      for (let i = 0; i < most && sim.calm < 0.3; i++) sim.step(1 / 60);
    }

    studio.uniforms.hung.value.set(shape.anchor[0], swivel - layout.height / 2);
    // The shadow camera holds the hook and the cards round it.
    const { key } = studio;
    const reach = Math.hypot(layout.width / 2, layout.height) + 0.35;
    key.target.position.set(shape.anchor[0], swivel - 0.5, 0);
    Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 14 });
    key.shadow.camera.updateProjectionMatrix();
    wall.set(s.shadowColor, s.shadow ? clamp(s.shadowStrength, 0, 1) : 0, clamp(s.shadowSoftness, 0, 1));
    wall.mesh.visible = s.shadow && s.shadowStrength > 0;
    wall.fit(width, height, WALL, direction);
  };

  const apply = () => {
    if (!alive) return;
    const s = read();
    const textile = TEXTILES[s.strapMaterial];
    const flat = s.shading === "flat";
    strapWidth = STRAP * clamp(s.strapWidth, 0.4, 2) * textile.width;
    const bands = s.strapStyle === "v" ? 2 : 1;

    studio.set(s.lightAngle, clamp(s.lightSoftness, 0, 1));
    common.drawn.value = flat ? 1 : 0;
    for (const pen of [ink, fine]) {
      pen.uniforms.grow.value = clamp(s.outline, 0, 1) * (pen === ink ? 0.034 : 0.019);
      pen.uniforms.ink.value.set(s.outlineColor);
      pen.visible = s.outline > 0;
    }

    dressMetal(bandMetal, "band", s);
    dressMetal(claspMetal, "clasp", s);

    const rebuilt = changed(
      "hardware",
      [s.hardware, s.strapMaterial, strapWidth, bands, s.cards.length, s.cardThickness].join(),
    );
    if (rebuilt || !hardware) {
      const build = HARDWARE[s.hardware] ?? HARDWARE.clasp;
      const input = { width: strapWidth, ply: strapWidth * textile.ply, bands, stack: 0 };
      layout = cardLayout(s, build(input).hole);
      const pitch = layout.thickness + 0.012;
      input.stack = ((s.cards.length - 1) / 2) * pitch + layout.thickness / 2;
      hardware = build(input);
      sleeveBand.set(merged(hardware.upper.band));
      sleeveClasp.set(merged(hardware.upper.clasp));
      claspPart.set(merged(hardware.lower.clasp));

      const chain = s.strapMaterial === "chain";
      const thin = chain ? strapWidth * 0.36 : strapWidth;
      ribbons.forEach((ribbon) => ribbon.geometry.dispose());
      ribbons = straps.slice(0, bands).map(() => createRibbon(ROWS, thin, strapWidth * textile.ply, textile.round));
      straps.forEach((strap, index) => {
        strap.set(ribbons[index]?.geometry ?? null);
        strap.mesh.material = chain ? claspMetal : cloth;
      });
      loop = null;
      if (hardware.loop) {
        const { from, bar, around } = hardware.loop;
        const ply = strapWidth * textile.ply;
        const traced = traceLoop(from, bar, around, ply);
        loop = createRibbon(traced.rows, strapWidth * 0.98, ply, textile.round);
        loop.lay(traced.path, traced.faces, traced.rows);
      }
      sleeveLoop.set(loop?.geometry ?? null);
      sleeveLoop.mesh.material = chain ? claspMetal : cloth;
      if (chain) scene.add(beadMesh);
      else scene.remove(beadMesh);
      beadMesh.count = 0;
    }

    layout = cardLayout(s, hardware.hole);
    const reshaped = changed("card", layout.key);
    syncCards(s, reshaped);

    if (changed("textile", s.strapMaterial)) {
      knit?.normalMap.dispose();
      knit = weave(s.strapMaterial);
      cloth.normalMap = knit?.normalMap ?? null;
      cloth.needsUpdate = true;
      applied.print = "";
    }
    cloth.setValues({
      clearcoat: 0,
      clearcoatRoughness: 0,
      sheen: 0,
      metalness: 0,
      specularIntensity: 0.5,
      ...(flat ? { roughness: 1, specularIntensity: 0 } : textile.look),
    });
    cloth.normalScale.setScalar(flat ? 0 : 1);
    cloth.sheenColor.set(s.strapColor).lerp(new THREE.Color("#ffffff"), 0.4);
    cloth.userData.shine.value = flat ? 0 : 1;
    cloth.userData.lean.value = 0.62;
    if (changed("strapImage", s.strapImage ?? ""))
      void load(s.strapImage).then((image) => {
        if (!alive || (read().strapImage ?? "") !== applied.strapImage) return;
        strapPicture = image;
        printStrap();
      });
    if (changed("print", [s.strapColor, s.strapText, s.strapMaterial].join("|"))) printStrap();

    const framing = [
      layout.key, s.size, s.anchor, s.strapLength, s.strapSpread, s.strapStyle, strapWidth, s.hardware,
      s.gravity, s.elasticity, s.damping, s.breeze, s.cards.length, view.width, view.height, s.lightAngle,
      s.shadow, s.shadowStrength, s.shadowSoftness, s.shadowColor, s.strapMaterial,
    ].join("|");
    if (changed("frame", framing)) frame(s, sim ? undefined : s.intro && !still ? s.introFrom : "none");
    canvas.style.touchAction = s.interactive ? "pan-y" : "auto";
    start();
  };

  const front = new THREE.Vector3();
  const follow = (object: THREE.Object3D, body: Body) => {
    object.position.fromArray(body.at);
    if (body.spin) object.quaternion.fromArray(body.spin.turn);
  };

  const beadAt = new THREE.Matrix4();
  /** Thread beads along a traced band, evenly from the sleeve up. */
  const threadBeads = (from: number) => {
    const radius = strapWidth / 2;
    const step = radius * 2.16;
    let count = from;
    let left = step * 0.5;
    for (let row = ROWS - 1; row > 0 && count < BEADS * 2; row--) {
      const a = row * 3;
      const b = a - 3;
      const dx = path[b] - path[a];
      const dy = path[b + 1] - path[a + 1];
      const dz = path[b + 2] - path[a + 2];
      const run = Math.hypot(dx, dy, dz);
      while (left <= run && count < BEADS * 2) {
        const t = left / run;
        beadAt.makeScale(radius, radius, radius).setPosition(path[a] + dx * t, path[a + 1] + dy * t, path[a + 2] + dz * t);
        beadMesh.setMatrixAt(count++, beadAt);
        left += step;
      }
      left -= run;
    }
    return count;
  };

  const draw = () => {
    if (!sim) return;
    follow(sleeve, sim.sleeve);
    follow(clasp, sim.clasp);
    cards.forEach((card, index) => {
      follow(card.group, sim!.cards[index]);
      card.shade(direction);
      // Clear cards show what is behind them, so draw from the back.
      for (const mesh of card.meshes) mesh.renderOrder = -sim!.order[index];
    });
    front.set(0, 0, 1).applyQuaternion(sleeve.quaternion);
    let threaded = 0;
    ribbons.forEach((ribbon, index) => {
      tracePath(sim!.bands[index], front, path, faces, ROWS);
      ribbon.lay(path, faces, ROWS);
      if (beadMesh.parent) threaded = threadBeads(threaded);
    });
    if (beadMesh.parent) {
      beadMesh.count = threaded;
      beadMesh.instanceMatrix.needsUpdate = true;
    }
    const { key } = studio;
    key.position.copy(direction).multiplyScalar(7).add(key.target.position);
    if (wall.mesh.visible) wall.draw(renderer, scene);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  };

  // Pixels: as many as the screen has, up to two for each of the page's;
  // fewer while the cards swing if frames come late then, and all of them
  // again once they hang quietly.
  let sharpness = 1;
  let quiet = 0;
  /** Seconds between this screen's own frames, timed before the first one. */
  let beat = 1 / 60;
  let pace = 0;
  let measured = 0;
  const applyPixels = () => {
    const full = Math.min(window.devicePixelRatio || 1, 2);
    const ratio = Math.max(1, full * (quiet > 0.5 ? 1 : sharpness));
    if (ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(ratio);
    renderer.setSize(view.width, view.height, false);
  };
  const watchPace = (seconds: number) => {
    const was = quiet > 0.5;
    quiet = sim && sim.stir < QUIET && !sim.held ? quiet + seconds : 0;
    if (sharpness < 1 && was !== quiet > 0.5) applyPixels();
    if (quiet || seconds > 0.12) return;
    pace = measured ? pace + (seconds - pace) * 0.06 : seconds;
    if (++measured < 50 || pace < Math.max(SLOW_FRAME, beat * 1.4) || sharpness <= 0.5) return;
    sharpness *= 0.8;
    measured = 0;
    applyPixels();
  };
  const countIn = (was = 0, counted = 0) =>
    requestAnimationFrame((now) => {
      if (!alive || ready) return;
      // The shortest of a few gaps: a busy page only makes them longer.
      if (counted) beat = Math.max(1 / 240, counted > 1 ? Math.min(beat, (now - was) / 1000) : (now - was) / 1000);
      countIn(now, counted + 1);
    });

  let pointerAt: { x: number; y: number } | null = null;
  const tick = (now: number) => {
    raf = 0;
    if (!alive || !sim) return;
    const seconds = Math.max(0.001, (now - last) / 1000);
    const breezy = sim.feel.breeze > 0;
    // Air alone moves everything so slowly that every other frame will do.
    if (breezy && sim.stir < QUIET && !sim.held && !skipped && seconds < 0.03) {
      skipped = true;
      raf = requestAnimationFrame(tick);
      return;
    }
    if (!skipped) watchPace(seconds);
    skipped = false;
    last = now;
    sim.step(seconds);
    const wanted = pointerAt && !still && !sim.held ? pointerAt.x * 0.3 : 0;
    const tilt = pointerAt && !still && !sim.held ? pointerAt.y * 0.16 : 0;
    const ease = 1 - Math.exp(-seconds * 5);
    gleam.y += (wanted - gleam.y) * ease;
    gleam.x += (tilt - gleam.x) * ease;
    draw();
    const gliding = Math.abs(wanted - gleam.y) + Math.abs(tilt - gleam.x) > 0.002;
    if (visible && (breezy || gliding || sim.held || sim.calm < 0.8)) raf = requestAnimationFrame(tick);
  };

  // The visitor's hand.
  const ray = { from: new Float64Array(3), way: new Float64Array(3) };
  const unproject = new THREE.Vector3();
  const aim = (event: { clientX: number; clientY: number }) => {
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 2 - 1;
    const y = 1 - ((event.clientY - box.top) / box.height) * 2;
    unproject.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    ray.from.set(camera.position.toArray());
    ray.way.set(unproject.toArray());
    return { x, y };
  };
  /** Where the ray meets the plane z. */
  const reachTo = (z: number) => {
    const t = (z - ray.from[2]) / ray.way[2];
    return [ray.from[0] + ray.way[0] * t, ray.from[1] + ray.way[1] * t, z] as const;
  };

  type Hit = { body: Body; card: number; at: readonly [number, number, number] };
  const local = { from: new Float64Array(3), way: new Float64Array(3), to: new Float64Array(3) };
  /** What is under the pointer: the nearest card, or the strap and clasp. */
  const pick = (reach: number): Hit | null => {
    if (!sim || !layout) return null;
    let best: Hit | null = null;
    let nearest = Infinity;
    sim.cards.forEach((card, index) => {
      const { turn } = card.spin!;
      for (let k = 0; k < 3; k++) local.to[k] = ray.from[k] - card.at[k];
      turned(local.from, turn, local.to, -1);
      turned(local.way, turn, ray.way, -1);
      const t = -local.from[2] / local.way[2];
      if (!(t > 0) || t >= nearest) return;
      const x = Math.abs(local.from[0] + local.way[0] * t);
      const y = Math.abs(local.from[1] + local.way[1] * t);
      const { width, height, radius } = layout!;
      const cx = Math.max(0, x - width / 2 + radius);
      const cy = Math.max(0, y - height / 2 + radius);
      if (x > width / 2 || y > height / 2 || Math.hypot(cx, cy) > radius) return;
      nearest = t;
      best = {
        body: card,
        card: index,
        at: [ray.from[0] + ray.way[0] * t, ray.from[1] + ray.way[1] * t, ray.from[2] + ray.way[2] * t],
      };
    });
    if (best) return best;
    let closest = reach;
    const spots: Body[] = [sim.sleeve, sim.clasp, ...sim.bands.flatMap((band) => band.slice(1))];
    for (const body of spots) {
      const [x, y, z] = reachTo(body.at[2]);
      const lift = body === sim.sleeve ? 0.3 : body === sim.clasp ? -0.2 : 0;
      const away = Math.hypot(x - body.at[0], y - body.at[1] - lift);
      const size = body.spin ? 0.12 : 0;
      if (away - size >= closest) continue;
      closest = away - size;
      best = { body, card: -1, at: [x, y, z] };
    }
    return best;
  };

  const cursor = (value: string) => {
    if (canvas.style.cursor !== value) canvas.style.cursor = value;
  };
  let press: { x: number; y: number; time: number; hit: Hit } | null = null;
  let miss: { x: number; y: number } | null = null;
  /** The finger or mouse that holds something; others are not heard then. */
  let hand: { id: number; z: number; since: number } | null = null;
  let air: { x: number; y: number; time: number } | null = null;

  /** A tap turns the front card over, or brings a card behind it forward. */
  const tap = ({ body, card, at }: Hit) => {
    if (!sim || card < 0) return;
    const facing = Math.cos(sim.turned) < 0 ? -1 : 1;
    if (facing > 0 && sim.order[card] > 0.5) {
      sim.raise(card);
      return;
    }
    turned(local.to, body.spin!.turn, Float64Array.of(at[0] - body.at[0], at[1] - body.at[1], at[2] - body.at[2]), -1);
    sim.flip(local.to[0] * facing < 0 ? -1 : 1);
  };

  const onDown = (event: PointerEvent) => {
    if (event.button > 0 || !sim || hand) return;
    aim(event);
    const hit = pick(event.pointerType === "touch" ? 0.16 : 0.09);
    miss = hit ? null : { x: event.clientX, y: event.clientY };
    if (!read().interactive || !hit) return;
    press = { x: event.clientX, y: event.clientY, time: performance.now(), hit };
    hand = { id: event.pointerId, z: hit.at[2], since: performance.now() };
    sim.grab(hit.body, ...hit.at);
    canvas.setPointerCapture?.(event.pointerId);
    cursor("grabbing");
    event.preventDefault();
    start();
  };

  const onMove = (event: PointerEvent) => {
    if (!sim || !read().interactive || (hand && hand.id !== event.pointerId)) return;
    pointerAt = event.pointerType === "touch" ? null : aim(event);
    if (event.pointerType === "touch") aim(event);
    if (sim.held && hand) {
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press = null;
      if (!press) {
        const lift = LIFT * Math.min(1, (performance.now() - hand.since) / 220);
        sim.drag(...reachTo(hand.z + lift));
      }
      start();
      return;
    }
    if (event.pointerType === "touch") return;
    const now = performance.now();
    const [x, y] = reachTo(0);
    if (air && now > air.time && now - air.time < 80 && !still) {
      const seconds = (now - air.time) / 1000;
      const vx = (x - air.x) / seconds;
      const vy = (y - air.y) / seconds;
      // Only a real sweep moves air; settling on a card to press it does not.
      if (Math.hypot(vx, vy) > 7) sim.fan(x, y, 0, vx, vy);
    }
    air = { x, y, time: now };
    cursor(pick(0.09) ? "grab" : "");
    start();
  };

  const onUp = (event: PointerEvent) => {
    if (hand && hand.id !== event.pointerId) return;
    if (miss && event.type === "pointerup") {
      const beside = Math.hypot(event.clientX - miss.x, event.clientY - miss.y) <= 6;
      miss = null;
      if (beside) onMiss?.();
    }
    // Let go in any case: a new shape may have taken the card out of the hand.
    const tapped = press;
    press = null;
    hand = null;
    if (!sim?.held) return;
    sim.release();
    if (tapped && event.type === "pointerup" && performance.now() - tapped.time < 450) tap(tapped.hit);
    canvas.releasePointerCapture?.(event.pointerId);
    cursor(event.pointerType === "touch" ? "" : "grab");
    start();
  };
  const onLeave = () => {
    pointerAt = null;
    air = null;
    start();
  };
  const onTouch = (event: TouchEvent) => {
    if (!read().interactive || event.touches.length !== 1) return;
    aim(event.touches[0]);
    if (pick(0.16)) event.preventDefault();
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(raf);
    raf = 0;
    ready = false;
  };
  const onRestored = () => {
    ready = true;
    apply();
  };
  const listeners = [
    ["pointerdown", onDown],
    ["pointermove", onMove],
    ["pointerup", onUp],
    ["pointercancel", onUp],
    ["lostpointercapture", onUp],
    ["pointerleave", onLeave],
    ["touchstart", onTouch],
    ["webglcontextlost", onLost],
    ["webglcontextrestored", onRestored],
  ] as [string, EventListener][];
  for (const [name, listener] of listeners) canvas.addEventListener(name, listener, { passive: false });

  const resize = () => {
    view.width = Math.max(1, container.clientWidth);
    view.height = Math.max(1, container.clientHeight);
    applyPixels();
    apply();
    if (ready) draw();
  };
  const resizeObserver = new ResizeObserver(resize);
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) start();
  });
  const onVisibility = () => {
    if (!document.hidden) start();
  };

  resize();
  resizeObserver.observe(container);
  intersectionObserver.observe(container);
  document.addEventListener("visibilitychange", onVisibility);
  countIn();
  // Shaders are built before anything moves, so the entrance does not stall.
  void renderer
    .compileAsync(scene, camera)
    .catch(() => {})
    .then(() => {
      if (!alive) return;
      // The first picture, still without the cards, also builds the shadows'
      // shaders and sends the prints over; motion waits until that is done.
      draw();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!alive) return;
          ready = true;
          start();
        }),
      );
    });
  // Faces drawn from text use the page's fonts; print again once they load.
  void document.fonts?.ready.then(() => {
    if (!alive) return;
    const s = read();
    cards.forEach((card, index) => {
      const face = s.cards[index];
      if (face && isDrawn(face)) printCard(card, face);
    });
    if (s.strapText) printStrap();
  });

  return {
    apply,
    flip() {
      if (!read().interactive) return;
      sim?.flip(1);
      start();
    },
    nudge(way) {
      if (!read().interactive || !sim) return;
      const [x, y] = [sim.clasp.at[0], sim.clasp.at[1] - (layout?.height ?? 2)];
      for (let i = 0; i < 4; i++) sim.fan(x, y, 0, way * 60, 0);
      start();
    },
    next(way) {
      if (!read().interactive || !sim || cards.length < 2) return;
      sim.raise(sim.order.indexOf(way > 0 ? 1 : cards.length - 1));
      start();
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      for (const [name, listener] of listeners) canvas.removeEventListener(name, listener);
      cards.forEach((card) => card.dispose());
      if (cardShape) Object.values(cardShape).forEach((geometry) => geometry.dispose());
      for (const { mesh } of [sleeveBand, sleeveClasp, sleeveLoop, claspPart, ...straps]) mesh.geometry.dispose();
      beadShape.dispose();
      beadMesh.dispose();
      for (const material of [bandMetal, claspMetal, cloth, ink, fine]) material.dispose();
      strapTexture.dispose();
      lines.dispose();
      knit?.normalMap.dispose();
      wall.dispose();
      studio.dispose();
      renderer.dispose();
      // Give the context back now: browsers keep only a few, and each
      // opening of the badge creates one.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
