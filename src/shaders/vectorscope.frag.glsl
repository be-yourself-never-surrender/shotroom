#version 300 es
precision highp float;

// Shotroom GPU Rec.709 CbCr Vectorscope Shader
// Plots chroma distribution with skin-tone I-line and broadcast saturation graticules.
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform float uGain;

vec2 rgbToCbCr(vec3 c) {
  float cb = -0.1146 * c.r - 0.3854 * c.g + 0.5000 * c.b;
  float cr =  0.5000 * c.r - 0.4542 * c.g - 0.0458 * c.b;
  return vec2(cb, cr);
}

void main() {
  // Vectorscope coordinates centered at (0, 0) covering [-0.55, +0.55]
  vec2 pos = (vUv - 0.5) * vec2(1.1, -1.1);
  float radius = length(pos);

  // Dark anodized scope backdrop
  vec3 bg = vec3(0.025, 0.032, 0.047);

  // Outer 100% & inner 75% Rec.709 saturation rings
  float ringOuter = smoothstep(0.008, 0.0, abs(radius - 0.50));
  float ring75 = smoothstep(0.006, 0.0, abs(radius - 0.375));
  float crossAxis = smoothstep(0.004, 0.0, min(abs(pos.x), abs(pos.y))) * step(radius, 0.50);

  // Broadcast skin-tone I-line (approx 123 degrees in Cb/Cr plane)
  vec2 iDir = normalize(vec2(-0.545, 0.838));
  float proj = dot(pos, iDir);
  float distI = length(pos - iDir * clamp(proj, 0.0, 0.50));
  float skinLine = smoothstep(0.006, 0.0, distI) * step(0.0, proj);

  vec3 graticule = vec3(0.14) * (ringOuter + ring75 * 0.65 + crossAxis * 0.45) +
                   vec3(0.89, 0.66, 0.23) * skinLine * 0.55;

  // 16x16 stratified chroma density accumulation across the frame
  vec3 trace = vec3(0.0);
  const int GRID = 16;
  for (int y = 0; y < GRID; y++) {
    for (int x = 0; x < GRID; x++) {
      vec2 suv = (vec2(float(x), float(y)) + 0.5) / float(GRID);
      vec3 px = texture(uTexture, suv).rgb;
      vec2 chroma = rgbToCbCr(px);
      float d = length(chroma - pos);
      float splat = exp(-(d * d) / 0.0012);
      trace += px * splat;
    }
  }

  trace = (trace / float(GRID * GRID)) * 28.0 * max(0.5, uGain);
  vec3 finalColor = bg + graticule + trace * step(radius, 0.52);
  fragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
}
