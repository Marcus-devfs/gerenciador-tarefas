import { auth } from "@/auth";
import MesClient from "./MesClient";

export default async function MesPage() {
  const session = await auth();
  const isAdmin = (session?.user as { isAdmin?: boolean } | undefined)?.isAdmin ?? false;
  const userEmail = session?.user?.email ?? "";
  const userName = session?.user?.name ?? userEmail;

  return <MesClient isAdmin={isAdmin} userEmail={userEmail} userName={userName} />;
}
