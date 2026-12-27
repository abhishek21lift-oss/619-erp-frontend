'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, m } from 'framer-motion';
import { Check, ChevronDown, Plus } from 'lucide-react';
import { cn } from '@/components/ui/cn';
import { useControlSurface } from '@/components/ui/form';
import { openWithKeyboard } from '@/lib/search-field-focus';

export interface SearchableSelectOption {
  value: string;
  label: string;
  /** Emoji or short glyph shown before the label. */
  icon?: string;
}

interface SearchableSelectProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  /** `readonly` so an `as const` list can be passed without a defensive copy —
   *  the component only maps over it. */
  options: readonly (SearchableSelectOption | string)[];
  error?: string;
  required?: boolean;
  /** Tags the field as optional when it is not required. */
  optional?: boolean;
  /** When true (default), unmatched search text can be used as a freeform value. */
  allowCustom?: boolean;
  /** Hides the visible uppercase label above the field — `label` still drives
   *  the accessible name. */
  hideLabel?: boolean;
}

/** A closed dropdown with an in-list filter input, and an optional freeform fallback. */
export function SearchableSelect({
  label, value, onChange, options, error, required, optional, allowCustom = true, hideLabel = false,
}: SearchableSelectProps) {
  const normalized: SearchableSelectOption[] = options.map((o) =>
    typeof o === 'string' ? { value: o, label: o } : o,
  );

  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  // Same surface as the text controls around it, so a row of mixed fields
  // does not read as two different form languages.
  const surface = useControlSurface();

  // Open upward when the field sits low in the viewport: the fixed page
  // action bar + mobile bottom nav reserve the bottom ~160px, and a menu
  // opening downward there ends up painted behind them, untappable.
  const toggleOpen = () => {
    if (open) { setOpen(false); return; }

    if (wrapRef.current) {
      const rect = wrapRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 160;
      setDropUp(spaceBelow < 320 && rect.top > spaceBelow);
    }

    // The search box used to carry `autoFocus`, which put the caret in the
    // right place and left the on-screen keyboard down: WebKit only raises it
    // for a focus call made while the browser is still processing the tap, and
    // React's autoFocus is inside that window only for as long as the update
    // stays synchronous. So the operator tapped the field, got a dropdown they
    // could not type into, and had to tap the search box as well.
    //
    // openWithKeyboard renders the panel with flushSync and focuses the input
    // before this handler returns — same task, same gesture. See
    // lib/search-field-focus.ts.
    openWithKeyboard(() => setOpen(true), () => searchRef.current);
  };

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) { setOpen(false); setQuery(''); }
    }
    if (open) document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const filtered = normalized.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()));
  const exactMatch = normalized.some((o) => o.label.toLowerCase() === query.trim().toLowerCase());
  const selected = normalized.find((o) => o.value === value);
  // The button's visible text is the selected label (or the raw value), so the
  // accessible name has to contain it as well as the field label.
  const selectedText = selected ? selected.label : (typeof value === 'string' ? value : '');
  const accessibleName = selectedText ? `${label}: ${selectedText}` : label;

  return (
    <div className="relative" ref={wrapRef}>
      {!hideLabel && (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <p className="text-[12px] font-[650] leading-none" style={{ color: 'var(--field-label)' }}>
            {label} {required && <span style={{ color: 'var(--brand-lo)' }}>*</span>}
          </p>
          {optional && !required && (
            <span className="text-[12px] font-[560]" style={{ color: 'var(--text-muted)' }}>Optional</span>
          )}
        </div>
      )}
      <button
        type="button"
        aria-label={accessibleName}
        // Accurate, and deliberately no more than that: this button opens a
        // popup and its expanded state is now announced. What is NOT declared
        // is role="combobox" with aria-controls and aria-activedescendant —
        // that pattern obliges arrow-key navigation of the options and a
        // managed active descendant, and this list has neither. Declaring the
        // role without the model tells a screen reader user that keys work
        // which do not.
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={toggleOpen}
        className="flex w-full items-center gap-3 rounded-[13px] px-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150"
        style={{
          background: open
            ? 'var(--field-bg-focus)'
            : surface === 'nested' ? 'var(--bg-card)' : 'var(--field-bg)',
          border: error
            ? '1.5px solid rgb(var(--rgb-red-500) / 0.5)'
            : open
              ? '1px solid var(--brand)'
              : surface === 'soft' ? '1px solid transparent' : '1px solid var(--border-input)',
          borderRadius: 13,
          minHeight: 50,
          boxShadow: open
            ? '0 0 0 4px var(--brand-soft)'
            : surface === 'soft' ? 'none' : '0 1px 2px rgb(var(--rgb-gray-900) / 0.04)',
        }}
      >
        <span className={cn('flex-1 text-[13px] font-[500]', value ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]')}>
          {selected ? <>{selected.icon && <span className="mr-1.5" aria-hidden>{selected.icon}</span>}{selected.label}</> : value}
        </span>
        <ChevronDown size={14} style={{ color: 'var(--text-muted)', transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 200ms', flexShrink: 0 }} />
      </button>
      {error && <p className="mt-1.5 text-[12px] font-medium" style={{ color: 'var(--danger-text)' }}>{error}</p>}
      <AnimatePresence>
        {open && (
          <m.div
            initial={{ opacity: 0, y: dropUp ? 6 : -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: dropUp ? 6 : -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            // An open picker owns every vertical drag inside it; pulling the
            // page down behind one is wrong at any scroll position.
            data-no-pull-refresh
            className={cn(
              'absolute left-0 right-0 z-[60] overflow-hidden rounded-[14px]',
              dropUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5',
            )}
            style={{ background: 'var(--bg-elevated)', border: '1px solid rgb(var(--rgb-gray-900) / 0.09)', boxShadow: dropUp ? '0 -12px 32px rgb(var(--rgb-gray-900) / 0.12)' : '0 12px 32px rgb(var(--rgb-gray-900) / 0.12)' }}
          >
            <div className="border-b p-2" style={{ borderColor: 'rgb(var(--rgb-gray-900) / 0.06)' }}>
              {/* No `autoFocus`. toggleOpen focuses this ref inside the tap
                  that opened the panel, which is the only way WebKit will
                  raise the keyboard — see lib/search-field-focus.ts. */}
              <input aria-label={`Search ${label}`}
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-[10px] px-3 py-2 text-[12.5px] outline-none"
                style={{ background: 'var(--bg-subtle)', color: 'rgb(var(--rgb-gray-900))' }}
              />
            </div>
            {/* overscroll-contain stops scroll chaining: without it, the moment
                this list hits its top/bottom boundary the touch drag propagates
                to the page, so the whole screen scrolls under the open dropdown
                instead of the options moving. The list only holds ~5 rows, so
                that boundary is reached almost immediately and the dropdown
                felt like it did not scroll at all. */}
            <div
              className="max-h-56 overflow-y-auto overscroll-contain p-1"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {filtered.map((opt) => (
                <button
                  key={opt.value} type="button"
                  onClick={() => { onChange(opt.value); setOpen(false); setQuery(''); }}
                  className="flex w-full items-center justify-between rounded-[10px] px-3.5 py-2.5 text-[12.5px] font-[580] transition hover:bg-slate-50"
                  style={{ color: 'rgb(var(--rgb-gray-900))' }}
                >
                  {/* The icon is decoration beside the label, not part of the
                      option's name. Without aria-hidden a screen reader reads
                      "office building Offline", and an emoji's spoken name
                      varies by platform — so the same option is announced
                      differently on two devices. */}
                  <span>{opt.icon && <span className="mr-2" aria-hidden>{opt.icon}</span>}{opt.label}</span>
                  {value === opt.value && <Check size={12} style={{ color: 'var(--brand-lo)' }} />}
                </button>
              ))}
              {allowCustom && query.trim() && !exactMatch && (
                <button
                  type="button"
                  onClick={() => { onChange(query.trim()); setOpen(false); setQuery(''); }}
                  className="flex w-full items-center gap-2 rounded-[10px] px-3.5 py-2.5 text-[12.5px] font-[580] transition hover:bg-slate-50"
                  style={{ color: 'var(--brand-lo)' }}
                >
                  <Plus size={12} /> Use &quot;{query.trim()}&quot;
                </button>
              )}
              {filtered.length === 0 && !query.trim() && (
                <p className="px-3.5 py-3 text-[12px]" style={{ color: 'var(--text-muted)' }}>No options</p>
              )}
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SearchableSelect;
