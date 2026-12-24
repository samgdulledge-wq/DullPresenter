import { strFromU8, unzipSync } from 'fflate';
import { importMediaFile, inferMimeFromName } from '../db/mediaStore';
import type {
  ElementAnimationClass,
  ElementAnimationEffect,
  ElementBuildAnimation,
  ImageSlideElement,
  NoticeSlide,
  PresentationDeck,
  RichTextParagraph,
  RichTextRun,
  ShapeSlideElement,
  SlideBackgroundSpec,
  SlideElement,
  SlideTransitionSpec,
  SlideTransitionType,
  TextSlideElement,
} from '../types/models';
import { blobToArrayBuffer, createId } from './hash';

const TARGET_WIDTH = 1920;
const TARGET_HEIGHT = 1080;
const DEFAULT_SLIDE_CX = 12192000; // 16:9 widescreen EMU
const DEFAULT_SLIDE_CY = 6858000;

interface ZipEntries {
  [path: string]: Uint8Array;
}

interface RelMap {
  [rId: string]: { target: string; type: string };
}

interface ThemeColors {
  [schemeName: string]: string; // hex e.g. '#ffffff'
}

interface PlaceholderRect {
  x: number;
  y: number;
  w: number;
  h: number;
  defaultFontSizePt?: number;
  defaultColor?: string;
  defaultAlign?: 'left' | 'center' | 'right';
}

interface ParsedColor {
  hex: string;
  opacity: number;
}

function parseXml(bytes: Uint8Array | undefined): Document | null {
  if (!bytes) return null;
  try {
    const text = strFromU8(bytes);
    const parser = new DOMParser();
    const doc = parser.parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return null;
    return doc;
  } catch {
    return null;
  }
}

function localNameOf(node: Element): string {
  return node.localName || node.nodeName.split(':').pop() || node.nodeName;
}

function childrenByLocalName(parent: Element | Document | null, name: string): Element[] {
  if (!parent) return [];
  const root = parent instanceof Document ? parent.documentElement : parent;
  if (!root) return [];
  const out: Element[] = [];
  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    if (localNameOf(child) === name) out.push(child);
  }
  return out;
}

function firstChildByLocalName(parent: Element | Document | null, name: string): Element | null {
  if (!parent) return null;
  const root = parent instanceof Document ? parent.documentElement : parent;
  if (!root) return null;
  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    if (localNameOf(child) === name) return child;
  }
  return null;
}

function descendantsByLocalName(parent: Element | Document | null, name: string): Element[] {
  if (!parent) return [];
  const all = parent.getElementsByTagName('*');
  const out: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    if (localNameOf(all[i]) === name) out.push(all[i]);
  }
  return out;
}

function getAttr(el: Element | null, name: string): string | null {
  if (!el) return null;
  const direct = el.getAttribute(name);
  if (direct !== null) return direct;
  // Also match namespaced attribute by local name (e.g., r:embed, p14:dur)
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    const attrLocal = attr.localName || attr.name.split(':').pop();
    if (attrLocal === name) return attr.value;
  }
  return null;
}

