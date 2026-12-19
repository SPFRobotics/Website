// Chapters in scroll order. photo is the matching step in robot-photos.js.
const views = [
  {
    id: "full",
    photo: 0,
    label: "Full robot",
    title: "From floor to hive",
    text: "Balls come in at the front and cross the robot on one level. A bar sorts yellow pollen from our blue nectar, and each leaves from its own launcher.",
  },
  {
    id: "wedges",
    photo: 2,
    label: "Wedges",
    title: "Guide it in",
    text: "The blue wedges catch balls near the edges of the robot and steer them toward the middle of the intake.",
  },
  {
    id: "intake",
    photo: 1,
    label: "Intake",
    title: "Grip the ball",
    text: "Surgical tubing on a green hub spins toward the robot and pulls the ball off the tiles. Walls behind it funnel every ball to one side, where the transfer takes over.",
  },
  {
    id: "transfer",
    photo: 3,
    label: "Transfer",
    title: "Sort by size",
    text: "Tubing rollers push the ball toward the back. Nectar is too tall to fit under a diagonal bar, so it slides along it to the nectar launcher. Shorter pollen rolls underneath to the pollen launcher. Both stay on the same level the whole way.",
  },
  {
    id: "launcher",
    photo: 4,
    label: "Launcher",
    title: "Wait, then fire",
    text: "Each ball waits behind its own gate until we are lined up with the hive. Then the gate opens and the ball rolls under a fast flywheel, which sends it up toward the hive with front spin.",
  },
  {
    id: "flower",
    photo: 0,
    label: "Flower ramp",
    title: "Empty a flower",
    text: "A flower holds a stack of pollen that only comes out of the bottom. Two servos swing our ramp down in front of the robot, and we drive in until it slides under the flower's middle ring. The intake pulls the balls out one at a time while the stack drops, then we back out and the ramp swings up.",
  },
  {
    id: "camera",
    photo: 5,
    label: "Camera",
    title: "Find the target",
    text: "Our Limelight camera looks out over the frame. It reads the AprilTags under each hive cell so the code can line up a shot.",
  },
  {
    id: "hubs",
    photo: 6,
    label: "Hubs",
    title: "Run the robot",
    text: "The Control Hub runs our code. The Expansion Hub connects more motors, sensors and servos.",
  },
  {
    id: "drive",
    photo: 7,
    label: "Drive",
    title: "Slide sideways",
    text: "Angled rollers on the four mecanum wheels let us slide across the field while the robot keeps facing its target.",
  },
  {
    id: "explore",
    photo: 0,
    label: "Look around",
    title: "Your turn",
    text: "Drag to turn or tilt the robot. Pinch or use + and − to zoom. Tap a part to identify it.",
  },
];

