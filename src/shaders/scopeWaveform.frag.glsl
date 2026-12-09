#version 300 es
precision highp float;

// Shotroom GPU Rec.709 Luma / RGB Waveform Scope Shader
// Samples vertical columns of the graded frame and renders calibrated IRE trace intensity.
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform int uMode;           // 0 = RGB Overlay, 1 = Luma IRE, 2 = RGB Parade
uniform float uGain;         // Trace intensity multiplier (default 1.35)
uniform vec2 uResolution;    // Scope canvas pixel size

const int SAMPLES = 48;

void main() {
  float targetIre = 1.0 - vUv.y;
  float bandTol = 1.5 / max(32.0, uResolution.y);

  vec3 accum = vec3(0.0);

  if (uMode == 2) {
    // RGB Parade: split horizontal axis into R (0..1/3), G (1/3..2/3), B (2/3..1)
    int channel = vUv.x < 0.3333 ? 0 : (vUv.x < 0.6666 ? 1 : 2);
    float sampleX = fract(vUv.x * 3.0);
    float hits = 0.0;

    for (int i = 0; i < SAMPLES; i++) {
      float sy = (float(i) + 0.5) / float(SAMPLES);
      vec3 px = texture(uTexture, vec2(sampleX, sy)).rgb;
      float val = channel == 0 ? px.r : (channel == 1 ? px.g : px.b);
      hits += exp(-pow((val - targetIre) / (bandTol * 2.2), 2.0));
    }

    float intensity = clamp((hits / float(SAMPLES)) * 6.5 * uGain, 0.0, 1.0);
    if (channel == 0) accum = vec3(0.97, 0.38, 0.38) * intensity;
    else if (channel == 1) accum = vec3(0.28, 0.85, 0.56) * intensity;
    else accum = vec3(0.36, 0.66, 1.0) * intensity;
  } else {
    float hitsR = 0.0;
    float hitsG = 0.0;
    float hitsB = 0.0;
    float hitsY = 0.0;

    for (int i = 0; i < SAMPLES; i++) {
      float sy = (float(i) + 0.5) / float(SAMPLES);
      vec3 px = texture(uTexture, vec2(vUv.x, sy)).rgb;
      float luma = dot(px, vec3(0.2126, 0.7152, 0.0722));
      float invSig = 1.0 / (bandTol * 2.2);
      hitsR += exp(-pow((px.r - targetIre) * invSig, 2.0));
      hitsG += exp(-pow((px.g - targetIre) * invSig, 2.0));
      hitsB += exp(-pow((px.b - targetIre) * invSig, 2.0));
      hitsY += exp(-pow((luma - targetIre) * invSig, 2.0));
    }

    float norm = 6.0 * uGain / float(SAMPLES);
    if (uMode == 1) {
      float yInt = clamp(hitsY * norm, 0.0, 1.0);
      accum = mix(vec3(0.89, 0.66, 0.23), vec3(0.96, 0.98, 1.0), yInt) * yInt;
    } else {
      accum = vec3(
        clamp(hitsR * norm, 0.0, 1.0) * 0.96,
        clamp(hitsG * norm, 0.0, 1.0) * 0.86,
        clamp(hitsB * norm, 0.0, 1.0) * 1.0
      );
    }
  }

  // Calibrated 25 / 50 / 75 IRE horizontal graticule ticks
  float grid = 0.0;
  if (abs(targetIre - 0.25) < 0.006 || abs(targetIre - 0.50) < 0.006 || abs(targetIre - 0.75) < 0.006) {
    grid = 0.08;
  }

  vec3 bg = vec3(0.027, 0.035, 0.051) + vec3(grid);
  fragColor = vec4(clamp(bg + accum, 0.0, 1.0), 1.0);
}
