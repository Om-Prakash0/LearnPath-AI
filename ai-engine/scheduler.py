"""Turn an ordered learning path into a week-by-week study plan.

Pure function, no web framework: build_schedule(path, hours_per_week, deadline_weeks).
`path` is the list of course dicts returned by rank()['path'] (already ordered).

What it does:
  * fills each week up to the student's hours; long courses are split across weeks
  * records a milestone in the week each course is finished
  * checks an optional deadline (e.g. placements in 16 weeks) and says honestly what
    does not fit and how many hours/week would be needed
  * warns when too little of the plan is hands-on (exercises / projects)
"""
from math import ceil

HANDS_ON = {'exercises', 'exercise', 'practice', 'project', 'lab'}
MIN_HANDS_ON = 0.4   # below this share of typed hours we warn
EPS = 1e-9


def build_schedule(path, hours_per_week, deadline_weeks=None):
    hpw = float(hours_per_week)
    if hpw <= 0:
        raise ValueError('hours_per_week must be positive')

    weeks, items, free = [], [], hpw
    milestones, finish_week = [], {}

    def flush():
        nonlocal items, free
        weeks.append({'week': len(weeks) + 1, 'hours': round(hpw - free, 2), 'items': items})
        items, free = [], hpw

    for c in path:
        left = max(0.0, float(c.get('duration') or 0))
        pieces, made = [], []                         # (week number, hours), item dicts
        while True:
            if free <= EPS:
                flush()
            take = min(left, free)
            pieces.append((len(weeks) + 1, take))
            item = {'course': c.get('_id'), 'title': c.get('title'), 'hours': round(take, 2),
                    'type': c.get('type')}
            items.append(item)
            made.append(item)
            left -= take
            free -= take
            if left <= EPS:
                break
        if len(pieces) > 1:                           # label split courses "1/3", "2/3", ...
            for k, item in enumerate(made, 1):
                item['part'] = f'{k}/{len(pieces)}'
        finish_week[c.get('_id')] = pieces[-1][0]
        milestones.append({'week': pieces[-1][0], 'course': c.get('_id'), 'title': c.get('title')})
    if items:
        flush()

    total = sum(float(c.get('duration') or 0) for c in path)
    weeks_needed = len(weeks)
    plan = {
        'hours_per_week': hpw,
        'total_hours': round(total, 2),
        'weeks_needed': weeks_needed,
        'weeks': weeks,
        'milestones': milestones,
        'deadline_weeks': deadline_weeks,
        'fits': True,
        'overflow': [],
        'required_hours_per_week': None,
        'hands_on_share': None,
        'warnings': [],
    }

    if deadline_weeks:
        plan['fits'] = weeks_needed <= deadline_weeks
        plan['overflow'] = [cid for cid, w in finish_week.items() if w > deadline_weeks]
        plan['required_hours_per_week'] = round(ceil(total / deadline_weeks * 10) / 10, 1)
        if not plan['fits']:
            plan['warnings'].append(
                f'Needs {weeks_needed} weeks at {hpw:g} h/week but the deadline is {deadline_weeks}. '
                f'Either study about {plan["required_hours_per_week"]:g} h/week or drop the '
                f'{len(plan["overflow"])} course(s) listed in "overflow".')

    typed = [c for c in path if c.get('type')]
    typed_hours = sum(float(c.get('duration') or 0) for c in typed)
    if typed_hours > 0:
        hands_on = sum(float(c.get('duration') or 0) for c in typed
                       if str(c['type']).lower() in HANDS_ON)
        plan['hands_on_share'] = round(hands_on / typed_hours, 2)
        if plan['hands_on_share'] < MIN_HANDS_ON:
            plan['warnings'].append(
                f'Only {plan["hands_on_share"]:.0%} of the plan is hands-on. Add exercises or a project '
                'for each skill: people learn to code by writing code.')
    return plan