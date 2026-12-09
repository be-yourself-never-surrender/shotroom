#version 300 es
precision highp float;

// Shotroom GPU Chroma-Key Compositing Shader (Rec.709 YCbCr Euclidean distance + spill suppression)
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uForeground;
uniform sampler2D uBackground;
uniform vec3 uKeyColor;         // Target screen color in linear RGB (e.g. vec3(0.08, 0.72, 0.22))
uniform float uSimilarity;      // Matte threshold (0.05 - 0.55)
uniform float uSmoothness;      // Soft feather width (0.02 - 0.25)
uniform float uSpillSuppress;   // Green/blue edge spill suppression strength (0.0 - 1.0)
uniform int uHasBackground;     // 0 = alpha-cutout output, 1 = composite over uBackground

vec2 rgbToCbCr(vec3 c) {
  float cb = -0.1146 * c.r - 0.3854 * c.g + 0.5000 * c.b;
  float cr =  0.5000 * c.r - 0.4542 * c.g - 0.0458 * c.b;
  return vec2(cb, cr);
}

void main() {
  vec4 fg = texture(uForeground, vUv);
  vec2 fgChroma = rgbToCbCr(fg.rgb);
  vec2 keyChroma = rgbToCbCr(uKeyColor);

  float chromaDist = distance(fgChroma, keyChroma);
  float matte = smoothstep(uSimilarity, uSimilarity + max(0.005, uSmoothness), chromaDist);

  // Neutralize green/blue bounce spill on hair & shoulder edges
  vec3 despill = fg.rgb;
  if (uSpillSuppress > 0.001) {
    float avgRb = 0.5 * (fg.r + fg.b);
    float greenExcess = max(0.0, fg.g - avgRb);
    float blueExcess = max(0.0, fg.b - 0.5 * (fg.r + fg.g));
    if (uKeyColor.g >= uKeyColor.b) {
      despill.g -= greenExcess * uSpillSuppress * (1.0 - matte * 0.45);
    } else {
      despill.b -= blueExcess * uSpillSuppress * (1.0 - matte * 0.45);
    }
  }

  float outAlpha = fg.a * matte;
  if (uHasBackground == 1) {
    vec4 bg = texture(uBackground, vUv);
    vec3 comp = mix(bg.rgb, clamp(despill, 0.0, 1.0), outAlpha);
    fragColor = vec4(comp, 1.0);
  } else {
    fragColor = vec4(clamp(despill, 0.0, 1.0), outAlpha);
  }
}
