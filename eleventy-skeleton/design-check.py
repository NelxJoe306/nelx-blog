#!/usr/bin/env python3
"""离线、可重复的文件/配色检查；不执行浏览器渲染，不安装依赖。"""
from pathlib import Path
from html.parser import HTMLParser
import hashlib
import json
import re
import subprocess
import sys
from bs4 import BeautifulSoup, Comment

HERE = Path(__file__).resolve().parent
BACKUP = Path('/workspace/blog-brief/design-backup-path.txt').read_text().strip()
BACKUP = Path(BACKUP)
OUT = HERE / 'design-check-results.txt'
lines, failures, warnings = [], [], []


def log(message):
    lines.append(message)


def check(condition, message):
    log(('PASS ' if condition else 'FAIL ') + message)
    if not condition:
        failures.append(message)


def split_top(text, delimiter=','):
    result, start, depth, quote = [], 0, 0, None
    for i, char in enumerate(text):
        if quote:
            if char == quote and (i == 0 or text[i - 1] != '\\'):
                quote = None
        elif char in "\"'":
            quote = char
        elif char in '([':
            depth += 1
        elif char in ')]':
            depth -= 1
            assert depth >= 0, 'unbalanced CSS value'
        elif char == delimiter and depth == 0:
            result.append(text[start:i].strip())
            start = i + 1
    assert not quote and depth == 0, 'unbalanced CSS value'
    result.append(text[start:].strip())
    return result


def parse_css(source):
    """有意有限的检查器：注释、引号、括号、规则块、声明和媒体规则。"""
    source = re.sub(r'/\*.*?\*/', '', source, flags=re.S)
    assert '/*' not in source and '*/' not in source
    rules = []

    def blocks(text, media=()):
        pos = 0
        while text[pos:].strip():
            opening = text.find('{', pos)
            assert opening >= 0, 'CSS rule missing block'
            selector = text[pos:opening].strip()
            assert selector and '}' not in selector
            depth, quote, i = 1, None, opening + 1
            while i < len(text) and depth:
                char = text[i]
                if quote:
                    if char == quote and text[i - 1] != '\\':
                        quote = None
                elif char in "\"'":
                    quote = char
                elif char == '{':
                    depth += 1
                elif char == '}':
                    depth -= 1
                i += 1
            assert depth == 0 and not quote, 'CSS block not closed'
            body = text[opening + 1:i - 1]
            if selector.startswith('@media '):
                blocks(body, media + (selector[7:],))
            else:
                assert not selector.startswith('@'), 'unsupported at-rule'
                decl = {}
                for item in split_top(body, ';'):
                    if not item:
                        continue
                    assert ':' in item, 'CSS declaration missing colon'
                    name, value = item.split(':', 1)
                    name, value = name.strip(), value.strip()
                    assert re.fullmatch(r'(?:--)?[-a-zA-Z]+', name) and value
                    assert '{' not in value and '}' not in value
                    split_top(value)
                    decl[name] = value
                for part in split_top(selector):
                    rules.append((part, decl, media))
            pos = i

    blocks(source)
    return rules


def specificity(selector):
    # :is/:not use the highest argument specificity, not the sum.
    extra = (0, 0, 0)
    while match := re.search(r':(?:is|not)\(([^()]*)\)', selector):
        score = max(specificity(s) for s in split_top(match[1]))
        extra = tuple(a + b for a, b in zip(extra, score))
        selector = selector[:match.start()] + selector[match.end():]
    attrs = re.findall(r'\[[^]]+\]', selector)
    selector = re.sub(r'\[[^]]+\]', '', selector)
    ids = len(re.findall(r'#[\w-]+', selector))
    classes = len(re.findall(r'\.[\w-]+|:(?!:)[\w-]+', selector)) + len(attrs)
    selector = re.sub(r'#[\w-]+|\.[\w-]+|::?[\w-]+', '', selector)
    types = len(re.findall(r'(?<![\w-])[a-zA-Z][\w-]*', selector))
    return (extra[0] + ids, extra[1] + classes, extra[2] + types)


def active(media, width):
    for query in media:
        if 'prefers-reduced-motion' in query or 'forced-colors' in query:
            return False
        match = re.fullmatch(r'\(max-width:\s*(\d+)px\)', query)
        assert match, 'unsupported media query: ' + query
        if width > int(match[1]):
            return False
    return True


