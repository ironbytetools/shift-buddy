# Proposed Gridiron addition: phone layout (for 1.1)

Gridiron 1.0.1 targets desktop utility apps. The hub needs six phone patterns Gridiron does not have. Each is built only from existing 1.0.1 tokens and lives in `src/css/gridiron-mobile-proposal.css`, with an `m-` prefix so it cannot collide with Gridiron class names. If you accept them, they move into Gridiron as a `mobile.css` module in 1.1 and the hub switches to the shipped file.

| Pattern | Class | What it does |
|---|---|---|
| App shell | `.m-shell`, `.m-appbar`, `.m-main`, `.m-view` | Full-screen column pinned with `position: fixed; inset: 0` (not `100dvh`, which iOS 26.0 and 26.1 standalone apps report short), with safe-area padding on every edge. Installed on iOS 26 the app starts one status bar short; `html{min-height:min(100lvh, calc(100% + env(safe-area-inset-top)))}` under display-mode standalone makes iOS grow it. Never make the fixed shell taller than the viewport: WebKit clips it |
| Bottom tab bar | `.m-tabbar`, `.m-tabbar-item[aria-current=page]` | Thumb-reach tool switcher: icon plus text, accent top rule and selected fill |
| Extra-large tap target | `.m-tap-xl` (+ `.warn`) | The +1 button: fills spare height, at least 3 × control height, display-2 numeral |
| Phone action | `.m-action`, `.m-wide` | 1.5 × control height buttons for gloved, one-handed use |
| Stat strip | `.m-stats`, `.m-stat` | Four compact KPIs in one row (the desktop `.card .num` is too large) |
| Segmented progress | `.m-segbar`, `.m-legend`, `.m-lc-0..7` (v0.14) | Multi-part bar (lots on a trailer) with a text legend so color never carries meaning alone |

| Compact position strip | `.m-mini`, `.m-mini-ends` (+ `.empty`, `.m-lc-0..7`) | 2-row block strip (front to back) with end labels and a text legend; pallet number in each block (v0.14) |
| Tappable list row | `.m-li-tap`, `.m-li-go` | Full-width row button with a caret, for lists that open a detail sheet |
| Tap-to-edit hint | `.m-chip-hint` | Accent text in a panel label that says the panel is editable |

## v0.13 phone patterns (proposed for 1.1)
| Pattern | Classes | Why stock Gridiron doesn't fit the phone |
|---|---|---|
| Phone data table | `.m-table`, `.m-table-head`, `.m-trow`, `.m-trow-cols`, `.m-mrow-cols` | `.dt` is virtualized with fixed 24 to 44 px rows, a fixed height and sideways scroll. The phone table keeps the `.dt-head` look (sunken, uppercase, mono numbers) with full-width tappable rows that grow with content and expand in place. |
| Key/value on phone | `.kv.m-kvp` | `--w-kv-key` (160 px) is half a phone width; keys take 40 percent instead. |
| Status strip | `.shell-status.m-strip` | `.shell-status` needs the desktop shell grid and a fixed 24 px height; here it sits above the tab bar, wraps, and hides on the Count screen so the +1 keeps its space. |
| Steps on phone | `.steps.m-steps` | Stock steps fit; only the label size drops. |

Not used on the phone: `.settings` (side nav too wide), compact density, ghost buttons outside the app bar, breadcrumb links as navigation (too small to tap), badges as buttons.

Icon request: 1.0.1 has no house icon either; Home uses i-calendar-blank for now. Tiles: `.m-tile`, `.m-tiles` (large two-line launcher buttons).

Icon request: 1.0.1 has no pencil. An `i-pencil-simple` icon would let "Tap to edit" become icon plus shorter text.

Two token additions would remove the `calc()` multiples used now:

- `--hit-xl`: the large tap minimum (today `calc(var(--control-h) * 1.5)`).
- `--tap-hero`: the hero button minimum (today `calc(var(--control-h) * 3)`).

