# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this project is

A collection of [p5.js](https://p5js.org/) sketches (physics, generative art, games, chaos math, ML demos) published as a static website at https://p5.megadix.it/ with [Pelican](https://getpelican.com/) and [Pico CSS](https://picocss.com/).

There is no Node tooling, bundler, test suite or linter. JavaScript libraries are vendored and loaded with plain `<script>` tags.

## Setup and commands

Windows / PowerShell, with a virtualenv in `venv/`:

```powershell
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

| Task | Command |
|------|---------|
| Dev server with auto-rebuild (http://127.0.0.1:8000) | `pelican content -s pelicanconf.py -lr` |
| Development build | `pelican content -s pelicanconf.py` |
| Production build | `pelican content -s publishconf.py` |

- `make` is not installed on the Windows dev machine. The `Makefile` targets wrap the commands above.
- `tasks.py` is leftover Pelican quickstart boilerplate: `invoke` and `livereload` are not in `requirements.txt`, and its `publish` task refers to SSH settings that are not defined. Don't use it.
- Deployment is manual: production build, then copy `output/` to the host with FTP.
- To check a change, build and open the sketch in a browser with the console visible. A successful Pelican build says nothing about whether the JavaScript works.

## Releases and tags

A release is an archive of the production build, plus a git tag with the same date.

1. Commit everything, then make the production build.
2. Archive `output/` as `releases/YYYY-MM-DD.7z`, with the files inside a `YYYY-MM-DD/` folder (PowerShell, from the project root):

```powershell
$date = Get-Date -Format 'yyyy-MM-dd'
if (Test-Path "releases\$date.7z") { throw "releases\$date.7z already exists" }
$stage = Join-Path ([IO.Path]::GetTempPath()) "p5js-release-$([guid]::NewGuid())"
New-Item -ItemType Directory $stage | Out-Null
Copy-Item output "$stage\$date" -Recurse
$archive = "$PWD\releases\$date.7z"
Push-Location $stage
& "$env:ProgramFiles\7-Zip\7z.exe" a $archive $date
Pop-Location
Remove-Item $stage -Recurse -Force
```

3. Tag the commit that was built as `vYYYY-MM-DD` (lightweight tag) and push it with `main`:

```powershell
git tag "v$date"
git push origin main "v$date"
```

`releases/` is in `.gitignore`: the archives stay local. The old tag `2025-03-14` has no `v`; use the `v` form.

## Layout

- `content/sketches/<category>.md`: section page, front matter only (`template: section`, `section: <category>`); the list is generated
- `content/sketches/<category>/<name>.{html,js}`: one sketch (plus `.frag` if it has its own shader)
- `content/lib/`: vendored p5.js, ml5.js, shared `particle.js` and `shaders/`
- `content/pages/404.html`, `content/root/` (favicons and manifest, copied to the site root), `content/images/`
- `themes/megadix/`: Jinja2 templates and CSS
- `output/`: generated, not committed
- `pelicanconf.py`: base config. `publishconf.py`: production overrides (`SITEURL`, feeds, wipes `output/` first)

Categories are `chaos`, `creative`, `games`, `ml`, `physics`. Their menu order and labels are `SECTIONS` in `pelicanconf.py`.

## Adding a sketch

1. Create `content/sketches/<category>/<name>.html`. Pelican reads it as an article:

```html
<html>
<head>
  <title>My Sketch</title>
  <meta name="date" content="2025-01-01 12:00">
  <meta name="description" content="p5.js sketch: My Sketch">
  <meta name="sketchsrc" content="main/content/sketches/<category>/<name>.js">
</head>
<body>
<p>Description and controls.</p>
<script src="{static}/lib/p5-1.8.0.min.js"></script>
<script src="{static}/sketches/<category>/<name>.js"></script>
</body>
</html>
```

2. Create `<name>.js` in p5 **instance mode** (`let instance = new p5(p => { p.setup = ...; p.draw = ...; });`), as all existing sketches do. Canvas sizes are fixed constants (usually 800x600).
The menu, section page and breadcrumbs pick it up automatically. Add `<meta name="pause" content="false">` to hide the Pause button on a sketch that draws once and stops.

A new category also needs its `.md` section page and an entry in `SECTIONS`.

`sketchsrc` becomes the "Source code" link on GitHub (`templates/article.html`).

## Sketch pages

`templates/article.html` puts the HTML body (description and `<script>` tags) inside the Info dialog. `static/js/site.js` then moves the canvas into `#stage`, where CSS stretches it to the full width, keeping its aspect ratio. It also pauses the sketch while the dialog is open.

HTML controls are optional. Wrap them in one element in the body and name its `id` in `<meta name="custom-controls" content="controls">`: `site.js` moves that element out of the Info dialog, beside the canvas on screens at least 1200px wide and below the toolbar on narrower ones.

A sketch fills the width, limited by the window height. For a different shape on narrow screens, use `const [SCREEN_W, SCREEN_H] = sketchSize([600, 400], [400, 500]);` (`static/js/sketch-size.js`, see `spring.js`) and base positions on those constants.

This relies on every sketch declaring a global `let instance = new p5(...)` and using a single canvas. `site.js` also uses p5 internals (`_setupDone`, `_lastFrameTime`), so check it when adding a new p5 major version.

## Things that are easy to break

- **p5 versions differ per sketch, on purpose.** Each sketch pins its own, so a new p5 release doesn't force updating the old ones. Don't upgrade or unify them unless asked. Most use 1.8.0; `city-flight` uses 1.6.0 (only works with that version, per the comment in its HTML); `brownian-motion` uses 1.9.4; `ml5js-posenet` uses 1.11.3. Changing a version means testing that sketch.
- **`preload()` does not exist in p5 2.x.** It is used by `double-pendulum-chaos`, `mandelbrot-shader`, `particles`, `brownian-motion` and `ml5js-posenet`.
- **Shader resolution**: `gl_FragCoord` counts physical pixels, so pass `[p.width * p.pixelDensity(), p.height * p.pixelDensity()]` to the shader. With `[p.width, p.height]` the image fills only part of the canvas on high-density screens.
- **Shader paths** such as `/lib/shaders/default.vert` are root-absolute, so the site must be served from a domain root and `file://` does not work. `particles`, `brownian-motion` and `ml5js-posenet` share `lib/shaders/Particles.frag`; `sketches/creative/Particles.frag` is an unused identical copy.
- **`ml5js-posenet`** actually uses ml5 `handPose`, not PoseNet. It needs a webcam (HTTPS or localhost) and downloads its model at runtime.
- **URLs** must keep the `.html` extension (`ARTICLE_URL` in `pelicanconf.py`): the live host returns 404 without it.

## Known rough edges

- `PATH_METADATA` in `pelicanconf.py` is not a raw string (`SyntaxWarning` on recent Python).
- `404.html` template loads images from placekitten.com, an external service that may no longer work.
- The `{% assets %}` blocks in `base.html` write to `output/theme/theme/css/` and leave `.webassets-cache` in `output/`.
- A development build does not clean `output/`, so files from other branches can linger there.
