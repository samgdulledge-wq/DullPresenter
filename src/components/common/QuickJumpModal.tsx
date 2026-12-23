import { Film, LayoutGrid, Music, Presentation, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';

interface QuickJumpModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuickJumpModal({ open, onClose }: QuickJumpModalProps) {
  const songs = useLibraryStore((s) => s.songs);
  const noticeDecks = useLibraryStore((s) => s.noticeDecks);
  const presentations = useLibraryStore((s) => s.presentations);
  const mediaAssets = useLibraryStore((s) => s.mediaAssets);
  const setSelectedItem = useLibraryStore((s) => s.setSelectedItem);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list: {
      key: string;
      kind: 'song' | 'notice-deck' | 'presentation' | 'video';
      id: string;
      title: string;
      subtitle: string;
    }[] = [];

    for (const s of songs) {
      if (!q || s.title.toLowerCase().includes(q) || s.artist?.toLowerCase().includes(q)) {
        list.push({
          key: `song:${s.id}`,
          kind: 'song',
          id: s.id,
          title: s.title,
          subtitle: s.artist || `${s.sections.length} sections`,
        });
      }
    }

    for (const d of noticeDecks) {
      if (!q || d.title.toLowerCase().includes(q)) {
        list.push({
          key: `deck:${d.id}`,
          kind: 'notice-deck',
          id: d.id,
          title: d.title,
          subtitle: `Notice Deck • ${d.slides.length} slides`,
        });
      }
    }

    for (const p of presentations) {
      if (!q || p.title.toLowerCase().includes(q)) {
        list.push({
          key: `pres:${p.id}`,
          kind: 'presentation',
          id: p.id,
          title: p.title,
          subtitle: `PowerPoint • ${p.slides.length} slides`,
        });
      }
    }

    for (const m of mediaAssets) {
      if (m.category === 'foreground-video' && (!q || m.name.toLowerCase().includes(q))) {
        list.push({
          key: `vid:${m.id}`,
          kind: 'video',
          id: m.id,
          title: m.name,
          subtitle: 'Foreground Video',
        });
      }
    }

    return list.slice(0, 14);
  }, [songs, noticeDecks, presentations, mediaAssets, query]);

  if (!open) return null;

  const selectEntry = (entry: (typeof items)[number]) => {
    setSelectedItem({ kind: entry.kind, id: entry.id });
    setActiveMode('show');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-zinc-800 px-4 py-3">
          <Search className="h-4 w-4 text-zinc-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(items.length - 1, c + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              } else if (e.key === 'Enter' && items[cursor]) {
                e.preventDefault();
                selectEntry(items[cursor]);
              }
            }}
            placeholder="Jump to a song, notice deck, or video..."
            className="flex-1 bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500">No matching items found</div>
          ) : (
            items.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                onClick={() => selectEntry(item)}
                onMouseEnter={() => setCursor(idx)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition ${
                  idx === cursor ? 'bg-amber-500/20 text-zinc-100' : 'text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {item.kind === 'song' ? (
                  <Music className="h-4 w-4 shrink-0 text-sky-400" />
                ) : item.kind === 'notice-deck' ? (
                  <LayoutGrid className="h-4 w-4 shrink-0 text-emerald-400" />
                ) : item.kind === 'presentation' ? (
                  <Presentation className="h-4 w-4 shrink-0 text-violet-400" />
                ) : (
                  <Film className="h-4 w-4 shrink-0 text-amber-400" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{item.title}</div>
                  <div className="truncate text-[11px] text-zinc-500">{item.subtitle}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
