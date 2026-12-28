import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import nodemailer from "nodemailer";
import {
  User,
  Course,
  Quiz,
  Result,
  Progress,
  Feedback,
  Taxonomy,
  Log,
  Path,
} from "./models.js";
import { roles } from "./catalog.js";
import { registerCareerRoutes } from "./routes/careers.js";
const app = express();
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32)
  throw Error("Set JWT_SECRET (32+ characters)");
app.use(
  helmet(),
  cors({ origin: process.env.CLIENT_URL || "http://localhost:5173" }),
  express.json({ limit: "100kb" }),
);
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
const route = (method, path, ...f) =>
  app[method]("/api" + path, ...f.map(wrap));
const fail = (res, status, message) => res.status(status).json({ message });
const str = (v, max = 300) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";
const arr = (v) =>
  Array.isArray(v)
    ? v
        .filter((x) => typeof x === "string")
        .map((x) => str(x, 100))
        .slice(0, 100)
    : [];
const validId = (v) => typeof v === "string" && mongoose.isValidObjectId(v);
const passwordOK = (p) =>
  typeof p === "string" &&
  p.length >= 8 &&
  p.length <= 72 &&
  /[A-Z]/.test(p) &&
  /[a-z]/.test(p) &&
  /\d/.test(p) &&
  /[^\w]/.test(p);
const token = (u) =>
  jwt.sign({ sub: String(u._id) }, secret, { expiresIn: "24h" });
const publicUser = (u) => ({
  id: u._id,
  name: u.name,
  email: u.email,
  role: u.role,
  profile: u.profile,
  proficiency: u.proficiency,
});
const auth = async (req, res, next) => {
  try {
    const claims = jwt.verify(
      req.headers.authorization?.split(" ")[1] || "",
      secret,
    );
    if (!validId(claims.sub)) throw Error();
    req.user = await User.findById(claims.sub);
    if (!req.user?.active) throw Error();
    next();
  } catch {
    return fail(res, 401, "Please log in again");
  }
};
const allow =
  (...roles) =>
  async (req, res, next) =>
    roles.includes(req.user.role) ? next() : fail(res, 403, "Access denied");
