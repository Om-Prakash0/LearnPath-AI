import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import CareerDiscovery from "./CareerDiscovery.jsx";
import {
  GamificationAndReadiness,
  CertsAndProjectsPanel,
  StagedRoadmapPanel,
  AdminSection4Panel,
} from "./Section4Panels.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const split = (s) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

const empty = {
  title: "",
  description: "",
  category: "",
  difficulty: "Beginner",
  duration: 10,
  skills: [],
  prerequisites: [],
  syllabus: [],
  url: "",
};

function App() {
  const [token, setToken] = useState(sessionStorage.getItem("token") || ""),
    [user, setUser] = useState(null),
    [page, setPage] = useState("Overview"),
    [mode, setMode] = useState(
      new URLSearchParams(location.search).has("reset") ? "reset" : "login",
    ),
    [message, msg] = useState(""),
    [courses, setCourses] = useState([]),
    [progress, setProgress] = useState([]),
    [data, setData] = useState({
      gaps: [],
      path: [],
      recommendations: [],
      known: [],
      uncovered: [],
    }),
    [tax, setTax] = useState({ roles: {}, taxonomy: [] }),
    [quizzes, setQuizzes] = useState([]),
    [results, setResults] = useState([]),
    [report, setReport] = useState(null),
    [dash, setDash] = useState(null),
    [users, setUsers] = useState([]),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [difficulty, setDifficulty] = useState(""),
    [skill, setSkill] = useState(""),
    [maxHours, setMaxHours] = useState(""),
    [compare, setCompare] = useState([]),
    [selected, setSelected] = useState(null),
    [edit, setEdit] = useState(null),
    [quiz, setQuiz] = useState(null),
    [answers, setAnswers] = useState({}),
    [seconds, setSeconds] = useState(0),
    [busy, setBusy] = useState(false);

  async function api(path, method = "GET", body) {
    const r = await fetch(API + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!r.ok) {
      let d = await r.json().catch(() => ({}));
      throw Error(d.message || "Request failed");
    }
    return r.headers.get("content-type")?.includes("text/csv")
      ? r.blob()
      : r.json();
  }

  async function run(fn) {
    msg("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      msg(
        e.message === "Failed to fetch"
          ? "Cannot reach API. Check the backend terminal."
          : e.message,
      );
    } finally {
      setBusy(false);
    }
  }

  async function refresh(u = user) {
    const [c, p, t, q, r] = await Promise.all([
      api("/courses"),
      api("/progress"),
      api("/taxonomy"),
      api("/quizzes"),
      api("/results"),
    ]);
    setCourses(c);
    setProgress(p);
    setTax(t);
    setQuizzes(q);
    setResults(r);
    if (u?.role === "learner") {
      try {
        const [rec, d] = await Promise.all([
          api("/recommendations"),
          api("/dashboard"),
        ]);
        setData(rec);
        setDash(d);
      } catch (e) {
        msg(e.message);
      }
    }
    if (u?.role === "admin") {
      const [a, b] = await Promise.all([
        api("/admin/report"),
        api("/admin/users"),
      ]);
      setReport(a);
      setUsers(b);
    }
  }

  useEffect(() => {
    if (token)
      run(async () => {
        const u = await api("/me");
        setUser(u);
        setPage(u.role === "learner" ? "Overview" : "Manage courses");
        await refresh(u);
      });
  }, [token]);

  useEffect(() => {
    if (!quiz || seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [quiz, seconds]);

  function logout() {
    sessionStorage.removeItem("token");
    setToken("");
    setUser(null);
    setDash(null);
    setData({
      gaps: [],
      path: [],
      recommendations: [],
      known: [],
      uncovered: [],
    });
    setMode("login");
    msg("");
  }

  function submitAuth(e) {
    e.preventDefault();
    const b = Object.fromEntries(new FormData(e.target));
    run(async () => {
      if (mode === "forgot") {
        msg((await api("/auth/forgot", "POST", b)).message);
        return;
      }
      if (mode === "reset") {
        msg(
          (
            await api("/auth/reset", "POST", {
              ...b,
              code: new URLSearchParams(location.search).get("reset"),
            })
          ).message,
        );
        setMode("login");
        return;
      }
      const d = await api("/auth/" + mode, "POST", b);
      sessionStorage.setItem("token", d.token);
      setToken(d.token);
    });
  }

  const status = (id) =>
    progress.find((p) => p.course === id)?.status || "Not started";
  const complete = progress.filter((p) => p.status === "Completed").length;
  const pathDone =
    data.path.length === 0
      ? user?.profile?.targetRole && data.gaps.length === 0
        ? 100
        : 0
      : 0;
  const pct =
    data.gaps.length +
    data.known.filter((s) =>
      (tax.roles[user?.profile?.targetRole] || []).includes(s),
    ).length
      ? Math.round(
          (100 *
            (tax.roles[user?.profile?.targetRole] || []).filter((s) =>
              data.known.includes(s),
            ).length) /
            (tax.roles[user?.profile?.targetRole] || []).length,
        )
      : pathDone;

  function updateCourse(id, s) {
    run(async () => {
      await api("/items/course/" + id + "/progress", "PUT", { status: s });
      await refresh();
      msg("Progress saved, XP updated, and recommendations refreshed.");
    });
  }

  function feedback(c, interaction) {
    run(async () => {
      await api("/feedback/" + c._id, "PUT", { interaction });
      await refresh();
      msg("Feedback saved.");
    });
  }

  function Card({ c }) {
    return (
      <article className="course">
        <div className="cardtop">
          <span className="tag">{c.category}</span>
          <span>{c.duration} hrs</span>
        </div>
        <h3>{c.title}</h3>
        <p>{c.description}</p>
        <div className="tags">
          {c.skills.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <small>
          {c.difficulty} · {status(c._id)}
        </small>
        {c.score !== undefined && (
          <div className="match">
            {Math.round(c.score * 100)}% match · {c.reason}
          </div>
        )}
        {c.missing?.length > 0 && (
          <small>Prerequisites: {c.missing.join(", ")}</small>
        )}
        <div className="actions">
          <button onClick={() => setSelected(c)}>Details</button>
          <button
            className="quiet"
            onClick={() =>
              setCompare((v) =>
                v.includes(c._id)
                  ? v.filter((x) => x !== c._id)
                  : [...v, c._id],
              )
            }
          >
            {compare.includes(c._id) ? "Remove" : "Compare"}
          </button>
        </div>
        {user.role === "learner" && c.score !== undefined && (
          <div className="actions">
            <button className="quiet" onClick={() => feedback(c, "Accepted")}>
              Accept
            </button>
            <button className="quiet" onClick={() => feedback(c, "Rejected")}>
              Reject
            </button>
            <button className="quiet" onClick={() => feedback(c, "Ignored")}>
              Ignore
            </button>
          </div>
        )}
      </article>
    );
  }

  if (!user)
    return (
      <div className="auth">
        <section className="hero">
          <div className="brand">
            ◈ LearnPath <b>AI</b>
          </div>
          <div>
            <span className="eyebrow">YOUR CAREER, MAPPED.</span>
            <h1>
              Learn with purpose.
              <br />
              Grow with direction.
            </h1>
            <p>
              Discover the skills you need, find relevant courses, and follow a
              personalized roadmap toward your next career.
            </p>
          </div>
          <small>
            Personalized learning · Skill intelligence · Career readiness
          </small>
        </section>
        <section className="authform">
          <form onSubmit={submitAuth}>
            <span className="eyebrow">GET STARTED</span>
            <h2>
              {mode === "register"
                ? "Create your account"
                : mode === "forgot"
                  ? "Reset password"
                  : mode === "reset"
                    ? "Choose a new password"
                    : "Welcome back"}
            </h2>
            {mode === "register" && (
              <label>
                Full name
                <input name="name" required />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Email
                <input name="email" type="email" required />
              </label>
            )}
            {mode !== "forgot" && (
              <label>
                Password
                <input
                  name="password"
                  type="password"
                  required
                  minLength={mode === "login" ? 1 : 8}
                />
              </label>
            )}
            <button disabled={busy} className="primary">
              {mode === "login"
                ? "Sign in"
                : mode === "register"
                  ? "Create account"
                  : "Submit"}
            </button>
            <div className="actions">
              <button
                type="button"
                className="quiet"
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  msg("");
                }}
              >
                {mode === "login" ? "Create an account" : "Back to sign in"}
              </button>
              {mode === "login" && (
                <button
                  type="button"
                  className="quiet"
                  onClick={() => setMode("forgot")}
                >
                  Forgot password?
                </button>
              )}
            </div>
            {token && (
              <button type="button" onClick={logout}>
                Clear session
              </button>
            )}
            {message && (
              <p role="alert" className="notice">
                {message}
              </p>
            )}
          </form>
        </section>
      </div>
    );

  const nav =
    user.role === "learner"
      ? [
          "Overview",
          "My profile",
          "Career discovery",
          "Assessments",
          "Explore courses",
          "Certs & Projects",
          "Learning path",
          "Progress",
        ]
      : [
          "Manage courses",
          "Manage quizzes",
          ...(user.role === "admin"
            ? ["Admin dashboard", "AI & Catalog Config", "Manage users", "Taxonomy"]
            : []),
        ];

  const filtered = courses.filter(
    (c) =>
      (c.title + " " + c.description + " " + c.skills.join(" "))
        .toLowerCase()
        .includes(query.toLowerCase()) &&
      (!category || c.category === category) &&
      (!difficulty || c.difficulty === difficulty) &&
      (!skill || c.skills.includes(skill)) &&
      (!maxHours || c.duration <= Number(maxHours)),
  );

  return (
    <div className="shell">
      <aside>
        <div className="brand">
          ◈ LearnPath <b>AI</b>
        </div>
        <p className="eyebrow">WORKSPACE</p>
        {nav.map((n) => (
          <button
            key={n}
            className={page === n ? "nav active" : "nav"}
            onClick={() => {
              setPage(n);
              msg("");
            }}
          >
            {n}
          </button>
        ))}
        <div className="account">
          <strong>{user.name}</strong>
          <small>{user.role}</small>
          <button className="quiet" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main>
        <header>
          <div>
            <span className="eyebrow">LEARNING INTELLIGENCE</span>
            <h1>{page}</h1>
          </div>
          <button
            className="quiet"
            onClick={() => run(() => refresh())}
            disabled={busy}
          >
            ↻ Refresh
          </button>
        </header>
        {message && (
          <div role="status" className="notice">
            {message}
          </div>
        )}
        {page === "Overview" && (
          <>
            <section className="banner">
              <span className="eyebrow">YOUR PERSONAL ROADMAP</span>
              <h2>Hello, {user.name.split(" ")[0]}.</h2>
              <p>
                {user.profile?.targetRole
                  ? `Keep moving toward your goal: ${user.profile.targetRole}.`
                  : "Complete your profile to unlock a personalized learning path."}
              </p>
              <button
                onClick={() =>
                  setPage(
                    user.profile?.targetRole ? "Learning path" : "My profile",
                  )
                }
              >
                {user.profile?.targetRole
                  ? "View learning path"
                  : "Set career goal"}{" "}
                →
              </button>
            </section>
            <div className="stats">
              <Stat title="Completed courses" value={complete} />
              <Stat title="Career skill coverage" value={`${pct || 0}%`} />
              <Stat title="Skills to develop" value={data.gaps.length} />
            </div>
            <GamificationAndReadiness
              dash={dash}
              onAction={() => setPage("Certs & Projects")}
            />
            <h2>Skill gaps</h2>
            <div className="tags">
              {data.gaps.map((s) => (
                <span key={s}>{s}</span>
              ))}
              {!data.gaps.length && (
                <p>
                  No gaps identified yet. Set a career goal or take an
                  assessment.
                </p>
              )}
            </div>
            <h2>Recommended for you</h2>
            <div className="cards">
              {data.recommendations.map((c) => (
                <Card c={c} key={c._id} />
              ))}
            </div>
          </>
        )}
        {page === "My profile" && (
          <form
            className="panel formgrid"
            key={user.id}
            onSubmit={(e) => {
              e.preventDefault();
              const b = Object.fromEntries(new FormData(e.target));
              b.skills = new FormData(e.target).getAll("skills");
              b.interests = split(b.interests);
              run(async () => {
                const u = await api("/profile", "PUT", b);
                setUser(u);
                await refresh(u);
                msg("Profile saved.");
              });
            }}
          >
            {[
              ["degree", "Degree"],
              ["major", "Major"],
              ["university", "University"],
              ["graduationYear", "Graduation year"],
              ["domain", "Preferred domain"],
            ].map(([k, l]) => (
              <label key={k}>
                {l}
                <input
                  name={k}
                  defaultValue={user.profile?.[k] || ""}
                  type={k === "graduationYear" ? "number" : "text"}
                />
              </label>
            ))}
            <label>
              Target job role
              <select
                name="targetRole"
                defaultValue={user.profile?.targetRole || ""}
              >
                <option value="">Not chosen yet</option>
                {Object.keys(tax.roles).map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              Learning pace
              <select
                name="pace"
                defaultValue={user.profile?.pace || "Relaxed"}
              >
                <option>Relaxed</option>
                <option>Intensive</option>
              </select>
            </label>
            <label>
              Experience
              <select
                name="level"
                defaultValue={user.profile?.level || "Beginner"}
              >
                <option>Beginner</option>
                <option>Intermediate</option>
                <option>Advanced</option>
              </select>
            </label>
            <label>
              Interests (comma-separated)
              <input
                name="interests"
                defaultValue={user.profile?.interests?.join(", ") || ""}
              />
            </label>
            <label>
              B.Tech branch
              <select name="branch" defaultValue={user.profile?.branch || ""}>
                <option value="">Select branch</option>
                {["CSE", "IT", "ECE", "EE", "Mechanical", "Civil", "Other"].map(
                  (b) => (
                    <option key={b}>{b}</option>
                  ),
                )}
              </select>
            </label>
            <label>
              Year
              <select name="year" defaultValue={user.profile?.year || ""}>
                <option value="">Select year</option>
                {[1, 2, 3, 4].map((y) => (
                  <option key={y}>{y}</option>
                ))}
              </select>
            </label>
            <label>
              CGPA (0-10)
              <input
                name="cgpa"
                type="number"
                step="0.01"
                min="0"
                max="10"
                defaultValue={user.profile?.cgpa ?? ""}
              />
            </label>
            <label>
              Study hours per week
              <input
                name="availableHours"
                type="number"
                min="1"
                max="80"
                defaultValue={user.profile?.availableHours ?? ""}
              />
            </label>
            <label>
              Learning style
              <select
                name="learningStyle"
                defaultValue={user.profile?.learningStyle || "Videos"}
              >
                <option>Videos</option>
                <option>Reading</option>
                <option>Hands-on projects</option>
              </select>
            </label>
            <fieldset className="wide">
              <legend>Current skills</legend>
              <div className="checks">
                {tax.taxonomy
                  .filter((t) => t.type === "Skill")
                  .map((t) => (
                    <label key={t._id}>
                      <input
                        type="checkbox"
                        name="skills"
                        value={t.name}
                        defaultChecked={user.profile?.skills?.includes(t.name)}
                      />
                      {t.name}
                    </label>
                  ))}
              </div>
            </fieldset>
            <button className="primary">Save profile</button>
          </form>
        )}
        {page === "Career discovery" && (
          <CareerDiscovery
            api={api}
            run={run}
            msg={msg}
            user={user}
            setUser={setUser}
            refresh={refresh}
            setPage={setPage}
            roles={tax.roles}
          />
        )}
        {page === "Assessments" && (
          <>
            {quiz ? (
              <section className="panel">
                <h2>
                  {quiz.title} · {seconds}s left
                </h2>
                <progress
                  value={Object.keys(answers).length}
                  max={quiz.questions.length}
                />
                {quiz.questions.map((q, i) => (
                  <fieldset key={i} disabled={!seconds}>
                    <legend>
                      {i + 1}. {q.text}
                    </legend>
                    {q.options.map((o, j) => (
                      <label className="option" key={j}>
                        <input
                          type="radio"
                          name={"q" + i}
                          checked={answers[i] === j}
                          onChange={() => setAnswers({ ...answers, [i]: j })}
                        />
                        {o}
                      </label>
                    ))}
                  </fieldset>
                ))}
                <button
                  className="primary"
                  onClick={() =>
                    run(async () => {
                      const r = await api(
                        "/quizzes/" + quiz._id + "/submit",
                        "POST",
                        {
                          answers: quiz.questions.map(
                            (_, i) => answers[i] ?? -1,
                          ),
                        },
                      );
                      setQuiz(null);
                      await refresh();
                      msg("Assessment score: " + r.score + "%");
                    })
                  }
                >
                  Submit assessment
                </button>
              </section>
            ) : (
              <div className="cards">
                {quizzes.map((q) => (
                  <article className="course" key={q._id}>
                    <h3>{q.title}</h3>
                    <p>{q.questions.length} questions</p>
                    <button
                      onClick={() => {
                        setQuiz(q);
                        setAnswers({});
                        setSeconds(q.questions.length * 60);
                      }}
                    >
                      Start assessment
                    </button>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
        {(page === "Explore courses" || page === "Manage courses") && (
          <>
            <div className="filters">
              <input
                placeholder="Search courses or skills"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All categories</option>
                {[...new Set(courses.map((c) => c.category))].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="">All levels</option>
                {["Beginner", "Intermediate", "Advanced"].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select value={skill} onChange={(e) => setSkill(e.target.value)}>
                <option value="">All skills</option>
                {[...new Set(courses.flatMap((c) => c.skills))].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                placeholder="Max hours"
                value={maxHours}
                onChange={(e) => setMaxHours(e.target.value)}
              />
              {page === "Manage courses" && (
                <button onClick={() => setEdit({ ...empty })}>
                  + Add course
                </button>
              )}
            </div>
            {compare.length > 0 && (
              <section className="panel">
                <h2>Compare courses</h2>
                <div className="tablewrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Course</th>
                        <th>Skills</th>
                        <th>Prerequisites</th>
                        <th>Hours</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courses
                        .filter((c) => compare.includes(c._id))
                        .map((c) => (
                          <tr key={c._id}>
                            <td>{c.title}</td>
                            <td>{c.skills.join(", ")}</td>
                            <td>{c.prerequisites.join(", ") || "None"}</td>
                            <td>{c.duration}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <button className="quiet" onClick={() => setCompare([])}>
                  Clear comparison
                </button>
              </section>
            )}
            <div className="cards">
              {filtered.map((c) => (
                <div key={c._id}>
                  <Card c={c} />
                  {page === "Manage courses" && (
                    <div className="actions">
                      <button onClick={() => setEdit(c)}>Edit</button>
                      <button
                        className="danger"
                        onClick={() =>
                          confirm("Delete course?") &&
                          run(async () => {
                            await api("/courses/" + c._id, "DELETE");
                            await refresh();
                          })
                        }
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
        {page === "Certs & Projects" && (
          <CertsAndProjectsPanel
            api={api}
            run={run}
            msg={msg}
            user={user}
            onUpdated={() => refresh()}
          />
        )}
        {page === "Learning path" && (
          <>
            <section className="panel">
              <h2>
                {user.profile?.targetRole || "Choose a career goal first"}
              </h2>
              <p>
                Courses are arranged so prerequisites come before advanced
                topics.
              </p>
              {data.uncovered.length > 0 && (
                <p>Catalog gaps: {data.uncovered.join(", ")}</p>
              )}
              <button onClick={() => setPage("My profile")}>Change goal</button>
            </section>
            <StagedRoadmapPanel api={api} run={run} msg={msg} user={user} />
            <div className="timeline">
              {data.path.map((c, i) => (
                <div className="step" key={c._id}>
                  <span className="number">{i + 1}</span>
                  <div>
                    <Card c={c} />
                    <details>
                      <summary>Alternative courses</summary>
                      {courses
                        .filter(
                          (x) =>
                            x._id !== c._id &&
                            x.skills.some((s) => c.skills.includes(s)),
                        )
                        .map((x) => (
                          <button
                            className="quiet"
                            key={x._id}
                            onClick={() => setSelected(x)}
                          >
                            {x.title}
                          </button>
                        ))}
                    </details>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {page === "Progress" && (
          <>
            <div className="stats">
              <Stat title="Completed" value={complete} />
              <Stat
                title="In progress"
                value={
                  progress.filter((p) => p.status === "In Progress").length
                }
              />
              <Stat title="Career skill coverage" value={`${pct || 0}%`} />
            </div>
            <section className="panel">
              <h2>Skill coverage</h2>
              <progress value={pct || 0} max="100" />
              <h2>Course history</h2>
              {progress.map((p) => (
                <div className="line" key={p._id}>
                  {courses.find((c) => c._id === p.course)?.title ||
                    `${p.itemType || "Course"}`}{" "}
                  <b>{p.status}</b>
                </div>
              ))}
              <h2>Assessment history</h2>
              {results.map((r) => (
                <div className="line" key={r._id}>
                  {r.skill}
                  <b>{r.score}%</b>
                </div>
              ))}
            </section>
          </>
        )}
        {page === "Manage quizzes" && (
          <section className="panel">
            <h2>Create assessment</h2>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const b = Object.fromEntries(new FormData(e.target));
                run(async () => {
                  await api("/quizzes", "POST", {
                    skill: b.skill,
                    title: b.title,
                    questions: JSON.parse(b.questions),
                  });
                  await refresh();
                  msg("Quiz created");
                });
              }}
            >
              <label>
                Title
                <input name="title" required />
              </label>
              <label>
                Skill
                <input name="skill" required />
              </label>
              <label>
                Questions (JSON)
                <textarea
                  name="questions"
                  rows="7"
                  defaultValue={JSON.stringify(
                    [
                      {
                        text: "Sample question?",
                        options: ["A", "B"],
                        answer: 0,
                      },
                    ],
                    null,
                    2,
                  )}
                />
              </label>
              <button>Create quiz</button>
            </form>
            {quizzes.map((q) => (
              <p key={q._id}>
                {q.title} · {q.questions.length} questions
              </p>
            ))}
          </section>
        )}
        {page === "Admin dashboard" && report && (
          <>
            <div className="stats">
              {["users", "courses", "completed", "averageRating"].map((k) => (
                <Stat
                  key={k}
                  title={k}
                  value={Number(report[k]).toFixed(
                    k === "averageRating" ? 1 : 0,
                  )}
                />
              ))}
            </div>
            <button
              onClick={() =>
                run(async () => {
                  const blob = await api("/admin/export");
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = "engagement.csv";
                  a.click();
                  URL.revokeObjectURL(url);
                })
              }
            >
              Export engagement CSV
            </button>
            <section className="panel">
              <h2>Recent system logs</h2>
              {report.logs.map((l) => (
                <div className="line" key={l._id}>
                  {l.event} · {l.detail}
                  <small>{new Date(l.createdAt).toLocaleString()}</small>
                </div>
              ))}
            </section>
          </>
        )}
        {page === "AI & Catalog Config" && (
          <AdminSection4Panel
            api={api}
            run={run}
            msg={msg}
            roles={tax.roles}
          />
        )}
        {page === "Manage users" && (
          <section className="panel tablewrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u._id}>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        disabled={u._id === user.id}
                        value={u.role}
                        onChange={(e) =>
                          run(async () => {
                            await api("/admin/users/" + u._id, "PATCH", {
                              role: e.target.value,
                            });
                            await refresh();
                          })
                        }
                      >
                        {["learner", "manager", "admin"].map((r) => (
                          <option key={r}>{r}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button
                        disabled={u._id === user.id}
                        onClick={() =>
                          run(async () => {
                            await api("/admin/users/" + u._id, "PATCH", {
                              active: !u.active,
                            });
                            await refresh();
                          })
                        }
                      >
                        {u.active ? "Deactivate" : "Activate"}
                      </button>
                      <button
                        disabled={u._id === user.id}
                        className="danger"
                        onClick={() =>
                          confirm("Delete account and history?") &&
                          run(async () => {
                            await api("/admin/users/" + u._id, "DELETE");
                            await refresh();
                          })
                        }
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {page === "Taxonomy" && (
          <section className="panel">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const b = Object.fromEntries(new FormData(e.target));
                run(async () => {
                  await api("/admin/taxonomy", "POST", b);
                  await refresh();
                });
              }}
            >
              <label>
                Type
                <select name="type">
                  <option>Skill</option>
                  <option>Category</option>
                  <option>Subject</option>
                </select>
              </label>
              <label>
                Name
                <input name="name" required />
              </label>
              <button>Add taxonomy</button>
            </form>
            {tax.taxonomy.map((t) => (
              <div className="line" key={t._id}>
                {t.type}: {t.name}
                <button
                  className="danger"
                  onClick={() =>
                    run(async () => {
                      await api("/admin/taxonomy/" + t._id, "DELETE");
                      await refresh();
                    })
                  }
                >
                  Delete
                </button>
              </div>
            ))}
          </section>
        )}
        {selected && (
          <div className="overlay">
            <section
              className="modal"
              role="dialog"
              aria-label="Course details"
            >
              <button className="close" onClick={() => setSelected(null)}>
                ×
              </button>
              <span className="tag">{selected.category}</span>
              <h2>{selected.title}</h2>
              <p>{selected.description}</p>
              <p>
                Prerequisites: {selected.prerequisites.join(", ") || "None"}
              </p>
              <p>Skills: {selected.skills.join(", ")}</p>
              <h3>Syllabus</h3>
              {selected.syllabus.map((s) => (
                <p key={s}>• {s}</p>
              ))}
              {selected.url && (
                <a href={selected.url} target="_blank" rel="noreferrer">
                  Open learning resource ↗
                </a>
              )}
              {user.role === "learner" && (
                <>
                  <div className="actions">
                    <button
                      onClick={() => {
                        updateCourse(selected._id, "In Progress");
                        setSelected(null);
                      }}
                    >
                      Start course
                    </button>
                    <button
                      onClick={() => {
                        updateCourse(selected._id, "Completed");
                        setSelected(null);
                      }}
                    >
                      Mark completed
                    </button>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const b = Object.fromEntries(new FormData(e.target));
                      run(async () => {
                        await api("/feedback/" + selected._id, "PUT", {
                          ...b,
                          interaction: "Accepted",
                        });
                        setSelected(null);
                        await refresh();
                        msg("Rating saved");
                      });
                    }}
                  >
                    <label>
                      Rating
                      <select name="rating">
                        <option value="">Not rated</option>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Feedback
                      <textarea name="comment" />
                    </label>
                    <button>Save feedback</button>
                  </form>
                </>
              )}
            </section>
          </div>
        )}
        {edit && (
          <div className="overlay">
            <section className="modal">
              <button className="close" onClick={() => setEdit(null)}>
                ×
              </button>
              <h2>{edit._id ? "Edit" : "New"} course</h2>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const b = Object.fromEntries(new FormData(e.target));
                  for (const k of ["skills", "prerequisites", "syllabus"])
                    b[k] = split(b[k]);
                  run(async () => {
                    await api(
                      "/courses" + (edit._id ? "/" + edit._id : ""),
                      edit._id ? "PUT" : "POST",
                      b,
                    );
                    setEdit(null);
                    await refresh();
                  });
                }}
              >
                {[
                  "title",
                  "description",
                  "category",
                  "duration",
                  "skills",
                  "prerequisites",
                  "syllabus",
                  "url",
                ].map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      name={k}
                      type={k === "duration" ? "number" : "text"}
                      defaultValue={
                        Array.isArray(edit[k]) ? edit[k].join(", ") : edit[k]
                      }
                      required={["title", "duration", "skills"].includes(k)}
                    />
                  </label>
                ))}
                <label>
                  Difficulty
                  <select name="difficulty" defaultValue={edit.difficulty}>
                    <option>Beginner</option>
                    <option>Intermediate</option>
                    <option>Advanced</option>
                  </select>
                </label>
                <button>Save course</button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}

function Stat({ title, value }) {
  return (
    <div className="stat">
      <small>{title}</small>
      <strong>{value}</strong>
    </div>
  );
}

createRoot(document.getElementById("root")).render(<App />);