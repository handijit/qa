import { library } from "@handijitcom/config/vitest";

// The runner and the report run in node; the probes, which Playwright sends into the page, run
// in jsdom (`*.dom.test.ts`) with the layout values a test needs stubbed. 100 % coverage.
export default library();
