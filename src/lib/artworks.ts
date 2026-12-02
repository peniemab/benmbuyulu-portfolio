import type { Artwork } from "@/generated/prisma/client";
import type { Category } from "@/generated/prisma/enums";
import type { Locale } from "@/i18n/config";
import { pickLocalized } from "@/lib/localized";

export type GalleryFilter = "ALL" | Category;

export type ArtworkCardData = Pick<
  Artwork,
  | "id"
  | "title"
  | "slug"
  | "category"
  | "medium"
  | "year"
  | "imageUrl"
  | "description"
  | "colSpan"
  | "aspectRatio"
  | "stretch"
>;

export type ArtworkCardRaw = ArtworkCardData & Pick<Artwork, "titleEn" | "mediumEn">;

/** Values the atelier used to fill in automatically: a category, not a technique. */
const AUTOMATIC_MEDIUM = ["Peinture", "Sculpture"];

/** French technique typed in the atelier ("" when none was typed). */
export function frenchTechnique(medium: string) {
  return AUTOMATIC_MEDIUM.includes(medium.trim()) ? "" : medium.trim();
}

/** Technique in the visitor's language ("" when none was typed). */
export function techniqueOf(medium: string, mediumEn: string, locale: Locale) {
  return pickLocalized(frenchTechnique(medium), mediumEn, locale);
}

export function filterArtworks(
  artworks: ArtworkCardData[],
  filter: GalleryFilter,
): ArtworkCardData[] {
  if (filter === "ALL") return artworks;
  return artworks.filter((artwork) => artwork.category === filter);
}
