export {
  canLightCell,
  setupBoard,
  simulate,
  simulateStats,
  sparkBlockReason,
} from './simulate';
export type { SparkBlock } from './simulate';
export { validateDay, validatePlacements } from './validate';
export { evaluateMission } from './mission';
export { parseMap } from './grid';
export { footprint, fitPlacement, shockwaveCells } from './footprint';
export type { CellTool, Footprint } from './footprint';
export {
  BLAST_RADIUS,
  DIRECTIONS,
  ELEMENT_RULES,
  ELEMENTS,
  FIRE_SOURCES,
  FLAMMABLE_ELEMENTS,
  MAP_CHARS,
  TOOL_KINDS,
  TOOL_ORDER,
} from './elements';
export * from './types';
