#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform float uExposure;     // -0.4 to +0.4 EV shift
uniform float uContrast;     // 0.6 to 1.4
uniform float uSaturation;   // 0.0 to 1.6
uniform float uTemperature;  // -0.4 (cool) to +0.4 (warm)
uniform float uVignette;     // 0.0 to 1.0
uniform float uGrain;        // 0.0 to 1.0
uniform float uTime;         // Frame timestamp for organic silver-halide grain
uniform int uLutMode;        // 0=neutral, 1=kodak2383, 2=neonoir, 3=bleach, 4=golden, 5=mono35mm
uniform int uLetterbox;      // 0=off, 1=2.39:1 matte

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 applyLut(vec3 c, int mode) {
  float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));

  if (mode == 1) {
    // Kodak 2383 print stock: cool cyan shadow floor + warm tungsten highlights
    vec3 shadowTint = vec3(0.92, 0.99, 1.05);
    vec3 highTint = vec3(1.06, 1.01, 0.92);
    c *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, luma));
    c = pow(max(c, 0.0), vec3(1.04));
  } else if (mode == 2) {
    // Neo-Noir: deep teal shadows, amber practical highlights
    vec3 shadowTint = vec3(0.84, 1.02, 1.12);
    vec3 highTint = vec3(1.08, 0.98, 0.86);
    c *= mix(shadowTint, highTint, smoothstep(0.22, 0.82, luma));
  } else if (mode == 3) {
    // Bleach Bypass: silver-retention crisp contrast & desaturated mids
    vec3 desat = mix(vec3(luma), c, 0.56);
    c = (desat - 0.5) * 1.24 + 0.5;
  } else if (mode == 4) {
    // Golden Hour: gentle warm highlight halation
    c *= vec3(1.07, 1.01, 0.89);
  } else if (mode == 5) {
    // 35mm Monochrome Tri-X red-weighted luminance curve
    float bw = dot(c, vec3(0.32, 0.56, 0.12));
    bw = clamp((bw - 0.5) * 1.18 + 0.5, 0.0, 1.0);
    c = vec3(bw);
  }
  return clamp(c, 0.0, 1.0);
}

void main() {
  if (uLetterbox == 1 && (vUv.y < 0.11 || vUv.y > 0.89)) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  vec4 tex = texture(uTexture, vUv);
  vec3 color = tex.rgb;

  // Exposure EV gain
  color *= pow(2.0, uExposure * 1.5);

  // White balance temperature matrix
  color.r *= (1.0 + uTemperature * 0.28);
  color.b *= (1.0 - uTemperature * 0.28);

  // Midtone contrast curve
  color = (color - 0.5) * uContrast + 0.5;

  // Rec.709 saturation
  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = mix(vec3(luma), color, uSaturation);

  // Film stock LUT transform
  color = applyLut(clamp(color, 0.0, 1.0), uLutMode);

  // Optical radial lens vignette
  if (uVignette > 0.001) {
    vec2 centered = (vUv - 0.5) * vec2(1.28, 1.0);
    float dist = length(centered);
    float vig = smoothstep(0.42, 1.02, dist);
    color *= (1.0 - vig * uVignette * 0.76);
  }

  // Subtle organic 35mm film grain (weighted stronger in midtones)
  if (uGrain > 0.001) {
    float noise = hash12(gl_FragCoord.xy + fract(uTime) * 127.1) - 0.5;
    float midWeight = 1.0 - abs(luma - 0.5) * 1.4;
    color += noise * uGrain * 0.11 * max(0.25, midWeight);
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), tex.a);
}
