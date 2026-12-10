import { useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMapCanvas,
  Pin,
} from '@vis.gl/react-google-maps';
import {
  Box,
  Compass,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  Search,
} from 'lucide-react';
import { queryMapsGrounding, updateCampusName } from '../lib/api';
import { ZONE_COORDS, ZONES } from '../lib/matching';
import { getCategoryNameColor, getZoneNameColor } from '../lib/colorStyles';
import type { CampusZone, ItemType, MapsGroundingResponse, StoreState } from '../types';
import { CategoryIcon } from './CategoryGlyph';
import { Item3DInspector } from './Item3DInspector';

interface CampusMapViewProps {
  state: StoreState;
  onStateUpdate: (state: StoreState) => void;
  onReportAtZone: (type: ItemType, zone: CampusZone) => void;
  onToast: (msg: string) => void;
}

const ZONE_GEO_COORDS: Record<CampusZone, { lat: number; lng: number }> = {
  Library: { lat: 19.1339, lng: 72.9154 },
  'Main Gate': { lat: 19.1288, lng: 72.9145 },
  Cafeteria: { lat: 19.1322, lng: 72.9125 },
  Auditorium: { lat: 19.1348, lng: 72.9136 },
  'Sports Ground': { lat: 19.1361, lng: 72.9102 },
  'Hostel Block': { lat: 19.1367, lng: 72.9163 },
  'Lab Building': { lat: 19.1331, lng: 72.9171 },
  'Parking Lot': { lat: 19.1304, lng: 72.9121 },
};

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];

