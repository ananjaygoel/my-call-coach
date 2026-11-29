import { coachBehaviors, type CoachBehavior } from "../../src/features/my-call-coach/contract";
import type { CoachEvidenceCall, CoachSource } from "../../src/features/my-call-coach/engine";

const examples = [
  { title: "Quote for copier paper", next: false, discovered: true, close: "ठीक है, मैं आपको कोटेशन भेज दूँगी। फिर बात करेंगे।", need: "आपको हर महीने कितने रीम पेपर चाहिए?", audio: true },
  { title: "Stock check for box files", next: true, discovered: true, close: "मैं शुक्रवार सुबह दस बजे आपको फोन करूंगी।", need: "आपको तीन इंच की बॉक्स फाइल चाहिए, सही है?" },
  { title: "Monthly pens order", next: false, discovered: true, close: "मैं रेट भेज दूँगी। फिर बात करते हैं।", need: "कितने लोगों के लिए पेन चाहिए?" },
  { title: "Quote for desk organizers", next: true, discovered: false, close: "हम कल दोपहर दो बजे कैटलॉग पर बात कर सकते हैं।", need: "मेरे पास दो मॉडल हैं।" },
  { title: "Notebook reorder", next: true, discovered: true, close: "मैं सोमवार ग्यारह बजे ऑर्डर कन्फर्म करूँगी।", need: "पिछली बार वाली लाइन वाली नोटबुक चाहिए?" },
  { title: "Delivery of printer labels", next: false, discovered: true, close: "मैं ट्रांसपोर्ट से पूछ कर बताऊँगी।", need: "इस बार वेयरहाउस में कितने रोल चाहिए?" },
  { title: "Invoice folders in bulk", next: true, discovered: false, close: "मैं गुरुवार को तीन बजे सैंपल लेकर आऊंगी।", need: "हमारी नई फाइल देख लीजिए।" },
  { title: "Enquiry about whiteboards", next: true, discovered: true, close: "मैं कल चार बजे नाप कन्फर्म करने फोन करूँगी।", need: "आपको कक्षा के लिए छह फुट का बोर्ड चाहिए?" },
] as const;

const criteria = Object.values(coachBehaviors).map(({ criterionId, question, guidance }) => ({ id: criterionId, question, guidance, type: "yes_no" }));
const customerClose = "Okay, please send it. Thank you.";

function makeSample(call: typeof examples[number], index: number): CoachEvidenceCall {
  const id = `sample-${index + 1}`;
  const scoredAnswer = (behavior: CoachBehavior, passed: boolean, evidence: string) => ({
    criterionId: coachBehaviors[behavior].criterionId,
    answer: passed ? "yes" : "no",
    evidence,
  });
  const audio = "audio" in call && call.audio;
  return {
    id,
    revision: 0,
    title: call.title,
    transcript: [call.need, call.close, ...(audio ? [customerClose] : [])].join("\n"),
    turns: [
      { speaker: "agent", text: call.need },
      { speaker: "agent", text: call.close, ...(audio ? { start: 0, end: 4.14 } : {}) },
      ...(audio ? [{ speaker: "customer", text: customerClose, start: 4.14, end: 5.42 }] : []),
    ],
    durationSeconds: audio ? 5.45 : null,
    clipSrc: audio ? "/clips/quote-for-paper.mp3" : undefined,
    evaluations: [{
      id: `evaluation-${index + 1}`,
      revision: 0,
      criteria,
      answers: [
        scoredAnswer("nextStep", call.next, call.close),
        scoredAnswer("discovery", call.discovered, call.need),
      ],
      status: index % 2 === 0 ? "REVIEWED" : "AI",
      heldForReview: false,
      disputes: [],
    }],
  };
}

const stagedCalls = examples.map(makeSample);

export function sampleSource(now: Date): CoachSource {
  const demoCalls = stagedCalls.map((call, index) => ({
    call,
    when: now.getTime() - (index + 1) * 18 * 60 * 60 * 1000,
  }));
  const within = (start: Date, end: Date) => demoCalls
    .filter(({ when }) => when >= start.getTime() && when < end.getTime())
    .map(({ call }) => call);
  return {
    recentCalls: async (start, end) => within(start, end),
    evidenceCalls: async (ids, start, end) => within(start, end).filter((call) => ids.includes(call.id)),
  };
}
