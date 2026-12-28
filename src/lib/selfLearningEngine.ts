import type {
  ChatMessage,
  EmotionCue,
  LanguageCode,
  LearnedPattern,
  LearningDomain,
} from '../types/hayat';

export const LEARNING_APPLY_THRESHOLD = 0.55;

export function createDefaultLearnedPatterns(): LearnedPattern[] {
  const now = new Date();
  const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000).toISOString();
  const twelveDaysAgo = new Date(now.getTime() - 12 * 24 * 60 * 60 * 1000).toISOString();

  return [
    {
      id: 'lp-routine-morning',
      domain: 'routine',
      learningType: 'implicit',
      key: 'morning_maa_checkin',
      summary: 'Boss checks in with Maa around 08:00 AM and keeps DND ready for morning focus',
      preferredBehavior: 'Proactively confirm 08:00 AM Maa call reminder and keep morning brief calm',
      confidence: 0.84,
      reinforcementCount: 5,
      lastReinforcedAt: oneDayAgo,
      createdAt: twoDaysAgo,
    },
    {
      id: 'lp-vocab-halka-music',
      domain: 'vocabulary',
      learningType: 'implicit',
      key: 'vocab_halka_music',
      summary: 'When Boss says "halka music" or "soft music", they mean Midnight Lo-Fi',
      preferredBehavior: 'Start Lo-Fi playlist at moderate volume without loud interruptions',
      confidence: 0.78,
      reinforcementCount: 4,
      lastReinforcedAt: oneDayAgo,
      createdAt: twoDaysAgo,
    },
    {
      id: 'lp-emotion-70-30',
      domain: 'emotion',
      learningType: 'feedback',
      key: 'care_before_advice',
      summary: 'When stressed or tired, Boss prefers empathetic listening first before solutions',
      preferredBehavior: 'Acknowledge feeling softly first (70%), offer gentle Android comfort second (30%)',
      confidence: 0.91,
      reinforcementCount: 6,
      lastReinforcedAt: now.toISOString(),
      createdAt: twoDaysAgo,
      decayExempt: true,
    },
    {
      id: 'lp-timing-quiet-hours',
      domain: 'timing',
      learningType: 'explicit',
      key: 'night_quiet_window',
      summary: 'Do not disturb with unprompted follow-ups late at night (23:00–06:30)',
      preferredBehavior: 'Hold proactive check-ins during quiet hours unless Boss initiates',
      confidence: 0.94,
      reinforcementCount: 3,
      lastReinforcedAt: oneDayAgo,
      createdAt: twoDaysAgo,
      decayExempt: true,
    },
    {
      id: 'lp-old-habit-decay',
      domain: 'preference',
      learningType: 'implicit',
      key: 'old_alarm_weekend_snooze',
      summary: 'Older 05:30 AM weekend alarm habit (unreinforced for 12 days)',
      preferredBehavior: 'Fading naturally unless Boss reinforces it again',
      confidence: 0.44,
      reinforcementCount: 1,
      lastReinforcedAt: twelveDaysAgo,
      createdAt: twelveDaysAgo,
    },
  ];
}

/**
 * Safety Guard for Self-Learning:
 * Blocks learning sensitive credentials (OTP, PIN, password, CVV) or unhealthy dependency loops.
 */
