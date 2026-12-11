// Old URL: this was an early copy of the contract page. Questions about a contract now go to Hive AI on
// the contract page itself, so keep old links and bookmarks working by sending them there.
import { redirect } from "next/navigation";

export default async function ChatbotRedirect({ params }: { params: Promise<{ contractname: string }> }) {
  const { contractname } = await params;
  redirect(`/dashboard/mycontracts/onprogress/${encodeURIComponent(decodeURIComponent(contractname))}`);
}
