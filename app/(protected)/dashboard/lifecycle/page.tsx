// Old URL: this page was renamed to "Deadlines & payments". Keep old links and bookmarks working.
import { redirect } from "next/navigation";

export default function LifecycleRedirect() {
  redirect("/dashboard/deadlines");
}