const staff = allow("admin", "manager");
const admin = allow("admin");
route("get", "/health", async (req, res) => res.json({ status: "ok" }));
route("post", "/auth/register", async (req, res) => {
  const name = str(req.body.name),
    email = str(req.body.email).toLowerCase(),
    password = req.body.password;
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || !passwordOK(password))
    return fail(res, 400, "Valid name, email and strong password required");
  if (await User.exists({ email }))
    return fail(res, 409, "Email already registered");
  const u = await User.create({
    name,
    email,
    password: await bcrypt.hash(password, 12),
    role: "learner",
  });
  res.status(201).json({ token: token(u), user: publicUser(u) });
});
route("post", "/auth/login", async (req, res) => {
  const u = await User.findOne({
    email: str(req.body.email).toLowerCase(),
  }).select("+password");
  if (
    !u?.active ||
    !(await bcrypt.compare(str(req.body.password, 72), u.password))
  ) {
    await Log.create({ event: "login_failure", detail: "Invalid credentials" });
    return fail(res, 401, "Invalid credentials");
  }
  res.json({ token: token(u), user: publicUser(u) });
});
route("post", "/auth/forgot", async (req, res) => {
  if (!process.env.SMTP_HOST)
    return fail(res, 503, "Email service is not configured");
  const u = await User.findOne({ email: str(req.body.email).toLowerCase() });
  if (u) {
    const code = crypto.randomBytes(32).toString("hex");
    u.resetHash = crypto.createHash("sha256").update(code).digest("hex");
    u.resetUntil = new Date(Date.now() + 1800000);
    await u.save();
    const mail = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    await mail.sendMail({
      from: process.env.SMTP_FROM,
      to: u.email,
      subject: "Reset your LearnPath password",
      text: `${process.env.CLIENT_URL}/?reset=${code}`,
    });
  }
  res.json({ message: "If registered, a reset link will be sent" });
});
route("post", "/auth/reset", async (req, res) => {
  if (!passwordOK(req.body.password))
    return fail(res, 400, "Strong password required");
  const hash = crypto
    .createHash("sha256")
    .update(str(req.body.code))
    .digest("hex");
  const u = await User.findOne({
    resetHash: hash,
    resetUntil: { $gt: new Date() },
  });
  if (!u) return fail(res, 400, "Invalid or expired link");
  u.password = await bcrypt.hash(req.body.password, 12);
  u.resetHash = undefined;
  u.resetUntil = undefined;
  await u.save();
  res.json({ message: "Password updated" });
});
route("get", "/me", auth, async (req, res) => res.json(publicUser(req.user)));
route("put", "/profile", auth, async (req, res) => {
  const b = req.body;
  if (b.targetRole && !Object.keys(roles).includes(b.targetRole))
    return fail(res, 400, "Invalid target role");
  const num = (v, min, max) =>
    v === undefined || v === ""
      ? undefined
      : Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max
        ? Number(v)
        : NaN;
  const year = num(b.year, 1, 4),
    cgpa = num(b.cgpa, 0, 10),
    availableHours = num(b.availableHours, 1, 80);
  if ([year, cgpa, availableHours].some(Number.isNaN))
    return fail(res, 400, "Year must be 1-4, CGPA 0-10, weekly hours 1-80");
  req.user.profile = {
    degree: str(b.degree),
    major: str(b.major),
    university: str(b.university),
    graduationYear: Number(b.graduationYear) || undefined,
    skills: arr(b.skills),
    interests: arr(b.interests),
    targetRole: b.targetRole || undefined,
    pace: str(b.pace),
    domain: str(b.domain),
    level: str(b.level),
    branch: str(b.branch, 40),
    year,
    cgpa,
    availableHours,
    learningStyle: str(b.learningStyle, 40),
  };
  await req.user.save();
  res.json(publicUser(req.user));
});
route("get", "/taxonomy", auth, async (req, res) =>
  res.json({ roles, taxonomy: await Taxonomy.find() }),
);
route("get", "/courses", auth, async (req, res) =>
  res.json(await Course.find().sort({ title: 1 })),
);
function courseData(b) {
  return {
    title: str(b.title),
    description: str(b.description, 2000),
    category: str(b.category),
    difficulty: str(b.difficulty),
    duration: Number(b.duration),
    skills: arr(b.skills),
    prerequisites: arr(b.prerequisites),
    syllabus: arr(b.syllabus),
    url: /^https?:\/\//i.test(str(b.url)) ? str(b.url, 1000) : "",
  };
}
route("post", "/courses", auth, staff, async (req, res) => {
  const d = courseData(req.body);
  if (!d.title || !d.skills.length || !(d.duration > 0))
    return fail(res, 400, "Title, skills and positive duration required");
  res.status(201).json(await Course.create(d));
});
route("put", "/courses/:id", auth, staff, async (req, res) => {
  if (await Progress.exists({ course: req.params.id, status: "In Progress" }))
    return fail(res, 409, "Active enrollments prevent editing");
  const c = await Course.findByIdAndUpdate(
    req.params.id,
    { $set: courseData(req.body), $inc: { version: 1 } },
    { new: true, runValidators: true },
  );
  res.json(c);
});
route("delete", "/courses/:id", auth, staff, async (req, res) => {
  if (await Progress.exists({ course: req.params.id }))
    return fail(res, 409, "Course has learning history");
  await Course.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
});
route("get", "/quizzes", auth, async (req, res) => {
  const qs = await Quiz.find();
  res.json(
    qs.map((q) => ({
      _id: q._id,
      title: q.title,
      skill: q.skill,
      questions: q.questions.map((x) => ({ text: x.text, options: x.options })),
    })),
  );
});
route("post", "/quizzes", auth, staff, async (req, res) => {
  const b = req.body;
  const questions = Array.isArray(b.questions)
    ? b.questions.map((q) => ({
        text: str(q.text),
        options: arr(q.options),
        answer: Number(q.answer),
      }))
    : [];
  if (
    !str(b.skill) ||
    !str(b.title) ||
    !questions.length ||
    questions.some(
      (q) =>
        !q.text ||
        q.options.length < 2 ||
        !Number.isInteger(q.answer) ||
        q.answer < 0 ||
        q.answer >= q.options.length,
    )
  )
    return fail(res, 400, "Invalid quiz");
  res
    .status(201)
    .json(
      await Quiz.create({
        skill: str(b.skill),
        title: str(b.title),
        questions,
      }),
    );
});
route("post", "/quizzes/:id/submit", auth, async (req, res) => {
  const q = await Quiz.findById(req.params.id);
  if (!q) return fail(res, 404, "Quiz not found");
  if (!Array.isArray(req.body.answers))
    return fail(res, 400, "Answers required");
  const score = Math.round(
    (100 *
      q.questions.filter((x, i) => x.answer === req.body.answers[i]).length) /
      q.questions.length,
  );
  await Result.create({
    user: req.user._id,
    quiz: q._id,
    skill: q.skill,
    score,
  });
  await User.updateOne(
    { _id: req.user._id },
    { $set: { [`proficiency.${q.skill.replace(/[.$]/g, "_")}`]: score } },
  );
  res.json({ score });
});
route("get", "/progress", auth, async (req, res) =>
  res.json(await Progress.find({ user: req.user._id })),
);
route("get", "/results", auth, async (req, res) =>
  res.json(await Result.find({ user: req.user._id }).sort({ createdAt: -1 })),
);
route("put", "/progress/:id", auth, async (req, res) => {
  const c = await Course.findById(req.params.id);
  if (!c) return fail(res, 404, "Course not found");
  const status = req.body.status;
  if (!["In Progress", "Completed"].includes(status))
    return fail(res, 400, "Invalid status");
  const done = await Progress.find({ user: req.user._id, status: "Completed" });
  const completed = await Course.find({
    _id: { $in: done.map((x) => x.course) },
  });
  const known = new Set([
    ...(req.user.profile?.skills || []),
    ...completed.flatMap((x) => x.skills),
    ...Array.from(req.user.proficiency || [])
      .filter(([, v]) => v >= 70)
      .map(([k]) => k),
  ]);
  if (c.prerequisites.some((s) => !known.has(s)))
    return fail(
      res,
      409,
      "Complete prerequisite skills first: " +
        c.prerequisites.filter((s) => !known.has(s)).join(", "),
    );
  res.json(
    await Progress.findOneAndUpdate(
      { user: req.user._id, course: c._id },
      { $set: { status } },
      { upsert: true, new: true, runValidators: true },
    ),
  );
});
route("put", "/feedback/:id", auth, async (req, res) => {
  if (!(await Course.exists({ _id: req.params.id })))
    return fail(res, 404, "Course not found");
  const b = req.body;
  const d = { interaction: str(b.interaction), comment: str(b.comment, 1000) };
  if (!["Accepted", "Rejected", "Ignored"].includes(d.interaction))
    return fail(res, 400, "Invalid feedback");
  if (b.rating !== undefined && b.rating !== "") {
    if (
      !Number.isInteger(Number(b.rating)) ||
      Number(b.rating) < 1 ||
      Number(b.rating) > 5
    )
      return fail(res, 400, "Rating must be 1–5");
    d.rating = Number(b.rating);
  }
  res.json(
    await Feedback.findOneAndUpdate(
      { user: req.user._id, course: req.params.id },
      { $set: d },
      { upsert: true, new: true, runValidators: true },
    ),
  );
});
route("get", "/recommendations", auth, async (req, res) => {
  const user = req.user;
  const [courses, progress, feedback] = await Promise.all([
    Course.find().lean(),
    Progress.find({ user: user._id }).lean(),
    Feedback.find({ user: user._id }).lean(),
  ]);
  const completed = progress
    .filter((x) => x.status === "Completed")
    .map((x) => String(x.course));
  const known = new Set([
    ...(user.profile?.skills || []),
    ...courses
      .filter((c) => completed.includes(String(c._id)))
      .flatMap((c) => c.skills),
  ]);
  for (const [k, v] of user.proficiency || [])
    if (v >= 70) known.add(k);
    else known.delete(k);
  const target = roles[user.profile?.targetRole] || [];
  const payload = {
    courses,
    known: [...known],
    target,
    interests: user.profile?.interests || [],
    completed,
    feedback,
  };
  let result;
  try {
    const r = await fetch(
      (process.env.AI_URL || "http://127.0.0.1:8000") + "/recommend",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3500),
      },
    );
    if (!r.ok) throw Error();
    result = await r.json();
  } catch {
    return fail(
      res,
      503,
      "AI engine unavailable. Start Python service and retry.",
    );
  }
  await Path.updateOne(
    { user: user._id },
    {
      $set: {
        targetRole: user.profile?.targetRole,
        courses: result.path.map((c) => c._id),
      },
    },
    { upsert: true },
  );
  res.json(result);
});
route("get", "/admin/users", auth, admin, async (req, res) =>
  res.json(await User.find().select("name email role active createdAt")),
);
route("patch", "/admin/users/:id", auth, admin, async (req, res) => {
  if (String(req.user._id) === req.params.id)
    return fail(res, 400, "Cannot change own account");
  const d = {};
  if (typeof req.body.active === "boolean") d.active = req.body.active;
  if (["learner", "manager", "admin"].includes(req.body.role))
    d.role = req.body.role;
  res.json(
    await User.findByIdAndUpdate(req.params.id, { $set: d }, { new: true }),
  );
});
route("delete", "/admin/users/:id", auth, admin, async (req, res) => {
  if (String(req.user._id) === req.params.id)
    return fail(res, 400, "Cannot delete own account");
  const user = req.params.id;
  await Promise.all([
    Progress.deleteMany({ user }),
    Result.deleteMany({ user }),
    Feedback.deleteMany({ user }),
    Path.deleteMany({ user }),
  ]);
  await User.findByIdAndDelete(user);
  res.json({ message: "Deleted" });
});
route("post", "/admin/taxonomy", auth, admin, async (req, res) => {
  const { type } = req.body,
    name = str(req.body.name);
  if (!["Skill", "Category", "Subject"].includes(type) || !name)
    return fail(res, 400, "Invalid taxonomy");
  res.json(await Taxonomy.create({ type, name }));
});
route("delete", "/admin/taxonomy/:id", auth, admin, async (req, res) => {
  await Taxonomy.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
});
route("get", "/admin/report", auth, admin, async (req, res) => {
  const ratings = await Feedback.aggregate([
    { $match: { rating: { $exists: true } } },
    { $group: { _id: null, avg: { $avg: "$rating" } } },
  ]);
  res.json({
    users: await User.countDocuments(),
    courses: await Course.countDocuments(),
    completed: await Progress.countDocuments({ status: "Completed" }),
    averageRating: ratings[0]?.avg || 0,
    logs: await Log.find().sort({ createdAt: -1 }).limit(50),
  });
});
route("get", "/admin/export", auth, admin, async (req, res) => {
  const rows = await Progress.find().lean();
  res
    .type("text/csv")
    .attachment("engagement.csv")
    .send(
      "user,course,status,updatedAt\n" +
        rows
          .map((r) =>
            [r.user, r.course, r.status, r.updatedAt.toISOString()].join(","),
          )
          .join("\n"),
    );
});
registerCareerRoutes({
  route,
  auth,
  fail,
  User,
  Course,
  Progress,
  Path,
  roles,
});
app.use((req, res) => fail(res, 404, "Endpoint not found"));
app.use((err, req, res, next) => {
  console.error(err.message);
  Log.create({ event: "api_error", detail: err.name }).catch(() => {});
  fail(
    res,
    err.name === "ValidationError" || err.name === "CastError"
      ? 400
      : err.code === 11000
        ? 409
        : 500,
    "Request could not be completed",
  );
});
await mongoose.connect(process.env.MONGO_URI);
app.listen(Number(process.env.PORT || 5000), () =>
  console.log("LearnPath API ready"),
);
