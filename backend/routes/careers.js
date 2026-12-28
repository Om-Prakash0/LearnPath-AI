// Feature: Career Discovery & Matching (SRS 4.2: REQ-CD-1 … REQ-CD-5)
import { careers, questions } from "../careers.js";

export function registerCareerRoutes({
  route,
  auth,
  fail,
  User,
  Course,
  Progress,
  Path,
  roles,
}) {
  // REQ-CD-1: questionnaire (hidden tags are not sent to the browser)
  route("get", "/careers/questions", auth, async (req, res) => {
    res.json({
      questions: questions.map((q) => ({
        id: q.id,
        text: q.text,
        options: q.options.map((o) => o.label),
      })),
    });
  });

  // REQ-CD-2 + REQ-CD-3: ranked careers with match %, cross-branch aware
  route("post", "/careers/discover", auth, async (req, res) => {
    const raw = req.body.answers;
    if (!Array.isArray(raw) || raw.length > questions.length)
      return fail(res, 400, "Answers must be an array");
    const answers = [];
    for (let i = 0; i < raw.length; i++) {
      const idx = Number(raw[i]);
      if (!Number.isInteger(idx) || idx < 0) continue; // unanswered question
      const opt = questions[i].options[idx];
      if (!opt) return fail(res, 400, "Invalid answer");
      answers.push(opt.tags);
    }
    const user = req.user;
    const progress = await Progress.find({
      user: user._id,
      status: "Completed",
    }).lean();
    const done = await Course.find({
      _id: { $in: progress.map((p) => p.course) },
    }).lean();
    const known = new Set([
      ...(user.profile?.skills || []),
      ...done.flatMap((c) => c.skills),
    ]);
    for (const [k, v] of user.proficiency || []) if (v >= 70) known.add(k);
    let result;
    try {
      const r = await fetch(
        (process.env.AI_URL || "http://127.0.0.1:8000") + "/discover",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            careers,
            known: [...known],
            interests: user.profile?.interests || [],
            answers,
            branch: user.profile?.branch || "",
          }),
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
    res.json(result);
  });

  // REQ-CD-4 + REQ-CD-5: accept a suggestion OR manually pick a career.
  // Changing the career resets the stored path; the next /recommendations call rebuilds it (re-evaluation).
  route("put", "/careers/select", auth, async (req, res) => {
    const career = typeof req.body.career === "string" ? req.body.career : "";
    if (!Object.keys(roles).includes(career))
      return fail(res, 400, "Unknown career");
    req.user.profile = {
      ...(req.user.profile?.toObject?.() ?? req.user.profile ?? {}),
      targetRole: career,
    };
    await req.user.save();
    await Path.updateOne(
      { user: req.user._id },
      { $set: { targetRole: career, courses: [] } },
      { upsert: true },
    );
    res.json({
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      profile: req.user.profile,
      proficiency: req.user.proficiency,
    });
  });
}
