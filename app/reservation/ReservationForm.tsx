"use client";

import { FormEvent, useState } from "react";
import ReservationEmailVerification from "@/app/components/ReservationEmailVerification";

/* =========================================================
   URL GOOGLE APPS SCRIPT
========================================================= */

const GOOGLE_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbwHFVFRttFhytx7CQ7Ho8Pi7topvrJAYerngds6liFmrA-5N5icXd5Euiu_mcVXAJXp/exec";

/* =========================================================
   PROPS
========================================================= */

type Props = {
  codeBarre: string;
  jeu: string;
  prixLocation: number;
};

/* =========================================================
   FORMULAIRE
========================================================= */

export default function ReservationForm({
  codeBarre,
  jeu,
  prixLocation,
}: Props) {

  /* =======================================================
     ÉTAT
  ======================================================= */

  const [envoi, setEnvoi] =
    useState(false);

  const [messageSucces, setMessageSucces] =
    useState(false);
  const [messageSuccesTexte, setMessageSuccesTexte] = useState("Votre demande est enregistrée et reste en attente de validation. Aucun paiement n’a été effectué.");

  const [messageErreur, setMessageErreur] =
    useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");

  /* =======================================================
     DATE MINIMUM
  ======================================================= */

  const aujourdHui =
    new Date()
      .toISOString()
      .split("T")[0];

  const [dateDebutSelectionnee, setDateDebutSelectionnee] = useState("");
  const [dateRetourSelectionnee, setDateRetourSelectionnee] = useState("");

  const nombreJours =
    dateDebutSelectionnee && dateRetourSelectionnee &&
    dateRetourSelectionnee >= dateDebutSelectionnee
      ? Math.max(
          1,
          Math.ceil(
            (new Date(dateRetourSelectionnee + "T00:00:00").getTime() -
              new Date(dateDebutSelectionnee + "T00:00:00").getTime()) /
              86400000
          )
        )
      : 0;

  const totalLocation = Math.round(prixLocation * nombreJours * 100) / 100;
  const acompte = Math.round(totalLocation * 30) / 100;

  /* =======================================================
     ENVOI
  ======================================================= */

  async function handleSubmit(
    event: FormEvent<HTMLFormElement>
  ) {

    event.preventDefault();

    setMessageErreur("");
    setMessageSucces(false);
    setEnvoi(true);

    const form =
      event.currentTarget;

    const formData =
      new FormData(form);

    const dateDebut =
      String(
        formData.get(
          "date_debut"
        ) ?? ""
      );

    const dateRetour =
      String(
        formData.get(
          "date_retour"
        ) ?? ""
      );

    if (!customerEmail.trim() || verifiedEmail !== customerEmail.trim().toLowerCase()) {
      setMessageErreur("Vérifie ton adresse e-mail avant de continuer.");
      setEnvoi(false);
      return;
    }

    /* =====================================================
       VÉRIFICATION DES DATES
    ===================================================== */

    if (
      !dateDebut ||
      !dateRetour
    ) {

      setMessageErreur(
        "Merci de renseigner les deux dates."
      );

      setEnvoi(false);

      return;
    }

    if (
      dateRetour <
      dateDebut
    ) {

      setMessageErreur(
        "La date de retour doit être après la date de début."
      );

      setEnvoi(false);

      return;
    }

    /* =====================================================
       DONNÉES
    ===================================================== */

    const data = {

      code_barre:
        codeBarre,

      jeu:
        jeu,

      date_debut:
        dateDebut,

      date_retour:
        dateRetour,

      nombre_jours:
        nombreJours,

      prix_location_journalier:
        prixLocation,

      total_location:
        totalLocation,

      acompte_30_pourcent:
        acompte,

      prenom:
        String(
          formData.get(
            "prenom"
          ) ?? ""
        ),

      nom:
        String(
          formData.get(
            "nom"
          ) ?? ""
        ),

      email:
        String(
          formData.get(
            "email"
          ) ?? ""
        ),

      telephone:
        String(
          formData.get(
            "telephone"
          ) ?? ""
        ),

      message:
        String(
          formData.get(
            "message"
          ) ?? ""
        ),
    };

    /* =====================================================
       ENVOI GOOGLE SHEETS
    ===================================================== */

    try {
      // Enregistrer la réservation dans Supabase avant de lancer le paiement.
      const reservationResponse = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          game_code: codeBarre,
          game_name: jeu,
          date_debut: dateDebut,
          date_retour: dateRetour,
          customer_email: data.email,
          customer_name: [data.prenom, data.nom].filter(Boolean).join(" "),
          customer_phone: data.telephone,
        }),
      });
      const reservationResult = await reservationResponse.json().catch(() => ({}));
      if (!reservationResponse.ok) {
        throw new Error(reservationResult.error || "Impossible d'enregistrer la réservation.");
      }

      // Conserver l'envoi historique vers Google Sheets, sans lancer de paiement.
      await fetch(GOOGLE_SCRIPT_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          ...data,
          statut_paiement: "En attente de validation administrative - aucun paiement demandé",
          statut_demande: reservationResult.waitlisted ? "Liste d’attente - validation administrative" : "En attente de validation administrative",
        }),
      }).catch(() => {});

      setMessageSuccesTexte(reservationResult.waitlisted
        ? "Le jeu est actuellement indisponible. Votre demande a été placée sur liste d’attente pour validation manuelle. Aucun paiement n’a été effectué."
        : "Votre demande est enregistrée et reste en attente de validation. Aucun paiement n’a été effectué. Nous vous recontacterons après vérification.");
      setMessageSucces(true);
      form.reset();
      setCustomerEmail("");
      setVerifiedEmail("");
      return;
    } catch (error) {
      console.error("Erreur paiement acompte :", error);
      setMessageErreur(
        error instanceof Error
          ? error.message
          : "Impossible de préparer le paiement. Veuillez réessayer."
      );
    } finally {

      setEnvoi(false);

    }
  }

  /* =======================================================
     AFFICHAGE
  ======================================================= */

  return (
    <div className="mt-8">

      {/* =================================================
          MESSAGE SUCCÈS
      ================================================= */}

      {messageSucces && (

        <div className="mb-8 rounded-2xl border-2 border-green-300 bg-green-100 p-6 text-center">

          <div className="text-5xl">
            ✅
          </div>

          <h2 className="mt-3 text-2xl font-black text-green-800">
            Demande envoyée !
          </h2>

          <p className="mt-2 text-green-700">
            {messageSuccesTexte}
          </p>

          <p className="mt-2 text-sm text-green-700">
            Elle sera vérifiée avant confirmation.
          </p>

        </div>

      )}

      {/* =================================================
          MESSAGE ERREUR
      ================================================= */}

      {messageErreur && (

        <div className="mb-8 rounded-xl bg-red-100 p-5 text-center font-bold text-red-700">

          ❌ {messageErreur}

        </div>

      )}

      {/* =================================================
          FORMULAIRE
      ================================================= */}

      <form
        onSubmit={handleSubmit}
        className="space-y-8"
      >

        {/* =================================================
            DATES
        ================================================= */}

        <section>

          <h2 className="text-2xl font-bold text-gray-900">
            📅 Dates de location
          </h2>

          <div className="mt-4 grid gap-5 md:grid-cols-2">

            {/* DATE DÉBUT */}

            <div>

              <label
                htmlFor="date-debut"
                className="mb-2 block font-semibold text-gray-700"
              >
                Date de début
              </label>

              <input
                id="date-debut"
                name="date_debut"
                type="date"
                min={aujourdHui}
                onChange={(event) => setDateDebutSelectionnee(event.target.value)}
                required
                className="w-full rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
              />

            </div>

            {/* DATE RETOUR */}

            <div>

              <label
                htmlFor="date-retour"
                className="mb-2 block font-semibold text-gray-700"
              >
                Date de retour
              </label>

              <input
                id="date-retour"
                name="date_retour"
                type="date"
                min={dateDebutSelectionnee || aujourdHui}
                onChange={(event) => setDateRetourSelectionnee(event.target.value)}
                required
                className="w-full rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
              />

            </div>

          </div>

        </section>

        <section className="rounded-2xl border-2 border-[#E8B223] bg-[#FFF8E8] p-6">
          <h2 className="text-2xl font-bold text-gray-900">💳 Acompte de réservation (30 %)</h2>
          {nombreJours > 0 ? (
            <div className="mt-4 space-y-2 text-gray-700">
              <p>Durée de location : <strong>{nombreJours} jour{nombreJours > 1 ? "s" : ""}</strong></p>
              <p>Prix total estimé : <strong>{totalLocation.toFixed(2).replace(".", ",")} €</strong></p>
              <p className="text-lg">Acompte de 30 % : <strong className="text-[#9A6B00]">{acompte.toFixed(2).replace(".", ",")} €</strong></p>
              <p>Solde restant : <strong>{(totalLocation - acompte).toFixed(2).replace(".", ",")} €</strong></p>
            </div>
          ) : (
            <p className="mt-3 text-gray-700">
              Choisissez la date de début et la date de retour pour calculer le montant de votre acompte.
            </p>
          )}
          <p className="mt-3 text-sm text-gray-600">
            L’acompte correspond à 30 % du prix de location estimé. La caution est séparée. Le paiement en ligne n’est pas encore activé ici.
          </p>
        </section>

        {/* =================================================
            IDENTITÉ
        ================================================= */}

        <section>

          <h2 className="text-2xl font-bold text-gray-900">
            👤 Vos informations
          </h2>

          <div className="mt-4 grid gap-5 md:grid-cols-2">

            {/* PRÉNOM */}

            <div>

              <label
                htmlFor="prenom"
                className="mb-2 block font-semibold text-gray-700"
              >
                Prénom
              </label>

              <input
                id="prenom"
                name="prenom"
                type="text"
                required
                placeholder="Votre prénom"
                autoComplete="given-name"
                className="w-full rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
              />

            </div>

            {/* NOM */}

            <div>

              <label
                htmlFor="nom"
                className="mb-2 block font-semibold text-gray-700"
              >
                Nom
              </label>

              <input
                id="nom"
                name="nom"
                type="text"
                required
                placeholder="Votre nom"
                autoComplete="family-name"
                className="w-full rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
              />

            </div>

          </div>

        </section>

        {/* =================================================
            COORDONNÉES
        ================================================= */}

        <section>

          <h2 className="text-2xl font-bold text-gray-900">
            📞 Coordonnées
          </h2>

          <div className="mt-4 space-y-5">

            {/* EMAIL */}

            <div>

              <label
                htmlFor="email"
                className="mb-2 block font-semibold text-gray-700"
              >
                Adresse e-mail
              </label>

              <input
                id="email"
                name="email"
                type="email"
                required
                placeholder="exemple@email.com"
                autoComplete="email"
                value={customerEmail}
                onChange={(event) => { setCustomerEmail(event.target.value); setVerifiedEmail(""); }}
                className="w-full rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
              />
              <ReservationEmailVerification email={customerEmail} onVerified={setVerifiedEmail} verified={verifiedEmail === customerEmail.trim().toLowerCase() && Boolean(customerEmail.trim())} />

            </div>

            {/* TÉLÉPHONE */}

            <div>

              <label
                htmlFor="telephone"
                className="mb-2 block font-semibold text-gray-700"
              >
                Téléphone
              </label>

              <input
                id="telephone"
                name="telephone"
                type="tel"
                required
                placeholder="06 00 00 00 00"
                autoComplete="tel"
                className="w-full rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
              />

            </div>

          </div>

        </section>

        {/* =================================================
            MESSAGE
        ================================================= */}

        <section>

          <h2 className="text-2xl font-bold text-gray-900">
            📝 Message
          </h2>

          <textarea
            id="message"
            name="message"
            rows={5}
            placeholder="Une précision concernant votre réservation ?"
            className="mt-4 w-full resize-none rounded-xl border-2 border-gray-300 bg-white p-4 outline-none focus:border-[#E8B223]"
          />

        </section>

        {/* =================================================
            INFORMATION
        ================================================= */}

        <div className="rounded-xl bg-gray-50 p-5 text-sm text-gray-600">

          <p>
            ℹ️ Votre demande sera vérifiée avant d'être confirmée.
          </p>

          <p className="mt-2">
            La réservation n'est pas confirmée automatiquement.
          </p>

        </div>

        {/* =================================================
            BOUTON
        ================================================= */}

        <button
          type="submit"
          disabled={envoi || !verifiedEmail}
          className="w-full rounded-xl bg-black py-4 text-lg font-bold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
        >

          {envoi
            ? "⏳ Envoi en cours..."
            : "Envoyer ma demande de réservation"}

        </button>

      </form>

    </div>
  );
}