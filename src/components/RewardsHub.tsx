import { useState } from 'react';
import { Award, CheckCircle2, Gamepad2, Gift, Loader2, Medal, Play, Trophy } from 'lucide-react';
import { redeemReward } from '../lib/api';
import { FINDER_LEVELS, REWARD_STORE, computeFinderPoints } from '../lib/matching';
import { getPersonNameColor } from '../lib/colorStyles';
import type { StoreState } from '../types';

interface RewardsHubProps {
  state: StoreState;
  finderName: string;
  onFinderNameChange: (name: string) => void;
  onStateUpdate: (state: StoreState, hotAgents?: string[]) => void;
  onToast: (msg: string) => void;
  onOpenGame?: () => void;
}

export function RewardsHub({
  state,
  finderName,
  onFinderNameChange,
  onStateUpdate,
  onToast,
  onOpenGame,
}: RewardsHubProps) {
  const [redeemingId, setRedeemingId] = useState<string | null>(null);
  const localBestScore = (() => {
    try {
      return Number(localStorage.getItem('fb_courier_best_v1') || 0) || 0;
    } catch {
      return 0;
    }
  })();

  const me = finderName.trim();
  const earned = me ? computeFinderPoints(me, state.items) : 0;
  const spent = state.redemptions
    .filter((r) => r.by.toLowerCase() === me.toLowerCase())
    .reduce((sum, r) => sum + r.cost, 0);
  const balance = Math.max(0, earned - spent);

  const levelIdx = Math.max(
    0,
    FINDER_LEVELS.filter((l) => earned >= l.min).length - 1
  );
  const currentLevel = FINDER_LEVELS[levelIdx];
  const nextLevel = FINDER_LEVELS[levelIdx + 1];
  const progressPct = nextLevel
    ? Math.min(
        100,
        Math.round(((earned - currentLevel.min) / (nextLevel.min - currentLevel.min)) * 100)
      )
    : 100;

  const myFound = state.items.filter(
    (x) => x.type === 'found' && me && x.contact.toLowerCase() === me.toLowerCase()
  );
  const myReturns = myFound.filter((x) => x.done);

  const badges = [
    {
      title: 'First Hand-In',
      desc: 'Log 1 found item',
      unlocked: myFound.length >= 1,
    },
    {
      title: 'Fast Return',
      desc: 'Returned within 24h',
      unlocked: myReturns.some(
        (x) => x.ret && x.ret - new Date(x.time).getTime() < 86_400_000
      ),
    },
    {
      title: 'Photo Pro',
      desc: 'Attach photo proof',
      unlocked: myFound.some((x) => Boolean(x.src)),
    },
    {
      title: 'Trusted Desk',
      desc: '3 verified returns',
      unlocked: myReturns.length >= 3,
    },
    {
      title: 'Campus Hero',
      desc: 'Reach 150 points',
      unlocked: earned >= 150,
    },
    {
      title: 'Recovery Legend',
      desc: 'Reach 600 points',
      unlocked: earned >= 600,
    },
  ];

  // Standings
  const uniqueFinders = Array.from(
    new Set(state.items.filter((x) => x.type === 'found').map((x) => x.contact))
  );
  const leaderboard = uniqueFinders
    .map((name) => ({
      name,
      points: computeFinderPoints(name, state.items),
      returned: state.items.filter(
        (x) => x.type === 'found' && x.contact === name && x.done
      ).length,
    }))
    .sort((a, b) => b.points - a.points);

  const podiumOrder = [1, 0, 2];

  async function handleRedeem(item: (typeof REWARD_STORE)[number]) {
    if (!me) {
      onToast('Enter your finder name first.');
      return;
    }
    if (balance < item.cost) {
      onToast(`Need ${item.cost - balance} more points for ${item.name}.`);
      return;
    }
    setRedeemingId(item.id);
    try {
      const res = await redeemReward({
        by: me,
        emoji: item.emoji,
        name: item.name,
        cost: item.cost,
      });
      onStateUpdate(res.state, ['Reward agent']);
      onToast(`Redeemed ${item.name}. Voucher code: ${res.redemption.code}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Redemption failed.');
    } finally {
      setRedeemingId(null);
    }
  }

  return (
    <div className="space-y-8">
      {/* Finder Profile & Level */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 md:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex-1 min-w-[240px]">
            <label
              htmlFor="finder-profile-name"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Active Finder Profile (matches name used on found reports)
            </label>
            <input
              id="finder-profile-name"
              value={finderName}
              onChange={(e) => onFinderNameChange(e.target.value)}
              placeholder="Enter your name (matches found reports)"
              className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50 dark:bg-blue-950/30 px-5 py-3 text-center">
            <div className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
              {currentLevel.badge}
            </div>
            <div className="font-display text-xl font-bold text-slate-900 dark:text-white">
              {currentLevel.name}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Spendable Balance</div>
            <div className="font-display text-3xl font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
              {balance}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Lifetime Earned</div>
            <div className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
              {earned}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Verified Returns</div>
            <div className="font-display text-3xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {myReturns.length}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              {nextLevel
                ? `${nextLevel.min - earned} points to ${nextLevel.name}`
                : 'Maximum Legend tier reached'}
            </span>
            <span className="font-mono tabular-nums">{progressPct}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            Scoring: +10 per item turned in · +5 photo attached · +50 verified return · +20 under
            24h bonus
          </p>
        </div>
      </section>

      {/* Podium Leaderboard & Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Top Finders Podium */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Campus Finder Leaderboard
            </h3>
            <Trophy className="w-5 h-5 text-amber-500" />
          </div>

          {leaderboard.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-8 text-center">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No finders ranked yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Log a found item under Report Item to earn points and claim 1st place on campus.
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3 items-end pt-4">
                {podiumOrder.map((rankIdx) => {
                  const entry = leaderboard[rankIdx];
                  if (!entry) return <div key={rankIdx} />;
                  const heights = ['h-32', 'h-24', 'h-16'];
                  const ranks = ['1st', '2nd', '3rd'];
                  const initials = entry.name
                    .split(/\s+/)
                    .map((s) => s[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  const blockStyles = [
                    'bg-gradient-to-b from-amber-400 to-amber-500 text-slate-950 border-amber-400 shadow-lg shadow-amber-500/20',
                    'bg-gradient-to-b from-slate-200 to-slate-300 dark:from-slate-700 dark:to-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600',
                    'bg-gradient-to-b from-orange-200 to-orange-300 dark:from-amber-900/60 dark:to-amber-950/80 text-amber-950 dark:text-amber-200 border-orange-300 dark:border-amber-800',
                  ];
                  return (
                    <div key={entry.name} className="text-center flex flex-col items-center">
                      <div
                        className={`w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-display text-xs font-bold mb-1.5 ${getPersonNameColor(rankIdx)}`}
                      >
                        {initials}
                      </div>
                      <div
                        className={`text-xs font-bold truncate max-w-full ${getPersonNameColor(rankIdx)}`}
                      >
                        {entry.name}
                      </div>
                      <div className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums mb-2">
                        {entry.points} pts
                      </div>
                      <div
                        className={`w-full ${heights[rankIdx]} rounded-t-xl border ${blockStyles[rankIdx]} flex items-center justify-center font-display text-xl font-extrabold`}
                      >
                        {ranks[rankIdx]}
                      </div>
                    </div>
                  );
                })}
              </div>

              {leaderboard.length > 3 && (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 pt-2">
                  {leaderboard.slice(3, 8).map((entry, idx) => (
                    <div key={entry.name} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-semibold">
                        <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                          {idx + 4}.
                        </span>
                        <span className={getPersonNameColor(idx + 3)}>{entry.name}</span>
                      </span>
                      <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                        {entry.points} pts · {entry.returned} returned
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Badges */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Honesty Badges
            </h3>
            <Medal className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            {badges.map((b) => (
              <div
                key={b.title}
                className={`rounded-xl border p-3.5 transition-colors ${
                  b.unlocked
                    ? 'border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <Award
                    className={`w-4 h-4 ${
                      b.unlocked ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  />
                  {b.unlocked && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  )}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{b.title}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {b.unlocked ? 'Unlocked' : b.desc}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Campus Reward Store */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Campus Reward Store
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Redeem points for student union perks and merchandise.
            </p>
          </div>
          <Gift className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {REWARD_STORE.map((item, idx) => {
            const canAfford = Boolean(me) && balance >= item.cost;
            const rewardTitleColors = [
              'text-amber-700 dark:text-amber-300',
              'text-blue-700 dark:text-blue-300',
              'text-emerald-700 dark:text-emerald-300',
              'text-violet-700 dark:text-violet-300',
            ];
            return (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="text-2xl mb-2" aria-hidden="true">
                    {item.emoji}
                  </div>
                  <div className={`text-sm font-bold ${rewardTitleColors[idx % rewardTitleColors.length]}`}>
                    {item.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {item.desc}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                    {item.cost} pts
                  </span>
                  <button
                    type="button"
                    disabled={!canAfford || redeemingId === item.id}
                    onClick={() => handleRedeem(item)}
                    className="rounded-lg bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white disabled:text-slate-500 px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {redeemingId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : canAfford ? (
                      'Redeem'
                    ) : (
                      `Need ${Math.max(1, item.cost - balance)}`
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {state.redemptions.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Recent Vouchers
            </div>
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {state.redemptions.slice(0, 6).map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-800 dark:text-slate-200">
                    {r.emoji} {r.name} · {r.by} · {r.at}
                  </span>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {r.code}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        {onOpenGame && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <Gamepad2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  Campus Courier Arcade Challenge
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Dash across campus corridors, gather lost tags &amp; deliver to QR custody desks · Best:{' '}
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-300 tabular-nums">
                    {localBestScore}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenGame}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-600 hover:from-blue-500 hover:to-emerald-500 text-white px-4 py-2 text-xs font-bold shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play Campus Game
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
