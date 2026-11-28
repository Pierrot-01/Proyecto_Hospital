import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const API = __ENV.API_BASE || 'http://host.docker.internal:3010/api/v1';
const SPEC_IDS = (__ENV.SPEC_IDS_CSV || '').split(',').filter(Boolean);
const DATE_FROM = __ENV.DATE_FROM;
const DATE_TO = __ENV.DATE_TO;
const STAGE_VUS = Number(__ENV.STAGE_VUS || 50);
const STAGE_DURATION = __ENV.STAGE_DURATION || '20s';
const SESSIONS = JSON.parse(open('/evid/load-sessions.tmp.json'));

const status200 = new Counter('http_status_200');
const status429 = new Counter('http_status_429');
const status409 = new Counter('http_status_409');
const status4xxOther = new Counter('http_status_4xx_other');
const status5xx = new Counter('http_status_5xx');
const statusNetErr = new Counter('http_status_neterr');
const okDuration = new Trend('http_ok_duration', true);

export const options = {
  summaryTrendStats: ['min', 'avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    capacity_read_mix: {
      executor: 'ramping-vus',
      startVUs: Math.max(1, Math.floor(STAGE_VUS / 4)),
      stages: [
        { duration: '5s', target: STAGE_VUS },
        { duration: STAGE_DURATION, target: STAGE_VUS },
        { duration: '5s', target: 0 },
      ],
      gracefulRampDown: '5s',
    },
  },
  thresholds: {
    http_ok_duration: ['p(95)<3000'],
    http_status_5xx: ['count==0'],
    http_status_neterr: ['count==0'],
  },
};

export default function () {
  const sess = SESSIONS[(__VU - 1) % SESSIONS.length];
  const specId = SPEC_IDS[(__VU - 1) % SPEC_IDS.length];
  const isAvail = Math.random() < 0.7;
  const url = isAvail
    ? `${API}/availability?specialtyId=${specId}&dateFrom=${DATE_FROM}&dateTo=${DATE_TO}`
    : `${API}/appointments`;

  const res = http.get(url, {
    headers: { Cookie: sess.cookie },
    tags: { endpoint: isAvail ? 'availability' : 'appointments' },
  });

  if (res.status === 200) {
    status200.add(1);
    okDuration.add(res.timings.duration);
  } else if (res.status === 429) {
    status429.add(1);
  } else if (res.status === 409) {
    status409.add(1);
  } else if (res.status === 0) {
    statusNetErr.add(1);
  } else if (res.status >= 500) {
    status5xx.add(1);
  } else {
    status4xxOther.add(1);
  }

  check(res, {
    'status is 200': (r) => r.status === 200,
    'no 5xx server error': (r) => r.status > 0 && r.status < 500,
  });

  sleep(0.5);
}
