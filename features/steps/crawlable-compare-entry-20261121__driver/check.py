"""Direct checks of the built site via the documented loopback Pages preview."""
import hashlib
import json
import os
import re
import socket
import subprocess
import sys
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from xml.etree import ElementTree


class Rejected(Exception):
    pass


def require(condition, message):
    if not condition:
        raise Rejected(message)


@contextmanager
def listening(command, ready, env=None):
    with tempfile.TemporaryFile() as log:
        with subprocess.Popen(command, env=env, stdout=log, stderr=subprocess.STDOUT) as process:
            try:
                deadline = time.monotonic() + 8
                while True:
                    output = os.pread(log.fileno(), 65536, 0).decode(errors='replace')
                    match = re.search(ready, output)
                    if match and process.poll() is None:
                        break
                    if process.poll() is not None or time.monotonic() >= deadline:
                        raise RuntimeError(f'{command} did not start: {output}')
                    time.sleep(.05)
                yield match[1]
            finally:
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=3)
                    except subprocess.TimeoutExpired:
                        process.kill()


@contextmanager
def preview():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    env = {**os.environ, 'STACK_MENU_PORT': str(port)}
    with listening(['node', 'scripts/preview.mjs'], rf'Local preview: (http://127\.0\.0\.1:{port})/', env) as origin:
        with urlopen(origin + '/library/', timeout=5) as reply:
            require(reply.status == 200 and reply.headers.get('X-Robots-Tag') == 'noindex, nofollow',
                    'not a successful local Pages preview')
            require(reply.read() == Path('dist/library/index.html').read_bytes(),
                    'preview did not serve the current generated library HTML')
        yield origin


class Browser:
    def __init__(self, endpoint, site):
        self.endpoint, self.site = endpoint, site
        self.session = ''

    def call(self, path, data=None, method=None):
        request = Request(self.endpoint + self.session + path,
                          data=None if data is None else json.dumps(data).encode(),
                          headers={'Content-Type': 'application/json'}, method=method)
        try:
            with urlopen(request, timeout=10) as response:
                return json.load(response)['value']
        except HTTPError as error:
            raise RuntimeError(f'{path}: {json.load(error)["value"]["message"]}') from None

    def evaluate(self, script, *args):
        return self.call('/execute/sync', {'script': script, 'args': args})

    def element(self, selector):
        reference = self.call('/element', {'using': 'css selector', 'value': selector})
        return '/element/' + reference['element-6066-11e4-a52e-4f735466cecf']

    def click(self, selector):
        self.evaluate('document.querySelector(arguments[0])?.scrollIntoView({block:"center",behavior:"instant"})', selector)
        self.call(self.element(selector) + '/click', {})

    def page(self, route, heading):
        url = self.call('/url')
        status, label = self.evaluate('return [performance.getEntriesByType("navigation")[0]?.responseStatus, document.querySelector("main h1")?.innerText]')
        require((url, status, label) == (self.site + route, 200, heading),
                f'expected HTTP 200 {route} ({heading}); got {url}, {status}, {label}')


@contextmanager
def chrome(port, origin, width, height, scripting):
    browser = Browser(f'http://127.0.0.1:{port}', origin)
    options = {'args': ['--headless', '--no-first-run', '--disable-background-networking',
                        f'--window-size={width},{height}']}
    if width < 500:
        options['mobileEmulation'] = {'deviceMetrics': {'width': width, 'height': height, 'pixelRatio': 1}}
    session = browser.call('/session', {'capabilities': {'alwaysMatch': {
        'browserName': 'chrome', 'goog:chromeOptions': options,
        'timeouts': {'pageLoad': 7000, 'script': 5000},
    }}})
    browser.session = '/session/' + session['sessionId']
    try:
        browser.call('/goog/cdp/execute', {'cmd': 'Emulation.setEmulatedMedia', 'params': {
            'features': [{'name': 'prefers-reduced-motion', 'value': 'reduce'}],
        }})
        if not scripting:
            browser.call('/goog/cdp/execute', {'cmd': 'Network.enable', 'params': {}})
            browser.call('/goog/cdp/execute', {'cmd': 'Network.setBlockedURLs', 'params': {'urls': ['*.js']}})
        browser.call('/url', {'url': origin + '/'})
        viewport = browser.evaluate('return [innerWidth, innerHeight]')
        require(viewport[0] == width and viewport[1] > 0, f'wrong browser viewport: {viewport}')
        yield browser, {'chrome': session['capabilities']['browserVersion'], 'viewport': viewport,
                        'preview': origin, 'scripts': scripting}
    finally:
        browser.call('', method='DELETE')


