// The Build tab's Shop stock box: the shop's stock list, editable, the stock sizes the build uses,
// and walls that could be resized to fit stock.
import { stockFits } from '../engine/fit-stock.js';
import { buildOnce } from '../engine/shift.js';
import { sizesUsed, stockKey, stockLabel } from '../engine/stock.js';
import { esc, feetAndInches } from '../engine/units.js';
import { flag, when, each, money } from './html.js';
import { app } from './state.js';

// The shop's stock list, editable, and the stock sizes this build uses with how many come from
// stock. Open when the shop has entered stock.
export function stockBox(list, scenes) {
  const stock = app.project.stock;
  const fromStock = new Map(list.fromStock.map(size => [size.stock, size]));
  const pulled = list.fromStock.reduce((sum, size) => sum + size.used, 0);
  const used = sizesUsed(scenes);
  return `<details${flag('open', stock.length)}><summary>Shop stock${when(
    stock.length,
    `: ${pulled} unit${pulled === 1 ? '' : 's'} from stock`,
  )}</summary><p class="s">Hard flats and platform decks your shop already owns. A unit of exactly
    the same size comes from stock: it is painted, not built. Each is used once.</p>${when(
      stock.length,
      `<table><thead><tr><th>Stock</th><th>Width</th><th>Height or depth</th><th class="n">How many
      </th><th></th></tr></thead><tbody>${each(stock, stockRow)}</tbody></table>`,
    )}<div class="row"><button data-a="addstock" data-kind="flat">Add stock flats</button><button
    data-a="addstock" data-kind="platform">Add stock platform decks</button></div>${when(
      used.length,
      `<h4>Stock sizes this build uses</h4><table><thead><tr><th>Size</th><th class="n">Needed</th>
      <th class="n">From stock</th><th></th></tr></thead><tbody>${each(
        used,
        size => `<tr><td>${esc(stockLabel(size.stock))}</td><td class="n">${size.count}</td>
          <td class="n">${fromStock.get(size.stock)?.used ?? 0}</td><td>${when(
            !fromStock.has(size.stock),
            `<button class="x" data-a="ownsize" data-key="${esc(size.stock)}"
              data-count="${size.count}">We own these</button>`,
          )}</td></tr>`,
      )}</tbody></table>`,
    )}${fitOffers()}</details>`;
}

// Fit to stock offers for the whole show, whichever scenes the Build tab shows. Stock is shared
// by the show, and a wall reused in later scenes must be resized with its copies.
export const showStockFits = () =>
  stockFits(
    buildOnce(app.project.scenes).scenes,
    app.project.prices,
    app.project.stock,
    app.project.stage,
  );

// Walls that could come wholly from stock if resized a little, each with a Resize button.
function fitOffers() {
  const offers = showStockFits();
  return when(
    offers.length,
    `<h4>Fit to stock</h4><table><tbody>${each(
      offers,
      offer => `<tr><td><b>${esc(offer.name)}</b>${when(
        offer.ids.length > 1,
        ` (used in ${offer.ids.length} scenes)`,
      )}: ${feetAndInches(offer.w)} wide,
        ${feetAndInches(offer.h)} tall uses ${offer.units} stock flats, saves about
        ${money(offer.saves)}</td><td><button class="x" data-a="fitstock" data-id="${offer.id}"
        >Resize</button></td></tr>`,
    )}</tbody></table><p class="s">For the whole show. Placeholder prices. Resizing changes the
    set: check the ground plan afterwards.</p>`,
  );
}

// One stock entry: its kind, sizes in feet and inches, a count, and Remove.
function stockRow(entry, index) {
  const other = entry.kind === 'flat' ? 'height' : 'depth';
  const label = stockLabel(stockKey(entry));
  const size = (
    field,
    value,
  ) => `<input data-sk="${index}:${field}" aria-label="${field} of ${label}" size="6"
      value="${feetAndInches(value)}">`;
  return `<tr><td>${entry.kind === 'flat' ? 'Hard flats' : 'Platform decks'}</td>
    <td>${size('width', entry.width)}</td><td>${size(other, entry[other])}</td>
    <td class="n"><input data-sk="${index}:count" inputmode="numeric" size="4"
      aria-label="How many of ${label}" value="${entry.count}"></td>
    <td><button class="x" data-a="rmstock" data-i="${index}">Remove</button></td></tr>`;
}
