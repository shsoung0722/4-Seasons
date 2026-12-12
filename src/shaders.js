// WebGL2 GLSL ES 3.00 shaders for the Sakura Meadow scene (Spring Night & Spring Day modes)
// Built on the Spector.js capture 12_05_38.json multi-pass HDR architecture

const SKY_INCLUDE = /* glsl */ `
uniform vec3 _SkyColor;
uniform vec3 _SkyLightDirection;
uniform float _SkyLightPower;
uniform float _SkyLightBrightness;
uniform float _SkyAmbient;
uniform float _SkyScatterPower;
uniform float _SkyScatterBrightness;
uniform float _DayAmount;

float getSkyBrightness(vec3 n) {
  float nDotL = max(0., dot(n, _SkyLightDirection));
  float b = smoothstep(.9995, .9997, nDotL) * 2.2;
  b += pow(nDotL, _SkyScatterPower) * _SkyScatterBrightness;
  b += (dot(n, _SkyLightDirection) * .5 + .5) * _SkyAmbient + .075;
  return b;
}

vec3 getNightSky(vec3 n) {
  float nDotL = max(0., dot(n, _SkyLightDirection));
  float horizon = pow(1.0 - clamp(abs(n.y), 0.0, 1.0), 3.2);
  vec3 horizonBlush = vec3(0.24, 0.13, 0.28) * horizon * 0.55;
  float moonDisc = smoothstep(.9995, .9997, nDotL);
  vec3 baseSky = _SkyColor * getSkyBrightness(n) + horizonBlush;
  return mix(baseSky, vec3(1.15, 1.08, 1.25) * 1.45, moonDisc);
}

vec3 getDaySky(vec3 n) {
  float elev = clamp(n.y, 0.0, 1.0);
  float nDotL = max(0.0, dot(n, normalize(_SkyLightDirection)));

  // Linear-space clear spring daytime sky: vivid cerulean zenith -> fresh sky-blue -> soft bright horizon
  vec3 zenithCol = vec3(0.055, 0.24, 0.76);
  vec3 midSkyCol = vec3(0.18, 0.50, 0.96);
  vec3 horizonCol = vec3(0.64, 0.80, 0.96);
  vec3 warmBlush = vec3(0.95, 0.84, 0.86);

  vec3 sky = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.28, elev));
  sky = mix(sky, zenithCol, smoothstep(0.22, 0.88, elev));

  float horizonBand = pow(1.0 - clamp(abs(n.y), 0.0, 1.0), 4.2);
  sky = mix(sky, warmBlush, horizonBand * (0.16 + 0.22 * pow(nDotL, 2.0)));

  // Crisp spring sun + atmospheric Mie scatter halo
  float sunHaloWide = pow(nDotL, 9.0) * 0.26;
  float sunHaloTight = pow(nDotL, 84.0) * 0.88;
  float sunDisc = smoothstep(0.9989, 0.9995, nDotL);
  sky += vec3(1.0, 0.93, 0.78) * (sunHaloWide + sunHaloTight);
  sky = mix(sky, vec3(2.5, 2.32, 1.95), sunDisc);
  return sky;
}

vec3 getSky(vec3 n) {
  if (_DayAmount <= 0.001) return getNightSky(n);
  if (_DayAmount >= 0.999) return getDaySky(n);
  return mix(getNightSky(n), getDaySky(n), _DayAmount);
}
`;

// ---------------------------------------------------------------------------
// Program 11: GPGPU Particle Simulation (32x32 ping-pong float textures)
// ---------------------------------------------------------------------------
export const PARTICLE_SIM_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;
out vec2 vUV;
void main(void) {
  vUV = aUV0;
  gl_Position = vec4(aPos, 1.0);
}
`;

export const PARTICLE_SIM_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUV;
out vec4 fragColor;

uniform sampler2D _Positions1;
uniform sampler2D _Positions2;
uniform sampler2D _HeightMap;
uniform mat4 _TerrainWorld;
uniform mat4 _TerrainInverse;

uniform float _Inertia;
uniform float _MouseAttract;
uniform float _Frame;
uniform float _Reset;
uniform vec3 _MouseAttractor;
uniform float _CurlFrequency;
uniform float _CurlAmplitude;
uniform float _WindStrength;
uniform float _Aging;
uniform float _DeltaTime;
uniform float _AgeDeltaTime;
uniform float _Spread;
uniform vec3 _Offset;
uniform vec3 _LogoPosition;
uniform float _LogoRadius;
uniform float _Rush;
uniform vec3 _CameraPosition;
uniform float _FloorDrop;
uniform float _FloorCarry;
uniform float _FloorCarryPrev;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * .1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

vec3 hash32(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yzz) * p3.zyx);
}

vec3 mod289(vec3 x) { return x - floor(x / 289.0) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x / 289.0) * 289.0; }
vec4 permute(vec4 x) { return mod289((x * 34.0 + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - r * 0.85373472095314; }

vec4 snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  vec3 i  = floor(v + dot(v, vec3(C.y)));
  vec3 x0 = v - i + dot(i, vec3(C.x));
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.x;
  vec3 x2 = x0 - i2 + C.y;
  vec3 x3 = x0 - 0.5;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
                         + i.y + vec4(0.0, i1.y, i2.y, 1.0))
                         + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  vec4 j = p - 49.0 * floor(p / 49.0);
  vec4 x_ = floor(j / 7.0);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = (x_ * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 y = (y_ * 2.0 + 0.5) / 7.0 - 1.0;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 g0 = vec3(a0.xy, h.x);
  vec3 g1 = vec3(a0.zw, h.y);
  vec3 g2 = vec3(a1.xy, h.z);
  vec3 g3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(g0, g0), dot(g1, g1), dot(g2, g2), dot(g3, g3)));
  g0 *= norm.x; g1 *= norm.y; g2 *= norm.z; g3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  vec4 m2 = m * m;
  vec4 m3 = m2 * m;
  vec4 m4 = m2 * m2;
  vec3 grad =
    -6.0 * m3.x * x0 * dot(x0, g0) + m4.x * g0 +
    -6.0 * m3.y * x1 * dot(x1, g1) + m4.y * g1 +
    -6.0 * m3.z * x2 * dot(x2, g2) + m4.z * g2 +
    -6.0 * m3.w * x3 * dot(x3, g3) + m4.w * g3;
  vec4 px = vec4(dot(x0, g0), dot(x1, g1), dot(x2, g2), dot(x3, g3));
  return 42.0 * vec4(grad, dot(m4, px));
}

float getTerrainHeight(vec3 p) {
  vec4 pMap = _TerrainInverse * vec4(p, 1.);
  pMap.y = textureLod(_HeightMap, pMap.xz * .5 + .5, 0.).w + _FloorDrop;
  pMap = _TerrainWorld * pMap;
  return pMap.y;
}

vec3 curl(vec3 p) {
  vec3 n0 = snoise(p).xyz;
  vec3 n1 = snoise(p + vec3(15.3, 13.1, 17.4)).xyz;
  return cross(n0, n1);
}

vec3 sphereRandom(vec2 seed) {
  vec3 h = hash32(seed);
  float y = h.y * 2. - 1.;
  float r = sqrt(h.z);
  float phi = h.x * 6.28318530718;
  return vec3(sqrt(1. - y * y) * vec2(sin(phi), cos(phi)), y) * r;
}

vec4 reset() {
  vec2 seed = gl_FragCoord.xy + vec2(fract(_Frame * 0.0173) * 19.1, fract(_Frame * 0.0117) * 37.3);
  float pick = hash12(gl_FragCoord.xy + 7.13);
  vec3 pos;
  if (pick < 0.55) {
    vec3 sr = sphereRandom(seed);
    sr.y *= 0.62;
    pos = _LogoPosition + vec3(0.0, 0.55, 0.0) + sr * 3.1;
  } else {
    pos = _Offset + sphereRandom(seed) * _Spread;
  }
  pos.y = max(pos.y, getTerrainHeight(pos) + 0.15);
  return vec4(pos, 0.);
}

void main(void) {
  vec4 data = texture(_Positions1, vUV);
  vec3 pos = data.xyz;
  float age = data.w;

  vec3 pos1 = texture(_Positions2, vUV).xyz;
  vec3 vel = pos - pos1;
  if (dot(vel, vel) > 0.14) vel *= 0.;

  if (data.w > 1. || _Reset > 0.5) {
    data = reset();
  } else {
    float carry = (_TerrainWorld * vec4(0., _FloorCarry, 0., 0.)).y;
    float carryPrev = (_TerrainWorld * vec4(0., _FloorCarryPrev, 0., 0.)).y;
    float ride = 1. - smoothstep(.1, .6, pos.y - (getTerrainHeight(pos) - carry));
    vel.y -= carryPrev * ride;
    pos.y += carry * ride;

    vec2 h = hash22(gl_FragCoord.xy);
    vec3 v = _MouseAttractor - pos;
    vec3 impulse = v * _MouseAttract * (h.x + .5) * (1. - _Rush);
    impulse += curl(pos * _CurlFrequency) * _CurlAmplitude * (0.65 + _WindStrength * 0.55) * (h.y + .5);
    impulse += vec3(-0.55 * _WindStrength, -0.18, -0.15 * _WindStrength) * (0.6 + h.x * 0.8) * (1. - _Rush);
    vel = mix(impulse * _DeltaTime, vel, _Inertia);

    vec3 logoDelta = pos - (_LogoPosition + vec3(0.0, 0.4, 0.0));
    float ld = length(logoDelta);
    if (ld > 0.0001) {
      vel += smoothstep(_LogoRadius * 1.9, _LogoRadius * 0.7, ld) * (logoDelta / ld) * .045;
    }

    if (_Rush > 0.001) {
      vec3 axis = _CameraPosition - _LogoPosition;
      axis /= (length(axis) + 0.001);
      vec3 fromCenter = pos - _LogoPosition;
      fromCenter /= (length(fromCenter) + 0.001);
      vec3 h3 = hash32(gl_FragCoord.xy + 31.7) * 2. - 1.;
      vec3 randDir = h3 / (length(h3) + 0.001);
      vec3 rushDir = axis * (0.85 + h.y * 1.35) + fromCenter * 0.55 + randDir * 0.85;
      rushDir /= (length(rushDir) + 0.001);
      vel += rushDir * _Rush * (h.x * 1.3 + 0.25) * _DeltaTime * 28.;
    }

    pos += vel;

    if (_Rush > 0.5) {
      vec3 fromPivot = pos - _Offset;
      float dOut = length(fromPivot);
      float maxDist = _Spread * 4.;
      if (dOut > maxDist) {
        pos = _Offset + fromPivot * (maxDist / dOut);
      }
    }

    age += _Aging * _AgeDeltaTime * (1. - _Rush);
    pos.y = max(pos.y, getTerrainHeight(pos) + 0.05);
    data = vec4(pos, age);
  }

  fragColor = data;
  if (_Frame <= 3.) {
    fragColor = reset();
    fragColor.w = hash12(gl_FragCoord.xy);
  }
}
`;

