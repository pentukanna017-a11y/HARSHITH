import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  Brain,
  Camera,
  Check,
  CheckCircle2,
  EyeOff,
  Gamepad2,
  MapPin,
  Mic,
  Pencil,
  Play,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { updateCampusName } from '../lib/api';
import { ZONES, findMatchesFor } from '../lib/matching';
import { getCategoryNameColor } from '../lib/colorStyles';
import type { AgentName, CampusZone, ItemType, PrimaryTab, StoreState } from '../types';
import { CategoryIcon } from './CategoryGlyph';
import { QrCodeBox } from './QrCodeBox';

interface OverviewHeroProps {
  state: StoreState;
  activeAgent: AgentName | null;
  onStartReport: (type: ItemType, zone?: CampusZone) => void;
  onNavigate: (tab: PrimaryTab) => void;
  onOpenGuide?: () => void;
  onOpenGame?: () => void;
  onStateUpdate?: (next: StoreState) => void;
  onToast?: (msg: string) => void;
}

const PIPELINE_AGENTS: {
  name: AgentName;
  role: string;
  idleSurface: string;
  hotSurface: string;
  accentText: string;
}[] = [
  {
    name: 'Intake agent',
    role: 'Structures input',
    idleSurface: 'border-sky-400/35 bg-sky-950/60',
    hotSurface: 'border-sky-300 bg-sky-600 shadow-lg shadow-sky-500/35',
    accentText: 'text-sky-300',
  },
  {
    name: 'Vision agent',
    role: 'Reads photos',
    idleSurface: 'border-violet-400/35 bg-violet-950/60',
    hotSurface: 'border-violet-300 bg-violet-600 shadow-lg shadow-violet-500/35',
    accentText: 'text-violet-300',
  },
  {
    name: 'Matching agent',
    role: 'Scores pairs',
    idleSurface: 'border-emerald-400/35 bg-emerald-950/60',
    hotSurface: 'border-emerald-300 bg-emerald-600 shadow-lg shadow-emerald-500/35',
    accentText: 'text-emerald-300',
  },
  {
    name: 'Verification agent',
    role: 'Checks owner',
    idleSurface: 'border-amber-400/35 bg-amber-950/60',
    hotSurface: 'border-amber-300 bg-amber-600 shadow-lg shadow-amber-500/35',
    accentText: 'text-amber-300',
  },
  {
    name: 'Notification agent',
    role: 'Alerts desk',
    idleSurface: 'border-cyan-400/35 bg-cyan-950/60',
    hotSurface: 'border-cyan-300 bg-cyan-600 shadow-lg shadow-cyan-500/35',
    accentText: 'text-cyan-300',
  },
  {
    name: 'Reward agent',
    role: 'Credits points',
    idleSurface: 'border-rose-400/35 bg-rose-950/60',
    hotSurface: 'border-rose-300 bg-rose-600 shadow-lg shadow-rose-500/35',
    accentText: 'text-rose-300',
  },
];

