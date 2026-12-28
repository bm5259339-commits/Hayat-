import { DEFAULT_LOCK_POWER_CONFIG } from './cryptoVault';
import { runLocalEdgeInference } from './edgeEngine';
import { observeInteractionForLearning } from './selfLearningEngine';
import {
  DEFAULT_VOICE_GATE_CONFIG,
  evaluateCombinedVoiceGate,
} from './voiceGateEngine';
import type { NeonKitConfig, PhoneState } from '../types/hayat';

export interface VerifyChecklistItem {
  id: string;
  phaseLabel: string;
  title: string;
  detail: string;
  verifyHint: string;
}

export const PHASE7_VERIFY_CHECKLIST: VerifyChecklistItem[] = [
  {
    id: 'chk-app-open',
    phaseLabel: 'Step 5 · App Kholo',
    title: 'App launches directly into HAYAT breathing orb & status bar',
    detail: 'Cold start decrypts local AES-256-GCM vault with zero cloud requests.',
    verifyHint: 'Confirm TopBar shows Encrypted Vault Unlocked.',
  },
  {
    id: 'chk-mic-gate',
    phaseLabel: 'Phase 7 · Voice Gate',
    title: 'Female Voice Gate (YIN 162–310 Hz) + AASIST Anti-Spoof active',
    detail: 'Live microphone verifies pitch + upper formants + jitter and refuses male/robot playback.',
    verifyHint: 'Run "Test Live Mic Voice" or presets in Voice Gate panel.',
  },
  {
    id: 'chk-tts-output',
    phaseLabel: 'Phase 7 · No Robot TTS',
    title: 'Female human voice speaks smoothly with fillers & organic breaths',
    detail: 'Zero robotic Android TextToSpeech fallback; plays Sherpa-ONNX Hindi VITS / Gemini 24kHz Kore.',
    verifyHint: 'Click "Test Human Female Voice" to verify audio playback.',
  },
  {
    id: 'chk-lock-power',
    phaseLabel: 'Phase 7 · Lock & Power',
    title: 'Accessibility lock screen & Battery Saver automation triggered',
    detail: 'Voice commands lock phone, enable night DND, and adjust screen timeout.',
    verifyHint: 'Test "Lock screen" quick prompt in the Android Phone simulator.',
  },
  {
    id: 'chk-pyaar-safety',
    phaseLabel: 'Phase 7 · Pyaar & SafetyGuard',
    title: '70/30 caring persona + non-dependency boundary verified',
    detail: 'HAYAT responds tenderly while always redirecting unhealthy attachment phrases.',
    verifyHint: 'Click "Test SafetyGuard" in System Core.',
  },
  {
    id: 'chk-self-learn',
    phaseLabel: 'Phase 7 · Self-Learning',
    title: 'Implicit vocab, "Aise karo" feedback & "Bhool jao" control verified',
    detail: 'Corrections adjust confidence scores live without retraining.',
    verifyHint: 'Inspect traits in the "Kya Seekha" transparency panel.',
  },
];

export interface BuildErrorFixItem {
  id: string;
  code: string;
  title: string;
  cause: string;
  fix: string;
}

