---
name: TripSplit
description: Chia tiền du lịch nhóm qua một link chung. Mở link là biết ngay mình nợ ai bao nhiêu, bấm Trả là chuyển.
colors:
  ink: "#1C1B19"
  text-secondary: "#5E5D58"
  white: "#FFFFFF"
  action: "#C4470A"
  action-text: "#A33A07"
  owe-text: "#B42318"
  get-text: "#137A52"
  warn: "#F2A93B"
  paper: "#FFFFFF"
  fill: "#F4F4F1"
  line: "#E4E3DE"
  done: "#E8F3EC"
  attention: "#FFF3E0"
  overlay-sheet: "rgba(28,27,25,.45)"
  overlay-dialog: "rgba(28,27,25,.55)"
  overlay-qr: "rgba(28,27,25,.72)"
  divider: "rgba(28,27,25,.1)"
typography:
  display:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    letterSpacing: "-0.5px"
  headline:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.3px"
  title:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 800
  input:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
  body:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.5
  meta:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.84375rem"
    fontWeight: 400
  caption:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
  caps:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 700
    letterSpacing: "1.5px"
  brand:
    fontFamily: "Nunito, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    letterSpacing: "3px"
rounded:
  sm: "6px"
  md: "10px"
  lg: "12px"
  card: "14px"
  dialog: "18px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "9px"
  md: "12px"
  gutter: "16px"
  section: "26px"
components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "12px"
  button-secondary:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "11px 16px"
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.md}"
    padding: "11px 16px"
  icon-button:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "40px"
  add-button:
    backgroundColor: "{colors.action}"
    textColor: "{colors.white}"
    rounded: "18px"
    size: "58px"
  chip:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "8px 14px"
  chip-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
  input:
    backgroundColor: "{colors.fill}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "12px"
    height: "44px"
  card:
    backgroundColor: "{colors.fill}"
    rounded: "{rounded.card}"
    padding: "16px"
  control-in-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
  notice:
    backgroundColor: "{colors.attention}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "9px 12px"
  header:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  bottom-bar:
    backgroundColor: "{colors.white}"
    textColor: "{colors.text-secondary}"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.lg}"
    padding: "11px 16px"
---

# Design System: TripSplit

## Overview

**Creative north star: Your part first.** Most people open a trip link with one question: "how much do I owe, and to whom?" The answer sits at the top of the first screen, with a button that opens the QR code and the exact amount. Everything else (the expense list, who pays whom, the per-item table) comes after.

**Mood: warm, calm, obvious.** A friendly money app, not a bank dashboard and not a toy. Personality lives in small details: the orange plane logo, the zig-zag receipt edge, the "Chuyện bên lề" cards, casual Vietnamese copy ("Đi chơi cứ vui, tiền nong để app tính"). It never costs a number its readability.

Phone-first: people open a trip from a link in a group chat. Desktop is a wider, two-column version of the same screens, not a different product.

**Anti-references:** a bank dashboard (cold, dense, intimidating) and a generic AI SaaS page (purple gradients, glassy cards, everything centered).

## Colors

**Rule: 8 colours + 2 light backgrounds, one meaning each.** Greys for structure, orange only for actions, green/red only as money text, cream only for "needs attention", soft green only for "good news". A new colour needs a new meaning; reuse before adding.

The palette is "Tangerine": warm greys for structure, **one** orange for action, red and green for money direction. Light-only. Every color is defined once in `lib/colors.js`; never write color codes directly in pages.

- **Ink `#1C1B19`**: main text, dark selected chips, the toast, and the overlay behind popups (45% sheet, 55% dialogs, 72% QR viewer).
- **Text secondary `#5E5D58`**: notes, labels, placeholders, inactive bottom-bar items. 6.6:1 on white, 6:1 on fill.
- **Action `#C4470A`** with white text (4.9:1): **only** the main action. That means the + button, "Trả An" / "Trả" buttons, "Đánh dấu đã chuyển", Save buttons, the active desktop tab underline, and the expense being edited. Never decoration, never errors or debt.
- **Action text `#A33A07`**: orange text for links and the active bottom-bar item (6.6:1 on white, 6:1 on fill).
- **Owe `#B42318`** (red) and **get `#137A52`** (green): the money pair, used **only as text colour** for amounts ("bạn cần chuyển", "được nhận lại", balances). Both pass 4.5:1 on fill. No red or green fills: Bảng chia is spreadsheet-style (black numbers, thin row lines, your column on fill) and only its Số dư row is green/red.
- **Warn `#F2A93B`**: only the warning icon on the dark error toast.
- **Surfaces:** paper `#FFFFFF` is the page. Fill `#F4F4F1` is every card and the controls that sit directly on the page. Your own row or column uses fill on white. Repayments, the copied state and fun facts use plain fill plus a green check where useful; there is no soft-orange surface. Line `#E4E3DE` is borders and dividers.
- **The tonal rule:** a control inside a fill card turns white. Controls use `var(--ctl)`; cards spread `CARD_TONAL`, both from `lib/colors.js`. Popups and sheets are white with fill controls.
- **Done `#E8F3EC`** (soft green): only the "Đã chuyển xong" card after marking a payment and the "Bạn đã cân bằng" card. Green text on it is 4.7:1, secondary text 5.8:1.
- **Attention `#FFF3E0`**: the bank-name reminder, form errors, the panel while editing. The "CHI TRƯỚC" tag is white with a line border and secondary text.

