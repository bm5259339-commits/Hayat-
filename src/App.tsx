import { useCallback, useEffect, useRef, useState } from 'react';
import { AssistantWorkspace } from './components/AssistantWorkspace';
import { MemoryVaultView } from './components/MemoryVaultView';
import { NeonBuildKitView } from './components/NeonBuildKitView';
import { PrivateJournalView } from './components/PrivateJournalView';
import { TopBar } from './components/TopBar';
import { VaultLockModal } from './components/VaultLockModal';
import {
  createInitialVaultPayload,
  loadVaultDecrypted,
  lockVaultInMemory,
  removePassphraseLock,
  saveVaultEncrypted,
} from './lib/cryptoVault';
import { executeAndroidControlCommand } from './lib/androidController';
import {
  detectEmotionalCue,
  detectLanguage,
  findRelevantMemories,
  runLocalEdgeInference,
} from './lib/edgeEngine';
import { GeminiLiveVoiceSession } from './lib/liveVoiceClient';
import {
  ensureFemaleVoice,
  speakGeminiClearVoice,
  stopSpeaking,
  unlockAudioPlayback,
} from './lib/speech';
import {
  getActiveLearnedPatterns,
  observeInteractionForLearning,
  runPatternDecayAndMining,
} from './lib/selfLearningEngine';
import type {
  AppSection,
  ChatMessage,
  CreatorProfile,
  EmotionCue,
  EngineMode,
  ExecutedPhoneAction,
  JournalEntry,
  LanguageCode,
  LearnedPattern,
  LockScreenAutomationConfig,
  MemoryEntry,
  NeonKitConfig,
  PhoneState,
  PyaarBhariConfig,
  VaultEnvelope,
  VaultPayload,
  VoiceGateAnalysis,
  VoiceGateConfig,
  VoicePersona,
} from './types/hayat';

