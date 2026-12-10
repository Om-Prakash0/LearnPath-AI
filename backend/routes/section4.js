import {
  Certification,
  Project,
  WeightConfig,
} from "../models.js";

export function registerSection4Routes({
  route,
  auth,
  staff,
  admin,
  fail,
  str,
  arr,
  User,
  Course,
  Progress,
  Path,
  Result,
  roles,
}) {
  const aiBase = () => process.env.AI_URL || "http://127.0.0.1:8000";

  // Helper: award XP, update streak, and unlock milestone badges (SRS 4.9)
  async function awardGamification(user, xpGain, itemType) {
    if (!user.gamification) {
      user.gamification = { xp: 0, badges: [], streak: 1, lastActiveDate: new Date() };
    }
    user.gamification.xp += xpGain;

    const today = new Date().toDateString();
    const last = user.gamification.lastActiveDate
      ? new Date(user.gamification.lastActiveDate).toDateString()
      : "";
    if (today !== last) {
      user.gamification.streak = (user.gamification.streak || 0) + 1;
      user.gamification.lastActiveDate = new Date();
    }

    const badges = new Set(user.gamification.badges || []);
    if (user.gamification.xp >= 100) badges.add("Fast Starter");
    if (user.gamification.xp >= 500) badges.add("Roadmap Achiever");
    if (itemType === "project") badges.add("Hands-On Builder");
    if (itemType === "certification") badges.add("Certified Pro");
    user.gamification.badges = [...badges];
    await user.save();
    return user.gamification;
  }

  // 1. Admin Recommendation Weights (SRS 4.5 & 4.11)
  route("get", "/admin/weights", auth, admin, async (req, res) => {
    let config = await WeightConfig.findOne();
    if (!config) config = await WeightConfig.create({});
    res.json(config);
  });

  route("put", "/admin/weights", auth, admin, async (req, res) => {
    const keys = ["skills", "interests", "careerGoal", "difficulty", "time"];
    const next = {};
    for (const k of keys) next[k] = Number(req.body[k]);
    if (Object.values(next).some((v) => !Number.isFinite(v) || v < 0))
      return fail(res, 400, "Weights must be non-negative numbers");
    const sum = Object.values(next).reduce((a, b) => a + b, 0);
    if (sum !== 100)
      return fail(res, 400, "Recommendation weights must sum to 100%");
    const config = await WeightConfig.findOneAndUpdate(
      {},
      { $set: next },
      { upsert: true, new: true },
    );
    res.json(config);
  });

  // 2. Certifications CRUD & Recommendations (SRS 4.6 & 4.11)
  route("get", "/certifications", auth, async (req, res) => {
    const goal = req.query.careerGoal || req.user.profile?.targetRole;
    const filter = goal ? { careerGoal: goal } : {};
    const certs = await Certification.find(filter).lean();
    const known = new Set(req.user.profile?.skills || []);
    res.json(
      certs.map((c) => ({
        ...c,
        reason: `Validates ${c.skills?.filter((s) => !known.has(s)).join(", ") || c.skills?.join(", ") || "core"} skills for ${c.careerGoal}`,
      })),
    );
  });

  route("post", "/certifications", auth, staff, async (req, res) => {
    const title = str(req.body.title);
    if (!title) return fail(res, 400, "Title required");
    res.status(201).json(
      await Certification.create({
        title,
        provider: str(req.body.provider),
        level: ["Beginner", "Intermediate", "Advanced"].includes(req.body.level)
          ? req.body.level
          : "Beginner",
        cost: str(req.body.cost) || "Free",
        skills: arr(req.body.skills),
        careerGoal: str(req.body.careerGoal),
        duration: str(req.body.duration),
        url: str(req.body.url, 1000),
      }),
    );
  });

  route("delete", "/certifications/:id", auth, staff, async (req, res) => {
    await Certification.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  });

  // 3. Projects CRUD & Recommendations (SRS 4.7 & 4.11)
  route("get", "/projects", auth, async (req, res) => {
    const goal = req.query.careerGoal || req.user.profile?.targetRole;
    const filter = goal ? { careerGoal: goal } : {};
    res.json(await Project.find(filter).lean());
  });

  route("post", "/projects", auth, staff, async (req, res) => {
    const title = str(req.body.title);
    if (!title) return fail(res, 400, "Title required");
    res.status(201).json(
      await Project.create({
        title,
        description: str(req.body.description, 2000),
        difficulty: ["Beginner", "Intermediate", "Advanced"].includes(
          req.body.difficulty,
        )
          ? req.body.difficulty
          : "Beginner",
        skills: arr(req.body.skills),
        careerGoal: str(req.body.careerGoal),
        estimatedHours: Number(req.body.estimatedHours) || 10,
        deliverables: arr(req.body.deliverables),
      }),
    );
  });

  route("delete", "/projects/:id", auth, staff, async (req, res) => {
    await Project.findByIdAndDelete(req.params.id);
    res.json({ message: "Deleted" });
  });

  // 4. Track Progress on Certs/Projects + Gamification XP + Adaptive Re-evaluation (SRS 4.6, 4.7, 4.9, 4.10)
  route("put", "/items/:type/:id/progress", auth, async (req, res) => {
    const { type, id } = req.params;
    const { status } = req.body;
    if (!["course", "certification", "project"].includes(type))
      return fail(res, 400, "Invalid item type");
    if (!["In Progress", "Completed"].includes(status))
      return fail(res, 400, "Invalid status");

    const filter =
      type === "course"
        ? { user: req.user._id, course: id }
        : { user: req.user._id, itemId: id, itemType: type };

    const existing = await Progress.findOne(filter);
    const wasCompleted = existing?.status === "Completed";

    const doc = await Progress.findOneAndUpdate(
      filter,
      { $set: { ...filter, status } },
      { upsert: true, new: true },
    );

    let gamification = req.user.gamification;
    if (status === "Completed" && !wasCompleted) {
      const xpTable = { course: 50, certification: 100, project: 150 };
      gamification = await awardGamification(req.user, xpTable[type], type);
    }

    // Trigger adaptive re-evaluation on completion (SRS 4.10)
    const activePath = await Path.findOne({ user: req.user._id, status: "Active" });
    const latestQuiz = await Result.findOne({ user: req.user._id }).sort({ createdAt: -1 });
    const completedAll = await Progress.find({ user: req.user._id, status: "Completed" });

    if (activePath?.stages?.length) {
      try {
        const remedialCourses = await Course.find({ isRemedial: true }).lean();
        const r = await fetch(`${aiBase()}/reevaluate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target_role: activePath.targetRole,
            known: req.user.profile?.skills || [],
            target_skills: roles[activePath.targetRole] || [],
            completed_ids: completedAll.map((p) => String(p.course || p.itemId)),
            stages: activePath.stages,
            latest_quiz_score: latestQuiz?.score ?? null,
            latest_quiz_skill: latestQuiz?.skill ?? null,
            remedial_courses: remedialCourses,
          }),
          signal: AbortSignal.timeout(3000),
        });
        if (r.ok) {
          const adaptive = await r.json();
          activePath.stages = adaptive.updated_stages;
          for (const msg of adaptive.notifications || []) {
            activePath.notifications.push({ message: msg });
          }
          await activePath.save();
        }
      } catch {
        // Safe fallback if AI service is unavailable (SRS 5.2)
      }
    }

    res.json({ progress: doc, gamification, notifications: activePath?.notifications || [] });
  });

  // 5. Generate Staged Roadmap (SRS 4.4)
  route("post", "/roadmap/staged", auth, async (req, res) => {
    const targetRole = req.body.targetRole || req.user.profile?.targetRole;
    if (!targetRole || !roles[targetRole])
      return fail(res, 400, "Select a valid target career role first");

    const targetSkills = roles[targetRole];
    const [courses, certifications, projects] = await Promise.all([
      Course.find({ skills: { $in: targetSkills } }).lean(),
      Certification.find({ careerGoal: targetRole }).lean(),
      Project.find({ careerGoal: targetRole }).lean(),
    ]);

    let stages = [];
    try {
      const r = await fetch(`${aiBase()}/roadmap/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target_role: targetRole,
          known: req.user.profile?.skills || [],
          target_skills: targetSkills,
          courses,
          certifications,
          projects,
        }),
        signal: AbortSignal.timeout(3500),
      });
      if (!r.ok) throw Error();
      const data = await r.json();
      stages = data.stages;
    } catch {
      // Safe fallback generic staged roadmap (SRS 5.2)
      stages = ["Beginner", "Intermediate", "Advanced"].map((lvl, idx) => ({
        stageNumber: idx + 1,
        title: `Stage ${idx + 1}: ${lvl} ${targetRole}`,
        outcome: `Build ${lvl.toLowerCase()} readiness for ${targetRole}`,
        estimatedTime: `${(idx + 1) * 3} weeks`,
        prerequisites: idx === 0 ? [] : [`Stage ${idx}`],
        skills: targetSkills,
        courses: courses.filter((c) => c.difficulty === lvl).map((c) => c._id),
        certifications: certifications.filter((c) => c.level === lvl).map((c) => c._id),
        projects: projects.filter((p) => p.difficulty === lvl).map((p) => p._id),
      }));
    }

    const updated = await Path.findOneAndUpdate(
      { user: req.user._id, status: "Active" },
      { $set: { targetRole, stages, status: "Active" } },
      { upsert: true, new: true },
    );
    res.json(updated);
  });

  // 6. Career Readiness Dashboard (SRS 4.8 & 4.9)
  route("get", "/dashboard", auth, async (req, res) => {
    const targetRole = req.user.profile?.targetRole || "";
    const targetSkills = roles[targetRole] || [];
    const known = new Set(req.user.profile?.skills || []);
    for (const [k, v] of req.user.proficiency || []) {
      if (v >= 70) known.add(k);
    }

    const completed = await Progress.find({ user: req.user._id, status: "Completed" }).lean();
    const activePath = await Path.findOne({ user: req.user._id, status: "Active" }).lean();
    const archivedCount = await Path.countDocuments({ user: req.user._id, status: "Archived" });

    const counts = {
      skills: known.size,
      courses: completed.filter((p) => p.itemType === "course" || p.course).length,
      certifications: completed.filter((p) => p.itemType === "certification").length,
      projects: completed.filter((p) => p.itemType === "project").length,
    };

    const matchedSkills = targetSkills.filter((s) => known.has(s)).length;
    const skillReadiness = targetSkills.length
      ? Math.round((matchedSkills / targetSkills.length) * 100)
      : 0;
    const itemBonus = Math.min(30, (counts.courses + counts.certifications + counts.projects) * 5);
    const readinessPercent = Math.min(100, Math.round(skillReadiness * 0.7 + itemBonus));

    const missingSkills = targetSkills.filter((s) => !known.has(s));
    const nextAction = missingSkills.length
      ? `Learn ${missingSkills[0]} to close your top skill gap for ${targetRole}`
      : targetRole
        ? `Complete a portfolio project for ${targetRole}`
        : "Select a target career in Career Discovery";

    res.json({
      targetRole,
      readinessPercent,
      remainingGapPercent: Math.max(0, 100 - readinessPercent),
      counts,
      nextAction,
      gamification: req.user.gamification || { xp: 0, badges: [], streak: 1 },
      notifications: activePath?.notifications || [],
      archivedRoadmapsCount: archivedCount,
    });
  });
}