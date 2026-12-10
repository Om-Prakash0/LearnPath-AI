# from fastapi import FastAPI
# from pydantic import BaseModel, Field
# from math import sqrt
# app = FastAPI(title="LearnPath recommendation engine")
# class Input(BaseModel):
#     courses: list[dict]
#     known: list[str] = Field(default_factory=list)
#     target: list[str] = Field(default_factory=list)
#     interests: list[str] = Field(default_factory=list)
#     completed: list[str] = Field(default_factory=list)
#     feedback: list[dict] = Field(default_factory=list)

# def cosine(a, b):
#     return len(a & b) / sqrt(len(a) * len(b)) if a and b else 0

# def rank(data):
#     known, target = set(data.known), set(data.target)
#     gaps = target - known
#     feedback = {str(f.get('course')): f for f in data.feedback}
#     interest = {s.lower() for s in data.interests}
#     weights = {}
#     for c in data.courses:
#         f = feedback.get(str(c['_id']), {})
#         delta = {'Accepted': .08, 'Rejected': -.15}.get(f.get('interaction'), 0)
#         for s in c.get('skills', []):
#             weights[s] = max(-.25, min(.25, weights.get(s, 0) + delta))
#     ranked = []
#     for c in data.courses:
#         skills = set(c.get('skills', []))
#         if str(c['_id']) in data.completed or not skills - known:
#             continue
#         score = .65 * cosine(skills, gaps) + .25 * cosine(skills, target)
#         if c.get('category', '').lower() in interest or interest & {s.lower() for s in skills}:
#             score += .10
#         score += sum(weights.get(s, 0) for s in skills) / max(1, len(skills))
#         missing = sorted(set(c.get('prerequisites', [])) - known)
#         ranked.append({**c, 'score': round(max(0, min(1, score)), 3), 'missing': missing, 'reason': 'Build ' + ', '.join(sorted(skills & gaps or skills - known))})
#     ranked.sort(key=lambda c: (-c['score'], c.get('duration', 0), c['title']))
#     # Include prerequisite providers even when not directly part of the target role.
#     simulated = set(known)
#     path = []
#     visiting = set()
#     def add(c):
#         cid = str(c['_id'])
#         if cid in visiting:
#             return False
#         if set(c['skills']) <= simulated:
#             return True
#         visiting.add(cid)
#         for skill in c.get('prerequisites', []):
#             if skill not in simulated:
#                 providers = [x for x in ranked if skill in x['skills'] and str(x['_id']) not in visiting]
#                 if not any(add(x) for x in providers):
#                     visiting.remove(cid)
#                     return False
#         if cid not in {str(x['_id']) for x in path}:
#             path.append(c)
#             simulated.update(c['skills'])
#         visiting.remove(cid)
#         return True
#     for c in ranked:
#         if set(c['skills']) & (target - simulated):
#             add(c)
#     return {'gaps': sorted(gaps), 'known': sorted(known), 'recommendations': [c for c in ranked if c['score'] > 0][:10], 'path': path, 'uncovered': sorted(target - simulated)}
# @app.get('/health')
# def health():
#     return {'status': 'ok'}
# @app.post('/recommend')
# def recommend(data: Input):
#     return rank(data)


# # ---------------- Career discovery (SRS 4.2) ----------------
# class DiscoverInput(BaseModel):
#     careers: list[dict]
#     known: list[str] = Field(default_factory=list)
#     interests: list[str] = Field(default_factory=list)
#     answers: list[list[str]] = Field(default_factory=list)  # tag list per answered question
#     branch: str = ''

# DISCOVER_WEIGHTS = {'skills': .40, 'interests': .30, 'quiz': .30}