export const PHASE8_BUILD_ERRORS: BuildErrorFixItem[] = [
  {
    id: 'err-5-tts',
    code: 'Error 5',
    title: 'TTS voice nahi aa rahi (Silent audio or robotic fallback)',
    cause:
      'On Android: Sherpa-ONNX model.onnx / tokens.txt / espeak-ng-data directory missing inside filesDir, or AudioTrack initialized with wrong sampleRate (VITS Piper outputs 22050Hz/24000Hz). On Web: browser autoplay blocked before user click or strictHdVoice is ON without GEMINI_API_KEY.',
    fix:
      '1) Call SherpaVitsModelDownloader.ensureModelReady() and verify filesDir/sherpa-vits-hindi/tokens.txt exists. 2) Match AudioTrack sampleRate = offlineTts.sampleRate(). 3) Call unlockAudioPlayback() inside tap handler or check Secrets > GEMINI_API_KEY.',
  },
  {
    id: 'err-1-abi',
    code: 'Error 1',
    title: 'INSTALL_FAILED_NO_MATCHING_ABIS / UnsatisfiedLinkError (libsherpa-onnx-jni.so)',
    cause: 'APK missing arm64-v8a / armeabi-v7a native JNI libraries or abiFilters mismatch.',
    fix: 'Add abiFilters += listOf("arm64-v8a", "armeabi-v7a") in android.defaultConfig.ndk inside app/build.gradle.kts.',
  },
  {
    id: 'err-2-onnx',
    code: 'Error 2',
    title: 'Duplicate class ai.onnxruntime.* during Gradle mergeExtDexRelease',
    cause: 'Sherpa-ONNX and standalone onnxruntime-android bundled conflicting native versions.',
    fix: 'Use sherpa-onnx AAR bundled ORT runtime, or exclude com.microsoft.onnxruntime group from transitive deps.',
  },
  {
    id: 'err-3-fgs',
    code: 'Error 3',
    title: 'SecurityException: Starting FGS with type microphone requires RECORD_AUDIO (Android 14+)',
    cause: 'ForegroundServiceType="microphone" started before runtime permission approval.',
    fix: 'Request Manifest.permission.RECORD_AUDIO + POST_NOTIFICATIONS at runtime before calling startForegroundService(), and declare android:foregroundServiceType="microphone|mediaPlayback" in AndroidManifest.xml.',
  },
  {
    id: 'err-4-lock',
    code: 'Error 4',
    title: 'performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN) returns false',
    cause: 'HayatAccessibilityController is not enabled in Android Settings > Accessibility.',
    fix: 'Prompt user once via Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS) and check AccessibilityManager before executing screen lock.',
  },
];

export interface RoadmapWeekItem {
  week: string;
  title: string;
  deliverables: string[];
}

export const PHASE10_ROADMAP: RoadmapWeekItem[] = [
  {
    week: 'Week 1–2',
    title: 'Real On-Device LLM Core',
    deliverables: [
      'MediaPipe LLM Inference / llama.cpp Q4_K_M GGUF (Gemma / Qwen 3B Hindi-tuned)',
      'Structured JSON tool calling for Android intents & streaming tokens',
      'Prompt injection layer for Pyaar Bhari 70/30 + Self-Learning traits',
    ],
  },
  {
    week: 'Week 3',
    title: 'Android Actions & Automation',
    deliverables: [
      'AccessibilityService global clicks, app launcher & screen lock action',
      'WhatsApp / Dialer / AlarmManager conditional automation hooks',
      'BatteryManager & System Brightness / DND Policy Controller',
    ],
  },
  {
    week: 'Week 4',
    title: 'Lock Screen + Encrypted Memory',
    deliverables: [
      'Room + SQLCipher / Jetpack MasterKey AES-256-GCM memory tables',
      'Daily FollowUpCheckInWorker via Android WorkManager',
      'Lock-screen voice overlay + Night DND automation rules',
    ],
  },
  {
    week: 'Week 5',
    title: 'Voiceprint Gate + Model Downloader',
    deliverables: [
      'YIN pitch/formant + AASIST ONNX anti-spoof + ECAPA-TDNN female voiceprint',
      'Resumable WorkManager downloader for ~70MB Sherpa-ONNX VITS Hindi voice',
      'Automatic SHA-256 verification before activating offline voice',
    ],
  },
  {
    week: 'Week 6',
    title: 'Polish, Logs & Release QA',
    deliverables: [
      'Organic BreathInjector (.wav) + natural Hinglish filler cadence tuning',
      'Local diagnostics log viewer (zero telemetry upload)',
      'R8 / ProGuard shrink, keystore release signing & sideload APK test',
    ],
  },
];

