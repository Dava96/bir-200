import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import {
  ACESFilmicToneMapping,
  AmbientLight,
  DirectionalLight,
  MathUtils,
  OrthographicCamera,
  PMREMGenerator,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildPedal, type PedalDisplay, type PedalKey } from './pedalModel';
import { media } from './showcaseData';

export type PedalPose = {
  yaw: number;
  pitch: number;
  roll: number;
  shiftX: number;
  shiftY: number;
  scale: number;
};
type Props = {
  display: PedalDisplay;
  pose?: RefObject<PedalPose>;
  interactive?: boolean;
  highlight?: PedalKey;
  turns?: Partial<Record<PedalKey, number>>;
  onPress?: (key: PedalKey) => void;
};

const idlePose: PedalPose = {
  yaw: -0.08,
  pitch: -0.07,
  roll: 0,
  shiftX: 0,
  shiftY: -0.03,
  scale: 0.96,
};

const yawLimit = MathUtils.degToRad(15);
const pitchLimit = MathUtils.degToRad(9);
const keyStep = MathUtils.degToRad(5);
const dragThreshold = 4;
const nameRollTime = 110;

function adjustTilt(tilt: { yaw: number; pitch: number }, yaw: number, pitch: number) {
  tilt.yaw = MathUtils.clamp(tilt.yaw + yaw, -yawLimit, yawLimit);
  tilt.pitch = MathUtils.clamp(tilt.pitch + pitch, -pitchLimit, pitchLimit);
}

