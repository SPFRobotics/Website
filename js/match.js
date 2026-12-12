// This is a scripted demonstration. Every position is a function of match
// time so pausing and seeking give exactly the same scene as playing through.
export const AUTO = 30,
  TELEOP = 38,
  END = 158;
export const tips = [12, 26, 60, 89, 118, 149];
export const redTips = [52, 110];
export const angleLimit = (48 * Math.PI) / 180;
export const unit = (x) => Math.max(0, Math.min(1, x));
export function smooth(x) {
  const t = unit(x);
  return t * t * (3 - 2 * t);
}
export const mix = (a, b, t) => a + (b - a) * t;
export const pointsAt = (t) => tips.filter((tip) => tip <= t).length;
export function hiveAngle(t, schedule) {
  const count = schedule.filter((tip) => tip <= t).length;
  if (!count) return -angleLimit;
  const age = t - schedule[count - 1];
  // A small recoil as the arm reaches the stop.
  const bounce = Math.max(0, age - 1.1);
  const swing = 2 * smooth(age / 1.1) - 1 - 0.09 * Math.sin(12 * bounce) * Math.exp(-4 * bounce);
  return (count % 2 ? 1 : -1) * angleLimit * swing;
}

// Blue works in the near half. Each cycle has two pickups, three balls then
// two. A real hive responds to weight, not a fixed number of pieces.
const starts = [0, 14, TELEOP, 62, 91, 120];
const pickups = [
  [
    [75, 21],
    [92, 19],
  ],
  [
    [65, 17.5],
    [112, 26],
  ],
  [
    [124, 14],
    [78, 34],
  ],
  [
    [124, 14],
    [51, 28],
  ],
  [
    [124, 14],
    [124, 35],
  ],
  [
    [124, 14],
    [125, 45],
  ],
];
export const loads = tips.flatMap((tip, cycle) => {
  const start = starts[cycle],
    duration = (tip - start) / 2;
  const side = cycle % 2 ? 1 : -1;
  const shot = cycle % 2 ? [119, 34] : [84, 30];
  return pickups[cycle].map(([x, y], half) => {
    const from = start + half * duration;
    const human = cycle >= 2 && half === 0;
    const face = human ? Math.PI / 2 : 0;
    const pickup = from + duration * 0.23;
    const aim = Math.atan2(72 + side * 17 * Math.cos(angleLimit) - shot[1], 83 - shot[0]);
    const count = half ? 2 : 3;
    const pieces = Array.from({ length: count }, (_, i) => ({
      kind: human && i === 1 ? "nectar" : "pollen",
      slot: half ? i + 3 : i,
      offset: (i - (count - 1) / 2) * 3.75,
      launch: from + duration - 1.17 - (count - 1 - i) * 0.92,
    }));
    return {
      cycle,
      from,
      tip,
      side,
      human,
      pickup,
      x,
      y,
      face,
      shot,
      aim,
      pieces,
      release: from + 1.25,
    };
  });
});

const startPose = { x: 132, y: 14, yaw: 0, travel: 0 };
function blend(a, b, u) {
  const k = smooth(u),
    diff = b.yaw - a.yaw;
  return {
    x: mix(a.x, b.x, k),
    y: mix(a.y, b.y, k),
    yaw: a.yaw + k * Math.atan2(Math.sin(diff), Math.cos(diff)),
    travel: a.travel + k * Math.hypot(b.x - a.x, b.y - a.y),
  };
}
export function robotPose(t) {
  let pose = startPose;
  for (const load of loads) {
    const { from, pickup, x, y, face, shot, aim, pieces } = load;
    if (t <= from) return pose;
    pose = blend(pose, { x, y, yaw: face }, (t - from) / (pickup - from));
    if (t < pickup + 0.36) return pose;
    const ready = pieces[0].launch - 0.25;
    pose = blend(
      pose,
      { x: shot[0], y: shot[1], yaw: aim },
      (t - pickup - 0.36) / (ready - pickup - 0.36),
    );
    if (t < ready) return pose;
  }
  return blend(pose, startPose, (t - 151) / 6);
}

// Give each of the opening captions several seconds on screen. After the
// viewer has seen one cycle, the captions follow each driver-controlled load.
const opening = [
  [0, "Autonomous", "Code drives 17670 for the first 30 seconds. Follow the yellow pollen."],
  [3, "First shots", "Watch the balls arc into the raised blue basket."],
  [6, "Collect again", "One load was too light. We need more pollen to tip the hive."],
  [9, "Fill the basket", "Two more shots add weight to the high side of the hive."],
  [12, "First tip", "The hive swings over. That earns 20 points and raises a new target."],
  [15, "Change targets", "Now 17670 aims for the blue basket on the far side."],
  [18, "Build up weight", "Pollen stays in the basket until there’s enough weight to tip it."],
  [21, "One more trip", "The robot can hold up to four pieces at a time."],
  [24, "Second volley", "Watch the far basket as the last shots land."],
  [27, "Two tips", "That’s 40 points from hive tips before the drivers take over."],
  [
    AUTO,
    "Controller handoff",
    "The robots stop for eight seconds. Drivers pick up their controllers for two minutes of teleop.",
  ],
];

export function commentary(t) {
  if (t < TELEOP) return opening.findLast(([start]) => start <= t).slice(1);
  if (t >= END)
    return ["Full time", "Two tips in autonomous and four in teleop earned 120 points from the hive."];
  if (t >= 152)
    return ["Back to base", "17670 returns to the blue loading zone to park before time runs out."];
  if (t >= 98 && t < 102)
    return ["One minute left", "Flowers are open for scoring. Watch 17670 stay focused on the hive."];
  const load = loads.findLast((l) => l.from <= t);
  const count = pointsAt(t);
  if (t >= load.tip)
    return ["Hive tip " + count, "The weight tips the hive for 20 points. The other basket swings up."];
  if (t < load.pickup + 1) {
    if (load.human)
      return ["Human player", "The player on the right feeds blue nectar into the loading zone."];
    return [
      "Collect",
      "The front roller pulls yellow pollen off the floor. A robot can carry up to four pieces.",
    ];
  }
  if (t < load.pieces[0].launch - 0.8)
    return [
      "Line up",
      "17670 turns toward the raised blue basket. The transfer wheels feed the launcher.",
    ];
  return ["Shoot", "Watch the arc into the high basket. Each ball adds weight to that side."];
}
