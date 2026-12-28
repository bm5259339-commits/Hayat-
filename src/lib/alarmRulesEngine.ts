import type {
  AlarmAutomationRule,
  ExecutedPhoneAction,
  PhoneState,
} from '../types/hayat';

export const DEFAULT_ALARM_RULES: AlarmAutomationRule[] = [
  {
    id: 'rule-morning-volume',
    name: 'Morning Wake Volume Boost',
    enabled: true,
    condition: 'time_range',
    timeValue: '05:30',
    endTimeValue: '09:00',
    actionType: 'set_volume',
    actionTarget: '85',
    createdAt: '2026-12-01T06:00:00.000Z',
  },
  {
    id: 'rule-morning-notes',
    name: 'Early Briefing Notes Launch',
    enabled: true,
    condition: 'before_time',
    timeValue: '08:30',
    actionType: 'launch_app',
    actionTarget: 'notes',
    createdAt: '2026-12-01T06:05:00.000Z',
  },
  {
    id: 'rule-night-brightness',
    name: 'Night Alarm Soft Display',
    enabled: true,
    condition: 'after_time',
    timeValue: '21:30',
    actionType: 'set_brightness',
    actionTarget: '25',
    createdAt: '2026-12-01T06:10:00.000Z',
  },
];

export function normalizeAlarmTime(raw: string): string | null {
  const cleaned = raw.trim().toLowerCase();
  const match = cleaned.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if (!match) return null;
  let hour = parseInt(match[1], 10);
  const minute = match[2] ? parseInt(match[2], 10) : 0;
  const meridiem = (match[3] || '').toLowerCase();

  if (meridiem === 'pm' && hour < 12) hour += 12;
  if (meridiem === 'am' && hour === 12) hour = 0;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function toMinutes(hhmm: string): number | null {
  const norm = normalizeAlarmTime(hhmm);
  if (!norm) return null;
  const [hStr, mStr] = norm.split(':');
  return parseInt(hStr, 10) * 60 + parseInt(mStr, 10);
}

export function doesAlarmMatchRule(
  alarmTime: string,
  rule: AlarmAutomationRule
): boolean {
  if (!rule.enabled) return false;
  const alarmMin = toMinutes(alarmTime);
  const startMin = toMinutes(rule.timeValue);
  if (alarmMin === null || startMin === null) return false;

  if (rule.condition === 'exact_time') {
    return alarmMin === startMin;
  }
  if (rule.condition === 'before_time') {
    return alarmMin < startMin;
  }
  if (rule.condition === 'after_time') {
    return alarmMin >= startMin;
  }
  if (rule.condition === 'time_range') {
    const endMin = toMinutes(rule.endTimeValue || rule.timeValue);
    if (endMin === null) return false;
    if (startMin <= endMin) {
      return alarmMin >= startMin && alarmMin <= endMin;
    }
    // Overnight range (e.g. 22:00 to 05:00)
    return alarmMin >= startMin || alarmMin <= endMin;
  }
  return false;
}

export function formatRuleConditionLabel(rule: AlarmAutomationRule): string {
  if (rule.condition === 'exact_time') {
    return `At exact alarm ${rule.timeValue}`;
  }
  if (rule.condition === 'before_time') {
    return `Alarm before ${rule.timeValue}`;
  }
  if (rule.condition === 'after_time') {
    return `Alarm at or after ${rule.timeValue}`;
  }
  return `Alarm between ${rule.timeValue} – ${rule.endTimeValue || rule.timeValue}`;
}

export function formatRuleActionLabel(rule: AlarmAutomationRule): string {
  switch (rule.actionType) {
    case 'set_volume':
      return `Set Volume to ${rule.actionTarget}%`;
    case 'set_brightness':
      return `Set Brightness to ${rule.actionTarget}%`;
    case 'launch_app': {
      const appName = rule.actionTarget
        ? rule.actionTarget.charAt(0).toUpperCase() + rule.actionTarget.slice(1)
        : 'Notes';
      return `Launch ${appName}`;
    }
    case 'toggle_setting': {
      const setting = rule.actionTarget.toUpperCase();
      const state = /off/i.test(rule.actionDetail || '') ? 'OFF' : 'ON';
      return `Switch ${setting} ${state}`;
    }
    case 'media': {
      const cmd = /pause/i.test(rule.actionTarget)
        ? 'Pause Music'
        : /next/i.test(rule.actionTarget)
        ? 'Skip to Next Track'
        : 'Play Music';
      return cmd;
    }
    default:
      return rule.actionTarget;
  }
}

export function applySingleAlarmRule(
  phoneState: PhoneState,
  rule: AlarmAutomationRule
): { nextPhoneState: PhoneState; action: ExecutedPhoneAction } {
  const nowIso = new Date().toISOString();
  const next: PhoneState = {
    ...phoneState,
    alarms: [...phoneState.alarms],
    recentActions: [...phoneState.recentActions],
  };

  let summary = '';
  let actionType: ExecutedPhoneAction['type'] = 'workflow';

  if (rule.actionType === 'set_volume') {
    const parsed = Math.max(0, Math.min(100, parseInt(rule.actionTarget, 10) || 70));
    next.volumeLevel = parsed;
    actionType = 'device_setting';
    summary = `Rule "${rule.name}": Volume -> ${parsed}%`;
  } else if (rule.actionType === 'set_brightness') {
    const parsed = Math.max(10, Math.min(100, parseInt(rule.actionTarget, 10) || 80));
    next.brightnessLevel = parsed;
    actionType = 'device_setting';
    summary = `Rule "${rule.name}": Brightness -> ${parsed}%`;
  } else if (rule.actionType === 'launch_app') {
    const validApps: PhoneState['activeApp'][] = [
      'home',
      'dialer',
      'messages',
      'camera',
      'maps',
      'music',
      'notes',
    ];
    const targetApp = rule.actionTarget.toLowerCase() as PhoneState['activeApp'];
    if (validApps.includes(targetApp)) {
      next.activeApp = targetApp;
    }
    actionType = 'app_launch';
    summary = `Rule "${rule.name}": Opened ${targetApp}`;
  } else if (rule.actionType === 'toggle_setting') {
    const turnOn = !/off|false|disable/i.test(rule.actionDetail || '');
    const key = rule.actionTarget.toLowerCase();
    if (key === 'wifi') next.wifi = turnOn;
    if (key === 'bluetooth') next.bluetooth = turnOn;
    if (key === 'dnd') next.dnd = turnOn;
    if (key === 'flashlight') next.flashlight = turnOn;
    actionType = 'toggle';
    summary = `Rule "${rule.name}": ${key.toUpperCase()} ${turnOn ? 'ON' : 'OFF'}`;
  } else if (rule.actionType === 'media') {
    const cmd = rule.actionTarget.toLowerCase();
    next.activeApp = 'music';
    next.musicPlaying = !/pause|stop/.test(cmd);
    actionType = 'media';
    summary = `Rule "${rule.name}": ${next.musicPlaying ? 'Music Playing' : 'Music Paused'}`;
  }

  const action: ExecutedPhoneAction = {
    id: `act-rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type: actionType,
    summary,
    detail: `Triggered automatically (${formatRuleConditionLabel(rule)}).`,
    timestamp: nowIso,
  };
  next.recentActions = [action, ...next.recentActions].slice(0, 12);

  return { nextPhoneState: next, action };
}

export function evaluateAlarmRulesForTime(params: {
  alarmTime: string;
  rules: AlarmAutomationRule[];
  phoneState: PhoneState;
}): {
  nextPhoneState: PhoneState;
  matchedRules: AlarmAutomationRule[];
  ruleActions: ExecutedPhoneAction[];
} {
  const { alarmTime, rules, phoneState } = params;
  const matchedRules = rules.filter((r) => doesAlarmMatchRule(alarmTime, r));

  let current = phoneState;
  const ruleActions: ExecutedPhoneAction[] = [];

  for (const rule of matchedRules) {
    const res = applySingleAlarmRule(current, rule);
    current = res.nextPhoneState;
    ruleActions.push(res.action);
  }

  return {
    nextPhoneState: current,
    matchedRules,
    ruleActions,
  };
}