// ---------------------------------------------------------------------------
// Program 10: Spring Night Sky (Moon + Stars) <-> Spring Day Sky (Sun + Clouds)
// ---------------------------------------------------------------------------
export const SKY_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
out vec3 vNormal;
uniform mat4 _ViewProjection;
uniform vec3 _CameraPosition;
void main(void) {
  vec3 p = _CameraPosition + aPos;
  gl_Position = _ViewProjection * vec4(p, 1.);
  vNormal = aPos;
}
`;

export const SKY_FRAG = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) out vec4 fragcolor;
in vec3 vNormal;
uniform float _IntroFade;
uniform float _Time;
${SKY_INCLUDE}

float hash31(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float cloudFbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.04 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

void main(void) {
  vec3 n = normalize(vNormal);
  vec3 col = getSky(n);

  // Nighttime twinkling stars (fade away cleanly during daytime)
  float nightVis = 1.0 - smoothstep(0.05, 0.55, _DayAmount);
  if (nightVis > 0.01 && n.y > 0.04) {
    vec3 cell = floor(n * 190.0);
    float rnd = hash31(cell);
    if (rnd > 0.992) {
      vec3 f = fract(n * 190.0) - 0.5;
      float d = length(f);
      float twinkle = 0.65 + 0.35 * sin(_Time * (1.5 + rnd * 5.0) + rnd * 40.0);
      float star = smoothstep(0.24, 0.02, d) * smoothstep(0.04, 0.28, n.y) * twinkle;
      vec3 starTint = mix(vec3(0.85, 0.90, 1.0), vec3(1.0, 0.85, 0.95), fract(rnd * 97.3));
      col += starTint * star * 0.42 * nightVis;
    }
  }

  // Soft drifting springtime clouds during daytime
  float dayVis = smoothstep(0.2, 0.95, _DayAmount);
  if (dayVis > 0.01 && n.y > 0.02) {
    vec2 skyPlane = n.xz / (n.y + 0.24);
    vec2 windShift = vec2(_Time * 0.012, _Time * 0.005);
    float c1 = cloudFbm(skyPlane * 0.85 + windShift);
    float c2 = cloudFbm(skyPlane * 1.7 - windShift * 0.6 + vec2(4.2, 9.1));
    float density = smoothstep(0.50, 0.84, c1 * 0.72 + c2 * 0.35);
    // Fade clouds smoothly near the horizon so perspective stays seamless
    float horizFade = smoothstep(0.02, 0.22, n.y);
    float sunFacing = pow(max(0.0, dot(n, normalize(_SkyLightDirection))), 3.0);
    vec3 cloudShadow = vec3(0.62, 0.72, 0.86);
    vec3 cloudBright = vec3(1.02, 0.99, 0.97) + vec3(0.22, 0.16, 0.10) * sunFacing;
    vec3 cloudCol = mix(cloudShadow, cloudBright, smoothstep(0.38, 0.82, c2 + sunFacing * 0.25));
    col = mix(col, cloudCol, density * horizFade * 0.72 * dayVis);
  }

  fragcolor = vec4(col * _IntroFade, 1.);
}
`;

// ---------------------------------------------------------------------------
// Program 7: Rolling Spring Meadow Terrain (Night & Day lighting)
// ---------------------------------------------------------------------------
export const TERRAIN_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;

out vec2 vUV;
out vec3 vNormal;
out vec3 vWorld;

