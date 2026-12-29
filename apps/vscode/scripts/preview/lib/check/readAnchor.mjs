import { findDrawnFrame } from './findDrawnFrame.mjs';
import { readOpened } from './openedAddresses.mjs';
import { readFontMoves } from './readFontMoves.mjs';
import { readTabs } from './readTabs.mjs';

/**
 * How each anchor of a scene is read in the page. VS Code has no names for its elements, so each
 * is found by the class names of the pinned version. The functions run in the page, where
 * `texts`, `pseudo`, `look` and `bands` are defined by `readAnchor`.
 */
const READERS = {
  'line-end': `pseudo('::after')`,
  // Each line from the top with its cells, such as `4 ^ 3 days ago | picture 12 | Fix it`; `^` for a rule above it.
  'commit-column': `lines().map(({ number, top, view }) => {
      const cells = [...view.querySelectorAll('span')].flatMap((span) => ['::before', '::after']
        .map((which) => getComputedStyle(span, which))
        .filter(({ content, display }) => display === 'inline-block' && content !== 'none')
        .map(({ content }) => {
          const [, drawing] = /base64,([^"]+)/.exec(content) ?? [];
          if (drawing === undefined) return content.slice(1, -1).trim();
          const svg = atob(drawing);
          return (svg.includes('<image') ? 'picture ' : 'figure ') + /width="(\\d+)"/.exec(svg)?.[1];
        }));
      const isRuled = [...document.querySelectorAll('.editor-instance .view-overlays .cdr')]
        // A pair of brackets has a border too, but around a letter.
        .some((one) => one.offsetWidth > 100 && getComputedStyle(one).borderTopWidth === '1px'
          && one.getBoundingClientRect().top === top);
      // The first one is the empty place that every line has.
      return cells.length === 0 ? '' : number + (isRuled ? ' ^ ' : ' ') + cells.slice(1).join(' | ');
    }).filter((line) => line !== '')`,
  // Measured at the first letter of each line, the spaces before the code among them. Lines that stick to the top count too.
  'code-place': `(() => {
      const [xs, ys] = [[], []];
      const stuck = [...document.querySelectorAll('.editor-instance .sticky-widget .sticky-line-content')]
        .map((view) => ({ view, top: view.getBoundingClientRect().top }));
      for (const { top, view } of [...lines(), ...stuck]) {
        const walker = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const range = document.createRange();
          range.setStart(walker.currentNode, 0);
          range.setEnd(walker.currentNode, Math.min(1, walker.currentNode.length));
          const box = range.getBoundingClientRect();
          if (box.width > 0) {
            xs.push(box.left);
            ys.push(box.top - top);
            break;
          }
        }
      }
      const margin = document.querySelector('.editor-instance .margin').getBoundingClientRect().right;
      // Less than half a pixel comes from adding up widths, and nobody sees it.
      const isOne = (all) => Math.max(...all) - Math.min(...all) < 0.5;
      return [(isOne(xs) ? 'one place' : 'several places') + ', ' + (isOne(ys) ? 'one height' : 'several heights')
          + ', stuck lines ' + stuck.length,
        'right of the numbers ' + Math.round(xs[0] - margin) + 'px'];
    })()`,
  'comment-boxes': `[...document.querySelectorAll('.review-widget .filename')]
    .map((title) => title.textContent ?? '')`,
  'editor-buttons': `[...document.querySelectorAll('.editor-actions .action-label')]
    .map((button) => button.getAttribute('aria-label') ?? '')`,
  // The slant and the color, as `normal rgba(1, 2, 3, 0.4)`.
  'line-end-look': `look('::after')`,
  hover: `texts('.monaco-hover')`,
  // A closed hover stays in the page.
  'hover-tips': `[...document.querySelectorAll('.monaco-hover [title]')]
    .filter((element) => element.getClientRects().length > 0)
    .map((element) => element.getAttribute('title'))`,
  'code-lens': `texts('.codelens-decoration')`,
  'code-lens-tips': `[...document.querySelectorAll('.codelens-decoration [title]')]
    .map((element) => element.innerText + ' = ' + element.getAttribute('title'))`,
  'status-names': `[...document.querySelectorAll('.statusbar-item [aria-label]')]
    .map((element) => element.getAttribute('aria-label'))`,
  'status-bar': `texts('.statusbar-item')`,
  // The first icon, its width, the text, and whether the item is the first one on the right.
  'status-look': `[...document.querySelectorAll('.statusbar-item[id$="plumbline"]')]
    .map((item) => {
      const icon = item.querySelector('.codicon');
      const [name] = /codicon-(?!modifier)[a-z-]+/.exec(icon.className);
      const left = (one) => one.getBoundingClientRect().left;
      const shown = [...item.parentElement.children].filter((one) => one.offsetWidth > 0);
      const isFirst = shown.every((one) => left(one) >= left(item));
      const isRight = item.parentElement.classList.contains('right-items');
      const at = isFirst && isRight ? 'first on the right' : 'elsewhere';
      return name + ' ' + icon.getBoundingClientRect().width + ', ' + at + ':' + item.innerText;
    })`,
  'side-bar': `texts('.sidebar .pane-body .monaco-list-row')`,
  // The names of the icons, as `sync modifier-spin`.
  'side-bar-icons': `[...document.querySelectorAll('.sidebar .pane-body .monaco-list-row .codicon')]
    .filter((element) => element.getClientRects().length > 0)
    .map((element) => [...element.classList].filter((name) => name.startsWith('codicon-'))
      .map((name) => name.slice('codicon-'.length)).join(' '))`,
  // What stands above the rows of a view.
  'side-bar-notes': `texts('.sidebar .pane-body .message')`,
  // The heads of the views, the names of their buttons, and at the end the part of the window that has the focus.
  'side-bar-heads': `[...texts('.sidebar .pane-header'),
    ...[...document.querySelectorAll('.sidebar .pane-header .action-label')]
      .map((button) => button.getAttribute('aria-label') ?? ''),
    'focus in ' + (document.activeElement?.closest('.part')?.id ?? 'nothing')]`,
  // Each button above a view: its name, its icon or the file of it, and whether VS Code turns the whole button.
  'view-buttons': `[...document.querySelectorAll('.sidebar .composite.title .action-label')].map((button) => {
      const [, icon] = /codicon-(?!modifier)([\\w-]+)/.exec(button.className) ?? [];
      const [, file] = /([\\w-]+)-(?:light|dark)\\.svg/.exec(button.style.backgroundImage) ?? [];
      const ground = getComputedStyle(button).animationName === 'none' ? 'a still' : 'a turning';
      return button.getAttribute('aria-label') + ': ' + (file ?? icon) + ' on ' + ground + ' ground';
    })`,
  list: `texts('.quick-input-list .monaco-list-row')`,
  document: `texts('.editor-instance .view-lines')`,
  changes: `[...texts('.tab.active'), ...texts('.monaco-component.multiDiffEditor')]`,
  // The label behind a line is drawn by its style alone, so its text is that of the line.
  compared: `[...texts('.tab.active'),
    ...[...document.querySelectorAll('.monaco-diff-editor .view-line')].flatMap((line) => {
      const spans = [...line.querySelectorAll('span span')];
      const text = line.innerText.trim();
      const isFaint = spans.some((span) => Number(getComputedStyle(span).opacity) < 1);
      const told = spans.map((span) => getComputedStyle(span, '::after').content)
        .filter((content) => content !== 'none' && content !== 'normal');
      return [...(isFaint ? ['faint: ' + text] : []),
        ...told.map((content) => content.replaceAll('"', '') + ': ' + text)];
    })]`,
  message: `texts('.notification-list-item')`,
  bands: `[...document.querySelectorAll('.editor-instance .glyph-margin-widgets .cgmr')]
    .map((element) => getComputedStyle(element).backgroundImage.replaceAll('%23', '#'))
    .filter((image) => image.includes('svg'))`,
  // Each row of text, those of a wrapped line too, with whether a band fills its height.
  'band-rows': `[...document.querySelectorAll('.editor-instance .view-line')]
    .filter((row) => row.innerText.trim() !== '')
    .map((row) => row.getBoundingClientRect())
    .map(({ top, height }) => bands().some((band) => band.top === top && band.height === height)
      ? 'a band beside the row' : 'no band beside the row')`,
  breakpoint: `[...document.querySelectorAll('.editor-instance .cgmr.codicon-debug-breakpoint')]
    .map((element) => element.getBoundingClientRect())
    .map(({ top, left }) => bands().some((band) => band.top === top && band.right <= left)
      ? 'a breakpoint right of the band' : 'a breakpoint without a band to its left')`,
  // The colors on the scroll bar; only solid ones, since the edges of a mark are blended.
  'scroll-bar': `[...document.querySelectorAll('.editor-instance .decorationsOverviewRuler')]
    .flatMap((canvas) => {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      const colors = new Set();
      for (let at = 0; at < data.length; at += 4) {
        if (data[at + 3] === 255) {
          colors.add('#' + [...data.slice(at, at + 3)]
            .map((part) => part.toString(16).padStart(2, '0')).join(''));
        }
      }
      return [...colors];
    })`,
};

