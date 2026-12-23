import { strToU8, zipSync } from 'fflate';
import { beforeEach, describe, expect, it } from 'vitest';
import { evaluateBuildAnimationStyle } from '../components/stage/SlideContent';
import { db, ensureSeeded, resetSeedGuardForTests } from '../db/database';
import { useLiveStore } from '../store/useLiveStore';
import type { ImageSlideElement, TextSlideElement } from '../types/models';
import { exportServiceBundle, importServiceBundle } from '../utils/bundle';
import { getSlideMaxBuildStep, importPowerPointFile } from '../utils/pptxImporter';

function createSyntheticPptxBlob(): Blob {
  // Minimal valid 1x1 PNG bytes
  const pngBytes = new Uint8Array([
    137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
    0, 0, 31, 21, 196, 137, 0, 0, 0, 10, 73, 68, 65, 84, 120, 156, 99, 0, 1, 0, 0, 5, 0, 1, 13, 10,
    45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
  ]);

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
                xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
                xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldIdLst>
    <p:sldId id="256" r:id="rId1"/>
    <p:sldId id="257" r:id="rId2"/>
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
</p:presentation>`;

  const presentationRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="ChurchTheme">
  <a:themeElements>
    <a:clrScheme name="ChurchColors">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1E293B"/></a:dk2>
      <a:lt2><a:srgbClr val="E2E8F0"/></a:lt2>
      <a:accent1><a:srgbClr val="3B82F6"/></a:accent1>
      <a:accent2><a:srgbClr val="F59E0B"/></a:accent2>
    </a:clrScheme>
  </a:themeElements>
</a:theme>`;

  const slide1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:solidFill><a:schemeClr val="dk1"/></a:solidFill>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="2" name="Title 1"/>
          <p:cNvSpPr/>
          <p:nvPr><p:ph type="title"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="914400" y="685800"/><a:ext cx="10363200" cy="1371600"/></a:xfrm>
        </p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p>
            <a:pPr algn="ctr"/>
            <a:r>
              <a:rPr lang="en-US" sz="4400" b="1">
                <a:solidFill><a:schemeClr val="lt1"/></a:solidFill>
              </a:rPr>
              <a:t>Welcome to Sunday Service</a:t>
            </a:r>
          </a:p>
        </p:txBody>
      </p:sp>
      <p:sp>
        <p:nvSpPr>
          <p:cNvPr id="3" name="Content Placeholder 2"/>
          <p:cNvSpPr/>
          <p:nvPr><p:ph type="body"/></p:nvPr>
        </p:nvSpPr>
        <p:spPr>
          <a:xfrm><a:off x="914400" y="2286000"/><a:ext cx="6000000" cy="3000000"/></a:xfrm>
        </p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p>
            <a:pPr lvl="0"><a:buChar char="•"/></a:pPr>
            <a:r>
              <a:rPr sz="2800"><a:solidFill><a:srgbClr val="F8FAFC"/></a:solidFill></a:rPr>
              <a:t>First announcement point</a:t>
            </a:r>
          </a:p>
          <a:p>
            <a:pPr lvl="0"><a:buChar char="•"/></a:pPr>
            <a:r>
              <a:rPr sz="2800" i="1"><a:solidFill><a:schemeClr val="accent2"/></a:solidFill></a:rPr>
              <a:t>Second announcement point</a:t>
            </a:r>
          </a:p>
        </p:txBody>
      </p:sp>
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="4" name="Church Logo"/>
          <p:cNvPicPr/>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="rIdImg1"/>
        </p:blipFill>
        <p:spPr>
          <a:xfrm><a:off x="8000000" y="2286000"/><a:ext cx="3000000" cy="2000000"/></a:xfrm>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:transition spd="med">
    <p:push dir="l"/>
  </p:transition>
  <p:timing>
    <p:tnLst>
      <p:par>
        <p:cTn id="1" dur="indefinite" nodeType="tmRoot">
          <p:childTnLst>
            <p:seq concurrent="1" nextAc="seek">
              <p:cTn id="2" dur="indefinite" nodeType="mainSeq">
                <p:childTnLst>
                  <!-- Click 1: Fade in Title (spid=2) -->
                  <p:par>
                    <p:cTn id="3" fill="hold">
                      <p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>
                      <p:childTnLst>
                        <p:par>
                          <p:cTn id="4" fill="hold">
                            <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                            <p:childTnLst>
                              <p:par>
                                <p:cTn id="5" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" nodeType="clickEffect">
                                  <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                                  <p:childTnLst>
                                    <p:animEffect transition="in" filter="fade">
                                      <p:cBhvr>
                                        <p:cTn id="6" dur="500"/>
                                        <p:tgtEl><p:spTgt spid="2"/></p:tgtEl>
                                      </p:cBhvr>
                                    </p:animEffect>
                                  </p:childTnLst>
                                </p:cTn>
                              </p:par>
                            </p:childTnLst>
                          </p:cTn>
                        </p:par>
                      </p:childTnLst>
                    </p:cTn>
                  </p:par>
                  <!-- Click 2: Fly in Bullet 0 (spid=3, paragraph 0) -->
                  <p:par>
                    <p:cTn id="10" fill="hold">
                      <p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>
                      <p:childTnLst>
                        <p:par>
                          <p:cTn id="11" fill="hold">
                            <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                            <p:childTnLst>
                              <p:par>
                                <p:cTn id="12" presetID="2" presetClass="entr" presetSubtype="4" fill="hold" nodeType="clickEffect">
                                  <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                                  <p:childTnLst>
                                    <p:anim>
                                      <p:cBhvr>
                                        <p:cTn id="13" dur="450"/>
                                        <p:tgtEl>
                                          <p:spTgt spid="3">
                                            <p:txEl><p:pRg st="0" end="0"/></p:txEl>
                                          </p:spTgt>
                                        </p:tgtEl>
                                      </p:cBhvr>
                                    </p:anim>
                                  </p:childTnLst>
                                </p:cTn>
                              </p:par>
                            </p:childTnLst>
                          </p:cTn>
                        </p:par>
                      </p:childTnLst>
                    </p:cTn>
                  </p:par>
                  <!-- Click 3: Fly in Bullet 1 (spid=3, paragraph 1) -->
                  <p:par>
                    <p:cTn id="20" fill="hold">
                      <p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>
                      <p:childTnLst>
                        <p:par>
                          <p:cTn id="21" fill="hold">
                            <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                            <p:childTnLst>
                              <p:par>
                                <p:cTn id="22" presetID="2" presetClass="entr" presetSubtype="4" fill="hold" nodeType="clickEffect">
                                  <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                                  <p:childTnLst>
                                    <p:anim>
                                      <p:cBhvr>
                                        <p:cTn id="23" dur="450"/>
                                        <p:tgtEl>
                                          <p:spTgt spid="3">
                                            <p:txEl><p:pRg st="1" end="1"/></p:txEl>
                                          </p:spTgt>
                                        </p:tgtEl>
                                      </p:cBhvr>
                                    </p:anim>
                                  </p:childTnLst>
                                </p:cTn>
                              </p:par>
                            </p:childTnLst>
                          </p:cTn>
                        </p:par>
                      </p:childTnLst>
                    </p:cTn>
                  </p:par>
                </p:childTnLst>
              </p:cTn>
            </p:seq>
          </p:childTnLst>
        </p:cTn>
      </p:par>
    </p:tnLst>
  </p:timing>
</p:sld>`;

  const slide1Rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>
  <Relationship Id="rIdNotes1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide1.xml"/>
</Relationships>`;

  const notesSlide1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
         xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:r><a:t>Remind congregation about potluck after service.</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
</p:notes>`;

  const slide2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
       xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:gradFill>
          <a:gsLst>
            <a:gs pos="0"><a:srgbClr val="1E1B4B"/></a:gs>
            <a:gs pos="100000"><a:srgbClr val="312E81"/></a:gs>
          </a:gsLst>
          <a:lin ang="5400000"/>
        </a:gradFill>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr/>
      <p:sp>
        <p:nvSpPr><p:cNvPr id="10" name="Closing"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
        <p:spPr><a:xfrm><a:off x="1000000" y="2500000"/><a:ext cx="10000000" cy="1500000"/></a:xfrm></p:spPr>
        <p:txBody>
          <a:bodyPr/>
          <a:p><a:r><a:rPr sz="4800"><a:srgbClr val="FFFFFF"/></a:rPr><a:t>Closing Prayer</a:t></a:r></a:p>
        </p:txBody>
      </p:sp>
    </p:spTree>
  </p:cSld>
  <p:transition spd="fast">
    <p:wipe dir="r"/>
  </p:transition>
</p:sld>`;

  const zipped = zipSync({
    'ppt/presentation.xml': strToU8(presentationXml),
    'ppt/_rels/presentation.xml.rels': strToU8(presentationRels),
    'ppt/theme/theme1.xml': strToU8(themeXml),
    'ppt/slides/slide1.xml': strToU8(slide1Xml),
    'ppt/slides/_rels/slide1.xml.rels': strToU8(slide1Rels),
    'ppt/notesSlides/notesSlide1.xml': strToU8(notesSlide1Xml),
    'ppt/slides/slide2.xml': strToU8(slide2Xml),
    'ppt/media/image1.png': pngBytes,
  });

  const copy = new Uint8Array(zipped.byteLength);
  copy.set(zipped);
  return new Blob([copy], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  });
}