uniform sampler2D _HeightMap;
uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _ContentScroll;
uniform float _OffsetY;
uniform float _ContentTransitionProgress;

void main(void) {
  vUV = aUV0;
  vUV.y += floor(_ContentScroll * 512.) / 512.;

  vec4 normalHeight = texture(_HeightMap, vUV);
  float h = normalHeight.w;
  vec3 n = normalize(normalHeight.xyz);

  vec3 p = vec3(aPos.x, h, aPos.z);
  p.z -= mod(_ContentScroll, 1. / 512.) * 2.;
  p.y += _OffsetY * _ContentTransitionProgress;

  vec4 world = _World * vec4(p, 1.);
  gl_Position = _ViewProjection * world;

  vNormal = n;
  vWorld = world.xyz;
}
`;

export const TERRAIN_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec2 vUV;
in vec3 vNormal;
in vec3 vWorld;

uniform sampler2D _LightMap;
uniform sampler2D _ParticleLightMap;
uniform float _ParticleLightMax;
uniform sampler2D _HeightMap;
uniform sampler2D _AlbedoMap;
uniform sampler2D _RoughnessMap;
uniform vec3 _LightColor;
uniform vec3 _LightPosition;
uniform float _LightRadius;
uniform float _LightPower;
uniform float _LightBrightness;
uniform vec3 _CameraPosition;
uniform float _LightBakeChannel;
uniform float _FogDensity;
uniform float _IntroProgress;
uniform float _MicroNormal;
uniform float _ContentTransitionProgress;
uniform vec3 _MouseLightPosition;

uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;
uniform float _CursorLampSpecular;

uniform int _DebugMode;

${SKY_INCLUDE}

vec3 cursorLamp(vec3 p, vec3 n, vec3 albedo, float roughness) {
  if (_CursorLampOn < 0.001) return vec3(0.);
  vec3 L = _CursorLamp - p;
  float dist = length(L);
  vec3 l = L / max(dist, 1e-4);
  float rr = _CursorLampRadius * _CursorLampRadius;
  float att = _CursorLampIntensity / pow(1. + dist * dist / rr, 2.);
  float diff = max(dot(n, l), 0.);
  vec3 v = normalize(_CameraPosition - p);
  vec3 hv = normalize(l + v);
  roughness = clamp(roughness, 0., 1.);
  float shin = mix(64., 6., roughness);
  float spec = pow(max(dot(n, hv), 0.), shin) * (1. - .75 * roughness) * _CursorLampSpecular;
  return (albedo * diff + spec) * _CursorLampColor * _CursorLampColor * att * _CursorLampOn;
}

vec3 reflection(vec3 p, vec3 n, float roughness) {
  vec3 v = normalize(p - _CameraPosition);
  vec3 r = normalize(reflect(v, n));
  vec3 lightPos = mix(_LightPosition, _MouseLightPosition, _ContentTransitionProgress);
  vec3 l = normalize(lightPos - p);
  float dist = max(distance(p, lightPos), 1.2);
  vec3 c = _LightColor * _LightColor;
  roughness = clamp(roughness, 0., 1.);
  float lp = max(1., _LightPower * roughness);
  float rDotL = max(0., dot(r, l));
  float b = pow(rDotL, lp) * _LightBrightness * lp / (dist * dist);
  return c * b;
}

void main(void) {
  vec2 texUV = vUV * 6.;
  vec3 baseAlbedo = texture(_AlbedoMap, texUV).rgb;
  // Brighter lush spring meadow ground albedo in daylight
  vec3 dayMeadowAlbedo = baseAlbedo * vec3(1.18, 1.55, 0.88) + vec3(0.03, 0.06, 0.015);
  vec3 albedo = mix(baseAlbedo, dayMeadowAlbedo, _DayAmount);
  float roughness = texture(_RoughnessMap, texUV).r;

  // Fallen cherry blossom petals concentrated naturally around the cherry tree base
  float treeDist = length(vWorld.xz - _LightPosition.xz);
  float petalRing = exp(-treeDist * treeDist / 26.0);
  vec2 cell = floor(vWorld.xz * 7.5);
  vec2 f = fract(vWorld.xz * 7.5) - 0.5;
  float h1 = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
  float h2 = fract(sin(dot(cell, vec2(269.5, 183.3))) * 43758.5453);
  vec2 offset = (vec2(h1, h2) - 0.5) * 0.65;
  float pd = length(f - offset);
  float petalMask = step(0.68 - petalRing * 0.42, h1) * smoothstep(0.14, 0.05, pd);
  vec3 fallenPetalCol = mix(vec3(0.95, 0.54, 0.74), vec3(1.0, 0.88, 0.93), h2);
  albedo = mix(albedo, fallenPetalCol, petalMask * 0.84);

  vec3 n = texture(_HeightMap, vUV).xyz;
  n += texture(_HeightMap, vUV * 8.).xyz * _MicroNormal;
  n = normalize(n);

  vec3 bakeChannels = min(texture(_LightMap, vUV).xyz, vec3(1.));
  float nightScale = 1.0 - _DayAmount;

  // --- Night lighting ---
  float bakeSkySq = bakeChannels.r * bakeChannels.r * mix(1., .5, _ContentTransitionProgress);
  vec3 nightBake = bakeSkySq * (_SkyColor * 0.95 + vec3(0.05, 0.10, 0.06));
  nightBake += mix(bakeChannels.y, bakeChannels.z, _LightBakeChannel) * _LightColor * _LightColor * (1. - _ContentTransitionProgress);

  // --- Day sunlight + sky fill + gentle dappled shade under the cherry blossom crown ---
  vec3 sunDir = normalize(_SkyLightDirection);
  float sunDiff = max(dot(n, sunDir), 0.0);
  float canopyShade = mix(1.0, 0.46, smoothstep(0.15, 0.85, bakeChannels.y));
  vec3 daySun = vec3(1.18, 1.08, 0.92) * (0.28 + 0.92 * sunDiff) * canopyShade;
  vec3 daySkyAmbient = vec3(0.26, 0.40, 0.56) * (0.45 + 0.55 * max(n.y, 0.0));
  vec3 dayPinkDapple = vec3(0.24, 0.12, 0.17) * bakeChannels.y * 0.55;
  vec3 dayLight = daySun + daySkyAmbient + dayPinkDapple;

  vec3 lightBake = mix(nightBake, dayLight, _DayAmount);
  vec3 c = lightBake;

  // Dynamic petal lightmap shines warmly at night, turns into delicate shimmer during daytime
  vec3 particleLight = texture(_ParticleLightMap, vUV).rgb;
  float particlePeak = max(particleLight.r, max(particleLight.g, particleLight.b));
  particleLight /= pow(1. + pow(particlePeak / _ParticleLightMax, 3.), 1. / 3.);
  c += particleLight * (1. - _ContentTransitionProgress) * mix(1.0, 0.16, _DayAmount);

  c *= albedo;
  c += fallenPetalCol * petalMask * (0.09 + petalRing * 0.24) * nightScale;
  c += reflection(vWorld, n, roughness) * 0.45 * nightScale;
  c += cursorLamp(vWorld, n, albedo, roughness) * mix(1.0, 0.35, _DayAmount);

  float dist = distance(vWorld, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(1.0, 0.48, _DayAmount), 1.);
  vec3 viewDir = normalize(vWorld - _CameraPosition);
  c = mix(c, getSky(viewDir), fog);
  c *= _IntroProgress;

  if (_DebugMode == 1) c = lightBake;
  else if (_DebugMode == 2) c = n * .5 + .5;
  else if (_DebugMode == 3) c = texture(_ParticleLightMap, vUV).rgb;
  else if (_DebugMode == 4) c = reflection(vWorld, n, roughness) + cursorLamp(vWorld, n, albedo, roughness);

  fragcolor = vec4(c, 1.);
}
`;

