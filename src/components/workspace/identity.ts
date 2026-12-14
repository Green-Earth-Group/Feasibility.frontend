import type { HTMLElement } from "node-html-parser";
import { attr, text } from "@/lib/api/backendPage";

/**
 * The signed-in account as the backend's workspace page shows it (templates/components/sidebar.html and
 * user_menu.html, from request.state.identity): what the sidebar and the account menu need.
 */
export interface Identity {
  name: string;
  email: string;
  initials: string;
  role: string;
  roleKey: string;
  canCreate: boolean;
  projectCount: string;
}

export function readIdentity(root: HTMLElement): Identity {
  const roleEl = root.querySelector("#sbUserRole");
  return {
    name: text(root.querySelector("#sbUserName")),
    email: text(root.querySelector("#umMail")),
    initials: text(root.querySelector("#sbAvatar")),
    role: text(roleEl),
    roleKey: attr(roleEl, "data-role"),
    canCreate: attr(roleEl, "data-can-create") !== "0",
    projectCount: text(root.querySelector("#sbProjectCount")) || "—",
  };
}