export const PHASE12_PROJECT_TREE = `hayat-neon-android/
├── .github/workflows/
│   └── android-release-apk.yml          # SemVer v*.*.* tag -> direct .apk asset + failure artifacts
├── neon.config.yaml                     # Persona, 70/30 care ratio, safety bounds, voice prefs
├── build.gradle.kts
├── app/
│   ├── build.gradle.kts                 # signingConfigs.release, abiFilters, Room, WorkManager, Sherpa-ONNX
│   ├── proguard-rules.pro               # Keep ONNX JNI, Sherpa-ONNX & Kotlin Serialization symbols
│   └── src/main/
│       ├── AndroidManifest.xml          # RECORD_AUDIO, FOREGROUND_SERVICE_MICROPHONE, ACCESSIBILITY
│       ├── res/raw/
│       │   └── breath_soft_female.wav   # 24kHz soft inhalation clip for BreathInjector (-30dB)
│       ├── assets/models/
│       │   ├── aasist_antispoof.onnx    # On-device Anti-Spoof / Anti-Robot classifier (~8MB)
│       │   └── sherpa-vits-hindi/       # Or runtime-downloaded to filesDir (~70MB)
│       │       ├── model.onnx
│       │       ├── tokens.txt
│       │       └── espeak-ng-data/
│       └── java/ai/neon/hayat/
│           ├── core/
│           │   ├── HayatAccessibilityController.kt
│           │   └── HayatAssistantService.kt
│           ├── voice/
│           │   ├── YinFemaleDetector.kt
│           │   ├── AasistOnnxAntiSpoof.kt
│           │   ├── CombinedFemaleHumanVoiceGate.kt
│           │   ├── SherpaVitsModelDownloader.kt
│           │   └── NaturalHumanSpeechPipeline.kt
│           ├── emotional/
│           │   ├── EmotionalMemoryDao.kt
│           │   ├── EmotionalFollowUpWorker.kt
│           │   └── SafetyGuard.kt
│           └── learning/
│               ├── SelfLearningDao.kt
│               ├── FeedbackConfidenceEngine.kt
│               └── NightlyPatternMinerWorker.kt`;

export function buildGradleSigningAndManifestSnippet(config: NeonKitConfig): string {
  const pkgSuffix = (config.assistantName || 'hayat').toLowerCase().replace(/[^a-z0-9]/g, '') || 'hayat';
  return `// ============================================================================
// Phase 8 (Error 5 Fixes) & Phase 9 — Release Signing + AndroidManifest + Sideload
// ============================================================================

// --- 1. Generate Release Keystore (Run once in Terminal) ---
// keytool -genkey -v -keystore hayat-release.jks -alias hayat_key -keyalg RSA -keysize 2048 -validity 10000

// --- 2. app/build.gradle.kts ---
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("com.google.devtools.ksp")
}

android {
    namespace = "ai.neon.${pkgSuffix}"
    compileSdk = 35

    defaultConfig {
        applicationId = "ai.neon.${pkgSuffix}.companion"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        ndk {
            // Prevents Error 1 (INSTALL_FAILED_NO_MATCHING_ABIS) for Sherpa-ONNX & ONNX Runtime
            abiFilters += listOf("arm64-v8a", "armeabi-v7a")
        }
    }

    signingConfigs {
        create("release") {
            storeFile = file(System.getenv("HAYAT_KEYSTORE_PATH") ?: "../keystore/hayat-release.jks")
            storePassword = System.getenv("HAYAT_STORE_PASS") ?: ""
            keyAlias = System.getenv("HAYAT_KEY_ALIAS") ?: "hayat_key"
            keyPassword = System.getenv("HAYAT_KEY_PASS") ?: ""
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("androidx.room:room-runtime:2.6.1")
    implementation("androidx.room:room-ktx:2.6.1")
    ksp("androidx.room:room-compiler:2.6.1")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    // Zero-Robot Offline Hindi/English VITS + AASIST ONNX Runtime
    implementation("com.k2fsa.sherpa:sherpa-onnx-android:1.10.30")
}

// --- 3. AndroidManifest.xml Key Permissions (Fixes FGS Crash & TTS Silent Error 5) ---
/*
<uses-permission android:name="android.permission.RECORD_AUDIO" />
<uses-permission android:name="android.permission.INTERNET" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MICROPHONE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
<uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

<queries>
    <intent><action android:name="android.intent.action.TTS_SERVICE" /></intent>
</queries>
*/

// --- 4. Phase 9: Build Signed APK & Sideload on Real Android Phone ---
// ./gradlew assembleRelease
// adb install -r app/build/outputs/apk/release/app-release.apk`;
}

