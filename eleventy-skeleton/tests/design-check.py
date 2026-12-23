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
def lf_bytes(path: Path) -> bytes:
    return path.read_bytes().replace(b'\r\n', b'\n')

baseline = json.loads((ROOT / 'tests/design-baseline.json').read_text(encoding='utf-8'))
for name, digest in baseline['sha256'].items():
    assert hashlib.sha256(lf_bytes(ROOT / name)).hexdigest() == digest, 'Accepted reference changed: ' + name
scripts = (ROOT / 'src/_includes/scripts.html').read_text(encoding='utf-8')
assert hashlib.sha256(lf_bytes(ROOT / 'src/_includes/scripts.html')).hexdigest() == baseline['scripts_sha256'], 'Accepted scripts changed'
original = (ROOT / 'index.html').read_text(encoding='utf-8')
blocks = re.findall(r'<script\b.*?</script>', scripts, re.S)
css = (ROOT / 'styles.css').read_text(encoding='utf-8')
assert (OUT / 'styles.css').read_text(encoding='utf-8') == css
assert (OUT / 'body.css').read_bytes() == (ROOT / 'src/body.css').read_bytes()
assert hashlib.sha256(lf_bytes(ROOT / 'src/_includes/hero.html')).hexdigest() == '42150277b461a68c7fbd068af22f44b7da74de94c1ca3ef1d5cc061ed00ad650', 'Accepted hero changed'

# Reuse only the pure parser/cascade definitions. The original main and its
# external BACKUP lookup are never executed. Preserve that historical file.
source = ast.parse((ROOT / 'design-check.py').read_text(encoding='utf-8'))
helpers = {'split_top', 'parse_css', 'specificity', 'active', 'resolve', 'Cascade',
           'color', 'composite', 'hex_color', 'luminance', 'contrast', 'Structure'}
definitions = [node for node in source.body if isinstance(node, (ast.Import, ast.ImportFrom))
               or isinstance(node, (ast.FunctionDef, ast.ClassDef)) and node.name in helpers]
