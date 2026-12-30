import oldLogo from "./assets/logo.png";
import oldIcon from "./assets/icon.png";
import mono from "./assets/mono.png";

const get = (key: string) => localStorage.getItem(key);
// The first start with the new design moves an existing theme aside, so the legacy design gets it back.
if (!get("design")) {
  const theme = get("theme");
  if (theme) { localStorage.setItem("themeBefore", theme); localStorage.setItem("theme", "mono"); }
  localStorage.setItem("design", "new");
}
export const legacyDesign = get("design") === "legacy";
const oldMark = legacyDesign || get("legacyLogo") === "1";
export const logo = oldMark ? oldLogo : mono;
export const icon = oldMark ? oldIcon : mono;
document.documentElement.classList.toggle("v2", !legacyDesign);

export function setLegacyDesign(on: boolean) {
  const current = get("theme"), other = get("themeBefore") ?? (on ? "sakura" : "mono");
  if (current) localStorage.setItem("themeBefore", current);
  localStorage.setItem("theme", other);
  localStorage.setItem("design", on ? "legacy" : "new");
  location.reload();
}
