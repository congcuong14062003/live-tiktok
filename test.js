const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { state, stats, bank, withChoices, control, receiveComment, normalizeTikTokChat, estimateDeliveryLag, advance, answerKey, snapshot, isLoopback } = require('./server');
assert.equal(isLoopback('127.0.0.1'), true);
assert.equal(isLoopback('::ffff:127.0.0.1'), true);
assert.equal(isLoopback('192.168.1.10'), false);

assert.equal(stats.total, 2000);
assert.equal(stats.byLevel.C1, 25);
assert.equal(stats.byLevel.C2, 25);
for (const [word, meaning] of Object.entries({ blind: 'bị mù', release: 'phát hành', consist: 'gồm có', luxury: 'sự sang trọng', globe: 'quả địa cầu' })) {
  assert.equal(Object.values(bank).flat().find(row => row.word === word)?.meaning, meaning);
}
assert.equal(new Set(Object.values(bank).flat().map(row => row.word)).size, 2000);
const clueKeys = Object.values(bank).flat().map(row => `${row.meaning.toLowerCase()}|${row.word[0]}|${row.word.length}`);
assert.equal(new Set(clueKeys).size, 2000, 'Gợi ý cùng nghĩa, chữ đầu và độ dài gây mơ hồ');
assert.deepEqual(normalizeTikTokChat({ user: { id: '42', displayId: 'nguoi.xem', nickname: 'Người xem' }, content: 'a' }),
  { id: '42', username: 'nguoi.xem', name: 'Người xem', avatar: undefined, content: 'a' });
