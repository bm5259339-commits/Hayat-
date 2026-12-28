import {
  AlarmClock,
  Check,
  ChevronRight,
  Copy,
  Cpu,
  Download,
  Lock,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useState } from 'react';
import {
  DEFAULT_ALARM_RULES,
  doesAlarmMatchRule,
  formatRuleActionLabel,
  formatRuleConditionLabel,
} from '../lib/alarmRulesEngine';
import { neonArchitecturePath } from '../lib/assets';
import { DEFAULT_LOCK_POWER_CONFIG, DEFAULT_PYAAR_BHARI_CONFIG } from '../lib/cryptoVault';
import {
  buildKotlinEmotionalModules,
  buildNeonConfigYaml,
} from '../lib/emotionalFollowUp';
import { buildKotlinSelfLearningModules } from '../lib/selfLearningEngine';
import { buildKotlinVoiceGateAndSherpaModules } from '../lib/voiceGateEngine';
import {
  buildGithubActionsApkWorkflow,
  buildGradleSigningAndManifestSnippet,
  GITHUB_RELEASE_SPEC,
  PHASE10_ROADMAP,
  PHASE12_PROJECT_TREE,
} from '../lib/androidLaunchKit';
import {
  ensureFemaleVoice,
  speakGeminiClearVoice,
  unlockAudioPlayback,
} from '../lib/speech';
import type {
  AlarmAutomationRule,
  AlarmRuleActionType,
  AlarmTimeCondition,
  LanguageCode,
  NeonKitConfig,
  VoicePersona,
} from '../types/hayat';
import { AndroidLaunchGuidePanel } from './AndroidLaunchGuidePanel';

interface NeonBuildKitViewProps {
  kitConfig: NeonKitConfig;
  onApplyKitConfig: (next: NeonKitConfig) => void;
}

const STEPS = [
  { id: 1, title: '01. Identity & Creator Bond' },
  { id: 2, title: '02. Bilingual Voice & Empathy' },
  { id: 3, title: '03. Actions & Alarm Rules' },
  { id: 4, title: '04. Local Edge Encryption' },
  { id: 5, title: '05. Android Code & Live Deploy' },
];

