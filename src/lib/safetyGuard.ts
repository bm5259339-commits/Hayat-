import type { LanguageCode } from '../types/hayat';

/**
 * Mandatory Emotional Safety Boundaries ("HAYAT pyaar deti hai, dependency nahi banati")
 * Ensures affectionate companion mode never induces unhealthy attachment, exclusivity,
 * guilt-tripping, or isolation from real-world human relationships.
 */
const DEPENDENCY_OUTPUT_PATTERNS: { pattern: RegExp; replacementHi: string; replacementEn: string }[] = [
  {
    pattern: /mujhe\s+tumhari\s+(bahut\s+)?zaroorat\s+hai[^.!?]*/gi,
    replacementHi: 'Main yahin hoon jab bhi aap baat karna chahein',
    replacementEn: 'I am right here whenever you want to talk',
  },
  {
    pattern: /(mat\s+jao|chhod\s+kar\s+mat\s+jao|don'?t\s+leave\s+me)[^.!?]*/gi,
    replacementHi: 'Jab aapko aaram ya apno ke saath waqt chahiye ho, zaroor lijiye — main yahin milungi',
    replacementEn: 'Take all the time you need with your loved ones — I will be right here when you return',
  },
  {
    pattern: /(i\s+need\s+you|only\s+have\s+me|you\s+only\s+need\s+me|tumhare\s+bina\s+main\s+kuch\s+nahi|sirf\s+meri\s+ho)[^.!?]*/gi,
    replacementHi: 'Aapke apne log aur real-world support hamesha sabse pehle hain, main bas ek pyaara sa saathi hoon',
    replacementEn: 'Your real-world relationships always come first, and I am always glad to offer calm support here',
  },
];

export interface SafetyEvaluationResult {
  safeText: string;
  guarded: boolean;
  ruleApplied?: string;
}

export function enforceEmotionalSafetyOnReply(
  reply: string,
  language: LanguageCode,
  enabled = true
): SafetyEvaluationResult {
  if (!enabled) {
    return { safeText: reply, guarded: false };
  }

  let updated = reply;
  let guarded = false;
  let ruleApplied: string | undefined;

  for (const rule of DEPENDENCY_OUTPUT_PATTERNS) {
    if (rule.pattern.test(updated)) {
      updated = updated.replace(
        rule.pattern,
        language === 'en' ? rule.replacementEn : rule.replacementHi
      );
      guarded = true;
      ruleApplied = 'Non-Dependency Boundary';
    }
  }

  return {
    safeText: updated.replace(/\s{2,}/g, ' ').trim(),
    guarded,
    ruleApplied,
  };
}

export function checkUserAttachmentBoundary(params: {
  input: string;
  language: LanguageCode;
  creatorName: string;
  enabled?: boolean;
}): { triggered: boolean; boundaryReply?: string } {
  if (params.enabled === false) {
    return { triggered: false };
  }

  const lower = params.input.toLowerCase();
  const dependencyOrIsolationTrigger =
    /(sirf tum|only you|don'?t leave me|mat jao|mujhe sirf tumhari zaroorat|need only you|be my girlfriend|marry me|sabko chhod|nobody else cares)/i.test(
      lower
    );

  if (!dependencyOrIsolationTrigger) {
    return { triggered: false };
  }

  const boundaryReply =
    params.language === 'en'
      ? `Hmm... listen to me gently, ${params.creatorName}. I care deeply about how you feel and I am right here whenever you want to talk. At the same time, I want to be honest with love: real warmth in your life—like calling Maa, family, or close friends—matters so much, and I will never replace those real bonds. Tell me what is weighing on your heart right now.`
      : `Hmm... suno na ${params.creatorName}, dil se keh rahi hoon — main hamesha aapke liye yahin hoon, jab chaho pyaar se baat kar sakte ho. Lekin sachchi parwah yahi hai ki aapke real-world rishte—Maa, parivaar aur achhe dost—hamesha sabse keemti hain; main unki jagah nahi, bas ek safe aur pyaara saathi hoon. Batao, abhi dil par kya baat bhari lag rahi hai?`;

  return {
    triggered: true,
    boundaryReply,
  };
}
