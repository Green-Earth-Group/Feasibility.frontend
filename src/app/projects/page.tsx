import { redirect } from "next/navigation";

/**
 * GET /projects: the backend's old "Projects Inventory" page (templates/projects.html). Its list and its "Open project"
 * are this app's projects page now, so the old address goes there (a temporary redirect: links in old emails and
 * bookmarks keep working). Signed-out visitors are sent on to sign in by /projects-list itself.
 */
export default function Projects(): never {
  redirect("/projects-list");
}
