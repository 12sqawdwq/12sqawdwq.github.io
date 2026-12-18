# Ziyu Zhao — engineering notebook

Static GitHub Pages site for projects and technical writing.

Live site: <https://ziyu.mnilab.cn/>

## Content model

Edit `content/devops.json` for the five-layer DevOps study board and `content/learning.md` for its reading list. Open a card to pin its prerequisite and follow-on highlights; moving the pointer or keyboard focus leaves them in place. The homepage (`/#learning`) and standalone board (`/devops/`) share browser-local progress independently of MPCE.

Public notebook entries live in `content/writing/`. Each Markdown file requires frontmatter for:

- `title`, `description`, `date`;
- one of `Essay`, `Build Note`, `Research Note`, or `Note`;
- canonical `topics`;
- `status` (`published`, `working`, or `archived`);
- optional `project`, `series`, `series_order`, `featured`, and public `source_url`.

`source` may point to a repository-local public Markdown document. The generator incorporates that body without changing its legacy URL. Draft stubs live in `content-inbox/` and are never emitted. Private staging systems such as Notion do not drive publication directly; a candidate must pass manual evidence and privacy review before it moves into the public collection.

Project pages and Project ↔ Writing links are generated from `content/projects.json`. `repo` is optional, so a project with a private repository can have a page without a link. `image` adds a picture to the homepage and project page; an animated `src` needs a `still` for readers who prefer reduced motion, and a `video` plays automatically without sound, with `src` as its poster and as the still for those readers. The homepage experience, publications, awards and outreach lists come from `content/experience.json`. Type, Topic, Series, RSS, sitemap, related-writing, and homepage indexes are computed rather than hand-maintained.

## Build

Requires Node.js 22 or newer.

```bash
npm ci
npm test
```

Generated HTML is committed because GitHub Pages serves the repository root directly. The only browser scripts are the homepage MPCE iframe sizer and `assets/devops.js` on pages containing the DevOps board. The site uses no framework runtime, analytics, or remote fonts. Text uses JetBrains Mono, served from `assets/fonts/`; the GitHub card, LinkedIn card and study boards keep the system font.

## MPCE embed

The homepage section `#mpce` and the `MPCE` navigation entry are driven by `content/mpce.json`. The board itself is served from the separate MPCE repository at `/MPCE/` on the same origin (embed route `/MPCE/#/embed`), so its mastery progress in `localStorage` is shared with the full MPCE site. `content/site.json` lists `/MPCE/` under `siblingPaths` so the link checker skips targets that are not in this checkout.

See `docs/WRITING_CONTENT_AUDIT.md` for the migration disposition of legacy material.
