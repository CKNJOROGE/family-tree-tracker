(function initVineEngineV3() {
  "use strict";

  const scenes = new WeakMap();

  const QUALITY = {
    high: {
      trunkWidth: 2.4,
      branchWidth: 1.9,
      barkAlpha: 0.16,
      knotRadius: 1.2,
      glow: 0,
      leafDensity: 0.45,
      blossomDensity: 0,
      branchletDensity: 0,
      sway: 0,
      animate: false,
      atmosphere: false
    },
    ultra: {
      trunkWidth: 5.3,
      branchWidth: 3.8,
      barkAlpha: 0.4,
      knotRadius: 2.6,
      glow: 10,
      leafDensity: 0.95,
      blossomDensity: 0.24,
      branchletDensity: 0.58,
      sway: 1.8,
      animate: true,
      atmosphere: true
    },
    cinematic: {
      trunkWidth: 6.7,
      branchWidth: 4.5,
      barkAlpha: 0.5,
      knotRadius: 3.1,
      glow: 16,
      leafDensity: 1.9,
      blossomDensity: 0.62,
      branchletDensity: 1.25,
      sway: 3.2,
      animate: true,
      atmosphere: true,
      leafClusters: true
    }
  };

  function seeded(n) {
    const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453123;
    return x - Math.floor(x);
  }

  function rectInTree(treeEl, el) {
    const r = el.getBoundingClientRect();
    const t = treeEl.getBoundingClientRect();
    return {
      x: r.left - t.left,
      y: r.top - t.top,
      w: r.width,
      h: r.height
    };
  }

  function centerTop(treeEl, el) {
    const r = rectInTree(treeEl, el);
    return { x: r.x + r.w * 0.5, y: r.y };
  }

  function centerBottom(treeEl, el) {
    const r = rectInTree(treeEl, el);
    return { x: r.x + r.w * 0.5, y: r.y + r.h };
  }

  function getEdgeGraph(treeEl) {
    const parents = treeEl.querySelectorAll("li");
    const edges = [];
    let edgeSeed = 19;

    parents.forEach((parentLi) => {
      const childLis = Array.from(parentLi.querySelectorAll(":scope > ul > li"));
      if (!childLis.length) return;

      let parentAnchor = null;
      const bloodCard = parentLi.querySelector(":scope > .blood-node > .person-btn");
      const rootFamily = parentLi.querySelector(":scope > .root-family-node > .family-unit");
      if (bloodCard instanceof HTMLElement) parentAnchor = centerBottom(treeEl, bloodCard);
      else if (rootFamily instanceof HTMLElement) parentAnchor = centerBottom(treeEl, rootFamily);
      if (!parentAnchor) return;

      const children = childLis
        .map((li) => {
          const blood = li.querySelector(":scope > .blood-node > .person-btn");
          if (!(blood instanceof HTMLElement)) return null;
          return centerTop(treeEl, blood);
        })
        .filter(Boolean);
      if (!children.length) return;

      edges.push({
        parent: parentAnchor,
        children,
        seed: edgeSeed
      });
      edgeSeed += 23;
    });

    return edges;
  }

  function drawLeafShape(ctx, type, size) {
    if (type === 1) {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(size * 0.62, -size * 0.95, size * 0.72, size * 0.5, 0, size * 1.12);
      ctx.bezierCurveTo(-size * 0.68, size * 0.45, -size * 0.54, -size * 0.84, 0, 0);
      return;
    }
    if (type === 2) {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(size * 0.92, -size * 0.45, size * 0.9, size * 0.52, 0, size * 0.94);
      ctx.bezierCurveTo(-size * 0.72, size * 0.52, -size * 0.9, -size * 0.46, 0, 0);
      return;
    }
    if (type === 3) {
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(size * 0.72, -size * 0.4, size * 0.55, size * 0.92, 0, size * 1.04);
      ctx.bezierCurveTo(-size * 0.52, size * 0.6, -size * 0.72, -size * 0.3, 0, 0);
      return;
    }
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(size * 0.82, -size * 0.58, size * 0.82, size * 0.58, 0, size);
    ctx.bezierCurveTo(-size * 0.62, size * 0.52, -size * 0.62, -size * 0.52, 0, 0);
  }

  function drawLeaf(ctx, x, y, angle, size, opts) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    drawLeafShape(ctx, opts.type || 0, size);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, 0, 0, size);
    fill.addColorStop(0, opts.top || "#9ad384");
    fill.addColorStop(0.5, opts.mid || "#78bc68");
    fill.addColorStop(1, opts.bottom || "#4e8f44");
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = opts.stroke || "rgba(49, 103, 44, 0.85)";
    ctx.lineWidth = Math.max(0.7, size * 0.11);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, size * 0.82);
    ctx.strokeStyle = "rgba(236,255,225,0.6)";
    ctx.lineWidth = Math.max(0.4, size * 0.08);
    ctx.stroke();
    ctx.restore();
  }

  function drawBlossom(ctx, x, y, size) {
    ctx.save();
    ctx.translate(x, y);
    for (let i = 0; i < 6; i += 1) {
      ctx.rotate((Math.PI * 2) / 6);
      ctx.beginPath();
      ctx.ellipse(0, size * 0.72, size * 0.54, size, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(252, 233, 210, 0.85)";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
    ctx.fillStyle = "#e0b871";
    ctx.fill();
    ctx.restore();
  }

  function drawKnot(ctx, x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(50, 88, 41, 0.46)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - r * 0.22, y - r * 0.16, r * 0.46, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(173, 212, 146, 0.24)";
    ctx.fill();
    ctx.restore();
  }

  function createBarkPattern(detailLevel) {
    const size = detailLevel === "cinematic" ? 96 : 72;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    if (!g) return null;

    g.fillStyle = "rgba(70, 112, 58, 0.12)";
    g.fillRect(0, 0, size, size);

    for (let i = 0; i < size * 1.8; i += 1) {
      const x = Math.floor(seeded(i + 11) * size);
      const y = Math.floor(seeded(i + 41) * size);
      const len = 3 + Math.floor(seeded(i + 73) * 8);
      g.strokeStyle = `rgba(44,72,37,${0.15 + seeded(i + 95) * 0.2})`;
      g.lineWidth = 0.5 + seeded(i + 123) * 0.9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(Math.min(size, x + len), Math.min(size, y + (seeded(i + 151) - 0.5) * 6));
      g.stroke();
    }

    if (detailLevel === "cinematic") {
      for (let i = 0; i < size * 1.5; i += 1) {
        const x = Math.floor(seeded(i + 213) * size);
        const y = Math.floor(seeded(i + 244) * size);
        const r = 0.35 + seeded(i + 261) * 1.1;
        g.fillStyle = `rgba(184,226,151,${0.05 + seeded(i + 287) * 0.08})`;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
      }
    }

    return c;
  }

  function drawJunctionOcclusion(ctx, x, y, radius) {
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, "rgba(29,48,25,0.32)");
    grad.addColorStop(0.45, "rgba(29,48,25,0.18)");
    grad.addColorStop(1, "rgba(29,48,25,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function strokeLayeredVine(ctx, drawPath, width, barkAlpha, glow, seed, barkPattern, detailMode) {
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (glow > 0) {
      drawPath(ctx);
      ctx.strokeStyle = "rgba(105, 191, 94, 0.4)";
      ctx.lineWidth = width + glow;
      ctx.globalAlpha = 0.32;
      ctx.stroke();
    }

    // 3D extrusion shadow (casts vine thickness down-right).
    ctx.save();
    ctx.translate(1.05, 1.15);
    drawPath(ctx);
    ctx.strokeStyle = "rgba(23, 45, 21, 0.42)";
    ctx.lineWidth = width + 2.6;
    ctx.globalAlpha = 0.62;
    ctx.stroke();
    ctx.restore();

    drawPath(ctx);
    ctx.strokeStyle = "#2b5727";
    ctx.lineWidth = width + 1.8;
    ctx.globalAlpha = 0.56;
    ctx.stroke();

    drawPath(ctx);
    const grad = ctx.createLinearGradient(0, 0, 320 + seeded(seed) * 160, 0);
    grad.addColorStop(0, "#2f5d2c");
    grad.addColorStop(0.35, "#5a9650");
    grad.addColorStop(0.52, "#80c073");
    grad.addColorStop(0.72, "#5f9d56");
    grad.addColorStop(1, "#315f2d");
    ctx.strokeStyle = grad;
    ctx.lineWidth = width;
    ctx.globalAlpha = 1;
    ctx.stroke();

    if (barkPattern) {
      drawPath(ctx);
      const pattern = ctx.createPattern(barkPattern, "repeat");
      if (pattern) {
        ctx.strokeStyle = pattern;
        ctx.lineWidth = Math.max(1, width * 0.6);
        ctx.globalAlpha = detailMode === "cinematic" ? 0.46 : 0.3;
        ctx.stroke();
      }
    }

    // Cylindrical specular ridge for 3D look.
    drawPath(ctx);
    ctx.strokeStyle = "rgba(232, 252, 216, 0.35)";
    ctx.lineWidth = Math.max(0.8, width * 0.34);
    ctx.setLineDash([]);
    ctx.globalAlpha = 0.9;
    ctx.stroke();

    drawPath(ctx);
    ctx.strokeStyle = `rgba(216, 245, 191, ${barkAlpha})`;
    ctx.lineWidth = Math.max(0.9, width * 0.22);
    ctx.setLineDash([2.2, 4.1]);
    ctx.lineDashOffset = seeded(seed + 9) * 17;
    ctx.globalAlpha = 0.8;
    ctx.stroke();

    if (detailMode === "cinematic") {
      drawPath(ctx);
      ctx.strokeStyle = "rgba(186, 231, 151, 0.22)";
      ctx.lineWidth = Math.max(1, width * 0.44);
      ctx.setLineDash([1.0, 3.2]);
      ctx.lineDashOffset = seeded(seed + 33) * 18;
      ctx.globalAlpha = 0.7;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawAtmosphere(ctx, w, h) {
    const glowA = ctx.createRadialGradient(w * 0.18, h * 0.15, 10, w * 0.18, h * 0.15, h * 0.6);
    glowA.addColorStop(0, "rgba(132,190,118,0.16)");
    glowA.addColorStop(1, "rgba(132,190,118,0)");
    ctx.fillStyle = glowA;
    ctx.fillRect(0, 0, w, h);

    const glowB = ctx.createRadialGradient(w * 0.78, h * 0.22, 10, w * 0.78, h * 0.22, h * 0.52);
    glowB.addColorStop(0, "rgba(158,212,140,0.12)");
    glowB.addColorStop(1, "rgba(158,212,140,0)");
    ctx.fillStyle = glowB;
    ctx.fillRect(0, 0, w, h);

    const vignette = ctx.createRadialGradient(w * 0.5, h * 0.42, h * 0.15, w * 0.5, h * 0.42, h * 0.85);
    vignette.addColorStop(0, "rgba(220,247,200,0)");
    vignette.addColorStop(1, "rgba(22,46,20,0.14)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  }

  function leafPalette(seedVal) {
    const t = seeded(seedVal);
    if (t < 0.2) {
      return { top: "#c8e89f", mid: "#92cf74", bottom: "#629f52", stroke: "rgba(59,111,52,0.9)" };
    }
    if (t < 0.42) {
      return { top: "#b1dc8d", mid: "#7dc365", bottom: "#4f9441", stroke: "rgba(42,94,39,0.9)" };
    }
    if (t < 0.66) {
      return { top: "#bfe29a", mid: "#85c16d", bottom: "#5c984a", stroke: "rgba(50,99,43,0.9)" };
    }
    if (t < 0.84) {
      return { top: "#d1db94", mid: "#a1be66", bottom: "#768f48", stroke: "rgba(70,90,45,0.9)" };
    }
    return { top: "#e2d48e", mid: "#b7b660", bottom: "#8a8a45", stroke: "rgba(96,94,43,0.9)" };
  }

  function drawLeafCluster(ctx, baseX, baseY, baseAngle, baseSize, seedVal, denseFactor) {
    const count = 3 + Math.floor(seeded(seedVal + 3) * (3 + denseFactor));
    for (let i = 0; i < count; i += 1) {
      const offs = (seeded(seedVal + i * 7) - 0.5) * (5 + denseFactor * 1.8);
      const angle = baseAngle + (seeded(seedVal + i * 11) - 0.5) * 0.9;
      const size = baseSize * (1.1 + seeded(seedVal + i * 13) * 1.2);
      const type = Math.floor(seeded(seedVal + i * 17) * 4);
      const p = leafPalette(seedVal + i * 19);
      drawLeaf(
        ctx,
        baseX + offs * 0.6,
        baseY + offs * 0.36,
        angle,
        size,
        { ...p, type }
      );
    }
  }

  function drawOrganicBusPath(c, minX, maxX, busY, seed, wave) {
    const span = Math.max(1, maxX - minX);
    const y1 = busY + (seeded(seed + 1) - 0.5) * (6 + Math.abs(wave) * 1.2);
    const y2 = busY + (seeded(seed + 2) - 0.5) * (8 + Math.abs(wave) * 1.4);
    const y3 = busY + (seeded(seed + 3) - 0.5) * (6 + Math.abs(wave) * 1.2);
    const x1 = minX + span * 0.24;
    const x2 = minX + span * 0.53;
    const x3 = minX + span * 0.79;

    c.beginPath();
    c.moveTo(minX, busY);
    c.bezierCurveTo(minX + span * 0.1, y1, x1, y1, x1, y1);
    c.bezierCurveTo(x1 + span * 0.11, y2, x2, y2, x2, y2);
    c.bezierCurveTo(x2 + span * 0.12, y3, x3, y3, x3, y3);
    c.bezierCurveTo(x3 + span * 0.1, busY, maxX - span * 0.08, busY, maxX, busY);
  }

  function drawOrganicDropPath(c, targetX, busY, targetY, skew, seed, wave) {
    const midY = busY + (targetY - busY) * (0.5 + (seeded(seed + 4) - 0.5) * 0.08);
    const bendA = skew * (0.7 + seeded(seed + 5) * 0.5) + wave * 0.2;
    const bendB = skew * (-0.45 + seeded(seed + 6) * 0.42) - wave * 0.14;
    const jitter = (seeded(seed + 7) - 0.5) * 3.6;

    c.beginPath();
    c.moveTo(targetX, busY);
    c.bezierCurveTo(
      targetX + bendA,
      busY + 7 + jitter * 0.2,
      targetX + bendA * 0.85,
      midY - 8 + jitter * 0.35,
      targetX + bendA * 0.55,
      midY
    );
    c.bezierCurveTo(
      targetX + bendB * 0.75,
      midY + 8 + jitter * 0.2,
      targetX + bendB * 0.2,
      targetY - 10,
      targetX,
      targetY
    );
  }

  function renderFrame(scene, nowMs) {
    const { ctx, width, height, edges, q } = scene;
    const t = nowMs * 0.001;
    ctx.clearRect(0, 0, width, height);

    if (q.atmosphere) {
      drawAtmosphere(ctx, width, height);
    }

    edges.forEach((edge, edgeIndex) => {
      const p = edge.parent;
      const minX = Math.min(...edge.children.map((c) => c.x));
      const maxX = Math.max(...edge.children.map((c) => c.x));
      const minY = Math.min(...edge.children.map((c) => c.y));
      const wave = q.sway > 0 ? Math.sin(t * 1.65 + edge.seed * 0.12) * q.sway : 0;
      const busY = Math.max(p.y + 20, minY - 28);
      const sway = (seeded(edge.seed) - 0.5) * (7 + wave);

      strokeLayeredVine(
        ctx,
        (c) => {
          c.beginPath();
          c.moveTo(p.x, p.y);
          c.bezierCurveTo(
            p.x + sway * 0.46,
            p.y + 11,
            p.x - sway * 0.3,
            busY - 10,
            p.x,
            busY
          );
        },
        q.trunkWidth,
        q.barkAlpha,
        q.glow,
        edge.seed + 1,
        scene.barkPattern,
        scene.qualityKey
      );

      drawKnot(ctx, p.x + sway * 0.15, p.y + (busY - p.y) * 0.43, q.knotRadius);
      drawJunctionOcclusion(ctx, p.x, busY, q.knotRadius * 3.4);

      if (maxX > minX + 1) {
        strokeLayeredVine(
          ctx,
          (c) => {
            drawOrganicBusPath(c, minX, maxX, busY, edge.seed + 211, wave);
          },
          q.trunkWidth - 0.36,
          q.barkAlpha,
          q.glow * 0.78,
          edge.seed + 2,
          scene.barkPattern,
          scene.qualityKey
        );
      }

      if (q.leafClusters) {
        drawLeafCluster(ctx, p.x + 7, p.y + (busY - p.y) * 0.54, -0.45 + wave * 0.03, 7.4, edge.seed + 501, 2);
        drawLeafCluster(ctx, p.x - 7, p.y + (busY - p.y) * 0.62, 0.58 - wave * 0.03, 6.8, edge.seed + 521, 2);
      } else {
        const pA = leafPalette(edge.seed + 511);
        const pB = leafPalette(edge.seed + 517);
        drawLeaf(ctx, p.x + 7, p.y + (busY - p.y) * 0.54, -0.45 + wave * 0.03, 5.8, { ...pA, type: 0 });
        drawLeaf(ctx, p.x - 7, p.y + (busY - p.y) * 0.62, 0.58 - wave * 0.03, 5.4, { ...pB, type: 1 });
      }

      edge.children.forEach((target, idx) => {
        const s = edge.seed + idx * 17;
        const skew = (idx % 2 === 0 ? 1 : -1) * (2.2 + seeded(s + 4) * 4.6);
        strokeLayeredVine(
          ctx,
          (c) => {
            drawOrganicDropPath(c, target.x, busY, target.y, skew, s + 301, wave);
          },
          q.branchWidth,
          q.barkAlpha,
          q.glow * 0.55,
          s + 7,
          scene.barkPattern,
          scene.qualityKey
        );
        drawJunctionOcclusion(ctx, target.x, busY, q.knotRadius * 2.1);

        if (seeded(s + 13) < q.leafDensity) {
          const ratio = 0.32 + seeded(s + 21) * 0.3;
          const lx = target.x + (idx % 2 === 0 ? 5.4 : -5.4);
          const ly = busY + (target.y - busY) * ratio;
          if (q.leafClusters) {
            drawLeafCluster(
              ctx,
              lx,
              ly,
              idx % 2 === 0 ? 0.75 : -0.75,
              q === QUALITY.cinematic ? 7.2 : 5.3,
              s + 611,
              q === QUALITY.cinematic ? 3 : 1
            );
          } else {
            const pLeaf = leafPalette(s + 633);
            const leafType = Math.floor(seeded(s + 647) * 4);
            drawLeaf(ctx, lx, ly, idx % 2 === 0 ? 0.75 : -0.75, q === QUALITY.cinematic ? 7.1 : 5.5, { ...pLeaf, type: leafType });
          }
        }

        if (q.blossomDensity > 0 && seeded(s + 43) < q.blossomDensity) {
          const ratio = 0.38 + seeded(s + 51) * 0.26;
          const bx = target.x + (idx % 2 === 0 ? 9.1 : -9.1);
          const by = busY + (target.y - busY) * ratio;
          drawBlossom(ctx, bx, by, q === QUALITY.cinematic ? 4.2 : 3.4);
        }

        if (q.branchletDensity > 0 && seeded(s + 81) < q.branchletDensity) {
          const ratio = 0.54 + seeded(s + 92) * 0.2;
          const baseX = target.x + skew * 0.34;
          const baseY = busY + (target.y - busY) * ratio;
          const dir = idx % 2 === 0 ? 1 : -1;
          strokeLayeredVine(
            ctx,
            (c) => {
              c.beginPath();
              c.moveTo(baseX, baseY);
              c.bezierCurveTo(
                baseX + dir * 12,
                baseY + 4,
                baseX + dir * 17,
                baseY + 15,
                baseX + dir * 21,
                baseY + 24
              );
            },
            q.branchWidth * 0.5,
            q.barkAlpha * 0.92,
            q.glow * 0.35,
            s + 101,
            scene.barkPattern,
            scene.qualityKey
          );
          if (q.leafClusters) {
            drawLeafCluster(ctx, baseX + dir * 21, baseY + 24, dir > 0 ? 1.08 : -1.08, 6.1, s + 701, 2);
          } else {
            const pBranch = leafPalette(s + 719);
            drawLeaf(ctx, baseX + dir * 21, baseY + 24, dir > 0 ? 1.08 : -1.08, 6.2, { ...pBranch, type: 2 });
          }
          if (q === QUALITY.cinematic && seeded(s + 111) > 0.54) {
            drawBlossom(ctx, baseX + dir * 24, baseY + 20, 3.2);
          }
        }
      });

      if (q === QUALITY.cinematic && edgeIndex % 2 === 0) {
        const dustX = p.x + sway * 0.25;
        const dustY = busY - 8;
        ctx.save();
        ctx.fillStyle = "rgba(196, 233, 165, 0.22)";
        ctx.beginPath();
        ctx.arc(dustX, dustY, 2.2 + seeded(edge.seed + 141) * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    });
  }

  function makeCanvas(treeEl) {
    const width = Math.max(1, Math.ceil(treeEl.scrollWidth));
    const height = Math.max(1, Math.ceil(treeEl.scrollHeight));
    const dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const canvas = document.createElement("canvas");
    canvas.className = "vine-canvas";
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    treeEl.prepend(canvas);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(dpr, dpr);
    ctx.imageSmoothingEnabled = true;
    return { canvas, ctx, width, height };
  }

  function stopScene(treeEl) {
    const old = scenes.get(treeEl);
    if (old && old.rafId) {
      cancelAnimationFrame(old.rafId);
    }
    const existingCanvas = treeEl.querySelector("canvas.vine-canvas");
    if (existingCanvas) existingCanvas.remove();
  }

  function render(treeEl, options) {
    stopScene(treeEl);
    if (!treeEl.firstElementChild) return;

    const qualityKey = (options && options.quality) || "high";
    const q = QUALITY[qualityKey] || QUALITY.high;
    const init = makeCanvas(treeEl);
    if (!init) return;

    const scene = {
      treeEl,
      canvas: init.canvas,
      ctx: init.ctx,
      width: init.width,
      height: init.height,
      edges: getEdgeGraph(treeEl),
      q,
      qualityKey,
      barkPattern: createBarkPattern(qualityKey),
      rafId: 0
    };
    scenes.set(treeEl, scene);

    if (!q.animate) {
      renderFrame(scene, 0);
      return;
    }

    const tick = (ts) => {
      const current = scenes.get(treeEl);
      if (!current || current !== scene) return;
      renderFrame(scene, ts);
      scene.rafId = requestAnimationFrame(tick);
    };
    scene.rafId = requestAnimationFrame(tick);
  }

  window.VineEngine = {
    render,
    stop: stopScene
  };
})();
