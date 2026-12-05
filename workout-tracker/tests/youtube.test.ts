import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSearch } from '../src/youtube';

const item = (id: string, title: string, channel = 'Coach', live = 'none') => ({ id: { kind: 'youtube#video', videoId: id }, snippet: { title, channelTitle: channel, liveBroadcastContent: live } });

test('videos naming the exercise come first, YouTube order breaks ties', () => {
  const json = {
    items: [
      item('aaaaaaaaaaa', 'Full Upper Body Workout'),
      item('bbbbbbbbbbb', 'How to Do Face Pulls &amp; Why They&#39;re Great', 'Coach &quot;B&quot;'),
      item('ccccccccccc', 'Face Pull tutorial'),
      item('ddddddddddd', 'Face pull LIVE', 'X', 'live'),
      { id: { kind: 'youtube#channel', channelId: 'zzz' }, snippet: { title: 'Face Pull channel' } },
    ],
  };
  const v = parseSearch(json, 'Face_Pull');
  assert.deepEqual(v.map((x) => x.id), ['bbbbbbbbbbb', 'ccccccccccc', 'aaaaaaaaaaa']);
  assert.equal(v[0].title, 'How to Do Face Pulls & Why They\'re Great');
  assert.equal(v[0].channel, 'Coach "B"');
});

test('empty or odd replies give no videos', () => {
  assert.deepEqual(parseSearch(null, 'Squat'), []);
  assert.deepEqual(parseSearch({ items: 'x' }, 'Squat'), []);
});
