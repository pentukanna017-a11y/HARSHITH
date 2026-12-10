import { authFetch, optionalAuthHeaders } from './firebase';
import type {
  ChatHistoryTurn,
  ChatResponse,
  DecisionTriageResult,
  DeepResearchStatusResponse,
  DocumentAnalysisResult,
  GenieSessionResponse,
  InvestigatorResponse,
  ItemReport,
  LayeredDesignResult,
  MapsGroundingResponse,
  MusicGenerationResponse,
  RecoveryPlaybookResult,
  RewardRedemption,
  SemanticAuditResult,
  SqlCustodyReport,
  SqlDecisionAudit,
  SqlLedgerResponse,
  StoreState,
  VectorSearchResponse,
  VideoGenerationResponse,
  VisionAutofillResult,
  VoiceTriageResult,
} from '../types';

async function apiJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function fetchState(): Promise<StoreState> {
  return apiJson<StoreState>('/api/state');
}

export function resetDemoState(): Promise<StoreState> {
  return apiJson<StoreState>('/api/reset', { method: 'POST' });
}

export function updateCampusName(campusName: string): Promise<StoreState> {
  return apiJson<StoreState>('/api/campus', {
    method: 'POST',
    body: JSON.stringify({ campusName }),
  });
}

export interface SubmitItemPayload {
  type: 'lost' | 'found';
  name: string;
  cat: ItemReport['cat'];
  zone: ItemReport['zone'];
  time: string;
  color: string;
  contact: string;
  desc: string;
  secret?: string;
  src?: string;
  rgb?: [number, number, number];
}

export interface SubmitItemResponse {
  state: StoreState;
  createdId: number;
  matchCount: number;
  topMatchName: string | null;
  topMatchZone: string | null;
  topMatchScore: number | null;
}

export async function submitItemReport(payload: SubmitItemPayload): Promise<SubmitItemResponse> {
  const authHeaders = await optionalAuthHeaders();
  return apiJson<SubmitItemResponse>('/api/items', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify(payload),
  });
}

export function runVisionIntake(
  imageBase64: string,
  mimeType: string,
  kind: 'lost' | 'found'
): Promise<VisionAutofillResult> {
  return apiJson<VisionAutofillResult>('/api/ai/vision-intake', {
    method: 'POST',
    body: JSON.stringify({ imageBase64, mimeType, kind }),
  });
}

export function transcribeAudio(audioBase64: string, mimeType: string): Promise<{ text: string }> {
  return apiJson<{ text: string }>('/api/ai/transcribe', {
    method: 'POST',
    body: JSON.stringify({ audioBase64, mimeType }),
  });
}

export function runVoiceTriage(
  transcript: string,
  currentTime: string
): Promise<VoiceTriageResult> {
  return apiJson<VoiceTriageResult>('/api/ai/voice-triage', {
    method: 'POST',
    body: JSON.stringify({ transcript, currentTime }),
  });
}

