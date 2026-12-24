import * as THREE from "three";

/*
 * A small photo studio: one key light that casts the shadows, and two rooms
 * of soft boxes that only reflections see. Metal needs something bright in
 * front of it to look like metal; a printed card needs that front dark, or
 * its blacks turn grey, and lights at the side that sweep over it as it
 * turns.
 */

const ROOM_VERTEX = /* glsl */ `
varying vec3 way;
void main() {
  way = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const ROOM_FRAGMENT = /* glsl */ `
varying vec3 way;
uniform vec3 key;
uniform float soft;
uniform float gloss;

// A soft box: how much of it lies in the direction d.
float box(vec3 d, vec3 at, vec2 size, float edge) {
  vec3 z = normalize(at);
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), z));
  vec3 y = cross(z, x);
  float ahead = dot(d, z);
  if (ahead <= 0.0) return 0.0;
  vec2 p = abs(vec2(dot(d, x), dot(d, y)) / ahead);
  vec2 inside = 1.0 - smoothstep(size - edge, size + edge, p);
  return inside.x * inside.y;
}

void main() {
  vec3 d = normalize(way);
  float light;
  if (gloss > 0.5) {
    light = 0.03 + 0.05 * soft * (0.5 + 0.5 * d.y);
    light += 3.2 * box(d, key + vec3(0.0, 0.15, -0.25), vec2(0.34, 0.5), 0.1);
    light += 1.6 * box(d, vec3(-key.x * 2.2, 0.1, 0.55), vec2(0.12, 1.1), 0.08);
  } else {
    float lift = 0.5 + 0.5 * d.y;
    light = mix(0.05, 0.34, soft) * (0.45 + 0.75 * lift);
    light += mix(0.6, 0.66, soft) * box(d, vec3(key.x * 0.7, 0.3, 1.0), vec2(0.5, 0.95), 0.42);
    light += 2.6 * box(d, key, vec2(0.26, 0.42), 0.16);
    light += 1.5 * box(d, vec3(key.x > 0.0 ? -1.0 : 1.0, 0.08, 0.22), vec2(0.16, 1.4), 0.1);
    light += 0.9 * box(d, vec3(key.x > 0.0 ? 1.0 : -1.0, 0.2, -0.05), vec2(0.2, 1.2), 0.12);
    light += 0.8 * box(d, vec3(0.0, 1.0, 0.12), vec2(0.8, 0.5), 0.25);
  }
  gl_FragColor = vec4(vec3(light), 1.0);
}`;

export type Studio = {
  key: THREE.DirectionalLight;
  /** Towards the key light. */
  direction: THREE.Vector3;
  metal: THREE.Texture | null;
  gloss: THREE.Texture | null;
  /** Turn the light: `angle` as in the settings, `soft` 0 to 1. */
  set: (angle: number, soft: number, fresh?: boolean) => boolean;
  dispose: () => void;
};

export const createStudio = (renderer: THREE.WebGLRenderer): Studio => {
  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 3;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.004;
  const uniforms = {
    key: { value: new THREE.Vector3(0, 0, 1) },
    soft: { value: 0.5 },
    gloss: { value: 0 },
  };
  let rooms: THREE.WebGLRenderTarget[] = [];
  let was = "";

  const studio: Studio = {
    key,
    direction: new THREE.Vector3(0, 0.4, 1).normalize(),
    metal: null,
    gloss: null,
    set(angle, soft, fresh = false) {
      const now = `${angle}|${soft}`;
      if (now === was && !fresh) return false;
      was = now;
      const turn = (Math.max(-90, Math.min(90, angle)) * Math.PI) / 180;
      studio.direction
        .set(Math.sin(turn) * 0.8, 0.34 + 0.36 * Math.cos(turn), 1)
        .normalize();
      uniforms.key.value.copy(studio.direction);
      uniforms.soft.value = soft;
      const room = new THREE.Scene();
      const walls = new THREE.Mesh(
        new THREE.SphereGeometry(10, 48, 24),
        new THREE.ShaderMaterial({
          uniforms,
          vertexShader: ROOM_VERTEX,
          fragmentShader: ROOM_FRAGMENT,
          side: THREE.BackSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      room.add(walls);
      const maker = new THREE.PMREMGenerator(renderer);
      const old = rooms;
      rooms = [0, 1].map((gloss) => {
        uniforms.gloss.value = gloss;
        return maker.fromScene(room, 0, 0.1, 50);
      });
      [studio.metal, studio.gloss] = rooms.map((target) => target.texture);
      old.forEach((target) => target.dispose());
      maker.dispose();
      walls.geometry.dispose();
      walls.material.dispose();
      return true;
    },
    dispose() {
      rooms.forEach((target) => target.dispose());
      key.shadow.map?.dispose();
      key.dispose();
    },
  };
  return studio;
};
