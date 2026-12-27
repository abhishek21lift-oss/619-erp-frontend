'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, Clock, Star, Loader2, Check, PlusCircle, Mic, ChevronDown, Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useSearchFieldFocus } from '@/lib/search-field-focus';
import { useVoiceSearch } from '@/hooks/useVoiceSearch';
import { api } from '@/lib/api';
import { useToast } from '@/lib/toast';
import { cn } from '@/components/ui/cn';
import type { ExerciseMeta, LibraryExercise } from '@/lib/api';
import { useVirtualList } from '@/components/pt-os/exercise-library/useExerciseLibrary';

export interface PickedExercise {
  id: string;
  name: string;
  prescription_mode_primary?: string | null;
  prescription_mode_allowed?: string[];
}


/**
 * The picker's contents, with no shell of its own.
 *
 * Split out because the same search, filters, virtualised library and batch
 * footer are needed in two places with completely different framing: the
 * dialog three callers still open, and the full page the programme builder
 * navigates to. Duplicating four hundred lines to change the frame around them
 * would guarantee the two drift.
 *
 * It renders a fragment on purpose — the caller owns the surface, the padding
 * and the heading, because those are exactly what differ between a modal and
 * a page.
 */
export interface ExercisePickerPanelProps {
  /**
   * Whether this panel is live: the dialog is open, or the page is mounted.
   *
   * Gates the fetch and the document-level key listener, and clears the batch
   * when it goes false — a closed dialog must not keep loading the library or
   * answering arrow keys behind whatever is now on top of it.
   */
  live: boolean;
  /** Dismiss. The dialog closes; the page goes back to the builder. */
  onClose: () => void;
  onSelect: (exercise: PickedExercise) => void;
  /** Exercise names this client has logged recently — quick-pick chips. */
  recentNames?: string[];
  /**
   * Exercise ids already in the programme for this day. They stay visible but
   * are marked and cannot be added twice — hiding them would make a trainer
   * wonder why a movement they know exists has vanished from search.
   */
  existingIds?: string[];
  /**
   * Offer "Custom" — log a movement by name that is not in the library.
   *
   * Opt-in rather than on by default, because whether it works depends
   * entirely on what the caller does with it. A logged session can hold one:
   * workout_session_exercises.exercise_id is nullable and exercise_name is
   * NOT NULL, so the row carries the name itself. A programme cannot:
   * workout_plan_exercises stores only a reference to the library and has no
   * name column to put it in, so a custom pick there would be accepted by the
   * dialog and then silently dropped. Offering it in a place that cannot keep
   * it is worse than not offering it.
   */
  allowCustom?: boolean;
  /**
   * Offer to author the typed name as a real library exercise.
   *
   * Unlike `allowCustom`, which only carries a name into the row, this asks
   * the caller to navigate to the exercise editor and come back with a
   * library id. Only the builder passes it: a programme row has nowhere to
   * put a name, so the id has to exist before it can be attached.
   */
  onCreateExercise?: (name: string) => void;
  /**
   * Collect a batch instead of adding one and closing.
   *
   * Opt-in, because the three other callers genuinely want one-at-a-time:
   * a logged session, a template row and a plan detail row each add a single
   * movement and then need the caller's own follow-up UI. Only the programme
   * builder is a "sit down and lay out the day" screen, and there the
   * add-one-then-reopen loop meant opening this dialog once per exercise —
   * search state, filters and scroll position thrown away each time.
   *
   * `onSelectMany` is required when this is on; `onSelect` is then unused.
   */
  multiple?: boolean;
  /**
   * Receives the batch. In batch mode the panel does NOT dismiss itself after
   * calling this — the caller does.
   *
   * That is deliberate, and it is the difference between a dialog and a page.
   * Adding a batch is N sequential requests; if the panel closed itself the
   * moment the button was pressed, the caller's own failure handling would be
   * running against a screen the trainer had already left, and a batch that
   * failed entirely would vanish with nothing to retry. So the caller keeps
   * the surface until it knows the writes landed, and reports `busy` while
   * they are in flight.
   */
  onSelectMany?: (exercises: PickedExercise[]) => void;
  /**
   * The caller is writing the batch right now: disable the commit, say so.
   * Ignored outside batch mode.
   */
  busy?: boolean;
  /**
   * Offer a microphone in the search box — speak the movement instead of
   * typing it.
   *
   * Opt-in for the same reason `multiple` is. This earns its place on the
   * full-page builder, where a trainer is laying out a day with a phone in
   * one hand and is often standing on a gym floor rather than sitting at a
   * keyboard. The three dialog callers add one exercise mid-task from a
   * surface that is already small; another control in their search row buys
   * them nothing, and a mic that appears in four places is four places to
   * ask for permission.
   *
   * Feeds the SAME `search` state typing does, so there is one filter path,
   * one debounce and one request — voice sets the field and the existing
   * pipeline takes it from there.
   */
  voiceSearch?: boolean;
}


