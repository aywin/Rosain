// front/src/components/course/CourseCard.tsx 
"use client";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { useEffect, useState } from "react";
import {
  FaPlay,
  FaCheckCircle,
  FaClock,
  FaLock,
  FaUnlock,
  FaArrowRight
} from "react-icons/fa";

interface Course {
  id: string;
  titre: string;
  img?: string;
  niveau?: string;
  matiere?: string;
  free?: boolean;
  /** Chapitre sans vidéo ni exercice pour l'instant. */
  comingSoon?: boolean;
  enrolled?: boolean;
  progressStatus?: "not_started" | "in_progress" | "done";
}

// Une teinte par matière, stable d'un affichage à l'autre : le catalogue reste lisible d'un coup d'œil.
const TONES = [
  "from-navy-800 to-brand-700",
  "from-brand-700 to-leaf-600",
  "from-navy-700 to-navy-500",
  "from-brand-800 to-brand-500",
  "from-leaf-700 to-brand-600",
  "from-navy-900 to-brand-600",
];
const toneFor = (key = "") => TONES[[...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TONES.length];

interface Props {
  course: Course;
  onEnroll?: () => void;
}

export default function CourseCard({ course, onEnroll }: Props) {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsAuthenticated(!!user);
    });
    return () => unsubscribe();
  }, []);

  const handleMainButton = () => {
    // Visiteur : on passe par la connexion, puis on revient directement sur ce cours.
    if (!isAuthenticated) {
      const target = course.free ? `/tuto/${course.id}` : `/courses/${course.id}`;
      router.push(`/login?next=${encodeURIComponent(target)}`);
      return;
    }
    if (course.free || course.enrolled) {
      router.push(`/tuto/${course.id}`);
      return;
    }
    onEnroll?.();
  };

  const isFree = course.free;
  const hasImg = !!(course.img && course.img.trim() !== "");

  // Un seul jeu de styles : le statut change le badge et le libellé, pas la mise en page.
  let badge = isFree
    ? { text: "Gratuit", cls: "bg-leaf-100 text-leaf-700", icon: <FaUnlock size={10} /> }
    : { text: "Premium", cls: "bg-navy-100 text-navy-700", icon: <FaLock size={10} /> };
  let button = { label: isFree ? "Commencer gratuitement" : "S'inscrire", icon: isFree ? <FaUnlock size={13} /> : <FaLock size={13} /> };

  if (course.comingSoon) {
    badge = { text: "Bientôt", cls: "bg-slate-100 text-slate-600", icon: <FaClock size={10} /> };
  } else if (course.enrolled) {
    switch (course.progressStatus) {
      case "not_started":
        badge = { text: "Non commencé", cls: "bg-amber-100 text-amber-800", icon: <FaClock size={10} /> };
        button = { label: "Commencer", icon: <FaPlay size={12} /> };
        break;
      case "in_progress":
        badge = { text: "En cours", cls: "bg-brand-100 text-brand-800", icon: <FaClock size={10} /> };
        button = { label: "Continuer", icon: <FaPlay size={12} /> };
        break;
      case "done":
        badge = { text: "Terminé", cls: "bg-leaf-100 text-leaf-700", icon: <FaCheckCircle size={10} /> };
        button = { label: "Revoir", icon: <FaCheckCircle size={13} /> };
        break;
    }
  }

  return (
    <div className="card card-hover group flex h-full flex-col overflow-hidden">
      {/* Visuel : image du cours ou aplat de marque (jamais la même photo pour tous) */}
      <div className={`relative aspect-[16/9] overflow-hidden bg-gradient-to-br ${toneFor(course.matiere || course.titre)}`}>
        {hasImg ? (
          <img
            src={course.img}
            alt={course.titre}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="relative h-full w-full">
            <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.35) 1px, transparent 1px)", backgroundSize: "18px 18px" }} />
            <div className="absolute -right-6 -top-6 h-32 w-32 rounded-full bg-white/10" aria-hidden="true" />
            <div className="absolute -bottom-10 right-10 h-28 w-28 rounded-full bg-white/10" aria-hidden="true" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-white">
              <div className="min-w-0">
                {course.matiere && <p className="truncate text-sm font-extrabold leading-tight">{course.matiere}</p>}
                {course.niveau && <p className="truncate text-xs font-medium text-white/75">{course.niveau}</p>}
              </div>
              <span className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-white/20 backdrop-blur transition group-hover:scale-110 group-hover:bg-white/30">
                <FaPlay className="ml-0.5" size={13} />
              </span>
            </div>
          </div>
        )}
        <span className={`badge absolute right-3 top-3 shadow-sm ${badge.cls}`}>
          {badge.icon}
          {badge.text}
        </span>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <h3 className="mb-4 line-clamp-2 min-h-[2.8rem] text-base font-bold leading-snug text-navy-800">
          {course.titre}
        </h3>

        <div className="mt-auto space-y-2">
          {course.comingSoon ? (
            <button disabled className="btn w-full cursor-not-allowed bg-slate-100 text-slate-500">
              <FaClock size={12} />
              <span>Bientôt disponible</span>
            </button>
          ) : (
            <button onClick={handleMainButton} className="btn btn-primary w-full">
              {button.icon}
              <span>{button.label}</span>
              <FaArrowRight className="ml-auto" size={13} />
            </button>
          )}
          <Link
            href={`/courses/${course.id}`}
            className="block py-1 text-center text-sm font-medium text-slate-500 hover:text-brand-700"
          >
            Voir les détails
          </Link>
        </div>
      </div>
    </div>
  );
}
