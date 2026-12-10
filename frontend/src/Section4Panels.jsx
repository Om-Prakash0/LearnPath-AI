import React, { useState, useEffect } from "react";

export function GamificationAndReadiness({ dash, onAction }) {
  if (!dash) return null;
  const g = dash.gamification || { xp: 0, badges: [], streak: 1 };
  return (
    <>
      <div className="stats">
        <div className="stat">
          <small>Career readiness</small>
          <strong>{dash.readinessPercent}%</strong>
        </div>
        <div className="stat">
          <small>Remaining gap</small>
          <strong>{dash.remainingGapPercent}%</strong>
        </div>
        <div className="stat">
          <small>XP · Streak</small>
          <strong>
            {g.xp} XP · {g.streak}d 🔥
          </strong>
        </div>
        <div className="stat">
          <small>Completed (C / Cert / Proj)</small>
          <strong>
            {dash.counts?.courses || 0} / {dash.counts?.certifications || 0} /{" "}
            {dash.counts?.projects || 0}
          </strong>
        </div>
      </div>

      <section className="panel">
        <span className="eyebrow">NEXT RECOMMENDED ACTION</span>
        <p>
          <strong>{dash.nextAction}</strong>
        </p>
        {g.badges?.length > 0 && (
          <div className="tags">
            {g.badges.map((b) => (
              <span key={b}>🏅 {b}</span>
            ))}
          </div>
        )}
        {dash.notifications?.length > 0 && (
          <div style={{ marginTop: "0.75rem" }}>
            <small>
              <strong>Adaptive Roadmap Updates:</strong>
            </small>
            {dash.notifications.slice(-3).map((n, i) => (
              <div className="line" key={i}>
                {n.message}
              </div>
            ))}
          </div>
        )}
        {onAction && (
          <div className="actions" style={{ marginTop: "0.75rem" }}>
            <button className="primary" onClick={onAction}>
              Explore Certifications & Projects →
            </button>
          </div>
        )}
      </section>
    </>
  );
}

