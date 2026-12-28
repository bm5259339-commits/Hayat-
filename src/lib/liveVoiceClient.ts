import type {
  CreatorProfile,
  LanguageCode,
  LearnedPattern,
  MemoryEntry,
  PhoneState,
  VoicePersona,
} from '../types/hayat';
import { getActiveLearnedPatterns } from './selfLearningEngine';

export interface LiveVoiceCallbacks {
  onStatusChange: (status: 'connecting' | 'connected' | 'closed' | 'error') => void;
  onInputTranscript: (text: string) => void;
  onOutputTranscript: (text: string) => void;
  onToolCall?: (name: string, args: Record<string, unknown>) => void;
  onTurnComplete: () => void;
  onInterrupted: () => void;
  onError: (message: string) => void;
  onSpeakingChange: (speaking: boolean) => void;
}

function downsampleBuffer(
  buffer: Float32Array,
  inputSampleRate: number,
  outputSampleRate: number
): Float32Array {
  if (inputSampleRate === outputSampleRate) {
    return buffer;
  }
  const ratio = inputSampleRate / outputSampleRate;
  const newLength = Math.round(buffer.length / ratio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToFloat32FromPcm16(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.length / 2);
  const int16 = new Int16Array(bytes.buffer, 0, sampleCount);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export class GeminiLiveVoiceSession {
  private ws: WebSocket | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private processor: ScriptProcessorNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputSmoothInput: AudioNode | null = null;
  private silentMicSink: GainNode | null = null;
  private inputFreqBuf = new Uint8Array(32);
  private outputFreqBuf = new Uint8Array(32);
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private nextStartTime = 0;
  private callbacks: LiveVoiceCallbacks;
  private closed = false;

  constructor(callbacks: LiveVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  async start(initConfig: {
    assistantName: string;
    voiceName: VoicePersona;
    primaryLanguage: LanguageCode;
    pyaarBhariMode?: boolean;
    creatorProfile: CreatorProfile;
    memories: MemoryEntry[];
    learnedPatterns?: LearnedPattern[];
    quietHoursStart?: string;
    quietHoursEnd?: string;
    phoneState: PhoneState;
  }): Promise<void> {
    this.callbacks.onStatusChange('connecting');

    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.callbacks.onError('Microphone permission is required for Gemini Live Voice.');
      this.callbacks.onStatusChange('error');
      return;
    }

    // 16kHz input context + 24kHz smooth warm output context per Gemini Live specification
    this.inputAudioCtx = new AudioContext({ sampleRate: 16000 });
    this.outputAudioCtx = new AudioContext({ sampleRate: 24000 });

    const warmthEq = this.outputAudioCtx.createBiquadFilter();
    warmthEq.type = 'peaking';
    warmthEq.frequency.value = 240;
    warmthEq.Q.value = 0.9;
    warmthEq.gain.value = 1.6;

    const smoothLowpass = this.outputAudioCtx.createBiquadFilter();
    smoothLowpass.type = 'lowpass';
    smoothLowpass.frequency.value = 10800;
    smoothLowpass.Q.value = 0.7;

    const compressor = this.outputAudioCtx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 20;
    compressor.ratio.value = 2.6;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.18;

    this.outputAnalyser = this.outputAudioCtx.createAnalyser();
    this.outputAnalyser.fftSize = 64;
    this.outputAnalyser.smoothingTimeConstant = 0.76;

    warmthEq.connect(smoothLowpass);
    smoothLowpass.connect(compressor);
    compressor.connect(this.outputAnalyser);
    this.outputAnalyser.connect(this.outputAudioCtx.destination);
    this.outputSmoothInput = warmthEq;

    this.outputFreqBuf = new Uint8Array(this.outputAnalyser.frequencyBinCount);
    this.nextStartTime = this.outputAudioCtx.currentTime;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/hayat/live`;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      if (this.closed || !this.ws) return;
      this.ws.send(
        JSON.stringify({
          type: 'init',
          assistantName: initConfig.assistantName,
          voiceName: initConfig.voiceName,
          primaryLanguage: initConfig.primaryLanguage,
          pyaarBhariMode: initConfig.pyaarBhariMode ?? true,
          creatorProfile: initConfig.creatorProfile,
          memories: initConfig.memories.slice(0, 6),
          learnedPatterns: getActiveLearnedPatterns(initConfig.learnedPatterns).slice(0, 10),
          quietHoursStart: initConfig.quietHoursStart || '23:00',
          quietHoursEnd: initConfig.quietHoursEnd || '06:30',
          phoneState: initConfig.phoneState,
        })
      );
    };

    this.ws.onmessage = (event) => {
      if (this.closed) return;
      const msg = JSON.parse(event.data);

      if (msg.type === 'ready') {
        this.callbacks.onStatusChange('connected');
        this.beginMicCapture();
        return;
      }

      if (msg.type === 'audio' && typeof msg.audio === 'string') {
        this.scheduleAudioChunk(msg.audio);
        return;
      }

      if (msg.type === 'interrupted') {
        this.clearPlaybackQueue();
        this.callbacks.onInterrupted();
        return;
      }

      if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
        this.callbacks.onInputTranscript(msg.text);
        return;
      }

      if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
        this.callbacks.onOutputTranscript(msg.text);
        return;
      }

      if (msg.type === 'toolCall' && typeof msg.name === 'string') {
        this.callbacks.onToolCall?.(
          msg.name,
          (msg.args as Record<string, unknown>) ?? {}
        );
        return;
      }

      if (msg.type === 'turnComplete') {
        this.callbacks.onTurnComplete();
        return;
      }

      if (msg.type === 'error') {
        this.callbacks.onError(msg.message || 'Gemini Live voice error.');
        this.callbacks.onStatusChange('error');
        this.stop();
      }
    };

    this.ws.onerror = () => {
      if (!this.closed) {
        this.callbacks.onError('WebSocket connection to Gemini Live failed.');
        this.callbacks.onStatusChange('error');
        this.stop();
      }
    };

    this.ws.onclose = () => {
      if (!this.closed) {
        this.callbacks.onStatusChange('closed');
        this.stop();
      }
    };
  }

  private beginMicCapture(): void {
    if (!this.inputAudioCtx || !this.mediaStream || !this.ws) return;

    this.sourceNode = this.inputAudioCtx.createMediaStreamSource(this.mediaStream);
    this.inputAnalyser = this.inputAudioCtx.createAnalyser();
    this.inputAnalyser.fftSize = 64;
    this.inputAnalyser.smoothingTimeConstant = 0.72;
    this.inputFreqBuf = new Uint8Array(this.inputAnalyser.frequencyBinCount);

    this.processor = this.inputAudioCtx.createScriptProcessor(4096, 1, 1);

    this.silentMicSink = this.inputAudioCtx.createGain();
    this.silentMicSink.gain.value = 0;

    this.sourceNode.connect(this.inputAnalyser);
    this.sourceNode.connect(this.processor);
    this.processor.connect(this.silentMicSink);
    this.silentMicSink.connect(this.inputAudioCtx.destination);

    const actualRate = this.inputAudioCtx.sampleRate;
    this.processor.onaudioprocess = (event) => {
      if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      const rawChannel = event.inputBuffer.getChannelData(0);
      const resampled = downsampleBuffer(rawChannel, actualRate, 16000);
      const base64Pcm = float32ToPcm16Base64(resampled);
      this.ws.send(JSON.stringify({ type: 'audio', audio: base64Pcm }));
    };
  }

  private scheduleAudioChunk(base64Pcm24k: string): void {
    if (!this.outputAudioCtx) return;
    if (this.outputAudioCtx.state === 'suspended') {
      void this.outputAudioCtx.resume();
    }

    const samples = base64ToFloat32FromPcm16(base64Pcm24k);
    if (samples.length === 0) return;

    const now = this.outputAudioCtx.currentTime;
    const isFreshBurst = this.nextStartTime < now + 0.008;
    if (isFreshBurst) {
      // 45ms jitter cushion prevents network choppiness and applies gentle attack fade
      this.nextStartTime = now + 0.045;
      const fadeSamples = Math.min(samples.length, 96);
      for (let i = 0; i < fadeSamples; i++) {
        samples[i] *= i / fadeSamples;
      }
    }

    const buffer = this.outputAudioCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);

    const source = this.outputAudioCtx.createBufferSource();
    source.buffer = buffer;
    if (this.outputSmoothInput) {
      source.connect(this.outputSmoothInput);
    } else if (this.outputAnalyser) {
      source.connect(this.outputAnalyser);
    } else {
      source.connect(this.outputAudioCtx.destination);
    }

    source.start(this.nextStartTime);
    this.nextStartTime += buffer.duration;
    this.activeSources.add(source);
    this.callbacks.onSpeakingChange(true);

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.callbacks.onSpeakingChange(false);
      }
    };
  }

  private clearPlaybackQueue(): void {
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.activeSources.clear();
    if (this.outputAudioCtx) {
      this.nextStartTime = this.outputAudioCtx.currentTime;
    }
    this.callbacks.onSpeakingChange(false);
  }

  sendTextTurn(text: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'text', text }));
    }
  }

  getSpectrumSnapshot(barCount: number): {
    inputBars: number[];
    outputBars: number[];
    inputLevel: number;
    outputLevel: number;
  } {
    const inputBars = new Array<number>(barCount).fill(0);
    const outputBars = new Array<number>(barCount).fill(0);
    let inputSum = 0;
    let outputSum = 0;

    if (this.inputAnalyser && this.inputFreqBuf.length > 0) {
      this.inputAnalyser.getByteFrequencyData(this.inputFreqBuf);
      const usable = Math.min(this.inputFreqBuf.length, 24);
      for (let i = 0; i < barCount; i++) {
        const idx = Math.floor((i / barCount) * usable);
        const val = this.inputFreqBuf[idx] / 255;
        inputBars[i] = val;
        inputSum += val;
      }
    }

    if (this.outputAnalyser && this.outputFreqBuf.length > 0) {
      this.outputAnalyser.getByteFrequencyData(this.outputFreqBuf);
      const usable = Math.min(this.outputFreqBuf.length, 24);
      for (let i = 0; i < barCount; i++) {
        const idx = Math.floor((i / barCount) * usable);
        const val = this.outputFreqBuf[idx] / 255;
        outputBars[i] = val;
        outputSum += val;
      }
    }

    return {
      inputBars,
      outputBars,
      inputLevel: barCount > 0 ? inputSum / barCount : 0,
      outputLevel: barCount > 0 ? outputSum / barCount : 0,
    };
  }

  stop(): void {
    if (this.closed) return;
    this.closed = true;
    this.clearPlaybackQueue();

    if (this.processor) {
      this.processor.disconnect();
      this.processor.onaudioprocess = null;
      this.processor = null;
    }
    if (this.silentMicSink) {
      this.silentMicSink.disconnect();
      this.silentMicSink = null;
    }
    this.outputSmoothInput = null;
    if (this.inputAnalyser) {
      this.inputAnalyser.disconnect();
      this.inputAnalyser = null;
    }
    if (this.outputAnalyser) {
      this.outputAnalyser.disconnect();
      this.outputAnalyser = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) {
        track.stop();
      }
      this.mediaStream = null;
    }
    if (this.inputAudioCtx) {
      void this.inputAudioCtx.close();
      this.inputAudioCtx = null;
    }
    if (this.outputAudioCtx) {
      void this.outputAudioCtx.close();
      this.outputAudioCtx = null;
    }
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
      this.ws.close();
    }
    this.ws = null;
    this.callbacks.onStatusChange('closed');
  }
}
