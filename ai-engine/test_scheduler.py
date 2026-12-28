import unittest

from main import Input, rank
from scheduler import build_schedule

def c(id, hours, type=None):
    return {'_id': id, 'title': id, 'duration': hours, 'type': type}

class ScheduleTests(unittest.TestCase):
    def test_fills_weeks_and_splits_long_courses(self):
        p = build_schedule([c('a', 6), c('b', 12)], hours_per_week=8)
        self.assertEqual(p['weeks_needed'], 3)
        self.assertEqual([w['hours'] for w in p['weeks']], [8, 8, 2])
        b_parts = [i for w in p['weeks'] for i in w['items'] if i['course'] == 'b']
        self.assertEqual([i['part'] for i in b_parts], ['1/3', '2/3', '3/3'])
        self.assertEqual({m['course']: m['week'] for m in p['milestones']}, {'a': 1, 'b': 3})

    def test_total_hours_preserved(self):
        p = build_schedule([c('a', 7.5), c('b', 3), c('c', 10)], hours_per_week=4)
        self.assertAlmostEqual(sum(w['hours'] for w in p['weeks']), 20.5, places=1)

    def test_deadline_overflow_and_required_hours(self):
        p = build_schedule([c('a', 10), c('b', 10), c('c', 10)], hours_per_week=5, deadline_weeks=4)
        self.assertFalse(p['fits'])
        self.assertEqual(p['overflow'], ['c'])
        self.assertEqual(p['required_hours_per_week'], 7.5)
        self.assertTrue(p['warnings'])

    def test_deadline_met(self):
        p = build_schedule([c('a', 10)], hours_per_week=5, deadline_weeks=4)
        self.assertTrue(p['fits'])
        self.assertEqual(p['overflow'], [])

    def test_hands_on_warning(self):
        p = build_schedule([c('a', 9, 'video'), c('b', 1, 'project')], hours_per_week=5)
        self.assertEqual(p['hands_on_share'], 0.1)
        self.assertTrue(any('hands-on' in w for w in p['warnings']))
        ok = build_schedule([c('a', 4, 'video'), c('b', 6, 'exercises')], hours_per_week=5)
        self.assertEqual(ok['warnings'], [])

    def test_empty_and_zero_duration(self):
        self.assertEqual(build_schedule([], 5)['weeks'], [])
        p = build_schedule([c('a', 0)], 5)
        self.assertEqual(p['weeks_needed'], 1)

    def test_invalid_hours(self):
        with self.assertRaises(ValueError):
            build_schedule([], 0)

class IntegrationTests(unittest.TestCase):
    def test_plan_only_when_hours_given(self):
        cs = [{'_id': 'a', 'title': 'a', 'skills': ['A'], 'duration': 10}]
        self.assertIsNone(rank(Input(courses=cs, target=['A']))['plan'])
        r = rank(Input(courses=cs, target=['A'], hours_per_week=5, deadline_weeks=1))
        self.assertEqual(r['plan']['weeks_needed'], 2)
        self.assertFalse(r['plan']['fits'])

if __name__ == '__main__':
    unittest.main()