namespace = {'__name__': 'accepted_design_helpers'}
exec(compile(ast.Module(body=definitions, type_ignores=[]), 'local-baseline-helpers', 'exec'), namespace)
_orig_active = namespace['active']
namespace['active'] = lambda media, width: False if any('prefers-color-scheme' in q for q in media) else _orig_active(media, width)
_orig_spec = namespace['specificity']
namespace['specificity'] = lambda sel: _orig_spec(re.sub(r':where\([^()]*\)', '', sel))
parse_css, Cascade = namespace['parse_css'], namespace['Cascade']
color, contrast = namespace['color'], namespace['contrast']
Structure = namespace['Structure']
rules = parse_css(css + '\n' + (ROOT / 'src/body.css').read_text(encoding='utf-8'))
old_rules = parse_css(css)
assert rules[:len(old_rules)] == old_rules, 'Existing CSS declarations must remain exact'
card_selectors = {
    '#blog', '#notes', '#recent',
    ':root[data-theme="dark"] #blog', ':root[data-theme="dark"] #notes',
    ':root[data-theme="dark"] #recent',
    '#recent > .plain-list > li', '#blog > .plain-list > li', '#notes > .plain-list > li',
    '#recent > .plain-list > li + li', '#blog > .plain-list > li + li', '#notes > .plain-list > li + li',
}
footer_link_selectors = {
    '.footer__links a', '.footer__links a:hover', ':root[data-theme="dark"] .footer__links a:hover',
}
source_selectors = {
    '.article-sources', '.article-sources a', '.article-sources a:hover',
    ':root[data-theme="dark"] .article-sources a:hover',
}
palette_selectors = {
    'a', ':root[data-theme="dark"] a', '.nav a', '.hero__meta .hero__link',
    '.featured-item__title a', '.plain-list a', '.btn',
    'a:is(:hover, :focus-visible)', '.nav a:is(:hover, :focus-visible)',
    '.hero__meta .hero__link:is(:hover, :focus-visible)',
    '.featured-item__title a:is(:hover, :focus-visible)',
    '.plain-list a:is(:hover, :focus-visible)', '.plain-list li:is(:hover, :focus-within) a',
    '.footer__links a:is(:hover, :focus-visible)', '.notes-list__date a',
    '.notes-list__date a:is(:hover, :focus-visible)', 'a:focus-visible', 'button:focus-visible',
    '.link-arrow', 'a.btn', 'a.btn:is(:hover, :focus-visible)', '.btn:is(:hover, :focus-visible)',
    '.btn--primary', 'a.btn--primary:is(:hover, :focus-visible)', '.btn--primary::after',
    ':root[data-theme="dark"] .btn--primary',
    ':root[data-theme="dark"] a.btn--primary:is(:hover, :focus-visible)',
    ':root[data-theme="dark"] .btn--primary::after',
    '.tag-list', '.tag', ':root[data-theme="dark"] .tag', '.title-row', '.title-row h1',
    '.marker', '.marker__text', '.marker__stroke', '.stamp', '.wavy-rule',
    '.wavy-rule path', ':root[data-theme="dark"] .wavy-rule path',
}
avatar_selectors = {
    '.nav__brand', '.nav__avatar', '.hero', '.hero__avatar', '.hero__copy',
    '.nav__avatar, .hero__avatar', '.hero__avatar, .hero__copy',
}
for selector, _, _ in rules[len(old_rules):]:
    assert selector in card_selectors | footer_link_selectors | source_selectors | palette_selectors | avatar_selectors or any(scope in selector for scope in ('.article-body', '.page-intro', '.article-meta', '.listing-link', '.listing-meta', '.listing-layout', '.listing-main', '.demo-warning', '.article-source', '.return-link', '.list-row', '.nav__brand', '.nav__avatar', '.hero__avatar', '.hero__copy', '.card-grid', '.friend-card', '.lab-card', '.project-card', '.projects-subhead', '.icon-circle-btn', '.post-card', '.tags-sidebar', '.tag-filter-btn', '.thoughts-list', '.thought-card', '.exchange-card', '.exchange-list', '.exchange-inline', '.article-toc', '.article-layout', '.article-main', '.article-summary', '.article-sources-fold', '.back-pill', '.page-block', '.sr-only', '.code-copy', '.img-lightbox', '.edu-list', '.edu-card', '.skills-list', '.skills-group', '.skill-chip')), 'New CSS must be scoped to added content, cards or the approved palette selectors'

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
    html = file.read_text(encoding='utf-8')
    soup = BeautifulSoup(html, 'html.parser')
    parser = Structure()
    parser.feed(html)
    assert not parser.errors and not parser.stack, f'HTML nesting error in {route}: {parser.errors or parser.stack}'
    ids = [node['id'] for node in soup.select('[id]')]
    assert len(ids) == len(set(ids)), 'Duplicate HTML id: ' + route
    page_scripts = re.findall(r'<script\b.*?</script>', html, re.S)
    assert page_scripts[-len(blocks):] == blocks, 'Script bytes changed in ' + route
    for extra_block in page_scripts[:-len(blocks)]:
        extra_body = extra_block.split('>', 1)[1].rsplit('</script>', 1)[0]
        extra_check = subprocess.run(['node', '--check', '-'], input=extra_body, text=True, capture_output=True)
        assert extra_check.returncode == 0, extra_check.stderr
    assert soup.select_one('base')['href'] == '/', 'Original relative scene asset paths need a root base'
    assert [node.get_text() for node in soup.select('.nav__links a')] == ['Blog', 'Notes', '随想', 'Projects', 'Lab', 'Friends', 'About']
    detail = soup.select_one('.article-body') is not None
    example = detail and '示例日期' in soup.select_one('.article-meta').get_text()
    demo = soup.select_one('.demo-warning') is not None
    reading_demo = demo and example and route == '/blog/example-reading/'
    assert len(soup.select('.stamp')) == int(demo and example), 'Stamp must be limited to demo example details: ' + route
    for stamp in soup.select('.stamp'):
        assert stamp.get_text() == '新' and stamp.get('aria-hidden') == 'true'
        assert stamp.parent == soup.select_one('.title-row') and stamp.find_previous_sibling('h1')
    assert len(soup.select('.marker')) == int(reading_demo), 'Marker must be limited to the reading demo H1: ' + route
    assert len(soup.select('.wavy-rule')) == int(reading_demo), 'Wave must be limited to the reading demo: ' + route
    if reading_demo:
        marker = soup.select_one('h1#content-title > .marker')
        assert marker and marker.select_one('.marker__text').get_text() == '静态阅读'
        for svg in (marker.select_one('svg.marker__stroke'), soup.select_one('svg.wavy-rule')):
            assert svg.get('aria-hidden') == 'true' and svg.get('focusable') == 'false'
            assert svg.get('preserveaspectratio') == 'none'
        wave = soup.select_one('.wavy-rule')
        assert wave.find_previous_sibling().name == 'blockquote'
        assert wave.find_next_sibling().name in ('h2', 'h3', 'h4', 'h5', 'h6')
        assert marker.select_one('path')['stroke'] == '#E8A94B'
        assert wave.select_one('path')['stroke'] == '#2B2F36' and wave.select_one('path')['opacity'] == '0.32'
    assert not soup.select('.tag:not(.page-intro .tag)'), 'Tag capsules belong only in detail headers'
    if detail:
        assert not soup.select('.article-meta .tag') and ' / ' not in soup.select_one('.article-meta').get_text()
        assert re.search(r'\d{4}-\d{2}-\d{2}(?:\s*·\s*约\s*\d+\s*分钟（[\d,]+\s*字）)?$', soup.select_one('.article-meta').get_text().strip()), 'Meta must end with the updated date (and optional reading time), without repeated tags'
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