// ---------------------------------------------------------------------------
// Instanced 3D Swaying Grass Blades (60,000 blades, Night & Day)
// ---------------------------------------------------------------------------
export const GRASS_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec4 aInstancePos;
in vec4 aInstanceMeta;

out vec3 vWorld;
out vec3 vNormal;
out vec2 vTerrainUV;
out float vHeightFrac;
out float vHueShift;
out float vPetalFlag;

uniform sampler2D _HeightMap;
uniform mat4 _ViewProjection;
uniform mat4 _TerrainWorld;
uniform mat4 _TerrainInverse;
uniform float _Time;
uniform float _WindStrength;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;

void main(void) {
  vec2 baseXZ = aInstancePos.xy;
  vec4 localT = _TerrainInverse * vec4(baseXZ.x, 0.0, baseXZ.y, 1.0);
  vec2 uv = clamp(localT.xz * 0.5 + 0.5, 0.002, 0.998);
  vec4 nh = textureLod(_HeightMap, uv, 0.0);
  float groundY = (_TerrainWorld * vec4(localT.x, nh.w, localT.z, 1.0)).y;

  float t = aPos.y;
  float bladeH = aInstancePos.z;
  float yaw = aInstancePos.w;
  float lean = aInstanceMeta.x;
  float phase = aInstanceMeta.z;

  float gust1 = sin(_Time * (1.35 + _WindStrength * 0.55) + baseXZ.x * 0.42 + baseXZ.y * 0.28 + phase);
  float gust2 = cos(_Time * (2.2 + _WindStrength * 0.8) - baseXZ.x * 0.85 + baseXZ.y * 0.65);
  float flutter = (gust1 * 0.65 + gust2 * 0.35) * (0.14 + _WindStrength * 0.22);

  vec2 cursorDelta = baseXZ - _CursorLamp.xz;
  float cDist = length(cursorDelta);
  vec2 cursorPush = vec2(0.0);
  if (cDist > 0.001 && _CursorLampOn > 0.01) {
    float pushStrength = smoothstep(2.0, 0.25, cDist) * 0.22 * _CursorLampOn;
    cursorPush = (cursorDelta / cDist) * pushStrength;
  }

  float bend = t * t;
  float cosY = cos(yaw);
  float sinY = sin(yaw);

  float localX = aPos.x * (0.6 + 0.4 * bladeH);
  float localY = t * bladeH - bend * abs(flutter) * 0.14 * bladeH;
  float localZ = bend * lean * bladeH;

  vec3 rotPos = vec3(
    localX * cosY - localZ * sinY,
    localY,
    localX * sinY + localZ * cosY
  );

  rotPos.x += (flutter + 0.08 * _WindStrength) * bend * bladeH + cursorPush.x * bend;
  rotPos.z += (flutter * 0.45) * bend * bladeH + cursorPush.y * bend;

  vec3 worldPos = vec3(baseXZ.x, groundY - 0.03, baseXZ.y) + rotPos;
  gl_Position = _ViewProjection * vec4(worldPos, 1.0);

  vec3 bladeN = normalize(vec3(-sinY, 0.75 + t * 0.6, cosY));
  vNormal = normalize(mix(normalize(nh.xyz), bladeN, 0.45));
  vWorld = worldPos;
  vTerrainUV = uv;
  vHeightFrac = t;
  vHueShift = aInstanceMeta.y;
  vPetalFlag = aInstanceMeta.w;
}
`;

export const GRASS_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec3 vWorld;
in vec3 vNormal;
in vec2 vTerrainUV;
in float vHeightFrac;
in float vHueShift;
in float vPetalFlag;

uniform sampler2D _LightMap;
uniform sampler2D _ParticleLightMap;
uniform float _ParticleLightMax;
uniform vec3 _LightColor;
uniform vec3 _LightPosition;
uniform vec3 _CameraPosition;
uniform float _FogDensity;
uniform vec3 _CursorLamp;
uniform float _CursorLampOn;
uniform vec3 _CursorLampColor;
uniform float _CursorLampIntensity;
uniform float _CursorLampRadius;
uniform int _DebugMode;

${SKY_INCLUDE}

void main(void) {
  // Night vs sunlit spring grass palette
  vec3 nightRoot = vec3(0.04, 0.13, 0.06);
  vec3 nightTip = mix(vec3(0.18, 0.48, 0.20), vec3(0.30, 0.56, 0.24), vHueShift);

  vec3 dayRoot = vec3(0.045, 0.14, 0.035);
  vec3 dayTip = mix(vec3(0.18, 0.44, 0.095), vec3(0.34, 0.56, 0.13), vHueShift);

  vec3 rootCol = mix(nightRoot, dayRoot, _DayAmount);
  vec3 tipCol = mix(nightTip, dayTip, _DayAmount);
  vec3 albedo = mix(rootCol, tipCol, smoothstep(0.0, 1.0, vHeightFrac));

  // Occasional fallen sakura petal nestled among the swaying grass
  if (vPetalFlag > 0.5) {
    vec3 blossomTip = mix(vec3(1.0, 0.56, 0.76), vec3(1.0, 0.88, 0.94), vHueShift);
    albedo = mix(albedo, blossomTip, smoothstep(0.45, 0.9, vHeightFrac));
  }

  vec3 bake = min(texture(_LightMap, vTerrainUV).xyz, vec3(1.0));
  float rootAO = mix(0.28, 1.0, smoothstep(0.0, 0.78, vHeightFrac));
  vec3 viewDir = normalize(vWorld - _CameraPosition);
  vec3 sunDir = normalize(_SkyLightDirection);

  // --- Night lighting ---
  float bakeSkySq = bake.r * bake.r;
  vec3 nightSky = bakeSkySq * (_SkyColor * 0.72 + vec3(0.08, 0.22, 0.11));
  float moonBacklit = pow(max(0.0, dot(viewDir, sunDir)), 3.0) * vHeightFrac * 0.22;
  nightSky += (_SkyColor * 0.7 + vec3(0.20, 0.38, 0.20)) * moonBacklit;
  vec3 nightTree = bake.y * _LightColor * _LightColor * (0.85 + 0.65 * vHeightFrac);
  vec3 nightTotal = nightSky + nightTree;

  // --- Day sunlit meadow lighting + warm green translucency + soft shade under cherry tree ---
  float canopyShade = mix(1.0, 0.44, smoothstep(0.15, 0.85, bake.y));
  float sunWrap = max(dot(vNormal, sunDir) * 0.55 + 0.45, 0.0);
  float sunTranslucency = pow(max(0.0, dot(viewDir, sunDir)), 3.5) * vHeightFrac * canopyShade;
  vec3 daySun = vec3(1.18, 1.06, 0.86) * (0.35 + 0.85 * sunWrap) * canopyShade;
  vec3 daySkyFill = vec3(0.24, 0.38, 0.54) * (0.45 + 0.55 * vHeightFrac);
  vec3 daySSS = vec3(0.65, 0.82, 0.28) * sunTranslucency * 0.55;
  vec3 dayPinkFilter = vec3(0.22, 0.10, 0.15) * bake.y * 0.45;
  vec3 dayTotal = daySun + daySkyFill + daySSS + dayPinkFilter;

  vec3 particleLight = texture(_ParticleLightMap, vTerrainUV).rgb;
  float peak = max(particleLight.r, max(particleLight.g, particleLight.b));
  particleLight /= pow(1.0 + pow(peak / _ParticleLightMax, 3.0), 1.0 / 3.0);

  vec3 lighting = mix(nightTotal, dayTotal, _DayAmount) + particleLight * mix(1.15, 0.15, _DayAmount);
  vec3 col = lighting * albedo * rootAO;

  if (_CursorLampOn > 0.001) {
    vec3 L = _CursorLamp - vWorld;
    float d = length(L);
    float rr = _CursorLampRadius * _CursorLampRadius;
    float att = _CursorLampIntensity / pow(1.0 + d * d / rr, 2.0);
    float wrap = max(dot(vNormal, L / max(d, 1e-4)) * 0.5 + 0.5, 0.0);
    vec3 lampCol = mix(_CursorLampColor * _CursorLampColor, vec3(1.0, 0.94, 0.82), _DayAmount);
    col += albedo * lampCol * att * wrap * _CursorLampOn * (0.45 + 0.75 * vHeightFrac) * mix(1.0, 0.32, _DayAmount);
  }

  float dist = distance(vWorld, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(1.0, 0.48, _DayAmount), 1.0);
  col = mix(col, getSky(viewDir), fog);

  if (_DebugMode == 1) col = mix(nightTotal, dayTotal, _DayAmount);
  else if (_DebugMode == 2) col = vNormal * 0.5 + 0.5;
  else if (_DebugMode == 3) col = particleLight;
  else if (_DebugMode == 4) col = vec3(mix(moonBacklit, sunTranslucency, _DayAmount));

  fragcolor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Grounded 3D Cherry Blossom Tree (Night glow <-> Sunlit Spring Blossoms)
// ---------------------------------------------------------------------------
export const TREE_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec3 aNormal;
in vec4 aColor;

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _Time;
uniform float _WindStrength;

out vec3 vWorldPos;
out vec3 vNormal;
out vec4 vColor;
out float vCanopy;

void main(void) {
  vec3 local = aPos;
  float canopy = aColor.a;

  float hFactor = smoothstep(0.4, 4.8, local.y);
  float swayPhase = _Time * (1.15 + _WindStrength * 0.4) + local.x * 0.9 + local.z * 0.7;
  float sway = sin(swayPhase) * 0.055 * (0.45 + _WindStrength * 0.85) * hFactor;
  float flutter = cos(_Time * 2.4 + local.x * 2.7 - local.y * 2.1 + local.z * 2.3) * 0.025 * (0.4 + _WindStrength * 0.6) * canopy;

  local.x += sway + flutter;
  local.y += sin(swayPhase * 0.7 + local.x) * 0.015 * canopy;
  local.z += sway * 0.45 - flutter * 0.6;

  vec4 world = _World * vec4(local, 1.0);
  vWorldPos = world.xyz;
  vNormal = normalize((_World * vec4(aNormal, 0.0)).xyz);
  vColor = aColor;
  vCanopy = canopy;
  gl_Position = _ViewProjection * world;
}
`;

