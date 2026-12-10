import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Database,
  FileText,
  Loader2,
  Moon,
  RotateCcw,
  Search,
  Send,
  Sun,
} from 'lucide-react';
import { resetDemoState, runInvestigatorAgent } from '../lib/api';
import { ZONES, computeFinderPoints } from '../lib/matching';
import { getCategoryNameColor } from '../lib/colorStyles';
import type { ConsoleSubTab, InvestigatorResponse, StoreState } from '../types';
import { AccountLedgerPanel } from './AccountLedgerPanel';
import { CategoryIcon } from './CategoryGlyph';
import { QrCodeBox } from './QrCodeBox';

interface OperationsConsoleProps {
  state: StoreState;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onStateUpdate: (state: StoreState) => void;
  onToast: (msg: string) => void;
  onOpenAuthModal?: () => void;
}

export function OperationsConsole({
  state,
  theme,
  onToggleTheme,
  onStateUpdate,
  onToast,
  onOpenAuthModal,
}: OperationsConsoleProps) {
  const [subTab, setSubTab] = useState<ConsoleSubTab>('analytics');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'lost' | 'found' | 'done'>('all');
  const [agentFilter, setAgentFilter] = useState<string>('all');
  const [confirmReset, setConfirmReset] = useState(false);
  const [invQuery, setInvQuery] = useState(
    'Which lost reports have the highest match scores right now and where should claimants pick them up?'
  );
  const [invLoading, setInvLoading] = useState(false);
  const [invResult, setInvResult] = useState<InvestigatorResponse | null>(null);

  const lostItems = state.items.filter((x) => x.type === 'lost');
  const returnedLost = lostItems.filter((x) => x.done);
  const recoveryRate =
    lostItems.length > 0 ? Math.round((returnedLost.length / lostItems.length) * 100) : 0;

  const zoneCounts: Record<string, number> = {};
  ZONES.forEach((z) => {
    zoneCounts[z] = state.items.filter((x) => x.zone === z).length;
  });
  const maxZoneCount = Math.max(1, ...Object.values(zoneCounts));

  const catCounts: Record<string, number> = {};
  lostItems.forEach((x) => {
    catCounts[x.cat] = (catCounts[x.cat] || 0) + 1;
  });
  const topLostCat = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || '—';

  const fraudFlags = Object.entries(state.tries).filter(([, v]) => v >= 2);

  const uniqueFinders = Array.from(
    new Set(state.items.filter((x) => x.type === 'found').map((x) => x.contact))
  )
    .map((name) => ({ name, points: computeFinderPoints(name, state.items) }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 5);

  const filteredItems = state.items
    .slice()
    .reverse()
    .filter((item) => {
      if (statusFilter === 'lost' && (item.type !== 'lost' || item.done)) return false;
      if (statusFilter === 'found' && (item.type !== 'found' || item.done)) return false;
      if (statusFilter === 'done' && !item.done) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.zone.toLowerCase().includes(q) ||
          item.cat.toLowerCase().includes(q) ||
          item.contact.toLowerCase().includes(q)
        );
      }
      return true;
    });

  const alertLogs = state.log.filter((l) =>
    /Notification|Recovery|Reward|Verification/.test(l.agent)
  );

  const filteredLogs =
    agentFilter === 'all' ? state.log : state.log.filter((l) => l.agent === agentFilter);

  async function handleReset() {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    try {
      const next = await resetDemoState();
      onStateUpdate(next);
      setConfirmReset(false);
      onToast('Workspace cleared. Ready to use from scratch.');
    } catch {
      onToast('Failed to reset state.');
    }
  }

  async function handleRunInvestigator(e: React.FormEvent) {
    e.preventDefault();
    if (!invQuery.trim()) return;
    setInvLoading(true);
    try {
      const res = await runInvestigatorAgent(invQuery.trim());
      setInvResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Investigator query failed.');
    } finally {
      setInvLoading(false);
    }
  }

  const navItems: { id: ConsoleSubTab; label: string; icon: typeof BarChart3 }[] = [
    { id: 'analytics', label: 'Analytics & Fraud', icon: BarChart3 },
    { id: 'investigator', label: 'AI Investigator', icon: Bot },
    { id: 'account', label: 'Account & SQL Ledger', icon: Database },
    { id: 'items', label: 'All Reports', icon: FileText },
    { id: 'alerts', label: 'Alerts', icon: Bell },
    { id: 'logs', label: 'Agent Trace', icon: Activity },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* 240px-style Workspace Rail */}
      <aside className="lg:col-span-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-4 space-y-4">
        <div className="px-2 pt-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Operations Console
          </div>
          <div className="font-display text-base font-bold text-slate-900 dark:text-white mt-0.5">
            {state.campusName}
          </div>
        </div>

        <nav className="space-y-1" aria-label="Console views">
          {navItems.map(({ id, label, icon: Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>Appearance</span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {theme === 'dark' ? (
                <>
                  <Moon className="w-3.5 h-3.5" /> Dark
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5" /> Light
                </>
              )}
            </span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className={`w-full flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              confirmReset
                ? 'border-rose-500 bg-rose-600 text-white'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {confirmReset ? 'Tap again to clear all' : 'Clear Workspace'}
          </button>
        </div>
      </aside>

      {/* Main Workspace Panel */}
      <div className="lg:col-span-9 space-y-6">
        {subTab === 'analytics' && (
          <>
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Recovery Rate</div>
                <div className="font-display text-3xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                  {recoveryRate}%
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Most Lost Category</div>
                <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1.5 truncate">
                  {topLostCat}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Total Reports</div>
                <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {state.items.length}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
                <div className="text-xs text-slate-500 dark:text-slate-400">Fraud Flags</div>
                <div className="font-display text-3xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
                  {fraudFlags.length}
                </div>
              </div>
            </section>

            {/* Zone Heatmap & Category Breakdown */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              <section className="xl:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Zone Activity Heatmap
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Report volume across campus checkpoints
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {ZONES.map((z) => {
                    const count = zoneCounts[z] || 0;
                    const intensity = count / maxZoneCount;
                    return (
                      <div
                        key={z}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4"
                        style={{
                          backgroundColor:
                            theme === 'dark'
                              ? `rgba(37, 99, 235, ${0.06 + intensity * 0.28})`
                              : `rgba(37, 99, 235, ${0.03 + intensity * 0.16})`,
                        }}
                      >
                        <div className="text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                          {z}
                        </div>
                        <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                          {count}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="xl:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    Category Distribution
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Active reports by item class
                  </p>
                </div>
                {state.items.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No reports logged yet. Category breakdown appears as items are added.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {Object.entries(
                      state.items.reduce<Record<string, number>>((acc, item) => {
                        acc[item.cat] = (acc[item.cat] || 0) + 1;
                        return acc;
                      }, {})
                    )
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 6)
                      .map(([category, cnt]) => {
                        const pct = Math.round((cnt / Math.max(1, state.items.length)) * 100);
                        return (
                          <div key={category} className="space-y-1">
                            <div className="flex justify-between text-xs">
                              <span className="font-medium text-slate-700 dark:text-slate-300">
                                {category}
                              </span>
                              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                {cnt} ({pct}%)
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full bg-blue-600 dark:bg-blue-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </section>
            </div>

            {/* Top Finders & Fraud Flags */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Top Contributors
                </h3>
                {uniqueFinders.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No contributors yet. Log a found report to rank campus finders.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {uniqueFinders.map((f, idx) => (
                      <div key={f.name} className="py-2.5 flex items-center justify-between text-sm">
                        <span className="text-slate-800 dark:text-slate-200">
                          <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                            0{idx + 1}
                          </span>
                          {f.name}
                        </span>
                        <span className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                          {f.points} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  Anti-Fraud Monitor
                </h3>
                {fraudFlags.length > 0 ? (
                  <div className="space-y-2">
                    {fraudFlags.map(([pairKey, attempts]) => {
                      const foundId = Number(pairKey.split('-')[1]);
                      const item = state.items.find((x) => x.id === foundId);
                      return (
                        <div
                          key={pairKey}
                          className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 flex items-center gap-2.5 text-xs text-rose-800 dark:text-rose-300"
                        >
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>
                            {attempts} failed claim attempts on “{item?.name || `#${foundId}`}”
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No suspicious verification bursts detected. Claims automatically lock after 3
                    failed attempts.
                  </p>
                )}
              </section>
            </div>
          </>
        )}

        {subTab === 'items' && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                All Campus Reports ({filteredItems.length})
              </h3>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter items, zones…"
                    aria-label="Filter items"
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900">
                  {(['all', 'lost', 'found', 'done'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setStatusFilter(f)}
                      className={`px-2.5 py-1 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                        statusFilter === f
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {f === 'done' ? 'Returned' : f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredItems.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No reports match this view yet. Submit a lost or found item to begin.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredItems.map((item) => (
                  <div
                    key={item.id}
                    className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      {item.src ? (
                        <img
                          src={item.src}
                          alt={item.name}
                          className={`w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0 ${
                            item.type === 'found' && !item.done ? 'blur-sm' : ''
                          }`}
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                          <CategoryIcon category={item.cat} className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0">
                        <div className={`text-sm font-bold truncate ${getCategoryNameColor(item.cat)}`}>
                          {item.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span
                            className={
                              item.done
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : item.type === 'lost'
                                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                  : 'text-amber-600 dark:text-amber-400 font-semibold'
                            }
                          >
                            {item.done
                              ? `Returned · ${item.code}`
                              : item.type === 'lost'
                                ? 'Lost'
                                : 'Found'}
                          </span>
                          {' · '}
                          {item.cat}
                          {' · '}
                          {item.zone}
                          {' · '}
                          {item.contact}
                          {' · '}
                          <span className="font-mono">
                            {new Date(item.time).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {item.done && item.type === 'lost' && item.code && (
                      <QrCodeBox value={item.code} size={64} label={`Pickup ${item.code}`} />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {subTab === 'alerts' && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Dispatched Alerts &amp; Recoveries
            </h3>
            {alertLogs.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {alertLogs.map((entry) => (
                  <div key={entry.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-blue-600 dark:text-blue-400">
                        {entry.agent}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">
                        {entry.timestamp}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">{entry.message}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No alerts dispatched yet.
              </p>
            )}
          </section>
        )}

        {subTab === 'logs' && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Multi-Agent Audit Log
              </h3>
              <select
                aria-label="Filter by agent"
                value={agentFilter}
                onChange={(e) => setAgentFilter(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="all">All agents</option>
                {[
                  'Intake agent',
                  'Vision agent',
                  'Matching agent',
                  'Verification agent',
                  'Notification agent',
                  'Recovery agent',
                  'Reward agent',
                ].map((ag) => (
                  <option key={ag} value={ag}>
                    {ag}
                  </option>
                ))}
              </select>
            </div>

            {filteredLogs.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No agent trace events recorded yet. Events appear automatically as reports and verifications run.
              </p>
            ) : (
              <div className="relative pl-5 space-y-5 before:content-[''] before:absolute before:left-1.5 before:top-2 before:bottom-2 before:w-px before:bg-slate-200 dark:before:bg-slate-800">
                {filteredLogs.map((entry) => (
                  <div key={entry.id} className="relative space-y-1">
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[18px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-white dark:border-[#0F1623] ${
                        entry.severity === 'alert'
                          ? 'bg-rose-500'
                          : entry.severity === 'success'
                            ? 'bg-emerald-500'
                            : 'bg-blue-500'
                      }`}
                    />
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className={`font-semibold ${
                          entry.severity === 'alert'
                            ? 'text-rose-600 dark:text-rose-400'
                            : entry.severity === 'success'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {entry.agent}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">{entry.timestamp}</span>
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{entry.message}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {subTab === 'investigator' && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                Autonomous Tool-Calling Recovery Investigator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Queries live desk inventory, proximity rankings, and anti-fraud verification locks.
              </p>
            </div>
            <form onSubmit={handleRunInvestigator} className="flex flex-wrap gap-2">
              <input
                value={invQuery}
                onChange={(e) => setInvQuery(e.target.value)}
                placeholder="Ask the investigator to inspect inventory or verification locks…"
                className="flex-1 min-w-[240px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={invLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {invLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Investigate
              </button>
            </form>

            {invResult && (
              <div className="space-y-4">
                <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-4 text-xs text-slate-800 dark:text-slate-200 leading-relaxed">
                  {invResult.answer}
                </div>
                {invResult.recommendations.length > 0 && (
                  <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                    {invResult.recommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                )}
                {invResult.toolTrace.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-500">Live Tool Calls</div>
                    {invResult.toolTrace.map((t, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs flex justify-between gap-2"
                      >
                        <span className="font-mono text-blue-600 dark:text-blue-400">{t.toolName}</span>
                        <span className="text-slate-600 dark:text-slate-400">{t.summary}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {subTab === 'account' && (
          <AccountLedgerPanel onToast={onToast} onOpenAuthModal={onOpenAuthModal} />
        )}
      </div>
    </div>
  );
}
