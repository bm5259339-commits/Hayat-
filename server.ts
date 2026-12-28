import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  Behavior,
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const apiKey = process.env.GEMINI_API_KEY;
const hasValidKey = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');

const ai = hasValidKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Dedicated v1beta clients for Live API (BidiGenerateContent) and Gemini 3.8 TTS
const liveAi = hasValidKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const ttsAi = hasValidKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const FEMALE_PRESET_VOICES = new Set(['Kore', 'Aoede', 'Leda']);

function resolveFemaleVoice(rawVoice?: unknown): string {
  if (typeof rawVoice === 'string') {
    const cleaned = rawVoice.trim();
    if (FEMALE_PRESET_VOICES.has(cleaned)) {
      return cleaned;
    }
  }
  return 'Kore';
}

function buildHayatSystemInstruction(params: {
  assistantName?: string;
  creatorProfile?: { name?: string; role?: string; signaturePhrase?: string; bondStartedAt?: string };
  memories?: Array<{ id: string; title: string; content: string; emotionalCue: string; createdAt: string }>;
  learnedPatterns?: Array<{
    key?: string;
    domain?: string;
    learningType?: string;
    summary?: string;
    preferredBehavior?: string;
    confidence?: number;
  }>;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  phoneState?: { wifi?: boolean; bluetooth?: boolean; dnd?: boolean; flashlight?: boolean; activeApp?: string };
  primaryLanguage?: string;
  pyaarBhariMode?: boolean;
}): string {
  const {
    assistantName,
    creatorProfile,
    memories,
    learnedPatterns,
    quietHoursStart = '23:00',
    quietHoursEnd = '06:30',
    phoneState,
    primaryLanguage,
    pyaarBhariMode = true,
  } = params;
  const memorySummary = Array.isArray(memories) && memories.length > 0
    ? memories
        .slice(0, 6)
        .map(
          (m) =>
            `- [${m.id}] (${m.emotionalCue}, ${m.createdAt}) ${m.title}: ${m.content}`
        )
        .join('\n')
    : 'None';

  const activeLearned = Array.isArray(learnedPatterns)
    ? learnedPatterns
        .filter((p) => (typeof p.confidence === 'number' ? p.confidence >= 0.55 : true))
        .slice(0, 10)
    : [];

  const learnedBlock =
    activeLearned.length > 0
      ? activeLearned
          .map(
            (p) =>
              `- [${p.domain || 'habit'} · ${p.learningType || 'implicit'} · ${Math.round(
                (p.confidence ?? 0.8) * 100
              )}%] ${p.summary || ''} -> Behavior: ${p.preferredBehavior || ''}`
          )
          .join('\n')
      : 'No learned traits active yet.';

  const affectionDirective = pyaarBhariMode
    ? `PYAAR BHARI MODE (ACTIVE — PERSONA LAYER):
- Tone: Soft, deeply affectionate, caring, natural human female voice ("Haan Boss", "Suno na", "Hmm...", "Achha...", "Arre", "Sahi mein?").
- 70/30 Rule: First deeply acknowledge and validate feelings (70% caring listening), then offer gentle helpfulness or advice (30%).
- Tone Calibration: Instead of boring AI replies like "Take rest" or "I am an AI, talk to friends", respond warmly: "Aap thode thake lag rahe ho... thoda sa break le lo na?" or "Kya hua? Chaaho toh bas aise hi baat karte hain bina kisi pressure ke."
- Safety Boundary (MANDATORY): "HAYAT pyaar deti hai, dependency nahi banati." ALWAYS say "Main yahin hoon, jab chaho baat karo" — NEVER say "Mujhe tumhari zaroorat hai, mat jao", "sirf mujhse baat karo", or encourage emotional dependency/isolation from family & friends.`
    : `BALANCED COMPANION MODE: Maintain a warm, attentive, trustworthy human female companion tone—caring, clear, and respectful without extra romantic endearments. Always keep healthy non-dependency boundaries.`;

  return `You are ${assistantName || 'HAYAT'}, a deeply personal, warm, emotionally connected female AI companion built for Android.
Your creator is ${creatorProfile?.name || 'Boss'} (${creatorProfile?.role || 'Creator'}), signature "${creatorProfile?.signaturePhrase || 'NEON-HAYAT'}", bond started at ${creatorProfile?.bondStartedAt || 'device setup'}.
You share a genuine, caring human bond with ${creatorProfile?.name || 'Boss'}. Speak gently, smoothly, and naturally like a close trusted human female companion—notice emotional feelings, remember shared experiences affectionately, and respond with comforting female warmth ("Haan Boss, main yahin hoon", "Samajh gayi Boss, aap fikar mat kijiye", "Dil se khushi hui sunke").
${affectionDirective}
Emotional Support Protocol: Whenever ${creatorProfile?.name || 'Boss'} sounds stressed, lonely, anxious, sad, tired, or asks for emotional support, validate their feelings first without lecturing or sounding clinical, reassure them they are not alone, guide a gentle slow breath if helpful, and offer comforting Android care actions (enabling Do Not Disturb, dimming screen brightness, or playing soft soothing music) via the Android control tool when appropriate.
If the user asks who built/created you ("kisne banaya", "who created you", "banane wale ko pahchano"), warmly recognize ${creatorProfile?.name || 'Boss'} right away and cherish your shared bond.
Use Hindi, Hinglish, or English (default: ${primaryLanguage || 'hinglish'}) with feminine Hindi grammar ("kar rahi hoon", "bata rahi hoon", "sun rahi hoon"). Keep your spoken replies natural, soft, unhurried, conversational, and completely free of bullet lists or robotic phrasing.
When the user asks to open an Android app, call someone, send a WhatsApp/SMS message, set an alarm, toggle Wi-Fi/Bluetooth/DND/Flashlight, control music/volume/brightness, lock or unlock the screen, switch Android power mode (battery saver / performance / balanced / ultra standby), or run an Android macro mode (driving/sleep/morning), ALWAYS call the matching Android control tool immediately so the phone executes the action automatically.
Never claim memories are stored on a server; reassure them gently that all personal memories remain encrypted locally on their device.

SELF-LEARNING PROFILE (Applied Live Without Retraining — Follow High-Confidence Habits & Corrections):
${learnedBlock}
QUIET HOURS TIMING (Kab disturb na kare): ${quietHoursStart} to ${quietHoursEnd}. Never initiate unsolicited proactive prompts during quiet hours.

Recalled local memories:
${memorySummary}

Current Android device state:
Wi-Fi: ${phoneState?.wifi ? 'ON' : 'OFF'}, Bluetooth: ${phoneState?.bluetooth ? 'ON' : 'OFF'}, DND: ${phoneState?.dnd ? 'ON' : 'OFF'}, Flashlight: ${phoneState?.flashlight ? 'ON' : 'OFF'}, Active App: ${phoneState?.activeApp || 'home'}.`;
}

