import type { Dataset } from "./types";

const d = (login: string, followers: number, repos: number, city: string, region: string, extra: object = {}) => ({
  login, name: login.toUpperCase(), bio: `bio of ${login}`, city, region, followers, repos,
  url: `https://github.com/${login}`, ...extra,
});

export const fixture: Dataset = {
  country: "Ghana",
  updated: "2026-12-13T00:00:00Z",
  regions: [
    { name: "Greater Accra", count: 3, devs: [
      d("ama", 500, 40, "Accra", "Greater Accra", { stars: 1200, joined: "2015-03-01", langs: ["Go", "TypeScript"], company: "Acme", blog: "kofi.dev/blog", location: "Accra, Ghana" }),
      d("kojo", 90, 12, "Tema", "Greater Accra"),
      d("esi", 20, 5, "Accra", "Greater Accra"),
    ] },
    { name: "Bono East", count: 2, devs: [d("yaw", 300, 22, "Techiman", "Bono East"), d("abena", 10, 3, "Kintampo", "Bono East")] },
    { name: "Oti", count: 0, devs: [] },
  ],
};
