import "dotenv/config";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { User, Course, Quiz, Taxonomy } from "./models.js";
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
