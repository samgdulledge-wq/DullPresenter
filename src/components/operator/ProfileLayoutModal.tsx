import {
  Check,
  Copy,
  Eye,
  EyeOff,
  FolderCheck,
  Layout,
  LayoutGrid,
  Minus,
  PanelLeft,
  PanelRight,
  Pencil,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useToastStore } from '../../store/useToastStore';
import type {
  PanelSide,
  ProfileAvatarColor,
  SlideZoomLevel,
  StagePanelVisibility,
} from '../../types/models';
import {
  getActiveUserProfile,
  getNormalizedProfiles,
  LAYOUT_PRESETS,
  PROFILE_AVATAR_STYLES,
  type LayoutPresetId,
} from '../../utils/userProfiles';

interface ProfileLayoutModalProps {
  open: boolean;
  onClose: () => void;
}

const AVATAR_COLORS: ProfileAvatarColor[] = ['amber', 'sky', 'emerald', 'violet', 'rose'];

export function ProfileLayoutModal({ open, onClose }: ProfileLayoutModalProps) {
  const settings = useLibraryStore((s) => s.settings);
  const switchUserProfile = useLibraryStore((s) => s.switchUserProfile);
  const createUserProfile = useLibraryStore((s) => s.createUserProfile);
  const duplicateUserProfile = useLibraryStore((s) => s.duplicateUserProfile);
  const renameUserProfile = useLibraryStore((s) => s.renameUserProfile);
  const deleteUserProfile = useLibraryStore((s) => s.deleteUserProfile);
  const updateActiveProfileLayout = useLibraryStore((s) => s.updateActiveProfileLayout);
  const applyLayoutPresetToActiveProfile = useLibraryStore(
    (s) => s.applyLayoutPresetToActiveProfile,
  );
  const resetActiveProfileLayout = useLibraryStore((s) => s.resetActiveProfileLayout);
  const pushToast = useToastStore((s) => s.push);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<ProfileAvatarColor>('sky');
  const [newPreset, setNewPreset] = useState<LayoutPresetId>('standard');

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameColor, setRenameColor] = useState<ProfileAvatarColor>('amber');

  if (!open) return null;

  const profiles = getNormalizedProfiles(settings);
  const activeProfile = getActiveUserProfile(settings);
  const layout = activeProfile.layout;

  const handleCreate = async () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created = await createUserProfile(trimmed, newPreset, newColor);
    setCreating(false);
    setNewName('');
    pushToast(`Created & switched to profile "${created.name}"`, 'success', 2400);
  };

  const handleRenameSave = async () => {
    if (!renamingId || !renameDraft.trim()) {
      setRenamingId(null);
      return;
    }
    await renameUserProfile(renamingId, renameDraft.trim(), renameColor);
    setRenamingId(null);
    pushToast(`Updated profile "${renameDraft.trim()}"`, 'success', 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold text-zinc-100">
              User Profiles &amp; Customisable Presenter View
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[80vh] space-y-4 overflow-y-auto p-5 text-xs">
          {/* Shared Files Reassurance */}
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-[11px] text-emerald-200">
            <FolderCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <div>
              <strong className="text-emerald-100">Shared Church Library:</strong> Every user
              profile saves its own Presenter View layout (panel visibility, sizes, Stage Display
              mode, and slide zoom) while keeping all songs, notices, PowerPoint decks, services,
              themes, and media files visible across every user.
            </div>
          </div>

          {/* Section 1: User Profiles */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-zinc-200">
                <User className="h-4 w-4 text-amber-400" />
                <span>Operator Profiles ({profiles.length})</span>
              </div>
              {!creating && (
                <button
                  type="button"
                  onClick={() => {
                    setCreating(true);
                    setNewName('');
                    setNewColor(AVATAR_COLORS[profiles.length % AVATAR_COLORS.length]);
                    setNewPreset('standard');
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" /> New Profile
                </button>
              )}
            </div>

            {creating && (
              <div className="mb-3 space-y-2.5 rounded-xl border border-amber-500/40 bg-zinc-950 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    autoFocus
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void handleCreate();
                      if (e.key === 'Escape') setCreating(false);
                    }}
                    placeholder="Profile name (e.g. Sam, Worship Team, Youth)..."
                    className="min-w-44 flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100 outline-none focus:border-amber-500"
                  />
                  <div className="flex items-center gap-1">
                    {AVATAR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewColor(c)}
                        className={`h-5 w-5 rounded-full ${PROFILE_AVATAR_STYLES[c].dot} ${
                          newColor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-950' : 'opacity-65 hover:opacity-100'
                        }`}
                        title={`Colour: ${c}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-zinc-400">Starting Layout:</span>
                    <select
                      value={newPreset}
                      onChange={(e) => setNewPreset(e.target.value as LayoutPresetId)}
                      className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-[11px] text-zinc-200 outline-none"
                    >
                      {LAYOUT_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCreating(false)}
                      className="rounded-md px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!newName.trim()}
                      onClick={() => void handleCreate()}
                      className="rounded-md bg-amber-500 px-3 py-1 text-[11px] font-bold text-zinc-950 hover:bg-amber-400 disabled:opacity-40"
                    >
                      Create Profile
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {profiles.map((profile) => {
                const isActive = profile.id === activeProfile.id;
                const style = PROFILE_AVATAR_STYLES[profile.avatarColor] ?? PROFILE_AVATAR_STYLES.amber;
                const isRenaming = renamingId === profile.id;

                return (
                  <div
                    key={profile.id}
                    onClick={() => {
                      if (!isRenaming && !isActive) {
                        void switchUserProfile(profile.id);
                        pushToast(`Switched to "${profile.name}" layout`, 'info', 2000);
                      }
                    }}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                      isActive
                        ? `border-amber-500/60 bg-amber-500/10 ring-1 ${style.ring}`
                        : 'cursor-pointer border-zinc-800 bg-zinc-950/70 hover:border-zinc-700'
                    }`}
                  >
                    {isRenaming ? (
                      <div
                        className="flex flex-1 flex-wrap items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void handleRenameSave();
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          className="min-w-24 flex-1 rounded border border-amber-500/60 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-100 outline-none"
                        />
                        <div className="flex items-center gap-1">
                          {AVATAR_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setRenameColor(c)}
                              className={`h-3.5 w-3.5 rounded-full ${PROFILE_AVATAR_STYLES[c].dot} ${
                                renameColor === c ? 'ring-2 ring-white' : 'opacity-60'
                              }`}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRenameSave()}
                          className="rounded bg-amber-500 p-1 text-zinc-950 hover:bg-amber-400"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          className="rounded p-1 text-zinc-400 hover:text-zinc-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className={`h-3 w-3 shrink-0 rounded-full ${style.dot}`} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-zinc-100">
                                {profile.name}
                              </span>
                              {isActive && (
                                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[9px] font-bold uppercase text-amber-300">
                                  Active
                                </span>
                              )}
                            </div>
                            <div className="truncate text-[10px] text-zinc-500">
                              Stage: {profile.layout.stagePanelMode} • Deck:{' '}
                              {profile.layout.controlDeckSide} • Zoom:{' '}
                              {profile.layout.slideZoom.toUpperCase()}
                            </div>
                          </div>
                        </div>

                        <div
                          className="flex shrink-0 items-center gap-0.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(profile.id);
                              setRenameDraft(profile.name);
                              setRenameColor(profile.avatarColor);
                            }}
                            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                            title="Rename profile"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void duplicateUserProfile(profile.id).then((dup) => {
                                if (dup) pushToast(`Duplicated "${dup.name}"`, 'success', 2000);
                              });
                            }}
                            className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-sky-300"
                            title="Duplicate profile"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                          {profiles.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Delete profile "${profile.name}"? Your church files are NOT deleted.`)) {
                                  void deleteUserProfile(profile.id);
                                }
                              }}
                              className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                              title="Delete profile"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 2: Quick Layout Presets */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-zinc-200">
                <Layout className="h-4 w-4 text-sky-400" />
                <span>Quick Layout Presets for &ldquo;{activeProfile.name}&rdquo;</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void resetActiveProfileLayout();
                  pushToast(`Reset "${activeProfile.name}" layout to default`, 'info', 2000);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-[10px] font-medium text-zinc-300 hover:bg-zinc-700"
              >
                <RotateCcw className="h-3 w-3" /> Reset Default
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {LAYOUT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    void applyLayoutPresetToActiveProfile(preset.id);
                    pushToast(`Applied "${preset.name}" to ${activeProfile.name}`, 'success', 2000);
                  }}
                  className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-2.5 text-left transition hover:border-amber-500/50 hover:bg-zinc-900"
                >
                  <div className="font-semibold text-zinc-100">{preset.name}</div>
                  <div className="mt-0.5 text-[10px] text-zinc-400">{preset.description}</div>
                </button>
              ))}
            </div>
          </section>

          {/* Section 3: Fine-Grained Presenter Layout Customisation */}
          <section className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
            <div className="mb-3 flex items-center gap-2 font-semibold text-zinc-200">
              <Sliders className="h-4 w-4 text-violet-400" />
              <span>Customise Panels, Stage Info &amp; Sizing</span>
            </div>

            <div className="space-y-3">
              {/* Stage Display Information Mode */}
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-zinc-200">Stage Display Information</div>
                    <div className="text-[10px] text-zinc-500">
                      Minimise to a compact bar or completely remove Stage Display info from Presenter View.
                    </div>
                  </div>
                  <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-900 p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'full', label: 'Full', icon: Eye },
                        { id: 'minimised', label: 'Minimised', icon: Minus },
                        { id: 'hidden', label: 'Removed', icon: EyeOff },
                      ] as { id: StagePanelVisibility; label: string; icon: typeof Eye }[]
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = layout.stagePanelMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => void updateActiveProfileLayout({ stagePanelMode: opt.id })}
                          className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                            active
                              ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-500/50'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <Icon className="h-3 w-3" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {layout.stagePanelMode === 'full' && (
                  <div className="mt-2 flex flex-wrap gap-4 border-t border-zinc-800/80 pt-2 text-[11px]">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-300">
                      <input
                        type="checkbox"
                        checked={layout.showStageTimer}
                        onChange={(e) =>
                          void updateActiveProfileLayout({ showStageTimer: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-amber-400"
                      />
                      Show Stage Timer Card
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-zinc-300">
                      <input
                        type="checkbox"
                        checked={layout.showStageAlert}
                        onChange={(e) =>
                          void updateActiveProfileLayout({ showStageAlert: e.target.checked })
                        }
                        className="h-3.5 w-3.5 accent-amber-400"
                      />
                      Show Stage-Only Alert Box
                    </label>
                  </div>
                )}
              </div>

              {/* Panel Visibility & Side Placement */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-2">
                  <div className="font-semibold text-zinc-200">Visible Workspace Panels</div>
                  <label className="flex cursor-pointer items-center justify-between text-zinc-300">
                    <span>Library &amp; Service Order Sidebar</span>
                    <input
                      type="checkbox"
                      checked={layout.showLeftSidebar}
                      onChange={(e) =>
                        void updateActiveProfileLayout({ showLeftSidebar: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-amber-400"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-zinc-300">
                    <span>Bottom Media Bin Strip</span>
                    <input
                      type="checkbox"
                      checked={layout.showMediaBin}
                      onChange={(e) =>
                        void updateActiveProfileLayout({ showMediaBin: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-amber-400"
                    />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between text-zinc-300">
                    <span>Live Audience Control Deck</span>
                    <input
                      type="checkbox"
                      checked={layout.showRightDeck}
                      onChange={(e) =>
                        void updateActiveProfileLayout({ showRightDeck: e.target.checked })
                      }
                      className="h-3.5 w-3.5 accent-amber-400"
                    />
                  </label>
                </div>

                <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-2.5">
                  <div>
                    <div className="mb-1 font-semibold text-zinc-200">Control Deck Position</div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'right', label: 'Right (Standard)', icon: PanelRight },
                          { id: 'left', label: 'Left (Swapped)', icon: PanelLeft },
                        ] as { id: PanelSide; label: string; icon: typeof PanelRight }[]
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const active = layout.controlDeckSide === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              void updateActiveProfileLayout({ controlDeckSide: opt.id })
                            }
                            className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold transition ${
                              active
                                ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-500/50'
                                : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <Icon className="h-3 w-3" />
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-zinc-300">Default Event View</span>
                    <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() =>
                          void updateActiveProfileLayout({ eventViewMode: 'continuous' })
                        }
                        className={`rounded px-2 py-0.5 font-semibold ${
                          layout.eventViewMode === 'continuous'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'text-zinc-400'
                        }`}
                      >
                        Full Event
                      </button>
                      <button
                        type="button"
                        onClick={() => void updateActiveProfileLayout({ eventViewMode: 'focused' })}
                        className={`rounded px-2 py-0.5 font-semibold ${
                          layout.eventViewMode === 'focused'
                            ? 'bg-amber-500/20 text-amber-200'
                            : 'text-zinc-400'
                        }`}
                      >
                        Focused Cue
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-300">
                      <LayoutGrid className="h-3 w-3 text-zinc-400" /> Slide Card Size
                    </span>
                    <div className="inline-flex rounded-md border border-zinc-800 bg-zinc-900 p-0.5 text-[10px]">
                      {(['sm', 'md', 'lg'] as SlideZoomLevel[]).map((z) => (
                        <button
                          key={z}
                          type="button"
                          onClick={() => void updateActiveProfileLayout({ slideZoom: z })}
                          className={`rounded px-2 py-0.5 font-bold uppercase ${
                            layout.slideZoom === z
                              ? 'bg-zinc-700 text-amber-300'
                              : 'text-zinc-500 hover:text-zinc-200'
                          }`}
                        >
                          {z === 'sm' ? 'S' : z === 'md' ? 'M' : 'L'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Panel Size Sliders (also resizable directly by dragging dividers!) */}
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 sm:grid-cols-3">
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-zinc-400">
                    <span>Library Sidebar Width</span>
                    <span className="font-mono text-zinc-200">{layout.leftSidebarWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={210}
                    max={420}
                    step={4}
                    value={layout.leftSidebarWidth}
                    onChange={(e) =>
                      void updateActiveProfileLayout({ leftSidebarWidth: Number(e.target.value) })
                    }
                    className="w-full cursor-pointer accent-amber-400"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-zinc-400">
                    <span>Control Deck Width</span>
                    <span className="font-mono text-zinc-200">{layout.rightDeckWidth}px</span>
                  </div>
                  <input
                    type="range"
                    min={250}
                    max={420}
                    step={4}
                    value={layout.rightDeckWidth}
                    onChange={(e) =>
                      void updateActiveProfileLayout({ rightDeckWidth: Number(e.target.value) })
                    }
                    className="w-full cursor-pointer accent-amber-400"
                  />
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-[10px] text-zinc-400">
                    <span>Media Bin Height</span>
                    <span className="font-mono text-zinc-200">{layout.mediaBinHeight}px</span>
                  </div>
                  <input
                    type="range"
                    min={96}
                    max={240}
                    step={4}
                    value={layout.mediaBinHeight}
                    onChange={(e) =>
                      void updateActiveProfileLayout({ mediaBinHeight: Number(e.target.value) })
                    }
                    className="w-full cursor-pointer accent-amber-400"
                  />
                </div>
              </div>
              <p className="text-[10px] text-zinc-500">
                Tip: You can also drag the subtle borders between panels directly in Show Mode to
                resize your Presenter View — changes save automatically to{' '}
                <strong className="text-zinc-300">{activeProfile.name}</strong>.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
