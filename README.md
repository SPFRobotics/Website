# RaiderRobotics-Website

The website of Raider Robotics, FTC Team 17670. Plain HTML, CSS and JavaScript: no installs and no build step.

## See it on your computer

Run `python3 -m http.server 8000 --bind 127.0.0.1` in this folder. Open [the home page](http://127.0.0.1:8000/) or [the season page](http://127.0.0.1:8000/season.html). The interactive season modules and 3D models need HTTP and WebGL 2. The robot photos also work if WebGL fails.

## Change something

| What                                                                              | Where                                                                        |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| The email address behind "Ask about joining"                                      | `js/join-emails.js`                                                          |
| Roster, coaches, alumni, sponsors, outreach hours, events, menu, email, Instagram | `js/content.js`                                                              |
| Words and photos on a page                                                        | that page's `.html` file                                                     |
| Colors, fonts, spacing                                                            | the top of `css/style.css`                                                   |
| Photos                                                                            | `images/photos/`, `images/team/` for headshots, `images/sponsors/` for logos |

**Add an alum.** Put their picture in `images/alumni/`, then copy the example block above `ALUMNI` in `js/content.js` and fill it in. The profile gallery appears once one real person is there.

**Change the robot tour.** The photos are in `images/robot/` with their backgrounds removed. The words for each mechanism are at the top of `js/robot.js`.

**Refresh the plain HTML.** The browser reads edits to `js/content.js` immediately. After changing the menu, team contact details, roster or sponsors, run `node tools/sync-html.mjs` to update the checked-in HTML for crawlers and people with JavaScript disabled. Run `node tools/sync-html.mjs --check` to check for stale copies. The shared templates live in `js/markup.js`.

**Update outreach hours.** Change the numbers in `OUTREACH` in `js/content.js`, and its `to` date. The outreach page shows `from` and `to` as "Year to date".

**Change where a sponsor's cell goes.** Edit `url`, `short` (back of the cell) and `about` (the sponsor profile) in `SPONSORS` in `js/content.js`.

**Photos of other people.** Blur every child's face, and any adult who isn't part of the competition team, in the photo itself before adding it. Only team members who have signed off appear unblurred.

## The moving parts

| File                 | What it does                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `js/home.js`         | The home page: the comb inside the title, the hive behind the team and the "We're a hive" hexagon                                                                                                                                                                                    |
| `js/season.js`       | Connects the season modules to the content settings and loads each scene when it approaches the screen.                                                                                                                                                                              |
| `js/robot.js`        | The scroll story: tour copy and which chapter is in view. Keep the chapter order aligned with `robot-viewer.js` and `robot-photos.js`.                                                                                                                                               |
| `js/robot-viewer.js` | The tour's 3D stage: camera shots, the looping pollen and nectar through the robot (sorted by the bar in the transfer, waiting at their gates, then each to its own launcher), a FLOWER the robot empties with its lowered ramp, the bending intake tubing and drag, zoom and hover. |
| `js/tour-fx.js`      | Tour atmosphere: drifting pollen, ball trails, launch flashes, and the part labels for each chapter (`notes`).                                                                                                                          |
| `js/cad.js`          | The shared CAD loader, materials, axle positions and the ball path through the robot. Both scenes import one local version of Three.js.                                                                                                                                              |
| `js/comb.js`         | Honeycomb in page headers and beside the events                                                                                                                                                                                                                                      |
| `js/bees.js`         | Every bee. `MAX` near the top limits how many fly at once                                                                                                                                                                                                                            |
| `js/match-sim.js`    | The match itself: a physics simulation of all four robots, every game piece, both hives and the human players, with each robot's plan. It records the whole match once.                                                                                                              |
| `js/match-worker.js` | Runs the simulation off the main thread and streams the recording to the page.                                                                                                                                                                                                       |
| `js/match-story.js`  | Commentary, the play-by-play feed, jump points and the guided pace, all worked out from the recorded events.                                                                                                                                                                         |
| `js/replay.js`       | Replay controls, score bug and captions.                                                                                                                                                                                                                                             |
| `js/field.js`        | Plays the recording back in 3D and directs the camera. The field lives in `arena.js` and the drivers and human players in `players.js`.                                                                                                                                              |
| `js/record.js`       | The record page: match replay, world rank and trophy case                                                                                                                                                                                                                            |

The tour is a scroll story: each chapter plays its own slow loop as it scrolls into view. The camera flies between chapters, and a coloured glow sits behind the robot. Reduced motion and “Calm the bees” show each chapter as a still frame with no trails or flashes, and stop automatic camera movement. Visitors can still scroll through the chapters and drag the robot.

## Updating the season CAD

The two models come from one Onshape assembly. The replay uses a lower detail export for the wide shot. The tour shows a more detailed cutaway. The path through the robot is illustrative.

The match is simulated, not scripted: robots drive their plans, shoot only from in front of the hive's raised cell, launch pollen and nectar from their own flywheels at the real exit angle, and the hives tip when their raised cell gets heavy enough. The simulation uses its own sine, exponent and square-root-only maths, so every browser computes exactly the same match. Change a robot's plan, the field or the physics in `js/match-sim.js`, then run `node tools/check-season.mjs` to confirm the match is still sound and see the new score.

The browser’s mobile or desktop mode sets the navigation on each page load. Both layouts include the interactive robot. On phones and coarse pointers the tour and match use one pixel per CSS pixel, skip real-time shadows and trails, and limit rendering to about 30 frames per second. The tour also skips the grid, dust and flashes and rests after 12 seconds of inactivity. Dragging a close-up brings the robot back into frame unless the visitor zoomed in. Browsers reporting Save-Data or a 2G connection get the photo tour instead of the 3D one.

In Onshape, right-click the assembly tab, choose Export and select the single-file GLTF format. Save it as `models/robot.glb`. Git ignores the raw export so it stays on your computer. The following commands require Node 22.12 or newer. Only model processing needs the npm packages.

```sh
npm install --no-save --package-lock=false @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@^1.3
node tools/prepare-robot-model.mjs models/robot.glb models/robot-web.glb
node tools/rig-robot.mjs models/robot-web.glb models/robot-field.glb 0.006
node tools/rig-robot.mjs models/robot-web.glb models/robot-tour.glb 0.0017
node tools/check-season.mjs
```

The check also works directly on the included files with no npm packages installed. It simulates the match and verifies that robots stay clear of the walls, the hive frame and each other, that no piece leaves the field or sinks into the floor, that no robot holds more than 4 pieces, and that each alliance tips its hive several times. It also checks the ball path and the named moving parts. For a different design, update the part selection in `tools/rig-robot.mjs`, the axes and ball positions in `js/cad.js`, and the viewpoints in `js/robot-viewer.js`. The CAD uses metres and the match uses inches.

The local Three.js r169 add-ons use relative imports to `js/vendor/three.module.min.js`. Keep these versions together if upgrading. The decoder comes from meshoptimizer 1.3 with an ES module export. Run `npx prettier@3.5.3 --check "js/*.js" css/season.css` to check formatting. Vendor files, generated match data and SVG path data are excluded.

## FTC Scout numbers

Records, rankings, matches, awards and league dates load live from [FTC Scout](https://ftcscout.org/teams/17670). If it can't be reached, the site uses the saved copy in `js/ftc-snapshot.js`. Refresh that copy after each meet:

    python3 tools/refresh-ftc-data.py
