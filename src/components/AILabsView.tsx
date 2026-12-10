import { useEffect, useRef, useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import DOMPurify from 'dompurify';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  BookOpen,
  Compass,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Film,
  Gamepad2,
  Globe,
  Languages,
  Layers,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Music,
  Palette,
  Radio,
  Scale,
  Send,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import {
  analyzeUploadedDoc,
  createGenieSession,
  generateLayeredDesign,
  generateLyriaMusic,
  generateOmniVideo,
  pollDeepResearch,
  runDecisionTriage,
  runVectorSearch,
  sendAiChat,
  startDeepResearch,
} from '../lib/api';
import { playPcm24kChunk, startMicPcm16kStream } from '../lib/audioStream';
import type {
  ChatHistoryTurn,
  DecisionTriageResult,
  DeepResearchStatusResponse,
  DocumentAnalysisResult,
  GroundingSource,
  LayeredDesignResult,
  MusicGenerationResponse,
  StoreState,
  VectorSearchResponse,
  VideoGenerationResponse,
} from '../types';
import { AccountLedgerPanel } from './AccountLedgerPanel';

interface AILabsViewProps {
  state: StoreState;
  onToast: (msg: string) => void;
}

type StudioSection = 'live' | 'chat' | 'data' | 'creative';

interface ParsedSvgLayer {
  index: number;
  tag: string;
  label: string;
  visible: boolean;
  fill: string;
  textContent?: string;
}

const TARGET_LANGUAGES = [
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ja', label: 'Japanese' },
  { code: 'de', label: 'German' },
  { code: 'ar', label: 'Arabic' },
  { code: 'zh', label: 'Mandarin' },
  { code: 'ko', label: 'Korean' },
];

export function AILabsView({ state, onToast }: AILabsViewProps) {
  const [section, setSection] = useState<StudioSection>('live');

  // --- 1. Live Voice, Translation & Live Transcribe State ---
  const [liveMode, setLiveMode] = useState<'voice' | 'translate' | 'transcribe'>('voice');
  const [voiceName, setVoiceName] = useState('Kore');
  const [targetLang, setTargetLang] = useState('es');
  const [liveConnected, setLiveConnected] = useState(false);
  const [liveBusy, setLiveBusy] = useState(false);
  const [livePromptText, setLivePromptText] = useState('');
  const [liveTranscriptLog, setLiveTranscriptLog] = useState<
    Array<{ who: 'user' | 'ai' | 'interim'; text: string }>
  >([]);
  const wsRef = useRef<WebSocket | null>(null);
  const micStopRef = useRef<(() => void) | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const nextAudioTimeRef = useRef<number>(0);

  // --- 2. Chatbot & Document Analyzer State ---
  const [chatModel, setChatModel] = useState('gemini-4-hydrogen');
  const [chatUseSearch, setChatUseSearch] = useState(true);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<
    Array<{ role: 'user' | 'model'; text: string; model?: string; sources?: GroundingSource[] }>
  >([
    {
      role: 'model',
      model: 'gemini-4-hydrogen',
      text: 'Hello! Ask me about current campus lost-and-found inventory, desk recovery policies, or enable Search grounding for device recovery tips.',
    },
  ]);

  const [docFileName, setDocFileName] = useState('');
  const [docMime, setDocMime] = useState('');
  const [docBase64, setDocBase64] = useState('');
  const [docQuestion, setDocQuestion] = useState(
    'Summarize this document and extract any item names, serial IDs, dates, or campus zones.'
  );
  const [docLoading, setDocLoading] = useState(false);
  const [docResult, setDocResult] = useState<DocumentAnalysisResult | null>(null);

  // --- 3. Decisions API & Embeddings State ---
  const [decisionScenario, setDecisionScenario] = useState(
    'Claimant says they lost a matte black leather wallet near Cafeteria with a transit card and photo of a brown dog.'
  );
  const [decisionLoading, setDecisionLoading] = useState(false);
  const [decisionResult, setDecisionResult] = useState<DecisionTriageResult | null>(null);

  const activeLost = state.items.filter((x) => x.type === 'lost' && !x.done);
  const [vectorLostId, setVectorLostId] = useState<number>(activeLost[0]?.id || 0);
  const [vectorLoading, setVectorLoading] = useState(false);
  const [vectorResult, setVectorResult] = useState<VectorSearchResponse | null>(null);

  useEffect(() => {
    if (activeLost.length === 0) {
      if (vectorLostId !== 0) setVectorLostId(0);
    } else if (!activeLost.some((x) => x.id === vectorLostId)) {
      setVectorLostId(activeLost[0].id);
    }
  }, [activeLost, vectorLostId]);

  // --- 4. Creative Studio: SVG Layers, Deep Research, Lyria Music, Omni Video, Genie 4 ---
  const [designMode, setDesignMode] = useState<'svg' | 'transparent' | 'raster-layers'>('svg');
  const [designPrompt, setDesignPrompt] = useState(
    'Minimalist vector campus lost-and-found security badge emblem with dark navy shield, blue radar wave, and crisp "FINDBACK" typography'
  );
  const [designSourceImg, setDesignSourceImg] = useState('');
  const [designSourceMime, setDesignSourceMime] = useState('image/png');
  const [designLoading, setDesignLoading] = useState(false);
  const [designResult, setDesignResult] = useState<LayeredDesignResult | null>(null);
  const [editedSvg, setEditedSvg] = useState('');
  const [svgLayers, setSvgLayers] = useState<ParsedSvgLayer[]>([]);
  const [rasterVisibility, setRasterVisibility] = useState<Record<number, boolean>>({});

  const [researchTopic, setResearchTopic] = useState(
    'Best university campus lost-and-found identity verification workflows, BLE tag privacy standards, and student desk security protocols'
  );
  const [researchLoading, setResearchLoading] = useState(false);
  const [researchJob, setResearchJob] = useState<DeepResearchStatusResponse | null>(null);
  const researchPollRef = useRef<number | null>(null);

  const [musicPrompt, setMusicPrompt] = useState(
    'Warm uplifting electronic marimba ambient jingle for a university campus help desk kiosk'
  );
  const [musicModel, setMusicModel] = useState<'lyria-3-clip-preview' | 'lyria-3-pro-preview'>(
    'lyria-3-clip-preview'
  );
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicResult, setMusicResult] = useState<MusicGenerationResponse | null>(null);

  const [videoPrompt, setVideoPrompt] = useState(
    'Clean architectural timelapse of a sunny modern university courtyard leading toward a glowing blue lost-and-found desk pavilion'
  );
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [videoSourceImg, setVideoSourceImg] = useState('');
  const [videoSourceMime, setVideoSourceMime] = useState('image/png');
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoResult, setVideoResult] = useState<VideoGenerationResponse | null>(null);

  const [geniePrompt, setGeniePrompt] = useState(
    'Continuous first-person walking POV down a sunlit modern university campus quad walkway past stone library steps and directional signs toward the student help pavilion, realistic footsteps on stone.'
  );
  const [genieSteerText, setGenieSteerText] = useState('A friendly campus courier robot rolls past');
  const [genieActive, setGenieActive] = useState(false);
  const [genieConnecting, setGenieConnecting] = useState(false);
  const [genieError, setGenieError] = useState('');
  const genieVideoRef = useRef<HTMLVideoElement | null>(null);
  const genieStopRef = useRef<(() => Promise<void>) | null>(null);
  const genieSendKeyRef = useRef<((action: 'key_down' | 'key_up', input: string) => void) | null>(
    null
  );
  const genieSteerRef = useRef<((text: string) => Promise<void>) | null>(null);

  // Stop live websocket & genie world cleanly on unmount
  useEffect(() => {
    return () => {
      stopLiveSession();
      if (researchPollRef.current) {
        window.clearInterval(researchPollRef.current);
      }
      if (genieStopRef.current) {
        void genieStopRef.current();
      }
    };
  }, []);

  function stopLiveSession() {
    if (micStopRef.current) {
      micStopRef.current();
      micStopRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    nextAudioTimeRef.current = 0;
    setLiveConnected(false);
    setLiveBusy(false);
  }

  async function startLiveSession() {
    stopLiveSession();
    setLiveBusy(true);
    setLiveTranscriptLog([]);

    try {
      const outCtx = new AudioContext({ sampleRate: 24000 });
      if (outCtx.state === 'suspended') {
        await outCtx.resume();
      }
      outputCtxRef.current = outCtx;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const path =
        liveMode === 'voice'
          ? `/ws/live-voice?voice=${encodeURIComponent(voiceName)}`
          : liveMode === 'translate'
            ? `/ws/live-translate?targetLang=${encodeURIComponent(targetLang)}`
            : '/ws/live-transcribe';

      const ws = new WebSocket(`${proto}//${window.location.host}${path}`);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        const msg = JSON.parse(String(event.data || '{}')) as {
          ready?: boolean;
          audio?: string;
          inputTranscript?: string;
          outputTranscript?: string;
          transcript?: string;
          interimTranscript?: string;
          error?: string;
        };
        if (msg.error) {
          onToast(msg.error);
          stopLiveSession();
          return;
        }
        if (msg.ready) {
          setLiveConnected(true);
          setLiveBusy(false);
        }
        if (msg.audio && outputCtxRef.current) {
          playPcm24kChunk(outputCtxRef.current, msg.audio, nextAudioTimeRef);
        }
        if (msg.inputTranscript) {
          setLiveTranscriptLog((prev) => [...prev.slice(-24), { who: 'user', text: msg.inputTranscript! }]);
        }
        if (msg.outputTranscript) {
          setLiveTranscriptLog((prev) => [...prev.slice(-24), { who: 'ai', text: msg.outputTranscript! }]);
        }
        if (msg.transcript) {
          setLiveTranscriptLog((prev) => [
            ...prev.filter((p) => p.who !== 'interim').slice(-24),
            { who: 'user', text: msg.transcript! },
          ]);
        }
        if (msg.interimTranscript) {
          setLiveTranscriptLog((prev) => [
            ...prev.filter((p) => p.who !== 'interim'),
            { who: 'interim', text: msg.interimTranscript! },
          ]);
        }
      };

      ws.onerror = () => {
        onToast('Live WebSocket connection error.');
        stopLiveSession();
      };
      ws.onclose = () => {
        setLiveConnected(false);
        setLiveBusy(false);
      };

      await new Promise<void>((resolve, reject) => {
        const onOpen = () => {
          ws.removeEventListener('open', onOpen);
          resolve();
        };
        const onErr = () => {
          ws.removeEventListener('error', onErr);
          reject(new Error('WebSocket failed to open'));
        };
        ws.addEventListener('open', onOpen);
        ws.addEventListener('error', onErr);
      });

      const stopMic = await startMicPcm16kStream((b64) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ audio: b64 }));
        }
      });
      micStopRef.current = stopMic;
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Microphone or live connection failed.');
      stopLiveSession();
    }
  }

  function sendTextToLiveVoice() {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !livePromptText.trim()) return;
    const txt = livePromptText.trim();
    wsRef.current.send(JSON.stringify({ text: txt }));
    setLiveTranscriptLog((prev) => [...prev.slice(-24), { who: 'user', text: txt }]);
    setLivePromptText('');
  }

  async function handleChatSend(e: React.FormEvent) {
    e.preventDefault();
    const msg = chatInput.trim();
    if (!msg || chatLoading) return;
    const historyTurns: ChatHistoryTurn[] = chatMessages.map((m) => ({
      role: m.role,
      text: m.text,
    }));
    setChatMessages((prev) => [...prev, { role: 'user', text: msg }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await sendAiChat({
        message: msg,
        history: historyTurns,
        model: chatModel,
        useSearch: chatUseSearch,
      });
      setChatMessages((prev) => [
        ...prev,
        { role: 'model', text: res.reply, model: res.model, sources: res.sources },
      ]);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Chat request failed.');
    } finally {
      setChatLoading(false);
    }
  }

  function handleDocUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocFileName(file.name);
    setDocMime(file.type || 'application/octet-stream');
    const reader = new FileReader();
    reader.onload = () => {
      setDocBase64(String(reader.result || ''));
    };
    reader.readAsDataURL(file);
  }

  async function handleAnalyzeDoc() {
    if (!docBase64) {
      onToast('Upload a PDF, document, CSV, spreadsheet, or text file first.');
      return;
    }
    setDocLoading(true);
    try {
      const res = await analyzeUploadedDoc({
        fileName: docFileName,
        mimeType: docMime,
        base64Data: docBase64,
        question: docQuestion,
      });
      setDocResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Document analysis failed.');
    } finally {
      setDocLoading(false);
    }
  }

  async function handleRunDecisionScenario() {
    if (!decisionScenario.trim()) return;
    setDecisionLoading(true);
    try {
      const res = await runDecisionTriage({ customText: decisionScenario.trim() });
      setDecisionResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Decisions API call failed.');
    } finally {
      setDecisionLoading(false);
    }
  }

  async function handleRunVectorScan() {
    if (!vectorLostId) return;
    setVectorLoading(true);
    try {
      const res = await runVectorSearch(vectorLostId);
      setVectorResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Embedding scan failed.');
    } finally {
      setVectorLoading(false);
    }
  }

  // SVG DOM Parsing & Safe Editing
  function parseSafeSvgLayers(rawSvg: string) {
    const clean = DOMPurify.sanitize(rawSvg, { USE_PROFILES: { svg: true } });
    setEditedSvg(clean);
    const parser = new DOMParser();
    const xml = parser.parseFromString(clean, 'image/svg+xml');
    const svgEl = xml.querySelector('svg');
    if (!svgEl) {
      setSvgLayers([]);
      return;
    }
    const children = Array.from(svgEl.children).filter(
      (el) => !['defs', 'style', 'metadata', 'title', 'desc'].includes(el.tagName.toLowerCase())
    );
    setSvgLayers(
      children.map((el, idx) => ({
        index: idx,
        tag: el.tagName,
        label: el.getAttribute('id') || `${el.tagName} #${idx + 1}`,
        visible: el.getAttribute('display') !== 'none',
        fill: el.getAttribute('fill') || '#3b82f6',
        textContent: el.tagName.toLowerCase() === 'text' ? el.textContent || '' : undefined,
      }))
    );
  }

  function mutateSvgLayer(
    layerIdx: number,
    updater: (el: Element, svgRoot: Element, siblings: Element[]) => void
  ) {
    const parser = new DOMParser();
    const xml = parser.parseFromString(editedSvg, 'image/svg+xml');
    const svgEl = xml.querySelector('svg');
    if (!svgEl) return;
    const children = Array.from(svgEl.children).filter(
      (el) => !['defs', 'style', 'metadata', 'title', 'desc'].includes(el.tagName.toLowerCase())
    );
    const target = children[layerIdx];
    if (!target) return;
    updater(target, svgEl, children);
    const serialized = new XMLSerializer().serializeToString(svgEl);
    parseSafeSvgLayers(serialized);
  }

  async function handleGenerateDesign() {
    setDesignLoading(true);
    try {
      const res = await generateLayeredDesign({
        mode: designMode,
        prompt: designPrompt,
        imageBase64: designSourceImg || undefined,
        mimeType: designSourceMime,
      });
      setDesignResult(res);
      if (res.svgContent) {
        parseSafeSvgLayers(res.svgContent);
      } else {
        setEditedSvg('');
        setSvgLayers([]);
      }
      if (res.layers) {
        const vis: Record<number, boolean> = {};
        res.layers.forEach((_, idx) => {
          vis[idx] = true;
        });
        setRasterVisibility(vis);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Design generation failed.');
    } finally {
      setDesignLoading(false);
    }
  }

  function downloadEditedSvg() {
    if (!editedSvg) return;
    const blob = new Blob([editedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'findback-layered-badge.svg';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleStartResearch() {
    if (!researchTopic.trim()) return;
    if (researchPollRef.current) {
      window.clearInterval(researchPollRef.current);
      researchPollRef.current = null;
    }
    setResearchLoading(true);
    try {
      const started = await startDeepResearch(researchTopic.trim());
      setResearchJob(started);
      if (started.status === 'in_progress') {
        researchPollRef.current = window.setInterval(async () => {
          try {
            const next = await pollDeepResearch(started.id);
            setResearchJob(next);
            if (next.status !== 'in_progress') {
              if (researchPollRef.current) {
                window.clearInterval(researchPollRef.current);
                researchPollRef.current = null;
              }
              setResearchLoading(false);
            }
          } catch (pollErr) {
            onToast(pollErr instanceof Error ? pollErr.message : 'Polling failed.');
            if (researchPollRef.current) {
              window.clearInterval(researchPollRef.current);
              researchPollRef.current = null;
            }
            setResearchLoading(false);
          }
        }, 5000);
      } else {
        setResearchLoading(false);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Deep Research could not start.');
      setResearchLoading(false);
    }
  }

  async function handleGenerateMusic() {
    if (!musicPrompt.trim()) return;
    setMusicLoading(true);
    try {
      const res = await generateLyriaMusic({
        prompt: musicPrompt.trim(),
        model: musicModel,
      });
      setMusicResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Music generation failed.');
    } finally {
      setMusicLoading(false);
    }
  }

  async function handleGenerateVideo() {
    if (!videoPrompt.trim()) return;
    setVideoLoading(true);
    try {
      const res = await generateOmniVideo({
        prompt: videoPrompt.trim(),
        aspectRatio: videoAspect,
        imageBase64: videoSourceImg || undefined,
        mimeType: videoSourceMime,
      });
      setVideoResult(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Video generation failed.');
    } finally {
      setVideoLoading(false);
    }
  }

  async function handleStartGenie() {
    if (!genieVideoRef.current) return;
    setGenieError('');
    setGenieConnecting(true);
    try {
      const { interactionId, authToken } = await createGenieSession();
      const clientAi = new GoogleGenAI({
        apiKey: authToken,
        apiVersion: 'v1beta',
      });
      const session = await clientAi.interactions.connect(interactionId, {
        transport: 'webrtc',
      });
      session.transport.setVideoElement(genieVideoRef.current);

      const drainLoop = (async () => {
        try {
          for await (const ev of session.receive()) {
            const eventObj = ev as { event_type?: string; error?: { message?: string } };
            if (eventObj.event_type === 'error') {
              setGenieError(eventObj.error?.message || 'Genie 4 stream error.');
            } else if (eventObj.event_type === 'interaction.completed') {
              setGenieActive(false);
            }
          }
        } catch (err) {
          setGenieError(err instanceof Error ? err.message : 'Genie stream closed.');
        }
      })();

      await session.send({
        event_type: 'world_setup',
        world_prompt: { text: geniePrompt.trim() },
      } as never);

      genieSendKeyRef.current = (action, input) => {
        void session.send({ event_type: 'user_action', action, input } as never);
      };

      let steerCooldown = 0;
      genieSteerRef.current = async (txt: string) => {
        if (Date.now() < steerCooldown) return;
        steerCooldown = Date.now() + 2000;
        for (let i = 0; i < 10; i += 1) {
          await session.send(txt as never);
          await new Promise((r) => setTimeout(r, 150));
        }
      };

      genieStopRef.current = async () => {
        try {
          await session.complete();
          await drainLoop;
        } catch {
          session.detach();
        } finally {
          setGenieActive(false);
          genieStopRef.current = null;
        }
      };

      setGenieActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not launch Genie 4 world.';
      setGenieError(msg);
      onToast(msg);
    } finally {
      setGenieConnecting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Studio Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            FindBack Multimodal AI Studio
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time voice &amp; speech translation, chatbot, document analysis, Decisions API,
            editable SVG layers, Deep Research, Lyria music, Omni video, and Genie 4 worlds.
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-1">
          {(
            [
              { id: 'live', label: 'Live Voice & Translate', icon: Radio },
              { id: 'chat', label: 'Chat & Doc Analyzer', icon: MessageSquare },
              { id: 'data', label: 'Decisions, Vector & SQL', icon: Scale },
              { id: 'creative', label: 'Layers, Media & Worlds', icon: Layers },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                section === id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: LIVE VOICE, TRANSLATION & LIVE TRANSCRIBE */}
      {section === 'live' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
            <div>
              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                WebSocket Gemini Live Audio Pipeline
              </div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                Real-Time Voice Studio
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 p-1">
              {(
                [
                  { id: 'voice', label: 'Voice Chat', icon: Mic },
                  { id: 'translate', label: 'Translator', icon: Languages },
                  { id: 'transcribe', label: 'Live Text', icon: AudioLines },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  disabled={liveConnected}
                  onClick={() => setLiveMode(id)}
                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                    liveMode === id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            {liveMode === 'voice' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Concierge Voice (`gemini-4-live`)
                </label>
                <select
                  value={voiceName}
                  onChange={(e) => setVoiceName(e.target.value)}
                  disabled={liveConnected}
                  aria-label="Select voice"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {['Kore', 'Zephyr', 'Puck', 'Fenrir', 'Charon'].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {liveMode === 'translate' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Translate Spoken Audio To (`gemini-4-live-translate`)
                </label>
                <select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value)}
                  disabled={liveConnected}
                  aria-label="Target translation language"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {TARGET_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {liveMode === 'transcribe' && (
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Streams 16kHz microphone audio to `gemini-3.5-transcribe-live` for instant interim
                and committed speech-to-text transcripts.
              </p>
            )}

            <button
              type="button"
              onClick={liveConnected ? stopLiveSession : startLiveSession}
              disabled={liveBusy}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold text-white cursor-pointer ${
                liveConnected ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {liveBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : liveConnected ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
              {liveBusy
                ? 'Connecting Live Audio…'
                : liveConnected
                  ? 'Stop Live Session'
                  : 'Start Live Microphone Session'}
            </button>

            {liveConnected && liveMode === 'voice' && (
              <div className="flex gap-2">
                <input
                  value={livePromptText}
                  onChange={(e) => setLivePromptText(e.target.value)}
                  placeholder="Optional text nudge to voice model…"
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={sendTextToLiveVoice}
                  className="rounded-lg bg-slate-900 dark:bg-slate-800 text-white px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  Send
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Live Stream Transcripts (16kHz In / 24kHz PCM Out)
              </h4>
              <span className="font-mono text-xs text-slate-500">
                {liveConnected ? 'LIVE STREAMING' : 'STANDBY'}
              </span>
            </div>

            <div className="h-[300px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5">
              {liveTranscriptLog.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Press Start Live Microphone Session and speak naturally to see real-time captions
                  and hear 24kHz responses.
                </p>
              ) : (
                liveTranscriptLog.map((entry, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg px-3 py-2 text-xs ${
                      entry.who === 'user'
                        ? 'bg-blue-600 text-white ml-8'
                        : entry.who === 'interim'
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 italic'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-8'
                    }`}
                  >
                    <span className="font-semibold uppercase text-[10px] mr-1.5 opacity-75">
                      {entry.who === 'user' ? 'You' : entry.who === 'interim' ? 'Hearing…' : 'Gemini'}
                    </span>
                    {entry.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: CHATBOT & DOCUMENT ANALYZER */}
      {section === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Multi-Turn Chatbot */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  FindBack Gemini Chatbot
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Multi-turn conversation with selectable model &amp; Google Search grounding
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={chatModel}
                  onChange={(e) => setChatModel(e.target.value)}
                  aria-label="Select chat model"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (Free default)</option>
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Fast)</option>
                  <option value="gemini-4-neon">gemini-4-neon (Pro · Paid key)</option>
                  <option value="gemini-4-carbon">gemini-4-carbon (Max · Paid key)</option>
                </select>
                <button
                  type="button"
                  onClick={() => setChatUseSearch((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    chatUseSearch
                      ? 'bg-emerald-600 text-white'
                      : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Search {chatUseSearch ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            <div className="h-[340px] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-3 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white ml-10'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 mr-6'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.text}</div>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                      {msg.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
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
              ))}
              {chatLoading && (
                <div className="inline-flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Thinking with {chatModel}…
                </div>
              )}
            </div>

            <form onSubmit={handleChatSend} className="flex gap-2">
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask about desk holdings, recovery steps, or security policies…"
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={chatLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                Send
              </button>
            </form>
          </div>

          {/* Multi-Format Document & PDF Analyzer */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Docs, PDFs &amp; Receipt Analyzer
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upload PDF, DOCX, XLSX, PPTX, CSV, JSON, or TXT to extract ownership proof and lost-item leads.
              </p>
            </div>

            <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 p-4 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
              <Upload className="w-4 h-4 text-blue-500" />
              {docFileName ? `Selected: ${docFileName}` : 'Choose PDF, Word, Excel, Deck, CSV, or Text'}
              <input
                type="file"
                accept=".pdf,.txt,.csv,.json,.md,.docx,.xlsx,.pptx"
                onChange={handleDocUpload}
                className="sr-only"
              />
            </label>

            <textarea
              rows={2}
              value={docQuestion}
              onChange={(e) => setDocQuestion(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            <button
              type="button"
              onClick={handleAnalyzeDoc}
              disabled={docLoading || !docBase64}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {docLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Analyze Uploaded File
            </button>

            {docResult && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">Summary</div>
                <p className="text-slate-700 dark:text-slate-300">{docResult.summary}</p>
                {docResult.answer && (
                  <div>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">Answer: </span>
                    <span className="text-slate-700 dark:text-slate-300">{docResult.answer}</span>
                  </div>
                )}
                {docResult.keyFacts.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400">
                    {docResult.keyFacts.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: DECISIONS API, EMBEDDINGS & FIREBASE / CLOUD SQL ACCOUNT */}
      {section === 'data' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Calibrated Decisions API */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Scale className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  Decisions API (`gemini-decision-1`)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Zero-token calibrated probabilities (`noul`, `choice`, `score`) for claim verification and priority triage.
                </p>
              </div>
              <textarea
                rows={3}
                value={decisionScenario}
                onChange={(e) => setDecisionScenario(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleRunDecisionScenario}
                disabled={decisionLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {decisionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Scale className="w-3.5 h-3.5" />}
                Evaluate Calibrated Decisions
              </button>

              {decisionResult && (
                <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3 text-xs">
                  {decisionResult.genuineMatch && (
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Genuine Match Probability (`noul`)
                      </span>
                      <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                        {Math.round(decisionResult.genuineMatch.probability * 100)}% (conf{' '}
                        {Math.round(decisionResult.genuineMatch.confidence * 100)}%)
                      </span>
                    </div>
                  )}
                  {decisionResult.routingAction && (
                    <div className="space-y-1">
                      <div className="font-semibold text-slate-700 dark:text-slate-300">
                        Recommended Action (`choice`):{' '}
                        <span className="font-mono text-indigo-700 dark:text-indigo-300">
                          {decisionResult.routingAction.choice}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {Object.entries(decisionResult.routingAction.probabilities).map(([k, v]) => (
                          <div key={k} className="flex justify-between bg-white dark:bg-slate-900 px-2 py-1 rounded">
                            <span className="truncate">{k}</span>
                            <span className="font-mono">{Math.round(v * 100)}%</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {decisionResult.priorityRubric && (
                    <div>
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        Urgency Rubric (`score`):{' '}
                      </span>
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {decisionResult.priorityRubric.score.toFixed(2)} / 3
                      </span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {decisionResult.priorityRubric.topLabel}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Vector Embedding Search Explorer */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                  Smart Semantic Search (`gemini-embedding-2`)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Multimodal vector similarity ranking across active lost and found campus inventory.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={vectorLostId}
                  onChange={(e) => setVectorLostId(Number(e.target.value))}
                  aria-label="Select lost report"
                  className="flex-1 min-w-[200px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {activeLost.length === 0 ? (
                    <option value={0}>No active lost reports yet</option>
                  ) : (
                    activeLost.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} ({item.zone})
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={handleRunVectorScan}
                  disabled={vectorLoading || activeLost.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {vectorLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Compass className="w-3.5 h-3.5" />}
                  Run Vector Search
                </button>
              </div>

              {vectorResult && (
                <div className="space-y-2">
                  <div className="text-xs font-mono text-violet-600 dark:text-violet-400">
                    {vectorResult.model} · {vectorResult.dimensions} dimensions
                  </div>
                  {vectorResult.hits.map((h) => (
                    <div
                      key={h.foundId}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">{h.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {h.zone} · {h.semanticHint}
                        </div>
                      </div>
                      <span className="font-mono font-bold text-violet-600 dark:text-violet-400 shrink-0">
                        {h.cosineScore}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Firebase Auth + Firestore Watchlist + Cloud SQL Ledger */}
          <AccountLedgerPanel onToast={onToast} />
        </div>
      )}

      {/* SECTION 4: CREATIVE STUDIO (SVG LAYERS, DEEP RESEARCH, LYRIA MUSIC, OMNI VIDEO, GENIE 4) */}
      {section === 'creative' && (
        <div className="space-y-6">
          {/* Editable SVG Layer Studio */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Editable Vector SVG &amp; Raster Layer Studio (`gemini-nano-banana-3`)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Generate layered editable SVGs, transparent PNG cutouts, or multi-layer photo
                  decompositions (requires billing-enabled key in Settings &gt; Secrets).
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs font-semibold">
                {(
                  [
                    ['svg', 'Layered SVG'],
                    ['transparent', 'Transparent Cutout'],
                    ['raster-layers', 'Raster Layers'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDesignMode(m)}
                    className={`px-3 py-1 rounded-lg cursor-pointer ${
                      designMode === m
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <input
                value={designPrompt}
                onChange={(e) => setDesignPrompt(e.target.value)}
                placeholder="Describe campus badge, poster, or layer extraction prompt…"
                className="flex-1 min-w-[260px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
              />
              <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {designSourceImg ? 'Photo Loaded' : 'Optional Photo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setDesignSourceMime(f.type || 'image/png');
                    const r = new FileReader();
                    r.onload = () => setDesignSourceImg(String(r.result || ''));
                    r.readAsDataURL(f);
                  }}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={handleGenerateDesign}
                disabled={designLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {designLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
                Generate Editable Asset
              </button>
            </div>

            {editedSvg && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
                <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col items-center justify-center min-h-[280px]">
                  <div
                    className="w-full max-w-[360px]"
                    dangerouslySetInnerHTML={{
                      __html: DOMPurify.sanitize(editedSvg, { USE_PROFILES: { svg: true } }),
                    }}
                  />
                  <button
                    type="button"
                    onClick={downloadEditedSvg}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export Edited SVG
                  </button>
                </div>

                <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 max-h-[340px] overflow-y-auto">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Vector Layers ({svgLayers.length})
                  </div>
                  {svgLayers.map((layer) => (
                    <div
                      key={`${layer.index}-${layer.label}`}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold truncate">{layer.label}</span>
                        <div className="flex items-center gap-1">
                          <input
                            type="color"
                            value={layer.fill.startsWith('#') ? layer.fill : '#3b82f6'}
                            onChange={(e) => {
                              const nextFill = e.target.value;
                              mutateSvgLayer(layer.index, (el) => {
                                el.setAttribute('fill', nextFill);
                              });
                            }}
                            aria-label={`Color for ${layer.label}`}
                            className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              mutateSvgLayer(layer.index, (el) => {
                                el.setAttribute('display', layer.visible ? 'none' : 'inline');
                              })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              mutateSvgLayer(layer.index, (el, root, siblings) => {
                                const prev = siblings[layer.index - 1];
                                if (prev) root.insertBefore(el, prev);
                              })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              mutateSvgLayer(layer.index, (el, root, siblings) => {
                                const next = siblings[layer.index + 1];
                                if (next) root.insertBefore(next, el);
                              })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {layer.textContent !== undefined && (
                        <input
                          value={layer.textContent}
                          onChange={(e) => {
                            const val = e.target.value;
                            mutateSvgLayer(layer.index, (el) => {
                              el.textContent = val;
                            });
                          }}
                          className="w-full rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {designResult && designResult.mode === 'transparent' && designResult.previewImageUrl && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col items-center bg-[repeating-conic-gradient(#e2e8f0_0%_25%,transparent_0%_50%)] bg-[length:20px_20px]">
                <img
                  src={designResult.previewImageUrl}
                  alt="Transparent cutout"
                  className="max-h-64 object-contain"
                />
              </div>
            )}

            {designResult && designResult.mode === 'raster-layers' && designResult.layers && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 h-64 overflow-hidden bg-slate-950">
                  {designResult.layers.map((l, idx) =>
                    rasterVisibility[idx] !== false ? (
                      <img
                        key={idx}
                        src={l.imageUrl}
                        alt={l.name}
                        className="absolute inset-0 w-full h-full object-contain"
                      />
                    ) : null
                  )}
                </div>
                <div className="space-y-2">
                  {designResult.layers.map((l, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setRasterVisibility((p) => ({ ...p, [idx]: p[idx] === false }))}
                      className="w-full flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <span>{l.name}</span>
                      <span>{rasterVisibility[idx] === false ? 'Hidden' : 'Visible'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Deep Research & Lyria Music */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Deep Research Agent (`deep-research-preview-04-2026`)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Autonomous multi-step background web &amp; policy research with live thinking progress.
                </p>
              </div>

              <textarea
                rows={2}
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleStartResearch}
                disabled={researchLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {researchLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
                {researchLoading ? 'Researching in Background…' : 'Start Deep Research'}
              </button>

              {researchJob && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2 text-xs max-h-72 overflow-y-auto">
                  <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    Status: {researchJob.status}
                  </div>
                  {researchJob.thoughts.map((th, idx) => (
                    <p key={idx} className="text-[11px] text-slate-500 italic">
                      {th}
                    </p>
                  ))}
                  {researchJob.reportText && (
                    <div className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed pt-2 border-t border-slate-200 dark:border-slate-800">
                      {researchJob.reportText}
                    </div>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Music className="w-4 h-4 text-rose-500" />
                  Lyria 3 Campus Audio Studio
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Compose original campus kiosk audio tracks &amp; vocals (`lyria-3-clip-preview` / `lyria-3-pro-preview`).
                </p>
              </div>

              <div className="flex gap-2">
                <select
                  value={musicModel}
                  onChange={(e) =>
                    setMusicModel(
                      e.target.value === 'lyria-3-pro-preview'
                        ? 'lyria-3-pro-preview'
                        : 'lyria-3-clip-preview'
                    )
                  }
                  aria-label="Music model"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="lyria-3-clip-preview">Lyria 3 Clip (30s)</option>
                  <option value="lyria-3-pro-preview">Lyria 3 Pro (Full Track)</option>
                </select>
              </div>

              <textarea
                rows={2}
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />

              <button
                type="button"
                onClick={handleGenerateMusic}
                disabled={musicLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {musicLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Music className="w-3.5 h-3.5" />}
                Compose Track
              </button>

              {musicResult && (
                <div className="space-y-2 pt-2">
                  <audio controls src={musicResult.audioDataUrl} className="w-full" />
                  {musicResult.lyrics && (
                    <pre className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-pre-wrap bg-slate-50 dark:bg-slate-950 p-3 rounded-lg max-h-40 overflow-y-auto">
                      {musicResult.lyrics}
                    </pre>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Omni 1.2 Flash Video Generator + Genie 4 Playable World */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Film className="w-4 h-4 text-amber-500" />
                  Omni Flash Text &amp; Image-to-Video (`gemini-omni-1.2-flash`)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Generate 720p clips from text prompts or animate an uploaded item photo.
                </p>
              </div>

              <textarea
                rows={2}
                value={videoPrompt}
                onChange={(e) => setVideoPrompt(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value === '9:16' ? '9:16' : '16:9')}
                  aria-label="Video aspect ratio"
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                >
                  <option value="16:9">16:9 Landscape</option>
                  <option value="9:16">9:16 Vertical</option>
                </select>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  {videoSourceImg ? 'Start Frame Loaded' : 'Optional Image Frame'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setVideoSourceMime(f.type || 'image/png');
                      const r = new FileReader();
                      r.onload = () => setVideoSourceImg(String(r.result || ''));
                      r.readAsDataURL(f);
                    }}
                    className="sr-only"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleGenerateVideo}
                  disabled={videoLoading}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {videoLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                  {videoSourceImg ? 'Animate Image' : 'Generate Video'}
                </button>
              </div>

              {videoResult && (
                <video
                  controls
                  src={videoResult.videoDataUrl}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 max-h-64 bg-black"
                />
              )}
            </section>

            {/* Genie 4 Interactive Playable World */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Gamepad2 className="w-4 h-4 text-cyan-500" />
                  Genie 4 Interactive Playable World (`models/genie-4`)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  WebRTC 720p @ 24fps interactive world walkthrough streamed using ephemeral server auth tokens.
                </p>
              </div>

              <textarea
                rows={2}
                value={geniePrompt}
                onChange={(e) => setGeniePrompt(e.target.value)}
                disabled={genieActive}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />

              <div className="flex flex-wrap gap-2">
                {!genieActive ? (
                  <button
                    type="button"
                    onClick={handleStartGenie}
                    disabled={genieConnecting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {genieConnecting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Gamepad2 className="w-3.5 h-3.5" />
                    )}
                    Launch Genie 4 World
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void genieStopRef.current?.()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop World Session
                  </button>
                )}
              </div>

              {genieError && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{genieError}</p>
              )}

              <video
                ref={genieVideoRef}
                autoPlay
                playsInline
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-video"
              />

              {genieActive && (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['key_w', 'Move Forward (W)'],
                        ['key_a', 'Strafe Left (A)'],
                        ['key_d', 'Strafe Right (D)'],
                        ['arrow_left', 'Turn Left'],
                        ['arrow_right', 'Turn Right'],
                      ] as const
                    ).map(([inputKey, label]) => (
                      <button
                        key={inputKey}
                        type="button"
                        onMouseDown={() => genieSendKeyRef.current?.('key_down', inputKey)}
                        onMouseUp={() => genieSendKeyRef.current?.('key_up', inputKey)}
                        onMouseLeave={() => genieSendKeyRef.current?.('key_up', inputKey)}
                        className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={genieSteerText}
                      onChange={(e) => setGenieSteerText(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => void genieSteerRef.current?.(genieSteerText)}
                      className="rounded-lg bg-cyan-600 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      Steer World
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
