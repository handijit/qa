# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and the package follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [3.28.8] - 2027-01-02

### Fixed

- `layout.overlap` called a row that scrolls under a form's sticky foot (app-kit) text over text: the foot's ground is
  drawn by its `::before`. A ground drawn so under the whole of a placed box is read as its own.

## [3.28.7] - 2027-01-02

### Fixed

- The order probe fell ("Cannot read properties of null") on a block inside a box of `display: contents`, such as the
  "Satır ekle" of a document's editor. What such a box holds is measured among its siblings, as it is drawn.

## [3.28.6] - 2027-01-02

### Changed

- The shared start file of a program ends a failed start with `endFailedStart` (electron 2.10). A program in this form
  only names its engine again; one that still shows the raw error tests every screen.

## [3.28.5] - 2027-01-01

### Fixed

- A part of a UUID in capitals, as an e-document's ETTN is written, was now and then read as a report's code (`AE98-`).
- `tour.target-blocked` looked at the middle of the whole target. Of a card longer than its page that point lay under the
  bar at the window's foot and was called covered; off the screen it was passed over in silence. It is the middle of the
  part that is seen now, inside the window and every box that scrolls around it, and a target of which no part is seen is
  a finding.
- An account's statement without a movement yet was no statement, so its "Bakiye" heading was a finding
  (`text.balance-label`). It is known by its "Tarih" and "Ödenen" columns beside "Bakiye".

## [3.28.4] - 2026-12-31

### Fixed

- The buttons check pressed every tab of the strip, also those that share a name. Two tabs of one name hold the same
  page, so the second press proved nothing, and a screen that opens a tab each time it is shown gave the round one more
  to press after every press. Of the tabs that share a name the first and its close button are pressed; two buttons of a
  page that share a name are still both pressed.

## [3.28.3] - 2026-12-31

### Fixed

- `format.negative-money` took what is left of a day's money for somebody's debt: 4.000,00 TL in and 5.000,00 TL out is
  "-1.000,00 TL" under "Net", and neither borçlu nor alacaklı. The figure is known by its own row: only when "Net" is
  "Tutar" less "Çıkan" to the kuruş, in a table or in the totals under a report. A sign anywhere else is a finding as before.

## [3.28.2] - 2026-12-31

### Fixed

- A program under test that could not start put its error box ("… açılamadı") on the screen of the person at the computer,
  once for every test. `QA_LAUNCH_ARGS` writes the box to the log now.

## [3.28.1] - 2026-12-31

### Fixed

- `layout.tabs-move`: a strip scrolled out of sight was watched from there, and the short page of another tab, which the
  browser takes to its top, read as a strip that moved. The strips are watched from the top of the page.

## [3.28.0] - 2026-12-30

### Added

- `button.unopened`: a screen that did not open when its buttons were to be pressed. The run passed with none of them
  pressed.
- `button.over-limit`: what is over `buttons.maxPerScreen`, with its number and first names. It was left out in silence.

### Changed

- The rows of a table repeat their controls: of a column each wording is pressed once, five of them at most, and all of
  the last row. A product's own selector for it can go.
- `buttons.maxPerScreen` is 200 (it was 40).

### Fixed

- A control of the shell left out by the limit is pressed on the next screen.

## [3.27.6] - 2026-12-30

### Fixed

- `DEFAULT_ALLOW` has "Hesap sahibi", the holder of the firm's own account at a bank (app-kit's "Firma" settings). A product's
  own line for it can go.

## [3.27.5] - 2026-12-29

### Fixed

- The imports of a program with tabs (app-kit 8.35): only the screen on view is read, searched and pressed, not a tab kept
  behind it, and an import left before its end is left by closing its tab ("Sil ve kapat").
- `DEFAULT_ALLOW` has the firm's own accounts at a bank, "Banka hesapları", "Banka hesabı ekle" and "1. banka
  hesabı" (app-kit's "Firma" settings). A product's own lines for them can go.

## [3.27.4] - 2026-12-29

### Fixed

- The button that closes a tab of the strip goes to the tab beside it: its name is the tab that goes, not the screen it
  lands on (`button.wrong-target`).

## [3.27.3] - 2026-12-29

### Fixed

- The strip of open tabs and the bottom bar of a desktop program (`.hd-tab-strip`, `.hd-status-bar`) are the shell's:
  they are no blocks that touch the page between them (`layout.touching-blocks`), and the bar's buttons are pressed and
  its texts read once a run.
- An account's statement may head its running column "Bakiye" and write a collection with its sign: a table where every
  cell of that column says borçlu, alacaklı or "–". Everywhere else `text.balance-label` and `format.negative-money`
  stand as they were.

## [3.27.2] - 2026-12-29

### Fixed

- `layout.touching-blocks` reads the line under a table ("Daha fazla göster") and the strip above it (the chosen rows'
  actions) against what is seen of the table. A table wider than its card scrolls sideways inside it, and its own edges
  were compared: the table's own line was taken for a block set too close.

## [3.27.1] - 2026-12-29

### Fixed

- The watch of the strip of tabs widens the scroll bars with a constructed sheet. A program's policy (`style-src 'self'`)
  refused its `<style>`: every program had a console error of qa's own, and the strip was never watched beside a wide
  scroll bar.

