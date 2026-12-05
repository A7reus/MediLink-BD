import Supercluster from "supercluster";
import type { GeoBounds, LatLng } from "./geo";

/**
 * Marker clustering with `supercluster` (pure, no DOM): the engine renders clusters and pins
 * itself as React buttons, so clustering stays a data step that is easy to test.
 */
export type ClusterPoint = { id: string; position: LatLng };

export type ClusterItem =
  | { kind: "point"; id: string; position: LatLng }
  | { kind: "cluster"; clusterId: number; position: LatLng; count: number; ids: string[] };

type Props = { id: string };

export type ClusterIndex = {
  /** Clusters and single points visible in `bounds` at `zoom`. */
  items(bounds: GeoBounds, zoom: number): ClusterItem[];
  /** Zoom at which the cluster splits into smaller clusters or points. */
  expansionZoom(clusterId: number): number;
};

export const CLUSTER_RADIUS_PX = 56;
/** Above this zoom every point is shown on its own. */
export const CLUSTER_MAX_ZOOM = 16;

export function createClusterIndex(points: readonly ClusterPoint[]): ClusterIndex {
  const sc = new Supercluster<Props, Props>({ radius: CLUSTER_RADIUS_PX, maxZoom: CLUSTER_MAX_ZOOM });
  sc.load(
    points.map((p) => ({
      type: "Feature" as const,
      properties: { id: p.id },
      geometry: { type: "Point" as const, coordinates: [p.position.lng, p.position.lat] },
    })),
  );
  return {
    items(bounds, zoom) {
      const z = Math.max(0, Math.floor(zoom));
      return sc.getClusters([bounds.west, bounds.south, bounds.east, bounds.north], z).map((f) => {
        const [lng, lat] = f.geometry.coordinates;
        const props = f.properties as Partial<Supercluster.ClusterProperties> & Partial<Props>;
        if (props.cluster && typeof props.cluster_id === "number") {
          const ids = sc
            .getLeaves(props.cluster_id, Infinity)
            .map((leaf) => leaf.properties.id)
            .sort();
          return {
            kind: "cluster" as const,
            clusterId: props.cluster_id,
            position: { lat, lng },
            count: props.point_count ?? ids.length,
            ids,
          };
        }
        return { kind: "point" as const, id: String(props.id), position: { lat, lng } };
      });
    },
    expansionZoom(clusterId) {
      return sc.getClusterExpansionZoom(clusterId);
    },
  };
}
