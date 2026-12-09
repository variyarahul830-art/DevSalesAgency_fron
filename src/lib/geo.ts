/** Distance in metres between two GPS points (haversine). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Total length of a route in metres. */
export function routeLength(points: { lat: number; lng: number }[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += distanceMeters(points[i - 1].lat, points[i - 1].lng, points[i].lat, points[i].lng);
  return total;
}

export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`);

const COLORS = ["#1f6feb", "#d6336c", "#2f9e44", "#e8590c", "#7048e8", "#0c8599", "#c92a2a", "#5c940d"];
export const colorFor = (id: number) => COLORS[id % COLORS.length];

/** "5 min ago", "2 h ago" for a past timestamp. */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "never";
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)} h ago`;
  return `${Math.round(minutes / 1440)} d ago`;
}

/** How far from the shop a check-in happened, as a verdict the admin can scan quickly. */
export function checkInVerdict(distanceM: number | null | undefined): { label: string; tone: "approved" | "pending" | "rejected" | ""; color: string } {
  if (distanceM == null) return { label: "Shop location not set", tone: "", color: "#667085" };
  if (distanceM <= 150) return { label: "Verified", tone: "approved", color: "#12843f" };
  if (distanceM <= 500) return { label: "Nearby", tone: "pending", color: "#b25e09" };
  return { label: "Far from shop", tone: "rejected", color: "#d92d20" };
}