/** The least width that VS Code gives the side bar. */
const NARROWEST = 170;

/** Runs in the page of `Commit Details`: tells for each pull request where its state stands at a width. */
function readPullRows(width) {
  const { body } = document;
  const before = body.style.width;
  body.style.width = `${width}px`;
  const rows = [...document.querySelectorAll('.pulls li:has(.pull)')].map(
    (row) => {
      const name = row.querySelector('.name');
      const range = document.createRange();
      range.selectNodeContents(row.querySelector('.quiet'));
      // Each line of the state, since a box can be narrower than its text.
      const lines = [...range.getClientRects()];
      const button = row.querySelector('.tool')?.getBoundingClientRect();
      // A line below the button is wrong as well once it is wider than the room beside it.
      const isOver = lines.some(({ right }) => button && right > button.left);
      const isBeside = lines[0].top < name.getBoundingClientRect().bottom - 2;
      const tops = [...row.querySelectorAll('.tool')].map(
        (tool) => tool.getBoundingClientRect().top,
      );
      const buttons =
        tops.length > 1
          ? `, ${tops.length} buttons ${new Set(tops).size === 1 ? 'in one line' : 'apart'}`
          : '';
      return `${name.innerText}: ${isBeside ? 'beside' : 'below'}, ${isOver ? 'under the button' : 'clear'}${buttons}`;
    },
  );
  body.style.width = before;
  return rows.join('\n');
}

