import {
  type GeoPermissibleObjects,
  type GeoProjection,
  geoArea,
  geoAzimuthalEqualArea,
  geoCentroid,
  geoContains,
  geoDistance,
  geoEqualEarth,
  geoGraticule10,
  geoOrthographic,
  geoPath,
} from "d3-geo";
import { merge } from "topojson-client";
import atlas from "world-atlas/countries-110m.json";
import { countryByNumber, SMALL_COUNTRY_POINTS } from "./world-countries";

export type LonLat = readonly [number, number];

export type WorldView = "world" | "region" | "globe";

type Shape = Readonly<{ type: "MultiPolygon"; coordinates: number[][][][] }>;

export type WorldLand = Readonly<{
  key: string;
  code: string | null;
  shape: Shape;
  main: Shape;
  center: LonLat;
  reach: number;
}>;

export type MapFrame = Readonly<{ width: number; height: number }>;

type Topology = Parameters<typeof merge>[0];
type Outline = Extract<Topology["objects"][string], { type: "Polygon" | "MultiPolygon" }>;

const ANTARCTICA = "010";
const RUSSIA = "643";
const UKRAINE = "804";
const KOSOVO = "Kosovo";
const CRIMEA: LonLat = [34.3, 45.3];
const CRIMEA_REACH = 0.03;
const MAP_PADDING = 4;
const REGION_PADDING = 0.06;
const REGION_MAX_SHARE = 0.45;
const REGION_MIN_RADIANS = 0.24;
const REGION_CLIP = 75;
const REGION_REACH = 50;
const GLOBE_PADDING = 10;
const HORIZON = Math.PI / 2;
const MEASURE_SCALE = 150;
const MEASURE_FRAME: MapFrame = { width: 1000, height: 1000 };
const LABEL_PROBES: readonly LonLat[] = [
  [0, 0],
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
  [0, -1],
  [0, 1],
];
const TO_RADIANS = Math.PI / 180;

function isTopology(value: unknown): value is Topology {
  return typeof value === "object" && value !== null && "type" in value && value.type === "Topology";
}

function topologyOf(value: unknown): Topology | undefined {
  return isTopology(value) ? value : undefined;
}

function placeName(properties: unknown): string {
  if (typeof properties !== "object" || properties === null || !("name" in properties)) return "";
  return typeof properties.name === "string" ? properties.name : "";
}

function largest(shape: Shape): Shape {
  let main = shape.coordinates[0] ?? [];
  let area = -1;
  for (const polygon of shape.coordinates) {
    const size = geoArea({ type: "Polygon", coordinates: polygon });
    if (size <= area) continue;
    area = size;
    main = polygon;
  }
  return { type: "MultiPolygon", coordinates: [main] };
}

function land(key: string, code: string | null, shape: Shape): WorldLand {
  const main = largest(shape);
  const center = geoCentroid(main);
  let reach = 0;
  for (const [edge] of shape.coordinates)
    for (const [lon = 0, lat = 0] of edge ?? []) reach = Math.max(reach, geoDistance(center, [lon, lat]));
  return { key, code, shape, main, center, reach };
}

function joined(topology: Topology, outlines: readonly Outline[]): Shape {
  return merge(
    topology,
    outlines.map((outline) => ({ ...outline, properties: {} })),
  );
}

function withoutCrimea(topology: Topology, russia: Outline): { rest: Outline; crimea: Outline[] } {
  if (russia.type !== "MultiPolygon") return { rest: russia, crimea: [] };
  const isCrimea = (arcs: number[][]) =>
    geoDistance(geoCentroid(joined(topology, [{ type: "Polygon", arcs }])), [...CRIMEA]) < CRIMEA_REACH;
  return {
    rest: { ...russia, arcs: russia.arcs.filter((arcs) => !isCrimea(arcs)) },
    crimea: russia.arcs.filter(isCrimea).map((arcs) => ({ type: "Polygon", arcs })),
  };
}

function readLands(): readonly WorldLand[] {
  const source = topologyOf(atlas);
  if (!source) return [];
  const countries = source.objects.countries;
  if (countries?.type !== "GeometryCollection") return [];
  const outlines = countries.geometries.flatMap((outline): Outline[] =>
    outline.type === "Polygon" || outline.type === "MultiPolygon" ? [outline] : [],
  );
  const russia = outlines.find((outline) => outline.id === RUSSIA);
  const parted = russia ? withoutCrimea(source, russia) : undefined;
  return outlines.flatMap((outline, index) => {
    const number = String(outline.id ?? "");
    if (number === ANTARCTICA) return [];
    const code = placeName(outline.properties) === KOSOVO ? "XK" : (countryByNumber(number) ?? null);
    const parts =
      number === RUSSIA && parted
        ? [parted.rest]
        : number === UKRAINE && parted
          ? [outline, ...parted.crimea]
          : [outline];
    return [land(code ?? `land-${index}`, code, joined(source, parts))];
  });
}

let lands: readonly WorldLand[] | undefined;

export function worldLands(): readonly WorldLand[] {
  lands ??= readLands();
  return lands;
}

let landsByCode: ReadonlyMap<string, WorldLand> | undefined;

function landOf(code: string): WorldLand | undefined {
  landsByCode ??= new Map(worldLands().flatMap((entry) => (entry.code ? [[entry.code, entry] as const] : [])));
  return landsByCode.get(code);
}

