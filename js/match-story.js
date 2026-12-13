// Turn the recorded events into commentary for someone who has never seen
// the game: captions, a running event feed, jump points and the pace of the
// guided replay, which slows down for the moments worth watching.
import { AUTO, TELEOP, END, ENDGAME, HAND_TIME, smooth, scoreAt } from "./match-sim.js";

const name = { red: "Red", blue: "Blue" };

// The match clock counts down within each period, like the broadcast.
export function clock(time) {
  const [label, end] =
    time < AUTO
      ? ["Auto", AUTO]
      : time < TELEOP
        ? ["Break", TELEOP]
        : time < END
          ? ["Driving", END]
          : ["Final", END];
  const left = Math.max(0, Math.ceil(end - time - 1e-6));
  return { label, text: Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0") };
}

export function story(data) {
  const ev = data.events;
  const ours = (e) => e.robot === 0;
  const tips = ev.filter((e) => e.type === "tip");
  const blueTips = tips.filter((e) => e.side === "blue");
  const redTips = tips.filter((e) => e.side === "red");
  const loads = ev.filter((e) => e.type === "load");
  const firstLoad = loads.find((e) => e.side === "blue") ?? loads[0];
  const firstShot = ev.find((e) => e.type === "shot" && ours(e));
  const flowers = ev.filter((e) => e.type === "flower" && e.side);
  const firstFlower = flowers.find((e) => e.side === "blue") ?? flowers[0];
  const left = ev.filter((e) => e.type === "leave").length;
  const parkedAuto = ev.filter((e) => e.type === "park" && e.t <= AUTO + 0.01).length;
  const final = scoreAt(ev, END + 1);
  const cells = ev.filter((e) => e.type === "cell");
  const flowerPoints = ev.filter((e) => e.type === "flowerOwned" || e.type === "bottomNectar");
  const sum = (list, side) => list.filter((e) => e.side === side).reduce((s, e) => s + e.points, 0);
  const winner = final.blue === final.red ? null : final.blue > final.red ? "blue" : "red";

  const beats = [
    {
      t: 0,
      title: "Autonomous",
      text: "For the first 30 seconds the robots drive themselves. Ours, 17670, is the blue robot with the honey ring. It starts with 4 yellow pollen.",
    },
  ];
  if (firstShot)
    beats.push({
      t: firstShot.t - 0.6,
      title: "First shots",
      text: "A flywheel flicks each ball up in a high arc into the blue hive’s raised cell. Watch the cell fill up.",
    });
  const firstTip = blueTips[0];
  if (firstTip)
    beats.push({
      t: firstTip.t - 1.2,
      title: "Hive tip, +20",
      text: "Enough weight in the raised cell and the hive swings over like a see-saw. The balls spill onto the field and the other cell rises. Every tip is 20 points.",
    });
  if (redTips[0] && (!firstTip || redTips[0].t - firstTip.t > 0.4))
    beats.push({
      t: redTips[0].t - 0.4,
      title: "Red tips too",
      text: "Red’s hive, on the far side of the frame, goes over as well. Now both alliances aim for the cell that just went up.",
    });
  const secondTip = blueTips[1];
  if (secondTip && secondTip.t < AUTO)
    beats.push({
      t: secondTip.t - 1,
      title: "Two tips in autonomous",
      text: "Blue refills the cell that just went up and tips the hive again before the robots stop: 40 points without a driver touching a controller.",
      side: "blue",
    });
  if (firstLoad && firstLoad.t < AUTO)
    beats.push({
      t: firstLoad.t - HAND_TIME - 0.4,
      title: "The human player",
      text: "Each tip earns a nectar. The human player carries it from the rack and sets it in the loading zone. Nectar weighs twice as much as pollen, so it fills a cell quickly.",
    });
  beats.push({
    t: AUTO,
    title: "Autonomous ends",
    text: `${left} robots drove off the wall for 3 points each, and ${parkedAuto} parked in a loading zone for 5 more.`,
  });
  beats.push({
    t: AUTO + 1.5,
    title: "8 second break",
    text: "Drivers pick up their controllers. Two drivers per alliance steer from behind the wall.",
  });
  beats.push({
    t: TELEOP,
    title: "Driver control",
    text: "Two minutes of driving. Robots sweep up loose pollen and their own nectar, then line up in front of their hive’s raised cell to shoot. Every refill means another tip.",
  });
  const lines = [
    (s, n) => `${name[s]} tips its hive for the ${ordinal(n)} time: 20 more points.`,
    (s) => `Over it goes. ${name[s]}’s raised cell was heavy enough to flip the hive.`,
    (s) => `${name[s]} scores another tip. The balls that spill out are free to pick up again.`,
  ];
  for (const [i, tip] of tips.entries()) {
    if (tip.t < TELEOP) continue;
    beats.push({
      t: tip.t - 0.8,
      title: `${name[tip.side]} tip, +20`,
      text: lines[i % lines.length](tip.side, tip.count),
      side: tip.side,
    });
  }
  beats.push({
    t: ENDGAME,
    title: "The last minute",
    text: "The human players bring in all their remaining nectar, and the flowers open. A ball dropped in the top stacks inside the flower.",
  });
  if (firstFlower)
    beats.push({
      t: firstFlower.t - 1.6,
      title: "Claiming a flower",
      text: `${name[firstFlower.side]}’s partner robot lobs nectar into a flower. Whoever has the highest nectar owns it and scores 2 for every ball inside.`,
    });
  beats.push({
    t: END - 13,
    title: "Heading home",
    text: "Robots race back to their loading zones. Parking at the buzzer is worth 5 points each.",
  });
  beats.push({
    t: END,
    title: winner
      ? `${name[winner]} wins ${Math.max(final.red, final.blue)}–${Math.min(final.red, final.blue)}`
      : "A tie",
    text: `Hive tips: blue ${final.tips.blue}, red ${final.tips.red}. Balls left in the raised cells added ${sum(cells, "blue")} for blue and ${sum(cells, "red")} for red, and flowers added ${sum(flowerPoints, "blue")} and ${sum(flowerPoints, "red")}.`,
  });
  beats.sort((a, b) => a.t - b.t);

  // The running feed.
  const feed = [];
  for (const e of ev) {
    if (e.type === "tip")
      feed.push({ t: e.t, side: e.side, text: `${name[e.side]} hive tip`, points: 20 });
    else if (e.type === "load")
      feed.push({ t: e.t, side: e.side, text: `${name[e.side]} nectar loaded` });
    else if (e.type === "flower" && e.side)
      feed.push({ t: e.t, side: e.side, text: `${name[e.side]} nectar in a flower` });
    else if (e.type === "leave" && ours(e))
      feed.push({ t: e.t, side: "blue", text: "17670 leaves the wall", points: 3 });
    else if (e.type === "park" && ours(e))
      feed.push({ t: e.t, side: "blue", text: "17670 parked", points: 5 });
  }

  // Slow motion windows for the guided pace: [from, to, rate].
  const windows = [[AUTO, TELEOP, 2.6]];
  if (firstShot) windows.push([firstShot.t - 1, firstShot.t + 2.2, 0.45]);
  for (const tip of blueTips) windows.push([tip.t - 2, tip.t + 1.4, 0.38]);
  for (const tip of redTips) windows.push([tip.t - 1.2, tip.t + 1, 0.55]);
  if (firstLoad) windows.push([firstLoad.t - HAND_TIME - 0.3, firstLoad.t + 0.8, 0.5]);
  if (firstFlower) windows.push([firstFlower.t - 1.8, firstFlower.t + 1, 0.42]);
  function rate(time) {
    let r = 0.8;
    for (const [a, b, slow] of windows) {
      const w = smooth((time - a + 0.6) / 0.6) * (1 - smooth((time - b) / 0.6));
      if (w > 0) r = slow < 1 ? Math.min(r, r + (slow - r) * w) : r + (slow - r) * w;
    }
    return r;
  }

  const moments = {
    opening: 0,
    tip: firstTip ? Math.max(0, firstTip.t - 4) : 0,
    human: firstLoad ? Math.max(0, firstLoad.t - HAND_TIME - 1) : TELEOP,
    driving: TELEOP - 0.5,
    endgame: ENDGAME - 1,
    flower: firstFlower ? firstFlower.t - 3 : ENDGAME,
    final: END - 14,
  };
  const marks = [
    ...tips.map((e) => ({ t: e.t, kind: e.side })),
    { t: AUTO, kind: "phase" },
    { t: TELEOP, kind: "phase" },
    { t: ENDGAME, kind: "phase" },
  ];
  return {
    beat: (time) => beats.findLast((b) => b.t <= time + 1e-6) ?? beats[0],
    feed: (time) =>
      feed
        .filter((f) => f.t <= time)
        .slice(-4)
        .reverse(),
    tipNear: (time) => tips.findLast((e) => e.t <= time && time - e.t < 2.4),
    rate,
    moments,
    marks,
  };
}

function ordinal(n) {
  return (
    ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth"][n - 1] ??
    n + "th"
  );
}
