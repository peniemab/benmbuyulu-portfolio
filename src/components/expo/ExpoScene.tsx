"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { MeshReflectorMaterial, useTexture } from "@react-three/drei";
import { easing } from "maath";
import { Suspense, useMemo, useRef, type MutableRefObject } from "react";
import * as THREE from "three";
import {
  ART_Y,
  EYE,
  ROOM_HEIGHT,
  ROOM_WIDTH,
  textureUrl,
  type ExpoRoomInfo,
  type PlacedPiece,
  type RoomBounds,
  type Route,
  type Stop,
} from "@/components/expo/layout";

type SceneProps = {
  placed: PlacedPiece[];
  doorways: { z: number; room: number }[];
  bounds: RoomBounds[];
  rooms: ExpoRoomInfo[];
  endZ: number;
  routes: { visit: Route; back: Route };
  /** Which route the camera follows: the visit, or the way back from the biography. */
  route: MutableRefObject<"visit" | "back">;
  endSrc?: string;
  /** Scroll position through the exhibition (0 to 1). */
  progress: MutableRefObject<number>;
  onFocusChange: (index: number) => void;
  /** Room whose door the visitor stands at (-1 when none). */
  onDoorChange: (room: number) => void;
  /** True while the visitor is inside a dimmed room. */
  onDarkChange: (dark: boolean) => void;
  /** A work was clicked. */
  onOpen: (piece: PlacedPiece) => void;
  /** Index of the work the visitor is stepping into before its page opens (-1 when none). */
  leaving: MutableRefObject<number>;
  onReady: () => void;
  active: boolean;
  mobile: boolean;
};

const WALL = "#f3efe8";
/** Dimmed room (In situ). */
const DARK_WALL = "#2a2724";
const DARK_FOG = new THREE.Color("#16130f");
const LIGHT_FOG = new THREE.Color("#efeae2");

/** Width of the carpet running down the middle of the rooms. */
const RUNNER_WIDTH = 1.7;

const isDark =(rooms: ExpoRoomInfo[], room: number) =>
  rooms[room]?.theme === "dark";

/** Room number and name painted on the lintel above a doorway. */
function useSignTexture(number: string, label: string) {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    ctx.fillStyle = "#1d1a17";
    ctx.textAlign = "center";
    ctx.font = `500 44px ${font}`;
    ctx.fillText(number.toUpperCase(), 512, 86);
    ctx.font = `400 112px ${font}`;
    ctx.fillText(label, 512, 206);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }, [number, label]);
}

/** Real size of each framed work once its photo is known (for framing the camera). */
const artSizes = new Map<string, readonly [number, number]>();
const WARM = "#ffe7c2";

/** Soft round light cast on the wall above each work. */
function useGlowTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext("2d")!;
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, "rgba(255,226,180,0.75)");
    gradient.addColorStop(0.5, "rgba(255,226,180,0.22)");
    gradient.addColorStop(1, "rgba(255,226,180,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
}

function fitArt(texture: THREE.Texture, maxHeight: number, maxWidth: number) {
  const image = texture.image as { width: number; height: number } | undefined;
  const ratio = image && image.height ? image.width / image.height : 0.8;
  let height = maxHeight;
  let width = height * ratio;
  if (width > maxWidth) {
    width = maxWidth;
    height = width / ratio;
  }
  return [width, height] as const;
}

function prepare(texture: THREE.Texture | THREE.Texture[]) {
  for (const item of Array.isArray(texture) ? texture : [texture]) {
    item.colorSpace = THREE.SRGBColorSpace;
    item.anisotropy = 8;
  }
}

