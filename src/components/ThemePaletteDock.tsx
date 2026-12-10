import { useEffect, useRef, useState } from 'react';
import { Check, Palette, X } from 'lucide-react';

export type BgPaletteId = 'neon' | 'aurora' | 'sunset' | 'cyber' | 'ocean' | 'day';

export const BG_PALETTES: {
  id: BgPaletteId;
  label: string;
  swatchA: string;
  swatchB: string;
  isDark: boolean;
}[] = [
  { id: 'neon', label: 'Neon grid', swatchA: '#29c6ff', swatchB: '#8a5cff', isDark: true },
  { id: 'aurora', label: 'Aurora', swatchA: '#2ef2b0', swatchB: '#3d7bff', isDark: true },
  { id: 'sunset', label: 'Sunset', swatchA: '#ff7a59', swatchB: '#ff3d8b', isDark: true },
  { id: 'cyber', label: 'Cyberpunk', swatchA: '#f0ff3d', swatchB: '#ff2bd6', isDark: true },
  { id: 'ocean', label: 'Deep ocean', swatchA: '#3dd6ff', swatchB: '#1f5bff', isDark: true },
  { id: 'day', label: 'Daylight', swatchA: '#2563eb', swatchB: '#7c3aed', isDark: false },
];

interface ThemePaletteDockProps {
  bgTheme: BgPaletteId;
  onSelectBg: (id: BgPaletteId) => void;
}

export function ThemePaletteDock({ bgTheme, onSelectBg }: ThemePaletteDockProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const current = BG_PALETTES.find((p) => p.id === bgTheme) || BG_PALETTES[0];

  return (
    <div ref={rootRef} className="fixed bottom-5 right-5 z-40">
      {open && (
        <div
          role="dialog"
          aria-label="Choose background theme palette"
          className="mb-2.5 w-60 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white/95 dark:bg-[#0D1526]/95 backdrop-blur-xl p-3 shadow-2xl space-y-1.5"
        >
          <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-200 dark:border-slate-800">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Background Theme
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close theme selector"
              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1">
            {BG_PALETTES.map((p) => {
              const active = p.id === bgTheme;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    onSelectBg(p.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-4 h-4 rounded-md border border-white/30 shrink-0 shadow-xs"
                      style={{
                        background: `linear-gradient(135deg, ${p.swatchA}, ${p.swatchB})`,
                      }}
                    />
                    <span>{p.label}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Background theme: ${current.label}. Click to switch palette.`}
        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0D1526]/95 backdrop-blur-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="w-3.5 h-3.5 rounded-sm shrink-0"
          style={{
            background: `linear-gradient(135deg, ${current.swatchA}, ${current.swatchB})`,
          }}
        />
        <Palette className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
        <span className="hidden sm:inline">{current.label}</span>
      </button>
    </div>
  );
}