export function isPointCountry(code: string): boolean {
  return landOf(code) === undefined && SMALL_COUNTRY_POINTS[code] !== undefined;
}

export function countryCenter(code: string): LonLat | undefined {
  return landOf(code)?.center ?? SMALL_COUNTRY_POINTS[code];
}

function countryArea(codes: readonly string[]): GeoPermissibleObjects {
  return {
    type: "GeometryCollection",
    geometries: codes.flatMap((code): (Shape | { type: "Point"; coordinates: number[] })[] => {
      const outline = landOf(code);
      if (outline) return [outline.main];
      const point = SMALL_COUNTRY_POINTS[code];
      return point ? [{ type: "Point", coordinates: [...point] }] : [];
    }),
  };
}

type MapBounds = Readonly<{ left: number; top: number; right: number; bottom: number }>;

let worldBounds: MapBounds | undefined;

function readWorldBounds(): MapBounds {
  const [[left, top], [right, bottom]] = geoPath(geoEqualEarth().scale(MEASURE_SCALE).translate([0, 0])).bounds({
    type: "MultiPolygon",
    coordinates: worldLands().flatMap((entry) => entry.shape.coordinates),
  });
  return { left, top, right, bottom };
}

export function worldProjection(frame: MapFrame): GeoProjection {
  worldBounds ??= readWorldBounds();
  const { left, top, right, bottom } = worldBounds;
  const zoom = Math.min(
    (frame.width - MAP_PADDING * 2) / (right - left),
    (frame.height - MAP_PADDING * 2) / (bottom - top),
  );
  return geoEqualEarth()
    .scale(MEASURE_SCALE * zoom)
    .translate([(frame.width - zoom * (left + right)) / 2, (frame.height - zoom * (top + bottom)) / 2]);
}

function countryCenters(codes: readonly string[]): LonLat[] {
  return codes.flatMap((code) => {
    const center = countryCenter(code);
    return center ? [center] : [];
  });
}

function middleOf(centers: readonly LonLat[]): [number, number] {
  return geoCentroid({ type: "MultiPoint", coordinates: centers.map((center) => [...center]) });
}

export function regionProjection(codes: readonly string[], frame: MapFrame): GeoProjection {
  const area = countryArea(codes);
  const [lon, lat] = middleOf(countryCenters(codes));
  const padding = Math.min(frame.width, frame.height) * REGION_PADDING;
  const projection = geoAzimuthalEqualArea()
    .rotate([-lon, -lat])
    .clipAngle(REGION_CLIP)
    .fitExtent(
      [
        [padding, padding],
        [frame.width - padding, frame.height - padding],
      ],
      area,
    );
  const largestScale = Math.min(frame.width, frame.height) / REGION_MIN_RADIANS;
  if (Number.isFinite(projection.scale()) && projection.scale() <= largestScale) return projection;
  return projection.scale(largestScale).translate([frame.width / 2, frame.height / 2]);
}

export function isRegion(codes: readonly string[]): boolean {
  const centers = countryCenters(codes);
  if (centers.length === 0) return false;
  const middle = middleOf(centers);
  if (centers.some((center) => geoDistance([...center], middle) > REGION_REACH * TO_RADIANS)) return false;
  const projection = worldProjection(MEASURE_FRAME);
  const [[left], [right]] = geoPath(projection).bounds(countryArea(codes));
  return right - left < MEASURE_FRAME.width * REGION_MAX_SHARE;
}

export function globeRadius(frame: MapFrame): number {
  return Math.max(0, Math.min(frame.width, frame.height) / 2 - GLOBE_PADDING);
}

export function globeProjection(center: LonLat, frame: MapFrame): GeoProjection {
  return geoOrthographic()
    .rotate([-center[0], -center[1]])
    .clipAngle(90)
    .scale(globeRadius(frame))
    .translate([frame.width / 2, frame.height / 2])
    .precision(0);
}

export function isBehindGlobe(land: WorldLand, center: LonLat): boolean {
  return geoDistance([...center], [...land.center]) > HORIZON + land.reach;
}

export function shapeWriter(projection: GeoProjection, digits: number): (shape: GeoPermissibleObjects) => string {
  const path = geoPath(projection).digits(digits);
  return (shape) => path(shape) ?? "";
}

const graticule = geoGraticule10();

export function graticulePath(projection: GeoProjection): string {
  return shapeWriter(projection, 1)(graticule);
}

export function placePoint(projection: GeoProjection, place: LonLat, center?: LonLat): LonLat | null {
  if (center && geoDistance([...place], [...center]) > HORIZON) return null;
  return projection([...place]);
}

export function labelPlace(projection: GeoProjection, code: string, width: number, height: number): LonLat | null {
  const outline = landOf(code);
  const middle = outline ? projection([...outline.center]) : null;
  if (!outline || !middle) return null;
  const fits = LABEL_PROBES.every(([x, y]) => {
    const place = projection.invert?.([middle[0] + (width / 2) * x, middle[1] + (height / 2) * y]);
    return place ? geoContains(outline.main, place) : false;
  });
  return fits ? middle : null;
}

export function turnDegrees(pixels: number, radius: number): number {
  return radius > 0 ? pixels / radius / TO_RADIANS : 0;
}
