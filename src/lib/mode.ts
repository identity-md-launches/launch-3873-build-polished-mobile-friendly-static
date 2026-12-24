import { useSyncExternalStore } from "react";
import { CONTRACTS_READY } from "../config";
import { load, save } from "./storage";

const KEY = "shrink-wrapped.prefer-demo";
let preferDemo = load<boolean>(KEY) === true;
const listeners = new Set<() => void>();

/** Demo whenever an address is unset. Once all four are set, live unless the visitor picks demo. */
const isDemo = () => !CONTRACTS_READY || preferDemo;

export const useIsDemo = () =>
  useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, isDemo);

export function setPreferDemo(value: boolean) {
  preferDemo = value;
  save(KEY, value);
  listeners.forEach((l) => l());
}
