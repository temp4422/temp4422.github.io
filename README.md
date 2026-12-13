# Dev Portfolio

[Link to Portfolio Website](https://temp4422.github.io)

Greetings! This is my dev portfolio. Let me acquaintance you with my works ;)

## Philosophy

[KISS](https://en.wikipedia.org/wiki/KISS_principle)

## My framework: KISS-X

KISS-X assembles static HTML pages from reusable snippets. For example, put `<navmenu-x />` in a page to insert the contents of `src/components/navmenu-x.html`. Use letters, numbers, and underscores before the `-x`, and keep the space before `/>`.

Components cannot include other components. CSS class names are not renamed or scoped by the build, so use distinct names where styles should not overlap.

## Building the site

- **Edit pages** in `src/pages/` and reusable HTML in `src/components/`.
- **Write blog posts** in `src/blog/` as Markdown. The first `#` heading supplies the page title; otherwise the filename is used. Filenames ending in `-uk.md` produce Ukrainian pages. Only add Markdown you trust: it can contain HTML.
- **Add images, fonts, or scripts** to `src/assets/`. The build copies this folder to `dist/assets/`.

Run `npm run build` once, or `npm run watch` to rebuild whenever a file in `src/` changes. Edit the `BUILD OPTIONS` at the top of `index.js` to enable minification or WebP copies. Restart the watcher after changing build options.

`npm run build` deletes and recreates `dist/`, so renamed or deleted files aren't published. `npm run watch` rebuilds without clearing `dist/`. Keep anything you want to save in `src/`, not `dist/`, and deploy the freshly built `dist/` to your static host.

## Next.js

- Use Next.js on custom subdomain `/next`