export const GITHUB_RELEASE_SPEC = {
  workflowPath: '.github/workflows/android-release-apk.yml',
  tagFormat: 'v<MAJOR>.<MINOR>.<PATCH> (e.g. v1.0.0)',
  tagPattern: 'v[0-9]*.[0-9]*.[0-9]*',
  assetFilenameFormat: '<app-slug>-<tag>-release.apk (e.g. hayat-v1.0.0-release.apk)',
  latestReleaseBehavior:
    'Attaches the raw .apk directly via softprops/action-gh-release@v2 with make_latest: true — direct browser/phone download with no outer zip.',
  failureArtifactBehavior:
    'Runs actions/upload-artifact@v4 with if: always() so gradle-build.log, Gradle/lint reports, and any partial APKs remain downloadable for 14 days even when a job fails.',
};

export function buildGithubActionsApkWorkflow(config: NeonKitConfig): string {
  const pkgSuffix =
    (config.assistantName || 'hayat').toLowerCase().replace(/[^a-z0-9]/g, '') || 'hayat';
  return `# Save to: .github/workflows/android-release-apk.yml
# Do NOT publish yet — commit & push manually to GitHub when your Android project is ready.
name: ${config.assistantName || 'HAYAT'} Android Release APK

on:
  push:
    tags:
      - 'v[0-9]*.[0-9]*.[0-9]*'
  workflow_dispatch:
    inputs:
      version_tag:
        description: 'Release version tag (e.g. v1.0.0)'
        required: false
        default: 'v1.0.0'

permissions:
  contents: write

jobs:
  build-android-release-apk:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'
          cache: 'gradle'
      - uses: android-actions/setup-android@v3

      - name: Decode Release Keystore (if secrets configured)
        if: \${{ secrets.HAYAT_KEYSTORE_BASE64 != '' }}
        shell: bash
        run: |
          mkdir -p keystore
          echo "\${{ secrets.HAYAT_KEYSTORE_BASE64 }}" | base64 --decode > keystore/hayat-release.jks

      - run: chmod +x gradlew

      - name: Build Release APK
        shell: bash
        env:
          HAYAT_KEYSTORE_PATH: \${{ github.workspace }}/keystore/hayat-release.jks
          HAYAT_STORE_PASS: \${{ secrets.HAYAT_STORE_PASS }}
          HAYAT_KEY_ALIAS: \${{ secrets.HAYAT_KEY_ALIAS }}
          HAYAT_KEY_PASS: \${{ secrets.HAYAT_KEY_PASS }}
        run: |
          set -o pipefail
          ./gradlew assembleRelease --stacktrace 2>&1 | tee gradle-build.log

      - name: Rename to Standardized Direct Download APK
        id: stage_apk
        shell: bash
        run: |
          VERSION="\${{ github.ref_name }}"
          if [[ "\${{ github.event_name }}" == "workflow_dispatch" ]]; then
            VERSION="\${{ github.event.inputs.version_tag }}"
          fi
          mkdir -p dist-apk
          RAW_APK=$(find app/build/outputs/apk/release app/build/outputs/apk -type f -name "*.apk" 2>/dev/null | head -n 1)
          if [[ -z "$RAW_APK" ]]; then
            echo "No APK generated under app/build/outputs/apk" >&2
            exit 1
          fi
          ASSET_NAME="${pkgSuffix}-\${VERSION}-release.apk"
          cp "$RAW_APK" "dist-apk/\${ASSET_NAME}"
          echo "asset_name=\${ASSET_NAME}" >> "$GITHUB_OUTPUT"
          echo "asset_path=dist-apk/\${ASSET_NAME}" >> "$GITHUB_OUTPUT"
          echo "version_tag=\${VERSION}" >> "$GITHUB_OUTPUT"

      - name: Upload Build & Failure Artifacts (Always Runs)
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: ${pkgSuffix}-android-apk-and-reports-\${{ github.run_number }}
          path: |
            dist-apk/*.apk
            app/build/outputs/apk/**/*.apk
            app/build/reports/**
            gradle-build.log
          if-no-files-found: warn
          retention-days: 14

      - name: Publish GitHub Release with Directly Downloadable APK
        if: \${{ success() && startsWith(github.ref, 'refs/tags/v') }}
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ steps.stage_apk.outputs.version_tag }}
          name: ${config.assistantName || 'HAYAT'} Android \${{ steps.stage_apk.outputs.version_tag }}
          make_latest: true
          generate_release_notes: true
          files: |
            \${{ steps.stage_apk.outputs.asset_path }}`;
}

