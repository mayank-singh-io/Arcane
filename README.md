# Arcane Awakening

A first-person, single-player 3D magic-casting adventure built with **Three.js**. The island, trees, ruins, runestones, creatures, particles, and spell effects are procedurally generated in JavaScript. There are no backend services and no downloaded art assets.

## Play locally

Because the game uses JavaScript modules, open it through a local web server rather than double-clicking `index.html`.

```bash
# From this folder
python -m http.server 8000
```

Then open <http://localhost:8000>.

## Publish with GitHub Pages

1. Create a new **public** GitHub repository, for example `arcane-awakening`.
2. Upload `index.html`, `styles.css`, `game.js`, and `README.md` to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Choose branch `main` and folder `/ (root)`, then save.
6. After GitHub Pages publishes the site, open the URL shown there. It will usually look like `https://YOUR-USERNAME.github.io/arcane-awakening/`.

The game imports a pinned Three.js module from jsDelivr, so players need an internet connection when loading the page.

## Controls

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Look around |
| `Shift` | Sprint |
| `Space` | Jump |
| `E` | Attune a nearby runestone |
| `1`–`4` | Select primary element |
| `Shift` + `1`–`4` | Select secondary element |
| Left click | Cast the combined spell |
| `Esc` | Pause / release the mouse |

## Elemental magic

- **Fire + Fire:** Flame Bolt
- **Frost + Frost:** Glacial Spear
- **Storm + Storm:** Arc Lightning
- **Nature + Nature:** Verdant Pulse
- **Fire + Frost:** Steam Nova
- **Fire + Storm:** Tempest Spark
- **Fire + Nature:** Wildfire Bloom
- **Frost + Storm:** Shatterstorm
- **Frost + Nature:** Crystal Bloom
- **Storm + Nature:** Thunderroot

Different runes create area effects. Fire applies burning, frost slows, storm briefly stuns, and nature magic restores a little health.

## Notes

- Designed for desktop browsers with WebGL support; a mouse and keyboard are recommended.
- GitHub Pages serves static files only. This game does not require accounts, multiplayer, or a server-side game backend.
- Best score and progression are kept in memory for the current play session. Refreshing the page starts a fresh run.