HOME_LINK = 'main a[href="/library/"].hero-btn'
TITLE = 'Compare your options'
TOGGLE = '#compare-toggle'
ACTION = '#compare-go'


def open_library(browser):
    require(browser.call(browser.element(HOME_LINK) + '/computedlabel') == 'View stack library',
            'built homepage library link is missing its label')
    browser.click(HOME_LINK)
    browser.page('/library/', 'Stack library')


def entry(browser, evidence):
    open_library(browser)
    require(browser.evaluate('return !!window.StackFolders') == evidence['scripts'],
            'incorrect page-script mode')
    anchors = 'a[href="/compare/"]'
    raw = browser.evaluate('''
        const doc = new DOMParser().parseFromString(arguments[1], 'text/html');
        return [...doc.querySelectorAll(arguments[0])].map(a => a.textContent.trim());
    ''', anchors, Path('dist/library/index.html').read_text(encoding='utf-8'))
    require(len(raw) == 1, f'generated library link: expected exactly one anchor with href /compare/; found {len(raw)}')
    require(raw == ['Compare stacks'], 'generated library link must be labelled Compare stacks in initial HTML')
    require(browser.evaluate('return document.querySelectorAll(arguments[0]).length', anchors) == 1,
            'rendered library link: expected exactly one anchor with href /compare/')
    info = browser.evaluate('''
        const a = document.querySelector(arguments[0]);
        const group = document.querySelector('#stack-groups section');
        const toggle = document.querySelector('#compare-toggle');
        const box = a.getBoundingClientRect();
        const style = getComputedStyle(a);
        return {
            label: a.innerText.trim(),
            visible: !a.closest('noscript,[hidden],[inert],[aria-hidden="true"]') &&
                a.checkVisibility({opacityProperty:true, visibilityProperty:true}) &&
                box.height > 0 && box.width > 0 && box.left >= 0 && box.right <= innerWidth,
            above: !!(a.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING) &&
                box.bottom <= group.getBoundingClientRect().top &&
                (!arguments[1] || box.bottom <= toggle.getBoundingClientRect().top),
            plain: !!a.closest('main[data-interactive="library"]') &&
                !a.hasAttribute('onclick') && !a.hasAttribute('download'),
            styled: a.classList.contains('text-link') && style.textDecorationLine.includes('underline'),
            linkBottom: box.bottom,
            groupTop: group.getBoundingClientRect().top,
        };
    ''', anchors, evidence['scripts'])
    element = browser.element(anchors)
    require(info['label'] == 'Compare stacks' and browser.call(element + '/computedlabel') == 'Compare stacks',
            'generated library link: visible and accessible label must be Compare stacks')
    require(info['plain'] and browser.call(element + '/computedrole') == 'link' and info['visible'],
            'generated library link: expected an ordinary visible link in the library')
    require(info['above'] and info['styled'], 'generated library link: expected existing text-link styling above the first group')
    browser.click(anchors)
    browser.page('/compare/', TITLE)
    require(browser.evaluate('return document.querySelector("#compare-empty h2").innerText') == 'Pick 2 or 3 stacks to compare',
            'direct compare page must offer the existing empty-selection guidance')
    return {**evidence, **info, 'followed': ['/', '/library/', '/compare/']}


