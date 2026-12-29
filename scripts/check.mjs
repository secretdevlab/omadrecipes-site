import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AFFILIATE_DISCLOSURE,
  CHANNEL_ID,
  DISCLAIMER,
  ingredientLine,
  loadAll,
  pageUrl,
  sitePath,
  stripTemperatures,
  tagSlug,
} from "./content.mjs";
import { loadPosts, MEDICAL_NOTE, parseFrontMatter, tagSlug as blogTag } from "./blog.mjs";
import { renderPost } from "./blog-render.mjs";
import { seedLock } from "./seed-lock.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "_site");
const errors = [];

function fail(message) {
  errors.push(message);
}

function decode(html) {
  return html
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'");
}

function read(relativePath) {
  const file = join(out, relativePath);
  if (!existsSync(file)) {
    fail(`missing ${relativePath}`);
    return "";
  }
  return readFileSync(file, "utf8");
}

function pageText(html) {
  const withoutJson = html.replace(/<script[\s\S]*?<\/script>/g, " ");
  const withoutSr = withoutJson.replaceAll('<span class="sr-only"> (opens in a new tab)</span>', "");
  return decode(withoutSr.replace(/<[^>]+>/g, ""));
}

function extractJsonLd(html) {
  const blocks = [];
  const re = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  let match;
  while ((match = re.exec(html))) {
    try {
      blocks.push(JSON.parse(match[1]));
    } catch (error) {
      fail(`JSON-LD did not parse: ${error.message}`);
    }
  }
  return blocks;
}

function nodesOf(data, type) {
  if (!data) return [];
  const graph = data["@graph"] || [data];
  return graph.filter((node) => node["@type"] === type);
}

function walkStrings(value, fn) {
  if (typeof value === "string") fn(value);
  else if (Array.isArray(value)) value.forEach((item) => walkStrings(item, fn));
  else if (value && typeof value === "object") Object.values(value).forEach((item) => walkStrings(item, fn));
}

function allowedHosts(site) {
  const hosts = new Set([
    new URL(site.url).hostname,
    "www.youtube.com",
    "www.youtube-nocookie.com",
    "fdc.nal.usda.gov",
    "www.amazon.com",
    "www.pinterest.com",
    "schema.org",
  ]);
  if (site.analyticsId) hosts.add("www.googletagmanager.com");
  return hosts;
}

function localTarget(site, url) {
  if (url.startsWith("https://") || url.startsWith("http://") || url.startsWith("mailto:")) return null;
  if (url.startsWith("#")) return null;
  const clean = url.split("#")[0].split("?")[0];
  if (!clean) return null;
  let path = clean;
  if (site.base && path.startsWith(site.base)) path = path.slice(site.base.length) || "/";
  if (!path.startsWith("/")) return null;
  if (path.endsWith("/")) return join(out, path.slice(1), "index.html");
  return join(out, path.slice(1));
}

function assertUrls(html, where, hosts, site) {
  const found = new Set();
  for (const match of html.matchAll(/(?:href|src|content)="([^"]+)"/g)) found.add(match[1]);
  for (const block of extractJsonLd(html)) {
    walkStrings(block, (value) => {
      if (value.startsWith("http://") || value.startsWith("https://") || value.startsWith("/")) found.add(value);
    });
  }
  for (const url of found) {
    if (url.startsWith("http://") || url.startsWith("https://")) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        fail(`${where} has an unparseable URL ${url}`);
        continue;
      }
      if (parsed.protocol !== "https:") fail(`${where} uses a non-HTTPS URL ${url}`);
      if (!hosts.has(parsed.hostname)) fail(`${where} links to unexpected host ${parsed.hostname} (${url})`);
      if (parsed.hostname === "www.amazon.com") {
        if (!/^https:\/\/www\.amazon\.com\/dp\/[A-Z0-9]{10}\?tag=247deals0390-20$/.test(url)) {
          fail(`${where} has an affiliate URL in the wrong format: ${url}`);
        }
      }
      if (url.includes("link.amazon")) fail(`${where} uses link.amazon`);
      continue;
    }
    const target = localTarget(site, url);
    if (target && !existsSync(target)) fail(`${where} has a broken local link ${url}`);
  }
}

