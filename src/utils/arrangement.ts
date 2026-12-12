import type { FlattenedSongSlide, NextSlidePreview, Song, SongArrangement } from '../types/models';

export function getActiveArrangement(song: Song): SongArrangement {
  const found = song.arrangements.find((a) => a.id === song.activeArrangementId);
  if (found) return found;
  if (song.arrangements.length > 0) return song.arrangements[0];
  return {
    id: 'default',
    name: 'Master',
    sectionIds: song.sections.map((s) => s.id),
  };
}

/**
 * Flattens a song according to its active arrangement into an ordered array of playable slides.
 * Handles repeated sections cleanly (e.g., V1 -> C -> V2 -> C -> B -> C).
 */
export function flattenSongSlides(song: Song, arrangementId?: string): FlattenedSongSlide[] {
  const arr = arrangementId
    ? song.arrangements.find((a) => a.id === arrangementId) ?? getActiveArrangement(song)
    : getActiveArrangement(song);

  const sectionMap = new Map(song.sections.map((s) => [s.id, s]));
  const result: FlattenedSongSlide[] = [];

  // If arrangement has no valid sections (e.g., after major edit), fall back to all sections in order
  const effectiveSectionIds =
    arr.sectionIds.filter((id) => sectionMap.has(id)).length > 0
      ? arr.sectionIds.filter((id) => sectionMap.has(id))
      : song.sections.map((s) => s.id);

  effectiveSectionIds.forEach((sectionId, sectionIndex) => {
    const section = sectionMap.get(sectionId);
    if (!section) return;
    section.slides.forEach((slide, slideIndexInSection) => {
      result.push({
        flatIndex: result.length,
        sectionIndex,
        sectionId: section.id,
        sectionLabel: section.label,
        sectionGroup: section.groupType,
        slideIndexInSection,
        slide,
      });
    });
  });

  return result;
}

/**
 * Computes the Next Slide preview shown on Stage Display.
 */
export function computeNextSongSlide(
  flattened: FlattenedSongSlide[],
  currentFlatIndex: number,
): NextSlidePreview {
  const next = flattened[currentFlatIndex + 1];
  if (!next) {
    return {
      label: 'End of Song',
      text: '— End of song —',
      kind: 'end',
    };
  }
  return {
    label: next.sectionLabel,
    text: next.slide.text,
    kind: 'lyric',
  };
}
