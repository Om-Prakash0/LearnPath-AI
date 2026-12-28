"""Skill taxonomy: aliases plus skill-to-skill prerequisites.

Every skill name that enters the engine goes through SkillGraph.norm(), so
"Python3", "py" and "python" are one skill, and "DSA" knows it needs
recursion, arrays and complexity analysis even if no course says so.

To use your own taxonomy, point SKILL_GRAPH_PATH at a JSON file shaped like
DEFAULT_SKILLS: {"skill": {"aliases": [...], "prereq": [...]}}.
"""
import json
import os


def clean(s):
    return ' '.join(str(s).lower().replace('_', ' ').replace('-', ' ').split())


DEFAULT_SKILLS = {
    # foundations
    'programming-basics': {'aliases': ['programming', 'programming fundamentals', 'coding basics'], 'prereq': []},
    'control-flow': {'aliases': ['loops and conditionals', 'conditionals'], 'prereq': ['programming-basics']},
    'functions': {'aliases': ['methods', 'procedures'], 'prereq': ['control-flow']},
    'python': {'aliases': ['python3', 'py'], 'prereq': ['programming-basics']},
    'c': {'aliases': ['c programming'], 'prereq': ['programming-basics']},
    'cpp': {'aliases': ['c++', 'cplusplus'], 'prereq': ['programming-basics']},
    'java': {'aliases': [], 'prereq': ['programming-basics']},
    'oop': {'aliases': ['oops', 'object oriented programming'], 'prereq': ['programming-basics', 'functions']},
    'git': {'aliases': ['github', 'version control'], 'prereq': []},
    # data structures & algorithms
    'arrays': {'aliases': ['array', 'arrays and strings', 'strings'], 'prereq': ['control-flow']},
    'recursion': {'aliases': [], 'prereq': ['functions']},
    'complexity-analysis': {'aliases': ['big o', 'time complexity', 'asymptotic analysis'], 'prereq': ['arrays']},
    'linked-lists': {'aliases': ['linked list'], 'prereq': ['arrays']},
    'stacks-queues': {'aliases': ['stack', 'queue', 'stacks and queues'], 'prereq': ['arrays']},
    'sorting-searching': {'aliases': ['sorting', 'searching', 'binary search'], 'prereq': ['arrays', 'complexity-analysis']},
    'trees': {'aliases': ['binary trees', 'bst'], 'prereq': ['recursion', 'linked-lists']},
    'graphs': {'aliases': ['graph algorithms'], 'prereq': ['trees', 'stacks-queues']},
    'dynamic-programming': {'aliases': ['dp'], 'prereq': ['recursion', 'arrays']},
    'dsa': {'aliases': ['data structures', 'algorithms', 'data structures and algorithms'],
            'prereq': ['arrays', 'recursion', 'complexity-analysis']},
    # core CSE subjects
    'sql': {'aliases': ['structured query language'], 'prereq': []},
    'dbms': {'aliases': ['databases', 'database management systems'], 'prereq': ['sql']},
    'operating-systems': {'aliases': ['os'], 'prereq': ['programming-basics']},
    'computer-networks': {'aliases': ['cn', 'networking'], 'prereq': []},
    # web
    'html': {'aliases': [], 'prereq': []},
    'css': {'aliases': [], 'prereq': ['html']},
    'javascript': {'aliases': ['js', 'ecmascript'], 'prereq': ['programming-basics', 'html']},
    'typescript': {'aliases': ['ts'], 'prereq': ['javascript']},
    'react': {'aliases': ['reactjs', 'react.js'], 'prereq': ['javascript', 'css']},
    'nodejs': {'aliases': ['node', 'node.js'], 'prereq': ['javascript']},
    # data / ML
    'statistics': {'aliases': ['stats', 'probability and statistics'], 'prereq': []},
    'machine-learning': {'aliases': ['ml'], 'prereq': ['python', 'statistics']},
}


class SkillGraph:
    def __init__(self, skills):
        self.alias = {}
        for key, meta in skills.items():
            for a in [key, *meta.get('aliases', [])]:
                self.alias[clean(a)] = clean(key)
        self.direct = {
            clean(key): {self.norm(p) for p in meta.get('prereq', [])}
            for key, meta in skills.items()
        }

    def norm(self, skill):
        c = clean(skill)
        return self.alias.get(c, c)

    def prereqs(self, skill):
        """All transitive prerequisites of a (normalised) skill. Cycle-safe."""
        seen, stack = set(), list(self.direct.get(skill, ()))
        while stack:
            p = stack.pop()
            if p in seen or p == skill:
                continue
            seen.add(p)
            stack.extend(self.direct.get(p, ()))
        return seen


def load_graph(path=None):
    path = path or os.getenv('SKILL_GRAPH_PATH')
    if path:
        with open(path, encoding='utf-8') as f:
            return SkillGraph(json.load(f))
    return SkillGraph(DEFAULT_SKILLS)