function assertTemps(text, where) {
  const leftover = stripTemperatures(text);
  if (leftover.includes("°F") || leftover.includes("°C")) {
    fail(`${where} has a temperature that is not Fahrenheit then Celsius`);
  }
}

const BANNED = [
  "our own recipe",
  "our recipe",
  "our version",
  "house recipe",
  "weight loss",
  "lose weight",
  "clinically proven",
  "faceless",
];

const FOREIGN = [
  "GLP1 Recipes",
  "glp1recipe.com",
  "UCWwqRkb5yZ_9yL4Z6LzKeTA",
  "@glp1recipesonly",
  "Just Vegan Recipes",
  "veganrecipe.app",
  "UCCWNDGPzl5wsb49IRjfXsEA",
  "@justveganrecipes",
  "G-DPD6RYDHQY",
  "G-09VE7E6WWZ",
  "GTM-PKR9ZFGX",
];

if (!existsSync(out)) fail("_site is missing. Run node scripts/build.mjs first.");

const { site, recipes, collections, videos } = loadAll(root);
const hosts = allowedHosts(site);
const recipeBySlug = new Map(recipes.map((recipe) => [recipe.slug, recipe]));
const posts = loadPosts(root, new Set(recipes.map((recipe) => recipe.slug)));
const showBlog = posts.length > 0;

for (const slug of Object.keys(seedLock)) {
  if (!recipeBySlug.has(slug)) fail(`seed recipe ${slug} is missing from recipes/`);
}
if (Object.keys(seedLock).length !== 2) fail("seed lock should cover the 2 imported recipes");

if (videos.channelId !== CHANNEL_ID) fail("public-videos.json must use the OMAD Recipes channel id");

const home = read("index.html");
const recipesIndex = read("recipes/index.html");
const about = read("about/index.html");
const privacy = read("privacy/index.html");
const robots = read("robots.txt");
const sitemap = read("sitemap.xml");
const css = read("css/site.css");
const homeText = pageText(home);
const aboutText = pageText(about);

if (showBlog) {
  if (!home.includes(sitePath(site, "/blog/"))) fail("home page is missing the blog link");
} else if (home.includes(`href="${sitePath(site, "/blog/")}"`)) {
  fail("blog navigation should stay hidden while the blog is empty");
}
if (!recipesIndex.includes("All recipes")) fail("recipes index is missing its heading");
for (const recipe of recipes) {
  if (!recipesIndex.includes(sitePath(site, `/recipes/${recipe.slug}/`))) fail(`recipes index is missing ${recipe.slug}`);
}
if (!home.includes(AFFILIATE_DISCLOSURE)) fail("footer is missing the Amazon Associate line");
if (!home.includes(sitePath(site, "/disclosure/"))) fail("footer is missing the disclosure link");
if (!home.includes(site.channelUrl)) fail("home page is missing the YouTube channel link");
if (!home.includes(site.subscribeUrl) || !home.includes("Subscribe on YouTube")) {
  fail("home page is missing the Subscribe on YouTube button");
}
if (!about.includes(site.channelUrl)) fail("about page is missing the YouTube channel link");
if (!aboutText.includes("AI-generated")) fail("about page must say the voiceovers, food images, and video clips are AI-generated");
if (!aboutText.includes("food images") || !aboutText.includes("video clips")) {
  fail("about page must disclose AI-generated food images and video clips");
}
if (!aboutText.includes(DISCLAIMER)) fail("about page is missing the medical disclaimer");
if (!aboutText.includes("USDA FoodData Central")) fail("about page must call nutrition an estimate from USDA FoodData Central");
if (!pageText(privacy).includes("Privacy")) fail("privacy page is missing its heading");
if (!robots.includes(`Sitemap: ${site.url}/sitemap.xml`) || !robots.includes("Allow: /")) {
  fail("robots.txt must allow crawling and point at the sitemap");
}
if (site.domain) {
  const rootCname = existsSync(join(root, "CNAME")) ? readFileSync(join(root, "CNAME"), "utf8").trim() : "";
  if (rootCname !== site.domain) fail(`repository CNAME must be exactly ${site.domain}`);
  const cnameFile = join(out, "CNAME");
  const cname = existsSync(cnameFile) ? readFileSync(cnameFile, "utf8").trim() : "";
  if (cname !== site.domain) fail(`built CNAME must be ${site.domain}`);
} else if (existsSync(join(out, "CNAME")) || existsSync(join(root, "CNAME"))) {
  fail("CNAME should be omitted until site.json url uses a custom domain");
}
if (!css.includes("@media print") || !css.includes(".video-block") || !css.includes("prefers-reduced-motion")) {
  fail("stylesheet is missing print or reduced-motion rules");
}
if (!existsSync(join(out, "js/home.js"))) fail("home script was not copied");
for (const file of [
  "favicon.ico",
  "favicon-16x16.png",
  "favicon-32x32.png",
  "apple-touch-icon.png",
  "site.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "brand/omad-logo.png",
  "brand/omad-banner.jpg",
]) {
  if (!existsSync(join(out, file))) fail(`missing ${file}`);
}
if (!home.includes(sitePath(site, "/brand/omad-logo.png")) || !about.includes(sitePath(site, "/brand/omad-logo.png"))) {
  fail("header, footer, or about is missing the channel logo");
}
if (!home.includes(sitePath(site, "/favicon.ico")) || !home.includes("apple-touch-icon") || !home.includes("favicon-32x32.png")) {
  fail("homepage is missing the favicon links");
}
if (!home.includes(`${site.url}/brand/omad-logo.png`)) fail("homepage JSON-LD is missing the channel logo");
for (const font of ["Montserrat-700.ttf", "Montserrat-600.ttf", "DMSans-400.ttf", "Hurricane-400.ttf", "Caveat-600.ttf"]) {
  if (!existsSync(join(out, "fonts", font))) fail(`missing font ${font}`);
}

