import type { ExpoPiece, ExpoRoomInfo } from "@/components/expo/layout";
import type { getPortfolioPageData } from "@/lib/get-portfolio";

type PortfolioData = Awaited<ReturnType<typeof getPortfolioPageData>>;

/**
 * Turns the published content into the rooms of the 3D exhibition:
 * Works, then In situ and Publications when they have photos.
 */
export function buildExpo(data: PortfolioData) {
  const { labels } = data;
  const rooms: ExpoRoomInfo[] = [];
  const pieces: ExpoPiece[] = [];
  const addRoom = (anchor: string, label: string, extra: Partial<ExpoRoomInfo> = {}) => {
    rooms.push({ anchor, label, number: `${labels.expo.room} ${rooms.length + 1}`, ...extra });
    return rooms.length - 1;
  };

  const works = addRoom("oeuvres", labels.nav.works);
  for (const artwork of data.artworks) {
    pieces.push({
      id: artwork.id,
      src: artwork.imageUrl,
      title: `${artwork.title} (${artwork.year})`,
      // The technique when Ben typed one, otherwise painting / sculpture.
      meta:
        artwork.medium ||
        (artwork.category === "SCULPTURE" ? labels.gallery.sculpture : labels.gallery.painting),
      href: `/oeuvres/${artwork.slug}`,
      linkLabel: labels.gallery.discover,
      room: works,
    });
  }

  const inSitu = data.inSitu.filter((item) => item.imageUrl);
  if (inSitu.length > 0) {
    const room = addRoom("in-situ", labels.nav.inSitu, {
      intro: labels.expo.insituIntro,
      theme: "dark",
    });
    for (const item of inSitu) {
      pieces.push({
        id: item.id,
        src: item.imageUrl,
        title: item.title,
        meta: [item.place, item.year].filter(Boolean).join(" · "),
        linkLabel: "",
        room,
        look: "photo",
      });
    }
  }

  const publications = data.publications.filter((item) => item.imageUrl);
  if (publications.length > 0) {
    const room = addRoom("publications", labels.nav.publications, {
      intro: labels.expo.publicationsIntro,
    });
    for (const item of publications) {
      pieces.push({
        id: item.id,
        src: item.imageUrl,
        title: item.title,
        meta: [item.source, item.year].filter(Boolean).join(" · "),
        href: item.url || undefined,
        external: true,
        linkLabel: labels.expo.read,
        room,
        look: "photo",
      });
    }
  }

  return { pieces, rooms };
}
