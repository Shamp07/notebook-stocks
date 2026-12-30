/** 시각은 모두 한국 시각으로 초까지 적는다. `2027-01-05T10:30:15` */
export function koreanTime(ms: number): string {
  return new Date(ms + 9 * 60 * 60 * 1000).toISOString().slice(0, 19)
}
