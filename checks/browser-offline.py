"""Exercise the actual Pages output on localhost with Chromium's Service Workers."""
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Event, Thread
from time import monotonic, sleep
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / 'dist'
PREFIX = '/InternalBeyond-White/'
IB = 'ibw1-ib-cache-v4'
WHITE = 'ibw1-white-inter-pwa-inter-v3.3.1-favorites'
OTHER = 'unrelated-site'
OLD_IB = 'ibw1-ib-cache-previous'
OLD_WHITE = 'ibw1-white-inter-pwa-previous'


@contextmanager
def serve():
    # Simulate a previous release in memory. Never edit the release directory.
    previous = {
        'ib-sw.js': (IB, OLD_IB),
        'white/sw.js': ('inter-v3.3.1-favorites', 'previous'),
    }
    offline = Event()
    allow_white = Event()

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args):
            super().__init__(*args, directory=str(DIST))

        def log_message(self, *args):
            pass

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            super().end_headers()

        def do_GET(self):
            if offline.is_set():
                # Also fail network fetches originating in a background worker.
                self.close_connection = True
                return
            path = urlsplit(self.path).path
            if not path.startswith(PREFIX):
                self.send_error(404)
                return
            key = path[len(PREFIX):]
            if key == 'white/sw.js' and not allow_white.wait(30):
                self.send_error(504)
                return
            change = previous.get(key)
            if change:
                src = (DIST / key).read_text()
                assert src.count(change[0]) == 1
                data = src.replace(*change).encode()
                self.send_response(200)
                self.send_header('Content-Type', 'application/javascript')
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)
                return
            self.path = self.path[len(PREFIX) - 1:]
            super().do_GET()

    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://localhost:{server.server_port}{PREFIX}', previous, allow_white, offline
        finally:
            allow_white.set()
            server.shutdown()
            thread.join()


def wait_true(frame, expression, arg, description):
    # Each poll must resolve the asynchronous browser API before testing its value.
    deadline = monotonic() + 45
    while monotonic() < deadline:
        if frame.evaluate(expression, arg) is True:
            return
        sleep(0.1)
    state = frame.evaluate("""async () => ({
        controller: navigator.serviceWorker.controller?.scriptURL,
        registrations: (await navigator.serviceWorker.getRegistrations()).map(r =>
            [r.scope, r.active?.state, r.installing?.state, r.waiting?.state]),
        caches: await caches.keys()
    })""")
    raise AssertionError(f'Timeout waiting for {description}: {state}')


def controlled(frame, scope, worker):
    wait_true(frame, """async ([scope, url]) => {
        const sw = navigator.serviceWorker;
        const reg = await sw.getRegistration();
        return reg?.scope === scope && reg.active?.state === 'activated' &&
               reg.active.scriptURL === url && sw.controller === reg.active;
    }""", [scope, scope + worker], f'control by {scope + worker}')


def cached(page, name, url):
    wait_true(page, """async ([name, url]) =>
        !!await caches.match(url, {cacheName: name})""", [name, url], f'{url} in {name}')


def inventory(page):
    return page.evaluate("""async () => Object.fromEntries(await Promise.all(
        (await caches.keys()).map(async name =>
            [name, (await (await caches.open(name)).keys()).map(r => r.url)])))""")


def mount(page, url):
    # Use the actual same-origin iframe URL, independently of the animated
    # IB welcome screen. site-smoke.cjs separately exercises launcher behavior.
    with page.expect_response(lambda r: r.url == url and r.request.is_navigation_request()) as nav:
        page.evaluate("""url => {
            const frame = document.createElement('iframe');
            frame.id = 'offline-test-frame';
            frame.src = url;
            document.body.append(frame);
        }""", url)
    assert nav.value.ok
    frame = page.locator('#offline-test-frame').element_handle().content_frame()
    assert frame
    frame.wait_for_selector('#root > *', state='attached')
    return frame, nav.value.from_service_worker


def upgrade(frame, old):
    # update() may resolve while the replacement worker is still installing.
    before = frame.evaluate_handle('navigator.serviceWorker.controller')
    try:
        frame.evaluate("""async () => {
            const registration = await navigator.serviceWorker.getRegistration();
            await registration.update();
        }""")
        wait_true(frame, """async ([before, old]) => {
            const sw = navigator.serviceWorker;
            const {active} = await sw.getRegistration();
            return active !== before && active?.state === 'activated' &&
                sw.controller === active && !(await caches.has(old));
        }""", [before, old], f'replacement of {old}')
    finally:
        before.dispose()