function resolveZipPath(basePartPath: string, relativeTarget: string): string {
  if (relativeTarget.startsWith('/')) {
    return relativeTarget.replace(/^\/+/, '');
  }
  const baseDir = basePartPath.includes('/')
    ? basePartPath.slice(0, basePartPath.lastIndexOf('/'))
    : '';
  const parts = (baseDir ? `${baseDir}/${relativeTarget}` : relativeTarget).split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

function relsPathFor(partPath: string): string {
  const slash = partPath.lastIndexOf('/');
  if (slash === -1) return `_rels/${partPath}.rels`;
  const dir = partPath.slice(0, slash);
  const file = partPath.slice(slash + 1);
  return `${dir}/_rels/${file}.rels`;
}

function parseRels(entries: ZipEntries, partPath: string): RelMap {
  const doc = parseXml(entries[relsPathFor(partPath)]);
  const map: RelMap = {};
  if (!doc) return map;
  for (const rel of descendantsByLocalName(doc, 'Relationship')) {
    const id = getAttr(rel, 'Id');
    const target = getAttr(rel, 'Target');
    const type = getAttr(rel, 'Type') || '';
    if (id && target) {
      map[id] = {
        target: target.startsWith('http://') || target.startsWith('https://')
          ? target
          : resolveZipPath(partPath, target),
        type,
      };
    }
  }
  return map;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function applyColorModifiers(hex: string, colorEl: Element): ParsedColor {
  const clean = hex.replace('#', '');
  let r = parseInt(clean.slice(0, 2), 16) || 0;
  let g = parseInt(clean.slice(2, 4), 16) || 0;
  let b = parseInt(clean.slice(4, 6), 16) || 0;
  let opacity = 1;

  const alphaEl = firstChildByLocalName(colorEl, 'alpha');
  if (alphaEl) {
    const val = Number(getAttr(alphaEl, 'val'));
    if (Number.isFinite(val)) opacity = Math.max(0, Math.min(1, val / 100000));
  }

  const tintEl = firstChildByLocalName(colorEl, 'tint');
  if (tintEl) {
    const t = (Number(getAttr(tintEl, 'val')) || 100000) / 100000;
    r = r * t + 255 * (1 - t);
    g = g * t + 255 * (1 - t);
    b = b * t + 255 * (1 - t);
  }

  const shadeEl = firstChildByLocalName(colorEl, 'shade');
  if (shadeEl) {
    const s = (Number(getAttr(shadeEl, 'val')) || 100000) / 100000;
    r *= s;
    g *= s;
    b *= s;
  }

  const lumModEl = firstChildByLocalName(colorEl, 'lumMod');
  const lumOffEl = firstChildByLocalName(colorEl, 'lumOff');
  if (lumModEl || lumOffEl) {
    const mod = lumModEl ? (Number(getAttr(lumModEl, 'val')) || 100000) / 100000 : 1;
    const off = lumOffEl ? (Number(getAttr(lumOffEl, 'val')) || 0) / 100000 : 0;
    r = r * mod + 255 * off;
    g = g * mod + 255 * off;
    b = b * mod + 255 * off;
  }

  const outHex = `#${clampByte(r).toString(16).padStart(2, '0')}${clampByte(g)
    .toString(16)
    .padStart(2, '0')}${clampByte(b).toString(16).padStart(2, '0')}`;
  return { hex: outHex, opacity };
}

function parseColorFromContainer(
  container: Element | null,
  themeColors: ThemeColors,
): ParsedColor | null {
  if (!container) return null;

  const srgb = firstChildByLocalName(container, 'srgbClr');
  if (srgb) {
    const val = getAttr(srgb, 'val');
    if (val && /^[0-9a-fA-F]{6}$/.test(val)) {
      return applyColorModifiers(`#${val.toLowerCase()}`, srgb);
    }
  }

  const scheme = firstChildByLocalName(container, 'schemeClr');
  if (scheme) {
    const val = getAttr(scheme, 'val') || '';
    const mapped = themeColors[val] || themeColors[val.toLowerCase()];
    if (mapped) {
      return applyColorModifiers(mapped, scheme);
    }
  }

  const sys = firstChildByLocalName(container, 'sysClr');
  if (sys) {
    const last = getAttr(sys, 'lastClr');
    if (last && /^[0-9a-fA-F]{6}$/.test(last)) {
      return applyColorModifiers(`#${last.toLowerCase()}`, sys);
    }
  }

  const prst = firstChildByLocalName(container, 'prstClr');
  if (prst) {
    const val = (getAttr(prst, 'val') || '').toLowerCase();
    const presets: Record<string, string> = {
      white: '#ffffff',
      black: '#000000',
      red: '#ef4444',
      blue: '#3b82f6',
      green: '#22c55e',
      yellow: '#eab308',
      gray: '#71717a',
      grey: '#71717a',
    };
    if (presets[val]) return applyColorModifiers(presets[val], prst);
  }

  return null;
}

function parseThemeColors(entries: ZipEntries): ThemeColors {
  const colors: ThemeColors = {
    dk1: '#000000',
    lt1: '#ffffff',
    dk2: '#1f2937',
    lt2: '#f3f4f6',
    accent1: '#3b82f6',
    accent2: '#f59e0b',
    accent3: '#10b981',
    accent4: '#8b5cf6',
    accent5: '#ec4899',
    accent6: '#06b6d4',
    hlink: '#2563eb',
    folHlink: '#7c3aed',
  };

  // Find first ppt/theme/theme*.xml
  const themeKey = Object.keys(entries).find((k) => /^ppt\/theme\/theme\d*\.xml$/i.test(k));
  const doc = parseXml(themeKey ? entries[themeKey] : undefined);
  if (doc) {
    const clrScheme = descendantsByLocalName(doc, 'clrScheme')[0];
    if (clrScheme) {
      for (let i = 0; i < clrScheme.children.length; i++) {
        const child = clrScheme.children[i];
        const key = localNameOf(child);
        const parsed = parseColorFromContainer(child, colors);
        if (parsed) colors[key] = parsed.hex;
      }
    }
  }

  // Standard PowerPoint alias mappings
  colors.tx1 = colors.dk1;
  colors.bg1 = colors.lt1;
  colors.tx2 = colors.dk2;
  colors.bg2 = colors.lt2;
  return colors;
}

function applyClrMapOverrides(baseColors: ThemeColors, masterDoc: Document | null): ThemeColors {
  if (!masterDoc) return baseColors;
  const clrMap = descendantsByLocalName(masterDoc, 'clrMap')[0];
  if (!clrMap) return baseColors;
  const merged = { ...baseColors };
  for (const alias of ['bg1', 'tx1', 'bg2', 'tx2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6']) {
    const target = getAttr(clrMap, alias);
    if (target && baseColors[target]) {
      merged[alias] = baseColors[target];
    }
  }
  return merged;
}

function parseGradientCss(gradFill: Element, themeColors: ThemeColors): string | null {
  const gsLst = firstChildByLocalName(gradFill, 'gsLst');
  if (!gsLst) return null;
  const stops: { pos: number; color: string }[] = [];
  for (const gs of childrenByLocalName(gsLst, 'gs')) {
    const posRaw = Number(getAttr(gs, 'pos') || 0);
    const pos = Math.max(0, Math.min(100, Math.round(posRaw / 1000)));
    const parsed = parseColorFromContainer(gs, themeColors);
    if (parsed) {
      const hex = parsed.hex.replace('#', '');
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      stops.push({ pos, color: `rgba(${r}, ${g}, ${b}, ${parsed.opacity})` });
    }
  }
  if (stops.length < 2) return null;
  stops.sort((a, b) => a.pos - b.pos);

  const lin = firstChildByLocalName(gradFill, 'lin');
  // OOXML angle is in 60,000ths of a degree clockwise from +X (left-to-right = 0)
  // CSS linear-gradient 90deg is left-to-right
  const angRaw = lin ? Number(getAttr(lin, 'ang') || 0) : 5400000;
  const cssDeg = Math.round((angRaw / 60000 + 90) % 360);
  return `linear-gradient(${cssDeg}deg, ${stops.map((s) => `${s.color} ${s.pos}%`).join(', ')})`;
}

async function importZipMedia(
  entries: ZipEntries,
  zipMediaPath: string,
  cache: Map<string, string>,
): Promise<string | null> {
  if (cache.has(zipMediaPath)) return cache.get(zipMediaPath)!;
  const bytes = entries[zipMediaPath];
  if (!bytes) return null;

  const filename = zipMediaPath.split('/').pop() || 'slide-image.png';
  const mime = inferMimeFromName(filename);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: mime });
  // Keep PowerPoint slide media scoped to the presentation (excluded from Media Bin)
  const { asset } = await importMediaFile(blob, filename, 'presentation-asset');
  cache.set(zipMediaPath, asset.id);
  return asset.id;
}

async function extractBackgroundFromDoc(
  doc: Document | null,
  rels: RelMap,
  entries: ZipEntries,
  themeColors: ThemeColors,
  mediaCache: Map<string, string>,
): Promise<SlideBackgroundSpec | null> {
  if (!doc) return null;
  const cSld = descendantsByLocalName(doc, 'cSld')[0];
  const bg = firstChildByLocalName(cSld, 'bg');
  if (!bg) return null;

  const bgPr = firstChildByLocalName(bg, 'bgPr');
  if (bgPr) {
    const blipFill = firstChildByLocalName(bgPr, 'blipFill');
    if (blipFill) {
      const blip = firstChildByLocalName(blipFill, 'blip');
      const rId = getAttr(blip, 'embed');
      if (rId && rels[rId]) {
        const mediaId = await importZipMedia(entries, rels[rId].target, mediaCache);
        if (mediaId) {
          return { type: 'image', value: mediaId, mediaId };
        }
      }
    }

    const gradFill = firstChildByLocalName(bgPr, 'gradFill');
    if (gradFill) {
      const css = parseGradientCss(gradFill, themeColors);
      if (css) return { type: 'gradient', value: css };
    }

    const solidFill = firstChildByLocalName(bgPr, 'solidFill');
    if (solidFill) {
      const parsed = parseColorFromContainer(solidFill, themeColors);
      if (parsed) return { type: 'color', value: parsed.hex };
    }
  }

  const bgRef = firstChildByLocalName(bg, 'bgRef');
  if (bgRef) {
    const parsed = parseColorFromContainer(bgRef, themeColors);
    if (parsed) return { type: 'color', value: parsed.hex };
  }

  return null;
}

