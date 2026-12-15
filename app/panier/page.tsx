import { getGames } from "@/lib/games";
import PanierPage from "./PanierPage";

export const dynamic = "force-dynamic";

export default async function Page() {
  const games = await getGames().catch(() => []);
  return <PanierPage catalogueGames={games} />;
}
