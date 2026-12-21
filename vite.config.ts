import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const backend = "http://localhost:3000";

export default defineConfig({
  optimizeDeps: {
    // React Router loads route modules on demand. Pre-bundle their dependencies
    // before the browser opens the first route to avoid optimizer-triggered reloads.
    include: [
      "@reduxjs/toolkit",
      "@ui-sdk/react/async-options",
      "@ui-sdk/react/command",
      "@ui-sdk/react/dialog",
      "@ui-sdk/react/drawer",
      "@ui-sdk/react/popover",
      "chart.js",
      "fflate",
      "formik",
      "lucide-react",
      "motion/react",
      "react-chartjs-2",
      "react-redux",
      "sonner",
      "yup",
      "zod",
    ],
  },
  server: {
    proxy: {
      "/api": { target: backend, changeOrigin: true },
    },
  },
  plugins: [tailwindcss(), reactRouter()],
  resolve: {
    tsconfigPaths: true,
  },
});
