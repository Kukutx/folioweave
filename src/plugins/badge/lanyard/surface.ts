import * as THREE from "three";
import { STUDIO, type Studio } from "./light.ts";
import type { Finish, LanyardSettings, Metal } from "./looks.ts";

/*
 * How every part is shaded. Printed and dyed parts show their colour exactly
 * as authored when they face the viewer, and only their gloss, the turn of
 * their surface and shadows change it; metal is its reflections. In the
 * `flat` shading everything is drawn in two even tones instead.
 */

export const METALS: Record<
  Metal,
  { color: string; roughness: number; metalness: number; clasp: string; claspRoughness: number }
> = {
  silver: { color: "#d8d5cf", roughness: 0.34, metalness: 1, clasp: "#84868d", claspRoughness: 0.28 },
  gold: { color: "#e3bd78", roughness: 0.3, metalness: 1, clasp: "#cfa45c", claspRoughness: 0.27 },
  rose: { color: "#e2ab97", roughness: 0.3, metalness: 1, clasp: "#c08472", claspRoughness: 0.27 },
  graphite: { color: "#70737b", roughness: 0.34, metalness: 1, clasp: "#54565d", claspRoughness: 0.3 },
  black: { color: "#1d1e22", roughness: 0.42, metalness: 0, clasp: "#17181b", claspRoughness: 0.4 },
  white: { color: "#f6f3ee", roughness: 0.55, metalness: 0, clasp: "#ece7df", claspRoughness: 0.5 },
};

export const FINISHES: Record<
  Finish,
  THREE.MeshPhysicalMaterialParameters & { foil?: number }
> = {
  glossy: { roughness: 0.55, clearcoat: 1, clearcoatRoughness: 0.09, specularIntensity: 0.3 },
  matte: { roughness: 0.72, specularIntensity: 0.6 },
  paper: { roughness: 1, specularIntensity: 0.12 },
  holographic: { roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.05, foil: 1 },
  metallic: { roughness: 0.36, metalness: 0.82, clearcoat: 0.35, clearcoatRoughness: 0.2 },
  clear: { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true },
};

/** Uniforms every surface shares. */
export type Shared = Studio["uniforms"] & { drawn: { value: number } };

const HEAD = /* glsl */ `
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${STUDIO}
uniform float drawn;
uniform float metal;
uniform float shine;
uniform float lean;
uniform float contact;
uniform float foil;
uniform vec3 stock;

float turnedTo(vec3 n) {
  float lit = dot(n, keyDirection);
  if (drawn > 0.5) return mix(0.76, 1.0, smoothstep(0.3, 0.34, lit));
  return clamp(1.0 + lean * (lit - keyDirection.z), 0.2, 1.3);
}
float underShadow() {
  float seen = getShadowMask();
  if (drawn > 0.5) seen = smoothstep(0.35, 0.65, seen);
  return mix(1.0 - contact, 1.0, seen);
}
// Light split by a fine grating: the colour follows how far the card has
// turned, in broad slanted bands with a glitter of small flakes.
vec3 grating(vec2 at, vec3 n, vec3 v) {
  vec3 r = reflect(-v, n);
  float path = dot(at, vec2(0.62, 0.38)) + r.x * 1.5 + r.y * 1.1;
  vec2 cell = floor(at * 90.0);
  float flake = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
  path += (flake - 0.5) * 0.09;
  vec3 hue = 0.5 + 0.5 * cos(6.28318 * (path * 1.15 + vec3(0.0, 0.33, 0.67)));
  float band = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(6.28318 * path * 0.62), 1.6);
  float glint = smoothstep(0.965, 1.0, fract(flake * 7.0 + r.x * 3.0 + r.y * 2.0));
  return hue * band + glint * 0.55;
}
`;

/** In place of an environment map. */
const REFLECTIONS = /* glsl */ `
#include <lights_fragment_maps>
if (shine > 0.0) {
  iblIrradiance += shine * PI * studio(geometryNormal, -vViewPosition, 1.0, metal);
  vec3 seen = reflect(-geometryViewDir, geometryNormal);
  float rough = material.roughness;
  radiance += shine * studio(mix(seen, geometryNormal, rough * rough * rough * rough), -vViewPosition, rough, metal);
  #ifdef USE_CLEARCOAT
  clearcoatRadiance += shine * studio(reflect(-geometryViewDir, geometryClearcoatNormal), -vViewPosition, material.clearcoatRoughness, metal);
  #endif
}`;

