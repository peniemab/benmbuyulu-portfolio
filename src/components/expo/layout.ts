// Shared geometry of the walk-through exhibition (units are roughly metres).

export type ExpoPiece = {
  id: string;
  src: string;
  title: string;
  meta: string;
  href?: string;
  external?: boolean;
  linkLabel: string;
  /** Index into `rooms`. */
  room: number;
  /** "framed": painting with frame and mat. "photo": lightbox, for in situ and press photos. */
  look?: "framed" | "photo";
};

export type ExpoRoomInfo = {
  anchor: string;
  number: string;
  label: string;
  /** Room text shown at the door, like in a museum. */
  intro?: string;
  /** "dark": dimmed room with spotlights. */
  theme?: "light" | "dark";
};

export type RoomBounds = { room: number; front: number; back: number };

export const ROOM_WIDTH = 7;
export const ROOM_HEIGHT = 4.4;
export const EYE = 1.6;
export const ART_Y = 1.75;
/** Distance between two works on the same wall. */
const SPACING = 3.6;
const ROOM_GAP = 5;

export type PlacedPiece = ExpoPiece & { x: number; z: number; side: -1 | 1 };

/*
 * Museum circuit: in each room the visitor follows the left wall to the end
 * of the room, crosses, then comes back along the right wall. The works keep
 * their order: first half on the left (going in), second half on the right
 * (coming back).
 */
export function layoutExpo(pieces: ExpoPiece[]) {
  const placed: PlacedPiece[] = [];
  const doorways: { z: number; room: number }[] = [];
  const roomFirst: Record<number, number> = {};
  let start = -3.5;

  const roomIds = [...new Set(pieces.map((piece) => piece.room))];
  roomIds.forEach((room, r) => {
    const inRoom = pieces.filter((piece) => piece.room === room);
    const left = Math.ceil(inRoom.length / 2);
    const right = inRoom.length - left;
    if (r > 0) doorways.push({ z: start + ROOM_GAP / 2, room });
    roomFirst[room] = placed.length;
    inRoom.forEach((piece, i) => {
      const onLeft = i < left;
      const slot = onLeft ? i : right - 1 - (i - left);
      const side: -1 | 1 = onLeft ? -1 : 1;
      placed.push({ ...piece, side, x: side * (ROOM_WIDTH / 2 - 0.03), z: start - slot * SPACING });
    });
    start -= (Math.max(left, 1) - 1) * SPACING + ROOM_GAP;
  });

  const deepest = Math.min(-4, ...placed.map((piece) => piece.z));
  const endZ = deepest - 6;
  const bounds: RoomBounds[] = roomIds.map((room, r) => ({
    room,
    front: r === 0 ? 5.5 : doorways[r - 1].z,
    back: r < roomIds.length - 1 ? doorways[r].z : endZ,
  }));
  return { placed, doorways, roomFirst, endZ, bounds };
}

/*
 * A route is the list of stops the camera goes through, in scroll order (top of
 * the page first): the entrance, works face to face, then the far wall that
 * opens onto the biography. Scrolling moves along the route; at each stop the
 * camera keeps moving gently (it steps closer) so scrolling always shows something.
 *
 * There are two routes over the same scroll distance:
 * - "visit" (scrolling down from the top): in each room, left wall from the
 *   front to the back, cross, right wall from the back to the front.
 * - "return" (scrolling up from the biography): the visitor turns around and,
 *   room by room from the back, follows the right wall from the back to the
 *   front, crosses, then the left wall from the front to the back.
 */
export type Stop =
  | { kind: "entrance" }
  | { kind: "end" }
  | { kind: "piece"; index: number }
  /** Standing in front of a doorway, reading the room text. */
  | { kind: "door"; room: number; z: number };

export type Segment =
  | { kind: "hold"; stop: number; from: number; to: number }
  | { kind: "walk"; a: number; b: number; from: number; to: number };

export type Route = {
  /** Which way the visitor faces while walking: -1 into the rooms, 1 back to the entrance. */
  facing: -1 | 1;
  stops: Stop[];
  segments: Segment[];
  total: number;
};

const HOLD_ENTRANCE = 0.6;
const HOLD_WORK = 0.8;
const HOLD_END = 0.9;
const HOLD_DOOR = 0.9;

