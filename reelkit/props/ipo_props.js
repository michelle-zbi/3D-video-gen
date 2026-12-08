// IPO Day props. makeIpoProps(THREE,{RoundedBoxGeometry}) -> makers. All groups stand on y=0, front faces +z.
export function makeIpoProps(THREE, {RoundedBoxGeometry}) {
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({color: c, roughness: 0.8, metalness: 0, ...o});
  function mesh(geo, mat, p, x = 0, y = 0, z = 0, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    p.add(m);
    return m;
  }
  const box = (w, h, d, m, p, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m.isMaterial ? m : M(m), p, x, y, z);
  const rbox = (w, h, d, m, p, x, y, z, r = 0.1) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), m.isMaterial ? m : M(m), p, x, y, z);
  function cv(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const plane = (w, h, tex, p, x, y, z, ry = 0, basic = false) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      basic ? new THREE.MeshBasicMaterial({map: tex, toneMapped: false}) : M(0xffffff, {map: tex})
    );
    m.position.set(x, y, z);
    m.rotation.y = ry;
    p.add(m);
    return m;
  };
  const cardboardTex = (lines, w = 512, h = 256, opt = {}) =>
    cv(w, h, g => {
      g.fillStyle = opt.bg || '#c79a5b';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `rgba(90,60,20,${0.05 + ((i * 37) % 10) / 120})`;
        g.fillRect(0, (i * 53) % h, w, 2);
      }
      g.strokeStyle = 'rgba(80,50,20,.5)';
      g.lineWidth = 6;
      g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = opt.ink || '#161616';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const fs = opt.fs || Math.floor(h / (lines.length + 0.6));
      g.font = `bold ${fs}px "Marker Felt", "Chalkboard SE", sans-serif`;
      lines.forEach((l, i) => {
        let f = fs;
        g.font = `bold ${f}px "Marker Felt", "Chalkboard SE", sans-serif`;
        while (g.measureText(l).width > w - 40 && f > 10) {
          f -= 2;
          g.font = `bold ${f}px "Marker Felt", "Chalkboard SE", sans-serif`;
        }
        g.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * fs * 1.05);
      });
    });
  function makeHQ() {
    const G = new THREE.Group();
    const glassTex = cv(512, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h);
      gr.addColorStop(0, '#a9d4f2');
      gr.addColorStop(0.5, '#5d8fb8');
      gr.addColorStop(1, '#9ecbe8');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#e8eef3';
      g.lineWidth = 6;
      for (let x = 0; x <= w; x += 64) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x, h);
        g.stroke();
      }
      for (let y = 0; y <= h; y += 85) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,.18)';
      g.beginPath();
      g.moveTo(0, h * 0.2);
      g.lineTo(w * 0.4, 0);
      g.lineTo(w * 0.6, 0);
      g.lineTo(0, h * 0.45);
      g.fill();
    });
    glassTex.wrapS = glassTex.wrapT = THREE.RepeatWrapping;
    glassTex.repeat.set(4, 4);
    const glass = M(0xffffff, {map: glassTex, metalness: 0.35, roughness: 0.15});
    box(42, 34, 16, glass, G, 0, 17, 0);
    box(43, 1.2, 17, 0xe8e8e8, G, 0, 34.6, 0);
    box(30, 10, 14, glass, G, 0, 40, -1);
    box(31, 0.8, 15, 0xe8e8e8, G, 0, 45.4, -1);
    box(42.4, 1, 16.4, 0xd9d9d9, G, 0, 0.5, 0);
    // entrance
    box(10, 6, 0.3, M(0x2a3440, {metalness: 0.5, roughness: 0.3}), G, 0, 3, 8.1);
    box(11, 0.6, 3, 0xe8e8e8, G, 0, 6.3, 9.4);
    // banner
    const bt = cv(1024, 256, (g, w, h) => {
      g.fillStyle = '#14223a';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#ffd447';
      g.lineWidth = 12;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.fillStyle = '#fff';
      g.font = '900 150px Arial Black';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('IPO TODAY', w / 2, h / 2 + 6);
    });
    plane(22, 5.5, bt, G, 0, 13, 8.15);
    for (const sx of [-16, 16]) {
      box(0.2, 9, 0.2, 0xcccccc, G, sx, 4.5, 8.6);
    }
    return G;
  }
  function makeStage() {
    const G = new THREE.Group();
    box(16, 1, 6, 0x2b2f38, G, 0, 0.5, 0);
    box(16.2, 0.15, 6.2, 0xb03030, G, 0, 1.05, 0);
    for (let i = 0; i < 3; i++) box(4, 0.33, 1, 0x2b2f38, G, 0, 0.17 + i * 0.33 * 0, 3.4 - i * 0.0);
    return G;
  }
  function makeBell() {
    const G = new THREE.Group();
    const brass = M(0xc8962e, {metalness: 0.85, roughness: 0.3});
    const wood = M(0x5a3a21);
    for (const sx of [-2.6, 2.6]) rbox(0.5, 8, 0.5, wood, G, sx, 4, 0);
    rbox(6, 0.6, 0.6, wood, G, 0, 8, 0);
    const pivot = new THREE.Group();
    pivot.position.set(0, 7.7, 0);
    G.add(pivot);
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      pts.push(new THREE.Vector2(0.35 + 1.55 * Math.pow(t, 1.6) + (t > 0.9 ? (t - 0.9) * 2 : 0), -t * 3));
    }
    pts.unshift(new THREE.Vector2(0, 0));
    const bell = mesh(new THREE.LatheGeometry(pts, 32), brass, pivot, 0, 0, 0);
    bell.material.side = THREE.DoubleSide;
    mesh(new THREE.SphereGeometry(0.35, 12, 10), brass, pivot, 0, -2.7, 0);
    G.userData.pivot = pivot;
    const rope = box(0.08, 4, 0.08, 0xe6d7b0, pivot, 1.6, -3, 0);
    return G;
  }
  function makeSign(lines, w = 1.9, h = 1.0, opt) {
    const G = new THREE.Group();
    const t = cardboardTex(lines, 512, Math.round((512 * h) / w), opt);
    box(w, h, 0.06, 0xb08850, G, 0, 0, 0);
    plane(w * 0.98, h * 0.98, t, G, 0, 0, 0.035);
    return G;
  }
  function makeMat() {
    const G = new THREE.Group();
    const m = box(2.6, 0.06, 3.2, 0xb88a4e, G, 0, 0.04, 0);
    return G;
  }
  function makeLaptop() {
    const G = new THREE.Group();
    box(1.1, 0.06, 0.75, M(0xb8bcc4, {metalness: 0.6, roughness: 0.3}), G, 0, 0, 0);
    const lid = new THREE.Group();
    lid.position.set(0, 0.03, -0.37);
    G.add(lid);
    const l = box(1.1, 0.75, 0.05, M(0xb8bcc4, {metalness: 0.6, roughness: 0.3}), lid, 0, 0.37, 0);
    lid.rotation.x = -0.25;
    G.userData.lid = lid;
    const st = cv(256, 180, (g, w, h) => {
      g.fillStyle = '#d97757';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = 'bold 40px Arial';
      g.textAlign = 'center';
      g.fillText(':)', w / 2, h / 2 + 14);
    });
    return G;
  }
  function makeLatte() {
    const G = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.42, 14), M(0xf4f0e8), G, 0, 0.21, 0);
    mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.08, 14), M(0x5a3a21), G, 0, 0.45, 0);
    return G;
  }
  function makeCoffeeCart() {
    const G = new THREE.Group();
    rbox(4, 2.6, 2, 0x2f5d50, G, 0, 1.6, 0);
    box(4.3, 0.2, 2.3, 0xdddddd, G, 0, 2.95, 0);
    for (const sx of [-1.6, 1.6])
      mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 14), M(0x222222), G, sx, 0.35, 1.05).rotation.x = Math.PI / 2;
    const ut = cv(512, 128, (g, w, h) => {
      g.fillStyle = '#2f5d50';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = 'bold 70px Arial Rounded MT Bold';
      g.textAlign = 'center';
      g.fillText('COFFEE', w / 2, 92);
    });
    plane(3.4, 0.85, ut, G, 0, 1.9, 1.02);
    const um = new THREE.Group();
    um.position.set(0, 0, 0);
    G.add(um);
    mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 6), M(0x888888), um, 1.6, 4.5, -0.6);
    const can = mesh(new THREE.ConeGeometry(2.4, 0.9, 8), M(0xf2efe6), um, 1.6, 6.6, -0.6);
    box(0.6, 0.9, 0.6, 0x333333, G, -1.2, 3.5, -0.4);
    return G;
  }
  function makeStand() {
    const G = new THREE.Group();
    const card = M(0xc79a5b);
    box(5, 2.6, 1.2, card, G, 0, 1.3, 0);
    box(5.4, 0.12, 1.6, 0xa87b42, G, 0, 2.66, 0);
    for (const sx of [-2.4, 2.4]) box(0.25, 4.4, 0.25, card, G, sx, 3.2 + 1.0, -0.4);
    const top = makeSign(['LOCKUP LUNCH'], 5.4, 1.1, {bg: '#d4a866'});
    top.position.set(0, 6.1, -0.4);
    G.add(top);
    const s1 = makeSign(['SANDWICH $40'], 2.4, 1.05);
    s1.position.set(-1.25, 1.55, 0.64);
    G.add(s1);
    const s2 = makeSign(['IOUs OK', '30% APR'], 2.3, 1.05, {fs: 52});
    s2.position.set(1.3, 1.55, 0.64);
    G.add(s2);
    for (let i = 0; i < 4; i++) {
      const sw = new THREE.Group();
      sw.position.set(-1.8 + i * 0.6, 2.8, 0.2);
      G.add(sw);
      rbox(0.5, 0.12, 0.4, 0xe8c27a, sw, 0, 0, 0, 0.04);
      box(0.5, 0.06, 0.4, 0x6aa84f, sw, 0, 0.09, 0);
      rbox(0.5, 0.12, 0.4, 0xe8c27a, sw, 0, 0.17, 0, 0.04);
    }
    return G;
  }
  function makeWhiteboard() {
    const G = new THREE.Group();
    box(2.8, 1.9, 0.1, 0xf8f8f8, G, 0, 0, 0);
    box(2.95, 0.1, 0.2, 0x888888, G, 0, -1, 0.05);
    const t = cv(512, 350, (g, w, h) => {
      g.fillStyle = '#fcfcfc';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1d3fa6';
      g.font = 'bold 38px "Marker Felt"';
      ['P = argmax E[ hunger ]', '  × (1 + lockup)', 'σ ≈ very large', '=> $40 ✓'].forEach((l, i) => g.fillText(l, 24, 60 + i * 72));
      g.strokeStyle = '#c4281c';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(330, 300);
      g.bezierCurveTo(380, 250, 430, 180, 480, 60);
      g.stroke();
    });
    plane(2.7, 1.8, t, G, 0, 0, 0.06);
    return G;
  }
  function makeRobotStand() {
    const G = new THREE.Group();
    const wh = M(0xf7f8fa, {roughness: 0.25, metalness: 0.1});
    rbox(5, 2.6, 1.4, wh, G, 0, 1.3, 0, 0.3);
    rbox(5.2, 0.2, 1.7, M(0x6ad1ff, {emissive: 0x2aa0d0, emissiveIntensity: 0.6}), G, 0, 2.7, 0, 0.08);
    const st = cv(512, 256, (g, w, h) => {
      g.fillStyle = '#f7f8fa';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#22a7e0';
      g.font = '900 120px Arial Rounded MT Bold';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('$0.99', w / 2, h * 0.4);
      g.fillStyle = '#222';
      g.font = '900 80px Arial Rounded MT Bold';
      g.fillText(':)', w / 2, h * 0.8);
    });
    plane(2.4, 1.2, st, G, 0, 1.45, 0.71);
    for (const sx of [-2.3, 2.3]) rbox(0.2, 3.6, 0.2, wh, G, sx, 4.4, -0.4, 0.08);
    const tt = cv(1024, 200, (g, w, h) => {
      g.fillStyle = '#22a7e0';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = '900 120px Arial Rounded MT Bold';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('SANDWICH :)', w / 2, h / 2 + 6);
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 0.15), [wh, wh, wh, wh, M(0xffffff, {map: tt}), wh]);
    top.position.set(0, 6.3, -0.4);
    top.castShadow = true;
    G.add(top);
    // robot behind counter
    const R = new THREE.Group();
    R.position.set(0, 0, -1.6);
    G.add(R);
    G.userData.robot = R;
    rbox(1.8, 2.2, 1.4, wh, R, 0, 3.2, 0, 0.4);
    const head = new THREE.Group();
    head.position.set(0, 5.0, 0);
    R.add(head);
    G.userData.robotHead = head;
    rbox(1.6, 1.2, 1.2, wh, head, 0, 0, 0, 0.35);
    const ft = cv(256, 160, (g, w, h) => {
      g.fillStyle = '#10161f';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#6ad1ff';
      g.shadowColor = '#6ad1ff';
      g.shadowBlur = 14;
      g.beginPath();
      g.ellipse(80, 62, 14, 20, 0, 0, 7);
      g.fill();
      g.beginPath();
      g.ellipse(176, 62, 14, 20, 0, 0, 7);
      g.fill();
      g.strokeStyle = '#6ad1ff';
      g.lineWidth = 10;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(128, 88, 40, 0.2 * Math.PI, 0.8 * Math.PI);
      g.stroke();
    });
    plane(1.3, 0.8, ft, head, 0, 0, 0.61, 0, true);
    mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 6), M(0xcccccc), head, 0, 0.85, 0);
    mesh(new THREE.SphereGeometry(0.12, 10, 8), M(0x6ad1ff, {emissive: 0x6ad1ff}), head, 0, 1.15, 0);
    const arm = new THREE.Group();
    arm.position.set(1.1, 3.9, 0);
    R.add(arm);
    rbox(0.4, 1.6, 0.4, wh, arm, 0, -0.7, 0, 0.15);
    G.userData.robotArm = arm;
    const arm2 = new THREE.Group();
    arm2.position.set(-1.1, 3.9, 0);
    R.add(arm2);
    rbox(0.4, 1.6, 0.4, wh, arm2, 0, -0.7, 0, 0.15);
    return G;
  }
  function makeKeys() {
    const G = new THREE.Group();
    const gold = M(0xe0b84a, {metalness: 0.9, roughness: 0.25});
    mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 16), gold, G, 0, 0, 0);
    box(0.06, 0.35, 0.02, gold, G, 0.05, -0.25, 0);
    box(0.12, 0.06, 0.02, gold, G, 0.1, -0.38, 0);
    return G;
  }
  function makeBadge(text, cracked) {
    const G = new THREE.Group();
    const t = cv(200, 280, (g, w, h) => {
      g.fillStyle = '#f8f8f8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#1d5bd8';
      g.fillRect(0, 0, w, 70);
      g.fillStyle = '#fff';
      g.font = 'bold 40px Arial';
      g.textAlign = 'center';
      g.fillText(text, w / 2, 50);
      g.fillStyle = '#cfd8e3';
      g.fillRect(50, 95, 100, 110);
      g.fillStyle = '#333';
      g.font = 'bold 26px Arial';
      g.fillText('E6', w / 2, 250);
      if (cracked) {
        g.strokeStyle = '#222';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(20, 30);
        g.lineTo(80, 120);
        g.lineTo(60, 170);
        g.lineTo(150, 260);
        g.moveTo(80, 120);
        g.lineTo(170, 140);
        g.stroke();
      }
    });
    box(0.42, 0.58, 0.03, 0xeeeeee, G, 0, 0, 0);
    plane(0.4, 0.56, t, G, 0, 0, 0.02);
    for (const sx of [-0.45, 0.45]) {
      const s = box(0.06, 1.3, 0.02, 0x1d5bd8, G, sx * 0.5, 0.85, -0.02);
      s.rotation.z = sx > 0 ? 0.35 : -0.35;
    }
    return G;
  }
  function makeMonitor() {
    const G = new THREE.Group();
    box(2, 1.2, 0.1, 0x1a1a1a, G, 0, 1.3, 0);
    box(0.2, 0.7, 0.2, 0x333333, G, 0, 0.45, 0);
    box(0.8, 0.08, 0.5, 0x333333, G, 0, 0.1, 0);
    const t = cv(320, 190, (g, w, h) => {
      g.fillStyle = '#0b1220';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#3ddc84';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(10, 150);
      for (let x = 10; x < w; x += 12) g.lineTo(x, 150 - x * 0.35 + Math.sin(x) * 14);
      g.stroke();
    });
    plane(1.9, 1.1, t, G, 0, 1.3, 0.06, 0, true);
    return G;
  }
  function makeTumbleweed() {
    const G = new THREE.Group();
    const m = M(0x9a7b4f);
    for (let i = 0; i < 14; i++) {
      const t = mesh(new THREE.TorusGeometry(0.5, 0.04, 4, 12), m, G, 0, 0, 0);
      t.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    }
    return G;
  }
  return {
    makeHQ,
    makeStage,
    makeBell,
    makeSign,
    makeMat,
    makeLaptop,
    makeLatte,
    makeCoffeeCart,
    makeStand,
    makeWhiteboard,
    makeRobotStand,
    makeKeys,
    makeBadge,
    makeMonitor,
    makeTumbleweed,
    cardboardTex
  };
}
