import { format, parse, endOfMonth, addMonths, isValid, parseISO } from 'date-fns';

/**
 * Parse a date string in various formats
 */
export function parseDate(dateStr: string): Date {
  // Try ISO format first
  let date = parseISO(dateStr);
  if (isValid(date)) return date;

  // Try MM/DD/YYYY format
  date = parse(dateStr, 'M/d/yyyy', new Date());
  if (isValid(date)) return date;

  // Try YYYY-MM-DD format
  date = parse(dateStr, 'yyyy-MM-dd', new Date());
  if (isValid(date)) return date;

  // Try MMM-YYYY format
  date = parse(dateStr, 'MMM-yyyy', new Date());
  if (isValid(date)) return date;

  throw new Error(`Unable to parse date: ${dateStr}`);
}

/**
 * Format date as MMM-YYYY (e.g., "Dec-2025")
 */
export function formatMonthYear(date: Date): string {
  return format(date, 'MMM-yyyy');
}

/**
 * Format date as YYYY-MM-DD
 */
export function formatISODate(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Get the end of month for a given date
 */
export function getEndOfMonth(date: Date): Date {
  return endOfMonth(date);
}

/**
 * Calculate the MonthEnding date given AgreementVintage and age
 * MonthEnding == EOMONTH(DATEADD(month, age, AgreementVintage))
 */
export function calculateMonthEnding(agreementVintage: Date, age: number): Date {
  const projected = addMonths(agreementVintage, age);
  return endOfMonth(projected);
}

/**
 * Calculate the age (MonthSinceOrigination) given vintage and monthEnding
 */
export function calculateAge(agreementVintage: Date, monthEnding: Date): number {
  const vintageYear = agreementVintage.getFullYear();
  const vintageMonth = agreementVintage.getMonth();
  const endingYear = monthEnding.getFullYear();
  const endingMonth = monthEnding.getMonth();

  return (endingYear - vintageYear) * 12 + (endingMonth - vintageMonth);
}

/**
 * Create a unique key for vintage + channel combination
 */
export function createVintageKey(vintage: Date, channel: string): string {
  return `${formatMonthYear(vintage)}_${channel}`;
}

/**
 * Create a unique key for matrix cell (vintage + monthEnding)
 */
export function createCellKey(vintage: Date, monthEnding: Date): string {
  return `${formatISODate(vintage)}_${formatISODate(monthEnding)}`;
}

/**
 * Parse vintage key back to components
 */
export function parseVintageKey(key: string): { vintage: string; channel: string } {
  const [vintage, channel] = key.split('_');
  return { vintage, channel };
}

/**
 * Get sorted unique dates from an array
 */
export function getUniqueSortedDates(dates: Date[]): Date[] {
  const uniqueMap = new Map<number, Date>();
  dates.forEach(d => uniqueMap.set(d.getTime(), d));
  return Array.from(uniqueMap.values()).sort((a, b) => a.getTime() - b.getTime());
}

/**
 * Check if two dates are the same month and year
 */
export function isSameMonthYear(date1: Date, date2: Date): boolean {
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth()
  );
}
