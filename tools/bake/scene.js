// 在遊戲頁面裡執行：把整間房子（牆、地板、家具、門）的形狀、顏色，加上燈和窗戶的位置，交給 bake.mjs 計算光線。
export async function send(url) {
  const W = await import('/js/world.js'), st = await import('/js/stage.js'), B = await import('/js/build.js'), { THREE } = await import('/js/core.js');
  await Promise.all(st.pending);
  const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const avg = new Map();
  const mapAvg = m => {   // 貼圖的平均反光率
    const t = m.uniforms.map?.value;
    if (!t?.image) return [1, 1, 1];
    if (!avg.has(t)) {
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const g = c.getContext('2d'); let r = [0, 0, 0];
      if (t.image.data) r = [...t.image.data.slice(0, 3)].map(v => lin(v / 255) * 256);
      else { g.drawImage(t.image, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; for (let i = 0; i < 1024; i += 4) for (let k = 0; k < 3; k++) r[k] += lin(d[i + k] / 255); }
      avg.set(t, r.map(v => v / 256));
    }
    return avg.get(t);
  };
  const parts = [], bufs = [];
  const add = (mesh, kind, rooms, room) => {   // kind：v 頂點光、m 光線貼圖、x 只擋光
    const g = mesh.geometry, n = g.attributes.position.count, p = new Float32Array(n * 3), q = new Float32Array(n * 3), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(mesh.matrixWorld); p.set([v.x, v.y, v.z], i * 3);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize(); q.set([v.x, v.y, v.z], i * 3);
    }
    const ma = mapAvg(mesh.material), art = kind === 'v', al = new Float32Array(n), C = g.attributes.aCol, M = g.attributes.aMat;
    for (let i = 0; i < n; i++) {
      const type = Math.round((M.getZ(i) * 255 % 127.5) / 7.96875), r = lin(C.getX(i)), gg = lin(C.getY(i)), b = lin(C.getZ(i)), k = type === 12 ? (art ? [0.55, 0.5, 0.42] : ma) : [0.9, 0.9, 0.9];
      al[i] = Math.min(0.85, (r * k[0] * 0.35 + gg * k[1] * 0.5 + b * k[2] * 0.15)) * (1 - M.getY(i) * 0.5);
      const leafy = Math.round(M.getY(i) * 255); if (leafy === 1 || leafy === 2) al[i] = -(al[i] + leafy * 10);   // 葉子（見 kit.js 的 leafy）
    }
    const idx = Uint32Array.from(g.index.array), lm = kind === 'm' ? Float32Array.from(g.attributes.aLm.array) : new Float32Array(0), rm = Uint8Array.from(rooms || Array(n).fill(room));
    parts.push({ kind, n, t: idx.length / 3, lm: lm.length });
    bufs.push(p, q, al, idx, lm, rm, new Uint8Array((4 - n % 4) % 4));
  };
  W.scene.updateMatrixWorld(true);
  for (const s of st.statics) add(s.mesh, 'v', s.rooms);
  const flats = [];
  W.scene.traverse(o => { if (o.isMesh && o.userData.flat && o.userData.flat !== 'rug') flats.push(o); });
  for (const m of flats) { const a = m.geometry.attributes.aLm; add(m, 'm', Array.from({ length: a.count }, (_, i) => a.getZ(i))); }
  for (const d of W.doors) d.pivot.traverse(o => { if (o.isMesh && o.geometry.attributes.aMat) add(o, 'x', null, 255); });
  const head = {
    parts, W: B.LM.W, H: B.LM.H, check: st.checksum(), more: st.statics.map(s => st.hasMore(s)), out: st.OUT, open: [...st.OPEN_ROOMS],
    charts: B.LM.charts.map(c => ({ o: c.o, u: c.u, v: c.v, n: c.n, w: c.w, h: c.h, nx: c.nx, ny: c.ny, x: c.x, y: c.y, room: c.room, kind: c.kind })),
    lamps: W.LAMPS, panes: W.PANES, suns: W.SUNS, walls: W.wallBoxes, rooms: W.ROOMS.map(r => ({ id: r.id, rects: [r.rect, ...(r.more || [])] })), house: W.HOUSE,
  };
  const h = new TextEncoder().encode(JSON.stringify(head)), pad = (4 - h.length % 4) % 4;
  const r = await fetch(url, { method: 'POST', body: new Blob([new Uint32Array([h.length]), h, new Uint8Array(pad), ...bufs]) });
  return [r.status, parts.length, parts.reduce((s, p) => s + p.t, 0)];
}
