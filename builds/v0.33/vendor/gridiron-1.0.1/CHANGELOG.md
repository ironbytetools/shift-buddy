# Changelog

## 1.0.1
The design system is now named Gridiron. Name change only: no token, class or API names changed.

## 1.0.0
First stable release. Checklist signed off: 0 lint problems, 0 axe violations, 7 automated suites passing. Token names, class names and the DSChart and DSPanel calls are now a stable interface; renames or removals wait for 2.0.

## 0.10.1
Consistency pass: uniform section headings in every view; progress, switch and count badge use sharp radius tokens; chart text on the type scale; legend alignment; data toolbar select caret fix; spacing literals moved onto the scale.

## 0.10.0
Added: panels.js (DSPanel.open, DSPanel.popover, DSPanel.float, DSPanel.init) and styles for dialog sizes (.dlg with .dlg-sm, .dlg-md, .dlg-lg, .dlg-xl, .dlg-full, .dlg-alert, .dlg-dismiss), side drawers (.drawer, .left, .d-sm, .d-lg), popover panels (.pop), floating panel (.fpanel), settings layout (.settings), About (.about) and task dialog (.task). Tokens --w-dlg-sm, --w-dlg-lg, --w-dlg-xl, --w-drawer-sm, --w-drawer, --w-drawer-lg, --w-fpanel, --w-pop, --h-pop-max, --w-settings-nav, --h-settings, --move-drawer.
Changed: existing dialogs need class="dlg" to get the fixed header and footer with a scrolling body. The toast region needs popover="manual" so toasts stay above open dialogs; call DSPanel.init() once.

## 0.9.0
Added: charts.js (no dependencies) with DSChart.create(host, spec) for line, area, bar, hbar, donut, heat and spark charts; chart styles (.ch*); tokens --chart-ink-on-dark, --chart-ink-on-light, --h-chart, --h-spark, --w-spark, --w-ch-tip.
Changed: light-theme chart slots 2 to 7 reordered (--chart-2 is now olive, 3 purple, 4 green, 5 brown, 6 magenta, 7 teal) so adjacent slots pass the full-color separation check. Apps that hard-coded the old order must update. .stat-val uses proportional figures.
Note: texture fills for print and forced colors are not in this release.

## 0.8.0
Added: time grid for week and day views (.tg, .tg-head, .tg-dayh, .tg-allday, .tad, .tg-body, .tg-gutter, .tg-col, .tev, .tg-now) with tokens --h-hour-s, --h-hour-m, --h-hour-l, --w-gutter, --w-ev-min and --h-tgrid. Forced-colors rules for the time grid.
Note: the Specs view and Annotate toggle are in the demo page only and are not part of the package.

## 0.7.0
Added: accordion, tag and tag input, slider, key-value list, stat tile, empty and error states, avatar, image frame, stepper, command palette, sortable list, kanban board, color picker, leaderboard, diff viewer, month calendar and agenda, date range, timer. Tokens --color-bg-added and --color-bg-removed, plus size tokens --sz-*, --w-* and --h-* for the new components.
Fixed: .seg and .lbl were only in the demo page and are now in components.css.
Note: the tag class is .tag (the demo gallery's .chip is a color swatch and is not part of the package).

## 0.6.0
Added: motion tokens (--motion-flash, --ease-in, --move-enter); entrance animations for menus, popovers, dialogs and toasts; toast fade-out via the .leaving class; .flash for changed values; data-motion on the root element (auto, full, reduced); notification history styles (.nh*).
Changed: reduced motion now also zeroes entrance travel and stops every loop, and is overridable by data-motion. Apps must set data-motion from the user setting and toggle .leaving before removing a toast.

## 0.5.1
Added: .panel in components.css (it was missing). Forms render as a panel with a title and a footer bar for actions.
Changed: light accent and status colors darkened, dark and high-contrast danger lightened, so text reaches 4.5:1 on every surface state; menu bar roles; scoreboard grouping; calendar ARIA value. lint.py now checks contrast against all surface tokens.

## 0.5.0
Added: date, time, number, combobox; banners, button group, split button, breadcrumb, pagination, context menu, undo, scoreboard, file drop. Forced-colors and print layers. Size tokens (--w-*, --h-*) and lint.py. Global [hidden] rule. Table copy as TSV.
Changed: fonts ship as separate files; toasts with actions last 10 s and pause on hover or focus.

## 0.4.0
Documentation: principles, decision log, adoption, versioning, release checklist.

## 0.3.0
Data table, tree, cards, form validation, chart palettes; row-state and chart tokens; user striping setting.

## 0.2.1
Corner radii reduced; raised button edge; bordered Cancel and Discard.

## 0.2.0
App shell, core controls and feedback; --color-on-danger.

## 0.1.0
Tokens: three themes, three densities, type, spacing, motion.
