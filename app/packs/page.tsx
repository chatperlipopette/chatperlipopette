import { getGames } from "../../lib/games";
import PackBuilder from "./PackBuilder";

export const dynamic = "force-dynamic";

export default async function PacksPage() {
  const games = await getGames();
  return <PackBuilder games={games} />;
}