def resolve(value, variables):
    for _ in range(20):
        match = re.search(r'var\((--[\w-]+)\)', value)
        if not match:
            return value
        assert match[1] in variables, 'undefined variable ' + match[1]
        value = value[:match.start()] + variables[match[1]] + value[match.end():]
    raise AssertionError('CSS variable cycle')


class Cascade:
    """用实际选择器匹配 DOM；限定于本页的普通/hover/focus 和媒体规则。"""
    def __init__(self, html, rules, theme, width=1440, state=None):
        self.soup = BeautifulSoup(html, 'html.parser')
        self.soup.html['data-theme'] = theme
        if state:
            selector, pseudo = state
            node = self.soup.select_one(selector)
            node['data-check-' + pseudo] = ''
            if pseudo == 'focus-visible':
                for parent in [node, *node.parents]:
                    parent['data-check-focus-within'] = ''
        self.computed = {}
        winners = {}
        for order, (selector, decl, media) in enumerate(rules):
            if '::' in selector or not active(media, width):
                continue
            matching = re.sub(r':(hover|focus-visible|focus-within)',
                              r'[data-check-\1]', selector)
            for node in self.soup.select(matching):
                dest = winners.setdefault(id(node), {})
                for key, value in decl.items():
                    # The page uses only solid background shorthands on text surfaces.
                    key = 'background-color' if key == 'background' else key
                    rank = (specificity(selector), order)
                    if key not in dest or rank >= dest[key][0]:
                        dest[key] = (rank, value, selector)
        for node in self.soup.find_all(True):
            parent = self.computed.get(id(node.parent), {})
            values = {k: v for k, v in parent.items()
                      if k.startswith('--') or k in ('color', 'stroke')}
            for key, (_, value, selector) in winners.get(id(node), {}).items():
                values[key] = (value, selector)
            variables = {k: v[0] for k, v in values.items() if k.startswith('--')}
            self.computed[id(node)] = {
                k: (resolve(v, variables), s) for k, (v, s) in values.items()}

    def node(self, selector):
        node = self.soup.select_one(selector)
        assert node is not None, selector
        return node

    def prop(self, node, key):
        return self.computed[id(node)][key]

    def background(self, node, backdrop=(1, 1, 1, 1)):
        if not getattr(node, 'name', None) or node.name == '[document]':
            return backdrop
        below = self.background(node.parent, backdrop)
        value = self.computed[id(node)].get('background-color', ('transparent', ''))[0]
        return composite(color(value), below)


def color(value):
    value = value.strip().lower()
    if value == 'transparent':
        return (0, 0, 0, 0)
    if value.startswith('#'):
        digits = value[1:]
        if len(digits) in (3, 4):
            digits = ''.join(c * 2 for c in digits)
        assert len(digits) in (6, 8), value
        result = tuple(int(digits[i:i + 2], 16) / 255 for i in range(0, len(digits), 2))
        return result if len(result) == 4 else (*result, 1)
    match = re.fullmatch(r'rgba?\(([^)]+)\)', value)
    assert match, 'unsupported color: ' + value
    parts = [float(x.strip()) for x in match[1].split(',')]
    return (*[p / 255 for p in parts[:3]], parts[3] if len(parts) == 4 else 1)


def composite(fg, bg):
    alpha = fg[3] + bg[3] * (1 - fg[3])
    return tuple((fg[i] * fg[3] + bg[i] * bg[3] * (1 - fg[3])) / alpha
                 for i in range(3)) + (alpha,)


def hex_color(value):
    return '#' + ''.join(f'{int(v * 255 + .5):02X}' for v in value[:3])


def luminance(value):
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
              for v in value[:3]]
    return sum(v * w for v, w in zip(linear, (.2126, .7152, .0722)))


def contrast(fg, bg):
    # Composite any foreground alpha before WCAG relative luminance.
    fg = composite(fg, bg)
    a, b = sorted((luminance(fg), luminance(bg)))
    return (b + .05) / (a + .05)


