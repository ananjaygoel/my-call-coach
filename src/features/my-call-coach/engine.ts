import { coachBehaviorKeys, coachBehaviors, coachLookbackDays, type CoachBehavior, type CoachEvidence, type CoachInput, type CoachReply, type EvidenceReference } from "./contract";
import { interpretUtterance } from "./interpret";

export const coachCallLimit = 50;
const evidenceSearchLimit = 8;
const minimumScoredCalls = 3;

type CoachEvaluation = {
  id: string;
  revision: number;
  criteria: unknown;
  answers: unknown;
  status: string;
  heldForReview: boolean;
  disputes: { criterionIds: string[] }[];
};

export type ScoredCoachCall = {
  id: string;
  revision: number;
  evaluations: CoachEvaluation[];
};

export type CoachEvidenceCall = ScoredCoachCall & {
  title: string | null;
  transcript: string;
  turns: unknown;
  durationSeconds: number | null;
  callHref?: string;
  clipSrc?: string;
};

export type CoachSource = {
  recentCalls(start: Date, end: Date): Promise<ScoredCoachCall[]>;
  evidenceCalls(ids: string[], start: Date, end: Date): Promise<CoachEvidenceCall[]>;
};

type Decision = {
  reference: EvidenceReference;
  outcome: "yes" | "no";
  reviewed: boolean;
  quote?: string;
};

type DecisionCandidate = {
  evaluation: CoachEvaluation;
  answer: Record<string, unknown>;
  outcome: "yes" | "no";
};

function objectRows(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" && !Array.isArray(item)));
}

function authoritativeDecision(call: ScoredCoachCall, behavior: CoachBehavior): Decision | undefined {
  const rule = coachBehaviors[behavior];
  const candidates: DecisionCandidate[] = [];

  for (const evaluation of call.evaluations) {
    const criterion = objectRows(evaluation.criteria).find((row) =>
      row.id === rule.criterionId && row.question === rule.question && row.guidance === rule.guidance && row.type === "yes_no",
    );
    if (!criterion) continue;
    if (evaluation.disputes.some((dispute) => !dispute.criterionIds.length || dispute.criterionIds.includes(rule.criterionId))) return;
    if (evaluation.heldForReview || !["AI", "REVIEWED"].includes(evaluation.status)) continue;

    const answers = objectRows(evaluation.answers).filter((row) => row.criterionId === rule.criterionId);
    if (answers.length !== 1) continue;
    const answer = answers[0];
    const outcome = answer.answer;
    if (outcome !== "yes" && outcome !== "no") continue;
    const [secondOpinion] = objectRows([answer.check]);
    if (evaluation.status === "AI" && (answer.unanswered === true || secondOpinion?.agreed === false)) continue;
    candidates.push({ evaluation, answer, outcome });
  }

  const reviewed = candidates.filter(({ evaluation }) => evaluation.status === "REVIEWED");
  const eligible = reviewed.length ? reviewed : candidates;
  const [first] = eligible;
  if (!first || eligible.some(({ outcome }) => outcome !== first.outcome)) return;

  const citation = eligible.find(({ answer }) =>
    typeof answer.evidence === "string" && answer.evidence.trim() && !answer.changedAt && !answer.aiAnswer,
  );
  const chosen = citation ?? first;
  return {
    reference: {
      callId: call.id,
      callRevision: call.revision,
      evaluationId: chosen.evaluation.id,
      evaluationRevision: chosen.evaluation.revision,
      behavior,
    },
    outcome: chosen.outcome,
    reviewed: reviewed.length > 0,
    quote: typeof citation?.answer.evidence === "string" ? citation.answer.evidence.trim().slice(0, 400) : undefined,
  };
}

function sameReference(first: EvidenceReference, second: EvidenceReference): boolean {
  return first.callId === second.callId && first.callRevision === second.callRevision &&
    first.evaluationId === second.evaluationId && first.evaluationRevision === second.evaluationRevision &&
    first.behavior === second.behavior;
}

function normalizedWords(value: string): string {
  return value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
}

