# Riftbound

A bright low-poly third-person action game for the browser, built with Three.js.
Everything (world, hero, enemies, effects) is generated in code: no art files and no server.

## Play locally

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Publish on GitHub Pages

Upload `index.html`, `styles.css`, `game.js` and `README.md` to a public repository, then go to
**Settings → Pages → Deploy from a branch → main / (root)**.

## Controls

| Desktop | Touch | Action |
|---|---|---|
| W A S D | Left thumb | Move |
| Mouse | Right thumb | Camera |
| Left click / J | Hit | Attack (press 3× for a combo) |
| Shift / right click / K | Roll | Dodge roll |
| Space | Jump | Jump |
| Esc / P | II button | Pause |

## Performance

Designed for integrated graphics: no real-time shadows or extra lights, instanced scenery
and particles, capped resolution, and automatic quality lowering below 45 fps.
Graphics can also be set manually in the pause menu.

Progress (scrap, best combo, graphics setting) is saved in the browser.