const htmlFiles = [];
function collectHtml(dir, prefix = "") {
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${name.name}` : name.name;
    if (name.isDirectory()) collectHtml(join(dir, name.name), relative);
    else if (name.name.endsWith(".html")) htmlFiles.push(relative);
  }
}
collectHtml(out);

const rawSite = htmlFiles.map((file) => read(file)).join("\n") + css + robots + sitemap;
for (const id of FOREIGN) {
  if (rawSite.includes(id)) fail(`published output includes foreign branding or tracking id ${id}`);
}
if (site.analyticsId) {
  const gaSnippet = `gtag/js?id=${site.analyticsId}`;
  for (const file of htmlFiles) {
    if (!read(file).includes(gaSnippet)) fail(`${file} is missing the Google tag ${site.analyticsId}`);
  }
} else if (/googletagmanager|google-analytics|gtag\/js|gtag\(|GTM-/i.test(rawSite)) {
  fail("analytics snippet found while analyticsId is empty");
}
if (site.googleSiteVerification) {
  if (!home.includes(`google-site-verification`) || !home.includes(site.googleSiteVerification)) {
    fail("homepage is missing Google Search Console verification");
  }
} else if (home.includes("google-site-verification")) {
  fail("Google verification tag should stay off while empty");
}
if (site.pinterestDomainVerification) {
  if (!home.includes("p:domain_verify") || !home.includes(site.pinterestDomainVerification)) {
    fail("homepage is missing Pinterest domain verification");
  }
} else if (home.includes("p:domain_verify")) {
  fail("Pinterest verification tag should stay off while empty");
}

const bannedScan = htmlFiles.map((file) => pageText(read(file))).join("\n");
for (const phrase of BANNED) {
  if (bannedScan.toLowerCase().includes(phrase)) fail(`published HTML contains "${phrase}"`);
}
for (const file of htmlFiles) {
  const html = read(file);
  const text = pageText(html);
  if (!text.includes(DISCLAIMER)) fail(`${file} is missing the medical disclaimer`);
  if (!text.includes(AFFILIATE_DISCLOSURE)) fail(`${file} is missing the Amazon Associate line`);
  if (!html.includes(`<link rel="canonical"`)) fail(`${file} is missing a canonical URL`);
  for (const key of ["og:title", "og:description", "og:image", "og:url", "og:type", "twitter:card"]) {
    if (!html.includes(`property="${key}"`) && !html.includes(`name="${key}"`)) {
      fail(`${file} is missing ${key}`);
    }
  }
  assertUrls(html, file, hosts, site);
}

for (const recipe of recipes) {
  const lock = seedLock[recipe.slug];
  if (lock) {
    if (recipe.title !== lock.title) fail(`${recipe.slug} title drifted from the seed lock`);
    if (recipe.description !== lock.description) fail(`${recipe.slug} description drifted from the seed lock`);
    if (recipe.yield !== lock.yield || recipe.yieldCount !== lock.yieldCount) fail(`${recipe.slug} yield drifted from the seed lock`);
    if ((recipe.serving || null) !== (lock.serving || null)) fail(`${recipe.slug} serving drifted from the seed lock`);
    if (recipe.timeSummary !== lock.timeSummary || recipe.totalTime !== lock.totalTime) {
      fail(`${recipe.slug} time drifted from the seed lock`);
    }
    if (JSON.stringify(recipe.temperatures) !== JSON.stringify(lock.temperatures)) {
      fail(`${recipe.slug} temperatures drifted from the seed lock`);
    }
    if (JSON.stringify(recipe.ingredients.map(ingredientLine)) !== JSON.stringify(lock.ingredients)) {
      fail(`${recipe.slug} ingredients drifted from the seed lock`);
    }
    if (JSON.stringify(recipe.steps) !== JSON.stringify(lock.steps)) fail(`${recipe.slug} steps drifted from the seed lock`);
    if (JSON.stringify(recipe.notes) !== JSON.stringify(lock.notes)) fail(`${recipe.slug} notes drifted from the seed lock`);
    if (
      recipe.nutrition?.proteinLabel !== lock.proteinLabel
      || recipe.nutrition?.fiberLabel !== lock.fiberLabel
      || recipe.nutrition?.caloriesLabel !== lock.caloriesLabel
    ) {
      fail(`${recipe.slug} nutrition labels drifted from the seed lock`);
    }
    if (recipe.nutrition?.scope !== lock.scope) fail(`${recipe.slug} nutrition scope drifted from the seed lock`);
    if (JSON.stringify(recipe.nutrition?.sources.map((source) => source.fdcId)) !== JSON.stringify(lock.fdcIds)) {
      fail(`${recipe.slug} FDC ids drifted from the seed lock`);
    }
    if ((recipe.photoCredit || null) !== (lock.photoCredit || null)) fail(`${recipe.slug} photo credit drifted from the seed lock`);
  }

  const relative = `recipes/${recipe.slug}/index.html`;
  const html = read(relative);
  const text = pageText(html);
  if (!html.includes(`<link rel="canonical" href="${pageUrl(site, `/recipes/${recipe.slug}/`)}">`)) {
    fail(`${recipe.slug} is missing its canonical URL`);
  }
  if (!html.includes('onclick="window.print()"')) fail(`${recipe.slug} is missing a print button`);
  if (!html.includes(">Ingredients<") || !html.includes(">Steps<")) fail(`${recipe.slug} is missing ingredients or steps`);
  if (!html.includes(site.subscribeUrl) || !html.includes("Subscribe on YouTube")) {
    fail(`${recipe.slug} is missing the Subscribe on YouTube button`);
  }
  if (!html.includes("Save to Pinterest")) fail(`${recipe.slug} is missing the Save to Pinterest link`);
  if (!html.includes(recipe.pinterestImage) && !html.includes(`${site.url}${recipe.pinterestImage}`)) {
    fail(`${recipe.slug} is missing the Pinterest image`);
  }
  if (!text.includes(recipe.title)) fail(`${recipe.slug} is missing its title`);
  if (!text.includes(recipe.description)) fail(`${recipe.slug} is missing its intro`);
  if (!text.includes(recipe.yield)) fail(`${recipe.slug} is missing its yield`);
  if (!text.includes(recipe.timeSummary)) fail(`${recipe.slug} is missing its time summary`);
  if (recipe.prepLabel && !text.includes(recipe.prepLabel)) fail(`${recipe.slug} is missing prep time`);
  if (recipe.cookLabel && !text.includes(recipe.cookLabel)) fail(`${recipe.slug} is missing cook time`);
  if (!text.includes(recipe.totalLabel)) fail(`${recipe.slug} is missing total time`);
  for (const line of recipe.ingredients.map(ingredientLine)) {
    if (!text.includes(line)) fail(`${recipe.slug} page is missing ingredient "${line}"`);
  }
  recipe.steps.forEach((step, index) => {
    if (!text.includes(step)) fail(`${recipe.slug} page is missing step ${index + 1}`);
  });
  for (const note of recipe.notes) {
    if (!text.includes(note)) fail(`${recipe.slug} page is missing a note`);
  }
  for (const temperature of recipe.temperatures) {
    if (!text.includes(temperature)) fail(`${recipe.slug} page is missing temperature ${temperature}`);
  }
  if (recipe.nutrition) {
    if (!text.includes(recipe.nutrition.proteinLabel) || !text.includes(recipe.nutrition.fiberLabel) || !text.includes(recipe.nutrition.caloriesLabel)) {
      fail(`${recipe.slug} is missing its protein, fiber, or calorie estimate`);
    }
    if (!text.includes("Nutrition estimate from USDA FoodData Central")) {
      fail(`${recipe.slug} does not label nutrition as a USDA FoodData Central estimate`);
    }
    for (const source of recipe.nutrition.sources) {
      if (!text.includes(`FDC ${source.fdcId}`)) fail(`${recipe.slug} is missing FDC ${source.fdcId}`);
    }
  }
  for (const tool of recipe.tools) {
    if (!html.includes(tool.url) || !text.includes(tool.name)) fail(`${recipe.slug} is missing tool ${tool.name}`);
    if (!html.includes('rel="sponsored nofollow noopener"')) fail(`${recipe.slug} affiliate links are missing sponsored rel`);
  }
  if (recipe.tools.length && !text.includes(AFFILIATE_DISCLOSURE)) {
    fail(`${recipe.slug} is missing the affiliate disclosure near the tool links`);
  }
  assertTemps(text, recipe.slug);

  const blocks = extractJsonLd(html);
  if (blocks.length !== 1) fail(`${recipe.slug} should have one JSON-LD block`);
  const block = blocks[0];
  if (block?.["@context"] !== "https://schema.org") fail(`${recipe.slug} JSON-LD @context is wrong`);
  const recipeNodes = block ? nodesOf(block, "Recipe") : [];
  const crumbs = block ? nodesOf(block, "BreadcrumbList") : [];
  if (recipeNodes.length !== 1) fail(`${recipe.slug} JSON-LD needs one Recipe`);
  if (crumbs.length !== 1) fail(`${recipe.slug} JSON-LD needs one BreadcrumbList`);
  const node = recipeNodes[0] || {};
  if (node.name !== recipe.title) fail(`${recipe.slug} JSON-LD name mismatch`);
  if (node.description !== recipe.description) fail(`${recipe.slug} JSON-LD description mismatch`);
  if (node.datePublished !== recipe.datePublished) fail(`${recipe.slug} JSON-LD date mismatch`);
  if (node.totalTime !== recipe.totalTime) fail(`${recipe.slug} JSON-LD totalTime mismatch`);
  const hasPrep = Object.hasOwn(node, "prepTime");
  const hasCook = Object.hasOwn(node, "cookTime");
  if (hasPrep !== hasCook) fail(`${recipe.slug} JSON-LD sets prepTime and cookTime separately`);
  if (recipe.prepTime || recipe.cookTime) {
    if (node.prepTime !== recipe.prepTime || node.cookTime !== recipe.cookTime) {
      fail(`${recipe.slug} JSON-LD prep/cook times do not match`);
    }
  }
  const yieldValues = Array.isArray(node.recipeYield) ? node.recipeYield : [node.recipeYield];
  if (!yieldValues.includes(recipe.yield) || !yieldValues.includes(String(recipe.yieldCount))) {
    fail(`${recipe.slug} JSON-LD recipeYield is missing the count or the yield text`);
  }
  const expectedLines = recipe.ingredients.map(ingredientLine);
  if (JSON.stringify(node.recipeIngredient) !== JSON.stringify(expectedLines)) {
    fail(`${recipe.slug} JSON-LD ingredients do not match the page data`);
  }
  const instructionText = (node.recipeInstructions || []).map((step) => step.text);
  if (JSON.stringify(instructionText) !== JSON.stringify(recipe.steps)) {
    fail(`${recipe.slug} JSON-LD steps do not match the page data`);
  }
  const imageUrl = node.image?.[0]?.url;
  if (imageUrl !== `${site.url}${recipe.image}`) fail(`${recipe.slug} JSON-LD image URL is wrong`);
  if (node.image?.[0]?.width !== recipe.imageWidth || node.image?.[0]?.height !== recipe.imageHeight) {
    fail(`${recipe.slug} JSON-LD image dimensions are wrong`);
  }
  if (node.author?.name !== site.name) fail(`${recipe.slug} JSON-LD author mismatch`);
  const videoNodes = [];
  const graph = block["@graph"] || [];
  for (const item of graph) {
    if (item.video?.["@type"] === "VideoObject") videoNodes.push(item.video);
    if (item["@type"] === "VideoObject") videoNodes.push(item);
  }
  if (recipe.video?.id) {
    if (!videos.ids.has(recipe.video.id)) fail(`${recipe.slug} video ${recipe.video.id} is not on the public allowlist`);
    if (!html.includes(`youtube-nocookie.com/embed/${recipe.video.id}`)) fail(`${recipe.slug} does not embed its video`);
    if (!html.includes('loading="lazy"')) fail(`${recipe.slug} video embed is not lazy`);
    if (!html.includes(recipe.video.url)) fail(`${recipe.slug} does not link to its YouTube video`);
    if (videoNodes.length !== 1) fail(`${recipe.slug} JSON-LD needs one VideoObject`);
    const videoNode = videoNodes[0] || {};
    if (videoNode.embedUrl !== `https://www.youtube.com/embed/${recipe.video.id}`) {
      fail(`${recipe.slug} JSON-LD embedUrl is wrong`);
    }
    if (videoNode.name !== recipe.video.title) fail(`${recipe.slug} JSON-LD video name mismatch`);
    if (videoNode.description !== recipe.video.description) fail(`${recipe.slug} JSON-LD video description mismatch`);
    if (videoNode.uploadDate !== recipe.video.uploadDate) fail(`${recipe.slug} JSON-LD uploadDate mismatch`);
    if (recipe.video.duration && videoNode.duration !== recipe.video.duration) {
      fail(`${recipe.slug} JSON-LD video duration mismatch`);
    }
  } else if (html.includes("youtube-nocookie.com/embed/")) {
    fail(`${recipe.slug} embeds a video before an id is set`);
  }
  if (recipe.nutrition) {
    if (node.nutrition?.["@type"] !== "NutritionInformation") fail(`${recipe.slug} JSON-LD nutrition type is wrong`);
    if (node.nutrition?.proteinContent !== recipe.nutrition.proteinContent) fail(`${recipe.slug} JSON-LD proteinContent mismatch`);
    if (node.nutrition?.fiberContent !== recipe.nutrition.fiberContent) fail(`${recipe.slug} JSON-LD fiberContent mismatch`);
    if (node.nutrition?.calories !== recipe.nutrition.calorieContent) fail(`${recipe.slug} JSON-LD calories mismatch`);
    for (const extra of ["fatContent", "carbohydrateContent", "sugarContent", "sodiumContent"]) {
      if (node.nutrition?.[extra]) fail(`${recipe.slug} JSON-LD includes ${extra}, which was not in the seed`);
    }
  } else if (node.nutrition) {
    fail(`${recipe.slug} JSON-LD has nutrition that the recipe does not`);
  }
}

