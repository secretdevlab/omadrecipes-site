# Blog authoring

Add a post by committing one Markdown file. The site build publishes it on the next deploy. If the post has its own picture, commit that image in the same commit.

Do not publish placeholder or invented articles. While `content/blog/` has no posts, the site still builds `/blog/`, `/blog/feed.xml`, and a short empty state, and the Blog link stays out of the header.

## Files

| Path | Purpose |
| --- | --- |
| `content/blog/<slug>.md` | The post. The file name must match `slug`. |
| `content/blog/images/<file>.jpg` or `.png` | Optional hero image and any pictures used in the body. |
| `content/blog/_template.md` | A starter you can copy. Files whose names start with `_` are not published. |

A hero is optional. You may use a channel food image already in `/images/`, such as `/images/garlic-butter-steak-egg-bowl.jpg`. Those pictures do not need a stock-photo credit. If you use a photo from somewhere else, put the credit in `heroCredit`.

## Front matter

```yaml
---
title: Post title
slug: post-slug
date: 2026-12-28
description: One or two sentences. This is the excerpt, meta description, and social card text.
category: Guides
tags:
  - omad
hero: /images/garlic-butter-steak-egg-bowl.jpg
heroAlt: What the picture shows.
youtube:
  - 29QNK96EZhA
recipes:
  - garlic-butter-steak-egg-bowl
tools:
  - name: Lodge 12-inch cast iron skillet
    url: https://www.amazon.com/dp/B0118W9HHU?tag=247deals0390-20
    note: Optional short note.
---
```

`category` must be one of: Recipes, Nutrition, Guides, Lifestyle, Ingredients.

`date` is `YYYY-MM-DD`. A post dated after the build's calendar day in America/Los_Angeles is left out of the site. Optional `time` is `HH:MM` on that date.

`youtube` is a list of 11-character video ids already used on a recipe page and listed in `public-videos.json`. Each one becomes a lazy `youtube-nocookie` embed.

`recipes` is a list of slugs already published under `recipes/`. Link the same slugs in the body with `[Recipe name](/recipes/<slug>/)`.

`tools` renders a "Kitchen tools" list. Each item needs `name` and `url`. Use a real Amazon ASIN and this associate tag:

`https://www.amazon.com/dp/ASIN?tag=247deals0390-20`

Never use `link.amazon` or `amzn.to`. Affiliate links open in a new tab with `rel="sponsored nofollow noopener"`.

`health_sources` is optional. If you cite a public source, each entry needs `title` and an `https` URL.

If the post has `tools`, `products`, or an Amazon link in the body, the page shows this line near the top: "This post contains affiliate links. As an Amazon Associate I earn from qualifying purchases."

The footer of every page already says "As an Amazon Associate I earn from qualifying purchases." and links to `/disclosure/`.

Every post ends with this line, added by the build. Do not type it yourself, and do not contradict it:

"General info, not medical advice; talk to your doctor."

## Body

Write Markdown after the closing `---`.

- `##` and `###` for headings
- blank lines between paragraphs
- `-` for lists and `1.` for numbered steps
- `**bold**` and `*italic*`
- `[label](/recipes/garlic-butter-steak-egg-bowl/)` and `[label](https://example.com/)`

The byline is always "OMAD Recipes".

Keep OMAD and fasting information general. Do not make medical claims or weight-loss promises, and do not invent a protein, fiber, or calorie number. When you mention nutrition, copy the "about" labels already on that recipe page. Those labels are estimates from USDA FoodData Central.

Do not mention other recipe sites, and do not write "our own recipe", "our recipe", "our version", or "house recipe". Do not describe the channel as faceless.

## What the build does

The Pages workflow reads every `content/blog/*.md` file except names that start with `_`, writes `/blog/` (12 posts per page, then `/blog/page/2/`), the post pages, category and tag lists, `/blog/feed.xml`, and the sitemap entries.
