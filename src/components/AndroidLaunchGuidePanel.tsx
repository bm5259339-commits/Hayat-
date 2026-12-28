import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FolderTree,
  Play,
  Rocket,
  Smartphone,
  Wrench,
} from 'lucide-react';
import { useState } from 'react';
import {
  GITHUB_RELEASE_SPEC,
  PHASE7_VERIFY_CHECKLIST,
  PHASE8_BUILD_ERRORS,
  PHASE10_ROADMAP,
  PHASE12_PROJECT_TREE,
  runRealScenarioTestSuite,
  type ScenarioTestResult,
} from '../lib/androidLaunchKit';
import type { NeonKitConfig } from '../types/hayat';

interface AndroidLaunchGuidePanelProps {
  kitConfig: NeonKitConfig;
  onTestTtsVoice: () => void;
  onDownloadBundle: () => void;
}

type GuideSectionId = 'verify' | 'errors' | 'sideload' | 'roadmap' | 'tests' | 'zip';

export function AndroidLaunchGuidePanel({
  kitConfig,
  onTestTtsVoice,
  onDownloadBundle,
}: AndroidLaunchGuidePanelProps) {
  const [activeTab, setActiveTab] = useState<GuideSectionId>('verify');
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({
    'chk-app-open': true,
    'chk-pyaar-safety': true,
  });
  const [scenarioResults, setScenarioResults] = useState<ScenarioTestResult[] | null>(null);

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const completedCount = PHASE7_VERIFY_CHECKLIST.filter((item) => checkedIds[item.id]).length;

  const handleRunScenarios = () => {
    const results = runRealScenarioTestSuite(kitConfig);
    setScenarioResults(results);
  };

  return (
    <div className="mt-6 border-t border-slate-800 pt-6 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-xs font-medium text-emerald-400">
            Step 5 · Phases 7–12 Android Release, Diagnostics &amp; Launch Center
          </div>
          <h3 className="mt-1 font-display text-lg font-semibold text-slate-50">
            Verify, Fix Build Errors (Error 5 TTS), Sideload APK &amp; Next Roadmap
          </h3>
        </div>
        <button
          type="button"
          onClick={onDownloadBundle}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Export Project Blueprint (.json)</span>
        </button>
      </div>

      {/* Phase Navigation Tabs */}
      <div
        role="group"
        aria-label="Select release phase guide"
        className="flex flex-wrap gap-1.5 rounded-xl border border-slate-800 bg-[#090D14] p-1"
      >
        {(
          [
            ['verify', 'Phase 7 · Verify Checklist'],
            ['errors', 'Phase 8 · Build Errors & Error 5'],
            ['sideload', 'Phase 9 · Phone Sideload'],
            ['roadmap', 'Phase 10 · 6-Week Roadmap'],
            ['tests', 'Phase 11 · Real Scenario Test'],
            ['zip', 'Phase 12 · Project ZIP Tree'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === id
                ? 'bg-emerald-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Phase 7: Verify Checklist */}
      {activeTab === 'verify' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
            <div className="flex items-center gap-2 text-slate-300">
              <ClipboardCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>
                Step 5 App Kholo Verification ({completedCount}/{PHASE7_VERIFY_CHECKLIST.length}{' '}
                verified)
              </span>
            </div>
            <button
              type="button"
              onClick={onTestTtsVoice}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20 whitespace-nowrap"
            >
              <Play className="h-3 w-3" aria-hidden="true" />
              <span>Verify TTS Audio Now</span>
            </button>
          </div>

          <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#090D14]">
            {PHASE7_VERIFY_CHECKLIST.map((item) => {
              const checked = Boolean(checkedIds[item.id]);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleCheck(item.id)}
                  className="flex w-full items-start justify-between gap-4 p-4 text-left hover:bg-slate-900/50 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="text-[11px] font-medium text-slate-400">
                      {item.phaseLabel} · <span className="text-slate-500">{item.verifyHint}</span>
                    </div>
                    <div className="text-sm font-medium text-slate-100">{item.title}</div>
                    <div className="text-xs text-slate-400">{item.detail}</div>
                  </div>
                  <span
                    className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : 'border-slate-700 bg-slate-900'
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Phase 8: Common Build Errors + Error 5 TTS Fix */}
      {activeTab === 'errors' && (
        <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#090D14]">
          {PHASE8_BUILD_ERRORS.map((err) => (
            <div key={err.id} className="p-4 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Wrench className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                <span className="font-mono font-semibold text-amber-300">{err.code}</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-semibold text-slate-100">{err.title}</span>
              </div>
              <p className="text-xs text-slate-400">
                <strong className="text-slate-300">Cause:</strong> {err.cause}
              </p>
              <p className="text-xs text-emerald-300">
                <strong className="text-emerald-200">Fix:</strong> {err.fix}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Phase 9: Real Phone Sideload & Signing */}
      {activeTab === 'sideload' && (
        <div className="rounded-xl border border-slate-800 bg-[#090D14] p-5 space-y-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-100 text-sm">
            <Smartphone className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Phase 9 · Release Signing &amp; Real Android Phone Sideload</span>
          </div>
          <ol className="space-y-2.5 text-slate-300 list-decimal pl-4">
            <li>
              <strong className="text-slate-100">Create Signing Keystore:</strong> Run{' '}
              <code className="font-mono text-emerald-300">
                keytool -genkey -v -keystore hayat-release.jks -alias hayat_key -keyalg RSA -keysize
                2048 -validity 10000
              </code>{' '}
              (already wired in the Gradle &amp; Manifest tab above).
            </li>
            <li>
              <strong className="text-slate-100">Build Signed Release APK:</strong> Execute{' '}
              <code className="font-mono text-emerald-300">./gradlew assembleRelease</code> inside
              your Android Studio project root.
            </li>
            <li>
              <strong className="text-slate-100">Transfer &amp; Sideload to Phone:</strong> Connect
              USB Debugging and run{' '}
              <code className="font-mono text-emerald-300">
                adb install -r app/build/outputs/apk/release/app-release.apk
              </code>{' '}
              or send the signed <code className="font-mono">app-release.apk</code> via Nearby
              Share / Google Drive and allow &ldquo;Install unknown apps&rdquo;.
            </li>
            <li>
              <strong className="text-slate-100">First Launch Grant:</strong> Allow Microphone,
              Notifications, Display Over Other Apps, and enable{' '}
              <code className="font-mono">HayatAccessibilityController</code> in Android
              Accessibility settings.
            </li>
          </ol>

          <div className="border-t border-slate-800 pt-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-100">
                GitHub Actions Release APK Spec (Local Only · Not Pushed)
              </div>
              <code className="font-mono text-[11px] text-emerald-300">
                {GITHUB_RELEASE_SPEC.workflowPath}
              </code>
            </div>
            <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0B111C] p-3">
                <dt className="text-[11px] font-medium text-slate-400">Tag Format</dt>
                <dd className="mt-1 font-mono text-xs text-emerald-300">
                  {GITHUB_RELEASE_SPEC.tagFormat}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B111C] p-3">
                <dt className="text-[11px] font-medium text-slate-400">
                  Release Asset Filename Format
                </dt>
                <dd className="mt-1 font-mono text-xs text-emerald-300">
                  {GITHUB_RELEASE_SPEC.assetFilenameFormat}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B111C] p-3">
                <dt className="text-[11px] font-medium text-slate-400">
                  Latest Successful Release Direct APK
                </dt>
                <dd className="mt-1 text-xs text-slate-300">
                  {GITHUB_RELEASE_SPEC.latestReleaseBehavior}
                </dd>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0B111C] p-3">
                <dt className="text-[11px] font-medium text-slate-400">
                  Actions Artifact on Failure
                </dt>
                <dd className="mt-1 text-xs text-slate-300">
                  {GITHUB_RELEASE_SPEC.failureArtifactBehavior}
                </dd>
              </div>
            </dl>
            <p className="text-[11px] text-amber-300">
              Pending your manual git commit &amp; push — no release, tag, commit, or push has been
              run automatically.
            </p>
          </div>
        </div>
      )}

      {/* Phase 10: 6-Week Expansion Roadmap */}
      {activeTab === 'roadmap' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {PHASE10_ROADMAP.map((item) => (
            <div
              key={item.week}
              className="rounded-xl border border-slate-800 bg-[#090D14] p-4 space-y-2"
            >
              <div className="flex items-center gap-2 text-xs">
                <Rocket className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                <span className="font-mono font-semibold text-emerald-300">{item.week}</span>
                <span aria-hidden="true" className="text-slate-600">
                  ·
                </span>
                <span className="font-semibold text-slate-100">{item.title}</span>
              </div>
              <ul className="space-y-1 text-xs text-slate-400 list-disc pl-4">
                {item.deliverables.map((del) => (
                  <li key={del}>{del}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Phase 11: Live Real-Scenario E2E Test Suite */}
      {activeTab === 'tests' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-400">
              Runs 5 live end-to-end scenarios against HAYAT&apos;s Creator Bond, Female Voice Gate
              (214Hz / 118Hz / Spoof), SafetyGuard 70/30, Lock Screen automation, and Self-Learning
              feedback engine.
            </p>
            <button
              type="button"
              onClick={handleRunScenarios}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 whitespace-nowrap shrink-0"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Run All 5 Real Scenarios</span>
            </button>
          </div>

          {scenarioResults ? (
            <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#090D14]">
              {scenarioResults.map((res) => (
                <div key={res.id} className="flex items-start justify-between gap-3 p-4">
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-slate-100">{res.name}</div>
                    <div className="text-xs text-slate-400">{res.detail}</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold shrink-0">
                    {res.passed ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        <span className="text-emerald-300">PASS</span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                        <span className="text-amber-300">CHECK</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-800 bg-[#090D14] p-5 text-xs text-slate-400 text-center">
              Click &ldquo;Run All 5 Real Scenarios&rdquo; above to verify HAYAT&apos;s live
              decision pipelines right now.
            </div>
          )}
        </div>
      )}

      {/* Phase 12: Project ZIP Ready Structure */}
      {activeTab === 'zip' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <FolderTree className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              <span>Android Studio ZIP-Ready Source Layout (Modules, Assets &amp; Signing)</span>
            </div>
          </div>
          <pre className="overflow-auto rounded-xl border border-slate-800 bg-[#090D14] p-4 font-mono text-xs leading-relaxed text-slate-300">
            <code>{PHASE12_PROJECT_TREE}</code>
          </pre>
        </div>
      )}
    </div>
  );
}
