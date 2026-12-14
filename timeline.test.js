'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createDisplayTimeline } = require('./timeline');
function packet(extra = {}) {
  return { status: 'running', phase: 'think', match: 1, questionNumber: 1, phaseStart: 100000,
    duration: 10, phaseDuration: 10, remaining: 10, think: 10, reveal: 3, revision: 17,
    question: { word: 'person', meaning: 'người', correctOption: 'B', options: ['apple', 'person', 'river', 'green'] },
    leaderboard: [], answers: [], ...extra };
}
function remaining(view, now) {
  return Math.max(0, view.state.remaining - (view.state.status === 'running' ? Math.max(0, now - view.received) / 1000 : 0));
}
test('the answer opens exactly at zero with no new server packet', () => {
  const timeline = createDisplayTimeline(), original = packet();
  assert.equal(timeline.current(0), null); timeline.receive(original, 0);
  assert.equal(timeline.current(9999).state.phase, 'think');
  const answer = timeline.current(10000);
  assert.equal(answer.state.phase, 'answer'); assert.equal(answer.state.question, original.question);
  assert.equal(answer.state.phaseStart, 110000); assert.equal(answer.state.duration, 3);
  assert.equal(remaining(answer, 10000), 3); assert.equal(remaining(timeline.current(11500), 11500), 1.5);
});
test('delayed think packets do not hide the answer or reset its timeline', () => {
  const timeline = createDisplayTimeline(); timeline.receive(packet(), 0); timeline.current(10000);
  timeline.receive(packet({ remaining: .05, leaderboard: [{ name: 'Lan', points: 10 }] }), 11200);
  const answer = timeline.current(11200);
  assert.equal(answer.state.phase, 'answer'); assert.equal(answer.received, 10000);
  assert.equal(remaining(answer, 11200), 1.8); assert.equal(answer.state.leaderboard[0].points, 10);
});
test('the authoritative answer packet continues the same countdown', () => {
  const timeline = createDisplayTimeline(); timeline.receive(packet(), 0); timeline.current(10000);
  timeline.receive(packet({ phase: 'answer', phaseStart: 110000, duration: 3, phaseDuration: 3, remaining: 1.6, revision: 18 }), 11400);
  const answer = timeline.current(12000);
  assert.equal(answer.projected, false); assert.equal(answer.state.phase, 'answer'); assert.equal(remaining(answer, 12000), 1);
});
test('pause freezes the countdown; resume uses the new server deadline', () => {
  const timeline = createDisplayTimeline();
  timeline.receive(packet({ status: 'paused', remaining: 2.5 }), 7500);
  assert.equal(timeline.current(50000).state.phase, 'think'); assert.equal(remaining(timeline.current(50000), 50000), 2.5);
  timeline.receive(packet({ phaseStart: 142500, remaining: 2.5, revision: 19 }), 50000);
  assert.equal(timeline.current(52499).state.phase, 'think'); assert.equal(timeline.current(52500).state.phase, 'answer');
});
test('new questions and restarts discard the previous local reveal', () => {
  const timeline = createDisplayTimeline(); timeline.receive(packet(), 0); timeline.current(10000);
  timeline.receive(packet({ questionNumber: 2, phaseStart: 113000, revision: 19 }), 13000);
  assert.equal(timeline.current(13000).state.phase, 'think'); assert.equal(remaining(timeline.current(13000), 13000), 10);
  timeline.current(23000);
  timeline.receive(packet({ phaseStart: 999000, revision: 1 }), 24000);
  assert.equal(timeline.current(24000).state.phase, 'think');
});
test('an expired reveal keeps the known answer while waiting for the next question', () => {
  const timeline = createDisplayTimeline(); timeline.receive(packet(), 0);
  const view = timeline.current(20000);
  assert.equal(view.state.phase, 'answer'); assert.equal(remaining(view, 20000), 0);
  assert.equal(view.state.questionNumber, 1); assert.equal(view.state.question.correctOption, 'B');
});
test('idle and summary states are never turned into answer phases', () => {
  for (const snapshot of [packet({ status: 'idle', phase: 'idle', question: null }), packet({ phase: 'outro', duration: 18, remaining: 18 })]) {
    const timeline = createDisplayTimeline(); timeline.receive(snapshot, 0);
    assert.equal(timeline.current(999999).state.phase, snapshot.phase);
  }
});
test('starting a new session discards the previous clock instead of replaying years of questions', () => {
  const { state, control, snapshot } = require('./server');
  control({ action: 'start', think: 10, reveal: 3 });
  state.phaseStart = Date.now() - 365 * 24 * 60 * 60 * 1000;
  control({ action: 'start', think: 10, reveal: 3 });
  assert.equal(state.questionNumber, 1); assert.equal(state.match, 1);
  assert.ok(snapshot().remaining > 9.5); control({ action: 'reset' });
});
test('the server pushes the answer boundary without waiting for a heartbeat', { timeout: 8000 }, async () => {
  const { server, control } = require('./server');
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let reader;
  try {
    control({ action: 'start', level: 'A1', think: 3, reveal: 1, breaktime: 0 });
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const resource of ['/timeline.js', '/live-dark.css']) assert.equal((await fetch(base + resource)).status, 200);
    const stream = await fetch(base + '/events', { signal: AbortSignal.timeout(6500) });
    reader = stream.body.getReader(); let pending = '';
    async function nextPacket() {
      while (!pending.includes('\n\n')) {
        const chunk = await reader.read(); assert.equal(chunk.done, false);
        pending += new TextDecoder().decode(chunk.value);
      }
      const end = pending.indexOf('\n\n'), event = pending.slice(0, end); pending = pending.slice(end + 2);
      return JSON.parse(event.slice(6));
    }
    const first = await nextPacket(); assert.equal(first.phase, 'think');
    const answer = await nextPacket(); assert.equal(answer.phase, 'answer');
    assert.equal(answer.phaseStart, first.phaseStart + 3000); assert.equal(answer.duration, 1);
    assert.ok(answer.remaining > .5 && answer.remaining <= 1);
    const next = await nextPacket(); assert.equal(next.phase, 'think'); assert.equal(next.questionNumber, 2);
  } finally {
    if (reader) await reader.cancel().catch(() => {});
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  }
});
