import { library } from "@handijitcom/config/eslint";

// The probes are serialised into the page under test: no Node, no imports of their own.
export default library({
  rootDir: import.meta.dirname,
  react: false,
  layers: {
    probes: { environment: "renderer", zod: "forbid" },
  },
  ignores: ["fixtures/**"],
});