/** Reads in the narrowest side bar which words of the line for the branch are whole, and which names are cut. */
const readBranchLine = (width) => {
  const { body } = document;
  const before = body.style.width;
  body.style.width = `${width}px`;
  const line = document.querySelector('.branch');
  const { right = 0 } = line?.getBoundingClientRect() ?? {};
  const parts = [...(line?.querySelectorAll('.what, .cut') ?? [])].map(
    (one) => {
      const isWhole =
        one.scrollWidth <= one.clientWidth ||
        (one.clientWidth === 0 && one.getBoundingClientRect().width > 0);
      const isInside = one.getBoundingClientRect().right <= right;
      return `${one.innerText}: ${isInside ? (isWhole ? 'whole' : 'cut') : 'outside'}`;
    },
  );
  const name = line?.querySelector('.place .ref')?.getBoundingClientRect();
  const button = line?.querySelector('button')?.getBoundingClientRect();
  const isCovered =
    name &&
    button &&
    button.left < name.right &&
    button.top < name.bottom &&
    name.top < button.bottom;
  const isBeside = name && button && button.top < name.bottom;
  body.style.width = before;
  return [
    ...parts,
    ...(button ? [`the button stands ${isBeside ? 'beside' : 'below'}`] : []),
    isCovered ? 'a name is covered' : 'no name is covered',
  ].join(', ');
};

/**
 * Tells by the colors on the screen whether the corners of the picture of an author are cut, so that the ground is seen
 * there, and which color its middle has.
 */