function parseTransition(slideDoc: Document): SlideTransitionSpec | undefined {
  // Handle both direct <p:transition> and <mc:AlternateContent><mc:Choice><p:transition>
  const transitionEls = descendantsByLocalName(slideDoc, 'transition');
  if (transitionEls.length === 0) return undefined;

  // Prefer the first transition element that has a child transition kind (or p14:dur)
  const tr =
    transitionEls.find((el) => el.children.length > 0) || transitionEls[0];

  const spd = getAttr(tr, 'spd');
  const p14Dur = getAttr(tr, 'dur');
  let durationMs = 650;
  if (p14Dur && Number.isFinite(Number(p14Dur))) {
    durationMs = Math.max(0, Math.min(4000, Number(p14Dur)));
  } else if (spd === 'fast') {
    durationMs = 350;
  } else if (spd === 'slow') {
    durationMs = 1050;
  } else if (spd === 'med') {
    durationMs = 650;
  }

  const advTmAttr = getAttr(tr, 'advTm');
  const advanceAfterMs =
    advTmAttr && Number.isFinite(Number(advTmAttr)) && Number(advTmAttr) > 0
      ? Number(advTmAttr)
      : undefined;

  const effectEl = tr.children[0] || null;
  if (!effectEl) {
    return { type: 'fade', durationMs, advanceAfterMs };
  }

  const kind = localNameOf(effectEl).toLowerCase();
  const dir = (getAttr(effectEl, 'dir') || 'l').toLowerCase();

  let type: SlideTransitionType = 'fade';
  if (kind === 'cut') {
    type = 'cut';
    durationMs = 0;
  } else if (kind === 'fade' || kind === 'dissolve') {
    type = 'fade';
  } else if (kind === 'push' || kind === 'pan' || kind === 'conveyor') {
    type =
      dir === 'r'
        ? 'push-right'
        : dir === 'u'
          ? 'push-up'
          : dir === 'd'
            ? 'push-down'
            : 'push-left';
  } else if (kind === 'wipe' || kind === 'strips' || kind === 'wedge') {
    type =
      dir === 'r'
        ? 'wipe-right'
        : dir === 'u'
          ? 'wipe-up'
          : dir === 'd'
            ? 'wipe-down'
            : 'wipe-left';
  } else if (kind === 'cover' || kind === 'pull') {
    type =
      dir === 'r'
        ? 'cover-right'
        : dir === 'u'
          ? 'cover-up'
          : dir === 'd'
            ? 'cover-down'
            : 'cover-left';
  } else if (kind === 'zoom' || kind === 'flythrough' || kind === 'warp' || kind === 'morph') {
    type = 'zoom';
  } else if (kind === 'split' || kind === 'blinds' || kind === 'comb' || kind === 'doors') {
    type = 'split';
  }

  return { type, durationMs, advanceAfterMs };
}

function mapPresetAnimation(
  presetClass: ElementAnimationClass,
  presetId: number,
  presetSubtype: number,
): ElementAnimationEffect {
  if (presetClass === 'emphasis') {
    if (presetId === 6 || presetId === 9) return 'grow';
    if (presetId === 8) return 'spin';
    return 'pulse';
  }

  // Entrance & Exit preset IDs from OOXML ST_TLTimeNodePresetClassType / PowerPoint spec
  switch (presetId) {
    case 1:
      return 'appear';
    case 10: // Fade
    case 19: // Random Bars fallback
      return 'fade';
    case 2: // Fly In / Fly Out
      if (presetSubtype === 1) return 'fly-down'; // from top
      if (presetSubtype === 2) return 'fly-left'; // from right
      if (presetSubtype === 8) return 'fly-right'; // from left
      return 'fly-up'; // subtype 4 = from bottom (PowerPoint default)
    case 12: // Peek / Float
    case 42: // Float In / Out
    case 53: // Rise Up / Float
      return presetSubtype === 1 || presetSubtype === 8 ? 'float-down' : 'float-up';
    case 22: // Wipe
      if (presetSubtype === 1) return 'wipe-down';
      if (presetSubtype === 2) return 'wipe-left';
      if (presetSubtype === 8) return 'wipe-right';
      return 'wipe-up';
    case 23: // Zoom
    case 55: // Bounce / Basic Zoom
    case 37: // Bounce
      return 'zoom';
    case 16: // Split
    case 21: // Wheel / Split
    case 3: // Blinds
      return 'split';
    default:
      return 'fade';
  }
}

