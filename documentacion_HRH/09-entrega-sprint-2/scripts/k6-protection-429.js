import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const API = __ENV.API_BASE || 'http://host.docker.internal:3010/api/v1';
const SPEC_ID = __ENV.SPEC_ID;
const DATE_FROM = __ENV.DATE_FROM;
const DATE_TO = __ENV.DATE_TO;
const COOKIE_HEADER = __ENV.COOKIE_HEADER || '';

const status200 = new Counter('http_status_200');
const status429 = new Counter('http_status_429');
const status429ValidRfc7807 = new Counter('http_status_429_rfc7807');
const status4xxOther = new Counter('http_status_4xx_other');
const status5xx = new Counter('http_status_5xx');
const statusNetErr = new Counter('http_status_neterr');

export const options = {
  summaryTrendStats: ['min', 'avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    rate_limit_protection: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '3s', target: 50 },
        { duration: '12s', target: 50 },
        { duration: '2s', target: 0 },
      ],
      gracefulRampDown: '2s',
    },
  },
  thresholds: {
    http_status_5xx: ['count==0'],
    http_status_neterr: ['count==0'],
    http_status_429: ['count>0'],
  },
};

export default function () {
  const res = http.get(`${API}/availability?specialtyId=${SPEC_ID}&dateFrom=${DATE_FROM}&dateTo=${DATE_TO}`, {
    headers: COOKIE_HEADER ? { Cookie: COOKIE_HEADER } : {},
  });

  if (res.status === 200) {
    status200.add(1);
  } else if (res.status === 429) {
    status429.add(1);
    const ct = String(res.headers['Content-Type'] || res.headers['content-type'] || '');
    const ra = res.headers['Retry-After'] || res.headers['retry-after'];
    if (ct.includes('application/problem+json') && ra && String(res.body).includes('RATE_LIMITED')) {
      status429ValidRfc7807.add(1);
    }
  } else if (res.status === 0) {
    statusNetErr.add(1);
  } else if (res.status >= 500) {
    status5xx.add(1);
  } else {
    status4xxOther.add(1);
  }

  check(res, {
    'status is 200 or 429': (r) => r.status === 200 || r.status === 429,
    'zero 5xx': (r) => r.status > 0 && r.status < 500,
  });

  sleep(0.2);
}
