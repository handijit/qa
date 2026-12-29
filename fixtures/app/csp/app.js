const main = document.querySelector("main");
const tabs = [...document.querySelectorAll("[role=tab]")];
globalThis.barWidths = [];
for (const tab of tabs)
  tab.addEventListener("click", () => {
    globalThis.barWidths.push(main.offsetWidth - main.clientWidth);
    for (const each of tabs)
      each.setAttribute("aria-selected", String(each === tab));
    document.querySelector("#shown").textContent =
      `${tab.textContent} kayıtlar`;
  });
