"""Audit drawing and metrology references without storing source documents.

The default pass checks local metadata. Use --fetch for a new, timestamped
link check. A response hash only identifies access bytes. Status, corrigenda,
scope and sample readings require manual review. No text or tables are saved.
"""
import argparse
import datetime
import hashlib
import json
from pathlib import Path
import sys
import time
from urllib.parse import urldefrag, urlparse
from urllib.request import urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--fetch', action='store_true')
    parser.add_argument('--ids', nargs='*', default=[])
    parser.add_argument('--out', type=Path)
    opts = parser.parse_args()
    source = Path(__file__).resolve().parents[1] / 'dist/t-draft-sources.js'
    data = json.loads(source.read_text().split('export const sources=', 1)[1].strip()[:-1])
    refs = {ref['id']: ref for ref in data}
    assert len(refs) == len(data)
    cache = {}
    rows = []
    for uid in opts.ids or list(refs):
        ref = refs[uid]
        assert all(ref.get(k) for k in ('id','year','author','title','edition','url','scope','license','checked'))
        assert len(ref['scope']) == 2
        datetime.date.fromisoformat(ref['checked'])
        url, _ = urldefrag(ref['url'])
        assert urlparse(url).scheme == 'https' and urlparse(url).hostname
        if opts.fetch and url not in cache:
            try:
                with urlopen(url, timeout=25) as response:
                    digest = hashlib.sha256()
                    size = 0
                    while chunk := response.read(65536):
                        size += len(chunk)
                        if size > 48 * 1024 * 1024:
                            raise ValueError('Document exceeds link-check budget')
                        digest.update(chunk)
                    cache[url] = dict(http=response.status, final_url=response.geturl(), size=size,
                                      sha256=digest.hexdigest(), content_type=response.headers.get_content_type())
            except (OSError, ValueError) as error:
                cache[url] = dict(error=str(error))
            time.sleep(.6)
        rows.append(dict(id=uid,url=ref['url'],edition=ref['edition'],**cache.get(url, {})))
    result = dict(utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),fetch=opts.fetch,rows=rows)
    output = json.dumps(result, ensure_ascii=False, indent=2)
    if opts.out:
        opts.out.write_text(output+'\n')
    else:
        print(output)
    if any('error' in row for row in rows):
        sys.exit(1)


if __name__ == '__main__':
    main()
