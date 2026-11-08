---
id: "fixture-fixture-older"
type: "blog"
title: "TEST FIXTURE ONLY: fixture-older & <safe>"
slug: "fixture-older"
summary: "TEST FIXTURE ONLY summary & <escaped>"
tags: ["fixture"]
lang: "en"
published_at: "2026-01-01"
updated_at: "2026-01-01"
status: "approved"
visibility: "public"
layout: INTERNAL_METADATA_CANARY
permalink: /INTERNAL_METADATA_CANARY/
eleventyComputed: {title: INTERNAL_METADATA_CANARY}
review_fields: INTERNAL_METADATA_CANARY
date_source: INTERNAL_METADATA_CANARY
reports: INTERNAL_METADATA_CANARY
source_path: /private/INTERNAL_METADATA_CANARY.md
---
TEST FIXTURE ONLY BODY_ORIGINAL_MARKER

## Heading

[Heading](#heading-1), [[fixture-note]], ![[fixture-project]].

<script>globalThis.INERT_HTML_MARKER = 1</script>

{{ 7 * 7 }} {% assign injected = "TEMPLATE_EXECUTED" %} {{ injected }}

{{ process.env }} {{ site.entries | dump }} {% include "missing-template" %}

`[[private-canary]]` and `![[private-canary]]`

```text
[[private-canary]]
![[missing-code-only]]
{{ template_inside_code }}
```

> Callout with a [link](/notes/).
> ## Callout heading
> `callout code`

| Column | Value |
| --- | --- |
| A | Body |
| B | Body |

`inline code`

```js
const test = 1;
```