function parseSlideAnimations(
  slideDoc: Document,
  spidToElementId: Map<string, string>,
): ElementBuildAnimation[] {
  const timing = descendantsByLocalName(slideDoc, 'timing')[0];
  if (!timing) return [];

  // Find the main interactive click sequence (<p:seq> whose <p:cTn nodeType="mainSeq">)
  const seqs = descendantsByLocalName(timing, 'seq');
  const mainSeq =
    seqs.find((seq) => {
      const cTn = firstChildByLocalName(seq, 'cTn');
      return getAttr(cTn, 'nodeType') === 'mainSeq';
    }) || seqs[0];

  if (!mainSeq) return [];
  const mainCTn = firstChildByLocalName(mainSeq, 'cTn');
  const mainChildLst = firstChildByLocalName(mainCTn, 'childTnLst');
  if (!mainChildLst) return [];

  const clickGroups = childrenByLocalName(mainChildLst, 'par');
  const animations: ElementBuildAnimation[] = [];
  const seenKey = new Set<string>();

  let currentClickStep = 0;

  for (const clickPar of clickGroups) {
    // Each child <p:par> in mainSeq represents a click-step container (or auto group at step 0)
    const allCTns = descendantsByLocalName(clickPar, 'cTn');
    const effectCTns = allCTns.filter((cTn) => {
      const pc = getAttr(cTn, 'presetClass');
      return pc === 'entr' || pc === 'exit' || pc === 'emph';
    });

    if (effectCTns.length === 0) continue;

    // Determine whether this group waits for a click or auto-starts on slide entry
    const firstNodeType = getAttr(effectCTns[0], 'nodeType') || 'clickEffect';
    const startsOnClick = firstNodeType === 'clickEffect' || currentClickStep > 0;
    const groupStep =
      startsOnClick && firstNodeType === 'clickEffect'
        ? ++currentClickStep
        : currentClickStep;

    let runningAfterDelayMs = 0;

    for (const cTn of effectCTns) {
      const rawClass = getAttr(cTn, 'presetClass');
      const animClass: ElementAnimationClass =
        rawClass === 'exit' ? 'exit' : rawClass === 'emph' ? 'emphasis' : 'entrance';
      const presetId = Number(getAttr(cTn, 'presetID') || 10);
      const presetSubtype = Number(getAttr(cTn, 'presetSubtype') || 0);
      const nodeType = getAttr(cTn, 'nodeType') || 'clickEffect';

      const trigger: ElementBuildAnimation['trigger'] =
        nodeType === 'withEffect'
          ? 'withPrevious'
          : nodeType === 'afterEffect'
            ? 'afterPrevious'
            : 'onClick';

      const effect = mapPresetAnimation(animClass, presetId, presetSubtype);

      // Extract duration from cTn or its child animEffect/anim/set nodes
      let durationMs = effect === 'appear' ? 50 : 500;
      const ownDur = getAttr(cTn, 'dur');
      if (ownDur && ownDur !== 'indefinite' && Number.isFinite(Number(ownDur))) {
        durationMs = Math.max(50, Math.min(3000, Number(ownDur)));
      } else {
        const innerCTns = descendantsByLocalName(cTn, 'cTn');
        for (const inner of innerCTns) {
          const d = getAttr(inner, 'dur');
          if (d && d !== 'indefinite' && Number.isFinite(Number(d)) && Number(d) > 10) {
            durationMs = Math.max(50, Math.min(3000, Number(d)));
            break;
          }
        }
      }

      // Extract explicit delay from <p:stCondLst><p:cond delay="..."/>
      let delayMs = 0;
      const stCondLst = firstChildByLocalName(cTn, 'stCondLst');
      if (stCondLst) {
        const cond = firstChildByLocalName(stCondLst, 'cond');
        const rawDelay = getAttr(cond, 'delay');
        if (rawDelay && rawDelay !== 'indefinite' && Number.isFinite(Number(rawDelay))) {
          delayMs = Math.max(0, Math.min(5000, Number(rawDelay)));
        }
      }
      if (trigger === 'afterPrevious') {
        delayMs += runningAfterDelayMs;
      }

      // Extract target shape ID & optional paragraph range
      const spTgts = descendantsByLocalName(cTn, 'spTgt');
      for (const spTgt of spTgts) {
        const spid = getAttr(spTgt, 'spid');
        if (!spid) continue;
        const elementId = spidToElementId.get(spid);
        if (!elementId) continue;

        let paragraphStart: number | undefined;
        let paragraphEnd: number | undefined;
        const pRg = descendantsByLocalName(spTgt, 'pRg')[0];
        if (pRg) {
          const st = Number(getAttr(pRg, 'st'));
          const end = Number(getAttr(pRg, 'end'));
          if (Number.isFinite(st) && Number.isFinite(end)) {
            paragraphStart = st;
            paragraphEnd = end;
          }
        }

        const dedupeKey = `${groupStep}:${elementId}:${animClass}:${paragraphStart ?? 'all'}-${paragraphEnd ?? 'all'}`;
        if (seenKey.has(dedupeKey)) continue;
        seenKey.add(dedupeKey);

        animations.push({
          id: createId('anim'),
          elementId,
          step: groupStep,
          trigger,
          animClass,
          effect,
          durationMs,
          delayMs,
          paragraphStart,
          paragraphEnd,
        });
      }

      runningAfterDelayMs = delayMs + durationMs;
    }
  }

  return animations;
}

function parsePlaceholderMap(
  layoutDoc: Document | null,
  themeColors: ThemeColors,
): Map<string, PlaceholderRect> {
  const map = new Map<string, PlaceholderRect>();
  if (!layoutDoc) return map;

  for (const sp of descendantsByLocalName(layoutDoc, 'sp')) {
    const nvSpPr = firstChildByLocalName(sp, 'nvSpPr');
    const nvPr = firstChildByLocalName(nvSpPr, 'nvPr');
    const ph = firstChildByLocalName(nvPr, 'ph');
    if (!ph) continue;

    const phType = getAttr(ph, 'type') || 'body';
    const phIdx = getAttr(ph, 'idx') || '';
    const spPr = firstChildByLocalName(sp, 'spPr');
    const xfrm = firstChildByLocalName(spPr, 'xfrm');
    if (!xfrm) continue;

    const off = firstChildByLocalName(xfrm, 'off');
    const ext = firstChildByLocalName(xfrm, 'ext');
    if (!off || !ext) continue;

    const rect: PlaceholderRect = {
      x: Number(getAttr(off, 'x') || 0),
      y: Number(getAttr(off, 'y') || 0),
      w: Number(getAttr(ext, 'cx') || 0),
      h: Number(getAttr(ext, 'cy') || 0),
    };

    const txBody = firstChildByLocalName(sp, 'txBody');
    const lstStyle = firstChildByLocalName(txBody, 'lstStyle');
    const lvl1 = firstChildByLocalName(lstStyle, 'lvl1pPr');
    const defRPr = firstChildByLocalName(lvl1, 'defRPr');
    if (defRPr) {
      const sz = Number(getAttr(defRPr, 'sz'));
      if (Number.isFinite(sz) && sz > 0) rect.defaultFontSizePt = sz / 100;
      const sf = firstChildByLocalName(defRPr, 'solidFill');
      const col = parseColorFromContainer(sf, themeColors);
      if (col) rect.defaultColor = col.hex;
    }
    const algn = getAttr(lvl1, 'algn');
    if (algn === 'ctr') rect.defaultAlign = 'center';
    else if (algn === 'r') rect.defaultAlign = 'right';
    else if (algn === 'l') rect.defaultAlign = 'left';

    if (phIdx) map.set(`idx:${phIdx}`, rect);
    if (!map.has(`type:${phType}`)) map.set(`type:${phType}`, rect);
  }

  return map;
}

