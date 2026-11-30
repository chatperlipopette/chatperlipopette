import { getGames } from "../../lib/games";
import PackBuilder from "./PackBuilder";

export const dynamic = "force-dynamic";

export default async function PacksPage() {
  // La page reste accessible même si la source du catalogue est temporairement indisponible.
  const games = await getGames().catch((error) => {
    console.error("Impossible de charger les jeux pour le composeur de packs :", error);
    return [];
  });

  return <PackBuilder games={games} />;
}
