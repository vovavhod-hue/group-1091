import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AVAILABLE_GROUPS, canManageRole, DEFAULT_BELL_SLOTS, DEFAULT_GROUP_ID } from '../config/groups';
import { supabase, translateAuthError } from '../lib/supabase';
import {
  getYcToken,
  IS_YANDEX_BACKEND,
  setYcToken,
  ycGet,
  ycPost,
  YcGroupsPayload,
  YcStatePayload,
} from '../lib/ycApi';
import { getWeekParity } from '../lib/utils';
import {
  exportStoreAsJson,
  loadOfflineSnapshot,
  loadThemePreference,
  saveOfflineSnapshot,
  saveThemePreference,
} from '../services/storage';
import {
  getTelegramInitData,
  initTelegramWebApp,
  isInsideTelegram,
  syncTelegramColors,
  tgHaptic,
} from '../lib/telegram';
import { attachNativeBackButton, syncNativeStatusBar } from '../lib/native';
import {
  createBrowserPushSubscription,
  removeBrowserPushSubscription,
} from '../lib/push';
import {
  Announcement,
  AttendanceSession,
  AttendanceStatus,
  CourseTopicItem,
  DebtItem,
  ExamStatus,
  GradeEntry,
  GroupDataStore,
  GroupOption,
  HomeworkItem,
  LabQueueEntry,
  LabQueueTopic,
  LessonParity,
  LessonType,
  MaterialCategory,
  MaterialItem,
  PollItem,
  RouteId,
  ScheduleEntry,
  SemesterOption,
  SessionExam,
  StudentRecord,
  Subject,
  ToastMessage,
  UserProfile,
  UserRole,
  WeekParity,
} from '../types';

const VALID_ROUTES: RouteId[] = [
  'dashboard',
  'schedule',
  'grades',
  'attendance',
  'homework',
  'session',
  'queue',
  'materials',
  'useful',
  'settings',
];

function parseHashRoute(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0] as RouteId;
  return VALID_ROUTES.includes(raw) ? raw : 'dashboard';
}

function emptyGroupData(groupId = DEFAULT_GROUP_ID): GroupDataStore {
  return {
    groupId,
    semesterLabel: 'Осень 2026 · 2 курс',
    parityReferenceDate: '2026-09-07',
    subjects: [],
    students: [],
    bellSlots: DEFAULT_BELL_SLOTS,
    schedule: [],
    announcements: [],
    grades: [],
    attendanceSessions: [],
    attendanceRecords: {},
    homework: [],
    homeworkDoneIds: [],
    labTopics: [],
    labQueue: [],
    materials: [],
    polls: [],
    teachers: [],
    buildings: [],
    sessionExams: [],
    examStatuses: {},
    debts: [],
    courseTopics: [],
    semesters: [
      { id: '2026-fall', label: 'V семестр · Осень 2026', archived: true },
      { id: '2027-spring', label: 'VI семестр · Весна 2027', archived: false },
    ],
    activeSemesterId: '2027-spring',
    telegramConfig: {
      botUsername: '',
      chatId: '',
      notifyReplacements: true,
      notifyHomework: true,
      notifyPolls: false,
      notifyMorningDigest: false,
    },
  };
}

function makeShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]} ${parts[1][0]}.`;
  return fullName.trim();
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  groupId: string;
}

interface AuthResult {
  ok: boolean;
  error?: string;
  info?: string;
  pendingVerification?: boolean;
  email?: string;
  cooldownSeconds?: number;
  smtpMissing?: boolean;
}

interface AppContextValue {
  route: RouteId;
  navigate: (route: RouteId) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  authLoading: boolean;
  dataLoading: boolean;
  isOfflineFallback: boolean;
  currentUser: UserProfile | null;
  groups: GroupOption[];
  data: GroupDataStore;
  currentParity: WeekParity;
  isAdmin: boolean;
  canManage: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, type?: ToastMessage['type']) => void;
  refreshData: () => Promise<void>;
  // PWA
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  promptInstallPwa: () => Promise<void>;
  // Auth
  login: (email: string, password: string) => Promise<AuthResult>;
  loginWithTelegram: () => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  verifyEmail: (email: string, code: string) => Promise<AuthResult>;
  resendVerificationCode: (email: string) => Promise<AuthResult>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  confirmPasswordReset: (email: string, code: string, newPassword: string) => Promise<AuthResult>;
  logout: () => Promise<void>;
  updateProfileName: (name: string) => Promise<void>;
  updateProfileSubgroup: (subgroup: 1 | 2) => Promise<void>;
  linkTelegram: () => Promise<AuthResult>;
  unlinkTelegram: () => Promise<void>;
  // Semesters
  viewedSemesterId: string;
  setViewedSemesterId: (id: string) => void;
  semesters: SemesterOption[];
  activeSemesterId: string;
  createSemester: (label: string, setActive?: boolean) => Promise<void>;
  setActiveSemester: (id: string) => Promise<void>;
  // Session, debts, coursework topics
  addExam: (exam: Omit<SessionExam, 'id'>) => Promise<void>;
  updateExam: (exam: SessionExam) => Promise<void>;
  deleteExam: (id: string) => Promise<void>;
  setExamStatus: (examId: string, status: ExamStatus) => Promise<void>;
  addDebt: (debt: Omit<DebtItem, 'id' | 'resolved' | 'source'>) => Promise<void>;
  toggleDebtDone: (id: string) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;
  addCourseTopic: (topic: Omit<CourseTopicItem, 'id' | 'claimedById' | 'claimedByName'>) => Promise<void>;
  claimCourseTopic: (id: string) => Promise<void>;
  releaseCourseTopic: (id: string) => Promise<void>;
  deleteCourseTopic: (id: string) => Promise<void>;
  // Admin actions
  updateMemberRole: (userId: string, role: UserRole) => Promise<void>;
  updateMemberName: (userId: string, name: string) => Promise<void>;
  deleteMember: (userId: string) => Promise<void>;
  addGroup: (id: string, subtitle?: string) => Promise<AuthResult>;
  // Subjects
  addSubject: (subject: Omit<Subject, 'id'>) => Promise<void>;
  updateSubject: (subject: Subject) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;
  // Schedule
  syncPolytechSchedule: () => Promise<void>;
  addScheduleEntry: (entry: Omit<ScheduleEntry, 'id'>) => Promise<void>;
  updateScheduleEntry: (entry: ScheduleEntry) => Promise<void>;
  deleteScheduleEntry: (id: string) => Promise<void>;
  setParityReferenceDate: (mondayISO: string) => Promise<void>;
  // Announcements
  addAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt' | 'authorName'>) => Promise<void>;
  deleteAnnouncement: (id: string) => Promise<void>;
  // Grades
  syncGradesFromSheets: () => Promise<void>;
  addGrade: (grade: Omit<GradeEntry, 'id'>) => Promise<void>;
  updateGrade: (grade: GradeEntry) => Promise<void>;
  deleteGrade: (id: string) => Promise<void>;
  // Attendance
  addAttendanceSession: (
    date: string,
    pairNumber: number,
    subjectId: string,
    topic?: string
  ) => Promise<void>;
  cycleAttendanceStatus: (sessionId: string, studentId: string) => Promise<void>;
  deleteAttendanceSession: (sessionId: string) => Promise<void>;
  // Homework
  addHomework: (item: Omit<HomeworkItem, 'id' | 'createdAt' | 'createdBy'>) => Promise<void>;
  deleteHomework: (id: string) => Promise<void>;
  toggleHomeworkDone: (homeworkId: string) => Promise<void>;
  // Lab queue
  addLabTopic: (subjectId: string, title: string, dueNote?: string) => Promise<void>;
  deleteLabTopic: (topicId: string) => Promise<void>;
  joinLabQueue: (topicId: string, comment?: string) => Promise<void>;
  leaveLabQueue: (entryId: string) => Promise<void>;
  callNextInQueue: (topicId: string) => Promise<void>;
  markQueueEntryDone: (entryId: string) => Promise<void>;
  // Materials
  addMaterial: (item: Omit<MaterialItem, 'id' | 'addedAt' | 'addedBy' | 'addedById'>) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;
  // Polls
  createPoll: (
    question: string,
    options: string[],
    description?: string,
    opts?: { allowMultiple?: boolean; anonymous?: boolean }
  ) => Promise<void>;
  votePoll: (pollId: string, optionId: string) => Promise<void>;
  togglePollClosed: (pollId: string) => Promise<void>;
  deletePoll: (pollId: string) => Promise<void>;
  // Settings / Backup
  updateSemesterLabel: (label: string) => Promise<void>;
  updateTelegramConfig: (cfg: GroupDataStore['telegramConfig']) => Promise<void>;
  sendTelegramTest: (chatId?: string) => Promise<AuthResult>;
  sendTelegramDigest: (chatId?: string) => Promise<AuthResult>;
  enablePushNotifications: () => Promise<AuthResult>;
  disablePushNotifications: () => Promise<AuthResult>;
  sendTestPush: () => Promise<AuthResult>;
  exportData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<RouteId>(() => parseHashRoute());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [groups, setGroups] = useState<GroupOption[]>(AVAILABLE_GROUPS);
  const [data, setData] = useState<GroupDataStore>(() => emptyGroupData(DEFAULT_GROUP_ID));
  const [viewedSemesterId, setViewedSemesterId] = useState<string>('2027-spring');
  const [semesterInitialized, setSemesterInitialized] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState(false);
  const lastRevRef = useRef<number>(0);
  const syncInFlightRef = useRef<boolean>(false);

  const isAdmin = currentUser?.role === 'admin';
  const canManage = canManageRole(currentUser?.role);

  const currentParity = useMemo(
    () => getWeekParity(new Date(), data.parityReferenceDate),
    [data.parityReferenceDate]
  );

  const semesters: SemesterOption[] = useMemo(
    () =>
      data.semesters && data.semesters.length > 0
        ? data.semesters
        : [
            { id: '2026-fall', label: 'V семестр · Осень 2026', archived: true },
            { id: '2027-spring', label: 'VI семестр · Весна 2027', archived: false },
          ],
    [data.semesters]
  );
  const activeSemesterId = data.activeSemesterId || '2027-spring';

  useEffect(() => {
    if (!semesterInitialized && data.activeSemesterId) {
      setViewedSemesterId(data.activeSemesterId);
      setSemesterInitialized(true);
    }
  }, [data.activeSemesterId, semesterInitialized]);

  const routeRef = useRef<RouteId>(route);
  routeRef.current = route;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveThemePreference(theme);
    syncTelegramColors(theme);
    void syncNativeStatusBar(theme);
  }, [theme]);

  useEffect(() => {
    return attachNativeBackButton(
      () => routeRef.current === 'dashboard',
      () => {
        setRoute('dashboard');
        window.location.hash = '#/dashboard';
      }
    );
  }, []);

  useEffect(() => {
    initTelegramWebApp((scheme) => {
      setTheme(scheme);
    });
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsPwaInstalled(Boolean(standalone));

    const handlePrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setIsPwaInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', handlePrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const navigate = useCallback((next: RouteId) => {
    setRoute(next);
    window.location.hash = `#/${next}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const promptInstallPwa = useCallback(async () => {
    if (!deferredPrompt) {
      notify('Откройте меню браузера и выберите «На экран Домой» / «Установить приложение»', 'info');
      return;
    }
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === 'accepted') notify('Приложение установлено на устройство');
    setDeferredPrompt(null);
  }, [deferredPrompt, notify]);

  const handleDbError = useCallback(
    (err: { message?: string } | string | null | undefined, fallback = 'Не удалось сохранить изменения') => {
      if (!err) return;
      const msg = typeof err === 'string' ? err : err.message;
      notify(msg ? translateAuthError(msg) : fallback, 'error');
    },
    [notify]
  );

  // =========================================================================
  // FETCH GROUPS & STATE (Yandex Cloud OR Supabase)
  // =========================================================================
  const fetchGroups = useCallback(async () => {
    if (IS_YANDEX_BACKEND) {
      const res = await ycGet<YcGroupsPayload>('groups');
      if (res.ok && res.data?.groups?.length) {
        setGroups(res.data.groups);
      }
      return;
    }
    const { data: rows, error } = await supabase
      .from('groups')
      .select('id, name, subtitle')
      .order('id');
    if (!error && rows && rows.length > 0) {
      setGroups(rows.map((r) => ({ id: r.id, name: r.name, subtitle: r.subtitle ?? undefined })));
    }
  }, []);

  const loadFromYandex = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = Boolean(opts?.silent);
    if (!silent) setDataLoading(true);
    const res = await ycGet<YcStatePayload>('group.state', true);
    if (res.ok && res.data) {
      lastRevRef.current = Number(res.data.rev ?? 0);
      setCurrentUser(res.data.user);
      setData(res.data.data);
      setIsOfflineFallback(false);
      saveOfflineSnapshot(res.data.data);
    } else if (res.status === 401) {
      setYcToken(null);
      setCurrentUser(null);
    } else if (!silent) {
      const cached = loadOfflineSnapshot(DEFAULT_GROUP_ID);
      if (cached) {
        setData(cached);
        setIsOfflineFallback(true);
      }
      notify(res.error || 'Нет связи с сервером — показана сохранённая копия', 'info');
    }
    if (!silent) setDataLoading(false);
  }, [notify]);

  const loadFromSupabase = useCallback(async (userId: string) => {
    setDataLoading(true);
    try {
      const { data: profileRow, error: profileErr } = await supabase
        .from('profiles')
        .select('id, full_name, email, group_id, role, subgroup, avatar_color, created_at')
        .eq('id', userId)
        .single();
      if (profileErr || !profileRow) throw profileErr ?? new Error('Профиль не найден');

      const profile: UserProfile = {
        id: profileRow.id,
        name: profileRow.full_name,
        email: profileRow.email,
        groupId: profileRow.group_id,
        role: profileRow.role as UserRole,
        subgroup: (profileRow.subgroup === 2 ? 2 : 1) as 1 | 2,
        avatarColor: profileRow.avatar_color || 'bg-indigo-600',
        createdAt: profileRow.created_at,
      };
      setCurrentUser(profile);

      const gId = profile.groupId;
      const [
        groupMetaRes, profilesRes, subjectsRes, bellsRes, scheduleRes, announcementsRes,
        gradesRes, attSessionsRes, attRecordsRes, homeworkRes, hwDoneRes, labTopicsRes,
        labQueueRes, materialsRes, pollsRes, pollOptionsRes, pollVotesRes, teachersRes, buildingsRes,
      ] = await Promise.all([
        supabase.from('groups').select('*').eq('id', gId).single(),
        supabase.from('profiles').select('id, full_name, email, role, subgroup, avatar_color').eq('group_id', gId).order('full_name'),
        supabase.from('subjects').select('*').eq('group_id', gId).order('name'),
        supabase.from('bell_slots').select('*').eq('group_id', gId).order('pair_number'),
        supabase.from('schedule_entries').select('*').eq('group_id', gId).order('day_of_week').order('pair_number'),
        supabase.from('announcements').select('*').eq('group_id', gId).order('created_at', { ascending: false }),
        supabase.from('grades').select('*').eq('group_id', gId).order('grade_date'),
        supabase.from('attendance_sessions').select('*').eq('group_id', gId).order('session_date'),
        supabase.from('attendance_records').select('session_id, student_id, status').eq('group_id', gId),
        supabase.from('homework').select('*').eq('group_id', gId).order('due_date'),
        supabase.from('homework_completions').select('homework_id').eq('user_id', userId),
        supabase.from('lab_topics').select('*').eq('group_id', gId),
        supabase.from('lab_queue_entries').select('*').eq('group_id', gId).order('joined_at'),
        supabase.from('materials').select('*').eq('group_id', gId).order('created_at', { ascending: false }),
        supabase.from('polls').select('*').eq('group_id', gId).order('created_at', { ascending: false }),
        supabase.from('poll_options').select('id, poll_id, text'),
        supabase.from('poll_votes').select('poll_id, option_id, user_id'),
        supabase.from('teachers').select('*').eq('group_id', gId).order('name'),
        supabase.from('buildings').select('*').eq('group_id', gId).order('building'),
      ]);

      const groupMeta = groupMetaRes.data;
      const students: StudentRecord[] = (profilesRes.data ?? []).map((p) => ({
        id: p.id,
        fullName: p.full_name,
        shortName: makeShortName(p.full_name),
        email: p.email,
        role: p.role as UserRole,
        subgroup: (p.subgroup === 2 ? 2 : 1) as 1 | 2,
        avatarColor: p.avatar_color,
      }));
      const attendanceRecords: Record<string, AttendanceStatus> = {};
      for (const r of attRecordsRes.data ?? []) {
        attendanceRecords[`${r.session_id}::${r.student_id}`] = r.status as AttendanceStatus;
      }
      const votesByOption = new Map<string, string[]>();
      for (const v of pollVotesRes.data ?? []) {
        const list = votesByOption.get(v.option_id) ?? [];
        list.push(v.user_id);
        votesByOption.set(v.option_id, list);
      }
      const polls: PollItem[] = (pollsRes.data ?? []).map((p) => ({
        id: p.id,
        question: p.question,
        description: p.description ?? undefined,
        createdAt: String(p.created_at).slice(0, 10),
        createdBy: p.created_by_name,
        createdById: p.created_by ?? undefined,
        closed: Boolean(p.closed),
        options: (pollOptionsRes.data ?? [])
          .filter((o) => o.poll_id === p.id)
          .map((o) => ({ id: o.id, text: o.text, voterIds: votesByOption.get(o.id) ?? [] })),
      }));

      const nextData: GroupDataStore = {
        groupId: gId,
        semesterLabel: groupMeta?.semester_label ?? 'Осень 2026 · 2 курс',
        parityReferenceDate: groupMeta?.parity_reference_date ?? '2026-09-07',
        subjects: (subjectsRes.data ?? []).map((s) => ({
          id: s.id, name: s.name, shortName: s.short_name, teacher: s.teacher,
          color: s.color, controlType: s.control_type, hoursTotal: s.hours_total,
        })),
        students,
        bellSlots: bellsRes.data && bellsRes.data.length > 0
          ? bellsRes.data.map((b) => ({ number: b.pair_number, start: b.start_time, end: b.end_time, breakAfterMin: b.break_after_min }))
          : DEFAULT_BELL_SLOTS,
        schedule: (scheduleRes.data ?? []).map((e) => ({
          id: e.id, dayOfWeek: e.day_of_week, pairNumber: e.pair_number, subjectId: e.subject_id,
          type: e.lesson_type as LessonType, room: e.room, building: e.building, teacher: e.teacher,
          parity: e.parity as LessonParity, subgroup: e.subgroup as 1 | 2 | null | undefined, note: e.note ?? undefined,
        })),
        announcements: (announcementsRes.data ?? []).map((a) => ({
          id: a.id, title: a.title, body: a.body, kind: a.kind, pinned: Boolean(a.pinned),
          dateTag: a.date_tag ?? undefined, authorName: a.author_name, createdAt: a.created_at,
        })),
        grades: (gradesRes.data ?? []).map((g) => ({
          id: g.id, studentId: g.student_id, subjectId: g.subject_id, value: g.value as 2 | 3 | 4 | 5,
          label: g.label, date: g.grade_date, weight: Number(g.weight ?? 1),
        })),
        attendanceSessions: (attSessionsRes.data ?? []).map((s) => ({
          id: s.id, date: s.session_date, pairNumber: s.pair_number, subjectId: s.subject_id, topic: s.topic ?? undefined,
        })),
        attendanceRecords,
        homework: (homeworkRes.data ?? []).map((h) => ({
          id: h.id, subjectId: h.subject_id, title: h.title, description: h.description ?? '',
          dueDate: h.due_date, priority: h.priority, link: h.link ?? undefined,
          linkLabel: h.link_label ?? undefined, createdBy: h.created_by_name, createdAt: String(h.created_at).slice(0, 10),
        })),
        homeworkDoneIds: (hwDoneRes.data ?? []).map((x) => x.homework_id),
        labTopics: (labTopicsRes.data ?? []).map((t) => ({
          id: t.id, subjectId: t.subject_id, title: t.title, dueNote: t.due_note ?? undefined,
        })),
        labQueue: (labQueueRes.data ?? []).map((q) => ({
          id: q.id, topicId: q.topic_id, studentId: q.student_id, studentName: q.student_name,
          joinedAt: q.joined_at, status: q.status, comment: q.comment ?? undefined,
        })),
        materials: (materialsRes.data ?? []).map((m) => ({
          id: m.id, subjectId: m.subject_id, title: m.title, category: m.category as MaterialCategory,
          description: m.description ?? '', url: m.url, formatLabel: m.format_label,
          addedBy: m.added_by_name, addedById: m.added_by ?? undefined, addedAt: String(m.created_at).slice(0, 10),
        })),
        polls,
        teachers: (teachersRes.data ?? []).map((t) => ({
          id: t.id, name: t.name, role: t.role, subjects: t.subjects ?? [],
          email: t.email ?? undefined, telegram: t.telegram ?? undefined, office: t.office, consultation: t.consultation ?? undefined,
        })),
        buildings: (buildingsRes.data ?? []).map((b) => ({
          id: b.id, building: b.building, address: b.address, rooms: b.rooms, note: b.note ?? '',
        })),
        telegramConfig: {
          botUsername: groupMeta?.telegram_config?.botUsername ?? '',
          chatId: groupMeta?.telegram_config?.chatId ?? '',
          notifyReplacements: groupMeta?.telegram_config?.notifyReplacements ?? true,
          notifyHomework: groupMeta?.telegram_config?.notifyHomework ?? true,
          notifyPolls: groupMeta?.telegram_config?.notifyPolls ?? false,
        },
      };
      setData(nextData);
      setIsOfflineFallback(false);
      saveOfflineSnapshot(nextData);
    } catch {
      const cached = loadOfflineSnapshot(DEFAULT_GROUP_ID);
      if (cached) {
        setData(cached);
        setIsOfflineFallback(true);
      }
      notify('Нет связи с сервером — показана сохранённая копия', 'info');
    } finally {
      setDataLoading(false);
    }
  }, [notify]);

  const refreshData = useCallback(async () => {
    await fetchGroups();
    if (IS_YANDEX_BACKEND) {
      if (getYcToken()) await loadFromYandex();
    } else if (currentUser) {
      await loadFromSupabase(currentUser.id);
    }
  }, [fetchGroups, loadFromYandex, loadFromSupabase, currentUser]);

  // Init session
  useEffect(() => {
    let mounted = true;
    void fetchGroups();

    if (IS_YANDEX_BACKEND) {
      const token = getYcToken();
      if (token) {
        loadFromYandex().finally(() => {
          if (mounted) setAuthLoading(false);
        });
      } else if (isInsideTelegram()) {
        ycPost<YcStatePayload>('auth.telegram', { initData: getTelegramInitData() }, false)
          .then((res) => {
            if (!mounted) return;
            if (res.ok && res.data?.token) {
              setYcToken(res.data.token);
              lastRevRef.current = Number(res.data.rev ?? 0);
              setCurrentUser(res.data.user);
              setData(res.data.data);
              saveOfflineSnapshot(res.data.data);
            }
          })
          .finally(() => {
            if (mounted) setAuthLoading(false);
          });
      } else {
        setAuthLoading(false);
      }
      return () => {
        mounted = false;
      };
    }

    supabase.auth
      .getSession()
      .then(async ({ data: sessionRes }) => {
        if (!mounted) return;
        const user = sessionRes.session?.user;
        if (user) await loadFromSupabase(user.id);
        else setCurrentUser(null);
        setAuthLoading(false);
      })
      .catch(() => {
        if (mounted) setAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session?.user) {
        setCurrentUser(null);
        setData(emptyGroupData(DEFAULT_GROUP_ID));
        return;
      }
      if (event === 'SIGNED_IN') {
        void loadFromSupabase(session.user.id);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [fetchGroups, loadFromYandex, loadFromSupabase]);

  // Автоматическая фоновая синхронизация изменений других пользователей (без F5)
  useEffect(() => {
    if (!IS_YANDEX_BACKEND || !currentUser) return;
    const myRole = currentUser.role;

    const checkForUpdates = async () => {
      if (document.hidden || syncInFlightRef.current || !getYcToken()) return;
      syncInFlightRef.current = true;
      try {
        const revRes = await ycGet<{ v: number; role?: UserRole }>('group.rev', true);
        if (!revRes.ok || !revRes.data) {
          if (revRes.status === 401) {
            setYcToken(null);
            setCurrentUser(null);
          }
          return;
        }
        const serverRev = Number(revRes.data.v ?? 0);
        const roleChanged = Boolean(revRes.data.role && revRes.data.role !== myRole);
        if (serverRev !== lastRevRef.current || roleChanged) {
          await loadFromYandex({ silent: true });
        }
      } finally {
        syncInFlightRef.current = false;
      }
    };

    const intervalId = window.setInterval(() => void checkForUpdates(), 6000);
    const onFocus = () => void checkForUpdates();
    const onVisibility = () => {
      if (!document.hidden) void checkForUpdates();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentUser, loadFromYandex]);

  // =========================================================================
  // AUTH
  // =========================================================================
  const login = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<YcStatePayload>(
          'auth.login',
          { email: email.trim().toLowerCase(), password },
          false
        );
        if (!res.ok || !res.data?.token) {
          return { ok: false, error: res.error || 'Ошибка входа.' };
        }
        setYcToken(res.data.token);
        lastRevRef.current = Number(res.data.rev ?? 0);
        setCurrentUser(res.data.user);
        setData(res.data.data);
        saveOfflineSnapshot(res.data.data);
        notify('Вы успешно вошли в портал');
        return { ok: true };
      }

      const { data: res, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) return { ok: false, error: translateAuthError(error.message) };
      if (res.user) {
        await loadFromSupabase(res.user.id);
        notify('Вы успешно вошли в портал');
      }
      return { ok: true };
    },
    [loadFromSupabase, notify]
  );

  const register = useCallback(
    async ({ name, email, password, groupId }: RegisterInput): Promise<AuthResult> => {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (cleanName.length < 2) return { ok: false, error: 'Введите имя и фамилию (минимум 2 символа).' };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return { ok: false, error: 'Введите корректную электронную почту.' };
      if (password.length < 6) return { ok: false, error: 'Пароль должен содержать минимум 6 символов.' };
      if (!groups.some((g) => g.id === groupId)) return { ok: false, error: 'Выберите группу из списка.' };

      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<
          YcStatePayload & {
            pendingVerification?: boolean;
            email?: string;
            cooldownSeconds?: number;
            smtpMissing?: boolean;
          }
        >(
          'auth.register',
          { name: cleanName, email: cleanEmail, password, groupId },
          false
        );
        if (!res.ok) {
          return {
            ok: false,
            error: res.error || 'Ошибка регистрации.',
            smtpMissing: res.status === 503,
          };
        }
        if (res.data?.pendingVerification) {
          return {
            ok: true,
            pendingVerification: true,
            email: res.data.email || cleanEmail,
            cooldownSeconds: res.data.cooldownSeconds ?? 60,
          };
        }
        if (!res.data?.token) {
          return { ok: false, error: 'Не удалось завершить регистрацию.' };
        }
        setYcToken(res.data.token);
        setCurrentUser(res.data.user);
        setData(res.data.data);
        saveOfflineSnapshot(res.data.data);
        notify(`Добро пожаловать в группу ${groupId}`);
        return { ok: true };
      }

      const { data: res, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { full_name: cleanName, group_id: groupId } },
      });
      if (error) return { ok: false, error: translateAuthError(error.message) };
      if (res.session && res.user) {
        await loadFromSupabase(res.user.id);
        notify(`Добро пожаловать в группу ${groupId}, ${cleanName}!`);
        return { ok: true };
      }
      return {
        ok: true,
        info: 'Аккаунт создан. Подтвердите почту по ссылке из письма и войдите во вкладке «Вход».',
      };
    },
    [groups, loadFromSupabase, notify]
  );

  const verifyEmail = useCallback(
    async (email: string, code: string): Promise<AuthResult> => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanCode = code.replace(/\D/g, '');
      if (cleanCode.length !== 6) {
        return { ok: false, error: 'Введите 6-значный код из письма.' };
      }
      const res = await ycPost<YcStatePayload>(
        'auth.verifyEmail',
        { email: cleanEmail, code: cleanCode },
        false
      );
      if (!res.ok || !res.data?.token) {
        return { ok: false, error: res.error || 'Не удалось подтвердить код.' };
      }
      setYcToken(res.data.token);
      lastRevRef.current = Number(res.data.rev ?? 0);
      setCurrentUser(res.data.user);
      setData(res.data.data);
      saveOfflineSnapshot(res.data.data);
      notify('Почта подтверждена, аккаунт создан');
      return { ok: true };
    },
    [notify]
  );

  const resendVerificationCode = useCallback(
    async (email: string): Promise<AuthResult> => {
      const res = await ycPost<{ ok: boolean; cooldownSeconds?: number }>(
        'auth.resendCode',
        { email: email.trim().toLowerCase() },
        false
      );
      if (!res.ok) {
        return { ok: false, error: res.error || 'Не удалось отправить код повторно.' };
      }
      notify('Новый код отправлен на почту', 'info');
      return { ok: true, cooldownSeconds: res.data?.cooldownSeconds ?? 60 };
    },
    [notify]
  );

  const logout = useCallback(async () => {
    if (IS_YANDEX_BACKEND) {
      setYcToken(null);
    } else {
      await supabase.auth.signOut();
    }
    setCurrentUser(null);
    setData(emptyGroupData(DEFAULT_GROUP_ID));
    notify('Вы вышли из аккаунта', 'info');
  }, [notify]);

  const loginWithTelegram = useCallback(async (): Promise<AuthResult> => {
    if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно только на Yandex Cloud.' };
    const initData = getTelegramInitData();
    if (!initData) return { ok: false, error: 'Откройте портал через Telegram-бота.' };
    const res = await ycPost<YcStatePayload & { notLinked?: boolean }>(
      'auth.telegram',
      { initData },
      false
    );
    if (!res.ok || !res.data?.token) {
      return { ok: false, error: res.error || 'Не удалось войти через Telegram.' };
    }
    setYcToken(res.data.token);
    lastRevRef.current = Number(res.data.rev ?? 0);
    setCurrentUser(res.data.user);
    setData(res.data.data);
    saveOfflineSnapshot(res.data.data);
    tgHaptic('success');
    notify('Вы вошли через Telegram');
    return { ok: true };
  }, [notify]);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthResult> => {
    if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно только на Yandex Cloud.' };
    const res = await ycPost<{ ok: boolean; cooldownSeconds?: number }>(
      'auth.requestPasswordReset',
      { email: email.trim().toLowerCase() },
      false
    );
    if (!res.ok) return { ok: false, error: res.error || 'Не удалось отправить код.' };
    return { ok: true, cooldownSeconds: res.data?.cooldownSeconds ?? 60 };
  }, []);

  const confirmPasswordReset = useCallback(
    async (email: string, code: string, newPassword: string): Promise<AuthResult> => {
      if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно только на Yandex Cloud.' };
      const res = await ycPost<{ ok: boolean }>(
        'auth.confirmPasswordReset',
        { email: email.trim().toLowerCase(), code, newPassword },
        false
      );
      if (!res.ok) return { ok: false, error: res.error || 'Не удалось сменить пароль.' };
      notify('Пароль обновлён — теперь войдите с новым паролем');
      return { ok: true };
    },
    [notify]
  );

  const updateProfileSubgroup = useCallback(
    async (subgroup: 1 | 2) => {
      if (!currentUser) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('profile.update', { subgroup });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase
          .from('profiles')
          .update({ subgroup })
          .eq('id', currentUser.id);
        if (error) return handleDbError(error);
      }
      setCurrentUser((prev) => (prev ? { ...prev, subgroup } : prev));
      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === currentUser.id ? { ...s, subgroup } : s)),
      }));
      tgHaptic('light');
      notify(`Подгруппа сохранена: ${subgroup} п/г`);
    },
    [currentUser, handleDbError, notify]
  );

  const linkTelegram = useCallback(async (): Promise<AuthResult> => {
    if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно только на Yandex Cloud.' };
    const initData = getTelegramInitData();
    if (!initData) {
      return { ok: false, error: 'Откройте портал из Telegram-бота, чтобы привязать аккаунт.' };
    }
    const res = await ycPost<{ ok: boolean; username?: string }>('telegram.link', { initData });
    if (!res.ok) return { ok: false, error: res.error || 'Не удалось привязать Telegram.' };
    setCurrentUser((prev) =>
      prev ? { ...prev, telegramLinked: true, telegramUsername: res.data?.username } : prev
    );
    tgHaptic('success');
    notify('Telegram успешно привязан — в следующий раз вход будет без пароля');
    return { ok: true };
  }, [notify]);

  const unlinkTelegram = useCallback(async () => {
    if (!IS_YANDEX_BACKEND) return;
    const res = await ycPost('telegram.unlink', {});
    if (!res.ok) return handleDbError(res.error);
    setCurrentUser((prev) =>
      prev ? { ...prev, telegramLinked: false, telegramUsername: undefined } : prev
    );
    notify('Telegram отвязан', 'info');
  }, [handleDbError, notify]);

  const createSemester = useCallback(
    async (label: string, setActive = true) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ semesters: SemesterOption[]; activeSemesterId?: string }>(
        'semester.create',
        { label, setActive }
      );
      if (!res.ok || !res.data) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        semesters: res.data!.semesters,
        activeSemesterId: res.data!.activeSemesterId ?? prev.activeSemesterId,
        semesterLabel: setActive ? label.trim() : prev.semesterLabel,
      }));
      if (res.data.activeSemesterId) setViewedSemesterId(res.data.activeSemesterId);
      notify(`Создан семестр: ${label}`);
    },
    [handleDbError, notify]
  );

  const setActiveSemester = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ semesters: SemesterOption[]; activeSemesterId: string }>(
        'semester.setActive',
        { id }
      );
      if (!res.ok || !res.data) return handleDbError(res.error);
      const target = res.data.semesters.find((s) => s.id === id);
      setData((prev) => ({
        ...prev,
        semesters: res.data!.semesters,
        activeSemesterId: res.data!.activeSemesterId,
        semesterLabel: target?.label ?? prev.semesterLabel,
      }));
      setViewedSemesterId(id);
      notify(`Активный семестр: ${target?.label ?? id}`);
    },
    [handleDbError, notify]
  );

  const addExam = useCallback(
    async (exam: Omit<SessionExam, 'id'>) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: SessionExam }>('exam.add', { exam });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        sessionExams: [...(prev.sessionExams ?? []), res.data!.item].sort((a, b) =>
          (a.date || '9999').localeCompare(b.date || '9999')
        ),
      }));
      notify('Экзамен / зачёт добавлен');
    },
    [handleDbError, notify]
  );

  const updateExam = useCallback(
    async (exam: SessionExam) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: SessionExam }>('exam.update', { exam });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        sessionExams: (prev.sessionExams ?? [])
          .map((e) => (e.id === exam.id ? res.data!.item : e))
          .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')),
      }));
      notify('Запись обновлена');
    },
    [handleDbError, notify]
  );

  const deleteExam = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost('exam.delete', { id });
      if (!res.ok) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        sessionExams: (prev.sessionExams ?? []).filter((e) => e.id !== id),
      }));
      notify('Запись удалена', 'info');
    },
    [handleDbError, notify]
  );

  const setExamStatus = useCallback(
    async (examId: string, status: ExamStatus) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ examStatuses: Record<string, ExamStatus> }>('exam.setStatus', {
        examId,
        status,
      });
      if (!res.ok || !res.data) return handleDbError(res.error);
      setData((prev) => ({ ...prev, examStatuses: res.data!.examStatuses }));
      tgHaptic('light');
    },
    [handleDbError]
  );

  const addDebt = useCallback(
    async (debt: Omit<DebtItem, 'id' | 'resolved' | 'source'>) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: DebtItem }>('debt.add', {
        debt: { ...debt, semesterId: debt.semesterId || viewedSemesterId },
      });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({ ...prev, debts: [res.data!.item, ...(prev.debts ?? [])] }));
      notify('Долг добавлен');
    },
    [handleDbError, notify, viewedSemesterId]
  );

  const toggleDebtDone = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: DebtItem }>('debt.toggleDone', { id });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        debts: (prev.debts ?? []).map((d) => (d.id === id ? res.data!.item : d)),
      }));
      tgHaptic('success');
    },
    [handleDbError]
  );

  const deleteDebt = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost('debt.delete', { id });
      if (!res.ok) return handleDbError(res.error);
      setData((prev) => ({ ...prev, debts: (prev.debts ?? []).filter((d) => d.id !== id) }));
      notify('Запись удалена', 'info');
    },
    [handleDbError, notify]
  );

  const addCourseTopic = useCallback(
    async (topic: Omit<CourseTopicItem, 'id' | 'claimedById' | 'claimedByName'>) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: CourseTopicItem }>('topic.add', { topic });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({ ...prev, courseTopics: [...(prev.courseTopics ?? []), res.data!.item] }));
      notify('Тема добавлена');
    },
    [handleDbError, notify]
  );

  const claimCourseTopic = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: CourseTopicItem }>('topic.claim', { id });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        courseTopics: (prev.courseTopics ?? []).map((t) => (t.id === id ? res.data!.item : t)),
      }));
      tgHaptic('success');
      notify('Тема закреплена за вами');
    },
    [handleDbError, notify]
  );

  const releaseCourseTopic = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost<{ item: CourseTopicItem }>('topic.release', { id });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        courseTopics: (prev.courseTopics ?? []).map((t) => (t.id === id ? res.data!.item : t)),
      }));
      notify('Тема освобождена', 'info');
    },
    [handleDbError, notify]
  );

  const deleteCourseTopic = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) return;
      const res = await ycPost('topic.delete', { id });
      if (!res.ok) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        courseTopics: (prev.courseTopics ?? []).filter((t) => t.id !== id),
      }));
      notify('Тема удалена', 'info');
    },
    [handleDbError, notify]
  );

  const sendTelegramDigest = useCallback(
    async (chatId?: string): Promise<AuthResult> => {
      if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно на Yandex Cloud.' };
      const res = await ycPost<{ ok: boolean }>('telegram.sendDigest', { chatId });
      if (!res.ok) {
        notify(res.error || 'Не удалось отправить сводку', 'error');
        return { ok: false, error: res.error };
      }
      notify('Утренняя сводка отправлена в Telegram');
      return { ok: true };
    },
    [notify]
  );

  const enablePushNotifications = useCallback(async (): Promise<AuthResult> => {
    if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно на Yandex Cloud.' };
    const pubKey = data.vapidPublicKey || '';
    const subRes = await createBrowserPushSubscription(pubKey);
    if (!subRes.ok) {
      notify(subRes.error, 'error');
      return { ok: false, error: subRes.error };
    }
    const res = await ycPost('push.subscribe', { subscription: subRes.subscription });
    if (!res.ok) {
      notify(res.error || 'Не удалось сохранить подписку', 'error');
      return { ok: false, error: res.error };
    }
    tgHaptic('success');
    notify('Push-уведомления включены');
    return { ok: true };
  }, [data.vapidPublicKey, notify]);

  const disablePushNotifications = useCallback(async (): Promise<AuthResult> => {
    const endpoint = await removeBrowserPushSubscription();
    if (IS_YANDEX_BACKEND && endpoint) {
      await ycPost('push.unsubscribe', { endpoint });
    }
    notify('Push-уведомления отключены', 'info');
    return { ok: true };
  }, [notify]);

  const sendTestPush = useCallback(async (): Promise<AuthResult> => {
    if (!IS_YANDEX_BACKEND) return { ok: false, error: 'Доступно на Yandex Cloud.' };
    const res = await ycPost<{ ok: boolean; sent?: number }>('push.test', {});
    if (!res.ok) {
      notify(res.error || 'Не удалось отправить тестовый push', 'error');
      return { ok: false, error: res.error };
    }
    notify('Тестовое уведомление отправлено');
    return { ok: true };
  }, [notify]);

  const updateProfileName = useCallback(
    async (name: string) => {
      const trimmed = name.trim();
      if (!currentUser || trimmed.length < 2) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('profile.update', { name: trimmed });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('profiles').update({ full_name: trimmed }).eq('id', currentUser.id);
        if (error) return handleDbError(error);
      }
      setCurrentUser((prev) => (prev ? { ...prev, name: trimmed } : prev));
      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === currentUser.id ? { ...s, fullName: trimmed, shortName: makeShortName(trimmed) } : s
        ),
      }));
      notify('Имя обновлено');
    },
    [currentUser, handleDbError, notify]
  );

  // =========================================================================
  // ADMIN
  // =========================================================================
  const updateMemberRole = useCallback(
    async (userId: string, role: UserRole) => {
      if (!currentUser || currentUser.role !== 'admin') return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('admin.setRole', { userId, role });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const adminCount = data.students.filter((s) => s.role === 'admin').length;
        const target = data.students.find((s) => s.id === userId);
        if (target?.role === 'admin' && role !== 'admin' && adminCount <= 1) {
          notify('Нельзя снять роль у единственного администратора', 'error');
          return;
        }
        const { error } = await supabase.from('profiles').update({ role }).eq('id', userId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === userId ? { ...s, role } : s)),
      }));
      if (userId === currentUser.id) setCurrentUser((prev) => (prev ? { ...prev, role } : prev));
      notify('Роль участника обновлена');
    },
    [currentUser, data.students, handleDbError, notify]
  );

  const updateMemberName = useCallback(
    async (userId: string, name: string) => {
      if (!currentUser || currentUser.role !== 'admin') return;
      const trimmed = name.trim();
      if (trimmed.length < 2 || trimmed.length > 80) {
        notify('Имя должно содержать от 2 до 80 символов', 'error');
        return;
      }
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('admin.updateName', { userId, name: trimmed });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase
          .from('profiles')
          .update({ full_name: trimmed })
          .eq('id', userId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === userId ? { ...s, fullName: trimmed, shortName: makeShortName(trimmed) } : s
        ),
        labQueue: prev.labQueue.map((q) =>
          q.studentId === userId ? { ...q, studentName: trimmed } : q
        ),
      }));
      if (userId === currentUser.id) {
        setCurrentUser((prev) => (prev ? { ...prev, name: trimmed } : prev));
      }
      notify('Имя участника обновлено');
    },
    [currentUser, handleDbError, notify]
  );

  const deleteMember = useCallback(
    async (userId: string) => {
      if (!currentUser || currentUser.role !== 'admin') return;
      if (userId === currentUser.id) {
        notify('Нельзя удалить собственный аккаунт', 'error');
        return;
      }
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('admin.deleteMember', { userId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        notify('Удаление доступно только на сервере Yandex Cloud', 'info');
        return;
      }
      setData((prev) => ({
        ...prev,
        students: prev.students.filter((s) => s.id !== userId),
      }));
      notify('Запись участника удалена', 'info');
    },
    [currentUser, handleDbError, notify]
  );

  const addGroup = useCallback(
    async (id: string, subtitle?: string): Promise<AuthResult> => {
      const cleanId = id.trim();
      if (!cleanId) return { ok: false, error: 'Введите номер группы.' };
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('admin.addGroup', { id: cleanId, subtitle });
        if (!res.ok) return { ok: false, error: res.error };
      } else {
        const { error } = await supabase.from('groups').insert({ id: cleanId, name: cleanId, subtitle: subtitle?.trim() || null });
        if (error) return { ok: false, error: translateAuthError(error.message) };
      }
      await fetchGroups();
      notify(`Группа ${cleanId} добавлена в список регистрации`);
      return { ok: true };
    },
    [fetchGroups, notify]
  );

  // =========================================================================
  // SUBJECTS
  // =========================================================================
  const addSubject = useCallback(
    async (subject: Omit<Subject, 'id'>) => {
      if (!IS_YANDEX_BACKEND) {
        notify('Управление предметами доступно на сервере Yandex Cloud', 'info');
        return;
      }
      const res = await ycPost<{ item: Subject }>('subject.add', { subject });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        subjects: [...prev.subjects, res.data!.item].sort((a, b) =>
          a.name.localeCompare(b.name, 'ru')
        ),
      }));
      notify('Предмет добавлен');
    },
    [handleDbError, notify]
  );

  const updateSubject = useCallback(
    async (subject: Subject) => {
      if (!IS_YANDEX_BACKEND) {
        notify('Управление предметами доступно на сервере Yandex Cloud', 'info');
        return;
      }
      const res = await ycPost<{ item: Subject }>('subject.update', { subject });
      if (!res.ok || !res.data?.item) return handleDbError(res.error);
      setData((prev) => ({
        ...prev,
        subjects: prev.subjects
          .map((s) => (s.id === subject.id ? res.data!.item : s))
          .sort((a, b) => a.name.localeCompare(b.name, 'ru')),
      }));
      notify('Предмет обновлён');
    },
    [handleDbError, notify]
  );

  const deleteSubject = useCallback(
    async (id: string) => {
      if (!IS_YANDEX_BACKEND) {
        notify('Управление предметами доступно на сервере Yandex Cloud', 'info');
        return;
      }
      const res = await ycPost('subject.delete', { id });
      if (!res.ok) return handleDbError(res.error);
      setData((prev) => ({ ...prev, subjects: prev.subjects.filter((s) => s.id !== id) }));
      notify('Предмет удалён', 'info');
    },
    [handleDbError, notify]
  );

  // =========================================================================
  // SCHEDULE
  // =========================================================================
  const syncPolytechSchedule = useCallback(async () => {
    if (!IS_YANDEX_BACKEND) {
      notify('Синхронизация с ИСПО доступна на сервере Yandex Cloud', 'info');
      return;
    }
    const res = await ycPost<{ ok: boolean; syncedLessons: number; teachers: number }>(
      'polytech.syncSchedule',
      {}
    );
    if (!res.ok) return handleDbError(res.error);
    await loadFromYandex({ silent: true });
    notify(
      `Загружено пар: ${res.data?.syncedLessons ?? 0}, преподавателей: ${res.data?.teachers ?? 0}`
    );
  }, [handleDbError, loadFromYandex, notify]);

  const addScheduleEntry = useCallback(
    async (entry: Omit<ScheduleEntry, 'id'>) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: ScheduleEntry }>('schedule.add', { entry });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, schedule: [...prev.schedule, res.data!.item] }));
        notify('Пара добавлена в расписание');
        return;
      }
      const { data: row, error } = await supabase
        .from('schedule_entries')
        .insert({
          group_id: data.groupId, subject_id: entry.subjectId, day_of_week: entry.dayOfWeek,
          pair_number: entry.pairNumber, lesson_type: entry.type, room: entry.room,
          building: entry.building, teacher: entry.teacher, parity: entry.parity,
          subgroup: entry.subgroup ?? null, note: entry.note ?? null,
        })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        schedule: [...prev.schedule, {
          id: row.id, dayOfWeek: row.day_of_week, pairNumber: row.pair_number, subjectId: row.subject_id,
          type: row.lesson_type, room: row.room, building: row.building, teacher: row.teacher,
          parity: row.parity, subgroup: row.subgroup, note: row.note ?? undefined,
        }],
      }));
      notify('Пара добавлена в расписание');
    },
    [data.groupId, handleDbError, notify]
  );

  const updateScheduleEntry = useCallback(
    async (entry: ScheduleEntry) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('schedule.update', { entry });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase
          .from('schedule_entries')
          .update({
            subject_id: entry.subjectId, day_of_week: entry.dayOfWeek, pair_number: entry.pairNumber,
            lesson_type: entry.type, room: entry.room, building: entry.building, teacher: entry.teacher,
            parity: entry.parity, subgroup: entry.subgroup ?? null, note: entry.note ?? null,
          })
          .eq('id', entry.id);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, schedule: prev.schedule.map((e) => (e.id === entry.id ? entry : e)) }));
      notify('Пара обновлена');
    },
    [handleDbError, notify]
  );

  const deleteScheduleEntry = useCallback(
    async (id: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('schedule.delete', { id });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('schedule_entries').delete().eq('id', id);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, schedule: prev.schedule.filter((e) => e.id !== id) }));
      notify('Пара удалена', 'info');
    },
    [handleDbError, notify]
  );

  const setParityReferenceDate = useCallback(
    async (mondayISO: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('group.updateMeta', { parityReferenceDate: mondayISO });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('groups').update({ parity_reference_date: mondayISO }).eq('id', data.groupId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, parityReferenceDate: mondayISO }));
      notify('Отсчёт чётности недель обновлён');
    },
    [data.groupId, handleDbError, notify]
  );

  // =========================================================================
  // ANNOUNCEMENTS
  // =========================================================================
  const addAnnouncement = useCallback(
    async (ann: Omit<Announcement, 'id' | 'createdAt' | 'authorName'>) => {
      if (!currentUser) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: Announcement }>('announcement.add', { announcement: ann });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, announcements: [res.data!.item, ...prev.announcements] }));
        notify('Объявление опубликовано');
        return;
      }
      const { data: row, error } = await supabase
        .from('announcements')
        .insert({
          group_id: data.groupId, title: ann.title, body: ann.body, kind: ann.kind,
          pinned: Boolean(ann.pinned), date_tag: ann.dateTag ?? null, author_name: currentUser.name, author_id: currentUser.id,
        })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        announcements: [{
          id: row.id, title: row.title, body: row.body, kind: row.kind, pinned: Boolean(row.pinned),
          dateTag: row.date_tag ?? undefined, authorName: row.author_name, createdAt: row.created_at,
        }, ...prev.announcements],
      }));
      notify('Объявление опубликовано');
    },
    [currentUser, data.groupId, handleDbError, notify]
  );

  const deleteAnnouncement = useCallback(
    async (id: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('announcement.delete', { id });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('announcements').delete().eq('id', id);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, announcements: prev.announcements.filter((a) => a.id !== id) }));
      notify('Объявление удалено', 'info');
    },
    [handleDbError, notify]
  );

  // =========================================================================
  // GRADES
  // =========================================================================
  const addGrade = useCallback(
    async (grade: Omit<GradeEntry, 'id'>) => {
      const payload = { ...grade, semesterId: grade.semesterId || viewedSemesterId };
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: GradeEntry }>('grade.add', { grade: payload });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, grades: [...prev.grades, res.data!.item] }));
        tgHaptic('light');
        notify(`Оценка «${grade.value}» выставлена`);
        return;
      }
      const { data: row, error } = await supabase
        .from('grades')
        .insert({
          group_id: data.groupId, student_id: grade.studentId, subject_id: grade.subjectId,
          value: grade.value, label: grade.label, grade_date: grade.date, weight: grade.weight ?? 1,
        })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        grades: [...prev.grades, {
          id: row.id, studentId: row.student_id, subjectId: row.subject_id, value: row.value,
          label: row.label, date: row.grade_date, weight: Number(row.weight ?? 1),
        }],
      }));
      notify(`Оценка «${grade.value}» выставлена`);
    },
    [data.groupId, handleDbError, notify, viewedSemesterId]
  );

  const updateGrade = useCallback(
    async (grade: GradeEntry) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: GradeEntry }>('grade.update', { grade });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({
          ...prev,
          grades: prev.grades.map((g) => (g.id === grade.id ? res.data!.item : g)),
        }));
        notify('Оценка обновлена');
        return;
      }
      const { error } = await supabase
        .from('grades')
        .update({
          student_id: grade.studentId,
          subject_id: grade.subjectId,
          value: grade.value,
          label: grade.label,
          grade_date: grade.date,
          weight: grade.weight ?? 1,
        })
        .eq('id', grade.id);
      if (error) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        grades: prev.grades.map((g) => (g.id === grade.id ? grade : g)),
      }));
      notify('Оценка обновлена');
    },
    [handleDbError, notify]
  );

  const deleteGrade = useCallback(
    async (id: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('grade.delete', { id });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('grades').delete().eq('id', id);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, grades: prev.grades.filter((g) => g.id !== id) }));
      notify('Оценка удалена', 'info');
    },
    [handleDbError, notify]
  );

  const syncGradesFromSheets = useCallback(async () => {
    if (!IS_YANDEX_BACKEND) {
      notify('Синхронизация с Google Таблицами доступна на сервере Yandex Cloud', 'info');
      return;
    }
    const res = await ycPost<{
      ok: boolean;
      upserted: number;
      removedDuplicates: number;
    }>('grades.syncSheets', {});
    if (!res.ok) return handleDbError(res.error);
    await loadFromYandex({ silent: true });
    const added = res.data?.upserted ?? 0;
    const cleaned = res.data?.removedDuplicates ?? 0;
    if (added === 0 && cleaned === 0) {
      notify('Все оценки уже актуальны', 'info');
    } else {
      notify(
        `Синхронизировано: обновлено ${added}` + (cleaned > 0 ? `, очищено дублей ${cleaned}` : '')
      );
    }
  }, [handleDbError, loadFromYandex, notify]);

  // =========================================================================
  // ATTENDANCE
  // =========================================================================
  const addAttendanceSession = useCallback(
    async (date: string, pairNumber: number, subjectId: string, topic?: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: AttendanceSession }>('attendance.addSession', {
          date,
          pairNumber,
          subjectId,
          topic,
          semesterId: viewedSemesterId,
        });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        const item = res.data.item;
        setData((prev) => ({ ...prev, attendanceSessions: [...prev.attendanceSessions, item] }));
        notify('Пара добавлена в посещаемость');
        return;
      }
      const { data: ses, error } = await supabase
        .from('attendance_sessions')
        .insert({ group_id: data.groupId, session_date: date, pair_number: pairNumber, subject_id: subjectId, topic: topic ?? null })
        .select('*')
        .single();
      if (error || !ses) return handleDbError(error);
      const defaultRows = data.students.map((s) => ({
        session_id: ses.id, student_id: s.id, group_id: data.groupId, status: 'P' as AttendanceStatus,
      }));
      if (defaultRows.length > 0) await supabase.from('attendance_records').upsert(defaultRows);
      setData((prev) => {
        const nextRecords = { ...prev.attendanceRecords };
        for (const s of prev.students) nextRecords[`${ses.id}::${s.id}`] = 'P';
        return {
          ...prev,
          attendanceSessions: [...prev.attendanceSessions, { id: ses.id, date: ses.session_date, pairNumber: ses.pair_number, subjectId: ses.subject_id, topic: ses.topic ?? undefined }],
          attendanceRecords: nextRecords,
        };
      });
      notify('Пара добавлена в посещаемость');
    },
    [data.groupId, data.students, handleDbError, notify, viewedSemesterId]
  );

  const cycleAttendanceStatus = useCallback(
    async (sessionId: string, studentId: string) => {
      const order: AttendanceStatus[] = ['P', 'N', 'B', 'Z', 'O'];
      const key = `${sessionId}::${studentId}`;
      const current = data.attendanceRecords[key] ?? 'P';
      const idx = order.indexOf(current);
      const next = order[(idx + 1) % order.length];
      setData((prev) => ({ ...prev, attendanceRecords: { ...prev.attendanceRecords, [key]: next } }));

      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('attendance.setStatus', { sessionId, studentId, status: next });
        if (!res.ok) {
          setData((prev) => ({ ...prev, attendanceRecords: { ...prev.attendanceRecords, [key]: current } }));
          handleDbError(res.error);
        }
        return;
      }
      const { error } = await supabase.from('attendance_records').upsert({
        session_id: sessionId, student_id: studentId, group_id: data.groupId, status: next,
      });
      if (error) {
        setData((prev) => ({ ...prev, attendanceRecords: { ...prev.attendanceRecords, [key]: current } }));
        handleDbError(error);
      }
    },
    [data.attendanceRecords, data.groupId, handleDbError]
  );

  const deleteAttendanceSession = useCallback(
    async (sessionId: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('attendance.deleteSession', { id: sessionId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('attendance_sessions').delete().eq('id', sessionId);
        if (error) return handleDbError(error);
      }
      setData((prev) => {
        const nextRecords = { ...prev.attendanceRecords };
        Object.keys(nextRecords).forEach((k) => { if (k.startsWith(`${sessionId}::`)) delete nextRecords[k]; });
        return { ...prev, attendanceSessions: prev.attendanceSessions.filter((s) => s.id !== sessionId), attendanceRecords: nextRecords };
      });
      notify('Занятие удалено из посещаемости', 'info');
    },
    [handleDbError, notify]
  );

  // =========================================================================
  // HOMEWORK
  // =========================================================================
  const addHomework = useCallback(
    async (item: Omit<HomeworkItem, 'id' | 'createdAt' | 'createdBy'>) => {
      if (!currentUser) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: HomeworkItem }>('homework.add', { item });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, homework: [res.data!.item, ...prev.homework] }));
        notify('Задание добавлено');
        return;
      }
      const { data: row, error } = await supabase
        .from('homework')
        .insert({
          group_id: data.groupId, subject_id: item.subjectId, title: item.title,
          description: item.description, due_date: item.dueDate, priority: item.priority,
          link: item.link ?? null, link_label: item.linkLabel ?? null,
          created_by_name: currentUser.name, created_by: currentUser.id,
        })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        homework: [{
          id: row.id, subjectId: row.subject_id, title: row.title, description: row.description ?? '',
          dueDate: row.due_date, priority: row.priority, link: row.link ?? undefined,
          linkLabel: row.link_label ?? undefined, createdBy: row.created_by_name, createdAt: String(row.created_at).slice(0, 10),
        }, ...prev.homework],
      }));
      notify('Задание добавлено');
    },
    [currentUser, data.groupId, handleDbError, notify]
  );

  const deleteHomework = useCallback(
    async (id: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('homework.delete', { id });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('homework').delete().eq('id', id);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, homework: prev.homework.filter((h) => h.id !== id) }));
      notify('Задание удалено', 'info');
    },
    [handleDbError, notify]
  );

  const toggleHomeworkDone = useCallback(
    async (homeworkId: string) => {
      if (!currentUser) return;
      const isDone = data.homeworkDoneIds.includes(homeworkId);
      setData((prev) => ({
        ...prev,
        homeworkDoneIds: isDone
          ? prev.homeworkDoneIds.filter((id) => id !== homeworkId)
          : [...prev.homeworkDoneIds, homeworkId],
      }));
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('homework.toggleDone', { homeworkId });
        if (!res.ok) handleDbError(res.error);
        return;
      }
      const { error } = isDone
        ? await supabase.from('homework_completions').delete().eq('homework_id', homeworkId).eq('user_id', currentUser.id)
        : await supabase.from('homework_completions').insert({ homework_id: homeworkId, user_id: currentUser.id });
      if (error) handleDbError(error);
    },
    [currentUser, data.homeworkDoneIds, handleDbError]
  );

  // =========================================================================
  // LAB QUEUE
  // =========================================================================
  const addLabTopic = useCallback(
    async (subjectId: string, title: string, dueNote?: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: LabQueueTopic }>('queue.addTopic', { subjectId, title, dueNote });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, labTopics: [...prev.labTopics, res.data!.item] }));
        notify('Очередь на лабораторную создана');
        return;
      }
      const { data: row, error } = await supabase
        .from('lab_topics')
        .insert({ group_id: data.groupId, subject_id: subjectId, title: title.trim(), due_note: dueNote ?? null })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        labTopics: [...prev.labTopics, { id: row.id, subjectId: row.subject_id, title: row.title, dueNote: row.due_note ?? undefined }],
      }));
      notify('Очередь на лабораторную создана');
    },
    [data.groupId, handleDbError, notify]
  );

  const deleteLabTopic = useCallback(
    async (topicId: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('queue.deleteTopic', { topicId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('lab_topics').delete().eq('id', topicId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({
        ...prev,
        labTopics: prev.labTopics.filter((t) => t.id !== topicId),
        labQueue: prev.labQueue.filter((e) => e.topicId !== topicId),
      }));
      notify('Очередь удалена', 'info');
    },
    [handleDbError, notify]
  );

  const joinLabQueue = useCallback(
    async (topicId: string, comment?: string) => {
      if (!currentUser) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: LabQueueEntry }>('queue.join', { topicId, comment });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, labQueue: [...prev.labQueue, res.data!.item] }));
        notify('Вы записались в очередь');
        return;
      }
      const already = data.labQueue.some((e) => e.topicId === topicId && e.studentId === currentUser.id && e.status !== 'done');
      if (already) {
        notify('Вы уже стоите в этой очереди', 'info');
        return;
      }
      const { data: row, error } = await supabase
        .from('lab_queue_entries')
        .insert({ group_id: data.groupId, topic_id: topicId, student_id: currentUser.id, student_name: currentUser.name, status: 'waiting', comment: comment?.trim() || null })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        labQueue: [...prev.labQueue, {
          id: row.id, topicId: row.topic_id, studentId: row.student_id, studentName: row.student_name,
          joinedAt: row.joined_at, status: row.status, comment: row.comment ?? undefined,
        }],
      }));
      notify('Вы записались в очередь');
    },
    [currentUser, data.groupId, data.labQueue, handleDbError, notify]
  );

  const leaveLabQueue = useCallback(
    async (entryId: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('queue.leave', { entryId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('lab_queue_entries').delete().eq('id', entryId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, labQueue: prev.labQueue.filter((e) => e.id !== entryId) }));
      notify('Запись из очереди удалена', 'info');
    },
    [handleDbError, notify]
  );

  const callNextInQueue = useCallback(
    async (topicId: string) => {
      const list = data.labQueue.filter((e) => e.topicId === topicId);
      const current = list.find((e) => e.status === 'current');
      const nextWaiting = list.find((e) => e.status === 'waiting');
      if (!current && !nextWaiting) return;

      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('queue.callNext', { topicId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        if (current) await supabase.from('lab_queue_entries').update({ status: 'done' }).eq('id', current.id);
        if (nextWaiting) await supabase.from('lab_queue_entries').update({ status: 'current' }).eq('id', nextWaiting.id);
      }

      setData((prev) => ({
        ...prev,
        labQueue: prev.labQueue.map((e) => {
          if (current && e.id === current.id) return { ...e, status: 'done' };
          if (nextWaiting && e.id === nextWaiting.id) return { ...e, status: 'current' };
          return e;
        }),
      }));
      notify('Вызван следующий студент');
    },
    [data.labQueue, handleDbError, notify]
  );

  const markQueueEntryDone = useCallback(
    async (entryId: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('queue.markDone', { entryId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('lab_queue_entries').update({ status: 'done' }).eq('id', entryId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, labQueue: prev.labQueue.map((e) => (e.id === entryId ? { ...e, status: 'done' } : e)) }));
      notify('Отмечено как сдано');
    },
    [handleDbError, notify]
  );

  // =========================================================================
  // MATERIALS
  // =========================================================================
  const addMaterial = useCallback(
    async (item: Omit<MaterialItem, 'id' | 'addedAt' | 'addedBy' | 'addedById'>) => {
      if (!currentUser) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: MaterialItem }>('material.add', { item });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, materials: [res.data!.item, ...prev.materials] }));
        notify('Материал добавлен в базу');
        return;
      }
      const { data: row, error } = await supabase
        .from('materials')
        .insert({
          group_id: data.groupId, subject_id: item.subjectId, title: item.title, category: item.category,
          description: item.description, url: item.url, format_label: item.formatLabel,
          added_by_name: currentUser.name, added_by: currentUser.id,
        })
        .select('*')
        .single();
      if (error || !row) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        materials: [{
          id: row.id, subjectId: row.subject_id, title: row.title, category: row.category,
          description: row.description ?? '', url: row.url, formatLabel: row.format_label,
          addedBy: row.added_by_name, addedById: row.added_by ?? undefined, addedAt: String(row.created_at).slice(0, 10),
        }, ...prev.materials],
      }));
      notify('Материал добавлен в базу');
    },
    [currentUser, data.groupId, handleDbError, notify]
  );

  const deleteMaterial = useCallback(
    async (id: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('material.delete', { id });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('materials').delete().eq('id', id);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, materials: prev.materials.filter((m) => m.id !== id) }));
      notify('Материал удалён', 'info');
    },
    [handleDbError, notify]
  );

  // =========================================================================
  // POLLS
  // =========================================================================
  const createPoll = useCallback(
    async (
      question: string,
      options: string[],
      description?: string,
      opts?: { allowMultiple?: boolean; anonymous?: boolean }
    ) => {
      if (!currentUser) return;
      const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
      if (question.trim().length < 3 || cleanOpts.length < 2) return;

      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: PollItem }>('poll.create', {
          question,
          options: cleanOpts,
          description,
          allowMultiple: Boolean(opts?.allowMultiple),
          anonymous: Boolean(opts?.anonymous),
        });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, polls: [res.data!.item, ...prev.polls] }));
        notify('Опрос создан');
        return;
      }
      const { data: pollRow, error } = await supabase
        .from('polls')
        .insert({ group_id: data.groupId, question: question.trim(), description: description?.trim() || null, created_by_name: currentUser.name, created_by: currentUser.id })
        .select('*')
        .single();
      if (error || !pollRow) return handleDbError(error);
      const { data: optRows, error: optErr } = await supabase
        .from('poll_options')
        .insert(cleanOpts.map((text) => ({ poll_id: pollRow.id, text })))
        .select('id, text');
      if (optErr) return handleDbError(optErr);
      setData((prev) => ({
        ...prev,
        polls: [{
          id: pollRow.id, question: pollRow.question, description: pollRow.description ?? undefined,
          createdAt: String(pollRow.created_at).slice(0, 10), createdBy: pollRow.created_by_name,
          createdById: pollRow.created_by ?? undefined, closed: false,
          options: (optRows ?? []).map((o) => ({ id: o.id, text: o.text, voterIds: [] })),
        }, ...prev.polls],
      }));
      notify('Опрос создан');
    },
    [currentUser, data.groupId, handleDbError, notify]
  );

  const votePoll = useCallback(
    async (pollId: string, optionId: string) => {
      if (!currentUser) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: PollItem }>('poll.vote', { pollId, optionId });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, polls: prev.polls.map((p) => (p.id === pollId ? res.data!.item : p)) }));
        notify('Голос учтён');
        return;
      }
      const { error } = await supabase.from('poll_votes').upsert({ poll_id: pollId, option_id: optionId, user_id: currentUser.id });
      if (error) return handleDbError(error);
      setData((prev) => ({
        ...prev,
        polls: prev.polls.map((poll) => {
          if (poll.id !== pollId || poll.closed) return poll;
          return {
            ...poll,
            options: poll.options.map((opt) => {
              const filtered = opt.voterIds.filter((id) => id !== currentUser.id);
              return opt.id === optionId ? { ...opt, voterIds: [...filtered, currentUser.id] } : { ...opt, voterIds: filtered };
            }),
          };
        }),
      }));
      notify('Голос учтён');
    },
    [currentUser, handleDbError, notify]
  );

  const togglePollClosed = useCallback(
    async (pollId: string) => {
      const target = data.polls.find((p) => p.id === pollId);
      if (!target) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost<{ item: PollItem }>('poll.toggleClosed', { pollId });
        if (!res.ok || !res.data?.item) return handleDbError(res.error);
        setData((prev) => ({ ...prev, polls: prev.polls.map((p) => (p.id === pollId ? res.data!.item : p)) }));
        notify('Статус опроса обновлён', 'info');
        return;
      }
      const nextClosed = !target.closed;
      const { error } = await supabase.from('polls').update({ closed: nextClosed }).eq('id', pollId);
      if (error) return handleDbError(error);
      setData((prev) => ({ ...prev, polls: prev.polls.map((p) => (p.id === pollId ? { ...p, closed: nextClosed } : p)) }));
      notify('Статус опроса обновлён', 'info');
    },
    [data.polls, handleDbError, notify]
  );

  const deletePoll = useCallback(
    async (pollId: string) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('poll.delete', { pollId });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('polls').delete().eq('id', pollId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, polls: prev.polls.filter((p) => p.id !== pollId) }));
      notify('Опрос удалён', 'info');
    },
    [handleDbError, notify]
  );

  // =========================================================================
  // SETTINGS
  // =========================================================================
  const updateSemesterLabel = useCallback(
    async (semesterLabel: string) => {
      const clean = semesterLabel.trim();
      if (!clean) return;
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('group.updateMeta', { semesterLabel: clean });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('groups').update({ semester_label: clean }).eq('id', data.groupId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, semesterLabel: clean }));
      notify('Название семестра сохранено');
    },
    [data.groupId, handleDbError, notify]
  );

  const updateTelegramConfig = useCallback(
    async (telegramConfig: GroupDataStore['telegramConfig']) => {
      if (IS_YANDEX_BACKEND) {
        const res = await ycPost('group.updateMeta', { telegramConfig });
        if (!res.ok) return handleDbError(res.error);
      } else {
        const { error } = await supabase.from('groups').update({ telegram_config: telegramConfig }).eq('id', data.groupId);
        if (error) return handleDbError(error);
      }
      setData((prev) => ({ ...prev, telegramConfig }));
      notify('Настройки Telegram сохранены');
    },
    [data.groupId, handleDbError, notify]
  );

  const sendTelegramTest = useCallback(
    async (chatId?: string): Promise<AuthResult> => {
      if (!IS_YANDEX_BACKEND) {
        return { ok: false, error: 'Отправка в Telegram поддерживается на сервере Yandex Cloud.' };
      }
      const res = await ycPost<{ ok: boolean }>('telegram.test', { chatId });
      if (!res.ok) {
        notify(res.error || 'Не удалось отправить тест в Telegram', 'error');
        return { ok: false, error: res.error };
      }
      notify('Тестовое сообщение отправлено в Telegram');
      return { ok: true };
    },
    [notify]
  );

  const exportData = useCallback(() => {
    exportStoreAsJson(data);
    notify('Резервная копия JSON скачана');
  }, [data, notify]);

  const value: AppContextValue = {
    route, navigate, theme, toggleTheme, authLoading, dataLoading, isOfflineFallback,
    currentUser, groups, data, currentParity, isAdmin, canManage, toasts, dismissToast,
    notify, refreshData, canInstallPwa: Boolean(deferredPrompt), isPwaInstalled, promptInstallPwa,
    login, loginWithTelegram, register, verifyEmail, resendVerificationCode,
    requestPasswordReset, confirmPasswordReset, logout, updateProfileName, updateProfileSubgroup,
    linkTelegram, unlinkTelegram,
    viewedSemesterId, setViewedSemesterId, semesters, activeSemesterId, createSemester, setActiveSemester,
    addExam, updateExam, deleteExam, setExamStatus,
    addDebt, toggleDebtDone, deleteDebt,
    addCourseTopic, claimCourseTopic, releaseCourseTopic, deleteCourseTopic,
    updateMemberRole, updateMemberName, deleteMember, addGroup,
    addSubject, updateSubject, deleteSubject,
    syncPolytechSchedule,
    addScheduleEntry, updateScheduleEntry, deleteScheduleEntry, setParityReferenceDate,
    addAnnouncement, deleteAnnouncement, syncGradesFromSheets, addGrade, updateGrade, deleteGrade,
    addAttendanceSession, cycleAttendanceStatus, deleteAttendanceSession,
    addHomework, deleteHomework, toggleHomeworkDone,
    addLabTopic, deleteLabTopic, joinLabQueue, leaveLabQueue, callNextInQueue, markQueueEntryDone,
    addMaterial, deleteMaterial, createPoll, votePoll, togglePollClosed, deletePoll,
    updateSemesterLabel, updateTelegramConfig, sendTelegramTest, sendTelegramDigest,
    enablePushNotifications, disablePushNotifications, sendTestPush, exportData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
