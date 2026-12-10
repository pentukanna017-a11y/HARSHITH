import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let attemptedInit = false;

export function getSupabaseServerClient(): SupabaseClient | null {
  if (attemptedInit) return cachedClient;
  attemptedInit = true;

  const url = (process.env.SUPABASE_URL || '').trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  if (!url || !key || url.startsWith('MY_') || key.startsWith('MY_')) {
    return null;
  }

  cachedClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedClient;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseServerClient() !== null;
}

export async function syncHackathonItemToSupabase(payload: {
  id: number;
  type: 'lost' | 'found';
  name: string;
  cat: string;
  zone: string;
  color: string;
  contact: string;
  desc: string;
  done?: boolean;
  code?: string;
  claimedBy?: string;
  ownerUid?: string | null;
  time: string;
}): Promise<void> {
  const client = getSupabaseServerClient();
  if (!client) return;
  try {
    await client.from('hackathon_items').upsert(
      {
        id: payload.id,
        type: payload.type,
        name: payload.name,
        category: payload.cat,
        campus_zone: payload.zone,
        color: payload.color,
        contact: payload.contact,
        description: payload.desc,
        done: Boolean(payload.done),
        pickup_code: payload.code ?? null,
        claimed_by: payload.claimedBy ?? null,
        owner_uid: payload.ownerUid ?? null,
        reported_at: payload.time || new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  } catch (err) {
    console.error('Supabase hackathon_items sync skipped:', err);
  }
}

export async function syncCustodyReportToSupabase(
  uid: string,
  payload: {
    reportType: string;
    itemName: string;
    category: string;
    campusZone: string;
    description: string;
    pickupCode?: string | null;
    status?: string;
  }
): Promise<void> {
  const client = getSupabaseServerClient();
  if (!client) return;
  try {
    await client.from('custody_reports').insert({
      owner_uid: uid,
      report_type: payload.reportType,
      item_name: payload.itemName,
      category: payload.category,
      campus_zone: payload.campusZone,
      description: payload.description,
      pickup_code: payload.pickupCode ?? null,
      status: payload.status ?? 'open',
    });
  } catch (err) {
    console.error('Supabase custody_reports sync skipped:', err);
  }
}

export async function syncDecisionAuditToSupabase(
  uid: string,
  payload: {
    lostItemName: string;
    foundItemName: string;
    noulProb: string;
    triageChoice: string;
    rubricScore: string;
  }
): Promise<void> {
  const client = getSupabaseServerClient();
  if (!client) return;
  try {
    await client.from('decision_audits').insert({
      owner_uid: uid,
      lost_item_name: payload.lostItemName,
      found_item_name: payload.foundItemName,
      noul_prob: payload.noulProb,
      triage_choice: payload.triageChoice,
      rubric_score: payload.rubricScore,
    });
  } catch (err) {
    console.error('Supabase decision_audits sync skipped:', err);
  }
}
