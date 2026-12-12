import { describe, expect, it } from 'vitest';
import { computeNextSongSlide, flattenSongSlides } from '../utils/arrangement';
import { createStarterSongs } from '../utils/seedData';

describe('arrangement flattening & next-slide lookahead', () => {
  it('flattens repeated sections according to active arrangement', () => {
    const amazingGrace = createStarterSongs()[0];
    // Master arrangement repeats Chorus twice: V1 (2) + V2 (2) + C (2) + V3 (2) + C (2) = 10 slides
    const flattened = flattenSongSlides(amazingGrace);
    expect(flattened).toHaveLength(10);
    expect(flattened[0].sectionLabel).toBe('Verse 1');
    expect(flattened[4].sectionLabel).toBe('Chorus');
    expect(flattened[8].sectionLabel).toBe('Chorus');
    expect(flattened[9].flatIndex).toBe(9);
  });

  it('computes accurate Next Slide preview for Stage Display', () => {
    const amazingGrace = createStarterSongs()[0];
    const flattened = flattenSongSlides(amazingGrace);

    const nextFromZero = computeNextSongSlide(flattened, 0);
    expect(nextFromZero.kind).toBe('lyric');
    expect(nextFromZero.label).toBe('Verse 1');
    expect(nextFromZero.text).toContain('I once was lost');

    const nextFromLast = computeNextSongSlide(flattened, flattened.length - 1);
    expect(nextFromLast.kind).toBe('end');
  });
});
