"use strict";

const rockwell = document.querySelector(".rockwell");
if (rockwell) {
  const buttons = [...rockwell.querySelectorAll("[data-step]")];
  const specimen = rockwell.querySelector("[data-specimen]");
  const indenter = rockwell.querySelector("[data-indenter]");
  const force = rockwell.querySelector("[data-force]");
  const depth = rockwell.querySelector("[data-depth]");
  const result = rockwell.querySelector("[data-result]");
  const steps = [
    { indentation: 8, force: "98.1 N", explanation: "施加约 98.1 N 的初试验力，记录压头位置作为深度基准。" },
    { indentation: 39, force: "总试验力约 1471 N", explanation: "保持初试验力，再加上主试验力。金刚石压头进一步进入试样。" },
    { indentation: 26, force: "回到 98.1 N", explanation: "卸去主试验力，保留初试验力。试样部分回弹，剩余深度比基准位置多 h。" },
    { indentation: 26, force: "回到 98.1 N", explanation: "示例中 h = 0.100 mm，每 0.002 mm 对应 1 个硬度单位，HRC = 100 − 50 = 50。" },
  ];

  for (const button of buttons) {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.step);
      const step = steps[index];
      for (const item of buttons) item.setAttribute("aria-pressed", String(item === button));
      indenter.style.transform = "translateY(" + (step.indentation - 8) + "px)";
      specimen.setAttribute("d", "M30 130H206L229 " + (130 + step.indentation) + "L252 130H452V214H30Z");
      depth.setAttribute("visibility", index >= 2 ? "visible" : "hidden");
      force.textContent = step.force;
      result.textContent = step.explanation;
    });
  }
}
