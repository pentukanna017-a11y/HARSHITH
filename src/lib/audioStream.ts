export function float32ToPcm16Base64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function playPcm24kChunk(
  ctx: AudioContext,
  base64Pcm: string,
  nextStartTimeRef: { current: number }
): void {
  const binary = atob(base64Pcm);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  if (int16.length === 0) return;

  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i += 1) {
    float32[i] = int16[i] / 32768;
  }

  const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
  audioBuffer.getChannelData(0).set(float32);

  const source = ctx.createBufferSource();
  source.buffer = audioBuffer;
  source.connect(ctx.destination);

  const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
  source.start(startAt);
  nextStartTimeRef.current = startAt + audioBuffer.duration;
}

export async function startMicPcm16kStream(
  onChunkBase64: (base64Pcm: string) => void
): Promise<() => void> {
  const inputCtx = new AudioContext({ sampleRate: 16000 });
  if (inputCtx.state === 'suspended') {
    await inputCtx.resume();
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const source = inputCtx.createMediaStreamSource(stream);
  const processor = inputCtx.createScriptProcessor(4096, 1, 1);
  const silentGain = inputCtx.createGain();
  silentGain.gain.value = 0;

  processor.onaudioprocess = (event) => {
    const channelData = event.inputBuffer.getChannelData(0);
    onChunkBase64(float32ToPcm16Base64(channelData));
  };

  source.connect(processor);
  processor.connect(silentGain);
  silentGain.connect(inputCtx.destination);

  return () => {
    try {
      processor.disconnect();
      source.disconnect();
      silentGain.disconnect();
    } catch {
      // ignore disconnect errors
    }
    stream.getTracks().forEach((t) => t.stop());
    void inputCtx.close().catch(() => {});
  };
}
