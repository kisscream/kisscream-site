"use strict";

const demo = document.querySelector(".crystal-demo");
if (demo) {
  const canvas = demo.querySelector("canvas");
  const context = canvas.getContext("2d");

  if (context) {
    const corners = [];
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (const z of [-1, 1]) corners.push([x, y, z]);
      }
    }
    const cubeEdges = [];
    for (const [index, corner] of corners.entries()) {
      for (const next of corners.slice(index + 1)) {
        if (corner.filter((value, axis) => value !== next[axis]).length === 1) {
          cubeEdges.push([corner, next]);
        }
      }
    }
    const faceCenters = [[-1,0,0], [1,0,0], [0,-1,0], [0,1,0], [0,0,-1], [0,0,1]];
    const hexagon = Array.from({ length: 6 }, (_, i) => [
      1.28 * Math.cos(i * Math.PI / 3), 0, 1.28 * Math.sin(i * Math.PI / 3)
    ]);
    const halfHeight = 1.28 * Math.sqrt(8 / 3) / 2;
    const hexTop = hexagon.map(([x, , z]) => [x, halfHeight, z]);
    const hexBottom = hexagon.map(([x, , z]) => [x, -halfHeight, z]);
    const middle = [0, 2, 4].map(i => [
      (hexagon[i][0] + hexagon[i + 1][0]) / 3,
      0,
      (hexagon[i][2] + hexagon[i + 1][2]) / 3,
    ]);
    const hexEdges = hexTop.flatMap((point, i) => {
      const next = (i + 1) % 6;
      return [[point, hexTop[next]], [hexBottom[i], hexBottom[next]], [point, hexBottom[i]]];
    });

    const models = {
      bcc: {
        title: "BCC · 体心立方",
        count: "8 个顶点 × 1/8 ＋ 1 个体心 ＝ 2 个",
        cue: "体对角线穿过两个角点和体心。配位数 8，致密度约 0.68。",
        outer: corners,
        inner: [[0, 0, 0]],
        edges: cubeEdges,
        guides: [[corners[0], corners[7]]],
      },
      fcc: {
        title: "FCC · 面心立方",
        count: "8 个顶点 × 1/8 ＋ 6 个面心 × 1/2 ＝ 4 个",
        cue: "面对角线穿过两个角点和面心。配位数 12，致密度约 0.74。",
        outer: corners,
        inner: faceCenters,
        edges: cubeEdges,
        guides: [[[-1, -1, 1], [1, 1, 1]]],
      },
      hcp: {
        title: "HCP · 密排六方",
        count: "12 个顶点 × 1/6 ＋ 2 个底面中心 × 1/2 ＋ 3 个内部原子 ＝ 6 个",
        cue: "上下两层原子对齐，中层的 3 个原子落在三角空隙上，形成 ABAB 堆叠。",
        outer: [...hexTop, ...hexBottom],
        inner: [[0, halfHeight, 0], [0, -halfHeight, 0], ...middle],
        edges: hexEdges,
        guides: [],
      },
    };

    const buttons = [...demo.querySelectorAll("[data-cell]")];
    const title = demo.querySelector("[data-title]");
    const count = demo.querySelector("[data-count]");
    const cue = demo.querySelector("[data-cue]");
    const style = getComputedStyle(demo);
    const colors = {
      edge: style.getPropertyValue("--border").trim(),
      corner: style.getPropertyValue("--atom").trim(),
      center: style.getPropertyValue("--accent").trim(),
      background: style.getPropertyValue("--background").trim(),
    };
    const initialYaw = -.58;
    const initialPitch = .36;
    let yaw = initialYaw;
    let pitch = initialPitch;
    let model = models.bcc;
    let drag = null;

    function draw() {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.round(width * ratio);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      const pixelHeight = Math.round(height * ratio);
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      const scale = Math.min(width, height) * .235;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);

      function project([x, y, z]) {
        const rotatedX = x * cy + z * sy;
        const rotatedZ = z * cy - x * sy;
        return {
          x: width / 2 + scale * rotatedX,
          y: height / 2 - scale * (y * cp - rotatedZ * sp),
          depth: y * sp + rotatedZ * cp,
        };
      }

      function lines(segments, color, widthPx, pattern = []) {
        context.beginPath();
        for (const [start, end] of segments) {
          const a = project(start), b = project(end);
          context.moveTo(a.x, a.y);
          context.lineTo(b.x, b.y);
        }
        context.strokeStyle = color;
        context.lineWidth = widthPx;
        context.setLineDash(pattern);
        context.stroke();
      }

      lines(model.edges, colors.edge, 2);
      lines(model.guides, colors.center, 1.5, [5, 5]);
      context.setLineDash([]);
      const points = [
        ...model.outer.map(point => ({ ...project(point), color: colors.corner })),
        ...model.inner.map(point => ({ ...project(point), color: colors.center })),
      ].sort((a, b) => a.depth - b.depth);

      for (const point of points) {
        const radius = scale * (.112 + .009 * point.depth);
        const shine = context.createRadialGradient(
          point.x - radius * .28, point.y - radius * .36, radius * .05,
          point.x, point.y, radius
        );
        shine.addColorStop(0, "#e8f1f4");
        shine.addColorStop(.34, point.color);
        shine.addColorStop(1, colors.background);
        context.beginPath();
        context.arc(point.x, point.y, radius, 0, 2 * Math.PI);
        context.fillStyle = shine;
        context.fill();
        context.lineWidth = 1;
        context.strokeStyle = point.color;
        context.stroke();
      }
    }

    function select(key) {
      model = models[key];
      for (const button of buttons) {
        button.setAttribute("aria-pressed", String(button.dataset.cell === key));
      }
      title.textContent = model.title;
      count.textContent = model.count;
      cue.textContent = model.cue;
      draw();
    }

    function rotate(dx, dy) {
      yaw += dx;
      pitch = Math.max(-1.45, Math.min(1.45, pitch + dy));
      draw();
    }

    for (const button of buttons) {
      button.addEventListener("click", () => select(button.dataset.cell));
    }
    demo.querySelector("[data-turn]").addEventListener("click", () => rotate(Math.PI / 6, 0));
    demo.querySelector("[data-reset]").addEventListener("click", () => {
      yaw = initialYaw;
      pitch = initialPitch;
      draw();
    });
    canvas.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener("pointermove", event => {
      if (!drag || drag.id !== event.pointerId) return;
      rotate((event.clientX - drag.x) * .012, (event.clientY - drag.y) * .012);
      drag.x = event.clientX;
      drag.y = event.clientY;
    });
    canvas.addEventListener("lostpointercapture", () => { drag = null; });
    canvas.addEventListener("keydown", event => {
      const steps = { ArrowLeft: [-.17, 0], ArrowRight: [.17, 0], ArrowUp: [0, -.17], ArrowDown: [0, .17] };
      if (!Object.hasOwn(steps, event.key)) return;
      event.preventDefault();
      rotate(...steps[event.key]);
    });

    demo.hidden = false;
    new ResizeObserver(draw).observe(canvas);
    select("bcc");
  }
}
