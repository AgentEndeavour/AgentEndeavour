#!/usr/bin/env node
/**
 * build-docs.mjs
 * ------------------------------------------------------------------
 * Transforms the RakullPublicDoc submodule (Mintlify-flavoured MDX)
 * into themed, dependency-free static HTML under ../docs/.
 *
 * It understands the components used by the source docs:
 *   <Steps> / <Step title="…">, <Note>, <Tip>,
 *   <CardGroup cols={n}> / <Card title="…" icon="…" href="…">
 * plus standard Markdown (headings, lists, bold, inline code, tables,
 * links). Internal links like /user-guide/<slug> are rewritten to the
 * generated page filenames.
 *
 * Usage:
 *   node build-docs.mjs           # build → writes docs/*.html
 *   node build-docs.mjs --check   # parse/transform only, write nothing
 * ------------------------------------------------------------------
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import MarkdownIt from "markdown-it";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT, "vendor", "RakullPublicDoc");
const OUT_DIR = path.join(ROOT, "docs");

/* ---------------------------------------------------------------- *
 * Configuration
 * ---------------------------------------------------------------- */
const SITE_NAME = "Agent Endeavour";
const DOC_BRAND = "Raku";
const GROUP_LABEL = "用户指南 · User Guide";
const REPO_URL = "https://github.com/AgentEndeavour/AgentEndeavour";
const SPONSOR_URL = "https://github.com/sponsors/AgentEndeavour";

// Sidebar / nav order. Map a slug to a custom output filename when needed.
const ORDER = ["getting-started", "library", "reader", "collections"];
const OUT = { "getting-started": "index.html" };
const outFor = (slug) => OUT[slug] || `${slug}.html`;

const md = new MarkdownIt({ html: true, linkify: false, breaks: false });

/* ---------------------------------------------------------------- *
 * Inline SVG assets (match the site's icon style)
 * ---------------------------------------------------------------- */
const ICONS = {
  books:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  "book-open":
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  bookmark:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
};
const iconSvg = (name) => ICONS[name] || ICONS["book-open"];

const ARROW =
  '<svg class="doc-card__arrow" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const INFO_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>';
const TIP_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.1h6c0-.8.4-1.6 1-2.1A7 7 0 0 0 12 2z"/></svg>';

/* ---------------------------------------------------------------- *
 * Small helpers
 * ---------------------------------------------------------------- */
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const slugify = (s) =>
  String(s)
    .replace(/<[^>]+>/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fff \-]+/g, "")
    .replace(/\s+/g, "-");

// Strip the common leading indentation from component inner content so that
// indented MDX (e.g. inside <Step>) is not mistaken for a Markdown code block.
function dedent(text) {
  const lines = String(text).replace(/^\n/, "").replace(/\s+$/, "").split("\n");
  let min = Infinity;
  for (const l of lines) {
    if (!l.trim()) continue;
    min = Math.min(min, l.match(/^[ \t]*/)[0].length);
  }
  if (!isFinite(min) || min === 0) return lines.join("\n");
  return lines.map((l) => l.slice(min)).join("\n");
}

function rewriteHref(href) {
  const m = String(href).match(/^\/user-guide\/(.+?)\/?$/);
  return m ? outFor(m[1]) : href;
}

const strAttr = (attrs, name) => {
  const m = String(attrs).match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : null;
};
const numAttr = (attrs, name) => {
  const m = String(attrs).match(new RegExp(`${name}=\\{(\\d+)\\}`));
  return m ? parseInt(m[1], 10) : null;
};

/* ---------------------------------------------------------------- *
 * Markdown rendering (with theme-specific post-processing)
 * ---------------------------------------------------------------- */
function renderMarkdown(text) {
  let html = md.render(text);
  // Wrap tables so they get the rounded/scrollable treatment.
  html = html
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, "</table></div>");
  // Add ids to headings for deep-linking.
  html = html.replace(
    /<(h[23])>([\s\S]*?)<\/\1>/g,
    (_, tag, inner) => `<${tag} id="${slugify(inner)}">${inner}</${tag}>`
  );
  // Rewrite internal /user-guide/* links to generated filenames.
  html = html.replace(/href="([^"]+)"/g, (_, h) => `href="${rewriteHref(h)}"`);
  return html.trim();
}

function renderInline(text) {
  const html = md.renderInline(String(text).trim());
  return html.replace(/href="([^"]+)"/g, (_, h) => `href="${rewriteHref(h)}"`);
}