## [3.27.0] - 2026-12-28

### Added

- `format.raw-phone` (high): a paper's preview that writes a Turkish number as it is stored ("+905321112233"), on a
  screen of the tour or after a press. `rawPhones(output)` reads the same from a printed page's HTML and from the bytes
  of an Excel or CSV file, for a program's own tests of its outputs. Another country's number, a link's address and an
  e-invoice's XML are not its business.
- The strip of tabs is watched while every tab of every screen is pressed, once a run, from the first frame after the
  press: `layout.tabs-move` (the strip or a tab moves or changes width; a strip that slides to its chosen tab is no
  move) and `layout.tab-count` (a known count goes while the new one is read).
- The frame of app-kit 8.34 is read with it: `layout.search-moves` (the search in the top bar moves, changes width or
  goes, on a press or from one screen to the next), `layout.second-scroll` (`main` scrolls beside the pane inside it)
  and `layout.pane-gap` (the pane that scrolls does not end where the figures at the foot begin).
- `nav.dialog-left` (high): after every task, and after Enter in a dialog, each open tab left behind is shown again and has
  no dialog open. One that saved and went to another screen without closing first is saved a second time from there.

## [3.26.1] - 2026-12-29

### Fixed

- The imports phase and `leaveTo` know the leave button by its name since app-kit 8.29 ("Sil ve çık"). The question stayed
  open and every import after the first failed. A wizard that is not left is a finding that says so.

## [3.26.0] - 2026-12-28

### Added

- The typing phase types in a searched list whose box is the search field itself (`input[role=combobox]`, ui 4.32). It
  was in neither of the phase's lists, so such a field went untried. A list opened by a button is typed in as before.

## [3.25.2] - 2026-12-28

### Fixed

- Closing a form the run had filled saved it: since ui 4.30 the discard question's main button is "Kaydet ve kapat".
  The button that drops what was typed is pressed by its name; a question without it is answered as before.

## [3.25.1] - 2026-12-28

### Fixed

- A program under test opened its windows over the person's own, though without the focus: they are fully transparent now.
  Screenshots, drawing and Playwright's keys and clicks are as before.

## [3.25.0] - 2026-12-26

### Added

- On trial, `layout.unsaid-cells`: a cell that reads as empty ("Seçin", "–") though its row holds a value, by the mark
  ui's editable cells carry (4.26). `unsaidCells(root)` is the same reading for an engine's own jsdom test.

### Fixed

- `menu.unreachable`: the dialog the tour ended on is closed before the narrow window's menu is looked for; every item
  was reported while one covered the menu's button.
- `layout.cell-alignment`: a painted badge in an editable cell is judged by its own frame, not by the button around it
  that nobody sees.

## [3.24.2] - 2026-12-25

### Fixed

- `contrast.text`: a text inside a closed `<details>` is not judged; it keeps its box and its style, and nobody sees it.
- `layout.panel-primary`: a "Yeni …" button in an aside beside the list (a sale's customer) is not the list's.

## [3.24.1] - 2026-12-24

### Fixed

- A form's sticky foot whose ground is drawn under its content (`::before`, app-kit 8.21) is a band of its card again:
  its button was `layout.card-padding`.

## [3.24.0] - 2026-12-24

### Added

- Rules on trial: new rules are reported apart (`trial`, "Denemedeki kurallar" in the Markdown) and have no say in the
  result until their findings in the real programs are counted. The first five: `overflow.content` (the content pane
  or a dialog slides sideways), `contrast.text` (4.5:1, large text 3:1), `layout.cell-alignment` (a column's title and
  values share no edge), `menu.unreachable` (a menu item out of reach at 1024 px) and `list.cut`.
- The `lists` check, run only when named: the program's lists are answered two rows long (`electronHooks`'
  `limitLists`), and a list that does not say it is cut is `list.cut`.
- `expect` on a route: the rules it breaks on purpose. One it no longer breaks is `tour.expected-missing`.
- `leaveTo`: goes to a menu item from a form that may be filled in. `hasButtonRun`: whether a QA file presses every button.
- mmHg, mg/dL, ng/mL, pg/mL, µIU/mL, mIU/L, "Vitamin B12" and "Kart (TL)" are free in every program.

## [3.23.1] - 2026-12-24

### Fixed

- The Enter check, which may save, runs after the typing: a dialog whose record it settled was no longer there to type in
  (`form.typing-failed`).

## [3.23.0] - 2026-12-24

### Added

- `qaScopes`: phase by phase, a program only looks again (1280 light, 1920 dark) at what its engine's window tested in
  full and tests the rest itself (AGENT_GUIDE §7 "Test düzeni"). It reads the program's definition and sources: one that
  gives its engine more than a name and words tests everything in full, and so does one without a list
  for the installed engine version. The report says why.
- `looks`: the tour's sizes with their themes, where not every pair is wanted.
- `keepScreenList`: writes that list from the passed reports of the engine's window, or of its first program.
- `engineOf` and `engine` in the definition: the report says which engine and version it tested.
- `imports.except`: the kinds not to bring in.
- The report says its `checks`, every `declared` screen, the `imports` tried and what was `testedHere`, or why everything was.

