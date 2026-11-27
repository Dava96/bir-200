import { type ChangeEvent, type PointerEvent, useCallback, useMemo, useRef } from 'react';
import { Box, NumberInput, Slider } from '@mantine/core';
import type { ControlStyle } from '../app/displayPreferences';
import './parameterInput.css';

const sliderClasses = { thumb: 'parameter-thumb' };
const knobSweepAngle = 270;

type Props = {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  controlStyle: ControlStyle;
};

function Knob({ label, value, max, onChange, disabled }: Omit<Props, 'controlStyle'>) {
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
      const delta = Math.round(((start.origin - event.clientY) / distanceForFullRange) * max);
      const next = Math.min(max, Math.max(0, start.value + delta));
      if (next !== value) {
        onChange(next);
      }
    },
    [disabled, max, onChange, value]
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
    () => ({ '--knob-angle': `${max ? (value / max) * knobSweepAngle : 0}deg` }),
    [max, value]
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
        min={0}
        max={max}
        value={value}
        disabled={disabled}
        onChange={changeRange}
      />
    </Box>
  );
}

export function ParameterInput({ label, value, max, onChange, disabled, controlStyle }: Props) {
  const knob = controlStyle === 'knobs';
  const changeNumber = useCallback(
    (next: number | string) => {
      if (typeof next === 'number' && next >= 0 && next <= max) {
        onChange(next);
      }
    },
    [max, onChange]
  );
  return (
    <div className="parameter">
      <div className="parameter-label">{label}</div>
      <div className="parameter-controls" data-knob={knob || undefined}>
        {knob ? (
          <Knob label={label} value={value} max={max} onChange={onChange} disabled={disabled} />
        ) : (
          <Slider
            aria-label={label}
            value={value}
            min={0}
            max={max}
            size={5}
            thumbSize={15}
            classNames={sliderClasses}
            label={null}
            disabled={disabled}
            onChange={onChange}
          />
        )}
        <NumberInput
          aria-label={`${label} value`}
          min={0}
          max={max}
          size="xs"
          allowDecimal={false}
          allowNegative={false}
          value={value}
          disabled={disabled}
          onChange={changeNumber}
        />
      </div>
    </div>
  );
}
