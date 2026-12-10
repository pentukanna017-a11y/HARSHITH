import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mic,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { synthesizeSpeech } from '../lib/api';
import type { PrimaryTab } from '../types';
import { QrCodeBox } from './QrCodeBox';

interface IntroVideoModalProps {
  open: boolean;
  onClose: () => void;
  onJumpToTab: (tab: PrimaryTab) => void;
}

interface VideoChapter {
  id: number;
  title: string;
  shortLabel: string;
  accentClass: string;
  subtitle: string;
  caption: string;
  narration: string;
  actionLabel: string;
  targetTab: PrimaryTab;
}

const SCENE_DURATION_MS = 6000;
const TOTAL_DURATION_MS = SCENE_DURATION_MS * 4;

const CHAPTERS: VideoChapter[] = [
  {
    id: 0,
    title: 'Snap a Photo or Speak One Sentence',
    shortLabel: '01 Report',
    accentClass: 'text-sky-300',
    subtitle: 'Step 1 · Multimodal Intake',
    caption:
      'Open Report Studio to upload an item photo or hold the mic button. Gemini Vision & Voice automatically fill category, color palette, campus zone, and a hidden verification detail.',
    narration:
      'Step one. Snap a photo or speak one sentence in Report Studio. FindBack automatically extracts the item name, color signature, campus zone, and a confidential security detail.',
    actionLabel: 'Open Report Studio',
    targetTab: 'report',
  },
  {
    id: 1,
    title: 'Multi-Agent Spatial & Semantic Matching',
    shortLabel: '02 AI Match',
    accentClass: 'text-cyan-300',
    subtitle: 'Step 2 · Instant Ranking',
    caption:
      'Every lost search is automatically scored across four live signals: description semantics, campus building proximity, time window, and visual RGB palette distance.',
    narration:
      'Step two. Our matching agent scores lost and found reports across description semantics, campus zone distance, timing, and visual color signatures.',
    actionLabel: 'View Live Matches',
    targetTab: 'matches',
  },
  {
    id: 2,
    title: 'Zero-Leak Ownership Verification',
    shortLabel: '03 Verify',
    accentClass: 'text-amber-300',
    subtitle: 'Step 3 · Anti-Fraud Shield',
    caption:
      'Found item photos stay veiled behind a privacy blur so impostors cannot copy visual details. Claimants answer the finder’s secret question; AI validates meaning in natural language.',
    narration:
      'Step three. Found photos stay hidden until ownership is proven. Answer the confidential security prompt to unlock the photo and prevent false claims.',
    actionLabel: 'Try Verification',
    targetTab: 'matches',
  },
  {
    id: 3,
    title: 'QR Custody Pass & Finder Rewards',
    shortLabel: '04 Pickup & Points',
    accentClass: 'text-emerald-300',
    subtitle: 'Step 4 · Verified Handover',
    caption:
      'Verified owners receive an official scannable QR pickup pass for the holding campus desk, while honest finders earn points, unlock badges, and climb the campus leaderboard.',
    narration:
      'Step four. Once verified, you receive a scannable QR pickup pass for the campus desk, and the honest finder earns reward points on the leaderboard.',
    actionLabel: 'Explore Rewards',
    targetTab: 'rewards',
  },
];

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function IntroVideoModal({ open, onClose, onJumpToTab }: IntroVideoModalProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenSceneRef = useRef<number>(-1);

  const currentSceneIdx = Math.min(3, Math.floor(elapsedMs / SCENE_DURATION_MS));
  const sceneProgress = Math.min(
    1,
    Math.max(0, (elapsedMs - currentSceneIdx * SCENE_DURATION_MS) / SCENE_DURATION_MS)
  );
  const totalProgressPct = Math.min(100, (elapsedMs / TOTAL_DURATION_MS) * 100);
  const chapter = CHAPTERS[currentSceneIdx];

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
  }, []);

  // Reset timeline whenever modal opens
  useEffect(() => {
    if (open) {
      setElapsedMs(0);
      setIsPlaying(true);
      lastSpokenSceneRef.current = -1;
    } else {
      stopAudio();
    }
  }, [open, stopAudio]);

  // Smooth playback clock
  useEffect(() => {
    if (!open || !isPlaying) return;
    let lastTick = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const delta = now - lastTick;
      lastTick = now;
      setElapsedMs((prev) => {
        const next = prev + delta;
        if (next >= TOTAL_DURATION_MS) {
          setIsPlaying(false);
          return TOTAL_DURATION_MS;
        }
        return next;
      });
    }, 50);
    return () => window.clearInterval(id);
  }, [open, isPlaying]);

  // Optional Gemini Voice Narration per scene
  useEffect(() => {
    if (!open || !voiceEnabled) {
      stopAudio();
      return;
    }
    if (lastSpokenSceneRef.current === currentSceneIdx) return;
    lastSpokenSceneRef.current = currentSceneIdx;
    let cancelled = false;

    async function speak() {
      setVoiceLoading(true);
      try {
        stopAudio();
        const res = await synthesizeSpeech(CHAPTERS[currentSceneIdx].narration);
        if (cancelled) return;
        const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
        audioRef.current = audio;
        await audio.play().catch(() => {
          // Autoplay may be blocked if user hasn't interacted yet
        });
      } catch {
        // Silent fallback if TTS unavailable
      } finally {
        if (!cancelled) setVoiceLoading(false);
      }
    }
    speak();

    return () => {
      cancelled = true;
    };
  }, [open, voiceEnabled, currentSceneIdx, stopAudio]);

  // Keyboard shortcuts (Escape to close, Space to toggle play/pause)
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === ' ' && (e.target as HTMLElement)?.tagName !== 'BUTTON') {
        e.preventDefault();
        togglePlay();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function togglePlay() {
    if (elapsedMs >= TOTAL_DURATION_MS) {
      setElapsedMs(0);
      lastSpokenSceneRef.current = -1;
      setIsPlaying(true);
    } else {
      setIsPlaying((p) => !p);
    }
  }

  function jumpToScene(idx: number) {
    lastSpokenSceneRef.current = -1;
    setElapsedMs(idx * SCENE_DURATION_MS);
    setIsPlaying(true);
  }

  function handleScrub(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    lastSpokenSceneRef.current = -1;
    setElapsedMs(ratio * TOTAL_DURATION_MS);
  }

  function handleActionJump(tab: PrimaryTab) {
    stopAudio();
    onClose();
    onJumpToTab(tab);
  }

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="intro-video-title"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-950/75 backdrop-blur-md"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 8 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B111E] text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Modal Header */}
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                <Play className="w-4 h-4 fill-current" />
              </div>
              <div className="min-w-0">
                <h2
                  id="intro-video-title"
                  className="font-display text-base sm:text-lg font-bold tracking-tight truncate"
                >
                  How to Use{' '}
                  <span className="bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-500 bg-clip-text text-transparent">
                    FindBack
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  24-second interactive product walkthrough
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setVoiceEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  voiceEnabled
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                }`}
              >
                {voiceLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : voiceEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {voiceEnabled ? 'Voice On' : 'Narrate'}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close product walkthrough"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Skip to App
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Animated Video Viewport */}
          <div className="relative bg-[#070B12] text-white px-5 sm:px-8 py-6 sm:py-8 overflow-hidden border-b border-slate-800">
            {/* Subtle Ambient Grid & Scan Line */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-architectural-grid opacity-30"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-blue-500/15 to-transparent animate-scan-sweep"
            />

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-12 gap-6 items-center min-h-[260px] sm:min-h-[280px]">
              {/* Left Narrative Column */}
              <div className="md:col-span-5 space-y-3">
                <div className={`text-xs font-semibold tracking-wide ${chapter.accentClass}`}>
                  {chapter.subtitle}
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-white">
                  {chapter.title}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">{chapter.caption}</p>
                <div className="pt-2 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleActionJump(chapter.targetTab)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 text-xs font-semibold shadow-md shadow-blue-600/25 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {chapter.actionLabel}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Right Live Animated Demo Screen */}
              <div className="md:col-span-7">
                <AnimatePresence mode="wait">
                  {currentSceneIdx === 0 && (
                    <motion.div
                      key="scene-0"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -18 }}
                      transition={{ duration: 0.28 }}
                      className="rounded-xl border border-slate-700/80 bg-[#0D1526] p-5 space-y-4 shadow-xl"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                            <Camera className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-sky-300">
                              Vision &amp; Voice Intake
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Live AI extraction preview
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 h-5" aria-hidden="true">
                          {[10, 18, 13, 20, 9, 16].map((h, i) => (
                            <span
                              key={i}
                              className="w-1 rounded-full bg-sky-400 animate-voice-wave"
                              style={{ height: `${h}px`, animationDelay: `${i * 0.1}s` }}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-800 bg-slate-950/80 p-3 flex items-center gap-2.5 text-xs text-slate-200">
                        <Mic className="w-4 h-4 text-sky-400 shrink-0" />
                        <span>
                          “I lost my brown leather wallet near Cafeteria around 1:30 PM…”
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 text-xs">
                        {[
                          ['Item', 'Brown Leather Wallet', 'text-amber-300', 0.12],
                          ['Zone', 'Cafeteria', 'text-cyan-300', 0.28],
                          ['Color', 'Warm Cognac Brown', 'text-orange-300', 0.44],
                          ['Secret Cue', 'Photo of brown dog', 'text-emerald-300', 0.62],
                        ].map(([k, v, cls, threshold]) => {
                          const visible = sceneProgress >= (threshold as number);
                          return (
                            <div
                              key={String(k)}
                              className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-2 transition-opacity duration-300"
                              style={{ opacity: visible ? 1 : 0.35 }}
                            >
                              <div className="text-[10px] text-slate-400">{k}</div>
                              <div className={`font-semibold truncate ${cls}`}>
                                {visible ? v : 'Detecting…'}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}

                  {currentSceneIdx === 1 && (
                    <motion.div
                      key="scene-1"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -18 }}
                      transition={{ duration: 0.28 }}
                      className="rounded-xl border border-slate-700/80 bg-[#0D1526] p-5 space-y-4 shadow-xl"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-cyan-600 text-white flex items-center justify-center">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-xs font-bold text-cyan-300">
                              Matching Engine Scoring
                            </div>
                            <div className="text-[11px] text-slate-400">
                              Comparing against Cafeteria Desk #2
                            </div>
                          </div>
                        </div>
                        <div className="font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                          {Math.min(94, Math.round(45 + sceneProgress * 49))}%
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {[
                          ['Semantic Overlap', 92, 'bg-blue-500'],
                          ['Campus Proximity', 100, 'bg-cyan-400'],
                          ['Time Decay Window', 95, 'bg-emerald-400'],
                          ['Visual Color Palette', 88, 'bg-amber-400'],
                        ].map(([label, target, barCls]) => {
                          const pct = Math.min(
                            Number(target),
                            Math.round(Number(target) * Math.min(1, sceneProgress * 1.45))
                          );
                          return (
                            <div key={String(label)} className="space-y-1">
                              <div className="flex justify-between text-[11px] text-slate-300">
                                <span>{label}</span>
                                <span className="font-mono tabular-nums">{pct}%</span>
                              </div>
                              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-150 ${barCls}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}

                  {currentSceneIdx === 2 && (
                    <motion.div
                      key="scene-2"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -18 }}
                      transition={{ duration: 0.28 }}
                      className="rounded-xl border border-slate-700/80 bg-[#0D1526] p-5 space-y-4 shadow-xl"
                    >
                      {(() => {
                        const unlocked = sceneProgress >= 0.58;
                        return (
                          <>
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-3">
                                <div
                                  className={`w-12 h-12 rounded-xl border flex items-center justify-center transition-all duration-300 ${
                                    unlocked
                                      ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-400'
                                      : 'border-amber-500/50 bg-slate-900 text-amber-300 blur-[2px]'
                                  }`}
                                >
                                  {unlocked ? (
                                    <Eye className="w-5 h-5" />
                                  ) : (
                                    <EyeOff className="w-5 h-5" />
                                  )}
                                </div>
                                <div>
                                  <div
                                    className={`text-xs font-bold ${
                                      unlocked ? 'text-emerald-300' : 'text-amber-300'
                                    }`}
                                  >
                                    {unlocked
                                      ? 'Ownership Verified · Photo Unveiled'
                                      : 'Found Photo Veiled Against Fraud'}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    Challenge: “What photo or card is tucked inside?”
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="rounded-lg border border-slate-800 bg-slate-950/90 p-3 text-xs space-y-1.5">
                              <div className="text-[10px] text-slate-400">Claimant Answer</div>
                              <div className="font-mono text-slate-100">
                                {sceneProgress < 0.25
                                  ? 'Typing verification secret…'
                                  : '“A small brown dog photo and metro transit card”'}
                              </div>
                            </div>

                            <div
                              className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 transition-colors ${
                                unlocked
                                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                  : 'border-slate-800 bg-slate-900/70 text-slate-400'
                              }`}
                            >
                              {unlocked ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                  <span>Gemini Semantic Check: Match Confirmed (3 tries max)</span>
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-4 h-4 shrink-0 text-amber-400" />
                                  <span>Checking answer against confidential finder note…</span>
                                </>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </motion.div>
                  )}

                  {currentSceneIdx === 3 && (
                    <motion.div
                      key="scene-3"
                      initial={{ opacity: 0, x: 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -18 }}
                      transition={{ duration: 0.28 }}
                      className="rounded-xl border border-emerald-500/40 bg-[#0B1717] p-5 flex flex-wrap items-center justify-between gap-4 shadow-xl"
                    >
                      <div className="space-y-2.5 flex-1 min-w-[200px]">
                        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                          <QrCode className="w-4 h-4" />
                          Official Pickup Pass Issued
                        </div>
                        <div className="text-base font-bold text-white">
                          Brown Leather Wallet · Cafeteria Desk
                        </div>
                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 flex items-center gap-2 text-xs text-amber-300">
                          <Trophy className="w-4 h-4 shrink-0" />
                          <span>Finder Aarav Patel awarded +60 pts</span>
                        </div>
                      </div>
                      <QrCodeBox value="FB-8K2M" size={96} label="Demo Pickup Pass FB-8K2M" />
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

          {/* Interactive Video Timeline & Player Controls */}
          <div className="px-5 sm:px-6 py-4 bg-slate-50 dark:bg-[#090E1A] space-y-3">
            {/* Clickable Scrub Bar */}
            <div
              role="slider"
              tabIndex={0}
              aria-label="Walkthrough video timeline"
              aria-valuemin={0}
              aria-valuemax={24}
              aria-valuenow={Math.round(elapsedMs / 1000)}
              onClick={handleScrub}
              className="relative h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 cursor-pointer overflow-hidden group"
            >
              <div
                className="h-full bg-gradient-to-r from-blue-600 via-cyan-500 to-emerald-500 transition-[width] duration-75"
                style={{ width: `${totalProgressPct}%` }}
              />
              {/* Chapter Divider Ticks */}
              {[25, 50, 75].map((pct) => (
                <span
                  key={pct}
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 w-0.5 bg-white/80 dark:bg-slate-950"
                  style={{ left: `${pct}%` }}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {/* Play/Pause, Restart, Timer */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label={isPlaying ? 'Pause guide' : 'Play guide'}
                  className="w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => jumpToScene(0)}
                  aria-label="Restart walkthrough"
                  className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  {formatClock(elapsedMs)} / {formatClock(TOTAL_DURATION_MS)}
                </span>
              </div>

              {/* Chapter Quick-Select Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {CHAPTERS.map((ch) => {
                  const active = ch.id === currentSceneIdx;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => jumpToScene(ch.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-slate-900 dark:bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-500'
                      }`}
                    >
                      {ch.shortLabel}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:opacity-90 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Using App
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
