export const seatNames = ['你','北席','南席'];
export function nextSeat(seat) { return (seat + 1) % seatNames.length; }