# def discover(data):
#     """Rank careers. Branch is NOT a scoring input (no branch -> career assumption);
#     it is only used to flag cross-branch suggestions."""
#     known = {s.lower() for s in data.known}
#     interests = {s.lower() for s in data.interests}
#     answers = [{t.lower() for t in a} for a in data.answers]
#     active = {k: w for k, w in DISCOVER_WEIGHTS.items()
#               if (k == 'skills' and known) or (k == 'interests' and interests) or (k == 'quiz' and answers)}
#     total = sum(active.values())
#     out = []
#     for c in data.careers:
#         req = {s.lower() for s in c.get('skills', [])}
#         tags = {t.lower() for t in c.get('tags', [])}
#         parts = {
#             'skills': len(known & req) / len(req) if req else 0,
#             'interests': min(1, len(interests & (tags | req)) / 2),
#             'quiz': sum(1 for a in answers if a & tags) / len(answers) if answers else 0,
#         }
#         score = sum(parts[k] * w for k, w in active.items()) / total if total else 0
#         have = [s for s in c.get('skills', []) if s.lower() in known]
#         reasons = []
#         if have: reasons.append('you already know ' + ', '.join(have))
#         if parts['quiz'] >= .5: reasons.append('your questionnaire answers fit this field')
#         if parts['interests'] > 0: reasons.append('it matches your interests')
#         branches = {b.lower() for b in c.get('branches', [])}
#         cross = bool(data.branch) and bool(branches) and data.branch.lower() not in branches
#         out.append({
#             'name': c['name'], 'domain': c.get('domain', ''), 'description': c.get('description', ''),
#             'score': round(score, 3), 'crossBranch': cross,
#             'skills': c.get('skills', []), 'missing': [s for s in c.get('skills', []) if s.lower() not in known],
#             'reason': ('Good fit because ' + '; '.join(reasons)) if reasons else 'Answer the questionnaire or add skills/interests for a better match',
#         })
#     out.sort(key=lambda x: (-x['score'], x['name']))
#     return {'careers': out}

# @app.post('/discover')
# def discover_endpoint(data: DiscoverInput):
#     return discover(data)


"""LearnPath recommendation engine: skill graph + proficiency levels.

Changes vs. the first version:
  * skills are normalised through a skill graph (aliases, implied prerequisites)
  * the learner has a proficiency level (0..1) per skill instead of known/unknown
  * courses carry an optional level, so scoring prefers "just challenging" courses
  * typed Course / Feedback models: a malformed course no longer causes a 500
  * the path is ordered by prerequisites, then by level (easy -> hard)
Everything new is optional, so old payloads keep working.
"""
import heapq
from collections import defaultdict
from dataclasses import dataclass
from math import sqrt
<<<<<<< HEAD
from statistics import mean
from typing import Optional, Union

from fastapi import FastAPI
from pydantic import BaseModel, ConfigDict, Field

from scheduler import build_schedule
from skill_graph import load_graph

app = FastAPI(title='LearnPath recommendation engine')
GRAPH = load_graph()

MASTERY = 0.7          # level at which a skill counts as "known"
GAIN = 0.45            # a course lifts a skill to (course level + GAIN), capped at 1
MIN_GAIN = 0.10        # a course must lift a skill by at least this much to be worth taking
STRETCH = 0.5          # biggest jump we ask for without an easier course first
IMPLIED_WEIGHT = 0.6   # prerequisites found via the skill graph weigh less than the target itself
DEFAULT_LEVEL = 0.5    # course level when none is given
LEVEL_NAMES = {'beginner': .25, 'intermediate': .5, 'advanced': .8}
LOOSE = ConfigDict(extra='allow', populate_by_name=True, coerce_numbers_to_str=True)


# ---------------------------------------------------------------- models
class Course(BaseModel):
    model_config = LOOSE
    id: str = Field(alias='_id')
    title: Optional[str] = None
    skills: list[str] = Field(default_factory=list)
    prerequisites: list[str] = Field(default_factory=list)
    category: Optional[str] = None
    duration: Optional[float] = None                 # hours
    level: Union[float, str, None] = None            # 0..1 or beginner/intermediate/advanced
    type: Optional[str] = None                       # video | reading | exercises | project
    rating: Optional[float] = None                   # 0..5
    completion_rate: Optional[float] = None          # 0..1 (or 0..100)


class Feedback(BaseModel):
    model_config = LOOSE
    course: str
    interaction: Optional[str] = None                # Accepted | Rejected
=======
from typing import Optional

app = FastAPI(title="LearnPath recommendation engine")


class WeightConfig(BaseModel):
    skills: float = 30.0
    interests: float = 25.0
    careerGoal: float = 25.0
    difficulty: float = 10.0
    time: float = 10.0
>>>>>>> a20140e (feat: implement complete SRS Section 4 (Readiness, Gamification, Certs/Projects, Staged Roadmap, Adaptive Re-evaluation, Admin Weights))


