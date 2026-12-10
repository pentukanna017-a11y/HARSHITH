import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  ExternalLink,
  EyeOff,
  Loader2,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  recordSqlDecisionAudit,
  runDecisionTriage,
  runRecoveryPlaybook,
  runSemanticAudit,
  runVectorSearch,
  submitClaim,
} from '../lib/api';
import { auth } from '../lib/firebase';
import { findMatchesFor } from '../lib/matching';
import { getCategoryNameColor, getZoneNameColor } from '../lib/colorStyles';
import type {
  DecisionTriageResult,
  ItemReport,
  RecoveryPlaybookResult,
  SemanticAuditResult,
  StoreState,
  VectorSearchResponse,
} from '../types';
import { CategoryIcon } from './CategoryGlyph';
import { QrCodeBox } from './QrCodeBox';

interface MatchesWorkbenchProps {
  state: StoreState;
  onStateUpdate: (state: StoreState, hotAgents?: string[]) => void;
  onReportLost: () => void;
  onToast: (msg: string) => void;
}

interface VerifiedReceipt {
  code: string;
  itemName: string;
  pickupLocation: string;
  reason: string;
}

export function MatchesWorkbench({
  state,
  onStateUpdate,
  onReportLost,
  onToast,
}: MatchesWorkbenchProps) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [audits, setAudits] = useState<Record<string, SemanticAuditResult>>({});
  const [decisions, setDecisions] = useState<Record<string, DecisionTriageResult>>({});
  const [vectorScans, setVectorScans] = useState<Record<number, VectorSearchResponse>>({});
  const [playbooks, setPlaybooks] = useState<Record<number, RecoveryPlaybookResult>>({});
  const [auditingKey, setAuditingKey] = useState<string | null>(null);
  const [decidingKey, setDecidingKey] = useState<string | null>(null);
  const [scanningLostId, setScanningLostId] = useState<number | null>(null);
  const [playbookLostId, setPlaybookLostId] = useState<number | null>(null);
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [recentReceipts, setRecentReceipts] = useState<VerifiedReceipt[]>([]);

  const activeLost = state.items.filter((x) => x.type === 'lost' && !x.done);

  async function handleRunAudit(lost: ItemReport, found: ItemReport) {
    const key = `${lost.id}-${found.id}`;
    setAuditingKey(key);
    try {
      const audit = await runSemanticAudit(lost.id, found.id);
      setAudits((prev) => ({ ...prev, [key]: audit }));
      onToast(`Deep AI audit complete (${audit.semanticScore}% semantic match).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Semantic audit failed.');
    } finally {
      setAuditingKey(null);
    }
  }

  async function handleRunDecision(lost: ItemReport, found: ItemReport) {
    const key = `${lost.id}-${found.id}`;
    setDecidingKey(key);
    try {
      const decision = await runDecisionTriage({ lostId: lost.id, foundId: found.id });
      setDecisions((prev) => ({ ...prev, [key]: decision }));
      if (auth.currentUser && decision.genuineMatch && decision.routingAction && decision.priorityRubric) {
        void recordSqlDecisionAudit({
          lostItemName: lost.name,
          foundItemName: found.name,
          noulProb: decision.genuineMatch.probability.toFixed(2),
          triageChoice: decision.routingAction.choice,
          rubricScore: decision.priorityRubric.score.toFixed(2),
        }).catch(() => {});
      }
      onToast('Calibrated Decisions API score computed.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Decision triage failed.');
    } finally {
      setDecidingKey(null);
    }
  }

  async function handleVectorScan(lost: ItemReport) {
    setScanningLostId(lost.id);
    try {
      const res = await runVectorSearch(lost.id);
      setVectorScans((prev) => ({ ...prev, [lost.id]: res }));
      onToast(`Vector scan complete (${res.dimensions}-dim embeddings).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Embedding search failed.');
    } finally {
      setScanningLostId(null);
    }
  }

  async function handlePlaybook(lost: ItemReport) {
    setPlaybookLostId(lost.id);
    try {
      const res = await runRecoveryPlaybook(lost.id);
      setPlaybooks((prev) => ({ ...prev, [lost.id]: res }));
      onToast(`Recovery playbook generated (${res.riskLevel} risk).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Recovery playbook failed.');
    } finally {
      setPlaybookLostId(null);
    }
  }

  async function handleClaim(lost: ItemReport, found: ItemReport) {
    const key = `${lost.id}-${found.id}`;
    const answer = (answers[key] || '').trim();
    if (!answer) {
      onToast('Describe a private detail of your item first.');
      return;
    }

    setClaimingKey(key);
    try {
      const res = await submitClaim(lost.id, found.id, answer);
      onStateUpdate(
        res.state,
        res.verified
          ? ['Verification agent', 'Reward agent', 'Recovery agent']
          : ['Verification agent']
      );

      if (res.verified && res.code) {
        setRecentReceipts((prev) => [
          {
            code: res.code!,
            itemName: found.name,
            pickupLocation: res.pickupLocation || `${found.contact} (${found.zone})`,
            reason: res.reason,
          },
          ...prev,
        ]);
        onToast(`Ownership verified! Pickup code ${res.code} issued.`);
      } else {
        onToast(
          res.locked
            ? 'Claim locked after 3 failed checks. Visit desk with campus ID.'
            : `${res.reason} (${3 - (res.tries || 1)} tries remaining)`
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Verification request failed.');
    } finally {
      setClaimingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Matches &amp; Ownership Verification
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Found photos remain blurred until ownership is verified against the finder’s confidential
            record.
          </p>
        </div>
        <button
          type="button"
          onClick={onReportLost}
          className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          Report Another Lost Item
        </button>
      </div>

      {/* Newly Issued QR Pickup Passes */}
      {recentReceipts.map((receipt) => (
        <div
          key={receipt.code}
          className="rounded-2xl border border-emerald-300 dark:border-emerald-700/60 bg-white dark:bg-[#0C1514] overflow-hidden shadow-sm"
        >
          <div className="bg-emerald-600 dark:bg-emerald-700/80 px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-white">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Verified Ownership · Official Handover Pass
            </span>
            <span className="font-mono tracking-wider tabular-nums">{receipt.code}</span>
          </div>
          <div className="p-6 flex flex-wrap items-center justify-between gap-6">
            <div className="space-y-2 flex-1 min-w-[240px]">
              <h3 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                {receipt.itemName}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Pickup Desk</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {receipt.pickupLocation}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block">Verification Verdict</span>
                  <span className="font-medium text-emerald-700 dark:text-emerald-400">
                    {receipt.reason}
                  </span>
                </div>
              </div>
            </div>
            <QrCodeBox value={receipt.code} size={98} label={`Pickup code ${receipt.code}`} />
          </div>
        </div>
      ))}

      {activeLost.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-10 text-center space-y-3">
          <ShieldCheck className="w-10 h-10 text-emerald-500 mx-auto" />
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            No active lost reports pending
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Report a lost item by voice, photo, or form to rank matching items across campus desks.
          </p>
          <button
            type="button"
            onClick={onReportLost}
            className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer"
          >
            Submit Lost Report
          </button>
        </div>
      ) : (
        activeLost.map((lost) => {
          const candidates = findMatchesFor(lost, state.items);
          const vectorScan = vectorScans[lost.id];
          const playbook = playbooks[lost.id];

          return (
            <section
              key={lost.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Lost report · {lost.cat} ·{' '}
                    <span className={`font-semibold ${getZoneNameColor(lost.zone)}`}>{lost.zone}</span> ·{' '}
                    {new Date(lost.time).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  <h3 className={`font-display text-xl font-bold mt-0.5 ${getCategoryNameColor(lost.cat)}`}>
                    {lost.name}
                  </h3>
                  {lost.desc && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{lost.desc}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleVectorScan(lost)}
                    disabled={scanningLostId === lost.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-500 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {scanningLostId === lost.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Compass className="w-3.5 h-3.5 text-violet-500" />
                    )}
                    Vector Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => handlePlaybook(lost)}
                    disabled={playbookLostId === lost.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {playbookLostId === lost.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    Safety Playbook
                  </button>
                  <div className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-400 tabular-nums pl-1">
                    {candidates.length} candidate{candidates.length === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              {vectorScan && (
                <div className="rounded-xl border border-violet-200 dark:border-violet-900/60 bg-violet-50/50 dark:bg-violet-950/20 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-violet-800 dark:text-violet-300">
                    <span>Gemini Embedding-2 Cosine Similarity ({vectorScan.dimensions}-dim)</span>
                    <span className="font-mono">{vectorScan.hits.length} ranked</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {vectorScan.hits.slice(0, 4).map((h) => (
                      <div
                        key={h.foundId}
                        className="rounded-lg bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 dark:text-white truncate">{h.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">{h.semanticHint}</div>
                        </div>
                        <span className="font-mono font-bold text-violet-600 dark:text-violet-400 shrink-0">
                          {h.cosineScore}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {playbook && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    <span>Google Search Grounded Safety Playbook</span>
                    <span className="font-mono">{playbook.riskLevel} Risk</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">{playbook.summary}</p>
                  {playbook.urgentSteps.length > 0 && (
                    <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {playbook.urgentSteps.map((st, idx) => (
                        <li key={idx}>{st}</li>
                      ))}
                    </ul>
                  )}
                  {playbook.sources.length > 0 && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {playbook.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {src.title}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {candidates.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No &ge;42% matches yet. Matching Agent continues scanning incoming found reports.
                </p>
              ) : (
                <div className="space-y-4">
                  {candidates.map(({ item: found, score, reasons }) => {
                    const pairKey = `${lost.id}-${found.id}`;
                    const tries = state.tries[pairKey] || 0;
                    const locked = tries >= 3;
                    const audit = audits[pairKey];
                    const decision = decisions[pairKey];
                    const totalPct = Math.round(score.tot * 100);

                    return (
                      <div
                        key={found.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-5 space-y-4"
                      >
                        {/* Candidate Header */}
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="flex items-start gap-4 min-w-0 flex-1">
                            {found.src ? (
                              <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                                <img
                                  src={found.src}
                                  alt="Protected item photo hidden until ownership verified"
                                  className="w-full h-full object-cover blur-md scale-110"
                                  referrerPolicy="no-referrer"
                                />
                                <div
                                  className="absolute inset-0 bg-slate-900/35 flex items-center justify-center text-white"
                                  title="Photo concealed until verified"
                                >
                                  <EyeOff className="w-4 h-4" />
                                </div>
                              </div>
                            ) : (
                              <div className="w-16 h-16 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                                <CategoryIcon category={found.cat} className="w-7 h-7" />
                              </div>
                            )}

                            <div className="min-w-0">
                              <div className={`text-base font-bold ${getCategoryNameColor(found.cat)}`}>
                                {found.name}
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                                Found at{' '}
                                <span className={`font-semibold ${getZoneNameColor(found.zone)}`}>
                                  {found.zone}
                                </span>{' '}
                                · Held by {found.contact}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                                Signals: {reasons.join(' · ') || 'category and time window'}
                              </div>
                            </div>
                          </div>

                          {/* Actions & Radial Score */}
                          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRunDecision(lost, found)}
                              disabled={decidingKey === pairKey}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-indigo-500 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {decidingKey === pairKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Scale className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              )}
                              Decision Score
                            </button>

                            <button
                              type="button"
                              onClick={() => handleRunAudit(lost, found)}
                              disabled={auditingKey === pairKey}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              {auditingKey === pairKey ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              )}
                              AI Match Audit
                            </button>

                            <div
                              className="w-14 h-14 rounded-full flex items-center justify-center shrink-0"
                              style={{
                                background: `conic-gradient(#10b981 ${totalPct}%, rgba(148,163,184,0.22) 0)`,
                              }}
                              aria-label={`Match score ${totalPct}%`}
                            >
                              <div className="w-11 h-11 rounded-full bg-slate-50 dark:bg-slate-950 flex items-center justify-center font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                {totalPct}%
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* 4-Factor Breakdown */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          {[
                            ['Photo', score.img],
                            ['Description', score.text],
                            ['Campus Zone', score.loc],
                            ['Time Window', score.time],
                          ].map(([label, val]) => {
                            const num = typeof val === 'number' ? Math.round(val * 100) : null;
                            return (
                              <div key={String(label)} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                                  <span>{label}</span>
                                  <span className="font-mono tabular-nums">
                                    {num == null ? 'no photo' : `${num}%`}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full bg-blue-600 dark:bg-blue-500"
                                    style={{ width: `${num ?? 0}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Calibrated Decisions API Result */}
                        {decision && (
                          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            {decision.genuineMatch && (
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Genuine Match (noul)</div>
                                <div className="font-mono font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
                                  {Math.round(decision.genuineMatch.probability * 100)}% likelihood
                                </div>
                              </div>
                            )}
                            {decision.routingAction && (
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Routing Choice</div>
                                <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                                  {decision.routingAction.choice} ({Math.round(decision.routingAction.confidence * 100)}%)
                                </div>
                              </div>
                            )}
                            {decision.priorityRubric && (
                              <div>
                                <div className="text-slate-500 dark:text-slate-400">Urgency Score</div>
                                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                                  {decision.priorityRubric.score.toFixed(2)}/3 — {decision.priorityRubric.topLabel.split(':')[0]}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Gemini Explainable Audit */}
                        {audit && (
                          <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/60 dark:bg-blue-950/25 p-4 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-blue-800 dark:text-blue-300">
                              <span>Gemini Semantic Match Audit</span>
                              <span className="font-mono tabular-nums">
                                Semantic {audit.semanticScore}% · Visual {audit.visualConsistency}%
                              </span>
                            </div>
                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                              {audit.reasoningSummary}
                            </p>
                            {audit.sharedSignals.length > 0 && (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                                Confirmed cues: {audit.sharedSignals.join(' · ')}
                              </div>
                            )}
                            {audit.discrepancies.length > 0 && (
                              <div className="text-[11px] text-amber-700 dark:text-amber-400">
                                Checkpoints: {audit.discrepancies.join(' · ')}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Verification Claim Form */}
                        {locked ? (
                          <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3.5 flex items-center gap-3 text-xs text-rose-800 dark:text-rose-300">
                            <Lock className="w-4 h-4 shrink-0" />
                            <span>
                              Claim locked after 3 failed verification attempts. Escalated to staff —
                              visit {found.contact} with photo ID.
                            </span>
                          </div>
                        ) : (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                            <label
                              htmlFor={`claim-${pairKey}`}
                              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                            >
                              {audit?.challengeQuestion ||
                                'Ownership challenge: describe a private detail (sticker, wallpaper, keychain, or contents) not listed publicly.'}
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <input
                                id={`claim-${pairKey}`}
                                value={answers[pairKey] || ''}
                                onChange={(e) =>
                                  setAnswers((prev) => ({ ...prev, [pairKey]: e.target.value }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleClaim(lost, found);
                                  }
                                }}
                                placeholder="e.g. photo of a brown dog and metro card inside"
                                className="flex-1 min-w-[220px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <button
                                type="button"
                                onClick={() => handleClaim(lost, found)}
                                disabled={claimingKey === pairKey}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {claimingKey === pairKey ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                )}
                                Verify &amp; Claim
                              </button>
                            </div>
                            {tries > 0 && (
                              <div className="inline-flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                {3 - tries} verification attempt{3 - tries === 1 ? '' : 's'} remaining
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })
      )}
    </div>
  );
}
