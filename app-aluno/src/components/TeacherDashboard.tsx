// src/components/TeacherDashboard.tsx
import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { db, storage } from '../firebaseConfig';
import { TeacherMediaGallery } from './TeacherMediaGallery';
import { AttachmentViewer } from './AttachmentViewer';
import { TextExpander } from './TextExpander';
import { useAcademicData } from '../hooks/useAcademicData';
import { MessageCircle, HelpCircle, ClipboardCheck, Calendar, User, Bell, Download, X } from 'lucide-react';
import {
    Teacher, Student, GradeEntry, BimesterData, SchoolUnit, Subject, SchoolClass, AttendanceRecord, AttendanceStatus, EarlyChildhoodReport, CompetencyStatus, Ticket,
    TicketStatus,
    SchoolMessage, MessageType, MessageRecipient,
    AppNotification,
    DailyAgenda,
    ExamGuide,
    ClassMaterial,
    CalendarEvent,
    ClassSchedule,
    AcademicSubject,
    UNIT_LABELS,
    SUBJECT_LABELS,
    SUBJECT_SHORT_LABELS,
    SHIFT_LABELS,
    SchoolShift,
    Announcement,
    AnnouncementRecipient,
    UnitContact
} from '../types';
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";

import { getAttendanceBreakdown, AttendanceBreakdown } from '../utils/attendanceUtils';
import { getBimesterFromDate, getCurrentSchoolYear, getDynamicBimester, parseGradeLevel, normalizeClass, normalizeShift, normalizeUnit, calculateSchoolDays, isClassScheduled, getSubjectDurationForDay, formatDateWithTimeBr, safeParseDate, resolveGradeId } from '../utils/academicUtils';
import { calculateBimesterMedia, calculateFinalData, getCurriculumSubjects, SCHOOL_SHIFTS_LIST, SCHOOL_CLASSES_LIST, EARLY_CHILDHOOD_REPORT_TEMPLATE, CURRICULUM_MATRIX, ACADEMIC_GRADES } from '../constants';
import { calculateAttendancePercentage, calculateAnnualAttendancePercentage, calculateTaughtClasses } from '../utils/frequency';
import { getSubjectLabel } from '../utils/subjectUtils';
import { SUBJECTS_DATA } from '../utils/academicDefaults';
import { Button } from './Button';
import { SchoolLogo } from './SchoolLogo';
import { TableSkeleton } from './Skeleton';
import { SchoolCalendar } from './SchoolCalendar';

interface TeacherDashboardProps {
    teacher: Teacher;
    students: Student[];
    grades: GradeEntry[];
    attendanceRecords: AttendanceRecord[];
    earlyChildhoodReports: EarlyChildhoodReport[];
    onSaveGrade: (grade: GradeEntry, skipNotification?: boolean) => Promise<void>;
    onSaveAttendance: (record: AttendanceRecord) => Promise<void>;
    onDeleteAttendance?: (recordId: string) => Promise<void>;
    onSaveEarlyChildhoodReport: (report: EarlyChildhoodReport) => Promise<void>;
    onLogout: () => void;
    notifications?: AppNotification[];
    onDeleteNotification?: (id: string) => Promise<void>;
    academicSettings?: any;
    materials?: ClassMaterial[];
    agendas?: DailyAgenda[];
    examGuides?: ExamGuide[];
    tickets?: Ticket[];
    calendarEvents?: CalendarEvent[];
    classSchedules?: ClassSchedule[];
    schoolMessages?: SchoolMessage[];
    announcements?: Announcement[];
    unitContacts?: UnitContact[];
}

const formatGrade = (value: number | undefined | null) => {
    return value !== undefined && value !== null && value !== -1 ? value.toFixed(1) : '-';
};

const formatWorkload = (hours: number) => {
    if (hours === 0) return '-';
    // Standard mathematical rounding to 1 decimal place
    const rounded = Math.round(hours * 10) / 10;
    return `${rounded.toString().replace('.', ',')} h`;
};


