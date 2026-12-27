"""Construct the noncommercial static site from pinned, verified snapshots.

Usage: python3 build.py /path/to/upstream
Use ib/ with white.zip (verified artifact) or white/ (--from-source in CI).
No git writes or network access. Does not operate in either source checkout.
"""
import hashlib
import html
import json
from pathlib import Path
import re
import shutil
import sys
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
INPUT = Path(sys.argv[1]).resolve()
IB = INPUT / 'ib'
OUT = HERE / 'dist'
WHITE = OUT / 'white'
PINS = json.loads((HERE/'versions.json').read_text())
def sha(b):
    return hashlib.sha256(b).hexdigest()
def read(p):
    return p.read_text(encoding='utf-8')
def write(p, s):
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(s, encoding='utf-8', newline='\n')
def part(name):
    return read(HERE / 'bridge' / name)
def replace_once(s, before, after):
    if s.count(before) != 1:
        raise ValueError('Unexpected IB build. Check insertion point: '+before[:60])
    return s.replace(before, after, 1)

assert not OUT.is_symlink() and not INPUT.is_relative_to(OUT) and not OUT.is_relative_to(INPUT)
for path, expected in PINS['ib_files'].items():
    if sha((IB / path).read_bytes()) != expected:
        raise ValueError('IB revision changed: '+path)
from_source = sys.argv[2:] == ['--from-source']
if from_source:
    # For CI the sources are fixed in pages.yml and compiled in this checkout.
    if (INPUT/'white').is_symlink() or any(p.is_symlink() for p in (INPUT/'white').rglob('*')):
        raise ValueError('Link in WHITE build output')
    if (INPUT/'white'/'LICENSE').read_bytes() != (HERE/'white'/'LICENSE').read_bytes():
        raise ValueError('Unexpected WHITE license')
elif sha((INPUT / 'white.zip').read_bytes()) != PINS['white_zip_sha256']:
    raise ValueError('Inter artifact revision changed')
if OUT.exists() and any(OUT.iterdir()):
    raise ValueError('Use an empty dist directory for a clean build')
OUT.mkdir(exist_ok=True)
for path in PINS['ib_files']:
    (OUT / path).parent.mkdir(exist_ok=True, parents=True)
    shutil.copyfile(IB / path, OUT / path)
if from_source:
    shutil.copytree(INPUT/'white', WHITE)
else:
    with ZipFile(INPUT / 'white.zip') as z:
        for name in z.namelist():
            if Path(name).is_absolute() or '..' in Path(name).parts:
                raise ValueError('Invalid archive entry')
        z.extractall(WHITE)

# Namespace only storage constant strings. No change to White's request code.
core, = WHITE.glob('static/js/main.*.js')
for p in [core, WHITE/'index.html']:
    original = read(p)
    s = original
    for name in ('white-inter:', 'white-inter-chat', 'white-inter-appearance', 'white-kv', 'white:inter:', 'white:debug-backup-every'):
        s = s.replace(name, 'ibw1-'+name)
    assert s.replace('ibw1-', '') == original
    assert s != original
    write(p, s)

sw = replace_once(read(WHITE/'sw.js'), 'white-inter-pwa-', 'ibw1-white-inter-pwa-')
sw = replace_once(sw, 'n.origin===self.location.origin', 'n.origin===self.location.origin&&t.url.startsWith(self.registration.scope)')
sw = replace_once(sw, 'caches.match(t)', 'caches.match(t,{cacheName:CACHE})')
write(WHITE/'sw.js', sw)
ibsw = read(IB/'ib-sw.js')
ibsw = replace_once(ibsw, "ib-cache-v3", "ibw1-ib-cache-v4")
ibsw = replace_once(ibsw, 'k!==IB_CACHE', "k.startsWith('ibw1-ib-cache-')&&k!==IB_CACHE")
# The root registration also covers the nested White app before its own worker installs.
ibsw = replace_once(ibsw, 'u.origin!==self.location.origin',
    "u.origin!==self.location.origin||!e.request.url.startsWith(self.registration.scope)"
    "||u.pathname===new URL('white',self.registration.scope).pathname"
    "||u.pathname.startsWith(new URL('white/',self.registration.scope).pathname)")
