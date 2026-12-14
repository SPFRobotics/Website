// ============================================================================
//  EDIT ME. Team info, people and dates live here and show up across the site.
//  Match results and rankings are NOT here: they come from FTC Scout (js/ftc.js).
// ============================================================================

const TEAM = {
  name: "Raider Robotics",
  number: 17670,
  school: "Scotch Plains-Fanwood High School",
  town: "Scotch Plains, New Jersey",
  email: "raiderrobotics@spfk12.org",
  instagram: "https://www.instagram.com/raider_robotics17670/",
};

// Top menu. A [name, [pages]] entry becomes a dropdown.
const MENU = [
  ["Home", "index.html"],
  [
    "Team",
    [
      ["Competition team", "team.html"],
      ["Club team", "club.html"],
      ["Alumni", "alumni.html"],
    ],
  ],
  ["Season", "season.html"],
  ["Record", "record.html"],
  ["Events", "events.html"],
  ["Outreach", "outreach.html"],
  ["Sponsors", "sponsors.html"],
  ["Resources", "resources.html"],
];

// Competition team. photo = a file in images/team/. line = a quote or fun fact in “curly quotes” ("" to leave out).
const ROSTER = [
  {
    name: "Morgan M.",
    role: "Business Lead",
    photo: "morgan-m",
    depts: ["Business"],
    captain: true,
    line: "“Meeting new people! I love going to competition and making friends!”",
  },
  {
    name: "Om R.",
    role: "Programming Lead",
    photo: "om-r",
    depts: ["Programming"],
    captain: true,
    line: "“The bus drive home after FTC competitions.”",
  },
  {
    name: "Cameron G.",
    role: "Mechanical Lead",
    photo: "cameron-g",
    depts: ["Mechanical"],
    captain: true,
    line: "“The journey to building and designing a high level robot, and watching the robot compete.”",
  },
  {
    name: "Matthew G.",
    role: "Mechanical & Business",
    photo: "matthew-g",
    depts: ["Mechanical", "Business"],
    line: "“The community’s passion for spreading STEM awareness.”",
  },
  {
    name: "Liam J.",
    role: "Mechanical & Business",
    photo: "liam-j",
    depts: ["Mechanical", "Business"],
    line: "“Sportsmanship and collaboration between teams at meets.”",
  },
  {
    name: "Alex W.",
    role: "Mechanical & Business",
    photo: "alex-w",
    depts: ["Mechanical", "Business"],
    line: "“Favorite food: sushi”",
  },
  {
    name: "Vihaan S.",
    role: "Mechanical & Business",
    photo: "vihaan-s",
    depts: ["Mechanical", "Business"],
    line: "“Has fun with the friendly community”",
  },
  {
    name: "Rigved R.",
    role: "Mechanical & Business",
    photo: "rigved-r",
    depts: ["Mechanical", "Business"],
    line: "",
  },
  {
    name: "Sakon W.",
    role: "Mechanical & Business",
    photo: "sakon-w",
    depts: ["Mechanical", "Business"],
    line: "“Enjoys the FTC community”",
  },
  { name: "Bronwyn B.", role: "Business", photo: "bronwyn-b", depts: ["Business"], line: "" },
  {
    name: "Olivia S.",
    role: "Mechanical & Business",
    photo: "olivia-s",
    depts: ["Mechanical", "Business"],
    line: "",
  },
  {
    name: "Joshua Z.",
    role: "Mechanical & Business",
    photo: "joshua-z",
    depts: ["Mechanical", "Business"],
    line: "",
  },
  {
    name: "Aiden G.",
    role: "Mechanical & Business",
    photo: "aiden-g",
    depts: ["Mechanical", "Business"],
    line: "",
  },
  {
    name: "Miko M.",
    role: "Mechanical & Business",
    photo: "miko-m",
    depts: ["Mechanical", "Business"],
    line: "",
  },
  {
    name: "Hriday S.",
    role: "Mechanical & Business",
    photo: "hriday-s",
    depts: ["Mechanical", "Business"],
    line: "",
  },
];

// Coaches and mentors. The section stays hidden until someone is added, for example:
//   { name: "Ms. Example", role: "Head Coach" },
const COACHES = [];

// Alumni, shown as a row of cards people can flip through. Copy one { … } block per person.
// Put the picture in images/alumni/ (upright or square both work). Leave anything unknown as "".
// The blank sample cards on the page disappear as soon as the first real person is added.
//   { name: "First L.", photo: "images/alumni/first-l.jpg", years: 3, classOf: "2026",
//     major: "Mechanical Engineering", university: "Rutgers University",
//     game: "DECODE", funniest: "The time the robot…" },
const ALUMNI = [];

// The picture at the top of the club page. Put the new one in images/photos/ and change the name here.
const CLUB_PHOTO = {
  file: "images/photos/workbench.webp",
  alt: "A member assembling tubing rollers at a desk, with the robot’s CAD model on screen",
};

// See README for the two CAD exports. Set ROBOT_3D to "" to use the photo tour.
const ROBOT_FIELD = "models/robot-field.glb";
const ROBOT_3D = "models/robot-tour.glb";

