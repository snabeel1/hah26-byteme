# Midsem Radar — design direction

**Who:** a professor or TA the week after midsems, deciding who to reach out to first; and a student opening their own page, a bit anxious, wanting to know "how bad is it, and what do I do now?"

**Feel:** light, calm, Apple-clean. Lots of air, big confident type, one blue accent, colour only where it means something. Serious data, kind words.

**Track:** redesign of a dashboard app (`redesign-existing-projects` lead, `premium` preset, `interface-design` rules, `animate` for motion). Light theme only (projects well for the pitch).

## Why round 1 was rejected (keep avoiding these)
Round 1 (dark navy, periwinkle glow, serif display + Geist) read as "AI-made". Banned from now on:
- dark navy + blue/purple glow backgrounds; decorative radial gradients
- serif display headlines on a dashboard
- icon-in-a-rounded-square on every card header
- small UPPERCASE eyebrow labels (use sentence case, 13–15px, medium, grey)
- numbered step circles; tinted pill badges on everything
- equal 2-column grids repeated down the page with no rhythm change
- Lucide icons (use Phosphor)

## Signature
**The radar.** Every student is a dot; closer to the centre = more likely to struggle. A slow blue sweep glints each dot as it passes. Sits large and open on the canvas next to the hero headline (no card around it). Also the logo mark (app-icon squircle) and the tour.

## Page patterns
- Hero: small grey context line → two-tone `title-xl` headline (ink + `ink-4`) → 18px grey paragraph → big stat numbers that double as filters → one primary pill CTA + one text link.
- Sections: "Step n of N" in accent-ink 14px → `title-lg` heading → 17px grey line. 80px between sections.
- Cards: white, 22px radius, `--shadow-card`, 28px padding, 19px semibold title + 14.5px grey hint. No icons in headers.
- Lists: iOS style, 40px squircle avatars, separators inset past the avatar, hover tint `rgb(0 0 0/.025)`.
- Controls: Apple segmented control (`.segmented` + `.seg-thumb` with a spring layoutId), pill buttons, iOS switch, course chips with a sliding black thumb.
- Status is never colour alone: dot + label (TierBadge), ring position on the radar.

## Tokens (frontend/src/index.css `@theme`)
| Role | Value |
|---|---|
| Canvas / surface / fill / fill-2 / field | `#F5F5F7` · `#FFFFFF` · `#F2F2F5` · `#E8E8ED` · `#F5F5F7` |
| Lines | `rgba(0,0,0,.07)` · strong `.12` |
| Ink (4 levels) | `#1D1D1F` · `#424245` · `#6E6E73` · `#A1A1A6` |
| Accent (one) | `#0071E3` (buttons, sweep), text `#0066CC`, soft `#E8F1FC` |
| Status (validated on white: all six checks PASS) | high `#E0315B` · watch `#C47F00` · ok `#0E9C6E` |
| Type | Inter Variable with optical sizing (`@fontsource-variable/inter/opsz.css`); tabular numbers for data |
| Scale | 12.5 · 13.5 · 14.5 · 15 body · 17 · 19 card title · 24 `title-md` · clamp 28–40 `title-lg` · clamp 40–72 `title-xl`; headings 650 weight, tracking −0.02 to −0.035em |
| Spacing / layout | 4px base; card padding 28px; 80px between sections; page max 1680px, side padding 16 / 32 / 48px |
| Radius | 8 segment · 12 inputs · 14 insets · 22 cards · 28 sheets · pills 999 |
| Depth | layered soft shadows from one top light source (`--shadow-card`, `--shadow-raised`, `--shadow-overlay`); frosted header and tooltips |
| Motion | ease-out `cubic-bezier(.23,1,.32,1)`; springs (bounce 0.12–0.15) for segmented thumbs and sheets; cards rise 14px on scroll-in, once; sweep 6s linear; movement off under `prefers-reduced-motion` |

## Gotchas found while building
- Keep custom CSS inside `@layer base` / `@layer components`; unlayered CSS beats Tailwind utilities and silently breaks `h-*`, `w-*` overrides.
- Hidden tooltips must be `display: none` (with `@starting-style` for the fade); `opacity: 0` ones still widen the layout viewport on phones and push fixed buttons off-screen.
