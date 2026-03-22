# Warhammer Name Generators

A static web app preserving 110 name generators originally created by the *Realm of Plastic* hobby blog. That site no longer exists, so the generators have been extracted from an archive and rebuilt as a SvelteKit app.

Generators cover Age of Sigmar, Warhammer 40,000, Necromunda, Blood Bowl, Lord of the Rings, and Warhammer Fantasy factions.

## How it works

The original generators were self-contained HTML files with embedded JavaScript — arrays of syllables/words and a function to concatenate them randomly. The extraction script (`scripts/extract.js`) parses those files and produces JSON data files. A small runtime picks a random template branch and fills in tokens from the arrays.

## Development

```sh
npm install
npm run dev
```

## Re-extracting generator data

If you have a copy of the original archive HTML files in `archive/realmofplastic/`:

```sh
node scripts/extract.js
```

This regenerates all JSON files under `src/lib/data/generators/` and the manifest at `src/lib/data/index.json`.

## Building

```sh
npm run build
```

Produces a fully static site in `build/` via `@sveltejs/adapter-static`.
