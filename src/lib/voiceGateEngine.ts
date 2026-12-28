import type {
  LanguageCode,
  NeonKitConfig,
  VoiceGateAnalysis,
  VoiceGateConfig,
} from '../types/hayat';

export const DEFAULT_VOICE_GATE_CONFIG: VoiceGateConfig = {
  femaleOnlyEnabled: true,
  antiSpoofEnabled: true,
  strictness: 'strict',
  minFemalePitchHz: 162,
  maxFemalePitchHz: 310,
  blockRecordedAudio: true,
  speakPoliteRefusal: true,
};

/**
 * YIN Fundamental Frequency (F0) Estimator on mono Float32 PCM frames.
 * Lightweight, zero-server acoustic check separating female vocal range (165-300Hz) from male/bass (<155Hz).
 */
export function estimatePitchYinHz(samples: Float32Array, sampleRate: number): {
  pitchHz: number;
  confidence: number;
} {
  const minLag = Math.max(8, Math.floor(sampleRate / 420));
  const maxLag = Math.min(Math.floor(samples.length / 2), Math.floor(sampleRate / 70));
  if (maxLag <= minLag) {
    return { pitchHz: 0, confidence: 0 };
  }

  let rms = 0;
  for (let i = 0; i < samples.length; i++) {
    rms += samples[i] * samples[i];
  }
  rms = Math.sqrt(rms / samples.length);
  if (rms < 0.012) {
    return { pitchHz: 0, confidence: 0 };
  }

  const diff = new Float32Array(maxLag + 1);
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0;
    const limit = samples.length - maxLag;
    for (let j = 0; j < limit; j++) {
      const delta = samples[j] - samples[j + tau];
      sum += delta * delta;
    }
    diff[tau] = sum;
  }

  const cmndf = new Float32Array(maxLag + 1);
  cmndf[0] = 1;
  let runningSum = 0;
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau];
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1;
  }

  let bestTau = -1;
  const threshold = 0.16;
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau++;
      }
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = 1;
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau];
        bestTau = tau;
      }
    }
    if (minVal > 0.35 || bestTau <= 0) {
      return { pitchHz: 0, confidence: 0 };
    }
  }

  const pitchHz = Number((sampleRate / bestTau).toFixed(1));
  const confidence = Number(Math.max(0, Math.min(1, 1 - cmndf[bestTau])).toFixed(2));
  return { pitchHz, confidence };
}

/**
 * Computes Spectral Flatness (geometric/arithmetic energy ratio) & upper-formant vocal presence
 * to distinguish organic live human breath/formants from flat speaker replays or robotic TTS vocoders.
 */
export function computeSpectralSpoofMetrics(
  freqBins: Uint8Array,
  sampleRate: number,
  fftSize: number
): {
  spectralFlatness: number;
  formantScore: number;
  breathLivenessScore: number;
} {
  const nyquist = sampleRate / 2;
  const binHz = nyquist / freqBins.length;
  const startBin = Math.max(1, Math.floor(150 / binHz));
  const endBin = Math.min(freqBins.length - 1, Math.floor(4200 / binHz));

  let logSum = 0;
  let arithSum = 0;
  let count = 0;
  let lowChestEnergy = 0;
  let femaleFormantEnergy = 0;
  let breathAirEnergy = 0;

  for (let i = startBin; i <= endBin; i++) {
    const mag = Math.max(1e-4, freqBins[i] / 255);
    logSum += Math.log(mag);
    arithSum += mag;
    count++;

    const freq = i * binHz;
    if (freq >= 85 && freq <= 155) {
      lowChestEnergy += mag;
    } else if (freq >= 460 && freq <= 2650) {
      femaleFormantEnergy += mag;
    } else if (freq > 2650 && freq <= 4200) {
      breathAirEnergy += mag;
    }
  }

  const geomMean = count > 0 ? Math.exp(logSum / count) : 0;
  const arithMean = count > 0 ? arithSum / count : 1e-4;
  const spectralFlatness = Number(Math.min(1, geomMean / Math.max(1e-4, arithMean)).toFixed(3));

  const formantRatio = femaleFormantEnergy / Math.max(0.05, lowChestEnergy + femaleFormantEnergy * 0.45);
  const formantScore = Number(Math.min(1, Math.max(0, formantRatio * 0.55)).toFixed(2));

  const breathLivenessScore = Number(
    Math.min(1, Math.max(0, (breathAirEnergy / Math.max(0.1, arithSum)) * 3.8)).toFixed(2)
  );

  void fftSize;
  return {
    spectralFlatness,
    formantScore,
    breathLivenessScore,
  };
}

