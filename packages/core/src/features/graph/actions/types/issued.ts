/** Known only here, so that no other module can write a value of an issued type. */
declare const issued: unique symbol;

/** What only this module gives out, and takes back once. */
export interface Issued {
  readonly [issued]: true;
}
