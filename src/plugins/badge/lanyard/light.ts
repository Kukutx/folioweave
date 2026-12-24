import * as THREE from "three";

/*
 * A small photo studio: one key light that casts the shadows, and soft boxes
 * that only reflections see. The boxes are worked out where they are seen,
 * in the surfaces' own shader, so there is no picture of the room to prepare
 * before the badge can open, and turning the light costs nothing.
 *
 * Metal needs something bright in front of it to look like metal; a printed
 * card needs that front dark, or its blacks turn grey, and lights at the
 * side that sweep over it as it turns.
 */

/** GLSL: what a surface at `at` reflects from direction `d`, by its
 * roughness. Reads the uniforms of `createStudio`. */
export const STUDIO = /* glsl */ `
uniform vec3 keyDirection;
uniform float softLight;
uniform vec2 gleam;
uniform vec2 hung;

// A soft box, size half its width and height at distance 1. A rough
// surface smears it: wider, and fainter by as much.
float softBox(vec3 d, vec3 at, vec2 size, float edge) {
  vec3 z = normalize(at);
  float ahead = dot(d, z);
  if (ahead <= 0.0) return 0.0;
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), z));
  vec2 p = vec2(dot(d, x), dot(d, cross(z, x))) / ahead;
  vec2 inside = smoothstep(-edge, edge, p + size) - smoothstep(-edge, edge, p - size);
  return inside.x * inside.y;
}
float metalRoom(vec3 d, float smear) {
  float side = keyDirection.x > 0.0 ? 1.0 : -1.0;
  float light = mix(0.05, 0.34, softLight) * (0.45 + 0.75 * (0.5 + 0.5 * d.y));
  light += mix(0.6, 0.66, softLight) * softBox(d, vec3(keyDirection.x * 0.7, 0.3, 1.0), vec2(0.5, 0.95), 0.42 + smear);
  light += 2.6 * softBox(d, keyDirection, vec2(0.26, 0.42), 0.16 + smear);
  light += 1.5 * softBox(d, vec3(-side, 0.08, 0.22), vec2(0.16, 1.4), 0.1 + smear);
  light += 0.9 * softBox(d, vec3(side, 0.2, -0.05), vec2(0.2, 1.2), 0.12 + smear);
  light += 0.8 * softBox(d, vec3(0.0, 1.0, 0.12), vec2(0.8, 0.5), 0.25 + smear);
  return light;
}
float cardRoom(vec3 d, float smear) {
  float light = 0.03 + 0.05 * softLight * (0.5 + 0.5 * d.y);
  light += 2.4 * softBox(d, keyDirection + vec3(0.0, 0.15, -0.25), vec2(0.17, 0.5), 0.13 + smear);
  light += 1.6 * softBox(d, vec3(-keyDirection.x * 2.2, 0.1, 0.55), vec2(0.12, 1.1), 0.08 + smear);
  return light;
}
// metal: 1 for the room metal stands in, 0 for the cards'.
vec3 studio(vec3 d, vec3 at, float roughness, float metal) {
  // The lamps stand near enough for a flat card to show only part of one.
  if (metal < 0.5) d = normalize(d * 3.5 + vec3(at.xy - hung, 0.0));
  vec2 turn = sin(gleam);
  d.xz += vec2(-d.z, d.x) * turn.y;
  d.yz += vec2(-d.z, d.y) * turn.x;
  d = normalize(d);
  float smear = roughness * roughness * 1.8;
  return vec3(metal > 0.5 ? metalRoom(d, smear) : cardRoom(d, smear));
}
`;

export type Studio = {
  key: THREE.DirectionalLight;
  /** Shared by every surface. */
  uniforms: {
    /** Towards the key light, as the camera sees it. */
    keyDirection: { value: THREE.Vector3 };
    softLight: { value: number };
    /** How far reflections have turned with the pointer. */
    gleam: { value: THREE.Vector2 };
    /** Where the cards hang, as the lamps stand round them. */
    hung: { value: THREE.Vector2 };
  };
  /** Turn the light: `angle` as in the settings, `soft` 0 to 1. */
  set: (angle: number, soft: number) => void;
  dispose: () => void;
};

export const createStudio = (): Studio => {
  const key = new THREE.DirectionalLight(0xffffff, 1);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 3;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.004;
  const uniforms = {
    keyDirection: { value: new THREE.Vector3(0, 0.4, 1).normalize() },
    softLight: { value: 0.5 },
    gleam: { value: new THREE.Vector2() },
    hung: { value: new THREE.Vector2() },
  };
  return {
    key,
    uniforms,
    set(angle, soft) {
      const turn = (Math.max(-90, Math.min(90, angle)) * Math.PI) / 180;
      uniforms.keyDirection.value
        .set(Math.sin(turn) * 0.8, 0.34 + 0.36 * Math.cos(turn), 1)
        .normalize();
      uniforms.softLight.value = soft;
    },
    dispose() {
      key.shadow.map?.dispose();
      key.dispose();
    },
  };
};