function mapFontFamily(rawFont: string | null | undefined): string {
  if (!rawFont) return 'Inter';
  const clean = rawFont.trim();
  if (!clean || clean.startsWith('+')) return 'Inter';
  const lower = clean.toLowerCase();
  if (lower.includes('montserrat')) return 'Montserrat';
  if (lower.includes('oswald') || lower.includes('impact') || lower.includes('bebas')) return 'Oswald';
  if (lower.includes('georgia') || lower.includes('times') || lower.includes('merriweather') || lower.includes('serif')) {
    return 'Merriweather';
  }
  return clean;
}

function extractSpeakerNotes(slideRels: RelMap, entries: ZipEntries): string | undefined {
  const notesRel = Object.values(slideRels).find((r) =>
    r.type.toLowerCase().includes('notesslide'),
  );
  if (!notesRel) return undefined;
  const notesDoc = parseXml(entries[notesRel.target]);
  if (!notesDoc) return undefined;

  const lines: string[] = [];
  for (const sp of descendantsByLocalName(notesDoc, 'sp')) {
    const nvSpPr = firstChildByLocalName(sp, 'nvSpPr');
    const nvPr = firstChildByLocalName(nvSpPr, 'nvPr');
    const ph = firstChildByLocalName(nvPr, 'ph');
    const phType = getAttr(ph, 'type');
    // Skip slide number and slide thumbnail placeholders
    if (phType === 'sldNum' || phType === 'sldImg') continue;

    const txBody = firstChildByLocalName(sp, 'txBody');
    if (!txBody) continue;
    for (const p of childrenByLocalName(txBody, 'p')) {
      const texts = descendantsByLocalName(p, 't').map((t) => t.textContent || '');
      const line = texts.join('').trim();
      if (line) lines.push(line);
    }
  }
  return lines.length > 0 ? lines.join('\n') : undefined;
}

function getTransformBounds(
  el: Element,
  phMap: Map<string, PlaceholderRect>,
  slideCx: number,
  slideCy: number,
): { x: number; y: number; w: number; h: number; rotation: number; placeholder?: PlaceholderRect } | null {
  const spPr = firstChildByLocalName(el, 'spPr');
  const xfrm = firstChildByLocalName(spPr, 'xfrm');

  const nvSpPr = firstChildByLocalName(el, 'nvSpPr');
  const nvPr = firstChildByLocalName(nvSpPr, 'nvPr');
  const ph = firstChildByLocalName(nvPr, 'ph');
  const phType = getAttr(ph, 'type');
  const phIdx = getAttr(ph, 'idx');
  const matchedPh =
    (phIdx ? phMap.get(`idx:${phIdx}`) : undefined) ||
    (phType ? phMap.get(`type:${phType}`) : undefined);

  let x = 0;
  let y = 0;
  let w = 0;
  let h = 0;
  let rotation = 0;

  if (xfrm) {
    const off = firstChildByLocalName(xfrm, 'off');
    const ext = firstChildByLocalName(xfrm, 'ext');
    x = Number(getAttr(off, 'x') || 0);
    y = Number(getAttr(off, 'y') || 0);
    w = Number(getAttr(ext, 'cx') || 0);
    h = Number(getAttr(ext, 'cy') || 0);
    const rot = Number(getAttr(xfrm, 'rot') || 0);
    if (Number.isFinite(rot) && rot !== 0) {
      rotation = Math.round(rot / 60000);
    }
  } else if (matchedPh) {
    x = matchedPh.x;
    y = matchedPh.y;
    w = matchedPh.w;
    h = matchedPh.h;
  } else if (ph) {
    // Sensible default PowerPoint placeholder regions when layout omits xfrm
    if (phType === 'title' || phType === 'ctrTitle') {
      x = slideCx * 0.07;
      y = phType === 'ctrTitle' ? slideCy * 0.28 : slideCy * 0.06;
      w = slideCx * 0.86;
      h = slideCy * 0.18;
    } else if (phType === 'subTitle') {
      x = slideCx * 0.12;
      y = slideCy * 0.52;
      w = slideCx * 0.76;
      h = slideCy * 0.18;
    } else {
      x = slideCx * 0.07;
      y = slideCy * 0.25;
      w = slideCx * 0.86;
      h = slideCy * 0.65;
    }
  } else {
    return null;
  }

  if (w <= 0 || h <= 0) return null;
  return { x, y, w, h, rotation, placeholder: matchedPh };
}

function getShapeId(el: Element): string | null {
  const nv =
    firstChildByLocalName(el, 'nvSpPr') ||
    firstChildByLocalName(el, 'nvPicPr') ||
    firstChildByLocalName(el, 'nvCxnSpPr') ||
    firstChildByLocalName(el, 'nvGrpSpPr');
  const cNvPr = firstChildByLocalName(nv, 'cNvPr');
  return getAttr(cNvPr, 'id');
}

function isDarkBackground(bg: SlideBackgroundSpec): boolean {
  if (bg.type === 'color') {
    const clean = bg.value.replace('#', '');
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return 0.299 * r + 0.587 * g + 0.114 * b < 128;
    }
  }
  return false;
}

export interface PptxImportResult {
  deck: PresentationDeck;
  slideCount: number;
  mediaCount: number;
  transitionCount: number;
  animationCount: number;
}

/**
 * Parses a Microsoft PowerPoint (.pptx) OOXML archive completely offline,
 * extracting slides, backgrounds, embedded images, rich text, shapes,
 * speaker notes, slide transitions, and click-step build animations.
 */
