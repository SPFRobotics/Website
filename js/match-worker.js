// Simulate the match off the main thread and stream the recording back in
// slices, so playback can start long before the last second is worked out.
import { simulate } from "./match-sim.js";

const match = simulate();
const { frames, fps, kinds, colors, teams } = match;
const B = kinds.length,
  R = teams.length;
postMessage({ type: "start", frames, fps, kinds, colors, teams });
let sent = 0;
let done = false;
while (!done) {
  done = match.run(120);
  const to = match.ready + 1;
  postMessage({
    type: "chunk",
    from: sent,
    to,
    pos: match.pos.slice(sent * B * 3, to * B * 3),
    rot: match.rot.slice(sent * B * 4, to * B * 4),
    robots: match.robots.slice(sent * R * 10, to * R * 10),
    hives: match.hives.slice(sent * 2, to * 2),
    events: match.events,
    loads: match.loads,
    score: done ? match.score : null,
  });
  sent = to;
}
