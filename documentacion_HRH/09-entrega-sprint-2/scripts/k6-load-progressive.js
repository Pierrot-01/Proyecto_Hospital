import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const API = __ENV.API_BASE || 'http://host.docker.internal:3010/api/v1';
const SPEC_ID = __ENV.SPEC_ID;
const DATE_FROM = __ENV.DATE_FROM;
const DATE_TO = __ENV.DATE_TO;
const COOKIE_HEADER = __ENV.COOKIE_HEADER || '';
const STAGE_VUS = Number(__ENV.STAGE_VUS || 50);
const STAGE_DURATION = __ENV.STAGE_DURATION || '30s';

const status200 = new Counter('http_status_200');
const status429 = new Counter('http_status_429');
const status5xx = new Counter('http_status_5xx');
const statusNetErr = new Counter('http_status_neterr');
const statusOther = new Counter('http_status_other');

export const options = {
  summaryTrendStats: ['min', 'avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    read_mix: {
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
    http_req_duration: ['p(95)<3000'],
  },
};

export default function () {
  const headers = COOKIE_HEADER ? { Cookie: COOKIE_HEADER } : {};

  // 70% availability, 30% patient appointments list
  const isAvail = Math.random() < 0.7;
  const url = isAvail
    ? `${API}/availability?specialtyId=${SPEC_ID}&dateFrom=${DATE_FROM}&dateTo=${DATE_TO}`
    : `${API}/appointments`;

  const res = http.get(url, { headers, tags: { endpoint: isAvail ? 'availability' : 'appointments' } });

  if (res.status === 200) status200.add(1);
  else if (res.status === 429) status429.add(1);
  else if (res.status === 0) statusNetErr.add(1);
  else if (res.status >= 500) status5xx.add(1);
  else statusOther.add(1);

  check(res, {
    'status is 200': (r) => r.status === 200,
    'no 5xx server error': (r) => r.status > 0 && r.status < 500,
  });

  sleep(0.5);
}
