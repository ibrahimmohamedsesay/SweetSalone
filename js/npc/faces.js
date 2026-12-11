// Face atlas and face material for the far-away crowd layer (npc/render.js).
import * as THREE from 'three';

export function buildFaceAtlas() {
  const CELL = 128, COLS = 8, ROWS = 4;
  const cv = document.createElement('canvas');
  cv.width = CELL * COLS; cv.height = CELL * ROWS;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#c99a5a'; ctx.fillRect(0, 0, cv.width, cv.height);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ox = c * CELL, oy = r * CELL;
      const gr = ctx.createRadialGradient(ox + 64, oy + 50, 5, ox + 64, oy + 64, 70);
      gr.addColorStop(0, 'rgba(255,235,200,0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0.20)');
      ctx.fillStyle = gr; ctx.fillRect(ox, oy, CELL, CELL);
      for (const ex of [ox + 44, ox + 84]) {
        const ey = oy + 58;
        ctx.fillStyle = '#f5f0e0'; ctx.beginPath(); ctx.ellipse(ex, ey, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3a2818'; ctx.beginPath(); ctx.arc(ex, ey + 1, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#0a0a0a'; ctx.beginPath(); ctx.arc(ex, ey + 1, 2.4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(ex, ey, 11, 8, 0, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = '#1a0f08'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      const browY = oy + 44 + (r % 2 === 0 ? 0 : 2);
      for (const bx of [ox + 44, ox + 84]) {
        ctx.beginPath();
        ctx.moveTo(bx - 11, browY + 1);
        ctx.quadraticCurveTo(bx, browY - 3 - (c % 3), bx + 11, browY + 1);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(ox + 64, oy + 80, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a2818'; ctx.beginPath(); ctx.ellipse(ox + 64, oy + 102, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(ox + 50, oy + 102); ctx.lineTo(ox + 78, oy + 102); ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return { texture: tex, cols: COLS, rows: ROWS, cell: CELL };
}

export function makeFaceMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = sh => {
    sh.uniforms.tFace = { value: atlas.texture };
    sh.uniforms.uColsF = { value: atlas.cols };
    sh.uniforms.uRowsF = { value: atlas.rows };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aFaceIdx; attribute float aBlink; attribute float aMouth;
      varying vec2 vFaceUV; varying float vBlink; varying float vMouth; varying vec2 vLocalUV;
      uniform float uColsF; uniform float uRowsF;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
      float col = mod(aFaceIdx, uColsF); float row = floor(aFaceIdx / uColsF);
      vFaceUV = (uv + vec2(col, uRowsF - row - 1.)) / vec2(uColsF, uRowsF);
      vLocalUV = uv;
      vBlink = aBlink; vMouth = aMouth;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tFace; varying vec2 vFaceUV; varying float vBlink; varying float vMouth; varying vec2 vLocalUV;`)
      .replace('#include <map_fragment>', `
      vec2 uv = vFaceUV;
      float eyeBand = smoothstep(0.58, 0.66, 1.0 - vLocalUV.y) * smoothstep(0.40, 0.48, 1.0 - vLocalUV.y);
      uv.y += vBlink * eyeBand * 0.02;
      float mouthBand = smoothstep(0.18, 0.28, 1.0 - vLocalUV.y) * smoothstep(0.02, 0.12, 1.0 - vLocalUV.y);
      uv.y -= vMouth * mouthBand * 0.015;
      vec4 tex = texture2D(tFace, uv);
      vec3 skin = diffuseColor.rgb;
      float faceDark = 1.0 - tex.r * 0.15;
      vec3 col = skin * faceDark;
      vec3 eyeWhite = vec3(step(0.82, tex.g) * step(0.82, tex.r));
      col = mix(col, vec3(0.95, 0.92, 0.85), eyeWhite * 0.6);
      col = mix(col, vec3(0.05, 0.03, 0.02), (1.0 - smoothstep(0.0, 0.4, tex.r)) * step(0.62, 1.0 - vLocalUV.y) * 0.4);
      diffuseColor.rgb = col;
      `);
  };
  m.customProgramCacheKey = () => 'face';
  return m;
}
