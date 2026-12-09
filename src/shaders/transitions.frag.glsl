#version 300 es
precision highp float;

// Shotroom GPU NLE Timeline Transition Shader
// Mode 0: Cross-Dissolve | Mode 1: Dip-to-Black | Mode 2: Directional Luma Wipe | Mode 3: Whip-Pan Blur
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uFrom;
uniform sampler2D uTo;
uniform float uProgress;   // 0.0 -> 1.0
uniform int uMode;         // 0=dissolve, 1=dip-black, 2=wipe, 3=whip-pan
uniform float uFeather;    // Edge softness for wipes (0.02 - 0.25)

vec4 sampleMotionBlur(sampler2D tex, vec2 uv, vec2 vel) {
  vec4 acc = vec4(0.0);
  const int SAMPLES = 9;
  for (int i = 0; i < SAMPLES; i++) {
    float t = (float(i) / float(SAMPLES - 1)) - 0.5;
    acc += texture(tex, clamp(uv + vel * t, vec2(0.001), vec2(0.999)));
  }
  return acc / float(SAMPLES);
}

void main() {
  float p = clamp(uProgress, 0.0, 1.0);

  if (uMode == 1) {
    // Smooth cinema dip-to-black
    if (p < 0.5) {
      float k = 1.0 - smoothstep(0.0, 0.5, p);
      vec4 fromPx = texture(uFrom, vUv);
      fragColor = vec4(fromPx.rgb * k, 1.0);
    } else {
      float k = smoothstep(0.5, 1.0, p);
      vec4 toPx = texture(uTo, vUv);
      fragColor = vec4(toPx.rgb * k, 1.0);
    }
    return;
  }

  if (uMode == 2) {
    // Directional horizontal wipe with feathered edge
    float edge = max(0.01, uFeather);
    float mask = 1.0 - smoothstep(p - edge, p + edge, vUv.x);
    vec4 fromPx = texture(uFrom, vUv);
    vec4 toPx = texture(uTo, vUv);
    fragColor = mix(fromPx, toPx, mask);
    return;
  }

  if (uMode == 3) {
    // High-energy UGC / Action Whip-Pan directional motion blur
    float blurCurve = sin(p * 3.14159265);
    vec2 vel = vec2(blurCurve * 0.11, 0.0);
    vec2 fromUv = vec2(fract(vUv.x + p), vUv.y);
    vec2 toUv = vec2(fract(vUv.x - (1.0 - p)), vUv.y);
    vec4 a = sampleMotionBlur(uFrom, fromUv, vel);
    vec4 b = sampleMotionBlur(uTo, toUv, vel);
    fragColor = mix(a, b, smoothstep(0.32, 0.68, p));
    return;
  }

  // Default: optical S-curve cross-dissolve
  float s = p * p * (3.0 - 2.0 * p);
  fragColor = mix(texture(uFrom, vUv), texture(uTo, vUv), s);
}
