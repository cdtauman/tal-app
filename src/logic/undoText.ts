import type { UndoLabel, UndoStep } from '../core/store.ts';
import { isoText } from '../i18n/dates.ts';
import { texts } from '../i18n/index.ts';
import { calendarStrings } from '../i18n/strings/calendar.ts';

export const undoLabelText = (label: UndoLabel): string =>
  texts(calendarStrings)[`undo${label[0]!.toUpperCase()}${label.slice(1)}` as `undo${Capitalize<UndoLabel>}`];

/** What an undo step reverses, with the date it was about. */
export const undoText = (step: UndoStep): string =>
  step.date ? `${undoLabelText(step.label)}, ${isoText(step.date)}` : undoLabelText(step.label);
