# Archived Pages & Listing Data

These files were moved out of active `src/routes/` and `src/data/content.ts` during the public website scope cleanup so they are not routed or bundled into the active production site while remaining preserved for future reuse:

- `real-estate-listings.ts` — Sarcon №87 property detail and listing data (referencing `src/assets/sarcon/`, `src/assets/properties/`, and `src/assets/property-source/`, all preserved on disk).
- `pages/real-estate.tsx` & `pages/real-estate_.$slug.tsx` — Standalone Real Estate listing and property detail pages.
- `pages/accommodation.tsx` — Accommodation listings page.
- `pages/marketplace.tsx` — Marketplace overview page (for future jobs and other offerings).
- `pages/services.tsx` — Standalone Services page.

To connect a future dedicated Real Estate website, set `externalServices.realEstateUrl` in `src/data/site.ts`.