/** Empty frame shown while the photo is on its way. */
function ArtworkPlaceholder({ piece }: { piece: PlacedPiece }) {
  return (
    <group
      position={[piece.x, ART_Y, piece.z]}
      rotation={[0, piece.side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
    >
      <mesh position={[0, 0, 0.02]}>
        <boxGeometry args={[1.5, 1.85, 0.05]} />
        <meshStandardMaterial color="#e4ddd2" />
      </mesh>
    </group>
  );
}

/** Tilt and distance from the wall of a spot's beam. */
const BEAM_TILT = 0.62;
const BEAM_Z = 0.72;

/**
 * Light beam without visible edges: it fades towards its outline, towards the
 * floor, and where it meets the wall.
 */
const beamShader = {
  uniforms: { color: { value: new THREE.Color(WARM) }, strength: { value: 0.16 } },
  vertexShader: /* glsl */ `
    varying vec3 vNormalView;
    varying vec3 vToEye;
    varying float vDown;
    varying float vFromWall;
    void main() {
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      vNormalView = normalMatrix * normal;
      vToEye = -view.xyz;
      vDown = 1.0 - uv.y;
      vFromWall = ${BEAM_Z.toFixed(2)} + position.y * ${Math.sin(BEAM_TILT).toFixed(4)} + position.z * ${Math.cos(BEAM_TILT).toFixed(4)};
      gl_Position = projectionMatrix * view;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform float strength;
    varying vec3 vNormalView;
    varying vec3 vToEye;
    varying float vDown;
    varying float vFromWall;
    void main() {
      float facing = abs(dot(normalize(vNormalView), normalize(vToEye)));
      float alpha = strength * pow(facing, 2.5);
      alpha *= pow(1.0 - vDown, 1.5);
      alpha *= smoothstep(0.0, 0.8, vFromWall);
      gl_FragColor = vec4(color, alpha);
      #include <colorspace_fragment>
    }
  `,
};

/**
 * Ceiling spot with its soft beam, aimed at a work hung on the wall.
 * Local frame: origin at the foot of the wall, +z out into the room.
 */
function CeilingSpot() {
  return (
    <>
      <group position={[0, ROOM_HEIGHT - 0.12, 1.4]} rotation={[-0.62, 0, 0]}>
        <mesh>
          <cylinderGeometry args={[0.13, 0.16, 0.32, 24]} />
          <meshStandardMaterial color="#1d1a17" roughness={0.5} />
        </mesh>
        <mesh position={[0, -0.165, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.12, 24]} />
          <meshBasicMaterial
            color="#fff4dc"
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>
      <mesh position={[0, 3.3, BEAM_Z]} rotation={[BEAM_TILT, 0, 0]}>
        <coneGeometry args={[1.7, 2.5, 64, 12, true]} />
        <shaderMaterial
          args={[beamShader]}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

function Artwork({
  piece,
  url,
  glow,
  spot,
  onOpen,
}: {
  piece: PlacedPiece;
  url: string;
  glow: THREE.Texture;
  /** Lit by its own ceiling spot (dimmed rooms), like the work at the far end. */
  spot: boolean;
  onOpen: (piece: PlacedPiece) => void;
}) {
  const texture = useTexture(url, prepare) as THREE.Texture;
  const [width, height] = fitArt(texture, 1.75, 2.6);
  artSizes.set(piece.id, [width, height]);
  const group = useRef<THREE.Group>(null);
  const hovered = useRef(false);

  const fade = useRef<THREE.MeshBasicMaterial>(null);

  useFrame((_, delta) => {
    if (fade.current && fade.current.opacity < 1) {
      fade.current.opacity = Math.min(1, fade.current.opacity + delta * 2.5);
    }
    if (!group.current) return;
    const target = hovered.current ? 1.04 : 1;
    easing.damp3(group.current.scale, [target, target, 1], 0.2, delta);
  });

  return (
    <group
      position={[piece.x, ART_Y, piece.z]}
      rotation={[0, piece.side === -1 ? Math.PI / 2 : -Math.PI / 2, 0]}
    >
      <mesh position={[0, 0.55, -0.005]}>
        <planeGeometry args={[width * 2.6, height * 2.2]} />
        <meshBasicMaterial
          map={glow}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {spot ? (
        <group position={[0, -ART_Y, 0]}>
          <CeilingSpot />
        </group>
      ) : null}
      <group
        ref={group}
        onClick={(event) => {
          event.stopPropagation();
          onOpen(piece);
        }}
        onPointerOver={() => {
          hovered.current = true;
          document.body.style.cursor = piece.href ? "pointer" : "";
        }}
        onPointerOut={() => {
          hovered.current = false;
          document.body.style.cursor = "";
        }}
      >
        {piece.look === "photo" ? (
          <>
            {/* Lightbox standing off the wall: a photo, not a painting. */}
            <mesh position={[0, 0, 0.06]}>
              <boxGeometry args={[width + 0.04, height + 0.04, 0.1]} />
              <meshStandardMaterial color="#0d0c0b" roughness={0.4} />
            </mesh>
            <mesh position={[0, 0, 0.001]}>
              <planeGeometry args={[width + 0.6, height + 0.6]} />
              <meshBasicMaterial
                map={glow}
                transparent
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0, 0.112]}>
              <planeGeometry args={[width, height]} />
              <meshBasicMaterial
                ref={fade}
                map={texture}
                toneMapped={false}
                transparent
                opacity={0}
              />
            </mesh>
          </>
        ) : (
          <>
            {/* Frame, white mat, then the work itself (unlit so colours stay true). */}
            <mesh position={[0, 0, 0.02]} castShadow>
              <boxGeometry args={[width + 0.16, height + 0.16, 0.05]} />
              <meshStandardMaterial color="#1d1a17" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0, 0.047]}>
              <planeGeometry args={[width + 0.1, height + 0.1]} />
              <meshBasicMaterial color="#fbfaf7" />
            </mesh>
            <mesh position={[0, 0, 0.05]}>
              <planeGeometry args={[width, height]} />
              <meshBasicMaterial
                ref={fade}
                map={texture}
                toneMapped={false}
                transparent
                opacity={0}
              />
            </mesh>
          </>
        )}
      </group>
    </group>
  );
}