export const TREE_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec4 vColor;
in float vCanopy;

uniform vec3 _CameraPosition;
uniform vec3 _LightPosition;
uniform vec3 _LightColor;
uniform float _FogDensity;

layout(location = 0) out vec4 fragColor;

${SKY_INCLUDE}

void main(void) {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(_CameraPosition - vWorldPos);
  vec3 Lsun = normalize(_SkyLightDirection);
  vec3 Lcrown = normalize(_LightPosition - vWorldPos);

  float sunDiff = max(dot(N, Lsun), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);

  vec3 col;
  if (vCanopy < 0.05) {
    // --- Night bark ---
    vec3 barkNightBase = vColor.rgb * 0.62;
    float crownDist = length(_LightPosition - vWorldPos);
    float crownAtt = 1.0 / (1.0 + crownDist * crownDist * 0.28);
    float crownWrap = max(dot(N, Lcrown) * 0.5 + 0.5, 0.0);
    float upLight = max(N.y * 0.5 + 0.5, 0.0);

    vec3 nightBark = barkNightBase * (_SkyColor * 0.16 + vec3(0.04, 0.025, 0.05))
      + barkNightBase * _SkyColor * (sunDiff * 0.42 + rim * 0.45)
      + barkNightBase * _LightColor * _LightColor * (crownWrap * crownAtt * 0.95 + upLight * 0.22);

    // --- Day warm sunlit cherry bark with cool sky shadow fill ---
    vec3 barkDayBase = vColor.rgb * vec3(0.92, 0.80, 0.72);
    float upperShade = mix(0.55, 1.0, smoothstep(2.2, 0.0, crownDist));
    vec3 dayBark = barkDayBase * (
      vec3(1.15, 1.05, 0.92) * (sunDiff * 0.85 * upperShade)
      + vec3(0.28, 0.38, 0.52) * (0.42 + 0.35 * upLight)
      + vec3(0.42, 0.24, 0.30) * crownAtt * 0.4
    );

    col = mix(nightBark, dayBark, _DayAmount);
  } else {
    vec3 blossomCol = vColor.rgb;
    vec3 p3 = vWorldPos * 4.8;
    float dapple = 0.5 + 0.5 * sin(p3.x + cos(p3.y * 1.3)) * cos(p3.z + sin(p3.x * 1.1));
    float micro = 0.5 + 0.5 * sin(p3.x * 2.7 - p3.z * 2.3 + p3.y * 2.1);
    float textureMod = 0.72 + 0.28 * dapple + 0.14 * micro;

    float wrapSun = dot(N, Lsun) * 0.5 + 0.5;
    float upShade = smoothstep(-0.65, 0.85, N.y);

    // --- Night glowing sakura canopy ---
    vec3 nightShadow = vec3(0.42, 0.12, 0.28);
    vec3 nightBase = mix(nightShadow, blossomCol, 0.35 + 0.65 * upShade) * textureMod;
    vec3 nightCanopy = nightBase * (0.36 + 0.38 * wrapSun)
      + blossomCol * (0.18 + 0.26 * vCanopy) * (0.55 + 0.45 * upShade) * textureMod
      + vec3(1.0, 0.82, 0.92) * rim * (0.18 + 0.32 * sunDiff);

    // --- Day sunlit pastel sakura canopy (crisp sunlight + soft rose-violet shadows + translucency) ---
    vec3 dayShadow = vec3(0.68, 0.36, 0.54);
    vec3 dayBright = mix(blossomCol, vec3(1.0, 0.92, 0.96), 0.25);
    vec3 dayBase = mix(dayShadow, dayBright, 0.28 + 0.72 * (0.55 * wrapSun + 0.45 * upShade)) * (0.82 + 0.22 * dapple);
    float backlit = pow(max(0.0, dot(-V, Lsun)), 3.0) * 0.35;
    vec3 dayCanopy = dayBase * (vec3(0.32, 0.38, 0.50) + vec3(0.95, 0.88, 0.82) * (0.25 + 0.75 * wrapSun))
      + vec3(1.0, 0.78, 0.88) * (backlit + rim * 0.14);

    col = mix(nightCanopy, dayCanopy, _DayAmount);
  }

  float dist = distance(vWorldPos, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(0.65, 0.32, _DayAmount), 1.0);
  vec3 viewDir = normalize(vWorldPos - _CameraPosition);
  col = mix(col, getSky(viewDir), fog);

  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Instanced 3D Sakura Blossom Cluster Cards (3,000+ lacy 5-petal sprigs)
// ---------------------------------------------------------------------------
export const BLOSSOM_VERT = /* glsl */ `#version 300 es
in vec2 aCorner;
in vec4 aInstPosSize;
in vec4 aInstColorRot;

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform vec3 _CameraRight;
uniform vec3 _CameraUp;
uniform float _Time;
uniform float _WindStrength;

out vec2 vUV;
out vec3 vColor;
out float vSeed;
out vec3 vWorldPos;

void main(void) {
  vec3 local = aInstPosSize.xyz;
  float size = aInstPosSize.w;
  float seed = aInstColorRot.w;

  float hFactor = smoothstep(0.4, 4.8, local.y);
  float swayPhase = _Time * (1.15 + _WindStrength * 0.4) + local.x * 0.9 + local.z * 0.7;
  float sway = sin(swayPhase) * 0.055 * (0.45 + _WindStrength * 0.85) * hFactor;
  float flutter = sin(_Time * (2.6 + fract(seed) * 1.5) + seed * 23.0) * 0.032 * (0.45 + _WindStrength * 0.65);

  local.x += sway + flutter;
  local.y += cos(_Time * 2.1 + seed * 17.0) * 0.018;
  local.z += sway * 0.45 - flutter * 0.5;

  vec3 centerWorld = (_World * vec4(local, 1.0)).xyz;

  float ang = seed * 6.28318 + sin(_Time * 1.5 + seed * 11.0) * 0.16 * (0.5 + _WindStrength * 0.5);
  float cs = cos(ang), sn = sin(ang);
  vec2 rc = vec2(aCorner.x * cs - aCorner.y * sn, aCorner.x * sn + aCorner.y * cs) * size;

  vec3 worldPos = centerWorld + _CameraRight * rc.x + _CameraUp * rc.y;
  gl_Position = _ViewProjection * vec4(worldPos, 1.0);

  vUV = aCorner;
  vColor = aInstColorRot.rgb;
  vSeed = seed;
  vWorldPos = worldPos;
}
`;

export const BLOSSOM_FRAG = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUV;
in vec3 vColor;
in float vSeed;
in vec3 vWorldPos;

uniform vec3 _CameraPosition;
uniform vec3 _LightPosition;
uniform float _FogDensity;

layout(location = 0) out vec4 fragColor;

${SKY_INCLUDE}

float sakuraFlower(vec2 p, float radius) {
  float r = length(p);
  float a = atan(p.y, p.x);
  float petals = 0.74 + 0.26 * cos(5.0 * a) - 0.08 * pow(max(0.0, cos(5.0 * a)), 6.0);
  return smoothstep(radius * petals, radius * petals * 0.72, r);
}

void main(void) {
  float f0 = sakuraFlower(vUV - vec2( 0.00,  0.22), 0.52);
  float f1 = sakuraFlower(vUV - vec2(-0.32, -0.22), 0.48);
  float f2 = sakuraFlower(vUV - vec2( 0.34, -0.18), 0.46);
  float alpha = max(f0, max(f1, f2));

  if (alpha < 0.18) discard;

  float c0 = smoothstep(0.16, 0.02, length(vUV - vec2( 0.00,  0.22)));
  float c1 = smoothstep(0.14, 0.02, length(vUV - vec2(-0.32, -0.22)));
  float c2 = smoothstep(0.14, 0.02, length(vUV - vec2( 0.34, -0.18)));
  float centerMask = clamp(c0 + c1 + c2, 0.0, 1.0);

  vec3 fromCenter = normalize(vWorldPos - _LightPosition);
  float sunSide = dot(fromCenter, normalize(_SkyLightDirection)) * 0.5 + 0.5;
  float topGrad = smoothstep(-0.8, 0.85, fromCenter.y);

  // Night luminous blossoms
  vec3 nightPetal = mix(vColor * vec3(0.86, 0.58, 0.74), vColor * vec3(1.12, 1.06, 1.10), 0.35 + 0.45 * sunSide + 0.2 * topGrad);
  nightPetal = mix(nightPetal, vec3(0.82, 0.26, 0.48), centerMask * 0.58);
  vec3 nightCol = nightPetal * (0.62 + 0.34 * topGrad + 0.16 * sunSide);

  // Day sunlit spring cherry blossoms: crisp pink-to-white sunlit blooms with warm golden-pink highlight & soft shade
  vec3 dayPetal = mix(vColor * vec3(0.76, 0.46, 0.62), mix(vColor, vec3(1.0, 0.96, 0.98), 0.35), 0.25 + 0.52 * sunSide + 0.23 * topGrad);
  dayPetal = mix(dayPetal, vec3(0.86, 0.24, 0.46), centerMask * 0.65);
  vec3 dayCol = dayPetal * (0.58 + 0.46 * sunSide + 0.24 * topGrad) * vec3(1.04, 0.99, 0.98);

  vec3 col = mix(nightCol, dayCol, _DayAmount);

  float dist = distance(vWorldPos, _CameraPosition);
  float fog = min(dist * _FogDensity * mix(0.65, 0.32, _DayAmount), 1.0);
  vec3 viewDir = normalize(vWorldPos - _CameraPosition);
  col = mix(col, getSky(viewDir), fog);

  fragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Program 3: Radial Volumetric Sakura Halo behind the Cherry Tree Crown
// ---------------------------------------------------------------------------
export const GLOW_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;

uniform mat4 _ViewProjection;
uniform mat4 _World;
uniform float _AspectRatio;
uniform float _Scale;

out vec2 vUV;

void main(void) {
  vec3 local = aPos * _Scale;
  local.x *= _AspectRatio;
  local.z += .35;
  vec4 pos = _World * vec4(local, 1.0);
  vUV = aUV0;
  gl_Position = _ViewProjection * pos;
}
`;

export const GLOW_FRAG = /* glsl */ `#version 300 es
precision mediump float;

uniform sampler2D _Texture;
uniform float _Opacity;
uniform float _Additive;
uniform float _RayDistance;

in vec2 vUV;
layout(location = 0) out vec4 fragColor;

vec4 ts(vec2 uv) {
  float a = smoothstep(1., 0.45, length(uv * 2. - 1.));
  return vec4(texture(_Texture, uv).rgb, a);
}

float IGN(vec2 coord) {
  return fract(52.9829189 * fract(0.06711056 * coord.x + 0.00583715 * coord.y));
}

void main(void) {
  float offset = IGN(gl_FragCoord.xy);
  vec4 sum = vec4(0.0);
  float weightSum = 0.0;
  vec2 centered = vUV - 0.5;
  vec2 scaled = centered * (1. + _RayDistance);
  for (int i = 0; i < 8; i++) {
    float phase = (offset + float(i)) / 8.0;
    vec2 uv = scaled * (1. + phase * _RayDistance) + .5;
    float weight = 1. - phase;
    sum += ts(uv) * weight;
    weightSum += weight;
  }
  vec4 c = sum / weightSum;
  c.xyz *= c.xyz;
  float a = c.w * _Opacity;
  fragColor = vec4(c.xyz * (a * (1.0 + _Additive)), a);
}
`;

// ---------------------------------------------------------------------------
// Program 1: Fluttering Sakura Petals (Continuous Additive Night <-> Premultiplied Crisp Day)
// ---------------------------------------------------------------------------
export const PARTICLE_VERT = /* glsl */ `#version 300 es
in vec4 aData;

out vec4 vColor;
out vec3 vDayColor;
out float vSpin;
out float vTumble;
out float vTrail;
out float vNearFade;

uniform sampler2D _Positions0;
uniform sampler2D _Positions1;
uniform sampler2D _Positions2;
uniform mat4 _ViewProjection0;
uniform mat4 _ViewProjection1;
uniform mat4 _ViewProjection2;

uniform float _Time;
uniform float _DayAmount;
uniform float _IntroBrightness;
uniform float _PointSize;
uniform float _ScreenHeight;
uniform float _Brightness;
uniform vec3 _Color0;
uniform vec3 _Color1;
uniform vec3 _Color2;

void main(void) {
  vec4 data0 = texture(_Positions0, aData.xy);
  vec4 data1 = texture(_Positions1, aData.xy);
  vec4 data2 = texture(_Positions2, aData.xy);

  vec4 screen0 = _ViewProjection0 * vec4(data0.xyz, 1.);
  vec4 screen1 = _ViewProjection1 * vec4(data1.xyz, 1.);
  vec4 screen2 = _ViewProjection2 * vec4(data2.xyz, 1.);

  if (aData.z <= 1.) {
    gl_Position = mix(screen0, screen1, aData.z);
  } else {
    gl_Position = mix(screen1, screen2, aData.z - 1.);
  }

  float age = data0.w;
  float trail = aData.z * 0.5;
  float sizeRand = 0.42 + 0.72 * fract(sin(dot(aData.xy, vec2(127.1, 311.7))) * 43758.5453);
  float life = smoothstep(.5, .38, abs(age - .5));
  float size = life * sizeRand * mix(1.25, 0.55, trail);

  float nearFade = smoothstep(0.55, 2.1, gl_Position.w);
  gl_PointSize = clamp(size * _PointSize * _ScreenHeight / max(gl_Position.w, 0.65), 0.0, 36.0);
  if (size <= 0.001 || gl_Position.w <= 0.45) gl_Position = vec4(2., 2., 2., 1.);

  float seed = fract(sin(dot(aData.xy, vec2(269.5, 183.3))) * 43758.5453);
  vec3 c0 = _Color0 * _Color0;
  vec3 c1 = _Color1 * _Color1;
  vec3 c2 = _Color2 * _Color2;
  vec3 c = seed < 0.5
    ? mix(c0, c1, seed * 2.0)
    : mix(c1, c2, (seed - 0.5) * 2.0);

  // Night luminous additive color
  float trailFade = mix(1.45, 0.26, pow(trail, 0.75)) * nearFade;
  vColor = vec4(c * (_Brightness * _IntroBrightness * trailFade), 1.);

  // Day sunlit crisp sakura petal color (rich pink, soft pink, white-pink)
  vec3 dc0 = vec3(0.95, 0.34, 0.58);
  vec3 dc1 = vec3(1.00, 0.66, 0.80);
  vec3 dc2 = vec3(1.00, 0.91, 0.95);
  vec3 dc = seed < 0.5
    ? mix(dc0, dc1, seed * 2.0)
    : mix(dc1, dc2, (seed - 0.5) * 2.0);
  vDayColor = dc * (0.92 + 0.22 * sin(_Time * 2.2 + seed * 19.0));

  float rotSpeed = 1.6 + seed * 2.8;
  vSpin = _Time * rotSpeed + aData.x * 37.0 + aData.y * 19.0 - trail * 0.45;
  vTumble = _Time * (2.1 + sizeRand * 2.2) + aData.y * 53.0;
  vTrail = trail;
  vNearFade = nearFade * life;
}
`;

export const PARTICLE_FRAG = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) out vec4 fragcolor;

in vec4 vColor;
in vec3 vDayColor;
in float vSpin;
in float vTumble;
in float vTrail;
in float vNearFade;

uniform float _Hardness;
uniform float _DayAmount;

void main(void) {
  vec2 uv = gl_PointCoord.xy * 2. - 1.;

  float cs = cos(vSpin);
  float sn = sin(vSpin);
  vec2 p = vec2(uv.x * cs - uv.y * sn, uv.x * sn + uv.y * cs);
  float flipScale = 0.45 + 0.55 * abs(cos(vTumble));
  p.x /= flipScale;

  float taper = mix(0.62, 1.08, smoothstep(-0.85, 0.55, p.y));
  vec2 q = vec2(p.x / max(taper, 0.25), p.y * 0.88);
  float notch = exp(-abs(q.x) * 6.5) * smoothstep(0.1, 0.85, q.y) * 0.34;
  float petalDist = length(vec2(q.x * 1.48, q.y + notch));

  float d = max(length(vec2(dFdx(petalDist), dFdy(petalDist))), 0.04);
  float petalShape = smoothstep(0.86, max(0.86 - d * 2.2, 0.25), petalDist);

  // Night mode: glowing petal + luminous motion-blur trail (blended additively via alpha=0)
  float glowDisc = smoothstep(1.0, min(1.0 - d, _Hardness * 0.65), length(uv));
  float nightAlpha = mix(max(petalShape, glowDisc * 0.32), glowDisc * 0.72, smoothstep(0.0, 0.55, vTrail));
  vec3 tint = mix(vec3(1.0), vec3(1.22, 1.12, 1.18), petalShape * (1.0 - vTrail) * 0.55);
  vec3 nightRGB = vColor.rgb * tint * nightAlpha;

  // Day mode: crisp sunlit fluttering sakura petals with subtle airy motion trail (premultiplied alpha)
  float dayTrailFade = mix(0.92, 0.08, smoothstep(0.0, 0.45, vTrail));
  float dayAlpha = petalShape * dayTrailFade * vNearFade;
  // Subtle sunlit sheen gradient across each tumbling petal
  float sheen = 0.88 + 0.26 * smoothstep(-0.5, 0.6, p.y);
  vec3 dayRGB = vDayColor * sheen * dayAlpha;

  // Continuous blend using gl.blendFunc(ONE, ONE_MINUS_SRC_ALPHA):
  // alpha=0 => pure additive (night), alpha=dayAlpha => crisp premultiplied alpha (day)
  vec3 outRGB = mix(nightRGB, dayRGB, _DayAmount);
  float outA = dayAlpha * _DayAmount;
  if (outRGB.r + outRGB.g + outRGB.b + outA < 0.001) discard;
  fragcolor = vec4(outRGB, outA);
}
`;

// ---------------------------------------------------------------------------
// Program 2: Dynamic Particle LightMap Splatting onto the Grass Meadow
// ---------------------------------------------------------------------------
export const PARTICLE_LIGHTMAP_VERT = /* glsl */ `#version 300 es
in vec2 aUV;

out vec4 vColor;
out vec3 vParticlePos;
out float vSize;

uniform sampler2D _Positions;
uniform float _PointSize;
uniform float _Resolution;
uniform float _Brightness;
uniform float _Amount;
uniform vec3 _Color0;
uniform vec3 _Color1;
uniform vec3 _Color2;
uniform mat4 _TerrainInverse;

void main(void) {
  vec4 data = texture(_Positions, aUV);
  vec3 p = data.xyz;
  vec4 normalized = _TerrainInverse * vec4(p, 1.);
  gl_Position = vec4(normalized.x, normalized.z, 0., 1.);

  float size = smoothstep(.5, .4, abs(data.w - .5)) * (0.45 + 0.55 * aUV.x) * _PointSize;
  gl_PointSize = size * _Resolution;

  float seed = fract(sin(dot(aUV, vec2(269.5, 183.3))) * 43758.5453);
  vec3 c0 = _Color0 * _Color0;
  vec3 c1 = _Color1 * _Color1;
  vec3 c2 = _Color2 * _Color2;
  vec3 c = seed < 0.5
    ? mix(c0, c1, seed * 2.0)
    : mix(c1, c2, (seed - 0.5) * 2.0);

  vColor = vec4(c, 1.) * (_Brightness * _Amount);
  vParticlePos = normalized.xyz;
  vSize = size;
}
`;

export const PARTICLE_LIGHTMAP_FRAG = /* glsl */ `#version 300 es
precision highp float;
layout(location = 0) out vec4 fragcolor;

in vec4 vColor;
in vec3 vParticlePos;
in float vSize;

uniform float _Falloff;
uniform float _Resolution;
uniform sampler2D _HeightMap;
uniform float _FloorDrop;

void main(void) {
  vec2 uv = gl_FragCoord.xy / _Resolution;
  vec4 normalHeight = texture(_HeightMap, uv);
  vec3 n = normalize(normalHeight.xyz);
  float h = normalHeight.w + _FloorDrop;

  vec3 p = vec3(uv.x, h, uv.y);
  p.xz = p.xz * 2.0 - 1.0;
  vec3 delta = p - vParticlePos;
  float dist = length(delta);
  if (dist > vSize) discard;

  float brightness = 1.0 - min(dist / vSize, 1.0);
  brightness = pow(brightness, _Falloff);
  brightness *= max(0.0, dot(n, normalize(-delta)));

  fragcolor = vColor * brightness;
}
`;

// ---------------------------------------------------------------------------
// Programs 4, 5, 6: Dual-Kawase Mipmap Bloom + ACES Tonemap + Vignette + Grain
// ---------------------------------------------------------------------------
export const BLOOM_VERT = /* glsl */ `#version 300 es
in vec3 aPos;
in vec2 aUV0;

out vec2 vUV;
out vec2 vUV1;
out vec2 vUV2;
out vec2 vUV3;
out vec2 vUV4;

uniform vec2 _SourceTexelSize;
uniform float _RotateSample;

void main(void) {
  vUV = aUV0;
  vUV1 = vUV + vec2(-1., -1.) * _SourceTexelSize;
  vUV2 = vUV + vec2( 1., -1.) * _SourceTexelSize;
  vUV3 = vUV + vec2(-1.,  1.) * _SourceTexelSize;
  vUV4 = vUV + vec2( 1.,  1.) * _SourceTexelSize;

  vUV1 += vec2(-1.,  1.) * _SourceTexelSize * _RotateSample;
  vUV2 += vec2(-1., -1.) * _SourceTexelSize * _RotateSample;
  vUV3 += vec2( 1.,  1.) * _SourceTexelSize * _RotateSample;
  vUV4 += vec2( 1., -1.) * _SourceTexelSize * _RotateSample;

  gl_Position = vec4(aPos, 1.0);
}
`;

export function makeBloomFrag(mode) {
  const define = mode === 'first' ? '#define FIRST_PASS 1' : mode === 'last' ? '#define LAST_PASS 1' : '';
  return /* glsl */ `#version 300 es
${define}
precision highp float;

in vec2 vUV;
in vec2 vUV1;
in vec2 vUV2;
in vec2 vUV3;
in vec2 vUV4;

out vec4 fragColor;

uniform sampler2D _Texture;
uniform float _PassBoost;

#ifdef LAST_PASS
uniform sampler2D _Source;
uniform float _NoiseAmount;
uniform float _VignetteStrength;
uniform vec3 _FloorColor;
uniform float _Floor;

vec2 uf2(uvec2 v) {
  return vec2(v & uvec2(0x7fffffffU)) / float(0x7fffffff);
}
uint baseHash21uu(uvec2 p) {
  p = 1103515245U * ((p >> 1U) ^ (p.yx));
  uint h32 = 1103515245U * ((p.x) ^ (p.y >> 3U));
  return h32 ^ (h32 >> 16);
}
vec2 baseHash12ff(vec2 seed) {
  uint n = baseHash21uu(floatBitsToUint(seed));
  return uf2(uvec2(n, n * 48271U));
}
float triangleNoise(vec2 seed) {
  vec2 h = baseHash12ff(seed);
  return h.x + h.y - 1.;
}

vec3 linearToGamma(vec3 linRGB) {
  return max(1.055 * pow(linRGB, vec3(0.416666667)) - 0.055, vec3(0));
}

vec3 acesTonemap(vec3 color) {
  mat3 m1 = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777
  );
  mat3 m2 = mat3(
    1.60475, -0.10208, -0.00327,
    -0.53108, 1.10813, -0.07276,
    -0.07367, -0.00605, 1.07602
  );
  vec3 v = m1 * color;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(m2 * (a / b), 0.0, 1.0);
}
#endif

#ifdef FIRST_PASS
uniform float _Threshold;
uniform float _Strength;
vec3 prefilter(in vec3 c) {
  float brightness = max(c.r, max(c.g, c.b));
  float contribution = max(0., brightness - _Threshold);
  return c * (contribution * _Strength * _Strength);
}
#endif

vec3 ts(in vec2 uv) {
  #ifdef FIRST_PASS
    return prefilter(texture(_Texture, uv).xyz);
  #else
    return texture(_Texture, uv).xyz;
  #endif
}

void main(void) {
  vec3 s = ts(vUV1) + ts(vUV2) + ts(vUV3) + ts(vUV4);
  #ifdef LAST_PASS
    vec3 col = s * 0.25;
    col += texture(_Source, vUV).xyz;
    col = acesTonemap(col);
    col = linearToGamma(col);
    vec2 q = vUV - 0.5;
    float vignette = 1. - pow(dot(q, q), 2.) * _VignetteStrength;
    col *= vignette;
    col = max(col, _FloorColor * _Floor);
    col += triangleNoise(gl_FragCoord.xy) * _NoiseAmount;
    fragColor = vec4(clamp(col, 0., 1.), 1.);
  #else
    fragColor = vec4(s * (0.25 * (1. + _PassBoost)), 1.);
  #endif
}
`;
}