// Sponsors. logo = a file in images/sponsors/ (without one, the name is shown). w = logo width, 0 to 100.
// url = where the cell takes people, ideally a page about why they help students.
// short = the words on the back of the cell. about = the longer line on the sponsors page.
const SPONSORS = [
  {
    name: "Google",
    logo: "google.webp",
    w: 44,
    url: "https://blog.google/company-news/outreach-and-initiatives/google-org/google-grants-robotics-ai-education/",
    short: "Funding robotics and AI education",
    about:
      "Google.org is putting $10 million into robotics and AI education, working with FIRST to reach 300,000 students.",
  },
  {
    name: "Instru-Met",
    logo: "instru-met.webp",
    w: 78,
    url: "https://www.instru-met.com/",
    short: "Machines that test how strong things are",
    about:
      "They make the machines engineers use to pull, push and bend materials until they learn how strong they really are.",
  },
  {
    name: "Biff Duncan Associates",
    logo: "biff-duncan.webp",
    w: 76,
    url: "https://www.biffduncan.com/",
    short: "Keeping New Jersey online",
    about: "A full-service IT company from Neptune, New Jersey, that keeps other businesses running.",
  },
  {
    name: "IBM",
    logo: "ibm.webp",
    w: 62,
    url: "https://skillsbuild.org/high-school",
    short: "Free tech courses for high schoolers",
    about:
      "IBM SkillsBuild gives high school students free courses in AI, coding and other tech skills.",
  },
  {
    name: "Education Enrichment Foundation of Scotch Plains-Fanwood",
    logo: "eef.webp",
    w: 56,
    url: "https://www.eefofspf.org/home",
    short: "Backing ideas in our own schools",
    about:
      "Volunteers from our own town who raise money for equipment, technology and programs in our schools.",
  },
  {
    name: "DoDSTEM",
    logo: "dodstem.webp",
    w: 80,
    url: "https://dowstem.us/",
    short: "Finding the next generation of engineers",
    about:
      "The U.S. defense department’s STEM education program, which helps fund FIRST teams. It now goes by DoW STEM.",
  },
  {
    name: "Deegan Roofing",
    logo: "deegan.webp",
    w: 74,
    url: "https://www.deeganroofing.com",
    short: "Local roofers, 30+ years",
    about:
      "New Jersey roofers with more than 30 years on the job and a habit of looking after their community.",
  },
  {
    name: "Centum Technologies",
    logo: "centum.webp",
    w: 70,
    url: "https://centumnow.com/",
    short: "IT support from Piscataway",
    about:
      "A New Jersey company that runs IT for other businesses, so their people can get on with their work.",
  },
];

// Outreach hours this season, straight from the team's sign-in sheet. The totals on the site
// add themselves up from this list. `people` = how many students have taken part so far.
// from and to = what counts as this year: from the end of last season in March. They show on the
// outreach page as "Year to date". Write a month ("2026-03") or a day ("2026-12-11"),
// so change `to` whenever you update the hours.
const OUTREACH = {
  from: "2026-03",
  to: "2026-12-11",
  people: 18,
  events: [
    { name: "Robocon NJ", hours: 55 },
    { name: "Kean University", hours: 42 },
    { name: "Back to School Night", hours: 24 },
    { name: "Homecoming fair", hours: 12.5 },
    { name: "Parent night", hours: 12 },
    { name: "McGinn Science Fair", hours: 7.5 },
    { name: "Terrill Middle School", hours: 3 },
  ],
};

// The season's events, oldest first. Add `code` (the FTC Scout event code) to a meet and its
// rank, record and high score fill in by themselves. A future date here starts the countdown.
//   date = "YYYY-MM-DD"   time = 24-hour "HH:MM", or "" if unknown   photo = [file in images/photos/, width, height]
const SCHEDULE = [
  {
    date: "2026-06-15",
    name: "Kean University",
    place: "Union, New Jersey",
    kind: "Outreach",
    text: "Seven hours of outreach before the season even started.",
  },
  {
    date: "2026-09-26",
    name: "Robocon NJ",
    place: "Bridgewater Commons Mall",
    kind: "Outreach",
    text: "We brought our robot to the mall and walked visitors through the new BIOBUZZ field.",
    photo: ["robocon-team", 1280, 953],
  },
  {
    date: "2026-10-01",
    name: "Back to School Night",
    place: "Scotch Plains-Fanwood High School",
    kind: "Outreach",
    text: "Three hours of meeting families.",
  },
  {
    date: "2026-10-16",
    name: "Homecoming fair",
    place: "Scotch Plains-Fanwood High School",
    kind: "Outreach",
    text: "Button making, balloons and a turn at the robot’s controller for younger students.",
    photo: ["fair-drive", 845, 690],
  },
  {
    date: "2026-11-01",
    name: "First league meet",
    place: "Westfield High School",
    kind: "Meet",
    code: "USNJNOM1",
  },
  {
    date: "2026-11-12",
    name: "Parent night",
    place: "Scotch Plains-Fanwood High School",
    kind: "Outreach",
    text: "We explained the game and showed parents the hive up close.",
    photo: ["parent-night", 1500, 776],
  },
  {
    date: "2026-11-17",
    name: "Terrill Middle School",
    place: "Scotch Plains",
    kind: "Outreach",
    text: "A quick after-school visit.",
  },
  {
    date: "2026-11-17",
    name: "McGinn Science Fair",
    place: "McGinn Elementary School",
    kind: "Outreach",
    text: "Kids got hands-on with the robot and its pollen.",
    photo: ["science-fair", 1400, 1050],
  },
  {
    date: "2026-12-06",
    name: "Home meet",
    place: "Scotch Plains-Fanwood High School",
    kind: "Meet",
    code: "USNJNOM4",
    photo: ["drive-team", 950, 720],
  },
];
const LEAGUE = { code: "NO", name: "Northern League" }; // our league on FTC Scout

// The FTC game played each season.
const GAMES = {
  2020: "Ultimate Goal",
  2021: "Freight Frenzy",
  2022: "POWERPLAY",
  2023: "CENTERSTAGE",
  2024: "INTO THE DEEP",
  2025: "DECODE",
  2026: "BIOBUZZ",
};
