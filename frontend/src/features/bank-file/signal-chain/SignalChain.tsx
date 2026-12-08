import { type CSSProperties, type MouseEvent, useCallback } from 'react';
import { LinkSimpleIcon } from '@phosphor-icons/react/dist/csr/LinkSimple';
import { SpeakerHifiIcon } from '@phosphor-icons/react/dist/csr/SpeakerHifi';
import { WaveSineIcon } from '@phosphor-icons/react/dist/csr/WaveSine';
import { VisuallyHidden } from '@mantine/core';
import {
  Mode,
  ReverbType,
} from '../../../../bindings/github.com/Dava96/bir-200-core/ambience/models';
import { Model } from '../../../../bindings/github.com/Dava96/bir-200-core/amp/models';
import {
  OutputMode,
  Selection,
} from '../../../../bindings/github.com/Dava96/bir-200-core/cabinet/models';
import {
  Position,
  SignalMode,
} from '../../../../bindings/github.com/Dava96/bir-200-core/sendreturn/models';
import { Channels } from '../../../../bindings/github.com/Dava96/bir-200-core/signalchain/models';
import type {
  PatchEdit,
  PatchView,
  Summary,
} from '../../../../bindings/github.com/Dava96/bir-200/internal/bankfile';
import { AmpFace } from '../amp/AmpFace';
import { cabinetAppearance, type CabinetAppearance } from '../cabinet/cabinetDescriptions';
import { CabinetFace } from '../cabinet/CabinetFace';
import type { PatchSection } from '../patchEdits';
import {
  describeLoop,
  EffectsLoopWiring,
  lanePositions,
  type Lanes,
  type LoopRoute,
} from './EffectsLoopWiring';
import { PedalFace } from './PedalFace';
import { ambienceTypes, cabinetModes, choiceLabel, loopModes, loopPositions } from './SignalChoice';
import styles from './SignalChain.module.css';

export type SignalBlock = {
  section: PatchSection;
  channel?: 'a' | 'b';
};

type Tile = SignalBlock & {
  label: string;
  detail: string;
  shortLabel?: string;
  linked?: boolean;
  bypassed?: boolean;
  cabinetFace?: CabinetAppearance;
  loopRoute?: LoopRoute;
  positionLabel?: string;
};

type Stage = {
  tiles: Tile[];
  input: Lanes;
  output: Lanes;
  mixDown?: boolean;
};

type Props = {
  view: PatchView;
  options: Pick<Summary, 'ampModels' | 'cabOptions' | 'signal'>;
  active: SignalBlock | null;
  titleId?: string;
  inspectorId?: string;
  draft: PatchEdit | undefined;
  onSelect: (block: SignalBlock) => void;
};

function lanes(channels: Channels | undefined): Lanes {
  return channels === Channels.Dual ? 'dual' : 'single';
}

