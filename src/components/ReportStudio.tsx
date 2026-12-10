import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  extractImageFingerprint,
  runVisionIntake,
  runVoiceTriage,
  submitItemReport,
  synthesizeSpeech,
  transcribeAudio,
} from '../lib/api';
import { CATEGORIES, ZONES, findMatchesFor, hoursAgoIso } from '../lib/matching';
import { getCategoryNameColor } from '../lib/colorStyles';
import type { CampusZone, ItemCategory, ItemReport, ItemType, StoreState } from '../types';
import { CategoryIcon } from './CategoryGlyph';

interface ReportStudioProps {
  state: StoreState;
  initialKind: ItemType;
  initialZone?: CampusZone;
  finderName: string;
  onFinderNameChange: (name: string) => void;
  onStateUpdate: (state: StoreState, hotAgents?: string[]) => void;
  onSuccessNavigate: (tab: 'matches' | 'console') => void;
  onToast: (msg: string) => void;
}

interface ChatBubble {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

const QUICK_PROMPTS = [
  'I lost my black leather wallet in the cafeteria',
  'I found wireless earbuds in the lab building',
  'Lost my student ID near the main gate yesterday',
];

export function ReportStudio({
  state,
  initialKind,
  initialZone,
  finderName,
  onFinderNameChange,
  onStateUpdate,
  onSuccessNavigate,
  onToast,
}: ReportStudioProps) {
  const [kind, setKind] = useState<ItemType>(initialKind);
  const [name, setName] = useState('');
  const [cat, setCat] = useState<ItemCategory>('Other');
  const [zone, setZone] = useState<CampusZone>(initialZone || ZONES[0]);
  const [time, setTime] = useState(hoursAgoIso(0));
  const [color, setColor] = useState('');
  const [contact, setContact] = useState(finderName);
  const [desc, setDesc] = useState('');
  const [secret, setSecret] = useState('');

  const [photoPreview, setPhotoPreview] = useState<string>('');
  const [photoRaw, setPhotoRaw] = useState<{ base64: string; mimeType: string } | null>(null);
  const [rgb, setRgb] = useState<[number, number, number] | undefined>(undefined);
  const [visionLoading, setVisionLoading] = useState(false);
  const [visionMarks, setVisionMarks] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Voice & Concierge state
  const [chat, setChat] = useState<ChatBubble[]>([]);
  const [voiceInput, setVoiceInput] = useState('');
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [descRecording, setDescRecording] = useState(false);
  const [descTranscribing, setDescTranscribing] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const descRecorderRef = useRef<MediaRecorder | null>(null);
  const descChunksRef = useRef<Blob[]>([]);
  const descRecognitionRef = useRef<any>(null);
  const recognitionRef = useRef<any>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setKind(initialKind);
  }, [initialKind]);

  useEffect(() => {
    if (initialZone) setZone(initialZone);
  }, [initialZone]);

  useEffect(() => {
    if (finderName && !contact) setContact(finderName);
  }, [finderName, contact]);

  async function speakReply(text: string) {
    if (!ttsEnabled || !text.trim()) return;
    try {
      setSpeaking(true);
      const res = await synthesizeSpeech(text);
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioElRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      await audio.play();
    } catch {
      // Fallback to browser SpeechSynthesis if available
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.onend = () => setSpeaking(false);
        utter.onerror = () => setSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setSpeaking(false);
      }
    }
  }

  async function handleVoiceQuery(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || voiceBusy) return;
    setVoiceInput('');
    setChat((prev) => [...prev, { id: `${Date.now()}-u`, role: 'user', text: trimmed }]);
    setVoiceBusy(true);

    try {
      const triage = await runVoiceTriage(trimmed, hoursAgoIso(0));
      if (triage.missingQuestion) {
        setChat((prev) => [
          ...prev,
          { id: `${Date.now()}-a`, role: 'assistant', text: triage.missingQuestion },
        ]);
        await speakReply(triage.missingQuestion);
        return;
      }

      setKind(triage.type);
      setName(triage.name);
      setCat(triage.category);
      setZone(triage.zone);
      setTime(triage.time);
      setColor(triage.color);
      setDesc(triage.description);
      if (triage.type === 'found' && triage.secret) {
        setSecret(triage.secret);
      }

      // Check preview matches immediately
      const draft: ItemReport = {
        id: 0,
        type: triage.type,
        name: triage.name,
        cat: triage.category,
        zone: triage.zone,
        time: triage.time,
        color: triage.color,
        desc: triage.description,
        contact: contact || 'Voice user',
      };
      const candidates = findMatchesFor(draft, state.items);

      let reply = triage.assistantReply;
      if (triage.type === 'lost' && candidates.length > 0) {
        reply = `I pre-filled your report for the ${triage.name.toLowerCase()} at ${triage.zone}. Good news: there is already a ${Math.round(candidates[0].score.tot * 100)}% match held at ${candidates[0].item.contact}. Review and submit below.`;
      } else if (triage.type === 'found' && !triage.secret) {
        reply = `I logged your found ${triage.name.toLowerCase()} at ${triage.zone} into the form. Add a private verification detail below before submitting.`;
      }

      setChat((prev) => [...prev, { id: `${Date.now()}-a`, role: 'assistant', text: reply }]);
      await speakReply(reply);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Voice assistant unavailable.';
      setChat((prev) => [...prev, { id: `${Date.now()}-e`, role: 'assistant', text: msg }]);
      onToast(msg);
    } finally {
      setVoiceBusy(false);
    }
  }

  async function toggleMic() {
    if (recording) {
      setRecording(false);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    // Prefer MediaRecorder -> Gemini 3.5 Transcribe so it works reliably across Chromium/Firefox/Safari
    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 400) return;
          setVoiceBusy(true);
          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = reject;
              r.readAsDataURL(blob);
            });
            const { text } = await transcribeAudio(base64, blob.type || 'audio/webm');
            if (text) {
              await handleVoiceQuery(text);
            } else {
              onToast('No speech detected. Please try again or type.');
            }
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Audio transcription failed.');
          } finally {
            setVoiceBusy(false);
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start();
        setRecording(true);
        return;
      } catch {
        // Fall through to SpeechRecognition or manual prompt
      }
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setRecording(false);
        if (transcript) void handleVoiceQuery(transcript);
      };
      rec.onerror = () => {
        setRecording(false);
        onToast('Microphone access blocked. You can type or tap a quick phrase.');
      };
      recognitionRef.current = rec;
      setRecording(true);
      rec.start();
      return;
    }

    onToast('Microphone not available in this browser. Type or tap a prompt below.');
  }

  async function toggleDescMic() {
    if (descRecording) {
      setDescRecording(false);
      if (descRecognitionRef.current) {
        try {
          descRecognitionRef.current.stop();
        } catch {
          // ignore
        }
        descRecognitionRef.current = null;
      }
      if (descRecorderRef.current && descRecorderRef.current.state !== 'inactive') {
        descRecorderRef.current.stop();
      }
      return;
    }

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        descChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) descChunksRef.current.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(descChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 400) return;
          setDescTranscribing(true);
          try {
            const base64 = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = reject;
              r.readAsDataURL(blob);
            });
            const { text } = await transcribeAudio(base64, blob.type || 'audio/webm');
            if (text) {
              setDesc((prev) => (prev.trim() ? `${prev.trim()} ${text.trim()}` : text.trim()));
              onToast('Added spoken description.');
            } else {
              onToast('No speech detected. Try speaking closer to your mic.');
            }
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Speech dictation failed.');
          } finally {
            setDescTranscribing(false);
          }
        };
        descRecorderRef.current = recorder;
        recorder.start();
        setDescRecording(true);
        return;
      } catch {
        // fallback to SpeechRecognition
      }
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (SpeechRec) {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setDescRecording(false);
        if (transcript) {
          setDesc((prev) => (prev.trim() ? `${prev.trim()} ${transcript.trim()}` : transcript.trim()));
        }
      };
      rec.onerror = () => {
        setDescRecording(false);
        onToast('Microphone access blocked. Please type your description.');
      };
      descRecognitionRef.current = rec;
      setDescRecording(true);
      rec.start();
      return;
    }

    onToast('Microphone unavailable in this browser.');
  }

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    try {
      const fp = await extractImageFingerprint(file);
      setPhotoPreview(fp.src);
      setPhotoRaw({ base64: fp.rawBase64, mimeType: fp.mimeType });
      setRgb(fp.rgb);
      onToast('Photo attached. Run Vision Auto-Fill to extract details.');
    } catch {
      onToast('Could not read the selected image.');
    }
  }

  async function handleVisionAutofill() {
    if (!photoRaw) {
      onToast('Attach an item photo first.');
      return;
    }
    setVisionLoading(true);
    try {
      const result = await runVisionIntake(photoRaw.base64, photoRaw.mimeType, kind);
      if (result.name) setName(result.name);
      if (result.category) setCat(result.category);
      if (result.color) setColor(result.color);
      if (result.description) setDesc(result.description);
      if (kind === 'found' && result.suggestedSecret && !secret.trim()) {
        setSecret(result.suggestedSecret);
      }
      setVisionMarks(result.distinguishingMarks || []);
      onToast(`Vision Agent filled form (${result.confidence}% confidence). Review and submit.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Vision intake failed.');
    } finally {
      setVisionLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      onToast('Enter an item name before submitting.');
      return;
    }
    if (kind === 'found' && !secret.trim()) {
      onToast('Add a private detail only the real owner would know.');
      return;
    }

    setSubmitting(true);
    try {
      if (contact.trim() && contact.trim() !== 'Anonymous') {
        onFinderNameChange(contact.trim());
      }
      const res = await submitItemReport({
        type: kind,
        name: name.trim(),
        cat,
        zone,
        time,
        color: color.trim(),
        contact: contact.trim() || 'Anonymous',
        desc: desc.trim(),
        secret: kind === 'found' ? secret.trim() : undefined,
        src: photoPreview || undefined,
        rgb,
      });

      const hot =
        res.matchCount > 0
          ? ['Intake agent', 'Matching agent', 'Notification agent']
          : ['Intake agent', 'Matching agent'];

      onStateUpdate(res.state, hot);

      if (res.matchCount > 0) {
        onToast(
          `Report filed! ${res.topMatchScore}% match detected with “${res.topMatchName}”.`
        );
        onSuccessNavigate('matches');
      } else {
        onToast('Report logged. Matching agent will alert you when a candidate arrives.');
        onSuccessNavigate('console');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  // Live report strength & candidate preview
  const checks = [
    Boolean(name.trim()),
    Boolean(color.trim()),
    desc.trim().length >= 16,
    Boolean(photoPreview),
    Boolean(contact.trim()),
    kind === 'lost' || Boolean(secret.trim()),
  ];
  const strengthPct = Math.round((checks.filter(Boolean).length / checks.length) * 100);

  const liveDraft: ItemReport = {
    id: 0,
    type: kind,
    name: name.trim(),
    cat,
    zone,
    time,
    color,
    desc,
    contact: contact || 'You',
    rgb,
  };
  const liveCandidates = name.trim() ? findMatchesFor(liveDraft, state.items).slice(0, 3) : [];

  return (
    <div className="space-y-6">
      {/* Voice Concierge Studio */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 md:p-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-3 flex flex-col items-center gap-3">
            <div className="relative flex items-center justify-center">
              <div
                aria-hidden="true"
                className={`absolute -inset-3 rounded-full border-2 ${
                  recording
                    ? 'border-rose-500/60 animate-orbit-pulse'
                    : 'border-blue-500/25 animate-orbit-pulse'
                }`}
              />
              <button
                type="button"
                onClick={toggleMic}
                aria-label={recording ? 'Stop voice recording' : 'Start talking to FindBack'}
                className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center text-white transition-transform cursor-pointer ${
                  recording
                    ? 'bg-rose-600 scale-105 shadow-lg shadow-rose-500/35'
                    : 'bg-blue-600 hover:bg-blue-700 shadow-lg shadow-blue-600/30'
                }`}
              >
                {recording ? <Square className="w-7 h-7" /> : <Mic className="w-8 h-8" />}
              </button>
            </div>

            <div className="flex items-center gap-1 h-6" aria-hidden="true">
              {Array.from({ length: 16 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`w-1 rounded-full bg-blue-500 dark:bg-blue-400 transition-all ${
                    recording || speaking ? 'h-5 animate-voice-wave' : 'h-1.5 opacity-40'
                  }`}
                  style={{ animationDelay: `${(idx % 5) * 0.14}s` }}
                />
              ))}
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {recording
                ? 'Listening… tap to transcribe'
                : voiceBusy
                  ? 'Analyzing speech…'
                  : 'Tap mic to report by voice'}
            </span>
          </div>

          <div className="md:col-span-9 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Voice Triage Concierge
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Describe what happened in one sentence. Gemini extracts fields and checks live
                  campus matches.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTtsEnabled((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {ttsEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Voice replies on
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    Muted
                  </>
                )}
              </button>
            </div>

            {chat.length > 0 && (
              <div
                className="max-h-40 overflow-y-auto space-y-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-3"
                aria-live="polite"
              >
                {chat.map((b) => (
                  <div
                    key={b.id}
                    className={`flex ${b.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-xl px-3.5 py-2 text-sm ${
                        b.role === 'user'
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {b.text}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleVoiceQuery(q)}
                  disabled={voiceBusy}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-500 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 transition-colors cursor-pointer"
                >
                  “{q}”
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={voiceInput}
                onChange={(e) => setVoiceInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleVoiceQuery(voiceInput);
                  }
                }}
                placeholder="Or type naturally: e.g. Left my silver MacBook charger in the Library 2 hours ago"
                aria-label="Message voice concierge"
                className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={() => handleVoiceQuery(voiceInput)}
                disabled={voiceBusy || !voiceInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 text-sm font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {voiceBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Parse
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Guided Form + Live Match Sidebar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 md:p-8 space-y-6"
        >
          {/* Segmented Lost / Found Switch */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setKind('lost')}
              className={`rounded-lg px-4 py-3 text-left transition-colors cursor-pointer ${
                kind === 'lost'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className="text-sm font-bold">I lost something</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Search found custody desks
              </div>
            </button>
            <button
              type="button"
              onClick={() => setKind('found')}
              className={`rounded-lg px-4 py-3 text-left transition-colors cursor-pointer ${
                kind === 'found'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <div className="text-sm font-bold">I found something</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Earn finder points on return
              </div>
            </button>
          </div>

          {/* Photo Dropzone + Vision Agent */}
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-center gap-4 cursor-pointer flex-1 min-w-[220px]">
                {photoPreview ? (
                  <img
                    src={photoPreview}
                    alt="Uploaded item preview"
                    className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 flex items-center justify-center text-slate-400 shrink-0">
                    <Camera className="w-6 h-6" />
                  </div>
                )}
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {photoPreview ? 'Photo attached' : 'Upload an item photo'}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enables color matching and Gemini Vision auto-fill
                  </div>
                </div>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => void handleFileSelect(e.target.files?.[0])}
                />
              </label>

              <button
                type="button"
                onClick={handleVisionAutofill}
                disabled={!photoRaw || visionLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {visionLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Vision Auto-Fill
              </button>
            </div>

            {(visionMarks.length > 0 || rgb) && (
              <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
                <span className="truncate">
                  {visionMarks.length > 0
                    ? `Vision cues: ${visionMarks.join(' · ')}`
                    : 'Color fingerprint extracted for visual matching'}
                </span>
                {rgb && (
                  <span className="inline-flex items-center gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300 shrink-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 inline-block"
                      style={{
                        backgroundColor: `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`,
                      }}
                    />
                    RGB({Math.round(rgb[0])}, {Math.round(rgb[1])}, {Math.round(rgb[2])})
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Step 1: Item & Category */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              01. What is the item?
            </h3>
            <div>
              <label htmlFor="item-name" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                Item Name
              </label>
              <input
                id="item-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Black leather bifold wallet"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Item category">
              {CATEGORIES.map((c) => {
                const active = cat === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCat(c)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    <CategoryIcon category={c} className="w-3.5 h-3.5" />
                    {c}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <label htmlFor="item-color" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Primary Colour
                </label>
                <input
                  id="item-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g. black, navy, silver"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label htmlFor="item-contact" className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  {kind === 'found' ? 'Finder Name or Holding Desk' : 'Your Name'}
                </label>
                <input
                  id="item-contact"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder={kind === 'found' ? 'e.g. Library Help Desk or Maya Lin' : 'e.g. Ananya Verma'}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Zone & Time */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              02. Where and when?
            </h3>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Campus zone">
              {ZONES.map((z) => {
                const active = zone === z;
                return (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZone(z)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                    }`}
                  >
                    {z}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="datetime-local"
                aria-label="Date and time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
              />
              {[
                ['Just now', 0],
                ['1 hr ago', 1],
                ['3 hrs ago', 3],
                ['Yesterday', 24],
              ].map(([label, hrs]) => (
                <button
                  key={String(label)}
                  type="button"
                  onClick={() => setTime(hoursAgoIso(Number(hrs)))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Description & Private Detail */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              03. Physical description
            </h3>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label htmlFor="item-desc" className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Distinguishing marks, brand, or contents
                </label>
                <button
                  type="button"
                  onClick={toggleDescMic}
                  disabled={descTranscribing}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    descRecording
                      ? 'border-rose-500 bg-rose-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-blue-500 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {descTranscribing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : descRecording ? (
                    <Square className="w-3.5 h-3.5" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  )}
                  {descTranscribing ? 'Transcribing…' : descRecording ? 'Stop' : 'Speak'}
                </button>
              </div>
              <textarea
                id="item-desc"
                rows={3}
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Brand, scratches, protective case, or nearby landmark"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {kind === 'found' && (
              <div className="rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/20 p-4">
                <label
                  htmlFor="item-secret"
                  className="block text-xs font-semibold text-amber-900 dark:text-amber-300 mb-1"
                >
                  Confidential Verification Detail (never shown publicly)
                </label>
                <input
                  id="item-secret"
                  value={secret}
                  onChange={(e) => setSecret(e.target.value)}
                  placeholder="e.g. rocket sticker near cap, lockscreen wallpaper, card inside"
                  className="w-full rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <p className="text-[11px] text-amber-800 dark:text-amber-400 mt-1.5">
                  Claimants must describe this detail to unlock pickup and unblur the item photo.
                </p>
              </div>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              {kind === 'lost' ? 'Submit Lost Report & Search' : 'Log Found Item'}
            </button>
          </div>
        </form>

        {/* Sticky Sidebar: Completeness & Live Preview */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Report Strength
              </h3>
              <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                {strengthPct}%
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${strengthPct}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-400">
              {strengthPct < 55
                ? 'Add color, description, and photo for sharper ranking.'
                : strengthPct < 90
                  ? 'Strong signal. Attaching a photo unlocks color-palette matching.'
                  : 'Complete report ready for high-confidence matching.'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white mb-3">
              {kind === 'found' ? 'Live Potential Owners' : 'Live Match Preview'}
            </h3>
            {liveCandidates.length > 0 ? (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {liveCandidates.map(({ item, score }) => (
                  <div key={item.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                      <CategoryIcon category={item.cat} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-semibold truncate ${getCategoryNameColor(item.cat)}`}>
                        {item.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {item.zone} · {item.contact}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                      {Math.round(score.tot * 100)}%
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {name.trim()
                  ? 'No immediate >=42% candidates yet. Submit to activate continuous alerts.'
                  : 'Start typing an item name to preview matching records live.'}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
