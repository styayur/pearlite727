"""Local, offline exercise of the draft-only guard."""
from pathlib import Path
from copy import deepcopy
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
from stage_release import check_draft

tag, sha = 'v1.0.4', 'a'*40
checks = {'SHA256SUMS': 'e'*64, 'RUN.txt': 'b'*64}
item = dict(name='RUN.txt', state='uploaded', digest='sha256:'+checks['RUN.txt'])
base = dict(tag_name=tag, target_commitish=sha, draft=True, prerelease=False, assets=[item])


class DraftChecks(unittest.TestCase):
    def test_resume(self):
        self.assertEqual(check_draft(base, tag, sha, checks), ['SHA256SUMS'])

    def test_reject_public_wrong_partial_or_repeated(self):
        for change in [dict(draft=False), dict(prerelease=True), dict(tag_name='v1.0.3'),
                       dict(target_commitish='main'), dict(assets=[item, item]),
                       dict(assets=[dict(item, digest='sha256:'+'c'*64)]),
                       dict(assets=[dict(item, name='other.txt')]),
                       dict(assets=[dict(item, state='starter')])]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                check_draft(dict(deepcopy(base), **change), tag, sha, checks)


if __name__ == '__main__':
    unittest.main()
