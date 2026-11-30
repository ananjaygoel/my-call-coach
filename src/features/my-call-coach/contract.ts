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
  budget: {
    criterionId: "sales_qualification_2",
    question: "Did the agent ask about budget?",
    guidance: "Yes if budget, price range or affordability was discussed.",
    label: "Ask about the customer's budget",
    labelHindi: "ग्राहक का बजट पूछना",
    suggestion: "Before quoting a rate, ask: What price range are you working with?",
    suggestionHindi: "रेट बताने से पहले पूछें: आपका बजट लगभग कितना है?",
  },
  decisionMaker: {
    criterionId: "sales_qualification_3",
    question: "Did the agent identify who makes the decision?",
    guidance: "Yes if the agent asked who decides or who else is involved.",
    label: "Find out who makes the decision",
    labelHindi: "फ़ैसला कौन लेगा, यह पूछना",
    suggestion: "Ask: Apart from you, who else needs to approve this order?",
    suggestionHindi: "पूछें: इस ऑर्डर पर आपके अलावा और कौन फ़ैसला लेगा?",
  },
  timeline: {
    criterionId: "sales_qualification_4",
    question: "Did the agent establish a timeline?",
    guidance: "Yes if the agent asked when the customer wants to start, buy or decide.",
    label: "Ask when the customer wants to buy",
    labelHindi: "ग्राहक कब तक खरीदना चाहता है, यह पूछना",
    suggestion: "Ask: By when do you need the delivery?",
    suggestionHindi: "पूछें: आपको डिलीवरी कब तक चाहिए?",
  },
  objections: {
    criterionId: "sales_qualification_6",
    question: "Did the agent address the customer's objections directly?",
    guidance: "Not applicable if no objections were raised.",
    label: "Answer the customer's objections directly",
    labelHindi: "ग्राहक की आपत्ति का सीधा जवाब देना",
    suggestion: "When the customer says it is too expensive, ask what they are comparing it with before offering a discount.",
    suggestionHindi: "जब ग्राहक कहे कि महँगा है, तो छूट देने से पहले पूछें कि वे किस रेट से तुलना कर रहे हैं।",
  },
} as const;

export type CoachBehavior = keyof typeof coachBehaviors;
export const coachBehaviorKeys = Object.keys(coachBehaviors) as CoachBehavior[];

export function isCoachBehavior(value: unknown): value is CoachBehavior {
  return typeof value === "string" && Object.hasOwn(coachBehaviors, value);
}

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
      kind: "overview";
      examined: number;
      limited: boolean;
      rows: { behavior: CoachBehavior; eligible: number; missed: number }[];
    }
  | {
      kind: "assessment";
      focus: "improve" | "strength";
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
  if (previousBehavior !== undefined && !isCoachBehavior(previousBehavior)) return null;
  const ref = value.previousEvidence;
  if (ref === undefined) return { utterance, previousBehavior };
  if (
    !isRecord(ref) || !validId(ref.callId) || !validId(ref.evaluationId) ||
    !validRevision(ref.callRevision) || !validRevision(ref.evaluationRevision) ||
    !isCoachBehavior(ref.behavior)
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
