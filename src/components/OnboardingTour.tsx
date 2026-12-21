"use client";

import { useEffect, useRef } from "react";
import "driver.js/dist/driver.css";

const TOUR_KEY = "rosaine_tour_done";

const STEPS = [
    {
        element: "#hero-explore-btn",
        popover: {
            title: "Commencer",
            description: "Créez un compte gratuit ou continuez votre parcours depuis ce bouton.",
            side: "bottom" as const,
            align: "start" as const,
        },
    },
    {
        element: "#nav-explorer",
        popover: {
            title: "Explorer",
            description: "Parcourez le catalogue complet : filtrez par matière, niveau ou chapitre.",
            side: "bottom" as const,
            align: "start" as const,
        },
    },
    {
        element: "#nav-mon-travail",
        popover: {
            title: "Mon travail",
            description: "Retrouvez vos cours en cours, votre progression et vos exercices.",
            side: "bottom" as const,
            align: "start" as const,
        },
    },
];

export default function OnboardingTour() {
    const driverRef = useRef<any>(null);

    const startTour = async () => {
        const { driver } = await import("driver.js");

        driverRef.current = driver({
            showProgress: true,
            progressText: "Étape {{current}} sur {{total}}",
            nextBtnText: "Suivant →",
            prevBtnText: "← Précédent",
            doneBtnText: "Terminer ✓",
            steps: STEPS,
            onDestroyed: () => {
                localStorage.setItem(TOUR_KEY, "true");
            },
        });

        driverRef.current.drive();
    };

    // Le guide ne s'ouvre plus tout seul : il se lance depuis le bouton « ? ».

    return (
        <>
            {/* Bouton flottant "?" pour relancer le tour */}
            <button
                onClick={startTour}
                title="Relancer le guide"
                aria-label="Lancer le guide de la page"
                className="fixed bottom-5 right-5 z-40 grid h-11 w-11 place-items-center rounded-full bg-navy-800 text-lg font-bold text-white shadow-lg transition hover:bg-navy-700"
            >
                ?
            </button>
        </>
    );
}