import { type ChangeEvent, type PointerEvent, useCallback, useId, useMemo, useRef } from 'react';
import { Box, Slider } from '@mantine/core';
import type { ControlStyle } from '../app/displayPreferences';
import { BoundedNumberInput } from './BoundedNumberInput';
import './parameterInput.css';

const sliderClasses = { thumb: 'parameter-thumb' };
const knobSweepAngle = 270;

type Props = {
  label: string;
  description?: string;
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  controlStyle: ControlStyle;
};

function Knob({
  label,
  value,
  min = 0,
  max,
  onChange,
  disabled,
  descriptionId,
}: Omit<Props, 'controlStyle' | 'description'> & { descriptionId?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<{ pointerId: number; origin: number; value: number } | null>(null);

  const start = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (disabled || event.button !== 0 || drag.current) {
        return;
      }
      event.preventDefault();
      input.current?.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointerId: event.pointerId, origin: event.clientY, value };
    },
    [disabled, value]
  );

  const move = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      const start = drag.current;
      if (disabled || !start || start.pointerId !== event.pointerId) {
        return;
      }
      const distanceForFullRange = 150;
      const delta = Math.round(
        ((start.origin - event.clientY) / distanceForFullRange) * (max - min)
      );
      const next = Math.min(max, Math.max(min, start.value + delta));
      if (next !== value) {
        onChange(next);
      }
    },
    [disabled, min, max, onChange, value]
  );

  const stop = useCallback((event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) {
      drag.current = null;
    }
  }, []);
  const changeRange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      onChange(event.currentTarget.valueAsNumber);
    },
    [onChange]
  );
  const knobStyle = useMemo(
    () => ({
      '--knob-angle': `${max > min ? ((value - min) / (max - min)) * knobSweepAngle : 0}deg`,
    }),
    [min, max, value]
  );

  return (
    <Box
      className="parameter-knob"
      data-disabled={disabled || undefined}
      style={knobStyle}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      <span className="parameter-knob-pointer" aria-hidden />
      <input
        ref={input}
        type="range"
        aria-label={`${label} knob`}
        aria-describedby={descriptionId}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={changeRange}
      />
    </Box>
  );
}

export function ParameterInput({
  label,
  description,
  value,
  min = 0,
  max,
  onChange,
  disabled,
  controlStyle,
}: Props) {
  const knob = controlStyle === 'knobs';
  const id = useId();
  const descriptionId = description ? id : undefined;
  const thumbProps = useMemo(
    () => (descriptionId ? { 'aria-describedby': descriptionId } : undefined),
    [descriptionId]
  );
  return (
    <div
      className="parameter"
      role={description ? 'group' : undefined}
      aria-describedby={descriptionId}
    >
      <div className="parameter-label">{label}</div>
      <div className="parameter-controls" data-knob={knob || undefined}>
        {knob ? (
          <Knob
            label={label}
            descriptionId={descriptionId}
            value={value}
            min={min}
            max={max}
            onChange={onChange}
            disabled={disabled}
          />
        ) : (
          <Slider
            thumbLabel={label}
            thumbProps={thumbProps}
            value={value}
            min={min}
            max={max}
            size={5}
            thumbSize={15}
            classNames={sliderClasses}
            label={null}
            disabled={disabled}
            onChange={onChange}
          />
        )}
        <BoundedNumberInput
          aria-label={`${label} value`}
          min={min}
          max={max}
          size="xs"
          value={value}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
      {description ? (
        <p className="parameter-description" id={descriptionId}>
          {description}
        </p>
      ) : null}
    </div>
  );
}
