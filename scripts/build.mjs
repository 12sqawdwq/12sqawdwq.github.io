import { mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { katex } from "@mdit/plugin-katex";
import hljs from "highlight.js";
import MarkdownIt from "markdown-it";
import anchor from "markdown-it-anchor";
import footnote from "markdown-it-footnote";
import YAML from "yaml";

import { MPCE_EMBED_SCRIPT_TAG, MPCE_FRAME_ID, OPENSRE_FRAME_ID } from "./mpce-embed.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT_DIR = path.join(ROOT, "content", "writing");
const GENERATED_DIRS = [
  path.join(ROOT, "writing"),
  path.join(ROOT, "projects"),
  path.join(ROOT, "12sqwdwq.github.io"),
];
const TYPES = {
  Essay: "essays",
  "Build Note": "build-notes",
  "Research Note": "research-notes",
  Note: "notes",
};
const STATUSES = new Set(["published", "working", "archived"]);
const PUBLIC_STATUSES = new Set(["published", "working"]);

const site = JSON.parse(await readFile(path.join(ROOT, "content", "site.json"), "utf8"));
const topicDefinitions = JSON.parse(
  await readFile(path.join(ROOT, "content", "topics.json"), "utf8"),
);
const projects = JSON.parse(await readFile(path.join(ROOT, "content", "projects.json"), "utf8"));
const experience = JSON.parse(await readFile(path.join(ROOT, "content", "experience.json"), "utf8"));
const mpce = JSON.parse(await readFile(path.join(ROOT, "content", "mpce.json"), "utf8"));
const opensre = JSON.parse(await readFile(path.join(ROOT, "content", "opensre.json"), "utf8"));
const topicMap = new Map(topicDefinitions.map((topic) => [topic.name, topic]));
const projectMap = new Map(projects.map((project) => [project.id, project]));

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeXml(value) {
  return escapeHtml(value);
}

function slugify(value) {
  const slug = String(value)
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function href(route = "/") {
  if (/^(?:https?:|mailto:|#)/.test(route)) return route;
  const normalized = route.startsWith("/") ? route : `/${route}`;
  return `${site.basePath}${normalized}`.replace(/\/{2,}/g, "/");
}

function canonical(route = "/") {
  const normalized = route === "/" ? "" : route.replace(/\/$/, "");
  return `${site.siteUrl}${normalized}`;
}

function parseFrontmatter(text, file) {
  const normalized = text.replace(/^\uFEFF/, "");
  if (!normalized.startsWith("---\n")) {
    throw new Error(`${file}: frontmatter is required`);
  }
  const end = normalized.indexOf("\n---\n", 4);
  if (end === -1) throw new Error(`${file}: unterminated frontmatter`);
  const data = YAML.parse(normalized.slice(4, end)) ?? {};
  return { data, body: normalized.slice(end + 5).trim() };
}

function dateString(value, field, file) {
  if (value instanceof Date && !Number.isNaN(value.valueOf())) {
    return value.toISOString().slice(0, 10);
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error(`${file}: ${field} must be YYYY-MM-DD`);
  }
  return value;
}

function displayDate(value) {
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function stripSourceFrontmatter(text) {
  const normalized = text.replace(/^\uFEFF/, "");
  if (!normalized.startsWith("---\n")) return normalized;
  const end = normalized.indexOf("\n---\n", 4);
  return end === -1 ? normalized : normalized.slice(end + 5);
}

function stripFirstH1(text) {
  const lines = text.split("\n");
  const index = lines.findIndex((line) => /^#\s+/.test(line));
  if (index !== -1) lines.splice(index, 1);
  return lines.join("\n").trim();
}

async function exists(target) {
  try {
    await stat(target);
    return true;
  } catch {
    return false;
  }
}

async function rewriteRelativeReferences(markdown, sourcePath, sourceUrl) {
  if (!sourcePath) return markdown;
  const sourceDir = path.posix.dirname(sourcePath.replaceAll("\\", "/"));
  const pattern = /(!?\[[^\]]*\])\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g;
  const matches = [...markdown.matchAll(pattern)];
  let output = markdown;

  for (const match of matches.reverse()) {
    const target = match[2];
    if (/^(?:[a-z]+:|#|\/)/i.test(target)) continue;
    const [pathname, suffix = ""] = target.split(/(?=[?#])/u, 2);
    const resolved = path.posix.normalize(path.posix.join(sourceDir, pathname));
    const localTarget = path.resolve(ROOT, ...resolved.split("/"));
    let replacement;
    if (localTarget.startsWith(ROOT) && (await exists(localTarget))) {
      replacement = `${href(`/${resolved}`)}${suffix}`;
    } else if (sourceUrl) {
      replacement = new URL(target, sourceUrl).href;
    } else {
      throw new Error(`${sourcePath}: unresolved relative reference ${target}`);
    }
    const updated = `${match[1]}(${replacement})`;
    output = `${output.slice(0, match.index)}${updated}${output.slice(match.index + match[0].length)}`;
  }
  return output;
}

const markdown = new MarkdownIt({
  html: true,
  linkify: true,
  typographer: false,
  highlight(code, language) {
    if (language && hljs.getLanguage(language)) {
      return `<pre class="hljs"><code>${hljs.highlight(code, { language }).value}</code></pre>`;
    }
    return `<pre class="hljs"><code>${escapeHtml(code)}</code></pre>`;
  },
})
  .use(anchor, { level: [2, 3, 4], slugify })
  .use(footnote)
  .use(katex, { output: "mathml", throwOnError: false, strict: "ignore" });

function wrapWideContent(html) {
  return html
    .replaceAll("<table>", '<div class="table-scroll"><table>')
    .replaceAll("</table>", "</table></div>");
}

const files = (await readdir(CONTENT_DIR)).filter((name) => name.endsWith(".md")).sort();
const articles = [];
for (const name of files) {
  const file = path.join(CONTENT_DIR, name);
  const raw = await readFile(file, "utf8");
  const { data, body } = parseFrontmatter(raw, name);
  const slug = name.replace(/\.md$/, "");
  for (const key of ["title", "description", "date", "type", "topics", "status"]) {
    if (data[key] === undefined || data[key] === null || data[key] === "") {
      throw new Error(`${name}: missing ${key}`);
    }
  }
  if (!(data.type in TYPES)) throw new Error(`${name}: invalid type ${data.type}`);
  if (!Array.isArray(data.topics) || data.topics.length === 0) {
    throw new Error(`${name}: topics must be a non-empty list`);
  }
  for (const topic of data.topics) {
    if (!topicMap.has(topic)) throw new Error(`${name}: unknown topic ${topic}`);
  }
  if (!STATUSES.has(data.status)) throw new Error(`${name}: invalid status ${data.status}`);
  if (data.project && !projectMap.has(data.project)) {
    throw new Error(`${name}: unknown project ${data.project}`);
  }
  if (data.featured !== undefined && typeof data.featured !== "boolean") {
    throw new Error(`${name}: featured must be boolean`);
  }
  if (data.source && (typeof data.source !== "string" || path.isAbsolute(data.source))) {
    throw new Error(`${name}: source must be a repository-relative path`);
  }

  const date = dateString(data.date, "date", name);
  const updated = data.updated ? dateString(data.updated, "updated", name) : undefined;
  if (updated && updated < date) throw new Error(`${name}: updated precedes date`);

  let sourceBody = "";
  if (data.source) {
    const sourceFile = path.resolve(ROOT, ...data.source.split("/"));
    if (!sourceFile.startsWith(ROOT) || !(await exists(sourceFile))) {
      throw new Error(`${name}: source not found: ${data.source}`);
    }
    sourceBody = stripFirstH1(stripSourceFrontmatter(await readFile(sourceFile, "utf8")));
  }
  const combined = [body, sourceBody].filter(Boolean).join("\n\n---\n\n");
  const rewritten = await rewriteRelativeReferences(combined, data.source, data.source_url);
  const rendered = wrapWideContent(markdown.render(rewritten));

  articles.push({
    ...data,
    slug,
    date,
    updated,
    featured: data.featured === true,
    route: `/writing/${slug}/`,
    rendered,
    sortDate: updated ?? date,
    source_url: data.source_url,
  });
}

const duplicateRoutes = articles.filter(
  (article, index) => articles.findIndex((other) => other.route === article.route) !== index,
);
if (duplicateRoutes.length) throw new Error(`duplicate article routes: ${duplicateRoutes.join(", ")}`);

const publicArticles = articles.filter((article) => PUBLIC_STATUSES.has(article.status));
const sorted = [...publicArticles].sort(
  (a, b) => b.sortDate.localeCompare(a.sortDate) || a.title.localeCompare(b.title),
);
const featured = sorted.filter((article) => article.featured);
if (featured.length < 3 || featured.length > 5) {
  throw new Error(`featured count must be 3-5; found ${featured.length}`);
}

const seriesMap = new Map();
for (const article of publicArticles) {
  if (!article.series) continue;
  const entries = seriesMap.get(article.series) ?? [];
  entries.push(article);
  seriesMap.set(article.series, entries);
}
for (const [series, entries] of seriesMap) {
  if (entries.length < 3) throw new Error(`series ${series} has fewer than 3 public entries`);
  const orders = entries.map((entry) => Number(entry.series_order));
  if (orders.some((order) => !Number.isInteger(order) || order < 1)) {
    throw new Error(`series ${series} requires positive integer series_order values`);
  }
  if (new Set(orders).size !== orders.length) throw new Error(`series ${series} has duplicate order`);
  entries.sort((a, b) => a.series_order - b.series_order);
}

const usedTopics = topicDefinitions.filter((topic) =>
  publicArticles.some((article) => article.topics.includes(topic.name)),
);

function articleMeta(article, includeTopics = true) {
  const typeLink = `<a href="${href(`/writing/${TYPES[article.type]}/`)}">${escapeHtml(article.type)}</a>`;
  const status = article.status === "working" ? " · Working" : "";
  const topics = includeTopics
    ? ` · ${article.topics
        .map(
          (topic) =>
            `<a href="${href(`/writing/topics/${slugify(topic)}/`)}">${escapeHtml(topic)}</a>`,
        )
        .join(", ")}`
    : "";
  return `${displayDate(article.date)}${article.updated ? ` · updated ${displayDate(article.updated)}` : ""} · ${typeLink}${status}${topics}`;
}

function articleList(entries, { descriptions = true } = {}) {
  if (entries.length === 0) return '<p class="quiet">No public entries yet.</p>';
  return `<ol class="entry-list">${entries
    .map(
      (article) => `<li>
        <a class="entry-title" href="${href(article.route)}">${escapeHtml(article.title)}</a>
        <div class="entry-meta">${articleMeta(article, false)}</div>
        ${descriptions ? `<p>${escapeHtml(article.description)}</p>` : ""}
      </li>`,
    )
    .join("")}</ol>`;
}

function projectSources(project) {
  const sites = (project.links ?? []).filter((link) => /site/.test(link.label) && /^https?:/.test(link.url));
  const links = [
    ...(project.repo ? [["GitHub", project.repo, new URL(project.repo).pathname.slice(1)]] : []),
    ...sites.map((link) => ["Website", link.url, new URL(link.url).host]),
  ];
  return links
    .map(([source, url, target]) => `<a class="project-source" href="${escapeHtml(url)}" title="${escapeHtml(target)}" aria-label="${escapeHtml(`${project.name} on ${source === "GitHub" ? source : target}`)}">${source} ↗</a>`)
    .join("");
}

function projectImage({ image }) {
  if (!image) return "";
  if (image.video) {
    return `<video class="project-image" poster="${escapeHtml(href(image.src))}" width="${image.width}" height="${image.height}" aria-label="${escapeHtml(image.alt)}" controls autoplay muted loop playsinline loading="lazy"><source media="(prefers-reduced-motion: no-preference)" src="${escapeHtml(href(image.video))}" type="video/mp4"></video>`;
  }
  const still = image.still
    ? `<source media="(prefers-reduced-motion: reduce)" srcset="${escapeHtml(href(image.still))}">`
    : "";
  return `<picture class="project-image">${still}<img src="${escapeHtml(href(image.src))}" width="${image.width}" height="${image.height}" alt="${escapeHtml(image.alt)}" loading="lazy"></picture>`;
}

function roleList(entries) {
  return `<ul class="project-index">${entries
    .map(
      (entry) => `<li><div><span class="project-name">${escapeHtml(entry.org)}</span>${entry.period ? `<span>${escapeHtml(entry.period)}</span>` : ""}</div><p><strong>${escapeHtml(entry.role)}</strong> — ${escapeHtml(entry.summary)}</p></li>`,
    )
    .join("")}</ul>`;
}

function publicationList(entries) {
  return `<ol class="entry-list">${entries
    .map(
      (entry) => `<li>${escapeHtml(entry.text)}<div class="entry-meta">${escapeHtml(entry.note)}${entry.url ? ` · <a href="${escapeHtml(entry.url)}">DOI</a>` : ""}</div></li>`,
    )
    .join("")}</ol>`;
}

function header(active) {
  const links = [
    ["Home", "/", "home"],
    ["Projects", "/projects/", "projects"],
    ["Writing", "/writing/", "writing"],
    ["MPCE", "/MPCE/", "mpce"],
    ["Study guide", "/#learning", "learning"],
    ["CV", "/CV_Ziyu_Zhao_final.pdf", "cv"],
  ];
  return `<header class="site-header">
    <div class="wrap header-row">
      <a class="site-name" href="${href("/")}">${escapeHtml(site.name)}</a>
      <nav aria-label="Primary navigation"><ul>${links
        .map(
          ([label, route, id]) =>
            `<li><a${active === id ? ' aria-current="page"' : ""} href="${href(route)}">${label}</a></li>`,
        )
        .join("")}<li><a href="${site.github}">GitHub</a></li></ul></nav>
    </div>
  </header>`;
}

const styleVersion = createHash("sha256").update(await readFile(path.join(ROOT, "assets", "site.css"))).digest("hex").slice(0, 8);

function layout({ title, description, route, body, active, lang = "en", article = false, script = "" }) {
  return `<!doctype html>
<html lang="${escapeHtml(lang)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="color-scheme" content="light dark">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:type" content="${article ? "article" : "website"}">
  <link rel="canonical" href="${canonical(route)}">
  <link rel="alternate" type="application/rss+xml" title="Writing RSS" href="${href("/writing/rss.xml")}">
  <link rel="stylesheet" href="${href("/assets/site.css")}?v=${styleVersion}">
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <a class="skip-link" href="#content">Skip to content</a>
  ${header(active)}
  <main class="wrap${article ? " article-wrap" : ""}" id="content">${body}</main>
  <footer><div class="wrap">Static HTML generated from frontmatter and Markdown · no client-side framework · no analytics</div></footer>${script ? `\n  ${script}` : ""}
</body>
</html>
`.replace(/[ \t]+$/gm, "");
}

async function writeRoute(route, html) {
  const relative = route === "/" ? "index.html" : `${route.replace(/^\//, "")}index.html`;
  const target = path.join(ROOT, ...relative.split("/"));
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, html, "utf8");
}

function relatedWriting(article) {
  return publicArticles
    .filter((candidate) => candidate.slug !== article.slug)
    .map((candidate) => {
      const sharedTopics = candidate.topics.filter((topic) => article.topics.includes(topic)).length;
      const score =
        sharedTopics +
        (article.project && candidate.project === article.project ? 3 : 0) +
        (article.series && candidate.series === article.series ? 4 : 0);
      return { candidate, score };
    })
    .filter(({ score }) => score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.candidate.sortDate.localeCompare(a.candidate.sortDate) ||
        a.candidate.title.localeCompare(b.candidate.title),
    )
    .slice(0, 4)
    .map(({ candidate }) => candidate);
}

for (const directory of GENERATED_DIRS) await rm(directory, { recursive: true, force: true });

const selectedProjects = projects.filter((project) => project.selected);
const latest = sorted.slice(0, 5);
const interests = usedTopics.slice(0, 8);
const phases = JSON.parse(await readFile(path.join(ROOT, "content/devops.json"), "utf8"));
const titles = new Map(phases.flatMap(p => p.cards.map(([id, title]) => [id, title])));
const boardScript = `<script defer src="${href("/assets/devops.js")}"></script>`;
const board = `<div class="devboard" lang="zh-CN">
  <div class="dev-summary"><strong>学习进度</strong> <output></output><progress aria-label="已掌握卡片" max="${titles.size}" value="0"></progress></div>
  <div class="dev-controls"><label>掌握状态 <select data-filter><option>全部</option>${["未开始","学习中","已掌握","需复习"].map(s=>`<option>${s}</option>`).join("")}</select></label><small>展开卡片查看练习和前置知识</small></div>
  ${phases.map(({phase,label,cards},i)=>`<div class="dev-row" data-layer="${i}"><div class="dev-phase"><small>L${i+1}</small><strong>${phase}</strong><small>${label}</small></div><div class="dev-cards">${cards.map(([id,title,keywords,deps,task,url,source])=>`<details data-card="${id}" data-deps="${deps.join(" ")}"><summary><small>阶段 ${i+1} <span>未开始</span></small><strong>${title}</strong><small>${keywords}</small></summary><div class="dev-detail"><p>前置：${deps.map(d=>titles.get(d)).join("、") || "无"}</p><p>${task}</p><a href="${url}">${source} ↗</a><label>我的状态 <select aria-label="${title}掌握状态">${["未开始","学习中","已掌握","需复习"].map(s=>`<option>${s}</option>`).join("")}</select></label></div></details>`).join("")}</div></div>`).join("")}
  <small class="dev-note">展开卡片可固定其依赖关系：蓝框为前置知识，橙框为后续应用。收起卡片即可清除高亮。进度保存在当前浏览器中。</small>
</div>`;
await writeRoute("/devops/", layout({title:"DevOps 学习看板",description:"DevOps 与 SRE 分层学习路线",route:"/devops/",active:"learning",lang:"zh-CN",body:`<h1>DevOps 学习看板</h1>${board}`,script:boardScript}));
const githubScript = `<script defer src="${href("/assets/github.js")}"></script>`;
const homeBody = `
<section class="lede">
  <p class="eyebrow">Undergraduate engineering notebook</p>
  <h1>Projects, experiments, and questions I am trying to understand.</h1>
  <p>${escapeHtml(site.intro)}</p>
</section>
<div id="github-board" class="gh-board" data-source="${href("/assets/github.json")}" hidden></div>
<span id="engineering" aria-hidden="true"></span>
<span id="embedded" aria-hidden="true"></span>
<span id="research" aria-hidden="true"></span>
<section id="projects">
  <div class="section-heading"><h2>Selected work</h2><a href="${href("/projects/")}">View all projects →</a></div>
  <ul class="project-index project-grid">${selectedProjects
    .map(
      (project) => `<li><div><a class="project-name" href="${href(`/projects/${project.id}/`)}">${escapeHtml(project.name)}</a><span>${escapeHtml(project.status)}</span>${projectSources(project)}</div><p>${escapeHtml(project.summary)}</p>${projectImage(project)}</li>`,
    )
    .join("")}</ul>
</section>
<section id="publications">
  <h2>Publications</h2>
  ${publicationList(experience.publications)}
</section>
<section id="experience">
  <div class="section-heading"><h2>Experience</h2><a href="${href("/CV_Ziyu_Zhao_final.pdf")}">Full CV (PDF) →</a></div>
  <a class="linkedin-card" href="${escapeHtml(site.linkedin)}">
    <span class="linkedin-cover"><svg viewBox="0 0 24 24" role="img" aria-label="LinkedIn"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg></span>
    <img class="linkedin-avatar" src="${href("/assets/avatar.webp")}" width="240" height="240" alt="" loading="lazy">
    <span class="linkedin-body">
      <span><strong>${escapeHtml(site.name)}</strong><span>Microelectronics · AI infrastructure · embedded systems</span><small>Xi'an Jiaotong-Liverpool University · University of Liverpool</small></span>
      <span class="linkedin-action">View profile</span>
    </span>
  </a>
  ${roleList(experience.experience)}
</section>
<section id="awards">
  <h2>Awards</h2>
  <ul class="project-index">${experience.awards
    .map((award) => `<li><div><span>${escapeHtml(award.note)}</span></div><p>${escapeHtml(award.text)}</p></li>`)
    .join("")}</ul>
</section>
<section id="outreach">
  <h2>Leadership and outreach</h2>
  ${roleList(experience.outreach)}
</section>
<span id="notes" aria-hidden="true"></span>
<section>
  <div class="section-heading"><h2>Latest writing</h2><a href="${href("/writing/")}">View all writing →</a></div>
  ${articleList(latest)}
</section>
<section id="mpce" class="mpce">
  <div class="section-heading"><h2>${escapeHtml(mpce.heading)}</h2><a href="${escapeHtml(mpce.repo)}">Repository →</a></div>
  <p class="eyebrow mpce-eyebrow">${escapeHtml(mpce.eyebrow)}</p>
  <p>${escapeHtml(mpce.summary)}</p>
  <p class="mpce-links">${mpce.links
    .map((link) => `<a href="${escapeHtml(href(link.route))}">${escapeHtml(link.label)} →</a>`)
    .join("")}</p>
  <figure class="wide-figure">
    <iframe id="${MPCE_FRAME_ID}" class="mpce-frame" src="${escapeHtml(href(mpce.embed.src))}" title="${escapeHtml(mpce.embed.title)}" loading="lazy"></iframe>
    <figcaption>${escapeHtml(mpce.note)}</figcaption>
  </figure>
</section>
<section id="learning">
  <div class="section-heading"><h2>DevOps &amp; SRE study board</h2><a href="${href("/devops/")}">Full interactive board →</a></div>
  ${board}
  ${markdown.render(await readFile(path.join(ROOT, "content", "learning.md"), "utf8"))}
  <div id="opensre" class="mpce">
    <div class="section-heading"><h3>${escapeHtml(opensre.heading)}</h3><a href="${escapeHtml(opensre.repo)}">Repository →</a></div>
    <p>${escapeHtml(opensre.summary)}</p>
    <p class="mpce-links">${opensre.links
      .map((link) => `<a href="${escapeHtml(href(link.route))}">${escapeHtml(link.label)} →</a>`)
      .join("")}</p>
    <figure class="wide-figure">
      <iframe id="${OPENSRE_FRAME_ID}" class="mpce-frame" src="${escapeHtml(href(opensre.embed.src))}" title="${escapeHtml(opensre.embed.title)}" loading="lazy"></iframe>
      <figcaption>${escapeHtml(opensre.note)}</figcaption>
    </figure>
  </div>
</section>
<section>
  <h2>Current interests</h2>
  <p class="topic-line">${interests
    .map((topic) => `<a href="${href(`/writing/topics/${slugify(topic.name)}/`)}">${escapeHtml(topic.name)}</a>`)
    .join(" · ")}</p>
</section>
<section id="about">
  <h2>About</h2>
  <p>${escapeHtml(site.about)}</p>
  <p><a href="mailto:${site.email}">Email</a> · <a href="${site.github}">GitHub</a> · <a href="${escapeHtml(site.linkedin)}">LinkedIn</a> · <a href="${href("/CV_Ziyu_Zhao_final.pdf")}">CV (PDF)</a></p>
</section>`;
await writeRoute(
  "/",
  layout({
    title: site.title,
    description: site.description,
    route: "/",
    active: "home",
    body: homeBody,
    script: MPCE_EMBED_SCRIPT_TAG + boardScript + githubScript,
  }),
);

const legacySiteRoute = "/12sqwdwq.github.io/";
const legacyRedirect = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="0; url=/">
  <link rel="canonical" href="${canonical("/")}">
  <link rel="stylesheet" href="${href("/assets/site.css")}?v=${styleVersion}">
  <title>Site moved — ${escapeHtml(site.name)}</title>
</head>
<body>
  <main class="wrap" id="content">
    <header class="page-heading">
      <p class="eyebrow">Address corrected</p>
      <h1>This site has moved.</h1>
      <p>The canonical address is now <a href="${href("/")}">${escapeHtml(`${site.siteUrl}/`)}</a>.</p>
    </header>
  </main>
</body>
</html>
`;
await writeRoute(legacySiteRoute, legacyRedirect);

const redactedNetworkBody = `<header class="page-heading"><p class="eyebrow">Redacted legacy URL</p><h1>JetBrains Remote Development network validation</h1><p>The earlier page at this address rendered a raw diagnostic bundle containing infrastructure-specific identifiers. It has been replaced with a public-safe summary that preserves the troubleshooting method and evidence boundaries.</p><p><a href="${href("/writing/jetbrains-network-validation/")}">Read the redacted notebook entry →</a></p></header>`;
await writeRoute(
  "/docs/html/jetbrains-network-validation/",
  layout({
    title: `JetBrains network validation — ${site.name}`,
    description: "A redacted legacy route for a remote-development download investigation.",
    route: "/docs/html/jetbrains-network-validation/",
    active: "writing",
    body: redactedNetworkBody,
  }),
);

const groups = [...new Set(projects.map((project) => project.group))];
const projectsBody = `<header class="page-heading"><p class="eyebrow">Index</p><h1>Projects</h1><p>Repositories, prototypes, research code, and small experiments. Each page links back to writing associated through frontmatter.</p></header>${groups
  .map(
    (group) => `<section><h2>${escapeHtml(group)}</h2><ul class="project-index">${projects
      .filter((project) => project.group === group)
      .map(
        (project) => `<li><div><a class="project-name" href="${href(`/projects/${project.id}/`)}">${escapeHtml(project.name)}</a><span>${escapeHtml(project.status)}</span>${projectSources(project)}</div><p>${escapeHtml(project.summary)}</p></li>`,
      )
      .join("")}</ul></section>`,
  )
  .join("")}`;
await writeRoute(
  "/projects/",
  layout({
    title: `Projects — ${site.name}`,
    description: "Engineering software, systems tools, research code, and embedded experiments.",
    route: "/projects/",
    active: "projects",
    body: projectsBody,
  }),
);

for (const project of projects) {
  const writing = sorted.filter((article) => article.project === project.id);
  const projectLinks = [...(project.repo ? [{ label: "Repository →", url: project.repo }] : []), ...(project.links ?? [])]
    .map((link) => {
      const target = /^https?:/.test(link.url) ? link.url : href(`/${link.url}`);
      return `<a href="${escapeHtml(target)}">${escapeHtml(link.label)}</a>`;
    })
    .join(" · ");
  const body = `<header class="page-heading"><p class="eyebrow">${escapeHtml(project.status)}</p><h1>${escapeHtml(project.name)}</h1><p>${escapeHtml(project.summary)}</p>${projectLinks ? `<p>${projectLinks}</p>` : ""}</header>${projectImage(project)}
  ${writing.length ? `<section><h2>Writing about this project</h2>${articleList(writing)}</section>` : ""}`;
  await writeRoute(
    `/projects/${project.id}/`,
    layout({
      title: `${project.name} — ${site.name}`,
      description: project.summary,
      route: `/projects/${project.id}/`,
      active: "projects",
      body,
    }),
  );
}

const typeCounts = Object.keys(TYPES).map((type) => ({
  type,
  count: publicArticles.filter((article) => article.type === type).length,
}));
const recentResearchBuild = sorted
  .filter((article) => ["Research Note", "Build Note"].includes(article.type))
  .slice(0, 6);
const writingBody = `<header class="page-heading"><p class="eyebrow">Technical notebook</p><h1>Writing</h1><p>Notes, experiments, and longer writing around systems, engineering software, simulation, and things I am currently trying to understand.</p></header>
<section><h2>Recent</h2>${articleList(sorted.slice(0, 7))}</section>
<section><h2>Featured</h2>${articleList(featured)}</section>
<section><h2>Research / Build Notes</h2>${articleList(recentResearchBuild, { descriptions: false })}</section>
<section><h2>Browse by type</h2><ul class="archive-links">${typeCounts
  .map(
    ({ type, count }) => `<li><a href="${href(`/writing/${TYPES[type]}/`)}">${escapeHtml(type)}</a><span>${count}</span></li>`,
  )
  .join("")}</ul></section>
<section><h2>Topics</h2><ul class="archive-links">${usedTopics
  .map((topic) => {
    const count = publicArticles.filter((article) => article.topics.includes(topic.name)).length;
    return `<li><a href="${href(`/writing/topics/${slugify(topic.name)}/`)}">${escapeHtml(topic.name)}</a><span>${count}</span></li>`;
  })
  .join("")}</ul></section>
<section><h2>Series</h2><ul class="archive-links">${[...seriesMap.entries()]
  .map(
    ([series, entries]) => `<li><a href="${href(`/writing/series/${slugify(series)}/`)}">${escapeHtml(series)}</a><span>${entries.length}</span></li>`,
  )
  .join("")}</ul></section>
<section><h2>All writing</h2>${Object.keys(TYPES)
  .map(
    (type) => `<h3>${escapeHtml(type)}</h3>${articleList(
      sorted.filter((article) => article.type === type),
      { descriptions: false },
    )}`,
  )
  .join("")}</section>
<p class="rss-link"><a href="${href("/writing/rss.xml")}">RSS feed</a></p>`;
await writeRoute(
  "/writing/",
  layout({
    title: `Writing — ${site.name}`,
    description: "A technical notebook of essays, build notes, research notes, and shorter working notes.",
    route: "/writing/",
    active: "writing",
    body: writingBody,
  }),
);

for (const [type, typeSlug] of Object.entries(TYPES)) {
  const entries = sorted.filter((article) => article.type === type);
  const body = `<header class="page-heading"><p class="eyebrow">Content type</p><h1>${escapeHtml(type)}</h1><p>${entries.length} public ${entries.length === 1 ? "entry" : "entries"}.</p></header>${articleList(entries)}`;
  await writeRoute(
    `/writing/${typeSlug}/`,
    layout({
      title: `${type} — Writing — ${site.name}`,
      description: `${type} entries in Ziyu Zhao's technical notebook.`,
      route: `/writing/${typeSlug}/`,
      active: "writing",
      body,
    }),
  );
}

for (const topic of usedTopics) {
  const entries = sorted.filter((article) => article.topics.includes(topic.name));
  const route = `/writing/topics/${slugify(topic.name)}/`;
  const body = `<header class="page-heading"><p class="eyebrow">Topic</p><h1>${escapeHtml(topic.name)}</h1><p>${escapeHtml(topic.description)}</p><p>${entries.length} public ${entries.length === 1 ? "entry" : "entries"}.</p></header>${articleList(entries)}`;
  await writeRoute(
    route,
    layout({
      title: `${topic.name} — Writing — ${site.name}`,
      description: topic.description,
      route,
      active: "writing",
      body,
    }),
  );
}

for (const [series, entries] of seriesMap) {
  const route = `/writing/series/${slugify(series)}/`;
  const body = `<header class="page-heading"><p class="eyebrow">Series</p><h1>${escapeHtml(series)}</h1><p>${entries.length} parts.</p></header>${articleList(entries)}`;
  await writeRoute(
    route,
    layout({
      title: `${series} — Writing — ${site.name}`,
      description: `${series}, a technical notebook series by Ziyu Zhao.`,
      route,
      active: "writing",
      body,
    }),
  );
}

for (const article of publicArticles) {
  const project = article.project ? projectMap.get(article.project) : undefined;
  const series = article.series ? seriesMap.get(article.series) : undefined;
  const part = series ? series.findIndex((entry) => entry.slug === article.slug) + 1 : undefined;
  const related = relatedWriting(article);
  const topicLinks = article.topics
    .map(
      (topic) => `<a href="${href(`/writing/topics/${slugify(topic)}/`)}">${escapeHtml(topic)}</a>`,
    )
    .join(", ");
  const body = `<article>
    <header class="article-heading">
      <p class="eyebrow">${escapeHtml(article.type)}${article.status === "working" ? " · Working" : ""}</p>
      <h1>${escapeHtml(article.title)}</h1>
      <p class="article-description">${escapeHtml(article.description)}</p>
      <p class="entry-meta">${displayDate(article.date)}${article.updated ? ` · updated ${displayDate(article.updated)}` : ""} · <a href="${href(`/writing/${TYPES[article.type]}/`)}">${escapeHtml(article.type)}</a> · ${topicLinks}</p>
      ${
        project
          ? `<p class="relation">Related project: <a href="${href(`/projects/${project.id}/`)}">${escapeHtml(project.name)}</a></p>`
          : ""
      }
      ${
        series
          ? `<p class="relation">Part ${part} of <a href="${href(`/writing/series/${slugify(article.series)}/`)}">${escapeHtml(article.series)}</a></p>`
          : ""
      }
    </header>
    <div class="prose">${article.rendered}</div>
    ${
      article.source_url
        ? `<p class="source-link">Current public source: <a href="${article.source_url}">repository document →</a></p>`
        : ""
    }
  </article>
  <section class="related"><h2>Related writing</h2>${articleList(related, { descriptions: false })}</section>`;
  await writeRoute(
    article.route,
    layout({
      title: `${article.title} — ${site.name}`,
      description: article.description,
      route: article.route,
      active: "writing",
      lang: article.lang ?? "en",
      body,
      article: true,
    }),
  );
}

const rssItems = sorted
  .map(
    (article) => `<item>
  <title>${escapeXml(article.title)}</title>
  <link>${canonical(article.route)}</link>
  <guid isPermaLink="true">${canonical(article.route)}</guid>
  <pubDate>${new Date(`${article.date}T00:00:00Z`).toUTCString()}</pubDate>
  <description>${escapeXml(article.description)}</description>
  <category>${escapeXml(article.type)}</category>
  ${article.topics.map((topic) => `<category>${escapeXml(topic)}</category>`).join("\n  ")}
</item>`,
  )
  .join("\n");
const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
<title>${escapeXml(site.name)} — Writing</title>
<link>${canonical("/writing/")}</link>
<description>${escapeXml("Essays, build notes, research notes, and working technical notes.")}</description>
<language>en</language>
${rssItems}
</channel></rss>\n`;
await writeFile(path.join(ROOT, "writing", "rss.xml"), rss, "utf8");

const contentIndex = publicArticles.map((article) => ({
  title: article.title,
  description: article.description,
  date: article.date,
  updated: article.updated ?? null,
  type: article.type,
  topics: article.topics,
  status: article.status,
  project: article.project ?? null,
  series: article.series ?? null,
  featured: article.featured,
  url: href(article.route),
}));
await writeFile(
  path.join(ROOT, "writing", "content-index.json"),
  `${JSON.stringify(contentIndex, null, 2)}\n`,
  "utf8",
);

const sitemapRoutes = [
  "/",
  "/devops/",
  "/projects/",
  "/writing/",
  ...projects.map((project) => `/projects/${project.id}/`),
  ...publicArticles.map((article) => article.route),
  ...Object.values(TYPES).map((type) => `/writing/${type}/`),
  ...usedTopics.map((topic) => `/writing/topics/${slugify(topic.name)}/`),
  ...[...seriesMap.keys()].map((series) => `/writing/series/${slugify(series)}/`),
];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapRoutes.map((route) => `  <url><loc>${canonical(route)}</loc></url>`).join("\n")}
</urlset>\n`;
await writeFile(path.join(ROOT, "sitemap.xml"), sitemap, "utf8");

console.log(
  `Built ${publicArticles.length} public writing entries, ${usedTopics.length} topic archives, ${Object.keys(TYPES).length} type archives, ${seriesMap.size} series, and ${projects.length} project pages.`,
);