const LIGHT = "vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;";
const GLOSS = "vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;";

export type Surface = THREE.MeshPhysicalMaterial & {
  userData: {
    lean: { value: number };
    contact: { value: number };
    foil: { value: number };
    /** The bare card's colour: foil shows there more than under print. */
    stock: { value: THREE.Color };
    /** 1 for hardware, 0 for cards and cloth: what it reflects. */
    metal: { value: number };
    /** How much of it. */
    shine: { value: number };
  };
};

export const createSurface = (common: Shared, parameters: THREE.MeshPhysicalMaterialParameters = {}) => {
  const material = new THREE.MeshPhysicalMaterial(parameters) as Surface;
  material.userData = {
    lean: { value: 0.55 },
    contact: { value: 0.42 },
    foil: { value: 0 },
    stock: { value: new THREE.Color() },
    metal: { value: 0 },
    shine: { value: 1 },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, common, material.userData);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <shadowmap_pars_fragment>", HEAD)
      .replace("#include <lights_fragment_maps>", REFLECTIONS)
      .replace(
        LIGHT,
        /* glsl */ `
        float open = underShadow();
        // The lamp itself shows in metal; coated cards show its soft box.
        #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect = vec3(0.0);
        #endif
        reflectedLight.directSpecular *= mix(0.3, 1.0, metalnessFactor);
        vec3 printed = diffuseColor.rgb;
        #ifdef USE_MAP
        if (foil > 0.0) {
          float ink = 1.0 - smoothstep(0.02, 0.4, distance(printed, stock));
          vec3 light = grating(vMapUv * vec2(1.0, 1.33), normal, normalize(vViewPosition));
          vec3 onPale = printed * mix(vec3(1.0), 0.42 + light * 0.85, 0.62);
          vec3 onDark = printed + light * 0.34;
          float pale = smoothstep(0.1, 0.6, dot(stock, vec3(0.2126, 0.7152, 0.0722)));
          printed = mix(printed, mix(onDark, onPale, pale), foil * mix(0.25, 1.0, ink));
        }
        #endif
        vec3 totalDiffuse = mix(
          printed * turnedTo(normal),
          reflectedLight.directDiffuse + reflectedLight.indirectDiffuse,
          metalnessFactor
        ) * open;`,
      )
      .replace(GLOSS, GLOSS.replace("= ", "= open * (").replace(";", ");"))
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `
        // Clear plastic (the print carries how much it covers) still gleams.
        #ifndef OPAQUE
        diffuseColor.a = min(1.0, diffuseColor.a + dot(totalSpecular, vec3(0.4)));
        #endif
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => "lanyard";
  return material;
};

/** Fine lines across the metal, as brushing leaves. */
export const brushed = () => {
  const lines = 256;
  const data = new Uint8Array(lines * 4);
  let seed = 7;
  for (let i = 0; i < lines; i++) {
    seed = (seed * 16807) % 2147483647;
    data.set([128, 128 + ((seed / 2147483647) * 2 - 1) * 6, 255, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, 1, lines);
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 9);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

/** Metal, or the paint that stands in for it, for one half of the hardware. */
export const dressMetal = (material: Surface, part: "band" | "clasp", s: LanyardSettings) => {
  const metal = METALS[s.metal] ?? METALS.silver;
  const flat = s.shading === "flat";
  const own = s.metalColor ? new THREE.Color(s.metalColor) : null;
  if (own) material.color.copy(own).multiplyScalar(part === "clasp" ? 0.62 : 1);
  else material.color.set(part === "clasp" ? metal.clasp : metal.color);
  material.roughness = part === "clasp" ? metal.claspRoughness : metal.roughness;
  material.metalness = flat ? 0 : metal.metalness;
  material.specularIntensity = flat ? 0 : 1;
  material.clearcoat = flat || metal.metalness ? 0 : 0.35;
  material.clearcoatRoughness = 0.3;
  material.userData.lean.value = 0.75;
  material.userData.metal.value = 1;
  material.userData.shine.value = flat ? 0 : 1;
};