function timeline(stops: Stop[], placed: PlacedPiece[], endZ: number) {
  const zOf = (stop: Stop) =>
    stop.kind === "entrance"
      ? 2
      : stop.kind === "end"
        ? endZ + 4
        : stop.kind === "door"
          ? stop.z + 4
          : placed[stop.index].z;
  const sideOf = (stop: Stop) => (stop.kind === "piece" ? placed[stop.index].side : 0);
  const segments: Segment[] = [];
  let t = 0;
  stops.forEach((stop, i) => {
    const last = i === stops.length - 1;
    const hold =
      stop.kind === "entrance"
        ? HOLD_ENTRANCE
        : stop.kind === "end"
          ? HOLD_END
          : stop.kind === "door"
            ? HOLD_DOOR
            : HOLD_WORK;
    segments.push({ kind: "hold", stop: i, from: t, to: t + hold });
    t += hold;
    if (!last) {
      // Longer walks (crossing the room, going to another room) take more scrolling.
      const next = stops[i + 1];
      const distance = Math.abs(zOf(stop) - zOf(next)) + (sideOf(stop) !== sideOf(next) ? 3 : 0);
      const walk = Math.min(2.2, 0.55 + distance * 0.09);
      segments.push({ kind: "walk", a: i, b: i + 1, from: t, to: t + walk });
      t += walk;
    }
  });
  return { segments, total: t };
}

export function buildRoutes(
  placed: PlacedPiece[],
  endZ: number,
  doorways: { z: number; room: number }[],
) {
  const pieceStops = (indices: number[]): Stop[] => indices.map((index) => ({ kind: "piece", index }));

  // The visit pauses at each doorway before entering the next room.
  const visitStops: Stop[] = [{ kind: "entrance" }];
  placed.forEach((piece, i) => {
    const door = doorways.find((item) => item.room === piece.room);
    if (door && (i === 0 || placed[i - 1].room !== piece.room)) {
      visitStops.push({ kind: "door", room: door.room, z: door.z });
    }
    visitStops.push({ kind: "piece", index: i });
  });
  visitStops.push({ kind: "end" });

  // Return order, as walked from the biography back to the entrance.
  const rooms = [...new Set(placed.map((piece) => piece.room))].reverse();
  const walkedBack: number[] = [];
  for (const room of rooms) {
    const inRoom = placed.map((piece, i) => ({ piece, i })).filter(({ piece }) => piece.room === room);
    // In placing order the right wall already runs back to front, the left wall front to back.
    walkedBack.push(...inRoom.filter(({ piece }) => piece.side === 1).map(({ i }) => i));
    walkedBack.push(...inRoom.filter(({ piece }) => piece.side === -1).map(({ i }) => i));
  }
  const returnStops: Stop[] = [
    { kind: "entrance" },
    ...pieceStops([...walkedBack].reverse()),
    { kind: "end" },
  ];

  const visit: Route = { facing: -1, stops: visitStops, ...timeline(visitStops, placed, endZ) };
  const back: Route = { facing: 1, stops: returnStops, ...timeline(returnStops, placed, endZ) };
  return { visit, back };
}

function holdFraction(stop: number, route: Route) {
  const hold = route.segments.find((segment) => segment.kind === "hold" && segment.stop === stop);
  return hold ? (hold.from + 0.05) / route.total : 0;
}

/** Scroll fraction (0 to 1) where the visit reaches a room: its door, or its first work. */
export function visitFractionFor(room: number, firstPiece: number, route: Route) {
  let stop = route.stops.findIndex((item) => item.kind === "door" && item.room === room);
  if (stop < 0) stop = route.stops.findIndex((item) => item.kind === "piece" && item.index === firstPiece);
  return holdFraction(stop, route);
}

/** Scroll fraction where the visit stands in front of a given work. */
export function visitFractionForPiece(index: number, route: Route) {
  return holdFraction(
    route.stops.findIndex((item) => item.kind === "piece" && item.index === index),
    route,
  );
}

/** Smaller, optimised copy of a photo for use as a texture. */
export function textureUrl(src: string, width = 1080) {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`;
}
