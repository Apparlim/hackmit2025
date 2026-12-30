// Run with: npm test
// No keys and no internet needed. The one test that needs the AI uses a stand-in for it.
for (const key of ['ANTHROPIC_API_KEY', 'DEEPGRAM_API_KEY', 'TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_FROM']) process.env[key] = '';
process.env.DOTENV_CONFIG_PATH = '/dev/null';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const app = require('../server.js');
const { topics } = require('../public/topics.js');

const realFetch = globalThis.fetch;
let server, base;
test.before(() => new Promise((done) => {
  server = app.listen(0, () => { base = `http://localhost:${server.address().port}`; done(); });
}));
test.after(() => server.close());

const post = (url, body) => realFetch(base + url, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

test('the five fixed topics are answered without the AI', async () => {
  for (const name of Object.keys(topics)) {
    const data = await (await post('/api/claude', { question: `What about ${name.toUpperCase()}?` })).json();
    assert.equal(data.source, 'knowledge_base');
    assert.match(data.answer, /Not medical advice/);
  }
});

test('every fixed topic has a recording', () => {
  for (const name of Object.keys(topics)) {
    const file = path.join(__dirname, '../public/voice', `${name.replace(' ', '-')}.mp3`);
    assert.ok(fs.existsSync(file), `${file} is missing`);
  }
});

test('an empty question is refused', async () => {
  assert.equal((await post('/api/claude', { question: '  ' })).status, 400);
  assert.equal((await post('/api/claude', {})).status, 400);
});

test('SOS says so when it is not set up', async () => {
  const res = await post('/api/sos', {});
  assert.equal(res.status, 503);
  assert.deepEqual((await (await realFetch(base + '/api/sos/history')).json()).items, []);
});

test('a reminder can be added and removed', async () => {
  const { item } = await (await post('/api/reminders', { text: ' Take meds ', when: '2026-01-01T08:00' })).json();
  assert.equal(item.text, 'Take meds');
  assert.equal((await post('/api/reminders', { text: '' })).status, 400);

  const url = `${base}/api/reminders/${item.id}`;
  assert.equal((await realFetch(url, { method: 'DELETE' })).status, 200);
  assert.equal((await realFetch(url, { method: 'DELETE' })).status, 404);
});

test('other questions go to the AI, which is told it is not a doctor', async (t) => {
  let sent;
  process.env.ANTHROPIC_API_KEY = 'not-a-real-key';
  globalThis.fetch = async (url, options) => {
    sent = JSON.parse(options.body);
    return { ok: true, json: async () => ({ content: [{ text: '• Rest the knee' }] }) };
  };
  t.after(() => { globalThis.fetch = realFetch; process.env.ANTHROPIC_API_KEY = ''; });

  const data = await (await post('/api/claude', { question: 'My knee is swollen' })).json();
  assert.equal(data.answer, '• Rest the knee');
  assert.equal(sent.messages[0].content, 'My knee is swollen');
  assert.match(sent.system, /not a human or a licensed doctor/);
  assert.match(sent.system, /911/);
});