### Changed

- A run removes the earlier `report.json` first: one that breaks off leaves none behind.

## [3.22.0] - 2026-12-24

### Added

- `undeclaredCells(root?)`: the table columns typed by hand (numbers, money, phones) that say neither how their cells
  are edited nor why not, for an engine's own test: `expect(undeclaredCells()).toEqual([])` over each screen it draws.
- `layout.closed-cells` (high): the same over the tour, **only with `rules: { cells: true }`**. No program's gate changes
  until it turns the rule on. Both read the marks of `@handijitcom/ui` 4.24.1; an older table is not read.

### Fixed

- The entry loads under jsdom (`QA_LAUNCH_ARGS` built its path with the page's `URL`).

## [3.21.0] - 2026-12-24

### Added

- ⚠ **`tour.menu-missing` (high): the general tour shows every item of the left menu.** The first tour Yardım lists has a
  step whose target is the menu item itself, for each item, Ayarlar and Yardım included. **A desktop program whose
  general tour leaves an item out fails its gate from this version on**, where it passed before: add the steps
  (`tourTargets.menu("Personel")`) in the engine or the program that owns the tour. A step that only has the item's
  name as its title does not count.

## [3.20.3] - 2026-12-24

### Fixed

- A program launched with `QA_LAUNCH_ARGS` leaves the computer to the person who works on it: its windows open
  without the focus, take neither a key nor a click of the person, are drawn on while another program covers
  them, and the program stays out of the Dock. A letter typed elsewhere could reach a test's field, ⌘W or ⌘Q
  could close its window. Only the launch for the tests changes (`build/quiet.cjs`, loaded with Electron's `-r`);
  the program asks its windows for the focus as before and is answered as if it had it. No change is needed in
  a program whose `args` start with `...QA_LAUNCH_ARGS`, before its folder.

## [3.20.2] - 2026-12-24

### Added

- `SETTINGS_NAMES`: the closed list of Ayarlar the gate knows, for app-kit's test that holds its own to it.

### Fixed

- `settings.unknown-section`: "Belge seçenekleri" and "Görünüm" are sections of Ayarlar (TASARIM §2).
- `button.wrong-target`: the crumb's current step is the page's name, so a link to a record whose heading says
  something else (a work order's number, the vehicle's plate) lands where it says. A link that opens another
  record is still caught.

## [3.20.1] - 2026-12-23

### Fixed

- The line under a table with "Daha fazla göster" (app-kit's `ListCount`) is a part of the table: as wide, right
  under it and set apart by its rule, it is no longer `layout.touching-blocks`.

## [3.20.0] - 2026-12-23

### Fixed

- A chart's table for a screen reader, clipped in a box of one pixel, is no block of the page: reading a
  page with one stopped the tour (`Cannot read properties of null (reading 'right')`).
- A day of the month that opens the day under the same heading is another view, not a toggle to put back.
- A guided tour's card may go to any page: its name says what is learned (`button.wrong-target`).
- A radio chosen by an earlier press the program remembers is not pressed again (`button.no-effect`).

## [3.19.5] - 2026-12-23

### Fixed

- The layout rules are read again when the computer's own cursor came over the page between the shot and
  the reading: a switch's hover fill was a frame 14px from its card's edge (`layout.card-padding`) on a
  screen whose shot shows none.

## [3.19.4] - 2026-12-23

### Fixed

- A field labelled with a note or a coin ("200 TL", a till count's) is no badly written amount; the
  same text anywhere else still is `format.money`.

## [3.19.3] - 2026-12-23

### Fixed

- The typing phase runs right after the tour, before the buttons and the tasks: a task that used up
  the sample's only fitting record left its dialog unable to open, a false `form.typing-failed`.

## [3.19.2] - 2026-12-23

### Fixed

- A notice the screen before left is closed before a screen's controls are read: its "Bildirimi
  kapat" was pressed last, when a press before it had already changed the record the screen opens,
  and was a false `button.failed`.
- "Kaydı aç" (app-kit's board, domain-reminder's list) is a generic verb: landing on the record is
  no `button.wrong-target`.

## [3.19.1] - 2026-12-22

### Fixed

- What a closed `<details>` holds (ui's `Disclosure`) is neither seen nor pressed: its fields were
  `overflow.offscreen-control` findings, and each was pressed until its time ran out.
- A pressed state that opens another screen (a day of a month's calendar, its list) is no
  `button.not-restored`: there is nothing to put back.

## [3.19.0] - 2026-12-22

### Added

- `qaFolder(prefix?)`: a temporary folder for a program's data in a test, gone when the test process
  ends, passed or failed; the folder of a process that was killed is removed by the next run. Every
  program's tests made one with `mkdtemp` and removed none: thirty gigabytes in a day of runs.
  `keepQaFolders(to)` copies them to a failed test's output folder first, without Chromium's caches;
  `removeQaFolders()` removes them at once.

## [3.18.0] - 2026-12-22

### Added

- The `typing` phase: what is typed the moment a dialog opens is kept, its first letter too. Every
  field and searched list of every dialog in `routes` is, in turn, the first one typed in, while the
  drawings of the dialog's own data are held back 150 ms, as on a busy computer. `form.lost-typing`
  (high) names the field and what was left in it; `form.typing-failed` a dialog that could not be
  tried. app-kit 8.4.1 to 8.7.0 lost the first letter in every record dialog; 8.7.1 passes. Runs by
  default; `checks` leaves it out. A field that changes what is typed by its own rule is not told.

## [3.17.0] - 2026-12-22

### Added

- `imports.reversed`: the kinds whose records are closed by a reversal instead of deleted (an expense,
  a payment), with the status their row then has: `{ "treasury.expense": "Geri alındı" }`. Such a
  record may stay in its list after "Geri al", with that status, and must leave the amounts around the
  list as they were before the import.

## [3.16.0] - 2026-12-22

### Added

- The `imports` phase gives every file a second time: the preview must say the records are already
  there (`import.doubled`, high). A customer file imported twice doubled every customer without a
  word. Passes with app-kit 8.6 and engine-kit 2.15; nothing is written the second time.

### Fixed

- An import that stopped before its "Geri al" left its notice on the screen; the next import then met
  two "Geri al" buttons and was reported as failed.

## [3.15.0] - 2026-12-22

### Added

- The `imports` phase: every kind of record the program imports from a file (engine-kit's
  `transfer.import.kinds`) is written from a CSV and from an .xlsx template through the program's own
  wizard, found in its list, taken back with "Geri al" and gone from the list. Give
  `imports: { open }`; `values`, `names` and `lists` where the program alone knows a right value, what
  a record is called or a list's place. No gate had ever run an import: a preview that brought the window down reached users.
- `import.blank` (the window goes white), `import.refused` (the template is turned down),
  `import.failed`, `import.not-listed`, `import.undo-failed` and `import.none` (a desktop program that
  gives no `imports`): all high. An uncaught error on the way is `error.page`, as elsewhere.
- `electronHooks` gives `pickFile`: the file main's next open dialog answers with.
- `@handijitcom/data` (^2.13.0) is an optional peer: it writes the templates.

## [3.14.0] - 2026-12-22

### Added

- `error.load` (high): a screen, a list or a dialog that shows app-kit's failure state ("Bilgiler
  okunamadı. Yeniden deneyin.", a refusal's own sentence) instead of its data. Such a screen looked
  clean before: it has no error in the console and nothing overflows.

## [3.13.0] - 2026-12-22

### Added

- `tour.none` (high): a program that gives no guided tour. The help panel lists none, or a desktop
  run's `tours` phase was given no `tours: { open }`.
- `tour.target-blocked` (high): what a tour's step shows cannot be pressed: it is switched off, or
  something else stands over its middle.

### Fixed

- The lines of a calendar's resource (timeline) view are one chart, not blocks of the page: they are
  no longer `layout.touching-blocks`. Blocks outside the calendar are held to the rhythm as before.

## [3.12.2] - 2026-12-22

### Fixed

- `tours`: a missing step at the end of a tour is `tour.step-missing`. ui waits three seconds for a
  step's screen with the card before it still up; the check pressed on, closed the tour and never
  read that the step was missing. A tour whose forward button leads nowhere is `tour.endless` after
  one wait, not after sixty presses.

## [3.12.1] - 2026-12-22

### Fixed

- A notice's button ("Kapat", "Geri al") whose time runs out between the last reading and the press is no
  longer `button.failed`: the click waited five seconds for a node that was gone. A control that goes away
  anywhere else, and a notice's button that stays and cannot be pressed, are still the finding.

## [3.12.0] - 2026-12-22

### Added

- `layout.row-actions` (medium): the buttons of a last column with no visible name stand at the table's
  right edge.
- `layout.panel-primary` (medium): the "Yeni …" of a tab's small list stands where the page's primary
  does, not in the card. The panel's selector is `rules.listPanel`.
- `tabs.selected-hidden` (high): the chosen tab (`aria-selected`, or `aria-current` in a strip of links)
  is not whole in the part of its strip that is seen. ui 4.18.8 opens a strip on its chosen tab.
- `layout.title-size` (medium): a page's title is as large as on most screens.

## [3.11.0] - 2026-12-22

### Added

- `settings.unknown-section` (high): a section of Ayarlar outside its closed list (TASARIM §2: Firma, Mesaj
  metinleri, Belge serileri, Cihazlar, İçe ve dışa aktarma, Yedekleme, Örnek veri, Lisans). The company's
  section may have the sector's name. Desktop programs; the list's selector is `rules.settings`.

## [3.10.1] - 2026-12-22

### Fixed

- `layout.touching-blocks` and `layout.card-padding` took ui's bulk bar in a card for a toolbar stuck to
  the table and too near the card's edge. The strip of the chosen rows' actions is a part of its table.

## [3.10.0] - 2026-12-22

### Added

- `layout.overlap` (high): visible text or a control drawn over another one. domain-treasury 3.1.2 went out with
  the day end's button over the count's label, seen only by eye; the check finds that screen and passes
  3.1.3's, and finds nothing in ui's gallery of 183 components at 1366 and 390 px. Dialogs, menus, sticky
  headers and badges (placed, on their own ground), a unit or an icon over a field, and what a scroller
  has scrolled away are no findings. With a dialog open the dialog is read.

### Fixed

- `format.money`: a marked amount in another currency ("1.250,00 USD") is well written. Wrong grouping,
  decimals, spacing, a currency sign or "TRY" is still found.

## [3.9.7] - 2026-12-22

### Fixed

- `format.money` took the empty mark "–" of a money column for an amount without its currency.

## [3.9.6] - 2026-12-22

### Fixed

- `layout.touching-blocks` counted what a scroller had scrolled away as drawn above its top: a strip
  over a settings page opened at its fourth card was 999px "too close". A scroller's content is
  measured inside the scroller.

## [3.9.5] - 2026-12-20

### Fixed

- The tour moves the pointer off the page before every shot. A control left under it (the last
  click, or the computer's own cursor resting over the program's window) was photographed and
  measured in its hover state, so a screen gave other pictures and findings from run to run: a
  switch's hover fill was read as a frame 14px from its card's edge (`layout.card-padding`).
  `QaPage` names the `mouse.move` it uses; a Playwright `Page` has it.

## [3.9.4] - 2026-12-20

### Fixed

- The touching-blocks rule leaves a band stuck over the content it scrolls over alone (a settings
  card's sticky save bar): their boxes overlap, so the gap is the scroll position's, not the
  layout's. A long Firma section at 1280×800 was reported as "Logo yükle ↔ Kaydet 1px".

## [3.9.3] - 2026-12-20

### Fixed

- The technical-code rule reads a unit of measure with a lower-case prefix (`kW`, `kWh`, `kV`,
  `kVA`, `mA`, `mAh`, `mV`, `mW`, `kHz`, `kPa`, `hPa`, `dB`, `pH`) as a word: a kombi's
  "Kapasite (kW)" was reported as a camel-case code.

## [3.9.2] - 2026-12-19

### Fixed

- `runQa` empties `<out>/shots` and `<out>/diffs` before it starts: a screen that was renamed or
  removed left its earlier images in the report folder (a program's old Abonelik shots stayed next
  to its Lisans screen).

## [3.9.1] - 2026-12-19

### Changed

- Doc comments, the fixture app and the tests use a license screen ("Lisans", "Anahtar gir") as
  their example instead of a subscription and add-on cards (the license-key model, D43). No rule
  changes.

## [3.9.0] - 2026-12-19

### Added

- **Dates and numbers (TASARIM §9, owner, 18 Dec 2026).** On every screen, size and theme:
  `format.date-locale` (high): a date or time field while the page's language is not Turkish
  ("mm/dd/yyyy" on an English computer); `format.ungrouped-number` (medium): a one-line field whose
  value or placeholder is a bare quantity of four digits or more ("48250" for "48.250"). A field
  labelled as a code, number, year, phone, plate, IBAN, VKN or TCKN, one starting with 0, and one
  marked `data-qa-code` is written as it is.
- `qaLaunchEnv()` and `QA_LAUNCH_ARGS`: a launched program runs in Turkish and Istanbul's time in
  every theme and on every computer (`_electron.launch({ env: qaLaunchEnv(), args: [...QA_LAUNCH_ARGS, …] })`).

## [3.8.2] - 2026-12-18

### Fixed

- The Enter check ran in the middle of the tour; Enter saved (a collection) and the next opening of
  the same dialog failed, which stopped the whole run. Dialogs with a one-line field are noted
  during the tour and checked after it, like the sentinel; a dialog an earlier Enter took away is
  skipped.

## [3.8.1] - 2026-12-18

### Fixed

- `inspectNav` and `inspectForm` read a constant from outside their body; Playwright sends only the
  function into the page, so the tour stopped with "NOT_TEXT is not defined". Both are
  self-contained now; a test rebuilds them from their source and runs them.

## [3.8.0] - 2026-12-18

### Added

- **Back and Enter (owner, 18 Dec 2026, S1 and S2; TASARIM §2 and §5).** On a desktop program:
  `nav.back-missing` (a screen without Back, `rules.back`, default `[data-qa-back]`, app-kit 6),
  `nav.back-history` (once per run: a menu screen, then another, Back must bring the first back:
  the history, not a fixed page), `nav.crumb-arrow` (an icon or an arrow in the crumb,
  `rules.crumb`). On a dialog screen: Enter in its first one-line field must do something
  (`form.enter-no-action`), and a save it refused must leave the focus on the first invalid field
  (`form.enter-focus`). All high. Check families `nav` and `form`.

## [3.7.0] - 2026-12-17

### Added

- **Side-by-side cards keep their actions on one line (`layout.card-actions`).** Cards in one row
  of equal height (a grid of add-ons or plans) whose last block is controls only must end that
  block at the same height: an action row that floats under each card's text instead of sitting
  at the foot is a finding, with the spread in pixels. subscription 2.3.1's Eklentiler cards pin it
  (`margin-top: auto`); without it the row spreads 44 px.

## [3.6.1] - 2026-12-17

### Fixed

- `layout.card-padding` measured a band's own text above and below: a table card's footer line
  ("Prim, Ayın primini hesapla ile onaylanınca …", 16 / 24 px under a line) is the card's band,
  as its children were already; it is measured beside only.

## [3.6.0] - 2026-12-17

### Added

- **Content inside a card keeps the card's padding (`layout.card-padding`, R2, R3).** The
  Eklentiler cards of subscription 2.3.0 had their name, text, price and button on the card's
  border, and nothing flagged it: `layout.bare-content` only asks whether content stands on the
  page's ground (it stood in a card), and `layout.touching-blocks` only measures blocks against
  each other, never against the card around them. Now text, a control or a framed block closer to
  its card's border than the card padding (`rules.cardPadding`, default app-kit's
  `--app-card-padding`; the least of its two values, as TASARIM's "20–24") is a finding, the
  side named. A card is a block with a line all round and the card's corner (`rules.cardRadius`,
  `--hd-radius-md`); a tinted lane is not. A band across the card (a sticky footer, the list's
  count line) is the card's own: what is in it is measured beside only. A table and what a
  scrolling box cuts are left out.
- **A card's heading is a card title (`layout.card-heading`).** A heading below level 1 inside a
  card larger than `rules.cardHeading` (default `--hd-type-title-4-size`, 18 px): the Eklentiler
  card names were the browser's 24 px `h2`.

### Fixed

- **The every-button sentinel failed at random under load ("Tıklanamadı: locator.click: Timeout
  5000ms exceeded" on "Stok hareketleri 97", "Osman Kurt", "İleri").** It tagged a control, then
  hovered it and waited for the screen to settle, and clicked the tag: a screen still drawing
  (its list or counts arriving late from main) redrew in that wait and left the tag on a node it
  had dropped or hidden, and the click waited its whole timeout. 3.2.2 retried only a node that
  had gone; a hidden one still in the document was reported. The tag is now taken after the hover
  and the settle, right before the click, and a node that went away or is no longer drawn when the
  click fails is read and clicked again; a control that is drawn and cannot be clicked is still
  the finding. Menu and tab clicks use the same test.
- **A loading screen counted as settled ("Sekmelerde Tümü yok").** The settle waited for the DOM
  to be still; a screen waiting for its data changes nothing, so under load it was read before
  its tabs and rows came. A drawn `aria-busy="true"` (app-kit's loading skeleton) now holds the
  settle, up to its longest wait.

## [3.5.0] - 2026-12-16

### Added

- **Tour animations are checked.** Each guided-tour step's animation (ui's `TourMotion`,
  `data-tour-motion`) is read as the tour runs: `tour.motion-still` when no loop runs (reduced
  motion excepted), `tour.motion-alike` when two kinds draw the same markup. ui 4.7.2's loops all
  looked alike to the owner; ui 4.7.3 fixes them at the source.

## [3.4.2] - 2026-12-16

### Fixed

- **A dirty form's dialog never closed.** Closing dialogs pressed Escape; a form with changes
  asks "Değişiklikler kaydedilmesin mi?" and Escape there keeps editing (rightly, for a person),
  so the dialog stayed and broke the screens after it. The closer answers that question by its
  confirm (`rules.discardDialog`, default ui 4.7.1's `[data-testid="ui-form-discard"]`).

## [3.4.1] - 2026-12-16

### Fixed

- The tours' list is opened with every dialog closed first (the help panel left open covered its
  own way in, and the click waited 30 s); a tour is named by `data-qa-tour-title` when given.

## [3.4.0] - 2026-12-16

### Added

- **The guided tours** (the owner, 16 Dec 2026; TASARIM §11 "Rehber turları"). `tours: { open }`
  says how to open the tours' list (app-kit's Yardım, `data-qa-tour`); the new `tours` phase
  (in `runQa`'s default checks) runs every tour from a fresh start to its end, reading ui 4.7's
  marks (`data-ui-tour`, `data-tour-missing`, `data-tour-forward`). `tour.step-missing`: a step
  whose target was missing or hidden (the tour passed over it); `tour.empty`, `tour.failed` and
  `tour.endless` (60 steps) for a tour that opens nothing, cannot be run or never ends. All high.

## [3.3.3] - 2026-12-16

### Fixed

- **3.3.2 broke `electronHooks(app)`'s type for a program**: `ElectronMain.dialog` was a record,
  and Electron's `Dialog` has no index signature, so Playwright's `ElectronApplication` was no
  longer a `QaElectronApp`. It is `object` now (the package has no Electron types to check it
  against; the template's and the reference's typecheck do).

## [3.3.2] - 2026-12-16

### Fixed

- **A button that opens a native box had "no effect".** "Excel'e aktar" opens main's save dialog;
  the sentinel heard only the page. `electronHooks` gives `nativeEffects`: main's
  `dialog.showSaveDialog`, `showOpenDialog` and `showMessageBox` (and their `Sync` forms) are
  counted and answered as cancelled at once (a native box would block the run, as an `alert`
  would), and a click that raises the count has an effect. `AppSpec.nativeEffects` takes any
  such count.

## [3.3.1] - 2026-12-15

### Fixed

- `format.plate` read a tyre size ("205/55 R16") as a plate "55 R16": a plate is no part of a
  larger number (after or before `/`, `.`, `,`).
- `link.reference-text` flagged a record's own identity on its own page (the plate on the
  vehicle's page): a value the page's heading holds is the record itself, not another one.

## [3.3.0] - 2026-12-15

The owner's rule (15 Dec 2026, "is bakiye debt?"): a customer's or a party's balance reads
"X TL borçlu", "X TL alacaklı" or "—".

### Added

- `text.balance-label`: "Bakiye" standing alone as a label or column.
- `format.negative-money`: an amount shown with a minus sign ("-1.200,00 TL").
- `rules.balanceExempt`: the screens where both may stand (a till's cash balance, "Kasa"); a
  route's name covers its tabs and dialogs. Both rules are high.

## [3.2.3] - 2026-12-15

### Fixed

- **A go-verb's place.** "Müşteriye git" lands on a customer's page under "Müşteriler", but
  `button.wrong-target` looked for "müşteriye git" there. A label that ends in git, dön or geç
  names its place by the noun without the dative ending ("müşteri").
- **A screen drawn late.** Under load a screen's tabs can come after the first reading; the tour
  and the sentinel now read up to eight times (each after the page settles) before a tab or menu
  item counts as missing, instead of failing at once ("Sekmelerde … yok (görünenler: hiçbiri)").

## [3.2.2] - 2026-12-15

### Fixed

- **A gate that failed at random.** The sentinel and the tour click a control by the tag the
  reading put on its node. Under load a screen's data can arrive after the reading (a list's rows,
  a tab's count); the screen draws those nodes anew, the tag goes with the old node and the click
  waited five seconds for nothing: `button.failed` on a working control (reference "Can Yıldız",
  oto-servis "Tedarikçi siparişleri 2"). A click whose tagged node is gone is now read again and
  made once more on the new node; a control that is there and cannot be clicked, or that does not
  come back, is still the finding. `QaLocator` needs `count()` (Playwright's `Locator` has it).

## [3.2.1] - 2026-12-15

### Fixed

- **The cari words are free** (the owner's cari decision, 15 Dec 2026, UX.md item 8): a
  customer's account is "Hesap" (its tab, "Hesap dökümü", "Hesabı kapalı") and a way to pay is
  "Kart". `DEFAULT_ALLOW` frees exactly these; "Hesaplar", "Hesap seçin", "Cari", "Müşteri kartı"
  are still forbidden.

## [3.2.0] - 2026-12-15

### Added

- `link.reference-text` (the owner's R5, 15 Dec 2026: every reference is a link): a read-only
  value (ui's `ReadOnlyValue`, `data-ui-read-only`) labelled as another record (Müşteri,
  Tedarikçi, Araç, Plaka, Cihaz, Belge, Fatura, İş emri, Sipariş, Tahsilat, Usta, Personel;
  `rules.references`) whose value is not a link. Severity high; check family `link`.

## [3.1.0] - 2026-12-15

The owner's UI order rules (TASARIM §6 R1–R4, 15 Dec 2026), measured on every toured screen.
Each one catches the defects of the oto-servis screens the owner reported.

### Added

- `layout.bare-content` (R2): visible text or a control whose nearest painted background is the
  content pane's ground, outside the page's heading block and the tab list (the invoice's
  "Özet" drew Müşteri, Tarih, Not and the totals on the grey ground).
- `layout.touching-blocks` (R3): a card, table, toolbar, totals block or tab list above another,
  closer than the rhythm; measured between what is drawn, so a padded band is no gap of zero
  ("Kalem ekle" glued to its table, the totals glued under it). The rhythm is a CSS length the
  page resolves (`rules.rhythm`, default `var(--hd-space-4, 16px)`).
- `layout.content-width` (R1): a page's left or right edge differs from most screens at that size
  (the wizard's narrower column).
- `layout.hidden-print` (R4): a screen's menu (`aria-haspopup`) holds Yazdır or PDF while no
  Yazdır button is in sight; each menu button is opened once per screen and closed again.
- `layout.single-tab`: a tab strip of one tab. `layout.clipped-placeholder`: a field's hint
  wider than the field ("İş emri no, plaka, müşteri ya da" cut).
- `rules.content`: the content pane (default `main, [role="main"]`).

## [3.0.0] - 2026-12-15

### Removed

- The menu limit (owner, 15 Dec 2026): the rule `menu.count` and its options `rules.menuMax`
  and `rules.menuExtras`. A desktop sidebar takes any number of items and scrolls them inside
  itself; a window that scrolls instead is still `layout.document-scroll`. A definition that
  passes `menuMax` or `menuExtras` no longer type-checks: drop them.

### Added

- Guard tests: the defaults carry no menu count, and a ten-item menu is no finding.

## [2.6.0] - 2026-12-15

### Changed

- A section list's mark (`aria-current` outside the menu) counts as where a click landed only
  while that section's heading is in view, inside the window and every pane that clips it. A
  settings section marked but scrolled away showed the user nothing and still passed
  `button.wrong-target`.
- Settling waits for scrolling too: a smooth scroll to a chosen section ends before the screen is
  read.

## [2.5.0] - 2026-12-15

### Added

- `genericVerbs` (default: Aç, Düzenle, Göster, Görüntüle, Git, Devam, Geri, Kapat, Kaydet,
  Vazgeç, İleri, Seç): a control with such a name names no screen, so `button.wrong-target`
  does not hold it to one; when it navigates it must still open something (the heading
  changes), as a row's "Aç" opens its record. A `targets` entry still wins.
- The desktop fixture covers a "Tümü" link landing on the list's "Tümü" tab and a row's "Aç"
  opening its record.

## [2.4.1] - 2026-12-15

### Fixed

- `button.wrong-target` no longer flags a control that lands right on a section or tab: besides
  the heading and the menu's current item it accepts any visible item marked
  `aria-current="page"|"true"` (a settings section list) and the selected tab, so
  `targets: { "Abone ol": "Abonelik" }` matches Ayarlar opened on Abonelik.
- A tile's label is read for its name: counts, arrows and link phrases ("Listeyi gör",
  "Tümünü gör", "Tümü") are dropped, so "Açık 0 Listeyi gör →" lands on the list's "Açık" tab.

## [2.4.0] - 2026-12-15

### Added

- `layout.document-scroll` (high), desktop programs: on every screen, size and theme the
  document must not scroll (the shell is exactly the window; only panes scroll). The finding
  gives the excess in px and the deepest element reaching furthest, hidden ones included (an
  absolutely placed, visually hidden input escaping its pane). On the desktop it takes the
  place of `overflow.page`.
- `button.wrong-target` (high): a control whose click moves to another address or menu item
  must land on the screen it names, by heading or current menu item ("Raporlara git" →
  Raporlar); a trailing count is ignored. `targets` declares the others
  (`{ "Abone ol": "Abonelik" }`). A click that only moves the menu highlight counts as an
  effect.
- The inspection reads the visible heading (a program may keep other screens' headings hidden)
  and the current menu item (`aria-current`).

## [2.3.0] - 2026-12-15

### Added

- The every-button sentinel clicks toggles too (native and ARIA checkboxes, switches, radios,
  pressed buttons), judges the click by the state it changed (a native tick changes no
  attribute), then puts the state back: the same control clicked again, or a radio's group's
  chosen one, and checks it is back. A toggle that will not go back is `button.not-restored`
  (high). A setting switched off by the check no longer stays off for the tasks after it.
- A visually hidden native checkbox or radio is clicked through its visible label; its name is
  its label's text, not its value ("on").
- A radio with no chosen one in its group is left unclicked: nothing could put it back.

## [2.2.1] - 2026-12-15

### Fixed

- `runQa` sets the first size and theme before it reads anything. It read the menu at the
  window's starting size, so on a CI runner whose screen caps the window at 1024 px (where
  ui's shell collapses its menu) every route reported its menu item missing.

## [2.2.0] - 2026-12-15

### Added

- The every-button sentinel leaves a control inside `[data-qa-native]` alone: ui (3.26.0 and
  newer) marks the controls whose effect is the operating system's (file picker, print dialog),
  which leave no trace in the page. `buttons.skip` stays for other cases.
- Money marked by ui (`data-qa-kind="money"`: MoneyText, Price, DataTable money cells) is read
  whole and must end with " TL" (`format.money`); an amount without its currency, such as
  "1.068,00", is no longer missed. `TextUnit` takes an optional `kind: "money"`.

## [2.1.0] - 2026-12-15

### Added

- A route's `tabs` (and a `{ menu }` opener) find a counted item by its label alone: an exact
  match first, then the label followed by a count badge only ("Yeni" opens "Yeni 3" and
  "Bekleyen (12)", never "Yeni müşteri"). Counted status tabs are the standard's list pattern
  (TASARIM.md section 3) and their counts change with the data.

## [2.0.0] - 2026-12-15

Fixes from the first pilot on an Electron program (Han Dijit Oto Servis). They change what a
run reports, so the version is a major one; [the README](./README.md#breaking-changes) lists
them.

### Changed

- `electronHooks().setViewport` also lays the page out at the exact size
  (`page.setViewportSize`): the operating system caps a window at the screen's work area, so a
  laptop's 1440 × 900 and 1920 × 1080 shots came out at the screen's height.
- The sentinel leaves a chosen radio (`[role=radio][aria-checked=true]`, a checked radio
  input) alone, like the current page and tab: choosing it again rightly changes nothing.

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

[Unreleased]: https://github.com/handijit/qa/compare/v2.5.0...HEAD
[2.5.0]: https://github.com/handijit/qa/compare/v2.4.1...v2.5.0
[2.4.1]: https://github.com/handijit/qa/compare/v2.4.0...v2.4.1
[2.4.0]: https://github.com/handijit/qa/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/handijit/qa/compare/v2.2.1...v2.3.0
[2.2.1]: https://github.com/handijit/qa/compare/v2.2.0...v2.2.1
[2.2.0]: https://github.com/handijit/qa/compare/v2.1.0...v2.2.0
[2.1.0]: https://github.com/handijit/qa/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/handijit/qa/compare/v1.0.0...v2.0.0
[1.0.0]: https://github.com/handijit/qa/releases/tag/v1.0.0