Toast placement also needs a phone variant (`.m-toasts`) that sits above the tab bar instead of in the bottom-right corner.

## Finding for 1.1: dark chart palette
The dataviz validator fails the lightness band for dark slots 1 (#E69F00) and 2 (#56B4E9) on --color-bg-raised (#161b22). CVD separation, normal-vision separation and contrast all pass. Suggest stepping both darker for dark mode in 1.1.

## v0.14 lot colors (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Lot color rotation | `.m-lc-0` to `.m-lc-7` | Sets `--seg` to `--chart-1..8` and the ink to the matching `--chart-ink-on-*` so the pallet number in each box stays readable. Used by the trailer strip, segment bar and legend. |

Request: Brad wants 10 rotating lot colors. Add `--chart-9` and `--chart-10` (with ink pairs) in 1.1, validated against the dark and light surfaces. Until then lots rotate through 8, and the legend text carries identity.

## v0.15 launcher (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Mini-app dock | `.m-dock`, `.m-dock-btn` | Replaces `.m-tabbar`. Bottom bar with Home (bordered) and Count (primary, only while a shift runs). Same place on every screen, in thumb reach. |
| Launcher groups | `.m-group`, `.m-tiles`, `.m-tile` | Uppercase muted group label over a two-column tile grid; tile is icon plus title plus one short line. |

`.m-tabbar` and `.m-subtabs` are no longer used by the app.

## v0.18 gauge (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Half-moon gauge | `.m-gauge-card`, `.m-gauge`, `.m-gauge-track`, `.m-gauge-fill(.met)`, `.m-gauge-val`, `.m-gauge-side` | Gridiron has a linear `.progress` only. SVG arc with pathLength 100 and stroke-dasharray; track sunken, fill accent, success when met; value, percent and an icon plus text badge beside it. Stroke width is in viewBox units. |
| Next box | `.m-mini i.empty.next` | Accent outline on the box the next pallet goes into. |

## v0.19 bars (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Bar with reference line | `.m-hbars`, `.m-hbar`, `.m-hbar-l`, `.m-hbar-t` (`i` bar, `u` reference), `.m-hbar-v`, `.m-hbar-ref` | DSChart has no reference line (average, minimum, goal). Label, bar and value on one row, value always in text; reference line labeled under the list. Bar states `.slow`, `.low` (warning) and `.met` (success) always come with text or a badge. |
| Storage meter | `.m-meter` around stock `.progress` | Uses Gridiron progress with progress-meta text. |
| App launcher | `.m-apps`, `.m-app`, `.m-app-ic`, `.m-app-n` | Phone home-screen grid: 4 columns, a square raised icon box (1.3 x hit-min) with a 1.4 x icon-lg glyph in accent, name centered below. A status line under the name appears only for alerts (icon plus text, warning color). Sharp corners kept |

## v0.26 laptop dashboard (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Wide dialog | `--w-dialog-lg` token | The pairing dialog needs two columns (QR and camera). Gridiron has one dialog width (460px); the app uses `calc(var(--w-dialog) * 2)` until a token exists. |
| Icons | `i-laptop`, `i-camera`, `i-qr-code`, `i-wifi` | The Laptop link tile uses `i-terminal` and pairing uses `i-play` as stand-ins. |
| Wallboard type | `--fs-wall` | Room-distance numbers use `calc(var(--fs-display-3) * 1.8)`. A token would make it reusable. |
| Load-time bar with average tick | `.d-tbar` (`i` bar, `b` tick) | Same need as the v0.19 reference-line bars, inline in a table cell. |
| Trailer card | `.d-tcard`, `.d-map`, `i.todo` | Projection card with a pallet map: solid cells are loaded, outlined cells in the lot color are still to load. |

## v0.28 (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Quick button row | `.m-quick`, `.m-quick-btn` | Three equal icon and text buttons at the top of a working screen, 1.1 x hit-min tall. |
| Upright trailer strip | `.m-mini-v`, `.m-mini-end`, `.m-qmap` | The Count trailer strip turned upright: 2 across, front at the top, boxes 0.8 x hit-min tall. (v0.30, replaces the v0.28 outlined map) |
| Dialog tabs | `.m-qtabs`, `.m-qpanel` | Stock `.tabs` stretched to equal widths, 1.1 x hit-min tall, inside a dialog. (v0.29) |
| Facility map | `.dk`, `.dk-door`, `.dk-lane`, `.dk-area` | Grid-placed map with status cells (icon, text and border). Wallboard and editor share it. (v0.31) |
| Wall column chart | `.d-tb` | Columns with direct labels and a dashed goal line at wallboard type sizes. (v0.31) |
| Short wallboard | `html.d-short` | Smaller type steps for windows under 900 high. Gridiron has no height-based density. (v0.31) |

## v0.35 navigation (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Tab bar | `.m-tabbar`, `.m-tabbar-item` | Back in use, replacing the v0.15 Home and Count dock. |
| Back row | `.m-dock`, `.m-dock-btn` | Full-width Back above the tab bar, naming the screen it returns to. |
| Tappable status list | `.m-kvlist`, `.m-kvrow`, `.m-kvrow-l`, `.m-kvrow-v` | Key/value rows at least hit-min tall. Rows that open something are buttons with a caret. |
| Tappable status | `.m-pace-chip`, `.m-sb-go`, `.m-gauge-btn` | Badge, strip item and gauge as buttons with an extended hit area. |
| Icons | `icons/phosphor-proposal.svg` | 17 Phosphor regular icons (2.1.1, MIT) missing from 1.0.1: house, stack-plus, barcode, list-numbers, toolbox, gauge, pause-circle, prohibit, truck-trailer, list-checks, package, note-pencil, calendar-dots, chart-line-up, monitor, file-text, flag-checkered. |

## v0.37 schedule (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Date grid | `.m-cal`, `.m-cal-h`, `.m-cal-d` | Seven columns of tappable dates, 1.2 x hit-min tall. Status is text plus border color. |
| Choice buttons | `.m-pick`, `.m-pick-3`, `.m-pick-b`, `.m-pick-w` | Replaces a select when there are 3 to 5 choices. The chosen one gets a check icon. |
| Stepper | `.m-stepper` | Minus, value, plus for small counts. |
| Value and action row | `.m-pair` | Current value on the left, its Change button on the right. |
| Link row | `.m-linkrow` | Full-width button with a caret that opens a page. |

## v0.38 guided flows (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Step dock | `.m-dock-flow` | Back takes one third and the next action two thirds, in the same place on every step. |
| Step count | `.m-step-n` | "Step 2 of 4" under `.steps` with the labels left out, since four labels do not fit a phone. |
| Button groups with a label | `.m-chipsets`, `.m-chipset` | Labeled rows of quick picks, such as lots from the last shift. |
| Status choice | `.m-radioseg` | Three radio buttons in one row, each with icon and text. |

## v0.40 text and buttons (proposed for 1.1)
| Pattern | Classes | Why |
|---|---|---|
| Semibold buttons | `.btn` | Stock buttons are regular weight and only the primary is semibold. On a phone the two weights side by side look like a mistake. |
| Taller step dock | `.m-dock-flow .m-dock-btn` | Back and Next are the most tapped buttons in a flow, so they match `.m-action` at 1.5 x control height. |
| Icons | `icons/phosphor-proposal.svg` | Four more Phosphor regular icons: qr-code, camera, wifi-high, wifi-slash. They free the play, lock and circling-arrows icons to keep one meaning each. |
| Writing rules | docs/style-guide.md | Gridiron has no text rules. Proposed as a Writing section: sentence case, verb-first buttons, one name per thing, en dash for ranges. |
