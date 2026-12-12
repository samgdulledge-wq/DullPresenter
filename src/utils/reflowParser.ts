import type { SectionGroupType, SongSection } from '../types/models';
import { createId } from './hash';

export const SECTION_COLORS: Record<
  SectionGroupType,
  { headerBg: string; border: string; badgeText: string; dot: string }
> = {
  verse: {
    headerBg: 'bg-sky-600',
    border: 'border-sky-500/60',
    badgeText: 'text-sky-300',
    dot: 'bg-sky-500',
  },
  chorus: {
    headerBg: 'bg-rose-600',
    border: 'border-rose-500/60',
    badgeText: 'text-rose-300',
    dot: 'bg-rose-500',
  },
  'pre-chorus': {
    headerBg: 'bg-amber-600',
    border: 'border-amber-500/60',
    badgeText: 'text-amber-300',
    dot: 'bg-amber-500',
  },
  bridge: {
    headerBg: 'bg-violet-600',
    border: 'border-violet-500/60',
    badgeText: 'text-violet-300',
    dot: 'bg-violet-500',
  },
  tag: {
    headerBg: 'bg-teal-600',
    border: 'border-teal-500/60',
    badgeText: 'text-teal-300',
    dot: 'bg-teal-500',
  },
  intro: {
    headerBg: 'bg-emerald-600',
    border: 'border-emerald-500/60',
    badgeText: 'text-emerald-300',
    dot: 'bg-emerald-500',
  },
  outro: {
    headerBg: 'bg-indigo-600',
    border: 'border-indigo-500/60',
    badgeText: 'text-indigo-300',
    dot: 'bg-indigo-500',
  },
  other: {
    headerBg: 'bg-zinc-600',
    border: 'border-zinc-500/60',
    badgeText: 'text-zinc-300',
    dot: 'bg-zinc-500',
  },
};

export function inferSectionGroup(label: string): SectionGroupType {
  const normalized = label.trim().toLowerCase();
  if (/^pre[-\s]?chorus/.test(normalized)) return 'pre-chorus';
  if (/^(chorus|refrain|hook)/.test(normalized)) return 'chorus';
  if (/^(verse|v\d+|stanza)/.test(normalized)) return 'verse';
  if (/^bridge/.test(normalized)) return 'bridge';
  if (/^(tag|vamp|ending|coda|turnaround)/.test(normalized)) return 'tag';
  if (/^(intro|prelude|instrumental)/.test(normalized)) return 'intro';
  if (/^(outro|interlude)/.test(normalized)) return 'outro';
  return 'other';
}

const BRACKET_HEADER_RE = /^\[([^\]]+)\]\s*$/;
const PLAIN_HEADER_RE =
  /^(verse|chorus|pre[-\s]?chorus|bridge|tag|intro|outro|refrain|ending|interlude|instrumental|vamp|coda)(\s+\d+[a-z]?)?[:\s]*$/i;

/**
 * Parses raw pasted lyrics into color-coded SongSections & LyricSlides.
 *
 * Conventions supported:
 * - Section headers in brackets: `[Verse 1]`, `[Chorus]`, `[Bridge]`, `[Pre-Chorus]`
 * - Plain header lines: `Verse 1`, `Chorus:`, `Bridge 2`
 * - Blank lines split individual slides within the current section.
 * - Explicit slide break marker `---` also splits slides.
 * - If no headers are provided, auto-groups paragraphs into Verse 1, Verse 2, etc.
 */
export function parseReflowLyrics(rawText: string, existingSections?: SongSection[]): SongSection[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [
      {
        id: existingSections?.[0]?.id ?? createId('sec'),
        label: 'Verse 1',
        groupType: 'verse',
        slides: [{ id: existingSections?.[0]?.slides[0]?.id ?? createId('sld'), text: '' }],
      },
    ];
  }

  const lines = normalized.split('\n');
  const parsed: { label: string; slides: string[] }[] = [];

  let currentSection: { label: string; slides: string[] } | null = null;
  let currentSlideLines: string[] = [];
  let hasExplicitHeaders = false;

  const flushSlide = () => {
    const joined = currentSlideLines.join('\n').trim();
    if (joined) {
      if (!currentSection) {
        currentSection = { label: 'Verse 1', slides: [] };
        parsed.push(currentSection);
      }
      currentSection.slides.push(joined);
    }
    currentSlideLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (trimmed === '' || trimmed === '---') {
      flushSlide();
      continue;
    }

    const bracketMatch = trimmed.match(BRACKET_HEADER_RE);
    const plainMatch = !bracketMatch ? trimmed.match(PLAIN_HEADER_RE) : null;

    if (bracketMatch || plainMatch) {
      flushSlide();
      hasExplicitHeaders = true;
      const rawLabel = bracketMatch
        ? bracketMatch[1].trim()
        : trimmed.replace(/:$/, '').trim();
      const label = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);
      currentSection = { label, slides: [] };
      parsed.push(currentSection);
      continue;
    }

    currentSlideLines.push(rawLine.trimEnd());
  }

  flushSlide();

  // If user pasted plain paragraphs with no section headers, split into Verse 1..N if multiple blocks
  if (!hasExplicitHeaders && parsed.length === 1 && parsed[0].slides.length > 1) {
    const allSlides = parsed[0].slides;
    // Keep as Verse 1 with multiple slides if <= 4 slides, or preserve cleanly as numbered Verses?
    // ProPresenter style: keep each blank-line stanza as a slide inside Verse 1 unless headers are added,
    // so slides stay clean and easy to advance!
    parsed[0].slides = allSlides;
  }

  // Filter empty sections unless it's the only one
  const nonEmpty = parsed.filter((s) => s.slides.length > 0);
  const finalSections = nonEmpty.length > 0 ? nonEmpty : parsed;

  // Reuse existing section IDs by matching label so arrangements remain intact when editing!
  const usedIds = new Set<string>();
  return finalSections.map((sec, sIdx) => {
    const matchedExisting = existingSections?.find(
      (ex) => ex.label.toLowerCase() === sec.label.toLowerCase() && !usedIds.has(ex.id),
    );
    const id = matchedExisting ? matchedExisting.id : createId('sec');
    usedIds.add(id);

    const slides =
      sec.slides.length > 0
        ? sec.slides.map((text, slideIdx) => ({
            id: matchedExisting?.slides[slideIdx]?.id ?? createId('sld'),
            text,
            notes: matchedExisting?.slides[slideIdx]?.notes,
          }))
        : [{ id: createId('sld'), text: '' }];

    return {
      id,
      label: sec.label || `Section ${sIdx + 1}`,
      groupType: inferSectionGroup(sec.label),
      slides,
    };
  });
}

/**
 * Serializes SongSections back into clean editable Reflow text.
 */
export function serializeSectionsToReflow(sections: SongSection[]): string {
  return sections
    .map((sec) => {
      const slideBlock = sec.slides
        .map((s) => s.text.trim())
        .filter((t, _idx, arr) => t.length > 0 || arr.length === 1)
        .join('\n\n');
      return `[${sec.label}]\n${slideBlock}`;
    })
    .join('\n\n');
}
