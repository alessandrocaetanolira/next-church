import { redirect } from "next/navigation";

/** Redirect legacy game links to the current games catalog. */
export default function LegacyGamesPage() {
  redirect("/jogos-novos");
}