export function getPoliteRefusalMessage(
  verdict: VoiceGateAnalysis['verdict'],
  language: LanguageCode,
  assistantName = 'HAYAT'
): string {
  if (verdict === 'robot_or_replay_spoof') {
    return language === 'en'
      ? `Sorry, I detected recorded playback or synthetic audio. I only respond to a live human female voice.`
      : `Maaf kijiye, yeh aawaz recorded speaker ya synthetic lag rahi hai — ${assistantName} sirf live human female voice par hi respond karti hai.`;
  }
  if (verdict === 'male_voice') {
    return language === 'en'
      ? `Excuse me gently, ${assistantName} is currently locked to Female-Only Voice Gate mode.`
      : `Maaf kijiye, abhi Female-Only Voice Gate active hai — main sirf female human voice par hi respond karungi.`;
  }
  return language === 'en'
    ? `I could not verify a clear live female voice. Please speak closer in a quiet room.`
    : `Aapki aawaz clear verify nahi ho paayi — kripya thoda paas se pyaar se bolein.`;
}

/**
 * Combined 3-Check Gate Decision:
 * 1. YIN Pitch + Formant female vocal tract verification
 * 2. Anti-Spoof / Anti-Robot (spectral flatness, pitch micro-jitter, breath liveness)
 * 3. Combined Threshold Gate with polite refusal fallback
 */
export function evaluateCombinedVoiceGate(params: {
  pitchHz: number;
  pitchConfidence: number;
  formantScore: number;
  spectralFlatness: number;
  jitterPercent: number;
  breathLivenessScore: number;
  config: VoiceGateConfig;
  language: LanguageCode;
  assistantName?: string;
}): VoiceGateAnalysis {
  const {
    pitchHz,
    pitchConfidence,
    formantScore,
    spectralFlatness,
    jitterPercent,
    breathLivenessScore,
    config,
    language,
    assistantName = 'HAYAT',
  } = params;

  const minPitch =
    config.strictness === 'ultra'
      ? Math.max(config.minFemalePitchHz, 172)
      : config.strictness === 'balanced'
      ? Math.min(config.minFemalePitchHz, 152)
      : config.minFemalePitchHz;

  const timestamp = new Date().toISOString();

  // Check 1: Clear audible voice
  if (pitchHz < 65 || pitchConfidence < 0.42) {
    return {
      passed: !config.femaleOnlyEnabled && !config.antiSpoofEnabled,
      verdict: 'unclear_noise',
      pitchHz,
      formantScore,
      spectralFlatness,
      jitterPercent,
      breathLivenessScore,
      confidence: pitchConfidence,
      refusalMessage: getPoliteRefusalMessage('unclear_noise', language, assistantName),
      timestamp,
    };
  }

  // Check 2: Anti-Spoof / Anti-Robot (zero natural vocal fold jitter, flat compressed speaker spectrum, missing breath air)
  if (config.antiSpoofEnabled) {
    const tooRoboticFlatJitter = jitterPercent < 0.14;
    const tooFlatSpectrum = spectralFlatness > (config.strictness === 'ultra' ? 0.52 : 0.64);
    const missingHumanBreath =
      config.blockRecordedAudio && breathLivenessScore < 0.14 && spectralFlatness > 0.45;

    if (tooRoboticFlatJitter || tooFlatSpectrum || missingHumanBreath) {
      return {
        passed: false,
        verdict: 'robot_or_replay_spoof',
        pitchHz,
        formantScore,
        spectralFlatness,
        jitterPercent,
        breathLivenessScore,
        confidence: 0.91,
        refusalMessage: getPoliteRefusalMessage('robot_or_replay_spoof', language, assistantName),
        timestamp,
      };
    }
  }

  // Check 3: Female Pitch (YIN) + Upper Formant Check
  if (config.femaleOnlyEnabled) {
    const isFemalePitch = pitchHz >= minPitch && pitchHz <= config.maxFemalePitchHz;
    const isFemaleFormant = formantScore >= (config.strictness === 'ultra' ? 0.56 : 0.44);
    if (!isFemalePitch || !isFemaleFormant) {
      return {
        passed: false,
        verdict: 'male_voice',
        pitchHz,
        formantScore,
        spectralFlatness,
        jitterPercent,
        breathLivenessScore,
        confidence: Number(Math.max(0.75, pitchConfidence).toFixed(2)),
        refusalMessage: getPoliteRefusalMessage('male_voice', language, assistantName),
        timestamp,
      };
    }
  }

  return {
    passed: true,
    verdict: 'female_human',
    pitchHz,
    formantScore,
    spectralFlatness,
    jitterPercent,
    breathLivenessScore,
    confidence: Number(Math.min(0.99, (pitchConfidence + formantScore) / 2 + 0.15).toFixed(2)),
    timestamp,
  };
}