function routingStages(view: PatchView, { ampModels, cabOptions, signal }: Props['options']) {
  const { amp, cab, noise, loop, eq, ambience } = view;
  const position = loop?.position ?? Position.PreCab;
  const route = signal.routing?.find(
    ({ settings }) =>
      settings.CabinetOutput === (cab?.outputMode ?? OutputMode.Stereo) &&
      settings.LoopPosition === position &&
      settings.LoopMode === (loop?.mode ?? SignalMode.NormalMono) &&
      settings.LoopEnabled === (loop?.enabled ?? false) &&
      settings.AmbienceMode === (ambience?.mode ?? Mode.Stereo)
  )?.route;
  const postEQ = position === Position.PostEQ;
  const loopPosition = loop ? choiceLabel(loopPositions, loop.position) : undefined;
  const loopMode = loopModes.find(({ value }) => value === loop?.mode)?.returnLabel;
  const loopInput = lanes(route?.Loop.Input);
  const loopOutput = lanes(route?.Loop.Output);
  const dualMono = ambience?.mode === Mode.DualMono;

  const stages: Stage[] = [
    {
      tiles: [
        {
          section: 'amp',
          label: 'Amp',
          detail: amp ? (choiceLabel(ampModels, amp.model) ?? 'Unknown model') : 'Unavailable',
          bypassed: amp ? amp.model === Model.Thru : undefined,
        },
      ],
      input: 'single',
      output: 'single',
    },
    {
      tiles: [
        {
          section: 'noise',
          label: 'Noise Suppressor',
          shortLabel: 'Noise',
          detail: noise
            ? noise.threshold
              ? `Threshold ${noise.threshold}`
              : 'Off'
            : 'Unavailable',
          bypassed: noise ? noise.threshold === 0 : undefined,
        },
      ],
      input: 'single',
      output: 'single',
    },
  ];

  const loopStage: Stage = {
    tiles: [
      {
        section: 'loop',
        label: 'Effects loop',
        detail: loop ? `${loopPosition} · ${loop.enabled ? loopMode : 'Off'}` : 'Unavailable',
        bypassed: loop ? !loop.enabled : undefined,
        positionLabel: loopPosition,
        loopRoute:
          loop && route
            ? {
                enabled: loop.enabled,
                direct: route.Loop.DirectMix,
                stereoReturn: route.Loop.Return === Channels.Dual,
                input: loopInput,
                output: loopOutput,
              }
            : undefined,
      },
    ],
    input: loopInput,
    output: loopOutput,
  };
  if (!postEQ) {
    stages.push(loopStage);
  }

  const channels = ['a', 'b'] as const;
  stages.push({
    tiles: (cab?.linked ? [channels[0]] : channels).map((channel) => {
      const selection = cab?.[channel].selection;
      const option = cabOptions?.find(({ value }) => value === selection);
      return {
        section: 'cab',
        channel,
        linked: cab?.linked,
        cabinetFace: cabinetAppearance(option),
        bypassed: selection === undefined ? undefined : selection === Selection.Thru,
        label: cab?.linked ? 'Cabinet A/B' : `Cabinet ${channel.toUpperCase()}`,
        shortLabel: cab?.linked ? 'Cab A/B' : `Cab ${channel.toUpperCase()}`,
        detail: selection === undefined ? 'Unavailable' : (option?.label ?? 'IR unavailable'),
      };
    }),
    input: 'dual',
    output: 'dual',
  });
  stages.push({
    tiles: (eq?.linked ? [channels[0]] : channels).map((channel) => {
      const settings = eq?.[channel];
      return {
        section: 'eq',
        channel,
        linked: eq?.linked,
        label: eq?.linked ? 'EQ A/B' : `EQ ${channel.toUpperCase()}`,
        detail: settings
          ? settings.enabled
            ? settings.graphic
              ? 'Graphic'
              : 'Parametric'
            : 'Off'
          : 'Unavailable',
        bypassed: settings && !settings.enabled,
      };
    }),
    input: 'dual',
    output: 'dual',
    mixDown: route?.EQOutput === Channels.Mono,
  });

  if (postEQ) {
    stages.push(loopStage);
  }
  const reverb = ambience
    ? (choiceLabel(ambienceTypes, ambience.type) ?? 'Unavailable')
    : 'Unavailable';
  stages.push({
    tiles: (dualMono ? channels : [undefined]).map((channel) => ({
      section: 'ambience',
      channel,
      label: channel ? `Ambience ${channel.toUpperCase()}` : 'Ambience',
      shortLabel: channel ? `Amb. ${channel.toUpperCase()}` : 'Amb.',
      detail: reverb,
      bypassed: ambience ? ambience.type === ReverbType.Thru : undefined,
    })),
    input: lanes(route?.AmbienceInput),
    output: 'dual',
  });
  return stages;
}

type Wire = [start: number, end: number, part?: 'first' | 'last'];

const channelLabelStyles = Object.fromEntries(
  lanePositions.dual.map((lane) => [lane, { '--channel-y': `${lane}%` } as CSSProperties])
);
const allLanes = [...lanePositions.single, ...lanePositions.dual];
const wirePaths = Object.fromEntries(
  allLanes.flatMap((start) =>
    allLanes.map((end) => [
      `${start}-${end}`,
      start === end
        ? `M0 ${start} C22 ${start} 27 ${start - 9} 49 ${start} S78 ${start + 9} 100 ${end}`
        : `M0 ${start} C43 ${start} 57 ${end} 100 ${end}`,
    ])
  )
);

function wires(output: Lanes, input: Lanes, part?: Wire[2]): Wire[] {
  const from = lanePositions[output];
  const to = lanePositions[input];
  if (from.length === to.length) {
    return from.map((start) => [start, start, part]);
  }
  return from.length > to.length
    ? from.map((start) => [start, to[0], part])
    : to.map((end) => [from[0], end, part]);
}

