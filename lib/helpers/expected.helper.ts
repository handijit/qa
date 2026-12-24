import type { Finding, RouteSpec } from "../types";
import type { FindingLog } from "./finding-log.helper";

/**
 * Takes the findings a route expects out of the list (3.24). After a tour, an expected rule that its
 * screen no longer breaks is a finding itself.
 */
const settleExpected = (
  log: FindingLog,
  routes: readonly RouteSpec[],
  isToured: boolean
): Finding[] => {
  const taken = new Set<Finding>();
  const found = log.list();
  for (const { name, expect = [] } of routes)
    for (const rule of expect) {
      const met = found.filter(
        (finding) =>
          finding.rule === rule &&
          (finding.screen === name || finding.screen.startsWith(`${name} › `))
      );
      for (const finding of met) taken.add(finding);
      if (met.length === 0 && isToured)
        log.add({
          screen: name,
          check: "tour",
          rule: "tour.expected-missing",
          message: `Bu ekranda beklenen "${rule}" bulgusu artık yok: tanımdaki "expect" kaydı silinir`,
          target: rule,
        });
    }
  return log.list().filter((finding) => !taken.has(finding));
};

export { settleExpected };
