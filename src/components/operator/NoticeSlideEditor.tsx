import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Copy,
  ImagePlus,
  Layers,
  Play,
  Plus,
  Redo2,
  Square,
  Trash2,
  Type,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { importMediaFile } from '../../db/mediaStore';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useLiveStore } from '../../store/useLiveStore';
import { useToastStore } from '../../store/useToastStore';
import { syncBus } from '../../sync/broadcastSync';
import type {
  FontFamilyKey,
  ImageSlideElement,
  NoticeDeck,
  NoticeSlide,
  ShapeSlideElement,
  SlideElement,
  TextSlideElement,
} from '../../types/models';
import { isInternalAppDrag } from '../../utils/dnd';
import { createId } from '../../utils/hash';
import { PRESET_BACKGROUNDS } from '../../utils/seedData';
import { useMediaUrl } from '../stage/MediaAssetView';
import { NoticeElementRenderer } from '../stage/SlideContent';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../stage/StageRenderer';

const SNAP_THRESHOLD = 16;

interface DragSession {
  kind: 'move' | 'resize-se' | 'resize-sw' | 'resize-ne' | 'resize-nw';
  elementId: string;
  startClientX: number;
  startClientY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
}

export function NoticeSlideEditor() {
  const noticeDecks = useLibraryStore((s) => s.noticeDecks);
  const selectedItem = useLibraryStore((s) => s.selectedItem);
  const editingNoticeSlideId = useLibraryStore((s) => s.editingNoticeSlideId);
  const setEditingNoticeSlideId = useLibraryStore((s) => s.setEditingNoticeSlideId);
  const saveNoticeDeck = useLibraryStore((s) => s.saveNoticeDeck);
  const createNoticeDeck = useLibraryStore((s) => s.createNoticeDeck);
  const importImagesIntoNoticeDeck = useLibraryStore((s) => s.importImagesIntoNoticeDeck);
  const reloadAll = useLibraryStore((s) => s.reloadAll);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const triggerNoticeSlide = useLiveStore((s) => s.triggerNoticeSlide);
  const pushToast = useToastStore((s) => s.push);

  const activeDeck: NoticeDeck | null =
    selectedItem?.kind === 'notice-deck'
      ? noticeDecks.find((d) => d.id === selectedItem.id) ?? noticeDecks[0] ?? null
      : noticeDecks[0] ?? null;

  const activeSlideIndex = activeDeck
    ? Math.max(
        0,
        activeDeck.slides.findIndex((s) => s.id === editingNoticeSlideId),
      )
    : 0;
  const activeSlide: NoticeSlide | null = activeDeck?.slides[activeSlideIndex] ?? null;

  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<NoticeSlide[]>([]);
  const [redoStack, setRedoStack] = useState<NoticeSlide[]>([]);
  const [snapGuideX, setSnapGuideX] = useState<number | null>(null);
  const [snapGuideY, setSnapGuideY] = useState<number | null>(null);
  const [dragSlideIdx, setDragSlideIdx] = useState<number | null>(null);
  const [dropSlideIdx, setDropSlideIdx] = useState<number | null>(null);

  const canvasOuterRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.45);
  const dragRef = useRef<DragSession | null>(null);
  const dragDraftSlideRef = useRef<NoticeSlide | null>(null);
  const latestDragSlideRef = useRef<NoticeSlide | null>(null);
  const [dragPreviewSlide, setDragPreviewSlide] = useState<NoticeSlide | null>(null);

  const bulkImgInputRef = useRef<HTMLInputElement | null>(null);
  const elementImgInputRef = useRef<HTMLInputElement | null>(null);
  const bgImgInputRef = useRef<HTMLInputElement | null>(null);

  const renderedSlide = dragPreviewSlide ?? activeSlide;

  const bgImageUrl = useMediaUrl(
    renderedSlide?.background.type === 'image'
      ? renderedSlide.background.mediaId ?? renderedSlide.background.value
      : undefined,
  );

  useEffect(() => {
    setSelectedElId(null);
    setUndoStack([]);
    setRedoStack([]);
  }, [activeDeck?.id, activeSlide?.id]);

  useEffect(() => {
    const el = canvasOuterRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setScale(Math.min((r.width - 32) / VIRTUAL_WIDTH, (r.height - 32) / VIRTUAL_HEIGHT));
      }
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const commitSlide = (nextSlide: NoticeSlide, recordUndo = true) => {
    if (!activeDeck || !activeSlide) return;
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-29), activeSlide]);
      setRedoStack([]);
    }
    const nextDeck: NoticeDeck = {
      ...activeDeck,
      slides: activeDeck.slides.map((s) => (s.id === nextSlide.id ? nextSlide : s)),
    };
    void saveNoticeDeck(nextDeck);
  };

  const handleUndo = () => {
    if (!activeSlide || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, activeSlide]);
    commitSlide(prev, false);
  };

  const handleRedo = () => {
    if (!activeSlide || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, activeSlide]);
    commitSlide(next, false);
  };

  // Keyboard shortcuts inside Visual Editor (Undo, Redo, Delete element)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y' && !typing) {
        e.preventDefault();
        handleRedo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedElId && !typing && activeSlide) {
        e.preventDefault();
        commitSlide({
          ...activeSlide,
          elements: activeSlide.elements.filter((el) => el.id !== selectedElId),
        });
        setSelectedElId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Pointer drag / resize handling mapped into 1920x1080 space
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      const baseSlide = dragDraftSlideRef.current;
      if (!drag || !baseSlide) return;

      const dx = (e.clientX - drag.startClientX) / scale;
      const dy = (e.clientY - drag.startClientY) / scale;

      let nextX = drag.origX;
      let nextY = drag.origY;
      let nextW = drag.origW;
      let nextH = drag.origH;
      let guideX: number | null = null;
      let guideY: number | null = null;

      if (drag.kind === 'move') {
        nextX = Math.round(drag.origX + dx);
        nextY = Math.round(drag.origY + dy);

        // Snap center to 960 / 540
        const centerX = nextX + nextW / 2;
        const centerY = nextY + nextH / 2;
        if (Math.abs(centerX - VIRTUAL_WIDTH / 2) < SNAP_THRESHOLD) {
          nextX = Math.round(VIRTUAL_WIDTH / 2 - nextW / 2);
          guideX = VIRTUAL_WIDTH / 2;
        }
        if (Math.abs(centerY - VIRTUAL_HEIGHT / 2) < SNAP_THRESHOLD) {
          nextY = Math.round(VIRTUAL_HEIGHT / 2 - nextH / 2);
          guideY = VIRTUAL_HEIGHT / 2;
        }
      } else {
        if (drag.kind.includes('e')) {
          nextW = Math.max(80, Math.round(drag.origW + dx));
        }
        if (drag.kind.includes('s')) {
          nextH = Math.max(50, Math.round(drag.origH + dy));
        }
        if (drag.kind.includes('w')) {
          const proposedW = Math.max(80, Math.round(drag.origW - dx));
          nextX = Math.round(drag.origX + (drag.origW - proposedW));
          nextW = proposedW;
        }
        if (drag.kind.includes('n')) {
          const proposedH = Math.max(50, Math.round(drag.origH - dy));
          nextY = Math.round(drag.origY + (drag.origH - proposedH));
          nextH = proposedH;
        }
      }

      setSnapGuideX(guideX);
      setSnapGuideY(guideY);

      const updated: NoticeSlide = {
        ...baseSlide,
        elements: baseSlide.elements.map((el) =>
          el.id === drag.elementId
            ? { ...el, x: nextX, y: nextY, width: nextW, height: nextH }
            : el,
        ),
      };
      latestDragSlideRef.current = updated;
      setDragPreviewSlide(updated);
    };

    const onPointerUp = () => {
      if (!dragRef.current) return;
      const finalSlide = latestDragSlideRef.current;
      dragRef.current = null;
      dragDraftSlideRef.current = null;
      latestDragSlideRef.current = null;
      setSnapGuideX(null);
      setSnapGuideY(null);
      setDragPreviewSlide(null);
      if (finalSlide) {
        commitSlide(finalSlide, true);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [scale]);

  if (!activeDeck) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
        <p className="text-sm text-zinc-400">No notice decks yet.</p>
        <button
          type="button"
          onClick={() => void createNoticeDeck('Weekly Notices')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" /> Create Notice Deck
        </button>
      </div>
    );
  }

  const startDrag = (
    e: React.PointerEvent,
    el: SlideElement,
    kind: DragSession['kind'],
  ) => {
    e.stopPropagation();
    if (!activeSlide) return;
    setSelectedElId(el.id);
    dragDraftSlideRef.current = activeSlide;
    dragRef.current = {
      kind,
      elementId: el.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: el.x,
      origY: el.y,
      origW: el.width,
      origH: el.height,
    };
  };

  const selectedElement =
    renderedSlide?.elements.find((el) => el.id === selectedElId) ?? null;

  const patchElement = (patch: Partial<SlideElement>) => {
    if (!activeSlide || !selectedElId) return;
    commitSlide({
      ...activeSlide,
      elements: activeSlide.elements.map((el) =>
        el.id === selectedElId ? ({ ...el, ...patch } as SlideElement) : el,
      ),
    });
  };

  const addTextElement = () => {
    if (!activeSlide) return;
    const el: TextSlideElement = {
      id: createId('el'),
      type: 'text',
      x: 360,
      y: 440,
      width: 1200,
      height: 180,
      opacity: 1,
      text: 'New Notice Heading',
      fontFamily: 'Montserrat',
      fontSize: 72,
      fontWeight: 700,
      color: '#ffffff',
      textAlign: 'center',
      verticalAlign: 'middle',
      lineHeight: 1.2,
      shadowEnabled: true,
    };
    commitSlide({ ...activeSlide, elements: [...activeSlide.elements, el] });
    setSelectedElId(el.id);
  };

  const addShapeElement = () => {
    if (!activeSlide) return;
    const el: ShapeSlideElement = {
      id: createId('el'),
      type: 'shape',
      x: 260,
      y: 260,
      width: 1400,
      height: 560,
      opacity: 1,
      fillColor: '#09090b',
      fillOpacity: 0.55,
      borderColor: '#f59e0b',
      borderWidth: 3,
      borderRadius: 28,
    };
    commitSlide({ ...activeSlide, elements: [...activeSlide.elements, el] });
    setSelectedElId(el.id);
  };

  const handleInsertImageElement = async (file: File) => {
    if (!activeSlide) return;
    const { asset } = await importMediaFile(file, file.name, 'graphic');
    await reloadAll();
    syncBus.post({ type: 'MEDIA_UPDATED' });
    const aspect = asset.width && asset.height ? asset.width / asset.height : 16 / 9;
    const w = 720;
    const h = Math.round(w / aspect);
    const el: ImageSlideElement = {
      id: createId('el'),
      type: 'image',
      x: Math.round((VIRTUAL_WIDTH - w) / 2),
      y: Math.round((VIRTUAL_HEIGHT - h) / 2),
      width: w,
      height: Math.min(920, Math.max(120, h)),
      opacity: 1,
      mediaId: asset.id,
      objectFit: 'contain',
      borderRadius: 12,
    };
    commitSlide({ ...activeSlide, elements: [...activeSlide.elements, el] });
    setSelectedElId(el.id);
  };

  const handleSetSlideBackgroundImage = async (file: File) => {
    if (!activeSlide) return;
    const { asset } = await importMediaFile(file, file.name, 'graphic');
    await reloadAll();
    syncBus.post({ type: 'MEDIA_UPDATED' });
    commitSlide({
      ...activeSlide,
      background: { type: 'image', value: asset.id, mediaId: asset.id },
    });
  };

  const addBlankSlide = () => {
    const newSlide: NoticeSlide = {
      id: createId('nsld'),
      name: `Slide ${activeDeck.slides.length + 1}`,
      background: {
        type: 'gradient',
        value: PRESET_BACKGROUNDS[0].cssGradient,
      },
      elements: [
        {
          id: createId('el'),
          type: 'text',
          x: 240,
          y: 420,
          width: 1440,
          height: 200,
          opacity: 1,
          text: 'Announcement Title',
          fontFamily: 'Montserrat',
          fontSize: 88,
          fontWeight: 800,
          color: '#ffffff',
          textAlign: 'center',
          verticalAlign: 'middle',
          lineHeight: 1.15,
          shadowEnabled: true,
        },
      ],
    };
    void saveNoticeDeck({ ...activeDeck, slides: [...activeDeck.slides, newSlide] });
    setEditingNoticeSlideId(newSlide.id);
  };

  const duplicateCurrentSlide = () => {
    if (!activeSlide) return;
    const copy: NoticeSlide = {
      ...structuredClone(activeSlide),
      id: createId('nsld'),
      name: `${activeSlide.name} Copy`,
      elements: activeSlide.elements.map((e) => ({ ...e, id: createId('el') })),
    };
    const nextSlides = [...activeDeck.slides];
    nextSlides.splice(activeSlideIndex + 1, 0, copy);
    void saveNoticeDeck({ ...activeDeck, slides: nextSlides });
    setEditingNoticeSlideId(copy.id);
  };

  const deleteCurrentSlide = (slideId: string) => {
    if (activeDeck.slides.length <= 1) {
      pushToast('A notice deck must have at least one slide.', 'warning');
      return;
    }
    const nextSlides = activeDeck.slides.filter((s) => s.id !== slideId);
    void saveNoticeDeck({ ...activeDeck, slides: nextSlides });
    setEditingNoticeSlideId(nextSlides[0]?.id ?? null);
  };

  const moveSlide = (from: number, to: number) => {
    if (to < 0 || to >= activeDeck.slides.length) return;
    const next = [...activeDeck.slides];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    void saveNoticeDeck({ ...activeDeck, slides: next });
  };

  const reorderElement = (direction: 'up' | 'down') => {
    if (!activeSlide || !selectedElId) return;
    const idx = activeSlide.elements.findIndex((e) => e.id === selectedElId);
    if (idx < 0) return;
    const target = direction === 'up' ? idx + 1 : idx - 1;
    if (target < 0 || target >= activeSlide.elements.length) return;
    const next = [...activeSlide.elements];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    commitSlide({ ...activeSlide, elements: next });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-950 select-none">
      {/* Top Visual Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveMode('show')}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Show
          </button>
          <input
            value={activeDeck.title}
            onChange={(e) => void saveNoticeDeck({ ...activeDeck, title: e.target.value })}
            className="w-44 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-bold text-zinc-100 outline-none hover:border-zinc-800 focus:border-amber-500/60 focus:bg-zinc-900"
          />
        </div>

        {/* Insert Elements + Undo/Redo */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={addTextElement}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Type className="h-3.5 w-3.5 text-sky-400" /> + Text
          </button>
          <button
            type="button"
            onClick={addShapeElement}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <Square className="h-3.5 w-3.5 text-amber-400" /> + Card/Shape
          </button>
          <button
            type="button"
            onClick={() => elementImgInputRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <ImagePlus className="h-3.5 w-3.5 text-emerald-400" /> + Image
          </button>
          <input
            ref={elementImgInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleInsertImageElement(f);
              e.target.value = '';
            }}
          />

          <div className="mx-1 h-4 w-px bg-zinc-800" />

          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-35"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>

          {activeSlide && (
            <button
              type="button"
              onClick={() => triggerNoticeSlide(activeDeck, activeSlideIndex)}
              className="ml-1 inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1 text-xs font-bold text-zinc-950 hover:bg-amber-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" /> Send Live
            </button>
          )}
        </div>
      </div>

      {/* Main 3-Column Editor Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Slides Strip */}
        <div className="flex w-52 shrink-0 flex-col border-r border-zinc-800 p-2.5">
          <div className="mb-2 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={addBlankSlide}
              className="inline-flex w-full items-center justify-center gap-1 rounded-lg bg-zinc-800 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-amber-500 hover:text-zinc-950"
            >
              <Plus className="h-3.5 w-3.5" /> New Blank Slide
            </button>
            <button
              type="button"
              onClick={() => bulkImgInputRef.current?.click()}
              className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 py-1.5 text-[11px] font-medium text-emerald-300 hover:bg-zinc-800"
            >
              <ImagePlus className="h-3.5 w-3.5" /> Import Canva/PNGs
            </button>
            <input
              ref={bulkImgInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (files.length > 0) {
                  void importImagesIntoNoticeDeck(activeDeck.id, files).then((added) =>
                    pushToast(`Imported ${added.length} notice slide(s)`, 'success'),
                  );
                }
                e.target.value = '';
              }}
            />
          </div>

          <div
            className="flex-1 space-y-1.5 overflow-y-auto"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (!isInternalAppDrag(e.dataTransfer) && e.dataTransfer.files.length > 0) {
                const imgs = Array.from(e.dataTransfer.files).filter((f) =>
                  f.type.startsWith('image/'),
                );
                if (imgs.length > 0) {
                  void importImagesIntoNoticeDeck(activeDeck.id, imgs).then((added) =>
                    pushToast(`Imported ${added.length} notice slide(s)`, 'success'),
                  );
                }
              }
            }}
          >
            {activeDeck.slides.map((s, idx) => {
              const isSelected = s.id === activeSlide?.id;
              return (
                <div
                  key={s.id}
                  draggable
                  onDragStart={() => setDragSlideIdx(idx)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropSlideIdx(idx);
                  }}
                  onDragLeave={() => setDropSlideIdx(null)}
                  onDragEnd={() => {
                    setDragSlideIdx(null);
                    setDropSlideIdx(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (dragSlideIdx !== null && dragSlideIdx !== idx) {
                      moveSlide(dragSlideIdx, idx);
                    }
                    setDragSlideIdx(null);
                    setDropSlideIdx(null);
                  }}
                  onClick={() => setEditingNoticeSlideId(s.id)}
                  className={`group flex cursor-grab items-center justify-between rounded-lg border px-2 py-2 text-xs transition active:cursor-grabbing ${
                    dropSlideIdx === idx && dragSlideIdx !== idx
                      ? 'border-amber-400 bg-amber-500/25 ring-1 ring-amber-400'
                      : isSelected
                        ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                        : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700'
                  }`}
                  title="Drag to reorder slides"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {idx + 1}. {s.name}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {s.elements.length} element{s.elements.length === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, idx - 1);
                      }}
                      className="rounded p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-20"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeDeck.slides.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        moveSlide(idx, idx + 1);
                      }}
                      className="rounded p-0.5 text-zinc-400 hover:text-zinc-100 disabled:opacity-20"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCurrentSlide(s.id);
                      }}
                      className="rounded p-0.5 text-zinc-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center: Interactive 1920x1080 Canvas */}
        <div
          ref={canvasOuterRef}
          onClick={() => setSelectedElId(null)}
          className="relative flex flex-1 items-center justify-center overflow-hidden bg-zinc-900/60 p-4"
        >
          {renderedSlide && (
            <div
              className="relative shrink-0 overflow-hidden shadow-2xl ring-1 ring-zinc-700"
              style={{
                width: `${VIRTUAL_WIDTH}px`,
                height: `${VIRTUAL_HEIGHT}px`,
                transform: `scale(${scale})`,
                transformOrigin: 'center center',
                background:
                  renderedSlide.background.type === 'gradient'
                    ? renderedSlide.background.value
                    : renderedSlide.background.type === 'color'
                      ? renderedSlide.background.value
                      : '#000000',
              }}
            >
              {renderedSlide.background.type === 'image' && bgImageUrl && (
                <img
                  src={bgImageUrl}
                  alt=""
                  draggable={false}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              )}

              {/* Snap-to-Center Guides */}
              {snapGuideX !== null && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-50 w-[3px] bg-cyan-400"
                  style={{ left: `${snapGuideX}px` }}
                />
              )}
              {snapGuideY !== null && (
                <div
                  className="pointer-events-none absolute right-0 left-0 z-50 h-[3px] bg-cyan-400"
                  style={{ top: `${snapGuideY}px` }}
                />
              )}

              {/* Draggable & Resizable Elements */}
              {renderedSlide.elements.map((el) => {
                const isSelected = el.id === selectedElId;
                return (
                  <div
                    key={el.id}
                    onPointerDown={(e) => startDrag(e, el, 'move')}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedElId(el.id);
                    }}
                    className={`group absolute cursor-move ${
                      isSelected
                        ? 'ring-[4px] ring-amber-400'
                        : 'hover:ring-[3px] hover:ring-white/40'
                    }`}
                    style={{
                      left: `${el.x}px`,
                      top: `${el.y}px`,
                      width: `${el.width}px`,
                      height: `${el.height}px`,
                      opacity: el.opacity,
                    }}
                  >
                    <NoticeElementRenderer el={el} />

                    {isSelected && (
                      <>
                        {(
                          [
                            ['resize-nw', '-top-3 -left-3 cursor-nwse-resize'],
                            ['resize-ne', '-top-3 -right-3 cursor-nesw-resize'],
                            ['resize-sw', '-bottom-3 -left-3 cursor-nesw-resize'],
                            ['resize-se', '-bottom-3 -right-3 cursor-nwse-resize'],
                          ] as const
                        ).map(([kind, posClass]) => (
                          <div
                            key={kind}
                            onPointerDown={(e) => startDrag(e, el, kind)}
                            className={`absolute z-30 h-6 w-6 rounded-full border-[3px] border-zinc-950 bg-amber-400 shadow ${posClass}`}
                          />
                        ))}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Element / Slide Inspector */}
        <div className="w-72 shrink-0 space-y-4 overflow-y-auto border-l border-zinc-800 p-4 text-xs">
          {!selectedElement && activeSlide ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-zinc-400">
                  Slide Properties
                </span>
                <button
                  type="button"
                  onClick={duplicateCurrentSlide}
                  className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-zinc-700"
                >
                  <Copy className="h-3 w-3" /> Duplicate
                </button>
              </div>

              <div>
                <label className="mb-1 block text-zinc-400">Slide Name</label>
                <input
                  value={activeSlide.name}
                  onChange={(e) => commitSlide({ ...activeSlide, name: e.target.value }, false)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-amber-500/60"
                />
              </div>

              <div>
                <label className="mb-1 block text-zinc-400">Background Type</label>
                <select
                  value={activeSlide.background.type}
                  onChange={(e) => {
                    const t = e.target.value as 'color' | 'gradient' | 'image';
                    if (t === 'color') {
                      commitSlide({
                        ...activeSlide,
                        background: { type: 'color', value: '#0f172a' },
                      });
                    } else if (t === 'gradient') {
                      commitSlide({
                        ...activeSlide,
                        background: {
                          type: 'gradient',
                          value: PRESET_BACKGROUNDS[0].cssGradient,
                        },
                      });
                    } else {
                      bgImgInputRef.current?.click();
                    }
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none"
                >
                  <option value="gradient">Gradient Preset</option>
                  <option value="color">Solid Color</option>
                  <option value="image">Custom Image</option>
                </select>
                <input
                  ref={bgImgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleSetSlideBackgroundImage(f);
                    e.target.value = '';
                  }}
                />
              </div>

              {activeSlide.background.type === 'color' && (
                <div>
                  <label className="mb-1 block text-zinc-400">Background Color</label>
                  <input
                    type="color"
                    value={activeSlide.background.value}
                    onChange={(e) =>
                      commitSlide({
                        ...activeSlide,
                        background: { type: 'color', value: e.target.value },
                      })
                    }
                    className="h-9 w-full cursor-pointer rounded border border-zinc-800 bg-zinc-900 p-0.5"
                  />
                </div>
              )}

              {activeSlide.background.type === 'gradient' && (
                <div>
                  <label className="mb-1.5 block text-zinc-400">Gradient Presets</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PRESET_BACKGROUNDS.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          commitSlide({
                            ...activeSlide,
                            background: { type: 'gradient', value: p.cssGradient },
                          })
                        }
                        className="h-10 rounded-lg border border-zinc-700 text-[10px] font-semibold text-white shadow"
                        style={{ background: p.cssGradient }}
                      >
                        {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeSlide.background.type === 'image' && (
                <button
                  type="button"
                  onClick={() => bgImgInputRef.current?.click()}
                  className="w-full rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 text-zinc-200 hover:bg-zinc-700"
                >
                  Change Background Image
                </button>
              )}

              <p className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5 text-[11px] text-zinc-400">
                Click any text, shape, or image on the canvas to drag, resize, or customize its
                style.
              </p>
            </>
          ) : selectedElement && activeSlide ? (
            <>
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-amber-400">
                  {selectedElement.type} Element
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => reorderElement('up')}
                    className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-300 hover:text-white"
                    title="Bring Forward"
                  >
                    <Layers className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => reorderElement('down')}
                    className="rounded border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-white"
                    title="Send Backward"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      commitSlide({
                        ...activeSlide,
                        elements: activeSlide.elements.filter((e) => e.id !== selectedElement.id),
                      });
                      setSelectedElId(null);
                    }}
                    className="rounded border border-rose-500/30 bg-rose-500/15 p-1 text-rose-300 hover:bg-rose-600 hover:text-white"
                    title="Delete Element"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Text Element Controls */}
              {selectedElement.type === 'text' && (
                <>
                  <div>
                    <label className="mb-1 block text-zinc-400">Text Content</label>
                    <textarea
                      rows={4}
                      value={selectedElement.text}
                      onChange={(e) => patchElement({ text: e.target.value })}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 p-2 text-zinc-100 outline-none focus:border-amber-500/60"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-zinc-400">Font</label>
                      <select
                        value={selectedElement.fontFamily}
                        onChange={(e) =>
                          patchElement({ fontFamily: e.target.value as FontFamilyKey })
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                      >
                        <option value="Montserrat">Montserrat</option>
                        <option value="Inter">Inter</option>
                        <option value="Oswald">Oswald</option>
                        <option value="Merriweather">Merriweather</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Size (px)</label>
                      <input
                        type="number"
                        min={18}
                        max={220}
                        value={selectedElement.fontSize}
                        onChange={(e) =>
                          patchElement({ fontSize: Math.max(18, Number(e.target.value) || 48) })
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 font-mono text-zinc-100 outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-zinc-400">Text Color</label>
                      <input
                        type="color"
                        value={selectedElement.color}
                        onChange={(e) => patchElement({ color: e.target.value })}
                        className="h-8 w-full cursor-pointer rounded border border-zinc-800 bg-zinc-900 p-0.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Align</label>
                      <select
                        value={selectedElement.textAlign}
                        onChange={(e) =>
                          patchElement({
                            textAlign: e.target.value as TextSlideElement['textAlign'],
                          })
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                  </div>
                  <label className="flex cursor-pointer items-center justify-between text-zinc-300">
                    <span>Drop Shadow</span>
                    <input
                      type="checkbox"
                      checked={Boolean(selectedElement.shadowEnabled)}
                      onChange={(e) => patchElement({ shadowEnabled: e.target.checked })}
                      className="accent-amber-400"
                    />
                  </label>
                </>
              )}

              {/* Shape Element Controls */}
              {selectedElement.type === 'shape' && (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-zinc-400">Fill Color</label>
                      <input
                        type="color"
                        value={selectedElement.fillColor}
                        onChange={(e) => patchElement({ fillColor: e.target.value })}
                        className="h-8 w-full cursor-pointer rounded border border-zinc-800 bg-zinc-900 p-0.5"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-zinc-400">Border Color</label>
                      <input
                        type="color"
                        value={selectedElement.borderColor ?? '#f59e0b'}
                        onChange={(e) => patchElement({ borderColor: e.target.value })}
                        className="h-8 w-full cursor-pointer rounded border border-zinc-800 bg-zinc-900 p-0.5"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-zinc-400">
                      <span>Fill Opacity</span>
                      <span className="font-mono">
                        {Math.round(selectedElement.fillOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={selectedElement.fillOpacity}
                      onChange={(e) => patchElement({ fillOpacity: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-zinc-400">
                      <span>Corner Radius</span>
                      <span className="font-mono">{selectedElement.borderRadius ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={120}
                      value={selectedElement.borderRadius ?? 0}
                      onChange={(e) => patchElement({ borderRadius: Number(e.target.value) })}
                      className="w-full accent-amber-400"
                    />
                  </div>
                </>
              )}

              {/* Image Element Controls */}
              {selectedElement.type === 'image' && (
                <>
                  <div>
                    <label className="mb-1 block text-zinc-400">Fit Mode</label>
                    <select
                      value={selectedElement.objectFit}
                      onChange={(e) =>
                        patchElement({ objectFit: e.target.value as 'cover' | 'contain' })
                      }
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                    >
                      <option value="contain">Contain (Show Full Image)</option>
                      <option value="cover">Cover (Crop to Fill)</option>
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      patchElement({ x: 0, y: 0, width: VIRTUAL_WIDTH, height: VIRTUAL_HEIGHT })
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-800 py-1.5 font-medium text-zinc-200 hover:bg-zinc-700"
                  >
                    Fit Full 1920×1080 Screen
                  </button>
                </>
              )}

              {/* Common Opacity & Centering */}
              <div className="space-y-2 border-t border-zinc-800 pt-3">
                <div>
                  <div className="mb-1 flex justify-between text-zinc-400">
                    <span>Opacity</span>
                    <span className="font-mono">{Math.round(selectedElement.opacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={1}
                    step={0.05}
                    value={selectedElement.opacity}
                    onChange={(e) => patchElement({ opacity: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    patchElement({
                      x: Math.round((VIRTUAL_WIDTH - selectedElement.width) / 2),
                      y: Math.round((VIRTUAL_HEIGHT - selectedElement.height) / 2),
                    })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-1.5 text-zinc-300 hover:bg-zinc-800"
                >
                  Center on Slide
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
