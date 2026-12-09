import { Job } from '../core/models';

export function salaryRange(job: Pick<Job, 'salaryMin' | 'salaryMax'>): string | undefined {
  const money = (value: number) => value.toLocaleString('en-US');
  const { salaryMin: min, salaryMax: max } = job;

  if (min !== null && max !== null) return `${money(min)} – ${money(max)} a year`;
  if (min !== null) return `From ${money(min)} a year`;
  if (max !== null) return `Up to ${money(max)} a year`;
  return undefined;
}
