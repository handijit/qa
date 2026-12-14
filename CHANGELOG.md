# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the package follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-15

First release: the acceptance gates of Han Dijit's design standard (TASARIM.md section 12) as
tools a Playwright test runs on a browser page or an Electron window.

### Added

- `defineQa`: one typed definition per product (app, routes with tabs and dialogs, tasks,
  forbidden terms, formats, sizes, themes, menu and primary-button markup, sentinel settings,
  discovery, baseline diff, severity overrides), with the standard's defaults filled in.
- `runQa`: the screen tour (every screen × size × theme, screenshots, contact sheet, optional
  pixel diff against a baseline folder), the overflow and clipping checks, the every-button
  sentinel, the click-budget tasks, the text scans, the menu and primary-button rules, and one
  JSON and Markdown report with a severity per finding and an exit code.
- `scanText`, `renderMarkdown`, `assertQaPassed`, `electronHooks`; the defaults
  `DEFAULT_TERMS`, `DEFAULT_ALLOW`, `DEFAULT_FORMATS` and `DEFAULT_VIEWPORTS`.

[Unreleased]: https://github.com/handijit/qa/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/handijit/qa/releases/tag/v1.0.0
