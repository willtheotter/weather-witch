// Turns raw request errors into something a person can act on.
export function friendlyError(error) {
  if (error?.reason) return error.reason.charAt(0).toLowerCase() + error.reason.slice(1);
  const text = String(error?.message ?? error ?? '');
  if (/\b429\b/.test(text)) return 'the data service is getting too many requests right now. Wait a minute and try again';
  if (/timed? ?out|TimeoutError|aborted/i.test(text)) return 'the data service took too long to answer';
  if (/Failed to fetch|NetworkError|Load failed/i.test(text)) return 'it couldn’t be reached. Check your connection';
  if (/\b5\d\d\b/.test(text)) return 'the data service is having trouble right now';
  return text || 'something went wrong';
}
