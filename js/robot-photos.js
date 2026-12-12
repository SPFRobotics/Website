const VIEWS = {
  front: [1700, 1500, "Our robot seen from the front corner"],
  back: [1280, 1500, "Our robot seen from behind"],
  top: [1280, 1300, "Our robot seen from above"],
};
const STEPS = [
  { view: "front" },
  {
    view: "front",
    parts: [
      [
        [240, 775],
        [290, 775],
        [430, 850],
        [500, 850],
        [560, 800],
        [620, 800],
        [628, 1010],
        [600, 1195],
        [505, 1198],
        [395, 1118],
        [392, 930],
        [345, 905],
        [240, 830],
      ],
    ],
    cue: `<path class="go" d="M170 1270C290 1250 400 1180 470 1060S560 900 700 800"/><path class="tip" d="m652 798 52-2-18 48"/>`,
  },
  {
    view: "front",
    parts: [
      [
        [168, 962],
        [330, 948],
        [372, 940],
        [400, 960],
        [402, 1100],
        [300, 1088],
        [170, 1074],
      ],
      [
        [648, 1176],
        [825, 1288],
        [826, 1458],
        [735, 1500],
        [604, 1500],
        [602, 1400],
        [622, 1290],
      ],
    ],
    cue: `<path class="go" d="M110 1180C220 1200 320 1180 420 1130"/><path class="go" d="M560 1420C560 1330 530 1240 490 1170"/>`,
  },
  {
    view: "top",
    parts: [
      [
        [540, 262],
        [685, 262],
        [690, 560],
        [640, 660],
        [495, 660],
        [485, 552],
        [540, 520],
      ],
    ],
    cue: `<path class="go" d="M860 860C830 720 740 630 610 612S470 640 440 700"/><path class="tip" d="m432 648 4 56 50-24"/>`,
  },
  {
    view: "top",
    parts: [
      [
        [240, 625],
        [300, 662],
        [620, 645],
        [628, 1090],
        [400, 1088],
        [340, 1066],
        [150, 1062],
        [88, 975],
        [162, 870],
        [166, 780],
        [188, 690],
      ],
    ],
    cue: `<circle class="spin" cx="318" cy="765" r="112"/><circle class="spin" cx="508" cy="750" r="112"/>`,
  },
  {
    view: "back",
    parts: [
      [
        [318, 290],
        [468, 270],
        [484, 488],
        [336, 492],
        [312, 380],
      ],
    ],
    cue: `<path class="look" d="M386 320 40 120M386 320 60 560"/><circle class="spin" cx="386" cy="318" r="30"/>`,
  },
  {
    view: "top",
    parts: [
      [
        [92, 128],
        [414, 110],
        [474, 335],
        [190, 335],
        [105, 200],
      ],
      [
        [732, 145],
        [1052, 126],
        [1008, 388],
        [742, 392],
      ],
    ],
  },
  {
    view: "front",
    parts: [
      [
        [812, 1210],
        [880, 1140],
        [905, 1092],
        [1040, 1112],
        [1112, 1170],
        [1114, 1262],
        [1088, 1350],
        [1042, 1442],
        [980, 1460],
        [900, 1424],
        [815, 1320],
      ],
      [
        [1325, 1010],
        [1350, 968],
        [1440, 942],
        [1512, 968],
        [1533, 1060],
        [1503, 1182],
        [1440, 1208],
        [1346, 1162],
        [1316, 1100],
      ],
    ],
    cue: `<circle class="spin" cx="985" cy="1275" r="205"/><circle class="spin" cx="1440" cy="1075" r="140"/>`,
  },
];
export function photos(stage) {
  // one soft-edged mask per mechanism keeps it bright while the rest of the photo dims
  function mask(v, parts) {
    const [w, h] = VIEWS[v];
    const shapes = parts.map((p) => `<polygon points="${p.join(" ")}"/>`).join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
        <filter id="f" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
        <g filter="url(#f)">${shapes}</g>
      </svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  function shot([view, [w, h, alt]]) {
    const src = `images/robot/${view}.webp`;
    const highlights = [],
      cues = [];
    STEPS.forEach((step, i) => {
      if (step.view !== view) return;
      if (step.parts) {
        const image = mask(view, step.parts);
        highlights.push(
          `<img class="lit" data-s="${i}" src="${src}" alt="" style='-webkit-mask-image:${image};mask-image:${image}'>`,
        );
      }
      if (step.cue) cues.push(`<g data-s="${i}">${step.cue}</g>`);
    });
    const lines =
      view === "front"
        ? '<img class="lines" src="images/robot/front-lines.webp" alt=""><i class="scan"></i>'
        : "";
    return `<div class="shot" data-view="${view}" style="aspect-ratio:${w}/${h}">
      <img class="base" src="${src}" width="${w}" height="${h}" alt="${alt}">
      ${highlights.join("")}${lines}
      <svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${cues.join("")}</svg>
    </div>`;
  }
  stage.innerHTML = `<div class="cam">${Object.entries(VIEWS).map(shot).join("")}</div>`;
  const cam = stage.querySelector(".cam");
  let now = -1;
  // fit the whole photo, or move in on the mechanism
  const aim = () => {
    const s = STEPS[Math.max(0, now)],
      [w, h] = VIEWS[s.view],
      W = stage.clientWidth,
      H = stage.clientHeight,
      fit = Math.min((W * 0.84) / w, (H * 0.84) / h);
    let k = fit,
      cx = w / 2,
      cy = h / 2;
    if (s.parts) {
      const p = s.parts.flat(),
        xs = p.map((q) => q[0]),
        ys = p.map((q) => q[1]),
        a = Math.min(...xs),
        b = Math.max(...xs),
        c = Math.min(...ys),
        d = Math.max(...ys);
      k = Math.min(fit * 1.75, (W * 0.74) / (b - a), (H * 0.74) / (d - c));
      k = Math.max(k, fit);
      cx += ((a + b) / 2 - cx) * Math.min(1, (k / fit - 1) / 0.5);
      cy += ((c + d) / 2 - cy) * Math.min(1, (k / fit - 1) / 0.5);
    }
    for (const el of cam.querySelectorAll(".shot")) {
      const [vw] = VIEWS[el.dataset.view];
      el.style.width = `${vw * fit}px`;
      if (el.dataset.view === s.view)
        el.style.transform = `translate(${(W / 2 - cx * k).toFixed(1)}px, ${(H / 2 - cy * k).toFixed(1)}px) scale(${(k / fit).toFixed(3)})`;
    }
  };
  const render = (i) => {
    if (i === now) return;
    now = i;
    const s = STEPS[i];
    aim();
    stage.classList.toggle("focus", !!s.parts);
    cam.querySelectorAll(".shot").forEach((el) => el.classList.toggle("on", el.dataset.view === s.view));
    cam
      .querySelectorAll(".lit, g[data-s]")
      .forEach((el) => el.classList.toggle("on", +el.dataset.s === i));
  };
  new ResizeObserver(() => aim()).observe(stage);
  new IntersectionObserver(
    ([e], io) => {
      if (e.isIntersecting) {
        stage.classList.add("built");
        io.disconnect();
      }
    },
    { threshold: 0.35 },
  ).observe(stage);
  return render;
}
