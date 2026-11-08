#!/usr/bin/env python3
"""Local-only continuation of the preserved accepted-design checker. No browser."""
import ast
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urljoin, urlsplit
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
OUT = (ROOT / (sys.argv[1] if len(sys.argv) > 1 else 'dist')).resolve()
assert OUT.is_relative_to(ROOT) and OUT.is_dir(), 'Output must be inside this isolated repository'
baseline = json.loads((ROOT / 'tests/design-baseline.json').read_text())
for name, digest in baseline['sha256'].items():
    assert hashlib.sha256((ROOT / name).read_bytes()).hexdigest() == digest, 'Accepted reference changed: ' + name
scripts = (ROOT / 'src/_includes/scripts.html').read_text()
assert hashlib.sha256(scripts.encode()).hexdigest() == baseline['scripts_sha256'], 'Accepted scripts changed'
original = (ROOT / 'index.html').read_text()
blocks = re.findall(r'<script\b.*?</script>', original, re.S)
assert re.findall(r'<script\b.*?</script>', scripts, re.S) == blocks
css = (ROOT / 'styles.css').read_text()
assert (OUT / 'styles.css').read_text() == css
assert (OUT / 'body.css').read_bytes() == (ROOT / 'src/body.css').read_bytes()

# Reuse only the pure parser/cascade definitions. The original main and its
# external BACKUP lookup are never executed. Preserve that historical file.
source = ast.parse((ROOT / 'design-check.py').read_text())
helpers = {'split_top', 'parse_css', 'specificity', 'active', 'resolve', 'Cascade',
           'color', 'composite', 'hex_color', 'luminance', 'contrast', 'Structure'}
definitions = [node for node in source.body if isinstance(node, (ast.Import, ast.ImportFrom))
               or isinstance(node, (ast.FunctionDef, ast.ClassDef)) and node.name in helpers]
namespace = {'__name__': 'accepted_design_helpers'}
exec(compile(ast.Module(body=definitions, type_ignores=[]), 'local-baseline-helpers', 'exec'), namespace)
parse_css, Cascade = namespace['parse_css'], namespace['Cascade']
color, contrast = namespace['color'], namespace['contrast']
Structure = namespace['Structure']
rules = parse_css(css + '\n' + (ROOT / 'src/body.css').read_text())
old_rules = parse_css(css)
assert rules[:len(old_rules)] == old_rules, 'Existing CSS declarations must remain exact'
for selector, _, _ in rules[len(old_rules):]:
    assert any(scope in selector for scope in ('.article-body', '.page-intro', '.article-meta', '.listing-link', '.demo-warning', '.article-source', '.return-link')), 'New CSS must be scoped to added content'

for block in blocks:
    opening, body = block.split('>', 1)
    body = body.rsplit('</script>', 1)[0]
    if 'application/json' in opening:
        for layer in json.loads(body)['layers']:
            assert (OUT / layer['file']).read_bytes() == (ROOT / layer['file']).read_bytes()
    else:
        result = subprocess.run(['node', '--check', '-'], input=body, text=True, capture_output=True)
        assert result.returncode == 0, result.stderr

pages = {}
for file in sorted(OUT.rglob('*.html')):
    relative = file.relative_to(OUT).as_posix()
    route = '/' + relative[:-len('index.html')] if relative.endswith('index.html') else '/' + relative
    html = file.read_text()
    soup = BeautifulSoup(html, 'html.parser')
    parser = Structure()
    parser.feed(html)
    assert not parser.errors and not parser.stack, f'HTML nesting error in {route}: {parser.errors or parser.stack}'
    ids = [node['id'] for node in soup.select('[id]')]
    assert len(ids) == len(set(ids)), 'Duplicate HTML id: ' + route
    assert re.findall(r'<script\b.*?</script>', html, re.S) == blocks, 'Script bytes changed in ' + route
    assert soup.select_one('base')['href'] == '/', 'Original relative scene asset paths need a root base'
    assert [node.get_text() for node in soup.select('.nav__links a')] == ['About', 'Blog', 'Notes', 'Projects']
    pages[route] = (file, html, soup, set(ids))

links = 0
def check_link(route, value):
    global links
    assert value and value != '#', f'Empty/placeholder link in {route}'
    target = urlsplit(urljoin('https://local.invalid/', value))
    if target.netloc != 'local.invalid':
        assert target.scheme in ('https', 'http'), f'Unsafe outbound URL in {route}'
        return
    links += 1
    target_path = unquote(target.path)
    assert '..' not in target_path.split('/'), 'Path traversal'
    if target_path in pages:
        assert not target.fragment or unquote(target.fragment) in pages[target_path][3], f'Broken fragment {value} in {route}'
    else:
        local = OUT / target_path.lstrip('/')
        assert local.is_file() and not target.fragment, f'Broken internal resource {value} in {route}'

for route, (_, _, soup, _) in pages.items():
    for node in soup.select('[href], [src]'):
        if node.name == 'base':
            continue
        for attr in ('href', 'src'):
            if node.has_attr(attr):
                check_link(route, node[attr])
    for attr in ('href', 'src'):
        assert not soup.select(f'[{attr}="#"]')
    for type_ in ('blog', 'notes', 'projects'):
        if route == f'/{type_}/':
            for link in soup.select('main a[href]'):
                target = link['href']
                if target.startswith(f'/{type_}/') and target != route:
                    assert target in pages, 'List detail target missing'
                    detail = pages[target][2]
                    assert detail.select_one(f'article a[href="/{type_}/"]'), 'Detail return link missing'

