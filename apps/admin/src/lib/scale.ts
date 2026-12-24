/** The top of a chart's axis: the smallest of 1, 2, 5, 10, 20, 50 ... that holds every value. */
export function niceTop(values: readonly number[]): number {
  const most = Math.max(...values, 1);
  const size = 10 ** Math.floor(Math.log10(most));
  return [1, 2, 5, 10].map((step) => step * size).find((top) => top >= most)!;
}