async function readPicture(page) {
  const frame =
    (await findDrawnFrame(page, 'main#graph')) ?? (await findDrawnFrame(page));
  const hover = page.locator('.monaco-hover:visible .codicon-picture img');
  const place = (await hover.count()) > 0 ? hover : frame?.locator('.who img');
  const box = await place
    ?.first()
    .boundingBox({ timeout: 1000 })
    .catch(() => null);
  if (!box) {
    return 'no picture';
  }
  const isLoaded = await place
    .first()
    .evaluate((image) => image.complete && image.naturalWidth > 0);
  if (!isLoaded) {
    return 'a picture that is not loaded';
  }
  // A picture can lie between two pixels of the page, and a clip that does is taken larger than it was asked for.
  const EDGE = 3;
  const [x, y] = [Math.floor(box.x) - EDGE, Math.floor(box.y)];
  const clip = {
    ...{ x, y, width: Math.ceil(box.x + box.width) - x },
    height: Math.ceil(box.y + box.height) - y,
  };
  const inClip = { ...box, x: box.x - x, y: box.y - y };
  const shot = await page.screenshot({ clip });
  const colors = await page.evaluate(
    async ([data, { x, y, width, height }, clipWidth]) => {
      const image = new globalThis.Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.width, image.height];
      const pen = canvas.getContext('2d');
      pen.drawImage(image, 0, 0);
      const scale = image.width / clipWidth;
      const at = (across, down) => [
        ...pen.getImageData(Math.floor(across), Math.floor(down), 1, 1).data,
      ];
      const [left, top] = [Math.round(x * scale), Math.round(y * scale)];
      const right = Math.round((x + width) * scale) - 1;
      const bottom = Math.round((y + height) * scale) - 1;
      const middle = (top + bottom) / 2;
      return {
        ground: at(scale, middle),
        middle: at((left + right) / 2, middle),
        corners: [
          ...[at(left, top), at(right, top)],
          ...[at(left, bottom), at(right, bottom)],
        ],
      };
    },
    [shot.toString('base64'), inClip, clip.width],
  );
  const isGround = (color) =>
    color.every((part, at) => Math.abs(part - colors.ground[at]) <= 4);
  if (isGround(colors.middle)) {
    return 'nothing is drawn';
  }
  const middle = colors.middle
    .slice(0, 3)
    .map((part) => part.toString(16).padStart(2, '0'))
    .join('');
  return `${colors.corners.every(isGround) ? 'cut corners' : 'whole corners'}, #${middle}`;
}