sitemap_root = ET.parse(OUT / 'sitemap.xml').getroot()
origin = None
for node in sitemap_root:
    for loc in node:
        parsed = urlsplit(loc.text)
        cur_origin = f'{parsed.scheme}://{parsed.netloc}'
        if origin is None:
            origin = cur_origin
        assert cur_origin == origin and parsed.path in pages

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
                if selector == '.notes-list__summary':
                    # Summaries now live inside the shared list-row card.
                    ignore = {'--entry-surface', '--link-ink', '--link-highlight', 'display', 'grid-area', 'grid-column', 'margin-top'}
                    before = {k: v for k, v in before.items() if k not in ignore}
                    after = {k: v for k, v in after.items() if k not in ignore}
                if selector == '#projects .plain-list > li':
                    # The accepted list has three cards; fixtures may have one.
                    # Compare actual card geometry/surface declarations, excluding
                    # positional longhands superseded by the preserved border/padding.
                    properties = ('padding', 'border', 'border-radius', 'background-color',
                                  'display', 'grid-template-columns', 'gap', 'align-items', 'color')
                    before = {key: before.get(key) for key in properties}
                    after = {key: after.get(key) for key in properties}
                if selector in ('.nav__brand', '.hero__link', '.hero__primary'):
                    # Only the requested link/button palette may differ here.
                    # Exact replacement values and states are checked below.
                    changed = {'--link-ink', '--link-highlight', 'color', 'text-decoration', 'transition',
                               'background-repeat', 'background-position', 'background-size'}
                    if selector == '.hero__primary':
                        changed |= {'background-color', 'background-image', 'border-color'}
                    if selector == '.nav__brand':
                        # Local nav avatar sits beside the name with a 10px gap.
                        changed |= {'display', 'align-items', 'gap'}
                    before = {k: v for k, v in before.items() if k not in changed}
                    after = {k: v for k, v in after.items() if k not in changed}
                if selector == '.hero':
                    # Homepage portrait uses the label column; typography stays in the content column.
                    layout = {'display', 'grid-template-columns', 'align-items', 'padding-left', 'padding'}
                    before = {k: v for k, v in before.items() if k not in layout}
                    after = {k: v for k, v in after.items() if k not in layout}
                # List-row tokens may inherit onto preserved notes markup.
                row_keys = {'--row-wash', '--row-title-hover'}
                before = {k: v for k, v in before.items() if k not in row_keys}
                after = {k: v for k, v in after.items() if k not in row_keys}
                assert before == after, f'Visual-critical style changed: {theme}/{width} {selector}'
                preserved += 1

measurements = []
def measure(theme, route, label, foreground, background):
    ratio = contrast(color(foreground), background)
    assert ratio >= 4.5, f'Contrast {theme} {route} {label}: {ratio:.3f}:1 < 4.5:1'
    measurements.append((theme, route, label, foreground, namespace['hex_color'](background), ratio))

