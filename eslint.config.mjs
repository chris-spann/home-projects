import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".claude/**",
      ".sst/**",
      ".open-next/**",
      "data/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "sst-env.d.ts",
    ],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
];

export default config;
