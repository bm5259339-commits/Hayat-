import type {
  AlarmAutomationRule,
  ExecutedPhoneAction,
  LockScreenAutomationConfig,
  PhoneState,
  PowerProfileMode,
} from '../types/hayat';
import {
  DEFAULT_ALARM_RULES,
  evaluateAlarmRulesForTime,
  formatRuleActionLabel,
  normalizeAlarmTime,
} from './alarmRulesEngine';

export type AndroidControlAction =
  | 'open_app'
  | 'app_launch'
  | 'call'
  | 'message'
  | 'alarm'
  | 'trigger_alarm'
  | 'toggle_setting'
  | 'toggle'
  | 'media'
  | 'volume'
  | 'brightness'
  | 'lock_screen'
  | 'power'
  | 'macro';

const LOCAL_TRACKS = [
  'Midnight Lo-Fi · Local Storage',
  'Acoustic Rain Sessions · Offline',
  'Neon Edge Focus Synth · Local',
  'Evening Lo-Fi Beats · Device Audio',
];

function makeAction(
  type: ExecutedPhoneAction['type'],
  summary: string,
  detail: string,
  timestamp: string
): ExecutedPhoneAction {
  return {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    summary,
    detail,
    timestamp,
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function resolveAppName(raw: string): PhoneState['activeApp'] | null {
  const clean = raw.trim().toLowerCase();
  if (/(home|launcher|desktop)/.test(clean)) return 'home';
  if (/(dialer|phone|call|contact)/.test(clean)) return 'dialer';
  if (/(message|messages|whatsapp|sms|chat)/.test(clean)) return 'messages';
  if (/(camera|photo|selfie|shutter)/.test(clean)) return 'camera';
  if (/(map|maps|navigation|gps|route)/.test(clean)) return 'maps';
  if (/(music|song|gaana|player|spotify|audio)/.test(clean)) return 'music';
  if (/(note|notes|diary|journal)/.test(clean)) return 'notes';
  return null;
}

export function executeAndroidControlCommand(params: {
  phoneState: PhoneState;
  action: AndroidControlAction | string;
  target?: string;
  detail?: string;
  alarmRules?: AlarmAutomationRule[];
  lockPowerConfig?: LockScreenAutomationConfig;
}): {
  nextPhoneState: PhoneState;
  executedAction: ExecutedPhoneAction;
  matchedAlarmRules: AlarmAutomationRule[];
} {
  const { phoneState, action, target = '', detail = '', alarmRules, lockPowerConfig } = params;
  const nowIso = new Date().toISOString();

  let nextPhone: PhoneState = {
    ...phoneState,
    alarms: [...phoneState.alarms],
    recentActions: [...phoneState.recentActions],
    volumeLevel: phoneState.volumeLevel ?? 70,
    brightnessLevel: phoneState.brightnessLevel ?? 80,
    isScreenLocked: phoneState.isScreenLocked ?? false,
    powerProfile: phoneState.powerProfile ?? 'balanced',
    batterySaver: phoneState.batterySaver ?? false,
    screenTimeoutSeconds: phoneState.screenTimeoutSeconds ?? 60,
    musicPlaying: phoneState.musicPlaying ?? false,
    currentTrack: phoneState.currentTrack || LOCAL_TRACKS[0],
  };

  let matchedAlarmRules: AlarmAutomationRule[] = [];

  const actLower = action.trim().toLowerCase();
  const targetClean = target.trim();
  const targetLower = targetClean.toLowerCase();
  const detailClean = detail.trim();
  const detailLower = detailClean.toLowerCase();

  let executedAction: ExecutedPhoneAction;

  if (actLower === 'call') {
    const contact = targetClean || 'Contact';
    nextPhone.activeApp = 'dialer';
    nextPhone.lastDispatch = {
      channel: 'Call',
      recipient: contact,
      timestamp: nowIso,
    };
    executedAction = makeAction(
      'call',
      `Calling ${contact}`,
      'Initiated Android voice call intent via local dialer.',
      nowIso
    );
  } else if (actLower === 'message') {
    const recipient = targetClean || 'Contact';
    const body = detailClean || 'On my way, talk soon.';
    const channel: 'WhatsApp' | 'SMS' = /sms/i.test(detailLower) ? 'SMS' : 'WhatsApp';
    nextPhone.activeApp = 'messages';
    nextPhone.lastDispatch = {
      channel,
      recipient,
      message: body,
      timestamp: nowIso,
    };
    executedAction = makeAction(
      'message',
      `${channel} dispatched to ${recipient}`,
      `Message: "${body}"`,
      nowIso
    );
  } else if (actLower === 'alarm') {
    const alarmTime = normalizeAlarmTime(targetClean) || targetClean || '06:30';
    const label = detailClean || 'HAYAT Voice Alarm';
    nextPhone.alarms = [
      { id: `alm-${Date.now()}`, time: alarmTime, label, enabled: true },
      ...nextPhone.alarms,
    ];
    const evalRes = evaluateAlarmRulesForTime({
      alarmTime,
      rules: alarmRules ?? DEFAULT_ALARM_RULES,
      phoneState: nextPhone,
    });
    nextPhone = evalRes.nextPhoneState;
    matchedAlarmRules = evalRes.matchedRules;

    const ruleSummary =
      matchedAlarmRules.length > 0
        ? `Auto-applied ${matchedAlarmRules.length} rule(s): ${matchedAlarmRules
            .map((r) => formatRuleActionLabel(r))
            .join(', ')}.`
        : `Scheduled local Android alarm (${label}).`;

    executedAction = makeAction(
      'alarm',
      `Alarm set for ${alarmTime}`,
      ruleSummary,
      nowIso
    );
  } else if (actLower === 'trigger_alarm') {
    const alarmTime = normalizeAlarmTime(targetClean) || targetClean || '06:30';
    const label = detailClean || 'Scheduled Alarm';
    const evalRes = evaluateAlarmRulesForTime({
      alarmTime,
      rules: alarmRules ?? DEFAULT_ALARM_RULES,
      phoneState: nextPhone,
    });
    nextPhone = evalRes.nextPhoneState;
    matchedAlarmRules = evalRes.matchedRules;

    executedAction = makeAction(
      'alarm',
      `Alarm Ringing · ${alarmTime}`,
      matchedAlarmRules.length > 0
        ? `${label} · Executed ${matchedAlarmRules
            .map((r) => formatRuleActionLabel(r))
            .join(' + ')}`
        : `${label} · No conditional alarm rules matched ${alarmTime}.`,
      nowIso
    );
  } else if (actLower === 'toggle_setting' || actLower === 'toggle') {
    const explicitOff = /(off|false|disable|band|stop)/i.test(`${targetLower} ${detailLower}`);
    const explicitOn = /(on|true|enable|chalu|start)/i.test(`${targetLower} ${detailLower}`);
    let label = 'Device Setting';

    if (/wi-?fi/.test(targetLower)) {
      nextPhone.wifi = explicitOff ? false : explicitOn ? true : !nextPhone.wifi;
      label = `Wi-Fi ${nextPhone.wifi ? 'ON' : 'OFF'}`;
    } else if (/bluetooth|bt/.test(targetLower)) {
      nextPhone.bluetooth = explicitOff ? false : explicitOn ? true : !nextPhone.bluetooth;
      label = `Bluetooth ${nextPhone.bluetooth ? 'ON' : 'OFF'}`;
    } else if (/dnd|do not disturb|silent/.test(targetLower)) {
      nextPhone.dnd = explicitOff ? false : explicitOn ? true : !nextPhone.dnd;
      label = `Do Not Disturb ${nextPhone.dnd ? 'ON' : 'OFF'}`;
    } else if (/flash|torch/.test(targetLower)) {
      nextPhone.flashlight = explicitOff ? false : explicitOn ? true : !nextPhone.flashlight;
      label = `Flashlight ${nextPhone.flashlight ? 'ON' : 'OFF'}`;
    }

    executedAction = makeAction(
      'toggle',
      `Updated ${label}`,
      'Executed local Android quick-settings hardware switch.',
      nowIso
    );
  } else if (actLower === 'media') {
    const cmd = `${targetLower} ${detailLower}`.trim();
    nextPhone.activeApp = 'music';
    if (/(pause|stop|band|ruk)/.test(cmd)) {
      nextPhone.musicPlaying = false;
      executedAction = makeAction(
        'media',
        'Music Paused',
        `Paused ${nextPhone.currentTrack}.`,
        nowIso
      );
    } else if (/(next|skip|agla|change)/.test(cmd)) {
      const idx = LOCAL_TRACKS.indexOf(nextPhone.currentTrack || LOCAL_TRACKS[0]);
      const nextTrack = LOCAL_TRACKS[(idx + 1) % LOCAL_TRACKS.length];
      nextPhone.currentTrack = nextTrack;
      nextPhone.musicPlaying = true;
      executedAction = makeAction('media', 'Next Track Playing', nextTrack, nowIso);
    } else if (/toggle/.test(cmd)) {
      nextPhone.musicPlaying = !nextPhone.musicPlaying;
      executedAction = makeAction(
        'media',
        nextPhone.musicPlaying ? 'Music Playing' : 'Music Paused',
        nextPhone.currentTrack || LOCAL_TRACKS[0],
        nowIso
      );
    } else {
      nextPhone.musicPlaying = true;
      if (detailClean && detailClean.length > 2 && !/play|start|on/i.test(detailClean)) {
        nextPhone.currentTrack = detailClean;
      }
      executedAction = makeAction(
        'media',
        'Music Playing',
        `Playing ${nextPhone.currentTrack}`,
        nowIso
      );
    }
  } else if (actLower === 'volume') {
    const currentVol = nextPhone.volumeLevel ?? 70;
    const numMatch = `${targetLower} ${detailLower}`.match(/\b(\d{1,3})\b/);
    let nextVol = currentVol;
    if (numMatch) {
      nextVol = clamp(parseInt(numMatch[1], 10), 0, 100);
    } else if (/(mute|silent|zero)/.test(`${targetLower} ${detailLower}`)) {
      nextVol = 0;
    } else if (/(max|full)/.test(`${targetLower} ${detailLower}`)) {
      nextVol = 100;
    } else if (/(down|low|kam|decrease|minus)/.test(`${targetLower} ${detailLower}`)) {
      nextVol = clamp(currentVol - 20, 0, 100);
    } else {
      nextVol = clamp(currentVol + 20, 0, 100);
    }
    nextPhone.volumeLevel = nextVol;
    executedAction = makeAction(
      'device_setting',
      `Volume set to ${nextVol}%`,
      'Updated Android media & ringer stream volume.',
      nowIso
    );
  } else if (actLower === 'brightness') {
    const currentBright = nextPhone.brightnessLevel ?? 80;
    const numMatch = `${targetLower} ${detailLower}`.match(/\b(\d{1,3})\b/);
    let nextBright = currentBright;
    if (numMatch) {
      nextBright = clamp(parseInt(numMatch[1], 10), 10, 100);
    } else if (/(dim|night)/.test(`${targetLower} ${detailLower}`)) {
      nextBright = 25;
    } else if (/(max|full)/.test(`${targetLower} ${detailLower}`)) {
      nextBright = 100;
    } else if (/(down|low|kam|decrease)/.test(`${targetLower} ${detailLower}`)) {
      nextBright = clamp(currentBright - 20, 10, 100);
    } else {
      nextBright = clamp(currentBright + 20, 10, 100);
    }
    nextPhone.brightnessLevel = nextBright;
    executedAction = makeAction(
      'device_setting',
      `Brightness set to ${nextBright}%`,
      'Adjusted Android display brightness level.',
      nowIso
    );
  } else if (actLower === 'lock_screen') {
    const cmd = `${targetLower} ${detailLower}`.trim();
    const shouldUnlock = /(unlock|open|wake|kholo)/.test(cmd);
    const shouldLock = /(lock|sleep|off|band)/.test(cmd) && !shouldUnlock;
    const nextLocked = shouldUnlock
      ? false
      : shouldLock
      ? true
      : !(nextPhone.isScreenLocked ?? false);

    nextPhone.isScreenLocked = nextLocked;
    const hour = new Date().getHours();
    const isNight = hour >= 22 || hour < 6;
    if (nextLocked && lockPowerConfig?.autoEnableDndOnLockNight && isNight) {
      nextPhone.dnd = true;
    }

    executedAction = makeAction(
      'lock_screen',
      nextLocked ? 'Android Screen Locked' : 'Android Screen Unlocked',
      nextLocked
        ? `Locked device display via Accessibility/DevicePolicy automation${
            nextLocked && lockPowerConfig?.autoEnableDndOnLockNight && isNight ? ' · Night DND ON' : ''
          }.`
        : 'Unlocked screen cleanly for Boss.',
      nowIso
    );
  } else if (actLower === 'power') {
    const cmd = `${targetLower} ${detailLower}`.trim();
    const explicitOff = /(off|disable|band)/.test(cmd);
    let nextProfile: PowerProfileMode = nextPhone.powerProfile ?? 'balanced';

    if (/ultra|standby|extreme/.test(cmd)) {
      nextProfile = 'ultra_standby';
      nextPhone.powerProfile = 'ultra_standby';
      nextPhone.batterySaver = true;
      nextPhone.isScreenLocked = true;
      nextPhone.dnd = true;
      nextPhone.musicPlaying = false;
      nextPhone.bluetooth = false;
      nextPhone.flashlight = false;
      nextPhone.brightnessLevel = 15;
      nextPhone.screenTimeoutSeconds = 15;
      executedAction = makeAction(
        'power',
        'Ultra Standby Power Mode',
        'Screen locked · Battery Saver ON · Brightness 15% · DND ON',
        nowIso
      );
    } else if (/saver|low|save|bacchao/.test(cmd) && !explicitOff) {
      nextProfile = 'battery_saver';
      nextPhone.powerProfile = 'battery_saver';
      nextPhone.batterySaver = true;
      if (lockPowerConfig?.autoDimOnPowerSave ?? true) {
        nextPhone.brightnessLevel = Math.min(nextPhone.brightnessLevel ?? 80, 35);
      }
      nextPhone.screenTimeoutSeconds = 15;
      executedAction = makeAction(
        'power',
        'Battery Saver Enabled',
        `Power profile: battery_saver · Brightness ${nextPhone.brightnessLevel}% · 15s timeout`,
        nowIso
      );
    } else if (/performance|boost|turbo|high/.test(cmd)) {
      nextProfile = 'performance';
      nextPhone.powerProfile = 'performance';
      nextPhone.batterySaver = false;
      nextPhone.brightnessLevel = Math.max(nextPhone.brightnessLevel ?? 80, 90);
      nextPhone.screenTimeoutSeconds = 120;
      executedAction = makeAction(
        'power',
        'Performance Power Mode',
        'CPU boost active · Brightness 90% · 120s screen timeout',
        nowIso
      );
    } else if (/screen_off|sleep_display|shut/.test(cmd)) {
      nextPhone.isScreenLocked = true;
      nextPhone.brightnessLevel = 20;
      executedAction = makeAction(
        'power',
        'Display Power Off & Locked',
        'Powered off screen and engaged lock screen automation.',
        nowIso
      );
    } else {
      nextProfile = 'balanced';
      nextPhone.powerProfile = nextProfile;
      nextPhone.batterySaver = false;
      nextPhone.brightnessLevel = 75;
      nextPhone.screenTimeoutSeconds = 60;
      executedAction = makeAction(
        'power',
        'Balanced Power Mode',
        'Restored balanced Android power profile · Brightness 75% · 60s timeout',
        nowIso
      );
    }
  } else if (actLower === 'macro') {
    const mode = `${targetLower} ${detailLower}`;
    if (/(sleep|night|raat|sone)/.test(mode)) {
      nextPhone.dnd = true;
      nextPhone.wifi = true;
      nextPhone.bluetooth = false;
      nextPhone.flashlight = false;
      nextPhone.musicPlaying = false;
      nextPhone.brightnessLevel = 20;
      nextPhone.volumeLevel = 15;
      nextPhone.activeApp = 'home';
      if (lockPowerConfig?.lockOnSleepMacro ?? true) {
        nextPhone.isScreenLocked = true;
      }
      executedAction = makeAction(
        'workflow',
        'Sleep Mode Activated',
        `DND ON · Music Paused · Brightness 20% · Volume 15%${
          lockPowerConfig?.lockOnSleepMacro ?? true ? ' · Screen Locked' : ''
        }`,
        nowIso
      );
    } else if (/(morning|subah|wake)/.test(mode)) {
      nextPhone.dnd = false;
      nextPhone.wifi = true;
      nextPhone.isScreenLocked = false;
      nextPhone.brightnessLevel = 85;
      nextPhone.volumeLevel = 70;
      nextPhone.musicPlaying = true;
      nextPhone.activeApp = 'notes';
      executedAction = makeAction(
        'workflow',
        'Morning Routine Activated',
        'Screen Unlocked · DND OFF · Brightness 85% · Notes Opened',
        nowIso
      );
    } else {
      nextPhone.bluetooth = true;
      nextPhone.dnd = false;
      nextPhone.musicPlaying = true;
      nextPhone.volumeLevel = 80;
      nextPhone.activeApp = 'maps';
      nextPhone.activeNavigation =
        detailClean && detailClean.length > 2 ? detailClean : 'Hands-Free Driving Route';
      executedAction = makeAction(
        'workflow',
        'Driving Mode Activated',
        'Bluetooth ON · Maps Navigation Active · Music ON',
        nowIso
      );
    }
  } else {
    // open_app / app_launch
    const resolved = resolveAppName(targetClean) || 'home';
    nextPhone.activeApp = resolved;

    if (resolved === 'camera' && /(photo|capture|click|selfie|khicho|le lo)/.test(detailLower)) {
      nextPhone.lastCapturedPhotoAt = nowIso;
      executedAction = makeAction(
        'app_launch',
        'Camera Photo Captured',
        'Opened Camera and saved local shutter capture.',
        nowIso
      );
    } else if (resolved === 'maps') {
      nextPhone.activeNavigation =
        detailClean && detailClean.length > 1
          ? detailClean
          : nextPhone.activeNavigation || 'City Center · Live Local GPS';
      executedAction = makeAction(
        'app_launch',
        'Maps Navigation Ready',
        `Destination: ${nextPhone.activeNavigation}`,
        nowIso
      );
    } else if (resolved === 'music') {
      if (/(play|start|chala)/.test(detailLower)) {
        nextPhone.musicPlaying = true;
      }
      executedAction = makeAction(
        'app_launch',
        'Opened Music Player',
        nextPhone.currentTrack || LOCAL_TRACKS[0],
        nowIso
      );
    } else {
      const label = resolved.charAt(0).toUpperCase() + resolved.slice(1);
      executedAction = makeAction(
        'app_launch',
        `Opened ${label}`,
        `Launched local Android module: ${resolved}`,
        nowIso
      );
    }
  }

  nextPhone.recentActions = [executedAction, ...nextPhone.recentActions].slice(0, 12);
  return { nextPhoneState: nextPhone, executedAction, matchedAlarmRules };
}
