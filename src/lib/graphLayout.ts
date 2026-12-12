import type { ContinuityBibleData, Shot } from '../types/studio';

export const GRAPH_REF_W = 224;
export const GRAPH_REF_H = 126;
export const GRAPH_SHOT_W = 240;
export const GRAPH_SHOT_H = 135;
export const GRAPH_MASTER_W = 256;
export const GRAPH_MASTER_H = 144;

/**
 * Computes a clean, TapNow / Chroma-Awards style LEFT-TO-RIGHT cinema production pipeline layout:
 *   Col 0 (Left): Props & Hero Objects (if any)
 *   Col 1:        5-View Character Turnarounds + Master Set Clean Plates
 *   Col 2..K:     Shot Keyframes & Video Clips flowing left-to-right in balanced cinema rows
 *   Col K+1:      Master Sequence / Final Film Output node (computed dynamically in CanvasStage)
 */
export function computeLeftToRightGraphLayout(
  bible: ContinuityBibleData,
  shots: Shot[]
): { bible: ContinuityBibleData; shots: Shot[] } {
  const rowGap = 20;
  const colGap = 96;

  const hasProps = bible.props.length > 0;
  const propsX = 80;
  const refMainX = hasProps ? propsX + GRAPH_REF_W + 76 : 80;

  // Stack Characters & Master Sets vertically in the primary Reference Column
  const refStackCount = bible.characters.length + bible.locations.length;
  const refStackHeight = Math.max(
    GRAPH_REF_H,
    refStackCount * GRAPH_REF_H + Math.max(0, refStackCount - 1) * rowGap
  );

  // Vertically center Props column relative to Characters+Sets stack
  const propsHeight = Math.max(
    GRAPH_REF_H,
    bible.props.length * GRAPH_REF_H + Math.max(0, bible.props.length - 1) * rowGap
  );
  const propsStartY = Math.max(80, Math.round(80 + (refStackHeight - propsHeight) / 2));

  const props = bible.props.map((p, idx) => ({
    ...p,
    canvasPos: {
      x: propsX,
      y: propsStartY + idx * (GRAPH_REF_H + rowGap),
    },
  }));

  let cursorY = 80;
  const characters = bible.characters.map((c) => {
    const pos = { x: refMainX, y: cursorY };
    cursorY += GRAPH_REF_H + rowGap;
    return { ...c, canvasPos: pos };
  });

  // Add subtle visual breathing gap between Cast and Sets
  if (characters.length > 0 && bible.locations.length > 0) {
    cursorY += 16;
  }

  const locations = bible.locations.map((l) => {
    const pos = { x: refMainX, y: cursorY };
    cursorY += GRAPH_REF_H + rowGap;
    return { ...l, canvasPos: pos };
  });

  // Arrange Shots in clean left-to-right horizontal storyboard rows (3-4 shots wide depending on total count)
  const shotsStartX = refMainX + GRAPH_REF_W + colGap + 36;
  const shotColStep = GRAPH_SHOT_W + 64;
  const shotRowStep = GRAPH_SHOT_H + 30;
  const colsPerRow = shots.length <= 4 ? Math.max(1, shots.length) : shots.length <= 9 ? 3 : 4;
  const totalShotRows = Math.max(1, Math.ceil(shots.length / colsPerRow));
  const shotsTotalHeight = totalShotRows * GRAPH_SHOT_H + Math.max(0, totalShotRows - 1) * 30;
  const shotsStartY = Math.max(80, Math.round(80 + (refStackHeight - shotsTotalHeight) / 2));

  const positionedShots = shots.map((s, idx) => {
    const row = Math.floor(idx / colsPerRow);
    const col = idx % colsPerRow;
    return {
      ...s,
      canvasPos: {
        x: shotsStartX + col * shotColStep,
        y: shotsStartY + row * shotRowStep,
      },
    };
  });

  return {
    bible: {
      ...bible,
      characters,
      props,
      locations,
    },
    shots: positionedShots,
  };
}

/**
 * Detects whether a saved project still uses the legacy top-bar horizontal reference layout
 * (characters/sets at y=36 with shots stacked below at y>=250) so we can cleanly upgrade it once.
 */
export function isLegacyTopDownLayout(bible: ContinuityBibleData, shots: Shot[]): boolean {
  const refs = [...bible.characters, ...bible.props, ...bible.locations];
  if (refs.length === 0) return false;
  const allRefsTopRow = refs.every((r) => Math.abs(r.canvasPos.y - 36) <= 4);
  if (!allRefsTopRow) return false;
  if (shots.length === 0) return refs.length >= 2;
  return shots.every((s) => s.canvasPos.y >= 240);
}
