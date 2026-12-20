"""Check the public output only. Do not include tools, account data or site settings."""
from pathlib import Path
import json, re
from urllib.parse import urlsplit

root = Path(__file__).resolve().parents[1] / 'dist'
allowed = {'.css','.png','.js','.html','.svg','.json','.woff','.woff2','.ttf','.md','.webmanifest'}
secret = re.compile(rb'sk-(?:proj-)?[a-zA-Z0-9_-]{21,}|gh[pours]_[a-zA-Z0-9]{30,}|github_pat_[a-zA-Z0-9_]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|appgprj_|\.chatgpt\.site')
files = [p for p in root.rglob('*') if p.is_file()]
for p in files:
    assert not p.is_symlink() and (p.name in ('.nojekyll','LICENSE') or p.suffix in allowed), p
    assert not secret.search(p.read_bytes()), f'Unexpected credential or host reference in {p.name}'
for f in ['LICENSE','COPYRIGHT.md','NOTICE.md','ib-sw.js','white/sw.js','white/LICENSE','white/icons/icon-inter-192.png','apps/catalog.js']:
    assert (root / f).is_file(), f
for folder in (root,root/'white'):
    content=(folder/'index.html').read_text()
    manifest=json.loads((folder/'manifest.webmanifest').read_text())
    assert manifest['scope']=='./' and manifest['start_url']=='./'
    assets=[i['src'] for i in manifest['icons']]
    assets += re.findall(r'<(?:link|script)\b[^>]*?\b(?:href|src)="([^"]+)"',content.split('</head>')[0],re.I)
    for url in assets:
        ref=urlsplit(url)
        if ref.scheme or ref.netloc: continue
        assert not ref.path.startswith('/') and (folder/ref.path).is_file(), url
main,=list((root/'white/static/js').glob('main.*.js'))
js=main.read_text()
assert 'ibw1-white:inter:reply-favorites:v1' in js
assert 'ibw1-white-inter-chat' in js
assert 'white-inter-chat' not in js.replace('ibw1-white-inter-chat','')
print('PASS', len(files), 'release files, relative links, licenses, isolated keys and credential checks')