assert.equal(normalizeTikTokChat({ user: { userId: '43', uniqueId: 'khach' }, comment: 'B' }).content, 'B');
assert.equal(estimateDeliveryLag('1700000000', 1700000002300), 2300);
assert.equal(estimateDeliveryLag('1700000000000', 1700000002300), 2300);
assert.equal(estimateDeliveryLag('invalid', 1700000002300), null);
assert.equal(receiveComment({ id: 'idle', name: 'Khách', content: 'a' }), false);
assert.equal(state.answers[0].status, 'waiting');
for (let i = 0; i < 20; i++) {
  const gray = withChoices(bank.A1.find(row => row.word === 'gray'));
  assert(!gray.options.includes('grey'), 'Không đưa hai cách viết của cùng một từ vào một câu');
}
for (const [word, meaning] of Object.entries({ classroom: 'phòng học', architect: 'kiến trúc sư', paradox: 'Nghịch lý' })) {
  assert.equal(Object.values(bank).flat().find(row => row.word === word)?.meaning, meaning);
}
control({ action: 'start', level: 'MIX', think: 10, reveal: 3, breaktime: 18 });
function assertChoices(question) {
  assert.equal(question.options.length, 4);
  assert.equal(new Set(question.options).size, 4);
  assert.equal(question.options['ABCD'.indexOf(question.correctOption)], question.word);
  const words = Object.values(bank).flat();
  for (const option of question.options.filter(option => option !== question.word)) {
    assert.notEqual(words.find(row => row.word === option)?.meaning.toLowerCase(), question.meaning.toLowerCase());
  }
}
assertChoices(state.question);
const mixedLevels = [state.question.level];
for (let i = 1; i < 30; i++) { control({ action: 'next' }); assertChoices(state.question); mixedLevels.push(state.question.level); }
assert.equal(mixedLevels.filter(level => level === 'A1').length, 10);
assert.equal(mixedLevels.filter(level => level === 'A2').length, 8);
assert.equal(mixedLevels.filter(level => level === 'B1').length, 7);
assert.equal(mixedLevels.filter(level => level === 'B2').length, 3);
assert.equal(mixedLevels.filter(level => level === 'C1').length, 1);
assert.equal(mixedLevels.filter(level => level === 'C2').length, 1);
assert.equal(answerKey('  a! '), 'A');
assert.equal(answerKey('D'), 'D');
assert.equal(answerKey('person'), '');
assert.equal(answerKey('AB'), '');
assert.equal(control({ action: 'start', level: 'A1', think: 10, reveal: 3, breaktime: 8 }), null);
assertChoices(state.question);
assert.equal(state.phase, 'think');
assert.equal(state.questionNumber, 1);
assert.equal(state.breaktime, 15);
const previewBefore = state.voicePreviewRevision;
control({ action: 'preview-voice' });
assert.equal(state.voicePreviewRevision, previewBefore + 1);
const word = state.question.word;
const letter = state.question.correctOption;
const wrongLetter = 'ABCD'.replace(letter, '')[0];
assert.equal(receiveComment({ id: 'u1', name: 'Minh', content: 'wrong' }), false);
assert.equal(receiveComment({ id: 'u1', name: 'Minh', content: wrongLetter.toLowerCase() }), false);
assert.equal(snapshot().leaderboard.length, 0);
assert.equal(receiveComment({ id: 'u1', name: 'Minh', content: word }), false);
assert.equal(receiveComment({ id: 'u1', name: 'Minh', username: 'minh.tips', avatar: 'https://example.com/avatar.jpg', content: letter.toLowerCase() + '!' }), true);
assert.equal(snapshot().leaderboard[0].points, 13);
assert.equal(snapshot().leaderboard[0].username, 'minh.tips');
assert.equal(snapshot().leaderboard[0].avatar, 'https://example.com/avatar.jpg');
receiveComment({ id: 'u1', name: 'Minh', content: letter });
assert.equal(snapshot().leaderboard[0].points, 13);
receiveComment({ id: 'u2', name: 'Lan', avatar: 'javascript:alert(1)', content: letter.toLowerCase() });
assert.equal(snapshot().leaderboard.find(x => x.id === 'u2').points, 10);
assert.equal(snapshot().leaderboard.find(x => x.id === 'u2').avatar, '');
state.phaseStart -= 11000;
advance();
assert.equal(state.phase, 'answer');
assert.equal(state.phaseDuration, 3);
assert.equal(state.question.word, word);
receiveComment({ id: 'reveal-user', name: 'Cuối giờ', content: letter });
assert.equal(state.answers[0].status, 'correct');
assert.equal(snapshot().leaderboard.find(x => x.id === 'reveal-user').points, 10);
receiveComment({ id: 'reveal-user', name: 'Cuối giờ', content: letter });
assert.equal(state.answers[0].status, 'duplicate');
receiveComment({ id: 'u1', name: 'Minh', content: letter });
assert.equal(state.answers[0].status, 'duplicate');
assert.equal(snapshot().leaderboard.length, 3);
control({ action: 'next' });
assert.equal(state.questionNumber, 2);
assert.equal(state.answers[0].content, letter);
control({ action: 'clear-scores' });
assert.equal(snapshot().leaderboard.length, 0);
receiveComment({ id: 'u4', name: 'Hoa', content: state.question.correctOption.toLowerCase() });
state.questionNumber = 15;
state.phase = 'answer';
state.phaseDuration = 1;
state.phaseStart = Date.now() - 1100;
advance();
assert.equal(state.phase, 'outro');
assert.equal(snapshot().leaderboard[0].name, 'Hoa');
state.phaseStart = Date.now() - 19000;
advance();
assert.equal(state.phase, 'think');
assert.equal(state.questionNumber, 1);
assert.equal(state.match, 2);
assert.equal(snapshot().leaderboard.length, 0);
// Reveal immediately at zero and keep scoring for exactly the reveal duration.
const realNow = Date.now;
let testClock = 2000000000000;
Date.now = () => testClock;
try {
  control({ action: 'start', think: 10, reveal: 3 });
  const cutoffLetter = state.question.correctOption;
  const cutoffWord = state.question.word;
  testClock += 10000;
  advance();
  assert.equal(state.phase, 'answer');
  assert.equal(state.question.word, cutoffWord);
  assert.equal(state.questionNumber, 1);
  assert.equal(snapshot().remaining, 3);
  receiveComment({ id: 'first-during-reveal', name: 'Cuối giờ', content: cutoffLetter });
  assert.equal(state.answers[0].status, 'correct');
  assert.equal(snapshot().leaderboard[0].points, 13);
  receiveComment({ id: 'first-during-reveal', content: cutoffLetter });
  assert.equal(state.answers[0].status, 'duplicate');
  receiveComment({ id: 'wrong-during-reveal', content: 'ABCD'.replace(cutoffLetter, '')[0] });
  assert.equal(state.answers[0].status, 'wrong');
  control({ action: 'pause' });
  testClock += 5000;
  receiveComment({ id: 'paused-reveal', content: cutoffLetter });
  assert.equal(state.answers[0].status, 'paused');
  control({ action: 'resume' });
  testClock += 2999;
  receiveComment({ id: 'before-cutoff', content: cutoffLetter });
  assert.equal(state.answers[0].status, 'correct');
  assert.equal(snapshot().leaderboard.find(x => x.id === 'before-cutoff').points, 10);
  assert.equal(state.questionNumber, 1);
  testClock += 1;
  advance();
  assert.equal(state.phase, 'think');
  assert.equal(state.questionNumber, 2);
  assert.equal(snapshot().remaining, 10);
  // The final question closes scoring when its reveal ends, before the outro.
  state.questionNumber = 15;
  const finalLetter = state.question.correctOption;
  testClock += 10000;
  advance();
  assert.equal(state.phase, 'answer');
  testClock += 2999;
  receiveComment({ id: 'last-question-before-cutoff', content: finalLetter });
  assert.equal(state.answers[0].status, 'correct');
  testClock += 1;
  receiveComment({ id: 'at-cutoff', content: finalLetter });
  assert.equal(state.phase, 'outro');
  assert.equal(state.answers[0].status, 'late');
  control({ action: 'start', think: 10, reveal: 5 });
  const longerRevealLetter = state.question.correctOption;
  testClock += 14999;
  advance();
  assert.equal(state.phase, 'answer');
  receiveComment({ id: 'longer-reveal', content: longerRevealLetter });
  assert.equal(state.answers[0].status, 'correct');
  testClock += 1;
  advance();
  assert.equal(state.phase, 'think');
  assert.equal(state.questionNumber, 2);
} finally { Date.now = realNow; }
// Network jitter must not make the countdown jump backward or shrink in steps.
const liveSource = fs.readFileSync('live.js', 'utf8');
const clockSource = liveSource.slice(liveSource.indexOf('const countdown ='), liveSource.indexOf('const timerFill ='));
assert(clockSource.includes('function smoothCountdown'));
const smoothClock = vm.runInNewContext(clockSource + '\nsmoothCountdown;');
const clockState = { match: 1, questionNumber: 1, phase: 'think', phaseStart: 0, status: 'running', duration: 10, remaining: 10 };
let packetAt = 0, previousTime = 10;
assert.equal(smoothClock(clockState, 0, 0), 10);
for (let frameNumber = 1; frameNumber <= 540; frameNumber++) {
  const now = frameNumber * 1000 / 60;
  if (frameNumber % 12 === 0) {
    packetAt = now;
    clockState.remaining = 10 - now / 1000 + (frameNumber % 24 === 0 ? 0.08 : -0.04);
  }
  const value = smoothClock(clockState, now, packetAt);
  assert(value <= previousTime, 'Thanh thời gian không được tăng ngược khi nhận gói trễ');
  assert(previousTime - value < 0.04, 'Điều chỉnh độ lệch phải mượt ở từng khung hình');
  previousTime = value;
}
assert(Math.abs(previousTime - 1) < 0.1);
clockState.status = 'paused'; clockState.remaining = 1;
assert.equal(smoothClock(clockState, 9000, 9000), 1);
assert.equal(smoothClock(clockState, 12000, 9000), 1);
clockState.status = 'running'; clockState.phaseStart = 3000;
assert.equal(smoothClock(clockState, 12000, 12000), 1);
assert.equal(smoothClock(clockState, 14000, 12000), 0);
clockState.questionNumber = 2; clockState.phaseStart = 14000; clockState.remaining = 10;
assert.equal(smoothClock(clockState, 14000, 14000), 10);
for (const file of ['admin.html', 'live.html']) {
  const html = fs.readFileSync(file, 'utf8');
  if (file === 'live.html') assert(html.includes('<script src="/live.js"></script>'));
  else {
    const script = html.split('<script>')[1]?.split('</script>')[0];
    assert(script, `${file} cần có script`);
    new vm.Script(script, { filename: file });
  }
}
const liveScript = fs.readFileSync('live.js', 'utf8');
new vm.Script(liveScript, { filename: 'live.js' });
assert(!liveScript.includes('vi-VN'), 'Không được phát thuyết minh tiếng Việt');
assert(liveScript.includes('tick <= 5'), 'Tiếng đếm ngược cần bắt đầu ở 5 giây cuối');
assert(fs.statSync('assets/chill-loop.m4a').size > 100000, 'Thiếu nhạc nền chill');
assert(fs.statSync('assets/answer-chime.m4a').size > 5000, 'Thiếu âm báo đáp án');
console.log('Đã kiểm tra 2.000 từ, bốn lựa chọn A–D, chấm bình luận không phân biệt hoa/thường và top 3 cuối hiệp.');