## Typography

One family, **Nunito**, a rounded variable font with full Vietnamese support, self-hosted with `next/font`. All sizes are in `rem`.

| Role | Size | Used for |
|---|---|---|
| Display | 32px / 800 | the home headline, the "your part" amount, the amount on the pay screen |
| Headline | 22px / 800 | the trip name |
| Title | 18px / 800 | section and popup headings, key amounts in rows |
| Input | 16px | every text field (smaller makes iPhone Safari zoom) |
| Body | 15px | list rows, tabs, main buttons, dialog text, empty states |
| Meta | 13.5px | secondary lines, field labels, chips, small buttons |
| Caption | 12px | notes, table headers, tooltips, bottom-bar labels |
| Caps | 11px / 700 | short spaced capital labels only: "CHI TRƯỚC", Bảng chia section labels |

- **Brand** 12px / 600, uppercase, 3px letter spacing, secondary text color: "TRIPSPLIT", always with the orange plane.
- **Amounts** use tabular numbers.

## Layout

Two screens, the same on phone and desktop:

- **Chuyến đi** (home of a trip): the your-part card first (owe: red total + one row per person with an orange "Trả {name}" button; receive: green total + QR status; balanced; or "choose who you are"). Then first-run tips, the itinerary link, and "Khoản chi" with the total and the expense list.
- **Ai trả ai**: the settlement receipt with your own rows first ("Trả" in orange on your rows, "Mở QR" on others'), "Đã chuyển" (recorded repayments, ticked green), QR codes for receivers, overview stats, the per-person table, fun facts, and "Bảng chia từng khoản" as a closed disclosure at the bottom.

- **Phone (under 900px):** one column, 640px max with a 16px gutter. A light header: plane + TRIPSPLIT, trip name, "N người · bạn là X", then a share button and a ··· menu (Cài đặt, Lưu chuyến đi, Trợ giúp). A fixed **bottom bar**: Chuyến đi · big orange + · Ai trả ai. + opens the add-expense bottom sheet.
- **Desktop (900px and up):** 1040px max. Same light header (share button reads "Mời bạn"), then two tabs "Chuyến đi / Ai trả ai" with a 1px divider. Chuyến đi: list on the left, the always-open form on the right (1.35 : 1). Ai trả ai: two equal columns (act on the left, background on the right), Bảng chia full width below.
- **Pay screen:** a bottom sheet on phone, a centered dialog on desktop. Title "Chuyển cho {name}", the amount at 32px with "Copy số tiền", the QR image with "Lưu ảnh QR" (or a no-QR message asking for the account number in the group chat), the bank-name reminder, and the orange "Đánh dấu đã chuyển", which records a VND repayment and reloads.
- **Rhythm:** 6–9px inside groups, 12px between fields, 24–26px above section headings.
- **Tap targets:** at least 44×44px everywhere (invisible tap area in `globals.css`).

## Elevation & Depth

Flat and tonal: no drop shadows.

- **Allowed lines and rings:** the 1px divider under desktop tabs and above the phone bottom bar, the 1px ring around the ··· menu, the 2px orange outline on the expense being edited, the 2px ink focus ring, 1px lines around QR images, the 1px inset hover line on expense rows.
- **Overlays:** ink at 45% (sheets), 55% (dialogs), 72% (QR viewer).

## Shapes

- **Pills (999px):** chips, tags.
- **10px:** inputs and standard buttons. **12px:** list rows, stat tiles, header icon buttons. **14px:** cards. **18px:** dialogs, sheet tops, the + button.
- **Receipt edge:** a zig-zag top on the settlement receipt (keep it).

## Components

- **Buttons:** primary orange with white text (one per region); secondary fill with ink text; disabled/saving fill with secondary text.
- **Header icon buttons:** 40px fill squares with 12px corners. Share turns soft orange with a check when copied.
- **··· menu:** white, 1px line ring, `role="menu"`; focus moves to the first item on open and back to the button on Esc.
- **Bottom bar:** white with a top line; active item in action text with a filled icon; the center + is a 58px orange square.
- **Chips (members):** fill; selected chips are ink with white text and a check (`aria-pressed`).
- **Inputs:** fill, no border, 16px text, a 2px ink focus ring, label above.
- **Expense row:** the whole row is a button; repayments use fill with a green check before "Trả nợ"; the row being edited gets the orange outline.
- **Toasts:** ink. On phone they sit above the bottom bar. Errors add the warn icon and announce themselves.
- **Dialogs:** `role="dialog"`, `aria-modal`, a visible title; focus handled by `components/ModalFocus.js`; Esc closes (except "Bạn là ai").

## Do's and Don'ts

**Do:**
- Answer "how much do I owe, to whom" before anything else on the first screen.
- Keep money readable: red/green amount text, tabular numbers, labels above fields.
- Always show the bank-name reminder next to a QR or an amount to transfer.
- Add new colors to `lib/colors.js` with a role comment; make cards with `CARD_TONAL`.
- Check new screens at 360/375px and 1280px.

**Don't:**
- Use orange for anything except the main action, the + button, Trả buttons, the active desktop tab, or the expense being edited.
- Add a second accent color, drop shadows, or new grey/cream shades.
- Put orange text on the orange-tinted fill other than action text `#A33A07`.
- Set input text below 16px or make a control smaller than its 44px tap area.
- Build a popup without `role="dialog"`, `aria-modal` and a title.
