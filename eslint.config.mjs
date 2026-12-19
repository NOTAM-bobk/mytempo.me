import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([
    ".artifacts/**",
    ".next/**",
    ".open-next/**",
    ".wrangler/**",
    "coverage/**",
    "next-env.d.ts",
  ]),
  {
    // Vendored React Bits components keep their upstream effect and ref
    // patterns. App code stays under the full React Compiler lint rules.
    files: ["components/reactbits/**/*.tsx"],
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/set-state-in-effect": "off",
      "@typescript-eslint/ban-ts-comment": "off",
    },
  },
]);
