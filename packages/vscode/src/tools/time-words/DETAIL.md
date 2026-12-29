# time-words — Contract

## Requirements

Every place that shows when something was says it in the same words, so that two of them beside each other can be compared.

## API Contracts

- Relative time: under a minute `just now`; minutes under an hour; hours under a
  day; `yesterday` under two days; days under 30; months (30-day) under 365 days;
  years after. Time in the future reads as `just now`.
- A short age for a narrow list is the count with `m`, `h`, `d`, `mo` or `y` right behind it, and `now` under a minute and for a
  time in the future.
- A time of today is written as `3:05 PM`.
- The absolute date is the local date in `Dec 19, 2026` form, and a moment has its time behind it: `Dec 19, 2026, 3:05 PM`. What
  formats a moment is kept for each zone, for it takes longer to make than hundreds of moments to write.

## Acceptance Criteria

Each group is bound by one test file through its `filid:contract` marker.

### AC-time-words-times — times

- Relative times, the short ones, absolute dates, the time of day and moments follow the contracts above.

## Last Updated

With every change to a text, a rule or a trigger above.