for (const collection of collections) {
  const relative = `collections/${collection.slug}/index.html`;
  const html = read(relative);
  const text = pageText(html);
  if (!text.includes(collection.title) || !text.includes(collection.description)) {
    fail(`${collection.slug} is missing its title or description`);
  }
  for (const slug of collection.recipes) {
    if (!html.includes(sitePath(site, `/recipes/${slug}/`))) fail(`collection page does not link to ${slug}`);
  }
  const blocks = extractJsonLd(html);
  if (blocks.length !== 1 || blocks[0]?.["@context"] !== "https://schema.org") {
    fail(`${collection.slug} JSON-LD did not parse as schema.org`);
  }
}

const homeBlocks = extractJsonLd(home);
if (homeBlocks.length !== 1 || homeBlocks[0]?.["@context"] !== "https://schema.org") fail("home JSON-LD did not parse");
const homeList = homeBlocks[0] ? nodesOf(homeBlocks[0], "ItemList") : [];
const homeSite = homeBlocks[0] ? nodesOf(homeBlocks[0], "WebSite") : [];
if (homeSite.length !== 1) fail("home JSON-LD needs a WebSite");
if (homeSite[0]?.name !== site.name) fail("home WebSite name mismatch");
if (homeList[0]?.itemListElement?.length !== recipes.length) fail("home ItemList does not list every recipe");
if (!home.includes('id="q"') || !home.includes('type="search"')) fail("home page is missing search");
if (recipes[0] && !home.includes(recipes[0].title)) fail("home page is missing the newest recipe");

