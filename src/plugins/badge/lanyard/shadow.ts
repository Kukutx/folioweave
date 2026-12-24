import * as THREE from "three";

/*
 * The shadow on the surface behind the lanyard. The parts are drawn once,
 * small, as seen along the light: how much they cover and how far they are
 * from the surface. The surface then reads a blurred copy of that whose
 * blur grows with the distance, so a card that swings out throws a wide,
 * faint shadow which draws together as it comes back.
 */

/** Parts on this layer throw a shadow. */
export const CASTS = 1;
/** The furthest a part is taken to be from the surface. */
const FAR = 2.5;

const CAST_VERTEX = /* glsl */ `
uniform float wall;
uniform vec2 slant;
varying float away;
void main() {
  vec4 at = vec4(position, 1.0);
  #ifdef USE_INSTANCING
  at = instanceMatrix * at;
  #endif
  at = modelMatrix * at;
  away = clamp(at.z - wall, 0.02, ${FAR.toFixed(1)});
  at.xy -= slant * away;
  gl_Position = projectionMatrix * vec4(at.xy, -${FAR.toFixed(1)} + away, 1.0);
}`;

const CAST_FRAGMENT = /* glsl */ `
varying float away;
void main() {
  gl_FragColor = vec4(1.0, away / ${FAR.toFixed(1)}, 0.0, 1.0);
}`;

const WALL_VERTEX = /* glsl */ `
varying vec2 at;
void main() {
  at = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const WALL_FRAGMENT = /* glsl */ `
varying vec2 at;
uniform sampler2D thrown;
uniform vec3 tint;
uniform float strength;
/** Blur in pixels of the largest copy, for each unit of distance. */
uniform float spread;

// A smooth reading of one of the smaller copies (cubic B-spline).
vec2 copy(float level) {
  vec2 size = vec2(textureSize(thrown, int(level)));
  vec2 p = at * size - 0.5;
  vec2 f = fract(p);
  p -= f;
  vec2 f2 = f * f;
  vec2 f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 g0 = w0 + w1;
  vec2 g1 = w2 + w3;
  vec2 h0 = (p - 0.5 + w1 / g0) / size;
  vec2 h1 = (p + 1.5 + w3 / g1) / size;
  return g0.y * (g0.x * textureLod(thrown, vec2(h0.x, h0.y), level).rg
    + g1.x * textureLod(thrown, vec2(h1.x, h0.y), level).rg)
    + g1.y * (g0.x * textureLod(thrown, vec2(h0.x, h1.y), level).rg
    + g1.x * textureLod(thrown, vec2(h1.x, h1.y), level).rg);
}
vec2 blurred(float level) {
  float low = floor(level);
  return mix(copy(low), copy(low + 1.0), level - low);
}

void main() {
  float dark;
  if (spread <= 0.0) {
    dark = texture2D(thrown, at).r;
  } else {
    vec2 around = blurred(5.0);
    float away = around.r > 0.001 ? around.g / around.r * ${FAR.toFixed(1)} : 0.0;
    float level = clamp(log2(max(1.0, spread * (away + 0.03))), 0.0, 6.0);
    // The edge of the light's own disc, and the dimmer shade around it.
    dark = blurred(level).r * 0.74 + blurred(min(6.5, level + 1.6)).r * 0.26;
  }
  gl_FragColor = vec4(tint, 1.0);
  #include <colorspace_fragment>
  // A grain of exactly one shade: where the shadow is fainter than the
  // screen's finest step, that share of the pixels takes the step.
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  gl_FragColor *= max(0.0, dark * strength + (grain - 0.5) / 255.0);
}`;

export type WallShadow = {
  mesh: THREE.Mesh;
  /** Fit it to a surface `width` by `height` at `z`, light from `direction`. */
  fit: (width: number, height: number, z: number, direction: THREE.Vector3) => void;
  set: (color: string, strength: number, softness: number) => void;
  draw: (renderer: THREE.WebGLRenderer, scene: THREE.Scene) => void;
  dispose: () => void;
};

export const createWallShadow = (): WallShadow => {
  const target = new THREE.WebGLRenderTarget(16, 16, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    samples: 4,
  });
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, FAR * 2);
  camera.layers.set(CASTS);
  const caster = new THREE.ShaderMaterial({
    uniforms: { wall: { value: 0 }, slant: { value: new THREE.Vector2() } },
    vertexShader: CAST_VERTEX,
    fragmentShader: CAST_FRAGMENT,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const surface = new THREE.ShaderMaterial({
    uniforms: {
      thrown: { value: target.texture },
      tint: { value: new THREE.Color() },
      strength: { value: 0 },
      spread: { value: 0 },
    },
    vertexShader: WALL_VERTEX,
    fragmentShader: WALL_FRAGMENT,
    // Drawn before everything else, onto the empty canvas.
    blending: THREE.NoBlending,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), surface);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  let softness = 0.5;
  let unit = 1;
  const clear = new THREE.Color(0, 0, 0);
  const before = new THREE.Color();

  return {
    mesh,
    fit(width, height, z, direction) {
      // A margin, so parts just outside the view still throw their shadow in.
      const w = width * 1.16;
      const h = height * 1.16;
      mesh.scale.set(w, h, 1);
      mesh.position.z = z;
      Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
      camera.updateProjectionMatrix();
      caster.uniforms.wall.value = z;
      caster.uniforms.slant.value.set(direction.x / direction.z, direction.y / direction.z);
      const tall = softness > 0 ? 512 : 1536;
      const scale = Math.min(tall / Math.max(w, h), 260);
      unit = scale;
      target.setSize(Math.max(64, Math.round(w * scale)), Math.max(64, Math.round(h * scale)));
      surface.uniforms.spread.value = softness * unit * 0.62;
    },
    set(color, strength, soft) {
      softness = soft;
      surface.uniforms.tint.value.set(color);
      surface.uniforms.strength.value = strength;
      surface.uniforms.spread.value = softness * unit * 0.62;
    },
    draw(renderer, scene) {
      renderer.getClearColor(before);
      const alpha = renderer.getClearAlpha();
      scene.overrideMaterial = caster;
      renderer.setRenderTarget(target);
      renderer.setClearColor(clear, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.setClearColor(before, alpha);
      scene.overrideMaterial = null;
    },
    dispose() {
      target.dispose();
      caster.dispose();
      surface.dispose();
      mesh.geometry.dispose();
    },
  };
};
