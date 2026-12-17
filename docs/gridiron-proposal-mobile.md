# Proposed Gridiron addition: phone layout (for 1.1)

Gridiron 1.0.1 targets desktop utility apps. The hub needs six phone patterns Gridiron does not have. Each is built only from existing 1.0.1 tokens and lives in `src/css/gridiron-mobile-proposal.css`, with an `m-` prefix so it cannot collide with Gridiron class names. If you accept them, they move into Gridiron as a `mobile.css` module in 1.1 and the hub switches to the shipped file.

| Pattern | Class | What it does |
|---|---|---|
| App shell | `.m-shell`, `.m-appbar`, `.m-main`, `.m-view` | Full-screen column pinned with `position: fixed; inset: 0` (not `100dvh`, which iOS 26.0 and 26.1 standalone apps report short), with safe-area padding on every edge |
| Bottom tab bar | `.m-tabbar`, `.m-tabbar-item[aria-current=page]` | Thumb-reach tool switcher: icon plus text, accent top rule and selected fill |
| Extra-large tap target | `.m-tap-xl` (+ `.warn`) | The +1 button: fills spare height, at least 3 × control height, display-2 numeral |
| Phone action | `.m-action`, `.m-wide` | 1.5 × control height buttons for gloved, one-handed use |
| Stat strip | `.m-stats`, `.m-stat` | Four compact KPIs in one row (the desktop `.card .num` is too large) |
| Segmented progress | `.m-segbar`, `.m-legend`, `.m-seg-0/1` | Multi-part bar (lots on a trailer) with a text legend so color never carries meaning alone |

| Compact position strip | `.m-mini`, `.m-mini-ends` (+ `.empty`, `.m-seg-0/1`) | 2-row block strip (front to back) with end labels and a text legend; no text in the blocks |
| Tappable list row | `.m-li-tap`, `.m-li-go` | Full-width row button with a caret, for lists that open a detail sheet |
| Tap-to-edit hint | `.m-chip-hint` | Accent text in a panel label that says the panel is editable |

Icon request: 1.0.1 has no house icon either; Home uses i-calendar-blank for now. Tiles: `.m-tile`, `.m-tiles` (large two-line launcher buttons).

Icon request: 1.0.1 has no pencil. An `i-pencil-simple` icon would let "Tap to edit" become icon plus shorter text.

Two token additions would remove the `calc()` multiples used now:

- `--hit-xl`: the large tap minimum (today `calc(var(--control-h) * 1.5)`).
- `--tap-hero`: the hero button minimum (today `calc(var(--control-h) * 3)`).

Toast placement also needs a phone variant (`.m-toasts`) that sits above the tab bar instead of in the bottom-right corner.

## Finding for 1.1: dark chart palette
The dataviz validator fails the lightness band for dark slots 1 (#E69F00) and 2 (#56B4E9) on --color-bg-raised (#161b22). CVD separation, normal-vision separation and contrast all pass. Suggest stepping both darker for dark mode in 1.1.
