# Happy New Year 2027 — Interactive Gift Website

A 100% frontend, zero-backend New Year 2027 website built with HTML, CSS, Vanilla JavaScript, HTML5 Canvas, Three.js WebGL, and Chrome IndexedDB (`NewYear2027DB`).

## Pages Included (All Linked Together)
- `newyear.html` — **Combined experience** and default Vercel homepage. It loads the five original pages below as chapters and keeps their shared assets and scripts in use.
- `index.html` — **Midnight Hub**: Live 2027 countdown (with Midnight Celebration preview), love letter card, and animated portal cards.
- `fireworks.html` — **Chapter I: Midnight Fireworks Over the Bay**: Suspension bridge, city lights, sine-wave bay reflections, chrysanthemum & willow fireworks, click-to-launch, and 2027 Finale burst.
- `garden.html` — **Chapter II: A Garden That Never Wilts**: 3D Three.js meadow with spiral-down camera, swaying grass, glowing night-bloom flowers, sunset-to-moonlit-night transition, and fireflies writing in the sky.
- `bouquet.html` — **Chapter III: Forever Bouquet & Blue Morpho**: 3D point-cloud wrapped bouquet of pink stargazer lilies, roses, and satin ribbon with a fluttering iridescent blue morpho butterfly.
- `lanterns.html` — **Chapter IV: Sky Lanterns & 2027 Wishes**: Release glowing sky lanterns with 2027 wishes saved directly in browser IndexedDB.

## Easy Customization (Zero Coding Required)
1. Open the website and click **✎ Edit** in the top navigation bar.
2. Enter her name, your name, love letter, sky message, and ribbon note.
3. Either:
   - Click **Copy Shareable Link** (encodes your personalized message directly into the URL so it loads on her phone!), **or**
   - Click **Download config.js** and replace `js/config.js` before deploying to Vercel.

## Deploy to Vercel in 1 Minute
### Option A: Vercel CLI
```bash
npx vercel --prod
```
### Option B: Vercel Web Dashboard
1. Push this folder to GitHub (or use `npx vercel`).
2. Import the project on [vercel.com](https://vercel.com) with Framework Preset: **Other** (no build command, output directory `.`).
3. The included `vercel.json` serves `newyear.html` at `/`. All five original HTML pages remain deployed and can be edited independently.
4. Share the generated `https://your-site.vercel.app` link on December 31st night!
