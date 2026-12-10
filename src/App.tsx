import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertTriangle, Gamepad2, Plus, ScanFace } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AILabsView } from './components/AILabsView';
import { AuthGateModal } from './components/AuthGateModal';
import { CampusMapView } from './components/CampusMapView';
import { FindBackGame } from './components/FindBackGame';
import { IntroVideoModal } from './components/IntroVideoModal';
import { MatchesWorkbench } from './components/MatchesWorkbench';
import { OperationsConsole } from './components/OperationsConsole';
import { OverviewHero } from './components/OverviewHero';
import { ReportStudio } from './components/ReportStudio';
import { RewardsHub } from './components/RewardsHub';
import { BG_PALETTES, ThemePaletteDock, type BgPaletteId } from './components/ThemePaletteDock';
import { fetchState } from './lib/api';
import { auth } from './lib/firebase';
import { findMatchesFor } from './lib/matching';
import type {
  AgentName,
  CampusZone,
  ItemType,
  PrimaryTab,
  StoreState,
} from './types';

export default function App() {
  const [state, setState] = useState<StoreState | null>(null);
  const [tab, setTab] = useState<PrimaryTab>('home');
  const [reportKind, setReportKind] = useState<ItemType>('lost');
  const [reportZone, setReportZone] = useState<CampusZone | undefined>(undefined);
  const [finderName, setFinderName] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('fb_finder_name') || '';
      if (localStorage.getItem('fb_scratch_v1') !== '1') {
        localStorage.setItem('fb_scratch_v1', '1');
        if (saved === 'Aarav Patel') {
          localStorage.removeItem('fb_finder_name');
          return '';
        }
      }
      return saved;
    } catch {
      return '';
    }
  });
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('fb_theme_v2') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [bgTheme, setBgTheme] = useState<BgPaletteId>(() => {
    try {
      const saved = localStorage.getItem('fb_bg_style_v1') as BgPaletteId | null;
      if (saved && BG_PALETTES.some((p) => p.id === saved)) return saved;
      return localStorage.getItem('fb_theme_v2') === 'dark' ? 'neon' : 'day';
    } catch {
      return 'day';
    }
  });
  const [activeAgent, setActiveAgent] = useState<AgentName | null>(null);
  const [toastMsg, setToastMsg] = useState<string>('');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(auth.currentUser);
  const [showAuthGate, setShowAuthGate] = useState<boolean>(() => {
    try {
      return !auth.currentUser && sessionStorage.getItem('fb_auth_gate_dismissed') !== '1';
    } catch {
      return !auth.currentUser;
    }
  });
  const [showIntroVideo, setShowIntroVideo] = useState<boolean>(false);
  const [showGame, setShowGame] = useState<boolean>(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setAuthUser(nextUser);
      if (nextUser?.displayName) {
        setFinderName(nextUser.displayName);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    // Only auto-open intro walkthrough if auth gate is not currently open
    if (showAuthGate) return;
    try {
      if (localStorage.getItem('fb_intro_seen_v1') !== 'true') {
        setShowIntroVideo(true);
      }
    } catch {
      // ignore
    }
  }, [showAuthGate]);

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  function closeAuthGate() {
    setShowAuthGate(false);
    try {
      sessionStorage.setItem('fb_auth_gate_dismissed', '1');
    } catch {
      // ignore
    }
  }

  function closeIntroVideo() {
    setShowIntroVideo(false);
    try {
      localStorage.setItem('fb_intro_seen_v1', 'true');
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.dataset.bg = bgTheme;
    try {
      localStorage.setItem('fb_theme_v2', theme);
      localStorage.setItem('fb_bg_style_v1', bgTheme);
    } catch {
      // ignore
    }
  }, [theme, bgTheme]);

  function handleSelectBgTheme(nextBg: BgPaletteId) {
    setBgTheme(nextBg);
    const meta = BG_PALETTES.find((p) => p.id === nextBg);
    if (meta) {
      setTheme(meta.isDark ? 'dark' : 'light');
    }
  }

  useEffect(() => {
    try {
      localStorage.setItem('fb_finder_name', finderName);
    } catch {
      // ignore
    }
  }, [finderName]);

  useEffect(() => {
    fetchState()
      .then(setState)
      .catch(() => {
        showToast('Could not connect to FindBack server.');
      });
  }, []);

  function showToast(msg: string) {
    setToastMsg(msg);
  }

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(''), 4000);
    return () => clearTimeout(t);
  }, [toastMsg]);

  function triggerAgentSequence(agents?: string[]) {
    if (!agents || agents.length === 0) return;
    agents.forEach((ag, idx) => {
      setTimeout(() => setActiveAgent(ag as AgentName), idx * 550);
    });
    setTimeout(() => setActiveAgent(null), agents.length * 550 + 900);
  }

  function handleStateUpdate(next: StoreState, hotAgents?: string[]) {
    setState(next);
    triggerAgentSequence(hotAgents);
  }

  function startReport(type: ItemType, zone?: CampusZone) {
    setReportKind(type);
    setReportZone(zone);
    setTab('report');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const pendingMatchesCount = state
    ? state.items
        .filter((x) => x.type === 'lost' && !x.done)
        .reduce((acc, lost) => acc + (findMatchesFor(lost, state.items).length > 0 ? 1 : 0), 0)
    : 0;

  const navLinks: { id: PrimaryTab; label: string }[] = [
    { id: 'home', label: 'Overview' },
    {
      id: 'matches',
      label: pendingMatchesCount > 0 ? `Matches (${pendingMatchesCount})` : 'Matches',
    },
    { id: 'map', label: 'Map & 3D' },
    { id: 'studio', label: 'AI Studio' },
    { id: 'rewards', label: 'Rewards' },
    { id: 'console', label: 'Console' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#070B12] text-slate-900 dark:text-slate-100 relative overflow-x-hidden transition-colors">
      {mapsQuotaExceeded && (
        <div
          role="alert"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </span>
        </div>
      )}
      {/* Subtle Ambient Architectural Backdrop & 6-Palette Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-architectural-grid opacity-60 dark:opacity-70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 fb-theme-aura"
      />

      {/* Top Header with Left-Anchored Brand & Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#070B12]/85 backdrop-blur-xl">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 h-16 flex items-center justify-between gap-4">
          {/* Top-Left Brand + Navigation Bar */}
          <div className="flex items-center gap-4 lg:gap-6 min-w-0">
            <button
              type="button"
              onClick={() => setTab('home')}
              className="font-display text-xl font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="text-slate-900 dark:text-white">Find</span>
              <span className="bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-500 dark:from-sky-400 dark:via-cyan-300 dark:to-emerald-400 bg-clip-text text-transparent">
                Back
              </span>
            </button>

            <nav
              aria-label="Primary navigation"
              className="hidden md:flex items-center gap-1 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/75 p-1 text-xs font-medium"
            >
              {navLinks.map((link) => {
                const active = tab === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => setTab(link.id)}
                    className={`relative px-3 lg:px-3.5 py-1.5 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-tab-surface"
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{link.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Primary Elevated Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => startReport('lost')}
              className="group inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white px-4 py-2 text-xs font-semibold shadow-md shadow-blue-600/25 ring-1 ring-inset ring-white/25 transition-all hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 transition-transform group-hover:rotate-90" />
              Report Item
            </button>
          </div>
        </div>

        {/* Compact Mobile Secondary Nav Row */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center gap-1.5 px-4 pb-2.5 pt-2 overflow-x-auto text-xs font-medium border-t border-slate-100 dark:border-slate-800/60"
        >
          {navLinks.map((link) => {
            const active = tab === link.id;
            return (
              <button
                key={link.id}
                type="button"
                onClick={() => setTab(link.id)}
                className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-8 md:py-12">
        {!state ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-pulse">
            <div className="md:col-span-2 h-72 rounded-2xl bg-slate-200 dark:bg-slate-800/60" />
            <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800/60" />
          </div>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {tab === 'home' && (
                <OverviewHero
                  state={state}
                  activeAgent={activeAgent}
                  onStartReport={(type, zone) => startReport(type, zone)}
                  onNavigate={(nextTab) => setTab(nextTab)}
                  onOpenGuide={() => setShowIntroVideo(true)}
                  onOpenGame={() => setShowGame(true)}
                  onStateUpdate={(next) => handleStateUpdate(next)}
                  onToast={showToast}
                />
              )}

              {tab === 'report' && (
                <ReportStudio
                  state={state}
                  initialKind={reportKind}
                  initialZone={reportZone}
                  finderName={finderName}
                  onFinderNameChange={setFinderName}
                  onStateUpdate={handleStateUpdate}
                  onSuccessNavigate={(nextTab) => setTab(nextTab)}
                  onToast={showToast}
                />
              )}

              {tab === 'matches' && (
                <MatchesWorkbench
                  state={state}
                  onStateUpdate={handleStateUpdate}
                  onReportLost={() => startReport('lost')}
                  onToast={showToast}
                />
              )}

              {tab === 'map' && (
                <CampusMapView
                  state={state}
                  onStateUpdate={(next) => handleStateUpdate(next)}
                  onReportAtZone={(type, z) => startReport(type, z)}
                  onToast={showToast}
                />
              )}

              {tab === 'studio' && <AILabsView state={state} onToast={showToast} />}

              {tab === 'rewards' && (
                <RewardsHub
                  state={state}
                  finderName={finderName}
                  onFinderNameChange={setFinderName}
                  onStateUpdate={handleStateUpdate}
                  onToast={showToast}
                  onOpenGame={() => setShowGame(true)}
                />
              )}

              {tab === 'console' && (
                <OperationsConsole
                  state={state}
                  theme={theme}
                  onToggleTheme={() => {
                    const nextDark = theme !== 'dark';
                    setTheme(nextDark ? 'dark' : 'light');
                    setBgTheme(nextDark ? (bgTheme === 'day' ? 'neon' : bgTheme) : 'day');
                  }}
                  onStateUpdate={(next) => handleStateUpdate(next)}
                  onToast={showToast}
                  onOpenAuthModal={() => setShowAuthGate(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 border-t border-slate-200/80 dark:border-slate-800/80 py-6 mt-12">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>FindBack · Campus Lost &amp; Found Recovery Network</span>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setTab('map')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Campus Desks
            </button>
            <button
              type="button"
              onClick={() => setTab('rewards')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Finder Rewards
            </button>
            <button
              type="button"
              onClick={() => setTab('console')}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Agent Trace
            </button>
            <button
              type="button"
              onClick={() => setShowGame(true)}
              className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Campus Game
            </button>
            <button
              type="button"
              onClick={() => setShowIntroVideo(true)}
              className="hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Video Guide
            </button>
            <button
              type="button"
              onClick={() => setShowAuthGate(true)}
              className="inline-flex items-center gap-1.5 font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
            >
              <ScanFace className="w-3.5 h-3.5" />
              {authUser
                ? authUser.displayName || authUser.email || authUser.phoneNumber || 'Account'
                : 'Sign In / Face Lock'}
            </button>
          </div>
        </div>
      </footer>

      {/* Entry Multi-Method Sign-In Modal (Face Lock, Apple, Gmail, Mobile OTP) */}
      <AuthGateModal
        open={showAuthGate}
        onClose={closeAuthGate}
        onSuccess={(msg) => showToast(msg)}
      />

      {/* First-Entry Interactive How-To Video Walkthrough */}
      <IntroVideoModal
        open={showIntroVideo}
        onClose={closeIntroVideo}
        onJumpToTab={(nextTab) => setTab(nextTab)}
      />

      {/* Full-Viewport Campus Courier 2D Arcade Game */}
      <FindBackGame open={showGame} onClose={() => setShowGame(false)} />

      {/* Floating 6-Palette Visual Theme Switcher */}
      {!showGame && <ThemePaletteDock bgTheme={bgTheme} onSelectBg={handleSelectBgTheme} />}

      {/* Animated Status Toast */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-slate-700 bg-slate-900 text-white px-4 py-2.5 text-sm font-medium shadow-2xl max-w-[90vw]"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