def sample(cascade, selector, prop='color', label=None, background=None, threshold=4.5,
           existing_baseline=None):
    node = cascade.node(selector)
    raw, owner = cascade.prop(node, prop)
    if raw == 'currentColor':
        raw = cascade.prop(node, 'color')[0]
    if prop == 'outline':
        raw = raw.split()[-1]
    fg = color(raw)
    bg = background if background is not None else cascade.background(node)
    ratio = contrast(fg, bg)
    message = (f'{label or selector}: {prop}={raw} → {hex_color(composite(fg, bg))}; '
               f'背景={hex_color(bg)}; {ratio:.3f}:1 '
               f'{"≥" if ratio >= threshold else "<"} {threshold}:1; '
               f'选择器 {selector}; 来源 {owner}')
    if ratio < threshold and existing_baseline is not None:
        assert abs(ratio - existing_baseline) < 1e-12, 'unexpected baseline regression'
        warnings.append(message)
        log('WARN ' + message + f'；备份同值 {existing_baseline:.3f}:1，遵照浅色保留要求未修改')
    else:
        check(ratio >= threshold, message)
    return ratio


class Structure(HTMLParser):
    VOID = set('area base br col embed hr img input link meta param source track wbr'.split())

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack, self.errors = [], []

    def handle_starttag(self, tag, attrs):
        if tag not in self.VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        pass

    def handle_endtag(self, tag):
        if not self.stack or self.stack[-1] != tag:
            self.errors.append('unexpected </' + tag + '>')
        else:
            self.stack.pop()


def visible(soup):
    soup = BeautifulSoup(str(soup), 'html.parser')
    for node in soup.select('head, script, style, svg, [aria-hidden="true"]'):
        node.decompose()
    return ' '.join(' '.join(str(t).split()) for t in soup.body.strings
                    if not isinstance(t, Comment) and str(t).strip())


