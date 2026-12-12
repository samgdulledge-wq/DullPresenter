import { describe, expect, it } from 'vitest';
import {
  inferSectionGroup,
  parseReflowLyrics,
  serializeSectionsToReflow,
} from '../utils/reflowParser';

describe('reflowParser', () => {
  it('classifies standard worship section headers accurately', () => {
    expect(inferSectionGroup('Verse 1')).toBe('verse');
    expect(inferSectionGroup('Pre-Chorus')).toBe('pre-chorus');
    expect(inferSectionGroup('Chorus 2')).toBe('chorus');
    expect(inferSectionGroup('Bridge')).toBe('bridge');
    expect(inferSectionGroup('Tag')).toBe('tag');
    expect(inferSectionGroup('Intro')).toBe('intro');
    expect(inferSectionGroup('Outro')).toBe('outro');
  });

  it('splits sections and slides by headers and blank lines', () => {
    const raw = `[Verse 1]
Line A
Line B

Line C
Line D

[Chorus]
Chorus Line 1
Chorus Line 2

[Bridge]
Bridge Line`;

    const sections = parseReflowLyrics(raw);
    expect(sections).toHaveLength(3);
    expect(sections[0].label).toBe('Verse 1');
    expect(sections[0].groupType).toBe('verse');
    expect(sections[0].slides).toHaveLength(2);
    expect(sections[0].slides[0].text).toBe('Line A\nLine B');
    expect(sections[0].slides[1].text).toBe('Line C\nLine D');
    expect(sections[1].label).toBe('Chorus');
    expect(sections[1].groupType).toBe('chorus');
    expect(sections[2].label).toBe('Bridge');
    expect(sections[2].groupType).toBe('bridge');
  });

  it('preserves existing section IDs across re-parses so arrangements stay intact', () => {
    const first = parseReflowLyrics('[Verse 1]\nHello\n\n[Chorus]\nWorld');
    const second = parseReflowLyrics('[Verse 1]\nHello updated\n\n[Chorus]\nWorld updated', first);

    expect(second[0].id).toBe(first[0].id);
    expect(second[1].id).toBe(first[1].id);
    expect(second[0].slides[0].text).toBe('Hello updated');
  });

  it('round-trips sections to reflow text cleanly', () => {
    const raw = `[Verse 1]
First slide

Second slide

[Chorus]
Main chorus`;
    const sections = parseReflowLyrics(raw);
    const serialized = serializeSectionsToReflow(sections);
    expect(serialized).toBe(raw);
  });
});
