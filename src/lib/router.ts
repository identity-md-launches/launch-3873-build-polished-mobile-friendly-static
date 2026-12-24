import { useSyncExternalStore } from "react";

export const ROUTES = ["overview", "seal", "packs", "demo"] as const;
export type Route = (typeof ROUTES)[number];

/** Hash routes work on any static host: there is no server to rewrite paths. */
export const hrefFor = (route: Route) => (route === "overview" ? "#/" : `#/${route}`);

function read(): Route {
  const name = window.location.hash.replace(/^#\/?/, "").split("?")[0];
  return (ROUTES as readonly string[]).includes(name) ? (name as Route) : "overview";
}
const subscribe = (notify: () => void) => {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
};
export const useRoute = () => useSyncExternalStore(subscribe, read);
