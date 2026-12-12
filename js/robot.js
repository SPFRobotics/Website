// Viewpoints use the same order as the annotated photos. The first five
// also have positions on the game piece's path (0 = field, 1 = airborne).
const views = [
  {
    label: "Full robot",
    title: "From floor to hive",
    at: 0,
    text: "Scroll or press Play path to ride along. Our robot takes in a ball at the front and sends it out through the top.",
  },
  {
    label: "Intake",
    title: "Grip the ball",
    at: 0.235,
    text: "Flexible tubing turns toward the inside of the robot. It bends around the ball and pulls it off the tiles.",
  },
  {
    label: "Wedges",
    title: "Guide it in",
    at: 0.104,
    text: "The blue wedges catch balls near the edges of the robot and guide them between the wheels.",
  },
  {
    label: "Transfer",
    title: "Lift it up",
    at: 0.435,
    text: "A second set of tubing wheels grips the ball from both sides and lifts it out of storage toward the launchers.",
  },
  {
    label: "Launcher",
    title: "Send it flying",
    at: 0.765,
    text: "The ball rolls under a spinning wheel. A curved plate holds it against the wheel until it exits upward toward the hive.",
  },
  {
    label: "Camera",
    title: "Find the target",
    text: "Our Limelight camera looks out over the frame. Its view helps the software line up the robot for a shot.",
  },
  {
    label: "Hubs",
    title: "Run the robot",
    text: "The Control Hub runs our code. The Expansion Hub connects more motors, sensors and servos.",
  },
  {
    label: "Drive",
    title: "Slide sideways",
    text: "Angled rollers on the four mecanum wheels let us slide across the field while the robot keeps facing the hive.",
  },
];

function viewAt(t) {
  if (t < 0.065) return 0;
  if (t < 0.16) return 2;
  if (t < 0.31) return 1;
  return t < 0.59 ? 3 : 4;
}

export function setupTour(box, url, near, calm) {
  const stage = box.querySelector(".stage"),
    controls = box.querySelector(".choices");
  const slider = box.querySelector("input"),
    play = box.querySelector("#follow");
  const help = box.querySelector(".tour-help"),
    panel = box.querySelector(".tour-panel");
  const pieces = box.querySelectorAll("[data-piece]");
  let position = 0,
    index = -1,
    kind = "pollen",
    viewer,
    photo,
    playing = false,
    seen = false;
  let frame,
    previous = 0;
  const buttons = views.map((view, i) => {
    const button = document.createElement("button");
    button.textContent = view.label;
    button.type = "button";
    button.onclick = () => {
      pause();
      select(i, view.at ?? position, true);
      play.textContent = "Play path";
      viewer?.reset();
    };
    controls.append(button);
    return button;
  });
  function select(i, t, force = false) {
    const changed = index !== i;
    index = i;
    position = t;
    slider.value = Math.round(t * 1000);
    slider.setAttribute("aria-valuetext", views[i].title + " · " + Math.round(100 * t) + "%");
    if (changed || force) {
      const view = views[i];
      box.querySelector("h3").textContent = view.title;
      box.querySelector(".description p").textContent = view.text;
      buttons.forEach((b, n) => b.setAttribute("aria-pressed", n === i));
      photo?.(i);
    }
    viewer?.update(i, t, kind);
  }
  function seek(t) {
    select(viewAt(t), t);
    if (!playing) play.textContent = t >= 1 ? "Replay" : "Play path";
  }
  function pause() {
    playing = false;
    cancelAnimationFrame(frame);
    play.textContent = position >= 1 ? "Replay" : "Play path";
  }
  function advance(now) {
    const seconds = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    seek(Math.min(1, position + seconds / 12));
    if (position === 1) pause();
    else frame = requestAnimationFrame(advance);
  }
  play.onclick = () => {
    if (playing) return pause();
    if (position >= 1 || index > 4) seek(0);
    playing = true;
    play.textContent = "Pause";
    previous = performance.now();
    frame = requestAnimationFrame(advance);
  };
  slider.oninput = () => {
    pause();
    seek(+slider.value / 1000);
  };
  pieces.forEach(
    (button) =>
      (button.onclick = () => {
        kind = button.dataset.piece;
        pieces.forEach((b) => b.setAttribute("aria-pressed", b === button));
        if (index > 4) seek(0);
        else select(index, position);
      }),
  );

  // The page scrolls normally. An extra stretch of page exists only when
  // the whole interactive panel fits below the header and motion is on.
  let scrollFrame,
    lastScroll = window.scrollY;
  function layout() {
    const sticky = !!viewer && !calm() && panel.offsetHeight < innerHeight - 96;
    box.classList.toggle("guided", sticky);
    if (viewer) {
      help.textContent =
        (sticky ? "Scroll or drag the slider" : "Drag the slider") +
        " to trace an approximate route through the CAD model.";
    }
  }
  function scroll() {
    scrollFrame = 0;
    if (!viewer || !seen || !box.classList.contains("guided")) return;
    const r = box.getBoundingClientRect(),
      top = parseFloat(getComputedStyle(panel).top);
    const span = r.height - panel.offsetHeight;
    if (span <= 0 || r.top > top + 12 || r.top < top - span - 12) return;
    if (Math.abs(scrollY - lastScroll) < 2) return;
    lastScroll = scrollY;
    pause();
    seek(Math.max(0, Math.min(1, (top - r.top) / span)));
  }
  addEventListener(
    "scroll",
    () => {
      if (!scrollFrame) scrollFrame = requestAnimationFrame(scroll);
    },
    { passive: true },
  );
  addEventListener("resize", layout);
  new ResizeObserver(layout).observe(panel);
  document.addEventListener("calmchange", () => {
    if (calm()) pause();
    layout();
    viewer?.reset();
  });
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (!seen) pause();
    viewer?.setVisible(seen);
  }).observe(stage);
  async function fallback() {
    pause();
    viewer = null;
    box.classList.remove("guided");
    box.querySelector(".piece-select").hidden = box.querySelector(".path-control").hidden = true;
    const { photos } = await import("./robot-photos.js");
    photo = photos(stage);
    help.textContent = "Photo tour · Choose a part to see it highlighted.";
    views[0].text =
      "Blue wedges guide each ball to the intake. Choose a mechanism below to take a closer look.";
    select(index, position, true);
  }
  select(0, 0);
  near(stage, async () => {
    // The lightweight tour supports phones. Respect browser data-saving preferences.
    const PHONE_3D = true;
    const net = navigator.connection;
    const lite =
      (!PHONE_3D && matchMedia("(max-width: 700px)").matches) ||
      net?.saveData ||
      /2g/.test(net?.effectiveType ?? "");
    if (!url || lite) return fallback();
    try {
      const { createViewer } = await import("./robot-viewer.js");
      viewer = await createViewer(stage, url, calm, fallback);
      box.querySelector(".piece-select").hidden = box.querySelector(".path-control").hidden = false;
      viewer.setVisible(seen);
      select(index, position, true);
      layout();
    } catch (error) {
      console.warn("Using the robot photos", error);
      fallback();
    }
  });
}
