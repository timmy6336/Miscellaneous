import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORGET_DAYS, MAX_SAVED, parseSearch, prune } from '../src/youtube';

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

test('saved results are pruned: unused ones forgotten, total capped', () => {
  const now = Date.parse('2026-12-06T12:00:00Z');
  const day = 864e5;
  const v = [{ id: 'aaaaaaaaaaa', title: 't', channel: 'c' }];
  const c: Record<string, any> = {
    recent: { videos: v, at: now - 200 * day, used: now - day },
    old: { videos: v, at: now - 200 * day, used: now - (FORGET_DAYS + 1) * day },
    never: { videos: v, at: now - (FORGET_DAYS + 5) * day },
  };
  assert.deepEqual(Object.keys(prune(c, now)), ['recent']);
  const many: Record<string, any> = {};
  for (let i = 0; i < MAX_SAVED + 50; i++) many[`e${i}`] = { videos: v, at: now - i * 1000 };
  const kept = prune(many, now);
  assert.equal(Object.keys(kept).length, MAX_SAVED);
  assert.ok(kept.e0 && !kept[`e${MAX_SAVED + 10}`]);
});
