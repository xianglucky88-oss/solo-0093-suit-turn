export const halfLength = 3;
export function validateContract(goals) {
  if (!Array.isArray(goals) || goals.length !== 2 || goals.some(n => !Number.isInteger(n) || n < 0 || n > halfLength)) {
    throw new Error('每半局的承诺须是 0 至 3 的整数');
  }
  return [...goals];
}
export function halfOf(completed) { return completed < halfLength ? 0 : 1; }
