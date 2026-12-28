// The typing phase against dialogs drawn in jsdom: the real probe, and a keyboard that types into
// whatever has the focus.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { createFindingLog } from "../lib/helpers/finding-log.helper";
import { runTyping } from "../lib/helpers/typing.helper";
import defineQa from "../lib/modules/define-qa";
import inspectTyping from "../lib/probes/inspect-typing";
import inspectPage from "../lib/probes/inspect-page";
import isShown from "../lib/probes/is-shown";
import settlePage from "../lib/probes/settle-page";
import type { Finding, QaPage } from "../lib/types";
import type { RunContext } from "../lib/types/run-context";

const post = MessagePort.prototype.postMessage;

beforeEach(() => {
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    {},
  ] as unknown as DOMRectList);
});
afterEach(() => {
  document.body.innerHTML = "";
  MessagePort.prototype.postMessage = post;
  vi.restoreAllMocks();
});

/** What the pressed keys leave in a field of each type, as a browser in Turkish writes them. */
const typed = (field: HTMLInputElement, keys: string): string => {
  if (field.type === "date") return "2026-10-15";
  if (field.type === "time") return "09:15";
  if (field.type === "datetime-local") return "2026-10-15T09:15";
  return keys;
};

const run = async (
  html: string,
  {
    after = () => undefined,
    open,
    reset,
    isGone = false,
  }: {
    /** What the program does to a field once it was typed in; `isHeld`: a drawing is held back. */
    after?: (field: HTMLInputElement, isHeld: boolean) => void;
    open?: () => void;
    reset?: () => Promise<void>;
    /** The page is closed: every call to it fails. */
    isGone?: boolean;
  } = {}
): Promise<{ findings: Finding[]; opened: number }> => {
  let keys = "";
  let opened = 0;
  const draw = (): void => {
    document.body.innerHTML = html;
    for (const trigger of document.querySelectorAll("[data-search]"))
      trigger.addEventListener("click", () => {
        const search = document.createElement("input");
        document.body.append(search);
        search.focus();
      });
  };
  const page = {
    evaluate: async (fn: unknown, arg: unknown) => {
      if (isGone) throw new Error("Target page has been closed");
      if (fn === settlePage) return true;
      if (fn === inspectPage) return { hasDialog: false };
      if (fn === isShown) return false;
      if (fn === inspectTyping) {
        const probe = arg as { action: string; waitMs?: number };
        keys = probe.action === "focus" ? "" : keys;
        return inspectTyping({
          ...probe,
          ...(probe.waitMs === undefined ? {} : { waitMs: 30 }),
        } as never);
      }
      return (fn as (value: number) => Promise<unknown>)(1);
    },
    goto: async () => undefined,
    keyboard: {
      press: async (key: string) => {
        const field = document.activeElement as HTMLInputElement;
        if (key.length > 1 || field === document.body) return;
        keys += key;
        field.value = typed(field, keys);
        after(field, MessagePort.prototype.postMessage !== post);
      },
    },
  } as unknown as QaPage;
  const config = defineQa({
    app: {
      name: "Deneme",
      surface: "desktop",
      ...(reset === undefined ? {} : { reset }),
    },
  });
  const log = createFindingLog({});
  const context = {
    page,
    config,
    log,
    session: { drain: () => [] },
    baseUrl: "app://x/",
  } as unknown as RunContext;
  const route = { name: "Kişiler", open: "#/kisiler" };
  await runTyping(context, [
    { name: "Kişiler", route },
    {
      name: "Kişiler › Yeni kişi",
      route,
      dialog: {
        name: "Yeni kişi",
        open: async () => {
          opened += 1;
          if (open !== undefined) open();
          draw();
        },
      },
    },
  ]);
  return { findings: log.list(), opened };
};

const KEPT = `
  <div role="dialog">
    <label>Ad <input></label>
    <input type="checkbox" aria-label="Etkin">
    <input readonly aria-label="Kod">
    <input disabled aria-label="Şube">
    <span id="gun">Gün</span><input type="date" aria-labelledby="gun yok">
    <input type="time">
    <input type="datetime-local">
    <textarea aria-label="Not"></textarea>
    <button role="combobox" data-search aria-label="Kişi">Seçin</button>
    <button aria-haspopup="listbox" aria-label="Tür">Seçin</button>
    <input role="combobox" aria-label="Usta">
    <input role="combobox" readonly aria-label="Renk">
  </div>`;

