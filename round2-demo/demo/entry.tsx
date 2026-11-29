import { createRoot } from "react-dom/client";
import { CoachPanel } from "../../src/features/my-call-coach/CoachPanel";
import "./frame.css";

createRoot(document.getElementById("root")!).render(
  <>
    <header className="brand">Convo Intelligence</header>
    <main>
      <p className="section-label">Coaching</p>
      <h1>Improve your next call</h1>
      <p className="description">Review a pattern from your recent sales calls and hear the moment behind it.</p>
      <p className="data-note">Round 2 demo · Fictional workspace · Neha, sales agent · 8 sample calls</p>
      <CoachPanel endpoint="/api/coaching/self" />
    </main>
  </>,
);