function Doorway({
  door,
  info,
  darkBehind,
}: {
  door: { z: number; room: number };
  info?: ExpoRoomInfo;
  darkBehind: boolean;
}) {
  const half = ROOM_WIDTH / 2;
  const sign = useSignTexture(info?.number ?? "", info?.label ?? "");
  const behind = darkBehind ? DARK_WALL : WALL;
  // Wall pieces around the opening; their front faces the room we come from.
  const parts = [
    { x: -(half - 0.9), y: ROOM_HEIGHT / 2, w: 1.8, h: ROOM_HEIGHT },
    { x: half - 0.9, y: ROOM_HEIGHT / 2, w: 1.8, h: ROOM_HEIGHT },
    { x: 0, y: ROOM_HEIGHT - 0.5, w: ROOM_WIDTH, h: 1 },
  ];
  return (
    <group position={[0, 0, door.z]}>
      {parts.map((part) => (
        <group key={`${part.x}-${part.y}`} position={[part.x, part.y, 0]}>
          <mesh>
            <boxGeometry args={[part.w, part.h, 0.3]} />
            <meshStandardMaterial color={behind} />
          </mesh>
          <mesh position={[0, 0, 0.152]}>
            <planeGeometry args={[part.w, part.h]} />
            <meshStandardMaterial color={WALL} />
          </mesh>
        </group>
      ))}
      {info ? (
        <mesh position={[0, ROOM_HEIGHT - 0.5, 0.156]}>
          <planeGeometry args={[3.2, 0.8]} />
          <meshBasicMaterial map={sign} transparent toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

function Room({
  endZ,
  doorways,
  bounds,
  rooms,
  mobile,
}: {
  endZ: number;
  doorways: SceneProps["doorways"];
  bounds: RoomBounds[];
  rooms: ExpoRoomInfo[];
  mobile: boolean;
}) {
  const length = -endZ + 8;
  const centreZ = endZ / 2 + 2;
  const half = ROOM_WIDTH / 2;
  const lights = useMemo(() => {
    const list: number[] = [];
    for (let z = 2; z > endZ; z -= 3.2) {
      const inside = bounds.find((b) => z <= b.front && z >= b.back);
      if (!inside || !isDark(rooms, inside.room)) list.push(z);
    }
    return list;
  }, [endZ, bounds, rooms]);

  return (
    <group>
      {/* Floor: polished concrete with soft reflections on larger screens. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, centreZ]}>
        <planeGeometry args={[ROOM_WIDTH, length]} />
        {mobile ? (
          <meshStandardMaterial color="#c9bba7" roughness={0.85} />
        ) : (
          <MeshReflectorMaterial
            blur={[300, 80]}
            resolution={512}
            mixBlur={1}
            mixStrength={0.55}
            roughness={1}
            depthScale={1.1}
            minDepthThreshold={0.4}
            maxDepthThreshold={1.4}
            color="#bcae99"
            metalness={0.25}
            mirror={0}
          />
        )}
      </mesh>

      {/* Bordeaux runner down the middle, from the entrance to the far wall.
          Almost black in dimmed rooms. */}
      {bounds.map((b, i) => {
        const front = i === 0 ? 4.6 : b.front;
        const back = i === bounds.length - 1 ? endZ + 0.6 : b.back;
        const dark = isDark(rooms, b.room);
        return (
          <group key={`runner-${b.room}`} position={[0, 0.008, (front + back) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
            <mesh>
              <planeGeometry args={[RUNNER_WIDTH, front - back]} />
              <meshStandardMaterial color={dark ? "#2a0b11" : "#5c1622"} roughness={1} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[side * (RUNNER_WIDTH / 2 - 0.07), 0, 0.001]}>
                <planeGeometry args={[0.04, front - back]} />
                <meshStandardMaterial color={dark ? "#1a070b" : "#3d0d16"} roughness={1} />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Each room has its own walls and ceiling; dimmed rooms are darker. */}
      {bounds.map((b) => {
        const dark = isDark(rooms, b.room);
        const roomLength = b.front - b.back;
        const z = (b.front + b.back) / 2;
        return (
          <group key={b.room}>
            {dark ? (
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, z]}>
                <planeGeometry args={[ROOM_WIDTH, roomLength]} />
                <meshBasicMaterial color="#14110e" transparent opacity={0.72} />
              </mesh>
            ) : null}
            <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, ROOM_HEIGHT, z]}>
              <planeGeometry args={[ROOM_WIDTH, roomLength]} />
              <meshStandardMaterial color={dark ? "#1c1916" : "#faf8f4"} />
            </mesh>
            {[-1, 1].map((side) => (
              <group key={side}>
                <mesh
                  position={[side * half, ROOM_HEIGHT / 2, z]}
                  rotation={[0, -side * (Math.PI / 2), 0]}
                >
                  <planeGeometry args={[roomLength, ROOM_HEIGHT]} />
                  <meshStandardMaterial
                    color={dark ? DARK_WALL : WALL}
                    roughness={0.95}
                  />
                </mesh>
                <mesh
                  position={[side * (half - 0.01), 0.06, z]}
                  rotation={[0, -side * (Math.PI / 2), 0]}
                >
                  <planeGeometry args={[roomLength, 0.12]} />
                  <meshStandardMaterial color={dark ? "#0f0d0b" : "#3a332c"} />
                </mesh>
              </group>
            ))}
          </group>
        );
      })}
      {lights.map((z) => (
        <mesh
          key={z}
          position={[0, ROOM_HEIGHT - 0.01, z]}
          rotation={[Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[ROOM_WIDTH * 0.7, 0.12]} />
          <meshBasicMaterial color={WARM} toneMapped={false} />
        </mesh>
      ))}

      {/* Back wall behind the visitor, and doorways between rooms. */}
      <mesh position={[0, ROOM_HEIGHT / 2, 5.5]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial color={WALL} />
      </mesh>
      {doorways.map((door) => (
        <Doorway
          key={door.z}
          door={door}
          info={rooms[door.room]}
          darkBehind={isDark(rooms, door.room)}
        />
      ))}
      <hemisphereLight args={["#fff8ee", "#bfae96", 1.5]} />
      <ambientLight intensity={0.35} />
      {lights
        .filter((_, i) => i % 3 === 0)
        .map((z) => (
          <pointLight
            key={z}
            position={[0, ROOM_HEIGHT - 0.4, z]}
            intensity={6}
            distance={11}
            decay={1.4}
            color={WARM}
          />
        ))}
    </group>
  );
}

/** The flagship work on the far wall, lit so it can be seen from the entrance. */
function EndArt({ url, glow }: { url: string; glow: THREE.Texture }) {
  const texture = useTexture(url, prepare) as THREE.Texture;
  const [width, height] = fitArt(texture, 3, 5.4);
  return (
    <group position={[0, 2, 0.03]}>
      <mesh position={[0, 0.4, -0.01]}>
        <planeGeometry args={[width * 2.2, height * 1.9]} />
        <meshBasicMaterial
          map={glow}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh>
        <boxGeometry args={[width + 0.24, height + 0.24, 0.06]} />
        <meshStandardMaterial color="#1d1a17" />
      </mesh>
      <mesh position={[0, 0, 0.032]}>
        <planeGeometry args={[width + 0.14, height + 0.14]} />
        <meshBasicMaterial color="#fbfaf7" />
      </mesh>
      <mesh position={[0, 0, 0.035]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
  );
}

function EndWall({
  z,
  url,
  dark,
  glow,
}: {
  z: number;
  url?: string;
  dark: boolean;
  glow: THREE.Texture;
}) {
  return (
    <group position={[0, 0, z]}>
      <mesh position={[0, ROOM_HEIGHT / 2, 0]}>
        <planeGeometry args={[ROOM_WIDTH, ROOM_HEIGHT]} />
        <meshStandardMaterial color={dark ? DARK_WALL : WALL} />
      </mesh>
      <CeilingSpot />
      <pointLight
        position={[0, 3.6, 1.2]}
        intensity={5}
        distance={5}
        decay={1.4}
        color={WARM}
      />
      {url ? (
        <Suspense fallback={null}>
          <EndArt url={url} glow={glow} />
        </Suspense>
      ) : null}
    </group>
  );
}

type Pose = { pos: THREE.Vector3; yaw: number; pitch: number };

const smooth = (t: number) => t * t * (3 - 2 * t);

function bezier(
  a: THREE.Vector3,
  m: THREE.Vector3,
  b: THREE.Vector3,
  t: number,
) {
  const u = 1 - t;
  return new THREE.Vector3()
    .addScaledVector(a, u * u)
    .addScaledVector(m, 2 * u * t)
    .addScaledVector(b, t * t);
}

/** Same angle, moved by whole turns to sit within half a turn of `reference`. */
function near(angle: number, reference: number) {
  return angle + Math.round((reference - angle) / (Math.PI * 2)) * Math.PI * 2;
}

/**
 * Moves the visitor along the active route. At each work the camera stands
 * face to face with it, close enough for the work to fill the screen, and
 * keeps stepping slowly closer while the visitor scrolls.
 */
function Walker({
  placed,
  endZ,
  routes,
  route,
  progress,
  onFocusChange,
  onDoorChange,
  onDarkChange,
  bounds,
  rooms,
  mobile,
  leaving,
}: Pick<
  SceneProps,
  | "placed"
  | "endZ"
  | "routes"
  | "route"
  | "progress"
  | "onFocusChange"
  | "onDoorChange"
  | "onDarkChange"
  | "bounds"
  | "rooms"
  | "mobile"
  | "leaving"
>) {
  const { camera, size, scene } = useThree();
  const yaw = useRef(0);
  const pitch = useRef(0);
  const focused = useRef(-2);
  const doorShown = useRef(-2);
  const inDark = useRef(false);
  const tint = useMemo(() => new THREE.Color(), []);

  /** How far inside a dimmed room the visitor is (0 = light room, 1 = dark room). */
  const darknessAt = (z: number) => {
    let dark = 0;
    for (const b of bounds) {
      if (!isDark(rooms, b.room)) continue;
      // Ramp over a few metres around each doorway of the dark room.
      const enter = THREE.MathUtils.smoothstep(b.front + 1.5 - z, 0, 3);
      const leave = THREE.MathUtils.smoothstep(z - (b.back - 1.5), 0, 3);
      dark = Math.max(dark, Math.min(enter, leave));
    }
    return dark;
  };

  /** Pose at a stop; `t` (0 to 1) is how far into the stop the visitor is. */
  const poseFor = (stop: Stop, facing: -1 | 1, t: number): Pose => {
    if (stop.kind === "entrance") {
      return {
        pos: new THREE.Vector3(0, EYE, 3 - 0.8 * t),
        yaw: facing === -1 ? 0 : Math.PI,
        pitch: 0,
      };
    }
    if (stop.kind === "door") {
      // In front of the doorway, reading the room name on the lintel.
      return {
        pos: new THREE.Vector3(0, EYE, stop.z + 4.2 - 0.8 * t),
        yaw: facing === -1 ? 0 : Math.PI,
        pitch: 0.12,
      };
    }
    if (stop.kind === "end") {
      // Walking up to the far wall, the way into the biography.
      return {
        pos: new THREE.Vector3(0, EYE, endZ + 5 - 2.6 * t),
        yaw: 0,
        pitch: 0.04,
      };
    }
    const piece = placed[stop.index];
    const [w, h] = artSizes.get(piece.id) ?? [1.4, 1.75];
    const vertical = Math.tan(
      THREE.MathUtils.degToRad((camera as THREE.PerspectiveCamera).fov) / 2,
    );
    const horizontal = vertical * (size.width / size.height);
    // Screen area the work must fit in. On phones: between the top bar and the
    // wall label at the bottom. On computers: left of the label.
    const top = mobile ? 72 : 0;
    const bottom = mobile ? 210 : 0;
    const heightShare = mobile
      ? (size.height - top - bottom) / size.height
      : 0.74;
    // Free width left of the wall label (its widest: 24rem + 2.5rem from the
    // edge, plus a gap), so wide works are seen from further back.
    const free = size.width - 448;
    const widthShare = mobile
      ? 0.88
      : THREE.MathUtils.clamp((free - 32) / size.width, 0.4, 0.6);
    const fit = Math.max(
      (h + 0.2) / (2 * vertical * heightShare),
      (w + 0.2) / (2 * horizontal * widthShare),
    );
    // Steps a little closer during the stop (never closer than the fit), so
    // scrolling always moves something.
    const distance = THREE.MathUtils.clamp(
      fit * (1.12 - 0.12 * t),
      1,
      ROOM_WIDTH - 0.8,
    );
    // Aim so the work sits in the middle of that area.
    const centreDown = (top - bottom) / 2 / (size.height / 2);
    // Off-centre to the left, further for wide works so they clear the label
    // (screen units: -1 is the left edge, 1 the right edge).
    const halfWidth = (w + 0.2) / 2 / (horizontal * distance);
    const labelEdge = (2 * free) / size.width - 1;
    const centre = Math.max(
      Math.min(-0.32, labelEdge - halfWidth),
      halfWidth - 0.96,
    );
    const shift = mobile ? 0 : -centre * piece.side * distance * horizontal;
    const pos = new THREE.Vector3(
      piece.x - piece.side * distance,
      ART_Y,
      piece.z + shift,
    );
    return {
      pos,
      yaw: piece.side === -1 ? Math.PI / 2 : -Math.PI / 2,
      pitch: Math.atan(centreDown * vertical),
    };
  };

  useFrame((_, delta) => {
    const active = route.current === "back" ? routes.back : routes.visit;
    const at = THREE.MathUtils.clamp(progress.current, 0, 1) * active.total;
    const segment =
      active.segments.find((item) => at < item.to) ??
      active.segments[active.segments.length - 1];
    const pieceAt = (i: number) => {
      const stop = active.stops[i];
      return stop.kind === "piece" ? stop.index : -1;
    };
    let target: Pose;
    let focus = -1;
    let door = -1;

    if (segment.kind === "hold") {
      const t = (at - segment.from) / (segment.to - segment.from);
      const stop = active.stops[segment.stop];
      target = poseFor(stop, active.facing, t);
      focus = pieceAt(segment.stop);
      if (stop.kind === "door") door = stop.room;
    } else {
      const t = smooth((at - segment.from) / (segment.to - segment.from));
      const stopA = active.stops[segment.a];
      const stopB = active.stops[segment.b];
      const a = poseFor(stopA, active.facing, 1);
      const b = poseFor(stopB, active.facing, 0);
      const sameWall =
        stopA.kind === "piece" &&
        stopB.kind === "piece" &&
        placed[stopA.index].side === placed[stopB.index].side;
      if (sameWall) {
        // Next work on the same wall: slide along it.
        target = {
          pos: a.pos.clone().lerp(b.pos, t),
          yaw: a.yaw,
          pitch: THREE.MathUtils.lerp(a.pitch, b.pitch, t),
        };
      } else {
        // Walk through the middle of the room, looking where we go.
        const midPos = new THREE.Vector3(0, EYE, (a.pos.z + b.pos.z) / 2);
        const pos = bezier(a.pos, midPos, b.pos, t);
        const ends = stopA.kind !== "piece" || stopB.kind !== "piece";
        let yawNow: number;
        if (ends) {
          // Leaving the entrance or reaching the far wall: turn the short way.
          yawNow = THREE.MathUtils.lerp(a.yaw, near(b.yaw, a.yaw), t);
        } else {
          const walking = active.facing === -1 ? 0 : Math.PI;
          const from = near(a.yaw, walking);
          const to = near(b.yaw, walking);
          const u = 1 - t;
          yawNow = u * u * from + 2 * u * t * walking + t * t * to;
        }
        target = {
          pos,
          yaw: yawNow,
          pitch: THREE.MathUtils.lerp(a.pitch, b.pitch, t),
        };
      }
      const nearStop = t < 0.25 ? segment.a : t > 0.75 ? segment.b : -1;
      focus = nearStop >= 0 ? pieceAt(nearStop) : -1;
    }

    // Opening a work: step right up to it while the page fades.
    if (leaving.current >= 0) {
      const piece = placed[leaving.current];
      const close = poseFor({ kind: "piece", index: leaving.current }, active.facing, 1);
      close.pos.lerp(new THREE.Vector3(piece.x, ART_Y, piece.z), 0.55);
      target = close;
      focus = leaving.current;
    }

    easing.damp3(camera.position, target.pos, 0.25, delta);
    yaw.current = THREE.MathUtils.damp(
      yaw.current,
      near(target.yaw, yaw.current),
      5,
      delta,
    );
    pitch.current = THREE.MathUtils.damp(pitch.current, target.pitch, 5, delta);
    camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");

    if (focus !== focused.current) {
      focused.current = focus;
      onFocusChange(focus);
    }
    if (door !== doorShown.current) {
      doorShown.current = door;
      onDoorChange(door);
    }

    // The light dims when walking into a dark room.
    const darkness = darknessAt(camera.position.z);
    tint.copy(LIGHT_FOG).lerp(DARK_FOG, darkness);
    if (darkness > 0.5 !== inDark.current) {
      inDark.current = darkness > 0.5;
      onDarkChange(inDark.current);
    }
    if (scene.fog) scene.fog.color.copy(tint);
    if (scene.background instanceof THREE.Color) scene.background.copy(tint);
  });
  return null;
}

function Exhibition(props: SceneProps) {
  const glow = useGlowTexture();
  const width = props.mobile ? 640 : 1080;
  const open = props.onOpen;

  return (
    <>
      <Room
        endZ={props.endZ}
        doorways={props.doorways}
        bounds={props.bounds}
        rooms={props.rooms}
        mobile={props.mobile}
      />
      {props.placed.map((piece) => (
        <Suspense
          key={piece.id}
          fallback={<ArtworkPlaceholder piece={piece} />}
        >
          <Artwork
            piece={piece}
            url={textureUrl(piece.src, width)}
            glow={glow}
            spot={isDark(props.rooms, piece.room)}
            onOpen={open}
          />
        </Suspense>
      ))}
      <EndWall
        z={props.endZ}
        url={
          props.endSrc
            ? textureUrl(props.endSrc, props.mobile ? 828 : 1920)
            : undefined
        }
        dark={isDark(
          props.rooms,
          props.bounds[props.bounds.length - 1]?.room ?? -1,
        )}
        glow={glow}
      />
      <Walker {...props} />
    </>
  );
}

export default function ExpoScene(props: SceneProps) {
  return (
    <Canvas
      frameloop={props.active ? "always" : "never"}
      dpr={[1, props.mobile ? 1.5 : 1.75]}
      camera={{
        fov: props.mobile ? 72 : 58,
        near: 0.1,
        far: 80,
        position: [0, EYE, 3],
      }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        props.onReady();
      }}
    >
      <color attach="background" args={["#efeae2"]} />
      {/* Long fog range: the flagship work at the far end is visible from the entrance. */}
      <fog attach="fog" args={["#efeae2", 18, 60]} />
      <Exhibition {...props} />
    </Canvas>
  );
}
