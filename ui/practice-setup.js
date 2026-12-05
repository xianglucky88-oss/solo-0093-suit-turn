import { deck } from '../domain/deck.js';
import { suits, suitNames } from '../domain/suits.js';
import { practiceSeatNames } from '../domain/practice.js';
import { cardLabel } from './card-label.js';

export const exampleSetup = {
  leadSeat: 0,
  trump: 'wave',
  hands: [['ember-2', 'ember-6'], ['wave-2', 'leaf-4'], ['leaf-5', 'leaf-6']],
  rack: ['ember-3', 'leaf-1'],
};

function cardOptions() {
  return suits.map(suit => {
    const group = document.createElement('optgroup');
    group.label = suitNames[suit];
    group.append(...deck.filter(card => card.suit === suit).map(card => {
      const option = document.createElement('option');
      option.value = card.id;
      option.textContent = cardLabel(card);
      return option;
    }));
    return group;
  });
}

function cardSelect(id, labelText, onPick) {
  const label = document.createElement('label');
  label.append(labelText);
  const select = document.createElement('select');
  select.id = id;
  select.dataset.practiceCard = '';
  select.append(...cardOptions());
  select.onchange = onPick;
  label.append(select);
  return label;
}

function seatSlotId(seat, slot) { return `hand-${seat}-${slot}`; }

export function buildSetupForm() {
  const onPick = () => refreshAvailability();
  const handHost = document.getElementById('practiceHands');
  handHost.replaceChildren(...practiceSeatNames.map((name, seat) => {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = `${name} 手牌`;
    group.append(legend, ...[0, 1].map(slot => cardSelect(seatSlotId(seat, slot), `第 ${slot + 1} 张`, onPick)));
    return group;
  }));
  const rackHost = document.getElementById('practiceRack');
  const rackGroup = document.createElement('fieldset');
  const rackLegend = document.createElement('legend');
  rackLegend.textContent = '公开架牌';
  rackGroup.append(rackLegend, ...[0, 1].map(slot => cardSelect(`rack-${slot}`, `第 ${slot + 1} 张`, onPick)));
  rackHost.replaceChildren(rackGroup);
  const lead = document.getElementById('practiceLeadSeat');
  lead.replaceChildren(...practiceSeatNames.map((name, seat) => new Option(name, String(seat))));
  const trump = document.getElementById('practiceTrumpSuit');
  trump.replaceChildren(...suits.map(suit => new Option(suitNames[suit], suit)));
  fillExample();
}

export function refreshAvailability() {
  const selects = [...document.querySelectorAll('[data-practice-card]')];
  const chosen = selects.map(select => select.value);
  for (const select of selects) {
    for (const option of select.options) {
      option.disabled = option.value !== select.value && chosen.includes(option.value);
    }
  }
}

export function fillExample() {
  exampleSetup.hands.forEach((hand, seat) => hand.forEach((id, slot) => {
    document.getElementById(seatSlotId(seat, slot)).value = id;
  }));
  exampleSetup.rack.forEach((id, slot) => { document.getElementById(`rack-${slot}`).value = id; });
  document.getElementById('practiceLeadSeat').value = String(exampleSetup.leadSeat);
  document.getElementById('practiceTrumpSuit').value = exampleSetup.trump;
  refreshAvailability();
}

export function readSetup() {
  return {
    leadSeat: Number(document.getElementById('practiceLeadSeat').value),
    trump: document.getElementById('practiceTrumpSuit').value,
    hands: practiceSeatNames.map((_, seat) => [0, 1].map(slot => document.getElementById(seatSlotId(seat, slot)).value)),
    rack: [0, 1].map(slot => document.getElementById(`rack-${slot}`).value),
  };
}
