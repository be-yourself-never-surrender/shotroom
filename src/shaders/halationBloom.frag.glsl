#version 300 es
precision highp float;

// Shotroom 35mm Kodak Vision3 Optical Halation & Specular Bloom Shader
// Models light scattering through emulsion back-layer onto red-sensitive dye layers.
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform vec2 uTexelSize;         // 1.0 / resolution
uniform float uThreshold;        // Specular knee (default 0.72)
uniform float uHalationStrength; // Red-orange edge bleed intensity (0.0 - 1.0)
uniform float uBloomStrength;    // Soft neutral highlight bloom (0.0 - 1.0)
uniform float uRadius;           // Optical scatter radius in texels (2.0 - 12.0)

float luminance(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 brightExtract(vec3 c, float threshold) {
  float l = luminance(c);
  float knee = smoothstep(threshold - 0.12, threshold + 0.16, l);
  return c * knee;
}

void main() {
  vec4 base = texture(uTexture, vUv);
  vec3 bloomAccum = vec3(0.0);
  vec3 halationAccum = vec3(0.0);
  float weightSum = 0.0;

  // 13-tap golden-angle optical scatter kernel
  const vec2 OFFSETS[12] = vec2[12](
    vec2( 1.000,  0.000),
    vec2( 0.866,  0.500),
    vec2( 0.500,  0.866),
    vec2( 0.000,  1.000),
    vec2(-0.500,  0.866),
    vec2(-0.866,  0.500),
    vec2(-1.000,  0.000),
    vec2(-0.866, -0.500),
    vec2(-0.500, -0.866),
    vec2( 0.000, -1.000),
    vec2( 0.500, -0.866),
    vec2( 0.866, -0.500)
  );

  for (int ring = 1; ring <= 2; ring++) {
    float r = uRadius * float(ring);
    float w = (ring == 1) ? 0.65 : 0.35;
    for (int i = 0; i < 12; i++) {
      vec2 sampleUv = clamp(vUv + OFFSETS[i] * uTexelSize * r, vec2(0.001), vec2(0.999));
      vec3 px = texture(uTexture, sampleUv).rgb;
      vec3 hi = brightExtract(px, uThreshold);
      bloomAccum += hi * w;
      // Red-orange dye bleed characteristic of remjet-removed Vision3 film stock
      halationAccum += vec3(hi.r * 1.15, hi.g * 0.36, hi.b * 0.08) * w;
      weightSum += w;
    }
  }

  bloomAccum /= max(1.0, weightSum);
  halationAccum /= max(1.0, weightSum);

  vec3 outColor = base.rgb + bloomAccum * uBloomStrength * 0.55 + halationAccum * uHalationStrength * 0.72;
  // Soft highlight roll-off to prevent harsh digital clipping
  outColor = outColor / (1.0 + max(vec3(0.0), outColor - 0.85) * 0.35);
  fragColor = vec4(clamp(outColor, 0.0, 1.0), base.a);
}
