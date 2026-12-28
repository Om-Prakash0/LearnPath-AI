# import unittest
# from main import Input, rank, DiscoverInput, discover

# def course(id, skills, pre=()):
#     return {'_id': id, 'title': id, 'skills': skills, 'prerequisites': list(pre), 'duration': 10}

# class RecommendationTests(unittest.TestCase):
#     def test_prerequisite_order(self):
#         result = rank(Input(courses=[course('advanced',['React'],['JS']),course('basic',['JS'])],target=['React']))
#         self.assertEqual([x['_id'] for x in result['path']],['basic','advanced'])
#     def test_cycle(self):
#         result = rank(Input(courses=[course('a',['A'],['B']),course('b',['B'],['A'])],target=['A']))
#         self.assertEqual(result['path'],[])
#         self.assertEqual(result['uncovered'],['A'])
#     def test_completed(self):
#         result = rank(Input(courses=[course('a',['A'])],known=['A'],target=['A'],completed=['a']))
#         self.assertEqual(result['gaps'],[])
#         self.assertEqual(result['recommendations'],[])
#     def test_feedback(self):
#         base = dict(courses=[course('a',['A'])],target=['A'])
#         initial = rank(Input(**base))['recommendations'][0]['score']
#         rejected = rank(Input(**base,feedback=[{'course':'a','interaction':'Rejected'}]))['recommendations'][0]['score']
#         self.assertLess(rejected,initial)

# CAREERS = [
#     {'name': 'Robotics Engineer', 'skills': ['Python', 'ROS'], 'tags': ['robots', 'hardware'], 'branches': ['ECE', 'ME']},
#     {'name': 'Frontend Developer', 'skills': ['HTML', 'CSS'], 'tags': ['web', 'design'], 'branches': ['CSE']},
# ]

# class DiscoveryTests(unittest.TestCase):
#     def test_quiz_drives_ranking(self):
#         r = discover(DiscoverInput(careers=CAREERS, answers=[['robots'], ['hardware']]))
#         self.assertEqual(r['careers'][0]['name'], 'Robotics Engineer')
#     def test_cross_branch_flag_and_no_branch_bias(self):
#         r = discover(DiscoverInput(careers=CAREERS, answers=[['robots']], branch='CSE'))
#         top = r['careers'][0]
#         self.assertEqual(top['name'], 'Robotics Engineer')  # CSE student still gets Robotics
#         self.assertTrue(top['crossBranch'])
#         self.assertFalse(r['careers'][1]['crossBranch'])
#     def test_skills_count_and_missing(self):
#         r = discover(DiscoverInput(careers=CAREERS, known=['html', 'CSS']))
#         self.assertEqual(r['careers'][0]['name'], 'Frontend Developer')
#         self.assertEqual(r['careers'][0]['score'], 1.0)
#         self.assertEqual(r['careers'][0]['missing'], [])
#     def test_empty_input(self):
#         r = discover(DiscoverInput(careers=CAREERS))
#         self.assertTrue(all(c['score'] == 0 for c in r['careers']))

# if __name__ == '__main__':
#     unittest.main()




import unittest
from importlib.util import find_spec

from main import Input, rank, DiscoverInput, discover

def course(id, skills, pre=(), **extra):
    return {'_id': id, 'title': id, 'skills': skills, 'prerequisites': list(pre), 'duration': 10, **extra}

class RecommendationTests(unittest.TestCase):
    def test_prerequisite_order(self):
        result = rank(Input(courses=[course('advanced',['React'],['JS']),course('basic',['JS'])],target=['React']))
        self.assertEqual([x['_id'] for x in result['path']],['basic','advanced'])
    def test_cycle(self):
        result = rank(Input(courses=[course('a',['A'],['B']),course('b',['B'],['A'])],target=['A']))
        self.assertEqual(result['path'],[])
        self.assertEqual(result['uncovered'],['A'])
    def test_completed(self):
        result = rank(Input(courses=[course('a',['A'])],known=['A'],target=['A'],completed=['a']))
        self.assertEqual(result['gaps'],[])
        self.assertEqual(result['recommendations'],[])
    def test_feedback(self):
        base = dict(courses=[course('a',['A'])],target=['A'])
        initial = rank(Input(**base))['recommendations'][0]['score']
        rejected = rank(Input(**base,feedback=[{'course':'a','interaction':'Rejected'}]))['recommendations'][0]['score']
        self.assertLess(rejected,initial)

# ---------------- skill graph ----------------
FOUNDATIONS = ['programming-basics', 'control-flow', 'functions', 'arrays', 'complexity-analysis']

class SkillGraphTests(unittest.TestCase):
    def test_alias_counts_as_known(self):
        r = rank(Input(courses=[course('p', ['Python'])], known=['py'], target=['Python3']))
        self.assertEqual(r['gaps'], [])
        self.assertEqual(r['recommendations'], [])

    def test_implied_prerequisite_is_inserted(self):
        # no course lists recursion as a prerequisite of DSA, the skill graph does
        r = rank(Input(courses=[course('dsa', ['DSA']), course('rec', ['Recursion'])],
                       known=FOUNDATIONS, target=['DSA']))
        self.assertEqual(r['gaps'], ['DSA'])
        self.assertEqual(r['implied_gaps'], ['recursion'])
        self.assertEqual([x['_id'] for x in r['path']], ['rec', 'dsa'])
        self.assertEqual(r['uncovered'], [])

    def test_missing_provider_for_implied_prereq_is_reported_not_fatal(self):
        r = rank(Input(courses=[course('dsa', ['DSA'])], known=FOUNDATIONS, target=['DSA']))
        self.assertEqual([x['_id'] for x in r['path']], ['dsa'])
        self.assertEqual(r['uncovered_prereqs'], ['recursion'])

