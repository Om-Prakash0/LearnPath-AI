// Feature: Career Discovery & Matching UI (SRS 4.2)
import React, { useState, useEffect } from "react";

export default function CareerDiscovery({
  api,
  run,
  msg,
  user,
  setUser,
  refresh,
  setPage,
  roles,
}) {
  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState(null);

  useEffect(() => {
    run(async () => setQuestions((await api("/careers/questions")).questions));
  }, []);

  const discover = () =>
    run(async () => {
      const body = questions.map((_, i) => answers[i] ?? -1);
      setResults(
        (await api("/careers/discover", "POST", { answers: body })).careers,
      );
    });

  // REQ-CD-4 / REQ-CD-5: accept a suggestion or manually select; roadmap re-evaluates
  const choose = (name) =>
    run(async () => {
      setUser(await api("/careers/select", "PUT", { career: name }));
      await refresh();
      msg("Career set to " + name + ". Your roadmap has been updated.");
      setPage("Learning path");
    });

  return (
    <>
      <section className="panel">
        <h2>
          Current career goal: {user.profile?.targetRole || "not chosen yet"}
        </h2>
        <p>
          Already know your career? Pick it directly, or take the questionnaire
          below to discover options.
        </p>
        <label>
          Choose manually
          <select
            value=""
            onChange={(e) => e.target.value && choose(e.target.value)}
          >
            <option value="">Select a career…</option>
            {Object.keys(roles).map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
      </section>

      <section className="panel">
        <h2>Career discovery questionnaire</h2>
        <p>
          Your answers are combined with your skills and interests. Your branch
          is not used to limit suggestions.
        </p>
        {questions.map((q, i) => (
          <fieldset key={q.id}>
            <legend>
              {i + 1}. {q.text}
            </legend>
            {q.options.map((o, j) => (
              <label className="option" key={j}>
                <input
                  type="radio"
                  name={q.id}
                  checked={answers[i] === j}
                  onChange={() => setAnswers({ ...answers, [i]: j })}
                />
                {o}
              </label>
            ))}
          </fieldset>
        ))}
        <progress
          value={Object.keys(answers).length}
          max={questions.length || 1}
        />
        <button className="primary" onClick={discover}>
          Find my careers
        </button>
      </section>

      {results && (
        <>
          <h2>Your career matches</h2>
          <div className="cards">
            {results.slice(0, 6).map((c) => (
              <article className="course" key={c.name}>
                <div className="cardtop">
                  <span className="tag">{c.domain}</span>
                  {c.crossBranch && <span className="tag">Cross-branch</span>}
                </div>
                <h3>{c.name}</h3>
                <div className="match">{Math.round(c.score * 100)}% match</div>
                <p>{c.description}</p>
                <small>{c.reason}</small>
                {c.missing.length > 0 && (
                  <small>Skills to learn: {c.missing.join(", ")}</small>
                )}
                <div className="actions">
                  <button onClick={() => choose(c.name)}>
                    Choose this career
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </>
  );
}
