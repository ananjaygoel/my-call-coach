"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { coachBehaviors, coachLookbackDays, type CoachBehavior, type CoachEvidence, type CoachReply, type EvidenceReference } from "./contract";
import styles from "./coach.module.css";
import { createCoachVoiceSession, type CoachRecognition } from "./voice-session";

function recognitionConstructor() {
  const browser = window as Window & {
    SpeechRecognition?: new () => CoachRecognition;
    webkitSpeechRecognition?: new () => CoachRecognition;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

type Language = "hi-IN" | "en-IN";
type MicrophonePolicy = { allowsFeature(feature: "microphone"): boolean };

const requestFailure = "The coach could not answer right now. Send your question again.";

type Assessment = Extract<CoachReply, { kind: "assessment" }>;
type Overview = Extract<CoachReply, { kind: "overview" }>;

const starterQuestions: Record<Language, string[]> = {
  "hi-IN": ["मैं अपनी कॉल्स में क्या बेहतर कर सकती हूँ?", "मैंने क्या अच्छा किया?", "मेरा पूरा स्कोरकार्ड दिखाओ", "क्या मैंने ग्राहक का बजट पूछा?"],
  "en-IN": ["What could I improve?", "What did I do well?", "Show me my scorecard", "Did I ask about budget?"],
};

function followUpQuestions(language: Language, hasExample: boolean, hasClip: boolean, overview: boolean): string[] {
  const hindi = language === "hi-IN";
  if (overview) return hindi
    ? ["अगली कॉल पर क्या बोलूँ?", "क्या मैंने पूछा फ़ैसला कौन लेगा?", "मैंने क्या अच्छा किया?"]
    : ["What should I say next time?", "Did I find out who makes the decision?", "What did I do well?"];
  return [
    ...(hasExample ? [hindi ? "कौन सी कॉल?" : "Which call was that?"] : []),
    ...(hasClip ? [hindi ? "वो part सुनाओ" : "Play the clip"] : []),
    hindi ? "अगली कॉल पर क्या बोलूँ?" : "What should I say next time?",
    hindi ? "मेरा पूरा स्कोरकार्ड दिखाओ" : "Show me my scorecard",
  ];
}

function spokenOverview(reply: Overview, language: Language) {
  const worst = reply.rows[0];
  const best = reply.rows[reply.rows.length - 1];
  if (!worst.missed) return language === "en-IN"
    ? `Your scorecard marked every checked area as met on all scored calls.`
    : `स्कोरकार्ड के अनुसार आपने हर जाँचे गए हिस्से को सभी कॉल में पूरा किया।`;
  if (language === "en-IN") {
    return `I checked ${reply.rows.length} areas. Your biggest gap is: ${coachBehaviors[worst.behavior].label}, missed on ${worst.missed} of ${worst.eligible} calls. Your strongest area is: ${coachBehaviors[best.behavior].label}.`;
  }
  return `मैंने ${reply.rows.length} चीज़ें जाँचीं। सबसे बड़ी कमी: ${coachBehaviors[worst.behavior].labelHindi}, ${worst.eligible} में से ${worst.missed} कॉल में। सबसे अच्छा: ${coachBehaviors[best.behavior].labelHindi}।`;
}

function spokenAssessment(reply: Assessment, language: Language) {
  const behavior = coachBehaviors[reply.behavior];
  if (reply.focus === "strength") {
    const met = reply.eligible - reply.missed;
    return language === "en-IN"
      ? `Your strongest area is: ${behavior.label}. You did this on ${met} of ${reply.eligible} scored calls.`
      : `आपकी सबसे अच्छी बात: ${behavior.labelHindi}। ${reply.eligible} में से ${met} कॉल में आपने यह किया।`;
  }
  if (language === "en-IN") {
    const result = reply.missed
      ? `Your scorecard marked ${reply.missed} of ${reply.eligible} calls as missing this behavior. Focus on: ${behavior.label}. ${behavior.suggestion}`
      : `Your scorecard marked this behavior as met on all ${reply.eligible} calls.`;
    return reply.evidence?.clip ? `${result} Say play the clip to hear an example.` : result;
  }
  const result = reply.missed
    ? `स्कोरकार्ड के अनुसार आपकी ${reply.eligible} में से ${reply.missed} कॉल में यह कमी दिखी: ${behavior.labelHindi}। ${behavior.suggestionHindi}`
    : `स्कोरकार्ड के अनुसार आपने सभी ${reply.eligible} कॉल में यह किया।`;
  return reply.evidence?.clip ? `${result} उदाहरण सुनने के लिए कहें, वह हिस्सा सुनाओ।` : result;
}

export function CoachPanel({ endpoint, workspaceId }: { endpoint: string; workspaceId?: string }) {
  const [language, setLanguage] = useState<Language>("hi-IN");
  const [readAloud, setReadAloud] = useState(true);
  const readAloudPreference = useRef(true);
  const [input, setInput] = useState("");
  const [recognized, setRecognized] = useState("");
  const [listening, setListening] = useState(false);
  const [pending, setPending] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [speechError, setSpeechError] = useState("");
  const [requestError, setRequestError] = useState("");
  const [assessment, setAssessment] = useState<Assessment>();
  const [overview, setOverview] = useState<Overview>();
  const [notice, setNotice] = useState("");
  const [example, setExample] = useState<CoachEvidence>();
  const [playAttempt, setPlayAttempt] = useState(0);
  const [playError, setPlayError] = useState("");
  const activeRequest = useRef<AbortController | null>(null);
  const voiceSession = useRef<ReturnType<typeof createCoachVoiceSession> | null>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const previousEvidence = useRef<EvidenceReference | undefined>(undefined);
  const previousBehavior = useRef<CoachBehavior | undefined>(undefined);
  const speech = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!workspaceId) return;
    const currentDocument = document as Document & { permissionsPolicy?: MicrophonePolicy; featurePolicy?: MicrophonePolicy };
    const policy = currentDocument.permissionsPolicy ?? currentDocument.featurePolicy;
    const [navigation] = performance.getEntriesByType("navigation");
    // A tab opened before sign-in can still carry its original policy after a
    // client redirect. Reload once from Coaching to load the session policy.
    if (policy?.allowsFeature("microphone") === false && navigation && new URL(navigation.name).pathname !== window.location.pathname) {
      window.location.reload();
    }
  }, [workspaceId]);

  useEffect(() => () => {
    activeRequest.current?.abort();
    voiceSession.current?.cancel();
    if (speech.current) {
      speech.current = null;
      window.speechSynthesis?.cancel();
    }
  }, []);

  useEffect(() => {
    const player = audio.current;
    const clip = example?.clip;
    if (!player || !clip || !playAttempt) return;
    let canceled = false;
    function play() {
      if (canceled || !player || !clip) return;
      player.currentTime = clip.start;
      void player.play().catch(() => {
        if (!canceled) setPlayError("Use the audio player to start the example.");
      });
    }
    if (player.readyState > 0) play();
    else player.addEventListener("loadedmetadata", play, { once: true });
    return () => {
      canceled = true;
      player.removeEventListener("loadedmetadata", play);
      player.pause();
    };
  }, [example, playAttempt]);

  function stopSpeech() {
    if (!speech.current) return;
    speech.current = null;
    window.speechSynthesis?.cancel();
  }

  function read(text: string) {
    if (!readAloudPreference.current) return;
    const unavailable = language === "hi-IN"
      ? "आवाज़ में जवाब नहीं चल सका। जवाब स्क्रीन पर पढ़ें।"
      : "Voice playback is unavailable. Read the answer on screen.";
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
      setSpeechError(unavailable);
      return;
    }
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = language;
    voice.onend = () => { if (speech.current === voice) speech.current = null; };
    voice.onerror = ({ error }) => {
      if (speech.current !== voice) return;
      speech.current = null;
      if (error !== "canceled" && error !== "interrupted") setSpeechError(unavailable);
    };
    speech.current = voice;
    try {
      window.speechSynthesis.speak(voice);
    } catch {
      speech.current = null;
      setSpeechError(unavailable);
    }
  }

  function clearAnswer() {
    setAssessment(undefined);
    setOverview(undefined);
    setExample(undefined);
    previousEvidence.current = undefined;
    previousBehavior.current = undefined;
  }

  function editQuestion(text: string) {
    setInput(text);
    // Hide the old answer while keeping the context for a corrected follow-up.
    setAssessment(undefined);
    setOverview(undefined);
    setExample(undefined);
  }

  function announce(message: string, hindi: string) {
    const response = language === "hi-IN" ? hindi : message;
    setNotice(response);
    read(response);
  }

  async function submit(utterance: string) {
    const trimmed = utterance.trim();
    if (!trimmed || trimmed.length > 300 || activeRequest.current) return;
    stopSpeech();
    audio.current?.pause();
    setPlayAttempt(0);
    setPending(true);
    setNotice("");
    setRequestError("");
    setVoiceError("");
    setSpeechError("");
    setPlayError("");
    setInput("");
    const request = new AbortController();
    activeRequest.current = request;
    const timeout = window.setTimeout(() => request.abort("timeout"), 15000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(workspaceId ? { "x-ci-workspace": workspaceId } : {}) },
        cache: "no-store",
        signal: request.signal,
        body: JSON.stringify({ utterance: trimmed, previousBehavior: previousBehavior.current, previousEvidence: previousEvidence.current }),
      });
      const reply = await response.json().catch(() => null) as CoachReply | { error: string } | null;
      request.signal.throwIfAborted();
      if (!reply || typeof reply !== "object") throw new Error(requestFailure);
      if ("error" in reply) throw new Error(typeof reply.error === "string" ? reply.error : requestFailure);
      if (!response.ok || !("kind" in reply)) throw new Error(requestFailure);
      if (reply.kind === "overview") {
        setAssessment(undefined);
        setExample(undefined);
        setOverview(reply);
        previousEvidence.current = undefined;
        // "What should I say next time?" then refers to the biggest gap.
        previousBehavior.current = reply.rows[0].behavior;
        read(spokenOverview(reply, language));
      } else if (reply.kind === "assessment") {
        setOverview(undefined);
        setAssessment(reply);
        setExample(reply.evidence);
        previousEvidence.current = reply.evidence?.reference;
        previousBehavior.current = reply.behavior;
        read(spokenAssessment(reply, language));
      } else if (reply.kind === "evidence") {
        setExample(reply.evidence);
        if (reply.action === "show") announce(
          "I’ve shown the call and the relevant excerpt below.",
          "कॉल और उससे जुड़ा हिस्सा नीचे दिख रहा है।",
        );
        else if (reply.evidence.clip) setPlayAttempt(1);
        else announce(
          "The transcript excerpt is below. There’s no timed clip for this example.",
          "इस उदाहरण का लिखा हुआ हिस्सा नीचे है। सुनने के लिए क्लिप उपलब्ध नहीं है।",
        );
      } else if (reply.kind === "advice") {
        const topic = coachBehaviors[reply.behavior];
        announce(topic.suggestion, topic.suggestionHindi);
      } else if (reply.kind === "needs-assessment") {
        announce(
          "Ask me what you could improve first. I can then suggest what to say on your next call.",
          "पहले पूछें कि आप अपनी कॉल में क्या बेहतर कर सकते हैं। फिर मैं अगली कॉल के लिए सुझाव दे सकती हूँ।",
        );
      } else if (reply.kind === "unavailable") {
        if (reply.reason === "changed") {
          clearAnswer();
          announce(
            "That example is no longer available. Ask for a new assessment to find another one.",
            "यह उदाहरण अब उपलब्ध नहीं है। दूसरा उदाहरण देखने के लिए दोबारा आकलन माँगें।",
          );
        } else if (previousBehavior.current) announce(
          "I didn’t find a verified call example for this assessment. You can still ask what to say on your next call.",
          "इस आकलन के लिए किसी कॉल का पुष्टि किया हुआ उदाहरण नहीं मिला। आप अगली कॉल के लिए सुझाव पूछ सकते हैं।",
        );
        else announce(
          "Ask for a call assessment first, then ask to see or hear an example.",
          "पहले अपनी कॉल का आकलन माँगें। फिर उदाहरण देखने या सुनने के लिए कहें।",
        );
      } else if (reply.kind === "insufficient") {
        clearAnswer();
        announce(
          `I found ${reply.eligible} usable scores across ${reply.examined} ${reply.limited ? "most recent " : ""}calls in the last ${coachLookbackDays} days. I need at least three to identify a pattern.`,
          `पिछले ${coachLookbackDays} दिनों में देखी गई ${reply.examined} कॉल में से ${reply.eligible} के स्कोर काम आए। कोई पैटर्न बताने के लिए कम से कम तीन स्कोर चाहिए।`,
        );
      } else {
        editQuestion(trimmed);
        if (previousEvidence.current) {
          announce(
            "I couldn’t match that question. You can edit it below or ask ‘Which call was that?’",
            "यह सवाल समझ नहीं आया। नीचे इसे ठीक करें, या पूछें ‘कौन सी कॉल थी?’",
          );
        } else if (previousBehavior.current) {
          announce(
            "I couldn’t match that question. You can edit it below or ask ‘What should I say next time?’",
            "यह सवाल समझ नहीं आया। नीचे इसे ठीक करें, या पूछें ‘अगली कॉल पर क्या बोलूँ?’",
          );
        } else {
          announce(
            "I can review six things from your sales scorecard: customer needs, budget, who decides, timeline, objections and next steps. Tap a question below or ask ‘What could I improve?’",
            "मैं आपके सेल्स स्कोरकार्ड की छह चीज़ें देख सकती हूँ: ग्राहक की ज़रूरत, बजट, फ़ैसला कौन लेगा, टाइमलाइन, आपत्तियाँ और अगला कदम। नीचे कोई सवाल चुनें, या पूछें ‘मैं अपनी कॉल में क्या बेहतर कर सकती हूँ?’",
          );
        }
      }
    } catch (error) {
      if (!request.signal.aborted || request.signal.reason === "timeout") {
        clearAnswer();
        setInput(trimmed);
        setRequestError(request.signal.reason === "timeout"
          ? "The coach took too long to answer. Send your question again."
          : error instanceof Error && !(error instanceof TypeError) ? error.message : requestFailure);
      }
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === request) {
        activeRequest.current = null;
        if (!request.signal.aborted || request.signal.reason === "timeout") setPending(false);
      }
    }
  }

  function startMic() {
    if (voiceSession.current || activeRequest.current) return;
    const Recognition = recognitionConstructor();
    if (!Recognition) {
      setVoiceError("Microphone recognition is unavailable in this browser. Try Chrome or use the question field.");
      return;
    }
    audio.current?.pause();
    stopSpeech();
    setVoiceError("");
    setSpeechError("");
    setRequestError("");
    setNotice("");
    setRecognized("");
    const microphone = new Recognition();
    microphone.lang = language;
    const session = createCoachVoiceSession(microphone, {
      onTranscript: setRecognized,
      onFinish(result) {
        voiceSession.current = null;
        setListening(false);
        if (result.kind === "empty") {
          const messages: Record<string, string> = {
            "not-allowed": "Allow microphone access or type your question.",
            "service-not-allowed": "The browser blocked its speech service. Type your question or try another browser.",
            "audio-capture": "The browser couldn’t use the microphone. Check that it’s connected or type your question.",
            "language-not-supported": "The browser couldn’t use this microphone language. Try the other language or type your question.",
            network: "The browser’s speech service couldn’t connect. Try again or type your question.",
            nomatch: "The browser couldn’t recognize those words confidently. Try again or type your question.",
            "no-speech": "No speech was recognized. Try the microphone again or type your question.",
            timeout: "The microphone timed out before I heard a question. Try again or type it.",
            start: "The microphone could not start. Try again or type your question.",
          };
          setVoiceError(messages[result.reason] ?? "Speech recognition stopped. Try again or type your question.");
          return;
        }
        if (result.text.length > 300) {
          editQuestion(result.text);
          setVoiceError("Shorten your question to 300 characters, then select Send question.");
        } else if (result.kind === "question") {
          void submit(result.text);
        } else {
          editQuestion(result.text);
          announce(
            "The transcript is ready to check. Edit it below if needed, then select Send question.",
            "नीचे सुने हुए शब्द जाँचें। ज़रूरत हो तो ठीक करें, फिर सवाल भेजें।",
          );
        }
      },
    });
    voiceSession.current = session;
    setListening(true);
    session.start();
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (listening) {
      voiceSession.current?.send();
      return;
    }
    setRecognized("");
    void submit(input);
  }

  function requestExample() {
    setRecognized("");
    void submit("Play the clip");
  }

  function ask(question: string) {
    setRecognized("");
    void submit(question);
  }

  const questionInField = listening ? recognized : input;
  const suggestions = assessment || overview
    ? followUpQuestions(language, Boolean(example), Boolean(example?.clip), Boolean(overview))
    : starterQuestions[language];
  const canSend = Boolean(questionInField.trim()) && questionInField.length <= 300;

  return (
    <section aria-label="My Call Coach" className={styles.panel}>
      <header className={styles.header}>
        <div><h2>My Call Coach</h2><p>Ask about customer needs, budget, who decides, timeline, objections and next steps on your sales calls from the last {coachLookbackDays} days.</p></div>
        <label className={styles.language}>Microphone language
          <select value={language} disabled={listening || pending} onChange={(event) => setLanguage(event.currentTarget.value as Language)}>
            <option value="hi-IN">Hindi / Hinglish</option>
            <option value="en-IN">English (India)</option>
          </select>
        </label>
      </header>

      <div className={styles.controls}>
        <button type="button" className={styles.mic} aria-pressed={listening} disabled={pending} onClick={() => {
          if (!listening) {
            startMic();
            return;
          }
          voiceSession.current?.cancel();
          voiceSession.current = null;
          setListening(false);
          setRecognized("");
        }}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6"/></svg>
          {listening ? "Cancel listening" : "Ask by voice"}
        </button>
        <label className={styles.readAloud}><input type="checkbox" checked={readAloud} onChange={(event) => {
          readAloudPreference.current = event.currentTarget.checked;
          setReadAloud(event.currentTarget.checked);
          setSpeechError("");
          if (!event.currentTarget.checked) stopSpeech();
        }} /> Read answers aloud</label>
      </div>

      {workspaceId && <p className={styles.heard}>Microphone questions may be processed by your browser’s speech service.</p>}
      <form className={styles.form} onSubmit={submitForm}>
        <input aria-label="Coaching question" placeholder="Type or dictate a question" maxLength={300} value={questionInField} readOnly={listening || pending} onChange={(event) => setInput(event.currentTarget.value)} />
        <button className={styles.secondary} type="submit" disabled={pending || !canSend}>Send question</button>
      </form>
      {recognized && !listening && recognized !== input && <p className={styles.heard}><strong>Heard</strong> {recognized}</p>}
      {(listening || pending) && <p role="status" className={styles.heard}>{listening ? "Listening…" : "Checking your calls…"}</p>}
      {(voiceError || requestError) && <p role="alert" className={styles.error}>{requestError || voiceError}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      {speechError && <p role="status" className={styles.notice}>{speechError}</p>}

      {!pending && !listening && (
        <div className={styles.suggestions} aria-label={assessment || overview ? "Follow-up questions" : "Example questions"} role="group">
          <span className={styles.hint}>{assessment || overview ? "Ask next" : "Try asking"}</span>
          {suggestions.map((question) => (
            <button key={question} type="button" className={styles.chip} onClick={() => ask(question)}>{question}</button>
          ))}
        </div>
      )}

      {!pending && overview && (
        <div aria-live="polite" className={styles.answer}>
          <h3>Your scorecard across {overview.rows.length} areas</h3>
          <p className={styles.detail}>{overview.examined} {overview.limited ? "most recent " : ""}calls checked · areas need at least 3 scored calls</p>
          <ul className={styles.overview}>
            {overview.rows.map(({ behavior, eligible, missed }) => (
              <li key={behavior}>
                <span>{coachBehaviors[behavior].label}</span>
                <span className={styles.meter} aria-hidden="true"><span style={{ width: `${Math.round(((eligible - missed) / eligible) * 100)}%` }} /></span>
                <strong>{missed ? `Missed ${missed} of ${eligible}` : `Met on all ${eligible}`}</strong>
              </li>
            ))}
          </ul>
          {overview.rows[0].missed > 0 && <p className={styles.suggestion}>{coachBehaviors[overview.rows[0].behavior].suggestion}</p>}
        </div>
      )}

      {!pending && assessment && (
        <div aria-live="polite" className={styles.answer}>
          <h3>{assessment.focus === "strength" ? "Your strongest area: " : ""}{coachBehaviors[assessment.behavior].label}</h3>
          <p>{assessment.focus === "strength"
            ? <>Convo’s scorecard marked this behavior as met on <strong>{assessment.eligible - assessment.missed} of {assessment.eligible} scored calls</strong>.</>
            : assessment.missed
              ? <>Convo’s scorecard marked <strong>{assessment.missed} of {assessment.eligible} scored calls</strong> as missing this behavior.</>
              : <>Convo’s scorecard marked this behavior as met on all <strong>{assessment.eligible} scored calls</strong>.</>}
          </p>
          <p className={styles.detail}>{assessment.examined} {assessment.limited ? "most recent " : ""}calls checked · {assessment.humanReviewed} of {assessment.eligible} scores reviewed by a person</p>
          {assessment.focus === "improve" && assessment.missed > 0 && <p className={styles.suggestion}>{coachBehaviors[assessment.behavior].suggestion}</p>}
          {!example && <p className={styles.detail}>No verified example is available for this finding.</p>}
        </div>
      )}

      {!pending && example && (
        <div className={styles.example}>
          <h3>Example from {example.callLabel}</h3>
          <blockquote>“{example.quote}”</blockquote>
          {example.clip && <>
            <button type="button" className={styles.secondary} onClick={requestExample} disabled={listening || pending}>Play example</button>
            <span className={styles.hint}>Or ask “Woh part sunao.”</span>
            <audio ref={audio} src={example.clip.src} preload="metadata" controls={Boolean(playError)} onError={() => setPlayError("This recording could not load.")} onTimeUpdate={(event) => {
              const player = event.currentTarget;
              if (!example.clip || player.currentTime < example.clip.end) return;
              player.pause();
              player.currentTime = example.clip.start;
            }} />
            {playError && <p role="status" className={styles.detail}>{playError}</p>}
          </>}
          {example.callHref && <a className={styles.callLink} href={example.callHref}>Open call and transcript</a>}
        </div>
      )}
    </section>
  );
}