# A small selector matrix also exercises states absent from the empty production
# build (including legacy hover-only blue selectors and optional date links).
palette_html = '''<html><body>
<a id="plain">正文链接</a><nav class="nav"><a id="nav">导航</a></nav>
<div class="hero__meta"><a id="hero" class="hero__link">简介</a>
<a id="primary" class="btn btn--primary hero__primary">阅读</a></div>
<h3 class="featured-item__title"><a id="featured">文章</a></h3>
<ul class="plain-list"><li id="row"><a id="list">列表</a></li></ul>
<p class="listing-link"><a id="listing">全部文章</a></p>
<div class="page-intro"><a id="intro">返回</a>
<p class="article-meta"><a id="date">日期</a></p>
<p class="article-sources"><a id="sources">来源</a></p>
<ul class="tag-list"><li><span class="tag">阅读</span></li></ul></div>
<time class="notes-list__date"><a id="note-date">日期</a></time>
<div class="article-body"><p><a id="body">正文</a></p>
<blockquote id="sticky"><p>提示：<a id="quote">引用链接</a></p></blockquote></div>
<p class="article-source"><a id="source">公开来源</a></p>
<p class="return-link"><a id="return">返回首页</a></p>
<ul class="footer__links"><li><a id="footer">RSS</a></li></ul>
<span class="stamp">新</span>
<section id="recent"><ul class="plain-list"><li><a class="list-row" id="joye-row" href="#recent"><time class="list-row__date notes-list__date">2026年9月14日</time><span class="list-row__title" id="joye-title">标题</span><span class="list-row__arrow" id="joye-arrow"></span></a></li></ul></section>
</body></html>'''
secondary_ids = {'date', 'note-date', 'sources', 'footer'}
for theme in ('light', 'dark'):
    base = Cascade(palette_html, rules, theme)
    ink = '#2B2F36' if theme == 'light' else '#DCE1E9'
    muted = '#58666F' if theme == 'light' else '#AFB7C6'
    text = '#25333B' if theme == 'light' else '#DCE1E9'
    highlight = 'rgba(232, 169, 75, .55)' if theme == 'light' else 'rgba(232, 169, 75, .32)'
    for link in base.soup.select('a'):
        selector = '#' + link['id']
        for state in (None, 'hover', 'focus-visible'):
            cascade = base if state is None else Cascade(palette_html, rules, theme, state=(selector, state))
            node = cascade.node(selector)
            values = {k: v[0] for k, v in cascade.computed[id(node)].items()}
            button = link['id'] == 'primary'
            row = 'list-row' in link.get('class', [])
            expected = ('#fff' if theme == 'light' else '#2B2F36') if button else (text if state else muted) if link['id'] in secondary_ids else text if row else ink
            assert color(values['color']) == color(expected), f'Ink/muted link color: {theme}/{selector}/{state}'
            assert values['color'].lower() not in ('#3b5bdb', '#91aaff', '#2f4ac0', '#b1c2ff')
            if link['id'] in ('body', 'quote'):
                assert values['text-decoration'] == 'underline'
            else:
                assert values['text-decoration'] == 'none'
            if row:
                assert 'color 200ms ease' in values['transition']
            else:
                assert 'color 150ms ease' in values['transition']
            if state == 'focus-visible':
                assert values['outline'] == '3px solid ' + base.prop(base.node('body'), 'color')[0], 'Keep the keyboard focus ring'
            if button:
                bg = ('#111111' if state else '#2B2F36') if theme == 'light' else ('#F1F3F6' if state else '#DCE1E9')
                assert values['background-color'] == bg and values['border-color'] == bg
                assert values['background-image'] == 'none', 'Buttons must not get marker backgrounds'
            elif row or link['id'] in ('nav', 'hero', 'footer', 'listing'):
                assert values.get('background-image', 'none') == 'none', 'List rows, top nav, hero, footer and listing pill links must not get highlighter washes'
            elif state:
                assert values['background-image'] == f'linear-gradient(transparent 55%, {highlight} 55%)'
                assert (values['background-repeat'], values['background-position'], values['background-size']) == ('no-repeat', '0 0', '100% 100%')
                bg = namespace['composite'](color(highlight), cascade.background(node))
                assert contrast(color(values['color']), bg) >= 4.5, 'Highlight must preserve text contrast'
    for pseudo in ('hover', 'focus-within'):
        row = Cascade(palette_html, rules, theme, state=('#row', pseudo))
        assert color(row.prop(row.node('#list'), 'color')[0]) == color(ink)
        assert row.prop(row.node('#list'), 'background-image')[0] == f'linear-gradient(transparent 55%, {highlight} 55%)'
    joye_rest = base.node('#joye-row')
    assert color(base.prop(joye_rest, 'background-color')[0]) == color('#F7F6F3' if theme == 'light' else '#1C1E23')
    assert base.prop(joye_rest, 'border-radius')[0] == '14px'
    assert base.prop(joye_rest, 'background-image')[0] == 'none'
    joye = Cascade(palette_html, rules, theme, state=('#joye-row', 'hover'))
    joye_row = joye.node('#joye-row')
    wash = '#EFECE6' if theme == 'light' else '#252830'
    title_hover = '#4A6B80' if theme == 'light' else '#8FA8B8'
    assert color(joye.prop(joye_row, 'background-color')[0]) == color(wash)
    assert joye.prop(joye_row, 'background-image')[0] == 'none'
    assert 'linear-gradient' not in joye.prop(joye_row, 'background-image')[0]
    assert color(joye.prop(joye.node('#joye-title'), 'color')[0]) == color(title_hover)
    assert color(joye.prop(joye.node('#joye-arrow'), 'color')[0]) == color(title_hover)
    assert color(joye.prop(joye.node('.list-row__date'), 'color')[0]) == color(muted)
    assert joye.prop(joye.node('#joye-title'), 'text-decoration')[0] == 'none'
    measure(theme, '/palette', 'list-row title hover', joye.prop(joye.node('#joye-title'), 'color')[0], joye.background(joye_row))
    measure(theme, '/palette', 'list-row date hover', joye.prop(joye.node('.list-row__date'), 'color')[0], joye.background(joye_row))
    tag = base.node('.tag')
    tag_values = {k: v[0] for k, v in base.computed[id(tag)].items()}
    for prop, value in {'display': 'inline-flex', 'align-items': 'center', 'min-height': '22px',
                        'padding': '0 9px', 'border': '0', 'border-radius': '6px',
                        'font-size': '12px', 'font-weight': '500'}.items():
        assert tag_values[prop] == value, 'Tag sample mismatch: ' + prop
    assert tag_values['background-color'] == ('#E6E3DC' if theme == 'light' else '#32353B')
    assert tag_values['color'] == ('#5A6168' if theme == 'light' else '#C8CDD5')
    sticky = base.node('#sticky')
    assert base.prop(sticky, 'background-color')[0] == ('#FFF1C9' if theme == 'light' else '#3A3020')
    assert base.prop(sticky, 'color')[0] == ('#2B2F36' if theme == 'light' else '#F3E6C8')
    expected_border = '2px solid rgba(43, 47, 54, .85)' if theme == 'light' else '2px solid rgba(220, 225, 233, .75)'
    assert base.prop(sticky, 'border')[0] == expected_border
    assert base.prop(sticky, 'border-radius')[0] == '255px 15px 225px 15px / 15px 225px 15px 255px'
    shadow = 'rgba(43, 47, 54, .18)' if theme == 'light' else 'rgba(220, 225, 233, .14)'
    assert base.prop(sticky, 'box-shadow')[0] == '3px 3px 0 ' + shadow
    assert base.prop(sticky, 'transform')[0] == 'rotate(-0.6deg)'
    stamp = base.node('.stamp')
    expected_stamp = '#D0574B' if theme == 'light' else '#e08278'
    assert base.prop(stamp, 'color')[0] == expected_stamp and base.prop(stamp, 'transform')[0] == 'rotate(-12deg)'
    # The inherited checker deliberately excludes reduced-motion media. Enable
    # only that exact query here, retaining all original cascade ordering.
    reduced_rules = [(s, d, tuple(q for q in m if q != '(prefers-reduced-motion: reduce)')) for s, d, m in rules]
    reduced = Cascade(palette_html, reduced_rules, theme, state=('#primary', 'hover'))
    for selector in ('#sticky', '.stamp', '#primary'):
        assert reduced.prop(reduced.node(selector), 'transform')[0] == 'none', 'Reduced motion must remove rotations/translation'
    for selector in ('#sticky', '.stamp'):
        assert reduced.prop(reduced.node(selector), 'animation')[0] == 'none'
        assert reduced.prop(reduced.node(selector), 'transition')[0] == 'none'
    shadow_rule = [d for s, d, m in rules if s == '.btn--primary::after' and not m][-1]
    shadow_token = base.prop(base.node('body'), '--btn-primary-shadow')[0]
    resolved_shadow = shadow_rule['box-shadow'].replace('var(--btn-primary-shadow)', shadow_token)
    assert resolved_shadow == ('0 8px 20px rgba(43, 47, 54, .20)' if theme == 'light' else '0 8px 20px rgba(220, 225, 233, .14)')
