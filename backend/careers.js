// Career dataset + discovery questionnaire (SRS 4.2 – REQ-CD-1..5).
// `branches` is only a "typical branch" hint used to flag CROSS-BRANCH matches.
// It is NEVER used in scoring, so no branch -> career assumption is made (REQ-CD-3).
export const careers = [
  {
    name: "Frontend Developer",
    domain: "Web",
    skills: ["HTML", "CSS", "JavaScript", "React", "Git"],
    tags: ["web", "design", "ui", "creative", "frontend"],
    branches: ["CSE", "IT"],
    description: "Build the interfaces people see and use in the browser.",
  },
  {
    name: "Full Stack Developer",
    domain: "Web",
    skills: [
      "HTML",
      "CSS",
      "JavaScript",
      "React",
      "Node.js",
      "Express",
      "MongoDB",
      "Git",
    ],
    tags: ["web", "apps", "building", "frontend", "backend"],
    branches: ["CSE", "IT"],
    description: "Build complete web applications from database to UI.",
  },
  {
    name: "Backend Developer",
    domain: "Web",
    skills: ["JavaScript", "Node.js", "Express", "MongoDB", "Git", "SQL"],
    tags: ["backend", "apis", "databases", "systems", "building"],
    branches: ["CSE", "IT"],
    description: "Design servers, APIs and databases that power applications.",
  },
  {
    name: "Data Scientist",
    domain: "Data",
    skills: ["Python", "Statistics", "Pandas", "Machine Learning", "SQL"],
    tags: ["data", "analysis", "maths", "research", "statistics"],
    branches: ["CSE", "IT"],
    description:
      "Turn data into insight using statistics and machine learning.",
  },
  {
    name: "AI Engineer",
    domain: "AI",
    skills: [
      "Python",
      "Statistics",
      "Machine Learning",
      "Deep Learning",
      "NLP",
    ],
    tags: ["ai", "research", "maths", "data", "automation"],
    branches: ["CSE", "IT"],
    description:
      "Build intelligent systems with machine learning and deep learning.",
  },
  // ---- cross-branch careers ----
  {
    name: "Robotics Engineer",
    domain: "Robotics",
    skills: ["Python", "C++", "ROS", "Control Systems", "Sensors"],
    tags: ["robots", "hardware", "automation", "machines", "building"],
    branches: ["ECE", "EE", "ME"],
    description:
      "Design robots that sense, plan and move. Suits Mechanical, Electrical and CS students alike.",
  },
  {
    name: "IoT Engineer",
    domain: "IoT",
    skills: ["C", "Embedded Systems", "Sensors", "Networking", "Python"],
    tags: ["hardware", "electronics", "sensors", "connected", "building"],
    branches: ["ECE", "EE"],
    description:
      "Connect sensors and devices to the cloud to build smart products.",
  },
  {
    name: "Embedded Systems Engineer",
    domain: "Embedded",
    skills: ["C", "Embedded Systems", "Sensors", "Control Systems"],
    tags: ["hardware", "electronics", "machines", "systems"],
    branches: ["ECE", "EE"],
    description:
      "Write firmware that runs inside devices, vehicles and machines.",
  },
  {
    name: "Cloud and DevOps Engineer",
    domain: "Cloud",
    skills: ["Linux", "Git", "Docker", "Networking", "Python"],
    tags: ["systems", "automation", "infrastructure", "backend"],
    branches: ["CSE", "IT"],
    description: "Automate, deploy and run software reliably at scale.",
  },
];

// Each option carries hidden tags that are matched against career tags.
export const questions = [
  {
    id: "q1",
    text: "Which kind of work sounds most exciting?",
    options: [
      {
        label: "Designing screens people love to use",
        tags: ["design", "ui", "creative", "web"],
      },
      {
        label: "Finding patterns and answers in data",
        tags: ["data", "analysis", "statistics", "maths"],
      },
      {
        label: "Building machines or electronic devices",
        tags: ["hardware", "robots", "electronics", "machines"],
      },
      {
        label: "Keeping large systems running smoothly",
        tags: ["systems", "infrastructure", "automation"],
      },
    ],
  },
  {
    id: "q2",
    text: "What do you enjoy most when solving a problem?",
    options: [
      {
        label: "Maths and logical reasoning",
        tags: ["maths", "research", "ai", "statistics"],
      },
      {
        label: "Making something visual and interactive",
        tags: ["creative", "ui", "design", "frontend"],
      },
      {
        label: "Wiring, testing and tinkering with hardware",
        tags: ["hardware", "sensors", "electronics", "building"],
      },
      {
        label: "Designing how pieces of software talk to each other",
        tags: ["backend", "apis", "systems", "databases"],
      },
    ],
  },
  {
    id: "q3",
    text: "Which project would you pick for a weekend?",
    options: [
      {
        label: "A personal website or web app",
        tags: ["web", "apps", "frontend", "building"],
      },
      {
        label: "A model that predicts something from data",
        tags: ["ai", "data", "research", "automation"],
      },
      {
        label: "A robot or smart-home gadget",
        tags: ["robots", "connected", "sensors", "automation", "hardware"],
      },
      {
        label: "An automated deployment pipeline",
        tags: ["automation", "infrastructure", "backend", "systems"],
      },
    ],
  },
  {
    id: "q4",
    text: "Where do you see yourself working?",
    options: [
      { label: "A product or startup team", tags: ["web", "apps", "building"] },
      {
        label: "A research or analytics team",
        tags: ["research", "data", "ai", "analysis"],
      },
      {
        label: "A lab, factory or hardware company",
        tags: ["hardware", "machines", "robots", "electronics"],
      },
      {
        label: "A cloud or infrastructure team",
        tags: ["infrastructure", "systems", "automation"],
      },
    ],
  },
];