def main():
    html = (HERE / 'index.html').read_text()
    css = (HERE / 'styles.css').read_text()
    old_html = (BACKUP / 'index.html').read_text()
    old_css = (BACKUP / 'styles.css').read_text()
    soup, old = (BeautifulSoup(s, 'html.parser') for s in (html, old_html))
    log('设计检查（离线、无浏览器、无网络）')
    log('重跑：python3 design-check.py')
    log('备份：' + str(BACKUP))
    for name in ('index.html', 'styles.css'):
        log(name + ' SHA256=' + hashlib.sha256((HERE / name).read_bytes()).hexdigest())
    check(visible(soup) == visible(old), '可见正文一致（排除脚本、样式、装饰 SVG、aria-hidden 分隔点）')
    hrefs = [a.get('href') for a in soup.select('a')]
    check(hrefs == [a.get('href') for a in old.select('a')], f'原始锚点 href 顺序及值完全一致，共 {len(hrefs)} 个')
    log('href 列表=' + json.dumps(hrefs, ensure_ascii=False))
    check([(n.name, n.get('id')) for n in soup.select('header, nav, main, section, footer')]
          == [(n.name, n.get('id')) for n in old.select('header, nav, main, section, footer')],
          '页面分区结构和顺序一致')
    check([str(s) for s in soup.select('script')] == [str(s) for s in old.select('script')],
          '所有原始 JS 与场景 JSON 逐字一致（导航、视差、主题、减少动态逻辑）')
    parser = Structure()
    parser.feed(html)
    check(not parser.errors and parser.stack in ([], ['html']),
          'HTML 基本标签嵌套/闭合检查（允许 HTML 标准可省略的末尾 </html>）：'
          + str(parser.errors or parser.stack))
    ids = [n['id'] for n in soup.select('[id]')]
    check(len(ids) == len(set(ids)), 'HTML id 唯一')
    check(all(h == '#' or not h.startswith('#') or h[1:] in ids for h in hrefs),
          '页面内锚点目标存在')
    for number, script in enumerate(soup.select('script'), 1):
        code = script.string or script.get_text()
        if script.get('type') == 'application/json':
            config = json.loads(code)
            check(all((HERE / item['file']).is_file() for item in config['layers']),
                  '场景 JSON 有效，所有分层图片存在')
        else:
            result = subprocess.run(['node', '--check', '-'], input=code,
                                    capture_output=True, text=True)
            check(result.returncode == 0, f'内联 JS #{number}：node --check 通过 ' + result.stderr.strip())
    rules, old_rules = parse_css(css), parse_css(old_css)
    check(bool(rules), f'CSS 基本语法检查：{len(rules)} 个展开选择器；非完整 CSS 标准验证器')
    for selector, decl, media in rules:
        for value in decl.values():
            for target in re.findall(r'url\([\'\"]?([^\)\'\"]+)', value):
                check((HERE / target).is_file(), 'CSS 本地资源存在：' + target)
    # Enforce minimal scope: only dark rules and hero rules may differ.
    def protected_rules(items):
        return [(s, d, m) for s, d, m in items
                if '[data-theme="dark"]' not in s and not s.startswith('.hero__')]
    check(protected_rules(rules) == protected_rules(old_rules),
          '除深色专用规则和 Hero 规则外，CSS 规则逐项一致；浅色变量、Notes、卡片、hover、focus、reduced-motion 保留')
    check(all('aria-hidden' in n.attrs and n['aria-hidden'] == 'true'
              and n.get('focusable') == 'false' for n in soup.select('.hero__link svg'))
          and len(soup.select('.hero__link svg')) == 2,
          'Hero GitHub/RSS 各有装饰 inline SVG，aria-hidden=true、focusable=false')
    check(not soup.select('.hero__meta span') and
          soup.select_one('.hero__primary').get_text() == '读笔记', 'Hero 分隔点已去除，主链接文案保留')

    for theme in ('light', 'dark'):
        for width in (1440, 375):
            log(f'\n配色 {theme} / {width}px（实际 CSS 层叠、变量解析；透明色先合成）')
            c = Cascade(html, rules, theme, width)
            for selector in ('body', '.hero__name', '.hero__tagline', '.section > h2',
                             '.featured-item__desc', '.plain-list__meta', '.notes-list__date',
                             '.notes-list__summary', '.timeline__org', '.timeline__role',
                             '.timeline__item ul', '#projects .plain-list__meta', '.footer',
                             '.hero__link', '.plain-list a', '#projects .plain-list a',
                             '.featured-item__title a', '.footer__links a', '.theme-toggle'):
                sample(c, selector)
            for selector in ('.link-arrow', '#projects .link-arrow'):
                sample(c, selector, 'stroke')
            page = c.background(c.node('body'))
            card = c.background(c.node('#projects .plain-list > li'))
            log(f'页面 {hex_color(page)}；卡片 {hex_color(card)}；'
                f'卡片边框 {c.prop(c.node("#projects .plain-list > li"), "border")[0]}')
            for selector in ('#projects .plain-list > li', '#experience .timeline__item'):
                check(c.prop(c.node(selector), 'border-radius')[0] == '18px', selector + ' 圆角 18px')
            for selector in ('.hero__primary', '.featured-item .btn--primary', '.featured-item .btn:not(.btn--primary)'):
                sample(c, selector, label=selector + ' normal')
                hover = Cascade(html, rules, theme, width, (selector, 'hover'))
                sample(hover, selector, label=selector + ' hover')
            hero_hover = Cascade(html, rules, theme, width, ('.hero__link', 'hover'))
            sample(hero_hover, '.hero__link', label='Hero 次链接 hover 蓝色')
            for selector in ('.hero__link', '.hero__primary'):
                check(c.prop(c.node(selector), 'text-decoration')[0] == 'none', selector + ' 无常驻下划线')
            # Explicitly exercise blue text on page and card at normal/hover.
            for selector, state_node in (('.footer__links a', '.footer__links a'),
                                         ('#projects .plain-list a', '#projects .plain-list li')):
                hover = Cascade(html, rules, theme, width, (state_node, 'hover'))
                sample(hover, selector, label='蓝色文字 hover ' + selector)
            for selector in ('.hero__primary', '.hero__link', '.plain-list a',
                             '#projects .plain-list a', '.theme-toggle'):
                focus = Cascade(html, rules, theme, width, (selector, 'focus-visible'))
                node = focus.node(selector)
                # Outline offset is 5px: compare the surrounding parent surface.
                sample(focus, selector, 'outline', label='focus 外环 ' + selector,
                       background=focus.background(node.parent), threshold=3)
                check(focus.prop(node, 'outline-offset')[0] == '5px', selector + ' focus offset=5px')
            # Glass over arbitrary imagery: verify endpoint extremes, not one assumed sky pixel.
            nav = c.node('.nav')
            raw_glass = c.prop(nav, 'background-color')[0]
            for backdrop_name, backdrop in (('黑', (0, 0, 0, 1)), ('白', (1, 1, 1, 1))):
                glass = composite(color(raw_glass), backdrop)
                sample(c, '.nav__links a', label=f'导航玻璃 {raw_glass} 合成于{backdrop_name}', background=glass)
                hover = Cascade(html, rules, theme, width, ('.nav__links a', 'hover'))
                baseline = None
                if theme == 'light':
                    before = Cascade(old_html, old_rules, theme, width, ('.nav__links a', 'hover'))
                    before_glass = composite(color(before.prop(before.node('.nav'), 'background-color')[0]), backdrop)
                    baseline = contrast(color(before.prop(before.node('.nav__links a'), 'color')[0]), before_glass)
                    check(before_glass == glass, '浅色导航透明背景与备份一致 / ' + backdrop_name)
                sample(hover, '.nav__links a', label=f'导航 hover / {backdrop_name}底',
                       background=glass, existing_baseline=baseline)
                focus = Cascade(html, rules, theme, width, ('.nav__links a', 'focus-visible'))
                sample(focus, '.nav__links a', 'outline', label=f'导航 focus / {backdrop_name}底',
                       background=glass, threshold=3)
                toggle_focus = Cascade(html, rules, theme, width, ('.theme-toggle', 'focus-visible'))
                sample(toggle_focus, '.theme-toggle', 'outline', label=f'主题按钮 focus / {backdrop_name}底',
                       background=glass, threshold=3)

    dark = Cascade(html, rules, 'dark')
    # Blue on both surfaces independent of whether the current DOM link is hovered.
    for token in ('--accent', '--accent-hover'):
        raw = dark.prop(dark.node('body'), token)[0]
        for selector in ('body', '#projects .plain-list > li'):
            bg = dark.background(dark.node(selector))
            ratio = contrast(color(raw), bg)
            check(ratio >= 4.5, f'深色 {token}={raw} / {selector}={hex_color(bg)}: {ratio:.3f}:1 ≥ 4.5:1')
    log('\n横幅：浅色原 14px 渐变不变；深色专用 24px，0 → 40%（55% 位置）→ 页面色。')
    check(any(s == ':root[data-theme="dark"] .banner::after' and d.get('height') == '24px'
              and d.get('background') == 'linear-gradient(to bottom, rgba(28, 30, 35, 0), rgba(28, 30, 35, .4) 55%, var(--page))'
              for s, d, _ in rules), '深色横幅过渡仅底部 24px、无整体遮罩')
    unchanged, changed = [], []
    for path in sorted(BACKUP.rglob('*')):
        if path.is_file():
            target = HERE / path.relative_to(BACKUP)
            (unchanged if target.is_file() and target.read_bytes() == path.read_bytes() else changed).append(str(path.relative_to(BACKUP)))
    check(set(changed) == {'index.html', 'styles.css'}, '与备份相比，原有文件仅 index.html / styles.css 改动')
    log('未改动的原有文件=' + json.dumps(unchanged, ensure_ascii=False))
    log('\n范围与限制：DOM/CSS 计算及 Node 语法检查，不执行布局、绘制、浏览器交互。')
    log('CSS 使用显式基本解析器和限定层叠计算，不是完整浏览器 CSS 引擎；不验证动画中间帧。')
    log('透明导航按黑/白背景合成；底图实际像素、玻璃模糊和屏幕观感未视觉验证。')
    log('常规 DOM 背景计算遇到图片使用既有 CSS fallback；导航另有黑/白背景的保守合成检查。')
    log('文字含日期、role、小箭头按 4.5:1；focus 环按非文本 3:1；边框不作为文字对比度要求。')
    log('既有 PNG 未作为本次验证证据，无新截图。')
    log('待 Dede 刷新核对：两主题 Hero 普通/hover/键盘 Tab focus、SVG 与换行；深色 Projects/Experience 表面和边框；')
    log('横幅底部草地纹理和主体未被过渡覆盖；整页层次、浅色 Notes 窄列表、窄屏布局；导航/视差/hover 与减少动态行为。')
    log(f'\n结果：{len(failures)} 项失败，{len(warnings)} 条既有浅色边界提醒（两个宽度各一次）。'
        + ('本次变更检查通过；既有提醒不表示满足 4.5:1。' if not failures else '需修复。'))


try:
    main()
except Exception as exc:
    failures.append(str(exc))
    log('ERROR ' + type(exc).__name__ + ': ' + str(exc))
    import traceback
    log(traceback.format_exc())
OUT.write_text('\n'.join(lines) + '\n')
print('\n'.join(lines))
sys.exit(1 if failures else 0)
