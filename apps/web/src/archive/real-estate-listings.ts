/**
 * Archived Real Estate & Accommodation listing data (including Sarcon №87).
 *
 * Kept outside active routes so Vite excludes Sarcon imagery from the production
 * bundle while preserving all data and imagery (src/assets/sarcon, src/assets/properties,
 * src/assets/property-source) for the future dedicated Real Estate website.
 */
import sarconCover from "@/assets/sarcon/sarcon-01-cover.webp";
import sarconCoverPreview from "@/assets/sarcon/sarcon-01-cover-preview.webp";
import sarconCoverThumbnail from "@/assets/sarcon/sarcon-01-cover-thumb.webp";
import sarconSurroundings from "@/assets/sarcon/sarcon-02-surroundings.webp";
import sarconSurroundingsPreview from "@/assets/sarcon/sarcon-02-surroundings-preview.webp";
import sarconSurroundingsThumbnail from "@/assets/sarcon/sarcon-02-surroundings-thumb.webp";
import sarconLivingRoom from "@/assets/sarcon/sarcon-03-living-room.webp";
import sarconLivingRoomPreview from "@/assets/sarcon/sarcon-03-living-room-preview.webp";
import sarconLivingRoomThumbnail from "@/assets/sarcon/sarcon-03-living-room-thumb.webp";
import sarconStaircase from "@/assets/sarcon/sarcon-04-staircase.webp";
import sarconStaircasePreview from "@/assets/sarcon/sarcon-04-staircase-preview.webp";
import sarconStaircaseThumbnail from "@/assets/sarcon/sarcon-04-staircase-thumb.webp";
import sarconKitchen from "@/assets/sarcon/sarcon-05-kitchen.webp";
import sarconKitchenPreview from "@/assets/sarcon/sarcon-05-kitchen-preview.webp";
import sarconKitchenThumbnail from "@/assets/sarcon/sarcon-05-kitchen-thumb.webp";
import type { Listing, PropertyDetail } from "@/data/content";

export const propertyDetails: PropertyDetail[] = [
  {
    slug: "sarcon-87-renovated-villa-north-cyprus",
    title: "Sarcon №87 Property Listing",
    seoTitle: "Sarcon №87 Property Listing | FranklyEdu Global",
    seoDescription:
      "View photographs associated with the Sarcon №87 property listing and contact FranklyEdu Global to ask about current details.",
    eyebrow: "Sarcon №87 · Enquiry",
    reference: "Sarcon №87",
    propertyType: "Property listing",
    priceDisplay: "Price details not published",
    description: [
      "This page shows photographs associated with the Sarcon №87 property listing. Contact us to ask about its current details.",
      "Property particulars, price, location, and availability need confirmation before proceeding.",
    ],
    highlights: [],
    gallery: [
      {
        src: sarconCover,
        previewSrc: sarconCoverPreview,
        thumbnailSrc: sarconCoverThumbnail,
        width: 1600,
        alt: "Photograph associated with the Sarcon №87 property listing.",
        title: "Photo 1",
        category: "Property listing",
      },
      {
        src: sarconSurroundings,
        previewSrc: sarconSurroundingsPreview,
        thumbnailSrc: sarconSurroundingsThumbnail,
        width: 1136,
        alt: "Photograph associated with the Sarcon №87 property listing.",
        title: "Photo 2",
        category: "Property listing",
      },
      {
        src: sarconLivingRoom,
        previewSrc: sarconLivingRoomPreview,
        thumbnailSrc: sarconLivingRoomThumbnail,
        width: 1920,
        alt: "Photograph associated with the Sarcon №87 property listing.",
        title: "Photo 3",
        category: "Property listing",
      },
      {
        src: sarconStaircase,
        previewSrc: sarconStaircasePreview,
        thumbnailSrc: sarconStaircaseThumbnail,
        width: 1920,
        alt: "Photograph associated with the Sarcon №87 property listing.",
        title: "Photo 4",
        category: "Property listing",
      },
      {
        src: sarconKitchen,
        previewSrc: sarconKitchenPreview,
        thumbnailSrc: sarconKitchenThumbnail,
        width: 1920,
        alt: "Photograph associated with the Sarcon №87 property listing.",
        title: "Photo 5",
        category: "Property listing",
      },
    ],
    contactEmail: "emmanuel@frankedu-global.com",
    contactPhone: "+90 548 850 4146",
    whatsappMessage:
      'Hello FranklyEdu Global, I\'m interested in "Sarcon №87 Property Listing". Could you share current information?',
  },
];

export function getPropertyBySlug(slug: string): PropertyDetail | undefined {
  return propertyDetails.find((p) => p.slug === slug);
}

export const accommodationListings: Listing[] = [];

export const realEstateListings: Listing[] = [
  {
    slug: "sarcon-87-renovated-villa-north-cyprus",
    title: "Sarcon №87 Property Listing",
    type: "Property listing",
    price: "Price details not published",
    features: [],
    image: sarconCover,
    imageAlt: "Photograph associated with the Sarcon №87 property listing.",
    detailSlug: "sarcon-87-renovated-villa-north-cyprus",
  },
];