for (const tag of site.tags) {
  const members = recipes.filter((recipe) => recipe.tags.includes(tag.name));
  const path = `tags/${tagSlug(tag.name)}/index.html`;
  if (members.length === 0) {
    if (existsSync(join(out, path))) fail(`empty category ${tag.name} should not have a page`);
    continue;
  }
  const html = read(path);
  const text = pageText(html);
  if (!text.includes(tag.name)) fail(`tag page ${tag.name} is missing its heading`);
  if (!text.includes(tag.description)) fail(`tag page ${tag.name} is missing its description`);
  const blocks = extractJsonLd(html);
  if (blocks.length !== 1 || blocks[0]?.["@context"] !== "https://schema.org") fail(`${tag.name} JSON-LD did not parse`);
  const list = blocks[0] ? nodesOf(blocks[0], "ItemList") : [];
  if (list[0]?.itemListElement?.length !== members.length) fail(`${tag.name} ItemList length is wrong`);
}

const aboutBlocks = extractJsonLd(about);
if (aboutBlocks.length !== 1 || nodesOf(aboutBlocks[0], "AboutPage").length !== 1) {
  fail("about JSON-LD needs an AboutPage");
}

const disclosure = read("disclosure/index.html");
if (!disclosure.includes("Amazon Services LLC Associates Program")) fail("disclosure page is incomplete");
if (!disclosure.includes("OMAD Recipes participates")) fail("disclosure page is missing the site name");
const blogIndex = read("blog/index.html");
const feed = read("blog/feed.xml");
if (!blogIndex.includes("Blog")) fail("blog index is missing its heading");
if (!showBlog && !pageText(blogIndex).includes("No articles yet")) fail("empty blog is missing its empty state");
if (!feed.includes("<rss")) fail("blog feed is missing");
for (const post of posts) {
  const html = read(`blog/${post.slug}/index.html`);
  const text = pageText(html);
  if (!text.includes(MEDICAL_NOTE)) fail(`${post.slug} is missing the medical note`);
  if (!text.includes(site.name)) fail(`${post.slug} is missing the byline`);
  if (!html.includes('rel="canonical"') || !html.includes(pageUrl(site, `/blog/${post.slug}/`))) {
    fail(`${post.slug} is missing its canonical URL`);
  }
  if (!html.includes("BlogPosting") || !html.includes("Article")) fail(`${post.slug} is missing Article JSON-LD`);
  for (const source of post.healthSources) {
    if (!html.includes(source.url) || !text.includes(source.title)) fail(`${post.slug} is missing source ${source.title}`);
  }
  for (const slug of post.recipes) {
    if (!html.includes(sitePath(site, `/recipes/${slug}/`))) fail(`${post.slug} is missing recipe link ${slug}`);
  }
  for (const id of post.youtube) {
    if (!html.includes(`youtube-nocookie.com/embed/${id}`)) fail(`${post.slug} is missing the YouTube embed ${id}`);
  }
  if (post.affiliate && !text.includes("This post contains affiliate links.")) fail(`${post.slug} is missing the affiliate note`);
  assertTemps(text, post.slug);
}
const templateRaw = readFileSync(join(root, "content", "blog", "_template.md"), "utf8");
const template = parseFrontMatter(templateRaw);
if (!template.data.title || !template.data.slug) fail("blog template is missing title or slug");
if (posts[0]) {
  const fixtureHtml = renderPost(site, {
    ...posts[0],
    affiliate: true,
    products: [{ name: "Example skillet", url: "https://www.amazon.com/dp/B0118W9HHU?tag=247deals0390-20", note: "A note" }],
    tools: [{ name: "Example thermometer", url: "https://www.amazon.com/dp/B01IHHLB3W?tag=247deals0390-20", note: "" }],
    youtube: recipes[0]?.video?.id ? [recipes[0].video.id] : [],
    healthSources: posts[0].healthSources,
  }, recipes, []);
  if (!fixtureHtml.includes('rel="sponsored nofollow noopener"')) fail("affiliate links are missing sponsored rel");
}

