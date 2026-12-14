// An entry opened at one field (`?field=title`), as the live site's
// <VendaEdit> links open it: that field comes into view, focused, and marked
// for a moment. Editors put `data-field` on each field they show.

const FOCUSABLE = 'input, textarea, select, button, [contenteditable="true"]';

/** Looks for the field a few times while the editor draws, then gives up. */
export function focusNamedField(tries = 30) {
  const key = new URLSearchParams(window.location.search).get('field');

  if (key === null) return;

  const target = document.querySelector<HTMLElement>(
    `[data-field="${CSS.escape(key)}"]`
  );

  if (target === null) {
    if (tries > 0) setTimeout(() => focusNamedField(tries - 1), 100);

    return;
  }

  const focus = () =>
    (target.matches(FOCUSABLE)
      ? target
      : target.querySelector<HTMLElement>(FOCUSABLE)
    )?.focus({ preventScroll: true });

  target.scrollIntoView({ block: 'center' });
  focus();
  // Some inputs draw again once their options arrive, dropping the focus.
  setTimeout(() => {
    if (!target.contains(document.activeElement)) focus();
  }, 400);
  target.classList.add('field-called');
  setTimeout(() => target.classList.remove('field-called'), 2400);
}