/** Reads the shown texts at an anchor of a scene, one line for each element. */
export async function readAnchor(page, anchor) {
  if (anchor === 'hover-names') {
    // What a screen reader is told, the names of buttons that show only an icon among it.
    const hover = page.locator('.monaco-hover:visible').first();
    // It can close between two questions; then there is nothing to read.
    return (await hover.count()) === 0
      ? ''
      : hover.ariaSnapshot({ timeout: 1000 }).catch(() => '');
  }
  if (anchor === 'picture') {
    return readPicture(page);
  }
  if (anchor === 'browser') {
    return readOpened(page);
  }
  if (anchor === 'graph' || anchor === 'graph-names') {
    const frame = await findDrawnFrame(page, 'main#graph');
    const main = frame?.locator('main#graph');
    const read = anchor === 'graph' ? main?.innerText() : main?.ariaSnapshot();
    return (await read?.catch(() => '')) ?? '';
  }
  if (anchor === 'review') {
    const frame = await findDrawnFrame(page, 'main#review');
    const read = frame?.locator('main#review').evaluate((main) => {
      const written = [...main.querySelectorAll('textarea')];
      const pointed = [
        ...main.querySelectorAll('.marks[title], [data-key^=branch][title]'),
      ];
      return [
        main.innerText,
        ...written.map(({ value }) => `[${value}]`),
        ...pointed.map(({ ariaDisabled, title }) =>
          ariaDisabled === 'true' ? `${title} (disabled)` : title,
        ),
      ]
        .join(' ')
        .replaceAll(/\p{Co}/gu, '')
        .replaceAll(/\s+/g, ' ');
    });
    return (await read?.catch(() => '')) ?? '';
  }
  if (anchor === 'review-narrow') {
    const frame = await findDrawnFrame(page, 'main#review');
    return (
      (await frame?.evaluate(readBranchLine, NARROWEST).catch(() => '')) ?? ''
    );
  }
  if (anchor === 'review-body') {
    const frame = await findDrawnFrame(page, 'main#review');
    const read = frame?.locator('.body').evaluate((body) => {
      const kinds = [...body.querySelectorAll('*')].map(
        (one) => `${one.localName}(${one.getAttributeNames().join(' ')})`,
      );
      // The letters of the icon font are no words.
      const words = body.innerText
        .replaceAll(/\p{Co}/gu, '')
        .replaceAll(/\s+/g, ' ');
      return `<${[...new Set(kinds)].toSorted().join(' ')}> ${words}`;
    });
    return (await read?.catch(() => '')) ?? '';
  }
  if (anchor === 'graph-columns') {
    // How far the name of each column stands from the texts below it, in pixels.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() => {
        const row = document.querySelector('.row:has(.id)');
        const left = (one) => one?.getBoundingClientRect().left ?? NaN;
        const howAre = (cells) =>
          [...document.querySelectorAll(cells)].some(
            (one) => one.scrollWidth > one.clientWidth,
          )
            ? 'cut'
            : 'whole';
        return [
          ...['date', 'author', 'id'].map((name) => {
            const at = `:scope > .${name}`;
            const head = document.querySelector('.head').querySelector(at);
            return `${name} ${Math.round(left(row?.querySelector(at)) - left(head))}`;
          }),
          `dates ${howAre('.row > .date')}`,
        ].join(', ');
      })) ?? ''
    );
  }
  if (anchor === 'graph-tools') {
    // Which icon each button of the bar has now, and whether it turns.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() =>
        [...document.querySelectorAll('.bar button:has(.codicon)')]
          .map((button) => {
            const { classList, className } = button.querySelector('.codicon');
            const [, name] = /codicon-([a-z-]+)/.exec(className);
            const how = classList.contains('turns') ? ' turns' : '';
            return `${button.getAttribute('aria-label')}: ${name}${how}`;
          })
          .join('\n'),
      )) ?? ''
    );
  }
  if (anchor === 'graph-widths') {
    // How wide each column of a row is, in pixels, and what no column takes.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() => {
        const row = document.querySelector('.row:has(.id)');
        const cells = [...row.children];
        const names = ['graph', 'titles', 'date', 'author', 'id'];
        const { right } = row.getBoundingClientRect();
        const end = Math.max(
          ...cells.map((one) => one.getBoundingClientRect().right),
        );
        return [
          ...cells.map((one, at) => `${names[at]} ${one.offsetWidth}`),
          `left over ${Math.round(right - end)}`,
        ].join(', ');
      })) ?? ''
    );
  }
  if (anchor === 'graph-menu') {
    // The entries of the open menu, each with why it is dimmed.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() =>
        [...document.querySelectorAll('.menu button')]
          .map((button) => {
            const name = button.querySelector('.name').textContent;
            const isDimmed = button.getAttribute('aria-disabled') === 'true';
            return isDimmed ? `${name} (${button.title})` : name;
          })
          .join('\n'),
      )) ?? ''
    );
  }
  if (anchor === 'graph-labels') {
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() => {
        const canvas = document.querySelector('.space canvas');
        const pen = canvas.getContext('2d');
        const { height, top } = canvas.getBoundingClientRect();
        const scale = canvas.height / height;
        return [...document.querySelectorAll('.row .ref:not(.more)')]
          .map((ref) => {
            const row = ref.closest('.row');
            const box = row.getBoundingClientRect();
            const middle = Math.round((box.top + box.height / 2 - top) * scale);
            // A dot in another color than its name leaves no pixel of it on the middle of the row.
            const { data } = pen.getImageData(0, middle, canvas.width, 1);
            const color = row.style.getPropertyValue('--line');
            const [r, g, b] = color.match(/\d+/g) ?? [];
            const isLike = Array.from({ length: canvas.width }).some(
              (_, x) =>
                data[4 * x] === Number(r) &&
                data[4 * x + 1] === Number(g) &&
                data[4 * x + 2] === Number(b),
            );
            const ground = globalThis.getComputedStyle(ref).backgroundColor;
            const isFilled =
              !ref.matches('.now') || ground === `rgb(${r}, ${g}, ${b})`;
            return `${ref.innerText.trim()}: ${isLike && isFilled ? 'like' : 'unlike'} its line`;
          })
          .join('\n');
      })) ?? ''
    );
  }
  if (anchor === 'graph-room') {
    // Whether the name of each reference is cut, and how wide the title behind it is, in pixels.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() =>
        [...document.querySelectorAll('.row:has(.subject) .ref:not(.more)')]
          .map((ref) => {
            const name = ref.querySelector('span:not(.codicon)');
            const title = ref.closest('.row').querySelector('.subject');
            const isCut = name.scrollWidth > name.clientWidth;
            return `${name.innerText}: ${isCut ? 'cut' : 'whole'}, title ${title.offsetWidth}`;
          })
          .join('\n'),
      )) ?? ''
    );
  }
  if (anchor === 'graph-message') {
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() => {
        const piece = document.querySelector('.details .piece');
        const last = piece?.querySelector('main > :last-child');
        if (!last) {
          return '';
        }
        const more = piece.querySelector('.more');
        const below = last.getBoundingClientRect().bottom;
        const isSeen = below <= piece.getBoundingClientRect().bottom;
        return [
          piece.scrollHeight > piece.clientHeight ? 'scrolls' : 'stands',
          more?.offsetHeight > 0 ? more.innerText : 'no button',
          `the end is ${isSeen ? 'in' : 'out of'} sight`,
        ].join(', ');
      })) ?? ''
    );
  }
  if (anchor === 'graph-picked') {
    // Which row is picked, whether it is in sight with its details under it, how far down it is, and where the keys go.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(() => {
        const row = document.querySelector('.row[aria-selected=true]');
        const list = document.querySelector('.rows');
        if (row === null) {
          return 'nothing';
        }
        const [box, all] = [row, list].map((one) =>
          one.getBoundingClientRect(),
        );
        const details = document.querySelector('.details');
        const under = details?.getBoundingClientRect();
        const isSeen = box.top >= all.top && box.bottom <= all.bottom;
        const isOpen =
          Math.abs((under?.top ?? NaN) - box.bottom) < 2 &&
          under.bottom <= all.bottom;
        const down = Math.round((100 * (box.top - all.top)) / all.height);
        const hasKeys = document.activeElement === list;
        return [
          row.querySelector('.subject')?.innerText,
          isSeen ? 'in sight' : 'out of sight',
          isOpen ? 'open' : 'closed',
          `${down}% down`,
          hasKeys ? 'has the keys' : 'without the keys',
        ].join(', ');
      })) ?? ''
    );
  }
  if (anchor === 'graph-found') {
    // The letters that are painted by ranges, which no element tells of.
    const frame = await findDrawnFrame(page, 'main#graph');
    return (
      (await frame?.evaluate(
        () =>
          [...(globalThis.CSS.highlights.get('found') ?? [])]
            .map((range) => `found ${range}`)
            .join('\n') || 'no letters',
      )) ?? ''
    );
  }
  if (anchor === 'graph-icons' || anchor === 'commit-details-icons') {
    const place = anchor === 'graph-icons' ? ['main#graph'] : [];
    const frame = await findDrawnFrame(page, ...place);
    return (await frame?.evaluate(readFontMoves)) ?? '';
  }
  if (anchor === 'commit-details-names') {
    const frame = await findDrawnFrame(page);
    return frame === undefined ? '' : frame.locator('main').ariaSnapshot();
  }
  if (anchor === 'commit-details-tabs') {
    return readTabs(page);
  }
  if (anchor === 'commit-details-narrow') {
    const frame = await findDrawnFrame(page);
    return (await frame?.evaluate(readPullRows, NARROWEST)) ?? '';
  }
  if (anchor === 'commit-details') {
    const frame = await findDrawnFrame(page);
    const text = await frame
      ?.evaluate(() => document.body.innerText)
      .catch(() => '');
    return text ?? '';
  }
  const lines = await page.evaluate(`(() => {
    const texts = (selector) => [...document.querySelectorAll(selector)]
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => element.innerText);
    const drawn = (which) => [...document.querySelectorAll('.editor-instance .view-lines span')]
      .map((element) => getComputedStyle(element, which))
      .filter(({ content }) => content.startsWith('"'));
    const pseudo = (which) => drawn(which).map(({ content }) => content.slice(1, -1));
    const look = (which) => drawn(which).map(({ fontStyle, color }) => fontStyle + ' ' + color);
    // The lines of the file in sight, from the top, with their numbers.
    const lines = () => {
      const numbers = new Map([...document.querySelectorAll('.editor-instance .line-numbers')]
        .map((one) => [one.getBoundingClientRect().top, one.innerText]));
      return [...document.querySelectorAll('.editor-instance .view-lines .view-line')]
        .map((view) => ({ view, top: view.getBoundingClientRect().top }))
        .sort((a, b) => a.top - b.top)
        .map((line) => ({ ...line, number: numbers.get(line.top) ?? '-' }));
    };
    const bands = () => [...document.querySelectorAll('.editor-instance .glyph-margin-widgets .cgmr')]
      .filter((element) => getComputedStyle(element).backgroundImage.includes('svg'))
      .map((element) => element.getBoundingClientRect());
    return ${READERS[anchor]};
  })()`);
  return lines
    .join('\n')
    .replaceAll('\u00a0', ' ')
    .replaceAll('\u200c', '')
    .replaceAll(/[ \t]+/g, ' ');
}
