import { useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";
import type { TimeState } from "./timeDialUtils";
import {
  getHourFromDialOffset,
  getKeyboardAdjustedTime,
  getMinuteFromDialOffset,
  setMinuteWithCarry,
} from "./timeDialUtils";

const size = 288;
const center = size / 2;
const hourRadius = 128;
const minuteRadius = 88;
const ringSplitRadius = (hourRadius + minuteRadius) / 2;
const hourLabelRadius = 106;

type Ring = "hour" | "minute";

type TimeDialProps = {
  disabled?: boolean;
  label: string;
  time: TimeState;
  onTimeChange: (time: TimeState) => void;
};

function polar(radius: number, turns: number) {
  const angle = turns * 2 * Math.PI;
  return { x: center + radius * Math.sin(angle), y: center - radius * Math.cos(angle) };
}

function describeArc(radius: number, turns: number) {
  if (turns <= 0) {
    return "";
  }

  const start = polar(radius, 0);
  const end = polar(radius, Math.min(turns, 0.9999));
  const largeArc = turns > 0.5 ? 1 : 0;
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`;
}

function getTimeOfDay(hour: number) {
  if (hour >= 5 && hour < 12) {
    return "Morning";
  }

  if (hour >= 12 && hour < 17) {
    return "Afternoon";
  }

  if (hour >= 17 && hour < 21) {
    return "Evening";
  }

  return "Night";
}

function formatTime({ hour, minute }: TimeState) {
  return `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`;
}

export function TimeDial({ disabled = false, label, time, onTimeChange }: TimeDialProps) {
  const [dragRing, setDragRing] = useState<Ring | null>(null);
  const dialRef = useRef<SVGSVGElement>(null);
  // Pointer moves can outrun renders, so the minute carry compares against the last value sent.
  const lastTimeRef = useRef(time);

  function getOffset(event: PointerEvent<SVGSVGElement>) {
    const dial = dialRef.current;

    if (!dial) {
      return null;
    }

    const bounds = dial.getBoundingClientRect();
    const scale = size / bounds.width;
    return {
      x: (event.clientX - bounds.left) * scale - center,
      y: (event.clientY - bounds.top) * scale - center,
    };
  }

  function emit(nextTime: TimeState) {
    if (
      nextTime.hour === lastTimeRef.current.hour &&
      nextTime.minute === lastTimeRef.current.minute
    ) {
      return;
    }

    lastTimeRef.current = nextTime;
    onTimeChange(nextTime);
  }

  function update(event: PointerEvent<SVGSVGElement>, ring: Ring, isDragMove: boolean) {
    const offset = getOffset(event);

    if (!offset) {
      return;
    }

    if (ring === "hour") {
      emit({ hour: getHourFromDialOffset(offset.x, offset.y), minute: lastTimeRef.current.minute });
      return;
    }

    const minute = getMinuteFromDialOffset(offset.x, offset.y);
    // A press jumps straight to the minute; only dragging across 12 o'clock carries into the hour.
    emit(
      isDragMove
        ? setMinuteWithCarry(lastTimeRef.current, minute)
        : { hour: lastTimeRef.current.hour, minute }
    );
  }

  function handlePointerDown(event: PointerEvent<SVGSVGElement>) {
    const offset = getOffset(event);

    if (disabled || !offset) {
      return;
    }

    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    const ring = Math.hypot(offset.x, offset.y) > ringSplitRadius ? "hour" : "minute";
    lastTimeRef.current = time;
    setDragRing(ring);
    update(event, ring, false);
  }

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (dragRing) {
      update(event, dragRing, true);
    }
  }

  function handlePointerEnd(event: PointerEvent<SVGSVGElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    setDragRing(null);
  }

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    const nextTime = getKeyboardAdjustedTime(time, event.key, event.shiftKey);

    if (disabled || !nextTime) {
      return;
    }

    event.preventDefault();
    lastTimeRef.current = nextTime;
    onTimeChange(nextTime);
  }

  const hourTurns = (time.hour + time.minute / 60) / 24;
  const minuteTurns = time.minute / 60;
  const hourKnob = polar(hourRadius, time.hour / 24);
  const minuteKnob = polar(minuteRadius, minuteTurns);

  return (
    <div className="relative size-72 shrink-0">
      <svg
        ref={dialRef}
        viewBox={`0 0 ${size} ${size}`}
        className={cn(
          "size-72 shrink-0 touch-none rounded-full outline-hidden select-none focus-visible:ring-[3px] focus-visible:ring-ring/40",
          disabled ? "cursor-not-allowed opacity-50" : dragRing ? "cursor-grabbing" : "cursor-grab"
        )}
        aria-disabled={disabled}
        aria-label={label}
        aria-valuemax={24 * 60 - 1}
        aria-valuemin={0}
        aria-valuenow={time.hour * 60 + time.minute}
        aria-valuetext={formatTime(time)}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
      >
        <circle cx={center} cy={center} r={center - 2} className="fill-background/50" />

        <circle
          cx={center}
          cy={center}
          r={hourRadius}
          className="fill-none stroke-border"
          strokeWidth={10}
        />
        <path
          d={describeArc(hourRadius, hourTurns)}
          className="fill-none stroke-muted-foreground/60"
          strokeLinecap="round"
          strokeWidth={10}
        />
        {Array.from({ length: 24 }, (_, hour) => {
          // The four labelled hours carry their label instead of a tick.
          if (hour % 6 === 0) {
            return null;
          }

          const inner = polar(hourRadius - 13, hour / 24);
          const outer = polar(hourRadius - 8, hour / 24);

          return (
            <line
              key={hour}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              className={hour % 3 === 0 ? "stroke-muted-foreground" : "stroke-border"}
              strokeLinecap="round"
              strokeWidth={1.5}
            />
          );
        })}
        {[0, 6, 12, 18].map((hour) => {
          const position = polar(hourLabelRadius, hour / 24);

          return (
            <text
              key={hour}
              x={position.x}
              y={position.y}
              dominantBaseline="central"
              textAnchor="middle"
              className="fill-muted-foreground font-mono text-[11px] font-medium"
            >
              {hour.toString().padStart(2, "0")}
            </text>
          );
        })}

        <circle
          cx={center}
          cy={center}
          r={minuteRadius}
          className="fill-none stroke-border"
          strokeWidth={6}
        />
        <path
          d={describeArc(minuteRadius, minuteTurns)}
          className="fill-none stroke-primary/70"
          strokeLinecap="round"
          strokeWidth={6}
        />
        {Array.from({ length: 12 }, (_, index) => {
          const isQuarter = index % 3 === 0;
          const inner = polar(minuteRadius - (isQuarter ? 11 : 8), index / 12);
          const outer = polar(minuteRadius - 5, index / 12);

          return (
            <line
              key={index}
              x1={inner.x}
              y1={inner.y}
              x2={outer.x}
              y2={outer.y}
              className={isQuarter ? "stroke-muted-foreground" : "stroke-border"}
              strokeLinecap="round"
              strokeWidth={isQuarter ? 2 : 1.5}
            />
          );
        })}

        <circle
          cx={hourKnob.x}
          cy={hourKnob.y}
          r={dragRing === "hour" ? 11 : 9}
          className="fill-foreground stroke-card transition-[r] duration-100"
          strokeWidth={3}
        />
        <circle
          cx={minuteKnob.x}
          cy={minuteKnob.y}
          r={dragRing === "minute" ? 9 : 7}
          className="fill-primary stroke-card transition-[r] duration-100"
          strokeWidth={3}
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <time className="font-mono text-3xl font-semibold text-foreground tabular-nums">
          {formatTime(time)}
        </time>
        <span className="mt-0.5 text-xs text-muted-foreground">{getTimeOfDay(time.hour)}</span>
      </div>
    </div>
  );
}
