# page-messages — Contract

## API Contracts

- A reader gives `{ value }`, or nothing when the value is not what it should be. So a value that is `undefined` or false is
  told from one that was refused.
- `shape` asks for a reader for each field of its type, and for one made by `optional` where the field may be missing. A
  field that the type gets later does not compile without one. Fields that no reader names are left out.
- Texts, lists and numbers are read only with their limits, for a stranger chooses how long they are.

## Acceptance Criteria

### AC-page-messages-readers — what is read and what is refused

- Each kind of value with its limits; an object with another field, a missing one and one that may be missing; values that
  belong together; names that every object has.

## Last Updated

With every change to how a value is read.
