#!/usr/bin/env python3
"""HMANE Digital Museum — pull visitor numbers from PostHog for the analytics page.

Run by .github/workflows/analytics-export.yml once a day (and on demand from the Actions tab).
It asks PostHog for every portal visit in the last LOOKBACK_DAYS days, keeps only the visits
where the visitor got through the intro and pressed BEGIN, and merges them into data.json.
Visits already in data.json are kept, so older months survive PostHog's own data retention.

Needs two settings (GitHub repo -> Settings -> Secrets and variables -> Actions):
  POSTHOG_PERSONAL_API_KEY  secret   a PostHog personal API key with "Query: Read"
  POSTHOG_PROJECT_ID        variable the number in your PostHog address: us.posthog.com/project/<number>
Optional:
  POSTHOG_HOST              defaults to https://us.posthog.com (use https://eu.posthog.com for EU projects)

Usage: python3 tools/posthog-export.py path/to/data.json
Only the standard library is used, so there is nothing to install.
"""
import hashlib
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

LOOKBACK_DAYS = 120          # re-read this many days each run; older visits come from data.json
APP = 'hmane-portal'         # every portal event carries app = 'hmane-portal' (see portal/analytics.js)

QUERY = f"""
SELECT
    properties.visit_id                                                         AS visit,
    toUnixTimestamp(minIf(timestamp, event = 'begin_pressed'))                  AS began,
    any(properties.device)                                                      AS device,
    any(properties.entry)                                                       AS entry,
    sumIf(toFloat(properties.seconds), event = 'time_spent')                    AS portal_seconds,
    sumIf(toFloat(properties.seconds), event = 'experience_closed' AND properties.mode = 'tab') AS tab_seconds,
    groupUniqArrayIf(properties.title, event = 'object_opened')                 AS experiences,
    maxIf(toInt(properties.chapter), event = 'chapter_completed')               AS chapters
FROM events
WHERE properties.app = '{APP}'
  AND properties.visit_id IS NOT NULL
  AND timestamp >= now() - INTERVAL {LOOKBACK_DAYS} DAY
GROUP BY visit
HAVING countIf(event = 'begin_pressed') > 0
ORDER BY began
LIMIT 50000
"""


def die(msg):
    print(f'ERROR: {msg}', file=sys.stderr)
    sys.exit(1)


def run_query(host, project, key):
    body = json.dumps({'query': {'kind': 'HogQLQuery', 'query': QUERY},
                       'name': 'HMANE analytics page export'}).encode()
    req = urllib.request.Request(f'{host}/api/projects/{project}/query/', data=body, method='POST',
                                 headers={'Authorization': f'Bearer {key}',
                                          'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        detail = e.read().decode('utf-8', 'replace')[:600]
        hints = {401: 'the personal API key is wrong or was deleted.',
                 403: 'the key is missing the "Query: Read" scope, or is limited to another project.',
                 404: 'POSTHOG_PROJECT_ID is wrong, or the project is in the other region (POSTHOG_HOST).'}
        die(f'PostHog answered {e.code}: {hints.get(e.code, "")}\n{detail}')
    except urllib.error.URLError as e:
        die(f'could not reach PostHog at {host}: {e.reason}')


def short_id(visit_id):
    # A one-way hash: the page never shows PostHog's own ids.
    return hashlib.sha1(str(visit_id).encode()).hexdigest()[:10]


def to_visitors(result):
    cols = result.get('columns') or ['visit', 'began', 'device', 'entry', 'portal_seconds',
                                     'tab_seconds', 'experiences', 'chapters']
    out = []
    for row in result.get('results') or []:
        r = dict(zip(cols, row))
        if not r.get('visit') or not r.get('began'):
            continue
        secs = float(r.get('portal_seconds') or 0) + float(r.get('tab_seconds') or 0)
        exps = sorted({str(t) for t in (r.get('experiences') or []) if t})
        v = {
            'id': short_id(r['visit']),
            'start': datetime.fromtimestamp(int(r['began']), timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
            'device': r.get('device') or 'unknown',
            'entry': r.get('entry') or 'direct',
            'seconds': round(secs),
            'experiences': exps,
        }
        ch = int(r.get('chapters') or 0)
        if ch > 0:
            v['chapters'] = ch
        out.append(v)
    return out


def main():
    if len(sys.argv) != 2:
        die('usage: posthog-export.py path/to/data.json')
    path = sys.argv[1]
    key = os.environ.get('POSTHOG_PERSONAL_API_KEY', '').strip()
    project = os.environ.get('POSTHOG_PROJECT_ID', '').strip()
    host = (os.environ.get('POSTHOG_HOST') or 'https://us.posthog.com').strip().rstrip('/')
    if not key:
        die('POSTHOG_PERSONAL_API_KEY is not set (add it under the repo\'s Actions secrets).')
    if not project.isdigit():
        die('POSTHOG_PROJECT_ID is not set or is not a number (add it under the repo\'s Actions variables).')

    try:
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        data = {}

    fresh = to_visitors(run_query(host, project, key))
    merged = {v['id']: v for v in data.get('visitors', [])}
    merged.update({v['id']: v for v in fresh})          # newer numbers win (time keeps growing until a visit ends)
    visitors = sorted(merged.values(), key=lambda v: v['start'])

    data = {
        'updated': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        'timezone': 'America/New_York',
        'visitors': visitors,
    }
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(fresh)} visits read from PostHog; {len(visitors)} visitors in {path}.')


if __name__ == '__main__':
    main()
