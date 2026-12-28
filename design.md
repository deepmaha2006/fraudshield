# FraudShield: frontend design spec

> **Updated 2026-12-28.** The landing page has been replaced with the tech frontend (branch `tech-frontend`). The travel / logistics reference below is retired. The new look is documented in `fraudshield-tech-frontend/README.md`: cobalt `#1A1AE6`, ink `#0F1114`, white, alert orange `#FF4B14`, yellow `#FFC247`. Oxanium 700 uppercase headings (variable weight `200..800` for pointer-weight effects), Instrument Sans for body, JetBrains Mono for labels. Square corners, 2 px ink outlines, filled buttons with two cut corners. No travel or logistics references. Everything drawn in code. Files: `css/ft-tech.css`, `css/ft-fx.css`, `css/ft-auth.css`, `js/ft-pref.js`, `js/ft-rules.js`, `js/ft-art.js`, `js/ft-stack.js`, `js/ft-sorter.js`, `js/ft-page.js`, `js/ft-shader.js`, `js/ft-fx.js`.

---

Reference studied (retired): [unitedcarriers.com](https://unitedcarriers.com/) (built by Bearplus on Webflow). Inspected live on 26 Dec 2026 at 1536 × 726, page by page, reading computed styles, stylesheets and animation scripts.
Target project: [github.com/deepmaha2006/fraudshield](https://github.com/deepmaha2006/fraudshield)

**How to read this file**

| Part | What it is |
|---|---|
| A, sections 1 to 7 | What the reference site actually does: measurements, pages, motion |
| B, sections 8 to 13 | The FraudShield design built on that system, page by page |
| C, sections 14 to 17 | Working code, file plan, build order, checklist |

**Units.** The reference sets `html { font-size: 0.5787vw }`, so 1rem is 10px on a 1728px-wide screen and everything scales with the window. Sizes in Part A are written as **design px at 1728**. On a 1536 screen multiply by 0.889.

**What to take and what to leave.** Take the system: grid, scale, rhythm, colour logic, motion. Do not take the logo, photos, truck/crane/ship renders, copy, icons, font files or scripts. Those belong to United Carriers, Bearplus and the font foundries. Everything in Part B and C is new and made for FraudShield.

---

# Part A. The reference site

## 1. The design in one page

1. **One ink, many opacities.** Black `#111` on white. Greys are the same ink at 88, 72, 40, 30, 16 and 10%.
2. **Huge squared uppercase headings, tiny mono labels, almost nothing in between.** 160px numbers sit beside 10px captions.
3. **Two-tone headings.** One part of each big heading is full ink, the other part is ink at 40%.
4. **Hairlines, not boxes.** Structure comes from 1px lines and four tiny corner dots. There are almost no shadows and almost no rounded corners. Only buttons are round, and they are full pills.
5. **Colour arrives as light.** Blue and orange show up as glow, horizon gradients and hover, not as painted panels.
6. **One object carries the story.** On the home page a container is lifted, loaded, driven, shipped and flown as you scroll. Text is hung around that object.
7. **Everything technical is made of dots.** Globe, map, icons, corners, menu mark and footer logo all share the dot language.

## 2. Measured foundations

### 2.1 Colour

| Role | Value | Where |
|---|---|---|
| Ink | `#111111` | text, dark sections, filled buttons |
| Paper | `#FFFFFF` | default background |
| Mist | `#F4F4F4` | alternate sections, article cards |
| Card hover | `#DBDBDB` | article cards |
| Primary blue | `#0016CB` | map dots, text-wipe edge, gradients |
| Secondary orange | `#FF5500` | filled-button hover, globe arcs and nodes |
| Text steps | ink at 88 / 72 / 40 / 16% | sub, soft, note, disabled |
| Border steps | ink at 10 / 20 / 30% | light, main, bold |
| Form error | `#DF2020` | input line |
| Icon base dot | `#373737` | unlit icon dots |

Dark sections flip the ladder to white at 70, 60, 50 and 24%.

### 2.2 Type

| Family | Weights | Job |
|---|---|---|
| BT Steinhart (squared grotesque) | 500, 700 | headings, names, menu. Always uppercase |
| Helvetica Neue | 400, 500 | paragraphs, form text, FAQ questions |
| BT Steinhart Mono | 400 | buttons, nav, dates, tags, captions. Always uppercase |

| Style | Desktop | ≤ 991px | ≤ 767px | Line height |
|---|---|---|---|---|
| H0 (statistics) | 160 | 11.2rem | 9.6rem | 1.05 |
| H1 | 96 | 6rem | 4.8rem | 1.05 |
| H2 | 72 | 4.4rem | 3.6rem | 1.05 |
| H3 | 56 | 4.8rem | n/a | 1.05 |
| H4 | 40 | 2.4rem | 2.4rem | 1.05 |
| H5 | 32 | 2rem | 2rem | 1.1 |
| H6 | 24 | 2rem | 1.6rem | 1.1 |
| Lead | 28 / 500 | 24 | 20 | 1.2 |
| Body | 16 | 16 | 14 to 16 | 1.2 |
| Small | 14 | 14 | 12 to 14 | 1.3 |
| Mono | 12 / 10 / 9 | same | 10 / 9 | 1.4 |

The home hero title is larger than H1: three lines filled a 600 × 269px box at 1536, about 100 design px per line. Root size switches to `1.009vw` under 992px and `2.5445vw` under 768px. Letter spacing is normal almost everywhere.

### 2.3 Grid

| | Desktop | Tablet ≤ 991 | Phone ≤ 767 |
|---|---|---|---|
| Columns | 16 | 8 | 4 |
| Side padding | 40 | 2.4rem | 1.6rem |
| Gutter | 20 | 2rem | 1.6rem |

The column starts used again and again are what make every page feel related:

| Start | Holds |
|---|---|
| Column 1 | section title, sidebar index, small photo, FAQ title |
| Column 5 | main content: testimonials, news list, FAQ list, footer links, menu |
| Column 9 | second heading block, lead text (About, Services, Careers) |
| Column 11 | right-hand proof: intro text and statistics on Home |
| Column 14 | small side note, thumbnail, secondary button |

A 7-column list from column 5 (631px at 1536) is the standard reading and list width.

### 2.4 Curves and times

| Use | Value |
|---|---|
| UI colour changes | 0.4s ease |
| Header hide and show | 0.35s `cubic-bezier(.445,.05,.55,.95)` |
| Underline | 0.6s `cubic-bezier(.59,.23,.22,.96)` |
| Other CSS curves present | `(.22,1,.36,1)`, `(.66,0,.15,1)`, `(.625,.05,0,1)` |
| Scroll-linked motion | linear, scrubbed |
| Entrances | 1 to 1.2s, `power1.inOut`, `power3`, `expo.out`, `circ.inOut` |

### 2.5 Technology found

Webflow, GSAP with ScrollTrigger, Lenis smooth scroll, Barba page transitions, Three.js for the globe and ocean, image sequences drawn on canvas for the crane and truck, Swiper-style slides, jQuery.

## 3. Shared parts, measured

### 3.1 Header

- Two rows. A 40px news strip (10px mono, latest headline left, two utility links right, hairline below), then a 71px bar.
- `position: sticky; top: -40px`, so the strip scrolls away and the bar stays.
- Logo in column 1, menu from column 5, pill button at the right.
- Past the hero the wordmark collapses to two initials by animating widths to 0 (0.45s, 0.3s delay). The bar turns white with ink text, or stays transparent over dark sections.
- Scrolling down past three header heights hides it with `translateY(-101%)`. Scrolling up shows it.
- After collapse, a "follow us on LinkedIn" ticker runs in the middle of the bar.

**Menu.** Collapsed it reads as four fading dots plus `MENU`. On click the dots spread into a six-dot rotating ring and the word becomes `CLOSE`. A 301 × 500 panel opens under it: ink-to-80%-ink gradient, `clip-path` from `inset(0 0 100% 0)` to `inset(0)`, 0.4s. Eight links in 18px headings, the current page in white and the rest at 60%. A hairline, a mono label and the email sit below. Links slide in from above over 0.2s.

> Flaw seen: on a 726px-high window the open hero menu runs six links down and overlaps the "One operator" line. FraudShield keeps nav on one row.

### 3.2 Buttons

| Property | Value |
|---|---|
| Shape | full pill, 1px border, about 157 × 48 |
| Padding | 19 / 28 / 17 (1px optical correction for the mono caps) |
| Label | 12px mono uppercase |
| Filled on light | ink background, white text. Hover: orange fill |
| Filled on dark | white background, ink text. Hover: orange fill, white text |
| Outline | transparent, 30% border. Hover: border goes to full ink or white. The fill does not change |
| Label motion | letters shuffle, then lock from left to right. Width is frozen so the pill never jumps |

### 3.3 Links

- **Double underline:** the line exits right while a second enters from the left, 0.6s.
- **Rolling text:** two stacked copies, both move up 100% on hover. Used in menu and footer.
- **Arrow links:** the arrow leaves toward the top right as a copy arrives from the bottom left.

### 3.4 Cursor

A 64px ring with a hairline track follows the native pointer. Its arc fills to show **page scroll progress**. The ring disappears over buttons and becomes a filled "open" mark over cards and media.

### 3.5 Lists, cells, forms

| Part | Detail |
|---|---|
| News row | 66px high, date above title, category in mono at right, hairline below. Hover draws a white line across it (0.6s) and cross-fades the thumbnail in column 14 (0.3s) |
| Logo cell | five per row, 331 × 197, shared 1px borders, two dots at each corner. Hover: mist background, black logo becomes its colour version |
| FAQ row | number at left, question from +90px, 8px dot at right. Hover and open: text and dot go to full ink. The answer opens in place and the hairline darkens |
| Field | no box. Label at 40% ink inside the field, 1px line below. Hover and focus draw an ink line from the left (0.4s) and the label moves up. Error turns the line red |
| Radio list | two columns, 16px circles, plain text |
| Sidebar index | mono rows with hairlines. The active row is solid ink with white text |

### 3.6 Call to action and footer

- **CTA:** 576px-high ink band. Centred H2 on three lines, two sentences of 16px text, one pill. Very faint concentric circles expand behind it on a 15s loop.
- **Footer:** white, 920px. Slogan and socials in column 1, links in three columns from column 5. An Industries / Services switch feeds a large grey marquee (40px per second). Below: address, phone, hours and a dotted world map. Legal line in 9px mono. Last, the wordmark at full width **built from dots that push away from the pointer** and spring back.

## 4. Home page, scene by scene

Total height was 25,594px on a 726px viewport: about **35 screens**. Positions are at 1536 × 726.

| # | Scene | Scroll length | What happens |
|---|---|---|---|
| 0 | Loader | about 6s | Black. Dotted world map in the centre with twinkling dots. A list of countries steps on the left and services on the right. Counter at top right |
| 1 | Hero | 1,816px (2.5 screens) | Black starfield. Text from column 5. A dotted Three.js globe is cropped by the right edge, orange rim above and blue rim below, with orange arcs and black country tags |
| 1b | Horizon | end of hero | Text lines slide up behind masks. The globe fades. A dome gradient black → violet → blue → pale blue → white rises and turns the page white |
| 2 | Intro | 1,531px | Left (sticky): small photo and a two-tone H2. Right: lead text, button, then three 160px numbers counting up in 1s, with hairlines |
| 3 | Services | 10,064px (14 screens) | See the breakdown below |
| 4 | Why us | 5,705px (8 screens) | A ship seen from above on a WebGL ocean. The camera pulls out until it is tiny. Five reasons pass, alternating left and right, the last one centred. Clouds close in |
| 5 | Testimonials | 2,879px | A plane crosses the screen from left to right and its nose works as a **wipe** from clouds to white. The heading and three quotes scroll in white space |
| 6 | Partners | 1,662px | Two logo grids (airlines, shipping lines) |
| 7 | Horizon | about 900px | White → blue → ink dome, the reverse of 1b |
| 8 | Insights | 866px | Ink section, two-tone H2, six news rows, hover thumbnail |
| 9 | FAQ | 760px | Title in column 1, list in column 5, contact note in column 14 |
| 10 | CTA and footer | 1,496px | As in 3.6 |

**Services scene in steps (all driven by scroll, no autoplay)**

1. A reach stacker rolls in from the left. Three stacked containers wait on the right.
2. It grips the white container and lifts it.
3. The machine turns to face you. The container is now seen side-on.
4. A trailer slides in from the right and takes the container. The ground line rises to 40% of the screen height.
5. The truck "drives": wheels spin, a giant 375px ghost word `OUR SERVICES` moves behind it, a `00 KM/H` readout follows scroll speed. Below, on ink, six services move sideways, each with a dot icon, an H6 title and two lines of text.
6. The view flips to **top-down**. The truck drives along a curved road and turns downward.
7. The road becomes a vertical strip in the centre. Heading left, three benefits right with dot icons.
8. The strip hands over to the ship.

**Why it works:** the subject never cuts. Side view, front view, top view, ship and plane are each reached through a shared shape.

## 5. Inner pages

### 5.1 About (12,240px)

| Section | Height | Design |
|---|---|---|
| Hero | 100vh | full photo, dark overlay, small line plus H1 at the bottom left, lead at right |
| Story | 2,886 | sticky text at left fills from grey to ink **line by line with scroll**. Photos of different sizes drift past at different speeds on the right. Then a large H2 and a certification marquee |
| Difference | 546 | mist band. One sentence whose last word swaps: "Operations are / INTELLIGENT" |
| Vision, mission, strategy | about 2,900 pinned | full-screen photo per item. Three stacked H3 words, the active one white and the others 24%. A hairline sits above the active word |
| What we stand for | 1,005 | ink. Five full-width rows: number, H3, text, 60px dot icon. A row lights as it passes the centre |
| Trade | 1,001 | ink to blue to pale horizon behind text |
| Team, FAQ | 998 + 674 | person rows. FAQ gains a category index at the left |

### 5.2 Services (9,518px)

- Hero photo with H1 at bottom left and a mono marquee along the bottom edge.
- Two technology cells with corner dots, one holding a dark route map and the other a product screenshot.
- **Main section, 5,272px:** three fixed zones. Left: sticky index of 12 services, active row inverted. Middle: a sticky portrait image that is **replaced by a vertical wipe** as the next service arrives, beside a ruler of tick marks. Right: title, one-line promise, text, button, dot icon. The first six services are on ink. The section then flips to white for the other six.

### 5.3 Industries (9,596px)

- Pinned 4-screen hero video: a truck on a forest road from above. The title climbs from bottom to top while three statements rise on the right.
- Nine **stacking cards**: number, title bar on white that stays pinned, ink body with summary, "why choose us" bullets, button and photo. Each new card slides over the last.

### 5.4 Insights (4,218px)

- H1, hairline, sticky category index with counts in columns 1 to 3.
- Feature card: mist panel with a black tag, H4 title and excerpt, next to a wide image.
- Grid of three mist cards: small 90px thumbnail, mono meta, 16px title. Hover: `#DBDBDB`.

### 5.5 Article

H3 title, mono breadcrumb, full-bleed image, sticky table of contents at left, a facts table (client, industry), body text, related articles.

### 5.6 Careers (11,023px)

| Section | Design |
|---|---|
| Hero | photo, title bottom left, button bottom right |
| Values | mist. Items step diagonally down across columns 9 and 13, each with a vertical hairline |
| What to expect | 3,134px on ink. A **dial** of tick marks stays centred at left with a dot icon that morphs. Headings scroll past at right, lit one at a time |
| Process | five numbered rows beside a tall field of dots that fills with progress |
| Open roles | mist table with three filters. On hover a large APPLY NOW pill grows at the end of the row |

### 5.7 Contact (1,497px)

One screen of content. H1 and one line in column 5, hotline in column 1, dotted map at right. Hairline. Then three columns: photo and hours, form, office addresses. No CTA band and a one-line footer.

### 5.8 Community, shop, 404

- **Community:** giant 8%-grey marquee word behind a slider, `PREV | NEXT` in mono.
- **Merchandise:** half-height photo hero, product cards on mist. Only the top of this page was inspected.
- **404:** the truck again, "PAGE NOT FOUND" moving behind it, "You've taken a wrong turn" and a home button. An error page that stays inside the story.

## 6. Motion recipes, with real values

| Name | Start → end | Timing |
|---|---|---|
| **Text wipe** (all headings and paragraphs) | text split into rendered lines. Gradient text: final colour up to 30%, blue edge at 40%, transparent from 50%. `background-size: 350%`, progress 30 → 100 | 1.2s per line, 0.1s stagger, `power1.inOut` |
| Rise | `y: 32px, opacity: 0` → 0, 1 | 1s, `power3` |
| Hairline | `scaleX(0)` → 1 from the left | 1.2s, `power1.out` |
| Image open | `inset(20%)` → 0 with image `scale 1.4, opacity 0` → 1, 1 | 2s, `expo.out` |
| Parallax | image 120% size, moves against scroll, scales 1 → 1.3 | tied to scroll |
| Count up | 0 → value when the item reaches 85% of the viewport | 1s, `power1.out` |
| Dot icon | each dot scales up and darkens. 15 different delays from 0 to 0.42s | 0.5s, `(.445,.05,.55,.95)` |
| Globe entrance | scale 0.4 → 1, glow layers unblur from 20px, tags unblur from 5px | 1s `expo.out`, 1.2s `circ.inOut`, tags 0.05s apart |
| Page change | black circle opens from the centre, `circle(0%)` → `circle(72%)`, with four pulsing rings. The new page appears behind it | 0.85s `circ.inOut` |
| Inner loader | logo and rings scale in, blur out, then nested circles open the page | about 2.5s |
| Marquee | constant 40px per second whatever the text length | linear |

Rules the site follows: entrances fire **once** at about 85% of the viewport. Scrubbed scenes are linear. Hovers are 0.3 to 0.6s. Most entrances are turned off on phones.

## 7. Phone behaviour

- 4 columns, 16px padding, `UC` initials, dots plus `MENU`.
- No custom cursor, no smooth-scroll inertia.
- The hero globe is replaced by a flat image. The side-scrolling services become a vertical list with separate phone artwork.
- Quotes, logos and FAQ stack. Counters and hairlines stay.

Phone notes come from the stylesheets and page structure plus a narrow-window capture of the header. I did not scroll every phone scene. Cart, checkout and payment pages were not inspected.

---

# Part B. FraudShield design

## 8. Direction

**The idea:** the reference follows one container from pickup to delivery. FraudShield follows **one message** from arrival to verdict. A visitor should finish the page knowing what the engine does, because they watched it happen.

| Reference | FraudShield version |
|---|---|
| Globe with countries | **Signal sphere**: dots, arcs, and tags for the checks (URL structure, DNS, TLS certificate…) |
| Container | An SMS / email envelope with a defanged link printed on it |
| Crane lifts the container | The envelope slides in and a blue scan beam crosses it |
| Truck and six services | The envelope and the **six live checks** |
| `00 KM/H` readout | `00 RISK` readout, climbing as checks find things |
| Road junction | **Three lanes**: legit, suspicious, malicious |
| Ship pulling away | One message shrinks into a full inbox of dots, each coloured by verdict |
| Plane wipe | A scan beam wipes ink to white |
| Partner logos | Grid of what each check looks for |
| Testimonials | Anatomy of a scam message, marked up line by line |
| News list | Recent detections (sample on the site, live in the console) |
| Carriers dot logo | FRAUDSHIELD dot wordmark |

**Honesty rules for a security product**

- No invented customers, testimonials, partner logos or detection rates. Use facts the repo supports: 6 checks, 3 ways in, 0 static blocklists, malicious from 65, suspicious from 30.
- Every made-up example carries the word **sample**.
- Example links are always defanged and use reserved names: `hxxps://kyc-update[.]example`.
- Never show a real bank's name or logo in a scam example.
- Never fake progress. See 11.2.

**Two modes, one system**

| | Site (`body.fs.site`) | Console (`body.fs.console`) |
|---|---|---|
| Job | explain and convince | decide quickly |
| Headings | up to H0 | H5 maximum, numbers may be H4 |
| Motion | full scenes | 0.2 to 0.4s feedback only |
| Ring cursor, smooth scroll | yes | **no** |
| Filled-button hover | orange | blue |
| Density | open | 44 to 52px rows |

Orange stays out of the console because it sits too close to the *suspicious* and *malicious* colours.

## 9. Tokens

### 9.1 Colour, with measured contrast

| Token | Value | Contrast | Use |
|---|---|---|---|
| `--ink` | `#0F1114` | 18.9 on white | text, dark sections |
| `--paper` / `--mist` | `#FFFFFF` / `#F4F4F4` | | backgrounds |
| `--note` | `#5F6063` | 5.7 on mist | small grey text |
| `--ink-ghost` | ink 40% | low by design | second tone of **large headings only** |
| `--blue` | `#1A1AE6` | 9.0 on white | links, focus, wipe edge, console hover |
| `--blue-on-dark` | `#7D8BFF` | 6.3 on ink | links on ink |
| `--heat` | `#FF4B14` | 5.6 with ink text | site CTA hover and glow. White text on it is only 3.35, so **use ink text** |

| Verdict | Risk | On light | Background | On ink | Shape |
|---|---|---|---|---|---|
| Legit | 0 to 29 | `#0A7A3D` (4.8) | `#E7F5EC` | `#3DD68C` | circle |
| Suspicious | 30 to 64 | `#8A5A00` (5.4) | `#FFF4DB` | `#FFC247` | triangle |
| Malicious | 65 to 100 | `#C21A1A` (5.3) | `#FDEBEA` | `#FF6B61` | square |

Always show colour **and** word **and** shape. Never use verdict colours for decoration.

### 9.2 Fonts, all free and open licence

| Job | Font | Why |
|---|---|---|
| Headings | **Oxanium** 700 | closest free match to the squared heading shapes, tested side by side with four others |
| Text | **Instrument Sans** 400, 500 | neutral, close in width to Helvetica |
| Hindi text | **Noto Sans Devanagari** 400, 500 | your OCR reads Hindi, so messages will contain it |
| Mono | **JetBrains Mono** 500, 600 | already in the project. 0/O and 1/l/I are clearly different, which matters for fake domains |

Uppercase headings and labels, but **never uppercase a URL, domain, sender or message**. Case can be the evidence.

### 9.3 Space and shape

- Section padding: 160px desktop, 112 tablet, 80 phone. Heading to content: 64 to 96.
- Radius: 0 everywhere, 100vmax on buttons. No soft card shadows. Only the drawer and dialogs get one.
- Scale: 4, 8, 12, 16, 20, 28, 36, 48, 64, 96, 160.

## 10. Landing page (`index.html`)

About 14 screens, not 35. People arriving at a security tool want to try it.

### 10.1 Loader

First visit only, 1.2s at most, skipped when the page is ready sooner. Ink screen, three dots that light in turn, wordmark. No fake counter. Store a session flag and wrap the storage call in `try/catch`.

### 10.2 Hero (100svh)

```
┌ strip 40 ───────────────────────────────────────────────┐
│ VERDICTS: LEGIT / SUSPICIOUS / MALICIOUS        PRIVACY │
├ bar 72 ─────────────────────────────────────────────────┤
│ FRAUDSHIELD     DETECTION COVERAGE SUPPORT   (CREATE…)  │
│                                                         │
│          PHISHING AND SCAM DETECTION          ·  ·  · · │
│          CHECK EVERY                       ·  [DNS]   · │
│          LINK BEFORE                      ·   ●─────╮ · │
│          YOU TAP IT                       ·  [TLS…] ● · │
│          FraudShield opens links from…       ·  ·  ·  · │
│          (START MONITORING) (SEE THE CHECKS)            │
└ col 1    └ col 5                          └ cropped right┘
```

- Sphere: 2,600 dots, one turn in about 90s, orange glow above, blue below, tags on black plates.
- Enter: headline wipes line by line, then text, then buttons rise. The sphere fades in.
- Signed in: `Start monitoring` becomes `Open console`. `landing.js` already handles this through `#nav-auth`, `#nav-console` and `#hero-cta`.

### 10.3 Horizon and intro

The dome gradient turns the page white. Then the split layout:

- Left, sticky: **"No blocklist.** (ghost) **We open the link.** (ink)"
- Right: lead text, then `6` live checks, `3` ways in, `0` static blocklists, each 160px with a hairline.

### 10.4 The scan (pinned, about 3 screens)

Top 42% white, bottom 58% ink. The envelope stands on the line. `SIX LIVE CHECKS` in 8% ghost type moves behind it. The beam sweeps three times. Six stations slide below, lighting as they pass. The readout shows the sample risk.

| Station | Dot icon | Looks for | Sample risk |
|---|---|---|---|
| URL structure | link | lookalike letters, brand in subdomain, IP hosts, `@` trick | 14 |
| DNS | dns | no such name, short-lived records, private networks | 21 |
| Redirect chain | route | cross-domain hops, HTTPS downgrade, hidden destination | 38 |
| TLS certificate | lock | mismatch, self-signed, expired, hours old | 47 |
| Domain registration | record | domain age, registry hold, not registered | 68 |
| Page behaviour | page | password, card, OTP, Aadhaar fields, forms posting elsewhere | 91 |

### 10.5 The junction (pinned, 1.5 screens)

White. One 2px ink line enters from the top and splits into three lanes drawn with SVG `stroke-dashoffset`. The envelope, now a small square, follows the malicious lane. Lane heads in H3 with their risk range: `LEGIT 0–29`, `SUSPICIOUS 30–64`, `MALICIOUS 65–100`. Under each, one sentence on what happens next:

- Legit: logged with its evidence.
- Suspicious: opens as an incident for you to review.
- Malicious: you are alerted, and the Gmail message gets the `FraudShield/Threat` label.

### 10.6 The inbox (pinned, 2 screens, ink)

Start close on one red square. Pull back until it is one of about 1,500 dots in a grid, most of them dim, some green, a few amber and red. Labelled *sample inbox*. Three short statements alternate left and right, then one centred:

1. **Gmail, pushed.** Each new email is checked the moment it lands.
2. **Android SMS.** The companion app forwards texts and notifies you about scams.
3. **Paste or upload.** Drop in a link, a message or a screenshot. English and Hindi are read.
4. **One console.** Every result, with the evidence behind it.

### 10.7 Anatomy of a scam (replaces testimonials)

A blue beam sweeps left to right and wipes ink to white. Then three sample messages from column 5, each a row with the message at left and its marked-up reasons at right.

| Sample | Reasons to show |
|---|---|
| KYC text: "Your account will be blocked today. Update KYC: hxxps://kyc-update[.]example" | urgency plus a link, asks for credentials |
| Parcel text: "Delivery failed. Pay ₹25: hxxps://parcel-fee[.]example" | small payment lure, card fields on the page |
| Email: "Electricity will be cut tonight. Install the support app." | threat, remote-access app request |

Phrases are underlined with the verdict colour. Hovering a phrase lights its reason and the reverse. On touch, tapping does it.

### 10.8 What we look for (replaces partner logos)

A 4 × 3 grid of `.cell` with corner dots: lookalike domains, link text that differs from the target, new domains, bad certificates, redirect chains, OTP fields, card fields, spoofed sender names, failed SPF/DKIM/DMARC, reply-to diversion, app download lures, private network links. On hover the cell turns mist and its dot icon lights.

### 10.9 FAQ, support, close

- **FAQ:** title column 1, list column 5, note column 14. Questions: Do you open the link on my device? What do you store? Why no blocklist? What if a result is wrong? Does it work with other SMS apps? Write answers from `privacy.html` and the README, not from imagination.
- **Support:** form with hairline fields. Keep `#support-form` and the names `name`, `email`, `phone`, `problem`, plus `#turnstile-support`.
- **CTA:** ink band, rings, **"Got a strange link?"**, pill `Check it now`.
- **Footer:** link columns, legal line, FRAUDSHIELD in dots.

### 10.10 Login, sign-up, forgot password

Keep the three `<dialog>` elements and every ID. On desktop: right-side panel, 480px wide, full height, white, opening with `clip-path` in 0.5s. On phones: full screen. H4 title, hairline fields, one full-width pill, errors in a `--malicious-bg` strip above the button with `role="alert"`.

## 11. Console pages

### 11.1 Shell

White, 64px bar: small wordmark, five mono links, search, live state, avatar menu. The active link gets a 2px ink line at the bar's lower edge.

```
FRAUDSHIELD   OVERVIEW  INVESTIGATE  DETECTIONS⁴  INTEGRATIONS  REPORTS    [search]  ● LIVE  (DM)
```

Live state comes from the event stream: `● LIVE`, `◌ RECONNECTING`, `■ OFFLINE`. Under 992px the links move into the dot menu.

### 11.2 Investigate (`analyzer.html`), the most important screen

**Input.** H4 "What did you receive?". Three mono tabs with a sliding ink underline: Link, Message, Screenshot. The link field is a single 32px-high mono line across 12 columns with a pill at the end. Defanged input is accepted, so say so in the hint.

**While checking.** `POST /api/analyze/url` returns once, at the end. The server does not report stages while it works, so the page must not pretend that it does.

- Show the envelope with a looping beam, the defanged link, an elapsed timer and the six check names in a neutral state.
- Text: "Checking the link. This can take up to 30 seconds."
- When the result arrives, draw the real stages with their real `ms`, 60ms apart.

**Result.**

```
┌ col 1–5, sticky ────────┐ ┌ col 7–16 ─────────────────────────────┐
│ ■ MALICIOUS             │ │ WHY                                   │
│ 91  /100                │ │ CRITICAL  Password field posts to…  + │
│ ▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔▔░░   │ │ HIGH      Domain is 2 days old      + │
│ hxxps://kyc-update[.]…  │ │ MEDIUM    Certificate issued today  + │
│ → lands on hxxps://…    │ ├───────────────────────────────────────┤
│ CONFIDENCE 100%  4.2s   │ │ STAGES   URL ● DNS ● HTTP ● TLS ● …   │
│ (COPY LINK) (JSON)      │ ├───────────────────────────────────────┤
│ What to do now          │ │ EVIDENCE  redirects · certificate ·   │
│ 1 Do not open it …      │ │ DNS · registration · page content     │
└─────────────────────────┘ └───────────────────────────────────────┘
```

- The risk number is H0 and counts up in 0.6s. The bar has fixed ticks at 30 and 65.
- **Say what to do** before the technical detail. Malicious: do not open it, delete it, and if you entered a password or OTP call your bank and change the password. Suspicious: contact the sender another way. Legit: nothing risky was found, which is not a guarantee.
- Each reason is an `.acc` row. Open it for the detail, category and weight.
- If a stage failed, show it as `NOT COMPLETED` with an amber triangle, and use the summary text the engine already writes for partial evidence.
- Links are shown defanged and are **never clickable**.

### 11.3 Overview (`dashboard.html`)

| Row | Content | Data |
|---|---|---|
| 1 | four figures split by vertical hairlines: analysed, malicious, open incidents, time to verdict | `kpis` |
| 2 | 12-day bars, ink, today in blue, hairline baseline, no grid | `trend` |
| 3 left | recent detections, 52px rows. New ones slide in and flash mist for 1s | `recent` and the stream |
| 3 right | top indicators as plain bars, then sources with state | `topIndicators`, `integrations` |

First run: no zero-filled charts. Show three `.cell` blocks: Connect Gmail, Pair Android, Check a link.

### 11.4 Detections

Sticky index at left (columns 1 to 3) works as filters with counts: verdict, source, status. Table from column 5: verdict, subject or link, sender, source, risk, time. Hover draws a line under the row. Click opens the drawer.

**Drawer:** 720px from the right, 0.4s. Same result layout in one column. Triage buttons sit at the bottom: Acknowledge, Resolve, False positive. `Esc` closes it and focus returns to the row.

### 11.5 Integrations

Two large cells side by side: Gmail and Android SMS. Each has a dot icon that is lit only when connected, state in mono, numbered setup steps and one action. The device token is shown once in a mono block with a copy button and a plain warning. Below, the live event list.

### 11.6 Reports

A document, not a dashboard. H2 with the period, 7 / 30 / 90 switch, figures, stacked daily bars, source and status tables, top indicators, malicious items. The print sheet is white, hides the shell and breaks before each table.

### 11.7 Settings

Sticky index at left: Profile, Password, Alerts, Sessions, Identity, Delete account. Sections at right with hairline fields. Delete sits last behind a password and uses `--malicious` for its border only.

### 11.8 Other pages

| Page | Design |
|---|---|
| `404.html` | ink lower half, envelope on the line, `NO SUCH PAGE` ghost marquee, H2 "This link goes nowhere", pill Home |
| `500.html`, `offline.html` | same layout, still. "Something broke on our side" / "You are offline" |
| `verify-email.html`, `reset-password.html` | centre column, dot icon, H3, one line, one pill |
| `privacy.html`, `terms.html` | article layout: sticky contents at left, text in columns 5 to 11, 17px |

`offline.html` is served from the service worker cache, so its styles and fonts must be in the `sw.js` precache list or inlined.

### 11.9 States every component needs

Default, hover, focus, pressed, busy, disabled, empty, error, success. Busy pills keep their width and swap the label to `CHECKING`. Error text says what happened and what to do, for example: "We could not reach that site within 30 seconds. Try again, or check the message text instead."

## 12. Responsive

| Width | Site | Console |
|---|---|---|
| ≥ 1600 | sizes are capped by the clamps | content max 1600 |
| 992 to 1599 | full scenes | full layout |
| 768 to 991 | 8 columns, no pinning, scan becomes a list | filters become a row above the table |
| < 768 | 4 columns, sphere above the text, scan list, H1 at 42px | tables become two-line rows, drawer full screen, triage bar fixed at the bottom |

The reference sizes everything in `vw`, which blocks browser zoom from enlarging text. The FraudShield tokens use `clamp()` with px limits to reduce this. Test at 200% zoom, and set body text in `rem` if it does not grow enough.

## 13. Access, speed and security

- All text at least 4.5:1. The only exception is large ghost words, which must not hold meaning on their own.
- `prefers-reduced-motion`: no pinning, no wipe, no cursor, a still sphere. The kit does this.
- Content is visible without JavaScript. Effects set their own start states.
- Announce results in an `aria-live="polite"` region: "Malicious, risk 91 of 100".
- Targets are 44px or more. Focus is always visible.
- Budget: hero text painted in under 2s on 4G, under 200KB of script on the landing page, 60fps in the scan on a mid-range laptop.
- **CSP:** your policy allows scripts from `'self'` and cdnjs only, and no inline scripts. Self-host GSAP and Lenis in `/js/vendor/`, keep page code in files, and use images from `'self'`. No policy change is needed for this design.
- Message text, senders and URLs come from attackers. Keep every `esc()` and `defang()` call in the existing scripts. Never put them in `innerHTML` unescaped, including in the new animations.

---

# Part C. Build it

## 14. Files

```
fraudshield-backend/public/
  css/fs-tokens.css      new, every page
  css/fs-base.css        new, every page
  css/fs-scenes.css      new, landing and 404
  css/fs-console.css     new, replaces console.css + light.css when finished
  js/vendor/             gsap.min.js, ScrollTrigger.min.js, lenis.min.js
  js/fs-motion.js        new, site pages
  js/fs-scenes.js        new, site pages
  js/fs-landing.js       new, index.html
  fonts/                 woff2 files (or keep Google Fonts, which the CSP already allows)
```

```bash
cd fraudshield-backend
npm i -D gsap lenis
mkdir -p public/js/vendor
cp node_modules/gsap/dist/gsap.min.js node_modules/gsap/dist/ScrollTrigger.min.js node_modules/lenis/dist/lenis.min.js public/js/vendor/
```

**IDs your scripts depend on. Restyle around them, do not rename them.**

| Page | IDs |
|---|---|
| Landing | `nav-auth` `nav-console` `hero-cta` `modal-login` `modal-signup` `modal-forgot` `login-form` `signup-form` `forgot-form` `support-form` `l-email` `l-pass` `year` `turnstile-*`, and the attributes `data-open` `data-switch` `data-close` `data-error` `data-icon` |
| Investigate | `form-url` `url-input` `url-submit` `form-message` `msg-sender` `msg-text` `msg-submit` `form-screenshot` `dropzone` `shot-input` `shot-name` `shot-submit` `result` `history` |
| Overview | `range` `range-text` `metrics` `trend` `trend-table` `activity-sub` `activity` `indicators` `sources` |
| Detections | `filters` `count` `rows` `page-info` `prev` `next` `export-btn` |
| Integrations | `gmail-state` `gmail-body` `pair-form` `pair-result` `devices` `events` |
| Reports | `period` `days` `print-btn` `kpis` `legend` `daily` `daily-table` `sources` `statuses` `indicators` `high` |
| All console pages | `drawer-root` |

`report.js` prints its own markup (`.verdict-hero` `.gauge` `.pipeline` `.stage` `.signals` `.sev` `.evidence` `.kv` `.chain` `.link-item`). Restyle those classes first. Change the markup to the 11.2 layout as a second step.

## 15. Code

These files were run together in Chrome at 1440, 768 and 390 wide, and with reduced motion on, under the same Content Security Policy rules for scripts, styles, fonts and images as `app.js`. There were no script errors and no sideways overflow. The sample page covers the header, hero, horizon, intro, scan and dot wordmark. The other scenes in section 10 are specified above but not coded here.

### 15.1 `css/fs-tokens.css`

```css
/* css/fs-tokens.css : load first on every page */
:root {
  /* type */
  --f-head: 'Oxanium', 'Arial Narrow', Arial, sans-serif;
  --f-body: 'Instrument Sans', 'Noto Sans Devanagari', system-ui, sans-serif;
  --f-mono: 'JetBrains Mono', ui-monospace, Consolas, monospace;

  /* neutrals: one ink, stepped by opacity, exactly how the reference does it */
  --ink: #0F1114;
  --paper: #FFFFFF;
  --mist: #F4F4F4;
  --mist-hover: #DBDBDB;
  --ink-88: rgb(15 17 20 / .88);
  --ink-72: rgb(15 17 20 / .72);
  --ink-ghost: rgb(15 17 20 / .40);   /* large headings only */
  --ink-16: rgb(15 17 20 / .16);
  --line: rgb(15 17 20 / .10);
  --line-bold: rgb(15 17 20 / .30);
  --note: #5F6063;                    /* small grey text, 5.7:1 on mist */

  /* brand */
  --blue: #1A1AE6;
  --blue-on-dark: #7D8BFF;
  --heat: #FF4B14;                    /* landing only: glow + CTA hover */

  /* verdicts: console and reports. Always paired with a word */
  --legit: #0A7A3D;       --legit-bg: #E7F5EC;       --legit-d: #3DD68C;
  --suspicious: #8A5A00;  --suspicious-bg: #FFF4DB;  --suspicious-d: #FFC247;
  --malicious: #C21A1A;   --malicious-bg: #FDEBEA;   --malicious-d: #FF6B61;

  /* grid */
  --cols: 16;
  --pad: clamp(16px, 2.32vw, 40px);
  --gap: clamp(12px, 1.16vw, 20px);

  /* type scale (reference px at a 1728 canvas in the comments) */
  --h0: clamp(72px, 9.26vw, 180px);   /* 160 */
  --h1: clamp(42px, 5.56vw, 108px);   /*  96 */
  --h2: clamp(34px, 4.17vw, 80px);    /*  72 */
  --h3: clamp(30px, 3.24vw, 62px);    /*  56 */
  --h4: clamp(24px, 2.31vw, 44px);    /*  40 */
  --h5: clamp(20px, 1.85vw, 34px);    /*  32 */
  --h6: clamp(18px, 1.39vw, 26px);    /*  24 */
  --lead: clamp(18px, 1.62vw, 30px);  /*  28 */
  --b1: clamp(15px, .93vw, 18px);     /*  16 */
  --b2: clamp(14px, .81vw, 16px);     /*  14 */
  --m1: clamp(12px, .70vw, 14px);     /*  12 */
  --m2: 11px;                         /*  10, raised for legibility */

  /* motion */
  --e-soft: cubic-bezier(.445, .05, .55, .95);
  --e-out: cubic-bezier(.22, 1, .36, 1);
  --e-snap: cubic-bezier(.625, .05, 0, 1);
  --t-ui: .4s;
}
@media (max-width: 991px) { :root { --cols: 8; } }
@media (max-width: 767px) { :root { --cols: 4; } }
```

### 15.2 `css/fs-base.css`

```css
/* css/fs-base.css : grid, type, components */
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-font-smoothing: antialiased; }
body.fs { margin: 0; background: var(--paper); color: var(--ink); font: 400 var(--b1)/1.35 var(--f-body); }
.fs h1, .fs h2, .fs h3, .fs p { margin: 0; }
.fs img, .fs canvas, .fs svg { display: block; max-width: 100%; }
.fs a { color: inherit; text-decoration: none; }
.fs :focus-visible { outline: 2px solid var(--blue); outline-offset: 3px; }
.fs .on-ink :focus-visible, .fs .on-ink:focus-visible { outline-color: var(--paper); }

.grid { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); column-gap: var(--gap); padding-inline: var(--pad); }
.on-ink { background: var(--ink); color: var(--paper); --line: rgb(255 255 255 / .14); --ink-72: rgb(255 255 255 / .72); --ink-ghost: rgb(255 255 255 / .28); --line-bold: rgb(255 255 255 / .34); --ink-16: rgb(255 255 255 / .24); --note: #9A9B9D; }
.on-mist { background: var(--mist); }

/* type */
.head { font-family: var(--f-head); font-weight: 700; text-transform: uppercase; line-height: 1.05; text-wrap: balance; }
.h0 { font-size: var(--h0); } .h1 { font-size: var(--h1); } .h2 { font-size: var(--h2); } .h3 { font-size: var(--h3); }
.h4 { font-size: var(--h4); } .h5 { font-size: var(--h5); line-height: 1.1; } .h6 { font-size: var(--h6); line-height: 1.1; }
.ghost { color: var(--ink-ghost); }
.lead { font-size: var(--lead); font-weight: 500; line-height: 1.2; }
.soft { color: var(--ink-72); }
.mono { font: 500 var(--m1)/1.4 var(--f-mono); text-transform: uppercase; }
.meta { font: 500 var(--m2)/1.4 var(--f-mono); text-transform: uppercase; color: var(--note); }
.ioc { font: 500 var(--b2)/1.5 var(--f-mono); text-transform: none; overflow-wrap: anywhere; }

/* pill button */
.pill { --bg: transparent; --fg: var(--ink); --bd: var(--line-bold); display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 13px 26px 12px; border: 1px solid var(--bd); border-radius: 100vmax; background: var(--bg); color: var(--fg); font: 500 var(--m1)/1.4 var(--f-mono); text-transform: uppercase; white-space: nowrap; cursor: pointer; transition: color var(--t-ui), background-color var(--t-ui), border-color var(--t-ui); }
.pill-fill { --bg: var(--ink); --fg: var(--paper); --bd: var(--ink); }
.on-ink .pill { --fg: var(--paper); }
.on-ink .pill-fill { --bg: var(--paper); --fg: var(--ink); --bd: var(--paper); }
.pill[aria-busy="true"], .pill:disabled { opacity: .45; cursor: default; }
@media (hover: hover) {
  .pill:not(:disabled):hover { --bd: var(--ink); }
  .on-ink .pill:not(:disabled):hover { --bd: var(--paper); }
  .site .pill-fill:not(:disabled):hover { --bg: var(--heat); --bd: var(--heat); --fg: #0F1114; }
  .console .pill-fill:not(:disabled):hover { --bg: var(--blue); --bd: var(--blue); --fg: #FFF; }
}

/* underline that leaves right and re-enters from the left */
.u-line { position: relative; display: inline-block; overflow: hidden; padding-block: .15em; }
.u-line::before, .u-line::after { content: ''; position: absolute; left: 0; bottom: 0; width: 100%; height: 1px; background: currentColor; transition: transform .6s cubic-bezier(.59, .23, .22, .96); }
.u-line::after { transform: translateX(-101%); }
@media (hover: hover) { .u-line:hover::before { transform: translateX(101%); } .u-line:hover::after { transform: none; } }

/* field: floating label above a hairline */
.field-l { position: relative; display: block; }
.field-l > input, .field-l > textarea { width: 100%; padding: 40px 0 14px; border: 0; border-bottom: 1px solid var(--line-bold); border-radius: 0; background: none; color: inherit; font: 500 16px/1.3 var(--f-body); outline: 0; }
.field-l > span { position: absolute; left: 0; top: 40px; color: var(--note); pointer-events: none; transform-origin: 0 0; transition: transform var(--t-ui); }
.field-l > :is(input, textarea):focus ~ span, .field-l > :is(input, textarea):not(:placeholder-shown) ~ span { transform: translateY(-24px) scale(.8); }
.field-l::after { content: ''; position: absolute; inset: auto 0 0; height: 2px; background: currentColor; transform: scaleX(0); transform-origin: left; transition: transform var(--t-ui); }
.field-l:hover::after, .field-l:focus-within::after { transform: none; }
.field-l:has([aria-invalid="true"])::after { background: var(--malicious); transform: none; }

/* cell with four corner dots */
.cell { position: relative; border: 1px solid var(--line); margin: -1px 0 0 -1px; padding: clamp(20px, 2vw, 36px); transition: background-color var(--t-ui); }
.cell::before { content: ''; position: absolute; inset: 5px; pointer-events: none; background:
  radial-gradient(circle, currentColor 1.5px, transparent 1.8px) 0 0 / 4px 4px no-repeat,
  radial-gradient(circle, currentColor 1.5px, transparent 1.8px) 100% 0 / 4px 4px no-repeat,
  radial-gradient(circle, currentColor 1.5px, transparent 1.8px) 0 100% / 4px 4px no-repeat,
  radial-gradient(circle, currentColor 1.5px, transparent 1.8px) 100% 100% / 4px 4px no-repeat; }
@media (hover: hover) { .cell:hover { background: var(--mist); } .on-ink .cell:hover { background: rgb(255 255 255 / .05); } }

/* accordion row */
.acc { border-top: 1px solid var(--line); position: relative; }
.acc:last-child { border-bottom: 1px solid var(--line); }
.acc > summary { list-style: none; display: grid; grid-template-columns: 90px 1fr 8px; align-items: center; padding: 26px 0; cursor: pointer; font-weight: 500; color: var(--ink-72); transition: color .3s; }
.acc > summary::-webkit-details-marker { display: none; }
.acc > summary::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--ink-16); transition: background-color .3s; }
.acc:is(:hover, [open]) > summary { color: inherit; }
.acc:is(:hover, [open]) > summary::after { background: currentColor; }
.acc > p { padding: 0 40px 26px 90px; max-width: 70ch; color: var(--ink-72); }

/* verdict label */
.verdict { display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; font: 600 var(--m1)/1.3 var(--f-mono); text-transform: uppercase; color: var(--v); background: var(--v-bg); }
.verdict::before { content: ''; width: 8px; height: 8px; background: currentColor; }
.verdict.legit { --v: var(--legit); --v-bg: var(--legit-bg); }
.verdict.legit::before { border-radius: 50%; }
.verdict.suspicious { --v: var(--suspicious); --v-bg: var(--suspicious-bg); }
.verdict.suspicious::before { clip-path: polygon(50% 0, 100% 100%, 0 100%); }
.verdict.malicious { --v: var(--malicious); --v-bg: var(--malicious-bg); }

/* marquee */
.marquee { display: flex; overflow: hidden; white-space: nowrap; mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent); }
.marquee > * { flex: none; padding-right: 2em; animation: fs-marquee var(--dur, 30s) linear infinite; }
@keyframes fs-marquee { to { transform: translateX(-100%); } }

/* text wipe lines, driven by --p from 30 to 100 */
.wipe-line { display: block; --p: 30; color: transparent; background: linear-gradient(90deg, var(--final) 0 30%, var(--edge, var(--blue)) 40%, transparent 50% 100%) calc((100 - var(--p)) * 1%) 0 / 350% 100%; -webkit-background-clip: text; background-clip: text; }

/* header */
.top { position: sticky; top: -40px; z-index: 100; height: 112px; margin-bottom: -112px; color: var(--ink); transition: transform .35s var(--e-soft); }
.top.dark { color: var(--paper); }
.top-strip { height: 40px; display: flex; justify-content: space-between; align-items: center; margin-inline: var(--pad); border-bottom: 1px solid color-mix(in srgb, currentColor 14%, transparent); font: 500 var(--m2)/1 var(--f-mono); text-transform: uppercase; }
.top-bar { height: 72px; display: flex; justify-content: space-between; align-items: center; padding-inline: var(--pad); transition: background-color .4s, color .4s; }
.top.dark .pill-fill { --bg: var(--paper); --fg: var(--ink); --bd: var(--paper); }
.top nav { display: flex; gap: 28px; }
.top nav .u-line::before { display: none; }
.menu-btn { display: none; align-items: center; gap: 10px; min-height: 44px; padding: 0; border: 0; background: none; color: inherit; cursor: pointer; }
.menu-btn i { display: flex; gap: 4px; } .menu-btn i b { width: 5px; height: 5px; border-radius: 50%; background: currentColor; transition: transform .4s var(--e-soft); }
.menu-btn i b:nth-child(1) { opacity: .3; } .menu-btn i b:nth-child(2) { opacity: .5; } .menu-btn i b:nth-child(3) { opacity: .7; }
.menu-btn[aria-expanded="true"] i b { transform: translateY(calc((var(--n) - 1.5) * 4px)); }
.menu { position: absolute; inset: 0 0 auto; padding: 128px var(--pad) 40px; background: var(--ink); color: var(--paper); clip-path: inset(0 0 100% 0); visibility: hidden; transition: clip-path .5s var(--e-snap), visibility 0s .5s; }
.menu.is-open { clip-path: inset(0); visibility: visible; transition-delay: 0s; }
.menu a { display: block; padding: 10px 0; opacity: .6; } .menu a:hover, .menu a:focus-visible { opacity: 1; }
.top.open { color: var(--paper); } .top.open .top-bar { background: none !important; } .top-strip, .top-bar { position: relative; z-index: 1; }
@media (max-width: 991px) { .top nav, .top-bar > .pill { display: none; } .menu-btn { display: inline-flex; } }
.top.stuck:not(.dark) .top-bar { background: var(--paper); }
.top.away { transform: translateY(-101%); }
.top:focus-within { transform: none; }

/* cursor */
.cursor { position: fixed; left: -32px; top: -32px; width: 64px; height: 64px; z-index: 200; pointer-events: none; mix-blend-mode: difference; color: #fff; }
.cursor circle { fill: none; stroke: currentColor; stroke-width: 1; }
.cursor .track { opacity: .25; }
.cursor .bar { stroke-width: 2; transform: rotate(-90deg); transform-origin: center; }
@media (hover: none), (max-width: 991px), (prefers-reduced-motion: reduce) { .cursor { display: none; } }

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition-duration: .01ms !important; }
}
```

### 15.3 `css/fs-scenes.css`

```css
/* css/fs-scenes.css : landing-only layouts */
.dot-icon circle { transform-box: fill-box; transform-origin: center; transform: scale(.4); fill: currentColor; opacity: .35; transition: transform .5s var(--e-soft) var(--d), opacity .5s var(--e-soft) var(--d); }
:is(.is-on, .cell:hover, .always, .is-stacked) .dot-icon .lit, .dot-icon.always .lit { transform: none; opacity: 1; }

.hero { position: relative; min-height: max(100svh, 680px); overflow: hidden; }
.hero-copy { position: relative; z-index: 2; grid-column: 5 / span 8; align-self: center; padding: 150px 0 14vh; }
.hero-copy .h1 { font-size: clamp(42px, min(6.4vw, 12.5vh), 118px); }
.hero-copy .lead { font-size: var(--b1); font-weight: 400; max-width: 34ch; margin: 36px 0 44px; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.hero-sphere { position: absolute; z-index: 1; top: 50%; right: -14vw; width: min(124vh, 73vw); aspect-ratio: 1; transform: translateY(-50%); }
.hero::after { content: ''; position: absolute; z-index: 1; inset: auto 0 0; height: 24vh; background: linear-gradient(transparent, var(--ink) 75%); pointer-events: none; }
.hero-dusk { position: relative; z-index: 2; height: 70vh; margin-top: -8vh; background: radial-gradient(120% 100% at 50% 0, var(--ink) 38%, #2411A8 58%, var(--blue) 68%, #6F8CFF 80%, #DDE6FF 92%, #fff 100%); }

.scan { position: relative; overflow: hidden; height: 100svh; min-height: 640px; display: grid; grid-template-rows: 42% 1fr; }
.scan-stage { position: relative; background: var(--paper); overflow: hidden; }
.scan-ghost { position: absolute; left: 0; bottom: -.1em; white-space: nowrap; font-size: min(38vh, 26vw); line-height: 1; color: rgb(15 17 20 / .08); will-change: transform; }
.scan-packet { position: absolute; left: 7vw; bottom: 0; width: min(46vw, 760px); }
.scan-gauge { position: absolute; left: var(--pad); top: 84px; font-variant-numeric: tabular-nums; }
.scan-floor { overflow: hidden; }
.scan-track { display: flex; height: 100%; width: max-content; align-items: flex-start; padding: 7vh 20vw 0 60vw; }
.station { width: clamp(280px, 25vw, 420px); padding: 0 28px; border-left: 1px solid var(--line); opacity: .3; transition: opacity .5s; }
.station.is-on { opacity: 1; }
.station .h6 { margin: 20px 0 14px; } .station p { font-size: var(--b2); color: var(--ink-72); }
.scan.is-stacked { height: auto; display: block; } .scan.is-stacked .scan-stage { height: 200px; } .scan.is-stacked .scan-gauge { display: none; } .scan.is-stacked .scan-packet { width: min(86vw, 640px); }
.scan.is-stacked .scan-track { width: auto; flex-direction: column; gap: 40px; padding: 48px var(--pad); }
.scan.is-stacked .station { width: 100%; padding: 28px 0 0; border: 0; border-top: 1px solid var(--line); opacity: 1; }

.split { padding-block: clamp(80px, 9vw, 160px); row-gap: 48px; }
.split-l { grid-column: 1 / span 7; align-self: start; position: sticky; top: 120px; }
.split-r { grid-column: 11 / -1; }
.stat { padding: clamp(32px, 3.5vw, 60px) 0; border-bottom: 1px solid var(--line); }
.stat p { font-weight: 500; font-size: var(--h6); color: var(--ink-72); margin-top: 8px; }

.foot-mark { width: 100%; height: clamp(64px, 11vw, 200px); color: rgb(15 17 20 / .38); }
@media (max-width: 991px) {
  .hero-copy { grid-column: 1 / -1; align-self: end; } .hero-sphere { top: 34%; right: -24vw; width: 110vw; }
  .split-l, .split-r { grid-column: 1 / -1; position: static; }
}
```

### 15.4 `js/fs-motion.js`

```js
// js/fs-motion.js : needs gsap, ScrollTrigger and Lenis loaded before it.
// Content is visible without JS; every effect sets its own start state.
window.FSMotion = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desk = () => innerWidth > 767;
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  gsap.registerPlugin(ScrollTrigger);

  // Smooth wheel on desktop, native touch scrolling everywhere else.
  let lenis = null;
  function smooth() {
    if (calm || !desk() || !window.Lenis) return;
    lenis = new Lenis({ syncTouch: false, anchors: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // Break an element into its rendered lines. Keeps child tags such as <span class="ghost">.
  function lines(el) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    const words = [];
    nodes.forEach(n => {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach(w => {
        if (!w.trim()) return frag.append(w);
        const s = document.createElement('span');
        s.textContent = w; s.style.display = 'inline-block';
        s.dataset.c = getComputedStyle(n.parentElement).color;
        frag.append(s); words.push(s);
      });
      n.replaceWith(frag);
    });
    const rows = []; let y = null;
    words.forEach(w => {
      const t = w.offsetTop;
      if (y === null || Math.abs(t - y) > 4) { rows.push([]); y = t; }
      rows.at(-1).push(w);
    });
    return rows.map(r => {
      const line = document.createElement('span');
      line.className = 'wipe-line';
      line.textContent = r.map(w => w.textContent).join(' ');
      line.style.setProperty('--final', r[0].dataset.c);
      return line;
    });
  }

  // Signature effect: ink arrives left to right behind a blue edge.
  function wipe(el, { delay = 0, trigger = el } = {}) {
    if (calm) return;
    document.fonts.ready.then(() => {
      const html = el.innerHTML, rows = lines(el);
      el.replaceChildren(...rows);
      gsap.to(rows, {
        '--p': 100, duration: 1.2, ease: 'power1.inOut', stagger: .1, delay,
        scrollTrigger: { trigger, start: 'top 85%', once: true },
        onComplete: () => { el.innerHTML = html; }   // give back real, wrappable text
      });
    });
  }

  const rise = (el, delay = 0) => calm || gsap.from(el, { y: 32, opacity: 0, duration: 1, ease: 'power3', delay, clearProps: 'all', scrollTrigger: { trigger: el, start: 'top bottom', once: true } });
  const rule = el => calm || gsap.from(el, { scaleX: 0, transformOrigin: 'left', duration: 1.2, ease: 'power1.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });

  // Media opens from a 20% inset while the content settles from 1.4 to 1.
  function open(el) {
    if (calm) return;
    const inner = el.firstElementChild;
    gsap.timeline({ scrollTrigger: { trigger: el, start: 'top 85%', once: true } })
      .fromTo(el, { clipPath: 'inset(20%)' }, { clipPath: 'inset(0%)', duration: 2, ease: 'expo.out' })
      .fromTo(inner, { scale: 1.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 2, ease: 'expo.out' }, 0);
  }

  function count(el) {
    const to = +el.dataset.count, dp = (el.dataset.count.split('.')[1] || '').length;
    if (calm) return;
    const o = { v: 0 };
    gsap.to(o, { v: to, duration: 1, ease: 'power1.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true },
      onUpdate: () => { el.textContent = o.v.toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp }); } });
  }

  // Button label: letters scramble, then lock in from the left.
  function shuffle(btn) {
    if (calm) return;
    const t = btn.querySelector('[data-label]') || btn;
    btn.addEventListener('pointerenter', e => {
      if (e.pointerType !== 'mouse' || btn.dataset.busy) return;
      const src = t.textContent, L = [...src]; let k = -3;
      btn.dataset.busy = 1; btn.style.width = btn.offsetWidth + 'px'; btn.setAttribute('aria-label', src);
      const id = setInterval(() => {
        if (k > L.length) { clearInterval(id); t.textContent = src; delete btn.dataset.busy; btn.style.width = ''; btn.removeAttribute('aria-label'); return; }
        const pool = gsap.utils.shuffle([...L]);
        for (let i = 0; i < k; i++) pool[i] = L[i];
        t.textContent = pool.join(''); k++;
      }, 30);
    });
  }

  // One list item lit at a time, tied to scroll.
  function spotlight(items, on = 'is-on') {
    items.forEach(it => ScrollTrigger.create({ trigger: it, start: 'top 60%', end: 'bottom 60%', toggleClass: { targets: it, className: on } }));
  }

  function header(el) {
    const dark = $$('[data-top]');
    let last = scrollY;
    const run = () => {
      const y = scrollY, h = el.offsetHeight;
      el.classList.toggle('stuck', y > 40);
      if (Math.abs(y - last) > 4) { el.classList.toggle('away', y > h * 3 && y > last); last = y; }
      const at = dark.filter(s => s.getBoundingClientRect().top <= 60).at(-1);
      el.classList.toggle('dark', at?.dataset.top === 'dark');
    };
    addEventListener('scroll', run, { passive: true }); run();
  }

  function menu(btn) {
    const box = document.getElementById(btn.getAttribute('aria-controls')), top = btn.closest('.top');
    const set = on => { btn.setAttribute('aria-expanded', on); box.classList.toggle('is-open', on); top.classList.toggle('open', on); };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    box.addEventListener('click', e => e.target.closest('a') && set(false));
    addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('is-open')) { set(false); btn.focus(); } });
  }

  // Thin ring around the native pointer; its arc shows how far down the page you are.
  function cursor() {
    if (calm || !matchMedia('(hover: hover)').matches) return;
    const el = document.createElement('div');
    el.className = 'cursor'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="30"/><circle class="bar" cx="32" cy="32" r="30" pathLength="100" stroke-dasharray="0 100"/></svg>';
    document.body.append(el);
    const x = gsap.quickTo(el, 'x', { duration: .35, ease: 'power3' }), y = gsap.quickTo(el, 'y', { duration: .35, ease: 'power3' });
    addEventListener('pointermove', e => { x(e.clientX); y(e.clientY); }, { passive: true });
    const bar = el.querySelector('.bar');
    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: s => bar.setAttribute('stroke-dasharray', `${s.progress * 100} 100`) });
    document.addEventListener('pointerover', e => gsap.to(el, { opacity: e.target.closest('a,button,input,textarea,select,summary') ? 0 : 1, duration: .3 }));
  }

  function marquee(el, pxPerSec = 40) {
    const one = el.firstElementChild, w = one.offsetWidth;
    el.style.setProperty('--dur', Math.ceil(w / pxPerSec) + 's');
    for (let i = 0; i < Math.ceil(innerWidth / w) + 1; i++) { const c = one.cloneNode(true); c.setAttribute('aria-hidden', 'true'); el.append(c); }
  }

  // Sticky section whose inner track slides sideways. progress(0..1) drives the scene.
  function sideways(section, track, onProgress) {
    if (calm || innerWidth < 992) { section.classList.add('is-stacked'); return; }
    const dist = () => track.scrollWidth - innerWidth;
    gsap.to(track, { x: () => -dist(), ease: 'none', scrollTrigger: {
      trigger: section, start: 'top top', end: () => '+=' + dist() * 1.4, pin: true, scrub: true, invalidateOnRefresh: true,
      onUpdate: s => onProgress?.(s.progress) } });
  }

  function init() {
    smooth(); cursor();
    $$('.top').forEach(header); $$('.menu-btn').forEach(menu);
    $$('[data-wipe]').forEach(e => wipe(e, { delay: +e.dataset.wipe || 0 }));
    $$('[data-rise]').forEach(e => rise(e, +e.dataset.rise || 0));
    $$('[data-rule]').forEach(rule); $$('[data-open-media]').forEach(open);
    $$('[data-count]').forEach(count); $$('.pill, [data-shuffle]').forEach(shuffle);
    $$('.marquee').forEach(e => marquee(e)); spotlight($$('[data-spot]'));
  }
  return { init, wipe, rise, rule, open, count, shuffle, spotlight, sideways, marquee, calm, get lenis() { return lenis; } };
})();
```

### 15.5 `js/fs-scenes.js`

```js
// js/fs-scenes.js : drawn on canvas 2D, no libraries, no image files, no CSP change.
window.FSScenes = (() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;
  function fit(c) {
    const r = c.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 2);
    c.width = r.width * d; c.height = r.height * d;
    const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
    return { x, w: r.width, h: r.height };
  }
  // Runs draw(t) only while the canvas is on screen.
  function loop(c, draw) {
    let on = false, id = 0;
    const tick = t => { draw(t / 1000); if (on) id = requestAnimationFrame(tick); };
    if (calm) { draw(4); return; }
    new IntersectionObserver(([e]) => { on = e.isIntersecting; cancelAnimationFrame(id); if (on) id = requestAnimationFrame(tick); }).observe(c);
  }

  // HERO: signal sphere. Nodes are the probe stages; arcs are live checks.
  function sphere(canvas, { nodes, tilt = -.38, speed = .07 } = {}) {
    let g = fit(canvas); addEventListener('resize', () => { g = fit(canvas); });
    const N = 2600, pts = [];
    for (let i = 0; i < N; i++) { const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; pts.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    const P = nodes.map(n => { const la = n.lat * Math.PI / 180, lo = n.lon * Math.PI / 180; return [Math.cos(la) * Math.sin(lo), -Math.sin(la), Math.cos(la) * Math.cos(lo)]; });
    const rot = ([x, y, z], a) => {
      const X = x * Math.cos(a) + z * Math.sin(a), Z = z * Math.cos(a) - x * Math.sin(a);
      return [X, y * Math.cos(tilt) - Z * Math.sin(tilt), y * Math.sin(tilt) + Z * Math.cos(tilt)];
    };
    const slerp = (a, b, t) => { const o = Math.acos(Math.max(-1, Math.min(1, a[0]*b[0]+a[1]*b[1]+a[2]*b[2]))), s = Math.sin(o) || 1, p = Math.sin((1 - t) * o) / s, q = Math.sin(t * o) / s; return a.map((v, i) => v * p + b[i] * q); };
    loop(canvas, t => {
      const { x, w, h } = g, R = Math.min(w, h) * .37, cx = w / 2, cy = h / 2, a = t * speed;
      x.clearRect(0, 0, w, h);
      // atmosphere: blue below, heat above
      [['26,26,230', .25], ['255,75,20', -.3]].forEach(([c, dy]) => {
        const k = x.createRadialGradient(cx, cy + R * dy, R * .72, cx, cy + R * dy * .4, R * 1.2);
        k.addColorStop(0, `rgba(${c},0)`); k.addColorStop(.55, `rgba(${c},.55)`); k.addColorStop(1, `rgba(${c},0)`);
        x.fillStyle = k; x.fillRect(0, 0, w, h);
      });
      x.fillStyle = '#0A0B0E'; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill();
      const rim = x.createLinearGradient(0, cy - R, 0, cy + R);
      rim.addColorStop(0, '#FF8A5C'); rim.addColorStop(.42, 'rgba(255,255,255,.12)'); rim.addColorStop(1, '#5B6BFF');
      x.strokeStyle = rim; x.lineWidth = 1.5; x.stroke();
      pts.forEach(p => { const q = rot(p, a); if (q[2] < 0) return; x.fillStyle = `rgba(255,255,255,${.1 + q[2] * .5})`; x.fillRect(cx + q[0] * R, cy + q[1] * R, 1.4, 1.4); });
      P.forEach((p, i) => {
        const b = P[(i + 1) % P.length], f = (t * .22 + i * .37) % 1.5;
        for (let s = 0; s < 40; s++) {
          const u = s / 40, tail = f - u; if (tail < 0 || tail > .45) continue;
          const m = slerp(p, b, u), v = slerp(p, b, u + .026), L = 1 + Math.sin(u * Math.PI) * .22, L2 = 1 + Math.sin((u + .026) * Math.PI) * .22;
          const q = rot(m.map(n => n * L), a), r = rot(v.map(n => n * L2), a); if (q[2] < -.1) continue;
          x.strokeStyle = `rgba(255,107,60,${1 - tail / .45})`; x.beginPath(); x.moveTo(cx + q[0] * R, cy + q[1] * R); x.lineTo(cx + r[0] * R, cy + r[1] * R); x.stroke();
        }
      });
      x.font = '500 11px "JetBrains Mono", monospace'; x.textBaseline = 'middle';
      P.forEach((p, i) => {
        const q = rot(p, a), o = Math.max(0, Math.min(1, (q[2] - .12) * 4)); if (!o) return;
        const X = cx + q[0] * R, Y = cy + q[1] * R, s = nodes[i].label, tw = x.measureText(s).width;
        x.globalAlpha = o; x.fillStyle = '#FF4B14'; x.beginPath(); x.arc(X, Y, 3.5, 0, TAU); x.fill();
        x.fillStyle = '#15171B'; x.fillRect(X - tw / 2 - 8, Y - 34, tw + 16, 22);
        x.fillStyle = '#fff'; x.fillText(s, X - tw / 2, Y - 22.5); x.globalAlpha = 1;
      });
    });
  }

  // FOOTER: wordmark built from dots that scatter away from the pointer.
  function wordmark(canvas, text) {
    let g, dots = [], id = 0; const m = { x: -999, y: -999 };
    const build = () => {
      g = fit(canvas); const { x, w, h } = g, step = 5;
      let s = h * 1.1; x.font = `700 ${s}px Oxanium, Arial`; s *= w / x.measureText(text).width;
      s = Math.min(s, h * 1.25); x.font = `700 ${s}px Oxanium, Arial`; x.textBaseline = 'middle'; x.fillStyle = '#000';
      x.clearRect(0, 0, w, h); x.fillText(text, (w - x.measureText(text).width) / 2, h / 2 + s * .06);
      const d = canvas.width / w, im = x.getImageData(0, 0, canvas.width, canvas.height).data; dots = [];
      for (let y = 0; y < h; y += step) for (let X = 0; X < w; X += step)
        if (im[(Math.floor(y * d) * canvas.width + Math.floor(X * d)) * 4 + 3] > 128) dots.push({ ox: X, oy: y, x: X, y, vx: 0, vy: 0, e: .04 + Math.random() * .04, f: .8 + Math.random() * .1 });
      paint();
    };
    const paint = () => { const { x, w, h } = g; x.clearRect(0, 0, w, h); x.fillStyle = getComputedStyle(canvas).color; dots.forEach(p => { x.beginPath(); x.arc(p.x, p.y, 1.5, 0, TAU); x.fill(); }); };
    const tick = () => {
      let live = false;
      dots.forEach(p => {
        const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
        if (d < 56) { const k = (56 - d) / 56 * 6; p.vx += dx / d * k; p.vy += dy / d * k; }
        p.vx *= p.f; p.vy *= p.f; p.x += p.vx + (p.ox - p.x) * p.e; p.y += p.vy + (p.oy - p.y) * p.e;
        if (Math.abs(p.x - p.ox) + Math.abs(p.y - p.oy) > .2) live = true;
      });
      paint(); id = live ? requestAnimationFrame(tick) : 0;
    };
    document.fonts.load('700 100px Oxanium').then(build); addEventListener('resize', build);
    if (calm) return;
    canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); m.x = e.clientX - r.left; m.y = e.clientY - r.top; if (!id) id = requestAnimationFrame(tick); });
    canvas.addEventListener('pointerleave', () => { m.x = m.y = -999; });
  }

  // HALFTONE ICON: '.' small dot, 'o' lit dot. Returns an SVG string.
  function dotIcon(rows, size = 64) {
    const n = rows.length, c = size / n;
    return `<svg class="dot-icon" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">` + rows.map((r, y) => [...r].map((ch, x) =>
      `<circle class="${ch === 'o' ? 'lit' : ''}" style="--d:${((x * 7 + y * 11) % 15) * .03}s" cx="${(x + .5) * c}" cy="${(y + .5) * c}" r="${c * .4}"/>`).join('')).join('') + '</svg>';
  }
  const ICONS = {
    link:   ['...........','......ooo..','.....o...o.','....o....o.','...o.oo.o..','...oo..oo..','..o.oo.o...','.o....o....','.o...o.....','..ooo......','...........'],
    dns:    ['...........','.ooooooooo.','.o.......o.','.o.o.o...o.','.ooooooooo.','...........','.ooooooooo.','.o.......o.','.o.o.o...o.','.ooooooooo.','...........'],
    route:  ['...........','.ooo.......','.o.o.......','.ooooooo...','.......o...','...ooooo...','...o.......','...ooooooo.','.......o.o.','.......ooo.','...........'],
    lock:   ['...........','...ooooo...','..o.....o..','..o.....o..','.ooooooooo.','.o.......o.','.o...o...o.','.o...o...o.','.o.......o.','.ooooooooo.','...........'],
    record: ['...........','.oooooo....','.o....oo...','.o.....oo..','.o.ooo..o..','.o......o..','.o.oooo.o..','.o......o..','.o.ooo..o..','.oooooooo..','...........'],
    page:   ['...........','.ooooooooo.','.o.o.o...o.','.ooooooooo.','.o.......o.','.o.ooooo.o.','.o.......o.','.o.ooooo.o.','.o.......o.','.ooooooooo.','...........'],
    mail:   ['...........','...........','.ooooooooo.','.oo.....oo.','.o.o...o.o.','.o..o.o..o.','.o...o...o.','.o.......o.','.ooooooooo.','...........','...........'],
    phone:  ['...ooooo...','...o...o...','...o...o...','...o...o...','...o...o...','...o...o...','...o...o...','...ooooo...','...o.o.o...','...ooooo...','...........'],
    shield: ['...........','.....o.....','..ooooooo..','.oo.....oo.','.o.....o.o.','.o....o..o.','.o.o.o...o.','..o.o...o..','...o...o...','....ooo....','...........']
  };
  return { sphere, wordmark, dotIcon, ICONS };
})();
```

### 15.6 `js/fs-landing.js`

```js
// js/fs-landing.js : wires the landing page. External file because the CSP blocks inline scripts.
document.addEventListener('DOMContentLoaded', () => {
  const { sphere, wordmark, dotIcon, ICONS } = FSScenes;
  sphere(document.getElementById('sphere'), { nodes: [
    { label: 'URL STRUCTURE', lat: 34, lon: -38 }, { label: 'DNS', lat: 8, lon: -8 },
    { label: 'REDIRECTS', lat: 42, lon: 30 }, { label: 'TLS CERTIFICATE', lat: -14, lon: 44 },
    { label: 'DOMAIN AGE', lat: 18, lon: 96 }, { label: 'PAGE CONTENT', lat: -28, lon: 158 },
    { label: 'SENDER', lat: 30, lon: -140 }, { label: 'MESSAGE TEXT', lat: -6, lon: -92 } ] });

  // [icon, title, text, sample running risk]. Risk values are illustrative and labelled "sample".
  const STATIONS = [
    ['link', 'URL structure', 'Lookalike letters, brand names buried in subdomains, raw IP hosts, the @ trick, random-looking names.', 14],
    ['dns', 'DNS', 'Does the name resolve? Short-lived records, missing mail policy, links pointing into private networks.', 21],
    ['route', 'Redirect chain', 'Every hop followed the way a browser would, down to the page you would really land on.', 38],
    ['lock', 'TLS certificate', 'Trust chain, name mismatch, expired or self-signed, or issued only hours ago.', 47],
    ['record', 'Domain registration', 'Asked live from the registry: how old the domain is, who registered it, whether it is on hold.', 68],
    ['page', 'Page behaviour', 'Password, card, OTP or Aadhaar fields, forms posting elsewhere, a brand the domain does not own.', 91] ];
  document.getElementById('stations').innerHTML = STATIONS.map(([i, h, p]) =>
    `<li class="station">${dotIcon(ICONS[i])}<h3 class="head h6">${h}</h3><p>${p}</p></li>`).join('');

  const st = [...document.querySelectorAll('.station')], risk = document.getElementById('risk');
  const ghost = document.querySelector('.scan-ghost'), beam = document.querySelector('.beam');
  FSMotion.sideways(document.querySelector('.scan'), document.getElementById('stations'), p => {
    let lit = -1;
    st.forEach((s, i) => { const on = s.getBoundingClientRect().left < innerWidth * .62; s.classList.toggle('is-on', on); if (on) lit = i; });
    risk.textContent = String(lit < 0 ? 0 : STATIONS[lit][3]).padStart(2, '0');
    gsap.set(ghost, { x: innerWidth * .35 - p * ghost.offsetWidth });
    gsap.set(beam, { x: -((p * 3) % 1) * 640 });
  });
  wordmark(document.getElementById('mark'), 'FRAUDSHIELD');
  FSMotion.init();
});
```

### 15.7 Sample page markup

Try it as `public/preview.html` first. When you merge it into `index.html`, keep your existing dialogs and load `core.js` and `landing.js` after these scripts.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>FraudShield: phishing and scam detection</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oxanium:wght@700&family=Instrument+Sans:wght@400;500&family=JetBrains+Mono:wght@500;600&family=Noto+Sans+Devanagari:wght@400;500&display=swap">
<link rel="stylesheet" href="css/fs-tokens.css"><link rel="stylesheet" href="css/fs-base.css"><link rel="stylesheet" href="css/fs-scenes.css">
<script src="js/vendor/gsap.min.js" defer></script><script src="js/vendor/ScrollTrigger.min.js" defer></script><script src="js/vendor/lenis.min.js" defer></script>
<script src="js/fs-motion.js" defer></script><script src="js/fs-scenes.js" defer></script><script src="js/fs-landing.js" defer></script>
</head>
<body class="fs site">
<header class="top dark">
  <div class="top-strip"><span>Verdicts: legit / suspicious / malicious</span><a class="u-line" href="/privacy.html">Privacy</a></div>
  <div class="top-bar">
    <a class="head h6" href="/">FraudShield</a>
    <nav class="mono" aria-label="Main">
      <a class="u-line" href="#pipeline">Detection</a><a class="u-line" href="#coverage">Coverage</a><a class="u-line" href="#support">Support</a>
    </nav>
    <button class="pill pill-fill" data-open="signup"><span data-label>Create account</span></button>
    <button class="menu-btn mono" aria-expanded="false" aria-controls="menu"><i aria-hidden="true"><b style="--n:0"></b><b style="--n:1"></b><b style="--n:2"></b><b style="--n:3"></b></i>Menu</button>
  </div>
  <div class="menu head h5" id="menu"><a href="#pipeline">Detection</a><a href="#coverage">Coverage</a><a href="#support">Support</a><a href="/" data-open="login">Sign in</a></div>
</header>

<section class="hero grid on-ink" data-top="dark">
  <div class="hero-copy">
    <p class="head h6" data-wipe>Phishing and scam detection</p>
    <h1 class="head h1" data-wipe=".1">Check every link before you tap it</h1>
    <p class="lead soft" data-wipe=".2">FraudShield opens links from your Gmail, Android SMS or a pasted message on its own server and tells you what it found.</p>
    <div class="hero-actions" data-rise=".3">
      <button class="pill pill-fill" data-open="signup" id="hero-cta"><span data-label>Start monitoring</span></button>
      <a class="pill" href="#pipeline"><span data-label>See the checks</span></a>
    </div>
  </div>
  <canvas class="hero-sphere" id="sphere" aria-hidden="true"></canvas>
</section>
<div class="hero-dusk" data-top="dark" aria-hidden="true"></div>

<section class="grid split" data-top="light">
  <h2 class="head h2 split-l" data-wipe><span class="ghost">No blocklist.</span> We open the link.</h2>
  <div class="split-r">
    <p class="lead" data-wipe>A phishing site registered this morning is on no list yet. So each link is resolved, connected to and read while you wait.</p>
    <div class="stat"><div class="head h0"><span data-count="6">6</span></div><p>Live checks on every link</p></div>
    <div class="stat"><div class="head h0"><span data-count="3">3</span></div><p>Ways in: Gmail, Android SMS, manual</p></div>
    <div class="stat"><div class="head h0"><span data-count="0">0</span></div><p>Static blocklists</p></div>
  </div>
</section>

<section class="scan on-ink" id="pipeline" data-top="light">
  <div class="scan-stage">
    <div class="scan-ghost head" aria-hidden="true">Six live checks</div>
    <p class="scan-gauge mono" style="color:var(--ink)"><span id="risk">00</span> risk <span style="color:#5F6063">(sample)</span></p>
    <svg class="scan-packet" viewBox="0 0 760 190" role="img" aria-label="A message being scanned">
  <g fill="none" stroke="#0F1114" stroke-width="2">
    <rect x="1" y="1" width="640" height="170" fill="#fff"/>
    <path d="M421 1l110 84 110-84M421 171l78-111M641 171l-78-111" stroke-opacity=".35"/>
    <path d="M421 1v170" stroke-opacity=".35"/>
    <path d="M0 171h760v19H0z" fill="#0F1114" stroke="none"/>
  </g>
  <text x="28" y="44" font-family="JetBrains Mono" font-size="13" fill="#5F6063">SMS / SAMPLE</text>
  <text x="28" y="92" font-family="JetBrains Mono" font-size="20" font-weight="600" fill="#0F1114">hxxps://kyc-update[.]example</text>
  <text x="28" y="124" font-family="JetBrains Mono" font-size="13" fill="#5F6063">FROM VM-BANKXX</text>
  <g class="beam"><rect x="700" y="0" width="3" height="171" fill="#1A1AE6"/><rect x="640" y="0" width="60" height="171" fill="#1A1AE6" opacity=".12"/></g>
</svg>
  </div>
  <div class="scan-floor"><ol class="scan-track" style="list-style:none;margin:0" id="stations"></ol></div>
</section>
<footer class="grid" style="padding-block:80px 24px"><canvas class="foot-mark" id="mark" style="grid-column:1/-1" role="img" aria-label="FraudShield"></canvas></footer>
</body>
</html>
```

