import { ArrowLeft, Check, GripVertical, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useToastStore } from '../../store/useToastStore';
import type { Song, SongArrangement } from '../../types/models';
import { DND_MIME, getDragJson, setDragJson } from '../../utils/dnd';
import { createId } from '../../utils/hash';
import {
  parseReflowLyrics,
  SECTION_COLORS,
  serializeSectionsToReflow,
} from '../../utils/reflowParser';

const QUICK_HEADERS = ['[Verse 1]', '[Verse 2]', '[Pre-Chorus]', '[Chorus]', '[Bridge]', '[Tag]'];

export function ReflowEditor() {
  const songs = useLibraryStore((s) => s.songs);
  const selectedItem = useLibraryStore((s) => s.selectedItem);
  const saveSong = useLibraryStore((s) => s.saveSong);
  const createSong = useLibraryStore((s) => s.createSong);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const pushToast = useToastStore((s) => s.push);

  const activeSong: Song | null =
    selectedItem?.kind === 'song'
      ? songs.find((s) => s.id === selectedItem.id) ?? songs[0] ?? null
      : songs[0] ?? null;

  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [rawText, setRawText] = useState('');
  const [arrangements, setArrangements] = useState<SongArrangement[]>([]);
  const [activeArrId, setActiveArrId] = useState('');
  const [dirty, setDirty] = useState(false);
  const [dragChipIndex, setDragChipIndex] = useState<number | null>(null);
  const [dropChipIndex, setDropChipIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!activeSong) return;
    setTitle(activeSong.title);
    setArtist(activeSong.artist ?? '');
    setRawText(serializeSectionsToReflow(activeSong.sections));
    setArrangements(activeSong.arrangements);
    setActiveArrId(activeSong.activeArrangementId);
    setDirty(false);
  }, [activeSong?.id]);

  if (!activeSong) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8">
        <p className="text-sm text-zinc-400">No songs in your library yet.</p>
        <button
          type="button"
          onClick={() => void createSong('New Worship Song')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          <Plus className="h-4 w-4" /> Create First Song
        </button>
      </div>
    );
  }

  const parsedSections = parseReflowLyrics(rawText, activeSong.sections);
  const sectionMap = new Map(parsedSections.map((s) => [s.id, s]));
  const currentArr =
    arrangements.find((a) => a.id === activeArrId) ?? arrangements[0] ?? {
      id: createId('arr'),
      name: 'Master',
      sectionIds: parsedSections.map((s) => s.id),
    };

  const handleSave = async (returnToShow = false) => {
    // Keep arrangement section IDs valid after parsing
    const validIds = new Set(parsedSections.map((s) => s.id));
    const cleanedArrangements = arrangements.map((arr) => {
      const kept = arr.sectionIds.filter((id) => validIds.has(id));
      // Add any newly added sections to Master if it matched all previous sections
      const missingNew = parsedSections
        .map((s) => s.id)
        .filter((id) => !arr.sectionIds.includes(id));
      return {
        ...arr,
        sectionIds: kept.length > 0 ? [...kept, ...(arr.id === arrangements[0]?.id ? missingNew : [])] : parsedSections.map((s) => s.id),
      };
    });

    await saveSong({
      ...activeSong,
      title: title.trim() || 'Untitled Song',
      artist: artist.trim() || undefined,
      sections: parsedSections,
      arrangements:
        cleanedArrangements.length > 0
          ? cleanedArrangements
          : [{ id: createId('arr'), name: 'Master', sectionIds: parsedSections.map((s) => s.id) }],
      activeArrangementId: activeArrId || cleanedArrangements[0]?.id || '',
    });

    setArrangements(cleanedArrangements);
    setDirty(false);
    pushToast(`Saved "${title.trim() || 'Untitled Song'}"`, 'success', 2200);
    if (returnToShow) setActiveMode('show');
  };

  const updateCurrentArrangement = (sectionIds: string[]) => {
    setArrangements((prev) =>
      prev.map((a) => (a.id === currentArr.id ? { ...a, sectionIds } : a)),
    );
    setDirty(true);
  };

  const addArrangement = () => {
    const newArr: SongArrangement = {
      id: createId('arr'),
      name: `Arrangement ${arrangements.length + 1}`,
      sectionIds: parsedSections.map((s) => s.id),
    };
    setArrangements((prev) => [...prev, newArr]);
    setActiveArrId(newArr.id);
    setDirty(true);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-950">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveMode('show')}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Show
          </button>
          <div>
            <h2 className="text-sm font-bold text-zinc-100">Reflow Lyrics &amp; Arrangements</h2>
            <p className="text-[11px] text-zinc-500">
              Use blank lines to split slides and <code className="text-zinc-300">[Chorus]</code>{' '}
              tags to group color-coded sections.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {dirty && <span className="text-[11px] font-medium text-amber-400">Unsaved changes</span>}
          <button
            type="button"
            onClick={() => void handleSave(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
          >
            <Check className="h-3.5 w-3.5 text-emerald-400" />
            Save
          </button>
          <button
            type="button"
            onClick={() => void handleSave(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
          >
            Save &amp; Present
          </button>
        </div>
      </div>

      {/* Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-zinc-800 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        {/* Left: Fast Reflow Text Editor */}
        <div className="flex min-h-0 flex-col p-4">
          <div className="mb-3 grid grid-cols-2 gap-2.5">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">Song Title</label>
              <input
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDirty(true);
                }}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm font-semibold text-zinc-100 outline-none focus:border-amber-500/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-zinc-400">
                Author / Artist (Optional)
              </label>
              <input
                value={artist}
                onChange={(e) => {
                  setArtist(e.target.value);
                  setDirty(true);
                }}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-200 outline-none focus:border-amber-500/60"
              />
            </div>
          </div>

          <div className="mb-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-zinc-500">Insert tag:</span>
            {QUICK_HEADERS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setRawText((prev) => `${prev.trimEnd()}\n\n${tag}\n`);
                  setDirty(true);
                }}
                className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
              >
                {tag}
              </button>
            ))}
          </div>

          <textarea
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setDirty(true);
            }}
            spellCheck={false}
            placeholder="[Verse 1]&#10;Line 1&#10;Line 2&#10;&#10;Line 3 (new slide)&#10;Line 4"
            className="min-h-0 flex-1 resize-none rounded-xl border border-zinc-800 bg-zinc-900/90 p-4 font-mono text-sm leading-relaxed text-zinc-100 outline-none focus:border-amber-500/60"
          />
        </div>

        {/* Right: Arrangement Builder + Live Slide Split Preview */}
        <div className="flex min-h-0 flex-col overflow-y-auto p-4">
          {/* Arrangement Panel */}
          <div className="mb-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                  Arrangement Order
                </span>
                <select
                  value={currentArr.id}
                  onChange={(e) => {
                    setActiveArrId(e.target.value);
                    setDirty(true);
                  }}
                  className="rounded-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-xs text-zinc-200 outline-none"
                >
                  {arrangements.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={addArrangement}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:bg-amber-500 hover:text-zinc-950"
              >
                <Plus className="h-3 w-3" /> New Arrangement
              </button>
            </div>

            {/* Available sections to click or drag into sequence */}
            <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500">Click or drag to add:</span>
              {parsedSections.map((sec) => {
                const c = SECTION_COLORS[sec.groupType];
                return (
                  <button
                    key={sec.id}
                    type="button"
                    draggable
                    onDragStart={(e) => {
                      setDragJson(e.dataTransfer, DND_MIME.ARRANGEMENT_SECTION, { sectionId: sec.id });
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    onClick={() => updateCurrentArrangement([...currentArr.sectionIds, sec.id])}
                    className={`cursor-grab rounded-md px-2 py-0.5 text-[11px] font-semibold text-white transition hover:brightness-110 active:cursor-grabbing ${c.headerBg}`}
                  >
                    + {sec.label}
                  </button>
                );
              })}
            </div>

            {/* Current Sequence Chips (Drag to reorder) */}
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const fromSec = getDragJson<{ sectionId: string }>(
                  e.dataTransfer,
                  DND_MIME.ARRANGEMENT_SECTION,
                );
                if (fromSec?.sectionId) {
                  updateCurrentArrangement([...currentArr.sectionIds, fromSec.sectionId]);
                }
                setDragChipIndex(null);
                setDropChipIndex(null);
              }}
              className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 p-2"
            >
              {currentArr.sectionIds
                .filter((id) => sectionMap.has(id))
                .map((secId, idx) => {
                  const sec = sectionMap.get(secId)!;
                  const c = SECTION_COLORS[sec.groupType];
                  return (
                    <span
                      key={`${secId}-${idx}`}
                      draggable
                      onDragStart={(e) => {
                        setDragChipIndex(idx);
                        setDragJson(e.dataTransfer, DND_MIME.ARRANGEMENT_CHIP, { fromIndex: idx });
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDropChipIndex(idx);
                      }}
                      onDragLeave={() => setDropChipIndex(null)}
                      onDragEnd={() => {
                        setDragChipIndex(null);
                        setDropChipIndex(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const fromSec = getDragJson<{ sectionId: string }>(
                          e.dataTransfer,
                          DND_MIME.ARRANGEMENT_SECTION,
                        );
                        const next = [...currentArr.sectionIds];
                        if (fromSec?.sectionId) {
                          next.splice(idx, 0, fromSec.sectionId);
                          updateCurrentArrangement(next);
                        } else if (dragChipIndex !== null && dragChipIndex !== idx) {
                          const [moved] = next.splice(dragChipIndex, 1);
                          next.splice(idx, 0, moved);
                          updateCurrentArrangement(next);
                        }
                        setDragChipIndex(null);
                        setDropChipIndex(null);
                      }}
                      className={`inline-flex cursor-grab items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-white transition active:cursor-grabbing ${c.headerBg} ${
                        dropChipIndex === idx ? 'ring-2 ring-amber-400' : ''
                      }`}
                      title="Drag to reorder arrangement section"
                    >
                      <GripVertical className="h-3 w-3 opacity-70" />
                      <span>{sec.label}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...currentArr.sectionIds];
                          next.splice(idx, 1);
                          updateCurrentArrangement(next);
                        }}
                        className="rounded hover:bg-black/25"
                        title="Remove from arrangement"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
            </div>
          </div>

          {/* Live Parsed Slides Preview */}
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-zinc-400">
            Parsed Sections ({parsedSections.length})
          </div>
          <div className="space-y-3">
            {parsedSections.map((sec) => {
              const c = SECTION_COLORS[sec.groupType];
              return (
                <div key={sec.id} className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5">
                  <div className="mb-2 flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${c.dot}`} />
                    <span className="text-xs font-bold text-zinc-200">{sec.label}</span>
                    <span className="text-[11px] text-zinc-500">
                      ({sec.slides.length} slide{sec.slides.length === 1 ? '' : 's'})
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {sec.slides.map((sld, i) => (
                      <div
                        key={sld.id}
                        className="flex aspect-video items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 p-2 text-center"
                      >
                        <span className="line-clamp-4 whitespace-pre-wrap text-[11px] text-zinc-200">
                          {sld.text || `(Empty #${i + 1})`}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
