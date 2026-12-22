"use client";

import { useState, useEffect } from "react";
import { isFreeCourse } from "@/utils/freeCourses";
import { db } from "@/firebase";
import { collection, getDocs } from "firebase/firestore";

interface Level {
  id: string;
  name: string;
}

interface Subject {
  id: string;
  name: string;
}

interface CourseFormProps {
  onSubmit: (data: {
    title: string;
    description: string;
    level_id: string;
    subject_id: string;
    img?: string;
    order: number;
    access: "free" | "premium";
  }) => Promise<void> | void;
  initial?: {
    title?: string;
    description?: string;
    level_id?: string;
    subject_id?: string;
    img?: string;
    order?: number;
    access?: string;
  };
  editMode?: boolean;
  onCancel?: () => void;
}

interface CourseFormState {
  title: string;
  description: string;
  level_id: string;
  subject_id: string;
  img?: string;
  order: number;
  access: "free" | "premium";
}

export default function CourseForm({
  onSubmit,
  initial = {},
  editMode = false,
  onCancel,
}: CourseFormProps) {
  const [formState, setFormState] = useState<CourseFormState>({
    title: initial.title || "",
    description: initial.description || "",
    level_id: initial.level_id || "",
    subject_id: initial.subject_id || "",
    img: initial.img || "",
    order: initial.order || 0,
    access: isFreeCourse((initial as { id?: string }).id ?? "", initial.access) ? "free" : "premium",
  });

  const [levels, setLevels] = useState<Level[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  // Charger niveaux et matières
  useEffect(() => {
    const fetchData = async () => {
      const levelsSnap = await getDocs(collection(db, "levels"));
      setLevels(levelsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Level)));

      const subjectsSnap = await getDocs(collection(db, "subjects"));
      setSubjects(subjectsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Subject)));
    };
    fetchData();
  }, []);

  // Synchroniser l'état en mode édition
  useEffect(() => {
    if (editMode) {
      setFormState({
        title: initial.title || "",
        description: initial.description || "",
        level_id: initial.level_id || "",
        subject_id: initial.subject_id || "",
        img: initial.img || "",
        order: initial.order || 0,
        access: isFreeCourse((initial as { id?: string }).id ?? "", initial.access) ? "free" : "premium",
      });
    }
  }, [initial, editMode]);

  // Calcul automatique de l'ordre disponible
  useEffect(() => {
    const fetchNextOrder = async () => {
      if (!formState.level_id || !formState.subject_id) return;

      const snap = await getDocs(collection(db, "courses"));
      const filtered = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as any))
        .filter(
          (c) =>
            c.level_id === formState.level_id &&
            c.subject_id === formState.subject_id
        );

      const maxOrder = filtered.length ? Math.max(...filtered.map((c) => c.order || 0)) : 0;

      setFormState((prev) => ({ ...prev, order: maxOrder + 1 }));
    };

    if (!editMode) {
      fetchNextOrder();
    }
  }, [formState.level_id, formState.subject_id, editMode]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!formState.title.trim() || !formState.level_id || !formState.subject_id) return;

    await onSubmit({
      title: formState.title,
      description: formState.description,
      level_id: formState.level_id,
      subject_id: formState.subject_id,
      img: formState.img,
      order: formState.order,
      access: formState.access,
    });

    if (!editMode) {
      setFormState({
        title: "",
        description: "",
        level_id: "",
        subject_id: "",
        img: "",
        order: 0,
        access: "premium",
      });
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 mb-4">
      <input
        className="border px-3 py-2 rounded"
        type="text"
        placeholder="Titre du cours"
        value={formState.title}
        onChange={(e) => setFormState((prev) => ({ ...prev, title: e.target.value }))}
        required
      />
      <label className="flex items-center gap-2 text-sm">
        <span className="font-medium">Accès</span>
        <select
          className="border px-3 py-2 rounded"
          value={formState.access}
          onChange={(e) => setFormState((prev) => ({ ...prev, access: e.target.value as "free" | "premium" }))}
        >
          <option value="premium">Premium (inscription requise)</option>
          <option value="free">Gratuit (compte requis)</option>
        </select>
      </label>
      <textarea
        className="border px-3 py-2 rounded"
        placeholder="Description du cours"
        value={formState.description}
        onChange={(e) => setFormState((prev) => ({ ...prev, description: e.target.value }))}
      />
      <select
        className="border px-3 py-2 rounded"
        value={formState.level_id}
        onChange={(e) => setFormState((prev) => ({ ...prev, level_id: e.target.value }))}
        required
      >
        <option value="">Sélectionner un niveau</option>
        {levels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <select
        className="border px-3 py-2 rounded"
        value={formState.subject_id}
        onChange={(e) => setFormState((prev) => ({ ...prev, subject_id: e.target.value }))}
        required
      >
        <option value="">Sélectionner une matière</option>
        {subjects.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <input
        className="border px-3 py-2 rounded"
        type="url"
        placeholder="URL de l'image (optionnel)"
        value={formState.img || ""}
        onChange={(e) => setFormState((prev) => ({ ...prev, img: e.target.value }))}
      />

      {/* Champ ordre non modifiable pour éviter les incohérences */}
      <input
        className="border px-3 py-2 rounded bg-slate-100 cursor-not-allowed"
        type="number"
        value={formState.order}
        readOnly
      />

      <div className="flex gap-2">
        <button className="bg-brand-600 text-white px-4 py-2 rounded" type="submit">
          {editMode ? "Sauvegarder" : "Ajouter"}
        </button>
        {editMode && onCancel && (
          <button className="bg-slate-200 px-3 py-2 rounded" type="button" onClick={onCancel}>
            Annuler
          </button>
        )}
      </div>
    </form>
  );
}
