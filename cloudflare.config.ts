import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "boardgame-layouts",
    compatibilityDate: "2026-08-08",
    domains: ["cast.game.servalroom.com"],
  },
});
