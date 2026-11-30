import { coachBehaviors, type CoachBehavior } from "../../src/features/my-call-coach/contract";
import type { CoachEvidenceCall, CoachSource } from "../../src/features/my-call-coach/engine";

type Scored = readonly [passed: boolean, line: string];
type Example = {
  title: string;
  next: boolean;
  discovered: boolean;
  close: string;
  need: string;
  budget: Scored;
  decider: Scored;
  timeline: Scored;
  objection?: Scored;
  audio?: true;
};

// Fictional agent lines. Each call is scored on the six yes/no checks from
// Convo's sales scorecard; objections are "not applicable" when none came up.
const examples: Example[] = [
  { title: "Quote for copier paper", next: false, discovered: true, close: "ठीक है, मैं आपको कोटेशन भेज दूँगी। फिर बात करेंगे।", need: "आपको हर महीने कितने रीम पेपर चाहिए?", audio: true,
    budget: [true, "आप अभी किस रेट रेंज में पेपर ले रहे हैं?"], decider: [true, "ऑर्डर फाइनल करने से पहले क्या आपके अकाउंट्स हेड को भी देखना है?"],
    timeline: [true, "आपको पेपर किस तारीख तक चाहिए?"], objection: [true, "पिछली सप्लाई किस रेट पर ली थी? हम उसी क्वालिटी में रेट मैच कर देंगे।"] },
  { title: "Stock check for box files", next: true, discovered: true, close: "मैं शुक्रवार सुबह दस बजे आपको फोन करूंगी।", need: "आपको तीन इंच की बॉक्स फाइल चाहिए, सही है?",
    budget: [true, "आप हर फाइल पर लगभग कितना खर्च करना चाहते हैं?"], decider: [true, "ये ऑर्डर आप खुद फाइनल करेंगे या मैनेजर से पूछना है?"],
    timeline: [true, "फाइलें आपको कब तक चाहिए?"] },
  { title: "Monthly pens order", next: false, discovered: true, close: "मैं रेट भेज दूँगी। फिर बात करते हैं।", need: "कितने लोगों के लिए पेन चाहिए?",
    budget: [false, "ये पेन दस रुपये वाले हैं, सबसे बढ़िया क्वालिटी है।"], decider: [true, "पेन का ऑर्डर आपके यहाँ कौन अप्रूव करता है?"],
    timeline: [true, "पेन इसी महीने चाहिए या अगले महीने?"], objection: [false, "बाकी सब दुकानदार भी यही रेट देते हैं।"] },
  { title: "Quote for desk organizers", next: true, discovered: false, close: "हम कल दोपहर दो बजे कैटलॉग पर बात कर सकते हैं।", need: "मेरे पास दो मॉडल हैं।",
    budget: [true, "ऑर्गनाइज़र के लिए आपने कितना बजट रखा है?"], decider: [true, "क्या ये फ़ैसला आपकी एडमिन टीम के साथ होगा?"],
    timeline: [true, "आपका नया ऑफिस कब शुरू हो रहा है?"] },
  { title: "Notebook reorder", next: true, discovered: true, close: "मैं सोमवार ग्यारह बजे ऑर्डर कन्फर्म करूँगी।", need: "पिछली बार वाली लाइन वाली नोटबुक चाहिए?",
    budget: [true, "पिछली बार वाले रेट में ही चलेगा या बजट बदला है?"], decider: [true, "क्या इस बार भी शर्मा जी ऑर्डर अप्रूव करेंगे?"],
    timeline: [true, "नई नोटबुक सेशन शुरू होने से पहले चाहिए?"], objection: [true, "डिलीवरी लेट होने की चिंता है तो हम दो हिस्सों में भेज देंगे।"] },
  { title: "Delivery of printer labels", next: false, discovered: true, close: "मैं ट्रांसपोर्ट से पूछ कर बताऊँगी।", need: "इस बार वेयरहाउस में कितने रोल चाहिए?",
    budget: [false, "मैं आपको प्रीमियम वाले रोल ही भेज देती हूँ।"], decider: [true, "क्या स्टोर मैनेजर से भी बात करनी होगी?"],
    timeline: [true, "रोल्स कब तक वेयरहाउस पहुँचने चाहिए?"] },
  { title: "Invoice folders in bulk", next: true, discovered: false, close: "मैं गुरुवार को तीन बजे सैंपल लेकर आऊंगी।", need: "हमारी नई फाइल देख लीजिए।",
    budget: [true, "थोक में आपका प्रति पीस बजट कितना है?"], decider: [false, "मैं सीधे आपका ऑर्डर बना देती हूँ।"],
    timeline: [true, "फोल्डर्स किस हफ्ते तक चाहिए?"] },
  { title: "Enquiry about whiteboards", next: true, discovered: true, close: "मैं कल चार बजे नाप कन्फर्म करने फोन करूँगी।", need: "आपको कक्षा के लिए छह फुट का बोर्ड चाहिए?",
    budget: [true, "बोर्ड के लिए आपकी प्राइस रेंज क्या है?"], decider: [true, "क्या प्रिंसिपल सर फाइनल करेंगे?"],
    timeline: [true, "बोर्ड नए टर्म से पहले लगने हैं?"], objection: [true, "अगर इंस्टॉलेशन की चिंता है तो हमारी टीम मुफ्त में लगा देगी।"] },
];

const criteria = Object.values(coachBehaviors).map(({ criterionId, question, guidance }) => ({ id: criterionId, question, guidance, type: "yes_no" }));
const customerClose = "Okay, please send it. Thank you.";

function makeSample(call: Example, index: number): CoachEvidenceCall {
  const id = `sample-${index + 1}`;
  const scoredAnswer = (behavior: CoachBehavior, passed: boolean, evidence: string) => ({
    criterionId: coachBehaviors[behavior].criterionId,
    answer: passed ? "yes" : "no",
    evidence,
  });
  const audio = Boolean(call.audio);
  const middle = [call.budget[1], call.decider[1], call.timeline[1], ...(call.objection ? [call.objection[1]] : [])];
  return {
    id,
    revision: 0,
    title: call.title,
    transcript: [call.need, ...middle, call.close, ...(audio ? [customerClose] : [])].join("\n"),
    turns: [
      { speaker: "agent", text: call.need },
      ...middle.map((text) => ({ speaker: "agent", text })),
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
        scoredAnswer("budget", ...call.budget),
        scoredAnswer("decisionMaker", ...call.decider),
        scoredAnswer("timeline", ...call.timeline),
        call.objection
          ? scoredAnswer("objections", ...call.objection)
          : { criterionId: coachBehaviors.objections.criterionId, answer: "na" },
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