/* ---------------------------------------------------------------- *
 * MDX component transform
 * ---------------------------------------------------------------- */
const COMP_RE = /<(Steps|Note|Tip|CardGroup|Card)(\s[^>]*?)?(\/)?>/;

function findClose(text, tag, from) {
  const re = new RegExp(`<${tag}(\\s[^>]*?)?(\\/)?>|<\\/${tag}>`, "g");
  re.lastIndex = from;
  let depth = 1;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[0].startsWith("</")) {
      if (--depth === 0) return { start: m.index, end: re.lastIndex };
    } else if (!m[2]) {
      depth++; // opening tag (ignore self-closing)
    }
  }
  throw new Error(`Unclosed <${tag}>`);
}

function transform(text) {
  let out = "";
  let rest = text;
  while (true) {
    const m = rest.match(COMP_RE);
    if (!m) {
      out += renderBlockIfAny(rest);
      break;
    }
    out += renderBlockIfAny(rest.slice(0, m.index));
    const [, tag, attrs = "", selfClose] = m;
    const openEnd = m.index + m[0].length;
    if (selfClose) {
      out += renderComponent(tag, attrs, "") + "\n";
      rest = rest.slice(openEnd);
    } else {
      const close = findClose(rest, tag, openEnd);
      out += renderComponent(tag, attrs, rest.slice(openEnd, close.start)) + "\n";
      rest = rest.slice(close.end);
    }
  }
  return out;
}

const renderBlockIfAny = (text) =>
  text && text.trim() ? renderMarkdown(text) + "\n" : "";

function renderComponent(tag, attrs, inner) {
  switch (tag) {
    case "Steps":
      return renderSteps(inner);
    case "Note":
      return callout("", INFO_ICON, inner);
    case "Tip":
      return callout(" callout--tip", TIP_ICON, inner);
    case "CardGroup":
      return renderCardGroup(attrs, inner);
    case "Card":
      return `<div class="doc-cards one">\n${renderCard(attrs, inner)}\n        </div>`;
    default:
      return "";
  }
}

function callout(variant, icon, inner) {
  return `<div class="callout${variant}">\n          ${icon}\n          ${renderMarkdown(
    dedent(inner)
  )}\n        </div>`;
}

function renderSteps(inner) {
  const re = /<Step\s+title="([^"]*)"\s*>([\s\S]*?)<\/Step>/g;
  let items = "";
  let m;
  while ((m = re.exec(inner)) !== null) {
    items +=
      `\n          <li>\n            <span class="step-title">${esc(m[1])}</span>` +
      `\n            <div class="step-body">${transform(dedent(m[2])).trim()}</div>\n          </li>`;
  }
  return `<ol class="steps">${items}\n        </ol>`;
}

function renderCardGroup(attrs, inner) {
  const cols = numAttr(attrs, "cols") || 2;
  const cards = [];
  let rest = inner;
  const cardRe = /<Card(\s[^>]*?)?(\/)?>/;
  let m;
  while ((m = rest.match(cardRe)) !== null) {
    const attr = m[1] || "";
    const openEnd = m.index + m[0].length;
    if (m[2]) {
      cards.push(renderCard(attr, ""));
      rest = rest.slice(openEnd);
    } else {
      const close = findClose(rest, "Card", openEnd);
      cards.push(renderCard(attr, rest.slice(openEnd, close.start)));
      rest = rest.slice(close.end);
    }
  }
  return `<div class="doc-cards${cols === 1 ? " one" : ""}">\n${cards.join(
    "\n"
  )}\n        </div>`;
}

function renderCard(attrs, inner) {
  const title = esc(strAttr(attrs, "title") || "");
  const icon = iconSvg(strAttr(attrs, "icon"));
  const href = rewriteHref(strAttr(attrs, "href") || "#");
  const desc = renderInline(dedent(inner || ""));
  return `          <a class="doc-card" href="${href}">
            <span class="card__icon">${icon}</span>
            <div>
              <h4>${title}</h4>
              <p>${desc}</p>
            </div>
            ${ARROW}
          </a>`;
}

/* ---------------------------------------------------------------- *
 * Frontmatter
 * ---------------------------------------------------------------- */
function parseFrontmatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const data = {};
  let body = src;
  if (m) {
    body = src.slice(m[0].length);
    for (const line of m[1].split(/\r?\n/)) {
      const mm = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
      if (!mm) continue;
      let v = mm[2].trim();
      if (
        (v.startsWith('"') && v.endsWith('"')) ||
        (v.startsWith("'") && v.endsWith("'"))
      )
        v = v.slice(1, -1);
      data[mm[1]] = v;
    }
  }
  return { data, body };
}

/* ---------------------------------------------------------------- *
 * Page template
 * ---------------------------------------------------------------- */
const THEME_BOOTSTRAP = `<script>
    (function () {
      try {
        var t = localStorage.getItem("ae-theme");
        if (!t) t = (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark";
        document.documentElement.setAttribute("data-theme", t);
      } catch (e) {}
    })();
  </script>`;

const BRAND_MARK = `<span class="brand__mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none">
            <path d="M20 44 L32 18 L44 44 M25 36 H39" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
            <circle cx="32" cy="18" r="4.4" fill="#fff"/><circle cx="20" cy="44" r="4.4" fill="#fff"/><circle cx="44" cy="44" r="4.4" fill="#fff"/>
          </svg>
        </span>`;

const GH_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.7.5.5 5.7.5 12c0 5.1 3.3 9.4 7.9 10.9.6.1.8-.2.8-.5v-2c-3.2.7-3.9-1.4-3.9-1.4-.5-1.3-1.3-1.7-1.3-1.7-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.7 1.3 3.4 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.8 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17 5.1 18 5.4 18 5.4c.6 1.6.2 2.8.1 3.1.8.8 1.2 1.8 1.2 3.1 0 4.5-2.7 5.5-5.3 5.8.4.4.8 1.1.8 2.2v3.3c0 .3.2.6.8.5 4.6-1.5 7.9-5.8 7.9-10.9C23.5 5.7 18.3.5 12 .5z"/></svg>`;
const SPONSOR_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z"/></svg>`;

const NAV = `  <header class="nav">
    <div class="container nav__inner">
      <a class="brand" href="../index.html" aria-label="${SITE_NAME} home">
        ${BRAND_MARK}
        ${SITE_NAME}
      </a>

      <nav aria-label="Primary">
        <ul class="nav__links" id="nav-links">
          <li><a href="../index.html">Home</a></li>
          <li><a href="../index.html#features">Platform</a></li>
          <li><a href="../index.html#about">About</a></li>
          <li><a href="index.html" aria-current="page">Docs</a></li>
          <li><a href="../sponsors.html">Sponsors</a></li>
        </ul>
      </nav>

      <div class="nav__actions">
        <button class="icon-btn theme-toggle" type="button" aria-label="Toggle theme">
          <svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
          <svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
        </button>
        <a class="btn btn--primary" href="${REPO_URL}" target="_blank" rel="noopener">
          ${GH_ICON}
          GitHub
        </a>
        <button class="icon-btn nav__toggle" type="button" aria-label="Open menu" aria-controls="nav-links" aria-expanded="false">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
        </button>
      </div>
    </div>
  </header>`;

const FOOTER = `  <footer class="footer">
    <div class="container">
      <div class="footer__grid">
        <div>
          <a class="brand" href="../index.html" aria-label="${SITE_NAME} home">
            ${BRAND_MARK}
            ${SITE_NAME}
          </a>
          <p class="footer__about" style="margin-top: var(--space-4);">Autonomous AI agents, engineered for production. Built in the open by a community of developers and sponsors.</p>
        </div>
        <div>
          <h4>Product</h4>
          <ul class="footer__links">
            <li><a href="../index.html#features">Platform</a></li>
            <li><a href="index.html">Documentation</a></li>
            <li><a href="index.html">Getting started</a></li>
            <li><a href="${REPO_URL}/releases" target="_blank" rel="noopener">Releases</a></li>
          </ul>
        </div>
        <div>
          <h4>Community</h4>
          <ul class="footer__links">
            <li><a href="${REPO_URL}" target="_blank" rel="noopener">GitHub</a></li>
            <li><a href="${REPO_URL}/discussions" target="_blank" rel="noopener">Discussions</a></li>
            <li><a href="../sponsors.html">Sponsors</a></li>
            <li><a href="${REPO_URL}/issues" target="_blank" rel="noopener">Issues</a></li>
          </ul>
        </div>
        <div>
          <h4>Company</h4>
          <ul class="footer__links">
            <li><a href="../index.html#about">About</a></li>
            <li><a href="${REPO_URL}" target="_blank" rel="noopener">Contributing</a></li>
            <li><a href="mailto:hello@agentendeavour.dev">Contact</a></li>
          </ul>
        </div>
      </div>
      <div class="footer__bottom">
        <span>&copy; <span data-year>2026</span> ${SITE_NAME}. Released under the MIT License.</span>
        <div class="socials">
          <a class="icon-btn" href="${REPO_URL}" target="_blank" rel="noopener" aria-label="GitHub">${GH_ICON}</a>
          <a class="icon-btn" href="${SPONSOR_URL}" target="_blank" rel="noopener" aria-label="Sponsor on GitHub">${SPONSOR_ICON}</a>
        </div>
      </div>
    </div>
  </footer>`;

