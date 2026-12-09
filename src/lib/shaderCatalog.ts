import cinemaGradeFrag from '../shaders/cinemaGrade.frag.glsl?raw';
import chromaKeyFrag from '../shaders/chromaKey.frag.glsl?raw';
import scopeWaveformFrag from '../shaders/scopeWaveform.frag.glsl?raw';
import halationBloomFrag from '../shaders/halationBloom.frag.glsl?raw';
import anamorphicLensFrag from '../shaders/anamorphicLens.frag.glsl?raw';
import transitionsFrag from '../shaders/transitions.frag.glsl?raw';
import vectorscopeFrag from '../shaders/vectorscope.frag.glsl?raw';

export interface CinemaShaderSpec {
  id: string;
  name: string;
  category: 'grading' | 'optics' | 'compositing' | 'scopes';
  glslVersion: '300 es';
  source: string;
  uniforms: string[];
}

/**
 * Registry of all Shotroom WebGL2 GLSL 300 es fragment shaders bundled via Vite.
 */
export const SHADER_CATALOG: CinemaShaderSpec[] = [
  {
    id: 'cinema-grade',
    name: 'Cinema LUT & Primary Color Grader',
    category: 'grading',
    glslVersion: '300 es',
    source: cinemaGradeFrag,
    uniforms: [
      'uTexture',
      'uExposure',
      'uContrast',
      'uSaturation',
      'uTemperature',
      'uVignette',
      'uGrain',
      'uTime',
      'uLutMode',
      'uLetterbox',
    ],
  },
  {
    id: 'halation-bloom',
    name: '35mm Kodak Vision3 Halation & Bloom',
    category: 'optics',
    glslVersion: '300 es',
    source: halationBloomFrag,
    uniforms: ['uTexture', 'uTexelSize', 'uThreshold', 'uHalationStrength', 'uBloomStrength', 'uRadius'],
  },
  {
    id: 'anamorphic-lens',
    name: 'Anamorphic 2x Streak & Chromatic Optics',
    category: 'optics',
    glslVersion: '300 es',
    source: anamorphicLensFrag,
    uniforms: ['uTexture', 'uTexelSize', 'uBarrelDistortion', 'uChromaticShift', 'uStreakIntensity', 'uStreakTint'],
  },
  {
    id: 'chroma-key',
    name: 'YCbCr Spill-Suppressed Chroma Key',
    category: 'compositing',
    glslVersion: '300 es',
    source: chromaKeyFrag,
    uniforms: ['uForeground', 'uBackground', 'uKeyColor', 'uSimilarity', 'uSmoothness', 'uSpillSuppress'],
  },
  {
    id: 'nle-transitions',
    name: 'GPU Dissolve, Wipe & Whip-Pan Transitions',
    category: 'compositing',
    glslVersion: '300 es',
    source: transitionsFrag,
    uniforms: ['uFrom', 'uTo', 'uProgress', 'uMode', 'uFeather'],
  },
  {
    id: 'scope-waveform',
    name: 'Rec.709 Luma / RGB Parade Waveform Scope',
    category: 'scopes',
    glslVersion: '300 es',
    source: scopeWaveformFrag,
    uniforms: ['uTexture', 'uMode', 'uGain', 'uResolution'],
  },
  {
    id: 'scope-vectorscope',
    name: 'Rec.709 CbCr Vectorscope with Skin I-Line',
    category: 'scopes',
    glslVersion: '300 es',
    source: vectorscopeFrag,
    uniforms: ['uTexture', 'uGain'],
  },
];
