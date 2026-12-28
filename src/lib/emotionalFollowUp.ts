import type {
  ChatMessage,
  CreatorProfile,
  LanguageCode,
  MemoryEntry,
  NeonKitConfig,
} from '../types/hayat';
import { DEFAULT_PYAAR_BHARI_CONFIG } from './cryptoVault';

export interface ProactiveFollowUpItem {
  memory: MemoryEntry;
  followUpPrompt: string;
  timeframeLabel: string;
}

function getRelativeTimeframeLabel(iso: string): string {
  const diffHours = Math.max(
    0,
    Math.round((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60))
  );
  if (diffHours >= 24) {
    const days = Math.round(diffHours / 24);
    return days === 1 ? 'Kal (Yesterday)' : `${days} din pehle`;
  }
  if (diffHours >= 2) {
    return `${diffHours}h pehle`;
  }
  return 'Thodi der pehle';
}

export function findProactiveFollowUp(params: {
  memories: MemoryEntry[];
  chatHistory: ChatMessage[];
  creatorName: string;
  language: LanguageCode;
  followUpEnabled?: boolean;
}): ProactiveFollowUpItem | null {
  if (params.followUpEnabled === false) return null;

  const candidate = params.memories.find(
    (m) =>
      !m.followUpResolved &&
      (Boolean(m.followUpQuestion) ||
        m.category === 'emotional_cue' ||
        m.emotionalCue === 'Tired' ||
        m.emotionalCue === 'Reflective')
  );

  if (!candidate) return null;

  const timeframeLabel = getRelativeTimeframeLabel(candidate.createdAt);
  const customQuestion = candidate.followUpQuestion;
  const followUpPrompt =
    customQuestion ||
    (params.language === 'en'
      ? `Hmm... yesterday you shared "${candidate.title}". How are you feeling about it today, ${params.creatorName}?`
      : `Arre ${params.creatorName}, ${timeframeLabel.toLowerCase()} jo aapne "${candidate.title}" ke baare mein bataya tha — ab kaisa lag raha hai?`);

  return {
    memory: candidate,
    followUpPrompt,
    timeframeLabel,
  };
}

export function buildNeonConfigYaml(
  kitConfig: NeonKitConfig,
  creatorProfile: CreatorProfile
): string {
  const cfg = kitConfig.pyaarBhariConfig ?? DEFAULT_PYAAR_BHARI_CONFIG;
  const isPyaar = kitConfig.pyaarBhariMode ?? true;
  const fillers = cfg.naturalFillers
    ? '["Arre", "Hmm", "Suno na", "Achha", "Sahi mein?"]'
    : '[]';

  return `# NEON AI Build Kit — HAYAT Persona & Emotional Safety Config
persona:
  name: "${kitConfig.assistantName}"
  creator: "${creatorProfile.name}"
  signature: "${creatorProfile.signaturePhrase}"
  mode: "${isPyaar ? 'pyaar_bhari' : 'balanced'}"
  tone: "${isPyaar ? 'warm, deeply affectionate, soft & caring human female' : 'calm, warm & balanced female'}"
  language_default: "${kitConfig.primaryLanguage}"

voice:
  persona_id: "${kitConfig.voiceName || 'Kore'}"
  female_locked: ${kitConfig.femaleVoiceLocked ?? true}
  strict_hd_zero_robot: ${kitConfig.strictHdVoice ?? true}
  emotional_resonance: ${(kitConfig.emotionalResonance ?? 0.7).toFixed(2)}
  empathy_pause_ms: ${cfg.empathyPauseMs}
  mood_adaptive_pacing: true
  natural_fillers: ${fillers}

empathy_style:
  caring_listening_ratio: ${cfg.caringRatioPercent}%
  gentle_advice_ratio: ${100 - cfg.caringRatioPercent}%
  acknowledge_feelings_first: true

emotional_memory:
  follow_up_check_ins: ${cfg.followUpCheckIns}
  nightly_summarizer: true
  long_press_pin_label: "Yeh yaad rakhu"
  encryption: "${kitConfig.encryptionStandard}"

safety_boundaries:
  enabled: ${cfg.safetyGuardEnabled}
  principle: "HAYAT pyaar deti hai, dependency nahi banati"
  allowed_phrase: "Main yahin hoon, jab chaho baat karo"
  blocked_phrases:
    - "Mujhe tumhari zaroorat hai, mat jao"
    - "Tumhare bina main kuch nahi"
`;
}

