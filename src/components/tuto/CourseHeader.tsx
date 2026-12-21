// src/components/tuto/CourseHeader.tsx
import Link from "next/link";
import { FaBars, FaGraduationCap, FaChevronLeft } from "react-icons/fa";

interface CourseHeaderProps {
  courseId: string;
  titre: string;
  niveau: string;
  onToggleSidebar: () => void;
}

export default function CourseHeader({ courseId, titre, niveau, onToggleSidebar }: CourseHeaderProps) {
  return (
    <header className="flex-shrink-0 bg-gradient-to-r from-brand-800 via-brand-700 to-brand-600 text-white shadow-md">
      <div className="flex items-center gap-3 px-4 py-3">
        <button
          onClick={onToggleSidebar}
          className="flex-shrink-0 rounded-lg p-2 transition hover:bg-brand-600 lg:hidden"
          aria-label="Afficher le contenu du cours"
        >
          <FaBars className="h-5 w-5" />
        </button>

        {/* Retour à la fiche du cours */}
        <Link
          href={`/courses/${courseId}`}
          className="hidden flex-shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium transition hover:bg-white/20 lg:flex"
        >
          <FaChevronLeft className="h-3 w-3" />
          Fiche du cours
        </Link>

        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-1 text-base font-bold leading-tight text-white md:text-lg">{titre}</h1>
          <div className="mt-0.5 flex items-center gap-1.5">
            <FaGraduationCap className="h-3.5 w-3.5 flex-shrink-0 text-brand-100" />
            <span className="text-xs font-medium text-brand-100">{niveau}</span>
          </div>
        </div>

        <Link
          href={`/courses/${courseId}`}
          className="flex-shrink-0 rounded-lg p-2 text-sm transition hover:bg-brand-600 lg:hidden"
          aria-label="Fiche du cours"
        >
          <FaChevronLeft className="h-4 w-4" />
        </Link>
      </div>
    </header>
  );
}