export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
    teacher,
    students,
    grades,
    attendanceRecords,
    earlyChildhoodReports,
    onSaveGrade,
    onSaveAttendance,
    onDeleteAttendance,
    onSaveEarlyChildhoodReport,
    onLogout,
    notifications = [],
    onDeleteNotification,
    academicSettings,
    materials: propsMaterials = [],
    agendas: propsAgendas = [],
    examGuides: propsExamGuides = [],
    tickets: propsTickets = [],
    calendarEvents = [],
    classSchedules = [],
    schoolMessages = [],
    announcements = [],
    unitContacts = []
}) => {
    const { grades: academicGrades, subjects: academicSubjects, matrices, loading: loadingAcademic } = useAcademicData();

    // Informative messages and settings from school config
    const [gradeRulesMessage, setGradeRulesMessage] = useState<string>('');
    const [attendanceReminderEnabled, setAttendanceReminderEnabled] = useState<boolean>(true);
    const [attendanceReminderTitle, setAttendanceReminderTitle] = useState<string>('');
    const [attendanceReminderMessage, setAttendanceReminderMessage] = useState<string>('');

    useEffect(() => {
        db.collection('school_config').doc('global').get().then(snap => {
            if (snap.exists) {
                const data = snap.data();
                setGradeRulesMessage(data?.gradeRulesMessage || '');
                setAttendanceReminderEnabled(data?.attendanceReminderEnabled ?? true);
                setAttendanceReminderTitle(data?.attendanceReminderTitle || 'Diário de Classe & Chamadas');
                setAttendanceReminderMessage(data?.attendanceReminderMessage || '');
            }
        }).catch(() => {});
    }, []);

    const [activeTab, setActiveTab] = useState<'menu' | 'grades' | 'attendance' | 'tickets' | 'materials' | 'messages' | 'calendar' | 'exam_guides' | 'agenda' | 'media_gallery' | 'announcements'>('menu');

    // Intercept tab navigation to warn about unsaved attendance
    const handleTabChange = (tab: typeof activeTab) => {
        if (activeTab === 'attendance' && attendanceStudents.length > 0 && !attendanceSaved && tab !== 'attendance') {
            setPendingTab(tab);
            setShowUnsavedWarning(true);
            return;
        }
        setActiveTab(tab);
    };
    const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const activeUnit = normalizeUnit(teacher.unit) as SchoolUnit;
    const [filterGrade, setFilterGrade] = useState<string>('');
    const [filterShift, setFilterShift] = useState<string>('');
    const [filterClass, setFilterClass] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [attPhotoModal, setAttPhotoModal] = useState<{isOpen: boolean, url: string, name: string}>({isOpen: false, url: '', name: ''});

    const isYearFinished = useMemo(() => {
        if (!academicSettings?.bimesters) return false;
        const b4 = academicSettings.bimesters.find((b: any) => b.number === 4);
        if (!b4) return false;
        const today = new Date().toLocaleDateString('en-CA');
        return today > b4.endDate;
    }, [academicSettings]);

    // Estados para Lançamento de Notas (Fundamental/Médio)
    const [selectedSubject, setSelectedSubject] = useState<string>('');
    const [selectedStage, setSelectedStage] = useState<string>('bimester1');
    const [nota, setNota] = useState<number | ''>('');
    const [recuperacao, setRecuperacao] = useState<number | ''>('');
    const [faltas, setFaltas] = useState<number | ''>('');
    const [topic, setTopic] = useState('');
    const [notaRecFinal, setNotaRecFinal] = useState<number | ''>('');
    const [currentGradeData, setCurrentGradeData] = useState<GradeEntry | null>(null);

    // Refs for mobile navigation
    const gradeFormRef = React.useRef<HTMLDivElement>(null);
    const studentListRef = React.useRef<HTMLDivElement>(null);
    // Removed local showScrollTop state as global button is used

    // Estados para Relatório (Educação Infantil)
    const [selectedSemester, setSelectedSemester] = useState<1 | 2>(1);
    const [currentReport, setCurrentReport] = useState<EarlyChildhoodReport | null>(null);
    const [teacherObservations, setTeacherObservations] = useState('');

    type StudentAbsenceSummary = {
        bimester: AttendanceBreakdown;
        year: number;
    };

    // New State for Bimester Filter - Default to current bimester
    const [selectedFilterBimester, setSelectedFilterBimester] = useState<number>(() => {
        const todayStr = new Date().toLocaleDateString('en-CA');
        return getDynamicBimester(todayStr, academicSettings);
    });

    // Synchronize bimester filter when settings are loaded/changed
    useEffect(() => {
        const todayStr = new Date().toLocaleDateString('en-CA');
        setSelectedFilterBimester(getDynamicBimester(todayStr, academicSettings));
    }, [academicSettings]);

    // Estados para Zoom da Foto do Aluno
    const [zoomedPhoto, setZoomedPhoto] = useState<{ url: string, name: string } | null>(null);


    // Estados para a Chamada
    const [attendanceDate, setAttendanceDate] = useState(new Date().toLocaleDateString('en-CA'));
    const [attendanceGrade, setAttendanceGrade] = useState('');
    const [attendanceClass, setAttendanceClass] = useState<SchoolClass>(SchoolClass.A);
    const [attendanceShift, setAttendanceShift] = useState<string>('');
    const [attendanceSubject, setAttendanceSubject] = useState<string>('');
    const [attendanceStudents, setAttendanceStudents] = useState<Student[]>([]);
    const [studentStatuses, setStudentStatuses] = useState<Record<string, AttendanceStatus>>({});
    const [isAttendanceLoading, setIsAttendanceLoading] = useState(false);
    const [attendanceLessonCount, setAttendanceLessonCount] = useState<number>(1);
    const [studentAbsenceOverrides, setStudentAbsenceOverrides] = useState<Record<string, number>>({});

    const [isAttendanceSaving, setIsAttendanceSaving] = useState(false);
    const [attendanceSaved, setAttendanceSaved] = useState(false);
    const [pendingTab, setPendingTab] = useState<string | null>(null);
    const [showUnsavedWarning, setShowUnsavedWarning] = useState(false);
    const [showWelcomeReminder, setShowWelcomeReminder] = useState(false);

    // Check on mount if we need to show the educational pop-up
    // Check on mount if we need to show the educational pop-up.
    // Nunca exibe o aviso de chamada para professores de Música.
    useEffect(() => {
        // Verifica se é professor de Música (síncrono com IDs conhecidos + fallback dinâmico)
        const subjectIds = teacher.subjects as string[];
        const knownMusicIds = ['disc_musica', 'v1SOKhir7MJcBss8yKzk'];
        const isMusic = subjectIds.some(sid => knownMusicIds.includes(sid)) ||
            (academicSubjects && academicSubjects.length > 0 && subjectIds.some(sid =>
                academicSubjects.some(s => s.id === sid && (s.name?.toLowerCase().trim() === 'música' || s.name?.toLowerCase().trim() === 'musica'))
            ));
        if (isMusic) return; // Professor de Música não faz chamada

        if (loadingAcademic) return; // Aguarda outros dados acadêmicos se necessário

        const hideReminder = localStorage.getItem('hideAttendanceReminder');
        if (hideReminder !== 'true' && attendanceReminderEnabled) {
            const timer = setTimeout(() => {
                setShowWelcomeReminder(true);
            }, 1000);
            return () => clearTimeout(timer);
        }
    }, [attendanceReminderEnabled, teacher.subjects, academicSubjects, loadingAcademic]);

    // Safety net: Alert when reloading or closing tab with unsaved attendance
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (activeTab === 'attendance' && attendanceStudents.length > 0 && !attendanceSaved) {
                e.preventDefault();
                e.returnValue = ''; // Standard trigger for modern browsers
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [activeTab, attendanceStudents, attendanceSaved]);

    const tickets = useMemo(() => {
        if (!propsTickets) return [];
        // Helper to normalize strings for robust matching (lowercase, no accents)
        const normalize = (s: string) => (s || '').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

        const filtered = propsTickets.filter(t => {
            if (t.unit !== teacher.unit) return false;

            const isLegacyTicket = !t.gradeId;

            // ID RESOLUTION: Map legacy string gradeLevel to canonical gradeId
            const ticketGradeId = t.gradeId || academicGrades.find(g => {
                const normName = normalize(g.name);
                const normTicketLevel = normalize(t.gradeLevel);
                const normId = normalize(g.id);
                
                return normName === normTicketLevel || 
                       normId === normTicketLevel ||
                       (isLegacyTicket && normTicketLevel && (normName.includes(normTicketLevel) || normTicketLevel.includes(normName)));
            })?.id;

            // 1. Strict ID Matching for Grade AND Shift AND Class (Assignments)
            if (teacher.assignments && teacher.assignments.length > 0) {
                return teacher.assignments.some(asgn => {
                    // Match by ID (preferred)
                    const matchesGradeId = (asgn.gradeId && ticketGradeId) && asgn.gradeId === ticketGradeId;
                    
                    // Fallback for legacy (loose string matching)
                    const matchesGradeLevel = isLegacyTicket && t.gradeLevel
                        ? (normalize(asgn.gradeLevel).includes(normalize(t.gradeLevel)) || normalize(t.gradeLevel).includes(normalize(asgn.gradeLevel)))
                        : (asgn.gradeLevel === t.gradeLevel);
                        
                    const matchesGrade = matchesGradeId || matchesGradeLevel;
                    const matchesSubject = asgn.subjects.includes(t.subject);
                    const matchesShift = !asgn.shift || !t.shift || asgn.shift === t.shift;
                    const matchesClass = !asgn.class || normalizeClass(asgn.class) === normalizeClass(t.schoolClass);
                    
                    return matchesGrade && matchesSubject && matchesShift && matchesClass;
                });
            }

            // 2. Fallback for legacy teachers/tickets (Matching by Subject)
            if (teacher.subjects.includes(t.subject as any)) {
                // If they have the subject, check if they have grade restriction
                if (teacher.gradeIds || teacher.gradeLevels) {
                    const hasMatchById = ticketGradeId && teacher.gradeIds?.includes(ticketGradeId);
                    const hasMatchByLevel = teacher.gradeLevels?.some(gl => 
                        isLegacyTicket 
                            ? (normalize(gl).includes(normalize(t.gradeLevel)) || normalize(t.gradeLevel).includes(normalize(gl)))
                            : gl === t.gradeLevel
                    );
                    return hasMatchById || hasMatchByLevel;
                }
                return true; // No grade restriction defined
            }

            // 3. Early Childhood Fallback
            if (teacher.subjects.length === 0) {
                if (t.subject === 'general_early_childhood') return true;
                const matchesLevel = teacher.gradeLevels?.some(gl => 
                    isLegacyTicket 
                        ? (normalize(gl).includes(normalize(t.gradeLevel)) || normalize(t.gradeLevel).includes(normalize(gl)))
                        : gl === t.gradeLevel
                );
                const matchesId = ticketGradeId && teacher.gradeIds?.includes(ticketGradeId);
                return matchesLevel || matchesId;
            }

            return false;
        });

        return filtered.sort((a, b) => {
            if (a.status === TicketStatus.PENDING && b.status !== TicketStatus.PENDING) return -1;
            if (a.status !== TicketStatus.PENDING && b.status === TicketStatus.PENDING) return 1;
            return new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
        });
    }, [propsTickets, teacher.subjects, teacher.unit, teacher.gradeLevels]);

    const uploadedMaterials = useMemo(() => {
        if (!propsMaterials) return [];
        return propsMaterials
            .filter(m => m.teacherId === teacher.id)
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [propsMaterials, teacher.id]);

    const examGuidesList = useMemo(() => {
        if (!propsExamGuides) return [];
        return propsExamGuides
            .filter(eg => eg.teacherId === teacher.id)
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [propsExamGuides, teacher.id]);

    // Note: agendas are filtered by teacher and some current parameters in the UI
    const teacherAgendas = useMemo(() => {
        if (!propsAgendas) return [];
        return propsAgendas.filter(a => a.teacherId === teacher.id);
    }, [propsAgendas, teacher.id]);

    // --- SUB-COMPONENT: ANNOUNCEMENTS (TEACHER) ---
    const TeacherAnnouncementsView: React.FC<{
        announcements: Announcement[];
        teacher: Teacher;
    }> = ({ announcements, teacher }) => {
        const teacherAnnouncements = useMemo(() => {
            // GUARD: academicGrades is loaded async — if empty, skip segment/grade ID lookups
            // to avoid incorrectly filtering out all announcements during the loading phase.
            const gradesReady = academicGrades.length > 0;

            // Collect all canonical segmentIds the teacher belongs to.
            // Source 1: teacher.gradeIds (canonical grade IDs from Firestore)
            // Source 2: teacher.assignments[].gradeId (canonical grade IDs per assignment)
            // Source 3: teacher.gradeLevels (legacy string names — matched by grade.name)
            const teacherSegmentIds = new Set<string>();
            if (gradesReady) {
                academicGrades.forEach(g => {
                    const matched =
                        teacher.gradeIds?.includes(g.id) ||
                        teacher.gradeLevels?.includes(g.name) ||
                        teacher.assignments?.some(a => a.gradeId === g.id || a.gradeLevel === g.name);
                    if (matched) teacherSegmentIds.add(g.segmentId);
                });
            }

            // Collect all canonical gradeIds the teacher belongs to (from all sources)
            const teacherGradeIds = new Set<string>();
            teacher.gradeIds?.forEach(id => teacherGradeIds.add(id));
            teacher.assignments?.forEach(a => { if (a.gradeId) teacherGradeIds.add(a.gradeId); });

            const hasAnyGradeDefined = (teacher.gradeIds && teacher.gradeIds.length > 0) ||
                                       (teacher.gradeLevels && teacher.gradeLevels.length > 0) ||
                                       (teacher.assignments && teacher.assignments.length > 0);

            return announcements.filter(ann => {
                // 1. Basic recipient + unit scope
                const matchesRecipient = ann.recipient === AnnouncementRecipient.ALL || ann.recipient === AnnouncementRecipient.TEACHERS;
                const matchesUnit = ann.unit === 'all' || normalizeUnit(ann.unit) === normalizeUnit(teacher.unit);
                if (!matchesRecipient || !matchesUnit) return false;

                // 2. Segment filter — now uses pre-resolved IDs to prevent flicker
                if (ann.target?.segmentId && hasAnyGradeDefined) {
                    if (!teacherSegmentIds.has(ann.target.segmentId)) return false;
                }

                // 2b. allowedSegmentIds — coordinator "Todos os Segmentos"
                if (!ann.target?.segmentId && ann.target?.allowedSegmentIds && ann.target.allowedSegmentIds.length > 0) {
                    if (hasAnyGradeDefined) {
                        const teacherInAllowed = ann.target.allowedSegmentIds.some(sid => teacherSegmentIds.has(sid));
                        if (!teacherInAllowed) return false;
                    }
                }

                // 3. Grade filter — canonical ID comparison (direct set lookup)
                if (ann.target?.gradeId && hasAnyGradeDefined) {
                    if (!teacherGradeIds.has(ann.target.gradeId)) return false;
                }

                // For teachers, we IGNORE the class (Turma) filter entirely.
                // A teacher teaches multiple classes — the class filter is only meaningful for students.
                // We only apply the shift filter to avoid showing wrong shift announcements.
                if (ann.target?.shift) {
                    const annShift = normalizeShift(ann.target.shift);
                    if (teacher.assignments && teacher.assignments.length > 0) {
                        // Teacher matches if ANY of their assignments is in the target shift
                        const matchesShift = teacher.assignments.some(asgn =>
                            normalizeShift(asgn.shift) === annShift
                        );
                        if (!matchesShift) return false;
                    } else if (teacher.shift) {
                        // Fallback: use teacher's single shift field
                        if (normalizeShift(teacher.shift) !== annShift) return false;
                    }
                    // If teacher has no shift info at all, we show the announcement (don't exclude)
                }

                return true;
            }).sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        }, [announcements, teacher, academicGrades]);

        return (
            <div className="space-y-6 animate-fade-in-up pb-20 px-1">
                <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm flex justify-between items-center">
                    <div>
                        <h2 className="text-xl font-black text-blue-950 uppercase tracking-tight">Comunicados Docentes</h2>
                        <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mt-0.5">Avisos e comunicados da coordenação</p>
                    </div>
                </div>

                {teacherAnnouncements.length > 0 ? (
                    <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm flex flex-col">
                        {teacherAnnouncements.map((ann, idx) => {
                            const isImage = /\.(jpeg|jpg|png|webp|gif)(\?.*)?$/i.test((ann.attachmentName || ann.attachmentUrl || '').split('?')[0]) || 
                                          (ann.attachmentName || ann.attachmentUrl || '').toLowerCase().includes('%2fimage') ||
                                          (ann.attachmentName || ann.attachmentUrl || '').toLowerCase().includes('image_');
                            
                            return (
                            <div key={ann.id} className={`flex items-start gap-3 sm:gap-4 p-4 ${idx !== teacherAnnouncements.length - 1 ? 'border-b border-gray-100' : ''} hover:bg-gray-50 transition-colors`}>
                                <div className="shrink-0 flex items-center gap-2">
                                        {(() => {
                                            const contact = unitContacts?.find(c => c.id === ann.authorId);
                                            const photoToDisplay = contact?.photoUrl;
                                            
                                            return (
                                                <>
                                                    {photoToDisplay ? (
                                                        <div className="w-12 h-15 sm:w-14 sm:h-17.5 rounded-xl overflow-hidden border-2 border-white shadow-md flex-shrink-0 bg-gray-100">
                                                            <img src={photoToDisplay} alt={ann.authorName} className="w-full h-full object-cover" />
                                                        </div>
                                                    ) : (
                                                        !ann.attachmentUrl || !isImage ? (
                                                            <div className="w-12 h-[60px] sm:w-14 sm:h-[70px] rounded-lg bg-white text-[#1e3a8a] flex items-center justify-center shrink-0 shadow-sm border border-blue-50">
                                                                <Bell className="w-6 h-6 sm:w-7 sm:h-7" />
                                                            </div>
                                                        ) : null
                                                    )}

                                                    {ann.attachmentUrl && isImage && (
                                                        <div className="relative group">
                                                            <AttachmentViewer url={ann.attachmentUrl} name={ann.attachmentName} asIcon={true} />
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}
                                </div>
                                <div className="flex-1 min-w-0 pr-2">
                                    <h3 className="text-sm sm:text-base font-bold text-gray-900 truncate uppercase mt-0.5" title={ann.title}>{ann.title}</h3>
                                    <p className="text-[11px] sm:text-xs text-gray-400 font-medium mb-1">
                                        Comunicado de {(() => {
                                            const contact = unitContacts?.find(c => c.id === ann.authorId);
                                            if (!contact) return ann.authorName;
                                            const isFemale = contact.gender === 'F';
                                            const isGen = contact.role === 'GENERAL_COORDINATOR' || contact.role === 'admin_geral' || contact.unit === 'all';
                                            const title = isGen ? (isFemale ? 'Coordenadora Geral' : 'Coordenador Geral') : (isFemale ? 'Coordenadora' : 'Coordenador');
                                            return `${title} ${contact.name}`;
                                        })()}
                                    </p>
                                    <TextExpander text={ann.content} title={ann.title} isHtml={true} />
                                    {ann.attachmentUrl && !isImage && (
                                        <div className="mt-2">
                                            <AttachmentViewer url={ann.attachmentUrl} name={ann.attachmentName} />
                                        </div>
                                    )}
                                </div>
                                <div className="shrink-0 text-right pt-1">
                                    <span className="text-[10px] sm:text-xs font-semibold text-gray-400 block">
                                        {new Date(ann.timestamp).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                                    </span>
                                    <span className="text-[10px] text-gray-400 block mt-0.5">
                                        {new Date(ann.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                            </div>
                        )})}
                    </div>
                ) : (
                    <div className="text-center py-20 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
                        <Calendar className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                        <p className="text-gray-500 font-medium uppercase text-[10px] tracking-[0.2em]">Nenhum comunicado disponível</p>
                    </div>
                )}
            </div>
        );
    };


    const [replyingTicketId, setReplyingTicketId] = useState<string | null>(null);
    const [replyText, setReplyText] = useState('');
    const [isSendingReply, setIsSendingReply] = useState(false);

    // States for 'Mensagens dos Alunos' (NEW)
    const [replyingMessageId, setReplyingMessageId] = useState<string | null>(null);
    const [messageReplyText, setMessageReplyText] = useState('');
    const [isSendingMessageReply, setIsSendingMessageReply] = useState(false);

    // MERGE LOGIC: Combine SchoolMessages and Legacy Tickets
    const studentMessagesList = useMemo(() => {
        // 1. Direct School Messages for this teacher
        const directMessages = schoolMessages.filter(m =>
            m.teacherId === teacher.id ||
            (!m.teacherId && m.recipient === MessageRecipient.TEACHERS && m.content.includes(teacher.name.split(' ')[0]))
        ).map(m => ({ ...m, isLegacyTicket: false }));

        // 2. Legacy Tickets (that acted as messages)
        // Tickets matching specific criteria: directed to this teacher (already filtered in props.tickets usually, but let's be safe)
        // and having the message format
        const legacyTickets = tickets.filter(t =>
            // Logic to identify if this ticket is actually a "message"
            // StudentDashboard uses: startsWith [Elogio], [Sugestão], [Reclamação] OR subject === 'general_early_childhood'
            (t.message.startsWith('[') && t.message.includes(']')) ||
            t.subject === 'general_early_childhood'
        ).map(t => {
            // Extract type from message content [Type] Content
            const match = t.message.match(/^\[(.*?)\]/);
            const type = match ? match[1] : 'Sugestão'; // Fallback

            return {
                id: t.id,
                studentId: t.studentId,
                studentName: t.studentName,
                unit: t.unit,
                recipient: MessageRecipient.TEACHERS,
                messageType: type as MessageType,
                content: t.message,
                timestamp: t.timestamp,
                status: t.status === TicketStatus.PENDING ? 'new' : 'replied',
                response: t.response,
                responseTimestamp: t.responseTimestamp,
                isLegacyTicket: true // marker
            } as (SchoolMessage & { isLegacyTicket: boolean });
        });

        const combined = [...directMessages, ...legacyTickets];
        // Remove duplicates if any ID collision (unlikely)
        const unique = Array.from(new Map(combined.map(item => [item.id, item])).values());

        return unique.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    }, [schoolMessages, tickets, teacher.id, teacher.name]);

    const handleMessageReplySubmit = async (messageId: string) => {
        if (!messageReplyText.trim()) return;
        setIsSendingMessageReply(true);

        // Find message to check if it is legacy
        const targetMsg = studentMessagesList.find(m => m.id === messageId);
        if (!targetMsg) {
            setIsSendingMessageReply(false);
            return;
        }

        const isLegacy = targetMsg.isLegacyTicket;

        try {
            if (isLegacy) {
                // MIGRATION: Convert Ticket to SchoolMessage Logic
                // 1. Create new SchoolMessage
                const newMessagePayload = {
                    studentId: targetMsg.studentId,
                    studentName: targetMsg.studentName,
                    unit: targetMsg.unit,
                    recipient: MessageRecipient.TEACHERS,
                    messageType: targetMsg.messageType || 'Sugestão',
                    content: targetMsg.content, // Keep original content
                    timestamp: targetMsg.timestamp, // Keep original timestamp
                    teacherId: teacher.id, // Assign to current teacher
                    response: messageReplyText,
                    responseAuthor: teacher.name,
                    responseTimestamp: new Date().toISOString(),
                    status: 'replied'
                };

                await db.collection('schoolMessages').add(newMessagePayload);

                // 2. Delete the old Ticket (to prevent duplicates and finalize migration)
                await db.collection('tickets_pedagogicos').doc(messageId).delete();

            } else {
                // Reply to SchoolMessage (Standard)
                await db.collection('schoolMessages').doc(messageId).update({
                    response: messageReplyText,
                    responseAuthor: teacher.name,
                    responseTimestamp: new Date().toISOString(),
                    status: 'replied'
                });
            }

            setReplyingMessageId(null);
            setMessageReplyText('');
            alert("Resposta enviada com sucesso!");
        } catch (error) {
            console.error("Erro ao responder mensagem:", error);
            alert("Erro ao enviar resposta.");
        } finally {
            setIsSendingMessageReply(false);
        }
    };

    // Estados para Materiais de Aula
    const [materialTitle, setMaterialTitle] = useState('');
    const [materialFile, setMaterialFile] = useState<File | null>(null);
    const [materialGrade, setMaterialGrade] = useState('');
    const [materialShift, setMaterialShift] = useState<string>('');
    const [materialClass, setMaterialClass] = useState<SchoolClass>(SchoolClass.A);
    const [materialSubject, setMaterialSubject] = useState<string>('');
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadError, setUploadError] = useState<string | null>(null);
    // Removed local state and fetching for materials as it's now prop-driven


    // --- STATES PARA AGENDA E ROTEIROS ---
    const [agendaDate, setAgendaDate] = useState(new Date().toLocaleDateString('en-CA'));
    const [agendaSubject, setAgendaSubject] = useState('');
    const [agendaGrade, setAgendaGrade] = useState('');
    const [agendaShift, setAgendaShift] = useState('');
    const [agendaClass, setAgendaClass] = useState('A');
    const [contentInClass, setContentInClass] = useState('');
    const [homework, setHomework] = useState('');
    const [isSavingAgenda, setIsSavingAgenda] = useState(false);

    const [examDate, setExamDate] = useState('');
    const [examTitle, setExamTitle] = useState('');
    const [examContent, setExamContent] = useState('');
    const [examSubject, setExamSubject] = useState('');
    const [examGrade, setExamGrade] = useState('');
    const [examShift, setExamShift] = useState('');
    const [examClass, setExamClass] = useState('A');
    const [examFile, setExamFile] = useState<File | null>(null);
    const [isSavingExam, setIsSavingExam] = useState(false);
    const [editingGuideId, setEditingGuideId] = useState<string | null>(null);
    const [viewingGuide, setViewingGuide] = useState<ExamGuide | null>(null);

    const [editingAgendaId, setEditingAgendaId] = useState<string | null>(null);
    const [viewingAgenda, setViewingAgenda] = useState<DailyAgenda | null>(null);



    // Estados para Notificações
    const [showNotifications, setShowNotifications] = useState(false);

    const MONTH_NAMES = [
        "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
        "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
    ];

    const teacherSubjects = teacher.subjects;

    const filteredGrades = useMemo(() => {
        if (!teacher.gradeLevels || teacher.gradeLevels.length === 0) return [];
        return academicGrades.filter(g => {
            // Strict ID Matching Only
            if (teacher.gradeIds?.length && g.id) {
                return teacher.gradeIds.includes(g.id) && g.isActive;
            }
            return false;
        });
    }, [academicGrades, teacher.gradeIds]);


    // Auto-select subject and grade if teacher has only one
    useEffect(() => {
        if (teacherSubjects.length === 1) {
            const onlySubject = teacherSubjects[0] as string;
            setAttendanceSubject(onlySubject);
            setMaterialSubject(onlySubject);
            setAgendaSubject(onlySubject);
            setExamSubject(onlySubject);
            setSelectedSubject(onlySubject);
        }

        if (teacher.gradeLevels?.length === 1) {
            const onlyGrade = teacher.gradeLevels[0];
            setFilterGrade(onlyGrade);
            setAttendanceGrade(onlyGrade);
            setMaterialGrade(onlyGrade);
            setAgendaGrade(onlyGrade);
            setExamGrade(onlyGrade);
        }

        if (teacher.shift) {
            setMaterialShift(teacher.shift);
            setAgendaShift(teacher.shift);
            setExamShift(teacher.shift);
        }
    }, [teacherSubjects, teacher.gradeLevels, teacher.shift]);

    const isEarlyChildhoodTeacher = useMemo(() => {
        if (!teacher.gradeLevels || teacher.gradeLevels.length === 0) return false;
        return teacher.gradeLevels.some(grade => parseGradeLevel(grade).segmentId === 'seg_infantil');
    }, [teacher.gradeLevels]);

    const isMediaAuthorizedTeacher = useMemo(() => {
        // Habilitado para professores do Infantil ou Fundamental I
        if (!teacher.gradeLevels || teacher.gradeLevels.length === 0) return false;
        return teacher.gradeLevels.some(grade => {
            const segId = parseGradeLevel(grade).segmentId;
            return segId === 'seg_infantil' || segId === 'seg_fund_1';
        });
    }, [teacher.gradeLevels]);

    const isMusicTeacher = useMemo(() => {
        // Verifica o ID canônico estático 'disc_musica' e também o ID dinâmico conhecido 'v1SOKhir7MJcBss8yKzk'
        // de forma síncrona para evitar atrasos no carregamento da página.
        const subjectIds = teacher.subjects as string[];
        const knownMusicIds = ['disc_musica', 'v1SOKhir7MJcBss8yKzk'];
        if (subjectIds.some(sid => knownMusicIds.includes(sid))) return true;

        if (academicSubjects && academicSubjects.length > 0) {
            const musicSubjectIds = new Set(
                academicSubjects
                    .filter(s => s.name?.toLowerCase().trim() === 'música' || s.name?.toLowerCase().trim() === 'musica')
                    .map(s => s.id)
            );
            return subjectIds.some(sid => musicSubjectIds.has(sid));
        }
        return false;
    }, [teacher.subjects, academicSubjects]);

    const availableShifts = useMemo(() => {
        const shifts = new Set<SchoolShift>();
        if (teacher.assignments && teacher.assignments.length > 0) {
            teacher.assignments.forEach(a => {
                if (a.shift) shifts.add(a.shift as SchoolShift);
            });
        } else if (teacher.shift) {
            // Use normalizing function if needed, but here we assume it's correct from DB
            shifts.add(teacher.shift as SchoolShift);
        }

        if (shifts.size === 0) return Object.values(SchoolShift);
        return Array.from(shifts);
    }, [teacher.assignments, teacher.shift]);

    const getFilteredSubjects = useCallback((gradeLevel: string, shift?: string, schoolClass?: string) => {
        if (!gradeLevel) return [];

        if (isEarlyChildhoodTeacher && parseGradeLevel(gradeLevel).segmentId === 'seg_infantil') {
            return ['general_early_childhood'];
        }

        // 1. Obter disciplinas do professor
        let teacherSubs: string[] = [];
        
        const normGradeLevelForSearch = (gradeLevel || '').toLowerCase().trim();
        
        // Conversão robusta de Nome para ID para usar nas comparações (suporta "3º Ano - Fundamental I")
        const gradeEntry = Object.values(ACADEMIC_GRADES).find(g => {
            const gLabel = g.label.toLowerCase();
            return gLabel === normGradeLevelForSearch || 
                   normGradeLevelForSearch.includes(gLabel) || 
                   gLabel.includes(normGradeLevelForSearch) || 
                   g.id === gradeLevel;
        });
        const gradeId = gradeEntry ? gradeEntry.id : '';

        if (!teacher.assignments || teacher.assignments.length === 0) {
            teacherSubs = (teacher.subjects as string[]) || [];
        } else {
            const gradeAssignments = teacher.assignments.filter(a => {
                const normALevel = (a.gradeLevel || '').toLowerCase().trim();
                
                const isGradeMatch = (a.gradeId && a.gradeId === gradeId) || 
                                     normALevel === normGradeLevelForSearch || 
                                     normGradeLevelForSearch.includes(normALevel) ||
                                     normALevel.includes(normGradeLevelForSearch) ||
                                     (gradeEntry && normALevel === gradeEntry.label.toLowerCase().trim());
                
                return isGradeMatch;
            });
            
            const allSubs = new Set<string>();
            gradeAssignments.forEach(a => {
                if (a.subjects) {
                    a.subjects.forEach(sub => allSubs.add(sub as string));
                }
            });
            teacherSubs = Array.from(allSubs);
        }

        // 2. FILTRO ESTRITO PELA GRADE HORÁRIA
        if (classSchedules && classSchedules.length > 0) {
            const schedGradeId = gradeId;

            const matchingSchedules = classSchedules.filter(s => {
                const isGradeMatch = s.grade === gradeLevel || s.grade === schedGradeId;
                const isClassMatch = !schoolClass || s.class === schoolClass;
                const isUnitMatch = s.schoolId === activeUnit;
                const isShiftMatch = !shift || s.shift === shift;

                return isGradeMatch && isClassMatch && isUnitMatch && isShiftMatch;
            });

            if (matchingSchedules.length > 0) {
                const scheduledSubjects = new Set<string>();
                matchingSchedules.forEach(s => {
                    if (s.items) {
                        s.items.forEach(item => {
                            if (!item.isBreak && item.subject) {
                                scheduledSubjects.add(item.subject);
                            }
                        });
                    }
                });

                // Interseção: O que o professor tem VS O que a grade horária diz
                return teacherSubs.filter(sub => scheduledSubjects.has(sub));
            }
        }

        // 3. REGRA ESTRITA: Se não tem grade horária, NÃO MOSTRA NADA.
        return [];
    }, [teacher.assignments, teacher.subjects, isEarlyChildhoodTeacher, classSchedules, activeUnit, academicSubjects]);

    const filteredSubjectsForGrades = useMemo(() => {
        const grade = selectedStudent?.gradeLevel || filterGrade;
        const shift = selectedStudent ? selectedStudent.shift : filterShift;
        const sClass = selectedStudent ? selectedStudent.schoolClass : filterClass;
        return getFilteredSubjects(grade, shift, sClass);
    }, [selectedStudent, filterGrade, filterShift, filterClass, getFilteredSubjects]);

    const filteredSubjectsForAttendance = useMemo(() => {
        return getFilteredSubjects(attendanceGrade, attendanceShift, attendanceClass);
    }, [attendanceGrade, attendanceShift, attendanceClass, getFilteredSubjects]);

    const scheduleConflict = useMemo(() => {
        if (!attendanceDate || !attendanceGrade || !attendanceClass || !attendanceSubject || !classSchedules || classSchedules.length === 0) return false;

        const scheduled = isClassScheduled(
            attendanceDate,
            attendanceSubject,
            classSchedules || [],
            calendarEvents || [],
            activeUnit,
            attendanceGrade,
            attendanceClass
        );

        return !scheduled;
    }, [attendanceDate, attendanceGrade, attendanceClass, attendanceSubject, classSchedules, activeUnit, calendarEvents]);

    const filteredSubjectsForAgenda = useMemo(() => getFilteredSubjects(agendaGrade, agendaShift, agendaClass), [agendaGrade, agendaShift, agendaClass, getFilteredSubjects]);
    const filteredSubjectsForMaterials = useMemo(() => getFilteredSubjects(materialGrade, materialShift, materialClass), [materialGrade, materialShift, materialClass, getFilteredSubjects]);
    const filteredSubjectsForExams = useMemo(() => getFilteredSubjects(examGrade, examShift, examClass), [examGrade, examShift, examClass, getFilteredSubjects]);

    const isEarlyChildhoodStudent = useMemo(() => {
        if (!selectedStudent) return false;
        return parseGradeLevel(selectedStudent.gradeLevel).segmentId === 'seg_infantil';
    }, [selectedStudent]);

    // NEW: Calculate absences per bimester for the selected student (BY SUBJECT)
    const calculatedAbsences = useMemo(() => {
        if (!selectedStudent) return { 1: 0, 2: 0, 3: 0, 4: 0 };
        const absences = { 1: 0, 2: 0, 3: 0, 4: 0 };
        const currentYear = getCurrentSchoolYear();

        attendanceRecords.forEach(record => {
            // Filter: Only count absences for the currently selected subject
            if (selectedSubject && record.discipline !== selectedSubject) return;

            if (record.studentStatus[selectedStudent.id] === AttendanceStatus.ABSENT) {
                const [y] = record.date.split('-');
                const yNum = Number(y);

                if (yNum === currentYear) {
                    const bimester = getDynamicBimester(record.date, academicSettings);
                    const individualCount = record.studentAbsenceCount?.[selectedStudent.id];
                    absences[bimester as 1 | 2 | 3 | 4] += individualCount !== undefined ? individualCount : (record.lessonCount || 1);
                }
            }
        });
        return absences;
    }, [selectedStudent, attendanceRecords, selectedSubject, academicSettings]);

    const filteredStudents = useMemo(() => students.filter(student => {
        const matchesUnit = student.unit === activeUnit;

        // Normalize gradeLevel for comparison (e.g., "2ª Série - Ensino Médio" -> "2ª Série")
        const { grade: studentGrade } = parseGradeLevel(student.gradeLevel);

        // Always restrict to teacher's assigned grades AND shifts
        const isAuthorized = (() => {
            if (!student.gradeId) return false;

            // 1. Check Assignments (New and most robust way)
            if (teacher.assignments && teacher.assignments.length > 0) {
                return teacher.assignments.some(a =>
                    a.gradeId === student.gradeId &&
                    a.shift === student.shift
                );
            }

            // 2. Fallback to Simple Grade IDs (Legacy)
            if (teacher.gradeIds?.length) {
                return teacher.gradeIds.includes(student.gradeId);
            }

            return false;
        })();

        const matchesGrade = filterGrade ? studentGrade === filterGrade : true;

        const matchesShift = filterShift ? student.shift === filterShift : true;

        // Normalize schoolClass for comparison (e.g., "01" -> "A")
        const studentClass = normalizeClass(student.schoolClass);
        const matchesClass = filterClass ? studentClass === filterClass : true;

        const matchesSearch = searchTerm ? (
            student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            student.code.toLowerCase().includes(searchTerm.toLowerCase())
        ) : true;

        const matchesYear = student.enrolledYears?.includes('2026');

        // REGRA DE STATUS: Apenas alunos com status ativo participam das atividades
        const isActiveStudent = student.status === 'CURSANDO' || student.status === 'ATIVO';

        return matchesUnit && isAuthorized && matchesGrade && matchesShift && matchesClass && matchesSearch && matchesYear && isActiveStudent;
    }).sort((a, b) => a.name.localeCompare(b.name)), [students, activeUnit, teacher.gradeLevels, teacher.assignments, filterGrade, filterShift, filterClass, searchTerm]);


    const { absenceData, currentBimester } = useMemo(() => {
        if (attendanceStudents.length === 0) return { absenceData: {} as Record<string, StudentAbsenceSummary>, currentBimester: 1 };
        const currentYear = getCurrentSchoolYear();
        const currentMonth = new Date().getMonth();
        const bimesterNumber = Math.floor(currentMonth / 3) + 1;

        const studentAbsences: Record<string, StudentAbsenceSummary> = {};

        for (const student of attendanceStudents) {
            // Use Shared Helper
            const breakdown = getAttendanceBreakdown(attendanceRecords, student.id, attendanceSubject, currentYear, academicSettings);

            // Calculate Total Year from breakdown
            const yearAbsences = Object.values(breakdown).reduce((acc, curr) => acc + curr.count, 0);

            studentAbsences[student.id] = {
                bimester: breakdown, // Now stores the full breakdown object
                year: yearAbsences,
            };
        }
        return { absenceData: studentAbsences, currentBimester: bimesterNumber };
    }, [attendanceStudents, attendanceRecords, attendanceSubject]);

    const getStageDisplay = (stage: string) => {
        if (stage === 'recuperacaoFinal') return 'Recuperação Final';
        const isRecovery = stage.includes('_rec'); const bimesterKey = stage.replace('_rec', ''); const number = bimesterKey.replace('bimester', '');
        return isRecovery ? `Recuperação ${number}º Bimestre` : `${number}º Bimestre`;
    }

    const reloadGradeInputState = useCallback((student: Student | null, subject: string, stage: string, currentGrades: GradeEntry[]) => {
        if (student && subject) {
            const gradeEntry = currentGrades.find(g => g.studentId === student.id && g.subject === subject);
            setCurrentGradeData(gradeEntry || null);
            if (gradeEntry) {
                if (stage === 'recuperacaoFinal') { setNotaRecFinal(gradeEntry.recuperacaoFinal ?? ''); setNota(''); setRecuperacao(''); setFaltas(''); setTopic(''); }
                else { const bimesterKey = stage.replace('_rec', '') as keyof GradeEntry['bimesters']; const bimesterData = gradeEntry.bimesters[bimesterKey]; setNota(bimesterData.nota ?? ''); setRecuperacao(bimesterData.recuperacao ?? ''); setFaltas(bimesterData.faltas); setTopic(bimesterData.difficultyTopic || ''); }
            } else { setNota(''); setRecuperacao(''); setFaltas(''); setTopic(''); setNotaRecFinal(''); }
        } else { setCurrentGradeData(null); }
    }, []);

    // Notas carregadas sob demanda apenas para o aluno selecionado (em tempo real)
    const [studentGrades, setStudentGrades] = useState<GradeEntry[]>([]);
    const [loadingStudentGrades, setLoadingStudentGrades] = useState<boolean>(false);
    const [studentGradesError, setStudentGradesError] = useState<string | null>(null);

    useEffect(() => {
        if (!selectedStudent || isEarlyChildhoodStudent) {
            setStudentGrades([]);
            setLoadingStudentGrades(false);
            setStudentGradesError(null);
            return;
        }
        setLoadingStudentGrades(true);
        setStudentGradesError(null);
        const unsub = db.collection('grades')
            .where('studentId', '==', selectedStudent.id)
            .onSnapshot(
                (snap) => {
                    const loaded = snap.docs.map(d => ({ id: d.id, ...d.data() } as GradeEntry));
                    setStudentGrades(loaded);
                    setLoadingStudentGrades(false);
                },
                (err) => {
                    console.error('Erro ao carregar notas do aluno:', err);
                    setStudentGradesError('Não foi possível carregar as notas deste aluno. Verifique sua conexão com a internet.');
                    setLoadingStudentGrades(false);
                }
            );
        return () => unsub();
    }, [selectedStudent?.id, isEarlyChildhoodStudent]);

    const effectiveStudentGrades = useMemo(
        () => (selectedStudent && !isEarlyChildhoodStudent ? studentGrades : grades),
        [selectedStudent, isEarlyChildhoodStudent, studentGrades, grades]
    );

    useEffect(() => {
        if (!selectedStudent) { setCurrentGradeData(null); setCurrentReport(null); return; }
        if (isEarlyChildhoodStudent) {
            const year = getCurrentSchoolYear();
            const reportId = `${selectedStudent.id}_${selectedSemester}_${year}`;
            const existingReport = earlyChildhoodReports.find(r => r.id === reportId);
            if (existingReport) { setCurrentReport(existingReport); setTeacherObservations(existingReport.teacherObservations || ''); }
            else {
                const newReport: EarlyChildhoodReport = { id: reportId, studentId: selectedStudent.id, semester: selectedSemester, year, fields: JSON.parse(JSON.stringify(EARLY_CHILDHOOD_REPORT_TEMPLATE)), teacherObservations: '', lastUpdated: new Date().toISOString() };
                setCurrentReport(newReport); setTeacherObservations('');
            }
            setCurrentGradeData(null); setNota(''); setRecuperacao(''); setFaltas(''); setTopic(''); setNotaRecFinal('');
        } else {
            reloadGradeInputState(selectedStudent, selectedSubject, selectedStage, effectiveStudentGrades);
            setCurrentReport(null);
        }
    }, [selectedStudent, selectedSemester, isEarlyChildhoodStudent, earlyChildhoodReports, selectedSubject, selectedStage, effectiveStudentGrades, reloadGradeInputState]);

    // Scroll Listener removed (Global used)

    const handleStudentSelect = (student: Student) => {
        setSelectedStudent(student);
        if (!selectedSubject && teacherSubjects.length > 0) setSelectedSubject(teacherSubjects[0] as string);

        // Mobile: Scroll to form when student is selected to ensure visibility
        if (window.innerWidth < 768) {
            setTimeout(() => {
                gradeFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }
    };

    const handleInputChange = (setter: React.Dispatch<React.SetStateAction<number | ''>>) => (e: React.ChangeEvent<HTMLInputElement>) => { setter(e.target.value === '' ? '' : parseFloat(e.target.value)); };

    const withTimeout = <T,>(promise: Promise<T>, ms: number = 12000): Promise<T> =>
        Promise.race([
            promise,
            new Promise<never>((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), ms))
        ]);

    const handleGradeSubmit = async (e: React.FormEvent) => {
        e.preventDefault(); if (!selectedStudent || !selectedSubject) return alert("Selecione um aluno e uma disciplina.");
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            alert('Sem conexão com a internet! A nota NÃO foi salva. Conecte-se e tente novamente.');
            return;
        }
        setIsSaving(true);
        try {
            // Busca direto no servidor do Firestore o documento mais recente do aluno+disciplina
            // (source: 'server' também garante que há internet real antes de gravar no cache local)
            let existingGrade = effectiveStudentGrades.find(g => g.studentId === selectedStudent.id && g.subject === selectedSubject);
            try {
                const freshSnap = await withTimeout(
                    db.collection('grades')
                        .where('studentId', '==', selectedStudent.id)
                        .where('subject', '==', selectedSubject)
                        .get({ source: 'server' }),
                    12000
                );
                if (!freshSnap.empty) {
                    const freshDocs = freshSnap.docs.map(d => ({ id: d.id, ...d.data() } as GradeEntry));
                    freshDocs.sort((a, b) => (b.lastUpdated || '').localeCompare(a.lastUpdated || ''));
                    existingGrade = freshDocs[0];
                }
            } catch (readErr) {
                console.error('Erro ao consultar nota atual no Firestore:', readErr);
                alert('Sem conexão com o servidor! A nota NÃO foi salva. Verifique sua internet e tente novamente.');
                return;
            }

            // Avisa o professor caso a coordenação tenha lançado/alterado esta etapa
            const coordEdit = existingGrade?.coordinatorEdits?.[selectedStage];
            if (coordEdit) {
                const coordDate = coordEdit.at ? new Date(coordEdit.at).toLocaleDateString('pt-BR') : '';
                const ok = window.confirm(
                    `Atenção: O(a) coordenador(a) ${coordEdit.coordinatorName} lançou/alterou esta nota${coordDate ? ` em ${coordDate}` : ''}.\n\nDeseja alterar mesmo assim?`
                );
                if (!ok) return;
            }

            const baseBimesters = existingGrade?.bimesters || { bimester1: { nota: null, recuperacao: null, media: 0, faltas: 0 }, bimester2: { nota: null, recuperacao: null, media: 0, faltas: 0 }, bimester3: { nota: null, recuperacao: null, media: 0, faltas: 0 }, bimester4: { nota: null, recuperacao: null, media: 0, faltas: 0 } };
            let newBimesters = { ...baseBimesters }; let newRecFinal = existingGrade?.recuperacaoFinal ?? null;
            if (selectedStage === 'recuperacaoFinal') { newRecFinal = notaRecFinal !== '' ? Number(notaRecFinal) : null; }
            else {
                const bimesterKey = selectedStage.replace('_rec', '') as keyof GradeEntry['bimesters'];
                const isRecoveryView = selectedStage.includes('_rec');
                const currentData = newBimesters[bimesterKey];

                const notaToSave = isRecoveryView ? currentData.nota : (nota !== '' ? Number(nota) : null);
                const recToSave = !isRecoveryView ? currentData.recuperacao : (recuperacao !== '' ? Number(recuperacao) : null);

                // USE CALCULATED ABSENCES HERE
                const bimesterNumber = Number(bimesterKey.replace('bimester', '')) as 1 | 2 | 3 | 4;
                const autoAbsences = calculatedAbsences[bimesterNumber] || 0;
                const faltasToSave = autoAbsences;

                const rawBimesterData: BimesterData = {
                    nota: notaToSave,
                    recuperacao: recToSave,
                    faltas: faltasToSave,
                    media: 0,
                    difficultyTopic: topic,
                    isApproved: isRecoveryView ? (recToSave === null ? true : false) : (notaToSave === null ? true : false),
                    isNotaApproved: isRecoveryView ? (currentData.isNotaApproved ?? true) : (notaToSave === null ? true : false),
                    isRecuperacaoApproved: isRecoveryView ? (recToSave === null ? true : false) : (currentData.isRecuperacaoApproved ?? true)
                };
                newBimesters[bimesterKey] = calculateBimesterMedia(rawBimesterData);
            }

            // Sanitize bimesters to ensure no undefined values (legacy support)
            const sanitizedBimesters = Object.entries(newBimesters).reduce((acc, [key, data]) => {
                const bimesterData = data as BimesterData;
                acc[key as keyof typeof newBimesters] = {
                    ...bimesterData,
                    isApproved: bimesterData.isApproved ?? true,
                    isNotaApproved: bimesterData.isNotaApproved ?? true,
                    isRecuperacaoApproved: bimesterData.isRecuperacaoApproved ?? true
                };
                return acc;
            }, {} as typeof newBimesters);

            const now = new Date().toISOString();
            const finalData = calculateFinalData(sanitizedBimesters, newRecFinal, isYearFinished);
            const gradeToSave: GradeEntry = {
                ...(existingGrade || {}),
                id: existingGrade ? existingGrade.id : `grade-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
                studentId: selectedStudent.id,
                subject: selectedSubject,
                bimesters: sanitizedBimesters,
                recuperacaoFinal: newRecFinal,
                // Ensure recuperacaoFinalApproved is never undefined. Default to true if existing is missing/undefined (legacy).
                recuperacaoFinalApproved: selectedStage === 'recuperacaoFinal' ? false : (existingGrade?.recuperacaoFinalApproved ?? true),
                ...(existingGrade?.coordinatorEdits ? { coordinatorEdits: existingGrade.coordinatorEdits } : {}),
                teacherEdits: {
                    ...(existingGrade?.teacherEdits || {}),
                    [selectedStage]: { teacherId: teacher.id, teacherName: teacher.name, at: now }
                },
                ...finalData,
                lastUpdated: now
            };
            await withTimeout(onSaveGrade(gradeToSave, false), 12000);

            // Registra no histórico apenas quando o professor altera uma nota já existente
            let histField: 'nota' | 'recuperacao' | 'recuperacaoFinal' = 'nota';
            let histBimester: number | null = null;
            let histOld: number | null = null;
            let histNew: number | null = null;
            if (selectedStage === 'recuperacaoFinal') {
                histField = 'recuperacaoFinal';
                histOld = existingGrade?.recuperacaoFinal ?? null;
                histNew = newRecFinal;
            } else {
                const bKey = selectedStage.replace('_rec', '') as keyof GradeEntry['bimesters'];
                const isRec = selectedStage.includes('_rec');
                histField = isRec ? 'recuperacao' : 'nota';
                histBimester = Number(bKey.replace('bimester', ''));
                histOld = isRec ? (baseBimesters[bKey]?.recuperacao ?? null) : (baseBimesters[bKey]?.nota ?? null);
                histNew = isRec ? (sanitizedBimesters[bKey]?.recuperacao ?? null) : (sanitizedBimesters[bKey]?.nota ?? null);
            }
            if (histOld !== null && histOld !== histNew) {
                try {
                    await db.collection('grade_history').doc().set({
                        gradeId: gradeToSave.id,
                        studentId: selectedStudent.id,
                        studentName: selectedStudent.name,
                        unit: selectedStudent.unit,
                        gradeLevel: selectedStudent.gradeLevel,
                        schoolClass: selectedStudent.schoolClass,
                        subject: selectedSubject,
                        bimester: histBimester,
                        field: histField,
                        oldValue: histOld,
                        newValue: histNew,
                        action: 'update',
                        reason: coordEdit ? `Alterado após coordenação (${coordEdit.coordinatorName})` : null,
                        actorRole: 'teacher',
                        actorId: teacher.id,
                        actorName: teacher.name,
                        timestamp: now
                    });
                } catch (err) {
                    console.error('Erro ao gravar histórico de alteração de nota:', err);
                }
            }

            alert(`Dados de ${getStageDisplay(selectedStage)} salvos com sucesso!`);
        } catch (err) {
            console.error('Erro ao salvar lançamento:', err);
            alert('ATENÇÃO: A nota NÃO foi salva! Verifique sua conexão com a internet e tente novamente.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleCompetencyChange = (fieldId: string, competencyId: string, status: CompetencyStatus) => {
        if (!currentReport) return;
        const updatedFields = currentReport.fields.map(field => field.id === fieldId ? { ...field, competencies: field.competencies.map(comp => comp.id === competencyId ? { ...comp, status } : comp) } : field);
        setCurrentReport({ ...currentReport, fields: updatedFields });
    };

    const handleReportSubmit = async (e: React.FormEvent) => {
        e.preventDefault(); if (!currentReport) return;
        setIsSaving(true);
        const reportToSave: EarlyChildhoodReport = { ...currentReport, teacherObservations: teacherObservations, lastUpdated: new Date().toISOString() };
        try { await onSaveEarlyChildhoodReport(reportToSave); alert(`Relatório do ${selectedSemester}º Semestre salvo com sucesso!`); }
        finally { setIsSaving(false); }
    };

    const loadAttendance = () => {
        if (!attendanceGrade) { alert("Por favor, selecione uma série."); return; }
        if (!attendanceSubject) { alert("Por favor, selecione uma disciplina."); return; }

        // CHECK: Is it a valid school day for this subject?
        const scheduled = isClassScheduled(
            attendanceDate,
            attendanceSubject,
            classSchedules || [],
            calendarEvents || [],
            activeUnit,
            attendanceGrade,
            attendanceClass
        );

        if (!scheduled) {
            const dateObj = new Date(attendanceDate + 'T00:00:00');
            const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;

            // Check if record already exists (to allow viewing/editing/deleting existing "orphan" records)
            const recordId = `${attendanceDate}_${activeUnit}_${attendanceGrade}_${attendanceClass}_${attendanceSubject}`;
            const existingRecord = attendanceRecords.find(r => r.id === recordId);

            if (!existingRecord) {
                if (isWeekend) {
                    alert("Atenção: Este dia é um final de semana e não está marcado como 'Dia Letivo' no calendário. Não é possível iniciar uma nova chamada.");
                } else {
                    alert(`Não há aula prevista de ${attendanceSubject} para este dia de acordo com o horário escolar.`);
                }
                return;
            } else {
                // If it exists, we warn but allow loading (to facilitate correction/deletion)
                if (isWeekend) {
                    alert("Aviso: Esta chamada foi realizada em um final de semana não letivo. As faltas desta lista NÃO serão contabilizadas no boletim.");
                } else {
                    alert("Aviso: Não há aula prevista neste dia no horário escolar. As faltas desta lista NÃO serão contabilizadas no boletim.");
                }
            }
        }

        setIsAttendanceLoading(true);
        const studentsInClass = students.filter(s => {
            const { grade: sGrade } = parseGradeLevel(s.gradeLevel);
            const sClass = normalizeClass(s.schoolClass);

            // Security check: restrict to teacher's assigned grades AND shifts
            const isAuthorized = (() => {
                if (!s.gradeId) return false;

                // 1. Check Assignments (New and most robust way)
                if (teacher.assignments && teacher.assignments.length > 0) {
                    return teacher.assignments.some(a =>
                        a.gradeId === s.gradeId &&
                        a.shift === s.shift
                    );
                }

                // 2. Fallback to Simple Grade IDs (Legacy)
                if (teacher.gradeIds?.length) {
                    return teacher.gradeIds.includes(s.gradeId);
                }

                return false;
            })();

            if (!isAuthorized) return false;

            // REGRAS DE ANO LETIVO: Apenas alunos matriculados em 2026
            if (s.enrolledYears && !s.enrolledYears.includes('2026')) return false;

            // REGRA DE STATUS: Apenas alunos com status ativo participam da chamada
            if (s.status !== 'CURSANDO' && s.status !== 'ATIVO') return false;

            return s.unit === activeUnit &&
                sGrade === attendanceGrade &&
                sClass === attendanceClass &&
                (!attendanceShift || s.shift === attendanceShift);
        }).sort((a, b) => a.name.localeCompare(b.name));
        setAttendanceStudents(studentsInClass);
        setAttendanceSaved(false);

        // ID Includes Discipline now
        const recordId = `${attendanceDate}_${activeUnit}_${attendanceGrade}_${attendanceClass}_${attendanceSubject}`;
        const existingRecord = attendanceRecords.find(r => r.id === recordId);
        
        // Calculate expected lessons from schedule
        const dateObj = new Date(attendanceDate + 'T00:00:00');
        const dayOfWeek = dateObj.getDay();
        const finalGradeId = resolveGradeId(attendanceGrade);
        const matchingSchedule = (classSchedules || []).find(s => {
            if (s.dayOfWeek !== dayOfWeek) return false;
            const sGradeId = resolveGradeId(s.grade);
            if (sGradeId !== finalGradeId) return false;
            if (attendanceClass && normalizeClass(s.class) !== normalizeClass(attendanceClass)) return false;
            if (attendanceShift && normalizeShift(s.shift) !== normalizeShift(attendanceShift)) return false;
            return true;
        });
        let scheduledLessons = 1;
        if (matchingSchedule?.items) {
            const normalizedSubj = attendanceSubject.trim().toLowerCase();
            scheduledLessons = matchingSchedule.items.filter((item: any) =>
                (item.subject || '').trim().toLowerCase() === normalizedSubj
            ).length || 1;
        }

        if (existingRecord) {
            setStudentStatuses(existingRecord.studentStatus);
            setAttendanceLessonCount(existingRecord.lessonCount || scheduledLessons);
            setStudentAbsenceOverrides(existingRecord.studentAbsenceCount || {});
        }
        else {
            const defaultStatuses: Record<string, AttendanceStatus> = {};
            studentsInClass.forEach(s => { defaultStatuses[s.id] = AttendanceStatus.PRESENT; });
            setStudentStatuses(defaultStatuses);
            setAttendanceLessonCount(scheduledLessons);
            setStudentAbsenceOverrides({});
        }
        setIsAttendanceLoading(false);
    };

    const handleStatusChange = (studentId: string, status: AttendanceStatus) => {
        setStudentStatuses(prev => ({ ...prev, [studentId]: status }));
        // Reset override if changing back to Present
        if (status === AttendanceStatus.PRESENT) {
            setStudentAbsenceOverrides(prev => {
                const next = { ...prev };
                delete next[studentId];
                return next;
            });
        }
    };

    const handleIndividualAbsenceChange = (studentId: string, count: number) => {
        setStudentAbsenceOverrides(prev => ({ ...prev, [studentId]: count }));
        // If count > 0, make sure status is ABSENT
        if (count > 0) {
            setStudentStatuses(prev => ({ ...prev, [studentId]: AttendanceStatus.ABSENT }));
        } else {
            setStudentStatuses(prev => ({ ...prev, [studentId]: AttendanceStatus.PRESENT }));
        }
    };

    const handleSaveAttendance = async () => {
        if (attendanceStudents.length === 0) return;
        setIsAttendanceSaving(true);

        // 1. Save the Attendance Record
        const recordId = `${attendanceDate}_${activeUnit}_${attendanceGrade}_${attendanceClass}_${attendanceSubject}`;
        const existingRecord = attendanceRecords.find(r => r.id === recordId);
        const excusedStatuses: Record<string, boolean> = { ...(existingRecord?.studentExcusedAbsences || {}) };
        const excusedReasons: Record<string, string> = { ...(existingRecord?.studentExcusedReasons || {}) };
        
        Object.keys(studentStatuses).forEach(sId => {
            if (studentStatuses[sId] === AttendanceStatus.PRESENT) {
                delete excusedStatuses[sId];
                delete excusedReasons[sId];
            }
        });

        const record: AttendanceRecord = {
            id: recordId,
            date: attendanceDate,
            unit: activeUnit as SchoolUnit,
            gradeLevel: attendanceGrade,
            schoolClass: attendanceClass,
            teacherId: teacher.id,
            teacherName: teacher.name,
            discipline: attendanceSubject,
            studentStatus: studentStatuses,
            lessonCount: attendanceLessonCount,
            studentAbsenceCount: studentAbsenceOverrides,
            studentExcusedAbsences: excusedStatuses,
            studentExcusedReasons: excusedReasons
        };

        try {
            await onSaveAttendance(record);
            setAttendanceSaved(true);

            // 2. TRIGGER: Synchronize Absences to 'Grades' Collection
            const [yearStr] = attendanceDate.split('-');
            const yearNum = Number(yearStr);
            const currentSchoolYear = getCurrentSchoolYear();

            // Determine Bimester
            const targetBimester = getDynamicBimester(attendanceDate, academicSettings);

            if (targetBimester && yearNum === currentSchoolYear) {
                const bimesterKey = `bimester${targetBimester}` as keyof GradeEntry['bimesters'];
                const otherRecords = attendanceRecords.filter(r => r.id !== recordId && r.discipline === attendanceSubject);
                const allRelevantRecords = [...otherRecords, record];

                const updates: Promise<void>[] = [];

                // Busca em lote apenas os documentos de notas dos alunos desta turma (1 consulta por lote de 30)
                const classGradesMap = new Map<string, GradeEntry>();
                const studentIds = attendanceStudents.map(s => s.id);
                for (let i = 0; i < studentIds.length; i += 30) {
                    const snap = await db.collection('grades')
                        .where('studentId', 'in', studentIds.slice(i, i + 30))
                        .get();
                    snap.docs.forEach(d => {
                        const data = { id: d.id, ...d.data() } as GradeEntry;
                        if (data.subject === attendanceSubject) {
                            const prev = classGradesMap.get(data.studentId);
                            if (!prev || (data.lastUpdated || '') > (prev.lastUpdated || '')) {
                                classGradesMap.set(data.studentId, data);
                            }
                        }
                    });
                }

                for (const student of attendanceStudents) {
                    // Calculate Total Absences for this Student/Bimester
                    let totalAbsences = 0;
                    allRelevantRecords.forEach(r => {
                        if (r.studentStatus[student.id] === AttendanceStatus.ABSENT) {
                            if (getDynamicBimester(r.date, academicSettings) === targetBimester) {
                                // STRICT SYNC: Only count if it's a valid school day
                                const scheduled = isClassScheduled(
                                    r.date,
                                    r.discipline,
                                    classSchedules || [],
                                    calendarEvents || [],
                                    r.unit,
                                    r.gradeLevel,
                                    r.schoolClass
                                );

                                if (scheduled) {
                                    const individualCount = r.studentAbsenceCount?.[student.id];
                                    totalAbsences += individualCount !== undefined ? individualCount : (r.lessonCount || 1);
                                }
                            }
                        }
                    });

                    // Atualiza apenas o campo de faltas para nunca sobrescrever notas lançadas
                    const existingGrade = classGradesMap.get(student.id);
                    const currentFaltas = existingGrade?.bimesters?.[bimesterKey]?.faltas ?? 0;
                    if (currentFaltas === totalAbsences) continue;

                    if (existingGrade) {
                        updates.push(
                            db.collection('grades').doc(existingGrade.id).update({
                                [`bimesters.${bimesterKey}.faltas`]: totalAbsences
                            })
                        );
                    } else if (totalAbsences > 0) {
                        const baseBimesters = {
                            bimester1: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                            bimester2: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                            bimester3: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                            bimester4: { nota: null, recuperacao: null, media: -1, faltas: 0 }
                        };
                        baseBimesters[bimesterKey].faltas = totalAbsences;
                        const finalData = calculateFinalData(baseBimesters, null, isYearFinished);
                        const gradeToSave: GradeEntry = {
                            id: `grade-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                            studentId: student.id,
                            subject: attendanceSubject,
                            bimesters: baseBimesters,
                            recuperacaoFinal: null,
                            ...finalData,
                            lastUpdated: new Date().toISOString()
                        };
                        updates.push(onSaveGrade(gradeToSave, true));
                    }
                }

                if (updates.length > 0) {
                    await Promise.all(updates);
                }
            }

            alert('Chamada salva e boletins atualizados com sucesso!');
        } catch (error) {
            console.error("Erro ao salvar chamada:", error);
            alert("Erro ao salvar chamada.");
        } finally {
            setIsAttendanceSaving(false);
        }
    };

    const handleDeleteAttendance = async () => {
        const recordId = `${attendanceDate}_${activeUnit}_${attendanceGrade}_${attendanceClass}_${attendanceSubject}`;
        const existingRecord = attendanceRecords.find(r => r.id === recordId);

        if (!existingRecord) return;
        if (!window.confirm("ATENÇÃO: Deseja realmente excluir esta chamada? Esta ação é irreversível e atualizará os boletins dos alunos.")) return;

        setIsAttendanceSaving(true);
        try {
            if (onDeleteAttendance) {
                await onDeleteAttendance(recordId);

                // SYNC BULLETIN: Recalculate absences excluding the deleted record
                const [yearStr] = attendanceDate.split('-');
                const yearNum = Number(yearStr);
                const currentSchoolYear = getCurrentSchoolYear();
                const targetBimester = getDynamicBimester(attendanceDate, academicSettings);

                if (targetBimester && yearNum === currentSchoolYear) {
                    const bimesterKey = `bimester${targetBimester}` as keyof GradeEntry['bimesters'];
                    const updates: Promise<void>[] = [];

                    // Filter only students affected (who had an absence in this record)
                    const affectedStudents = attendanceStudents.filter(s => existingRecord.studentStatus[s.id] === AttendanceStatus.ABSENT);

                    const affectedGradesMap = new Map<string, GradeEntry>();
                    const affectedIds = affectedStudents.map(s => s.id);
                    for (let i = 0; i < affectedIds.length; i += 30) {
                        const snap = await db.collection('grades')
                            .where('studentId', 'in', affectedIds.slice(i, i + 30))
                            .get();
                        snap.docs.forEach(d => {
                            const data = { id: d.id, ...d.data() } as GradeEntry;
                            if (data.subject === attendanceSubject) {
                                const prev = affectedGradesMap.get(data.studentId);
                                if (!prev || (data.lastUpdated || '') > (prev.lastUpdated || '')) {
                                    affectedGradesMap.set(data.studentId, data);
                                }
                            }
                        });
                    }

                    for (const student of affectedStudents) {
                        const existingGrade = affectedGradesMap.get(student.id);
                        if (!existingGrade) continue;

                        // Calculate totals excluding the current recordId
                        const otherRecords = attendanceRecords.filter(r => r.id !== recordId && r.discipline === attendanceSubject);

                        let totalAbsences = 0;
                        otherRecords.forEach(r => {
                            if (r.studentStatus[student.id] === AttendanceStatus.ABSENT) {
                                if (getDynamicBimester(r.date, academicSettings) === targetBimester) {
                                    // STRICT SYNC: Only count if it's a valid school day
                                    const scheduled = isClassScheduled(
                                        r.date,
                                        r.discipline,
                                        classSchedules || [],
                                        calendarEvents || [],
                                        r.unit,
                                        r.gradeLevel,
                                        r.schoolClass
                                    );

                                    if (scheduled) {
                                        const individualCount = r.studentAbsenceCount?.[student.id];
                                        totalAbsences += individualCount !== undefined ? individualCount : (r.lessonCount || 1);
                                    }
                                }
                            }
                        });

                        // Atualiza somente o campo de faltas para nunca sobrescrever notas
                        updates.push(
                            db.collection('grades').doc(existingGrade.id).update({
                                [`bimesters.${bimesterKey}.faltas`]: totalAbsences
                            })
                        );
                    }

                    if (updates.length > 0) {
                        await Promise.all(updates);
                    }
                }
            }
            // Reset to clean state for this selection
            loadAttendance();
        } catch (error) {
            console.error("Erro ao excluir chamada:", error);
            alert("Erro ao excluir chamada.");
        } finally {
            setIsAttendanceSaving(false);
        }
    };



    const handleReplySubmit = async (ticketId: string) => {
        if (!replyText.trim()) return;
        setIsSendingReply(true);

        try {
            const ticketRef = db.collection('tickets_pedagogicos').doc(ticketId);
            const timestamp = new Date().toISOString();

            // 1. Update Ticket
            await ticketRef.update({
                response: replyText,
                responseTimestamp: timestamp,
                status: TicketStatus.ANSWERED,
                responderName: teacher.name // Save teacher name
            });

            // 2. Create Notification for Student
            // 2. Create Notification for Student
            const ticket = tickets.find(t => t.id === ticketId);
            if (ticket) {
                const notification: AppNotification = {
                    id: `notif-${Date.now()}`,
                    studentId: ticket.studentId,
                    title: 'Dúvida Respondida',
                    message: `O professor ${teacher.name} respondeu sua dúvida em ${getSubjectLabel(ticket.subject, academicSubjects)}.`,
                    timestamp: timestamp,
                    read: false
                };
                await db.collection('notifications').add(notification);

                // 3. [NEW] Duplicate to SchoolMessages (Fale com a Escola) - ONLY for Early Childhood
                // Logic moved to StudentDashboard frontend merging for better UX

            }



            setReplyingTicketId(null);
            setReplyText('');
            alert("Resposta enviada com sucesso!");
        } catch (error) {
            console.error("Erro ao responder ticket:", error);
            alert("Erro ao enviar resposta. Tente novamente.");
        } finally {
            setIsSendingReply(false);
        }
    };

    const getBimesterDataDisplay = () => { if (!currentGradeData || selectedStage === 'recuperacaoFinal') return null; const key = selectedStage.replace('_rec', '') as keyof GradeEntry['bimesters']; return currentGradeData.bimesters[key]; }
    const getAnnualMediaValue = () => {
        if (!currentGradeData) return -1;
        const bimesters = currentGradeData.bimesters;
        const bimesterMedias = [
            bimesters.bimester1.media,
            bimesters.bimester2.media,
            bimesters.bimester3.media,
            bimesters.bimester4.media,
        ];
        const validMedias = bimesterMedias.filter(m => m !== undefined && m !== null && m >= 0) as number[];
        
        if (validMedias.length === 0) {
            return -1;
        }
        
        const totalMedias = validMedias.reduce((sum, current) => sum + current, 0);
        return parseFloat((totalMedias / 4).toFixed(1));
    };
    const getAnnualMediaDisplay = () => !currentGradeData ? '-' : formatGrade(getAnnualMediaValue());
    const isRecoveryMode = selectedStage.includes('_rec') && selectedStage !== 'recuperacaoFinal';
    const isAnnualMediaPassing = getAnnualMediaValue() >= 7;

    const pendingTicketsCount = tickets.filter(t => t.status === TicketStatus.PENDING).length;

    // Calculate unread notifications count
    const unreadNotifications = useMemo(() => {
        return notifications.filter(n => !n.read).length;
    }, [notifications]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setMaterialFile(e.target.files[0]);
        }
    };

    const handleUploadMaterial = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validação básica
        // Para Ed. Infantil, subject não é obrigatório na UI, usamos fallback
        const isSubjectValid = isEarlyChildhoodTeacher ? true : !!materialSubject;

        if (!materialFile || !materialTitle || !materialGrade || !isSubjectValid) {
            alert("Preencha todos os campos e selecione um arquivo.");
            return;
        }

        if (!materialShift) {
            alert("Por favor, selecione o Turno.");
            return;
        }

        setIsUploading(true);
        setUploadProgress(0);
        setUploadError(null);

        console.log("Iniciando processo de upload (v2)...");

        try {
            // 1. Sanitize filename
            const sanitizedFilename = materialFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');

            // 2. Define Path (Modular)
            const storagePath = `materials/${activeUnit}/${materialShift}/${materialGrade}/${materialClass}/${Date.now()}_${sanitizedFilename}`;
            console.log("Caminho Modular:", storagePath);

            // 3. Upload with uploadBytesResumable (Modular SDK)
            const storageV9 = getStorage();
            const storageRef = ref(storageV9, storagePath);
            const uploadTask = uploadBytesResumable(storageRef, materialFile);

            console.log("Iniciando Upload Resumable...");

            // Aguardar conclusão com monitoramento
            await new Promise<void>((resolve, reject) => {
                uploadTask.on('state_changed',
                    (snapshot) => {
                        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                        setUploadProgress(progress);
                        console.log('Upload is ' + progress + '% done');
                    },
                    (error) => {
                        console.error("ERRO UPLOAD (OnChanged):", error);
                        reject(error);
                    },
                    async () => {
                        // Sucesso
                        try {
                            const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
                            console.log("URL Final:", downloadUrl);

                            // Salvar no Firestore
                            const newMaterial: ClassMaterial = {
                                id: `mat-${Date.now()}`,
                                title: materialTitle,
                                url: downloadUrl,
                                filename: sanitizedFilename,
                                teacherId: teacher.id,
                                teacherName: teacher.name,
                                subject: isEarlyChildhoodTeacher ? 'general_early_childhood' : materialSubject,
                                unit: activeUnit as SchoolUnit,
                                gradeLevel: materialGrade,
                                schoolClass: materialClass,
                                shift: normalizeShift(materialShift),
                                timestamp: new Date().toISOString()
                            };

                            await db.collection('materials').doc(newMaterial.id).set(newMaterial);
                            resolve();
                        } catch (err) {
                            reject(err);
                        }
                    }
                );
            });

            // 4. Limpar Form e Finalizar
            setMaterialFile(null);
            setMaterialTitle('');
            setUploadProgress(0);
            alert("Material enviado com sucesso!");

        } catch (error: any) {
            console.error("ERRO NO UPLOAD:", error);

            let errorMessage = `Erro: ${error.message}`;

            if (error.code === 'storage/unauthorized') {
                errorMessage = "Permissão negada (Storage Rules). Verifique se você está logado e se as regras permitem.";
            } else if (error.code === 'storage/canceled') {
                errorMessage = "Upload cancelado.";
            } else if (error.code === 'storage/unknown') {
                errorMessage = `Erro desconhecido (${error.code}).`;
            }

            setUploadError(errorMessage);
            alert(`FALHA: ${errorMessage}`);

        } finally {
            setIsUploading(false);
        }
    };

    const handleDeleteMaterial = async (material: ClassMaterial) => {
        if (!window.confirm("Tem certeza que deseja excluir este material?")) return;

        try {
            // 1. Delete from Firestore
            await db.collection('materials').doc(material.id).delete();

            // 2. Try delete from Storage (might fail if file moved, but firestore is priority)
            if (material.url) {
                try {
                    const fileRef = storage.refFromURL(material.url);
                    await fileRef.delete();
                } catch (err) {
                    console.warn("Erro ao deletar arquivo do storage (pode já ter sido removido):", err);
                }
            }

            alert("Material removido.");
        } catch (error) {
            console.error("Erro ao deletar material:", error);
            alert("Erro ao deletar material.");
        }
    };

    const handleDeleteExamGuide = async (guide: ExamGuide) => {
        if (!window.confirm("Tem certeza que deseja excluir este roteiro de prova?")) return;

        try {
            // 1. Delete from Firestore
            await db.collection('exam_guides').doc(guide.id).delete();

            // 2. Try delete from Storage if exists
            if (guide.fileUrl) {
                try {
                    const fileRef = storage.refFromURL(guide.fileUrl);
                    await fileRef.delete();
                } catch (err) {
                    console.warn("Erro ao deletar arquivo do storage:", err);
                }
            }
            alert("Roteiro excluído com sucesso.");
        } catch (error) {
            console.error("Erro ao excluir roteiro:", error);
            alert("Erro ao excluir roteiro.");
        }
    };

    const handleDeleteAgenda = async (agenda: DailyAgenda) => {
        if (!window.confirm("Tem certeza que deseja excluir esta agenda?")) return;

        try {
            await db.collection('daily_agenda').doc(agenda.id).delete();
            alert("Agenda removida.");
        } catch (error) {
            console.error("Erro ao deletar agenda:", error);
            alert("Erro ao deletar agenda.");
        }
    };

    const handleEditAgenda = (agenda: DailyAgenda) => {
        setEditingAgendaId(agenda.id);
        setAgendaDate(agenda.date);
        setAgendaSubject(agenda.subject || '');
        setAgendaGrade(agenda.gradeLevel);
        setAgendaShift(agenda.shift || '');
        setAgendaClass(agenda.schoolClass || 'A');
        setContentInClass(agenda.contentInClass);
        setHomework(agenda.homework || '');

        // Scroll to form (for mobile)
        if (window.innerWidth < 768) {
            setTimeout(() => {
                const formElement = document.getElementById('agenda-form');
                formElement?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }
    };

    const handleCancelEditAgenda = () => {
        setEditingAgendaId(null);
        setAgendaDate(new Date().toLocaleDateString('en-CA'));
        // If teacher has only one subject/grade, let the useEffect handle re-selection,
        // but for now, clear it to be safe.
        setAgendaSubject('');
        setAgendaGrade('');
        setAgendaShift('');
        setAgendaClass('A');
        setContentInClass('');
        setHomework('');
    };


    const handleEditExamGuide = (guide: ExamGuide) => {
        setEditingGuideId(guide.id);
        setExamTitle(guide.title);
        setExamDate(guide.examDate);
        setExamSubject(guide.subject);
        setExamGrade(guide.gradeLevel);
        setExamShift(guide.shift || '');
        setExamClass(guide.schoolClass);
        setExamContent(guide.content);
        setExamFile(null); // Reset file input, user must re-upload if they want to change it

        // Scroll to form (for mobile)
        if (window.innerWidth < 768) {
            setTimeout(() => {
                const formElement = document.getElementById('exam-guide-form');
                formElement?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
        }
    };

    const handleCancelEditExam = () => {
        setEditingGuideId(null);
        setExamTitle('');
        setExamDate('');
        setExamSubject('');
        setExamGrade('');
        setExamShift('');
        setExamClass('A');
        setExamContent('');
        setExamFile(null);
    };

    // --- HANDLERS PARA AGENDA E ROTEIROS ---
    const handleSaveAgenda = async (e: React.FormEvent) => {
        e.preventDefault();

        // Validation: Subject is optional for Early Childhood
        const isSubjectValid = isEarlyChildhoodTeacher ? true : !!agendaSubject;

        if (!isSubjectValid || !agendaGrade || !agendaShift || !agendaClass || !contentInClass || !agendaDate) {
            alert("Preencha todos os campos obrigatórios.");
            return;
        }

        setIsSavingAgenda(true);
        try {
            const agendaId = editingAgendaId || `agenda-${Date.now()}`;
            const agendaTimestamp = editingAgendaId 
                ? teacherAgendas.find(a => a.id === editingAgendaId)?.timestamp || new Date().toISOString()
                : new Date().toISOString();

            const newAgenda: DailyAgenda = {
                id: agendaId,
                teacherId: teacher.id,
                teacherName: teacher.name,
                gradeLevel: agendaGrade,
                schoolClass: agendaClass,
                shift: normalizeShift(agendaShift),
                subject: isEarlyChildhoodTeacher ? 'general_early_childhood' : agendaSubject,
                date: agendaDate,
                contentInClass,
                homework,
                timestamp: agendaTimestamp,
                unit: activeUnit as SchoolUnit
            };

            await db.collection('daily_agenda').doc(agendaId).set(newAgenda);
            alert(editingAgendaId ? "Agenda atualizada com sucesso!" : "Agenda salva com sucesso!");

            // Limpar campos
            handleCancelEditAgenda();
        } catch (error) {
            console.error("Erro ao salvar agenda:", error);
            alert("Erro ao salvar agenda.");
        } finally {
            setIsSavingAgenda(false);
        }
    };


    const handleSaveExamGuide = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!examSubject || !examGrade || !examShift || !examClass || !examDate || !examTitle || !examContent) {
            alert("Preencha todos os campos obrigatórios.");
            return;
        }

        setIsSavingExam(true);
        try {
            let fileUrl: string | null = null;
            let fileName: string | null = null;

            // If editing, preserve existing file info if no new file uploaded
            if (editingGuideId) {
                const existing = examGuidesList.find(g => g.id === editingGuideId);
                if (existing) {
                    fileUrl = existing.fileUrl;
                    fileName = existing.fileName;
                }
            }

            if (examFile) {
                // Determine path based on teacher info
                const storageRef = storage.ref();
                const sanitizedFilename = examFile.name.replace(/[^a-zA-Z0-9.-]/g, '_');
                // Use a consistent path structure. 
                // Consider deleting old file if it exists and is different? 
                // For simplicity, just upload new one.
                const fileRef = storageRef.child(`exam_guides/${teacher.id}/${Date.now()}_${sanitizedFilename}`);

                await fileRef.put(examFile);
                fileUrl = await fileRef.getDownloadURL();
                fileName = examFile.name;
            }

            const guideId = editingGuideId || `exam-${Date.now()}`;

            const newGuide: ExamGuide = {
                id: guideId,
                teacherId: teacher.id,
                teacherName: teacher.name,
                gradeLevel: examGrade,
                schoolClass: examClass,
                shift: normalizeShift(examShift),
                subject: examSubject,
                examDate,
                title: examTitle,
                content: examContent,
                timestamp: new Date().toISOString(),
                unit: activeUnit as SchoolUnit,
                fileUrl,
                fileName
            };

            await db.collection('exam_guides').doc(guideId).set(newGuide); // Use set to create or overwrite

            alert(editingGuideId ? "Roteiro atualizado com sucesso!" : "Roteiro de prova salvo com sucesso!");

            // Limpar campos
            handleCancelEditExam();

        } catch (error) {
            console.error("Erro ao salvar roteiro:", error);
            alert("Erro ao salvar roteiro.");
        } finally {
            setIsSavingExam(false);
        }
    };

    const handleMarkAllAsRead = async () => {
        if (!onDeleteNotification || !notifications) return;
        const unread = notifications.filter(n => !n.read);
        if (unread.length === 0) return;
        
        await Promise.all(unread.map(n => onDeleteNotification(n.id)));
        setShowNotifications(false);
    };

    return (
        <div className="min-h-screen bg-gray-100 flex justify-center md:items-center md:py-8 md:px-4 p-0 font-sans">
            <div className={`w-full bg-white md:rounded-3xl rounded-none shadow-2xl overflow-hidden relative min-h-screen md:min-h-[600px] flex flex-col transition-all duration-500 ease-in-out ${activeTab === 'menu' ? 'max-w-md' : activeTab === 'announcements' ? 'max-w-xl' : 'max-w-5xl'}`}>

                {/* Minimal Header Bar */}
                <div className="flex items-center justify-between p-4 border-b border-gray-200 bg-white shrink-0">
                    <div className="flex items-center gap-3">
                        {activeTab !== 'menu' && (
                            <button
                                onClick={() => handleTabChange('menu')}
                                className="p-2 hover:bg-gray-100 rounded-full transition-colors text-gray-600"
                            >
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                            </button>
                        )}

                        <div className="flex-1 flex flex-col items-center">
                        </div>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                            <span className="font-medium text-gray-800">{teacher.name}</span>
                            <span className="w-1 h-1 rounded-full bg-gray-300"></span>
                            <span className="text-xs">{UNIT_LABELS[activeUnit as SchoolUnit] || activeUnit}</span>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="relative">
                            <button
                                onClick={() => setShowNotifications(!showNotifications)}
                                className="p-2 text-gray-600 hover:text-gray-800 transition-colors relative hover:bg-gray-100 rounded-full"
                            >
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"></path></svg>
                                {unreadNotifications > 0 && (
                                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold min-w-[20px] h-[20px] px-1 flex items-center justify-center rounded-full border-2 border-white shadow-sm transform scale-100">
                                        {unreadNotifications}
                                    </span>
                                )}
                            </button>
                            {showNotifications && (
                                <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-2xl border border-gray-100 z-50 overflow-hidden ring-1 ring-black ring-opacity-5 text-left">
                                    <div className="p-3 bg-blue-50 border-b border-blue-100 flex justify-between items-center">
                                        <div className="flex items-center gap-2">
                                            <h4 className="font-bold text-blue-900 text-sm">Notificações</h4>
                                            {unreadNotifications > 0 && (
                                                <button 
                                                    onClick={handleMarkAllAsRead} 
                                                    className="text-[10px] bg-blue-100 hover:bg-blue-200 text-blue-800 px-2 py-0.5 rounded font-medium transition-colors"
                                                    title="Marcar todas como lidas"
                                                >
                                                    Marcar todas como lidas
                                                </button>
                                            )}
                                        </div>
                                        <button onClick={() => setShowNotifications(false)} className="text-gray-400 hover:text-gray-600">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                        </button>
                                    </div>
                                    <div className="max-h-60 overflow-y-auto">
                                        {pendingTicketsCount > 0 && (
                                            <div
                                                className="p-3 border-b border-orange-100 bg-orange-50 hover:bg-orange-100 cursor-pointer flex justify-between items-center"
                                                onClick={() => {
                                                    if (onDeleteNotification) {
                                                        // Mark all "Nova Dúvida" notifications as read (delete them)
                                                        const doubtNotifs = notifications.filter(n => (n.title.toLowerCase().includes('dúvida') || n.title.toLowerCase().includes('nova dúvida')));
                                                        doubtNotifs.forEach(n => onDeleteNotification(n.id));
                                                    }
                                                    setActiveTab('tickets');
                                                    setShowNotifications(false);
                                                }}
                                            >
                                                <div>
                                                    <span className="font-bold text-xs text-orange-800">Dúvidas Pendentes</span>
                                                    <p className="text-[10px] text-orange-600 line-clamp-1">Você tem {pendingTicketsCount} {pendingTicketsCount === 1 ? 'dúvida' : 'dúvidas'} para responder.</p>
                                                </div>
                                                <div className="bg-orange-600 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                                                    {pendingTicketsCount}
                                                </div>
                                            </div>
                                        )}
                                        {notifications.length > 0 ? (
                                            notifications.map(n => (
                                                <div
                                                    key={n.id}
                                                    className={`p-3 border-b border-gray-50 hover:bg-gray-50 cursor-pointer ${!n.read ? 'bg-blue-50/30' : ''}`}
                                                    onClick={() => {
                                                        if (onDeleteNotification) onDeleteNotification(n.id);

                                                        // Smart Navigation: Pre-select student
                                                        if (n.studentId) {
                                                            const student = students.find(s => s.id === n.studentId);
                                                            if (student) {
                                                                setSearchTerm(''); // Clear search to ensure student is visible
                                                                setSelectedStudent(student);
                                                                // Auto-set filters to match student context
                                                                setFilterGrade(student.gradeLevel);
                                                                setFilterShift(student.shift);
                                                                // activeUnit is derived from teacher.unit, so no need/way to set it
                                                            }
                                                        }

                                                        const titleLower = n.title.toLowerCase();
                                                        const messageLower = n.message.toLowerCase();

                                                        if (titleLower.includes('dúvida') || titleLower.includes('pergunta') || messageLower.includes('dúvida')) {
                                                            setActiveTab('tickets');
                                                        } else if (titleLower.includes('nota') || titleLower.includes('aprovação') || messageLower.includes('aprovada')) {
                                                            setActiveTab('grades');
                                                        } else if (titleLower.includes('material') || messageLower.includes('material')) {
                                                            setActiveTab('materials');
                                                        }

                                                        setShowNotifications(false);
                                                    }}
                                                >
                                                    <div className="flex justify-between items-start mb-1">
                                                        <span className="font-bold text-xs text-gray-800">{n.title}</span>
                                                        <span className="text-[10px] text-gray-400">{new Date(n.timestamp).toLocaleDateString()}</span>
                                                    </div>
                                                    <p className="text-xs text-gray-600 line-clamp-2">{n.message}</p>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="p-4 text-center text-gray-500 text-xs italic">
                                                Nenhuma notificação.
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                        <Button variant="secondary" onClick={onLogout} className="text-sm font-semibold py-1.5 px-4">
                            Sair
                        </Button>
                    </div>
                </div>

                <div className="p-4 md:p-6 flex-1 flex flex-col">

                    {/* MENU VIEW */}
                    {activeTab === 'menu' && (
                        <div className="animate-fade-in-up flex flex-col h-full justify-between w-full">
                            <div className="space-y-6">
                                <div className="flex items-center gap-2 mb-10 pl-2">
                                    <div className="h-10 w-auto shrink-0">
                                        <SchoolLogo className="!h-full w-auto" />
                                    </div>
                                    <div className="flex flex-col justify-center">
                                        <span className="text-[9px] text-orange-600 font-bold uppercase tracking-[0.15em] leading-none mb-1">Aplicativo</span>
                                        <h1 className="text-lg font-bold text-blue-950 tracking-tight leading-none">Meu Expansivo</h1>
                                        <span className="text-[9px] text-blue-950/60 font-bold uppercase tracking-wider leading-none mt-1">Portal do Professor</span>
                                    </div>
                                </div>
                                <div className="text-left pb-4">
                                    <p className="text-gray-500 text-sm">Selecione uma opção para gerenciar suas atividades.</p>
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <button
                                        onClick={() => handleTabChange('announcements')}
                                        className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                                    >
                                        <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                            <Bell className="w-7 h-7 text-blue-950" />
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-sm text-center">Comunicados</h3>
                                    </button>
                                    {!isMusicTeacher && (
                                        <button
                                            onClick={() => handleTabChange('grades')}
                                            className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                        >
                                            <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                                <svg className="w-7 h-7 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>
                                            </div>
                                            <h3 className="font-bold text-gray-800 text-sm text-center">
                                                {isEarlyChildhoodTeacher ? 'Relatório de Desenvolvimento' : 'Lançar Notas'}
                                            </h3>
                                        </button>
                                    )}

                                    {!isEarlyChildhoodTeacher && !isMusicTeacher && (
                                        <button
                                            onClick={() => handleTabChange('attendance')}
                                            className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                        >
                                            <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                                <ClipboardCheck className="w-7 h-7 text-blue-950" />
                                            </div>
                                            <h3 className="font-bold text-gray-800 text-sm text-center">Chamada Diária</h3>
                                        </button>
                                    )}

                                    {isMediaAuthorizedTeacher && (
                                        <button
                                            onClick={() => handleTabChange('media_gallery')}
                                            className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                        >
                                            <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                                <svg className="w-7 h-7 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                                            </div>
                                            <h3 className="font-bold text-gray-800 text-sm text-center">Galeria de Mídia</h3>
                                        </button>
                                    )}

                                    {!isEarlyChildhoodTeacher && (
                                        <button
                                            onClick={() => handleTabChange('tickets')}
                                            className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                                        >
                                            {/* Global Style for File Inputs removed - using Tailwind file: modifier instead */}
                                            <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                                <HelpCircle className="w-7 h-7 text-blue-950" />
                                            </div>
                                            <h3 className="font-bold text-gray-800 text-sm text-center">Dúvidas dos Alunos</h3>
                                        </button>
                                    )}

                                    {/* MENU: MENSAGENS DOS ALUNOS (NEW) */}
                                    <button
                                        onClick={() => handleTabChange('messages')}
                                        className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square relative"
                                    >
                                        <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                            <MessageCircle className="w-7 h-7 text-blue-950" />
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-sm text-center">Mensagens dos Alunos</h3>
                                    </button>

                                    <button
                                        onClick={() => handleTabChange('materials')}
                                        className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                    >
                                        <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                            <svg className="w-7 h-7 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg>
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-sm text-center">Materiais de Aula</h3>
                                    </button>

                                    <button
                                        onClick={() => handleTabChange('agenda')}
                                        className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                    >
                                        <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                            <svg className="w-7 h-7 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-sm text-center">Agenda Diária</h3>
                                    </button>

                                    <button
                                        onClick={() => handleTabChange('calendar')}
                                        className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                    >
                                        <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                            <Calendar className="w-7 h-7 text-blue-950" />
                                        </div>
                                        <h3 className="font-bold text-gray-800 text-sm text-center">Calendário Escolar</h3>
                                    </button>

                                    {!isEarlyChildhoodTeacher && !isMusicTeacher && (
                                        <button
                                            onClick={() => handleTabChange('exam_guides')}
                                            className="flex flex-col items-center justify-center p-6 bg-white border border-gray-200 rounded-xl shadow-sm hover:border-blue-950 hover:shadow-md transition-all group aspect-square"
                                        >
                                            <div className="w-12 h-12 bg-blue-50 rounded-full flex items-center justify-center mb-3 group-hover:bg-blue-100 transition-colors">
                                                <svg className="w-7 h-7 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                                            </div>
                                            <h3 className="font-bold text-gray-800 text-sm text-center">Roteiros de Prova</h3>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* CONTEÚDO TAB: GALERIA DE MÍDIA */}
                    {activeTab === 'media_gallery' && isMediaAuthorizedTeacher && (
                        <TeacherMediaGallery 
                            teacher={teacher}
                            academicGrades={academicGrades}
                            loadingAcademic={loadingAcademic}
                            activeUnit={activeUnit}
                            academicSubjects={academicSubjects}
                        />
                    )}

                    {activeTab === 'announcements' && <TeacherAnnouncementsView announcements={announcements} teacher={teacher} />}

                    {/* CONTEÚDO TAB: MATERIAIS */}
                    {activeTab === 'materials' && (
                        <div className="flex flex-col md:flex-row space-y-6 md:space-y-0 md:space-x-6">
                            {/* FORMULÁRIO DE UPLOAD */}
                            <div className="w-full md:w-1/3 p-6 border rounded-lg shadow-md bg-white">
                                <h2 className="text-xl font-bold mb-4 text-blue-950 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-50 rounded-full flex items-center justify-center">
                                        <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg>
                                    </div>
                                    Enviar Material
                                </h2>
                                {/* Force pointer cursor for file inputs */}
                                <style>{`
                                    input[type="file"]::file-selector-button { cursor: pointer; transition: background-color 0.2s; }
                                    input[type="file"]::-webkit-file-upload-button { cursor: pointer; transition: background-color 0.2s; }
                                `}</style>
                                <form onSubmit={handleUploadMaterial} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Título do Material</label>
                                        <input
                                            type="text"
                                            value={materialTitle}
                                            onChange={(e) => setMaterialTitle(e.target.value)}
                                            placeholder="Ex: Lista de Exercícios - Fixação"
                                            className="w-full p-2 border border-gray-300 rounded focus:ring-blue-950 focus:border-blue-950"
                                            required
                                        />
                                    </div>
                                    {!isEarlyChildhoodTeacher && (
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Disciplina</label>
                                            <select value={materialSubject} onChange={(e) => setMaterialSubject(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required={!isEarlyChildhoodTeacher}>
                                                <option value="">Selecione...</option>
                                                {filteredSubjectsForMaterials.map(subject => (<option key={subject} value={subject as string}>{getSubjectLabel(subject as string, academicSubjects)}</option>))}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Série</label>
                                        <select value={materialGrade} onChange={(e) => setMaterialGrade(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                            <option value="">Selecione...</option>
                                            {loadingAcademic ? (
                                                <option>Carregando...</option>
                                            ) : (
                                                filteredGrades.map((grade) => (<option key={grade.id} value={grade.name}>{grade.name}</option>))
                                            )}
                                        </select>
                                    </div>
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Turno</label>
                                            <select value={materialShift} onChange={(e) => setMaterialShift(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                <option value="">Selecione...</option>
                                                {availableShifts.map(value => (
                                                    <option key={value} value={value}>{SHIFT_LABELS[value]}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Turma</label>
                                            <select value={materialClass} onChange={(e) => setMaterialClass(e.target.value as SchoolClass)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                {SCHOOL_CLASSES_LIST.map((cls) => (<option key={cls} value={cls}>{cls}</option>))}
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Arquivo (PDF)</label>
                                        <input
                                            type="file"
                                            accept="application/pdf"
                                            onChange={handleFileChange}
                                            className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-200 file:cursor-pointer cursor-pointer"
                                            required
                                        />
                                        <p className="text-xs text-gray-400 mt-1">Apenas arquivos .pdf são permitidos.</p>
                                    </div>

                                    {isUploading && (
                                        <div className="w-full bg-gray-200 rounded-full h-2.5 mb-2">
                                            <div className="bg-blue-600 h-2.5 rounded-full" style={{ width: `${uploadProgress}%` }}></div>
                                        </div>
                                    )}

                                    {uploadError && (
                                        <div className="p-3 mb-2 bg-red-100 border border-red-300 text-red-700 text-sm rounded">
                                            {uploadError}
                                        </div>
                                    )}

                                    <Button type="submit" disabled={isUploading} className="w-full flex justify-center items-center gap-2 bg-blue-950 hover:bg-blue-900 text-white font-bold py-2 rounded-lg shadow-md transition-colors">
                                        {isUploading ? 'Enviando...' : 'Fazer Upload'}
                                    </Button>
                                </form>
                            </div>

                            {/* LISTA DE MATERIAIS */}
                            <div className="w-full md:w-2/3 p-6 border rounded-lg shadow-md bg-gray-50 flex flex-col h-[600px]">
                                <h2 className="text-xl font-bold mb-4 text-blue-950 flex items-center gap-2">
                                    Meus Envios Recentes
                                </h2>

                                <div className="flex-1 overflow-y-auto pr-2">
                                    {uploadedMaterials.length > 0 ? (
                                        <div className="grid grid-cols-1 gap-4">
                                            {uploadedMaterials.map(mat => (
                                                <div key={mat.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 flex justify-between items-start">
                                                    <div>
                                                        <h3 className="font-bold text-gray-800 text-lg">{mat.title}</h3>
                                                        <div className="text-sm text-gray-500 mt-1 space-y-0.5">
                                                            <p><span className="font-semibold text-gray-600">Disciplina:</span> {getSubjectLabel(mat.subject, academicSubjects)}</p>
                                                            <p><span className="font-semibold text-gray-600">Destino:</span> {mat.gradeLevel} - {mat.schoolClass} ({SHIFT_LABELS[mat.shift as SchoolShift] || mat.shift})</p>
                                                            <p className="text-xs text-gray-400 mt-2">{new Date(mat.timestamp).toLocaleDateString()} às {new Date(mat.timestamp).toLocaleTimeString()}</p>
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col gap-2">
                                                        <a
                                                            href={mat.url}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="px-3 py-1.5 bg-blue-950 text-white rounded text-xs font-bold hover:bg-blue-900 text-center transition-colors shadow-sm"
                                                        >
                                                            Visualizar
                                                        </a>
                                                        <button
                                                            onClick={() => handleDeleteMaterial(mat)}
                                                            className="px-3 py-1.5 bg-red-600 text-white rounded text-xs font-bold hover:bg-red-700 transition-colors shadow-sm"
                                                        >
                                                            Excluir
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-20 text-gray-400 italic">
                                            Nenhum material enviado ainda.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* CONTEÚDO TAB: AGENDA DIÁRIA */}
                    {activeTab === 'agenda' && (
                        <div className="flex flex-col md:flex-row space-y-6 md:space-y-0 md:space-x-6">
                            <div className="w-full md:w-1/3 p-6 border rounded-lg shadow-md bg-white">
                                <h2 className="text-xl font-bold mb-4 text-blue-950 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-950/10 rounded-full flex items-center justify-center">
                                        <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                                    </div>
                                    {editingAgendaId ? 'Editar Agenda' : 'Nova Agenda'}
                                </h2>
                                <form id="agenda-form" onSubmit={handleSaveAgenda} className="space-y-4">

                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Data</label>
                                        <input type="date" value={agendaDate} onChange={e => setAgendaDate(e.target.value)} className="w-full p-2 border border-blue-200 rounded focus:ring-purple-500 focus:border-purple-500" required />
                                    </div>
                                    {!isEarlyChildhoodTeacher && (
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Disciplina</label>
                                            <select value={agendaSubject} onChange={e => setAgendaSubject(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required={!isEarlyChildhoodTeacher}>
                                                <option value="">Selecione...</option>
                                                {filteredSubjectsForAgenda.map(s => <option key={s} value={s as string}>{getSubjectLabel(s as string, academicSubjects)}</option>)}
                                            </select>
                                        </div>
                                    )}
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Série</label>
                                            <select value={agendaGrade} onChange={e => setAgendaGrade(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                <option value="">Selecione...</option>
                                                {loadingAcademic ? (
                                                    <option>Carregando...</option>
                                                ) : (
                                                    filteredGrades.map(g => <option key={g.id} value={g.name}>{g.name}</option>)
                                                )}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Turno</label>
                                            <select value={agendaShift} onChange={e => setAgendaShift(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                <option value="">Selecione...</option>
                                                {availableShifts.map(value => (
                                                    <option key={value} value={value}>{SHIFT_LABELS[value]}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Turma</label>
                                        <select value={agendaClass} onChange={e => setAgendaClass(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                            {SCHOOL_CLASSES_LIST.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Conteúdo em Sala</label>
                                        <textarea value={contentInClass} onChange={e => setContentInClass(e.target.value)} rows={3} className="w-full p-2 border border-gray-300 rounded focus:ring-purple-500 focus:border-purple-500" placeholder="Resumo do que foi dado em aula..." required />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Para Casa (Tarefas)</label>
                                        <textarea value={homework} onChange={e => setHomework(e.target.value)} rows={2} className="w-full p-2 border border-gray-300 rounded focus:ring-purple-500 focus:border-purple-500" placeholder="Exercícios, páginas do livro..." />
                                    </div>
                                    <div className="flex gap-2">
                                        <Button type="submit" disabled={isSavingAgenda} className="flex-1 bg-blue-950 hover:bg-black text-white font-bold py-2 rounded-lg shadow-md transition-colors flex justify-center items-center">
                                            {isSavingAgenda ? 'Salvando...' : (editingAgendaId ? 'Atualizar' : 'Salvar Agenda')}
                                        </Button>
                                        {editingAgendaId && (
                                            <Button type="button" onClick={handleCancelEditAgenda} className="bg-gray-300 hover:bg-gray-400 text-gray-800 font-bold py-2 px-4 rounded-lg shadow-md transition-colors">
                                                Cancelar
                                            </Button>
                                        )}
                                    </div>

                                </form>
                            </div>
                            {/* LISTA DE AGENDAS */}
                            <div className="w-full md:w-2/3 p-6 border rounded-lg shadow-md bg-gray-50 flex flex-col h-[600px]">
                                <h2 className="text-xl font-bold mb-4 text-blue-950 flex items-center gap-2">
                                    Minhas Agendas Recentes
                                </h2>

                                <div className="flex-1 overflow-y-auto pr-2">
                                    {teacherAgendas.length > 0 ? (
                                        <div className="grid grid-cols-1 gap-4">
                                            {teacherAgendas.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()).map(agenda => (
                                                <div key={agenda.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 flex justify-between items-start">
                                                    <div className="flex-1">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <span className="bg-blue-50 text-blue-900 px-2 py-0.5 rounded text-[10px] font-bold border border-blue-100 uppercase">
                                                                {getSubjectLabel(agenda.subject, academicSubjects)}
                                                            </span>
                                                            <div className="flex flex-col">
                                                                <span className="text-[10px] text-gray-400 font-medium">
                                                                    Data da Aula: {new Date(agenda.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                                                                </span>
                                                                <span className="text-[10px] text-gray-400">
                                                                    Postado em: {formatDateWithTimeBr(agenda.timestamp)}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <h3 className="font-bold text-gray-800 text-sm">
                                                            {agenda.gradeLevel} - {agenda.schoolClass} ({SHIFT_LABELS[agenda.shift as SchoolShift] || agenda.shift})
                                                        </h3>
                                                        <div className="mt-2 space-y-1">
                                                            <p className="text-xs text-gray-600 line-clamp-2"><span className="font-bold">Sala:</span> {agenda.contentInClass}</p>
                                                            {agenda.homework && (
                                                                <p className="text-xs text-orange-700 font-medium bg-orange-50 px-2 py-0.5 rounded inline-block">
                                                                    <span className="font-bold text-orange-800">✉ Casa:</span> {agenda.homework}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col gap-2 ml-4 shrink-0">
                                                        <button
                                                            onClick={() => setViewingAgenda(agenda)}
                                                            className="px-3 py-1.5 bg-blue-950 text-white rounded text-[10px] font-bold hover:bg-black transition-colors w-24 shadow-sm"
                                                        >
                                                            Visualizar
                                                        </button>
                                                        <button
                                                            onClick={() => handleEditAgenda(agenda)}
                                                            className="px-3 py-1.5 bg-orange-600 text-white rounded text-[10px] font-bold hover:bg-orange-700 transition-colors w-24 shadow-sm"
                                                        >
                                                            Editar
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteAgenda(agenda)}
                                                            className="px-3 py-1.5 bg-red-600 text-white rounded text-[10px] font-bold hover:bg-red-700 transition-colors w-24 shadow-sm"
                                                        >
                                                            Excluir
                                                        </button>
                                                    </div>

                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="text-center py-20 text-gray-400 italic">
                                            Nenhuma agenda enviada ainda.
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* CONTEÚDO TAB: ROTEIROS DE PROVA */}
                    {activeTab === 'exam_guides' && (
                        <div className="flex flex-col md:flex-row space-y-6 md:space-y-0 md:space-x-6">
                            <div className="w-full md:w-1/3 p-6 border rounded-lg shadow-md bg-white">
                                <h2 className="text-xl font-bold mb-4 text-blue-950 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-950/10 rounded-full flex items-center justify-center">
                                        <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                                    </div>
                                    {editingGuideId ? 'Editar Roteiro' : 'Enviar Roteiro'}
                                </h2>
                                {/* Force pointer cursor for file inputs */}
                                <style>{`
                                    input[type="file"]::file-selector-button { cursor: pointer; transition: background-color 0.2s; }
                                    input[type="file"]::-webkit-file-upload-button { cursor: pointer; transition: background-color 0.2s; }
                                `}</style>
                                <form id="exam-guide-form" onSubmit={handleSaveExamGuide} className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Título da Avaliação</label>
                                        <input type="text" value={examTitle} onChange={e => setExamTitle(e.target.value)} className="w-full p-2 border border-gray-300 rounded focus:ring-orange-500 focus:border-orange-500" placeholder="Ex: Prova Mensal 1" required />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Data da Prova</label>
                                        <input type="date" value={examDate} onChange={e => setExamDate(e.target.value)} className="w-full p-2 border border-blue-200 rounded focus:ring-orange-500 focus:border-orange-500" required />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Disciplina</label>
                                        <select value={examSubject} onChange={e => setExamSubject(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                            <option value="">Selecione...</option>
                                            {filteredSubjectsForExams.map(s => <option key={s} value={s as string}>{getSubjectLabel(s as string, academicSubjects)}</option>)}
                                        </select>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2">
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Série</label>
                                            <select value={examGrade} onChange={e => setExamGrade(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                <option value="">Selecione...</option>
                                                {loadingAcademic ? (
                                                    <option>Carregando...</option>
                                                ) : (
                                                    filteredGrades.map(g => <option key={g.id} value={g.name}>{g.name}</option>)
                                                )}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Turno</label>
                                            <select value={examShift} onChange={e => setExamShift(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                <option value="">Selecione...</option>
                                                {availableShifts.map(value => (
                                                    <option key={value} value={value}>{SHIFT_LABELS[value]}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-bold text-gray-700 mb-1">Turma</label>
                                            <select value={examClass} onChange={e => setExamClass(e.target.value)} className="w-full p-2 border border-gray-300 rounded bg-white" required>
                                                {SCHOOL_CLASSES_LIST.map(c => <option key={c} value={c}>{c}</option>)}
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Conteúdo (Tópicos)</label>
                                        <textarea value={examContent} onChange={e => setExamContent(e.target.value)} rows={5} className="w-full p-2 border border-gray-300 rounded focus:ring-orange-500 focus:border-orange-500" placeholder="Liste os assuntos que cairão na prova..." required />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">Anexar Arquivo (PDF) - Opcional</label>

                                        <input
                                            type="file"
                                            accept="application/pdf"
                                            onChange={(e) => setExamFile(e.target.files ? e.target.files[0] : null)}
                                            className="w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-200 file:cursor-pointer cursor-pointer"
                                        />
                                        {/* Display if a file already exists when editing */}
                                        {editingGuideId && examGuidesList.find(g => g.id === editingGuideId)?.fileUrl && !examFile && (
                                            <p className="text-xs text-green-600 mt-1">
                                                Arquivo atual: {examGuidesList.find(g => g.id === editingGuideId)?.fileName}
                                            </p>
                                        )}
                                    </div>
                                    <div className="flex gap-2">
                                        <Button type="submit" disabled={isSavingExam} className="flex-1 bg-blue-950 hover:bg-blue-900 text-white font-bold py-2 rounded-lg shadow-md transition-colors flex justify-center items-center">
                                            {isSavingExam ? 'Salvando...' : (editingGuideId ? 'Atualizar' : 'Salvar')}
                                        </Button>
                                        {editingGuideId && (
                                            <Button type="button" onClick={handleCancelEditExam} className="bg-gray-300 hover:bg-gray-400 text-gray-800 font-bold py-2 px-4 rounded-lg shadow-md transition-colors">
                                                Cancelar
                                            </Button>
                                        )}
                                    </div>
                                </form>
                            </div>
                            <div className="w-full md:w-2/3 p-6 border rounded-lg shadow-md bg-gray-50 flex flex-col h-[600px] overflow-hidden">
                                <h2 className="text-xl font-bold mb-4 text-orange-600 flex items-center gap-2">
                                    Meus Roteiros Salvos
                                </h2>
                                <div className="flex-1 overflow-y-auto pr-2 space-y-4">
                                    {examGuidesList.length > 0 ? (
                                        examGuidesList.map(guide => (
                                            <div key={guide.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow">
                                                <div className="flex justify-between items-start">
                                                    <div>
                                                        <h3 className="font-bold text-gray-800 text-lg">{guide.title}</h3>
                                                        <p className="text-sm font-semibold text-orange-600 mb-2">Data da Prova: {safeParseDate(guide.examDate).toLocaleDateString()}</p>
                                                        <div className="text-sm text-gray-600 space-y-1">
                                                            <p><span className="font-medium">Disciplina:</span> {getSubjectLabel(guide.subject, academicSubjects)}</p>
                                                            <p><span className="font-medium">Turma:</span> {guide.gradeLevel} - {guide.schoolClass} ({SHIFT_LABELS[guide.shift as SchoolShift] || guide.shift})</p>
                                                        </div>
                                                    </div>
                                                    <div className="flex flex-col gap-2">
                                                        <button
                                                            onClick={() => setViewingGuide(guide)}
                                                            className="px-3 py-1.5 bg-blue-950 text-white rounded text-xs font-bold hover:bg-blue-900 transition-colors w-24 shadow-sm"
                                                        >
                                                            Visualizar
                                                        </button>
                                                        <button
                                                            onClick={() => handleEditExamGuide(guide)}
                                                            className="px-3 py-1.5 bg-orange-600 text-white rounded text-xs font-bold hover:bg-orange-700 transition-colors w-24 shadow-sm"
                                                        >
                                                            Editar
                                                        </button>
                                                        <button
                                                            onClick={() => handleDeleteExamGuide(guide)}
                                                            className="px-3 py-1.5 bg-red-600 text-white rounded text-xs font-bold hover:bg-red-700 transition-colors w-24 shadow-sm"
                                                        >
                                                            Excluir
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                                            <p className="text-lg italic">Nenhum roteiro cadastrado.</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODAL DE VISUALIZAÇÃO DA AGENDA */}
                    {viewingAgenda && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
                            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-fade-in-up">
                                <div className="bg-gradient-to-r from-blue-900 to-black p-6 flex justify-between items-center sticky top-0">
                                    <h2 className="text-white text-xl font-bold">Detalhes da Agenda</h2>
                                    <button
                                        onClick={() => setViewingAgenda(null)}
                                        className="text-white hover:bg-white/20 rounded-full p-2 transition-colors"
                                    >
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                    </button>
                                </div>
                                <div className="p-6 space-y-6 text-left">
                                    <div className="flex flex-col md:flex-row justify-between md:items-center border-b border-gray-100 pb-4">
                                        <div>
                                            <h3 className="text-2xl font-bold text-gray-800">{getSubjectLabel(viewingAgenda.subject, academicSubjects)}</h3>
                                            <p className="text-sm font-medium text-gray-500 mt-1">{viewingAgenda.gradeLevel} - {viewingAgenda.schoolClass} ({SHIFT_LABELS[viewingAgenda.shift as SchoolShift] || viewingAgenda.shift})</p>
                                        </div>
                                        <div className="flex flex-col items-end mt-2 md:mt-0">
                                            <span className="text-blue-900 font-bold bg-blue-50 px-3 py-1 rounded-full text-sm border border-blue-100">
                                                Aula: {new Date(viewingAgenda.date + 'T12:00:00').toLocaleDateString('pt-BR')}
                                            </span>
                                            <span className="text-[10px] text-gray-400 mt-1">Postado em: {formatDateWithTimeBr(viewingAgenda.timestamp)}</span>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-blue-950 text-xs uppercase font-extrabold mb-2 tracking-wider">Conteúdo em Sala</label>
                                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-gray-700 whitespace-pre-wrap leading-relaxed">
                                            {viewingAgenda.contentInClass}
                                        </div>
                                    </div>

                                    {viewingAgenda.homework && (
                                        <div>
                                            <label className="block text-orange-700 text-xs uppercase font-extrabold mb-2 tracking-wider">Trabalho para Casa / Tarefas</label>
                                            <div className="bg-orange-50 p-4 rounded-xl border border-orange-100 text-orange-900 whitespace-pre-wrap leading-relaxed">
                                                {viewingAgenda.homework}
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="p-4 bg-gray-50 flex justify-end">
                                    <Button onClick={() => setViewingAgenda(null)} variant="secondary">
                                        Fechar
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* MODAL DE VISUALIZAÇÃO DO ROTEIRO */}
                    {viewingGuide && (

                        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
                            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto animate-fade-in-up">
                                <div className="bg-gradient-to-r from-orange-500 to-orange-600 p-6 flex justify-between items-center sticky top-0">
                                    <h2 className="text-white text-xl font-bold">Detalhes do Roteiro</h2>
                                    <button
                                        onClick={() => setViewingGuide(null)}
                                        className="text-white hover:bg-white/20 rounded-full p-2 transition-colors"
                                    >
                                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                                    </button>
                                </div>
                                <div className="p-6 space-y-6">
                                    <div className="flex flex-col md:flex-row justify-between md:items-center border-b border-gray-100 pb-4">
                                        <h3 className="text-2xl font-bold text-gray-800">{viewingGuide.title}</h3>
                                        <span className="text-orange-600 font-bold bg-orange-50 px-3 py-1 rounded-full text-sm border border-orange-100 mt-2 md:mt-0 w-fit">
                                            {safeParseDate(viewingGuide.examDate).toLocaleDateString()}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4 text-sm">
                                        <div className="bg-gray-50 p-3 rounded-lg">
                                            <label className="block text-gray-500 text-xs uppercase font-bold mb-1">Disciplina</label>
                                            <p className="font-semibold text-gray-800">{getSubjectLabel(viewingGuide.subject, academicSubjects)}</p>
                                        </div>
                                        <div className="bg-gray-50 p-3 rounded-lg">
                                            <label className="block text-gray-500 text-xs uppercase font-bold mb-1">Turma</label>
                                            <p className="font-semibold text-gray-800">{viewingGuide.gradeLevel} - {viewingGuide.schoolClass} ({SHIFT_LABELS[viewingGuide.shift as SchoolShift] || viewingGuide.shift})</p>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-gray-500 text-xs uppercase font-bold mb-2">Conteúdo da Prova</label>
                                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-gray-700 whitespace-pre-wrap leading-relaxed">
                                            {viewingGuide.content}
                                        </div>
                                    </div>

                                    {viewingGuide.fileUrl && (
                                        <div>
                                            <label className="block text-gray-500 text-xs uppercase font-bold mb-2">Material Anexo</label>
                                            <a
                                                href={viewingGuide.fileUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-3 p-4 bg-blue-50 border border-blue-100 rounded-xl hover:bg-blue-100 transition-colors group"
                                            >
                                                <div className="bg-blue-200 p-2 rounded-lg text-blue-700 group-hover:bg-white transition-colors">
                                                    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                                                </div>
                                                <div className="flex-1">
                                                    <p className="font-bold text-blue-900 text-sm">{viewingGuide.fileName || 'Baixar Arquivo'}</p>
                                                    <p className="text-xs text-blue-600">Clique para visualizar</p>
                                                </div>
                                            </a>
                                        </div>
                                    )}
                                </div>
                                <div className="p-4 bg-gray-50 flex justify-end">
                                    <Button onClick={() => setViewingGuide(null)} variant="secondary">
                                        Fechar
                                    </Button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* CONTEÚDO TAB: NOTAS/RELATÓRIOS/ETC (Original) */}
                    {activeTab === 'grades' && (
                        <div className="flex flex-col md:flex-row space-y-6 md:space-y-0 md:space-x-6">
                            <div className="w-full md:w-1/3 border rounded-lg shadow-md bg-white flex flex-col h-[700px] md:h-[80vh] overflow-y-auto relative">
                                <div className="sticky top-0 bg-white z-10 px-4 pt-4 pb-2 border-b border-gray-100">
                                    <h2 className="text-xl font-semibold text-gray-800">Alunos da Turma</h2>
                                </div>
                                <div className="mb-4 space-y-3 bg-gray-50 p-3 rounded-lg border border-gray-200 shrink-0 mx-4 mt-4">
                                    <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider">Filtrar por:</h3>
                                    <div>
                                        <label className="text-xs text-gray-400 block mb-1">Unidade Escolar</label>
                                        <div className="w-full text-sm p-2 border border-gray-300 rounded bg-gray-100 text-gray-600 font-medium cursor-not-allowed">{UNIT_LABELS[activeUnit as SchoolUnit] || activeUnit}</div>
                                    </div>
                                    <select value={filterGrade} onChange={e => setFilterGrade(e.target.value)} className="w-full text-sm p-2 border border-gray-300 rounded focus:ring-blue-950 focus:border-blue-950">
                                        <option value="">Todas as Séries</option>
                                        {loadingAcademic ? (
                                            <option>Carregando...</option>
                                        ) : (
                                            filteredGrades.map((grade) => (<option key={grade.id} value={grade.name}>{grade.name}</option>))
                                        )}
                                    </select>
                                    <select value={filterShift} onChange={e => setFilterShift(e.target.value)} className="w-full text-sm p-2 border border-gray-300 rounded focus:ring-blue-950 focus:border-blue-950">
                                        <option value="">Todos os Turnos</option>
                                        {availableShifts.map(value => (
                                            <option key={value} value={value}>{SHIFT_LABELS[value]}</option>
                                        ))}
                                    </select>
                                    <select value={filterClass} onChange={e => setFilterClass(e.target.value)} className="w-full text-sm p-2 border border-gray-300 rounded focus:ring-blue-950 focus:border-blue-950">
                                        <option value="">Todas as Turmas</option>
                                        {SCHOOL_CLASSES_LIST.map((cls) => (<option key={cls} value={cls}>{cls}</option>))}
                                    </select>
                                    <input
                                        type="text"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        placeholder="Pesquisar por nome ou matrícula..."
                                        className="w-full text-sm p-2 border border-gray-300 rounded focus:ring-blue-950 focus:border-blue-950 mt-2"
                                    />
                                </div>
                                <div ref={studentListRef} className="flex-1 relative min-h-0 px-4 pb-4">
                                    <ul className="divide-y divide-gray-200">
                                        {filteredStudents.length > 0 ? (
                                            filteredStudents.map(student => (
                                                <li key={student.id} className={`p-3 cursor-pointer hover:bg-blue-50 transition rounded-md mb-1 flex gap-3 items-start ${selectedStudent?.id === student.id ? 'bg-blue-100 border-l-4 border-blue-950 shadow-sm' : ''}`} onClick={() => handleStudentSelect(student)}>
                                                    {/* Student Photo 3x4 */}
                                                    <div
                                                        className="w-10 h-13 shrink-0 rounded border border-gray-200 bg-white overflow-hidden shadow-sm aspect-[3/4] flex items-center justify-center cursor-zoom-in group/photo"
                                                        onClick={(e) => {
                                                            if (student.photoUrl) {
                                                                e.stopPropagation();
                                                                setZoomedPhoto({ url: student.photoUrl, name: student.name });
                                                            }
                                                        }}
                                                    >
                                                        {student.photoUrl ? (
                                                            <img src={student.photoUrl} alt={student.name} className="w-full h-full object-cover group-hover/photo:scale-110 transition-transform duration-300" />
                                                        ) : (
                                                            <User className="w-5 h-5 text-gray-300" />
                                                        )}
                                                    </div>

                                                    <div className="flex-1 min-w-0">
                                                        <span className="font-bold text-gray-900 block truncate">{student.name}</span>
                                                        <span className="text-xs text-gray-500 block mt-0.5">Matrícula: {student.code}</span>
                                                        <span className="text-xs text-gray-400 block mt-0.5">{student.gradeLevel}</span>
                                                        <div className="flex justify-between items-center mt-1">
                                                            <span className="text-[10px] text-white bg-blue-950 px-1.5 py-0.5 rounded">{UNIT_LABELS[student.unit as SchoolUnit] || student.unit}</span>
                                                            <span className="text-[10px] text-gray-500">{student.schoolClass} - {SHIFT_LABELS[student.shift as SchoolShift] || student.shift}</span>
                                                        </div>
                                                    </div>
                                                </li>
                                            ))
                                        ) : (
                                            <li className="p-4 text-center text-sm text-gray-500 italic">Nenhum aluno encontrado.</li>
                                        )}
                                    </ul>
                                </div>
                            </div>



                            <div ref={gradeFormRef} className="w-full md:w-2/3 p-6 border rounded-lg shadow-md bg-blue-50 overflow-y-auto h-[700px] md:h-[80vh]">
                                {!selectedStudent ? (
                                    <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                                        <p className="text-lg">Selecione um aluno na lista ao lado.</p>
                                    </div>
                                ) : (
                                    isEarlyChildhoodStudent ? (
                                        // --- PAINEL DE RELATÓRIO INFANTIL ---
                                        <div>
                                            <h2 className="text-xl font-bold mb-6 text-blue-950 flex items-center">
                                                <div className="w-8 h-8 bg-blue-950/10 rounded-full flex items-center justify-center mr-3">
                                                    <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>
                                                </div>
                                                Relatório de Desenvolvimento Infantil
                                            </h2>
                                            <form onSubmit={handleReportSubmit} className="bg-white p-6 rounded-lg shadow-sm">
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                                                    <div>
                                                        <label className="block text-sm font-bold text-gray-700 mb-1">Aluno(a)</label>
                                                        <div className="flex items-center gap-3 w-full p-2 border border-gray-300 rounded-md bg-gray-100">
                                                            <div
                                                                className="w-10 h-13 shrink-0 rounded border border-gray-200 bg-white overflow-hidden shadow-sm aspect-[3/4] flex items-center justify-center cursor-zoom-in"
                                                                onClick={() => {
                                                                    if (selectedStudent.photoUrl) {
                                                                        setZoomedPhoto({ url: selectedStudent.photoUrl, name: selectedStudent.name });
                                                                    }
                                                                }}
                                                            >
                                                                {selectedStudent.photoUrl ? (
                                                                    <img src={selectedStudent.photoUrl} alt={selectedStudent.name} className="w-full h-full object-cover" />
                                                                ) : (
                                                                    <User className="w-5 h-5 text-gray-300" />
                                                                )}
                                                            </div>
                                                            <span className="font-semibold text-gray-800">{selectedStudent.name}</span>
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <label className="block text-sm font-bold text-gray-700 mb-1">Semestre</label>
                                                        <select value={selectedSemester} onChange={(e) => setSelectedSemester(Number(e.target.value) as 1 | 2)} className="w-full p-2.5 border border-blue-300 rounded-md bg-blue-50 font-medium text-blue-950" required>
                                                            <option value={1}>1º Semestre</option>
                                                            <option value={2}>2º Semestre</option>
                                                        </select>
                                                    </div>
                                                </div>

                                                <div className="mb-6 p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs text-gray-700">
                                                    <h4 className="font-bold text-gray-500 mb-2 uppercase tracking-wider">Legenda de Status</h4>
                                                    <div className="flex flex-col sm:flex-row sm:items-center sm:gap-x-6 gap-y-1">
                                                        <span className="flex items-center gap-2"><span className="font-mono font-bold bg-red-100 text-red-800 border border-red-200 px-1.5 py-0.5 rounded-md text-[10px]">NO</span> Não Observado</span>
                                                        <span className="flex items-center gap-2"><span className="font-mono font-bold bg-yellow-100 text-yellow-800 border border-yellow-200 px-1.5 py-0.5 rounded-md text-[10px]">EP</span> Em Processo</span>
                                                        <span className="flex items-center gap-2"><span className="font-mono font-bold bg-green-100 text-green-800 border border-green-200 px-1.5 py-0.5 rounded-md text-[10px]">D</span> Desenvolvido</span>
                                                    </div>
                                                </div>

                                                {currentReport?.fields.map(field => (
                                                    <div key={field.id} className="mb-6 p-4 border rounded-lg bg-gray-50">
                                                        <h3 className="font-bold text-gray-800 mb-4 border-b pb-2">{field.name}</h3>
                                                        <div className="space-y-4">
                                                            {field.competencies.map(comp => (
                                                                <div key={comp.id} className="flex flex-col md:flex-row items-start md:items-center justify-between">
                                                                    <p className="text-sm text-gray-700 md:w-2/3 mb-2 md:mb-0">{comp.description}</p>
                                                                    <div className="inline-flex rounded-md shadow-sm" role="group">
                                                                        {[CompetencyStatus.NOT_OBSERVED, CompetencyStatus.IN_PROCESS, CompetencyStatus.DEVELOPED].map(status => {
                                                                            const abbrev = status === CompetencyStatus.NOT_OBSERVED ? 'NO' : status === CompetencyStatus.IN_PROCESS ? 'EP' : 'D';
                                                                            const color = status === CompetencyStatus.DEVELOPED ? 'green' : status === CompetencyStatus.IN_PROCESS ? 'yellow' : 'red';
                                                                            const isSelected = comp.status === status;
                                                                            return (
                                                                                <button
                                                                                    key={status}
                                                                                    type="button"
                                                                                    onClick={() => handleCompetencyChange(field.id, comp.id, status)}
                                                                                    className={`px-3 py-1.5 text-xs font-bold border transition-colors ${isSelected ? `bg-${color}-500 text-white border-${color}-600 z-10` : `bg-white text-gray-700 border-gray-300 hover:bg-gray-100`} first:rounded-l-lg last:rounded-r-lg`}
                                                                                >
                                                                                    {abbrev}
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-700 mb-1">Observações Gerais do Professor</label>
                                                    <textarea value={teacherObservations} onChange={(e) => setTeacherObservations(e.target.value)} className="w-full p-3 border border-gray-300 rounded-md" rows={4} placeholder="Descreva aqui observações gerais sobre o desenvolvimento, comportamento ou conquistas do aluno(a) neste semestre..." />
                                                </div>
                                                <div className="flex mt-6">
                                                    <Button type="submit" disabled={isSaving} className={`w-full py-3 shadow-md flex justify-center items-center ${isSaving ? 'opacity-70 cursor-not-allowed' : ''}`}>
                                                        {isSaving ? 'Salvando...' : 'Salvar Relatório'}
                                                    </Button>
                                                </div>
                                            </form>
                                        </div>
                                    ) : (
                                        // --- PAINEL DE NOTAS (FUNDAMENTAL/MÉDIO) ---
                                        <div>
                                            <div className="flex flex-col md:flex-row md:items-center justify-between mb-6 gap-2">
                                                <h2 className="text-xl font-bold text-blue-950 flex items-center">
                                                    <div className="w-8 h-8 bg-blue-950/10 rounded-full flex items-center justify-center mr-3">
                                                        <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>
                                                    </div>
                                                    Lançamento de Notas
                                                </h2>
                                                {selectedStudent && (
                                                    <div className="bg-blue-50 border border-blue-200 text-blue-900 px-3 py-1.5 rounded-lg text-sm font-bold flex items-center gap-3 animate-fade-in shadow-sm">
                                                        <div
                                                            className="w-8 h-11 shrink-0 rounded border border-blue-200 bg-white overflow-hidden aspect-[3/4] flex items-center justify-center cursor-zoom-in"
                                                            onClick={() => {
                                                                if (selectedStudent.photoUrl) {
                                                                    setZoomedPhoto({ url: selectedStudent.photoUrl, name: selectedStudent.name });
                                                                }
                                                            }}
                                                        >
                                                            {selectedStudent.photoUrl ? (
                                                                <img src={selectedStudent.photoUrl} alt={selectedStudent.name} className="w-full h-full object-cover" />
                                                            ) : (
                                                                <User className="w-4 h-4 text-blue-300" />
                                                            )}
                                                        </div>
                                                        <div className="flex flex-col">
                                                            <span className="leading-tight">{selectedStudent.name}</span>
                                                            <span className="text-[10px] font-normal text-blue-600 bg-blue-100 px-1 py-0.5 rounded w-fit mt-0.5">{selectedStudent.code}</span>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            {/* Informative Banner: Grade Rules */}
                                            {gradeRulesMessage && (
                                                <div className="mb-5 flex items-start gap-3 p-4 bg-amber-50 border border-amber-300 rounded-xl shadow-sm">
                                                    <div className="shrink-0 w-8 h-8 rounded-full bg-amber-200 flex items-center justify-center text-amber-700">
                                                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                                    </div>
                                                    <div>
                                                        <p className="text-xs font-bold text-amber-800 uppercase tracking-wider mb-1">Orientações da Coordenação</p>
                                                        <p className="text-sm text-amber-900 leading-relaxed whitespace-pre-wrap">{gradeRulesMessage}</p>
                                                    </div>
                                                </div>
                                            )}

                                            <form onSubmit={handleGradeSubmit} className="bg-white p-6 rounded-lg shadow-sm mb-8">
                                                <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 mb-6">
                                                    <label className="block text-sm font-bold text-blue-950 mb-1">Unidade Escolar</label>
                                                    <div className="w-full border-blue-300 rounded-lg shadow-sm p-2.5 border text-blue-950 font-medium bg-blue-100 cursor-not-allowed">{UNIT_LABELS[activeUnit as SchoolUnit] || activeUnit}</div>
                                                </div>
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                                                    <div>
                                                        <select
                                                            value={selectedSubject}
                                                            onChange={(e) => {
                                                                setSelectedSubject(e.target.value);
                                                                if (selectedStudent) reloadGradeInputState(selectedStudent, e.target.value, selectedStage, effectiveStudentGrades);
                                                            }}
                                                            className="w-full p-2.5 border border-gray-300 rounded-md bg-gray-50 font-medium text-blue-950"
                                                            required
                                                        >
                                                            <option value="">Selecione...</option>
                                                            {filteredSubjectsForGrades.map(subject => (<option key={subject} value={subject as string}>{getSubjectLabel(subject as string, academicSubjects)}</option>))}
                                                        </select>
                                                    </div>
                                                    <div>
                                                        <label className="block text-sm font-bold text-gray-700 mb-1">Bimestre / Etapa</label>
                                                        <select value={selectedStage} onChange={(e) => setSelectedStage(e.target.value)} className="w-full p-2.5 border border-blue-300 rounded-md bg-blue-50 font-medium text-blue-950" required>
                                                            <option value="bimester1">1º Bimestre</option>
                                                            <option value="bimester1_rec">Recuperação 1º Bimestre</option>
                                                            <option value="bimester2">2º Bimestre</option>
                                                            <option value="bimester2_rec">Recuperação 2º Bimestre</option>
                                                            <option value="bimester3">3º Bimestre</option>
                                                            <option value="bimester3_rec">Recuperação 3º Bimestre</option>
                                                            <option value="bimester4">4º Bimestre</option>
                                                            <option value="bimester4_rec">Recuperação 4º Bimestre</option>
                                                            <option value="recuperacaoFinal">Recuperação Final</option>
                                                        </select>
                                                    </div>
                                                </div>

                                                {selectedSubject && (
                                                    <div className="space-y-6 animate-fade-in-up">
                                                        {loadingStudentGrades && (
                                                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900 font-semibold flex items-center gap-2">
                                                                <span className="inline-block w-3.5 h-3.5 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" />
                                                                Carregando notas do aluno... aguarde antes de lançar.
                                                            </div>
                                                        )}
                                                        {studentGradesError && (
                                                            <div className="p-3 bg-red-50 border border-red-300 rounded-lg text-xs text-red-800 font-semibold">
                                                                {studentGradesError}
                                                            </div>
                                                        )}
                                                        {currentGradeData?.coordinatorEdits?.[selectedStage] && (() => {
                                                            const ce = currentGradeData.coordinatorEdits![selectedStage];
                                                            const d = ce.at ? new Date(ce.at).toLocaleDateString('pt-BR') : '';
                                                            return (
                                                                <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs text-amber-900 font-medium">
                                                                    <strong>Atenção:</strong> O(a) coordenador(a) <strong>{ce.coordinatorName}</strong> lançou/alterou esta nota{d ? ` em ${d}` : ''}. Ao salvar, será solicitada confirmação.
                                                                </div>
                                                            );
                                                        })()}
                                                        {selectedStage !== 'recuperacaoFinal' && (
                                                            <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 mb-6">
                                                                <div className="flex flex-col items-center mb-3 pb-2 border-b border-blue-200 gap-2">
                                                                    <h3 className="font-bold text-lg text-blue-950 whitespace-nowrap">{getStageDisplay(selectedStage).replace('Recuperação ', '')}</h3>
                                                                    <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${!currentGradeData || getAnnualMediaValue() < 0 ? 'bg-gray-100 text-gray-800' : (isAnnualMediaPassing ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800')}`}>
                                                                        {currentGradeData && getAnnualMediaValue() >= 0 ? (isAnnualMediaPassing ? 'NA MÉDIA' : 'ABAIXO DA MÉDIA') : 'SEM REGISTRO'}
                                                                    </span>
                                                                </div>
                                                                <div className="grid grid-cols-3 gap-2 md:gap-4 text-center divide-x divide-blue-200">
                                                                    <div className="px-1">
                                                                        <span className="block text-[10px] md:text-xs text-blue-950 font-semibold uppercase tracking-wider mb-1">Nota</span>
                                                                        <span className="block text-lg md:text-xl font-bold text-gray-700">{formatGrade(getBimesterDataDisplay()?.nota)}</span>
                                                                    </div>
                                                                    <div className="px-1">
                                                                        <span className="block text-[10px] md:text-xs text-blue-950 font-semibold uppercase tracking-wider mb-1">Rec.</span>
                                                                        <span className="block text-lg md:text-xl font-bold text-gray-700">{formatGrade(getBimesterDataDisplay()?.recuperacao)}</span>
                                                                    </div>
                                                                    <div className="px-1">
                                                                        <span className="block text-[10px] md:text-xs text-blue-950 font-semibold uppercase tracking-wider mb-1">Média</span>
                                                                        <span className="block text-lg md:text-2xl font-extrabold text-blue-950">{getAnnualMediaDisplay()}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {selectedStage !== 'recuperacaoFinal' && (
                                                            <div className="grid grid-cols-3 gap-2 md:gap-4">
                                                                <div className={isRecoveryMode ? "opacity-60" : ""}>
                                                                    <label className="block text-xs md:text-sm font-medium text-gray-700 mb-1">Nota {isRecoveryMode && <span className="text-[10px] text-gray-500 hidden md:inline">(Leitura)</span>}</label>
                                                                    <input type="number" step="0.1" min="0" max="10" value={nota} onChange={handleInputChange(setNota)} disabled={isRecoveryMode || loadingStudentGrades || !!studentGradesError} className={`w-full p-2 border border-gray-300 rounded text-center font-bold text-lg ${isRecoveryMode || loadingStudentGrades ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} placeholder="-" />
                                                                </div>
                                                                <div className={!isRecoveryMode ? "opacity-60" : ""}>
                                                                    <label className="block text-xs md:text-sm font-medium text-gray-700 mb-1">Rec. {!isRecoveryMode && <span className="text-[10px] text-gray-500 hidden md:inline">(Leitura)</span>}</label>
                                                                    <input type="number" step="0.1" min="0" max="10" value={recuperacao} onChange={handleInputChange(setRecuperacao)} disabled={!isRecoveryMode || loadingStudentGrades || !!studentGradesError} className={`w-full p-2 border border-gray-300 rounded text-center text-gray-600 ${!isRecoveryMode || loadingStudentGrades ? 'bg-gray-100 cursor-not-allowed' : 'bg-white font-bold'}`} placeholder="-" />
                                                                </div>
                                                                <div className={isRecoveryMode ? "opacity-60" : ""}>
                                                                    <label className="block text-xs md:text-sm font-medium text-gray-700 mb-1">Faltas (Auto)</label>
                                                                    <div className={`w-full p-2 border border-gray-300 rounded text-center bg-gray-100 text-gray-600 cursor-not-allowed`}>
                                                                        {selectedStage.startsWith('bimester') ? calculatedAbsences[Number(selectedStage.replace('bimester', '').replace('_rec', '')) as 1 | 2 | 3 | 4] || 0 : '-'}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        )}

                                                        {selectedStage === 'recuperacaoFinal' && (
                                                            <div className="bg-red-50 p-6 rounded-lg border border-red-200">
                                                                <h3 className="font-bold text-red-900 mb-4 border-b border-red-200 pb-2">Lançamento de Recuperação Final</h3>
                                                                <div className="flex items-center justify-between mb-4">
                                                                    <div className="text-center">
                                                                        <span className="block text-xs uppercase text-gray-500 font-bold">Média Anual Atual</span>
                                                                        <span className="text-2xl font-bold text-gray-800">{currentGradeData?.mediaAnual ?? '-'}</span>
                                                                    </div>
                                                                    <div className="text-4xl text-gray-300">→</div>
                                                                    <div className="w-1/2">
                                                                        <label className="block text-sm font-bold text-red-800 mb-1">Nota da Prova Final</label>
                                                                        <input type="number" step="0.1" min="0" max="10" value={notaRecFinal} onChange={handleInputChange(setNotaRecFinal)} disabled={loadingStudentGrades || !!studentGradesError} className="w-full p-3 border-2 border-red-300 rounded-md focus:border-red-600 text-center font-bold text-xl text-red-900 disabled:bg-gray-100" placeholder="0.0" />
                                                                    </div>
                                                                </div>
                                                                <p className="text-xs text-red-600 italic">* A Média Final será: (Média Anual + Nota Prova Final) / 2. Necessário 5.0 para aprovação.</p>
                                                            </div>
                                                        )}

                                                        <div>
                                                            <label className="block text-sm font-medium text-gray-700 mb-1">Observação / Dificuldade (Bimestral) <span className="text-xs text-gray-400 ml-2">(Opcional)</span></label>
                                                            <textarea value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full p-3 border border-gray-300 rounded-md disabled:bg-gray-100 disabled:cursor-not-allowed" rows={2} placeholder={selectedStage === 'recuperacaoFinal' ? 'Observações não se aplicam à Recuperação Final' : 'Registre aqui dificuldades específicas do bimestre...'} disabled={selectedStage === 'recuperacaoFinal'} />
                                                        </div>

                                                        <div className="flex">
                                                            <Button type="submit" disabled={isSaving || loadingStudentGrades || !!studentGradesError} className={`w-full py-3 shadow-md flex justify-center items-center ${isSaving || loadingStudentGrades || !!studentGradesError ? 'opacity-70 cursor-not-allowed' : ''}`}>
                                                                {isSaving ? 'Salvando...' : loadingStudentGrades ? 'Carregando notas...' : 'Salvar Lançamento'}
                                                            </Button>
                                                        </div>
                                                    </div>
                                                )}
                                            </form>

                                            {selectedStudent && (
                                                <div className="mt-8">
                                                    <h3 className="text-lg font-bold text-gray-700 mb-4 flex items-center"><span className="mr-2">📊</span> Boletim Geral do Aluno</h3>
                                                    <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-auto pb-4 w-full" style={{ maxHeight: '75vh' }}>
                                                        <table className="min-w-[1000px] divide-y divide-gray-200 border border-gray-300 text-sm relative">
                                                            <thead className="bg-blue-50 sticky top-0 z-20 shadow-sm">
                                                                <tr>
                                                                    <th rowSpan={2} className="px-2 py-3 text-left font-bold text-gray-700 uppercase border-r border-gray-300 w-20 md:w-32 sticky left-0 bg-blue-50 z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] text-[10px] md:text-sm">Disc.</th>
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-gray-700 uppercase border-r border-gray-300 w-12 text-[10px] leading-tight" title="Carga Horária Prevista">C.H.<br />Prev.</th>
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-gray-700 uppercase border-r border-gray-300 w-12 text-[10px] leading-tight" title="Carga Horária Ministrada Anual">C.H.<br />Min.</th>
                                                                    {[1, 2, 3, 4].map(num => (
                                                                        <th key={num} colSpan={6} className="px-1 py-2 text-center font-bold text-gray-700 uppercase border-r border-gray-300">
                                                                            {num}º Bim
                                                                        </th>
                                                                    ))}
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-gray-700 uppercase border-r border-gray-300 w-16 text-[10px] leading-tight">Méd.<br />Anual</th>
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-amber-700 uppercase border-r border-gray-300 bg-amber-50 w-16 text-[10px] leading-tight">Prov.<br />Final</th>
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-blue-950 uppercase border-r border-gray-300 bg-blue-100 w-16 text-[10px] leading-tight">Méd.<br />Final</th>

                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-gray-700 uppercase border-r border-gray-300 w-10 text-[10px] leading-tight">F</th>
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-gray-700 uppercase border-r border-gray-300 w-16 text-[10px] leading-tight">Freq.<br />(%)</th>
                                                                    <th rowSpan={2} className="px-2 py-3 text-center font-bold text-gray-700 uppercase w-20 text-[10px]">Situação</th>
                                                                </tr>
                                                                <tr className="bg-blue-50 text-[10px]">
                                                                    {[1, 2, 3, 4].map(num => (
                                                                        <React.Fragment key={num}>
                                                                            <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold text-gray-600 w-8 md:w-10" title="Nota">N{num}</th>
                                                                            <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold text-gray-600 w-8 md:w-10" title="Recuperação">R{num}</th>
                                                                            <th className="px-1 py-1 text-center border-r border-gray-300 font-bold text-blue-950 bg-blue-50 w-8 md:w-10" title="Média">M{num}</th>
                                                                            <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold text-gray-600 w-8 md:w-10" title="Faltas">F{num}</th>
                                                                            <th className="px-1 py-1 text-center border-r border-gray-300 font-bold text-gray-700 bg-gray-50 w-10 md:w-12" title="Frequência">%</th>
                                                                            <th className="px-1 py-1 text-center border-r border-gray-300 font-semibold text-gray-600 w-10 md:w-12" title="CH Ministrada">Min.</th>
                                                                        </React.Fragment>
                                                                    ))}
                                                                </tr>
                                                            </thead>
                                                            <tbody className="bg-white divide-y divide-gray-200">
                                                                {(() => {
                                                                    const normalize = (s: string) => s.toLowerCase().trim();
                                                                    const studentGradeLevelRaw = selectedStudent.gradeLevel || "";

                                                                    // DRIVE TABLE BY TEACHER ASSIGNMENTS (User Requirement)
                                                                    // This ensures "Redação" appears if assigned, and "Produção de Texto" is hidden if not.
                                                                    const teacherAuthorizedSubjects = getFilteredSubjects(studentGradeLevelRaw, selectedStudent.shift);

                                                                    const studentId = selectedStudent.id;

                                                                    // 1. Matérias que já possuem registros
                                                                    const existingGrades = (effectiveStudentGrades.filter(g => g.studentId === studentId) || [])
                                                                        .filter(g => teacherAuthorizedSubjects.includes(g.subject))
                                                                        .map(grade => {
                                                                            const calculatedBimesters = {
                                                                                bimester1: calculateBimesterMedia(grade.bimesters.bimester1),
                                                                                bimester2: calculateBimesterMedia(grade.bimesters.bimester2),
                                                                                bimester3: calculateBimesterMedia(grade.bimesters.bimester3),
                                                                                bimester4: calculateBimesterMedia(grade.bimesters.bimester4),
                                                                            };
                                                                            const finalData = calculateFinalData(calculatedBimesters, grade.recuperacaoFinal, isYearFinished);
                                                                            return { ...grade, bimesters: calculatedBimesters, ...finalData };
                                                                        });

                                                                    // 2. Garantir que todas as matérias da matriz apareçam
                                                                    let finalGrades: GradeEntry[] = [...existingGrades];
                                                                    if (teacherAuthorizedSubjects.length > 0) {
                                                                        teacherAuthorizedSubjects.forEach(subjectName => {
                                                                            const exists = existingGrades.some(g => g.subject === subjectName);
                                                                            if (!exists) {
                                                                                const emptyGrade: GradeEntry = {
                                                                                    id: `empty_${subjectName}_${studentId}`,
                                                                                    studentId: studentId,
                                                                                    subject: subjectName,
                                                                                    bimesters: {
                                                                                        bimester1: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                                                                                        bimester2: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                                                                                        bimester3: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                                                                                        bimester4: { nota: null, recuperacao: null, media: -1, faltas: 0 },
                                                                                    },
                                                                                    mediaAnual: 0,
                                                                                    mediaFinal: 0,
                                                                                    situacaoFinal: 'Cursando',
                                                                                    lastUpdated: new Date().toISOString()
                                                                                };
                                                                                finalGrades.push(emptyGrade);
                                                                            }
                                                                        });
                                                                        finalGrades.sort((a, b) => teacherAuthorizedSubjects.indexOf(a.subject) - teacherAuthorizedSubjects.indexOf(b.subject));
                                                                    }

                                                                    // Logic for elapsed bimesters (matching StudentDashboard)
                                                                    const calendarBim = getDynamicBimester(new Date().toLocaleDateString('en-CA'), academicSettings);
                                                                    const maxDataBim = (attendanceRecords || []).reduce((max, record) => {
                                                                        const rYear = parseInt(record.date.split('-')[0], 10);
                                                                        if (rYear !== getCurrentSchoolYear()) return max;
                                                                        if (!record.studentStatus || !record.studentStatus[selectedStudent.id]) return max;
                                                                        const b = getDynamicBimester(record.date, academicSettings);
                                                                        return b > max ? b : max;
                                                                    }, 1);
                                                                    const elapsedBimesters = Math.max(calendarBim, maxDataBim);

                                                                    return (
                                                                        <>
                                                                            {finalGrades.map((grade) => (
                                                                                <tr key={grade.id} className="hover:bg-gray-50 transition-colors border-b border-gray-300">
                                                                                    <td className="px-2 py-2 font-bold text-gray-900 border-r border-gray-300 text-[10px] md:text-xs sticky left-0 bg-white z-10 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] align-top">
                                                                                        <span className="uppercase block leading-tight mb-1" title={grade.subject}>{getSubjectLabel(grade.subject, academicSubjects)}</span>
                                                                                    </td>
                                                                                    {(() => {
                                                                                        let weeklyClasses = 0;
                                                                                        let foundDynamic = false;

                                                                                        // 1. Matrix lookup (Primary for 2026)
                                                                                        if (matrices) {
                                                                                            const gradeEntry = Object.values(ACADEMIC_GRADES).find(g =>
                                                                                                selectedStudent.gradeLevel === g.label ||
                                                                                                selectedStudent.gradeLevel.includes(g.label) ||
                                                                                                (g.label.includes('Ano') && selectedStudent.gradeLevel.includes(g.label))
                                                                                            );
                                                                                            const targetGradeId = gradeEntry ? gradeEntry.id : '';

                                                                                            const matchingMatrix = matrices.find(m =>
                                                                                                m.unit === selectedStudent.unit &&
                                                                                                m.shift === selectedStudent.shift &&
                                                                                                (m.gradeId === targetGradeId || m.gradeId === selectedStudent.gradeLevel)
                                                                                            );
                                                                                            if (matchingMatrix) {
                                                                                                const ms = matchingMatrix.subjects.find(s => s.id === grade.subject);
                                                                                                if (ms) {
                                                                                                    weeklyClasses = ms.weeklyHours;
                                                                                                    foundDynamic = true;
                                                                                                }
                                                                                            }
                                                                                        }

                                                                                        // 2. Fallback to academicSubjects (weeklyHours map)
                                                                                        if (!foundDynamic && academicSubjects && academicSubjects.length > 0) {
                                                                                            const dynamicSubject = academicSubjects.find(s => s.id === grade.subject || s.name === grade.subject);
                                                                                            if (dynamicSubject && dynamicSubject.weeklyHours) {
                                                                                                const gradeKey = Object.keys(dynamicSubject.weeklyHours).find(key => selectedStudent.gradeLevel.includes(key));
                                                                                                if (gradeKey) {
                                                                                                    weeklyClasses = dynamicSubject.weeklyHours[gradeKey];
                                                                                                    foundDynamic = true;
                                                                                                }
                                                                                            }
                                                                                        }

                                                                                        if (!foundDynamic) {
                                                                                            let levelKey = '';
                                                                                            if (selectedStudent.gradeLevel.includes('Fundamental I')) levelKey = 'Fundamental I';
                                                                                            else if (selectedStudent.gradeLevel.includes('Fundamental II')) levelKey = 'Fundamental II';
                                                                                            else if (selectedStudent.gradeLevel.includes('Ensino Médio') || selectedStudent.gradeLevel.includes('Ens. Médio') || selectedStudent.gradeLevel.includes('Série')) levelKey = 'Ensino Médio';

                                                                                            weeklyClasses = (CURRICULUM_MATRIX[levelKey] || {})[grade.subject] || 0;
                                                                                        }

                                                                                        const ds = academicSubjects?.find(s => s.id === grade.subject || s.name === grade.subject);
                                                                                        const finalDuration = ds?.classDuration || 60;
                                                                                        const annualWorkload = Math.round((weeklyClasses * finalDuration / 60) * 40);
                                                                                        const currentYear = getCurrentSchoolYear();
                                                                                        const startOfYear = `${academicSettings?.bimesters?.[0]?.startDate || `${currentYear}-01-01`}`;
                                                                                        const todayStr = new Date().toLocaleDateString('en-CA');
                                                                                        const b4EndDate = academicSettings?.bimesters?.find((b: any) => b.number === 4)?.endDate || academicSettings?.bimesters?.[3]?.endDate;
                                                                                        const effectiveYearEnd = (b4EndDate && todayStr > b4EndDate) ? b4EndDate : todayStr;

                                                                                        const { taught: ministradaWorkload } = calculateTaughtClasses(
                                                                                            grade.subject,
                                                                                            selectedStudent.gradeLevel,
                                                                                            startOfYear,
                                                                                            effectiveYearEnd,
                                                                                            selectedStudent.unit,
                                                                                            academicSubjects,
                                                                                            classSchedules || [],
                                                                                            calendarEvents || [],
                                                                                            selectedStudent.schoolClass,
                                                                                            selectedStudent.shift,
                                                                                            matrices
                                                                                        );

                                                                                        return (
                                                                                            <>
                                                                                                <td className="px-1 py-2 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 w-12 font-medium bg-gray-50/30">
                                                                                                    {annualWorkload > 0 ? `${annualWorkload} h` : '-'}
                                                                                                </td>
                                                                                                <td className="px-1 py-2 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 w-12 font-medium bg-gray-50/30">
                                                                                                    {formatWorkload(ministradaWorkload)}
                                                                                                </td>
                                                                                            </>
                                                                                        );
                                                                                    })()}
                                                                                    {['bimester1', 'bimester2', 'bimester3', 'bimester4'].map((key) => {
                                                                                        const bData = grade.bimesters[key as keyof typeof grade.bimesters];
                                                                                        const bimesterNum = Number(key.replace('bimester', '')) as 1 | 2 | 3 | 4;

                                                                                        let currentAbsences = 0;
                                                                                        let currentAbsencesCount = 0;

                                                                                        attendanceRecords.forEach((att) => {
                                                                                            if (att.discipline !== grade.subject) return;
                                                                                            if (att.studentStatus[selectedStudent.id] === AttendanceStatus.ABSENT) {
                                                                                                if (getDynamicBimester(att.date, academicSettings) === bimesterNum) {
                                                                                                    const yNum = Number(att.date.split('-')[0]);
                                                                                                    if (yNum === getCurrentSchoolYear()) {
                                                                                                        if (classSchedules && classSchedules.length > 0) {
                                                                                                            if (!isClassScheduled(att.date, grade.subject, classSchedules, calendarEvents, selectedStudent.unit, selectedStudent.gradeLevel, selectedStudent.schoolClass)) return;
                                                                                                        }
                                                                                                        const individualCount = att.studentAbsenceCount?.[selectedStudent.id];
                                                                                                        const lessonCount = individualCount !== undefined ? individualCount : (att.lessonCount || 1);

                                                                                                        let duration = lessonCount;
                                                                                                        if (classSchedules && classSchedules.length > 0) {
                                                                                                            duration = getSubjectDurationForDay(att.date, grade.subject, classSchedules, lessonCount, selectedStudent.gradeLevel, selectedStudent.schoolClass);
                                                                                                        }
                                                                                                        currentAbsences += duration;
                                                                                                        currentAbsencesCount += lessonCount;
                                                                                                    }
                                                                                                }
                                                                                            }
                                                                                        });

                                                                                        return (
                                                                                            <React.Fragment key={key}>
                                                                                                <td className="px-1 py-1 text-center text-gray-500 font-medium text-[10px] md:text-sm border-r border-gray-300 relative w-8 md:w-10">
                                                                                                    {formatGrade(bData.nota)}
                                                                                                    {bData.isNotaApproved === false && (
                                                                                                        <div className="absolute top-0 right-0 w-1.5 h-1.5 bg-yellow-400 rounded-full cursor-help" title="Esta nota está em processo de atualização pela coordenação pedagógica."></div>
                                                                                                    )}

                                                                                                </td>
                                                                                                <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 relative w-8 md:w-10">
                                                                                                    {formatGrade(bData.recuperacao)}
                                                                                                    {bData.isRecuperacaoApproved === false && (
                                                                                                        <div className="absolute top-0 right-0 w-1.5 h-1.5 bg-orange-400 rounded-full cursor-help" title="Esta nota está em processo de atualização pela coordenação pedagógica."></div>
                                                                                                    )}

                                                                                                </td>
                                                                                                <td className="px-1 py-2 text-center text-black font-bold bg-gray-50 border-r border-gray-300 text-xs w-8 md:w-10">{formatGrade(bData.media)}</td>
                                                                                                <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-xs border-r border-gray-300 w-8 md:w-10">
                                                                                                    {currentAbsencesCount}
                                                                                                </td>
                                                                                                {(() => {
                                                                                                    let weeklyClasses = 0;
                                                                                                    let foundDynamic = false;

                                                                                                    // Matrix support in freq calculation
                                                                                                    if (matrices) {
                                                                                                        const gradeEntry = Object.values(ACADEMIC_GRADES).find(g =>
                                                                                                            selectedStudent.gradeLevel === g.label ||
                                                                                                            selectedStudent.gradeLevel.includes(g.label) ||
                                                                                                            (g.label.includes('Ano') && selectedStudent.gradeLevel.includes(g.label))
                                                                                                        );
                                                                                                        const targetGradeId = gradeEntry ? gradeEntry.id : '';
                                                                                                        const matchingMatrix = matrices.find(m =>
                                                                                                            m.unit === selectedStudent.unit &&
                                                                                                            m.shift === selectedStudent.shift &&
                                                                                                            (m.gradeId === targetGradeId || m.gradeId === selectedStudent.gradeLevel)
                                                                                                        );
                                                                                                        if (matchingMatrix) {
                                                                                                            const ms = matchingMatrix.subjects.find(s => s.id === grade.subject);
                                                                                                            if (ms) {
                                                                                                                weeklyClasses = ms.weeklyHours;
                                                                                                                foundDynamic = true;
                                                                                                            }
                                                                                                        }
                                                                                                    }

                                                                                                    if (!foundDynamic && academicSubjects) {
                                                                                                        const ds = academicSubjects.find(s => s.id === grade.subject || s.name === grade.subject);
                                                                                                        if (ds?.weeklyHours) {
                                                                                                            const k = Object.keys(ds.weeklyHours).find(key => selectedStudent.gradeLevel.includes(key));
                                                                                                            if (k) {
                                                                                                                weeklyClasses = ds.weeklyHours[k];
                                                                                                                foundDynamic = true;
                                                                                                            }
                                                                                                        }
                                                                                                    }
                                                                                                    if (!foundDynamic) {
                                                                                                        let lk = selectedStudent.gradeLevel.includes('Fundamental II') ? 'Fundamental II' : selectedStudent.gradeLevel.includes('Ensino Médio') ? 'Ensino Médio' : 'Fundamental I';
                                                                                                        weeklyClasses = (CURRICULUM_MATRIX[lk] || {})[grade.subject] || 0;
                                                                                                    }


                                                                                                    const freqResult = calculateAttendancePercentage(grade.subject, currentAbsences, selectedStudent.gradeLevel, bimesterNum, academicSubjects, academicSettings, calendarEvents, selectedStudent.unit, classSchedules, selectedStudent.schoolClass, selectedStudent.shift, matrices);
                                                                                                    const freqPercent = freqResult?.percent ?? null;
                                                                                                    const isFreqEstimated = freqResult?.isEstimated ?? false;
                                                                                                    const isLowFreq = freqPercent !== null && freqPercent < 75;
                                                                                                    const isBimesterStarted = bimesterNum <= elapsedBimesters;

                                                                                                    // Calculate CH Min per bimester (using shared logic to ensure unification)
                                                                                                    let bMin = 0;

                                                                                                    // Define Bimester Ranges (Dynamic or Fallback)
                                                                                                    let bStart = '';
                                                                                                    let bEnd = '';

                                                                                                    if (academicSettings?.bimesters) {
                                                                                                        const bimConfig = academicSettings.bimesters.find((b: any) => b.number === bimesterNum);
                                                                                                        if (bimConfig) {
                                                                                                            bStart = bimConfig.startDate;
                                                                                                            bEnd = bimConfig.endDate;
                                                                                                        }
                                                                                                    }

                                                                                                    // Fallback if settings missing or config not found
                                                                                                    if (!bStart || !bEnd) {
                                                                                                        const year = getCurrentSchoolYear();
                                                                                                        if (bimesterNum === 1) { bStart = `${year}-01-01`; bEnd = `${year}-04-30`; }
                                                                                                        else if (bimesterNum === 2) { bStart = `${year}-05-01`; bEnd = `${year}-07-31`; }
                                                                                                        else if (bimesterNum === 3) { bStart = `${year}-08-01`; bEnd = `${year}-09-30`; }
                                                                                                        else { bStart = `${year}-10-01`; bEnd = `${year}-12-31`; }
                                                                                                    }

                                                                                                    if (isBimesterStarted) {
                                                                                                        const today = new Date().toLocaleDateString('en-CA');
                                                                                                        const effectiveEnd = today < bEnd ? today : bEnd;

                                                                                                        const { taught } = calculateTaughtClasses(
                                                                                                            grade.subject,
                                                                                                            selectedStudent.gradeLevel,
                                                                                                            bStart,
                                                                                                            effectiveEnd,
                                                                                                            selectedStudent.unit,
                                                                                                            academicSubjects,
                                                                                                            classSchedules || [],
                                                                                                            calendarEvents || [],
                                                                                                            selectedStudent.schoolClass,
                                                                                                            selectedStudent.shift,
                                                                                                            matrices
                                                                                                        );
                                                                                                        bMin = taught;
                                                                                                    }
                                                                                                    return (
                                                                                                        <>
                                                                                                            <td className={`px-1 py-1 text-center font-bold border-r border-gray-300 text-[10px] md:text-xs w-10 md:w-12 ${isLowFreq ? 'text-red-600 bg-red-50' : 'text-gray-500'}`} title="Frequência">
                                                                                                                {isBimesterStarted ? (
                                                                                                                    <div className="flex flex-col items-center">
                                                                                                                        <span>{freqPercent !== null ? `${Math.round(freqPercent)}%` : '100%'}</span>
                                                                                                                        {isFreqEstimated && <span className="text-[8px] text-amber-600">⚠ Est.</span>}
                                                                                                                    </div>
                                                                                                                ) : '-'}
                                                                                                            </td>
                                                                                                            <td className="px-1 py-1 text-center text-gray-400 text-[10px] md:text-[9px] border-r border-gray-300 w-10 md:w-12 bg-gray-50/50">
                                                                                                                {formatWorkload(bMin)}
                                                                                                            </td>
                                                                                                        </>
                                                                                                    );
                                                                                                })()}
                                                                                            </React.Fragment>
                                                                                        );
                                                                                    })}
                                                                                    <td className="px-1 py-2 text-center font-bold text-gray-700 border-r border-gray-300 bg-gray-50 text-sm">
                                                                                        {(() => {
                                                                                            const m1 = grade.bimesters.bimester1.media >= 0 ? grade.bimesters.bimester1.media : 0;
                                                                                            const m2 = grade.bimesters.bimester2.media >= 0 ? grade.bimesters.bimester2.media : 0;
                                                                                            const m3 = grade.bimesters.bimester3.media >= 0 ? grade.bimesters.bimester3.media : 0;
                                                                                            const m4 = grade.bimesters.bimester4.media >= 0 ? grade.bimesters.bimester4.media : 0;
                                                                                            const currentAnual = (m1 + m2 + m3 + m4) / 4;
                                                                                            return formatGrade(currentAnual);
                                                                                        })()}
                                                                                    </td>
                                                                                    <td className={`px-1 py-1 text-center font-bold text-amber-600 text-[10px] md:text-xs border-r border-gray-300 ${grade.recuperacaoFinalApproved === false ? 'bg-yellow-100' : 'bg-amber-50/30'}`}>
                                                                                        {grade.recuperacaoFinalApproved !== false ? formatGrade(grade.recuperacaoFinal) : <span className="text-gray-300">-</span>}
                                                                                    </td>
                                                                                    <td className="px-1 py-1 text-center font-extrabold text-blue-950 bg-blue-50/50 text-xs md:text-sm border-r border-gray-300">
                                                                                        {grade.mediaFinal >= 0 ? formatGrade(grade.mediaFinal) : '-'}
                                                                                    </td>
                                                                                    {(() => {
                                                                                        let totalAbsences = 0;
                                                                                        let totalAbsencesCount = 0;

                                                                                        [1, 2, 3, 4].forEach((bNum) => {
                                                                                            if (bNum > elapsedBimesters) return;
                                                                                            attendanceRecords.forEach((att) => {
                                                                                                if (att.discipline !== grade.subject) return;
                                                                                                if (att.studentStatus[selectedStudent.id] === AttendanceStatus.ABSENT) {
                                                                                                    if (getDynamicBimester(att.date, academicSettings) === bNum) {
                                                                                                        if (classSchedules && classSchedules.length > 0) {
                                                                                                            if (!isClassScheduled(att.date, grade.subject, classSchedules, calendarEvents, selectedStudent.unit, selectedStudent.gradeLevel, selectedStudent.schoolClass)) return;
                                                                                                        }
                                                                                                        const individualCount = att.studentAbsenceCount?.[selectedStudent.id];
                                                                                                        const lessonCount = individualCount !== undefined ? individualCount : (att.lessonCount || 1);

                                                                                                        let duration = lessonCount;
                                                                                                        if (classSchedules && classSchedules.length > 0) {
                                                                                                            duration = getSubjectDurationForDay(att.date, grade.subject, classSchedules, lessonCount, selectedStudent.gradeLevel, selectedStudent.schoolClass);
                                                                                                        }
                                                                                                        totalAbsences += duration;
                                                                                                        totalAbsencesCount += lessonCount;
                                                                                                    }
                                                                                                }
                                                                                            });
                                                                                        });

                                                                                        let weeklyClasses = 0;
                                                                                        if (academicSubjects) {
                                                                                            const ds = academicSubjects.find(s => s.id === grade.subject || s.name === grade.subject);
                                                                                            if (ds?.weeklyHours) {
                                                                                                const k = Object.keys(ds.weeklyHours).find(key => selectedStudent.gradeLevel.includes(key));
                                                                                                if (k) weeklyClasses = ds.weeklyHours[k];
                                                                                            }
                                                                                        }
                                                                                        if (weeklyClasses === 0) {
                                                                                            let lk = selectedStudent.gradeLevel.includes('Fundamental II') ? 'Fundamental II' : selectedStudent.gradeLevel.includes('Ensino Médio') ? 'Ensino Médio' : 'Fundamental I';
                                                                                            weeklyClasses = (CURRICULUM_MATRIX[lk] || {})[grade.subject] || 0;
                                                                                        }

                                                                                        const annualResult = calculateAnnualAttendancePercentage(grade.subject, totalAbsences, selectedStudent.gradeLevel, elapsedBimesters, academicSubjects, academicSettings, calendarEvents, selectedStudent.unit, classSchedules, selectedStudent.schoolClass, selectedStudent.shift, matrices);
                                                                                        const annualFreq = annualResult?.percent ?? null;
                                                                                        const isAnnualEstimated = annualResult?.isEstimated ?? false;
                                                                                        const isCritical = annualFreq !== null && annualFreq < 75;


                                                                                        return (
                                                                                            <>
                                                                                                <td className="px-1 py-1 text-center font-bold text-gray-500 border-r border-gray-300 text-xs w-8 md:w-10">
                                                                                                    {totalAbsencesCount}
                                                                                                </td>
                                                                                                <td className={`px-1 py-1 text-center font-bold border-r border-gray-300 text-[10px] md:text-xs w-12 md:w-16 ${isCritical ? 'text-red-600 bg-red-50' : 'text-gray-500'}`} title="Frequência Anual">
                                                                                                    {annualFreq !== null ? (
                                                                                                        <div className="flex flex-col items-center">
                                                                                                            <span>{Math.round(annualFreq)}%</span>
                                                                                                            {isAnnualEstimated && <span className="text-[8px] text-amber-600">⚠</span>}
                                                                                                        </div>
                                                                                                    ) : '-'}
                                                                                                </td>
                                                                                            </>
                                                                                        );
                                                                                    })()}
                                                                                    <td className="px-1 py-2 text-center align-middle">
                                                                                        <span className={`inline-block w-full py-0.5 rounded text-[9px] uppercase font-bold border ${grade.situacaoFinal === 'Aprovado' ? 'bg-blue-50 text-blue-950 border-blue-100' :
                                                                                            grade.situacaoFinal === 'Recuperação' ? 'bg-orange-50 text-orange-800 border-orange-200' :
                                                                                                (grade.situacaoFinal === 'Cursando' || grade.situacaoFinal === 'Pendente') ? 'bg-gray-50 text-gray-500 border-gray-200' :
                                                                                                    'bg-red-50 text-red-700 border-red-200'
                                                                                            }`}>
                                                                                            {grade.situacaoFinal}
                                                                                        </span>
                                                                                    </td>
                                                                                </tr>
                                                                            ))}
                                                                        </>
                                                                    );
                                                                })()}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    ))}
                            </div>
                        </div>
                    )}

                    {activeTab === 'attendance' && (
                        <div className="animate-fade-in-up">
                            <div className="p-6 border rounded-lg shadow-md bg-white">
                                <h2 className="text-xl font-bold mb-4 text-blue-950 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-950/10 rounded-full flex items-center justify-center">
                                        <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg>
                                    </div>
                                    Chamada Diária
                                </h2>

                                {/* Tip A: Informative banner */}
                                {attendanceReminderEnabled && (
                                    <div className="flex items-start gap-3 mb-5 p-3 bg-blue-50 border border-blue-200 rounded-lg animate-fade-in">
                                        <svg className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                        <p className="text-sm text-blue-800 font-medium">
                                            {attendanceReminderMessage ? (
                                                <span>{attendanceReminderMessage}</span>
                                            ) : (
                                                <><strong>Lembre-se:</strong> clique em <strong>"Salvar Chamada"</strong> mesmo que todos os alunos estejam presentes. Isso garante o registro correto da aula no relatório de chamadas.</>
                                            )}
                                        </p>
                                    </div>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4 p-4 bg-gray-50 rounded-lg border mb-6">
                                    <div>
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Série/Ano</label>
                                        <select value={attendanceGrade} onChange={e => setAttendanceGrade(e.target.value)} className="w-full p-2 border rounded">
                                            <option value="">Selecione...</option>
                                            {loadingAcademic ? (
                                                <option>Carregando...</option>
                                            ) : (
                                                filteredGrades.map(g => <option key={g.id} value={g.name}>{g.name}</option>)
                                            )}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Turma</label>
                                        <select value={attendanceClass} onChange={e => setAttendanceClass(e.target.value as SchoolClass)} className="w-full p-2 border rounded">
                                            {SCHOOL_CLASSES_LIST.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Turno</label>
                                        <select value={attendanceShift} onChange={e => setAttendanceShift(e.target.value)} className="w-full p-2 border rounded">
                                            <option value="">Todos</option>
                                            {availableShifts.map(value => (
                                                <option key={value} value={value}>{SHIFT_LABELS[value]}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Nº de Aulas</label>
                                        <select
                                            value={attendanceLessonCount}
                                            onChange={e => setAttendanceLessonCount(Number(e.target.value))}
                                            className="w-full p-2 border rounded font-bold text-blue-900 bg-white"
                                        >
                                            <option value={1}>1 Aula</option>
                                            <option value={2}>2 Aulas</option>
                                            <option value={3}>3 Aulas</option>
                                            <option value={4}>4 Aulas</option>
                                        </select>
                                    </div>


                                    <div>
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Disciplina</label>
                                        <select value={attendanceSubject} onChange={e => setAttendanceSubject(e.target.value)} className="w-full p-2 border rounded">
                                            <option value="">Selecione...</option>
                                            {filteredSubjectsForAttendance.map(subj => <option key={subj} value={subj as string}>{getSubjectLabel(subj as string, academicSubjects)}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Data</label>
                                        <input
                                            type="date"
                                            value={attendanceDate}
                                            readOnly
                                            className={`w-full p-2 border rounded bg-gray-100 cursor-not-allowed ${scheduleConflict ? 'border-red-500 bg-red-50' : ''}`}
                                        />
                                        <p className="text-[9px] text-gray-500 mt-0.5">Automático (Dia Atual)</p>
                                        {scheduleConflict && attendanceDate && (
                                            <p className="text-[10px] text-red-600 font-bold mt-1 leading-tight animate-pulse">
                                                ⚠️ Disciplina não cadastrada para este dia no calendário oficial.
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex flex-col">
                                        <label className="text-sm font-bold text-gray-700 mb-1 block">Bimestre de Visualização</label>
                                        <select
                                            value={selectedFilterBimester}
                                            onChange={e => setSelectedFilterBimester(Number(e.target.value))}
                                            className="w-full p-2 border rounded text-blue-950 font-medium bg-blue-950/10 border-blue-950/20"
                                        >
                                            <option value={1}>1º Bimestre</option>
                                            <option value={2}>2º Bimestre</option>
                                            <option value={3}>3º Bimestre</option>
                                            <option value={4}>4º Bimestre</option>
                                        </select>
                                    </div>

                                    <div className="self-end">
                                        <Button onClick={loadAttendance} className="w-full" disabled={!attendanceGrade || scheduleConflict}>Buscar Turma</Button>
                                    </div>
                                </div>

                                {isAttendanceLoading && <p>Carregando...</p>}

                                {attendanceStudents.length > 0 && (
                                    <div>
                                        {/* VIEW MOBILE/TABLET (CARDS) */}
                                        <div className="lg:hidden space-y-4">
                                            {attendanceStudents.map(student => {
                                                const absences: StudentAbsenceSummary = absenceData[student.id] || {
                                                    bimester: { 1: { count: 0, details: {} }, 2: { count: 0, details: {} }, 3: { count: 0, details: {} }, 4: { count: 0, details: {} } },
                                                    year: 0
                                                };
                                                const status = studentStatuses[student.id];
                                                const bimesterBreakdown = absences.bimester;
                                                const totalAbsences = absences.year;

                                                return (
                                                    <div key={student.id} className="bg-white p-4 rounded-lg shadow-sm border border-gray-100 flex flex-col gap-3">
                                                        <div className="flex justify-between items-start gap-3">
                                                            <button
                                                                type="button"
                                                                onClick={() => student.photoUrl && setAttPhotoModal({ isOpen: true, url: student.photoUrl, name: student.name })}
                                                                className={`w-9 h-[48px] rounded-lg overflow-hidden border flex items-center justify-center flex-shrink-0 bg-gray-50 shadow-sm ${student.photoUrl ? 'border-orange-200 hover:scale-105 transition-transform cursor-pointer' : 'border-gray-200 cursor-default'}`}
                                                                title={student.photoUrl ? 'Ampliar foto' : student.name}
                                                            >
                                                                {student.photoUrl ? (
                                                                    <img src={student.photoUrl} alt={student.name} className="w-full h-full object-cover" />
                                                                ) : (
                                                                    <span className="text-gray-500 font-bold text-xs">{student.name.substring(0, 2).toUpperCase()}</span>
                                                                )}
                                                            </button>
                                                            <div className="flex-1">
                                                                <h4 className="font-bold text-gray-800">{student.name}</h4>
                                                                <div className="flex items-center gap-2 mt-1">
                                                                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${normalizeShift(student.shift) === SchoolShift.MORNING ? 'bg-orange-100 text-orange-800' : 'bg-blue-100 text-blue-950'}`}>
                                                                        {SHIFT_LABELS[student.shift as SchoolShift] || student.shift}
                                                                    </span>
                                                                    {status === AttendanceStatus.PRESENT && <span className="text-[10px] bg-blue-100 text-blue-950 px-2 py-0.5 rounded-full font-bold">PRESENTE</span>}
                                                                    {status === AttendanceStatus.ABSENT && <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">FALTOU</span>}
                                                                </div>
                                                                <div className="mt-1 text-xs text-gray-500 space-y-0.5">
                                                                    <div className="text-gray-700">
                                                                        <p>{selectedFilterBimester}º Bimestre: <span className="font-bold text-red-600">{bimesterBreakdown[selectedFilterBimester]?.count || 0} falta(s)</span></p>

                                                                        {bimesterBreakdown[selectedFilterBimester]?.count > 0 && (
                                                                            <div className="mt-1 flex flex-wrap gap-2">
                                                                                {Object.entries(bimesterBreakdown[selectedFilterBimester].details).map(([month, days]) => (
                                                                                    <span key={month} className="text-[10px] bg-red-50 text-red-800 border border-red-100 rounded px-1.5 py-0.5">
                                                                                        <strong>{month}:</strong> {days.map(d => `[${d.day}${d.count > 1 ? ` (${d.count})` : ''}]`).join(' ')}
                                                                                    </span>
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                    </div>

                                                                    <p>Total no Ano: <span className="font-bold text-gray-800">{totalAbsences} falta(s)</span></p>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex gap-2 w-full mt-2">
                                                            <button
                                                                onClick={() => handleStatusChange(student.id, AttendanceStatus.PRESENT)}
                                                                className={`flex-1 py-3 rounded-lg font-bold text-sm transition-all duration-200 border ${status === AttendanceStatus.PRESENT
                                                                    ? 'bg-blue-950 text-white border-blue-900 shadow-md transform scale-105'
                                                                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                                                    }`}
                                                            >
                                                                Presente
                                                            </button>
                                                            <div className="flex flex-col gap-1 flex-1">
                                                                <button
                                                                    onClick={() => handleStatusChange(student.id, AttendanceStatus.ABSENT)}
                                                                    className={`w-full py-3 rounded-lg font-bold text-sm transition-all duration-200 border ${status === AttendanceStatus.ABSENT
                                                                        ? 'bg-red-500 text-white border-red-600 shadow-md transform scale-105'
                                                                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                                                        }`}
                                                                >
                                                                    Faltou {status === AttendanceStatus.ABSENT && `(${studentAbsenceOverrides[student.id] || attendanceLessonCount})`}
                                                                </button>
                                                                {status === AttendanceStatus.ABSENT && attendanceLessonCount > 1 && (
                                                                    <div className="flex justify-center gap-2 mt-1">
                                                                        {[...Array(attendanceLessonCount)].map((_, i) => (
                                                                            <button
                                                                                key={i}
                                                                                onClick={() => handleIndividualAbsenceChange(student.id, i + 1)}
                                                                                className={`w-8 h-8 rounded-full border text-xs font-bold ${(studentAbsenceOverrides[student.id] || attendanceLessonCount) === (i + 1) ? 'bg-red-600 text-white border-red-700' : 'bg-white text-red-600 border-red-200 hover:bg-red-50'}`}
                                                                            >
                                                                                {i + 1}
                                                                            </button>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* VIEW DESKTOP (TABLE) */}
                                        <div className="hidden lg:block bg-white rounded-lg shadow-sm border overflow-x-auto mt-6">
                                            <table className="min-w-[800px] w-full">
                                                <thead className="bg-gray-50">
                                                    <tr>
                                                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Aluno</th>
                                                        <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-200">
                                                    {attendanceStudents.map(student => {
                                                        const absences: StudentAbsenceSummary = absenceData[student.id] || {
                                                            bimester: { 1: { count: 0, details: {} }, 2: { count: 0, details: {} }, 3: { count: 0, details: {} }, 4: { count: 0, details: {} } },
                                                            year: 0
                                                        };
                                                        const bimesterBreakdown = absences.bimester;
                                                        return (
                                                            <tr key={student.id} className="hover:bg-gray-50">
                                                                <td className="px-6 py-4">
                                                                    <div className="flex items-center gap-3">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => student.photoUrl && setAttPhotoModal({ isOpen: true, url: student.photoUrl, name: student.name })}
                                                                            className={`w-8 h-[42.6px] rounded border flex items-center justify-center flex-shrink-0 bg-gray-50 shadow-sm overflow-hidden ${student.photoUrl ? 'border-orange-200 hover:scale-105 transition-transform cursor-pointer' : 'border-gray-200 cursor-default'}`}
                                                                            title={student.photoUrl ? 'Ampliar foto' : student.name}
                                                                        >
                                                                            {student.photoUrl ? (
                                                                                <img src={student.photoUrl} alt={student.name} className="w-full h-full object-cover" />
                                                                            ) : (
                                                                                <span className="text-gray-500 font-bold text-[10px]">{student.name.substring(0, 2).toUpperCase()}</span>
                                                                            )}
                                                                        </button>
                                                                        <div>
                                                                            <div className="flex items-center gap-2">
                                                                                <p className="font-medium text-gray-900">{student.name}</p>
                                                                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${normalizeShift(student.shift) === SchoolShift.MORNING ? 'bg-orange-50 text-orange-800 border-orange-200' : 'bg-blue-50 text-blue-950 border-blue-200'}`}>
                                                                                    {SHIFT_LABELS[student.shift as SchoolShift] || student.shift}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    <div className="text-xs text-gray-500 mt-1 font-normal flex items-center gap-x-4 gap-y-1 flex-wrap">
                                                                        <div className="flex gap-2 text-xs border-r pr-3 border-gray-300 items-start">
                                                                            <div className="flex flex-col">
                                                                                <span>
                                                                                    {selectedFilterBimester}º Bimestre: <strong className="text-red-600 font-bold">{bimesterBreakdown[selectedFilterBimester]?.count || 0} falta(s)</strong>
                                                                                </span>
                                                                                {bimesterBreakdown[selectedFilterBimester]?.count > 0 && (
                                                                                    <div className="mt-0.5 flex flex-wrap gap-1">
                                                                                        {Object.entries(bimesterBreakdown[selectedFilterBimester].details).map(([month, days]) => (
                                                                                            <span key={month} className="text-[10px] text-gray-500">
                                                                                                <strong className="text-gray-700">{month}:</strong> {days.map(d => `[${d.day}${d.count > 1 ? ` (${d.count})` : ''}]`).join(' ')} <span className="text-gray-300">|</span>
                                                                                            </span>
                                                                                        ))}
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                        <span>Total no Ano: <strong className="text-gray-700 font-bold">{absences.year} falta(s)</strong></span>
                                                                    </div>
                                                                </td>
                                                                <td className="px-6 py-4 text-center">
                                                                    <div className="flex flex-col gap-2 items-center">
                                                                        <div className="inline-flex rounded-md shadow-sm" role="group">
                                                                            <button type="button" onClick={() => handleStatusChange(student.id, AttendanceStatus.PRESENT)} className={`px-4 py-2 text-sm font-medium border rounded-l-lg transition-colors ${studentStatuses[student.id] === AttendanceStatus.PRESENT ? 'bg-blue-950 text-white border-blue-900 z-10' : 'bg-white text-gray-900 border-gray-200 hover:bg-gray-100'}`}>Presente</button>
                                                                            <button type="button" onClick={() => handleStatusChange(student.id, AttendanceStatus.ABSENT)} className={`px-4 py-2 text-sm font-medium border rounded-r-lg transition-colors ${studentStatuses[student.id] === AttendanceStatus.ABSENT ? 'bg-red-600 text-white border-red-700 z-10' : 'bg-white text-gray-900 border-gray-200 hover:bg-gray-100'}`}>Faltou {studentStatuses[student.id] === AttendanceStatus.ABSENT && `(${studentAbsenceOverrides[student.id] || attendanceLessonCount})`}</button>
                                                                        </div>
                                                                        {studentStatuses[student.id] === AttendanceStatus.ABSENT && attendanceLessonCount > 1 && (
                                                                            <div className="flex gap-2">
                                                                                {[...Array(attendanceLessonCount)].map((_, i) => (
                                                                                    <button
                                                                                        key={i}
                                                                                        onClick={() => handleIndividualAbsenceChange(student.id, i + 1)}
                                                                                        className={`w-7 h-7 rounded border text-[10px] font-bold transition-colors ${(studentAbsenceOverrides[student.id] || attendanceLessonCount) === (i + 1) ? 'bg-red-100 text-red-700 border-red-300' : 'bg-white text-gray-400 border-gray-200 hover:bg-gray-50'}`}
                                                                                        title={`Marcar ${i + 1} falta(s)`}
                                                                                    >
                                                                                        {i + 1}
                                                                                    </button>
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>

                                        <div className="mt-6 text-right flex justify-end gap-3">
                                            {attendanceRecords.some(r => r.id === `${attendanceDate}_${activeUnit}_${attendanceGrade}_${attendanceClass}_${attendanceSubject}`) && (
                                                <Button
                                                    onClick={handleDeleteAttendance}
                                                    disabled={isAttendanceSaving}
                                                    className="bg-red-500 hover:bg-red-600 text-white border-red-700"
                                                >
                                                    {isAttendanceSaving ? 'Processando...' : 'Excluir Chamada'}
                                                </Button>
                                            )}
                                            <Button onClick={handleSaveAttendance} disabled={isAttendanceSaving}>{isAttendanceSaving ? 'Salvando...' : 'Salvar Chamada'}</Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                    {/* CONTEÚDO TAB: MENSAGENS DOS ALUNOS (NEW) */}
                    {activeTab === 'messages' && (
                        <div className="animate-fade-in-up">
                            <div className="p-6 border rounded-lg shadow-md bg-white">
                                <h2 className="text-xl font-bold mb-6 text-blue-950 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-teal-100 rounded-full flex items-center justify-center">
                                        <MessageCircle className="w-5 h-5 text-teal-700" />
                                    </div>
                                    Mensagens dos Alunos
                                </h2>
                            </div>

                            <div className="mt-8">
                                {studentMessagesList.length === 0 ? (
                                    <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                                        <span className="text-4xl block mb-2">📬</span>
                                        <p className="text-gray-500 text-lg">Nenhuma mensagem recebida.</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-6">
                                        {studentMessagesList.map(msg => (
                                            <div key={msg.id} className={`border rounded-lg p-5 transition-shadow hover:shadow-md ${msg.status === 'new' ? 'bg-white border-l-4 border-l-teal-500 border-gray-200' : 'bg-gray-50 border-gray-200 opacity-80'}`}>
                                                <div className="mb-2 md:mb-0">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide ${msg.status === 'new' ? 'bg-teal-600 text-white' : 'bg-blue-950 text-white'}`}>
                                                            {msg.status === 'new' ? 'Nova' : (msg.status === 'replied' ? 'Respondida' : 'Lida')}
                                                        </span>
                                                        <span className="text-xs text-gray-400">
                                                            {new Date(msg.timestamp).toLocaleDateString()} às {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                    </div>
                                                    <h4 className="font-bold text-lg text-gray-900">{msg.studentName}</h4>
                                                    <p className="text-xs text-blue-950 font-medium bg-blue-50 px-2 py-1 rounded inline-block mt-1">
                                                        Tipo: {msg.messageType}
                                                    </p>
                                                </div>

                                                <div className="bg-white p-4 rounded-lg border border-blue-100 shadow-sm mb-4">
                                                    <p className="text-gray-800 whitespace-pre-wrap">{msg.content}</p>
                                                </div>

                                                {
                                                    msg.response && (
                                                        <div className="bg-orange-100 p-4 rounded-lg border border-orange-200 mb-4 ml-4 shadow-sm">
                                                            <p className="text-xs font-bold text-orange-800 mb-1 uppercase tracking-wide">Sua Resposta</p>
                                                            <p className="text-blue-950 whitespace-pre-wrap">{msg.response}</p>
                                                            <p className="text-[10px] text-orange-800/60 mt-2 text-right">Enviada em {msg.responseTimestamp ? new Date(msg.responseTimestamp).toLocaleDateString() : '-'}</p>
                                                        </div>
                                                    )
                                                }

                                                {
                                                    msg.status !== 'replied' && (
                                                        <div className="mt-4 border-t border-gray-100 pt-4">
                                                            {replyingMessageId === msg.id ? (
                                                                <div className="animate-fade-in">
                                                                    <label className="block text-sm font-bold text-gray-700 mb-2">Sua Resposta:</label>
                                                                    <textarea
                                                                        value={messageReplyText}
                                                                        onChange={(e) => setMessageReplyText(e.target.value)}
                                                                        className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-h-[100px] text-sm mb-3"
                                                                        placeholder="Escreva sua resposta para o aluno..."
                                                                        autoFocus
                                                                    />
                                                                    <div className="flex justify-end gap-3">
                                                                        <button
                                                                            onClick={() => { setReplyingMessageId(null); setMessageReplyText(''); }}
                                                                            className="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md text-sm font-bold transition-colors"
                                                                        >
                                                                            Cancelar
                                                                        </button>
                                                                        <Button
                                                                            onClick={() => handleMessageReplySubmit(msg.id)}
                                                                            disabled={!messageReplyText.trim() || isSendingMessageReply}
                                                                            className="px-6 py-2"
                                                                        >
                                                                            {isSendingMessageReply ? 'Enviando...' : 'Enviar Resposta'}
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <button
                                                                    onClick={() => setReplyingMessageId(msg.id)}
                                                                    className="text-blue-600 hover:text-blue-800 font-bold text-sm flex items-center gap-1 transition-colors"
                                                                >
                                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"></path></svg>
                                                                    Responder
                                                                </button>
                                                            )}
                                                        </div>
                                                    )
                                                }
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                    {activeTab === 'tickets' && (
                        <div className="animate-fade-in-up">
                            <div className="p-6 border rounded-lg shadow-md bg-white">
                                <h2 className="text-xl font-bold mb-6 text-blue-950 flex items-center gap-2">
                                    <div className="w-8 h-8 bg-blue-950/10 rounded-full flex items-center justify-center">
                                        <svg className="w-5 h-5 text-blue-950" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
                                    </div>
                                    {isEarlyChildhoodTeacher ? 'Mensagens dos Pais e Responsáveis' : 'Dúvidas e Perguntas'}
                                </h2>

                                {tickets.length === 0 ? (
                                    <div className="text-center py-12 bg-gray-50 rounded-lg border border-dashed border-gray-300">
                                        <span className="text-4xl block mb-2">🎉</span>
                                        <p className="text-gray-500 text-lg">Nenhuma dúvida pendente no momento!</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-6">
                                        {tickets.map(ticket => (
                                            <div key={ticket.id} className={`border rounded-lg p-5 transition-shadow hover:shadow-md ${ticket.status === TicketStatus.PENDING ? 'bg-white border-l-4 border-l-orange-500 border-gray-200' : 'bg-gray-50 border-gray-200 opacity-80'}`}>
                                                <div className="mb-2 md:mb-0">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className={`px-2 py-0.5 rounded text-[10px] uppercase font-bold tracking-wide ${ticket.status === TicketStatus.PENDING ? 'bg-orange-600 text-white' : 'bg-blue-950 text-white'}`}>
                                                            {ticket.status === TicketStatus.PENDING ? 'Pendente' : 'Respondido'}
                                                        </span>
                                                        <span className="text-xs text-gray-400">
                                                            {new Date(ticket.timestamp).toLocaleDateString()} às {new Date(ticket.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                    </div>
                                                    <h4 className="font-bold text-lg text-gray-900">{ticket.studentName}</h4>
                                                    <p className="text-xs text-blue-950 font-medium bg-blue-50 px-2 py-1 rounded inline-block mt-1">
                                                        {ticket.gradeLevel} - {ticket.schoolClass} | {getSubjectLabel(ticket.subject as string, academicSubjects)}
                                                    </p>
                                                </div>

                                                <div className="bg-white p-4 rounded-lg border border-blue-100 shadow-sm mb-4">
                                                    <p className="text-gray-800 whitespace-pre-wrap">{ticket.message}</p>
                                                </div>

                                                {
                                                    ticket.response && (
                                                        <div className="bg-orange-100 p-4 rounded-lg border border-orange-200 mb-4 ml-4 shadow-sm">
                                                            <p className="text-xs font-bold text-orange-800 mb-1 uppercase tracking-wide">Sua Resposta</p>
                                                            <p className="text-blue-950 whitespace-pre-wrap">{ticket.response}</p>
                                                            <p className="text-[10px] text-orange-800/60 mt-2 text-right">Enviada em {new Date(ticket.responseTimestamp!).toLocaleDateString()}</p>
                                                        </div>
                                                    )
                                                }

                                                {
                                                    ticket.status === TicketStatus.PENDING && (
                                                        <div className="mt-4 border-t border-gray-100 pt-4">
                                                            {replyingTicketId === ticket.id ? (
                                                                <div className="animate-fade-in">
                                                                    <label className="block text-sm font-bold text-gray-700 mb-2">Sua Resposta:</label>
                                                                    <textarea
                                                                        value={replyText}
                                                                        onChange={(e) => setReplyText(e.target.value)}
                                                                        className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 min-h-[100px] text-sm mb-3"
                                                                        placeholder="Escreva sua resposta para o aluno..."
                                                                        autoFocus
                                                                    />
                                                                    <div className="flex justify-end gap-3">
                                                                        <button
                                                                            onClick={() => { setReplyingTicketId(null); setReplyText(''); }}
                                                                            className="px-4 py-2 text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-md text-sm font-bold transition-colors"
                                                                        >
                                                                            Cancelar
                                                                        </button>
                                                                        <Button
                                                                            onClick={() => handleReplySubmit(ticket.id)}
                                                                            disabled={!replyText.trim() || isSendingReply}
                                                                            className="px-6 py-2"
                                                                        >
                                                                            {isSendingReply ? 'Enviando...' : 'Enviar Resposta'}
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <button
                                                                    onClick={() => setReplyingTicketId(ticket.id)}
                                                                    className="text-blue-600 hover:text-blue-800 font-bold text-sm flex items-center gap-1 transition-colors"
                                                                >
                                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h10a8 8 0 018 8v2M3 10l6 6m-6-6l6-6"></path></svg>
                                                                    Responder
                                                                </button>
                                                            )}
                                                        </div>
                                                    )
                                                }
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* CALENDAR VIEW */}
                    {activeTab === 'calendar' && (
                        <div className="animate-fade-in-up h-full flex flex-col">
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-2xl font-bold text-blue-950 flex items-center gap-2">
                                    <svg className="w-8 h-8 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                                    Calendário Escolar
                                </h2>
                                <button onClick={() => handleTabChange('menu')} className="text-gray-500 hover:text-gray-700 font-medium text-sm flex items-center gap-1">
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
                                    Voltar
                                </button>
                            </div>
                            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex-1 overflow-y-auto">
                                <SchoolCalendar events={calendarEvents} />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* MODAL PARA ZOOM DA FOTO DO ALUNO */}
            {zoomedPhoto && (
                <div 
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in p-4 cursor-zoom-out"
                    onClick={() => setZoomedPhoto(null)}
                >
                    <div 
                        className="bg-white p-2 rounded-2xl shadow-2xl relative animate-zoom-in max-w-sm w-full outline outline-4 outline-white/20 border border-gray-100"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button 
                            className="absolute -top-3 -right-3 bg-red-600 text-white rounded-full p-2 shadow-lg hover:bg-red-700 transition-colors z-10"
                            onClick={() => setZoomedPhoto(null)}
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                        </button>
                        
                        <div className="aspect-[3/4] w-full rounded-xl overflow-hidden bg-gray-100 shadow-inner">
                            <img 
                                src={zoomedPhoto.url} 
                                alt={zoomedPhoto.name} 
                                className="w-full h-full object-cover"
                            />
                        </div>
                        
                        <div className="mt-4 pb-2 px-2 text-center">
                            <h4 className="font-bold text-gray-800 text-lg leading-tight uppercase tracking-tight">{zoomedPhoto.name}</h4>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: Aviso de chamada não salva */}
            {showUnsavedWarning && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fade-in">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 bg-amber-100 rounded-full flex items-center justify-center flex-shrink-0">
                                <svg className="w-5 h-5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <h3 className="text-lg font-bold text-gray-900">Chamada não salva</h3>
                        </div>
                        <p className="text-gray-600 mb-6">
                            Você carregou a turma mas <strong>ainda não salvou a chamada</strong>. Se sair agora, o registro desta aula não será contabilizado no relatório.
                        </p>
                        <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-6">
                            💡 Salve a chamada mesmo que todos os alunos estejam presentes.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => {
                                    setShowUnsavedWarning(false);
                                    setPendingTab(null);
                                }}
                                className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-gray-700 font-semibold hover:bg-gray-50 transition-colors"
                            >
                                Voltar e Salvar
                            </button>
                            <button
                                onClick={() => {
                                    setShowUnsavedWarning(false);
                                    if (pendingTab) setActiveTab(pendingTab as any);
                                    setPendingTab(null);
                                }}
                                className="flex-1 px-4 py-2.5 bg-red-500 hover:bg-red-600 rounded-xl text-white font-semibold transition-colors"
                            >
                                Sair sem salvar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: Lembrete Educativo Inicial */}
            {showWelcomeReminder && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fade-in border border-blue-100">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center flex-shrink-0">
                                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            </div>
                            <div>
                                <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block">Aviso Importante</span>
                                <h3 className="text-lg font-bold text-gray-900 leading-tight">{attendanceReminderTitle || 'Diário de Classe & Chamadas'}</h3>
                            </div>
                        </div>
                        
                        <div className="space-y-3 text-gray-600 text-sm leading-relaxed mb-6">
                            {attendanceReminderMessage ? (
                                <p className="leading-relaxed text-slate-700">
                                    {attendanceReminderMessage}
                                </p>
                            ) : (
                                <>
                                    <p>
                                        Prezado(a) professor(a), para que o coordenador tenha dados corretos em seu relatório de progresso, lembre-se:
                                    </p>
                                    <p className="bg-blue-50 border-l-4 border-blue-500 p-3 text-blue-900 rounded-r-lg font-medium">
                                        É necessário clicar em <strong>"Salvar Chamada"</strong> mesmo que todos os alunos estejam presentes no dia.
                                    </p>
                                    <p>
                                        Se a chamada não for explicitamente salva, o sistema não registrará a sua aula, afetando seu índice de adesão.
                                    </p>
                                </>
                            )}
                        </div>

                        <div className="flex flex-col gap-2">
                            <button
                                onClick={() => setShowWelcomeReminder(false)}
                                className="w-full px-4 py-2.5 bg-blue-900 hover:bg-blue-950 text-white rounded-xl font-bold transition-all shadow-sm shadow-blue-900/10 text-sm"
                            >
                                Entendi, obrigado!
                            </button>
                            <button
                                onClick={() => {
                                    localStorage.setItem('hideAttendanceReminder', 'true');
                                    setShowWelcomeReminder(false);
                                }}
                                className="w-full px-4 py-2 text-gray-500 hover:text-gray-700 rounded-xl font-semibold transition-colors text-xs text-center"
                            >
                                Não mostrar este aviso novamente
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Modal de Ampliação de Foto do Aluno (Lista de Chamada do Professor) */}
            {attPhotoModal.isOpen && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[120] flex items-center justify-center p-4 animate-in fade-in duration-200"
                    onClick={() => setAttPhotoModal({ isOpen: false, url: '', name: '' })}
                >
                    <div
                        className="relative max-w-[220px] w-full animate-in zoom-in-95 duration-200"
                        onClick={e => e.stopPropagation()}
                    >
                        <button
                            onClick={() => setAttPhotoModal({ isOpen: false, url: '', name: '' })}
                            className="absolute -top-3 -right-3 z-10 bg-white text-gray-700 rounded-full p-1.5 shadow-lg hover:bg-gray-100 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                        <img
                            src={attPhotoModal.url}
                            alt={attPhotoModal.name}
                            className="w-full h-auto rounded-xl border-4 border-white shadow-2xl"
                            style={{ aspectRatio: '3/4', objectFit: 'cover' }}
                        />
                        <p className="text-white text-center text-sm font-bold mt-3 drop-shadow">{attPhotoModal.name}</p>
                    </div>
                </div>
            )}
        </div >
    );
};