# Keep brand blue confined to the preserved small navigation marker.
assert [d for s, d, m in rules if s == '.nav__links a::after' and not m][-1]['background'] == 'var(--accent)'

for route, (_, html, soup, _) in pages.items():
    for theme in ('light', 'dark'):
        cascade = Cascade(html, rules, theme)
        secondary = {id(node) for node in cascade.soup.select('.article-sources a, .footer__links a, .article-meta a, .notes-list__date a')}
        body_links = {id(node) for node in cascade.soup.select('.article-body a')}
        for node in cascade.soup.select('a'):
            classes = node.get('class', [])
            if 'btn--primary' in classes:
                expected = '#fff' if theme == 'light' else '#2B2F36'
            elif id(node) in secondary:
                expected = '#58666F' if theme == 'light' else '#AFB7C6'
            elif 'list-row' in classes:
                expected = '#25333B' if theme == 'light' else '#DCE1E9'
            else:
                expected = '#2B2F36' if theme == 'light' else '#DCE1E9'
            assert color(cascade.prop(node, 'color')[0]) == color(expected), 'Rendered link palette: ' + route
            assert cascade.prop(node, 'text-decoration')[0] == ('underline' if id(node) in body_links else 'none')
        # Check every direct text-bearing element on real rendered reading surfaces.
        checked = set()
        for node in cascade.soup.select('.article-body, .article-body *, .demo-warning, .article-meta, .article-meta *, .tag, .article-sources, .article-sources a, .btn--primary'):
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
        for selector in ('.article-body a', '.article-body blockquote a', '.article-sources a', '.btn--primary'):
            if cascade.soup.select_one(selector):
                for state in ('hover', 'focus-visible'):
                    hover = Cascade(html, rules, theme, state=(selector, state))
                    node = hover.node(selector)
                    fg, bg = hover.prop(node, 'color')[0], hover.background(node)
                    measure(theme, route, selector + ':' + state, fg, bg)
                    image = hover.computed[id(node)].get('background-image', ('none', ''))[0]
                    if image != 'none':
                        bg = namespace['composite'](color(hover.prop(node, '--link-highlight')[0]), bg)
                        measure(theme, route, selector + ':' + state + ' highlight', fg, bg)
        if cascade.soup.select_one('.list-row'):
            hover = Cascade(html, rules, theme, state=('.list-row', 'hover'))
            row = hover.node('.list-row')
            title = hover.node('.list-row__title')
            date = hover.node('.list-row__date')
            bg = hover.background(row)
            measure(theme, route, '.list-row:hover title', hover.prop(title, 'color')[0], bg)
            measure(theme, route, '.list-row:hover date', hover.prop(date, 'color')[0], bg)
            assert hover.prop(row, 'background-image')[0] == 'none'
            assert hover.prop(title, 'text-decoration')[0] == 'none'

