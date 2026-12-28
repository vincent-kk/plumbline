// filid:contract AC-graph-view-speaker
import { describe, expect, it } from 'vitest';
import { createSpeaker } from '../lib/model/createSpeaker';

describe('the speaker', () => {
  it('knows what was pressed from what the page says by itself', () => {
    const said: object[] = [];
    const speaker = createSpeaker((message) => said.push(message));
    speaker.open('t1');
    const pressed = speaker.say({ kind: 'refresh' });
    const visible = { graph: 1, first: 0, last: 3 };
    const own = speaker.say({ kind: 'visible', ...visible });
    expect(said).toMatchObject([
      { token: 't1', request: pressed },
      { request: own },
    ]);
    const wasPressed = [pressed, own].map(speaker.wasPressed);
    expect(wasPressed).toEqual([true, false]);
  });

  it('takes a note for no press, whose refusal would else be told by another one', () => {
    const speaker = createSpeaker(() => undefined);
    const note = { tone: 'attention', text: 'No', buttons: [] } as const;
    const request = speaker.say({ kind: 'notify', ...note });
    expect(speaker.wasPressed(request)).toBe(false);
  });
});
