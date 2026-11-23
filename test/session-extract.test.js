import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PY = '/Users/apple/Desktop/LIA/.venv/bin/python';
const EXTRACT = '/Users/apple/Desktop/LIA/database_sessions/extract_sessions.py';

describe('extract_sessions (fixture sqlite)', () => {
  it('extracts first user, tools and tool errors via message.id column', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-extract-'));
    const db = path.join(dir, 'test.db');
    const create = spawnSync(PY, ['-c', `
import sqlite3, json, sys
con = sqlite3.connect(sys.argv[1])
con.execute("CREATE TABLE session (id TEXT PRIMARY KEY, title TEXT, time_created INTEGER, directory TEXT)")
con.execute("CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT)")
con.execute("CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, session_id TEXT, time_created INTEGER, time_updated INTEGER, data TEXT)")
con.execute("INSERT INTO session VALUES ('ses_1','t',1,'/tmp')")
con.execute("INSERT INTO message VALUES ('msg_1','ses_1',1,1,?)", (json.dumps({"role":"user"}),))
con.execute("INSERT INTO message VALUES ('msg_2','ses_1',2,2,?)", (json.dumps({"role":"assistant"}),))
con.execute("INSERT INTO part VALUES ('p1','msg_1','ses_1',1,1,?)", (json.dumps({"type":"text","text":"fai X token=supersecretvalue"}),))
con.execute("INSERT INTO part VALUES ('p2','msg_2','ses_1',2,2,?)", (json.dumps({"type":"text","text":"fatto"}),))
con.execute("INSERT INTO part VALUES ('p3','msg_2','ses_1',2,2,?)", (json.dumps({"type":"tool","tool":"bash","state":{"status":"error"}}),))
con.execute("INSERT INTO part VALUES ('p4','msg_2','ses_1',2,2,?)", (json.dumps({"type":"step-finish","reason":"stop"}),))
con.commit()
`, db], { encoding: 'utf8' });
    assert.strictEqual(create.status, 0, create.stderr);
    const out = spawnSync(PY, [EXTRACT, 'next', '--size', '5', '--db', db, '--state', path.join(dir, 'state.json')], { encoding: 'utf8' });
    assert.strictEqual(out.status, 0, out.stderr);
    const parsed = JSON.parse(out.stdout);
    assert.strictEqual(parsed.batch.length, 1);
    const rec = parsed.batch[0];
    assert.match(rec.first_user, /fai X/);
    assert.ok(!rec.first_user.includes('supersecretvalue'));
    assert.strictEqual(rec.last_assistant, 'fatto');
    assert.strictEqual(rec.tools.bash, 1);
    assert.strictEqual(rec.tool_errors, 1);
    assert.deepStrictEqual(rec.finish_reasons, ['stop']);
  });
});
