(function () {
  'use strict';
  function createDisplayTimeline() {
    let packet = null, packetAt = 0, projection = null, view = null;
    const questionKey = s => `${s.match}|${s.questionNumber}|${s.question?.word || ''}`;
    function receive(next, at) {
      if (!projection || next.status !== 'running' || next.phase !== 'think'
        || questionKey(next) !== projection.key || next.phaseStart !== projection.thinkStart
        || next.revision !== projection.thinkRevision) projection = null;
      packet = next; packetAt = at; view = null;
    }
    function current(now) {
      if (!packet) return null;
      if (!projection && packet.question && packet.status === 'running' && packet.phase === 'think') {
        const deadline = packetAt + Math.max(0, packet.remaining) * 1000;
        if (now >= deadline) {
          projection = { key: questionKey(packet), thinkStart: packet.phaseStart, thinkRevision: packet.revision,
            at: deadline, answerStart: packet.phaseStart + packet.duration * 1000 };
          view = null;
        }
      }
      if (!view) {
        if (projection) {
          const reveal = Math.max(1, Number(packet.reveal) || 3);
          view = { state: { ...packet, phase: 'answer', phaseStart: projection.answerStart,
            phaseDuration: reveal, duration: reveal, remaining: reveal, revision: projection.thinkRevision + 1 },
          received: projection.at, projected: true };
        } else view = { state: packet, received: packetAt, projected: false };
      }
      return view;
    }
    return { receive, current };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { createDisplayTimeline };
  else window.QuizTimeline = { createDisplayTimeline };
})();
