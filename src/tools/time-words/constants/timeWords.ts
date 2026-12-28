/** How times are written, wherever one is shown. */
export const TIME_WORDS = {
  /** The locale of dates and numbers, and the options of an absolute date: `Dec 19, 2026`. */
  dateLocale: 'en-US',
  dateFormat: { month: 'short', day: 'numeric', year: 'numeric' } as const,
  relative: {
    justNow: 'just now',
    yesterday: 'yesterday',
    /** The word after a count and its unit. */
    ago: 'ago',
    /** Singular and plural forms by unit. */
    units: {
      minute: ['minute', 'minutes'],
      hour: ['hour', 'hours'],
      day: ['day', 'days'],
      month: ['month', 'months'],
      year: ['year', 'years'],
    },
    /** The same for a narrow list: right after the count, without `ago`. */
    short: {
      now: 'now',
      ...{ minute: 'm', hour: 'h', day: 'd', month: 'mo', year: 'y' },
    },
  },
  /** A time of today: `3:05 PM`. */
  clockFormat: { hour: 'numeric', minute: '2-digit' } as const,
} as const;
