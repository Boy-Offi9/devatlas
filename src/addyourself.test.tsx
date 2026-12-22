import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "./App";
import { AddYourself } from "./components/AddYourself";
import { buildRanking } from "./lib/rank";
import { fixture } from "./fixture";

const ranking = buildRanking(fixture);
const cities = [{ city: "Techiman", region: "Bono East" }, { city: "Accra", region: "Greater Accra" }];
const account = (o: object = {}) => ({ ok: true, status: 200, json: async () => ({ type: "User", login: "Ama", name: "Ama Mensah", id: 42, followers: 7, ...o }) });

afterEach(() => vi.unstubAllGlobals());

function setup(fetchImpl: (u: string) => Promise<unknown> = async () => account()) {
  vi.stubGlobal("fetch", vi.fn(fetchImpl));
  const onClose = vi.fn(), onOpenDev = vi.fn();
  render(<AddYourself known={ranking.byLogin} cities={cities} onClose={onClose} onOpenDev={onOpenDev} />);
  const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const cta = () => screen.getByText(/Continue on GitHub/).closest("a,button") as HTMLAnchorElement | HTMLButtonElement;
  return { type, cta, onClose, onOpenDev };
}

it("starts disabled and explains a bad username", () => {
  const { type, cta } = setup();
  expect((cta() as HTMLButtonElement).disabled).toBe(true);
  type(/GitHub username/, "not a user!");
  expect(screen.getByText(/doesn’t look like a GitHub username/)).toBeTruthy();
});

it("checks the account, auto-picks the region from a known town, and builds the prefilled GitHub link", async () => {
  const { type, cta } = setup();
  type(/GitHub username/, "https://github.com/Ama");
  await waitFor(() => expect(screen.getByText(/Ama Mensah/)).toBeTruthy(), { timeout: 2500 });     // live preview from GitHub
  type(/City or town/, "Techiman");
  expect((screen.getByLabelText(/Region/) as HTMLSelectElement).value).toBe("Bono East");           // known town → its region
  expect((cta() as HTMLButtonElement).disabled).toBe(true);                                         // consent still missing
  fireEvent.click(screen.getByRole("checkbox"));
  const a = cta() as HTMLAnchorElement;
  expect(a.tagName).toBe("A");
  const u = new URL(a.href);
  expect(u.hostname).toBe("github.com"); expect(u.pathname).toBe("/Boy-Offi9/devatlas/issues/new");
  expect(Object.fromEntries(u.searchParams)).toMatchObject({ template: "add-me.yml", username: "Ama", city: "Techiman", region: "Bono East" });
  expect(a.target).toBe("_blank"); expect(a.rel).toContain("noopener");
});

it("blocks accounts GitHub says don’t exist, and organizations", async () => {
  const gone = setup(async () => ({ ok: false, status: 404, json: async () => ({}) }));
  gone.type(/GitHub username/, "ghost");
  await waitFor(() => expect(screen.getByText(/no account called “ghost”/)).toBeTruthy(), { timeout: 2500 });
  gone.type(/City or town/, "Accra"); fireEvent.click(screen.getByRole("checkbox"));
  expect((gone.cta() as HTMLButtonElement).disabled).toBe(true);
});
it("rejects an organization", async () => {
  const { type } = setup(async () => account({ type: "Organization" }));
  type(/GitHub username/, "acme");
  await waitFor(() => expect(screen.getByText(/That’s an organization/)).toBeTruthy(), { timeout: 2500 });
});

it("doesn’t block people when GitHub can’t be reached (the bot re-checks anyway)", async () => {
  const { type, cta } = setup(async () => { throw new Error("offline"); });
  type(/GitHub username/, "ama"); type(/City or town/, "Wa"); type(/Region/, "Upper West"); fireEvent.click(screen.getByRole("checkbox"));
  await new Promise((r) => setTimeout(r, 700));
  expect(cta().tagName).toBe("A");
});

it("tells people who are already listed, and lets them override", async () => {
  const { type, onOpenDev } = setup(async () => account({ login: "ama" }));
  type(/GitHub username/, "ama");                      // "ama" is in the fixture (Accra, Greater Accra)
  expect(screen.getByText(/already listed under/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "See your card" }));
  expect(onOpenDev).toHaveBeenCalledWith("ama");
});

it("offers an opt-out link", () => {
  setup();
  expect((screen.getByText(/removed instead/).closest("a") as HTMLAnchorElement).href).toContain("template=remove-me.yml");
});

// ---- inside the app ----
beforeEach(() => { location.hash = ""; });
const appFetch = () => vi.stubGlobal("fetch", vi.fn(async (u: string) =>
  String(u).includes("api.github.com") ? account() : String(u).includes("context.json") ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => fixture }));

it("opens from the header button and closes back to the list", async () => {
  appFetch(); render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  fireEvent.click(screen.getByRole("button", { name: "Add yourself" }));
  const dlg = await screen.findByRole("dialog", { name: "Add yourself", hidden: true });
  expect(location.hash).toBe("#add-me");
  fireEvent.click(within(dlg).getByLabelText("Close"));
  await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  expect(location.hash).toBe("#all");
});

it("a #add-me link opens the form directly", async () => {
  location.hash = "#add-me"; appFetch(); render(<App />);
  expect(await screen.findByRole("dialog", { name: "Add yourself", hidden: true })).toBeTruthy();
});

it("marks self-added developers in the list and on their card", async () => {
  const withManual = structuredClone(fixture);
  withManual.regions[0]!.devs[1]!.manual = true;        // kojo
  vi.stubGlobal("fetch", vi.fn(async (u: string) => (String(u).includes("context.json") ? { ok: false, json: async () => ({}) } : { ok: true, json: async () => withManual })));
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll(".row")).toHaveLength(5));
  expect(document.querySelectorAll(".row .self")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Open kojo’s card" }));
  const card = await screen.findByRole("dialog", { hidden: true });
  expect(within(card).getByText("Location added by the developer")).toBeTruthy();
});
