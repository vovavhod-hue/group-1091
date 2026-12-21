import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AVAILABLE_GROUPS, AVATAR_PALETTE, DEFAULT_GROUP_ID } from '../config/groups';
import { getWeekParity, simpleLocalHash, uid } from '../lib/utils';
import {
  exportStoreAsJson,
  loadGroupData,
  loadSessionUserId,
  loadThemePreference,
  loadUsers,
  resetGroupData,
  saveGroupData,
  saveSessionUserId,
  saveThemePreference,
  saveUsers,
} from '../services/storage';
import {
  Announcement,
  AttendanceStatus,
  GradeEntry,
  GroupDataStore,
  HomeworkItem,
  LabQueueEntry,
  MaterialItem,
  PollItem,
  RouteId,
  ScheduleEntry,
  StudentRecord,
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
  'queue',
  'materials',
  'useful',
  'settings',
];

function parseHashRoute(): RouteId {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0] as RouteId;
  return VALID_ROUTES.includes(raw) ? raw : 'dashboard';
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

interface AppContextValue {
  route: RouteId;
  navigate: (route: RouteId) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  currentUser: UserProfile | null;
  users: UserProfile[];
  data: GroupDataStore;
  currentParity: WeekParity;
  isStarosta: boolean;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (text: string, type?: ToastMessage['type']) => void;
  // PWA
  canInstallPwa: boolean;
  isPwaInstalled: boolean;
  promptInstallPwa: () => Promise<void>;
  // Auth
  login: (email: string, password: string) => { ok: boolean; error?: string };
  loginAsDemo: (role: UserRole) => void;
  register: (input: RegisterInput) => { ok: boolean; error?: string };
  logout: () => void;
  switchDemoRole: (role: UserRole) => void;
  updateProfileName: (name: string) => void;
  // Schedule
  addScheduleEntry: (entry: Omit<ScheduleEntry, 'id'>) => void;
  updateScheduleEntry: (entry: ScheduleEntry) => void;
  deleteScheduleEntry: (id: string) => void;
  setParityReferenceDate: (mondayISO: string) => void;
  // Announcements
  addAnnouncement: (ann: Omit<Announcement, 'id' | 'createdAt' | 'authorName'>) => void;
  deleteAnnouncement: (id: string) => void;
  // Grades
  addGrade: (grade: Omit<GradeEntry, 'id'>) => void;
  deleteGrade: (id: string) => void;
  // Students
  addStudent: (fullName: string, subgroup: 1 | 2) => void;
  // Attendance
  addAttendanceSession: (date: string, pairNumber: number, subjectId: string, topic?: string) => void;
  cycleAttendanceStatus: (sessionId: string, studentId: string) => void;
  setAttendanceStatus: (sessionId: string, studentId: string, status: AttendanceStatus) => void;
  deleteAttendanceSession: (sessionId: string) => void;
  // Homework
  addHomework: (item: Omit<HomeworkItem, 'id' | 'createdAt' | 'createdBy'>) => void;
  deleteHomework: (id: string) => void;
  toggleHomeworkDone: (homeworkId: string) => void;
  // Lab queue
  addLabTopic: (subjectId: string, title: string, dueNote?: string) => void;
  joinLabQueue: (topicId: string, comment?: string) => void;
  leaveLabQueue: (entryId: string) => void;
  callNextInQueue: (topicId: string) => void;
  markQueueEntryDone: (entryId: string) => void;
  // Materials
  addMaterial: (item: Omit<MaterialItem, 'id' | 'addedAt' | 'addedBy'>) => void;
  deleteMaterial: (id: string) => void;
  // Polls
  createPoll: (question: string, options: string[], description?: string) => void;
  votePoll: (pollId: string, optionId: string) => void;
  togglePollClosed: (pollId: string) => void;
  deletePoll: (pollId: string) => void;
  // Settings / Backup
  updateSemesterLabel: (label: string) => void;
  updateTelegramConfig: (cfg: GroupDataStore['telegramConfig']) => void;
  exportData: () => void;
  importDataJson: (raw: string) => { ok: boolean; error?: string };
  resetDemo: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<RouteId>(() => parseHashRoute());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [users, setUsers] = useState<UserProfile[]>(() => loadUsers());
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => loadSessionUserId());
  const [data, setData] = useState<GroupDataStore>(() => loadGroupData(DEFAULT_GROUP_ID));
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState(false);

  const currentUser = useMemo(
    () => users.find((u) => u.id === sessionUserId) ?? null,
    [users, sessionUserId]
  );

  const currentParity = useMemo(
    () => getWeekParity(new Date(), data.parityReferenceDate),
    [data.parityReferenceDate]
  );

  const isStarosta = currentUser?.role === 'starosta';

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveThemePreference(theme);
  }, [theme]);

  // Persist users
  useEffect(() => {
    saveUsers(users);
  }, [users]);

  // Persist data
  useEffect(() => {
    saveGroupData(data);
  }, [data]);

  // Hash routing sync
  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // PWA install prompt listener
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
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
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
    if (res.outcome === 'accepted') {
      notify('Приложение установлено на устройство!');
    }
    setDeferredPrompt(null);
  }, [deferredPrompt, notify]);

  // Helper to update group data cleanly
  const updateData = useCallback((updater: (prev: GroupDataStore) => GroupDataStore) => {
    setData((prev) => updater(prev));
  }, []);

  // Auth actions
  const login = useCallback(
    (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();
      const found = users.find((u) => u.email.toLowerCase() === normalized);
      if (!found) {
        return { ok: false, error: 'Аккаунт с такой почтой не найден. Зарегистрируйтесь или войдите в демо-режим.' };
      }
      if (found.passwordHash && found.passwordHash !== simpleLocalHash(password)) {
        return { ok: false, error: 'Неверный пароль. Для демо-аккаунтов пароль: demo1091' };
      }
      setSessionUserId(found.id);
      saveSessionUserId(found.id);
      setData(loadGroupData(found.groupId));
      notify(`С возвращением, ${found.name}!`);
      return { ok: true };
    },
    [users, notify]
  );

  const loginAsDemo = useCallback(
    (role: UserRole) => {
      const targetId = role === 'starosta' ? 'user_starosta_demo' : 'user_student_demo';
      let target = users.find((u) => u.id === targetId);
      if (!target) {
        target = users.find((u) => u.role === role) ?? users[0];
      }
      if (!target) return;
      setSessionUserId(target.id);
      saveSessionUserId(target.id);
      setData(loadGroupData(target.groupId));
      notify(
        role === 'starosta'
          ? 'Вход выполнен: режим старосты (полное редактирование)'
          : 'Вход выполнен: режим студента'
      );
    },
    [users, notify]
  );

  const register = useCallback(
    ({ name, email, password, groupId }: RegisterInput) => {
      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (cleanName.length < 2) {
        return { ok: false, error: 'Введите имя (минимум 2 символа).' };
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Введите корректную электронную почту.' };
      }
      if (password.length < 4) {
        return { ok: false, error: 'Пароль должен содержать минимум 4 символа.' };
      }
      if (!AVAILABLE_GROUPS.some((g) => g.id === groupId)) {
        return { ok: false, error: 'Выберите группу из списка.' };
      }
      if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
        return { ok: false, error: 'Эта почта уже зарегистрирована.' };
      }

      const newStudentId = uid('stu');
      const newUser: UserProfile = {
        id: uid('user'),
        name: cleanName,
        email: cleanEmail,
        groupId,
        role: 'student',
        studentId: newStudentId,
        passwordHash: simpleLocalHash(password),
        avatarColor: AVATAR_PALETTE[users.length % AVATAR_PALETTE.length],
        createdAt: new Date().toISOString(),
      };

      const nameParts = cleanName.split(/\s+/);
      const shortName =
        nameParts.length >= 2 ? `${nameParts[0]} ${nameParts[1][0]}.` : cleanName;

      setUsers((prev) => [...prev, newUser]);
      setData((prev) => {
        const nextStore = prev.groupId === groupId ? prev : loadGroupData(groupId);
        const newStudent: StudentRecord = {
          id: newStudentId,
          fullName: cleanName,
          shortName,
          email: cleanEmail,
          role: 'student',
          subgroup: 1,
        };
        return {
          ...nextStore,
          students: [...nextStore.students, newStudent],
        };
      });
      setSessionUserId(newUser.id);
      saveSessionUserId(newUser.id);
      notify(`Добро пожаловать в группу ${groupId}, ${cleanName}!`);
      return { ok: true };
    },
    [users, notify]
  );

  const logout = useCallback(() => {
    setSessionUserId(null);
    saveSessionUserId(null);
    notify('Вы вышли из аккаунта', 'info');
  }, [notify]);

  const switchDemoRole = useCallback(
    (role: UserRole) => {
      if (!currentUser) return;
      setUsers((prev) => prev.map((u) => (u.id === currentUser.id ? { ...u, role } : u)));
      notify(
        role === 'starosta'
          ? 'Локальная роль переключена: Староста'
          : 'Локальная роль переключена: Студент',
        'info'
      );
    },
    [currentUser, notify]
  );

  const updateProfileName = useCallback(
    (name: string) => {
      const trimmed = name.trim();
      if (!currentUser || trimmed.length < 2) return;
      setUsers((prev) =>
        prev.map((u) => (u.id === currentUser.id ? { ...u, name: trimmed } : u))
      );
      if (currentUser.studentId) {
        const parts = trimmed.split(/\s+/);
        const shortName = parts.length >= 2 ? `${parts[0]} ${parts[1][0]}.` : trimmed;
        updateData((prev) => ({
          ...prev,
          students: prev.students.map((s) =>
            s.id === currentUser.studentId ? { ...s, fullName: trimmed, shortName } : s
          ),
        }));
      }
      notify('Имя обновлено');
    },
    [currentUser, notify, updateData]
  );

  // Schedule
  const addScheduleEntry = useCallback(
    (entry: Omit<ScheduleEntry, 'id'>) => {
      updateData((prev) => ({
        ...prev,
        schedule: [...prev.schedule, { ...entry, id: uid('sch') }],
      }));
      notify('Пара добавлена в расписание');
    },
    [updateData, notify]
  );

  const updateScheduleEntry = useCallback(
    (entry: ScheduleEntry) => {
      updateData((prev) => ({
        ...prev,
        schedule: prev.schedule.map((e) => (e.id === entry.id ? entry : e)),
      }));
      notify('Пара обновлена');
    },
    [updateData, notify]
  );

  const deleteScheduleEntry = useCallback(
    (id: string) => {
      updateData((prev) => ({
        ...prev,
        schedule: prev.schedule.filter((e) => e.id !== id),
      }));
      notify('Пара удалена', 'info');
    },
    [updateData, notify]
  );

  const setParityReferenceDate = useCallback(
    (mondayISO: string) => {
      updateData((prev) => ({ ...prev, parityReferenceDate: mondayISO }));
      notify('Отсчёт чётности недель обновлён');
    },
    [updateData, notify]
  );

  // Announcements
  const addAnnouncement = useCallback(
    (ann: Omit<Announcement, 'id' | 'createdAt' | 'authorName'>) => {
      updateData((prev) => ({
        ...prev,
        announcements: [
          {
            ...ann,
            id: uid('ann'),
            authorName: currentUser?.name ?? 'Староста',
            createdAt: new Date().toISOString(),
          },
          ...prev.announcements,
        ],
      }));
      notify('Объявление опубликовано');
    },
    [updateData, currentUser, notify]
  );

  const deleteAnnouncement = useCallback(
    (id: string) => {
      updateData((prev) => ({
        ...prev,
        announcements: prev.announcements.filter((a) => a.id !== id),
      }));
      notify('Объявление удалено', 'info');
    },
    [updateData, notify]
  );

  // Grades
  const addGrade = useCallback(
    (grade: Omit<GradeEntry, 'id'>) => {
      updateData((prev) => ({
        ...prev,
        grades: [...prev.grades, { ...grade, id: uid('gr') }],
      }));
      notify(`Оценка «${grade.value}» выставлена`);
    },
    [updateData, notify]
  );

  const deleteGrade = useCallback(
    (id: string) => {
      updateData((prev) => ({
        ...prev,
        grades: prev.grades.filter((g) => g.id !== id),
      }));
      notify('Оценка удалена', 'info');
    },
    [updateData, notify]
  );

  // Students
  const addStudent = useCallback(
    (fullName: string, subgroup: 1 | 2) => {
      const trimmed = fullName.trim();
      if (trimmed.length < 2) return;
      const parts = trimmed.split(/\s+/);
      const shortName = parts.length >= 2 ? `${parts[0]} ${parts[1][0]}.` : trimmed;
      updateData((prev) => ({
        ...prev,
        students: [
          ...prev.students,
          { id: uid('stu'), fullName: trimmed, shortName, role: 'student', subgroup },
        ],
      }));
      notify('Студент добавлен в журнал');
    },
    [updateData, notify]
  );

  // Attendance
  const addAttendanceSession = useCallback(
    (date: string, pairNumber: number, subjectId: string, topic?: string) => {
      const newId = uid('att');
      updateData((prev) => {
        const nextRecords = { ...prev.attendanceRecords };
        for (const s of prev.students) {
          nextRecords[`${newId}::${s.id}`] = 'P';
        }
        return {
          ...prev,
          attendanceSessions: [
            ...prev.attendanceSessions,
            { id: newId, date, pairNumber, subjectId, topic },
          ],
          attendanceRecords: nextRecords,
        };
      });
      notify('Пара добавлена в посещаемость (все отмечены «П»)');
    },
    [updateData, notify]
  );

  const cycleAttendanceStatus = useCallback(
    (sessionId: string, studentId: string) => {
      const order: AttendanceStatus[] = ['P', 'N', 'U', 'O'];
      const key = `${sessionId}::${studentId}`;
      updateData((prev) => {
        const current = prev.attendanceRecords[key] ?? 'P';
        const next = order[(order.indexOf(current) + 1) % order.length];
        return {
          ...prev,
          attendanceRecords: { ...prev.attendanceRecords, [key]: next },
        };
      });
    },
    [updateData]
  );

  const setAttendanceStatus = useCallback(
    (sessionId: string, studentId: string, status: AttendanceStatus) => {
      const key = `${sessionId}::${studentId}`;
      updateData((prev) => ({
        ...prev,
        attendanceRecords: { ...prev.attendanceRecords, [key]: status },
      }));
    },
    [updateData]
  );

  const deleteAttendanceSession = useCallback(
    (sessionId: string) => {
      updateData((prev) => {
        const nextRecords = { ...prev.attendanceRecords };
        Object.keys(nextRecords).forEach((k) => {
          if (k.startsWith(`${sessionId}::`)) delete nextRecords[k];
        });
        return {
          ...prev,
          attendanceSessions: prev.attendanceSessions.filter((s) => s.id !== sessionId),
          attendanceRecords: nextRecords,
        };
      });
      notify('Занятие удалено из посещаемости', 'info');
    },
    [updateData, notify]
  );

  // Homework
  const addHomework = useCallback(
    (item: Omit<HomeworkItem, 'id' | 'createdAt' | 'createdBy'>) => {
      updateData((prev) => ({
        ...prev,
        homework: [
          {
            ...item,
            id: uid('hw'),
            createdBy: currentUser?.name ?? 'Староста',
            createdAt: new Date().toISOString().slice(0, 10),
          },
          ...prev.homework,
        ],
      }));
      notify('Задание добавлено');
    },
    [updateData, currentUser, notify]
  );

  const deleteHomework = useCallback(
    (id: string) => {
      updateData((prev) => ({
        ...prev,
        homework: prev.homework.filter((h) => h.id !== id),
      }));
      notify('Задание удалено', 'info');
    },
    [updateData, notify]
  );

  const toggleHomeworkDone = useCallback(
    (homeworkId: string) => {
      if (!currentUser) return;
      updateData((prev) => {
        const existing = prev.homeworkDoneByUser[currentUser.id] ?? [];
        const has = existing.includes(homeworkId);
        const next = has ? existing.filter((id) => id !== homeworkId) : [...existing, homeworkId];
        return {
          ...prev,
          homeworkDoneByUser: {
            ...prev.homeworkDoneByUser,
            [currentUser.id]: next,
          },
        };
      });
    },
    [updateData, currentUser]
  );

  // Lab Queue
  const addLabTopic = useCallback(
    (subjectId: string, title: string, dueNote?: string) => {
      updateData((prev) => ({
        ...prev,
        labTopics: [...prev.labTopics, { id: uid('topic'), subjectId, title: title.trim(), dueNote }],
      }));
      notify('Очередь на лабораторную создана');
    },
    [updateData, notify]
  );

  const joinLabQueue = useCallback(
    (topicId: string, comment?: string) => {
      if (!currentUser) return;
      const myStudentId = currentUser.studentId ?? currentUser.id;
      const already = data.labQueue.some(
        (e) => e.topicId === topicId && e.studentId === myStudentId && e.status !== 'done'
      );
      if (already) {
        notify('Вы уже стоите в этой очереди', 'info');
        return;
      }
      const entry: LabQueueEntry = {
        id: uid('lq'),
        topicId,
        studentId: myStudentId,
        studentName: currentUser.name,
        joinedAt: new Date().toISOString(),
        status: 'waiting',
        comment: comment?.trim() || undefined,
      };
      updateData((prev) => ({ ...prev, labQueue: [...prev.labQueue, entry] }));
      notify('Вы записались в очередь');
    },
    [currentUser, data.labQueue, updateData, notify]
  );

  const leaveLabQueue = useCallback(
    (entryId: string) => {
      updateData((prev) => ({
        ...prev,
        labQueue: prev.labQueue.filter((e) => e.id !== entryId),
      }));
      notify('Запись из очереди удалена', 'info');
    },
    [updateData, notify]
  );

  const callNextInQueue = useCallback(
    (topicId: string) => {
      updateData((prev) => {
        const list = prev.labQueue.filter((e) => e.topicId === topicId);
        const current = list.find((e) => e.status === 'current');
        const nextWaiting = list.find((e) => e.status === 'waiting');
        if (!current && !nextWaiting) return prev;
        return {
          ...prev,
          labQueue: prev.labQueue.map((e) => {
            if (current && e.id === current.id) return { ...e, status: 'done' };
            if (nextWaiting && e.id === nextWaiting.id) return { ...e, status: 'current' };
            return e;
          }),
        };
      });
      notify('Вызван следующий студент в очереди');
    },
    [updateData, notify]
  );

  const markQueueEntryDone = useCallback(
    (entryId: string) => {
      updateData((prev) => ({
        ...prev,
        labQueue: prev.labQueue.map((e) => (e.id === entryId ? { ...e, status: 'done' } : e)),
      }));
      notify('Отмечено как сдано');
    },
    [updateData, notify]
  );

  // Materials
  const addMaterial = useCallback(
    (item: Omit<MaterialItem, 'id' | 'addedAt' | 'addedBy'>) => {
      updateData((prev) => ({
        ...prev,
        materials: [
          {
            ...item,
            id: uid('mat'),
            addedBy: currentUser?.name ?? 'Студент',
            addedAt: new Date().toISOString().slice(0, 10),
          },
          ...prev.materials,
        ],
      }));
      notify('Материал добавлен в базу');
    },
    [updateData, currentUser, notify]
  );

  const deleteMaterial = useCallback(
    (id: string) => {
      updateData((prev) => ({
        ...prev,
        materials: prev.materials.filter((m) => m.id !== id),
      }));
      notify('Материал удалён', 'info');
    },
    [updateData, notify]
  );

  // Polls
  const createPoll = useCallback(
    (question: string, options: string[], description?: string) => {
      const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
      if (question.trim().length < 3 || cleanOpts.length < 2) return;
      const poll: PollItem = {
        id: uid('poll'),
        question: question.trim(),
        description: description?.trim() || undefined,
        createdAt: new Date().toISOString().slice(0, 10),
        createdBy: currentUser?.name ?? 'Студент',
        options: cleanOpts.map((text) => ({ id: uid('opt'), text, voterIds: [] })),
      };
      updateData((prev) => ({ ...prev, polls: [poll, ...prev.polls] }));
      notify('Опрос создан');
    },
    [updateData, currentUser, notify]
  );

  const votePoll = useCallback(
    (pollId: string, optionId: string) => {
      if (!currentUser) return;
      const voterId = currentUser.id;
      updateData((prev) => ({
        ...prev,
        polls: prev.polls.map((poll) => {
          if (poll.id !== pollId || poll.closed) return poll;
          return {
            ...poll,
            options: poll.options.map((opt) => {
              const filtered = opt.voterIds.filter((id) => id !== voterId);
              if (opt.id === optionId) {
                return { ...opt, voterIds: [...filtered, voterId] };
              }
              return { ...opt, voterIds: filtered };
            }),
          };
        }),
      }));
      notify('Голос учтён');
    },
    [updateData, currentUser, notify]
  );

  const togglePollClosed = useCallback(
    (pollId: string) => {
      updateData((prev) => ({
        ...prev,
        polls: prev.polls.map((p) => (p.id === pollId ? { ...p, closed: !p.closed } : p)),
      }));
      notify('Статус опроса обновлён', 'info');
    },
    [updateData, notify]
  );

  const deletePoll = useCallback(
    (pollId: string) => {
      updateData((prev) => ({
        ...prev,
        polls: prev.polls.filter((p) => p.id !== pollId),
      }));
      notify('Опрос удалён', 'info');
    },
    [updateData, notify]
  );

  // Settings / backup
  const updateSemesterLabel = useCallback(
    (semesterLabel: string) => {
      updateData((prev) => ({ ...prev, semesterLabel: semesterLabel.trim() || prev.semesterLabel }));
      notify('Название семестра сохранено');
    },
    [updateData, notify]
  );

  const updateTelegramConfig = useCallback(
    (telegramConfig: GroupDataStore['telegramConfig']) => {
      updateData((prev) => ({ ...prev, telegramConfig }));
      notify('Настройки Telegram сохранены локально');
    },
    [updateData, notify]
  );

  const exportData = useCallback(() => {
    exportStoreAsJson(data);
    notify('Резервная копия JSON скачана');
  }, [data, notify]);

  const importDataJson = useCallback(
    (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as GroupDataStore;
        if (!parsed || !Array.isArray(parsed.subjects) || !Array.isArray(parsed.schedule)) {
          return { ok: false, error: 'Неверный формат файла резервной копии.' };
        }
        setData({ ...parsed, isDemoData: false });
        notify('Данные успешно импортированы');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Не удалось прочитать JSON-файл.' };
      }
    },
    [notify]
  );

  const resetDemo = useCallback(() => {
    const fresh = resetGroupData(data.groupId);
    setData(fresh);
    notify('Демо-данные восстановлены', 'info');
  }, [data.groupId, notify]);

  const value: AppContextValue = {
    route,
    navigate,
    theme,
    toggleTheme,
    currentUser,
    users,
    data,
    currentParity,
    isStarosta,
    toasts,
    dismissToast,
    notify,
    canInstallPwa: Boolean(deferredPrompt),
    isPwaInstalled,
    promptInstallPwa,
    login,
    loginAsDemo,
    register,
    logout,
    switchDemoRole,
    updateProfileName,
    addScheduleEntry,
    updateScheduleEntry,
    deleteScheduleEntry,
    setParityReferenceDate,
    addAnnouncement,
    deleteAnnouncement,
    addGrade,
    deleteGrade,
    addStudent,
    addAttendanceSession,
    cycleAttendanceStatus,
    setAttendanceStatus,
    deleteAttendanceSession,
    addHomework,
    deleteHomework,
    toggleHomeworkDone,
    addLabTopic,
    joinLabQueue,
    leaveLabQueue,
    callNextInQueue,
    markQueueEntryDone,
    addMaterial,
    deleteMaterial,
    createPoll,
    votePoll,
    togglePollClosed,
    deletePoll,
    updateSemesterLabel,
    updateTelegramConfig,
    exportData,
    importDataJson,
    resetDemo,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