if '--report' in sys.argv:
    report = ['离线阅读面对比度检查（WCAG 2.x 相对亮度，门槛 4.5:1）',
              '命令：npm test；取用实际输出 DOM、CSS 层叠与透明色合成；无构建时间戳。',
              '涵盖正文、标题、链接 hover/focus 及荧光笔底、便利贴、标签、主按钮、代码、表格、日期、来源与 demo 提醒。',
              'theme | route | element | foreground | background | contrast']
    report += [f'{theme} | {route} | {label} | {fg} | {bg} | {ratio:.3f}:1'
               for theme, route, label, fg, bg, ratio in measurements]
    for theme in ('light', 'dark'):
        minimum = min(row[-1] for row in measurements if row[0] == theme)
        report.append(f'PASS {theme} minimum = {minimum:.3f}:1 >= 4.5:1')
    report += [f'PASS {preserved} accepted visual-critical style comparisons across two themes / 1440, 375, 320px.',
               'PASS original CSS and all inline JS/scene JSON bytes preserved.',
               'PASS ink/muted links and marker states, exact tags/sticky-note palette, demo-only decorations, reduced-motion transforms.',
               '限制：沿用原检查器的有限 CSS 层叠模型，非浏览器；未验证绘制、动画中间帧或实际操作观感。',
               '原 design-check.py 与历史结果保留；其目录外备份查询未执行。']
    (ROOT / 'tests/contrast-results.txt').write_text('\n'.join(report) + '\n')
print(f'PASS local design/link checks: {len(pages)} pages, {links} internal links/assets, {preserved} preserved styles, {len(measurements)} AA contrast samples')
