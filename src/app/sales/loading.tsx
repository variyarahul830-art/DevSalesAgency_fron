import { Loader } from "@/components/ui";

/** Shown by Next.js while a sales page is being opened. */
export default function SalesLoading() {
  return <Loader label="Opening page" lines={2} />;
}
