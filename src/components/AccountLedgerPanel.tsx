import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Database,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  ScanFace,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  fetchSqlLedger,
  insertSqlCustodyReport,
  updateSqlReportStatus,
} from '../lib/api';
import {
  addSavedWatch,
  auth,
  enrollFaceLock,
  hasStoredFaceLock,
  listSavedWatches,
  logOut,
  removeSavedWatch,
  resolveSavedWatch,
  signInWithGoogle,
  syncPrivateUserProfile,
  type SavedWatchEntry,
} from '../lib/firebase';
import { CATEGORIES, ZONES } from '../lib/matching';
import type { SqlCustodyReport, SqlDecisionAudit } from '../types';

interface AccountLedgerPanelProps {
  onToast: (msg: string) => void;
  onOpenAuthModal?: () => void;
}

export function AccountLedgerPanel({ onToast, onOpenAuthModal }: AccountLedgerPanelProps) {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [authLoading, setAuthLoading] = useState(false);
  const [faceEnrolling, setFaceEnrolling] = useState(false);
  const [faceEnrolled, setFaceEnrolled] = useState(() => hasStoredFaceLock());

  // Firestore watchlist state
  const [watches, setWatches] = useState<SavedWatchEntry[]>([]);
  const [watchName, setWatchName] = useState('');
  const [watchCat, setWatchCat] = useState<string>(CATEGORIES[0]);
  const [watchZone, setWatchZone] = useState<string>(ZONES[0]);
  const [watchNotes, setWatchNotes] = useState('');
  const [loadingFirestore, setLoadingFirestore] = useState(false);

  // Cloud SQL PostgreSQL ledger state
  const [sqlReports, setSqlReports] = useState<SqlCustodyReport[]>([]);
  const [sqlAudits, setSqlAudits] = useState<SqlDecisionAudit[]>([]);
  const [sqlType, setSqlType] = useState<'lost' | 'found'>('lost');
  const [sqlName, setSqlName] = useState('');
  const [sqlDesc, setSqlDesc] = useState('');
  const [loadingSql, setLoadingSql] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        void loadAllUserStores();
      } else {
        setWatches([]);
        setSqlReports([]);
        setSqlAudits([]);
      }
    });
    return () => unsub();
  }, []);

  async function loadAllUserStores() {
    setLoadingFirestore(true);
    setLoadingSql(true);
    try {
      await syncPrivateUserProfile();
      const saved = await listSavedWatches();
      setWatches(saved);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not sync Firestore watchlist.');
    } finally {
      setLoadingFirestore(false);
    }

    try {
      const ledger = await fetchSqlLedger();
      setSqlReports(ledger.reports || []);
      setSqlAudits(ledger.audits || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not load Cloud SQL ledger.');
    } finally {
      setLoadingSql(false);
    }
  }

  async function handleSignIn() {
    if (onOpenAuthModal) {
      onOpenAuthModal();
      return;
    }
    setAuthLoading(true);
    try {
      await signInWithGoogle();
      onToast('Signed in with Google. Syncing Firestore & Cloud SQL records.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Google Sign-In cancelled or failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleEnrollFaceLock() {
    setFaceEnrolling(true);
    try {
      await enrollFaceLock();
      setFaceEnrolled(true);
      onToast('Face Lock passkey linked! Use Face Lock on entry next time.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not enroll Face Lock.');
    } finally {
      setFaceEnrolling(false);
    }
  }

  async function handleSignOut() {
    await logOut();
    onToast('Signed out cleanly.');
  }

  async function handleAddWatch(e: React.FormEvent) {
    e.preventDefault();
    if (!watchName.trim()) return;
    try {
      await addSavedWatch({
        itemName: watchName.trim(),
        category: watchCat,
        campusZone: watchZone,
        notes: watchNotes.trim(),
      });
      setWatchName('');
      setWatchNotes('');
      const updated = await listSavedWatches();
      setWatches(updated);
      onToast('Saved item alert to Firestore watchlist.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not add watch item.');
    }
  }

  async function handleResolveWatch(id: string) {
    try {
      await resolveSavedWatch(id);
      const updated = await listSavedWatches();
      setWatches(updated);
      onToast('Watch item marked resolved in Firestore.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update watch.');
    }
  }

  async function handleDeleteWatch(id: string) {
    try {
      await removeSavedWatch(id);
      setWatches((prev) => prev.filter((w) => w.id !== id));
      onToast('Watch item removed from Firestore.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete watch.');
    }
  }

  async function handleAddSqlReport(e: React.FormEvent) {
    e.preventDefault();
    if (!sqlName.trim()) return;
    try {
      const inserted = await insertSqlCustodyReport({
        reportType: sqlType,
        itemName: sqlName.trim(),
        category: watchCat,
        campusZone: watchZone,
        description: sqlDesc.trim(),
      });
      setSqlName('');
      setSqlDesc('');
      setSqlReports((prev) => [inserted, ...prev]);
      onToast('Persisted verified custody record to Cloud SQL PostgreSQL.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to insert Cloud SQL record.');
    }
  }

  async function handleCycleSqlStatus(report: SqlCustodyReport) {
    const nextStatus =
      report.status === 'open' ? 'matched' : report.status === 'matched' ? 'returned' : 'open';
    try {
      const updated = await updateSqlReportStatus(report.id, nextStatus);
      setSqlReports((prev) => prev.map((r) => (r.id === report.id ? updated : r)));
      onToast(`Cloud SQL status updated → ${nextStatus}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not update Cloud SQL status.');
    }
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Sign in for Personal Watchlist &amp; SQL Custody Ledger
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Sign in with Face Lock, Apple Account, Gmail Account, or Mobile OTP to sync private watch
            alerts in Firestore and persistent custody records in Cloud SQL.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignIn}
          disabled={authLoading}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
        >
          {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          {onOpenAuthModal ? 'Choose Sign-In Method' : 'Sign in with Gmail'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Authenticated Identity Header */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'User'}
              className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm">
              {(user.displayName || user.email || user.phoneNumber || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
              {user.displayName || 'Campus Member'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {user.email || user.phoneNumber || 'Biometric Account'} · Verified UID (
              {user.uid.slice(0, 8)}…)
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleEnrollFaceLock}
            disabled={faceEnrolling}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60 ${
              faceEnrolled
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-500'
            }`}
          >
            {faceEnrolling ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ScanFace className="w-3.5 h-3.5" />
            )}
            {faceEnrolled ? 'Face Lock Active (Re-link)' : 'Enable Face Lock'}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cloud Firestore Personal Watchlist */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Firestore Personal Watchlist
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time owner-scoped alerts synced across your devices
              </p>
            </div>
            {loadingFirestore && <Loader2 className="w-4 h-4 animate-spin text-blue-500" />}
          </div>

          <form onSubmit={handleAddWatch} className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <input
                value={watchName}
                onChange={(e) => setWatchName(e.target.value)}
                placeholder="Item to watch (e.g. Titanium MacBook)"
                className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={watchZone}
                onChange={(e) => setWatchZone(e.target.value)}
                aria-label="Watch zone"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                {ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <input
                value={watchNotes}
                onChange={(e) => setWatchNotes(e.target.value)}
                placeholder="Notes or serial cues…"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Alert
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
            {watches.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                No personal watch alerts saved yet.
              </p>
            ) : (
              watches.map((w) => (
                <div key={w.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {w.itemName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {w.category} · {w.campusZone} ·{' '}
                      <span
                        className={
                          w.status === 'resolved'
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        {w.status}
                      </span>
                    </div>
                    {w.notes && <p className="text-xs text-slate-500 mt-0.5">{w.notes}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {w.status === 'watching' && (
                      <button
                        type="button"
                        onClick={() => handleResolveWatch(w.id)}
                        title="Mark resolved"
                        className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 p-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteWatch(w.id)}
                      title="Delete watch"
                      className="rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 p-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Cloud SQL PostgreSQL Custody Ledger */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Cloud SQL Custody Ledger (PostgreSQL)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Relational Drizzle ORM persistence secured with Firebase ID tokens
              </p>
            </div>
            {loadingSql && <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />}
          </div>

          <form onSubmit={handleAddSqlReport} className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <select
                value={sqlType}
                onChange={(e) => setSqlType(e.target.value === 'found' ? 'found' : 'lost')}
                aria-label="SQL report type"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="lost">Lost</option>
                <option value="found">Found</option>
              </select>
              <input
                value={sqlName}
                onChange={(e) => setSqlName(e.target.value)}
                placeholder="Official ledger item name…"
                className="flex-1 min-w-[160px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={watchCat}
                onChange={(e) => setWatchCat(e.target.value)}
                aria-label="Item category"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <input
                value={sqlDesc}
                onChange={(e) => setSqlDesc(e.target.value)}
                placeholder="Physical condition or desk receipt notes…"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Log to SQL
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-56 overflow-y-auto">
            {sqlReports.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                No SQL custody entries logged for your account yet.
              </p>
            ) : (
              sqlReports.map((rep) => (
                <div key={rep.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {rep.itemName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      <span className="uppercase font-mono">{rep.reportType}</span> · {rep.category} ·{' '}
                      {rep.campusZone}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCycleSqlStatus(rep)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 capitalize shrink-0 cursor-pointer"
                  >
                    {rep.status}
                  </button>
                </div>
              ))
            )}
          </div>

          {sqlAudits.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Saved Decision API Triage Audits ({sqlAudits.length})
              </div>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {sqlAudits.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-lg bg-slate-50 dark:bg-slate-950/60 px-3 py-2 text-xs flex items-center justify-between gap-2"
                  >
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      {a.lostItemName} ↔ {a.foundItemName}
                    </span>
                    <span className="font-mono text-blue-600 dark:text-blue-400 shrink-0">
                      {Math.round(Number(a.noulProb) * 100)}% · {a.triageChoice}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