export function SignalChain({
  view,
  options,
  active,
  draft,
  onSelect,
  titleId = 'signal-chain-title',
  inspectorId = 'patch-inspector',
}: Props) {
  const loopHintId = titleId === 'signal-chain-title' ? 'effects-loop-routing' : `${titleId}-loop`;
  const selectBlock = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const { section, channel } = event.currentTarget.dataset;
      onSelect({ section: section as PatchSection, channel: channel as SignalBlock['channel'] });
    },
    [onSelect]
  );

  const stages = routingStages(view, options);
  const output = view.cab ? choiceLabel(cabinetModes, view.cab.outputMode) : undefined;
  return (
    <section className={styles.chain} aria-labelledby={titleId}>
      <div className={styles.topline}>
        <h3 id={titleId}>Signal chain</h3>
        {output ? <span className={styles.routing}>Cabinet output · {output}</span> : null}
      </div>
      <div className={styles.canvas} data-external-loop={Boolean(view.loop) || undefined}>
        {stages.map(({ tiles, input, output, mixDown }, index) => {
          const next = stages[index + 1];
          const loopRoute = tiles[0].loopRoute;
          const showReturnChannels = loopRoute?.enabled && loopRoute.stereoReturn;
          return (
            <div
              className={styles.stage}
              key={tiles[0].section}
              data-split={tiles.length > 1 || undefined}
              data-dual-ports={input === 'dual' || output === 'dual' || undefined}
            >
              {tiles.map(
                ({
                  label,
                  shortLabel,
                  detail,
                  linked,
                  bypassed,
                  cabinetFace,
                  loopRoute,
                  positionLabel,
                  ...block
                }) => {
                  const isLoop = block.section === 'loop';
                  const { section } = block;
                  const pedal = section === 'noise' || section === 'eq' || section === 'ambience';
                  const dirty = Boolean(draft?.[block.section]);
                  const selected =
                    active?.section === block.section && active.channel === block.channel;
                  const state =
                    bypassed === undefined ? undefined : bypassed ? 'bypassed' : 'active';
                  return (
                    <button
                      key={block.channel ?? block.section}
                      className={loopRoute ? `${styles.block} ${styles.loopBlock}` : styles.block}
                      type="button"
                      aria-pressed={selected}
                      aria-controls={inspectorId}
                      aria-describedby={loopRoute ? loopHintId : undefined}
                      aria-label={`${isLoop ? 'Send/Return, effects loop' : label}, ${detail}${state ? `, ${state}` : ''}${linked ? ', linked' : ''}${dirty ? ', unsaved changes' : ''}`}
                      title={`${label} · ${detail}${state ? ` · ${state}` : ''}${linked ? ' · Linked' : ''}${dirty ? ' · Unsaved changes' : ''}`}
                      data-signal-state={state}
                      data-section={block.section}
                      data-channel={block.channel}
                      onClick={selectBlock}
                    >
                      {loopRoute ? (
                        <>
                          <VisuallyHidden component="span" id={loopHintId}>
                            {describeLoop(loopRoute)}
                          </VisuallyHidden>
                          <EffectsLoopWiring {...loopRoute} />
                          <span className={styles.loopHeading}>
                            <span className={`${styles.blockTitle} ${styles.fullTitle}`}>
                              {bypassed ? 'Effects loop off' : label}
                            </span>
                            <span className={`${styles.blockTitle} ${styles.shortTitle}`}>
                              {bypassed ? 'Loop off' : 'Loop'}
                            </span>
                            <span className={styles.loopPosition}>
                              {positionLabel}
                              {loopRoute.direct && !bypassed ? (
                                <span className={styles.loopDirectLabel}> · Dry mix</span>
                              ) : null}
                            </span>
                          </span>
                        </>
                      ) : (
                        <>
                          {block.section === 'amp' && view.amp ? (
                            <AmpFace model={view.amp.model} />
                          ) : null}
                          {cabinetFace ? <CabinetFace appearance={cabinetFace} /> : null}
                          {pedal ? (
                            <PedalFace effect={section} />
                          ) : (
                            <span className={styles.blockIcon} aria-hidden="true">
                              {section === 'amp' ? <WaveSineIcon size={20} /> : null}
                              {section === 'cab' ? <SpeakerHifiIcon size={20} /> : null}
                              {linked ? <LinkSimpleIcon size={13} /> : null}
                            </span>
                          )}
                          <span className={styles.blockTitle}>
                            <span className={shortLabel ? styles.fullTitle : undefined}>
                              {label}
                            </span>
                            {shortLabel ? (
                              <span className={styles.shortTitle}>{shortLabel}</span>
                            ) : null}
                          </span>
                          <span className={styles.blockDetail}>
                            {bypassed ? 'Bypassed' : detail}
                          </span>
                        </>
                      )}
                      {dirty ? (
                        <span className={styles.dirtyMark} aria-hidden="true">
                          *
                        </span>
                      ) : null}
                    </button>
                  );
                }
              )}
              {next ? (
                <div className={styles.wires} aria-hidden="true">
                  {showReturnChannels
                    ? lanePositions.dual.map((lane, index) => (
                        <span
                          className={styles.channelLabel}
                          key={lane}
                          style={channelLabelStyles[lane]}
                        >
                          {index === 0 ? 'A' : 'B'}
                        </span>
                      ))
                    : null}
                  {(mixDown && next.input === 'dual'
                    ? [...wires(output, 'single', 'first'), ...wires('single', next.input, 'last')]
                    : wires(output, next.input)
                  ).map(([start, end, part]) => (
                    <svg
                      className={styles.wireSegment}
                      data-part={part}
                      key={`${start}-${end}`}
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      focusable="false"
                    >
                      <path d={wirePaths[`${start}-${end}`]} vectorEffect="non-scaling-stroke" />
                    </svg>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
