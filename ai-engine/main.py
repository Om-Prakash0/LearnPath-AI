from fastapi import FastAPI
from pydantic import BaseModel, Field
from math import sqrt
from typing import Optional

app = FastAPI(title="LearnPath recommendation engine")


class WeightConfig(BaseModel):
    skills: float = 30.0
    interests: float = 25.0
    careerGoal: float = 25.0
    difficulty: float = 10.0
    time: float = 10.0


class Input(BaseModel):
    courses: list[dict]
    known: list[str] = Field(default_factory=list)
    target: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    completed: list[str] = Field(default_factory=list)
    feedback: list[dict] = Field(default_factory=list)
    available_hours: Optional[float] = None
    preferred_difficulty: Optional[str] = None
    weights: WeightConfig = Field(default_factory=WeightConfig)


def cosine(a, b):
    return len(a & b) / sqrt(len(a) * len(b)) if a and b else 0


def rank(data: Input):
    known, target = set(data.known), set(data.target)
    gaps = target - known
    feedback = {str(f.get("course")): f for f in data.feedback}
    interest = {s.lower() for s in data.interests}

    w = data.weights
    total_w = max(1.0, w.skills + w.interests + w.careerGoal + w.difficulty + w.time)
    w_skills = w.skills / total_w
    w_interests = w.interests / total_w
    w_goal = w.careerGoal / total_w
    w_diff = w.difficulty / total_w
    w_time = w.time / total_w

    fb_weights = {}
    for c in data.courses:
        f = feedback.get(str(c["_id"]), {})
        delta = {"Accepted": 0.08, "Rejected": -0.15}.get(f.get("interaction"), 0)
        for s in c.get("skills", []):
            fb_weights[s] = max(-0.25, min(0.25, fb_weights.get(s, 0) + delta))

    ranked = []
    for c in data.courses:
        skills = set(c.get("skills", []))
        if str(c["_id"]) in data.completed or not skills - known:
            continue

        skill_fit = cosine(skills, gaps)
        goal_fit = cosine(skills, target)
        interest_fit = (
            1.0
            if (
                c.get("category", "").lower() in interest
                or interest & {s.lower() for s in skills}
            )
            else 0.0
        )

        diff_fit = 1.0
        if data.preferred_difficulty and c.get("difficulty"):
            diff_fit = (
                1.0
                if c["difficulty"].lower() == data.preferred_difficulty.lower()
                else 0.4
            )

        time_fit = 1.0
        if data.available_hours and c.get("duration"):
            time_fit = 1.0 if c["duration"] <= data.available_hours * 4 else 0.5

        score = (
            w_skills * skill_fit
            + w_goal * goal_fit
            + w_interests * interest_fit
            + w_diff * diff_fit
            + w_time * time_fit
        )
        score += sum(fb_weights.get(s, 0) for s in skills) / max(1, len(skills))

        missing = sorted(set(c.get("prerequisites", [])) - known)
        ranked.append(
            {
                **c,
                "score": round(max(0, min(1, score)), 3),
                "missing": missing,
                "reason": "Build " + ", ".join(sorted(skills & gaps or skills - known)),
            }
        )

    ranked.sort(key=lambda c: (-c["score"], c.get("duration", 0), c["title"]))

    simulated = set(known)
    path = []
    visiting = set()

    def add(c):
        cid = str(c["_id"])
        if cid in visiting:
            return False
        if set(c["skills"]) <= simulated:
            return True
        visiting.add(cid)
        for skill in c.get("prerequisites", []):
            if skill not in simulated:
                providers = [
                    x
                    for x in ranked
                    if skill in x["skills"] and str(x["_id"]) not in visiting
                ]
                if not any(add(x) for x in providers):
                    visiting.remove(cid)
                    return False
        if cid not in {str(x["_id"]) for x in path}:
            path.append(c)
            simulated.update(c["skills"])
        visiting.remove(cid)
        return True

    for c in ranked:
        if set(c["skills"]) & (target - simulated):
            add(c)

    return {
        "gaps": sorted(gaps),
        "known": sorted(known),
        "recommendations": [c for c in ranked if c["score"] > 0][:10],
        "path": path,
        "uncovered": sorted(target - simulated),
    }


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/recommend")
def recommend(data: Input):
    return rank(data)


# ---------------- Career discovery (SRS 4.2) ----------------
class DiscoverInput(BaseModel):
    careers: list[dict]
    known: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    answers: list[list[str]] = Field(default_factory=list)
    branch: str = ""


DISCOVER_WEIGHTS = {"skills": 0.40, "interests": 0.30, "quiz": 0.30}