function evidenceFor(call: CoachEvidenceCall, reference: EvidenceReference): CoachEvidence | undefined {
  const decision = authoritativeDecision(call, reference.behavior);
  if (!decision?.quote || !sameReference(decision.reference, reference)) return;
  const quote = decision.quote;
  const normalized = normalizedWords(quote);
  if (normalized.length < 6) return;

  // A replay needs one contiguous match. The existing scorecard can store
  // separate fragments, which are useful in a review but cannot locate a clip.
  const containsQuote = (text: string) => ` ${normalizedWords(text)} `.includes(` ${normalized} `);
  if (!containsQuote(call.transcript)) return;
  const matchingTurns = objectRows(call.turns).filter(({ text }) => typeof text === "string" && containsQuote(text));
  const [turn] = matchingTurns;
  const evidence: CoachEvidence = { reference, callLabel: call.title || "Call recording", quote, callHref: call.callHref };
  if (call.clipSrc && matchingTurns.length === 1 && typeof turn.start === "number" && typeof turn.end === "number" &&
      Number.isFinite(turn.start) && Number.isFinite(turn.end) && turn.start >= 0 && turn.end > turn.start &&
      call.durationSeconds !== null && turn.end <= call.durationSeconds) {
    evidence.clip = { src: call.clipSrc, start: turn.start, end: turn.end };
  }
  return evidence;
}

function scoreBehavior(calls: ScoredCoachCall[], behavior: CoachBehavior) {
  const decisions = calls.flatMap((call) => authoritativeDecision(call, behavior) ?? []);
  const misses = decisions.filter(({ outcome }) => outcome === "no");
  return { behavior, decisions, misses };
}

export async function answerCoach(source: CoachSource, input: CoachInput, now = new Date()): Promise<CoachReply> {
  const start = new Date(now.getTime() - coachLookbackDays * 86_400_000);
  const intent = interpretUtterance(input.utterance);
  if (intent === "unsupported") return { kind: "unsupported" };
  if (intent === "advice") {
    const behavior = input.previousBehavior;
    return behavior ? { kind: "advice", behavior } : { kind: "needs-assessment" };
  }
  if (intent === "playExample" || intent === "showExample") {
    const ref = input.previousEvidence;
    if (!ref) return { kind: "unavailable", reason: "no-example" };
    const [call] = await source.evidenceCalls([ref.callId], start, now);
    const evidence = call && evidenceFor(call, ref);
    return evidence
      ? { kind: "evidence", action: intent === "playExample" ? "play" : "show", evidence }
      : { kind: "unavailable", reason: "changed" };
  }

  const recent = await source.recentCalls(start, now);
  const limited = recent.length > coachCallLimit;
  const calls = recent.slice(0, coachCallLimit);
  const broad = intent === "improve" || intent === "strength" || intent === "overview";
  const scores = (broad ? coachBehaviorKeys : [intent]).map((behavior) => scoreBehavior(calls, behavior));
  const sufficient = scores.filter(({ decisions }) => decisions.length >= minimumScoredCalls);
  // Worst miss rate first; with equal rates, the finding backed by more calls.
  // Array.sort is stable, so remaining ties keep the scorecard's order.
  sufficient.sort((left, right) =>
    right.misses.length / right.decisions.length - left.misses.length / left.decisions.length ||
    right.decisions.length - left.decisions.length,
  );
  if (!sufficient.length) {
    return { kind: "insufficient", examined: calls.length, eligible: Math.max(...scores.map(({ decisions }) => decisions.length)), limited };
  }
  if (intent === "overview") {
    return {
      kind: "overview",
      examined: calls.length,
      limited,
      rows: sufficient.map(({ behavior, decisions, misses }) => ({ behavior, eligible: decisions.length, missed: misses.length })),
    };
  }

  const focus = intent === "strength" ? "strength" : "improve";
  // The strongest area is the lowest miss rate; among equals, the one seen most.
  const selected = focus === "strength"
    ? [...sufficient].sort((left, right) =>
      left.misses.length / left.decisions.length - right.misses.length / right.decisions.length ||
      right.decisions.length - left.decisions.length)[0]
    : sufficient[0];
  const { behavior, decisions, misses } = selected;
  const passes = decisions.filter(({ outcome }) => outcome === "yes");
  const examples = focus === "strength" ? passes : misses.length ? misses : decisions;
  const candidates = examples.filter(({ quote }) => quote).slice(0, evidenceSearchLimit);
  const evidenceCalls = candidates.length
    ? await source.evidenceCalls(candidates.map(({ reference }) => reference.callId), start, now)
    : [];
  const callsById = new Map(evidenceCalls.map((call) => [call.id, call]));
  let evidence: CoachEvidence | undefined;
  for (const candidate of candidates) {
    const call = callsById.get(candidate.reference.callId);
    const example = call && evidenceFor(call, candidate.reference);
    if (!example) continue;
    evidence ??= example;
    if (example.clip) {
      evidence = example;
      break;
    }
  }

  return {
    kind: "assessment",
    focus,
    behavior,
    examined: calls.length,
    eligible: decisions.length,
    missed: misses.length,
    humanReviewed: decisions.filter(({ reviewed }) => reviewed).length,
    limited,
    evidence,
  };
}
