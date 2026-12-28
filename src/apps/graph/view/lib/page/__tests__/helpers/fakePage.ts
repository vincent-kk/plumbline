/** What the listeners of an element are called with. */
type Heard = (event: object) => void;

/**
 * An element as far as the page needs one, which a test without a browser can press, scroll and read. It has no size but
 * the height that a test gives it, and no style counts.
 */
export class FakeElement {
  className = '';
  readonly style: Record<string, unknown> = { setProperty: () => undefined };
  readonly dataset = {};
  hidden = false;
  disabled = false;
  readOnly = false;
  scrollTop = 0;
  clientHeight = 0;
  readonly offsetTop = 0;
  id = '';
  tabIndex = 0;
  readonly clientWidth = 0;
  readonly offsetWidth = 0;
  textContent = '';
  /** What is written in it, as in a field. */
  value = '';
  /** Whether it is ticked, as a box. */
  checked = false;
  private children: (FakeElement | string)[] = [];
  private parent: FakeElement | undefined;
  private readonly attributes = new Map<string, string>();
  private readonly heard = new Map<string, Heard[]>();

  /** @param tag - Its name, such as `dialog`. */
  constructor(private readonly tag = 'div') {}

  readonly classList = {
    add: (name: string) => this.classList.toggle(name, true),
    contains: (name: string) => this.className.split(' ').includes(name),
    remove: (name: string) => this.classList.toggle(name, false),
    toggle: (name: string, isOn = !this.classList.contains(name)) => {
      const others = this.className.split(' ').filter((one) => one !== name);
      this.className = [...others, ...(isOn ? [name] : [])].join(' ');
    },
  };

  append(...added: (FakeElement | string)[]): void {
    added.forEach((one) => {
      if (one instanceof FakeElement) {
        one.parent = this;
      }
    });
    this.children.push(...added);
  }
  prepend(...added: (FakeElement | string)[]): void {
    this.append(...added);
  }
  replaceChildren(...added: (FakeElement | string)[]): void {
    this.children = [];
    this.append(...added);
  }
  replaceWith(next: FakeElement): void {
    const { parent } = this;
    if (parent !== undefined) {
      parent.children[parent.children.indexOf(this)] = next;
      next.parent = parent;
    }
  }
  remove(): void {
    const { parent } = this;
    if (parent !== undefined) {
      parent.children = parent.children.filter((one) => one !== this);
      this.parent = undefined;
    }
  }
  /** Every element below it, itself first. */
  all(): FakeElement[] {
    const below = this.children.filter((one) => one instanceof FakeElement);
    return [this, ...below.flatMap((one) => one.all())];
  }
  /** @param selector - One class or the name of a tag; anything else is not here. */
  private isOf(selector: string): boolean {
    const [, name] = /^\.([\w-]+)$/.exec(selector) ?? [];
    return name === undefined
      ? this.tag === selector
      : this.classList.contains(name);
  }
  querySelectorAll(selector: string): FakeElement[] {
    const [, ...below] = this.all();
    return below.filter((one) => one.isOf(selector));
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  /** Whether it is in another one, since no test has a document. */
  get isConnected(): boolean {
    return this.parent !== undefined;
  }
  getBoundingClientRect(): object {
    return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
  }
  closest(selector: string): FakeElement | null {
    return this.isOf(selector)
      ? this
      : (this.parent?.closest(selector) ?? null);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  addEventListener(name: string, hears: Heard): void {
    this.heard.set(name, [...(this.heard.get(name) ?? []), hears]);
  }
  contains(other: FakeElement | null): boolean {
    return other !== null && this.all().includes(other);
  }
  /** Nothing is painted. */
  getContext(): null {
    return null;
  }
  focus(): void {}
  select(): void {}
  setSelectionRange(): void {}
  showModal(): void {}
  close(): void {
    this.heard.get('close')?.forEach((hears) => hears({}));
  }
  /** Scrolls it, as a user does. */
  scrollTo(top: number): void {
    this.scrollTop = top;
    this.heard.get('scroll')?.forEach((hears) => hears({}));
  }
  press(): void {
    this.heard.get('click')?.forEach((hears) => hears({}));
  }
  /** Has it hear the right button on something in it. */
  pressRight(target: FakeElement): void {
    const event = { target, clientX: 0, clientY: 0, preventDefault: () => {} };
    this.heard.get('contextmenu')?.forEach((hears) => hears(event));
  }
  /**
   * Has it hear a key or a press on something in it.
   * @returns Whether that was held back, so that a browser would do nothing more.
   */
  isHeld(name: 'keydown' | 'click', target: FakeElement, key = ''): boolean {
    let isHeld = false;
    const preventDefault = () => {
      isHeld = true;
    };
    const event = { target, key, preventDefault, stopPropagation: () => {} };
    this.heard.get(name)?.forEach((hears) => hears(event));
    return isHeld;
  }
  /** Has it hear that the user chose something else in it. */
  change(): void {
    this.heard.get('change')?.forEach((hears) => hears({}));
  }
  /** All that is written in it and below it. */
  text(): string {
    return (
      this.textContent +
      this.children
        .map((one) => (typeof one === 'string' ? one : one.text()))
        .join('')
    );
  }
  /** Has it hear a press twice on something in it. */
  pressTwice(target: FakeElement): void {
    this.heard.get('dblclick')?.forEach((hears) => hears({ target }));
  }
}

/** What the page takes from the browser around it, for `vi.stubGlobal`. */
export const FAKE_BROWSER = {
  document: {
    createElement: (tag: string) => new FakeElement(tag),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    activeElement: null,
    documentElement: new FakeElement(),
  },
  window: {
    setTimeout: (what: () => void, ms: number) => setTimeout(what, ms),
    clearTimeout: (timer?: ReturnType<typeof setTimeout>) =>
      clearTimeout(timer),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  },
  innerWidth: 1000,
  innerHeight: 1000,
  Element: FakeElement,
  /** No field here grows with its text. */
  HTMLTextAreaElement: class {},
  /** No theme names a color. */
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  Highlight: Set,
  CSS: { highlights: new Map() },
  ResizeObserver: class {
    observe(): void {}
  },
};