export function setupTour(box, url, near, calm) {
  const stage = box.querySelector(".stage"),
    list = box.querySelector(".tour-steps");
  const play = box.querySelector("#follow"),
    help = box.querySelector(".tour-help");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let index = -1,
    viewer,
    photo,
    seen = false;

  // One block of text per chapter. Scrolling it to the middle of the screen
  // shows that chapter.
  const steps = views.map((view) => {
    const step = document.createElement("article");
    step.className = "step";
    const part = document.createElement("span");
    part.className = "step-part";
    part.textContent = view.label;
    const title = document.createElement("h3");
    title.textContent = view.title;
    const text = document.createElement("p");
    text.textContent = view.text;
    const body = document.createElement("div");
    body.append(part, title, text);
    step.append(body);
    list.append(step);
    return step;
  });
  const jump = document.createElement("select");
  jump.className = "tour-jump";
  jump.setAttribute("aria-label", "Jump to a robot view");
  jump.add(new Option("Jump to a robot view", ""));
  views.forEach((view, i) => jump.add(new Option(view.label, String(i))));
  jump.onchange = () => {
    if (!jump.value) return;
    const i = Number(jump.value);
    jump.value = "";
    go(i);
    steps[i].tabIndex = -1;
    steps[i].focus({ preventScroll: true });
  };
  box.before(jump);
  function go(i) {
    const step = steps[i];
    const offset = stacked.matches
      ? header.offsetHeight + pinned.offsetHeight
      : (innerHeight - step.offsetHeight) / 2;
    const top = step.getBoundingClientRect().top + scrollY - offset;
    const instant = reduced.matches || calm() || Math.abs(top - scrollY) > innerHeight * 1.5;
    scrollTo({ top, behavior: instant ? "instant" : "smooth" });
    select(i);
  }
  function label() {
    // Calm and the photo tour show still frames, so there is nothing to play.
    play.hidden = !viewer || calm();
    stage.closest(".tour").classList.toggle("exploring", views[index]?.id === "explore");
    play.textContent = viewer && !viewer.playing ? "Play" : "Pause";
  }
  function select(i) {
    if (i === index) return;
    index = i;
    steps.forEach((step, n) => step.classList.toggle("is-active", n === i));
    stage.dataset.chapter = views[i].id;
    photo?.(views[i].photo);
    viewer?.setChapter(views[i].id);
    label();
  }
  play.onclick = () => {
    if (!viewer) return;
    if (viewer.playing) viewer.pause();
    else viewer.resume();
    label();
  };

  // Side by side, the card nearest 55% of the screen height is the chapter.
  // Stacked, it is the card that fills most of the space under the robot.
  let frame = 0;
  const pinned = box.querySelector(".tour-stage");
  const stacked = matchMedia("(max-width: 900px) and (min-height: 501px), (max-width: 600px)");
  function track() {
    frame = 0;
    const wide = !stacked.matches;
    const top = wide ? 0 : pinned.getBoundingClientRect().bottom;
    const bottom = document.querySelector(".tabbar")?.getBoundingClientRect().top ?? innerHeight;
    let best = index < 0 ? 0 : index,
      score = -Infinity;
    steps.forEach((step, i) => {
      const r = step.getBoundingClientRect();
      const value = wide
        ? -Math.abs((r.top + r.bottom) / 2 - bottom * 0.55)
        : Math.min(r.bottom, bottom) - Math.max(r.top, top);
      if (value > score) [score, best] = [value, i];
    });
    if (best !== index) select(best);
  }
  addEventListener("scroll", () => (frame ||= requestAnimationFrame(track)), { passive: true });
  // The sticky robot sits below the site header.
  const header = document.querySelector(".top");
  function measure() {
    if (header) document.documentElement.style.setProperty("--top-h", header.offsetHeight + "px");
    track();
  }
  addEventListener("resize", measure);
  measure();
  document.addEventListener("calmchange", () => {
    viewer?.reset();
    label();
  });
  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    viewer?.setVisible(seen && !document.hidden);
  }).observe(stage);
  document.addEventListener("visibilitychange", () => viewer?.setVisible(seen && !document.hidden));
  async function fallback() {
    viewer?.setVisible(false);
    viewer = null;
    const { photos } = await import("./robot-photos.js");
    photo = photos(stage);
    // The photo tour can't be turned, so it ends at the drive.
    const last = views.findIndex((view) => view.id === "explore");
    if (last >= 0 && steps[last]) {
      steps.splice(last, 1)[0].remove();
      jump.remove(last + 1);
    }
    help.textContent = "Photo tour. Each step highlights the part in a photo of the robot.";
    if (index >= steps.length) select(steps.length - 1);
    else photo(views[index].photo);
    label();
  }
  select(Math.max(0, index));
  near(stage, async () => {
    const net = navigator.connection;
    if (!url || net?.saveData || /2g/.test(net?.effectiveType ?? "")) return fallback();
    try {
      const { createViewer } = await import("./robot-viewer.js");
      viewer = await createViewer(stage, url, {
        calm,
        onFailure: fallback,
        onPick: (id) => go(views.findIndex((v) => v.id === id)),
        label: (id) => views.find((v) => v.id === id).label,
      });
      viewer.setVisible(seen && !document.hidden);
      viewer.setChapter(views[index].id);
      help.textContent =
        "Drag the robot to turn it, or select a part to jump to it. The route through the CAD model is approximate.";
      label();
    } catch (error) {
      console.warn("Using the robot photos", error);
      fallback();
    }
  });
}
