import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, ensureSeeded, resetSeedGuardForTests } from '../db/database';
import { useLibraryStore } from '../store/useLibraryStore';
import { useLiveStore } from '../store/useLiveStore';
import type { ImageSlideElement } from '../types/models';
import { importPowerPointFile } from '../utils/pptxImporter';
import { DEFAULT_THEMES } from '../utils/seedData';

function createPptxWithEmbeddedImage(): Blob {
  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
    0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10,
    45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);
  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst><p:sldId id="256" r:id="rId1"/><p:sldId id="257" r:id="rId2"/></p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
</p:presentation>`;
  const presRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
</Relationships>`;
  const slide1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
    <p:pic>
      <p:nvPicPr><p:cNvPr id="2" name="SlideGraphic"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
      <p:blipFill><a:blip r:embed="rIdImg1"/></p:blipFill>
      <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="6000000" cy="4000000"/></a:xfrm></p:spPr>
    </p:pic>
  </p:spTree></p:cSld>
</p:sld>`;
  const slide1Rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
</Relationships>`;
  const slide2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree>
    <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>
  </p:spTree></p:cSld>
</p:sld>`;

  const zipped = zipSync({
    'ppt/presentation.xml': strToU8(presentationXml),
    'ppt/_rels/presentation.xml.rels': strToU8(presRels),
    'ppt/slides/slide1.xml': strToU8(slide1Xml),
    'ppt/slides/_rels/slide1.xml.rels': strToU8(slide1Rels),
    'ppt/slides/slide2.xml': strToU8(slide2Xml),
    'ppt/media/image1.png': pngBytes,
  });
  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

describe('v1.1.2 features: PPTX media isolation, drag-and-drop reorder/insert, continuous event stepping & output modes', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    resetSeedGuardForTests();
    await ensureSeeded();
    await useLibraryStore.getState().reloadAll();
    useLiveStore.getState().clearAll();
  });

  it('keeps PowerPoint slide images private inside the presentation (excluded from Media Bin) and cleans them up on delete', async () => {
    const { deck } = await importPowerPointFile(createPptxWithEmbeddedImage(), 'Sermon.pptx');
    await db.presentations.put(deck);
    await useLibraryStore.getState().reloadAll();

    const imgEl = deck.slides[0].elements.find((e): e is ImageSlideElement => e.type === 'image');
    expect(imgEl).toBeDefined();

    const asset = await db.mediaAssets.get(imgEl!.mediaId);
    expect(asset?.category).toBe('presentation-asset');
    expect(asset?.folderId).toBeUndefined();

    // Deleting the presentation removes orphaned presentation-asset records cleanly
    await useLibraryStore.getState().deletePresentation(deck.id);
    const afterDelete = await db.mediaAssets.get(imgEl!.mediaId);
    expect(afterDelete).toBeUndefined();
  });

  it('supports drag-and-drop playlist insertion and notice/presentation slide reordering', async () => {
    const store = useLibraryStore.getState();
    const pl = store.playlists[0];
    const song = store.songs[0];
    const origLen = pl.items.length;

    // Insert song at index 1 (between cue 0 and cue 1)
    const inserted = await store.insertItemIntoPlaylist(pl.id, 'song', song.id, 1);
    expect(inserted).not.toBeNull();
    const updatedPl = useLibraryStore.getState().playlists.find((p) => p.id === pl.id)!;
    expect(updatedPl.items).toHaveLength(origLen + 1);
    expect(updatedPl.items[1].id).toBe(inserted!.id);

    // Reorder notice deck slides
    const deck = useLibraryStore.getState().noticeDecks[0];
    const firstSlideId = deck.slides[0].id;
    const secondSlideId = deck.slides[1].id;
    await useLibraryStore.getState().reorderNoticeSlides(deck.id, 0, 1);
    const reorderedDeck = useLibraryStore.getState().noticeDecks.find((d) => d.id === deck.id)!;
    expect(reorderedDeck.slides[0].id).toBe(secondSlideId);
    expect(reorderedDeck.slides[1].id).toBe(firstSlideId);
  });

  it('steps continuously across cues in the active Service Event when reaching the end of one song', async () => {
    const lib = useLibraryStore.getState();
    const pl = lib.playlists[0];
    // Starter playlist: [0]=NoticeDeck, [1]=Amazing Grace, [2]=How Great Thou Art
    const song1 = lib.songs.find((s) => s.id === pl.items[1].refId)!;
    const song2 = lib.songs.find((s) => s.id === pl.items[2].refId)!;

    // Trigger the LAST slide of Song 1
    useLiveStore.getState().triggerSongSlide(song1, 9, DEFAULT_THEMES[0]);
    const liveBefore = useLiveStore.getState().live.slide;
    expect(liveBefore?.kind).toBe('lyric');
    expect(liveBefore?.kind === 'lyric' ? liveBefore.songId : null).toBe(song1.id);

    // Stepping forward crosses seamlessly into Slide 0 of Song 2!
    const stepped = useLiveStore.getState().stepLiveSlide(1, {
      songs: lib.songs,
      noticeDecks: lib.noticeDecks,
      presentations: lib.presentations,
      themes: lib.themes,
      mediaAssets: lib.mediaAssets,
      activePlaylist: pl,
    });
    expect(stepped).toBe(true);
    const liveAfter = useLiveStore.getState().live.slide;
    expect(liveAfter?.kind).toBe('lyric');
    if (liveAfter?.kind === 'lyric') {
      expect(liveAfter.songId).toBe(song2.id);
      expect(liveAfter.slideIndex).toBe(0);
    }

    // Stepping backward from Slide 0 of Song 2 returns to the last slide of Song 1!
    const steppedBack = useLiveStore.getState().stepLiveSlide(-1, {
      songs: lib.songs,
      noticeDecks: lib.noticeDecks,
      presentations: lib.presentations,
      themes: lib.themes,
      mediaAssets: lib.mediaAssets,
      activePlaylist: pl,
    });
    expect(steppedBack).toBe(true);
    const liveBack = useLiveStore.getState().live.slide;
    expect(liveBack?.kind === 'lyric' && liveBack.songId).toBe(song1.id);
  });

  it('persists cover-display vs windowed output mode settings independently for Audience and Stage', async () => {
    await useLibraryStore.getState().updateSettings({
      audienceOutputMode: 'cover-display',
      stageOutputMode: 'windowed',
    });
    const saved = await db.settings.get('app-settings');
    expect(saved?.audienceOutputMode).toBe('cover-display');
    expect(saved?.stageOutputMode).toBe('windowed');
  });
});