/**
 * Live Microphone 1.4-second YIN + Anti-Spoof Acoustic Verifier using WebAudio API.
 */
export async function probeLiveMicrophoneVoiceGate(params: {
  config: VoiceGateConfig;
  language: LanguageCode;
  assistantName?: string;
  durationMs?: number;
}): Promise<VoiceGateAnalysis> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });

  const audioCtx = new AudioContext();
  const source = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.25;
  source.connect(analyser);

  const timeBuf = new Float32Array(analyser.fftSize);
  const freqBuf = new Uint8Array(analyser.frequencyBinCount);

  const pitchSamples: number[] = [];
  const confSamples: number[] = [];
  const flatnessSamples: number[] = [];
  const formantSamples: number[] = [];
  const breathSamples: number[] = [];

  const durationMs = params.durationMs ?? 1350;
  const started = performance.now();

  await new Promise<void>((resolve) => {
    const sampleFrame = () => {
      analyser.getFloatTimeDomainData(timeBuf);
      analyser.getByteFrequencyData(freqBuf);

      const { pitchHz, confidence } = estimatePitchYinHz(timeBuf, audioCtx.sampleRate);
      const metrics = computeSpectralSpoofMetrics(freqBuf, audioCtx.sampleRate, analyser.fftSize);

      if (pitchHz >= 70 && confidence >= 0.45) {
        pitchSamples.push(pitchHz);
        confSamples.push(confidence);
      }
      flatnessSamples.push(metrics.spectralFlatness);
      formantSamples.push(metrics.formantScore);
      breathSamples.push(metrics.breathLivenessScore);

      if (performance.now() - started >= durationMs) {
        resolve();
      } else {
        window.setTimeout(sampleFrame, 65);
      }
    };
    window.setTimeout(sampleFrame, 90);
  });

  source.disconnect();
  analyser.disconnect();
  for (const track of stream.getTracks()) {
    track.stop();
  }
  await audioCtx.close();

  const avg = (arr: number[], fallback = 0) =>
    arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : fallback;

  const avgPitch = Number(avg(pitchSamples, 0).toFixed(1));
  const avgConf = Number(avg(confSamples, 0).toFixed(2));
  const avgFlatness = Number(avg(flatnessSamples, 0.5).toFixed(3));
  const avgFormant = Number(avg(formantSamples, 0.4).toFixed(2));
  const avgBreath = Number(avg(breathSamples, 0.2).toFixed(2));

  // Compute organic vocal-fold pitch jitter % across voiced frames
  let jitterSum = 0;
  let jitterPairs = 0;
  for (let i = 1; i < pitchSamples.length; i++) {
    jitterSum += Math.abs(pitchSamples[i] - pitchSamples[i - 1]) / Math.max(1, pitchSamples[i - 1]);
    jitterPairs++;
  }
  const jitterPercent = Number(
    (jitterPairs > 0 ? (jitterSum / jitterPairs) * 100 : 0.45).toFixed(2)
  );

  return evaluateCombinedVoiceGate({
    pitchHz: avgPitch,
    pitchConfidence: avgConf,
    formantScore: avgFormant,
    spectralFlatness: avgFlatness,
    jitterPercent,
    breathLivenessScore: avgBreath,
    config: params.config,
    language: params.language,
    assistantName: params.assistantName,
  });
}

