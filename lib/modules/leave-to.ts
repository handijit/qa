import { LEAVE_BUTTON } from "../helpers/leave-button.helper";
import type { QaPage } from "../types";

/**
 * Goes to a menu item, also from a form that may be filled in (3.24): its "kaydedilmedi" question is
 * answered by leaving. The question is drawn by the press itself, so two frames later it is there or
 * was not asked; a fixed wait left it open on a busy computer, over whatever was pressed next.
 */
const leaveTo = async (
  page: Pick<QaPage, "locator" | "evaluate">,
  name: string
): Promise<void> => {
  await page
    .locator(`role=link[name=${JSON.stringify(name)}s] >> nth=0`)
    .click();
  await page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => requestAnimationFrame(() => done()));
      }),
    undefined
  );
  const leave = page.locator(LEAVE_BUTTON);
  if ((await leave.count()) > 0) await leave.click();
};

export default leaveTo;
