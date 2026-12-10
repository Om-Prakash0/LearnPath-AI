import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import {
  User,
  Course,
  Quiz,
  Taxonomy,
  Certification,
  Project,
  WeightConfig,
} from "./models.js";
import { courses, quizzes } from "./catalog.js";

await mongoose.connect(process.env.MONGO_URI);

for (const c of courses)
  await Course.updateOne(
    { title: c.title },
    { $setOnInsert: c },
    { upsert: true },
  );

for (const q of quizzes)
  await Quiz.updateOne(
    { title: q.title },
    { $setOnInsert: q },
    { upsert: true },
  );

for (const name of new Set(courses.flatMap((c) => c.skills)))
  await Taxonomy.updateOne(
    { type: "Skill", name },
    { $setOnInsert: { type: "Skill", name } },
    { upsert: true },
  );

for (const name of new Set(courses.map((c) => c.category)))
  await Taxonomy.updateOne(
    { type: "Category", name },
    { $setOnInsert: { type: "Category", name } },
    { upsert: true },
  );

// Default AI recommendation weights (SRS 4.5 / 4.11)
await WeightConfig.updateOne(
  {},
  {
    $setOnInsert: {
      skills: 30,
      interests: 25,
      careerGoal: 25,
      difficulty: 10,
      time: 10,
    },
  },
  { upsert: true },
);

// Certifications aligned with careers.js (SRS 4.6)
const certifications = [
  {
    title: "Meta Front-End Developer Certificate",
    provider: "Coursera / Meta",
    level: "Beginner",
    cost: "$49/mo",
    skills: ["HTML", "CSS", "JavaScript", "React", "Git"],
    careerGoal: "Frontend Developer",
    duration: "6 weeks",
    url: "https://www.coursera.org",
  },
  {
    title: "MongoDB Associate Developer Certification",
    provider: "MongoDB University",
    level: "Intermediate",
    cost: "$150",
    skills: ["Node.js", "Express", "MongoDB"],
    careerGoal: "Full Stack Developer",
    duration: "4 weeks",
    url: "https://learn.mongodb.com",
  },
  {
    title: "PostgreSQL & SQL Associate Certification",
    provider: "EDB",
    level: "Beginner",
    cost: "$200",
    skills: ["JavaScript", "Node.js", "SQL", "Git"],
    careerGoal: "Backend Developer",
    duration: "4 weeks",
    url: "https://www.enterprisedb.com",
  },
  {
    title: "IBM Data Science Professional Certificate",
    provider: "Coursera / IBM",
    level: "Beginner",
    cost: "$49/mo",
    skills: ["Python", "Statistics", "Pandas", "SQL"],
    careerGoal: "Data Scientist",
    duration: "6 weeks",
    url: "https://www.coursera.org",
  },
  {
    title: "TensorFlow Developer Certificate",
    provider: "Google",
    level: "Intermediate",
    cost: "$100",
    skills: ["Python", "Machine Learning", "Deep Learning"],
    careerGoal: "AI Engineer",
    duration: "6 weeks",
    url: "https://www.tensorflow.org/certificate",
  },
  {
    title: "ROS2 Robotics Developer Specialization",
    provider: "The Construct",
    level: "Intermediate",
    cost: "Free",
    skills: ["Python", "C++", "ROS", "Control Systems"],
    careerGoal: "Robotics Engineer",
    duration: "5 weeks",
    url: "https://www.theconstruct.ai",
  },
  {
    title: "Cisco Certified Support Technician – IoT",
    provider: "Cisco",
    level: "Beginner",
    cost: "$125",
    skills: ["C", "Embedded Systems", "Sensors", "Networking"],
    careerGoal: "IoT Engineer",
    duration: "4 weeks",
    url: "https://www.cisco.com",
  },
  {
    title: "Arm Accredited MCU Engineer",
    provider: "Arm",
    level: "Intermediate",
    cost: "$200",
    skills: ["C", "Embedded Systems", "Control Systems"],
    careerGoal: "Embedded Systems Engineer",
    duration: "5 weeks",
    url: "https://www.arm.com",
  },
  {
    title: "AWS Certified Cloud Practitioner",
    provider: "Amazon Web Services",
    level: "Beginner",
    cost: "$100",
    skills: ["Linux", "Networking", "Docker"],
    careerGoal: "Cloud and DevOps Engineer",
    duration: "4 weeks",
    url: "https://aws.amazon.com/certification/",
  },
];

for (const cert of certifications)
  await Certification.updateOne(
    { title: cert.title },
    { $setOnInsert: cert },
    { upsert: true },
  );

