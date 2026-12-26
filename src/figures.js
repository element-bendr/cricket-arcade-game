// The players, built from simple solids. Sizes match the flat game's drawings: a bowler is about 125 tall.

import * as THREE from "three";

const ball = new THREE.SphereGeometry(1, 28, 20), tube = new THREE.CylinderGeometry(1, 1, 1, 24), box = new THREE.BoxGeometry(1, 1, 1), cone = new THREE.ConeGeometry(1, 1, 24);
const capsules = new Map();
const capsule = (r, l) => { const k = `${r},${l}`; if (!capsules.has(k)) capsules.set(k, new THREE.CapsuleGeometry(r, l, 6, 14)); return capsules.get(k); };

export function makeFigures(paint) {
  const add = (to, shape, colour, [x, y, z], [sx, sy, sz] = [1, 1, 1], [rx, ry, rz] = [0, 0, 0], finish = "cloth") => {
    const mesh = new THREE.Mesh(shape, paint(colour, finish));
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  const pivot = (to, x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); to.add(g); return g; };
  /** A tube from one point to another, moved each frame. */
  const bone = (to, r, colour, finish) => {
    const mesh = add(to, capsule(r, 1), colour, [0, 0, 0], undefined, undefined, finish), up = new THREE.Vector3(0, 1, 0), way = new THREE.Vector3();
    return (a, b) => { way.subVectors(b, a); const l = way.length(); mesh.position.copy(a).addScaledVector(way, 0.5); mesh.scale.set(1, l / (1 + r * 2), 1); mesh.quaternion.setFromUnitVectors(up, way.divideScalar(l)); };
  };
  const eyes = (h, gap, y, z) => { for (const i of [-1, 1]) { add(h, ball, "#f8fafc", [i * gap, y, z - 0.6], [3.1, 3.6, 2.2], undefined, "gloss"); add(h, ball, "#10131c", [i * gap, y - 0.3, z + 1], [1.7, 2.1, 1.2], undefined, "gloss"); } };
  const brows = (h, gap, y, z, colour, tilt) => { for (const i of [-1, 1]) add(h, box, colour, [i * gap, y, z], [7, 1.8, 2], [0, 0, i * tilt], "hair"); };

  const LOOKS = {
    santa: { suit: "#c0182a", hand: "#f4f7fb", shoe: "#15181f", width: 24, size: 1, dress(b, h) {
      add(b, tube, "#15181f", [0, 50, 0], [23.6, 7, 20], undefined, "leather");
      add(b, box, "#e9b23e", [0, 50, 20], [11, 10, 3], undefined, "metal");
      add(b, ball, "#f4f7fb", [0, 37, 0], [21, 5, 18], undefined, "fur");
      add(h, ball, "#e8b993", [0, 0, 0], [14, 14, 13], undefined, "skin");
      add(h, ball, "#f4f7fb", [0, -11, 5], [15, 14, 11], undefined, "fur");
      for (const i of [-1, 1]) add(h, ball, "#ffffff", [i * 5, -4, 13], [6.5, 3, 3.4], [0, 0, i * -0.25], "fur");
      add(h, ball, "#d9614f", [0, 0, 14], [3.2, 3, 3], undefined, "skin");
      eyes(h, 5, 4, 11.4); brows(h, 5, 8.6, 12, "#ffffff", 0.1);
      add(h, cone, "#c0182a", [4, 22, -2], [13, 30, 13], [-0.15, 0, -0.42]);
      add(h, tube, "#f4f7fb", [0, 11, 0], [15.6, 6.5, 14.8], undefined, "fur");
      add(h, ball, "#f4f7fb", [11, 34, -4], [5, 5, 5], undefined, "fur");
    } },
    elf: { suit: "#1f8a4c", leg: "#eef2f6", hand: "#e8b993", shoe: "#c0182a", width: 15, size: 0.86, dress(b, h) {
      add(b, tube, "#c0182a", [0, 48, 0], [14.8, 5, 12.6], undefined, "leather");
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; add(b, cone, "#f2c33e", [Math.sin(a) * 9, 77, Math.cos(a) * 9], [5, 13, 3], [Math.PI - Math.cos(a) * 0.7, 0, -Math.sin(a) * 0.7]); }
      add(h, ball, "#e8b993", [0, 0, 0], [14, 14, 13], undefined, "skin");
      for (const i of [-1, 1]) { add(h, cone, "#e8b993", [i * 19, 3, 0], [5.5, 19, 3], [0, 0, i * -1.3], "skin"); add(h, ball, "#e58f7c", [i * 8.5, -3.5, 9], [3, 2.4, 2], undefined, "skin"); }
      eyes(h, 5, 2, 11.4); add(h, ball, "#dd9c78", [0, -1.5, 13], [2.2, 2, 2.4], undefined, "skin");
      add(h, new THREE.TorusGeometry(5, 0.9, 8, 18, Math.PI * 0.8), "#8c3b2e", [0, -3.5, 11.6], [1, 1, 1], [0.25, 0, Math.PI * 1.1], "skin");
      add(h, cone, "#1f8a4c", [-4, 25, 0], [14, 36, 14], [0, 0, 0.26]);
      add(h, tube, "#c0182a", [0, 9.5, 0], [15.2, 5, 14.4]);
      add(h, ball, "#f2c33e", [-9, 43, 0], [4.4, 4.4, 4.4], undefined, "metal");
    } },
    reindeer: { suit: "#80502c", hand: "#2c1b10", shoe: "#2c1b10", width: 18, size: 1.12, finish: "fur", dress(b, h) {
      add(b, ball, "#d9b48a", [0, 58, 9], [11.5, 19, 9], undefined, "fur");
      add(h, ball, "#80502c", [0, 0, 0], [14, 16, 13], undefined, "fur");
      add(h, ball, "#d9b48a", [0, -8, 10], [10.5, 8.5, 10], undefined, "fur");
      add(h, ball, "#1c110a", [0, -4, 19], [4.6, 3.4, 3], undefined, "gloss");
      eyes(h, 6, 4, 10.6); brows(h, 6.4, 9.4, 11.4, "#2c1b10", 0.42);
      for (const i of [-1, 1]) {
        add(h, ball, "#80502c", [i * 18, 9, -1], [9, 4, 3], [0, 0, i * 0.35], "fur");
        const horn = (x, y, l, a) => add(h, capsule(2, 1), "#e3c48a", [i * x, y, -2], [1, l, 1], [0, 0, -i * a], "wood");
        horn(11, 21, 4.6, 0.5); horn(21, 37, 4.4, 0.75); horn(23, 29, 3, 1.45); horn(18, 41, 3, -0.4);
      }
      add(b, tube, "#c0182a", [0, 79, 0], [14, 9, 13]);
      add(b, box, "#c0182a", [11, 64, 15], [9, 27, 3.4], [0.1, 0, 0.12]);
    } },
    spinner: { suit: "#efeadb", hand: "#8d5a3b", shoe: "#f4f7fb", width: 21, size: 0.95, dress(b, h) {
      add(b, tube, "#7c2439", [0, 50, 0], [20.8, 5.5, 17.6], undefined, "leather");
      add(h, ball, "#8d5a3b", [0, 0, 0], [13, 13.5, 12.4], undefined, "skin");
      eyes(h, 5, 2.4, 10.8); brows(h, 5, 7.2, 11.4, "#e9eef6", -0.12);
      add(h, ball, "#7f4e32", [0, -1, 13], [3, 3, 3], undefined, "skin");
      for (const i of [-1, 1]) { add(h, ball, "#eef2f8", [i * 6, -5.4, 12], [7.4, 3, 3.2], [0, 0, i * -0.2], "fur"); add(h, ball, "#eef2f8", [i * 13, -3, 9], [3, 2.2, 2.2], [0, 0, i * 0.6], "fur"); }
      add(h, tube, "#efeadb", [0, 8.5, 0], [24, 2, 22]);
      add(h, ball, "#efeadb", [0, 12, 0], [13.6, 12, 13]);
      add(h, tube, "#7c2439", [0, 11, 0], [13.9, 4, 13.3]);
    } },
    quick: { suit: "#eea81f", leg: "#1a3a78", hand: "#c68c62", shoe: "#f4f7fb", width: 17, size: 1.15, dress(b, h) {
      for (const [x, y, r] of [[3, 69, -0.5], [-1, 60, 0.9], [-4, 51, -0.5]]) add(b, box, "#1a3a78", [x, y, 13.4], [5.5, 13, 4], [0, 0, r]);
      add(h, ball, "#c68c62", [0, 0, 0], [13, 13.5, 12.4], undefined, "skin");
      for (let i = 0; i < 13; i++) { const a = i / 13 * Math.PI * 2, c = i % 2 ? 0.95 : 0.55; add(h, cone, "#3aa5ec", [Math.sin(a) * 9, 13, Math.cos(a) * 9 - 2], [5, 21, 5], [Math.cos(a) * c, 0, -Math.sin(a) * c], "hair"); }
      add(h, cone, "#3aa5ec", [0, 18, -2], [6, 26, 6], undefined, "hair");
      add(h, tube, "#c0182a", [0, 8, 0], [13.2, 5, 12.8]);
      eyes(h, 5, 0.6, 10.8); brows(h, 5, 4.8, 12, "#1d3f63", 0.4);
      add(h, ball, "#b87c54", [0, -3, 12.6], [2.6, 2.6, 2.8], undefined, "skin");
      add(h, box, "#5c2a22", [0, -7.4, 10.8], [7, 1.4, 2], undefined, "skin");
    } },
    fox: { suit: "#5a3aa8", hand: "#15181f", shoe: "#15181f", width: 17, size: 1, dress(b, h) {
      add(b, box, "#f4f7fb", [0, 70, 14], [9, 17, 4], [-0.2, 0, 0]);
      add(b, cone, "#e23d5a", [0, 65, 17], [3.6, 20, 2.4], [2.94, 0, 0]);
      add(b, capsule(8, 22), "#de6a20", [-17, 34, -17], [1, 1, 1], [-0.6, 0, 1], "fur"); add(b, ball, "#f4f7fb", [-31, 42, -25], [8, 8, 8], undefined, "fur");
      add(h, ball, "#de6a20", [0, 0, 0], [15, 13.5, 12.6], undefined, "fur");
      add(h, cone, "#de6a20", [0, -5, 13], [8.6, 18, 7], [Math.PI / 2, 0, 0], "fur");
      for (const i of [-1, 1]) { add(h, ball, "#f4f7fb", [i * 8, -5, 6], [7.4, 6.4, 7], undefined, "fur"); add(h, cone, "#de6a20", [i * 9.5, 16, 0], [6, 19, 4], [0, 0, i * -0.22], "fur"); add(h, cone, "#2a1712", [i * 9.5, 15, 2], [3.4, 13, 3], [0, 0, i * -0.22], "fur"); add(h, ball, "#06070b", [i * 6.2, 2.4, 10.6], [6.4, 4.2, 3.4], undefined, "glass"); }
      add(h, box, "#06070b", [0, 3.4, 13], [5, 1.6, 1.6], undefined, "glass");
      add(h, ball, "#10131c", [0, -4, 22], [3, 2.6, 2.6], undefined, "gloss");
    } },
  };

  function bowler(name) {
    const look = LOOKS[name], root = new THREE.Group(), body = pivot(root, 0, 0), head = pivot(body, 0, 98), finish = look.finish ?? "cloth";
    const legs = [-1, 1].map((i) => { const leg = pivot(root, i * 8, 44); add(leg, capsule(6.6, 26), look.leg ?? look.suit, [0, -19, 0], undefined, undefined, finish); add(leg, ball, look.shoe, [0, -38, 3.5], [7.4, 6, 11], undefined, "leather"); return leg; });
    add(body, ball, look.suit, [0, 60, 0], [look.width, 27, look.width * 0.84], undefined, finish);
    const arms = [-1, 1].map((i) => { const arm = pivot(body, i * (look.width - 1), 77); add(arm, capsule(5.4, 24), look.suit, [0, -15, 0], undefined, undefined, finish); arm.hand = add(arm, ball, look.hand, [0, -32, 0], [6, 6, 6], undefined, "skin"); return arm; });
    look.dress(body, head);
    root.scale.setScalar(look.size);
    return { root, body, head, legs, arms };
  }

  /** Seen from behind: his face is the bowler's business. */
  function batter(christmas) {
    const shirt = christmas ? "#176a40" : "#e07a26", root = new THREE.Group(), body = pivot(root, 0, 0);
    for (const i of [-1, 1]) {
      const leg = pivot(root, i * 12, 58); leg.rotation.z = i * 0.1;
      add(leg, capsule(8, 36), "#eef2f8", [0, -25, 0]);
      for (let j = 0; j < 4; j++) add(leg, new THREE.TorusGeometry(8.6, 1, 6, 18), "#8ea0bd", [0, -12 - j * 9, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
      add(leg, box, "#f6f8fb", [0, -28, -8], [15, 42, 5]);
      add(leg, ball, "#f4f7fb", [0, -54, -3], [8, 6, 12], undefined, "leather");
    }
    add(body, ball, "#eef2f8", [0, 64, 0], [19, 14, 14]);
    add(body, new THREE.CylinderGeometry(22, 17.5, 40, 24), shirt, [0, 84, 0], [1, 1, 0.74]);
    add(body, ball, shirt, [0, 103, 0], [23.5, 12, 16.4]);
    add(body, tube, "#8d5a3b", [1, 114, 0], [6, 10, 6], undefined, "skin");
    const back = document.createElement("canvas"); back.width = back.height = 128;
    const pen = back.getContext("2d"); pen.fillStyle = "#ffffff"; pen.font = "800 104px 'Trebuchet MS', Arial, sans-serif"; pen.textAlign = "center"; pen.textBaseline = "middle"; pen.fillText("11", 64, 70);
    const number = new THREE.Mesh(new THREE.CylinderGeometry(22.6, 19, 27, 16, 1, true, -0.62, 1.24), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(back), transparent: true, roughness: 0.8 })); number.material.map.colorSpace = THREE.SRGBColorSpace; number.position.set(0, 88, 0); number.scale.z = 0.76; body.add(number);
    if (christmas) for (const y of [70, 72.6]) add(body, new THREE.TorusGeometry(18.6, 1, 6, 28), "#f4f7fb", [0, y, 0], [1, 0.76, 1], [Math.PI / 2, 0, 0]);
    const head = pivot(body, 2, 128);
    add(head, ball, "#8d5a3b", [0, 0, 0], [14, 14.5, 14], undefined, "skin");
    if (christmas) {
      add(head, cone, "#c0182a", [-4, 23, 3], [14, 31, 14], [0.3, 0, 0.4]); add(head, tube, "#f4f7fb", [0, 9, 0], [16, 7, 16], undefined, "fur"); add(head, ball, "#f4f7fb", [-11, 35, 8], [5.4, 5.4, 5.4], undefined, "fur");
    } else { add(head, ball, "#1a3a78", [0, 3, 0], [16, 15.5, 16.5], undefined, "gloss"); add(head, box, "#1a3a78", [0, 2, -17], [22, 3, 10], undefined, "gloss"); }
    const shoulders = [-1, 1].map((i) => new THREE.Vector3(i * 19, 106, -2)), bones = shoulders.map(() => bone(body, 6, shirt));
    const bat = pivot(body, 28, 76, -8);
    add(bat, capsule(2.8, 24), "#22262f", [0, 2, 0], undefined, undefined, "leather");
    add(bat, box, "#ffffff", [0, -45, 0], [16, 62, 6], undefined, "wood"); add(bat, box, "#ffffff", [0, -48, 3.6], [6, 54, 4], [0, 0, 0], "wood");
    add(bat, box, "#c0182a", [0, -24, 0], [16.6, 6, 6.6]);
    for (const y of [-5, 6]) add(bat, ball, "#f4f7fb", [0, y, 0], [7, 6, 7], undefined, "leather");
    /** `swing` runs from -1 (left) through 0 (waiting) to 1 (right). */
    const pose = (swing, breath) => {
      const s = Math.abs(swing);
      body.rotation.set(-0.1 * s, -swing * 0.55, -swing * 0.06);
      body.position.y = breath;
      bat.position.set(28 + swing * 16 - (swing < 0 ? s * 24 : 0), 78 + s * 8, -8 - s * 12);
      bat.rotation.set(0.1 + s * 0.65, swing * 0.5, swing === 0 ? 0.12 : swing * 1.62);
      bones.forEach((set, i) => set(shoulders[i], bat.position));
    };
    pose(0, 0);
    return { root, pose };
  }
  return { bowler, batter, add, box, ball, tube, cone };
}