## 16. Build order

1. Tokens, base styles and fonts on every page. Nothing should break, because the new classes are new names.
2. Investigate page and result. It is the product.
3. Shell, Overview, Detections and drawer.
4. Landing: header, hero, intro, FAQ, support, footer. Publish this much first.
5. Landing scenes: scan, then junction, then inbox. Each must also work as a plain list.
6. Integrations, Reports, Settings, dialogs, error pages.
7. Remove `console.css`, `landing.css` and `light.css` when no page loads them, and update the `sw.js` cache name.

**Prompt for an AI coding tool**

> Read design.md fully. Work in fraudshield-backend/public. Do step N of section 16 only. Keep every ID and data attribute listed in section 14 and every esc() and defang() call. Use only the tokens in fs-tokens.css. No inline scripts. Do not invent statistics, customers or logos. When done, check the page at 1440, 768 and 390 wide, with reduced motion, and by keyboard, then list anything that does not match the spec.

## 17. Final checklist

- [ ] Every heading starts on column 1, 5, 9 or 11
- [ ] One heading font, one text font, one mono font
- [ ] Verdicts always show colour, word and shape
- [ ] No orange in the console
- [ ] No link from a message is clickable, and all of them are defanged
- [ ] Every example is marked *sample*
- [ ] Waiting screen shows no invented progress
- [ ] Works with JavaScript scenes off, with reduced motion, at 200% zoom and by keyboard
- [ ] No console errors and no CSP violations
- [ ] `npm test` still passes
- [ ] No logo, image, font or script copied from the reference site