export function CertsAndProjectsPanel({ api, run, msg, user, onUpdated }) {
  const [certs, setCerts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [itemStatus, setItemStatus] = useState({});

  async function load() {
    const [c, p, prog] = await Promise.all([
      api("/certifications"),
      api("/projects"),
      api("/progress"),
    ]);
    setCerts(c);
    setProjects(p);
    const map = {};
    for (const row of prog) {
      if (row.itemId) map[row.itemId] = row.status;
    }
    setItemStatus(map);
  }

  useEffect(() => {
    run(load);
  }, [user?.profile?.targetRole]);

  function mark(type, id, status) {
    run(async () => {
      const res = await api(`/items/${type}/${id}/progress`, "PUT", { status });
      await load();
      if (onUpdated) await onUpdated();
      msg(
        status === "Completed"
          ? `Marked ${type} completed! XP updated (${res.gamification?.xp || 0} XP).`
          : `Marked ${type} in progress.`,
      );
    });
  }

  return (
    <>
      <section className="panel">
        <h2>Recommended Certifications (SRS 4.6)</h2>
        <p>
          Role-aligned certifications for{" "}
          <strong>{user?.profile?.targetRole || "your target role"}</strong>.
        </p>
      </section>
      <div className="cards">
        {certs.map((c) => (
          <article className="course" key={c._id}>
            <div className="cardtop">
              <span className="tag">{c.level}</span>
              <span>{c.cost}</span>
            </div>
            <h3>{c.title}</h3>
            <p>
              {c.provider} · {c.duration}
            </p>
            <div className="tags">
              {(c.skills || []).map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            <div className="match">{c.reason}</div>
            <small>Status: {itemStatus[c._id] || "Not started"}</small>
            <div className="actions">
              <button
                className="quiet"
                onClick={() => mark("certification", c._id, "In Progress")}
              >
                In Progress
              </button>
              <button
                className="primary"
                onClick={() => mark("certification", c._id, "Completed")}
              >
                Complete (+100 XP)
              </button>
            </div>
          </article>
        ))}
        {!certs.length && (
          <p>No certifications found for this career role yet.</p>
        )}
      </div>

      <section className="panel" style={{ marginTop: "1.5rem" }}>
        <h2>Hands-On Portfolio Projects (SRS 4.7)</h2>
        <p>
          Build real projects to prove your readiness on your career dashboard.
        </p>
      </section>
      <div className="cards">
        {projects.map((p) => (
          <article className="course" key={p._id}>
            <div className="cardtop">
              <span className="tag">{p.difficulty}</span>
              <span>{p.estimatedHours} hrs</span>
            </div>
            <h3>{p.title}</h3>
            <p>{p.description}</p>
            <div className="tags">
              {(p.skills || []).map((s) => (
                <span key={s}>{s}</span>
              ))}
            </div>
            {p.deliverables?.length > 0 && (
              <small>Deliverables: {p.deliverables.join(", ")}</small>
            )}
            <small>Status: {itemStatus[p._id] || "Not started"}</small>
            <div className="actions">
              <button
                className="quiet"
                onClick={() => mark("project", p._id, "In Progress")}
              >
                Start Project
              </button>
              <button
                className="primary"
                onClick={() => mark("project", p._id, "Completed")}
              >
                Complete (+150 XP)
              </button>
            </div>
          </article>
        ))}
        {!projects.length && <p>No projects found for this career role yet.</p>}
      </div>
    </>
  );
}

export function StagedRoadmapPanel({ api, run, msg, user }) {
  const [staged, setStaged] = useState(null);

  function generate() {
    run(async () => {
      const res = await api("/roadmap/staged", "POST", {
        targetRole: user?.profile?.targetRole,
      });
      setStaged(res);
      msg("Staged roadmap generated & synchronized.");
    });
  }

  return (
    <section className="panel" style={{ marginTop: "1rem" }}>
      <div className="cardtop">
        <h3>Stage-by-Stage Career Roadmap (SRS 4.4 & 4.10)</h3>
        <button className="primary" onClick={generate}>
          Generate / Re-evaluate Stages
        </button>
      </div>
      {staged?.stages?.length > 0 && (
        <div className="timeline" style={{ marginTop: "1rem" }}>
          {staged.stages.map((s, idx) => (
            <div className="step" key={idx}>
              <span className="number">{s.stageNumber}</span>
              <div className="panel" style={{ width: "100%" }}>
                <div className="cardtop">
                  <strong>{s.title}</strong>
                  <span className="tag">{s.estimatedTime}</span>
                </div>
                <p>{s.outcome}</p>
                <small>
                  Prerequisites:{" "}
                  {s.prerequisites?.length ? s.prerequisites.join(", ") : "None"}{" "}
                  · Courses: {s.courses?.length || 0} · Certs:{" "}
                  {s.certifications?.length || 0} · Projects:{" "}
                  {s.projects?.length || 0}
                </small>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function AdminSection4Panel({ api, run, msg, roles }) {
  const [weights, setWeights] = useState({
    skills: 30,
    interests: 25,
    careerGoal: 25,
    difficulty: 10,
    time: 10,
  });
  const [certs, setCerts] = useState([]);
  const [projects, setProjects] = useState([]);

  async function load() {
    const [w, c, p] = await Promise.all([
      api("/admin/weights"),
      api("/certifications"),
      api("/projects"),
    ]);
    setWeights({
      skills: w.skills,
      interests: w.interests,
      careerGoal: w.careerGoal,
      difficulty: w.difficulty,
      time: w.time,
    });
    setCerts(c);
    setProjects(p);
  }

  useEffect(() => {
    run(load);
  }, []);

  const roleNames = Object.keys(roles || {});
  const totalWeight =
    Number(weights.skills) +
    Number(weights.interests) +
    Number(weights.careerGoal) +
    Number(weights.difficulty) +
    Number(weights.time);

  return (
    <>
      <section className="panel">
        <h2>AI Recommendation Weights (SRS 4.5 & 4.11)</h2>
        <p>
          Configure scoring factor weights (must sum to 100%). Current sum:{" "}
          <strong>{totalWeight}%</strong>
        </p>
        <div className="formgrid">
          {["skills", "interests", "careerGoal", "difficulty", "time"].map(
            (k) => (
              <label key={k}>
                {k} (%)
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={weights[k]}
                  onChange={(e) =>
                    setWeights({ ...weights, [k]: Number(e.target.value) })
                  }
                />
              </label>
            ),
          )}
        </div>
        <button
          className="primary"
          onClick={() =>
            run(async () => {
              await api("/admin/weights", "PUT", weights);
              msg("AI recommendation weights saved.");
            })
          }
        >
          Save AI Weights
        </button>
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <h2>Add Certification (SRS 4.11)</h2>
        <form
          className="formgrid"
          onSubmit={(e) => {
            e.preventDefault();
            const b = Object.fromEntries(new FormData(e.target));
            b.skills = b.skills
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean);
            run(async () => {
              await api("/certifications", "POST", b);
              e.target.reset();
              await load();
              msg("Certification added.");
            });
          }}
        >
          <label>
            Title
            <input name="title" required />
          </label>
          <label>
            Provider
            <input name="provider" required />
          </label>
          <label>
            Career Goal
            <select name="careerGoal" required>
              {roleNames.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Level
            <select name="level">
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </label>
          <label>
            Cost
            <input name="cost" defaultValue="Free" />
          </label>
          <label>
            Duration
            <input name="duration" defaultValue="4 weeks" />
          </label>
          <label className="wide">
            Skills (comma-separated)
            <input name="skills" required />
          </label>
          <button className="primary">Add Certification</button>
        </form>
        {certs.map((c) => (
          <div className="line" key={c._id}>
            {c.title} ({c.careerGoal} · {c.cost})
            <button
              className="danger"
              onClick={() =>
                run(async () => {
                  await api("/certifications/" + c._id, "DELETE");
                  await load();
                })
              }
            >
              Delete
            </button>
          </div>
        ))}
      </section>

      <section className="panel" style={{ marginTop: "1rem" }}>
        <h2>Add Portfolio Project (SRS 4.11)</h2>
        <form
          className="formgrid"
          onSubmit={(e) => {
            e.preventDefault();
            const b = Object.fromEntries(new FormData(e.target));
            b.skills = b.skills
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean);
            b.deliverables = b.deliverables
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean);
            run(async () => {
              await api("/projects", "POST", b);
              e.target.reset();
              await load();
              msg("Project added.");
            });
          }}
        >
          <label>
            Title
            <input name="title" required />
          </label>
          <label>
            Career Goal
            <select name="careerGoal" required>
              {roleNames.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Difficulty
            <select name="difficulty">
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </label>
          <label>
            Estimated Hours
            <input name="estimatedHours" type="number" defaultValue="15" />
          </label>
          <label className="wide">
            Description
            <input name="description" required />
          </label>
          <label>
            Skills (comma-separated)
            <input name="skills" required />
          </label>
          <label>
            Deliverables (comma-separated)
            <input name="deliverables" defaultValue="GitHub Repo, Live Demo" />
          </label>
          <button className="primary">Add Project</button>
        </form>
        {projects.map((p) => (
          <div className="line" key={p._id}>
            {p.title} ({p.careerGoal} · {p.estimatedHours} hrs)
            <button
              className="danger"
              onClick={() =>
                run(async () => {
                  await api("/projects/" + p._id, "DELETE");
                  await load();
                })
              }
            >
              Delete
            </button>
          </div>
        ))}
      </section>
    </>
  );
}