class Input(BaseModel):
    model_config = ConfigDict(coerce_numbers_to_str=True)
    courses: list[Course]
    known: list[str] = Field(default_factory=list)                 # treated as level 1.0
    levels: dict[str, float] = Field(default_factory=dict)         # e.g. {"python": 0.4}
    target: list[str] = Field(default_factory=list)
    target_levels: dict[str, float] = Field(default_factory=dict)  # default target level = MASTERY
    interests: list[str] = Field(default_factory=list)
    completed: list[str] = Field(default_factory=list)
<<<<<<< HEAD
    feedback: list[Feedback] = Field(default_factory=list)
    hours_per_week: Optional[float] = Field(default=None, gt=0)   # enables the weekly plan
    deadline_weeks: Optional[int] = Field(default=None, gt=0)


# ---------------------------------------------------------------- helpers
def clamp(x, lo=0.0, hi=1.0):
    return max(lo, min(hi, x))
=======
    feedback: list[dict] = Field(default_factory=list)
    available_hours: Optional[float] = None
    preferred_difficulty: Optional[str] = None
    weights: WeightConfig = Field(default_factory=WeightConfig)
>>>>>>> a20140e (feat: implement complete SRS Section 4 (Readiness, Gamification, Certs/Projects, Staged Roadmap, Adaptive Re-evaluation, Admin Weights))


def cosine(a, b):
    return len(a & b) / sqrt(len(a) * len(b)) if a and b else 0


<<<<<<< HEAD
def course_level(c):
    v = c.level
    if v is None:
        return DEFAULT_LEVEL
    if isinstance(v, str):
        try:
            return clamp(float(v))
        except ValueError:
            return LEVEL_NAMES.get(v.strip().lower(), DEFAULT_LEVEL)
    return clamp(v)


def course_quality(c):
    parts = []
    if c.rating is not None:
        parts.append(clamp(c.rating / 5))
    if c.completion_rate is not None:
        parts.append(clamp(c.completion_rate / 100 if c.completion_rate > 1 else c.completion_rate))
    return mean(parts) if parts else 0.5


@dataclass
class Node:
    id: str
    title: str
    skills: frozenset
    pre: frozenset
    level: float
    duration: float
    score: float
    row: dict


# ---------------------------------------------------------------- path ordering
def order_path(path, graph):
    """Stable topological order: prerequisites first, then easy -> hard, then best score."""
    by_skill = defaultdict(list)
    for n in path:
        for s in n.skills:
            by_skill[s].append(n)
    before = {n.id: set() for n in path}
    for n in path:
        needs = set(n.pre)
        for s in n.skills:
            needs |= graph.prereqs(s)
        for p in needs - n.skills:
            before[n.id] |= {y.id for y in by_skill.get(p, []) if y.id != n.id}
        for s in n.skills:
            before[n.id] |= {y.id for y in by_skill[s] if y.level < n.level}
    byid = {n.id: n for n in path}
    key = lambda n: (n.level, -n.score, n.title, n.id)
    heap = [key(n) for n in path if not before[n.id]]
    heapq.heapify(heap)
    out = []
    while heap:
        i = heapq.heappop(heap)[-1]
        out.append(byid[i])
        for j, deps in before.items():
            if i in deps:
                deps.discard(i)
                if not deps:
                    heapq.heappush(heap, key(byid[j]))
    done = {n.id for n in out}
    return out + sorted((n for n in path if n.id not in done), key=key)  # leftovers = soft cycles


