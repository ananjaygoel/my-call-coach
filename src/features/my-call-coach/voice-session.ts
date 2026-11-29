export type CoachRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }> }) => void) | null;
  onnomatch: (() => void) | null;
  onspeechend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

type VoiceResult =
  | { kind: "question" | "draft"; text: string }
  | { kind: "empty"; reason: string };

const maxListeningMs = 15_000;

export function createCoachVoiceSession(
  microphone: CoachRecognition,
  callbacks: { onTranscript(text: string): void; onFinish(result: VoiceResult): void },
) {
  let active = true;
  let heard = "";
  let timeout: ReturnType<typeof setTimeout> | undefined;

  function dispose() {
    if (!active) return false;
    active = false;
    clearTimeout(timeout);
    microphone.onresult = null;
    microphone.onnomatch = null;
    microphone.onspeechend = null;
    microphone.onerror = null;
    microphone.onend = null;
    microphone.abort();
    return true;
  }

  function finish(kind: "question" | "draft", reason = "no-speech") {
    if (!dispose()) return;
    callbacks.onFinish(heard ? { kind, text: heard } : { kind: "empty", reason });
  }

  microphone.interimResults = true;
  microphone.continuous = false;
  microphone.onresult = ({ results }) => {
    if (!active) return;
    const parts = Array.from(results).flatMap((result) => {
      const text = result[0]?.transcript.trim();
      return text ? [{ text, isFinal: result.isFinal }] : [];
    });
    heard = parts.map(({ text }) => text).join(" ");
    callbacks.onTranscript(heard);
    if (heard && parts.every(({ isFinal }) => isFinal)) finish("question");
  };

  // Ask the browser to finalize what it captured once it detects the end of
  // speech. Its interim guesses are editable drafts until confirmed.
  microphone.onspeechend = () => { if (active) microphone.stop(); };
  microphone.onnomatch = () => finish("draft", "nomatch");
  microphone.onend = () => finish("draft");
  microphone.onerror = ({ error }) => finish("draft", error);

  return {
    start() {
      timeout = setTimeout(() => finish("draft", "timeout"), maxListeningMs);
      try {
        microphone.start();
      } catch {
        finish("draft", "start");
      }
    },
    send() {
      if (heard) finish("question");
    },
    cancel() {
      dispose();
    },
  };
}