for type_ in ('about', 'blog', 'notes', 'projects'):
    assert pages['/'][2].select_one('#' + type_), 'Home anchor missing'

rss = ET.parse(OUT / 'rss.xml').getroot()
channel = rss.find('channel')
origin = channel.findtext('link').rstrip('/')
for item in channel.findall('item'):
    value = item.findtext('link')
    assert value.startswith(origin + '/')
    assert urlsplit(value).path in pages, 'RSS must point only at generated details'
    assert item.findtext('guid') == value
for node in ET.parse(OUT / 'sitemap.xml').getroot():
    for loc in node:
        assert loc.text.startswith(origin + '/') and urlsplit(loc.text).path in pages

home = pages['/'][1]
critical = ['.banner', '.banner-stage', '.banner-stage .world', '.nav', '.nav__brand', '.nav__links',
            '.theme-toggle', '.hero', '.hero__name', '.hero__tagline', '.hero__meta', '.hero__primary',
            '.hero__link', '.section', '.notes-list', '.notes-list__summary', '#projects .plain-list > li']
preserved = 0
for theme in ('light', 'dark'):
    for width in (1440, 375, 320):
        old, new = Cascade(original, old_rules, theme, width), Cascade(home, rules, theme, width)
        for selector in critical:
            if new.soup.select_one(selector):
                old_node, new_node = old.node(selector), new.node(selector)
                before = {key: value[0] for key, value in old.computed[id(old_node)].items()}
                after = {key: value[0] for key, value in new.computed[id(new_node)].items()}
                if selector == '#projects .plain-list > li':
                    # The accepted list has three cards; fixtures may have one.
                    # Compare actual card geometry/surface declarations, excluding
                    # positional longhands superseded by the preserved border/padding.
                    properties = ('padding', 'border', 'border-radius', 'background-color',
                                  'display', 'grid-template-columns', 'gap', 'align-items', 'color')
                    before = {key: before.get(key) for key in properties}
                    after = {key: after.get(key) for key in properties}
                assert before == after, f'Visual-critical style changed: {theme}/{width} {selector}'
                preserved += 1

measurements = []
for route, (_, html, soup, _) in pages.items():
    if not soup.select_one('.article-body'):
        continue
    for theme in ('light', 'dark'):
        cascade = Cascade(html, rules, theme)
        # Check every direct text-bearing element on real rendered reading surfaces.
        checked = set()
        for node in cascade.soup.select('.article-body, .article-body *, .demo-warning, .article-meta, .article-meta *'):
            if not any(str(part).strip() for part in node.find_all(string=True, recursive=False)):
                continue
            fg = cascade.prop(node, 'color')[0]
            bg = cascade.background(node)
            ratio = contrast(color(fg), bg)
            label = node.name + ('.' + '.'.join(node.get('class', [])) if node.get('class') else '')
            assert ratio >= 4.5, f'Contrast {theme} {route} {label}: {ratio:.3f}:1 < 4.5:1'
            key = (label, fg, namespace['hex_color'](bg))
            if key not in checked:
                measurements.append((theme, route, label, fg, namespace['hex_color'](bg), ratio))
                checked.add(key)
        for selector in ('.article-body a', '.article-body blockquote a'):
            if cascade.soup.select_one(selector):
                hover = Cascade(html, rules, theme, state=(selector, 'hover'))
                node = hover.node(selector)
                fg, bg = hover.prop(node, 'color')[0], hover.background(node)
                ratio = contrast(color(fg), bg)
                assert ratio >= 4.5, f'Hover contrast below AA in {theme}: {selector}'
                measurements.append((theme, route, selector + ':hover', fg, namespace['hex_color'](bg), ratio))

if '--report' in sys.argv:
    report = ['離線閱讀面對比度檢查（WCAG 2.x 相對亮度，門檻 4.5:1）',
              '命令：npm test；取用實際輸出 DOM、CSS 層疊與透明色合成；無建置時間戳。',
              '涵蓋正文、標題、連結/hover、blockquote 淺色提示框、行內/區塊程式碼、表頭/表格儲存格、日期與 demo 提醒。',
              'theme | route | element | foreground | background | contrast']
    report += [f'{theme} | {route} | {label} | {fg} | {bg} | {ratio:.3f}:1'
               for theme, route, label, fg, bg, ratio in measurements]
    for theme in ('light', 'dark'):
        minimum = min(row[-1] for row in measurements if row[0] == theme)
        report.append(f'PASS {theme} minimum = {minimum:.3f}:1 >= 4.5:1')
    report += [f'PASS {preserved} accepted visual-critical style comparisons across two themes / 1440, 375, 320px.',
               'PASS original CSS and all inline JS/scene JSON bytes preserved.',
               '限制：沿用原檢查器的有限 CSS 層疊模型，非瀏覽器；未驗證繪製、動畫中間幀或實際操作觀感。',
               '原 design-check.py 與歷史結果保留；其目錄外備份查詢未執行。']
    (ROOT / 'tests/contrast-results.txt').write_text('\n'.join(report) + '\n')
print(f'PASS local design/link checks: {len(pages)} pages, {links} internal links/assets, {preserved} preserved styles, {len(measurements)} AA contrast samples')