function isSafeToLearn(text: string): { safe: boolean; reason?: string } {
  const sensitivePattern =
    /(\b\d{4,6}\b.*\b(otp|pin|cvv|password)\b|\b(otp|pin|cvv|password)\b.*\b\d{4,8}\b|bank account|credit card|aadhaar|pan number)/i;
  if (sensitivePattern.test(text)) {
    return { safe: false, reason: 'Skipped learning sensitive credential/OTP data.' };
  }
  const dependencyPattern =
    /(sirf tum|only need you|mat jao|don't leave me|forget my friends|replace family)/i;
  if (dependencyPattern.test(text)) {
    return { safe: false, reason: 'Blocked learning unhealthy attachment pattern.' };
  }
  return { safe: true };
}

export interface LearningObservationResult {
  nextPatterns: LearnedPattern[];
  learnedSummary?: string;
  learningModeUsed?: 'implicit' | 'explicit' | 'feedback';
  safetyBlockedReason?: string;
}

export function observeInteractionForLearning(params: {
  input: string;
  detectedEmotion: EmotionCue;
  language: LanguageCode;
  existingPatterns: LearnedPattern[];
  chatHistory: ChatMessage[];
  selfLearningEnabled?: boolean;
}): LearningObservationResult {
  if (params.selfLearningEnabled === false) {
    return { nextPatterns: params.existingPatterns };
  }

  const trimmed = params.input.trim();
  if (trimmed.length < 4) {
    return { nextPatterns: params.existingPatterns };
  }

  const safety = isSafeToLearn(trimmed);
  if (!safety.safe) {
    return {
      nextPatterns: params.existingPatterns,
      safetyBlockedReason: safety.reason,
    };
  }

  const lower = trimmed.toLowerCase();
  const nowIso = new Date().toISOString();
  let patterns = [...params.existingPatterns];

  // Skip meta-queries about what HAYAT learned or forgetting
  if (/(kya seekha|what have you learned|show learned|bhool jao|forget )/i.test(lower)) {
    return { nextPatterns: patterns };
  }

  // 1. Feedback Learning (Corrections: "Nahi, aise nahi, aise karo", "Mat karo", "Instead...")
  const feedbackMatch = trimmed.match(
    /(?:nahi[\s,]+(?:aise nahi|woh nahi)?|not like that|don'?t do that|galat|mat karo|instead)[\s,:-]*(.+)/i
  );
  if (feedbackMatch) {
    const correctionBody = (feedbackMatch[1] || trimmed).trim();
    const lastAssistant = [...params.chatHistory].reverse().find((m) => m.role === 'assistant');

    // Lower confidence on any recently triggered pattern referenced in last turn
    if (lastAssistant?.text) {
      const assistantLower = lastAssistant.text.toLowerCase();
      patterns = patterns.map((p) => {
        const keywords = p.summary.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
        const touched = keywords.some((kw) => assistantLower.includes(kw));
        if (touched) {
          return {
            ...p,
            confidence: Math.max(0.15, Number((p.confidence - 0.25).toFixed(2))),
            lastReinforcedAt: nowIso,
          };
        }
        return p;
      });
    }

    const existingFbIdx = patterns.findIndex(
      (p) =>
        p.learningType === 'feedback' &&
        p.preferredBehavior.toLowerCase() === correctionBody.toLowerCase()
    );

    if (existingFbIdx >= 0) {
      const target = patterns[existingFbIdx];
      patterns[existingFbIdx] = {
        ...target,
        confidence: Math.min(0.99, Number((target.confidence + 0.1).toFixed(2))),
        reinforcementCount: target.reinforcementCount + 1,
        lastReinforcedAt: nowIso,
      };
    } else {
      const newFb: LearnedPattern = {
        id: `lp-fb-${Date.now()}`,
        domain: /(alarm|dnd|volume|music|call|screen|lock|power)/i.test(lower)
          ? 'routine'
          : 'preference',
        learningType: 'feedback',
        key: `feedback_${Date.now()}`,
        summary: `Boss corrected behavior: "${correctionBody.slice(0, 72)}"`,
        preferredBehavior: correctionBody,
        confidence: 0.88,
        reinforcementCount: 1,
        lastReinforcedAt: nowIso,
        createdAt: nowIso,
      };
      patterns = [newFb, ...patterns];
    }

    return {
      nextPatterns: patterns,
      learnedSummary: `Feedback learned: "${correctionBody.slice(0, 60)}"`,
      learningModeUsed: 'feedback',
    };
  }

  // 2. Explicit Learning ("Seekh lo...", "Always remember...", "Mera rule hai...")
  const explicitMatch = trimmed.match(
    /(?:seekh lo|always do|mera rule hai|yeh yaad rakhna ki|remember my habit)\s*:?\s*(.+)/i
  );
  if (explicitMatch && explicitMatch[1]) {
    const ruleText = explicitMatch[1].trim();
    const domain: LearningDomain = /(raat|subah|night|morning|baje|quiet|disturb)/i.test(ruleText)
      ? 'timing'
      : /(means|matlab|bolu|bulao|call it)/i.test(ruleText)
      ? 'vocabulary'
      : 'preference';
    const created: LearnedPattern = {
      id: `lp-exp-${Date.now()}`,
      domain,
      learningType: 'explicit',
      key: `explicit_${Date.now()}`,
      summary: ruleText.slice(0, 88),
      preferredBehavior: ruleText,
      confidence: 0.92,
      reinforcementCount: 1,
      lastReinforcedAt: nowIso,
      createdAt: nowIso,
      decayExempt: domain === 'timing',
    };
    return {
      nextPatterns: [created, ...patterns],
      learnedSummary: `Explicit rule learned: "${created.summary}"`,
      learningModeUsed: 'explicit',
    };
  }

  // 3. Implicit Vocabulary & Real-Time Slang/Alias Learner ("X matlab Y", "X means Y")
  const vocabMatch = trimmed.match(
    /["']?([a-zA-Z\u0900-\u097F ]{2,20})["']?\s+(?:ka matlab|matlab|means|stands for)\s+(.+)/i
  );
  if (vocabMatch) {
    const term = vocabMatch[1].trim();
    const meaning = vocabMatch[2].trim();
    const key = `vocab_${term.toLowerCase().replace(/\s+/g, '_')}`;
    const idx = patterns.findIndex((p) => p.key === key);
    if (idx >= 0) {
      const existing = patterns[idx];
      patterns[idx] = {
        ...existing,
        summary: `"${term}" means ${meaning}`,
        preferredBehavior: `Interpret "${term}" as ${meaning}`,
        confidence: Math.min(0.99, Number((existing.confidence + 0.15).toFixed(2))),
        reinforcementCount: existing.reinforcementCount + 1,
        lastReinforcedAt: nowIso,
      };
    } else {
      patterns = [
        {
          id: `lp-voc-${Date.now()}`,
          domain: 'vocabulary',
          learningType: 'implicit',
          key,
          summary: `"${term}" means ${meaning}`,
          preferredBehavior: `Interpret "${term}" as ${meaning}`,
          confidence: 0.82,
          reinforcementCount: 1,
          lastReinforcedAt: nowIso,
          createdAt: nowIso,
        },
        ...patterns,
      ];
    }
    return {
      nextPatterns: patterns,
      learnedSummary: `Vocabulary learned: "${term}" -> ${meaning}`,
      learningModeUsed: 'implicit',
    };
  }

  // 4. Implicit Pattern Observation (Recurring routines, emotional timing, music/DND habits)
  const hour = new Date().getHours();
  let observedKey: string | null = null;
  let observedDomain: LearningDomain = 'routine';
  let observedSummary = '';
  let observedBehavior = '';

  if (/(dnd|do not disturb|focus|coding|sprint)/i.test(lower)) {
    observedKey = 'focus_dnd_sprint';
    observedDomain = 'routine';
    observedSummary = `Boss enables DND around ${String(hour).padStart(2, '0')}:00 for focused work`;
    observedBehavior = 'Keep notifications quiet and responses concise during focus sprints';
  } else if (/(music|lo-?fi|gaana|song)/i.test(lower)) {
    observedKey = 'soothing_music_habit';
    observedDomain = 'preference';
    observedSummary = 'Boss unwinds with soft / Lo-Fi audio playback';
    observedBehavior = 'Prefer calm Lo-Fi playback when soothing music is requested';
  } else if (params.detectedEmotion === 'Tired' || /(thak|stress|heavy|tension)/i.test(lower)) {
    observedKey = hour >= 20 || hour < 6 ? 'late_evening_fatigue' : 'daytime_stress_pattern';
    observedDomain = 'emotion';
    observedSummary =
      hour >= 20 || hour < 6
        ? 'Boss often feels tired late at night after heavy work'
        : 'Boss appreciates gentle 70/30 breathing space when daytime stress rises';
    observedBehavior = 'Respond slower, validate fatigue softly first, offer DND & dimmed display';
  }

  if (observedKey) {
    const idx = patterns.findIndex((p) => p.key === observedKey);
    if (idx >= 0) {
      const existing = patterns[idx];
      patterns[idx] = {
        ...existing,
        confidence: Math.min(0.99, Number((existing.confidence + 0.08).toFixed(2))),
        reinforcementCount: existing.reinforcementCount + 1,
        lastReinforcedAt: nowIso,
      };
      return {
        nextPatterns: patterns,
        learnedSummary: `Reinforced pattern: ${existing.summary}`,
        learningModeUsed: 'implicit',
      };
    } else {
      const created: LearnedPattern = {
        id: `lp-imp-${Date.now()}`,
        domain: observedDomain,
        learningType: 'implicit',
        key: observedKey,
        summary: observedSummary,
        preferredBehavior: observedBehavior,
        confidence: 0.52,
        reinforcementCount: 1,
        lastReinforcedAt: nowIso,
        createdAt: nowIso,
      };
      return {
        nextPatterns: [created, ...patterns],
        learnedSummary: `Observed new pattern: ${observedSummary}`,
        learningModeUsed: 'implicit',
      };
    }
  }

  return { nextPatterns: patterns };
}

/**
 * Memory Decay + Nightly Pattern Miner:
 * Old unreinforced implicit traits gradually decay so irrelevant habits fade naturally.
 */
export function runPatternDecayAndMining(patterns: LearnedPattern[]): {
  updated: LearnedPattern[];
  decayedCount: number;
  prunedCount: number;
} {
  const nowMs = Date.now();
  let decayedCount = 0;
  let prunedCount = 0;

  const updated: LearnedPattern[] = [];
  for (const p of patterns) {
    if (p.decayExempt || p.learningType === 'explicit') {
      updated.push(p);
      continue;
    }

    const daysSinceReinforced = Math.max(
      0,
      (nowMs - new Date(p.lastReinforcedAt).getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceReinforced >= 5) {
      const decayPenalty = Math.min(0.35, Math.floor(daysSinceReinforced / 5) * 0.06);
      const nextConf = Number((p.confidence - decayPenalty).toFixed(2));
      if (nextConf < 0.2) {
        prunedCount++;
        continue;
      }
      if (nextConf < p.confidence) decayedCount++;
      updated.push({ ...p, confidence: nextConf });
    } else {
      updated.push(p);
    }
  }

  return { updated, decayedCount, prunedCount };
}

export function isWithinQuietHours(
  quietStart = '23:00',
  quietEnd = '06:30',
  now: Date = new Date()
): boolean {
  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10) || 0);
    return h * 60 + m;
  };
  const current = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(quietStart);
  const end = toMinutes(quietEnd);
  if (start <= end) {
    return current >= start && current < end;
  }
  return current >= start || current < end;
}

export function getActiveLearnedPatterns(patterns: LearnedPattern[] = []): LearnedPattern[] {
  return [...patterns]
    .filter((p) => p.confidence >= LEARNING_APPLY_THRESHOLD)
    .sort((a, b) => b.confidence - a.confidence);
}

export function buildKotlinSelfLearningModules(): string {
  return `// ============================================================================
// NEON AI Build Kit — Self-Learning Engine (Implicit, Explicit, Feedback & Decay)
// ============================================================================
package ai.neon.hayat.learning

import android.content.Context
import androidx.room.*
import androidx.work.*
import kotlinx.coroutines.flow.Flow
import java.util.concurrent.TimeUnit

@Entity(tableName = "learned_patterns")
data class LearnedPatternEntity(
    @PrimaryKey val key: String,
    val domain: String,            // routine, vocabulary, emotion, timing, preference
    val learningType: String,      // implicit, explicit, feedback
    val summary: String,
    val preferredBehavior: String,
    val confidence: Float,         // 0.0f .. 1.0f (>= 0.55f applied live in prompt)
    val reinforcementCount: Int = 1,
    val lastReinforcedEpochMs: Long = System.currentTimeMillis(),
    val decayExempt: Boolean = false
)

@Dao
interface SelfLearningDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPattern(pattern: LearnedPatternEntity)

    @Query("SELECT * FROM learned_patterns WHERE confidence >= 0.55 ORDER BY confidence DESC LIMIT 12")
    suspend fun getActivePromptTraits(): List<LearnedPatternEntity>

    @Query("SELECT * FROM learned_patterns ORDER BY confidence DESC")
    fun observeAllLearnedTraits(): Flow<List<LearnedPatternEntity>>

    @Query("DELETE FROM learned_patterns WHERE key = :key")
    suspend fun forgetTrait(key: String)
}

object SelfLearningSafetyFilter {
    private val secretRegex = Regex("(otp|pin|cvv|password|aadhaar|pan)", RegexOption.IGNORE_CASE)
    private val dependencyRegex = Regex("(sirf tum|mat jao|don't leave me|only need you)", RegexOption.IGNORE_CASE)

    fun canLearn(text: String): Boolean =
        !secretRegex.containsMatchIn(text) && !dependencyRegex.containsMatchIn(text)
}

object FeedbackConfidenceEngine {
    suspend fun applyFeedbackCorrection(
        dao: SelfLearningDao,
        wrongKey: String?,
        correctedRule: String
    ) {
        if (!SelfLearningSafetyFilter.canLearn(correctedRule)) return
        // Lower confidence on incorrect habit immediately
        wrongKey?.let { key ->
            dao.getActivePromptTraits().find { it.key == key }?.let { old ->
                dao.upsertPattern(old.copy(confidence = (old.confidence - 0.25f).coerceAtLeast(0.15f)))
            }
        }
        // Record corrected preference at high confidence (0.88f)
        dao.upsertPattern(
            LearnedPatternEntity(
                key = "fb_\${System.currentTimeMillis()}",
                domain = "preference",
                learningType = "feedback",
                summary = "Corrected preference: \$correctedRule",
                preferredBehavior = correctedRule,
                confidence = 0.88f
            )
        )
    }
}

class NightlyPatternMinerWorker(
    appContext: Context,
    params: WorkerParameters,
    private val dao: SelfLearningDao
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val nowMs = System.currentTimeMillis()
        val traits = dao.getActivePromptTraits()
        traits.forEach { trait ->
            if (!trait.decayExempt && trait.learningType == "implicit") {
                val daysIdle = TimeUnit.MILLISECONDS.toDays(nowMs - trait.lastReinforcedEpochMs)
                if (daysIdle >= 7L) {
                    val decayed = (trait.confidence - 0.08f)
                    if (decayed < 0.20f) {
                        dao.forgetTrait(trait.key)
                    } else {
                        dao.upsertPattern(trait.copy(confidence = decayed))
                    }
                }
            }
        }
        return Result.success()
    }
}`;
}