def selection(browser, evidence):
    selectors = ['.compare-check input[value="' + stack + '"]' for stack in (
        'astro-content', 'elixir-phoenix-liveview', 'typescript-next-node', 'typescript-react-vite-browser')]
    names = ['Astro content site', 'Phoenix + LiveView', 'Next.js']
    urls = []

    def start():
        require(browser.call(browser.element(TOGGLE) + '/computedrole') == 'switch' and
                browser.call(browser.element(TOGGLE) + '/computedlabel') == 'Compare stacks',
                'existing labelled compare switch is missing')
        require(browser.evaluate('return [document.querySelector("#compare-toggle").getAttribute("aria-checked"), document.querySelector("#compare-tray").hidden]') == ['false', True],
                'compare switch should start off with the tray hidden')
        browser.click(TOGGLE)
        require(browser.evaluate('return [document.querySelector("#compare-toggle").getAttribute("aria-checked"), document.querySelector("#compare-tray").hidden, document.querySelector("#compare-go").getAttribute("href")]') == ['true', True, '#'],
                'zero stacks: compare switch on with tray hidden and placeholder action')

    def state(count, href, disabled):
        actual = browser.evaluate('''
            const action = document.querySelector('#compare-go');
            return [document.querySelector('#compare-tray').checkVisibility(),
                document.querySelector('#compare-count').innerText,
                action.getAttribute('href'), action.getAttribute('aria-disabled')];
        ''')
        expect = [True, count, href, str(disabled).lower()]
        require(actual == expect, f'compare tray expected {expect}; got {actual}')

    open_library(browser)
    for n in (2, 3):
        start()
        browser.click(selectors[0])
        state('1 stack selected · up to 3', '#', True)
        browser.click(ACTION)
        browser.page('/library/', 'Stack library')
        for selector in selectors[1:n]:
            browser.click(selector)
        if n == 3:
            require(browser.evaluate('return document.querySelector(arguments[0]).disabled', selectors[3]),
                    'three stacks: fourth selection must be disabled')
        route = '/compare/?stacks=astro-content,elixir-phoenix-liveview' + (',typescript-next-node' if n == 3 else '')
        state(f'{n} stacks selected · ' + ('max reached' if n == 3 else 'up to 3'), route, False)
        browser.click(ACTION)
        browser.page(route, TITLE)
        result = browser.evaluate('''
            return [document.querySelector('#compare-body').checkVisibility(),
                !document.querySelector('#compare-empty').checkVisibility(),
                [...document.querySelectorAll('#compare-head .stack-name')].map(e=>e.textContent),
                document.querySelector('#mobile-titles').innerText];
        ''')
        require(result[:3] == [True, True, names[:n]], f'{route}: expected selected stacks in order; got {result}')
        if evidence['viewport'][0] < 500:
            mobile = ', '.join(names[:n-1]) + ' and ' + names[n-1]
            require(result[3] == mobile, f'{route}: expected phone titles {mobile}; got {result[3]}')
        urls.append(route)
        if n == 2:
            browser.click('main > div > a[href="/library/"]')
            browser.page('/library/', 'Stack library')
    return {**evidence, 'zeroTrayHidden': True, 'oneDisabled': True, 'threeCapsSelection': True, 'followed': urls}


def metadata(origin, port):
    expected = 'https://stack.menu/compare/'
    with chrome(port, origin, 1440, 900, False) as (browser, evidence):
        browser.call('/url', {'url': origin + '/compare/'})
        browser.page('/compare/', TITLE)
        canonicals = browser.evaluate('return [...document.querySelectorAll("head link[rel~=canonical]")].map(e=>e.getAttribute("href"))')
        require(canonicals == [expected], f'compare canonical: expected {[expected]}; got {canonicals}')
    with urlopen(origin + '/sitemap.xml', timeout=5) as response:
        entries = ElementTree.fromstring(response.read()).findall('{*}url/{*}loc')
    count = sum(entry.text == expected for entry in entries)
    require(count == 1, f'compare sitemap: expected one {expected} entry; found {count}')
    print(json.dumps({**evidence, 'canonical': expected, 'sitemapEntries': count}))


def main(mode, *args):
    with preview() as origin, listening(['chromedriver', '--port=0'], r'started successfully on port (\d+)') as port:
        if mode == 'metadata':
            metadata(origin, port)
            return
        width, height = map(int, args)
        for scripting in ((False, True) if mode == 'entry' else (True,)):
            with chrome(port, origin, width, height, scripting) as (browser, evidence):
                evidence['sourceSHA256'] = hashlib.sha256(Path('src/design/library.html').read_bytes()).hexdigest()
                evidence['htmlSHA256'] = hashlib.sha256(Path('dist/library/index.html').read_bytes()).hexdigest()
                print(json.dumps({'entry': entry, 'selection': selection}[mode](browser, evidence)))


if __name__ == '__main__':
    try:
        main(*sys.argv[1:])
    except Rejected as rejection:
        sys.exit(str(rejection))