export function NeonBuildKitView({
  kitConfig,
  onApplyKitConfig,
}: NeonBuildKitViewProps) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<NeonKitConfig>(() => ({
    ...kitConfig,
    alarmRules: kitConfig.alarmRules ?? DEFAULT_ALARM_RULES,
  }));
  const [appliedBanner, setAppliedBanner] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [codeTab, setCodeTab] = useState<'service' | 'emotional' | 'learning' | 'voicegate' | 'gradle' | 'github' | 'yaml'>('yaml');

  // Conditional Alarm Rule Composer State
  const [showRuleForm, setShowRuleForm] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleName, setRuleName] = useState('');
  const [ruleCondition, setRuleCondition] = useState<AlarmTimeCondition>('time_range');
  const [ruleTimeValue, setRuleTimeValue] = useState('06:00');
  const [ruleEndTimeValue, setRuleEndTimeValue] = useState('09:00');
  const [ruleActionType, setRuleActionType] = useState<AlarmRuleActionType>('set_volume');
  const [ruleActionTarget, setRuleActionTarget] = useState('85');
  const [ruleActionDetail, setRuleActionDetail] = useState('on');
  const [testAlarmTime, setTestAlarmTime] = useState('06:30');
  const [testResultText, setTestResultText] = useState<string | null>(null);

  const activeAlarmRules = draft.alarmRules ?? DEFAULT_ALARM_RULES;
  const activeLockPower = draft.lockPowerConfig ?? DEFAULT_LOCK_POWER_CONFIG;

  const resetRuleForm = () => {
    setShowRuleForm(false);
    setEditingRuleId(null);
    setRuleName('');
    setRuleCondition('time_range');
    setRuleTimeValue('06:00');
    setRuleEndTimeValue('09:00');
    setRuleActionType('set_volume');
    setRuleActionTarget('85');
    setRuleActionDetail('on');
  };

  const handleOpenNewRule = () => {
    resetRuleForm();
    setShowRuleForm(true);
  };

  const handleEditRule = (rule: AlarmAutomationRule) => {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setRuleCondition(rule.condition);
    setRuleTimeValue(rule.timeValue);
    setRuleEndTimeValue(rule.endTimeValue || '09:00');
    setRuleActionType(rule.actionType);
    setRuleActionTarget(rule.actionTarget);
    setRuleActionDetail(rule.actionDetail || 'on');
    setShowRuleForm(true);
  };

  const commitAlarmRules = (nextRules: AlarmAutomationRule[]) => {
    const nextDraft: NeonKitConfig = {
      ...draft,
      alarmRules: nextRules,
    };
    setDraft(nextDraft);
    onApplyKitConfig(nextDraft);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName =
      ruleName.trim() ||
      `${ruleActionType === 'set_volume' ? 'Volume' : ruleActionType === 'launch_app' ? 'App Launch' : 'Alarm'} Rule (${ruleTimeValue})`;
    const nowIso = new Date().toISOString();

    if (editingRuleId) {
      const nextRules = activeAlarmRules.map((r) =>
        r.id === editingRuleId
          ? {
              ...r,
              name: cleanedName,
              condition: ruleCondition,
              timeValue: ruleTimeValue,
              endTimeValue: ruleCondition === 'time_range' ? ruleEndTimeValue : undefined,
              actionType: ruleActionType,
              actionTarget: ruleActionTarget,
              actionDetail: ruleActionType === 'toggle_setting' ? ruleActionDetail : undefined,
            }
          : r
      );
      commitAlarmRules(nextRules);
    } else {
      const created: AlarmAutomationRule = {
        id: `rule-${Date.now()}`,
        name: cleanedName,
        enabled: true,
        condition: ruleCondition,
        timeValue: ruleTimeValue,
        endTimeValue: ruleCondition === 'time_range' ? ruleEndTimeValue : undefined,
        actionType: ruleActionType,
        actionTarget: ruleActionTarget,
        actionDetail: ruleActionType === 'toggle_setting' ? ruleActionDetail : undefined,
        createdAt: nowIso,
      };
      commitAlarmRules([created, ...activeAlarmRules]);
    }
    resetRuleForm();
    setTestResultText(null);
  };

  const handleToggleRuleEnabled = (ruleId: string) => {
    const nextRules = activeAlarmRules.map((r) =>
      r.id === ruleId ? { ...r, enabled: !r.enabled } : r
    );
    commitAlarmRules(nextRules);
    setTestResultText(null);
  };

  const handleDeleteRule = (ruleId: string) => {
    const nextRules = activeAlarmRules.filter((r) => r.id !== ruleId);
    commitAlarmRules(nextRules);
    setTestResultText(null);
  };

  const handleTestAlarmTime = () => {
    const matched = activeAlarmRules.filter((r) => doesAlarmMatchRule(testAlarmTime, r));
    if (matched.length === 0) {
      setTestResultText(`No enabled rules match an alarm at ${testAlarmTime}.`);
      return;
    }
    const summary = matched
      .map((r) => `${r.name} (${formatRuleActionLabel(r)})`)
      .join(' · ');
    setTestResultText(
      `${matched.length} rule${matched.length > 1 ? 's' : ''} will run automatically at ${testAlarmTime}: ${summary}`
    );
  };

  const kotlinRulesCode = activeAlarmRules
    .filter((r) => r.enabled)
    .map(
      (r) =>
        `        AlarmRule("${r.name.replace(/"/g, '\\"')}", "${r.condition}", "${r.timeValue}", "${r.endTimeValue || ''}", "${r.actionType}", "${r.actionTarget}", "${r.actionDetail || ''}")`
    )
    .join(',\n');

  const kotlinSnippet = `// Generated by NEON AI Build Kit — Android Automatic App Control, Alarm Rules & Local Vault
package ai.neon.hayat.core

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.net.Uri
import android.view.accessibility.AccessibilityEvent
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

data class AlarmRule(
    val name: String,
    val condition: String,
    val timeValue: String,
    val endTimeValue: String,
    val actionType: String,
    val actionTarget: String,
    val actionDetail: String
)

class ${draft.assistantName.replace(/[^a-zA-Z0-9]/g, '') || 'Hayat'}AssistantService(private val context: Context) {

    val assistantName = "${draft.assistantName}"
    val wakePhrase = "${draft.wakeWord}"
    val creatorName = "${draft.creatorName}"
    val primaryLanguage = "${draft.primaryLanguage}"
    val encryptionStandard = "${draft.encryptionStandard}"

    val conditionalAlarmRules = listOf(
${kotlinRulesCode || '        // No active alarm rules configured'}
    )

    fun onAlarmTriggered(alarmTimeHHmm: String) {
        conditionalAlarmRules.forEach { rule ->
            val matches = when (rule.condition) {
                "exact_time" -> alarmTimeHHmm == rule.timeValue
                "before_time" -> alarmTimeHHmm < rule.timeValue
                "after_time" -> alarmTimeHHmm >= rule.timeValue
                "time_range" -> alarmTimeHHmm >= rule.timeValue && alarmTimeHHmm <= rule.endTimeValue
                else -> false
            }
            if (matches) {
                when (rule.actionType) {
                    "set_volume" -> setMediaVolumePercent(rule.actionTarget.toIntOrNull() ?: 75)
                    "launch_app" -> launchAppByName(rule.actionTarget)
                }
            }
        }
    }

    fun launchAppByName(appKey: String) {
        val packageMap = mapOf(
            "notes" to "com.google.android.keep",
            "music" to "com.spotify.music",
            "maps" to "com.google.android.apps.maps",
            "camera" to "com.android.camera",
            "dialer" to "com.google.android.dialer",
            "messages" to "com.whatsapp"
        )
        packageMap[appKey.lowercase()]?.let { launchAppByPackage(it) }
    }

    fun launchAppByPackage(packageName: String): Boolean {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(packageName) ?: return false
        launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(launchIntent)
        return true
    }

    fun sendWhatsAppIntent(phoneE164: String, message: String) {
        val uri = Uri.parse("https://wa.me/$phoneE164?text=\${Uri.encode(message)}")
        val intent = Intent(Intent.ACTION_VIEW, uri).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun placeCallIntent(phoneNumber: String) {
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:$phoneNumber")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    fun setMediaVolumePercent(percent: Int) {
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
        val target = ((percent.coerceIn(0, 100) / 100f) * maxVol).toInt()
        audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, target, AudioManager.FLAG_SHOW_UI)
    }

    fun lockDeviceScreen(accessibilityService: AccessibilityService) {
        // Android 9+ native lock without root via AccessibilityService
        accessibilityService.performGlobalAction(AccessibilityService.GLOBAL_ACTION_LOCK_SCREEN)
    }

    fun applyPowerProfile(profile: String = "${activeLockPower.defaultPowerProfile}") {
        val autoSaverThreshold = ${activeLockPower.autoBatterySaverBelowPercent}
        val idleLockMinutes = ${activeLockPower.autoLockIdleMinutes}
        // Apply timeout & power profile policy (requires WRITE_SETTINGS / BatteryManager check)
        android.provider.Settings.System.putInt(
            context.contentResolver,
            android.provider.Settings.System.SCREEN_OFF_TIMEOUT,
            idleLockMinutes * 60_000
        )
    }

    fun getEncryptedVault(context: Context): EncryptedSharedPreferences {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        return EncryptedSharedPreferences.create(
            context,
            "hayat_local_memory_vault",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        ) as EncryptedSharedPreferences
    }
}

class HayatAccessibilityController : AccessibilityService() {
    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Observe foreground Android app & trigger automated lock/power or UI clicks
    }

    override fun onInterrupt() = Unit
}`;

  const neonConfigYaml = buildNeonConfigYaml(draft, {
    name: draft.creatorName,
    role: draft.creatorTitle,
    signaturePhrase: 'NEON-HAYAT-ORIGIN',
    greetingHindi: '',
    greetingEnglish: '',
    bondStartedAt: new Date().toISOString(),
    totalInteractions: 0,
    lastRecognizedAt: new Date().toISOString(),
  });
  const kotlinEmotionalSnippet = buildKotlinEmotionalModules(draft);
  const kotlinSelfLearningSnippet = buildKotlinSelfLearningModules();
  const kotlinVoiceGateSherpaSnippet = buildKotlinVoiceGateAndSherpaModules(draft);
  const gradleSigningManifestSnippet = buildGradleSigningAndManifestSnippet(draft);
  const githubWorkflowYaml = buildGithubActionsApkWorkflow(draft);
  const activeCodeText =
    codeTab === 'yaml'
      ? neonConfigYaml
      : codeTab === 'emotional'
      ? kotlinEmotionalSnippet
      : codeTab === 'learning'
      ? kotlinSelfLearningSnippet
      : codeTab === 'voicegate'
      ? kotlinVoiceGateSherpaSnippet
      : codeTab === 'gradle'
      ? gradleSigningManifestSnippet
      : codeTab === 'github'
      ? githubWorkflowYaml
      : kotlinSnippet;

  const handleApply = () => {
    onApplyKitConfig(draft);
    setAppliedBanner(true);
    window.setTimeout(() => setAppliedBanner(false), 3500);
  };

  const handleDownloadBundle = () => {
    const bundle = {
      kit: 'NEON AI Build Kit',
      generatedAt: new Date().toISOString(),
      config: draft,
      neonConfigYaml,
      githubActionsReleaseApkWorkflow: githubWorkflowYaml,
      githubReleaseSpec: GITHUB_RELEASE_SPEC,
      androidGradleSigningAndManifest: gradleSigningManifestSnippet,
      androidKotlinStarter: kotlinSnippet,
      androidEmotionalMemoryWorkManagerSafetyKotlin: kotlinEmotionalSnippet,
      androidSelfLearningKotlin: kotlinSelfLearningSnippet,
      androidVoiceGateSherpaOnnxKotlin: kotlinVoiceGateSherpaSnippet,
      projectZipStructureTree: PHASE12_PROJECT_TREE,
      sixWeekRoadmap: PHASE10_ROADMAP,
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(draft.assistantName || 'hayat').toLowerCase()}-neon-android-kit.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeCodeText);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleTestVoice = () => {
    unlockAudioPlayback();
    const isPyaarBhari = draft.pyaarBhariMode ?? true;
    const sample =
      draft.primaryLanguage === 'en'
        ? isPyaarBhari
          ? `Hmm... hey ${draft.creatorName}, I am ${draft.assistantName}—speaking softly right beside you in my human female voice, holding every memory close.`
          : `Hello ${draft.creatorName}. I am ${draft.assistantName}, always close by in my smooth female voice, keeping every personal memory safe with us.`
        : isPyaarBhari
        ? `Suno na ${draft.creatorName}, main aapki ${draft.assistantName} hoon—bilkul pyaar aur narmi se hamesha aapke paas.`
        : `Namaste ${draft.creatorName}. Main ${draft.assistantName} hoon, aapki apni companion, smooth female voice ke saath hamesha aapke paas.`;
    void speakGeminiClearVoice({
      text: sample,
      voiceName: ensureFemaleVoice(draft.voiceName),
      language: draft.primaryLanguage,
      emotion: 'Warm',
      emotionalResonance: draft.emotionalResonance ?? 0.7,
      pyaarBhariMode: isPyaarBhari,
      humanFillersEnabled: draft.humanFillersEnabled ?? true,
      breathingSoundsEnabled: draft.breathingSoundsEnabled ?? true,
      empathyPauseMs: (draft.pyaarBhariConfig ?? DEFAULT_PYAAR_BHARI_CONFIG).empathyPauseMs,
      fallbackPitch: draft.voicePitch,
      fallbackRate: draft.voiceRate,
      preferGemini: true,
      strictHdVoice: draft.strictHdVoice ?? true,
    });
  };

  return (
    <div className="space-y-8">
      {/* Architecture Hero Banner */}
      <div className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-800 bg-[#0F1520] p-6 lg:grid-cols-12 items-stretch">
        <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span>NEON AI Build Kit</span>
              <span aria-hidden="true">·</span>
              <span>Step-by-Step Android Assistant Studio</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-50">
              Build &amp; Personalize Your Own Android AI Assistant
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Configure creator recognition, Hindi/English speech synthesis, Android hardware
              actions, and local AES-256-GCM storage rules—then apply your configuration live to
              the {draft.assistantName} simulator or export the Android Kotlin blueprint.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              Apply Kit to Live {draft.assistantName}
            </button>
            <button
              type="button"
              onClick={handleDownloadBundle}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#090D14] px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export Kit Bundle (.json)</span>
            </button>
          </div>

          {appliedBanner && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-200">
              Configuration applied! Open the Assistant tab to test {draft.assistantName} with your
              updated creator profile and capabilities.
            </div>
          )}
        </div>

        <div className="lg:col-span-5 overflow-hidden rounded-xl border border-slate-800 bg-[#090D14]">
          {!imgFailed ? (
            <img
              src={neonArchitecturePath}
              alt="NEON AI Build Kit Android local edge neural core architecture"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-56 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-56 lg:h-full items-center justify-center bg-slate-900 text-emerald-400">
              <Cpu className="h-10 w-10" />
            </div>
          )}
        </div>
      </div>

      {/* Stepper Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-[#0F1520] p-1.5">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(s.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              step === s.id
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {s.title}
          </button>
        ))}
      </div>

      {/* Active Step Editor */}
      <section className="rounded-2xl border border-slate-800 bg-[#0F1520] p-6">
        {step === 1 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-50">
                01. Identity &amp; Creator Recognition
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Define your assistant&apos;s name and ensure it recognizes who built it (&ldquo;Kisne
                banaya&rdquo;).
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Assistant Name
                </label>
                <input
                  type="text"
                  value={draft.assistantName}
                  onChange={(e) => setDraft({ ...draft, assistantName: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Android Wake Word
                </label>
                <input
                  type="text"
                  value={draft.wakeWord}
                  onChange={(e) => setDraft({ ...draft, wakeWord: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Creator Name (Isko Banane Wala)
                </label>
                <input
                  type="text"
                  value={draft.creatorName}
                  onChange={(e) => setDraft({ ...draft, creatorName: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Creator Role / Title
                </label>
                <input
                  type="text"
                  value={draft.creatorTitle}
                  onChange={(e) => setDraft({ ...draft, creatorTitle: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-50">
                  02. Bilingual Voice &amp; Emotional Recall
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Tune Hindi/English language blending and speech synthesis acoustics.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestVoice}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <Volume2 className="h-4 w-4" />
                <span>Test Voice Greeting</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Default Interaction Language
                </label>
                <select
                  value={draft.primaryLanguage}
                  onChange={(e) =>
                    setDraft({ ...draft, primaryLanguage: e.target.value as LanguageCode })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100"
                >
                  <option value="hinglish">Hinglish (Natural Hindi + English mix)</option>
                  <option value="hi">Hindi (Devanagari / Formal)</option>
                  <option value="en">English (India)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Emotional Memory Depth
                </label>
                <select
                  value={draft.empathyLevel}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      empathyLevel: e.target.value as NeonKitConfig['empathyLevel'],
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100"
                >
                  <option value="Deep Recall">Deep Recall (References past experiences &amp; mood)</option>
                  <option value="Balanced">Balanced (Context when relevant)</option>
                  <option value="Concise">Concise (Direct phone actions first)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Fixed Smooth Female Voice Persona
                </label>
                <select
                  value={ensureFemaleVoice(draft.voiceName)}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      voiceName: e.target.value as VoicePersona,
                      femaleVoiceLocked: true,
                    })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3.5 py-2.5 text-sm text-slate-100"
                >
                  <option value="Kore">Kore (Female · Smooth &amp; Warm Fixed)</option>
                  <option value="Aoede">Aoede (Female · Expressive Bond)</option>
                  <option value="Leda">Leda (Female · Soft &amp; Gentle)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 flex justify-between text-xs font-medium text-slate-300 tabular-nums">
                  <span>Fallback Voice Pitch</span>
                  <span className="font-mono text-emerald-400">{draft.voicePitch.toFixed(2)}</span>
                </label>
                <input
                  type="range"
                  min={0.9}
                  max={1.1}
                  step={0.02}
                  value={draft.voicePitch}
                  onChange={(e) => setDraft({ ...draft, voicePitch: parseFloat(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1.5 flex justify-between text-xs font-medium text-slate-300 tabular-nums">
                  <span>Speaking Rate</span>
                  <span className="font-mono text-emerald-400">{draft.voiceRate.toFixed(2)}x</span>
                </label>
                <input
                  type="range"
                  min={0.8}
                  max={1.3}
                  step={0.05}
                  value={draft.voiceRate}
                  onChange={(e) => setDraft({ ...draft, voiceRate: parseFloat(e.target.value) })}
                  className="w-full accent-emerald-500"
                />
              </div>

              <div>
                <label className="mb-1.5 flex justify-between text-xs font-medium text-slate-300 tabular-nums">
                  <span>Emotional Resonance</span>
                  <span className="font-mono text-emerald-400">
                    {Math.round((draft.emotionalResonance ?? 0.7) * 100)}%
                  </span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.emotionalResonance ?? 0.7}
                  onChange={(e) =>
                    setDraft({ ...draft, emotionalResonance: parseFloat(e.target.value) })
                  }
                  className="w-full accent-emerald-500"
                />
              </div>

              <div className="sm:col-span-2 flex items-center justify-between gap-4 rounded-xl border border-rose-500/25 bg-[#090D14] p-4">
                <div>
                  <div className="text-sm font-medium text-slate-100">
                    Pyaar Bhari Mode (Affectionate Human Female Bond)
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    Speaks with deep loving warmth, soft breathing, and heartfelt Hindi/Hinglish/English closeness.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({ ...draft, pyaarBhariMode: !(draft.pyaarBhariMode ?? true) })
                  }
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    (draft.pyaarBhariMode ?? true)
                      ? 'bg-rose-500 text-white hover:bg-rose-400'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {(draft.pyaarBhariMode ?? true) ? 'Pyaar Bhari ON' : 'Balanced'}
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-8">
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-50">
                  03. Android Phone Actions &amp; Automation Permissions
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Choose which on-device Android capabilities {draft.assistantName} can execute.
                </p>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ['voiceCalls', 'Voice Calls & Dialer Intent', 'Place calls via spoken Hindi/English commands'],
                    ['messagingDispatch', 'WhatsApp & SMS Dispatch', 'Draft and send messages hands-free'],
                    ['alarmsAndTimers', 'Alarms & Schedule Reminders', 'Create time-stamped wake and focus alarms'],
                    ['systemToggles', 'Hardware & Quick Settings', 'Control Wi-Fi, Bluetooth, DND, and Flashlight'],
                    ['appLauncher', 'Android App Launcher', 'Open Camera, Maps, Music, or Notes directly'],
                    ['emotionalJournalSync', 'Private Journal Memory Sync', 'Allow explicit opt-in memory sharing from notes'],
                  ] as const
                ).map(([key, title, desc]) => {
                  const enabled = draft.enabledCapabilities[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          enabledCapabilities: {
                            ...draft.enabledCapabilities,
                            [key]: !enabled,
                          },
                        })
                      }
                      className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                        enabled
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-slate-800 bg-[#090D14] hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-100">{title}</div>
                        <div className="mt-0.5 text-xs text-slate-400">{desc}</div>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          enabled
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-700 bg-slate-900'
                        }`}
                      >
                        {enabled && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Conditional Alarm Automation Rules */}
            <div className="border-t border-slate-800 pt-7 space-y-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-lg font-semibold text-slate-50">
                    Conditional Alarm Automation Rules
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Automatically adjust Android volume, screen brightness, hardware switches, or
                    launch apps based on the alarm time. Active rules execute whenever an alarm is
                    set or rings.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => (showRuleForm ? resetRuleForm() : handleOpenNewRule())}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
                >
                  {showRuleForm ? (
                    <span>Cancel</span>
                  ) : (
                    <>
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add Alarm Rule</span>
                    </>
                  )}
                </button>
              </div>

              {/* Rule Composer Form */}
              {showRuleForm && (
                <form
                  onSubmit={handleSaveRule}
                  className="rounded-xl border border-slate-700 bg-[#090D14] p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Rule Name
                      </label>
                      <input
                        type="text"
                        value={ruleName}
                        onChange={(e) => setRuleName(e.target.value)}
                        placeholder="e.g., Morning Wake Notes & Volume"
                        className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Alarm Time Condition
                      </label>
                      <select
                        value={ruleCondition}
                        onChange={(e) => setRuleCondition(e.target.value as AlarmTimeCondition)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="time_range">Between time range</option>
                        <option value="exact_time">At exact alarm time</option>
                        <option value="before_time">Before time</option>
                        <option value="after_time">At or after time</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        {ruleCondition === 'time_range' ? 'Start Time' : 'Condition Time'}
                      </label>
                      <input
                        type="time"
                        required
                        value={ruleTimeValue}
                        onChange={(e) => setRuleTimeValue(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>

                    {ruleCondition === 'time_range' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-300">
                          End Time
                        </label>
                        <input
                          type="time"
                          required
                          value={ruleEndTimeValue}
                          onChange={(e) => setRuleEndTimeValue(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 font-mono text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                      </div>
                    )}

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-300">
                        Automated Action
                      </label>
                      <select
                        value={ruleActionType}
                        onChange={(e) => {
                          const nextType = e.target.value as AlarmRuleActionType;
                          setRuleActionType(nextType);
                          if (nextType === 'set_volume') setRuleActionTarget('85');
                          else if (nextType === 'set_brightness') setRuleActionTarget('40');
                          else if (nextType === 'launch_app') setRuleActionTarget('notes');
                          else if (nextType === 'toggle_setting') {
                            setRuleActionTarget('dnd');
                            setRuleActionDetail('off');
                          } else if (nextType === 'media') setRuleActionTarget('play');
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                      >
                        <option value="set_volume">Adjust Media Volume</option>
                        <option value="set_brightness">Adjust Screen Brightness</option>
                        <option value="launch_app">Launch Android App</option>
                        <option value="toggle_setting">Toggle System Setting</option>
                        <option value="media">Control Music Playback</option>
                      </select>
                    </div>

                    {(ruleActionType === 'set_volume' || ruleActionType === 'set_brightness') && (
                      <div>
                        <label className="mb-1.5 flex justify-between text-xs font-medium text-slate-300 tabular-nums">
                          <span>
                            {ruleActionType === 'set_volume' ? 'Target Volume' : 'Target Brightness'}
                          </span>
                          <span className="font-mono text-emerald-400">{ruleActionTarget}%</span>
                        </label>
                        <input
                          type="range"
                          min={ruleActionType === 'set_brightness' ? 10 : 0}
                          max={100}
                          step={5}
                          value={parseInt(ruleActionTarget, 10) || 70}
                          onChange={(e) => setRuleActionTarget(e.target.value)}
                          className="w-full accent-emerald-500"
                        />
                      </div>
                    )}

                    {ruleActionType === 'launch_app' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-300">
                          App to Launch
                        </label>
                        <select
                          value={ruleActionTarget}
                          onChange={(e) => setRuleActionTarget(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                        >
                          <option value="notes">Notes (Daily Priorities)</option>
                          <option value="music">Music Player</option>
                          <option value="maps">Maps Navigation</option>
                          <option value="camera">Camera</option>
                          <option value="dialer">Phone Dialer</option>
                          <option value="messages">WhatsApp / Messages</option>
                        </select>
                      </div>
                    )}

                    {ruleActionType === 'toggle_setting' && (
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-300">
                            System Switch
                          </label>
                          <select
                            value={ruleActionTarget}
                            onChange={(e) => setRuleActionTarget(e.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                          >
                            <option value="dnd">Do Not Disturb</option>
                            <option value="wifi">Wi-Fi</option>
                            <option value="bluetooth">Bluetooth</option>
                            <option value="flashlight">Flashlight</option>
                          </select>
                        </div>
                        <div>
                          <label className="mb-1.5 block text-xs font-medium text-slate-300">
                            State
                          </label>
                          <select
                            value={ruleActionDetail}
                            onChange={(e) => setRuleActionDetail(e.target.value)}
                            className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                          >
                            <option value="on">Turn ON</option>
                            <option value="off">Turn OFF</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {ruleActionType === 'media' && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-300">
                          Music Command
                        </label>
                        <select
                          value={ruleActionTarget}
                          onChange={(e) => setRuleActionTarget(e.target.value)}
                          className="w-full rounded-lg border border-slate-700 bg-[#0F1520] px-3.5 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                        >
                          <option value="play">Play Music</option>
                          <option value="pause">Pause Music</option>
                          <option value="next">Skip to Next Track</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={resetRuleForm}
                      className="rounded-lg border border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                    >
                      {editingRuleId ? 'Update Alarm Rule' : 'Save Alarm Rule'}
                    </button>
                  </div>
                </form>
              )}

              {/* Rules List */}
              {activeAlarmRules.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#090D14] p-6 text-center space-y-3">
                  <p className="text-xs text-slate-400">
                    No conditional alarm rules configured yet. Create a rule to adjust volume or
                    launch an app automatically when an alarm triggers.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenNewRule}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Create First Alarm Rule</span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#090D14]">
                  {activeAlarmRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 text-sm font-medium text-slate-100">
                          <span className="truncate">{rule.name}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                          <span className="font-mono text-slate-300">
                            {formatRuleConditionLabel(rule)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300">{formatRuleActionLabel(rule)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleRuleEnabled(rule.id)}
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            rule.enabled
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                              : 'bg-slate-900 text-slate-400 border border-slate-800'
                          }`}
                        >
                          {rule.enabled ? 'Enabled' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditRule(rule)}
                          aria-label={`Edit ${rule.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule.id)}
                          aria-label={`Delete ${rule.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Alarm Time Condition Tester */}
              <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#090D14] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5 text-xs text-slate-300">
                  <AlarmClock className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>Preview rules for alarm time:</span>
                  <input
                    type="time"
                    value={testAlarmTime}
                    onChange={(e) => {
                      setTestAlarmTime(e.target.value);
                      setTestResultText(null);
                    }}
                    aria-label="Alarm time to preview matching rules"
                    className="rounded border border-slate-700 bg-[#0F1520] px-2.5 py-1 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleTestAlarmTime}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-200 whitespace-nowrap shrink-0"
                >
                  Simulate Alarm Time
                </button>
              </div>

              {testResultText && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200 tabular-nums">
                  {testResultText}
                </div>
              )}
            </div>

            {/* Lock Screen & Power Control Automation Set Up */}
            <div className="border-t border-slate-800 pt-7 space-y-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-slate-50">
                  Lock Screen &amp; Power Control Automation Set Up
                </h3>
                <p className="mt-1 text-xs text-slate-400">
                  Define how {draft.assistantName} automates Android screen lock policies, power
                  profiles, and low-battery protection.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ['enabled', 'Enable Lock & Power Automation', 'Allow voice and scheduled screen lock + power actions'],
                    ['lockOnSleepMacro', 'Auto-Lock on Sleep Macro', 'Automatically lock screen when Sleep Mode activates'],
                    ['voiceUnlockEnabled', 'Voice Unlock Recognition', 'Recognize creator voice phrase on lock screen'],
                    ['autoEnableDndOnLockNight', 'Night DND When Locked', 'Enable Do Not Disturb when locked after 10:00 PM'],
                  ] as const
                ).map(([key, title, desc]) => {
                  const val = activeLockPower[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          lockPowerConfig: {
                            ...activeLockPower,
                            [key]: !val,
                          },
                        })
                      }
                      className={`flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                        val
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-slate-800 bg-[#090D14] hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="text-sm font-medium text-slate-100">{title}</div>
                        <div className="mt-0.5 text-xs text-slate-400">{desc}</div>
                      </div>
                      <span
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          val
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-700 bg-slate-900'
                        }`}
                      >
                        {val && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Default Power Profile
                  </label>
                  <select
                    value={activeLockPower.defaultPowerProfile}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        lockPowerConfig: {
                          ...activeLockPower,
                          defaultPowerProfile: e.target.value as
                            | 'balanced'
                            | 'battery_saver'
                            | 'performance'
                            | 'ultra_standby',
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="balanced">Balanced</option>
                    <option value="battery_saver">Battery Saver</option>
                    <option value="performance">Performance</option>
                    <option value="ultra_standby">Ultra Standby</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Idle Auto-Lock Timeout
                  </label>
                  <select
                    value={activeLockPower.autoLockIdleMinutes}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        lockPowerConfig: {
                          ...activeLockPower,
                          autoLockIdleMinutes: parseInt(e.target.value, 10),
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  >
                    <option value={1}>1 minute</option>
                    <option value={2}>2 minutes</option>
                    <option value={5}>5 minutes</option>
                    <option value={10}>10 minutes</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 flex justify-between text-xs font-medium text-slate-300 tabular-nums">
                    <span>Auto Battery Saver</span>
                    <span className="font-mono text-amber-400">
                      {activeLockPower.autoBatterySaverBelowPercent}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={40}
                    step={5}
                    value={activeLockPower.autoBatterySaverBelowPercent}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        lockPowerConfig: {
                          ...activeLockPower,
                          autoBatterySaverBelowPercent: parseInt(e.target.value, 10),
                        },
                      })
                    }
                    className="mt-2 w-full accent-amber-400"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-50">
                04. Local Edge Encryption &amp; Zero-Cloud Policy
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Enforce strict on-device cryptography so personal memories never touch cloud storage.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-800 bg-[#090D14] p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-emerald-400">
                  <Lock className="h-4 w-4" />
                  <span>AES-256-GCM Device Vault</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-400">
                  All creator signatures, emotional cues, and journal notes are encrypted locally
                  using Web Crypto AES-256-GCM (or Android Jetpack MasterKey AES256_GCM on export).
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#090D14] p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>Automatic Chronological Timestamps</span>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-400">
                    Stamp every memory and note automatically
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, autoTimestampEntries: !draft.autoTimestampEntries })
                    }
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      draft.autoTimestampEntries
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {draft.autoTimestampEntries ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-semibold text-slate-50">
                  05. Android Kotlin, Emotional Memory DAO &amp; neon.config.yaml
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Inspect or copy your Pyaar Bhari persona YAML, Room EmotionalMemoryDao +
                  WorkManager follow-up job + SafetyGuard, or AccessibilityService controller.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090D14] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
              >
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedCode ? 'Copied Code' : 'Copy Active File'}</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Select generated code file"
              className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#090D14] p-1"
            >
              {(
                [
                  ['yaml', 'neon.config.yaml (Persona + 70/30 + Safety)'],
                  ['gradle', 'build.gradle.kts (Release Signing) + Manifest'],
                  ['github', '.github/workflows/android-release-apk.yml'],
                  ['voicegate', 'VoiceGate + SherpaONNX VITS + AASIST.kt'],
                  ['emotional', 'EmotionalMemoryDao + WorkManager + SafetyGuard.kt'],
                  ['learning', 'SelfLearningDao + PatternMinerWorker.kt'],
                  ['service', 'HayatAssistantService.kt (Accessibility & Alarms)'],
                ] as const
              ).map(([tabId, label]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => {
                    setCodeTab(tabId);
                    setCopiedCode(false);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    codeTab === tabId
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <pre className="max-h-[460px] overflow-auto rounded-xl border border-slate-800 bg-[#090D14] p-4 font-mono text-xs leading-relaxed text-slate-300">
              <code>{activeCodeText}</code>
            </pre>

            <AndroidLaunchGuidePanel
              kitConfig={draft}
              onTestTtsVoice={handleTestVoice}
              onDownloadBundle={handleDownloadBundle}
            />
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="mt-6 flex items-center justify-between border-t border-slate-800 pt-5">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800 disabled:opacity-40"
          >
            Previous Step
          </button>
          <div className="flex items-center gap-2">
            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(5, s + 1))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-white"
              >
                <span>Next Step</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleApply}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Apply Kit to Live {draft.assistantName}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
