/** Addresses shared by server and client components (a plain module: a "use client" file's constants are not values
 * on the server). */

/** Where a new study starts: the order page at "/" (src/middleware.ts rewrites ?study= to it). */
export const NEW_STUDY_HREF = "/?study=";
