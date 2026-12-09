#version 300 es
precision highp float;

// Shotroom Anamorphic 2x Cinema Lens Shader
// Simulates subtle barrel distortion, lateral chromatic aberration, and horizontal streak flares.
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform vec2 uTexelSize;
uniform float uBarrelDistortion; // -0.15 to +0.15
uniform float uChromaticShift;   // 0.0 to 1.0 lateral R/B edge fringe
uniform float uStreakIntensity;  // 0.0 to 1.0 anamorphic horizontal flare
uniform vec3 uStreakTint;        // Classic Panavision blue vec3(0.35, 0.72, 1.0) or warm amber

vec2 distortUv(vec2 uv, float k) {
  vec2 centered = uv - 0.5;
  float r2 = dot(centered, centered);
  vec2 warped = centered * (1.0 + k * r2);
  return warped + 0.5;
}

void main() {
  vec2 uv = distortUv(vUv, uBarrelDistortion);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // Edge-weighted lateral chromatic aberration (strongest near corners)
  vec2 dir = uv - 0.5;
  float edgeWeight = dot(dir, dir) * 2.2;
  vec2 caOffset = dir * edgeWeight * uChromaticShift * 0.012;

  float r = texture(uTexture, clamp(uv + caOffset, 0.0, 1.0)).r;
  float g = texture(uTexture, uv).g;
  float b = texture(uTexture, clamp(uv - caOffset, 0.0, 1.0)).b;
  float a = texture(uTexture, uv).a;
  vec3 color = vec3(r, g, b);

  // Horizontal anamorphic cylindrical lens flare streak across specular highlights
  if (uStreakIntensity > 0.001) {
    float streak = 0.0;
    const int TAPS = 16;
    for (int i = -TAPS; i <= TAPS; i++) {
      if (i == 0) continue;
      float fi = float(i);
      vec2 sUv = vec2(clamp(uv.x + fi * uTexelSize.x * 7.5, 0.0, 1.0), uv.y);
      vec3 px = texture(uTexture, sUv).rgb;
      float luma = dot(px, vec3(0.2126, 0.7152, 0.0722));
      float hot = smoothstep(0.82, 0.99, luma);
      float falloff = exp(-abs(fi) * 0.16);
      streak += hot * falloff;
    }
    streak /= float(TAPS);
    color += uStreakTint * streak * uStreakIntensity * 0.85;
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), a);
}
