// Shared by the live site and tools/sync-html.mjs. These functions only
// produce strings, so refreshing the plain HTML never needs a browser.
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

function siteMarkup(page, { TEAM, MENU, ROSTER, SPONSORS }) {
  function link([name, url], cls = "") {
    const current = url === page ? ' aria-current="page"' : "";
    return `<a${cls ? ' class="' + cls + '"' : ""} href="${esc(url)}"${current}>${esc(name)}</a>`;
  }
  function menuItem([name, to]) {
    if (!Array.isArray(to)) return link([name, to]);
    const active = to.some(([, href]) => href === page);
    return `<div class="drop${active ? " on" : ""}">
        <button class="drop-btn" aria-expanded="false">${esc(name)}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button>
        <div class="drop-menu">${to.map((item) => link(item)).join("")}</div>
      </div>`;
  }
  const mark = '<img class="mark" src="images/mark.svg" width="42" height="42" alt="">';
  const contact = ["Contact us", "contact.html"];
  const flat = MENU.flatMap((item) => (Array.isArray(item[1]) ? item[1] : [item]));
  const header = `
  <div class="bar">
    <a class="brand" href="index.html" aria-label="${esc(TEAM.name)} ${TEAM.number}, home">${mark}<span>${esc(TEAM.name)}</span><small>${TEAM.number}</small></a>
    <button class="menu-btn" aria-expanded="false" aria-controls="nav"><span class="menu-bars" aria-hidden="true"></span>Menu</button>
    <nav id="nav" aria-label="Main">
      ${MENU.map(menuItem).join("\n      ")}
      ${link(contact, "btn small")}
    </nav>
  </div>
  <div class="trail" aria-hidden="true"><i></i><b></b></div>
`;
  const footer = `
  <div class="foot">
    <div class="foot-id">${mark}<p><b>${esc(TEAM.name)}</b>FTC Team ${TEAM.number}<br>${esc(TEAM.school)}<br>${esc(TEAM.town)}</p></div>
    <nav aria-label="Footer">
      ${[...flat, contact].map((item) => link(item)).join("\n      ")}
    </nav>
    <div class="foot-do">
      <a href="mailto:${esc(TEAM.email)}">${esc(TEAM.email)}</a>
      ${TEAM.instagram ? `<a href="${esc(TEAM.instagram)}" target="_blank" rel="noopener">Instagram</a>` : ""}
      <a href="https://ftcscout.org/teams/${TEAM.number}" target="_blank" rel="noopener">Our stats on FTC Scout</a>
      <button class="calm-btn" type="button" hidden></button>
    </div>
  </div>
`;
  function card(p) {
    return `<li class="person" data-depts="${esc(p.depts.join(" "))}">
      <div class="cellpic"><img src="images/team/${esc(p.photo)}.webp" width="600" height="693" alt="${esc(p.name)}" loading="lazy"></div>
      <h3>${esc(p.name)}</h3><p class="role">${esc(p.role)}</p>${p.line ? `<p class="line">${esc(p.line)}</p>` : ""}
    </li>`;
  }
  function logo(s) {
    const face = s.logo
      ? `<img src="images/sponsors/${esc(s.logo)}" alt="" style="--lw:${s.w || 70}" loading="lazy">`
      : `<b>${esc(s.name)}</b>`;
    return `<li><a href="${esc(s.url)}" target="_blank" rel="noopener" data-cell aria-label="${esc(s.name)}: ${esc(s.short)}. Visit their website (opens in a new tab).">
      <span class="front">${face}</span><span class="rear"><b>${esc(s.short)}</b><i>Visit</i></span>
    </a></li>`;
  }
  function description(s) {
    return `<li><a href="${esc(s.url)}" target="_blank" rel="noopener"><b>${esc(s.name)}</b><span>${esc(s.about)}</span><strong>Visit website <span aria-hidden="true">↗</span></strong></a></li>`;
  }
  const list = (items, render) => "\n    " + items.map(render).join("\n    ") + "\n  ";
  return {
    "header.top": () => header,
    footer: () => footer,
    "#leads": () =>
      list(
        ROSTER.filter((p) => p.captain),
        card,
      ),
    "#members": () =>
      list(
        ROSTER.filter((p) => !p.captain),
        card,
      ),
    "[data-sponsors]": () => list(SPONSORS, logo),
    "#sponsor-list": () => list(SPONSORS, description),
  };
}
