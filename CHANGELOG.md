# Changelog

What's new in each release of Pagewise. The newest release comes first.

## 0.43.0

Drawn initials, and any Google font for your titles and headings.

### New

- Drawn initials. A paginated note can open with a decorated first letter, either in its opening paragraph or beside its title. You choose where in Settings → Pagewise, under "Drawn initial". It starts off. Each time you open a note, Pagewise picks one of seven styles at random and draws it in your theme's colors.
- Fonts for paginated notes. Pick any Google font for the title and another for the headings, or keep your theme's. Pagewise downloads a font from Google once, when you choose it, and then uses its saved copy. It makes no other connection.

### Improved

- The README now covers the "Match Home Cards" option and how very long notes are shown, and its picture of linked mentions matches the current look.

### Fixed

- Linked mentions no longer load web pictures or other online content that a passage includes as HTML. Pagewise already turned Markdown pictures into plain links, and now treats HTML the same way, so showing a passage never contacts another site.

## 0.42.0

Proper margins and a number on every page, a lighter touch on long notes, and a closer match with Home Cards.

### New

- The Background palette has a "Match Home Cards" option. Turn it on and patterns show as strongly behind your pages as they do in Home Cards, on the same background color. You still choose the pattern yourself.

### Improved

- Pagewise does less work while you read and write. It lays out only the Reading view panes you can see, and it measures each note once per layout instead of twice.
- A very long note, with more than 1,500 paragraphs, headings, lists and other blocks, now shows as one long sheet without page breaks or page numbers.
- Callouts and linked mentions follow your theme's corner rounding, soft shadows and heading style, just as Home Cards does. A linked mention card lifts slightly when you point at it.
- Notes linked from properties now show as small tinted labels, without a box around them.
- The Background palette shows larger previews.

### Fixed

- Every page now shows its number and keeps its full margins at a page break. The space between pages used to cover the bottom of one page and the top of the next, so only the last page showed a number and text began right at the edge of the sheet.

## 0.41.0

Background pictures that change with your theme.

### Improved

- In Home Cards 1.44.0 and later, you can pair a background picture for light mode with one for dark mode. The Background palette offers the pair once, and the page shows the light picture in a light theme and the dark one in a dark theme. With an older Home Cards, the palette lists each picture on its own, as before.

### Fixed

- A page now repaints when only the dark picture or the fade of its background changes. It used to keep the old picture until you chose another background.
- Long background names in the Background palette no longer run into each other. A long name ends with "…", and pointing at the swatch shows it in full.

## 0.40.0

A tidier document toolbar that behaves well as a pane narrows.

### Improved

- The toolbar's buttons are evenly spaced, with even gaps between groups and a divider centred in each gap.
- Menu buttons, such as Headings and Table, show their arrow right beside the icon.
- As a pane narrows, controls move into the More menu in a set order: Background first; then Insert image, Table and Highlight; then the command buttons you and other plugins added, the last one first; then the writing tools; then Back and Forward. Properties stays on the bar until the pane is very narrow.
- A button is never left cut off at the edge of the bar.

### Fixed

- When a pane narrows while a toolbar button has keyboard focus, focus moves to the More menu or the nearest button instead of being lost.
- An open toolbar menu closes when its button moves into More.
- The page-progress ring no longer widens its button.
- The Background button no longer shows in the More menu on a note that is not paginated.

## 0.39.2

### Fixed

- The underline on links inside highlighted text now uses plain CSS that every supported version of Obsidian draws in full.

## 0.39.1

A tidy-up of Pagewise's stylesheet, so it sits better alongside themes and snippets.

### Changed

- Linked mention cards now fill two columns side by side, each card going to the shorter column, so the columns end at about the same height.
- Pagewise's styles no longer force their way past your theme.
- In Reading view, a paginated note now ends with its last page, without the half screen of empty space Obsidian adds below a note.

### Fixed

- A link inside highlighted text now takes the text color with an underline, so it stays easy to read on every highlight color, in dark mode too.
- Building Pagewise from a fresh copy of its code no longer changes the lockfile.

## 0.39.0

Pagewise's first public release. Thanks for trying it.

### New

- Reading view lays out a note as pages, with page breaks and page numbers. Pick A4, A5, US Letter or US Legal, and set your own margins.
- A document toolbar with Back and Forward, headings, lists, bold, italic, highlight in six colors, links, tables and images.
- Add any command as a toolbar button, hide the buttons you never use, and pick from ready-made buttons for nine popular plugins.
- Properties move to the sidebar or fold away on the page, as you prefer.
- Callouts and linked mentions show as tidy cards on paginated notes.
- With Home Cards installed, a Background button paints the space around your pages with Home Cards' patterns.
- With Style Settings installed, choose the colors of the sheets, the background, the cards and the page numbers.
- Other plugins can add buttons to the toolbar. The [toolbar guide](https://github.com/ttangents/obsidian-pagewise/blob/main/docs/TOOLBAR-API.md) shows how.