describe('PowerPoint (.pptx) importer, build animations & live stepping', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    resetSeedGuardForTests();
    await ensureSeeded();
    useLiveStore.getState().clearAll();
  });

  it('imports .pptx slides with theme colors, images, bullets, speaker notes, transitions, and click-step animations', async () => {
    const pptxBlob = createSyntheticPptxBlob();
    const { deck, mediaCount, transitionCount, animationCount } = await importPowerPointFile(
      pptxBlob,
      'Sunday Sermon.pptx',
    );

    expect(deck.title).toBe('Sunday Sermon');
    expect(deck.sourceFilename).toBe('Sunday Sermon.pptx');
    expect(deck.slides).toHaveLength(2);
    expect(mediaCount).toBe(1);
    expect(transitionCount).toBe(2);
    expect(animationCount).toBe(3);

    // Slide 1 verification
    const slide1 = deck.slides[0];
    expect(slide1.background.type).toBe('color');
    expect(slide1.background.value.toLowerCase()).toBe('#0f172a');
    expect(slide1.transition?.type).toBe('push-left');
    expect(slide1.notes).toContain('potluck after service');

    const textElements = slide1.elements.filter((e): e is TextSlideElement => e.type === 'text');
    const imageElements = slide1.elements.filter((e): e is ImageSlideElement => e.type === 'image');
    expect(textElements).toHaveLength(2);
    expect(imageElements).toHaveLength(1);
    expect(textElements[0].text).toContain('Welcome to Sunday Service');
    expect(textElements[1].paragraphs).toHaveLength(2);
    expect(textElements[1].paragraphs?.[0].bullet?.trim()).toBe('•');
    expect(textElements[1].paragraphs?.[1].runs[0].color?.toLowerCase()).toBe('#f59e0b');

    // Verify embedded image was stored in Dexie mediaAssets
    const storedMedia = await db.mediaAssets.get(imageElements[0].mediaId);
    expect(storedMedia).toBeDefined();

    // Verify 3 click-step build animations (Title fade + 2 bullet fly-ins)
    expect(getSlideMaxBuildStep(slide1)).toBe(3);
    expect(slide1.animations).toHaveLength(3);
    expect(slide1.animations?.[0]).toMatchObject({
      step: 1,
      animClass: 'entrance',
      effect: 'fade',
    });
    expect(slide1.animations?.[1]).toMatchObject({
      step: 2,
      animClass: 'entrance',
      effect: 'fly-up',
      paragraphStart: 0,
      paragraphEnd: 0,
    });
    expect(slide1.animations?.[2]).toMatchObject({
      step: 3,
      animClass: 'entrance',
      effect: 'fly-up',
      paragraphStart: 1,
      paragraphEnd: 1,
    });

    // Slide 2 verification (gradient + wipe-right transition)
    const slide2 = deck.slides[1];
    expect(slide2.background.type).toBe('gradient');
    expect(slide2.transition?.type).toBe('wipe-right');
    expect(getSlideMaxBuildStep(slide2)).toBe(0);
  });

  it('evaluates build animation CSS visibility & keyframes per build step', () => {
    const fadeAnim = {
      id: 'a1',
      elementId: 'el-1',
      step: 1,
      trigger: 'onClick' as const,
      animClass: 'entrance' as const,
      effect: 'fade' as const,
      durationMs: 500,
      delayMs: 0,
    };

    const pre = evaluateBuildAnimationStyle([fadeAnim], 0, true);
    expect(pre.hidden).toBe(true);

    const active = evaluateBuildAnimationStyle([fadeAnim], 1, true);
    expect(active.hidden).toBe(false);
    expect(active.style.animationName).toBe('dp-anim-fade-in');

    const settled = evaluateBuildAnimationStyle([fadeAnim], 2, true);
    expect(settled.hidden).toBe(false);
    expect(settled.style.animationName).toBeUndefined();
  });

  it('steps through PowerPoint build animations before advancing to next slide and preserves slide key', async () => {
    const { deck } = await importPowerPointFile(createSyntheticPptxBlob(), 'Sermon.pptx');
    const ctx = {
      songs: [],
      noticeDecks: [],
      presentations: [deck],
      themes: [],
      mediaAssets: [],
    };

    useLiveStore.getState().triggerPresentationSlide(deck, 0);
    let liveSlide = useLiveStore.getState().live.slide;
    expect(liveSlide?.kind).toBe('presentation');
    if (liveSlide?.kind !== 'presentation') throw new Error('Expected presentation slide');
    const slide1Key = liveSlide.key;
    expect(liveSlide.slideIndex).toBe(0);
    expect(liveSlide.buildStep).toBe(0);
    expect(liveSlide.maxBuildStep).toBe(3);

    // Step forward through build steps 1 -> 2 -> 3 without changing slide key
    useLiveStore.getState().stepLiveSlide(1, ctx);
    liveSlide = useLiveStore.getState().live.slide;
    expect(liveSlide?.kind === 'presentation' && liveSlide.buildStep).toBe(1);
    expect(liveSlide?.key).toBe(slide1Key);

    useLiveStore.getState().stepLiveSlide(1, ctx);
    useLiveStore.getState().stepLiveSlide(1, ctx);
    liveSlide = useLiveStore.getState().live.slide;
    expect(liveSlide?.kind === 'presentation' && liveSlide.buildStep).toBe(3);
    expect(liveSlide?.key).toBe(slide1Key);

    // Next step advances to Slide 2 with a new key so its transition plays
    useLiveStore.getState().stepLiveSlide(1, ctx);
    liveSlide = useLiveStore.getState().live.slide;
    expect(liveSlide?.kind === 'presentation' && liveSlide.slideIndex).toBe(1);
    expect(liveSlide?.kind === 'presentation' && liveSlide.buildStep).toBe(0);
    expect(liveSlide?.key).not.toBe(slide1Key);

    // Stepping backward from Slide 2 returns to Slide 1 with all builds revealed (step 3)
    useLiveStore.getState().stepLiveSlide(-1, ctx);
    liveSlide = useLiveStore.getState().live.slide;
    expect(liveSlide?.kind === 'presentation' && liveSlide.slideIndex).toBe(0);
    expect(liveSlide?.kind === 'presentation' && liveSlide.buildStep).toBe(3);

    // Stepping backward again decrements buildStep from 3 -> 2
    useLiveStore.getState().stepLiveSlide(-1, ctx);
    liveSlide = useLiveStore.getState().live.slide;
    expect(liveSlide?.kind === 'presentation' && liveSlide.buildStep).toBe(2);
  });

  it('includes imported PowerPoint decks & their embedded images in .dullpresenter.zip service bundles', async () => {
    const { deck } = await importPowerPointFile(createSyntheticPptxBlob(), 'Easter.pptx');
    await db.presentations.put(deck);

    const playlist = (await db.playlists.toArray())[0];
    await db.playlists.put({
      ...playlist,
      items: [
        ...playlist.items,
        {
          id: 'pl-pres-1',
          type: 'presentation',
          refId: deck.id,
        },
      ],
    });

    const { blob, mediaCount } = await exportServiceBundle(playlist.id);
    expect(mediaCount).toBe(1);

    await db.presentations.clear();
    await db.playlists.clear();
    await db.mediaAssets.clear();
    await db.mediaBlobs.clear();

    const imported = await importServiceBundle(blob);
    expect(imported.presentationsImported).toBe(1);
    expect(imported.mediaImported).toBe(1);

    const restoredDeck = await db.presentations.get(deck.id);
    expect(restoredDeck?.title).toBe('Easter');
    expect(restoredDeck?.slides[0].transition?.type).toBe('push-left');
    expect(restoredDeck?.slides[0].animations).toHaveLength(3);
  });
});
