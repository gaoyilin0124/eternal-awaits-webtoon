# Eternal Awaits

IAT313 Fall 2026, Project 3: interactive scroll web comic.

Team: Yilin Gao, Siyan Wang, Harry Singh

- Live site: https://gaoyilin0124.github.io/eternal-awaits-webtoon/

## What is in this submission

The complete source code of the website, plus every drawing and audio file it uses.

| What | Where |
|---|---|
| Drawings (scenes, speech bubbles, text panels, title, cover, backdrop, walk-cycle sheet) | `public/art/` |
| Audio (background music + sound effects) | `public/audio/` |
| Audio credits and licenses | `public/audio/CREDITS.txt` (also shown on the site's end credits) |
| Story order: which drawing, bubble and sound appears at each scroll step | `public/story.json` |
| Narration font (Mansalva, SIL Open Font License) | `public/fonts/` |
| Website code (JavaScript + CSS) | `src/` |
| Page shell | `index.html` |

Drawing file names follow the story: `sceneN.jpg` is scene N, `sceneN-dia-*.png` are its speech bubbles
(transparent PNGs on the same canvas as the scene).
