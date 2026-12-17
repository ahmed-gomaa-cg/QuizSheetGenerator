# Quiz Sheet Generator

[Open the live app](https://ahmed-gomaa-cg.github.io/QuizSheetGenerator/) · [Download the offline ZIP](https://ahmed-gomaa-cg.github.io/QuizSheetGenerator/Quiz-Sheet-Generator.zip)

For classroom use, extract **Quiz-Sheet-Generator.zip** and open **index.html** directly in a modern Chrome or Edge browser on Windows. Do not open it inside the ZIP. The application does not need Node, Python, a server, an account or a network. See [Guide.txt](Guide.txt) for the Arabic guide. `src/index.html` is a build input, not a standalone copy.

## GitHub Pages setup

1. In the repository, open **Settings → Pages** and select **GitHub Actions** under **Build and deployment → Source**.
2. Push to `main` or open **Actions → Deploy GitHub Pages → Run workflow** and select `main`.
3. Once deployment succeeds, open the live app and download links above. Both are served under `/QuizSheetGenerator/`.

The [Pages workflow](.github/workflows/pages.yml) runs `npm ci` and `npm run build` on Ubuntu with Node.js 24. It then copies `Quiz-Sheet-Generator.zip` into `dist/` and publishes only that directory. The app uses relative asset paths, so no base URL configuration is required.

## Developer setup

Use a recent Node.js with npm and an installed Google Chrome stable (Playwright channel `chrome`). Tested versions and results are in [TEST-REPORT.md](TEST-REPORT.md). From the project root on Windows:

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test
```

Only dependency installation requires registry access or a populated npm cache. Versions are locked in `package-lock.json`. Build uses esbuild to produce one classic browser script with data-URL font faces and an embedded copy of the workbook. It writes `dist/` plus `Quiz-Sheet-Generator.zip` from an explicit list of six files. Equal outputs are not rewritten. Do not edit generated files; rebuild after editing source. No publication step is required.

`npm.cmd test` runs Node unit tests and then tests the **existing release ZIP**, so build first. It extracts to a unique folder under the OS temp directory with Arabic characters and spaces, runs real Chrome headlessly with an offline browser context, and prints results, timing, browser and temporary path. Screenshots, fixture downloads, inspected PDFs and generated ZIPs stay there for review, not in the project. Test input is synthetic. `node tests/spike.js` separately reproduces the initial mixed-script offline PDF proof.

## Source map

| Files | Responsibility |
| --- | --- |
| `src/index.html`, `style.css`, `app.js` | Responsive workspace, validation, count summary, immutable export snapshot and cancellation |
| `src/excel.js`, `roster.js`, `students.js`, `versions.js` | Read-only OOXML parser, row diagnostics, mapping, search, group/section keys |
| `src/layout.js`, `draw.js`, `preview.js`, `pdf.js` | Shared millimetre display list, actual font metrics, preview and PDF 1.7 writer |
| `src/template.js`, `design.js` | Design control schema, validation, explicit save/load and portable JSON |
| `src/names.js`, `export.js`, `download.js` | Windows-safe names, per-page preflight, sequential generation, ZIP and Blob cleanup |
| `tests/unit.js`, `browser.js`, `fixtures.js`, `inspect.js` | Pure logic tests, offline workflow, synthetic OOXML, independent PDF structure/content checks |

The only persistent application state is an explicitly saved versioned design. The roster, workbook and assignments stay in memory. An invalid replacement clears prior state. The browser shapes isolated text runs at 16 pixels/mm (406.4 dpi); the preview and PDF use the same measured runs and geometry. The PDF stores grayscale runs with UTF-16BE `ActualText`, reusing them within a student document. Frames, grade circle, separators and ruling are vector paths. Do not assume full-text search or copy support in every reader.

## Sample and licenses

`assets/Students.xlsx` is the blank template. `Sample.xlsx` and `Example.zip` are separate from the distribution. To reproduce the example, use **Fluid Mechanics**, **20**, **3** pages, **Yes → Assign by Section**, **V1** for A/3, **V2** for A/4 and **V3** for B/3. `First.png` and `Next.png` are renders of the first student's PDF. `tools/workbooks.py` records the generation of both workbooks with openpyxl; it is not run by build or tests. Run it only in a separate empty staging directory containing an `assets` subdirectory if you want to regenerate them.

`dist/LICENSES.txt` and the ZIP contain full licenses for bundled fflate (MIT), Inter and Noto Sans Arabic (SIL OFL 1.1). The interface icons are original inline SVG. Development-only tools are not in the distribution: esbuild (MIT), pdf-lib (MIT) and Playwright Core (Apache-2.0); their license files are in the installed packages. No external resources are fetched by the application.
