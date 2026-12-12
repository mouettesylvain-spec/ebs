# "EBS in five minutes" (the overview video)

The video on the landing page and in *Why EBS* (`site/public/video/ebs-overview.mp4`) is rendered
from this folder. It is an HTML page whose every frame is a pure function of time
(`window.render(t)` in `video.js`), so the capture is exact and repeatable.

| File | What |
| --- | --- |
| `index.html`, `video.js` | the 13 scenes (title, problem, action key, flows, metadata, CAS and domains, early cutoff, results, SLURM, releases, dashboard, integrations, recap) |
| `data.js` | the real numbers and records the scenes show (see below) |
| `assets/*.png` | screenshots of the real dashboard (`web/`) over the same database |
| `capture.mjs` | Playwright: one JPEG per frame, or a few stills to review a scene |

## Watch or edit it live

Open `index.html?play` in a browser (`?play&t=158` starts at the results). Without `play`,
`index.html?t=42` shows one frame.

## Render

```sh
cd site/video
node capture.mjs stills /tmp/stills 20 45 100        # review a few frames
node capture.mjs frames /tmp/frames 30               # ~9 000 JPEGs, ~15 min
docker run --rm -v /tmp/frames:/f -v "$PWD/../public/video:/o" linuxserver/ffmpeg \
  -y -framerate 30 -i /f/%05d.jpg -c:v libx264 -preset slow -crf 24 -pix_fmt yuv420p \
  -movflags +faststart /o/ebs-overview.mp4
docker run --rm -v "$PWD/../public/video:/o" linuxserver/ffmpeg \
  -y -ss 60 -i /o/ebs-overview.mp4 -frames:v 1 -q:v 3 /o/ebs-overview.jpg
```

Chapters for the player are in `site/public/video/ebs-overview.vtt`; keep them in step with the
scene durations in `video.js` (each scene's `dur`).

## Where the data comes from

Measured on 2026-12-12 on one 12-core workstation (WSL2), local executor, slang 11.0 and
Verilator 5.020, with a fresh PostgreSQL database and CAS:

- **Designs**: lint flows (slang and Verilator) over [lowRISC Ibex](https://github.com/lowRISC/ibex)
  (CHERIoT variant, 2 tops, Apache-2.0) and [OpenHW CVA6](https://github.com/openhwgroup/cva6)
  (36 targets, Solderpad Hardware License 0.51). The video shows file names, digests, timings and
  log verdicts only, never design source, and credits both projects. The 50 CVA6 lint failures
  are real (a vendored cache subsystem out of step with some targets) and are shown as such.
- **Runs**: CI-style `ebs build --cache write` on an empty cache, then `ebs build` again, then
  the same tree copied to another path, then one edit to
  `config/target/cv32a60x/rtl_cfg_pkg.sv` (CVA6) and a comment-only edit to `rtl/ibex_alu.sv`
  (Ibex). "Tool time" is the sum of the actions' run times from the `actions` table.
- **Records**: rows of `ebs.builds` and `ebs.action_cache`, a release and a channel created with
  `ebs release create` / `ebs channel set`, and `ebs why` output.
- **SLURM**: `ebs build --executor slurm` against FakeSlurm (`tests/fakes/slurm`), the SLURM
  double the test suite uses; job arrays, the job script and per-action start/end times are its
  real output. No real cluster was involved.
- Hostnames, user paths and the scratch directories are removed from what is shown.
