import type { CoachBehavior } from "./contract";

export type CoachIntent = CoachBehavior | "improve" | "playExample" | "showExample" | "advice" | "unsupported";

const englishPlayback = /^(?:(?:can|could|would) you )?(?:please )?(?:play(?: back)?|replay|hear)(?: me)?(?: that| the| an| one)?(?: clip| excerpt| example| evidence| proof| part)(?: please)?$/;
const hindiPlayback = /^(?:(?:woh|voh|wo|वह|वो|yeh|यह) )?(?:(?:part|clip|hissa|example|पार्ट|क्लिप|हिस्सा|उदाहरण) )?(?:sunao|sunaiye|suna do|सुनाओ|सुनाइए|सुना दो)(?: please| प्लीज़| प्लीज| ना| na)?$/u;

const confirmPlayback = /^(?:yes(?: please)?|haan(?: ji)?|han(?: ji)?|हाँ(?: जी)?|हां(?: जी)?)$/u;
const englishExampleRequest = /^(?:which (?:call|one)(?: was (?:that|it)| (?:could|should) i improve)?|(?:can you )?give me an example|why did you say that)$/;
const englishShowExample = /^(?:(?:can|could|would) you )?(?:please )?show(?: me)?(?: that| the| an| one)? (?:call|clip|excerpt|example|evidence|proof|part)(?: please)?$/;
const hindiExampleRequest = /^(?:(?:ये |यह )?(?:कौन(?: सी| सा| से)?|किस) (?:कॉल|call)(?: में| थी| था| में हुआ| है)?|(?:kaun ?si|kaun se|kis) (?:call|कॉल)(?: mein(?: hua)?| थी| thi)?|(?:एक )?उदाहरण (?:दो|बताओ))$/u;
const englishNextCallAdvice = /^(?:and )?(?:what (?:should|could|can) i say(?: instead| (?:on |in )?(?:my |the )?next call| next time)?|what should i do (?:next|differently))$/;
const hindiNextCallAdvice = /^(?:(?:अगली|next|agli) (?:कॉल|call)(?: (?:में|पर|pe|par|mein))? |मुझे )?(?:क्या|kya) (?:बोल(?:ूँ|ूं|ना चाहिए)|कहूँ|कहूं|कहना चाहिए|bol(?:un|oon)|bolna chahiye)$/u;

