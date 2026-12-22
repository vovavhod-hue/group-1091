export type UserRole = 'admin' | 'starosta' | 'deputy' | 'student';

export type WeekParity = 'odd' | 'even';
export type LessonParity = 'both' | WeekParity;
export type LessonType = 'lecture' | 'practice' | 'lab' | 'exam';

export type AttendanceStatus = 'P' | 'B' | 'Z' | 'U' | 'N' | 'O';
// P = Был (пустая ячейка), B = Больничный/справка (уваж., 2ч), Z = Заявление (уваж., 2ч),
// U = Уважительная (legacy, 2ч), N = Без уваж. причины (неуваж., 2ч), O = Объяснительная (неуваж., 2ч)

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
  subgroup: 1 | 2;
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
  avatarColor?: string;
}

export interface Subject {
  id: string;
  name: string;
  shortName: string;
  teacher: string;
  color: string;
  controlType: 'exam' | 'diff_credit' | 'credit';
  hoursTotal: number;
}

export interface BellSlot {
  number: number;
  start: string;
  end: string;
  breakAfterMin: number;
}

export interface ScheduleEntry {
  id: string;
  dayOfWeek: number; // 1 = Mon .. 6 = Sat
  pairNumber: number;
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
  dateTag?: string;
}

export interface GradeEntry {
  id: string;
  studentId: string;
  subjectId: string;
  value: 2 | 3 | 4 | 5;
  label: string;
  date: string;
  weight?: number;
}

export interface AttendanceSession {
  id: string;
  date: string;
  pairNumber: number;
  subjectId: string;
  topic?: string;
}

export interface HomeworkItem {
  id: string;
  subjectId: string;
  title: string;
  description: string;
  dueDate: string;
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
  formatLabel: string;
  addedBy: string;
  addedById?: string;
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
  createdBy: string;
  createdById?: string;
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
  groupId: string;
  semesterLabel: string;
  parityReferenceDate: string;
  subjects: Subject[];
  students: StudentRecord[];
  bellSlots: BellSlot[];
  schedule: ScheduleEntry[];
  announcements: Announcement[];
  grades: GradeEntry[];
  attendanceSessions: AttendanceSession[];
  attendanceRecords: Record<string, AttendanceStatus>;
  homework: HomeworkItem[];
  homeworkDoneIds: string[];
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
  telegramConfigured?: boolean;
  polytechConfigured?: boolean;
  gradeSheetsConfigured?: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
