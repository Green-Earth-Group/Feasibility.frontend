/** /projects' logic (templates/projects.html): the first 50 projects from GET /api/project/list, filtered on the page. */
export interface InventoryProject {
  _id: string;
  project_name?: string;
  project_type?: string;
  country?: string;
  total_hectares?: number | null;
  project_size?: string;
  status?: string;
  project_description?: string;
  ownership_type?: string;
  ownership_tenure_duration?: string;
  legal_rights?: string;
  full_name?: string;
  company_name?: string;
}

export const PILLS: Record<string, [dot: string, label: string]> = {
  done: ["dot-done", "Complete"],
  running: ["dot-running", "Processing"],
  pending: ["dot-pending", "Queued"],
};

export function matches(p: InventoryProject, search: string, type: string, size: string): boolean {
  const q = search.toLowerCase().trim();
  const text = (p.project_name ?? "").toLowerCase().includes(q) || (p.country ?? "").toLowerCase().includes(q);
  const s = p.project_size ?? "";
  let bySize = true;
  if (size === "small") bySize = s.includes("Less than") || s.includes("1,000 – 4,000");
  else if (size === "medium") bySize = s.includes("4,000") || s.includes("8,000");
  else if (size === "large") bySize = s.includes("15,000") || s.includes("30,000+");
  return text && (!type || p.project_type === type) && bySize;
}

export const area = (p: InventoryProject) => (p.total_hectares ? `${Number(p.total_hectares).toLocaleString()} ha` : p.project_size || "—");

/** The sidebar's account, from what sign-in saved in this browser (this page has no server-rendered identity). */
export function storedAccount(): { role: string; name: string; avatar: string } {
  try {
    const store = localStorage.getItem("user_id") ? localStorage : sessionStorage;
    const email = store.getItem("user_email") || "";
    return { role: `Project ${(store.getItem("user_role") || "user").toUpperCase()}`, name: email || "Account", avatar: (email || "U").slice(0, 2).toUpperCase() };
  } catch {
    return { role: "—", name: "Account", avatar: "—" };
  }
}

/** The list, or null when it cannot load (an error to show: no stand-in list). */
export async function loadInventory(fetcher: typeof fetch): Promise<InventoryProject[] | null> {
  try {
    const res = await fetcher("/api/project/list?limit=50");
    const json = (await res.json()) as { data?: InventoryProject[] };
    return res.ok && json.data ? json.data : null;
  } catch {
    return null;
  }
}
