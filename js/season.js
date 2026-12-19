// One bridge from the site's existing content file into the season modules.
import { setupReplay } from "./replay.js";
import { setupTour } from "./robot.js";

const calm = () => document.documentElement.classList.contains("calm");
function near(element, callback) {
  // On touch devices, skip scenes that only pass through during a fast swipe.
  let timer;
  function load() {
    observer.disconnect();
    callback();
  }
  const observer = new IntersectionObserver(
    (entries) => {
      clearTimeout(timer);
      if (!entries[entries.length - 1].isIntersecting) return;
      if (window.RR_LIGHT) timer = setTimeout(load, 120);
      else load();
    },
    { rootMargin: window.RR_LIGHT ? "-54px 0px -62px" : "360px 0px" },
  );
  observer.observe(element);
}

setupReplay(document.querySelector("#field-wrap"), { robot: ROBOT_FIELD }, near, calm);
setupTour(document.querySelector("#tour"), ROBOT_3D, near, calm);

// The sketch and the finished build have matching outlines. Use a native
// range so the reveal also works with arrow keys and touch.
const photo = document.querySelector(".season-photo");
const compare = photo.querySelector("input");
function reveal() {
  const percent = compare.value;
  photo.style.setProperty("--split", percent + "%");
  compare.setAttribute("aria-valuetext", percent + "% drawing, " + (100 - percent) + "% photograph");
}
compare.oninput = reveal;
reveal();
photo.querySelector(".drawing").hidden = photo.querySelector(".compare").hidden = false;
