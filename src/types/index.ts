export type UserRole = 'starosta' | 'student';

export type WeekParity = 'odd' | 'even';
export type LessonParity = 'both' | WeekParity;
export type LessonType = 'lecture' | 'practice' | 'lab' | 'exam';

export type AttendanceStatus = 'P' | 'N' | 'U' | 'O';
// P = Присутствовал, N = Неуважительная (н), U = Уважительная (у), O = Опоздание (о)

export type MaterialCategory = 'notes' | 'guide' | 'tickets' | 'template' | 'other';

export type RouteId =
  | 'dashboard'
  | 'schedule'
  | 'grades'
  | 'attendance'
  | 'homework'
  | 'queue'
  | 'materials'
  | 'useful'
  | 'settings';

export interface GroupOption {
  id: string;
  name: string;
  subtitle?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  groupId: string;
  role: UserRole;
  studentId?: string;
  passwordHash?: string; // Only used in local demo mode
  avatarColor: string;
  createdAt: string;
}

export interface StudentRecord {
  id: string;
  fullName: string;
  shortName: string;
  email?: string;
  role: UserRole;
  subgroup: 1 | 2;
}

export interface Subject {
  id: string;
  name: string;
  shortName: string;
  teacher: string;
  color: string; // tailwind token key
  controlType: 'exam' | 'diff_credit' | 'credit';
  hoursTotal: number;
}

export interface BellSlot {
  number: number;
  start: string; // HH:MM
  end: string;   // HH:MM
  breakAfterMin: number;
}

export interface ScheduleEntry {
  id: string;
  dayOfWeek: number; // 1 = Mon .. 6 = Sat
  pairNumber: number; // 1..6
  subjectId: string;
  type: LessonType;
  room: string;
  building: string;
  teacher: string;
  parity: LessonParity;
  subgroup?: 1 | 2 | null;
  note?: string;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  kind: 'replacement' | 'info' | 'urgent';
  createdAt: string;
  authorName: string;
  pinned?: boolean;
  dateTag?: string; // YYYY-MM-DD
}

export interface GradeEntry {
  id: string;
  studentId: string;
  subjectId: string;
  value: 2 | 3 | 4 | 5;
  label: string; // e.g. "ПР №1", "Контрольная", "Ответ"
  date: string; // YYYY-MM-DD
  weight?: number; // default 1
}

export interface AttendanceSession {
  id: string;
  date: string; // YYYY-MM-DD
  pairNumber: number;
  subjectId: string;
  topic?: string;
}

export interface HomeworkItem {
  id: string;
  subjectId: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  priority: 'low' | 'medium' | 'high';
  link?: string;
  linkLabel?: string;
  createdBy: string;
  createdAt: string;
}

export interface LabQueueTopic {
  id: string;
  subjectId: string;
  title: string;
  dueNote?: string;
}

export interface LabQueueEntry {
  id: string;
  topicId: string;
  studentId: string;
  studentName: string;
  joinedAt: string;
  status: 'waiting' | 'current' | 'done';
  comment?: string;
}

export interface MaterialItem {
  id: string;
  subjectId: string;
  title: string;
  category: MaterialCategory;
  description: string;
  url: string;
  formatLabel: string; // PDF, DOCX, Notion, GitHub, etc.
  addedBy: string;
  addedAt: string;
}

export interface PollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface PollItem {
  id: string;
  question: string;
  description?: string;
  createdAt: string;
  expiresAt?: string;
  createdBy: string;
  closed?: boolean;
  options: PollOption[];
}

export interface TeacherContact {
  id: string;
  name: string;
  role: string;
  subjects: string[];
  email?: string;
  telegram?: string;
  office: string;
  consultation?: string;
}

export interface BuildingRoom {
  id: string;
  building: string;
  address: string;
  rooms: string;
  note: string;
}

export interface GroupDataStore {
  version: number;
  groupId: string;
  semesterLabel: string;
  parityReferenceDate: string; // Monday ISO date corresponding to 'odd' week
  isDemoData: boolean;
  subjects: Subject[];
  students: StudentRecord[];
  bellSlots: BellSlot[];
  schedule: ScheduleEntry[];
  announcements: Announcement[];
  grades: GradeEntry[];
  attendanceSessions: AttendanceSession[];
  // Key: `${sessionId}::${studentId}`
  attendanceRecords: Record<string, AttendanceStatus>;
  homework: HomeworkItem[];
  // Key: userId -> array of completed homeworkIds
  homeworkDoneByUser: Record<string, string[]>;
  labTopics: LabQueueTopic[];
  labQueue: LabQueueEntry[];
  materials: MaterialItem[];
  polls: PollItem[];
  teachers: TeacherContact[];
  buildings: BuildingRoom[];
  telegramConfig: {
    botUsername: string;
    chatId: string;
    notifyReplacements: boolean;
    notifyHomework: boolean;
    notifyPolls: boolean;
  };
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