export function PedalScene(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(props);
  const tilt = useRef({ yaw: idlePose.yaw, pitch: idlePose.pitch });
  const onTiltKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const deltas = {
      ArrowLeft: [-keyStep, 0],
      ArrowRight: [keyStep, 0],
      ArrowUp: [0, -keyStep],
      ArrowDown: [0, keyStep],
    } as const;
    if (!Object.hasOwn(deltas, event.key)) return;
    event.preventDefault();
    const [yaw, pitch] = deltas[event.key as keyof typeof deltas];
    adjustTilt(tilt.current, yaw, pitch);
  };
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    current.current = props;
  }, [props]);

  useEffect(() => {
    const surface = host.current;
    if (!surface) return;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    } catch {
      setFallback(true);
      return;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    surface.appendChild(renderer.domElement);
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    const scene = new Scene();
    const camera = new OrthographicCamera(-4, 4, 4, -4, 0.1, 70);
    camera.position.z = 18;
    const environmentScene = new RoomEnvironment();
    const reflections = new PMREMGenerator(renderer);
    const environment = reflections.fromScene(environmentScene, 0.045);
    scene.environment = environment.texture;
    scene.environmentIntensity = 0.76;
    environmentScene.dispose();
    reflections.dispose();
    scene.add(new AmbientLight('#b8c1de', 0.45));
    const keyLight = new DirectionalLight('#e3e8ff', 2.6);
    keyLight.position.set(-4, 4, 5);
    scene.add(keyLight);
    const fillLight = new DirectionalLight('#ab98ff', 1.3);
    fillLight.position.set(4, 2, 1);
    scene.add(fillLight);
    const edgeLight = new DirectionalLight('#c6def6', 1.7);
    edgeLight.position.set(1, -3, 0.7);
    scene.add(edgeLight);

    const model = buildPedal();
    scene.add(model.group);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const ray = new Raycaster();
    const pointer = new Vector2();
    let visible = true;
    let frame = 0;
    let lastDisplay: PedalDisplay | undefined;
    let previousTurn = 0;
    let nameRoll: { from: string; direction: -1 | 1; start: number } | undefined;
    let hovered: PedalKey | undefined;
    let pressed: PedalKey | undefined;
    let contextLost = false;
    let drag: { id: number; x: number; y: number; moved: boolean; key?: PedalKey } | undefined;
    const pressHome = new Map([...model.pressables].map(([key, part]) => [key, part.position.z]));
    let lastTime = 0;

    function fit() {
      const width = Math.max(1, surface!.clientWidth);
      const height = Math.max(1, surface!.clientHeight);
      const aspect = width / height;
      const verticalRange = Math.max(6.47, 4.8 / aspect);
      camera.left = (-verticalRange * aspect) / 2;
      camera.right = -camera.left;
      camera.top = verticalRange / 2;
      camera.bottom = -camera.top;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
    }

    function render(now: number) {
      frame = 0;
      if (contextLost) return;
      const config = current.current;
      const pose = config.pose?.current ?? idlePose;
      const dt = lastTime === 0 ? 1 : Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      function settle(currentAngle: number, targetAngle: number) {
        return motion.matches ? targetAngle : MathUtils.damp(currentAngle, targetAngle, 15, dt);
      }
      const angles = config.interactive ? tilt.current : pose;
      model.group.rotation.x = settle(model.group.rotation.x, angles.pitch);
      model.group.rotation.y = settle(model.group.rotation.y, angles.yaw);
      model.group.rotation.z = pose.roll;
      model.group.position.set(pose.shiftX * camera.right, pose.shiftY * camera.top, 0);
      model.group.scale.setScalar(pose.scale);

      const display = config.display;
      const changed =
        !lastDisplay ||
        display.line !== lastDisplay.line ||
        display.heading !== lastDisplay.heading ||
        display.footer !== lastDisplay.footer ||
        display.cursor !== lastDisplay.cursor;
      if (changed) {
        const turn = config.turns?.amp ?? 0;
        if (
          !motion.matches &&
          display.cursor !== undefined &&
          lastDisplay?.cursor === display.cursor &&
          lastDisplay.line[display.cursor] !== display.line[display.cursor]
        ) {
          nameRoll = {
            from: lastDisplay.line[display.cursor] ?? ' ',
            direction: turn > previousTurn ? 1 : -1,
            start: now,
          };
        } else {
          nameRoll = undefined;
          model.setDisplay(display);
        }
        previousTurn = turn;
        lastDisplay = display;
      }

      if (nameRoll) {
        const roll = Math.min(1, (now - nameRoll.start) / nameRollTime);
        model.setDisplay(display, { ...nameRoll, roll });
        if (roll === 1) nameRoll = undefined;
      }

      model.accents.forEach((material, id) => {
        material.opacity = id === config.highlight ? 1 : id === hovered ? 0.82 : 0;
        material.color.setHex(id === config.highlight ? 0xf8cb76 : 0x887fac);
      });
      model.knobs.forEach((knob, id) => {
        knob.rotation.z = settle(knob.rotation.z, -(config.turns?.[id] ?? 0) * 0.28);
      });
      model.pressables.forEach((part, id) => {
        const rest = pressHome.get(id) ?? 0;
        part.position.z = settle(part.position.z, id === pressed ? rest - 0.044 : rest);
      });
      renderer.render(scene, camera);
      if (visible) frame = requestAnimationFrame(render);
    }

    function findKey(event: PointerEvent): PedalKey | undefined {
      const box = canvas.getBoundingClientRect();
      pointer.set(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        (-(event.clientY - box.top) / box.height) * 2 + 1
      );
      ray.setFromCamera(pointer, camera);
      return ray.intersectObjects(model.hitTargets)[0]?.object.userData.key;
    }

    function move(event: PointerEvent) {
      if (!current.current.interactive) return;
      if (drag?.id === event.pointerId) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) < dragThreshold) return;
        drag.moved = true;
        pressed = undefined;
        hovered = undefined;
        const span = Math.max(160, Math.min(canvas.clientWidth, 380));
        adjustTilt(tilt.current, (dx / span) * 0.64, (dy / span) * 0.44);
        drag.x = event.clientX;
        drag.y = event.clientY;
        canvas.style.cursor = 'grabbing';
      } else if (event.pointerType === 'mouse') {
        hovered = findKey(event);
        canvas.style.cursor = hovered ? 'pointer' : 'grab';
      }
    }

    function down(event: PointerEvent) {
      if (!current.current.interactive || event.button !== 0 || drag || !event.isPrimary) return;
      const hit = findKey(event);
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false, key: hit };
      pressed = hit;
      canvas.setPointerCapture(event.pointerId);
    }

    function up(event: PointerEvent) {
      if (drag?.id !== event.pointerId) return;
      const box = canvas.getBoundingClientRect();
      const inside =
        event.clientX >= box.left &&
        event.clientX <= box.right &&
        event.clientY >= box.top &&
        event.clientY <= box.bottom;
      const key = drag.key;
      const stationary =
        !drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < dragThreshold;
      const activate = inside && stationary && key && key === findKey(event);
      cancel();
      if (activate) current.current.onPress?.(key);
    }

    function leave() {
      hovered = undefined;
    }

    function cancel() {
      drag = undefined;
      pressed = undefined;
      hovered = undefined;
      canvas.style.cursor = 'grab';
    }

    function lostContext(event: Event) {
      event.preventDefault();
      contextLost = true;
      visible = false;
      cancelAnimationFrame(frame);
      frame = 0;
      setFallback(true);
    }

    const onResize = new ResizeObserver(fit);
    onResize.observe(surface);
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame && !contextLost) frame = requestAnimationFrame(render);
      if (!visible && frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    });
    observer.observe(surface);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', cancel);
    canvas.addEventListener('lostpointercapture', cancel);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('webglcontextlost', lostContext);
    fit();
    frame = requestAnimationFrame(render);
    void document.fonts.load('600 52px "IBM Plex Mono"').then(() => {
      lastDisplay = undefined;
    });

    return () => {
      visible = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      onResize.disconnect();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', cancel);
      canvas.removeEventListener('lostpointercapture', cancel);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('webglcontextlost', lostContext);
      model.dispose();
      environment.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <div
      ref={host}
      className={props.interactive ? 'pedal-canvas pedal-canvas-interactive' : 'pedal-canvas'}
      data-no-webgl={fallback || undefined}
    >
      {props.interactive && !fallback ? (
        <div className="pedal-rotation-controls" role="group" aria-label="Pedal viewing angle">
          <button
            type="button"
            className="pedal-tilt-button"
            aria-label="Rotate pedal left"
            onKeyDown={onTiltKey}
            onClick={() => adjustTilt(tilt.current, -keyStep, 0)}
          >
            <span aria-hidden="true">←</span>
          </button>
          <span aria-hidden="true">Drag to tilt</span>
          <button
            type="button"
            className="pedal-tilt-button"
            aria-label="Rotate pedal right"
            onKeyDown={onTiltKey}
            onClick={() => adjustTilt(tilt.current, keyStep, 0)}
          >
            <span aria-hidden="true">→</span>
          </button>
        </div>
      ) : null}
      {fallback ? (
        <img
          src={media('ir200-front.webp')}
          alt="BOSS IR-200 front panel"
          width={245}
          height={330}
        />
      ) : null}
    </div>
  );
}