const MECHANISM_STAGES = [
  {
    id: 0,
    index: '01',
    title: 'Multimodal Vision & Voice Intake',
    summary:
      'Upload a photo or speak one natural sentence. Gemini extracts category, color fingerprint, distinguishing marks, and suggests a confidential security detail.',
    ctaLabel: 'Open Report Studio',
    actionTab: 'report' as PrimaryTab,
    activeCard:
      'border-blue-500 bg-gradient-to-br from-blue-50/90 to-sky-50/70 dark:from-blue-950/50 dark:to-slate-900 shadow-sm',
    titleColor: 'text-blue-700 dark:text-sky-300',
    panelTint:
      'border-blue-200 dark:border-blue-800/70 bg-gradient-to-br from-white via-sky-50/40 to-blue-50/50 dark:from-[#0B1424] dark:via-[#0C121E] dark:to-[#0A1829]',
    ctaGradient: 'from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 shadow-blue-600/25',
  },
  {
    id: 1,
    index: '02',
    title: 'Spatial-Semantic Matching Engine',
    summary:
      'Every incoming report is ranked across four dimensions: visual palette distance, synonym-aware description overlap, campus building proximity, and time decay.',
    ctaLabel: 'Inspect Live Matches',
    actionTab: 'matches' as PrimaryTab,
    activeCard:
      'border-violet-500 bg-gradient-to-br from-violet-50/90 to-indigo-50/70 dark:from-violet-950/50 dark:to-slate-900 shadow-sm',
    titleColor: 'text-violet-700 dark:text-violet-300',
    panelTint:
      'border-violet-200 dark:border-violet-800/70 bg-gradient-to-br from-white via-violet-50/40 to-indigo-50/50 dark:from-[#120E24] dark:via-[#0C121E] dark:to-[#13142B]',
    ctaGradient:
      'from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 shadow-violet-600/25',
  },
  {
    id: 2,
    index: '03',
    title: 'Zero-Leak Anti-Fraud Verification',
    summary:
      'Found item photos stay veiled behind a privacy blur. Claimants must describe the hidden finder detail; semantic AI validates paraphrases and locks after 3 failed guesses.',
    ctaLabel: 'Test Verification Flow',
    actionTab: 'matches' as PrimaryTab,
    activeCard:
      'border-amber-500 bg-gradient-to-br from-amber-50/90 to-orange-50/70 dark:from-amber-950/40 dark:to-slate-900 shadow-sm',
    titleColor: 'text-amber-700 dark:text-amber-300',
    panelTint:
      'border-amber-200 dark:border-amber-800/70 bg-gradient-to-br from-white via-amber-50/40 to-orange-50/50 dark:from-[#1B130B] dark:via-[#0C121E] dark:to-[#1A130D]',
    ctaGradient:
      'from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 shadow-amber-600/25',
  },
  {
    id: 3,
    index: '04',
    title: 'QR Custody Pass & Finder Rewards',
    summary:
      'Verified owners receive a scannable QR pickup pass for the holding desk while honest finders earn points, unlock badges, and climb the campus podium.',
    ctaLabel: 'Explore Leaderboard',
    actionTab: 'rewards' as PrimaryTab,
    activeCard:
      'border-emerald-500 bg-gradient-to-br from-emerald-50/90 to-teal-50/70 dark:from-emerald-950/45 dark:to-slate-900 shadow-sm',
    titleColor: 'text-emerald-700 dark:text-emerald-300',
    panelTint:
      'border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/50 dark:from-[#0A1B16] dark:via-[#0C121E] dark:to-[#0A191A]',
    ctaGradient:
      'from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-600/25',
  },
];

const ZONE_COLOR_STYLES: string[] = [
  'border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/35 hover:border-blue-400 text-blue-900 dark:text-sky-200',
  'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35 hover:border-emerald-400 text-emerald-900 dark:text-emerald-200',
  'border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/35 hover:border-amber-400 text-amber-900 dark:text-amber-200',
  'border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/35 hover:border-violet-400 text-violet-900 dark:text-violet-200',
  'border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/35 hover:border-rose-400 text-rose-900 dark:text-rose-200',
  'border-cyan-200 dark:border-cyan-800/70 bg-cyan-50/70 dark:bg-cyan-950/35 hover:border-cyan-400 text-cyan-900 dark:text-cyan-200',
  'border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 hover:border-indigo-400 text-indigo-900 dark:text-indigo-200',
  'border-teal-200 dark:border-teal-800/70 bg-teal-50/70 dark:bg-teal-950/35 hover:border-teal-400 text-teal-900 dark:text-teal-200',
];

const OVERVIEW_PAGES = [
  {
    id: 1 as const,
    step: '01',
    label: 'Command & Live Signal',
    subtitle: 'Hero, 6-agent pipeline & live metrics',
  },
  {
    id: 2 as const,
    step: '02',
    label: 'How FindBack Works',
    subtitle: '4-stage recovery & verification flow',
  },
  {
    id: 3 as const,
    step: '03',
    label: 'Campus Checkpoints',
    subtitle: '8 campus zones & desk inventory',
  },
];

