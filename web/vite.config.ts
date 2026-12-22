import react from "@vitejs/plugin-react"; import { defineConfig } from "vite";
export default defineConfig(({ mode }) => ({ base: mode === "static" ? "./" : "/", plugins: [react()], build: { assetsInlineLimit: 0 }, worker: { format: "es" } }));
