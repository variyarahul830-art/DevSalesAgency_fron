import { Loader } from "@/components/ui";

/** Shown by Next.js while an admin page is being opened. */
export default function AdminLoading() {
  return <Loader label="Opening page" />;
}