const sitemapLocs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
const usedTagPaths = site.tags
  .filter((tag) => recipes.some((recipe) => recipe.tags.includes(tag.name)))
  .map((tag) => pageUrl(site, `/tags/${tagSlug(tag.name)}/`));
const expectedLocs = new Set([
  pageUrl(site, "/"),
  pageUrl(site, "/about/"),
  pageUrl(site, "/disclosure/"),
  pageUrl(site, "/privacy/"),
  pageUrl(site, "/blog/"),
  pageUrl(site, "/recipes/"),
  ...posts.map((post) => pageUrl(site, `/blog/${post.slug}/`)),
  ...[...new Set(posts.map((post) => post.category))].map((category) => pageUrl(site, `/blog/category/${blogTag(category)}/`)),
  ...[...new Set(posts.flatMap((post) => post.tags))].map((tag) => pageUrl(site, `/blog/tag/${blogTag(tag)}/`)),
  ...recipes.map((recipe) => pageUrl(site, `/recipes/${recipe.slug}/`)),
  ...collections.map((collection) => pageUrl(site, `/collections/${collection.slug}/`)),
  ...usedTagPaths,
]);
for (const loc of expectedLocs) {
  if (!sitemapLocs.includes(loc)) fail(`sitemap is missing ${loc}`);
}
if (sitemapLocs.length !== expectedLocs.size) fail(`sitemap has ${sitemapLocs.length} URLs, expected ${expectedLocs.size}`);

for (const recipe of recipes) {
  for (const image of [recipe.image, recipe.socialImage, recipe.verticalImage, recipe.pinterestImage]) {
    const imageName = image.replace(/^\/images\//, "");
    if (!existsSync(join(out, "images", imageName))) fail(`built image missing for ${recipe.slug}: ${image}`);
  }
}

function walkFiles(dir) {
  const files = [];
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) files.push(...walkFiles(path));
    else files.push(path);
  }
  return files;
}
for (const file of walkFiles(out)) {
  if (/\.(html|xml|txt|css|js|json|webmanifest)$/.test(file)) {
    const text = readFileSync(file, "utf8");
    if (text.includes("/workspace/") || text.includes("studio.youtube.com")) {
      fail(`${file} contains an internal path or Studio URL`);
    }
  }
}

if (htmlFiles.length === 0) fail("no HTML pages were built");

if (errors.length) {
  console.error(`Check failed with ${errors.length} problem${errors.length === 1 ? "" : "s"}:`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

console.log(`Checked ${recipes.length} recipe pages, ${posts.length} articles, ${collections.length} collections, ${site.tags.length} categories, and JSON-LD.`);