// Hands-on projects aligned with careers.js (SRS 4.7)
const projects = [
  {
    title: "Responsive Portfolio & UI Component Library",
    description:
      "Build a reusable React and CSS component library with accessible navigation.",
    difficulty: "Beginner",
    skills: ["HTML", "CSS", "JavaScript", "React", "Git"],
    careerGoal: "Frontend Developer",
    estimatedHours: 12,
    deliverables: ["GitHub Repo", "Live Demo"],
  },
  {
    title: "MERN E-Commerce API & Admin Dashboard",
    description:
      "Full-stack application with JWT authentication, cart state, and MongoDB aggregations.",
    difficulty: "Intermediate",
    skills: ["React", "Node.js", "Express", "MongoDB", "Git"],
    careerGoal: "Full Stack Developer",
    estimatedHours: 24,
    deliverables: ["GitHub Repo", "API Docs", "Live Demo"],
  },
  {
    title: "Rate-Limited REST API with PostgreSQL & Redis",
    description:
      "Design normalized relational schemas, auth middleware, and paginated endpoints.",
    difficulty: "Intermediate",
    skills: ["JavaScript", "Node.js", "Express", "SQL", "Git"],
    careerGoal: "Backend Developer",
    estimatedHours: 18,
    deliverables: ["GitHub Repo", "Postman Collection"],
  },
  {
    title: "Exploratory Data Analysis & Churn Prediction Pipeline",
    description:
      "Clean real-world tabular data with Pandas and train a baseline ML classifier.",
    difficulty: "Beginner",
    skills: ["Python", "Statistics", "Pandas", "Machine Learning", "SQL"],
    careerGoal: "Data Scientist",
    estimatedHours: 16,
    deliverables: ["Jupyter Notebook", "GitHub Repo"],
  },
  {
    title: "RAG Document Assistant with Vector Search",
    description:
      "Build an AI Q&A pipeline using Python, embeddings, and NLP models.",
    difficulty: "Intermediate",
    skills: ["Python", "Machine Learning", "Deep Learning", "NLP"],
    careerGoal: "AI Engineer",
    estimatedHours: 20,
    deliverables: ["GitHub Repo", "Evaluation Report"],
  },
  {
    title: "Autonomous Obstacle-Avoiding Robot Simulation",
    description:
      "Simulate LiDAR sensor fusion and path planning in ROS.",
    difficulty: "Intermediate",
    skills: ["Python", "C++", "ROS", "Control Systems", "Sensors"],
    careerGoal: "Robotics Engineer",
    estimatedHours: 22,
    deliverables: ["ROS Package Repo", "Demo Video"],
  },
  {
    title: "MQTT Smart Environment Sensor Telemetry Node",
    description:
      "Stream temperature and motion sensor data from an ESP32/Arduino node to a cloud broker.",
    difficulty: "Beginner",
    skills: ["C", "Embedded Systems", "Sensors", "Networking", "Python"],
    careerGoal: "IoT Engineer",
    estimatedHours: 15,
    deliverables: ["Firmware Repo", "Wiring Diagram"],
  },
  {
    title: "Bare-Metal RTOS Motor Controller Firmware",
    description:
      "Implement interrupt-driven PWM motor control and sensor feedback loops in C.",
    difficulty: "Intermediate",
    skills: ["C", "Embedded Systems", "Sensors", "Control Systems"],
    careerGoal: "Embedded Systems Engineer",
    estimatedHours: 20,
    deliverables: ["C Source Repo", "Timing Analysis"],
  },
  {
    title: "Containerized Microservice CI/CD Pipeline",
    description:
      "Dockerize a REST API and automate Linux deployment workflows.",
    difficulty: "Beginner",
    skills: ["Linux", "Git", "Docker", "Networking", "Python"],
    careerGoal: "Cloud and DevOps Engineer",
    estimatedHours: 15,
    deliverables: ["Dockerfile", "CI Workflow YAML"],
  },
];

for (const proj of projects)
  await Project.updateOne(
    { title: proj.title },
    { $setOnInsert: proj },
    { upsert: true },
  );

for (const [name, email, role, password] of [
  ["Admin", process.env.ADMIN_EMAIL, "admin", process.env.ADMIN_PASSWORD],
  [
    "Course Manager",
    "manager@learnpath.local",
    "manager",
    process.env.MANAGER_PASSWORD,
  ],
]) {
  if (!email || !password || password.length < 8)
    throw Error("Configure seed credentials");
  await User.updateOne(
    { email },
    {
      $setOnInsert: {
        name,
        email,
        role,
        password: await bcrypt.hash(password, 12),
      },
    },
    { upsert: true },
  );
}

console.log("Seed complete");
await mongoose.disconnect();