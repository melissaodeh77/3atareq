# Brand assets

The text attachment and inline reference supplied by the requester guided the palette. Primary teal, warm cream, muted gold, and dark ink follow the brief. The matching 550×550 listing raster retains its original color and type. Cropping removes exterior padding without altering the proportions of the mark. [Original listing asset](https://yummy.ps/upload/1590/030e204f-78ef-11f0-83b4-7c1e52787998%402x.jpg)

| Asset                                                      | Use                                                                |
| ---------------------------------------------------------- | ------------------------------------------------------------------ |
| `frontend/src/assets/brand/reference.jpg`                  | Preserved source raster                                            |
| `frontend/public/brand/wordmark.webp`                      | Cropped display wordmark                                           |
| `frontend/public/brand/favicon.png`                        | Favicon derived from the source                                    |
| `frontend/public/images/coffee-cookies-{640,1200}.webp`    | Hero and QR welcome photograph                                     |
| `frontend/public/images/cappuccino-pairing-{560,960}.webp` | Illustrative recommendation photograph                             |
| `frontend/public/images/social.jpg`                        | Social preview combining the original wordmark and hero photograph |
| `frontend/public/images/demo-drinks/*.jpg`                 | Six locally hosted 360 × 360 drink photos for the demo catalog     |

The built-in ImageGen tool created the two photographs. The images use generic tableware and carry no packaging or logos. The Yummy references are delivery listings for the brand. Facebook was inaccessible during research, and the listings supplied no approved product photographs for this experience. Replace the editorial WebP variants with approved crops when the brand provides them. [Academy listing](https://yummy-app.com/3a-taree2-academy/?language=ar) · [Rafidia listing](https://yummy-app.com/3a-taree2-rafidia)

Phase 2 drink images are ImageGen illustrations cropped from a six-photo sheet with warm travertine and cream linen. The images show cappuccino, latte, Americano, espresso, mocha, and iced latte in generic tableware. The selection screen identifies the photos and items as demo content. Approved menu and product photography are still needed for a verified catalog.

Phase 5 reuses the existing illustrative demo cookie photos in Cookie Experiences, the customer prompt, and the feedback form. Photos have localized illustrative-asset labels. Official product photography and café-confirmed cookie specifications are still needed for a live catalog.

The Phase 7 certificate uses the original bundled wordmark and existing Arabic and Latin typefaces. Staff and administrative catalog editors select only existing illustrative product assets. Verified branch coordinates and official product photography remain open business inputs.

## Image generation prompts

Phase 4 uses three locally hosted 440 × 460 JPEG crops in `frontend/public/images/demo-cookies/`: `chocolate-chunk.jpg`, `double-chocolate.jpg`, and `oat-cookie.jpg`. The built-in ImageGen tool produced an editorial triptych with generic ceramic tableware, cream linen, and warm travertine. The crops are illustrative demo assets with no commercial menu, ingredients, size, package or availability claims. Approved product photography and catalog information remain outstanding.

**Hero** — Use case photorealistic-natural, asset for an editorial Palestinian coffee-house website hero. Landscape image 3:2 with close editorial still life that fills the frame. A substantial deep muted teal ceramic cappuccino cup with detailed rosetta latte art and matching dark teal saucer left of center, two large chocolate chunk cookies on a small cream ceramic plate at lower right, and a loosely folded oat linen napkin underneath the cookie plate. Tan travertine cafe table, soft dark teal tile wall at top edge, strong late afternoon window sunlight from upper left, authentic shadows and tactile natural surfaces. Shot overhead at about 55 degrees, premium independent food journal, warm highlights and deep real contrast, beautiful sharp textures. Frame the objects within middle 80 percent. No people, no text, no logo, no watermark, no borders. Single composed photograph.

**Pairing** — Use case photorealistic-natural, asset for an editorial Palestinian coffee-house website pairing section. Landscape 3:2 close-up of one thick visibly crumbly dark chocolate chunk cookie broken in half on a cream scalloped plate in bottom center, cappuccino in a muted teal glazed cup behind at upper left, softly blurred shadow details. Cream linen and soft beige stone, warm slanting daylight, texture-focused premium independent food journal, realistic food photography. No lettering, no logo, no watermark, no borders. Center subjects for responsive crop.
