import type { Metadata } from "next";
import CompteClient from "./CompteClient";

export const metadata: Metadata = {
  title: "Mon compte joueur",
  description: "Connectez-vous à votre compte Chat’Perlipopette et retrouvez vos réservations.",
  robots: { index: false, follow: false },
};

export default function ComptePage() {
  return <CompteClient />;
}