describe("runTyping", () => {
  test("should type in every field and searched list of a dialog and find nothing lost", async () => {
    const reset = vi.fn(async () => undefined);
    const { findings, opened } = await run(KEPT, { reset });
    expect(findings).toEqual([]);
    // Eight: five fields, both kinds of searched list and the one with nothing to type in.
    expect(opened).toBe(8);
    expect(reset).toHaveBeenCalledTimes(8);
    expect(MessagePort.prototype.postMessage).toBe(post);
  });

  test("should leave out a field folded away in a closed details (3.19.1)", async () => {
    const { opened } = await run(
      `<div role="dialog"><input aria-label="Ad"><details><summary>Diğer</summary><input aria-label="Not"></details></div>`
    );
    // The one field, and the round that finds no more.
    expect(opened).toBe(1);
  });

  test("should tell a letter that a late drawing took, by the field's name", async () => {
    const { findings } = await run(
      `<div role="dialog"><label>Ad <input></label></div>`,
      {
        after: (field, isHeld) => {
          if (isHeld) field.value = field.value.slice(1);
        },
      }
    );
    expect(findings).toMatchObject([
      {
        screen: "Kişiler › Yeni kişi",
        rule: "form.lost-typing",
        severity: "high",
        target: "Ad",
        message: expect.stringContaining('alanda "3" kaldı') as string,
      },
    ]);
  });

  test("should tell a field that was drawn anew under the hands", async () => {
    const { findings } = await run(
      `<div role="dialog"><input aria-label="Ad"></div>`,
      {
        after: (field, isHeld) => {
          if (isHeld) field.replaceWith(document.createElement("input"));
        },
      }
    );
    expect(findings[0]?.message).toContain('alanda "" kaldı');
  });

  test("should leave a field that changes what is typed by its own rule", async () => {
    const { findings } = await run(
      `<div role="dialog"><input aria-label="Yüzde"></div>`,
      {
        after: (field) => {
          field.value = field.value.slice(0, 1);
        },
      }
    );
    expect(findings).toEqual([]);
  });

  test("should pass a dialog without a field, and a screen without its dialog", async () => {
    expect(
      (await run(`<div role="dialog">Silinsin mi?</div>`)).findings
    ).toEqual([]);
    expect((await run(`<main><input></main>`)).findings).toEqual([]);
  });

  test("should type in the dialog on top, never behind the discard question", async () => {
    const { findings, opened } = await run(
      `<div role="dialog"><input aria-label="Alttaki"></div>
       <div role="dialog"><input aria-label="Üstteki"></div>
       <div role="dialog" data-testid="ui-form-discard"><input></div>`
    );
    expect(findings).toEqual([]);
    expect(opened).toBe(1);
  });

  test("should tell a dialog that does not open, with the drawings let go", async () => {
    const { findings } = await run("", {
      open: () => {
        throw new Error("Düğme yok\nayrıntı");
      },
    });
    expect(findings).toMatchObject([
      {
        rule: "form.typing-failed",
        message: "Pencereye yazma denenemedi: Düğme yok",
      },
    ]);
    expect(MessagePort.prototype.postMessage).toBe(post);
  });
});

describe("runTyping on a page that is gone", () => {
  test("should tell it once and go on", async () => {
    const { findings } = await run(KEPT, { isGone: true });
    expect(findings).toMatchObject([
      {
        rule: "form.typing-failed",
        message: "Pencereye yazma denenemedi: Target page has been closed",
      },
    ]);
  });
});

describe("inspectTyping", () => {
  test("should hold a page's messages back, once however often it is asked, and let them go", async () => {
    const sent = vi.fn();
    MessagePort.prototype.postMessage = sent;
    await inspectTyping({ action: "hold", holdMs: 20 });
    await inspectTyping({ action: "hold", holdMs: 20 });
    new MessageChannel().port1.postMessage("çiz");
    expect(sent).not.toHaveBeenCalled();
    await new Promise((done) => setTimeout(done, 60));
    expect(sent).toHaveBeenCalledExactlyOnceWith("çiz");
    await inspectTyping({ action: "release" });
    expect(MessagePort.prototype.postMessage).toBe(sent);
    await inspectTyping({ action: "release" });
    expect(MessagePort.prototype.postMessage).toBe(sent);
  });

  test("should wait for a dialog that is drawn late", async () => {
    setTimeout(() => {
      document.body.innerHTML = `<div role="dialog"><input aria-label="Ad"></div>`;
    }, 30);
    expect(
      await inspectTyping({
        action: "focus",
        index: 0,
        waitMs: 1000,
        except: "#x",
      })
    ).toEqual({ count: 1, kind: "text", label: "Ad" });
  });

  test("should type in the box of a list itself where that is the search field", async () => {
    document.body.innerHTML = `<div role="dialog"><input role="combobox" aria-label="Usta"></div>`;
    const box = document.querySelector("input");
    const pressed = vi.fn();
    box?.addEventListener("click", pressed);
    expect(
      await inspectTyping({
        action: "focus",
        index: 0,
        waitMs: 0,
        except: "#x",
      })
    ).toEqual({ count: 1, kind: "list", label: "Usta" });
    expect(document.activeElement).toBe(box);
    expect(pressed).not.toHaveBeenCalled();
  });

  test("should tell a list's box whose letters are drawn over", async () => {
    const { findings } = await run(
      `<div role="dialog"><input role="combobox" aria-label="Usta"></div>`,
      {
        after: (field, isHeld) => {
          if (isHeld) field.value = field.value.slice(1);
        },
      }
    );
    expect(findings).toMatchObject([
      { rule: "form.lost-typing", target: "Usta" },
    ]);
  });

  test("should read the field focused last", async () => {
    document.body.innerHTML = `<div role="dialog"><input value="bir"><input value="iki"></div>`;
    for (const [index, value] of ["bir", "iki"].entries()) {
      await inspectTyping({ action: "focus", index, waitMs: 0, except: "#x" });
      expect(await inspectTyping({ action: "read" })).toBe(value);
    }
  });

  test("should leave out what is not on screen", async () => {
    vi.mocked(Element.prototype.getClientRects).mockReturnValue(
      [] as unknown as DOMRectList
    );
    document.body.innerHTML = `<div role="dialog"><input></div>`;
    const probe = {
      action: "focus",
      index: 0,
      waitMs: 0,
      except: "#x",
    } as const;
    expect(await inspectTyping(probe)).toMatchObject({
      count: 0,
      kind: "none",
    });
  });
});
