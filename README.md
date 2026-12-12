# RaiderRobotics-Website

The website of Raider Robotics, FTC Team 17670. Plain HTML, CSS and JavaScript: no installs and no build step.

## See it on your computer

Open `index.html`, or run `python3 -m http.server` in this folder and go to http://localhost:8000.

## Change something

| What | Where |
| --- | --- |
| The email address behind "Ask about joining" | `js/join-emails.js` |
| Roster, coaches, alumni, sponsors, outreach hours, events, menu, email, Instagram | `js/content.js` |
| Words and photos on a page | that page's `.html` file |
| Colors, fonts, spacing | the top of `css/style.css` |
| Photos | `images/photos/`, `images/team/` for headshots, `images/sponsors/` for logos |

**Add an alum.** Put their picture in `images/alumni/`, then copy the example block above `ALUMNI` in `js/content.js` and fill it in. The blank sample cards disappear once one real person is there.

**Change the club photo.** Put the picture in `images/photos/` and change `CLUB_PHOTO` in `js/content.js`.

**Change the robot tour.** The photos are in `images/robot/` with their backgrounds removed. The words for each mechanism are at the top of `js/robot.js`.

**Show the robot in 3D.** In Onshape, right-click the assembly tab, choose Export and pick GLTF in its single-file form (`.glb`). Save it as `models/robot.glb` (git ignores this file, so the big export stays on your computer), then shrink it into `models/robot-web.glb` with the steps at the top of `tools/prepare-robot-model.mjs`. `ROBOT_3D` in `js/content.js` points at `models/robot-web.glb`. The viewer is already here (`js/model-viewer.min.js`). Phones and people saving data get the photo tour instead; `PHONE_3D` in `js/robot.js` changes that. It works on the real site and at localhost, but not when you open the page straight from a file.

**Update outreach hours.** Change the numbers in `OUTREACH` in `js/content.js`, and its `to` date. The outreach page shows `from` and `to` as "Year to date".

**Change where a sponsor's cell goes.** Edit `url`, `short` (back of the cell) and `about` (the list below) in `SPONSORS` in `js/content.js`.

**Photos of other people.** Blur every child's face, and any adult who isn't part of the competition team, in the photo itself before adding it. Only team members who have signed off appear unblurred.

## The moving parts

| File | What it does |
| --- | --- |
| `js/home.js` | The home page: the comb inside the title, the hive behind the team and the "We're a hive" hexagon |
| `js/robot.js` | The robot tour on the season page. Each mechanism is one entry in `STEPS`: its name, words, photo and outline |
| `js/comb.js` | Honeycomb in page headers and beside the events |
| `js/bees.js` | Every bee. `MAX` near the top limits how many fly at once |
| `js/hive.js` | The game. `AUTO`, `DRIVE` and `LATE` near the top set the length of each part of a match |
| `js/record.js` | The record page: match replay, world rank and trophy case |

Everything stops for people whose device asks for less motion, or who press "Calm the bees" in the footer.

## FTC Scout numbers

Records, rankings, matches, awards and league dates load live from [FTC Scout](https://ftcscout.org/teams/17670). If it can't be reached, the site uses the saved copy in `js/ftc-snapshot.js`. Refresh that copy after each meet:

    python3 tools/refresh-ftc-data.py