# ---------------------------------------------------------------- recommendation
def rank(data, graph=GRAPH):
    norm = graph.norm
    courses = {c.id: c for c in data.courses}
    completed = set(data.completed)

    # learner model: skill -> level (known=1.0, explicit levels override, completed courses add)
    levels = {norm(s): 1.0 for s in data.known}
    levels.update({norm(s): clamp(v) for s, v in data.levels.items()})
    for cid in completed:
        if cid in courses:
            c = courses[cid]
            for s in c.skills:
                k = norm(s)
                levels[k] = max(levels.get(k, 0), min(1.0, course_level(c) + GAIN))

    # what the learner wants, and what the skill graph says they also need
    want, label = {}, {}
    for s in data.target:
        want[norm(s)] = MASTERY
        label.setdefault(norm(s), s)
    for s, v in data.target_levels.items():
        want[norm(s)] = clamp(v)
        label.setdefault(norm(s), s)
    gaps = {k: want[k] - levels.get(k, 0) for k in want if levels.get(k, 0) < want[k]}
    implied = {}
    for k in gaps:
        for p in graph.prereqs(k):
            if p not in want and levels.get(p, 0) < MASTERY:
                implied[p] = max(implied.get(p, 0), (MASTERY - levels.get(p, 0)) * IMPLIED_WEIGHT)
    gap_size = {**gaps, **implied}
    goal = {**{k: want[k] for k in gaps}, **{p: MASTERY for p in implied}}
    total_gap = sum(gap_size.values())

    feedback = {f.course: f.interaction for f in data.feedback}
    interest = {norm(s) for s in data.interests}
    weights = {}
    for c in data.courses:
        delta = {'Accepted': .08, 'Rejected': -.15}.get(feedback.get(c.id), 0)
        for s in {norm(x) for x in c.skills}:
            weights[s] = clamp(weights.get(s, 0) + delta, -.25, .25)

    nodes = []
    for c in data.courses:
        skills = {norm(s) for s in c.skills}
        if c.id in completed or not any(levels.get(s, 0) < max(MASTERY, want.get(s, 0)) for s in skills):
            continue
        lvl = course_level(c)
        after = min(1.0, lvl + GAIN)
        closeable = sum(min(gap_size[s], max(0, after - levels.get(s, 0))) for s in skills if s in gap_size)
        focus = sum(s in gap_size for s in skills) / len(skills)
        cover = (closeable / total_gap if total_gap else 0) * (.5 + .5 * focus)
        relevance = cosine(skills, set(want))
        base = .45 * cover + .15 * relevance

        touching = [levels.get(s, 0) for s in skills if s in gap_size] or [levels.get(s, 0) for s in skills]
        fit = .5 if c.level is None else 1 - min(1, abs(lvl - (mean(touching) + .2)) / .5)  # "just challenging"
        quality = course_quality(c)
        interested = float((bool(c.category) and norm(c.category) in interest) or bool(interest & skills))
        adj = sum(weights.get(s, 0) for s in skills) / len(skills)
        # level fit and quality only matter for courses that are relevant at all
        score = round(clamp(base + (.20 * fit + .08 * quality) * min(1, base / .3) + .07 * interested + adj), 3)

        build = sorted({s for s in c.skills if norm(s) in gap_size} or
                       {s for s in c.skills if levels.get(norm(s), 0) < MASTERY})
        row = {
            **c.model_dump(by_alias=True, exclude_none=True),
            'score': score,
            'missing': sorted(p for p in c.prerequisites if levels.get(norm(p), 0) < MASTERY),
            'reason': 'Build ' + ', '.join(build),
            'breakdown': {'gap_cover': round(cover, 3), 'level_fit': round(fit, 3), 'quality': round(quality, 3),
                          'interest': interested, 'feedback': round(adj, 3)},
        }
        nodes.append(Node(c.id, c.title or '', frozenset(skills), frozenset(norm(p) for p in c.prerequisites),
                          lvl, c.duration or 0, score, row))
    nodes.sort(key=lambda n: (-n.score, n.duration, n.title))

    # ---- build the path by simulating what the learner knows after each course
    providers = defaultdict(list)
    for n in nodes:
        for s in n.skills:
            providers[s].append(n)
    sim, path, in_path, visiting = dict(levels), [], set(), set()
    after = lambda n: min(1.0, n.level + GAIN)
    helps = lambda n, s: after(n) - sim.get(s, 0) >= MIN_GAIN

    def add(n):
        if n.id in in_path:
            return True
        if n.id in visiting:
            return False
        snap = (list(path), dict(sim), set(in_path))
        visiting.add(n.id)
        ok = True
        for p in sorted(n.pre - n.skills):                 # declared prerequisites are hard
            for prov in providers.get(p, []):
                if sim.get(p, 0) >= MASTERY:
                    break
                if prov.id not in visiting and helps(prov, p):
                    add(prov)
            if sim.get(p, 0) < MASTERY:
                ok = False
                break
        if ok:                                             # don't throw a beginner at an advanced course
            for s in n.skills:
                for prov in providers[s]:
                    if n.level - sim.get(s, 0) <= STRETCH:
                        break
                    if prov.level < n.level and prov.id not in visiting and helps(prov, s):
                        add(prov)
        visiting.discard(n.id)
        if not ok:
            path[:] = snap[0]
            sim.clear()
            sim.update(snap[1])
            in_path.clear()
            in_path.update(snap[2])
            return False
        path.append(n)
        in_path.add(n.id)
        for s in n.skills:
            sim[s] = max(sim.get(s, 0), after(n))
        return True

    for n in nodes:
        if any(s in goal and sim.get(s, 0) < goal[s] and helps(n, s) for s in n.skills):
            add(n)
    ordered = order_path(path, graph)

    path_rows = [n.row for n in ordered]
    return {
        'gaps': sorted(label[k] for k in gaps),
        'implied_gaps': sorted(implied),
        'known': sorted(set(data.known)),
        'levels': {k: round(v, 2) for k, v in sorted(levels.items())},
        'recommendations': [n.row for n in nodes if n.score > 0][:10],
        'path': path_rows,
        'plan': build_schedule(path_rows, data.hours_per_week, data.deadline_weeks) if data.hours_per_week else None,
        'total_hours': sum(n.duration for n in ordered),
        'uncovered': sorted(label[k] for k in want if sim.get(k, 0) < want[k]),
        'uncovered_prereqs': sorted(p for p in implied if sim.get(p, 0) < MASTERY),
    }


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.post('/recommend')
=======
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
>>>>>>> a20140e (feat: implement complete SRS Section 4 (Readiness, Gamification, Certs/Projects, Staged Roadmap, Adaptive Re-evaluation, Admin Weights))
def recommend(data: Input):
    return rank(data)


