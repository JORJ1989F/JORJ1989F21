# JORJ1989F21: Apex Rally Beta, Infall and Force Majeure

## December 30, 2026: one copy of each game

Apex Rally Beta was removed from this repo because it was an older copy. The copy in [JORJ1989F32](https://github.com/JORJ1989F/JORJ1989F32) is further along, and the four files only this copy had (`apex.css`, `beta.css` and the DSEG7 font) were added to it first. Force Majeure stays here, and its duplicate in JORJ1989F34 was removed.

**Apex Rally Beta**. Twenty-five rallies, from Finnish gravel to real West Virginia back roads, rebuilt with photographed ground, new woods and a landmark at every rally. Version 0.9.

**Infall**. Fall through a black hole, then race anti-gravity ships through six stages on the far side, or through five free universes with 25 giant areas. Also kept in [JORJ1989A/space](https://github.com/JORJ1989A/space).

**Force Majeure**. A natural disaster simulator with 600 disasters in six places, 100 of them extinction-level events. Set them off, survive them on foot, watch all 600 in order, or export them to MP4. In up to 4K. A copy is kept in [JORJ1989F34](https://github.com/JORJ1989F/JORJ1989F34).

Part of [J@ck's Projects](https://jorj1989f.github.io/JORJ1989F10/).

| Title | Folder | Size | First version |
| --- | --- | --- | --- |
| Infall | `games/infall/` | 4 MB | New |
| Force Majeure | `games/force-majeure/` | 14 MB | New |

## Turn the site on

1. Open **Settings**, then **Pages** in this repository.
2. Under **Branch**, choose **main** and **/ (root)**, then **Save**.
3. After a few minutes it is at https://jorj1989f.github.io/JORJ1989F21/

Each game's folder has a `LICENSES.txt` for the pictures, models, letters and code it uses.

Produced by Jack Orville Rose Jr

## The play box, 4K and the F10 menu

Every game page here loads `games/shared/screen.js` first. It starts the game in a box half as wide and half as high as the screen, sets the picture to 4K detail (full screen is 3840 x 2160, the box is its share of that), and lowers the detail by itself if a game runs slow. Phones and tablets fill the screen and keep the game's own detail.

**Big picture** (fills the window) and **Full screen** are buttons under the box, in the top right corner when there is no box, and Alt+Enter works everywhere. A game with its own box tells `screen.js` about it through `window.Box` (`set()` with either `third` or `mode`).

Press F10, or the button under the box, for the options menu (`games/shared/options.js`): more than 200 settings that work in every game. They cover game speed (slow motion to 8x, pause, frame by frame), shaders and filters (2x to 12x upscaling, SuperEagle, 2xSaI, xBR, CRT screens, palettes, art styles; `games/shared/shaders.js`), world mods for 3D games, sound, key and controller remapping, turbo, on-screen readouts, pictures, video recording and presets. Everything starts as the game was made.

Save states are in the same menu: they keep the game's saved progress in slots in your browser, and can be exported to a file and imported again, for one game or for all of them. Loading one restarts the game from that progress.

Adding a game: put `<script src="../shared/screen.js" data-game="folder-name"></script>` straight after `<head>`.