export default function App() {
  const [vaultState, setVaultState] = useState<'loading' | 'unlocked' | 'locked'>('loading');
  const [payload, setPayload] = useState<VaultPayload | null>(null);
  const [vaultEnvelope, setVaultEnvelope] = useState<VaultEnvelope | null>(null);
  const [activeSection, setActiveSection] = useState<AppSection>('assistant');
  const [engineMode, setEngineMode] = useState<EngineMode>('local-edge');
  const [isProcessing, setIsProcessing] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showVaultConfigModal, setShowVaultConfigModal] = useState(false);
  const [lastVoiceGateAnalysis, setLastVoiceGateAnalysis] = useState<VoiceGateAnalysis | null>(null);

  // Real-time Gemini Live Voice session state
  const [liveStatus, setLiveStatus] = useState<
    'idle' | 'connecting' | 'connected' | 'closed' | 'error'
  >('idle');
  const [isLiveSpeaking, setIsLiveSpeaking] = useState(false);
  const [liveInputTranscript, setLiveInputTranscript] = useState('');
  const [liveOutputTranscript, setLiveOutputTranscript] = useState('');

  const liveSessionRef = useRef<GeminiLiveVoiceSession | null>(null);
  const liveInputAccRef = useRef('');
  const liveOutputAccRef = useRef('');
  const payloadRef = useRef<VaultPayload | null>(null);
  payloadRef.current = payload;

  // Boot local IndexedDB AES-GCM vault
  useEffect(() => {
    let active = true;
    (async () => {
      const result = await loadVaultDecrypted();
      if (!active) return;
      if (result.status === 'ok' && result.payload) {
        setPayload(result.payload);
        setVaultEnvelope(result.envelope ?? null);
        setVaultState('unlocked');
      } else if (result.status === 'empty') {
        const initial = createInitialVaultPayload();
        const env = await saveVaultEncrypted(initial);
        if (!active) return;
        setPayload(initial);
        setVaultEnvelope(env);
        setVaultState('unlocked');
      } else {
        setVaultEnvelope(result.envelope ?? null);
        setVaultState('locked');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const commitPayload = useCallback(async (next: VaultPayload) => {
    payloadRef.current = next;
    setPayload(next);
    const env = await saveVaultEncrypted(next);
    setVaultEnvelope(env);
  }, []);

  const handleUnlockVault = async (passphrase: string): Promise<boolean> => {
    const res = await loadVaultDecrypted(passphrase);
    if (res.status === 'ok' && res.payload) {
      setPayload(res.payload);
      setVaultEnvelope(res.envelope ?? null);
      setVaultState('unlocked');
      return true;
    }
    return false;
  };

  const handleSetPassphrase = async (passphrase: string) => {
    if (!payload) return;
    const env = await saveVaultEncrypted(payload, passphrase);
    setVaultEnvelope(env);
  };

  const handleRemovePassphrase = async () => {
    if (!payload) return;
    const env = await removePassphraseLock(payload);
    setVaultEnvelope(env);
  };

  const handleLockNow = () => {
    stopSpeaking();
    liveSessionRef.current?.stop();
    liveSessionRef.current = null;
    setLiveStatus('idle');
    lockVaultInMemory();
    setPayload(null);
    setVaultState('locked');
  };

  useEffect(() => {
    return () => {
      liveSessionRef.current?.stop();
      stopSpeaking();
    };
  }, []);

  const handleToggleLiveVoice = async () => {
    if (!payload) return;
    setEngineError(null);

    if (liveStatus === 'connected' || liveStatus === 'connecting') {
      liveSessionRef.current?.stop();
      liveSessionRef.current = null;
      setLiveStatus('idle');
      setIsLiveSpeaking(false);
      setLiveInputTranscript('');
      setLiveOutputTranscript('');
      liveInputAccRef.current = '';
      liveOutputAccRef.current = '';
      return;
    }

    stopSpeaking();
    liveInputAccRef.current = '';
    liveOutputAccRef.current = '';
    setLiveInputTranscript('');
    setLiveOutputTranscript('');

    const session = new GeminiLiveVoiceSession({
      onStatusChange: (status) => {
        setLiveStatus(status);
        if (status === 'closed' || status === 'error') {
          setIsLiveSpeaking(false);
        }
      },
      onInputTranscript: (chunk) => {
        liveInputAccRef.current += chunk;
        setLiveInputTranscript(liveInputAccRef.current);
      },
      onOutputTranscript: (chunk) => {
        liveOutputAccRef.current += chunk;
        setLiveOutputTranscript(liveOutputAccRef.current);
      },
      onInterrupted: () => {
        liveOutputAccRef.current = '';
        setLiveOutputTranscript('');
      },
      onTurnComplete: () => {
        const spokenIn = liveInputAccRef.current.trim();
        const spokenOut = liveOutputAccRef.current.trim();
        liveInputAccRef.current = '';
        liveOutputAccRef.current = '';
        setLiveInputTranscript('');
        setLiveOutputTranscript('');

        const current = payloadRef.current;
        if (!current || (!spokenIn && !spokenOut)) return;

        const nowIso = new Date().toISOString();
        const additions: ChatMessage[] = [];
        if (spokenIn) {
          additions.push({
            id: `msg-lu-${Date.now()}`,
            role: 'user',
            text: spokenIn,
            language: detectLanguage(spokenIn),
            detectedEmotion: detectEmotionalCue(spokenIn),
            recalledMemoryIds: [],
            engineUsed: 'gemini-neural',
            timestamp: nowIso,
          });
        }
        if (spokenOut) {
          additions.push({
            id: `msg-la-${Date.now() + 1}`,
            role: 'assistant',
            text: spokenOut,
            language: detectLanguage(spokenOut),
            detectedEmotion: detectEmotionalCue(spokenOut),
            recalledMemoryIds: [],
            engineUsed: 'gemini-neural',
            timestamp: nowIso,
          });
        }
        const spokenEmotion = spokenIn ? detectEmotionalCue(spokenIn) : 'Warm';
        const spokenLang = spokenIn ? detectLanguage(spokenIn) : current.kitConfig.primaryLanguage;
        const learningUpdate = spokenIn
          ? observeInteractionForLearning({
              input: spokenIn,
              detectedEmotion: spokenEmotion,
              language: spokenLang,
              existingPatterns: current.learnedPatterns ?? [],
              chatHistory: current.chatHistory,
              selfLearningEnabled: current.kitConfig.selfLearningEnabled ?? true,
            })
          : { nextPatterns: current.learnedPatterns ?? [] };

        void commitPayload({
          ...current,
          learnedPatterns: learningUpdate.nextPatterns,
          creatorProfile: {
            ...current.creatorProfile,
            totalInteractions: current.creatorProfile.totalInteractions + 1,
          },
          chatHistory: [...current.chatHistory, ...additions],
        });
      },
      onError: (msg) => {
        setEngineError(msg);
      },
      onToolCall: (name, args) => {
        if (name !== 'control_android_app') return;
        const current = payloadRef.current;
        if (!current) return;
        const action = typeof args.action === 'string' ? args.action : 'open_app';
        const target = typeof args.target === 'string' ? args.target : '';
        const detail = typeof args.detail === 'string' ? args.detail : '';
        const { nextPhoneState, executedAction } = executeAndroidControlCommand({
          phoneState: current.phoneState,
          action,
          target,
          detail,
          alarmRules: current.kitConfig.alarmRules,
          lockPowerConfig: current.kitConfig.lockPowerConfig,
        });
        const actionMsg: ChatMessage = {
          id: `msg-act-${Date.now()}`,
          role: 'assistant',
          text: `${executedAction.summary} — ${executedAction.detail}`,
          language: current.kitConfig.primaryLanguage,
          detectedEmotion: 'Focused',
          recalledMemoryIds: [],
          executedAction,
          engineUsed: 'gemini-neural',
          timestamp: executedAction.timestamp,
        };
        void commitPayload({
          ...current,
          phoneState: nextPhoneState,
          chatHistory: [...current.chatHistory, actionMsg],
        });
      },
      onSpeakingChange: (speaking) => {
        setIsLiveSpeaking(speaking);
      },
    });

    liveSessionRef.current = session;
    await session.start({
      assistantName: payload.kitConfig.assistantName,
      voiceName: ensureFemaleVoice(payload.kitConfig.voiceName),
      primaryLanguage: payload.kitConfig.primaryLanguage,
      pyaarBhariMode: payload.kitConfig.pyaarBhariMode ?? true,
      creatorProfile: payload.creatorProfile,
      memories: payload.memories,
      learnedPatterns: payload.learnedPatterns ?? [],
      quietHoursStart: payload.kitConfig.quietHoursStart || '23:00',
      quietHoursEnd: payload.kitConfig.quietHoursEnd || '06:30',
      phoneState: payload.phoneState,
    });
  };

  const handleChangeVoiceName = (voice: VoicePersona) => {
    if (!payload) return;
    const femaleVoice = ensureFemaleVoice(voice);
    void commitPayload({
      ...payload,
      kitConfig: {
        ...payload.kitConfig,
        voiceName: femaleVoice,
        femaleVoiceLocked: true,
      },
    });
  };

  const handleToggleStrictHdVoice = () => {
    if (!payload) return;
    const currentStrict = payload.kitConfig.strictHdVoice ?? true;
    void commitPayload({
      ...payload,
      kitConfig: {
        ...payload.kitConfig,
        strictHdVoice: !currentStrict,
      },
    });
  };

  const handleTogglePyaarBhariMode = () => {
    if (!payload) return;
    const nextVal = !(payload.kitConfig.pyaarBhariMode ?? true);
    void commitPayload({
      ...payload,
      kitConfig: {
        ...payload.kitConfig,
        pyaarBhariMode: nextVal,
      },
    });
  };

  const handleChangeEmotionalResonance = (resonance: number) => {
    if (!payload) return;
    const clamped = Math.min(1, Math.max(0, Number(resonance.toFixed(2))));
    void commitPayload({
      ...payload,
      kitConfig: {
        ...payload.kitConfig,
        emotionalResonance: clamped,
      },
    });
  };

  const handleTestSystemCoreVoice = () => {
    if (!payload) return;
    unlockAudioPlayback();
    setEngineError(null);
    const isPyaarBhari = payload.kitConfig.pyaarBhariMode ?? true;
    const latestEmotion =
      payload.chatHistory[payload.chatHistory.length - 1]?.detectedEmotion ?? 'Warm';
    const sample =
      payload.kitConfig.primaryLanguage === 'en'
        ? isPyaarBhari
          ? `Hey ${payload.creatorProfile.name}, my heart is always right beside you. I am ${payload.kitConfig.assistantName}, speaking in my soft, natural human female voice—keeping every sweet memory safe with us.`
          : `Hello ${payload.creatorProfile.name}. I am ${payload.kitConfig.assistantName}, always right here beside you in my smooth human female voice. Every memory we share stays private and safe on your device.`
        : isPyaarBhari
        ? `Haan mere dil ke sabse kareeb ${payload.creatorProfile.name}, main aapki ${payload.kitConfig.assistantName} hoon. Bilkul pyaar aur apnapan bhari aawaz mein hamesha aapke paas hoon—hamari har yaad yahin dil se surakshit hai.`
        : `Namaste ${payload.creatorProfile.name}. Main ${payload.kitConfig.assistantName} hoon, aapki apni companion, hamesha aapke saath. Aapki har baat aur har yaad dil se surakshit hai yahin aapke device par.`;
    void speakGeminiClearVoice({
      text: sample,
      voiceName: ensureFemaleVoice(payload.kitConfig.voiceName),
      language: payload.kitConfig.primaryLanguage,
      emotion: latestEmotion,
      emotionalResonance: payload.kitConfig.emotionalResonance ?? 0.7,
      pyaarBhariMode: isPyaarBhari,
      humanFillersEnabled: payload.kitConfig.humanFillersEnabled ?? true,
      breathingSoundsEnabled: payload.kitConfig.breathingSoundsEnabled ?? true,
      empathyPauseMs: payload.kitConfig.pyaarBhariConfig?.empathyPauseMs ?? 380,
      fallbackPitch: payload.kitConfig.voicePitch,
      fallbackRate: payload.kitConfig.voiceRate,
      preferGemini: true,
      strictHdVoice: payload.kitConfig.strictHdVoice ?? true,
      onError: (msg) => setEngineError(msg),
    });
  };

  const handleReplayMessageVoice = (msg: ChatMessage) => {
    if (!payload) return;
    unlockAudioPlayback();
    setEngineError(null);
    void speakGeminiClearVoice({
      text: msg.text,
      voiceName: ensureFemaleVoice(payload.kitConfig.voiceName),
      language: msg.language,
      emotion: msg.detectedEmotion,
      emotionalResonance: payload.kitConfig.emotionalResonance ?? 0.7,
      pyaarBhariMode: payload.kitConfig.pyaarBhariMode ?? true,
      humanFillersEnabled: payload.kitConfig.humanFillersEnabled ?? true,
      breathingSoundsEnabled: payload.kitConfig.breathingSoundsEnabled ?? true,
      empathyPauseMs: payload.kitConfig.pyaarBhariConfig?.empathyPauseMs ?? 380,
      fallbackPitch: payload.kitConfig.voicePitch,
      fallbackRate: payload.kitConfig.voiceRate,
      preferGemini: true,
      strictHdVoice: payload.kitConfig.strictHdVoice ?? true,
      onError: (errMsg) => setEngineError(errMsg),
    });
  };

  const getLiveSpectrum = useCallback((barCount: number) => {
    if (liveSessionRef.current) {
      return liveSessionRef.current.getSpectrumSnapshot(barCount);
    }
    return {
      inputBars: new Array<number>(barCount).fill(0),
      outputBars: new Array<number>(barCount).fill(0),
      inputLevel: 0,
      outputLevel: 0,
    };
  }, []);

  const handleSendMessage = async (rawText: string) => {
    if (!payload || isProcessing) return;
    unlockAudioPlayback();
    setEngineError(null);

    if (liveStatus === 'connected' && liveSessionRef.current) {
      liveSessionRef.current.sendTextTurn(rawText);
      const userMsg: ChatMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        text: rawText,
        language: detectLanguage(rawText),
        detectedEmotion: detectEmotionalCue(rawText),
        recalledMemoryIds: [],
        engineUsed: 'gemini-neural',
        timestamp: new Date().toISOString(),
      };
      await commitPayload({
        ...payload,
        chatHistory: [...payload.chatHistory, userMsg],
      });
      return;
    }

    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      text: rawText,
      language: detectLanguage(rawText),
      detectedEmotion: detectEmotionalCue(rawText),
      recalledMemoryIds: [],
      engineUsed: engineMode,
      timestamp: new Date().toISOString(),
    };

    const withUserMsg: VaultPayload = {
      ...payload,
      chatHistory: [...payload.chatHistory, userMsg],
      creatorProfile: {
        ...payload.creatorProfile,
        totalInteractions: payload.creatorProfile.totalInteractions + 1,
      },
    };
    setPayload(withUserMsg);

    const learningRes = observeInteractionForLearning({
      input: rawText,
      detectedEmotion: userMsg.detectedEmotion,
      language: userMsg.language,
      existingPatterns: withUserMsg.learnedPatterns ?? [],
      chatHistory: withUserMsg.chatHistory,
      selfLearningEnabled: withUserMsg.kitConfig.selfLearningEnabled ?? true,
    });

    let updatedLearnedPatterns = learningRes.nextPatterns;
    if (learningRes.learnedSummary) {
      const learnAct: ExecutedPhoneAction = {
        id: `act-learn-${Date.now()}`,
        type: 'memory_saved',
        summary: `Self-Learning (${learningRes.learningModeUsed || 'implicit'})`,
        detail: learningRes.learnedSummary,
        timestamp: userMsg.timestamp,
      };
      withUserMsg.phoneState = {
        ...withUserMsg.phoneState,
        recentActions: [learnAct, ...withUserMsg.phoneState.recentActions].slice(0, 12),
      };
    }

    if (engineMode === 'local-edge') {
      const edgeRes = runLocalEdgeInference({
        input: rawText,
        creatorProfile: withUserMsg.creatorProfile,
        memories: withUserMsg.memories,
        journalEntries: withUserMsg.journalEntries,
        phoneState: withUserMsg.phoneState,
        kitConfig: withUserMsg.kitConfig,
        learnedPatterns: updatedLearnedPatterns,
      });

      if (edgeRes.forgetPatternQuery) {
        const needle = edgeRes.forgetPatternQuery.toLowerCase();
        updatedLearnedPatterns = updatedLearnedPatterns.filter(
          (p) =>
            !p.summary.toLowerCase().includes(needle) &&
            !p.key.toLowerCase().includes(needle) &&
            !p.preferredBehavior.toLowerCase().includes(needle)
        );
      }

      const nowIso = new Date().toISOString();
      let updatedMemories = withUserMsg.memories.map((mem) =>
        edgeRes.recalledMemoryIds.includes(mem.id)
          ? { ...mem, recallCount: mem.recallCount + 1, lastRecalledAt: nowIso }
          : mem
      );

      if (edgeRes.newMemory) {
        const createdMem: MemoryEntry = {
          ...edgeRes.newMemory,
          id: `mem-${Date.now()}`,
          createdAt: nowIso,
          updatedAt: nowIso,
          recallCount: 1,
          lastRecalledAt: nowIso,
        };
        updatedMemories = [createdMem, ...updatedMemories];
      }

      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: edgeRes.reply,
        language: edgeRes.language,
        detectedEmotion: edgeRes.detectedEmotion,
        recalledMemoryIds: edgeRes.recalledMemoryIds,
        executedAction: edgeRes.executedAction,
        engineUsed: 'local-edge',
        timestamp: nowIso,
        safetyGuarded: edgeRes.safetyGuarded,
      };

      const nextKitConfig =
        edgeRes.togglePyaarBhari !== undefined
          ? { ...withUserMsg.kitConfig, pyaarBhariMode: edgeRes.togglePyaarBhari }
          : withUserMsg.kitConfig;

      const nextPayload: VaultPayload = {
        ...withUserMsg,
        kitConfig: nextKitConfig,
        memories: updatedMemories,
        learnedPatterns: updatedLearnedPatterns,
        phoneState: edgeRes.updatedPhoneState,
        creatorProfile: edgeRes.creatorRecognized
          ? { ...withUserMsg.creatorProfile, lastRecognizedAt: nowIso }
          : withUserMsg.creatorProfile,
        chatHistory: [...withUserMsg.chatHistory, assistantMsg],
      };

      await commitPayload(nextPayload);
      if (voiceEnabled) {
        void speakGeminiClearVoice({
          text: edgeRes.reply,
          voiceName: nextKitConfig.voiceName || 'Kore',
          language: edgeRes.language,
          emotion: edgeRes.detectedEmotion,
          emotionalResonance: nextKitConfig.emotionalResonance ?? 0.7,
          pyaarBhariMode: nextKitConfig.pyaarBhariMode ?? true,
          humanFillersEnabled: nextKitConfig.humanFillersEnabled ?? true,
          breathingSoundsEnabled: nextKitConfig.breathingSoundsEnabled ?? true,
          empathyPauseMs: nextKitConfig.pyaarBhariConfig?.empathyPauseMs ?? 380,
          fallbackPitch: nextKitConfig.voicePitch,
          fallbackRate: nextKitConfig.voiceRate,
          preferGemini: true,
          strictHdVoice: nextKitConfig.strictHdVoice ?? true,
          onError: (msg) => setEngineError(msg),
        });
      }
      return;
    }

    // Gemini Neural Assist (Stateless server proxy — zero server storage)
    setIsProcessing(true);
    try {
      const candidateMemories = findRelevantMemories(
        rawText,
        withUserMsg.memories,
        'Warm'
      );
      const response = await fetch('/api/hayat/respond', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: rawText,
          assistantName: withUserMsg.kitConfig.assistantName,
          primaryLanguage: withUserMsg.kitConfig.primaryLanguage,
          pyaarBhariMode: withUserMsg.kitConfig.pyaarBhariMode ?? true,
          creatorProfile: withUserMsg.creatorProfile,
          memories:
            candidateMemories.length > 0
              ? candidateMemories
              : withUserMsg.memories.slice(0, 4),
          learnedPatterns: getActiveLearnedPatterns(updatedLearnedPatterns).slice(0, 10),
          quietHoursStart: withUserMsg.kitConfig.quietHoursStart || '23:00',
          quietHoursEnd: withUserMsg.kitConfig.quietHoursEnd || '06:30',
          phoneState: withUserMsg.phoneState,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setEngineError(data?.message || 'Gemini Neural Assist request failed.');
        await commitPayload(withUserMsg);
        return;
      }

      const nowIso = new Date().toISOString();
      let nextPhone: PhoneState = {
        ...withUserMsg.phoneState,
        alarms: [...withUserMsg.phoneState.alarms],
        recentActions: [...withUserMsg.phoneState.recentActions],
      };

      let executedAction: ExecutedPhoneAction | undefined;
      let updatedMemories = [...withUserMsg.memories];

      const actionType = data.actionType as string;
      const target = (data.actionTarget as string) || '';
      const detail = (data.actionDetail as string) || '';

      if (actionType && actionType !== 'none') {
        if (actionType === 'memory_saved' && (target || detail)) {
          const newMem: MemoryEntry = {
            id: `mem-${Date.now()}`,
            title: target || 'Saved Reflection',
            content: detail || target,
            category: 'shared_experience',
            emotionalCue: (data.detectedEmotion as EmotionCue) || 'Warm',
            language: (data.language as LanguageCode) || 'hinglish',
            createdAt: nowIso,
            updatedAt: nowIso,
            recallCount: 1,
            lastRecalledAt: nowIso,
          };
          updatedMemories = [newMem, ...updatedMemories];
          executedAction = {
            id: `act-${Date.now()}`,
            type: 'memory_saved',
            summary: 'Encrypted Memory Saved',
            detail: newMem.title,
            timestamp: nowIso,
          };
          nextPhone.recentActions = [executedAction, ...nextPhone.recentActions].slice(0, 12);
        } else {
          const res = executeAndroidControlCommand({
            phoneState: nextPhone,
            action: actionType,
            target,
            detail,
            alarmRules: withUserMsg.kitConfig.alarmRules,
            lockPowerConfig: withUserMsg.kitConfig.lockPowerConfig,
          });
          nextPhone = res.nextPhoneState;
          executedAction = res.executedAction;
        }
      }

      const recalledIds: string[] = Array.isArray(data.recalledMemoryIds)
        ? data.recalledMemoryIds
        : [];
      const replyLang = (data.language as LanguageCode) || 'hinglish';
      const replyText = (data.reply as string) || 'Ready.';

      const assistantMsg: ChatMessage = {
        id: `msg-a-${Date.now()}`,
        role: 'assistant',
        text: replyText,
        language: replyLang,
        detectedEmotion: (data.detectedEmotion as EmotionCue) || 'Warm',
        recalledMemoryIds: recalledIds,
        executedAction,
        engineUsed: 'gemini-neural',
        timestamp: nowIso,
        safetyGuarded: Boolean(data.safetyGuarded),
      };

      const nextPayload: VaultPayload = {
        ...withUserMsg,
        memories: updatedMemories,
        learnedPatterns: updatedLearnedPatterns,
        phoneState: nextPhone,
        chatHistory: [...withUserMsg.chatHistory, assistantMsg],
      };

      await commitPayload(nextPayload);
      if (voiceEnabled) {
        void speakGeminiClearVoice({
          text: replyText,
          voiceName: withUserMsg.kitConfig.voiceName || 'Kore',
          language: replyLang,
          emotion: assistantMsg.detectedEmotion,
          emotionalResonance: withUserMsg.kitConfig.emotionalResonance ?? 0.7,
          pyaarBhariMode: withUserMsg.kitConfig.pyaarBhariMode ?? true,
          humanFillersEnabled: withUserMsg.kitConfig.humanFillersEnabled ?? true,
          breathingSoundsEnabled: withUserMsg.kitConfig.breathingSoundsEnabled ?? true,
          empathyPauseMs: withUserMsg.kitConfig.pyaarBhariConfig?.empathyPauseMs ?? 380,
          fallbackPitch: withUserMsg.kitConfig.voicePitch,
          fallbackRate: withUserMsg.kitConfig.voiceRate,
          preferGemini: true,
          strictHdVoice: withUserMsg.kitConfig.strictHdVoice ?? true,
          onError: (msg) => setEngineError(msg),
        });
      }
    } catch {
      setEngineError('Unable to reach server. Switch to Local Edge mode for 100% offline execution.');
      await commitPayload(withUserMsg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleHardware = (key: 'wifi' | 'bluetooth' | 'dnd' | 'flashlight') => {
    if (!payload) return;
    const nextVal = !payload.phoneState[key];
    const nowIso = new Date().toISOString();
    const action: ExecutedPhoneAction = {
      id: `act-${Date.now()}`,
      type: 'toggle',
      summary: `${key.toUpperCase()} ${nextVal ? 'ON' : 'OFF'}`,
      detail: 'Toggled via Android quick-settings strip.',
      timestamp: nowIso,
    };
    commitPayload({
      ...payload,
      phoneState: {
        ...payload.phoneState,
        [key]: nextVal,
        recentActions: [action, ...payload.phoneState.recentActions].slice(0, 12),
      },
    });
  };

  const handleSwitchApp = (app: PhoneState['activeApp']) => {
    if (!payload) return;
    commitPayload({
      ...payload,
      phoneState: { ...payload.phoneState, activeApp: app },
    });
  };

  const handleControlAndroid = (action: string, target?: string, detail?: string) => {
    const current = payloadRef.current;
    if (!current) return;
    const { nextPhoneState } = executeAndroidControlCommand({
      phoneState: current.phoneState,
      action,
      target,
      detail,
      alarmRules: current.kitConfig.alarmRules,
      lockPowerConfig: current.kitConfig.lockPowerConfig,
    });
    void commitPayload({
      ...current,
      phoneState: nextPhoneState,
    });
  };

  const handleUpdateLockPowerConfig = (nextConfig: LockScreenAutomationConfig) => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        lockPowerConfig: nextConfig,
      },
    });
  };

  const handleUpdatePyaarBhariConfig = (nextConfig: PyaarBhariConfig) => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        pyaarBhariConfig: nextConfig,
      },
    });
  };

  const handleToggleSelfLearning = () => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        selfLearningEnabled: !(current.kitConfig.selfLearningEnabled ?? true),
      },
    });
  };

  const handleUpdateQuietHours = (start: string, end: string) => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        quietHoursStart: start,
        quietHoursEnd: end,
      },
    });
  };

  const handleUpdateLearnedPattern = (id: string, patch: Partial<LearnedPattern>) => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      learnedPatterns: (current.learnedPatterns ?? []).map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    });
  };

  const handleDeleteLearnedPattern = (id: string) => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      learnedPatterns: (current.learnedPatterns ?? []).filter((p) => p.id !== id),
    });
  };

  const handleRunPatternDecay = () => {
    const current = payloadRef.current;
    if (!current) return;
    const { updated, decayedCount, prunedCount } = runPatternDecayAndMining(
      current.learnedPatterns ?? []
    );
    const minerAct: ExecutedPhoneAction = {
      id: `act-miner-${Date.now()}`,
      type: 'memory_saved',
      summary: 'Nightly Pattern Miner & Decay',
      detail: `Decayed ${decayedCount} older pattern(s), pruned ${prunedCount} obsolete pattern(s).`,
      timestamp: new Date().toISOString(),
    };
    void commitPayload({
      ...current,
      learnedPatterns: updated,
      phoneState: {
        ...current.phoneState,
        recentActions: [minerAct, ...current.phoneState.recentActions].slice(0, 12),
      },
    });
  };

  const handleUpdateVoiceGateConfig = (nextGate: VoiceGateConfig) => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        voiceGateConfig: nextGate,
      },
    });
  };

  const handleToggleHumanFillers = () => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        humanFillersEnabled: !(current.kitConfig.humanFillersEnabled ?? true),
      },
    });
  };

  const handleToggleBreathingSounds = () => {
    const current = payloadRef.current;
    if (!current) return;
    void commitPayload({
      ...current,
      kitConfig: {
        ...current.kitConfig,
        breathingSoundsEnabled: !(current.kitConfig.breathingSoundsEnabled ?? true),
      },
    });
  };

  const handleRecordVoiceGateAnalysis = (
    analysis: VoiceGateAnalysis,
    triggerRefusalSpeech = false
  ) => {
    setLastVoiceGateAnalysis(analysis);
    const current = payloadRef.current;
    if (!current) return;

    const gateAct: ExecutedPhoneAction = {
      id: `act-vgate-${Date.now()}`,
      type: 'workflow',
      summary: analysis.passed
        ? `Voice Gate PASS (${analysis.pitchHz}Hz Female)`
        : `Voice Gate REFUSED (${analysis.verdict.replace(/_/g, ' ')})`,
      detail: `Pitch ${analysis.pitchHz}Hz · Formant ${Math.round(analysis.formantScore * 100)}% · Jitter ${analysis.jitterPercent}%`,
      timestamp: analysis.timestamp,
    };

    const refusalText = !analysis.passed ? analysis.refusalMessage : undefined;
    const nextChat = refusalText && triggerRefusalSpeech
      ? [
          ...current.chatHistory,
          {
            id: `msg-vg-${Date.now()}`,
            role: 'assistant' as const,
            text: refusalText,
            language: current.kitConfig.primaryLanguage,
            detectedEmotion: 'Calm' as const,
            recalledMemoryIds: [],
            executedAction: gateAct,
            engineUsed: 'local-edge' as const,
            timestamp: analysis.timestamp,
            safetyGuarded: true,
          },
        ]
      : current.chatHistory;

    void commitPayload({
      ...current,
      chatHistory: nextChat,
      phoneState: {
        ...current.phoneState,
        recentActions: [gateAct, ...current.phoneState.recentActions].slice(0, 12),
      },
    });

    if (triggerRefusalSpeech && refusalText && voiceEnabled) {
      unlockAudioPlayback();
      void speakGeminiClearVoice({
        text: refusalText,
        voiceName: ensureFemaleVoice(current.kitConfig.voiceName),
        language: current.kitConfig.primaryLanguage,
        emotion: 'Calm',
        emotionalResonance: current.kitConfig.emotionalResonance ?? 0.7,
        pyaarBhariMode: current.kitConfig.pyaarBhariMode ?? true,
        humanFillersEnabled: false,
        breathingSoundsEnabled: current.kitConfig.breathingSoundsEnabled ?? true,
        empathyPauseMs: current.kitConfig.pyaarBhariConfig?.empathyPauseMs ?? 380,
        fallbackPitch: current.kitConfig.voicePitch,
        fallbackRate: current.kitConfig.voiceRate,
        preferGemini: true,
        strictHdVoice: current.kitConfig.strictHdVoice ?? true,
        onError: (errMsg) => setEngineError(errMsg),
      });
    }
  };

  const handlePinChatMessageToMemory = (msg: ChatMessage) => {
    const current = payloadRef.current;
    if (!current || msg.pinnedToMemory) return;
    const nowIso = new Date().toISOString();
    const newMem: MemoryEntry = {
      id: `mem-pin-${Date.now()}`,
      title: `Pinned ("Yeh yaad rakhu"): ${msg.text.slice(0, 36)}${msg.text.length > 36 ? '...' : ''}`,
      content: msg.text,
      category: 'emotional_cue',
      emotionalCue: msg.detectedEmotion,
      language: msg.language,
      createdAt: nowIso,
      updatedAt: nowIso,
      recallCount: 1,
      lastRecalledAt: nowIso,
      followUpQuestion:
        msg.language === 'en'
          ? `Hmm... you pinned "${msg.text.slice(0, 48)}". How is it feeling today?`
          : `Suno na ${current.creatorProfile.name}, jo baat aapne pin ki thi ("${msg.text.slice(0, 40)}"), aaj us par kaisa lag raha hai?`,
      followUpScheduledFor: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(),
      followUpResolved: false,
    };
    const action: ExecutedPhoneAction = {
      id: `act-pin-${Date.now()}`,
      type: 'memory_saved',
      summary: 'Yeh Yaad Rakhu — Pinned to Vault',
      detail: `Saved "${msg.text.slice(0, 45)}" to AES-256-GCM memory.`,
      timestamp: nowIso,
    };
    void commitPayload({
      ...current,
      memories: [newMem, ...current.memories],
      chatHistory: current.chatHistory.map((m) =>
        m.id === msg.id ? { ...m, pinnedToMemory: true } : m
      ),
      phoneState: {
        ...current.phoneState,
        recentActions: [action, ...current.phoneState.recentActions].slice(0, 12),
      },
    });
  };

  const handleResolveFollowUp = (memoryId: string, respondText?: string) => {
    const current = payloadRef.current;
    if (!current) return;
    const updatedMemories = current.memories.map((m) =>
      m.id === memoryId ? { ...m, followUpResolved: true, lastRecalledAt: new Date().toISOString() } : m
    );
    void commitPayload({
      ...current,
      memories: updatedMemories,
    }).then(() => {
      if (respondText) {
        void handleSendMessage(respondText);
      }
    });
  };

  const handleSpeakComfort = (text: string, language: LanguageCode) => {
    const current = payloadRef.current;
    if (!current || !voiceEnabled) return;
    unlockAudioPlayback();
    setEngineError(null);
    void speakGeminiClearVoice({
      text,
      voiceName: ensureFemaleVoice(current.kitConfig.voiceName),
      language,
      emotion: 'Calm',
      emotionalResonance: current.kitConfig.emotionalResonance ?? 0.7,
      pyaarBhariMode: current.kitConfig.pyaarBhariMode ?? true,
      humanFillersEnabled: current.kitConfig.humanFillersEnabled ?? true,
      breathingSoundsEnabled: current.kitConfig.breathingSoundsEnabled ?? true,
      empathyPauseMs: current.kitConfig.pyaarBhariConfig?.empathyPauseMs ?? 380,
      fallbackPitch: current.kitConfig.voicePitch,
      fallbackRate: current.kitConfig.voiceRate,
      preferGemini: true,
      strictHdVoice: current.kitConfig.strictHdVoice ?? true,
      onError: (msg) => setEngineError(msg),
    });
  };

  const handleSavePrivateFeeling = (entry: {
    title: string;
    body: string;
    mood: EmotionCue;
    language: LanguageCode;
  }) => {
    const current = payloadRef.current;
    if (!current) return;
    const nowIso = new Date().toISOString();
    const createdJournal: JournalEntry = {
      id: `jrn-${Date.now()}`,
      title: entry.title,
      body: entry.body,
      mood: entry.mood,
      language: entry.language,
      createdAt: nowIso,
      updatedAt: nowIso,
      pinned: false,
    };
    const userNoteMsg: ChatMessage = {
      id: `msg-feel-${Date.now()}`,
      role: 'user',
      text: entry.body,
      language: entry.language,
      detectedEmotion: entry.mood,
      recalledMemoryIds: [],
      engineUsed: 'local-edge',
      timestamp: nowIso,
    };
    const careAckMsg: ChatMessage = {
      id: `msg-care-${Date.now() + 1}`,
      role: 'assistant',
      text:
        entry.language === 'en'
          ? `I hear you, ${current.creatorProfile.name}. I have saved this safely inside your encrypted Private Journal.`
          : `Samajh gayi ${current.creatorProfile.name}. Maine aapki yeh baat aapke encrypted Private Journal mein surakshit save kar li hai.`,
      language: entry.language,
      detectedEmotion: 'Warm',
      recalledMemoryIds: [],
      engineUsed: 'local-edge',
      timestamp: new Date(Date.now() + 500).toISOString(),
    };
    void commitPayload({
      ...current,
      journalEntries: [createdJournal, ...current.journalEntries],
      chatHistory: [...current.chatHistory, userNoteMsg, careAckMsg],
    });
  };

  const handleUpdateCreator = (updated: CreatorProfile) => {
    if (!payload) return;
    commitPayload({ ...payload, creatorProfile: updated });
  };

  const handleAddMemory = (
    entry: Omit<MemoryEntry, 'id' | 'createdAt' | 'updatedAt' | 'recallCount' | 'lastRecalledAt'>
  ) => {
    if (!payload) return;
    const nowIso = new Date().toISOString();
    const created: MemoryEntry = {
      ...entry,
      id: `mem-${Date.now()}`,
      createdAt: nowIso,
      updatedAt: nowIso,
      recallCount: 0,
      lastRecalledAt: null,
    };
    commitPayload({
      ...payload,
      memories: [created, ...payload.memories],
    });
  };

  const handleDeleteMemory = (id: string) => {
    if (!payload) return;
    commitPayload({
      ...payload,
      memories: payload.memories.filter((m) => m.id !== id),
    });
  };

  const handleCreateJournalEntry = (
    entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>
  ): string => {
    const id = `jrn-${Date.now()}`;
    if (!payload) return id;
    const nowIso = new Date().toISOString();
    const created: JournalEntry = {
      ...entry,
      id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    commitPayload({
      ...payload,
      journalEntries: [created, ...payload.journalEntries],
    });
    return id;
  };

  const handleUpdateJournalEntry = (id: string, patch: Partial<JournalEntry>) => {
    if (!payload) return;
    const nowIso = new Date().toISOString();
    commitPayload({
      ...payload,
      journalEntries: payload.journalEntries.map((entry) =>
        entry.id === id ? { ...entry, ...patch, updatedAt: nowIso } : entry
      ),
    });
  };

  const handleDeleteJournalEntry = (id: string) => {
    if (!payload) return;
    commitPayload({
      ...payload,
      journalEntries: payload.journalEntries.filter((e) => e.id !== id),
    });
  };

  const handlePromoteJournalToMemory = (entry: JournalEntry) => {
    if (!payload) return;
    const nowIso = new Date().toISOString();
    const memId = `mem-jrn-${Date.now()}`;
    const newMem: MemoryEntry = {
      id: memId,
      title: entry.title || 'Journal Reflection',
      content: entry.body,
      category: 'emotional_cue',
      emotionalCue: entry.mood,
      language: entry.language,
      createdAt: nowIso,
      updatedAt: nowIso,
      recallCount: 0,
      lastRecalledAt: null,
    };
    commitPayload({
      ...payload,
      memories: [newMem, ...payload.memories],
      journalEntries: payload.journalEntries.map((e) =>
        e.id === entry.id ? { ...e, promotedToMemoryId: memId } : e
      ),
    });
  };

  const handleApplyKitConfig = (nextKit: NeonKitConfig) => {
    if (!payload) return;
    const updatedCreator: CreatorProfile = {
      ...payload.creatorProfile,
      name: nextKit.creatorName || payload.creatorProfile.name,
      role: nextKit.creatorTitle || payload.creatorProfile.role,
      greetingHindi: `Namaste ${nextKit.creatorName}! Main ${nextKit.assistantName} hoon — aapne hi mujhe Android ke liye banaya hai. Har memory local vault mein surakshit hai.`,
      greetingEnglish: `Welcome back, ${nextKit.creatorName}. I am ${nextKit.assistantName}, running locally with ${nextKit.encryptionStandard} device encryption.`,
    };
    commitPayload({
      ...payload,
      kitConfig: nextKit,
      creatorProfile: updatedCreator,
    });
  };

  const handleImportEncryptedBackup = async (importedEnvelope: VaultEnvelope) => {
    // Store imported envelope and attempt immediate decryption
    const dbReq = indexedDB.open('hayat_local_vault_db', 1);
    await new Promise<void>((resolve, reject) => {
      dbReq.onsuccess = () => {
        const db = dbReq.result;
        const tx = db.transaction('encrypted_store', 'readwrite');
        tx.objectStore('encrypted_store').put(importedEnvelope, 'primary_vault');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      };
      dbReq.onerror = () => reject(dbReq.error);
    });
    const res = await loadVaultDecrypted();
    if (res.status === 'ok' && res.payload) {
      setPayload(res.payload);
      setVaultEnvelope(res.envelope ?? importedEnvelope);
      setVaultState('unlocked');
    } else {
      setVaultEnvelope(importedEnvelope);
      setVaultState('locked');
    }
  };

  if (vaultState === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0F17] text-sm text-slate-400">
        Decrypting local device vault...
      </div>
    );
  }

  if (vaultState === 'locked' || !payload) {
    return (
      <div className="min-h-screen bg-[#0B0F17]">
        <VaultLockModal
          mode="locked"
          hasPassphrase={true}
          onUnlock={handleUnlockVault}
          onSetPassphrase={handleSetPassphrase}
          onRemovePassphrase={handleRemovePassphrase}
          onLockNow={handleLockNow}
        />
      </div>
    );
  }

  const hasPassphrase = vaultEnvelope?.keyMode === 'passphrase-pbkdf2';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      <TopBar
        assistantName={payload.kitConfig.assistantName}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        hasPassphrase={hasPassphrase}
        onPrimaryVaultAction={() => setShowVaultConfigModal(true)}
      />

      <main className="mx-auto max-w-[1380px] px-6 py-8">
        {activeSection === 'assistant' && (
          <AssistantWorkspace
            kitConfig={payload.kitConfig}
            creatorProfile={payload.creatorProfile}
            memories={payload.memories}
            messages={payload.chatHistory}
            phoneState={payload.phoneState}
            engineMode={engineMode}
            onChangeEngineMode={(mode) => {
              setEngineError(null);
              setEngineMode(mode);
            }}
            isProcessing={isProcessing}
            engineError={engineError}
            voiceEnabled={voiceEnabled}
            liveStatus={liveStatus}
            isLiveSpeaking={isLiveSpeaking}
            liveInputTranscript={liveInputTranscript}
            liveOutputTranscript={liveOutputTranscript}
            getLiveSpectrum={getLiveSpectrum}
            onChangeVoiceName={handleChangeVoiceName}
            onToggleStrictHdVoice={handleToggleStrictHdVoice}
            onTogglePyaarBhariMode={handleTogglePyaarBhariMode}
            onChangeEmotionalResonance={handleChangeEmotionalResonance}
            onTestSystemCoreVoice={handleTestSystemCoreVoice}
            onToggleLiveVoice={handleToggleLiveVoice}
            onToggleVoice={() => {
              if (voiceEnabled) stopSpeaking();
              setVoiceEnabled((prev) => !prev);
            }}
            onReplayMessageVoice={handleReplayMessageVoice}
            onSendMessage={handleSendMessage}
            onToggleHardware={handleToggleHardware}
            onSwitchApp={handleSwitchApp}
            onControlAndroid={handleControlAndroid}
            onUpdateLockPowerConfig={handleUpdateLockPowerConfig}
            onUpdatePyaarBhariConfig={handleUpdatePyaarBhariConfig}
            onPinChatMessage={handlePinChatMessageToMemory}
            onResolveFollowUp={handleResolveFollowUp}
            onSpeakComfort={handleSpeakComfort}
            onSavePrivateFeeling={handleSavePrivateFeeling}
            onUpdateCreator={handleUpdateCreator}
            onNavigateMemories={() => setActiveSection('memories')}
            learnedPatterns={payload.learnedPatterns ?? []}
            onToggleSelfLearning={handleToggleSelfLearning}
            onUpdateQuietHours={handleUpdateQuietHours}
            onUpdateLearnedPattern={handleUpdateLearnedPattern}
            onDeleteLearnedPattern={handleDeleteLearnedPattern}
            onRunPatternDecay={handleRunPatternDecay}
            lastVoiceGateAnalysis={lastVoiceGateAnalysis}
            onUpdateVoiceGateConfig={handleUpdateVoiceGateConfig}
            onToggleHumanFillers={handleToggleHumanFillers}
            onToggleBreathingSounds={handleToggleBreathingSounds}
            onRecordVoiceGateAnalysis={handleRecordVoiceGateAnalysis}
            vaultEnvelope={vaultEnvelope}
          />
        )}

        {activeSection === 'memories' && (
          <MemoryVaultView
            memories={payload.memories}
            vaultEnvelope={vaultEnvelope}
            onAddMemory={handleAddMemory}
            onDeleteMemory={handleDeleteMemory}
            onImportEncryptedBackup={handleImportEncryptedBackup}
          />
        )}

        {activeSection === 'journal' && (
          <PrivateJournalView
            entries={payload.journalEntries}
            onCreateEntry={handleCreateJournalEntry}
            onUpdateEntry={handleUpdateJournalEntry}
            onDeleteEntry={handleDeleteJournalEntry}
            onPromoteToMemory={handlePromoteJournalToMemory}
          />
        )}

        {activeSection === 'buildkit' && (
          <NeonBuildKitView
            kitConfig={payload.kitConfig}
            onApplyKitConfig={handleApplyKitConfig}
          />
        )}
      </main>

      {showVaultConfigModal && (
        <VaultLockModal
          mode="configure"
          hasPassphrase={hasPassphrase}
          onUnlock={handleUnlockVault}
          onSetPassphrase={handleSetPassphrase}
          onRemovePassphrase={handleRemovePassphrase}
          onLockNow={handleLockNow}
          onClose={() => setShowVaultConfigModal(false)}
        />
      )}
    </div>
  );
}
