// Date range check for the usage statistics page (SS-02). The server checks the same rule
// (server/routes/analytics.js) and answers with the same message.
export const RANGE_ORDER_ERROR = 'The start date cannot be later than the end date.';

/** Returns an error message for the From field, or '' when the range is fine. Dates are YYYY-MM-DD. */
export function rangeError({ from, to }) {
  return from && to && from > to ? RANGE_ORDER_ERROR : '';
}
