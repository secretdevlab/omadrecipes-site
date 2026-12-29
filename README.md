# OMAD Recipes

Static recipe site for the [OMAD Recipes](https://www.youtube.com/channel/UCjW4w55hqRzbToKxjoIq5TQ) YouTube channel (@omadrecipes). Every public video can have a page with the ingredients, amounts, steps, times, temperatures, and a nutrition estimate, so a video description or Pinterest Pin can link to the full recipe.

A long video is a collection page plus one page for each recipe in it. The first import has two Shorts and no long videos.

Voiceovers, food images, and video clips on the channel are AI-generated. That is stated on the About page.

Protein, fiber, and calorie figures are a nutrition estimate from [USDA FoodData Central](https://fdc.nal.usda.gov/) for the amounts on the page. The site does not invent nutrition, and it does not promise weight loss or give medical advice. Every recipe page, blog post, the footer, and the About page say: General info, not medical advice; talk to your doctor.

Until a dedicated Google Analytics ID is added to `site.json`, the site does not load analytics.

## Build

Requires Node.js 20 or newer. There are no npm dependencies.

```bash
node scripts/build.mjs
node scripts/check.mjs
```

`npm run build` and `npm run check` do the same thing. The site is written to `_site/`.

`scripts/check.mjs` fails if a page drops a locked ingredient, amount, step, time, yield, or nutrition value; if JSON-LD does not match the recipe file; if a local link or image is broken; if a banned phrase appears; if a temperature is not Fahrenheit then Celsius; if an affiliate link is not `https://www.amazon.com/dp/<ASIN>?tag=247deals0390-20`; or if another channel's branding or tracking IDs remain.

Preview, including the GitHub Pages project path:

```bash
npm run preview
```

`npm run preview` serves the site at `http://127.0.0.1:4173/omadrecipes-site/` while `site.json` `url` is the project address.

## Blog

Articles live in `content/blog/` as one Markdown file each. The build publishes `/blog/`, the post, category, and tag pages, and `/blog/feed.xml`. See [BLOG_AUTHORING.md](BLOG_AUTHORING.md). While the blog is empty, the header hides the Blog link and `/blog/` shows an empty state. Do not publish placeholder posts.

## Add a recipe

Do not edit the HTML. Add one JSON file and its images. The next build picks the file up.

```bash
node scripts/new-recipe.mjs garlic-shrimp
```

`scripts/new-recipe.mjs` copies `recipes/_template.json` to `recipes/<slug>.json`, sets the slug, and sets the date. The slug is lowercase words separated by hyphens, and it must match the file name. Files whose names start with `_` are ignored.

Then:

1. Fill in the fields below. Use only the amounts, temperatures, times, yields, and nutrition you are publishing. Do not invent a calorie, protein, or fiber count, or a health claim.
2. Save the square dish image as `assets/images/<slug>.jpg`, the landscape social image as `assets/images/<slug>-social.jpg`, the clean vertical image as `assets/images/<slug>-vertical.jpg`, and the Pinterest thumbnail as `assets/images/<slug>-thumbnail.jpg`. Keep the whole dish in frame.
3. Leave `video.id` and `video.url` null until the upload exists. The page builds with no embed.
4. Add the public video to `public-videos.json`. Only currently public videos from channel `UCjW4w55hqRzbToKxjoIq5TQ` may be listed on the live site.
5. If the video contains more than one recipe, add one JSON file per recipe, give them the same `video` object, set `collection` to a shared slug, set `seriesOrder` to 1, 2, 3… in video order, and add `collections/<slug>.json` so its `recipes` array lists those slugs in the same order.
6. Run `node scripts/build.mjs` and `node scripts/check.mjs`.
7. Open a pull request. After it is merged to `main`, GitHub Actions publishes the site.

`scripts/seed-lock.mjs` records the amounts, steps, times, yields, and nutrition imported with the first recipes. The check fails if those files drift. A recipe you add later is not in that lock.

### Replace a video and keep the recipe URL

A Short or a long video keeps its current YouTube id until a replacement upload is live. Set `pendingReplacement` on the video object only while a current id is waiting to be swapped. The flag is not shown on the page. The recipe slug and `/recipes/<slug>/` URL stay the same.

```bash
node scripts/set-video.mjs garlic-butter-steak-egg-bowl VIDEO_ID
node scripts/set-video.mjs COLLECTION_SLUG VIDEO_ID --date 2026-12-29
```

Pass a recipe slug or a collection slug, and the 11-character YouTube id. A collection update writes the same id and URL on the collection and on every recipe in it. `--date` is optional and sets `uploadDate`. Edit `video.title` in the JSON if the new upload has a different title.

Then add the new id to `public-videos.json`, remove the old id if it is no longer public, rebuild, and check.

Images are named by slug, not by video id, so an id change does not require a new filename.

### Hide a video that is no longer public

Remove that video from `public-videos.json`. The next build leaves the recipe off the live site. Keep the JSON and images in the repository if you may restore the video later. Do not leave a private, unlisted, or deleted video on the allowlist.

### Daily sync

After launch, the planned routine is a daily sync of newly public videos from channel `UCjW4w55hqRzbToKxjoIq5TQ`, plus an optional daily blog post. Sync runs through cloud agents that prepare pull requests. Each sync should update `public-videos.json`, add recipe JSON and images for new public videos, hide videos that are no longer public, and leave existing recipe URLs unchanged.

### What must not go in a recipe file

- Source notes, work-folder paths, YouTube Studio links, or URLs of other recipe sites.
- A credit or link to another recipe author or blog.
- The phrases "our own recipe", "our recipe", "our version", and "house recipe".
- Gram weights in the ingredient list. Use US measurements and fractions such as `1/4`, `1/2`, `3/4`, and `1 1/2`.
- A calorie, protein, or fiber number that was not calculated for these amounts from USDA FoodData Central. The public wording is "about N g protein", "about N g fiber", and "about N calories".
- A promise of weight loss, or other medical advice.
- Temperatures written as Celsius first, or as a bare number. Write `165°F (74°C)`.

### Recipe file

| Field | Required | Notes |
| --- | --- | --- |
| `slug` | yes | Matches the file name. |
| `title` | yes | Recipe name. This is the H1 and the schema `name`. |
| `description` | yes | Short intro. Also the meta description and schema description. |
| `datePublished` | yes | `YYYY-MM-DD`. |
| `yield` | yes | Full yield, such as `1 large OMAD meal (serves 1)`. |
| `yieldLabel` | no | Short stat. Defaults to `yield`. |
| `yieldCount` | yes | Positive integer for schema. |
| `prepLabel`, `cookLabel` | no | Visible prep and cook text, such as `10 min`. |
| `prepTime`, `cookTime` | no | ISO 8601 durations. Set both or neither. |
| `totalTime` | yes | ISO 8601 duration, such as `PT30M`. |
| `totalLabel` | yes | Visible total. |
| `timeSummary` | yes | The timing sentence. |
| `temperatures` | no | Strings matching `165°F (74°C)`. Any temperature written in the steps, notes, or time summary must be listed here. |
| `tags` | yes | One or more names from `site.json`. |
| `cuisine` | no | Schema `recipeCuisine`, when the dish has one. |
| `category` | yes | Schema `recipeCategory`, such as `Main course`. |
| `keywords` | yes | Array of strings. Do not repeat `category` or `cuisine`. |
| `ingredients` | yes | Objects with `amount` (string, may be empty) and `item` (required). |
| `steps` | yes | Array of strings. Do not start a step with a number. |
| `notes` | no | Extra directions. |
| `nutrition` | no | `null` unless protein, fiber, and calorie figures were calculated for these amounts. |
| `video` | yes | `id` and `url` are null until the upload exists. Otherwise `id`, `title`, `url` (`https://www.youtube.com/watch?v=<id>`), `uploadDate`, optional `duration`, `type` (`short` or `long`), and `description`. |
| `collection` | no | Slug of a file in `collections/`. Required together with `seriesOrder`. |
| `seriesOrder` | no | 1-based position in that collection. |
| `image` | yes | `/images/<slug>.jpg`, the clean square dish image. |
| `imageAlt` | yes | What the picture shows. |
| `imageWidth`, `imageHeight` | no | Default 720×720 from `site.json`. |
| `socialImage` | no | Landscape Open Graph image. Defaults to `/images/<slug>-social.jpg`. |
| `tools` | no | Kitchen-tool affiliate links in the Amazon format above. |

Nutrition object, only for a USDA FoodData Central estimate of these amounts:

```json
"nutrition": {
  "proteinLabel": "about 81 g protein",
  "proteinContent": "81 g",
  "fiberLabel": "about 18 g fiber",
  "fiberContent": "18 g",
  "caloriesLabel": "about 1455 calories",
  "calorieContent": "1455 calories",
  "scope": "per meal",
  "caveat": "Nutrition estimate from USDA FoodData Central (SR Legacy). Values are for the whole meal, one serving, rounded for the public figures. Brands vary; check your labels.",
  "attribution": "Nutrition estimate from USDA FoodData Central",
  "sourceUrl": "https://fdc.nal.usda.gov/",
  "servings": 1,
  "sources": [
    {
      "fdcId": "168726",
      "name": "Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8\" fat, all grades, raw",
      "url": "https://fdc.nal.usda.gov/food-details/168726/nutrients"
    }
  ]
}
```

### Categories

Current tags, declared in `site.json`: Bowls, One skillet, Dinner, High-protein, High-fiber. Each tag with at least one recipe gets a page at `/tags/<slug>/`. The home page links to those pages, and the search box filters the grid in the browser.

## Domain and GitHub Pages

No custom domain has been chosen. `url` in `site.json` is currently `https://secretdevlab.github.io/omadrecipes-site`. That value is the base URL for canonical links, the sitemap, robots.txt, JSON-LD, and Open Graph. Links and assets use the `/omadrecipes-site` path automatically. There is no `CNAME` file until a domain is selected.

To switch later to a custom apex domain, change `url` in `site.json` to `https://YOURDOMAIN` (no path, no trailing slash). The next build writes `CNAME` from that hostname and serves the site from `/`.

Optional fields in `site.json`, left empty until they exist:

- `analyticsId`: a new Google Analytics 4 measurement ID for this site only
- `googleSiteVerification`: Google Search Console verification
- `pinterestDomainVerification`: Pinterest `p:domain_verify`
- `pinterestUrl`: the Pinterest profile, once the account exists

### Pages settings

Do this after the pull request is approved and merged. Do not enable a custom domain until one is chosen.

1. Open the repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**. Pushing `.github/workflows/pages.yml` to `main` is what that source runs. If the first deploy fails because Pages is not enabled yet, set the source to GitHub Actions and re-run the failed **Pages** workflow.
3. The site then publishes at [https://secretdevlab.github.io/omadrecipes-site/](https://secretdevlab.github.io/omadrecipes-site/).

When a domain is selected:

1. Change `url` in `site.json` to the apex `https` URL and merge that change.
2. Under **Custom domain**, enter the hostname only, not `https://` and not `www`, and save. Do this before changing DNS.
3. After the DNS records propagate and the Pages DNS check succeeds, enable **Enforce HTTPS**. The checkbox can take up to 24 hours to become available. Leave it on.

Some top-level domains, including `.app` and `.dev`, are on the HTTPS preload list. Browsers will only open those names over HTTPS.

Optional: in the account **Settings → Pages → Verified domains**, add the domain and create the TXT record GitHub shows there.

### GoDaddy DNS

At GoDaddy, remove parking-page A or AAAA records, and do not use a wildcard. Preserve MX, TXT, and other email records.

For an apex domain, add all of the following. The `www` target is `secretdevlab.github.io`, with no `https://` and no repository name. Do not point `www` at the apex domain.

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |
| CNAME | `www` | `secretdevlab.github.io` |

GoDaddy often wants the apex name left blank or `@`. Use the form the DNS form asks for. The record values stay the same.

DNS can take up to 24 hours to propagate. Check an apex domain with:

```bash
dig YOURDOMAIN +noall +answer -t A
dig YOURDOMAIN +noall +answer -t AAAA
dig www.YOURDOMAIN +nostats +nocomments +nocmd
```

The workflow `.github/workflows/pages.yml` builds the site and runs the check on every pull request and every push to `main`. On a push to `main` it uploads `_site` and deploys to GitHub Pages.

## Layout

Recipes live in `recipes/`. Shared video pages live in `collections/`. Dish images live in `assets/images/`. The logo, icon, and banner live in `assets/brand/`. Fonts are self-hosted under `assets/fonts/` (Montserrat, Hurricane, Caveat, and DM Sans, SIL Open Font License). `site.json` holds the channel URL, the base URL, optional analytics and verification fields, and the category list. `public-videos.json` is the allowlist of currently public videos.
