import cinemaGradeFragSource from '../shaders/cinemaGrade.frag.glsl?raw';
import type { ColorGrade, LutPreset } from '../types/studio';

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[4](
  vec2(-1.0, -1.0),
  vec2( 1.0, -1.0),
  vec2(-1.0,  1.0),
  vec2( 1.0,  1.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = vec2((p.x + 1.0) * 0.5, 1.0 - (p.y + 1.0) * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const LUT_MODE_INDEX: Record<LutPreset, number> = {
  neutral: 0,
  'kodak-2383': 1,
  'neo-noir': 2,
  'bleach-bypass': 3,
  'golden-hour': 4,
  'mono-35mm': 5,
};

/**
 * Lightweight WebGL2 GPU color-grading pipeline backed by src/shaders/cinemaGrade.frag.glsl.
 * Provides calibrated LUT transforms, optical vignette, and 35mm grain on supported GPUs.
 */
export class CinemaWebGLGrader {
  private gl: WebGL2RenderingContext | null = null;
  private program: WebGLProgram | null = null;
  private texture: WebGLTexture | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
    if (!gl) return;
    this.gl = gl;
    this.program = this.buildProgram(gl, VERTEX_SHADER_SRC, cinemaGradeFragSource);
    if (!this.program) {
      this.gl = null;
      return;
    }
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  public isReady(): boolean {
    return Boolean(this.gl && this.program && this.texture);
  }

  public render(
    source: TexImageSource,
    grade: ColorGrade,
    timeSec = 0
  ): boolean {
    const gl = this.gl;
    const prog = this.program;
    const tex = this.texture;
    if (!gl || !prog || !tex) return false;

    try {
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.useProgram(prog);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

      gl.uniform1i(gl.getUniformLocation(prog, 'uTexture'), 0);
      gl.uniform1f(gl.getUniformLocation(prog, 'uExposure'), grade.exposure / 100);
      gl.uniform1f(gl.getUniformLocation(prog, 'uContrast'), 1 + grade.contrast / 100);
      gl.uniform1f(gl.getUniformLocation(prog, 'uSaturation'), Math.max(0, 1 + grade.saturation / 100));
      gl.uniform1f(gl.getUniformLocation(prog, 'uTemperature'), grade.temperature / 100);
      gl.uniform1f(gl.getUniformLocation(prog, 'uVignette'), grade.vignette / 100);
      gl.uniform1f(gl.getUniformLocation(prog, 'uGrain'), grade.grain / 100);
      gl.uniform1f(gl.getUniformLocation(prog, 'uTime'), timeSec);
      gl.uniform1i(gl.getUniformLocation(prog, 'uLutMode'), LUT_MODE_INDEX[grade.lut] ?? 0);
      gl.uniform1i(gl.getUniformLocation(prog, 'uLetterbox'), grade.letterbox ? 1 : 0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    } catch {
      return false;
    }
  }

  public dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.texture) gl.deleteTexture(this.texture);
    if (this.program) gl.deleteProgram(this.program);
    this.texture = null;
    this.program = null;
    this.gl = null;
  }

  private buildProgram(
    gl: WebGL2RenderingContext,
    vertSrc: string,
    fragSrc: string
  ): WebGLProgram | null {
    const vs = this.compile(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = this.compile(gl, gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  }

  private compile(
    gl: WebGL2RenderingContext,
    type: number,
    src: string
  ): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }
}
