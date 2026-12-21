// Notifications (toasts) : remplace les alert() natifs du navigateur.
export type NotifyType = "success" | "error" | "info";

export interface NotifyDetail {
  id: number;
  message: string;
  type: NotifyType;
}

export const NOTIFY_EVENT = "rosaine:notify";
let counter = 0;

function inferType(message: string): NotifyType {
  if (/erreur|impossible|échou|obligatoire|veuillez|sélectionnez|invalide/i.test(message)) return "error";
  if (/réussi|enregistré|mis à jour|bravo|✅/i.test(message)) return "success";
  return "info";
}

export function notify(message: string, type?: NotifyType): void {
  if (typeof window === "undefined") return;
  const detail: NotifyDetail = { id: ++counter, message, type: type ?? inferType(message) };
  window.dispatchEvent(new CustomEvent<NotifyDetail>(NOTIFY_EVENT, { detail }));
}
