# Revelio project page

Project page of *Fantastic Tokens and Where to Edit Them: Fast, Faithful Editing with Sparse Edit Maps*.

A static site served by GitHub Pages from `main` (`/`). The page is generated, not edited by hand: `index.html`,
`app.js`, `style.css`, `data.js` and `assets/` are built by `website.build_site --public` in the research
repository. `.nojekyll` makes Pages serve the files as they are.

Local preview: any static server with HTTP Range support (needed to seek in the videos), e.g.
`python -m website.serve <this directory> --port 8093` from the research repository.