export function synthesizeSpeech(text: string): Promise<{ audioBase64: string; mimeType: string }> {
  return apiJson<{ audioBase64: string; mimeType: string }>('/api/ai/tts', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export function runSemanticAudit(lostId: number, foundId: number): Promise<SemanticAuditResult> {
  return apiJson<SemanticAuditResult>('/api/ai/semantic-match', {
    method: 'POST',
    body: JSON.stringify({ lostId, foundId }),
  });
}

export function runVectorSearch(lostId: number): Promise<VectorSearchResponse> {
  return apiJson<VectorSearchResponse>('/api/ai/vector-search', {
    method: 'POST',
    body: JSON.stringify({ lostId }),
  });
}

export function runInvestigatorAgent(question: string): Promise<InvestigatorResponse> {
  return apiJson<InvestigatorResponse>('/api/ai/investigate', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export function runRecoveryPlaybook(lostId: number): Promise<RecoveryPlaybookResult> {
  return apiJson<RecoveryPlaybookResult>('/api/ai/recovery-playbook', {
    method: 'POST',
    body: JSON.stringify({ lostId }),
  });
}

export function runDecisionTriage(payload: {
  lostId?: number;
  foundId?: number;
  customText?: string;
}): Promise<DecisionTriageResult> {
  return apiJson<DecisionTriageResult>('/api/ai/decide', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function sendAiChat(payload: {
  message: string;
  history: ChatHistoryTurn[];
  model?: string;
  useSearch?: boolean;
}): Promise<ChatResponse> {
  return apiJson<ChatResponse>('/api/ai/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function analyzeUploadedDoc(payload: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  question: string;
}): Promise<DocumentAnalysisResult> {
  return apiJson<DocumentAnalysisResult>('/api/ai/analyze-doc', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function queryMapsGrounding(payload: {
  query: string;
  lat?: number;
  lng?: number;
}): Promise<MapsGroundingResponse> {
  return apiJson<MapsGroundingResponse>('/api/ai/maps-grounding', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateLayeredDesign(payload: {
  mode: 'svg' | 'transparent' | 'raster-layers';
  prompt: string;
  imageBase64?: string;
  mimeType?: string;
}): Promise<LayeredDesignResult> {
  return apiJson<LayeredDesignResult>('/api/ai/layered-svg', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function startDeepResearch(topic: string): Promise<DeepResearchStatusResponse> {
  return apiJson<DeepResearchStatusResponse>('/api/ai/deep-research', {
    method: 'POST',
    body: JSON.stringify({ topic }),
  });
}

export function pollDeepResearch(id: string): Promise<DeepResearchStatusResponse> {
  return apiJson<DeepResearchStatusResponse>(`/api/ai/deep-research/${encodeURIComponent(id)}`);
}

export function createGenieSession(): Promise<GenieSessionResponse> {
  return apiJson<GenieSessionResponse>('/api/ai/genie-session', {
    method: 'POST',
  });
}

export function generateLyriaMusic(payload: {
  prompt: string;
  model: 'lyria-3-clip-preview' | 'lyria-3-pro-preview';
  imageBase64?: string;
  mimeType?: string;
}): Promise<MusicGenerationResponse> {
  return apiJson<MusicGenerationResponse>('/api/ai/music', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateOmniVideo(payload: {
  prompt: string;
  aspectRatio: '16:9' | '9:16';
  imageBase64?: string;
  mimeType?: string;
}): Promise<VideoGenerationResponse> {
  return apiJson<VideoGenerationResponse>('/api/ai/video', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Protected Cloud SQL Ledger Routes
export async function fetchSqlLedger(): Promise<SqlLedgerResponse> {
  const res = await authFetch('/api/db/ledger');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `SQL ledger failed (${res.status})`);
  return data as SqlLedgerResponse;
}

export async function insertSqlCustodyReport(payload: {
  reportType: 'lost' | 'found';
  itemName: string;
  category: string;
  campusZone: string;
  description: string;
  pickupCode?: string;
}): Promise<SqlCustodyReport> {
  const res = await authFetch('/api/db/reports', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Failed to save report (${res.status})`);
  return data as SqlCustodyReport;
}

export async function updateSqlReportStatus(
  id: number,
  status: 'open' | 'matched' | 'returned'
): Promise<SqlCustodyReport> {
  const res = await authFetch(`/api/db/reports/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Failed to update status (${res.status})`);
  return data as SqlCustodyReport;
}

export async function recordSqlDecisionAudit(payload: {
  lostItemName: string;
  foundItemName: string;
  noulProb: string;
  triageChoice: string;
  rubricScore: string;
}): Promise<SqlDecisionAudit> {
  const res = await authFetch('/api/db/decision-audits', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Failed to save decision audit (${res.status})`);
  return data as SqlDecisionAudit;
}

export interface ClaimResponse {
  verified: boolean;
  code?: string;
  reason: string;
  pickupLocation?: string;
  tries?: number;
  locked?: boolean;
  state: StoreState;
}

export async function submitClaim(
  lostId: number,
  foundId: number,
  answer: string
): Promise<ClaimResponse> {
  const authHeaders = await optionalAuthHeaders();
  return apiJson<ClaimResponse>('/api/claim', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ lostId, foundId, answer }),
  });
}

export function redeemReward(payload: {
  by: string;
  emoji: string;
  name: string;
  cost: number;
}): Promise<{ redemption: RewardRedemption; state: StoreState }> {
  return apiJson<{ redemption: RewardRedemption; state: StoreState }>('/api/redeem', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function extractImageFingerprint(
  file: File
): Promise<{ rgb: [number, number, number]; src: string; rawBase64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const thumb = document.createElement('canvas');
        thumb.width = 96;
        thumb.height = 96;
        const ctx = thumb.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, 96, 96);
        const pixels = ctx.getImageData(0, 0, 96, 96).data;
        let r = 0;
        let g = 0;
        let b = 0;
        const count = pixels.length / 4;
        for (let i = 0; i < pixels.length; i += 4) {
          r += pixels[i];
          g += pixels[i + 1];
          b += pixels[i + 2];
        }
        const previewCanvas = document.createElement('canvas');
        const scale = Math.min(1, 640 / Math.max(img.width, img.height));
        previewCanvas.width = Math.max(1, Math.round(img.width * scale));
        previewCanvas.height = Math.max(1, Math.round(img.height * scale));
        const pCtx = previewCanvas.getContext('2d');
        pCtx?.drawImage(img, 0, 0, previewCanvas.width, previewCanvas.height);

        resolve({
          rgb: [r / count, g / count, b / count],
          src: previewCanvas.toDataURL('image/jpeg', 0.8),
          rawBase64: dataUrl,
          mimeType: file.type || 'image/jpeg',
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}
