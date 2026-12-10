export type ItemType = 'lost' | 'found';

export type AgentName =
  | 'Intake agent'
  | 'Vision agent'
  | 'Matching agent'
  | 'Verification agent'
  | 'Notification agent'
  | 'Recovery agent'
  | 'Reward agent';

export type CampusZone =
  | 'Library'
  | 'Main Gate'
  | 'Cafeteria'
  | 'Auditorium'
  | 'Sports Ground'
  | 'Hostel Block'
  | 'Lab Building'
  | 'Parking Lot';

export type ItemCategory =
  | 'Phone'
  | 'Wallet'
  | 'ID Card'
  | 'Keys'
  | 'Bag'
  | 'Laptop'
  | 'Earphones'
  | 'Book'
  | 'Bottle'
  | 'Watch'
  | 'Other';

export interface ItemReport {
  id: number;
  type: ItemType;
  name: string;
  cat: ItemCategory;
  desc: string;
  color: string;
  zone: CampusZone;
  time: string;
  contact: string;
  hasSecret?: boolean;
  secretHint?: string;
  src?: string;
  rgb?: [number, number, number];
  done?: boolean;
  code?: string;
  ret?: number;
  claimedBy?: string;
}

export interface MatchBreakdown {
  tot: number;
  text: number;
  loc: number;
  time: number;
  img: number | null;
}

export interface MatchCandidate {
  item: ItemReport;
  score: MatchBreakdown;
  reasons: string[];
}

export interface SemanticAuditResult {
  semanticScore: number;
  visualConsistency: number;
  reasoningSummary: string;
  sharedSignals: string[];
  discrepancies: string[];
  challengeQuestion: string;
}

export interface AgentLogEntry {
  id: string;
  agent: AgentName;
  message: string;
  timestamp: string;
  iso: string;
  severity?: 'info' | 'success' | 'warning' | 'alert';
}

export interface RewardRedemption {
  id: string;
  emoji: string;
  name: string;
  cost: number;
  code: string;
  by: string;
  at: string;
}

export interface StoreState {
  items: ItemReport[];
  log: AgentLogEntry[];
  tries: Record<string, number>;
  redemptions: RewardRedemption[];
  campusName: string;
}

export interface VisionAutofillResult {
  name: string;
  category: ItemCategory;
  color: string;
  description: string;
  distinguishingMarks: string[];
  suggestedSecret: string;
  confidence: number;
}

export interface VoiceTriageResult {
  type: ItemType;
  name: string;
  category: ItemCategory;
  zone: CampusZone;
  time: string;
  color: string;
  description: string;
  secret: string;
  missingQuestion: string;
  assistantReply: string;
}

export interface VectorMatchHit {
  foundId: number;
  name: string;
  cat: ItemCategory;
  zone: CampusZone;
  contact: string;
  cosineScore: number;
  semanticHint: string;
}

export interface VectorSearchResponse {
  lostId: number;
  model: string;
  dimensions: number;
  hits: VectorMatchHit[];
}

export interface InvestigatorToolTrace {
  toolName: string;
  args: Record<string, unknown>;
  summary: string;
}

export interface InvestigatorResponse {
  answer: string;
  model: string;
  toolTrace: InvestigatorToolTrace[];
  recommendations: string[];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface RecoveryPlaybookResult {
  riskLevel: 'Low' | 'Elevated' | 'High';
  urgentSteps: string[];
  deskVerificationTips: string[];
  summary: string;
  sources: GroundingSource[];
}

export interface DecisionTriageResult {
  model: string;
  inputSummary: string;
  genuineMatch: {
    probability: number;
    confidence: number;
  } | null;
  routingAction: {
    choice: string;
    confidence: number;
    probabilities: Record<string, number>;
  } | null;
  priorityRubric: {
    score: number;
    normalized: number;
    topLabel: string;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  } | null;
}

export interface ChatHistoryTurn {
  role: 'user' | 'model';
  text: string;
}

export interface ChatResponse {
  reply: string;
  model: string;
  sources: GroundingSource[];
}

export interface DocumentAnalysisResult {
  summary: string;
  keyFacts: string[];
  extractedItems: Array<{
    name: string;
    category: string;
    zone: string;
    notes: string;
  }>;
  answer: string;
  model: string;
}

export interface MapsPlaceChunk {
  title: string;
  uri: string;
  reviewSnippets: string[];
}

export interface MapsGroundingResponse {
  answer: string;
  places: MapsPlaceChunk[];
  model: string;
}

export interface LayeredDesignResult {
  mode: 'svg' | 'transparent' | 'raster-layers';
  svgContent?: string;
  previewImageUrl?: string;
  layers?: Array<{
    name: string;
    imageUrl: string;
    mimeType: string;
  }>;
  model: string;
}

export interface DeepResearchStatusResponse {
  id: string;
  status: 'in_progress' | 'completed' | 'failed';
  reportText: string;
  thoughts: string[];
  error?: string;
}

export interface GenieSessionResponse {
  interactionId: string;
  authToken: string;
  model: string;
}

export interface MusicGenerationResponse {
  audioDataUrl: string;
  mimeType: string;
  lyrics: string;
  model: string;
}

export interface VideoGenerationResponse {
  videoDataUrl: string;
  mimeType: string;
  model: string;
}

export interface SqlCustodyReport {
  id: number;
  reportType: string;
  itemName: string;
  category: string;
  campusZone: string;
  description: string;
  pickupCode: string | null;
  status: string;
  createdAt: string;
}

export interface SqlDecisionAudit {
  id: number;
  lostItemName: string;
  foundItemName: string;
  noulProb: string;
  triageChoice: string;
  rubricScore: string;
  createdAt: string;
}

export interface SqlLedgerResponse {
  reports: SqlCustodyReport[];
  audits: SqlDecisionAudit[];
}

export type PrimaryTab = 'home' | 'report' | 'matches' | 'map' | 'studio' | 'rewards' | 'console';
export type ConsoleSubTab = 'analytics' | 'investigator' | 'items' | 'alerts' | 'logs' | 'account';