export function OverviewHero({
  state,
  activeAgent,
  onStartReport,
  onNavigate,
  onOpenGuide,
  onOpenGame,
  onStateUpdate,
  onToast,
}: OverviewHeroProps) {
  const [overviewPage, setOverviewPage] = useState<1 | 2 | 3>(1);
  const [demoStage, setDemoStage] = useState(0);
  const [simAgent, setSimAgent] = useState<AgentName | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const [selectedPairIdx, setSelectedPairIdx] = useState(0);
  const [previewUnveiled, setPreviewUnveiled] = useState(false);
  const [editingCampus, setEditingCampus] = useState(false);
  const [campusDraft, setCampusDraft] = useState(state.campusName);
  const [savingCampus, setSavingCampus] = useState(false);

  function goToOverviewPage(nextPage: 1 | 2 | 3) {
    setOverviewPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    setCampusDraft(state.campusName);
  }, [state.campusName]);

  async function handleSaveCampus(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = campusDraft.trim();
    if (!cleaned) return;
    setSavingCampus(true);
    try {
      const next = await updateCampusName(cleaned);
      onStateUpdate?.(next);
      setEditingCampus(false);
      onToast?.(`Campus updated to “${next.campusName}”.`);
    } catch {
      onToast?.('Could not update campus name.');
    } finally {
      setSavingCampus(false);
    }
  }

  const foundActive = state.items.filter((x) => x.type === 'found' && !x.done);
  const lostActive = state.items.filter((x) => x.type === 'lost' && !x.done);
  const returnedCount = state.items.filter((x) => x.done && x.type === 'lost').length;
  const totalLost = state.items.filter((x) => x.type === 'lost').length;
  const recoveryPct = totalLost > 0 ? Math.round((returnedCount / totalLost) * 100) : 0;

  const livePairs = lostActive
    .map((lost) => {
      const top = findMatchesFor(lost, state.items)[0];
      return top ? { lost, found: top.item, score: top.score, reasons: top.reasons } : null;
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const livePair = livePairs[selectedPairIdx % Math.max(1, livePairs.length)] || null;
  const effectiveHotAgent = activeAgent || simAgent;

  useEffect(() => {
    if (!simRunning) return;
    let idx = 0;
    setSimAgent(PIPELINE_AGENTS[0].name);
    const timer = setInterval(() => {
      idx += 1;
      if (idx < PIPELINE_AGENTS.length) {
        setSimAgent(PIPELINE_AGENTS[idx].name);
      } else {
        setSimAgent(null);
        setSimRunning(false);
        clearInterval(timer);
      }
    }, 520);
    return () => clearInterval(timer);
  }, [simRunning]);

  const activeStage = MECHANISM_STAGES[demoStage];

  const currentOverviewMeta = OVERVIEW_PAGES[overviewPage - 1];

  return (
    <div className="space-y-0">
      {/* Top 3-Page Overview Navigation Strip */}
      <div className="w-screen left-1/2 -translate-x-1/2 relative -mt-8 md:-mt-12 border-b border-slate-200 dark:border-slate-800/90 bg-slate-50/95 dark:bg-[#091122]/95 backdrop-blur-md">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-1">
            {OVERVIEW_PAGES.map((p) => {
              const active = overviewPage === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => goToOverviewPage(p.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-sky-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {p.step}
                  </span>
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span className="hidden sm:inline font-medium">{currentOverviewMeta.subtitle}</span>
            <span aria-hidden="true" className="hidden sm:inline">
              ·
            </span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
              Page {overviewPage} / 3
            </span>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {overviewPage === 1 && (
          <motion.div
            key="overview-page-1"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* PAGE 1: Full-Bleed Vibrant Campus Panorama Hero + Metrics */}
            <section className="relative w-screen left-1/2 -translate-x-1/2 bg-gradient-to-br from-[#071024] via-[#0F1B3A] to-[#081C24] text-white border-b border-slate-200 dark:border-slate-800/90 overflow-hidden">
              {/* Architectural Campus Background */}
              <img
                src="/src/assets/images/overview_hero_campus_1796893459375.jpg"
                alt="Illuminated campus pavilion reflecting across sapphire courtyard pools at twilight"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 w-full h-full object-cover object-center opacity-95 select-none"
              />

        {/* Balanced Twilight Scrims keeping Sunset Coral & Amber Glow Visible with 4.5:1 Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/50 to-slate-950/92"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#060C1E]/88 via-[#0A1530]/45 to-[#060E1F]/78"
        />

        {/* Ambient Horizontal Scan Sweep */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-transparent via-cyan-400/20 to-transparent animate-scan-sweep"
        />

        {/* Full-Width Editorial Hero Container */}
        <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 pt-16 pb-12 md:pt-24 md:pb-16 grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-10 items-stretch">
          {/* Left Editorial Hero */}
          <div className="lg:col-span-7 flex flex-col justify-between">
            <div>
              {editingCampus ? (
                <form onSubmit={handleSaveCampus} className="mb-3 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={campusDraft}
                    onChange={(e) => setCampusDraft(e.target.value)}
                    maxLength={120}
                    aria-label="Campus name"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setEditingCampus(false);
                        setCampusDraft(state.campusName);
                      }
                    }}
                    className="rounded-lg border border-amber-300/60 bg-slate-950/85 px-3 py-1.5 text-xs sm:text-sm font-semibold text-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-300 min-w-[230px]"
                  />
                  <button
                    type="submit"
                    disabled={savingCampus}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingCampus ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCampus(false);
                      setCampusDraft(state.campusName);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/25 bg-slate-900/75 hover:bg-slate-800 text-slate-200 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Cancel
                  </button>
                </form>
              ) : (
                <div className="mb-3">
                  <button
                    type="button"
                    onClick={() => {
                      setCampusDraft(state.campusName);
                      setEditingCampus(true);
                    }}
                    title="Click to edit campus name"
                    className="group inline-flex flex-wrap items-center gap-2 text-left text-xs sm:text-sm font-semibold tracking-wide cursor-pointer"
                  >
                    <span className="text-amber-300 group-hover:text-amber-200 underline decoration-amber-300/40 underline-offset-4">
                      {state.campusName}
                    </span>
                    <Pencil className="w-3.5 h-3.5 text-amber-300/80 group-hover:text-amber-200" />
                    <span className="text-sky-200">· Multi-Agent Recovery Network</span>
                  </button>
                </div>
              )}

              <h1 className="font-display text-[clamp(2.35rem,4.4vw,3.95rem)] font-extrabold leading-[1.04] tracking-tight text-white text-balance max-w-2xl">
                Find what you lost.{' '}
                <span className="bg-gradient-to-r from-sky-300 via-cyan-200 to-emerald-300 bg-clip-text text-transparent">
                  Verify who owns it.
                </span>{' '}
                <span className="text-amber-300">Return faster.</span>
              </h1>

              <p className="mt-5 text-base leading-relaxed text-slate-100 max-w-xl">
                Snap a photo or speak naturally. Six specialized agents extract attributes, rank
                campus desk custody matches, challenge ownership without leaking secrets, and issue a
                scannable QR pickup pass.
              </p>

              <div className="mt-7 inline-flex flex-wrap items-center gap-2.5 rounded-2xl border border-white/20 bg-[#081124]/70 backdrop-blur-md p-2.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => onStartReport('lost')}
                  className="group inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 hover:from-blue-500 hover:via-indigo-500 hover:to-cyan-400 text-white px-5 py-3 text-sm font-semibold shadow-lg shadow-blue-600/35 ring-1 ring-inset ring-white/25 transition-all hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  I lost my item
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartReport('found')}
                  className="group inline-flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/20 hover:bg-emerald-500/35 backdrop-blur-md text-emerald-100 px-5 py-3 text-sm font-semibold ring-1 ring-inset ring-white/10 transition-all hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-emerald-300" />
                  I Found Something
                </button>
                {onOpenGuide && (
                  <button
                    type="button"
                    onClick={onOpenGuide}
                    className="group inline-flex items-center gap-2 rounded-xl border border-amber-300/40 bg-amber-500/18 hover:bg-amber-500/30 backdrop-blur-md text-amber-100 px-4 py-3 text-sm font-semibold ring-1 ring-inset ring-white/10 transition-all hover:-translate-y-0.5 active:translate-y-0 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="w-5 h-5 rounded-md bg-amber-400/25 text-amber-200 flex items-center justify-center transition-colors group-hover:bg-amber-400 group-hover:text-slate-950">
                      <Play className="w-3 h-3 fill-current ml-0.5" />
                    </span>
                    How to use app?
                  </button>
                )}
              </div>
            </div>

            {/* Colourful Interactive Agent Cascade Strip */}
            <div className="mt-9 rounded-2xl border border-white/15 bg-[#070E1F]/78 backdrop-blur-md p-4 md:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-semibold text-sky-200">
                  Autonomous Agent Cascade
                </span>
                <button
                  type="button"
                  onClick={() => setSimRunning(true)}
                  disabled={simRunning}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/30 px-3 py-1 text-xs font-semibold text-cyan-200 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  {simRunning ? 'Tracing pipeline…' : 'Preview agent sequence'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                {PIPELINE_AGENTS.map((ag, idx) => {
                  const isHot = effectiveHotAgent === ag.name;
                  return (
                    <motion.div
                      key={ag.name}
                      animate={{
                        y: isHot ? -3 : 0,
                        scale: isHot ? 1.02 : 1,
                      }}
                      transition={{ duration: 0.18 }}
                      className={`rounded-xl border px-2.5 py-2.5 transition-colors ${
                        isHot ? ag.hotSurface : ag.idleSurface
                      }`}
                    >
                      <div
                        className={`font-mono text-[10px] mb-0.5 tabular-nums ${
                          isHot ? 'text-white/90' : 'text-slate-300'
                        }`}
                      >
                        0{idx + 1}
                      </div>
                      <div
                        className={`text-xs font-bold truncate ${
                          isHot ? 'text-white' : ag.accentText
                        }`}
                      >
                        {ag.name.replace(' agent', '')}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isHot ? 'text-white/90' : 'text-slate-300'
                        }`}
                      >
                        {ag.role}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Focal Carrier: Live Recovery Signal Card */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-2xl border border-sky-300/25 bg-[#081022]/85 backdrop-blur-md text-slate-100 p-6 md:p-7 shadow-2xl relative overflow-hidden">
            <div className="flex items-center justify-between gap-4 relative z-10">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Live Recovery Signal</h2>
                <p className="text-xs text-sky-200/80 mt-0.5">
                  Active custody pairs ranked in real time
                </p>
              </div>
              {livePairs.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedPairIdx((i) => i + 1)}
                  className="rounded-xl border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/30 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Next pair ({(selectedPairIdx % livePairs.length) + 1}/{livePairs.length})
                </button>
              )}
            </div>

            {/* Colourful Signal Flow Diagram */}
            <div className="my-5 relative z-10">
              <svg
                viewBox="0 0 400 72"
                className="w-full block"
                role="img"
                aria-label="Lost to found recovery flow topology"
              >
                <defs>
                  <linearGradient id="fbSignalLine" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#FB7185" />
                    <stop offset="35%" stopColor="#38BDF8" />
                    <stop offset="70%" stopColor="#FBBF24" />
                    <stop offset="100%" stopColor="#34D399" />
                  </linearGradient>
                </defs>
                <line x1="44" y1="30" x2="356" y2="30" stroke="#1E293B" strokeWidth="2.5" />
                <line
                  x1="44"
                  y1="30"
                  x2="356"
                  y2="30"
                  stroke="url(#fbSignalLine)"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
                {[
                  { x: 44, label: 'Lost', color: '#FB7185' },
                  { x: 148, label: 'AI Score', color: '#38BDF8' },
                  { x: 252, label: 'Challenge', color: '#FBBF24' },
                  { x: 356, label: 'QR Pass', color: '#34D399' },
                ].map((node) => (
                  <g key={node.label}>
                    <circle
                      cx={node.x}
                      cy="30"
                      r="11"
                      fill="#0B1427"
                      stroke={node.color}
                      strokeWidth="2.5"
                    />
                    <circle cx={node.x} cy="30" r="4" fill={node.color} />
                    <text
                      x={node.x}
                      y="58"
                      textAnchor="middle"
                      fill="#CBD5E1"
                      fontSize="10.5"
                      fontWeight="600"
                    >
                      {node.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>

            {livePair ? (
              <div className="space-y-4 relative z-10">
                <div className="rounded-xl border border-indigo-400/25 bg-slate-950/75 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-blue-950/80 border border-sky-500/35 flex items-center justify-center text-sky-300 shrink-0">
                        <CategoryIcon category={livePair.found.cat} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-rose-300 font-medium">
                          Lost · {livePair.lost.zone}
                        </div>
                        <div
                          className={`text-sm font-bold truncate ${getCategoryNameColor(livePair.lost.cat)}`}
                        >
                          {livePair.lost.name}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-2xl font-bold text-emerald-400 tabular-nums leading-none">
                        {Math.round(livePair.score.tot * 100)}%
                      </div>
                      <div className="text-[10px] text-slate-300 mt-1">match score</div>
                    </div>
                  </div>

                  <div className="border-t border-dashed border-slate-700/80 pt-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] text-amber-300 font-medium">
                        Held at {livePair.found.contact}
                      </div>
                      <div
                        className={`text-sm font-semibold truncate ${getCategoryNameColor(livePair.found.cat)}`}
                      >
                        {livePair.found.name}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5 truncate">
                        {livePair.reasons.join(' · ')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('matches')}
                      className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white px-4 py-2 text-xs font-semibold shadow-md shadow-blue-600/30 ring-1 ring-inset ring-white/20 transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Verify Claim
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-sky-400/25 bg-sky-950/40 py-2.5 px-2">
                    <div className="font-mono text-sm font-bold text-sky-300 tabular-nums">
                      {Math.round(livePair.score.text * 100)}%
                    </div>
                    <div className="text-[11px] text-slate-300">Semantics</div>
                  </div>
                  <div className="rounded-lg border border-violet-400/25 bg-violet-950/40 py-2.5 px-2">
                    <div className="font-mono text-sm font-bold text-violet-300 tabular-nums">
                      {Math.round(livePair.score.loc * 100)}%
                    </div>
                    <div className="text-[11px] text-slate-300">Proximity</div>
                  </div>
                  <div className="rounded-lg border border-amber-400/25 bg-amber-950/40 py-2.5 px-2">
                    <div className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                      {Math.round(livePair.score.time * 100)}%
                    </div>
                    <div className="text-[11px] text-slate-300">Time Window</div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="my-6 rounded-xl border border-emerald-500/30 bg-emerald-950/40 p-6 text-center relative z-10">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />
                <div className="text-sm font-semibold text-white">
                  {state.items.length === 0
                    ? 'Workspace ready — start from scratch'
                    : 'All active lost searches resolved'}
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  {state.items.length === 0
                    ? 'Log your first lost or found report to watch agents match and verify live.'
                    : 'Submit a new voice or photo report to run live matching.'}
                </p>
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between text-xs text-slate-300 relative z-10">
              <span>Found photos veiled until ownership check</span>
              <button
                type="button"
                onClick={() => onNavigate('map')}
                className="inline-flex items-center gap-1 text-sky-300 hover:text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                Campus map
              </button>
            </div>
          </div>
        </div>
      </section>

            {/* Full-Bleed Tinted Quantitative Metrics Strip */}
            <section
              aria-label="Recovery metrics"
              className="w-screen left-1/2 -translate-x-1/2 relative bg-gradient-to-r from-sky-50 via-indigo-50/75 to-emerald-50 dark:from-[#0A1324] dark:via-[#0E162B] dark:to-[#081A1C] border-b border-slate-200 dark:border-slate-800"
            >
              <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x lg:divide-slate-200/90 dark:lg:divide-slate-800">
                <div className="lg:pr-6">
                  <div className="text-xs font-semibold text-blue-700 dark:text-sky-300">
                    Items Held at Desks
                  </div>
                  <div className="mt-1 font-display text-4xl font-extrabold text-blue-900 dark:text-white tabular-nums">
                    {foundActive.length}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Protected by verification secret
                  </div>
                </div>
                <div className="lg:px-6">
                  <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                    Active Lost Searches
                  </div>
                  <div className="mt-1 font-display text-4xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
                    {lostActive.length}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Indexed across 8 campus zones
                  </div>
                </div>
                <div className="lg:px-6">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    Verified Handovers
                  </div>
                  <div className="mt-1 font-display text-4xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {returnedCount}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {recoveryPct}% closure rate
                  </div>
                </div>
                <div className="lg:pl-6">
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Audit Trace Events
                  </div>
                  <div className="mt-1 font-display text-4xl font-extrabold text-amber-700 dark:text-amber-300 tabular-nums">
                    {state.log.length}
                  </div>
                  <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    End-to-end agent accountability
                  </div>
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {overviewPage === 2 && (
          <motion.div
            key="overview-page-2"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* PAGE 2: Full-Width Interactive 4-Stage Mechanism Showcase */}
            <section className="w-screen left-1/2 -translate-x-1/2 relative bg-gradient-to-b from-white via-sky-50/35 to-indigo-50/45 dark:from-[#070B12] dark:via-[#0B1221] dark:to-[#091220] py-10 md:py-14 border-b border-slate-200 dark:border-slate-800">
              <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-blue-600 dark:text-sky-400 mb-1.5">
                      Overview Page 02 · End-to-End Architecture
                    </div>
                    <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white text-balance">
                      How{' '}
                      <span className="bg-gradient-to-r from-blue-600 via-violet-600 to-emerald-600 dark:from-sky-400 dark:via-violet-300 dark:to-emerald-400 bg-clip-text text-transparent">
                        FindBack
                      </span>{' '}
                      Resolves Recovery End-to-End
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
                      Select any stage below to inspect how intake, scoring, secret verification,
                      and QR pickup passes work together.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onStartReport('lost')}
                      className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Report Lost Item
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartReport('found')}
                      className="rounded-xl border border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Log Found Item
                    </button>
                    {onOpenGame && (
                      <button
                        type="button"
                        onClick={onOpenGame}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/50 bg-amber-50 dark:bg-amber-950/35 hover:bg-amber-100 dark:hover:bg-amber-900/45 text-amber-800 dark:text-amber-300 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Gamepad2 className="w-3.5 h-3.5" />
                        Play Campus Game
                      </button>
                    )}
                  </div>
                </div>

                {/* Swaying Hanging Lost-Item Tags + 6-Card Capability Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                  <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1424]/90 p-5">
                    <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                      Tracked Campus Categories
                    </div>
                    <div className="flex items-start justify-between gap-2 pt-3 pb-2" aria-hidden="true">
                      {[
                        { emoji: '👛', label: 'Wallet', delay: '0s', offset: '0px' },
                        { emoji: '📱', label: 'Phone', delay: '-0.7s', offset: '14px' },
                        { emoji: '🔑', label: 'Keys', delay: '-1.4s', offset: '4px' },
                        { emoji: '🎧', label: 'Audio', delay: '-2.1s', offset: '16px' },
                        { emoji: '🎒', label: 'Bag', delay: '-2.8s', offset: '6px' },
                      ].map((tag) => (
                        <div
                          key={tag.label}
                          className="relative flex flex-col items-center animate-tag-sway"
                          style={{ animationDelay: tag.delay, marginTop: tag.offset }}
                        >
                          <span className="w-0.5 h-4 bg-amber-400/80 block" />
                          <div className="w-12 h-14 sm:w-13 sm:h-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 shadow-md flex flex-col items-center justify-center gap-0.5">
                            <span className="w-1.5 h-1.5 rounded-full border border-amber-400 bg-white dark:bg-slate-950" />
                            <span className="text-xl leading-none">{tag.emoji}</span>
                            <span className="text-[9px] font-semibold text-slate-600 dark:text-slate-300">
                              {tag.label}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {[
                      {
                        icon: Camera,
                        title: 'Snap and done',
                        desc: 'Upload a photo and AI fills in the report.',
                        tone: 'text-sky-600 dark:text-sky-400',
                      },
                      {
                        icon: Mic,
                        title: 'Just say it',
                        desc: 'Tell the voice assistant what you lost.',
                        tone: 'text-indigo-600 dark:text-indigo-400',
                      },
                      {
                        icon: Brain,
                        title: 'Smart matching',
                        desc: 'Photo, words, place and time in one score.',
                        tone: 'text-violet-600 dark:text-violet-400',
                      },
                      {
                        icon: ShieldCheck,
                        title: 'Real owners only',
                        desc: 'Private questions before any handover.',
                        tone: 'text-amber-600 dark:text-amber-400',
                      },
                      {
                        icon: Bell,
                        title: 'Instant alerts',
                        desc: 'Know the moment your item turns up.',
                        tone: 'text-cyan-600 dark:text-cyan-400',
                      },
                      {
                        icon: Trophy,
                        title: 'Finder rewards',
                        desc: 'Points for every item handed in.',
                        tone: 'text-emerald-600 dark:text-emerald-400',
                      },
                    ].map((card) => {
                      const CardIcon = card.icon;
                      return (
                        <div
                          key={card.title}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-[#0B1424]/90 p-4 space-y-1.5"
                        >
                          <CardIcon className={`w-5 h-5 ${card.tone}`} />
                          <div className="text-sm font-bold text-slate-900 dark:text-white">
                            {card.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 leading-snug">
                            {card.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Interactive Selector List */}
          <div className="lg:col-span-6 space-y-3">
            {MECHANISM_STAGES.map((stage) => {
              const selected = stage.id === demoStage;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setDemoStage(stage.id)}
                  className={`w-full text-left rounded-xl border p-5 transition-all cursor-pointer ${
                    selected
                      ? stage.activeCard
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0C121E]/70 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className={`font-display text-base font-bold ${stage.titleColor}`}>
                      {stage.index}. {stage.title}
                    </span>
                    <ArrowRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        selected ? `${stage.titleColor} translate-x-0.5` : 'text-slate-400'
                      }`}
                    />
                  </div>
                  {selected && (
                    <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {stage.summary}
                    </p>
                  )}
                </button>
              );
            })}
          </div>

          {/* Interactive Colourful Artifact Preview Panel */}
          <div
            className={`lg:col-span-6 rounded-2xl border p-7 flex flex-col justify-between transition-colors ${activeStage.panelTint}`}
          >
            <div>
              <div className={`text-xs font-bold mb-2 ${activeStage.titleColor}`}>
                Stage {activeStage.index} Live Artifact
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {activeStage.title}
              </h3>

              {demoStage === 0 && (
                <div className="mt-6 space-y-4">
                  <div className="rounded-xl border border-blue-200 dark:border-blue-800/70 bg-white/90 dark:bg-slate-950/75 p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shrink-0">
                        <Camera className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          Gemini Vision Intake
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          Extracts name, category, color swatch &amp; marks
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      JSON Schema
                    </span>
                  </div>
                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-white/90 dark:bg-slate-950/75 p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shrink-0">
                        <Mic className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          Audio Concierge + TTS
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          Speaks match results aloud via Gemini Audio
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 h-5" aria-hidden="true">
                      {[12, 20, 14, 22, 10, 18].map((h, i) => (
                        <span
                          key={i}
                          className="w-1 rounded-full bg-indigo-500 animate-voice-wave"
                          style={{ height: `${h}px`, animationDelay: `${i * 0.12}s` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {demoStage === 1 && (
                <div className="mt-6 space-y-3 rounded-xl border border-violet-200 dark:border-violet-800/70 bg-white/90 dark:bg-slate-950/75 p-5">
                  {[
                    { label: 'Semantic & Synonym Overlap', val: 92, bar: 'bg-blue-600' },
                    { label: 'Campus Zone Proximity Vector', val: 100, bar: 'bg-emerald-600' },
                    { label: 'Temporal Decay Window', val: 95, bar: 'bg-violet-600' },
                    { label: 'Visual RGB Palette Distance', val: 88, bar: 'bg-amber-500' },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                        <span>{row.label}</span>
                        <span className="font-mono font-bold tabular-nums">{row.val}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.bar}`}
                          style={{ width: `${row.val}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {demoStage === 2 && (
                <div className="mt-6 rounded-xl border border-amber-200 dark:border-amber-800/70 bg-white/90 dark:bg-slate-950/75 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-12 h-12 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-100 dark:bg-slate-800 flex items-center justify-center transition-all ${
                          previewUnveiled ? 'blur-0' : 'blur-sm'
                        }`}
                      >
                        <ShieldCheck className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {previewUnveiled ? 'Owner Verified' : 'Listing Photo Protected'}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          {previewUnveiled
                            ? 'Hidden detail confirmed · Handover cleared'
                            : 'Secret: “photo of a brown dog + metro card”'}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewUnveiled((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      {previewUnveiled ? 'Re-blur' : 'Simulate Pass'}
                    </button>
                  </div>
                </div>
              )}

              {demoStage === 3 && (
                <div className="mt-6 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-white/90 dark:bg-slate-950/75 p-5 flex flex-wrap items-center justify-between gap-5">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      <QrCode className="w-4 h-4" />
                      Digital Custody Pass
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      Cafeteria Front Desk · Verified
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      Finder earns +60 pts (+20 under 24h bonus)
                    </div>
                  </div>
                  <QrCodeBox value="FB-8K2M" size={80} label="Sample Pickup Pass" />
                </div>
              )}
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Real live workspace integration
              </span>
              <button
                type="button"
                onClick={() => onNavigate(activeStage.actionTab)}
                className={`group inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r text-white px-4 py-2 text-xs font-semibold shadow-md ring-1 ring-inset ring-white/20 transition-all hover:-translate-y-0.5 whitespace-nowrap shrink-0 cursor-pointer ${activeStage.ctaGradient}`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                {activeStage.ctaLabel}
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {overviewPage === 3 && (
          <motion.div
            key="overview-page-3"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* PAGE 3: Full-Bleed Colourful Campus Checkpoints Explorer */}
            <section className="w-screen left-1/2 -translate-x-1/2 relative bg-gradient-to-br from-amber-50/75 via-sky-50/60 to-violet-50/75 dark:from-[#12101B] dark:via-[#0A1322] dark:to-[#0A191A] border-b border-slate-200 dark:border-slate-800 py-10 md:py-14">
              <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 mb-1.5">
                      Overview Page 03 · Zone Custody Directory
                    </div>
                    <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white text-balance">
                      Explore Live{' '}
                      <span className="bg-gradient-to-r from-amber-600 via-rose-600 to-indigo-600 dark:from-amber-300 dark:via-rose-300 dark:to-sky-300 bg-clip-text text-transparent">
                        Campus Checkpoints
                      </span>
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 max-w-2xl">
                      Click any campus zone below to file a report pre-tagged to that location or open
                      the full interactive Google Map and 3D Inspector.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('map')}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 px-4 py-2.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Open Interactive Map &amp; 3D
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {ZONES.map((zone, idx) => {
                    const lostCount = state.items.filter(
                      (x) => x.zone === zone && x.type === 'lost' && !x.done
                    ).length;
                    const foundCount = state.items.filter(
                      (x) => x.zone === zone && x.type === 'found' && !x.done
                    ).length;
                    return (
                      <div
                        key={zone}
                        className={`rounded-xl border p-5 transition-all space-y-4 ${ZONE_COLOR_STYLES[idx % ZONE_COLOR_STYLES.length]}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-base font-bold truncate">{zone}</span>
                          <MapPin className="w-4 h-4 opacity-75 shrink-0" />
                        </div>
                        <div className="flex items-center gap-2 text-xs opacity-90 font-mono tabular-nums">
                          <span>{lostCount} lost</span>
                          <span aria-hidden="true">·</span>
                          <span>{foundCount} found</span>
                        </div>
                        <div className="pt-2 border-t border-current/15 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onStartReport('lost', zone)}
                            className="flex-1 rounded-lg bg-white/85 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer"
                          >
                            Report Lost
                          </button>
                          <button
                            type="button"
                            onClick={() => onStartReport('found', zone)}
                            className="flex-1 rounded-lg bg-slate-900/10 dark:bg-white/10 hover:bg-slate-900/20 dark:hover:bg-white/20 px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Log Found
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom 3-Page Prev / Next Bar */}
      <div className="w-screen left-1/2 -translate-x-1/2 relative -mb-8 md:-mb-12 bg-white dark:bg-[#070B12]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 lg:px-10 py-6 flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            disabled={overviewPage === 1}
            onClick={() => goToOverviewPage((overviewPage - 1) as 1 | 2 | 3)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Previous Page
          </button>

          <div className="flex items-center gap-2">
            {OVERVIEW_PAGES.map((p) => {
              const active = overviewPage === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => goToOverviewPage(p.id)}
                  aria-label={`Go to Overview page ${p.id}: ${p.label}`}
                  className={`rounded-lg px-3 py-1.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p.id}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={overviewPage === 3}
            onClick={() => goToOverviewPage((overviewPage + 1) as 1 | 2 | 3)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            Next Page
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