export async function importPowerPointFile(
  file: File | Blob,
  filename = 'Imported Presentation.pptx',
): Promise<PptxImportResult> {
  const bytes = new Uint8Array(await blobToArrayBuffer(file));
  const entries = unzipSync(bytes);

  const presDoc = parseXml(entries['ppt/presentation.xml']);
  if (!presDoc) {
    throw new Error('Invalid PowerPoint (.pptx) file: missing ppt/presentation.xml');
  }

  const presRels = parseRels(entries, 'ppt/presentation.xml');
  const baseThemeColors = parseThemeColors(entries);

  // Slide size in EMU -> scale uniformly into 1920x1080 virtual canvas
  const sldSz = descendantsByLocalName(presDoc, 'sldSz')[0];
  const slideCx = Number(getAttr(sldSz, 'cx') || DEFAULT_SLIDE_CX);
  const slideCy = Number(getAttr(sldSz, 'cy') || DEFAULT_SLIDE_CY);

  const scale = Math.min(TARGET_WIDTH / slideCx, TARGET_HEIGHT / slideCy);
  const offsetX = (TARGET_WIDTH - slideCx * scale) / 2;
  const offsetY = (TARGET_HEIGHT - slideCy * scale) / 2;

  const mapX = (emuX: number) => Math.round(offsetX + emuX * scale);
  const mapY = (emuY: number) => Math.round(offsetY + emuY * scale);
  const mapLen = (emu: number) => Math.max(1, Math.round(emu * scale));
  // 1 pt = 12700 EMU -> 1080p px
  const ptToPx = (pt: number) => Math.max(14, Math.round(pt * 12700 * scale));

  // Collect slides in exact presentation order
  const sldIdLst = descendantsByLocalName(presDoc, 'sldIdLst')[0];
  const slidePaths: string[] = [];
  if (sldIdLst) {
    for (const sldId of childrenByLocalName(sldIdLst, 'sldId')) {
      const rId = getAttr(sldId, 'id');
      if (rId && presRels[rId]) {
        slidePaths.push(presRels[rId].target);
      }
    }
  }

  // Fallback if sldIdLst wasn't resolved
  if (slidePaths.length === 0) {
    const discovered = Object.keys(entries)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml$/i)?.[1] || 0);
        const nb = Number(b.match(/slide(\d+)\.xml$/i)?.[1] || 0);
        return na - nb;
      });
    slidePaths.push(...discovered);
  }

  if (slidePaths.length === 0) {
    throw new Error('This PowerPoint file contains no slides.');
  }

  const mediaCache = new Map<string, string>();
  const slides: NoticeSlide[] = [];
  let transitionCount = 0;
  let animationCount = 0;

  for (let sIdx = 0; sIdx < slidePaths.length; sIdx++) {
    const slidePath = slidePaths[sIdx];
    const slideDoc = parseXml(entries[slidePath]);
    if (!slideDoc) continue;

    const slideRels = parseRels(entries, slidePath);

    // Resolve layout & master for background / placeholder inheritance
    const layoutRel = Object.values(slideRels).find((r) =>
      r.type.toLowerCase().includes('slidelayout'),
    );
    const layoutPath = layoutRel?.target;
    const layoutDoc = layoutPath ? parseXml(entries[layoutPath]) : null;
    const layoutRels = layoutPath ? parseRels(entries, layoutPath) : {};

    const masterRel = Object.values(layoutRels).find((r) =>
      r.type.toLowerCase().includes('slidemaster'),
    );
    const masterPath = masterRel?.target;
    const masterDoc = masterPath ? parseXml(entries[masterPath]) : null;
    const masterRels = masterPath ? parseRels(entries, masterPath) : {};

    const themeColors = applyClrMapOverrides(baseThemeColors, masterDoc);
    const phMap = parsePlaceholderMap(layoutDoc, themeColors);

    const background: SlideBackgroundSpec =
      (await extractBackgroundFromDoc(slideDoc, slideRels, entries, themeColors, mediaCache)) ||
      (await extractBackgroundFromDoc(layoutDoc, layoutRels, entries, themeColors, mediaCache)) ||
      (await extractBackgroundFromDoc(masterDoc, masterRels, entries, themeColors, mediaCache)) || {
        type: 'color',
        value: '#ffffff',
      };

    const defaultTextHex = isDarkBackground(background) ? '#ffffff' : themeColors.tx1 || '#18181b';
    const elements: SlideElement[] = [];
    const spidToElementId = new Map<string, string>();
    let detectedTitle = '';

    const processShapeTree = async (
      treeEl: Element | null,
      parentTransform?: { offX: number; offY: number; scaleX: number; scaleY: number },
    ) => {
      if (!treeEl) return;

      const transformRect = (r: { x: number; y: number; w: number; h: number }) => {
        if (!parentTransform) {
          return {
            x: mapX(r.x),
            y: mapY(r.y),
            w: mapLen(r.w),
            h: mapLen(r.h),
          };
        }
        const gx = parentTransform.offX + r.x * parentTransform.scaleX;
        const gy = parentTransform.offY + r.y * parentTransform.scaleY;
        const gw = r.w * parentTransform.scaleX;
        const gh = r.h * parentTransform.scaleY;
        return {
          x: mapX(gx),
          y: mapY(gy),
          w: mapLen(gw),
          h: mapLen(gh),
        };
      };

      for (let i = 0; i < treeEl.children.length; i++) {
        const node = treeEl.children[i];
        const tag = localNameOf(node);

        // Recursive group shapes (<p:grpSp>)
        if (tag === 'grpSp') {
          const grpSpPr = firstChildByLocalName(node, 'grpSpPr');
          const xfrm = firstChildByLocalName(grpSpPr, 'xfrm');
          let nextParent = parentTransform;
          if (xfrm) {
            const off = firstChildByLocalName(xfrm, 'off');
            const ext = firstChildByLocalName(xfrm, 'ext');
            const chOff = firstChildByLocalName(xfrm, 'chOff');
            const chExt = firstChildByLocalName(xfrm, 'chExt');
            const ox = Number(getAttr(off, 'x') || 0);
            const oy = Number(getAttr(off, 'y') || 0);
            const cx = Number(getAttr(ext, 'cx') || 1);
            const cy = Number(getAttr(ext, 'cy') || 1);
            const cox = Number(getAttr(chOff, 'x') || 0);
            const coy = Number(getAttr(chOff, 'y') || 0);
            const ccx = Number(getAttr(chExt, 'cx') || cx || 1);
            const ccy = Number(getAttr(chExt, 'cy') || cy || 1);
            const sx = cx / (ccx || 1);
            const sy = cy / (ccy || 1);
            nextParent = {
              offX: (parentTransform?.offX ?? 0) + (ox - cox * sx) * (parentTransform?.scaleX ?? 1),
              offY: (parentTransform?.offY ?? 0) + (oy - coy * sy) * (parentTransform?.scaleY ?? 1),
              scaleX: (parentTransform?.scaleX ?? 1) * sx,
              scaleY: (parentTransform?.scaleY ?? 1) * sy,
            };
          }
          await processShapeTree(node, nextParent);
          continue;
        }

        // Pictures (<p:pic>)
        if (tag === 'pic') {
          const bounds = getTransformBounds(node, phMap, slideCx, slideCy);
          if (!bounds) continue;
          const blipFill = firstChildByLocalName(node, 'blipFill');
          const blip = firstChildByLocalName(blipFill, 'blip');
          const rId = getAttr(blip, 'embed');
          if (!rId || !slideRels[rId]) continue;

          const mediaId = await importZipMedia(entries, slideRels[rId].target, mediaCache);
          if (!mediaId) continue;

          const rect = transformRect(bounds);
          const elId = createId('el');
          const spid = getShapeId(node);
          if (spid) spidToElementId.set(spid, elId);

          const imgEl: ImageSlideElement = {
            id: elId,
            type: 'image',
            x: rect.x,
            y: rect.y,
            width: rect.w,
            height: rect.h,
            opacity: 1,
            rotation: bounds.rotation || undefined,
            mediaId,
            objectFit: 'contain',
          };
          elements.push(imgEl);
          continue;
        }

        // Shapes & Text boxes (<p:sp>, <p:cxnSp>)
        if (tag === 'sp' || tag === 'cxnSp') {
          const bounds = getTransformBounds(node, phMap, slideCx, slideCy);
          if (!bounds) continue;

          const spPr = firstChildByLocalName(node, 'spPr');
          const prstGeom = firstChildByLocalName(spPr, 'prstGeom');
          const prstName = getAttr(prstGeom, 'prst') || 'rect';
          const shapeKind: ShapeSlideElement['shapeKind'] =
            tag === 'cxnSp' || prstName === 'line'
              ? 'line'
              : prstName === 'ellipse'
                ? 'ellipse'
                : prstName === 'roundRect'
                  ? 'roundRect'
                  : prstName === 'triangle' || prstName === 'rtTriangle'
                    ? 'triangle'
                    : 'rect';

          const solidFillEl = firstChildByLocalName(spPr, 'solidFill');
          const noFillEl = firstChildByLocalName(spPr, 'noFill');
          const fillParsed = !noFillEl ? parseColorFromContainer(solidFillEl, themeColors) : null;

          // Also support shape background image (<a:blipFill> inside <p:spPr>)
          const shapeBlipFill = firstChildByLocalName(spPr, 'blipFill');
          if (shapeBlipFill) {
            const blip = firstChildByLocalName(shapeBlipFill, 'blip');
            const rId = getAttr(blip, 'embed');
            if (rId && slideRels[rId]) {
              const mediaId = await importZipMedia(entries, slideRels[rId].target, mediaCache);
              if (mediaId) {
                const rect = transformRect(bounds);
                const elId = createId('el');
                const spid = getShapeId(node);
                if (spid) spidToElementId.set(spid, elId);
                elements.push({
                  id: elId,
                  type: 'image',
                  x: rect.x,
                  y: rect.y,
                  width: rect.w,
                  height: rect.h,
                  opacity: 1,
                  rotation: bounds.rotation || undefined,
                  mediaId,
                  objectFit: 'cover',
                  borderRadius: shapeKind === 'ellipse' ? 9999 : shapeKind === 'roundRect' ? 24 : 0,
                });
                continue;
              }
            }
          }

          const lnEl = firstChildByLocalName(spPr, 'ln');
          const lnSolid = firstChildByLocalName(lnEl, 'solidFill');
          const lnNoFill = firstChildByLocalName(lnEl, 'noFill');
          const borderParsed = !lnNoFill ? parseColorFromContainer(lnSolid, themeColors) : null;
          const borderWidthEmu = Number(getAttr(lnEl, 'w') || 12700);
          const borderWidthPx = borderParsed ? Math.max(1, Math.round(borderWidthEmu * scale)) : 0;

          const txBody = firstChildByLocalName(node, 'txBody');
          const bodyPr = firstChildByLocalName(txBody, 'bodyPr');
          const anchor = getAttr(bodyPr, 'anchor');
          const verticalAlign: TextSlideElement['verticalAlign'] =
            anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';

          const nvSpPr = firstChildByLocalName(node, 'nvSpPr');
          const nvPr = firstChildByLocalName(nvSpPr, 'nvPr');
          const ph = firstChildByLocalName(nvPr, 'ph');
          const phType = getAttr(ph, 'type');

          // Extract rich paragraphs & runs
          const paragraphs: RichTextParagraph[] = [];
          const plainLines: string[] = [];
          let firstFontSizePx =
            bounds.placeholder?.defaultFontSizePt
              ? ptToPx(bounds.placeholder.defaultFontSizePt)
              : phType === 'title' || phType === 'ctrTitle'
                ? 76
                : phType === 'subTitle'
                  ? 44
                  : 40;
          let firstColor = bounds.placeholder?.defaultColor || defaultTextHex;
          let firstFontFamily = 'Inter';
          let firstAlign: TextSlideElement['textAlign'] =
            bounds.placeholder?.defaultAlign ||
            (phType === 'ctrTitle' || phType === 'subTitle' ? 'center' : 'left');
          let firstBold = phType === 'title' || phType === 'ctrTitle';
          let autoNumCounter = 1;

          if (txBody) {
            const pEls = childrenByLocalName(txBody, 'p');
            for (let pIdx = 0; pIdx < pEls.length; pIdx++) {
              const pEl = pEls[pIdx];
              const pPr = firstChildByLocalName(pEl, 'pPr');
              const algn = getAttr(pPr, 'algn');
              const pAlign: 'left' | 'center' | 'right' =
                algn === 'ctr'
                  ? 'center'
                  : algn === 'r'
                    ? 'right'
                    : algn === 'l'
                      ? 'left'
                      : firstAlign;
              if (pIdx === 0 && algn) firstAlign = pAlign;

              // Bullet detection
              const buNone = firstChildByLocalName(pPr, 'buNone');
              const buChar = firstChildByLocalName(pPr, 'buChar');
              const buAutoNum = firstChildByLocalName(pPr, 'buAutoNum');
              let bullet: string | undefined;
              if (!buNone) {
                if (buChar) {
                  bullet = `${getAttr(buChar, 'char') || '•'} `;
                } else if (buAutoNum) {
                  bullet = `${autoNumCounter++}. `;
                }
              }

              const runs: RichTextRun[] = [];
              let pText = '';

              for (let cIdx = 0; cIdx < pEl.children.length; cIdx++) {
                const pChild = pEl.children[cIdx];
                const pChildTag = localNameOf(pChild);

                if (pChildTag === 'br') {
                  runs.push({ text: '\n' });
                  pText += '\n';
                  continue;
                }

                if (pChildTag === 'r' || pChildTag === 'fld') {
                  const tEl = firstChildByLocalName(pChild, 't');
                  const textVal = tEl?.textContent ?? '';
                  if (!textVal) continue;

                  const rPr = firstChildByLocalName(pChild, 'rPr');
                  const szRaw = Number(getAttr(rPr, 'sz'));
                  const runFontSize =
                    Number.isFinite(szRaw) && szRaw > 0 ? ptToPx(szRaw / 100) : undefined;
                  const boldAttr = getAttr(rPr, 'b');
                  const italicAttr = getAttr(rPr, 'i');
                  const uAttr = getAttr(rPr, 'u');
                  const latinEl = firstChildByLocalName(rPr, 'latin');
                  const typeface = getAttr(latinEl, 'typeface');
                  const runFontFamily = typeface ? mapFontFamily(typeface) : undefined;
                  const runSolidFill = firstChildByLocalName(rPr, 'solidFill');
                  const runColor = parseColorFromContainer(runSolidFill, themeColors)?.hex;

                  if (plainLines.length === 0 && runs.length === 0) {
                    if (runFontSize) firstFontSizePx = runFontSize;
                    if (runColor) firstColor = runColor;
                    if (runFontFamily) firstFontFamily = runFontFamily;
                    if (boldAttr === '1' || boldAttr === 'true') firstBold = true;
                  }

                  runs.push({
                    text: textVal,
                    bold: boldAttr === '1' || boldAttr === 'true' ? true : undefined,
                    italic: italicAttr === '1' || italicAttr === 'true' ? true : undefined,
                    underline: uAttr && uAttr !== 'none' ? true : undefined,
                    color: runColor,
                    fontSize: runFontSize,
                    fontFamily: runFontFamily,
                  });
                  pText += textVal;
                }
              }

              if (runs.length > 0) {
                paragraphs.push({
                  align: pAlign,
                  bullet,
                  runs,
                });
                plainLines.push(`${bullet ?? ''}${pText}`);
              } else if (paragraphs.length > 0) {
                // Preserve intentional empty spacer paragraph
                paragraphs.push({ align: pAlign, runs: [{ text: '' }] });
                plainLines.push('');
              }
            }
          }

          const joinedText = plainLines.join('\n').trim();
          const rect = transformRect(bounds);
          const spid = getShapeId(node);

          if (joinedText) {
            if (!detectedTitle && (phType === 'title' || phType === 'ctrTitle' || sIdx >= 0)) {
              const firstLine = joinedText.split('\n')[0]?.trim() || '';
              if (phType === 'title' || phType === 'ctrTitle' || !detectedTitle) {
                detectedTitle = firstLine.slice(0, 64);
              }
            }

            const elId = createId('el');
            if (spid) spidToElementId.set(spid, elId);

            const textEl: TextSlideElement = {
              id: elId,
              type: 'text',
              x: rect.x,
              y: rect.y,
              width: rect.w,
              height: rect.h,
              opacity: 1,
              rotation: bounds.rotation || undefined,
              text: joinedText,
              paragraphs,
              fontFamily: firstFontFamily,
              fontSize: firstFontSizePx,
              fontWeight: firstBold ? 700 : 400,
              color: firstColor,
              textAlign: firstAlign,
              verticalAlign,
              lineHeight: 1.25,
              backgroundColor: fillParsed?.hex,
              backgroundOpacity: fillParsed?.opacity,
              borderColor: borderParsed?.hex,
              borderWidth: borderWidthPx || undefined,
              borderRadius: shapeKind === 'roundRect' ? 20 : shapeKind === 'ellipse' ? 9999 : 0,
              padding: fillParsed || borderParsed ? 24 : 8,
            };
            elements.push(textEl);
          } else if (fillParsed || borderParsed) {
            const elId = createId('el');
            if (spid) spidToElementId.set(spid, elId);

            const shapeEl: ShapeSlideElement = {
              id: elId,
              type: 'shape',
              shapeKind,
              x: rect.x,
              y: rect.y,
              width: rect.w,
              height: shapeKind === 'line' ? Math.max(4, rect.h) : rect.h,
              opacity: 1,
              rotation: bounds.rotation || undefined,
              fillColor: fillParsed?.hex ?? borderParsed?.hex ?? '#ffffff',
              fillOpacity: fillParsed ? fillParsed.opacity : shapeKind === 'line' ? 1 : 0,
              borderColor: borderParsed?.hex,
              borderWidth: borderWidthPx || undefined,
              borderRadius: shapeKind === 'roundRect' ? 24 : shapeKind === 'ellipse' ? 9999 : 0,
            };
            elements.push(shapeEl);
          }
        }
      }
    };

    const spTree = descendantsByLocalName(slideDoc, 'spTree')[0];
    await processShapeTree(spTree);

    const transition = parseTransition(slideDoc);
    if (transition) transitionCount++;

    const animations = parseSlideAnimations(slideDoc, spidToElementId);
    animationCount += animations.length;

    const notes = extractSpeakerNotes(slideRels, entries);

    slides.push({
      id: createId('psld'),
      name: detectedTitle || `Slide ${sIdx + 1}`,
      background,
      elements,
      transition,
      animations: animations.length > 0 ? animations : undefined,
      durationOverrideSeconds:
        transition?.advanceAfterMs && transition.advanceAfterMs >= 1000
          ? Math.max(1, Math.round(transition.advanceAfterMs / 1000))
          : undefined,
      notes,
    });
  }

  const now = Date.now();
  const title = filename.replace(/\.pptx$/i, '').trim() || 'Imported PowerPoint';

  const deck: PresentationDeck = {
    id: createId('pres'),
    title,
    sourceFilename: filename,
    originalWidth: Math.round(slideCx / 9525),
    originalHeight: Math.round(slideCy / 9525),
    slides,
    createdAt: now,
    updatedAt: now,
  };

  return {
    deck,
    slideCount: slides.length,
    mediaCount: mediaCache.size,
    transitionCount,
    animationCount,
  };
}

/**
 * Returns the maximum click-triggered build step for a slide (0 if no click builds).
 */
export function getSlideMaxBuildStep(slide: NoticeSlide): number {
  if (!slide.animations || slide.animations.length === 0) return 0;
  return slide.animations.reduce((max, a) => Math.max(max, a.step), 0);
}
