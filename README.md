# My Call Coach · Convo Intelligence

This is the Round 2 judging build of Convo Intelligence's agent self-coaching feature. It runs the coach panel and assessment code against eight fictional sales calls. The production feature reads the signed-in agent's own scored calls through Convo's existing workspace access checks.

## Run

```sh
docker compose up --build
```

Open `http://localhost:3000` in Chrome and allow microphone access. No account, API key, or `.env` file is required. Chrome's microphone recognition may need internet access. You can also type or use system dictation in the question field and select **Send question**.

If you run the built server directly with Node, `PORT` is optional and defaults to 3000. Docker Compose publishes port 3000.

1. Select **Ask by voice** and say *“Is hafte meri calls mein main kya behtar kar sakti hoon?”* or *“What could I improve?”*
2. The panel should show that **3 of 8** scorecard decisions for agreeing on a specific next step were misses.
3. Ask *“Kaunsi call?”* to see the call and transcript, or *“Woh part sunao”* to hear the staged clip. If the browser blocks automatic playback, use the audio control.
4. Ask *“Next call mein kya bolun?”* for a suggestion based on the last assessment.
5. Ask about any of the six sales-scorecard checks: *“Did I ask about customer needs?”*, *“Kya maine budget poocha?”*, *“Did I find out who makes the decision?”*, *“Did I establish a timeline?”* or *“How did I handle objections?”*
6. Ask *“Show me my scorecard”* (*“मेरा पूरा स्कोरकार्ड दिखाओ”*) for all six areas, worst first, or *“What did I do well?”* (*“मैंने क्या अच्छा किया?”*) for the strongest area.

The panel shows example questions you can tap. If the coach doesn't understand a question, it lists what it can answer instead of stopping there.

The coach sends a final voice transcript automatically. If Chrome leaves a draft or mishears your question, the question field keeps the words so you can edit and send them.

## What was built during the hackathon

Existing Convo handles call ingestion, transcription, workplace access, QA scorecards, and call playback. The Round 2 contribution is the self-coach panel, voice controls, structured retrieval and aggregation for six sales-scorecard criteria (customer need, budget, decision maker, timeline, objections, next step), the overview and strongest-area answers, and the evidence follow-ups. The public build contains no private Convo backend or customer data. The audio is fictional and synthesized.

Speech is recognized and synthesized by the browser. The server computes answers from the included fixture evaluations. It needs no language model service and supports a bounded set of questions.
