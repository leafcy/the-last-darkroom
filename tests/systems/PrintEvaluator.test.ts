import { describe, it, expect } from 'vitest';
import { evaluate, evaluateClues, type LayerDef, type SheetParams } from '../../src/systems/PrintEvaluator';

const baseLayers: LayerDef[] = [
  { layerId: 'plate',   revealStart: 3, peakStart: 10, peakEnd: 22, fogStart: 26, lumaDelta: 0.6 },
  { layerId: 'hand',    revealStart: 8, peakStart: 13, peakEnd: 19, fogStart: 22, lumaDelta: 0.32, clue: 'clue_extra_hand' },
];

describe('PrintEvaluator', () => {
  it('layer readable when devTime inside peak window', () => {
    const sheet: SheetParams = { devTime: 16, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    const readable = evaluate(sheet, baseLayers);
    expect(readable).toContain('hand');
    expect(readable).toContain('plate');
  });

  it('hand layer unreadable when devTime before peakStart', () => {
    const sheet: SheetParams = { devTime: 10, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    expect(evaluate(sheet, baseLayers)).not.toContain('hand');
  });

  it('hand layer unreadable when devTime after peakEnd', () => {
    const sheet: SheetParams = { devTime: 20, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    expect(evaluate(sheet, baseLayers)).not.toContain('hand');
  });

  it('dodge layer unreadable at zero coverage', () => {
    const layers: LayerDef[] = [{
      layerId: 'reflection',
      revealStart: 6, peakStart: 12, peakEnd: 22, fogStart: 26,
      lumaDelta: 0.28,
      clue: 'clue_cracked_watch',
      dodge: { region: { x: 0.72, y: 0.28, r: 0.12 }, min: 0.35, max: 0.80 },
    }];
    const sheet: SheetParams = { devTime: 16, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    expect(evaluate(sheet, layers)).not.toContain('reflection');
  });

  it('dodge layer readable with correct coverage', () => {
    const layers: LayerDef[] = [{
      layerId: 'reflection',
      revealStart: 6, peakStart: 12, peakEnd: 22, fogStart: 26,
      lumaDelta: 0.28,
      clue: 'clue_cracked_watch',
      dodge: { region: { x: 0.72, y: 0.28, r: 0.12 }, min: 0.35, max: 0.80 },
    }];
    const sheet: SheetParams = { devTime: 16, dodgeCoverage: 0.5, crop: { x: 0, y: 0, w: 1, h: 1 } };
    expect(evaluate(sheet, layers)).toContain('reflection');
  });

  it('mustContain fails when crop too narrow', () => {
    const layers: LayerDef[] = [{
      layerId: 'mara',
      revealStart: 6, peakStart: 12, peakEnd: 20, fogStart: 24,
      lumaDelta: 0.25,
      clue: 'clue_full_print',
      mustContain: [{ x: 0.72, y: 0.1, w: 0.2, h: 0.75 }],
    }];
    // Crop width 0.78 → x+w = 0.78, requires 0.72+0.20=0.92 → fails even with tolerance
    const sheet: SheetParams = { devTime: 15, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 0.78, h: 1 } };
    expect(evaluate(sheet, layers)).not.toContain('mara');
  });

  it('mustContain passes when crop covers rects', () => {
    const layers: LayerDef[] = [{
      layerId: 'mara',
      revealStart: 6, peakStart: 12, peakEnd: 20, fogStart: 24,
      lumaDelta: 0.25,
      clue: 'clue_full_print',
      mustContain: [{ x: 0.72, y: 0.1, w: 0.2, h: 0.75 }],
    }];
    const sheet: SheetParams = { devTime: 15, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    expect(evaluate(sheet, layers)).toContain('mara');
  });

  it('mustContain passes within 1% tolerance (drag imprecision)', () => {
    const layers: LayerDef[] = [{
      layerId: 'mara',
      revealStart: 6, peakStart: 12, peakEnd: 20, fogStart: 24,
      lumaDelta: 0.25,
      clue: 'clue_full_print',
      mustContain: [
        { x: 0.72, y: 0.1, w: 0.2, h: 0.75 },
        { x: 0.80, y: 0.0, w: 0.2, h: 0.08 },
      ],
    }];
    // 0.997 is within 1% of 1.0 (requires 0.80+0.20=1.00)
    const sheet: SheetParams = { devTime: 15, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 0.997, h: 1 } };
    expect(evaluate(sheet, layers)).toContain('mara');
  });

  it('evaluateClues returns clue strings for readable layers', () => {
    const sheet: SheetParams = { devTime: 16, dodgeCoverage: 0, crop: { x: 0, y: 0, w: 1, h: 1 } };
    const clues = evaluateClues(sheet, baseLayers);
    expect(clues).toContain('clue_extra_hand');
  });
});
