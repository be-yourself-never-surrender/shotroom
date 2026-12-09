import { describe, expect, it } from 'vitest';
import { SHADER_CATALOG } from '../lib/shaderCatalog';

describe('shaderCatalog (GLSL 300 es)', () => {
  it('registers all 7 cinema GPU shaders with valid GLSL ES 3.00 entrypoints and declared uniforms', () => {
    expect(SHADER_CATALOG.length).toBe(7);
    for (const shader of SHADER_CATALOG) {
      expect(shader.source.trim().startsWith('#version 300 es')).toBe(true);
      expect(shader.source).toContain('void main()');
      expect(shader.source).toContain('out vec4 fragColor;');
      for (const u of shader.uniforms) {
        expect(shader.source).toContain(u);
      }
    }
  });
});