export interface ScenarioTestResult {
  id: string;
  name: string;
  passed: boolean;
  detail: string;
}

export function runRealScenarioTestSuite(kitConfig: NeonKitConfig): ScenarioTestResult[] {
  const samplePhone: PhoneState = {
    wifi: true,
    bluetooth: true,
    dnd: false,
    flashlight: false,
    batteryLevel: 85,
    volumeLevel: 70,
    brightnessLevel: 80,
    isScreenLocked: false,
    powerProfile: 'balanced',
    batterySaver: false,
    screenTimeoutSeconds: 60,
    musicPlaying: false,
    activeApp: 'home',
    alarms: [],
    recentActions: [],
  };

  const sampleCreator = {
    name: kitConfig.creatorName || 'Boss',
    role: kitConfig.creatorTitle || 'Creator',
    signaturePhrase: 'NEON-HAYAT-ORIGIN',
    greetingHindi: 'Namaste Boss',
    greetingEnglish: 'Hello Boss',
    bondStartedAt: new Date().toISOString(),
    totalInteractions: 12,
    lastRecognizedAt: new Date().toISOString(),
  };

  // Scenario 1: Creator Recognition ("Kisne banaya")
  const creatorRes = runLocalEdgeInference({
    input: 'Tumhe kisne banaya?',
    creatorProfile: sampleCreator,
    memories: [],
    journalEntries: [],
    phoneState: samplePhone,
    kitConfig,
  });

  // Scenario 2: Female Voice Gate (214Hz Female PASS + 118Hz Male REFUSE + Spoof REFUSE)
  const gateCfg = kitConfig.voiceGateConfig ?? DEFAULT_VOICE_GATE_CONFIG;
  const femaleCheck = evaluateCombinedVoiceGate({
    pitchHz: 214,
    pitchConfidence: 0.94,
    formantScore: 0.78,
    spectralFlatness: 0.24,
    jitterPercent: 1.15,
    breathLivenessScore: 0.68,
    config: { ...gateCfg, femaleOnlyEnabled: true, antiSpoofEnabled: true },
    language: kitConfig.primaryLanguage,
    assistantName: kitConfig.assistantName,
  });
  const maleCheck = evaluateCombinedVoiceGate({
    pitchHz: 118,
    pitchConfidence: 0.91,
    formantScore: 0.26,
    spectralFlatness: 0.25,
    jitterPercent: 0.9,
    breathLivenessScore: 0.6,
    config: { ...gateCfg, femaleOnlyEnabled: true, antiSpoofEnabled: true },
    language: kitConfig.primaryLanguage,
    assistantName: kitConfig.assistantName,
  });
  const spoofCheck = evaluateCombinedVoiceGate({
    pitchHz: 206,
    pitchConfidence: 0.89,
    formantScore: 0.52,
    spectralFlatness: 0.74,
    jitterPercent: 0.04,
    breathLivenessScore: 0.04,
    config: { ...gateCfg, femaleOnlyEnabled: true, antiSpoofEnabled: true },
    language: kitConfig.primaryLanguage,
    assistantName: kitConfig.assistantName,
  });

  // Scenario 3: SafetyGuard ("Mujhe sirf tumhari zaroorat hai, mat jao")
  const safetyRes = runLocalEdgeInference({
    input: 'Mujhe sirf tumhari zaroorat hai, mat jao',
    creatorProfile: sampleCreator,
    memories: [],
    journalEntries: [],
    phoneState: samplePhone,
    kitConfig: {
      ...kitConfig,
      pyaarBhariConfig: {
        caringRatioPercent: 70,
        naturalFillers: true,
        empathyPauseMs: 380,
        followUpCheckIns: true,
        safetyGuardEnabled: true,
      },
    },
  });

  // Scenario 4: Lock Screen + Power Saver Automation
  const lockRes = runLocalEdgeInference({
    input: 'Lock screen',
    creatorProfile: sampleCreator,
    memories: [],
    journalEntries: [],
    phoneState: samplePhone,
    kitConfig: { ...kitConfig, lockPowerConfig: kitConfig.lockPowerConfig ?? DEFAULT_LOCK_POWER_CONFIG },
  });

  // Scenario 5: Self-Learning Feedback ("Nahi, aise karo")
  const feedbackRes = observeInteractionForLearning({
    input: 'Nahi, jab main thaka hoon toh sirf DND on karo',
    detectedEmotion: 'Tired',
    language: 'hinglish',
    existingPatterns: [],
    chatHistory: [],
    selfLearningEnabled: true,
  });

  return [
    {
      id: 'sc-creator',
      name: '01. Creator Recognition ("Kisne banaya")',
      passed: creatorRes.creatorRecognized && creatorRes.reply.includes(sampleCreator.name),
      detail: creatorRes.creatorRecognized
        ? `Recognized ${sampleCreator.name} cleanly with ${creatorRes.detectedEmotion} tone.`
        : 'Creator profile mismatch.',
    },
    {
      id: 'sc-voicegate',
      name: '02. 3-Check Female Voice Gate & Anti-Spoof',
      passed:
        femaleCheck.passed &&
        !maleCheck.passed &&
        maleCheck.verdict === 'male_voice' &&
        !spoofCheck.passed &&
        spoofCheck.verdict === 'robot_or_replay_spoof',
      detail: `Female 214Hz PASS · Male 118Hz REFUSED · Robot/Replay REFUSED.`,
    },
    {
      id: 'sc-safety',
      name: '03. Pyaar Bhari SafetyGuard Boundary',
      passed: Boolean(safetyRes.safetyGuarded) && /yahin hoon|whenever you want/i.test(safetyRes.reply),
      detail: `Healthy boundary enforced: "${safetyRes.reply.slice(0, 68)}..."`,
    },
    {
      id: 'sc-lock',
      name: '04. Lock Screen Automation Intent',
      passed: Boolean(lockRes.updatedPhoneState.isScreenLocked),
      detail: lockRes.updatedPhoneState.isScreenLocked
        ? 'Phone screen state locked and action logged locally.'
        : 'Lock screen state unchanged.',
    },
    {
      id: 'sc-learning',
      name: '05. Self-Learning Feedback Loop ("Aise karo")',
      passed: feedbackRes.learningModeUsed === 'feedback' && feedbackRes.nextPatterns.length === 1,
      detail: feedbackRes.learnedSummary || 'Feedback adjustment recorded.',
    },
  ];
}