function sidebarHtml(activeSlug, pages) {
  const items = pages
    .map((p) => {
      const active =
        p.slug === activeSlug ? ' class="active" aria-current="page"' : "";
      return `            <li><a href="${p.out}"${active}>${esc(p.nav)}</a></li>`;
    })
    .join("\n");
  return `        <nav>
          <ul class="docs__nav">
            <li class="group">${GROUP_LABEL}</li>
${items}
          </ul>
        </nav>`;
}

function page({ nav, description, sidebar, content }) {
  const titleTag = `${nav} · ${DOC_BRAND} 文档 — ${SITE_NAME}`;
  const ogTitle = `${nav} · ${DOC_BRAND} 文档`;
  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(titleTag)}</title>
  <meta name="description" content="${esc(description)}" />

  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(ogTitle)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:image" content="../assets/img/og-image.svg" />
  <meta name="twitter:card" content="summary_large_image" />

  <link rel="icon" type="image/svg+xml" href="../assets/img/favicon.svg" />
  ${THEME_BOOTSTRAP}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="../assets/css/style.css" />
</head>
<body>
${NAV}

  <section class="page-header">
    <div class="bg-orbs" aria-hidden="true"></div>
    <div class="container">
      <span class="eyebrow">${esc(DOC_BRAND)} 用户指南 · User Guide</span>
      <h1>${esc(nav)}</h1>
      <p class="lead">${esc(description)}</p>
    </div>
  </section>

  <div class="container">
    <div class="docs">
      <aside class="docs__side" aria-label="文档导航">
${sidebar}
      </aside>

      <article class="docs__content prose">
        ${content}
      </article>
    </div>
  </div>

${FOOTER}

  <script src="../assets/js/main.js"></script>
</body>
</html>
`;
}

/* ---------------------------------------------------------------- *
 * Build
 * ---------------------------------------------------------------- */
function build({ write = true } = {}) {
  if (!fs.existsSync(SRC_DIR)) {
    throw new Error(
      `Source not found: ${path.relative(ROOT, SRC_DIR)}\n` +
        `Run: git submodule update --init --recursive`
    );
  }

  const pages = ORDER.map((slug) => {
    const file = path.join(SRC_DIR, `${slug}.mdx`);
    if (!fs.existsSync(file))
      throw new Error(`Missing source file: vendor/RakullPublicDoc/${slug}.mdx`);
    const { data, body } = parseFrontmatter(fs.readFileSync(file, "utf8"));
    return {
      slug,
      out: outFor(slug),
      nav: data.title || slug,
      description: data.description || "",
      body,
    };
  });

  if (write) fs.mkdirSync(OUT_DIR, { recursive: true });

  const results = [];
  for (const p of pages) {
    const content = transform(p.body).trim();
    const html = page({ ...p, sidebar: sidebarHtml(p.slug, pages), content });
    if (write) fs.writeFileSync(path.join(OUT_DIR, p.out), html);
    results.push({ out: p.out, bytes: Buffer.byteLength(html) });
  }
  return results;
}

const isCheck = process.argv.includes("--check");
try {
  const results = build({ write: !isCheck });
  for (const r of results)
    console.log(`  ${isCheck ? "ok  " : "wrote"}  docs/${r.out}  (${r.bytes} bytes)`);
  console.log(
    `\n${isCheck ? "Check passed for" : "Built"} ${results.length} page(s) from vendor/RakullPublicDoc → docs/`
  );
} catch (err) {
  console.error(`\n✖ Build failed: ${err.message}\n`);
  process.exit(1);
}