const PAGE_SIZE = 60;
// Option B cards: 64px tall with an 8px gap; the virtualiser steps by 72.
const ROW_HEIGHT = 72;
const ROW_CARD_HEIGHT = 64;
// The scrolling list's height. Raised from 360 with batch mode: picking six
// movements through a six-row window means scrolling the library more than
// reading it, and the whole point of collecting a batch is seeing enough of
// the library at once to build a day from it.
const VIEWPORT = 440;

/**
 * The Workout Builder's exercise picker, over the same library the Exercise
 * Library page serves — one API, one ranking, one set of filters.
 *
 * Opens on the trainer's own recently-programmed exercises, because the
 * overwhelmingly common action is reaching for something you already use.
 * Arrow keys and Enter work throughout, so a whole day can be programmed
 * without the mouse.
 *
 * Sizing note (unchanged from the original): globals.css sets
 * `html { font-size: 14px }`, so padding-derived heights land short of a thumb
 * target. The chips and Cancel button keep explicit 44px heights — this sheet
 * opens on a phone, mid-session, where a 24px chip is unhittable.
 */
export function ExercisePickerPanel({
  live, onClose, onSelect, recentNames = [], existingIds = [], allowCustom = false,
  onCreateExercise, multiple = false, onSelectMany, busy = false, voiceSearch = false,
}: ExercisePickerPanelProps) {
  const { toast } = useToast();
  const searchRef = useRef<HTMLInputElement>(null);
  // `autoFocus` put the caret here and left the phone keyboard down —
  // WebKit wants the focus call inside the tap that opened the dialog, and
  // a layout effect is the closest a child of a parent-owned `live` can get.
  useSearchFieldFocus(live, searchRef);

  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('');
  const [equipment, setEquipment] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [openMenu, setOpenMenu] = useState<'region' | 'equipment' | null>(null);
  const [meta, setMeta] = useState<ExerciseMeta | null>(null);
  const [exercises, setExercises] = useState<LibraryExercise[]>([]);
  const [recent, setRecent] = useState<LibraryExercise[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);

  const reqId = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  const existing = useMemo(() => new Set(existingIds), [existingIds]);

  /**
   * Voice search writes into the SAME `search` state the keyboard does.
   *
   * That is the whole integration: no second query, no second debounce, no
   * second request path. The transcript lands in the field, the existing
   * effect below debounces it and calls the existing loader, and everything
   * downstream — filters, the virtualised list, the custom-name row, Enter to
   * pick — cannot tell the difference between a spoken word and a typed one.
   */
  const voice = useVoiceSearch({
    onResult: useCallback((transcript: string) => {
      setSearch(transcript);
      // The highlight belongs on the first result of the NEW query; leaving it
      // where the previous search left it means Enter picks something the
      // trainer never saw.
      setActive(0);
    }, []),
  });

  // A dialog that closes, or a page that unmounts, must not leave the mic
  // live behind it.
  const voiceStop = voice.stop;
  const voiceListening = voice.listening;
  useEffect(() => {
    if (!live && voiceListening) voiceStop();
  }, [live, voiceListening, voiceStop]);

  useEffect(() => {
    if (!live) return;
    api.exercises.meta().then(setMeta).catch(() => { /* filters degrade, list still works */ });
    api.exercises.recent(10).then((r) => setRecent(r.exercises)).catch(() => setRecent([]));
  }, [live]);

  useEffect(() => {
    if (!live) {
      setSearch(''); setRegion(''); setEquipment('');
      setFavoritesOnly(false); setActive(0); setOpenMenu(null);
    }
  }, [live]);

  // The dropdown is a popover, not a modal: a tap anywhere else dismisses it.
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (!filterRef.current?.contains(e.target as Node)) setOpenMenu(null);
    };
    // Escape closes the menu first. Capture on window so a surrounding dialog
    // does not also close on the same press.
    const onEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpenMenu(null);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onEsc, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onEsc, true);
    };
  }, [openMenu]);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await api.exercises.list({
        limit: PAGE_SIZE,
        ...(search.trim() ? { q: search.trim() } : {}),
        ...(region ? { body_group: region } : {}),
        ...(equipment ? { equipment } : {}),
        ...(favoritesOnly ? { favorites_only: 'true' } : {}),
      });
      if (id === reqId.current) { setExercises(res.exercises); setActive(0); }
    } catch {
      if (id === reqId.current) {
        setExercises([]);
        toast.error('Failed to load exercises');
      }
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [search, region, equipment, favoritesOnly, toast]);

  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => { void load(); }, 220);
    return () => clearTimeout(t);
  }, [live, load]);

  /**
   * The batch, in the order it was built.
   *
   * An array rather than a Set: the order exercises are added in IS the order
   * of the day, and a trainer picking Squat then Bench then Row means that
   * sequence. A Set would preserve insertion order in practice but says
   * nothing about intending to.
   */
  const [selected, setSelected] = useState<PickedExercise[]>([]);
  const selectedIds = useMemo(() => new Set(selected.map((e) => e.id)), [selected]);

  // Dropped whenever the dialog closes, so reopening never resurrects a batch
  // the trainer walked away from — that would silently add exercises they
  // chose in a different context, possibly for a different day.
  useEffect(() => { if (!live) setSelected([]); }, [live]);

  const toPicked = (ex: LibraryExercise): PickedExercise => ({
    id: ex.id,
    name: ex.name,
    prescription_mode_primary: ex.prescription_mode_primary,
    prescription_mode_allowed: ex.prescription_mode_allowed,
  });

  const pick = useCallback((ex: LibraryExercise) => {
    if (existing.has(ex.id)) return;

    if (multiple) {
      // Toggle and stay open. markUsed is deliberately NOT fired here — it is
      // a usage statistic, and a movement that was selected and then
      // deselected was never used.
      setSelected((prev) => prev.some((e) => e.id === ex.id)
        ? prev.filter((e) => e.id !== ex.id)
        : [...prev, toPicked(ex)]);
      return;
    }

    onSelect(toPicked(ex));
    // Feeds "recently used" for this trainer. Fire-and-forget: failing to
    // record a usage stat must never block adding the exercise.
    void api.exercises.markUsed(ex.id).catch(() => {});
    onClose();
  }, [existing, multiple, onSelect, onClose]);

  /**
   * Commit the batch.
   *
   * Hands the selection to the caller and stops there — see `onSelectMany`
   * for why dismissal is the caller's, not ours.
   */
  const addSelected = useCallback(() => {
    if (selected.length === 0 || busy) return;
    onSelectMany?.(selected);
    for (const e of selected) {
      if (e.id) void api.exercises.markUsed(e.id).catch(() => {});
    }
  }, [selected, busy, onSelectMany]);

  /**
   * The typed name, as it would be stored.
   *
   * Trimmed and capped at the 255 the column and the request schema both
   * enforce — better to clip here than to have the save rejected after the
   * trainer has already moved on.
   */
  const customName = search.trim().replace(/\s+/g, ' ').slice(0, 255);

  const addCustom = useCallback(() => {
    if (!customName) { searchRef.current?.focus(); return; }
    // Empty id is the signal for "not from the library" — the same shape the
    // recent-name chips already emit, and what the caller turns into a null
    // exercise_id.
    onSelect({ id: '', name: customName });
    onClose();
  }, [customName, onSelect, onClose]);

  /**
   * The mic is offered only where it can work.
   *
   * A browser with no recognizer (Firefox, older WebKit) gets no button at
   * all rather than one that explains itself after being pressed — an
   * affordance that cannot do its job is worse than its absence. Permission
   * being denied is different: the button stays, because the fix is in the
   * user's own browser settings and they may well grant it and retry.
   */
  const showVoice = voiceSearch && voice.supported;
  const voiceNote = voice.error || (voice.listening ? 'Listening… say an exercise name.' : '');

  const showRecentChips = !multiple && !search && !region && !equipment && !favoritesOnly && recentNames.length > 0;
  const showRecentList  = !search && !region && !equipment && !favoritesOnly && recent.length > 0;
  const rows = showRecentList ? recent : exercises;
  // The name is only offered for authoring when the library does not already
  // hold it verbatim — otherwise "Create Bench Press" sits under Bench Press.
  const exactMatch = customName
    ? rows.some((ex) => ex.name.trim().toLowerCase() === customName.toLowerCase())
    : false;
  const showCreate = Boolean(onCreateExercise && customName && !exactMatch);

  const hasFilters = Boolean(region || equipment || favoritesOnly);
  const searching = Boolean(search.trim());
  const sectionTitle = searching
    ? 'Search results'
    : hasFilters
      ? 'Matching exercises'
      : showRecentList
        ? 'You programme often'
        : 'All exercises';
  const sectionHint = searching || hasFilters ? `${rows.length} found` : 'Tap + to add';

  const clearFilters = () => {
    setSearch(''); setRegion(''); setEquipment('');
    setFavoritesOnly(false); setOpenMenu(null); setActive(0);
  };

  const virtual = useVirtualList(rows, ROW_HEIGHT, VIEWPORT);

  // The keydown handler must always read the CURRENT rows/active/customName,
  // but re-attaching the document listener on every one of those changes
  // leaves a window (between the render committing and the effect flushing)
  // where the still-attached listener holds stale state. A real user pressing
  // Enter in that window — or a test firing Enter the moment the rows render —
  // lands on the old handler and the pick silently never happens. The ref
  // pattern attaches the listener once per open and delegates to the latest
  // handler, which the render phase updates synchronously, so the listener
  // can never outlive the state it reads.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && openMenu) {
      e.preventDefault();
      setOpenMenu(null);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, rows.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      // Cmd/Ctrl+Enter commits the batch. Without it, batch mode is the one
      // path with no keyboard way to finish: plain Enter toggles a row, and
      // reaching the Add button means tabbing past every visible result.
      if (multiple && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        addSelected();
        return;
      }
      const target = rows[active];
      if (target) { e.preventDefault(); pick(target); }
      // Nothing in the library matched what was typed, so Enter means "use
      // it anyway" rather than doing nothing at the end of a search.
      else if (allowCustom && customName) { e.preventDefault(); addCustom(); }
    }
  };

  useEffect(() => {
    if (!live) return;
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [live]);

  // Keep the highlighted row in view when arrowing beyond the visible window.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const top = active * ROW_HEIGHT;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW_HEIGHT > el.scrollTop + VIEWPORT) el.scrollTop = top + ROW_HEIGHT - VIEWPORT;
  }, [active]);

  const regionOptions = useMemo(() => {
    if (meta?.body_groups?.length) {
      return meta.body_groups.map((g) => ({ value: g.slug, label: g.name || g.slug }));
    }
    return Object.keys(meta?.muscles_by_region || {}).map((r) => ({ value: r, label: r }));
  }, [meta]);

  /**
   * The equipment filter options.
   *
   * Read defensively for the same reason as `regionOptions`: the old chip row
   * tested `meta && meta.equipment.length`, guarding the object and not the
   * field. /api/exercises/meta answering without `equipment` — an older
   * deployment, a partial response, a proxy trimming the body — then threw on
   * `.length` during render, and a throw in render takes the whole /pt-os
   * segment to its error boundary. The trainer sees "Something went wrong"
   * where they wanted a list of exercises, over a filter row that is decoration.
   */
  const equipmentFilters = useMemo(
    () => (meta?.equipment ?? []).map((q) => ({ value: q.slug, label: q.name || q.slug })),
    [meta],
  );

  const regionLabel = regionOptions.find((o) => o.value === region)?.label || region || 'Body part';
  const equipmentLabel = equipmentFilters.find((o) => o.value === equipment)?.label || equipment || 'Equipment';
  const menuOptions = openMenu === 'region'
    ? [{ value: '', label: 'All body parts' }, ...regionOptions]
    : [{ value: '', label: 'All equipment' }, ...equipmentFilters];

  return (
    <>
        <div
          className="rounded-[20px] border p-[10px]"
          style={{
            background: 'var(--bg-elevated)',
            borderColor: 'var(--border)',
            boxShadow: '0 1px 2px rgb(var(--rgb-gray-950) / 0.03), 0 16px 30px -24px rgb(var(--rgb-gray-950) / 0.35)',
          }}
        >
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-[12px] top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              ref={searchRef}
              type="text" value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search exercises"
              // The right inset clears whatever sits in the gutter: the
              // spinner alone, or the spinner beside the mic.
              className={cn(
                'h-[46px] w-full rounded-[13px] border pl-[38px] text-[13px] outline-none transition placeholder:text-[var(--text-muted)]',
                showVoice ? 'pr-[70px]' : 'pr-[38px]',
              )}
              style={{ background: 'var(--bg-subtle)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
            {!search && (
              <span
                aria-hidden
                className="pointer-events-none absolute left-[38px] top-1/2 -translate-y-1/2 text-[13px]"
                style={{ color: 'var(--text-muted)' }}
              >
                Search exercises
              </span>
            )}
            <div className="absolute right-[3px] top-1/2 flex -translate-y-1/2 items-center gap-1">
              {loading && (
                <Loader2 size={13} className="animate-spin" style={{ color: 'var(--text-muted)' }} />
              )}
              {showVoice && (
                <button
                  type="button"
                  onClick={voice.toggle}
                  // A toggle, so it reports its state rather than reading as a
                  // button that fires once. The label changes with it, because
                  // "Search by voice" while already listening describes the
                  // wrong action.
                  aria-pressed={voice.listening}
                  aria-label={voice.listening ? 'Stop listening' : 'Search by voice'}
                  title={voice.listening ? 'Stop listening' : 'Search by voice'}
                  // 44px of TARGET around a 34px circle of PAINT, so the mic
                  // stays thumb-sized on a phone without towering over the field.
                  className="group relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-transparent"
                >
                  <span
                    className="flex h-[34px] w-[34px] items-center justify-center rounded-full transition"
                    style={{
                      background: voice.listening ? 'var(--brand)' : 'rgb(var(--rgb-brand) / 0.08)',
                      color: voice.listening ? 'var(--indigo-50)' : 'var(--text-brand)',
                    }}
                  >
                    {/* The listening cue is a ring around the disc rather than
                        a fade on the icon, so the mic never dims mid-press.
                        Decorative, and the app's global reduced-motion rule
                        already freezes .animate-pulse for anyone who asked. */}
                    {voice.listening && (
                      <span
                        aria-hidden
                        className="animate-pulse absolute inset-[5px] rounded-full"
                        style={{ boxShadow: '0 0 0 3px color-mix(in srgb, var(--brand) 30%, transparent)' }}
                      />
                    )}
                    <Mic size={15} className="relative" />
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Spoken state and failures, in one live region.
              polite, not assertive: this narrates a control the user just
              pressed, so it should queue behind whatever they are reading
              rather than interrupt it. Rendered always (empty when idle) so
              the region exists before it has anything to say — a live region
              added to the DOM at the same moment as its text is frequently
              not announced at all. */}
          <p
            role="status"
            aria-live="polite"
            className={cn('mt-1.5 text-[12px]', !voiceNote && 'sr-only')}
            style={{ color: voice.error ? 'var(--danger-text)' : 'var(--text-muted)' }}
          >
            {voiceNote}
          </p>

          <div ref={filterRef} className="relative mt-[10px]">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'region' ? null : 'region'))}
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'region'}
                title={regionLabel}
                className="flex h-[42px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-full border px-[11px] pl-[14px] text-left text-[12px] font-[630] transition"
                style={{
                  background: region || openMenu === 'region' ? 'var(--indigo-900)' : 'var(--bg-elevated)',
                  borderColor: region || openMenu === 'region' ? 'var(--indigo-900)' : 'var(--border-2)',
                  color: region || openMenu === 'region' ? 'var(--indigo-50)' : 'var(--text-secondary)',
                  boxShadow: openMenu === 'region' ? '0 5px 10px -6px rgb(var(--rgb-gray-950) / 0.5)' : undefined,
                }}
              >
                <span className="min-w-0 truncate">{region ? regionLabel : 'Body part'}</span>
                <ChevronDown
                  size={14}
                  className="shrink-0"
                  style={{ color: region || openMenu === 'region' ? 'var(--indigo-200)' : 'var(--text-muted)' }}
                />
              </button>
              <button
                type="button"
                onClick={() => setOpenMenu((m) => (m === 'equipment' ? null : 'equipment'))}
                aria-haspopup="listbox"
                aria-expanded={openMenu === 'equipment'}
                title={equipmentLabel}
                className="flex h-[42px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-full border px-[11px] pl-[14px] text-left text-[12px] font-[630] transition"
                style={{
                  background: equipment || openMenu === 'equipment' ? 'var(--indigo-900)' : 'var(--bg-elevated)',
                  borderColor: equipment || openMenu === 'equipment' ? 'var(--indigo-900)' : 'var(--border-2)',
                  color: equipment || openMenu === 'equipment' ? 'var(--indigo-50)' : 'var(--text-secondary)',
                  boxShadow: openMenu === 'equipment' ? '0 5px 10px -6px rgb(var(--rgb-gray-950) / 0.5)' : undefined,
                }}
              >
                <span className="min-w-0 truncate">{equipment ? equipmentLabel : 'Equipment'}</span>
                <ChevronDown
                  size={14}
                  className="shrink-0"
                  style={{ color: equipment || openMenu === 'equipment' ? 'var(--indigo-200)' : 'var(--text-muted)' }}
                />
              </button>
              <button
                type="button"
                onClick={() => {
                  setFavoritesOnly((v) => !v);
                  setOpenMenu(null);
                  setActive(0);
                }}
                aria-pressed={favoritesOnly}
                aria-label="Favourites only"
                title="Favourites only"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border transition"
                style={{
                  background: favoritesOnly ? 'rgb(var(--rgb-amber-500) / 0.12)' : 'var(--bg-elevated)',
                  borderColor: favoritesOnly ? 'rgb(var(--rgb-amber-500) / 0.38)' : 'var(--border-2)',
                  color: favoritesOnly ? 'var(--warning-text)' : 'var(--text-muted)',
                }}
              >
                <Star size={16} fill={favoritesOnly ? 'currentColor' : 'none'} />
              </button>
            </div>

            {openMenu && (
              <div
                role="listbox"
                aria-label={openMenu === 'region' ? 'Body part' : 'Equipment'}
                className="scrollbar-hide absolute left-[-10px] right-[-10px] top-[calc(100%+8px)] z-30 max-h-[392px] overflow-y-auto rounded-[20px] border p-1.5"
                style={{
                  background: 'var(--bg-elevated)',
                  borderColor: 'var(--border-2)',
                  boxShadow: '0 24px 46px -18px rgb(var(--rgb-gray-950) / 0.32), 0 4px 10px rgb(var(--rgb-gray-950) / 0.05)',
                }}
              >
                <div
                  className="flex items-center justify-between px-2.5 pb-1.5 pt-2 text-[12px] font-[700] uppercase tracking-[0.1em]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span>{openMenu === 'region' ? 'Body part' : 'Equipment'}</span>
                </div>
                {menuOptions.map((opt) => {
                  const current = (openMenu === 'region' ? region : equipment) === opt.value;
                  return (
                    <button
                      key={opt.value || '__all'}
                      type="button"
                      role="option"
                      aria-selected={current}
                      onClick={() => {
                        if (openMenu === 'region') setRegion(opt.value);
                        else setEquipment(opt.value);
                        setOpenMenu(null);
                        setActive(0);
                      }}
                      className={cn(
                        'flex h-[44px] w-full items-center gap-2.5 rounded-[12px] px-2.5 text-left text-[13px] transition',
                        current ? 'font-[650]' : 'font-[500]',
                      )}
                      style={{
                        background: current ? 'rgb(var(--rgb-brand) / 0.08)' : 'transparent',
                        color: current ? 'var(--text-brand)' : 'var(--text-primary)',
                      }}
                    >
                      <span
                        className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border"
                        style={{
                          borderColor: current ? 'transparent' : 'var(--border-3)',
                          background: current ? 'var(--brand)' : 'var(--bg-elevated)',
                          color: 'var(--indigo-50)',
                        }}
                      >
                        {current && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {showRecentChips && (
          <div className="mt-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-[650] uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <Clock size={12} /> This client&apos;s recent
            </p>
            <div className="flex flex-wrap gap-1.5">
              {recentNames.slice(0, 6).map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => { onSelect({ id: '', name }); onClose(); }}
                  className="flex h-[44px] items-center rounded-full px-3.5 text-[12px] font-[650] transition hover:opacity-80"
                  style={{ background: 'rgb(var(--rgb-amber-500) / 0.10)', color: 'var(--warning-text)', border: '1px solid rgb(var(--rgb-amber-500) / 0.25)' }}
                >
                  {name}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Authoring a missing movement, pinned above the list for the same
            reason the custom row is: the trainer has just typed its name and
            should not scroll past near-misses to find the way forward. */}
        {(showCreate || allowCustom) && (
          <div className="mt-3 space-y-2">
            {showCreate && (
              <button
                type="button"
                onClick={() => onCreateExercise!(customName)}
                data-testid="create-exercise"
                className="flex min-h-[48px] w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition hover:opacity-90"
                style={{ background: 'rgb(var(--rgb-brand) / 0.06)', border: '1px dashed rgb(var(--rgb-brand) / 0.38)' }}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]" style={{ background: 'var(--brand)', color: 'var(--indigo-50)' }}>
                  <PlusCircle size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-[650]" style={{ color: 'var(--text-primary)' }}>
                    Create “{customName}”
                  </span>
                  <span className="block truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    Not in the library — add it to your studio’s exercises.
                  </span>
                </span>
              </button>
            )}

            {/* Custom — pinned above the list rather than at the end of it, so it
                does not require scrolling past sixty near-misses to reach. */}
            {allowCustom && (
              <button
                type="button"
                onClick={addCustom}
                data-testid="custom-exercise"
                className="flex min-h-[48px] w-full items-center gap-3 rounded-[16px] px-3 py-2.5 text-left transition hover:opacity-90"
                style={{
                  background: customName ? 'rgb(var(--rgb-brand) / 0.06)' : 'var(--bg-elevated)',
                  border: `1px dashed ${customName ? 'rgb(var(--rgb-brand) / 0.38)' : 'var(--border-2)'}`,
                }}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px]"
                  style={{ background: customName ? 'var(--brand)' : 'var(--bg-subtle)', color: customName ? 'var(--indigo-50)' : 'var(--text-muted)' }}
                >
                  <PlusCircle size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-[650]" style={{ color: 'var(--text-primary)' }}>
                      {customName ? `Use “${customName}”` : 'Custom exercise'}
                    </span>
                    <span className="shrink-0 rounded px-1 py-px text-[12px] font-bold uppercase tracking-wide"
                      style={{ background: 'rgb(var(--rgb-brand) / 0.12)', color: 'var(--text-brand)' }}>
                      Custom
                    </span>
                  </span>
                  <span className="block truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                    {customName
                      ? 'Not in the library — logged against this session by name.'
                      : 'Type a name above to log something not in the library.'}
                  </span>
                </span>
              </button>
            )}
          </div>
        )}

        <div className="mt-3.5">
          <div className="mb-2.5 flex items-baseline justify-between gap-2.5 px-0.5">
            <h3 className="font-display text-[19px] font-[700] leading-tight tracking-[-0.02em]" style={{ color: 'var(--text-primary)' }}>
              {sectionTitle}
            </h3>
            <span className="shrink-0 text-[12px] font-[500]" style={{ color: 'var(--text-muted)' }}>{sectionHint}</span>
          </div>

          <div
            ref={listRef}
            onScroll={virtual.onScroll}
            className="overflow-y-auto"
            style={{ maxHeight: VIEWPORT }}
          >
            {loading && rows.length === 0 && (
              <p className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>Loading…</p>
            )}
            {!loading && rows.length === 0 && (
              <div className="px-3.5 py-8 text-center">
                <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {search
                    ? <>Nothing matches “{search}”.{allowCustom && <><br />Use the Custom option above to log it anyway.</>}</>
                    : 'No exercises found.'}
                </p>
                {(search || hasFilters) && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-3 h-[38px] rounded-[11px] border px-[15px] text-[12px] font-[650]"
                    style={{ borderColor: 'var(--border-2)', background: 'var(--bg-elevated)', color: 'var(--text-brand)' }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
            )}

            {rows.length > 0 && (
              <div style={{ height: virtual.totalHeight }}>
                <div style={{ paddingTop: virtual.padTop, paddingBottom: virtual.padBottom }}>
                  {virtual.slice.map((ex) => {
                    const index = rows.indexOf(ex);
                    const already = existing.has(ex.id);
                    const chosen = selectedIds.has(ex.id);
                    const highlighted = index === active && !already && !chosen;
                    return (
                      <div
                        key={ex.id}
                        style={{ height: ROW_HEIGHT, paddingBottom: ROW_HEIGHT - ROW_CARD_HEIGHT }}
                      >
                        <button
                          type="button"
                          onClick={() => pick(ex)}
                          onMouseEnter={() => setActive(index)}
                          disabled={already}
                          // In batch mode the row is a toggle, so it reports its
                          // state rather than behaving like a menu item that fires
                          // once. Screen readers otherwise announce nothing at all
                          // when a selection changes, because the dialog does not
                          // move focus or close.
                          aria-pressed={multiple ? chosen : undefined}
                          className={cn(
                            'flex h-full w-full items-center gap-2.5 rounded-[16px] border px-[13px] py-2.5 text-left transition',
                            already ? 'cursor-not-allowed' : 'cursor-pointer',
                          )}
                          style={{
                            background: chosen && multiple
                              ? 'color-mix(in srgb, var(--brand) 5%, var(--bg-elevated))'
                              : highlighted
                                ? 'var(--bg-subtle)'
                                : 'var(--bg-elevated)',
                            borderColor: chosen && multiple
                              ? 'rgb(var(--rgb-brand) / 0.45)'
                              : highlighted
                                ? 'rgb(var(--rgb-brand) / 0.28)'
                                : 'var(--border)',
                            boxShadow: chosen && multiple
                              ? '0 8px 18px -14px rgb(var(--rgb-brand) / 0.5)'
                              : '0 1px 2px rgb(var(--rgb-gray-950) / 0.025)',
                            opacity: already ? 0.72 : 1,
                          }}
                        >
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1.5">
                              <span className="truncate text-[13.5px] font-[650] leading-tight" style={{ color: 'var(--text-primary)' }}>{ex.name}</span>
                              {ex.is_favorite && <Star size={11} className="shrink-0" style={{ color: 'var(--warning-text)' }} fill="currentColor" />}
                              {ex.is_custom && (
                                <span className="shrink-0 rounded px-1 py-px text-[12px] font-bold uppercase tracking-wide" style={{ background: 'rgb(var(--rgb-brand) / 0.10)', color: 'var(--text-brand)' }}>
                                  Custom
                                </span>
                              )}
                            </span>
                            <span className="mt-0.5 block truncate text-[12px]" style={{ color: 'var(--text-muted)' }}>
                              {already ? 'Already in this day' : (
                                <span className="capitalize">
                                  {ex.primary_muscle || ex.target_muscle || ex.muscle_group}
                                  {ex.equipment_name || ex.equipment ? ` · ${ex.equipment_name || ex.equipment}` : ''}
                                  {ex.mechanic ? ` · ${ex.mechanic}` : ''}
                                </span>
                              )}
                            </span>
                          </span>
                          {already ? (
                            <span
                              className="inline-flex h-[36px] min-w-[74px] shrink-0 items-center justify-center gap-1 rounded-[11px] px-[11px] text-[12px] font-[700]"
                              style={{ background: 'rgb(var(--rgb-emerald-500) / 0.12)', color: 'var(--success-text)' }}
                            >
                              <Check size={13} strokeWidth={3} /> In this day
                            </span>
                          ) : (
                            <span
                              className="inline-flex h-[36px] min-w-[74px] shrink-0 items-center justify-center gap-1 rounded-[11px] px-[11px] text-[12px] font-[700]"
                              style={chosen && multiple
                                ? {
                                    background: 'var(--gradient-brand)',
                                    color: 'var(--indigo-50)',
                                    boxShadow: '0 5px 10px -6px rgb(var(--rgb-brand) / 0.65)',
                                  }
                                : {
                                    background: 'rgb(var(--rgb-brand) / 0.08)',
                                    color: 'var(--text-brand)',
                                  }}
                            >
                              {chosen && multiple
                                ? <><Check size={13} strokeWidth={3} /> Added</>
                                : <><Plus size={12} strokeWidth={2.4} /> Add</>}
                            </span>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {multiple ? (
          selected.length > 0 ? (
            <div
              className="above-bottom-nav fixed left-1/2 z-30 flex w-[calc(100%-24px)] max-w-3xl -translate-x-1/2 items-center gap-2 rounded-[20px] border p-[10px] pl-4"
              style={{
                background: 'linear-gradient(135deg, var(--indigo-800) 0%, var(--indigo-900) 100%)',
                borderColor: 'rgb(var(--rgb-white) / 0.10)',
                boxShadow: '0 22px 38px -16px rgb(var(--rgb-black) / 0.65), inset 0 1px 0 rgb(var(--rgb-white) / 0.08)',
              }}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-[700] leading-tight" style={{ color: 'var(--indigo-50)' }}>
                  {selected.length} selected
                </p>
                <p className="mt-0.5 truncate text-[12px] leading-tight" style={{ color: 'rgb(var(--rgb-white) / 0.64)' }}>
                  {selected.map((e) => e.name).join(' · ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected([])}
                disabled={busy}
                aria-label="Clear selection"
                title="Clear selection"
                className="flex h-[44px] w-9 shrink-0 items-center justify-center rounded-[10px] transition disabled:opacity-40"
                style={{ color: 'rgb(var(--rgb-white) / 0.68)' }}
              >
                <X size={15} />
              </button>
              <button
                type="button"
                onClick={addSelected}
                disabled={busy}
                className="inline-flex h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[13px] px-[15px] text-[12.5px] font-[700] transition-transform active:scale-[0.98] disabled:opacity-50"
                style={{
                  background: 'linear-gradient(135deg, var(--indigo-50) 0%, var(--indigo-100) 100%)',
                  color: 'var(--indigo-900)',
                  boxShadow: '0 6px 14px -8px rgb(var(--rgb-black) / 0.5)',
                }}
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={13} strokeWidth={3} />}
                {busy ? 'Adding…' : `Add ${selected.length}`}
              </button>
            </div>
          ) : null
        ) : (
          <div className="mt-2 flex items-center justify-end">
            <button
              type="button"
              onClick={onClose}
              className="flex h-[44px] items-center gap-1.5 rounded-[12px] px-3.5 text-[12px] font-[650] transition hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
            >
              <X size={14} /> Cancel
            </button>
          </div>
        )}
    </>
  );
}

interface ExercisePickerProps extends Omit<ExercisePickerPanelProps, 'live'> {
  open: boolean;
}

/**
 * The dialog form, unchanged for every caller that adds one exercise and moves
 * on: a logged session row, a template row, a plan-detail row.
 */
export function ExercisePicker({ open, ...rest }: ExercisePickerProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) rest.onClose(); }}>
      {/* Wider than the other dialogs in the app on purpose. This one is a
          workspace — search, filters and a long scrolling library — not a
          question with two answers. */}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{rest.multiple ? 'Add exercises' : 'Add Exercise'}</DialogTitle>
          <DialogDescription>
            {rest.multiple
              ? 'Pick as many as you like, then add them all at once.'
              : rest.allowCustom
                ? 'Search the library, pick a recent one, or add a custom exercise by name.'
                : 'Search the exercise library or pick a recent one.'}
          </DialogDescription>
        </DialogHeader>
        <ExercisePickerPanel {...rest} live={open} />
      </DialogContent>
    </Dialog>
  );
}


export default ExercisePicker;
