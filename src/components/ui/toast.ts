/**
 * The shared toast (static/js/toast.js): a message at the bottom right for 3.2 s. Its styles are the
 * "toast" stylesheet (public/static/css/ported/toast.css), which a page using it links.
 */
const CHECK = '<svg viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.2 3L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const X = '<svg viewBox="0 0 16 16" fill="none"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

export function showToast(msg: string, type?: "error") {
  let wrap = document.getElementById("app-toast-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "app-toast-wrap";
    document.body.appendChild(wrap);
  }
  const t = document.createElement("div");
  t.className = `app-toast ${type === "error" ? "error" : "success"}`;
  t.innerHTML = `<span class="at-ico">${type === "error" ? X : CHECK}</span><span class="at-msg"></span>`;
  // Plain text: it can carry a project name, never parsed as HTML.
  t.querySelector(".at-msg")!.textContent = msg;
  wrap.appendChild(t);
  requestAnimationFrame(() => t.classList.add("show"));
  setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => t.remove(), 250);
  }, 3200);
}
