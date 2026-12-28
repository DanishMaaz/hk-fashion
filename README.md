# H.K Fashion — boutique website

A fast, static website for **H.K Fashion**, B.H. Complex, No. 11/12, A.S. Char Street, Chickpet, Bengaluru, Karnataka 560053.

- **Live site:** https://danishmaaz.github.io/hk-fashion/
- **Repository:** https://github.com/DanishMaaz/hk-fashion
- **Enquiries:** WhatsApp and click-to-call on [+91 86606 63399](tel:+918660663399)
- **Hosting:** GitHub Pages — free, HTTPS, no server, no database, no subscriptions.

The page is fully readable without JavaScript. JavaScript only fills in prices/photos from `js/catalog.js`, personalises WhatsApp links, opens the mobile menu and animates sections into view.

---

## What is inside

```
hk-fashion/
├── index.html                  Main page (hero, 5 shelves, visit, contact form)
├── 404.html                    Friendly "page not found" page
├── robots.txt                  Search-engine crawl rules
├── sitemap.xml                 Single-page sitemap
├── site.webmanifest            Installable web-app metadata
├── css/styles.css              All styles (royal maroon, ivory, antique gold)
├── js/catalog.js               ← EDIT THIS for prices, names and photos
├── js/main.js                  Front-end behaviour
└── assets/
    ├── fonts/                  Self-hosted Cormorant Garamond + Jost (OFL)
    ├── icons/                  Favicon and app icons
    └── images/
        ├── products/           ← PUT PRODUCT PHOTOS HERE
        └── social/             1200×630 WhatsApp/social share image
```

No trackers, no analytics, no cookies and no third-party runtime requests (fonts and images are served from the site itself).

---

## Preview on your computer

You do not need any tools to view the page — double-click `index.html`. For a more accurate preview (and to test the manifest), run a tiny local server from this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

---

## Add prices

Open `js/catalog.js` in any text editor. Prices are plain numbers only — no `₹`, dots or commas.

**Option A — one starting price per shelf (fastest):**

```js
kurtis: {
  name: "Kurtis",
  startingPrice: 499,
  products: [ ... ]
}
```

The shelf heading, quick-link card and any product without its own price will then show **Starting from ₹499** / **From ₹499**.

**Option B — a price for each product:**

```js
{ id: "kurtis-01", name: "Floral Printed Kurti", price: 749, image: null, alt: "" }
```

That price appears **below the photo**, Amazon-style. A product with its own `price` overrides `startingPrice`; a product with `price: null` falls back to the shelf's `startingPrice`, or shows **Ask for price** if neither is set.

**Current status:** all prices are `null` because actual amounts have not been supplied yet, so the site shows **Ask for price** everywhere. Nothing is invented.

After editing, save, commit and push. GitHub Pages republishes automatically in about a minute.

---

## Add product photos

1. Save your photo as a JPG or WebP. Recommended: **portrait 4:5**, about **800 × 1000 px**, under **400 KB**.
2. Give it a simple lowercase name with no spaces, for example `kurtis-01.jpg`.
3. Upload it to `assets/images/products/` (on GitHub: open that folder → **Add file** → **Upload files**).
4. In `js/catalog.js`, point the product's `image` to it:

```js
{ id: "kurtis-01", name: "Floral Printed Kurti", price: 749, image: "assets/images/products/kurtis-01.jpg", alt: "Floral printed straight kurti in maroon" }
```

5. Optional: write a short `alt` description for accessibility and Google Image search. If left empty, one is generated from the product and shelf name.

While `image` is `null`, or if a photo fails to load, the illustrated placeholder with the **Photo coming soon** badge stays visible. Once a photo loads, it covers the placeholder and the badge disappears automatically. The image area is a 4:5 portrait crop.

Each shelf currently has **4 product slots**:

| Shelf | Product IDs |
| --- | --- |
| Kurtis | `kurtis-01` … `kurtis-04` |
| Kurti Sets | `kurti-sets-01` … `kurti-sets-04` |
| Jumbo Sets | `jumbo-sets-01` … `jumbo-sets-04` |
| Leggings | `leggings-01` … `leggings-04` |
| Straight Pants | `straight-pants-01` … `straight-pants-04` |

Product names can be renamed freely in `js/catalog.js`. Product titles, prices and photo slots are filled in from the catalogue when the page loads. The static HTML carries the same default names and **Ask for price** text, so the page still looks complete if JavaScript is disabled.

To show more than four products on a shelf, duplicate a product entry in `js/catalog.js` and its matching `<article class="product-card reveal" data-product="…" data-shelf="…">` block in `index.html`, keeping the `id`/`data-product` values identical.

---

## Change the phone number or WhatsApp

Everything is driven by the top of `js/catalog.js`:

```js
whatsappNumber: "918660663399",   // country code + number, digits only
phoneNumber: "+918660663399",     // used for tel: links
phoneDisplay: "+91 86606 63399",  // what visitors see
currency: "₹",
```

If the number changes, also update the pre-filled fallback `wa.me`/`tel:` links in `index.html` (search for `918660663399`) so visitors without JavaScript still reach the right place.

---

## Editing and publishing

This folder is its own Git repository connected to GitHub. From inside `hk-fashion/`:

```bash
git add .
git commit -m "Add prices and photos"
git push
```

Or edit files directly on GitHub in the browser (**Add file → Upload files**, or open `js/catalog.js` → pencil icon → **Commit changes**). The site updates automatically — there is no build step.

**GitHub Pages configuration:** Settings → Pages → Source: *Deploy from a branch* → Branch `main`, folder `/ (root)`. The empty `.nojekyll` file tells GitHub Pages to serve every file as-is.

### If you later buy a custom domain

1. Add the domain in GitHub **Settings → Pages → Custom domain** and create the DNS records GitHub shows.
2. Tick **Enforce HTTPS** once the certificate is issued.
3. Replace these absolute `https://danishmaaz.github.io/hk-fashion/` URLs with your new domain:
   - `index.html` — canonical link, `og:url`, `og:image`, `twitter:image`, JSON-LD `url` / `image` / `logo` / `@id`
   - `robots.txt`, `sitemap.xml`
   - `404.html` — `/hk-fashion/` paths for icons, CSS, home link
4. Add a `CNAME` file containing only your domain name.

---

## Design notes

- **Palette:** deep maroon (`#3a0c19` / `#551426`), warm ivory (`#fcf8f0`), antique gold (`#d8b577` / `#b58a43`).
- **Type:** self-hosted Cormorant Garamond (headings) and Jost (body), both under the SIL Open Font License — licence texts are in `assets/fonts/`.
- **Artwork:** the arch poster, shelf illustrations, icons, map illustration, favicons and share image were all drawn/made for this site. No stock photos or third-party logos are used.
- **Accessibility:** skip link, semantic landmarks, visible focus styles, labelled icon buttons, AA-checked colour contrast for body text, reduced-motion support and a no-JavaScript fallback.
- **Responsive:** five-column shelf quick-nav on desktop, two columns on phones; four-column product grids on desktop and two columns on phones; sticky Call/WhatsApp bar at the bottom on small screens.

---

## Remaining placeholders

- **Prices:** intentionally show **Ask for price** until real amounts are added to `js/catalog.js`.
- **Photos:** intentionally show hand-drawn garment illustrations with **Photo coming soon** until photos are added to `assets/images/products/` and linked in `js/catalog.js`.
- **Opening hours / social media:** deliberately omitted because they were not confirmed. Add them only when you have verified details.
