// Refresh the checked-in HTML for browsers and crawlers with scripts disabled.
// This is optional when serving the site. Live edits still come from content.js.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const render = runInNewContext(
  read("js/content.js") +
    "\n" +
    read("js/markup.js") +
    "\npage=>siteMarkup(page,{TEAM,MENU,ROSTER,SPONSORS})",
);
const blocks = {
  "header.top": ['<header class="top">', "</header>"],
  footer: ["<footer>", "</footer>"],
  "#leads": ['<ul class="roster lead" id="leads">', "</ul>"],
  "#members": ['<ul class="roster" id="members">', "</ul>"],
  "[data-sponsors]": ['<ul class="backers" data-sponsors>', "</ul>"],
  "#sponsor-list": ['<ul class="who" id="sponsor-list">', "</ul>"],
};
for (const file of readdirSync(root).filter((f) => f.endsWith(".html"))) {
  const original = read(file);
  let html = original;
  const templates = render(file);
  for (const [name, [open, close]] of Object.entries(blocks)) {
    const start = html.indexOf(open);
    if (start < 0) continue;
    const end = html.indexOf(close, start);
    if (end < 0) throw new Error(file + " missing " + close);
    html = html.slice(0, start + open.length) + templates[name]() + html.slice(end);
  }
  if (original !== html) {
    if (process.argv.includes("--check")) throw new Error(file + " needs node tools/sync-html.mjs");
    writeFileSync(root + file, html);
  }
}
