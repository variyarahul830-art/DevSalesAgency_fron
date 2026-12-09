"use client";

import { useTracker } from "@/components/TrackerProvider";
import { api } from "@/lib/api";
import { formatDistance } from "@/lib/geo";

/**
 * Visit actions shared by the Home and Customers screens.
 * The salesperson taps "Mark visited" once per customer; check-out is kept for future use (visit duration) but no screen shows it.
 */
export function useVisitActions(callbacks: { onDone: (message: string) => void; onError: (message: string) => void; reload: () => void }) {
  const tracker = useTracker();

  async function markVisited(customer: { id: number; business_name: string }) {
    try {
      // The office compares this location with the shop's, so it is required. A recent GPS fix (online) is reused with no prompt;
      // otherwise the phone is asked for its location once.
      const here = await tracker.getPosition();
      const res = await api<{ alreadyVisited?: boolean; visit: { distance_from_customer_m: string | null } }>("visits/check-in", {
        method: "POST",
        body: JSON.stringify({ customerId: customer.id, lat: here.lat, lng: here.lng, fixedAt: here.timestamp }),
      });
      const away = res.visit.distance_from_customer_m;
      callbacks.onDone(res.alreadyVisited
        ? `${customer.business_name} is already marked visited today`
        : away == null
          ? `Marked ${customer.business_name} as visited`
          : `Marked ${customer.business_name} as visited (${formatDistance(Number(away))} from the shop)`);
      callbacks.reload();
    } catch (e) {
      callbacks.onError((e as Error).message);
    }
  }

  async function checkOut(visitId: number) {
    try {
      await api("visits/check-out", { method: "POST", body: JSON.stringify({ visitId }) });
      callbacks.onDone("Checked out");
      callbacks.reload();
    } catch (e) {
      callbacks.onError((e as Error).message);
    }
  }

  return { markVisited, checkOut };
}
