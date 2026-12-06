# Revelio project page

Project page of *Fantastic Tokens and Where to Edit Them: Fast, Faithful Editing with Sparse Edit Maps*.

Code: [chih-hao-lin/revelio](https://github.com/chih-hao-lin/revelio). Models and demo: the
[Revelio collection](https://huggingface.co/collections/chih-hao-lin/revelio-6b13c56d081f6c966ba889b6) on Hugging Face.

A static site served by GitHub Pages from `main` (`/`). The page is generated, not edited by hand: `index.html`,
`app.js`, `style.css`, `data.js` and `assets/` are built by `website.build_site --public` in the research
repository. `.nojekyll` makes Pages serve the files as they are.

Local preview: any static server with HTTP Range support (needed to seek in the videos), e.g.
`python -m website.serve <this directory> --port 8093` from the research repository.
