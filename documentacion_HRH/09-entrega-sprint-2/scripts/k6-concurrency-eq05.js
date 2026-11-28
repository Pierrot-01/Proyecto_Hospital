import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

const API = __ENV.API_BASE || 'http://host.docker.internal:3010/api/v1';
const DOCTOR_ID = __ENV.DOCTOR_ID;
const SPEC_ID = __ENV.SPEC_ID;
const SLOT_DT = __ENV.SLOT_DT;
const SESSIONS = JSON.parse(open('/evid/eq05-sessions.tmp.json'));

const booked201 = new Counter('booking_201_created');
const conflict409 = new Counter('booking_409_conflict');
const rateLimited429 = new Counter('booking_429_ratelimit');
const techErrors = new Counter('booking_tech_errors');

export const options = {
  summaryTrendStats: ['min', 'avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  scenarios: {
    contested_slot: {
      executor: 'per-vu-iterations',
      vus: 100,
      iterations: 1,
      maxDuration: '30s',
    },
  },
};

export default function () {
  const sess = SESSIONS[(__VU - 1) % SESSIONS.length];
  const payload = JSON.stringify({
    doctorId: DOCTOR_ID,
    specialtyId: SPEC_ID,
    dateTime: SLOT_DT,
    bookingChannel: 'WEB',
  });
  const res = http.post(`${API}/appointments`, payload, {
    headers: {
      'Content-Type': 'application/json',
      Cookie: sess.cookie,
      'x-csrf-token': sess.csrf,
    },
  });

  if (res.status === 201) booked201.add(1);
  else if (res.status === 409) conflict409.add(1);
  else if (res.status === 429) rateLimited429.add(1);
  else techErrors.add(1);

  check(res, {
    'expected 201 or 409 (or 429 RL)': (r) => r.status === 201 || r.status === 409 || r.status === 429,
    'no 5xx error': (r) => r.status > 0 && r.status < 500,
  });
}
