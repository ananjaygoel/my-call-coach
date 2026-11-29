export const coachLookbackDays = 7;

export const coachBehaviors = {
  nextStep: {
    criterionId: "sales_qualification_7",
    question: "Did the agent agree a specific next step with a date or time?",
    guidance: "Yes if a demo, visit, callback or payment was booked for a specific time.",
    label: "Agree on a specific next step",
    labelHindi: "अगली बातचीत का समय तय करना",
    suggestion: "Before ending the call, ask: Would tomorrow at 11 work for a follow-up?",
    suggestionHindi: "कॉल खत्म करने से पहले पूछें: क्या कल सुबह ग्यारह बजे दोबारा बात कर सकते हैं?",
  },
  discovery: {
    criterionId: "sales_qualification_1",
    question: "Did the agent uncover the customer's main need or problem?",
    guidance: "Yes if the agent asked about the customer's situation and the need was clearly stated.",
    label: "Ask about the customer's main need",
    labelHindi: "ग्राहक की मुख्य ज़रूरत पूछना",
    suggestion: "Before recommending anything, ask: What are you trying to solve right now?",
    suggestionHindi: "कुछ सुझाने से पहले पूछें: अभी आप कौन सी समस्या हल करना चाहते हैं?",
  },
} as const;

export type CoachBehavior = keyof typeof coachBehaviors;

export type EvidenceReference = {
  callId: string;
  callRevision: number;
  evaluationId: string;
  evaluationRevision: number;
  behavior: CoachBehavior;
};

export type CoachEvidence = {
  reference: EvidenceReference;
  callLabel: string;
  quote: string;
  callHref?: string;
  clip?: { src: string; start: number; end: number };
};

export type CoachInput = { utterance: string; previousBehavior?: CoachBehavior; previousEvidence?: EvidenceReference };
export type RecordingReply =
  | { kind: "evidence"; action: "show" | "play"; evidence: CoachEvidence }
  | { kind: "unavailable"; reason: "no-example" | "changed" };

export type CoachReply = RecordingReply
  | { kind: "unsupported" }
  | { kind: "advice"; behavior: CoachBehavior }
  | { kind: "needs-assessment" }
  | { kind: "insufficient"; examined: number; eligible: number; limited: boolean }
  | {
      kind: "assessment";
      behavior: CoachBehavior;
      examined: number;
      eligible: number;
      missed: number;
      humanReviewed: number;
      limited: boolean;
      evidence?: CoachEvidence;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}

function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function parseCoachInput(value: unknown): CoachInput | null {
  if (!isRecord(value) || typeof value.utterance !== "string") return null;
  const utterance = value.utterance.trim();
  if (!utterance || utterance.length > 300) return null;
  const previousBehavior = value.previousBehavior;
  if (previousBehavior !== undefined && previousBehavior !== "nextStep" && previousBehavior !== "discovery") return null;
  const ref = value.previousEvidence;
  if (ref === undefined) return { utterance, previousBehavior };
  if (
    !isRecord(ref) || !validId(ref.callId) || !validId(ref.evaluationId) ||
    !validRevision(ref.callRevision) || !validRevision(ref.evaluationRevision) ||
    (ref.behavior !== "nextStep" && ref.behavior !== "discovery")
  ) return null;
  return {
    utterance,
    previousBehavior,
    previousEvidence: {
      callId: ref.callId,
      callRevision: ref.callRevision,
      evaluationId: ref.evaluationId,
      evaluationRevision: ref.evaluationRevision,
      behavior: ref.behavior,
    },
  };
}
