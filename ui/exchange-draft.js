export function createHumanDraft(cells) {
  return {
    own: cells
      .filter(cell => cell.initialOwner === 0)
      .map(cell => ({
        cellId: cell.id,
        suit: cell.suit ?? 'any',
        offer: true,
        price: 2,
        toSeat: 1,
      })),
    incoming: cells
      .filter(cell => cell.initialOwner !== 0)
      .map(cell => ({
        cellId: cell.id,
        fromSeat: cell.initialOwner,
        request: false,
        price: 2,
      })),
  };
}

export function draftToHumanReport(draft) {
  return {
    seat: 0,
    outgoing: (draft.own ?? [])
      .filter(row => row.offer)
      .map(row => ({
        id: `human-out-${row.cellId}`,
        cellId: row.cellId,
        price: Number(row.price),
        acceptSeats: [Number(row.toSeat)],
      })),
    incoming: (draft.incoming ?? [])
      .filter(row => row.request)
      .map(row => ({
        id: `human-in-${row.cellId}`,
        cellId: row.cellId,
        price: Number(row.price),
        acceptSeats: [Number(row.fromSeat)],
      })),
  };
}

export function readDraftFromForm(root) {
  const own = [...root.querySelectorAll('[data-role="own-row"]')].map(row => ({
    cellId: row.dataset.cellId,
    offer: row.querySelector('[data-field="offer"]').checked,
    suit: row.querySelector('[data-field="suit"]').value,
    price: row.querySelector('[data-field="price"]').valueAsNumber,
    toSeat: row.querySelector('[data-field="toSeat"]').valueAsNumber,
  }));
  const incoming = [...root.querySelectorAll('[data-role="incoming-row"]')].map(row => ({
    cellId: row.dataset.cellId,
    fromSeat: row.querySelector('[data-field="fromSeat"]').valueAsNumber,
    request: row.querySelector('[data-field="request"]').checked,
    price: row.querySelector('[data-field="price"]').valueAsNumber,
  }));
  return { own, incoming };
}
