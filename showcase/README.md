# BIR-200 showcase

This GitHub Pages site presents BIR-200 as an unofficial editor for the BOSS IR-200. The scroll-led opening moves from a 16-character LCD with an inverted encoder cursor to a hand-built Three.js model, then into a live cabinet editor. The browser demo reuses the desktop workspace, searchable patch library, resizable signal chain and inspector, display settings, and palette from desktop [PR #34](https://github.com/Dava96/bir-200/pull/34). Demo edits operate on a sample patch, and the share link reopens those settings in the demo.

## Preview locally

Use the desktop build prerequisites and Node.js 24. From the repository root, run:

```powershell
wails3 task bindings
npm --prefix frontend ci
Set-Location showcase
npm ci
npm run dev
```

Run `npm run build` in `showcase` to type-check and generate `dist/`. Run `npm run preview` to serve that build.

## Publish with GitHub Pages

The [showcase on GitHub Pages](https://dava96.github.io/bir-200/) uses **GitHub Actions** as its publishing source. The **BIR-200 showcase** workflow builds pull requests for review and publishes changes from `main` and `codex/ir200-showcase`. The showcase branch can publish while the desktop UI and showcase pull requests are under review. The `github-pages` environment allows deployments only from those two branches.

## Media and comparison

The film uses the site’s rotating-character LCD sequence, then a CRT-style power cycle reveals the full BIR-200 workspace from PR #34. The opening uses clicks sampled from a supplied pedal recording and placed at the cursor and character changes. The site offers the same synchronized track through **Play intro with sound**. The film also adds short click cues for the visible controls. USB write and restore use a simulated device, and the patch is shared in a fictional chat. The film closes with a 60/40 side-by-side view of BIR-200 and the installed BOSS IR Loader, followed by a feature checklist.

The source photos informed the 3D enclosure and control placement. The supplied videos served as gesture references. A supplied front-panel photograph is the fallback for browsers without WebGL.

The full-backup benchmark used the same USB-connected IR-200, Windows PC, and destination folder. With each app already connected, timing started when Save was confirmed and ended at the completed .alb file’s last write. The backup included 128 patch slots and 59 populated user IRs. The official BOSS IR Loader 1.0.0 took 301.75 seconds in one timed run. The local BIR-200 build using core commit `5a5b1f9` took 35.55 and 35.53 seconds in two timed runs. The decoded backup data matched across both apps. The video and table show the rounded times from the first timed run in each app.

For the full-restore benchmark, both apps opened the same fresh .alb export from that IR-200. The stored pedal data already matched the file before the runs. BIR-200 checks the full backup and writes only differences, so the result describes restoring an already matching pedal. Timing started when Open was confirmed and ended at each app’s completion indication after its automatic reload. In one timed run per app, BOSS completion was observed between about 163 and 173 seconds and BIR-200 completion between about 73 and 77 seconds. The film and table report about 2 min 50 sec and 1 min 15 sec, respectively.

A fresh export after both restores matched the source .alb byte for byte.
