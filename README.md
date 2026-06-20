# Agent Endeavour — Website

The official website for **Agent Endeavour**, built as a fast, dependency-free static site and served with **GitHub Pages**. It includes a company introduction, documentation, and a sponsorship page.

> Live site (project page): `https://agentendeavour.github.io/AgentEndeavour/`
> Recommended: deploy at the org root or a custom domain (see [Deployment](#deployment)).

## Pages

| Page | File | Purpose |
| --- | --- | --- |
| Home | `index.html` | Company introduction, platform highlights, mission |
| Docs | `docs/` | Raku user guide — multi-page docs with sidebar |
| Sponsors | `sponsors.html` | Sponsorship tiers, sponsor wall, FAQ |
| Not found | `404.html` | Custom error page |

## Project structure

```text
.
├── index.html            # Landing / company intro
├── sponsors.html         # Sponsorship
├── 404.html              # Custom 404
├── docs/                 # GENERATED docs — built by CI, git-ignored (not committed)
├── vendor/
│   └── RakullPublicDoc/  # Git submodule — source .mdx (the source of truth)
├── tools/
│   ├── build-docs.mjs    # MDX → themed HTML transformer
│   └── package.json      # Build dependency (markdown-it)
├── .nojekyll             # Serve files as-is (skip Jekyll processing)
├── .github/
│   ├── workflows/
│   │   └── deploy.yml    # Push → build docs → deploy to Pages
│   └── FUNDING.yml       # "Sponsor" button on the repo
└── assets/
    ├── css/style.css     # Design system + all components (theme tokens at top)
    ├── js/main.js        # Theme toggle, mobile nav, scroll reveal
    └── img/
        ├── favicon.svg   # Brand mark
        └── og-image.svg  # Social share card
```

## Documentation (submodule + build tool)

The documentation lives in a **separate repository, [RakullPublicDoc](https://github.com/AgentEndeavour/RakullPublicDoc)**, included here as a git **submodule** at `vendor/RakullPublicDoc`. That repo (Mintlify-flavoured `.mdx`) is the single source of truth.

`tools/build-docs.mjs` transforms those `.mdx` files into the themed static HTML under `docs/`. It understands `<Steps>`, `<Note>`, `<Tip>`, `<CardGroup>`/`<Card>`, Markdown tables, and rewrites `/user-guide/*` links to the generated filenames.

> ⚠️ Don't hand-edit files in `docs/` — they are generated and will be overwritten. Edit the source in `RakullPublicDoc` (or the local submodule), then rebuild.

### Clone with the submodule

```bash
git clone --recurse-submodules https://github.com/AgentEndeavour/AgentEndeavour.git
# already cloned without submodules?
git submodule update --init --recursive
```

### Build the docs

```bash
cd tools
npm install          # first time only — installs markdown-it
npm run build        # reads vendor/RakullPublicDoc/*.mdx → writes ../docs/*.html
npm run check        # parse/transform only (CI-friendly), writes nothing
```

### Update the docs to the latest source

`docs/` is **generated, not committed** — CI rebuilds it on every push (see [Deployment](#deployment)). To ship newer docs you only need to advance the submodule pointer and push:

```bash
git submodule update --remote vendor/RakullPublicDoc        # pull newest .mdx
git add vendor/RakullPublicDoc
git commit -m "docs: sync RakullPublicDoc"
git push                                                    # CI builds + deploys
```

To preview locally before pushing, run `npm run build --prefix tools` and open `docs/`.

Adding/removing pages: edit the `ORDER` array near the top of `tools/build-docs.mjs` (the sidebar label and page title come from each file's frontmatter `title`).

## Local preview

It's just static files — open `index.html` directly, or run a tiny server:

```bash
# Python 3
python3 -m http.server 8000

# or Node
npx serve .
```

Then visit <http://localhost:8000>.

## Deployment

This repo **builds and deploys on push** via GitHub Actions ([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). On every push to `main` (or a manual **Run workflow**) CI:

1. Checks out the repo **with the `RakullPublicDoc` submodule**.
2. Installs the build tool (`npm ci` in `tools/`) and runs it (`.mdx` → `docs/`).
3. Assembles the static site into `_site/` (excludes `tools/`, `vendor/`, repo metadata).
4. Uploads it as a Pages artifact and deploys it.

**One-time setup** (required for Actions-based Pages):

1. Repo → **Settings → Pages → Build and deployment**.
2. Set **Source** to **GitHub Actions**, then **Save**.
3. Push to `main` — watch the run under the **Actions** tab.

Your site publishes at `https://agentendeavour.github.io/AgentEndeavour/`.

**Want it at the clean org root** (`https://agentendeavour.github.io/`)?
Rename this repository to `AgentEndeavour.github.io`. All links are relative, so nothing else needs to change.

**Custom domain** (e.g. `agentendeavour.dev`): add a `CNAME` file containing your domain and configure DNS, then set the domain under Settings → Pages.

## Customization

The landing page and design are plain HTML/CSS/JS; the docs are generated (see above).

- **Rebrand colors / fonts**: edit the CSS variables at the top of `assets/css/style.css` (`--accent-1/2/3`, fonts, radii, spacing). Change once, applies everywhere — including the generated docs.
- **Light/dark theme**: the toggle in the navbar persists the choice and respects the system preference. Default theme is set via `data-theme` on the `<html>` tag.
- **Landing / sponsors content**: edit `index.html` and `sponsors.html` directly. Placeholder copy (stats, examples, sponsor logos) is clearly marked and meant to be replaced.
- **Docs content**: edit the `.mdx` source in `RakullPublicDoc`, then run the build tool. The docs page template lives in `tools/build-docs.mjs`.
- **Links**: GitHub URLs point to `github.com/AgentEndeavour/AgentEndeavour` and GitHub Sponsors at `github.com/sponsors/AgentEndeavour`. Update these if your handles differ.
- **Sponsor button**: edit `.github/FUNDING.yml` to enable Patreon, Open Collective, Ko-fi, or custom links.

## License

Released under the [MIT License](LICENSE).