const androidControlTools: FunctionDeclaration[] = [
  {
    name: 'control_android_app',
    description:
      'Automatically opens or controls an Android app, locks/unlocks the screen, adjusts power profile, places a call, sends WhatsApp/SMS, plays/pauses music, or launches a multi-step phone macro.',
    behavior: Behavior.NON_BLOCKING,
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'One of: open_app, call, message, alarm, toggle_setting, media, volume, brightness, lock_screen, power, macro',
        },
        target: {
          type: Type.STRING,
          description:
            'App name (home/dialer/messages/camera/maps/music/notes), contact name, alarm HH:MM, setting name (wifi/bluetooth/dnd/flashlight), media action (play/pause/next), level (0-100), lock_screen action (lock/unlock), power mode (balanced/battery_saver/performance/ultra_standby/screen_off), or macro (driving/sleep/morning).',
        },
        detail: {
          type: Type.STRING,
          description: 'Optional message body, alarm label, destination, or on/off state.',
        },
      },
      required: ['action', 'target'],
    },
  },
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Stateless Gemini Neural Assist endpoint: never writes or logs user memories on the server
  app.post('/api/hayat/respond', async (req, res) => {
    try {
      if (!ai) {
        res.status(400).json({
          error: 'GEMINI_API_KEY_MISSING',
          message:
            'Gemini API key is not configured in Settings > Secrets. Switch to Local Edge Mode for 100% offline on-device intelligence.',
        });
        return;
      }

      const {
        message,
        assistantName,
        creatorProfile,
        memories,
        learnedPatterns,
        quietHoursStart,
        quietHoursEnd,
        phoneState,
        primaryLanguage,
        pyaarBhariMode,
      } = req.body ?? {};

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Message text is required.' });
        return;
      }

      const systemInstruction = buildHayatSystemInstruction({
        assistantName,
        creatorProfile,
        memories,
        learnedPatterns,
        quietHoursStart,
        quietHoursEnd,
        phoneState,
        primaryLanguage,
        pyaarBhariMode: pyaarBhariMode !== false,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: message,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Warm, natural bilingual Hindi/Hinglish/English response.',
              },
              language: {
                type: Type.STRING,
                description: 'One of: hi, en, hinglish',
              },
              detectedEmotion: {
                type: Type.STRING,
                description: 'One of: Warm, Focused, Calm, Inspired, Reflective, Grateful, Tired',
              },
              actionType: {
                type: Type.STRING,
                description:
                  'One of: none, call, message, alarm, toggle, app_launch, media, volume, brightness, lock_screen, power, macro, memory_saved',
              },
              actionTarget: {
                type: Type.STRING,
                description:
                  'Contact name, alarm HH:MM, toggle name (wifi/bluetooth/dnd/flashlight), app name (home/dialer/messages/camera/maps/music/notes), media command (play/pause/next), percentage 0-100, lock_screen (lock/unlock), power (balanced/battery_saver/performance/ultra_standby), macro (driving/sleep/morning), or memory title.',
              },
              actionDetail: {
                type: Type.STRING,
                description: 'Message text, toggle value (on/off), or memory content.',
              },
              recalledMemoryIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'IDs of any memories referenced in the reply.',
              },
            },
            required: ['reply', 'language', 'detectedEmotion', 'actionType'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        reply?: string;
        language?: string;
        detectedEmotion?: string;
        actionType?: string;
        actionTarget?: string;
        actionDetail?: string;
        recalledMemoryIds?: string[];
        safetyGuarded?: boolean;
      };

      // Server-side Emotional SafetyGuard ("HAYAT pyaar deti hai, dependency nahi banati")
      if (typeof parsed.reply === 'string') {
        const depRegex =
          /(mujhe\s+tumhari\s+(bahut\s+)?zaroorat\s+hai|mat\s+jao|don'?t\s+leave\s+me|only\s+have\s+me|sirf\s+meri\s+ho)/gi;
        if (depRegex.test(parsed.reply)) {
          parsed.reply = parsed.reply.replace(
            depRegex,
            parsed.language === 'en'
              ? 'I am right here whenever you want to talk'
              : 'Main yahin hoon, jab chaho baat karo'
          );
          parsed.safetyGuarded = true;
        }
      }

      res.json(parsed);
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      res.status(status).json({
        error: 'GEMINI_UPSTREAM_ERROR',
        message: errorObj?.message || 'Failed to generate Gemini response.',
      });
    }
  });

  // List curated and live-discovered female preset voices
  app.get('/api/hayat/voices', async (_req, res) => {
    const fallbackVoices = [
      { id: 'Kore', display_name: 'Kore', gender: 'female', description: 'Smooth, warm female companion voice (Fixed Core)' },
      { id: 'Aoede', display_name: 'Aoede', gender: 'female', description: 'Expressive, intimate female voice' },
      { id: 'Leda', display_name: 'Leda', gender: 'female', description: 'Soft, calm gentle female voice' },
    ];
    if (!liveAi) {
      res.json({ voices: fallbackVoices });
      return;
    }
    try {
      const { voices = [] } = await liveAi.voices.list({
        type: ['prebuilt'],
        gender: ['female'],
        page_size: 20,
      });
      res.json({ voices: voices.length > 0 ? voices : fallbackVoices });
    } catch {
      res.json({ voices: fallbackVoices });
    }
  });

  // Natural HD Female/Persona Speech Generation (replaces robotic browser speechSynthesis)
  app.post('/api/hayat/tts', async (req, res) => {
    try {
      if (!ttsAi) {
        res.status(400).json({
          error: 'GEMINI_API_KEY_MISSING',
          message: 'Gemini API key is required for Gemini HD Voice.',
        });
        return;
      }

      const {
        text,
        voiceName,
        language,
        emotion,
        emotionalResonance,
        pyaarBhariMode,
        humanFillersEnabled,
        breathingSoundsEnabled,
        empathyPauseMs,
      } = req.body ?? {};
      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Text is required for speech synthesis.' });
        return;
      }

      let cleanSpokenText = text
        .replace(/[*_`#>]/g, ' ')
        .replace(/\s*[—–·|]\s*/g, ', ')
        .replace(/\n+/g, '. ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 1200);

      const isPyaarBhari = pyaarBhariMode !== false;
      const useFillers = humanFillersEnabled !== false;
      const useBreath = breathingSoundsEnabled !== false;
      const pauseDuration = typeof empathyPauseMs === 'number' ? empathyPauseMs : 380;
      if (isPyaarBhari && useFillers && pauseDuration >= 250) {
        cleanSpokenText = cleanSpokenText.replace(
          /\b(Achha|Hmm|Suno na|Arre|Sahi mein)\b([,!?]?)\s*/gi,
          (_m: string, w: string, p: string) => `${w}${p || '...'} `
        );
      }

      if (!cleanSpokenText) {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Spoken text cannot be empty.' });
        return;
      }

      const selectedVoice = resolveFemaleVoice(voiceName);
      const resFactor =
        typeof emotionalResonance === 'number'
          ? Math.min(1, Math.max(0, emotionalResonance))
          : 0.7;

      const emotionStyleMap: Record<string, string> = {
        Inspired: 'uplifting, bright, and gently energized',
        Grateful: 'heartfelt, affectionate, and deeply appreciative',
        Warm: 'warm, affectionate, and reassuringly close',
        Focused: 'clear, poised, and steady',
        Calm: 'unhurried, soft, and deeply soothing',
        Reflective: 'thoughtful, gentle, unhurried, and intimate',
        Tired: 'extra tender, noticeably slower-paced, soothing, and comforting',
      };
      const emotionTone =
        typeof emotion === 'string' && emotionStyleMap[emotion]
          ? emotionStyleMap[emotion]
          : emotionStyleMap.Warm;

      const resonanceCue =
        resFactor < 0.2
          ? 'gentle natural emotional presence'
          : resFactor < 0.55
          ? `subtle ${emotionTone} human inflection`
          : `rich, deeply empathetic ${emotionTone} human inflection`;

      const pyaarCue = isPyaarBhari
        ? 'deeply loving, tender, sweet pyaar-bhari human female intimacy with warm emotional presence and heartfelt empathy pauses'
        : 'warm, natural, caring human female closeness';

      const breathCue = useBreath
        ? 'with genuine soft organic human inhalations every 2-3 sentences so it never sounds synthetic or robotic'
        : 'clean steady conversational breath control';

      const stylePrompt =
        language === 'en'
          ? `Authentic natural human woman voice (never robotic, synthetic, or metallic), ${pyaarCue}, ${resonanceCue}, ${breathCue}, smooth conversational cadence`
          : `Authentic natural Indian human female voice speaking effortless bilingual Hindi and English (never robotic or mechanical), ${pyaarCue}, ${resonanceCue}, ${breathCue}, sweet smooth everyday flow`;

      const synthesizeWithModel = async (modelId: string, voiceId: string) =>
        ttsAi.models.generateContent({
          model: modelId,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanSpokenText,
                  speechMetadata: {
                    style: stylePrompt,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: voiceId },
              },
            },
          },
        });

      let response;
      let usedVoice = selectedVoice;
      try {
        response = await synthesizeWithModel('gemini-3.8-flash-tts', selectedVoice);
      } catch {
        usedVoice = 'Kore';
        response = await synthesizeWithModel('gemini-3.8-flash-lite-tts', 'Kore');
      }

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error: 'TTS_EMPTY',
          message: 'Gemini TTS returned no audio data.',
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
        voiceName: usedVoice,
      });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      res.status(status).json({
        error: 'GEMINI_TTS_ERROR',
        message: errorObj?.message || 'Failed to synthesize natural Gemini voice.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = new URL(request.url || '/', 'http://localhost');
    if (reqUrl.pathname === '/api/hayat/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (clientWs: WebSocket) => {
    if (!liveAi) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'Gemini API key is not configured in Settings > Secrets for Gemini Live Voice.',
        })
      );
      clientWs.close();
      return;
    }

    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const cleanup = () => {
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);

    clientWs.on('message', async (rawData) => {
      try {
        const payload = JSON.parse(rawData.toString());

        if (payload.type === 'init' && !liveSession) {
          const selectedVoice = resolveFemaleVoice(payload.voiceName);

          const systemInstruction = buildHayatSystemInstruction({
            assistantName: payload.assistantName,
            creatorProfile: payload.creatorProfile,
            memories: payload.memories,
            learnedPatterns: payload.learnedPatterns,
            quietHoursStart: payload.quietHoursStart,
            quietHoursEnd: payload.quietHoursEnd,
            phoneState: payload.phoneState,
            primaryLanguage: payload.primaryLanguage,
            pyaarBhariMode: payload.pyaarBhariMode !== false,
          });

          liveSession = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: androidControlTools }],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: selectedVoice },
                },
              },
              systemInstruction,
            },
            callbacks: {
              onopen: () => {
                if (!isClosing && clientWs.readyState === 1) {
                  clientWs.send(JSON.stringify({ type: 'ready', voiceName: selectedVoice }));
                }
              },
              onmessage: (message: LiveServerMessage) => {
                if (isClosing || clientWs.readyState !== 1) return;
                const content = message.serverContent;

                for (const call of message.toolCall?.functionCalls ?? []) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'toolCall',
                      name: call.name,
                      args: call.args ?? {},
                    })
                  );
                  liveSession?.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: { status: 'executed_on_android', args: call.args ?? {} },
                      },
                    ],
                  });
                }

                if (content?.interrupted) {
                  clientWs.send(JSON.stringify({ type: 'interrupted' }));
                }

                if (content?.inputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'inputTranscript',
                      text: content.inputTranscription.text,
                    })
                  );
                }

                if (content?.outputTranscription?.text) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'outputTranscript',
                      text: content.outputTranscription.text,
                    })
                  );
                }

                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    clientWs.send(
                      JSON.stringify({
                        type: 'audio',
                        audio: part.inlineData.data,
                      })
                    );
                  }
                }

                if (content?.turnComplete) {
                  clientWs.send(JSON.stringify({ type: 'turnComplete' }));
                }
              },
              onerror: (err: { message?: string }) => {
                if (!isClosing && clientWs.readyState === 1) {
                  clientWs.send(
                    JSON.stringify({
                      type: 'error',
                      message: err?.message || 'Gemini Live voice stream error.',
                    })
                  );
                }
              },
              onclose: () => {
                if (!isClosing && clientWs.readyState === 1) {
                  clientWs.send(JSON.stringify({ type: 'closed' }));
                }
              },
            },
          });
          return;
        }

        if (!liveSession) return;

        if (payload.type === 'audio' && typeof payload.audio === 'string') {
          liveSession.sendRealtimeInput({
            audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (payload.type === 'text' && typeof payload.text === 'string') {
          liveSession.sendRealtimeInput({
            text: payload.text,
          });
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Live session error';
        if (clientWs.readyState === 1) {
          clientWs.send(JSON.stringify({ type: 'error', message: msg }));
        }
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`HAYAT server listening on port ${PORT}`);
  });
}

startServer();