export function CampusMapView({
  state,
  onStateUpdate,
  onReportAtZone,
  onToast,
}: CampusMapViewProps) {
  const [selectedZone, setSelectedZone] = useState<CampusZone>('Cafeteria');
  const [campusInput, setCampusInput] = useState(state.campusName);
  const [viewMode, setViewMode] = useState<'google-map' | 'blueprint' | '3d'>('google-map');
  const [infoOpen, setInfoOpen] = useState<boolean>(true);
  const [mapsQueryText, setMapsQueryText] = useState('Campus security office and nearby transit gates');
  const [mapsGroundingResult, setMapsGroundingResult] = useState<MapsGroundingResponse | null>(null);
  const [loadingGrounding, setLoadingGrounding] = useState(false);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const zoneItems = state.items.filter((x) => x.zone === selectedZone && !x.done);
  const mapsQuery = encodeURIComponent(`${campusInput || state.campusName} ${selectedZone}`.trim());
  const selectedGeo = ZONE_GEO_COORDS[selectedZone];

  async function saveCampus() {
    try {
      const next = await updateCampusName(campusInput);
      onStateUpdate(next);
      onToast('Updated campus venue for Google Maps links.');
    } catch {
      onToast('Could not update campus name.');
    }
  }

  async function handleMapsGrounding(e: React.FormEvent) {
    e.preventDefault();
    if (!mapsQueryText.trim()) return;
    setLoadingGrounding(true);
    try {
      const result = await queryMapsGrounding({
        query: `${mapsQueryText.trim()} near ${selectedZone}`,
        lat: selectedGeo.lat,
        lng: selectedGeo.lng,
      });
      setMapsGroundingResult(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Maps lookup failed.';
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      onToast(msg);
    } finally {
      setLoadingGrounding(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Campus Spatial Atlas &amp; 3D Inspector
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between live Google Maps checkpoints, campus architectural schematic, and interactive 3D models.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setViewMode('google-map')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'google-map'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Google Map
          </button>
          <button
            type="button"
            onClick={() => setViewMode('blueprint')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'blueprint'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Zone Blueprint
          </button>
          <button
            type="button"
            onClick={() => setViewMode('3d')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === '3d'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Box className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
            3D Scene Studio
          </button>
        </div>
      </div>

      {viewMode === '3d' ? (
        <Item3DInspector />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Map Panel (Google Maps or SVG Blueprint) */}
          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {viewMode === 'google-map' ? 'Live Google Maps Campus Pins' : 'Interactive Campus Blueprint'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select any building marker to inspect active lost &amp; found custody reports.
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" />
                  Lost Heavy
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                  Found Held
                </span>
              </div>
            </div>

            {viewMode === 'google-map' ? (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 h-[430px] bg-slate-100 dark:bg-slate-950">
                {mapsApiKey ? (
                  <APIProvider apiKey={mapsApiKey}>
                    <GoogleMapCanvas
                      defaultCenter={ZONE_GEO_COORDS.Cafeteria}
                      defaultZoom={16}
                      mapId="DEMO_MAP_ID"
                      internalUsageAttributionIds={ATTRIBUTION_IDS}
                      gestureHandling="greedy"
                      className="w-full h-full"
                    >
                      {ZONES.map((z) => {
                        const pos = ZONE_GEO_COORDS[z];
                        const lostCount = state.items.filter(
                          (it) => it.zone === z && it.type === 'lost' && !it.done
                        ).length;
                        const foundCount = state.items.filter(
                          (it) => it.zone === z && it.type === 'found' && !it.done
                        ).length;
                        const isSelected = z === selectedZone;
                        const pinBg = isSelected
                          ? '#2563EB'
                          : lostCount > foundCount
                            ? '#E11D48'
                            : '#D97706';

                        return (
                          <AdvancedMarker
                            key={z}
                            position={pos}
                            title={`${z}: ${lostCount} lost, ${foundCount} found`}
                            onClick={() => {
                              setSelectedZone(z);
                              setInfoOpen(true);
                            }}
                          >
                            <Pin
                              background={pinBg}
                              borderColor="#FFFFFF"
                              glyphColor="#FFFFFF"
                              scale={isSelected ? 1.2 : 1}
                            />
                          </AdvancedMarker>
                        );
                      })}

                      {infoOpen && (
                        <InfoWindow
                          position={selectedGeo}
                          onCloseClick={() => setInfoOpen(false)}
                        >
                          <div className="p-1 text-slate-900 min-w-[160px]">
                            <div className="font-bold text-sm">{selectedZone}</div>
                            <div className="text-xs text-slate-600 mt-0.5">
                              {zoneItems.length} open report{zoneItems.length === 1 ? '' : 's'}
                            </div>
                          </div>
                        </InfoWindow>
                      )}
                    </GoogleMapCanvas>
                  </APIProvider>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
                    <MapPin className="w-8 h-8 text-blue-500" />
                    <div className="text-sm font-semibold text-slate-800 dark:text-white">
                      Google Maps API key pending runtime reload
                    </div>
                    <p className="text-xs text-slate-500 max-w-sm">
                      Switch to Zone Blueprint above or ensure VITE_GOOGLE_MAPS_API_KEY is active.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-[#0A111F]">
                <svg
                  viewBox="0 0 600 400"
                  role="img"
                  aria-label="Campus map with lost and found item counts"
                  className="w-full min-w-[520px] block"
                >
                  <defs>
                    <pattern id="campus-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#182640" strokeWidth="1" />
                    </pattern>
                  </defs>
                  <rect width="600" height="400" fill="#0A111F" />
                  <rect width="600" height="400" fill="url(#campus-grid)" />

                  <rect
                    x="190"
                    y="125"
                    width="220"
                    height="120"
                    rx="18"
                    fill="#0F2422"
                    stroke="#1E4B45"
                    strokeWidth="1"
                    opacity="0.65"
                  />
                  <text
                    x="300"
                    y="148"
                    textAnchor="middle"
                    fill="#5EEAD4"
                    opacity="0.45"
                    fontSize="10"
                    fontWeight="600"
                    letterSpacing="1.5"
                  >
                    CENTRAL QUAD
                  </text>

                  <path
                    d="M300 380 V52 M130 185 H475 M130 265 H470 M130 105 H470 M130 105 V265 M470 105 V345"
                    stroke="#1E355B"
                    strokeWidth="8"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M300 380 V52 M130 185 H475 M130 265 H470 M130 105 H470 M130 105 V265 M470 105 V345"
                    stroke="#2C4B7E"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                    fill="none"
                  />

                  {ZONES.filter((z) => z !== selectedZone).map((z) => {
                    const hasActive = state.items.some((it) => it.zone === z && !it.done);
                    if (!hasActive) return null;
                    const [sx, sy] = ZONE_COORDS[selectedZone];
                    const [tx, ty] = ZONE_COORDS[z];
                    return (
                      <line
                        key={`arc-${z}`}
                        x1={sx}
                        y1={sy}
                        x2={tx}
                        y2={ty}
                        stroke="#3B82F6"
                        strokeWidth="1.25"
                        strokeDasharray="4 4"
                        opacity="0.45"
                      />
                    );
                  })}

                  <g transform="translate(558, 38)" opacity="0.6">
                    <circle cx="0" cy="0" r="14" fill="none" stroke="#334155" strokeWidth="1" />
                    <path d="M0 -10 L3 2 L0 -1 L-3 2 Z" fill="#60A5FA" />
                    <text x="0" y="-17" textAnchor="middle" fill="#94A3B8" fontSize="8" fontWeight="700">
                      N
                    </text>
                  </g>

                  {ZONES.map((z) => {
                    const [x, y] = ZONE_COORDS[z];
                    const lostCount = state.items.filter(
                      (it) => it.zone === z && it.type === 'lost' && !it.done
                    ).length;
                    const foundCount = state.items.filter(
                      (it) => it.zone === z && it.type === 'found' && !it.done
                    ).length;
                    const active = z === selectedZone;

                    return (
                      <g
                        key={z}
                        tabIndex={0}
                        role="button"
                        aria-label={`${z}: ${lostCount} lost, ${foundCount} found`}
                        onClick={() => setSelectedZone(z)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedZone(z);
                          }
                        }}
                        className="cursor-pointer focus:outline-none"
                      >
                        {active && (
                          <rect
                            x={x - 59}
                            y={y - 25}
                            width="118"
                            height="50"
                            rx="13"
                            fill="none"
                            stroke="#60A5FA"
                            strokeWidth="1.25"
                            opacity="0.5"
                          />
                        )}
                        <rect
                          x={x - 54}
                          y={y - 20}
                          width="108"
                          height="40"
                          rx="10"
                          fill={active ? '#163567' : '#101C34'}
                          stroke={active ? '#3B82F6' : '#294470'}
                          strokeWidth={active ? 2.5 : 1}
                        />
                        <text
                          x={x}
                          y={y + 4}
                          textAnchor="middle"
                          fill="#E2EEFF"
                          fontSize="11.5"
                          fontWeight={active ? '700' : '500'}
                        >
                          {z}
                        </text>

                        {lostCount > 0 && (
                          <g>
                            <circle cx={x - 48} cy={y - 20} r="10" fill="#F43F5E" />
                            <text
                              x={x - 48}
                              y={y - 16}
                              textAnchor="middle"
                              fontSize="10.5"
                              fontWeight="700"
                              fill="#FFFFFF"
                            >
                              {lostCount}
                            </text>
                          </g>
                        )}

                        {foundCount > 0 && (
                          <g>
                            <circle cx={x + 48} cy={y - 20} r="10" fill="#F59E0B" />
                            <text
                              x={x + 48}
                              y={y - 16}
                              textAnchor="middle"
                              fontSize="10.5"
                              fontWeight="700"
                              fill="#0F172A"
                            >
                              {foundCount}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {/* Quick Zone Selector Strip + Venue Configurator */}
            <div className="flex flex-wrap gap-1.5">
              {ZONES.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => {
                    setSelectedZone(z);
                    setInfoOpen(true);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                    selectedZone === z
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {z}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-end gap-3 pt-1">
              <div className="flex-1 min-w-[220px]">
                <label
                  htmlFor="campus-venue"
                  className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
                >
                  Campus / Venue Name (used for Google Maps routing)
                </label>
                <input
                  id="campus-venue"
                  value={campusInput}
                  onChange={(e) => setCampusInput(e.target.value)}
                  placeholder="e.g. Stanford University or IIT Bombay"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={saveCampus}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Update Venue
              </button>
            </div>
          </div>

          {/* Right Dossier + Google Maps Grounding Advisor */}
          <aside className="lg:col-span-4 space-y-6">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
              <div>
                <div className="flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400">
                  <MapPin className="w-3.5 h-3.5" />
                  Selected Zone
                </div>
                <h3 className={`font-display text-xl font-bold mt-1 ${getZoneNameColor(selectedZone)}`}>
                  {selectedZone}
                </h3>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-500 hover:via-indigo-500 hover:to-cyan-500 text-white px-4 py-2.5 text-xs font-bold tracking-wide shadow-md shadow-blue-600/25 ring-1 ring-inset ring-white/25 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 whitespace-nowrap shrink-0 font-[family-name:var(--font-button)]"
                  >
                    <span className="w-5 h-5 rounded-md bg-white/15 flex items-center justify-center shrink-0">
                      <ExternalLink className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                    Google Maps
                  </a>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${mapsQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-50/90 dark:bg-emerald-950/45 hover:bg-gradient-to-r hover:from-emerald-600 hover:to-teal-600 hover:border-transparent text-emerald-800 dark:text-emerald-200 hover:text-white px-4 py-2.5 text-xs font-bold tracking-wide shadow-xs hover:shadow-md hover:shadow-emerald-600/20 transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 whitespace-nowrap shrink-0 font-[family-name:var(--font-button)]"
                  >
                    <span className="w-5 h-5 rounded-md bg-emerald-500/15 group-hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors">
                      <Navigation className="w-3.5 h-3.5 transition-transform group-hover:rotate-12" />
                    </span>
                    Directions
                  </a>
                </div>
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Active Reports ({zoneItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onReportAtZone('lost', selectedZone)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Report here
                  </button>
                </div>

                {zoneItems.length > 0 ? (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {zoneItems.map((item) => (
                      <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                        <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-700 dark:text-slate-300 shrink-0">
                          <CategoryIcon category={item.cat} className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className={`text-sm font-semibold truncate ${getCategoryNameColor(item.cat)}`}>
                            {item.name}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            <span
                              className={
                                item.type === 'lost'
                                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                                  : 'text-amber-600 dark:text-amber-400 font-medium'
                              }
                            >
                              {item.type === 'lost' ? 'Lost' : 'Found'}
                            </span>
                            {' · '}
                            {item.contact}
                            {' · '}
                            {new Date(item.time).toLocaleString([], {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    No open reports at {selectedZone} right now.
                  </p>
                )}
              </div>
            </div>

            {/* Google Maps Grounding Advisor */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-3">
              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" />
                Google Maps Grounded Place Finder
              </div>
              <form onSubmit={handleMapsGrounding} className="space-y-2">
                <input
                  value={mapsQueryText}
                  onChange={(e) => setMapsQueryText(e.target.value)}
                  placeholder="Ask about nearby gates, help desks, transit…"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  disabled={loadingGrounding}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {loadingGrounding ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5" />
                  )}
                  Search Grounded Places
                </button>
              </form>

              {mapsGroundingResult && (
                <div className="pt-2 space-y-3 border-t border-slate-200 dark:border-slate-800">
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {mapsGroundingResult.answer}
                  </p>
                  {mapsGroundingResult.places.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Verified Google Maps Places
                      </div>
                      {mapsGroundingResult.places.map((pl, idx) => (
                        <div
                          key={`${pl.uri}-${idx}`}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5 space-y-1"
                        >
                          <a
                            href={pl.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            {pl.title}
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                          {pl.reviewSnippets.map((snip, sIdx) => (
                            <p key={sIdx} className="text-[11px] text-slate-500 dark:text-slate-400 italic">
                              “{snip}”
                            </p>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
