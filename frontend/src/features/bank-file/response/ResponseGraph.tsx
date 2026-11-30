import { useCallback, useId, useMemo, useState, type ChangeEvent, type PointerEvent } from 'react';
import { NativeSelect, SegmentedControl } from '@mantine/core';
import { useElementSize } from '@mantine/hooks';
import type {
  AmpSettings,
  CabSettings,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import type {
  Point,
  Preview,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/responsepreview';
import { useDisplayPreferences } from '../../../app/displayPreferences';
import { ampChangeControls, type AmpControl, useAmpChanges } from '../amp/useAmpChanges';
import { useResponseEstimate } from './useResponseEstimate';
import styles from './ResponseGraph.module.css';

const minimumHz = 20;
const maximumHz = 20000;
const minimumDB = -72;
const maximumDB = 36;
const frequencySpan = Math.log(maximumHz / minimumHz);
const probeSteps = 360;
const probeTickClearance = 48;
const plotInset = 38;
const probeInputStyle = { insetInlineStart: plotInset, width: `calc(100% - ${plotInset * 2}px)` };
const defaultProbe = Math.round((Math.log(1000 / minimumHz) / frequencySpan) * probeSteps);
const xTicks = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const yTicks = [36, 12, 0, -24, -48, -72];
const changeAxisStep = 6;
const views = [
  { value: 'separate', label: 'Separate curves' },
  { value: 'pathA', label: 'Path A' },
  { value: 'pathB', label: 'Path B' },
];

const linkedViews = [
  { value: 'separate', label: 'Separate curves' },
  { value: 'pathA', label: 'Combined' },
];

function hasSharedCabinet(cab: CabSettings | null) {
  return Boolean(
    cab?.linked &&
    cab.a.selection === cab.b.selection &&
    cab.a.micLevel === cab.b.micLevel &&
    cab.a.directMix === cab.b.directMix
  );
}

type View = 'separate' | 'pathA' | 'pathB' | `change:${AmpControl}`;
type TraceKey = keyof Preview;

const labels: Record<TraceKey, string> = {
  amp: 'Amp',
  cabA: 'Cab A',
  cabB: 'Cab B',
  pathA: 'Amp + Cab A',
  pathB: 'Amp + Cab B',
};
const traceStyles: Record<TraceKey, string> = {
  amp: styles.amp,
  cabA: styles.cabA,
  cabB: styles.cabB,
  pathA: styles.path,
  pathB: styles.path,
};
const changeViews = ampChangeControls.map(({ key, label }) => ({
  value: `change:${key}`,
  label: `${label} change`,
}));
const groupedViews = (base: typeof views) => [
  { group: 'Patch response', items: base },
  { group: 'Amp control change', items: changeViews },
];
const groupedPathViews = groupedViews(views);
const groupedLinkedViews = groupedViews(linkedViews);

function formatFrequency(hz: number, compact = false) {
  if (compact) {
    return hz >= 1000 ? `${hz / 1000}k` : String(hz);
  }
  return hz >= 1000
    ? `${Number((hz / 1000).toFixed(2))} kHz`
    : `${Number(hz.toFixed(hz < 100 ? 1 : 0))} Hz`;
}

function levelAt(points: Point[], hz: number) {
  let low = 0;
  let high = points.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (points[mid].hz < hz) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  const right = points[low];
  if (right?.hz === hz) {
    return right.db;
  }
  const left = points[low - 1];
  if (!left || !right || left.db === null || right.db === null) {
    return null;
  }
  const weight = Math.log(hz / left.hz) / Math.log(right.hz / left.hz);
  return left.db + (right.db - left.db) * weight;
}

function makePath(points: Point[], x: (hz: number) => number, y: (db: number) => number) {
  const commands: string[] = [];
  let connected = false;
  for (const { hz, db } of points) {
    if (hz < minimumHz || hz > maximumHz || db === null) {
      connected = false;
      continue;
    }
    const location = `${x(hz).toFixed(2)} ${y(db).toFixed(2)}`;
    commands.push((connected ? 'L' : 'M') + location);
    if (!connected) {
      commands.push(`L${location}`);
    }
    connected = true;
  }
  return commands.join(' ');
}

function signedDB(db: number) {
  return `${db > 0 ? '+' : ''}${db.toFixed(1)} dB`;
}

export function ResponseGraph({ amp, cab }: { amp: AmpSettings | null; cab: CabSettings | null }) {
  const title = useId();
  const caption = useId();
  const clip = useId();
  const [view, setView] = useState<View>('separate');
  const [probe, setProbe] = useState(defaultProbe);
  const { ref, width, height } = useElementSize<HTMLDivElement>();
  const { preview, failed } = useResponseEstimate(amp, cab);
  const { showAmpDB } = useDisplayPreferences();
  const showChangeViews = showAmpDB && amp !== null;
  const control = showChangeViews
    ? ampChangeControls.find(({ key }) => view === `change:${key}`)
    : undefined;
  const changes = useAmpChanges(control ? amp : null);
  const change = control ? changes?.changes?.[control.key] : undefined;

  const windowWidth = width || 540;
  const windowHeight = height || 150;
  const left = plotInset;
  const right = windowWidth - left;
  const top = 13;
  const bottom = windowHeight - 24;
  const x = (hz: number) => left + (Math.log(hz / minimumHz) / frequencySpan) * (right - left);
  const hz =
    probe === probeSteps ? maximumHz : minimumHz * Math.exp((probe / probeSteps) * frequencySpan);
  const probeX = x(hz);
  const probeTagStyle = useMemo(() => ({ left: probeX }), [probeX]);
  const frequencyLabel = formatFrequency(hz);
  const linked = hasSharedCabinet(cab);
  const pathView = view === 'pathA' || view === 'pathB' ? view : 'separate';
  const activeView = linked && pathView === 'pathB' ? 'pathA' : pathView;
  const baseViews = linked ? linkedViews : views;
  const separateKeys: TraceKey[] = linked ? ['amp', 'cabA'] : ['amp', 'cabA', 'cabB'];
  const keys = activeView === 'separate' ? separateKeys : [activeView];
  const combinedTraces = keys.map((key) => {
    const points = preview?.[key].points ?? [];
    return {
      key,
      points,
      note: preview?.[key].note,
      color: traceStyles[key],
      label:
        linked && key === 'cabA'
          ? 'Cab A/B'
          : linked && key === 'pathA'
            ? 'Amp + Cab A/B'
            : labels[key],
      db: levelAt(points, hz),
    };
  });
  const changePoints = change?.trace.points ?? [];
  let changeExtent = changeAxisStep;
  for (const point of changePoints) {
    if (point.db !== null && point.hz >= minimumHz && point.hz <= maximumHz) {
      changeExtent = Math.max(changeExtent, Math.abs(point.db));
    }
  }
  const changeLimit = Math.ceil(changeExtent / changeAxisStep) * changeAxisStep;
  const lowDB = control ? -changeLimit : minimumDB;
  const highDB = control ? changeLimit : maximumDB;
  const ticks = control ? [highDB, highDB / 2, 0, lowDB / 2, lowDB] : yTicks;
  const y = (db: number) => bottom - ((db - lowDB) / (highDB - lowDB)) * (bottom - top);
  const traces = control
    ? [
        {
          key: control.key,
          points: changePoints,
          note: change?.trace.note,
          color: styles.amp,
          label: change ? `${control.label} vs ${change.reference}` : `${control.label} change`,
          db: levelAt(changePoints, hz),
        },
      ]
    : combinedTraces;
  const isLoading = control ? !changes : !preview && !failed;
  const loadFailed = control ? changes?.changes === null : failed;
  const hasData = traces.some(({ points }) => points.length > 0);
  const cursorDB = traces.find(({ db }) => db !== null)?.db;
  const valuePanelHeight = 12 + traces.length * 16;
  const valuePanelTop = Math.max(
    top,
    Math.min(bottom - valuePanelHeight, cursorDB == null ? top : y(cursorDB) - 10)
  );
  const valuePanelStyle = useMemo(
    () => ({ left: probeX, top: valuePanelTop }),
    [probeX, valuePanelTop]
  );
  const spokenValues = traces.map(({ label, db }) =>
    [label, db === null ? 'unavailable' : signedDB(db)].join(' ')
  );
  const probeValueText = hasData ? [frequencyLabel, ...spokenValues].join(', ') : frequencyLabel;

  const changeView = useCallback((value: string) => {
    if (value === 'separate' || value === 'pathA' || value === 'pathB') {
      setView(value);
      return;
    }
    const choice = ampChangeControls.find(({ key }) => value === `change:${key}`);
    if (choice) {
      setView(`change:${choice.key}`);
    }
  }, []);
  const changeSelectView = useCallback(
    (event: ChangeEvent<HTMLSelectElement>) => changeView(event.currentTarget.value),
    [changeView]
  );

  const inspect = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (
        event.target instanceof HTMLInputElement ||
        (event.pointerType === 'touch' && event.type === 'pointermove')
      ) {
        return;
      }
      const local = event.clientX - event.currentTarget.getBoundingClientRect().left;
      const fraction = Math.max(0, Math.min(1, (local - left) / (right - left)));
      setProbe(Math.round(fraction * probeSteps));
    },
    [left, right]
  );

  const changeProbe = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    setProbe(event.currentTarget.valueAsNumber);
  }, []);

  return (
    <section className={styles.graph} aria-labelledby={title} aria-describedby={caption}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h3 id={title}>Response</h3>
          <span id={caption}>Estimated</span>
        </div>
        {showChangeViews ? (
          <NativeSelect
            className={styles.viewSelect}
            aria-label="Response view"
            size="xs"
            data={linked ? groupedLinkedViews : groupedPathViews}
            value={control ? view : activeView}
            onChange={changeSelectView}
          />
        ) : (
          <SegmentedControl
            className={styles.views}
            aria-label="Response view"
            size="xs"
            data={baseViews}
            value={activeView}
            onChange={changeView}
          />
        )}
      </div>
      <div className={styles.plot} ref={ref} onPointerDown={inspect} onPointerMove={inspect}>
        <svg className={styles.canvas} viewBox={`0 0 ${windowWidth} ${windowHeight}`} aria-hidden>
          <defs>
            <clipPath id={clip}>
              <rect x={left} y={top} width={right - left} height={bottom - top} />
            </clipPath>
          </defs>
          {ticks.map((db) => (
            <g className={db === 0 ? styles.zero : undefined} key={db}>
              <line x1={left} x2={right} y1={y(db)} y2={y(db)} />
              <text x={left - 7} y={y(db) + 4} textAnchor="end">
                {db > 0 ? '+' : ''}
                {db}
              </text>
            </g>
          ))}
          {xTicks.map((frequency) => {
            const edge = frequency === minimumHz || frequency === maximumHz;
            const label =
              (edge ||
                windowWidth > 520 ||
                [50, 100, 500, 1000, 5000, 10000].includes(frequency)) &&
              (!hasData || Math.abs(x(frequency) - probeX) >= probeTickClearance);
            return (
              <g key={frequency}>
                <line x1={x(frequency)} x2={x(frequency)} y1={top} y2={bottom} />
                {label ? (
                  <text x={x(frequency)} y={bottom + 16} textAnchor="middle">
                    {formatFrequency(frequency, true)}
                  </text>
                ) : null}
              </g>
            );
          })}
          <g clipPath={`url(#${clip})`}>
            <line className={styles.cursor} x1={probeX} x2={probeX} y1={top} y2={bottom} />
            {traces.map(({ key, points, color, db }) => {
              return (
                <g className={color} key={key}>
                  <path className={styles.trace} d={makePath(points, x, y)} />
                  {db === null ? null : (
                    <circle className={styles.dot} cx={probeX} cy={y(db)} r={3} />
                  )}
                </g>
              );
            })}
          </g>
        </svg>
        <input
          className={styles.probeInput}
          type="range"
          aria-label="Inspect frequency"
          aria-valuetext={probeValueText}
          min={0}
          max={probeSteps}
          value={probe}
          onChange={changeProbe}
          disabled={!hasData}
          style={probeInputStyle}
        />
        {hasData ? (
          <>
            <span className={styles.probeTag} style={probeTagStyle} aria-hidden>
              {frequencyLabel}
            </span>
            <dl
              className={styles.probeValues}
              style={valuePanelStyle}
              data-side={right - probeX < 160 ? 'left' : 'right'}
              aria-hidden
            >
              {traces.map(({ key, label, color, db }) => (
                <div key={key} className={color}>
                  <dt>{label}</dt>
                  <dd>{db === null ? '—' : signedDB(db)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : null}
        {!hasData ? (
          <output className={styles.overlay}>
            {loadFailed
              ? 'Could not load response'
              : isLoading
                ? 'Loading response…'
                : change?.trace.note || 'Response unavailable'}
          </output>
        ) : null}
      </div>
      <div className={styles.readout}>
        <ul className={styles.legend} aria-label="Visible curves">
          {traces.map(({ key, points, color, label, note }) => (
            <li className={color} key={key}>
              <span className={styles.swatch} aria-hidden />
              <span className={styles.legendLabel}>{label}</span>
              {points.length === 0 && note ? <span>{note}</span> : null}
            </li>
          ))}
          {!control && cab?.linked ? (
            <li className={styles.linkState}>
              {linked ? 'Cabs linked' : 'Cabs linked · stored settings differ'}
            </li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}
