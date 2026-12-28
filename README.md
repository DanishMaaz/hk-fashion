# H.K Fashion — boutique website

A fast, static website for **H.K Fashion**, B.H. Complex, No. 11/12, A.S. Char Street, Chickpet, Bengaluru, Karnataka 560053.

- **Live site:** https://danishmaaz.github.io/hk-fashion/
- **Owner Studio (private editor):** https://danishmaaz.github.io/hk-fashion/admin/
- **Repository:** https://github.com/DanishMaaz/hk-fashion
- **Enquiries:** WhatsApp and click-to-call on [+91 86606 63399](tel:+918660663399)
- **Hosting:** GitHub Pages — free, HTTPS, no server, no database, no subscriptions.

The page is fully readable without JavaScript. JavaScript only fills in prices/photos from `js/catalog.js`, personalises WhatsApp links, opens the mobile menu and animates sections into view.

The boutique owner can update photos, names, prices and the shop phone from a phone or computer using **Owner Studio** — no coding and no paid backend. See [Owner Studio](#owner-studio--edit-without-code) below.

---

## What is inside

```
hk-fashion/
├── index.html                  Main page (hero, 5 shelves, visit, contact form)
├── 404.html                    Friendly "page not found" page
├── robots.txt                  Search-engine crawl rules
├── sitemap.xml                 Single-page sitemap
├── site.webmanifest            Installable web-app metadata
├── admin/                      Owner Studio — private, no-index editing page
│   ├── index.html              Sign-in gate, products/photos, shop phone, help
│   ├── admin.css               Studio styles (same maroon/ivory/gold palette)
│   └── admin.js                Photo cropper + GitHub publishing logic
├── css/styles.css              All styles (royal maroon, ivory, antique gold)
├── js/catalog.js               ← Shop data: prices, names, photos, phone
├── js/main.js                  Front-end behaviour
└── assets/
    ├── fonts/                  Self-hosted Cormorant Garamond + Jost (OFL)
    ├── icons/                  Favicon and app icons
    └── images/
        ├── products/           ← Product photos live here
        └── social/             1200×630 WhatsApp/social share image
```

The public page has no trackers, no analytics, no cookies and no third-party runtime requests (fonts and images are served from the site itself). Owner Studio is a separate private page that talks only to `api.github.com` and never loads on the public page.

---

## Preview on your computer

You do not need any tools to view the page — double-click `index.html`. For a more accurate preview (and to test the manifest), run a tiny local server from this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

---

## Owner Studio — edit without code

**Open:** https://danishmaaz.github.io/hk-fashion/admin/ (there is also a discreet **Owner studio** link in the website footer).

Owner Studio is a static page in this repository. There is no server, database or subscription: when the owner presses **Save changes**, the browser sends the edits straight to GitHub using the owner's own fine-grained access token. GitHub Pages then republishes the website automatically, usually within a minute.

### One-time setup: create the owner's access token

Each device/browser the owner uses needs a token once. The token is never written into the repository or the website.

1. Sign in to GitHub as the account that owns this repository (`DanishMaaz`) and open **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token** (direct link: <https://github.com/settings/personal-access-tokens/new>).
2. **Token name:** e.g. `H.K Fashion Owner Studio`. Choose an **Expiration** the owner is comfortable with (GitHub will ask them to sign in again when it expires).
3. **Repository access:** choose **Only select repositories** and tick **`hk-fashion`**.
4. **Repository permissions:** set **Contents** to **Read and write**. Nothing else is required.
5. Press **Generate token** and copy the token (`github_pat_…`).
6. Open <https://danishmaaz.github.io/hk-fashion/admin/>, paste the token and press **Open my studio**. Leave **Keep me signed in on this device** ticked on a personal phone/computer; untick it on a shared device.

The token is stored only in that browser's local storage (ticked) or session storage (unticked). To disconnect a device, press **Sign out** in the studio. A classic token with `repo` scope also works, but a fine-grained token limited to this one repository is safer.

### What the owner can change

| Tab | What it edits | What happens on save |
| --- | --- | --- |
| **Products & photos** | Per shelf: a shelf **starting price**; per product: **name**, **price**, optional **photo description**, and the photo itself | Updates `js/catalog.js`, uploads optimised photos to `assets/images/products/`, deletes old photo files that are no longer used |
| **Shop phone** | The single 10-digit Indian mobile number used for calls and WhatsApp | Updates `js/catalog.js` **and** the no-JavaScript fallback links, visible numbers, metadata and JSON-LD in `index.html` and `404.html` |
| **How it works** | Built-in instructions for the owner | Nothing — reference only |

**Prices:** prices are whole rupees (digits only). A product price shows below its photo. A shelf starting price shows as “Starting from ₹…” in the shelf heading and quick links, and products without their own price show “From ₹…”. Leave both blank and the card shows **Ask for price** — no price is invented.

**Photos:** press **Upload photo** or **Replace photo**, choose a picture, then zoom/slide inside the 4:5 crop dialog and press **Use this photo**. The browser crops and resizes it to 800 × 1000 px JPEG, reducing quality step by step to keep it around 420 KB or less. Press **Remove photo** to stage a removal (it can be undone before saving). Uploaded files are named with a fresh suffix (`kurtis-01-<stamp>.jpg`) so browsers and the GitHub Pages cache show the new picture immediately; when a photo is replaced or removed, the previous file is deleted in the same commit only if nothing else references it.

**Saving:** press **Save changes** in the sticky top bar. Changes are staged locally first, so nothing goes live until Save. A single commit is created with GitHub's Git Data API and `main` is moved without force, so a save can never overwrite changes made elsewhere; if the repository moved on since the page loaded, the studio refuses to publish and asks for a reload. A success notice links to the commit, and every save is a dated checkpoint in the repository's history. Closing or reloading the tab with unsaved edits asks for confirmation.

**Shop address, wording and opening hours:** these are not edited in Owner Studio. They live in `index.html` / `css/styles.css` on GitHub.

**Social-share picture:** `assets/images/social/hk-fashion-share.png` is a static 1200×630 image that currently includes the phone number. Changing the phone in Owner Studio updates the page and metadata, but this PNG must be regenerated separately if the number changes.

### Troubleshooting Owner Studio

| Message | What it means |
| --- | --- |
| Token was not accepted / no longer accepted | The token is wrong, was revoked, or has expired. Create a new fine-grained token and sign in again. |
| Can read the website but not save changes | The token's **Contents** permission is read-only. Edit the token and set it to **Read and write** for `hk-fashion`. |
| Repository could not be found | The token does not include `hk-fashion` under **Only select repositories**. |
| Website was updated somewhere else | A different tab, device or GitHub edit moved `main` after this page loaded. Reload the studio, re-check the latest version and reapply the edit. |
| Changes don't show on the public site yet | GitHub Pages normally rebuilds in under a minute. Hard-refresh the public page; photo URLs are cache-busted on every upload. |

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

The easiest way to change the number is **Owner Studio → Shop phone**: it updates all three values above and the pre-filled fallback `wa.me`/`tel:` links, visible numbers, metadata and JSON-LD in `index.html` and `404.html` in one commit. If you edit by hand instead, search both HTML files for `918660663399`, `8660663399`, `86606&nbsp;63399`, `86606 63399` and `+91-8660663399` and replace every form consistently (and regenerate the social-share image as noted above).

---

## Editing and publishing

For routine changes, use [Owner Studio](#owner-studio--edit-without-code). The manual routes below still work for layout, wording, address or adding more shelves/products.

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
