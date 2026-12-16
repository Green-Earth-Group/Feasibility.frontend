import { backendErrorBody } from "@/lib/api/backendError";

/**
 * What the browser shows for the backend's JSON error: its text in a <pre>, as a browser renders a JSON response.
 * Without one, the plain 404 text.
 */
export async function BackendErrorView() {
  const body = await backendErrorBody();
  return <pre>{body || "404: This page could not be found."}</pre>;
}
