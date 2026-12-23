/* ============================================================================
 * 八面体法线压缩（Octahedral Normal Encoding）交互演示组件
 * 配合 Hugo {{< demo id="step|probe|quant" >}} 短代码自动挂载
 * 支持 PaperMod 亮/暗主题同步 + ResizeObserver（兼容 ## 折叠与宽度滑块）
 * ==========================================================================*/
(() => {
  'use strict';

  /* --------------------------------------------------------------------------
   * 1. 共享数学核心与 PaperMod 主题色板
   * ------------------------------------------------------------------------*/
  const OctMath = (() => {
    function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

    function getPalette() {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      return {
        dark,
        bg:         dark ? '#161719' : '#fafafa',
        bgRGB:      dark ? [22, 23, 25] : [250, 250, 250],
        primary:    dark ? '#dadadb' : '#1e1e1e',
        secondary:  dark ? '#9b9c9d' : '#6c6c6c',
        divider:    dark ? '#2d2e33' : '#e5e5e5',
        sphereRing: dark ? 'rgba(218,218,219,0.14)' : 'rgba(30,30,30,0.14)',
        eqRing:     dark ? 'rgba(96,165,250,0.35)'  : 'rgba(37,99,235,0.28)',
        vec:        dark ? '#60a5fa' : '#2563eb',
        pos:        dark ? '#34d399' : '#0f766e',
        fold:       dark ? '#f59e0b' : '#b45309',
        err:        dark ? '#fb7185' : '#be123c',
        foldFill:   dark ? 'rgba(245,158,11,0.10)'  : 'rgba(180,83,9,0.08)',
        upperFill:  dark ? 'rgba(96,165,250,0.12)'  : 'rgba(37,99,235,0.08)',
        labelBg:    dark ? 'rgba(29,30,32,0.92)'    : 'rgba(255,255,255,0.94)',
        splitLine:  dark ? '#dadadb' : '#1e1e1e'
      };
    }

    function normalize3(x, y, z) {
      const len = Math.hypot(x, y, z);
      if (len < 1e-8) return [0, 0, 1];
      return [x / len, y / len, z / len];
    }

    function signNotZero(v) { return v >= 0 ? 1 : -1; }

    function projectL1(n) {
      const s = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]);
      if (s < 1e-8) return [0, 0, 1];
      return [n[0] / s, n[1] / s, n[2] / s];
    }

    function encodeOct(n) {
      const p = projectL1(n);
      let u = p[0], v = p[1];
      if (p[2] < 0) {
        const nu = (1 - Math.abs(v)) * signNotZero(u);
        const nv = (1 - Math.abs(u)) * signNotZero(v);
        u = nu; v = nv;
      }
      return [u, v];
    }

    function decodeOct(u, v) {
      let x = u, y = v;
      const z = 1 - Math.abs(x) - Math.abs(y);
      const t = clamp(-z, 0, 1);
      x += (x >= 0 ? -t : t);
      y += (y >= 0 ? -t : t);
      return normalize3(x, y, z);
    }

    function encodeSphere(n) {
      const theta = Math.atan2(n[1], n[0]);
      const phi = Math.acos(clamp(n[2], -1, 1));
      return [theta / Math.PI, (phi / Math.PI) * 2 - 1];
    }

    function decodeSphere(u, v) {
      const theta = u * Math.PI;
      const phi = (v * 0.5 + 0.5) * Math.PI;
      const sp = Math.sin(phi);
      return normalize3(sp * Math.cos(theta), sp * Math.sin(theta), Math.cos(phi));
    }

    function quantizeOct(n, bits, precise) {
      const maxQ = (1 << bits) - 1;
      const oct = encodeOct(n);
      const rgX = (oct[0] * 0.5 + 0.5) * maxQ;
      const rgY = (oct[1] * 0.5 + 0.5) * maxQ;

      if (!precise) {
        const qx = clamp(Math.round(rgX), 0, maxQ);
        const qy = clamp(Math.round(rgY), 0, maxQ);
        return decodeOct((qx / maxQ) * 2 - 1, (qy / maxQ) * 2 - 1);
      }

      const bx = clamp(Math.floor(rgX), 0, maxQ - 1);
      const by = clamp(Math.floor(rgY), 0, maxQ - 1);
      let bestDot = -2;
      let bestN = [0, 0, 1];
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const qx = bx + dx;
          const qy = by + dy;
          const cand = decodeOct((qx / maxQ) * 2 - 1, (qy / maxQ) * 2 - 1);
          const d = cand[0] * n[0] + cand[1] * n[1] + cand[2] * n[2];
          if (d > bestDot) { bestDot = d; bestN = cand; }
        }
      }
      return bestN;
    }

    function quantizeSphere(n, bits) {
      const maxQ = (1 << bits) - 1;
      const sp = encodeSphere(n);
      const qx = clamp(Math.round((sp[0] * 0.5 + 0.5) * maxQ), 0, maxQ);
      const qy = clamp(Math.round((sp[1] * 0.5 + 0.5) * maxQ), 0, maxQ);
      return decodeSphere((qx / maxQ) * 2 - 1, (qy / maxQ) * 2 - 1);
    }

    function angleErrorDeg(a, b) {
      const d = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1);
      return Math.acos(d) * (180 / Math.PI);
    }

    function azElToVec(azDeg, elDeg) {
      const az = azDeg * Math.PI / 180;
      const el = elDeg * Math.PI / 180;
      const ce = Math.cos(el);
      return normalize3(ce * Math.cos(az), ce * Math.sin(az), Math.sin(el));
    }

    function vecToAzEl(n) {
      const az = Math.atan2(n[1], n[0]) * 180 / Math.PI;
      const el = Math.asin(clamp(n[2], -1, 1)) * 180 / Math.PI;
      return [az, el];
    }

    function project3D(p, yaw, pitch, cx, cy, scale) {
      const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const x1 = p[0] * cyaw - p[1] * syaw;
      const y1 = p[0] * syaw + p[1] * cyaw;
      const z1 = p[2];
      const y2 = y1 * cp - z1 * sp;
      const z2 = y1 * sp + z1 * cp;
      return { sx: cx + x1 * scale, sy: cy - z2 * scale, depth: y2 };
    }

    function setupCanvas(canvas) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return null;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { ctx, w, h, dpr };
    }

    function drawAdaptiveLabel(ctx, w, h, x, y, text, color) {
      const pal = getPalette();
      ctx.save();
      ctx.font = '600 11.5px "JetBrains Mono", Consolas, monospace';
      const padX = 7;
      const tw = ctx.measureText(text).width;
      const bw = tw + padX * 2;
      const bh = 21;
      let bx = x + 12;
      let by = y - bh - 8;
      if (bx + bw > w - 8) bx = x - bw - 12;
      if (by < 8) by = y + 12;
      bx = clamp(bx, 8, w - bw - 8);
      by = clamp(by, 8, h - bh - 8);

      ctx.fillStyle = pal.labelBg;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + padX, by + bh / 2);
      ctx.restore();
    }

    function draw3DSceneBase(ctx, cx, cy, scale, yaw, pitch) {
      const pal = getPalette();
      ctx.save();
      ctx.strokeStyle = pal.sphereRing;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, scale, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const pt = project3D([Math.cos(a), Math.sin(a), 0], yaw, pitch, cx, cy, scale);
        if (i === 0) ctx.moveTo(pt.sx, pt.sy); else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.strokeStyle = pal.eqRing;
      ctx.stroke();

      const V = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      const P = V.map(v => project3D(v, yaw, pitch, cx, cy, scale));
      const strokeEdges = (edges, color, dash) => {
        ctx.strokeStyle = color;
        ctx.setLineDash(dash || []);
        ctx.lineWidth = 1.35;
        for (const [a, b] of edges) {
          ctx.beginPath(); ctx.moveTo(P[a].sx, P[a].sy); ctx.lineTo(P[b].sx, P[b].sy); ctx.stroke();
        }
      };
      strokeEdges([[5,0],[5,1],[5,2],[5,3]], pal.fold, [4, 3]);
      strokeEdges([[0,2],[2,1],[1,3],[3,0]], pal.vec,  []);
      strokeEdges([[4,0],[4,1],[4,2],[4,3]], pal.vec,  []);
      ctx.setLineDash([]);

      const axisLabels = [
        { p: [1.16, 0, 0], t: '+X', c: pal.err },
        { p: [0, 1.16, 0], t: '+Y', c: pal.pos },
        { p: [0, 0, 1.16], t: '+Z', c: pal.vec },
        { p: [0, 0, -1.16], t: '-Z', c: pal.fold }
      ];
      ctx.font = '600 11px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const ax of axisLabels) {
        const pt = project3D(ax.p, yaw, pitch, cx, cy, scale);
        ctx.fillStyle = ax.c;
        ctx.fillText(ax.t, pt.sx, pt.sy);
      }
      ctx.restore();
    }

    return {
      clamp, getPalette, normalize3, signNotZero, projectL1, encodeOct, decodeOct,
      encodeSphere, decodeSphere, quantizeOct, quantizeSphere,
      angleErrorDeg, azElToVec, vecToAzEl, project3D, setupCanvas,
      drawAdaptiveLabel, draw3DSceneBase
    };
  })();

  /* 全局重绘注册表（响应暗色主题切换） */
  const redrawHandlers = [];
  function registerRedraw(el, fn) {
    redrawHandlers.push(fn);
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => fn()).observe(el);
    }
    window.addEventListener('resize', fn);
  }
  new MutationObserver(() => redrawHandlers.forEach(fn => fn()))
    .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  /* --------------------------------------------------------------------------
   * 2. DEMO 1: STEP-BY-STEP ENCODING WALKTHROUGH
   * ------------------------------------------------------------------------*/
  function mountStepDemo(root) {
    const title = root.dataset.demoTitle || '演示 1：5 步编码管线（3D 空间 ↔ 2D 八面体平面）';
    root.innerHTML = `
      <div class="idemo-shell">
        <div class="idemo-toolbar">
          <div class="idemo-title">${title}</div>
          <div class="idemo-btns">
            <button class="idemo-btn" data-act="play" type="button">▶ 自动播放</button>
            <button class="idemo-btn" data-act="prev" type="button">← 上一步</button>
            <button class="idemo-btn" data-act="next" type="button">下一步 →</button>
            <span class="idemo-sep">|</span>
            <button class="idemo-btn active" data-preset="lower" type="button">下半球 (折叠)</button>
            <button class="idemo-btn" data-preset="upper" type="button">上半球 (直落)</button>
            <button class="idemo-btn" data-preset="equator" type="button">赤道 (z=0)</button>
          </div>
        </div>
        <div class="idemo-stage">
          <canvas class="idemo-canvas" style="height: 360px;"></canvas>
        </div>
        <div class="idemo-step-bar">
          <span class="idemo-pill" data-role="badge">STEP 1 / 5</span>
          <span data-role="desc"></span>
        </div>
        <div class="idemo-readout">
          <div class="idemo-ro-cell"><div class="idemo-ro-key">输入法线 n (L2=1)</div><div class="idemo-ro-val" data-ro="n">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">L1 投影 p = n / Σ|n|</div><div class="idemo-ro-val" data-ro="p">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">折叠后 Oct [-1, 1]</div><div class="idemo-ro-val" data-ro="oct">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">写入 G-Buffer RG [0, 1]</div><div class="idemo-ro-val" data-ro="rg">-</div></div>
        </div>
        <div class="idemo-legend">
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#2563eb"></span>输入法线 n & 上半球菱形 (z≥0)</span>
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#0f766e"></span>L1 投影点 p（八面体表面）</span>
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#b45309"></span>下半球折叠区 (z&lt;0) 与翻折轨迹</span>
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#be123c"></span>最终落点 / -Z 四角顶点</span>
        </div>
      </div>`;

    const canvas = root.querySelector('canvas');
    const playBtn = root.querySelector('[data-act="play"]');
    const badgeEl = root.querySelector('[data-role="badge"]');
    const descEl  = root.querySelector('[data-role="desc"]');

    const PRESETS = {
      lower:   OctMath.normalize3(0.62, -0.52, -0.58),
      upper:   OctMath.normalize3(0.55,  0.48,  0.68),
      equator: OctMath.normalize3(0.75,  0.66,  0.00)
    };
    const STEPS = [
      { badge: 'STEP 1 / 5', desc: (n) => `输入 3D 单位法线 n = (${n[0].toFixed(2)}, ${n[1].toFixed(2)}, ${n[2].toFixed(2)})，位于单位球面上。` },
      { badge: 'STEP 2 / 5', desc: (n, p) => `沿原点射线做 L1 归一化：p = (${p[0].toFixed(2)}, ${p[1].toFixed(2)}, ${p[2].toFixed(2)})，精确落在正八面体表面。` },
      { badge: 'STEP 3 / 5', desc: (n, p) => `垂直拍扁到 XY 平面得到 (${p[0].toFixed(2)}, ${p[1].toFixed(2)})。` + (n[2] < 0 ? '因为 z < 0，留在菱形里会与上半球重叠！' : '因为 z ≥ 0，已在最终位置。') },
      { badge: 'STEP 4 / 5', desc: (n, p, oct) => n[2] < 0 ? `执行下半球对角折叠：沿菱形斜边向外镜像翻转到角落 oct = (${oct[0].toFixed(2)}, ${oct[1].toFixed(2)})。` : `上半球无需折叠，保持 oct = (${oct[0].toFixed(2)}, ${oct[1].toFixed(2)})。` },
      { badge: 'STEP 5 / 5', desc: (n, p, oct, rg) => `映射到 [0, 1]²：rg = (${rg[0].toFixed(3)}, ${rg[1].toFixed(3)})，直接写入 G-Buffer 的 R、G 通道。` }
    ];

    let preset = 'lower', stepIdx = 0, timerId = null;

    function updateText() {
      const n = PRESETS[preset], p = OctMath.projectL1(n), oct = OctMath.encodeOct(n);
      const rg = [oct[0] * 0.5 + 0.5, oct[1] * 0.5 + 0.5];
      const s = STEPS[Math.min(Math.max(stepIdx, 0), STEPS.length - 1)];
      badgeEl.textContent = s.badge;
      descEl.textContent = s.desc(n, p, oct, rg);
      root.querySelector('[data-ro="n"]').textContent   = `(${n[0].toFixed(2)}, ${n[1].toFixed(2)}, ${n[2].toFixed(2)})`;
      root.querySelector('[data-ro="p"]').textContent   = `(${p[0].toFixed(2)}, ${p[1].toFixed(2)}, ${p[2].toFixed(2)})`;
      root.querySelector('[data-ro="oct"]').textContent = `(${oct[0].toFixed(2)}, ${oct[1].toFixed(2)})`;
      const r8 = Math.round(rg[0] * 255), g8 = Math.round(rg[1] * 255);
      root.querySelector('[data-ro="rg"]').innerHTML = `<span class="idemo-chip" style="background:rgb(${r8},${g8},0)"></span>(${rg[0].toFixed(3)}, ${rg[1].toFixed(3)})`;
    }

    function draw() {
      updateText();
      const setup = OctMath.setupCanvas(canvas);
      if (!setup) return;
      const { ctx, w, h } = setup;
      const pal = OctMath.getPalette();
      ctx.clearRect(0, 0, w, h);

      const n = PRESETS[preset], p = OctMath.projectL1(n), oct = OctMath.encodeOct(n);
      const rg = [oct[0] * 0.5 + 0.5, oct[1] * 0.5 + 0.5];

      const splitX = w * 0.48, cx3 = splitX * 0.5, cy3 = h * 0.53;
      const scale3 = Math.min(splitX * 0.34, h * 0.36);
      const yaw = 0.62, pitch = 0.42;

      ctx.strokeStyle = pal.divider;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(splitX, 14); ctx.lineTo(splitX, h - 14); ctx.stroke();

      ctx.font = '600 12px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = pal.secondary;
      ctx.textAlign = 'left';
      ctx.fillText('3D 单位球 & 正八面体', 14, 22);
      ctx.fillText('2D 八面体平面 [-1, 1]² → RG', splitX + 16, 22);

      OctMath.draw3DSceneBase(ctx, cx3, cy3, scale3, yaw, pitch);

      const o3 = OctMath.project3D([0, 0, 0], yaw, pitch, cx3, cy3, scale3);
      const n3 = OctMath.project3D(n, yaw, pitch, cx3, cy3, scale3);
      const p3 = OctMath.project3D(p, yaw, pitch, cx3, cy3, scale3);

      ctx.strokeStyle = pal.vec; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(o3.sx, o3.sy); ctx.lineTo(n3.sx, n3.sy); ctx.stroke();
      ctx.fillStyle = pal.vec;
      ctx.beginPath(); ctx.arc(n3.sx, n3.sy, 5.5, 0, Math.PI * 2); ctx.fill();

      if (stepIdx >= 1) {
        ctx.fillStyle = pal.pos;
        ctx.beginPath(); ctx.arc(p3.sx, p3.sy, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = pal.bg; ctx.lineWidth = 1.5; ctx.stroke();
      }
      if (stepIdx >= 2) {
        const pxy3 = OctMath.project3D([p[0], p[1], 0], yaw, pitch, cx3, cy3, scale3);
        ctx.strokeStyle = pal.pos; ctx.setLineDash([3, 3]); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(p3.sx, p3.sy); ctx.lineTo(pxy3.sx, pxy3.sy); ctx.stroke();
        ctx.setLineDash([]);
      }

      const sqSize = Math.min((w - splitX) - 64, h - 76);
      const sqX = splitX + ((w - splitX) - sqSize) * 0.5;
      const sqY = (h - sqSize) * 0.5 + 10;
      const uv2d = (u, v) => [sqX + (u * 0.5 + 0.5) * sqSize, sqY + (1 - (v * 0.5 + 0.5)) * sqSize];

      ctx.fillStyle = pal.foldFill; ctx.fillRect(sqX, sqY, sqSize, sqSize);
      ctx.strokeStyle = pal.secondary; ctx.lineWidth = 1.3; ctx.strokeRect(sqX, sqY, sqSize, sqSize);

      const dT = uv2d(0,1), dR = uv2d(1,0), dB = uv2d(0,-1), dL = uv2d(-1,0);
      ctx.fillStyle = pal.upperFill;
      ctx.beginPath(); ctx.moveTo(dT[0], dT[1]); ctx.lineTo(dR[0], dR[1]); ctx.lineTo(dB[0], dB[1]); ctx.lineTo(dL[0], dL[1]); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = pal.vec; ctx.lineWidth = 1.8; ctx.stroke();

      ctx.strokeStyle = pal.sphereRing; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(dL[0], dL[1]); ctx.lineTo(dR[0], dR[1]); ctx.moveTo(dT[0], dT[1]); ctx.lineTo(dB[0], dB[1]); ctx.stroke();

      ctx.fillStyle = pal.err;
      for (const [cu, cv] of [[1,1],[-1,1],[-1,-1],[1,-1]]) {
        const [cx2, cy2] = uv2d(cu, cv);
        ctx.beginPath(); ctx.arc(cx2, cy2, 3, 0, Math.PI * 2); ctx.fill();
      }

      const ptFlat = uv2d(p[0], p[1]), ptFold = uv2d(oct[0], oct[1]);
      if (stepIdx >= 2) {
        ctx.fillStyle = pal.pos;
        ctx.beginPath(); ctx.arc(ptFlat[0], ptFlat[1], 5.5, 0, Math.PI * 2); ctx.fill();
      }
      if (stepIdx >= 3) {
        if (n[2] < 0) {
          const sx = OctMath.signNotZero(p[0]), sy = OctMath.signNotZero(p[1]);
          const eA = uv2d(sx, 0), eB = uv2d(0, sy);
          ctx.strokeStyle = pal.fold; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(eA[0], eA[1]); ctx.lineTo(eB[0], eB[1]); ctx.stroke();
          ctx.setLineDash([5, 4]); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ptFlat[0], ptFlat[1]); ctx.lineTo(ptFold[0], ptFold[1]); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = pal.err;
        ctx.beginPath(); ctx.arc(ptFold[0], ptFold[1], 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = pal.bg; ctx.lineWidth = 1.6; ctx.stroke();
      }
      if (stepIdx === 4) {
        ctx.fillStyle = `rgb(${Math.round(rg[0]*255)},${Math.round(rg[1]*255)},0)`;
        ctx.strokeStyle = pal.primary; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ptFold[0], ptFold[1], 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }

      if (stepIdx === 0) OctMath.drawAdaptiveLabel(ctx, w, h, n3.sx, n3.sy, `n (${n[0].toFixed(2)}, ${n[1].toFixed(2)}, ${n[2].toFixed(2)})`, pal.vec);
      else if (stepIdx === 1) OctMath.drawAdaptiveLabel(ctx, w, h, p3.sx, p3.sy, 'L1 投影 p', pal.pos);
      else if (stepIdx === 2) OctMath.drawAdaptiveLabel(ctx, w, h, ptFlat[0], ptFlat[1], `平面 (${p[0].toFixed(2)}, ${p[1].toFixed(2)})`, pal.pos);
      else if (stepIdx === 3) OctMath.drawAdaptiveLabel(ctx, w, h, ptFold[0], ptFold[1], n[2] < 0 ? `折叠 → (${oct[0].toFixed(2)}, ${oct[1].toFixed(2)})` : `保留 (${oct[0].toFixed(2)}, ${oct[1].toFixed(2)})`, pal.err);
      else OctMath.drawAdaptiveLabel(ctx, w, h, ptFold[0], ptFold[1], `RG (${rg[0].toFixed(2)}, ${rg[1].toFixed(2)})`, pal.fold);
    }

    const stopPlay = () => {
      if (timerId !== null) { clearInterval(timerId); timerId = null; playBtn.textContent = '▶ 自动播放'; playBtn.classList.remove('active'); }
    };
    playBtn.addEventListener('click', () => {
      if (timerId !== null) stopPlay();
      else {
        playBtn.textContent = '⏸ 暂停播放'; playBtn.classList.add('active');
        timerId = setInterval(() => { stepIdx = (stepIdx + 1) % STEPS.length; draw(); }, 1300);
      }
    });
    root.querySelector('[data-act="prev"]').addEventListener('click', () => { stopPlay(); stepIdx = (stepIdx - 1 + STEPS.length) % STEPS.length; draw(); });
    root.querySelector('[data-act="next"]').addEventListener('click', () => { stopPlay(); stepIdx = (stepIdx + 1) % STEPS.length; draw(); });
    root.querySelectorAll('[data-preset]').forEach(btn => btn.addEventListener('click', () => {
      root.querySelectorAll('[data-preset]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      preset = btn.dataset.preset;
      stepIdx = 0;
      draw();
    }));

    registerRedraw(canvas, draw);
    draw();
  }

  /* --------------------------------------------------------------------------
   * 3. DEMO 2: BI-DIRECTIONAL 3D <-> G-BUFFER RG PROBE
   * ------------------------------------------------------------------------*/
  function mountProbeDemo(root) {
    const title = root.dataset.demoTitle || '演示 2：3D 单位球与八面体 ↔ G-Buffer RG 纹理双向联动';
    root.innerHTML = `
      <div class="idemo-shell">
        <div class="idemo-toolbar">
          <div class="idemo-title">${title}</div>
          <div class="idemo-btns">
            <button class="idemo-btn" data-vec="0,0,1" type="button">+Z 北极</button>
            <button class="idemo-btn" data-vec="0,0,-1" type="button">-Z 南极</button>
            <button class="idemo-btn" data-vec="0.58,0.58,0.58" type="button">上半球</button>
            <button class="idemo-btn" data-vec="0.62,-0.55,-0.56" type="button">下半球</button>
            <button class="idemo-btn" data-vec="0.707,0.707,0" type="button">赤道</button>
            <button class="idemo-btn active" data-act="grid" type="button">经纬网格：开</button>
          </div>
        </div>
        <div class="idemo-stage">
          <div class="idemo-split">
            <div>
              <div class="idemo-box-head"><span>3D 视图（拖动旋转视角）</span><span data-role="hemi"></span></div>
              <canvas class="idemo-canvas" data-canvas="3d" style="height: 340px; cursor: grab;"></canvas>
            </div>
            <div>
              <div class="idemo-box-head"><span>G-Buffer RG 平面（点击 / 拖动选点）</span><span>RG ∈ [0, 1]²</span></div>
              <canvas class="idemo-canvas" data-canvas="2d" style="height: 340px; cursor: crosshair;"></canvas>
            </div>
          </div>
        </div>
        <div class="idemo-controls">
          <div class="idemo-ctrl">
            <label>方位角 Azimuth <span class="idemo-val" data-val="az">45°</span></label>
            <input type="range" data-sl="az" min="-180" max="180" step="1" value="45">
          </div>
          <div class="idemo-ctrl">
            <label>俯仰角 Elevation (-90°=-Z, +90°=+Z) <span class="idemo-val" data-val="el">-30°</span></label>
            <input type="range" data-sl="el" min="-90" max="90" step="1" value="-30">
          </div>
          <div class="idemo-ctrl">
            <label>2D 底图着色 <span class="idemo-val" data-val="bg">解码法线 RGB</span></label>
            <div class="idemo-btns" style="margin-top:2px">
              <button class="idemo-btn active" data-bg="normal" type="button">解码法线 RGB</button>
              <button class="idemo-btn" data-bg="rg" type="button">原始 RG 通道</button>
            </div>
          </div>
        </div>
        <div class="idemo-readout">
          <div class="idemo-ro-cell"><div class="idemo-ro-key">单位法线 n</div><div class="idemo-ro-val" data-ro="n">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">Oct [-1, 1]</div><div class="idemo-ro-val" data-ro="oct">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">G-Buffer RG</div><div class="idemo-ro-val" data-ro="rg">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">R8G8_UNORM</div><div class="idemo-ro-val" data-ro="u8">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">反解校验</div><div class="idemo-ro-val" data-ro="dec">-</div></div>
        </div>
      </div>`;

    const c3d = root.querySelector('[data-canvas="3d"]');
    const c2d = root.querySelector('[data-canvas="2d"]');
    const azSl = root.querySelector('[data-sl="az"]');
    const elSl = root.querySelector('[data-sl="el"]');
    const gridBtn = root.querySelector('[data-act="grid"]');

    let curN = OctMath.azElToVec(45, -30), camYaw = 0.65, camPitch = 0.42, showGrid = true, bgMode = 'normal';
    const bgCache = { mode: null, canvas: document.createElement('canvas') };

    function ensureBg(size) {
      const s = Math.max(128, Math.min(256, Math.round(size)));
      if (bgCache.mode === bgMode && bgCache.canvas.width === s) return bgCache.canvas;
      bgCache.mode = bgMode; bgCache.canvas.width = s; bgCache.canvas.height = s;
      const g = bgCache.canvas.getContext('2d'), img = g.createImageData(s, s), d = img.data;
      for (let py = 0; py < s; py++) {
        const v = 1 - (py / (s - 1)) * 2;
        for (let px = 0; px < s; px++) {
          const u = (px / (s - 1)) * 2 - 1, idx = (py * s + px) * 4;
          if (bgMode === 'normal') {
            const n = OctMath.decodeOct(u, v);
            d[idx] = Math.round((n[0]*0.5+0.5)*220); d[idx+1] = Math.round((n[1]*0.5+0.5)*220); d[idx+2] = Math.round((n[2]*0.5+0.5)*220);
          } else {
            d[idx] = Math.round((u*0.5+0.5)*235); d[idx+1] = Math.round((v*0.5+0.5)*235); d[idx+2] = 20;
          }
          d[idx+3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      return bgCache.canvas;
    }

    const sqRect = (w, h) => { const pad = 24, size = Math.min(w - pad * 2, h - pad * 2); return { x: (w - size) * 0.5, y: (h - size) * 0.5, size }; };

    function updateReadout() {
      const pal = OctMath.getPalette();
      const [az, el] = OctMath.vecToAzEl(curN);
      azSl.value = Math.round(az); elSl.value = Math.round(el);
      root.querySelector('[data-val="az"]').textContent = `${Math.round(az)}°`;
      root.querySelector('[data-val="el"]').textContent = `${Math.round(el)}°`;

      const oct = OctMath.encodeOct(curN);
      const rg = [oct[0]*0.5+0.5, oct[1]*0.5+0.5];
      const u8 = [Math.round(rg[0]*255), Math.round(rg[1]*255)];
      const err = OctMath.angleErrorDeg(curN, OctMath.decodeOct(oct[0], oct[1]));

      const hemi = root.querySelector('[data-role="hemi"]');
      hemi.textContent = curN[2] >= 0 ? '上半球 z ≥ 0' : '下半球 z < 0（折叠区）';
      hemi.style.color = curN[2] >= 0 ? pal.vec : pal.fold;

      root.querySelector('[data-ro="n"]').textContent   = `(${curN[0].toFixed(3)}, ${curN[1].toFixed(3)}, ${curN[2].toFixed(3)})`;
      root.querySelector('[data-ro="oct"]').textContent = `(${oct[0].toFixed(3)}, ${oct[1].toFixed(3)})`;
      root.querySelector('[data-ro="rg"]').innerHTML    = `<span class="idemo-chip" style="background:rgb(${u8[0]},${u8[1]},0)"></span>(${rg[0].toFixed(3)}, ${rg[1].toFixed(3)})`;
      root.querySelector('[data-ro="u8"]').textContent  = `R=${u8[0]}, G=${u8[1]}`;
      root.querySelector('[data-ro="dec"]').textContent = `误差 ${err.toFixed(4)}°`;
    }

    function draw3D() {
      const setup = OctMath.setupCanvas(c3d); if (!setup) return;
      const { ctx, w, h } = setup, pal = OctMath.getPalette();
      ctx.clearRect(0, 0, w, h);
      const cx = w * 0.5, cy = h * 0.52, scale = Math.min(w, h) * 0.36;
      OctMath.draw3DSceneBase(ctx, cx, cy, scale, camYaw, camPitch);
      const o = OctMath.project3D([0,0,0], camYaw, camPitch, cx, cy, scale);
      const ptN = OctMath.project3D(curN, camYaw, camPitch, cx, cy, scale);
      const ptP = OctMath.project3D(OctMath.projectL1(curN), camYaw, camPitch, cx, cy, scale);

      ctx.strokeStyle = pal.vec; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(o.sx, o.sy); ctx.lineTo(ptN.sx, ptN.sy); ctx.stroke();
      ctx.fillStyle = pal.vec; ctx.beginPath(); ctx.arc(ptN.sx, ptN.sy, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = pal.pos; ctx.beginPath(); ctx.arc(ptP.sx, ptP.sy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = pal.bg; ctx.lineWidth = 1.5; ctx.stroke();
      OctMath.drawAdaptiveLabel(ctx, w, h, ptN.sx, ptN.sy, `n (${curN[0].toFixed(2)}, ${curN[1].toFixed(2)}, ${curN[2].toFixed(2)})`, pal.vec);
    }

    function draw2D() {
      const setup = OctMath.setupCanvas(c2d); if (!setup) return;
      const { ctx, w, h } = setup, pal = OctMath.getPalette();
      ctx.clearRect(0, 0, w, h);
      const sq = sqRect(w, h);
      ctx.drawImage(ensureBg(sq.size), sq.x, sq.y, sq.size, sq.size);
      const uvPx = (u, v) => [sq.x + (u*0.5+0.5)*sq.size, sq.y + (1-(v*0.5+0.5))*sq.size];

      if (showGrid) {
        ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.48)'; ctx.lineWidth = 1;
        for (const el of [-60, -30, 30, 60]) {
          ctx.beginPath(); let prev = null;
          for (let i = 0; i <= 120; i++) {
            const [ou, ov] = OctMath.encodeOct(OctMath.azElToVec(-180 + (i/120)*360, el));
            const [px, py] = uvPx(ou, ov);
            if (prev && Math.hypot(px - prev[0], py - prev[1]) < sq.size * 0.25) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
            prev = [px, py];
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.strokeStyle = pal.secondary; ctx.lineWidth = 1.4; ctx.strokeRect(sq.x, sq.y, sq.size, sq.size);
      const dT = uvPx(0,1), dR = uvPx(1,0), dB = uvPx(0,-1), dL = uvPx(-1,0);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(dT[0], dT[1]); ctx.lineTo(dR[0], dR[1]); ctx.lineTo(dB[0], dB[1]); ctx.lineTo(dL[0], dL[1]); ctx.closePath(); ctx.stroke();

      ctx.save();
      ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
      ctx.fillStyle = pal.secondary; ctx.textAlign = 'center';
      ctx.fillText('R: 0 → 1', sq.x + sq.size * 0.5, sq.y + sq.size + 15);
      ctx.translate(sq.x - 12, sq.y + sq.size * 0.5); ctx.rotate(-Math.PI / 2);
      ctx.fillText('G: 0 → 1', 0, 0);
      ctx.restore();

      const oct = OctMath.encodeOct(curN), [px, py] = uvPx(oct[0], oct[1]);
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(sq.x, py); ctx.lineTo(sq.x + sq.size, py); ctx.moveTo(px, sq.y); ctx.lineTo(px, sq.y + sq.size); ctx.stroke();
      ctx.fillStyle = pal.err; ctx.beginPath(); ctx.arc(px, py, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
      OctMath.drawAdaptiveLabel(ctx, w, h, px, py, `RG (${(oct[0]*0.5+0.5).toFixed(2)}, ${(oct[1]*0.5+0.5).toFixed(2)})`, pal.err);
    }

    const renderAll = () => { updateReadout(); draw3D(); draw2D(); };

    let drag2d = false;
    const pick2d = (e) => {
      const r = c2d.getBoundingClientRect(), sq = sqRect(r.width, r.height);
      const u = OctMath.clamp(((e.clientX - r.left - sq.x) / sq.size) * 2 - 1, -1, 1);
      const v = OctMath.clamp((1 - (e.clientY - r.top - sq.y) / sq.size) * 2 - 1, -1, 1);
      curN = OctMath.decodeOct(u, v);
      renderAll();
    };
    c2d.addEventListener('pointerdown', (e) => { drag2d = true; c2d.setPointerCapture(e.pointerId); pick2d(e); });
    c2d.addEventListener('pointermove', (e) => { if (drag2d) pick2d(e); });
    c2d.addEventListener('pointerup', () => { drag2d = false; });

    let drag3d = false, lx = 0, ly = 0;
    c3d.addEventListener('pointerdown', (e) => { drag3d = true; lx = e.clientX; ly = e.clientY; c3d.style.cursor = 'grabbing'; c3d.setPointerCapture(e.pointerId); });
    c3d.addEventListener('pointermove', (e) => {
      if (!drag3d) return;
      camYaw += (e.clientX - lx) * 0.01;
      camPitch = OctMath.clamp(camPitch + (e.clientY - ly) * 0.01, -1.35, 1.35);
      lx = e.clientX; ly = e.clientY;
      draw3D();
    });
    c3d.addEventListener('pointerup', () => { drag3d = false; c3d.style.cursor = 'grab'; });

    const onSl = () => { curN = OctMath.azElToVec(Number(azSl.value), Number(elSl.value)); renderAll(); };
    azSl.addEventListener('input', onSl); elSl.addEventListener('input', onSl);
    root.querySelectorAll('[data-vec]').forEach(btn => btn.addEventListener('click', () => {
      const v = btn.dataset.vec.split(',').map(Number); curN = OctMath.normalize3(v[0], v[1], v[2]); renderAll();
    }));
    gridBtn.addEventListener('click', () => {
      showGrid = !showGrid; gridBtn.classList.toggle('active', showGrid);
      gridBtn.textContent = showGrid ? '经纬网格：开' : '经纬网格：关'; draw2D();
    });
    root.querySelectorAll('[data-bg]').forEach(btn => btn.addEventListener('click', () => {
      root.querySelectorAll('[data-bg]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); bgMode = btn.dataset.bg;
      root.querySelector('[data-val="bg"]').textContent = bgMode === 'normal' ? '解码法线 RGB' : '原始 RG 通道';
      draw2D();
    }));

    registerRedraw(root, renderAll);
    renderAll();
  }

  /* --------------------------------------------------------------------------
   * 4. DEMO 3: QUANTIZATION ERROR HEATMAP & SPECULAR SPHERE LAB
   * ------------------------------------------------------------------------*/
  function mountQuantDemo(root) {
    const title = root.dataset.demoTitle || '演示 3：位深量化误差热力图 & 镜面高光球对比';
    root.innerHTML = `
      <div class="idemo-shell">
        <div class="idemo-toolbar">
          <div class="idemo-title">${title}</div>
          <div class="idemo-btns">
            <button class="idemo-btn active" data-bits="6" type="button">6-bit (放大)</button>
            <button class="idemo-btn" data-bits="8" type="button">R8G8</button>
            <button class="idemo-btn" data-bits="10" type="button">R10G10</button>
            <button class="idemo-btn" data-bits="16" type="button">R16G16</button>
            <span class="idemo-sep">|</span>
            <button class="idemo-btn" data-act="precise" type="button">精确 2×2 量化：关</button>
          </div>
        </div>
        <div class="idemo-stage">
          <div class="idemo-split">
            <div>
              <div class="idemo-box-head"><span>全方向角度误差热力图</span><span data-role="scale">色标 0° → 4.50°</span></div>
              <canvas class="idemo-canvas" data-canvas="err" style="height: 300px;"></canvas>
            </div>
            <div>
              <div class="idemo-box-head"><span>镜面高光球（左: 量化 / 右: 真值）</span><span data-role="sph">R6G6 对比</span></div>
              <canvas class="idemo-canvas" data-canvas="sph" style="height: 300px;"></canvas>
            </div>
          </div>
        </div>
        <div class="idemo-controls">
          <div class="idemo-ctrl">
            <label>粗糙度 Roughness <span class="idemo-val" data-val="rough">0.12</span></label>
            <input type="range" data-sl="rough" min="0.05" max="0.50" step="0.01" value="0.12">
          </div>
          <div class="idemo-ctrl">
            <label>光源水平方向 <span class="idemo-val" data-val="laz">-6°</span></label>
            <input type="range" data-sl="laz" min="-80" max="80" step="1" value="-6">
          </div>
          <div class="idemo-ctrl">
            <label>热力图模式 <span class="idemo-val" data-val="cmp">八面体 vs 球面</span></label>
            <div class="idemo-btns" style="margin-top:2px">
              <button class="idemo-btn active" data-cmp="split" type="button">八面体 vs 球面</button>
              <button class="idemo-btn" data-cmp="oct" type="button">仅看八面体</button>
            </div>
          </div>
        </div>
        <div class="idemo-readout">
          <div class="idemo-ro-cell"><div class="idemo-ro-key">八面体平均误差</div><div class="idemo-ro-val" data-ro="om">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">八面体最大误差</div><div class="idemo-ro-val" data-ro="ox">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">球面坐标平均误差</div><div class="idemo-ro-val" data-ro="sm">-</div></div>
          <div class="idemo-ro-cell"><div class="idemo-ro-key">球面坐标最大误差</div><div class="idemo-ro-val" data-ro="sx">-</div></div>
        </div>
        <div class="idemo-legend">
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#1e293b"></span>0°（高精度）</span>
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#0f766e"></span>低误差</span>
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#d97706"></span>中误差</span>
          <span class="idemo-legend-item"><span class="idemo-swatch" style="background:#e11d48"></span>高误差（球面坐标在赤道/两极出现不均与尖峰）</span>
        </div>
      </div>`;

    const errC = root.querySelector('[data-canvas="err"]');
    const sphC = root.querySelector('[data-canvas="sph"]');
    const roughSl = root.querySelector('[data-sl="rough"]');
    const lazSl   = root.querySelector('[data-sl="laz"]');
    const precBtn = root.querySelector('[data-act="precise"]');

    let bits = 6, precise = false, cmpMode = 'split';

    function heatColor(t) {
      const x = OctMath.clamp(t, 0, 1);
      if (x < 0.33) { const k = x / 0.33; return [30 - k*15, 41 + k*77, 59 + k*51]; }
      if (x < 0.66) { const k = (x - 0.33) / 0.33; return [15 + k*202, 118 + k*1, 110 - k*104]; }
      const k = (x - 0.66) / 0.34; return [217 + k*8, 119 - k*90, 6 + k*66];
    }

    function drawHeatmap() {
      const setup = OctMath.setupCanvas(errC); if (!setup) return;
      const { ctx, w, h } = setup, pal = OctMath.getPalette();
      ctx.clearRect(0, 0, w, h);

      const maxScaleDeg = bits === 6 ? 4.5 : (bits === 8 ? 1.5 : (bits === 10 ? 0.40 : 0.01));
      root.querySelector('[data-role="scale"]').textContent = `色标 0° → ${maxScaleDeg.toFixed(bits === 16 ? 3 : 2)}°`;

      const gw = 160, gh = 110, off = document.createElement('canvas');
      off.width = gw; off.height = gh;
      const og = off.getContext('2d'), img = og.createImageData(gw, gh), d = img.data;
      let oSum = 0, oMax = 0, sSum = 0, sMax = 0, wSum = 0;

      for (let y = 0; y < gh; y++) {
        const el = 90 - ((y + 0.5) / gh) * 180;
        const cosEl = Math.max(0.01, Math.cos(el * Math.PI / 180));
        for (let x = 0; x < gw; x++) {
          const n = OctMath.azElToVec(-180 + ((x + 0.5) / gw) * 360, el);
          const eOct = OctMath.angleErrorDeg(n, OctMath.quantizeOct(n, bits, precise));
          const eSph = OctMath.angleErrorDeg(n, OctMath.quantizeSphere(n, bits));
          oSum += eOct * cosEl; sSum += eSph * cosEl; wSum += cosEl;
          if (eOct > oMax) oMax = eOct; if (eSph > sMax) sMax = eSph;

          const [r, g, b] = heatColor(((cmpMode === 'split' && x >= gw / 2) ? eSph : eOct) / maxScaleDeg);
          const idx = (y * gw + x) * 4;
          d[idx] = r; d[idx+1] = g; d[idx+2] = b; d[idx+3] = 255;
        }
      }
      og.putImageData(img, 0, 0);

      const pad = 14, dw = w - pad * 2, dh = h - pad * 2;
      ctx.drawImage(off, pad, pad, dw, dh);
      ctx.strokeStyle = pal.secondary; ctx.lineWidth = 1.2; ctx.strokeRect(pad, pad, dw, dh);
      if (cmpMode === 'split') {
        const midX = pad + dw * 0.5;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(midX, pad); ctx.lineTo(midX, pad + dh); ctx.stroke();
        OctMath.drawAdaptiveLabel(ctx, w, h, pad + 8, pad + 24, '左: 八面体 | 右: 球面坐标', pal.primary);
      } else {
        OctMath.drawAdaptiveLabel(ctx, w, h, pad + 8, pad + 24, `八面体 ${bits}-bit 全向误差`, pal.primary);
      }

      const fmt = bits === 16 ? 4 : 3;
      root.querySelector('[data-ro="om"]').textContent = `${(oSum / wSum).toFixed(fmt)}°`;
      root.querySelector('[data-ro="ox"]').textContent = `${oMax.toFixed(fmt)}°`;
      root.querySelector('[data-ro="sm"]').textContent = `${(sSum / wSum).toFixed(fmt)}°`;
      root.querySelector('[data-ro="sx"]').textContent = `${sMax.toFixed(fmt)}°`;
    }

    function drawSphere() {
      const setup = OctMath.setupCanvas(sphC); if (!setup) return;
      const { ctx, w, h } = setup, pal = OctMath.getPalette();
      ctx.clearRect(0, 0, w, h);

      const rough = Number(roughSl.value), laz = Number(lazSl.value) * Math.PI / 180;
      root.querySelector('[data-val="rough"]').textContent = rough.toFixed(2);
      root.querySelector('[data-val="laz"]').textContent = `${lazSl.value}°`;
      root.querySelector('[data-role="sph"]').textContent = `R${bits}G${bits}${precise ? '+精确' : ''} vs 浮点`;

      const size = Math.min(w, h) - 22, res = Math.min(220, Math.max(130, Math.round(size)));
      const off = document.createElement('canvas'); off.width = res; off.height = res;
      const og = off.getContext('2d'), img = og.createImageData(res, res), d = img.data;
      const L = OctMath.normalize3(Math.sin(laz), 0.42, Math.cos(laz));
      const H = OctMath.normalize3(L[0], L[1], L[2] + 1);
      const shininess = Math.pow(2 / Math.max(0.04, rough * rough) - 2, 0.9);
      const half = res * 0.5, [bgR, bgG, bgB] = pal.bgRGB;

      for (let py = 0; py < res; py++) {
        const ny = 1 - (py + 0.5) / half;
        for (let px = 0; px < res; px++) {
          const nx = (px + 0.5) / half - 1, r2 = nx * nx + ny * ny, idx = (py * res + px) * 4;
          if (r2 > 1) { d[idx] = bgR; d[idx+1] = bgG; d[idx+2] = bgB; d[idx+3] = 255; continue; }
          const trueN = [nx, ny, Math.sqrt(Math.max(0, 1 - r2))];
          const N = (px < half) ? OctMath.quantizeOct(trueN, bits, precise) : trueN;
          const ndl = Math.max(0, N[0]*L[0] + N[1]*L[1] + N[2]*L[2]);
          const ndh = Math.max(0, N[0]*H[0] + N[1]*H[1] + N[2]*H[2]);
          const spec = Math.pow(ndh, shininess) * 1.15;
          const rim = Math.pow(1 - Math.max(0, N[2]), 3) * 0.18;
          const base = 0.08 + ndl * 0.36 + rim;
          d[idx]   = Math.round(Math.pow(Math.min(1, base + spec * 0.96), 1/2.2) * 255);
          d[idx+1] = Math.round(Math.pow(Math.min(1, base + spec * 0.96), 1/2.2) * 255);
          d[idx+2] = Math.round(Math.pow(Math.min(1, base * 1.04 + spec * 0.98), 1/2.2) * 255);
          d[idx+3] = 255;
        }
      }
      og.putImageData(img, 0, 0);

      const ox = (w - size) * 0.5, oy = (h - size) * 0.5;
      ctx.drawImage(off, ox, oy, size, size);
      const midX = w * 0.5;
      ctx.strokeStyle = pal.splitLine; ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(midX, oy); ctx.lineTo(midX, oy + size); ctx.stroke();
      ctx.setLineDash([]);
      OctMath.drawAdaptiveLabel(ctx, w, h, ox + 8, oy + 24, `左: R${bits}G${bits} 量化 | 右: 浮点真值`, pal.primary);
    }

    const renderQuant = () => { drawHeatmap(); drawSphere(); };
    root.querySelectorAll('[data-bits]').forEach(btn => btn.addEventListener('click', () => {
      root.querySelectorAll('[data-bits]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); bits = Number(btn.dataset.bits); renderQuant();
    }));
    precBtn.addEventListener('click', () => {
      precise = !precise; precBtn.classList.toggle('active', precise);
      precBtn.textContent = precise ? '精确 2×2 量化：开' : '精确 2×2 量化：关'; renderQuant();
    });
    root.querySelectorAll('[data-cmp]').forEach(btn => btn.addEventListener('click', () => {
      root.querySelectorAll('[data-cmp]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active'); cmpMode = btn.dataset.cmp;
      root.querySelector('[data-val="cmp"]').textContent = cmpMode === 'split' ? '八面体 vs 球面' : '仅看八面体';
      drawHeatmap();
    }));
    roughSl.addEventListener('input', drawSphere);
    lazSl.addEventListener('input', drawSphere);

    registerRedraw(root, renderQuant);
    renderQuant();
  }

  /* --------------------------------------------------------------------------
   * 5. 自动扫描并挂载页面内所有 {{< demo >}} 容器
   * ------------------------------------------------------------------------*/
  const REGISTRY = { step: mountStepDemo, probe: mountProbeDemo, quant: mountQuantDemo };
  function initAll() {
    document.querySelectorAll('.idemo-mount').forEach(el => {
      if (el.dataset.mounted) return;
      const fn = REGISTRY[el.dataset.demoId];
      if (fn) { el.dataset.mounted = '1'; fn(el); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAll);
  else initAll();
})();
