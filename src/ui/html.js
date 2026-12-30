// Small builders for the panels' HTML. They only join strings: pass every value that comes from a
// project, a script, a file or an AI through esc() before it goes in. options() escapes for you.
import { esc } from '../engine/units.js';

// The HTML when the condition holds, else nothing.
export const when = (condition, html) => (condition ? html : '');

// Each item rendered, joined with nothing between.
export const each = (items, render) => items.map(render).join('');

// A boolean attribute such as ' selected' or ' disabled', present only when the condition holds.
export const flag = (name, condition) => (condition ? ` ${name}` : '');

// <option> elements. A choice is [value, label], or a plain label that is also its value.
export function options(choices, selected) {
  return each(choices, choice => {
    const [value, label] = Array.isArray(choice) ? choice : [null, choice];
    const valueAttr = value === null ? '' : ` value="${esc(value)}"`;
    const isSelected = String(value ?? label) === String(selected);
    return `<option${valueAttr}${flag('selected', isSelected)}>${esc(label)}</option>`;
  });
}

// '$1,234': whole dollars, for totals.
export const money = dollars => '$' + Math.round(dollars).toLocaleString('en-US');

// '45%' from a fraction such as 0.45.
export const percent = fraction => Math.round(fraction * 100) + '%';
