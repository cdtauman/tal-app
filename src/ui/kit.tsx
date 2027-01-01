/** Shared building blocks. Screens use these and add no control styles of their own. */
import type { ButtonHTMLAttributes, ComponentChildren, InputHTMLAttributes, TextareaHTMLAttributes } from 'preact';
import { createPortal } from 'preact/compat';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { texts } from '../i18n/index.ts';
import { common } from '../i18n/strings/common.ts';
import { Icon, type IconName } from './icons.tsx';
import { pushOverlay } from './overlay.ts';

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'icon' | 'type' | 'disabled'> & {
  kind?: 'primary' | 'quiet' | 'danger' | 'plain';
  icon?: IconName;
  disabled?: boolean;
  type?: 'button' | 'submit';
  children: ComponentChildren;
};

export function Button({ kind = 'quiet', icon, children, class: extra, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} class={`button button-${kind} ${typeof extra === 'string' ? extra : ''}`} {...rest}>
      {icon && <Icon name={icon} size={19} />}
      <span>{children}</span>
    </button>
  );
}

export function IconButton({ icon, label, onClick, pressed }: { icon: IconName; label: string; onClick: () => void; pressed?: boolean }) {
  return (
    <button type="button" class="icon-button" aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}

/**
 * After a form refused to go on: brings the first mistake of the top layer into view, and puts the cursor in its field.
 * A mistake that stays below the fold, behind the fixed button, looks like a button that does nothing.
 */
export function revealError(): void {
  setTimeout(() => {
    const layers = document.querySelectorAll<HTMLElement>('.setup, .page, .sheet');
    const found = layers[layers.length - 1]?.querySelector<HTMLElement>('[aria-invalid], [role="alert"]');
    if (!found) return;
    if (found.matches('input, textarea, select')) found.focus({ preventScroll: true });
    (found.closest<HTMLElement>('.field') ?? found).scrollIntoView({ block: 'center' });
  });
}

const FOCUSABLE = 'button:not(:disabled),input:not(:disabled),select,textarea,a[href],[tabindex="0"]';

/** Keeps the keyboard inside an open layer, and gives focus back when it closes. */
function useLayer(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const release = pushOverlay(() => close.current());
    const el = ref.current!;
    (el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
      } else if (e.key === 'Tab') {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
        const first = items[0];
        const last = items[items.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || document.activeElement === el)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    el.addEventListener('keydown', onKey);
    return () => {
      el.removeEventListener('keydown', onKey);
      release();
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return ref;
}

/** Whether any of these is no longer what it was when the layer opened. */
export function useChanged(...values: unknown[]): boolean {
  const now = JSON.stringify(values);
  const first = useRef(now);
  return now !== first.current;
}

/** Leaving a layer. When something in it was not saved, asks first and says what would be lost. */
const leaving = (unsaved: string | false | undefined, close: () => void) => (): void => {
  if (!unsaved) return close();
  const c = texts(common);
  void confirmAction({ title: c.leaveTitle, body: <p>{unsaved}</p>, confirm: c.leave, cancel: c.stay }).then((yes) => yes && close());
};

interface LayerProps {
  title: string;
  /** What would be lost by leaving now. */
  unsaved?: string | false;
  children: ComponentChildren;
  footer?: ComponentChildren;
}

/** A panel that rises from the bottom. Mount it to open it. */
export function Sheet({ title, onClose: close, unsaved, children, footer }: LayerProps & { onClose: () => void }) {
  const onClose = leaving(unsaved, close);
  const ref = useLayer(onClose);
  const id = useId();
  return createPortal(
    <div class="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={ref}>
        <header class="sheet-head">
          <h2 id={id}>{title}</h2>
          <IconButton icon="close" label={texts(common).close} onClick={onClose} />
        </header>
        <div class="sheet-body">{children}</div>
        {footer && <footer class="sheet-foot">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

/** A full-screen page above the tab it was opened from. */
export function Page({ title, onBack: close, unsaved, children, footer }: LayerProps & { onBack: () => void }) {
  const onBack = leaving(unsaved, close);
  const ref = useLayer(onBack);
  const id = useId();
  return createPortal(
    <div class="page" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={ref}>
      <header class="page-head">
        <button type="button" class="icon-button back-button" aria-label={texts(common).back} onClick={onBack}>
          <Icon name="chevron" />
        </button>
        <h1 id={id}>{title}</h1>
      </header>
      <div class="page-body">{children}</div>
      {footer && <footer class="page-foot">{footer}</footer>}
    </div>,
    document.body,
  );
}

export function Section({ title, hint, children }: { title?: string; hint?: string; children: ComponentChildren }) {
  return (
    <section class="section">
      {title && <h2>{title}</h2>}
      {hint && <p class="hint">{hint}</p>}
      {children}
    </section>
  );
}

/** A row that opens something. */
export function Row({ icon, title, value, onClick }: { icon?: IconName; title: string; value?: string; onClick: () => void }) {
  return (
    <button type="button" class="row" onClick={onClick}>
      {icon && <Icon name={icon} />}
      <span class="row-text">
        <span class="row-title">{title}</span>
        {value && <span class="row-value">{value}</span>}
      </span>
      <Icon name="chevron" size={18} />
    </button>
  );
}

export function Toggle({ label, hint, checked, onChange, disabled }: {
  label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean;
}) {
  return (
    <label class={`toggle ${disabled ? 'is-disabled' : ''}`}>
      <span class="row-text">
        <span class="row-title">{label}</span>
        {hint && <span class="row-value">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} />
    </label>
  );
}

export function Checkbox({ label, hint, checked, onChange, disabled }: {
  label: string; hint?: string; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean;
}) {
  return (
    <label class={`checkbox ${disabled ? 'is-disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.currentTarget.checked)} />
      <span class="row-text">
        <span class="row-title">{label}</span>
        {hint && <span class="row-value">{hint}</span>}
      </span>
    </label>
  );
}

export interface Option<T> {
  value: T;
  label: string;
  hint?: string;
}

/** One choice out of a few, all visible. */
export function Choice<T extends string | number | boolean>({ label, labelHidden, options, value, onChange, disabled }: {
  label: string;
  /** When the title of the page already says it. */
  labelHidden?: boolean; options: readonly Option<T>[]; value: T | null; onChange: (v: T) => void; disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset class="choice" disabled={disabled}>
      <legend class={labelHidden ? 'visually-hidden' : ''}>{label}</legend>
      {options.map((o) => (
        <label key={String(o.value)}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span class="row-text">
            <span class="row-title">{o.label}</span>
            {o.hint && <span class="row-value">{o.hint}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/** Two to four short alternatives side by side. */
export function Segmented<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly Option<T>[]; value: T; onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset class="segmented">
      <legend class="visually-hidden">{label}</legend>
      {options.map((o) => (
        <label key={String(o.value)}>
          <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string };

export function Field({ label, hint, error, ...rest }: InputProps) {
  const id = useId();
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-d` : undefined} {...rest} />
      {(error || hint) && <p id={`${id}-d`} class={error ? 'error' : 'hint'}>{error ?? hint}</p>}
    </div>
  );
}

export function TextArea({ label, hint, error, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: string; hint?: string; error?: string;
}) {
  const id = useId();
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <textarea
        id={id} rows={4} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-d` : undefined} {...rest}
      />
      {(error || hint) && <p id={`${id}-d`} class={error ? 'error' : 'hint'}>{error ?? hint}</p>}
    </div>
  );
}

export function Select<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly Option<T>[]; value: T; onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <select
        id={id} value={String(value)}
        onChange={(e) => {
          const chosen = options.find((o) => String(o.value) === e.currentTarget.value);
          if (chosen) onChange(chosen.value);
        }}
      >
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
    </div>
  );
}

/** An explanation for whoever wants it, closed at first. */
export function More({ title, open, children }: {
  title: string;
  /** Open from the start, when something inside is already filled in. */
  open?: boolean; children: ComponentChildren;
}) {
  return <details class="more" open={open}><summary>{title}</summary><div class="more-body">{children}</div></details>;
}

export function Empty({ children }: { children: ComponentChildren }) {
  return <p class="empty">{children}</p>;
}

/** A notice inside a page. */
export function Notice({ tone = 'info', alert, children }: {
  tone?: 'info' | 'warning';
  /** It appears because an action failed, so it is read out and `revealError` finds it. */
  alert?: boolean;
  children: ComponentChildren;
}) {
  return <div class={`notice notice-${tone}`} role={alert ? 'alert' : undefined}><Icon name="info" size={19} /><div>{children}</div></div>;
}

// --- Questions and short messages, called from anywhere -------------------------------------------------

export interface ConfirmOptions {
  title: string;
  body?: ComponentChildren;
  confirm: string;
  cancel?: string;
  danger?: boolean;
}

interface Pending extends ConfirmOptions {
  answer: (yes: boolean) => void;
}
interface ToastItem {
  id: number;
  text: string;
  /** Once `stillFits` says no, the button would do something else than the message says, and the message goes away. */
  action?: { label: string; run: () => void; stillFits?: () => boolean };
}

let showConfirm: ((p: Pending) => void) | null = null;
let showToast: ((t: ToastItem) => void) | null = null;
let dismiss: (() => void) | null = null;
let toastId = 0;

/** Asks before doing something. Resolves false when dismissed. */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (showConfirm) showConfirm({ ...options, answer: resolve });
    else resolve(false);
  });
}

export function toast(text: string, action?: ToastItem['action']): void {
  toastId += 1;
  showToast?.({ id: toastId, text, ...(action ? { action } : {}) });
}

/** Closes whatever is shown; an open question is answered with no. */
export const dismissMessages = (): void => dismiss?.();

function ConfirmDialog({ item, onDone }: { item: Pending; onDone: () => void }) {
  const finish = (yes: boolean): void => {
    onDone();
    item.answer(yes);
  };
  const ref = useLayer(() => finish(false));
  const id = useId();
  return (
    <div class="scrim scrim-center" onClick={(e) => e.target === e.currentTarget && finish(false)}>
      <div class="dialog" role="alertdialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={ref}>
        <h2 id={id}>{item.title}</h2>
        {item.body && <div class="dialog-body">{item.body}</div>}
        <div class="dialog-actions">
          <Button kind={item.danger ? 'danger' : 'primary'} onClick={() => finish(true)}>{item.confirm}</Button>
          <Button onClick={() => finish(false)}>{item.cancel ?? texts(common).cancel}</Button>
        </div>
      </div>
    </div>
  );
}

/** Mounted once, at the root. */
export function MessageHost() {
  const [queue, setQueue] = useState<Pending[]>([]);
  const [note, setNote] = useState<ToastItem | null>(null);
  useEffect(() => {
    showConfirm = (p) => setQueue((q) => [...q, p]);
    showToast = setNote;
    dismiss = () => {
      setNote(null);
      setQueue((q) => {
        for (const p of q) p.answer(false);
        return [];
      });
    };
    return () => {
      dismiss = null;
      showConfirm = null;
      showToast = null;
    };
  }, []);
  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(null), note.action ? 7000 : 3500);
    return () => clearTimeout(timer);
  }, [note]);
  const current = queue[0];
  const shown = note?.action?.stillFits?.() === false ? null : note;
  return createPortal(
    <>
      {current && <ConfirmDialog key={queue.length} item={current} onDone={() => setQueue((q) => q.slice(1))} />}
      <div class="toast-place" role="status" aria-live="polite">
        {shown && (
          <div class="toast" key={shown.id}>
            <span>{shown.text}</span>
            {shown.action && (
              // Closed first, because the action may show a message of its own.
              <button type="button" onClick={() => { setNote(null); shown.action!.run(); }}>{shown.action.label}</button>
            )}
          </div>
        )}
      </div>
    </>,
    document.body,
  );
}