# ---------------- Career discovery (SRS 4.2) ----------------
class Career(BaseModel):
    model_config = ConfigDict(extra='allow')
    name: str
    domain: str = ''
    description: str = ''
    skills: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    branches: list[str] = Field(default_factory=list)


class DiscoverInput(BaseModel):
    careers: list[Career]
    known: list[str] = Field(default_factory=list)
    interests: list[str] = Field(default_factory=list)
    answers: list[list[str]] = Field(default_factory=list)
    branch: str = ""

<<<<<<< HEAD

DISCOVER_WEIGHTS = {'skills': .40, 'interests': .30, 'quiz': .30}


def discover(data, graph=GRAPH):
    """Rank careers. Branch is NOT a scoring input (no branch -> career assumption);
    it is only used to flag cross-branch suggestions."""
    norm = graph.norm
    known = {norm(s) for s in data.known}
    interests = {norm(s) for s in data.interests}
    answers = [{norm(t) for t in a} for a in data.answers]
    active = {k: w for k, w in DISCOVER_WEIGHTS.items()
              if (k == 'skills' and known) or (k == 'interests' and interests) or (k == 'quiz' and answers)}
    total = sum(active.values())
    out = []
    for c in data.careers:
        req = {norm(s) for s in c.skills}
        tags = {norm(t) for t in c.tags}
=======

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
>>>>>>> a20140e (feat: implement complete SRS Section 4 (Readiness, Gamification, Certs/Projects, Staged Roadmap, Adaptive Re-evaluation, Admin Weights))
        parts = {
            "skills": len(known & req) / len(req) if req else 0,
            "interests": min(1, len(interests & (tags | req)) / 2),
            "quiz": sum(1 for a in answers if a & tags) / len(answers) if answers else 0,
        }
        score = sum(parts[k] * w for k, w in active.items()) / total if total else 0
<<<<<<< HEAD
        have = [s for s in c.skills if norm(s) in known]
        reasons = []
        if have:
            reasons.append('you already know ' + ', '.join(have))
        if parts['quiz'] >= .5:
            reasons.append('your questionnaire answers fit this field')
        if parts['interests'] > 0:
            reasons.append('it matches your interests')
        branches = {b.lower() for b in c.branches}
        cross = bool(data.branch) and bool(branches) and data.branch.lower() not in branches
        out.append({
            'name': c.name, 'domain': c.domain, 'description': c.description,
            'score': round(score, 3), 'crossBranch': cross,
            'skills': c.skills, 'missing': [s for s in c.skills if norm(s) not in known],
            'reason': ('Good fit because ' + '; '.join(reasons)) if reasons
            else 'Answer the questionnaire or add skills/interests for a better match',
        })
    out.sort(key=lambda x: (-x['score'], x['name']))
    return {'careers': out}


@app.post('/discover')
def discover_endpoint(data: DiscoverInput):
    return discover(data)
=======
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
>>>>>>> a20140e (feat: implement complete SRS Section 4 (Readiness, Gamification, Certs/Projects, Staged Roadmap, Adaptive Re-evaluation, Admin Weights))
