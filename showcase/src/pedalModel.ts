import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SRGBColorSpace,
  TorusGeometry,
  type Material,
} from 'three';
import type { NameLCDFrame } from './lcdSequence';
import { nameLCDHeight, nameLCDWidth, paintNameLCD } from './nameLCD';

export type PedalKey = 'amp' | 'cabinet' | 'ambience' | 'memory' | 'menu' | 'exit';
export type PedalDisplay = { heading?: string; line: string; footer?: string; cursor?: number };

const width = 4.04;
const height = 5.52;
const faceZ = 0.62;
const heelSlope = (y: number) => Math.max(0, -0.8 - y) * 0.095;

function roundedShape(w: number, h: number, r: number) {
  const x = w / 2;
  const y = h / 2;
  const s = new Shape();
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}

function panelTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 808;
  canvas.height = 1104;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 620, 1030);
  gradient.addColorStop(0, '#2d3035');
  gradient.addColorStop(0.65, '#202429');
  gradient.addColorStop(1, '#181b20');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.roundRect(0, 0, 808, 1104, 17);
  ctx.fill();

  const pixels = ctx.getImageData(0, 0, 808, 1104);
  let seed = 25219;
  for (let index = 0; index < pixels.data.length; index += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const grain = Math.round((seed / 4294967295 - 0.5) * 30);
    pixels.data[index] += grain;
    pixels.data[index + 1] += grain;
    pixels.data[index + 2] += grain;
  }
  ctx.putImageData(pixels, 0, 0);

  const tread = ctx.createLinearGradient(0, 716, 0, 1100);
  tread.addColorStop(0, '#0d10131f');
  tread.addColorStop(0.09, '#0b0e135f');
  tread.addColorStop(1, '#10131639');
  ctx.fillStyle = tread;
  ctx.fillRect(3, 712, 802, 385);

  function print(
    label: string,
    x: number,
    y: number,
    size: number,
    weight = 760,
    align: CanvasTextAlign = 'center'
  ) {
    ctx.fillStyle = '#edf0ea';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.font = weight + ' ' + size + 'px "Inter Variable", Arial, sans-serif';
    ctx.fillText(label, x * 200 + 404, 552 - y * 200);
  }

  print('MEMORY', 1.35, 2.36, 24);
  print('(ENTER : PUSH)', 1.35, 2.2, 12);
  print('AMP', -1.41, 1.06, 23);
  print('CABINET', -0.47, 1.06, 22);
  print('AMBIENCE', 0.48, 1.06, 22);
  print('MENU', 1.18, 1.14, 16);
  print('EXIT', 1.74, 1.14, 16);
  print('└  WRITE  ┘', 1.46, 0.63, 14);
  print('EDIT: PUSH', 1.44, 0.37, 12);
  print('ON/OFF: HOLD', 1.44, 0.25, 12);
  ['GAIN', 'LEVEL', 'BASS', 'MIDDLE', 'TREBLE'].forEach((label, i) => {
    const x = -1.57 + 0.79 * i;
    print(label, x, 0.16, 21);
    print('·     ·', x, -0.51, 24);
  });
  print('BOSS', -1.79, -0.82, 39, 900, 'left');
  print('AMP &', 0.38, -0.76, 19, 820, 'right');
  print('IR CABINET', 0.38, -0.88, 19, 820, 'right');
  print('IR-200', 1.11, -0.82, 44, 900);
  print('▼', -1.28, -1.79, 24);
  print('▲', 1.28, -1.79, 24);
  print('BYPASS', 0, -2.38, 15);
  ctx.strokeStyle = '#dce4dc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(149, 1049);
  ctx.lineTo(659, 1049);
  ctx.stroke();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function brushedTexture() {
  const canvas = document.createElement('canvas');
  const size = 256;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(size, size);
  let seed = 26431;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const offset = (y * size + x) * 4;
      const radius = Math.hypot(x - 128, y - 128);
      const theta = Math.atan2(y - 128, x - 128);
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const grain = (seed / 4294967295 - 0.5) * 12;
      const sweep = Math.abs(Math.cos(theta - 0.64));
      const tone =
        71 +
        151 * Math.pow(sweep, 12) +
        19 * Math.pow(sweep, 2) +
        8 * Math.cos(radius * 4.5) +
        4 * Math.cos(radius * 8.8) +
        grain;
      image.data.set([tone, tone + 1, tone + 2, 255], offset);
    }
  }
  ctx.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export function buildPedal() {
  const group = new Group();
  const hitTargets: Mesh[] = [];
  const accents = new Map<PedalKey, MeshBasicMaterial>();
  const knobs = new Map<PedalKey, Group>();
  const pressables = new Map<PedalKey, Group>();
  const cast = new MeshStandardMaterial({ color: '#15191d', roughness: 0.65, metalness: 0.52 });
  const rim = new MeshStandardMaterial({ color: '#16191d', roughness: 0.35, metalness: 0.35 });
  const ringMetal = new MeshStandardMaterial({
    color: '#b4b8ba',
    roughness: 0.28,
    metalness: 0.85,
  });
  const darkMetal = new MeshStandardMaterial({
    color: '#2c2e31',
    roughness: 0.34,
    metalness: 0.75,
  });
  const brushed = brushedTexture();
  const ridgeGeometry = new BoxGeometry(0.013, 0.017, 0.165);
  const knurl = new MeshStandardMaterial({ color: '#525457', roughness: 0.43, metalness: 0.64 });
  const knobFace = new MeshStandardMaterial({ map: brushed, roughness: 0.32, metalness: 0.42 });
  const buttonFace = new MeshStandardMaterial({
    color: '#17191e',
    roughness: 0.75,
    metalness: 0.12,
  });
  const shade = new MeshBasicMaterial({ color: '#080a0e' });
  const ringOff = new MeshBasicMaterial({ color: '#887fac', transparent: true, opacity: 0 });
  const silk = panelTexture();
  const panel = new MeshStandardMaterial({
    map: silk,
    color: new Color('#ffffff'),
    roughness: 0.84,
    metalness: 0.1,
    transparent: true,
    alphaTest: 0.35,
  });

  function add<G extends ConstructorParameters<typeof Mesh>[0], M extends Material>(
    geometry: G,
    surface: M,
    x = 0,
    y = 0,
    z = 0,
    parent = group
  ) {
    const mesh = new Mesh(geometry, surface);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  const enclosure = add(
    new ExtrudeGeometry(roundedShape(width - 0.12, height - 0.12, 0.13), {
      depth: 1.03,
      bevelEnabled: true,
      bevelSize: 0.06,
      bevelThickness: 0.06,
      bevelSegments: 3,
      steps: 1,
    }),
    cast,
    0,
    0,
    -0.47
  );
  enclosure.name = 'Die-cast enclosure';
  const castVertices = enclosure.geometry.attributes.position;
  for (let vertex = 0; vertex < castVertices.count; vertex++) {
    const depth = castVertices.getZ(vertex);
    const front = Math.min(1, Math.max(0, (depth - 0.5) / 0.54));
    castVertices.setZ(vertex, depth - heelSlope(castVertices.getY(vertex)) * front);
  }
  enclosure.geometry.computeVertexNormals();

  add(
    new ExtrudeGeometry(roundedShape(width - 0.13, height - 0.14, 0.14), {
      depth: 0.08,
      bevelEnabled: true,
      bevelSize: 0.026,
      bevelThickness: 0.025,
      bevelSegments: 2,
    }),
    rim,
    0,
    0,
    -0.59
  );
  const face = new PlaneGeometry(width - 0.03, height - 0.03, 1, 42);
  const faceVertices = face.attributes.position;
  for (let vertex = 0; vertex < faceVertices.count; vertex++) {
    faceVertices.setZ(vertex, -heelSlope(faceVertices.getY(vertex)));
  }
  face.computeVertexNormals();
  add(face, panel, 0, 0, faceZ + 0.012);

  function cylinder(
    radius: number,
    bottom: number,
    length: number,
    surface: Material,
    x: number,
    y: number,
    z: number,
    parent = group
  ) {
    const object = add(new CylinderGeometry(radius, bottom, length, 40), surface, x, y, z, parent);
    object.rotation.x = Math.PI / 2;
    return object;
  }

  function hotspot(mesh: Mesh, key: PedalKey) {
    mesh.userData.key = key;
    hitTargets.push(mesh);
  }

  function knob(x: number, y: number, radius: number, key?: PedalKey, marker = false) {
    const part = new Group();
    part.position.set(x, y, faceZ);
    group.add(part);
    cylinder(radius * 1.15, radius * 1.17, 0.045, shade, 0, 0, 0.035, part);
    cylinder(radius * 1.055, radius * 1.08, 0.038, ringMetal, 0, 0, 0.071, part);
    const rotary = new Group();
    part.add(rotary);
    const grip = cylinder(radius, radius * 1.025, 0.18, darkMetal, 0, 0, 0.174, rotary);
    cylinder(radius * 0.996, radius * 1.013, 0.017, darkMetal, 0, 0, 0.094, rotary);
    const bevel = cylinder(radius * 0.955, radius * 1.015, 0.04, ringMetal, 0, 0, 0.277, rotary);
    const top = add(new CircleGeometry(radius * 0.947, 64), knobFace, 0, 0, 0.298, rotary);
    const flutes = marker ? 44 : 56;
    const ridges = new InstancedMesh(ridgeGeometry, knurl, flutes);
    const placement = new Matrix4();
    for (let index = 0; index < flutes; index++) {
      const theta = (index / flutes) * Math.PI * 2;
      placement.makeRotationZ(theta);
      placement.setPosition(
        Math.cos(theta) * radius * 1.006,
        Math.sin(theta) * radius * 1.006,
        0.174
      );
      ridges.setMatrixAt(index, placement);
    }
    rotary.add(ridges);
    if (marker) {
      add(new CircleGeometry(radius / 8.5, 20), shade, 0, radius * 0.72, 0.3, rotary);
    }
    if (key) {
      hotspot(grip, key);
      hotspot(bevel, key);
      hotspot(top, key);
      knobs.set(key, rotary);
      pressables.set(key, rotary);
      const halo = add(
        new TorusGeometry(radius * 1.16, 0.012, 6, 48),
        ringOff.clone(),
        0,
        0,
        0.055,
        part
      );
      accents.set(key, halo.material);
    }
  }

  knob(1.36, 1.77, 0.345, 'memory');
  knob(-1.41, 0.64, 0.345, 'amp');
  knob(-0.47, 0.64, 0.345, 'cabinet');
  knob(0.48, 0.64, 0.345, 'ambience');
  for (let i = 0; i < 5; i++) knob(-1.57 + i * 0.79, -0.2, 0.248, undefined, true);

  for (const [x, key] of [
    [1.18, 'menu'],
    [1.74, 'exit'],
  ] as const) {
    add(
      new ExtrudeGeometry(roundedShape(0.395, 0.25, 0.062), {
        depth: 0.022,
        bevelEnabled: false,
      }),
      shade,
      x,
      0.91,
      faceZ + 0.018
    );
    const button = new Group();
    button.position.set(x, 0.91, faceZ + 0.042);
    group.add(button);
    const cap = add(
      new ExtrudeGeometry(roundedShape(0.3, 0.154, 0.036), {
        depth: 0.056,
        bevelEnabled: true,
        bevelSize: 0.016,
        bevelThickness: 0.012,
        bevelSegments: 3,
      }),
      buttonFace,
      0,
      0,
      0,
      button
    );
    hotspot(cap, key);
    pressables.set(key, button);
    accents.set(
      key,
      add(new BoxGeometry(0.244, 0.012, 0.002), ringOff.clone(), x, 0.995, faceZ + 0.118).material
    );
  }

  const footPlane = faceZ - heelSlope(-2.12);
  for (const x of [-1.28, 1.28]) {
    cylinder(0.32, 0.34, 0.075, darkMetal, x, -2.12, footPlane + 0.044);
    cylinder(0.275, 0.3, 0.1, ringMetal, x, -2.12, footPlane + 0.13);
    cylinder(0.184, 0.18, 0.25, darkMetal, x, -2.12, footPlane + 0.23);
    cylinder(0.215, 0.217, 0.11, ringMetal, x, -2.12, footPlane + 0.38);
    add(new CircleGeometry(0.186, 32), knobFace, x, -2.12, footPlane + 0.437);
  }

  const jacks = [-1.5, -0.83, -0.16, 0.53, 1.38];
  jacks.forEach((x) => {
    add(new CylinderGeometry(0.22, 0.22, 0.095, 6), ringMetal, x, 2.78, -0.06);
    add(new CylinderGeometry(0.162, 0.171, 0.14, 28), ringMetal, x, 2.87, -0.06);
    const opening = add(new TorusGeometry(0.111, 0.022, 8, 18), darkMetal, x, 2.94, -0.06);
    opening.rotation.x = -Math.PI / 2;
    add(new CylinderGeometry(0.1, 0.1, 0.015, 24), shade, x, 2.941, -0.06);
  });

  for (const [x, y, z] of [
    [-2.01, 1.15, -0.02],
    [-2.01, 0.56, -0.02],
    [2.01, 1.25, -0.024],
    [2.01, 0.68, -0.024],
  ]) {
    const socket = add(new CylinderGeometry(0.135, 0.143, 0.055, 24), ringMetal, x, y, z);
    socket.rotation.z = Math.PI / 2;
    const hole = add(new CircleGeometry(0.087, 24), shade, x + Math.sign(x) * 0.031, y, z);
    hole.rotation.y = (Math.sign(x) * Math.PI) / 2;
  }
  add(new BoxGeometry(0.058, 0.23, 0.101), ringMetal, -2.013, -0.23, -0.028);
  add(new BoxGeometry(0.065, 0.17, 0.056), shade, -2.02, -0.23, -0.028);

  for (const [x, y] of [
    [-1.86, 2.6],
    [1.86, 2.6],
    [-1.86, -2.57],
    [1.86, -2.57],
  ]) {
    const screwPlane = faceZ - heelSlope(y);
    cylinder(0.052, 0.053, 0.018, ringMetal, x, y, screwPlane + 0.014);
    add(new BoxGeometry(0.057, 0.01, 0.004), shade, x, y, screwPlane + 0.025).rotation.z = 0.5;
    add(new BoxGeometry(0.057, 0.01, 0.004), shade, x, y, screwPlane + 0.025).rotation.z =
      0.5 + Math.PI / 2;
  }

  const lcdX = -0.44;
  const lcdY = 1.73;
  add(new BoxGeometry(2.78, 1.19, 0.058), rim, lcdX, lcdY, faceZ + 0.026);
  add(new BoxGeometry(2.64, 1.06, 0.035), shade, lcdX, lcdY, faceZ + 0.061);
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 768;
  lcdCanvas.height = 256;
  const lcdTexture = new CanvasTexture(lcdCanvas);
  lcdTexture.colorSpace = SRGBColorSpace;
  const lcd = add(
    new PlaneGeometry(2.48, 0.83),
    new MeshBasicMaterial({ map: lcdTexture, toneMapped: false }),
    lcdX,
    lcdY,
    faceZ + 0.087
  );

  function setDisplay(
    display: PedalDisplay,
    change?: Pick<NameLCDFrame, 'from' | 'roll' | 'direction'>
  ) {
    const ctx = lcdCanvas.getContext('2d')!;
    if (display.cursor !== undefined) {
      ctx.setTransform(
        lcdCanvas.width / nameLCDWidth,
        0,
        0,
        lcdCanvas.height / nameLCDHeight,
        0,
        0
      );
      paintNameLCD(ctx, {
        text: display.line,
        cursor: display.cursor,
        from: change?.from ?? '',
        roll: change?.roll ?? 1,
        direction: change?.direction ?? 1,
      });
      ctx.resetTransform();
      lcdTexture.needsUpdate = true;
      return;
    }
    const glass = ctx.createLinearGradient(0, 0, 768, 256);
    glass.addColorStop(0, '#7052d6');
    glass.addColorStop(0.44, '#5335ab');
    glass.addColorStop(1, '#382778');
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, 768, 256);
    ctx.fillStyle = '#1c125e25';
    for (let row = 1; row < 256; row += 4) ctx.fillRect(0, row, 768, 1);
    ctx.fillStyle = '#f3eeff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = display.heading ? 'left' : 'center';
    ctx.font = '600 52px "IBM Plex Mono", monospace';
    ctx.fillText(display.line, display.heading ? 24 : 384, 126, 720);
    if (display.heading) {
      ctx.font = '600 29px "IBM Plex Mono", monospace';
      ctx.fillText(display.heading, 24, 37, 720);
      ctx.fillRect(24, 66, 720, 3);
    }
    if (display.footer) {
      ctx.font = '600 24px "IBM Plex Mono", monospace';
      ctx.fillText(display.footer, 24, 219, 720);
    }
    lcdTexture.needsUpdate = true;
  }

  function dispose() {
    const geometries = new Set<{ dispose(): void }>();
    const materials = new Set<Material>();
    group.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      geometries.add(node.geometry);
      materials.add(node.material);
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    ringOff.dispose();
    silk.dispose();
    brushed.dispose();
    lcdTexture.dispose();
  }

  return { group, lcd, hitTargets, accents, knobs, pressables, setDisplay, dispose };
}