const recentPeriod = /(?: this week| in the last (?:seven|7) days| (?:(?:over|in) )?(?:the )?last few days)$/;
const englishAssessment = /^(?:how (?:can|could|should) i (?:improve|do better)|how (?:did i do|did i perform|am i doing)|what (?:can|could|should) i (?:improve|do better)|what should i focus on|what went wrong(?: with me)?|give me (?:coaching|feedback))(?:(?: on| in| with)? my (?:(?:recent|sales|last) )*calls)?$/;
const englishCoachingFrame = /^(?:did i|was i (?:able to|good at)|how (?:was i at|(?:were|are) my|did i (?:handle|do (?:on|with|at))|am i doing (?:on|with)|(?:can|could|should) i improve(?: on)?)) /;
const englishCallContext = / (?:on|in) (?:my|the) (?:(?:recent|sales) )*calls$/;
const nextStepTopic = /^(?:(?:agree(?:ing)?(?: on)?|set(?:ting)?|confirm(?:ing)?|book(?:ing)?) )?(?:(?:a|my|the) )?(?:specific )?(?:next steps?|follow ups?|call closing|closing (?:my |the )?calls?)$/;
const discoveryTopic = /^(?:(?:ask(?:ing)? about|uncover(?:ing)?|understand(?:ing)?) )?(?:the )?(?:discovery|customer(?:s| s)? (?:main )?(?:needs?|requirements?))$/;
const hindiTime = /^(?:इस|पिछले|इस पूरे|is|iss|pichle) (?:हफ़्ते|हफ्ते|सप्ताह|hafte|haftey|saptah) /u;
const hindiCalls = /(?:^| )(?:(?:मेरी|मेरे|अपनी|अपने|meri|mere|apni|apne|my) )?(?:(?:सेल्स|sales) )?(?:कॉल|कॉल्स|कॉलों|काल|calls?)(?: (?:में|मे|mein|me|main|पर|par))?(?= |$)/u;
const hindiImprovement = /^(?:(?:मैं|मैंने|मुझे|main|mai|maine|mujhe) )?(?:(?:क्या|कैसे|कहाँ|kya|kaise|kahan) (?:और )?(?:बेहतर|सुधार|इंप्रूव|इम्प्रूव|इंप्रूवमेंट|behtar|behter|better|sudhar|improve) (?:कर(?:ूँ|ूं|ना)?|kar(?:un|oon|na)?)(?: (?:सकती|सकता|चाहिए|sakti|sakta|chahiye)(?: (?:हूँ|हूं|था|थी|hoon|hun|hu|tha|thi))?)?|(?:कहाँ|कहां|क्या|kahan|kya) (?:गलती|galti) (?:की|हुई|ki|hui))$/u;
const hindiPerformance = /^(?:कैसे बेहतर (?:होंगी|होगी|होगा)|कैसी (?:थी|थीं|रही|रहीं)|कैसा (?:था|रहा)|kaisi (?:thi|rahi)|kaisa (?:tha|raha))$/u;
const hindiCoachingFrame = /^(?:(?:क्या|kya)(?: (?:मैंने|maine))?|मैंने|maine) /u;
const hindiNextStepTopic = /^(?:अगला कदम|अगले कदम|फॉलो अप|फॉलोअप|agla kadam|next steps?|follow ups?)(?: (?:तय किया|तय किए|तय करना|कन्फर्म किया|confirm kiya|tay kiya))?$/u;
const hindiDiscoveryTopic = /^(?:(?:ग्राहक|कस्टमर) की (?:मुख्य )?(?:ज़रूरत|जरूरत)|customer ki (?:main )?(?:zaroorat|zarurat))(?: (?:पूछी|समझी|poochi|puchi|samjhi))?$/u;

export function interpretUtterance(utterance: string): CoachIntent {
  const normalized = utterance.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
  if (englishPlayback.test(normalized) || hindiPlayback.test(normalized) || confirmPlayback.test(normalized)) return "playExample";
  if (englishExampleRequest.test(normalized) || englishShowExample.test(normalized) || hindiExampleRequest.test(normalized)) return "showExample";
  if (englishNextCallAdvice.test(normalized) || hindiNextCallAdvice.test(normalized)) return "advice";
  const withoutPeriod = normalized.replace(recentPeriod, "");
  if (englishAssessment.test(withoutPeriod)) return "improve";

  // Hindi and Hinglish questions can put “on my calls” before or after “I”.
  // Only remove the recognized time/call context, leaving other subjects intact.
  const withoutTime = withoutPeriod.replace(hindiTime, "");
  const withoutCalls = withoutTime.replace(hindiCalls, " ").replace(/ +/g, " ").trim();
  if (hindiImprovement.test(withoutCalls) || (withoutCalls !== withoutTime && hindiPerformance.test(withoutCalls))) return "improve";

  // A topic word alone is not enough to reinterpret a task, a date, or a
  // particular customer question as an assessment of the last seven days.
  const englishTopic = withoutPeriod.replace(englishCoachingFrame, "").replace(englishCallContext, "");
  const hindiTopic = withoutCalls.replace(hindiCoachingFrame, "");
  if (nextStepTopic.test(englishTopic) || hindiNextStepTopic.test(hindiTopic)) return "nextStep";
  if (discoveryTopic.test(englishTopic) || hindiDiscoveryTopic.test(hindiTopic)) return "discovery";
  return "unsupported";
}