def exercise(browser, upgrade_case):
    with serve() as (root, previous, allow_white, offline):
        if not upgrade_case:
            previous.clear()
        white = root + 'white/'
        entry = white + 'index.html'
        ib_name, white_name = (OLD_IB, OLD_WHITE) if upgrade_case else (IB, WHITE)
        context = browser.new_context(service_workers='allow', locale='zh-CN')
        try:
            page = context.new_page()
            page.set_default_timeout(30000)
            first = page.goto(root, wait_until='domcontentloaded')
            assert first.ok and not first.from_service_worker
            controlled(page, root, 'ib-sw.js')
            wait_true(page, '''async ([url, scope]) =>
                (await navigator.serviceWorker.getRegistration(url))?.scope === scope
            ''', [entry, root], 'root scope before White registration')
            assert page.locator('#dswi-shell-frame').count() == 0
            assert './white/index.html' in (DIST / 'index.html').read_text()
            # A different app already cached these exact navigation URLs.
            page.evaluate("""async ([name, ...urls]) => {
                const c = await caches.open(name);
                for (const url of urls) await c.put(url, new Response('foreign'));
            }""", [OTHER, root, entry])
            # A first uncontrolled navigation cannot have populated the IB document.
            warm = page.reload(wait_until='domcontentloaded')
            assert warm.ok and warm.from_service_worker
            cached(page, ib_name, root)
            frame, intercepted = mount(page, entry)
            assert not intercepted, 'IB intercepted the first White navigation'
            assert frame.evaluate('navigator.serviceWorker.controller?.scriptURL') == root + 'ib-sw.js'
            allow_white.set()
            controlled(frame, white, 'sw.js')
            controlled(page, root, 'ib-sw.js')
            main = frame.locator('script[src*="static/js/main."]').first.evaluate('s => s.src')
            cached(page, white_name, main)
            cached(page, white_name, entry)
            assert not any(u.startswith(white) for u in inventory(page)[ib_name])
            print('PASS first load, root bypass and nested control', flush=True)

            if upgrade_case:
                del previous['ib-sw.js']
                upgrade(page, OLD_IB)
                controlled(page, root, 'ib-sw.js')
                assert entry in inventory(page)[OLD_WHITE]
                catalog = page.evaluate('async () => (await fetch("./apps/catalog.js")).ok')
                assert catalog
                cached(page, IB, root + 'apps/catalog.js')
                del previous['white/sw.js']
                upgrade(frame, OLD_WHITE)
                controlled(frame, white, 'sw.js')
                cached(page, WHITE, entry)
                cached(page, WHITE, main)
                assert root + 'apps/catalog.js' in inventory(page)[IB]
                warm = page.reload(wait_until='domcontentloaded')
                assert warm.ok and warm.from_service_worker
                cached(page, IB, root)
                frame, intercepted = mount(page, entry)
                assert intercepted
                controlled(frame, white, 'sw.js')
                print('PASS separate activation and old cache retirement', flush=True)

            cached(page, WHITE, main)
            cached(page, WHITE, entry)
            snapshot = inventory(page)
            assert set(snapshot) == {IB, WHITE, OTHER}, snapshot.keys()
            assert all(u.startswith(white) for u in snapshot[WHITE])
            assert all(u.startswith(root) and not u.startswith(white) for u in snapshot[IB])
            assert set(snapshot[OTHER]) == {root, entry}
            # The foreign cache was created before White's cache. A global
            # caches.match for this exact URL would now serve the wrong script.
            put_foreign = '''async ([name, url]) =>
                (await caches.open(name)).put(url, new Response('foreign script'))'''
            page.evaluate(put_foreign, [OTHER, main])
            offline.set()
            context.set_offline(True)
            response = page.reload(wait_until='domcontentloaded')
            assert response.ok and response.from_service_worker
            controlled(page, root, 'ib-sw.js')
            assert page.title() == 'InternalBeyond · White'
            frame, intercepted = mount(page, entry)
            assert intercepted
            controlled(frame, white, 'sw.js')
            frame.wait_for_function("document.querySelector('#root')?.innerText.trim().length > 0")
            assert frame.evaluate('navigator.onLine') is False
            assert frame.evaluate('''async ([url, name]) => {
                const actual = await fetch(url)
                const expected = await caches.match(url, {cacheName: name})
                return actual.ok && (await actual.text()) === (await expected.text())
            }''', [main, WHITE])
            assert page.evaluate("""async name =>
                (await (await caches.open(name)).match(location.href)).text()""", OTHER) == 'foreign'
            print('PASS offline IB reload, White app boot and cache isolation', flush=True)
        finally:
            context.close()


if __name__ == '__main__':
    assert (DIST / 'white/sw.js').is_file(), 'Build fusion/dist first'
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('CHROMIUM'),
                                     args=['--no-proxy-server', '--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND'])
        try:
            for upgrade_case in (False, True):
                exercise(browser, upgrade_case)
        finally:
            browser.close()