def discover(data: DiscoverInput):
    known = {s.lower() for s in data.known}
    interests = {s.lower() for s in data.interests}
    answers = [{t.lower() for t in a} for a in data.answers]
    active = {
        k: w
        for k, w in DISCOVER_WEIGHTS.items()
        if (k == "skills" and known)
        or (k == "interests" and interests)
        or (k == "quiz" and answers)
    }
    total = sum(active.values())
    out = []
    for c in data.careers:
        req = {s.lower() for s in c.get("skills", [])}
        tags = {t.lower() for t in c.get("tags", [])}
        parts = {
            "skills": len(known & req) / len(req) if req else 0,
            "interests": min(1, len(interests & (tags | req)) / 2),
            "quiz": sum(1 for a in answers if a & tags) / len(answers) if answers else 0,
        }
        score = sum(parts[k] * w for k, w in active.items()) / total if total else 0
        have = [s for s in c.get("skills", []) if s.lower() in known]
        reasons = []
        if have:
            reasons.append("you already know " + ", ".join(have))
        if parts["quiz"] >= 0.5:
            reasons.append("your questionnaire answers fit this field")
        if parts["interests"] > 0:
            reasons.append("it matches your interests")
        branches = {b.lower() for b in c.get("branches", [])}
        cross = (
            bool(data.branch)
            and bool(branches)
            and data.branch.lower() not in branches
        )
        out.append(
            {
                "name": c["name"],
                "domain": c.get("domain", ""),
                "description": c.get("description", ""),
                "score": round(score, 3),
                "crossBranch": cross,
                "skills": c.get("skills", []),
                "missing": [s for s in c.get("skills", []) if s.lower() not in known],
                "reason": ("Good fit because " + "; ".join(reasons))
                if reasons
                else "Answer the questionnaire or add skills/interests for a better match",
            }
        )
    out.sort(key=lambda x: (-x["score"], x["name"]))
    return {"careers": out}


@app.post("/discover")
def discover_endpoint(data: DiscoverInput):
    return discover(data)


# ---------------- Staged Roadmap, Certs & Projects (SRS 4.4, 4.6, 4.7) ----------------
class RoadmapBuildInput(BaseModel):
    target_role: str
    known: list[str] = Field(default_factory=list)
    target_skills: list[str] = Field(default_factory=list)
    courses: list[dict] = Field(default_factory=list)
    certifications: list[dict] = Field(default_factory=list)
    projects: list[dict] = Field(default_factory=list)


@app.post("/roadmap/generate")
def generate_staged_roadmap(data: RoadmapBuildInput):
    known_lower = {s.lower() for s in data.known}
    gaps = [s for s in data.target_skills if s.lower() not in known_lower]
    levels = ["Beginner", "Intermediate", "Advanced"]
    stages = []

    for idx, level in enumerate(levels, start=1):
        stage_courses = [
            c for c in data.courses if c.get("difficulty", "Beginner") == level
        ]
        stage_certs = [
            {
                **cert,
                "reason": f"Validates {level.lower()} {', '.join(cert.get('skills', []))} skills for {data.target_role}",
            }
            for cert in data.certifications
            if cert.get("level", "Beginner") == level
        ]
        stage_projects = [
            proj
            for proj in data.projects
            if proj.get("difficulty", "Beginner") == level
        ]
        stage_skills = sorted(
            {s for c in stage_courses for s in c.get("skills", [])}
            | {s for p in stage_projects for s in p.get("skills", [])}
        )
        total_hours = sum(c.get("duration", 10) for c in stage_courses) + sum(
            p.get("estimatedHours", 8) for p in stage_projects
        )
        stages.append(
            {
                "stageNumber": idx,
                "title": f"Stage {idx}: {level} {data.target_role}",
                "outcome": f"Build {level.lower()} competency in {', '.join(stage_skills[:4]) or data.target_role}",
                "estimatedTime": f"{max(1, round(total_hours / 10))} weeks ({total_hours} hrs)",
                "prerequisites": [] if idx == 1 else [f"Stage {idx - 1}"],
                "skills": stage_skills,
                "courses": stage_courses,
                "certifications": stage_certs,
                "projects": stage_projects,
            }
        )

    return {
        "targetRole": data.target_role,
        "skillGaps": gaps,
        "stages": stages,
    }


# ---------------- Adaptive Roadmap Re-evaluation (SRS 4.10) ----------------
class ReevaluateInput(BaseModel):
    target_role: str
    known: list[str] = Field(default_factory=list)
    target_skills: list[str] = Field(default_factory=list)
    completed_ids: list[str] = Field(default_factory=list)
    stages: list[dict] = Field(default_factory=list)
    latest_quiz_score: Optional[float] = None
    latest_quiz_skill: Optional[str] = None
    remedial_courses: list[dict] = Field(default_factory=list)


@app.post("/reevaluate")
def reevaluate_roadmap(data: ReevaluateInput):
    notifications = []
    stages = list(data.stages)

    if data.latest_quiz_score is not None and data.latest_quiz_score < 60:
        weak_skill = data.latest_quiz_skill or data.target_role
        matching_remedial = [
            c
            for c in data.remedial_courses
            if weak_skill.lower() in {s.lower() for s in c.get("skills", [])}
        ]
        remedial_stage = {
            "stageNumber": 0,
            "title": f"Remedial Focus: {weak_skill} Foundations",
            "outcome": f"Close conceptual gaps in {weak_skill} before advancing",
            "estimatedTime": "1-2 weeks",
            "prerequisites": [],
            "skills": [weak_skill],
            "courses": matching_remedial[:2],
            "certifications": [],
            "projects": [],
            "isRemedial": True,
        }
        if not any(s.get("title") == remedial_stage["title"] for s in stages):
            stages.insert(0, remedial_stage)
            notifications.append(
                f"Adaptive Update: Added '{remedial_stage['title']}' after {weak_skill} assessment score ({data.latest_quiz_score}%)."
            )

    total_items = sum(
        len(s.get("courses", []))
        + len(s.get("certifications", []))
        + len(s.get("projects", []))
        for s in stages
    )
    completed_set = set(data.completed_ids)
    readiness = (
        min(100, round((len(completed_set) / total_items) * 100))
        if total_items > 0
        else 0
    )

    if completed_set:
        notifications.append(
            f"Roadmap re-evaluated: Career readiness updated to {readiness}%."
        )

    return {
        "updated_stages": stages,
        "readiness_percent": readiness,
        "notifications": notifications,
    }