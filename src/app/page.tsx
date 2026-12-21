"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "@/firebase";
import { isParent, isSuperAdmin, isTeacher } from "@/utils/roles";
import Hero from "@/components/home/Hero";
import StatsStrip from "@/components/home/StatsStrip";
import Features from "@/components/home/Features";
import HowItWorks from "@/components/home/HowItWorks";
import CourseSection from "@/components/CourseSection";
import SubjectChips from "@/components/home/SubjectChips";
import Audiences from "@/components/home/Audiences";
import FinalCta from "@/components/home/FinalCta";
import OnboardingTour from "@/components/OnboardingTour";

export default function HomePage() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setLoggedIn(!!u);
      if (!u) return setRole(null);
      const snap = await getDoc(doc(db, "users", u.uid));
      setRole(snap.exists() ? snap.data().role?.trim() || null : null);
    });
    return () => unsubscribe();
  }, []);

  // Où envoyer l'utilisateur connecté selon son rôle
  const dashHref = isSuperAdmin(role) ? "/admin" : isTeacher(role) ? "/teacher" : isParent(role) ? "/parent" : "/mycourses";

  return (
    <>
      <OnboardingTour />
      <Hero loggedIn={loggedIn} dashHref={dashHref} />
      <StatsStrip />
      <Audiences />
      <SubjectChips />
      <Features />
      <HowItWorks />
      <CourseSection />
      <FinalCta loggedIn={loggedIn} dashHref={dashHref} />
    </>
  );
}