if ibsw.count('{ignoreSearch:true}') != 2:
    raise ValueError('Unexpected IB offline cache lookups')
ibsw = ibsw.replace('{ignoreSearch:true}', '{ignoreSearch:true,cacheName:IB_CACHE}')
# Keep the worker alive until cache writes finish, including asset requests.
ibsw = replace_once(ibsw, '  var net=fetch(e.request).then(function(r){if(r&&r.ok){var cp=r.clone();caches.open(IB_CACHE).then(function(c){c.put(e.request,cp)}).catch(function(){})}return r});', '''  var net=fetch(e.request);
  e.waitUntil(net.then(function(r){
    if(r&&r.ok){
      var cp=r.clone();
      return caches.open(IB_CACHE).then(function(c){return c.put(e.request,cp)});
    }
  }).catch(function(){}));''')
ibsw = replace_once(ibsw, '    e.waitUntil(net.then(function(){},function(){}));/* 快速回退后让网络请求继续跑完、补写缓存 */', '')
write(OUT/'ib-sw.js', ibsw)

s = read(IB/'index.html')
assert s.count('localStorage.') == 225
s = s.replace('localStorage.', 'ibwLocal.')
for name in ('InternalBeyondDB','IB_LibCache','IB_SndVoice','IB_Gallery','IB_Media','IB_GardenBake'):
    assert name in s
    s = s.replace(name, 'IBW1_'+name)
# Render both help snippets and the download from the exact emitted worker.
s, n = re.subn(r'(<pre\b[^>]*>)/\* InternalBeyond Mobile — ib-sw\.js[\s\S]*?(</pre>)',
    lambda m: m[1]+html.escape(ibsw, quote=False)+m[2], s)
if n != 2:
    raise ValueError('Unexpected IB PWA help templates')
s, n = re.subn(r'var _IB_SW_TPL="(?:\\.|[^"\\])*";',
    lambda m: 'var _IB_SW_TPL='+json.dumps(ibsw).replace('<', r'\u003c')+';', s)
if n != 1:
    raise ValueError('Unexpected IB PWA download template')
s = s.replace("运行文件放在同一目录", "融合版请保留整个发布包及 white 子目录，以下仅介绍原版 IB。运行文件放在同一目录")
s = replace_once(s, '<script id="ib-splash-precheck">', '<script>\n'+part('storage.js')+'</script>\n<script id="ib-splash-precheck">')
s = replace_once(s, '<title>InternalBeyond · Mobile</title>', '<title>InternalBeyond · White</title>')
s = s.replace('content="Internal Beyond"', 'content="IB · White"')
s = replace_once(s, '<div id="friend-list"></div>', part('entry.html')+'<div id="friend-list"></div>')
s = replace_once(s, '还没有可对话的 AI。<br>到 API 页新增一个配置，或在 Data 页导入电脑版备份。', '其他 AI 可在 API 页添加，或从 Data 页导入 IB 备份。')
# Keep existing IB conversations, including groups and saved DeepSeek profiles.
s = replace_once(s, 'const sub=_msgPreview(last,(c.model||provLabel(c)));',
    "const sub=(c.provider==='deepseek'?'IB 经典 · ':'')+_msgPreview(last,(c.model||provLabel(c)));")
s = replace_once(s, '</head>\n<body>', '<style>\n'+part('shell.css')+'</style>\n</head>\n<body>')
footer = part('window.html')+'<script>\n'+part('shell.js')+'</script>\n'
assert s.rstrip().endswith('</body>\n</html>')
s = s.rsplit('</body>',1)[0]+footer+'</body>\n</html>\n'
write(OUT/'index.html', s)
manifest = json.loads(read(IB/'manifest.webmanifest'))
manifest.update(name='InternalBeyond · White', short_name='IB White')
write(OUT/'manifest.webmanifest', json.dumps(manifest, ensure_ascii=False, indent=2))
write(OUT/'.nojekyll','\n')
shutil.copyfile(HERE / 'NOTICE.md', OUT/'NOTICE.md')
print('Built IB + White. Files:',sum(p.is_file() for p in OUT.rglob('*')))
