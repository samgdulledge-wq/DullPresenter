import { ArrowLeft, Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useToastStore } from '../../store/useToastStore';
import type { FontFamilyKey, LyricTheme } from '../../types/models';
import { PRESET_BACKGROUNDS } from '../../utils/seedData';
import { LyricSlideView } from '../stage/SlideContent';
import { VIRTUAL_HEIGHT, VIRTUAL_WIDTH } from '../stage/StageRenderer';

const SAMPLE_LYRIC = `Amazing grace, how sweet the sound\nThat saved a wretch like me\nI once was lost, but now am found\nWas blind, but now I see`;

export function ThemeEditor() {
  const themes = useLibraryStore((s) => s.themes);
  const createTheme = useLibraryStore((s) => s.createTheme);
  const saveTheme = useLibraryStore((s) => s.saveTheme);
  const deleteTheme = useLibraryStore((s) => s.deleteTheme);
  const setActiveMode = useLibraryStore((s) => s.setActiveMode);
  const pushToast = useToastStore((s) => s.push);

  const [selectedThemeId, setSelectedThemeId] = useState<string>(themes[0]?.id ?? '');
  const [previewBgId, setPreviewBgId] = useState<string>(PRESET_BACKGROUNDS[0].id);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(0.35);

  const activeTheme = themes.find((t) => t.id === selectedThemeId) ?? themes[0];
  const previewBg =
    PRESET_BACKGROUNDS.find((p) => p.id === previewBgId) ?? PRESET_BACKGROUNDS[0];

  useEffect(() => {
    if (!themes.some((t) => t.id === selectedThemeId) && themes[0]) {
      setSelectedThemeId(themes[0].id);
    }
  }, [themes, selectedThemeId]);

  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el) return;
    const update = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setScale(Math.min(r.width / VIRTUAL_WIDTH, r.height / VIRTUAL_HEIGHT));
      }
    };
    update();
    const obs = new ResizeObserver(update);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  if (!activeTheme) return null;

  const patchTheme = (patch: Partial<LyricTheme>) => {
    void saveTheme({ ...activeTheme, ...patch });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setActiveMode('show')}
            className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 hover:bg-zinc-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Show
          </button>
          <div>
            <h2 className="text-sm font-bold text-zinc-100">Lyric Theme Designer</h2>
            <p className="text-[11px] text-zinc-500">
              Changes save automatically and scale identically onto your 16:9 church projector.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-500">Preview BG:</span>
          <select
            value={previewBgId}
            onChange={(e) => setPreviewBgId(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 outline-none"
          >
            {PRESET_BACKGROUNDS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Theme List */}
        <div className="flex w-56 shrink-0 flex-col border-r border-zinc-800 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Themes
            </span>
            <button
              type="button"
              onClick={() =>
                void createTheme(activeTheme).then((t) => {
                  setSelectedThemeId(t.id);
                  pushToast(`Created theme "${t.name}"`, 'success', 2000);
                })
              }
              className="inline-flex items-center gap-1 rounded bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200 hover:bg-amber-500 hover:text-zinc-950"
            >
              <Plus className="h-3 w-3" /> New
            </button>
          </div>
          <div className="flex-1 space-y-1 overflow-y-auto">
            {themes.map((t) => (
              <div
                key={t.id}
                onClick={() => setSelectedThemeId(t.id)}
                className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition ${
                  t.id === activeTheme.id
                    ? 'bg-amber-500/20 font-semibold text-amber-200 ring-1 ring-amber-500/40'
                    : 'text-zinc-300 hover:bg-zinc-900'
                }`}
              >
                <span className="truncate">{t.name}</span>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void createTheme(t).then((copy) => setSelectedThemeId(copy.id));
                    }}
                    className="rounded p-0.5 text-zinc-400 hover:text-zinc-100"
                    title="Duplicate"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  {themes.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void deleteTheme(t.id);
                      }}
                      className="rounded p-0.5 text-zinc-400 hover:text-rose-400"
                      title="Delete"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Center: Live 1920x1080 Preview */}
        <div className="flex flex-1 items-center justify-center bg-zinc-900/40 p-6">
          <div
            ref={previewWrapRef}
            className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-2xl border border-zinc-800 shadow-2xl"
          >
            <div
              className="absolute top-1/2 left-1/2 overflow-hidden"
              style={{
                width: `${VIRTUAL_WIDTH}px`,
                height: `${VIRTUAL_HEIGHT}px`,
                transform: `translate(-50%, -50%) scale(${scale})`,
                background: previewBg.cssGradient,
              }}
            >
              <LyricSlideView text={SAMPLE_LYRIC} theme={activeTheme} />
            </div>
          </div>
        </div>

        {/* Right: Style Inspector */}
        <div className="w-76 shrink-0 space-y-4 overflow-y-auto border-l border-zinc-800 p-4 text-xs">
          <div>
            <label className="mb-1 block text-zinc-400">Theme Name</label>
            <input
              value={activeTheme.name}
              onChange={(e) => patchTheme({ name: e.target.value })}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-zinc-100 outline-none focus:border-amber-500/60"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-zinc-400">Font Family</label>
              <select
                value={activeTheme.fontFamily}
                onChange={(e) => patchTheme({ fontFamily: e.target.value as FontFamilyKey })}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
              >
                <option value="Montserrat">Montserrat</option>
                <option value="Inter">Inter</option>
                <option value="Oswald">Oswald</option>
                <option value="Merriweather">Merriweather</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-zinc-400">Weight</label>
              <select
                value={activeTheme.fontWeight}
                onChange={(e) =>
                  patchTheme({ fontWeight: Number(e.target.value) as LyricTheme['fontWeight'] })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
              >
                <option value={400}>Regular (400)</option>
                <option value={500}>Medium (500)</option>
                <option value={600}>SemiBold (600)</option>
                <option value={700}>Bold (700)</option>
                <option value={800}>ExtraBold (800)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-zinc-400">
              <span>Font Size (1080p px)</span>
              <span className="font-mono text-zinc-200">{activeTheme.fontSize}px</span>
            </div>
            <input
              type="range"
              min={36}
              max={130}
              value={activeTheme.fontSize}
              onChange={(e) => patchTheme({ fontSize: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-zinc-400">Text Color</label>
              <input
                type="color"
                value={activeTheme.textColor}
                onChange={(e) => patchTheme({ textColor: e.target.value })}
                className="h-8 w-full cursor-pointer rounded border border-zinc-800 bg-zinc-900 p-0.5"
              />
            </div>
            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2">
                <span className="text-zinc-300">ALL CAPS</span>
                <input
                  type="checkbox"
                  checked={activeTheme.uppercase}
                  onChange={(e) => patchTheme({ uppercase: e.target.checked })}
                  className="accent-amber-400"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-zinc-400">Horizontal Align</label>
              <select
                value={activeTheme.textAlign}
                onChange={(e) =>
                  patchTheme({ textAlign: e.target.value as LyricTheme['textAlign'] })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
              >
                <option value="left">Left</option>
                <option value="center">Center</option>
                <option value="right">Right</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-zinc-400">Vertical Position</label>
              <select
                value={activeTheme.verticalAlign}
                onChange={(e) =>
                  patchTheme({ verticalAlign: e.target.value as LyricTheme['verticalAlign'] })
                }
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
              >
                <option value="top">Top</option>
                <option value="middle">Center</option>
                <option value="bottom">Lower Third</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-zinc-400">
              <span>Line Height</span>
              <span className="font-mono text-zinc-200">{activeTheme.lineHeight.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={1.8}
              step={0.05}
              value={activeTheme.lineHeight}
              onChange={(e) => patchTheme({ lineHeight: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          {/* Readability Scrim */}
          <div className="space-y-2 border-t border-zinc-800 pt-3">
            <label className="flex cursor-pointer items-center justify-between font-semibold text-zinc-300">
              <span>Background Scrim (Readability)</span>
              <input
                type="checkbox"
                checked={activeTheme.scrimEnabled}
                onChange={(e) => patchTheme({ scrimEnabled: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            {activeTheme.scrimEnabled && (
              <>
                <select
                  value={activeTheme.scrimStyle}
                  onChange={(e) =>
                    patchTheme({ scrimStyle: e.target.value as LyricTheme['scrimStyle'] })
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-zinc-100 outline-none"
                >
                  <option value="full">Full-Screen Soft Dim</option>
                  <option value="bottom-gradient">Lower-Third Gradient</option>
                  <option value="pill">Rounded Pill Behind Text</option>
                </select>
                <div>
                  <div className="mb-1 flex justify-between text-zinc-400">
                    <span>Scrim Opacity</span>
                    <span className="font-mono">{Math.round(activeTheme.scrimOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.95}
                    step={0.05}
                    value={activeTheme.scrimOpacity}
                    onChange={(e) => patchTheme({ scrimOpacity: Number(e.target.value) })}
                    className="w-full accent-amber-400"
                  />
                </div>
              </>
            )}
          </div>

          {/* Shadow & Outline */}
          <div className="space-y-2 border-t border-zinc-800 pt-3">
            <label className="flex cursor-pointer items-center justify-between font-semibold text-zinc-300">
              <span>Drop Shadow</span>
              <input
                type="checkbox"
                checked={activeTheme.shadowEnabled}
                onChange={(e) => patchTheme({ shadowEnabled: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between font-semibold text-zinc-300">
              <span>Text Outline Stroke</span>
              <input
                type="checkbox"
                checked={activeTheme.strokeEnabled}
                onChange={(e) => patchTheme({ strokeEnabled: e.target.checked })}
                className="accent-amber-400"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
