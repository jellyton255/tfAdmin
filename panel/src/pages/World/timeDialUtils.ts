export type TimeState = { hour: number; minute: number };


const minutesPerDay = 24 * 60;

function getDialAngle(x: number, y: number) {
  const angle = Math.atan2(x, -y) * (180 / Math.PI);
  return angle < 0 ? angle + 360 : angle;
}

export function getHourFromDialOffset(x: number, y: number) {
  return Math.round(getDialAngle(x, y) / 15) % 24;
}

export function getMinuteFromDialOffset(x: number, y: number) {
  return Math.round(getDialAngle(x, y) / 6) % 60;
}

export function addMinutes(time: TimeState, delta: number): TimeState {
  const total =
    (((time.hour * 60 + time.minute + delta) % minutesPerDay) + minutesPerDay) % minutesPerDay;
  return { hour: Math.floor(total / 60), minute: total % 60 };
}

// Dragging the minute handle past 12 o'clock carries into the hour, like a real clock.
export function setMinuteWithCarry(time: TimeState, minute: number): TimeState {
  if (time.minute >= 45 && minute < 15) {
    return addMinutes({ hour: time.hour, minute }, 60);
  }

  if (time.minute < 15 && minute >= 45) {
    return addMinutes({ hour: time.hour, minute }, -60);
  }

  return { hour: time.hour, minute };
}

export function getKeyboardAdjustedTime(time: TimeState, key: string, shiftKey: boolean) {
  const step = shiftKey ? 15 : 1;

  if (key === "Home") {
    return { hour: 0, minute: 0 };
  }

  if (key === "End") {
    return { hour: 23, minute: 59 };
  }

  if (key === "ArrowRight" || key === "ArrowUp") {
    return addMinutes(time, step);
  }

  if (key === "ArrowLeft" || key === "ArrowDown") {
    return addMinutes(time, -step);
  }

  if (key === "PageUp") {
    return addMinutes(time, 60);
  }

  if (key === "PageDown") {
    return addMinutes(time, -60);
  }

  return null;
}
