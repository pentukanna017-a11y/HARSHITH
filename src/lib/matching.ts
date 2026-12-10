import type {
  CampusZone,
  ItemCategory,
  ItemReport,
  MatchBreakdown,
  MatchCandidate,
} from '../types';

export const ZONES: CampusZone[] = [
  'Library',
  'Main Gate',
  'Cafeteria',
  'Auditorium',
  'Sports Ground',
  'Hostel Block',
  'Lab Building',
  'Parking Lot',
];

export const CATEGORIES: ItemCategory[] = [
  'Phone',
  'Wallet',
  'ID Card',
  'Keys',
  'Bag',
  'Laptop',
  'Earphones',
  'Book',
  'Bottle',
  'Watch',
  'Other',
];

export const ZONE_COORDS: Record<CampusZone, [number, number]> = {
  Library: [130, 105],
  'Main Gate': [300, 345],
  Cafeteria: [300, 185],
  Auditorium: [470, 105],
  'Sports Ground': [470, 265],
  'Hostel Block': [130, 265],
  'Lab Building': [300, 52],
  'Parking Lot': [475, 345],
};

const SYNONYMS: Record<string, string> = {
  purse: 'wallet',
  billfold: 'wallet',
  handbag: 'bag',
  backpack: 'bag',
  rucksack: 'bag',
  tote: 'bag',
  mobile: 'phone',
  cell: 'phone',
  smartphone: 'phone',
  iphone: 'phone',
  android: 'phone',
  earbuds: 'earphones',
  airpods: 'earphones',
  headphones: 'earphones',
  buds: 'earphones',
  specs: 'glasses',
  flask: 'bottle',
  thermos: 'bottle',
  tumbler: 'bottle',
  notebook: 'laptop',
  macbook: 'laptop',
  badge: 'id',
  keychain: 'keys',
  fob: 'keys',
};

const STOP_WORDS = new Set(
  'a an the and of with in on my it is was its to for at has had i near around inside'.split(' ')
);

export function tokenize(input: string): Set<string> {
  const words = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !STOP_WORDS.has(w))
    .map((w) => SYNONYMS[w] || w.replace(/s$/, ''));
  return new Set(words);
}

export function tokenOverlap(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let hits = 0;
  a.forEach((word) => {
    if (b.has(word)) hits += 1;
  });
  return hits / Math.min(a.size, b.size);
}

export function zoneProximity(a: CampusZone, b: CampusZone): number {
  if (a === b) return 1;
  const [ax, ay] = ZONE_COORDS[a] || [300, 200];
  const [bx, by] = ZONE_COORDS[b] || [300, 200];
  const dist = Math.hypot(ax - bx, ay - by);
  // Campus map span is roughly 520px; nearby zones score 0.55-0.75, far zones 0.25
  return Math.max(0.25, Math.min(0.85, 1 - dist / 460));
}

export function scorePair(lost: ItemReport, found: ItemReport): MatchBreakdown | null {
  const dtDays = (new Date(found.time).getTime() - new Date(lost.time).getTime()) / 86_400_000;
  if (Number.isNaN(dtDays) || dtDays < -0.5 || dtDays > 14) return null;

  const lostTokens = tokenize(`${lost.name} ${lost.desc} ${lost.color}`);
  const foundTokens = tokenize(`${found.name} ${found.desc} ${found.color}`);

  const catMatch = lost.cat === found.cat ? 1 : 0;
  const colorMatch =
    lost.color &&
    found.color &&
    lost.color.trim().toLowerCase() === found.color.trim().toLowerCase()
      ? 1
      : 0;
  const text = Math.min(
    1,
    0.35 * catMatch + 0.52 * tokenOverlap(lostTokens, foundTokens) + 0.13 * colorMatch
  );

  const loc = zoneProximity(lost.zone, found.zone);
  const time = Math.max(0, 1 - Math.max(dtDays, 0) / 7);

  let img: number | null = null;
  if (lost.rgb && found.rgb) {
    const dist = Math.hypot(
      lost.rgb[0] - found.rgb[0],
      lost.rgb[1] - found.rgb[1],
      lost.rgb[2] - found.rgb[2]
    );
    img = Math.max(0, 1 - dist / 441);
  }

  const tot =
    img == null
      ? 0.54 * text + 0.28 * loc + 0.18 * time
      : 0.28 * img + 0.4 * text + 0.2 * loc + 0.12 * time;

  return { tot, text, loc, time, img };
}

export function findMatchesFor(target: ItemReport, allItems: ItemReport[]): MatchCandidate[] {
  const candidates = allItems.filter((item) => item.type !== target.type && !item.done);
  return candidates
    .map((candidate) => {
      const s = target.type === 'lost' ? scorePair(target, candidate) : scorePair(candidate, target);
      if (!s || s.tot < 0.42) return null;
      const reasons: string[] = [];
      if (target.cat === candidate.cat) reasons.push('matching category');
      if (target.zone === candidate.zone) reasons.push('same campus zone');
      else if (s.loc >= 0.6) reasons.push('adjacent zone');
      if (s.time >= 0.8) reasons.push('reported within hours');
      if (s.img != null && s.img >= 0.78) reasons.push('similar photo palette');
      if (s.text >= 0.55) reasons.push('strong description overlap');
      return { item: candidate, score: s, reasons };
    })
    .filter((m): m is MatchCandidate => Boolean(m))
    .sort((a, b) => b.score.tot - a.score.tot);
}

export function computeFinderPoints(name: string, items: ItemReport[]): number {
  const target = name.trim().toLowerCase();
  if (!target) return 0;
  let points = 0;
  for (const item of items) {
    if (item.type === 'found' && (item.contact || '').trim().toLowerCase() === target) {
      points += 10;
      if (item.src) points += 5;
      if (item.done) {
        points += 50;
        if (item.ret && item.ret - new Date(item.time).getTime() < 86_400_000) {
          points += 20;
        }
      }
    }
  }
  return points;
}

export const FINDER_LEVELS = [
  { name: 'Rookie', min: 0, badge: 'Level 1' },
  { name: 'Helper', min: 50, badge: 'Level 2' },
  { name: 'Hero', min: 150, badge: 'Level 3' },
  { name: 'Guardian', min: 300, badge: 'Level 4' },
  { name: 'Legend', min: 600, badge: 'Level 5' },
] as const;

export const REWARD_STORE = [
  { id: 'coffee', emoji: '☕', name: 'Canteen Espresso', cost: 40, desc: 'Single barista coffee at Student Union' },
  { id: 'prints', emoji: '🖨️', name: '25 Free Campus Prints', cost: 60, desc: 'Redeemable at Library Print Hub' },
  { id: 'pizza', emoji: '🍕', name: 'Artisan Pizza Slice', cost: 100, desc: 'Valid at North Quad Dining Hall' },
  { id: 'tee', emoji: '👕', name: 'FindBack Responder Tee', cost: 220, desc: 'Heavyweight cotton campus edition' },
] as const;

export function hoursAgoIso(hoursAgo: number): string {
  return new Date(Date.now() - hoursAgo * 3_600_000).toISOString().slice(0, 16);
}