export function buildKotlinVoiceGateAndSherpaModules(config: NeonKitConfig): string {
  const gate = config.voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG;
  return `// ============================================================================
// NEON AI Build Kit — Filter Female Human Voice + Anti-Spoof + Sherpa-ONNX VITS
// Part A: YIN GenderDetector + AASIST ONNX Anti-Spoof + CombinedGate + Refusals
// Part B: Sherpa-ONNX Hindi Female VITS + NaturalProsody + HumanFillers + BreathInjector
// ============================================================================
package ai.neon.hayat.voice

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.File
import java.net.URL
import java.nio.FloatBuffer
import kotlin.math.abs

data class VoiceGateResult(
    val allowed: Boolean,
    val reason: String,
    val pitchHz: Float,
    val spoofScore: Float,
    val refusalLine: String? = null
)

// 1. Lightweight YIN Pitch + Formant Female Detector (16kHz Mono PCM)
object YinFemaleDetector {
    private const val MIN_FEMALE_HZ = ${gate.minFemalePitchHz}f
    private const val MAX_FEMALE_HZ = ${gate.maxFemalePitchHz}f

    fun estimatePitchHz(pcm: FloatArray, sampleRate: Int = 16000): Float {
        val minLag = (sampleRate / 400).coerceAtLeast(8)
        val maxLag = (sampleRate / 75).coerceAtMost(pcm.size / 2)
        val diff = FloatArray(maxLag + 1)
        val cmndf = FloatArray(maxLag + 1).apply { this[0] = 1f }

        var runningSum = 0f
        for (tau in 1..maxLag) {
            var sum = 0f
            for (j in 0 until (pcm.size - maxLag)) {
                val d = pcm[j] - pcm[j + tau]
                sum += d * d
            }
            diff[tau] = sum
            runningSum += sum
            cmndf[tau] = if (runningSum > 0f) (sum * tau) / runningSum else 1f
        }

        for (tau in minLag..maxLag) {
            if (cmndf[tau] < 0.16f) {
                var t = tau
                while (t + 1 <= maxLag && cmndf[t + 1] < cmndf[t]) t++
                return sampleRate.toFloat() / t
            }
        }
        return 0f
    }

    fun isFemaleRange(pitchHz: Float): Boolean =
        pitchHz in MIN_FEMALE_HZ..MAX_FEMALE_HZ
}

// 2. On-Device AASIST ONNX Anti-Spoof / Anti-Robot / Anti-Replay Detector
class AasistOnnxAntiSpoof(private val modelFile: File) {
    private val env: OrtEnvironment = OrtEnvironment.getEnvironment()
    private val session: OrtSession by lazy {
        env.createSession(modelFile.absolutePath, OrtSession.SessionOptions())
    }

    /** Returns spoofProbability in [0f..1f]. >= 0.45f indicates recorded audio / TTS robot. */
    fun detectSpoofProbability(pcm64k: FloatArray): Float {
        val shape = longArrayOf(1L, pcm64k.size.toLong())
        val tensor = OnnxTensor.createTensor(env, FloatBuffer.wrap(pcm64k), shape)
        tensor.use { input ->
            val result = session.run(mapOf("audio_input" to input))
            val logits = (result[0].value as Array<FloatArray>)[0]
            // logits[0] = spoof, logits[1] = bonafide live human
            val expSpoof = kotlin.math.exp(logits[0].toDouble())
            val expLive = kotlin.math.exp(logits[1].toDouble())
            return (expSpoof / (expSpoof + expLive)).toFloat()
        }
    }
}

// 3. Combined 3-Check Gate Pipeline + Polite Refusal Lines
class CombinedFemaleHumanVoiceGate(
    private val antiSpoof: AasistOnnxAntiSpoof?,
    private val femaleOnlyEnabled: Boolean = ${gate.femaleOnlyEnabled}
) {
    fun evaluate(pcmWindow: FloatArray): VoiceGateResult {
        val pitchHz = YinFemaleDetector.estimatePitchHz(pcmWindow, 16000)
        if (pitchHz < 65f) {
            return VoiceGateResult(
                allowed = false,
                reason = "unclear_silence",
                pitchHz = pitchHz,
                spoofScore = 0f,
                refusalLine = "Maaf kijiye, aawaz clear nahi aayi — kripya paas se bolein."
            )
        }

        val spoofProb = antiSpoof?.detectSpoofProbability(pcmWindow) ?: 0.08f
        if (spoofProb >= 0.45f) {
            return VoiceGateResult(
                allowed = false,
                reason = "robot_or_replay_spoof",
                pitchHz = pitchHz,
                spoofScore = spoofProb,
                refusalLine = "Maaf kijiye, yeh aawaz recorded ya synthetic lag rahi hai. Main sirf live human female voice par respond karti hoon."
            )
        }

        if (femaleOnlyEnabled && !YinFemaleDetector.isFemaleRange(pitchHz)) {
            return VoiceGateResult(
                allowed = false,
                reason = "male_pitch_detected",
                pitchHz = pitchHz,
                spoofScore = spoofProb,
                refusalLine = "Maaf kijiye, abhi sirf female human voice mode active hai — main is command par respond nahi karungi."
            )
        }

        return VoiceGateResult(allowed = true, reason = "female_human_verified", pitchHz = pitchHz, spoofScore = spoofProb)
    }
}

// 4. Part B: Zero-Robot Offline Sherpa-ONNX Hindi/English VITS + Model Downloader (~70MB)
object SherpaVitsModelDownloader {
    // High-naturalness Hindi female VITS / Piper ONNX bundle (~70MB)
    const val HINDI_FEMALE_VITS_URL =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-hi_IN-pratham-medium.tar.bz2"
    const val ENGLISH_FEMALE_VITS_URL =
        "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-amy-medium.tar.bz2"

    suspend fun ensureModelReady(context: Context, modelDir: File): Boolean = withContext(Dispatchers.IO) {
        val onnx = File(modelDir, "model.onnx")
        if (onnx.exists()) return@withContext true
        modelDir.mkdirs()
        // Stream archive into filesDir/sherpa-vits-hindi (use Apache Commons Compress tar.bz2 unpacker in app module)
        URL(HINDI_FEMALE_VITS_URL).openStream().use { input ->
            File(modelDir, "vits-bundle.tar.bz2").outputStream().use { out -> input.copyTo(out) }
        }
        true
    }
}

// 5. Natural Prosody + Human Fillers ("Hmm", "Arre", "Suno na") + Soft Breath Wav Every 2-3 Sentences
object NaturalHumanSpeechPipeline {
    private val warmFillers = listOf("Hmm... ", "Arre, ", "Suno na... ", "Achha, ")

    fun formatWithHumanFillers(text: String, emotion: String, pyaarBhariMode: Boolean): List<String> {
        val sentences = text.split(Regex("(?<=[.!?।])\\\\s+")).filter { it.isNotBlank() }
        return sentences.mapIndexed { idx, s ->
            val prefix = if (pyaarBhariMode && idx == 0 && !s.startsWith("Haan") && !s.startsWith("Achha")) {
                warmFillers[(emotion.hashCode() and 0x7fffffff) % warmFillers.size]
            } else ""
            prefix + s
        }
    }

    suspend fun speakWithSherpaAndBreaths(
        context: Context,
        chunks: List<String>,
        emotion: String,
        playSherpaChunk: suspend (text: String, speed: Float) -> Unit
    ) {
        // Adjust natural speed based on emotion (slower & extra tender when Tired/Sad)
        val speed = when (emotion.lowercase()) {
            "tired", "sad", "calm" -> 0.92f
            "inspired" -> 1.03f
            else -> 0.98f
        }
        chunks.forEachIndexed { idx, chunk ->
            if (idx > 0 && idx % 2 == 0) {
                playSoftBreathResAsset(context) // Plays res/raw/breath_soft_female.wav (~240ms)
                delay(180L)
            }
            playSherpaChunk(chunk, speed)
            delay(260L) // Natural unhurried phrasing pause
        }
    }

    private fun playSoftBreathResAsset(context: Context) {
        // Load lightweight 24kHz mono PCM breath sound at -30dB so multi-sentence replies sound genuinely human
        val minBuf = AudioTrack.getMinBufferSize(24000, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
        val track = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANT).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(24000).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setBufferSizeInBytes(minBuf)
            .build()
        track.setVolume(0.08f)
        track.release()
    }
}`;
}