# ---------------- proficiency levels ----------------
class LevelTests(unittest.TestCase):
    COURSES = [course('intro', ['Python'], level=.2), course('adv', ['Python'], level=.8)]

    def test_novice_goes_easy_to_hard(self):
        r = rank(Input(courses=self.COURSES, target=['Python']))
        self.assertEqual([x['_id'] for x in r['path']], ['intro', 'adv'])

    def test_intermediate_skips_intro(self):
        r = rank(Input(courses=self.COURSES, levels={'python': .6}, target=['Python']))
        self.assertEqual([x['_id'] for x in r['path']], ['adv'])

    def test_level_fit_prefers_matching_course(self):
        r = rank(Input(courses=self.COURSES, target=['Python']))
        scores = {x['_id']: x['score'] for x in r['recommendations']}
        self.assertGreater(scores['intro'], scores['adv'])

    def test_too_hard_course_gets_scaffolded(self):
        r = rank(Input(courses=[course('hard', ['Python'], level=.9), course('mid', ['Python'], level=.5)],
                       target=['Python']))
        self.assertEqual(r['path'][0]['_id'], 'mid')

    def test_completed_course_raises_level(self):
        r = rank(Input(courses=[course('intro', ['Python'], level=.5), course('x', ['Python'], level=.2)],
                       target=['Python'], completed=['intro']))
        self.assertEqual(r['gaps'], [])

    def test_path_never_precedes_its_prerequisites(self):
        cs = [course('web', ['React'], ['JS', 'CSS']), course('js', ['JS'], ['HTML']),
              course('css', ['CSS'], ['HTML']), course('html', ['HTML'])]
        ids = [x['_id'] for x in rank(Input(courses=cs, target=['React']))['path']]
        self.assertEqual(sorted(ids), ['css', 'html', 'js', 'web'])
        self.assertLess(ids.index('html'), ids.index('js'))
        self.assertLess(ids.index('html'), ids.index('css'))
        self.assertEqual(ids[-1], 'web')

# ---------------- robustness ----------------
class RobustnessTests(unittest.TestCase):
    def test_sparse_course_does_not_crash(self):
        r = rank(Input(courses=[{'_id': 'x'}, {'_id': 7, 'skills': ['A']}], target=['A']))
        self.assertEqual([x['_id'] for x in r['path']], ['7'])

    @unittest.skipUnless(find_spec('httpx'), 'httpx not installed')
    def test_api(self):
        from fastapi.testclient import TestClient
        from main import app
        client = TestClient(app)
        self.assertEqual(client.get('/health').json(), {'status': 'ok'})
        r = client.post('/recommend', json={'courses': [course('a', ['A'])], 'target': ['A']})
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()['path'][0]['_id'], 'a')
        self.assertEqual(client.post('/recommend', json={'courses': [{'title': 'no id'}]}).status_code, 422)

CAREERS = [
    {'name': 'Robotics Engineer', 'skills': ['Python', 'ROS'], 'tags': ['robots', 'hardware'], 'branches': ['ECE', 'ME']},
    {'name': 'Frontend Developer', 'skills': ['HTML', 'CSS'], 'tags': ['web', 'design'], 'branches': ['CSE']},
]

class DiscoveryTests(unittest.TestCase):
    def test_quiz_drives_ranking(self):
        r = discover(DiscoverInput(careers=CAREERS, answers=[['robots'], ['hardware']]))
        self.assertEqual(r['careers'][0]['name'], 'Robotics Engineer')
    def test_cross_branch_flag_and_no_branch_bias(self):
        r = discover(DiscoverInput(careers=CAREERS, answers=[['robots']], branch='CSE'))
        top = r['careers'][0]
        self.assertEqual(top['name'], 'Robotics Engineer')  # CSE student still gets Robotics
        self.assertTrue(top['crossBranch'])
        self.assertFalse(r['careers'][1]['crossBranch'])
    def test_skills_count_and_missing(self):
        r = discover(DiscoverInput(careers=CAREERS, known=['html', 'CSS']))
        self.assertEqual(r['careers'][0]['name'], 'Frontend Developer')
        self.assertEqual(r['careers'][0]['score'], 1.0)
        self.assertEqual(r['careers'][0]['missing'], [])
    def test_empty_input(self):
        r = discover(DiscoverInput(careers=CAREERS))
        self.assertTrue(all(c['score'] == 0 for c in r['careers']))
    def test_alias_in_discovery(self):
        r = discover(DiscoverInput(careers=[{'name': 'Web Dev', 'skills': ['JavaScript']}], known=['js']))
        self.assertEqual(r['careers'][0]['score'], 1.0)

if __name__ == '__main__':
    unittest.main()