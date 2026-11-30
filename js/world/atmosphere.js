import * as THREE from "three";

// Dust in the air: a few hundred motes drifting round the player, caught by
// the light. In a headset, with depth, it is what makes the shaft feel like a
// space full of air rather than an empty render - and it costs one draw call.
//
// The motes live in a box that wraps around the camera (in the shader), so
// they stay put in the world as the player moves and never run out.
export function createDust(scene, { count = 700, size = 14 } = {}) {
  const positions = new Float32Array(count * 3), seeds = new Float32Array(count);
  let s = 1234567;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i++) {
    positions.set([rand() * size, rand() * size, rand() * size], i * 3);
    seeds[i] = rand();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uSize: { value: size }, uColor: { value: new THREE.Color(0xe2d6bf) } },
    vertexShader: /* glsl */ `
      uniform vec3 uCam; uniform float uTime; uniform float uSize;
      attribute float aSeed;
      varying float vAlpha;
      void main() {
        vec3 drift = vec3(sin(uTime * 0.11 + aSeed * 6.28) * 0.35, -uTime * 0.035 * (0.5 + aSeed), cos(uTime * 0.09 + aSeed * 3.1) * 0.35);
        vec3 p = mod(position + drift - uCam, uSize) - uSize * 0.5 + uCam;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = length(mv.xyz);
        // Fades out at the edge of the box and right at the eye.
        vAlpha = smoothstep(uSize * 0.5, uSize * 0.18, d) * smoothstep(0.25, 0.9, d) * (0.35 + 0.65 * aSeed);
        gl_PointSize = 820.0 * (0.012 + aSeed * 0.01) / max(0.1, -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vAlpha;
      void main() {
        float a = smoothstep(0.5, 0.05, length(gl_PointCoord - 0.5)) * vAlpha * 0.55;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 10;
  points.raycast = () => {};
  points.name = "dust";
  scene.add(points);
  return {
    update(eye, dt) {
      material.uniforms.uCam.value.copy(eye);
      material.uniforms.uTime.value += dt;
    },
    points,
  };
}

// A soft round pool of light, for floors under lamps. One shared texture.
let poolTexture = null;
export function lightPoolTexture() {
  if (poolTexture) return poolTexture;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.35, "rgba(255,255,255,.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  poolTexture = new THREE.CanvasTexture(canvas);
  return poolTexture;
}

// Water dripping from the slabs, in the damp lower silo and the cavern: a
// few dozen drops falling round the player, each a thin streak that lands
// on the floor the player stands on and starts again overhead. `rate` (0-1,
// main.js) is how wet it is here; at 0 nothing is drawn. One draw call.
export function createDrips(scene, { count = 48, radius = 9 } = {}) {
  const geometry = new THREE.BoxGeometry(0.008, 0.16, 0.008);
  const material = new THREE.MeshBasicMaterial({ color: 0xb8c4c8, transparent: true, opacity: 0.55, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.name = "drips";
  scene.add(mesh);
  const drops = Array.from({ length: count }, () => ({ x: 0, y: -1e9, z: 0, v: 0, wait: Math.random() * 3 }));
  const m = new THREE.Matrix4();
  return {
    update(eye, floorY, rate, dt) {
      mesh.visible = rate > 0.01;
      if (!mesh.visible) return;
      drops.forEach((d, i) => {
        if (d.y < floorY) {
          d.wait -= dt * rate;
          if (d.wait > 0) { m.makeTranslation(0, -1e5, 0); mesh.setMatrixAt(i, m); return; }
          const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * radius;
          Object.assign(d, { x: eye.x + Math.cos(a) * r, z: eye.z + Math.sin(a) * r, y: floorY + 3 + Math.random() * 3, v: 0, wait: 0.5 + Math.random() * 2.5 });
        }
        d.v += 9.8 * dt;
        d.y -= d.v * dt;
        m.makeTranslation(d.x, d.y, d.z);
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    mesh,
  };
}

// Haze in the light well: two slow curtains of murk turning round the stair,
// between the stair and the galleries, that give the shaft's air some body
// when looking across or down it. They ride along with the player's height
// (the well is the same all the way down) and fade above and below, and
// where they are seen face-on. Additive and faint; two draw calls. Off on a
// headset (js/quality.js), where every transparent pixel counts twice.
export function createShaftHaze(scene, { inner = 9.5, outer = 13.5, height = 70 } = {}) {
  const uniforms = { uTime: { value: 0 }, uColor: { value: new THREE.Color(0xd8c6a4) }, uStrength: { value: 1 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld; varying vec3 vNormal; varying float vY;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vY = position.y;
        vNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime; uniform vec3 uColor; uniform float uStrength;
      varying vec3 vWorld; varying vec3 vNormal; varying float vY;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        float a = atan(vWorld.z, vWorld.x);
        vec2 p = vec2(a * 3.0 + uTime * 0.02, vWorld.y * 0.06 - uTime * 0.03);
        float murk = n(p) * 0.6 + n(p * 2.7 + 3.1) * 0.4;
        vec3 view = normalize(cameraPosition - vWorld);
        float edge = 1.0 - abs(dot(view, vNormal));
        float fade = 1.0 - smoothstep(0.55, 1.0, abs(vY) / ${(height / 2).toFixed(1)});
        float near = smoothstep(2.0, 7.0, distance(cameraPosition, vWorld));
        gl_FragColor = vec4(uColor * murk * (0.25 + edge * 0.75) * fade * near * 0.05 * uStrength, 1.0);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const group = new THREE.Group();
  group.name = "shaft-haze";
  for (const r of [inner, outer]) {
    const sheet = new THREE.Mesh(new THREE.CylinderGeometry(r, r, height, 48, 8, true), material);
    sheet.raycast = () => {};
    sheet.frustumCulled = false;
    sheet.renderOrder = 5;
    group.add(sheet);
  }
  scene.add(group);
  return {
    update(eye, dt, strength = 1) {
      group.position.y = eye.y;
      uniforms.uTime.value += dt;
      uniforms.uStrength.value = strength;
    },
    group,
  };
}
