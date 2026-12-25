import json
import os, os, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs, unquote

ROWS = {}
BK = {}
FILE = os.environ.get('MOCK_ROWS', '/tmp/mock-rows.json')
BKFILE = os.environ.get('MOCK_BK', FILE.replace('mock-rows', 'mock-bk'))
LOG = os.environ.get('MOCK_LOG', FILE.replace('mock-rows', 'mock-log').replace('.json', '.jsonl'))


def load():
    global ROWS
    if os.path.exists(FILE):
        try:
            ROWS = json.load(open(FILE))
        except Exception:
            ROWS = {}


def save():
    json.dump(ROWS, open(FILE, 'w'))


def loadbk():
    global BK
    if os.path.exists(BKFILE):
        try:
            BK = json.load(open(BKFILE))
        except Exception:
            BK = {}


def savebk():
    json.dump(BK, open(BKFILE, 'w'))


def eqval(q, key):
    v = q.get(key)
    if not v:
        return None
    s = v[0]
    return unquote(s[3:]) if s.startswith('eq.') else s


class H(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def _send(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,OPTIONS,DELETE')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _log(self, rec):
        with open(LOG, 'a') as f:
            f.write(json.dumps(rec, ensure_ascii=False) + '\n')

    def do_OPTIONS(self):
        # a preflight must carry the CORS headers and no body: 204 with a JSON body fails the check
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,OPTIONS,DELETE')
        self.send_header('Content-Length', '0')
        self.end_headers()

    def _body(self):
        n = int(self.headers.get('Content-Length') or 0)
        raw = self.rfile.read(n) if n else b''
        try:
            return json.loads(raw or b'{}')
        except Exception:
            return {}

    def _sum(self, body):
        try:
            pl = (body or {}).get('payload') or {}
            out = {}
            for k, v in pl.items():
                out[k] = len(v) if isinstance(v, (list, dict)) else v
            if 'roles' in pl:
                out['roles'] = pl['roles']
            return out
        except Exception:
            return {}

    def do_GET(self):
        try:
            if os.environ.get('SLOW_GET') and '/vetora_state' in self.path:
                time.sleep(float(os.environ.get('SLOW_GET')))
        except Exception:
            pass
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path.endswith('/vetora_backup'):
            if os.path.exists('/tmp/mock-no-bk-table'):
                self._log({'m': 'BKNOTABLE'})
                return self._send(404, {'code': 'PGRST205', 'message': "Could not find the table 'public.vetora_backup' in the schema cache"})
            if os.path.exists('/tmp/mock-fail-backup'):
                self._log({'m': 'BKFAILGET'})
                return self._send(500, {'message': 'qa forced failure on the backup table'})
            cid = eqval(q, 'clinic_id')
            bid = eqval(q, 'id')
            sel = (q.get('select') or [''])[0]
            out = []
            for k, row in BK.items():
                if cid is not None and row.get('clinic_id') != cid:
                    continue
                if bid is not None and row.get('id') != bid:
                    continue
                r = dict(row)
                if sel and 'payload' not in sel:
                    r.pop('payload', None)
                out.append(r)
            out.sort(key=lambda r: str(r.get('at') or ''), reverse=True)
            lim = (q.get('limit') or [''])[0]
            if lim.isdigit():
                out = out[:int(lim)]
            self._log({'m': 'BKGET', 'cid': cid, 'id': bid, 'sel': sel, 'n': len(out)})
            return self._send(200, out)
        if not u.path.endswith('/vetora_state'):
            return self._send(200, [])
        ws = eqval(q, 'workspace_id') or ''
        br = eqval(q, 'branch_id') or ''
        sel = (q.get('select') or [''])[0]
        row = ROWS.get(ws + '|' + br) if (ws and br) else None
        self._log({'m': 'GET', 'ws': ws, 'br': br, 'sel': sel, 'hit': bool(row)})
        # a project that has not run sql/01: asking for the version column is a 400
        if 'version' in sel and os.path.exists('/tmp/mock-nover'):
            return self._send(400, {'code': '42703', 'message': 'column vetora_state.version does not exist'})
        if not row:
            return self._send(200, [])
        payload = row['payload']
        if 'payload->' in sel:
            keys = [k.split('payload->')[1] for k in sel.split(',') if 'payload->' in k]
            payload = {k: row['payload'].get(k) for k in keys}
        out = {'payload': payload, 'updated_at': row.get('updated_at'), 'version': row.get('version', 0)}
        if os.path.exists('/tmp/mock-nover'):
            out.pop('version', None)   # a project without the column never returns it
        return self._send(200, [out])

    SHARED_OK = ('sales','clients','inventory','shift','grooming','attendance','stockCounts',
                 'petSpecies','staffRoster','clinicProfile','devices','signout','pinReset','locks',
                 'roles','tomb')

    def _role_of(self, uid):
        try:
            m = json.load(open('/tmp/mock-members.json'))
        except Exception:
            m = {}
        return m.get(uid) or 'owner'

    def _restore_rpc(self, body):
        """Emulates public.vetora_restore: one transaction, both rows or neither.
        auth.uid() is emulated with the x-qa-uid header (default owner-1)."""
        uid = self.headers.get('x-qa-uid') or 'owner-1'
        ws = body.get('p_workspace')
        pm, pmv = body.get('p_main'), body.get('p_main_ver')
        ps, psv = body.get('p_shared'), body.get('p_shared_ver')
        if not ws or pm is None or ps is None or pmv is None or psv is None:
            return self._send(400, {'code': '22023', 'message': 'missing argument'})
        if self._role_of(uid) != 'owner':
            self._log({'m': 'RPC-DENY', 'ws': ws, 'uid': uid, 'why': 'not owner'})
            return self._send(403, {'code': '42501', 'message': 'restore refused: not the clinic owner'})
        bad = [k for k in (ps or {}).keys() if k not in self.SHARED_OK]
        if bad:
            self._log({'m': 'RPC-DENY', 'ws': ws, 'why': 'shared key', 'key': bad[0]})
            return self._send(400, {'code': '22023', 'message': 'restore refused: ' + bad[0] + ' may not be written to the shared row'})
        km, ks = ws + '|main', ws + '|shared'
        rm, rs = ROWS.get(km), ROWS.get(ks)
        if not rm or not rs:
            return self._send(400, {'code': '40001', 'message': 'restore refused: a row is missing'})
        if int(rm.get('version', 0)) != int(pmv):
            self._log({'m': 'RPC-DENY', 'ws': ws, 'why': 'stale main', 'have': rm.get('version'), 'sent': pmv})
            return self._send(409, {'code': '40001', 'message': 'restore refused: the owner row moved'})
        if int(rs.get('version', 0)) != int(psv):
            self._log({'m': 'RPC-DENY', 'ws': ws, 'why': 'stale shared', 'have': rs.get('version'), 'sent': psv})
            return self._send(409, {'code': '40001', 'message': 'restore refused: the shared row moved'})
        if os.path.exists('/tmp/mock-fail-main') or os.path.exists('/tmp/mock-fail-main-after'):
            if os.path.exists('/tmp/mock-fail-main-after'):
                os.remove('/tmp/mock-fail-main-after')
            self._log({'m': 'RPC-FAIL', 'ws': ws, 'why': 'owner row write failed', 'wrote': 0})
            return self._send(500, {'code': 'XX000', 'message': 'qa forced failure on the owner row'})
        if os.path.exists('/tmp/mock-fail-shared'):
            self._log({'m': 'RPC-FAIL', 'ws': ws, 'why': 'shared row write failed', 'wrote': 0})
            return self._send(500, {'code': 'XX000', 'message': 'qa forced failure on the shared row'})
        now = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime())
        rm = dict(rm); rm['payload'] = pm; rm['version'] = int(pmv) + 1; rm['updated_at'] = now
        rs = dict(rs); rs['payload'] = ps; rs['version'] = int(psv) + 1; rs['updated_at'] = now
        ROWS[km] = rm
        ROWS[ks] = rs
        save()
        self._log({'m': 'RPC-OK', 'ws': ws, 'main_ver': rm['version'], 'shared_ver': rs['version']})
        if os.path.exists('/tmp/mock-rpc-ambiguous'):
            os.remove('/tmp/mock-rpc-ambiguous')
            self._log({'m': 'RPC-AMBIGUOUS', 'ws': ws, 'wrote': 2})
            return self._send(500, {'code': 'XX000', 'message': 'qa: the answer was lost after the write'})
        return self._send(200, None)

    def do_PATCH(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        ws = eqval(q, 'workspace_id')
        br = eqval(q, 'branch_id')
        ver = eqval(q, 'version')
        body = self._body()
        if br == 'main' and os.path.exists('/tmp/mock-fail-main-after'):
            try:
                left = int(open('/tmp/mock-fail-main-after').read().strip() or '0')
            except Exception:
                left = 0
            if left > 0:
                open('/tmp/mock-fail-main-after', 'w').write(str(left - 1))
            else:
                os.remove('/tmp/mock-fail-main-after')
                self._log({'m': 'FAILMAIN', 'ws': ws, 'br': br, 'after': True})
                return self._send(500, {'message': 'qa forced failure on the owner row'})
        if br == 'main' and os.path.exists('/tmp/mock-fail-main'):
            self._log({'m': 'FAILMAIN', 'ws': ws, 'br': br})
            return self._send(500, {'message': 'qa forced failure on the owner row'})
        if br == 'shared' and os.path.exists('/tmp/mock-fail-shared'):
            self._log({'m': 'FAILSHARED', 'ws': ws, 'br': br})
            return self._send(500, {'message': 'qa forced failure on the shared row'})
        k = ws + '|' + br
        row = ROWS.get(k)
        self._log({'m': 'PATCH', 'ws': ws, 'br': br, 'ver': ver, 'ok': bool(row) and (ver is None or str(row.get('version', 0)) == str(ver)), 'sum': self._sum(body)})
        if not row or (ver is not None and str(row.get('version', 0)) != str(ver)):
            return self._send(200, [])
        row['payload'] = body.get('payload', row['payload'])
        row['updated_at'] = body.get('updated_at', row.get('updated_at'))
        row['version'] = int(ver) + 1 if ver is not None else row.get('version', 0) + 1
        ROWS[k] = row
        save()
        return self._send(200, [{'payload': row['payload'], 'updated_at': row['updated_at'], 'version': row['version']}])

    def do_POST(self):
        u = urlparse(self.path)
        body = self._body()
        if u.path.endswith('/rpc/vetora_restore'):
            if os.path.exists('/tmp/mock-rpc-missing'):
                self._log({'m': 'RPC-MISSING'})
                return self._send(404, {'code': 'PGRST202', 'message': "Could not find the function public.vetora_restore"})
            return self._restore_rpc(body)
        if u.path.endswith('/token'):
            if os.path.exists('/tmp/mock-fail-token'):
                self._log({'m': 'FAILTOKEN'})
                return self._send(500, {'message': 'qa forced token refresh failure'})
            return self._send(200, {'access_token': 'qa-token', 'refresh_token': 'qa-refresh', 'expires_in': 3600, 'user': {'email': 'qa@qa.test'}})
        if u.path.endswith('/vetora_backup'):
            if os.path.exists('/tmp/mock-no-bk-table'):
                self._log({'m': 'BKNOTABLE'})
                return self._send(404, {'code': 'PGRST205', 'message': "Could not find the table 'public.vetora_backup' in the schema cache"})
            if os.path.exists('/tmp/mock-fail-backup'):
                self._log({'m': 'BKFAILPOST'})
                return self._send(500, {'message': 'qa forced failure on the backup table'})
            cid = body.get('clinic_id')
            bid = body.get('id')
            if not cid or not bid:
                return self._send(400, {'message': 'clinic_id and id are required'})
            k = str(cid) + '|' + str(bid)
            cur = BK.get(k)
            BK[k] = {
                'clinic_id': cid, 'id': bid,
                'day': body.get('day'), 'at': body.get('at'),
                'reason': body.get('reason'), 'bytes': body.get('bytes'),
                'payload': body.get('payload') if body.get('payload') is not None else (cur or {}).get('payload'),
            }
            savebk()
            self._log({'m': 'BKPOST', 'cid': cid, 'id': bid, 'existed': bool(cur), 'chars': len(json.dumps(body.get('payload') or {}))})
            return self._send(201, [])

        ws = body.get('workspace_id')
        br = body.get('branch_id')
        k = str(ws) + '|' + str(br)
        if br == 'main' and os.path.exists('/tmp/mock-fail-main-after'):
            try:
                left = int(open('/tmp/mock-fail-main-after').read().strip() or '0')
            except Exception:
                left = 0
            if left > 0:
                open('/tmp/mock-fail-main-after', 'w').write(str(left - 1))
            else:
                os.remove('/tmp/mock-fail-main-after')
                self._log({'m': 'FAILMAIN', 'ws': ws, 'br': br, 'after': True})
                return self._send(500, {'message': 'qa forced failure on the owner row'})
        if br == 'main' and os.path.exists('/tmp/mock-fail-main'):
            self._log({'m': 'FAILMAIN', 'ws': ws, 'br': br})
            return self._send(500, {'message': 'qa forced failure on the owner row'})
        if br == 'shared' and os.path.exists('/tmp/mock-fail-shared'):
            self._log({'m': 'FAILSHARED', 'ws': ws, 'br': br})
            return self._send(500, {'message': 'qa forced failure on the shared row'})
        cur = ROWS.get(k)
        self._log({'m': 'POST', 'ws': ws, 'br': br, 'existed': bool(cur), 'sum': self._sum(body)})
        ver = body.get('version', 0)
        if cur:
            cur['payload'] = body.get('payload', cur['payload'])
            cur['updated_at'] = body.get('updated_at', cur.get('updated_at'))
            cur['version'] = int(cur.get('version', 0)) + 1
            ROWS[k] = cur
        else:
            ROWS[k] = {'payload': body.get('payload', {}), 'updated_at': body.get('updated_at'), 'version': int(ver or 0)}
        save()
        return self._send(201, [])


    def do_DELETE(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if not u.path.endswith('/vetora_backup'):
            return self._send(204, {})
        cid = eqval(q, 'clinic_id')
        bid = eqval(q, 'id')
        gone = 0
        for k in list(BK.keys()):
            row = BK[k]
            if (cid is None or row.get('clinic_id') == cid) and (bid is None or row.get('id') == bid):
                BK.pop(k, None)
                gone += 1
        savebk()
        self._log({'m': 'BKDEL', 'cid': cid, 'id': bid, 'n': gone})
        return self._send(204, {})


if __name__ == '__main__':
    load()
    loadbk()
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
    ThreadingHTTPServer(('127.0.0.1', port), H).serve_forever()
