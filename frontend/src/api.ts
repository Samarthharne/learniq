const _env = import.meta.env.VITE_API_URL;
export const API_BASE_URL = _env != null ? _env : 'http://localhost:8001';
const B = API_BASE_URL;

export const API_ENDPOINTS = {
  AUTH: { LOGIN: `${B}/api/auth/login`, REGISTER: `${B}/api/auth/register`, ME: `${B}/api/auth/me` },
  DASHBOARD: { STUDENT: `${B}/api/dashboard/student`, TEACHER: `${B}/api/dashboard/teacher` },
  CLASSROOMS: { CREATE: `${B}/api/classrooms`, JOIN: `${B}/api/classrooms/join`,
    DELETE: (id: number) => `${B}/api/classrooms/${id}` },
  BATCHES: { CREATE: (cid: number) => `${B}/api/batches/classrooms/${cid}`,
    GET_ALL: (cid: number) => `${B}/api/batches/classrooms/${cid}`, JOIN: `${B}/api/batches/join` },
  ASSIGNMENTS: { CREATE: `${B}/api/assignments`,
    GET_BY_CLASSROOM: (cid: number) => `${B}/api/assignments/classroom/${cid}`,
    GET: (id: number) => `${B}/api/assignments/${id}`,
    DELETE: (id: number) => `${B}/api/assignments/${id}`,
    UPDATE: (id: number) => `${B}/api/assignments/${id}`,
    LOCKED_STUDENTS: (id: number) => `${B}/api/assignments/${id}/locked-students`,
    UNLOCK: (id: number) => `${B}/api/assignments/${id}/unlock`,
    SUBMISSION_STATS: (id: number) => `${B}/api/assignments/${id}/submission-stats` },
  TEST_CASES: { GET_ALL: (aid: number) => `${B}/api/testcases/${aid}`,
    UPDATE: (id: number) => `${B}/api/testcases/${id}`,
    DELETE: (id: number) => `${B}/api/testcases/${id}`,
    ADD: (aid: number) => `${B}/api/testcases/${aid}` },
  SUBMISSIONS: { RUN: `${B}/api/submissions/run`, SUBMIT: `${B}/api/submissions/submit`,
    GET_BY_ASSIGNMENT: (aid: number) => `${B}/api/submissions/assignment/${aid}`,
    GET_BY_ASSIGNMENT_STUDENT: (aid: number, sid: number) => `${B}/api/submissions/assignment/${aid}/student/${sid}` },
  CONTESTS: {
    CREATE:           `${B}/api/contests`,
    GET_OPEN:         `${B}/api/contests/open`,
    GET_BY_CLASSROOM: (cid: number) => `${B}/api/contests/classroom/${cid}`,
    GET:              (id: number)  => `${B}/api/contests/${id}`,
    UPDATE:           (id: number)  => `${B}/api/contests/${id}`,
    DELETE:           (id: number)  => `${B}/api/contests/${id}`,
    LEADERBOARD:      (id: number)  => `${B}/api/contests/${id}/leaderboard`,
    ADD_PROBLEM:      (id: number)  => `${B}/api/contests/${id}/problems`,
    REMOVE_PROBLEM:   (id: number, pid: number) => `${B}/api/contests/${id}/problems/${pid}`,
    STUDENT_SUBMISSIONS: (cid: number, sid: number) => `${B}/api/contests/${cid}/student/${sid}/submissions`,
  },
} as const;

interface ApiRequestOptions extends Omit<RequestInit, 'body'> { body?: any; }

export const apiRequest = async (url: string, options: ApiRequestOptions = {}) => {
  const token = authUtils.getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...(options.headers as Record<string, string>),
  };
  const opts: RequestInit = { ...options, headers };
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData))
    opts.body = JSON.stringify(opts.body);

  const response = await fetch(url, opts);
  const ct = response.headers.get('content-type') || '';
  const data = ct.includes('application/json')
    ? await response.json()
    : { error: (await response.text()) || `HTTP error! status: ${response.status}` };

  if (!response.ok) {
    if (response.status === 401 && token) {
      authUtils.clearAuthData();
      window.location.href = '/login';
    }
    throw new Error(data.error || `HTTP error! status: ${response.status}`);
  }
  return data;
};

export const authUtils = {
  setAuthData: (token: string, user: any) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  },
  clearAuthData: () => { localStorage.removeItem('token'); localStorage.removeItem('user'); },
  getToken: () => localStorage.getItem('token'),
  getUser: () => {
    try {
      const u = localStorage.getItem('user');
      return u ? JSON.parse(u) : null;
    } catch { localStorage.removeItem('user'); localStorage.removeItem('token'); return null; }
  },
};
