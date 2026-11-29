import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { readFile } from "node:fs/promises";
import { parseCoachInput } from "../../src/features/my-call-coach/contract";
import { answerCoach } from "../../src/features/my-call-coach/engine";
import { sampleSource } from "./fixtures";

const files = new Map([
  ["/", { file: "round2-demo/demo/index.html", type: "text/html; charset=utf-8" }],
  ["/entry.css", { file: "dist/entry.css", type: "text/css; charset=utf-8" }],
  ["/entry.js", { file: "dist/entry.js", type: "text/javascript; charset=utf-8" }],
]);
const audio = await readFile("round2-demo/demo/clips/quote-for-paper.mp3");

function json(response: ServerResponse, status: number, value: unknown) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  response.end(JSON.stringify(value));
}

function serveClip(request: IncomingMessage, response: ServerResponse) {
  const headers = { "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes" };
  // Only a single byte range is needed for playback. Without a strong
  // validator, an If-Range request must receive the whole recording.
  const range = request.method === "GET" && request.headers["if-range"] === undefined
    ? /^bytes=(\d*)-(\d*)$/i.exec(request.headers.range ?? "")
    : null;
  if (range && (range[1] || range[2])) {
    const [, first, last] = range;
    const start = first ? Number(first) : Math.max(0, audio.length - Number(last));
    const end = first && last ? Math.min(Number(last), audio.length - 1) : audio.length - 1;
    if (start > end) {
      response.writeHead(416, { ...headers, "Content-Range": `bytes */${audio.length}`, "Content-Length": 0 });
      return response.end();
    }
    const slice = audio.subarray(start, end + 1);
    response.writeHead(206, {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${audio.length}`,
      "Content-Length": slice.length,
    });
    return response.end(slice);
  }
  response.writeHead(200, { ...headers, "Content-Length": audio.length });
  return response.end(request.method === "HEAD" ? undefined : audio);
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const pathname = new URL(request.url || "/", "http://demo.local").pathname;
  if (pathname === "/api/coaching/self" && request.method === "POST") {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of request) {
      if ((size += chunk.length) > 4096) return json(response, 413, { error: "Request is too large." });
      chunks.push(chunk);
    }
    let input: unknown;
    try { input = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return json(response, 400, { error: "Send a valid coaching question." }); }
    const question = parseCoachInput(input);
    if (!question) return json(response, 400, { error: "Send a valid coaching question." });
    const now = new Date();
    return json(response, 200, await answerCoach(sampleSource(now), question, now));
  }
  if (request.method !== "GET" && request.method !== "HEAD") return json(response, 405, { error: "Method not allowed." });
  if (pathname === "/clips/quote-for-paper.mp3") return serveClip(request, response);
  const asset = files.get(pathname);
  if (!asset) return json(response, 404, { error: "Not found." });
  response.writeHead(200, { "Content-Type": asset.type });
  if (request.method === "HEAD") return response.end();
  createReadStream(asset.file).on("error", () => response.destroy()).pipe(response);
}

createServer((request, response) => {
  void handle(request, response).catch(() => {
    if (response.headersSent) response.destroy();
    else json(response, 500, { error: "The demo could not answer right now." });
  });
}).listen(Number(process.env.PORT || 3000), "0.0.0.0", () => console.log("My Call Coach is ready."));