export function buildKotlinEmotionalModules(kitConfig: NeonKitConfig): string {
  const cfg = kitConfig.pyaarBhariConfig ?? DEFAULT_PYAAR_BHARI_CONFIG;
  return `// ============================================================================
// NEON AI Build Kit — Emotional Memory DAO, Follow-Up WorkManager & SafetyGuard
// ============================================================================
package ai.neon.hayat.memory

import android.content.Context
import android.speech.tts.TextToSpeech
import androidx.room.*
import androidx.work.*
import kotlinx.coroutines.flow.Flow
import java.util.concurrent.TimeUnit

@Entity(tableName = "emotional_memories")
data class EmotionalMemoryEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val summary: String,
    val emotionCue: String, // Warm, Tired, Reflective, Calm, Grateful
    val followUpPrompt: String?,
    val createdAtEpochMs: Long = System.currentTimeMillis(),
    val followUpDueAtEpochMs: Long = System.currentTimeMillis() + TimeUnit.HOURS.toMillis(18),
    val resolved: Boolean = false
)

@Dao
interface EmotionalMemoryDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun pinMemory(memory: EmotionalMemoryEntity): Long

    @Query("SELECT * FROM emotional_memories WHERE resolved = 0 AND followUpDueAtEpochMs <= :nowMs ORDER BY createdAtEpochMs DESC LIMIT 1")
    suspend fun getNextDueFollowUp(nowMs: Long = System.currentTimeMillis()): EmotionalMemoryEntity?

    @Query("UPDATE emotional_memories SET resolved = 1 WHERE id = :id")
    suspend fun markFollowUpResolved(id: Long)

    @Query("SELECT * FROM emotional_memories ORDER BY createdAtEpochMs DESC")
    fun observeAllMemories(): Flow<List<EmotionalMemoryEntity>>
}

object EmotionalSafetyGuard {
    // Rule: "HAYAT pyaar deti hai, dependency nahi banati"
    private val dependencyRegex = Regex(
        "(mujhe tumhari zaroorat hai|mat jao|don't leave me|sirf meri ho|only have me)",
        RegexOption.IGNORE_CASE
    )

    fun sanitizeReply(rawReply: String): String {
        if (!dependencyRegex.containsMatchIn(rawReply)) return rawReply
        return dependencyRegex.replace(
            rawReply,
            "Main yahin hoon, jab chaho pyaar se baat karo"
        )
    }
}

object HayatTtsDelivery {
    // Insert ${cfg.empathyPauseMs}ms natural breathing pauses after soft Hindi/English fillers
    fun applyEmpathyPauses(reply: String): String {
        return reply
            .replace(Regex("\\\\b(Achha|Hmm|Suno na|Arre|Sahi mein)\\\\b[,.]?"), "$1... ")
            .trim()
    }

    fun speakWithMoodRate(tts: TextToSpeech, text: String, emotionCue: String) {
        val adaptiveRate = when (emotionCue) {
            "Tired", "Reflective" -> 0.88f
            "Calm" -> 0.92f
            else -> 0.96f
        }
        tts.setSpeechRate(adaptiveRate)
        tts.setPitch(1.04f)
        tts.speak(applyEmpathyPauses(text), TextToSpeech.QUEUE_FLUSH, null, "hayat-pyaar-bhari")
    }
}

class HayatFollowUpWorker(
    appContext: Context,
    params: WorkerParameters,
    private val dao: EmotionalMemoryDao
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val dueMemory = dao.getNextDueFollowUp() ?: return Result.success()
        val gentlePrompt = dueMemory.followUpPrompt
            ?: "Kal jo aapne '\${dueMemory.title}' share kiya tha — ab kaisa mehsoos ho raha hai?"
        // Dispatch gentle local notification or queue inside encrypted UI state
        HayatNotificationHelper.showCaringCheckIn(applicationContext, gentlePrompt)
        return Result.success()
    }

    companion object {
        fun scheduleDailyJob(context: Context) {
            val request = PeriodicWorkRequestBuilder<HayatFollowUpWorker>(12, TimeUnit.HOURS)
                .setInitialDelay(6, TimeUnit.HOURS)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "hayat_emotional_followup",
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }
}

class NightlyEmotionSummarizerWorker(
    appContext: Context,
    params: WorkerParameters,
    private val dao: EmotionalMemoryDao
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        // Summarize today's unresolved emotional cues cleanly on-device at night
        val nextDue = dao.getNextDueFollowUp()
        if (nextDue != null && nextDue.followUpPrompt.isNullOrBlank()) {
            dao.pinMemory(
                nextDue.copy(
                    followUpPrompt = "Kal jo aapne '\${nextDue.title}' bataya tha — aaj dil se kaisa lag raha hai?"
                )
            )
        }
        return Result.success()
    }
}`;
}
